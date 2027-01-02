/**
 * @file src/data-engine/googleDriveTransportHelpers.ts
 * @description Constantes, contrats et utilitaires purs (chemins, ETag, `Retry-After`,
 *   multipart, erreurs HTTP, attente annulable `AbortSignal`) pour `googleDriveTransport.ts`
 *   (scission préventive `<= 20 Ko`, lot `4.1d.5`, compatible `tsconfig.worker.json`).
 */

import type { DeltaSyncStatus } from '../contracts/workers.ts';
import {
  DELTA_SYNC_DELTAS_DIR,
  DELTA_SYNC_MEDIAS_DIR,
  DELTA_SYNC_SNAPSHOTS_DIR,
  SyncTransportError,
} from './deltaSyncTypes.ts';

export const DEFAULT_GDRIVE_ROOT_FOLDER_NAME = 'Cami-le-Carmalin';
export const GDRIVE_API_BASE_URL = 'https://www.googleapis.com/drive/v3';
export const GDRIVE_UPLOAD_BASE_URL = 'https://www.googleapis.com/upload/drive/v3';
export const GDRIVE_FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';
export const DEFAULT_GDRIVE_PAGE_SIZE = 100;
export const DEFAULT_GDRIVE_MAX_PAGES = 50;
export const DEFAULT_GDRIVE_MAX_RETRIES = 3;
export const DEFAULT_GDRIVE_BASE_RETRY_DELAY_MS = 250;
export const DEFAULT_GDRIVE_MAX_RETRY_DELAY_MS = 15_000;
export const DRIVE_FILE_FIELDS = 'id,name,size,modifiedTime,md5Checksum,version';

export const GDRIVE_STANDARD_SUBFOLDERS = [
  DELTA_SYNC_SNAPSHOTS_DIR,
  DELTA_SYNC_DELTAS_DIR,
  DELTA_SYNC_MEDIAS_DIR,
] as const;

const textEncoder = new TextEncoder();

/** Contrat minimal satisfait par `GoogleDriveAuthSession` pour le transport REST. */
export interface GoogleDriveAuthSessionLike {
  getValidAccessToken(signal?: AbortSignal): Promise<string | null>;
  notifyHttpAuthFailure(statusCode: 401 | 403, errorCode?: string): Promise<DeltaSyncStatus>;
  refreshSilently?(options?: {
    readonly reason?: 'proactive_timer' | 'wake_up' | 'on_demand';
    readonly force?: boolean;
    readonly signal?: AbortSignal;
  }): Promise<boolean>;
}

/** Options de construction de `GoogleDriveSyncTransport`. */
export interface GoogleDriveTransportOptions {
  readonly authSession: GoogleDriveAuthSessionLike;
  readonly rootFolderName?: string;
  readonly rootFolderId?: string;
  readonly transportId?: string;
  readonly fetchImpl?: typeof fetch;
  readonly apiBaseUrl?: string;
  readonly uploadBaseUrl?: string;
  readonly pageSize?: number;
  readonly maxPages?: number;
  readonly maxRetries?: number;
  readonly baseRetryDelayMs?: number;
  readonly maxRetryDelayMs?: number;
  readonly now?: () => number;
  readonly sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export interface DriveFileMeta {
  readonly id: string;
  readonly name: string;
  readonly size?: string | number;
  readonly modifiedTime?: string;
  readonly md5Checksum?: string;
  readonly version?: string;
  readonly etag?: string;
}

export interface DriveListResponse {
  readonly files?: readonly DriveFileMeta[];
  readonly nextPageToken?: string;
}

export function createDriveAbortedError(message: string): SyncTransportError {
  const err = new SyncTransportError('ABORTED', message);
  err.name = 'AbortError';
  return err;
}

export function assertDriveNotAborted(signal: AbortSignal | undefined, message: string): void {
  if (signal?.aborted) {
    throw createDriveAbortedError(message);
  }
}

export function isDriveAbortLikeError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

export function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function validateDriveSegments(rawPath: string, allowEmpty: boolean): string[] {
  const raw = typeof rawPath === 'string' ? rawPath.trim() : '';
  const cleaned = raw.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
  if (!cleaned) {
    if (allowEmpty) return [];
    throw new SyncTransportError('IO_ERROR', 'Chemin Google Drive vide invalide.');
  }
  const parts = cleaned.split('/').filter((seg) => seg.length > 0);
  for (const seg of parts) {
    if (seg === '.' || seg === '..' || /[\r\n\0]/.test(seg)) {
      throw new SyncTransportError('IO_ERROR', `Chemin Google Drive interdit : "${rawPath}".`);
    }
  }
  return parts;
}

export function splitDrivePath(rawPath: string): {
  readonly folders: readonly string[];
  readonly fileName: string;
  readonly normalizedPath: string;
} {
  const parts = validateDriveSegments(rawPath, false);
  const fileName = parts[parts.length - 1];
  const folders = parts.slice(0, -1);
  return { folders, fileName, normalizedPath: parts.join('/') };
}

const SYNTHETIC_DRIVE_ETAG_RE = /^(?:W\/)?"?(?:v|md5|m):[^"]+"?$/i;

export function normalizeEtagHeader(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Indique si un ETag est un marqueur synthétique local (`"v:..."`, `"md5:..."`, `"m:..."`). */
export function isSyntheticDriveEtag(etag: string | null | undefined): boolean {
  const normalized = normalizeEtagHeader(etag);
  return normalized !== null && SYNTHETIC_DRIVE_ETAG_RE.test(normalized);
}

/** Retourne un vrai ETag HTTP utilisable en en-tête `If-Match`, ou `null` pour tout ETag synthétique. */
export function toHttpIfMatchEtag(raw: string | null | undefined): string | null {
  const normalized = normalizeEtagHeader(raw);
  if (!normalized || isSyntheticDriveEtag(normalized)) return null;
  return normalized;
}

export function extractDriveMetaEtag(meta: DriveFileMeta | null | undefined): string | null {
  if (!meta) return null;
  const explicit = normalizeEtagHeader(meta.etag);
  if (explicit) return explicit;
  if (meta.version) return `"v:${meta.version}"`;
  if (meta.md5Checksum) return `"md5:${meta.md5Checksum}"`;
  if (meta.modifiedTime) return `"m:${meta.modifiedTime}"`;
  return null;
}

export function parseDriveByteSize(raw: string | number | undefined): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) return Math.trunc(raw);
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) return Math.trunc(parsed);
  }
  return 0;
}

export function parseDriveUpdatedAtMs(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function parseDriveRetryAfterMs(
  headerValue: string | null,
  nowMs: number,
  maxMs: number
): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (!trimmed) return null;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(maxMs, Math.max(0, Math.round(seconds * 1000)));
    }
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.min(maxMs, Math.max(0, Math.round(dateMs - nowMs)));
  }
  return null;
}

export function defaultDriveAbortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  assertDriveNotAborted(signal, 'Attente de réessai Google Drive annulée.');
  const delay = Math.max(0, Math.trunc(ms));
  if (delay === 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(createDriveAbortedError('Attente de réessai Google Drive annulée.'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, delay);
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

export function buildDriveMultipartBody(
  metadata: Record<string, unknown>,
  contentType: string,
  payloadBytes: Uint8Array,
  boundary: string
): Uint8Array {
  const head = textEncoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`
  );
  const tail = textEncoder.encode(`\r\n--${boundary}--`);
  const combined = new Uint8Array(head.byteLength + payloadBytes.byteLength + tail.byteLength);
  combined.set(head, 0);
  combined.set(payloadBytes, head.byteLength);
  combined.set(tail, head.byteLength + payloadBytes.byteLength);
  return combined;
}

export function mapDriveHttpError(status: number, context: string): SyncTransportError {
  if (status === 404) {
    return new SyncTransportError('NOT_FOUND', `${context} introuvable (HTTP 404).`, 404);
  }
  if (status === 412) {
    return new SyncTransportError(
      'PRECONDITION_FAILED',
      `Conflit ETag/If-Match sur ${context} (HTTP 412).`,
      412
    );
  }
  if (status === 409) {
    return new SyncTransportError('CONFLICT', `Conflit distant sur ${context} (HTTP 409).`, 409);
  }
  if (status === 429) {
    return new SyncTransportError('RATE_LIMITED', 'Quota requêtes Google Drive (HTTP 429).', 429);
  }
  if (status === 507) {
    return new SyncTransportError('QUOTA_EXCEEDED', 'Espace Google Drive saturé (HTTP 507).', 507);
  }
  if (status >= 500) {
    return new SyncTransportError(
      'NETWORK_ERROR',
      `Erreur serveur Google Drive (HTTP ${status}).`,
      status
    );
  }
  return new SyncTransportError('IO_ERROR', `Erreur HTTP ${status} Google Drive (${context}).`, status);
}

export function buildDriveFolderQuery(folderName: string, parentId: string): string {
  return (
    `name = '${escapeDriveQueryLiteral(folderName)}'` +
    ` and '${escapeDriveQueryLiteral(parentId)}' in parents` +
    ` and mimeType = '${GDRIVE_FOLDER_MIME_TYPE}'` +
    ` and trashed = false`
  );
}

export function buildDriveSingleFileQuery(fileName: string, parentId: string): string {
  return (
    `name = '${escapeDriveQueryLiteral(fileName)}'` +
    ` and '${escapeDriveQueryLiteral(parentId)}' in parents` +
    ` and trashed = false` +
    ` and mimeType != '${GDRIVE_FOLDER_MIME_TYPE}'`
  );
}

export function buildDriveChildrenQuery(folderId: string): string {
  return (
    `'${escapeDriveQueryLiteral(folderId)}' in parents` +
    ` and trashed = false` +
    ` and mimeType != '${GDRIVE_FOLDER_MIME_TYPE}'`
  );
}

export function buildDriveFilesListUrl(
  apiBaseUrl: string,
  options: {
    readonly q: string;
    readonly fields: string;
    readonly pageSize: number;
    readonly orderBy?: string;
    readonly pageToken?: string | null;
  }
): string {
  const params = new URLSearchParams({
    q: options.q,
    fields: options.fields,
    pageSize: String(options.pageSize),
    spaces: 'drive',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  if (options.orderBy) params.set('orderBy', options.orderBy);
  if (options.pageToken) params.set('pageToken', options.pageToken);
  return `${apiBaseUrl}/files?${params.toString()}`;
}

export interface DriveAuthorizedFetchDeps {
  readonly authSession: GoogleDriveAuthSessionLike;
  readonly fetchImpl: typeof fetch;
  readonly maxRetries: number;
  readonly baseRetryDelayMs: number;
  readonly maxRetryDelayMs: number;
  readonly nowFn: () => number;
  readonly sleepFn: (ms: number, signal?: AbortSignal) => Promise<void>;
}

/**
 * Exécute une requête Google Drive avec Bearer, 1 réessai silencieux unique sur HTTP 401
 * (`refreshSilently({ reason: 'on_demand', force: true })`), interception 401/403 et backoff borné 429/503.
 */
export async function executeAuthorizedDriveFetch(
  deps: DriveAuthorizedFetchDeps,
  url: string,
  init: RequestInit,
  signal?: AbortSignal
): Promise<Response> {
  assertDriveNotAborted(signal, 'Requête Google Drive annulée.');
  let currentToken = await deps.authSession.getValidAccessToken(signal);
  if (!currentToken) {
    throw new SyncTransportError('AUTH_EXPIRED', 'Session Google Drive absente ou expirée.', 401);
  }

  let authRefreshAttempted = false;
  let retryCount = 0;
  const maxSteps = deps.maxRetries + 2;

  for (let step = 0; step < maxSteps; step += 1) {
    assertDriveNotAborted(signal, 'Requête Google Drive annulée.');
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${currentToken}`);

    let resp: Response;
    try {
      resp = await deps.fetchImpl(url, { ...init, headers, signal });
    } catch (err) {
      if (signal?.aborted || isDriveAbortLikeError(err)) {
        throw createDriveAbortedError('Requête Google Drive annulée.');
      }
      throw new SyncTransportError(
        'NETWORK_ERROR',
        `Erreur réseau Google Drive : ${err instanceof Error ? err.message : String(err)}`
      );
    }

    if (resp.status === 401 && !authRefreshAttempted && typeof deps.authSession.refreshSilently === 'function') {
      authRefreshAttempted = true;
      const refreshed = await deps.authSession.refreshSilently({
        reason: 'on_demand',
        force: true,
        signal,
      });
      assertDriveNotAborted(signal, 'Requête Google Drive annulée.');
      if (refreshed) {
        const nextToken = await deps.authSession.getValidAccessToken(signal);
        if (nextToken) {
          currentToken = nextToken;
          continue;
        }
      }
    }

    if (resp.status === 401 || resp.status === 403) {
      await deps.authSession.notifyHttpAuthFailure(resp.status, `GDRIVE_HTTP_${resp.status}`);
      throw new SyncTransportError(
        'AUTH_EXPIRED',
        `Accès Google Drive refusé ou expiré (HTTP ${resp.status}).`,
        resp.status
      );
    }

    if (resp.status === 429 || resp.status === 503) {
      if (retryCount < deps.maxRetries) {
        const retryAfterMs = parseDriveRetryAfterMs(
          resp.headers.get('Retry-After'),
          deps.nowFn(),
          deps.maxRetryDelayMs
        );
        const backoffMs = Math.min(
          deps.maxRetryDelayMs,
          deps.baseRetryDelayMs * Math.pow(2, retryCount)
        );
        retryCount += 1;
        await deps.sleepFn(retryAfterMs ?? backoffMs, signal);
        continue;
      }
      throw mapDriveHttpError(resp.status, url);
    }

    return resp;
  }

  throw new SyncTransportError('NETWORK_ERROR', 'Échec de requête Google Drive après réessais.');
}


