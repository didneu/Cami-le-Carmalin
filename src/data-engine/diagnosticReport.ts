/**
 * @file src/data-engine/diagnosticReport.ts
 * @description Générateur de rapport de diagnostic technique local strictement anonymisé
 *   (`ANNEXE_2 §12.7`), tampon circulaire des 20 dernières erreurs techniques et évaluation
 *   SQL ultra-rapide (< 1 ms) du seuil d'alerte Corbeille et médias orphelins (`ANNEXE_2 §12.6`).
 *   Garantie absolue : liste blanche stricte, zéro appel réseau, zéro donnée personnelle.
 */

import type {
  AnonymizedDiagnosticReport,
  AnonymizedErrorLogEntry,
  AnonymizedErrorSource,
  DeltaSyncTransportKind,
  DiagnosticEntityCounts,
  DiagnosticQuotaUsage,
} from '../contracts/workers.ts';
import { getDeviceKv, setDeviceKv } from './spacesRepository.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';

export const DIAG_ERRORS_KV_KEY = 'diag_errors';
export const MAX_ANONYMIZED_ERRORS = 20;
export const DEFAULT_TRASH_BYTE_THRESHOLD = 50 * 1024 * 1024; // 50 Mo
export const DEFAULT_TRASH_COUNT_THRESHOLD = 200; // 200 éléments

export const ALLOWED_ERROR_SOURCES: ReadonlySet<AnonymizedErrorSource> = new Set([
  'window',
  'promise',
  'data_worker',
  'compute_worker',
  'rpc_timeout',
  'hlc_drift',
  'quota',
]);

export interface RecordAnonymizedErrorInput {
  readonly code: string;
  readonly source: AnonymizedErrorSource;
  readonly atMs?: number;
}

export interface TrashThresholds {
  readonly byteThreshold?: number;
  readonly countThreshold?: number;
}

export interface TrashThresholdWarning {
  readonly warning: boolean;
  readonly exceedsThreshold: boolean;
  readonly totalItemsCount: number;
  readonly totalBytes: number;
  readonly byteThreshold: number;
  readonly countThreshold: number;
}

export interface DiagnosticRuntimeInfo {
  readonly appVersion?: string;
  readonly platformOs?: string;
  readonly browserEngine?: string;
  readonly storageMode?: 'opfs-sahpool' | 'opfs_blocked';
  readonly storagePersisted?: boolean;
  readonly sqliteBytes?: number;
  readonly mediaBytes?: number;
  readonly trashAndOrphanBytes?: number;
  readonly browserQuotaBytes?: number | null;
  readonly quickCheckStatus?: 'ok' | 'corrupted' | 'unknown';
  readonly swState?: 'active' | 'waiting' | 'unsupported' | 'unregistered';
  readonly syncTransportType?: DeltaSyncTransportKind;
}

function isValidErrorEntry(entry: unknown): entry is AnonymizedErrorLogEntry {
  if (!entry || typeof entry !== 'object') return false;
  const e = entry as Record<string, unknown>;
  return (
    typeof e.atMs === 'number' &&
    Number.isFinite(e.atMs) &&
    typeof e.code === 'string' &&
    typeof e.source === 'string' &&
    ALLOWED_ERROR_SOURCES.has(e.source as AnonymizedErrorSource)
  );
}

function getSqliteDbSizeBytes(driver: SqlStorageDriver): number {
  try {
    const pageCountRow = driver.queryOne<{ page_count: number }>('PRAGMA page_count;');
    const pageSizeRow = driver.queryOne<{ page_size: number }>('PRAGMA page_size;');
    const pageCount = Number(pageCountRow?.page_count ?? 0);
    const pageSize = Number(pageSizeRow?.page_size ?? 0);
    if (pageCount > 0 && pageSize > 0) {
      return pageCount * pageSize;
    }
  } catch {
    // Tolérance si PRAGMA non disponible
  }
  return 0;
}

/**
 * Conserve un tampon circulaire strict des 20 dernières erreurs techniques dans `local_device_kv`.
 * Filtrage strict par liste blanche : `atMs`, `code` alphanumérique/underscore (max 64 car.), `source` typée.
 * Zéro message libre ni trace de pile (garantie anti-fuite de données personnelles ou chemins disque).
 */
export function recordAnonymizedError(
  driver: SqlStorageDriver,
  entry: RecordAnonymizedErrorInput,
  nowMs?: number
): void {
  const effectiveNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? Math.trunc(nowMs) : Date.now();
  const rawCode = typeof entry.code === 'string' ? entry.code : 'UNKNOWN_ERROR';
  const cleanCode = rawCode.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 64) || 'UNKNOWN_ERROR';
  const cleanSource: AnonymizedErrorSource = ALLOWED_ERROR_SOURCES.has(entry.source)
    ? entry.source
    : 'data_worker';
  const cleanAtMs =
    typeof entry.atMs === 'number' && Number.isFinite(entry.atMs)
      ? Math.trunc(entry.atMs)
      : effectiveNow;

  const sanitizedEntry: AnonymizedErrorLogEntry = {
    atMs: cleanAtMs,
    code: cleanCode,
    source: cleanSource,
  };

  const existing = getDeviceKv<AnonymizedErrorLogEntry[]>(driver, DIAG_ERRORS_KV_KEY);
  const currentList = Array.isArray(existing) ? existing.filter(isValidErrorEntry) : [];
  currentList.push(sanitizedEntry);

  const truncated =
    currentList.length > MAX_ANONYMIZED_ERRORS
      ? currentList.slice(-MAX_ANONYMIZED_ERRORS)
      : currentList;

  setDeviceKv(driver, DIAG_ERRORS_KV_KEY, truncated, effectiveNow);
}

/**
 * Évalue en < 1 ms par simple agrégation SQL le volume cumulé des éléments en Corbeille
 * et des médias orphelins éligibles au nettoyage (seuil >= 50 Mo ou >= 200 éléments, ANNEXE_2 §12.6).
 */
export function computeTrashThresholdWarning(
  driver: SqlStorageDriver,
  thresholds?: TrashThresholds
): TrashThresholdWarning {
  const byteThreshold = thresholds?.byteThreshold ?? DEFAULT_TRASH_BYTE_THRESHOLD;
  const countThreshold = thresholds?.countThreshold ?? DEFAULT_TRASH_COUNT_THRESHOLD;

  const trashRecordsRow = driver.queryOne<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM records WHERE status_code = 'supprime' AND deleted_at IS NULL;"
  );
  const orphanMediaRow = driver.queryOne<{ cnt: number; bytes: number }>(
    "SELECT COUNT(*) AS cnt, COALESCE(SUM(byte_size), 0) AS bytes FROM media_blobs WHERE storage_state = 'orphan_pending_gc' AND deleted_at IS NULL;"
  );
  const trashMediaRow = driver.queryOne<{ bytes: number }>(
    `SELECT COALESCE(SUM(m.byte_size), 0) AS bytes FROM media_blobs m
     WHERE m.deleted_at IS NULL
       AND m.storage_state != 'orphan_pending_gc'
       AND m.id IN (
         SELECT l.target_id FROM links l
         JOIN records r ON r.id = l.source_id
         WHERE r.status_code = 'supprime' AND r.deleted_at IS NULL AND l.deleted_at IS NULL
       );`
  );

  const trashRecordsCount = Number(trashRecordsRow?.cnt ?? 0);
  const orphanMediaCount = Number(orphanMediaRow?.cnt ?? 0);
  const orphanBytes = Number(orphanMediaRow?.bytes ?? 0);
  const trashMediaBytes = Number(trashMediaRow?.bytes ?? 0);

  const totalItemsCount = trashRecordsCount + orphanMediaCount;
  const totalBytes = orphanBytes + trashMediaBytes;
  const warning = totalItemsCount >= countThreshold || totalBytes >= byteThreshold;

  return {
    warning,
    exceedsThreshold: warning,
    totalItemsCount,
    totalBytes,
    byteThreshold,
    countThreshold,
  };
}

/**
 * Construit un rapport de diagnostic technique local 100 % anonymisé (`ANNEXE_2 §12.7`).
 * Liste blanche stricte : uniquement versions, états de stockage, compteurs d'entités et codes d'erreur.
 * Zéro appel réseau, zéro titre, zéro nom, zéro email, zéro identifiant de Carnet ni chemin disque.
 */
export function buildAnonymizedDiagnosticReport(
  driver: SqlStorageDriver,
  runtimeInfo?: DiagnosticRuntimeInfo
): AnonymizedDiagnosticReport {
  const dbSchemaVersion = driver.getUserVersion();

  let quickCheckStatus: 'ok' | 'corrupted' | 'unknown' = runtimeInfo?.quickCheckStatus ?? 'unknown';
  if (!runtimeInfo?.quickCheckStatus) {
    try {
      quickCheckStatus = driver.quickCheck() === 'ok' ? 'ok' : 'corrupted';
    } catch {
      quickCheckStatus = 'corrupted';
    }
  }

  const sqliteBytes = runtimeInfo?.sqliteBytes ?? getSqliteDbSizeBytes(driver);
  let mediaBytes = runtimeInfo?.mediaBytes;
  if (mediaBytes === undefined) {
    const row = driver.queryOne<{ total: number }>(
      'SELECT COALESCE(SUM(byte_size), 0) AS total FROM media_blobs WHERE deleted_at IS NULL;'
    );
    mediaBytes = Number(row?.total ?? 0);
  }

  const trashAndOrphanBytes =
    runtimeInfo?.trashAndOrphanBytes ?? computeTrashThresholdWarning(driver).totalBytes;

  const quotaUsageBytes: DiagnosticQuotaUsage = {
    sqliteBytes,
    mediaBytes,
    trashAndOrphanBytes,
    browserQuotaBytes: runtimeInfo?.browserQuotaBytes ?? null,
  };

  const carnetsRow = driver.queryOne<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM spaces WHERE kind = 'carnet' AND deleted_at IS NULL;"
  );
  const recordsRow = driver.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM records WHERE deleted_at IS NULL;'
  );
  const linksRow = driver.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM links WHERE deleted_at IS NULL;'
  );
  const mediaBlobsRow = driver.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM media_blobs WHERE deleted_at IS NULL;'
  );

  const counts: DiagnosticEntityCounts = {
    carnets: Number(carnetsRow?.cnt ?? 0),
    records: Number(recordsRow?.cnt ?? 0),
    links: Number(linksRow?.cnt ?? 0),
    mediaBlobs: Number(mediaBlobsRow?.cnt ?? 0),
  };

  const storedErrors = getDeviceKv<AnonymizedErrorLogEntry[]>(driver, DIAG_ERRORS_KV_KEY);
  const recentErrors: readonly AnonymizedErrorLogEntry[] = (
    Array.isArray(storedErrors) ? storedErrors.filter(isValidErrorEntry) : []
  ).slice(-MAX_ANONYMIZED_ERRORS);

  return {
    appVersion: runtimeInfo?.appVersion ?? '2.0.0.0',
    dbSchemaVersion,
    platformOs: runtimeInfo?.platformOs ?? 'unknown',
    browserEngine: runtimeInfo?.browserEngine ?? 'unknown',
    storageMode: runtimeInfo?.storageMode ?? 'opfs-sahpool',
    storagePersisted: runtimeInfo?.storagePersisted ?? false,
    quotaUsageBytes,
    quickCheckStatus,
    swState: runtimeInfo?.swState ?? 'unregistered',
    syncTransportType: runtimeInfo?.syncTransportType ?? 'none',
    counts,
    recentErrors,
  };
}
