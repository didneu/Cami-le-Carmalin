/**
 * @file src/i18n/recurrenceSummaryAdvanced.ts
 * @description Sous-module pur de formatage et de lecture défensive des champs de récurrence
 *   avancés (parité v1 : multi-occurrences/jour, multi-semaines + `byWeekDaysMap`, multi-mois,
 *   jours ouvrés hors fériés). Zéro dépendance `src/compute/`.
 */

import type { IsoDateOnly } from '../contracts/core.ts';
import type { BusinessDaysConfigV2 } from '../contracts/workerQueries.ts';
import type { I18nContract } from '../contracts/workers.ts';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}/;
const WEEK_KEY_RE = /^(?:([1-9]|1[0-2]):)?([1-5])$/;

function isObj(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function getMonthShortLabel(month1: number, i18nSvc: I18nContract): string {
  if (month1 === 1) return i18nSvc.t('brique.recurrences.month_short_1');
  if (month1 === 2) return i18nSvc.t('brique.recurrences.month_short_2');
  if (month1 === 3) return i18nSvc.t('brique.recurrences.month_short_3');
  if (month1 === 4) return i18nSvc.t('brique.recurrences.month_short_4');
  if (month1 === 5) return i18nSvc.t('brique.recurrences.month_short_5');
  if (month1 === 6) return i18nSvc.t('brique.recurrences.month_short_6');
  if (month1 === 7) return i18nSvc.t('brique.recurrences.month_short_7');
  if (month1 === 8) return i18nSvc.t('brique.recurrences.month_short_8');
  if (month1 === 9) return i18nSvc.t('brique.recurrences.month_short_9');
  if (month1 === 10) return i18nSvc.t('brique.recurrences.month_short_10');
  if (month1 === 11) return i18nSvc.t('brique.recurrences.month_short_11');
  return i18nSvc.t('brique.recurrences.month_short_12');
}

function getWeekOfMonthLabel(weekNum: number, i18nSvc: I18nContract): string {
  if (weekNum === 1) return i18nSvc.t('brique.recurrences.week_of_month_1');
  if (weekNum === 2) return i18nSvc.t('brique.recurrences.week_of_month_2');
  if (weekNum === 3) return i18nSvc.t('brique.recurrences.week_of_month_3');
  if (weekNum === 4) return i18nSvc.t('brique.recurrences.week_of_month_4');
  return i18nSvc.t('brique.recurrences.week_of_month_5');
}

export function getWeekdayFullLabel(wd: number, i18nSvc: I18nContract): string {
  if (wd === 1) return i18nSvc.t('brique.recurrences.weekday_full_1');
  if (wd === 2) return i18nSvc.t('brique.recurrences.weekday_full_2');
  if (wd === 3) return i18nSvc.t('brique.recurrences.weekday_full_3');
  if (wd === 4) return i18nSvc.t('brique.recurrences.weekday_full_4');
  if (wd === 5) return i18nSvc.t('brique.recurrences.weekday_full_5');
  if (wd === 6) return i18nSvc.t('brique.recurrences.weekday_full_6');
  return i18nSvc.t('brique.recurrences.weekday_full_7');
}

export function getOrdinalLabel(ordinal: number, i18nSvc: I18nContract): string {
  if (ordinal === -1 || ordinal === 5) return i18nSvc.t('brique.recurrences.ord_last').toLowerCase();
  if (ordinal === 1) return i18nSvc.t('brique.recurrences.ord_1');
  if (ordinal === 2) return i18nSvc.t('brique.recurrences.ord_2');
  if (ordinal === 3) return i18nSvc.t('brique.recurrences.ord_3');
  return i18nSvc.t('brique.recurrences.ord_4');
}

export function joinNaturalFrenchList(items: readonly string[], i18nSvc: I18nContract): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  const conj = i18nSvc.t('brique.recurrences.list_and');
  if (items.length === 2) return `${items[0]} ${conj} ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} ${conj} ${items[items.length - 1]}`;
}

export interface AdvancedSummaryFields {
  readonly occurrencesPerDay?: number;
  readonly byWeeksOfMonth?: readonly (1 | 2 | 3 | 4 | 5)[];
  readonly byWeekDaysMap?: Readonly<Record<string, readonly number[]>>;
  readonly byMonths?: readonly number[];
  readonly businessDaysConfig?: BusinessDaysConfigV2;
}

function parseIntSet(raw: unknown, min: number, max: number): number[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= min && item <= max) {
      set.add(item);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

/** Extrait défensivement les champs avancés v1 depuis `rule` / `facet`. */
export function readAdvancedSummaryFields(
  rawRule: Record<string, unknown>,
  rawFacet: Record<string, unknown>
): AdvancedSummaryFields {
  let occurrencesPerDay: number | undefined;
  if (typeof rawRule.occurrencesPerDay === 'number' && Number.isFinite(rawRule.occurrencesPerDay)) {
    const truncated = Math.trunc(rawRule.occurrencesPerDay);
    if (truncated > 1) occurrencesPerDay = Math.min(12, truncated);
  }

  const weeks = parseIntSet(rawRule.byWeeksOfMonth, 1, 5) as (1 | 2 | 3 | 4 | 5)[];
  const months = parseIntSet(rawRule.byMonths, 1, 12);

  let byWeekDaysMap: Record<string, readonly number[]> | undefined;
  if (isObj(rawRule.byWeekDaysMap)) {
    const out: Record<string, readonly number[]> = {};
    let hasAny = false;
    for (const [k, v] of Object.entries(rawRule.byWeekDaysMap)) {
      const key = k.trim();
      if (!WEEK_KEY_RE.test(key)) continue;
      const days = parseIntSet(v, 1, 7);
      if (days.length === 0) continue;
      out[key] = days;
      hasAny = true;
    }
    if (hasAny) byWeekDaysMap = out;
  }

  let businessDaysConfig: BusinessDaysConfigV2 | undefined;
  const rawBiz = isObj(rawRule.businessDaysConfig)
    ? rawRule.businessDaysConfig
    : isObj(rawFacet.businessDaysConfig)
      ? rawFacet.businessDaysConfig
      : null;
  if (rawBiz) {
    const enabled = typeof rawBiz.enabled === 'boolean' ? rawBiz.enabled : undefined;
    const nonWorkingDays = Array.isArray(rawBiz.nonWorkingDays)
      ? parseIntSet(rawBiz.nonWorkingDays, 1, 7)
      : undefined;
    const holidays = Array.isArray(rawBiz.holidays)
      ? Array.from(
          new Set(
            rawBiz.holidays
              .filter((h): h is string => typeof h === 'string' && ISO_DATE_RE.test(h.trim()))
              .map((h) => h.trim().slice(0, 10) as IsoDateOnly)
          )
        ).sort()
      : undefined;
    if (enabled !== undefined || nonWorkingDays !== undefined || (holidays && holidays.length > 0)) {
      businessDaysConfig = {
        ...(enabled !== undefined ? { enabled } : {}),
        ...(nonWorkingDays !== undefined ? { nonWorkingDays } : {}),
        ...(holidays && holidays.length > 0 ? { holidays } : {}),
      };
    }
  }

  return {
    ...(occurrencesPerDay !== undefined ? { occurrencesPerDay } : {}),
    ...(weeks.length > 0 ? { byWeeksOfMonth: weeks } : {}),
    ...(byWeekDaysMap ? { byWeekDaysMap } : {}),
    ...(months.length > 0 ? { byMonths: months } : {}),
    ...(businessDaysConfig ? { businessDaysConfig } : {}),
  };
}

/** Formate la clause multi-semaines + jours associés (ex. `le 1er lundi et le 3e vendredi`, parité V1 `"M:W"`). */
export function formatWeeksOfMonthClauseFr(
  weeks: readonly (1 | 2 | 3 | 4 | 5)[],
  weekDaysMap: Readonly<Record<string, readonly number[]>> | undefined,
  fallbackWeekdays: readonly number[] | undefined,
  i18nSvc: I18nContract,
  months?: readonly number[]
): string {
  const formatSingleWeek = (w: number, activeDays: readonly number[] | undefined): string => {
    if (activeDays && activeDays.length > 0) {
      const ord = getOrdinalLabel(w, i18nSvc);
      const dayNames = joinNaturalFrenchList(
        activeDays.map((wd) => getWeekdayFullLabel(wd, i18nSvc)),
        i18nSvc
      );
      return i18nSvc.t('brique.recurrences.on_nth_weekday', { ordinal: ord, weekday: dayNames });
    }
    return getWeekOfMonthLabel(w, i18nSvc);
  };
  const validMonths = months
    ? [...months].filter((m) => Number.isInteger(m) && m >= 1 && m <= 12).sort((a, b) => a - b)
    : [];
  const hasMonthKeys =
    validMonths.length > 0 &&
    validMonths.some((m) =>
      weeks.some((w) => {
        const mw = weekDaysMap?.[`${m}:${w}`];
        return Array.isArray(mw) && mw.length > 0;
      })
    );
  if (hasMonthKeys) {
    const perMonth = validMonths.map((m) => {
      const monthLabel = getMonthShortLabel(m, i18nSvc);
      const weekPhrases = weeks.map((w) => {
        const mw = weekDaysMap?.[`${m}:${w}`];
        const fallback = weekDaysMap?.[String(w)];
        const activeDays = mw && mw.length > 0 ? mw : (fallback && fallback.length > 0 ? fallback : fallbackWeekdays);
        return formatSingleWeek(w, activeDays);
      });
      return `${i18nSvc.t('brique.recurrences.summary_in_months', { months: monthLabel })} (${joinNaturalFrenchList(weekPhrases, i18nSvc)})`;
    });
    return joinNaturalFrenchList(perMonth, i18nSvc);
  }
  const segments: string[] = [];
  for (const w of weeks) {
    const mapped = weekDaysMap?.[String(w)];
    const activeDays = mapped && mapped.length > 0 ? mapped : fallbackWeekdays;
    segments.push(formatSingleWeek(w, activeDays));
  }
  return joinNaturalFrenchList(segments, i18nSvc);
}

/** Formate la clause multi-mois courte (ex. `en janv., juin`). */
export function formatMonthsClauseFr(months: readonly number[], i18nSvc: I18nContract): string {
  const sorted = [...months].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b);
  if (sorted.length === 0) return '';
  const labels = sorted.map((m) => getMonthShortLabel(m, i18nSvc));
  return i18nSvc.t('brique.recurrences.summary_in_months', { months: labels.join(', ') });
}

/** Formate la clause multi-occurrences intra-journalières (ex. `3 fois par jour`). */
export function formatOccurrencesPerDayClauseFr(
  occurrencesPerDay: number | undefined,
  i18nSvc: I18nContract
): string {
  if (typeof occurrencesPerDay !== 'number' || !Number.isFinite(occurrencesPerDay)) return '';
  const count = Math.trunc(occurrencesPerDay);
  if (count <= 1) return '';
  return i18nSvc.t('brique.recurrences.summary_per_day', { count: Math.min(12, count) });
}

/** Formate la mention jours ouvrés / hors fériés lorsque applicable. */
export function formatBusinessDaysClauseFr(
  businessDaysOnly: boolean | undefined,
  config: BusinessDaysConfigV2 | undefined,
  i18nSvc: I18nContract
): string {
  const isEnabled =
    businessDaysOnly === true
      ? config?.enabled !== false
      : config?.enabled === true;
  if (!isEnabled) return '';
  const hasHolidays = Boolean(config?.holidays && config.holidays.length > 0);
  if (hasHolidays) {
    return i18nSvc.t('brique.recurrences.summary_business_days_holidays');
  }
  return i18nSvc.t('brique.recurrences.summary_business_days');
}

/** Indique si la règle comporte au moins un champ avancé v1 justifiant le résumé complet. */
export function hasAdvancedSummaryDetails(source: AdvancedSummaryFields): boolean {
  return Boolean(
    (source.occurrencesPerDay && source.occurrencesPerDay > 1) ||
      (source.byWeeksOfMonth && source.byWeeksOfMonth.length > 0) ||
      (source.byMonths && source.byMonths.length > 0) ||
      source.businessDaysConfig?.enabled === true ||
      (source.businessDaysConfig?.holidays && source.businessDaysConfig.holidays.length > 0)
  );
}
