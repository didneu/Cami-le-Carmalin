/**
 * @file src/renderer/shellModalsBridge.ts
 * @description Pont réel des 4 Modales de portée (`global`, `device`, `carnet`, `shared`),
 *   export/import `.zip` sous `ProgressBus` (révocation `URL.revokeObjectURL`) et création rapide de Carnet (`<= 600` l.).
 */

import type {
  CarnetAccessLevel, CarnetToneId, CarnetVisibility, JsonObject, JsonValue, PriorityCode, SystemStatusCode, UUIDv7,
} from '../contracts/core.ts';
import type { CommandExecutionResult, ProgressEvent } from '../contracts/commands.ts';
import type { CarnetAccessRule, UserProfile } from '../contracts/extensibility.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace, LocalDeviceSettings } from '../contracts/store.ts';
import type { AnonymizedDiagnosticReport, AnonymizedErrorLogEntry, DiagnosticRuntimeInfo, I18nContract } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { CrashGuardController } from '../kernel/crashGuard.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import { createDefaultSoloAdminProfile, normalizeUserProfile, type UserContext } from '../kernel/userContext.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { applyDensity, applyTheme, applyZoomPrefs, DEFAULT_ZOOM_PREFS } from '../theme/themeController.ts';
import { writeVisualBootCache } from '../theme/visualBootCache.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { createField, type FieldController } from '../ui-kit/field.ts';
import { createModal, type ModalController } from '../ui-kit/modal.ts';
import { navigationOverlayStack, type NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { openGlobalSettingsModal, openDeviceSettingsModal, type GlobalAppPreferences } from '../ui-kit/modalsGlobalAndDevice.ts';
import {
  openCarnetSettingsModal, openSharedCatalogsModal,
  type CarnetSettingsData, type LegalEntityRecord, type PhysicalPersonRecord,
} from '../ui-kit/modalsCarnetAndShared.ts';
import type { MainMenuDrawerController } from '../ui-kit/mainMenuDrawer.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';

export interface ShellModalsDataPort {
  getDeviceKv<T extends JsonValue = JsonValue>(key: string): Promise<T | undefined>;
  setDeviceKv(key: string, value: JsonValue): Promise<void>;
  getDiagnosticReport(runtimeInfo?: DiagnosticRuntimeInfo): Promise<{ readonly report: AnonymizedDiagnosticReport }>;
  exportBackupZip(params?: {
    readonly carnetIds?: readonly UUIDv7[]; readonly includeHumanCsv?: boolean;
    readonly includeDictionaryCsv?: boolean; readonly appVersion?: string;
  }): Promise<{ readonly zipBytes: Uint8Array; readonly fileName: string }>;
  importBackupZip(params: {
    readonly zipBytes: Uint8Array; readonly mode?: 'smart_merge' | 'full_replace'; readonly restoreDeletedItems?: boolean;
  }): Promise<{ readonly restoredCounts: { readonly carnets: number; readonly records: number; readonly links: number; readonly mediaBlobs: number } }>;
  restorePreMigrationBackup(fromVersion?: number): Promise<unknown>;
  onProgress?(listener: (event: ProgressEvent) => void): () => void;
}

export interface UrlObjectApiLike { createObjectURL(blob: Blob): string; revokeObjectURL(url: string): void; }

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
  readonly onReloadView?: () => void | Promise<void>;
  readonly onCarnetDeleted?: (deletedCarnetId: UUIDv7) => void | Promise<void>;
  readonly appVersion?: string;
  readonly schemaVersion?: number;
  readonly doc?: Document;
  readonly win?: Window;
  readonly urlApi?: UrlObjectApiLike;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
  readonly now?: () => number;
}

export interface QuickCarnetOptions { readonly direct?: boolean; readonly name?: string; }

export interface ShellModalsBridgeController {
  openGlobalModal(): Promise<ModalController>;
  openDeviceModal(): Promise<ModalController>;
  openCarnetModal(carnetId: UUIDv7): Promise<ModalController | null>;
  openSharedModal(): Promise<ModalController>;
  openBackupModal(): ModalController;
  exportBackupZip(): Promise<{ readonly fileName: string; readonly byteLength: number }>;
  importBackupZip(zipBytes: Uint8Array, mode?: 'smart_merge' | 'full_replace', restoreDeletedItems?: boolean): Promise<{ readonly carnets: number; readonly records: number; readonly links: number; readonly mediaBlobs: number }>;
  createQuickCarnet(opts?: QuickCarnetOptions): Promise<CanonicalSpace | null>;
  readDeviceSettings(): Promise<LocalDeviceSettings>;
  dispose(): void;
}

export const DEVICE_SETTINGS_KV_KEY = 'device_settings';
export const SHARED_CATALOG_LISTS_ID = 'shared_catalog_lists';
export const DEFAULT_GLOBAL_PREFS: GlobalAppPreferences = {
  theme: 'dark', rootFolderName: 'Cami-le-Carmalin', syncTransport: 'none',
  syncHeartbeatSeconds: 30, maxLocalBackups: 10, vaultAutoLockMinutes: 15,
};

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, fb: string): string => (typeof v === 'string' && v.trim().length > 0 ? v : fb);
const num = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
const bool = (v: unknown, fb: boolean): boolean => (typeof v === 'boolean' ? v : fb);

export function createDefaultDeviceSettings(activeUserId: UUIDv7 | null = null): LocalDeviceSettings {
  return {
    deviceId: generateUuidV7(), activeUserId, density: 'normal', zoomPrefs: { ...DEFAULT_ZOOM_PREFS },
    buttonLabelMode: 'icon_text', showUnsecuredBadge: true,
    calendarMonthPrefs: { heightMode: 'adaptive_week', maxItemsPerCell: 4 },
    devMode: false, devTierSim: null, trashSnoozeUntilMs: null, sensorConsents: {},
  };
}

/** Extrait la règle d'accès d'un espace Carnet avec repli défensif `private`. */
export function extractCarnetAccessRule(space: CanonicalSpace): CarnetAccessRule {
  const src = isObj(space.payload?.access) ? space.payload.access : (space.payload ?? {});
  const acl: Record<UUIDv7, CarnetAccessLevel> = {};
  if (isObj(src.acl)) {
    for (const [uid, level] of Object.entries(src.acl)) {
      if (level === 'none' || level === 'read' || level === 'write') acl[uid] = level;
    }
  }
  const vis = src.visibility;
  return {
    visibility: (vis === 'private' || vis === 'shared' || vis === 'public' ? vis : 'private') as CarnetVisibility,
    ownerUserId: typeof src.ownerUserId === 'string' && src.ownerUserId.length > 0 ? src.ownerUserId : null,
    acl,
  };
}

/** Calcule le verrouillage Lecture seule strict combinant `UserContext` + `EntitlementGate`. */
export function isCarnetSpaceReadOnly(space: CanonicalSpace, userContext: UserContext, gate: EntitlementGate): boolean {
  if (space.kind === 'meta_carnet') return true;
  const access = extractCarnetAccessRule(space);
  const byEntitlement = space.templateId?.trim() ? gate.isCarnetReadOnlyByEntitlement(space.templateId) : false;
  return !userContext.canWriteCarnet(access) || byEntitlement;
}

function normalizeGlobalPrefs(raw: unknown): GlobalAppPreferences {
  if (!isObj(raw)) return { ...DEFAULT_GLOBAL_PREFS };
  const theme = raw.theme === 'light' || raw.theme === 'forest' || raw.theme === 'leger' || raw.theme === 'dark' ? raw.theme : 'dark';
  const transport = raw.syncTransport === 'local_folder' || raw.syncTransport === 'google_drive' || raw.syncTransport === 'android_saf' || raw.syncTransport === 'onedrive' || raw.syncTransport === 'php_server'
    ? raw.syncTransport : 'none';
  return {
    theme, rootFolderName: str(raw.rootFolderName, DEFAULT_GLOBAL_PREFS.rootFolderName), syncTransport: transport,
    syncHeartbeatSeconds: num(raw.syncHeartbeatSeconds, DEFAULT_GLOBAL_PREFS.syncHeartbeatSeconds),
    maxLocalBackups: num(raw.maxLocalBackups, DEFAULT_GLOBAL_PREFS.maxLocalBackups),
    vaultAutoLockMinutes: num(raw.vaultAutoLockMinutes, DEFAULT_GLOBAL_PREFS.vaultAutoLockMinutes),
  };
}

function normalizeDeviceSettings(raw: unknown, activeUserId: UUIDv7 | null): LocalDeviceSettings {
  const base = createDefaultDeviceSettings(activeUserId);
  if (!isObj(raw)) return base;
  const density = raw.density === 'compact' || raw.density === 'comfort' || raw.density === 'normal' ? raw.density : base.density;
  const labelMode = raw.buttonLabelMode === 'icon_only' || raw.buttonLabelMode === 'text_only' || raw.buttonLabelMode === 'icon_text'
    ? raw.buttonLabelMode : base.buttonLabelMode;
  const rawZoom = isObj(raw.zoomPrefs) ? raw.zoomPrefs : {};
  const rawCal = isObj(raw.calendarMonthPrefs) ? raw.calendarMonthPrefs : {};
  const hm = rawCal.heightMode === 'weighted_month' || rawCal.heightMode === 'fixed' || rawCal.heightMode === 'adaptive_week'
    ? rawCal.heightMode : base.calendarMonthPrefs.heightMode;
  const sim = raw.devTierSim === 'gratuit' || raw.devTierSim === 'plus' || raw.devTierSim === 'complet' || raw.devTierSim === 'expert'
    ? raw.devTierSim : null;
  const sensors: Record<string, boolean> = {};
  if (isObj(raw.sensorConsents)) for (const [k, v] of Object.entries(raw.sensorConsents)) if (typeof v === 'boolean') sensors[k] = v;
  return {
    deviceId: str(raw.deviceId, base.deviceId), activeUserId: typeof raw.activeUserId === 'string' ? raw.activeUserId : activeUserId, density,
    zoomPrefs: { dataScalePct: num(rawZoom.dataScalePct, DEFAULT_ZOOM_PREFS.dataScalePct), uiScalePct: num(rawZoom.uiScalePct, DEFAULT_ZOOM_PREFS.uiScalePct), pinchEnabled: bool(rawZoom.pinchEnabled, DEFAULT_ZOOM_PREFS.pinchEnabled) },
    buttonLabelMode: labelMode, showUnsecuredBadge: bool(raw.showUnsecuredBadge, true),
    calendarMonthPrefs: { heightMode: hm, maxItemsPerCell: num(rawCal.maxItemsPerCell, 4) },
    devMode: bool(raw.devMode, false), devTierSim: sim,
    trashSnoozeUntilMs: typeof raw.trashSnoozeUntilMs === 'number' ? raw.trashSnoozeUntilMs : null, sensorConsents: sensors,
  };
}

function spaceToCarnetSettings(space: CanonicalSpace, readOnly: boolean): CarnetSettingsData {
  const p = isObj(space.payload) ? space.payload : {};
  const mods = Array.isArray(p.enabledModules) ? p.enabledModules.filter((m): m is string => typeof m === 'string') : [];
  return {
    id: space.id, name: space.name, categoryId: typeof p.categoryId === 'string' && p.categoryId ? p.categoryId : null,
    iconId: str(p.iconId, '1B'), toneId: str(p.toneId, '1') as CarnetToneId, defaultViewId: str(p.defaultViewId, 'liste'),
    hideCompletedByDefault: bool(p.hideCompletedByDefault, false), hideArchivableByDefault: bool(p.hideArchivableByDefault, false),
    hideRecurrencesByDefault: bool(p.hideRecurrencesByDefault, false),
    defaultPriority: str(p.defaultPriority, 'normale') as PriorityCode, defaultStatus: str(p.defaultStatus, 'active') as SystemStatusCode,
    defaultDurationMinutes: num(p.defaultDurationMinutes, 30), maxMediaPerElement: num(p.maxMediaPerElement, 10),
    maxMediaFileSizeMb: num(p.maxMediaFileSizeMb, 10), dayStartHour: str(p.dayStartHour, '08:00'),
    dayEndHour: str(p.dayEndHour, '20:00'), slotStepMinutes: num(p.slotStepMinutes, 30),
    printPaperFormat: p.printPaperFormat === 'Letter' ? 'Letter' : 'A4', printOrientation: p.printOrientation === 'landscape' ? 'landscape' : 'portrait',
    printMarginsMm: num(p.printMarginsMm, 12), defaultSpreadsheetFormat: p.defaultSpreadsheetFormat === 'csv' ? 'csv' : 'xlsx',
    currencySymbol: str(p.currencySymbol, '€'), currencyPosition: p.currencyPosition === 'before' ? 'before' : 'after',
    enabledModuleIds: mods, readOnly,
  };
}

/** Instancie le pont réel des 4 Modales, ZIP & création rapide Carnet sur le Micro-Noyau. */
export function createShellModalsBridge(options: ShellModalsBridgeOptions): ShellModalsBridgeController {
  const { dataPort, commandBus, queryBus, uiActionBus, progressBus, userContext, entitlementGate, crashGuard } = options;
  const i18nSvc = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const nowFn = options.now ?? Date.now;
  const appVersion = options.appVersion ?? '2.0.0.0';
  const activeModals = new Set<ModalController>();
  let disposed = false;

  const getDoc = (): Document => options.doc ?? options.win?.document ?? document;
  const track = (m: ModalController): ModalController => { activeModals.add(m); return m; };
  const untrack = (m: ModalController | null): void => { if (m) activeModals.delete(m); };
  const pushBlockedIfFailed = (res: CommandExecutionResult): boolean => {
    if (res.ok) return false;
    options.notificationStack?.push({
      id: `blocked-${res.code}-${nowFn()}`, level: 'blocked', titleKey: 'workspace.action_blocked',
      whyKey: res.whyKey, howToUnblockKey: res.howToUnblockKey, persistent: true, dedupeKey: res.code,
    });
    return true;
  };
  const pushInfo = (titleKey: string, params?: Record<string, string | number>): void => {
    options.notificationStack?.push({ id: `info-${nowFn()}`, level: 'info', titleKey, params, persistent: false });
  };
  const pushCriticalError = (titleKey: string, dedupeKey: string): void => {
    options.notificationStack?.push({ id: `err-${dedupeKey}-${nowFn()}`, level: 'critical', titleKey, persistent: true, dedupeKey });
  };

  async function readDeviceSettings(): Promise<LocalDeviceSettings> {
    const raw = await dataPort.getDeviceKv<JsonObject>(DEVICE_SETTINGS_KV_KEY);
    return normalizeDeviceSettings(raw, userContext.getActiveUser()?.userId ?? null);
  }

  async function openGlobalModal(): Promise<ModalController> {
    const [prefsSpace, profileSpaces] = await Promise.all([queryBus.getSpace('app_global_preferences'), queryBus.listSpaces('user_profile')]);
    const active = userContext.getActiveUser();
    const matched = (active ? profileSpaces.find((s) => s.id === active.userId || s.payload?.userId === active.userId) : undefined) ?? profileSpaces[0];
    const profile: UserProfile = matched ? normalizeUserProfile(matched.payload, active ?? undefined) : (active ?? createDefaultSoloAdminProfile());
    const globalPrefs = normalizeGlobalPrefs(prefsSpace?.payload);

    let modalRef: ModalController | null = null;
    modalRef = track(openGlobalSettingsModal({
      profile, globalPrefs, doc: getDoc(), stack, i18n: i18nSvc,
      onThemePreview: (theme) => applyTheme(theme, getDoc(), false),
      onOpenDeviceLabelsSettings: () => { void openDeviceModal(); },
      onOpenBackupZip: () => { openBackupModal(); },
      onClose: () => { untrack(modalRef); },
      onSave: async (next) => {
        const doc = getDoc();
        const mergedPrefs: JsonObject = {
          ...(isObj(prefsSpace?.payload) ? prefsSpace.payload : {}),
          ...(next.globalPrefs as unknown as JsonObject),
        };
        const r1 = await commandBus.dispatch({
          kind: 'space.upsert',
          space: { id: 'app_global_preferences', kind: 'app_global_preferences', name: 'App Global Preferences', templateId: null, payload: mergedPrefs, fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null },
        });
        if (pushBlockedIfFailed(r1)) return;
        const mergedProfile: JsonObject = {
          ...(isObj(matched?.payload) ? matched.payload : {}),
          ...(next.profile as unknown as JsonObject),
        };
        const r2 = await commandBus.dispatch({
          kind: 'space.upsert',
          space: { id: next.profile.userId, kind: 'user_profile', name: next.profile.displayName, templateId: null, payload: mergedProfile, fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null },
        });
        if (pushBlockedIfFailed(r2)) return;
        userContext.upsertUser(next.profile);
        applyTheme(next.globalPrefs.theme, doc);
        writeVisualBootCache({ theme: next.globalPrefs.theme });
        pushInfo('notify.saved');
        await options.onReloadView?.();
      },
    }));
    return modalRef;
  }

  async function openDeviceModal(): Promise<ModalController> {
    const [settings, prefsSpace] = await Promise.all([readDeviceSettings(), queryBus.getSpace('app_global_preferences')]);
    const syncTransportType = normalizeGlobalPrefs(prefsSpace?.payload).syncTransport;
    const diagRes = await dataPort.getDiagnosticReport({ appVersion, syncTransportType });
    const mergedMap = new Map<string, AnonymizedErrorLogEntry>();
    for (const err of [...diagRes.report.recentErrors, ...crashGuard.getRecentErrors()]) {
      mergedMap.set(`${err.atMs}|${err.source}|${err.code}`, err);
    }
    const diagnosticReport: AnonymizedDiagnosticReport = { ...diagRes.report, recentErrors: Array.from(mergedMap.values()).slice(-20) };

    let modalRef: ModalController | null = null;
    modalRef = track(openDeviceSettingsModal({
      settings, diagnosticReport, schemaVersion: options.schemaVersion ?? diagRes.report.dbSchemaVersion,
      doc: getDoc(), stack, i18n: i18nSvc,
      onClose: () => { untrack(modalRef); },
      onToggleDevMode: (enabled) => {
        options.getMenuDrawer?.()?.setDevMode(enabled);
        pushInfo(enabled ? 'menu.dev_mode_enabled' : 'menu.dev_mode_disabled');
      },
      onExportBackupZip: () => {
        void exportBackupZip().catch(() => { pushCriticalError('rescue.export_error', 'backup-export'); });
      },
      onRestoreOpfsBackup: () => {
        void (async () => {
          try {
            const restored = await dataPort.restorePreMigrationBackup();
            if (restored === false || (isObj(restored) && restored.restored === false)) {
              pushCriticalError('notify.validation_error_why', 'opfs-restore');
              return;
            }
            pushInfo('progress.backup_import_done');
            await options.onReloadView?.();
          } catch {
            pushCriticalError('notify.validation_error_why', 'opfs-restore');
          }
        })();
      },
      onSave: async (next) => {
        const doc = getDoc();
        await dataPort.setDeviceKv(DEVICE_SETTINGS_KV_KEY, next as unknown as JsonObject);
        applyDensity(next.density, doc);
        applyZoomPrefs(next.zoomPrefs, doc);
        writeVisualBootCache({ density: next.density });
        entitlementGate.setDevSimulatedTier(next.devTierSim);
        options.getMenuDrawer?.()?.setDevMode(next.devMode);
        pushInfo('notify.saved');
        await options.onSettingsApplied?.(next);
      },
    }));
    return modalRef;
  }

  async function openCarnetModal(carnetId: UUIDv7): Promise<ModalController | null> {
    const [space, sharedLists, settings] = await Promise.all([
      queryBus.getSpace(carnetId), queryBus.getSpace(SHARED_CATALOG_LISTS_ID), readDeviceSettings(),
    ]);
    if (!space || space.kind !== 'carnet') return null;
    const readOnly = isCarnetSpaceReadOnly(space, userContext, entitlementGate);
    const rawCats = Array.isArray(sharedLists?.payload?.carnetCategories) ? sharedLists.payload.carnetCategories : [];
    const categories = rawCats.filter((c): c is string => typeof c === 'string' && c.length > 0).map((c) => ({ id: c, label: c }));

    let modalRef: ModalController | null = null;
    modalRef = track(openCarnetSettingsModal({
      carnet: spaceToCarnetSettings(space, readOnly), readOnly, devMode: settings.devMode, categories,
      doc: getDoc(), stack, i18n: i18nSvc,
      onClose: () => { untrack(modalRef); },
      onSave: async (next) => {
        const nextPayload: JsonObject = {
          ...(isObj(space.payload) ? space.payload : {}),
          categoryId: next.categoryId, iconId: next.iconId, toneId: next.toneId, defaultViewId: next.defaultViewId,
          hideCompletedByDefault: next.hideCompletedByDefault, hideArchivableByDefault: next.hideArchivableByDefault,
          hideRecurrencesByDefault: next.hideRecurrencesByDefault, defaultPriority: next.defaultPriority,
          defaultStatus: next.defaultStatus, defaultDurationMinutes: next.defaultDurationMinutes,
          maxMediaPerElement: next.maxMediaPerElement, maxMediaFileSizeMb: next.maxMediaFileSizeMb,
          dayStartHour: next.dayStartHour, dayEndHour: next.dayEndHour, slotStepMinutes: next.slotStepMinutes,
          printPaperFormat: next.printPaperFormat, printOrientation: next.printOrientation, printMarginsMm: next.printMarginsMm,
          defaultSpreadsheetFormat: next.defaultSpreadsheetFormat, currencySymbol: next.currencySymbol, currencyPosition: next.currencyPosition,
          enabledModules: [...next.enabledModuleIds],
        };
        const res = await commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: space.id, space: { ...space, name: next.name, payload: nextPayload } });
        if (!pushBlockedIfFailed(res)) { pushInfo('notify.saved'); await options.onReloadView?.(); }
      },
      onDeleteCarnet: async (targetId) => {
        const res = await commandBus.dispatch({ kind: 'space.delete', spaceId: targetId, confirmedDoubleCheck: true });
        if (!pushBlockedIfFailed(res)) await options.onCarnetDeleted?.(targetId);
      },
    }));
    return modalRef;
  }

  async function openSharedModal(): Promise<ModalController> {
    const [ppPage, plPage, listsSpace] = await Promise.all([
      queryBus.queryRecords({ ownerCarnetId: null, kind: 'person_physical', limit: 80, offset: 0 }),
      queryBus.queryRecords({ ownerCarnetId: null, kind: 'person_legal', limit: 80, offset: 0 }),
      queryBus.getSpace(SHARED_CATALOG_LISTS_ID),
    ]);
    const physicalPersons: PhysicalPersonRecord[] = await Promise.all(
      ppPage.page.items.map(async (r) => {
        const links = await queryBus.queryLinks({ recordId: r.id, direction: 'outgoing', relationType: 'affiliation', scopeCarnetId: null });
        const facet = isObj(r.facets?.annuaire) ? (r.facets.annuaire as PhysicalPersonRecord['facet']) : { firstName: r.title };
        return { id: r.id, facet, affiliatedEntityIds: links.map((l) => l.targetId) };
      })
    );
    const legalEntities: LegalEntityRecord[] = plPage.page.items.map((r) => ({
      id: r.id, facet: isObj(r.facets?.annuaire) ? (r.facets.annuaire as LegalEntityRecord['facet']) : { legalName: r.title },
    }));
    const rawCats = Array.isArray(listsSpace?.payload?.carnetCategories) ? listsSpace.payload.carnetCategories : [];
    const rawIcs = Array.isArray(listsSpace?.payload?.icsRecipients) ? listsSpace.payload.icsRecipients : [];
    const actorId = userContext.getActiveUser()?.userId ?? null;
    const makeBase = (kind: 'person_physical' | 'person_legal', title: string, facet: JsonObject): CanonicalRecord => {
      const ts = nowFn();
      return {
        id: generateUuidV7(ts), ownerCarnetId: null, parentId: null, kind, rankKey: 'n', title, timeMode: 'none',
        startLocal: null, endLocal: null, startTz: null, endTz: null, startUtcMs: null, endUtcMs: null, dueLocal: null, dueUtcMs: null,
        reminders: [], statusCode: 'active', priorityCode: 'normale', facets: { annuaire: facet }, fieldHlc: {},
        vaultScope: null, encryptedPayload: null, schemaVersion: 1, createdBy: actorId, updatedBy: actorId,
        createdAtMs: ts, updatedAtMs: ts, hlcUpdated: '', archivedAtMs: null, archivePackId: null, sealedHash: null,
        recurrenceOriginKey: null, trashedAtMs: null, deletedAt: null,
      };
    };

    let modalRef: ModalController | null = null;
    modalRef = track(openSharedCatalogsModal({
      catalogs: { physicalPersons, legalEntities, carnetCategories: rawCats.filter((v): v is string => typeof v === 'string'), icsRecipients: rawIcs.filter((v): v is string => typeof v === 'string') },
      doc: getDoc(), stack, i18n: i18nSvc,
      onClose: () => { untrack(modalRef); },
      onAddPhysicalPerson: async (facet, affiliatedIds) => {
        const title = `${facet.firstName ?? ''} ${facet.lastName ?? ''}`.trim() || i18nSvc.t('modal4.unnamed');
        const res = await commandBus.dispatch({ kind: 'record.create', targetCarnetId: null, record: makeBase('person_physical', title, { ...facet } as unknown as JsonObject) });
        if (pushBlockedIfFailed(res) || !res.ok || res.affectedIds.length === 0) return;
        for (const targetId of affiliatedIds) {
          const link: CanonicalLink = { id: generateUuidV7(nowFn()), scopeCarnetId: null, sourceId: res.affectedIds[0], targetId, relationType: 'affiliation', meta: { roles: [] }, schemaVersion: 1, hlcUpdated: '', deletedAt: null };
          await commandBus.dispatch({ kind: 'link.upsert', targetCarnetId: null, link });
        }
      },
      onAddLegalEntity: async (facet) => {
        const title = facet.legalName?.trim() || i18nSvc.t('modal4.default_entity');
        pushBlockedIfFailed(await commandBus.dispatch({ kind: 'record.create', targetCarnetId: null, record: makeBase('person_legal', title, { ...facet } as unknown as JsonObject) }));
      },
      onUpdateSharedLists: async (next) => {
        const mergedLists: JsonObject = {
          ...(isObj(listsSpace?.payload) ? listsSpace.payload : {}),
          carnetCategories: next.carnetCategories,
          icsRecipients: next.icsRecipients,
        };
        pushBlockedIfFailed(await commandBus.dispatch({
          kind: 'space.upsert',
          space: { id: SHARED_CATALOG_LISTS_ID, kind: 'shared_catalog', name: 'Shared Catalog Lists', templateId: null, payload: mergedLists, fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null },
        }));
      },
    }));
    return modalRef;
  }

  async function exportBackupZip(): Promise<{ readonly fileName: string; readonly byteLength: number }> {
    const doc = getDoc();
    const winUrl = (options.win as unknown as { readonly URL?: Partial<UrlObjectApiLike> } | undefined)?.URL;
    const rawUrl = options.urlApi ?? winUrl ?? (typeof globalThis.URL !== 'undefined' ? globalThis.URL : undefined);
    const urlApi = rawUrl && typeof rawUrl.createObjectURL === 'function' && typeof rawUrl.revokeObjectURL === 'function'
      ? (rawUrl as UrlObjectApiLike) : undefined;
    const handle = progressBus.start({ source: 'data_worker', presentation: 'panel', phaseMode: 'indeterminate', labelKey: 'progress.backup_export_start', cancellable: false });
    let objectUrl: string | null = null;
    try {
      const { zipBytes, fileName } = await dataPort.exportBackupZip({ includeHumanCsv: true, includeDictionaryCsv: true, appVersion });
      if (urlApi && doc.body) {
        const copy = new Uint8Array(zipBytes.byteLength);
        copy.set(zipBytes);
        const blob = typeof Blob === 'function' ? new Blob([copy.buffer], { type: 'application/zip' }) : ({ size: zipBytes.byteLength, type: 'application/zip' } as unknown as Blob);
        const url = urlApi.createObjectURL(blob);
        objectUrl = url;
        const anchor = doc.createElement('a') as HTMLAnchorElement;
        anchor.href = url; anchor.download = fileName;
        anchor.setAttribute('href', url); anchor.setAttribute('download', fileName);
        doc.body.appendChild(anchor);
        try { if (typeof anchor.click === 'function') anchor.click(); } finally { anchor.remove(); }
      }
      pushInfo('workspace.backup_exported_count', { fileName });
      return { fileName, byteLength: zipBytes.byteLength };
    } finally {
      if (objectUrl !== null && urlApi) urlApi.revokeObjectURL(objectUrl);
      progressBus.complete(handle.operationId);
    }
  }

  async function importBackupZip(zipBytes: Uint8Array, mode: 'smart_merge' | 'full_replace' = 'smart_merge', restoreDeletedItems = false) {
    const handle = progressBus.start({ source: 'data_worker', presentation: 'panel', phaseMode: 'indeterminate', labelKey: 'progress.backup_import_start', cancellable: false });
    try {
      const { restoredCounts } = await dataPort.importBackupZip({ zipBytes, mode, restoreDeletedItems });
      pushInfo('progress.backup_import_done');
      await options.onReloadView?.();
      return restoredCounts;
    } catch (err) {
      pushCriticalError('workspace.backup_import_error', 'backup-import');
      throw err;
    } finally {
      progressBus.complete(handle.operationId);
    }
  }

  function openBackupModal(): ModalController {
    const doc = getDoc();
    const content = doc.createElement('div') as HTMLDivElement;
    content.className = 'cami-modal-form cami-workspace-backup-modal';
    const desc = doc.createElement('p'); desc.textContent = i18nSvc.t('workspace.backup_export_desc'); content.appendChild(desc);
    const btns: ButtonController[] = []; const fields: FieldController[] = [];
    const expBtn = createButton({
      label: i18nSvc.t('modal2.diagnostic_export_zip'), variant: 'primary', doc,
      onClick: () => { void exportBackupZip().catch(() => { pushCriticalError('rescue.export_error', 'backup-export'); }); },
    });
    expBtn.element.setAttribute('data-action', 'backup-export-zip'); expBtn.mount(content); btns.push(expBtn);
    const modeField = createField({
      name: 'backup_import_mode', label: i18nSvc.t('workspace.backup_import_label'), control: 'select', value: 'smart_merge', doc,
      options: [{ value: 'smart_merge', label: i18nSvc.t('workspace.backup_import_mode_merge') }, { value: 'full_replace', label: i18nSvc.t('workspace.backup_import_mode_replace') }],
    });
    modeField.mount(content); fields.push(modeField);
    const fileInput = doc.createElement('input') as HTMLInputElement;
    fileInput.type = 'file'; fileInput.setAttribute('type', 'file');
    fileInput.setAttribute('accept', '.zip,application/zip'); fileInput.setAttribute('data-backup-file-input', 'true');
    content.appendChild(fileInput);

    const footer = doc.createElement('div') as HTMLDivElement; footer.className = 'cami-modal-actions';
    const closeBtn = createButton({ label: i18nSvc.t('action.close'), variant: 'neutral', doc, onClick: () => void modal.close('close_button') });
    closeBtn.mount(footer); btns.push(closeBtn);
    const impBtn = createButton({
      label: i18nSvc.t('workspace.backup_import_action'), variant: 'primary', doc,
      onClick: () => {
        void (async () => {
          const file = fileInput.files?.[0];
          if (!file || typeof file.arrayBuffer !== 'function') { pushInfo('workspace.backup_import_empty'); return; }
          try {
            await importBackupZip(new Uint8Array(await file.arrayBuffer()), modeField.getValue() === 'full_replace' ? 'full_replace' : 'smart_merge', false);
            await modal.close('programmatic');
          } catch {
            /* Notification critique persistante déjà émise par importBackupZip */
          }
        })();
      },
    });
    impBtn.element.setAttribute('data-action', 'backup-import-zip'); impBtn.mount(footer); btns.push(impBtn);
    const modal = createModal({
      id: 'cami-modal-backup-zip', title: i18nSvc.t('workspace.backup_modal_title'), content, footer, doc, stack,
      onClose: () => { untrack(modal); for (const f of fields) f.unmount(); for (const b of btns) b.unmount(); },
    });
    modal.open();
    return track(modal);
  }

  async function createQuickCarnetDirect(rawName?: string): Promise<CanonicalSpace | null> {
    if (disposed) return null;
    const ownerUserId = userContext.getActiveUser()?.userId ?? null;
    const space: CanonicalSpace = {
      id: generateUuidV7(nowFn()), kind: 'carnet', name: rawName?.trim() || i18nSvc.t('workspace.default_carnet_name'), templateId: null,
      payload: {
        categoryId: null, iconId: '1B', toneId: '1', timeMode: 'none', defaultViewId: 'liste',
        enabledModules: [], hideCompletedByDefault: false, hideArchivableByDefault: false, hideRecurrencesByDefault: false,
        customFields: [], savedViews: [], access: { visibility: 'private', ownerUserId, acl: {} },
        trashPolicy: { autoPurgeDays: null, warnMediaThresholdMb: 50, warnItemsThreshold: 200 },
        archivePolicy: { includeArchivesInSearchByDefault: false, autoSuggestAfterDays: null, coldMediaOffloadEnabled: false, requireSealForProbativeRecords: false },
        settings: {},
      },
      fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
    };
    if (pushBlockedIfFailed(await commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: space.id, space }))) return null;
    await uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: space.id });
    return space;
  }

  async function createQuickCarnet(opts: QuickCarnetOptions = {}): Promise<CanonicalSpace | null> {
    if (opts.direct === true || (typeof opts.name === 'string' && opts.name.trim().length > 0)) return createQuickCarnetDirect(opts.name);
    const doc = getDoc();
    return new Promise<CanonicalSpace | null>((resolve) => {
      let resolved = false;
      const done = (sp: CanonicalSpace | null): void => { if (!resolved) { resolved = true; resolve(sp); } };
      const content = doc.createElement('div') as HTMLDivElement; content.className = 'cami-modal-form';
      const footer = doc.createElement('div') as HTMLDivElement; footer.className = 'cami-modal-actions';
      const nameField = createField({ name: 'quick_carnet_name', label: i18nSvc.t('modal3.carnet_name'), value: i18nSvc.t('workspace.default_carnet_name'), required: true, doc, onChange: () => nameField.setError(null) });
      nameField.mount(content);
      const btns: ButtonController[] = [];
      const submit = async (): Promise<void> => {
        const val = String(nameField.getValue()).trim();
        if (!val) { nameField.setError(i18nSvc.t('field.required_error')); return; }
        const created = await createQuickCarnetDirect(val);
        await modal.close('programmatic'); done(created);
      };
      const cancelB = createButton({ label: i18nSvc.t('action.cancel'), variant: 'neutral', doc, onClick: () => void modal.close('close_button') });
      const saveB = createButton({ label: i18nSvc.t('action.save'), variant: 'primary', doc, onClick: () => void submit() });
      saveB.element.setAttribute('data-action', 'create-quick-carnet-save');
      cancelB.mount(footer); saveB.mount(footer); btns.push(cancelB, saveB);
      const modal = createModal({
        id: 'cami-modal-quick-carnet', title: i18nSvc.t('workspace.quick_carnet_title'), content, footer,
        isFormModal: true, isDirty: () => false, onSaveShortcut: () => void submit(), doc, stack,
        onClose: () => { untrack(modal); nameField.unmount(); for (const b of btns) b.unmount(); done(null); },
      });
      modal.open();
      track(modal);
    });
  }

  return {
    openGlobalModal, openDeviceModal, openCarnetModal, openSharedModal, openBackupModal,
    exportBackupZip, importBackupZip, createQuickCarnet, readDeviceSettings,
    dispose(): void { disposed = true; for (const m of Array.from(activeModals)) void m.close('programmatic'); activeModals.clear(); },
  };
}
