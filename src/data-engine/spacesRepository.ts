/**
 * @file src/data-engine/spacesRepository.ts
 * @description Dépôt CRUD défensif sur `spaces` (`Unknown-Field Pass-Through`, `field_hlc_json`,
 *   journal `sync_journal`), suppression Zéro Trace d'un Carnet protégeant strictement les
 *   entités transversales (`owner_carnet_id IS NULL`), et helpers Portée 2 `local_device_kv`
 *   (strictement jamais écrits dans `sync_journal`).
 */

import type { HlcTimestamp, JsonObject, JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalSpace, SpaceKind } from '../contracts/store.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  UNKNOWN_FIELDS_STORAGE_KEY, appendSyncOp, cloneJsonValue, isPlainJsonObject,
  mergeUnknownFieldsBag, packBagWithUnknown, safeParseJson, unpackBagWithUnknown,
  type SyncWriteContext,
} from './syncJournalWriter.ts';

const ALLOWED_SPACE_KINDS: ReadonlySet<SpaceKind> = new Set([
  'carnet', 'meta_carnet', 'user_profile', 'user_blueprint',
  'user_module', 'shared_catalog', 'app_global_preferences',
]);

/** Entrée de création ou mise à jour d'un espace déclaratif `CanonicalSpace`. */
export type UpsertSpaceInput = Pick<CanonicalSpace, 'kind' | 'name'> &
  Partial<Omit<CanonicalSpace, 'kind' | 'name' | 'hlcUpdated'>>;

/** Compte-rendu de la suppression Zéro Trace d'un Carnet (`deleteCarnetZeroTrace`). */
export interface DeleteCarnetZeroTraceResult {
  readonly carnetId: UUIDv7;
  readonly deletedRecordsCount: number;
  readonly deletedLinksCount: number;
  readonly deletedSpace: boolean;
}

interface SpaceRow extends SqlRow {
  id: string; kind: string; name: string; template_id: string | null;
  payload_json: string; field_hlc_json: string; schema_version: number;
  hlc_updated: string; deleted_at: string | null;
}

function mergePayloadPassThrough(existing: JsonObject, incoming?: JsonObject): JsonObject {
  const merged = cloneJsonValue(existing);
  if (!incoming) return merged;
  for (const [k, v] of Object.entries(incoming)) {
    if (k === UNKNOWN_FIELDS_STORAGE_KEY || v === undefined) continue;
    if (v === null && merged[k] !== undefined && isPlainJsonObject(merged[k])) continue;
    merged[k] = cloneJsonValue(v);
  }
  return merged;
}

function rowToCanonicalSpace(row: SpaceRow): CanonicalSpace {
  const { bag: payload, unknownFields } = unpackBagWithUnknown(row.payload_json, false);
  const parsedHlc = safeParseJson<Record<string, HlcTimestamp>>(row.field_hlc_json, {});
  const fieldHlc = isPlainJsonObject(parsedHlc) ? (parsedHlc as Record<string, HlcTimestamp>) : {};
  return {
    id: row.id, kind: row.kind as SpaceKind, name: row.name, templateId: row.template_id,
    payload, fieldHlc, schemaVersion: Number(row.schema_version),
    hlcUpdated: row.hlc_updated, deletedAt: row.deleted_at,
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/**
 * Crée ou met à jour défensivement un espace dans `spaces` avec `Unknown-Field Pass-Through`,
 * horodatages `field_hlc_json` et écriture transactionnelle dans `sync_journal`.
 */
export function upsertSpace(
  driver: SqlStorageDriver,
  input: UpsertSpaceInput,
  ctx: SyncWriteContext
): CanonicalSpace {
  if (!ALLOWED_SPACE_KINDS.has(input.kind)) {
    throw new Error(`Catégorie spaces.kind invalide : "${String(input.kind)}"`);
  }
  const nowMs = Math.trunc(ctx.nowMs ?? Date.now());

  return driver.transaction(() => {
    const existingRow = input.id ? driver.queryOne<SpaceRow>('SELECT * FROM spaces WHERE id = ?;', [input.id]) : null;
    const ex = existingRow ? rowToCanonicalSpace(existingRow) : null;

    const id = ex ? ex.id : (input.id?.trim() || generateUuidV7(nowMs));
    const templateId = input.templateId !== undefined ? input.templateId : (ex?.templateId ?? null);
    const payload = mergePayloadPassThrough(ex?.payload ?? {}, input.payload);
    const unknownFields = mergeUnknownFieldsBag(ex?.unknownFields, input.unknownFields);
    const schemaVersion = input.schemaVersion ?? ex?.schemaVersion ?? 1;
    const deletedAt = input.deletedAt !== undefined ? input.deletedAt : (ex?.deletedAt ?? null);

    const fieldHlc: Record<string, HlcTimestamp> = {
      ...(ex?.fieldHlc ?? {}),
      ...(input.fieldHlc ?? {}),
      name: ctx.hlc,
    };
    for (const payloadKey of Object.keys(input.payload ?? {})) {
      fieldHlc[`payload.${payloadKey}`] = ctx.hlc;
    }

    driver.exec(
      `INSERT INTO spaces (id, kind, name, template_id, payload_json, field_hlc_json, schema_version, hlc_updated, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         kind = excluded.kind, name = excluded.name, template_id = excluded.template_id,
         payload_json = excluded.payload_json, field_hlc_json = excluded.field_hlc_json,
         schema_version = excluded.schema_version, hlc_updated = excluded.hlc_updated,
         deleted_at = excluded.deleted_at;`,
      [id, input.kind, input.name, templateId, packBagWithUnknown(payload, unknownFields), JSON.stringify(fieldHlc), schemaVersion, ctx.hlc, deletedAt]
    );

    if (!ctx.skipSyncJournal) {
      appendSyncOp(driver, {
        hlc: ctx.hlc, deviceId: ctx.deviceId, actorUserId: ctx.actorUserId ?? null,
        entityTable: 'spaces', entityId: id, opKind: deletedAt ? 'delete_tombstone' : 'upsert_fields',
        patch: { kind: input.kind, name: input.name, templateId, payload, deletedAt, ...(unknownFields ? { unknownFields } : {}) },
        schemaVersion, nowMs,
      });
    }

    return {
      id, kind: input.kind, name: input.name, templateId, payload, fieldHlc,
      schemaVersion, hlcUpdated: ctx.hlc, deletedAt,
      ...(unknownFields ? { unknownFields } : {}),
    };
  });
}

/** Retourne un espace `CanonicalSpace` par identifiant (`null` s'il est absent ou supprimé). */
export function getSpaceById(
  driver: SqlStorageDriver,
  spaceId: UUIDv7 | 'app_global_preferences',
  options: { readonly includeDeleted?: boolean } = {}
): CanonicalSpace | null {
  const sql = options.includeDeleted
    ? 'SELECT * FROM spaces WHERE id = ?;'
    : 'SELECT * FROM spaces WHERE id = ? AND deleted_at IS NULL;';
  const row = driver.queryOne<SpaceRow>(sql, [spaceId]);
  return row ? rowToCanonicalSpace(row) : null;
}

/** Liste tous les espaces d'une catégorie `SpaceKind` triés par nom puis identifiant. */
export function listSpacesByKind(
  driver: SqlStorageDriver,
  kind: SpaceKind,
  options: { readonly includeDeleted?: boolean } = {}
): CanonicalSpace[] {
  const sql = options.includeDeleted
    ? 'SELECT * FROM spaces WHERE kind = ? ORDER BY name ASC, id ASC;'
    : 'SELECT * FROM spaces WHERE kind = ? AND deleted_at IS NULL ORDER BY name ASC, id ASC;';
  return driver.query<SpaceRow>(sql, [kind]).map(rowToCanonicalSpace);
}

/** Pose un tombstone daté (`deleted_at = ctx.hlc`) sur un espace et journalise l'opération. */
export function deleteSpaceTombstone(
  driver: SqlStorageDriver,
  spaceId: UUIDv7 | 'app_global_preferences',
  ctx: SyncWriteContext
): boolean {
  return driver.transaction(() => {
    if (!driver.queryOne<{ id: string }>('SELECT id FROM spaces WHERE id = ? AND deleted_at IS NULL;', [spaceId])) return false;
    driver.exec('UPDATE spaces SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [ctx.hlc, ctx.hlc, spaceId]);
    if (!ctx.skipSyncJournal) {
      appendSyncOp(driver, {
        hlc: ctx.hlc, deviceId: ctx.deviceId, actorUserId: ctx.actorUserId ?? null,
        entityTable: 'spaces', entityId: spaceId, opKind: 'delete_tombstone',
        patch: { deletedAt: ctx.hlc }, nowMs: ctx.nowMs,
      });
    }
    return true;
  });
}

/**
 * Supprime un Carnet (« Zéro Trace ») en protégeant strictement les entités transversales
 * (`records.owner_carnet_id IS NULL`) et les liens transversaux (`links.scope_carnet_id IS NULL`) :
 * purge uniquement les `records` du Carnet, ses `derived_fts` / `derived_field_values`,
 * ses `links` de `scope_carnet_id = carnetId` et son entrée `spaces (kind = 'carnet')`.
 */
export function deleteCarnetZeroTrace(
  driver: SqlStorageDriver,
  carnetId: UUIDv7,
  ctx: SyncWriteContext
): DeleteCarnetZeroTraceResult {
  const safeCarnetId = carnetId.trim();
  if (!safeCarnetId) throw new Error('deleteCarnetZeroTrace requiert un carnetId non vide.');

  return driver.transaction(() => {
    const recordRows = driver.query<{ id: string }>(
      'SELECT id FROM records WHERE owner_carnet_id = ? AND deleted_at IS NULL;',
      [safeCarnetId]
    );
    for (const rec of recordRows) {
      driver.exec('UPDATE records SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [ctx.hlc, ctx.hlc, rec.id]);
      driver.exec('DELETE FROM derived_fts WHERE record_id = ?;', [rec.id]);
      if (!ctx.skipSyncJournal) {
        appendSyncOp(driver, {
          hlc: ctx.hlc, deviceId: ctx.deviceId, actorUserId: ctx.actorUserId ?? null,
          entityTable: 'records', entityId: rec.id, opKind: 'delete_tombstone',
          patch: { deletedAt: ctx.hlc, ownerCarnetId: safeCarnetId }, nowMs: ctx.nowMs,
        });
      }
    }
    driver.exec('DELETE FROM derived_fts WHERE owner_carnet_id = ?;', [safeCarnetId]);
    driver.exec('DELETE FROM derived_field_values WHERE owner_carnet_id = ?;', [safeCarnetId]);

    const linkRows = driver.query<{ id: string }>(
      'SELECT id FROM links WHERE scope_carnet_id = ? AND deleted_at IS NULL;',
      [safeCarnetId]
    );
    for (const link of linkRows) {
      driver.exec('UPDATE links SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [ctx.hlc, ctx.hlc, link.id]);
      if (!ctx.skipSyncJournal) {
        appendSyncOp(driver, {
          hlc: ctx.hlc, deviceId: ctx.deviceId, actorUserId: ctx.actorUserId ?? null,
          entityTable: 'links', entityId: link.id, opKind: 'delete_tombstone',
          patch: { deletedAt: ctx.hlc, scopeCarnetId: safeCarnetId }, nowMs: ctx.nowMs,
        });
      }
    }

    const carnetSpace = driver.queryOne<{ id: string }>(
      "SELECT id FROM spaces WHERE id = ? AND kind = 'carnet' AND deleted_at IS NULL;",
      [safeCarnetId]
    );
    const deletedSpace = carnetSpace ? deleteSpaceTombstone(driver, safeCarnetId, ctx) : false;

    return {
      carnetId: safeCarnetId,
      deletedRecordsCount: recordRows.length,
      deletedLinksCount: linkRows.length,
      deletedSpace,
    };
  });
}

// ---------------------------------------------------------------------------
// HELPERS PORTÉE 2 : `local_device_kv` (JAMAIS ÉCRIT DANS `sync_journal`)
// ---------------------------------------------------------------------------

/** Lit une valeur JSON locale d'appareil depuis `local_device_kv` (`undefined` si absente). */
export function getDeviceKv<T extends JsonValue = JsonValue>(
  driver: SqlStorageDriver,
  key: string
): T | undefined {
  const row = driver.queryOne<{ value_json: string }>('SELECT value_json FROM local_device_kv WHERE key = ?;', [key]);
  return row ? safeParseJson<T | undefined>(row.value_json, undefined) : undefined;
}

/** Persiste une préférence locale d'appareil dans `local_device_kv` (zéro entrée `sync_journal`). */
export function setDeviceKv<T extends JsonValue = JsonValue>(
  driver: SqlStorageDriver,
  key: string,
  value: T,
  nowMs: number = Date.now()
): void {
  driver.exec(
    `INSERT INTO local_device_kv (key, value_json, updated_at_ms)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at_ms = excluded.updated_at_ms;`,
    [key, JSON.stringify(value), Math.trunc(nowMs)]
  );
}

/** Supprime une clé locale d'appareil de `local_device_kv` (zéro entrée `sync_journal`). */
export function deleteDeviceKv(driver: SqlStorageDriver, key: string): boolean {
  if (!driver.queryOne<{ key: string }>('SELECT key FROM local_device_kv WHERE key = ?;', [key])) return false;
  driver.exec('DELETE FROM local_device_kv WHERE key = ?;', [key]);
  return true;
}
