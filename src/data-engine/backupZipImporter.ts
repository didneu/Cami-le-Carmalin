/**
 * @file src/data-engine/backupZipImporter.ts
 * @description Inspecteur & importateur d'archives ouvertes `.zip` (`ARCHITECTURE_TECHNIQUE §12.8`) :
 *   valide `data/manifest.json` + `sha256_data`, délègue parsing/fusion HLC à
 *   `./backupZipMergeHelpers.ts`, supporte `'smart_merge'` / `'full_replace'`,
 *   `restoreDeletedItems`, `derived_fts` hors `vault_scope` et `AbortSignal`.
 */

import type { ProgressEvent } from '../contracts/commands.ts';
import type { JsonObject, UUIDv7 } from '../contracts/core.ts';
import type {
  CanonicalLink, CanonicalRecord, CanonicalSpace, MediaBlobMeta, ZipCodecContract,
} from '../contracts/store.ts';
import { compareHlc, createHlcClock } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import {
  BACKUP_DATA_PATHS, BACKUP_FORMAT_VERSION, computeBackupDataSha256,
  isSpaceVaultProtected, type BackupManifest,
} from './backupZipExporter.ts';
import {
  BackupIntegrityError, mergeActiveRecord, mergeActiveSpace, nextFreshHlcAbove,
  parseJsonl, parseLink, parseMedia, parseRecord, parseSpace,
  type BackupIntegrityErrorCode,
} from './backupZipMergeHelpers.ts';
import {
  UPSERT_LINK_SQL, UPSERT_MEDIA_SQL, UPSERT_RECORD_SQL, UPSERT_SPACE_SQL,
  asStrOrNull, extractFtsBodyText, linkToUpsertParams, mediaToUpsertParams,
  recordToUpsertParams, rowToCanonicalRecord, rowToCanonicalSpace, spaceToUpsertParams,
} from './recordMappers.ts';
import { getDeviceKv } from './spacesRepository.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  appendSyncOp, isPlainJsonObject, mergeUnknownFieldsBag, unpackBagWithUnknown,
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
}

export interface ImportBackupZipOptions {
  readonly mode?: BackupRestoreMode;
  readonly restoreDeletedItems?: boolean;
  readonly onBeforeDestructiveReplace?: () => Promise<void> | void;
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
  readonly restoredCounts: {
    readonly spaces: number;
    readonly carnets: number;
    readonly records: number;
    readonly links: number;
    readonly mediaBlobs: number;
    readonly resurrectedRecords: number;
    readonly skippedDeletedRecords: number;
  };
}

interface ParsedBundle {
  readonly manifest: BackupManifest;
  readonly spaces: CanonicalSpace[];
  readonly records: CanonicalRecord[];
  readonly links: CanonicalLink[];
  readonly mediaBlobs: MediaBlobMeta[];
  readonly hasHumanCsv: boolean;
  readonly hasDictionaryCsv: boolean;
}

type ProgressEmit = (percent: number, labelKey: string, done?: boolean, cancelled?: boolean) => void;
const utf8Decoder = new TextDecoder('utf-8');
const CLEAR_TABLES_SQL = [
  'DELETE FROM derived_fts;',
  'DELETE FROM derived_field_values;',
  'DELETE FROM records;',
  'DELETE FROM links;',
  'DELETE FROM spaces;',
  'DELETE FROM media_blobs;',
  'DELETE FROM sync_journal;',
] as const;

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
    throw new BackupIntegrityError('UNSUPPORTED_FORMAT', `Version non prise en charge : ${String(parsed.format_version)}.`);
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
  return {
    manifest: parsed as unknown as BackupManifest,
    spaces: parseJsonl(dataFiles['data/spaces.jsonl'], 'data/spaces.jsonl').map(parseSpace),
    records: parseJsonl(dataFiles['data/records.jsonl'], 'data/records.jsonl').map(parseRecord),
    links: parseJsonl(dataFiles['data/links.jsonl'], 'data/links.jsonl').map(parseLink),
    mediaBlobs: parseJsonl(dataFiles['data/media_blobs.jsonl'], 'data/media_blobs.jsonl').map(parseMedia),
    hasHumanCsv: byPath.has('lecture_humaine/elements.csv') || byPath.has('lecture_humaine/carnets.csv'),
    hasDictionaryCsv: byPath.has('lecture_humaine/Dictionnaire_donnees.csv'),
  };
}

/** Valide `manifest.json` + `sha256_data` et calcule l'aperçu sans modifier SQLite. */
export async function inspectBackupZip(
  bytes: Uint8Array,
  zipCodec: ZipCodecContract
): Promise<BackupInspectionReport> {
  const b = await extractAndVerify(bytes, zipCodec);
  const vaultCarnetIds = new Set<string>();
  for (const r of b.records) {
    if (r.vaultScope !== null && r.ownerCarnetId) vaultCarnetIds.add(r.ownerCarnetId);
  }
  for (const s of b.spaces) {
    if (isSpaceVaultProtected(s, vaultCarnetIds)) vaultCarnetIds.add(s.id);
  }
  const activeCarnets = b.spaces.filter(
    (s) => s.deletedAt === null && (s.kind === 'carnet' || s.kind === 'meta_carnet')
  );
  return {
    valid: true,
    manifest: b.manifest,
    hasHumanCsv: b.hasHumanCsv,
    hasDictionaryCsv: b.hasDictionaryCsv,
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

function rebuildDerivedFts(driver: SqlStorageDriver): number {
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

function checkAbort(signal: AbortSignal | undefined, emit: ProgressEmit): void {
  if (!signal?.aborted) return;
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
      operationId: opId, source: 'data_worker', presentation: 'panel', phaseMode: 'determinate',
      labelKey, percent, cancellable: Boolean(options.signal), done, ...(cancelled ? { cancelled: true } : {}),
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
  const deviceId = options.deviceId ?? (
    typeof storedDevId === 'string' && storedDevId.length > 0 ? storedDevId : generateUuidV7(nowFn())
  );
  const actorUserId = options.actorUserId ?? null;
  const hlcClock = createHlcClock(deviceId, nowFn);
  const counts = {
    spaces: 0, carnets: 0, records: 0, links: 0, mediaBlobs: 0, resurrectedRecords: 0, skippedDeletedRecords: 0,
  };
  let rebuiltFtsCount = 0;

  const reviveSync = (
    entityTable: 'spaces' | 'records' | 'links' | 'media_blobs',
    entityId: UUIDv7,
    schemaVersion: number,
    floors: ReadonlyArray<string | null | undefined>,
    patch: JsonObject
  ): string => {
    const hlc = nextFreshHlcAbove(hlcClock, deviceId, floors);
    appendSyncOp(driver, {
      hlc, deviceId, actorUserId, entityTable, entityId, opKind: 'upsert_fields',
      schemaVersion, nowMs: nowFn(), patch,
    });
    return hlc;
  };

  emit(50, 'progress.backup_import_apply');
  driver.transaction(() => {
    if (mode === 'full_replace') {
      for (const sql of CLEAR_TABLES_SQL) driver.exec(sql);
      for (const s of bundle.spaces) {
        driver.exec(UPSERT_SPACE_SQL, spaceToUpsertParams(s));
        counts.spaces += 1;
        if (s.deletedAt === null && (s.kind === 'carnet' || s.kind === 'meta_carnet')) counts.carnets += 1;
      }
      for (const r of bundle.records) {
        driver.exec(UPSERT_RECORD_SQL, recordToUpsertParams(r));
        counts.records += 1;
      }
      for (const l of bundle.links) {
        driver.exec(UPSERT_LINK_SQL, linkToUpsertParams(l));
        counts.links += 1;
      }
      for (const m of bundle.mediaBlobs) {
        driver.exec(UPSERT_MEDIA_SQL, mediaToUpsertParams(m));
        counts.mediaBlobs += 1;
      }
    } else {
      for (const inc of bundle.spaces) {
        checkAbort(options.signal, emit);
        const exRow = driver.queryOne<SqlRow>('SELECT * FROM spaces WHERE id = ?;', [inc.id]);
        const local = exRow ? rowToCanonicalSpace(exRow) : null;
        const revive = restoreDeleted && ((!local && inc.deletedAt !== null) || (local !== null && local.deletedAt !== null));
        if (revive) {
          const hlc = reviveSync('spaces', inc.id, inc.schemaVersion,
            [local?.hlcUpdated, local?.deletedAt, inc.hlcUpdated, inc.deletedAt],
            { name: inc.name, deletedAt: null });
          const unknownFields = mergeUnknownFieldsBag(local?.unknownFields, inc.unknownFields);
          writeSpace(driver, { ...inc, deletedAt: null, hlcUpdated: hlc, ...(unknownFields ? { unknownFields } : {}) });
          counts.spaces += 1;
        } else if (!local) {
          writeSpace(driver, inc);
          counts.spaces += 1;
        } else if (local.deletedAt === null && inc.deletedAt === null) {
          writeSpace(driver, mergeActiveSpace(local, inc));
          counts.spaces += 1;
        }
        if (inc.kind === 'carnet' || inc.kind === 'meta_carnet') counts.carnets += 1;
      }

      for (const inc of bundle.records) {
        checkAbort(options.signal, emit);
        const exRow = driver.queryOne<SqlRow>('SELECT * FROM records WHERE id = ?;', [inc.id]);
        const local = exRow ? rowToCanonicalRecord(exRow) : null;
        const localDel = local !== null && (local.deletedAt !== null || local.statusCode === 'supprime');
        const incDel = inc.deletedAt !== null || inc.statusCode === 'supprime';
        if (localDel || (!local && incDel)) {
          if (!restoreDeleted) {
            if (!local) writeRecord(driver, inc);
            counts.skippedDeletedRecords += 1;
            continue;
          }
          const statusCode = inc.statusCode === 'supprime' ? 'active' : inc.statusCode;
          const hlc = reviveSync('records', inc.id, inc.schemaVersion,
            [local?.hlcUpdated, local?.deletedAt, inc.hlcUpdated, inc.deletedAt],
            { statusCode, trashedAtMs: null, deletedAt: null, ...(inc.vaultScope === null ? { title: inc.title } : {}) });
          const unknownFields = mergeUnknownFieldsBag(local?.unknownFields, inc.unknownFields);
          writeRecord(driver, {
            ...inc, statusCode, trashedAtMs: null, deletedAt: null, hlcUpdated: hlc,
            updatedAtMs: Math.trunc(nowFn()),
            fieldHlc: { ...inc.fieldHlc, statusCode: hlc, trashedAtMs: hlc, deletedAt: hlc },
            ...(unknownFields ? { unknownFields } : {}),
          });
          counts.resurrectedRecords += 1;
          counts.records += 1;
        } else if (!local) {
          writeRecord(driver, inc);
          counts.records += 1;
        } else if (incDel) {
          if (restoreDeleted) counts.records += 1;
          else if (compareHlc(inc.deletedAt ?? inc.hlcUpdated, local.hlcUpdated) > 0) {
            writeRecord(driver, inc);
            driver.exec('DELETE FROM derived_field_values WHERE record_id = ?;', [inc.id]);
            counts.skippedDeletedRecords += 1;
          }
        } else {
          writeRecord(driver, mergeActiveRecord(local, inc));
          counts.records += 1;
        }
      }

      for (const inc of bundle.links) {
        checkAbort(options.signal, emit);
        const ex = driver.queryOne<SqlRow>('SELECT hlc_updated, deleted_at, meta_json FROM links WHERE id = ?;', [inc.id]);
        const revive = restoreDeleted && ((!ex && inc.deletedAt !== null) || (ex !== null && ex.deleted_at !== null));
        if (revive) {
          const hlc = reviveSync('links', inc.id, inc.schemaVersion,
            [ex ? String(ex.hlc_updated) : null, ex ? asStrOrNull(ex.deleted_at) : null, inc.hlcUpdated, inc.deletedAt],
            { scopeCarnetId: inc.scopeCarnetId, sourceId: inc.sourceId, targetId: inc.targetId,
              relationType: inc.relationType, meta: inc.meta as JsonObject, deletedAt: null });
          const exUnknown = ex ? unpackBagWithUnknown(ex.meta_json, false).unknownFields : undefined;
          const unknownFields = mergeUnknownFieldsBag(exUnknown, inc.unknownFields);
          writeLink(driver, { ...inc, deletedAt: null, hlcUpdated: hlc, ...(unknownFields ? { unknownFields } : {}) });
          counts.links += 1;
        } else if (!ex) {
          writeLink(driver, inc);
          counts.links += 1;
        } else if (ex.deleted_at === null && compareHlc(inc.hlcUpdated, String(ex.hlc_updated)) > 0) {
          const { unknownFields } = unpackBagWithUnknown(ex.meta_json, false);
          writeLink(driver, { ...inc, unknownFields: mergeUnknownFieldsBag(unknownFields, inc.unknownFields) });
          counts.links += 1;
        }
      }

      for (const inc of bundle.mediaBlobs) {
        checkAbort(options.signal, emit);
        const ex = driver.queryOne<{ hlc_updated: string; deleted_at: string | null }>(
          'SELECT hlc_updated, deleted_at FROM media_blobs WHERE id = ?;', [inc.id]
        );
        const revive = restoreDeleted && ((!ex && inc.deletedAt !== null) || (ex !== null && ex.deleted_at !== null));
        if (revive) {
          const hlc = reviveSync('media_blobs', inc.id, inc.schemaVersion,
            [ex?.hlc_updated, ex?.deleted_at, inc.hlcUpdated, inc.deletedAt],
            { sha256: inc.sha256, storageState: inc.storageState, deletedAt: null });
          writeMedia(driver, { ...inc, deletedAt: null, hlcUpdated: hlc });
          counts.mediaBlobs += 1;
        } else if (!ex || (ex.deleted_at === null && compareHlc(inc.hlcUpdated, ex.hlc_updated) > 0)) {
          writeMedia(driver, inc);
          counts.mediaBlobs += 1;
        }
      }
    }
    rebuiltFtsCount = rebuildDerivedFts(driver);
  });

  emit(100, 'progress.backup_import_done', true);
  return { mode, manifest: bundle.manifest, restoredCounts: counts, rebuiltFtsCount };
}
