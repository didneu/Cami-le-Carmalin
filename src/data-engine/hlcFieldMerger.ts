/**
 * @file src/data-engine/hlcFieldMerger.ts
 * @description Moteur pur de fusion CRDT champ par champ par `HLC` (Niveau 1 colonnes cœur,
 *   Niveau 2 `facets.<brique>.<prop>` et `spaces.payload.<map>.<entryKey>` sur les 4 maps
 *   `LEVEL2_MERGEABLE_SPACE_MAPS`), patch différentiel canonique (`computeDifferentialPatch`),
 *   « Unknown-Field Pass-Through » et concaténation texte long `Option B` (`ARCHITECTURE_TECHNIQUE §12.3`).
 */

import type { HlcTimestamp, JsonObject, JsonValue } from '../contracts/core.ts';
import { compareHlc, formatHlc, parseHlc } from '../compute/hlc.ts';
import {
  ALWAYS_ACTIVE_BRIQUE_IDS,
  MULTI_INSTANCE_BRIQUE_IDS,
  RESERVED_NATIVE_FACET_KEYS,
  parseBriqueModuleKey,
} from '../compute/moduleKeyUtils.ts';

export const DEFAULT_LONG_TEXT_FIELDS: readonly string[] = ['notes', 'description'];
export const DEFAULT_LONG_TEXT_MIN_LENGTH = 120;
export const DEFAULT_CONFLICT_SEPARATOR = '--- Conflit de synchronisation : version concurrente ---';
export const UNKNOWN_FIELDS_STORAGE_KEY = '__unknown_fields__';

const CONFLICT_MARKER_HLC_PREFIX = '__conflict_id__:';
const CONFLICT_PAIR_HLC_PREFIX = '__conflict_pair__:';

/** 4 maps Niveau 2 de `spaces.payload` fusionnées clé-à-clé en HLC (`I.9` & `Solution 2`). */
export const LEVEL2_MERGEABLE_SPACE_MAPS: ReadonlySet<string> = new Set([
  'device_profiles', 'acl', 'categoryOverrides', 'dismissedDuplicatePairs',
]);

/** Clés sensibles ne devant jamais être fusionnées en clair si `vault_scope` est verrouillé. */
const ENCRYPTED_SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  'encryptedPayload', 'encrypted_payload', 'title', 'facets', 'notes', 'description',
  'startLocal', 'start_local', 'endLocal', 'end_local', 'startTz', 'start_tz', 'endTz', 'end_tz',
  'startUtcMs', 'start_utc_ms', 'endUtcMs', 'end_utc_ms',
  'dueLocal', 'due_local', 'dueUtcMs', 'due_utc_ms', 'reminders', 'reminders_json',
]);

/** Clés schéma légitimement nullables pouvant être effacées par un delta distant plus récent. */
export const KNOWN_NULLABLE_SCHEMA_KEYS: ReadonlySet<string> = new Set([
  'ownerCarnetId', 'owner_carnet_id', 'parentId', 'parent_id',
  'priorityCode', 'priority_code',
  'facets.statuts.customStatusId', 'facets.priorites.customPriorityId',
  'facets.core.description', 'facets.core.notes',
  'facets.core.preTrashStatus', 'facets.core.previousParentId', 'facets.core.statusBeforeComplete',
  'startLocal', 'start_local', 'endLocal', 'end_local', 'startTz', 'start_tz', 'endTz', 'end_tz',
  'startUtcMs', 'start_utc_ms', 'endUtcMs', 'end_utc_ms',
  'dueLocal', 'due_local', 'dueUtcMs', 'due_utc_ms',
  'vaultScope', 'vault_scope', 'encryptedPayload', 'encrypted_payload',
  'createdBy', 'created_by', 'updatedBy', 'updated_by',
  'archivedAtMs', 'archived_at_ms', 'archivePackId', 'archive_pack_id',
  'sealedHash', 'sealed_hash', 'recurrenceOriginKey', 'recurrence_origin_key',
  'trashedAtMs', 'trashed_at_ms', 'deletedAt', 'deleted_at',
  'templateId', 'template_id', 'scopeCarnetId', 'scope_carnet_id',
]);

const KNOWN_NULLABLE_FACET_BRIQUES: ReadonlySet<string> = new Set([
  ...RESERVED_NATIVE_FACET_KEYS,
  ...MULTI_INSTANCE_BRIQUE_IDS,
  ...ALWAYS_ACTIVE_BRIQUE_IDS,
  'custom',
  'ressources',
  'rappels',
  'tags',
]);

export interface MergeFieldMapsOptions {
  readonly localUnsyncedFields?: ReadonlySet<string> | readonly string[];
  readonly hasLocalUnsyncedEdit?: boolean;
  readonly longTextFields?: readonly string[];
  readonly longTextMinLength?: number;
  readonly conflictSeparator?: string;
  readonly remoteOpId?: string;
  readonly isVaultLocked?: boolean;
  readonly vaultLocked?: boolean;
  readonly mergedHlc?: HlcTimestamp;
}

export interface MergeFieldMapsResult<T extends JsonObject = JsonObject> {
  readonly merged: T;
  readonly fieldHlc: Record<string, HlcTimestamp>;
  readonly changedFields: string[];
  readonly longTextConflictMerged: boolean;
  readonly longTextConflictFields: string[];
  readonly deferredEncryptedConflict: boolean;
}

export interface MergeSpacePayloadOptions extends MergeFieldMapsOptions {
  readonly remoteFieldHlc?: Readonly<Record<string, HlcTimestamp>>;
}

export interface MergeSpacePayloadResult {
  readonly payload: JsonObject;
  readonly fieldHlc: Record<string, HlcTimestamp>;
  readonly changedFields: string[];
  readonly deferredEncryptedConflict: boolean;
}

export interface DifferentialPatchResult {
  readonly changed: boolean;
  readonly patch: Record<string, JsonValue | null>;
  readonly changedKeys: string[];
}

/** Vérifie qu'une valeur JSON est un objet simple (ni `null`, ni tableau). */
export function isPlainJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Clone profondément une valeur JSON pure sans partager de références mutables. */
export function cloneJsonValue<T extends JsonValue>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => cloneJsonValue(item)) as T;
  const copy: JsonObject = {};
  for (const [k, v] of Object.entries(value)) {
    if (v !== undefined) copy[k] = cloneJsonValue(v);
  }
  return copy as T;
}

/** Égalité structurelle canonique JSON, insensible à l'ordre des clés d'objet. */
export function deepJsonEqual(a: JsonValue | undefined, b: JsonValue | undefined): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined || a === null || b === null || typeof a !== typeof b) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepJsonEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const objA = a as JsonObject;
    const objB = b as JsonObject;
    const keysA = Object.keys(objA).filter((k) => objA[k] !== undefined);
    const keysB = Object.keys(objB).filter((k) => objB[k] !== undefined);
    if (keysA.length !== keysB.length) return false;
    for (const k of keysA) {
      if (!Object.prototype.hasOwnProperty.call(objB, k) || !deepJsonEqual(objA[k], objB[k])) {
        return false;
      }
    }
    return true;
  }
  return false;
}

/** Calcule un patch strictement différentiel entre deux cartes plates via `deepJsonEqual`. */
export function computeDifferentialPatch(
  beforeMap: Readonly<Record<string, JsonValue | undefined>>,
  afterMap: Readonly<Record<string, JsonValue | undefined>>
): DifferentialPatchResult {
  const patch: Record<string, JsonValue | null> = {};
  const changedKeys: string[] = [];
  const allKeys = new Set<string>([...Object.keys(beforeMap), ...Object.keys(afterMap)]);
  for (const key of allKeys) {
    const beforeVal = beforeMap[key];
    const afterVal = afterMap[key];
    if (beforeVal === undefined && afterVal === undefined) continue;
    if (afterVal === undefined) {
      patch[key] = null;
      changedKeys.push(key);
      continue;
    }
    if (!deepJsonEqual(beforeVal, afterVal)) {
      patch[key] = afterVal === null ? null : cloneJsonValue(afterVal);
      changedKeys.push(key);
    }
  }
  return { changed: changedKeys.length > 0, patch, changedKeys };
}

function parseLevel2PayloadPath(
  fieldPath: string
): { readonly mapKey: string; readonly entryKey: string } | null {
  if (!fieldPath.startsWith('payload.')) return null;
  const rest = fieldPath.slice('payload.'.length);
  const dotIdx = rest.indexOf('.');
  if (dotIdx <= 0) return null;
  const mapKey = rest.slice(0, dotIdx);
  const entryKey = rest.slice(dotIdx + 1);
  return LEVEL2_MERGEABLE_SPACE_MAPS.has(mapKey) && entryKey ? { mapKey, entryKey } : null;
}

/** Aplatit `spaces.payload` en clés HLC Niveau 1 & Niveau 2 (repli défensif si map malformée). */
export function flattenSpacePayloadForHlc(payload: JsonObject): Record<string, JsonValue> {
  const flat: Record<string, JsonValue> = {};
  if (!isPlainJsonObject(payload)) return flat;
  for (const [key, val] of Object.entries(payload)) {
    if (key === UNKNOWN_FIELDS_STORAGE_KEY || val === undefined) continue;
    if (LEVEL2_MERGEABLE_SPACE_MAPS.has(key)) {
      if (!isPlainJsonObject(val)) continue;
      for (const [entryKey, entryVal] of Object.entries(val)) {
        if (entryKey && entryVal !== undefined) {
          flat[`payload.${key}.${entryKey}`] = cloneJsonValue(entryVal);
        }
      }
      continue;
    }
    flat[`payload.${key}`] = cloneJsonValue(val);
  }
  return flat;
}

/** Reconstruit `spaces.payload` depuis une carte plate HLC (omet les tombstones `null` Niveau 2). */
export function unflattenSpacePayloadFromHlc(
  flatMap: Readonly<Record<string, JsonValue | undefined>>
): JsonObject {
  const payload: JsonObject = {};
  for (const [fullKey, val] of Object.entries(flatMap)) {
    if (!fullKey.startsWith('payload.') || val === undefined) continue;
    const level2 = parseLevel2PayloadPath(fullKey);
    if (level2) {
      if (val === null) continue;
      if (!isPlainJsonObject(payload[level2.mapKey])) payload[level2.mapKey] = {};
      (payload[level2.mapKey] as JsonObject)[level2.entryKey] = cloneJsonValue(val);
      continue;
    }
    const key = fullKey.slice('payload.'.length);
    if (!key || key === UNKNOWN_FIELDS_STORAGE_KEY || LEVEL2_MERGEABLE_SPACE_MAPS.has(key)) continue;
    payload[key] = cloneJsonValue(val);
  }
  return payload;
}

function computeShortFingerprint(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function advanceMergedFieldHlc(
  topHlc: HlcTimestamp,
  remoteHlc: HlcTimestamp,
  explicitMergedHlc?: HlcTimestamp
): HlcTimestamp {
  const maxFloor = topHlc && compareHlc(topHlc, remoteHlc) >= 0 ? topHlc : remoteHlc;
  if (explicitMergedHlc && compareHlc(explicitMergedHlc, maxFloor) > 0) return explicitMergedHlc;
  const parsed = parseHlc(maxFloor);
  if (!parsed) return maxFloor;
  const hasRoom = parsed.counter < 0xffff;
  return formatHlc({
    physicalMs: hasRoom ? parsed.physicalMs : parsed.physicalMs + 1,
    counter: hasRoom ? parsed.counter + 1 : 0,
    deviceId: parsed.deviceId,
  });
}

function getLeafFieldName(fieldPath: string): string {
  const idx = fieldPath.lastIndexOf('.');
  return idx >= 0 ? fieldPath.slice(idx + 1) : fieldPath;
}

function isLongTextFieldPath(fieldPath: string, longTextSet: ReadonlySet<string>): boolean {
  return longTextSet.has(fieldPath) || longTextSet.has(getLeafFieldName(fieldPath));
}

function isFieldUnsynced(
  fieldPath: string,
  unsyncedSet: ReadonlySet<string> | null,
  hasGlobalUnsynced: boolean
): boolean {
  if (hasGlobalUnsynced) return true;
  return unsyncedSet ? unsyncedSet.has(fieldPath) || unsyncedSet.has(getLeafFieldName(fieldPath)) : false;
}

function isKnownNullableFacetLeafPath(fieldPath: string): boolean {
  if (!fieldPath.startsWith('facets.')) return false;
  const segs = fieldPath.split('.');
  if (segs.length < 3 || !segs[1] || !segs[2]) return false;
  if (segs.includes(UNKNOWN_FIELDS_STORAGE_KEY)) return false;
  const facetNamespace = segs[1];
  if (facetNamespace.startsWith('u_')) return true;
  const parsed = parseBriqueModuleKey(facetNamespace);
  return parsed.isValid && KNOWN_NULLABLE_FACET_BRIQUES.has(parsed.briqueId);
}

function isNullableAllowedPath(fieldPath: string, existingVal: JsonValue | undefined): boolean {
  if (parseLevel2PayloadPath(fieldPath) !== null) return true;
  if (KNOWN_NULLABLE_SCHEMA_KEYS.has(fieldPath) || isKnownNullableFacetLeafPath(fieldPath)) {
    return existingVal === undefined || !isPlainJsonObject(existingVal);
  }
  return false;
}

/**
 * Fusionne champ par champ un objet local avec un patch distant estampillé `remoteHlc` :
 * Niveau 1, Niveau 2 (`facets.*` & `payload.<map>.<id>`), Pass-Through, `Option B` textes longs
 * et protection `vaultLocked: true`.
 */
export function mergeFieldMapsWithHlc<T extends JsonObject = JsonObject>(
  localObj: T,
  localFieldHlc: Readonly<Record<string, HlcTimestamp>>,
  remotePatch: Readonly<Record<string, JsonValue | undefined>>,
  remoteHlc: HlcTimestamp,
  options: MergeFieldMapsOptions = {}
): MergeFieldMapsResult<T> {
  const merged = cloneJsonValue(localObj) as JsonObject;
  const nextFieldHlc: Record<string, HlcTimestamp> = { ...localFieldHlc };
  const changedFields: string[] = [];
  const longTextConflictFields: string[] = [];
  let deferredEncryptedConflict = false;

  const unsyncedSet = options.localUnsyncedFields
    ? options.localUnsyncedFields instanceof Set
      ? options.localUnsyncedFields
      : new Set(options.localUnsyncedFields)
    : null;
  const hasGlobalUnsynced = options.hasLocalUnsyncedEdit === true;
  const longTextSet = new Set(options.longTextFields ?? DEFAULT_LONG_TEXT_FIELDS);
  const longTextMinLen = options.longTextMinLength ?? DEFAULT_LONG_TEXT_MIN_LENGTH;
  const separator = options.conflictSeparator ?? DEFAULT_CONFLICT_SEPARATOR;
  const isVaultLocked =
    options.isVaultLocked === true || options.vaultLocked === true || localObj.vaultLocked === true;

  const applySingleField = (
    container: JsonObject,
    propKey: string,
    fieldPath: string,
    remoteVal: JsonValue | undefined,
    deleteOnNull: boolean = false
  ): void => {
    if (remoteVal === undefined) return;
    const localVal = container[propKey];
    const localHlc = nextFieldHlc[fieldPath];

    const isSensitive =
      ENCRYPTED_SENSITIVE_KEYS.has(fieldPath) ||
      ENCRYPTED_SENSITIVE_KEYS.has(propKey) ||
      fieldPath.startsWith('facets.') ||
      isLongTextFieldPath(fieldPath, longTextSet);
    if (isVaultLocked && isSensitive) {
      if (localVal !== undefined ? !deepJsonEqual(localVal, remoteVal) : remoteVal !== null) {
        deferredEncryptedConflict = true;
      }
      return;
    }

    if (remoteVal === null && !isNullableAllowedPath(fieldPath, localVal)) return;

    const isLongConflict =
      typeof localVal === 'string' &&
      typeof remoteVal === 'string' &&
      localVal.length > 0 &&
      remoteVal.length > 0 &&
      isLongTextFieldPath(fieldPath, longTextSet) &&
      (localVal.length >= longTextMinLen ||
        localVal.includes('\n') ||
        remoteVal.length >= longTextMinLen ||
        remoteVal.includes('\n')) &&
      isFieldUnsynced(fieldPath, unsyncedSet, hasGlobalUnsynced);

    if (isLongConflict) {
      if (localVal === remoteVal) {
        if (!localHlc || compareHlc(remoteHlc, localHlc) > 0) nextFieldHlc[fieldPath] = remoteHlc;
        return;
      }
      const deltaKey = computeShortFingerprint(`${options.remoteOpId ?? remoteHlc}|${remoteVal}`);
      const hlcMarkerKey = `${CONFLICT_MARKER_HLC_PREFIX}${fieldPath}:${deltaKey}`;
      if (hlcMarkerKey in nextFieldHlc || (localVal.includes(separator) && localVal.includes(remoteVal))) {
        return;
      }
      if (remoteVal.includes(separator) && remoteVal.includes(localVal)) {
        container[propKey] = remoteVal;
        nextFieldHlc[fieldPath] = !localHlc || compareHlc(remoteHlc, localHlc) > 0 ? remoteHlc : localHlc;
        nextFieldHlc[hlcMarkerKey] = remoteHlc;
        changedFields.push(fieldPath);
        return;
      }
      const effLocalHlc = localHlc ?? '';
      const remoteNewer = !effLocalHlc || compareHlc(remoteHlc, effLocalHlc) >= 0;
      const topText = remoteNewer ? remoteVal : localVal;
      const botText = remoteNewer ? localVal : remoteVal;
      const topHlc = remoteNewer ? remoteHlc : effLocalHlc;
      const botHlc = remoteNewer ? effLocalHlc : remoteHlc;
      const pairKey = `${CONFLICT_PAIR_HLC_PREFIX}${fieldPath}:${computeShortFingerprint(`${topHlc}|${topText}||${botHlc}|${botText}`)}`;
      if (pairKey in nextFieldHlc) return;

      const mergedHlc = advanceMergedFieldHlc(topHlc || remoteHlc, remoteHlc, options.mergedHlc);
      container[propKey] = `${topText}\n\n${separator}\n\n${botText}`;
      nextFieldHlc[fieldPath] = mergedHlc;
      nextFieldHlc[hlcMarkerKey] = remoteHlc;
      nextFieldHlc[pairKey] = mergedHlc;
      changedFields.push(fieldPath);
      longTextConflictFields.push(fieldPath);
      return;
    }

    if (localHlc && compareHlc(remoteHlc, localHlc) <= 0) return;

    if (remoteVal === null && deleteOnNull) {
      if (localVal !== undefined) {
        delete container[propKey];
        changedFields.push(fieldPath);
      }
      nextFieldHlc[fieldPath] = remoteHlc;
      return;
    }

    if (!deepJsonEqual(localVal, remoteVal)) {
      container[propKey] = cloneJsonValue(remoteVal);
      changedFields.push(fieldPath);
    }
    nextFieldHlc[fieldPath] = remoteHlc;
  };

  for (const [key, remoteVal] of Object.entries(remotePatch)) {
    if (remoteVal === undefined) continue;

    if (key.startsWith('facets.')) {
      const segs = key.split('.');
      if (segs.length >= 3) {
        if (!isPlainJsonObject(merged.facets)) merged.facets = {};
        const facetsObj = merged.facets as JsonObject;
        if (!isPlainJsonObject(facetsObj[segs[1]])) facetsObj[segs[1]] = {};
        applySingleField(facetsObj[segs[1]] as JsonObject, segs.slice(2).join('.'), key, remoteVal);
        continue;
      }
    }

    if (key === 'facets' && isPlainJsonObject(remoteVal)) {
      if (isVaultLocked) {
        if (!deepJsonEqual(merged.facets, remoteVal)) deferredEncryptedConflict = true;
        continue;
      }
      if (!isPlainJsonObject(merged.facets)) merged.facets = {};
      const localFacets = merged.facets as JsonObject;
      for (const [briqueId, remoteFacet] of Object.entries(remoteVal)) {
        if (remoteFacet === undefined) continue;
        if (isPlainJsonObject(remoteFacet)) {
          if (!isPlainJsonObject(localFacets[briqueId])) localFacets[briqueId] = {};
          for (const [propName, propVal] of Object.entries(remoteFacet)) {
            applySingleField(localFacets[briqueId] as JsonObject, propName, `facets.${briqueId}.${propName}`, propVal);
          }
        } else {
          applySingleField(localFacets, briqueId, `facets.${briqueId}`, remoteFacet);
        }
      }
      continue;
    }

    if (key.startsWith('payload.')) {
      const rest = key.slice('payload.'.length);
      if (LEVEL2_MERGEABLE_SPACE_MAPS.has(rest)) {
        if (!isPlainJsonObject(remoteVal)) continue;
        const nestedMap = isPlainJsonObject(merged[key]) ? (merged[key] as JsonObject) : null;
        for (const [entryKey, entryVal] of Object.entries(remoteVal)) {
          if (!entryKey || entryVal === undefined) continue;
          const entryPath = `${key}.${entryKey}`;
          if (nestedMap) applySingleField(nestedMap, entryKey, entryPath, entryVal, true);
          else applySingleField(merged, entryPath, entryPath, entryVal);
        }
        continue;
      }
      const level2 = parseLevel2PayloadPath(key);
      if (level2 && isPlainJsonObject(merged.payload)) {
        const payloadObj = merged.payload as JsonObject;
        if (!isPlainJsonObject(payloadObj[level2.mapKey])) payloadObj[level2.mapKey] = {};
        applySingleField(payloadObj[level2.mapKey] as JsonObject, level2.entryKey, key, remoteVal, true);
        continue;
      }
    }

    applySingleField(merged, key, key, remoteVal);
  }

  return {
    merged: merged as T,
    fieldHlc: nextFieldHlc,
    changedFields,
    longTextConflictMerged: longTextConflictFields.length > 0,
    longTextConflictFields,
    deferredEncryptedConflict,
  };
}

/** Fusionne deux `spaces.payload` au Niveau 2 sur `LEVEL2_MERGEABLE_SPACE_MAPS`. */
export function mergeSpacePayloadWithHlc(
  localPayload: JsonObject,
  localFieldHlc: Readonly<Record<string, HlcTimestamp>>,
  remotePayload: JsonObject,
  remoteHlc: HlcTimestamp,
  options: MergeSpacePayloadOptions = {}
): MergeSpacePayloadResult {
  let curFlat: JsonObject = flattenSpacePayloadForHlc(localPayload);
  let curHlc: Record<string, HlcTimestamp> = { ...localFieldHlc };
  const byHlc = new Map<HlcTimestamp, Record<string, JsonValue | undefined>>();

  for (const [flatKey, val] of Object.entries(flattenSpacePayloadForHlc(remotePayload))) {
    const level2 = parseLevel2PayloadPath(flatKey);
    const parentKey = level2 ? `payload.${level2.mapKey}` : null;
    const effHlc =
      options.remoteFieldHlc?.[flatKey] ??
      (parentKey ? options.remoteFieldHlc?.[parentKey] : undefined) ??
      remoteHlc;
    const bucket = byHlc.get(effHlc) ?? {};
    bucket[flatKey] = val;
    byHlc.set(effHlc, bucket);
  }

  const changedFields: string[] = [];
  let deferredEncryptedConflict = false;
  for (const [groupHlc, patch] of byHlc.entries()) {
    const res = mergeFieldMapsWithHlc(curFlat, curHlc, patch, groupHlc, options);
    curFlat = res.merged;
    curHlc = res.fieldHlc;
    changedFields.push(...res.changedFields);
    if (res.deferredEncryptedConflict) deferredEncryptedConflict = true;
  }

  return {
    payload: unflattenSpacePayloadFromHlc(curFlat),
    fieldHlc: curHlc,
    changedFields,
    deferredEncryptedConflict,
  };
}
