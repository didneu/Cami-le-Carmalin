/**
 * @file src/data-engine/dataWorkerClient.ts
 * @description Client RPC typé côté thread principal pour `DataWorker` (`ARCHITECTURE_TECHNIQUE §12.8`) :
 *   corrélation `UUIDv7`, watchdog configurable (`15 000 ms` par défaut -> `'DATA_WORKER_TIMEOUT'`),
 *   annulation `AbortSignal`, flux `ProgressEvent`, hook `onWorkerError` (`crashGuard.ts`)
 *   et arrêt propre `terminate()` rejetant toute requête en vol sans fuite mémoire.
 */

import type { HlcTimestamp, JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { ProgressEvent } from '../contracts/commands.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  SpaceKind,
  SyncEntityTable,
} from '../contracts/store.ts';
import type {
  DataDictionaryLabelMap,
  DataWorkerMessage,
  DataWorkerRequest,
  DataWorkerResponse,
  DataWorkerSuccessResponse,
  DiagnosticRuntimeInfo,
  PaginatedRecordsQuery,
} from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import {
  DATA_WORKER_ABORTED_CODE,
  DATA_WORKER_CRASHED_CODE,
  DATA_WORKER_TERMINATED_CODE,
  DATA_WORKER_TIMEOUT_CODE,
  DEFAULT_DATA_WORKER_TIMEOUT_MS,
  DataWorkerRpcError,
  type AnyDataWorkerRequestPayload,
  type ApplyRemoteSyncOpsParams,
  type ClearFormDraftParams,
  type DataWorkerCallOptions,
  type DataWorkerClientOptions,
  type DataWorkerErrorEvent,
  type DataWorkerRequestPayload,
  type DataWorkerResultFor,
  type ExportBackupZipParams,
  type ExportDeltaPackParams,
  type ImportBackupZipParams,
  type ImportDeltaPackParams,
  type ListSpaceWbsIndexParams,
  type LoadFormDraftParams,
  type PullPendingSyncOpsParams,
  type QueryLinksParams,
  type QuerySpaceStatusCountsParams,
  type SaveFormDraftParams,
  type WorkerPortLike,
} from './dataWorkerClientTypes.ts';

export {
  DATA_WORKER_ABORTED_CODE,
  DATA_WORKER_CRASHED_CODE,
  DATA_WORKER_TERMINATED_CODE,
  DATA_WORKER_TIMEOUT_CODE,
  DEFAULT_DATA_WORKER_TIMEOUT_MS,
  DataWorkerRpcError,
  type AnyDataWorkerRequestPayload,
  type ApplyRemoteSyncOpsParams,
  type ClearFormDraftParams,
  type DataWorkerCallOptions,
  type DataWorkerClientOptions,
  type DataWorkerErrorEvent,
  type DataWorkerRequestPayload,
  type DataWorkerResultFor,
  type ExportBackupZipParams,
  type ExportDeltaPackParams,
  type ImportBackupZipParams,
  type ImportDeltaPackParams,
  type ListSpaceWbsIndexParams,
  type LoadFormDraftParams,
  type PullPendingSyncOpsParams,
  type QueryLinksParams,
  type QuerySpaceStatusCountsParams,
  type SaveFormDraftParams,
  type WorkerPortLike,
};

interface PendingRpcEntry {
  readonly requestId: string;
  readonly kind: DataWorkerRequest['kind'];
  readonly resolve: (value: DataWorkerSuccessResponse) => void;
  readonly reject: (reason: Error) => void;
  readonly timer: ReturnType<typeof setTimeout> | null;
  readonly cleanupAbort: (() => void) | null;
}

function createDefaultDataWorker(): WorkerPortLike {
  if (typeof Worker !== 'function') {
    throw new DataWorkerRpcError('Web Worker API indisponible dans cet environnement.', 'WORKER_UNSUPPORTED');
  }
  return new Worker(new URL('./data.worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WorkerPortLike;
}

function isProgressNotification(
  msg: DataWorkerMessage
): msg is Extract<DataWorkerMessage, { kind: 'progress_event' }> {
  return 'kind' in msg && msg.kind === 'progress_event' && 'event' in msg;
}

function isWorkerMessage(value: unknown): value is DataWorkerMessage {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { kind?: unknown; requestId?: unknown; ok?: unknown };
  return candidate.kind === 'progress_event' || (typeof candidate.requestId === 'string' && typeof candidate.ok === 'boolean');
}

/** Client RPC typé côté thread principal pilotant l'instance unique `DataWorker`. */
export class DataWorkerClient {
  private readonly worker: WorkerPortLike;
  private readonly defaultTimeoutMs: number;
  private readonly generateRequestId: () => string;
  private readonly pending = new Map<string, PendingRpcEntry>();
  private readonly progressListeners = new Set<(event: ProgressEvent) => void>();
  private readonly errorListeners = new Set<(event: DataWorkerErrorEvent) => void>();
  private terminated = false;

  constructor(options: DataWorkerClientOptions = {}) {
    this.defaultTimeoutMs = options.timeoutMs ?? DEFAULT_DATA_WORKER_TIMEOUT_MS;
    this.generateRequestId = options.generateRequestId ?? generateUuidV7;
    this.worker = (options.workerFactory ?? createDefaultDataWorker)();

    this.worker.onmessage = (event) => this.handleWorkerMessage(event.data);
    this.worker.onerror = (event) => {
      const message =
        typeof event?.message === 'string' && event.message.trim().length > 0
          ? event.message
          : 'Erreur fatale dans DataWorker.';
      this.rejectAllPending(new DataWorkerRpcError(message, DATA_WORKER_CRASHED_CODE));
      this.emitWorkerError({
        source: 'data_worker',
        code: 'DATA_WORKER_RUNTIME_ERROR',
        message,
        cause: event?.error,
      });
    };
    if ('onmessageerror' in this.worker) {
      this.worker.onmessageerror = (event) => {
        this.emitWorkerError({
          source: 'data_worker',
          code: 'DATA_WORKER_MESSAGE_ERROR',
          message: 'Impossible de désérialiser un message issu de DataWorker.',
          cause: event,
        });
      };
    }
  }

  /** Envoie une requête RPC corrélée avec watchdog (`15 s` par défaut) et support `AbortSignal`. */
  request<TReq extends AnyDataWorkerRequestPayload>(
    payload: TReq,
    options: DataWorkerCallOptions = {}
  ): Promise<DataWorkerResultFor<TReq['kind']>> {
    if (this.terminated) {
      return Promise.reject(new DataWorkerRpcError('DataWorkerClient déjà arrêté.', DATA_WORKER_TERMINATED_CODE));
    }

    const requestId = this.generateRequestId();
    const signal = options.signal;
    if (signal?.aborted) {
      return Promise.reject(
        new DataWorkerRpcError(`Requête "${payload.kind}" annulée avant envoi.`, DATA_WORKER_ABORTED_CODE, requestId)
      );
    }

    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const message: TReq & { readonly requestId: string } = { ...payload, requestId };

    return new Promise<DataWorkerResultFor<TReq['kind']>>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      let cleanupAbort: (() => void) | null = null;

      if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
        timer = setTimeout(() => {
          const entry = this.takePending(requestId);
          if (!entry) return;
          const msg = `Délai RPC DataWorker dépassé (${timeoutMs} ms) pour "${payload.kind}".`;
          this.emitWorkerError({ source: 'rpc_timeout', code: DATA_WORKER_TIMEOUT_CODE, message: msg, requestId });
          entry.reject(new DataWorkerRpcError(msg, DATA_WORKER_TIMEOUT_CODE, requestId));
        }, timeoutMs);
      }

      if (signal) {
        const onAbort = (): void => {
          const entry = this.takePending(requestId);
          entry?.reject(new DataWorkerRpcError(`Requête "${payload.kind}" annulée.`, DATA_WORKER_ABORTED_CODE, requestId));
        };
        signal.addEventListener('abort', onAbort, { once: true });
        cleanupAbort = () => signal.removeEventListener('abort', onAbort);
      }

      this.pending.set(requestId, {
        requestId,
        kind: payload.kind,
        resolve: resolve as (value: DataWorkerSuccessResponse) => void,
        reject,
        timer,
        cleanupAbort,
      });

      try {
        if (options.transfer && options.transfer.length > 0) {
          this.worker.postMessage(message, options.transfer);
        } else {
          this.worker.postMessage(message);
        }
      } catch (err) {
        const entry = this.takePending(requestId);
        entry?.reject(
          new DataWorkerRpcError(err instanceof Error ? err.message : String(err), 'DATA_WORKER_POST_ERROR', requestId)
        );
      }
    });
  }

  init(
    dbName?: string,
    options?: DataWorkerCallOptions & { readonly appVersion?: string }
  ): Promise<DataWorkerResultFor<'init'>> {
    const payload = {
      kind: 'init' as const,
      ...(dbName ? { dbName } : {}),
      ...(options?.appVersion ? { appVersion: options.appVersion } : {}),
    };
    return this.request(payload, options);
  }

  quickCheck(options?: DataWorkerCallOptions): Promise<DataWorkerResultFor<'quick_check'>> {
    return this.request({ kind: 'quick_check' }, options);
  }

  queryRecords(
    query: PaginatedRecordsQuery,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'query_records'>> {
    return this.request({ kind: 'query_records', query }, options);
  }

  getRecord(
    recordId: UUIDv7,
    includeDeleted?: boolean,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'get_record'>> {
    return this.request(
      includeDeleted !== undefined ? { kind: 'get_record', recordId, includeDeleted } : { kind: 'get_record', recordId },
      options
    );
  }

  getRecordByRecurrenceOriginKey(
    ownerCarnetId: UUIDv7 | null,
    originKey: string,
    includeDeleted?: boolean,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'get_record_by_recurrence_origin_key'>> {
    return this.request(
      includeDeleted !== undefined
        ? { kind: 'get_record_by_recurrence_origin_key', ownerCarnetId, originKey, includeDeleted }
        : { kind: 'get_record_by_recurrence_origin_key', ownerCarnetId, originKey },
      options
    );
  }

  upsertRecord(
    record: CanonicalRecord,
    options?: DataWorkerCallOptions & { readonly preserveUpdatedAtMs?: boolean }
  ): Promise<DataWorkerResultFor<'upsert_record'>> {
    return this.request(
      options?.preserveUpdatedAtMs !== undefined
        ? { kind: 'upsert_record', record, preserveUpdatedAtMs: options.preserveUpdatedAtMs }
        : { kind: 'upsert_record', record },
      options
    );
  }

  getSpace(
    spaceId: UUIDv7 | 'app_global_preferences',
    includeDeleted?: boolean,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'get_space'>> {
    return this.request(
      includeDeleted !== undefined ? { kind: 'get_space', spaceId, includeDeleted } : { kind: 'get_space', spaceId },
      options
    );
  }

  listSpaces(
    spaceKind?: SpaceKind,
    includeDeleted?: boolean,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'list_spaces'>> {
    return this.request(
      {
        kind: 'list_spaces',
        ...(spaceKind !== undefined ? { spaceKind } : {}),
        ...(includeDeleted !== undefined ? { includeDeleted } : {}),
      },
      options
    );
  }

  upsertSpace(
    space: CanonicalSpace,
    options?: DataWorkerCallOptions & { readonly removePayloadKeys?: readonly string[] }
  ): Promise<DataWorkerResultFor<'upsert_space'>> {
    return this.request(
      options?.removePayloadKeys !== undefined
        ? { kind: 'upsert_space', space, removePayloadKeys: options.removePayloadKeys }
        : { kind: 'upsert_space', space },
      options
    );
  }

  queryLinks(
    params: QueryLinksParams,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'query_links'>> {
    return this.request({ kind: 'query_links', ...params }, options);
  }

  upsertLink(
    link: CanonicalLink,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'upsert_link'>> {
    return this.request({ kind: 'upsert_link', link }, options);
  }

  purgeBriqueFacet(
    carnetId: UUIDv7,
    briqueId: string,
    options?: DataWorkerCallOptions & { readonly instanceId?: string }
  ): Promise<DataWorkerResultFor<'purge_brique_facet'>> {
    return this.request(
      options?.instanceId !== undefined
        ? { kind: 'purge_brique_facet', carnetId, briqueId, instanceId: options.instanceId }
        : { kind: 'purge_brique_facet', carnetId, briqueId },
      options
    );
  }

  deleteCarnetZeroTrace(
    carnetId: UUIDv7,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'delete_carnet_zero_trace'>> {
    return this.request({ kind: 'delete_carnet_zero_trace', carnetId }, options);
  }

  exportBackupZip(
    params: ExportBackupZipParams = {},
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'export_backup_zip'>> {
    return this.request({ kind: 'export_backup_zip', ...params }, options);
  }

  importBackupZip(
    params: ImportBackupZipParams,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'import_backup_zip'>> {
    return this.request({ kind: 'import_backup_zip', ...params }, options);
  }

  async getDeviceKv<T extends JsonValue = JsonValue>(
    key: string,
    options?: DataWorkerCallOptions
  ): Promise<T | undefined> {
    const res = await this.request({ kind: 'get_device_kv', key }, options);
    return res.value as T | undefined;
  }

  async setDeviceKv(key: string, value: JsonValue, options?: DataWorkerCallOptions): Promise<void> {
    await this.request({ kind: 'set_device_kv', key, value }, options);
  }

  async syncDictionaryLabels(labels: DataDictionaryLabelMap, options?: DataWorkerCallOptions): Promise<void> {
    await this.request({ kind: 'sync_dictionary_labels', labels }, options);
  }

  createPreMigrationBackup(
    fromVersion: number,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'create_pre_migration_backup'>> {
    return this.request({ kind: 'create_pre_migration_backup', fromVersion }, options);
  }

  restorePreMigrationBackup(
    fromVersion?: number,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'restore_pre_migration_backup'>> {
    return this.request(
      fromVersion !== undefined ? { kind: 'restore_pre_migration_backup', fromVersion } : { kind: 'restore_pre_migration_backup' },
      options
    );
  }

  deleteTombstone(
    entityTable: SyncEntityTable,
    entityId: UUIDv7,
    hlc?: HlcTimestamp,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'delete_tombstone'>> {
    return this.request(
      hlc !== undefined ? { kind: 'delete_tombstone', entityTable, entityId, hlc } : { kind: 'delete_tombstone', entityTable, entityId },
      options
    );
  }

  getDiagnosticReport(
    runtimeInfo?: DiagnosticRuntimeInfo,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'get_diagnostic_report'>> {
    return this.request(
      runtimeInfo ? { kind: 'get_diagnostic_report', runtimeInfo } : { kind: 'get_diagnostic_report' },
      options
    );
  }

  pullPendingSyncOps(
    params: PullPendingSyncOpsParams = {},
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'sync_pull_pending_ops'>> {
    return this.request({ kind: 'sync_pull_pending_ops', ...params }, options);
  }

  markSyncOpsPushed(
    opIds: readonly UUIDv7[],
    pushedMaskBit?: number,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'sync_mark_ops_pushed'>> {
    return this.request(
      pushedMaskBit !== undefined
        ? { kind: 'sync_mark_ops_pushed', opIds, pushedMaskBit }
        : { kind: 'sync_mark_ops_pushed', opIds },
      options
    );
  }

  applyRemoteSyncOps(
    params: ApplyRemoteSyncOpsParams,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'sync_apply_remote_ops'>> {
    return this.request({ kind: 'sync_apply_remote_ops', ...params }, options);
  }

  exportDeltaPack(
    params: ExportDeltaPackParams = {},
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'sync_export_pack'>> {
    return this.request({ kind: 'sync_export_pack', ...params }, options);
  }

  importDeltaPack(
    params: ImportDeltaPackParams,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'sync_import_pack'>> {
    return this.request({ kind: 'sync_import_pack', ...params }, options);
  }

  getSyncState(
    transportId?: string,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'sync_get_state'>> {
    return this.request(
      transportId !== undefined ? { kind: 'sync_get_state', transportId } : { kind: 'sync_get_state' },
      options
    );
  }

  compactSyncJournal(
    beforeHlc: HlcTimestamp,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'sync_compact_journal'>> {
    return this.request({ kind: 'sync_compact_journal', beforeHlc }, options);
  }

  inspectBackupZip(
    zipBytes: Uint8Array,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'inspect_backup_zip'>> {
    return this.request({ kind: 'inspect_backup_zip', zipBytes }, options);
  }

  querySpaceStatusCounts(
    params: QuerySpaceStatusCountsParams,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'query_space_status_counts'>> {
    return this.request({ kind: 'query_space_status_counts', ...params }, options);
  }

  listSpaceWbsIndex(
    params: ListSpaceWbsIndexParams,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'list_space_wbs_index'>> {
    return this.request({ kind: 'list_space_wbs_index', ...params }, options);
  }

  saveFormDraft(
    params: SaveFormDraftParams,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'form_draft_save'>> {
    return this.request({ kind: 'form_draft_save', ...params }, options);
  }

  loadFormDraft(
    params: LoadFormDraftParams,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'form_draft_load'>> {
    return this.request({ kind: 'form_draft_load', ...params }, options);
  }

  clearFormDraft(
    params: ClearFormDraftParams,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'form_draft_clear'>> {
    return this.request({ kind: 'form_draft_clear', ...params }, options);
  }

  purgeVaultDrafts(
    carnetId?: UUIDv7,
    options?: DataWorkerCallOptions
  ): Promise<DataWorkerResultFor<'form_draft_purge_vault'>> {
    return this.request(
      carnetId !== undefined ? { kind: 'form_draft_purge_vault', carnetId } : { kind: 'form_draft_purge_vault' },
      options
    );
  }

  async shutdownForHandoff(options?: DataWorkerCallOptions): Promise<void> {
    await this.request({ kind: 'shutdown_for_handoff' }, options);
  }

  /** S'abonne au flux de `ProgressEvent` émis par `DataWorker` et retourne la fonction de désabonnement. */
  onProgress(listener: (event: ProgressEvent) => void): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  /** S'abonne aux erreurs Worker et timeouts watchdog (hook pour `crashGuard.ts`). */
  onWorkerError(listener: (event: DataWorkerErrorEvent) => void): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  }

  getPendingCount(): number {
    return this.pending.size;
  }

  isTerminated(): boolean {
    return this.terminated;
  }

  /** Arrête immédiatement le Worker et rejette toute requête en vol sans fuite mémoire. */
  terminate(): void {
    if (this.terminated) return;
    this.terminated = true;

    const inFlight = Array.from(this.pending.values());
    this.pending.clear();
    for (const entry of inFlight) {
      if (entry.timer !== null) clearTimeout(entry.timer);
      entry.cleanupAbort?.();
      entry.reject(
        new DataWorkerRpcError(`Requête "${entry.kind}" interrompue par terminate().`, DATA_WORKER_TERMINATED_CODE, entry.requestId)
      );
    }

    this.progressListeners.clear();
    this.errorListeners.clear();
    this.worker.onmessage = null;
    this.worker.onerror = null;
    if ('onmessageerror' in this.worker) this.worker.onmessageerror = null;
    this.worker.terminate();
  }

  private takePending(requestId: string): PendingRpcEntry | null {
    const entry = this.pending.get(requestId);
    if (!entry) return null;
    this.pending.delete(requestId);
    if (entry.timer !== null) clearTimeout(entry.timer);
    entry.cleanupAbort?.();
    return entry;
  }

  private rejectAllPending(reason: Error): void {
    const inFlight = Array.from(this.pending.values());
    this.pending.clear();
    for (const entry of inFlight) {
      if (entry.timer !== null) clearTimeout(entry.timer);
      entry.cleanupAbort?.();
      entry.reject(reason);
    }
  }

  private handleWorkerMessage(rawData: unknown): void {
    if (this.terminated || !isWorkerMessage(rawData)) return;
    if (isProgressNotification(rawData)) {
      for (const listener of this.progressListeners) {
        try {
          listener(rawData.event);
        } catch {
          // Isole les erreurs d'écouteurs UI du bus RPC.
        }
      }
      return;
    }

    const response: DataWorkerResponse = rawData;
    const entry = this.takePending(response.requestId);
    if (!entry) return;
    if (response.ok) {
      entry.resolve(response);
    } else {
      entry.reject(new DataWorkerRpcError(response.error, response.code ?? 'DATA_WORKER_ERROR', response.requestId));
    }
  }

  private emitWorkerError(errorEvent: DataWorkerErrorEvent): void {
    for (const listener of this.errorListeners) {
      try {
        listener(errorEvent);
      } catch {
        // Préserve la propagation aux autres écouteurs.
      }
    }
  }
}

export function createDataWorkerClient(options?: DataWorkerClientOptions): DataWorkerClient {
  return new DataWorkerClient(options);
}
