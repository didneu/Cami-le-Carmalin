/**
 * @file src/renderer/shellModalsBridge.ts
 * @description Pont réel des 4 Modales de portée (`global`, `device`, `carnet`, `shared`),
 *   export/import `.zip` sous `ProgressBus`, préservation du zoom actif (`G.4`) et création
 *   rapide de Carnet `#1` via `loadTemplateBlueprint` / `createCarnetFromBlueprint`.
 */

import type { JsonObject, UUIDv7 } from '../contracts/core.ts';
import type { UserProfile } from '../contracts/extensibility.ts';
import type { CanonicalSpace, LocalDeviceSettings } from '../contracts/store.ts';
import { createDefaultSoloAdminProfile, normalizeUserProfile } from '../kernel/userContext.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { applyDensity, applyTheme, applyZoomPrefs } from '../theme/themeController.ts';
import { writeVisualBootCache } from '../theme/visualBootCache.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  openDeviceSettingsModal,
  openGlobalSettingsModal,
} from '../ui-kit/modalsGlobalAndDevice.ts';
import { openCarnetSettingsModal } from '../ui-kit/modalsCarnetAndShared.ts';
import {
  confirmAndRestoreOpfsBackup,
  createPendingBlobCleanups,
} from './shellBackupHelpers.ts';
import {
  buildCarnetPayloadFromSettings,
  createDefaultDeviceSettings,
  DEFAULT_GLOBAL_PREFS,
  DEVICE_SETTINGS_KV_KEY,
  extractCarnetAccessRule,
  isCarnetSpaceReadOnly,
  normalizeDeviceSettings,
  normalizeGlobalPrefs,
  reconcileZoomPrefsWithActive,
  SHARED_CATALOG_LISTS_ID,
  spaceToCarnetSettings,
} from './shellCarnetSettingsMapper.ts';
import {
  createBackupBridgeOps,
  createShellNotifier,
  mergeDiagnosticReportErrors,
  persistGlobalPrefsAndProfile,
} from './shellModalsBackupOps.ts';
import type {
  QuickCarnetOptions,
  ShellModalsBridgeController,
  ShellModalsBridgeOptions,
  ShellModalsDataPort,
  UrlObjectApiLike,
} from './shellModalsTypes.ts';
import {
  createQuickCarnetWithBlueprint,
  openQuickCarnetDialog,
  openSharedCatalogsBridgeModal,
} from './shellSharedAndQuickCarnet.ts';

export {
  createDefaultDeviceSettings,
  DEFAULT_GLOBAL_PREFS,
  DEVICE_SETTINGS_KV_KEY,
  extractCarnetAccessRule,
  isCarnetSpaceReadOnly,
  SHARED_CATALOG_LISTS_ID,
  type QuickCarnetOptions,
  type ShellModalsBridgeController,
  type ShellModalsBridgeOptions,
  type ShellModalsDataPort,
  type UrlObjectApiLike,
};

/** Instancie le pont réel des 4 Modales, ZIP & création rapide Carnet sur le Micro-Noyau. */
export function createShellModalsBridge(
  options: ShellModalsBridgeOptions
): ShellModalsBridgeController {
  const {
    dataPort,
    commandBus,
    queryBus,
    uiActionBus,
    progressBus,
    userContext,
    entitlementGate,
    crashGuard,
  } = options;
  const i18nSvc = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const nowFn = options.now ?? Date.now;
  const appVersion = options.appVersion ?? '2.0.0.0';
  const activeModals = new Set<ModalController>();
  const pendingBlobCleanups = createPendingBlobCleanups();
  const notifier = createShellNotifier(options.notificationStack, nowFn);
  let disposed = false;

  const getDoc = (): Document => options.doc ?? options.win?.document ?? document;
  const track = (m: ModalController): ModalController => {
    activeModals.add(m);
    return m;
  };
  const untrack = (m: ModalController | null): void => {
    if (m) activeModals.delete(m);
  };
  const runAfterRestore = async (): Promise<void> => {
    if (options.onAfterRestore) await options.onAfterRestore();
    else await options.onReloadView?.();
  };

  const backupOps = createBackupBridgeOps({
    dataPort,
    progressBus,
    notifier,
    appVersion,
    getDoc,
    win: options.win,
    urlApi: options.urlApi,
    stack,
    i18nSvc,
    pendingBlobCleanups,
    runAfterRestore,
    track,
    untrack,
  });

  async function readDeviceSettings(): Promise<LocalDeviceSettings> {
    const raw = await dataPort.getDeviceKv<JsonObject>(DEVICE_SETTINGS_KV_KEY);
    return normalizeDeviceSettings(raw, userContext.getActiveUser()?.userId ?? null);
  }

  async function openGlobalModal(): Promise<ModalController> {
    const [prefsSpace, profileSpaces] = await Promise.all([
      queryBus.getSpace('app_global_preferences'),
      queryBus.listSpaces('user_profile'),
    ]);
    const active = userContext.getActiveUser();
    const matched =
      (active
        ? profileSpaces.find((s) => s.id === active.userId || s.payload?.userId === active.userId)
        : undefined) ?? profileSpaces[0];
    const profile: UserProfile = matched
      ? normalizeUserProfile(matched.payload, active ?? undefined)
      : (active ?? createDefaultSoloAdminProfile());
    let modalRef: ModalController | null = null;
    modalRef = track(
      openGlobalSettingsModal({
        profile,
        globalPrefs: normalizeGlobalPrefs(prefsSpace?.payload),
        doc: getDoc(),
        stack,
        i18n: i18nSvc,
        onThemePreview: (theme) => applyTheme(theme, getDoc(), false),
        onOpenDeviceLabelsSettings: () => {
          void openDeviceModal();
        },
        onOpenBackupZip: () => {
          backupOps.openBackupModal();
        },
        onClose: () => {
          untrack(modalRef);
        },
        onSave: async (next) => {
          const saved = await persistGlobalPrefsAndProfile({
            commandBus,
            notifier,
            existingPrefsPayload: prefsSpace?.payload,
            existingProfilePayload: matched?.payload,
            nextGlobalPrefs: next.globalPrefs,
            nextProfile: next.profile,
          });
          if (!saved) return;
          userContext.upsertUser(next.profile);
          applyTheme(next.globalPrefs.theme, getDoc());
          writeVisualBootCache({ theme: next.globalPrefs.theme });
          notifier.pushInfo('notify.saved');
          await options.onReloadView?.();
        },
      })
    );
    return modalRef;
  }

  async function openDeviceModal(): Promise<ModalController> {
    const [persistedSettings, prefsSpace] = await Promise.all([
      readDeviceSettings(),
      queryBus.getSpace('app_global_preferences'),
    ]);
    const doc = getDoc();
    const settings: LocalDeviceSettings = {
      ...persistedSettings,
      zoomPrefs: reconcileZoomPrefsWithActive(persistedSettings.zoomPrefs, doc),
    };
    const syncTransportType = normalizeGlobalPrefs(prefsSpace?.payload).syncTransport;
    const diagRes = await dataPort.getDiagnosticReport({ appVersion, syncTransportType });
    const diagnosticReport = mergeDiagnosticReportErrors(
      diagRes.report,
      crashGuard.getRecentErrors()
    );
    let modalRef: ModalController | null = null;
    modalRef = track(
      openDeviceSettingsModal({
        settings,
        diagnosticReport,
        schemaVersion: options.schemaVersion ?? diagRes.report.dbSchemaVersion,
        doc,
        stack,
        i18n: i18nSvc,
        onClose: () => {
          untrack(modalRef);
        },
        onToggleDevMode: (enabled) => {
          options.getMenuDrawer?.()?.setDevMode(enabled);
          notifier.pushInfo(enabled ? 'menu.dev_mode_enabled' : 'menu.dev_mode_disabled');
        },
        onExportBackupZip: () => {
          void backupOps.exportBackupZip().catch(() => {
            notifier.pushCriticalError('rescue.export_error', 'backup-export');
          });
        },
        onRestoreOpfsBackup: () => {
          void confirmAndRestoreOpfsBackup({
            doc: getDoc(),
            stack,
            i18n: i18nSvc,
            restorePreMigrationBackup: () => dataPort.restorePreMigrationBackup(),
            onAfterRestore: runAfterRestore,
            pushInfo: notifier.pushInfo,
            pushCriticalError: notifier.pushCriticalError,
          });
        },
        onSave: async (next) => {
          const targetDoc = getDoc();
          await dataPort.setDeviceKv(DEVICE_SETTINGS_KV_KEY, next as unknown as JsonObject);
          await dataPort.setDeviceKv('active_user_id', next.activeUserId ?? null);
          applyDensity(next.density, targetDoc);
          applyZoomPrefs(next.zoomPrefs, targetDoc);
          writeVisualBootCache({ density: next.density });
          entitlementGate.setDevSimulatedTier(next.devTierSim);
          options.getMenuDrawer?.()?.setDevMode(next.devMode);
          notifier.pushInfo('notify.saved');
          await options.onSettingsApplied?.(next);
        },
      })
    );
    return modalRef;
  }

  async function openCarnetModal(carnetId: UUIDv7): Promise<ModalController | null> {
    const [space, sharedLists, settings] = await Promise.all([
      queryBus.getSpace(carnetId),
      queryBus.getSpace(SHARED_CATALOG_LISTS_ID),
      readDeviceSettings(),
    ]);
    if (!space || space.kind !== 'carnet') return null;
    const readOnly = isCarnetSpaceReadOnly(space, userContext, entitlementGate);
    const rawCats = Array.isArray(sharedLists?.payload?.carnetCategories)
      ? sharedLists.payload.carnetCategories
      : [];
    const categories = rawCats
      .filter((c): c is string => typeof c === 'string' && c.length > 0)
      .map((c) => ({ id: c, label: c }));
    let modalRef: ModalController | null = null;
    modalRef = track(
      openCarnetSettingsModal({
        carnet: spaceToCarnetSettings(space, readOnly),
        readOnly,
        devMode: settings.devMode,
        categories,
        doc: getDoc(),
        stack,
        i18n: i18nSvc,
        onClose: () => {
          untrack(modalRef);
        },
        onSave: async (next) => {
          const nextPayload = buildCarnetPayloadFromSettings(space.payload, next);
          const res = await commandBus.dispatch({
            kind: 'space.upsert',
            targetCarnetId: space.id,
            space: { ...space, name: next.name, payload: nextPayload },
          });
          if (!notifier.pushBlockedIfFailed(res)) {
            notifier.pushInfo('notify.saved');
            await options.onReloadView?.();
          }
        },
        onDeleteCarnet: async (targetId) => {
          const res = await commandBus.dispatch({
            kind: 'space.delete',
            spaceId: targetId,
            confirmedDoubleCheck: true,
          });
          if (!notifier.pushBlockedIfFailed(res)) await options.onCarnetDeleted?.(targetId);
        },
      })
    );
    return modalRef;
  }

  function openSharedModal(): Promise<ModalController> {
    return openSharedCatalogsBridgeModal({
      queryBus,
      commandBus,
      userContext,
      doc: getDoc(),
      stack,
      i18nSvc,
      nowFn,
      pushBlockedIfFailed: notifier.pushBlockedIfFailed,
      track,
      untrack,
    });
  }

  const createQuickCarnetDirect = (rawName?: string): Promise<CanonicalSpace | null> =>
    createQuickCarnetWithBlueprint({
      rawName,
      isDisposed: () => disposed,
      userContext,
      commandBus,
      uiActionBus,
      i18nSvc,
      nowFn,
      pushBlockedIfFailed: notifier.pushBlockedIfFailed,
    });

  function createQuickCarnet(opts: QuickCarnetOptions = {}): Promise<CanonicalSpace | null> {
    if (opts.name !== undefined && opts.name.trim().length === 0) return Promise.resolve(null);
    if (opts.direct === true || typeof opts.name === 'string') {
      return createQuickCarnetDirect(opts.name);
    }
    return openQuickCarnetDialog({
      doc: getDoc(),
      stack,
      i18nSvc,
      onCreateDirect: createQuickCarnetDirect,
      track,
      untrack,
    });
  }

  return {
    openGlobalModal,
    openDeviceModal,
    openCarnetModal,
    openSharedModal,
    openBackupModal: backupOps.openBackupModal,
    exportBackupZip: backupOps.exportBackupZip,
    importBackupZip: backupOps.importBackupZip,
    createQuickCarnet,
    readDeviceSettings,
    dispose(): void {
      disposed = true;
      for (const m of Array.from(activeModals)) void m.close('programmatic');
      activeModals.clear();
      pendingBlobCleanups.dispose();
    },
  };
}
