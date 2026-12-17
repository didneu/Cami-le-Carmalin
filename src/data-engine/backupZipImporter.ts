/**
 * @file src/data-engine/backupZipImporter.ts
 * @description Inspecteur & importateur d'archives ouvertes `.zip` (`ANNEXE_2 §12.8`) :
 *   - `inspectBackupZip` : valide `data/manifest.json` + `sha256_data` et compte les volumes sans modifier la base ;
 *   - `importCanonicalBackupZip` : modes `'smart_merge'` (défaut, fusion HLC `mergeFieldMapsWithHlc`, option
 *     décochée `restoreDeletedItems` à HLC frais + `sync_journal`) ou `'full_replace'` (hook pré-remplacement,
 *     préservation 100 % `local_device_kv`), reconstruction `derived_fts` hors `vault_scope`/`deleted_at`,
 *     `ProgressEvent` (`0 -> 100 %`) et support `AbortSignal`.
 *   Inversion de dépendance stricte : reçoit `zipCodec: ZipCodecContract` en paramètre.
 */

import type { ProgressEvent } from '../contracts/commands.ts';
import type { HlcTimestamp, JsonObject, JsonValue, MediaKind, MediaStorageState, PriorityCode, ReminderRule, SystemStatusCode, TimeMode, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace, LinkMeta, MediaBlobMeta, RecordKind, SpaceKind, VaultEnvelope, ZipCodecContract } from '../contracts/store.ts';
import { compareHlc, createHlcClock, formatHlc, parseHlc, type HlcClock } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { BACKUP_DATA_PATHS, BACKUP_FORMAT_VERSION, computeBackupDataSha256, extractFtsBodyTextFromFacets, isSpaceVaultProtected, mapSqlRowToRecord, mapSqlRowToSpace, type BackupManifest } from './backupZipExporter.ts';
import { getDeviceKv } from './spacesRepository.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  appendSyncOp, isPlainJsonObject, mergeFieldMapsWithHlc, mergeUnknownFieldsBag,
  packBagWithUnknown, unpackBagWithUnknown,
} from './syncJournalWriter.ts';

export type BackupIntegrityErrorCode = 'INVALID_ARCHIVE' | 'UNSUPPORTED_FORMAT' | 'MISSING_DATA_FILE' | 'CHECKSUM_MISMATCH' | 'INVALID_JSONL';
export class BackupIntegrityError extends Error {
  readonly code: BackupIntegrityErrorCode;
  constructor(code: BackupIntegrityErrorCode, message: string) { super(message); this.name = 'BackupIntegrityError'; this.code = code; }
}

export type BackupRestoreMode = 'smart_merge' | 'full_replace';
export interface BackupInspectionCounts {
  readonly spaces: number; readonly carnets: number; readonly activeRecords: number;
  readonly deletedRecords: number; readonly trashedRecords: number; readonly links: number;
  readonly mediaBlobs: number; readonly vaultCarnets: number; readonly vaultRecords: number;
}
export interface BackupInspectionReport {
  readonly valid: true; readonly manifest: BackupManifest; readonly counts: BackupInspectionCounts;
  readonly hasHumanCsv: boolean; readonly hasDictionaryCsv: boolean;
}
export interface ImportBackupZipOptions {
  readonly mode?: BackupRestoreMode; readonly restoreDeletedItems?: boolean;
  readonly onBeforeDestructiveReplace?: () => Promise<void> | void;
  readonly deviceId?: UUIDv7; readonly actorUserId?: UUIDv7 | null; readonly now?: () => number;
  readonly operationId?: string; readonly onProgress?: (ev: ProgressEvent) => void; readonly signal?: AbortSignal;
}
export interface ImportBackupZipResult {
  readonly mode: BackupRestoreMode; readonly manifest: BackupManifest; readonly rebuiltFtsCount: number;
  readonly restoredCounts: {
    readonly spaces: number; readonly carnets: number; readonly records: number; readonly links: number;
    readonly mediaBlobs: number; readonly resurrectedRecords: number; readonly skippedDeletedRecords: number;
  };
}
interface ParsedBundle {
  readonly manifest: BackupManifest; readonly spaces: CanonicalSpace[]; readonly records: CanonicalRecord[];
  readonly links: CanonicalLink[]; readonly mediaBlobs: MediaBlobMeta[];
  readonly hasHumanCsv: boolean; readonly hasDictionaryCsv: boolean;
}

const dec = new TextDecoder('utf-8');
const asStr = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const asNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const makeUpsertSql = (table: string, cols: readonly string[], immutable: readonly string[] = ['id']): string =>
  `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ON CONFLICT(id) DO UPDATE SET ${cols.filter((c) => !immutable.includes(c)).map((c) => `${c} = excluded.${c}`).join(', ')};`;

const KNOWN_SPACE_KEYS = new Set(['id', 'kind', 'name', 'templateId', 'payload', 'fieldHlc', 'schemaVersion', 'hlcUpdated', 'deletedAt', 'unknownFields']);
const KNOWN_LINK_KEYS = new Set(['id', 'scopeCarnetId', 'sourceId', 'targetId', 'relationType', 'meta', 'schemaVersion', 'hlcUpdated', 'deletedAt', 'unknownFields']);
const KNOWN_RECORD_KEYS = new Set([
  'id', 'ownerCarnetId', 'parentId', 'kind', 'rankKey', 'title', 'timeMode', 'startLocal', 'endLocal',
  'startTz', 'endTz', 'startUtcMs', 'endUtcMs', 'dueLocal', 'dueUtcMs', 'reminders', 'statusCode',
  'priorityCode', 'facets', 'fieldHlc', 'vaultScope', 'encryptedPayload', 'schemaVersion', 'createdBy',
  'updatedBy', 'createdAtMs', 'updatedAtMs', 'hlcUpdated', 'archivedAtMs', 'archivePackId', 'sealedHash',
  'recurrenceOriginKey', 'trashedAtMs', 'deletedAt', 'unknownFields',
]);
const RECORD_CORE_KEYS = [
  'ownerCarnetId', 'parentId', 'kind', 'rankKey', 'title', 'timeMode', 'startLocal', 'endLocal',
  'startTz', 'endTz', 'startUtcMs', 'endUtcMs', 'dueLocal', 'dueUtcMs', 'reminders', 'statusCode',
  'priorityCode', 'archivedAtMs', 'archivePackId', 'sealedHash', 'recurrenceOriginKey', 'trashedAtMs',
] as const;

const UPSERT_SPACE_SQL = makeUpsertSql('spaces', ['id', 'kind', 'name', 'template_id', 'payload_json', 'field_hlc_json', 'schema_version', 'hlc_updated', 'deleted_at']);
const UPSERT_LINK_SQL = makeUpsertSql('links', ['id', 'scope_carnet_id', 'source_id', 'target_id', 'relation_type', 'meta_json', 'schema_version', 'hlc_updated', 'deleted_at']);
const UPSERT_RECORD_SQL = makeUpsertSql('records', ['id', 'owner_carnet_id', 'parent_id', 'kind', 'rank_key', 'title', 'time_mode', 'start_local', 'end_local', 'start_tz', 'end_tz', 'start_utc_ms', 'end_utc_ms', 'due_local', 'due_utc_ms', 'reminders_json', 'status_code', 'priority_code', 'facets_json', 'field_hlc_json', 'vault_scope', 'encrypted_payload', 'schema_version', 'created_by', 'updated_by', 'created_at_ms', 'updated_at_ms', 'hlc_updated', 'archived_at_ms', 'archive_pack_id', 'sealed_hash', 'recurrence_origin_key', 'trashed_at_ms', 'deleted_at'], ['id', 'created_by', 'created_at_ms']);
const UPSERT_MEDIA_SQL = makeUpsertSql('media_blobs', ['id', 'sha256', 'media_kind', 'mime_type', 'byte_size', 'duration_ms', 'width', 'height', 'thumbnail_blob_id', 'vault_scope', 'iv_b64', 'storage_state', 'archive_ref', 'schema_version', 'hlc_updated', 'deleted_at']);

function extractUnknown(obj: JsonObject, known: ReadonlySet<string>): Record<string, JsonValue> | undefined {
  const extra: Record<string, JsonValue> = {};
  for (const [k, v] of Object.entries(obj)) if (!known.has(k) && v !== undefined && v !== null) extra[k] = v;
  return mergeUnknownFieldsBag(isPlainJsonObject(obj.unknownFields) ? obj.unknownFields : undefined, Object.keys(extra).length > 0 ? extra : undefined);
}

function parseJsonl(bytes: Uint8Array, path: string): JsonObject[] {
  const raw = dec.decode(bytes);
  if (!raw.trim()) return [];
  const out: JsonObject[] = [];
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    let parsed: unknown;
    try { parsed = JSON.parse(line); } catch { throw new BackupIntegrityError('INVALID_JSONL', `Ligne JSON invalide dans ${path} (ligne ${i + 1}).`); }
    if (!isPlainJsonObject(parsed)) throw new BackupIntegrityError('INVALID_JSONL', `Objet JSON attendu dans ${path} (ligne ${i + 1}).`);
    out.push(parsed);
  }
  return out;
}

const parseSpace = (o: JsonObject): CanonicalSpace => {
  const unknownFields = extractUnknown(o, KNOWN_SPACE_KEYS);
  return {
    id: String(o.id), kind: String(o.kind) as SpaceKind, name: String(o.name ?? ''), templateId: asStr(o.templateId),
    payload: isPlainJsonObject(o.payload) ? o.payload : {},
    fieldHlc: isPlainJsonObject(o.fieldHlc) ? (o.fieldHlc as Record<string, HlcTimestamp>) : {},
    schemaVersion: asNum(o.schemaVersion) ?? 1, hlcUpdated: String(o.hlcUpdated), deletedAt: asStr(o.deletedAt),
    ...(unknownFields ? { unknownFields } : {}),
  };
};

const parseRecord = (o: JsonObject): CanonicalRecord => {
  const unknownFields = extractUnknown(o, KNOWN_RECORD_KEYS);
  return {
    id: String(o.id), ownerCarnetId: asStr(o.ownerCarnetId), parentId: asStr(o.parentId),
    kind: String(o.kind ?? 'element') as RecordKind, rankKey: String(o.rankKey ?? 'a0'), title: String(o.title ?? ''),
    timeMode: String(o.timeMode ?? 'none') as TimeMode, startLocal: asStr(o.startLocal), endLocal: asStr(o.endLocal),
    startTz: asStr(o.startTz), endTz: asStr(o.endTz), startUtcMs: asNum(o.startUtcMs), endUtcMs: asNum(o.endUtcMs),
    dueLocal: asStr(o.dueLocal), dueUtcMs: asNum(o.dueUtcMs),
    reminders: Array.isArray(o.reminders) ? (o.reminders as unknown as ReminderRule[]) : [],
    statusCode: String(o.statusCode ?? 'active') as SystemStatusCode, priorityCode: String(o.priorityCode ?? 'normale') as PriorityCode,
    facets: isPlainJsonObject(o.facets) ? (o.facets as Record<string, JsonObject>) : {},
    fieldHlc: isPlainJsonObject(o.fieldHlc) ? (o.fieldHlc as Record<string, HlcTimestamp>) : {},
    vaultScope: asStr(o.vaultScope),
    encryptedPayload: isPlainJsonObject(o.encryptedPayload) ? (o.encryptedPayload as unknown as VaultEnvelope) : null,
    schemaVersion: asNum(o.schemaVersion) ?? 1, createdBy: asStr(o.createdBy), updatedBy: asStr(o.updatedBy),
    createdAtMs: asNum(o.createdAtMs) ?? 0, updatedAtMs: asNum(o.updatedAtMs) ?? 0, hlcUpdated: String(o.hlcUpdated),
    archivedAtMs: asNum(o.archivedAtMs), archivePackId: asStr(o.archivePackId), sealedHash: asStr(o.sealedHash),
    recurrenceOriginKey: asStr(o.recurrenceOriginKey), trashedAtMs: asNum(o.trashedAtMs), deletedAt: asStr(o.deletedAt),
    ...(unknownFields ? { unknownFields } : {}),
  };
};

const parseLink = (o: JsonObject): CanonicalLink => {
  const unknownFields = extractUnknown(o, KNOWN_LINK_KEYS);
  return {
    id: String(o.id), scopeCarnetId: asStr(o.scopeCarnetId), sourceId: String(o.sourceId), targetId: String(o.targetId),
    relationType: String(o.relationType), meta: isPlainJsonObject(o.meta) ? (o.meta as LinkMeta) : {},
    schemaVersion: asNum(o.schemaVersion) ?? 1, hlcUpdated: String(o.hlcUpdated), deletedAt: asStr(o.deletedAt),
    ...(unknownFields ? { unknownFields } : {}),
  };
};

const parseMedia = (o: JsonObject): MediaBlobMeta => ({
  id: String(o.id), sha256: String(o.sha256), mediaKind: String(o.mediaKind) as MediaKind, mimeType: String(o.mimeType),
  byteSize: asNum(o.byteSize) ?? 0, durationMs: asNum(o.durationMs), width: asNum(o.width), height: asNum(o.height),
  thumbnailBlobId: asStr(o.thumbnailBlobId), vaultScope: asStr(o.vaultScope), ivB64: asStr(o.ivB64),
  storageState: String(o.storageState ?? 'local_only') as MediaStorageState, archiveRef: asStr(o.archiveRef),
  schemaVersion: asNum(o.schemaVersion) ?? 1, hlcUpdated: String(o.hlcUpdated), deletedAt: asStr(o.deletedAt),
});

async function extractAndVerify(bytes: Uint8Array, zipCodec: ZipCodecContract): Promise<ParsedBundle> {
  const entries = await zipCodec.extractZip(bytes);
  const byPath = new Map(entries.map((e) => [e.path, e.data] as const));
  const manifestBytes = byPath.get('data/manifest.json');
  if (!manifestBytes) throw new BackupIntegrityError('MISSING_DATA_FILE', 'Archive invalide : data/manifest.json manquant.');

  let m: unknown;
  try { m = JSON.parse(dec.decode(manifestBytes)); } catch { throw new BackupIntegrityError('INVALID_ARCHIVE', 'data/manifest.json illisible.'); }
  if (!isPlainJsonObject(m)) throw new BackupIntegrityError('INVALID_ARCHIVE', 'data/manifest.json mal formé.');
  if (m.format_version !== BACKUP_FORMAT_VERSION) throw new BackupIntegrityError('UNSUPPORTED_FORMAT', `Version non prise en charge : ${String(m.format_version)}.`);
  if (typeof m.sha256_data !== 'string' || !/^[0-9a-f]{64}$/i.test(m.sha256_data)) throw new BackupIntegrityError('INVALID_ARCHIVE', 'Empreinte sha256_data invalide.');
  for (const p of BACKUP_DATA_PATHS) if (!byPath.has(p)) throw new BackupIntegrityError('MISSING_DATA_FILE', `Fichier requis manquant : ${p}.`);

  const dataFiles = {
    'data/spaces.jsonl': byPath.get('data/spaces.jsonl')!, 'data/records.jsonl': byPath.get('data/records.jsonl')!,
    'data/links.jsonl': byPath.get('data/links.jsonl')!, 'data/media_blobs.jsonl': byPath.get('data/media_blobs.jsonl')!,
  } as const;
  if ((await computeBackupDataSha256(dataFiles)) !== m.sha256_data.toLowerCase()) {
    throw new BackupIntegrityError('CHECKSUM_MISMATCH', 'Intégrité compromise : sha256_data ne correspond pas au contenu de l’archive.');
  }
  return {
    manifest: m as unknown as BackupManifest,
    spaces: parseJsonl(dataFiles['data/spaces.jsonl'], 'data/spaces.jsonl').map(parseSpace),
    records: parseJsonl(dataFiles['data/records.jsonl'], 'data/records.jsonl').map(parseRecord),
    links: parseJsonl(dataFiles['data/links.jsonl'], 'data/links.jsonl').map(parseLink),
    mediaBlobs: parseJsonl(dataFiles['data/media_blobs.jsonl'], 'data/media_blobs.jsonl').map(parseMedia),
    hasHumanCsv: byPath.has('lecture_humaine/elements.csv') || byPath.has('lecture_humaine/carnets.csv'),
    hasDictionaryCsv: byPath.has('lecture_humaine/Dictionnaire_donnees.csv'),
  };
}

/** Valide `manifest.json` + `sha256_data` et calcule l'aperçu des volumes sans toucher à SQLite. */
export async function inspectBackupZip(bytes: Uint8Array, zipCodec: ZipCodecContract): Promise<BackupInspectionReport> {
  const b = await extractAndVerify(bytes, zipCodec);
  const vaultCarnetIds = new Set<string>();
  for (const r of b.records) if (r.vaultScope !== null && r.ownerCarnetId) vaultCarnetIds.add(r.ownerCarnetId);
  for (const s of b.spaces) if (isSpaceVaultProtected(s, vaultCarnetIds)) vaultCarnetIds.add(s.id);
  const activeCarnets = b.spaces.filter((s) => s.deletedAt === null && (s.kind === 'carnet' || s.kind === 'meta_carnet'));
  return {
    valid: true, manifest: b.manifest, hasHumanCsv: b.hasHumanCsv, hasDictionaryCsv: b.hasDictionaryCsv,
    counts: {
      spaces: b.spaces.length, carnets: activeCarnets.length,
      activeRecords: b.records.filter((r) => r.deletedAt === null && r.statusCode !== 'supprime').length,
      deletedRecords: b.records.filter((r) => r.deletedAt !== null || r.statusCode === 'supprime').length,
      trashedRecords: b.records.filter((r) => r.deletedAt === null && r.trashedAtMs !== null).length,
      links: b.links.filter((l) => l.deletedAt === null).length,
      mediaBlobs: b.mediaBlobs.filter((m) => m.deletedAt === null).length,
      vaultCarnets: activeCarnets.filter((s) => vaultCarnetIds.has(s.id)).length,
      vaultRecords: b.records.filter((r) => r.vaultScope !== null || (r.ownerCarnetId !== null && vaultCarnetIds.has(r.ownerCarnetId))).length,
    },
  };
}

const writeSpace = (d: SqlStorageDriver, s: CanonicalSpace): void => d.exec(UPSERT_SPACE_SQL, [s.id, s.kind, s.name, s.templateId, packBagWithUnknown(s.payload, s.unknownFields), JSON.stringify(s.fieldHlc), s.schemaVersion, s.hlcUpdated, s.deletedAt]);
const writeRecord = (d: SqlStorageDriver, r: CanonicalRecord): void => d.exec(UPSERT_RECORD_SQL, [r.id, r.ownerCarnetId, r.parentId, r.kind, r.rankKey, r.title, r.timeMode, r.startLocal, r.endLocal, r.startTz, r.endTz, r.startUtcMs, r.endUtcMs, r.dueLocal, r.dueUtcMs, JSON.stringify(r.reminders), r.statusCode, r.priorityCode, packBagWithUnknown(r.facets, r.unknownFields), JSON.stringify(r.fieldHlc), r.vaultScope, r.encryptedPayload ? JSON.stringify(r.encryptedPayload) : null, r.schemaVersion, r.createdBy, r.updatedBy, r.createdAtMs, r.updatedAtMs, r.hlcUpdated, r.archivedAtMs, r.archivePackId, r.sealedHash, r.recurrenceOriginKey, r.trashedAtMs, r.deletedAt]);
const writeLink = (d: SqlStorageDriver, l: CanonicalLink): void => d.exec(UPSERT_LINK_SQL, [l.id, l.scopeCarnetId, l.sourceId, l.targetId, l.relationType, packBagWithUnknown(l.meta, l.unknownFields), l.schemaVersion, l.hlcUpdated, l.deletedAt]);
const writeMedia = (d: SqlStorageDriver, m: MediaBlobMeta): void => d.exec(UPSERT_MEDIA_SQL, [m.id, m.sha256, m.mediaKind, m.mimeType, m.byteSize, m.durationMs, m.width, m.height, m.thumbnailBlobId, m.vaultScope, m.ivB64, m.storageState, m.archiveRef, m.schemaVersion, m.hlcUpdated, m.deletedAt]);

function nextFreshHlcAbove(clock: HlcClock, deviceId: string, floors: ReadonlyArray<HlcTimestamp | null | undefined>): HlcTimestamp {
  let candidate = clock.tick();
  let maxFloor: HlcTimestamp | null = null;
  for (const h of floors) if (h && (!maxFloor || compareHlc(h, maxFloor) > 0)) maxFloor = h;
  if (maxFloor && compareHlc(candidate, maxFloor) <= 0) {
    const p = parseHlc(maxFloor);
    if (p) candidate = formatHlc({ physicalMs: p.counter < 0xffff ? p.physicalMs : p.physicalMs + 1, counter: p.counter < 0xffff ? p.counter + 1 : 0, deviceId });
  }
  return candidate;
}

function mergeGroupedHlc(
  localMap: JsonObject, localHlc: Record<string, HlcTimestamp>,
  entries: ReadonlyArray<readonly [HlcTimestamp, string, JsonValue | undefined]>, isVaultLocked: boolean
): { merged: JsonObject; fieldHlc: Record<string, HlcTimestamp> } {
  const byHlc = new Map<HlcTimestamp, Record<string, JsonValue | undefined>>();
  for (const [hlc, k, v] of entries) { const b = byHlc.get(hlc) ?? {}; b[k] = v; byHlc.set(hlc, b); }
  let curObj = localMap, curHlc = localHlc;
  for (const [hlc, patch] of byHlc.entries()) {
    const res = mergeFieldMapsWithHlc(curObj, curHlc, patch, hlc, { isVaultLocked });
    curObj = res.merged; curHlc = res.fieldHlc;
  }
  return { merged: curObj, fieldHlc: curHlc };
}

function mergeActiveSpace(local: CanonicalSpace, incoming: CanonicalSpace): CanonicalSpace {
  const localMap: JsonObject = { name: local.name, templateId: local.templateId };
  const localHlc: Record<string, HlcTimestamp> = { name: local.fieldHlc.name ?? local.hlcUpdated, templateId: local.fieldHlc.templateId ?? local.hlcUpdated, ...local.fieldHlc };
  for (const [k, v] of Object.entries(local.payload)) { localMap[`payload.${k}`] = v; localHlc[`payload.${k}`] ??= local.hlcUpdated; }
  const ops: Array<[HlcTimestamp, string, JsonValue | undefined]> = [
    [incoming.fieldHlc.name ?? incoming.hlcUpdated, 'name', incoming.name],
    [incoming.fieldHlc.templateId ?? incoming.hlcUpdated, 'templateId', incoming.templateId],
    ...Object.entries(incoming.payload).map(([k, v]): [HlcTimestamp, string, JsonValue] => [incoming.fieldHlc[`payload.${k}`] ?? incoming.hlcUpdated, `payload.${k}`, v]),
  ];
  const { merged, fieldHlc } = mergeGroupedHlc(localMap, localHlc, ops, false);
  const payload: JsonObject = {};
  for (const [k, v] of Object.entries(merged)) if (k.startsWith('payload.')) payload[k.slice(8)] = v;
  const unknownFields = mergeUnknownFieldsBag(local.unknownFields, incoming.unknownFields);
  return {
    ...local, name: String(merged.name ?? local.name), templateId: asStr(merged.templateId), payload, fieldHlc,
    schemaVersion: Math.max(local.schemaVersion, incoming.schemaVersion),
    hlcUpdated: compareHlc(incoming.hlcUpdated, local.hlcUpdated) > 0 ? incoming.hlcUpdated : local.hlcUpdated,
    ...(unknownFields ? { unknownFields } : {}),
  };
}

function mergeActiveRecord(local: CanonicalRecord, incoming: CanonicalRecord): CanonicalRecord {
  const isVault = local.vaultScope !== null || incoming.vaultScope !== null;
  const localMap: JsonObject = { facets: local.facets as unknown as JsonObject };
  const localHlc: Record<string, HlcTimestamp> = { ...local.fieldHlc };
  for (const k of RECORD_CORE_KEYS) { localMap[k] = local[k] as unknown as JsonValue; localHlc[k] ??= local.hlcUpdated; }
  for (const [bId, bObj] of Object.entries(local.facets)) if (isPlainJsonObject(bObj)) for (const p of Object.keys(bObj)) localHlc[`facets.${bId}.${p}`] ??= local.hlcUpdated;
  const ops: Array<[HlcTimestamp, string, JsonValue | undefined]> = RECORD_CORE_KEYS.map((k) => [incoming.fieldHlc[k] ?? incoming.hlcUpdated, k, incoming[k] as unknown as JsonValue]);
  for (const [bId, bObj] of Object.entries(incoming.facets)) if (isPlainJsonObject(bObj)) for (const [p, v] of Object.entries(bObj)) ops.push([incoming.fieldHlc[`facets.${bId}.${p}`] ?? incoming.hlcUpdated, `facets.${bId}.${p}`, v]);

  const { merged: c, fieldHlc } = mergeGroupedHlc(localMap, localHlc, ops, isVault);
  const incomingNewer = compareHlc(incoming.hlcUpdated, local.hlcUpdated) > 0;
  const unknownFields = mergeUnknownFieldsBag(local.unknownFields, incoming.unknownFields);
  return {
    ...local, ownerCarnetId: asStr(c.ownerCarnetId), parentId: asStr(c.parentId), kind: String(c.kind ?? local.kind) as RecordKind,
    rankKey: String(c.rankKey ?? local.rankKey), title: String(c.title ?? local.title), timeMode: String(c.timeMode ?? local.timeMode) as TimeMode,
    startLocal: asStr(c.startLocal), endLocal: asStr(c.endLocal), startTz: asStr(c.startTz), endTz: asStr(c.endTz),
    startUtcMs: asNum(c.startUtcMs), endUtcMs: asNum(c.endUtcMs), dueLocal: asStr(c.dueLocal), dueUtcMs: asNum(c.dueUtcMs),
    reminders: Array.isArray(c.reminders) ? (c.reminders as unknown as ReminderRule[]) : local.reminders,
    statusCode: String(c.statusCode ?? local.statusCode) as SystemStatusCode, priorityCode: String(c.priorityCode ?? local.priorityCode) as PriorityCode,
    facets: isPlainJsonObject(c.facets) ? (c.facets as Record<string, JsonObject>) : local.facets,
    fieldHlc, vaultScope: local.vaultScope ?? incoming.vaultScope,
    encryptedPayload: isVault && incomingNewer && incoming.encryptedPayload ? incoming.encryptedPayload : local.encryptedPayload,
    schemaVersion: Math.max(local.schemaVersion, incoming.schemaVersion), updatedBy: incomingNewer ? incoming.updatedBy : local.updatedBy,
    updatedAtMs: Math.max(local.updatedAtMs, incoming.updatedAtMs), hlcUpdated: incomingNewer ? incoming.hlcUpdated : local.hlcUpdated,
    archivedAtMs: asNum(c.archivedAtMs), archivePackId: asStr(c.archivePackId), sealedHash: asStr(c.sealedHash),
    recurrenceOriginKey: asStr(c.recurrenceOriginKey), trashedAtMs: asNum(c.trashedAtMs),
    ...(unknownFields ? { unknownFields } : {}),
  };
}

function rebuildDerivedFts(driver: SqlStorageDriver): number {
  driver.exec('DELETE FROM derived_fts;');
  const rows = driver.query<{ id: string; owner_carnet_id: string | null; kind: string; title: string; facets_json: string }>(
    'SELECT id, owner_carnet_id, kind, title, facets_json FROM records WHERE vault_scope IS NULL AND deleted_at IS NULL;'
  );
  for (const r of rows) {
    const { bag } = unpackBagWithUnknown(r.facets_json, true);
    driver.exec('INSERT INTO derived_fts (record_id, owner_carnet_id, kind, title, body_text) VALUES (?, ?, ?, ?, ?);',
      [r.id, r.owner_carnet_id ?? '', r.kind, r.title, extractFtsBodyTextFromFacets(bag as Record<string, JsonObject>)]);
  }
  return rows.length;
}

function checkAbort(signal: AbortSignal | undefined, emit: (p: number, key: string, done?: boolean, cancelled?: boolean) => void): void {
  if (!signal?.aborted) return;
  emit(100, 'progress.backup_import_cancelled', true, true);
  const err = new Error('Restauration de la sauvegarde annulée.');
  err.name = 'AbortError';
  throw err;
}

/** Restaure une archive `.zip` canonique en mode `'smart_merge'` (défaut) ou `'full_replace'`. */
export async function importCanonicalBackupZip(
  driver: SqlStorageDriver, bytes: Uint8Array, zipCodec: ZipCodecContract, options: ImportBackupZipOptions = {}
): Promise<ImportBackupZipResult> {
  const mode: BackupRestoreMode = options.mode ?? 'smart_merge';
  const restoreDeleted = options.restoreDeletedItems === true;
  const nowFn = options.now ?? Date.now;
  const opId = options.operationId ?? 'backup_import_zip';
  const emit = (percent: number, labelKey: string, done = false, cancelled = false): void => {
    options.onProgress?.({
      operationId: opId, source: 'data_worker', presentation: 'panel', phaseMode: 'determinate',
      labelKey, percent, cancellable: Boolean(options.signal), done, ...(cancelled ? { cancelled: true } : {}),
    });
  };
  emit(0, 'progress.backup_import_start');
  checkAbort(options.signal, emit);

  const bundle = await extractAndVerify(bytes, zipCodec);
  emit(25, 'progress.backup_import_verified');
  checkAbort(options.signal, emit);

  if (mode === 'full_replace' && options.onBeforeDestructiveReplace) {
    emit(35, 'progress.backup_import_safety_snapshot');
    await options.onBeforeDestructiveReplace();
    checkAbort(options.signal, emit);
  }

  const storedDevId = getDeviceKv<string>(driver, 'device_id');
  const deviceId = options.deviceId ?? (typeof storedDevId === 'string' && storedDevId.length > 0 ? storedDevId : generateUuidV7(nowFn()));
  const actorUserId = options.actorUserId ?? null;
  const hlcClock = createHlcClock(deviceId, nowFn);
  const counts = { spaces: 0, carnets: 0, records: 0, links: 0, mediaBlobs: 0, resurrectedRecords: 0, skippedDeletedRecords: 0 };
  let rebuiltFtsCount = 0;

  emit(50, 'progress.backup_import_apply');
  driver.transaction(() => {
    if (mode === 'full_replace') {
      for (const tbl of ['derived_fts', 'derived_field_values', 'records', 'links', 'spaces', 'media_blobs']) driver.exec(`DELETE FROM ${tbl};`);
      for (const s of bundle.spaces) { writeSpace(driver, s); counts.spaces += 1; if (s.deletedAt === null && (s.kind === 'carnet' || s.kind === 'meta_carnet')) counts.carnets += 1; }
      for (const r of bundle.records) { writeRecord(driver, r); counts.records += 1; }
      for (const l of bundle.links) { writeLink(driver, l); counts.links += 1; }
      for (const m of bundle.mediaBlobs) { writeMedia(driver, m); counts.mediaBlobs += 1; }
    } else {
      for (const inc of bundle.spaces) {
        checkAbort(options.signal, emit);
        const exRow = driver.queryOne<SqlRow>('SELECT * FROM spaces WHERE id = ?;', [inc.id]);
        const local = exRow ? mapSqlRowToSpace(exRow) : null;
        if ((!local && inc.deletedAt !== null && restoreDeleted) || (local && local.deletedAt !== null && restoreDeleted)) {
          const freshHlc = nextFreshHlcAbove(hlcClock, deviceId, [local?.hlcUpdated, local?.deletedAt, inc.hlcUpdated, inc.deletedAt]);
          const unknownFields = mergeUnknownFieldsBag(local?.unknownFields, inc.unknownFields);
          writeSpace(driver, { ...inc, deletedAt: null, hlcUpdated: freshHlc, ...(unknownFields ? { unknownFields } : {}) });
          appendSyncOp(driver, { hlc: freshHlc, deviceId, actorUserId, entityTable: 'spaces', entityId: inc.id, opKind: 'upsert_fields', patch: { name: inc.name, deletedAt: null }, schemaVersion: inc.schemaVersion, nowMs: nowFn() });
          counts.spaces += 1;
        } else if (!local) { writeSpace(driver, inc); counts.spaces += 1; }
        else if (local.deletedAt === null && inc.deletedAt === null) { writeSpace(driver, mergeActiveSpace(local, inc)); counts.spaces += 1; }
        if (inc.kind === 'carnet' || inc.kind === 'meta_carnet') counts.carnets += 1;
      }

      for (const inc of bundle.records) {
        checkAbort(options.signal, emit);
        const exRow = driver.queryOne<SqlRow>('SELECT * FROM records WHERE id = ?;', [inc.id]);
        const local = exRow ? mapSqlRowToRecord(exRow) : null;
        const localDel = local !== null && (local.deletedAt !== null || local.statusCode === 'supprime');
        const incDel = inc.deletedAt !== null || inc.statusCode === 'supprime';
        if (localDel || (!local && incDel)) {
          if (!restoreDeleted) { if (!local) writeRecord(driver, inc); counts.skippedDeletedRecords += 1; continue; }
          const freshHlc = nextFreshHlcAbove(hlcClock, deviceId, [local?.hlcUpdated, local?.deletedAt, inc.hlcUpdated, inc.deletedAt]);
          const unknownFields = mergeUnknownFieldsBag(local?.unknownFields, inc.unknownFields);
          const revived: CanonicalRecord = {
            ...inc, statusCode: inc.statusCode === 'supprime' ? 'active' : inc.statusCode, trashedAtMs: null, deletedAt: null,
            hlcUpdated: freshHlc, updatedAtMs: Math.trunc(nowFn()),
            fieldHlc: { ...inc.fieldHlc, statusCode: freshHlc, trashedAtMs: freshHlc, deletedAt: freshHlc },
            ...(unknownFields ? { unknownFields } : {}),
          };
          writeRecord(driver, revived);
          appendSyncOp(driver, {
            hlc: freshHlc, deviceId, actorUserId, entityTable: 'records', entityId: revived.id, opKind: 'upsert_fields',
            schemaVersion: revived.schemaVersion, nowMs: nowFn(),
            patch: { statusCode: revived.statusCode, trashedAtMs: null, deletedAt: null, ...(revived.vaultScope === null ? { title: revived.title } : {}) },
          });
          counts.resurrectedRecords += 1; counts.records += 1;
        } else if (!local) { writeRecord(driver, inc); counts.records += 1; }
        else if (incDel) {
          if (restoreDeleted) counts.records += 1;
          else if (compareHlc(inc.deletedAt ?? inc.hlcUpdated, local.hlcUpdated) > 0) { writeRecord(driver, inc); counts.skippedDeletedRecords += 1; }
        } else { writeRecord(driver, mergeActiveRecord(local, inc)); counts.records += 1; }
      }

      for (const inc of bundle.links) {
        checkAbort(options.signal, emit);
        const ex = driver.queryOne<SqlRow>('SELECT hlc_updated, deleted_at, meta_json FROM links WHERE id = ?;', [inc.id]);
        if (!ex) { writeLink(driver, inc); counts.links += 1; }
        else if (ex.deleted_at !== null && restoreDeleted) {
          const freshHlc = nextFreshHlcAbove(hlcClock, deviceId, [String(ex.hlc_updated), String(ex.deleted_at), inc.hlcUpdated]);
          writeLink(driver, { ...inc, deletedAt: null, hlcUpdated: freshHlc });
          counts.links += 1;
        } else if (ex.deleted_at === null && compareHlc(inc.hlcUpdated, String(ex.hlc_updated)) > 0) {
          const { unknownFields } = unpackBagWithUnknown(ex.meta_json, false);
          writeLink(driver, { ...inc, unknownFields: mergeUnknownFieldsBag(unknownFields, inc.unknownFields) });
          counts.links += 1;
        }
      }

      for (const inc of bundle.mediaBlobs) {
        const ex = driver.queryOne<{ hlc_updated: string; deleted_at: string | null }>('SELECT hlc_updated, deleted_at FROM media_blobs WHERE id = ?;', [inc.id]);
        if (!ex || (ex.deleted_at === null && compareHlc(inc.hlcUpdated, ex.hlc_updated) > 0)) { writeMedia(driver, inc); counts.mediaBlobs += 1; }
      }
    }
    rebuiltFtsCount = rebuildDerivedFts(driver);
  });

  emit(100, 'progress.backup_import_done', true);
  return { mode, manifest: bundle.manifest, restoredCounts: counts, rebuiltFtsCount };
}
