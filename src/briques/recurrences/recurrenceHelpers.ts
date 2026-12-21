/**
 * @file src/briques/recurrences/recurrenceHelpers.ts
 * @description Helpers purs, validation, sérialisation compatible `recurrenceEngine.ts`,
 *   badge SVG `#cami-ico-recurrence` / `#cami-ico-recurrence-exception` et pont `CommandBus`
 *   de la brique optionnelle « Récurrences » (`recurrences`).
 */

import type {
  IsoDateOnly, JsonObject, JsonValue, RecurrenceEndRule, RecurrenceIdempotencyKey, SystemStatusCode, UUIDv7,
} from '../../contracts/core.ts';
import type { CommandBusContract, CommandExecutionResult } from '../../contracts/commands.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import type { RecurrenceFrequency } from '../../contracts/workerQueries.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { extractRecurrenceRule } from '../../compute/recurrenceEngine.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { createRecurrenceIconSvg } from '../../theme/icons.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';

export const MAX_RECURRENCE_INTERVAL = 365;
export const MAX_RECURRENCE_COUNT = 999;

export type RecurrenceEndMode = 'never' | 'until_date' | 'max_count';
export type RecurrenceAnchor = 'due' | 'start';
export type RecurrenceMonthlyMode = 'month_day' | 'nth_weekday';

export interface RecurrenceEditorRule {
  readonly frequency: RecurrenceFrequency;
  readonly interval: number;
  readonly byWeekdays: readonly number[];
  readonly monthlyMode: RecurrenceMonthlyMode;
  readonly byMonthDay: number;
  readonly nthOrdinal: number;
  readonly nthWeekday: number;
  readonly anchor: RecurrenceAnchor;
  readonly businessDaysOnly: boolean;
  readonly endMode: RecurrenceEndMode;
  readonly untilDate: IsoDateOnly;
  readonly maxCount: number;
}

export interface RecurrenceValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly endRule?: RecurrenceEndRule;
}

export interface RecurrenceFacetChange {
  readonly briqueId: 'recurrences';
  readonly rule: RecurrenceEditorRule;
  readonly facet: JsonObject;
}

export interface CompleteRecurrenceParams {
  readonly seriesRecordId: UUIDv7;
  readonly idempotencyKey: RecurrenceIdempotencyKey;
  readonly completedAtMs: number;
  readonly targetCarnetId?: UUIDv7 | null;
  readonly nextStatusCode?: SystemStatusCode;
  readonly cloneSubtree?: boolean;
}

export interface DetachRecurrenceParams {
  readonly seriesRecordId: UUIDv7;
  readonly idempotencyKey: RecurrenceIdempotencyKey;
  readonly overridePatch: Partial<CanonicalRecord>;
  readonly targetCarnetId?: UUIDv7 | null;
}

export interface RecurrenceBadgeOptions {
  readonly sizePx?: number;
  readonly className?: string;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
}

export const FREQUENCIES: readonly RecurrenceFrequency[] = ['daily', 'weekly', 'monthly', 'yearly'];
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

function defaultRule(startDateIso: string): RecurrenceEditorRule {
  const day = ISO_DATE_RE.test(startDateIso) ? Number(startDateIso.slice(8, 10)) : 1;
  return {
    frequency: 'weekly',
    interval: 1,
    byWeekdays: [1],
    monthlyMode: 'month_day',
    byMonthDay: day >= 1 && day <= 31 ? day : 1,
    nthOrdinal: 1,
    nthWeekday: 1,
    anchor: 'due',
    businessDaysOnly: false,
    endMode: 'never',
    untilDate: '',
    maxCount: 10,
  };
}

export function readStartDateIso(
  record: Pick<CanonicalRecord, 'startLocal' | 'dueLocal'> | null | undefined
): string {
  const raw = record?.startLocal ?? record?.dueLocal ?? '';
  const trimmed = raw.trim().slice(0, 10);
  return isValidIsoDate(trimmed) ? trimmed : '';
}

/** Convertit une fiche existante en modèle d'éditeur typé. */
export function readRecurrenceEditorRule(
  record: Pick<CanonicalRecord, 'startLocal' | 'dueLocal' | 'facets'> | null | undefined
): RecurrenceEditorRule {
  const startIso = readStartDateIso(record);
  const base = defaultRule(startIso);
  if (!record) return base;
  const parsed = extractRecurrenceRule(record as CanonicalRecord);
  if (!parsed) return base;
  let endMode: RecurrenceEndMode = 'never';
  let untilDate = '';
  let maxCount = 10;
  if (parsed.endRule?.kind === 'date') {
    endMode = 'until_date';
    untilDate = parsed.endRule.untilLocal;
  } else if (parsed.endRule?.kind === 'count') {
    endMode = 'max_count';
    maxCount = Math.min(MAX_RECURRENCE_COUNT, Math.max(1, parsed.endRule.maxOccurrences));
  }
  const facet = record.facets?.recurrences;
  const rawRule = isPlainObj(facet) && isPlainObj(facet.rule) ? facet.rule : facet;
  const anchor: RecurrenceAnchor = isPlainObj(rawRule) && rawRule.anchor === 'start' ? 'start' : 'due';
  const businessDaysOnly = isPlainObj(rawRule) && rawRule.businessDaysOnly === true;
  return {
    frequency: parsed.frequency,
    interval: Math.min(MAX_RECURRENCE_INTERVAL, Math.max(1, parsed.interval)),
    byWeekdays: parsed.byWeekdays ? [...parsed.byWeekdays] : base.byWeekdays,
    monthlyMode: parsed.nthWeekday ? 'nth_weekday' : 'month_day',
    byMonthDay: parsed.byMonthDay ?? base.byMonthDay,
    nthOrdinal: parsed.nthWeekday?.ordinal ?? 1,
    nthWeekday: parsed.nthWeekday?.weekday ?? 1,
    anchor,
    businessDaysOnly,
    endMode,
    untilDate,
    maxCount,
  };
}

/** Valide strictement une règle avant persistance (`interval`, `maxCount`, `untilDate`, `weekly`). */
export function validateRecurrenceRuleDraft(
  draft: RecurrenceEditorRule,
  startDateIso = '',
  i18nSvc: I18nContract = defaultI18n
): RecurrenceValidationResult {
  const errors: string[] = [];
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
  if (draft.frequency === 'weekly') {
    const validDays = draft.byWeekdays.map(normalizeWeekdayIso).filter((d): d is number => d !== null);
    if (validDays.length === 0) errors.push(i18nSvc.t('brique.recurrences.error_weekdays'));
  }
  if (draft.frequency === 'monthly' && draft.monthlyMode === 'month_day') {
    if (!Number.isInteger(draft.byMonthDay) || draft.byMonthDay < 1 || draft.byMonthDay > 31) {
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
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, errors: [], endRule };
}

/** Sérialise un brouillon validé en facette `records.facets.recurrences` compatible `recurrenceEngine.ts`. */
export function toCanonicalRecurrenceFacet(
  draft: RecurrenceEditorRule,
  existingFacet?: JsonValue
): JsonObject {
  const base: JsonObject = isPlainObj(existingFacet) ? { ...existingFacet } : {};
  const endRule: RecurrenceEndRule =
    draft.endMode === 'until_date'
      ? { kind: 'date', untilLocal: draft.untilDate.trim() }
      : draft.endMode === 'max_count'
        ? { kind: 'count', maxOccurrences: Math.trunc(draft.maxCount) }
        : { kind: 'none' };
  const ruleObj: JsonObject = {
    frequency: draft.frequency,
    interval: Math.trunc(draft.interval),
    anchor: draft.anchor,
    businessDaysOnly: draft.businessDaysOnly,
    endRule: endRule as unknown as JsonObject,
  };
  if (draft.frequency === 'weekly') {
    ruleObj.byWeekdays = Array.from(
      new Set(draft.byWeekdays.map(normalizeWeekdayIso).filter((d): d is number => d !== null))
    ).sort((a, b) => a - b);
  }
  if (draft.frequency === 'monthly') {
    if (draft.monthlyMode === 'nth_weekday') {
      ruleObj.nthWeekday = { ordinal: draft.nthOrdinal, weekday: normalizeWeekdayIso(draft.nthWeekday) ?? 1 };
    } else {
      ruleObj.byMonthDay = Math.trunc(draft.byMonthDay);
    }
  }
  return { ...base, enabled: true, rule: ruleObj };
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

/** Déclenche `record.complete_recurrence` via le vrai `CommandBus`. */
export function triggerCompleteRecurrence(
  commandBus: CommandBusContract,
  params: CompleteRecurrenceParams
): Promise<CommandExecutionResult> {
  return commandBus.dispatch({
    kind: 'record.complete_recurrence',
    seriesRecordId: params.seriesRecordId,
    idempotencyKey: params.idempotencyKey,
    completedAtMs: params.completedAtMs,
    targetCarnetId: params.targetCarnetId,
    nextStatusCode: params.nextStatusCode,
    cloneSubtree: params.cloneSubtree,
  });
}

/** Déclenche `record.detach_recurrence` via le vrai `CommandBus`. */
export function triggerDetachRecurrence(
  commandBus: CommandBusContract,
  params: DetachRecurrenceParams
): Promise<CommandExecutionResult> {
  return commandBus.dispatch({
    kind: 'record.detach_recurrence',
    seriesRecordId: params.seriesRecordId,
    idempotencyKey: params.idempotencyKey,
    overridePatch: params.overridePatch,
    targetCarnetId: params.targetCarnetId,
  });
}

export function summarizeRecurrenceRule(rule: RecurrenceEditorRule, i18nSvc: I18nContract): string {
  const freqLabel = i18nSvc.t(`brique.recurrences.freq_${rule.frequency}`);
  const endLabel = rule.endMode === 'until_date'
    ? i18nSvc.t('brique.recurrences.summary_until', { date: rule.untilDate })
    : rule.endMode === 'max_count'
      ? i18nSvc.t('brique.recurrences.summary_count', { count: rule.maxCount })
      : i18nSvc.t('brique.recurrences.end_never');
  return i18nSvc.t('brique.recurrences.summary_line', {
    freq: freqLabel, interval: rule.interval, end: endLabel,
  });
}

export function getRecurrencesDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[] {
  return [
    {
      carnetId,
      tableId: null,
      fieldId: 'recurrences.rule',
      sourceKind: 'brique',
      briqueId: 'recurrences',
      shortLabelKey: 'dictionary.brique.recurrences.rule.label',
      shortLabelFallback: 'Règle de récurrence',
      descriptionKey: 'dictionary.brique.recurrences.rule.description',
      descriptionFallback: 'Fréquence, intervalle, ancre et limite facultative de fin de série.',
      valueType: 'text',
    },
  ];
}
