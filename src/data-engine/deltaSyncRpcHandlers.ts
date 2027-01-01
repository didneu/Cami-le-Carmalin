/**
 * @file src/data-engine/deltaSyncRpcHandlers.ts
 * @description Gestionnaires RPC `DeltaSync` dédiés à `DataWorker` (lot `4.1d.5`) :
 *   - `sync_pull_pending_ops`, `sync_mark_ops_pushed`, `sync_apply_remote_ops`,
 *     `sync_export_pack`, `sync_import_pack`, `sync_get_state` ;
 *   - Invalidation systématique de `state.cachedDeviceId` et `state.hlcClock` après
 *     `sync_import_pack` (`A2`, cohérence identité/horloge HLC post-réconciliation) ;
 *   - Avancement causal de `state.hlcClock` après `sync_apply_remote_ops`.
 *   Compatible `tsconfig.worker.json` (zéro DOM, zéro cycle).
 */

import type { ZipCodecContract } from '../contracts/store.ts';
import type {
  DataWorkerSyncApplyRemoteOpsRequest,
  DataWorkerSyncApplyRemoteOpsResponse,
  DataWorkerSyncCompactJournalRequest,
  DataWorkerSyncCompactJournalResponse,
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
import { parseHlc, type HlcClock } from '../compute/hlc.ts';
import { applyRemoteSyncOps } from './deltaSyncApplyHelpers.ts';
import {
  exportDeltaSnapshotPack,
  importDeltaSnapshotPack,
} from './deltaSyncSnapshotHelpers.ts';
import {
  getDeltaSyncLocalState,
  markSyncOpsPushed,
  readDeltaSyncCursor,
  resolveSyncDeviceId,
  writeDeltaSyncCursor,
} from './deltaSyncStateAndRpc.ts';
import { MAX_SYNC_PUSH_BATCH_SIZE } from './deltaSyncTypes.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';
import { compactSyncJournal, readSyncOpsSince } from './syncJournalWriter.ts';

export type DeltaSyncRpcRequest =
  | DataWorkerSyncPullPendingOpsRequest
  | DataWorkerSyncMarkOpsPushedRequest
  | DataWorkerSyncApplyRemoteOpsRequest
  | DataWorkerSyncExportPackRequest
  | DataWorkerSyncImportPackRequest
  | DataWorkerSyncGetStateRequest
  | DataWorkerSyncCompactJournalRequest;

export type DeltaSyncRpcSuccessResponse =
  | DataWorkerSyncPullPendingOpsResponse
  | DataWorkerSyncMarkOpsPushedResponse
  | DataWorkerSyncApplyRemoteOpsResponse
  | DataWorkerSyncExportPackResponse
  | DataWorkerSyncImportPackResponse
  | DataWorkerSyncGetStateResponse
  | DataWorkerSyncCompactJournalResponse;

export interface DeltaSyncWorkerRuntimeState {
  runtimeAppVersion: string;
  hlcClock: HlcClock | null;
  cachedDeviceId: string | null;
  lastQuickCheck: { status: 'ok' | 'corrupted' | 'unknown'; details?: string };
}

export interface DeltaSyncWorkerRuntimeDeps {
  requireDriver(): SqlStorageDriver;
  requireZipCodec(): ZipCodecContract;
  now(): number;
}

export function handleSyncPullPendingOps(
  request: DataWorkerSyncPullPendingOpsRequest,
  deps: DeltaSyncWorkerRuntimeDeps
): DataWorkerSyncPullPendingOpsResponse {
  const driver = deps.requireDriver();
  const limit = Math.max(
    1,
    Math.min(MAX_SYNC_PUSH_BATCH_SIZE, Math.trunc(request.limit ?? MAX_SYNC_PUSH_BATCH_SIZE))
  );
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

export function handleSyncMarkOpsPushed(
  request: DataWorkerSyncMarkOpsPushedRequest,
  deps: DeltaSyncWorkerRuntimeDeps
): DataWorkerSyncMarkOpsPushedResponse {
  const driver = deps.requireDriver();
  const markedCount = markSyncOpsPushed(driver, request.opIds, request.pushedMaskBit);
  return {
    requestId: request.requestId,
    kind: 'sync_mark_ops_pushed',
    ok: true,
    markedCount,
  };
}

export function handleSyncApplyRemoteOps(
  request: DataWorkerSyncApplyRemoteOpsRequest,
  state: DeltaSyncWorkerRuntimeState,
  deps: DeltaSyncWorkerRuntimeDeps
): DataWorkerSyncApplyRemoteOpsResponse {
  const driver = deps.requireDriver();
  const result = applyRemoteSyncOps(driver, request.ops, {
    vaultLocked: request.vaultLocked,
    conflictSeparator: request.conflictSeparator,
    longTextMinLength: request.longTextMinLength,
    now: deps.now,
  });
  if (result.latestHlc && state.hlcClock && parseHlc(result.latestHlc)) {
    state.hlcClock.receive(result.latestHlc);
  }
  return {
    requestId: request.requestId,
    kind: 'sync_apply_remote_ops',
    ok: true,
    result,
  };
}

export async function handleSyncExportPack(
  request: DataWorkerSyncExportPackRequest,
  state: DeltaSyncWorkerRuntimeState,
  deps: DeltaSyncWorkerRuntimeDeps
): Promise<DataWorkerSyncExportPackResponse> {
  const driver = deps.requireDriver();
  const pack = await exportDeltaSnapshotPack(driver, deps.requireZipCodec(), {
    appVersion: request.appVersion ?? state.runtimeAppVersion,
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

export async function handleSyncImportPack(
  request: DataWorkerSyncImportPackRequest,
  state: DeltaSyncWorkerRuntimeState,
  deps: DeltaSyncWorkerRuntimeDeps
): Promise<DataWorkerSyncImportPackResponse> {
  const driver = deps.requireDriver();
  const res = await importDeltaSnapshotPack(driver, request.packBytes, deps.requireZipCodec(), {
    expectedSha256: request.expectedSha256,
    replayUnpushedLocalOps: request.replayUnpushedLocalOps,
    replayLocalOps: (unpushed) =>
      applyRemoteSyncOps(driver, unpushed, {
        vaultLocked: request.vaultLocked,
        allowCreateFromPartialPatch: false,
        now: deps.now,
      }).appliedCount,
  });

  // Invariant A2 : purge systématique des caches RAM identité/horloge HLC après import `.pack`
  state.cachedDeviceId = null;
  state.hlcClock = null;
  const check = driver.quickCheck();
  state.lastQuickCheck = check === 'ok' ? { status: 'ok' } : { status: 'corrupted', details: check };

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

export function handleSyncGetState(
  request: DataWorkerSyncGetStateRequest,
  deps: DeltaSyncWorkerRuntimeDeps
): DataWorkerSyncGetStateResponse {
  const driver = deps.requireDriver();
  const syncState = getDeltaSyncLocalState(driver, request.transportId, deps.now());
  return {
    requestId: request.requestId,
    kind: 'sync_get_state',
    ok: true,
    ...syncState,
  };
}

export function handleSyncCompactJournal(
  request: DataWorkerSyncCompactJournalRequest,
  deps: DeltaSyncWorkerRuntimeDeps
): DataWorkerSyncCompactJournalResponse {
  const driver = deps.requireDriver();
  const compactedAtMs = Math.trunc(deps.now());
  const { deletedCount: compactedCount } = compactSyncJournal(driver, { beforeHlc: request.beforeHlc });
  const prevCursor = readDeltaSyncCursor(driver, 'default');
  writeDeltaSyncCursor(
    driver,
    'default',
    { ...prevCursor, lastCompactedAtMs: compactedAtMs },
    compactedAtMs
  );
  return {
    requestId: request.requestId,
    kind: 'sync_compact_journal',
    ok: true,
    compactedCount,
    compactedAtMs,
  };
}

/** Route les 7 commandes RPC `DeltaSync` depuis `dataWorkerHandlers.ts`. */
export async function dispatchDeltaSyncRpcRequest(
  request: DeltaSyncRpcRequest,
  state: DeltaSyncWorkerRuntimeState,
  deps: DeltaSyncWorkerRuntimeDeps
): Promise<DeltaSyncRpcSuccessResponse> {
  switch (request.kind) {
    case 'sync_pull_pending_ops':
      return handleSyncPullPendingOps(request, deps);
    case 'sync_mark_ops_pushed':
      return handleSyncMarkOpsPushed(request, deps);
    case 'sync_apply_remote_ops':
      return handleSyncApplyRemoteOps(request, state, deps);
    case 'sync_export_pack':
      return await handleSyncExportPack(request, state, deps);
    case 'sync_import_pack':
      return await handleSyncImportPack(request, state, deps);
    case 'sync_get_state':
      return handleSyncGetState(request, deps);
    case 'sync_compact_journal':
      return handleSyncCompactJournal(request, deps);
  }
}
