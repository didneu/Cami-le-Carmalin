/**
 * @file src/renderer/shellCarnetSettingsMapper.ts
 * @description Mapping bidirectionnel des réglages Carnet de la Modale 3 (`customStatuses`,
 *   `customPriorities`, Brique A, `defaultReminder`, `customFields` avec Unknown-Field
 *   Pass-Through) et extraction des règles d'accès / Lecture seule.
 */

import type {
  CarnetAccessLevel,
  CarnetToneId,
  CarnetVisibility,
  JsonObject,
  JsonValue,
  PriorityCode,
  ReminderAnchor,
  ReminderRelativeUnit,
  SystemStatusCode,
  UUIDv7,
} from '../contracts/core.ts';
import type { CarnetAccessRule, FieldDefinition } from '../contracts/extensibility.ts';
import type { CanonicalSpace } from '../contracts/store.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { UserContext } from '../kernel/userContext.ts';
import type {
  CarnetCapacityConfig,
  CarnetDefaultReminderConfig,
  CarnetSettingsData,
  CustomPriorityOption,
  CustomStatusOption,
} from '../ui-kit/modalCarnetTypes.ts';
import {
  createDefaultDeviceSettings,
  DEFAULT_GLOBAL_PREFS,
  DEVICE_SETTINGS_KV_KEY,
  isPlainObject,
  normalizeDeviceSettings,
  normalizeGlobalPrefs,
  readBooleanFlag,
  readFiniteNumber,
  readNonEmptyString,
  reconcileZoomPrefsWithActive,
  SHARED_CATALOG_LISTS_ID,
} from './shellDevicePrefsMapper.ts';

export {
  createDefaultDeviceSettings,
  DEFAULT_GLOBAL_PREFS,
  DEVICE_SETTINGS_KV_KEY,
  isPlainObject,
  normalizeDeviceSettings,
  normalizeGlobalPrefs,
  reconcileZoomPrefsWithActive,
  SHARED_CATALOG_LISTS_ID,
};

export const CAPACITY_BRIQUE_ID = 'planification-capacite';

const VALID_PRIORITIES = new Set<string>([
  'faible',
  'normale',
  'important',
  'urgent',
  'super',
  'critique',
]);

const VALID_REMINDER_UNITS = new Set<string>(['minute', 'hour', 'day', 'week', 'month']);

/** Extrait la règle d'accès d'un espace Carnet avec repli défensif `private`. */
export function extractCarnetAccessRule(space: CanonicalSpace): CarnetAccessRule {
  const src = isPlainObject(space.payload?.access)
    ? space.payload.access
    : (space.payload ?? {});
  const acl: Record<UUIDv7, CarnetAccessLevel> = {};
  if (isPlainObject(src.acl)) {
    for (const [uid, level] of Object.entries(src.acl)) {
      if (level === 'none' || level === 'read' || level === 'write') {
        acl[uid] = level;
      }
    }
  }
  const vis = src.visibility;
  const visibility: CarnetVisibility =
    vis === 'private' || vis === 'shared' || vis === 'public' ? vis : 'private';
  const ownerUserId =
    typeof src.ownerUserId === 'string' && src.ownerUserId.length > 0
      ? src.ownerUserId
      : null;
  return { visibility, ownerUserId, acl };
}

/** Calcule le verrouillage Lecture seule combinant `UserContext` + `EntitlementGate`. */
export function isCarnetSpaceReadOnly(
  space: CanonicalSpace,
  userContext: UserContext,
  gate: EntitlementGate
): boolean {
  if (space.kind === 'meta_carnet') return true;
  const access = extractCarnetAccessRule(space);
  const byEntitlement = space.templateId?.trim()
    ? gate.isCarnetReadOnlyByEntitlement(space.templateId)
    : false;
  return !userContext.canWriteCarnet(access) || byEntitlement;
}

function normalizeCustomStatuses(raw: unknown): readonly CustomStatusOption[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: CustomStatusOption[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = readNonEmptyString(item.id, '');
    const label = readNonEmptyString(item.label, '');
    if (!id || !label) continue;
    const toneId = readNonEmptyString(item.toneId, '1') as CarnetToneId;
    out.push({ id, label, toneId, statusCode: 'active' });
  }
  return out;
}

function normalizeCustomPriorities(raw: unknown): readonly CustomPriorityOption[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: CustomPriorityOption[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const id = readNonEmptyString(item.id, '');
    const label = readNonEmptyString(item.label, '');
    if (!id || !label) continue;
    const rawBase = typeof item.baseCode === 'string' ? item.baseCode : 'normale';
    const baseCode = (VALID_PRIORITIES.has(rawBase) ? rawBase : 'normale') as PriorityCode;
    const toneId = readNonEmptyString(item.toneId, '1') as CarnetToneId;
    out.push({ id, label, baseCode, toneId });
  }
  return out;
}

function normalizeCapacityConfig(raw: unknown): CarnetCapacityConfig | undefined {
  if (!isPlainObject(raw)) return undefined;
  const workingDays = Array.isArray(raw.workingDays)
    ? raw.workingDays.filter(
        (d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7
      )
    : [1, 2, 3, 4, 5];
  const nonWorkingDates = Array.isArray(raw.nonWorkingDates)
    ? raw.nonWorkingDates.filter((d): d is string => typeof d === 'string' && d.length > 0)
    : [];
  const maxItemsPerDay =
    raw.maxItemsPerDay === null
      ? null
      : typeof raw.maxItemsPerDay === 'number' && Number.isFinite(raw.maxItemsPerDay)
        ? Math.max(1, Math.trunc(raw.maxItemsPerDay))
        : 5;
  const maxMinutesPerDay =
    raw.maxMinutesPerDay === null || raw.maxMinutesPerDay === undefined
      ? null
      : typeof raw.maxMinutesPerDay === 'number' && Number.isFinite(raw.maxMinutesPerDay)
        ? Math.max(15, Math.trunc(raw.maxMinutesPerDay))
        : null;
  return {
    workingDays,
    nonWorkingDates,
    maxItemsPerDay,
    maxMinutesPerDay,
    autoReportOverdueToToday: readBooleanFlag(raw.autoReportOverdueToToday, false),
    auto_report_respecter_capacite_jour: readBooleanFlag(
      raw.auto_report_respecter_capacite_jour,
      true
    ),
  };
}

function normalizeDefaultReminder(raw: unknown): CarnetDefaultReminderConfig | undefined {
  if (!isPlainObject(raw)) return undefined;
  const rawUnit = typeof raw.unit === 'string' ? raw.unit : 'minute';
  const unit = (VALID_REMINDER_UNITS.has(rawUnit) ? rawUnit : 'minute') as ReminderRelativeUnit;
  const anchor: ReminderAnchor = raw.anchor === 'start' ? 'start' : 'due';
  return {
    enabled: readBooleanFlag(raw.enabled, false),
    value: Math.max(0, Math.trunc(readFiniteNumber(raw.value, 15))),
    unit,
    anchor,
  };
}

function normalizeCustomFields(raw: unknown): readonly FieldDefinition[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter(
    (item): item is FieldDefinition => isPlainObject(item) && typeof item.id === 'string'
  );
}

/** Convertit un espace `CanonicalSpace` en modèle éditable pour la Modale 3. */
export function spaceToCarnetSettings(
  space: CanonicalSpace,
  readOnly: boolean
): CarnetSettingsData {
  const p = isPlainObject(space.payload) ? space.payload : {};
  const enabledModuleIds = Array.isArray(p.enabledModules)
    ? p.enabledModules.filter((m): m is string => typeof m === 'string')
    : [];
  const rawDefaultPriority = p.defaultPriority;
  const defaultPriority: PriorityCode | null =
    rawDefaultPriority === null
      ? null
      : typeof rawDefaultPriority === 'string' && VALID_PRIORITIES.has(rawDefaultPriority)
        ? (rawDefaultPriority as PriorityCode)
        : 'normale';
  const briqueConfigs = isPlainObject(p.briqueConfigs) ? p.briqueConfigs : {};
  const customStatuses = normalizeCustomStatuses(p.customStatuses);
  const customPriorities = normalizeCustomPriorities(p.customPriorities);
  const capacityConfig = normalizeCapacityConfig(briqueConfigs[CAPACITY_BRIQUE_ID]);
  const defaultReminder = normalizeDefaultReminder(p.defaultReminder);
  const customFields = normalizeCustomFields(p.customFields);

  return {
    id: space.id,
    name: space.name,
    categoryId: typeof p.categoryId === 'string' && p.categoryId ? p.categoryId : null,
    iconId: readNonEmptyString(p.iconId, '1B'),
    toneId: readNonEmptyString(p.toneId, '1') as CarnetToneId,
    defaultViewId: readNonEmptyString(p.defaultViewId, 'list'),
    hideCompletedByDefault: readBooleanFlag(p.hideCompletedByDefault, true),
    hideArchivableByDefault: readBooleanFlag(p.hideArchivableByDefault, true),
    hideRecurrencesByDefault: readBooleanFlag(p.hideRecurrencesByDefault, false),
    defaultPriority,
    defaultStatus: readNonEmptyString(p.defaultStatus, 'active') as SystemStatusCode,
    defaultDurationMinutes: readFiniteNumber(p.defaultDurationMinutes, 30),
    maxMediaPerElement: readFiniteNumber(p.maxMediaPerElement, 10),
    maxMediaFileSizeMb: readFiniteNumber(p.maxMediaFileSizeMb, 10),
    dayStartHour: readNonEmptyString(p.dayStartHour, '08:00'),
    dayEndHour: readNonEmptyString(p.dayEndHour, '20:00'),
    slotStepMinutes: readFiniteNumber(p.slotStepMinutes, 30),
    printPaperFormat: p.printPaperFormat === 'Letter' ? 'Letter' : 'A4',
    printOrientation: p.printOrientation === 'landscape' ? 'landscape' : 'portrait',
    printMarginsMm: readFiniteNumber(p.printMarginsMm, 12),
    defaultSpreadsheetFormat: p.defaultSpreadsheetFormat === 'csv' ? 'csv' : 'xlsx',
    currencySymbol: readNonEmptyString(p.currencySymbol, '€'),
    currencyPosition: p.currencyPosition === 'before' ? 'before' : 'after',
    enabledModuleIds,
    ...(customStatuses !== undefined ? { customStatuses } : {}),
    ...(customPriorities !== undefined ? { customPriorities } : {}),
    ...(capacityConfig !== undefined ? { capacityConfig } : {}),
    ...(defaultReminder !== undefined ? { defaultReminder } : {}),
    ...(customFields !== undefined ? { customFields } : {}),
    readOnly,
  };
}

/** Construit le `payload` Modale 3 en préservant les clés inconnues (Pass-Through). */
export function buildCarnetPayloadFromSettings(
  existingPayload: JsonValue | undefined,
  next: CarnetSettingsData
): JsonObject {
  const baseObj = isPlainObject(existingPayload) ? existingPayload : {};
  const nextPayload: JsonObject = {
    ...(baseObj as JsonObject),
    categoryId: next.categoryId,
    iconId: next.iconId,
    toneId: next.toneId,
    defaultViewId: next.defaultViewId,
    hideCompletedByDefault: next.hideCompletedByDefault,
    hideArchivableByDefault: next.hideArchivableByDefault,
    hideRecurrencesByDefault: next.hideRecurrencesByDefault,
    defaultPriority: next.defaultPriority,
    defaultStatus: next.defaultStatus,
    defaultDurationMinutes: next.defaultDurationMinutes,
    maxMediaPerElement: next.maxMediaPerElement,
    maxMediaFileSizeMb: next.maxMediaFileSizeMb,
    dayStartHour: next.dayStartHour,
    dayEndHour: next.dayEndHour,
    slotStepMinutes: next.slotStepMinutes,
    printPaperFormat: next.printPaperFormat,
    printOrientation: next.printOrientation,
    printMarginsMm: next.printMarginsMm,
    defaultSpreadsheetFormat: next.defaultSpreadsheetFormat,
    currencySymbol: next.currencySymbol,
    currencyPosition: next.currencyPosition,
    enabledModules: [...next.enabledModuleIds],
  };

  if (next.customStatuses !== undefined) {
    nextPayload.customStatuses = next.customStatuses.map((s) => ({
      ...s,
    })) as unknown as JsonValue;
  }
  if (next.customPriorities !== undefined) {
    nextPayload.customPriorities = next.customPriorities.map((pr) => ({
      ...pr,
    })) as unknown as JsonValue;
  }
  if (next.defaultReminder !== undefined) {
    nextPayload.defaultReminder = {
      ...next.defaultReminder,
    } as unknown as JsonValue;
  }
  if (next.customFields !== undefined) {
    nextPayload.customFields = next.customFields.map((f) => ({
      ...f,
    })) as unknown as JsonValue;
  }
  if (next.capacityConfig !== undefined) {
    const existingBriqueConfigs = isPlainObject(baseObj.briqueConfigs)
      ? baseObj.briqueConfigs
      : {};
    const existingCap = isPlainObject(existingBriqueConfigs[CAPACITY_BRIQUE_ID])
      ? existingBriqueConfigs[CAPACITY_BRIQUE_ID]
      : {};
    nextPayload.briqueConfigs = {
      ...(existingBriqueConfigs as JsonObject),
      [CAPACITY_BRIQUE_ID]: {
        ...(existingCap as JsonObject),
        workingDays: [...next.capacityConfig.workingDays],
        nonWorkingDates: next.capacityConfig.nonWorkingDates
          ? [...next.capacityConfig.nonWorkingDates]
          : [],
        maxItemsPerDay: next.capacityConfig.maxItemsPerDay,
        maxMinutesPerDay: next.capacityConfig.maxMinutesPerDay,
        autoReportOverdueToToday: next.capacityConfig.autoReportOverdueToToday,
        auto_report_respecter_capacite_jour:
          next.capacityConfig.auto_report_respecter_capacite_jour,
      } as unknown as JsonValue,
    };
  }
  return nextPayload;
}

/** Espace Carnet défensif si aucun blueprint `#1` n'est enregistré en test isolé. */
export function buildFallbackCarnetSpace(
  name: string,
  access: CarnetAccessRule,
  ts: number
): CanonicalSpace {
  return {
    id: generateUuidV7(ts),
    kind: 'carnet',
    name,
    templateId: null,
    payload: {
      categoryId: null,
      iconId: '1B',
      toneId: '1',
      timeMode: 'none',
      defaultViewId: 'list',
      enabledModules: [],
      hideCompletedByDefault: true,
      hideArchivableByDefault: true,
      hideRecurrencesByDefault: false,
      customFields: [],
      savedViews: [],
      access: access as unknown as JsonValue,
      trashPolicy: { autoPurgeDays: null, warnMediaThresholdMb: 50, warnItemsThreshold: 200 },
      archivePolicy: {
        includeArchivesInSearchByDefault: false,
        autoSuggestAfterDays: null,
        coldMediaOffloadEnabled: false,
        requireSealForProbativeRecords: false,
      },
      settings: {},
    },
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
  };
}
