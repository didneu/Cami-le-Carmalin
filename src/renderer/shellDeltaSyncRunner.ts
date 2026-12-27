/**
 * @file src/renderer/shellDeltaSyncRunner.ts
 * @description Exécuteur borné `DeltaSync` côté `renderer` face aux 6 RPC `DataWorker` :
 *   lecture `manifest.json` + `.pack`, fusion `deltas/dev_*.jsonl`, invalidation `Undo` (`4B`),
 *   notifications de conflit `Option B`, push `If-Match` et persistance `sync_cursors`.
 */

import type { HlcTimestamp, JsonObject, JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { SyncJournalEntry } from '../contracts/store.ts';
import type {
  DataWorkerSyncApplyRemoteOpsResponse,
  DataWorkerSyncExportPackResponse,
  DataWorkerSyncGetStateResponse,
  DataWorkerSyncImportPackResponse,
  DataWorkerSyncMarkOpsPushedResponse,
  DataWorkerSyncPullPendingOpsResponse,
} from '../contracts/workers.ts';
import {
  buildDeviceDeltaPath,
  DELTA_SYNC_DELTAS_DIR,
  DELTA_SYNC_MANIFEST_PATH,
  MAX_SYNC_DELTA_FILES,
  MAX_SYNC_ETAG_RETRIES,
  MAX_SYNC_REMOTE_OPS_PER_FILE,
  parseDeviceIdFromDeltaPath,
  SYNC_CURSORS_KV_KEY,
  SyncTransportError,
  type DeltaSyncManifest,
  type DeltaSyncTransportCursor,
  type SyncTransportAdapter,
} from '../data-engine/deltaSyncTypes.ts';

export interface DeltaSyncRpcDataPort {
  pullPendingSyncOps(params?: {
    readonly sinceHlc?: HlcTimestamp | null;
    readonly limit?: number;
  }): Promise<Omit<DataWorkerSyncPullPendingOpsResponse, 'requestId' | 'kind' | 'ok'>>;
  markSyncOpsPushed(
    opIds: readonly UUIDv7[],
    pushedMaskBit?: number
  ): Promise<Omit<DataWorkerSyncMarkOpsPushedResponse, 'requestId' | 'kind' | 'ok'>>;
  applyRemoteSyncOps(params: {
    readonly ops: readonly SyncJournalEntry[];
    readonly vaultLocked?: boolean;
    readonly conflictSeparator?: string;
    readonly longTextMinLength?: number;
  }): Promise<Omit<DataWorkerSyncApplyRemoteOpsResponse, 'requestId' | 'kind' | 'ok'>>;
  exportDeltaPack(params?: {
    readonly appVersion?: string;
    readonly nowMs?: number;
    readonly tombstoneRetentionDays?: number;
  }): Promise<Omit<DataWorkerSyncExportPackResponse, 'requestId' | 'kind' | 'ok'>>;
  importDeltaPack(params: {
    readonly packBytes: Uint8Array;
    readonly expectedSha256?: string;
    readonly replayUnpushedLocalOps?: boolean;
  }): Promise<Omit<DataWorkerSyncImportPackResponse, 'requestId' | 'kind' | 'ok'>>;
  getSyncState(
    transportId?: string
  ): Promise<Omit<DataWorkerSyncGetStateResponse, 'requestId' | 'kind' | 'ok'>>;
}

export interface SyncKvDataPort extends Partial<DeltaSyncRpcDataPort> {
  getDeviceKv<T extends JsonValue = JsonValue>(key: string): Promise<T | undefined>;
  setDeviceKv(key: string, value: JsonValue): Promise<void>;
}

const textDecoder = new TextDecoder();
const textEncoder = new TextEncoder();

export function hasDeltaSyncRpcs(
  port: SyncKvDataPort
): port is SyncKvDataPort & DeltaSyncRpcDataPort {
  return (
    typeof port.pullPendingSyncOps === 'function' &&
    typeof port.markSyncOpsPushed === 'function' &&
    typeof port.applyRemoteSyncOps === 'function' &&
    typeof port.exportDeltaPack === 'function' &&
    typeof port.importDeltaPack === 'function' &&
    typeof port.getSyncState === 'function'
  );
}

function isPlainObj(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function emptyCursor(): DeltaSyncTransportCursor {
  return {
    lastSyncHlc: null,
    perDeviceHlc: {},
    lastSnapshotHlc: null,
    lastSyncedAtMs: null,
    lastCompactedAtMs: null,
  };
}

function parseJsonlOps(bytes: Uint8Array): SyncJournalEntry[] {
  const raw = textDecoder.decode(bytes);
  const lines = raw.split(/\r?\n/);
  const out: SyncJournalEntry[] = [];
  const cap = Math.min(lines.length, MAX_SYNC_REMOTE_OPS_PER_FILE);
  for (let i = 0; i < cap; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line) as unknown;
      if (isPlainObj(parsed) && typeof parsed.opId === 'string' && typeof parsed.hlc === 'string') {
        out.push(parsed as unknown as SyncJournalEntry);
      }
    } catch {
      // Ignorer une ligne JSONL corrompue ou tronquée
    }
  }
  return out;
}

function parseManifest(bytes: Uint8Array | undefined): DeltaSyncManifest | null {
  if (!bytes || bytes.byteLength === 0) return null;
  try {
    const parsed = JSON.parse(textDecoder.decode(bytes)) as unknown;
    if (isPlainObj(parsed) && parsed.format_version === 2) {
      return parsed as unknown as DeltaSyncManifest;
    }
    return null;
  } catch {
    return null;
  }
}

export async function readSyncCursor(
  dataPort: SyncKvDataPort,
  transportId: string
): Promise<DeltaSyncTransportCursor> {
  const raw = await dataPort.getDeviceKv<JsonObject>(SYNC_CURSORS_KV_KEY);
  const entry = isPlainObj(raw) ? raw[transportId] : undefined;
  if (!isPlainObj(entry)) return emptyCursor();
  const perDeviceHlc: Record<string, HlcTimestamp> = {};
  if (isPlainObj(entry.perDeviceHlc)) {
    for (const [k, v] of Object.entries(entry.perDeviceHlc)) {
      if (typeof v === 'string' && v.length > 0) perDeviceHlc[k] = v;
    }
  }
  return {
    lastSyncHlc: typeof entry.lastSyncHlc === 'string' ? entry.lastSyncHlc : null,
    perDeviceHlc,
    lastSnapshotHlc: typeof entry.lastSnapshotHlc === 'string' ? entry.lastSnapshotHlc : null,
    lastSyncedAtMs: typeof entry.lastSyncedAtMs === 'number' ? entry.lastSyncedAtMs : null,
    lastCompactedAtMs: typeof entry.lastCompactedAtMs === 'number' ? entry.lastCompactedAtMs : null,
  };
}

export async function writeSyncCursor(
  dataPort: SyncKvDataPort,
  transportId: string,
  cursor: DeltaSyncTransportCursor
): Promise<void> {
  const raw = await dataPort.getDeviceKv<JsonObject>(SYNC_CURSORS_KV_KEY);
  const next: JsonObject = isPlainObj(raw) ? { ...raw } : {};
  next[transportId] = cursor as unknown as JsonObject;
  await dataPort.setDeviceKv(SYNC_CURSORS_KV_KEY, next);
}

async function pushLocalPendingOps(
  dataPort: SyncKvDataPort & DeltaSyncRpcDataPort,
  adapter: SyncTransportAdapter,
  deviceId: UUIDv7,
  signal: AbortSignal
): Promise<number> {
  const pulled = await dataPort.pullPendingSyncOps({ limit: 500 });
  if (pulled.ops.length === 0) return 0;
  const deltaPath = buildDeviceDeltaPath(deviceId);
  const newLines = pulled.ops.map((op) => JSON.stringify(op)).join('\n') + '\n';
  for (let attempt = 0; attempt < MAX_SYNC_ETAG_RETRIES; attempt += 1) {
    const existing = await adapter.readFile(deltaPath, signal);
    const prevText = existing?.bytes?.byteLength ? textDecoder.decode(existing.bytes) : '';
    const merged = prevText && !prevText.endsWith('\n')
      ? `${prevText}\n${newLines}`
      : `${prevText}${newLines}`;
    try {
      await adapter.writeFile(deltaPath, textEncoder.encode(merged), {
        ifMatchEtag: existing?.etag ?? undefined,
        contentType: 'application/x-ndjson',
        signal,
      });
      await dataPort.markSyncOpsPushed(pulled.ops.map((op) => op.opId));
      return pulled.ops.length;
    } catch (err) {
      const canRetry = (
        err instanceof SyncTransportError &&
        err.code === 'PRECONDITION_FAILED' &&
        attempt + 1 < MAX_SYNC_ETAG_RETRIES
      );
      if (canRetry) continue;
      throw err;
    }
  }
  return 0;
}

export interface RpcSyncCycleResult {
  readonly appliedCount: number;
  readonly pendingOpsCount: number;
  readonly lastSuccessAtMs: number;
  readonly touchedEntityIds: readonly UUIDv7[];
  readonly longTextConflictRecordIds: readonly UUIDv7[];
}

export async function executeRpcSyncCycle(params: {
  readonly dataPort: SyncKvDataPort & DeltaSyncRpcDataPort;
  readonly adapter: SyncTransportAdapter;
  readonly signal: AbortSignal;
  readonly vaultLocked: boolean;
  readonly nowMs: number;
}): Promise<RpcSyncCycleResult> {
  const { dataPort, adapter, signal, vaultLocked, nowMs } = params;
  const localState = await dataPort.getSyncState(adapter.transportId);
  const cursor = await readSyncCursor(dataPort, adapter.transportId);
  const nextPerDev: Record<string, HlcTimestamp> = { ...cursor.perDeviceHlc };
  let latestHlc = cursor.lastSyncHlc;
  let nextSnapshotHlc = cursor.lastSnapshotHlc;

  const manifestFile = await adapter.readFile(DELTA_SYNC_MANIFEST_PATH, signal);
  const manifest = parseManifest(manifestFile?.bytes);
  const shouldImportPack = Boolean(
    manifest?.active_pack &&
    manifest.snapshot_hlc &&
    (!cursor.lastSnapshotHlc || manifest.snapshot_hlc > cursor.lastSnapshotHlc)
  );
  if (shouldImportPack && manifest?.active_pack) {
    const packFile = await adapter.readFile(manifest.active_pack.path, signal);
    if (packFile?.bytes?.byteLength) {
      const imp = await dataPort.importDeltaPack({
        packBytes: packFile.bytes,
        expectedSha256: manifest.active_pack.sha256,
        replayUnpushedLocalOps: true,
      });
      nextSnapshotHlc = imp.snapshotHlc;
    }
  }

  const deltaFiles = await adapter.listFiles(DELTA_SYNC_DELTAS_DIR, signal);
  const remoteOps: SyncJournalEntry[] = [];
  const touchedEntityIds = new Set<UUIDv7>();
  const cap = Math.min(deltaFiles.length, MAX_SYNC_DELTA_FILES);

  for (let i = 0; i < cap; i += 1) {
    const devId = parseDeviceIdFromDeltaPath(deltaFiles[i].path);
    if (!devId || devId === localState.deviceId) continue;
    const fileRes = await adapter.readFile(deltaFiles[i].path, signal);
    if (!fileRes?.bytes?.byteLength) continue;
    const since = nextPerDev[devId] ?? '';
    const ops = parseJsonlOps(fileRes.bytes);
    for (const op of ops) {
      if (since && op.hlc <= since) continue;
      remoteOps.push(op);
      touchedEntityIds.add(op.entityId);
      if (!nextPerDev[devId] || op.hlc > nextPerDev[devId]) nextPerDev[devId] = op.hlc;
      if (!latestHlc || op.hlc > latestHlc) latestHlc = op.hlc;
    }
  }

  let appliedCount = 0;
  let longTextConflictRecordIds: readonly UUIDv7[] = [];
  if (remoteOps.length > 0) {
    const applyRes = await dataPort.applyRemoteSyncOps({ ops: remoteOps, vaultLocked });
    appliedCount = applyRes.result.appliedCount;
    longTextConflictRecordIds = applyRes.result.longTextConflictRecordIds;
    if (applyRes.result.latestHlc && (!latestHlc || applyRes.result.latestHlc > latestHlc)) {
      latestHlc = applyRes.result.latestHlc;
    }
  }

  await pushLocalPendingOps(dataPort, adapter, localState.deviceId, signal);
  const afterState = await dataPort.getSyncState(adapter.transportId);
  await writeSyncCursor(dataPort, adapter.transportId, {
    lastSyncHlc: latestHlc,
    perDeviceHlc: nextPerDev,
    lastSnapshotHlc: nextSnapshotHlc,
    lastSyncedAtMs: nowMs,
    lastCompactedAtMs: cursor.lastCompactedAtMs,
  });

  return {
    appliedCount,
    pendingOpsCount: afterState.pendingOpsCount,
    lastSuccessAtMs: nowMs,
    touchedEntityIds: Array.from(touchedEntityIds),
    longTextConflictRecordIds,
  };
}
