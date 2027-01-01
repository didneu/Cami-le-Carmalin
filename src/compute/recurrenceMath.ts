/**
 * @file src/compute/recurrenceMath.ts
 * @description Sous-module pur d'arithmétique, d'extraction défensive et de limites
 *   de récurrences (`4.1a.3`, zéro DOM, zéro import v1, s'appuie sur `dateTimeMath.ts`).
 */

import type {
  IsoDateOnly,
  JsonObject,
  RecurrenceDurationUnit,
  RecurrenceEndRule,
  RecurrenceOriginKey,
  UUIDv7,
} from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type {
  BusinessDaysConfigV2,
  RecurrenceAnchorKey,
  RecurrenceFrequency,
  RecurrenceNthWeekday,
  RecurrenceRuleSpec,
} from '../contracts/workerQueries.ts';
import {
  addCalendarDays,
  addCalendarMonths,
  daysInMonth,
  parseIsoDateParts,
} from './dateTimeMath.ts';
import {
  normalizeHolidayPresetCountry,
} from './businessDaysHolidays.ts';
import {
  parseCustomAnchorFieldKey,
  readCustomAnchorRawValue,
} from './primaryDateMath.ts';

export { parseCustomAnchorFieldKey, readCustomAnchorRawValue };

export const MAX_OCCURRENCES_PER_SERIES = 400;
export const HARD_MAX_OCCURRENCES_PER_SERIES = 1_000;

const MS_PER_UTC_DAY = 86_400_000;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function formatDateOnly(year: number, month: number, day: number): IsoDateOnly {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toDateOnlyIso(raw: string | null | undefined): IsoDateOnly | null {
  if (typeof raw !== 'string') return null;
  const parts = parseIsoDateParts(raw.trim());
  if (!parts) return null;
  return formatDateOnly(parts.year, parts.month, parts.day);
}

export function diffCalendarDays(fromDateIso: IsoDateOnly, toDateIso: IsoDateOnly): number {
  const a = parseIsoDateParts(fromDateIso);
  const b = parseIsoDateParts(toDateIso);
  if (!a || !b) return 0;
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / MS_PER_UTC_DAY);
}

export function getIsoWeekday(year: number, month1: number, day: number): number {
  const utcDay = new Date(Date.UTC(year, month1 - 1, day)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

/**
 * Résout la N-ième occurrence (`1..4`, ou `-1`/`5` pour la dernière du mois)
 * d'un jour ISO (`1 = lundi .. 7 = dimanche`) dans `(year, month1)`.
 */
export function resolveNthWeekdayInMonth(
  year: number,
  month1: number,
  ordinal: number,
  isoWeekday: number
): IsoDateOnly {
  const firstWd = getIsoWeekday(year, month1, 1);
  const firstMatchingDay = 1 + ((isoWeekday - firstWd + 7) % 7);
  if (ordinal >= 1 && ordinal <= 4) {
    return formatDateOnly(year, month1, firstMatchingDay + (ordinal - 1) * 7);
  }
  const dim = daysInMonth(year, month1);
  const fifthDay = firstMatchingDay + 28;
  const lastDay = fifthDay <= dim ? fifthDay : firstMatchingDay + 21;
  return formatDateOnly(year, month1, lastDay);
}

function parseFrequency(raw: unknown): RecurrenceFrequency | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'daily' || normalized === 'jour') return 'daily';
  if (normalized === 'weekly' || normalized === 'semaine') return 'weekly';
  if (normalized === 'monthly' || normalized === 'mois') return 'monthly';
  if (normalized === 'yearly' || normalized === 'annee' || normalized === 'année') {
    return 'yearly';
  }
  return null;
}

function parseDurationUnit(raw: unknown): RecurrenceDurationUnit | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (
    normalized === 'day' ||
    normalized === 'days' ||
    normalized === 'jour' ||
    normalized === 'jours'
  ) {
    return 'day';
  }
  if (
    normalized === 'week' ||
    normalized === 'weeks' ||
    normalized === 'semaine' ||
    normalized === 'semaines'
  ) {
    return 'week';
  }
  if (normalized === 'month' || normalized === 'months' || normalized === 'mois') {
    return 'month';
  }
  if (
    normalized === 'year' ||
    normalized === 'years' ||
    normalized === 'annee' ||
    normalized === 'annees'
  ) {
    return 'year';
  }
  return null;
}

function parseEndRule(raw: unknown): RecurrenceEndRule | undefined {
  if (!isPlainObject(raw)) return undefined;
  const kind = typeof raw.kind === 'string' ? raw.kind.trim().toLowerCase() : '';
  if (kind === 'none' || kind === '') return { kind: 'none' };

  if (kind === 'date' || kind === 'until_date') {
    const rawDate = raw.untilLocal ?? raw.untilIso ?? raw.until ?? raw.date;
    const untilLocal = toDateOnlyIso(typeof rawDate === 'string' ? rawDate : null);
    if (!untilLocal) return undefined;
    return { kind: 'date', untilLocal };
  }

  if (kind === 'count' || kind === 'max_occurrences') {
    const rawCount = raw.maxOccurrences ?? raw.maxCount ?? raw.count;
    if (typeof rawCount !== 'number' || !Number.isFinite(rawCount)) return undefined;
    return { kind: 'count', maxOccurrences: Math.max(1, Math.trunc(rawCount)) };
  }

  if (kind === 'duration' || kind === 'after_duration') {
    const rawAmount = raw.amount ?? raw.value;
    const unit = parseDurationUnit(raw.unit);
    if (typeof rawAmount !== 'number' || !Number.isFinite(rawAmount) || !unit) {
      return undefined;
    }
    return { kind: 'duration', amount: Math.max(1, Math.trunc(rawAmount)), unit };
  }

  return undefined;
}

function parseWeekdays(raw: unknown): readonly number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const set = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= 7) {
      set.add(item);
    }
  }
  if (set.size === 0) return undefined;
  return Array.from(set).sort((a, b) => a - b);
}

function parseNthWeekday(raw: unknown): RecurrenceNthWeekday | null {
  if (!isPlainObject(raw)) return null;
  const ordinal = raw.ordinal;
  const weekday = raw.weekday;
  if (typeof ordinal !== 'number' || !Number.isInteger(ordinal)) return null;
  if (typeof weekday !== 'number' || !Number.isInteger(weekday)) return null;
  if (weekday < 1 || weekday > 7) return null;
  if (ordinal !== -1 && (ordinal < 1 || ordinal > 5)) return null;
  return { ordinal, weekday };
}

function parseExcludedDates(...sources: unknown[]): readonly IsoDateOnly[] | undefined {
  const set = new Set<IsoDateOnly>();
  for (const src of sources) {
    if (!Array.isArray(src)) continue;
    for (const item of src) {
      const iso = toDateOnlyIso(typeof item === 'string' ? item : null);
      if (iso) set.add(iso);
    }
  }
  if (set.size === 0) return undefined;
  return Array.from(set).sort();
}

/** Vue minimale d'un enregistrement requise pour résoudre l'ancre de récurrence. */
export type RecurrenceAnchorRecordLike = Partial<
  Pick<CanonicalRecord, 'dueLocal' | 'startLocal' | 'endLocal' | 'facets'>
>;

/**
 * Résout de manière stricte et partagée la date de base (`YYYY-MM-DD`) d'une série récurrente
 * alignée sur la date principale du Carnet (`primaryDateMath.ts`, zéro repli silencieux) :
 * - `'start'` (défaut unique) : `startLocal` ;
 * - `'due'` : `dueLocal` ;
 * - `'end'` : `endLocal` ;
 * - `'custom:<key>'` : lecture défensive dans `record.facets.custom[key]` / `customFields` / `facets[key]`.
 */
export function resolveRecurrenceAnchorIso(
  record: RecurrenceAnchorRecordLike | null | undefined,
  anchor?: RecurrenceAnchorKey
): IsoDateOnly | null {
  if (!isPlainObject(record)) return null;
  const effectiveAnchor = anchor ?? 'start';
  const customKey = parseCustomAnchorFieldKey(effectiveAnchor);
  if (customKey) {
    return toDateOnlyIso(readCustomAnchorRawValue(record, customKey));
  }
  if (effectiveAnchor === 'due') {
    return toDateOnlyIso(record.dueLocal);
  }
  if (effectiveAnchor === 'end') {
    return toDateOnlyIso(record.endLocal);
  }
  return toDateOnlyIso(record.startLocal);
}

function parseAnchor(raw: unknown): RecurrenceAnchorKey | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed === 'due' || trimmed === 'start' || trimmed === 'end') {
    return trimmed;
  }
  const customKey = parseCustomAnchorFieldKey(trimmed);
  if (customKey) {
    return `custom:${customKey}`;
  }
  return undefined;
}

/** Construit la clé canonique déterministe d'idempotence `${seriesRecordId}|${originDate}|${occIdx}`. */
export function buildRecurrenceOriginKey(
  seriesRecordId: UUIDv7,
  originDate: string,
  occIdx: number
): RecurrenceOriginKey {
  const safeIdx = Number.isFinite(occIdx) ? Math.max(0, Math.trunc(occIdx)) : 0;
  const normalizedDate = toDateOnlyIso(originDate) ?? originDate.trim();
  return `${seriesRecordId}|${normalizedDate}|${safeIdx}`;
}

export const MIN_OCCURRENCES_PER_DAY = 1;
export const MAX_OCCURRENCES_PER_DAY = 12;

const WEEK_KEY_RE = /^(?:(0?[1-9]|1[0-2]):)?(0?[1-5])$/;

function parseOccurrencesPerDay(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  const truncated = Math.trunc(raw);
  if (truncated <= MIN_OCCURRENCES_PER_DAY) return undefined;
  return Math.min(MAX_OCCURRENCES_PER_DAY, truncated);
}

function parseWeeksOfMonth(raw: unknown): readonly (1 | 2 | 3 | 4 | 5)[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const set = new Set<1 | 2 | 3 | 4 | 5>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= 5) {
      set.add(item as 1 | 2 | 3 | 4 | 5);
    }
  }
  if (set.size === 0) return undefined;
  return Array.from(set).sort((a, b) => a - b);
}

/**
 * Normalise une clé `byWeekDaysMap` en préservant le format `"M:W"` (`1..12:1..5`)
 * ou `"W"` (`1..5`), sans jamais écraser la composante mois (`C1-11`).
 */
export function normalizeWeekDaysMapKey(rawKey: string): string | null {
  const match = WEEK_KEY_RE.exec(rawKey.trim());
  if (!match) return null;
  const weekNum = Number.parseInt(match[2], 10);
  if (match[1] !== undefined) {
    const monthNum = Number.parseInt(match[1], 10);
    return `${monthNum}:${weekNum}`;
  }
  return String(weekNum);
}

/**
 * Normalise défensivement `byWeekDaysMap` en préservant les clés `"M:W"` (`month:week`)
 * et en triant/dédupliquant les jours ISO `1..7` (`C1-11`).
 */
export function normalizeWeekDaysMap(
  raw: unknown
): Readonly<Record<string, readonly number[]>> | undefined {
  if (!isPlainObject(raw)) return undefined;
  const merged = new Map<string, Set<number>>();
  for (const [key, value] of Object.entries(raw)) {
    const normalizedKey = normalizeWeekDaysMapKey(key);
    if (!normalizedKey) continue;
    const days = parseWeekdays(value);
    if (!days) continue;
    let bucket = merged.get(normalizedKey);
    if (!bucket) {
      bucket = new Set<number>();
      merged.set(normalizedKey, bucket);
    }
    for (const wd of days) bucket.add(wd);
  }
  if (merged.size === 0) return undefined;
  const result: Record<string, readonly number[]> = {};
  for (const [k, set] of merged.entries()) {
    result[k] = Array.from(set).sort((a, b) => a - b);
  }
  return result;
}

function parseWeekDaysMap(
  raw: unknown
): Readonly<Record<string, readonly number[]>> | undefined {
  return normalizeWeekDaysMap(raw);
}

function parseMonths(raw: unknown): readonly number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const set = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= 12) {
      set.add(item);
    }
  }
  if (set.size === 0) return undefined;
  return Array.from(set).sort((a, b) => a - b);
}

function parseBusinessDaysConfig(raw: unknown): BusinessDaysConfigV2 | undefined {
  if (!isPlainObject(raw)) return undefined;
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : undefined;
  let nonWorkingDays: readonly number[] | undefined;
  if (Array.isArray(raw.nonWorkingDays)) {
    const set = new Set<number>();
    for (const item of raw.nonWorkingDays) {
      if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= 7) {
        set.add(item);
      }
    }
    nonWorkingDays = Array.from(set).sort((a, b) => a - b);
  }
  const holidays = parseExcludedDates(raw.holidays);
  const leaveDates = parseExcludedDates(raw.leaveDates);
  const holidayPresetCountry =
    raw.holidayPresetCountry === null
      ? null
      : normalizeHolidayPresetCountry(raw.holidayPresetCountry) ?? undefined;
  if (
    enabled === undefined &&
    nonWorkingDays === undefined &&
    holidays === undefined &&
    leaveDates === undefined &&
    holidayPresetCountry === undefined
  ) {
    return undefined;
  }
  return {
    ...(enabled !== undefined ? { enabled } : {}),
    ...(nonWorkingDays !== undefined ? { nonWorkingDays } : {}),
    ...(holidays ? { holidays } : {}),
    ...(leaveDates ? { leaveDates } : {}),
    ...(holidayPresetCountry !== undefined ? { holidayPresetCountry } : {}),
  };
}

/**
 * Lit défensivement la règle de récurrence depuis `record.facets.recurrences`.
 * Tolère les anciens formats partiels et rejette sans exception les règles corrompues.
 */
export function extractRecurrenceRule(record: CanonicalRecord): RecurrenceRuleSpec | null {
  if (!isPlainObject(record) || !isPlainObject(record.facets)) return null;
  const facet = record.facets.recurrences as JsonObject | undefined;
  if (!isPlainObject(facet)) return null;
  if (facet.enabled === false || facet.isRecurring === false) return null;

  const rawRule = isPlainObject(facet.rule) ? facet.rule : facet;
  const frequency = parseFrequency(rawRule.frequency ?? rawRule.unit);
  if (!frequency) return null;

  let interval = 1;
  if (rawRule.interval !== undefined && rawRule.interval !== null) {
    if (typeof rawRule.interval !== 'number' || !Number.isFinite(rawRule.interval)) {
      return null;
    }
    const truncated = Math.trunc(rawRule.interval);
    if (truncated < 1) return null;
    interval = truncated;
  }

  const byWeekdays = parseWeekdays(rawRule.byWeekdays ?? rawRule.daysOfWeek);
  let byMonthDay: number | null | undefined;
  if (rawRule.byMonthDay !== undefined && rawRule.byMonthDay !== null) {
    if (
      typeof rawRule.byMonthDay === 'number' &&
      Number.isInteger(rawRule.byMonthDay) &&
      rawRule.byMonthDay >= 1 &&
      rawRule.byMonthDay <= 31
    ) {
      byMonthDay = rawRule.byMonthDay;
    }
  }

  const nthWeekday = parseNthWeekday(rawRule.nthWeekday);
  const endRule = parseEndRule(rawRule.endRule ?? facet.endRule);
  const excludedOriginDates = parseExcludedDates(
    rawRule.excludedOriginDates,
    facet.excludedOriginDates
  );

  let maxWindowOccurrences: number | undefined;
  const rawMax = rawRule.maxWindowOccurrences;
  if (typeof rawMax === 'number' && Number.isFinite(rawMax) && Math.trunc(rawMax) >= 1) {
    maxWindowOccurrences = Math.min(HARD_MAX_OCCURRENCES_PER_SERIES, Math.trunc(rawMax));
  }

  const anchor = parseAnchor(rawRule.anchor ?? facet.anchor);
  const businessDaysOnly = rawRule.businessDaysOnly === true ? true : undefined;
  const businessDaysConfig = parseBusinessDaysConfig(
    rawRule.businessDaysConfig ?? facet.businessDaysConfig
  );
  const occurrencesPerDay = parseOccurrencesPerDay(rawRule.occurrencesPerDay);
  const byWeeksOfMonth = parseWeeksOfMonth(rawRule.byWeeksOfMonth);
  const byWeekDaysMap = parseWeekDaysMap(rawRule.byWeekDaysMap);
  const byMonths = parseMonths(rawRule.byMonths);

  return {
    frequency,
    interval,
    ...(byWeekdays ? { byWeekdays } : {}),
    ...(byMonthDay !== undefined ? { byMonthDay } : {}),
    ...(nthWeekday ? { nthWeekday } : {}),
    ...(anchor ? { anchor } : {}),
    ...(businessDaysOnly ? { businessDaysOnly } : {}),
    ...(businessDaysConfig ? { businessDaysConfig } : {}),
    ...(occurrencesPerDay !== undefined ? { occurrencesPerDay } : {}),
    ...(byWeeksOfMonth ? { byWeeksOfMonth } : {}),
    ...(byWeekDaysMap ? { byWeekDaysMap } : {}),
    ...(byMonths ? { byMonths } : {}),
    ...(endRule ? { endRule } : {}),
    ...(excludedOriginDates ? { excludedOriginDates } : {}),
    ...(maxWindowOccurrences !== undefined ? { maxWindowOccurrences } : {}),
  };
}

/** Calcule la date limite inclusive (`YYYY-MM-DD`) issue de `endRule`, ou `null` sans borne calendaire. */
export function computeRecurrenceEndDateIso(
  startDateIso: IsoDateOnly,
  endRule?: RecurrenceEndRule
): IsoDateOnly | null {
  if (!endRule || endRule.kind === 'none' || endRule.kind === 'count') {
    return null;
  }
  if (endRule.kind === 'date') {
    return toDateOnlyIso(endRule.untilLocal);
  }
  if (endRule.kind === 'duration') {
    if (!Number.isFinite(endRule.amount)) return null;
    const amount = Math.max(1, Math.trunc(endRule.amount));
    if (endRule.unit === 'day') return addCalendarDays(startDateIso, amount);
    if (endRule.unit === 'week') return addCalendarDays(startDateIso, amount * 7);
    if (endRule.unit === 'month') return addCalendarMonths(startDateIso, amount);
    if (endRule.unit === 'year') return addCalendarMonths(startDateIso, amount * 12);
  }
  return null;
}
