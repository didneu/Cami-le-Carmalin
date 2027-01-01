/**
 * @file src/data-engine/backupZipImportRestoreHelpers.ts
 * @description Sous-module extrait de `backupZipImporter.ts` (`C6-3`, `C5-1`, `C5-2`) :
 *   - miroir filtré `data/device_preferences.json` (zéro secret/OAuth) ;
 *   - chemins binaires `medias/<sha256>.<ext>`, contrôle `SHA-256` et repli OPFS ;
 *   - purge `sync_cursors` sur `full_replace`, `delete_tombstone` en `smart_merge`,
 *     `facets.core.preTrashStatus ?? 'active'`, fusion liens/médias et reconstruction FTS.
 */

import type {
  JsonObject,
  JsonValue,
  SystemStatusCode,
  UUIDv7,
} from '../contracts/core.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  MediaBlobMeta,
} from '../contracts/store.ts';
import { compareHlc } from '../compute/hlc.ts';
import { BackupIntegrityError } from './backupZipMergeHelpers.ts';
import {
  UPSERT_LINK_SQL,
  UPSERT_MEDIA_SQL,
  asStrOrNull,
  extractFtsBodyText,
  linkToUpsertParams,
  mediaToUpsertParams,
} from './recordMappers.ts';
import { getDeviceKv, setDeviceKv } from './spacesRepository.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  appendSyncOp,
  isPlainJsonObject,
  mergeUnknownFieldsBag,
  unpackBagWithUnknown,
} from './syncJournalWriter.ts';

export const DEVICE_PREFERENCES_BACKUP_PATH = 'data/device_preferences.json';
export const MEDIA_ARCHIVE_PREFIX = 'medias/';
const DEVICE_SETTINGS_KV_KEY = 'device_settings';

export const CLEAR_TABLES_SQL = [
  'DELETE FROM derived_fts;',
  'DELETE FROM derived_field_values;',
  'DELETE FROM records;',
  'DELETE FROM links;',
  'DELETE FROM spaces;',
  'DELETE FROM media_blobs;',
  'DELETE FROM sync_journal;',
] as const;

const SAFE_COMFORT_PREF_SET: ReadonlySet<string> = new Set([
  'theme',
  'density',
  'zoomPrefs',
  'buttonLabelMode',
  'showUnsecuredBadge',
  'calendarMonthPrefs',
  'mapProvider',
  'interactiveEntitiesHeuristicEnabled',
]);

const FORBIDDEN_SECRET_KEY_RE =
  /token|secret|oauth|password|passwd|pin|credential|auth|cookie|session|apikey|api_key|private|refresh|access_key|dek|kek|salt/i;

const VALID_RESURRECTION_STATUS_SET: ReadonlySet<SystemStatusCode> = new Set([
  'active',
  'nouveau',
  'en_attente',
  'bloque',
  'reporte',
  'termine',
  'archivable',
]);

const MIME_TO_EXTENSION: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/ogg': 'ogg',
  'audio/webm': 'weba',
  'audio/wav': 'wav',
  'audio/mp4': 'm4a',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
};

const MEDIA_FILENAME_SHA_RE = /^([0-9a-f]{64})(?:\.[a-z0-9]{1,12})?$/i;
const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8');

/** Port injectable de lecture/écriture des binaires `medias/<sha256>.<ext>`. */
export interface BackupMediaBinaryStore {
  readMedia?(archivePath: string, meta: MediaBlobMeta): Promise<Uint8Array | null>;
  writeMedia?(archivePath: string, bytes: Uint8Array, meta: MediaBlobMeta | null): Promise<void>;
}

/** Entrée média binaire vérifiée par empreinte `SHA-256`. */
export interface VerifiedBackupMediaEntry {
  readonly path: string;
  readonly sha256: string;
  readonly bytes: Uint8Array;
  readonly meta: MediaBlobMeta | null;
}

function toExactBuffer(bytes: Uint8Array): ArrayBuffer {
  if (
    bytes.buffer instanceof ArrayBuffer &&
    bytes.byteOffset === 0 &&
    bytes.byteLength === bytes.buffer.byteLength
  ) {
    return bytes.buffer;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/** Calcule le SHA-256 hexadécimal en minuscules d'un tampon binaire via Web Crypto. */
export async function computeBytesSha256(bytes: Uint8Array): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== 'function') {
    throw new Error('Web Crypto API (crypto.subtle.digest) indisponible pour SHA-256.');
  }
  const digest = new Uint8Array(await subtle.digest('SHA-256', toExactBuffer(bytes)));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Déduit l'extension sûre d'un média à partir de son `mimeType`. */
export function resolveMediaFileExtension(mimeType: string): string {
  const normalized = typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : '';
  if (normalized && MIME_TO_EXTENSION[normalized]) {
    return MIME_TO_EXTENSION[normalized];
  }
  const slashIdx = normalized.indexOf('/');
  if (slashIdx !== -1) {
    const sub = normalized.slice(slashIdx + 1).replace(/[^a-z0-9]/g, '');
    if (sub.length >= 2 && sub.length <= 8) {
      return sub;
    }
  }
  return 'bin';
}

/** Construit le chemin d'archive canonique `medias/<sha256>.<ext>` pour un `MediaBlobMeta`. */
export function buildMediaArchivePath(meta: MediaBlobMeta): string {
  const sha = meta.sha256.trim().toLowerCase();
  const ext = resolveMediaFileExtension(meta.mimeType);
  return `${MEDIA_ARCHIVE_PREFIX}${sha}.${ext}`;
}

function sanitizeComfortValue(value: JsonValue): JsonValue | undefined {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    const out: JsonValue[] = [];
    for (const item of value) {
      const cleaned = sanitizeComfortValue(item);
      if (cleaned !== undefined) {
        out.push(cleaned);
      }
    }
    return out;
  }
  if (isPlainJsonObject(value)) {
    const out: JsonObject = {};
    for (const [key, nested] of Object.entries(value)) {
      if (FORBIDDEN_SECRET_KEY_RE.test(key)) {
        continue;
      }
      const cleaned = sanitizeComfortValue(nested);
      if (cleaned !== undefined) {
        out[key] = cleaned;
      }
    }
    return out;
  }
  return undefined;
}

function filterAllowlistedComfortPrefs(raw: unknown): JsonObject {
  if (!isPlainJsonObject(raw)) {
    return {};
  }
  const filtered: JsonObject = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!SAFE_COMFORT_PREF_SET.has(key) || FORBIDDEN_SECRET_KEY_RE.test(key)) {
      continue;
    }
    const cleaned = sanitizeComfortValue(val);
    if (cleaned !== undefined) {
      filtered[key] = cleaned;
    }
  }
  return filtered;
}

/** Construit le miroir JSON filtré `data/device_preferences.json` (hors secrets/OAuth). */
export function extractDevicePreferencesForBackup(driver: SqlStorageDriver): Uint8Array {
  const rawSettings = getDeviceKv<JsonValue>(driver, DEVICE_SETTINGS_KV_KEY);
  const comfortPrefs = filterAllowlistedComfortPrefs(rawSettings);
  return utf8Encoder.encode(`${JSON.stringify({ format_version: 1, comfort_prefs: comfortPrefs }, null, 2)}\n`);
}

/** Parse défensivement `data/device_preferences.json` en ne retenant que les préférences autorisées. */
export function parseDevicePreferencesBackup(bytes: Uint8Array): JsonObject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(utf8Decoder.decode(bytes));
  } catch {
    throw new BackupIntegrityError('INVALID_ARCHIVE', 'data/device_preferences.json illisible.');
  }
  if (!isPlainJsonObject(parsed)) {
    throw new BackupIntegrityError('INVALID_ARCHIVE', 'data/device_preferences.json mal formé.');
  }
  const source = isPlainJsonObject(parsed.comfort_prefs) ? parsed.comfort_prefs : parsed;
  return filterAllowlistedComfortPrefs(source);
}

/** Restaure les préférences de confort filtrées dans `local_device_kv.device_settings`. */
export function restoreDevicePreferencesFromBackup(
  driver: SqlStorageDriver,
  comfortPrefs: JsonObject,
  mode: 'smart_merge' | 'full_replace',
  nowMs: number
): void {
  const entries = Object.entries(comfortPrefs);
  if (entries.length === 0) {
    return;
  }
  const currentRaw = getDeviceKv<JsonValue>(driver, DEVICE_SETTINGS_KV_KEY);
  const current: JsonObject = isPlainJsonObject(currentRaw) ? { ...currentRaw } : {};
  let changed = false;
  for (const [key, val] of entries) {
    if (!SAFE_COMFORT_PREF_SET.has(key) || FORBIDDEN_SECRET_KEY_RE.test(key)) {
      continue;
    }
    if (mode === 'full_replace' || current[key] === undefined) {
      current[key] = val;
      changed = true;
    }
  }
  if (changed) {
    setDeviceKv(driver, DEVICE_SETTINGS_KV_KEY, current, nowMs);
  }
}

/** Vérifie l'intégrité `SHA-256` de chaque binaire `medias/<sha256>.<ext>` présent dans le `.zip`. */
export async function verifyBackupMediaBinaries(
  byPath: ReadonlyMap<string, Uint8Array>,
  mediaBlobs: readonly MediaBlobMeta[]
): Promise<VerifiedBackupMediaEntry[]> {
  const metaBySha = new Map<string, MediaBlobMeta>();
  for (const blob of mediaBlobs) {
    metaBySha.set(blob.sha256.trim().toLowerCase(), blob);
  }
  const verified: VerifiedBackupMediaEntry[] = [];
  for (const [path, bytes] of byPath.entries()) {
    if (!path.startsWith(MEDIA_ARCHIVE_PREFIX) || path.endsWith('/')) {
      continue;
    }
    const relName = path.slice(MEDIA_ARCHIVE_PREFIX.length);
    if (!relName || relName.includes('/') || relName.includes('\\') || relName.includes('..')) {
      throw new BackupIntegrityError('INVALID_ARCHIVE', `Chemin média non autorisé : ${path}.`);
    }
    const match = MEDIA_FILENAME_SHA_RE.exec(relName);
    if (!match) {
      throw new BackupIntegrityError('INVALID_ARCHIVE', `Nom média sans SHA-256 valide : ${path}.`);
    }
    const expectedSha = match[1].toLowerCase();
    const actualSha = await computeBytesSha256(bytes);
    if (actualSha !== expectedSha) {
      throw new BackupIntegrityError(
        'CHECKSUM_MISMATCH',
        `Intégrité média compromise pour ${path} : empreinte SHA-256 invalide.`
      );
    }
    verified.push({ path, sha256: expectedSha, bytes, meta: metaBySha.get(expectedSha) ?? null });
  }
  return verified;
}

interface OpfsWritableLike {
  write(data: ArrayBuffer): Promise<void>;
  close(): Promise<void>;
}

interface OpfsDirLike {
  getDirectoryHandle(name: string, opts?: { create?: boolean }): Promise<OpfsDirLike>;
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<{
    getFile(): Promise<{ arrayBuffer(): Promise<ArrayBuffer> }>;
    createWritable(): Promise<OpfsWritableLike>;
  }>;
}

async function getOpfsMediasDir(create: boolean): Promise<OpfsDirLike | null> {
  const storage = (globalThis as { navigator?: { storage?: { getDirectory?: () => Promise<OpfsDirLike> } } })
    .navigator?.storage;
  if (!storage || typeof storage.getDirectory !== 'function') {
    return null;
  }
  try {
    const root = await storage.getDirectory();
    return await root.getDirectoryHandle('medias', { create });
  } catch {
    return null;
  }
}

/** Adaptateur OPFS best-effort (Règle SAF 4 : ne bloque jamais l'export/import si indisponible). */
export function createOpfsMediaBinaryStore(): BackupMediaBinaryStore {
  return {
    async readMedia(archivePath: string): Promise<Uint8Array | null> {
      const fileName = archivePath.slice(MEDIA_ARCHIVE_PREFIX.length);
      if (!fileName || fileName.includes('/')) {
        return null;
      }
      const dir = await getOpfsMediasDir(false);
      if (!dir) {
        return null;
      }
      try {
        const fh = await dir.getFileHandle(fileName, { create: false });
        return new Uint8Array(await (await fh.getFile()).arrayBuffer());
      } catch {
        return null;
      }
    },
    async writeMedia(archivePath: string, bytes: Uint8Array): Promise<void> {
      const fileName = archivePath.slice(MEDIA_ARCHIVE_PREFIX.length);
      if (!fileName || fileName.includes('/')) {
        return;
      }
      const dir = await getOpfsMediasDir(true);
      if (!dir) {
        return;
      }
      try {
        const fh = await dir.getFileHandle(fileName, { create: true });
        const writable = await fh.createWritable();
        await writable.write(toExactBuffer(bytes));
        await writable.close();
      } catch {
        // Repli silencieux conforme Règle SAF 4
      }
    },
  };
}

/** Purge les curseurs de synchronisation obsolètes lors d'un `full_replace` (`C5-2`). */
export function purgeSyncCursorsOnFullReplace(driver: SqlStorageDriver): void {
  driver.exec(
    "DELETE FROM local_device_kv WHERE key IN ('sync_cursors', 'sync_deferred_vault_ops');"
  );
}

/** Résout le statut d'un élément ressuscité (`facets.core.preTrashStatus ?? 'active'`, `C5-2`). */
export function resolveResurrectedRecordStatus(
  inc: CanonicalRecord,
  local: CanonicalRecord | null
): SystemStatusCode {
  if (inc.statusCode !== 'supprime' && VALID_RESURRECTION_STATUS_SET.has(inc.statusCode)) {
    return inc.statusCode;
  }
  const incCore = isPlainJsonObject(inc.facets.core) ? inc.facets.core : null;
  const localCore = local && isPlainJsonObject(local.facets.core) ? local.facets.core : null;
  const candidate =
    (typeof incCore?.preTrashStatus === 'string' ? incCore.preTrashStatus : null) ??
    (typeof localCore?.preTrashStatus === 'string' ? localCore.preTrashStatus : null);
  if (candidate && VALID_RESURRECTION_STATUS_SET.has(candidate as SystemStatusCode)) {
    return candidate as SystemStatusCode;
  }
  return 'active';
}

/** Journalise une suppression entrante gagnante en `smart_merge` dans `sync_journal` (`C5-2`). */
export function emitWinningDeleteTombstone(
  driver: SqlStorageDriver,
  params: {
    readonly record: CanonicalRecord;
    readonly deviceId: UUIDv7;
    readonly actorUserId: UUIDv7 | null;
    readonly nowMs: number;
  }
): void {
  const rec = params.record;
  const deleteHlc = rec.deletedAt ?? rec.hlcUpdated;
  appendSyncOp(driver, {
    hlc: deleteHlc,
    deviceId: params.deviceId,
    actorUserId: params.actorUserId,
    entityTable: 'records',
    entityId: rec.id,
    opKind: 'delete_tombstone',
    schemaVersion: rec.schemaVersion,
    nowMs: params.nowMs,
    patch: {
      deletedAt: deleteHlc,
      statusCode: rec.statusCode,
      trashedAtMs: rec.trashedAtMs,
    },
  });
}

export interface SmartMergeSecondaryCallbacks {
  readonly restoreDeleted: boolean;
  readonly checkAbort: () => void;
  readonly emitMergeSync: (
    entityTable: 'links' | 'media_blobs',
    entityId: UUIDv7,
    schemaVersion: number,
    hlc: string,
    patch: JsonObject
  ) => void;
  readonly reviveSync: (
    entityTable: 'links' | 'media_blobs',
    entityId: UUIDv7,
    schemaVersion: number,
    floors: ReadonlyArray<string | null | undefined>,
    patch: JsonObject
  ) => string;
}

/** Applique la fusion `smart_merge` des liens et métadonnées médias dans SQLite. */
export function mergeIncomingLinksAndMedia(
  driver: SqlStorageDriver,
  links: readonly CanonicalLink[],
  mediaBlobs: readonly MediaBlobMeta[],
  cb: SmartMergeSecondaryCallbacks
): { readonly links: number; readonly mediaBlobs: number } {
  let linksCount = 0;
  let mediaCount = 0;
  for (const inc of links) {
    cb.checkAbort();
    const ex = driver.queryOne<SqlRow>(
      'SELECT hlc_updated, deleted_at, meta_json FROM links WHERE id = ?;',
      [inc.id]
    );
    const revive =
      cb.restoreDeleted &&
      ((!ex && inc.deletedAt !== null) || (ex !== null && ex.deleted_at !== null));
    if (revive) {
      const hlc = cb.reviveSync(
        'links',
        inc.id,
        inc.schemaVersion,
        [ex ? String(ex.hlc_updated) : null, ex ? asStrOrNull(ex.deleted_at) : null, inc.hlcUpdated, inc.deletedAt],
        {
          scopeCarnetId: inc.scopeCarnetId,
          sourceId: inc.sourceId,
          targetId: inc.targetId,
          relationType: inc.relationType,
          meta: inc.meta as JsonObject,
          deletedAt: null,
        }
      );
      const exUnknown = ex ? unpackBagWithUnknown(ex.meta_json, false).unknownFields : undefined;
      const unknownFields = mergeUnknownFieldsBag(exUnknown, inc.unknownFields);
      driver.exec(
        UPSERT_LINK_SQL,
        linkToUpsertParams({ ...inc, deletedAt: null, hlcUpdated: hlc, ...(unknownFields ? { unknownFields } : {}) })
      );
      linksCount += 1;
    } else if (!ex) {
      driver.exec(UPSERT_LINK_SQL, linkToUpsertParams(inc));
      if (inc.deletedAt === null) {
        cb.emitMergeSync('links', inc.id, inc.schemaVersion, inc.hlcUpdated, {
          scopeCarnetId: inc.scopeCarnetId,
          sourceId: inc.sourceId,
          targetId: inc.targetId,
          relationType: inc.relationType,
          meta: inc.meta as JsonObject,
          deletedAt: null,
        });
      }
      linksCount += 1;
    } else if (ex.deleted_at === null && compareHlc(inc.hlcUpdated, String(ex.hlc_updated)) > 0) {
      const { unknownFields } = unpackBagWithUnknown(ex.meta_json, false);
      const mergedLink = { ...inc, unknownFields: mergeUnknownFieldsBag(unknownFields, inc.unknownFields) };
      driver.exec(UPSERT_LINK_SQL, linkToUpsertParams(mergedLink));
      cb.emitMergeSync('links', inc.id, inc.schemaVersion, inc.hlcUpdated, {
        scopeCarnetId: inc.scopeCarnetId,
        sourceId: inc.sourceId,
        targetId: inc.targetId,
        relationType: inc.relationType,
        meta: inc.meta as JsonObject,
        deletedAt: inc.deletedAt,
      });
      linksCount += 1;
    }
  }

  for (const inc of mediaBlobs) {
    cb.checkAbort();
    const ex = driver.queryOne<{ hlc_updated: string; deleted_at: string | null }>(
      'SELECT hlc_updated, deleted_at FROM media_blobs WHERE id = ?;',
      [inc.id]
    );
    const revive =
      cb.restoreDeleted &&
      ((!ex && inc.deletedAt !== null) || (ex !== null && ex.deleted_at !== null));
    if (revive) {
      const hlc = cb.reviveSync(
        'media_blobs',
        inc.id,
        inc.schemaVersion,
        [ex?.hlc_updated, ex?.deleted_at, inc.hlcUpdated, inc.deletedAt],
        { sha256: inc.sha256, storageState: inc.storageState, deletedAt: null }
      );
      driver.exec(UPSERT_MEDIA_SQL, mediaToUpsertParams({ ...inc, deletedAt: null, hlcUpdated: hlc }));
      mediaCount += 1;
    } else if (!ex || (ex.deleted_at === null && compareHlc(inc.hlcUpdated, ex.hlc_updated) > 0)) {
      driver.exec(UPSERT_MEDIA_SQL, mediaToUpsertParams(inc));
      if (inc.deletedAt === null) {
        cb.emitMergeSync('media_blobs', inc.id, inc.schemaVersion, inc.hlcUpdated, {
          sha256: inc.sha256,
          storageState: inc.storageState,
          deletedAt: null,
        });
      }
      mediaCount += 1;
    }
  }
  return { links: linksCount, mediaBlobs: mediaCount };
}

/** Reconstruit `derived_fts` uniquement pour les éléments en clair non supprimés. */
export function rebuildDerivedFts(driver: SqlStorageDriver): number {
  driver.exec('DELETE FROM derived_fts;');
  const rows = driver.query<SqlRow>(
    'SELECT id, owner_carnet_id, kind, title, facets_json FROM records WHERE vault_scope IS NULL AND deleted_at IS NULL;'
  );
  for (const r of rows) {
    const { bag } = unpackBagWithUnknown(r.facets_json, true);
    driver.exec(
      'INSERT INTO derived_fts (record_id, owner_carnet_id, kind, title, body_text) VALUES (?, ?, ?, ?, ?);',
      [
        String(r.id),
        asStrOrNull(r.owner_carnet_id) ?? '',
        String(r.kind),
        String(r.title),
        extractFtsBodyText(bag as Record<string, JsonObject>),
      ]
    );
  }
  return rows.length;
}
