/**
 * @file src/data-engine/safLocalHelpers.ts
 * @description Primitives W3C FSA & Android SAF (règles `REGLES_CONCEPTION_DEV.md §5.1`, lot `4.1d.2`) :
 *   interfaces injectables, lecture `FileReader` (`content://`), ouverture écriture en 3 tentatives,
 *   capture synchrone du geste utilisateur et clés IndexedDB `writable_file_v1:<folderKey>:<filename>`.
 *   Compatible `tsconfig.worker.json` (zéro `window`, zéro `document`, zéro `localStorage`).
 */

export const DEFAULT_SAF_ROOT_FOLDER_NAME = 'Cami-le-Carmalin';
export const STORE_FSA_HANDLES = 'fsa_handles';
export const PRIMARY_SAF_DIR_HANDLE_KEY = 'primary_agenda_dir';
export const WRITABLE_FILE_HANDLE_PREFIX = 'writable_file_v1:';
export const VALID_BACKUP_FILENAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,139}\.zip$/i;
export const VALID_MEDIA_FILENAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,160}$/;
export const MAX_SAF_SCAN_ENTRIES = 10_000;
export const MAX_SAF_PATH_SEGMENTS = 16;
export const DEFAULT_SAF_GESTURE_WINDOW_MS = 12_000;

export type SafPermissionMode = 'read' | 'readwrite';
export type SafPermissionState = 'granted' | 'denied' | 'prompt';

export interface SafWritableFileStreamLike {
  write(data: Uint8Array | ArrayBuffer | string): Promise<void>;
  close(): Promise<void>;
  abort?(): Promise<void>;
}

export interface SafFileLike {
  readonly size: number;
  readonly lastModified: number;
  readonly name?: string;
  arrayBuffer?(): Promise<ArrayBuffer>;
  text?(): Promise<string>;
}

export interface SafFileHandleLike {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<SafFileLike>;
  createWritable(options?: {
    keepExistingData?: boolean;
    mode?: 'exclusive' | 'siloed';
  }): Promise<SafWritableFileStreamLike>;
  queryPermission?(options?: { mode?: SafPermissionMode }): Promise<SafPermissionState>;
  requestPermission?(options?: { mode?: SafPermissionMode }): Promise<SafPermissionState>;
}

export type SafDirectoryEntryLike = SafFileHandleLike | SafDirectoryHandleLike;

export interface SafDirectoryHandleLike {
  readonly kind: 'directory';
  readonly name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<SafFileHandleLike>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<SafDirectoryHandleLike>;
  removeEntry?(name: string, options?: { recursive?: boolean }): Promise<void>;
  entries?(): AsyncIterable<[string, SafDirectoryEntryLike]>;
  queryPermission?(options?: { mode?: SafPermissionMode }): Promise<SafPermissionState>;
  requestPermission?(options?: { mode?: SafPermissionMode }): Promise<SafPermissionState>;
}

export interface SafSaveFilePickerOptions {
  readonly id?: string;
  readonly suggestedName?: string;
  readonly startIn?: SafDirectoryHandleLike | string;
  readonly types?: readonly { readonly description?: string; readonly accept: Record<string, readonly string[]> }[];
}

export interface SafDirectoryPickerOptions {
  readonly id?: string;
  readonly mode?: SafPermissionMode;
  readonly startIn?: SafDirectoryHandleLike | string;
}

export interface SafHostAdapter {
  showDirectoryPicker?(options?: SafDirectoryPickerOptions): Promise<SafDirectoryHandleLike>;
  showSaveFilePicker?(options?: SafSaveFilePickerOptions): Promise<SafFileHandleLike>;
  isUserActivationActive?(): boolean;
  now?(): number;
}

export interface SafIdbHandleStore {
  getFsaHandle(handleId: string): Promise<SafDirectoryHandleLike | null>;
  putFsaHandle(handleId: string, handle: SafDirectoryHandleLike): Promise<void>;
  deleteFsaHandle(handleId: string): Promise<void>;
  getFsaFileHandle(handleId: string): Promise<SafFileHandleLike | null>;
  putFsaFileHandle(handleId: string, handle: SafFileHandleLike): Promise<void>;
  deleteFsaFileHandle(handleId: string): Promise<void>;
  listFsaFileHandlesByPrefix(prefix: string): Promise<Array<{ key: string; handle: SafFileHandleLike }>>;
}

export interface SafGestureSessionState {
  manualGestureUntilMs: number;
  sessionAuthorizedReadWrite: boolean;
  degradedSessionDismissed: boolean;
  lastPermissionDenied: boolean;
}

export interface SafOverridesHydrationState {
  hydratedPrefix: string | null;
}

export function createSafGestureSessionState(): SafGestureSessionState {
  return {
    manualGestureUntilMs: 0,
    sessionAuthorizedReadWrite: false,
    degradedSessionDismissed: false,
    lastPermissionDenied: false,
  };
}

export function createInMemorySafHandleStore(): SafIdbHandleStore {
  const dirs = new Map<string, SafDirectoryHandleLike>();
  const files = new Map<string, SafFileHandleLike>();
  return {
    async getFsaHandle(id) {
      return dirs.get(id) ?? null;
    },
    async putFsaHandle(id, handle) {
      dirs.set(id, handle);
    },
    async deleteFsaHandle(id) {
      dirs.delete(id);
    },
    async getFsaFileHandle(id) {
      return files.get(id) ?? null;
    },
    async putFsaFileHandle(id, handle) {
      files.set(id, handle);
    },
    async deleteFsaFileHandle(id) {
      files.delete(id);
    },
    async listFsaFileHandlesByPrefix(prefix) {
      const out: Array<{ key: string; handle: SafFileHandleLike }> = [];
      for (const [key, handle] of files.entries()) {
        if (key.startsWith(prefix)) out.push({ key, handle });
      }
      return out;
    },
  };
}

export function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.buffer instanceof ArrayBuffer && bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; code?: unknown };
  return String(e.name ?? '') === 'NotFoundError' || String(e.code ?? '') === 'NOT_FOUND';
}

export function isAndroidSafWriteBlockedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; code?: unknown; message?: unknown };
  const name = String(e.name ?? '');
  const code = String(e.code ?? '');
  const msg = String(e.message ?? '').toLowerCase();
  if (
    code === 'FSA_WRITE_NOT_SUPPORTED' ||
    name === 'NoModificationAllowedError' ||
    name === 'InvalidModificationError' ||
    name === 'NotAllowedError' ||
    name === 'SecurityError'
  ) {
    return true;
  }
  return (
    msg.includes('read-only') ||
    msg.includes('readonly') ||
    msg.includes('cannot write') ||
    msg.includes('modification is not allowed') ||
    msg.includes('permission denied') ||
    msg.includes('fsa_write_not_supported')
  );
}

export function isTransientFsaLockError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  if (isAndroidSafWriteBlockedError(err) || isNotFoundError(err)) return false;
  const e = err as { name?: unknown; message?: unknown };
  const name = String(e.name ?? '');
  if (name === 'TypeMismatchError') return false;
  if (name === 'InvalidStateError' || name === 'AbortError' || name === 'NotReadableError' || name === 'UnknownError') {
    return true;
  }
  const msg = String(e.message ?? '').toLowerCase();
  return (
    msg.includes('lock') ||
    msg.includes('busy') ||
    msg.includes('in use') ||
    msg.includes('sharing violation') ||
    msg.includes('used by another process') ||
    msg.includes('temporar')
  );
}

export function normalizeSafRelativePath(rawPath: string): string {
  const cleaned = typeof rawPath === 'string' ? rawPath.trim().replace(/\\/g, '/') : '';
  if (!cleaned || cleaned.startsWith('/') || /^[a-zA-Z]:/.test(cleaned)) {
    throw new Error(`Invalid relative SAF path: "${String(rawPath)}"`);
  }
  const parts = cleaned.split('/').filter((seg) => seg.length > 0);
  if (parts.length === 0 || parts.length > MAX_SAF_PATH_SEGMENTS) {
    throw new Error(`SAF path out of bounds: "${String(rawPath)}"`);
  }
  for (const seg of parts) {
    if (seg === '.' || seg === '..' || /[\u0000-\u001f<>:"|?*]/.test(seg)) {
      throw new Error(`Forbidden SAF path segment: "${seg}"`);
    }
  }
  return parts.join('/');
}

export function splitSafRelativePath(rawPath: string): {
  readonly dirs: readonly string[];
  readonly filename: string;
  readonly normalized: string;
} {
  const normalized = normalizeSafRelativePath(rawPath);
  const segments = normalized.split('/');
  return { dirs: segments.slice(0, -1), filename: segments[segments.length - 1], normalized };
}

/** Règle SAF 2 : lecture binaire avec repli `FileReader` pour flux pipe `content://`. */
export async function readSafCompatibleBytes(blob: SafFileLike | Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    try {
      return new Uint8Array(await blob.arrayBuffer());
    } catch {
      // Repli FileReader ci-dessous
    }
  }
  if (typeof FileReader !== 'undefined') {
    return await new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = reader.result;
        resolve(res instanceof ArrayBuffer ? new Uint8Array(res) : new Uint8Array(0));
      };
      reader.onerror = () => reject(reader.error ?? new Error('SAF FileReader binary read failed.'));
      reader.readAsArrayBuffer(blob as Blob);
    });
  }
  throw new Error('Unable to read binary stream from SAF file.');
}

/** Règle SAF 2 : lecture UTF-8 avec repli `readSafCompatibleBytes` puis `FileReader.readAsText`. */
export async function readSafCompatibleText(blob: SafFileLike | Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    try {
      return await blob.text();
    } catch {
      // Repli binaire / FileReader
    }
  }
  try {
    return new TextDecoder('utf-8').decode(await readSafCompatibleBytes(blob));
  } catch {
    if (typeof FileReader !== 'undefined') {
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(reader.error ?? new Error('SAF FileReader text read failed.'));
        reader.readAsText(blob as Blob, 'utf-8');
      });
    }
  }
  throw new Error('Unable to read UTF-8 text from SAF file.');
}

/**
 * Règle SAF 3 : ouvre un flux d'écriture en 3 tentatives sans jamais recourir à `.move()` :
 * `{ keepExistingData: false }` ➔ `{ keepExistingData: false, mode: 'siloed' }` ➔ `createWritable()`.
 */
export async function openSafCompatibleWritable(handle: SafFileHandleLike): Promise<SafWritableFileStreamLike> {
  try {
    return await handle.createWritable({ keepExistingData: false });
  } catch (err1) {
    try {
      return await handle.createWritable({ keepExistingData: false, mode: 'siloed' });
    } catch {
      try {
        return await handle.createWritable();
      } catch {
        throw err1;
      }
    }
  }
}

export async function writeBytesToSafHandle(handle: SafFileHandleLike, payload: Uint8Array | string): Promise<void> {
  const writable = await openSafCompatibleWritable(handle);
  const chunk = payload instanceof Uint8Array ? toExactArrayBuffer(payload) : payload;
  let failed = false;
  try {
    await writable.write(chunk);
  } catch (err) {
    failed = true;
    await writable.abort?.().catch(() => {});
    throw err;
  } finally {
    if (!failed) await writable.close();
    else await writable.close().catch(() => {});
  }
}

export function hasActiveSafGesture(state: SafGestureSessionState, host?: SafHostAdapter): boolean {
  const nowMs = host?.now ? host.now() : Date.now();
  return Boolean(host?.isUserActivationActive?.()) || nowMs < state.manualGestureUntilMs;
}

/** Règle SAF 3 : capture synchrone du geste utilisateur avant tout `await`. */
export function prepareFsaUserGestureIfActive(
  state: SafGestureSessionState,
  host?: SafHostAdapter,
  options?: {
    readonly forceManual?: boolean;
    readonly durationMs?: number;
    readonly dirHandle?: SafDirectoryHandleLike | null;
  }
): Promise<boolean> {
  const forceManual = Boolean(options?.forceManual);
  if (forceManual) state.degradedSessionDismissed = false;
  else if (state.degradedSessionDismissed) return Promise.resolve(false);
  if (!forceManual && !host?.isUserActivationActive?.()) {
    return Promise.resolve(state.sessionAuthorizedReadWrite);
  }
  const nowMs = host?.now ? host.now() : Date.now();
  state.manualGestureUntilMs = Math.max(
    state.manualGestureUntilMs,
    nowMs + Math.max(0, options?.durationMs ?? DEFAULT_SAF_GESTURE_WINDOW_MS)
  );
  const liveDir = options?.dirHandle ?? null;
  if (liveDir && !state.sessionAuthorizedReadWrite && typeof liveDir.requestPermission === 'function') {
    return liveDir
      .requestPermission({ mode: 'readwrite' })
      .then((perm) => {
        if (perm === 'granted') {
          state.sessionAuthorizedReadWrite = true;
          state.lastPermissionDenied = false;
          return true;
        }
        if (perm === 'denied') state.lastPermissionDenied = true;
        return false;
      })
      .catch(() => false);
  }
  return Promise.resolve(true);
}

export async function resumeFsaSessionOnUserGesture(
  dirHandle: SafDirectoryHandleLike | null,
  state: SafGestureSessionState,
  host?: SafHostAdapter,
  requestWrite = true
): Promise<boolean> {
  if (!dirHandle) return false;
  state.degradedSessionDismissed = false;
  const nowMs = host?.now ? host.now() : Date.now();
  state.manualGestureUntilMs = Math.max(state.manualGestureUntilMs, nowMs + DEFAULT_SAF_GESTURE_WINDOW_MS);
  if (typeof dirHandle.requestPermission !== 'function') {
    if (requestWrite) state.sessionAuthorizedReadWrite = true;
    return true;
  }
  try {
    const result = await dirHandle.requestPermission({ mode: requestWrite ? 'readwrite' : 'read' });
    if (result === 'granted') {
      if (requestWrite) state.sessionAuthorizedReadWrite = true;
      state.lastPermissionDenied = false;
      return true;
    }
    if (result === 'denied') state.lastPermissionDenied = true;
    return false;
  } catch {
    return false;
  }
}

export function resolveSafFolderKey(root: SafDirectoryHandleLike): string {
  const trimmed = typeof root.name === 'string' ? root.name.trim() : '';
  return trimmed || DEFAULT_SAF_ROOT_FOLDER_NAME;
}

export function buildWritableOverridePrefix(root: SafDirectoryHandleLike): string {
  return `${WRITABLE_FILE_HANDLE_PREFIX}${resolveSafFolderKey(root)}:`;
}

export function buildWritableOverrideKey(root: SafDirectoryHandleLike, relativePath: string): string {
  return `${buildWritableOverridePrefix(root)}${normalizeSafRelativePath(relativePath)}`;
}

export async function listFsaFileHandlesByPrefix(
  idbStore: SafIdbHandleStore,
  prefix: string
): Promise<Array<{ key: string; handle: SafFileHandleLike }>> {
  try {
    const items = await idbStore.listFsaFileHandlesByPrefix(prefix);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

/** Règle SAF 2 & 6 : charge les handles `writable_file_v1:<folderKey>:*` persistés dans IndexedDB. */
export async function ensureWritableOverridesLoaded(
  root: SafDirectoryHandleLike,
  idbStore: SafIdbHandleStore,
  overrides: Map<string, SafFileHandleLike>,
  hydrationState: SafOverridesHydrationState
): Promise<void> {
  const prefix = buildWritableOverridePrefix(root);
  if (hydrationState.hydratedPrefix === prefix) return;
  hydrationState.hydratedPrefix = prefix;
  const persisted = await listFsaFileHandlesByPrefix(idbStore, prefix);
  for (const { key, handle } of persisted) {
    const relPath = key.slice(prefix.length);
    if (relPath && !overrides.has(relPath)) overrides.set(relPath, handle);
  }
}
