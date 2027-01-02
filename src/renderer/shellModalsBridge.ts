/**
 * @file src/renderer/shellModalsBridge.ts
 * @description Pont des 4 Modales de portée (`C4-1`, `C4-3`, `C4-4`, `C4-14`, `C4-18`, `Q22`),
 *   backup `.zip` et création générique de Carnet via `listRegisteredTemplates()`.
 */

import type { JsonObject, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { CanonicalSpace, LocalDeviceSettings } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { parseBriqueModuleKey } from '../compute/moduleKeyUtils.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { CrashGuardController } from '../kernel/crashGuard.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import { createDefaultSoloAdminProfile, normalizeUserProfile, type UserContext } from '../kernel/userContext.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { applyDensity, applyTheme, applyZoomPrefs, getActiveTheme } from '../theme/themeController.ts';
import { writeVisualBootCache } from '../theme/visualBootCache.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import { navigationOverlayStack, type NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { LegalEntityRecord, PhysicalPersonRecord } from '../ui-kit/modalsCarnetAndShared.ts';
import type { PwaUpdateCheckResult } from '../ui-kit/modalDeviceSettings.ts';
import type { MainMenuDrawerController } from '../ui-kit/mainMenuDrawer.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import type {
  BackupExportRequestParams, BackupUrlApiLike, PendingBlobCleanupRegistry, RestoredBackupCounts,
} from './shellBackupHelpers.ts';
import {
  buildQuickCarnetSpace, buildUpdatedCarnetPayload, createDefaultDeviceSettings,
  createSharedPersonRecord, createSpaceShell, DEFAULT_GLOBAL_PREFS, DEVICE_SETTINGS_KV_KEY,
  extractCarnetAccessRule, extractComfortDevicePrefs, isCarnetSpaceReadOnly, isPlainObj,
  mergeRecentDiagnosticErrors, normalizeDeviceSettings, normalizeGlobalPrefs,
  reconcileDeviceZoomPrefs, SHARED_CATALOG_LISTS_ID, spaceToCarnetSettings,
} from './shellCarnetSettingsMapper.ts';
import type { ShellModalsDataPort } from './shellModalsBridgeHelpers.ts';
import type { DeltaSyncRpcDataPort, ShellSyncAndProfileBridgeController } from './shellSyncAndProfileBridge.ts';

export {
  createDefaultDeviceSettings, DEFAULT_GLOBAL_PREFS, DEVICE_SETTINGS_KV_KEY,
  extractCarnetAccessRule, isCarnetSpaceReadOnly, SHARED_CATALOG_LISTS_ID,
};
export type { DeltaSyncRpcDataPort, RestoredBackupCounts, ShellModalsDataPort };

export type UrlObjectApiLike = BackupUrlApiLike;

export interface ShellModalsBridgeOptions {
  readonly dataPort: ShellModalsDataPort;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly uiActionBus: UiActionBus;
  readonly progressBus: ProgressBus;
  readonly userContext: UserContext;
  readonly entitlementGate: EntitlementGate;
  readonly crashGuard: Pick<CrashGuardController, 'getRecentErrors'>;
  readonly syncBridge?: ShellSyncAndProfileBridgeController;
  readonly notificationStack?: NotificationStackController;
  readonly getMenuDrawer?: () => MainMenuDrawerController | null;
  readonly getActiveCarnetId?: () => UUIDv7 | null;
  readonly onBeforeExportBackup?: () => Promise<void>;
  readonly onSettingsApplied?: (settings: LocalDeviceSettings) => void | Promise<void>;
  readonly onAfterRestore?: () => void | Promise<void>;
  readonly onAfterProfileSaved?: () => void | Promise<void>;
  readonly onReloadView?: () => void | Promise<void>;
  readonly onCarnetDeleted?: (deletedCarnetId: UUIDv7) => void | Promise<void>;
  readonly onCheckDuplicates?: (carnetId: UUIDv7) => void;
  readonly onOpenTrash?: (carnetId: UUIDv7) => void;
  readonly onExportCarnet?: (carnetId: UUIDv7) => void;
  readonly onReopenTemplateNotice?: (carnetId: UUIDv7) => void | Promise<void>;
  readonly onCheckPwaUpdate?: () => PwaUpdateCheckResult | Promise<PwaUpdateCheckResult>;
  readonly onClearAppCache?: () => void | boolean | Promise<void | boolean>;
  readonly appVersion?: string;
  readonly schemaVersion?: number;
  readonly doc?: Document;
  readonly win?: Window;
  readonly urlApi?: UrlObjectApiLike;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
  readonly now?: () => number;
}

export interface QuickCarnetOptions {
  readonly direct?: boolean;
  readonly name?: string;
  readonly templateId?: string | null;
}

export interface ShellModalsBridgeController {
  openGlobalModal(): Promise<ModalController>;
  openDeviceModal(): Promise<ModalController>;
  openCarnetModal(carnetId: UUIDv7): Promise<ModalController | null>;
  openSharedModal(): Promise<ModalController>;
  openBackupModal(): Promise<ModalController | null>;
  exportBackupZip(params?: BackupExportRequestParams): Promise<{ readonly fileName: string; readonly byteLength: number }>;
  importBackupZip(
    zipBytes: Uint8Array,
    mode?: 'smart_merge' | 'full_replace',
    restoreDeletedItems?: boolean
  ): Promise<RestoredBackupCounts>;
  createQuickCarnet(opts?: QuickCarnetOptions): Promise<CanonicalSpace | null>;
  readDeviceSettings(): Promise<LocalDeviceSettings>;
  dispose(): void;
}

export function createShellModalsBridge(options: ShellModalsBridgeOptions): ShellModalsBridgeController {
  const { dataPort, commandBus, queryBus, uiActionBus, progressBus, userContext, entitlementGate, crashGuard } = options;
  const syncBridge = options.syncBridge;
  const i18nSvc = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const nowFn = options.now ?? Date.now;
  const appVersion = options.appVersion ?? '2.0.0.0';
  const activeModals = new Set<ModalController>();
  let pendingBlobCleanups: PendingBlobCleanupRegistry | null = null;
  let disposed = false;

  const getDoc = (): Document => options.doc ?? options.win?.document ?? document;
  const track = (m: ModalController): ModalController => (activeModals.add(m), m);
  const untrack = (m: ModalController | null): void => { if (m) activeModals.delete(m); };
  const pushInfo = (titleKey: string, params?: Record<string, string | number>): void => {
    options.notificationStack?.push({ id: `info-${nowFn()}`, level: 'info', titleKey, params, persistent: false });
  };
  const pushCrit = (titleKey: string, dedupeKey: string): void => {
    options.notificationStack?.push({ id: `err-${dedupeKey}-${nowFn()}`, level: 'critical', titleKey, persistent: true, dedupeKey });
  };
  const pushBlocked = (res: CommandExecutionResult): boolean => {
    if (res.ok) return false;
    options.notificationStack?.push({
      id: `blocked-${res.code}-${nowFn()}`, level: 'blocked', titleKey: 'workspace.action_blocked',
      whyKey: res.whyKey, howToUnblockKey: res.howToUnblockKey, persistent: true, dedupeKey: res.code,
    });
    return true;
  };
  const assertCmdOk = (res: CommandExecutionResult): void => {
    if (pushBlocked(res)) throw new Error(res.ok ? 'BLOCKED' : res.code);
  };
  const readDeviceSettings = async (): Promise<LocalDeviceSettings> =>
    normalizeDeviceSettings(await dataPort.getDeviceKv<JsonObject>(DEVICE_SETTINGS_KV_KEY), userContext.getActiveUser()?.userId ?? null);

  async function openGlobalModal(): Promise<ModalController> {
    const [{ openGlobalSettingsModal }, { buildDynamicMenuActions }, prefsSpace, profileSpaces] = await Promise.all([
      import('../ui-kit/modalsGlobalAndDevice.ts'),
      import('./shellModalsBridgeHelpers.ts'),
      queryBus.getSpace('app_global_preferences'),
      queryBus.listSpaces('user_profile'),
    ]);
    const availableMenuActions = await buildDynamicMenuActions(queryBus, options.getActiveCarnetId?.() ?? null, i18nSvc);
    const active = userContext.getActiveUser();
    const matched = (active ? profileSpaces.find((s) => s.id === active.userId || s.payload?.userId === active.userId) : undefined) ?? profileSpaces[0];
    const profile = matched ? normalizeUserProfile(matched.payload, active ?? undefined) : (active ?? createDefaultSoloAdminProfile());
    const modal = openGlobalSettingsModal({
      profile, globalPrefs: normalizeGlobalPrefs(prefsSpace?.payload), availableMenuActions,
      syncConnection: syncBridge?.getGlobalSyncConnectionOptions(),
      getSyncConnection: syncBridge ? () => syncBridge.getGlobalSyncConnectionOptions() : undefined,
      doc: getDoc(), stack, i18n: i18nSvc,
      onOpenDeviceLabelsSettings: () => { void openDeviceModal(); },
      onOpenBackupZip: () => { void openBackupModal(); },
      onClose: () => untrack(modal),
      onSave: async (next) => {
        const mergedPrefs: JsonObject = { ...(isPlainObj(prefsSpace?.payload) ? prefsSpace.payload : {}), ...(next.globalPrefs as unknown as JsonObject) };
        assertCmdOk(await commandBus.dispatch({ kind: 'space.upsert', space: createSpaceShell('app_global_preferences', 'app_global_preferences', 'App Global Preferences', mergedPrefs) }));
        const mergedProfile: JsonObject = { ...(isPlainObj(matched?.payload) ? matched.payload : {}), ...(next.profile as unknown as JsonObject) };
        assertCmdOk(await commandBus.dispatch({ kind: 'space.upsert', space: createSpaceShell(next.profile.userId, 'user_profile', next.profile.displayName, mergedProfile) }));
        userContext.upsertUser(next.profile);
        await syncBridge?.hydrate();
        pushInfo('notify.saved');
        await (options.onAfterProfileSaved ? options.onAfterProfileSaved() : options.onReloadView?.());
      },
    });
    return track(modal);
  }

  async function openDeviceModal(): Promise<ModalController> {
    const doc = getDoc();
    const [{ openDeviceSettingsModal }, { defaultCheckPwaUpdate, defaultClearAppCache }, persisted, prefsSpace, deviceProfiles] = await Promise.all([
      import('../ui-kit/modalsGlobalAndDevice.ts'),
      import('./shellModalsBridgeHelpers.ts'),
      readDeviceSettings(),
      queryBus.getSpace('app_global_preferences'),
      syncBridge ? syncBridge.loadDeviceProfilesModalOptions() : Promise.resolve(undefined),
    ]);
    const diagRes = await dataPort.getDiagnosticReport({
      appVersion, syncTransportType: normalizeGlobalPrefs(prefsSpace?.payload).syncTransport,
    });
    const modal = openDeviceSettingsModal({
      settings: reconcileDeviceZoomPrefs(persisted, doc),
      diagnosticReport: { ...diagRes.report, recentErrors: mergeRecentDiagnosticErrors(diagRes.report.recentErrors, crashGuard.getRecentErrors()) },
      schemaVersion: options.schemaVersion ?? diagRes.report.dbSchemaVersion,
      deviceProfiles, doc, stack, i18n: i18nSvc,
      onClose: () => untrack(modal),
      onCheckPwaUpdate: options.onCheckPwaUpdate ?? defaultCheckPwaUpdate,
      onClearAppCache: options.onClearAppCache ?? defaultClearAppCache,
      onToggleDevMode: (enabled) => {
        options.getMenuDrawer?.()?.setDevMode(enabled);
        pushInfo(enabled ? 'menu.dev_mode_enabled' : 'menu.dev_mode_disabled');
      },
      onExportBackupZip: () => void exportBackupZip().catch(() => pushCrit('rescue.export_error', 'backup-export')),
      onRestoreOpfsBackup: () => void (async () => {
        const { confirmAndRestoreOpfsBackup } = await import('./shellBackupHelpers.ts');
        await confirmAndRestoreOpfsBackup({
          doc: getDoc(), stack, i18n: i18nSvc,
          restorePreMigrationBackup: () => dataPort.restorePreMigrationBackup(),
          onAfterRestore: async () => { await (options.onAfterRestore ? options.onAfterRestore() : options.onReloadView?.()); },
          pushInfo, pushCriticalError: pushCrit,
        });
      })(),
      onSave: async (next) => {
        const targetDoc = getDoc();
        await dataPort.setDeviceKv(DEVICE_SETTINGS_KV_KEY, next as unknown as JsonObject);
        await dataPort.setDeviceKv('active_user_id', next.activeUserId ?? null);
        await syncBridge?.saveActiveDeviceComfortPrefs(extractComfortDevicePrefs(next));
        if (next.theme) applyTheme(next.theme, targetDoc);
        applyDensity(next.density, targetDoc);
        applyZoomPrefs(next.zoomPrefs, targetDoc);
        writeVisualBootCache({ ...(next.theme ? { theme: next.theme } : {}), density: next.density });
        entitlementGate.setDevSimulatedTier(next.devTierSim);
        options.getMenuDrawer?.()?.setDevMode(next.devMode);
        pushInfo('notify.saved');
        await options.onSettingsApplied?.(next);
      },
    });
    return track(modal);
  }

  async function openCarnetModal(carnetId: UUIDv7): Promise<ModalController | null> {
    const [{ openCarnetSettingsModal }, space, sharedLists, settings] = await Promise.all([
      import('../ui-kit/modalsCarnetAndShared.ts'),
      queryBus.getSpace(carnetId),
      queryBus.getSpace(SHARED_CATALOG_LISTS_ID),
      readDeviceSettings(),
    ]);
    if (!space || space.kind !== 'carnet') return null;
    const readOnly = isCarnetSpaceReadOnly(space, userContext, entitlementGate);
    const [
      { extractNonEmptyStrList },
      { buildAvailableViewsForCarnet, buildCarnetModulesAndDescriptors, detectBriqueUsageForCarnet },
      { computeNationalHolidaysForYear },
    ] = await Promise.all([
      import('./shellQuickModalHelpers.ts'),
      import('./shellModalsBridgeHelpers.ts'),
      import('../compute/businessDaysHolidays.ts'),
    ]);
    const [modInfo, availableViews] = await Promise.all([
      buildCarnetModulesAndDescriptors(space, i18nSvc),
      buildAvailableViewsForCarnet(i18nSvc),
    ]);
    const categories = extractNonEmptyStrList(sharedLists?.payload?.carnetCategories).map((c) => ({ id: c, label: c }));
    const reopenNotice = options.onReopenTemplateNotice
      ? (id: string) => options.onReopenTemplateNotice!(id)
      : (space.templateId ? async () => {
        const [{ loadTemplateBlueprint }, { openTemplateFirstOpenNoticeModal }] = await Promise.all([
          import('./templateRegistry.ts'),
          import('./templateNoticeModal.ts'),
        ]);
        const bp = await loadTemplateBlueprint(space.templateId!);
        if (!bp) return;
        const noticeModal = openTemplateFirstOpenNoticeModal({
          blueprint: bp, ignoreDismissed: true, currentTheme: getActiveTheme(getDoc()),
          doc: getDoc(), stack,
        });
        if (noticeModal) track(noticeModal);
      } : undefined);
    const modal = openCarnetSettingsModal({
      carnet: spaceToCarnetSettings(space, readOnly), readOnly, devMode: settings.devMode, categories,
      optionalModules: modInfo.optionalModules,
      availableViews,
      briqueConfigDescriptors: modInfo.configDescriptors,
      generateId: generateUuidV7,
      computeNationalHolidays: computeNationalHolidaysForYear,
      hasTemplateNotice: Boolean(space.templateId || options.onReopenTemplateNotice),
      doc: getDoc(), stack, i18n: i18nSvc, onClose: () => untrack(modal),
      onOpenTrash: options.onOpenTrash
        ? (id) => options.onOpenTrash!(id)
        : () => { void uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: true }); },
      onCheckDuplicates: options.onCheckDuplicates,
      onExportCarnet: options.onExportCarnet
        ? (id) => options.onExportCarnet!(id)
        : (id) => { void exportBackupZip({ carnetIds: [id] }).catch(() => pushCrit('rescue.export_error', 'backup-export')); },
      onReopenTemplateNotice: reopenNotice,
      onInspectModuleUsage: (_cid, moduleKey) => detectBriqueUsageForCarnet(queryBus, space, moduleKey),
      onPurgeModuleData: async (cid, moduleKey, confirmedDoubleCheck) => {
        const parsed = parseBriqueModuleKey(moduleKey);
        const res = await commandBus.dispatch({
          kind: 'brique.purge_zero_trace',
          targetCarnetId: cid,
          carnetId: cid,
          briqueId: parsed.briqueId || moduleKey,
          ...(parsed.instanceId ? { instanceId: parsed.instanceId } : {}),
          confirmedDoubleCheck,
        });
        assertCmdOk(res);
      },
      onSave: async (next) => {
        const res = await commandBus.dispatch({
          kind: 'space.upsert', targetCarnetId: space.id,
          space: { ...space, name: next.name, payload: buildUpdatedCarnetPayload(space, next, nowFn) },
        });
        assertCmdOk(res);
        pushInfo('notify.saved');
        await options.onReloadView?.();
      },
      onDeleteCarnet: async (targetId) => {
        const res = await commandBus.dispatch({ kind: 'space.delete', spaceId: targetId, confirmedDoubleCheck: true });
        assertCmdOk(res);
        await options.onCarnetDeleted?.(targetId);
      },
    });
    return track(modal);
  }

  async function openSharedModal(): Promise<ModalController> {
    const [
      { openSharedCatalogsModal },
      { loadSharedCatalogsSnapshot, extractNonEmptyStrList },
      { buildSharedModalHandlers, queryAllRecordsUnbounded },
      listsSpace,
    ] = await Promise.all([
      import('../ui-kit/modalsCarnetAndShared.ts'),
      import('./shellQuickModalHelpers.ts'),
      import('./shellModalsBridgeHelpers.ts'),
      queryBus.getSpace(SHARED_CATALOG_LISTS_ID),
    ]);
    const catalogs = await loadSharedCatalogsSnapshot({
      listRecords: (kind) => queryAllRecordsUnbounded(queryBus, { ownerCarnetId: null, kind }),
      queryAffiliations: (recordId) => queryBus.queryLinks({ recordId, direction: 'outgoing', relationType: 'affiliation', scopeCarnetId: null }),
      getListsPayload: async () => (isPlainObj(listsSpace?.payload) ? listsSpace.payload : undefined),
    });
    const listObj = isPlainObj(listsSpace?.payload) ? listsSpace.payload : {};
    const handlers = buildSharedModalHandlers({
      commandBus, queryBus, pushBlocked, i18nSvc,
      actorId: userContext.getActiveUser()?.userId ?? null,
      nowFn, listsSpace, sharedCatalogListsId: SHARED_CATALOG_LISTS_ID,
      createSharedPersonRecord, createSpaceShell, isPlainObj, generateUuidV7,
    });
    const modal = openSharedCatalogsModal({
      catalogs: {
        physicalPersons: catalogs.physicalPersons as PhysicalPersonRecord[],
        legalEntities: catalogs.legalEntities as LegalEntityRecord[],
        carnetCategories: catalogs.carnetCategories, icsRecipients: catalogs.icsRecipients,
        actorRoleTypes: extractNonEmptyStrList(listObj.actorRoleTypes),
        userRoles: extractNonEmptyStrList(listObj.userRoles),
        places: extractNonEmptyStrList(listObj.places),
      },
      doc: getDoc(), stack, i18n: i18nSvc, onClose: () => untrack(modal),
      ...handlers,
    });
    return track(modal);
  }

  const exportBackupZip = async (params?: BackupExportRequestParams) => {
    const { runExportBackupZipBridge } = await import('./shellModalsBridgeHelpers.ts');
    return runExportBackupZipBridge({
      dataPort, progressBus, doc: getDoc(), appVersion, params,
      rawUrl: options.urlApi ?? (options.win as { URL?: Partial<BackupUrlApiLike> } | undefined)?.URL ?? globalThis.URL,
      onBeforeExportBackup: options.onBeforeExportBackup,
      getRegistry: () => pendingBlobCleanups,
      setRegistry: (r) => { pendingBlobCleanups = r; },
      pushInfo,
    });
  };

  const importBackupZip = async (zipBytes: Uint8Array, mode: 'smart_merge' | 'full_replace' = 'smart_merge', restoreDeletedItems = false) => {
    const { runImportBackupZipBridge } = await import('./shellModalsBridgeHelpers.ts');
    return runImportBackupZipBridge({
      dataPort, progressBus, nowFn, zipBytes, mode, restoreDeletedItems,
      invalidateAllUndo: () => commandBus.invalidateAllUndo(),
      notificationStack: options.notificationStack,
      onAfterRestore: options.onAfterRestore,
      onReloadView: options.onReloadView,
      pushCrit,
    });
  };

  const openBackupModal = async (): Promise<ModalController | null> => {
    if (disposed) return null;
    const { openBackupZipModal } = await import('./shellBackupHelpers.ts');
    if (disposed) return null;
    return track(openBackupZipModal({
      doc: getDoc(), stack, i18n: i18nSvc, activeCarnetId: options.getActiveCarnetId?.() ?? null,
      onExportZip: exportBackupZip,
      onInspectZip: dataPort.inspectBackupZip ? async (zipBytes) => (await dataPort.inspectBackupZip!(zipBytes)).report : undefined,
      onImportZip: importBackupZip, pushInfo, pushCriticalError: pushCrit, onModalClosed: (m) => untrack(m),
    }));
  };

  async function createQuickCarnetDirect(rawName?: string, templateId?: string | null): Promise<CanonicalSpace | null> {
    if (disposed || (rawName !== undefined && rawName.trim().length === 0)) return null;
    const space = await buildQuickCarnetSpace({ rawName, templateId, ownerUserId: userContext.getActiveUser()?.userId ?? null, i18n: i18nSvc, nowFn });
    if (disposed || pushBlocked(await commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: space.id, space }))) return null;
    await uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: space.id });
    return space;
  }

  async function createQuickCarnet(opts: QuickCarnetOptions = {}): Promise<CanonicalSpace | null> {
    if (opts.name !== undefined && opts.name.trim().length === 0) return null;
    if (opts.direct === true || typeof opts.name === 'string') return createQuickCarnetDirect(opts.name, opts.templateId);
    const { openQuickCarnetPrompt } = await import('./shellQuickModalHelpers.ts');
    if (disposed) return null;
    return openQuickCarnetPrompt({
      doc: getDoc(), stack, i18n: i18nSvc,
      onSubmit: (name, tplId) => createQuickCarnetDirect(name, tplId !== undefined ? tplId : opts.templateId),
      onTrack: (m) => { activeModals.add(m); }, onUntrack: untrack,
    });
  }

  return {
    openGlobalModal, openDeviceModal, openCarnetModal, openSharedModal, openBackupModal,
    exportBackupZip, importBackupZip, createQuickCarnet, readDeviceSettings,
    dispose(): void {
      disposed = true;
      Array.from(activeModals).forEach((m) => void m.close('programmatic'));
      activeModals.clear();
      pendingBlobCleanups?.dispose();
    },
  };
}
