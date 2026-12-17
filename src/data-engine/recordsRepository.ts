/**
 * @file src/data-engine/recordsRepository.ts
 * @description Dépôt canonique CRUD paginé (`30–80` l.) sur `records` & `links`,
 *   indexation atomique `FTS5` `derived_fts` strictement hors `vault_scope`,
 *   `Unknown-Field Pass-Through`, intégrité `target_label_snapshot` / `countIncomingLinks`
 *   et purge chirurgicale `Option B` (`purgeBriqueFacetZeroTrace`) préservant les
 *   référentiels transversaux (`owner_carnet_id IS NULL`).
 */

import type {
  HlcTimestamp, JsonObject, JsonValue, PriorityCode, ReminderRule,
  SystemStatusCode, TimeMode, UUIDv7,
} from '../contracts/core.ts';
import type {
  CanonicalLink, CanonicalRecord, LinkMeta, RecordKind, VaultEnvelope,
} from '../contracts/store.ts';
import type { PaginatedRecordsPage, PaginatedRecordsQuery } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { SqlBindValue, SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  UNKNOWN_FIELDS_STORAGE_KEY, appendSyncOp, cloneJsonValue, isPlainJsonObject,
  mergeUnknownFieldsBag, packBagWithUnknown, safeParseJson, unpackBagWithUnknown,
  type SyncWriteContext,
} from './syncJournalWriter.ts';

export const MIN_PAGE_LIMIT = 30;
export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 80;

const TRANSVERSAL_ACTOR_KINDS: readonly string[] = ['person_physical', 'person_legal'];
const TRANSVERSAL_RESOURCE_KINDS: readonly string[] = ['shared_resource'];

const RECORD_COLS = [
  'id', 'owner_carnet_id', 'parent_id', 'kind', 'rank_key', 'title', 'time_mode',
  'start_local', 'end_local', 'start_tz', 'end_tz', 'start_utc_ms', 'end_utc_ms',
  'due_local', 'due_utc_ms', 'reminders_json', 'status_code', 'priority_code',
  'facets_json', 'field_hlc_json', 'vault_scope', 'encrypted_payload',
  'schema_version', 'created_by', 'updated_by', 'created_at_ms', 'updated_at_ms',
  'hlc_updated', 'archived_at_ms', 'archive_pack_id', 'sealed_hash',
  'recurrence_origin_key', 'trashed_at_ms', 'deleted_at',
] as const;

const IMMUTABLE_RECORD_COLS = new Set<string>(['id', 'created_by', 'created_at_ms']);

const UPSERT_RECORD_SQL = `INSERT INTO records (${RECORD_COLS.join(', ')})
  VALUES (${RECORD_COLS.map(() => '?').join(', ')})
  ON CONFLICT(id) DO UPDATE SET ${RECORD_COLS.filter((c) => !IMMUTABLE_RECORD_COLS.has(c))
    .map((c) => `${c} = excluded.${c}`)
    .join(', ')};`;

export type UpsertRecordInput = Partial<Omit<CanonicalRecord, 'hlcUpdated'>>;

export type UpsertLinkInput = Pick<CanonicalLink, 'sourceId' | 'targetId' | 'relationType'> &
  Partial<Omit<CanonicalLink, 'sourceId' | 'targetId' | 'relationType' | 'hlcUpdated'>>;

export interface GetLinksForRecordOptions {
  readonly direction?: 'all' | 'outgoing' | 'incoming';
  readonly relationType?: string;
  readonly scopeCarnetId?: UUIDv7 | null;
  readonly includeDeleted?: boolean;
}

export interface PurgeBriqueFacetResult {
  readonly carnetId: UUIDv7;
  readonly briqueId: string;
  readonly purgedRecordsCount: number;
  readonly purgedLinksCount: number;
  readonly purgedDerivedCount: number;
}

type RecordRow = SqlRow & Record<(typeof RECORD_COLS)[number], SqlBindValue>;

interface LinkRow extends SqlRow {
  id: string; scope_carnet_id: string | null; source_id: string; target_id: string;
  relation_type: string; meta_json: string; schema_version: number;
  hlc_updated: string; deleted_at: string | null;
}

/** Borne toute taille de page dans `[1, MAX_PAGE_LIMIT]` (`<= 80`). */
export function clampPageLimit(limit?: number): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) return DEFAULT_PAGE_LIMIT;
  return Math.min(MAX_PAGE_LIMIT, Math.max(1, Math.trunc(limit)));
}

/** Construit une expression `FTS5 MATCH` sûre contre les opérateurs et caractères réservés. */
export function buildSafeFts5MatchQuery(rawQuery: string): string | null {
  const tokens = rawQuery.trim().split(/\s+/)
    .map((tok) => tok.replace(/"/g, '').trim())
    .filter((tok) => tok.length > 0 && /[\p{L}\p{N}]/u.test(tok));
  return tokens.length > 0 ? tokens.map((tok) => `"${tok}"*`).join(' AND ') : null;
}

function logSyncOp(
  driver: SqlStorageDriver, ctx: SyncWriteContext,
  entityTable: 'records' | 'links' | 'spaces', entityId: UUIDv7,
  opKind: 'upsert_fields' | 'delete_tombstone' | 'purge_brique_facet',
  patch: JsonObject, schemaVersion?: number, nowMs?: number
): void {
  if (ctx.skipSyncJournal) return;
  appendSyncOp(driver, {
    hlc: ctx.hlc, deviceId: ctx.deviceId, actorUserId: ctx.actorUserId ?? null,
    entityTable, entityId, opKind, patch, schemaVersion, nowMs: nowMs ?? ctx.nowMs,
  });
}

function mergeFacetsPassThrough(
  existing: Record<string, JsonObject>,
  incoming?: Record<string, JsonObject>
): Record<string, JsonObject> {
  const merged: Record<string, JsonObject> = {};
  for (const [briqueId, obj] of Object.entries(existing)) merged[briqueId] = cloneJsonValue(obj);
  if (!incoming) return merged;
  for (const [briqueId, incomingObj] of Object.entries(incoming)) {
    if (!isPlainJsonObject(incomingObj)) continue;
    const prev = merged[briqueId] ? cloneJsonValue(merged[briqueId]) : {};
    for (const [prop, val] of Object.entries(incomingObj)) {
      if (val === undefined || (val === null && prev[prop] !== undefined && isPlainJsonObject(prev[prop]))) continue;
      prev[prop] = cloneJsonValue(val);
    }
    merged[briqueId] = prev;
  }
  return merged;
}

function extractFtsBodyText(facets: Record<string, JsonObject>): string {
  const chunks: string[] = [];
  const collect = (val: JsonValue): void => {
    if (typeof val === 'string') { const s = val.trim(); if (s) chunks.push(s); }
    else if (Array.isArray(val)) for (const item of val) collect(item);
    else if (isPlainJsonObject(val)) for (const child of Object.values(val)) collect(child);
  };
  for (const [briqueId, obj] of Object.entries(facets)) {
    if (briqueId !== UNKNOWN_FIELDS_STORAGE_KEY) collect(obj);
  }
  return chunks.join(' ');
}

function asStrOrNull(v: SqlBindValue): string | null { return typeof v === 'string' ? v : null; }
function asNumOrNull(v: SqlBindValue): number | null { return typeof v === 'number' ? v : null; }

function rowToCanonicalRecord(row: RecordRow): CanonicalRecord {
  const { bag, unknownFields } = unpackBagWithUnknown(row.facets_json, true);
  const reminders = safeParseJson<ReminderRule[]>(row.reminders_json, []);
  const fieldHlc = safeParseJson<Record<string, HlcTimestamp>>(row.field_hlc_json, {});
  const encryptedPayload = row.encrypted_payload ? safeParseJson<VaultEnvelope | null>(row.encrypted_payload, null) : null;
  return {
    id: String(row.id), ownerCarnetId: asStrOrNull(row.owner_carnet_id), parentId: asStrOrNull(row.parent_id),
    kind: String(row.kind) as RecordKind, rankKey: String(row.rank_key), title: String(row.title),
    timeMode: String(row.time_mode) as TimeMode, startLocal: asStrOrNull(row.start_local), endLocal: asStrOrNull(row.end_local),
    startTz: asStrOrNull(row.start_tz), endTz: asStrOrNull(row.end_tz), startUtcMs: asNumOrNull(row.start_utc_ms),
    endUtcMs: asNumOrNull(row.end_utc_ms), dueLocal: asStrOrNull(row.due_local), dueUtcMs: asNumOrNull(row.due_utc_ms),
    reminders: Array.isArray(reminders) ? reminders : [], statusCode: String(row.status_code) as SystemStatusCode,
    priorityCode: String(row.priority_code) as PriorityCode, facets: bag as Record<string, JsonObject>,
    fieldHlc: isPlainJsonObject(fieldHlc) ? (fieldHlc as Record<string, HlcTimestamp>) : {},
    vaultScope: asStrOrNull(row.vault_scope), encryptedPayload, schemaVersion: Number(row.schema_version),
    createdBy: asStrOrNull(row.created_by), updatedBy: asStrOrNull(row.updated_by),
    createdAtMs: Number(row.created_at_ms), updatedAtMs: Number(row.updated_at_ms), hlcUpdated: String(row.hlc_updated),
    archivedAtMs: asNumOrNull(row.archived_at_ms), archivePackId: asStrOrNull(row.archive_pack_id),
    sealedHash: asStrOrNull(row.sealed_hash), recurrenceOriginKey: asStrOrNull(row.recurrence_origin_key),
    trashedAtMs: asNumOrNull(row.trashed_at_ms), deletedAt: asStrOrNull(row.deleted_at),
    ...(unknownFields ? { unknownFields } : {}),
  };
}

function rowToCanonicalLink(row: LinkRow): CanonicalLink {
  const { bag, unknownFields } = unpackBagWithUnknown(row.meta_json, false);
  return {
    id: row.id, scopeCarnetId: row.scope_carnet_id, sourceId: row.source_id, targetId: row.target_id,
    relationType: row.relation_type, meta: bag as LinkMeta, schemaVersion: Number(row.schema_version),
    hlcUpdated: row.hlc_updated, deletedAt: row.deleted_at,
    ...(unknownFields ? { unknownFields } : {}),
  };
}

function syncRecordFts(driver: SqlStorageDriver, record: CanonicalRecord): void {
  driver.exec('DELETE FROM derived_fts WHERE record_id = ?;', [record.id]);
  if (record.vaultScope !== null || record.deletedAt !== null) return;
  driver.exec(
    'INSERT INTO derived_fts (record_id, owner_carnet_id, kind, title, body_text) VALUES (?, ?, ?, ?, ?);',
    [record.id, record.ownerCarnetId ?? '', record.kind, record.title, extractFtsBodyText(record.facets)]
  );
}

function businessSnapshot(r: CanonicalRecord): string {
  const { updatedAtMs: _u, updatedBy: _ub, hlcUpdated: _h, fieldHlc: _f, createdAtMs: _c, createdBy: _cb, ...rest } = r;
  return JSON.stringify(rest);
}

/** Lit une fiche `CanonicalRecord` par identifiant (`null` si absente ou purgée). */
export function getRecordById(driver: SqlStorageDriver, recordId: UUIDv7, options: { readonly includeDeleted?: boolean } = {}): CanonicalRecord | null {
  const sql = options.includeDeleted ? 'SELECT * FROM records WHERE id = ?;' : 'SELECT * FROM records WHERE id = ? AND deleted_at IS NULL;';
  const row = driver.queryOne<RecordRow>(sql, [recordId]);
  return row ? rowToCanonicalRecord(row) : null;
}

/** Crée ou met à jour atomiquement un `CanonicalRecord` (`UUIDv7` & `created_at_ms` immuables, `FTS5` hors `vault_scope`, `sync_journal`). */
export function upsertRecord(driver: SqlStorageDriver, input: UpsertRecordInput, ctx: SyncWriteContext): CanonicalRecord {
  const nowMs = Math.trunc(ctx.nowMs ?? Date.now());
  return driver.transaction(() => {
    const existingRow = input.id ? driver.queryOne<RecordRow>('SELECT * FROM records WHERE id = ?;', [input.id]) : null;
    if (existingRow && existingRow.deleted_at !== null && input.deletedAt === undefined) {
      throw new Error(`Identifiant UUIDv7 déjà purgé définitivement (réutilisation interdite) : "${String(existingRow.id)}"`);
    }

    const ex = existingRow ? rowToCanonicalRecord(existingRow) : null;
    const pick = <K extends keyof UpsertRecordInput, D>(key: K, fallback: D): NonNullable<UpsertRecordInput[K]> | D =>
      input[key] !== undefined ? (input[key] as NonNullable<UpsertRecordInput[K]>) : (ex ? (ex[key] as NonNullable<UpsertRecordInput[K]>) : fallback);

    const id = ex ? ex.id : (input.id?.trim() || generateUuidV7(nowMs));
    const facets = mergeFacetsPassThrough(ex?.facets ?? {}, input.facets);
    const unknownFields = mergeUnknownFieldsBag(ex?.unknownFields, input.unknownFields);
    const createdAtMs = ex ? ex.createdAtMs : Math.trunc(input.createdAtMs ?? nowMs);
    const createdBy = ex ? ex.createdBy : (input.createdBy ?? ctx.actorUserId ?? null);

    const candidate: CanonicalRecord = {
      id, ownerCarnetId: pick('ownerCarnetId', null), parentId: pick('parentId', null),
      kind: pick('kind', 'element'), rankKey: pick('rankKey', 'a0'), title: pick('title', ''),
      timeMode: pick('timeMode', 'none'), startLocal: pick('startLocal', null), endLocal: pick('endLocal', null),
      startTz: pick('startTz', null), endTz: pick('endTz', null), startUtcMs: pick('startUtcMs', null),
      endUtcMs: pick('endUtcMs', null), dueLocal: pick('dueLocal', null), dueUtcMs: pick('dueUtcMs', null),
      reminders: input.reminders !== undefined ? [...input.reminders] : (ex?.reminders ?? []),
      statusCode: pick('statusCode', 'active'), priorityCode: pick('priorityCode', 'normale'),
      facets, fieldHlc: { ...(ex?.fieldHlc ?? {}), ...(input.fieldHlc ?? {}) },
      vaultScope: pick('vaultScope', null), encryptedPayload: pick('encryptedPayload', null),
      schemaVersion: pick('schemaVersion', 1), createdBy, updatedBy: ex?.updatedBy ?? ctx.actorUserId ?? null,
      createdAtMs, updatedAtMs: ex ? ex.updatedAtMs : Math.trunc(input.updatedAtMs ?? createdAtMs),
      hlcUpdated: ctx.hlc, archivedAtMs: pick('archivedAtMs', null), archivePackId: pick('archivePackId', null),
      sealedHash: pick('sealedHash', null), recurrenceOriginKey: pick('recurrenceOriginKey', null),
      trashedAtMs: pick('trashedAtMs', null), deletedAt: pick('deletedAt', null),
      ...(unknownFields ? { unknownFields } : {}),
    };

    const businessChanged = !ex || businessSnapshot(candidate) !== businessSnapshot(ex);
    const fieldHlc: Record<string, HlcTimestamp> = { ...candidate.fieldHlc };
    if (businessChanged) {
      fieldHlc.title = ctx.hlc;
      fieldHlc.statusCode = ctx.hlc;
      for (const briqueId of Object.keys(input.facets ?? {})) {
        const briqueObj = input.facets?.[briqueId];
        if (isPlainJsonObject(briqueObj)) {
          for (const prop of Object.keys(briqueObj)) fieldHlc[`facets.${briqueId}.${prop}`] = ctx.hlc;
        }
      }
    }

    const saved: CanonicalRecord = {
      ...candidate,
      fieldHlc,
      updatedAtMs: ex ? (businessChanged && !ctx.isSyncOrReindex ? nowMs : ex.updatedAtMs) : candidate.updatedAtMs,
      updatedBy: businessChanged && !ctx.isSyncOrReindex
        ? (ctx.actorUserId ?? input.updatedBy ?? ex?.updatedBy ?? null)
        : candidate.updatedBy,
    };

    driver.exec(UPSERT_RECORD_SQL, [
      saved.id, saved.ownerCarnetId, saved.parentId, saved.kind, saved.rankKey, saved.title, saved.timeMode,
      saved.startLocal, saved.endLocal, saved.startTz, saved.endTz, saved.startUtcMs, saved.endUtcMs,
      saved.dueLocal, saved.dueUtcMs, JSON.stringify(saved.reminders), saved.statusCode, saved.priorityCode,
      packBagWithUnknown(saved.facets, saved.unknownFields), JSON.stringify(saved.fieldHlc),
      saved.vaultScope, saved.encryptedPayload ? JSON.stringify(saved.encryptedPayload) : null,
      saved.schemaVersion, saved.createdBy, saved.updatedBy, saved.createdAtMs, saved.updatedAtMs,
      saved.hlcUpdated, saved.archivedAtMs, saved.archivePackId, saved.sealedHash,
      saved.recurrenceOriginKey, saved.trashedAtMs, saved.deletedAt,
    ]);
    syncRecordFts(driver, saved);

    logSyncOp(driver, ctx, 'records', saved.id, saved.deletedAt ? 'delete_tombstone' : 'upsert_fields', {
      ownerCarnetId: saved.ownerCarnetId, parentId: saved.parentId, kind: saved.kind,
      rankKey: saved.rankKey, statusCode: saved.statusCode, priorityCode: saved.priorityCode,
      vaultScope: saved.vaultScope, deletedAt: saved.deletedAt,
      ...(saved.vaultScope === null ? { title: saved.title, facets: saved.facets } : {}),
      ...(saved.unknownFields ? { unknownFields: saved.unknownFields } : {}),
    }, saved.schemaVersion, nowMs);
    return saved;
  });
}

/** Pose un tombstone daté (`deleted_at = ctx.hlc`) sur une fiche, nettoie FTS/DFV et journalise. */
export function deleteRecordTombstone(driver: SqlStorageDriver, recordId: UUIDv7, ctx: SyncWriteContext): boolean {
  return driver.transaction(() => {
    if (!driver.queryOne<{ id: string }>('SELECT id FROM records WHERE id = ? AND deleted_at IS NULL;', [recordId])) return false;
    driver.exec('UPDATE records SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [ctx.hlc, ctx.hlc, recordId]);
    driver.exec('DELETE FROM derived_fts WHERE record_id = ?;', [recordId]);
    driver.exec('DELETE FROM derived_field_values WHERE record_id = ?;', [recordId]);
    logSyncOp(driver, ctx, 'records', recordId, 'delete_tombstone', { deletedAt: ctx.hlc });
    return true;
  });
}

/** Exécute une requête paginée stricte (`1..80` l.) sur `records` avec filtrage SQL + `FTS5`. */
export function queryRecordsPage(driver: SqlStorageDriver, query: PaginatedRecordsQuery): PaginatedRecordsPage {
  const limit = clampPageLimit(query.limit);
  const offset = Math.max(0, Number.isFinite(query.offset) ? Math.trunc(query.offset) : 0);
  const where: string[] = ['r.deleted_at IS NULL'];
  const params: SqlBindValue[] = [];
  let joinSql = '';

  if (query.ownerCarnetId === null) where.push('r.owner_carnet_id IS NULL');
  else { where.push('r.owner_carnet_id = ?'); params.push(query.ownerCarnetId); }
  if (query.kind !== undefined) { where.push('r.kind = ?'); params.push(query.kind); }
  if (query.parentId === null) where.push('r.parent_id IS NULL');
  else if (query.parentId !== undefined) { where.push('r.parent_id = ?'); params.push(query.parentId); }
  if (!query.includeArchived) where.push('r.archived_at_ms IS NULL');
  if (!query.includeTrashed) where.push('r.trashed_at_ms IS NULL');
  if (query.statusFilter && query.statusFilter.length > 0) {
    where.push(`r.status_code IN (${query.statusFilter.map(() => '?').join(', ')})`);
    params.push(...query.statusFilter);
  }
  if (query.searchQuery && query.searchQuery.trim().length > 0) {
    const ftsExpr = buildSafeFts5MatchQuery(query.searchQuery);
    if (ftsExpr) {
      joinSql = 'INNER JOIN derived_fts f ON f.record_id = r.id';
      where.push('derived_fts MATCH ?', 'r.vault_scope IS NULL');
      params.push(ftsExpr);
    }
  }

  const whereSql = where.join(' AND ');
  const totalCount = Number(driver.queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM records r ${joinSql} WHERE ${whereSql};`, params)?.cnt ?? 0);
  const items = driver.query<RecordRow>(
    `SELECT r.* FROM records r ${joinSql} WHERE ${whereSql} ORDER BY r.rank_key ASC, r.id ASC LIMIT ? OFFSET ?;`,
    [...params, limit, offset]
  ).map(rowToCanonicalRecord);
  const hasMore = offset + items.length < totalCount;
  return { items, totalCount, hasMore, nextOffset: hasMore ? offset + items.length : null };
}

/** Crée ou met à jour un lien orienté (`sourceId -> targetId`) ; `targetLabelSnapshot` est omis si la cible est sous `vault_scope`. */
export function upsertLink(driver: SqlStorageDriver, input: UpsertLinkInput, ctx: SyncWriteContext): CanonicalLink {
  const nowMs = Math.trunc(ctx.nowMs ?? Date.now());
  return driver.transaction(() => {
    const existingRow = input.id ? driver.queryOne<LinkRow>('SELECT * FROM links WHERE id = ?;', [input.id]) : null;
    const ex = existingRow ? rowToCanonicalLink(existingRow) : null;
    const id = ex ? ex.id : (input.id?.trim() || generateUuidV7(nowMs));
    const scopeCarnetId = input.scopeCarnetId !== undefined ? input.scopeCarnetId : (ex?.scopeCarnetId ?? null);
    const schemaVersion = input.schemaVersion ?? ex?.schemaVersion ?? 1;
    const deletedAt = input.deletedAt !== undefined ? input.deletedAt : (ex?.deletedAt ?? null);

    const targetRow = driver.queryOne<{ title: string; vault_scope: string | null; deleted_at: string | null }>(
      'SELECT title, vault_scope, deleted_at FROM records WHERE id = ?;', [input.targetId]
    );
    const targetIsVault = ctx.targetIsVaultScoped === true || (targetRow !== null && targetRow.vault_scope !== null);
    const mergedMeta: JsonObject = {};
    for (const [k, v] of Object.entries(ex?.meta ?? {})) if (v !== undefined) mergedMeta[k] = cloneJsonValue(v);
    for (const [k, v] of Object.entries(input.meta ?? {})) {
      if (v === undefined || (v === null && mergedMeta[k] !== undefined && isPlainJsonObject(mergedMeta[k]))) continue;
      mergedMeta[k] = cloneJsonValue(v);
    }
    if (targetIsVault) {
      delete mergedMeta.targetLabelSnapshot;
      delete mergedMeta.target_label_snapshot;
    } else if (targetRow && targetRow.deleted_at === null) {
      const snap = typeof input.meta?.targetLabelSnapshot === 'string' && input.meta.targetLabelSnapshot.length > 0
        ? input.meta.targetLabelSnapshot : targetRow.title;
      if (snap) mergedMeta.targetLabelSnapshot = snap;
    }

    const unknownFields = mergeUnknownFieldsBag(ex?.unknownFields, input.unknownFields);
    driver.exec(
      `INSERT INTO links (id, scope_carnet_id, source_id, target_id, relation_type, meta_json, schema_version, hlc_updated, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET
         scope_carnet_id = excluded.scope_carnet_id, source_id = excluded.source_id, target_id = excluded.target_id,
         relation_type = excluded.relation_type, meta_json = excluded.meta_json, schema_version = excluded.schema_version,
         hlc_updated = excluded.hlc_updated, deleted_at = excluded.deleted_at;`,
      [id, scopeCarnetId, input.sourceId, input.targetId, input.relationType, packBagWithUnknown(mergedMeta, unknownFields), schemaVersion, ctx.hlc, deletedAt]
    );
    logSyncOp(driver, ctx, 'links', id, deletedAt ? 'delete_tombstone' : 'upsert_fields', {
      scopeCarnetId, sourceId: input.sourceId, targetId: input.targetId, relationType: input.relationType, meta: mergedMeta, deletedAt,
    }, schemaVersion, nowMs);

    return {
      id, scopeCarnetId, sourceId: input.sourceId, targetId: input.targetId, relationType: input.relationType,
      meta: mergedMeta as LinkMeta, schemaVersion, hlcUpdated: ctx.hlc, deletedAt,
      ...(unknownFields ? { unknownFields } : {}),
    };
  });
}

/** Pose un tombstone daté (`deleted_at = ctx.hlc`) sur un lien et journalise l'opération. */
export function deleteLinkTombstone(driver: SqlStorageDriver, linkId: UUIDv7, ctx: SyncWriteContext): boolean {
  return driver.transaction(() => {
    if (!driver.queryOne<{ id: string }>('SELECT id FROM links WHERE id = ? AND deleted_at IS NULL;', [linkId])) return false;
    driver.exec('UPDATE links SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [ctx.hlc, ctx.hlc, linkId]);
    logSyncOp(driver, ctx, 'links', linkId, 'delete_tombstone', { deletedAt: ctx.hlc });
    return true;
  });
}

/** Retourne les liens orientés reliés à `recordId` (sortants, entrants ou les deux). */
export function getLinksForRecord(driver: SqlStorageDriver, recordId: UUIDv7, options: GetLinksForRecordOptions = {}): CanonicalLink[] {
  const dir = options.direction ?? 'all';
  const where: string[] = [];
  const params: SqlBindValue[] = [];
  if (dir === 'outgoing') { where.push('source_id = ?'); params.push(recordId); }
  else if (dir === 'incoming') { where.push('target_id = ?'); params.push(recordId); }
  else { where.push('(source_id = ? OR target_id = ?)'); params.push(recordId, recordId); }
  if (!options.includeDeleted) where.push('deleted_at IS NULL');
  if (options.relationType !== undefined) { where.push('relation_type = ?'); params.push(options.relationType); }
  if (options.scopeCarnetId === null) where.push('scope_carnet_id IS NULL');
  else if (options.scopeCarnetId !== undefined) { where.push('scope_carnet_id = ?'); params.push(options.scopeCarnetId); }
  return driver.query<LinkRow>(`SELECT * FROM links WHERE ${where.join(' AND ')} ORDER BY id ASC;`, params).map(rowToCanonicalLink);
}

/** Compte exactement les liens entrants actifs pointant vers `targetRecordId` (avertissement pré-purge). */
export function countIncomingLinks(driver: SqlStorageDriver, targetRecordId: UUIDv7): number {
  return Number(driver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM links WHERE target_id = ? AND deleted_at IS NULL;', [targetRecordId])?.cnt ?? 0);
}

/** Purge chirurgicale `Option B` (« Zéro Trace ») d'une brique sur un Carnet sans toucher aux fiches transversales (`owner_carnet_id IS NULL`). */
export function purgeBriqueFacetZeroTrace(
  driver: SqlStorageDriver, carnetId: UUIDv7, briqueId: string, ctx: SyncWriteContext
): PurgeBriqueFacetResult {
  const safeCarnetId = carnetId.trim();
  const safeBriqueId = briqueId.trim();
  if (!safeCarnetId || !safeBriqueId) throw new Error('purgeBriqueFacetZeroTrace requiert carnetId et briqueId non vides.');

  return driver.transaction(() => {
    const rows = driver.query<RecordRow>('SELECT * FROM records WHERE owner_carnet_id = ?;', [safeCarnetId]);
    let purgedRecordsCount = 0;

    for (const row of rows) {
      const { bag, unknownFields } = unpackBagWithUnknown(row.facets_json, true);
      if (!(safeBriqueId in bag)) continue;
      delete bag[safeBriqueId];
      const fieldHlc = safeParseJson<Record<string, HlcTimestamp>>(row.field_hlc_json, {});
      for (const k of Object.keys(fieldHlc)) {
        if (k === `facets.${safeBriqueId}` || k.startsWith(`facets.${safeBriqueId}.`)) delete fieldHlc[k];
      }
      const nextFacetsJson = packBagWithUnknown(bag, unknownFields);
      const nextFieldHlcJson = JSON.stringify(fieldHlc);
      driver.exec('UPDATE records SET facets_json = ?, field_hlc_json = ?, hlc_updated = ? WHERE id = ?;', [nextFacetsJson, nextFieldHlcJson, ctx.hlc, row.id]);
      syncRecordFts(driver, rowToCanonicalRecord({ ...row, facets_json: nextFacetsJson, field_hlc_json: nextFieldHlcJson, hlc_updated: ctx.hlc }));
      purgedRecordsCount += 1;
    }

    const dfvWhere = 'owner_carnet_id = ? AND (field_key = ? OR field_key LIKE ? OR field_key LIKE ?)';
    const dfvParams: SqlBindValue[] = [safeCarnetId, safeBriqueId, `${safeBriqueId}.%`, `facets.${safeBriqueId}.%`];
    const purgedDerivedCount = Number(driver.queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM derived_field_values WHERE ${dfvWhere};`, dfvParams)?.cnt ?? 0);
    if (purgedDerivedCount > 0) driver.exec(`DELETE FROM derived_field_values WHERE ${dfvWhere};`, dfvParams);

    let purgedLinksCount = 0;
    if (safeBriqueId === 'acteurs' || safeBriqueId === 'ressources') {
      const targetKinds = safeBriqueId === 'acteurs' ? TRANSVERSAL_ACTOR_KINDS : TRANSVERSAL_RESOURCE_KINDS;
      const scopedLinks = driver.query<{ id: string }>(
        `SELECT l.id FROM links l LEFT JOIN records t ON t.id = l.target_id
         WHERE l.scope_carnet_id = ? AND l.deleted_at IS NULL
           AND (t.kind IN (${targetKinds.map(() => '?').join(', ')}) OR l.relation_type LIKE ? OR l.relation_type = ?);`,
        [safeCarnetId, ...targetKinds, safeBriqueId === 'acteurs' ? 'acteur%' : 'ressource%', safeBriqueId === 'acteurs' ? 'actor' : 'resource']
      );
      for (const link of scopedLinks) {
        driver.exec('UPDATE links SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [ctx.hlc, ctx.hlc, link.id]);
        purgedLinksCount += 1;
      }
    }

    logSyncOp(driver, ctx, 'spaces', safeCarnetId, 'purge_brique_facet', { carnetId: safeCarnetId, briqueId: safeBriqueId });
    return { carnetId: safeCarnetId, briqueId: safeBriqueId, purgedRecordsCount, purgedLinksCount, purgedDerivedCount };
  });
}
