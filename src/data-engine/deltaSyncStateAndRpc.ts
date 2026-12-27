/**
 * @file src/data-engine/deltaSyncStateAndRpc.ts
 * @description Gestion des curseurs locaux (`sync_cursors` en `local_device_kv`)
 *   et acquittement `pushed_mask` dans `sync_journal`. Compatible `tsconfig.worker.json`.
 */

import type { HlcTimestamp, UUIDv7 } from '../contracts/core.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import {
  MAX_SYNC_APPLY_OPS,
  SYNC_CURSORS_KV_KEY,
  type DeltaSyncCursorsMap,
  type DeltaSyncTransportCursor,
} from './deltaSyncTypes.ts';
import { isPlainJsonObject } from './hlcFieldMerger.ts';
import { asNumOrNull, asStrOrNull } from './recordMappers.ts';
import { getDeviceKv, setDeviceKv } from './spacesRepository.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';

/** Résout ou génère le `sync_device_id` (`UUIDv7`) dans `local_device_kv.device_id`. */
export function resolveSyncDeviceId(
  driver: SqlStorageDriver,
  explicitDeviceId?: UUIDv7,
  nowMs: number = Date.now()
): UUIDv7 {
  const explicit = explicitDeviceId?.trim();
  if (explicit) return explicit;
  const stored = getDeviceKv<string>(driver, 'device_id');
  if (typeof stored === 'string' && stored.trim().length > 0) return stored.trim();
  const fresh = generateUuidV7(Math.trunc(nowMs));
  setDeviceKv(driver, 'device_id', fresh, nowMs);
  return fresh;
}

/** Lit le curseur `DeltaSync` d'un transport depuis `local_device_kv.sync_cursors`. */
export function readDeltaSyncCursor(
  driver: SqlStorageDriver,
  transportId: string
): DeltaSyncTransportCursor {
  const raw = getDeviceKv<DeltaSyncCursorsMap>(driver, SYNC_CURSORS_KV_KEY);
  const entry = isPlainJsonObject(raw) ? raw[transportId] : undefined;
  if (!isPlainJsonObject(entry)) {
    return {
      lastSyncHlc: null,
      perDeviceHlc: {},
      lastSnapshotHlc: null,
      lastSyncedAtMs: null,
      lastCompactedAtMs: null,
    };
  }
  const perDevice: Record<string, HlcTimestamp> = {};
  if (isPlainJsonObject(entry.perDeviceHlc)) {
    for (const [devId, hlc] of Object.entries(entry.perDeviceHlc)) {
      if (typeof hlc === 'string' && hlc.length > 0) perDevice[devId] = hlc;
    }
  }
  return {
    lastSyncHlc: asStrOrNull(entry.lastSyncHlc),
    perDeviceHlc: perDevice,
    lastSnapshotHlc: asStrOrNull(entry.lastSnapshotHlc),
    lastSyncedAtMs: asNumOrNull(entry.lastSyncedAtMs),
    lastCompactedAtMs: asNumOrNull(entry.lastCompactedAtMs),
  };
}

/** Persiste le curseur `DeltaSync` d'un transport dans `local_device_kv.sync_cursors`. */
export function writeDeltaSyncCursor(
  driver: SqlStorageDriver,
  transportId: string,
  cursor: DeltaSyncTransportCursor,
  nowMs: number = Date.now()
): void {
  const existing = getDeviceKv<DeltaSyncCursorsMap>(driver, SYNC_CURSORS_KV_KEY);
  const next: Record<string, DeltaSyncTransportCursor> = isPlainJsonObject(existing)
    ? ({ ...existing } as Record<string, DeltaSyncTransportCursor>)
    : {};
  next[transportId] = cursor;
  setDeviceKv(driver, SYNC_CURSORS_KV_KEY, next, nowMs);
}

/** Acquitte atomiquement des opérations `sync_journal` (`pushed_mask |= bit`). */
export function markSyncOpsPushed(
  driver: SqlStorageDriver,
  opIds: readonly UUIDv7[],
  pushedMaskBit: number = 1
): number {
  if (opIds.length === 0) return 0;
  const safeBit = Math.max(1, Math.trunc(pushedMaskBit));
  let marked = 0;
  driver.transaction(() => {
    const cap = Math.min(opIds.length, MAX_SYNC_APPLY_OPS);
    for (let i = 0; i < cap; i += 1) {
      const opId = typeof opIds[i] === 'string' ? opIds[i].trim() : '';
      if (!opId) continue;
      const row = driver.queryOne<{ pushed_mask: number }>(
        'SELECT pushed_mask FROM sync_journal WHERE op_id = ?;',
        [opId]
      );
      if (!row) continue;
      const nextMask = Number(row.pushed_mask ?? 0) | safeBit;
      if (nextMask !== Number(row.pushed_mask ?? 0)) {
        driver.exec('UPDATE sync_journal SET pushed_mask = ? WHERE op_id = ?;', [nextMask, opId]);
        marked += 1;
      }
    }
  });
  return marked;
}

/** Lit l'état local agrégé `DeltaSync` depuis SQLite et `local_device_kv`. */
export function getDeltaSyncLocalState(
  driver: SqlStorageDriver,
  transportId: string = 'default',
  nowMs: number = Date.now()
): {
  readonly deviceId: UUIDv7;
  readonly pendingOpsCount: number;
  readonly latestLocalHlc: HlcTimestamp | null;
  readonly lastSyncHlc: HlcTimestamp | null;
  readonly lastCompactedAtMs: number | null;
  readonly cursors: Record<string, HlcTimestamp>;
} {
  const deviceId = resolveSyncDeviceId(driver, undefined, nowMs);
  const pendingRow = driver.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM sync_journal WHERE pushed_mask = 0;'
  );
  const latestRow = driver.queryOne<{ max_hlc: string | null }>(
    'SELECT MAX(hlc) AS max_hlc FROM sync_journal;'
  );
  const cursor = readDeltaSyncCursor(driver, transportId);
  return {
    deviceId,
    pendingOpsCount: Number(pendingRow?.cnt ?? 0),
    latestLocalHlc: latestRow?.max_hlc ?? null,
    lastSyncHlc: cursor.lastSyncHlc,
    lastCompactedAtMs: cursor.lastCompactedAtMs,
    cursors: { ...cursor.perDeviceHlc },
  };
}
