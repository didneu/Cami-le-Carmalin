/**
 * @file src/renderer/shellModalsBridge.ts
 * @description Pont réel des 4 Modales de portée, zoom `G.4`, export/import `.zip` et création rapide Carnet `#1`.
 */

import type { JsonObject, JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult, ProgressEvent } from '../contracts/commands.ts';
import type { CanonicalLink, CanonicalSpace, LocalDeviceSettings } from '../contracts/store.ts';
import type { AnonymizedDiagnosticReport, AnonymizedErrorLogEntry, DataWorkerRequest, DiagnosticRuntimeInfo, I18nContract } from '../contracts/workers.ts';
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
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { createField } from '../ui-kit/field.ts';
import { createModal, type ModalController } from '../ui-kit/modal.ts';
import { navigationOverlayStack, type NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { openDeviceSettingsModal, openGlobalSettingsModal } from '../ui-kit/modalsGlobalAndDevice.ts';
import { openCarnetSettingsModal, openSharedCatalogsModal, type LegalEntityRecord, type PhysicalPersonRecord } from '../ui-kit/modalsCarnetAndShared.ts';
import type { MainMenuDrawerController } from '../ui-kit/mainMenuDrawer.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import {
  confirmAndRestoreOpfsBackup, createPendingBlobCleanups, openBackupZipModal, triggerDeferredBlobDownload, type BackupUrlApiLike,
} from './shellBackupHelpers.ts';
import {
  buildQuickCarnetSpace, buildUpdatedCarnetPayload, createDefaultDeviceSettings, createSharedPersonRecord, createSpaceShell,
  DEFAULT_GLOBAL_PREFS, DEVICE_SETTINGS_KV_KEY, extractCarnetAccessRule, isCarnetSpaceReadOnly, isPlainObj,
  normalizeDeviceSettings, normalizeGlobalPrefs, reconcileDeviceZoomPrefs, SHARED_CATALOG_LISTS_ID, spaceToCarnetSettings,
} from './shellCarnetSettingsMapper.ts';

export { createDefaultDeviceSettings, DEFAULT_GLOBAL_PREFS, DEVICE_SETTINGS_KV_KEY, extractCarnetAccessRule, isCarnetSpaceReadOnly, SHARED_CATALOG_LISTS_ID };

export interface RestoredBackupCounts {
  readonly carnets: number;
  readonly records: number;
  readonly links: number;
  readonly mediaBlobs: number;
}

export interface ShellModalsDataPort {
  getDeviceKv<T extends JsonValue = JsonValue>(key: string): Promise<T | undefined>;
  setDeviceKv(key: string, value: JsonValue): Promise<void>;
  getDiagnosticReport(runtimeInfo?: DiagnosticRuntimeInfo): Promise<{ readonly report: AnonymizedDiagnosticReport }>;
  exportBackupZip(
    params?: Omit<Extract<DataWorkerRequest, { kind: 'export_backup_zip' }>, 'requestId' | 'kind'>
  ): Promise<{ readonly zipBytes: Uint8Array; readonly fileName: string }>;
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
  readonly notificationStack?: NotificationStackController;
  readonly getMenuDrawer?: () => MainMenuDrawerController | null;
  readonly onSettingsApplied?: (settings: LocalDeviceSettings) => void | Promise<void>;
  readonly onAfterRestore?: () => void | Promise<void>;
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
  openBackupModal(): ModalController;
  exportBackupZip(): Promise<{ readonly fileName: string; readonly byteLength: number }>;
  importBackupZip(zipBytes: Uint8Array, mode?: 'smart_merge' | 'full_replace', restoreDeletedItems?: boolean): Promise<RestoredBackupCounts>;
  createQuickCarnet(opts?: QuickCarnetOptions): Promise<CanonicalSpace | null>;
  readDeviceSettings(): Promise<LocalDeviceSettings>;
  dispose(): void;
}

export function createShellModalsBridge(options: ShellModalsBridgeOptions): ShellModalsBridgeController {
  const { dataPort, commandBus, queryBus, uiActionBus, progressBus, userContext, entitlementGate, crashGuard } = options;
  const i18nSvc = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const nowFn = options.now ?? Date.now;
  const appVersion = options.appVersion ?? '2.0.0.0';
  const activeModals = new Set<ModalController>();
  const pendingBlobCleanups = createPendingBlobCleanups();
  let disposed = false;

  const getDoc = (): Document => options.doc ?? options.win?.document ?? document;
  const track = (m: ModalController): ModalController => (activeModals.add(m), m);
  const untrack = (m: ModalController | null): void => { if (m) activeModals.delete(m); };
  const strList = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.length > 0) : [];
  const pushInfo = (titleKey: string, params?: Record<string, string | number>): void =>
    void options.notificationStack?.push({ id: `info-${nowFn()}`, level: 'info', titleKey, params, persistent: false });
  const pushCriticalError = (titleKey: string, dedupeKey: string): void =>
    void options.notificationStack?.push({ id: `err-${dedupeKey}-${nowFn()}`, level: 'critical', titleKey, persistent: true, dedupeKey });
  const pushBlockedIfFailed = (res: CommandExecutionResult): boolean => {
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
    const [prefsSpace, profileSpaces] = await Promise.all([queryBus.getSpace('app_global_preferences'), queryBus.listSpaces('user_profile')]);
    const active = userContext.getActiveUser();
    const matched = (active ? profileSpaces.find((s) => s.id === active.userId || s.payload?.userId === active.userId) : undefined) ?? profileSpaces[0];
    const profile = matched ? normalizeUserProfile(matched.payload, active ?? undefined) : (active ?? createDefaultSoloAdminProfile());
    const modal = openGlobalSettingsModal({
      profile, globalPrefs: normalizeGlobalPrefs(prefsSpace?.payload), doc: getDoc(), stack, i18n: i18nSvc,
      onThemePreview: (theme) => applyTheme(theme, getDoc(), false),
      onOpenDeviceLabelsSettings: () => { void openDeviceModal(); },
      onOpenBackupZip: () => { openBackupModal(); },
      onClose: () => untrack(modal),
      onSave: async (next) => {
        const mergedPrefs: JsonObject = { ...(isPlainObj(prefsSpace?.payload) ? prefsSpace.payload : {}), ...(next.globalPrefs as unknown as JsonObject) };
        const r1 = await commandBus.dispatch({ kind: 'space.upsert', space: createSpaceShell('app_global_preferences', 'app_global_preferences', 'App Global Preferences', mergedPrefs) });
        if (pushBlockedIfFailed(r1)) return;
        const mergedProfile: JsonObject = { ...(isPlainObj(matched?.payload) ? matched.payload : {}), ...(next.profile as unknown as JsonObject) };
        const r2 = await commandBus.dispatch({ kind: 'space.upsert', space: createSpaceShell(next.profile.userId, 'user_profile', next.profile.displayName, mergedProfile) });
        if (pushBlockedIfFailed(r2)) return;
        userContext.upsertUser(next.profile);
        applyTheme(next.globalPrefs.theme, getDoc());
        writeVisualBootCache({ theme: next.globalPrefs.theme });
        pushInfo('notify.saved');
        await options.onReloadView?.();
      },
    });
    return track(modal);
  }

  async function openDeviceModal(): Promise<ModalController> {
    const doc = getDoc();
    const [persisted, prefsSpace] = await Promise.all([readDeviceSettings(), queryBus.getSpace('app_global_preferences')]);
    const settings = reconcileDeviceZoomPrefs(persisted, doc);
    const diagRes = await dataPort.getDiagnosticReport({ appVersion, syncTransportType: normalizeGlobalPrefs(prefsSpace?.payload).syncTransport });
    const mergedMap = new Map<string, AnonymizedErrorLogEntry>();
    for (const err of [...diagRes.report.recentErrors, ...crashGuard.getRecentErrors()]) mergedMap.set(`${err.atMs}|${err.source}|${err.code}`, err);
    const modal = openDeviceSettingsModal({
      settings,
      diagnosticReport: { ...diagRes.report, recentErrors: Array.from(mergedMap.values()).slice(-20) },
      schemaVersion: options.schemaVersion ?? diagRes.report.dbSchemaVersion, doc, stack, i18n: i18nSvc,
      onClose: () => untrack(modal),
      onToggleDevMode: (enabled) => {
        options.getMenuDrawer?.()?.setDevMode(enabled);
        pushInfo(enabled ? 'menu.dev_mode_enabled' : 'menu.dev_mode_disabled');
      },
      onExportBackupZip: () => void exportBackupZip().catch(() => pushCriticalError('rescue.export_error', 'backup-export')),
      onRestoreOpfsBackup: () => void confirmAndRestoreOpfsBackup({
        doc: getDoc(), stack, i18n: i18nSvc, restorePreMigrationBackup: () => dataPort.restorePreMigrationBackup(),
        onAfterRestore: async () => { await (options.onAfterRestore ? options.onAfterRestore() : options.onReloadView?.()); },
        pushInfo, pushCriticalError,
      }),
      onSave: async (next) => {
        const targetDoc = getDoc();
        await dataPort.setDeviceKv(DEVICE_SETTINGS_KV_KEY, next as unknown as JsonObject);
        await dataPort.setDeviceKv('active_user_id', next.activeUserId ?? null);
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
    const [space, sharedLists, settings] = await Promise.all([
      queryBus.getSpace(carnetId), queryBus.getSpace(SHARED_CATALOG_LISTS_ID), readDeviceSettings(),
    ]);
    if (!space || space.kind !== 'carnet') return null;
    const readOnly = isCarnetSpaceReadOnly(space, userContext, entitlementGate);
    const categories = strList(sharedLists?.payload?.carnetCategories).map((c) => ({ id: c, label: c }));
    const modal = openCarnetSettingsModal({
      carnet: spaceToCarnetSettings(space, readOnly), readOnly, devMode: settings.devMode, categories,
      doc: getDoc(), stack, i18n: i18nSvc, onClose: () => untrack(modal),
      onCheckDuplicates: options.onCheckDuplicates,
      onSave: async (next) => {
        const res = await commandBus.dispatch({
          kind: 'space.upsert', targetCarnetId: space.id,
          space: { ...space, name: next.name, payload: buildUpdatedCarnetPayload(space, next, nowFn) },
        });
        if (!pushBlockedIfFailed(res)) {
          pushInfo('notify.saved');
          await options.onReloadView?.();
        }
      },
      onDeleteCarnet: async (targetId) => {
        const res = await commandBus.dispatch({ kind: 'space.delete', spaceId: targetId, confirmedDoubleCheck: true });
        if (!pushBlockedIfFailed(res)) await options.onCarnetDeleted?.(targetId);
      },
    });
    return track(modal);
  }

  async function openSharedModal(): Promise<ModalController> {
    const [ppPage, plPage, listsSpace] = await Promise.all([
      queryBus.queryRecords({ ownerCarnetId: null, kind: 'person_physical', limit: 80, offset: 0 }),
      queryBus.queryRecords({ ownerCarnetId: null, kind: 'person_legal', limit: 80, offset: 0 }),
      queryBus.getSpace(SHARED_CATALOG_LISTS_ID),
    ]);
    const physicalPersons: PhysicalPersonRecord[] = await Promise.all(ppPage.page.items.map(async (r) => ({
      id: r.id,
      facet: isPlainObj(r.facets?.annuaire) ? (r.facets.annuaire as PhysicalPersonRecord['facet']) : { firstName: r.title },
      affiliatedEntityIds: (await queryBus.queryLinks({ recordId: r.id, direction: 'outgoing', relationType: 'affiliation', scopeCarnetId: null })).map((l) => l.targetId),
    })));
    const legalEntities: LegalEntityRecord[] = plPage.page.items.map((r) => ({
      id: r.id, facet: isPlainObj(r.facets?.annuaire) ? (r.facets.annuaire as LegalEntityRecord['facet']) : { legalName: r.title },
    }));
    const actorId = userContext.getActiveUser()?.userId ?? null;
    const modal = openSharedCatalogsModal({
      catalogs: {
        physicalPersons, legalEntities,
        carnetCategories: strList(listsSpace?.payload?.carnetCategories),
        icsRecipients: strList(listsSpace?.payload?.icsRecipients),
      },
      doc: getDoc(), stack, i18n: i18nSvc, onClose: () => untrack(modal),
      onAddPhysicalPerson: async (facet, affiliatedIds) => {
        const title = `${facet.firstName ?? ''} ${facet.lastName ?? ''}`.trim() || i18nSvc.t('modal4.unnamed');
        const rec = createSharedPersonRecord('person_physical', title, { ...facet } as unknown as JsonObject, actorId, nowFn());
        const res = await commandBus.dispatch({ kind: 'record.create', targetCarnetId: null, record: rec });
        if (pushBlockedIfFailed(res) || !res.ok || res.affectedIds.length === 0) return;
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
        return !pushBlockedIfFailed(res) && res.ok && res.affectedIds.length > 0 ? (res.affectedIds[0] || rec.id) : undefined;
      },
      onUpdateSharedLists: async (next) => {
        const prev = isPlainObj(listsSpace?.payload) ? listsSpace.payload : {};
        const payload: JsonObject = { ...prev, carnetCategories: next.carnetCategories, icsRecipients: next.icsRecipients };
        const space = createSpaceShell(SHARED_CATALOG_LISTS_ID, 'shared_catalog', 'Shared Catalog Lists', payload);
        pushBlockedIfFailed(await commandBus.dispatch({ kind: 'space.upsert', space }));
      },
    });
    return track(modal);
  }

  async function exportBackupZip(): Promise<{ readonly fileName: string; readonly byteLength: number }> {
    const rawUrl = options.urlApi ?? (options.win as { URL?: Partial<BackupUrlApiLike> } | undefined)?.URL ?? globalThis.URL;
    const urlApi = typeof rawUrl?.createObjectURL === 'function' && typeof rawUrl?.revokeObjectURL === 'function' ? (rawUrl as BackupUrlApiLike) : undefined;
    const handle = progressBus.start({ source: 'data_worker', presentation: 'panel', phaseMode: 'indeterminate', labelKey: 'progress.backup_export_start', cancellable: false });
    try {
      const { zipBytes, fileName } = await dataPort.exportBackupZip({ includeHumanCsv: true, includeDictionaryCsv: true, appVersion });
      if (urlApi) {
        const blob = typeof Blob === 'function'
          ? new Blob([new Uint8Array(zipBytes).buffer], { type: 'application/zip' })
          : ({ size: zipBytes.byteLength, type: 'application/zip' } as unknown as Blob);
        triggerDeferredBlobDownload(getDoc(), urlApi, blob, fileName, pendingBlobCleanups);
      }
      pushInfo('workspace.backup_exported_count', { fileName });
      return { fileName, byteLength: zipBytes.byteLength };
    } finally { progressBus.complete(handle.operationId); }
  }

  async function importBackupZip(zipBytes: Uint8Array, mode: 'smart_merge' | 'full_replace' = 'smart_merge', restoreDeletedItems = false) {
    const handle = progressBus.start({ source: 'data_worker', presentation: 'panel', phaseMode: 'indeterminate', labelKey: 'progress.backup_import_start', cancellable: false });
    try {
      const { restoredCounts } = await dataPort.importBackupZip({ zipBytes, mode, restoreDeletedItems });
      pushInfo('progress.backup_import_done');
      await (options.onAfterRestore ? options.onAfterRestore() : options.onReloadView?.());
      return restoredCounts;
    } catch (err) {
      pushCriticalError('workspace.backup_import_error', 'backup-import');
      throw err;
    } finally { progressBus.complete(handle.operationId); }
  }

  const openBackupModal = (): ModalController => track(openBackupZipModal({
    doc: getDoc(), stack, i18n: i18nSvc, onExportZip: exportBackupZip, onImportZip: importBackupZip,
    pushInfo, pushCriticalError, onModalClosed: (m) => untrack(m),
  }));

  async function createQuickCarnetDirect(rawName?: string): Promise<CanonicalSpace | null> {
    if (disposed || (rawName !== undefined && rawName.trim().length === 0)) return null;
    const space = await buildQuickCarnetSpace({ rawName, ownerUserId: userContext.getActiveUser()?.userId ?? null, i18n: i18nSvc, nowFn });
    if (disposed || pushBlockedIfFailed(await commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: space.id, space }))) return null;
    await uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: space.id });
    return space;
  }

  async function createQuickCarnet(opts: QuickCarnetOptions = {}): Promise<CanonicalSpace | null> {
    if (opts.name !== undefined && opts.name.trim().length === 0) return null;
    if (opts.direct === true || typeof opts.name === 'string') return createQuickCarnetDirect(opts.name);
    const doc = getDoc();
    return new Promise<CanonicalSpace | null>((resolve) => {
      let resolved = false;
      const done = (sp: CanonicalSpace | null): void => { if (!resolved) resolve(((resolved = true), sp)); };
      const mkDiv = (className: string): HTMLDivElement => Object.assign(doc.createElement('div') as HTMLDivElement, { className });
      const [content, footer] = [mkDiv('cami-modal-form'), mkDiv('cami-modal-actions')];
      const nameField = createField({
        name: 'quick_carnet_name', label: i18nSvc.t('modal3.carnet_name'), value: i18nSvc.t('workspace.default_carnet_name'),
        required: true, doc, onChange: () => nameField.setError(null),
      });
      nameField.mount(content);
      const submit = async (): Promise<void> => {
        const val = String(nameField.getValue()).trim();
        if (!val) return nameField.setError(i18nSvc.t('field.required_error'));
        const created = await createQuickCarnetDirect(val);
        await modal.close('programmatic');
        done(created);
      };
      const btns: ButtonController[] = [
        createButton({ label: i18nSvc.t('action.cancel'), variant: 'neutral', doc, onClick: () => void modal.close('close_button') }),
        createButton({ label: i18nSvc.t('action.save'), variant: 'primary', doc, onClick: () => void submit() }),
      ];
      btns[1].element.setAttribute('data-action', 'create-quick-carnet-save');
      btns.forEach((b) => b.mount(footer));
      const modal = createModal({
        id: 'cami-modal-quick-carnet', title: i18nSvc.t('workspace.quick_carnet_title'), content, footer,
        isFormModal: true, isDirty: () => false, onSaveShortcut: () => void submit(), doc, stack,
        onClose: () => {
          untrack(modal);
          nameField.unmount();
          btns.forEach((b) => b.unmount());
          done(null);
        },
      });
      modal.open();
      track(modal);
    });
  }

  return {
    openGlobalModal, openDeviceModal, openCarnetModal, openSharedModal, openBackupModal,
    exportBackupZip, importBackupZip, createQuickCarnet, readDeviceSettings,
    dispose(): void {
      disposed = true;
      Array.from(activeModals).forEach((m) => void m.close('programmatic'));
      activeModals.clear();
      pendingBlobCleanups.dispose();
    },
  };
}
