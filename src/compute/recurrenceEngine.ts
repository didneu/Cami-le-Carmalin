/**
 * @file src/compute/recurrenceEngine.ts
 * @description Moteur pur et déterministe d'expansion fenêtrée de récurrences v2
 *   (`4.1a.3`, zéro DOM, zéro import v1, adossé à `recurrenceMath.ts` et `dateTimeMath.ts`) :
 *   - fréquences `daily`, `weekly` (multi-jours ISO `1..7`), `monthly` (jour fixe borné
 *     ou `nthWeekday`), `yearly` (gestion bissextile `29 fév -> 28 fév`) ;
 *   - préservation DST-safe de l'heure murale et des durées relatives `(end - start)` / `(due - start)` ;
 *   - garde-fou anti-saturation `B1` (`MAX_OCCURRENCES_PER_SERIES = 400`, plafond dur `1 000`).
 */

import type { IsoDateOnly, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type {
  ComputeRecurrenceExpandInput,
  ComputeRecurrenceExpandOutput,
  RecurrenceRuleSpec,
  VirtualOccurrenceSlot,
} from '../contracts/workerQueries.ts';
import {
  addCalendarDays,
  daysInMonth,
  parseIsoDateParts,
  shiftLocalIso,
  type ParsedIsoDateParts,
} from './dateTimeMath.ts';
import {
  HARD_MAX_OCCURRENCES_PER_SERIES,
  MAX_OCCURRENCES_PER_SERIES,
  buildRecurrenceOriginKey,
  computeRecurrenceEndDateIso,
  diffCalendarDays,
  extractRecurrenceRule,
  formatDateOnly,
  getIsoWeekday,
  isPlainObject,
  resolveNthWeekdayInMonth,
  toDateOnlyIso,
} from './recurrenceMath.ts';

export {
  HARD_MAX_OCCURRENCES_PER_SERIES,
  MAX_OCCURRENCES_PER_SERIES,
  buildRecurrenceOriginKey,
  computeRecurrenceEndDateIso,
  extractRecurrenceRule,
};

const MAX_SAFE_ITERATIONS_PER_SERIES = 20_000;

interface SeriesExpandResult {
  readonly slots: readonly VirtualOccurrenceSlot[];
  readonly truncated: boolean;
}

function isSeriesEligible(
  record: CanonicalRecord,
  anchor?: 'due' | 'start'
): ParsedIsoDateParts | null {
  if (!isPlainObject(record)) return null;
  if (record.deletedAt !== null && record.deletedAt !== undefined) return null;
  if (record.statusCode === 'supprime') return null;
  if (record.trashedAtMs !== null && record.trashedAtMs !== undefined) return null;
  if (record.archivedAtMs !== null && record.archivedAtMs !== undefined) return null;
  const preferDue = anchor === 'due';
  const primary = preferDue ? record.dueLocal : record.startLocal;
  const fallback = preferDue ? record.startLocal : record.dueLocal;
  if (typeof primary === 'string') {
    return parseIsoDateParts(primary);
  }
  if ((primary === null || primary === undefined) && typeof fallback === 'string') {
    return parseIsoDateParts(fallback);
  }
  return null;
}

function adjustToBusinessDay(isoDate: IsoDateOnly): IsoDateOnly {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate;
  const wd = getIsoWeekday(parts.year, parts.month, parts.day);
  if (wd === 6) return addCalendarDays(isoDate, 2) ?? isoDate;
  if (wd === 7) return addCalendarDays(isoDate, 1) ?? isoDate;
  return isoDate;
}

function isWeekendIso(isoDate: IsoDateOnly): boolean {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return false;
  const wd = getIsoWeekday(parts.year, parts.month, parts.day);
  return wd === 6 || wd === 7;
}

function buildSlotForOccurrence(
  record: CanonicalRecord,
  d0Iso: IsoDateOnly,
  originDate: IsoDateOnly,
  occIdx: number
): VirtualOccurrenceSlot | null {
  const deltaDays = diffCalendarDays(d0Iso, originDate);
  const shiftedStart = record.startLocal ? shiftLocalIso(record.startLocal, { deltaDays }) : null;
  const endLocal = record.endLocal ? shiftLocalIso(record.endLocal, { deltaDays }) : null;
  const dueLocal = record.dueLocal ? shiftLocalIso(record.dueLocal, { deltaDays }) : null;
  const startLocal = shiftedStart ?? dueLocal;
  if (!startLocal) return null;

  return {
    seriesRecordId: record.id,
    originDate,
    occIdx,
    originKey: buildRecurrenceOriginKey(record.id, originDate, occIdx),
    startLocal,
    endLocal,
    dueLocal,
  };
}

function resolveEffectiveCap(rule: RecurrenceRuleSpec, inputMax?: number): number {
  let cap = MAX_OCCURRENCES_PER_SERIES;
  if (typeof inputMax === 'number' && Number.isFinite(inputMax) && Math.trunc(inputMax) >= 1) {
    cap = Math.trunc(inputMax);
  }
  if (
    typeof rule.maxWindowOccurrences === 'number' &&
    Number.isFinite(rule.maxWindowOccurrences) &&
    Math.trunc(rule.maxWindowOccurrences) >= 1
  ) {
    cap = Math.min(cap, Math.trunc(rule.maxWindowOccurrences));
  }
  return Math.max(1, Math.min(HARD_MAX_OCCURRENCES_PER_SERIES, cap));
}

function expandSingleSeries(
  record: CanonicalRecord,
  d0Parts: ParsedIsoDateParts,
  rule: RecurrenceRuleSpec,
  windowStartIso: IsoDateOnly,
  windowEndIso: IsoDateOnly,
  maxEmit: number
): SeriesExpandResult {
  const d0Iso = formatDateOnly(d0Parts.year, d0Parts.month, d0Parts.day);
  const endBoundaryIso = computeRecurrenceEndDateIso(d0Iso, rule.endRule);
  const effectiveEndIso =
    endBoundaryIso !== null && endBoundaryIso < windowEndIso ? endBoundaryIso : windowEndIso;

  if (effectiveEndIso < d0Iso || effectiveEndIso < windowStartIso) {
    return { slots: [], truncated: false };
  }

  const maxCount =
    rule.endRule?.kind === 'count'
      ? Math.max(1, Math.trunc(rule.endRule.maxOccurrences))
      : null;
  const excludedSet = new Set<IsoDateOnly>(rule.excludedOriginDates ?? []);
  const emittedDates = new Set<IsoDateOnly>();
  const slots: VirtualOccurrenceSlot[] = [];
  const interval = Math.max(1, Math.trunc(rule.interval));
  const bizOnly = rule.businessDaysOnly === true;
  const skipWeekendDaily = bizOnly && rule.frequency === 'daily' && interval === 1;
  let truncated = false;
  let iterations = 0;

  const tryEmit = (rawOriginDate: IsoDateOnly, occIdx: number): 'continue' | 'stop' => {
    if (maxCount !== null && occIdx >= maxCount) return 'stop';
    if (skipWeekendDaily && isWeekendIso(rawOriginDate)) {
      if (rawOriginDate > effectiveEndIso) return 'stop';
      return 'continue';
    }
    const originDate = bizOnly && !skipWeekendDaily
      ? adjustToBusinessDay(rawOriginDate)
      : rawOriginDate;
    if (originDate > effectiveEndIso) {
      if (rawOriginDate > effectiveEndIso) return 'stop';
      return 'continue';
    }
    if (originDate < d0Iso || originDate < windowStartIso) return 'continue';
    if (excludedSet.has(originDate) || excludedSet.has(rawOriginDate)) return 'continue';
    if (emittedDates.has(originDate)) return 'continue';
    if (slots.length >= maxEmit) {
      truncated = true;
      return 'stop';
    }
    const slot = buildSlotForOccurrence(record, d0Iso, originDate, occIdx);
    if (slot) {
      emittedDates.add(originDate);
      slots.push(slot);
    }
    return 'continue';
  };

  if (rule.frequency === 'daily') {
    const startDelta = diffCalendarDays(d0Iso, windowStartIso);
    const firstK = startDelta > 0 ? Math.floor(startDelta / interval) : 0;
    for (let k = firstK; iterations < MAX_SAFE_ITERATIONS_PER_SERIES; k += 1) {
      iterations += 1;
      const candidate = addCalendarDays(d0Iso, k * interval);
      if (!candidate) break;
      if (tryEmit(candidate, k) === 'stop') break;
    }
    if (iterations >= MAX_SAFE_ITERATIONS_PER_SERIES) truncated = true;
    return { slots, truncated };
  }

  if (rule.frequency === 'weekly') {
    const d0Wd = getIsoWeekday(d0Parts.year, d0Parts.month, d0Parts.day);
    const weekdays =
      rule.byWeekdays && rule.byWeekdays.length > 0 ? rule.byWeekdays : [d0Wd];
    const monday0 = addCalendarDays(d0Iso, -(d0Wd - 1));
    if (!monday0) return { slots: [], truncated: false };

    let week0Count = 0;
    for (const wd of weekdays) {
      if (wd >= d0Wd) week0Count += 1;
    }

    const cycleDays = interval * 7;
    const diffFromMonday0 = diffCalendarDays(monday0, windowStartIso);
    const firstW = diffFromMonday0 > 0 ? Math.floor(diffFromMonday0 / cycleDays) : 0;

    let stopOuter = false;
    for (let w = firstW; !stopOuter && iterations < MAX_SAFE_ITERATIONS_PER_SERIES; w += 1) {
      const weekMonday = addCalendarDays(monday0, w * cycleDays);
      if (!weekMonday || weekMonday > effectiveEndIso) break;
      let occIdx = w === 0 ? 0 : week0Count + (w - 1) * weekdays.length;

      for (const wd of weekdays) {
        iterations += 1;
        if (iterations > MAX_SAFE_ITERATIONS_PER_SERIES) {
          truncated = true;
          stopOuter = true;
          break;
        }
        const candidate = addCalendarDays(weekMonday, wd - 1);
        if (!candidate) {
          stopOuter = true;
          break;
        }
        if (candidate < d0Iso) continue;
        const status = tryEmit(candidate, occIdx);
        occIdx += 1;
        if (status === 'stop') {
          stopOuter = true;
          break;
        }
      }
    }
    if (iterations >= MAX_SAFE_ITERATIONS_PER_SERIES) truncated = true;
    return { slots, truncated };
  }

  if (rule.frequency === 'monthly') {
    const baseMonthIdx = d0Parts.year * 12 + (d0Parts.month - 1);
    const anchorDay = rule.byMonthDay ?? d0Parts.day;
    const monthDateForK = (k: number): IsoDateOnly | null => {
      const targetMonthIdx = baseMonthIdx + k * interval;
      const targetYear = Math.floor(targetMonthIdx / 12);
      if (targetYear < 0 || targetYear > 9999) return null;
      const targetMonth1 = targetMonthIdx - targetYear * 12 + 1;
      if (rule.nthWeekday) {
        return resolveNthWeekdayInMonth(
          targetYear,
          targetMonth1,
          rule.nthWeekday.ordinal,
          rule.nthWeekday.weekday
        );
      }
      const clampedDay = Math.min(anchorDay, daysInMonth(targetYear, targetMonth1));
      return formatDateOnly(targetYear, targetMonth1, clampedDay);
    };

    const candidate0 = monthDateForK(0);
    if (!candidate0) return { slots: [], truncated: false };
    const firstValidK = candidate0 < d0Iso ? 1 : 0;

    const winStartParts = parseIsoDateParts(windowStartIso);
    const winStartMonthIdx = winStartParts
      ? winStartParts.year * 12 + (winStartParts.month - 1)
      : baseMonthIdx;
    const jumpK =
      winStartMonthIdx > baseMonthIdx
        ? Math.floor((winStartMonthIdx - baseMonthIdx) / interval)
        : 0;
    const startK = Math.max(firstValidK, jumpK);

    for (let k = startK; iterations < MAX_SAFE_ITERATIONS_PER_SERIES; k += 1) {
      iterations += 1;
      const candidate = monthDateForK(k);
      if (!candidate) break;
      if (tryEmit(candidate, k - firstValidK) === 'stop') break;
    }
    if (iterations >= MAX_SAFE_ITERATIONS_PER_SERIES) truncated = true;
    return { slots, truncated };
  }

  // Fréquence `'yearly'` (gestion bissextile `29 fév -> 28 fév` les années non bissextiles).
  const anchorDay = rule.byMonthDay ?? d0Parts.day;
  const yearDateForK = (k: number): IsoDateOnly | null => {
    const targetYear = d0Parts.year + k * interval;
    if (targetYear < 0 || targetYear > 9999) return null;
    const clampedDay = Math.min(anchorDay, daysInMonth(targetYear, d0Parts.month));
    return formatDateOnly(targetYear, d0Parts.month, clampedDay);
  };

  const candidate0 = yearDateForK(0);
  if (!candidate0) return { slots: [], truncated: false };
  const firstValidK = candidate0 < d0Iso ? 1 : 0;

  const winStartParts = parseIsoDateParts(windowStartIso);
  const jumpK =
    winStartParts && winStartParts.year > d0Parts.year
      ? Math.floor((winStartParts.year - d0Parts.year) / interval)
      : 0;
  const startK = Math.max(firstValidK, jumpK);

  for (let k = startK; iterations < MAX_SAFE_ITERATIONS_PER_SERIES; k += 1) {
    iterations += 1;
    const candidate = yearDateForK(k);
    if (!candidate) break;
    if (tryEmit(candidate, k - firstValidK) === 'stop') break;
  }
  if (iterations >= MAX_SAFE_ITERATIONS_PER_SERIES) truncated = true;
  return { slots, truncated };
}

/**
 * Déplie en lot les occurrences virtuelles de séries récurrentes sur `[windowStartIso .. windowEndIso]`.
 * Exclut les fiches supprimées/archivées/invalides, respecte `excludedOriginDates`, les `3` limites
 * `RecurrenceEndRule` et le plafond anti-saturation `B1`.
 */
export function expandRecurrenceWindow(
  input: ComputeRecurrenceExpandInput
): ComputeRecurrenceExpandOutput {
  if (!isPlainObject(input) || !Array.isArray(input.seriesRecords)) {
    return { occurrences: [], truncatedSeriesIds: [] };
  }
  const windowStartIso = toDateOnlyIso(input.windowStartIso);
  const windowEndIso = toDateOnlyIso(input.windowEndIso);
  if (!windowStartIso || !windowEndIso || windowEndIso < windowStartIso) {
    return { occurrences: [], truncatedSeriesIds: [] };
  }

  const occurrences: VirtualOccurrenceSlot[] = [];
  const truncatedSeriesIds: UUIDv7[] = [];

  for (const record of input.seriesRecords) {
    const rule = extractRecurrenceRule(record);
    if (!rule) continue;
    const d0Parts = isSeriesEligible(record, rule.anchor);
    if (!d0Parts) continue;

    const maxEmit = resolveEffectiveCap(rule, input.maxOccurrencesPerSeries);
    const expanded = expandSingleSeries(
      record,
      d0Parts,
      rule,
      windowStartIso,
      windowEndIso,
      maxEmit
    );
    for (const slot of expanded.slots) {
      occurrences.push(slot);
    }
    if (expanded.truncated) {
      truncatedSeriesIds.push(record.id);
    }
  }

  occurrences.sort((a, b) => {
    if (a.startLocal !== b.startLocal) {
      return a.startLocal < b.startLocal ? -1 : 1;
    }
    if (a.seriesRecordId !== b.seriesRecordId) {
      return a.seriesRecordId < b.seriesRecordId ? -1 : 1;
    }
    return a.occIdx - b.occIdx;
  });

  return { occurrences, truncatedSeriesIds };
}

/**
 * Calcule la prochaine occurrence valide strictement postérieure à `afterOriginDate`.
 * Retourne `null` si la série est inéligible ou si une limite `RecurrenceEndRule` est atteinte.
 */
export function computeNextOccurrenceAfter(
  record: CanonicalRecord,
  afterOriginDate: string,
  currentOccIdx?: number
): VirtualOccurrenceSlot | null {
  const rule = extractRecurrenceRule(record);
  if (!rule) return null;
  const d0Parts = isSeriesEligible(record, rule.anchor);
  if (!d0Parts) return null;

  const afterIso = toDateOnlyIso(afterOriginDate);
  if (!afterIso) return null;

  if (
    rule.endRule?.kind === 'count' &&
    typeof currentOccIdx === 'number' &&
    Number.isFinite(currentOccIdx)
  ) {
    const maxCount = Math.max(1, Math.trunc(rule.endRule.maxOccurrences));
    if (Math.trunc(currentOccIdx) + 1 >= maxCount) {
      return null;
    }
  }

  const nextDayIso = addCalendarDays(afterIso, 1);
  if (!nextDayIso) return null;

  const d0Iso = formatDateOnly(d0Parts.year, d0Parts.month, d0Parts.day);
  const endBoundaryIso = computeRecurrenceEndDateIso(d0Iso, rule.endRule);
  const horizonEndIso = endBoundaryIso ?? '9999-12-31';
  if (nextDayIso > horizonEndIso) return null;

  const result = expandSingleSeries(record, d0Parts, rule, nextDayIso, horizonEndIso, 1);
  return result.slots[0] ?? null;
}
