/**
 * @file src/data-engine/recordMappers.ts
 * @description Utilitaires SQL internes mutualisés du compartiment `src/data-engine/` :
 *   mapping lignes SQLite <-> types canoniques (`records`, `spaces`, `links`, `media_blobs`),
 *   requêtes `UPSERT` centralisées, extraction de texte FTS5 et helpers d'initialisation/snapshot.
 */

import type {
  HlcTimestamp,
  JsonObject,
  JsonValue,
  MediaKind,
  MediaStorageState,
  PriorityCode,
  ReminderRule,
  SystemStatusCode,
  TimeMode,
} from '../contracts/core.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  CoreRecordFacet,
  LinkMeta,
  MediaBlobMeta,
  RecordKind,
  SpaceKind,
  VaultEnvelope,
} from '../contracts/store.ts';
import type { SqlBindValue, SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  UNKNOWN_FIELDS_STORAGE_KEY,
  isPlainJsonObject,
  packBagWithUnknown,
  safeParseJson,
  unpackBagWithUnknown,
} from './syncJournalWriter.ts';

/** Version applicative de repli lorsque l'appelant n'injecte pas `APP_VERSION`. */
export const DEFAULT_FALLBACK_APP_VERSION = '2.0.0.0';

export const RECORD_COLS = [
  'id', 'owner_carnet_id', 'parent_id', 'kind', 'rank_key', 'title', 'time_mode',
  'start_local', 'end_local', 'start_tz', 'end_tz', 'start_utc_ms', 'end_utc_ms',
  'due_local', 'due_utc_ms', 'reminders_json', 'status_code', 'priority_code',
  'facets_json', 'field_hlc_json', 'vault_scope', 'encrypted_payload',
  'schema_version', 'created_by', 'updated_by', 'created_at_ms', 'updated_at_ms',
  'hlc_updated', 'archived_at_ms', 'archive_pack_id', 'sealed_hash',
  'recurrence_origin_key', 'trashed_at_ms', 'deleted_at',
] as const;

export const IMMUTABLE_RECORD_COLS: ReadonlySet<string> = new Set([
  'id',
  'created_by',
  'created_at_ms',
]);

const SPACE_COLS = [
  'id', 'kind', 'name', 'template_id', 'payload_json',
  'field_hlc_json', 'schema_version', 'hlc_updated', 'deleted_at',
] as const;

const LINK_COLS = [
  'id', 'scope_carnet_id', 'source_id', 'target_id', 'relation_type',
  'meta_json', 'schema_version', 'hlc_updated', 'deleted_at',
] as const;

const MEDIA_COLS = [
  'id', 'sha256', 'media_kind', 'mime_type', 'byte_size', 'duration_ms',
  'width', 'height', 'thumbnail_blob_id', 'vault_scope', 'iv_b64',
  'storage_state', 'archive_ref', 'schema_version', 'hlc_updated', 'deleted_at',
] as const;

const INSERT_INTO_TABLE_SQL = {
  records: 'INSERT INTO records',
  spaces: 'INSERT INTO spaces',
  links: 'INSERT INTO links',
  media_blobs: 'INSERT INTO media_blobs',
} as const;

function buildUpsertSql(
  table: keyof typeof INSERT_INTO_TABLE_SQL,
  cols: readonly string[],
  immutable: ReadonlySet<string> = new Set(['id'])
): string {
  const placeholders = cols.map(() => '?').join(', ');
  const updates = cols
    .filter((col) => !immutable.has(col))
    .map((col) => `${col} = excluded.${col}`)
    .join(', ');
  return `${INSERT_INTO_TABLE_SQL[table]} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updates};`;
}

export const UPSERT_RECORD_SQL = buildUpsertSql('records', RECORD_COLS, IMMUTABLE_RECORD_COLS);
export const UPSERT_SPACE_SQL = buildUpsertSql('spaces', SPACE_COLS);
export const UPSERT_LINK_SQL = buildUpsertSql('links', LINK_COLS);
export const UPSERT_MEDIA_SQL = buildUpsertSql('media_blobs', MEDIA_COLS);

/** Ensemble canonique des `6` niveaux de priorité reconnus en base (`I.1`). */
export const VALID_PRIORITY_CODES: ReadonlySet<PriorityCode> = new Set([
  'faible', 'normale', 'important', 'urgent', 'critique', 'super',
]);

export function asStrOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function asNumOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Normalise défensivement `priority_code` (`null`, `''`, `'null'` ou inconnu -> `null`). */
export function normalizePriorityCode(raw: unknown): PriorityCode | null {
  const str = asStrOrNull(raw);
  if (str === null) return null;
  const normalized = str.trim().toLowerCase();
  if (!normalized || normalized === 'null') return null;
  return VALID_PRIORITY_CODES.has(normalized as PriorityCode) ? (normalized as PriorityCode) : null;
}

/** Lit `{ description?, notes? }` depuis `facets.core` (`I.2`) sans muter `facets`. */
export function readCoreRecordFacet(facets: Record<string, JsonObject>): CoreRecordFacet {
  const rawCore = facets.core;
  if (!isPlainJsonObject(rawCore)) return {};
  const result: { description?: string | null; notes?: string | null } = {};
  if ('description' in rawCore) result.description = asStrOrNull(rawCore.description);
  if ('notes' in rawCore) result.notes = asStrOrNull(rawCore.notes);
  return result;
}

/** Fusionne `facets.core` en préservant les autres clés (`preTrashStatus`, autres facettes). */
export function mergeCoreRecordFacet(
  facets: Record<string, JsonObject>,
  patch: CoreRecordFacet
): Record<string, JsonObject> {
  const existingCore = isPlainJsonObject(facets.core) ? facets.core : {};
  const nextCore: JsonObject = { ...existingCore };
  if (patch.description !== undefined) nextCore.description = patch.description;
  if (patch.notes !== undefined) nextCore.notes = patch.notes;
  return { ...facets, core: nextCore };
}

/** Convertit une ligne SQL `records` en `CanonicalRecord`. */
export function rowToCanonicalRecord(row: SqlRow): CanonicalRecord {
  const { bag, unknownFields } = unpackBagWithUnknown(row.facets_json, true);
  const reminders = safeParseJson<ReminderRule[]>(row.reminders_json, []);
  const fieldHlc = safeParseJson<Record<string, HlcTimestamp>>(row.field_hlc_json, {});
  const encryptedPayload = row.encrypted_payload
    ? safeParseJson<VaultEnvelope | null>(row.encrypted_payload, null)
    : null;
  return {
    id: String(row.id),
    ownerCarnetId: asStrOrNull(row.owner_carnet_id),
    parentId: asStrOrNull(row.parent_id),
    kind: String(row.kind) as RecordKind,
    rankKey: String(row.rank_key),
    title: String(row.title),
    timeMode: String(row.time_mode) as TimeMode,
    startLocal: asStrOrNull(row.start_local),
    endLocal: asStrOrNull(row.end_local),
    startTz: asStrOrNull(row.start_tz),
    endTz: asStrOrNull(row.end_tz),
    startUtcMs: asNumOrNull(row.start_utc_ms),
    endUtcMs: asNumOrNull(row.end_utc_ms),
    dueLocal: asStrOrNull(row.due_local),
    dueUtcMs: asNumOrNull(row.due_utc_ms),
    reminders: Array.isArray(reminders) ? reminders : [],
    statusCode: String(row.status_code) as SystemStatusCode,
    priorityCode: normalizePriorityCode(row.priority_code),
    facets: bag as Record<string, JsonObject>,
    fieldHlc: isPlainJsonObject(fieldHlc) ? (fieldHlc as Record<string, HlcTimestamp>) : {},
    vaultScope: asStrOrNull(row.vault_scope),
    encryptedPayload,
    schemaVersion: Number(row.schema_version),
    createdBy: asStrOrNull(row.created_by),
    updatedBy: asStrOrNull(row.updated_by),
    createdAtMs: Number(row.created_at_ms),
    updatedAtMs: Number(row.updated_at_ms),
    hlcUpdated: String(row.hlc_updated),
    archivedAtMs: asNumOrNull(row.archived_at_ms),
    archivePackId: asStrOrNull(row.archive_pack_id),
    sealedHash: asStrOrNull(row.sealed_hash),
    recurrenceOriginKey: asStrOrNull(row.recurrence_origin_key),
    trashedAtMs: asNumOrNull(row.trashed_at_ms),
    deletedAt: asStrOrNull(row.deleted_at),
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Convertit une ligne SQL `spaces` en `CanonicalSpace`. */
export function rowToCanonicalSpace(row: SqlRow): CanonicalSpace {
  const { bag: payload, unknownFields } = unpackBagWithUnknown(row.payload_json, false);
  const parsedHlc = safeParseJson<Record<string, HlcTimestamp>>(row.field_hlc_json, {});
  const fieldHlc = isPlainJsonObject(parsedHlc) ? (parsedHlc as Record<string, HlcTimestamp>) : {};
  return {
    id: String(row.id),
    kind: String(row.kind) as SpaceKind,
    name: String(row.name),
    templateId: asStrOrNull(row.template_id),
    payload,
    fieldHlc,
    schemaVersion: Number(row.schema_version),
    hlcUpdated: String(row.hlc_updated),
    deletedAt: asStrOrNull(row.deleted_at),
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Convertit une ligne SQL `links` en `CanonicalLink`. */
export function rowToCanonicalLink(row: SqlRow): CanonicalLink {
  const { bag, unknownFields } = unpackBagWithUnknown(row.meta_json, false);
  return {
    id: String(row.id),
    scopeCarnetId: asStrOrNull(row.scope_carnet_id),
    sourceId: String(row.source_id),
    targetId: String(row.target_id),
    relationType: String(row.relation_type),
    meta: bag as LinkMeta,
    schemaVersion: Number(row.schema_version),
    hlcUpdated: String(row.hlc_updated),
    deletedAt: asStrOrNull(row.deleted_at),
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Convertit une ligne SQL `media_blobs` en `MediaBlobMeta`. */
export function rowToMediaBlobMeta(row: SqlRow): MediaBlobMeta {
  return {
    id: String(row.id),
    sha256: String(row.sha256),
    mediaKind: String(row.media_kind) as MediaKind,
    mimeType: String(row.mime_type),
    byteSize: Number(row.byte_size),
    durationMs: asNumOrNull(row.duration_ms),
    width: asNumOrNull(row.width),
    height: asNumOrNull(row.height),
    thumbnailBlobId: asStrOrNull(row.thumbnail_blob_id),
    vaultScope: asStrOrNull(row.vault_scope),
    ivB64: asStrOrNull(row.iv_b64),
    storageState: String(row.storage_state) as MediaStorageState,
    archiveRef: asStrOrNull(row.archive_ref),
    schemaVersion: Number(row.schema_version),
    hlcUpdated: String(row.hlc_updated),
    deletedAt: asStrOrNull(row.deleted_at),
  };
}

/** Sérialise un `CanonicalRecord` en tableau de paramètres pour `UPSERT_RECORD_SQL`. */
export function recordToUpsertParams(r: CanonicalRecord): SqlBindValue[] {
  return [
    r.id, r.ownerCarnetId, r.parentId, r.kind, r.rankKey, r.title, r.timeMode,
    r.startLocal, r.endLocal, r.startTz, r.endTz, r.startUtcMs, r.endUtcMs,
    r.dueLocal, r.dueUtcMs, JSON.stringify(r.reminders), r.statusCode, r.priorityCode ?? null,
    packBagWithUnknown(r.facets, r.unknownFields), JSON.stringify(r.fieldHlc),
    r.vaultScope, r.encryptedPayload ? JSON.stringify(r.encryptedPayload) : null,
    r.schemaVersion, r.createdBy, r.updatedBy, r.createdAtMs, r.updatedAtMs,
    r.hlcUpdated, r.archivedAtMs, r.archivePackId, r.sealedHash,
    r.recurrenceOriginKey, r.trashedAtMs, r.deletedAt,
  ];
}

/** Sérialise un `CanonicalSpace` en tableau de paramètres pour `UPSERT_SPACE_SQL`. */
export function spaceToUpsertParams(s: CanonicalSpace): SqlBindValue[] {
  return [
    s.id, s.kind, s.name, s.templateId, packBagWithUnknown(s.payload, s.unknownFields),
    JSON.stringify(s.fieldHlc), s.schemaVersion, s.hlcUpdated, s.deletedAt,
  ];
}

/** Sérialise un `CanonicalLink` en tableau de paramètres pour `UPSERT_LINK_SQL`. */
export function linkToUpsertParams(l: CanonicalLink): SqlBindValue[] {
  return [
    l.id, l.scopeCarnetId, l.sourceId, l.targetId, l.relationType,
    packBagWithUnknown(l.meta, l.unknownFields), l.schemaVersion, l.hlcUpdated, l.deletedAt,
  ];
}

/** Sérialise un `MediaBlobMeta` en tableau de paramètres pour `UPSERT_MEDIA_SQL`. */
export function mediaToUpsertParams(m: MediaBlobMeta): SqlBindValue[] {
  return [
    m.id, m.sha256, m.mediaKind, m.mimeType, m.byteSize, m.durationMs,
    m.width, m.height, m.thumbnailBlobId, m.vaultScope, m.ivB64,
    m.storageState, m.archiveRef, m.schemaVersion, m.hlcUpdated, m.deletedAt,
  ];
}

/** Extrait le texte indexable FTS5 d'une carte de facettes (hors `__unknown_fields__`). */
export function extractFtsBodyText(facets: Record<string, JsonObject>): string {
  const chunks: string[] = [];
  const collect = (val: JsonValue): void => {
    if (typeof val === 'string') {
      const s = val.trim();
      if (s) chunks.push(s);
    } else if (Array.isArray(val)) {
      for (const item of val) collect(item);
    } else if (isPlainJsonObject(val)) {
      for (const child of Object.values(val)) collect(child);
    }
  };
  for (const [briqueId, obj] of Object.entries(facets)) {
    if (briqueId !== UNKNOWN_FIELDS_STORAGE_KEY) collect(obj);
  }
  return chunks.join(' ');
}

/** Indique si la base SQLite contient déjà au moins une table ou vue applicative. */
export function hasExistingSchemaObjects(driver: SqlStorageDriver): boolean {
  const row = driver.queryOne<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'"
  );
  return (row?.cnt ?? 0) > 0;
}

/** Formate le nom de fichier canonique d'un snapshot pré-migration OPFS. */
export function formatPreMigrationSnapshotName(fromVersion: number): string {
  if (!Number.isInteger(fromVersion) || fromVersion < 0) {
    throw new RangeError(`Numéro de version pré-migration invalide : ${String(fromVersion)}`);
  }
  return `cami_pre_migration_v${fromVersion}.sqlite`;
}
