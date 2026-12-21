/**
 * @file src/data-engine/spacesRepository.ts
 * @description Dépôt CRUD défensif et strictement différentiel sur `spaces`
 *   (`Unknown-Field Pass-Through`, `field_hlc_json` Niveau 2 sur `LEVEL2_MERGEABLE_SPACE_MAPS`,
 *   journal `sync_journal` zéro bruit), suppression Zéro Trace d'un Carnet protégeant
 *   strictement les entités transversales (`owner_carnet_id IS NULL`), et helpers Portée 2
 *   `local_device_kv` (strictement jamais écrits dans `sync_journal`).
 */

import type { HlcTimestamp, JsonObject, JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalSpace, SpaceKind, SyncOpKind } from '../contracts/store.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { UPSERT_SPACE_SQL, rowToCanonicalSpace, spaceToUpsertParams } from './recordMappers.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  LEVEL2_MERGEABLE_SPACE_MAPS,
  UNKNOWN_FIELDS_STORAGE_KEY,
  cloneJsonValue,
  computeDifferentialPatch,
  flattenSpacePayloadForHlc,
  isPlainJsonObject,
} from './hlcFieldMerger.ts';
import {
  appendSyncOp,
  mergeUnknownFieldsBag,
  safeParseJson,
  type SyncWriteContext,
} from './syncJournalWriter.ts';

const ALLOWED_SPACE_KINDS: ReadonlySet<SpaceKind> = new Set([
  'carnet', 'meta_carnet', 'user_profile', 'user_blueprint',
  'user_module', 'shared_catalog', 'app_global_preferences',
]);

/** Entrée de création ou mise à jour d'un espace déclaratif `CanonicalSpace`. */
export type UpsertSpaceInput = Pick<CanonicalSpace, 'kind' | 'name'> &
  Partial<Omit<CanonicalSpace, 'kind' | 'name' | 'hlcUpdated'>>;

/** Options explicites d'écriture d'un espace (retrait ciblé Zéro Trace hors Pass-Through). */
export interface UpsertSpaceOptions {
  readonly removePayloadKeys?: readonly string[];
}

/** Compte-rendu de la suppression Zéro Trace d'un Carnet (`deleteCarnetZeroTrace`). */
export interface DeleteCarnetZeroTraceResult {
  readonly carnetId: UUIDv7;
  readonly deletedRecordsCount: number;
  readonly deletedLinksCount: number;
  readonly deletedSpace: boolean;
}

interface SpaceFlatInput {
  readonly kind: SpaceKind;
  readonly name: string;
  readonly templateId: string | null;
  readonly payload: JsonObject;
  readonly deletedAt: HlcTimestamp | null;
  readonly unknownFields?: Record<string, JsonValue>;
}

function mergePayloadPassThrough(existing: JsonObject, incoming?: JsonObject): JsonObject {
  const merged = cloneJsonValue(existing);
  if (!incoming || !isPlainJsonObject(incoming)) return merged;
  for (const [k, v] of Object.entries(incoming)) {
    if (k === UNKNOWN_FIELDS_STORAGE_KEY || v === undefined) continue;
    if (LEVEL2_MERGEABLE_SPACE_MAPS.has(k)) {
      if (!isPlainJsonObject(v)) continue;
      const currentMap = isPlainJsonObject(merged[k])
        ? cloneJsonValue(merged[k] as JsonObject)
        : {};
      for (const [entryKey, entryVal] of Object.entries(v)) {
        if (!entryKey || entryVal === undefined) continue;
        if (entryVal === null) {
          delete currentMap[entryKey];
        } else {
          currentMap[entryKey] = cloneJsonValue(entryVal);
        }
      }
      merged[k] = currentMap;
      continue;
    }
    if (v === null && merged[k] !== undefined && isPlainJsonObject(merged[k])) continue;
    merged[k] = cloneJsonValue(v);
  }
  return merged;
}

function buildSpaceFlatState(space: SpaceFlatInput): Record<string, JsonValue> {
  const flat: Record<string, JsonValue> = {
    kind: space.kind,
    name: space.name,
    templateId: space.templateId,
    deletedAt: space.deletedAt,
    ...flattenSpacePayloadForHlc(space.payload),
  };
  if (space.unknownFields && Object.keys(space.unknownFields).length > 0) {
    flat.unknownFields = cloneJsonValue(space.unknownFields);
  }
  return flat;
}

function emitSpaceSyncOp(
  driver: SqlStorageDriver,
  entityId: UUIDv7 | 'app_global_preferences',
  opKind: SyncOpKind,
  patch: JsonObject,
  schemaVersion: number,
  ctx: SyncWriteContext,
  nowMs?: number
): void {
  if (ctx.skipSyncJournal) return;
  appendSyncOp(driver, {
    hlc: ctx.hlc,
    deviceId: ctx.deviceId,
    actorUserId: ctx.actorUserId ?? null,
    entityTable: 'spaces',
    entityId,
    opKind,
    patch,
    schemaVersion,
    nowMs,
  });
}

/**
 * Crée ou met à jour défensivement un espace dans `spaces` avec `Unknown-Field Pass-Through`,
 * horodatages `field_hlc_json` Niveau 2 et patch strictement différentiel dans `sync_journal`
 * (`0` écriture si aucun champ métier n'a changé).
 */
export function upsertSpace(
  driver: SqlStorageDriver,
  input: UpsertSpaceInput,
  ctx: SyncWriteContext,
  options?: UpsertSpaceOptions
): CanonicalSpace {
  if (!ALLOWED_SPACE_KINDS.has(input.kind)) {
    throw new Error(`Catégorie spaces.kind invalide : "${String(input.kind)}"`);
  }
  const nowMs = Math.trunc(ctx.nowMs ?? Date.now());

  return driver.transaction(() => {
    const existingRow = input.id
      ? driver.queryOne<SqlRow>('SELECT * FROM spaces WHERE id = ?;', [input.id])
      : null;
    const ex = existingRow ? rowToCanonicalSpace(existingRow) : null;

    const id = ex ? ex.id : input.id?.trim() || generateUuidV7(nowMs);
    const templateId = input.templateId !== undefined ? input.templateId : (ex?.templateId ?? null);
    const payload = mergePayloadPassThrough(ex?.payload ?? {}, input.payload);
    const removedPayloadKeys = new Set<string>();
    if (options?.removePayloadKeys && options.removePayloadKeys.length > 0) {
      for (const rawKey of options.removePayloadKeys) {
        const safeKey = typeof rawKey === 'string' ? rawKey.trim() : '';
        if (!safeKey || safeKey === UNKNOWN_FIELDS_STORAGE_KEY) continue;
        if (safeKey in payload) {
          delete payload[safeKey];
          removedPayloadKeys.add(safeKey);
        }
      }
    }
    const unknownFields = mergeUnknownFieldsBag(ex?.unknownFields, input.unknownFields);
    const schemaVersion = input.schemaVersion ?? ex?.schemaVersion ?? 1;
    const deletedAt = input.deletedAt !== undefined ? input.deletedAt : (ex?.deletedAt ?? null);

    if (ex) {
      const beforeFlat = buildSpaceFlatState(ex);
      const afterFlat = buildSpaceFlatState({
        kind: input.kind, name: input.name, templateId, payload, deletedAt, unknownFields,
      });
      const diff = computeDifferentialPatch(beforeFlat, afterFlat);
      if (!diff.changed) return ex;

      const fieldHlc: Record<string, HlcTimestamp> = { ...ex.fieldHlc };
      for (const changedKey of diff.changedKeys) {
        if (changedKey !== 'kind') fieldHlc[changedKey] = ctx.hlc;
      }
      for (const remKey of removedPayloadKeys) {
        delete fieldHlc[`payload.${remKey}`];
        for (const hlcKey of Object.keys(fieldHlc)) {
          if (hlcKey.startsWith(`payload.${remKey}.`)) delete fieldHlc[hlcKey];
        }
      }

      const saved: CanonicalSpace = {
        id, kind: input.kind, name: input.name, templateId, payload, fieldHlc,
        schemaVersion, hlcUpdated: ctx.hlc, deletedAt,
        ...(unknownFields ? { unknownFields } : {}),
      };
      driver.exec(UPSERT_SPACE_SQL, spaceToUpsertParams(saved));
      const isNewTombstone = deletedAt !== null && ex.deletedAt === null;
      emitSpaceSyncOp(
        driver, id, isNewTombstone ? 'delete_tombstone' : 'upsert_fields',
        diff.patch as JsonObject, schemaVersion, ctx, nowMs
      );
      return saved;
    }

    const initialPayloadFlat = flattenSpacePayloadForHlc(payload);
    const fieldHlc: Record<string, HlcTimestamp> = { ...(input.fieldHlc ?? {}) };
    if (!fieldHlc.name) fieldHlc.name = ctx.hlc;
    if (templateId !== null && !fieldHlc.templateId) fieldHlc.templateId = ctx.hlc;
    if (deletedAt !== null && !fieldHlc.deletedAt) fieldHlc.deletedAt = ctx.hlc;
    for (const payloadKey of Object.keys(initialPayloadFlat)) {
      if (!fieldHlc[payloadKey]) fieldHlc[payloadKey] = ctx.hlc;
    }

    const saved: CanonicalSpace = {
      id, kind: input.kind, name: input.name, templateId, payload, fieldHlc,
      schemaVersion, hlcUpdated: ctx.hlc, deletedAt,
      ...(unknownFields ? { unknownFields } : {}),
    };
    driver.exec(UPSERT_SPACE_SQL, spaceToUpsertParams(saved));

    const initialPatch: JsonObject = {
      kind: input.kind, name: input.name, templateId, deletedAt,
      ...initialPayloadFlat,
      ...(unknownFields ? { unknownFields } : {}),
    };
    emitSpaceSyncOp(
      driver, id, deletedAt ? 'delete_tombstone' : 'upsert_fields',
      initialPatch, schemaVersion, ctx, nowMs
    );
    return saved;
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
  const row = driver.queryOne<SqlRow>(sql, [spaceId]);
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
  return driver.query<SqlRow>(sql, [kind]).map(rowToCanonicalSpace);
}

/** Pose un tombstone daté (`deleted_at = ctx.hlc`) sur un espace et journalise l'opération. */
export function deleteSpaceTombstone(
  driver: SqlStorageDriver,
  spaceId: UUIDv7 | 'app_global_preferences',
  ctx: SyncWriteContext
): boolean {
  return driver.transaction(() => {
    const existing = driver.queryOne<{ id: string }>(
      'SELECT id FROM spaces WHERE id = ? AND deleted_at IS NULL;',
      [spaceId]
    );
    if (!existing) return false;
    driver.exec('UPDATE spaces SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [
      ctx.hlc, ctx.hlc, spaceId,
    ]);
    emitSpaceSyncOp(driver, spaceId, 'delete_tombstone', { deletedAt: ctx.hlc }, 1, ctx, ctx.nowMs);
    return true;
  });
}

/**
 * Supprime un Carnet (« Zéro Trace ») en protégeant strictement les entités transversales
 * (`records.owner_carnet_id IS NULL`) et les liens transversaux (`links.scope_carnet_id IS NULL`).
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
export function getDeviceKv<T = JsonValue>(driver: SqlStorageDriver, key: string): T | undefined {
  const row = driver.queryOne<{ value_json: string }>('SELECT value_json FROM local_device_kv WHERE key = ?;', [key]);
  return row ? safeParseJson<T | undefined>(row.value_json, undefined) : undefined;
}

/** Persiste une préférence locale d'appareil dans `local_device_kv` (zéro entrée `sync_journal`). */
export function setDeviceKv<T = JsonValue>(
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
