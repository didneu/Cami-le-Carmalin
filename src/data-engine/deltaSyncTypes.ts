/**
 * @file src/data-engine/deltaSyncTypes.ts
 * @description Types, constantes canoniques et contrat `SyncTransportAdapter` du moteur
 *   différentiel `DeltaSync` (`ARCHITECTURE_TECHNIQUE §12.3`, lot `4.1d.1`).
 *   Compatible `tsconfig.worker.json` (zéro `window`, zéro `document`).
 */

import type { ProgressEvent } from '../contracts/commands.ts';
import type { HlcTimestamp, UUIDv7 } from '../contracts/core.ts';
import type { SyncJournalEntry } from '../contracts/store.ts';
import type { DeltaSyncTransportKind } from '../contracts/workers.ts';
import { DEFAULT_FALLBACK_APP_VERSION } from './recordMappers.ts';

export const DELTA_SYNC_FORMAT_VERSION = 2 as const;
export const COMPACTION_MIN_OPS = 500;
export const COMPACTION_MIN_BYTES = 512 * 1024;
export const TOMBSTONE_RETENTION_DAYS = 180;
export const TOMBSTONE_RETENTION_MS = TOMBSTONE_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export const DELTA_SYNC_MANIFEST_PATH = 'manifest.json';
export const DELTA_SYNC_SNAPSHOTS_DIR = 'snapshots';
export const DELTA_SYNC_ACTIVE_PACK_PATH = 'snapshots/base_active.pack';
export const DELTA_SYNC_DELTAS_DIR = 'deltas';
export const DELTA_SYNC_MEDIAS_DIR = 'medias';

export const SYNC_CURSORS_KV_KEY = 'sync_cursors';
export const SYNC_DEFERRED_VAULT_OPS_KV_KEY = 'sync_deferred_vault_ops';
export const DEFAULT_MIN_COMPATIBLE_APP_VERSION = DEFAULT_FALLBACK_APP_VERSION;

/** Plafonds de boucles bornées (`B1`) : zéro `while (true)`. */
export const MAX_SYNC_DELTA_FILES = 512;
export const MAX_SYNC_REMOTE_OPS_PER_FILE = 50_000;
export const MAX_SYNC_APPLY_OPS = 100_000;
export const MAX_SYNC_PENDING_BATCHES = 100;
export const MAX_SYNC_PUSH_BATCH_SIZE = 500;
export const MAX_SYNC_ETAG_RETRIES = 3;
export const MAX_SYNC_REPLAY_LOCAL_OPS = 50_000;
export const MAX_DEFERRED_VAULT_OPS = 5_000;

const SAFE_DEVICE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const DELTA_FILE_RE = /^deltas\/dev_([A-Za-z0-9_-]{1,64})\.jsonl$/;

export interface DeltaSyncPackDescriptor {
  readonly path: string;
  readonly sha256: string;
  readonly byte_size: number;
  readonly created_at_ms: number;
  readonly snapshot_hlc?: HlcTimestamp;
}

export interface DeltaSyncArchivePackDescriptor extends DeltaSyncPackDescriptor {
  readonly year: number;
}

/** Manifeste canonique `manifest.json` à la racine du dossier externe `DeltaSync`. */
export interface DeltaSyncManifest {
  readonly format_version: typeof DELTA_SYNC_FORMAT_VERSION;
  readonly snapshot_hlc: HlcTimestamp | null;
  readonly tombstone_horizon_hlc: HlcTimestamp | null;
  readonly active_pack: DeltaSyncPackDescriptor | null;
  readonly archive_packs: readonly DeltaSyncArchivePackDescriptor[];
  readonly last_compacted_at: number | null;
  readonly min_compatible_app_version: string;
}

export interface DeltaPackCounts {
  readonly spaces: number;
  readonly records: number;
  readonly links: number;
  readonly media_blobs: number;
  readonly tombstones_kept: number;
  readonly tombstones_pruned: number;
}

export interface DeltaPackManifest {
  readonly format_version: typeof DELTA_SYNC_FORMAT_VERSION;
  readonly app_version: string;
  readonly db_schema_version: number;
  readonly created_at_ms: number;
  readonly snapshot_hlc: HlcTimestamp;
  readonly tombstone_horizon_hlc: HlcTimestamp;
  readonly counts: DeltaPackCounts;
  readonly sha256_data: string;
}

export interface DeltaSyncTransportCursor {
  readonly lastSyncHlc: HlcTimestamp | null;
  readonly perDeviceHlc: Record<string, HlcTimestamp>;
  readonly lastSnapshotHlc: HlcTimestamp | null;
  readonly lastSyncedAtMs: number | null;
  readonly lastCompactedAtMs: number | null;
}

export type DeltaSyncCursorsMap = Record<string, DeltaSyncTransportCursor>;

export type SyncTransportErrorCode =
  | 'NOT_FOUND'
  | 'PRECONDITION_FAILED'
  | 'CONFLICT'
  | 'AUTH_EXPIRED'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'ABORTED'
  | 'QUOTA_EXCEEDED'
  | 'IO_ERROR';

export class SyncTransportError extends Error {
  readonly code: SyncTransportErrorCode;
  readonly status?: number;

  constructor(code: SyncTransportErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'SyncTransportError';
    this.code = code;
    this.status = status;
  }
}

export interface SyncTransportFileInfo {
  readonly path: string;
  readonly byteSize: number;
  readonly etag?: string | null;
  readonly updatedAtMs?: number;
}

export interface SyncTransportReadResult {
  readonly bytes: Uint8Array;
  readonly etag?: string | null;
}

export interface SyncTransportWriteOptions {
  readonly ifMatchEtag?: string | null;
  readonly signal?: AbortSignal;
  readonly contentType?: string;
}

export interface SyncTransportWriteResult {
  readonly etag?: string | null;
  readonly byteSize: number;
}

/**
 * Contrat de transport abstrait `DeltaSync` (`manifest.json`, `snapshots/base_active.pack`,
 * `deltas/dev_<sync_device_id>.jsonl`, contrôle optimiste `ETag`/`If-Match`, `AbortSignal`).
 */
export interface SyncTransportAdapter {
  readonly kind: DeltaSyncTransportKind;
  readonly transportId: string;
  readFile(path: string, signal?: AbortSignal): Promise<SyncTransportReadResult | null>;
  writeFile(
    path: string,
    bytes: Uint8Array,
    options?: SyncTransportWriteOptions
  ): Promise<SyncTransportWriteResult>;
  listFiles(prefix: string, signal?: AbortSignal): Promise<readonly SyncTransportFileInfo[]>;
  deleteFile?(path: string, signal?: AbortSignal): Promise<void>;
}

export interface ApplyRemoteSyncOpsOptions {
  readonly vaultLocked?: boolean;
  readonly conflictSeparator?: string;
  readonly longTextMinLength?: number;
  readonly longTextFields?: readonly string[];
  readonly allowCreateFromPartialPatch?: boolean;
  readonly now?: () => number;
  readonly signal?: AbortSignal;
}

export interface ExportDeltaPackOptions {
  readonly appVersion?: string;
  readonly deviceId?: UUIDv7;
  readonly nowMs?: number;
  readonly tombstoneRetentionDays?: number;
  readonly signal?: AbortSignal;
}

export interface ExportDeltaPackResult {
  readonly packBytes: Uint8Array;
  readonly sha256: string;
  readonly packManifest: DeltaPackManifest;
  readonly snapshotHlc: HlcTimestamp;
  readonly tombstoneHorizonHlc: HlcTimestamp;
  readonly counts: DeltaPackCounts;
}

export interface ImportDeltaPackOptions {
  readonly expectedSha256?: string;
  readonly replayUnpushedLocalOps?: boolean;
  readonly replayLocalOps?: (ops: readonly SyncJournalEntry[]) => number;
  readonly signal?: AbortSignal;
}

export interface ImportDeltaPackResult {
  readonly packManifest: DeltaPackManifest;
  readonly snapshotHlc: HlcTimestamp;
  readonly tombstoneHorizonHlc: HlcTimestamp;
  readonly replayedLocalOpsCount: number;
  readonly rebuiltFtsCount: number;
}

export interface RunDeltaSyncCycleOptions {
  readonly deviceId?: UUIDv7;
  readonly appVersion?: string;
  readonly vaultLocked?: boolean;
  readonly conflictSeparator?: string;
  readonly longTextMinLength?: number;
  readonly compactionMinOps?: number;
  readonly compactionMinBytes?: number;
  readonly tombstoneRetentionDays?: number;
  readonly allowCompaction?: boolean;
  readonly now?: () => number;
  readonly operationId?: string;
  readonly onProgress?: (event: ProgressEvent) => void;
  readonly signal?: AbortSignal;
}

export interface RunDeltaSyncCycleResult {
  readonly deviceId: UUIDv7;
  readonly pulledOpsCount: number;
  readonly appliedOpsCount: number;
  readonly pushedOpsCount: number;
  readonly fullReconciledFromPack: boolean;
  readonly replayedLocalOpsCount: number;
  readonly compacted: boolean;
  readonly longTextConflictRecordIds: readonly UUIDv7[];
  readonly deferredVaultCount: number;
  readonly latestHlc: HlcTimestamp | null;
  readonly manifest: DeltaSyncManifest;
}

/** Construit le chemin canonique `deltas/dev_<sync_device_id>.jsonl`. */
export function buildDeviceDeltaPath(syncDeviceId: string): string {
  const safe = typeof syncDeviceId === 'string' ? syncDeviceId.trim() : '';
  if (!SAFE_DEVICE_ID_RE.test(safe)) {
    throw new Error(`Identifiant sync_device_id invalide pour DeltaSync : "${String(syncDeviceId)}"`);
  }
  return `${DELTA_SYNC_DELTAS_DIR}/dev_${safe}.jsonl`;
}

/** Extrait le `sync_device_id` depuis un chemin `deltas/dev_<id>.jsonl` (`null` sinon). */
export function parseDeviceIdFromDeltaPath(rawPath: string): string | null {
  const normalized = typeof rawPath === 'string' ? rawPath.replace(/\\/g, '/').replace(/^\/+/, '') : '';
  const match = DELTA_FILE_RE.exec(normalized);
  return match ? match[1] : null;
}

/** Lève une `AbortError` standard si `signal?.aborted` est actif. */
export function checkSyncAbort(signal: AbortSignal | undefined, message: string): void {
  if (!signal?.aborted) return;
  const err = new Error(message);
  err.name = 'AbortError';
  throw err;
}
