/**
 * @file src/data-engine/data.worker.ts
 * @description Web Worker ES permanent `DataWorker` (Worker n°1 du Magasin Canonique) :
 *   - ouvre `OpfsSahpoolDriver` uniquement sur commande RPC `'init'` (contrôle multi-onglets `opfsGuards.ts`) ;
 *   - copie OPFS pré-migration auto, `initializeCanonicalDatabase`, purge brouillons expirés (`> 14` j) ;
 *   - interception systématique `isQuotaExceededError(err)` -> `'QUOTA_EXCEEDED'` sans crasher le Worker ;
 *   - 100 % indépendant de `src/i18n/` (`sync_dictionary_labels`) et extensible via `registerHandler`.
 */

import type { HlcTimestamp } from '../contracts/core.ts';
import type { ProgressEvent } from '../contracts/commands.ts';
import type {
  DataDictionaryLabelMap,
  DataWorkerErrorResponse,
  DataWorkerMessage,
  DataWorkerProgressNotification,
  DataWorkerRequest,
  DataWorkerResponse,
  DataWorkerSuccessResponse,
} from '../contracts/workers.ts';
import { createHlcClock, type HlcClock } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { buildAnonymizedDiagnosticReport } from './diagnosticReport.ts';
import { purgeExpiredFormDrafts } from './formDraftsStore.ts';
import {
  isQuotaExceededError,
  openOpfsSahpoolDriver,
  type OpfsSahpoolDriver,
} from './opfsSahpoolDriver.ts';
import {
  purgeBriqueFacetZeroTrace,
  queryRecordsPage,
  upsertLink,
  upsertRecord,
} from './recordsRepository.ts';
import { CURRENT_DB_SCHEMA_VERSION, initializeCanonicalDatabase } from './schemaDdl.ts';
import { getDeviceKv, setDeviceKv, upsertSpace } from './spacesRepository.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';
import type { SyncWriteContext } from './syncJournalWriter.ts';

export interface DataWorkerDriverLike extends SqlStorageDriver {
  writePreMigrationSnapshot(fromVersion: number): Promise<string>;
  restorePreMigrationSnapshot(snapshotName?: string): Promise<boolean>;
}

export type DataWorkerInitSuccessResponse = Extract<DataWorkerSuccessResponse, { kind: 'init' }> & {
  readonly quickCheckStatus: 'ok' | 'corrupted';
};

export interface DataWorkerHandlerContext {
  getDriver(): DataWorkerDriverLike | null;
  requireDriver(): DataWorkerDriverLike;
  getDictionaryLabels(): DataDictionaryLabelMap;
  emitProgress(event: ProgressEvent): void;
  now(): number;
}

export type DataWorkerRequestHandler<K extends DataWorkerRequest['kind']> = (
  request: Extract<DataWorkerRequest, { kind: K }>,
  context: DataWorkerHandlerContext
) => Promise<Extract<DataWorkerSuccessResponse, { kind: K }>> | Extract<DataWorkerSuccessResponse, { kind: K }>;

export interface DataWorkerControllerOptions {
  readonly openDriver?: (dbName?: string) => Promise<DataWorkerDriverLike>;
  readonly postMessage?: (message: DataWorkerMessage) => void;
  readonly now?: () => number;
}

export interface DataWorkerController {
  handleRequest(request: DataWorkerRequest): Promise<DataWorkerResponse>;
  registerHandler<K extends DataWorkerRequest['kind']>(kind: K, handler: DataWorkerRequestHandler<K>): void;
  emitProgress(event: ProgressEvent): void;
  getDictionaryLabels(): DataDictionaryLabelMap;
  isInitialized(): boolean;
}

interface WorkerScopeLike {
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  postMessage(message: unknown): void;
}

export class DataWorkerCodedError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'DataWorkerCodedError';
    this.code = code;
  }
}

function getWorkerGlobalScope(): WorkerScopeLike | null {
  const g = globalThis as unknown as Partial<WorkerScopeLike>;
  return typeof g.postMessage === 'function' && 'onmessage' in g ? (g as WorkerScopeLike) : null;
}

function isDataWorkerRequest(value: unknown): value is DataWorkerRequest {
  if (!value || typeof value !== 'object') return false;
  const msg = value as { requestId?: unknown; kind?: unknown };
  return typeof msg.requestId === 'string' && typeof msg.kind === 'string';
}

function hasExistingSchemaObjects(driver: SqlStorageDriver): boolean {
  const row = driver.queryOne<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'"
  );
  return (row?.cnt ?? 0) > 0;
}

function formatSnapshotFileName(fromVersion: number): string {
  if (!Number.isInteger(fromVersion) || fromVersion < 0) {
    throw new DataWorkerCodedError('INVALID_VERSION', `Version pré-migration invalide : ${String(fromVersion)}`);
  }
  return `cami_pre_migration_v${fromVersion}.sqlite`;
}

function toErrorResponse(requestId: string, err: unknown): DataWorkerErrorResponse {
  if (isQuotaExceededError(err)) {
    const detail = err instanceof Error && err.message ? err.message : 'Quota de stockage local dépassé.';
    return { requestId, ok: false, code: 'QUOTA_EXCEEDED', error: detail };
  }
  if (err instanceof DataWorkerCodedError) {
    return { requestId, ok: false, code: err.code, error: err.message };
  }
  return {
    requestId,
    ok: false,
    code: 'WORKER_EXECUTION_ERROR',
    error: err instanceof Error ? err.message : String(err),
  };
}

/**
 * Instancie le contrôleur `DataWorker` (SQLite reste fermé jusqu'à réception explicite de `'init'`).
 */
export function createDataWorkerController(
  options: DataWorkerControllerOptions = {}
): DataWorkerController {
  const openDriver = options.openDriver ?? ((dbName?: string): Promise<OpfsSahpoolDriver> => openOpfsSahpoolDriver(dbName));
  const postOut = options.postMessage ?? ((msg: DataWorkerMessage) => getWorkerGlobalScope()?.postMessage(msg));
  const nowFn = options.now ?? Date.now;

  let activeDriver: DataWorkerDriverLike | null = null;
  let dictionaryLabels: DataDictionaryLabelMap = {};
  let lastQuickCheck: { status: 'ok' | 'corrupted' | 'unknown'; details?: string } = { status: 'unknown' };
  let hlcClock: HlcClock | null = null;
  let cachedDeviceId: string | null = null;

  const resolveSyncContext = (driver: SqlStorageDriver, explicitHlc?: HlcTimestamp): SyncWriteContext => {
    const nowMs = Math.trunc(nowFn());
    if (!cachedDeviceId) {
      const stored = getDeviceKv<string>(driver, 'device_id');
      cachedDeviceId = typeof stored === 'string' && stored.length > 0 ? stored : generateUuidV7(nowMs);
      if (stored !== cachedDeviceId) setDeviceKv(driver, 'device_id', cachedDeviceId, nowMs);
    }
    if (!hlcClock) hlcClock = createHlcClock(cachedDeviceId, nowFn);
    const activeUserId = getDeviceKv<string | null>(driver, 'active_user_id') ?? null;
    const hlc = explicitHlc && explicitHlc.trim().length > 0 ? explicitHlc : hlcClock.tick();
    return { deviceId: cachedDeviceId, hlc, actorUserId: typeof activeUserId === 'string' ? activeUserId : null, nowMs };
  };

  const extraHandlers = new Map<
    DataWorkerRequest['kind'],
    (req: DataWorkerRequest, ctx: DataWorkerHandlerContext) => Promise<DataWorkerSuccessResponse> | DataWorkerSuccessResponse
  >();

  const emitProgress = (event: ProgressEvent): void => {
    const notification: DataWorkerProgressNotification = { kind: 'progress_event', event };
    postOut(notification);
  };

  const requireDriver = (): DataWorkerDriverLike => {
    if (!activeDriver) {
      throw new DataWorkerCodedError(
        'DB_NOT_INITIALIZED',
        'Base SQLite OPFS non initialisée (commande RPC "init" requise).'
      );
    }
    return activeDriver;
  };

  const context: DataWorkerHandlerContext = {
    getDriver: () => activeDriver,
    requireDriver,
    getDictionaryLabels: () => dictionaryLabels,
    emitProgress,
    now: nowFn,
  };

  const handleInit = async (
    req: Extract<DataWorkerRequest, { kind: 'init' }>
  ): Promise<DataWorkerInitSuccessResponse> => {
    if (activeDriver) {
      activeDriver.close();
      activeDriver = null;
    }

    const driver = await openDriver(req.dbName);
    activeDriver = driver;

    const previousVersion = driver.getUserVersion();
    const isNonVirgin = previousVersion > 0 || hasExistingSchemaObjects(driver);
    if (isNonVirgin && previousVersion < CURRENT_DB_SCHEMA_VERSION && driver.quickCheck() === 'ok') {
      await driver.writePreMigrationSnapshot(previousVersion);
    }

    const initResult = initializeCanonicalDatabase(driver, { now: nowFn });
    const isHealthy = initResult.quickCheckStatus === 'ok';
    lastQuickCheck = isHealthy ? { status: 'ok' } : { status: 'corrupted', details: initResult.quickCheckStatus };

    if (isHealthy) purgeExpiredFormDrafts(driver, nowFn());

    return {
      requestId: req.requestId,
      kind: 'init',
      ok: true,
      schemaVersion: initResult.currentVersion,
      quickCheckStatus: isHealthy ? 'ok' : 'corrupted',
    };
  };

  const handleQuickCheck = (
    req: Extract<DataWorkerRequest, { kind: 'quick_check' }>
  ): Extract<DataWorkerSuccessResponse, { kind: 'quick_check' }> => {
    if (!activeDriver) {
      return {
        requestId: req.requestId,
        kind: 'quick_check',
        ok: true,
        status: lastQuickCheck.status,
        ...(lastQuickCheck.details ? { details: lastQuickCheck.details } : {}),
      };
    }
    const raw = activeDriver.quickCheck();
    const isOk = raw === 'ok';
    lastQuickCheck = isOk ? { status: 'ok' } : { status: 'corrupted', details: raw };
    return {
      requestId: req.requestId,
      kind: 'quick_check',
      ok: true,
      status: lastQuickCheck.status,
      ...(isOk ? {} : { details: raw }),
    };
  };

  const handleRequest = async (request: DataWorkerRequest): Promise<DataWorkerResponse> => {
    try {
      const customHandler = extraHandlers.get(request.kind);
      if (customHandler) return await customHandler(request, context);

      switch (request.kind) {
        case 'init':
          return await handleInit(request);
        case 'quick_check':
          return handleQuickCheck(request);
        case 'query_records': {
          const page = queryRecordsPage(requireDriver(), request.query);
          return { requestId: request.requestId, kind: 'query_records', ok: true, page };
        }
        case 'upsert_record': {
          const driver = requireDriver();
          const saved = upsertRecord(driver, request.record, resolveSyncContext(driver, request.record.hlcUpdated));
          return { requestId: request.requestId, kind: 'upsert_record', ok: true, recordId: saved.id, hlc: saved.hlcUpdated };
        }
        case 'upsert_space': {
          const driver = requireDriver();
          const saved = upsertSpace(driver, request.space, resolveSyncContext(driver, request.space.hlcUpdated));
          return { requestId: request.requestId, kind: 'upsert_space', ok: true, spaceId: saved.id, hlc: saved.hlcUpdated };
        }
        case 'upsert_link': {
          const driver = requireDriver();
          const saved = upsertLink(driver, request.link, resolveSyncContext(driver, request.link.hlcUpdated));
          return { requestId: request.requestId, kind: 'upsert_link', ok: true, linkId: saved.id, hlc: saved.hlcUpdated };
        }
        case 'purge_brique_facet': {
          const driver = requireDriver();
          const res = purgeBriqueFacetZeroTrace(driver, request.carnetId, request.briqueId, resolveSyncContext(driver));
          return { requestId: request.requestId, kind: 'purge_brique_facet', ok: true, purgedCount: res.purgedRecordsCount };
        }
        case 'get_device_kv':
          return { requestId: request.requestId, kind: 'get_device_kv', ok: true, value: getDeviceKv(requireDriver(), request.key) };
        case 'set_device_kv':
          setDeviceKv(requireDriver(), request.key, request.value, nowFn());
          return { requestId: request.requestId, kind: 'set_device_kv', ok: true };
        case 'sync_dictionary_labels':
          dictionaryLabels = { ...request.labels };
          return { requestId: request.requestId, kind: 'sync_dictionary_labels', ok: true };
        case 'get_diagnostic_report': {
          const report = buildAnonymizedDiagnosticReport(requireDriver());
          return { requestId: request.requestId, kind: 'get_diagnostic_report', ok: true, report };
        }
        case 'create_pre_migration_backup': {
          const backupPath = await requireDriver().writePreMigrationSnapshot(request.fromVersion);
          return { requestId: request.requestId, kind: 'create_pre_migration_backup', ok: true, backupPath };
        }
        case 'restore_pre_migration_backup': {
          const driver = requireDriver();
          const snapshotName = request.fromVersion !== undefined ? formatSnapshotFileName(request.fromVersion) : undefined;
          const restored = await driver.restorePreMigrationSnapshot(snapshotName);
          if (!restored) {
            throw new DataWorkerCodedError(
              'BACKUP_NOT_FOUND',
              snapshotName ? `Copie pré-migration introuvable : ${snapshotName}` : 'Aucune copie pré-migration disponible.'
            );
          }
          driver.exec('PRAGMA foreign_keys = OFF;');
          const check = driver.quickCheck();
          lastQuickCheck = check === 'ok' ? { status: 'ok' } : { status: 'corrupted', details: check };
          return { requestId: request.requestId, kind: 'restore_pre_migration_backup', ok: true };
        }
        case 'shutdown_for_handoff':
          if (activeDriver) {
            activeDriver.close();
            activeDriver = null;
          }
          cachedDeviceId = null;
          hlcClock = null;
          lastQuickCheck = { status: 'unknown' };
          return { requestId: request.requestId, kind: 'shutdown_for_handoff', ok: true };
        default:
          throw new DataWorkerCodedError('NOT_IMPLEMENTED', `Commande DataWorker non enregistrée : "${request.kind}".`);
      }
    } catch (err) {
      return toErrorResponse(request.requestId, err);
    }
  };

  const registerHandler = <K extends DataWorkerRequest['kind']>(
    kind: K,
    handler: DataWorkerRequestHandler<K>
  ): void => {
    extraHandlers.set(kind, (req, ctx) =>
      handler(req as Extract<DataWorkerRequest, { kind: K }>, ctx)
    );
  };

  return {
    handleRequest,
    registerHandler,
    emitProgress,
    getDictionaryLabels: () => ({ ...dictionaryLabels }),
    isInitialized: () => activeDriver !== null,
  };
}

export const dataWorkerController: DataWorkerController = createDataWorkerController();

/** Poste un `ProgressEvent` vers le thread principal (`ProgressBus`). */
export function emitProgress(event: ProgressEvent): void {
  dataWorkerController.emitProgress(event);
}

const workerScope = getWorkerGlobalScope();
if (workerScope) {
  workerScope.onmessage = (event) => {
    if (!isDataWorkerRequest(event.data)) return;
    void dataWorkerController.handleRequest(event.data).then((response) => {
      workerScope.postMessage(response);
    });
  };
}
