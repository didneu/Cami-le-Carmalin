/**
 * @file src/data-engine/data.worker.ts
 * @description Web Worker ES permanent `DataWorker` (Worker n°1 du Magasin Canonique) :
 *   contrôleur mince et pont Worker `onmessage` déléguant le routage RPC à `./dataWorkerHandlers.ts`.
 *   Conserve l'ensemble des exportations publiques du contrôleur `DataWorker`.
 */

import type { HlcTimestamp } from '../contracts/core.ts';
import type { ProgressEvent } from '../contracts/commands.ts';
import type { ZipCodecContract } from '../contracts/store.ts';
import type {
  DataWorkerMessage,
  DataWorkerProgressNotification,
  DataWorkerRequest,
  DataWorkerResponse,
  DataWorkerSuccessResponse,
} from '../contracts/workers.ts';
import { createHlcClock, parseHlc } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { nativeZipCodec } from '../compute/zipEngine.ts';
import {
  DataWorkerCodedError,
  dispatchDataWorkerRequest,
  toDataWorkerErrorResponse,
  type DataWorkerController,
  type DataWorkerControllerOptions,
  type DataWorkerDriverLike,
  type DataWorkerHandlerContext,
  type DataWorkerInitSuccessResponse,
  type DataWorkerRequestHandler,
  type DataWorkerRuntimeDeps,
  type DataWorkerRuntimeState,
} from './dataWorkerHandlers.ts';
import { openOpfsSahpoolDriver, type OpfsSahpoolDriver } from './opfsSahpoolDriver.ts';
import { DEFAULT_FALLBACK_APP_VERSION } from './recordMappers.ts';
import { getDeviceKv, setDeviceKv } from './spacesRepository.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';
import type { SyncWriteContext } from './syncJournalWriter.ts';

export {
  DataWorkerCodedError,
  type DataWorkerController,
  type DataWorkerControllerOptions,
  type DataWorkerDriverLike,
  type DataWorkerHandlerContext,
  type DataWorkerInitSuccessResponse,
  type DataWorkerRequestHandler,
};

interface WorkerScopeLike {
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  postMessage(message: unknown): void;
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

/**
 * Instancie le contrôleur `DataWorker` (SQLite reste fermé jusqu'à réception explicite de `'init'`).
 */
export function createDataWorkerController(
  options: DataWorkerControllerOptions = {}
): DataWorkerController {
  const openDriver =
    options.openDriver ??
    ((dbName?: string): Promise<OpfsSahpoolDriver> => openOpfsSahpoolDriver(dbName));
  const postOut =
    options.postMessage ??
    ((msg: DataWorkerMessage) => getWorkerGlobalScope()?.postMessage(msg));
  const nowFn = options.now ?? Date.now;
  const zipCodec = options.zipCodec === undefined ? nativeZipCodec : options.zipCodec;

  const state: DataWorkerRuntimeState = {
    activeDriver: null,
    dictionaryLabels: {},
    runtimeAppVersion: options.appVersion ?? DEFAULT_FALLBACK_APP_VERSION,
    lastQuickCheck: { status: 'unknown' },
    hlcClock: null,
    cachedDeviceId: null,
  };

  const resolveSyncContext = (
    driver: SqlStorageDriver,
    explicitHlc?: HlcTimestamp
  ): SyncWriteContext => {
    const nowMs = Math.trunc(nowFn());
    if (!state.cachedDeviceId) {
      const stored = getDeviceKv<string>(driver, 'device_id');
      state.cachedDeviceId =
        typeof stored === 'string' && stored.length > 0 ? stored : generateUuidV7(nowMs);
      if (stored !== state.cachedDeviceId) {
        setDeviceKv(driver, 'device_id', state.cachedDeviceId, nowMs);
      }
    }
    if (!state.hlcClock) {
      state.hlcClock = createHlcClock(state.cachedDeviceId, nowFn);
    }
    const rawActiveUserId = getDeviceKv<string | null>(driver, 'active_user_id');
    let activeUserId: string | null =
      typeof rawActiveUserId === 'string' && rawActiveUserId.trim().length > 0
        ? rawActiveUserId.trim()
        : null;
    if (!activeUserId) {
      const deviceSettings = getDeviceKv<Record<string, unknown> | null>(driver, 'device_settings');
      const fallbackUserId = deviceSettings?.activeUserId;
      if (typeof fallbackUserId === 'string' && fallbackUserId.trim().length > 0) {
        activeUserId = fallbackUserId.trim();
      }
    }
    const trimmedExplicit = explicitHlc?.trim();
    let hlc: HlcTimestamp;
    if (trimmedExplicit) {
      if (parseHlc(trimmedExplicit)) {
        state.hlcClock.receive(trimmedExplicit);
      }
      hlc = trimmedExplicit;
    } else {
      hlc = state.hlcClock.tick();
    }
    return {
      deviceId: state.cachedDeviceId,
      hlc,
      actorUserId: activeUserId,
      nowMs,
    };
  };

  const extraHandlers = new Map<
    DataWorkerRequest['kind'],
    (
      req: DataWorkerRequest,
      ctx: DataWorkerHandlerContext
    ) => Promise<DataWorkerSuccessResponse> | DataWorkerSuccessResponse
  >();

  const emitProgress = (event: ProgressEvent): void => {
    const notification: DataWorkerProgressNotification = { kind: 'progress_event', event };
    postOut(notification);
  };

  const requireDriver = (): DataWorkerDriverLike => {
    if (!state.activeDriver) {
      throw new DataWorkerCodedError(
        'DB_NOT_INITIALIZED',
        'Base SQLite OPFS non initialisée (commande RPC "init" requise).'
      );
    }
    return state.activeDriver;
  };

  const requireZipCodec = (): ZipCodecContract => {
    if (!zipCodec) {
      throw new DataWorkerCodedError(
        'ZIP_CODEC_NOT_CONFIGURED',
        'Codec ZIP non injecté dans DataWorker (fournir options.zipCodec).'
      );
    }
    return zipCodec;
  };

  const context: DataWorkerHandlerContext = {
    getDriver: () => state.activeDriver,
    requireDriver,
    getDictionaryLabels: () => state.dictionaryLabels,
    emitProgress,
    now: nowFn,
  };

  const deps: DataWorkerRuntimeDeps = {
    openDriver,
    emitProgress,
    now: nowFn,
    requireDriver,
    requireZipCodec,
    resolveSyncContext,
  };

  const handleRequest = async (request: DataWorkerRequest): Promise<DataWorkerResponse> => {
    try {
      const customHandler = extraHandlers.get(request.kind);
      if (customHandler) {
        return await customHandler(request, context);
      }
      return await dispatchDataWorkerRequest(request, state, deps);
    } catch (err) {
      return toDataWorkerErrorResponse(request.requestId, err);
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
    getDictionaryLabels: () => ({ ...state.dictionaryLabels }),
    isInitialized: () => state.activeDriver !== null,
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
