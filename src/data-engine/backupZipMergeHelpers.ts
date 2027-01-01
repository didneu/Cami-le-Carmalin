/**
 * @file src/data-engine/backupZipMergeHelpers.ts
 * @description Helpers purs de parsing défensif JSONL et de fusion CRDT/HLC extraits de
 *   `backupZipImporter.ts` : `priorityCode` nullable (`I.1`), fusion Niveau 2 des `4` maps
 *   `spaces.payload` via `mergeSpacePayloadWithHlc` (`I.9`) et « Unknown-Field Pass-Through ».
 */

import type {
  HlcTimestamp, JsonObject, JsonValue, MediaKind, MediaStorageState,
  ReminderRule, SystemStatusCode, TimeMode,
} from '../contracts/core.ts';
import type {
  CanonicalLink, CanonicalRecord, CanonicalSpace, LinkMeta, MediaBlobMeta,
  RecordKind, SpaceKind, VaultEnvelope,
} from '../contracts/store.ts';
import { compareHlc, formatHlc, parseHlc, type HlcClock } from '../compute/hlc.ts';
import {
  flattenSpacePayloadForHlc,
  isPlainJsonObject,
  mergeFieldMapsWithHlc,
  mergeSpacePayloadWithHlc,
} from './hlcFieldMerger.ts';
import { asNumOrNull, asStrOrNull, normalizePriorityCode } from './recordMappers.ts';
import { mergeUnknownFieldsBag } from './syncJournalWriter.ts';

export type BackupIntegrityErrorCode =
  | 'INVALID_ARCHIVE'
  | 'UNSUPPORTED_FORMAT'
  | 'MISSING_DATA_FILE'
  | 'CHECKSUM_MISMATCH'
  | 'INVALID_JSONL';

export class BackupIntegrityError extends Error {
  readonly code: BackupIntegrityErrorCode;

  constructor(code: BackupIntegrityErrorCode, message: string) {
    super(message);
    this.name = 'BackupIntegrityError';
    this.code = code;
  }
}

const utf8Decoder = new TextDecoder('utf-8');

const KNOWN_SPACE_KEYS = new Set([
  'id', 'kind', 'name', 'templateId', 'payload', 'fieldHlc', 'schemaVersion',
  'hlcUpdated', 'deletedAt', 'unknownFields',
]);

const KNOWN_LINK_KEYS = new Set([
  'id', 'scopeCarnetId', 'sourceId', 'targetId', 'relationType', 'meta',
  'schemaVersion', 'hlcUpdated', 'deletedAt', 'unknownFields',
]);

const KNOWN_RECORD_KEYS = new Set([
  'id', 'ownerCarnetId', 'parentId', 'kind', 'rankKey', 'title', 'timeMode',
  'startLocal', 'endLocal', 'startTz', 'endTz', 'startUtcMs', 'endUtcMs',
  'dueLocal', 'dueUtcMs', 'reminders', 'statusCode', 'priorityCode', 'facets',
  'fieldHlc', 'vaultScope', 'encryptedPayload', 'schemaVersion', 'createdBy',
  'updatedBy', 'createdAtMs', 'updatedAtMs', 'hlcUpdated', 'archivedAtMs',
  'archivePackId', 'sealedHash', 'recurrenceOriginKey', 'trashedAtMs',
  'deletedAt', 'unknownFields',
]);

const KNOWN_MEDIA_KEYS = new Set([
  'id', 'sha256', 'mediaKind', 'mimeType', 'byteSize', 'durationMs',
  'width', 'height', 'thumbnailBlobId', 'vaultScope', 'ivB64',
  'storageState', 'archiveRef', 'schemaVersion', 'hlcUpdated',
  'deletedAt', 'unknownFields',
]);

const RECORD_CORE_KEYS = [
  'ownerCarnetId', 'parentId', 'kind', 'rankKey', 'title', 'timeMode',
  'startLocal', 'endLocal', 'startTz', 'endTz', 'startUtcMs', 'endUtcMs',
  'dueLocal', 'dueUtcMs', 'reminders', 'statusCode', 'priorityCode',
  'archivedAtMs', 'archivePackId', 'sealedHash', 'recurrenceOriginKey', 'trashedAtMs',
] as const;

type HlcEntry = readonly [HlcTimestamp, string, JsonValue | undefined];

/** Préserve les propriétés inconnues (forward-compat) dans un sac `unknownFields`. */
export function extractUnknown(
  obj: JsonObject,
  known: ReadonlySet<string>
): Record<string, JsonValue> | undefined {
  const extra: Record<string, JsonValue> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (!known.has(key) && val !== undefined && val !== null) extra[key] = val;
  }
  const existing = isPlainJsonObject(obj.unknownFields) ? obj.unknownFields : undefined;
  const incoming = Object.keys(extra).length > 0 ? extra : undefined;
  return mergeUnknownFieldsBag(existing, incoming);
}

/** Décode un flux JSONL en validant que chaque ligne non vide est un objet JSON simple. */
export function parseJsonl(bytes: Uint8Array, path: string): JsonObject[] {
  const raw = utf8Decoder.decode(bytes);
  if (!raw.trim()) return [];
  const out: JsonObject[] = [];
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new BackupIntegrityError('INVALID_JSONL', `Ligne JSON invalide dans ${path} (ligne ${i + 1}).`);
    }
    if (!isPlainJsonObject(parsed)) {
      throw new BackupIntegrityError('INVALID_JSONL', `Objet JSON attendu dans ${path} (ligne ${i + 1}).`);
    }
    out.push(parsed);
  }
  return out;
}

/** Parse défensivement une ligne `data/spaces.jsonl`. */
export function parseSpace(o: JsonObject): CanonicalSpace {
  const unknownFields = extractUnknown(o, KNOWN_SPACE_KEYS);
  return {
    id: String(o.id),
    kind: String(o.kind) as SpaceKind,
    name: String(o.name ?? ''),
    templateId: asStrOrNull(o.templateId),
    payload: isPlainJsonObject(o.payload) ? o.payload : {},
    fieldHlc: isPlainJsonObject(o.fieldHlc) ? (o.fieldHlc as Record<string, HlcTimestamp>) : {},
    schemaVersion: asNumOrNull(o.schemaVersion) ?? 1,
    hlcUpdated: String(o.hlcUpdated),
    deletedAt: asStrOrNull(o.deletedAt),
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Parse défensivement une ligne `data/records.jsonl` (`priorityCode` nullable `I.1`). */
export function parseRecord(o: JsonObject): CanonicalRecord {
  const unknownFields = extractUnknown(o, KNOWN_RECORD_KEYS);
  return {
    id: String(o.id),
    ownerCarnetId: asStrOrNull(o.ownerCarnetId),
    parentId: asStrOrNull(o.parentId),
    kind: String(o.kind ?? 'element') as RecordKind,
    rankKey: String(o.rankKey ?? 'a0'),
    title: String(o.title ?? ''),
    timeMode: String(o.timeMode ?? 'none') as TimeMode,
    startLocal: asStrOrNull(o.startLocal),
    endLocal: asStrOrNull(o.endLocal),
    startTz: asStrOrNull(o.startTz),
    endTz: asStrOrNull(o.endTz),
    startUtcMs: asNumOrNull(o.startUtcMs),
    endUtcMs: asNumOrNull(o.endUtcMs),
    dueLocal: asStrOrNull(o.dueLocal),
    dueUtcMs: asNumOrNull(o.dueUtcMs),
    reminders: Array.isArray(o.reminders) ? (o.reminders as unknown as ReminderRule[]) : [],
    statusCode: String(o.statusCode ?? 'active') as SystemStatusCode,
    priorityCode: normalizePriorityCode(o.priorityCode),
    facets: isPlainJsonObject(o.facets) ? (o.facets as Record<string, JsonObject>) : {},
    fieldHlc: isPlainJsonObject(o.fieldHlc) ? (o.fieldHlc as Record<string, HlcTimestamp>) : {},
    vaultScope: asStrOrNull(o.vaultScope),
    encryptedPayload: isPlainJsonObject(o.encryptedPayload) ? (o.encryptedPayload as unknown as VaultEnvelope) : null,
    schemaVersion: asNumOrNull(o.schemaVersion) ?? 1,
    createdBy: asStrOrNull(o.createdBy),
    updatedBy: asStrOrNull(o.updatedBy),
    createdAtMs: asNumOrNull(o.createdAtMs) ?? 0,
    updatedAtMs: asNumOrNull(o.updatedAtMs) ?? 0,
    hlcUpdated: String(o.hlcUpdated),
    archivedAtMs: asNumOrNull(o.archivedAtMs),
    archivePackId: asStrOrNull(o.archivePackId),
    sealedHash: asStrOrNull(o.sealedHash),
    recurrenceOriginKey: asStrOrNull(o.recurrenceOriginKey),
    trashedAtMs: asNumOrNull(o.trashedAtMs),
    deletedAt: asStrOrNull(o.deletedAt),
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Parse défensivement une ligne `data/links.jsonl`. */
export function parseLink(o: JsonObject): CanonicalLink {
  const unknownFields = extractUnknown(o, KNOWN_LINK_KEYS);
  return {
    id: String(o.id),
    scopeCarnetId: asStrOrNull(o.scopeCarnetId),
    sourceId: String(o.sourceId),
    targetId: String(o.targetId),
    relationType: String(o.relationType),
    meta: isPlainJsonObject(o.meta) ? (o.meta as LinkMeta) : {},
    schemaVersion: asNumOrNull(o.schemaVersion) ?? 1,
    hlcUpdated: String(o.hlcUpdated),
    deletedAt: asStrOrNull(o.deletedAt),
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Parse défensivement une ligne `data/media_blobs.jsonl` (avec Pass-Through `unknownFields`). */
export function parseMedia(o: JsonObject): MediaBlobMeta {
  const unknownFields = extractUnknown(o, KNOWN_MEDIA_KEYS);
  return {
    id: String(o.id),
    sha256: String(o.sha256),
    mediaKind: String(o.mediaKind) as MediaKind,
    mimeType: String(o.mimeType),
    byteSize: asNumOrNull(o.byteSize) ?? 0,
    durationMs: asNumOrNull(o.durationMs),
    width: asNumOrNull(o.width),
    height: asNumOrNull(o.height),
    thumbnailBlobId: asStrOrNull(o.thumbnailBlobId),
    vaultScope: asStrOrNull(o.vaultScope),
    ivB64: asStrOrNull(o.ivB64),
    storageState: String(o.storageState ?? 'local_only') as MediaStorageState,
    archiveRef: asStrOrNull(o.archiveRef),
    schemaVersion: asNumOrNull(o.schemaVersion) ?? 1,
    hlcUpdated: String(o.hlcUpdated),
    deletedAt: asStrOrNull(o.deletedAt),
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Génère un HLC frais strictement supérieur à l'ensemble des planchers fournis. */
export function nextFreshHlcAbove(
  clock: HlcClock,
  deviceId: string,
  floors: ReadonlyArray<HlcTimestamp | null | undefined>
): HlcTimestamp {
  let candidate = clock.tick();
  let maxFloor: HlcTimestamp | null = null;
  for (const hlc of floors) {
    if (hlc && (!maxFloor || compareHlc(hlc, maxFloor) > 0)) maxFloor = hlc;
  }
  if (maxFloor && compareHlc(candidate, maxFloor) <= 0) {
    const parsed = parseHlc(maxFloor);
    if (parsed) {
      const hasRoom = parsed.counter < 0xffff;
      candidate = formatHlc({
        physicalMs: hasRoom ? parsed.physicalMs : parsed.physicalMs + 1,
        counter: hasRoom ? parsed.counter + 1 : 0,
        deviceId,
      });
    }
  }
  return candidate;
}

/** Applique en ordre groupé par HLC un ensemble de mises à jour champ par champ. */
export function mergeGroupedHlc(
  localMap: JsonObject,
  localHlc: Record<string, HlcTimestamp>,
  entries: ReadonlyArray<HlcEntry>,
  isVaultLocked: boolean
): { merged: JsonObject; fieldHlc: Record<string, HlcTimestamp> } {
  const byHlc = new Map<HlcTimestamp, Record<string, JsonValue | undefined>>();
  for (const [hlc, key, value] of entries) {
    const bucket = byHlc.get(hlc) ?? {};
    bucket[key] = value;
    byHlc.set(hlc, bucket);
  }
  let curObj = localMap;
  let curHlc = localHlc;
  for (const [hlc, patch] of byHlc.entries()) {
    const res = mergeFieldMapsWithHlc(curObj, curHlc, patch, hlc, { isVaultLocked });
    curObj = res.merged;
    curHlc = res.fieldHlc;
  }
  return { merged: curObj, fieldHlc: curHlc };
}

/** Fusionne deux espaces actifs avec fusion Niveau 2 via `mergeSpacePayloadWithHlc`. */
export function mergeActiveSpace(local: CanonicalSpace, incoming: CanonicalSpace): CanonicalSpace {
  const localTopMap: JsonObject = { name: local.name, templateId: local.templateId };
  const localTopHlc: Record<string, HlcTimestamp> = { ...local.fieldHlc };
  localTopHlc.name ??= local.hlcUpdated;
  localTopHlc.templateId ??= local.hlcUpdated;
  const topOps: HlcEntry[] = [
    [incoming.fieldHlc.name ?? incoming.hlcUpdated, 'name', incoming.name],
    [incoming.fieldHlc.templateId ?? incoming.hlcUpdated, 'templateId', incoming.templateId],
  ];
  const topRes = mergeGroupedHlc(localTopMap, localTopHlc, topOps, false);

  const localFlatPayload = flattenSpacePayloadForHlc(local.payload);
  const payloadLocalHlc: Record<string, HlcTimestamp> = { ...topRes.fieldHlc };
  for (const flatKey of Object.keys(localFlatPayload)) {
    if (payloadLocalHlc[flatKey]) continue;
    const parts = flatKey.split('.');
    const parentKey = parts.length >= 3 ? `${parts[0]}.${parts[1]}` : null;
    payloadLocalHlc[flatKey] = (parentKey ? payloadLocalHlc[parentKey] : undefined) ?? local.hlcUpdated;
  }
  const payloadRes = mergeSpacePayloadWithHlc(
    local.payload,
    payloadLocalHlc,
    incoming.payload,
    incoming.hlcUpdated,
    { remoteFieldHlc: incoming.fieldHlc }
  );
  const unknownFields = mergeUnknownFieldsBag(local.unknownFields, incoming.unknownFields);
  return {
    ...local,
    name: String(topRes.merged.name ?? local.name),
    templateId: asStrOrNull(topRes.merged.templateId),
    payload: payloadRes.payload,
    fieldHlc: payloadRes.fieldHlc,
    schemaVersion: Math.max(local.schemaVersion, incoming.schemaVersion),
    hlcUpdated: compareHlc(incoming.hlcUpdated, local.hlcUpdated) > 0 ? incoming.hlcUpdated : local.hlcUpdated,
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Fusionne deux enregistrements actifs par HLC (`priorityCode: null` préservé, garde vault). */
export function mergeActiveRecord(local: CanonicalRecord, incoming: CanonicalRecord): CanonicalRecord {
  const incomingNewer = compareHlc(incoming.hlcUpdated, local.hlcUpdated) > 0;
  const toVault = local.vaultScope === null && incoming.vaultScope !== null;
  const toClear = local.vaultScope !== null && incoming.vaultScope === null && incomingNewer;
  const isVault = toVault || (!toClear && (local.vaultScope !== null || incoming.vaultScope !== null));

  const localMap: JsonObject = { facets: local.facets as unknown as JsonObject };
  const localHlc: Record<string, HlcTimestamp> = { ...local.fieldHlc };
  for (const key of RECORD_CORE_KEYS) {
    localMap[key] = local[key] as unknown as JsonValue;
    localHlc[key] ??= local.hlcUpdated;
  }
  for (const [bId, bObj] of Object.entries(local.facets)) {
    if (!isPlainJsonObject(bObj)) continue;
    for (const prop of Object.keys(bObj)) localHlc[`facets.${bId}.${prop}`] ??= local.hlcUpdated;
  }
  const ops: HlcEntry[] = RECORD_CORE_KEYS.map((k) => [
    incoming.fieldHlc[k] ?? incoming.hlcUpdated, k, incoming[k] as unknown as JsonValue,
  ]);
  for (const [bId, bObj] of Object.entries(incoming.facets)) {
    if (!isPlainJsonObject(bObj)) continue;
    for (const [prop, val] of Object.entries(bObj)) {
      ops.push([incoming.fieldHlc[`facets.${bId}.${prop}`] ?? incoming.hlcUpdated, `facets.${bId}.${prop}`, val]);
    }
  }
  const { merged: c, fieldHlc } = mergeGroupedHlc(localMap, localHlc, ops, isVault);
  const unknownFields = mergeUnknownFieldsBag(local.unknownFields, incoming.unknownFields);
  const sensitive: Partial<CanonicalRecord> = toVault
    ? {
        title: incoming.title, timeMode: incoming.timeMode, startLocal: null, endLocal: null,
        startTz: null, endTz: null, startUtcMs: null, endUtcMs: null, dueLocal: null, dueUtcMs: null,
        reminders: [], facets: {}, vaultScope: incoming.vaultScope, encryptedPayload: incoming.encryptedPayload,
      }
    : toClear
      ? {
          title: incoming.title, timeMode: incoming.timeMode, startLocal: incoming.startLocal,
          endLocal: incoming.endLocal, startTz: incoming.startTz, endTz: incoming.endTz,
          startUtcMs: incoming.startUtcMs, endUtcMs: incoming.endUtcMs, dueLocal: incoming.dueLocal,
          dueUtcMs: incoming.dueUtcMs, reminders: incoming.reminders, facets: incoming.facets,
          vaultScope: null, encryptedPayload: null,
        }
      : {
          title: String(c.title ?? local.title),
          timeMode: String(c.timeMode ?? local.timeMode) as TimeMode,
          startLocal: asStrOrNull(c.startLocal), endLocal: asStrOrNull(c.endLocal),
          startTz: asStrOrNull(c.startTz), endTz: asStrOrNull(c.endTz),
          startUtcMs: asNumOrNull(c.startUtcMs), endUtcMs: asNumOrNull(c.endUtcMs),
          dueLocal: asStrOrNull(c.dueLocal), dueUtcMs: asNumOrNull(c.dueUtcMs),
          reminders: Array.isArray(c.reminders) ? (c.reminders as unknown as ReminderRule[]) : local.reminders,
          facets: isPlainJsonObject(c.facets) ? (c.facets as Record<string, JsonObject>) : local.facets,
          vaultScope: local.vaultScope ?? incoming.vaultScope,
          encryptedPayload: isVault && incomingNewer && incoming.encryptedPayload
            ? incoming.encryptedPayload
            : local.encryptedPayload,
        };
  return {
    ...local,
    ownerCarnetId: asStrOrNull(c.ownerCarnetId), parentId: asStrOrNull(c.parentId),
    kind: String(c.kind ?? local.kind) as RecordKind, rankKey: String(c.rankKey ?? local.rankKey),
    statusCode: String(c.statusCode ?? local.statusCode) as SystemStatusCode,
    priorityCode: normalizePriorityCode(c.priorityCode),
    fieldHlc, schemaVersion: Math.max(local.schemaVersion, incoming.schemaVersion),
    updatedBy: incomingNewer ? incoming.updatedBy : local.updatedBy,
    updatedAtMs: Math.max(local.updatedAtMs, incoming.updatedAtMs),
    hlcUpdated: incomingNewer ? incoming.hlcUpdated : local.hlcUpdated,
    archivedAtMs: asNumOrNull(c.archivedAtMs), archivePackId: asStrOrNull(c.archivePackId),
    sealedHash: asStrOrNull(c.sealedHash), recurrenceOriginKey: asStrOrNull(c.recurrenceOriginKey),
    trashedAtMs: asNumOrNull(c.trashedAtMs),
    ...sensitive,
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Construit le patch différentiel d'un espace pour `sync_journal`. */
export function buildSpaceSyncPatch(s: CanonicalSpace): JsonObject {
  return {
    kind: s.kind,
    name: s.name,
    templateId: s.templateId,
    deletedAt: s.deletedAt,
    ...flattenSpacePayloadForHlc(s.payload),
    ...(s.unknownFields && Object.keys(s.unknownFields).length > 0
      ? { unknownFields: s.unknownFields }
      : {}),
  };
}

/** Construit le patch différentiel d'un élément pour `sync_journal` (garde `vaultScope`). */
export function buildRecordSyncPatch(r: CanonicalRecord): JsonObject {
  const patch: JsonObject = {
    ownerCarnetId: r.ownerCarnetId,
    parentId: r.parentId,
    kind: r.kind,
    rankKey: r.rankKey,
    statusCode: r.statusCode,
    priorityCode: r.priorityCode,
    archivedAtMs: r.archivedAtMs,
    archivePackId: r.archivePackId,
    sealedHash: r.sealedHash,
    recurrenceOriginKey: r.recurrenceOriginKey,
    trashedAtMs: r.trashedAtMs,
    deletedAt: r.deletedAt,
    vaultScope: r.vaultScope,
    updatedBy: r.updatedBy,
    updatedAtMs: r.updatedAtMs,
  };
  if (r.vaultScope === null) {
    patch.title = r.title;
    patch.timeMode = r.timeMode;
    patch.startLocal = r.startLocal;
    patch.endLocal = r.endLocal;
    patch.startTz = r.startTz;
    patch.endTz = r.endTz;
    patch.startUtcMs = r.startUtcMs;
    patch.endUtcMs = r.endUtcMs;
    patch.dueLocal = r.dueLocal;
    patch.dueUtcMs = r.dueUtcMs;
    patch.reminders = r.reminders as unknown as JsonObject;
    patch.facets = r.facets as unknown as JsonObject;
  } else if (r.encryptedPayload) {
    patch.encryptedPayload = r.encryptedPayload as unknown as JsonObject;
  }
  if (r.unknownFields && Object.keys(r.unknownFields).length > 0) {
    patch.unknownFields = r.unknownFields;
  }
  return patch;
}

/** Compare l'égalité métier entre deux espaces canoniques. */
export function isSpaceBusinessEqual(a: CanonicalSpace, b: CanonicalSpace): boolean {
  return (
    a.name === b.name &&
    a.templateId === b.templateId &&
    a.deletedAt === b.deletedAt &&
    JSON.stringify(a.payload) === JSON.stringify(b.payload) &&
    JSON.stringify(a.unknownFields ?? null) === JSON.stringify(b.unknownFields ?? null)
  );
}

/** Compare l'égalité métier entre deux éléments canoniques. */
export function isRecordBusinessEqual(a: CanonicalRecord, b: CanonicalRecord): boolean {
  return (
    a.ownerCarnetId === b.ownerCarnetId &&
    a.parentId === b.parentId &&
    a.kind === b.kind &&
    a.rankKey === b.rankKey &&
    a.title === b.title &&
    a.timeMode === b.timeMode &&
    a.startLocal === b.startLocal &&
    a.endLocal === b.endLocal &&
    a.startTz === b.startTz &&
    a.endTz === b.endTz &&
    a.startUtcMs === b.startUtcMs &&
    a.endUtcMs === b.endUtcMs &&
    a.dueLocal === b.dueLocal &&
    a.dueUtcMs === b.dueUtcMs &&
    a.statusCode === b.statusCode &&
    a.priorityCode === b.priorityCode &&
    a.vaultScope === b.vaultScope &&
    a.archivedAtMs === b.archivedAtMs &&
    a.archivePackId === b.archivePackId &&
    a.sealedHash === b.sealedHash &&
    a.recurrenceOriginKey === b.recurrenceOriginKey &&
    a.trashedAtMs === b.trashedAtMs &&
    a.deletedAt === b.deletedAt &&
    JSON.stringify(a.reminders) === JSON.stringify(b.reminders) &&
    JSON.stringify(a.facets) === JSON.stringify(b.facets) &&
    JSON.stringify(a.encryptedPayload) === JSON.stringify(b.encryptedPayload) &&
    JSON.stringify(a.unknownFields ?? null) === JSON.stringify(b.unknownFields ?? null)
  );
}
