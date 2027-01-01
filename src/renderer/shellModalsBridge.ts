/**
 * @file src/renderer/shellModalsBridge.ts
 * @description Pont des 4 Modales de portée, backup `.zip` et création rapide Carnet `#1`.
 *   Délègue la synchro `DeltaSync` et les profils `Solution 2` à `shellSyncAndProfileBridge.ts`.
 */

import type { JsonObject, JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult, ProgressEvent } from '../contracts/commands.ts';
import type { BackupZipInspectionSummary, CanonicalLink, CanonicalSpace, LocalDeviceSettings } from '../contracts/store.ts';
import type { AnonymizedDiagnosticReport, DataWorkerRequest, DiagnosticRuntimeInfo, I18nContract } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { CrashGuardController } from '../kernel/crashGuard.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import { createDefaultSoloAdminProfile, normalizeUserProfile, type UserContext } from '../kernel/userContext.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { applyDensity, applyTheme, applyZoomPrefs } from '../theme/themeController.ts';
import { writeVisualBootCache } from '../theme/visualBootCache.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import { navigationOverlayStack, type NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { LegalEntityRecord, PhysicalPersonRecord } from '../ui-kit/modalsCarnetAndShared.ts';
import type { MainMenuDrawerController } from '../ui-kit/mainMenuDrawer.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import type {
  BackupExportRequestParams,
  BackupUrlApiLike,
  PendingBlobCleanupRegistry,
  RestoredBackupCounts,
} from './shellBackupHelpers.ts';
import {
  buildQuickCarnetSpace, buildUpdatedCarnetPayload, createDefaultDeviceSettings,
  createSharedPersonRecord, createSpaceShell, DEFAULT_GLOBAL_PREFS, DEVICE_SETTINGS_KV_KEY,
  extractCarnetAccessRule, extractComfortDevicePrefs, isCarnetSpaceReadOnly, isPlainObj,
  mergeRecentDiagnosticErrors, normalizeDeviceSettings, normalizeGlobalPrefs,
  reconcileDeviceZoomPrefs, SHARED_CATALOG_LISTS_ID, spaceToCarnetSettings,
} from './shellCarnetSettingsMapper.ts';
import type { DeltaSyncRpcDataPort, ShellSyncAndProfileBridgeController } from './shellSyncAndProfileBridge.ts';

export {
  createDefaultDeviceSettings, DEFAULT_GLOBAL_PREFS, DEVICE_SETTINGS_KV_KEY,
  extractCarnetAccessRule, isCarnetSpaceReadOnly, SHARED_CATALOG_LISTS_ID,
};
export type { DeltaSyncRpcDataPort, RestoredBackupCounts };

export interface ShellModalsDataPort extends Partial<DeltaSyncRpcDataPort> {
  getDeviceKv<T extends JsonValue = JsonValue>(key: string): Promise<T | undefined>;
  setDeviceKv(key: string, value: JsonValue): Promise<void>;
  getDiagnosticReport(runtimeInfo?: DiagnosticRuntimeInfo): Promise<{ readonly report: AnonymizedDiagnosticReport }>;
  exportBackupZip(
    params?: Omit<Extract<DataWorkerRequest, { kind: 'export_backup_zip' }>, 'requestId' | 'kind'>
  ): Promise<{ readonly zipBytes: Uint8Array; readonly fileName: string }>;
  inspectBackupZip?(
    zipBytes: Uint8Array
  ): Promise<{ readonly report: BackupZipInspectionSummary }>;
  importBackupZip(
    params: Omit<Extract<DataWorkerRequest, { kind: 'import_backup_zip' }>, 'requestId' | 'kind'>
  ): Promise<{ readonly restoredCounts: RestoredBackupCounts }>;
  restorePreMigrationBackup(fromVersion?: number): Promise<unknown>;
  onProgress?(listener: (event: ProgressEvent) => void): () => void;
}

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
  const readDeviceSettings = async (): Promise<LocalDeviceSettings> =>
    normalizeDeviceSettings(await dataPort.getDeviceKv<JsonObject>(DEVICE_SETTINGS_KV_KEY), userContext.getActiveUser()?.userId ?? null);

  async function openGlobalModal(): Promise<ModalController> {
    const [{ openGlobalSettingsModal }, prefsSpace, profileSpaces] = await Promise.all([
      import('../ui-kit/modalsGlobalAndDevice.ts'),
      queryBus.getSpace('app_global_preferences'),
      queryBus.listSpaces('user_profile'),
    ]);
    const active = userContext.getActiveUser();
    const matched = (active ? profileSpaces.find((s) => s.id === active.userId || s.payload?.userId === active.userId) : undefined) ?? profileSpaces[0];
    const profile = matched ? normalizeUserProfile(matched.payload, active ?? undefined) : (active ?? createDefaultSoloAdminProfile());
    const modal = openGlobalSettingsModal({
      profile,
      globalPrefs: normalizeGlobalPrefs(prefsSpace?.payload),
      syncConnection: syncBridge?.getGlobalSyncConnectionOptions(),
      getSyncConnection: syncBridge ? () => syncBridge.getGlobalSyncConnectionOptions() : undefined,
      doc: getDoc(),
      stack,
      i18n: i18nSvc,
      onThemePreview: (theme) => applyTheme(theme, getDoc(), false),
      onOpenDeviceLabelsSettings: () => { void openDeviceModal(); },
      onOpenBackupZip: () => { void openBackupModal(); },
      onClose: () => untrack(modal),
      onSave: async (next) => {
        const mergedPrefs: JsonObject = {
          ...(isPlainObj(prefsSpace?.payload) ? prefsSpace.payload : {}),
          ...(next.globalPrefs as unknown as JsonObject),
        };
        if (pushBlocked(await commandBus.dispatch({
          kind: 'space.upsert',
          space: createSpaceShell('app_global_preferences', 'app_global_preferences', 'App Global Preferences', mergedPrefs),
        }))) return;
        const mergedProfile: JsonObject = {
          ...(isPlainObj(matched?.payload) ? matched.payload : {}),
          ...(next.profile as unknown as JsonObject),
        };
        if (pushBlocked(await commandBus.dispatch({
          kind: 'space.upsert',
          space: createSpaceShell(next.profile.userId, 'user_profile', next.profile.displayName, mergedProfile),
        }))) return;
        userContext.upsertUser(next.profile);
        applyTheme(next.globalPrefs.theme, getDoc());
        writeVisualBootCache({ theme: next.globalPrefs.theme });
        await syncBridge?.hydrate();
        pushInfo('notify.saved');
        await (options.onAfterProfileSaved ? options.onAfterProfileSaved() : options.onReloadView?.());
      },
    });
    return track(modal);
  }

  async function openDeviceModal(): Promise<ModalController> {
    const doc = getDoc();
    const [{ openDeviceSettingsModal }, persisted, prefsSpace, deviceProfiles] = await Promise.all([
      import('../ui-kit/modalsGlobalAndDevice.ts'),
      readDeviceSettings(),
      queryBus.getSpace('app_global_preferences'),
      syncBridge ? syncBridge.loadDeviceProfilesModalOptions() : Promise.resolve(undefined),
    ]);
    const diagRes = await dataPort.getDiagnosticReport({
      appVersion,
      syncTransportType: normalizeGlobalPrefs(prefsSpace?.payload).syncTransport,
    });
    const modal = openDeviceSettingsModal({
      settings: reconcileDeviceZoomPrefs(persisted, doc),
      diagnosticReport: {
        ...diagRes.report,
        recentErrors: mergeRecentDiagnosticErrors(diagRes.report.recentErrors, crashGuard.getRecentErrors()),
      },
      schemaVersion: options.schemaVersion ?? diagRes.report.dbSchemaVersion,
      deviceProfiles,
      doc,
      stack,
      i18n: i18nSvc,
      onClose: () => untrack(modal),
      onToggleDevMode: (enabled) => {
        options.getMenuDrawer?.()?.setDevMode(enabled);
        pushInfo(enabled ? 'menu.dev_mode_enabled' : 'menu.dev_mode_disabled');
      },
      onExportBackupZip: () => void exportBackupZip().catch(() => pushCrit('rescue.export_error', 'backup-export')),
      onRestoreOpfsBackup: () => void (async () => {
        const { confirmAndRestoreOpfsBackup } = await import('./shellBackupHelpers.ts');
        await confirmAndRestoreOpfsBackup({
          doc: getDoc(),
          stack,
          i18n: i18nSvc,
          restorePreMigrationBackup: () => dataPort.restorePreMigrationBackup(),
          onAfterRestore: async () => { await (options.onAfterRestore ? options.onAfterRestore() : options.onReloadView?.()); },
          pushInfo,
          pushCriticalError: pushCrit,
        });
      })(),
      onSave: async (next) => {
        const targetDoc = getDoc();
        await dataPort.setDeviceKv(DEVICE_SETTINGS_KV_KEY, next as unknown as JsonObject);
        await dataPort.setDeviceKv('active_user_id', next.activeUserId ?? null);
        await syncBridge?.saveActiveDeviceComfortPrefs(extractComfortDevicePrefs(next));
        applyDensity(next.density, targetDoc);
        applyZoomPrefs(next.zoomPrefs, targetDoc);
        writeVisualBootCache({ density: next.density });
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
    const { extractNonEmptyStrList } = await import('./shellQuickModalHelpers.ts');
    const categories = extractNonEmptyStrList(sharedLists?.payload?.carnetCategories).map((c) => ({ id: c, label: c }));
    const modal = openCarnetSettingsModal({
      carnet: spaceToCarnetSettings(space, readOnly), readOnly, devMode: settings.devMode, categories,
      doc: getDoc(), stack, i18n: i18nSvc, onClose: () => untrack(modal),
      onCheckDuplicates: options.onCheckDuplicates,
      onSave: async (next) => {
        const res = await commandBus.dispatch({
          kind: 'space.upsert', targetCarnetId: space.id,
          space: { ...space, name: next.name, payload: buildUpdatedCarnetPayload(space, next, nowFn) },
        });
        if (!pushBlocked(res)) {
          pushInfo('notify.saved');
          await options.onReloadView?.();
        }
      },
      onDeleteCarnet: async (targetId) => {
        const res = await commandBus.dispatch({ kind: 'space.delete', spaceId: targetId, confirmedDoubleCheck: true });
        if (!pushBlocked(res)) await options.onCarnetDeleted?.(targetId);
      },
    });
    return track(modal);
  }

  async function openSharedModal(): Promise<ModalController> {
    const [{ openSharedCatalogsModal }, { loadSharedCatalogsSnapshot }, listsSpace] = await Promise.all([
      import('../ui-kit/modalsCarnetAndShared.ts'),
      import('./shellQuickModalHelpers.ts'),
      queryBus.getSpace(SHARED_CATALOG_LISTS_ID),
    ]);
    const catalogs = await loadSharedCatalogsSnapshot({
      listRecords: async (kind) => (await queryBus.queryRecords({ ownerCarnetId: null, kind, limit: 80, offset: 0 })).page.items,
      queryAffiliations: (recordId) => queryBus.queryLinks({ recordId, direction: 'outgoing', relationType: 'affiliation', scopeCarnetId: null }),
      getListsPayload: async () => (isPlainObj(listsSpace?.payload) ? listsSpace.payload : undefined),
    });
    const actorId = userContext.getActiveUser()?.userId ?? null;
    const modal = openSharedCatalogsModal({
      catalogs: {
        physicalPersons: catalogs.physicalPersons as PhysicalPersonRecord[],
        legalEntities: catalogs.legalEntities as LegalEntityRecord[],
        carnetCategories: catalogs.carnetCategories,
        icsRecipients: catalogs.icsRecipients,
      },
      doc: getDoc(), stack, i18n: i18nSvc, onClose: () => untrack(modal),
      onAddPhysicalPerson: async (facet, affiliatedIds) => {
        const title = `${facet.firstName ?? ''} ${facet.lastName ?? ''}`.trim() || i18nSvc.t('modal4.unnamed');
        const rec = createSharedPersonRecord('person_physical', title, { ...facet } as unknown as JsonObject, actorId, nowFn());
        const res = await commandBus.dispatch({ kind: 'record.create', targetCarnetId: null, record: rec });
        if (pushBlocked(res) || !res.ok || res.affectedIds.length === 0) return;
        const persistedId = res.affectedIds[0] || rec.id;
        for (const targetId of affiliatedIds) {
          const link: CanonicalLink = {
            id: generateUuidV7(nowFn()), scopeCarnetId: null, sourceId: persistedId, targetId,
            relationType: 'affiliation', meta: { roles: [] }, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
          };
          await commandBus.dispatch({ kind: 'link.upsert', targetCarnetId: null, link });
        }
        return persistedId;
      },
      onAddLegalEntity: async (facet) => {
        const title = facet.legalName?.trim() || i18nSvc.t('modal4.default_entity');
        const rec = createSharedPersonRecord('person_legal', title, { ...facet } as unknown as JsonObject, actorId, nowFn());
        const res = await commandBus.dispatch({ kind: 'record.create', targetCarnetId: null, record: rec });
        return !pushBlocked(res) && res.ok && res.affectedIds.length > 0 ? (res.affectedIds[0] || rec.id) : undefined;
      },
      onUpdateSharedLists: async (next) => {
        const prev = isPlainObj(listsSpace?.payload) ? listsSpace.payload : {};
        const payload: JsonObject = { ...prev, carnetCategories: next.carnetCategories, icsRecipients: next.icsRecipients };
        const space = createSpaceShell(SHARED_CATALOG_LISTS_ID, 'shared_catalog', 'Shared Catalog Lists', payload);
        pushBlocked(await commandBus.dispatch({ kind: 'space.upsert', space }));
      },
    });
    return track(modal);
  }

  async function exportBackupZip(
    params?: BackupExportRequestParams
  ): Promise<{ readonly fileName: string; readonly byteLength: number }> {
    const rawUrl = options.urlApi ?? (options.win as { URL?: Partial<BackupUrlApiLike> } | undefined)?.URL ?? globalThis.URL;
    const handle = progressBus.start({
      source: 'data_worker', presentation: 'panel', phaseMode: 'indeterminate',
      labelKey: 'progress.backup_export_start', cancellable: false,
    });
    try {
      await options.onBeforeExportBackup?.();
      const { createPendingBlobCleanups, runExportBackupZipHelper } = await import('./shellBackupHelpers.ts');
      if (!pendingBlobCleanups) pendingBlobCleanups = createPendingBlobCleanups();
      return await runExportBackupZipHelper({
        doc: getDoc(), rawUrl, appVersion, pendingBlobCleanups,
        exportZip: () => dataPort.exportBackupZip({
          includeHumanCsv: true, includeDictionaryCsv: true, appVersion,
          ...(params?.carnetIds && params.carnetIds.length > 0 ? { carnetIds: params.carnetIds } : {}),
          includeNotes: params?.includeNotes === true,
        }),
        pushInfo,
      });
    } finally {
      progressBus.complete(handle.operationId);
    }
  }

  async function importBackupZip(zipBytes: Uint8Array, mode: 'smart_merge' | 'full_replace' = 'smart_merge', restoreDeletedItems = false) {
    const handle = progressBus.start({
      source: 'data_worker', presentation: 'panel', phaseMode: 'indeterminate',
      labelKey: 'progress.backup_import_start', cancellable: false,
    });
    try {
      const [{ buildBackupRestoreToast }, { restoredCounts }] = await Promise.all([
        import('./shellBackupHelpers.ts'),
        dataPort.importBackupZip({ zipBytes, mode, restoreDeletedItems }),
      ]);
      commandBus.invalidateAllUndo();
      const summary = buildBackupRestoreToast(mode, restoredCounts);
      options.notificationStack?.push({
        id: `backup-restore-${nowFn()}`, level: 'info', titleKey: summary.titleKey,
        whyKey: summary.whyKey, howToUnblockKey: summary.howToUnblockKey,
        params: summary.params, persistent: false, autoDismissMs: summary.autoDismissMs,
      });
      await (options.onAfterRestore ? options.onAfterRestore() : options.onReloadView?.());
      return restoredCounts;
    } catch (err) {
      pushCrit('workspace.backup_import_error', 'backup-import');
      throw err;
    } finally {
      progressBus.complete(handle.operationId);
    }
  }

  const openBackupModal = async (): Promise<ModalController | null> => {
    if (disposed) return null;
    const { openBackupZipModal } = await import('./shellBackupHelpers.ts');
    if (disposed) return null;
    return track(openBackupZipModal({
      doc: getDoc(), stack, i18n: i18nSvc,
      activeCarnetId: options.getActiveCarnetId?.() ?? null,
      onExportZip: exportBackupZip,
      onInspectZip: dataPort.inspectBackupZip
        ? async (zipBytes) => (await dataPort.inspectBackupZip!(zipBytes)).report
        : undefined,
      onImportZip: importBackupZip,
      pushInfo, pushCriticalError: pushCrit, onModalClosed: (m) => untrack(m),
    }));
  };

  async function createQuickCarnetDirect(rawName?: string): Promise<CanonicalSpace | null> {
    if (disposed || (rawName !== undefined && rawName.trim().length === 0)) return null;
    const space = await buildQuickCarnetSpace({ rawName, ownerUserId: userContext.getActiveUser()?.userId ?? null, i18n: i18nSvc, nowFn });
    if (disposed || pushBlocked(await commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: space.id, space }))) return null;
    await uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: space.id });
    return space;
  }

  async function createQuickCarnet(opts: QuickCarnetOptions = {}): Promise<CanonicalSpace | null> {
    if (opts.name !== undefined && opts.name.trim().length === 0) return null;
    if (opts.direct === true || typeof opts.name === 'string') return createQuickCarnetDirect(opts.name);
    const { openQuickCarnetPrompt } = await import('./shellQuickModalHelpers.ts');
    if (disposed) return null;
    return openQuickCarnetPrompt({
      doc: getDoc(), stack, i18n: i18nSvc, onSubmit: createQuickCarnetDirect,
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
