/**
 * @file src/data-engine/deltaSyncSnapshotHelpers.ts
 * @description Exportation et réconciliation complète des snapshots `.pack` (`DeflateRaw` +
 *   `SHA-256` Web Crypto, conservation tombstones `>= 180` j, garde `tombstone_horizon_hlc`,
 *   rejeu `pushed_mask = 0`, purge et ré-indexation `FTS5`). Compatible `tsconfig.worker.json`.
 */

import type { HlcTimestamp, JsonObject } from '../contracts/core.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  MediaBlobMeta,
  SyncJournalEntry,
  ZipCodecContract,
  ZipInputEntry,
} from '../contracts/store.ts';
import { compareHlc, formatHlc } from '../compute/hlc.ts';
import { bytesToUtf8, computeSha256Hex, utf8ToBytes } from '../compute/zipEngine.ts';
import {
  parseJsonl,
  parseLink,
  parseMedia,
  parseRecord,
  parseSpace,
} from './backupZipMergeHelpers.ts';
import {
  DELTA_SYNC_FORMAT_VERSION,
  MAX_SYNC_REPLAY_LOCAL_OPS,
  TOMBSTONE_RETENTION_DAYS,
  checkSyncAbort,
  type DeltaPackCounts,
  type DeltaPackManifest,
  type ExportDeltaPackOptions,
  type ExportDeltaPackResult,
  type ImportDeltaPackOptions,
  type ImportDeltaPackResult,
} from './deltaSyncTypes.ts';
import {
  DEFAULT_FALLBACK_APP_VERSION,
  UPSERT_LINK_SQL,
  UPSERT_MEDIA_SQL,
  UPSERT_RECORD_SQL,
  UPSERT_SPACE_SQL,
  asStrOrNull,
  extractFtsBodyText,
  linkToUpsertParams,
  mediaToUpsertParams,
  recordToUpsertParams,
  rowToCanonicalLink,
  rowToCanonicalRecord,
  rowToCanonicalSpace,
  rowToMediaBlobMeta,
  spaceToUpsertParams,
} from './recordMappers.ts';
import { CURRENT_DB_SCHEMA_VERSION } from './schemaDdl.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import { isPlainJsonObject, safeParseJson, unpackBagWithUnknown } from './syncJournalWriter.ts';

const PACK_MANIFEST_PATH = 'pack_manifest.json';
const PACK_DATA_PATHS = [
  'data/spaces.jsonl',
  'data/records.jsonl',
  'data/links.jsonl',
  'data/media_blobs.jsonl',
] as const;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type DeltaPackIntegrityErrorCode =
  | 'INVALID_PACK'
  | 'UNSUPPORTED_FORMAT'
  | 'MISSING_DATA_FILE'
  | 'CHECKSUM_MISMATCH'
  | 'OUTER_SHA256_MISMATCH';

export class DeltaPackIntegrityError extends Error {
  readonly code: DeltaPackIntegrityErrorCode;

  constructor(code: DeltaPackIntegrityErrorCode, message: string) {
    super(message);
    this.name = 'DeltaPackIntegrityError';
    this.code = code;
  }
}

/** Calcule l'horodatage HLC plancher de rétention des tombstones (`>= 180` j). */
export function computeTombstoneHorizonHlc(
  nowMs: number,
  retentionDays: number = TOMBSTONE_RETENTION_DAYS
): HlcTimestamp {
  const safeDays = Math.max(TOMBSTONE_RETENTION_DAYS, Math.trunc(retentionDays));
  const safeNow = Number.isFinite(nowMs) ? Math.trunc(nowMs) : Date.now();
  const horizonMs = Math.max(0, safeNow - safeDays * MS_PER_DAY);
  return formatHlc({ physicalMs: horizonMs, counter: 0, deviceId: 'horizon' });
}

/** Détermine si la réconciliation complète depuis `.pack` est requise (`tombstone_horizon_hlc`). */
export function needsFullPackReconciliation(
  localLastSyncHlc: HlcTimestamp | null,
  localLastSnapshotHlc: HlcTimestamp | null,
  manifestSnapshotHlc: HlcTimestamp | null,
  manifestTombstoneHorizonHlc: HlcTimestamp | null,
  hasActivePack: boolean
): boolean {
  if (!hasActivePack) return false;
  if (localLastSyncHlc === null) return true;
  if (manifestTombstoneHorizonHlc && compareHlc(localLastSyncHlc, manifestTombstoneHorizonHlc) < 0) {
    return true;
  }
  if (
    manifestSnapshotHlc &&
    localLastSnapshotHlc !== manifestSnapshotHlc &&
    compareHlc(localLastSyncHlc, manifestSnapshotHlc) < 0
  ) {
    return true;
  }
  return false;
}

/** Calcule le SHA-256 déterministe des 4 flux JSONL d'un snapshot `.pack`. */
export async function computePackDataSha256(
  dataFiles: Readonly<Record<(typeof PACK_DATA_PATHS)[number], Uint8Array>>
): Promise<string> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (const path of PACK_DATA_PATHS) {
    const body = dataFiles[path];
    const head = utf8ToBytes(`${path}:${body.byteLength}\n`);
    const foot = utf8ToBytes('\n');
    chunks.push(head, body, foot);
    total += head.byteLength + body.byteLength + foot.byteLength;
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return computeSha256Hex(merged);
}

/** Reconstruit intégralement `derived_fts` depuis `records` actifs hors `vault_scope`. */
export function rebuildDeltaSyncDerivedFts(driver: SqlStorageDriver): number {
  driver.exec('DELETE FROM derived_fts;');
  const rows = driver.query<SqlRow>(
    'SELECT id, owner_carnet_id, kind, title, facets_json FROM records WHERE vault_scope IS NULL AND deleted_at IS NULL;'
  );
  for (const row of rows) {
    const { bag } = unpackBagWithUnknown(row.facets_json, true);
    driver.exec(
      'INSERT INTO derived_fts (record_id, owner_carnet_id, kind, title, body_text) VALUES (?, ?, ?, ?, ?);',
      [
        String(row.id),
        asStrOrNull(row.owner_carnet_id) ?? '',
        String(row.kind),
        String(row.title),
        extractFtsBodyText(bag as Record<string, JsonObject>),
      ]
    );
  }
  return rows.length;
}

function encodeJsonl<T>(items: readonly T[]): Uint8Array {
  if (items.length === 0) return new Uint8Array(0);
  const lines = items.map((item) => JSON.stringify(item));
  return utf8ToBytes(`${lines.join('\n')}\n`);
}

function maxHlcOf(current: HlcTimestamp | null, candidate: HlcTimestamp | null | undefined): HlcTimestamp | null {
  if (!candidate) return current;
  if (!current) return candidate;
  return compareHlc(candidate, current) > 0 ? candidate : current;
}

function collectPackTable<T extends { readonly hlcUpdated: HlcTimestamp; readonly deletedAt: HlcTimestamp | null }>(
  driver: SqlStorageDriver,
  selectSql: string,
  mapper: (row: SqlRow) => T,
  horizonHlc: HlcTimestamp,
  stats: { maxHlc: HlcTimestamp | null; kept: number; pruned: number }
): T[] {
  const out: T[] = [];
  for (const row of driver.query<SqlRow>(selectSql)) {
    const item = mapper(row);
    stats.maxHlc = maxHlcOf(stats.maxHlc, item.hlcUpdated);
    if (item.deletedAt === null || compareHlc(item.deletedAt, horizonHlc) >= 0) {
      out.push(item);
      if (item.deletedAt !== null) stats.kept += 1;
    } else {
      stats.pruned += 1;
    }
  }
  return out;
}

function readUnpushedLocalOps(driver: SqlStorageDriver): SyncJournalEntry[] {
  const rows = driver.query<SqlRow>(
    'SELECT * FROM sync_journal WHERE pushed_mask = 0 ORDER BY hlc ASC, op_id ASC LIMIT ?;',
    [MAX_SYNC_REPLAY_LOCAL_OPS]
  );
  return rows.map((row) => ({
    opId: String(row.op_id),
    hlc: String(row.hlc),
    deviceId: String(row.device_id),
    actorUserId: asStrOrNull(row.actor_user_id),
    entityTable: String(row.entity_table) as SyncJournalEntry['entityTable'],
    entityId: String(row.entity_id),
    opKind: String(row.op_kind) as SyncJournalEntry['opKind'],
    patch: safeParseJson<JsonObject>(row.patch_json, {}),
    schemaVersion: Number(row.schema_version ?? 1),
    pushedMask: Number(row.pushed_mask ?? 0),
  }));
}

/** Exporte SQLite en snapshot `.pack` (`DeflateRaw` + `SHA-256`, tombstones `>= 180` j conservés). */
export async function exportDeltaSnapshotPack(
  driver: SqlStorageDriver,
  zipCodec: ZipCodecContract,
  options: ExportDeltaPackOptions = {}
): Promise<ExportDeltaPackResult> {
  const nowMs = Math.trunc(options.nowMs ?? Date.now());
  const appVersion = options.appVersion?.trim() || DEFAULT_FALLBACK_APP_VERSION;
  const tombstoneHorizonHlc = computeTombstoneHorizonHlc(nowMs, options.tombstoneRetentionDays);
  checkSyncAbort(options.signal, 'Export snapshot .pack annulé.');

  const stats = { maxHlc: null as HlcTimestamp | null, kept: 0, pruned: 0 };
  const spaces = collectPackTable(
    driver, 'SELECT * FROM spaces ORDER BY id ASC;', rowToCanonicalSpace, tombstoneHorizonHlc, stats
  );
  checkSyncAbort(options.signal, 'Export snapshot .pack annulé.');
  const records = collectPackTable(
    driver, 'SELECT * FROM records ORDER BY id ASC;', rowToCanonicalRecord, tombstoneHorizonHlc, stats
  );
  checkSyncAbort(options.signal, 'Export snapshot .pack annulé.');
  const links = collectPackTable(
    driver, 'SELECT * FROM links ORDER BY id ASC;', rowToCanonicalLink, tombstoneHorizonHlc, stats
  );
  const mediaBlobs = collectPackTable(
    driver, 'SELECT * FROM media_blobs ORDER BY id ASC;', rowToMediaBlobMeta, tombstoneHorizonHlc, stats
  );

  const journalRow = driver.queryOne<{ max_hlc: string | null }>(
    'SELECT MAX(hlc) AS max_hlc FROM sync_journal;'
  );
  stats.maxHlc = maxHlcOf(stats.maxHlc, journalRow?.max_hlc ?? null);

  const fallbackDev = options.deviceId?.trim() || 'snapshot';
  const snapshotHlc =
    stats.maxHlc ?? formatHlc({ physicalMs: Math.max(0, nowMs), counter: 0, deviceId: fallbackDev });

  const dataFiles = {
    'data/spaces.jsonl': encodeJsonl(spaces),
    'data/records.jsonl': encodeJsonl(records),
    'data/links.jsonl': encodeJsonl(links),
    'data/media_blobs.jsonl': encodeJsonl(mediaBlobs),
  } as const;

  const sha256Data = await computePackDataSha256(dataFiles);
  checkSyncAbort(options.signal, 'Export snapshot .pack annulé.');

  const counts: DeltaPackCounts = {
    spaces: spaces.length,
    records: records.length,
    links: links.length,
    media_blobs: mediaBlobs.length,
    tombstones_kept: stats.kept,
    tombstones_pruned: stats.pruned,
  };

  const packManifest: DeltaPackManifest = {
    format_version: DELTA_SYNC_FORMAT_VERSION,
    app_version: appVersion,
    db_schema_version: CURRENT_DB_SCHEMA_VERSION,
    created_at_ms: nowMs,
    snapshot_hlc: snapshotHlc,
    tombstone_horizon_hlc: tombstoneHorizonHlc,
    counts,
    sha256_data: sha256Data,
  };

  const entries: ZipInputEntry[] = [
    { path: PACK_MANIFEST_PATH, data: utf8ToBytes(JSON.stringify(packManifest, null, 2)), mtimeMs: nowMs },
    { path: 'data/spaces.jsonl', data: dataFiles['data/spaces.jsonl'], mtimeMs: nowMs },
    { path: 'data/records.jsonl', data: dataFiles['data/records.jsonl'], mtimeMs: nowMs },
    { path: 'data/links.jsonl', data: dataFiles['data/links.jsonl'], mtimeMs: nowMs },
    { path: 'data/media_blobs.jsonl', data: dataFiles['data/media_blobs.jsonl'], mtimeMs: nowMs },
  ];

  const packBytes = await zipCodec.createZip(entries);
  const sha256 = await computeSha256Hex(packBytes);

  return { packBytes, sha256, packManifest, snapshotHlc, tombstoneHorizonHlc, counts };
}

interface VerifiedPackBundle {
  readonly manifest: DeltaPackManifest;
  readonly spaces: CanonicalSpace[];
  readonly records: CanonicalRecord[];
  readonly links: CanonicalLink[];
  readonly mediaBlobs: MediaBlobMeta[];
}

async function extractAndVerifyPack(
  packBytes: Uint8Array,
  zipCodec: ZipCodecContract,
  expectedSha256?: string
): Promise<VerifiedPackBundle> {
  if (expectedSha256) {
    const actualOuter = await computeSha256Hex(packBytes);
    if (actualOuter !== expectedSha256.trim().toLowerCase()) {
      throw new DeltaPackIntegrityError(
        'OUTER_SHA256_MISMATCH',
        'Intégrité du fichier .pack compromise : empreinte SHA-256 non conforme.'
      );
    }
  }

  const entries = await zipCodec.extractZip(packBytes);
  const byPath = new Map(entries.map((entry) => [entry.path, entry.data] as const));
  const manifestBytes = byPath.get(PACK_MANIFEST_PATH);
  if (!manifestBytes) {
    throw new DeltaPackIntegrityError('MISSING_DATA_FILE', 'Snapshot .pack invalide : pack_manifest.json manquant.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bytesToUtf8(manifestBytes));
  } catch {
    throw new DeltaPackIntegrityError('INVALID_PACK', 'pack_manifest.json illisible dans .pack.');
  }
  if (!isPlainJsonObject(parsed)) {
    throw new DeltaPackIntegrityError('INVALID_PACK', 'pack_manifest.json mal formé dans .pack.');
  }
  if (parsed.format_version !== DELTA_SYNC_FORMAT_VERSION) {
    throw new DeltaPackIntegrityError(
      'UNSUPPORTED_FORMAT',
      `Version .pack non prise en charge : ${String(parsed.format_version)}.`
    );
  }
  if (
    typeof parsed.sha256_data !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(parsed.sha256_data) ||
    typeof parsed.snapshot_hlc !== 'string' ||
    typeof parsed.tombstone_horizon_hlc !== 'string'
  ) {
    throw new DeltaPackIntegrityError('INVALID_PACK', 'Métadonnées pack_manifest.json invalides.');
  }

  for (const dataPath of PACK_DATA_PATHS) {
    if (!byPath.has(dataPath)) {
      throw new DeltaPackIntegrityError('MISSING_DATA_FILE', `Flux requis absent du .pack : ${dataPath}.`);
    }
  }

  const dataFiles = {
    'data/spaces.jsonl': byPath.get('data/spaces.jsonl')!,
    'data/records.jsonl': byPath.get('data/records.jsonl')!,
    'data/links.jsonl': byPath.get('data/links.jsonl')!,
    'data/media_blobs.jsonl': byPath.get('data/media_blobs.jsonl')!,
  } as const;

  if ((await computePackDataSha256(dataFiles)) !== parsed.sha256_data.toLowerCase()) {
    throw new DeltaPackIntegrityError('CHECKSUM_MISMATCH', 'Intégrité compromise : sha256_data .pack invalide.');
  }

  return {
    manifest: parsed as unknown as DeltaPackManifest,
    spaces: parseJsonl(dataFiles['data/spaces.jsonl'], 'data/spaces.jsonl').map(parseSpace),
    records: parseJsonl(dataFiles['data/records.jsonl'], 'data/records.jsonl').map(parseRecord),
    links: parseJsonl(dataFiles['data/links.jsonl'], 'data/links.jsonl').map(parseLink),
    mediaBlobs: parseJsonl(dataFiles['data/media_blobs.jsonl'], 'data/media_blobs.jsonl').map(parseMedia),
  };
}

/**
 * Réconcilie atomiquement SQLite depuis `.pack` (`SHA-256` vérifié), rejoue les opérations
 * locales `pushed_mask = 0` sans écho ni résurrection, puis purge et ré-indexe `derived_fts`.
 */
export async function importDeltaSnapshotPack(
  driver: SqlStorageDriver,
  packBytes: Uint8Array,
  zipCodec: ZipCodecContract,
  options: ImportDeltaPackOptions = {}
): Promise<ImportDeltaPackResult> {
  checkSyncAbort(options.signal, 'Import snapshot .pack annulé.');
  const bundle = await extractAndVerifyPack(packBytes, zipCodec, options.expectedSha256);
  checkSyncAbort(options.signal, 'Import snapshot .pack annulé.');

  const shouldReplay = options.replayUnpushedLocalOps !== false;
  let replayedLocalOpsCount = 0;
  let rebuiltFtsCount = 0;

  driver.transaction(() => {
    const unpushedOps = shouldReplay ? readUnpushedLocalOps(driver) : [];

    driver.exec('DELETE FROM derived_fts;');
    driver.exec('DELETE FROM derived_field_values;');
    driver.exec('DELETE FROM records;');
    driver.exec('DELETE FROM links;');
    driver.exec('DELETE FROM spaces;');
    driver.exec('DELETE FROM media_blobs;');
    driver.exec('DELETE FROM sync_journal WHERE pushed_mask != 0;');

    for (const space of bundle.spaces) {
      checkSyncAbort(options.signal, 'Import snapshot .pack annulé.');
      driver.exec(UPSERT_SPACE_SQL, spaceToUpsertParams(space));
    }
    for (const record of bundle.records) {
      checkSyncAbort(options.signal, 'Import snapshot .pack annulé.');
      driver.exec(UPSERT_RECORD_SQL, recordToUpsertParams(record));
    }
    for (const link of bundle.links) {
      checkSyncAbort(options.signal, 'Import snapshot .pack annulé.');
      driver.exec(UPSERT_LINK_SQL, linkToUpsertParams(link));
    }
    for (const media of bundle.mediaBlobs) {
      checkSyncAbort(options.signal, 'Import snapshot .pack annulé.');
      driver.exec(UPSERT_MEDIA_SQL, mediaToUpsertParams(media));
    }

    if (shouldReplay && unpushedOps.length > 0 && options.replayLocalOps) {
      replayedLocalOpsCount = options.replayLocalOps(unpushedOps);
    }
    rebuiltFtsCount = rebuildDeltaSyncDerivedFts(driver);
  });

  return {
    packManifest: bundle.manifest,
    snapshotHlc: bundle.manifest.snapshot_hlc,
    tombstoneHorizonHlc: bundle.manifest.tombstone_horizon_hlc,
    replayedLocalOpsCount,
    rebuiltFtsCount,
  };
}
