/**
 * @file src/compute/computeWorkerClient.ts
 * @description Client RPC paresseux côté thread principal pour `ComputeWorker` (`ARCHITECTURE_TECHNIQUE §5 & §12.8`) :
 *   - invariant strict `0 Mo` RAM au repos (zéro instanciation au constructeur, spawn au 1er appel) ;
 *   - arrêt automatique après inactivité (`Option A` : `'immediate'` `0 ms` ou `'interactive'` `DEFAULT_COMPUTE_IDLE_TERMINATE_MS = 3_000`) et respawn propre ;
 *   - corrélation `UUIDv7`, watchdog (`30 000 ms` par défaut -> `COMPUTE_WORKER_TIMEOUT`),
 *     annulation `AbortSignal`, transfert zéro-copie `Transferable[]`, flux `ProgressEvent`,
 *     hook `onWorkerError` (`crashGuard.ts`), `terminate()` et `dispose()`.
 */

import type { ProgressEvent } from '../contracts/commands.ts';
import type { ZipInputEntry } from '../contracts/store.ts';
import type {
  AnonymizedErrorSource,
  ComputeIdlePolicy,
  ComputeRecurrenceExpandInput,
  ComputeWorkerMessage,
  ComputeWorkerRequest,
  ComputeWorkerResponse,
  ComputeWorkerSuccessResponse,
} from '../contracts/workers.ts';
import { generateUuidV7 } from './uuidv7.ts';

export const DEFAULT_COMPUTE_WORKER_TIMEOUT_MS = 30_000;
export const DEFAULT_COMPUTE_IDLE_TERMINATE_MS = 3_000;
export const COMPUTE_WORKER_TIMEOUT_CODE = 'COMPUTE_WORKER_TIMEOUT';
export const COMPUTE_WORKER_ABORTED_CODE = 'COMPUTE_WORKER_ABORTED';
export const COMPUTE_WORKER_TERMINATED_CODE = 'COMPUTE_WORKER_TERMINATED';
export const COMPUTE_WORKER_CRASHED_CODE = 'WORKER_CRASHED';

export interface WorkerPortLike {
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  onerror: ((event: { readonly message?: string; readonly error?: unknown }) => void) | null;
  onmessageerror?: ((event: unknown) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
  terminate(): void;
}

export interface ComputeWorkerClientOptions {
  readonly timeoutMs?: number;
  readonly idleTerminateMs?: number;
  readonly workerFactory?: () => WorkerPortLike;
  readonly generateRequestId?: () => string;
}

export interface ComputeWorkerCallOptions {
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
  readonly transfer?: Transferable[];
  readonly idlePolicy?: ComputeIdlePolicy;
}

export interface ComputeWorkerErrorEvent {
  readonly source: Extract<AnonymizedErrorSource, 'compute_worker' | 'rpc_timeout'>;
  readonly code: string;
  readonly message: string;
  readonly requestId?: string;
  readonly cause?: unknown;
}

type OmitRequestId<T> = T extends { readonly requestId: string } ? Omit<T, 'requestId'> : never;

export type AnyComputeWorkerRequestPayload = OmitRequestId<ComputeWorkerRequest>;

export type ComputeWorkerRequestPayload<K extends ComputeWorkerRequest['kind']> = Extract<
  AnyComputeWorkerRequestPayload,
  { readonly kind: K }
>;

export type ComputeWorkerResultFor<K extends ComputeWorkerRequest['kind']> = Extract<
  ComputeWorkerSuccessResponse,
  { kind: K }
>;

export type EvaluateRollupParams = Omit<ComputeWorkerRequestPayload<'rollup_evaluate'>, 'kind'>;
export type AnalyzeDeduplicationParams = Omit<ComputeWorkerRequestPayload<'deduplicate_analyze'>, 'kind'>;

export class ComputeWorkerRpcError extends Error {
  readonly code: string;
  readonly requestId?: string;

  constructor(message: string, code: string, requestId?: string) {
    super(message);
    this.name = 'ComputeWorkerRpcError';
    this.code = code;
    this.requestId = requestId;
  }
}

interface PendingComputeRpcEntry {
  readonly requestId: string;
  readonly kind: ComputeWorkerRequest['kind'];
  readonly resolve: (value: ComputeWorkerSuccessResponse) => void;
  readonly reject: (reason: Error) => void;
  readonly timer: ReturnType<typeof setTimeout> | null;
  readonly cleanupAbort: (() => void) | null;
}

function createDefaultComputeWorker(): WorkerPortLike {
  if (typeof Worker !== 'function') {
    throw new ComputeWorkerRpcError('Web Worker API indisponible dans cet environnement.', 'WORKER_UNSUPPORTED');
  }
  return new Worker(new URL('./compute.worker.ts', import.meta.url), {
    type: 'module',
  }) as unknown as WorkerPortLike;
}

function isProgressNotification(
  msg: ComputeWorkerMessage
): msg is Extract<ComputeWorkerMessage, { kind: 'progress_event' }> {
  return 'kind' in msg && msg.kind === 'progress_event' && 'event' in msg;
}

function isWorkerMessage(value: unknown): value is ComputeWorkerMessage {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as { kind?: unknown; requestId?: unknown; ok?: unknown };
  return (
    candidate.kind === 'progress_event' ||
    (typeof candidate.requestId === 'string' && typeof candidate.ok === 'boolean')
  );
}

/**
 * Client RPC paresseux pilotant `ComputeWorker` sans aucune allocation au repos.
 */
export class ComputeWorkerClient {
  private readonly defaultTimeoutMs: number;
  private readonly idleTerminateMs: number;
  private readonly workerFactory: () => WorkerPortLike;
  private readonly generateRequestId: () => string;
  private readonly pending = new Map<string, PendingComputeRpcEntry>();
  private readonly progressListeners = new Set<(event: ProgressEvent) => void>();
  private readonly errorListeners = new Set<(event: ComputeWorkerErrorEvent) => void>();

  private worker: WorkerPortLike | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private activeCycleIdlePolicy: ComputeIdlePolicy = 'interactive';
  private spawnCount = 0;
  private disposed = false;

  constructor(options: ComputeWorkerClientOptions = {}) {
    this.defaultTimeoutMs = options.timeoutMs ?? DEFAULT_COMPUTE_WORKER_TIMEOUT_MS;
    this.idleTerminateMs = options.idleTerminateMs ?? DEFAULT_COMPUTE_IDLE_TERMINATE_MS;
    this.workerFactory = options.workerFactory ?? createDefaultComputeWorker;
    this.generateRequestId = options.generateRequestId ?? generateUuidV7;
    // Invariant paresseux strict : aucun appel à workerFactory() dans le constructeur.
  }

  /** Indique si une instance de `ComputeWorker` est actuellement active en RAM. */
  isRunning(): boolean {
    return this.worker !== null && !this.disposed;
  }

  /** Nombre total de démarrages (spawns) effectués depuis la création du client. */
  getSpawnCount(): number {
    return this.spawnCount;
  }

  getPendingCount(): number {
    return this.pending.size;
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  /**
   * Envoie une requête RPC corrélée vers `ComputeWorker`.
   * Instancie paresseusement le Worker au 1er appel ou après arrêt pour inactivité.
   */
  request<TReq extends AnyComputeWorkerRequestPayload>(
    payload: TReq,
    options: ComputeWorkerCallOptions = {}
  ): Promise<ComputeWorkerResultFor<TReq['kind']>> {
    if (this.disposed) {
      return Promise.reject(
        new ComputeWorkerRpcError('ComputeWorkerClient déjà libéré via dispose().', COMPUTE_WORKER_TERMINATED_CODE)
      );
    }

    const requestId = this.generateRequestId();
    const signal = options.signal;
    if (signal?.aborted) {
      return Promise.reject(
        new ComputeWorkerRpcError(`Requête "${payload.kind}" annulée avant envoi.`, COMPUTE_WORKER_ABORTED_CODE, requestId)
      );
    }

    let workerPort: WorkerPortLike;
    try {
      workerPort = this.ensureWorker();
    } catch (err) {
      return Promise.reject(
        err instanceof ComputeWorkerRpcError
          ? err
          : new ComputeWorkerRpcError(err instanceof Error ? err.message : String(err), 'COMPUTE_WORKER_SPAWN_ERROR', requestId)
      );
    }

    const idlePolicy: ComputeIdlePolicy = options.idlePolicy ?? 'interactive';
    if (this.pending.size === 0) {
      this.activeCycleIdlePolicy = idlePolicy;
    } else if (idlePolicy === 'interactive') {
      this.activeCycleIdlePolicy = 'interactive';
    }

    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const message: TReq & { readonly requestId: string } = { ...payload, requestId };

    return new Promise<ComputeWorkerResultFor<TReq['kind']>>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      let cleanupAbort: (() => void) | null = null;

      if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
        timer = setTimeout(() => {
          const entry = this.takePending(requestId);
          if (!entry) return;
          const msg = `Délai RPC ComputeWorker dépassé (${timeoutMs} ms) pour "${payload.kind}".`;
          this.emitWorkerError({
            source: 'rpc_timeout',
            code: COMPUTE_WORKER_TIMEOUT_CODE,
            message: msg,
            requestId,
          });
          entry.reject(new ComputeWorkerRpcError(msg, COMPUTE_WORKER_TIMEOUT_CODE, requestId));
          this.scheduleIdleTerminate();
        }, timeoutMs);
      }

      if (signal) {
        const onAbort = (): void => {
          const entry = this.takePending(requestId);
          entry?.reject(
            new ComputeWorkerRpcError(`Requête "${payload.kind}" annulée.`, COMPUTE_WORKER_ABORTED_CODE, requestId)
          );
          this.scheduleIdleTerminate();
        };
        signal.addEventListener('abort', onAbort, { once: true });
        cleanupAbort = () => signal.removeEventListener('abort', onAbort);
      }

      this.pending.set(requestId, {
        requestId,
        kind: payload.kind,
        resolve: resolve as (value: ComputeWorkerSuccessResponse) => void,
        reject,
        timer,
        cleanupAbort,
      });

      try {
        if (options.transfer && options.transfer.length > 0) {
          workerPort.postMessage(message, options.transfer);
        } else {
          workerPort.postMessage(message);
        }
      } catch (err) {
        const entry = this.takePending(requestId);
        entry?.reject(
          new ComputeWorkerRpcError(
            err instanceof Error ? err.message : String(err),
            'COMPUTE_WORKER_POST_ERROR',
            requestId
          )
        );
        this.scheduleIdleTerminate();
      }
    });
  }

  /** Compresse un jeu d'entrées en archive ZIP dans `ComputeWorker`. */
  createZip(
    entries: readonly ZipInputEntry[],
    options?: ComputeWorkerCallOptions
  ): Promise<ComputeWorkerResultFor<'zip_create'>> {
    return this.request({ kind: 'zip_create', entries }, options);
  }

  /** Extrait les entrées d'une archive ZIP dans `ComputeWorker`. */
  extractZip(
    zipBytes: Uint8Array,
    options?: ComputeWorkerCallOptions
  ): Promise<ComputeWorkerResultFor<'zip_extract'>> {
    return this.request({ kind: 'zip_extract', zipBytes }, options);
  }

  /** Évalue une agrégation `Rollup` (`count`, `sum`, `sum_cents`, `avg`, `min`, `max`, `concat`). */
  evaluateRollup(
    params: EvaluateRollupParams,
    options?: ComputeWorkerCallOptions
  ): Promise<ComputeWorkerResultFor<'rollup_evaluate'>> {
    return this.request({ kind: 'rollup_evaluate', ...params }, options);
  }

  /** Déplie en lot les occurrences virtuelles de séries récurrentes dans `ComputeWorker`. */
  expandRecurrences(
    input: ComputeRecurrenceExpandInput,
    options?: ComputeWorkerCallOptions
  ): Promise<ComputeWorkerResultFor<'expand_recurrences'>> {
    return this.request({ kind: 'expand_recurrences', input }, options);
  }

  /**
   * Analyse les doublons d'un lot de fiches en `O(N)` dans `ComputeWorker`
   * (`idlePolicy: 'immediate'` par défaut pour libération RAM immédiate).
   */
  analyzeDeduplication(
    params: AnalyzeDeduplicationParams,
    options?: ComputeWorkerCallOptions
  ): Promise<ComputeWorkerResultFor<'deduplicate_analyze'>> {
    return this.request(
      { kind: 'deduplicate_analyze', ...params },
      { ...options, idlePolicy: options?.idlePolicy ?? 'immediate' }
    );
  }

  /** S'abonne au flux de `ProgressEvent` émis par `ComputeWorker` et retourne la fonction de désabonnement. */
  onProgress(listener: (event: ProgressEvent) => void): () => void {
    this.progressListeners.add(listener);
    return () => {
      this.progressListeners.delete(listener);
    };
  }

  /** S'abonne aux erreurs Worker et timeouts watchdog (hook pour `crashGuard.ts`). */
  onWorkerError(listener: (event: ComputeWorkerErrorEvent) => void): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  }

  /**
   * Termine immédiatement le Worker actif et rejette toute requête en vol (`COMPUTE_WORKER_TERMINATED`),
   * en libérant 100 % de la RAM tout en permettant un respawn ultérieur avant `dispose()`.
   */
  terminate(): void {
    this.clearIdleTimer();

    const inFlight = Array.from(this.pending.values());
    this.pending.clear();
    for (const entry of inFlight) {
      if (entry.timer !== null) clearTimeout(entry.timer);
      entry.cleanupAbort?.();
      entry.reject(
        new ComputeWorkerRpcError(
          `Requête "${entry.kind}" interrompue par terminate().`,
          COMPUTE_WORKER_TERMINATED_CODE,
          entry.requestId
        )
      );
    }

    this.teardownWorker();
  }

  /** Libère définitivement le client RPC, termine le Worker actif et vide tous les abonnements. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.terminate();
    this.progressListeners.clear();
    this.errorListeners.clear();
  }

  private ensureWorker(): WorkerPortLike {
    this.clearIdleTimer();
    if (this.worker) return this.worker;

    const port = this.workerFactory();
    this.spawnCount += 1;
    this.worker = port;

    port.onmessage = (event) => {
      if (this.worker !== port) return;
      this.handleWorkerMessage(event.data);
    };
    port.onerror = (event) => {
      if (this.worker !== port) return;
      const message =
        typeof event?.message === 'string' && event.message.trim().length > 0
          ? event.message
          : 'Erreur fatale dans ComputeWorker.';
      this.teardownWorker();
      this.rejectAllPending(new ComputeWorkerRpcError(message, COMPUTE_WORKER_CRASHED_CODE));
      this.emitWorkerError({
        source: 'compute_worker',
        code: 'COMPUTE_WORKER_RUNTIME_ERROR',
        message,
        cause: event?.error,
      });
    };
    if ('onmessageerror' in port) {
      port.onmessageerror = (event) => {
        if (this.worker !== port) return;
        this.emitWorkerError({
          source: 'compute_worker',
          code: 'COMPUTE_WORKER_MESSAGE_ERROR',
          message: 'Impossible de désérialiser un message issu de ComputeWorker.',
          cause: event,
        });
      };
    }

    return port;
  }

  private teardownWorker(): void {
    const active = this.worker;
    this.activeCycleIdlePolicy = 'interactive';
    if (!active) return;
    this.worker = null;
    active.onmessage = null;
    active.onerror = null;
    if ('onmessageerror' in active) active.onmessageerror = null;
    active.terminate();
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private scheduleIdleTerminate(): void {
    this.clearIdleTimer();
    if (this.disposed || this.worker === null || this.pending.size > 0) {
      return;
    }
    if (this.activeCycleIdlePolicy === 'immediate') {
      this.teardownWorker();
      return;
    }
    if (!Number.isFinite(this.idleTerminateMs) || this.idleTerminateMs <= 0) {
      return;
    }
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (!this.disposed && this.pending.size === 0) {
        this.teardownWorker();
      }
    }, this.idleTerminateMs);
  }

  private takePending(requestId: string): PendingComputeRpcEntry | null {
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
    if (this.disposed || !isWorkerMessage(rawData)) return;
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

    const response: ComputeWorkerResponse = rawData;
    const entry = this.takePending(response.requestId);
    if (!entry) return;

    if (response.ok) {
      entry.resolve(response);
    } else {
      entry.reject(new ComputeWorkerRpcError(response.error, response.code ?? 'COMPUTE_WORKER_ERROR', response.requestId));
    }
    this.scheduleIdleTerminate();
  }

  private emitWorkerError(errorEvent: ComputeWorkerErrorEvent): void {
    for (const listener of this.errorListeners) {
      try {
        listener(errorEvent);
      } catch {
        // Préserve la propagation aux autres écouteurs.
      }
    }
  }
}

export function createComputeWorkerClient(options?: ComputeWorkerClientOptions): ComputeWorkerClient {
  return new ComputeWorkerClient(options);
}
