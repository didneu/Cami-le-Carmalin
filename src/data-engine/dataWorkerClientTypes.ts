/**
 * @file src/data-engine/dataWorkerClientTypes.ts
 * @description Types, constantes et classe d'erreur RPC extraits de `dataWorkerClient.ts`
 *   pour préserver le seuil préventif `<= 22 Ko` tout en exposant les 8 nouveaux RPC Prompt 4.
 */

import type {
  AnonymizedErrorSource,
  DataWorkerRequest,
  DataWorkerSuccessResponse,
} from '../contracts/workers.ts';

export const DEFAULT_DATA_WORKER_TIMEOUT_MS = 15_000;
export const DATA_WORKER_TIMEOUT_CODE = 'DATA_WORKER_TIMEOUT';
export const DATA_WORKER_ABORTED_CODE = 'DATA_WORKER_ABORTED';
export const DATA_WORKER_TERMINATED_CODE = 'DATA_WORKER_TERMINATED';
export const DATA_WORKER_CRASHED_CODE = 'WORKER_CRASHED';

export interface WorkerPortLike {
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  onerror: ((event: { readonly message?: string; readonly error?: unknown }) => void) | null;
  onmessageerror?: ((event: unknown) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
  terminate(): void;
}

export interface DataWorkerClientOptions {
  readonly timeoutMs?: number;
  readonly workerFactory?: () => WorkerPortLike;
  readonly generateRequestId?: () => string;
}

export interface DataWorkerCallOptions {
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
  readonly transfer?: Transferable[];
}

export interface DataWorkerErrorEvent {
  readonly source: Extract<AnonymizedErrorSource, 'data_worker' | 'rpc_timeout'>;
  readonly code: string;
  readonly message: string;
  readonly requestId?: string;
  readonly cause?: unknown;
}

type OmitRequestId<T> = T extends { readonly requestId: string } ? Omit<T, 'requestId'> : never;

export type AnyDataWorkerRequestPayload = OmitRequestId<DataWorkerRequest>;

export type DataWorkerRequestPayload<K extends DataWorkerRequest['kind']> = Extract<
  AnyDataWorkerRequestPayload,
  { readonly kind: K }
>;

export type DataWorkerResultFor<K extends DataWorkerRequest['kind']> = Extract<
  DataWorkerSuccessResponse,
  { kind: K }
>;

export type QueryLinksParams = Omit<DataWorkerRequestPayload<'query_links'>, 'kind'>;
export type ExportBackupZipParams = Omit<DataWorkerRequestPayload<'export_backup_zip'>, 'kind'>;
export type ImportBackupZipParams = Omit<DataWorkerRequestPayload<'import_backup_zip'>, 'kind'>;
export type PullPendingSyncOpsParams = Omit<DataWorkerRequestPayload<'sync_pull_pending_ops'>, 'kind'>;
export type ApplyRemoteSyncOpsParams = Omit<DataWorkerRequestPayload<'sync_apply_remote_ops'>, 'kind'>;
export type ExportDeltaPackParams = Omit<DataWorkerRequestPayload<'sync_export_pack'>, 'kind'>;
export type ImportDeltaPackParams = Omit<DataWorkerRequestPayload<'sync_import_pack'>, 'kind'>;
export type QuerySpaceStatusCountsParams = Omit<DataWorkerRequestPayload<'query_space_status_counts'>, 'kind'>;
export type ListSpaceWbsIndexParams = Omit<DataWorkerRequestPayload<'list_space_wbs_index'>, 'kind'>;
export type SaveFormDraftParams = Omit<DataWorkerRequestPayload<'form_draft_save'>, 'kind'>;
export type LoadFormDraftParams = Omit<DataWorkerRequestPayload<'form_draft_load'>, 'kind'>;
export type ClearFormDraftParams = Omit<DataWorkerRequestPayload<'form_draft_clear'>, 'kind'>;

export class DataWorkerRpcError extends Error {
  readonly code: string;
  readonly requestId?: string;

  constructor(message: string, code: string, requestId?: string) {
    super(message);
    this.name = 'DataWorkerRpcError';
    this.code = code;
    this.requestId = requestId;
  }
}
