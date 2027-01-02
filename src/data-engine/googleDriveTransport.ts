/**
 * @file src/data-engine/googleDriveTransport.ts
 * @description Adaptateur REST Google Drive v3 conforme à `SyncTransportAdapter` (lot `4.1d.5`) :
 *   - En-tête `Authorization: Bearer` via `GoogleDriveAuthSession` et `fetch` injectable ;
 *   - Résolution/création paresseuse du dossier racine (`Cami-le-Carmalin`) et sous-dossiers
 *     `snapshots/`, `deltas/`, `medias/` ;
 *   - Contrôle optimiste `ETag`/`If-Match` (conflit `412` remonté en `PRECONDITION_FAILED`) ;
 *   - Pagination `nextPageToken` bornée `B1` (`visitedTokens` + `MAX_PAGES`) ;
 *   - Backoff borné `B1` sur `429`/`503` respectant `Retry-After` et `AbortSignal` ;
 *   - Interception `401`/`403` -> `authSession.notifyHttpAuthFailure(status)` + `'AUTH_EXPIRED'`.
 *   Compatible `tsconfig.worker.json` (zéro `window`, zéro `document`, zéro `localStorage`).
 */

import type { DeltaSyncTransportKind } from '../contracts/workers.ts';
import {
  DELTA_SYNC_DELTAS_DIR,
  DELTA_SYNC_MEDIAS_DIR,
  DELTA_SYNC_SNAPSHOTS_DIR,
  SyncTransportError,
  type SyncTransportAdapter,
  type SyncTransportFileInfo,
  type SyncTransportReadResult,
  type SyncTransportWriteOptions,
  type SyncTransportWriteResult,
} from './deltaSyncTypes.ts';
import { toExactArrayBuffer } from './googleDriveKeyStore.ts';
import {
  assertDriveNotAborted,
  buildDriveChildrenQuery,
  buildDriveFilesListUrl,
  buildDriveFolderQuery,
  buildDriveMultipartBody,
  buildDriveSingleFileQuery,
  DEFAULT_GDRIVE_BASE_RETRY_DELAY_MS,
  DEFAULT_GDRIVE_MAX_PAGES,
  DEFAULT_GDRIVE_MAX_RETRIES,
  DEFAULT_GDRIVE_MAX_RETRY_DELAY_MS,
  DEFAULT_GDRIVE_PAGE_SIZE,
  DEFAULT_GDRIVE_ROOT_FOLDER_NAME,
  defaultDriveAbortableSleep,
  DRIVE_FILE_FIELDS,
  executeAuthorizedDriveFetch,
  extractDriveMetaEtag,
  GDRIVE_API_BASE_URL,
  GDRIVE_FOLDER_MIME_TYPE,
  GDRIVE_STANDARD_SUBFOLDERS,
  GDRIVE_UPLOAD_BASE_URL,
  mapDriveHttpError,
  normalizeEtagHeader,
  parseDriveByteSize,
  parseDriveUpdatedAtMs,
  splitDrivePath,
  toHttpIfMatchEtag,
  validateDriveSegments,
  type DriveFileMeta,
  type DriveListResponse,
  type GoogleDriveAuthSessionLike,
  type GoogleDriveTransportOptions,
} from './googleDriveTransportHelpers.ts';

export {
  DEFAULT_GDRIVE_BASE_RETRY_DELAY_MS,
  DEFAULT_GDRIVE_MAX_PAGES,
  DEFAULT_GDRIVE_MAX_RETRIES,
  DEFAULT_GDRIVE_MAX_RETRY_DELAY_MS,
  DEFAULT_GDRIVE_PAGE_SIZE,
  DEFAULT_GDRIVE_ROOT_FOLDER_NAME,
  GDRIVE_API_BASE_URL,
  GDRIVE_FOLDER_MIME_TYPE,
  GDRIVE_STANDARD_SUBFOLDERS,
  GDRIVE_UPLOAD_BASE_URL,
  type GoogleDriveAuthSessionLike,
  type GoogleDriveTransportOptions,
};

/** Transport REST Google Drive v3 implémentant `SyncTransportAdapter` pour `DeltaSync`. */
export class GoogleDriveSyncTransport implements SyncTransportAdapter {
  readonly kind: Extract<DeltaSyncTransportKind, 'google_drive'> = 'google_drive';
  readonly transportId: string;

  private readonly authSession: GoogleDriveAuthSessionLike;
  private readonly rootFolderName: string;
  private readonly fetchImpl: typeof fetch;
  private readonly apiBaseUrl: string;
  private readonly uploadBaseUrl: string;
  private readonly pageSize: number;
  private readonly maxPages: number;
  private readonly maxRetries: number;
  private readonly baseRetryDelayMs: number;
  private readonly maxRetryDelayMs: number;
  private readonly nowFn: () => number;
  private readonly sleepFn: (ms: number, signal?: AbortSignal) => Promise<void>;

  private rootFolderId: string | null;
  private readonly folderIdCache = new Map<string, string>();
  private readonly fileMetaCache = new Map<string, DriveFileMeta>();

  constructor(options: GoogleDriveTransportOptions) {
    this.authSession = options.authSession;
    this.rootFolderName = options.rootFolderName?.trim() || DEFAULT_GDRIVE_ROOT_FOLDER_NAME;
    this.rootFolderId = options.rootFolderId?.trim() || null;
    this.transportId =
      options.transportId?.trim() || `google_drive:${this.rootFolderId ?? this.rootFolderName}`;

    const boundGlobalFetch =
      typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined;
    const resolvedFetch = options.fetchImpl ?? boundGlobalFetch;
    if (!resolvedFetch) {
      throw new SyncTransportError(
        'NETWORK_ERROR',
        'Implémentation fetch indisponible pour GoogleDriveSyncTransport.'
      );
    }
    this.fetchImpl = resolvedFetch;
    this.apiBaseUrl = (options.apiBaseUrl ?? GDRIVE_API_BASE_URL).replace(/\/+$/, '');
    this.uploadBaseUrl = (options.uploadBaseUrl ?? GDRIVE_UPLOAD_BASE_URL).replace(/\/+$/, '');
    this.pageSize = Math.max(1, Math.min(1000, Math.trunc(options.pageSize ?? DEFAULT_GDRIVE_PAGE_SIZE)));
    this.maxPages = Math.max(1, Math.min(500, Math.trunc(options.maxPages ?? DEFAULT_GDRIVE_MAX_PAGES)));
    this.maxRetries = Math.max(0, Math.min(10, Math.trunc(options.maxRetries ?? DEFAULT_GDRIVE_MAX_RETRIES)));
    this.baseRetryDelayMs = Math.max(
      0,
      Math.trunc(options.baseRetryDelayMs ?? DEFAULT_GDRIVE_BASE_RETRY_DELAY_MS)
    );
    this.maxRetryDelayMs = Math.max(
      this.baseRetryDelayMs,
      Math.trunc(options.maxRetryDelayMs ?? DEFAULT_GDRIVE_MAX_RETRY_DELAY_MS)
    );
    this.nowFn = options.now ?? Date.now;
    this.sleepFn = options.sleep ?? defaultDriveAbortableSleep;
  }

  /** Vide les caches d'identifiants de dossiers et de fichiers en mémoire. */
  clearCaches(): void {
    this.folderIdCache.clear();
    this.fileMetaCache.clear();
  }

  /** Résout ou crée paresseusement la racine et `snapshots/`, `deltas/`, `medias/`. */
  async ensureStandardFolders(signal?: AbortSignal): Promise<{
    readonly rootId: string;
    readonly snapshotsId: string;
    readonly deltasId: string;
    readonly mediasId: string;
  }> {
    const rootId = await this.resolveRootFolderId(true, signal);
    if (!rootId) {
      throw new SyncTransportError('IO_ERROR', 'Impossible de résoudre le dossier racine Google Drive.');
    }
    const snapshotsId = await this.resolveFolderChain([DELTA_SYNC_SNAPSHOTS_DIR], true, signal);
    const deltasId = await this.resolveFolderChain([DELTA_SYNC_DELTAS_DIR], true, signal);
    const mediasId = await this.resolveFolderChain([DELTA_SYNC_MEDIAS_DIR], true, signal);
    if (!snapshotsId || !deltasId || !mediasId) {
      throw new SyncTransportError('IO_ERROR', 'Impossible de créer les sous-dossiers Google Drive.');
    }
    return { rootId, snapshotsId, deltasId, mediasId };
  }

  async readFile(path: string, signal?: AbortSignal): Promise<SyncTransportReadResult | null> {
    assertDriveNotAborted(signal, `Lecture Google Drive "${path}" annulée.`);
    const { folders, fileName, normalizedPath } = splitDrivePath(path);
    const parentId = await this.resolveFolderChain(folders, false, signal);
    if (!parentId) return null;

    const meta = await this.findSingleFile(fileName, parentId, normalizedPath, signal);
    if (!meta) return null;

    const url = `${this.apiBaseUrl}/files/${encodeURIComponent(meta.id)}?alt=media&supportsAllDrives=true`;
    const resp = await this.authorizedFetch(url, { method: 'GET' }, signal);
    if (resp.status === 404) {
      this.fileMetaCache.delete(normalizedPath);
      return null;
    }
    if (!resp.ok) throw mapDriveHttpError(resp.status, normalizedPath);
    const bytes = new Uint8Array(await resp.arrayBuffer());
    const etag = normalizeEtagHeader(resp.headers.get('ETag')) ?? extractDriveMetaEtag(meta);
    return { bytes, etag };
  }

  async writeFile(
    path: string,
    bytes: Uint8Array,
    options?: SyncTransportWriteOptions
  ): Promise<SyncTransportWriteResult> {
    const signal = options?.signal;
    assertDriveNotAborted(signal, `Écriture Google Drive "${path}" annulée.`);
    const { folders, fileName, normalizedPath } = splitDrivePath(path);
    const parentId = await this.resolveFolderChain(folders, true, signal);
    if (!parentId) {
      throw new SyncTransportError('IO_ERROR', `Dossier parent introuvable pour "${normalizedPath}".`);
    }

    const contentType = options?.contentType?.trim() || 'application/octet-stream';
    const ifMatchEtag = normalizeEtagHeader(options?.ifMatchEtag ?? null);
    let existing =
      this.fileMetaCache.get(normalizedPath) ??
      (await this.findSingleFile(fileName, parentId, normalizedPath, signal));

    if (existing) {
      const patched = await this.patchExistingFile(
        existing.id,
        normalizedPath,
        bytes,
        contentType,
        ifMatchEtag,
        signal
      );
      if (patched) return patched;
      this.fileMetaCache.delete(normalizedPath);
      existing = await this.findSingleFile(fileName, parentId, normalizedPath, signal);
      if (existing) {
        const retried = await this.patchExistingFile(
          existing.id,
          normalizedPath,
          bytes,
          contentType,
          ifMatchEtag,
          signal
        );
        if (retried) return retried;
      }
    }

    if (ifMatchEtag) {
      throw new SyncTransportError(
        'PRECONDITION_FAILED',
        `Condition If-Match impossible : fichier distant "${normalizedPath}" absent.`,
        412
      );
    }

    return this.createNewFile(fileName, parentId, normalizedPath, bytes, contentType, signal);
  }

  async listFiles(prefix: string, signal?: AbortSignal): Promise<readonly SyncTransportFileInfo[]> {
    assertDriveNotAborted(signal, `Listage Google Drive "${prefix}" annulé.`);
    const segments = validateDriveSegments(prefix, true);
    const folderId = await this.resolveFolderChain(segments, false, signal);
    if (!folderId) return [];

    const prefixBase = segments.join('/');
    const query = buildDriveChildrenQuery(folderId);
    const results: SyncTransportFileInfo[] = [];
    const seenIds = new Set<string>();
    const visitedTokens = new Set<string>();
    let pageToken: string | null = null;

    for (let page = 0; page < this.maxPages; page += 1) {
      assertDriveNotAborted(signal, `Listage Google Drive "${prefix}" annulé.`);
      const url = buildDriveFilesListUrl(this.apiBaseUrl, {
        q: query,
        fields: `nextPageToken,files(${DRIVE_FILE_FIELDS})`,
        pageSize: this.pageSize,
        pageToken,
      });
      const resp = await this.authorizedFetch(url, { method: 'GET' }, signal);
      if (!resp.ok) throw mapDriveHttpError(resp.status, prefixBase || '/');
      const body = (await resp.json()) as DriveListResponse;
      const files = Array.isArray(body.files) ? body.files : [];

      for (const file of files) {
        if (!file || typeof file.id !== 'string' || typeof file.name !== 'string') continue;
        if (seenIds.has(file.id)) continue;
        seenIds.add(file.id);
        const relPath = prefixBase ? `${prefixBase}/${file.name}` : file.name;
        this.fileMetaCache.set(relPath, file);
        results.push({
          path: relPath,
          byteSize: parseDriveByteSize(file.size),
          etag: extractDriveMetaEtag(file),
          updatedAtMs: parseDriveUpdatedAtMs(file.modifiedTime),
        });
      }

      const nextToken = typeof body.nextPageToken === 'string' ? body.nextPageToken.trim() : '';
      if (!nextToken || visitedTokens.has(nextToken)) break;
      visitedTokens.add(nextToken);
      pageToken = nextToken;
    }

    return results;
  }

  async deleteFile(path: string, signal?: AbortSignal): Promise<void> {
    assertDriveNotAborted(signal, `Suppression Google Drive "${path}" annulée.`);
    const { folders, fileName, normalizedPath } = splitDrivePath(path);
    const parentId = await this.resolveFolderChain(folders, false, signal);
    if (!parentId) return;

    const meta =
      this.fileMetaCache.get(normalizedPath) ??
      (await this.findSingleFile(fileName, parentId, normalizedPath, signal));
    if (!meta) return;

    const url = `${this.apiBaseUrl}/files/${encodeURIComponent(meta.id)}?supportsAllDrives=true`;
    const resp = await this.authorizedFetch(url, { method: 'DELETE' }, signal);
    this.fileMetaCache.delete(normalizedPath);
    if (resp.status === 404) return;
    if (!resp.ok) throw mapDriveHttpError(resp.status, normalizedPath);
  }

  private async patchExistingFile(
    fileId: string,
    normalizedPath: string,
    bytes: Uint8Array,
    contentType: string,
    ifMatchEtag: string | null,
    signal?: AbortSignal
  ): Promise<SyncTransportWriteResult | null> {
    const url =
      `${this.uploadBaseUrl}/files/${encodeURIComponent(fileId)}` +
      `?uploadType=media&fields=${encodeURIComponent(DRIVE_FILE_FIELDS)}&supportsAllDrives=true`;
    const headers: Record<string, string> = { 'Content-Type': contentType };
    const httpIfMatch = toHttpIfMatchEtag(ifMatchEtag);
    if (httpIfMatch) headers['If-Match'] = httpIfMatch;

    const resp = await this.authorizedFetch(
      url,
      { method: 'PATCH', headers, body: toExactArrayBuffer(bytes) },
      signal
    );

    if (resp.status === 404) return null;
    if (resp.status === 412) {
      this.fileMetaCache.delete(normalizedPath);
      throw mapDriveHttpError(412, normalizedPath);
    }
    if (!resp.ok) throw mapDriveHttpError(resp.status, normalizedPath);

    const updated = (await resp.json()) as DriveFileMeta;
    this.fileMetaCache.set(normalizedPath, updated);
    const etag = normalizeEtagHeader(resp.headers.get('ETag')) ?? extractDriveMetaEtag(updated);
    return { etag, byteSize: bytes.byteLength };
  }

  private async createNewFile(
    fileName: string,
    parentId: string,
    normalizedPath: string,
    bytes: Uint8Array,
    contentType: string,
    signal?: AbortSignal
  ): Promise<SyncTransportWriteResult> {
    const boundary = `cami_drive_${Math.trunc(this.nowFn()).toString(36)}`;
    const multipart = buildDriveMultipartBody(
      { name: fileName, parents: [parentId] },
      contentType,
      bytes,
      boundary
    );
    const url =
      `${this.uploadBaseUrl}/files?uploadType=multipart` +
      `&fields=${encodeURIComponent(DRIVE_FILE_FIELDS)}&supportsAllDrives=true`;

    const resp = await this.authorizedFetch(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: toExactArrayBuffer(multipart),
      },
      signal
    );

    if (!resp.ok) throw mapDriveHttpError(resp.status, normalizedPath);
    const created = (await resp.json()) as DriveFileMeta;
    this.fileMetaCache.set(normalizedPath, created);
    const etag = normalizeEtagHeader(resp.headers.get('ETag')) ?? extractDriveMetaEtag(created);
    return { etag, byteSize: bytes.byteLength };
  }

  private async resolveRootFolderId(create: boolean, signal?: AbortSignal): Promise<string | null> {
    if (this.rootFolderId) return this.rootFolderId;
    const found = await this.findFolder(this.rootFolderName, 'root', signal);
    if (found) {
      this.rootFolderId = found;
      return found;
    }
    if (!create) return null;
    const created = await this.createFolder(this.rootFolderName, null, signal);
    this.rootFolderId = created;
    return created;
  }

  private async resolveFolderChain(
    segments: readonly string[],
    create: boolean,
    signal?: AbortSignal
  ): Promise<string | null> {
    let parentId = await this.resolveRootFolderId(create, signal);
    if (!parentId) return null;

    let accPath = '';
    for (let i = 0; i < segments.length; i += 1) {
      assertDriveNotAborted(signal, 'Résolution des dossiers Google Drive annulée.');
      const seg = segments[i];
      accPath = accPath ? `${accPath}/${seg}` : seg;
      const cached = this.folderIdCache.get(accPath);
      if (cached) {
        parentId = cached;
        continue;
      }
      let nextId = await this.findFolder(seg, parentId, signal);
      if (!nextId) {
        if (!create) return null;
        nextId = await this.createFolder(seg, parentId, signal);
      }
      this.folderIdCache.set(accPath, nextId);
      parentId = nextId;
    }
    return parentId;
  }

  private async findFolder(
    folderName: string,
    parentId: string,
    signal?: AbortSignal
  ): Promise<string | null> {
    const url = buildDriveFilesListUrl(this.apiBaseUrl, {
      q: buildDriveFolderQuery(folderName, parentId),
      fields: 'files(id,name)',
      pageSize: 1,
    });
    const resp = await this.authorizedFetch(url, { method: 'GET' }, signal);
    if (!resp.ok) throw mapDriveHttpError(resp.status, folderName);
    const body = (await resp.json()) as DriveListResponse;
    const first = Array.isArray(body.files) ? body.files[0] : undefined;
    return first && typeof first.id === 'string' && first.id.length > 0 ? first.id : null;
  }

  private async createFolder(
    folderName: string,
    parentId: string | null,
    signal?: AbortSignal
  ): Promise<string> {
    const payload: Record<string, unknown> = {
      name: folderName,
      mimeType: GDRIVE_FOLDER_MIME_TYPE,
      ...(parentId ? { parents: [parentId] } : {}),
    };
    const resp = await this.authorizedFetch(
      `${this.apiBaseUrl}/files?fields=id,name&supportsAllDrives=true`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(payload),
      },
      signal
    );
    if (!resp.ok) throw mapDriveHttpError(resp.status, folderName);
    const body = (await resp.json()) as { id?: string };
    if (!body.id) {
      throw new SyncTransportError('IO_ERROR', `Création dossier Google Drive "${folderName}" sans identifiant.`);
    }
    return body.id;
  }

  private async findSingleFile(
    fileName: string,
    parentId: string,
    normalizedPath: string,
    signal?: AbortSignal
  ): Promise<DriveFileMeta | null> {
    const url = buildDriveFilesListUrl(this.apiBaseUrl, {
      q: buildDriveSingleFileQuery(fileName, parentId),
      fields: `files(${DRIVE_FILE_FIELDS})`,
      orderBy: 'modifiedTime desc',
      pageSize: 1,
    });
    const resp = await this.authorizedFetch(url, { method: 'GET' }, signal);
    if (!resp.ok) throw mapDriveHttpError(resp.status, normalizedPath);
    const body = (await resp.json()) as DriveListResponse;
    const first = Array.isArray(body.files) ? body.files[0] : undefined;
    if (!first || !first.id) {
      this.fileMetaCache.delete(normalizedPath);
      return null;
    }
    this.fileMetaCache.set(normalizedPath, first);
    return first;
  }

  private async authorizedFetch(
    url: string,
    init: RequestInit,
    signal?: AbortSignal
  ): Promise<Response> {
    return executeAuthorizedDriveFetch(
      {
        authSession: this.authSession,
        fetchImpl: this.fetchImpl,
        maxRetries: this.maxRetries,
        baseRetryDelayMs: this.baseRetryDelayMs,
        maxRetryDelayMs: this.maxRetryDelayMs,
        nowFn: this.nowFn,
        sleepFn: this.sleepFn,
      },
      url,
      init,
      signal
    );
  }
}

export function createGoogleDriveSyncTransport(
  options: GoogleDriveTransportOptions
): GoogleDriveSyncTransport {
  return new GoogleDriveSyncTransport(options);
}
