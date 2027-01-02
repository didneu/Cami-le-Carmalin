/**
 * @file src/i18n/recurrenceSummary.ts
 * @description Formateur unique en français naturel (court et long) des règles de récurrence
 *   (clarté V1 + limites de fin V2 `none`/`date`/`count`/`duration`, ancre et jours ouvrés).
 *   Pur, zéro DOM, zéro dépendance `src/compute/` (compatible `ui-kit`, `briques`, `views`, `renderer`).
 */

import type { IsoDateOnly, RecurrenceDurationUnit, RecurrenceEndRule } from '../contracts/core.ts';
import type {
  BusinessDaysConfigV2,
  RecurrenceAnchorKey,
  RecurrenceFrequency,
} from '../contracts/workerQueries.ts';
import type { I18nContract } from '../contracts/workers.ts';
import {
  formatBusinessDaysClauseFr,
  formatMonthsClauseFr,
  formatOccurrencesPerDayClauseFr,
  formatWeeksOfMonthClauseFr,
  getOrdinalLabel,
  getWeekdayFullLabel,
  hasAdvancedSummaryDetails,
  joinNaturalFrenchList,
  readAdvancedSummaryFields,
} from './recurrenceSummaryAdvanced.ts';

export interface RecurrenceSummaryInput {
  readonly enabled?: boolean;
  readonly frequency: RecurrenceFrequency;
  readonly interval: number;
  readonly byWeekdays?: readonly number[];
  readonly byMonthDay?: number | null;
  readonly nthWeekday?: { readonly ordinal: number; readonly weekday: number } | null;
  readonly anchor?: RecurrenceAnchorKey;
  readonly businessDaysOnly?: boolean;
  readonly businessDaysConfig?: BusinessDaysConfigV2;
  readonly occurrencesPerDay?: number;
  readonly byWeeksOfMonth?: readonly (1 | 2 | 3 | 4 | 5)[];
  readonly byWeekDaysMap?: Readonly<Record<string, readonly number[]>>;
  readonly byMonths?: readonly number[];
  readonly endRule?: RecurrenceEndRule;
}

export interface RecurrenceRecordLike {
  readonly startLocal?: string | null;
  readonly endLocal?: string | null;
  readonly dueLocal?: string | null;
  readonly customFieldValues?: Readonly<Record<string, unknown>> | null;
  readonly facets?: Readonly<Record<string, unknown>> | null;
}

const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})/;

function isObj(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseFreq(raw: unknown): RecurrenceFrequency | null {
  if (typeof raw !== 'string') return null;
  const n = raw.trim().toLowerCase();
  if (n === 'daily' || n === 'jour') return 'daily';
  if (n === 'weekly' || n === 'semaine') return 'weekly';
  if (n === 'monthly' || n === 'mois') return 'monthly';
  if (n === 'yearly' || n === 'annee' || n === 'année') return 'yearly';
  return null;
}

function parseDurUnit(raw: unknown): RecurrenceDurationUnit | null {
  if (typeof raw !== 'string') return null;
  const n = raw.trim().toLowerCase();
  if (n === 'day' || n === 'days' || n === 'jour' || n === 'jours') return 'day';
  if (n === 'week' || n === 'weeks' || n === 'semaine' || n === 'semaines') return 'week';
  if (n === 'month' || n === 'months' || n === 'mois') return 'month';
  if (n === 'year' || n === 'years' || n === 'annee' || n === 'annees' || n === 'an' || n === 'ans') {
    return 'year';
  }
  return null;
}

function parseEndRuleLoose(raw: unknown): RecurrenceEndRule | undefined {
  if (!isObj(raw)) return undefined;
  const kind = typeof raw.kind === 'string' ? raw.kind.trim().toLowerCase() : '';
  if (kind === 'none' || kind === '') return { kind: 'none' };
  if (kind === 'date' || kind === 'until_date') {
    const rawDate = raw.untilLocal ?? raw.untilIso ?? raw.until ?? raw.date;
    if (typeof rawDate === 'string' && ISO_DATE_PREFIX_RE.test(rawDate.trim())) {
      return { kind: 'date', untilLocal: rawDate.trim().slice(0, 10) };
    }
    return undefined;
  }
  if (kind === 'count' || kind === 'max_occurrences') {
    const rawCount = raw.maxOccurrences ?? raw.maxCount ?? raw.count;
    if (typeof rawCount === 'number' && Number.isFinite(rawCount) && rawCount >= 1) {
      return { kind: 'count', maxOccurrences: Math.max(1, Math.trunc(rawCount)) };
    }
    return undefined;
  }
  if (kind === 'duration' || kind === 'after_duration') {
    const rawAmount = raw.amount ?? raw.value;
    const unit = parseDurUnit(raw.unit);
    if (typeof rawAmount === 'number' && Number.isFinite(rawAmount) && rawAmount >= 1 && unit) {
      return { kind: 'duration', amount: Math.max(1, Math.trunc(rawAmount)), unit };
    }
    return undefined;
  }
  return undefined;
}

function parseIsoParts(raw: string | null | undefined): { y: number; m: number; d: number } | null {
  if (typeof raw !== 'string') return null;
  const match = ISO_DATE_PREFIX_RE.exec(raw.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!Number.isInteger(y) || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return null;
  }
  return { y, m, d };
}

function getIsoWeekdayFromParts(parts: { y: number; m: number; d: number }): number {
  const wd = new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

function getMonthNameLabel(month1: number, i18nSvc: I18nContract): string {
  if (month1 === 1) return i18nSvc.t('brique.recurrences.month_1');
  if (month1 === 2) return i18nSvc.t('brique.recurrences.month_2');
  if (month1 === 3) return i18nSvc.t('brique.recurrences.month_3');
  if (month1 === 4) return i18nSvc.t('brique.recurrences.month_4');
  if (month1 === 5) return i18nSvc.t('brique.recurrences.month_5');
  if (month1 === 6) return i18nSvc.t('brique.recurrences.month_6');
  if (month1 === 7) return i18nSvc.t('brique.recurrences.month_7');
  if (month1 === 8) return i18nSvc.t('brique.recurrences.month_8');
  if (month1 === 9) return i18nSvc.t('brique.recurrences.month_9');
  if (month1 === 10) return i18nSvc.t('brique.recurrences.month_10');
  if (month1 === 11) return i18nSvc.t('brique.recurrences.month_11');
  return i18nSvc.t('brique.recurrences.month_12');
}

/** Formate une date ISO `YYYY-MM-DD` en français naturel (ex. `30 juin 2027`, `1er mai 2027`). */
export function formatRecurrenceDateFr(isoDate: IsoDateOnly, i18nSvc: I18nContract): string {
  const parts = parseIsoParts(isoDate);
  if (!parts) return isoDate;
  const dayStr = parts.d === 1 ? i18nSvc.t('brique.recurrences.day_first') : String(parts.d);
  const monthName = getMonthNameLabel(parts.m, i18nSvc);
  return `${dayStr} ${monthName} ${parts.y}`;
}

/** Formate une unité de durée V2 en français naturel singulier/pluriel. */
export function formatRecurrenceDurationFr(
  amount: number,
  unit: RecurrenceDurationUnit,
  i18nSvc: I18nContract
): string {
  const n = Math.max(1, Math.trunc(amount));
  if (unit === 'day') {
    return i18nSvc.t(
      n === 1 ? 'brique.recurrences.dur_day_one' : 'brique.recurrences.dur_day_many',
      { count: n }
    );
  }
  if (unit === 'week') {
    return i18nSvc.t(
      n === 1 ? 'brique.recurrences.dur_week_one' : 'brique.recurrences.dur_week_many',
      { count: n }
    );
  }
  if (unit === 'month') {
    return i18nSvc.t('brique.recurrences.dur_month', { count: n });
  }
  return i18nSvc.t(
    n === 1 ? 'brique.recurrences.dur_year_one' : 'brique.recurrences.dur_year_many',
    { count: n }
  );
}

function normalizeSummaryAnchor(raw: unknown): RecurrenceAnchorKey | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed === 'start' || trimmed === 'end' || trimmed === 'due') return trimmed;
  if (trimmed.startsWith('custom:') && trimmed.slice('custom:'.length).trim().length > 0) {
    return `custom:${trimmed.slice('custom:'.length).trim()}`;
  }
  return null;
}

function parseSummaryAnchor(
  raw: unknown,
  carnetPrimaryDateField?: RecurrenceAnchorKey | string | null
): RecurrenceAnchorKey {
  if (carnetPrimaryDateField !== undefined && carnetPrimaryDateField !== null) {
    return normalizeSummaryAnchor(carnetPrimaryDateField) ?? 'start';
  }
  return normalizeSummaryAnchor(raw) ?? 'start';
}

function readRawCustomDate(raw: unknown): string | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (isObj(raw)) {
    const cand = raw.value ?? raw.date ?? raw.local;
    if (typeof cand === 'string') {
      const trimmed = cand.trim();
      return trimmed.length > 0 ? trimmed : null;
    }
  }
  return null;
}

function readTrimmedDate(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Miroir pur sans dépendance `src/compute/` de `resolveRecurrenceAnchorIso`
 * (contrat DAG : `src/i18n/` ne peut importer que `contracts`/`theme`/`ui-kit`/`i18n`).
 * Lecture stricte sans repli silencieux vers un autre champ date : date principale du Carnet
 * (défaut `'start'`), `start`, `due`, `end` et `custom:<key>` (avec lecture live `customFieldValues`).
 */
export function resolveSummaryAnchorDateIso(
  record: RecurrenceRecordLike | null | undefined,
  anchor?: RecurrenceAnchorKey | string | null,
  carnetPrimaryDateField?: RecurrenceAnchorKey | string | null
): string {
  if (!record) return '';
  const key =
    carnetPrimaryDateField !== undefined && carnetPrimaryDateField !== null
      ? (normalizeSummaryAnchor(carnetPrimaryDateField) ?? 'start')
      : (anchor !== undefined && anchor !== null
          ? (normalizeSummaryAnchor(anchor) ?? 'start')
          : 'start');
  let raw: string | null = null;
  if (key.startsWith('custom:')) {
    const fieldKey = key.slice('custom:'.length).trim();
    if (isObj(record.customFieldValues)) {
      raw = readRawCustomDate(record.customFieldValues[fieldKey]);
    }
    if (!raw && isObj(record.facets)) {
      if (isObj(record.facets.custom)) raw = readRawCustomDate(record.facets.custom[fieldKey]);
      if (!raw && isObj(record.facets.customFields)) raw = readRawCustomDate(record.facets.customFields[fieldKey]);
      if (!raw) raw = readRawCustomDate(record.facets[fieldKey]);
    }
  } else if (key === 'start') {
    raw = readTrimmedDate(record.startLocal);
  } else if (key === 'end') {
    raw = readTrimmedDate(record.endLocal);
  } else {
    raw = readTrimmedDate(record.dueLocal);
  }
  const anchorParts = parseIsoParts(raw);
  return anchorParts && raw ? raw.slice(0, 10) : '';
}

/** Extrait un modèle de résumé depuis une fiche canonique ou brouillon (tolérant, sans `compute`). */
export function readRecurrenceSummaryInput(
  record: RecurrenceRecordLike | null | undefined,
  resolvedAnchorDateIso?: string | null,
  carnetPrimaryDateField?: RecurrenceAnchorKey | string | null
): { readonly input: RecurrenceSummaryInput | null; readonly anchorDateIso: string } {
  if (!record || !isObj(record.facets)) {
    return { input: null, anchorDateIso: '' };
  }
  const recFacet = isObj(record.facets.recurrences) ? record.facets.recurrences : null;
  if (!recFacet) return { input: null, anchorDateIso: '' };
  if (recFacet.enabled === false || recFacet.isRecurring === false) {
    return { input: null, anchorDateIso: '' };
  }
  const rawRule = isObj(recFacet.rule) ? recFacet.rule : recFacet;
  const frequency = parseFreq(rawRule.frequency ?? rawRule.unit);
  if (!frequency) return { input: null, anchorDateIso: '' };

  const interval =
    typeof rawRule.interval === 'number' && Number.isFinite(rawRule.interval) && rawRule.interval >= 1
      ? Math.trunc(rawRule.interval)
      : 1;
  const anchor = parseSummaryAnchor(rawRule.anchor ?? recFacet.anchor, carnetPrimaryDateField);
  const anchorDateIso = typeof resolvedAnchorDateIso === 'string' && resolvedAnchorDateIso.trim().length > 0
    ? (parseIsoParts(resolvedAnchorDateIso) ? resolvedAnchorDateIso.trim().slice(0, 10) : '')
    : resolveSummaryAnchorDateIso(record, anchor, carnetPrimaryDateField);

  const rawWeekdays = rawRule.byWeekdays ?? rawRule.daysOfWeek;
  const byWeekdays = Array.isArray(rawWeekdays)
    ? Array.from(
        new Set(
          rawWeekdays.filter(
            (d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7
          )
        )
      ).sort((a, b) => a - b)
    : undefined;

  const byMonthDay =
    typeof rawRule.byMonthDay === 'number' &&
    Number.isInteger(rawRule.byMonthDay) &&
    rawRule.byMonthDay >= 1 &&
    rawRule.byMonthDay <= 31
      ? rawRule.byMonthDay
      : null;

  const nthObj = isObj(rawRule.nthWeekday) ? rawRule.nthWeekday : null;
  const nthWeekday =
    nthObj &&
    typeof nthObj.ordinal === 'number' &&
    Number.isInteger(nthObj.ordinal) &&
    typeof nthObj.weekday === 'number' &&
    Number.isInteger(nthObj.weekday) &&
    nthObj.weekday >= 1 &&
    nthObj.weekday <= 7
      ? { ordinal: nthObj.ordinal, weekday: nthObj.weekday }
      : null;

  const advanced = readAdvancedSummaryFields(rawRule, recFacet);

  return {
    input: {
      enabled: true,
      frequency,
      interval,
      ...(byWeekdays && byWeekdays.length > 0 ? { byWeekdays } : {}),
      ...(byMonthDay !== null ? { byMonthDay } : {}),
      ...(nthWeekday ? { nthWeekday } : {}),
      anchor,
      businessDaysOnly: rawRule.businessDaysOnly === true,
      ...advanced,
      endRule: parseEndRuleLoose(rawRule.endRule ?? recFacet.endRule),
    },
    anchorDateIso,
  };
}

function formatEndClauseFr(endRule: RecurrenceEndRule | undefined, i18nSvc: I18nContract): string {
  if (!endRule || endRule.kind === 'none') return '';
  if (endRule.kind === 'date') {
    const formatted = formatRecurrenceDateFr(endRule.untilLocal, i18nSvc);
    return i18nSvc.t('brique.recurrences.summary_until', { date: formatted });
  }
  if (endRule.kind === 'count') {
    const n = Math.max(1, Math.trunc(endRule.maxOccurrences));
    return i18nSvc.t(
      n === 1 ? 'brique.recurrences.summary_count_one' : 'brique.recurrences.summary_count_many',
      { count: n }
    );
  }
  if (endRule.kind === 'duration') {
    const dur = formatRecurrenceDurationFr(endRule.amount, endRule.unit, i18nSvc);
    return i18nSvc.t('brique.recurrences.summary_duration', { duration: dur });
  }
  return '';
}

/**
 * Produit une phrase claire en français naturel (clarté V1 + limites de fin V2).
 */
export function formatRecurrenceHumanSummary(
  source: RecurrenceSummaryInput | null | undefined,
  i18nSvc: I18nContract,
  anchorDateIso?: string | null
): string {
  if (!source || source.enabled === false) {
    return i18nSvc.t('brique.recurrences.summary_none');
  }
  const interval = Math.max(1, Math.trunc(source.interval));
  const d0Parts = parseIsoParts(anchorDateIso);
  const parts: string[] = [];

  if (source.frequency === 'daily') {
    parts.push(
      interval === 1
        ? i18nSvc.t('brique.recurrences.every_day')
        : i18nSvc.t('brique.recurrences.every_n_days', { count: interval })
    );
  } else if (source.frequency === 'weekly') {
    parts.push(
      interval === 1
        ? i18nSvc.t('brique.recurrences.every_week')
        : i18nSvc.t('brique.recurrences.every_n_weeks', { count: interval })
    );
    const wds = source.byWeekdays && source.byWeekdays.length > 0
      ? [...source.byWeekdays].sort((a, b) => a - b)
      : (d0Parts ? [getIsoWeekdayFromParts(d0Parts)] : []);
    if (wds.length > 0) {
      const names = wds.map((wd) => getWeekdayFullLabel(wd, i18nSvc));
      parts.push(i18nSvc.t('brique.recurrences.on_day', { day: joinNaturalFrenchList(names, i18nSvc) }));
    }
  } else if (source.frequency === 'monthly') {
    parts.push(
      interval === 1
        ? i18nSvc.t('brique.recurrences.every_month')
        : i18nSvc.t('brique.recurrences.every_n_months', { count: interval })
    );
    if (source.byWeeksOfMonth && source.byWeeksOfMonth.length > 0) {
      const clause = formatWeeksOfMonthClauseFr(
        source.byWeeksOfMonth,
        source.byWeekDaysMap,
        source.byWeekdays,
        i18nSvc
      );
      if (clause.length > 0) parts.push(clause);
    } else if (source.nthWeekday) {
      const ord = getOrdinalLabel(source.nthWeekday.ordinal, i18nSvc);
      const wd = getWeekdayFullLabel(source.nthWeekday.weekday, i18nSvc);
      parts.push(i18nSvc.t('brique.recurrences.on_nth_weekday', { ordinal: ord, weekday: wd }));
    } else {
      const dom = source.byMonthDay ?? d0Parts?.d ?? null;
      if (dom !== null) {
        const dayStr = dom === 1 ? i18nSvc.t('brique.recurrences.day_first') : String(dom);
        parts.push(i18nSvc.t('brique.recurrences.on_day', { day: dayStr }));
      }
    }
  } else {
    parts.push(
      interval === 1
        ? i18nSvc.t('brique.recurrences.every_year')
        : i18nSvc.t('brique.recurrences.every_n_years', { count: interval })
    );
    if (source.byMonths && source.byMonths.length > 0) {
      const hasMonthSpecificKeys = Boolean(
        source.byWeeksOfMonth &&
          source.byWeeksOfMonth.length > 0 &&
          source.byMonths.some((m) =>
            source.byWeeksOfMonth!.some((w) => (source.byWeekDaysMap?.[`${m}:${w}`]?.length ?? 0) > 0)
          )
      );
      if (source.byWeeksOfMonth && source.byWeeksOfMonth.length > 0) {
        const clause = formatWeeksOfMonthClauseFr(
          source.byWeeksOfMonth,
          source.byWeekDaysMap,
          source.byWeekdays,
          i18nSvc,
          source.byMonths
        );
        if (clause.length > 0) parts.push(clause);
      } else if (source.byMonthDay) {
        const dayStr = source.byMonthDay === 1
          ? i18nSvc.t('brique.recurrences.day_first')
          : String(source.byMonthDay);
        parts.push(i18nSvc.t('brique.recurrences.on_day', { day: dayStr }));
      }
      if (!hasMonthSpecificKeys) {
        const monthsClause = formatMonthsClauseFr(source.byMonths, i18nSvc);
        if (monthsClause.length > 0) parts.push(monthsClause);
      }
    } else if (d0Parts) {
      const dayNum = source.byMonthDay ?? d0Parts.d;
      const dayStr = dayNum === 1 ? i18nSvc.t('brique.recurrences.day_first') : String(dayNum);
      const monthName = getMonthNameLabel(d0Parts.m, i18nSvc);
      parts.push(i18nSvc.t('brique.recurrences.on_day', { day: `${dayStr} ${monthName}` }));
    }
  }

  const perDayClause = formatOccurrencesPerDayClauseFr(source.occurrencesPerDay, i18nSvc);
  if (perDayClause.length > 0) parts.push(perDayClause);

  const endClause = formatEndClauseFr(source.endRule, i18nSvc);
  if (endClause.length > 0) parts.push(endClause);

  let text = parts.join(', ');
  const bizClause = formatBusinessDaysClauseFr(
    source.businessDaysOnly,
    source.businessDaysConfig,
    i18nSvc
  );
  if (bizClause.length > 0) {
    text = `${text} (${bizClause})`;
  }
  return text;
}

/**
 * Retourne un libellé court lisible pour les badges et en-têtes d'accordéon.
 * Si la règle comporte des précisions (jours, nième jour, fin V2, jours ouvrés, champs avancés v1),
 * retourne le résumé complet en français naturel.
 */
export function formatRecurrenceShortLabel(
  source: RecurrenceSummaryInput | null | undefined,
  i18nSvc: I18nContract,
  anchorDateIso?: string | null
): string {
  if (!source || source.enabled === false) {
    return i18nSvc.t('brique.recurrences.short_none');
  }
  const hasEndRule = Boolean(source.endRule && source.endRule.kind !== 'none');
  const hasCustomWeekly = Boolean(source.frequency === 'weekly' && source.byWeekdays && source.byWeekdays.length > 0);
  const hasCustomMonthly = Boolean(source.frequency === 'monthly' && (source.nthWeekday || source.byMonthDay));
  if (
    !hasEndRule &&
    !source.businessDaysOnly &&
    !hasCustomWeekly &&
    !hasCustomMonthly &&
    !hasAdvancedSummaryDetails(source)
  ) {
    if (source.frequency === 'daily' && source.interval === 1) {
      return i18nSvc.t('brique.recurrences.short_daily');
    }
    if (source.frequency === 'weekly' && source.interval === 1) {
      return i18nSvc.t('brique.recurrences.short_weekly');
    }
    if (source.frequency === 'weekly' && source.interval === 2) {
      return i18nSvc.t('brique.recurrences.short_biweekly');
    }
    if (source.frequency === 'monthly' && source.interval === 1) {
      return i18nSvc.t('brique.recurrences.short_monthly');
    }
    if (source.frequency === 'yearly' && source.interval === 1) {
      return i18nSvc.t('brique.recurrences.short_yearly');
    }
  }
  return formatRecurrenceHumanSummary(source, i18nSvc, anchorDateIso);
}

/** Helpers directs depuis un `CanonicalRecord` ou un brouillon `ElementEditorDraft`. */
export function formatRecordRecurrenceHumanSummary(
  record: RecurrenceRecordLike | null | undefined,
  i18nSvc: I18nContract,
  resolvedAnchorDateIso?: string | null,
  carnetPrimaryDateField?: RecurrenceAnchorKey | string | null
): string {
  const { input, anchorDateIso } = readRecurrenceSummaryInput(
    record,
    resolvedAnchorDateIso,
    carnetPrimaryDateField
  );
  return formatRecurrenceHumanSummary(input, i18nSvc, anchorDateIso);
}

export function formatRecordRecurrenceShortLabel(
  record: RecurrenceRecordLike | null | undefined,
  i18nSvc: I18nContract,
  resolvedAnchorDateIso?: string | null,
  carnetPrimaryDateField?: RecurrenceAnchorKey | string | null
): string {
  const { input, anchorDateIso } = readRecurrenceSummaryInput(
    record,
    resolvedAnchorDateIso,
    carnetPrimaryDateField
  );
  return formatRecurrenceShortLabel(input, i18nSvc, anchorDateIso);
}
