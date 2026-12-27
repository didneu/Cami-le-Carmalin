/**
 * @file src/data-engine/deltaSyncStateAndRpc.ts
 * @description Gestion des curseurs locaux (`sync_cursors` en `local_device_kv`),
 *   acquittement `pushed_mask` dans `sync_journal` et routage des 6 commandes RPC
 *   `sync_*` pour `dataWorkerHandlers.ts`. Compatible `tsconfig.worker.json`.
 */

import type { HlcTimestamp, UUIDv7 } from '../contracts/core.ts';
import type { ZipCodecContract } from '../contracts/store.ts';
import type {
  DataWorkerSyncApplyRemoteOpsRequest,
  DataWorkerSyncApplyRemoteOpsResponse,
  DataWorkerSyncExportPackRequest,
  DataWorkerSyncExportPackResponse,
  DataWorkerSyncGetStateRequest,
  DataWorkerSyncGetStateResponse,
  DataWorkerSyncImportPackRequest,
  DataWorkerSyncImportPackResponse,
  DataWorkerSyncMarkOpsPushedRequest,
  DataWorkerSyncMarkOpsPushedResponse,
  DataWorkerSyncPullPendingOpsRequest,
  DataWorkerSyncPullPendingOpsResponse,
} from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { applyRemoteSyncOps } from './deltaSyncApplyHelpers.ts';
import {
  exportDeltaSnapshotPack,
  importDeltaSnapshotPack,
} from './deltaSyncSnapshotHelpers.ts';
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
import { readSyncOpsSince } from './syncJournalWriter.ts';

export type DeltaSyncWorkerRequest =
  | DataWorkerSyncPullPendingOpsRequest
  | DataWorkerSyncMarkOpsPushedRequest
  | DataWorkerSyncApplyRemoteOpsRequest
  | DataWorkerSyncExportPackRequest
  | DataWorkerSyncImportPackRequest
  | DataWorkerSyncGetStateRequest;

export type DeltaSyncWorkerSuccessResponse =
  | DataWorkerSyncPullPendingOpsResponse
  | DataWorkerSyncMarkOpsPushedResponse
  | DataWorkerSyncApplyRemoteOpsResponse
  | DataWorkerSyncExportPackResponse
  | DataWorkerSyncImportPackResponse
  | DataWorkerSyncGetStateResponse;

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

/** Exécute une commande RPC `sync_*` déléguée depuis `dataWorkerHandlers.ts`. */
export async function dispatchDeltaSyncWorkerRequest(
  request: DeltaSyncWorkerRequest,
  deps: {
    readonly requireDriver: () => SqlStorageDriver;
    readonly requireZipCodec: () => ZipCodecContract;
    readonly now: () => number;
    readonly appVersion: string;
  }
): Promise<DeltaSyncWorkerSuccessResponse> {
  const driver = deps.requireDriver();
  switch (request.kind) {
    case 'sync_pull_pending_ops': {
      const limit = Math.max(1, Math.min(500, Math.trunc(request.limit ?? 500)));
      const fetched = readSyncOpsSince(driver, request.sinceHlc ?? null, {
        onlyUnpushed: true,
        limit: limit + 1,
      });
      const hasMore = fetched.length > limit;
      return {
        requestId: request.requestId,
        kind: 'sync_pull_pending_ops',
        ok: true,
        ops: hasMore ? fetched.slice(0, limit) : fetched,
        hasMore,
        deviceId: resolveSyncDeviceId(driver, undefined, deps.now()),
      };
    }
    case 'sync_mark_ops_pushed': {
      const markedCount = markSyncOpsPushed(driver, request.opIds, request.pushedMaskBit);
      return { requestId: request.requestId, kind: 'sync_mark_ops_pushed', ok: true, markedCount };
    }
    case 'sync_apply_remote_ops': {
      const result = applyRemoteSyncOps(driver, request.ops, {
        vaultLocked: request.vaultLocked,
        conflictSeparator: request.conflictSeparator,
        longTextMinLength: request.longTextMinLength,
        now: deps.now,
      });
      return { requestId: request.requestId, kind: 'sync_apply_remote_ops', ok: true, result };
    }
    case 'sync_export_pack': {
      const pack = await exportDeltaSnapshotPack(driver, deps.requireZipCodec(), {
        appVersion: request.appVersion ?? deps.appVersion,
        deviceId: resolveSyncDeviceId(driver, undefined, deps.now()),
        nowMs: request.nowMs ?? deps.now(),
        tombstoneRetentionDays: request.tombstoneRetentionDays,
      });
      return {
        requestId: request.requestId,
        kind: 'sync_export_pack',
        ok: true,
        packBytes: pack.packBytes,
        sha256: pack.sha256,
        snapshotHlc: pack.snapshotHlc,
        tombstoneHorizonHlc: pack.tombstoneHorizonHlc,
        recordCount: pack.counts.records,
        spaceCount: pack.counts.spaces,
        linkCount: pack.counts.links,
        mediaBlobCount: pack.counts.media_blobs,
      };
    }
    case 'sync_import_pack': {
      const res = await importDeltaSnapshotPack(driver, request.packBytes, deps.requireZipCodec(), {
        expectedSha256: request.expectedSha256,
        replayUnpushedLocalOps: request.replayUnpushedLocalOps,
        replayLocalOps: (unpushed) =>
          applyRemoteSyncOps(driver, unpushed, {
            allowCreateFromPartialPatch: false,
            now: deps.now,
          }).appliedCount,
      });
      return {
        requestId: request.requestId,
        kind: 'sync_import_pack',
        ok: true,
        snapshotHlc: res.snapshotHlc,
        tombstoneHorizonHlc: res.tombstoneHorizonHlc,
        replayedLocalOpsCount: res.replayedLocalOpsCount,
        rebuiltFtsCount: res.rebuiltFtsCount,
      };
    }
    case 'sync_get_state': {
      const syncState = getDeltaSyncLocalState(driver, request.transportId, deps.now());
      return { requestId: request.requestId, kind: 'sync_get_state', ok: true, ...syncState };
    }
  }
}
