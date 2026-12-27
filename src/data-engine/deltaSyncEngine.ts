/**
 * @file src/data-engine/deltaSyncEngine.ts
 * @description Orchestrateur cœur du protocole `DeltaSync` (`ARCHITECTURE_TECHNIQUE §12.3`, lot `4.1d.1`) :
 *   - ré-exporte `applyRemoteSyncOps` (`./deltaSyncApplyHelpers.ts`) et l'état/RPC (`./deltaSyncStateAndRpc.ts`) ;
 *   - `runDeltaSyncCycle` : pull distant ➔ contrôle garde `tombstone_horizon_hlc` (`.pack`) ➔
 *     application atomique ➔ push `deltas/dev_<sync_device_id>.jsonl` (`If-Match`) ➔
 *     `pushed_mask = 1` ➔ compaction `.pack` (`>= 500` ops / `512 Ko`) ➔ `sync_cursors`.
 *   100 % compatible `tsconfig.worker.json` (zéro `window`/`document`, boucles bornées `B1`).
 */

import type { HlcTimestamp, UUIDv7 } from '../contracts/core.ts';
import type {
  SyncJournalEntry,
  ZipCodecContract,
} from '../contracts/store.ts';
import { compareHlc } from '../compute/hlc.ts';
import { bytesToUtf8, utf8ToBytes } from '../compute/zipEngine.ts';
import { applyRemoteSyncOps } from './deltaSyncApplyHelpers.ts';
import {
  exportDeltaSnapshotPack,
  importDeltaSnapshotPack,
  needsFullPackReconciliation,
} from './deltaSyncSnapshotHelpers.ts';
import {
  getDeltaSyncLocalState,
  markSyncOpsPushed,
  readDeltaSyncCursor,
  resolveSyncDeviceId,
  writeDeltaSyncCursor,
} from './deltaSyncStateAndRpc.ts';
import {
  COMPACTION_MIN_BYTES,
  COMPACTION_MIN_OPS,
  DEFAULT_MIN_COMPATIBLE_APP_VERSION,
  DELTA_SYNC_ACTIVE_PACK_PATH,
  DELTA_SYNC_DELTAS_DIR,
  DELTA_SYNC_FORMAT_VERSION,
  DELTA_SYNC_MANIFEST_PATH,
  MAX_SYNC_DELTA_FILES,
  MAX_SYNC_ETAG_RETRIES,
  MAX_SYNC_PENDING_BATCHES,
  MAX_SYNC_PUSH_BATCH_SIZE,
  MAX_SYNC_REMOTE_OPS_PER_FILE,
  SyncTransportError,
  buildDeviceDeltaPath,
  checkSyncAbort,
  isAllowedSyncEntityTable,
  isAllowedSyncOpKind,
  parseDeviceIdFromDeltaPath,
  type DeltaSyncEngineStore,
  type DeltaSyncManifest,
  type RunDeltaSyncCycleOptions,
  type RunDeltaSyncCycleResult,
  type SyncTransportAdapter,
} from './deltaSyncTypes.ts';
import { isPlainJsonObject } from './hlcFieldMerger.ts';
import { DEFAULT_FALLBACK_APP_VERSION, asNumOrNull, asStrOrNull } from './recordMappers.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';
import { compactSyncJournal, readSyncOpsSince } from './syncJournalWriter.ts';

export {
  applyRemoteSyncOps,
  getDeltaSyncLocalState,
  markSyncOpsPushed,
  readDeltaSyncCursor,
  resolveSyncDeviceId,
  writeDeltaSyncCursor,
};

type SyncProgressEmit = (percent: number, labelKey: string, done?: boolean, cancelled?: boolean) => void;

function maxHlc(a: HlcTimestamp | null, b: HlcTimestamp | null | undefined): HlcTimestamp | null {
  if (!b) return a;
  if (!a) return b;
  return compareHlc(b, a) > 0 ? b : a;
}

function parseDeltaSyncManifest(bytes: Uint8Array | null, fallbackAppVersion: string): DeltaSyncManifest {
  const empty: DeltaSyncManifest = {
    format_version: DELTA_SYNC_FORMAT_VERSION,
    snapshot_hlc: null,
    tombstone_horizon_hlc: null,
    active_pack: null,
    archive_packs: [],
    last_compacted_at: null,
    min_compatible_app_version: fallbackAppVersion,
  };
  if (!bytes || bytes.byteLength === 0) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(bytesToUtf8(bytes));
  } catch {
    return empty;
  }
  if (!isPlainJsonObject(parsed) || parsed.format_version !== DELTA_SYNC_FORMAT_VERSION) {
    return empty;
  }
  const activePackRaw = isPlainJsonObject(parsed.active_pack) ? parsed.active_pack : null;
  const activePack =
    activePackRaw && typeof activePackRaw.path === 'string' && typeof activePackRaw.sha256 === 'string'
      ? {
          path: activePackRaw.path,
          sha256: activePackRaw.sha256,
          byte_size: asNumOrNull(activePackRaw.byte_size) ?? 0,
          created_at_ms: asNumOrNull(activePackRaw.created_at_ms) ?? 0,
          ...(typeof activePackRaw.snapshot_hlc === 'string'
            ? { snapshot_hlc: activePackRaw.snapshot_hlc }
            : {}),
        }
      : null;

  return {
    format_version: DELTA_SYNC_FORMAT_VERSION,
    snapshot_hlc: asStrOrNull(parsed.snapshot_hlc),
    tombstone_horizon_hlc: asStrOrNull(parsed.tombstone_horizon_hlc),
    active_pack: activePack,
    archive_packs: Array.isArray(parsed.archive_packs)
      ? (parsed.archive_packs as unknown as DeltaSyncManifest['archive_packs'])
      : [],
    last_compacted_at: asNumOrNull(parsed.last_compacted_at),
    min_compatible_app_version:
      asStrOrNull(parsed.min_compatible_app_version) ?? DEFAULT_MIN_COMPATIBLE_APP_VERSION,
  };
}

/** Parse un flux JSONL distant avec validation stricte `entityTable`/`opKind` (`P0.1`). */
export function parseDeltaJsonlOps(bytes: Uint8Array): SyncJournalEntry[] {
  const raw = bytesToUtf8(bytes);
  if (!raw.trim()) return [];
  const lines = raw.split(/\r?\n/);
  const limit = Math.min(lines.length, MAX_SYNC_REMOTE_OPS_PER_FILE);
  const ops: SyncJournalEntry[] = [];
  for (let i = 0; i < limit; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    let obj: unknown;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isPlainJsonObject(obj)) continue;
    const opId = asStrOrNull(obj.opId);
    const hlc = asStrOrNull(obj.hlc);
    const deviceId = asStrOrNull(obj.deviceId);
    const rawTable = asStrOrNull(obj.entityTable);
    const entityId = asStrOrNull(obj.entityId);
    const rawOpKind = asStrOrNull(obj.opKind);
    if (
      !opId ||
      !hlc ||
      !deviceId ||
      !entityId ||
      !isAllowedSyncEntityTable(rawTable) ||
      !isAllowedSyncOpKind(rawOpKind)
    ) {
      continue;
    }
    ops.push({
      opId,
      hlc,
      deviceId,
      actorUserId: asStrOrNull(obj.actorUserId),
      entityTable: rawTable,
      entityId,
      opKind: rawOpKind,
      patch: isPlainJsonObject(obj.patch) ? obj.patch : {},
      schemaVersion: asNumOrNull(obj.schemaVersion) ?? 1,
      pushedMask: asNumOrNull(obj.pushedMask) ?? 1,
    });
  }
  return ops;
}

function isEtagRetryableError(err: unknown): boolean {
  return err instanceof SyncTransportError && (err.code === 'PRECONDITION_FAILED' || err.code === 'CONFLICT');
}

async function appendLocalOpsToRemoteDelta(
  transport: SyncTransportAdapter,
  ownDeltaPath: string,
  newOps: readonly SyncJournalEntry[],
  signal?: AbortSignal
): Promise<{ readonly totalBytes: number; readonly totalOps: number }> {
  for (let attempt = 0; attempt < MAX_SYNC_ETAG_RETRIES; attempt += 1) {
    checkSyncAbort(signal, 'Envoi des deltas locaux annulé.');
    const existingRead = await transport.readFile(ownDeltaPath, signal);
    const existingOps = existingRead ? parseDeltaJsonlOps(existingRead.bytes) : [];
    const seenIds = new Set(existingOps.map((op) => op.opId));
    const lines: string[] = existingOps.map((op) => JSON.stringify(op));
    for (const op of newOps) {
      if (seenIds.has(op.opId)) continue;
      seenIds.add(op.opId);
      lines.push(JSON.stringify({ ...op, pushedMask: 1 }));
    }
    const payloadBytes = utf8ToBytes(lines.length > 0 ? `${lines.join('\n')}\n` : '');
    try {
      await transport.writeFile(ownDeltaPath, payloadBytes, {
        ifMatchEtag: existingRead?.etag ?? null,
        signal,
        contentType: 'application/x-ndjson',
      });
      return { totalBytes: payloadBytes.byteLength, totalOps: lines.length };
    } catch (err) {
      if (!isEtagRetryableError(err) || attempt === MAX_SYNC_ETAG_RETRIES - 1) throw err;
    }
  }
  return { totalBytes: 0, totalOps: 0 };
}

async function writeManifestWithRetry(
  transport: SyncTransportAdapter,
  buildManifest: (current: DeltaSyncManifest | null) => DeltaSyncManifest,
  initialEtag: string | null,
  fallbackAppVersion: string,
  signal?: AbortSignal
): Promise<DeltaSyncManifest> {
  let etag = initialEtag;
  let current: DeltaSyncManifest | null = null;
  for (let attempt = 0; attempt < MAX_SYNC_ETAG_RETRIES; attempt += 1) {
    checkSyncAbort(signal, 'Mise à jour manifest.json annulée.');
    const nextManifest = buildManifest(current);
    const bytes = utf8ToBytes(JSON.stringify(nextManifest, null, 2));
    try {
      await transport.writeFile(DELTA_SYNC_MANIFEST_PATH, bytes, {
        ifMatchEtag: etag,
        signal,
        contentType: 'application/json',
      });
      return nextManifest;
    } catch (err) {
      if (!isEtagRetryableError(err) || attempt === MAX_SYNC_ETAG_RETRIES - 1) throw err;
      const freshRead = await transport.readFile(DELTA_SYNC_MANIFEST_PATH, signal);
      etag = freshRead?.etag ?? null;
      current = freshRead ? parseDeltaSyncManifest(freshRead.bytes, fallbackAppVersion) : null;
    }
  }
  return buildManifest(current);
}

/** Exécute un cycle complet `DeltaSync` borné (`B1`) sur un `DeltaSyncEngineStore` (SQL ou RPC). */
export async function runDeltaSyncCycleWithStore(
  store: DeltaSyncEngineStore,
  transport: SyncTransportAdapter,
  options: RunDeltaSyncCycleOptions = {}
): Promise<RunDeltaSyncCycleResult> {
  const nowFn = options.now ?? Date.now;
  const nowMs = Math.trunc(nowFn());
  const appVersion = options.appVersion?.trim() || DEFAULT_FALLBACK_APP_VERSION;
  const opId = options.operationId ?? `delta_sync_${transport.transportId}`;
  const emit: SyncProgressEmit = (percent, labelKey, done = false, cancelled = false) => {
    options.onProgress?.({
      operationId: opId,
      source: 'data_worker',
      presentation: 'thin_bar',
      phaseMode: 'determinate',
      labelKey,
      percent,
      cancellable: Boolean(options.signal),
      done,
      ...(cancelled ? { cancelled: true } : {}),
    });
  };
  const checkAbort = (msg: string): void => {
    if (!options.signal?.aborted) return;
    emit(100, 'progress.delta_sync_cancelled', true, true);
    checkSyncAbort(options.signal, msg);
  };

  emit(0, 'progress.delta_sync_start');
  checkAbort('Cycle DeltaSync annulé au démarrage.');

  const deviceId = await store.resolveDeviceId(options.deviceId, nowMs);
  const cursor = await store.readCursor(transport.transportId);
  const nextPerDeviceHlc: Record<string, HlcTimestamp> = { ...cursor.perDeviceHlc };

  const manifestRead = await transport.readFile(DELTA_SYNC_MANIFEST_PATH, options.signal);
  let manifest = parseDeltaSyncManifest(manifestRead?.bytes ?? null, appVersion);
  const manifestEtag = manifestRead?.etag ?? null;

  let effectiveCursorHlc = cursor.lastSyncHlc;
  let lastSnapshotHlc = cursor.lastSnapshotHlc;
  let lastCompactedAtMs = cursor.lastCompactedAtMs;
  let fullReconciledFromPack = false;
  let replayedLocalOpsCount = 0;

  if (
    needsFullPackReconciliation(
      cursor.lastSyncHlc,
      cursor.lastSnapshotHlc,
      manifest.snapshot_hlc,
      manifest.tombstone_horizon_hlc,
      manifest.active_pack !== null
    ) &&
    manifest.active_pack
  ) {
    emit(20, 'progress.delta_sync_import_pack');
    checkAbort('Réconciliation .pack annulée.');
    const packRead = await transport.readFile(manifest.active_pack.path, options.signal);
    if (!packRead) {
      throw new SyncTransportError(
        'NOT_FOUND',
        `Snapshot actif introuvable sur le support distant : ${manifest.active_pack.path}.`
      );
    }
    const importRes = await store.importSnapshotPack({
      packBytes: packRead.bytes,
      expectedSha256: manifest.active_pack.sha256,
      replayUnpushedLocalOps: true,
      vaultLocked: options.vaultLocked,
      conflictSeparator: options.conflictSeparator,
      longTextMinLength: options.longTextMinLength,
      signal: options.signal,
    });
    fullReconciledFromPack = true;
    replayedLocalOpsCount = importRes.replayedLocalOpsCount;
    effectiveCursorHlc = manifest.snapshot_hlc ?? importRes.snapshotHlc;
    lastSnapshotHlc = effectiveCursorHlc;
    for (const devKey of Object.keys(nextPerDeviceHlc)) {
      if (effectiveCursorHlc && compareHlc(nextPerDeviceHlc[devKey], effectiveCursorHlc) < 0) {
        nextPerDeviceHlc[devKey] = effectiveCursorHlc;
      }
    }
  }

  emit(40, 'progress.delta_sync_pull');
  checkAbort('Pull des deltas distants annulé.');
  const listedFiles = await transport.listFiles(`${DELTA_SYNC_DELTAS_DIR}/`, options.signal);
  const boundedFiles = listedFiles.slice(0, MAX_SYNC_DELTA_FILES);

  const remoteOpsToApply: SyncJournalEntry[] = [];
  const touchedEntityIds = new Set<UUIDv7>();
  const deltaFileMaxHlc = new Map<string, HlcTimestamp | null>();
  let totalRemoteDeltaOps = 0;
  let totalRemoteDeltaBytes = 0;
  let ownExistingDeltaOps = 0;
  let ownExistingDeltaBytes = 0;

  for (let i = 0; i < boundedFiles.length; i += 1) {
    checkAbort('Pull des deltas distants annulé.');
    const info = boundedFiles[i];
    const remoteDevId = parseDeviceIdFromDeltaPath(info.path);
    if (!remoteDevId) continue;

    const read = await transport.readFile(info.path, options.signal);
    if (!read) continue;
    const fileOps = parseDeltaJsonlOps(read.bytes);
    totalRemoteDeltaBytes += read.bytes.byteLength;
    totalRemoteDeltaOps += fileOps.length;

    let fileMax: HlcTimestamp | null = null;
    for (const op of fileOps) fileMax = maxHlc(fileMax, op.hlc);
    deltaFileMaxHlc.set(info.path, fileMax);

    if (remoteDevId === deviceId) {
      ownExistingDeltaOps = fileOps.length;
      ownExistingDeltaBytes = read.bytes.byteLength;
      continue;
    }

    const devFloor = maxHlc(nextPerDeviceHlc[remoteDevId] ?? null, effectiveCursorHlc);
    for (const op of fileOps) {
      if (!devFloor || compareHlc(op.hlc, devFloor) > 0) {
        remoteOpsToApply.push(op);
        touchedEntityIds.add(op.entityId);
      }
    }
    if (fileMax) {
      nextPerDeviceHlc[remoteDevId] = maxHlc(nextPerDeviceHlc[remoteDevId] ?? null, fileMax) ?? fileMax;
    }
  }

  emit(60, 'progress.delta_sync_apply');
  checkAbort('Application des deltas distants annulée.');
  const applyRes = await store.applyRemoteOps(remoteOpsToApply, {
    vaultLocked: options.vaultLocked,
    conflictSeparator: options.conflictSeparator,
    longTextMinLength: options.longTextMinLength,
    now: nowFn,
    signal: options.signal,
  });

  emit(75, 'progress.delta_sync_push');
  checkAbort('Push des opérations locales annulé.');
  const ownDeltaPath = buildDeviceDeltaPath(deviceId);
  let pushedOpsCount = 0;
  let latestPushedHlc: HlcTimestamp | null = null;
  let latestOwnDeltaOps = ownExistingDeltaOps;
  let latestOwnDeltaBytes = ownExistingDeltaBytes;

  for (let batchIdx = 0; batchIdx < MAX_SYNC_PENDING_BATCHES; batchIdx += 1) {
    checkAbort('Push des opérations locales annulé.');
    const pendingBatch = await store.pullPendingOps(MAX_SYNC_PUSH_BATCH_SIZE);
    if (pendingBatch.length === 0) break;

    const pushStats = await appendLocalOpsToRemoteDelta(
      transport,
      ownDeltaPath,
      pendingBatch,
      options.signal
    );
    await store.markOpsPushed(pendingBatch.map((op) => op.opId), 1);

    pushedOpsCount += pendingBatch.length;
    for (const op of pendingBatch) latestPushedHlc = maxHlc(latestPushedHlc, op.hlc);
    latestOwnDeltaOps = pushStats.totalOps;
    latestOwnDeltaBytes = pushStats.totalBytes;

    if (pendingBatch.length < MAX_SYNC_PUSH_BATCH_SIZE) break;
  }

  const combinedDeltaOps = totalRemoteDeltaOps - ownExistingDeltaOps + latestOwnDeltaOps;
  const combinedDeltaBytes = totalRemoteDeltaBytes - ownExistingDeltaBytes + latestOwnDeltaBytes;

  emit(90, 'progress.delta_sync_compact');
  checkAbort('Compaction DeltaSync annulée.');
  const minOps = options.compactionMinOps ?? COMPACTION_MIN_OPS;
  const minBytes = options.compactionMinBytes ?? COMPACTION_MIN_BYTES;
  const shouldCompact =
    options.allowCompaction !== false &&
    (combinedDeltaOps >= minOps || combinedDeltaBytes >= minBytes);

  let compacted = false;
  if (shouldCompact) {
    const packRes = await store.exportSnapshotPack({
      appVersion,
      deviceId,
      nowMs: Math.trunc(nowFn()),
      tombstoneRetentionDays: options.tombstoneRetentionDays,
      signal: options.signal,
    });
    await transport.writeFile(DELTA_SYNC_ACTIVE_PACK_PATH, packRes.packBytes, {
      signal: options.signal,
      contentType: 'application/octet-stream',
    });
    const compactedAt = Math.trunc(nowFn());
    manifest = await writeManifestWithRetry(
      transport,
      (latestRemote) => ({
        format_version: DELTA_SYNC_FORMAT_VERSION,
        snapshot_hlc: packRes.snapshotHlc,
        tombstone_horizon_hlc: packRes.tombstoneHorizonHlc,
        active_pack: {
          path: DELTA_SYNC_ACTIVE_PACK_PATH,
          sha256: packRes.sha256,
          byte_size: packRes.packBytes.byteLength,
          created_at_ms: compactedAt,
          snapshot_hlc: packRes.snapshotHlc,
        },
        archive_packs: latestRemote?.archive_packs ?? manifest.archive_packs,
        last_compacted_at: compactedAt,
        min_compatible_app_version: appVersion,
      }),
      manifestEtag,
      appVersion,
      options.signal
    );
    await store.compactJournal?.(packRes.snapshotHlc);
    lastSnapshotHlc = packRes.snapshotHlc;
    lastCompactedAtMs = compactedAt;
    compacted = true;

    if (transport.deleteFile) {
      for (const [path, fileMax] of deltaFileMaxHlc.entries()) {
        if (fileMax && compareHlc(fileMax, packRes.snapshotHlc) <= 0) {
          try {
            await transport.deleteFile(path, options.signal);
          } catch {
            // Nettoyage best-effort
          }
        }
      }
      if (latestPushedHlc && compareHlc(latestPushedHlc, packRes.snapshotHlc) <= 0) {
        try {
          await transport.deleteFile(ownDeltaPath, options.signal);
        } catch {
          // Best-effort
        }
      }
    }
  } else if (manifestRead === null) {
    manifest = await writeManifestWithRetry(transport, () => manifest, null, appVersion, options.signal);
  }

  let latestHlc = maxHlc(effectiveCursorHlc, applyRes.latestHlc);
  latestHlc = maxHlc(latestHlc, latestPushedHlc);
  latestHlc = maxHlc(latestHlc, manifest.snapshot_hlc);

  await store.writeCursor(
    transport.transportId,
    {
      lastSyncHlc: latestHlc,
      perDeviceHlc: nextPerDeviceHlc,
      lastSnapshotHlc,
      lastSyncedAtMs: Math.trunc(nowFn()),
      lastCompactedAtMs,
    },
    Math.trunc(nowFn())
  );

  emit(100, 'progress.delta_sync_done', true);
  return {
    deviceId,
    pulledOpsCount: remoteOpsToApply.length,
    appliedOpsCount: applyRes.appliedCount,
    pushedOpsCount,
    fullReconciledFromPack,
    replayedLocalOpsCount,
    compacted,
    touchedEntityIds: Array.from(touchedEntityIds),
    longTextConflictRecordIds: applyRes.longTextConflictRecordIds,
    deferredVaultCount: applyRes.deferredVaultCount,
    latestHlc,
    manifest,
  };
}

/** Exécute un cycle complet `DeltaSync` borné (`B1`) directement sur `SqlStorageDriver`. */
export async function runDeltaSyncCycle(
  driver: SqlStorageDriver,
  transport: SyncTransportAdapter,
  zipCodec: ZipCodecContract,
  options: RunDeltaSyncCycleOptions = {}
): Promise<RunDeltaSyncCycleResult> {
  const nowFn = options.now ?? Date.now;
  const store: DeltaSyncEngineStore = {
    resolveDeviceId: (pref, nowMs) => resolveSyncDeviceId(driver, pref, nowMs),
    readCursor: (tid) => readDeltaSyncCursor(driver, tid),
    writeCursor: (tid, cur, nowMs) => writeDeltaSyncCursor(driver, tid, cur, nowMs),
    importSnapshotPack: (p) =>
      importDeltaSnapshotPack(driver, p.packBytes, zipCodec, {
        expectedSha256: p.expectedSha256,
        replayUnpushedLocalOps: p.replayUnpushedLocalOps,
        replayLocalOps: (unpushedOps) =>
          applyRemoteSyncOps(driver, unpushedOps, {
            vaultLocked: p.vaultLocked,
            conflictSeparator: p.conflictSeparator,
            longTextMinLength: p.longTextMinLength,
            allowCreateFromPartialPatch: false,
            now: nowFn,
            signal: p.signal,
          }).appliedCount,
        signal: p.signal,
      }),
    applyRemoteOps: (ops, applyOpts) => applyRemoteSyncOps(driver, ops, applyOpts),
    pullPendingOps: (limit) => readSyncOpsSince(driver, null, { onlyUnpushed: true, limit }),
    markOpsPushed: (opIds, maskBit) => {
      markSyncOpsPushed(driver, opIds, maskBit);
    },
    exportSnapshotPack: (p) => exportDeltaSnapshotPack(driver, zipCodec, p),
    compactJournal: (beforeHlc) => {
      compactSyncJournal(driver, { beforeHlc });
    },
  };
  return runDeltaSyncCycleWithStore(store, transport, options);
}
