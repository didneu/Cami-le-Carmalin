/**
 * @file src/renderer/shellSyncAndProfileBridge.ts
 * @description Pont synchro `DeltaSync` (Local/SAF & Google Drive), gouverneur d'énergie,
 *   profils d'appareil `Solution 2`, choix First-Run et invalidation `Undo` (`4B`).
 */

import type {
  DeltaSyncState,
  DeltaSyncStatus,
  DeltaSyncTransportKind,
  I18nContract,
} from '../contracts/workers.ts';
import { SyncTransportError, type SyncTransportAdapter } from '../data-engine/deltaSyncTypes.ts';
import type { GoogleDriveSyncTransport } from '../data-engine/googleDriveTransport.ts';
import type { GoogleDriveAuthSessionLike } from '../data-engine/googleDriveTransportHelpers.ts';
import { PowerAndSyncGovernor } from '../data-engine/powerGovernor.ts';
import type { SafLocalSyncTransport } from '../data-engine/safLocalTransport.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import {
  createDeviceProfileManager,
  type ComfortDevicePrefs,
  type DeviceProfileManager,
} from '../kernel/deviceProfileManager.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus } from '../kernel/queryAndUiBus.ts';
import type { HeaderAuthState } from '../ui-kit/headerOptionM1.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import { openDeviceProfileRecoveryModal } from '../ui-kit/modalDeviceProfilesSection.ts';
import type { DeviceProfilesModalOptions } from '../ui-kit/modalDeviceSettings.ts';
import type { GlobalSyncConnectionOptions } from '../ui-kit/modalGlobalSyncSection.ts';
import { navigationOverlayStack, type NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import { openFirstRunChoiceModal } from './shellBackupHelpers.ts';
import {
  executeRpcSyncCycle,
  hasDeltaSyncRpcs,
  type DeltaSyncRpcDataPort,
  type SyncKvDataPort,
} from './shellDeltaSyncRunner.ts';

export type { DeltaSyncRpcDataPort, SyncKvDataPort };

export interface SyncGoogleDriveAuthAdapter extends GoogleDriveAuthSessionLike {
  getSnapshot(): {
    readonly authenticated: boolean;
    readonly accountEmail?: string | null;
    readonly needsReconnectDrive: boolean;
    readonly syncState: DeltaSyncState;
    readonly lastSuccessAtMs: number | null;
    readonly lastErrorCode?: string;
  };
  subscribe(listener: () => void): () => void;
  restoreSession?(): Promise<unknown>;
  startInteractiveAuth?(): Promise<unknown>;
  refreshSilently?(): Promise<boolean>;
  signOutAndRevokeBestEffort?(): Promise<unknown>;
  dispose?(): void;
}

export interface HeaderAuthAndSyncSnapshot {
  readonly authState: HeaderAuthState;
  readonly needsReconnectDrive: boolean;
  readonly syncState: DeltaSyncState;
  readonly syncTransport: DeltaSyncTransportKind;
  readonly lastSuccessAtMs: number | null;
  readonly pendingOpsCount: number;
  readonly lastErrorCode?: string;
  readonly accountLabel?: string | null;
  readonly localFolderName?: string | null;
  readonly hasLocalFolderHandle?: boolean;
}

export interface ShellSyncAndProfileBridgeOptions {
  readonly dataPort: SyncKvDataPort;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly progressBus: ProgressBus;
  readonly notificationStack?: NotificationStackController;
  readonly safTransport?: SafLocalSyncTransport;
  readonly gdriveAuthSession?: SyncGoogleDriveAuthAdapter;
  readonly gdriveTransport?: GoogleDriveSyncTransport | SyncTransportAdapter;
  readonly powerGovernor?: PowerAndSyncGovernor;
  readonly deviceProfileManager?: DeviceProfileManager;
  readonly initialTransport?: DeltaSyncTransportKind;
  readonly isVaultLocked?: () => boolean;
  readonly onApplyComfortPrefs?: (prefs: ComfortDevicePrefs) => void | Promise<void>;
  readonly onReloadView?: () => void | Promise<void>;
  readonly onOpenGlobalModal?: () => void | Promise<void>;
  readonly onOpenBackupModal?: () => void;
  readonly doc?: Document;
  readonly win?: Window;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
  readonly now?: () => number;
}

export interface ShellSyncAndProfileBridgeController {
  hydrate(): Promise<void>;
  getHeaderSnapshot(): HeaderAuthAndSyncSnapshot;
  toHeaderProps(): { readonly authState: HeaderAuthState; readonly syncStatus: DeltaSyncStatus };
  subscribe(listener: (snap: HeaderAuthAndSyncSnapshot) => void): () => void;
  handleHeaderAuthClick(): void;
  handleHeaderReconnectDrive(): Promise<void>;
  handleHeaderSyncBadgeClick(): Promise<void>;
  runSyncNow(opts?: { readonly manual?: boolean }): Promise<boolean>;
  chooseLocalFolder(): Promise<void>;
  connectGoogleDrive(): Promise<void>;
  disconnectSync(): Promise<void>;
  getGlobalSyncConnectionOptions(): GlobalSyncConnectionOptions;
  loadDeviceProfilesModalOptions(): Promise<DeviceProfilesModalOptions>;
  maybeOpenProfileRecoveryModal(): Promise<ModalController | null>;
  openFirstRunRestoreOrSyncModal(): ModalController;
  dispose(): void;
}

const DEFAULT_AUTOSAVE_MS = 300_000;
const VALID_TRANSPORTS = new Set<string>([
  'none',
  'local_folder',
  'android_saf',
  'google_drive',
  'onedrive',
  'php_server',
]);

export function createShellSyncAndProfileBridge(
  opts: ShellSyncAndProfileBridgeOptions
): ShellSyncAndProfileBridgeController {
  const { dataPort, commandBus, queryBus, progressBus } = opts;
  const i18nSvc = opts.i18n ?? defaultI18n;
  const stack = opts.stack ?? navigationOverlayStack;
  const nowFn = opts.now ?? Date.now;
  const getDoc = (): Document => opts.doc ?? opts.win?.document ?? document;

  const safTransport = opts.safTransport ?? null;
  const gdriveAuth = opts.gdriveAuthSession ?? null;
  const gdriveTransport = opts.gdriveTransport ?? null;
  const ownsGovernor = !opts.powerGovernor;
  const governor = opts.powerGovernor ?? new PowerAndSyncGovernor({ now: nowFn });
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
  let lastSuccessAtMs: number | null = null;
  let pendingOpsCount = 0;
  let lastErrorCode: string | undefined = undefined;

  const activeAdapter = (): SyncTransportAdapter | null => {
    if (syncTransport === 'local_folder' || syncTransport === 'android_saf') return safTransport;
    if (syncTransport === 'google_drive') return gdriveTransport;
    return null;
  };

  const getHeaderSnapshot = (): HeaderAuthAndSyncSnapshot => {
    const folder = safTransport?.getRootHandle() ? safTransport.getFolderKey() : null;
    const isAuth = syncTransport === 'google_drive'
      ? (authenticated && !needsReconnectDrive)
      : (syncTransport === 'local_folder' || syncTransport === 'android_saf')
        ? Boolean(folder)
        : authenticated;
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
    authenticated = s.authenticated;
    accountLabel = s.accountEmail ?? null;
    needsReconnectDrive = s.needsReconnectDrive;
    if (syncTransport === 'google_drive') {
      if (s.needsReconnectDrive) syncState = 'auth_expired';
      if (s.lastSuccessAtMs !== null) lastSuccessAtMs = s.lastSuccessAtMs;
      lastErrorCode = s.lastErrorCode;
    }
    emitChange();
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
    } catch {
      // Conserver le dernier compteur si le worker est occupé
    }
  }

  async function maybeOpenProfileRecoveryModal(): Promise<ModalController | null> {
    if (disposed || hasCheckedRecoveryAfterSync) return null;
    const rec = await profileMgr.detectAvailableProfilesForRecovery();
    if (!rec.isFreshOpfs || disposed) return null;
    hasCheckedRecoveryAfterSync = true;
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
        })
      : null;
    try {
      const res = await executeRpcSyncCycle({
        dataPort,
        adapter,
        signal: ac.signal,
        vaultLocked: opts.isVaultLocked?.() ?? false,
        nowMs: nowFn(),
      });
      if (res.touchedEntityIds.length > 0) {
        commandBus.invalidateForRemoteEntities(res.touchedEntityIds);
      }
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
      if (res.appliedCount > 0) await opts.onReloadView?.();
      await maybeOpenProfileRecoveryModal();
      return res.appliedCount > 0;
    } catch (err) {
      if (disposed) return false;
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
      if (progHandle) progressBus.complete(progHandle.operationId);
      if (inFlightAbort === ac) inFlightAbort = null;
    }
  }

  async function chooseLocalFolder(): Promise<void> {
    if (!safTransport) {
      pushToast('info', 'sync.manual_no_transport');
      return;
    }
    await safTransport.pickDirectory();
    syncTransport = safTransport.kind;
    needsReconnectDrive = false;
    syncState = 'idle';
    governor.setActiveTransportKind(syncTransport);
    emitChange();
    await runSyncNow({ manual: true });
  }

  async function connectGoogleDrive(): Promise<void> {
    if (!gdriveAuth) {
      pushToast('info', 'sync.drive_auth_required');
      await opts.onOpenGlobalModal?.();
      return;
    }
    await gdriveAuth.startInteractiveAuth?.();
    syncTransport = 'google_drive';
    pullAuthFromSession();
    governor.setActiveTransportKind('google_drive');
  }

  async function handleHeaderReconnectDrive(): Promise<void> {
    if (!gdriveAuth) {
      await opts.onOpenGlobalModal?.();
      return;
    }
    const refreshed = await gdriveAuth.refreshSilently?.();
    if (!refreshed) await gdriveAuth.startInteractiveAuth?.();
    pullAuthFromSession();
    if (!needsReconnectDrive && syncTransport === 'google_drive') {
      await runSyncNow({ manual: true });
    }
  }

  async function disconnectSync(): Promise<void> {
    inFlightAbort?.abort();
    if (syncTransport === 'google_drive') await gdriveAuth?.signOutAndRevokeBestEffort?.();
    syncTransport = 'none';
    authenticated = false;
    accountLabel = null;
    needsReconnectDrive = false;
    syncState = 'idle';
    governor.setActiveTransportKind('none');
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
    if (gdriveAuth) {
      authUnsub?.();
      authUnsub = gdriveAuth.subscribe(pullAuthFromSession);
      await gdriveAuth.restoreSession?.();
      pullAuthFromSession();
    }
    const prefs = await queryBus.getSpace('app_global_preferences');
    const saved = prefs?.payload?.syncTransport;
    if (typeof saved === 'string' && VALID_TRANSPORTS.has(saved)) {
      syncTransport = saved as DeltaSyncTransportKind;
    }
    await refreshPendingCount();
    governor.configureTimers({
      baseAutosaveDelayMs: DEFAULT_AUTOSAVE_MS,
      transportKind: syncTransport,
      onAdaptiveSyncCheck: () => runSyncNow({ manual: false }),
      onSecondaryAutosaveTick: () => { void refreshPendingCount(); },
      onWakeCheck: () => { void runSyncNow({ manual: false }); },
    });
    emitChange();
  }

  const getGlobalSyncConnectionOptions = (): GlobalSyncConnectionOptions => {
    const snap = getHeaderSnapshot();
    return {
      authenticated: snap.authState.isAuthenticated,
      accountLabel: snap.accountLabel,
      localFolderName: snap.localFolderName,
      hasLocalFolderHandle: snap.hasLocalFolderHandle,
      syncState: snap.syncState,
      pendingOpsCount: snap.pendingOpsCount,
      lastSuccessAtMs: snap.lastSuccessAtMs,
      needsReconnectDrive: snap.needsReconnectDrive,
      lastErrorMessage: snap.lastErrorCode ?? null,
      onChooseLocalFolder: chooseLocalFolder,
      onConnectGoogleDrive: connectGoogleDrive,
      onReconnectGoogleDrive: handleHeaderReconnectDrive,
      onSyncNow: async () => { await runSyncNow({ manual: true }); },
      onDisconnectSync: disconnectSync,
    };
  };

  async function loadDeviceProfilesModalOptions(): Promise<DeviceProfilesModalOptions> {
    const [{ profile }, availableProfiles] = await Promise.all([
      profileMgr.getActiveOrPreviewDeviceProfile(),
      profileMgr.listRemoteDeviceProfiles(),
    ]);
    return {
      activeProfile: profile,
      availableProfiles,
      onRenameProfile: async (n) => { await profileMgr.renameActiveDeviceProfile(n); },
      onResumeProfile: async (id) => { await profileMgr.resumeDeviceProfile(id); },
      onCopyProfile: async (id) => { await profileMgr.copyDeviceProfileForNewDevice(id); },
      onDeleteProfile: async (id) => { await profileMgr.deleteDeviceProfile(id); },
    };
  }

  function openFirstRunRestoreOrSyncModal(): ModalController {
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
    maybeOpenProfileRecoveryModal,
    openFirstRunRestoreOrSyncModal,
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
      if (ownsGovernor) governor.dispose();
      gdriveAuth?.dispose?.();
    },
  };
}
