/**
 * @file src/compute/compute.worker.ts
 * @description Web Worker ES paresseux `ComputeWorker` (Worker n°2 à 0 Mo au repos) :
 *   - 100 % pur sans DOM (compatible `tsconfig.worker.json` et `node:test`) ;
 *   - délègue `zip_create` / `zip_extract` à `nativeZipCodec` avec flux `ProgressEvent` ;
 *   - évalue `rollup_evaluate` sur les 7 agrégations dont `sum_cents` entier exact ;
 *   - prépare la table d'extension `registerHandler` pour les étapes 4–5 (`NOT_IMPLEMENTED` propre par défaut).
 */

import type { ProgressEvent } from '../contracts/commands.ts';
import type { RollupAggregation } from '../contracts/extensibility.ts';
import type { ZipCodecContract } from '../contracts/store.ts';
import type {
  ComputeWorkerErrorResponse,
  ComputeWorkerMessage,
  ComputeWorkerProgressNotification,
  ComputeWorkerRequest,
  ComputeWorkerResponse,
  ComputeWorkerSuccessResponse,
} from '../contracts/workers.ts';
import { nativeZipCodec } from './zipEngine.ts';

export type ComputeWorkerRollupValue = number | string | null | undefined;

export interface ComputeWorkerHandlerContext {
  emitProgress(event: ProgressEvent): void;
  now(): number;
}

export type ComputeWorkerRequestHandler<K extends ComputeWorkerRequest['kind']> = (
  request: Extract<ComputeWorkerRequest, { kind: K }>,
  context: ComputeWorkerHandlerContext
) => Promise<Extract<ComputeWorkerSuccessResponse, { kind: K }>> | Extract<ComputeWorkerSuccessResponse, { kind: K }>;

export interface ComputeWorkerControllerOptions {
  readonly postMessage?: (message: ComputeWorkerMessage) => void;
  readonly zipCodec?: ZipCodecContract | null;
  readonly now?: () => number;
}

export interface ComputeWorkerController {
  handleRequest(request: ComputeWorkerRequest): Promise<ComputeWorkerResponse>;
  registerHandler<K extends ComputeWorkerRequest['kind']>(kind: K, handler: ComputeWorkerRequestHandler<K>): void;
  emitProgress(event: ProgressEvent): void;
}

interface WorkerScopeLike {
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  postMessage(message: unknown): void;
}

export class ComputeWorkerCodedError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ComputeWorkerCodedError';
    this.code = code;
  }
}

function getWorkerGlobalScope(): WorkerScopeLike | null {
  const g = globalThis as { window?: unknown };
  if (typeof self === 'undefined' || typeof g.window !== 'undefined') return null;
  const candidate = self as unknown as Partial<WorkerScopeLike>;
  return typeof candidate.postMessage === 'function' ? (candidate as WorkerScopeLike) : null;
}

function isComputeWorkerRequest(value: unknown): value is ComputeWorkerRequest {
  if (!value || typeof value !== 'object') return false;
  const msg = value as { requestId?: unknown; kind?: unknown };
  return typeof msg.requestId === 'string' && typeof msg.kind === 'string';
}

function toErrorResponse(requestId: string, err: unknown): ComputeWorkerErrorResponse {
  if (err instanceof ComputeWorkerCodedError) {
    return { requestId, ok: false, code: err.code, error: err.message };
  }
  return {
    requestId,
    ok: false,
    code: 'COMPUTE_WORKER_ERROR',
    error: err instanceof Error ? err.message : String(err),
  };
}

function sumCompensated(values: readonly number[]): number {
  let sum = 0;
  let compensation = 0;
  for (const val of values) {
    const t = sum + val;
    compensation += Math.abs(sum) >= Math.abs(val) ? (sum - t) + val : (val - t) + sum;
    sum = t;
  }
  const total = sum + compensation;
  return total === 0 ? 0 : total;
}

/**
 * Évalue une agrégation `Rollup` de manière pure et déterministe sur un tableau hétérogène.
 * Garantit l'arithmétique entière stricte `INTEGER` pour `'sum_cents'` sans dérive flottante.
 */
export function evaluateRollupAggregation(
  aggregation: RollupAggregation,
  values: readonly ComputeWorkerRollupValue[]
): number | string | null {
  if (!Array.isArray(values)) {
    throw new ComputeWorkerCodedError('INVALID_ROLLUP_INPUT', 'Le tableau values de rollup_evaluate est invalide.');
  }

  switch (aggregation) {
    case 'count': {
      let count = 0;
      for (const value of values) {
        if (value !== null && value !== undefined) count += 1;
      }
      return count;
    }

    case 'sum': {
      const nums: number[] = [];
      for (const value of values) {
        if (typeof value === 'number' && Number.isFinite(value)) nums.push(value);
      }
      return nums.length === 0 ? 0 : sumCompensated(nums);
    }

    case 'sum_cents': {
      let total = 0;
      for (const value of values) {
        if (typeof value !== 'number' || !Number.isFinite(value)) continue;
        const truncated = Math.trunc(value);
        if (!Number.isSafeInteger(truncated)) {
          throw new ComputeWorkerCodedError(
            'ROLLUP_UNSAFE_INTEGER',
            `Valeur centimes hors plage entière sûre : ${String(value)}`
          );
        }
        const nextTotal = total + truncated;
        if (!Number.isSafeInteger(nextTotal)) {
          throw new ComputeWorkerCodedError(
            'ROLLUP_OVERFLOW',
            'Dépassement de capacité entière lors de l’agrégation sum_cents.'
          );
        }
        total = nextTotal;
      }
      return total === 0 ? 0 : total;
    }

    case 'avg': {
      const nums: number[] = [];
      for (const value of values) {
        if (typeof value === 'number' && Number.isFinite(value)) nums.push(value);
      }
      if (nums.length === 0) return null;
      const avg = sumCompensated(nums) / nums.length;
      return avg === 0 ? 0 : avg;
    }

    case 'min':
    case 'max': {
      const valid: Array<number | string> = [];
      for (const value of values) {
        if (value === null || value === undefined) continue;
        if (typeof value === 'number') {
          if (Number.isFinite(value)) valid.push(value);
          continue;
        }
        if (typeof value === 'string') valid.push(value);
      }
      if (valid.length === 0) return null;

      const allNumbers = valid.every((v): v is number => typeof v === 'number');
      const allStrings = valid.every((v): v is string => typeof v === 'string');

      if (allNumbers) {
        let best = valid[0];
        for (let i = 1; i < valid.length; i += 1) {
          const current = valid[i];
          if (aggregation === 'min' ? current < best : current > best) best = current;
        }
        return best === 0 ? 0 : best;
      }

      if (allStrings) {
        let best = valid[0];
        for (let i = 1; i < valid.length; i += 1) {
          const current = valid[i];
          if (aggregation === 'min' ? current < best : current > best) best = current;
        }
        return best;
      }

      let best = valid[0];
      let bestStr = String(best);
      for (let i = 1; i < valid.length; i += 1) {
        const current = valid[i];
        const curStr = String(current);
        if (aggregation === 'min' ? curStr < bestStr : curStr > bestStr) {
          best = current;
          bestStr = curStr;
        }
      }
      return best;
    }

    case 'concat': {
      const parts: string[] = [];
      for (const value of values) {
        if (value === null || value === undefined) continue;
        if (typeof value === 'number' && !Number.isFinite(value)) continue;
        const text = String(value);
        if (text.trim().length > 0) parts.push(text);
      }
      return parts.join(', ');
    }

    default: {
      const exhaustive: never = aggregation;
      throw new ComputeWorkerCodedError(
        'INVALID_ROLLUP_AGGREGATION',
        `Agrégation rollup inconnue : "${String(exhaustive)}".`
      );
    }
  }
}

/**
 * Instancie le contrôleur pur du Worker de calcul `ComputeWorker`.
 */
export function createComputeWorkerController(
  options: ComputeWorkerControllerOptions = {}
): ComputeWorkerController {
  const postOut = options.postMessage ?? ((msg: ComputeWorkerMessage) => getWorkerGlobalScope()?.postMessage(msg));
  const zipCodec = options.zipCodec === undefined ? nativeZipCodec : options.zipCodec;
  const nowFn = options.now ?? Date.now;

  const extraHandlers = new Map<
    ComputeWorkerRequest['kind'],
    (req: ComputeWorkerRequest, ctx: ComputeWorkerHandlerContext) => Promise<ComputeWorkerSuccessResponse> | ComputeWorkerSuccessResponse
  >();

  const emitProgress = (event: ProgressEvent): void => {
    const notification: ComputeWorkerProgressNotification = { kind: 'progress_event', event };
    postOut(notification);
  };

  const requireZipCodec = (): ZipCodecContract => {
    if (!zipCodec) {
      throw new ComputeWorkerCodedError(
        'ZIP_CODEC_NOT_CONFIGURED',
        'Codec ZIP non configuré dans ComputeWorker.'
      );
    }
    return zipCodec;
  };

  const context: ComputeWorkerHandlerContext = {
    emitProgress,
    now: nowFn,
  };

  const emitZipProgress = (
    operationId: string,
    labelKey: string,
    done: boolean,
    errorCode?: string
  ): void => {
    emitProgress({
      operationId,
      source: 'compute_worker',
      presentation: 'panel',
      phaseMode: 'indeterminate',
      labelKey,
      cancellable: false,
      done,
      ...(errorCode ? { errorCode } : {}),
    });
  };

  const handleRequest = async (request: ComputeWorkerRequest): Promise<ComputeWorkerResponse> => {
    try {
      const customHandler = extraHandlers.get(request.kind);
      if (customHandler) return await customHandler(request, context);

      switch (request.kind) {
        case 'zip_create': {
          if (!Array.isArray(request.entries)) {
            throw new ComputeWorkerCodedError('INVALID_ZIP_ENTRIES', 'Entrées ZIP invalides pour zip_create.');
          }
          emitZipProgress(request.requestId, 'progress.backup_export_package_zip', false);
          try {
            const zipBytes = await requireZipCodec().createZip(request.entries);
            emitZipProgress(request.requestId, 'progress.backup_export_done', true);
            return { requestId: request.requestId, kind: 'zip_create', ok: true, zipBytes };
          } catch (err) {
            const errResp = toErrorResponse(request.requestId, err);
            emitZipProgress(request.requestId, 'progress.backup_export_package_zip', true, errResp.code);
            return errResp;
          }
        }

        case 'zip_extract': {
          if (!(request.zipBytes instanceof Uint8Array)) {
            throw new ComputeWorkerCodedError('INVALID_ZIP_BYTES', 'Tampon binaire Uint8Array requis pour zip_extract.');
          }
          emitZipProgress(request.requestId, 'progress.backup_import_start', false);
          try {
            const entries = await requireZipCodec().extractZip(request.zipBytes);
            emitZipProgress(request.requestId, 'progress.backup_import_done', true);
            return { requestId: request.requestId, kind: 'zip_extract', ok: true, entries };
          } catch (err) {
            const errResp = toErrorResponse(request.requestId, err);
            emitZipProgress(request.requestId, 'progress.backup_import_start', true, errResp.code);
            return errResp;
          }
        }

        case 'rollup_evaluate': {
          const result = evaluateRollupAggregation(request.aggregation, request.values);
          return { requestId: request.requestId, kind: 'rollup_evaluate', ok: true, result };
        }

        case 'expand_recurrences': {
          if (!request.input || typeof request.input !== 'object') {
            throw new ComputeWorkerCodedError(
              'INVALID_RECURRENCE_INPUT',
              'Paramètre input invalide pour expand_recurrences.'
            );
          }
          const { expandRecurrenceWindow } = await import('./recurrenceEngine.ts');
          const output = expandRecurrenceWindow(request.input);
          return {
            requestId: request.requestId,
            kind: 'expand_recurrences',
            ok: true,
            output,
          };
        }

        case 'deduplicate_analyze': {
          if (!Array.isArray(request.records)) {
            throw new ComputeWorkerCodedError(
              'INVALID_DEDUPLICATION_INPUT',
              'Tableau records invalide pour deduplicate_analyze.'
            );
          }
          let lastPercent = -1;
          const emitDedupProgress = (percent: number, done: boolean, errorCode?: string): void => {
            emitProgress({
              operationId: request.requestId,
              source: 'compute_worker',
              presentation: 'thin_bar',
              phaseMode: 'determinate',
              labelKey: 'progress.indeterminate',
              percent,
              cancellable: true,
              done,
              ...(errorCode ? { errorCode } : {}),
            });
          };
          try {
            const { analyzeDuplicates } = await import('./deduplicationEngine.ts');
            const duplicates = analyzeDuplicates({
              records: request.records,
              carnetId: request.carnetId,
              dismissedPairs: request.dismissedPairs,
              includeDismissed: request.includeDismissed,
              lockedVaultScopes: request.lockedVaultScopes,
              onProgress: (progress) => {
                if (progress.percent < 100 && progress.percent !== lastPercent) {
                  lastPercent = progress.percent;
                  emitDedupProgress(progress.percent, false);
                }
              },
            });
            emitDedupProgress(100, true);
            return {
              requestId: request.requestId,
              kind: 'deduplicate_analyze',
              ok: true,
              duplicates,
            };
          } catch (err) {
            const errResp = toErrorResponse(request.requestId, err);
            emitDedupProgress(Math.max(0, lastPercent), true, errResp.code);
            return errResp;
          }
        }

        case 'vault_encrypt':
        case 'vault_decrypt':
        case 'license_verify_ed25519':
        case 'formula_evaluate':
          return {
            requestId: request.requestId,
            ok: false,
            code: 'NOT_IMPLEMENTED',
            error: `Opération ComputeWorker "${request.kind}" planifiée pour les étapes suivantes.`,
          };

        default: {
          const exhaustive: never = request;
          return {
            requestId: (request as { requestId: string }).requestId,
            ok: false,
            code: 'NOT_IMPLEMENTED',
            error: `Commande ComputeWorker inconnue : "${String((exhaustive as { kind?: string }).kind)}".`,
          };
        }
      }
    } catch (err) {
      return toErrorResponse(request.requestId, err);
    }
  };

  const registerHandler = <K extends ComputeWorkerRequest['kind']>(
    kind: K,
    handler: ComputeWorkerRequestHandler<K>
  ): void => {
    extraHandlers.set(kind, (req, ctx) =>
      handler(req as Extract<ComputeWorkerRequest, { kind: K }>, ctx)
    );
  };

  return {
    handleRequest,
    registerHandler,
    emitProgress,
  };
}

export const computeWorkerController: ComputeWorkerController = createComputeWorkerController();

/** Poste un `ProgressEvent` vers le thread principal (`ProgressBus`). */
export function emitProgress(event: ProgressEvent): void {
  computeWorkerController.emitProgress(event);
}

const workerScope = getWorkerGlobalScope();
if (workerScope) {
  workerScope.onmessage = (event) => {
    if (!isComputeWorkerRequest(event.data)) return;
    void computeWorkerController.handleRequest(event.data).then((response) => {
      workerScope.postMessage(response);
    });
  };
}
