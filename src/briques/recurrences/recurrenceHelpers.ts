/**
 * @file src/briques/recurrences/recurrenceHelpers.ts
 * @description Helpers purs, validation, sérialisation compatible `recurrenceEngine.ts`
 *   (4 modes de fin V2 : `never` / `until_date` / `max_count` / `duration`), badge SVG et
 *   résumé en français naturel via `src/i18n/recurrenceSummary.ts`.
 */

import type {
  IsoDateOnly,
  JsonObject,
  JsonValue,
  RecurrenceDurationUnit,
  RecurrenceEndRule,
} from '../../contracts/core.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import type { BusinessDaysConfigV2, RecurrenceAnchorKey, RecurrenceFrequency } from '../../contracts/workerQueries.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { extractRecurrenceRule } from '../../compute/recurrenceEngine.ts';
import {
  MAX_OCCURRENCES_PER_DAY,
  MIN_OCCURRENCES_PER_DAY,
  parseCustomAnchorFieldKey,
  resolveRecurrenceAnchorIso,
  type RecurrenceAnchorRecordLike,
} from '../../compute/recurrenceMath.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { formatRecurrenceHumanSummary } from '../../i18n/recurrenceSummary.ts';
import { createRecurrenceIconSvg } from '../../theme/icons.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';

export const MAX_RECURRENCE_INTERVAL = 365;
export const MAX_RECURRENCE_COUNT = 999;
export { MAX_OCCURRENCES_PER_DAY, MIN_OCCURRENCES_PER_DAY };

export type RecurrenceEndMode = 'never' | 'until_date' | 'max_count' | 'duration';
export type RecurrenceAnchor = RecurrenceAnchorKey;
export type RecurrenceMonthlyMode = 'month_day' | 'nth_weekday' | 'multi_weeks';
export type RecurrenceYearlyMode = 'month_day' | 'multi_weeks';
export type WeekOfMonthNumber = 1 | 2 | 3 | 4 | 5;

export interface RecurrenceEditorRule {
  readonly frequency: RecurrenceFrequency;
  readonly interval: number;
  readonly occurrencesPerDay: number;
  readonly byWeekdays: readonly number[];
  readonly monthlyMode: RecurrenceMonthlyMode;
  readonly byMonthDay: number;
  readonly nthOrdinal: number;
  readonly nthWeekday: number;
  readonly byWeeksOfMonth: readonly WeekOfMonthNumber[];
  readonly byWeekDaysMap: Readonly<Record<string, readonly number[]>>;
  readonly byMonths: readonly number[];
  readonly yearlyMode: RecurrenceYearlyMode;
  readonly anchor: RecurrenceAnchor;
  readonly businessDaysOnly: boolean;
  readonly endMode: RecurrenceEndMode;
  readonly untilDate: IsoDateOnly;
  readonly maxCount: number;
  readonly durationAmount: number;
  readonly durationUnit: RecurrenceDurationUnit;
}

export type RecurrenceDraft = RecurrenceEditorRule;

export interface RecurrenceValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly endRule?: RecurrenceEndRule;
}

export interface RecurrenceFacetChange {
  readonly briqueId: 'recurrences';
  readonly facetKey: 'recurrences';
  readonly value: JsonObject | null;
  readonly rule: RecurrenceEditorRule;
  readonly facet: JsonObject | null;
}

export interface RecurrenceBadgeOptions {
  readonly sizePx?: number;
  readonly className?: string;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
}

export const WEEKS_OF_MONTH: readonly WeekOfMonthNumber[] = [1, 2, 3, 4, 5];
export const MONTHS_OF_YEAR: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const FREQUENCIES: readonly RecurrenceFrequency[] = ['daily', 'weekly', 'monthly', 'yearly'];
export const DURATION_UNITS: readonly RecurrenceDurationUnit[] = ['day', 'week', 'month', 'year'];
export const ISO_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];
export const ORDINALS: readonly number[] = [1, 2, 3, 4, -1];
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isPlainObj(v: unknown): v is Record<string, JsonValue> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isValidIsoDate(raw: string): boolean {
  if (!ISO_DATE_RE.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function normalizeWeekdayIso(day: number): number | null {
  if (!Number.isInteger(day)) return null;
  if (day === 0) return 7;
  return day >= 1 && day <= 7 ? day : null;
}

function normalizeRawAnchor(raw: unknown): RecurrenceAnchor {
  if (typeof raw !== 'string') return 'start';
  const trimmed = raw.trim();
  if (trimmed === 'start' || trimmed === 'end' || trimmed === 'due') return trimmed;
  const customKey = parseCustomAnchorFieldKey(trimmed);
  if (customKey) return `custom:${customKey}`;
  return 'start';
}

function defaultRule(startDateIso: string): RecurrenceEditorRule {
  const day = ISO_DATE_RE.test(startDateIso) ? Number(startDateIso.slice(8, 10)) : 1;
  let weekday = 1;
  if (isValidIsoDate(startDateIso)) {
    const [y, m, d] = startDateIso.split('-').map(Number);
    const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    weekday = utcDay === 0 ? 7 : utcDay;
  }
  return {
    frequency: 'weekly',
    interval: 1,
    occurrencesPerDay: 1,
    byWeekdays: [weekday],
    monthlyMode: 'month_day',
    byMonthDay: day >= 1 && day <= 31 ? day : 1,
    nthOrdinal: 1,
    nthWeekday: weekday,
    byWeeksOfMonth: [],
    byWeekDaysMap: {},
    byMonths: [],
    yearlyMode: 'month_day',
    anchor: 'start',
    businessDaysOnly: false,
    endMode: 'never',
    untilDate: '',
    maxCount: 10,
    durationAmount: 3,
    durationUnit: 'month',
  };
}

export function cloneRecurrenceRule(rule: RecurrenceEditorRule): RecurrenceEditorRule {
  const nextMap: Record<string, readonly number[]> = {};
  for (const [k, days] of Object.entries(rule.byWeekDaysMap)) {
    nextMap[k] = [...days];
  }
  return {
    ...rule,
    byWeekdays: [...rule.byWeekdays],
    byWeeksOfMonth: [...rule.byWeeksOfMonth],
    byWeekDaysMap: nextMap,
    byMonths: [...rule.byMonths],
  };
}

const MONTH_WEEK_KEY_RE = /^([1-9]|1[0-2]):([1-5])$/;

function normalizeDayList(src: readonly number[] | undefined): number[] {
  if (!src) return [];
  return Array.from(
    new Set(src.map(normalizeWeekdayIso).filter((d): d is number => d !== null))
  ).sort((a, b) => a - b);
}

function normalizeWeekMap(
  weeks: readonly WeekOfMonthNumber[],
  rawMap: Readonly<Record<string, readonly number[]>> | undefined,
  fallbackDays: readonly number[]
): Record<string, readonly number[]> {
  const out: Record<string, readonly number[]> = {};
  let hasMwKeys = false;
  if (rawMap) {
    for (const [k, rawDays] of Object.entries(rawMap)) {
      if (!MONTH_WEEK_KEY_RE.test(k)) continue;
      const valid = normalizeDayList(rawDays);
      if (valid.length > 0) {
        out[k] = valid;
        hasMwKeys = true;
      }
    }
  }
  for (const w of weeks) {
    const rawForWeek = rawMap?.[String(w)];
    const valid = normalizeDayList(rawForWeek ?? (hasMwKeys ? undefined : fallbackDays));
    if (valid.length > 0) out[String(w)] = valid;
  }
  return out;
}

export function readStartDateIso(
  record: RecurrenceAnchorRecordLike | null | undefined,
  anchor: RecurrenceAnchor = 'start'
): string {
  return resolveRecurrenceAnchorIso(record, anchor) ?? '';
}

/** Indique si la fiche porte déjà une règle de récurrence active. */
export function hasActiveRecurrenceRule(
  record: Pick<CanonicalRecord, 'facets'> | null | undefined
): boolean {
  if (!record) return false;
  return extractRecurrenceRule(record as CanonicalRecord) !== null;
}

/** Convertit un élément existant en modèle d'éditeur typé. */
export function readRecurrenceEditorRule(
  record: RecurrenceAnchorRecordLike | null | undefined
): RecurrenceEditorRule {
  const facet = record?.facets?.recurrences;
  const rawRule = isPlainObj(facet) && isPlainObj(facet.rule) ? facet.rule : facet;
  const anchor = isPlainObj(rawRule) ? normalizeRawAnchor(rawRule.anchor) : 'start';
  const startIso = readStartDateIso(record, anchor);
  const base = defaultRule(startIso);
  if (!record) return base;
  const parsed = extractRecurrenceRule(record as CanonicalRecord);
  if (!parsed) return base;
  let endMode: RecurrenceEndMode = 'never';
  let untilDate = '';
  let maxCount = 10;
  let durationAmount = 3;
  let durationUnit: RecurrenceDurationUnit = 'month';
  if (parsed.endRule?.kind === 'date') {
    endMode = 'until_date';
    untilDate = parsed.endRule.untilLocal;
  } else if (parsed.endRule?.kind === 'count') {
    endMode = 'max_count';
    maxCount = Math.min(MAX_RECURRENCE_COUNT, Math.max(1, parsed.endRule.maxOccurrences));
  } else if (parsed.endRule?.kind === 'duration') {
    endMode = 'duration';
    durationAmount = Math.min(MAX_RECURRENCE_COUNT, Math.max(1, parsed.endRule.amount));
    durationUnit = parsed.endRule.unit;
  }
  const businessDaysOnly = isPlainObj(rawRule) && rawRule.businessDaysOnly === true;
  const occurrencesPerDay = parsed.occurrencesPerDay
    ? Math.min(MAX_OCCURRENCES_PER_DAY, Math.max(1, Math.trunc(parsed.occurrencesPerDay)))
    : 1;
  const byWeeksOfMonth: readonly WeekOfMonthNumber[] = parsed.byWeeksOfMonth
    ? [...parsed.byWeeksOfMonth]
    : [];
  const fallbackDays = parsed.byWeekdays ? [...parsed.byWeekdays] : base.byWeekdays;
  const hasMwKeys = Boolean(parsed.byWeekDaysMap && Object.keys(parsed.byWeekDaysMap).some((k) => MONTH_WEEK_KEY_RE.test(k)));
  const byWeekDaysMap = byWeeksOfMonth.length > 0 || hasMwKeys
    ? normalizeWeekMap(byWeeksOfMonth, parsed.byWeekDaysMap, fallbackDays)
    : {};
  const byMonths = parsed.byMonths ? [...parsed.byMonths] : [];
  const monthlyMode: RecurrenceMonthlyMode = byWeeksOfMonth.length > 0
    ? 'multi_weeks'
    : (parsed.nthWeekday ? 'nth_weekday' : 'month_day');
  const yearlyMode: RecurrenceYearlyMode = byWeeksOfMonth.length > 0 ? 'multi_weeks' : 'month_day';
  return {
    frequency: parsed.frequency,
    interval: Math.min(MAX_RECURRENCE_INTERVAL, Math.max(1, parsed.interval)),
    occurrencesPerDay,
    byWeekdays: fallbackDays,
    monthlyMode,
    byMonthDay: parsed.byMonthDay ?? base.byMonthDay,
    nthOrdinal: parsed.nthWeekday?.ordinal ?? 1,
    nthWeekday: parsed.nthWeekday?.weekday ?? base.nthWeekday,
    byWeeksOfMonth,
    byWeekDaysMap,
    byMonths,
    yearlyMode,
    anchor: parsed.anchor ?? anchor,
    businessDaysOnly,
    endMode,
    untilDate,
    maxCount,
    durationAmount,
    durationUnit,
  };
}

function buildEndRuleFromDraft(draft: RecurrenceEditorRule): RecurrenceEndRule {
  if (draft.endMode === 'until_date') {
    return { kind: 'date', untilLocal: draft.untilDate.trim() };
  }
  if (draft.endMode === 'max_count') {
    return { kind: 'count', maxOccurrences: Math.trunc(draft.maxCount) };
  }
  if (draft.endMode === 'duration') {
    return {
      kind: 'duration',
      amount: Math.max(1, Math.trunc(draft.durationAmount)),
      unit: draft.durationUnit,
    };
  }
  return { kind: 'none' };
}

/** Valide strictement une règle avant persistance (`anchor`, `interval`, `maxCount`, `untilDate`, `duration`, `weekly`). */
export function validateRecurrenceRuleDraft(
  draft: RecurrenceEditorRule,
  startDateIso = '',
  i18nSvc: I18nContract = defaultI18n
): RecurrenceValidationResult {
  const errors: string[] = [];
  if (!isValidIsoDate(startDateIso.trim())) {
    errors.push(i18nSvc.t('brique.recurrences.error_anchor_required'));
  }
  if (!FREQUENCIES.includes(draft.frequency)) {
    errors.push(i18nSvc.t('brique.recurrences.error_frequency'));
  }
  if (
    typeof draft.interval !== 'number' ||
    !Number.isInteger(draft.interval) ||
    draft.interval < 1 ||
    draft.interval > MAX_RECURRENCE_INTERVAL
  ) {
    errors.push(i18nSvc.t('brique.recurrences.error_interval', { max: MAX_RECURRENCE_INTERVAL }));
  }
  if (
    typeof draft.occurrencesPerDay !== 'number' ||
    !Number.isInteger(draft.occurrencesPerDay) ||
    draft.occurrencesPerDay < MIN_OCCURRENCES_PER_DAY ||
    draft.occurrencesPerDay > MAX_OCCURRENCES_PER_DAY
  ) {
    errors.push(i18nSvc.t('brique.recurrences.error_occurrences_per_day', { max: MAX_OCCURRENCES_PER_DAY }));
  }
  if (draft.frequency === 'weekly') {
    const validDays = draft.byWeekdays.map(normalizeWeekdayIso).filter((d): d is number => d !== null);
    if (validDays.length === 0) errors.push(i18nSvc.t('brique.recurrences.error_weekdays'));
  }
  const validateMultiWeeks = (months?: readonly number[]): void => {
    const validWeeks = draft.byWeeksOfMonth.filter((w) => Number.isInteger(w) && w >= 1 && w <= 5);
    if (validWeeks.length === 0) {
      errors.push(i18nSvc.t('brique.recurrences.error_weeks_of_month'));
      return;
    }
    const validMonths = months?.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12) ?? [];
    const hasMissingDay = validWeeks.some((w) => {
      if (normalizeDayList(draft.byWeekDaysMap[String(w)]).length > 0) return false;
      if (validMonths.length > 0) {
        return validMonths.some((m) => normalizeDayList(draft.byWeekDaysMap[`${m}:${w}`]).length === 0);
      }
      return true;
    });
    if (hasMissingDay) errors.push(i18nSvc.t('brique.recurrences.error_weekdays'));
  };
  if (draft.frequency === 'monthly') {
    if (draft.monthlyMode === 'month_day') {
      if (!Number.isInteger(draft.byMonthDay) || draft.byMonthDay < 1 || draft.byMonthDay > 31) {
        errors.push(i18nSvc.t('brique.recurrences.error_month_day'));
      }
    } else if (draft.monthlyMode === 'multi_weeks') {
      validateMultiWeeks();
    }
  }
  if (draft.frequency === 'yearly') {
    if (draft.byMonths.some((m) => !Number.isInteger(m) || m < 1 || m > 12)) {
      errors.push(i18nSvc.t('brique.recurrences.error_months'));
    }
    if (draft.yearlyMode === 'multi_weeks') {
      validateMultiWeeks(draft.byMonths);
    } else if (draft.byMonths.length > 0 && (!Number.isInteger(draft.byMonthDay) || draft.byMonthDay < 1 || draft.byMonthDay > 31)) {
      errors.push(i18nSvc.t('brique.recurrences.error_month_day'));
    }
  }
  let endRule: RecurrenceEndRule = { kind: 'none' };
  if (draft.endMode === 'until_date') {
    const trimmed = draft.untilDate.trim();
    if (!isValidIsoDate(trimmed)) {
      errors.push(i18nSvc.t('brique.recurrences.error_until_invalid'));
    } else if (startDateIso && isValidIsoDate(startDateIso) && trimmed < startDateIso) {
      errors.push(i18nSvc.t('brique.recurrences.error_until_before_start'));
    } else {
      endRule = { kind: 'date', untilLocal: trimmed };
    }
  } else if (draft.endMode === 'max_count') {
    if (
      typeof draft.maxCount !== 'number' ||
      !Number.isInteger(draft.maxCount) ||
      draft.maxCount < 1 ||
      draft.maxCount > MAX_RECURRENCE_COUNT
    ) {
      errors.push(i18nSvc.t('brique.recurrences.error_max_count', { max: MAX_RECURRENCE_COUNT }));
    } else {
      endRule = { kind: 'count', maxOccurrences: draft.maxCount };
    }
  } else if (draft.endMode === 'duration') {
    if (
      typeof draft.durationAmount !== 'number' ||
      !Number.isInteger(draft.durationAmount) ||
      draft.durationAmount < 1 ||
      draft.durationAmount > MAX_RECURRENCE_COUNT ||
      !DURATION_UNITS.includes(draft.durationUnit)
    ) {
      errors.push(i18nSvc.t('brique.recurrences.error_duration_amount', { max: MAX_RECURRENCE_COUNT }));
    } else {
      endRule = { kind: 'duration', amount: draft.durationAmount, unit: draft.durationUnit };
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, errors: [], endRule };
}

/** Sérialise un brouillon validé en facette `records.facets.recurrences` compatible `recurrenceEngine.ts`. */
export function toCanonicalRecurrenceFacet(
  draft: RecurrenceEditorRule,
  existingFacet?: JsonValue
): JsonObject {
  const base: JsonObject = isPlainObj(existingFacet) ? { ...existingFacet } : {};
  const existingRule = isPlainObj(base.rule) ? base.rule : null;
  const endRule = buildEndRuleFromDraft(draft);
  const ruleObj: JsonObject = {
    frequency: draft.frequency,
    interval: Math.trunc(draft.interval),
    anchor: draft.anchor,
    businessDaysOnly: draft.businessDaysOnly,
    endRule: endRule as unknown as JsonObject,
  };
  if (existingRule) {
    for (const k of ['businessDaysConfig', 'excludedOriginDates', 'maxWindowOccurrences'] as const) {
      if (existingRule[k] !== undefined) ruleObj[k] = existingRule[k];
    }
  }
  const perDay = Math.trunc(draft.occurrencesPerDay);
  if (perDay > 1) ruleObj.occurrencesPerDay = Math.min(MAX_OCCURRENCES_PER_DAY, perDay);
  const applyMultiWeeks = (): void => {
    const weeks = Array.from(
      new Set(draft.byWeeksOfMonth.filter((w): w is WeekOfMonthNumber => Number.isInteger(w) && w >= 1 && w <= 5))
    ).sort((a, b) => a - b);
    const mapOut: JsonObject = {};
    for (const [k, rawDays] of Object.entries(draft.byWeekDaysMap)) {
      if (!MONTH_WEEK_KEY_RE.test(k)) continue;
      const days = normalizeDayList(rawDays);
      if (days.length > 0) mapOut[k] = days;
    }
    if (weeks.length > 0) {
      ruleObj.byWeeksOfMonth = weeks;
      for (const w of weeks) {
        const days = normalizeDayList(draft.byWeekDaysMap[String(w)]);
        if (days.length > 0) mapOut[String(w)] = days;
      }
    }
    if (Object.keys(mapOut).length > 0) ruleObj.byWeekDaysMap = mapOut;
  };
  if (draft.frequency === 'weekly') {
    ruleObj.byWeekdays = Array.from(
      new Set(draft.byWeekdays.map(normalizeWeekdayIso).filter((d): d is number => d !== null))
    ).sort((a, b) => a - b);
  }
  if (draft.frequency === 'monthly') {
    if (draft.monthlyMode === 'nth_weekday') {
      ruleObj.nthWeekday = {
        ordinal: draft.nthOrdinal,
        weekday: normalizeWeekdayIso(draft.nthWeekday) ?? 1,
      };
    } else if (draft.monthlyMode === 'multi_weeks') {
      applyMultiWeeks();
    } else {
      ruleObj.byMonthDay = Math.trunc(draft.byMonthDay);
    }
  }
  if (draft.frequency === 'yearly') {
    const months = Array.from(
      new Set(draft.byMonths.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))
    ).sort((a, b) => a - b);
    if (months.length > 0) ruleObj.byMonths = months;
    if (draft.yearlyMode === 'multi_weeks') {
      applyMultiWeeks();
    } else if (months.length > 0) {
      ruleObj.byMonthDay = Math.trunc(draft.byMonthDay);
    }
  }
  return { ...base, enabled: true, rule: ruleObj };
}

/** Construit une facette explicitement désactivée en préservant les clés existantes (Pass-Through SQLite). */
export function buildDisabledRecurrenceFacet(prevFacet?: unknown): JsonObject {
  const base: JsonObject = isPlainObj(prevFacet) ? { ...prevFacet } : {};
  return { ...base, enabled: false };
}

/** Fabrique DOM pure du badge vectoriel (`#cami-ico-recurrence` ou `#cami-ico-recurrence-exception`). */
export function createRecurrenceBadgeElement(
  record: Pick<CanonicalRecord, 'facets' | 'recurrenceOriginKey'>,
  opts: RecurrenceBadgeOptions = {}
): HTMLElement | null {
  const facet = record.facets?.recurrences;
  const isException = isPlainObj(facet) && facet.isException === true;
  const hasRule = extractRecurrenceRule(record as CanonicalRecord) !== null;
  const isMaterialized =
    (isPlainObj(facet) && typeof facet.parentSeriesId === 'string') ||
    (typeof record.recurrenceOriginKey === 'string' && record.recurrenceOriginKey.length > 0);
  if (!isException && !hasRule && !isMaterialized) return null;
  const doc = resolveDoc(opts.doc, 'createRecurrenceBadgeElement');
  const i18nSvc = opts.i18n ?? defaultI18n;
  const label = i18nSvc.t(isException ? 'badge.recurrence_exception' : 'badge.recurrence_standard');
  const extra = opts.className ? ` ${opts.className}` : '';
  const badge = mkEl(doc, 'span', `cami-badge cami-badge--recurrence cami-brique-recurrence-badge${extra}`);
  badge.setAttribute('data-recurrence-state', isException ? 'exception' : 'series');
  badge.setAttribute('title', label);
  badge.setAttribute('aria-label', label);
  badge.appendChild(createRecurrenceIconSvg(isException, { sizePx: opts.sizePx ?? 16, ariaLabel: label, title: label, doc }));
  return badge;
}


/** Résumé clair en français naturel (partagé avec `listViewRowDetails` et `elementEditorSections`). */
export function summarizeRecurrenceRule(
  rule: RecurrenceEditorRule,
  i18nSvc: I18nContract,
  anchorDateIso?: string | null,
  enabled = true,
  businessDaysConfig?: BusinessDaysConfigV2
): string {
  if (!enabled) {
    return i18nSvc.t('brique.recurrences.summary_none');
  }
  const safeInterval = Number.isFinite(rule.interval) && rule.interval >= 1 ? Math.trunc(rule.interval) : 1;
  const safePerDay = Number.isFinite(rule.occurrencesPerDay) && rule.occurrencesPerDay > 1
    ? Math.min(MAX_OCCURRENCES_PER_DAY, Math.trunc(rule.occurrencesPerDay))
    : undefined;
  const isMultiWeeks =
    (rule.frequency === 'monthly' && rule.monthlyMode === 'multi_weeks') ||
    (rule.frequency === 'yearly' && rule.yearlyMode === 'multi_weeks');
  return formatRecurrenceHumanSummary(
    {
      enabled: true,
      frequency: rule.frequency,
      interval: safeInterval,
      ...(safePerDay ? { occurrencesPerDay: safePerDay } : {}),
      ...(rule.frequency === 'weekly' ? { byWeekdays: rule.byWeekdays } : {}),
      ...(rule.frequency === 'monthly' && rule.monthlyMode === 'month_day' ? { byMonthDay: rule.byMonthDay } : {}),
      ...(rule.frequency === 'monthly' && rule.monthlyMode === 'nth_weekday'
        ? { nthWeekday: { ordinal: rule.nthOrdinal, weekday: rule.nthWeekday } }
        : {}),
      ...(isMultiWeeks && rule.byWeeksOfMonth.length > 0
        ? { byWeeksOfMonth: rule.byWeeksOfMonth, byWeekDaysMap: rule.byWeekDaysMap }
        : {}),
      ...(rule.frequency === 'yearly' && rule.byMonths.length > 0 ? { byMonths: rule.byMonths } : {}),
      ...(rule.frequency === 'yearly' && rule.yearlyMode === 'month_day' && rule.byMonths.length > 0
        ? { byMonthDay: rule.byMonthDay }
        : {}),
      anchor: rule.anchor,
      businessDaysOnly: rule.businessDaysOnly,
      ...(businessDaysConfig ? { businessDaysConfig } : {}),
      endRule: buildEndRuleFromDraft(rule),
    },
    i18nSvc,
    anchorDateIso
  );
}
