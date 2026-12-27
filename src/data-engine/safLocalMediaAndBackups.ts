/**
 * @file src/data-engine/safLocalMediaAndBackups.ts
 * @description Règle SAF 3 (reprise `.bak`/`removeEntry`/`showSaveFilePicker`), Règle 4 (`medias/`
 *   protégés) et Règle 5 (`backups/` + repli `writeBackupZipToVirtualRoot` + CSV UTF-8 BOM, lot `4.1d.2`).
 *   Compatible `tsconfig.worker.json` (zéro `window`, zéro `document`, zéro `localStorage`).
 */

import { DELTA_SYNC_MEDIAS_DIR, SyncTransportError } from './deltaSyncTypes.ts';
import {
  hasActiveSafGesture,
  isAndroidSafWriteBlockedError,
  isNotFoundError,
  isTransientFsaLockError,
  MAX_SAF_SCAN_ENTRIES,
  normalizeSafRelativePath,
  readSafCompatibleBytes,
  VALID_BACKUP_FILENAME_REGEX,
  VALID_MEDIA_FILENAME_REGEX,
  writeBytesToSafHandle,
  type SafDirectoryHandleLike,
  type SafFileHandleLike,
  type SafGestureSessionState,
  type SafHostAdapter,
} from './safLocalHelpers.ts';

export const SAF_BACKUPS_SUBDIR = 'backups';

export interface SafMediaWriteResult {
  readonly file: string;
  readonly byteSize: number;
  readonly writtenToSaf: boolean;
  readonly fallbackRequired: boolean;
  readonly skippedExisting: boolean;
}

export interface SafBackupFileMeta {
  readonly file: string;
  readonly byteSize: number;
  readonly mtimeMs: number;
  readonly savedInRootFallback?: boolean;
}

export interface SafRecoveryContext {
  readonly root: SafDirectoryHandleLike;
  readonly host?: SafHostAdapter;
  readonly gestureState: SafGestureSessionState;
  readonly writeRetryCount: number;
  readonly writeRetryDelayMs: number;
  readonly writableOverrides: ReadonlyMap<string, SafFileHandleLike>;
  withPathLock<R>(lockKey: string, op: () => Promise<R>): Promise<R>;
  getOverrideHandle(root: SafDirectoryHandleLike, path: string): Promise<SafFileHandleLike | null>;
  saveOverrideHandle(root: SafDirectoryHandleLike, path: string, handle: SafFileHandleLike): Promise<void>;
  deleteOverrideHandle(root: SafDirectoryHandleLike, path: string): Promise<void>;
}

function assertValidBackupFilename(filename: string): string {
  const trimmed = typeof filename === 'string' ? filename.trim() : '';
  if (!VALID_BACKUP_FILENAME_REGEX.test(trimmed)) {
    throw new SyncTransportError('IO_ERROR', `Invalid backup archive filename: "${trimmed}"`);
  }
  return trimmed;
}

function assertValidMediaFilename(filename: string): string {
  const trimmed = typeof filename === 'string' ? filename.trim() : '';
  if (!VALID_MEDIA_FILENAME_REGEX.test(trimmed)) {
    throw new SyncTransportError('IO_ERROR', `Invalid media filename: "${trimmed}"`);
  }
  return trimmed;
}

function buildPickerTypesForPath(path: string): Array<{
  readonly description: string;
  readonly accept: Record<string, readonly string[]>;
}> {
  const lower = path.toLowerCase();
  if (lower.endsWith('.zip')) return [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }];
  if (lower.endsWith('.pack')) {
    return [{ description: 'DeltaSync Pack', accept: { 'application/octet-stream': ['.pack'] } }];
  }
  if (lower.endsWith('.jsonl')) {
    return [{ description: 'DeltaSync JSONL', accept: { 'application/x-ndjson': ['.jsonl'] } }];
  }
  return [{ description: 'JSON', accept: { 'application/json': ['.json'] } }];
}

async function delayMs(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Règle SAF 3 : bascule `showSaveFilePicker({ startIn: root })` + persistance `writable_file_v1:*`. */
export async function pickSaveHandleWithFallback(
  ctx: SafRecoveryContext,
  normalizedPath: string,
  suggestedName: string,
  bytes: Uint8Array
): Promise<SafFileHandleLike> {
  const savePicker = ctx.host?.showSaveFilePicker;
  if (typeof savePicker !== 'function') {
    throw new SyncTransportError(
      'IO_ERROR',
      `SAF write blocked for "${normalizedPath}" and showSaveFilePicker is unavailable.`
    );
  }
  if (!hasActiveSafGesture(ctx.gestureState, ctx.host)) {
    throw new SyncTransportError(
      'AUTH_EXPIRED',
      `User gesture required to persist SAF handle for "${normalizedPath}".`
    );
  }
  return ctx.withPathLock('__saf_interactive_save_picker__', async () => {
    const existing = await ctx.getOverrideHandle(ctx.root, normalizedPath);
    if (existing) {
      await writeBytesToSafHandle(existing, bytes);
      return existing;
    }
    let picked: SafFileHandleLike;
    try {
      picked = await savePicker({
        id: 'cami_carmalin_saf_save',
        suggestedName,
        startIn: ctx.root,
        types: buildPickerTypesForPath(suggestedName),
      });
    } catch (err) {
      const name = err && typeof err === 'object' ? String((err as { name?: unknown }).name ?? '') : '';
      if (err instanceof TypeError || name === 'NotSupportedError' || name === 'InvalidArgumentError') {
        picked = await savePicker({ suggestedName });
      } else if (name === 'AbortError' || name === 'NotAllowedError' || name === 'SecurityError') {
        throw new SyncTransportError('AUTH_EXPIRED', 'SAF save picker cancelled or blocked.');
      } else {
        throw err;
      }
    }
    await writeBytesToSafHandle(picked, bytes);
    await ctx.saveOverrideHandle(ctx.root, normalizedPath, picked);
    return picked;
  });
}

/** Règle SAF 3 : `.bak` ➔ test `typeof dir.removeEntry === 'function'` ➔ suppression/recréation ➔ picker. */
export async function writeFileWithSafRecovery(
  ctx: SafRecoveryContext,
  parentDir: SafDirectoryHandleLike,
  filename: string,
  normalizedPath: string,
  bytes: Uint8Array
): Promise<SafFileHandleLike> {
  let existedBefore = false;
  let existingBytes: Uint8Array | null = null;
  try {
    const probe = await parentDir.getFileHandle(filename, { create: false });
    existedBefore = true;
    const probeFile = await probe.getFile().catch(() => null);
    if (probeFile && probeFile.size > 0) {
      existingBytes = await readSafCompatibleBytes(probeFile).catch(() => null);
    }
  } catch {
    existedBefore = false;
    existingBytes = null;
  }

  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= ctx.writeRetryCount; attempt++) {
    try {
      const fh = await parentDir.getFileHandle(filename, { create: true });
      await writeBytesToSafHandle(fh, bytes);
      return fh;
    } catch (err) {
      lastErr = err;
      if (attempt < ctx.writeRetryCount && isTransientFsaLockError(err)) {
        await delayMs(ctx.writeRetryDelayMs * (attempt + 1));
        continue;
      }
      break;
    }
  }

  if (!isAndroidSafWriteBlockedError(lastErr)) throw lastErr;

  let stagedBak = false;
  if (existingBytes && existingBytes.byteLength > 0) {
    try {
      const bakFh = await parentDir.getFileHandle(`${filename}.bak`, { create: true });
      await writeBytesToSafHandle(bakFh, existingBytes);
      stagedBak = true;
    } catch {
      stagedBak = false;
    }
  }

  if (existedBefore && typeof parentDir.removeEntry === 'function' && (existingBytes === null || stagedBak)) {
    try {
      await parentDir.removeEntry(filename);
      const freshFh = await parentDir.getFileHandle(filename, { create: true });
      await writeBytesToSafHandle(freshFh, bytes);
      return freshFh;
    } catch (recreateErr) {
      if (!isAndroidSafWriteBlockedError(recreateErr) && !isNotFoundError(recreateErr)) {
        throw recreateErr;
      }
    }
  } else if (!existedBefore && typeof parentDir.removeEntry === 'function') {
    await parentDir.removeEntry(filename).catch(() => {});
  }

  return pickSaveHandleWithFallback(ctx, normalizedPath, filename, bytes);
}

/** Règle SAF 4 : écrit un média dans `medias/` sans jamais interrompre la synchro sur blocage SAF. */
export async function writeSafMediaFile(
  root: SafDirectoryHandleLike,
  filename: string,
  bytes: Uint8Array
): Promise<SafMediaWriteResult> {
  const safeMedia = assertValidMediaFilename(filename);
  try {
    const mediasDir = await root.getDirectoryHandle(DELTA_SYNC_MEDIAS_DIR, { create: true });
    try {
      const existing = await mediasDir.getFileHandle(safeMedia, { create: false });
      const existingFile = await existing.getFile().catch(() => null);
      if (existingFile && existingFile.size > 0) {
        return {
          file: safeMedia,
          byteSize: existingFile.size,
          writtenToSaf: true,
          fallbackRequired: false,
          skippedExisting: true,
        };
      }
    } catch {
      // Poursuit la création
    }
    const fh = await mediasDir.getFileHandle(safeMedia, { create: true });
    try {
      await writeBytesToSafHandle(fh, bytes);
    } catch (writeErr) {
      if (isAndroidSafWriteBlockedError(writeErr) && typeof mediasDir.removeEntry === 'function') {
        await mediasDir.removeEntry(safeMedia).catch(() => {});
        const freshFh = await mediasDir.getFileHandle(safeMedia, { create: true });
        await writeBytesToSafHandle(freshFh, bytes);
      } else {
        throw writeErr;
      }
    }
    return {
      file: safeMedia,
      byteSize: bytes.byteLength,
      writtenToSaf: true,
      fallbackRequired: false,
      skippedExisting: false,
    };
  } catch (err) {
    if (isAndroidSafWriteBlockedError(err)) {
      return {
        file: safeMedia,
        byteSize: bytes.byteLength,
        writtenToSaf: false,
        fallbackRequired: true,
        skippedExisting: false,
      };
    }
    throw err;
  }
}

export async function readSafMediaFile(root: SafDirectoryHandleLike, filename: string): Promise<Uint8Array | null> {
  const safeMedia = assertValidMediaFilename(filename);
  try {
    const mediasDir = await root.getDirectoryHandle(DELTA_SYNC_MEDIAS_DIR, { create: false });
    const fh = await mediasDir.getFileHandle(safeMedia, { create: false });
    const file = await fh.getFile();
    if (file.size <= 0) return null;
    return await readSafCompatibleBytes(file);
  } catch (err) {
    if (isNotFoundError(err) || isAndroidSafWriteBlockedError(err)) return null;
    throw err;
  }
}

/** Règle SAF 5 : écrit `backup_*.zip` directement à la racine du dossier virtuel. */
export async function writeBackupZipToVirtualRootHelper(
  ctx: SafRecoveryContext,
  safeZip: string,
  bytes: Uint8Array
): Promise<SafFileHandleLike> {
  const validZip = assertValidBackupFilename(safeZip);
  const savedOverride = await ctx.getOverrideHandle(ctx.root, validZip);
  if (savedOverride) {
    try {
      await writeBytesToSafHandle(savedOverride, bytes);
      return savedOverride;
    } catch {
      await ctx.deleteOverrideHandle(ctx.root, validZip);
    }
  }
  return writeFileWithSafRecovery(ctx, ctx.root, validZip, validZip, bytes);
}

/** Règle SAF 5 : écrit `backups/backup_*.zip` avec repli automatique à la racine virtuelle. */
export async function writeSafBackupZip(
  ctx: SafRecoveryContext,
  filename: string,
  bytes: Uint8Array
): Promise<SafBackupFileMeta> {
  const safeZip = assertValidBackupFilename(filename);
  if (bytes.byteLength === 0) {
    throw new SyncTransportError('IO_ERROR', `Empty backup archive "${safeZip}".`);
  }
  try {
    const backupsDir = await ctx.root.getDirectoryHandle(SAF_BACKUPS_SUBDIR, { create: true });
    let activeFh = await backupsDir.getFileHandle(safeZip, { create: true });
    try {
      await writeBytesToSafHandle(activeFh, bytes);
    } catch (subErr) {
      if (isAndroidSafWriteBlockedError(subErr) && typeof backupsDir.removeEntry === 'function') {
        await backupsDir.removeEntry(safeZip).catch(() => {});
        const freshFh = await backupsDir.getFileHandle(safeZip, { create: true });
        await writeBytesToSafHandle(freshFh, bytes);
        activeFh = freshFh;
      } else {
        throw subErr;
      }
    }
    const saved = await activeFh.getFile().catch(() => null);
    return {
      file: safeZip,
      byteSize: saved && saved.size > 0 ? saved.size : bytes.byteLength,
      mtimeMs: saved?.lastModified ?? Date.now(),
      savedInRootFallback: false,
    };
  } catch (backupErr) {
    if (!isAndroidSafWriteBlockedError(backupErr)) throw backupErr;
    const rootHandle = await writeBackupZipToVirtualRootHelper(ctx, safeZip, bytes);
    const saved = await rootHandle.getFile().catch(() => null);
    return {
      file: safeZip,
      byteSize: saved && saved.size > 0 ? saved.size : bytes.byteLength,
      mtimeMs: saved?.lastModified ?? Date.now(),
      savedInRootFallback: true,
    };
  }
}

export async function listSafBackups(
  ctx: SafRecoveryContext,
  signal?: AbortSignal
): Promise<readonly SafBackupFileMeta[]> {
  const byName = new Map<string, SafBackupFileMeta>();
  const scanDir = async (dir: SafDirectoryHandleLike, inRoot: boolean): Promise<void> => {
    if (typeof dir.entries !== 'function') return;
    let count = 0;
    for await (const [name, entry] of dir.entries()) {
      count += 1;
      if (count > MAX_SAF_SCAN_ENTRIES || signal?.aborted) break;
      if (entry.kind !== 'file' || !VALID_BACKUP_FILENAME_REGEX.test(name)) continue;
      const file = await entry.getFile().catch(() => null);
      if (!file || file.size <= 0) continue;
      byName.set(name, {
        file: name,
        byteSize: file.size,
        mtimeMs: file.lastModified,
        savedInRootFallback: inRoot,
      });
    }
  };

  await scanDir(ctx.root, true);
  for (const [ovName, ovHandle] of ctx.writableOverrides.entries()) {
    if (!VALID_BACKUP_FILENAME_REGEX.test(ovName) || byName.has(ovName)) continue;
    const file = await ovHandle.getFile().catch(() => null);
    if (!file || file.size <= 0) continue;
    byName.set(ovName, {
      file: ovName,
      byteSize: file.size,
      mtimeMs: file.lastModified,
      savedInRootFallback: true,
    });
  }
  const backupsDir = await ctx.root.getDirectoryHandle(SAF_BACKUPS_SUBDIR, { create: false }).catch(() => null);
  if (backupsDir) await scanDir(backupsDir, false);
  return Array.from(byName.values()).sort((a, b) => b.mtimeMs - a.mtimeMs || b.file.localeCompare(a.file));
}

export async function readSafBackupZip(ctx: SafRecoveryContext, filename: string): Promise<Uint8Array | null> {
  const safeZip = assertValidBackupFilename(filename);
  const backupsDir = await ctx.root.getDirectoryHandle(SAF_BACKUPS_SUBDIR, { create: false }).catch(() => null);
  if (backupsDir) {
    try {
      const fh = await backupsDir.getFileHandle(safeZip, { create: false });
      return await readSafCompatibleBytes(await fh.getFile());
    } catch (err) {
      if (!isNotFoundError(err) && !isAndroidSafWriteBlockedError(err)) throw err;
    }
  }
  const override = await ctx.getOverrideHandle(ctx.root, safeZip);
  if (override) {
    try {
      return await readSafCompatibleBytes(await override.getFile());
    } catch {
      // Poursuit sur la racine
    }
  }
  try {
    const fh = await ctx.root.getFileHandle(safeZip, { create: false });
    return await readSafCompatibleBytes(await fh.getFile());
  } catch (err) {
    if (isNotFoundError(err)) return null;
    throw err;
  }
}

export async function deleteSafBackupZip(ctx: SafRecoveryContext, filename: string): Promise<boolean> {
  const safeZip = assertValidBackupFilename(filename);
  let deleted = ctx.writableOverrides.has(safeZip);
  await ctx.deleteOverrideHandle(ctx.root, safeZip);
  if (typeof ctx.root.removeEntry === 'function') {
    try {
      await ctx.root.removeEntry(safeZip);
      deleted = true;
    } catch (err) {
      if (!isNotFoundError(err) && !isAndroidSafWriteBlockedError(err)) throw err;
    }
  }
  const backupsDir = await ctx.root.getDirectoryHandle(SAF_BACKUPS_SUBDIR, { create: false }).catch(() => null);
  if (backupsDir && typeof backupsDir.removeEntry === 'function') {
    try {
      await backupsDir.removeEntry(safeZip);
      deleted = true;
    } catch (err) {
      if (!isNotFoundError(err) && !isAndroidSafWriteBlockedError(err)) throw err;
    }
  }
  return deleted;
}

function ensureCsvUtf8Bom(csvContent: string | Uint8Array): string | Uint8Array {
  if (typeof csvContent === 'string') {
    return csvContent.startsWith('\uFEFF') ? csvContent : `\uFEFF${csvContent}`;
  }
  if (csvContent.byteLength >= 3 && csvContent[0] === 0xef && csvContent[1] === 0xbb && csvContent[2] === 0xbf) {
    return csvContent;
  }
  const prefixed = new Uint8Array(csvContent.byteLength + 3);
  prefixed.set([0xef, 0xbb, 0xbf], 0);
  prefixed.set(csvContent, 3);
  return prefixed;
}

async function writeCsvInDirOrPicker(
  dirHandle: SafDirectoryHandleLike,
  filename: string,
  payload: Uint8Array | string,
  rootForPicker: SafDirectoryHandleLike,
  host?: SafHostAdapter
): Promise<SafFileHandleLike> {
  try {
    const fh = await dirHandle.getFileHandle(filename, { create: true });
    await writeBytesToSafHandle(fh, payload);
    return fh;
  } catch (err) {
    if (!isAndroidSafWriteBlockedError(err)) throw err;
    if (typeof dirHandle.removeEntry === 'function') {
      try {
        await dirHandle.removeEntry(filename);
        const freshFh = await dirHandle.getFileHandle(filename, { create: true });
        await writeBytesToSafHandle(freshFh, payload);
        return freshFh;
      } catch {
        // Poursuit vers showSaveFilePicker
      }
    }
    if (typeof host?.showSaveFilePicker === 'function') {
      const picked = await host.showSaveFilePicker({
        id: 'cami_saf_csv_save',
        suggestedName: filename,
        startIn: rootForPicker,
        types: [{ description: 'CSV', accept: { 'text/csv': ['.csv'] } }],
      });
      await writeBytesToSafHandle(picked, payload);
      return picked;
    }
    throw err;
  }
}

/** Règle SAF 5 : écrit un `.csv` UTF-8 BOM avec repli racine si le sous-dossier est bloqué. */
export async function writeSafCompatibleCsvFile(
  dirHandle: SafDirectoryHandleLike,
  filename: string,
  csvContent: string | Uint8Array,
  options?: { readonly preferredSubdir?: string; readonly host?: SafHostAdapter }
): Promise<{ readonly savedInRootFallback: boolean; readonly handle: SafFileHandleLike }> {
  const safeName = normalizeSafRelativePath(filename);
  const payload = ensureCsvUtf8Bom(csvContent);
  const subdir = options?.preferredSubdir?.trim();
  if (subdir) {
    try {
      const subDir = await dirHandle.getDirectoryHandle(subdir, { create: true });
      const handle = await writeCsvInDirOrPicker(subDir, safeName, payload, dirHandle, options?.host);
      return { savedInRootFallback: false, handle };
    } catch (err) {
      if (!isAndroidSafWriteBlockedError(err)) throw err;
      const handle = await writeCsvInDirOrPicker(dirHandle, safeName, payload, dirHandle, options?.host);
      return { savedInRootFallback: true, handle };
    }
  }
  const handle = await writeCsvInDirOrPicker(dirHandle, safeName, payload, dirHandle, options?.host);
  return { savedInRootFallback: false, handle };
}
