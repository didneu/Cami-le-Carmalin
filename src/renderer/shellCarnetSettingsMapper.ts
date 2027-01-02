/**
 * @file src/renderer/shellCarnetSettingsMapper.ts
 * @description Normalisation réglages (G.4 Zoom, Modale 3 Pass-Through/M1) et création Carnet générique.
 */

import type {
  CarnetAccessLevel, CarnetToneId, CarnetVisibility, HolidayPresetCountryCode, JsonObject, JsonValue,
  PriorityCode, ReminderAnchor, ReminderRelativeUnit, SystemStatusCode, UUIDv7,
} from '../contracts/core.ts';
import type { CarnetAccessRule, FieldDefinition } from '../contracts/extensibility.ts';
import type { MapProviderId } from '../contracts/shareAndEntities.ts';
import type { CanonicalRecord, CanonicalSpace, LocalDeviceSettings, SpaceKind } from '../contracts/store.ts';
import type { AnonymizedErrorLogEntry, I18nContract } from '../contracts/workers.ts';
import { buildBriqueInstanceKey, DEFAULT_HIDE_RECURRENCES_BY_DEFAULT, isMultiInstanceBrique, parseBriqueModuleKey, resolveHideRecurrencesByDefault } from '../compute/moduleKeyUtils.ts';
import { normalizePrimaryDateField } from '../compute/primaryDateMath.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { ComfortDevicePrefs } from '../kernel/deviceProfileManager.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { UserContext } from '../kernel/userContext.ts';
import { clampDataScalePct, clampUiScalePct, DEFAULT_ZOOM_PREFS, getActiveZoomPrefs } from '../theme/themeController.ts';
import type { GlobalAppPreferences } from '../ui-kit/modalsGlobalAndDevice.ts';
import type {
  CarnetBusinessDaysConfig, CarnetCapacityConfig, CarnetDefaultReminderConfig, CarnetSettingsData,
  CustomPriorityOption, CustomStatusOption,
} from '../ui-kit/modalsCarnetAndShared.ts';

const HOLIDAY_COUNTRIES: readonly HolidayPresetCountryCode[] = ['FR', 'BE', 'CH', 'LU', 'CA-QC'];
const normalizeHolidayPresetCountry = (raw: unknown): HolidayPresetCountryCode | null => {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  return (HOLIDAY_COUNTRIES as readonly string[]).includes(code) ? (code as HolidayPresetCountryCode) : null;
};

export const DEVICE_SETTINGS_KV_KEY = 'device_settings';
export const SHARED_CATALOG_LISTS_ID = 'shared_catalog_lists';

export const DEFAULT_GLOBAL_PREFS: GlobalAppPreferences = {
  showUnsecuredBadge: true, rootFolderName: 'Cami-le-Carmalin', syncTransport: 'none',
  syncHeartbeatSeconds: 30, maxLocalBackups: 10, vaultAutoLockMinutes: 15,
};

export interface QuickCarnetBuildParams {
  readonly rawName?: string;
  readonly templateId?: string | null;
  readonly ownerUserId: UUIDv7 | null;
  readonly i18n: I18nContract;
  readonly nowFn: () => number;
}

export const isPlainObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
export const readStr = (v: unknown, fb: string): string => (typeof v === 'string' && v.trim().length > 0 ? v : fb);
export const readNum = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
export const readBool = (v: unknown, fb: boolean): boolean => (typeof v === 'boolean' ? v : fb);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fb: T): T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fb;

export function createSpaceShell(id: UUIDv7, kind: SpaceKind, name: string, payload: JsonObject, templateId: string | null = null): CanonicalSpace {
  return { id, kind, name, templateId, payload, fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null };
}

export function createSharedPersonRecord(kind: 'person_physical' | 'person_legal', title: string, facet: JsonObject, actorId: UUIDv7 | null, ts: number): CanonicalRecord {
  return {
    id: generateUuidV7(ts), ownerCarnetId: null, parentId: null, kind, rankKey: 'n', title, timeMode: 'none',
    startLocal: null, endLocal: null, startTz: null, endTz: null, startUtcMs: null, endUtcMs: null, dueLocal: null, dueUtcMs: null,
    reminders: [], statusCode: 'active', priorityCode: 'normale', facets: { annuaire: facet }, fieldHlc: {},
    vaultScope: null, encryptedPayload: null, schemaVersion: 1, createdBy: actorId, updatedBy: actorId,
    createdAtMs: ts, updatedAtMs: ts, hlcUpdated: '', archivedAtMs: null, archivePackId: null, sealedHash: null,
    recurrenceOriginKey: null, trashedAtMs: null, deletedAt: null,
  };
}

export function createDefaultDeviceSettings(activeUserId: UUIDv7 | null = null): LocalDeviceSettings {
  return {
    deviceId: generateUuidV7(), activeUserId, density: 'normal', zoomPrefs: { ...DEFAULT_ZOOM_PREFS },
    buttonLabelMode: 'icon_text', showUnsecuredBadge: true,
    calendarMonthPrefs: { heightMode: 'adaptive_week', maxItemsPerCell: 4 },
    devMode: false, devTierSim: null, trashSnoozeUntilMs: null, sensorConsents: {},
    mapProvider: 'openstreetmap',
    interactiveEntitiesHeuristicEnabled: true,
  };
}

export function extractCarnetAccessRule(space: CanonicalSpace): CarnetAccessRule {
  const src = isPlainObj(space.payload?.access) ? space.payload.access : (space.payload ?? {});
  const acl: Record<UUIDv7, CarnetAccessLevel> = {};
  if (isPlainObj(src.acl)) {
    for (const [uid, level] of Object.entries(src.acl)) {
      if (level === 'none' || level === 'read' || level === 'write') acl[uid] = level;
    }
  }
  return {
    visibility: oneOf(src.visibility, ['private', 'shared', 'public'] as const, 'private') as CarnetVisibility,
    ownerUserId: typeof src.ownerUserId === 'string' && src.ownerUserId.length > 0 ? src.ownerUserId : null,
    acl,
  };
}

export function isCarnetSpaceReadOnly(space: CanonicalSpace, userContext: UserContext, gate: EntitlementGate): boolean {
  if (space.kind === 'meta_carnet') return true;
  const byEntitlement = space.templateId?.trim() ? gate.isCarnetReadOnlyByEntitlement(space.templateId) : false;
  return !userContext.canWriteCarnet(extractCarnetAccessRule(space)) || byEntitlement;
}

export function normalizeGlobalPrefs(raw: unknown): GlobalAppPreferences {
  if (!isPlainObj(raw)) return { ...DEFAULT_GLOBAL_PREFS };
  const rawTheme = raw.theme === 'dark' || raw.theme === 'light' || raw.theme === 'forest' || raw.theme === 'leger'
    ? raw.theme
    : undefined;
  return {
    showUnsecuredBadge: readBool(raw.showUnsecuredBadge, true),
    ...(rawTheme ? { theme: rawTheme } : {}),
    rootFolderName: readStr(raw.rootFolderName, DEFAULT_GLOBAL_PREFS.rootFolderName),
    syncTransport: oneOf(raw.syncTransport, ['none', 'local_folder', 'google_drive', 'android_saf', 'onedrive', 'php_server'] as const, 'none'),
    syncHeartbeatSeconds: readNum(raw.syncHeartbeatSeconds, DEFAULT_GLOBAL_PREFS.syncHeartbeatSeconds ?? 30),
    maxLocalBackups: readNum(raw.maxLocalBackups, DEFAULT_GLOBAL_PREFS.maxLocalBackups ?? 10),
    vaultAutoLockMinutes: readNum(raw.vaultAutoLockMinutes, DEFAULT_GLOBAL_PREFS.vaultAutoLockMinutes ?? 15),
  };
}

export function normalizeDeviceSettings(raw: unknown, activeUserId: UUIDv7 | null): LocalDeviceSettings {
  const base = createDefaultDeviceSettings(activeUserId);
  if (!isPlainObj(raw)) return base;
  const rawZoom = isPlainObj(raw.zoomPrefs) ? raw.zoomPrefs : {};
  const rawCal = isPlainObj(raw.calendarMonthPrefs) ? raw.calendarMonthPrefs : {};
  const sensors: Record<string, boolean> = {};
  if (isPlainObj(raw.sensorConsents)) {
    for (const [k, v] of Object.entries(raw.sensorConsents)) if (typeof v === 'boolean') sensors[k] = v;
  }
  const sim = oneOf(raw.devTierSim, ['gratuit', 'plus', 'complet', 'expert'] as const, '' as never) || null;
  const rawTheme = raw.theme === 'dark' || raw.theme === 'light' || raw.theme === 'forest' || raw.theme === 'leger'
    ? raw.theme
    : undefined;
  return {
    deviceId: readStr(raw.deviceId, base.deviceId),
    activeUserId: typeof raw.activeUserId === 'string' ? raw.activeUserId : activeUserId,
    ...(rawTheme ? { theme: rawTheme } : {}),
    density: oneOf(raw.density, ['compact', 'normal', 'comfort'] as const, base.density),
    zoomPrefs: {
      dataScalePct: readNum(rawZoom.dataScalePct, DEFAULT_ZOOM_PREFS.dataScalePct),
      uiScalePct: readNum(rawZoom.uiScalePct, DEFAULT_ZOOM_PREFS.uiScalePct),
      pinchEnabled: readBool(rawZoom.pinchEnabled, DEFAULT_ZOOM_PREFS.pinchEnabled),
    },
    buttonLabelMode: oneOf(raw.buttonLabelMode, ['icon_text', 'icon_only', 'text_only'] as const, base.buttonLabelMode),
    showUnsecuredBadge: readBool(raw.showUnsecuredBadge, true),
    calendarMonthPrefs: {
      heightMode: oneOf(rawCal.heightMode, ['adaptive_week', 'weighted_month', 'fixed'] as const, base.calendarMonthPrefs.heightMode),
      maxItemsPerCell: readNum(rawCal.maxItemsPerCell, 4),
    },
    devMode: readBool(raw.devMode, false), devTierSim: sim,
    trashSnoozeUntilMs: typeof raw.trashSnoozeUntilMs === 'number' ? raw.trashSnoozeUntilMs : null, sensorConsents: sensors,
    mapProvider: oneOf(raw.mapProvider, ['openstreetmap', 'google', 'apple'] as const, 'openstreetmap') as MapProviderId,
    interactiveEntitiesHeuristicEnabled: readBool(raw.interactiveEntitiesHeuristicEnabled, true),
  };
}

export function extractComfortDevicePrefs(next: LocalDeviceSettings): ComfortDevicePrefs {
  return {
    density: next.density,
    zoomPrefs: { ...next.zoomPrefs },
    buttonLabelMode: next.buttonLabelMode,
    showUnsecuredBadge: next.showUnsecuredBadge,
    calendarMonthPrefs: { ...next.calendarMonthPrefs },
    mapProvider: next.mapProvider,
    interactiveEntitiesHeuristicEnabled: next.interactiveEntitiesHeuristicEnabled,
  };
}

export function mergeRecentDiagnosticErrors(
  a: readonly AnonymizedErrorLogEntry[],
  b: readonly AnonymizedErrorLogEntry[]
): AnonymizedErrorLogEntry[] {
  const mergedMap = new Map<string, AnonymizedErrorLogEntry>();
  for (const err of [...a, ...b]) {
    mergedMap.set(`${err.atMs}|${err.source}|${err.code}`, err);
  }
  return Array.from(mergedMap.values()).slice(-20);
}

/** Réconcilie les réglages persistés avec l'état visuel actif (`G.4` Zoom Rollback). */
export function reconcileDeviceZoomPrefs(settings: LocalDeviceSettings, doc?: Document): LocalDeviceSettings {
  const active = getActiveZoomPrefs();
  const readCss = (prop: string): number | null => {
    const parsed = Number.parseFloat(doc?.documentElement?.style?.getPropertyValue(prop)?.trim() ?? '');
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) : null;
  };
  const pick = (cssVal: number | null, activeVal: number, persistedVal: number, defVal: number): number => {
    if (cssVal !== null && cssVal !== persistedVal) return cssVal;
    if (activeVal !== persistedVal && (cssVal !== null || activeVal !== defVal)) return activeVal;
    return persistedVal;
  };
  return {
    ...settings,
    zoomPrefs: {
      dataScalePct: clampDataScalePct(pick(readCss('--cami-scale-data'), active.dataScalePct, settings.zoomPrefs.dataScalePct, DEFAULT_ZOOM_PREFS.dataScalePct)),
      uiScalePct: clampUiScalePct(pick(readCss('--cami-scale-ui'), active.uiScalePct, settings.zoomPrefs.uiScalePct, DEFAULT_ZOOM_PREFS.uiScalePct)),
      pinchEnabled: active.pinchEnabled,
    },
  };
}

const parseIsoDateList = (v: unknown): string[] => (Array.isArray(v)
  ? Array.from(new Set(v.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.trim())).map((d) => d.trim()))).sort()
  : []);

function readBusinessDaysConfig(p: Record<string, unknown>): CarnetBusinessDaysConfig | undefined {
  const raw = isPlainObj(p.businessDaysConfig) ? p.businessDaysConfig : null;
  if (!raw) return undefined;
  const nonWorkingDays = Array.isArray(raw.nonWorkingDays)
    ? Array.from(new Set(raw.nonWorkingDays.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7))).sort((a, b) => a - b)
    : [6, 7];
  const preset: HolidayPresetCountryCode | null | undefined =
    raw.holidayPresetCountry !== undefined ? normalizeHolidayPresetCountry(raw.holidayPresetCountry) : undefined;
  return {
    ...(typeof raw.enabled === 'boolean' ? { enabled: raw.enabled } : {}),
    nonWorkingDays,
    holidays: parseIsoDateList(raw.holidays),
    ...(Array.isArray(raw.leaveDates) ? { leaveDates: parseIsoDateList(raw.leaveDates) } : {}),
    ...(preset !== undefined ? { holidayPresetCountry: preset } : {}),
  };
}

function readCapacityConfig(p: Record<string, unknown>): CarnetCapacityConfig | undefined {
  const configs = isPlainObj(p.briqueConfigs) ? p.briqueConfigs : null;
  const raw = configs && isPlainObj(configs['planification-capacite']) ? configs['planification-capacite'] : null;
  if (!raw) return undefined;
  return {
    workingDays: Array.isArray(raw.workingDays) ? raw.workingDays.filter((d): d is number => typeof d === 'number' && Number.isInteger(d)) : [1, 2, 3, 4, 5],
    nonWorkingDates: Array.isArray(raw.nonWorkingDates) ? raw.nonWorkingDates.filter((d): d is string => typeof d === 'string') : [],
    maxItemsPerDay: typeof raw.maxItemsPerDay === 'number' ? raw.maxItemsPerDay : null,
    maxMinutesPerDay: typeof raw.maxMinutesPerDay === 'number' ? raw.maxMinutesPerDay : null,
    autoReportOverdueToToday: readBool(raw.autoReportOverdueToToday, false),
    auto_report_respecter_capacite_jour: readBool(raw.auto_report_respecter_capacite_jour, true),
  };
}

export function spaceToCarnetSettings(space: CanonicalSpace, readOnly: boolean): CarnetSettingsData {
  const p = isPlainObj(space.payload) ? space.payload : {};
  const facets = isPlainObj(p.facets) ? p.facets : null;
  const rawMods = Array.isArray(p.enabledModules) ? p.enabledModules.filter((m): m is string => typeof m === 'string') : [];
  const rawView = readStr(p.defaultViewId, 'list');
  const rawRem = isPlainObj(p.defaultReminder) ? p.defaultReminder : null;
  const capacityConfig = readCapacityConfig(p);
  const businessDaysConfig = readBusinessDaysConfig(p);
  const rawSt: unknown[] = Array.isArray(p.customStatuses)
    ? p.customStatuses
    : Array.isArray(facets?.statuts) ? facets.statuts : [];
  const customStatuses: CustomStatusOption[] = rawSt.filter(isPlainObj).flatMap((it) =>
    readStr(it.id, '') && readStr(it.label, '')
      ? [{ id: readStr(it.id, ''), label: readStr(it.label, ''), toneId: readStr(it.toneId, '1') as CarnetToneId, statusCode: 'active' as const }] : []
  );
  const rawPr: unknown[] = Array.isArray(p.customPriorities)
    ? p.customPriorities
    : Array.isArray(facets?.priorites) ? facets.priorites : Array.isArray(p.priorites) ? p.priorites : [];
  const customPriorities: CustomPriorityOption[] = rawPr.filter(isPlainObj).flatMap((it) =>
    readStr(it.id, '') && readStr(it.label, '')
      ? [{ id: readStr(it.id, ''), label: readStr(it.label, ''), baseCode: readStr(it.baseCode, 'normale') as PriorityCode, toneId: readStr(it.toneId, '1') as CarnetToneId }] : []
  );
  const defaultReminder: CarnetDefaultReminderConfig | undefined = rawRem
    ? {
      enabled: readBool(rawRem.enabled, false), value: readNum(rawRem.value, 15),
      unit: readStr(rawRem.unit, 'minute') as ReminderRelativeUnit, anchor: readStr(rawRem.anchor, 'due') as ReminderAnchor,
    }
    : undefined;
  return {
    id: space.id, name: space.name, categoryId: typeof p.categoryId === 'string' && p.categoryId ? p.categoryId : null,
    iconId: readStr(p.iconId, '1B'), toneId: readStr(p.toneId, '1') as CarnetToneId, defaultViewId: rawView === 'liste' ? 'list' : rawView,
    primaryDateField: normalizePrimaryDateField(p.primaryDateField),
    hideCompletedByDefault: readBool(p.hideCompletedByDefault, true), hideArchivableByDefault: readBool(p.hideArchivableByDefault, true),
    hideRecurrencesByDefault: resolveHideRecurrencesByDefault(p.hideRecurrencesByDefault),
    defaultPriority: p.defaultPriority === null ? null : (readStr(p.defaultPriority, 'normale') as PriorityCode),
    defaultStatus: readStr(p.defaultStatus, 'active') as SystemStatusCode, defaultDurationMinutes: readNum(p.defaultDurationMinutes, 30),
    maxMediaPerElement: readNum(p.maxMediaPerElement, 10), maxMediaFileSizeMb: readNum(p.maxMediaFileSizeMb, 10),
    dayStartHour: readStr(p.dayStartHour, '08:00'), dayEndHour: readStr(p.dayEndHour, '20:00'), slotStepMinutes: readNum(p.slotStepMinutes, 30),
    printPaperFormat: p.printPaperFormat === 'Letter' ? 'Letter' : 'A4', printOrientation: p.printOrientation === 'landscape' ? 'landscape' : 'portrait',
    printMarginsMm: readNum(p.printMarginsMm, 12), defaultSpreadsheetFormat: p.defaultSpreadsheetFormat === 'csv' ? 'csv' : 'xlsx',
    currencySymbol: readStr(p.currencySymbol, '€'), currencyPosition: p.currencyPosition === 'before' ? 'before' : 'after',
    enabledModuleIds: Array.from(new Set(rawMods.filter((k) => k.trim().length > 0))),
    customStatuses, customPriorities, ...(capacityConfig ? { capacityConfig } : {}),
    ...(businessDaysConfig ? { businessDaysConfig } : {}), ...(defaultReminder ? { defaultReminder } : {}),
    customFields: Array.isArray(p.customFields) ? (p.customFields as unknown as FieldDefinition[]) : [], readOnly,
  };
}

export function buildUpdatedCarnetPayload(existingSpace: CanonicalSpace, next: CarnetSettingsData, nowFn: () => number = Date.now): JsonObject {
  const basePayload = isPlainObj(existingSpace.payload) ? existingSpace.payload : {};
  const existingMods = Array.isArray(basePayload.enabledModules) ? basePayload.enabledModules.filter((m): m is string => typeof m === 'string') : [];
  const mergedMods = next.enabledModuleIds.flatMap((id) => {
    if (id.includes(':') || !isMultiInstanceBrique(id)) return [id];
    const kept = existingMods.filter((k) => (parseBriqueModuleKey(k).briqueId || k) === id && k.includes(':'));
    return kept.length > 0 ? kept : [buildBriqueInstanceKey(id, generateUuidV7(nowFn()))];
  });
  const prevConfigs = isPlainObj(basePayload.briqueConfigs) ? basePayload.briqueConfigs : {};
  const hasExplicitPriorites = mergedMods.some((k) => (parseBriqueModuleKey(k).briqueId || k) === 'priorites');
  const nextBiz = next.businessDaysConfig !== undefined
    ? {
      ...(isPlainObj(basePayload.businessDaysConfig) ? (basePayload.businessDaysConfig as JsonObject) : {}),
      ...(typeof next.businessDaysConfig.enabled === 'boolean' ? { enabled: next.businessDaysConfig.enabled } : {}),
      nonWorkingDays: Array.from(new Set(next.businessDaysConfig.nonWorkingDays)).sort((a, b) => a - b),
      holidays: Array.from(new Set(next.businessDaysConfig.holidays.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort(),
      ...(next.businessDaysConfig.leaveDates !== undefined
        ? { leaveDates: Array.from(new Set(next.businessDaysConfig.leaveDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort() }
        : {}),
      ...(next.businessDaysConfig.holidayPresetCountry !== undefined
        ? { holidayPresetCountry: normalizeHolidayPresetCountry(next.businessDaysConfig.holidayPresetCountry) }
        : {}),
    } as JsonObject
    : undefined;
  return {
    ...(basePayload as JsonObject),
    categoryId: next.categoryId, iconId: next.iconId, toneId: next.toneId, defaultViewId: next.defaultViewId === 'liste' ? 'list' : next.defaultViewId,
    primaryDateField: normalizePrimaryDateField(next.primaryDateField),
    hideCompletedByDefault: next.hideCompletedByDefault, hideArchivableByDefault: next.hideArchivableByDefault, hideRecurrencesByDefault: next.hideRecurrencesByDefault,
    ...(hasExplicitPriorites || basePayload.defaultPriority !== undefined ? { defaultPriority: next.defaultPriority } : {}),
    defaultStatus: next.defaultStatus, defaultDurationMinutes: next.defaultDurationMinutes,
    maxMediaPerElement: next.maxMediaPerElement, maxMediaFileSizeMb: next.maxMediaFileSizeMb, dayStartHour: next.dayStartHour, dayEndHour: next.dayEndHour,
    slotStepMinutes: next.slotStepMinutes, printPaperFormat: next.printPaperFormat, printOrientation: next.printOrientation, printMarginsMm: next.printMarginsMm,
    defaultSpreadsheetFormat: next.defaultSpreadsheetFormat, currencySymbol: next.currencySymbol, currencyPosition: next.currencyPosition,
    enabledModules: Array.from(new Set(mergedMods)),
    customStatuses: (next.customStatuses ?? []) as unknown as JsonValue[],
    customPriorities: (next.customPriorities ?? []) as unknown as JsonValue[],
    briqueConfigs: { ...(prevConfigs as JsonObject), ...(next.capacityConfig ? { 'planification-capacite': next.capacityConfig as unknown as JsonObject } : {}) },
    ...(nextBiz !== undefined ? { businessDaysConfig: nextBiz } : {}),
    ...(next.defaultReminder !== undefined ? { defaultReminder: next.defaultReminder as unknown as JsonObject } : {}),
    ...(next.customFields !== undefined ? { customFields: next.customFields as unknown as JsonValue[] } : {}),
  };
}

export async function buildQuickCarnetSpace(params: QuickCarnetBuildParams): Promise<CanonicalSpace> {
  const { createCarnetFromBlueprint, listRegisteredTemplates, loadTemplateBlueprint } = await import('./templateRegistry.ts');
  const access: CarnetAccessRule = { visibility: 'private', ownerUserId: params.ownerUserId, acl: {} };
  const targetTemplateId = params.templateId === null
    ? null
    : (params.templateId?.trim() || listRegisteredTemplates()[0]?.templateId || null);
  const blueprint = targetTemplateId ? await loadTemplateBlueprint(targetTemplateId) : null;
  if (blueprint) {
    const created = createCarnetFromBlueprint(blueprint, {
      name: params.rawName?.trim() || undefined, generateUuid: () => generateUuidV7(params.nowFn()), access,
    });
    return createSpaceShell(created.spaceId, 'carnet', created.name, created.payload, created.templateId);
  }
  return createSpaceShell(generateUuidV7(params.nowFn()), 'carnet', params.rawName?.trim() || params.i18n.t('workspace.default_carnet_name'), {
    categoryId: null, iconId: '1B', toneId: '1', timeMode: 'none', defaultViewId: 'list',
    primaryDateField: 'start',
    enabledModules: [], hideCompletedByDefault: true, hideArchivableByDefault: true,
    hideRecurrencesByDefault: DEFAULT_HIDE_RECURRENCES_BY_DEFAULT,
    customFields: [], savedViews: [], access: access as unknown as JsonObject,
    trashPolicy: { autoPurgeDays: null, warnMediaThresholdMb: 50, warnItemsThreshold: 200 },
    archivePolicy: { includeArchivesInSearchByDefault: false, autoSuggestAfterDays: null, coldMediaOffloadEnabled: false, requireSealForProbativeRecords: false },
    settings: {},
  });
}
