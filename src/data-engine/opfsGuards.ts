/**
 * @file src/data-engine/opfsGuards.ts
 * @description Garde-fous OPFS et coordination multi-onglets (`ARCHITECTURE_TECHNIQUE §12.4`) :
 *   - détection sans mode RAM volatil des 3 causes de refus propre OPFS ;
 *   - demande défensive de persistance `navigator.storage.persist()` ;
 *   - élection de leader via `navigator.locks` (`cami_v2_opfs_leader`)
 *     et bascule propre par `BroadcastChannel` (`cami_v2_opfs_bus`).
 */

import type { OpfsBlockedCause, OpfsGuardState } from '../contracts/workers.ts';

export const OPFS_LEADER_LOCK_NAME = 'cami_v2_opfs_leader';
export const OPFS_BROADCAST_CHANNEL_NAME = 'cami_v2_opfs_bus';

const OPFS_PROBE_DIR = 'cami-v2-opfs-probe';
const OPFS_PROBE_FILE = '.opfs-check';
const DEFAULT_HANDOFF_TIMEOUT_MS = 4_000;

export type OpfsAvailabilityResult = 'ready' | OpfsBlockedCause;

export interface OpfsTabCoordinatorCallbacks {
  readonly onBecameLeader: () => Promise<void>;
  readonly onStandbyRequested: () => Promise<void>;
  readonly onStateChange: (state: OpfsGuardState) => void;
  readonly onError?: (error: unknown) => void;
}

export interface OpfsTabCoordinator {
  start(): Promise<OpfsGuardState>;
  requestTakeover(): Promise<void>;
  getState(): OpfsGuardState;
  dispose(): void;
}

interface OpfsProbeDirLike {
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<OpfsProbeDirLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<unknown>;
  removeEntry?(name: string, options?: { recursive?: boolean }): Promise<void>;
}
interface StorageManagerLike {
  getDirectory?: () => Promise<OpfsProbeDirLike>;
  persist?: () => Promise<boolean>;
  persisted?: () => Promise<boolean>;
}
interface LockRequestOptionsLike {
  readonly mode?: 'exclusive' | 'shared';
  readonly ifAvailable?: boolean;
  readonly signal?: AbortSignal;
}
interface LockManagerLike {
  request<T>(
    name: string,
    options: LockRequestOptionsLike,
    callback: (lock: { readonly name: string } | null) => Promise<T> | T
  ): Promise<T>;
}
interface BroadcastChannelLike {
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  postMessage(message: unknown): void;
  close(): void;
}

export interface OpfsEnvironmentProbe {
  readonly isSecureContext?: boolean;
  readonly storage?: StorageManagerLike;
  readonly locks?: LockManagerLike;
  readonly createBroadcastChannel?: (name: string) => BroadcastChannelLike | null;
  readonly handoffTimeoutMs?: number;
}

type OpfsBusMessage =
  | { readonly type: 'HANDOFF_REQUEST'; readonly requesterId: string }
  | { readonly type: 'HANDOFF_READY'; readonly requesterId: string; readonly previousLeaderId: string };

function readGlobalProbe(): OpfsEnvironmentProbe {
  const g = globalThis as {
    isSecureContext?: boolean;
    navigator?: { storage?: StorageManagerLike; locks?: LockManagerLike };
    BroadcastChannel?: new (name: string) => BroadcastChannelLike;
  };
  return {
    isSecureContext: g.isSecureContext,
    storage: g.navigator?.storage,
    locks: g.navigator?.locks,
    createBroadcastChannel: (name: string) => {
      if (typeof g.BroadcastChannel !== 'function') return null;
      try {
        return new g.BroadcastChannel(name);
      } catch {
        return null;
      }
    },
  };
}

function generateTabId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function isOpfsBusMessage(value: unknown): value is OpfsBusMessage {
  if (!value || typeof value !== 'object') return false;
  const msg = value as { type?: unknown; requesterId?: unknown };
  return (
    (msg.type === 'HANDOFF_REQUEST' || msg.type === 'HANDOFF_READY') &&
    typeof msg.requesterId === 'string'
  );
}

/**
 * Détecte sans mode RAM volatil les 3 cas de refus propre OPFS (`ARCHITECTURE_TECHNIQUE §12.4`) :
 * `!isSecureContext` -> `'insecure_context'`, absence de `getDirectory` -> `'unsupported_browser'`,
 * échec test OPFS -> `'storage_refused'`, sinon `'ready'`.
 */
export async function detectOpfsAvailability(
  probe?: OpfsEnvironmentProbe
): Promise<OpfsAvailabilityResult> {
  const env = probe ?? readGlobalProbe();
  if (!env.isSecureContext) return 'insecure_context';
  if (!env.storage || typeof env.storage.getDirectory !== 'function') return 'unsupported_browser';

  try {
    const root = await env.storage.getDirectory();
    const probeDir = await root.getDirectoryHandle(OPFS_PROBE_DIR, { create: true });
    await probeDir.getFileHandle(OPFS_PROBE_FILE, { create: true });
    if (typeof probeDir.removeEntry === 'function') {
      try {
        await probeDir.removeEntry(OPFS_PROBE_FILE);
      } catch {
        // Le nettoyage de la sonde ne remet pas en cause la disponibilité OPFS.
      }
    }
    return 'ready';
  } catch {
    return 'storage_refused';
  }
}

/** Appelle `navigator.storage.persist()` de manière défensive sans jamais lever d'exception. */
export async function requestPersistentStorageSafe(probe?: OpfsEnvironmentProbe): Promise<boolean> {
  const storage = (probe ?? readGlobalProbe()).storage;
  if (!storage) return false;
  try {
    if (typeof storage.persisted === 'function' && (await storage.persisted())) return true;
    return typeof storage.persist === 'function' ? Boolean(await storage.persist()) : false;
  } catch {
    return false;
  }
}

/**
 * Coordinateur multi-onglets OPFS (`navigator.locks` + `BroadcastChannel`).
 * Bascule tout 2e onglet en `standby_other_tab` et orchestre la reprise via `requestTakeover()`.
 */
export function createOpfsTabCoordinator(
  callbacks: OpfsTabCoordinatorCallbacks,
  options?: { readonly autoStart?: boolean; readonly probe?: OpfsEnvironmentProbe }
): OpfsTabCoordinator {
  const env = options?.probe ?? readGlobalProbe();
  const handoffTimeoutMs = env.handoffTimeoutMs ?? DEFAULT_HANDOFF_TIMEOUT_MS;
  const tabId = generateTabId();

  let disposed = false;
  let isHandingOff = false;
  let startPromise: Promise<OpfsGuardState> | null = null;
  let takeoverPromise: Promise<void> | null = null;
  let releaseHeldLock: (() => void) | null = null;
  let heldLockClosedPromise: Promise<void> | null = null;
  let handoffReadyWaiter: { readonly resolve: () => void; readonly timer: ReturnType<typeof setTimeout> } | null =
    null;

  let currentState: OpfsGuardState = {
    status: 'standby_other_tab',
    isLeader: false,
    storagePersisted: false,
  };

  const emitState = (next: OpfsGuardState): void => {
    currentState = next;
    if (!disposed) callbacks.onStateChange(next);
  };

  const channel: BroadcastChannelLike | null = env.createBroadcastChannel
    ? env.createBroadcastChannel(OPFS_BROADCAST_CHANNEL_NAME)
    : null;

  const clearHandoffWaiter = (): void => {
    if (!handoffReadyWaiter) return;
    clearTimeout(handoffReadyWaiter.timer);
    const { resolve } = handoffReadyWaiter;
    handoffReadyWaiter = null;
    resolve();
  };

  const handleIncomingHandoffRequest = async (requesterId: string): Promise<void> => {
    if (disposed || !currentState.isLeader || isHandingOff) return;
    isHandingOff = true;
    try {
      await callbacks.onStandbyRequested();
    } finally {
      emitState({
        status: 'standby_other_tab',
        isLeader: false,
        storagePersisted: currentState.storagePersisted,
      });
      const release = releaseHeldLock;
      const waitClosed = heldLockClosedPromise;
      releaseHeldLock = null;
      heldLockClosedPromise = null;
      release?.();
      if (waitClosed) {
        try {
          await waitClosed;
        } catch {
          // Ignore les rejets de fermeture de verrou.
        }
      }
      isHandingOff = false;
      if (!disposed && channel) {
        try {
          channel.postMessage({
            type: 'HANDOFF_READY',
            requesterId,
            previousLeaderId: tabId,
          } satisfies OpfsBusMessage);
        } catch {
          // Canal déjà fermé.
        }
      }
    }
  };

  if (channel) {
    channel.onmessage = (event) => {
      if (disposed || !isOpfsBusMessage(event.data)) return;
      if (event.data.type === 'HANDOFF_REQUEST' && event.data.requesterId !== tabId) {
        void handleIncomingHandoffRequest(event.data.requesterId);
      } else if (event.data.type === 'HANDOFF_READY' && event.data.requesterId === tabId) {
        clearHandoffWaiter();
      }
    };
  }

  const acquireLeaderLock = (ifAvailable: boolean, storagePersisted: boolean): Promise<boolean> => {
    if (disposed) return Promise.resolve(false);
    const locks = env.locks;
    if (!locks || typeof locks.request !== 'function') {
      return (async () => {
        if (disposed) return false;
        await callbacks.onBecameLeader();
        if (disposed) return false;
        emitState({ status: 'ready', isLeader: true, storagePersisted });
        return true;
      })();
    }

    return new Promise<boolean>((resolveElection, rejectElection) => {
      const controller = !ifAvailable && typeof AbortController === 'function' ? new AbortController() : null;
      const abortTimer = controller ? setTimeout(() => controller.abort(), handoffTimeoutMs) : null;
      const lockOptions: LockRequestOptionsLike = ifAvailable
        ? { mode: 'exclusive', ifAvailable: true }
        : controller
          ? { mode: 'exclusive', signal: controller.signal }
          : { mode: 'exclusive' };

      heldLockClosedPromise = locks
        .request(OPFS_LEADER_LOCK_NAME, lockOptions, async (lock) => {
          if (abortTimer !== null) clearTimeout(abortTimer);
          if (!lock || disposed) {
            resolveElection(false);
            return;
          }
          let releaseFn: (() => void) | null = null;
          const holdPromise = new Promise<void>((resolveHold) => {
            releaseFn = resolveHold;
          });
          releaseHeldLock = releaseFn;
          try {
            await callbacks.onBecameLeader();
          } catch (err) {
            releaseHeldLock = null;
            rejectElection(err);
            return;
          }
          if (disposed) {
            releaseHeldLock = null;
            resolveElection(false);
            return;
          }
          emitState({ status: 'ready', isLeader: true, storagePersisted });
          resolveElection(true);
          await holdPromise;
        })
        .catch(() => {
          if (abortTimer !== null) clearTimeout(abortTimer);
          resolveElection(false);
        });
    });
  };

  const start = (): Promise<OpfsGuardState> => {
    if (startPromise) return startPromise;
    startPromise = (async () => {
      if (disposed) return currentState;
      const availability = await detectOpfsAvailability(env);
      if (availability !== 'ready') {
        emitState({ status: 'blocked', blockedCause: availability, isLeader: false, storagePersisted: false });
        return currentState;
      }
      const storagePersisted = await requestPersistentStorageSafe(env);
      if (disposed) return currentState;
      const acquired = await acquireLeaderLock(true, storagePersisted);
      if (!acquired && !disposed) {
        emitState({ status: 'standby_other_tab', isLeader: false, storagePersisted });
      }
      return currentState;
    })();
    return startPromise;
  };

  const waitForHandoffReady = (): Promise<void> => {
    if (!channel || disposed) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        handoffReadyWaiter = null;
        resolve();
      }, handoffTimeoutMs);
      handoffReadyWaiter = { resolve, timer };
      try {
        channel.postMessage({ type: 'HANDOFF_REQUEST', requesterId: tabId } satisfies OpfsBusMessage);
      } catch {
        clearHandoffWaiter();
      }
    });
  };

  const requestTakeover = (): Promise<void> => {
    if (disposed || currentState.status === 'blocked' || currentState.isLeader) return Promise.resolve();
    if (takeoverPromise) return takeoverPromise;

    takeoverPromise = (async () => {
      if (startPromise) await startPromise;
      if (disposed || currentState.status === 'blocked' || currentState.isLeader) return;
      const persisted = currentState.storagePersisted;
      if ((await acquireLeaderLock(true, persisted)) || disposed) return;
      await waitForHandoffReady();
      if (disposed) return;
      const acquired = await acquireLeaderLock(false, persisted);
      if (!acquired && !disposed) {
        emitState({ status: 'standby_other_tab', isLeader: false, storagePersisted: persisted });
      }
    })().finally(() => {
      takeoverPromise = null;
    });
    return takeoverPromise;
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    clearHandoffWaiter();
    const release = releaseHeldLock;
    releaseHeldLock = null;
    heldLockClosedPromise = null;
    release?.();
    if (channel) {
      channel.onmessage = null;
      try {
        channel.close();
      } catch {
        // Ignoré si déjà fermé.
      }
    }
  };

  if (options?.autoStart !== false) {
    void start().catch((err) => {
      callbacks.onError?.(err);
    });
  }

  return { start, requestTakeover, getState: () => currentState, dispose };
}
