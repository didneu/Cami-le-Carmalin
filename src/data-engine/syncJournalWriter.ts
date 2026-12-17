/**
 * @file src/data-engine/syncJournalWriter.ts
 * @description Écriture canonique dans `sync_journal` (`DeltaSync`) et moteur pur de fusion
 *   champ par champ par `HLC` (Niveau 1 colonnes cœur + Niveau 2 `facets.<brique>.<prop>`),
 *   garantissant « Unknown-Field Pass-Through » et la concaténation visible déterministe
 *   et idempotente sur conflit concurrent texte long (`Option B`, `ANNEXE_2 §12.3`).
 */

import type {
  HlcTimestamp,
  JsonObject,
  JsonValue,
  SchemaVersion,
  UUIDv7,
} from '../contracts/core.ts';
import type {
  SyncEntityTable,
  SyncJournalEntry,
  SyncOpKind,
} from '../contracts/store.ts';
import { compareHlc, formatHlc, parseHlc } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';

/** Tables autorisées dans `sync_journal` (Portée 2 `local_device_kv` strictement exclue). */
const ALLOWED_SYNC_TABLES: ReadonlySet<SyncEntityTable> = new Set([
  'records',
  'links',
  'spaces',
  'media_blobs',
]);

/** Opérations différentielles autorisées dans `sync_journal`. */
const ALLOWED_SYNC_OP_KINDS: ReadonlySet<SyncOpKind> = new Set([
  'upsert_fields',
  'delete_tombstone',
  'purge_brique_facet',
]);

/** Champs texte long éligibles par défaut à la concaténation anti-perte Option B. */
export const DEFAULT_LONG_TEXT_FIELDS: readonly string[] = ['notes', 'description'];

/** Seuil minimal de longueur (en caractères) qualifiant un champ texte long. */
export const DEFAULT_LONG_TEXT_MIN_LENGTH = 120;

/** Séparateur par défaut (injecté traduit par l'appelant en production via `src/i18n/`). */
export const DEFAULT_CONFLICT_SEPARATOR =
  '--- Conflit de synchronisation : version concurrente ---';

const CONFLICT_MARKER_HLC_PREFIX = '__conflict_id__:';
const CONFLICT_PAIR_HLC_PREFIX = '__conflict_pair__:';

/** Clés sensibles ne devant jamais être fusionnées en clair si `vault_scope` est verrouillé. */
const ENCRYPTED_SENSITIVE_KEYS: ReadonlySet<string> = new Set([
  'encryptedPayload', 'encrypted_payload', 'title', 'facets', 'notes', 'description',
  'startLocal', 'start_local', 'endLocal', 'end_local', 'startTz', 'start_tz', 'endTz', 'end_tz',
  'startUtcMs', 'start_utc_ms', 'endUtcMs', 'end_utc_ms',
  'dueLocal', 'due_local', 'dueUtcMs', 'due_utc_ms', 'reminders', 'reminders_json',
]);

/** Clés schéma légitimement nullables pouvant être effacées par un delta distant plus récent. */
const KNOWN_NULLABLE_SCHEMA_KEYS: ReadonlySet<string> = new Set([
  'ownerCarnetId', 'owner_carnet_id', 'parentId', 'parent_id',
  'startLocal', 'start_local', 'endLocal', 'end_local', 'startTz', 'start_tz', 'endTz', 'end_tz',
  'startUtcMs', 'start_utc_ms', 'endUtcMs', 'end_utc_ms', 'dueLocal', 'due_local', 'dueUtcMs', 'due_utc_ms',
  'vaultScope', 'vault_scope', 'encryptedPayload', 'encrypted_payload',
  'createdBy', 'created_by', 'updatedBy', 'updated_by',
  'archivedAtMs', 'archived_at_ms', 'archivePackId', 'archive_pack_id',
  'sealedHash', 'sealed_hash', 'recurrenceOriginKey', 'recurrence_origin_key',
  'trashedAtMs', 'trashed_at_ms', 'deletedAt', 'deleted_at',
  'templateId', 'template_id', 'scopeCarnetId', 'scope_carnet_id',
]);

/** Contexte d'écriture transactionnel partagé par les dépôts du Magasin Canonique. */
export interface SyncWriteContext {
  readonly deviceId: UUIDv7;
  readonly hlc: HlcTimestamp;
  readonly actorUserId?: UUIDv7 | null;
  readonly nowMs?: number;
  readonly isSyncOrReindex?: boolean;
  readonly skipSyncJournal?: boolean;
  readonly targetIsVaultScoped?: boolean;
}

/** Entrée d'opération à consigner dans `sync_journal`. */
export interface AppendSyncOpInput {
  readonly hlc: HlcTimestamp;
  readonly deviceId: UUIDv7;
  readonly actorUserId?: UUIDv7 | null;
  readonly entityTable: SyncEntityTable;
  readonly entityId: UUIDv7;
  readonly opKind: SyncOpKind;
  readonly patch: JsonObject;
  readonly schemaVersion?: SchemaVersion;
  readonly pushedMask?: number;
  readonly nowMs?: number;
}

/** Options de fusion champ par champ HLC et concaténation texte long Option B. */
export interface MergeFieldMapsOptions {
  readonly localUnsyncedFields?: ReadonlySet<string> | readonly string[];
  readonly hasLocalUnsyncedEdit?: boolean;
  readonly longTextFields?: readonly string[];
  readonly longTextMinLength?: number;
  readonly conflictSeparator?: string;
  readonly remoteOpId?: string;
  readonly isVaultLocked?: boolean;
  readonly mergedHlc?: HlcTimestamp;
}

/** Résultat structuré d'une fusion HLC champ par champ. */
export interface MergeFieldMapsResult<T extends JsonObject = JsonObject> {
  readonly merged: T;
  readonly fieldHlc: Record<string, HlcTimestamp>;
  readonly changedFields: string[];
  readonly longTextConflictMerged: boolean;
  readonly longTextConflictFields: string[];
  readonly deferredEncryptedConflict: boolean;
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

/** Clé réservée de persistance transparente du sac `unknownFields` dans les colonnes JSON. */
export const UNKNOWN_FIELDS_STORAGE_KEY = '__unknown_fields__';

/**
 * Fusionne défensivement deux sacs de champs inconnus (« Unknown-Field Pass-Through ») :
 * ne supprime jamais une clé existante et n'écrase jamais par `undefined` ou `null`.
 */
export function mergeUnknownFieldsBag(
  existing: Record<string, JsonValue> | undefined,
  incoming: Record<string, JsonValue> | undefined
): Record<string, JsonValue> | undefined {
  const merged: Record<string, JsonValue> = existing ? cloneJsonValue(existing) : {};
  if (incoming && isPlainJsonObject(incoming)) {
    for (const [key, value] of Object.entries(incoming)) {
      if (value === undefined || value === null) continue;
      merged[key] = cloneJsonValue(value);
    }
  }
  return Object.keys(merged).length > 0 ? merged : undefined;
}

/** Parse défensivement un texte JSON en retournant `fallback` si nul ou invalide. */
export function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Extrait un objet JSON et son éventuel sac `__unknown_fields__` préservé. */
export function unpackBagWithUnknown(
  rawJson: unknown,
  onlyPlainObjectValues: boolean = false
): { bag: JsonObject; unknownFields?: Record<string, JsonValue> } {
  const parsed = safeParseJson<JsonObject>(rawJson, {});
  const bag: JsonObject = {};
  let unknownFields: Record<string, JsonValue> | undefined;
  for (const [k, v] of Object.entries(parsed)) {
    if (k === UNKNOWN_FIELDS_STORAGE_KEY) {
      if (isPlainJsonObject(v) && Object.keys(v).length > 0) unknownFields = cloneJsonValue(v);
      continue;
    }
    if (!onlyPlainObjectValues || isPlainJsonObject(v)) bag[k] = cloneJsonValue(v);
  }
  return unknownFields ? { bag, unknownFields } : { bag };
}

/** Sérialise un objet JSON en embarquant `__unknown_fields__` s'il est non vide. */
export function packBagWithUnknown(
  bag: Record<string, JsonValue | undefined>,
  unknownFields?: Record<string, JsonValue>
): string {
  const out: JsonObject = {};
  for (const [k, v] of Object.entries(bag)) {
    if (k !== UNKNOWN_FIELDS_STORAGE_KEY && v !== undefined) out[k] = cloneJsonValue(v);
  }
  if (unknownFields && Object.keys(unknownFields).length > 0) {
    out[UNKNOWN_FIELDS_STORAGE_KEY] = cloneJsonValue(unknownFields);
  }
  return JSON.stringify(out);
}

function computeShortFingerprint(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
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
  if (explicitMergedHlc && compareHlc(explicitMergedHlc, maxFloor) > 0) {
    return explicitMergedHlc;
  }
  const parsed = parseHlc(maxFloor);
  if (!parsed) return maxFloor;
  const nextCounter = parsed.counter < 0xffff ? parsed.counter + 1 : 0;
  const nextPhysicalMs = parsed.counter < 0xffff ? parsed.physicalMs : parsed.physicalMs + 1;
  return formatHlc({ physicalMs: nextPhysicalMs, counter: nextCounter, deviceId: parsed.deviceId });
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
  if (!unsyncedSet) return false;
  return unsyncedSet.has(fieldPath) || unsyncedSet.has(getLeafFieldName(fieldPath));
}

function canOverwriteWithNull(fieldPath: string, existingVal: JsonValue | undefined): boolean {
  return existingVal !== undefined && !isPlainJsonObject(existingVal) && KNOWN_NULLABLE_SCHEMA_KEYS.has(fieldPath);
}

function areJsonValuesEqual(a: JsonValue | undefined, b: JsonValue | undefined): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Écrit une opération canonique dans `sync_journal` avec `op_id = generateUuidV7()`.
 * Rejette strictement toute table hors liste blanche (jamais `local_device_kv` ni index dérivés).
 */
export function appendSyncOp(driver: SqlStorageDriver, op: AppendSyncOpInput): SyncJournalEntry {
  if (!ALLOWED_SYNC_TABLES.has(op.entityTable)) {
    throw new Error(
      `Table interdite dans sync_journal (Portée 2 / dérivée exclue) : "${String(op.entityTable)}"`
    );
  }
  if (!ALLOWED_SYNC_OP_KINDS.has(op.opKind)) {
    throw new Error(`Type d'opération sync_journal invalide : "${String(op.opKind)}"`);
  }
  if (!op.deviceId || !op.hlc || !op.entityId) {
    throw new Error('appendSyncOp requiert hlc, deviceId et entityId non vides.');
  }

  const opId = generateUuidV7(op.nowMs);
  const actorUserId = op.actorUserId ?? null;
  const schemaVersion = op.schemaVersion ?? 1;
  const pushedMask = op.pushedMask ?? 0;
  const patchCopy = cloneJsonValue(op.patch);

  driver.exec(
    `INSERT INTO sync_journal (
       op_id, hlc, device_id, actor_user_id, entity_table, entity_id,
       op_kind, patch_json, schema_version, pushed_mask
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      opId, op.hlc, op.deviceId, actorUserId, op.entityTable, op.entityId,
      op.opKind, JSON.stringify(patchCopy), schemaVersion, pushedMask,
    ]
  );

  return {
    opId, hlc: op.hlc, deviceId: op.deviceId, actorUserId,
    entityTable: op.entityTable, entityId: op.entityId, opKind: op.opKind,
    patch: patchCopy, schemaVersion, pushedMask,
  };
}

/**
 * Fusionne champ par champ un objet local avec un patch distant estampillé `remoteHlc` :
 * - Niveau 1 (colonnes cœur) et Niveau 2 (`facets.<brique_id>.<prop>` & `facets.custom.<field_id>`) ;
 * - « Unknown-Field Pass-Through » : toute clé/facette inconnue est préservée intacte ;
 * - Concaténation visible déterministe & idempotente sur conflit concurrent texte long (`Option B`) ;
 * - Carnet `vault_scope` verrouillé : renvoie `deferredEncryptedConflict: true` sans concaténer.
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
    ? (options.localUnsyncedFields instanceof Set
        ? options.localUnsyncedFields
        : new Set(options.localUnsyncedFields))
    : null;
  const hasGlobalUnsynced = options.hasLocalUnsyncedEdit === true;
  const longTextSet = new Set(options.longTextFields ?? DEFAULT_LONG_TEXT_FIELDS);
  const longTextMinLen = options.longTextMinLength ?? DEFAULT_LONG_TEXT_MIN_LENGTH;
  const separator = options.conflictSeparator ?? DEFAULT_CONFLICT_SEPARATOR;
  const isVaultLocked = options.isVaultLocked === true;

  const applySingleField = (
    container: JsonObject,
    propKey: string,
    fieldPath: string,
    remoteVal: JsonValue | undefined
  ): void => {
    if (remoteVal === undefined) return;
    const localVal = container[propKey];
    const localHlc = nextFieldHlc[fieldPath];

    const isSensitivePath =
      ENCRYPTED_SENSITIVE_KEYS.has(fieldPath) ||
      ENCRYPTED_SENSITIVE_KEYS.has(propKey) ||
      fieldPath.startsWith('facets.') ||
      isLongTextFieldPath(fieldPath, longTextSet);
    if (isVaultLocked && isSensitivePath) {
      if (localVal !== undefined && !areJsonValuesEqual(localVal, remoteVal)) {
        deferredEncryptedConflict = true;
      }
      return;
    }

    if (remoteVal === null && localVal !== undefined && !canOverwriteWithNull(fieldPath, localVal)) {
      return;
    }

    // Conflit concurrent réel hors-ligne sur texte long (`Option B`)
    if (
      typeof localVal === 'string' &&
      typeof remoteVal === 'string' &&
      localVal.length > 0 &&
      remoteVal.length > 0 &&
      isLongTextFieldPath(fieldPath, longTextSet) &&
      (localVal.length >= longTextMinLen || localVal.includes('\n') || remoteVal.length >= longTextMinLen || remoteVal.includes('\n')) &&
      isFieldUnsynced(fieldPath, unsyncedSet, hasGlobalUnsynced)
    ) {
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

      const effectiveLocalHlc = localHlc ?? '';
      const remoteIsNewer = !effectiveLocalHlc || compareHlc(remoteHlc, effectiveLocalHlc) >= 0;
      const topText = remoteIsNewer ? remoteVal : localVal;
      const bottomText = remoteIsNewer ? localVal : remoteVal;
      const topHlc = remoteIsNewer ? remoteHlc : effectiveLocalHlc;
      const bottomHlc = remoteIsNewer ? effectiveLocalHlc : remoteHlc;

      const pairRef = computeShortFingerprint(`${topHlc}|${topText}||${bottomHlc}|${bottomText}`);
      const pairMarkerKey = `${CONFLICT_PAIR_HLC_PREFIX}${fieldPath}:${pairRef}`;
      if (pairMarkerKey in nextFieldHlc) return;

      const mergedFieldHlc = advanceMergedFieldHlc(topHlc || remoteHlc, remoteHlc, options.mergedHlc);
      container[propKey] = `${topText}\n\n${separator}\n\n${bottomText}`;
      nextFieldHlc[fieldPath] = mergedFieldHlc;
      nextFieldHlc[hlcMarkerKey] = remoteHlc;
      nextFieldHlc[pairMarkerKey] = mergedFieldHlc;
      changedFields.push(fieldPath);
      longTextConflictFields.push(fieldPath);
      return;
    }

    if (localHlc && compareHlc(remoteHlc, localHlc) <= 0) return;
    if (remoteVal === null && localVal === undefined && !KNOWN_NULLABLE_SCHEMA_KEYS.has(fieldPath)) return;

    if (!areJsonValuesEqual(localVal, remoteVal)) {
      container[propKey] = cloneJsonValue(remoteVal);
      changedFields.push(fieldPath);
    }
    nextFieldHlc[fieldPath] = remoteHlc;
  };

  for (const [key, remoteVal] of Object.entries(remotePatch)) {
    if (remoteVal === undefined) continue;

    if (key.startsWith('facets.')) {
      const segments = key.split('.');
      if (segments.length >= 3) {
        const briqueId = segments[1];
        const propName = segments.slice(2).join('.');
        if (!isPlainJsonObject(merged.facets)) merged.facets = {};
        const facetsObj = merged.facets as JsonObject;
        if (!isPlainJsonObject(facetsObj[briqueId])) facetsObj[briqueId] = {};
        applySingleField(facetsObj[briqueId] as JsonObject, propName, key, remoteVal);
        continue;
      }
    }

    if (key === 'facets' && isPlainJsonObject(remoteVal)) {
      if (isVaultLocked) {
        if (!areJsonValuesEqual(merged.facets, remoteVal)) deferredEncryptedConflict = true;
        continue;
      }
      if (!isPlainJsonObject(merged.facets)) merged.facets = {};
      const localFacets = merged.facets as JsonObject;
      for (const [briqueId, remoteFacet] of Object.entries(remoteVal)) {
        if (remoteFacet === undefined) continue;
        if (isPlainJsonObject(remoteFacet)) {
          if (!isPlainJsonObject(localFacets[briqueId])) localFacets[briqueId] = {};
          const localBriqueObj = localFacets[briqueId] as JsonObject;
          for (const [propName, propVal] of Object.entries(remoteFacet)) {
            applySingleField(localBriqueObj, propName, `facets.${briqueId}.${propName}`, propVal);
          }
        } else {
          applySingleField(localFacets, briqueId, `facets.${briqueId}`, remoteFacet);
        }
      }
      continue;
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
