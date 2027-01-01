/**
 * @file src/compute/recurrenceAdvancedSlots.ts
 * @description Sous-module pur de parité v1 pour les récurrences avancées :
 *   - fusion et résolution des jours chômés / jours fériés personnalisés (`B1` bornée) ;
 *   - collecte déterministe des dates mensuelles multi-semaines (`byWeeksOfMonth` + `byWeekDaysMap`)
 *     et annuelles multi-mois (`byMonths`, bornage fin de mois / bissextile).
 */

import type { IsoDateOnly } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type {
  BusinessDaysConfigV2,
  RecurrenceAnchorKey,
  RecurrenceRuleSpec,
  VirtualOccurrenceSlot,
} from '../contracts/workerQueries.ts';
import {
  DEFAULT_NON_WORKING_ISO_WEEKDAYS,
  isBusinessDayFromSets,
} from './businessDaysHolidays.ts';
import {
  addCalendarDays,
  daysInMonth,
  isLeapYear,
  parseIsoDateParts,
  shiftLocalIso,
} from './dateTimeMath.ts';
import {
  buildRecurrenceOriginKey,
  diffCalendarDays,
  formatDateOnly,
  getIsoWeekday,
  parseCustomAnchorFieldKey,
  readCustomAnchorRawValue,
  resolveNthWeekdayInMonth,
  toDateOnlyIso,
} from './recurrenceMath.ts';

export { DEFAULT_NON_WORKING_ISO_WEEKDAYS };
const MAX_BUSINESS_DAY_SHIFT_STEPS = 370;

export interface ResolvedBusinessDaysPolicy {
  readonly enabled: boolean;
  readonly nonWorkingWeekdays: ReadonlySet<number>;
  readonly holidays: ReadonlySet<IsoDateOnly>;
  readonly leaveDates: ReadonlySet<IsoDateOnly>;
}

/**
 * Fusionne `rule.businessDaysConfig` (prioritaire) et `input.businessDaysConfig` :
 * - défaut jours non ouvrés : `[6, 7]` (samedi, dimanche ISO) ;
 * - `holidays` & `leaveDates` : union dédupliquée des deux listes (`Q16` / `C4-13`).
 */
export function resolveBusinessDaysPolicy(
  rule: RecurrenceRuleSpec,
  inputConfig?: BusinessDaysConfigV2
): ResolvedBusinessDaysPolicy {
  const ruleCfg = rule.businessDaysConfig;
  const hasExplicitRule = ruleCfg !== undefined;
  const hasExplicitInput = inputConfig !== undefined;

  let enabled = rule.businessDaysOnly === true;
  if (rule.businessDaysOnly === true) {
    if (ruleCfg?.enabled === false) {
      enabled = false;
    } else if (ruleCfg?.enabled === undefined && inputConfig?.enabled === false) {
      enabled = false;
    }
  } else if (hasExplicitRule || hasExplicitInput) {
    enabled = ruleCfg?.enabled ?? inputConfig?.enabled ?? false;
  }

  const rawNonWorking =
    ruleCfg?.nonWorkingDays !== undefined
      ? ruleCfg.nonWorkingDays
      : inputConfig?.nonWorkingDays !== undefined
        ? inputConfig.nonWorkingDays
        : DEFAULT_NON_WORKING_ISO_WEEKDAYS;

  const nonWorkingWeekdays = new Set<number>();
  for (const d of rawNonWorking) {
    if (typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7) {
      nonWorkingWeekdays.add(d);
    }
  }

  const holidays = new Set<IsoDateOnly>();
  for (const src of [inputConfig?.holidays, ruleCfg?.holidays]) {
    if (!Array.isArray(src)) continue;
    for (const item of src) {
      const iso = toDateOnlyIso(typeof item === 'string' ? item : null);
      if (iso) holidays.add(iso);
    }
  }

  const leaveDates = new Set<IsoDateOnly>();
  for (const src of [inputConfig?.leaveDates, ruleCfg?.leaveDates]) {
    if (!Array.isArray(src)) continue;
    for (const item of src) {
      const iso = toDateOnlyIso(typeof item === 'string' ? item : null);
      if (iso) leaveDates.add(iso);
    }
  }

  return { enabled, nonWorkingWeekdays, holidays, leaveDates };
}

/** Indique si une date civile ISO est non ouvrée (chômée, fériée ou en congé, `Q16`). */
export function isNonWorkingDateIso(
  isoDate: IsoDateOnly,
  policy: ResolvedBusinessDaysPolicy
): boolean {
  if (!policy.enabled) return false;
  return !isBusinessDayFromSets(
    isoDate,
    policy.enabled,
    policy.nonWorkingWeekdays,
    policy.holidays,
    policy.leaveDates
  );
}

/**
 * Décale une date vers le premier jour ouvré non férié suivant (boucle bornée `B1`).
 * Retourne la date inchangée si la politique est inactive ou si tous les jours sont chômés.
 */
export function shiftToNextWorkingDateIso(
  isoDate: IsoDateOnly,
  policy: ResolvedBusinessDaysPolicy
): IsoDateOnly {
  if (!policy.enabled) return isoDate;
  if (policy.nonWorkingWeekdays.size >= 7) return isoDate;
  let current = isoDate;
  for (let step = 0; step < MAX_BUSINESS_DAY_SHIFT_STEPS; step += 1) {
    if (!isNonWorkingDateIso(current, policy)) return current;
    const next = addCalendarDays(current, 1);
    if (!next) return current;
    current = next;
  }
  return current;
}

/** Indique si la règle utilise des sélections mensuelles multiples (multi-semaines ou jours ISO). */
export function hasAdvancedMonthDates(rule: RecurrenceRuleSpec): boolean {
  return Boolean(
    (rule.byWeeksOfMonth && rule.byWeeksOfMonth.length > 0) ||
      (rule.byWeekdays && rule.byWeekdays.length > 0)
  );
}

/** Indique si la règle annuelle utilise des sélections multiples (multi-mois ou multi-semaines). */
export function hasAdvancedYearDates(rule: RecurrenceRuleSpec): boolean {
  return Boolean(
    (rule.byMonths && rule.byMonths.length > 0) ||
      hasAdvancedMonthDates(rule) ||
      rule.nthWeekday
  );
}

/**
 * Collecte en ordre chronologique unique les dates sélectionnées d'un mois donné
 * (parité v1 : `byWeeksOfMonth` + `byWeekDaysMap`, `nthWeekday`, `byWeekdays`, ou jour fixe borné).
 */
export function collectMonthSelectedDates(
  year: number,
  month1: number,
  rule: RecurrenceRuleSpec,
  d0DayOfMonth: number,
  d0Weekday: number
): IsoDateOnly[] {
  const weeks = rule.byWeeksOfMonth;
  if (weeks && weeks.length > 0) {
    const dateSet = new Set<IsoDateOnly>();
    const map = rule.byWeekDaysMap;
    const fallbackDays = rule.byWeekdays;
    for (const w of weeks) {
      const monthWeekDays = map?.[`${month1}:${w}`];
      const weekDays =
        monthWeekDays && monthWeekDays.length > 0
          ? monthWeekDays
          : map?.[String(w)];
      const activeDays =
        weekDays && weekDays.length > 0
          ? weekDays
          : fallbackDays && fallbackDays.length > 0
            ? fallbackDays
            : [d0Weekday];
      for (const wd of activeDays) {
        if (typeof wd !== 'number' || !Number.isInteger(wd) || wd < 1 || wd > 7) continue;
        dateSet.add(resolveNthWeekdayInMonth(year, month1, w, wd));
      }
    }
    return Array.from(dateSet).sort();
  }

  if (rule.nthWeekday) {
    return [
      resolveNthWeekdayInMonth(
        year,
        month1,
        rule.nthWeekday.ordinal,
        rule.nthWeekday.weekday
      ),
    ];
  }

  if (rule.byWeekdays && rule.byWeekdays.length > 0) {
    const wanted = new Set<number>(rule.byWeekdays);
    const dim = daysInMonth(year, month1);
    const dates: IsoDateOnly[] = [];
    for (let day = 1; day <= dim; day += 1) {
      if (wanted.has(getIsoWeekday(year, month1, day))) {
        dates.push(formatDateOnly(year, month1, day));
      }
    }
    return dates;
  }

  const anchorDay = rule.byMonthDay ?? d0DayOfMonth;
  const clampedDay = Math.min(anchorDay, daysInMonth(year, month1));
  return [formatDateOnly(year, month1, clampedDay)];
}

/**
 * Collecte en ordre chronologique unique les dates sélectionnées d'une année donnée
 * (`byMonths` combinable avec multi-semaines / jours ISO ou jour fixe borné / bissextile).
 */
export function collectYearSelectedDates(
  year: number,
  rule: RecurrenceRuleSpec,
  d0Month1: number,
  d0DayOfMonth: number,
  d0Weekday: number
): IsoDateOnly[] {
  const months = rule.byMonths;
  if (months && months.length > 0) {
    const dateSet = new Set<IsoDateOnly>();
    for (const m1 of months) {
      const mDates = collectMonthSelectedDates(year, m1, rule, d0DayOfMonth, d0Weekday);
      for (const iso of mDates) {
        dateSet.add(iso);
      }
    }
    return Array.from(dateSet).sort();
  }

  if (
    (rule.byWeeksOfMonth && rule.byWeeksOfMonth.length > 0) ||
    rule.nthWeekday ||
    (rule.byWeekdays && rule.byWeekdays.length > 0)
  ) {
    return collectMonthSelectedDates(year, d0Month1, rule, d0DayOfMonth, d0Weekday);
  }

  const anchorDay = rule.byMonthDay ?? d0DayOfMonth;
  const clampedDay = Math.min(anchorDay, daysInMonth(year, d0Month1));
  return [formatDateOnly(year, d0Month1, clampedDay)];
}

export interface MultiDateExpandLoopParams {
  readonly d0Iso: IsoDateOnly;
  readonly startK: number;
  readonly effectiveEndIso: IsoDateOnly;
  readonly maxIterations: number;
  readonly maxPrefixSteps: number;
  readonly getDatesForPeriod: (k: number) => IsoDateOnly[];
  readonly tryEmitDay: (rawOriginDate: IsoDateOnly, dayOccIdx: number) => 'continue' | 'stop';
}

/** Boucle partagée d'expansion bornée pour périodes mensuelles/annuelles multi-dates. */
export function runMultiDatePeriodLoop(params: MultiDateExpandLoopParams): {
  readonly iterations: number;
  readonly truncated: boolean;
} {
  let occIdx = 0;
  const prefixLimit = Math.min(params.startK, params.maxPrefixSteps);
  for (let k = 0; k < prefixLimit; k += 1) {
    for (const iso of params.getDatesForPeriod(k)) {
      if (iso >= params.d0Iso) occIdx += 1;
    }
  }

  let iterations = 0;
  let truncated = false;
  let stopOuter = false;
  for (let k = params.startK; !stopOuter && iterations < params.maxIterations; k += 1) {
    const periodDates = params.getDatesForPeriod(k);
    if (periodDates.length === 0) break;
    if (periodDates[0] > params.effectiveEndIso) break;
    for (const candidate of periodDates) {
      iterations += 1;
      if (iterations > params.maxIterations) {
        truncated = true;
        stopOuter = true;
        break;
      }
      if (candidate < params.d0Iso) continue;
      const status = params.tryEmitDay(candidate, occIdx);
      occIdx += 1;
      if (status === 'stop') {
        stopOuter = true;
        break;
      }
    }
  }
  if (iterations >= params.maxIterations) truncated = true;
  return { iterations, truncated };
}

/** Construit un créneau virtuel matérialisable avec décalage DST-safe et méta multi-occurrences. */
export function buildSlotForOccurrence(
  record: CanonicalRecord,
  d0Iso: IsoDateOnly,
  originDate: IsoDateOnly,
  occIdx: number,
  anchor?: RecurrenceAnchorKey,
  occurrenceTotal?: number
): VirtualOccurrenceSlot | null {
  const deltaDays = diffCalendarDays(d0Iso, originDate);
  const shiftedStart = record.startLocal ? shiftLocalIso(record.startLocal, { deltaDays }) : null;
  const endLocal = record.endLocal ? shiftLocalIso(record.endLocal, { deltaDays }) : null;
  const dueLocal = record.dueLocal ? shiftLocalIso(record.dueLocal, { deltaDays }) : null;

  const customFieldKey = parseCustomAnchorFieldKey(anchor);
  let anchorCustomLocal: string | null | undefined;
  if (customFieldKey) {
    const rawCustom = readCustomAnchorRawValue(record, customFieldKey);
    anchorCustomLocal = rawCustom ? shiftLocalIso(rawCustom, { deltaDays }) : null;
  }

  const startLocal = shiftedStart ?? dueLocal ?? endLocal ?? anchorCustomLocal ?? originDate;
  if (!startLocal) return null;

  return {
    seriesRecordId: record.id,
    originDate,
    occIdx,
    ...(occurrenceTotal !== undefined && occurrenceTotal > 1 ? { occurrenceTotal } : {}),
    originKey: buildRecurrenceOriginKey(record.id, originDate, occIdx),
    startLocal,
    endLocal,
    dueLocal,
    ...(customFieldKey
      ? {
          anchorCustomFieldKey: customFieldKey,
          anchorCustomLocal: anchorCustomLocal ?? null,
        }
      : {}),
  };
}

/** Unité supportée pour la pré-sélection automatique *N fois par période* (`C1-11`). */
export type AutoPreselectUnit = 'week' | 'month' | 'year';

/** Résultat pur de pré-sélection automatique modifiable (distinct de `occurrencesPerDay`). */
export interface AutoPreselectedSlotsResult {
  readonly unit: AutoPreselectUnit;
  readonly count: number;
  readonly anchorYmd: IsoDateOnly;
  readonly byWeekdays?: readonly number[];
  readonly byWeeksOfMonth?: readonly (1 | 2 | 3 | 4 | 5)[];
  readonly byWeekDaysMap?: Readonly<Record<string, readonly number[]>>;
  readonly byMonths?: readonly number[];
  readonly previewDates: readonly IsoDateOnly[];
}

function addSortedMapWeekday(
  map: Map<string, Set<number>>,
  key: string,
  weekday: number
): void {
  let set = map.get(key);
  if (!set) {
    set = new Set<number>();
    map.set(key, set);
  }
  set.add(weekday);
}

function freezeWeekdayMap(
  map: Map<string, Set<number>>
): Readonly<Record<string, readonly number[]>> {
  const out: Record<string, readonly number[]> = {};
  for (const [k, set] of map.entries()) {
    out[k] = Array.from(set).sort((a, b) => a - b);
  }
  return out;
}

/**
 * Calcule une pré-sélection régulière de `count` créneaux espacés depuis `anchorYmd`
 * (`C1-11` — parité V1 : *N fois par semaine / mois / an*, distinct de `occurrencesPerDay`).
 * Préserve les clés `"M:W"` (`month:week`) pour les sélections annuelles.
 * Retourne `null` si `anchorYmd` est invalide ou `count < 1`.
 */
export function computeAutoPreselectedSlots(
  unit: AutoPreselectUnit,
  count: number,
  anchorYmd: IsoDateOnly | string
): AutoPreselectedSlotsResult | null {
  const normalizedAnchor = toDateOnlyIso(typeof anchorYmd === 'string' ? anchorYmd : null);
  if (!normalizedAnchor || !Number.isFinite(count)) return null;
  const n = Math.trunc(count);
  if (n < 1) return null;
  const parts = parseIsoDateParts(normalizedAnchor);
  if (!parts) return null;

  const d0Wd = getIsoWeekday(parts.year, parts.month, parts.day);
  const capped = Math.min(365, n);

  if (unit === 'week') {
    const mondayIso = addCalendarDays(normalizedAnchor, -(d0Wd - 1));
    if (!mondayIso) return null;
    const wdSet = new Set<number>();
    for (let i = 0; i < capped; i += 1) {
      const offset = Math.floor((i * 7) / capped);
      wdSet.add(((d0Wd - 1 + offset) % 7) + 1);
    }
    const byWeekdays = Array.from(wdSet).sort((a, b) => a - b);
    const previewDates: IsoDateOnly[] = [];
    for (const wd of byWeekdays) {
      const d = addCalendarDays(mondayIso, wd - 1);
      if (d) previewDates.push(d);
    }
    return {
      unit,
      count: capped,
      anchorYmd: normalizedAnchor,
      byWeekdays,
      previewDates: previewDates.sort(),
    };
  }

  if (unit === 'month') {
    const dim = daysInMonth(parts.year, parts.month);
    const dateSet = new Set<IsoDateOnly>();
    const weekSet = new Set<1 | 2 | 3 | 4 | 5>();
    const weekMap = new Map<string, Set<number>>();
    for (let i = 0; i < capped; i += 1) {
      const offset = Math.floor((i * dim) / capped);
      const dayNum = ((parts.day - 1 + offset) % dim) + 1;
      const iso = formatDateOnly(parts.year, parts.month, dayNum);
      dateSet.add(iso);
      const weekOrd = Math.min(5, Math.floor((dayNum - 1) / 7) + 1) as 1 | 2 | 3 | 4 | 5;
      const wd = getIsoWeekday(parts.year, parts.month, dayNum);
      weekSet.add(weekOrd);
      addSortedMapWeekday(weekMap, String(weekOrd), wd);
    }
    return {
      unit,
      count: capped,
      anchorYmd: normalizedAnchor,
      byWeeksOfMonth: Array.from(weekSet).sort((a, b) => a - b),
      byWeekDaysMap: freezeWeekdayMap(weekMap),
      previewDates: Array.from(dateSet).sort(),
    };
  }

  // unit === 'year'
  const dateSet = new Set<IsoDateOnly>();
  const monthSet = new Set<number>();
  const weekSet = new Set<1 | 2 | 3 | 4 | 5>();
  const monthWeekMap = new Map<string, Set<number>>();

  if (capped <= 12 && 12 % capped === 0) {
    const stepMonths = 12 / capped;
    const baseMonth0 = parts.year * 12 + (parts.month - 1);
    for (let i = 0; i < capped; i += 1) {
      const totalMonth0 = baseMonth0 + i * stepMonths;
      const occYear = Math.floor(totalMonth0 / 12);
      const occMonth1 = totalMonth0 - occYear * 12 + 1;
      const occDay = Math.min(parts.day, daysInMonth(occYear, occMonth1));
      const iso = formatDateOnly(occYear, occMonth1, occDay);
      dateSet.add(iso);
      monthSet.add(occMonth1);
      const weekOrd = Math.min(5, Math.floor((occDay - 1) / 7) + 1) as 1 | 2 | 3 | 4 | 5;
      const wd = getIsoWeekday(occYear, occMonth1, occDay);
      weekSet.add(weekOrd);
      addSortedMapWeekday(monthWeekMap, `${occMonth1}:${weekOrd}`, wd);
    }
  } else {
    const cycleDays = isLeapYear(parts.year) ? 366 : 365;
    for (let i = 0; i < capped; i += 1) {
      const offsetDays = Math.floor((i * cycleDays) / capped);
      const iso = addCalendarDays(normalizedAnchor, offsetDays);
      if (!iso) continue;
      const p = parseIsoDateParts(iso);
      if (!p) continue;
      dateSet.add(iso);
      monthSet.add(p.month);
      const weekOrd = Math.min(5, Math.floor((p.day - 1) / 7) + 1) as 1 | 2 | 3 | 4 | 5;
      const wd = getIsoWeekday(p.year, p.month, p.day);
      weekSet.add(weekOrd);
      addSortedMapWeekday(monthWeekMap, `${p.month}:${weekOrd}`, wd);
    }
  }

  return {
    unit,
    count: capped,
    anchorYmd: normalizedAnchor,
    byMonths: Array.from(monthSet).sort((a, b) => a - b),
    byWeeksOfMonth: Array.from(weekSet).sort((a, b) => a - b),
    byWeekDaysMap: freezeWeekdayMap(monthWeekMap),
    previewDates: Array.from(dateSet).sort(),
  };
}
