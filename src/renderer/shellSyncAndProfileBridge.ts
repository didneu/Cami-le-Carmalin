/**
 * @file src/renderer/shellSyncAndProfileBridge.ts
 * @description Pont synchro `DeltaSync` (Local/SAF & Google Drive), gouverneur d'énergie,
 *   profils d'appareil `Solution 2`, choix First-Run et invalidation `Undo` (`4B`, `C5-6`, `C6-3`).
 */

import type { DeltaSyncState, DeltaSyncStatus, DeltaSyncTransportKind } from '../contracts/workers.ts';
import { SyncTransportError, type SyncTransportAdapter } from '../data-engine/deltaSyncTypes.ts';
import type { PowerAndSyncGovernor } from '../data-engine/powerGovernor.ts';
import type { SafLocalSyncTransport } from '../data-engine/safLocalTransport.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createDeviceProfileManager } from '../kernel/deviceProfileManager.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  executeRpcSyncCycle,
  hasDeltaSyncRpcs,
  isSyncAbortError,
  persistSyncTransportPreference,
  type DeltaSyncRpcDataPort,
  type HeaderAuthAndSyncSnapshot,
  type LazyShellSyncProviders,
  type ShellSyncAndProfileBridgeController,
  type ShellSyncAndProfileBridgeOptions,
  type SyncGoogleDriveAuthAdapter,
  type SyncKvDataPort,
} from './shellDeltaSyncRunner.ts';
import {
  buildDeviceProfilesModalOptions,
  buildGlobalSyncConnectionOptions,
  buildSyncAuthExpiredToast,
  createBridgeToastPusher,
  disconnectSafTransport,
  executeSafReauthorizationInClickTick,
  hasPendingOAuthReturnInLocation,
  inspectSafRootPermission,
  isSafTransportKind,
  notifyDriveNotConfiguredToast,
  notifyManualSyncErrorToast,
  notifySafReauthDeniedToast,
  openTrackedFirstRunSyncModal,
  openTrackedProfileRecoveryModal,
  pickLocalFolderSafely,
  pushSyncConflictToasts,
  resolveHeaderAuthDisplay,
  startSyncProgressHandle,
} from './shellSafReauthHelpers.ts';

export type {
  DeltaSyncRpcDataPort, HeaderAuthAndSyncSnapshot, LazyShellSyncProviders,
  ShellSyncAndProfileBridgeController, ShellSyncAndProfileBridgeOptions,
  SyncGoogleDriveAuthAdapter, SyncKvDataPort,
};

const DEFAULT_AUTOSAVE_MS = 300_000;
const VALID_TRANSPORTS = new Set<string>(['none', 'local_folder', 'android_saf', 'google_drive', 'onedrive', 'php_server']);

export function createShellSyncAndProfileBridge(opts: ShellSyncAndProfileBridgeOptions): ShellSyncAndProfileBridgeController {
  const { dataPort, commandBus, queryBus, progressBus } = opts;
  const i18nSvc = opts.i18n ?? defaultI18n;
  const stack = opts.stack ?? navigationOverlayStack;
  const nowFn = opts.now ?? Date.now;
  const getDoc = (): Document => opts.doc ?? opts.win?.document ?? document;
  const pushToast = createBridgeToastPusher(opts.notificationStack, nowFn);

  let safTransport: SafLocalSyncTransport | null = opts.safTransport ?? null;
  let gdriveAuth: SyncGoogleDriveAuthAdapter | null = opts.gdriveAuthSession ?? null;
  let gdriveTransport: SyncTransportAdapter | null = opts.gdriveTransport ?? null;
  let ownsGovernor = false;
  let governor: PowerAndSyncGovernor | null = opts.powerGovernor ?? null;
  let loadingSaf: Promise<SafLocalSyncTransport | null> | null = null;
  let loadingDrive: Promise<boolean> | null = null;
  let loadingGov: Promise<PowerAndSyncGovernor | null> | null = null;

  const profileMgr = opts.deviceProfileManager ?? createDeviceProfileManager({
    commandBus,
    queryBus,
    getDeviceKv: (k) => dataPort.getDeviceKv(k),
    setDeviceKv: (k, v) => dataPort.setDeviceKv(k, v),
    now: nowFn,
    onApplyComfortPrefs: async (prefs) => {
      await opts.onApplyComfortPrefs?.(prefs);
      await opts.onReloadView?.();
    },
  });

  const listeners = new Set<(snap: HeaderAuthAndSyncSnapshot) => void>();
  const activeModals = new Set<ModalController>();
  let authUnsub: (() => void) | null = null;
  let inFlightAbort: AbortController | null = null;
  let disposed = false;
  let hasCheckedRecoveryAfterSync = false;

  let syncTransport: DeltaSyncTransportKind = opts.initialTransport ?? 'none';
  let syncState: DeltaSyncState = 'idle';
  let needsReconnectDrive = false;
  let needsReauthSaf = false;
  let authenticated = false;
  let accountLabel: string | null = null;
  let accountDisplayName: string | null = null;
  let lastSuccessAtMs: number | null = null;
  let pendingOpsCount = 0;
  let lastErrorCode: string | undefined = undefined;

  const activeAdapter = (): SyncTransportAdapter | null =>
    isSafTransportKind(syncTransport)
      ? safTransport
      : (syncTransport === 'google_drive' ? gdriveTransport : null);

  const getHeaderSnapshot = (): HeaderAuthAndSyncSnapshot => {
    const folder = safTransport?.getRootHandle() ? safTransport.getFolderKey() : null;
    const { authState, hasLocalFolderHandle } = resolveHeaderAuthDisplay({
      syncTransport,
      authenticated,
      accountLabel,
      needsReconnectDrive,
      needsReauthSaf,
      localFolderName: folder,
      i18n: i18nSvc,
    });
    return {
      authState,
      needsReconnectDrive,
      needsReauthSaf,
      syncState,
      syncTransport,
      lastSuccessAtMs,
      pendingOpsCount,
      lastErrorCode,
      accountLabel,
      accountDisplayName,
      localFolderName: folder,
      hasLocalFolderHandle,
    };
  };

  const toHeaderProps = () => {
    const snap = getHeaderSnapshot();
    const syncStatus: DeltaSyncStatus = {
      transport: snap.syncTransport,
      state: snap.syncState,
      lastSuccessAtMs: snap.lastSuccessAtMs,
      pendingOpsCount: snap.pendingOpsCount,
      needsReconnectDrive: snap.needsReconnectDrive,
      lastErrorCode: snap.lastErrorCode,
    };
    return { authState: snap.authState, syncStatus };
  };

  const emitChange = (): void => {
    if (disposed) return;
    const snap = getHeaderSnapshot();
    for (const fn of listeners) fn(snap);
  };

  const pullAuthFromSession = (): void => {
    if (!gdriveAuth) return;
    const s = gdriveAuth.getSnapshot();
    authenticated = s.connected;
    accountLabel = s.accountEmail ?? null;
    accountDisplayName = s.accountDisplayName ?? null;
    needsReconnectDrive = s.needsReconnectDrive;
    if (syncTransport === 'google_drive') {
      needsReauthSaf = false;
      if (s.needsReconnectDrive || s.state === 'auth_expired') syncState = 'auth_expired';
      else if (s.state === 'offline_queued' && syncState !== 'syncing') syncState = 'offline_queued';
      if (s.lastSuccessAtMs !== null) lastSuccessAtMs = s.lastSuccessAtMs;
      lastErrorCode = s.lastErrorCode;
    }
    emitChange();
  };

  const ensureSafTransport = async (): Promise<SafLocalSyncTransport | null> => {
    if (safTransport) return safTransport;
    const loader = opts.lazyProviders?.loadSafTransport;
    if (!loader || disposed) return null;
    if (!loadingSaf) {
      loadingSaf = loader().then((inst) => {
        if (!disposed && inst) safTransport = inst;
        return safTransport;
      }).finally(() => { loadingSaf = null; });
    }
    return loadingSaf;
  };

  const ensureGoogleDrive = async (): Promise<boolean> => {
    if (gdriveAuth && gdriveTransport) return true;
    const loader = opts.lazyProviders?.loadGoogleDrive;
    if (!loader || disposed) return Boolean(gdriveAuth);
    if (!loadingDrive) {
      loadingDrive = loader().then(async (bundle) => {
        if (disposed) {
          bundle?.authSession.dispose?.();
          return false;
        }
        if (!bundle) return false;
        gdriveAuth = bundle.authSession;
        gdriveTransport = bundle.transport;
        authUnsub?.();
        authUnsub = gdriveAuth.subscribe(pullAuthFromSession);
        await gdriveAuth.restoreSession?.();
        pullAuthFromSession();
        return true;
      }).finally(() => { loadingDrive = null; });
    }
    return loadingDrive;
  };

  const ensurePowerGovernor = async (): Promise<PowerAndSyncGovernor | null> => {
    if (governor || disposed) return governor;
    if (!loadingGov) {
      const load = opts.lazyProviders?.loadPowerGovernor
        ?? (() => import('../data-engine/powerGovernor.ts').then(({ PowerAndSyncGovernor }) => new PowerAndSyncGovernor({ now: nowFn })));
      loadingGov = load().then((inst) => {
        if (disposed) {
          inst?.dispose();
          return null;
        }
        if (inst) {
          governor = inst;
          ownsGovernor = true;
        }
        return governor;
      }).finally(() => { loadingGov = null; });
    }
    return loadingGov;
  };

  const configureGovernorTimers = async (): Promise<void> => {
    if (disposed || (!governor && syncTransport === 'none')) return;
    const gov = await ensurePowerGovernor();
    if (!gov || disposed) return;
    gov.configureTimers({
      baseAutosaveDelayMs: DEFAULT_AUTOSAVE_MS,
      transportKind: syncTransport,
      onAdaptiveSyncCheck: () => runSyncNow({ manual: false }),
      onSecondaryAutosaveTick: () => { void refreshPendingCount(); },
      onWakeCheck: () => { void runSyncNow({ manual: false }); },
    });
  };

  async function refreshPendingCount(): Promise<void> {
    if (disposed || !hasDeltaSyncRpcs(dataPort)) return;
    try {
      const st = await dataPort.getSyncState(activeAdapter()?.transportId ?? syncTransport);
      if (disposed) return;
      pendingOpsCount = st.pendingOpsCount;
      emitChange();
    } catch { /* Conserver le dernier compteur si le worker est occupé */ }
  }

  async function maybeOpenProfileRecoveryModal(): Promise<ModalController | null> {
    if (disposed || hasCheckedRecoveryAfterSync) return null;
    const res = await openTrackedProfileRecoveryModal({
      profileMgr,
      doc: getDoc(),
      stack,
      i18n: i18nSvc,
      isDisposed: () => disposed,
      activeModals,
    });
    if (res.checked) hasCheckedRecoveryAfterSync = true;
    return res.modal;
  }

  async function runSyncNow(runOpts?: { readonly manual?: boolean }): Promise<boolean> {
    const manual = runOpts?.manual === true;
    if (disposed || inFlightAbort) return false;
    if (isSafTransportKind(syncTransport) && !safTransport) await ensureSafTransport();
    else if (syncTransport === 'google_drive' && !gdriveTransport) await ensureGoogleDrive();
    const adapter = activeAdapter();
    if (!adapter || !hasDeltaSyncRpcs(dataPort)) {
      if (manual) pushToast('info', 'sync.manual_no_transport');
      return false;
    }
    const ac = new AbortController();
    inFlightAbort = ac;
    syncState = 'syncing';
    lastErrorCode = undefined;
    emitChange();
    const { handle: progHandle, onProgress } = startSyncProgressHandle({
      enabled: manual || !hasCheckedRecoveryAfterSync,
      progressBus,
      abortController: ac,
    });
    try {
      const res = await executeRpcSyncCycle({
        dataPort,
        adapter,
        signal: ac.signal,
        vaultLocked: opts.isVaultLocked?.() ?? false,
        nowMs: nowFn(),
        appVersion: opts.appVersion,
        onProgress,
      });
      if (res.fullReconciledFromPack) commandBus.invalidateAllUndo();
      else if (res.touchedEntityIds.length > 0) commandBus.invalidateForRemoteEntities(res.touchedEntityIds);
      pushSyncConflictToasts(res.longTextConflictRecordIds, pushToast);
      pendingOpsCount = res.pendingOpsCount;
      lastSuccessAtMs = res.lastSuccessAtMs;
      syncState = 'idle';
      needsReconnectDrive = false;
      needsReauthSaf = false;
      emitChange();
      if (manual) pushToast('info', 'sync.manual_success');
      const changed = res.fullReconciledFromPack || res.appliedCount > 0;
      if (changed || (manual && syncTransport === 'google_drive')) await opts.onReloadView?.();
      await maybeOpenProfileRecoveryModal();
      return changed;
    } catch (err) {
      if (disposed) return false;
      if (isSyncAbortError(err, ac.signal)) {
        syncState = 'idle';
        emitChange();
        return false;
      }
      if (err instanceof SyncTransportError && err.code === 'AUTH_EXPIRED') {
        syncState = 'auth_expired';
        needsReconnectDrive = syncTransport === 'google_drive';
        needsReauthSaf = isSafTransportKind(syncTransport);
        lastErrorCode = needsReauthSaf ? 'SAF_PERMISSION_REQUIRED' : 'AUTH_EXPIRED';
        const toast = buildSyncAuthExpiredToast(syncTransport);
        pushToast('blocked', toast.titleKey, toast);
      } else {
        syncState = 'error';
        lastErrorCode = err instanceof SyncTransportError ? err.code : 'SYNC_ERROR';
        if (manual) notifyManualSyncErrorToast(pushToast);
      }
      emitChange();
      return false;
    } finally {
      if (progHandle && !ac.signal.aborted) progressBus.complete(progHandle.operationId);
      if (inFlightAbort === ac) inFlightAbort = null;
    }
  }

  async function chooseLocalFolder(
    preferredKind?: 'local_folder' | 'android_saf',
    pickOpts?: { readonly suppressToast?: boolean }
  ): Promise<void> {
    const targetKind: 'local_folder' | 'android_saf' =
      preferredKind ?? (syncTransport === 'android_saf' ? 'android_saf' : 'local_folder');
    const selected = await pickLocalFolderSafely({
      targetKind,
      currentSaf: safTransport,
      pickLocalDirectoryNow: opts.lazyProviders?.pickLocalDirectoryNow,
      ensureSafTransport,
      win: opts.win,
      i18n: i18nSvc,
      pushToast,
      suppressToast: pickOpts?.suppressToast,
    });
    if (!selected) return;
    syncTransport = targetKind;
    needsReconnectDrive = false;
    needsReauthSaf = false;
    syncState = 'idle';
    lastErrorCode = undefined;
    await persistSyncTransportPreference(queryBus, commandBus, syncTransport);
    await configureGovernorTimers();
    governor?.setActiveTransportKind(syncTransport);
    emitChange();
    await runSyncNow({ manual: true });
  }

  function handleHeaderReauthorizeSaf(): Promise<void> {
    return executeSafReauthorizationInClickTick({
      safTransport,
      isDisposed: () => disposed,
      onGranted: async () => {
        needsReauthSaf = false;
        syncState = 'idle';
        lastErrorCode = undefined;
        emitChange();
        pushToast('info', 'sync.saf_reauth_success');
        await runSyncNow({ manual: true });
      },
      onDenied: () => {
        needsReauthSaf = true;
        syncState = 'auth_expired';
        lastErrorCode = 'SAF_PERMISSION_REQUIRED';
        emitChange();
        notifySafReauthDeniedToast(pushToast);
      },
    });
  }

  async function connectGoogleDrive(): Promise<void> {
    await ensureGoogleDrive();
    if (!gdriveAuth) {
      notifyDriveNotConfiguredToast(pushToast);
      return;
    }
    await gdriveAuth.startInteractiveAuth?.();
    syncTransport = 'google_drive';
    needsReauthSaf = false;
    await persistSyncTransportPreference(queryBus, commandBus, 'google_drive');
    pullAuthFromSession();
    await configureGovernorTimers();
    governor?.setActiveTransportKind('google_drive');
    if (authenticated && !needsReconnectDrive) {
      const synced = await runSyncNow({ manual: false });
      if (!synced) await opts.onReloadView?.();
    }
  }

  async function handleHeaderReconnectDrive(): Promise<void> {
    await ensureGoogleDrive();
    if (!gdriveAuth) {
      notifyDriveNotConfiguredToast(pushToast);
      return;
    }
    const refreshed = await gdriveAuth.refreshSilently?.({ reason: 'on_demand', force: true });
    if (!refreshed) await gdriveAuth.startInteractiveAuth?.({ mode: 'reconnect' });
    pullAuthFromSession();
    if (!needsReconnectDrive && syncTransport === 'google_drive') await runSyncNow({ manual: true });
  }

  async function disconnectSync(): Promise<void> {
    inFlightAbort?.abort();
    const wasSaf = isSafTransportKind(syncTransport);
    if (syncTransport === 'google_drive') await gdriveAuth?.signOutAndRevokeBestEffort?.();
    await disconnectSafTransport(safTransport, ensureSafTransport, wasSaf);
    syncTransport = 'none';
    authenticated = false;
    accountLabel = null;
    accountDisplayName = null;
    needsReconnectDrive = false;
    needsReauthSaf = false;
    syncState = 'idle';
    lastErrorCode = undefined;
    await persistSyncTransportPreference(queryBus, commandBus, 'none');
    governor?.setActiveTransportKind('none');
    emitChange();
    pushToast('info', 'sync.drive_disconnected');
  }

  function handleHeaderAuthClick(): void {
    if (needsReconnectDrive) {
      void handleHeaderReconnectDrive();
      return;
    }
    if (needsReauthSaf && isSafTransportKind(syncTransport) && safTransport?.getRootHandle()) {
      void handleHeaderReauthorizeSaf();
      return;
    }
    void opts.onOpenGlobalModal?.();
  }

  function handleHeaderSyncBadgeClick(): Promise<void> {
    if (needsReauthSaf && isSafTransportKind(syncTransport) && safTransport?.getRootHandle()) {
      return handleHeaderReauthorizeSaf();
    }
    if (syncTransport === 'none' || needsReconnectDrive) {
      return Promise.resolve(opts.onOpenGlobalModal?.());
    }
    return runSyncNow({ manual: true }).then(() => undefined);
  }

  async function hydrate(): Promise<void> {
    if (disposed) return;
    const prefs = await queryBus.getSpace('app_global_preferences');
    const saved = prefs?.payload?.syncTransport;
    if (typeof saved === 'string' && VALID_TRANSPORTS.has(saved)) syncTransport = saved as DeltaSyncTransportKind;
    const hasPendingOAuthReturn = hasPendingOAuthReturnInLocation(opts.win?.location);
    if (isSafTransportKind(syncTransport)) {
      const perm = await inspectSafRootPermission(await ensureSafTransport());
      if (perm === 'prompt' || perm === 'denied') {
        needsReauthSaf = true;
        needsReconnectDrive = false;
        syncState = 'auth_expired';
        lastErrorCode = 'SAF_PERMISSION_REQUIRED';
      } else {
        needsReauthSaf = false;
      }
    } else if (syncTransport === 'google_drive' || hasPendingOAuthReturn) {
      await ensureGoogleDrive();
    }
    if (gdriveAuth) {
      authUnsub?.();
      authUnsub = gdriveAuth.subscribe(pullAuthFromSession);
      await gdriveAuth.restoreSession?.();
      if (hasPendingOAuthReturn && gdriveAuth.getSnapshot().connected && syncTransport !== 'google_drive') {
        syncTransport = 'google_drive';
        needsReauthSaf = false;
        await persistSyncTransportPreference(queryBus, commandBus, 'google_drive');
      }
      pullAuthFromSession();
    }
    await refreshPendingCount();
    await configureGovernorTimers();
    emitChange();
  }

  return {
    hydrate,
    getHeaderSnapshot,
    toHeaderProps,
    subscribe(listener): () => void {
      if (disposed) return () => {};
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    handleHeaderAuthClick,
    handleHeaderReconnectDrive,
    handleHeaderReauthorizeSaf,
    handleHeaderSyncBadgeClick,
    runSyncNow,
    chooseLocalFolder,
    connectGoogleDrive,
    disconnectSync,
    getGlobalSyncConnectionOptions: () => buildGlobalSyncConnectionOptions({
      snap: getHeaderSnapshot(),
      onChooseLocalFolder: (kind) => chooseLocalFolder(kind, { suppressToast: true }),
      onReauthorizeLocalFolder: handleHeaderReauthorizeSaf,
      onConnectGoogleDrive: connectGoogleDrive,
      onReconnectGoogleDrive: handleHeaderReconnectDrive,
      onSyncNow: async () => { await runSyncNow({ manual: true }); },
      onDisconnectSync: disconnectSync,
    }),
    loadDeviceProfilesModalOptions: () => buildDeviceProfilesModalOptions(profileMgr),
    saveActiveDeviceComfortPrefs: async (prefs) => { await profileMgr.saveActiveProfilePrefs(prefs); },
    maybeOpenProfileRecoveryModal,
    openFirstRunRestoreOrSyncModal: () => openTrackedFirstRunSyncModal({
      doc: getDoc(),
      stack,
      i18n: i18nSvc,
      isDisposed: () => disposed,
      activeModals,
      onChooseZip: () => opts.onOpenBackupModal?.(),
      onChooseLocalSync: chooseLocalFolder,
      onChooseDriveSync: connectGoogleDrive,
    }),
    dispose(): void {
      if (disposed) return;
      disposed = true;
      inFlightAbort?.abort();
      inFlightAbort = null;
      authUnsub?.();
      authUnsub = null;
      listeners.clear();
      for (const m of Array.from(activeModals)) void m.close('programmatic');
      activeModals.clear();
      if (ownsGovernor) governor?.dispose();
      gdriveAuth?.dispose?.();
    },
  };
}
