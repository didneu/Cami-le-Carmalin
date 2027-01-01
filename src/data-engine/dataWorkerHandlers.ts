/**
 * @file src/data-engine/dataWorkerHandlers.ts
 * @description Gestionnaires RPC extraits de `data.worker.ts` (scission préventive 4.1a.7) :
 *   - exécution typée de toutes les commandes `DataWorkerRequest` (dont `get_record_by_recurrence_origin_key`,
 *     `preserveUpdatedAtMs` sur `upsert_record`, `instanceId` sur `purge_brique_facet`, `PaginatedRecordsQuery` `I.3`) ;
 *   - traduction Fail-Closed de `VALIDATION_ERROR:` et `isQuotaExceededError(err)` en `DataWorkerErrorResponse`.
 */

import type { HlcTimestamp } from '../contracts/core.ts';
import type { ProgressEvent } from '../contracts/commands.ts';
import type { SpaceKind, ZipCodecContract } from '../contracts/store.ts';
import type {
  DataDictionaryLabelMap, DataWorkerErrorResponse, DataWorkerMessage,
  DataWorkerRequest, DataWorkerResponse, DataWorkerSuccessResponse,
} from '../contracts/workers.ts';
import type { HlcClock } from '../compute/hlc.ts';
import { parseBriqueModuleKey } from '../compute/moduleKeyUtils.ts';
import { exportCanonicalBackupZip } from './backupZipExporter.ts';
import { importCanonicalBackupZip } from './backupZipImporter.ts';
import { buildAnonymizedDiagnosticReport } from './diagnosticReport.ts';
import { purgeExpiredFormDrafts } from './formDraftsStore.ts';
import { isQuotaExceededError } from './opfsSahpoolDriver.ts';
import { formatPreMigrationSnapshotName, hasExistingSchemaObjects } from './recordMappers.ts';
import {
  countIncomingLinks, deleteLinkTombstone, deleteRecordTombstone, getLinksForRecord,
  getRecordById, getRecordByRecurrenceOriginKey, purgeBriqueFacetZeroTrace,
  queryRecordsPage, upsertLink, upsertRecord,
} from './recordsRepository.ts';
import { CURRENT_DB_SCHEMA_VERSION, initializeCanonicalDatabase } from './schemaDdl.ts';
import {
  deleteCarnetZeroTrace, deleteSpaceTombstone, getDeviceKv,
  getSpaceById, listSpacesByKind, setDeviceKv, upsertSpace,
} from './spacesRepository.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';
import { dispatchExtendedDataWorkerRequest } from './dataWorkerExtendedHandlers.ts';
import { dispatchDeltaSyncRpcRequest } from './deltaSyncRpcHandlers.ts';
import { appendSyncOp, type SyncWriteContext } from './syncJournalWriter.ts';

const ALL_SPACE_KINDS: readonly SpaceKind[] = [
  'carnet', 'meta_carnet', 'user_profile', 'user_blueprint',
  'user_module', 'shared_catalog', 'app_global_preferences',
];

export interface DataWorkerDriverLike extends SqlStorageDriver {
  writePreMigrationSnapshot(fromVersion: number): Promise<string>;
  restorePreMigrationSnapshot(snapshotName?: string): Promise<boolean>;
}

export type DataWorkerInitSuccessResponse = Extract<DataWorkerSuccessResponse, { kind: 'init' }>;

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
  /** Codec ZIP utilisé par défaut (`nativeZipCodec`, Option Z1), surchargeable ou désactivable (`null`) en test. */
  readonly zipCodec?: ZipCodecContract | null;
  /** Version applicative propagée au rapport de diagnostic et aux exports `.zip`. */
  readonly appVersion?: string;
}

export interface DataWorkerController {
  handleRequest(request: DataWorkerRequest): Promise<DataWorkerResponse>;
  registerHandler<K extends DataWorkerRequest['kind']>(kind: K, handler: DataWorkerRequestHandler<K>): void;
  emitProgress(event: ProgressEvent): void;
  getDictionaryLabels(): DataDictionaryLabelMap;
  isInitialized(): boolean;
}

export class DataWorkerCodedError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'DataWorkerCodedError';
    this.code = code;
  }
}

export interface DataWorkerRuntimeState {
  activeDriver: DataWorkerDriverLike | null;
  dictionaryLabels: DataDictionaryLabelMap;
  runtimeAppVersion: string;
  lastQuickCheck: { status: 'ok' | 'corrupted' | 'unknown'; details?: string };
  hlcClock: HlcClock | null;
  cachedDeviceId: string | null;
}

export interface DataWorkerRuntimeDeps {
  openDriver(dbName?: string): Promise<DataWorkerDriverLike>;
  emitProgress(event: ProgressEvent): void;
  now(): number;
  requireDriver(): DataWorkerDriverLike;
  requireZipCodec(): ZipCodecContract;
  resolveSyncContext(driver: SqlStorageDriver, explicitHlc?: HlcTimestamp): SyncWriteContext;
}

function toSnapshotFileName(fromVersion: number): string {
  try {
    return formatPreMigrationSnapshotName(fromVersion);
  } catch {
    throw new DataWorkerCodedError('INVALID_VERSION', `Version pré-migration invalide : ${String(fromVersion)}`);
  }
}

export function toDataWorkerErrorResponse(requestId: string, err: unknown): DataWorkerErrorResponse {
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

export async function handleInit(
  req: Extract<DataWorkerRequest, { kind: 'init' }>,
  state: DataWorkerRuntimeState,
  deps: DataWorkerRuntimeDeps
): Promise<DataWorkerInitSuccessResponse> {
  if (state.activeDriver) {
    state.activeDriver.close();
    state.activeDriver = null;
  }
  if (req.appVersion && req.appVersion.trim().length > 0) {
    state.runtimeAppVersion = req.appVersion.trim();
  }

  const driver = await deps.openDriver(req.dbName);
  state.activeDriver = driver;

  const previousVersion = driver.getUserVersion();
  const isNonVirgin = previousVersion > 0 || hasExistingSchemaObjects(driver);
  let preCheckedOk = false;

  if (isNonVirgin) {
    const check = driver.quickCheck();
    if (check !== 'ok') {
      state.lastQuickCheck = { status: 'corrupted', details: check };
      return {
        requestId: req.requestId,
        kind: 'init',
        ok: true,
        schemaVersion: previousVersion,
        quickCheckStatus: 'corrupted',
      };
    }
    preCheckedOk = true;
    if (previousVersion < CURRENT_DB_SCHEMA_VERSION) {
      await driver.writePreMigrationSnapshot(previousVersion);
    }
  }

  const initResult = initializeCanonicalDatabase(driver, { now: deps.now, skipInitialQuickCheck: preCheckedOk });
  const isHealthy = initResult.quickCheckStatus === 'ok';
  state.lastQuickCheck = isHealthy ? { status: 'ok' } : { status: 'corrupted', details: initResult.quickCheckStatus };
  if (isHealthy) purgeExpiredFormDrafts(driver, deps.now());

  return {
    requestId: req.requestId,
    kind: 'init',
    ok: true,
    schemaVersion: initResult.currentVersion,
    quickCheckStatus: isHealthy ? 'ok' : 'corrupted',
  };
}

export function handleQuickCheck(
  req: Extract<DataWorkerRequest, { kind: 'quick_check' }>,
  state: DataWorkerRuntimeState
): Extract<DataWorkerSuccessResponse, { kind: 'quick_check' }> {
  if (!state.activeDriver) {
    return {
      requestId: req.requestId,
      kind: 'quick_check',
      ok: true,
      status: state.lastQuickCheck.status,
      ...(state.lastQuickCheck.details ? { details: state.lastQuickCheck.details } : {}),
    };
  }
  const raw = state.activeDriver.quickCheck();
  const isOk = raw === 'ok';
  state.lastQuickCheck = isOk ? { status: 'ok' } : { status: 'corrupted', details: raw };
  return {
    requestId: req.requestId,
    kind: 'quick_check',
    ok: true,
    status: state.lastQuickCheck.status,
    ...(isOk ? {} : { details: raw }),
  };
}

export function handleDeleteTombstone(
  req: Extract<DataWorkerRequest, { kind: 'delete_tombstone' }>,
  deps: DataWorkerRuntimeDeps
): Extract<DataWorkerSuccessResponse, { kind: 'delete_tombstone' }> {
  const driver = deps.requireDriver();
  const syncCtx = deps.resolveSyncContext(driver, req.hlc);
  switch (req.entityTable) {
    case 'records':
      deleteRecordTombstone(driver, req.entityId, syncCtx);
      break;
    case 'links':
      deleteLinkTombstone(driver, req.entityId, syncCtx);
      break;
    case 'spaces':
      deleteSpaceTombstone(driver, req.entityId, syncCtx);
      break;
    case 'media_blobs':
      driver.transaction(() => {
        const sqlExists = 'SELECT id FROM media_blobs WHERE id = ? AND deleted_at IS NULL;';
        if (!driver.queryOne<{ id: string }>(sqlExists, [req.entityId])) return;
        driver.exec('UPDATE media_blobs SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [
          syncCtx.hlc, syncCtx.hlc, req.entityId,
        ]);
        appendSyncOp(driver, {
          hlc: syncCtx.hlc, deviceId: syncCtx.deviceId, actorUserId: syncCtx.actorUserId ?? null,
          entityTable: 'media_blobs', entityId: req.entityId, opKind: 'delete_tombstone',
          patch: { deletedAt: syncCtx.hlc }, nowMs: syncCtx.nowMs,
        });
      });
      break;
    default:
      throw new DataWorkerCodedError(
        'INVALID_ENTITY_TABLE',
        `Table tombstone invalide : "${String(req.entityTable)}".`
      );
  }
  return { requestId: req.requestId, kind: 'delete_tombstone', ok: true, entityId: req.entityId };
}

function handlePurgeBriqueFacet(
  req: Extract<DataWorkerRequest, { kind: 'purge_brique_facet' }>,
  deps: DataWorkerRuntimeDeps
): Extract<DataWorkerSuccessResponse, { kind: 'purge_brique_facet' }> {
  const driver = deps.requireDriver();
  if (req.instanceId !== undefined && req.briqueId) {
    const parsed = parseBriqueModuleKey(req.instanceId);
    if (!parsed.isValid || parsed.briqueId !== req.briqueId) {
      throw new DataWorkerCodedError(
        'VALIDATION_ERROR',
        `VALIDATION_ERROR: instanceId "${req.instanceId}" incohérent avec briqueId "${req.briqueId}".`
      );
    }
  }
  const targetKey = req.instanceId ?? req.briqueId;
  try {
    const res = purgeBriqueFacetZeroTrace(driver, req.carnetId, targetKey, deps.resolveSyncContext(driver));
    return { requestId: req.requestId, kind: 'purge_brique_facet', ok: true, purgedCount: res.purgedRecordsCount };
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('VALIDATION_ERROR:')) {
      throw new DataWorkerCodedError('VALIDATION_ERROR', err.message);
    }
    throw err;
  }
}

export async function dispatchDataWorkerRequest(
  request: DataWorkerRequest,
  state: DataWorkerRuntimeState,
  deps: DataWorkerRuntimeDeps
): Promise<DataWorkerSuccessResponse> {
  switch (request.kind) {
    case 'init':
      return await handleInit(request, state, deps);
    case 'quick_check':
      return handleQuickCheck(request, state);
    case 'query_records': {
      const page = queryRecordsPage(deps.requireDriver(), request.query);
      return { requestId: request.requestId, kind: 'query_records', ok: true, page };
    }
    case 'get_record': {
      const record = getRecordById(deps.requireDriver(), request.recordId, { includeDeleted: request.includeDeleted });
      return { requestId: request.requestId, kind: 'get_record', ok: true, record };
    }
    case 'get_record_by_recurrence_origin_key': {
      const record = getRecordByRecurrenceOriginKey(deps.requireDriver(), request.ownerCarnetId, request.originKey, {
        includeDeleted: request.includeDeleted,
      });
      return { requestId: request.requestId, kind: 'get_record_by_recurrence_origin_key', ok: true, record };
    }
    case 'upsert_record': {
      const driver = deps.requireDriver();
      const saved = upsertRecord(driver, request.record, deps.resolveSyncContext(driver, request.record.hlcUpdated), {
        preserveUpdatedAtMs: request.preserveUpdatedAtMs,
      });
      return { requestId: request.requestId, kind: 'upsert_record', ok: true, recordId: saved.id, hlc: saved.hlcUpdated };
    }
    case 'get_space': {
      const space = getSpaceById(deps.requireDriver(), request.spaceId, { includeDeleted: request.includeDeleted });
      return { requestId: request.requestId, kind: 'get_space', ok: true, space };
    }
    case 'list_spaces': {
      const driver = deps.requireDriver();
      const opts = { includeDeleted: request.includeDeleted };
      const spaces = request.spaceKind
        ? listSpacesByKind(driver, request.spaceKind, opts)
        : ALL_SPACE_KINDS.flatMap((kind) => listSpacesByKind(driver, kind, opts)).sort((a, b) =>
            a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0
          );
      return { requestId: request.requestId, kind: 'list_spaces', ok: true, spaces };
    }
    case 'upsert_space': {
      const driver = deps.requireDriver();
      const saved = upsertSpace(
        driver,
        request.space,
        deps.resolveSyncContext(driver, request.space.hlcUpdated),
        request.removePayloadKeys ? { removePayloadKeys: request.removePayloadKeys } : undefined
      );
      return { requestId: request.requestId, kind: 'upsert_space', ok: true, spaceId: saved.id, hlc: saved.hlcUpdated };
    }
    case 'query_links': {
      const driver = deps.requireDriver();
      const links = getLinksForRecord(driver, request.recordId, {
        direction: request.direction === 'both' ? 'all' : request.direction,
        relationType: request.relationType,
        scopeCarnetId: request.scopeCarnetId,
        includeDeleted: request.includeDeleted,
      });
      const incomingCount = countIncomingLinks(driver, request.recordId);
      return { requestId: request.requestId, kind: 'query_links', ok: true, links, incomingCount };
    }
    case 'upsert_link': {
      const driver = deps.requireDriver();
      const saved = upsertLink(driver, request.link, deps.resolveSyncContext(driver, request.link.hlcUpdated));
      return { requestId: request.requestId, kind: 'upsert_link', ok: true, linkId: saved.id, hlc: saved.hlcUpdated };
    }
    case 'delete_tombstone':
      return handleDeleteTombstone(request, deps);
    case 'purge_brique_facet':
      return handlePurgeBriqueFacet(request, deps);
    case 'delete_carnet_zero_trace': {
      const driver = deps.requireDriver();
      const res = deleteCarnetZeroTrace(driver, request.carnetId, deps.resolveSyncContext(driver));
      return {
        requestId: request.requestId,
        kind: 'delete_carnet_zero_trace',
        ok: true,
        carnetId: request.carnetId,
        deletedRecordsCount: res.deletedRecordsCount,
        deletedLinksCount: res.deletedLinksCount,
      };
    }
    case 'get_device_kv': {
      const value = getDeviceKv(deps.requireDriver(), request.key);
      return { requestId: request.requestId, kind: 'get_device_kv', ok: true, value };
    }
    case 'set_device_kv':
      setDeviceKv(deps.requireDriver(), request.key, request.value, deps.now());
      return { requestId: request.requestId, kind: 'set_device_kv', ok: true };
    case 'sync_dictionary_labels':
      state.dictionaryLabels = { ...request.labels };
      return { requestId: request.requestId, kind: 'sync_dictionary_labels', ok: true };
    case 'export_backup_zip': {
      const res = await exportCanonicalBackupZip(deps.requireDriver(), deps.requireZipCodec(), {
        carnetIds: request.carnetIds,
        dictionaryLabels: state.dictionaryLabels,
        appVersion: request.appVersion ?? state.runtimeAppVersion,
        includeHumanCsv: request.includeHumanCsv,
        includeDictionaryCsv: request.includeDictionaryCsv,
        includeNotes: request.includeNotes,
        includeVaultCarnetsInHumanCsv: request.includeVaultCarnetsInHumanCsv,
        now: deps.now(),
        onProgress: deps.emitProgress,
      });
      return { requestId: request.requestId, kind: 'export_backup_zip', ok: true, zipBytes: res.zipBytes, fileName: res.fileName };
    }
    case 'import_backup_zip': {
      const driver = deps.requireDriver();
      const res = await importCanonicalBackupZip(driver, request.zipBytes, deps.requireZipCodec(), {
        mode: request.mode,
        restoreDeletedItems: request.restoreDeletedItems,
        onBeforeDestructiveReplace: async () => {
          await driver.writePreMigrationSnapshot(driver.getUserVersion() || CURRENT_DB_SCHEMA_VERSION);
        },
        now: deps.now,
        onProgress: deps.emitProgress,
      });
      if (res.mode === 'full_replace') {
        state.cachedDeviceId = null;
        state.hlcClock = null;
      }
      return {
        requestId: request.requestId, kind: 'import_backup_zip', ok: true,
        restoredCounts: {
          carnets: res.restoredCounts.carnets,
          records: res.restoredCounts.records,
          links: res.restoredCounts.links,
          mediaBlobs: res.restoredCounts.mediaBlobs,
          resurrectedCarnets: res.restoredCounts.resurrectedCarnets,
          resurrectedRecords: res.restoredCounts.resurrectedRecords,
          skippedDeletedCarnets: res.restoredCounts.skippedDeletedCarnets,
          skippedDeletedRecords: res.restoredCounts.skippedDeletedRecords,
          unchangedCarnets: res.restoredCounts.unchangedCarnets,
          unchangedRecords: res.restoredCounts.unchangedRecords,
        },
      };
    }
    case 'get_diagnostic_report': {
      const report = buildAnonymizedDiagnosticReport(deps.requireDriver(), {
        appVersion: state.runtimeAppVersion,
        ...(state.lastQuickCheck.status !== 'unknown' ? { quickCheckStatus: state.lastQuickCheck.status } : {}),
        ...request.runtimeInfo,
      });
      return { requestId: request.requestId, kind: 'get_diagnostic_report', ok: true, report };
    }
    case 'create_pre_migration_backup': {
      const backupPath = await deps.requireDriver().writePreMigrationSnapshot(request.fromVersion);
      return { requestId: request.requestId, kind: 'create_pre_migration_backup', ok: true, backupPath };
    }
    case 'restore_pre_migration_backup': {
      const driver = deps.requireDriver();
      const snapshotName = request.fromVersion !== undefined ? toSnapshotFileName(request.fromVersion) : undefined;
      const restored = await driver.restorePreMigrationSnapshot(snapshotName);
      if (!restored) {
        const msg = snapshotName ? `Copie pré-migration introuvable : ${snapshotName}` : 'Aucune copie pré-migration disponible.';
        throw new DataWorkerCodedError('BACKUP_NOT_FOUND', msg);
      }
      driver.exec('PRAGMA foreign_keys = OFF;');
      state.cachedDeviceId = null;
      state.hlcClock = null;
      const check = driver.quickCheck();
      state.lastQuickCheck = check === 'ok' ? { status: 'ok' } : { status: 'corrupted', details: check };
      return { requestId: request.requestId, kind: 'restore_pre_migration_backup', ok: true };
    }
    case 'sync_pull_pending_ops':
    case 'sync_mark_ops_pushed':
    case 'sync_apply_remote_ops':
    case 'sync_export_pack':
    case 'sync_import_pack':
    case 'sync_get_state':
    case 'sync_compact_journal':
      return await dispatchDeltaSyncRpcRequest(request, state, deps);
    case 'inspect_backup_zip':
    case 'query_space_status_counts':
    case 'list_space_wbs_index':
    case 'form_draft_save':
    case 'form_draft_load':
    case 'form_draft_clear':
    case 'form_draft_purge_vault':
      return await dispatchExtendedDataWorkerRequest(request, deps);
    case 'shutdown_for_handoff':
      if (state.activeDriver) {
        state.activeDriver.close();
        state.activeDriver = null;
      }
      state.cachedDeviceId = null;
      state.hlcClock = null;
      state.lastQuickCheck = { status: 'unknown' };
      return { requestId: request.requestId, kind: 'shutdown_for_handoff', ok: true };
    default: {
      const exhaustive: never = request;
      const unknownKind = String((exhaustive as { kind?: string }).kind);
      throw new DataWorkerCodedError('NOT_IMPLEMENTED', `Commande DataWorker inconnue : "${unknownKind}".`);
    }
  }
}
