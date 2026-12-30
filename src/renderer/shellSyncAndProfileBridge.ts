/**
 * @file src/renderer/shellSyncAndProfileBridge.ts
 * @description Pont synchro `DeltaSync` (Local/SAF & Google Drive), gouverneur d'énergie,
 *   profils d'appareil `Solution 2`, choix First-Run et invalidation `Undo` (`4B`).
 */

import type { DeltaSyncState, DeltaSyncStatus, DeltaSyncTransportKind } from '../contracts/workers.ts';
import { SyncTransportError, type SyncTransportAdapter } from '../data-engine/deltaSyncTypes.ts';
import type { PowerAndSyncGovernor } from '../data-engine/powerGovernor.ts';
import type { SafLocalSyncTransport } from '../data-engine/safLocalTransport.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createDeviceProfileManager } from '../kernel/deviceProfileManager.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import type { DeviceProfilesModalOptions } from '../ui-kit/modalDeviceSettings.ts';
import type { GlobalSyncConnectionOptions } from '../ui-kit/modalGlobalSyncSection.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  classifyLocalFolderError,
  executeRpcSyncCycle,
  hasDeltaSyncRpcs,
  isSyncAbortError,
  isWindowInIframe,
  persistSyncTransportPreference,
  type DeltaSyncRpcDataPort,
  type HeaderAuthAndSyncSnapshot,
  type LazyShellSyncProviders,
  type ShellSyncAndProfileBridgeController,
  type ShellSyncAndProfileBridgeOptions,
  type SyncGoogleDriveAuthAdapter,
  type SyncKvDataPort,
} from './shellDeltaSyncRunner.ts';

export type {
  DeltaSyncRpcDataPort,
  HeaderAuthAndSyncSnapshot,
  LazyShellSyncProviders,
  ShellSyncAndProfileBridgeController,
  ShellSyncAndProfileBridgeOptions,
  SyncGoogleDriveAuthAdapter,
  SyncKvDataPort,
};

const DEFAULT_AUTOSAVE_MS = 300_000;
const VALID_TRANSPORTS = new Set<string>(['none', 'local_folder', 'android_saf', 'google_drive', 'onedrive', 'php_server']);

export function createShellSyncAndProfileBridge(opts: ShellSyncAndProfileBridgeOptions): ShellSyncAndProfileBridgeController {
  const { dataPort, commandBus, queryBus, progressBus } = opts;
  const i18nSvc = opts.i18n ?? defaultI18n;
  const stack = opts.stack ?? navigationOverlayStack;
  const nowFn = opts.now ?? Date.now;
  const getDoc = (): Document => opts.doc ?? opts.win?.document ?? document;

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
  let authenticated = false;
  let accountLabel: string | null = null;
  let accountDisplayName: string | null = null;
  let lastSuccessAtMs: number | null = null;
  let pendingOpsCount = 0;
  let lastErrorCode: string | undefined = undefined;

  const activeAdapter = (): SyncTransportAdapter | null =>
    (syncTransport === 'local_folder' || syncTransport === 'android_saf')
      ? safTransport
      : (syncTransport === 'google_drive' ? gdriveTransport : null);

  const getHeaderSnapshot = (): HeaderAuthAndSyncSnapshot => {
    const folder = safTransport?.getRootHandle() ? safTransport.getFolderKey() : null;
    const isAuth = syncTransport === 'google_drive'
      ? (authenticated && !needsReconnectDrive)
      : (syncTransport === 'local_folder' || syncTransport === 'android_saf') ? Boolean(folder) : authenticated;
    const label = needsReconnectDrive
      ? i18nSvc.t('sync.auth_expired')
      : isAuth
        ? (accountLabel || (folder ? i18nSvc.t('sync.auth_local_ready', { name: folder }) : i18nSvc.t('nav.auth_connected')))
        : i18nSvc.t('nav.auth_login');
    return {
      authState: { isAuthenticated: isAuth, label },
      needsReconnectDrive,
      syncState,
      syncTransport,
      lastSuccessAtMs,
      pendingOpsCount,
      lastErrorCode,
      accountLabel,
      accountDisplayName,
      localFolderName: folder,
      hasLocalFolderHandle: Boolean(folder),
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

  const pushToast = (
    level: 'info' | 'blocked',
    titleKey: string,
    extra?: {
      whyKey?: string;
      howToUnblockKey?: string;
      actionLabelKey?: string;
      onActionId?: string;
      dedupeKey?: string;
    }
  ): void => {
    opts.notificationStack?.push({
      id: `${level}-${extra?.dedupeKey ?? titleKey}-${nowFn()}`,
      level,
      titleKey,
      persistent: level === 'blocked',
      ...extra,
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
    const rec = await profileMgr.detectAvailableProfilesForRecovery();
    if (!rec.isFreshOpfs || disposed) return null;
    hasCheckedRecoveryAfterSync = true;
    const { openDeviceProfileRecoveryModal } = await import('../ui-kit/modalDeviceProfilesSection.ts');
    if (disposed) return null;
    const modal = openDeviceProfileRecoveryModal({
      profiles: rec.availableProfiles,
      doc: getDoc(),
      stack,
      i18n: i18nSvc,
      onResumeProfile: async (id) => { await profileMgr.resumeDeviceProfile(id); },
      onCopyProfile: async (id) => { await profileMgr.copyDeviceProfileForNewDevice(id); },
      onStartFreshProfile: async () => { await profileMgr.ensureActiveDeviceProfile(); },
      onClose: () => { activeModals.delete(modal); },
    });
    activeModals.add(modal);
    return modal;
  }

  async function runSyncNow(runOpts?: { readonly manual?: boolean }): Promise<boolean> {
    const manual = runOpts?.manual === true;
    if (disposed || inFlightAbort) return false;
    if ((syncTransport === 'local_folder' || syncTransport === 'android_saf') && !safTransport) await ensureSafTransport();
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
    const progHandle = (manual || !hasCheckedRecoveryAfterSync)
      ? progressBus.start({
          source: 'data_worker',
          presentation: 'panel',
          phaseMode: 'indeterminate',
          labelKey: 'sync.state_syncing',
          cancellable: true,
          onCancel: () => ac.abort(),
        })
      : null;
    try {
      const res = await executeRpcSyncCycle({
        dataPort,
        adapter,
        signal: ac.signal,
        vaultLocked: opts.isVaultLocked?.() ?? false,
        nowMs: nowFn(),
        appVersion: opts.appVersion,
        onProgress: progHandle
          ? (ev) => {
              if (!ac.signal.aborted && !ev.done) {
                progressBus.emit({ ...ev, operationId: progHandle.operationId, presentation: 'panel' });
              }
            }
          : undefined,
      });
      if (res.fullReconciledFromPack) commandBus.invalidateAllUndo();
      else if (res.touchedEntityIds.length > 0) commandBus.invalidateForRemoteEntities(res.touchedEntityIds);
      for (const recordId of res.longTextConflictRecordIds) {
        pushToast('blocked', 'sync.conflict_title', {
          whyKey: 'sync.conflict_why',
          howToUnblockKey: 'sync.conflict_how',
          actionLabelKey: 'sync.conflict_open_action',
          onActionId: `open_conflict:${recordId}`,
          dedupeKey: `sync-conflict-${recordId}`,
        });
      }
      pendingOpsCount = res.pendingOpsCount;
      lastSuccessAtMs = res.lastSuccessAtMs;
      syncState = 'idle';
      needsReconnectDrive = false;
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
        lastErrorCode = 'AUTH_EXPIRED';
        pushToast('blocked', 'sync.auth_expired', {
          whyKey: 'sync.state_auth_expired',
          howToUnblockKey: 'sync.manual_error_how',
          dedupeKey: 'sync-auth-expired',
        });
      } else {
        syncState = 'error';
        lastErrorCode = err instanceof SyncTransportError ? err.code : 'SYNC_ERROR';
        if (manual) {
          pushToast('blocked', 'sync.state_error', {
            whyKey: 'sync.manual_error_why',
            howToUnblockKey: 'sync.manual_error_how',
            dedupeKey: 'sync-error',
          });
        }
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
    const prePick =
      !safTransport && opts.lazyProviders?.pickLocalDirectoryNow
        ? opts.lazyProviders.pickLocalDirectoryNow()
        : null;
    try {
      const pickedHandle = prePick ? await prePick : null;
      const saf = await ensureSafTransport();
      if (!saf) {
        pushToast('info', 'sync.manual_no_transport');
        return;
      }
      saf.setKind(targetKind);
      if (pickedHandle) await saf.setRootHandle(pickedHandle, true);
      else await saf.pickDirectory();
    } catch (err) {
      const diag = classifyLocalFolderError(err, targetKind, isWindowInIframe(opts.win));
      if (diag.kind === 'aborted') return;
      if (!pickOpts?.suppressToast) {
        pushToast('blocked', diag.titleKey, {
          whyKey: diag.whyKey,
          howToUnblockKey: diag.howToUnblockKey,
          dedupeKey: diag.dedupeKey,
        });
      }
      throw new Error(`${i18nSvc.t(diag.titleKey)} — ${i18nSvc.t(diag.whyKey)} ${i18nSvc.t(diag.howToUnblockKey)}`);
    }
    syncTransport = targetKind;
    needsReconnectDrive = false;
    syncState = 'idle';
    lastErrorCode = undefined;
    await persistSyncTransportPreference(queryBus, commandBus, syncTransport);
    await configureGovernorTimers();
    governor?.setActiveTransportKind(syncTransport);
    emitChange();
    await runSyncNow({ manual: true });
  }

  function notifyDriveNotConfigured(): void {
    pushToast('blocked', 'sync.drive_not_configured_title', {
      whyKey: 'sync.drive_not_configured_why',
      howToUnblockKey: 'sync.drive_not_configured_how',
      dedupeKey: 'sync-drive-not-configured',
    });
  }

  async function connectGoogleDrive(): Promise<void> {
    await ensureGoogleDrive();
    if (!gdriveAuth) {
      notifyDriveNotConfigured();
      return;
    }
    await gdriveAuth.startInteractiveAuth?.();
    syncTransport = 'google_drive';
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
      notifyDriveNotConfigured();
      return;
    }
    const refreshed = await gdriveAuth.refreshSilently?.({ reason: 'on_demand', force: true });
    if (!refreshed) await gdriveAuth.startInteractiveAuth?.({ mode: 'reconnect' });
    pullAuthFromSession();
    if (!needsReconnectDrive && syncTransport === 'google_drive') await runSyncNow({ manual: true });
  }

  async function disconnectSync(): Promise<void> {
    inFlightAbort?.abort();
    if (syncTransport === 'google_drive') await gdriveAuth?.signOutAndRevokeBestEffort?.();
    syncTransport = 'none';
    authenticated = false;
    accountLabel = null;
    accountDisplayName = null;
    needsReconnectDrive = false;
    syncState = 'idle';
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
    void opts.onOpenGlobalModal?.();
  }

  async function handleHeaderSyncBadgeClick(): Promise<void> {
    if (syncTransport === 'none' || needsReconnectDrive) {
      await opts.onOpenGlobalModal?.();
      return;
    }
    await runSyncNow({ manual: true });
  }

  async function hydrate(): Promise<void> {
    if (disposed) return;
    const prefs = await queryBus.getSpace('app_global_preferences');
    const saved = prefs?.payload?.syncTransport;
    if (typeof saved === 'string' && VALID_TRANSPORTS.has(saved)) syncTransport = saved as DeltaSyncTransportKind;
    const loc = opts.win?.location;
    const hasPendingOAuthReturn = Boolean(
      loc &&
        ((loc.search ?? '').includes('state=') || (loc.hash ?? '').includes('state=')) &&
        ((loc.search ?? '').includes('code=') ||
          (loc.hash ?? '').includes('access_token=') ||
          (loc.search ?? '').includes('access_token='))
    );
    if (syncTransport === 'local_folder' || syncTransport === 'android_saf') await ensureSafTransport();
    else if (syncTransport === 'google_drive' || hasPendingOAuthReturn) await ensureGoogleDrive();
    if (gdriveAuth) {
      authUnsub?.();
      authUnsub = gdriveAuth.subscribe(pullAuthFromSession);
      await gdriveAuth.restoreSession?.();
      if (hasPendingOAuthReturn && gdriveAuth.getSnapshot().connected && syncTransport !== 'google_drive') {
        syncTransport = 'google_drive';
        await persistSyncTransportPreference(queryBus, commandBus, 'google_drive');
      }
      pullAuthFromSession();
    }
    await refreshPendingCount();
    await configureGovernorTimers();
    emitChange();
  }

  const getGlobalSyncConnectionOptions = (): GlobalSyncConnectionOptions => {
    const snap = getHeaderSnapshot();
    return {
      syncTransport: snap.syncTransport,
      authenticated: snap.authState.isAuthenticated,
      accountLabel: snap.accountLabel,
      localFolderName: snap.localFolderName,
      hasLocalFolderHandle: snap.hasLocalFolderHandle,
      syncState: snap.syncState,
      pendingOpsCount: snap.pendingOpsCount,
      lastSuccessAtMs: snap.lastSuccessAtMs,
      needsReconnectDrive: snap.needsReconnectDrive,
      lastErrorMessage: snap.lastErrorCode ?? null,
      onChooseLocalFolder: (kind) => chooseLocalFolder(kind, { suppressToast: true }),
      onConnectGoogleDrive: connectGoogleDrive,
      onReconnectGoogleDrive: handleHeaderReconnectDrive,
      onSyncNow: async () => {
        await runSyncNow({ manual: true });
      },
      onDisconnectSync: disconnectSync,
    };
  };

  async function loadDeviceProfilesModalOptions(): Promise<DeviceProfilesModalOptions> {
    const reloadProfiles = async () => {
      const [{ profile }, availableProfiles] = await Promise.all([
        profileMgr.getActiveOrPreviewDeviceProfile(),
        profileMgr.listRemoteDeviceProfiles(),
      ]);
      return { activeProfile: profile, availableProfiles };
    };
    const { activeProfile, availableProfiles } = await reloadProfiles();
    return {
      activeProfile,
      availableProfiles,
      onRenameProfile: async (n) => {
        await profileMgr.renameActiveDeviceProfile(n);
      },
      onResumeProfile: async (id) => {
        await profileMgr.resumeDeviceProfile(id);
      },
      onCopyProfile: async (id) => {
        await profileMgr.copyDeviceProfileForNewDevice(id);
      },
      onDeleteProfile: async (id) => {
        await profileMgr.deleteDeviceProfile(id);
      },
      onReloadProfiles: reloadProfiles,
    };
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
    handleHeaderSyncBadgeClick,
    runSyncNow,
    chooseLocalFolder,
    connectGoogleDrive,
    disconnectSync,
    getGlobalSyncConnectionOptions,
    loadDeviceProfilesModalOptions,
    saveActiveDeviceComfortPrefs: async (prefs) => { await profileMgr.saveActiveProfilePrefs(prefs); },
    maybeOpenProfileRecoveryModal,
    openFirstRunRestoreOrSyncModal: async (): Promise<ModalController | null> => {
      if (disposed) return null;
      const { openFirstRunChoiceModal } = await import('./shellBackupHelpers.ts');
      if (disposed) return null;
      return openFirstRunChoiceModal({
        doc: getDoc(),
        stack,
        i18n: i18nSvc,
        onChooseZip: () => opts.onOpenBackupModal?.(),
        onChooseLocalSync: chooseLocalFolder,
        onChooseDriveSync: connectGoogleDrive,
        onTrack: (m) => { activeModals.add(m); },
        onUntrack: (m) => { activeModals.delete(m); },
      });
    },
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
