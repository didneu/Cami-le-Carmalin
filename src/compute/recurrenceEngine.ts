/**
 * @file src/compute/recurrenceEngine.ts
 * @description Moteur pur et déterministe d'expansion fenêtrée de récurrences v2
 *   (parité v1 : multi-occurrences/jour, multi-semaines + `byWeekDaysMap`, multi-mois,
 *   jours ouvrés & fériés personnalisés ; garde stricte maître inactif ; plafond `B1`).
 */

import type { IsoDateOnly, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type {
  BusinessDaysConfigV2,
  ComputeRecurrenceExpandInput,
  ComputeRecurrenceExpandOutput,
  RecurrenceAnchorKey,
  RecurrenceRuleSpec,
  VirtualOccurrenceSlot,
} from '../contracts/workerQueries.ts';
import {
  addCalendarDays,
  daysInMonth,
  parseIsoDateParts,
  type ParsedIsoDateParts,
} from './dateTimeMath.ts';
import {
  DEFAULT_PRIMARY_DATE_FIELD,
  normalizePrimaryDateField,
} from './primaryDateMath.ts';
import {
  buildSlotForOccurrence,
  collectMonthSelectedDates,
  collectYearSelectedDates,
  computeAutoPreselectedSlots,
  hasAdvancedMonthDates,
  hasAdvancedYearDates,
  isNonWorkingDateIso,
  resolveBusinessDaysPolicy,
  runMultiDatePeriodLoop,
  shiftToNextWorkingDateIso,
  type AutoPreselectUnit,
  type AutoPreselectedSlotsResult,
} from './recurrenceAdvancedSlots.ts';
import {
  HARD_MAX_OCCURRENCES_PER_SERIES,
  MAX_OCCURRENCES_PER_DAY,
  MAX_OCCURRENCES_PER_SERIES,
  buildRecurrenceOriginKey,
  computeRecurrenceEndDateIso,
  diffCalendarDays,
  extractRecurrenceRule,
  formatDateOnly,
  getIsoWeekday,
  isPlainObject,
  normalizeWeekDaysMap,
  resolveNthWeekdayInMonth,
  resolveRecurrenceAnchorIso,
  toDateOnlyIso,
} from './recurrenceMath.ts';

export {
  HARD_MAX_OCCURRENCES_PER_SERIES,
  MAX_OCCURRENCES_PER_SERIES,
  buildRecurrenceOriginKey,
  computeAutoPreselectedSlots,
  computeRecurrenceEndDateIso,
  extractRecurrenceRule,
  normalizeWeekDaysMap,
  resolveRecurrenceAnchorIso,
  type AutoPreselectUnit,
  type AutoPreselectedSlotsResult,
};

const MAX_SAFE_ITERATIONS_PER_SERIES = 20_000;
const MAX_OCC_PREFIX_COUNT_STEPS = 240;

export interface NextActiveOccurrenceOptions {
  readonly currentOccIdx?: number;
  readonly carnetPrimaryDateField?: RecurrenceAnchorKey;
  readonly businessDaysConfig?: BusinessDaysConfigV2;
  readonly suppressedDates?: readonly IsoDateOnly[];
}

interface SeriesExpandResult {
  readonly slots: readonly VirtualOccurrenceSlot[];
  readonly truncated: boolean;
}

function resolveEffectiveAnchor(
  rule: RecurrenceRuleSpec,
  carnetPrimaryDateField?: RecurrenceAnchorKey
): RecurrenceAnchorKey {
  if (carnetPrimaryDateField !== undefined) {
    return normalizePrimaryDateField(carnetPrimaryDateField);
  }
  return rule.anchor ?? DEFAULT_PRIMARY_DATE_FIELD;
}

/**
 * Garde stricte : interdit tout calcul d'occurrence dès qu'un maître est clos
 * (`termine`, `archivable`, `supprime`, supprimé, en corbeille ou archivé),
 * tout en autorisant les statuts ouverts (`active`, `nouveau`, `en_attente`, `bloque`, `reporte`).
 */
function isSeriesEligible(
  record: CanonicalRecord,
  anchor?: RecurrenceAnchorKey
): ParsedIsoDateParts | null {
  if (!isPlainObject(record)) return null;
  if (
    record.statusCode === 'termine' ||
    record.statusCode === 'archivable' ||
    record.statusCode === 'supprime'
  ) {
    return null;
  }
  if (record.deletedAt !== null && record.deletedAt !== undefined) return null;
  if (record.trashedAtMs !== null && record.trashedAtMs !== undefined) return null;
  if (record.archivedAtMs !== null && record.archivedAtMs !== undefined) return null;
  const anchorIso = resolveRecurrenceAnchorIso(record, anchor);
  return anchorIso ? parseIsoDateParts(anchorIso) : null;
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
  effectiveAnchor: RecurrenceAnchorKey,
  windowStartIso: IsoDateOnly,
  windowEndIso: IsoDateOnly,
  maxEmit: number,
  keepLatestOnCap: boolean,
  inputBusinessDaysConfig?: BusinessDaysConfigV2,
  extraExcludedDates?: readonly IsoDateOnly[]
): SeriesExpandResult {
  const d0Iso = formatDateOnly(d0Parts.year, d0Parts.month, d0Parts.day);
  const d0Wd = getIsoWeekday(d0Parts.year, d0Parts.month, d0Parts.day);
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
  if (extraExcludedDates) {
    for (const rawDate of extraExcludedDates) {
      const normalized = toDateOnlyIso(rawDate);
      if (normalized) excludedSet.add(normalized);
    }
  }

  const emittedDates = new Set<IsoDateOnly>();
  const slots: VirtualOccurrenceSlot[] = [];
  const interval = Math.max(1, Math.trunc(rule.interval));
  const bizPolicy = resolveBusinessDaysPolicy(rule, inputBusinessDaysConfig);
  const bizOnly = bizPolicy.enabled;
  const skipNonWorkingDaily = bizOnly && rule.frequency === 'daily' && interval === 1;
  const perDay =
    rule.occurrencesPerDay && rule.occurrencesPerDay > 1
      ? Math.min(MAX_OCCURRENCES_PER_DAY, Math.trunc(rule.occurrencesPerDay))
      : 1;

  let truncated = false;
  let slotWriteIdx = 0;
  let iterations = 0;

  const finalizeSlots = (): VirtualOccurrenceSlot[] => {
    if (keepLatestOnCap && truncated && slotWriteIdx > 0 && slots.length === maxEmit) {
      return [...slots.slice(slotWriteIdx), ...slots.slice(0, slotWriteIdx)];
    }
    return slots;
  };

  const pushSlot = (slot: VirtualOccurrenceSlot): 'continue' | 'stop' => {
    if (slots.length >= maxEmit) {
      truncated = true;
      if (!keepLatestOnCap) return 'stop';
      slots[slotWriteIdx] = slot;
      slotWriteIdx = (slotWriteIdx + 1) % maxEmit;
      return 'continue';
    }
    slots.push(slot);
    return 'continue';
  };

  const tryEmitDay = (rawOriginDate: IsoDateOnly, dayOccIdx: number): 'continue' | 'stop' => {
    if (perDay === 1 && maxCount !== null && dayOccIdx >= maxCount) return 'stop';
    if (perDay > 1 && maxCount !== null && dayOccIdx * perDay >= maxCount) return 'stop';

    if (skipNonWorkingDaily && isNonWorkingDateIso(rawOriginDate, bizPolicy)) {
      return rawOriginDate > effectiveEndIso ? 'stop' : 'continue';
    }

    const originDate =
      bizOnly && !skipNonWorkingDaily
        ? shiftToNextWorkingDateIso(rawOriginDate, bizPolicy)
        : rawOriginDate;

    if (originDate > effectiveEndIso) {
      return rawOriginDate > effectiveEndIso ? 'stop' : 'continue';
    }
    if (originDate < d0Iso || originDate < windowStartIso) return 'continue';
    if (excludedSet.has(originDate) || excludedSet.has(rawOriginDate)) return 'continue';
    if (emittedDates.has(originDate)) return 'continue';

    if (perDay === 1) {
      const slot = buildSlotForOccurrence(record, d0Iso, originDate, dayOccIdx, effectiveAnchor);
      if (!slot) return 'continue';
      emittedDates.add(originDate);
      return pushSlot(slot);
    }

    // Multi-occurrences/jour : sur D_0, occIdx 0 est porté par le maître (émet 1..perDay-1) ;
    // sur chaque date suivante, génère perDay créneaux (0..perDay-1) avec occurrenceTotal = perDay.
    const startSubIdx = rawOriginDate === d0Iso ? 1 : 0;
    emittedDates.add(originDate);
    for (let s = startSubIdx; s < perDay; s += 1) {
      if (maxCount !== null && dayOccIdx * perDay + s >= maxCount) {
        return 'stop';
      }
      const slot = buildSlotForOccurrence(
        record,
        d0Iso,
        originDate,
        s,
        effectiveAnchor,
        perDay
      );
      if (!slot) continue;
      if (pushSlot(slot) === 'stop') return 'stop';
    }
    return 'continue';
  };

  if (rule.frequency === 'daily') {
    const startDelta = diffCalendarDays(d0Iso, windowStartIso);
    let firstK =
      skipNonWorkingDaily && maxCount !== null
        ? 0
        : startDelta > 0
          ? Math.floor(startDelta / interval)
          : 0;
    if (bizOnly && !skipNonWorkingDaily && firstK > 0) firstK -= 1;
    if (keepLatestOnCap && !(skipNonWorkingDaily && maxCount !== null)) {
      const endDelta = diffCalendarDays(d0Iso, effectiveEndIso);
      const lastK = endDelta >= 0 ? Math.floor(endDelta / interval) : 0;
      const baseDays = Math.ceil(maxEmit / perDay);
      const neededSteps =
        (bizOnly ? Math.ceil((baseDays * 7) / 5) : baseDays) + excludedSet.size + 14;
      if (lastK - firstK + 1 > neededSteps) {
        firstK = Math.max(firstK, lastK - neededSteps);
      }
    }
    let workingDayIdx = firstK;
    for (let k = firstK; iterations < MAX_SAFE_ITERATIONS_PER_SERIES; k += 1) {
      iterations += 1;
      const candidate = addCalendarDays(d0Iso, k * interval);
      if (!candidate) break;
      if (skipNonWorkingDaily && isNonWorkingDateIso(candidate, bizPolicy)) {
        if (candidate > effectiveEndIso) break;
        continue;
      }
      const occIdx = skipNonWorkingDaily ? workingDayIdx : k;
      if (skipNonWorkingDaily) workingDayIdx += 1;
      if (tryEmitDay(candidate, occIdx) === 'stop') break;
    }
    if (iterations >= MAX_SAFE_ITERATIONS_PER_SERIES) truncated = true;
    return { slots: finalizeSlots(), truncated };
  }

  if (rule.frequency === 'weekly') {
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
    let firstW = diffFromMonday0 > 0 ? Math.floor(diffFromMonday0 / cycleDays) : 0;
    if (bizOnly && firstW > 0) firstW -= 1;
    if (keepLatestOnCap) {
      const diffEndFromMonday0 = diffCalendarDays(monday0, effectiveEndIso);
      const lastW = diffEndFromMonday0 >= 0 ? Math.floor(diffEndFromMonday0 / cycleDays) : 0;
      const baseDays = Math.ceil(maxEmit / perDay);
      const neededWeeks = Math.ceil((baseDays + excludedSet.size + 4) / weekdays.length) + 4;
      if (lastW - firstW + 1 > neededWeeks) {
        firstW = Math.max(firstW, lastW - neededWeeks);
      }
    }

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
        const status = tryEmitDay(candidate, occIdx);
        occIdx += 1;
        if (status === 'stop') {
          stopOuter = true;
          break;
        }
      }
    }
    if (iterations >= MAX_SAFE_ITERATIONS_PER_SERIES) truncated = true;
    return { slots: finalizeSlots(), truncated };
  }

  if (rule.frequency === 'monthly') {
    const baseMonthIdx = d0Parts.year * 12 + (d0Parts.month - 1);
    const anchorDay = rule.byMonthDay ?? d0Parts.day;
    const useMultiDates = hasAdvancedMonthDates(rule);

    const monthDatesForK = (k: number): IsoDateOnly[] => {
      const targetMonthIdx = baseMonthIdx + k * interval;
      const targetYear = Math.floor(targetMonthIdx / 12);
      if (targetYear < 0 || targetYear > 9999) return [];
      const targetMonth1 = targetMonthIdx - targetYear * 12 + 1;
      if (useMultiDates) {
        return collectMonthSelectedDates(targetYear, targetMonth1, rule, anchorDay, d0Wd);
      }
      if (rule.nthWeekday) {
        return [
          resolveNthWeekdayInMonth(
            targetYear,
            targetMonth1,
            rule.nthWeekday.ordinal,
            rule.nthWeekday.weekday
          ),
        ];
      }
      const clampedDay = Math.min(anchorDay, daysInMonth(targetYear, targetMonth1));
      return [formatDateOnly(targetYear, targetMonth1, clampedDay)];
    };

    const winStartParts = parseIsoDateParts(windowStartIso);
    const winStartMonthIdx = winStartParts
      ? winStartParts.year * 12 + (winStartParts.month - 1)
      : baseMonthIdx;
    let startK =
      winStartMonthIdx > baseMonthIdx
        ? Math.floor((winStartMonthIdx - baseMonthIdx) / interval)
        : 0;
    if (bizOnly && startK > 0) startK -= 1;

    if (!useMultiDates) {
      const candidate0 = monthDatesForK(0)[0];
      if (!candidate0) return { slots: [], truncated: false };
      const firstValidK = candidate0 < d0Iso ? 1 : 0;
      startK = Math.max(firstValidK, startK);
      if (keepLatestOnCap) {
        const winEndParts = parseIsoDateParts(effectiveEndIso);
        const endMonthIdx = winEndParts
          ? winEndParts.year * 12 + (winEndParts.month - 1)
          : baseMonthIdx;
        const lastK =
          endMonthIdx >= baseMonthIdx ? Math.floor((endMonthIdx - baseMonthIdx) / interval) : 0;
        const neededMonths = Math.ceil(maxEmit / perDay) + excludedSet.size + 6;
        if (lastK - startK + 1 > neededMonths) {
          startK = Math.max(startK, lastK - neededMonths);
        }
      }
      for (let k = startK; iterations < MAX_SAFE_ITERATIONS_PER_SERIES; k += 1) {
        iterations += 1;
        const candidate = monthDatesForK(k)[0];
        if (!candidate) break;
        if (tryEmitDay(candidate, k - firstValidK) === 'stop') break;
      }
      if (iterations >= MAX_SAFE_ITERATIONS_PER_SERIES) truncated = true;
      return { slots: finalizeSlots(), truncated };
    }

    const multiRes = runMultiDatePeriodLoop({
      d0Iso,
      startK,
      effectiveEndIso,
      maxIterations: MAX_SAFE_ITERATIONS_PER_SERIES,
      maxPrefixSteps: MAX_OCC_PREFIX_COUNT_STEPS,
      getDatesForPeriod: monthDatesForK,
      tryEmitDay,
    });
    return { slots: finalizeSlots(), truncated: truncated || multiRes.truncated };
  }

  // Fréquence `'yearly'` (multi-mois `byMonths`, multi-semaines ou jour fixe / bissextile).
  const anchorDay = rule.byMonthDay ?? d0Parts.day;
  const useMultiYear = hasAdvancedYearDates(rule);

  const yearDatesForK = (k: number): IsoDateOnly[] => {
    const targetYear = d0Parts.year + k * interval;
    if (targetYear < 0 || targetYear > 9999) return [];
    if (useMultiYear) {
      return collectYearSelectedDates(targetYear, rule, d0Parts.month, anchorDay, d0Wd);
    }
    const clampedDay = Math.min(anchorDay, daysInMonth(targetYear, d0Parts.month));
    return [formatDateOnly(targetYear, d0Parts.month, clampedDay)];
  };

  const winStartParts = parseIsoDateParts(windowStartIso);
  let startK =
    winStartParts && winStartParts.year > d0Parts.year
      ? Math.floor((winStartParts.year - d0Parts.year) / interval)
      : 0;
  if (bizOnly && startK > 0) startK -= 1;

  if (!useMultiYear) {
    const candidate0 = yearDatesForK(0)[0];
    if (!candidate0) return { slots: [], truncated: false };
    const firstValidK = candidate0 < d0Iso ? 1 : 0;
    startK = Math.max(firstValidK, startK);
    if (keepLatestOnCap) {
      const winEndParts = parseIsoDateParts(effectiveEndIso);
      const lastK =
        winEndParts && winEndParts.year >= d0Parts.year
          ? Math.floor((winEndParts.year - d0Parts.year) / interval)
          : 0;
      const neededYears = Math.ceil(maxEmit / perDay) + excludedSet.size + 6;
      if (lastK - startK + 1 > neededYears) {
        startK = Math.max(startK, lastK - neededYears);
      }
    }
    for (let k = startK; iterations < MAX_SAFE_ITERATIONS_PER_SERIES; k += 1) {
      iterations += 1;
      const candidate = yearDatesForK(k)[0];
      if (!candidate) break;
      if (tryEmitDay(candidate, k - firstValidK) === 'stop') break;
    }
    if (iterations >= MAX_SAFE_ITERATIONS_PER_SERIES) truncated = true;
    return { slots: finalizeSlots(), truncated };
  }

  const multiRes = runMultiDatePeriodLoop({
    d0Iso,
    startK,
    effectiveEndIso,
    maxIterations: MAX_SAFE_ITERATIONS_PER_SERIES,
    maxPrefixSteps: MAX_OCC_PREFIX_COUNT_STEPS,
    getDatesForPeriod: yearDatesForK,
    tryEmitDay,
  });
  return { slots: finalizeSlots(), truncated: truncated || multiRes.truncated };
}

/** Déplie en lot les occurrences virtuelles de séries récurrentes sur `[windowStartIso .. windowEndIso]`. */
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
    const effectiveAnchor = resolveEffectiveAnchor(rule, input.carnetPrimaryDateField);
    const d0Parts = isSeriesEligible(record, effectiveAnchor);
    if (!d0Parts) continue;

    const maxEmit = resolveEffectiveCap(rule, input.maxOccurrencesPerSeries);
    const isUnbounded = !rule.endRule || rule.endRule.kind === 'none';
    const expanded = expandSingleSeries(
      record,
      d0Parts,
      rule,
      effectiveAnchor,
      windowStartIso,
      windowEndIso,
      maxEmit,
      isUnbounded,
      input.businessDaysConfig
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

/** Calcule la prochaine occurrence valide strictement postérieure à `afterOriginDate`. */
export function computeNextOccurrenceAfter(
  record: CanonicalRecord,
  afterOriginDate: string,
  currentOccIdx?: number,
  carnetPrimaryDateField?: RecurrenceAnchorKey,
  options?: Pick<NextActiveOccurrenceOptions, 'businessDaysConfig' | 'suppressedDates'>
): VirtualOccurrenceSlot | null {
  const rule = extractRecurrenceRule(record);
  if (!rule) return null;
  const effectiveAnchor = resolveEffectiveAnchor(rule, carnetPrimaryDateField);
  const d0Parts = isSeriesEligible(record, effectiveAnchor);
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

  const d0Iso = formatDateOnly(d0Parts.year, d0Parts.month, d0Parts.day);
  const endBoundaryIso = computeRecurrenceEndDateIso(d0Iso, rule.endRule);
  const horizonEndIso = endBoundaryIso ?? '9999-12-31';

  // C1-10 : si occurrencesPerDay > 1 et currentOccIdx fourni, avancer intra-jour avant le lendemain.
  const perDay =
    rule.occurrencesPerDay && rule.occurrencesPerDay > 1
      ? Math.min(MAX_OCCURRENCES_PER_DAY, Math.trunc(rule.occurrencesPerDay))
      : 1;
  if (perDay > 1 && typeof currentOccIdx === 'number' && Number.isFinite(currentOccIdx)) {
    const nextIntraIdx = Math.max(0, Math.trunc(currentOccIdx)) + 1;
    if (nextIntraIdx < perDay) {
      if (afterIso > horizonEndIso) return null;
      return buildSlotForOccurrence(record, d0Iso, afterIso, nextIntraIdx, effectiveAnchor, perDay);
    }
  }

  const nextDayIso = addCalendarDays(afterIso, 1);
  if (!nextDayIso || nextDayIso > horizonEndIso) return null;

  const result = expandSingleSeries(
    record,
    d0Parts,
    rule,
    effectiveAnchor,
    nextDayIso,
    horizonEndIso,
    1,
    false,
    options?.businessDaysConfig,
    options?.suppressedDates
  );
  return result.slots[0] ?? null;
}

/**
 * Helper pur renvoyant la prochaine date `IsoDateOnly` strictement postérieure à `afterIso`
 * en sautant les dates dans `options.suppressedDates` (exceptions existantes) et `excludedOriginDates`,
 * ou `null` si le maître est inactif ou si la limite de fin (`untilDate` / `maxCount`) est atteinte.
 */
export function computeNextActiveOccurrenceIso(
  record: CanonicalRecord,
  afterIso: string,
  options: NextActiveOccurrenceOptions = {}
): IsoDateOnly | null {
  const slot = computeNextOccurrenceAfter(
    record,
    afterIso,
    options.currentOccIdx,
    options.carnetPrimaryDateField,
    {
      businessDaysConfig: options.businessDaysConfig,
      suppressedDates: options.suppressedDates,
    }
  );
  return slot ? slot.originDate : null;
}
