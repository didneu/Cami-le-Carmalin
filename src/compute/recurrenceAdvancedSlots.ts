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
import { addCalendarDays, daysInMonth, parseIsoDateParts, shiftLocalIso } from './dateTimeMath.ts';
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

export const DEFAULT_NON_WORKING_ISO_WEEKDAYS: readonly number[] = [6, 7];
const MAX_BUSINESS_DAY_SHIFT_STEPS = 370;

export interface ResolvedBusinessDaysPolicy {
  readonly enabled: boolean;
  readonly nonWorkingWeekdays: ReadonlySet<number>;
  readonly holidays: ReadonlySet<IsoDateOnly>;
}

/**
 * Fusionne `rule.businessDaysConfig` (prioritaire) et `input.businessDaysConfig` :
 * - défaut jours non ouvrés : `[6, 7]` (samedi, dimanche ISO) ;
 * - `holidays` : union dédupliquée des deux listes.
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

  return { enabled, nonWorkingWeekdays, holidays };
}

/** Indique si une date civile ISO tombe sur un jour non ouvré ou un jour férié personnalisé. */
export function isNonWorkingDateIso(
  isoDate: IsoDateOnly,
  policy: ResolvedBusinessDaysPolicy
): boolean {
  if (!policy.enabled) return false;
  if (policy.holidays.has(isoDate)) return true;
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return false;
  const wd = getIsoWeekday(parts.year, parts.month, parts.day);
  return policy.nonWorkingWeekdays.has(wd);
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
