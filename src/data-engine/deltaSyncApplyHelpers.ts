/**
 * @file src/data-engine/deltaSyncApplyHelpers.ts
 * @description Application atomique `applyRemoteSyncOps` (`DeltaSync`, `4.1d.1`) :
 *   fusion `HLC` N1/N2, concaténation texte long `Option B`, `purge_brique_facet`,
 *   `delete_tombstone`, anti-écho `skipSyncJournal: true`, report `vault_scope` verrouillé.
 */

import type {
  HlcTimestamp, JsonObject, JsonValue, MediaKind, MediaStorageState,
  ReminderRule, SystemStatusCode, TimeMode, UUIDv7,
} from '../contracts/core.ts';
import type {
  CanonicalLink, CanonicalRecord, CanonicalSpace, LinkMeta, MediaBlobMeta,
  RecordKind, SpaceKind, SyncJournalEntry, VaultEnvelope,
} from '../contracts/store.ts';
import type { DeltaSyncApplyResult } from '../contracts/workers.ts';
import { compareHlc } from '../compute/hlc.ts';
import {
  MAX_DEFERRED_VAULT_OPS, MAX_SYNC_APPLY_OPS, SYNC_DEFERRED_VAULT_OPS_KV_KEY,
  checkSyncAbort, type ApplyRemoteSyncOpsOptions,
} from './deltaSyncTypes.ts';
import {
  cloneJsonValue, flattenSpacePayloadForHlc, isPlainJsonObject,
  mergeFieldMapsWithHlc, unflattenSpacePayloadFromHlc,
} from './hlcFieldMerger.ts';
import {
  UPSERT_LINK_SQL, UPSERT_MEDIA_SQL, UPSERT_RECORD_SQL, UPSERT_SPACE_SQL,
  asNumOrNull, asStrOrNull, extractFtsBodyText, linkToUpsertParams, mediaToUpsertParams,
  normalizePriorityCode, recordToUpsertParams, rowToCanonicalLink, rowToCanonicalRecord,
  rowToCanonicalSpace, rowToMediaBlobMeta, spaceToUpsertParams,
} from './recordMappers.ts';
import { purgeBriqueFacetZeroTrace } from './recordsRepository.ts';
import { getDeviceKv, setDeviceKv } from './spacesRepository.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import { mergeUnknownFieldsBag, safeParseJson } from './syncJournalWriter.ts';

const ALLOWED_SPACE_KINDS: ReadonlySet<string> = new Set([
  'carnet', 'meta_carnet', 'user_profile', 'user_blueprint',
  'user_module', 'shared_catalog', 'app_global_preferences',
]);

const VAULT_SENSITIVE_PATCH_KEYS: ReadonlySet<string> = new Set([
  'encryptedPayload', 'title', 'facets', 'notes', 'description',
  'startLocal', 'endLocal', 'startTz', 'endTz', 'startUtcMs', 'endUtcMs',
  'dueLocal', 'dueUtcMs', 'reminders',
]);

const RECORD_MERGE_KEYS = [
  'ownerCarnetId', 'parentId', 'kind', 'rankKey', 'title', 'timeMode',
  'startLocal', 'endLocal', 'startTz', 'endTz', 'startUtcMs', 'endUtcMs',
  'dueLocal', 'dueUtcMs', 'reminders', 'statusCode', 'priorityCode',
  'vaultScope', 'encryptedPayload', 'updatedBy', 'updatedAtMs',
  'archivedAtMs', 'archivePackId', 'sealedHash', 'recurrenceOriginKey',
  'trashedAtMs', 'deletedAt',
] as const;

function maxHlc(a: HlcTimestamp | null, b: HlcTimestamp | null | undefined): HlcTimestamp | null {
  if (!b) return a;
  if (!a) return b;
  return compareHlc(b, a) > 0 ? b : a;
}

function refreshRecordFts(driver: SqlStorageDriver, record: CanonicalRecord): void {
  driver.exec('DELETE FROM derived_fts WHERE record_id = ?;', [record.id]);
  if (record.vaultScope !== null || record.deletedAt !== null) return;
  driver.exec(
    'INSERT INTO derived_fts (record_id, owner_carnet_id, kind, title, body_text) VALUES (?, ?, ?, ?, ?);',
    [record.id, record.ownerCarnetId ?? '', record.kind, record.title, extractFtsBodyText(record.facets)]
  );
}

function collectLocalUnsyncedFields(driver: SqlStorageDriver): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const rows = driver.query<{ entity_table: string; entity_id: string; patch_json: string }>(
    'SELECT entity_table, entity_id, patch_json FROM sync_journal WHERE pushed_mask = 0 LIMIT ?;',
    [MAX_SYNC_APPLY_OPS]
  );
  for (const row of rows) {
    const key = `${row.entity_table}:${row.entity_id}`;
    const set = map.get(key) ?? new Set<string>();
    const patch = safeParseJson<JsonObject>(row.patch_json, {});
    for (const [field, val] of Object.entries(patch)) {
      set.add(field);
      if (field === 'facets' && isPlainJsonObject(val)) {
        for (const [bId, bObj] of Object.entries(val)) {
          if (!isPlainJsonObject(bObj)) continue;
          for (const prop of Object.keys(bObj)) set.add(`facets.${bId}.${prop}`);
        }
      }
    }
    map.set(key, set);
  }
  return map;
}

function recordDeferredVaultOp(driver: SqlStorageDriver, op: SyncJournalEntry, nowMs: number): void {
  const existing = getDeviceKv<SyncJournalEntry[]>(driver, SYNC_DEFERRED_VAULT_OPS_KV_KEY);
  const list = Array.isArray(existing) ? existing.slice(0, MAX_DEFERRED_VAULT_OPS) : [];
  if (list.some((item) => item && item.opId === op.opId)) return;
  if (list.length < MAX_DEFERRED_VAULT_OPS) {
    list.push(op);
    setDeviceKv(driver, SYNC_DEFERRED_VAULT_OPS_KV_KEY, list, nowMs);
  }
}

function hasVaultSensitiveKeys(patch: JsonObject): boolean {
  for (const key of Object.keys(patch)) {
    if (VAULT_SENSITIVE_PATCH_KEYS.has(key) || key.startsWith('facets.')) return true;
  }
  return false;
}

function extractFacetsFromPatch(patch: JsonObject): Record<string, JsonObject> {
  const facets: Record<string, JsonObject> = {};
  if (isPlainJsonObject(patch.facets)) {
    for (const [bId, bObj] of Object.entries(patch.facets)) {
      if (isPlainJsonObject(bObj)) facets[bId] = cloneJsonValue(bObj);
    }
  }
  for (const [k, v] of Object.entries(patch)) {
    if (!k.startsWith('facets.') || v === undefined) continue;
    const segs = k.split('.');
    if (segs.length < 3 || !segs[1]) continue;
    facets[segs[1]] ??= {};
    facets[segs[1]][segs.slice(2).join('.')] = cloneJsonValue(v);
  }
  return facets;
}

function assembleRecordFromMap(
  source: JsonObject,
  meta: {
    readonly id: UUIDv7;
    readonly base?: CanonicalRecord | null;
    readonly facets: Record<string, JsonObject>;
    readonly fieldHlc: Record<string, HlcTimestamp>;
    readonly op: SyncJournalEntry;
    readonly nowMs: number;
    readonly unknownFields?: Record<string, JsonValue>;
  }
): CanonicalRecord {
  const b = meta.base;
  const fallbackUpdated = asNumOrNull(source.updatedAtMs) ?? meta.nowMs;
  const encryptedPayload = isPlainJsonObject(source.encryptedPayload)
    ? (source.encryptedPayload as unknown as VaultEnvelope)
    : source.encryptedPayload === null
      ? null
      : (b?.encryptedPayload ?? null);

  return {
    id: meta.id,
    ownerCarnetId: asStrOrNull(source.ownerCarnetId),
    parentId: asStrOrNull(source.parentId),
    kind: String(source.kind ?? b?.kind ?? 'element') as RecordKind,
    rankKey: String(source.rankKey ?? b?.rankKey ?? 'a0'),
    title: String(source.title ?? b?.title ?? ''),
    timeMode: String(source.timeMode ?? b?.timeMode ?? 'none') as TimeMode,
    startLocal: asStrOrNull(source.startLocal),
    endLocal: asStrOrNull(source.endLocal),
    startTz: asStrOrNull(source.startTz),
    endTz: asStrOrNull(source.endTz),
    startUtcMs: asNumOrNull(source.startUtcMs),
    endUtcMs: asNumOrNull(source.endUtcMs),
    dueLocal: asStrOrNull(source.dueLocal),
    dueUtcMs: asNumOrNull(source.dueUtcMs),
    reminders: Array.isArray(source.reminders)
      ? (source.reminders as unknown as ReminderRule[])
      : (b?.reminders ?? []),
    statusCode: String(source.statusCode ?? b?.statusCode ?? 'active') as SystemStatusCode,
    priorityCode: normalizePriorityCode(source.priorityCode),
    facets: meta.facets,
    fieldHlc: meta.fieldHlc,
    vaultScope: asStrOrNull(source.vaultScope),
    encryptedPayload,
    schemaVersion: Math.max(b?.schemaVersion ?? 1, meta.op.schemaVersion ?? 1),
    createdBy: b ? b.createdBy : (asStrOrNull(source.createdBy) ?? meta.op.actorUserId ?? null),
    updatedBy: asStrOrNull(source.updatedBy) ?? b?.updatedBy ?? meta.op.actorUserId ?? null,
    createdAtMs: b ? b.createdAtMs : (asNumOrNull(source.createdAtMs) ?? fallbackUpdated),
    updatedAtMs: b ? Math.max(b.updatedAtMs, fallbackUpdated) : fallbackUpdated,
    hlcUpdated: maxHlc(b?.hlcUpdated ?? null, meta.op.hlc) ?? meta.op.hlc,
    archivedAtMs: asNumOrNull(source.archivedAtMs),
    archivePackId: asStrOrNull(source.archivePackId),
    sealedHash: asStrOrNull(source.sealedHash),
    recurrenceOriginKey: asStrOrNull(source.recurrenceOriginKey),
    trashedAtMs: asNumOrNull(source.trashedAtMs),
    deletedAt: asStrOrNull(source.deletedAt),
    ...(meta.unknownFields ? { unknownFields: meta.unknownFields } : {}),
  };
}

function applyRemoteRecordUpsert(
  driver: SqlStorageDriver,
  op: SyncJournalEntry,
  unsyncedFields: ReadonlySet<string> | undefined,
  options: ApplyRemoteSyncOpsOptions,
  nowMs: number
): { applied: boolean; longTextConflict: boolean; deferredVault: boolean } {
  const existingRow = driver.queryOne<SqlRow>('SELECT * FROM records WHERE id = ?;', [op.entityId]);
  const local = existingRow ? rowToCanonicalRecord(existingRow) : null;
  const isVault =
    (local !== null && local.vaultScope !== null) ||
    (typeof op.patch.vaultScope === 'string' && op.patch.vaultScope.length > 0);
  const vaultLocked = options.vaultLocked === true && isVault;
  const incomingUnknown = isPlainJsonObject(op.patch.unknownFields)
    ? op.patch.unknownFields
    : undefined;

  if (!local) {
    if (options.allowCreateFromPartialPatch === false && !('kind' in op.patch) && !('title' in op.patch)) {
      return { applied: false, longTextConflict: false, deferredVault: false };
    }
    if (vaultLocked && hasVaultSensitiveKeys(op.patch)) {
      recordDeferredVaultOp(driver, op, nowMs);
      return { applied: false, longTextConflict: false, deferredVault: true };
    }
    const fieldHlc: Record<string, HlcTimestamp> = {};
    for (const k of Object.keys(op.patch)) {
      if (k === 'facets' && isPlainJsonObject(op.patch.facets)) {
        for (const [bId, bObj] of Object.entries(op.patch.facets)) {
          if (!isPlainJsonObject(bObj)) continue;
          for (const prop of Object.keys(bObj)) fieldHlc[`facets.${bId}.${prop}`] = op.hlc;
        }
      } else if (k !== 'unknownFields') {
        fieldHlc[k] = op.hlc;
      }
    }
    const created = assembleRecordFromMap(op.patch, {
      id: op.entityId,
      facets: extractFacetsFromPatch(op.patch),
      fieldHlc,
      op,
      nowMs,
      unknownFields: incomingUnknown ? cloneJsonValue(incomingUnknown) : undefined,
    });
    driver.exec(UPSERT_RECORD_SQL, recordToUpsertParams(created));
    refreshRecordFts(driver, created);
    return { applied: true, longTextConflict: false, deferredVault: false };
  }

  if (local.deletedAt !== null && compareHlc(op.hlc, local.deletedAt) <= 0 && op.patch.deletedAt !== null) {
    return { applied: false, longTextConflict: false, deferredVault: false };
  }

  const localObj: JsonObject = { facets: cloneJsonValue(local.facets) as unknown as JsonObject };
  for (const key of RECORD_MERGE_KEYS) localObj[key] = local[key] as unknown as JsonValue;

  const mergeRes = mergeFieldMapsWithHlc(localObj, local.fieldHlc, op.patch, op.hlc, {
    localUnsyncedFields: unsyncedFields,
    remoteOpId: op.opId,
    conflictSeparator: options.conflictSeparator,
    longTextMinLength: options.longTextMinLength,
    longTextFields: options.longTextFields,
    isVaultLocked: vaultLocked,
  });

  if (mergeRes.deferredEncryptedConflict) recordDeferredVaultOp(driver, op, nowMs);
  const unknownFields = mergeUnknownFieldsBag(local.unknownFields, incomingUnknown);
  if (mergeRes.changedFields.length === 0 && incomingUnknown === undefined) {
    return { applied: false, longTextConflict: false, deferredVault: mergeRes.deferredEncryptedConflict };
  }

  const nextFacets = isPlainJsonObject(mergeRes.merged.facets)
    ? (mergeRes.merged.facets as Record<string, JsonObject>)
    : local.facets;
  const nextRecord = assembleRecordFromMap(mergeRes.merged, {
    id: local.id,
    base: local,
    facets: nextFacets,
    fieldHlc: mergeRes.fieldHlc,
    op,
    nowMs,
    unknownFields,
  });
  driver.exec(UPSERT_RECORD_SQL, recordToUpsertParams(nextRecord));
  refreshRecordFts(driver, nextRecord);
  return {
    applied: true,
    longTextConflict: mergeRes.longTextConflictMerged,
    deferredVault: mergeRes.deferredEncryptedConflict,
  };
}

function normalizeSpaceRemotePatch(patch: JsonObject): Record<string, JsonValue | undefined> {
  const flat: Record<string, JsonValue | undefined> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'payload' && isPlainJsonObject(v)) {
      const sub = flattenSpacePayloadForHlc(v);
      for (const [sk, sv] of Object.entries(sub)) flat[sk] = sv;
    } else if (k !== 'unknownFields') {
      flat[k] = v;
    }
  }
  return flat;
}

function applyRemoteSpaceUpsert(
  driver: SqlStorageDriver,
  op: SyncJournalEntry,
  options: ApplyRemoteSyncOpsOptions
): boolean {
  const existingRow = driver.queryOne<SqlRow>('SELECT * FROM spaces WHERE id = ?;', [op.entityId]);
  const local = existingRow ? rowToCanonicalSpace(existingRow) : null;
  const flatPatch = normalizeSpaceRemotePatch(op.patch);
  const incomingUnknown = isPlainJsonObject(op.patch.unknownFields)
    ? op.patch.unknownFields
    : undefined;

  if (!local) {
    if (options.allowCreateFromPartialPatch === false && typeof op.patch.kind !== 'string') return false;
    const kindStr = String(op.patch.kind ?? '');
    if (!ALLOWED_SPACE_KINDS.has(kindStr)) return false;
    const fieldHlc: Record<string, HlcTimestamp> = {};
    for (const key of Object.keys(flatPatch)) {
      if (key !== 'kind') fieldHlc[key] = op.hlc;
    }
    const created: CanonicalSpace = {
      id: op.entityId,
      kind: kindStr as SpaceKind,
      name: String(op.patch.name ?? ''),
      templateId: asStrOrNull(op.patch.templateId),
      payload: unflattenSpacePayloadFromHlc(flatPatch),
      fieldHlc,
      schemaVersion: op.schemaVersion ?? 1,
      hlcUpdated: op.hlc,
      deletedAt: asStrOrNull(op.patch.deletedAt),
      ...(incomingUnknown ? { unknownFields: cloneJsonValue(incomingUnknown) } : {}),
    };
    driver.exec(UPSERT_SPACE_SQL, spaceToUpsertParams(created));
    return true;
  }

  const localFlat: JsonObject = {
    name: local.name,
    templateId: local.templateId,
    deletedAt: local.deletedAt,
    ...flattenSpacePayloadForHlc(local.payload),
  };
  const mergeRes = mergeFieldMapsWithHlc(localFlat, local.fieldHlc, flatPatch, op.hlc);
  const unknownFields = mergeUnknownFieldsBag(local.unknownFields, incomingUnknown);
  if (mergeRes.changedFields.length === 0 && !incomingUnknown) return false;

  const updated: CanonicalSpace = {
    ...local,
    name: String(mergeRes.merged.name ?? local.name),
    templateId: asStrOrNull(mergeRes.merged.templateId),
    payload: unflattenSpacePayloadFromHlc(mergeRes.merged),
    fieldHlc: mergeRes.fieldHlc,
    schemaVersion: Math.max(local.schemaVersion, op.schemaVersion ?? 1),
    hlcUpdated: maxHlc(local.hlcUpdated, op.hlc) ?? op.hlc,
    deletedAt: asStrOrNull(mergeRes.merged.deletedAt),
    ...(unknownFields ? { unknownFields } : {}),
  };
  driver.exec(UPSERT_SPACE_SQL, spaceToUpsertParams(updated));
  return true;
}

function pickPatchStr(patch: JsonObject, key: string, fallback: string | null): string | null {
  return key in patch ? asStrOrNull(patch[key]) : fallback;
}

function pickPatchNum(patch: JsonObject, key: string, fallback: number | null): number | null {
  return key in patch ? asNumOrNull(patch[key]) : fallback;
}

function applyRemoteLinkUpsert(driver: SqlStorageDriver, op: SyncJournalEntry): boolean {
  const existingRow = driver.queryOne<SqlRow>('SELECT * FROM links WHERE id = ?;', [op.entityId]);
  const local = existingRow ? rowToCanonicalLink(existingRow) : null;
  if (local && compareHlc(op.hlc, local.hlcUpdated) <= 0) return false;

  const sourceId = asStrOrNull(op.patch.sourceId) ?? local?.sourceId ?? '';
  const targetId = asStrOrNull(op.patch.targetId) ?? local?.targetId ?? '';
  const relationType = asStrOrNull(op.patch.relationType) ?? local?.relationType ?? '';
  if (!sourceId || !targetId || !relationType) return false;

  const targetRow = driver.queryOne<{ vault_scope: string | null }>(
    'SELECT vault_scope FROM records WHERE id = ?;',
    [targetId]
  );
  const rawMeta = isPlainJsonObject(op.patch.meta) ? cloneJsonValue(op.patch.meta) : { ...(local?.meta ?? {}) };
  if (targetRow && targetRow.vault_scope !== null) {
    delete rawMeta.targetLabelSnapshot;
    delete rawMeta.target_label_snapshot;
  }
  const unknownFields = mergeUnknownFieldsBag(
    local?.unknownFields,
    isPlainJsonObject(op.patch.unknownFields) ? op.patch.unknownFields : undefined
  );
  const saved: CanonicalLink = {
    id: op.entityId,
    scopeCarnetId: pickPatchStr(op.patch, 'scopeCarnetId', local?.scopeCarnetId ?? null),
    sourceId,
    targetId,
    relationType,
    meta: rawMeta as LinkMeta,
    schemaVersion: Math.max(local?.schemaVersion ?? 1, op.schemaVersion ?? 1),
    hlcUpdated: op.hlc,
    deletedAt: pickPatchStr(op.patch, 'deletedAt', local?.deletedAt ?? null),
    ...(unknownFields ? { unknownFields } : {}),
  };
  driver.exec(UPSERT_LINK_SQL, linkToUpsertParams(saved));
  return true;
}

function applyRemoteMediaUpsert(driver: SqlStorageDriver, op: SyncJournalEntry): boolean {
  const existingRow = driver.queryOne<SqlRow>('SELECT * FROM media_blobs WHERE id = ?;', [op.entityId]);
  const local = existingRow ? rowToMediaBlobMeta(existingRow) : null;
  if (local && compareHlc(op.hlc, local.hlcUpdated) <= 0) return false;

  const sha256 = asStrOrNull(op.patch.sha256) ?? local?.sha256 ?? '';
  const mimeType = asStrOrNull(op.patch.mimeType) ?? local?.mimeType ?? '';
  const mediaKind = (asStrOrNull(op.patch.mediaKind) ?? local?.mediaKind ?? '') as MediaKind;
  if (!sha256 || !mimeType || !mediaKind) return false;

  const p = op.patch;
  const saved: MediaBlobMeta = {
    id: op.entityId,
    sha256,
    mediaKind,
    mimeType,
    byteSize: asNumOrNull(p.byteSize) ?? local?.byteSize ?? 0,
    durationMs: pickPatchNum(p, 'durationMs', local?.durationMs ?? null),
    width: pickPatchNum(p, 'width', local?.width ?? null),
    height: pickPatchNum(p, 'height', local?.height ?? null),
    thumbnailBlobId: pickPatchStr(p, 'thumbnailBlobId', local?.thumbnailBlobId ?? null),
    vaultScope: pickPatchStr(p, 'vaultScope', local?.vaultScope ?? null),
    ivB64: pickPatchStr(p, 'ivB64', local?.ivB64 ?? null),
    storageState: (asStrOrNull(p.storageState) ?? local?.storageState ?? 'remote_stub') as MediaStorageState,
    archiveRef: pickPatchStr(p, 'archiveRef', local?.archiveRef ?? null),
    schemaVersion: Math.max(local?.schemaVersion ?? 1, op.schemaVersion ?? 1),
    hlcUpdated: op.hlc,
    deletedAt: pickPatchStr(p, 'deletedAt', local?.deletedAt ?? null),
  };
  driver.exec(UPSERT_MEDIA_SQL, mediaToUpsertParams(saved));
  return true;
}

function applyRemoteDeleteTombstone(driver: SqlStorageDriver, op: SyncJournalEntry): boolean {
  const table = op.entityTable;
  const row = driver.queryOne<{ hlc_updated: string; deleted_at: string | null }>(
    `SELECT hlc_updated, deleted_at FROM ${table} WHERE id = ?;`,
    [op.entityId]
  );
  if (!row) return false;
  if (row.deleted_at !== null && compareHlc(op.hlc, row.deleted_at) <= 0) return false;
  if (compareHlc(op.hlc, row.hlc_updated) < 0) return false;

  driver.exec(`UPDATE ${table} SET deleted_at = ?, hlc_updated = ? WHERE id = ?;`, [
    op.hlc, op.hlc, op.entityId,
  ]);
  if (table === 'records') {
    driver.exec('DELETE FROM derived_fts WHERE record_id = ?;', [op.entityId]);
    driver.exec('DELETE FROM derived_field_values WHERE record_id = ?;', [op.entityId]);
  }
  return true;
}

function applyRemotePurgeBriqueFacet(driver: SqlStorageDriver, op: SyncJournalEntry): boolean {
  const carnetId = asStrOrNull(op.patch.carnetId) ?? op.entityId;
  const targetKey = asStrOrNull(op.patch.instanceId) ?? asStrOrNull(op.patch.briqueId);
  if (!carnetId || !targetKey) return false;
  try {
    purgeBriqueFacetZeroTrace(driver, carnetId, targetKey, {
      deviceId: op.deviceId,
      hlc: op.hlc,
      actorUserId: op.actorUserId ?? null,
      skipSyncJournal: true,
      isSyncOrReindex: true,
    });
    return true;
  } catch {
    return false;
  }
}

/** Applique atomiquement un lot d'opérations distantes `DeltaSync` (anti-écho strict `skipSyncJournal: true`). */
export function applyRemoteSyncOps(
  driver: SqlStorageDriver,
  ops: readonly SyncJournalEntry[],
  options: ApplyRemoteSyncOpsOptions = {}
): DeltaSyncApplyResult {
  checkSyncAbort(options.signal, 'Application des deltas distants annulée.');
  if (ops.length === 0) {
    return { appliedCount: 0, longTextConflictRecordIds: [], deferredVaultCount: 0, latestHlc: null };
  }

  const bounded = ops.slice(0, MAX_SYNC_APPLY_OPS).sort((a, b) => {
    const cmp = compareHlc(a.hlc, b.hlc);
    return cmp !== 0 ? cmp : a.opId < b.opId ? -1 : a.opId > b.opId ? 1 : 0;
  });

  const nowMs = Math.trunc((options.now ?? Date.now)());
  let appliedCount = 0;
  let deferredVaultCount = 0;
  let latestHlc: HlcTimestamp | null = null;
  const conflictRecordIds = new Set<UUIDv7>();

  driver.transaction(() => {
    const unsyncedByEntity = collectLocalUnsyncedFields(driver);
    for (let i = 0; i < bounded.length; i += 1) {
      checkSyncAbort(options.signal, 'Application des deltas distants annulée.');
      const op = bounded[i];
      if (!op || !op.hlc || !op.entityId) continue;
      latestHlc = maxHlc(latestHlc, op.hlc);

      if (op.opKind === 'purge_brique_facet') {
        if (applyRemotePurgeBriqueFacet(driver, op)) appliedCount += 1;
        continue;
      }
      if (op.opKind === 'delete_tombstone') {
        if (applyRemoteDeleteTombstone(driver, op)) appliedCount += 1;
        continue;
      }

      if (op.entityTable === 'records') {
        const res = applyRemoteRecordUpsert(
          driver, op, unsyncedByEntity.get(`records:${op.entityId}`), options, nowMs
        );
        if (res.applied) appliedCount += 1;
        if (res.longTextConflict) conflictRecordIds.add(op.entityId);
        if (res.deferredVault) deferredVaultCount += 1;
      } else if (op.entityTable === 'spaces') {
        if (applyRemoteSpaceUpsert(driver, op, options)) appliedCount += 1;
      } else if (op.entityTable === 'links') {
        if (applyRemoteLinkUpsert(driver, op)) appliedCount += 1;
      } else if (op.entityTable === 'media_blobs') {
        if (applyRemoteMediaUpsert(driver, op)) appliedCount += 1;
      }
    }
  });

  return {
    appliedCount,
    longTextConflictRecordIds: [...conflictRecordIds],
    deferredVaultCount,
    latestHlc,
  };
}
