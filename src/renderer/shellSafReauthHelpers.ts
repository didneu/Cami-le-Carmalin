/**
 * @file src/renderer/shellSafReauthHelpers.ts
 * @description Helpers d'hydratation/ré-autorisation SAF, sélection de dossier local, déconnexion
 *   propre, affichage d'état en-tête, toasts et modales profils/First-Run (`C5-6`, `C6-3`).
 *   Préserve la règle `G-3` (zéro `await` avant `requestPermission` / `showDirectoryPicker`).
 */

import type { DeltaSyncState, DeltaSyncTransportKind, I18nContract } from '../contracts/workers.ts';
import type { SafDirectoryHandleLike } from '../data-engine/safLocalHelpers.ts';
import type { SafLocalSyncTransport } from '../data-engine/safLocalTransport.ts';
import type { DeviceProfileManager } from '../kernel/deviceProfileManager.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { HeaderAuthState } from '../ui-kit/headerOptionM1.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import type { DeviceProfilesModalOptions } from '../ui-kit/modalDeviceSettings.ts';
import type { GlobalSyncConnectionOptions } from '../ui-kit/modalGlobalSyncSection.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import {
  classifyLocalFolderError,
  isWindowInIframe,
  type HeaderAuthAndSyncSnapshot,
} from './shellDeltaSyncRunner.ts';

export type SafPermissionStatus = 'unknown' | 'granted' | 'prompt' | 'denied';

export type BridgeToastExtra = {
  readonly whyKey?: string;
  readonly howToUnblockKey?: string;
  readonly actionLabelKey?: string;
  readonly onActionId?: string;
  readonly dedupeKey?: string;
};

export type BridgeToastPusher = (
  level: 'info' | 'blocked',
  titleKey: string,
  extra?: BridgeToastExtra
) => void;

export function createBridgeToastPusher(
  notificationStack: NotificationStackController | undefined,
  nowFn: () => number
): BridgeToastPusher {
  return (level, titleKey, extra) => {
    notificationStack?.push({
      id: `${level}-${extra?.dedupeKey ?? titleKey}-${nowFn()}`,
      level,
      titleKey,
      persistent: level === 'blocked',
      ...extra,
    });
  };
}

export function startSyncProgressHandle(params: {
  readonly enabled: boolean;
  readonly progressBus: ProgressBus;
  readonly abortController: AbortController;
}): {
  readonly handle: ReturnType<ProgressBus['start']> | null;
  readonly onProgress?: (ev: Parameters<ProgressBus['emit']>[0]) => void;
} {
  if (!params.enabled) return { handle: null, onProgress: undefined };
  const handle = params.progressBus.start({
    source: 'data_worker',
    presentation: 'thin_bar',
    phaseMode: 'indeterminate',
    labelKey: 'sync.state_syncing',
    cancellable: true,
    onCancel: () => params.abortController.abort(),
  });
  return {
    handle,
    onProgress: (ev) => {
      if (!params.abortController.signal.aborted && !ev.done) {
        params.progressBus.emit({ ...ev, operationId: handle.operationId, presentation: 'thin_bar' });
      }
    },
  };
}

export function isSafTransportKind(
  kind: DeltaSyncTransportKind
): kind is 'local_folder' | 'android_saf' {
  return kind === 'local_folder' || kind === 'android_saf';
}

/**
 * Vérifie `queryPermission({ mode: 'readwrite' })` sur le handle racine SAF déjà hydraté
 * afin de distinguer *Prêt* vs *Ré-autorisation dossier requise* sans solliciter de geste.
 */
export async function inspectSafRootPermission(
  saf: SafLocalSyncTransport | null
): Promise<SafPermissionStatus> {
  if (!saf) return 'unknown';
  const handle = saf.getRootHandle() ?? (await saf.hydrateRootHandleFromIdb?.()) ?? null;
  if (!handle) return 'unknown';
  if (typeof handle.queryPermission !== 'function') return 'granted';
  try {
    const perm = await handle.queryPermission({ mode: 'readwrite' });
    return perm === 'granted' || perm === 'denied' || perm === 'prompt' ? perm : 'prompt';
  } catch {
    return 'prompt';
  }
}

/**
 * Déclenche `requestPermission({ mode: 'readwrite' })` de manière synchrone dans le tick du clic
 * (aucun `await` préalable — invariant `G-3`).
 */
export function reauthorizeSafHandleInClickTick(
  saf: SafLocalSyncTransport | null
): Promise<boolean> {
  if (!saf || !saf.getRootHandle()) return Promise.resolve(false);
  return saf.resumeFsaSessionOnUserGesture(true);
}

/**
 * Exécute la ré-autorisation SAF synchrone dans le tick du clic (`G-3`) puis applique l'état
 * de succès ou de refus sans bloquer la file de microtasks avant `requestPermission`.
 */
export function executeSafReauthorizationInClickTick(params: {
  readonly safTransport: SafLocalSyncTransport | null;
  readonly isDisposed: () => boolean;
  readonly onGranted: () => Promise<void>;
  readonly onDenied: () => void;
}): Promise<void> {
  const permPromise = reauthorizeSafHandleInClickTick(params.safTransport);
  return permPromise.then(async (granted) => {
    if (params.isDisposed()) return;
    if (granted) {
      await params.onGranted();
      return;
    }
    params.onDenied();
  });
}

/**
 * Sélectionne un dossier local / SAF en préservant impérativement le geste navigateur synchrone
 * avant tout `await` (`G-3`).
 */
export async function pickLocalFolderSafely(params: {
  readonly targetKind: 'local_folder' | 'android_saf';
  readonly currentSaf: SafLocalSyncTransport | null;
  readonly pickLocalDirectoryNow?: () => Promise<SafDirectoryHandleLike>;
  readonly ensureSafTransport: () => Promise<SafLocalSyncTransport | null>;
  readonly win?: Window;
  readonly i18n: I18nContract;
  readonly pushToast: BridgeToastPusher;
  readonly suppressToast?: boolean;
}): Promise<boolean> {
  const prePick =
    !params.currentSaf && params.pickLocalDirectoryNow ? params.pickLocalDirectoryNow() : null;
  try {
    const pickedHandle = prePick ? await prePick : null;
    const saf = await params.ensureSafTransport();
    if (!saf) {
      params.pushToast('info', 'sync.manual_no_transport');
      return false;
    }
    saf.setKind(params.targetKind);
    if (pickedHandle) await saf.setRootHandle(pickedHandle, true);
    else await saf.pickDirectory();
    return true;
  } catch (err) {
    const diag = classifyLocalFolderError(err, params.targetKind, isWindowInIframe(params.win));
    if (diag.kind === 'aborted') return false;
    if (!params.suppressToast) {
      params.pushToast('blocked', diag.titleKey, {
        whyKey: diag.whyKey,
        howToUnblockKey: diag.howToUnblockKey,
        dedupeKey: diag.dedupeKey,
      });
    }
    throw new Error(
      `${params.i18n.t(diag.titleKey)} — ${params.i18n.t(diag.whyKey)} ${params.i18n.t(diag.howToUnblockKey)}`
    );
  }
}

/** Purge le handle SAF courant et les clés IndexedDB `fsa_handles` / `writable_file_v1:*`. */
export async function disconnectSafTransport(
  currentSaf: SafLocalSyncTransport | null,
  ensureSaf: () => Promise<SafLocalSyncTransport | null>,
  wasSafTransport: boolean
): Promise<void> {
  const saf = currentSaf ?? (wasSafTransport ? await ensureSaf() : null);
  if (!saf) return;
  await saf.clearRootHandle();
}

export interface HeaderAuthDisplayInput {
  readonly syncTransport: DeltaSyncTransportKind;
  readonly authenticated: boolean;
  readonly accountLabel: string | null;
  readonly needsReconnectDrive: boolean;
  readonly needsReauthSaf: boolean;
  readonly localFolderName: string | null;
  readonly i18n: I18nContract;
}

export function resolveHeaderAuthDisplay(input: HeaderAuthDisplayInput): {
  readonly authState: HeaderAuthState;
  readonly hasLocalFolderHandle: boolean;
} {
  const { syncTransport, authenticated, accountLabel, needsReconnectDrive, needsReauthSaf, localFolderName, i18n } =
    input;
  const hasFolder = Boolean(localFolderName);
  if (isSafTransportKind(syncTransport)) {
    const locationLabel = syncTransport === 'android_saf'
      ? (hasFolder ? i18n.t('nav.location_android_saf_named', { name: localFolderName! }) : i18n.t('nav.location_android_saf'))
      : (hasFolder ? i18n.t('nav.location_local_folder_named', { name: localFolderName! }) : i18n.t('nav.location_local_folder'));
    if (hasFolder && needsReauthSaf) {
      return {
        authState: {
          isAuthenticated: false,
          label: i18n.t('sync.auth_local_reauth_required', { name: localFolderName! }),
          locationLabel,
        },
        hasLocalFolderHandle: true,
      };
    }
    if (hasFolder) {
      return {
        authState: {
          isAuthenticated: true,
          label: i18n.t('sync.auth_local_ready', { name: localFolderName! }),
          locationLabel,
        },
        hasLocalFolderHandle: true,
      };
    }
    return {
      authState: { isAuthenticated: false, label: i18n.t('nav.auth_login'), locationLabel },
      hasLocalFolderHandle: false,
    };
  }
  const driveLocation = accountLabel
    ? i18n.t('nav.location_google_drive_account', { account: accountLabel })
    : i18n.t('nav.location_google_drive');
  if (needsReconnectDrive) {
    return {
      authState: { isAuthenticated: false, label: i18n.t('sync.auth_expired'), locationLabel: driveLocation },
      hasLocalFolderHandle: hasFolder,
    };
  }
  const locationLabel = syncTransport === 'google_drive'
    ? driveLocation
    : (syncTransport === 'none' ? i18n.t('nav.location_opfs') : undefined);
  return {
    authState: {
      isAuthenticated: authenticated,
      label: authenticated ? accountLabel || i18n.t('nav.auth_connected') : i18n.t('nav.auth_login'),
      locationLabel,
    },
    hasLocalFolderHandle: hasFolder,
  };
}

export function buildSyncAuthExpiredToast(syncTransport: DeltaSyncTransportKind): {
  readonly titleKey: string;
  readonly whyKey: string;
  readonly howToUnblockKey: string;
  readonly dedupeKey: string;
} {
  if (isSafTransportKind(syncTransport)) {
    return {
      titleKey: 'sync.action_reauthorize_local_folder',
      whyKey: 'sync.state_saf_reauth_required',
      howToUnblockKey: 'sync.manual_error_how',
      dedupeKey: 'sync-saf-reauth',
    };
  }
  return {
    titleKey: 'sync.auth_expired',
    whyKey: 'sync.state_auth_expired',
    howToUnblockKey: 'sync.manual_error_how',
    dedupeKey: 'sync-auth-expired',
  };
}

export function notifyDriveNotConfiguredToast(pushToast: BridgeToastPusher): void {
  pushToast('blocked', 'sync.drive_not_configured_title', {
    whyKey: 'sync.drive_not_configured_why',
    howToUnblockKey: 'sync.drive_not_configured_how',
    dedupeKey: 'sync-drive-not-configured',
  });
}

export function pushSyncConflictToasts(
  recordIds: readonly string[],
  pushToast: BridgeToastPusher
): void {
  for (const recordId of recordIds) {
    pushToast('blocked', 'sync.conflict_title', {
      whyKey: 'sync.conflict_why',
      howToUnblockKey: 'sync.conflict_how',
      actionLabelKey: 'sync.conflict_open_action',
      onActionId: `open_conflict:${recordId}`,
      dedupeKey: `sync-conflict-${recordId}`,
    });
  }
}

export function notifySafReauthDeniedToast(pushToast: BridgeToastPusher): void {
  pushToast('blocked', 'sync.saf_permission_denied_title', {
    whyKey: 'sync.saf_permission_denied_why',
    howToUnblockKey: 'sync.saf_permission_denied_how',
    dedupeKey: 'sync-saf-reauth-denied',
  });
}

export function notifyManualSyncErrorToast(pushToast: BridgeToastPusher): void {
  pushToast('blocked', 'sync.state_error', {
    whyKey: 'sync.manual_error_why',
    howToUnblockKey: 'sync.manual_error_how',
    dedupeKey: 'sync-error',
  });
}

export function hasPendingOAuthReturnInLocation(loc?: Pick<Location, 'search' | 'hash'> | null): boolean {
  if (!loc) return false;
  const search = loc.search ?? '';
  const hash = loc.hash ?? '';
  const hasState = search.includes('state=') || hash.includes('state=');
  const hasTokenOrCode =
    search.includes('code=') || hash.includes('access_token=') || search.includes('access_token=');
  return hasState && hasTokenOrCode;
}

export function buildGlobalSyncConnectionOptions(params: {
  readonly snap: HeaderAuthAndSyncSnapshot;
  readonly onChooseLocalFolder: (kind?: 'local_folder' | 'android_saf') => Promise<void>;
  readonly onReauthorizeLocalFolder: () => Promise<void>;
  readonly onConnectGoogleDrive: () => Promise<void>;
  readonly onReconnectGoogleDrive: () => Promise<void>;
  readonly onSyncNow: () => Promise<void>;
  readonly onDisconnectSync: () => Promise<void>;
}): GlobalSyncConnectionOptions {
  const { snap } = params;
  return {
    syncTransport: snap.syncTransport,
    authenticated: snap.authState.isAuthenticated,
    accountLabel: snap.accountLabel,
    localFolderName: snap.localFolderName,
    hasLocalFolderHandle: snap.hasLocalFolderHandle,
    syncState: snap.syncState as DeltaSyncState,
    pendingOpsCount: snap.pendingOpsCount,
    lastSuccessAtMs: snap.lastSuccessAtMs,
    needsReconnectDrive: snap.needsReconnectDrive,
    needsReauthSaf: snap.needsReauthSaf,
    lastErrorMessage: snap.lastErrorCode ?? null,
    onChooseLocalFolder: params.onChooseLocalFolder,
    onReauthorizeLocalFolder: params.onReauthorizeLocalFolder,
    onConnectGoogleDrive: params.onConnectGoogleDrive,
    onReconnectGoogleDrive: params.onReconnectGoogleDrive,
    onSyncNow: params.onSyncNow,
    onDisconnectSync: params.onDisconnectSync,
  };
}

export async function buildDeviceProfilesModalOptions(
  profileMgr: DeviceProfileManager
): Promise<DeviceProfilesModalOptions> {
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

export async function openTrackedProfileRecoveryModal(params: {
  readonly profileMgr: DeviceProfileManager;
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18n: I18nContract;
  readonly isDisposed: () => boolean;
  readonly activeModals: Set<ModalController>;
}): Promise<{ readonly checked: boolean; readonly modal: ModalController | null }> {
  const rec = await params.profileMgr.detectAvailableProfilesForRecovery();
  if (!rec.isFreshOpfs || params.isDisposed()) return { checked: false, modal: null };
  const { openDeviceProfileRecoveryModal } = await import('../ui-kit/modalDeviceProfilesSection.ts');
  if (params.isDisposed()) return { checked: true, modal: null };
  const modal = openDeviceProfileRecoveryModal({
    profiles: rec.availableProfiles,
    doc: params.doc,
    stack: params.stack,
    i18n: params.i18n,
    onResumeProfile: async (id) => {
      await params.profileMgr.resumeDeviceProfile(id);
    },
    onCopyProfile: async (id) => {
      await params.profileMgr.copyDeviceProfileForNewDevice(id);
    },
    onStartFreshProfile: async () => {
      await params.profileMgr.ensureActiveDeviceProfile();
    },
    onClose: () => {
      params.activeModals.delete(modal);
    },
  });
  params.activeModals.add(modal);
  return { checked: true, modal };
}

export async function openTrackedFirstRunSyncModal(params: {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18n: I18nContract;
  readonly isDisposed: () => boolean;
  readonly activeModals: Set<ModalController>;
  readonly onChooseZip: () => void | Promise<void>;
  readonly onChooseLocalSync: () => void | Promise<void>;
  readonly onChooseDriveSync: () => void | Promise<void>;
}): Promise<ModalController | null> {
  if (params.isDisposed()) return null;
  const { openFirstRunChoiceModal } = await import('./shellBackupHelpers.ts');
  if (params.isDisposed()) return null;
  return openFirstRunChoiceModal({
    doc: params.doc,
    stack: params.stack,
    i18n: params.i18n,
    onChooseZip: params.onChooseZip,
    onChooseLocalSync: params.onChooseLocalSync,
    onChooseDriveSync: params.onChooseDriveSync,
    onTrack: (m) => {
      params.activeModals.add(m);
    },
    onUntrack: (m) => {
      params.activeModals.delete(m);
    },
  });
}
