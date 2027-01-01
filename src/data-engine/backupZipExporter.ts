/**
 * @file src/data-engine/backupZipExporter.ts
 * @description Exportateur d'archives ouvertes `.zip` double couche (`ARCHITECTURE_TECHNIQUE §12.8`) :
 *   `LISEZ-MOI.txt`, `data/*.jsonl` + `data/manifest.json` (`sha256_data` Web Crypto, zéro
 *   `local_device_kv`) et délégation de la couche `lecture_humaine/*.csv` à `backupZipCsvHelpers.ts`.
 */

import type { ProgressEvent } from '../contracts/commands.ts';
import type { UUIDv7 } from '../contracts/core.ts';
import type { CanonicalSpace, ZipCodecContract, ZipInputEntry } from '../contracts/store.ts';
import type { DataDictionaryLabelMap } from '../contracts/workers.ts';
import {
  buildBackupReadme,
  buildHumanCsvBundle,
  CSV_UTF8_BOM,
  escapeCsvCell,
  type DecryptedRecordCsvOverlay,
  type DecryptedRecordsLookup,
} from './backupZipCsvHelpers.ts';
import {
  DEVICE_PREFERENCES_BACKUP_PATH,
  buildMediaArchivePath,
  createOpfsMediaBinaryStore,
  extractDevicePreferencesForBackup,
  type BackupMediaBinaryStore,
} from './backupZipImportRestoreHelpers.ts';
import {
  DEFAULT_FALLBACK_APP_VERSION,
  extractFtsBodyText,
  rowToCanonicalLink,
  rowToCanonicalRecord,
  rowToCanonicalSpace,
  rowToMediaBlobMeta,
} from './recordMappers.ts';
import { CURRENT_DB_SCHEMA_VERSION } from './schemaDdl.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';

export const BACKUP_FORMAT_VERSION = 2 as const;
export const DEFAULT_BACKUP_APP_VERSION = DEFAULT_FALLBACK_APP_VERSION;
export const BACKUP_DATA_PATHS = [
  'data/spaces.jsonl',
  'data/records.jsonl',
  'data/links.jsonl',
  'data/media_blobs.jsonl',
] as const;

export {
  CSV_UTF8_BOM,
  escapeCsvCell,
  rowToCanonicalSpace as mapSqlRowToSpace,
  rowToCanonicalRecord as mapSqlRowToRecord,
  extractFtsBodyText as extractFtsBodyTextFromFacets,
};
export type { DecryptedRecordCsvOverlay };

export interface BackupManifestCounts {
  readonly spaces: number;
  readonly carnets: number;
  readonly records: number;
  readonly active_records: number;
  readonly deleted_records: number;
  readonly links: number;
  readonly media_blobs: number;
  readonly vault_carnets: number;
  readonly vault_records: number;
}

export interface BackupManifest {
  readonly format_version: typeof BACKUP_FORMAT_VERSION;
  readonly app_version: string;
  readonly db_schema_version: number;
  readonly created_at_iso: string;
  readonly counts: BackupManifestCounts;
  readonly sha256_data: string;
}

export type BackupMediaBinariesLookup =
  | ReadonlyMap<string, Uint8Array>
  | Readonly<Record<string, Uint8Array>>;

export interface ExportBackupZipOptions {
  readonly carnetIds?: readonly UUIDv7[];
  readonly includeHumanCsv?: boolean;
  readonly includeDictionaryCsv?: boolean;
  readonly includeNotes?: boolean;
  readonly includeVaultCarnetsInHumanCsv?: boolean;
  readonly decryptedRecordsMap?: DecryptedRecordsLookup;
  readonly dictionaryLabels?: DataDictionaryLabelMap;
  readonly mediaBinaries?: BackupMediaBinariesLookup;
  readonly mediaStore?: BackupMediaBinaryStore;
  readonly appVersion?: string;
  readonly now?: Date | number;
  readonly operationId?: string;
  readonly onProgress?: (ev: ProgressEvent) => void;
  readonly signal?: AbortSignal;
}

export interface ExportBackupZipResult {
  readonly zipBytes: Uint8Array;
  readonly fileName: string;
  readonly manifest: BackupManifest;
  readonly excludedVaultCarnetsCount: number;
  readonly excludedVaultRecordsCount: number;
}

const enc = new TextEncoder();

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

/** Calcule le SHA-256 hexadécimal déterministe sur les 4 flux `data/*.jsonl` via Web Crypto. */
export async function computeBackupDataSha256(
  dataFiles: Readonly<Record<(typeof BACKUP_DATA_PATHS)[number], Uint8Array>>
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== 'function') {
    throw new Error('Web Crypto API (crypto.subtle.digest) indisponible pour sha256_data.');
  }
  const parts: Uint8Array[] = [];
  let total = 0;
  for (const path of BACKUP_DATA_PATHS) {
    const body = dataFiles[path];
    const head = enc.encode(`${path}:${body.byteLength}\n`);
    const foot = enc.encode('\n');
    parts.push(head, body, foot);
    total += head.byteLength + body.byteLength + foot.byteLength;
  }
  const merged = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    merged.set(p, off);
    off += p.byteLength;
  }
  const out = new Uint8Array(await subtle.digest('SHA-256', toExactBuffer(merged)));
  return Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Détermine si un espace Carnet est protégé par coffre-fort (`vault_scope` / `vault_keys`). */
export function isSpaceVaultProtected(
  space: CanonicalSpace,
  vaultCarnetIds: ReadonlySet<string>
): boolean {
  if (vaultCarnetIds.has(space.id)) {
    return true;
  }
  const p = space.payload;
  return Boolean(
    p.vault_keys ||
      p.vaultKeys ||
      p.vault_scope ||
      p.vaultScope ||
      p.isEncrypted === true ||
      p.encrypted === true
  );
}

function toJsonl(items: readonly unknown[]): Uint8Array {
  if (items.length === 0) {
    return new Uint8Array(0);
  }
  return enc.encode(`${items.map((x) => JSON.stringify(x)).join('\n')}\n`);
}

function lookupMediaBinary(
  source: BackupMediaBinariesLookup | undefined,
  keys: readonly string[]
): Uint8Array | null {
  if (!source) {
    return null;
  }
  for (const key of keys) {
    const hit =
      source instanceof Map
        ? source.get(key)
        : (source as Readonly<Record<string, Uint8Array | undefined>>)[key];
    if (hit instanceof Uint8Array) {
      return hit;
    }
  }
  return null;
}

function checkAbort(
  signal: AbortSignal | undefined,
  emit: (p: number, key: string, done?: boolean, cancelled?: boolean) => void
): void {
  if (!signal?.aborted) {
    return;
  }
  emit(100, 'progress.backup_export_cancelled', true, true);
  const err = new Error('Exportation de la sauvegarde annulée.');
  err.name = 'AbortError';
  throw err;
}

/** Exporte la base canonique en archive `.zip` double couche conforme à `ARCHITECTURE_TECHNIQUE §12.8`. */
export async function exportCanonicalBackupZip(
  driver: SqlStorageDriver,
  zipCodec: ZipCodecContract,
  options: ExportBackupZipOptions = {}
): Promise<ExportBackupZipResult> {
  const opId = options.operationId ?? 'backup_export_zip';
  const emit = (
    percent: number,
    labelKey: string,
    done = false,
    cancelled = false
  ): void => {
    options.onProgress?.({
      operationId: opId,
      source: 'data_worker',
      presentation: 'panel',
      phaseMode: 'determinate',
      labelKey,
      percent,
      cancellable: Boolean(options.signal),
      done,
      ...(cancelled ? { cancelled: true } : {}),
    });
  };
  emit(0, 'progress.backup_export_start');
  checkAbort(options.signal, emit);

  const includeHumanCsv = options.includeHumanCsv ?? true;
  const includeDictionaryCsv = options.includeDictionaryCsv ?? true;
  const includeNotes = options.includeNotes === true;
  const canIncludeVaultCsv =
    options.includeVaultCarnetsInHumanCsv === true && Boolean(options.decryptedRecordsMap);
  const nowDate = options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  const createdAtIso = nowDate.toISOString();
  const fileName = `cami_v2_backup_${createdAtIso.slice(0, 10)}.zip`;

  const allSpaces = driver.query<SqlRow>('SELECT * FROM spaces ORDER BY id ASC;').map(rowToCanonicalSpace);
  const allRecords = driver.query<SqlRow>('SELECT * FROM records ORDER BY id ASC;').map(rowToCanonicalRecord);
  const allLinks = driver.query<SqlRow>('SELECT * FROM links ORDER BY id ASC;').map(rowToCanonicalLink);
  const mediaBlobs = driver
    .query<SqlRow>('SELECT * FROM media_blobs ORDER BY id ASC;')
    .map(rowToMediaBlobMeta);

  const carnetFilter =
    options.carnetIds && options.carnetIds.length > 0 ? new Set<string>(options.carnetIds) : null;
  let spaces = allSpaces;
  let records = allRecords;
  let links = allLinks;

  if (carnetFilter) {
    spaces = allSpaces.filter((s) =>
      s.kind === 'carnet' || s.kind === 'meta_carnet' ? carnetFilter.has(s.id) : true
    );
    const scopedRecordIds = new Set(
      allRecords
        .filter((r) => r.ownerCarnetId !== null && carnetFilter.has(r.ownerCarnetId))
        .map((r) => r.id)
    );
    links = allLinks.filter(
      (l) =>
        (l.scopeCarnetId !== null && carnetFilter.has(l.scopeCarnetId)) ||
        scopedRecordIds.has(l.sourceId) ||
        scopedRecordIds.has(l.targetId)
    );
    const linkedIds = new Set<string>();
    for (const l of links) {
      linkedIds.add(l.sourceId);
      linkedIds.add(l.targetId);
    }
    records = allRecords.filter(
      (r) => scopedRecordIds.has(r.id) || (r.ownerCarnetId === null && linkedIds.has(r.id))
    );
  }
  emit(25, 'progress.backup_export_serialize_data');
  checkAbort(options.signal, emit);

  const vaultCarnetIds = new Set<string>();
  for (const r of records) {
    if (r.vaultScope !== null && r.ownerCarnetId) {
      vaultCarnetIds.add(r.ownerCarnetId);
    }
  }
  for (const s of spaces) {
    if (isSpaceVaultProtected(s, vaultCarnetIds)) {
      vaultCarnetIds.add(s.id);
    }
  }

  const dataFiles = {
    'data/spaces.jsonl': toJsonl(spaces),
    'data/records.jsonl': toJsonl(records),
    'data/links.jsonl': toJsonl(links),
    'data/media_blobs.jsonl': toJsonl(mediaBlobs),
  } as const;
  const sha256Data = await computeBackupDataSha256(dataFiles);
  emit(45, 'progress.backup_export_checksum');
  checkAbort(options.signal, emit);

  const carnetSpaces = spaces.filter(
    (s) => s.deletedAt === null && (s.kind === 'carnet' || s.kind === 'meta_carnet')
  );
  const activeRecords = records.filter(
    (r) => r.deletedAt === null && r.statusCode !== 'supprime'
  );
  const deletedRecords = records.filter(
    (r) => r.deletedAt !== null || r.statusCode === 'supprime'
  );
  const vaultRecords = records.filter(
    (r) => r.vaultScope !== null || (r.ownerCarnetId !== null && vaultCarnetIds.has(r.ownerCarnetId))
  );
  const manifest: BackupManifest = {
    format_version: BACKUP_FORMAT_VERSION,
    app_version: options.appVersion ?? DEFAULT_BACKUP_APP_VERSION,
    db_schema_version: driver.getUserVersion() || CURRENT_DB_SCHEMA_VERSION,
    created_at_iso: createdAtIso,
    counts: {
      spaces: spaces.length,
      carnets: carnetSpaces.length,
      records: records.length,
      active_records: activeRecords.length,
      deleted_records: deletedRecords.length,
      links: links.length,
      media_blobs: mediaBlobs.length,
      vault_carnets: carnetSpaces.filter((s) => vaultCarnetIds.has(s.id)).length,
      vault_records: vaultRecords.length,
    },
    sha256_data: sha256Data,
  };

  let excludedVaultCarnetsCount = 0;
  let excludedVaultRecordsCount = 0;
  let includedUnlockedVaultCsv = false;
  let csvEntries: ZipInputEntry[] = [];

  if (includeHumanCsv) {
    const humanBundle = buildHumanCsvBundle({
      carnetSpaces,
      activeRecords,
      links,
      vaultCarnetIds,
      canIncludeVaultCsv,
      decryptedRecordsMap: options.decryptedRecordsMap,
      dictionaryLabels: options.dictionaryLabels,
      includeDictionaryCsv,
      includeNotes,
    });
    csvEntries = humanBundle.csvEntries;
    excludedVaultCarnetsCount = humanBundle.excludedVaultCarnetsCount;
    excludedVaultRecordsCount = humanBundle.excludedVaultRecordsCount;
    includedUnlockedVaultCsv = humanBundle.includedUnlockedVaultCsv;
  }

  const mtimeMs = nowDate.getTime();
  const devicePrefsBytes = extractDevicePreferencesForBackup(driver);
  const mediaEntries: ZipInputEntry[] = [];
  const addedMediaPaths = new Set<string>();
  const mediaStore = options.mediaStore ?? createOpfsMediaBinaryStore();

  for (const media of mediaBlobs) {
    if (media.deletedAt !== null) {
      continue;
    }
    const archivePath = buildMediaArchivePath(media);
    if (addedMediaPaths.has(archivePath)) {
      continue;
    }
    let binBytes = lookupMediaBinary(options.mediaBinaries, [
      archivePath,
      media.sha256.toLowerCase(),
      media.sha256,
      media.id,
    ]);
    if (!binBytes && typeof mediaStore.readMedia === 'function') {
      binBytes = await mediaStore.readMedia(archivePath, media);
    }
    if (binBytes) {
      addedMediaPaths.add(archivePath);
      mediaEntries.push({
        path: archivePath,
        data: binBytes,
        mtimeMs,
      });
    }
  }

  emit(75, 'progress.backup_export_package_zip');
  checkAbort(options.signal, emit);

  const readmeText = buildBackupReadme(
    createdAtIso,
    excludedVaultCarnetsCount,
    excludedVaultRecordsCount,
    includeHumanCsv,
    includedUnlockedVaultCsv,
    options.dictionaryLabels
  );
  const finalEntries: ZipInputEntry[] = [
    {
      path: 'LISEZ-MOI.txt',
      data: enc.encode(readmeText),
      mtimeMs,
    },
    {
      path: 'data/manifest.json',
      data: enc.encode(`${JSON.stringify(manifest, null, 2)}\n`),
      mtimeMs,
    },
    {
      path: DEVICE_PREFERENCES_BACKUP_PATH,
      data: devicePrefsBytes,
      mtimeMs,
    },
    ...BACKUP_DATA_PATHS.map((path) => ({
      path,
      data: dataFiles[path],
      mtimeMs,
    })),
    ...mediaEntries,
    ...csvEntries.map((e) => ({
      ...e,
      mtimeMs,
    })),
  ];

  const zipBytes = await zipCodec.createZip(finalEntries);
  emit(100, 'progress.backup_export_done', true);
  return {
    zipBytes,
    fileName,
    manifest,
    excludedVaultCarnetsCount,
    excludedVaultRecordsCount,
  };
}
