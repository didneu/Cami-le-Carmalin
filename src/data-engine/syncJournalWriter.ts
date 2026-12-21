/**
 * @file src/data-engine/syncJournalWriter.ts
 * @description Écriture, lecture incrémentale et compaction canoniques de `sync_journal`
 *   (`DeltaSync`) ainsi que les helpers de sérialisation JSON Pass-Through.
 *   Ré-exporte les symboles publics de `./hlcFieldMerger.ts` pour rétrocompatibilité totale.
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
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { SqlBindValue, SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  UNKNOWN_FIELDS_STORAGE_KEY,
  cloneJsonValue,
  isPlainJsonObject,
} from './hlcFieldMerger.ts';

export {
  DEFAULT_CONFLICT_SEPARATOR,
  DEFAULT_LONG_TEXT_FIELDS,
  DEFAULT_LONG_TEXT_MIN_LENGTH,
  KNOWN_NULLABLE_SCHEMA_KEYS,
  LEVEL2_MERGEABLE_SPACE_MAPS,
  UNKNOWN_FIELDS_STORAGE_KEY,
  cloneJsonValue,
  computeDifferentialPatch,
  deepJsonEqual,
  flattenSpacePayloadForHlc,
  isPlainJsonObject,
  mergeFieldMapsWithHlc,
  mergeSpacePayloadWithHlc,
  unflattenSpacePayloadFromHlc,
  type DifferentialPatchResult,
  type MergeFieldMapsOptions,
  type MergeFieldMapsResult,
  type MergeSpacePayloadOptions,
  type MergeSpacePayloadResult,
} from './hlcFieldMerger.ts';

/** Tables autorisées dans `sync_journal` (Portée 2 `local_device_kv` strictement exclue). */
const ALLOWED_SYNC_TABLES: ReadonlySet<SyncEntityTable> = new Set([
  'records', 'links', 'spaces', 'media_blobs',
]);

/** Opérations différentielles autorisées dans `sync_journal`. */
const ALLOWED_SYNC_OP_KINDS: ReadonlySet<SyncOpKind> = new Set([
  'upsert_fields', 'delete_tombstone', 'purge_brique_facet',
]);

const DEFAULT_READ_SYNC_OPS_LIMIT = 500;
const MAX_READ_SYNC_OPS_LIMIT = 1_000;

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

/** Options de lecture incrémentale des opérations `sync_journal`. */
export interface ReadSyncOpsOptions {
  readonly entityTable?: SyncEntityTable;
  readonly onlyUnpushed?: boolean;
  readonly limit?: number;
}

/** Options de compaction sécurisée de `sync_journal`. */
export interface CompactSyncJournalOptions {
  readonly beforeHlc: HlcTimestamp;
  readonly includeUnpushed?: boolean;
}

/** Compte-rendu d'une compaction de `sync_journal`. */
export interface CompactSyncJournalResult {
  readonly deletedCount: number;
}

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

function rowToSyncJournalEntry(row: SqlRow): SyncJournalEntry {
  return {
    opId: String(row.op_id),
    hlc: String(row.hlc),
    deviceId: String(row.device_id),
    actorUserId: row.actor_user_id == null ? null : String(row.actor_user_id),
    entityTable: String(row.entity_table) as SyncEntityTable,
    entityId: String(row.entity_id),
    opKind: String(row.op_kind) as SyncOpKind,
    patch: safeParseJson<JsonObject>(row.patch_json, {}),
    schemaVersion: Number(row.schema_version ?? 1),
    pushedMask: Number(row.pushed_mask ?? 0),
  };
}

/**
 * Écrit une opération canonique dans `sync_journal` avec `op_id = generateUuidV7()`.
 * Rejette strictement toute table hors liste blanche (jamais `local_device_kv` ni index dérivés).
 */
export function appendSyncOp(
  driver: SqlStorageDriver,
  op: AppendSyncOpInput
): SyncJournalEntry {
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

/** Lit les opérations `sync_journal` postérieures à `sinceHlc` par ordre HLC croissant. */
export function readSyncOpsSince(
  driver: SqlStorageDriver,
  sinceHlc: HlcTimestamp | null = null,
  options: ReadSyncOpsOptions = {}
): SyncJournalEntry[] {
  const clauses: string[] = [];
  const params: SqlBindValue[] = [];

  if (sinceHlc) {
    clauses.push('hlc > ?');
    params.push(sinceHlc);
  }
  if (options.entityTable) {
    if (!ALLOWED_SYNC_TABLES.has(options.entityTable)) {
      throw new Error(`Table sync_journal invalide : "${String(options.entityTable)}"`);
    }
    clauses.push('entity_table = ?');
    params.push(options.entityTable);
  }
  if (options.onlyUnpushed) clauses.push('pushed_mask = 0');

  const rawLimit = options.limit ?? DEFAULT_READ_SYNC_OPS_LIMIT;
  const safeLimit = Math.max(1, Math.min(MAX_READ_SYNC_OPS_LIMIT, Math.trunc(rawLimit)));
  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  params.push(safeLimit);

  const rows = driver.query<SqlRow>(
    `SELECT * FROM sync_journal ${whereSql} ORDER BY hlc ASC, op_id ASC LIMIT ?;`,
    params
  );
  return rows.map(rowToSyncJournalEntry);
}

/** Purge atomiquement les entrées `sync_journal` antérieures ou égales à `beforeHlc`. */
export function compactSyncJournal(
  driver: SqlStorageDriver,
  options: CompactSyncJournalOptions
): CompactSyncJournalResult {
  const safeHorizon = options.beforeHlc.trim();
  if (!safeHorizon) {
    throw new Error('compactSyncJournal requiert un horizon beforeHlc non vide.');
  }

  return driver.transaction(() => {
    const predicate = options.includeUnpushed ? 'hlc <= ?' : 'hlc <= ? AND pushed_mask != 0';
    const countRow = driver.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM sync_journal WHERE ${predicate};`,
      [safeHorizon]
    );
    const deletedCount = Number(countRow?.cnt ?? 0);
    if (deletedCount > 0) {
      driver.exec(`DELETE FROM sync_journal WHERE ${predicate};`, [safeHorizon]);
    }
    return { deletedCount };
  });
}
