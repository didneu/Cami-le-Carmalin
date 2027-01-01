/**
 * @file src/data-engine/backupZipImporter.ts
 * @description Inspecteur & importateur d'archives ouvertes `.zip` (`ARCHITECTURE_TECHNIQUE §12.8`) :
 *   valide `data/manifest.json`, `sha256_data`, `data/device_preferences.json` et `medias/` (`SHA-256`),
 *   délègue parsing/fusion HLC à `backupZipMergeHelpers.ts` et les opérations de restauration à
 *   `backupZipImportRestoreHelpers.ts` (`C6-3`, `C5-1`, `C5-2`).
 */

import type { ProgressEvent } from '../contracts/commands.ts';
import type { JsonObject, UUIDv7 } from '../contracts/core.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  MediaBlobMeta,
  ZipCodecContract,
} from '../contracts/store.ts';
import { compareHlc, createHlcClock } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import {
  BACKUP_DATA_PATHS,
  BACKUP_FORMAT_VERSION,
  computeBackupDataSha256,
  isSpaceVaultProtected,
  type BackupManifest,
} from './backupZipExporter.ts';
import {
  CLEAR_TABLES_SQL,
  DEVICE_PREFERENCES_BACKUP_PATH,
  createOpfsMediaBinaryStore,
  emitWinningDeleteTombstone,
  mergeIncomingLinksAndMedia,
  parseDevicePreferencesBackup,
  purgeSyncCursorsOnFullReplace,
  rebuildDerivedFts,
  resolveResurrectedRecordStatus,
  restoreDevicePreferencesFromBackup,
  verifyBackupMediaBinaries,
  type BackupMediaBinaryStore,
  type VerifiedBackupMediaEntry,
} from './backupZipImportRestoreHelpers.ts';
import {
  BackupIntegrityError,
  buildRecordSyncPatch,
  buildSpaceSyncPatch,
  isRecordBusinessEqual,
  isSpaceBusinessEqual,
  mergeActiveRecord,
  mergeActiveSpace,
  nextFreshHlcAbove,
  parseJsonl,
  parseLink,
  parseMedia,
  parseRecord,
  parseSpace,
  type BackupIntegrityErrorCode,
} from './backupZipMergeHelpers.ts';
import {
  UPSERT_LINK_SQL,
  UPSERT_MEDIA_SQL,
  UPSERT_RECORD_SQL,
  UPSERT_SPACE_SQL,
  linkToUpsertParams,
  mediaToUpsertParams,
  recordToUpsertParams,
  rowToCanonicalRecord,
  rowToCanonicalSpace,
  spaceToUpsertParams,
} from './recordMappers.ts';
import { getDeviceKv } from './spacesRepository.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  appendSyncOp,
  isPlainJsonObject,
  mergeUnknownFieldsBag,
} from './syncJournalWriter.ts';

export { BackupIntegrityError, type BackupIntegrityErrorCode };

export type BackupRestoreMode = 'smart_merge' | 'full_replace';

export interface BackupInspectionCounts {
  readonly spaces: number;
  readonly carnets: number;
  readonly activeRecords: number;
  readonly deletedRecords: number;
  readonly trashedRecords: number;
  readonly links: number;
  readonly mediaBlobs: number;
  readonly vaultCarnets: number;
  readonly vaultRecords: number;
}

export interface BackupInspectionReport {
  readonly valid: true;
  readonly manifest: BackupManifest;
  readonly counts: BackupInspectionCounts;
  readonly hasHumanCsv: boolean;
  readonly hasDictionaryCsv: boolean;
  readonly hasDevicePreferences: boolean;
  readonly mediaBinariesCount: number;
}

export interface ImportBackupZipOptions {
  readonly mode?: BackupRestoreMode;
  readonly restoreDeletedItems?: boolean;
  readonly onBeforeDestructiveReplace?: () => Promise<void> | void;
  readonly mediaStore?: BackupMediaBinaryStore;
  readonly deviceId?: UUIDv7;
  readonly actorUserId?: UUIDv7 | null;
  readonly now?: () => number;
  readonly operationId?: string;
  readonly onProgress?: (ev: ProgressEvent) => void;
  readonly signal?: AbortSignal;
}

export interface ImportBackupZipResult {
  readonly mode: BackupRestoreMode;
  readonly manifest: BackupManifest;
  readonly rebuiltFtsCount: number;
  readonly restoredMediaBinariesCount?: number;
  readonly restoredCounts: {
    readonly spaces: number;
    readonly carnets: number;
    readonly records: number;
    readonly links: number;
    readonly mediaBlobs: number;
    readonly resurrectedCarnets: number;
    readonly resurrectedRecords: number;
    readonly skippedDeletedCarnets: number;
    readonly skippedDeletedRecords: number;
    readonly unchangedCarnets: number;
    readonly unchangedRecords: number;
  };
}

interface ParsedBundle {
  readonly manifest: BackupManifest;
  readonly spaces: CanonicalSpace[];
  readonly records: CanonicalRecord[];
  readonly links: CanonicalLink[];
  readonly mediaBlobs: MediaBlobMeta[];
  readonly mediaBinaries: VerifiedBackupMediaEntry[];
  readonly devicePreferences: JsonObject | null;
  readonly hasHumanCsv: boolean;
  readonly hasDictionaryCsv: boolean;
}

type ProgressEmit = (percent: number, labelKey: string, done?: boolean, cancelled?: boolean) => void;
const utf8Decoder = new TextDecoder('utf-8');

async function extractAndVerify(bytes: Uint8Array, zipCodec: ZipCodecContract): Promise<ParsedBundle> {
  const entries = await zipCodec.extractZip(bytes);
  const byPath = new Map(entries.map((e) => [e.path, e.data] as const));
  const manifestBytes = byPath.get('data/manifest.json');
  if (!manifestBytes) {
    throw new BackupIntegrityError('MISSING_DATA_FILE', 'Archive invalide : data/manifest.json manquant.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(utf8Decoder.decode(manifestBytes));
  } catch {
    throw new BackupIntegrityError('INVALID_ARCHIVE', 'data/manifest.json illisible.');
  }
  if (!isPlainJsonObject(parsed)) {
    throw new BackupIntegrityError('INVALID_ARCHIVE', 'data/manifest.json mal formé.');
  }
  if (parsed.format_version !== BACKUP_FORMAT_VERSION) {
    throw new BackupIntegrityError(
      'UNSUPPORTED_FORMAT',
      `Version non prise en charge : ${String(parsed.format_version)}.`
    );
  }
  if (typeof parsed.sha256_data !== 'string' || !/^[0-9a-f]{64}$/i.test(parsed.sha256_data)) {
    throw new BackupIntegrityError('INVALID_ARCHIVE', 'Empreinte sha256_data invalide.');
  }
  for (const dataPath of BACKUP_DATA_PATHS) {
    if (!byPath.has(dataPath)) {
      throw new BackupIntegrityError('MISSING_DATA_FILE', `Fichier requis manquant : ${dataPath}.`);
    }
  }
  const dataFiles = {
    'data/spaces.jsonl': byPath.get('data/spaces.jsonl')!,
    'data/records.jsonl': byPath.get('data/records.jsonl')!,
    'data/links.jsonl': byPath.get('data/links.jsonl')!,
    'data/media_blobs.jsonl': byPath.get('data/media_blobs.jsonl')!,
  } as const;
  if ((await computeBackupDataSha256(dataFiles)) !== parsed.sha256_data.toLowerCase()) {
    throw new BackupIntegrityError('CHECKSUM_MISMATCH', 'Intégrité compromise : sha256_data invalide.');
  }
  const spaces = parseJsonl(dataFiles['data/spaces.jsonl'], 'data/spaces.jsonl').map(parseSpace);
  const records = parseJsonl(dataFiles['data/records.jsonl'], 'data/records.jsonl').map(parseRecord);
  const links = parseJsonl(dataFiles['data/links.jsonl'], 'data/links.jsonl').map(parseLink);
  const mediaBlobs = parseJsonl(dataFiles['data/media_blobs.jsonl'], 'data/media_blobs.jsonl').map(parseMedia);
  const mediaBinaries = await verifyBackupMediaBinaries(byPath, mediaBlobs);
  const prefsBytes = byPath.get(DEVICE_PREFERENCES_BACKUP_PATH);
  const devicePreferences = prefsBytes ? parseDevicePreferencesBackup(prefsBytes) : null;
  return {
    manifest: parsed as unknown as BackupManifest,
    spaces,
    records,
    links,
    mediaBlobs,
    mediaBinaries,
    devicePreferences,
    hasHumanCsv: byPath.has('lecture_humaine/elements.csv') || byPath.has('lecture_humaine/carnets.csv'),
    hasDictionaryCsv: byPath.has('lecture_humaine/Dictionnaire_donnees.csv'),
  };
}

/** Valide `manifest.json`, `sha256_data` et `medias/` (`SHA-256`) puis calcule l'aperçu sans muter SQLite. */
export async function inspectBackupZip(
  bytes: Uint8Array,
  zipCodec: ZipCodecContract
): Promise<BackupInspectionReport> {
  const b = await extractAndVerify(bytes, zipCodec);
  const vaultCarnetIds = new Set<string>();
  for (const r of b.records) {
    if (r.vaultScope !== null && r.ownerCarnetId) {
      vaultCarnetIds.add(r.ownerCarnetId);
    }
  }
  for (const s of b.spaces) {
    if (isSpaceVaultProtected(s, vaultCarnetIds)) {
      vaultCarnetIds.add(s.id);
    }
  }
  const activeCarnets = b.spaces.filter(
    (s) => s.deletedAt === null && (s.kind === 'carnet' || s.kind === 'meta_carnet')
  );
  return {
    valid: true,
    manifest: b.manifest,
    hasHumanCsv: b.hasHumanCsv,
    hasDictionaryCsv: b.hasDictionaryCsv,
    hasDevicePreferences: b.devicePreferences !== null,
    mediaBinariesCount: b.mediaBinaries.length,
    counts: {
      spaces: b.spaces.length,
      carnets: activeCarnets.length,
      activeRecords: b.records.filter((r) => r.deletedAt === null && r.statusCode !== 'supprime').length,
      deletedRecords: b.records.filter((r) => r.deletedAt !== null || r.statusCode === 'supprime').length,
      trashedRecords: b.records.filter((r) => r.deletedAt === null && r.trashedAtMs !== null).length,
      links: b.links.filter((l) => l.deletedAt === null).length,
      mediaBlobs: b.mediaBlobs.filter((m) => m.deletedAt === null).length,
      vaultCarnets: activeCarnets.filter((s) => vaultCarnetIds.has(s.id)).length,
      vaultRecords: b.records.filter(
        (r) => r.vaultScope !== null || (r.ownerCarnetId !== null && vaultCarnetIds.has(r.ownerCarnetId))
      ).length,
    },
  };
}

const writeSpace = (d: SqlStorageDriver, s: CanonicalSpace): void => d.exec(UPSERT_SPACE_SQL, spaceToUpsertParams(s));
const writeRecord = (d: SqlStorageDriver, r: CanonicalRecord): void => d.exec(UPSERT_RECORD_SQL, recordToUpsertParams(r));
const writeLink = (d: SqlStorageDriver, l: CanonicalLink): void => d.exec(UPSERT_LINK_SQL, linkToUpsertParams(l));
const writeMedia = (d: SqlStorageDriver, m: MediaBlobMeta): void => d.exec(UPSERT_MEDIA_SQL, mediaToUpsertParams(m));

function checkAbort(signal: AbortSignal | undefined, emit: ProgressEmit): void {
  if (!signal?.aborted) {
    return;
  }
  emit(100, 'progress.backup_import_cancelled', true, true);
  const err = new Error('Restauration de la sauvegarde annulée.');
  err.name = 'AbortError';
  throw err;
}

/** Restaure une archive `.zip` canonique en mode `'smart_merge'` (défaut) ou `'full_replace'`. */
export async function importCanonicalBackupZip(
  driver: SqlStorageDriver,
  bytes: Uint8Array,
  zipCodec: ZipCodecContract,
  options: ImportBackupZipOptions = {}
): Promise<ImportBackupZipResult> {
  const mode: BackupRestoreMode = options.mode ?? 'smart_merge';
  const restoreDeleted = options.restoreDeletedItems === true;
  const nowFn = options.now ?? Date.now;
  const opId = options.operationId ?? 'backup_import_zip';
  const emit: ProgressEmit = (percent, labelKey, done = false, cancelled = false) => {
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
  emit(0, 'progress.backup_import_start');
  checkAbort(options.signal, emit);

  const bundle = await extractAndVerify(bytes, zipCodec);
  emit(25, 'progress.backup_import_verified');
  checkAbort(options.signal, emit);

  if (mode === 'full_replace' && options.onBeforeDestructiveReplace) {
    emit(35, 'progress.backup_import_safety_snapshot');
    await options.onBeforeDestructiveReplace();
    checkAbort(options.signal, emit);
  }

  const storedDevId = getDeviceKv<string>(driver, 'device_id');
  const deviceId =
    options.deviceId ??
    (typeof storedDevId === 'string' && storedDevId.length > 0 ? storedDevId : generateUuidV7(nowFn()));
  const actorUserId = options.actorUserId ?? null;
  const hlcClock = createHlcClock(deviceId, nowFn);
  const counts = {
    spaces: 0,
    carnets: 0,
    records: 0,
    links: 0,
    mediaBlobs: 0,
    resurrectedCarnets: 0,
    resurrectedRecords: 0,
    skippedDeletedCarnets: 0,
    skippedDeletedRecords: 0,
    unchangedCarnets: 0,
    unchangedRecords: 0,
  };
  let rebuiltFtsCount = 0;

  const emitMergeSync = (
    entityTable: 'spaces' | 'records' | 'links' | 'media_blobs',
    entityId: UUIDv7,
    schemaVersion: number,
    hlc: string,
    patch: JsonObject
  ): void => {
    appendSyncOp(driver, {
      hlc,
      deviceId,
      actorUserId,
      entityTable,
      entityId,
      opKind: 'upsert_fields',
      schemaVersion,
      nowMs: nowFn(),
      patch,
    });
  };

  const reviveSync = (
    entityTable: 'spaces' | 'records' | 'links' | 'media_blobs',
    entityId: UUIDv7,
    schemaVersion: number,
    floors: ReadonlyArray<string | null | undefined>,
    patch: JsonObject
  ): string => {
    const hlc = nextFreshHlcAbove(hlcClock, deviceId, floors);
    emitMergeSync(entityTable, entityId, schemaVersion, hlc, patch);
    return hlc;
  };

  emit(50, 'progress.backup_import_apply');
  driver.transaction(() => {
    if (mode === 'full_replace') {
      for (const sql of CLEAR_TABLES_SQL) {
        driver.exec(sql);
      }
      purgeSyncCursorsOnFullReplace(driver);
      for (const s of bundle.spaces) {
        writeSpace(driver, s);
        counts.spaces += 1;
        if (s.deletedAt === null && (s.kind === 'carnet' || s.kind === 'meta_carnet')) {
          counts.carnets += 1;
        }
      }
      for (const r of bundle.records) {
        writeRecord(driver, r);
        counts.records += 1;
      }
      for (const l of bundle.links) {
        writeLink(driver, l);
        counts.links += 1;
      }
      for (const m of bundle.mediaBlobs) {
        writeMedia(driver, m);
        counts.mediaBlobs += 1;
      }
    } else {
      for (const inc of bundle.spaces) {
        checkAbort(options.signal, emit);
        const isCarnet = inc.kind === 'carnet' || inc.kind === 'meta_carnet';
        const exRow = driver.queryOne<SqlRow>('SELECT * FROM spaces WHERE id = ?;', [inc.id]);
        const local = exRow ? rowToCanonicalSpace(exRow) : null;
        const revive =
          restoreDeleted &&
          ((!local && inc.deletedAt !== null) || (local !== null && local.deletedAt !== null));
        if (revive) {
          const unknownFields = mergeUnknownFieldsBag(local?.unknownFields, inc.unknownFields);
          const revivedDraft: CanonicalSpace = {
            ...inc,
            deletedAt: null,
            hlcUpdated: inc.hlcUpdated,
            ...(unknownFields ? { unknownFields } : {}),
          };
          const hlc = reviveSync(
            'spaces',
            inc.id,
            inc.schemaVersion,
            [local?.hlcUpdated, local?.deletedAt, inc.hlcUpdated, inc.deletedAt],
            buildSpaceSyncPatch(revivedDraft)
          );
          writeSpace(driver, { ...revivedDraft, hlcUpdated: hlc });
          counts.spaces += 1;
          if (isCarnet) {
            counts.carnets += 1;
            counts.resurrectedCarnets += 1;
          }
        } else if (!local) {
          writeSpace(driver, inc);
          if (inc.deletedAt === null) {
            emitMergeSync('spaces', inc.id, inc.schemaVersion, inc.hlcUpdated, buildSpaceSyncPatch(inc));
            counts.spaces += 1;
            if (isCarnet) {
              counts.carnets += 1;
            }
          } else if (isCarnet) {
            counts.skippedDeletedCarnets += 1;
          }
        } else if (local.deletedAt === null && inc.deletedAt === null) {
          const merged = mergeActiveSpace(local, inc);
          counts.spaces += 1;
          if (isCarnet) {
            counts.carnets += 1;
          }
          if (!isSpaceBusinessEqual(local, merged)) {
            writeSpace(driver, merged);
            emitMergeSync('spaces', merged.id, merged.schemaVersion, merged.hlcUpdated, buildSpaceSyncPatch(merged));
          } else if (isCarnet) {
            counts.unchangedCarnets += 1;
          }
        } else if (isCarnet) {
          counts.skippedDeletedCarnets += 1;
        }
      }

      for (const inc of bundle.records) {
        checkAbort(options.signal, emit);
        const exRow = driver.queryOne<SqlRow>('SELECT * FROM records WHERE id = ?;', [inc.id]);
        const local = exRow ? rowToCanonicalRecord(exRow) : null;
        const localDel =
          local !== null &&
          (local.deletedAt !== null || local.statusCode === 'supprime' || local.trashedAtMs !== null);
        const incDel = inc.deletedAt !== null || inc.statusCode === 'supprime' || inc.trashedAtMs !== null;
        if (localDel || (!local && incDel)) {
          if (!restoreDeleted) {
            if (!local) {
              writeRecord(driver, inc);
            }
            counts.skippedDeletedRecords += 1;
            continue;
          }
          const statusCode = resolveResurrectedRecordStatus(inc, local);
          const unknownFields = mergeUnknownFieldsBag(local?.unknownFields, inc.unknownFields);
          const revivedDraft: CanonicalRecord = {
            ...inc,
            statusCode,
            trashedAtMs: null,
            deletedAt: null,
            updatedAtMs: Math.trunc(nowFn()),
            ...(unknownFields ? { unknownFields } : {}),
          };
          const hlc = reviveSync(
            'records',
            inc.id,
            inc.schemaVersion,
            [local?.hlcUpdated, local?.deletedAt, inc.hlcUpdated, inc.deletedAt],
            buildRecordSyncPatch(revivedDraft)
          );
          writeRecord(driver, {
            ...revivedDraft,
            hlcUpdated: hlc,
            fieldHlc: { ...inc.fieldHlc, statusCode: hlc, trashedAtMs: hlc, deletedAt: hlc },
          });
          counts.resurrectedRecords += 1;
          counts.records += 1;
        } else if (!local) {
          writeRecord(driver, inc);
          emitMergeSync('records', inc.id, inc.schemaVersion, inc.hlcUpdated, buildRecordSyncPatch(inc));
          counts.records += 1;
        } else if (incDel) {
          if (restoreDeleted) {
            counts.unchangedRecords += 1;
          } else if (compareHlc(inc.deletedAt ?? inc.hlcUpdated, local.hlcUpdated) > 0) {
            writeRecord(driver, inc);
            driver.exec('DELETE FROM derived_field_values WHERE record_id = ?;', [inc.id]);
            emitWinningDeleteTombstone(driver, { record: inc, deviceId, actorUserId, nowMs: nowFn() });
            counts.skippedDeletedRecords += 1;
          } else {
            counts.unchangedRecords += 1;
          }
        } else {
          const merged = mergeActiveRecord(local, inc);
          counts.records += 1;
          if (!isRecordBusinessEqual(local, merged)) {
            writeRecord(driver, merged);
            emitMergeSync('records', merged.id, merged.schemaVersion, merged.hlcUpdated, buildRecordSyncPatch(merged));
          } else {
            counts.unchangedRecords += 1;
          }
        }
      }

      const secondary = mergeIncomingLinksAndMedia(driver, bundle.links, bundle.mediaBlobs, {
        restoreDeleted,
        checkAbort: () => checkAbort(options.signal, emit),
        emitMergeSync,
        reviveSync,
      });
      counts.links += secondary.links;
      counts.mediaBlobs += secondary.mediaBlobs;
    }

    if (bundle.devicePreferences) {
      restoreDevicePreferencesFromBackup(driver, bundle.devicePreferences, mode, nowFn());
    }
    rebuiltFtsCount = rebuildDerivedFts(driver);
  });

  let restoredMediaBinariesCount = 0;
  if (bundle.mediaBinaries.length > 0) {
    const mediaStore = options.mediaStore ?? createOpfsMediaBinaryStore();
    if (typeof mediaStore.writeMedia === 'function') {
      for (const mediaEntry of bundle.mediaBinaries) {
        await mediaStore.writeMedia(mediaEntry.path, mediaEntry.bytes, mediaEntry.meta);
        restoredMediaBinariesCount += 1;
      }
    }
  }

  emit(100, 'progress.backup_import_done', true);
  return { mode, manifest: bundle.manifest, restoredCounts: counts, rebuiltFtsCount, restoredMediaBinariesCount };
}
