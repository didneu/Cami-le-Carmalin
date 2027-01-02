/**
 * @file src/briques/planification-capacite/capacityPlannerMath.ts
 * @description Moteur pur et déterministe de la Brique A `planification-capacite` (`Q15`, `Q16`, `C3-10`, `C4-13`) :
 *   - Source unique des jours ouvrés : `space.payload.businessDaysConfig` (`nonWorkingDays`, `holidays`, `leaveDates` via `isBusinessDay`).
 *   - Ancrage unique sur `space.payload.primaryDateField` (`start` | `due` | `end` | `custom:<key>`).
 *   - Report strictement manuel en 2 modes explicites (`spread_business_days` | `all_today`), borné à `365` j (`B1`).
 */

import type {
  BusinessDaysConfig,
  JsonObject,
  JsonValue,
  RecurrenceAnchorKey,
  SystemStatusCode,
  UUIDv7,
} from '../../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import {
  DEFAULT_NON_WORKING_ISO_WEEKDAYS,
  isBusinessDay,
  normalizeBusinessDateList,
  normalizeHolidayPresetCountry,
} from '../../compute/businessDaysHolidays.ts';
import { localIsoToUtcMs, parseIsoDateParts, shiftLocalIso } from '../../compute/dateTimeMath.ts';
import {
  normalizePrimaryDateField,
  parseCustomAnchorFieldKey,
  readRecordPrimaryDateIso,
} from '../../compute/primaryDateMath.ts';

/** Plafond strict de recherche calendaire (`REGLES_CONCEPTION_DEV.md §6`, règle `B1`). */
export const MAX_CAPACITY_SEARCH_DAYS = 365;
export const DEFAULT_MAX_ITEMS_PER_DAY = 5;
export const MIN_MAX_MINUTES_PER_DAY = 15;
export const DEFAULT_REPORT_MODE: CapacityReportMode = 'spread_business_days';

const MS_PER_DAY = 86_400_000;
const INACTIVE_STATUSES: ReadonlySet<SystemStatusCode> = new Set([
  'termine',
  'archivable',
  'supprime',
]);

/** Modes explicites du report manuel des éléments échus (`Q15` / `C3-10`). */
export type CapacityReportMode = 'spread_business_days' | 'all_today';

/** Configuration unifiée de la brique `planification-capacite` (zéro doublon jours chômés/fériés). */
export interface CapacityPlannerConfig {
  readonly maxItemsPerDay: number | null;
  readonly maxMinutesPerDay: number | null;
  readonly reportMode: CapacityReportMode;
}

export interface DayCapacityStatus {
  readonly dateIso: string;
  readonly itemCount: number;
  readonly totalMinutes: number;
  readonly maxItemsPerDay: number | null;
  readonly maxMinutesPerDay: number | null;
  readonly isNonWorkingDay: boolean;
  readonly isOverCapacity: boolean;
  readonly remainingItems: number | null;
  readonly remainingMinutes: number | null;
}

export interface PlannedRecordMove {
  readonly recordId: UUIDv7;
  readonly fromDateIso: string;
  readonly toDateIso: string;
  readonly patch: Partial<CanonicalRecord>;
}

export type AutoReportWarningCode = 'NO_WORKING_DAYS' | 'CAPACITY_SEARCH_EXHAUSTED' | null;

export interface AutoReportPlan {
  readonly moves: readonly PlannedRecordMove[];
  readonly unplacedIds: readonly UUIDv7[];
  readonly warningCode: AutoReportWarningCode;
}

interface DayLoadBucket {
  items: number;
  minutes: number;
}

interface OverdueEntry {
  readonly record: CanonicalRecord;
  readonly dateIso: string;
  readonly minutes: number;
}

function isPlainObject(value: unknown): value is Record<string, JsonValue> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isValidDateOnlyIso(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const parts = parseIsoDateParts(raw);
  return parts !== null && parts.isDateOnly;
}

function diffCalendarDays(fromDateIso: string, toDateIso: string): number | null {
  const fromParts = parseIsoDateParts(fromDateIso);
  const toParts = parseIsoDateParts(toDateIso);
  if (!fromParts || !toParts) return null;
  const fromMs = Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day);
  const toMs = Date.UTC(toParts.year, toParts.month - 1, toParts.day);
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

function normalizeNonWorkingWeekdays(raw: unknown): readonly number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_NON_WORKING_ISO_WEEKDAYS];
  const unique = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= 7) {
      unique.add(item);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function normalizeMaxItems(raw: unknown): number | null {
  if (raw === null) return null;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULT_MAX_ITEMS_PER_DAY;
  return Math.max(1, Math.trunc(raw));
}

function normalizeMaxMinutes(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  return Math.max(MIN_MAX_MINUTES_PER_DAY, Math.trunc(raw));
}

export function normalizeReportMode(raw: unknown): CapacityReportMode {
  return raw === 'all_today' ? 'all_today' : 'spread_business_days';
}

export function createDefaultBusinessDaysConfig(): BusinessDaysConfig {
  return {
    enabled: true,
    nonWorkingDays: [...DEFAULT_NON_WORKING_ISO_WEEKDAYS],
    holidays: [],
    leaveDates: [],
    holidayPresetCountry: null,
  };
}

export function normalizeBusinessDaysConfig(raw?: BusinessDaysConfig | null): BusinessDaysConfig {
  if (!raw || typeof raw !== 'object') return createDefaultBusinessDaysConfig();
  return {
    enabled: raw.enabled !== false,
    nonWorkingDays: normalizeNonWorkingWeekdays(raw.nonWorkingDays),
    holidays: normalizeBusinessDateList(raw.holidays),
    leaveDates: normalizeBusinessDateList(raw.leaveDates),
    holidayPresetCountry: normalizeHolidayPresetCountry(raw.holidayPresetCountry),
  };
}

/** Lit la source unique Socle/Carnet `space.payload.businessDaysConfig` (`Q16`). */
export function readBusinessDaysConfig(
  space?: Pick<CanonicalSpace, 'payload'> | null
): BusinessDaysConfig {
  const raw = space?.payload?.businessDaysConfig;
  if (!isPlainObject(raw)) return createDefaultBusinessDaysConfig();
  return normalizeBusinessDaysConfig(raw as unknown as BusinessDaysConfig);
}

/** Lit la Date principale du Carnet `space.payload.primaryDateField` (`start` par défaut). */
export function readPrimaryDateField(
  space?: Pick<CanonicalSpace, 'payload'> | null
): RecurrenceAnchorKey {
  return normalizePrimaryDateField(space?.payload?.primaryDateField);
}

export function createDefaultCapacityPlannerConfig(): CapacityPlannerConfig {
  return {
    maxItemsPerDay: DEFAULT_MAX_ITEMS_PER_DAY,
    maxMinutesPerDay: null,
    reportMode: DEFAULT_REPORT_MODE,
  };
}

export function normalizeCapacityPlannerConfig(
  raw?: Partial<CapacityPlannerConfig> | Record<string, unknown> | null
): CapacityPlannerConfig {
  if (!isPlainObject(raw)) return createDefaultCapacityPlannerConfig();
  return {
    maxItemsPerDay: normalizeMaxItems(raw.maxItemsPerDay),
    maxMinutesPerDay: normalizeMaxMinutes(raw.maxMinutesPerDay),
    reportMode: normalizeReportMode(raw.reportMode),
  };
}

/** Lit la configuration unique `space.payload.briqueConfigs['planification-capacite']`. */
export function readCapacityPlannerConfig(
  space?: Pick<CanonicalSpace, 'payload'> | null
): CapacityPlannerConfig {
  const briqueConfigs = space?.payload?.briqueConfigs;
  if (!isPlainObject(briqueConfigs)) return createDefaultCapacityPlannerConfig();
  const rawCfg = briqueConfigs['planification-capacite'];
  return normalizeCapacityPlannerConfig(isPlainObject(rawCfg) ? rawCfg : null);
}

function hasAnyWorkingWeekday(businessDays: BusinessDaysConfig): boolean {
  if (businessDays.enabled === false) return true;
  const nonWorking = businessDays.nonWorkingDays ?? DEFAULT_NON_WORKING_ISO_WEEKDAYS;
  return new Set(nonWorking).size < 7;
}

function isActiveRecord(record: CanonicalRecord): boolean {
  return (
    record.deletedAt === null &&
    record.trashedAtMs === null &&
    !INACTIVE_STATUSES.has(record.statusCode)
  );
}

function extractPrimaryDateIso(
  record: CanonicalRecord,
  primaryDateField: RecurrenceAnchorKey
): string | null {
  const raw = readRecordPrimaryDateIso(record, primaryDateField);
  if (!raw || !parseIsoDateParts(raw)) return null;
  return raw.slice(0, 10);
}

function readPlannedMinutes(record: CanonicalRecord): number {
  const dureesFacet = record.facets?.durees;
  if (!isPlainObject(dureesFacet)) return 0;
  const raw = dureesFacet.plannedMinutes;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
}

function findBoundedWorkingDate(
  startDateIso: string,
  limit: number,
  businessDays: BusinessDaysConfig,
  accept?: (dateIso: string) => boolean
): string | null {
  for (let offset = 0; offset < limit; offset += 1) {
    const candidate = shiftLocalIso(startDateIso, { deltaDays: offset });
    if (candidate === null) return null;
    if (!isBusinessDay(candidate, businessDays)) continue;
    if (!accept || accept(candidate)) return candidate;
  }
  return null;
}

/** Détermine si `dateIso` est ouvré selon `businessDaysConfig` (`nonWorkingDays`, `holidays`, `leaveDates`). */
export function isWorkingDayIso(
  dateIso: string,
  businessDaysConfig?: BusinessDaysConfig | null
): boolean {
  const normBiz = normalizeBusinessDaysConfig(businessDaysConfig);
  return isBusinessDay(dateIso, normBiz);
}

/** Recherche le premier jour ouvré dès `startDateIso` inclus (borné à `365` j, règle `B1`). */
export function findNextWorkingDayIso(
  startDateIso: string,
  businessDaysConfig?: BusinessDaysConfig | null,
  maxDays?: number
): string | null {
  if (!isValidDateOnlyIso(startDateIso)) return null;
  const normBiz = normalizeBusinessDaysConfig(businessDaysConfig);
  if (!hasAnyWorkingWeekday(normBiz)) return null;
  const requested =
    maxDays !== undefined && Number.isFinite(maxDays)
      ? Math.max(0, Math.trunc(maxDays))
      : MAX_CAPACITY_SEARCH_DAYS;
  const limit = Math.min(requested, MAX_CAPACITY_SEARCH_DAYS);
  if (limit <= 0) return null;
  return findBoundedWorkingDate(startDateIso, limit, normBiz);
}

/** Calcule la charge active planifiée sur `dateIso` selon `primaryDateField` et `businessDaysConfig`. */
export function computeDayCapacityLoad(
  dateIso: string,
  records: readonly CanonicalRecord[],
  config: CapacityPlannerConfig,
  excludeRecordId?: string,
  businessDaysConfig?: BusinessDaysConfig | null,
  primaryDateField?: RecurrenceAnchorKey | string | null
): DayCapacityStatus {
  const norm = normalizeCapacityPlannerConfig(config);
  const normBiz = normalizeBusinessDaysConfig(businessDaysConfig);
  const anchor = normalizePrimaryDateField(primaryDateField);
  let itemCount = 0;
  let totalMinutes = 0;

  for (const rec of records) {
    if (excludeRecordId && rec.id === excludeRecordId) continue;
    if (!isActiveRecord(rec) || extractPrimaryDateIso(rec, anchor) !== dateIso) continue;
    itemCount += 1;
    totalMinutes += readPlannedMinutes(rec);
  }

  const isNonWorkingDay = !isBusinessDay(dateIso, normBiz);
  const overItems = norm.maxItemsPerDay !== null && itemCount > norm.maxItemsPerDay;
  const overMinutes = norm.maxMinutesPerDay !== null && totalMinutes > norm.maxMinutesPerDay;
  const remainingItems =
    norm.maxItemsPerDay !== null ? Math.max(0, norm.maxItemsPerDay - itemCount) : null;
  const remainingMinutes =
    norm.maxMinutesPerDay !== null ? Math.max(0, norm.maxMinutesPerDay - totalMinutes) : null;

  return {
    dateIso,
    itemCount,
    totalMinutes,
    maxItemsPerDay: norm.maxItemsPerDay,
    maxMinutesPerDay: norm.maxMinutesPerDay,
    isNonWorkingDay,
    isOverCapacity: overItems || overMinutes,
    remainingItems,
    remainingMinutes,
  };
}

function shiftIsoField(
  iso: string | null,
  tz: string | null,
  deltaDays: number
): { local: string; utcMs: number | null } | null {
  if (iso === null) return null;
  const local = shiftLocalIso(iso, { deltaDays });
  return local === null ? null : { local, utcMs: localIsoToUtcMs(local, tz) };
}

function buildCustomFieldDatePatch(
  record: CanonicalRecord,
  customKey: string,
  deltaDays: number
): Partial<CanonicalRecord> | null {
  const rawAnchor = readRecordPrimaryDateIso(record, `custom:${customKey}`);
  if (!rawAnchor) return null;
  const shifted = shiftLocalIso(rawAnchor, { deltaDays });
  if (shifted === null) return null;

  const facets = isPlainObject(record.facets) ? record.facets : {};
  const existingCustom = isPlainObject(facets.custom) ? facets.custom : null;
  const existingCustomFields = isPlainObject(facets.customFields) ? facets.customFields : null;

  if (existingCustom && Object.prototype.hasOwnProperty.call(existingCustom, customKey)) {
    const curVal = existingCustom[customKey];
    const nextVal: JsonValue = isPlainObject(curVal)
      ? {
          ...curVal,
          ...(typeof curVal.value === 'string'
            ? { value: shifted }
            : typeof curVal.date === 'string'
              ? { date: shifted }
              : { local: shifted }),
        }
      : shifted;
    return {
      facets: {
        custom: { ...existingCustom, [customKey]: nextVal } as JsonObject,
      },
    };
  }

  if (
    existingCustomFields &&
    Object.prototype.hasOwnProperty.call(existingCustomFields, customKey)
  ) {
    const curVal = existingCustomFields[customKey];
    const nextVal: JsonValue = isPlainObject(curVal)
      ? {
          ...curVal,
          ...(typeof curVal.value === 'string'
            ? { value: shifted }
            : typeof curVal.date === 'string'
              ? { date: shifted }
              : { local: shifted }),
        }
      : shifted;
    return {
      facets: {
        customFields: { ...existingCustomFields, [customKey]: nextVal } as JsonObject,
      },
    };
  }

  if (Object.prototype.hasOwnProperty.call(facets, customKey)) {
    const curVal = facets[customKey];
    const nextVal: JsonValue = isPlainObject(curVal)
      ? {
          ...curVal,
          ...(typeof curVal.value === 'string'
            ? { value: shifted }
            : typeof curVal.date === 'string'
              ? { date: shifted }
              : { local: shifted }),
        }
      : shifted;
    return {
      facets: {
        [customKey]: nextVal as unknown as JsonObject,
      },
    };
  }

  return {
    facets: {
      custom: { ...(existingCustom ?? {}), [customKey]: shifted } as JsonObject,
    },
  };
}

function buildShiftedPatch(
  record: CanonicalRecord,
  fromDateIso: string,
  toDateIso: string,
  primaryDateField: RecurrenceAnchorKey
): Partial<CanonicalRecord> | null {
  const deltaDays = diffCalendarDays(fromDateIso, toDateIso);
  if (deltaDays === null || deltaDays === 0) return null;

  const customKey = parseCustomAnchorFieldKey(primaryDateField);
  if (customKey) {
    return buildCustomFieldDatePatch(record, customKey, deltaDays);
  }

  const patch: {
    startLocal?: string | null;
    startUtcMs?: number | null;
    endLocal?: string | null;
    endUtcMs?: number | null;
    dueLocal?: string | null;
    dueUtcMs?: number | null;
  } = {};

  if (primaryDateField === 'due') {
    const due = shiftIsoField(record.dueLocal, record.endTz ?? record.startTz, deltaDays);
    if (due !== null) {
      patch.dueLocal = due.local;
      patch.dueUtcMs = due.utcMs;
    }
  } else if (primaryDateField === 'end') {
    const end = shiftIsoField(record.endLocal, record.endTz ?? record.startTz, deltaDays);
    if (end !== null) {
      patch.endLocal = end.local;
      patch.endUtcMs = end.utcMs;
    }
  } else {
    const start = shiftIsoField(record.startLocal, record.startTz, deltaDays);
    if (start !== null) {
      patch.startLocal = start.local;
      patch.startUtcMs = start.utcMs;
    }
    const end = shiftIsoField(record.endLocal, record.endTz ?? record.startTz, deltaDays);
    if (end !== null) {
      patch.endLocal = end.local;
      patch.endUtcMs = end.utcMs;
    }
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

function canFitInDay(
  bucket: DayLoadBucket,
  minutes: number,
  config: CapacityPlannerConfig
): boolean {
  if (config.maxItemsPerDay !== null && bucket.items + 1 > config.maxItemsPerDay) return false;
  if (config.maxMinutesPerDay !== null && minutes > 0) {
    if (bucket.minutes + minutes > config.maxMinutesPerDay) return false;
  }
  return true;
}

function compareOverdueEntries(a: OverdueEntry, b: OverdueEntry): number {
  if (a.dateIso !== b.dateIso) return a.dateIso < b.dateIso ? -1 : 1;
  if (a.record.rankKey !== b.record.rankKey) {
    return a.record.rankKey < b.record.rankKey ? -1 : 1;
  }
  return a.record.id < b.record.id ? -1 : a.record.id > b.record.id ? 1 : 0;
}

/**
 * Planifie le report déterministe des éléments échus actifs (`Q15` / `Q16`) :
 * - `reportMode === 'all_today'` : tout déplacer vers `todayIso` ;
 * - `reportMode === 'spread_business_days'` : ventiler sur `todayIso` et les jours ouvrés suivants
 *   (`businessDaysConfig` incluant `nonWorkingDays`, `holidays`, `leaveDates`) sous plafond `maxItemsPerDay`/`maxMinutesPerDay`.
 */
export function planAutoReportOverdueRecords(
  records: readonly CanonicalRecord[],
  todayIso: string,
  config: CapacityPlannerConfig,
  businessDaysConfig?: BusinessDaysConfig | null,
  primaryDateField?: RecurrenceAnchorKey | string | null
): AutoReportPlan {
  if (!isValidDateOnlyIso(todayIso)) return { moves: [], unplacedIds: [], warningCode: null };
  const norm = normalizeCapacityPlannerConfig(config);
  const normBiz = normalizeBusinessDaysConfig(businessDaysConfig);
  const anchor = normalizePrimaryDateField(primaryDateField);
  const overdueEntries: OverdueEntry[] = [];
  const loadMap = new Map<string, DayLoadBucket>();

  for (const rec of records) {
    if (!isActiveRecord(rec)) continue;
    const dateIso = extractPrimaryDateIso(rec, anchor);
    if (dateIso === null) continue;
    const minutes = readPlannedMinutes(rec);
    if (dateIso < todayIso) {
      overdueEntries.push({ record: rec, dateIso, minutes });
      continue;
    }
    const existing = loadMap.get(dateIso);
    if (existing) {
      existing.items += 1;
      existing.minutes += minutes;
    } else {
      loadMap.set(dateIso, { items: 1, minutes });
    }
  }

  if (overdueEntries.length === 0) return { moves: [], unplacedIds: [], warningCode: null };
  overdueEntries.sort(compareOverdueEntries);

  const moves: PlannedRecordMove[] = [];
  const unplacedIds: UUIDv7[] = [];

  if (norm.reportMode === 'all_today') {
    for (const entry of overdueEntries) {
      const patch = buildShiftedPatch(entry.record, entry.dateIso, todayIso, anchor);
      if (patch !== null) {
        moves.push({ recordId: entry.record.id, fromDateIso: entry.dateIso, toDateIso: todayIso, patch });
      }
    }
    return { moves, unplacedIds, warningCode: null };
  }

  if (!hasAnyWorkingWeekday(normBiz)) {
    return {
      moves: [],
      unplacedIds: overdueEntries.map((entry) => entry.record.id),
      warningCode: 'NO_WORKING_DAYS',
    };
  }

  for (const entry of overdueEntries) {
    const placedDate = findBoundedWorkingDate(
      todayIso,
      MAX_CAPACITY_SEARCH_DAYS,
      normBiz,
      (candidate) => canFitInDay(loadMap.get(candidate) ?? { items: 0, minutes: 0 }, entry.minutes, norm)
    );
    if (placedDate === null) {
      unplacedIds.push(entry.record.id);
      continue;
    }
    const bucket = loadMap.get(placedDate) ?? { items: 0, minutes: 0 };
    bucket.items += 1;
    bucket.minutes += entry.minutes;
    loadMap.set(placedDate, bucket);

    const patch = buildShiftedPatch(entry.record, entry.dateIso, placedDate, anchor);
    if (patch !== null) {
      moves.push({ recordId: entry.record.id, fromDateIso: entry.dateIso, toDateIso: placedDate, patch });
    }
  }

  return {
    moves,
    unplacedIds,
    warningCode: unplacedIds.length > 0 ? 'CAPACITY_SEARCH_EXHAUSTED' : null,
  };
}
