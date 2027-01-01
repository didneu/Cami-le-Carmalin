/**
 * @file src/kernel/commandBusRecurrenceHelpers.ts
 * @description Exécuteur transactionnel paresseux (`import()`) des commandes de récurrences
 *   (`record.complete_recurrence`, `record.detach_recurrence`) — modèle `Q9` Option 2 (`§5.1`) :
 *   - Verrou noyau strict : rejette toute tentative de compléter une occurrence non-maître ;
 *   - Garde WBS `hasActiveDescendantsOutside` avant toute clôture/avance de maître (`C1-2`) ;
 *   - Clone historique `H` ponctuel pur (`recurrenceOriginKey: null`, sans `facets.recurrences`),
 *     conservation du statut ouvert d'origine sur `advancedMaster` + avancement intra-jour
 *     `occurrencesPerDay` (`C1-10`) en `1 Undo` atomique ;
 *   - Détachement d'exception autonome (`enabled: false`, `isException: true`) ou réabsorption
 *     (`reabsorbRecordId`) en `1 Undo`.
 */

import type { IsoDateOnly, JsonObject, UUIDv7 } from '../contracts/core.ts';
import type { AppCommand } from '../contracts/commands.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { BusinessDaysConfigV2, RecurrenceAnchorKey, RecurrenceRuleSpec } from '../contracts/workerQueries.ts';
import { localIsoToUtcMs, parseIsoDateParts, shiftLocalIso } from '../compute/dateTimeMath.ts';
import {
  normalizePrimaryDateField,
  parseCustomAnchorFieldKey,
  readRecordPrimaryDateIso,
} from '../compute/primaryDateMath.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import {
  type CommandStepHelperContext,
  type StepOutcome,
  clone,
  computeCalendarDayDelta,
  fail,
  hasActiveDescendantsOutside,
  isClosedStatus,
  isObj,
  mergeFacets,
  shiftRecordDates,
} from './commandBusHelpers.ts';

function applyCustomDateFacet(
  facets: Record<string, JsonObject>,
  fieldId: string,
  nextIso: string
): void {
  const prevCustom = isObj(facets.custom) ? clone(facets.custom) : {};
  facets.custom = { ...prevCustom, [fieldId]: nextIso };
}

function applyOccurrencePrimaryDate(
  series: CanonicalRecord,
  baseFacets: Record<string, JsonObject>,
  primaryField: RecurrenceAnchorKey,
  anchorIso: string | null,
  originDate: string,
  deltaDays: number | null
): CanonicalRecord {
  if (deltaDays === 0) {
    return clone(series);
  }
  const customFieldId = parseCustomAnchorFieldKey(primaryField);
  if (deltaDays !== null && anchorIso !== null) {
    const shifted = shiftRecordDates(series, deltaDays, undefined);
    if (isObj(shifted.facets?.custom)) {
      baseFacets.custom = clone(shifted.facets.custom);
    }
    if (customFieldId) {
      const shiftedCustom = shiftLocalIso(anchorIso, { deltaDays }) ?? originDate;
      applyCustomDateFacet(baseFacets, customFieldId, shiftedCustom);
    }
    return shifted;
  }

  const next = clone(series);
  if (!parseIsoDateParts(originDate)) {
    return next;
  }
  if (customFieldId) {
    applyCustomDateFacet(baseFacets, customFieldId, originDate);
    return next;
  }
  if (primaryField === 'due') {
    return { ...next, dueLocal: originDate, dueUtcMs: localIsoToUtcMs(originDate, series.startTz) };
  }
  if (primaryField === 'end') {
    return {
      ...next,
      endLocal: originDate,
      endUtcMs: localIsoToUtcMs(originDate, series.endTz ?? series.startTz),
    };
  }
  return { ...next, startLocal: originDate, startUtcMs: localIsoToUtcMs(originDate, series.startTz) };
}

function readSpaceBusinessDaysConfig(space: CanonicalSpace | null): BusinessDaysConfigV2 | undefined {
  const raw = space?.payload?.businessDaysConfig;
  if (!isObj(raw)) return undefined;
  const nonWorkingDays = Array.isArray(raw.nonWorkingDays)
    ? Array.from(new Set(raw.nonWorkingDays.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7))).sort((a, b) => a - b)
    : undefined;
  const holidays = Array.isArray(raw.holidays)
    ? Array.from(new Set(raw.holidays.filter((d): d is IsoDateOnly => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort()
    : undefined;
  return {
    ...(typeof raw.enabled === 'boolean' ? { enabled: raw.enabled } : {}),
    ...(nonWorkingDays !== undefined ? { nonWorkingDays } : {}),
    ...(holidays !== undefined ? { holidays } : {}),
  };
}

function collectSuppressedDatesForSeries(
  allRecords: readonly CanonicalRecord[],
  series: CanonicalRecord,
  anchorDateOnly: IsoDateOnly,
  perDay: number
): IsoDateOnly[] {
  const prefix = `${series.id}|`;
  const suppressed = new Set<IsoDateOnly>();
  for (const r of allRecords) {
    if (r.deletedAt !== null || r.trashedAtMs !== null) continue;
    if (typeof r.recurrenceOriginKey !== 'string' || !r.recurrenceOriginKey.startsWith(prefix)) continue;
    const parts = r.recurrenceOriginKey.split('|');
    if (parts.length !== 3) continue;
    const occDate = parts[1];
    const occIdx = Number.parseInt(parts[2], 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(occDate) || occDate <= anchorDateOnly) continue;
    if (perDay <= 1 || occIdx === 0) {
      suppressed.add(occDate);
    }
  }
  const recFacet = isObj(series.facets?.recurrences) ? series.facets.recurrences : null;
  const rawRule = recFacet && isObj(recFacet.rule) ? recFacet.rule : null;
  for (const list of [recFacet?.suppressedDates, rawRule?.suppressedDates]) {
    if (!Array.isArray(list)) continue;
    for (const d of list) {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d > anchorDateOnly) {
        suppressed.add(d);
      }
    }
  }
  return Array.from(suppressed);
}

function readCurrentIntraDayIdx(
  series: CanonicalRecord,
  anchorDateOnly: IsoDateOnly,
  perDay: number
): number {
  if (perDay <= 1) return 0;
  const recFacet = isObj(series.facets?.recurrences) ? series.facets.recurrences : null;
  if (!recFacet) return 0;
  const storedDate = typeof recFacet.intraDayDate === 'string' ? recFacet.intraDayDate : null;
  const rawIdx =
    typeof recFacet.intraDayIndex === 'number' && Number.isInteger(recFacet.intraDayIndex)
      ? recFacet.intraDayIndex
      : 0;
  if (storedDate && storedDate !== anchorDateOnly) return 0;
  return Math.max(0, Math.min(perDay - 1, rawIdx));
}

function buildSeriesWithAdjustedCountForIntraDay(
  series: CanonicalRecord,
  rule: RecurrenceRuleSpec,
  currentIntraIdx: number
): CanonicalRecord {
  if (currentIntraIdx <= 0 || rule.endRule?.kind !== 'count') return series;
  const adjustedMax = Math.max(1, Math.trunc(rule.endRule.maxOccurrences)) + currentIntraIdx;
  const copy = clone(series);
  const recFacet = isObj(copy.facets.recurrences) ? clone(copy.facets.recurrences) : null;
  if (!recFacet) return series;
  const target = isObj(recFacet.rule) ? clone(recFacet.rule) : null;
  if (target) {
    target.endRule = { kind: 'count', maxOccurrences: adjustedMax };
    if ('count' in target) target.count = adjustedMax;
    if ('maxOccurrences' in target) target.maxOccurrences = adjustedMax;
    recFacet.rule = target;
  } else {
    recFacet.endRule = { kind: 'count', maxOccurrences: adjustedMax };
    if ('count' in recFacet) recFacet.count = adjustedMax;
    if ('maxOccurrences' in recFacet) recFacet.maxOccurrences = adjustedMax;
  }
  copy.facets.recurrences = recFacet;
  return copy;
}

function adjustAdvancedMasterEndRule(
  facets: Record<string, JsonObject>,
  rule: RecurrenceRuleSpec,
  anchorDateOnly: IsoDateOnly,
  stepConsumed: number,
  computeRecurrenceEndDateIsoFn: (anchorIso: IsoDateOnly, endRule?: RecurrenceRuleSpec['endRule']) => IsoDateOnly | null
): void {
  const recFacet = isObj(facets.recurrences) ? clone(facets.recurrences) : null;
  if (!recFacet) return;
  const target = isObj(recFacet.rule) ? clone(recFacet.rule) : null;
  if (rule.endRule?.kind === 'count') {
    const remaining = Math.max(1, Math.trunc(rule.endRule.maxOccurrences) - Math.max(1, stepConsumed));
    if (target) {
      target.endRule = { kind: 'count', maxOccurrences: remaining };
      if ('count' in target) target.count = remaining;
      if ('maxOccurrences' in target) target.maxOccurrences = remaining;
      recFacet.rule = target;
    } else {
      recFacet.endRule = { kind: 'count', maxOccurrences: remaining };
      if ('count' in recFacet) recFacet.count = remaining;
      if ('maxOccurrences' in recFacet) recFacet.maxOccurrences = remaining;
    }
    facets.recurrences = recFacet;
    return;
  }
  if (rule.endRule?.kind === 'duration') {
    const frozenUntil = computeRecurrenceEndDateIsoFn(anchorDateOnly, rule.endRule);
    if (!frozenUntil) return;
    const nextEndRule: JsonObject = { kind: 'date', untilLocal: frozenUntil };
    if (target) {
      target.endRule = nextEndRule;
      recFacet.rule = target;
    } else {
      recFacet.endRule = nextEndRule;
    }
    facets.recurrences = recFacet;
  }
}

function updateAdvancedMasterIntraDayState(
  facets: Record<string, JsonObject>,
  nextOriginDate: IsoDateOnly,
  anchorDateOnly: IsoDateOnly,
  nextOccIdx: number,
  perDay: number
): void {
  const recFacet = isObj(facets.recurrences) ? clone(facets.recurrences) : null;
  if (!recFacet) return;
  if (perDay > 1 && nextOriginDate === anchorDateOnly) {
    recFacet.intraDayIndex = nextOccIdx;
    recFacet.intraDayDate = nextOriginDate;
    facets.recurrences = recFacet;
  } else if ('intraDayIndex' in recFacet || 'intraDayDate' in recFacet) {
    recFacet.intraDayIndex = 0;
    recFacet.intraDayDate = nextOriginDate;
    facets.recurrences = recFacet;
  }
}

function hasEnabledRecurrenceFacetQuick(record: CanonicalRecord): boolean {
  const recFacet = isObj(record.facets?.recurrences) ? record.facets.recurrences : null;
  if (!recFacet || recFacet.enabled === false || recFacet.isRecurring === false) return false;
  const rawRule = isObj(recFacet.rule) ? recFacet.rule : recFacet;
  return typeof (rawRule.frequency ?? rawRule.unit) === 'string';
}

async function execMasterCompleteV1(
  ctx: CommandStepHelperContext,
  cmd: Extract<AppCommand, { kind: 'record.complete_recurrence' }>,
  series: CanonicalRecord,
  cid: UUIDv7 | null,
  primaryDateField: RecurrenceAnchorKey,
  targetSpace: CanonicalSpace | null,
  existingOcc0: CanonicalRecord | null,
  closingIdsInBatch?: ReadonlySet<UUIDv7>
): Promise<StepOutcome | null> {
  const {
    computeNextOccurrenceAfter,
    computeRecurrenceEndDateIso,
    extractRecurrenceRule,
  } = await import('../compute/recurrenceEngine.ts');
  const rule = extractRecurrenceRule(series);
  if (!rule) return null;

  const anchorIso = readRecordPrimaryDateIso(series, primaryDateField) ?? cmd.idempotencyKey.originDate;
  const anchorDateOnly = anchorIso.slice(0, 10) as IsoDateOnly;
  const reqOriginDate = typeof cmd.idempotencyKey.originDate === 'string'
    ? cmd.idempotencyKey.originDate.slice(0, 10)
    : '';
  if (
    parseIsoDateParts(anchorDateOnly) &&
    parseIsoDateParts(reqOriginDate) &&
    reqOriginDate !== anchorDateOnly
  ) {
    return fail('VALIDATION_ERROR');
  }

  // Garde WBS stricte AVANT toute clôture ou avance de maître récurrent, même quand nextSlot !== null (C1-2).
  if (cmd.cloneSubtree !== true) {
    const allowed = new Set<UUIDv7>([series.id, ...(closingIdsInBatch ?? [])]);
    const blocked = await hasActiveDescendantsOutside(ctx, [series], allowed);
    if (blocked) {
      return fail(
        'VALIDATION_ERROR',
        'notify.wbs_parent_blocked_why',
        'notify.wbs_parent_blocked_how'
      );
    }
  }

  const nowMs = cmd.completedAtMs;
  const allInCarnet = await ctx.queryAllRecords(cid, true);
  const perDay = rule.occurrencesPerDay && rule.occurrencesPerDay > 1 ? rule.occurrencesPerDay : 1;
  const currentIntraIdx = readCurrentIntraDayIdx(series, anchorDateOnly, perDay);
  const suppressedDates = collectSuppressedDatesForSeries(allInCarnet, series, anchorDateOnly, perDay);
  const businessDaysConfig = readSpaceBusinessDaysConfig(targetSpace);
  const seriesForNext = buildSeriesWithAdjustedCountForIntraDay(series, rule, currentIntraIdx);

  const nextSlot = computeNextOccurrenceAfter(
    seriesForNext,
    anchorDateOnly,
    currentIntraIdx,
    primaryDateField,
    { businessDaysConfig, suppressedDates }
  );

  const acc = ctx.createAcc();
  const nextStatus = cmd.nextStatusCode ?? 'termine';

  if (!nextSlot) {
    const closedFacets = clone(series.facets);
    if (!isClosedStatus(series.statusCode)) {
      const prevCore = isObj(closedFacets.core) ? clone(closedFacets.core) : {};
      closedFacets.core = { ...prevCore, statusBeforeComplete: series.statusCode };
    }
    await acc.saveRecord(series, {
      ...clone(series),
      statusCode: nextStatus,
      facets: closedFacets,
      updatedAtMs: nowMs,
    });
    return acc.finish(cid, 'action.edit');
  }

  // 1. Clone historique H ponctuel pur (Q9 Option 2 / §5.1 : recurrenceOriginKey: null, sans facets.recurrences).
  // Rattrapage legacy `taratata` : si `occ 0` est déjà matérialisée et close sur currentIntraIdx === 0, éviter tout doublon.
  const hasAlreadyClosedOcc0 = Boolean(
    currentIntraIdx === 0 && existingOcc0 && isClosedStatus(existingOcc0.statusCode)
  );
  let historyRecordId: UUIDv7 | null = hasAlreadyClosedOcc0 && existingOcc0 ? existingOcc0.id : null;

  if (!hasAlreadyClosedOcc0) {
    const historyFacets = clone(series.facets);
    delete historyFacets.recurrences;
    if (!isClosedStatus(series.statusCode)) {
      const prevCore = isObj(historyFacets.core) ? clone(historyFacets.core) : {};
      historyFacets.core = { ...prevCore, statusBeforeComplete: series.statusCode };
    }
    const historyRec: CanonicalRecord = {
      ...clone(series),
      id: generateUuidV7(nowMs),
      recurrenceOriginKey: null,
      statusCode: nextStatus,
      facets: historyFacets,
      fieldHlc: {},
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      deletedAt: null,
    };
    historyRecordId = await acc.saveRecord(null, historyRec);
  }

  // 2. Avance de l'élément maître actif sur la prochaine échéance (même ID, statut ouvert conservé, intra-jour C1-10).
  const advanceDeltaDays = computeCalendarDayDelta(anchorDateOnly, nextSlot.originDate);
  const advancedFacets = clone(series.facets);
  const advancedDated = applyOccurrencePrimaryDate(
    series,
    advancedFacets,
    primaryDateField,
    anchorIso,
    nextSlot.originDate,
    advanceDeltaDays
  );
  const stepConsumed = Math.max(1, nextSlot.occIdx - currentIntraIdx);
  adjustAdvancedMasterEndRule(
    advancedFacets,
    rule,
    anchorDateOnly,
    stepConsumed,
    computeRecurrenceEndDateIso
  );
  updateAdvancedMasterIntraDayState(
    advancedFacets,
    nextSlot.originDate,
    anchorDateOnly,
    nextSlot.occIdx,
    perDay
  );
  const preservedOpenStatus = !isClosedStatus(series.statusCode) ? series.statusCode : 'active';
  const advancedMaster: CanonicalRecord = {
    ...advancedDated,
    id: series.id,
    statusCode: preservedOpenStatus,
    recurrenceOriginKey: null,
    facets: advancedFacets,
    updatedAtMs: nowMs,
    deletedAt: null,
  };
  await acc.saveRecord(series, advancedMaster);

  if (cmd.cloneSubtree === true && !hasAlreadyClosedOcc0 && historyRecordId) {
    const descendants = (await ctx.collectSubtree([series], true)).filter((node) => node.id !== series.id);
    const idMap = new Map<UUIDv7, UUIDv7>([[series.id, historyRecordId]]);
    for (const d of descendants) idMap.set(d.id, generateUuidV7(nowMs));
    for (const d of descendants) {
      const descFacets = clone(d.facets);
      delete descFacets.recurrences;
      await acc.saveRecord(null, {
        ...clone(d),
        id: idMap.get(d.id)!,
        parentId: d.parentId ? (idMap.get(d.parentId) ?? historyRecordId) : historyRecordId,
        statusCode: nextStatus,
        recurrenceOriginKey: null,
        facets: descFacets,
        fieldHlc: {},
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        deletedAt: null,
      });
    }
  }

  return acc.finish(cid, 'action.edit');
}

export async function execRecurrenceStep(
  ctx: CommandStepHelperContext,
  cmd: Extract<AppCommand, { kind: 'record.complete_recurrence' | 'record.detach_recurrence' }>,
  closingIdsInBatch?: ReadonlySet<UUIDv7>
): Promise<StepOutcome> {
  const dp = ctx.dataPort;
  const series = (await dp.getRecord(cmd.seriesRecordId)).record;
  if (!series) return fail('VALIDATION_ERROR');
  const cid = cmd.targetCarnetId ?? series.ownerCarnetId;
  const err = await ctx.assertWritable([cid], cmd.actorUserId);
  if (err) return err;

  // Réabsorption d'une exception non modifiée (`J1 -> J2 -> J1`) en 1 Undo atomique.
  if (cmd.kind === 'record.detach_recurrence' && cmd.reabsorbRecordId) {
    const exc = (await dp.getRecord(cmd.reabsorbRecordId)).record;
    if (!exc || exc.deletedAt !== null) return fail('VALIDATION_ERROR');
    const excErr = await ctx.assertWritable([cid, exc.ownerCarnetId], cmd.actorUserId);
    if (excErr) return excErr;
    const acc = ctx.createAcc();
    await acc.deleteRecord(exc);
    return acc.finish(cid ?? exc.ownerCarnetId, 'action.edit');
  }

  const targetSpace = cid ? (await dp.getSpace(cid)).space : null;
  const primaryDateField = normalizePrimaryDateField(targetSpace?.payload?.primaryDateField);
  const k = cmd.idempotencyKey;
  const originKey = k.serialized?.trim() ? k.serialized.trim() : `${k.seriesId}|${k.originDate}|${k.occIdx}`;
  const existing = dp.getRecordByRecurrenceOriginKey
    ? (await dp.getRecordByRecurrenceOriginKey(cid, originKey, false)).record
    : ((await ctx.queryAllRecords(cid, true)).find(
        (r) => r.recurrenceOriginKey === originKey && r.deletedAt === null
      ) ?? null);

  // Verrou noyau Q9 Option 2 (§5.1) : seul un maître récurrent actif (occIdx === 0) peut être complété.
  if (cmd.kind === 'record.complete_recurrence') {
    const isValidMaster =
      k.occIdx === 0 &&
      k.seriesId === series.id &&
      !series.recurrenceOriginKey &&
      !isClosedStatus(series.statusCode) &&
      series.archivedAtMs === null &&
      series.trashedAtMs === null &&
      hasEnabledRecurrenceFacetQuick(series);
    if (!isValidMaster) {
      return fail('VALIDATION_ERROR');
    }
    const masterOut = await execMasterCompleteV1(
      ctx,
      cmd,
      series,
      cid,
      primaryDateField,
      targetSpace,
      existing,
      closingIdsInBatch
    );
    return masterOut ?? fail('VALIDATION_ERROR');
  }

  // Détachement d'exception (`record.detach_recurrence`) : crée/met à jour une fiche autonome (`isException: true`).
  const nowMs = ctx.now();
  const anchorIso = readRecordPrimaryDateIso(series, primaryDateField);
  const deltaDays = computeCalendarDayDelta(anchorIso, k.originDate);

  const buildMaterializedRecurrenceFacet = (sourceFacets: Record<string, JsonObject>): JsonObject => {
    const prev = isObj(sourceFacets.recurrences) ? clone(sourceFacets.recurrences) : {};
    for (const key of ['rule', 'endRule', 'freq', 'frequency', 'interval', 'byWeekday', 'byMonthDay', 'count', 'until']) {
      delete prev[key];
    }
    return {
      ...prev,
      enabled: false,
      parentSeriesId: k.seriesId,
      originDate: k.originDate,
      occIdx: k.occIdx,
      isException: true,
    };
  };

  let base: CanonicalRecord;
  if (existing) {
    base = clone(existing);
  } else {
    const baseFacets = clone(series.facets);
    baseFacets.recurrences = buildMaterializedRecurrenceFacet(baseFacets);
    const dated = applyOccurrencePrimaryDate(
      series,
      baseFacets,
      primaryDateField,
      anchorIso,
      k.originDate,
      deltaDays
    );
    base = {
      ...dated,
      id: generateUuidV7(nowMs),
      recurrenceOriginKey: originKey,
      facets: baseFacets,
      fieldHlc: {},
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      deletedAt: null,
    };
  }

  const mergedFacets = cmd.overridePatch.facets
    ? mergeFacets(base.facets, cmd.overridePatch.facets)
    : clone(base.facets);
  mergedFacets.recurrences = buildMaterializedRecurrenceFacet(mergedFacets);
  const next: CanonicalRecord = {
    ...base,
    ...clone(cmd.overridePatch),
    id: base.id,
    recurrenceOriginKey: originKey,
    facets: mergedFacets,
  };

  const acc = ctx.createAcc();
  await acc.saveRecord(existing, next);
  return acc.finish(cid, 'action.edit');
}
