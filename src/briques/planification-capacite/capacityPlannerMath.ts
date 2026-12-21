/**
 * @file src/briques/planification-capacite/capacityPlannerMath.ts
 * @description Moteur pur et déterministe de la Brique A `planification-capacite` (`C.3`) :
 * jours ouvrés/non travaillés, capacité journalière, décalage `DST`-safe et bornage `B1` (`365` j).
 */

import type { JsonValue, SystemStatusCode, UUIDv7 } from '../../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import { localIsoToUtcMs, parseIsoDateParts, shiftLocalIso } from '../../compute/dateTimeMath.ts';

/** Plafond strict de recherche calendaire (`REGLES_CONCEPTION_DEV.md §6`, règle `B1`). */
export const MAX_CAPACITY_SEARCH_DAYS = 365;
export const DEFAULT_WORKING_DAYS: readonly number[] = Object.freeze([1, 2, 3, 4, 5]);
export const DEFAULT_MAX_ITEMS_PER_DAY = 5;
export const MIN_MAX_MINUTES_PER_DAY = 15;

const MS_PER_DAY = 86_400_000;
const INACTIVE_STATUSES: ReadonlySet<SystemStatusCode> = new Set([
  'termine',
  'archivable',
  'supprime',
]);

export interface CapacityPlannerConfig {
  readonly workingDays: readonly number[];
  readonly nonWorkingDates: readonly string[];
  readonly maxItemsPerDay: number | null;
  readonly maxMinutesPerDay: number | null;
  readonly autoReportOverdueToToday: boolean;
  readonly auto_report_respecter_capacite_jour: boolean;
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

function toIsoWeekday(dateIso: string): number | null {
  const parts = parseIsoDateParts(dateIso);
  if (!parts || !parts.isDateOnly) return null;
  const jsDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  return jsDay === 0 ? 7 : jsDay;
}

function diffCalendarDays(fromDateIso: string, toDateIso: string): number | null {
  const fromParts = parseIsoDateParts(fromDateIso);
  const toParts = parseIsoDateParts(toDateIso);
  if (!fromParts || !toParts) return null;
  const fromMs = Date.UTC(fromParts.year, fromParts.month - 1, fromParts.day);
  const toMs = Date.UTC(toParts.year, toParts.month - 1, toParts.day);
  return Math.round((toMs - fromMs) / MS_PER_DAY);
}

function normalizeWorkingDays(raw: unknown): readonly number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_WORKING_DAYS];
  const unique = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= 7) {
      unique.add(item);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function normalizeNonWorkingDates(raw: unknown): readonly string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    if (isValidDateOnlyIso(item)) unique.add(item);
  }
  return Array.from(unique).sort();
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

export function createDefaultCapacityPlannerConfig(): CapacityPlannerConfig {
  return {
    workingDays: [...DEFAULT_WORKING_DAYS],
    nonWorkingDates: [],
    maxItemsPerDay: DEFAULT_MAX_ITEMS_PER_DAY,
    maxMinutesPerDay: null,
    autoReportOverdueToToday: false,
    auto_report_respecter_capacite_jour: true,
  };
}

export function normalizeCapacityPlannerConfig(
  raw?: Partial<CapacityPlannerConfig> | Record<string, unknown> | null
): CapacityPlannerConfig {
  if (!isPlainObject(raw)) return createDefaultCapacityPlannerConfig();
  return {
    workingDays: normalizeWorkingDays(raw.workingDays),
    nonWorkingDates: normalizeNonWorkingDates(raw.nonWorkingDates),
    maxItemsPerDay: normalizeMaxItems(raw.maxItemsPerDay),
    maxMinutesPerDay: normalizeMaxMinutes(raw.maxMinutesPerDay),
    autoReportOverdueToToday: raw.autoReportOverdueToToday === true,
    auto_report_respecter_capacite_jour: raw.auto_report_respecter_capacite_jour !== false,
  };
}

export function readCapacityPlannerConfig(
  space?: Pick<CanonicalSpace, 'payload'> | null
): CapacityPlannerConfig {
  const briqueConfigs = space?.payload?.briqueConfigs;
  if (!isPlainObject(briqueConfigs)) return createDefaultCapacityPlannerConfig();
  const rawCfg = briqueConfigs['planification-capacite'];
  return normalizeCapacityPlannerConfig(isPlainObject(rawCfg) ? rawCfg : null);
}

function isActiveRecord(record: CanonicalRecord): boolean {
  return (
    record.deletedAt === null &&
    record.trashedAtMs === null &&
    !INACTIVE_STATUSES.has(record.statusCode)
  );
}

function extractRecordDateIso(record: CanonicalRecord): string | null {
  const anchor = record.dueLocal ?? record.startLocal;
  if (typeof anchor !== 'string' || !parseIsoDateParts(anchor)) return null;
  return anchor.slice(0, 10);
}

function readPlannedMinutes(record: CanonicalRecord): number {
  const dureesFacet = record.facets?.durees;
  if (!isPlainObject(dureesFacet)) return 0;
  const raw = dureesFacet.plannedMinutes;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
}

function isWorkingDayWithSets(
  dateIso: string,
  workingDaysSet: ReadonlySet<number>,
  nonWorkingSet: ReadonlySet<string>
): boolean {
  if (workingDaysSet.size === 0 || nonWorkingSet.has(dateIso)) return false;
  const isoWeekday = toIsoWeekday(dateIso);
  return isoWeekday !== null && workingDaysSet.has(isoWeekday);
}

function findBoundedWorkingDate(
  startDateIso: string,
  limit: number,
  workingDaysSet: ReadonlySet<number>,
  nonWorkingSet: ReadonlySet<string>,
  accept?: (dateIso: string) => boolean
): string | null {
  for (let offset = 0; offset < limit; offset += 1) {
    const candidate = shiftLocalIso(startDateIso, { deltaDays: offset });
    if (candidate === null) return null;
    if (!isWorkingDayWithSets(candidate, workingDaysSet, nonWorkingSet)) continue;
    if (!accept || accept(candidate)) return candidate;
  }
  return null;
}

export function isWorkingDayIso(dateIso: string, config: CapacityPlannerConfig): boolean {
  const norm = normalizeCapacityPlannerConfig(config);
  return isWorkingDayWithSets(dateIso, new Set(norm.workingDays), new Set(norm.nonWorkingDates));
}

/** Recherche le premier jour ouvré dès `startDateIso` inclus (borné à `365` j, règle `B1`). */
export function findNextWorkingDayIso(
  startDateIso: string,
  config: CapacityPlannerConfig,
  maxDays?: number
): string | null {
  if (!isValidDateOnlyIso(startDateIso)) return null;
  const norm = normalizeCapacityPlannerConfig(config);
  if (norm.workingDays.length === 0) return null;
  const requested =
    maxDays !== undefined && Number.isFinite(maxDays)
      ? Math.max(0, Math.trunc(maxDays))
      : MAX_CAPACITY_SEARCH_DAYS;
  const limit = Math.min(requested, MAX_CAPACITY_SEARCH_DAYS);
  if (limit <= 0) return null;
  return findBoundedWorkingDate(
    startDateIso,
    limit,
    new Set(norm.workingDays),
    new Set(norm.nonWorkingDates)
  );
}

/** Calcule la charge active planifiée sur `dateIso` et les indicateurs de dépassement. */
export function computeDayCapacityLoad(
  dateIso: string,
  records: readonly CanonicalRecord[],
  config: CapacityPlannerConfig,
  excludeRecordId?: string
): DayCapacityStatus {
  const norm = normalizeCapacityPlannerConfig(config);
  let itemCount = 0;
  let totalMinutes = 0;

  for (const rec of records) {
    if (excludeRecordId && rec.id === excludeRecordId) continue;
    if (!isActiveRecord(rec) || extractRecordDateIso(rec) !== dateIso) continue;
    itemCount += 1;
    totalMinutes += readPlannedMinutes(rec);
  }

  const isNonWorkingDay = !isWorkingDayWithSets(
    dateIso,
    new Set(norm.workingDays),
    new Set(norm.nonWorkingDates)
  );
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

function buildShiftedPatch(
  record: CanonicalRecord,
  fromDateIso: string,
  toDateIso: string
): Partial<CanonicalRecord> | null {
  const deltaDays = diffCalendarDays(fromDateIso, toDateIso);
  if (deltaDays === null || deltaDays === 0) return null;
  const patch: {
    startLocal?: string | null;
    startUtcMs?: number | null;
    endLocal?: string | null;
    endUtcMs?: number | null;
    dueLocal?: string | null;
    dueUtcMs?: number | null;
  } = {};

  const due = shiftIsoField(record.dueLocal, record.endTz ?? record.startTz, deltaDays);
  if (due !== null) {
    patch.dueLocal = due.local;
    patch.dueUtcMs = due.utcMs;
  }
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

/** Planifie le report déterministe des éléments échus actifs vers `todayIso` ou jours ouvrés libres. */
export function planAutoReportOverdueRecords(
  records: readonly CanonicalRecord[],
  todayIso: string,
  config: CapacityPlannerConfig
): AutoReportPlan {
  if (!isValidDateOnlyIso(todayIso)) return { moves: [], unplacedIds: [], warningCode: null };
  const norm = normalizeCapacityPlannerConfig(config);
  const overdueEntries: OverdueEntry[] = [];
  const loadMap = new Map<string, DayLoadBucket>();

  for (const rec of records) {
    if (!isActiveRecord(rec)) continue;
    const dateIso = extractRecordDateIso(rec);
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

  if (norm.workingDays.length === 0) {
    return {
      moves: [],
      unplacedIds: overdueEntries.map((entry) => entry.record.id),
      warningCode: 'NO_WORKING_DAYS',
    };
  }

  const moves: PlannedRecordMove[] = [];
  const unplacedIds: UUIDv7[] = [];

  if (!norm.auto_report_respecter_capacite_jour) {
    for (const entry of overdueEntries) {
      const patch = buildShiftedPatch(entry.record, entry.dateIso, todayIso);
      if (patch !== null) {
        moves.push({ recordId: entry.record.id, fromDateIso: entry.dateIso, toDateIso: todayIso, patch });
      }
    }
    return { moves, unplacedIds, warningCode: null };
  }

  const workingDaysSet = new Set(norm.workingDays);
  const nonWorkingSet = new Set(norm.nonWorkingDates);

  for (const entry of overdueEntries) {
    const placedDate = findBoundedWorkingDate(
      todayIso,
      MAX_CAPACITY_SEARCH_DAYS,
      workingDaysSet,
      nonWorkingSet,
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

    const patch = buildShiftedPatch(entry.record, entry.dateIso, placedDate);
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
