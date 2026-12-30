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
  RecurrenceIdempotencyKey,
  SystemStatusCode,
  UUIDv7,
} from '../../contracts/core.ts';
import type { CommandBusContract, CommandExecutionResult } from '../../contracts/commands.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import type { RecurrenceAnchorKey, RecurrenceFrequency } from '../../contracts/workerQueries.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { extractRecurrenceRule } from '../../compute/recurrenceEngine.ts';
import {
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

export type RecurrenceEndMode = 'never' | 'until_date' | 'max_count' | 'duration';
export type RecurrenceAnchor = RecurrenceAnchorKey;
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
  readonly durationAmount: number;
  readonly durationUnit: RecurrenceDurationUnit;
}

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
    byWeekdays: [weekday],
    monthlyMode: 'month_day',
    byMonthDay: day >= 1 && day <= 31 ? day : 1,
    nthOrdinal: 1,
    nthWeekday: weekday,
    anchor: 'start',
    businessDaysOnly: false,
    endMode: 'never',
    untilDate: '',
    maxCount: 10,
    durationAmount: 3,
    durationUnit: 'month',
  };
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
  return {
    frequency: parsed.frequency,
    interval: Math.min(MAX_RECURRENCE_INTERVAL, Math.max(1, parsed.interval)),
    byWeekdays: parsed.byWeekdays ? [...parsed.byWeekdays] : base.byWeekdays,
    monthlyMode: parsed.nthWeekday ? 'nth_weekday' : 'month_day',
    byMonthDay: parsed.byMonthDay ?? base.byMonthDay,
    nthOrdinal: parsed.nthWeekday?.ordinal ?? 1,
    nthWeekday: parsed.nthWeekday?.weekday ?? base.nthWeekday,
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
  const endRule = buildEndRuleFromDraft(draft);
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
      ruleObj.nthWeekday = {
        ordinal: draft.nthOrdinal,
        weekday: normalizeWeekdayIso(draft.nthWeekday) ?? 1,
      };
    } else {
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

/** Résumé clair en français naturel (partagé avec `listViewRowDetails` et `elementEditorSections`). */
export function summarizeRecurrenceRule(
  rule: RecurrenceEditorRule,
  i18nSvc: I18nContract,
  anchorDateIso?: string | null,
  enabled = true
): string {
  if (!enabled) {
    return i18nSvc.t('brique.recurrences.summary_none');
  }
  const safeInterval = Number.isFinite(rule.interval) && rule.interval >= 1 ? Math.trunc(rule.interval) : 1;
  return formatRecurrenceHumanSummary(
    {
      enabled: true,
      frequency: rule.frequency,
      interval: safeInterval,
      ...(rule.frequency === 'weekly' ? { byWeekdays: rule.byWeekdays } : {}),
      ...(rule.frequency === 'monthly' && rule.monthlyMode === 'month_day'
        ? { byMonthDay: rule.byMonthDay }
        : {}),
      ...(rule.frequency === 'monthly' && rule.monthlyMode === 'nth_weekday'
        ? { nthWeekday: { ordinal: rule.nthOrdinal, weekday: rule.nthWeekday } }
        : {}),
      anchor: rule.anchor,
      businessDaysOnly: rule.businessDaysOnly,
      endRule: buildEndRuleFromDraft(rule),
    },
    i18nSvc,
    anchorDateIso
  );
}

/** Persiste une facette de récurrence via callback `onFacetChange` ou `CommandBus`. */
export async function persistRecurrenceFacet(params: {
  readonly onFacetChange?: (change: RecurrenceFacetChange) => boolean | void | Promise<boolean | void>;
  readonly commandBus?: CommandBusContract;
  readonly recordId?: UUIDv7;
  readonly carnetId: UUIDv7;
  readonly draftRule: RecurrenceEditorRule;
  readonly nextFacet: JsonObject;
  readonly nextFacets: Record<string, JsonObject>;
}): Promise<boolean> {
  try {
    if (params.onFacetChange) {
      const res = await params.onFacetChange({
        briqueId: 'recurrences',
        facetKey: 'recurrences',
        value: params.nextFacet,
        rule: params.draftRule,
        facet: params.nextFacet,
      });
      return res !== false;
    }
    if (params.commandBus && params.recordId) {
      const out = await params.commandBus.dispatch({
        kind: 'record.update',
        recordId: params.recordId,
        targetCarnetId: params.carnetId,
        patch: { facets: params.nextFacets },
      });
      return out.ok;
    }
    return true;
  } catch {
    return false;
  }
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
      descriptionKey: 'dictionary.brique.recurrences.rule.description',
      valueType: 'text',
    },
  ];
}
