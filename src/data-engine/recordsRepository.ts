/**
 * @file src/data-engine/recordsRepository.ts
 * @description Dépôt canonique CRUD sur `records` & `links` :
 *   - écriture différentielle stricte `upsertRecord` (`0` op sync si inchangé, `priorityCode`
 *     nullable par défaut `I.1`, `preserveUpdatedAtMs` `I.8`, `derived_fts` hors coffre) ;
 *   - intégrité `links` (`target_label_snapshot` omis sur `vault_scope`, `countIncomingLinks`) ;
 *   - purge chirurgicale Fail-Closed `Option B` (`purgeBriqueFacetZeroTrace` via `moduleKeyUtils`,
 *     remise atomique `priority_code = NULL` pour `'priorites'`, isolation multi-instances `I.4`).
 *   Ré-exporte `queryRecordsPage` et `getRecordByRecurrenceOriginKey` depuis `./recordsQueryEngine.ts`.
 */

import type { HlcTimestamp, JsonObject, JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalLink, CanonicalRecord, LinkMeta } from '../contracts/store.ts';
import { assertPurgeableBriqueTarget } from '../compute/moduleKeyUtils.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { cloneJsonValue, computeDifferentialPatch, deepJsonEqual, isPlainJsonObject } from './hlcFieldMerger.ts';
import {
  UPSERT_LINK_SQL, UPSERT_RECORD_SQL, extractFtsBodyText,
  linkToUpsertParams, recordToUpsertParams, rowToCanonicalLink, rowToCanonicalRecord,
} from './recordMappers.ts';
import type { SqlBindValue, SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  appendSyncOp, mergeUnknownFieldsBag, packBagWithUnknown,
  safeParseJson, unpackBagWithUnknown, type SyncWriteContext,
} from './syncJournalWriter.ts';

export {
  DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, MIN_PAGE_LIMIT,
  buildSafeFts5MatchQuery, clampPageLimit, getRecordByRecurrenceOriginKey, queryRecordsPage,
} from './recordsQueryEngine.ts';

const TRANSVERSAL_ACTOR_KINDS: readonly string[] = ['person_physical', 'person_legal'];
const TRANSVERSAL_RESOURCE_KINDS: readonly string[] = ['shared_resource'];

const STRUCTURAL_RECORD_FIELDS = [
  'ownerCarnetId', 'parentId', 'kind', 'rankKey', 'statusCode', 'priorityCode', 'vaultScope',
  'archivedAtMs', 'archivePackId', 'sealedHash', 'recurrenceOriginKey', 'trashedAtMs', 'deletedAt',
] as const;

const CLEAR_RECORD_FIELDS = [
  'title', 'timeMode', 'startLocal', 'endLocal', 'startTz', 'endTz',
  'startUtcMs', 'endUtcMs', 'dueLocal', 'dueUtcMs', 'reminders',
] as const;

const TRACKED_LEVEL1_FIELDS = [...STRUCTURAL_RECORD_FIELDS, ...CLEAR_RECORD_FIELDS, 'encryptedPayload'] as const;
const CORE_INITIAL_HLC_FIELDS: ReadonlySet<string> = new Set([
  'ownerCarnetId', 'parentId', 'kind', 'rankKey', 'title', 'timeMode', 'statusCode',
]);

export type UpsertRecordInput = Partial<Omit<CanonicalRecord, 'hlcUpdated'>>;
export interface UpsertRecordOptions { readonly preserveUpdatedAtMs?: boolean; }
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
  existing: Record<string, JsonObject>, incoming?: Record<string, JsonObject>
): Record<string, JsonObject> {
  const merged: Record<string, JsonObject> = {};
  for (const [briqueId, obj] of Object.entries(existing)) merged[briqueId] = cloneJsonValue(obj);
  if (!incoming) return merged;
  for (const [briqueId, incomingObj] of Object.entries(incoming)) {
    if (!isPlainJsonObject(incomingObj)) continue;
    const prev = merged[briqueId] ? cloneJsonValue(merged[briqueId]) : {};
    for (const [prop, val] of Object.entries(incomingObj)) {
      if (val === undefined) continue;
      if (val === null && prev[prop] !== undefined && isPlainJsonObject(prev[prop])) continue;
      prev[prop] = cloneJsonValue(val);
    }
    merged[briqueId] = prev;
  }
  return merged;
}

function syncRecordFts(driver: SqlStorageDriver, record: CanonicalRecord): void {
  driver.exec('DELETE FROM derived_fts WHERE record_id = ?;', [record.id]);
  if (record.vaultScope !== null || record.deletedAt !== null) return;
  driver.exec(
    'INSERT INTO derived_fts (record_id, owner_carnet_id, kind, title, body_text) VALUES (?, ?, ?, ?, ?);',
    [record.id, record.ownerCarnetId ?? '', record.kind, record.title, extractFtsBodyText(record.facets)]
  );
}

function escapeLikePrefix(prefix: string): string {
  return prefix.replace(/[\\%_]/g, '\\$&');
}

function flattenRecordForDiff(record: CanonicalRecord): Record<string, JsonValue | undefined> {
  const flat: Record<string, JsonValue | undefined> = {};
  for (const field of STRUCTURAL_RECORD_FIELDS) flat[field] = record[field] as JsonValue;
  if (record.vaultScope === null) {
    for (const field of CLEAR_RECORD_FIELDS) flat[field] = record[field] as unknown as JsonValue;
    for (const [briqueKey, facetObj] of Object.entries(record.facets)) {
      if (!isPlainJsonObject(facetObj)) continue;
      for (const [prop, val] of Object.entries(facetObj)) {
        if (val !== undefined) flat[`facets.${briqueKey}.${prop}`] = val;
      }
    }
  } else {
    flat.encryptedPayload = record.encryptedPayload as unknown as JsonValue;
  }
  if (record.unknownFields && Object.keys(record.unknownFields).length > 0) flat.unknownFields = record.unknownFields;
  return flat;
}

function buildClearFieldsSnapshot(record: CanonicalRecord): JsonObject {
  const snap: JsonObject = { facets: record.facets };
  for (const field of CLEAR_RECORD_FIELDS) snap[field] = record[field] as unknown as JsonValue;
  return snap;
}

function buildFullRecordSyncPatch(saved: CanonicalRecord): JsonObject {
  const patch: JsonObject = { updatedAtMs: saved.updatedAtMs, updatedBy: saved.updatedBy };
  for (const field of STRUCTURAL_RECORD_FIELDS) patch[field] = saved[field] as JsonValue;
  if (saved.vaultScope === null) {
    for (const field of CLEAR_RECORD_FIELDS) patch[field] = saved[field] as unknown as JsonValue;
    patch.facets = saved.facets;
  } else {
    patch.encryptedPayload = saved.encryptedPayload as unknown as JsonValue;
  }
  if (saved.unknownFields) patch.unknownFields = saved.unknownFields;
  return patch;
}

/** Lit une fiche `CanonicalRecord` par identifiant (`null` si absente ou purgée). */
export function getRecordById(
  driver: SqlStorageDriver, recordId: UUIDv7, options: { readonly includeDeleted?: boolean } = {}
): CanonicalRecord | null {
  const sql = options.includeDeleted
    ? 'SELECT * FROM records WHERE id = ?;'
    : 'SELECT * FROM records WHERE id = ? AND deleted_at IS NULL;';
  const row = driver.queryOne<SqlRow>(sql, [recordId]);
  return row ? rowToCanonicalRecord(row) : null;
}

/**
 * Crée ou met à jour atomiquement un `CanonicalRecord` :
 * - `priorityCode` par défaut `null` (`I.1`), `UUIDv7` & `created_at_ms` immuables ;
 * - écriture strictement différentielle sur `sync_journal` (`0` op si aucun champ métier modifié) ;
 * - `options.preserveUpdatedAtMs` conserve `updatedAtMs` intact (ex. acquittement rappel `I.8`).
 */
export function upsertRecord(
  driver: SqlStorageDriver, input: UpsertRecordInput, ctx: SyncWriteContext, options?: UpsertRecordOptions
): CanonicalRecord {
  const nowMs = Math.trunc(ctx.nowMs ?? Date.now());
  return driver.transaction(() => {
    const existingRow = input.id ? driver.queryOne<SqlRow>('SELECT * FROM records WHERE id = ?;', [input.id]) : null;
    if (existingRow && existingRow.deleted_at !== null && input.deletedAt === undefined) {
      throw new Error(`Identifiant UUIDv7 déjà purgé définitivement (réutilisation interdite) : "${String(existingRow.id)}"`);
    }

    const ex = existingRow ? rowToCanonicalRecord(existingRow) : null;
    const pick = <K extends keyof UpsertRecordInput>(key: K, fallback: CanonicalRecord[K]): CanonicalRecord[K] =>
      input[key] !== undefined ? (input[key] as CanonicalRecord[K]) : ex ? ex[key] : fallback;

    const id = ex ? ex.id : input.id?.trim() || generateUuidV7(nowMs);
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
      statusCode: pick('statusCode', 'active'), priorityCode: pick('priorityCode', null),
      facets, fieldHlc: { ...(ex?.fieldHlc ?? {}), ...(input.fieldHlc ?? {}) },
      vaultScope: pick('vaultScope', null), encryptedPayload: pick('encryptedPayload', null),
      schemaVersion: pick('schemaVersion', 1), createdBy, updatedBy: ex?.updatedBy ?? ctx.actorUserId ?? null,
      createdAtMs, updatedAtMs: ex ? ex.updatedAtMs : Math.trunc(input.updatedAtMs ?? createdAtMs),
      hlcUpdated: ctx.hlc, archivedAtMs: pick('archivedAtMs', null), archivePackId: pick('archivePackId', null),
      sealedHash: pick('sealedHash', null), recurrenceOriginKey: pick('recurrenceOriginKey', null),
      trashedAtMs: pick('trashedAtMs', null), deletedAt: pick('deletedAt', null),
      ...(unknownFields ? { unknownFields } : {}),
    };

    if (ex) {
      const diff = computeDifferentialPatch(flattenRecordForDiff(ex), flattenRecordForDiff(candidate));
      const vaultLocalChanged =
        ex.vaultScope !== null &&
        candidate.vaultScope !== null &&
        !deepJsonEqual(buildClearFieldsSnapshot(ex), buildClearFieldsSnapshot(candidate));
      if (!diff.changed && !vaultLocalChanged) return ex;

      const fieldHlc: Record<string, HlcTimestamp> = { ...candidate.fieldHlc };
      for (const key of diff.changedKeys) {
        if (key !== 'unknownFields') fieldHlc[key] = ctx.hlc;
      }
      const keepUpdatedAt = ctx.isSyncOrReindex === true || options?.preserveUpdatedAtMs === true;
      const saved: CanonicalRecord = {
        ...candidate, fieldHlc,
        updatedAtMs: keepUpdatedAt ? ex.updatedAtMs : nowMs,
        updatedBy: keepUpdatedAt ? ex.updatedBy : (ctx.actorUserId ?? input.updatedBy ?? ex.updatedBy ?? null),
      };

      driver.exec(UPSERT_RECORD_SQL, recordToUpsertParams(saved));
      syncRecordFts(driver, saved);

      if (diff.changed) {
        const syncPatch: JsonObject = {};
        for (const [k, v] of Object.entries(diff.patch)) syncPatch[k] = v;
        if (saved.updatedAtMs !== ex.updatedAtMs) syncPatch.updatedAtMs = saved.updatedAtMs;
        if (saved.updatedBy !== ex.updatedBy) syncPatch.updatedBy = saved.updatedBy;
        logSyncOp(
          driver, ctx, 'records', saved.id,
          saved.deletedAt ? 'delete_tombstone' : 'upsert_fields', syncPatch, saved.schemaVersion, nowMs
        );
      }
      return saved;
    }

    const fieldHlc: Record<string, HlcTimestamp> = { ...candidate.fieldHlc };
    for (const field of TRACKED_LEVEL1_FIELDS) {
      const val = candidate[field];
      const isPopulated = val !== null && (!Array.isArray(val) || val.length > 0);
      if ((CORE_INITIAL_HLC_FIELDS.has(field) || isPopulated || input[field] !== undefined) && !input.fieldHlc?.[field]) {
        fieldHlc[field] = ctx.hlc;
      }
    }
    for (const [briqueId, briqueObj] of Object.entries(input.facets ?? {})) {
      if (!isPlainJsonObject(briqueObj)) continue;
      for (const [prop, incomingVal] of Object.entries(briqueObj)) {
        if (incomingVal !== undefined) fieldHlc[`facets.${briqueId}.${prop}`] = ctx.hlc;
      }
    }

    const saved: CanonicalRecord = {
      ...candidate, fieldHlc,
      updatedBy: !ctx.isSyncOrReindex ? (ctx.actorUserId ?? input.updatedBy ?? null) : candidate.updatedBy,
    };
    driver.exec(UPSERT_RECORD_SQL, recordToUpsertParams(saved));
    syncRecordFts(driver, saved);
    logSyncOp(
      driver, ctx, 'records', saved.id,
      saved.deletedAt ? 'delete_tombstone' : 'upsert_fields', buildFullRecordSyncPatch(saved), saved.schemaVersion, nowMs
    );
    return saved;
  });
}

/** Pose un tombstone daté (`deleted_at = ctx.hlc`) sur une fiche, nettoie FTS/DFV et journalise. */
export function deleteRecordTombstone(driver: SqlStorageDriver, recordId: UUIDv7, ctx: SyncWriteContext): boolean {
  return driver.transaction(() => {
    if (!driver.queryOne<{ id: string }>('SELECT id FROM records WHERE id = ? AND deleted_at IS NULL;', [recordId])) {
      return false;
    }
    driver.exec('UPDATE records SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [ctx.hlc, ctx.hlc, recordId]);
    driver.exec('DELETE FROM derived_fts WHERE record_id = ?;', [recordId]);
    driver.exec('DELETE FROM derived_field_values WHERE record_id = ?;', [recordId]);
    logSyncOp(driver, ctx, 'records', recordId, 'delete_tombstone', { deletedAt: ctx.hlc });
    return true;
  });
}

/** Crée ou met à jour un lien orienté ; `targetLabelSnapshot` est omis si cible `vault_scope`. */
export function upsertLink(driver: SqlStorageDriver, input: UpsertLinkInput, ctx: SyncWriteContext): CanonicalLink {
  const nowMs = Math.trunc(ctx.nowMs ?? Date.now());
  return driver.transaction(() => {
    const existingRow = input.id ? driver.queryOne<SqlRow>('SELECT * FROM links WHERE id = ?;', [input.id]) : null;
    const ex = existingRow ? rowToCanonicalLink(existingRow) : null;
    const id = ex ? ex.id : input.id?.trim() || generateUuidV7(nowMs);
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
    if (
      ex &&
      ex.scopeCarnetId === scopeCarnetId &&
      ex.sourceId === input.sourceId &&
      ex.targetId === input.targetId &&
      ex.relationType === input.relationType &&
      ex.schemaVersion === schemaVersion &&
      ex.deletedAt === deletedAt &&
      deepJsonEqual(ex.meta as JsonValue, mergedMeta) &&
      deepJsonEqual(
        ex.unknownFields as JsonValue | undefined,
        unknownFields as JsonValue | undefined
      )
    ) {
      return ex;
    }

    const saved: CanonicalLink = {
      id, scopeCarnetId, sourceId: input.sourceId, targetId: input.targetId, relationType: input.relationType,
      meta: mergedMeta as LinkMeta, schemaVersion, hlcUpdated: ctx.hlc, deletedAt,
      ...(unknownFields ? { unknownFields } : {}),
    };
    driver.exec(UPSERT_LINK_SQL, linkToUpsertParams(saved));
    logSyncOp(
      driver, ctx, 'links', id, deletedAt ? 'delete_tombstone' : 'upsert_fields',
      { scopeCarnetId, sourceId: input.sourceId, targetId: input.targetId, relationType: input.relationType, meta: mergedMeta, deletedAt },
      schemaVersion, nowMs
    );
    return saved;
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
export function getLinksForRecord(
  driver: SqlStorageDriver, recordId: UUIDv7, options: GetLinksForRecordOptions = {}
): CanonicalLink[] {
  const dir = options.direction ?? 'all';
  const where: string[] = [];
  const params: SqlBindValue[] = [];
  if (dir === 'outgoing') {
    where.push('source_id = ?');
    params.push(recordId);
  } else if (dir === 'incoming') {
    where.push('target_id = ?');
    params.push(recordId);
  } else {
    where.push('(source_id = ? OR target_id = ?)');
    params.push(recordId, recordId);
  }
  if (!options.includeDeleted) where.push('deleted_at IS NULL');
  if (options.relationType !== undefined) {
    where.push('relation_type = ?');
    params.push(options.relationType);
  }
  if (options.scopeCarnetId === null) {
    where.push('scope_carnet_id IS NULL');
  } else if (options.scopeCarnetId !== undefined) {
    where.push('scope_carnet_id = ?');
    params.push(options.scopeCarnetId);
  }
  return driver.query<SqlRow>(`SELECT * FROM links WHERE ${where.join(' AND ')} ORDER BY id ASC;`, params).map(rowToCanonicalLink);
}

/** Compte exactement les liens entrants actifs pointant vers `targetRecordId` (avertissement pré-purge). */
export function countIncomingLinks(driver: SqlStorageDriver, targetRecordId: UUIDv7): number {
  const row = driver.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM links WHERE target_id = ? AND deleted_at IS NULL;', [targetRecordId]
  );
  return Number(row?.cnt ?? 0);
}

/** Purge chirurgicale Fail-Closed `Option B` (« Zéro Trace ») d'une brique ou instance (`I.4`). */
export function purgeBriqueFacetZeroTrace(
  driver: SqlStorageDriver, carnetId: UUIDv7, briqueIdOrInstanceId: string, ctx: SyncWriteContext
): PurgeBriqueFacetResult {
  const safeCarnetId = typeof carnetId === 'string' ? carnetId.trim() : '';
  if (!safeCarnetId) throw new Error('VALIDATION_ERROR: purgeBriqueFacetZeroTrace requiert un carnetId non vide.');
  const check = assertPurgeableBriqueTarget(typeof briqueIdOrInstanceId === 'string' ? briqueIdOrInstanceId.trim() : '');
  if (!check.ok) throw new Error(check.reason);

  const { briqueId, instanceId, facetKey } = check;
  const isPrioritesPurge = briqueId === 'priorites';

  return driver.transaction(() => {
    const rows = driver.query<SqlRow>('SELECT * FROM records WHERE owner_carnet_id = ?;', [safeCarnetId]);
    let purgedRecordsCount = 0;

    for (const row of rows) {
      const { bag, unknownFields } = unpackBagWithUnknown(row.facets_json, true);
      const hasFacet = facetKey in bag;
      const hasPriorityCol = isPrioritesPurge && row.priority_code !== null;
      if (!hasFacet && !hasPriorityCol) continue;

      const fieldHlc = safeParseJson<Record<string, HlcTimestamp>>(row.field_hlc_json, {});
      if (hasFacet) {
        delete bag[facetKey];
        for (const k of Object.keys(fieldHlc)) {
          if (k === `facets.${facetKey}` || k.startsWith(`facets.${facetKey}.`)) delete fieldHlc[k];
        }
      }
      const nextPriorityCode = hasPriorityCol ? null : row.priority_code;
      if (hasPriorityCol) fieldHlc.priorityCode = ctx.hlc;
      const nextFacetsJson = packBagWithUnknown(bag, unknownFields);
      const nextFieldHlcJson = JSON.stringify(fieldHlc);

      driver.exec(
        'UPDATE records SET facets_json = ?, field_hlc_json = ?, priority_code = ?, hlc_updated = ? WHERE id = ?;',
        [nextFacetsJson, nextFieldHlcJson, nextPriorityCode, ctx.hlc, row.id]
      );
      syncRecordFts(driver, rowToCanonicalRecord({
        ...row, facets_json: nextFacetsJson, field_hlc_json: nextFieldHlcJson,
        priority_code: nextPriorityCode, hlc_updated: ctx.hlc,
      }));
      if (hasPriorityCol) {
        logSyncOp(driver, ctx, 'records', String(row.id), 'upsert_fields', { priorityCode: null }, Number(row.schema_version ?? 1));
      }
      purgedRecordsCount += 1;
    }

    const escapedTarget = escapeLikePrefix(facetKey);
    const dfvWhere =
      "owner_carnet_id = ? AND (field_key = ? OR field_key LIKE ? ESCAPE '\\' OR field_key LIKE ? ESCAPE '\\' OR field_key LIKE ? ESCAPE '\\')";
    const dfvParams: SqlBindValue[] = [
      safeCarnetId, facetKey, `${escapedTarget}:%`, `${escapedTarget}.%`, `facets.${escapedTarget}.%`,
    ];
    const purgedDerivedCount = Number(
      driver.queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM derived_field_values WHERE ${dfvWhere};`, dfvParams)?.cnt ?? 0
    );
    if (purgedDerivedCount > 0) driver.exec(`DELETE FROM derived_field_values WHERE ${dfvWhere};`, dfvParams);

    let purgedLinksCount = 0;
    if (briqueId === 'acteurs' || briqueId === 'ressources') {
      const targetKinds = briqueId === 'acteurs' ? TRANSVERSAL_ACTOR_KINDS : TRANSVERSAL_RESOURCE_KINDS;
      const scopedLinks = driver.query<{ id: string }>(
        `SELECT l.id FROM links l LEFT JOIN records t ON t.id = l.target_id
         WHERE l.scope_carnet_id = ? AND l.deleted_at IS NULL
           AND (t.kind IN (${targetKinds.map(() => '?').join(', ')}) OR l.relation_type LIKE ? OR l.relation_type = ?);`,
        [safeCarnetId, ...targetKinds, briqueId === 'acteurs' ? 'acteur%' : 'ressource%', briqueId === 'acteurs' ? 'actor' : 'resource']
      );
      for (const link of scopedLinks) {
        driver.exec('UPDATE links SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [ctx.hlc, ctx.hlc, link.id]);
        purgedLinksCount += 1;
      }
    }

    const spaceRow = driver.queryOne<SqlRow>(
      "SELECT * FROM spaces WHERE id = ? AND kind = 'carnet' AND deleted_at IS NULL;",
      [safeCarnetId]
    );
    if (spaceRow) {
      const { bag: spaceBag, unknownFields: spaceUnknown } = unpackBagWithUnknown(spaceRow.payload_json, false);
      if (facetKey in spaceBag) {
        delete spaceBag[facetKey];
        const spaceFieldHlc = safeParseJson<Record<string, HlcTimestamp>>(spaceRow.field_hlc_json, {});
        for (const k of Object.keys(spaceFieldHlc)) {
          if (k === `payload.${facetKey}` || k.startsWith(`payload.${facetKey}.`)) {
            delete spaceFieldHlc[k];
          }
        }
        driver.exec(
          'UPDATE spaces SET payload_json = ?, field_hlc_json = ?, hlc_updated = ? WHERE id = ?;',
          [packBagWithUnknown(spaceBag, spaceUnknown), JSON.stringify(spaceFieldHlc), ctx.hlc, safeCarnetId]
        );
      }
    }

    logSyncOp(driver, ctx, 'spaces', safeCarnetId, 'purge_brique_facet', {
      carnetId: safeCarnetId, briqueId: facetKey, ...(instanceId ? { instanceId } : {}),
    });
    return { carnetId: safeCarnetId, briqueId: facetKey, purgedRecordsCount, purgedLinksCount, purgedDerivedCount };
  });
}
