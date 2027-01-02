/**
 * @file src/data-engine/safLocalTransport.ts
 * @description Transport `DeltaSync` Dossier local / Android SAF (`SafLocalSyncTransport`,
 *   lot `4.1d.2`) conforme aux 6 règles permanentes SAF (`REGLES_CONCEPTION_DEV.md §5.1`).
 *   Compatible `tsconfig.worker.json` (zéro `window`, zéro `document`, zéro `localStorage`).
 */

import type { DeltaSyncTransportKind } from '../contracts/workers.ts';
import {
  checkSyncAbort,
  DELTA_SYNC_MEDIAS_DIR,
  SyncTransportError,
  type SyncTransportAdapter,
  type SyncTransportFileInfo,
  type SyncTransportReadResult,
  type SyncTransportWriteOptions,
  type SyncTransportWriteResult,
} from './deltaSyncTypes.ts';
import {
  buildWritableOverrideKey,
  buildWritableOverridePrefix,
  createInMemorySafHandleStore,
  createSafGestureSessionState,
  DEFAULT_SAF_ROOT_FOLDER_NAME,
  ensureWritableOverridesLoaded,
  hasActiveSafGesture,
  isAndroidSafWriteBlockedError,
  isNotFoundError,
  listFsaFileHandlesByPrefix,
  MAX_SAF_SCAN_ENTRIES,
  normalizeSafRelativePath,
  prepareFsaUserGestureIfActive,
  PRIMARY_SAF_DIR_HANDLE_KEY,
  readSafCompatibleBytes,
  resolveSafFolderKey,
  resumeFsaSessionOnUserGesture,
  splitSafRelativePath,
  VALID_BACKUP_FILENAME_REGEX,
  writeBytesToSafHandle,
  type SafDirectoryHandleLike,
  type SafFileHandleLike,
  type SafGestureSessionState,
  type SafHostAdapter,
  type SafIdbHandleStore,
  type SafOverridesHydrationState,
} from './safLocalHelpers.ts';
import {
  deleteSafBackupZip,
  listSafBackups,
  pickSaveHandleWithFallback,
  readSafBackupZip,
  readSafMediaFile,
  writeBackupZipToVirtualRootHelper,
  writeFileWithSafRecovery,
  writeSafBackupZip,
  writeSafCompatibleCsvFile,
  writeSafMediaFile,
  type SafBackupFileMeta,
  type SafMediaWriteResult,
  type SafRecoveryContext,
} from './safLocalMediaAndBackups.ts';

export { writeSafCompatibleCsvFile };
export type { SafBackupFileMeta, SafMediaWriteResult };

const DEFAULT_WRITE_RETRY_COUNT = 2;
const DEFAULT_WRITE_RETRY_DELAY_MS = 40;
const IGNORED_TEMP_SUFFIXES = ['.bak', '.tmp', '.crswap', '.lock'];

export interface SafLocalSyncTransportOptions {
  readonly rootHandle?: SafDirectoryHandleLike | null;
  readonly idbStore?: SafIdbHandleStore;
  readonly host?: SafHostAdapter;
  readonly kind?: Extract<DeltaSyncTransportKind, 'local_folder' | 'android_saf'>;
  readonly transportId?: string;
  readonly writeRetryCount?: number;
  readonly writeRetryDelayMs?: number;
}

function computeWeakEtag(size: number, lastModified: number): string {
  return `saf:${size}:${lastModified}`;
}

function isIgnoredScanFilename(name: string): boolean {
  const lower = name.toLowerCase();
  if (VALID_BACKUP_FILENAME_REGEX.test(name)) return true;
  return IGNORED_TEMP_SUFFIXES.some((suffix) => lower.endsWith(suffix));
}

/**
 * Transport local W3C FSA / Android SAF (`SyncTransportAdapter`) pour `DeltaSync`
 * (`manifest.json`, `snapshots/base_active.pack`, `deltas/dev_<id>.jsonl`, `medias/`, `backups/`).
 */
export class SafLocalSyncTransport implements SyncTransportAdapter {
  private _kind: Extract<DeltaSyncTransportKind, 'local_folder' | 'android_saf'>;
  private readonly _transportIdOverride?: string;

  private rootHandle: SafDirectoryHandleLike | null;
  private readonly idbStore: SafIdbHandleStore;
  private readonly host?: SafHostAdapter;
  private readonly gestureState: SafGestureSessionState;
  private readonly writableOverrides = new Map<string, SafFileHandleLike>();
  private readonly hydrationState: SafOverridesHydrationState = { hydratedPrefix: null };
  private readonly pathLocks = new Map<string, Promise<unknown>>();
  private readonly writeRetryCount: number;
  private readonly writeRetryDelayMs: number;
  private lastMediaFallbackActive = false;

  constructor(options?: SafLocalSyncTransportOptions) {
    this.rootHandle = options?.rootHandle ?? null;
    this.idbStore = options?.idbStore ?? createInMemorySafHandleStore();
    this.host = options?.host;
    this._kind = options?.kind ?? 'local_folder';
    this._transportIdOverride = options?.transportId;
    this.gestureState = createSafGestureSessionState();
    this.writeRetryCount = Math.max(0, Math.trunc(options?.writeRetryCount ?? DEFAULT_WRITE_RETRY_COUNT));
    this.writeRetryDelayMs = Math.max(
      0,
      Math.trunc(options?.writeRetryDelayMs ?? DEFAULT_WRITE_RETRY_DELAY_MS)
    );
  }

  get kind(): Extract<DeltaSyncTransportKind, 'local_folder' | 'android_saf'> {
    return this._kind;
  }

  get transportId(): string {
    return this._transportIdOverride ?? `${this._kind}:${this.getFolderKey()}`;
  }

  setKind(kind: Extract<DeltaSyncTransportKind, 'local_folder' | 'android_saf'>): void {
    this._kind = kind;
  }

  getRootHandle(): SafDirectoryHandleLike | null {
    return this.rootHandle;
  }

  getFolderKey(): string {
    return this.rootHandle ? resolveSafFolderKey(this.rootHandle) : DEFAULT_SAF_ROOT_FOLDER_NAME;
  }

  wasLastMediaWriteFallback(): boolean {
    return this.lastMediaFallbackActive;
  }

  async setRootHandle(handle: SafDirectoryHandleLike, markAuthorized = false): Promise<void> {
    this.rootHandle = handle;
    this.writableOverrides.clear();
    this.hydrationState.hydratedPrefix = null;
    if (markAuthorized) {
      this.gestureState.sessionAuthorizedReadWrite = true;
      this.gestureState.degradedSessionDismissed = false;
      this.gestureState.lastPermissionDenied = false;
    }
    await ensureWritableOverridesLoaded(handle, this.idbStore, this.writableOverrides, this.hydrationState);
    await this.idbStore.putFsaHandle(PRIMARY_SAF_DIR_HANDLE_KEY, handle).catch(() => {});
  }

  /** Purge le handle racine, les overrides mémoire et les entrées IndexedDB associées (`C5-6`). */
  async clearRootHandle(): Promise<void> {
    const prevRoot =
      this.rootHandle ?? (await this.idbStore.getFsaHandle(PRIMARY_SAF_DIR_HANDLE_KEY).catch(() => null));
    this.rootHandle = null;
    this.writableOverrides.clear();
    this.hydrationState.hydratedPrefix = null;
    this.gestureState.manualGestureUntilMs = 0;
    this.gestureState.sessionAuthorizedReadWrite = false;
    this.gestureState.degradedSessionDismissed = false;
    this.gestureState.lastPermissionDenied = false;
    this.lastMediaFallbackActive = false;
    await this.idbStore.deleteFsaHandle(PRIMARY_SAF_DIR_HANDLE_KEY).catch(() => {});
    if (prevRoot) {
      const entries = await listFsaFileHandlesByPrefix(this.idbStore, buildWritableOverridePrefix(prevRoot));
      for (const { key } of entries) {
        await this.idbStore.deleteFsaFileHandle(key).catch(() => {});
      }
    }
  }

  /** Hydrate le handle racine depuis IndexedDB sans solliciter de permission utilisateur (`C5-6`). */
  async hydrateRootHandleFromIdb(): Promise<SafDirectoryHandleLike | null> {
    if (this.rootHandle) return this.rootHandle;
    const persisted = await this.idbStore.getFsaHandle(PRIMARY_SAF_DIR_HANDLE_KEY).catch(() => null);
    if (!persisted) return null;
    this.rootHandle = persisted;
    await ensureWritableOverridesLoaded(persisted, this.idbStore, this.writableOverrides, this.hydrationState);
    return persisted;
  }

  prepareFsaUserGestureIfActive(options?: {
    readonly forceManual?: boolean;
    readonly durationMs?: number;
  }): Promise<boolean> {
    return prepareFsaUserGestureIfActive(this.gestureState, this.host, {
      forceManual: options?.forceManual,
      durationMs: options?.durationMs,
      dirHandle: this.rootHandle,
    });
  }

  resumeFsaSessionOnUserGesture(requestWrite = true): Promise<boolean> {
    return resumeFsaSessionOnUserGesture(this.rootHandle, this.gestureState, this.host, requestWrite);
  }

  async pickDirectory(): Promise<SafDirectoryHandleLike> {
    const picker = this.host?.showDirectoryPicker;
    if (typeof picker !== 'function') {
      throw new SyncTransportError('IO_ERROR', 'FSA showDirectoryPicker is not supported by host.');
    }
    this.gestureState.manualGestureUntilMs = (this.host?.now?.() ?? Date.now()) + 15_000;
    let handle: SafDirectoryHandleLike;
    try {
      handle = await picker({ id: 'cami_carmalin_root', mode: 'readwrite' });
    } catch (err) {
      const name = err && typeof err === 'object' ? String((err as { name?: unknown }).name ?? '') : '';
      if (err instanceof TypeError || name === 'NotSupportedError' || name === 'InvalidArgumentError') {
        handle = await picker({ mode: 'readwrite' });
      } else {
        throw err;
      }
    }
    await this.setRootHandle(handle, true);
    return handle;
  }

  private withPathLock<R>(lockKey: string, operation: () => Promise<R>): Promise<R> {
    const previous = this.pathLocks.get(lockKey) ?? Promise.resolve();
    const run = previous.then(operation, operation);
    const cleanup = (): void => {
      if (this.pathLocks.get(lockKey) === tracked) this.pathLocks.delete(lockKey);
    };
    const tracked = run.then(cleanup, cleanup);
    this.pathLocks.set(lockKey, tracked);
    return run;
  }

  private async resolveRoot(requestWrite: boolean): Promise<SafDirectoryHandleLike> {
    if (!this.rootHandle) {
      this.rootHandle = await this.idbStore.getFsaHandle(PRIMARY_SAF_DIR_HANDLE_KEY);
    }
    if (!this.rootHandle) {
      throw new SyncTransportError('NOT_FOUND', 'No SAF/local root directory handle configured.');
    }
    await ensureWritableOverridesLoaded(
      this.rootHandle,
      this.idbStore,
      this.writableOverrides,
      this.hydrationState
    );
    if (requestWrite && typeof this.rootHandle.queryPermission === 'function') {
      try {
        const perm = await this.rootHandle.queryPermission({ mode: 'readwrite' });
        if (perm === 'granted') {
          this.gestureState.sessionAuthorizedReadWrite = true;
        } else if (perm === 'denied') {
          this.gestureState.sessionAuthorizedReadWrite = false;
          this.gestureState.lastPermissionDenied = true;
          throw new SyncTransportError('AUTH_EXPIRED', 'SAF directory write permission denied.');
        } else if (perm === 'prompt') {
          if (
            hasActiveSafGesture(this.gestureState, this.host) &&
            typeof this.rootHandle.requestPermission === 'function'
          ) {
            const granted = await this.resumeFsaSessionOnUserGesture(true);
            if (!granted) {
              throw new SyncTransportError('AUTH_EXPIRED', 'SAF directory write permission required.');
            }
          } else {
            this.gestureState.sessionAuthorizedReadWrite = false;
            throw new SyncTransportError('AUTH_EXPIRED', 'SAF directory write permission required.');
          }
        }
      } catch (err) {
        if (err instanceof SyncTransportError) throw err;
      }
    }
    return this.rootHandle;
  }

  private async resolveSubdir(
    root: SafDirectoryHandleLike,
    dirs: readonly string[],
    create: boolean
  ): Promise<SafDirectoryHandleLike | null> {
    let current = root;
    for (const seg of dirs) {
      try {
        current = await current.getDirectoryHandle(seg, { create });
      } catch (err) {
        if (!create && isNotFoundError(err)) return null;
        throw err;
      }
    }
    return current;
  }

  private async getOverrideHandle(
    root: SafDirectoryHandleLike,
    normalizedPath: string
  ): Promise<SafFileHandleLike | null> {
    const cached = this.writableOverrides.get(normalizedPath);
    if (cached) return cached;
    const persisted = await this.idbStore
      .getFsaFileHandle(buildWritableOverrideKey(root, normalizedPath))
      .catch(() => null);
    if (persisted) {
      this.writableOverrides.set(normalizedPath, persisted);
      return persisted;
    }
    return null;
  }

  private async saveOverrideHandle(
    root: SafDirectoryHandleLike,
    normalizedPath: string,
    handle: SafFileHandleLike
  ): Promise<void> {
    this.writableOverrides.set(normalizedPath, handle);
    await this.idbStore
      .putFsaFileHandle(buildWritableOverrideKey(root, normalizedPath), handle)
      .catch(() => {});
  }

  private async deleteOverrideHandle(
    root: SafDirectoryHandleLike,
    normalizedPath: string
  ): Promise<void> {
    this.writableOverrides.delete(normalizedPath);
    await this.idbStore
      .deleteFsaFileHandle(buildWritableOverrideKey(root, normalizedPath))
      .catch(() => {});
  }

  private buildRecoveryContext(root: SafDirectoryHandleLike): SafRecoveryContext {
    return {
      root,
      host: this.host,
      gestureState: this.gestureState,
      writeRetryCount: this.writeRetryCount,
      writeRetryDelayMs: this.writeRetryDelayMs,
      writableOverrides: this.writableOverrides,
      withPathLock: (k, op) => this.withPathLock(k, op),
      getOverrideHandle: (r, p) => this.getOverrideHandle(r, p),
      saveOverrideHandle: (r, p, h) => this.saveOverrideHandle(r, p, h),
      deleteOverrideHandle: (r, p) => this.deleteOverrideHandle(r, p),
    };
  }

  async readFile(path: string, signal?: AbortSignal): Promise<SyncTransportReadResult | null> {
    checkSyncAbort(signal, 'SAF readFile aborted.');
    const { dirs, filename, normalized } = splitSafRelativePath(path);
    const root = await this.resolveRoot(false);

    const override = await this.getOverrideHandle(root, normalized);
    if (override) {
      try {
        const file = await override.getFile();
        const bytes = await readSafCompatibleBytes(file);
        return { bytes, etag: computeWeakEtag(bytes.byteLength, file.lastModified) };
      } catch (err) {
        if (!isNotFoundError(err)) await this.deleteOverrideHandle(root, normalized);
      }
    }

    const parentDir = await this.resolveSubdir(root, dirs, false);
    if (!parentDir) return null;
    try {
      const fh = await parentDir.getFileHandle(filename, { create: false });
      const file = await fh.getFile();
      checkSyncAbort(signal, 'SAF readFile aborted.');
      const bytes = await readSafCompatibleBytes(file);
      return { bytes, etag: computeWeakEtag(bytes.byteLength, file.lastModified) };
    } catch (err) {
      if (isNotFoundError(err)) return null;
      throw new SyncTransportError(
        'IO_ERROR',
        `Failed to read SAF file "${normalized}": ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  async writeFile(
    path: string,
    bytes: Uint8Array,
    options?: SyncTransportWriteOptions
  ): Promise<SyncTransportWriteResult> {
    checkSyncAbort(options?.signal, 'SAF writeFile aborted.');
    const { dirs, filename, normalized } = splitSafRelativePath(path);
    if (dirs.length === 1 && dirs[0] === DELTA_SYNC_MEDIAS_DIR) {
      const mediaResult = await this.writeMediaFile(filename, bytes, options?.signal);
      return {
        byteSize: mediaResult.byteSize,
        etag: null,
        fallbackRequired: mediaResult.fallbackRequired,
      };
    }

    return this.withPathLock(normalized, async () => {
      checkSyncAbort(options?.signal, 'SAF writeFile aborted.');
      const root = await this.resolveRoot(true);
      if (options?.ifMatchEtag) {
        const current = await this.readFile(normalized, options.signal);
        if (!current || current.etag !== options.ifMatchEtag) {
          throw new SyncTransportError('PRECONDITION_FAILED', `ETag mismatch for "${normalized}".`);
        }
      }

      const savedOverride = await this.getOverrideHandle(root, normalized);
      if (savedOverride) {
        try {
          await writeBytesToSafHandle(savedOverride, bytes);
          const f = await savedOverride.getFile().catch(() => null);
          return { byteSize: bytes.byteLength, etag: computeWeakEtag(bytes.byteLength, f?.lastModified ?? Date.now()) };
        } catch {
          await this.deleteOverrideHandle(root, normalized);
        }
      }

      const ctx = this.buildRecoveryContext(root);
      let parentDir: SafDirectoryHandleLike;
      try {
        parentDir = (await this.resolveSubdir(root, dirs, true))!;
      } catch (dirErr) {
        if (isAndroidSafWriteBlockedError(dirErr)) {
          const picked = await pickSaveHandleWithFallback(ctx, normalized, filename, bytes);
          const f = await picked.getFile().catch(() => null);
          return { byteSize: bytes.byteLength, etag: computeWeakEtag(bytes.byteLength, f?.lastModified ?? Date.now()) };
        }
        throw new SyncTransportError(
          'IO_ERROR',
          `Failed to access SAF directory for "${normalized}": ${
            dirErr instanceof Error ? dirErr.message : String(dirErr)
          }`
        );
      }

      const writtenHandle = await writeFileWithSafRecovery(ctx, parentDir, filename, normalized, bytes);
      const savedFile = await writtenHandle.getFile().catch(() => null);
      return {
        byteSize: bytes.byteLength,
        etag: computeWeakEtag(bytes.byteLength, savedFile?.lastModified ?? Date.now()),
      };
    });
  }

  /** Liste les fichiers `DeltaSync` en fusionnant `writable_file_v1:*` et excluant `backup_*.zip` (Règles 2 & 5). */
  async listFiles(prefix: string, signal?: AbortSignal): Promise<readonly SyncTransportFileInfo[]> {
    checkSyncAbort(signal, 'SAF listFiles aborted.');
    const root = await this.resolveRoot(false);
    const clean = typeof prefix === 'string' ? prefix.trim().replace(/\\/g, '/').replace(/^\/+/, '') : '';
    const trimmedDir = clean.replace(/\/+$/, '');
    const dirs = trimmedDir ? normalizeSafRelativePath(trimmedDir).split('/') : [];

    const byPath = new Map<string, SyncTransportFileInfo>();
    const targetDir = dirs.length > 0 ? await this.resolveSubdir(root, dirs, false) : root;

    if (targetDir && typeof targetDir.entries === 'function') {
      let scanned = 0;
      for await (const [name, entry] of targetDir.entries()) {
        scanned += 1;
        if (scanned > MAX_SAF_SCAN_ENTRIES) break;
        checkSyncAbort(signal, 'SAF listFiles aborted.');
        if (entry.kind !== 'file' || isIgnoredScanFilename(name)) continue;
        const fullPath = trimmedDir ? `${trimmedDir}/${name}` : name;
        const file = await entry.getFile().catch(() => null);
        if (!file) continue;
        byPath.set(fullPath, {
          path: fullPath,
          byteSize: file.size,
          etag: computeWeakEtag(file.size, file.lastModified),
          updatedAtMs: file.lastModified,
        });
      }
    }

    for (const [ovPath, ovHandle] of this.writableOverrides.entries()) {
      const matchesPrefix = !trimmedDir || ovPath === trimmedDir || ovPath.startsWith(`${trimmedDir}/`);
      if (!matchesPrefix || byPath.has(ovPath)) continue;
      const baseName = ovPath.split('/').pop() ?? ovPath;
      if (isIgnoredScanFilename(baseName)) continue;
      const file = await ovHandle.getFile().catch(() => null);
      if (!file) continue;
      byPath.set(ovPath, {
        path: ovPath,
        byteSize: file.size,
        etag: computeWeakEtag(file.size, file.lastModified),
        updatedAtMs: file.lastModified,
      });
    }

    return Array.from(byPath.values()).sort((a, b) => a.path.localeCompare(b.path));
  }

  async deleteFile(path: string, signal?: AbortSignal): Promise<void> {
    checkSyncAbort(signal, 'SAF deleteFile aborted.');
    const { dirs, filename, normalized } = splitSafRelativePath(path);
    await this.withPathLock(normalized, async () => {
      const root = await this.resolveRoot(true);
      await this.deleteOverrideHandle(root, normalized);
      const parentDir = await this.resolveSubdir(root, dirs, false);
      if (!parentDir || typeof parentDir.removeEntry !== 'function') return;
      try {
        await parentDir.removeEntry(filename);
      } catch (err) {
        if (isNotFoundError(err) || isAndroidSafWriteBlockedError(err)) return;
        throw err;
      }
    });
  }

  async writeMediaFile(filename: string, bytes: Uint8Array, signal?: AbortSignal): Promise<SafMediaWriteResult> {
    checkSyncAbort(signal, 'SAF writeMediaFile aborted.');
    return this.withPathLock(`media:${filename}`, async () => {
      const res = await writeSafMediaFile(await this.resolveRoot(true), filename, bytes);
      this.lastMediaFallbackActive = res.fallbackRequired;
      return res;
    });
  }

  async readMediaFile(filename: string, signal?: AbortSignal): Promise<Uint8Array | null> {
    checkSyncAbort(signal, 'SAF readMediaFile aborted.');
    return readSafMediaFile(await this.resolveRoot(false), filename);
  }

  async writeBackupZipToVirtualRoot(
    safeZip: string,
    bytes: Uint8Array,
    signal?: AbortSignal
  ): Promise<SafFileHandleLike> {
    checkSyncAbort(signal, 'SAF writeBackupZipToVirtualRoot aborted.');
    return writeBackupZipToVirtualRootHelper(this.buildRecoveryContext(await this.resolveRoot(true)), safeZip, bytes);
  }

  async writeBackupZip(filename: string, bytes: Uint8Array, signal?: AbortSignal): Promise<SafBackupFileMeta> {
    checkSyncAbort(signal, 'SAF writeBackupZip aborted.');
    return this.withPathLock(`backup:${filename}`, async () => {
      return writeSafBackupZip(this.buildRecoveryContext(await this.resolveRoot(true)), filename, bytes);
    });
  }

  async listBackups(signal?: AbortSignal): Promise<readonly SafBackupFileMeta[]> {
    checkSyncAbort(signal, 'SAF listBackups aborted.');
    return listSafBackups(this.buildRecoveryContext(await this.resolveRoot(false)), signal);
  }

  async readBackupZip(filename: string, signal?: AbortSignal): Promise<Uint8Array | null> {
    checkSyncAbort(signal, 'SAF readBackupZip aborted.');
    return readSafBackupZip(this.buildRecoveryContext(await this.resolveRoot(false)), filename);
  }

  async deleteBackupZip(filename: string, signal?: AbortSignal): Promise<boolean> {
    checkSyncAbort(signal, 'SAF deleteBackupZip aborted.');
    return this.withPathLock(`backup:${filename}`, async () => {
      return deleteSafBackupZip(this.buildRecoveryContext(await this.resolveRoot(true)), filename);
    });
  }

  async writeCsvFile(
    filename: string,
    csvContent: string | Uint8Array,
    preferredSubdir?: string
  ): Promise<{ readonly savedInRootFallback: boolean; readonly handle: SafFileHandleLike }> {
    return writeSafCompatibleCsvFile(await this.resolveRoot(true), filename, csvContent, {
      preferredSubdir,
      host: this.host,
    });
  }
}
