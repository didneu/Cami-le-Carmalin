/**
 * @file src/kernel/commandBusRecurrenceHelpers.ts
 * @description Exécuteur transactionnel des commandes de récurrences (`record.complete_recurrence`,
 *   `record.detach_recurrence`) — modèle v1 strict :
 *   - Complétion d'un maître actif (`occIdx === 0`) : crée l'historique `termine` (sans règle
 *     `facets.recurrences` — Option 2C / parité V1 `resetElementRecurrenceToNone`) + avance le maître
 *     sur la prochaine échéance active (`computeNextOccurrenceAfter`, sautant les exceptions) en `1 Undo`
 *     atomique ; ou clôture le maître (en conservant `facets.recurrences`) si la limite est atteinte ; rattrape proprement le cas legacy `taratata` (`occ 0` déjà matérialisée).
 *   - Détachement d'exception : crée un élément réel autonome (`facets.recurrences.enabled = false`,
 *     `isException = true`) ou réabsorbe une exception non modifiée (`reabsorbRecordId`) en `1 Undo`.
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
  const customFieldId = parseCustomAnchorFieldKey(primaryField);
  if (deltaDays !== null && anchorIso !== null) {
    const shifted = shiftRecordDates(series, deltaDays, undefined);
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
  seriesId: UUIDv7,
  anchorDateOnly: IsoDateOnly,
  perDay: number
): IsoDateOnly[] {
  const prefix = `${seriesId}|`;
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
  return Array.from(suppressed);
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
  existingOcc0: CanonicalRecord | null
): Promise<StepOutcome | null> {
  const {
    computeNextOccurrenceAfter,
    computeRecurrenceEndDateIso,
    extractRecurrenceRule,
  } = await import('../compute/recurrenceEngine.ts');
  const rule = extractRecurrenceRule(series);
  if (!rule) return null;
  const nowMs = cmd.completedAtMs;
  const anchorIso = readRecordPrimaryDateIso(series, primaryDateField) ?? cmd.idempotencyKey.originDate;
  const anchorDateOnly = anchorIso.slice(0, 10) as IsoDateOnly;
  const allInCarnet = await ctx.queryAllRecords(cid, true);
  const perDay = rule.occurrencesPerDay && rule.occurrencesPerDay > 1 ? rule.occurrencesPerDay : 1;
  const suppressedDates = collectSuppressedDatesForSeries(allInCarnet, series.id, anchorDateOnly, perDay);
  const businessDaysConfig = readSpaceBusinessDaysConfig(targetSpace);

  const nextSlot = computeNextOccurrenceAfter(series, anchorDateOnly, 0, primaryDateField, {
    businessDaysConfig,
    suppressedDates,
  });

  const acc = ctx.createAcc();
  const nextStatus = cmd.nextStatusCode ?? 'termine';

  if (!nextSlot) {
    if (cmd.cloneSubtree !== true) {
      const blocked = await hasActiveDescendantsOutside(ctx, [series], new Set<UUIDv7>([series.id]));
      if (blocked) {
        return fail('VALIDATION_ERROR', 'notify.wbs_parent_blocked_why', 'notify.wbs_parent_blocked_how');
      }
    }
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

  // 1. Enregistrement historique de l'échéance terminée (Option 2C / parité V1 : retire `facets.recurrences`).
  // Rattrapage `taratata` : si `occ 0` est déjà matérialisée et close, éviter tout doublon historique.
  const hasAlreadyClosedOcc0 = Boolean(existingOcc0 && isClosedStatus(existingOcc0.statusCode));
  const historyOriginKey = `${series.id}|${anchorDateOnly}|0`;
  let historyRecordId: UUIDv7 | null = existingOcc0 ? existingOcc0.id : null;

  if (!hasAlreadyClosedOcc0) {
    const historyFacets = clone(series.facets);
    delete historyFacets.recurrences;
    if (!isClosedStatus(series.statusCode)) {
      const prevCore = isObj(historyFacets.core) ? clone(historyFacets.core) : {};
      historyFacets.core = { ...prevCore, statusBeforeComplete: series.statusCode };
    }
    const historyRec: CanonicalRecord = {
      ...clone(series),
      id: existingOcc0 ? existingOcc0.id : generateUuidV7(nowMs),
      recurrenceOriginKey: historyOriginKey,
      statusCode: nextStatus,
      facets: historyFacets,
      createdAtMs: existingOcc0 ? existingOcc0.createdAtMs : nowMs,
      updatedAtMs: nowMs,
      deletedAt: null,
    };
    historyRecordId = await acc.saveRecord(existingOcc0, historyRec);
  }

  // 2. Avance de l'élément maître actif sur la prochaine échéance active (même transaction Undo).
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
  const stepConsumed = nextSlot.occIdx > 0 ? nextSlot.occIdx : 1;
  adjustAdvancedMasterEndRule(
    advancedFacets,
    rule,
    anchorDateOnly,
    stepConsumed,
    computeRecurrenceEndDateIso
  );
  const advancedMaster: CanonicalRecord = {
    ...advancedDated,
    id: series.id,
    statusCode: 'active',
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
  cmd: Extract<AppCommand, { kind: 'record.complete_recurrence' | 'record.detach_recurrence' }>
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
  const customFieldId = parseCustomAnchorFieldKey(primaryDateField);
  const k = cmd.idempotencyKey;
  const originKey = k.serialized?.trim() ? k.serialized.trim() : `${k.seriesId}|${k.originDate}|${k.occIdx}`;
  const existing = dp.getRecordByRecurrenceOriginKey
    ? (await dp.getRecordByRecurrenceOriginKey(cid, originKey, false)).record
    : ((await ctx.queryAllRecords(cid, true)).find(
        (r) => r.recurrenceOriginKey === originKey && r.deletedAt === null
      ) ?? null);

  // Modèle v1 strict : complétion directe du maître récurrent ouvert (`occIdx === 0`).
  if (
    cmd.kind === 'record.complete_recurrence' &&
    k.occIdx === 0 &&
    !series.recurrenceOriginKey &&
    !isClosedStatus(series.statusCode) &&
    hasEnabledRecurrenceFacetQuick(series)
  ) {
    const masterOut = await execMasterCompleteV1(
      ctx,
      cmd,
      series,
      cid,
      primaryDateField,
      targetSpace,
      existing
    );
    if (masterOut !== null) return masterOut;
  }

  const nowMs = cmd.kind === 'record.complete_recurrence' ? cmd.completedAtMs : ctx.now();
  const anchorIso = readRecordPrimaryDateIso(series, primaryDateField);
  const deltaDays = computeCalendarDayDelta(anchorIso, k.originDate);

  const buildMaterializedRecurrenceFacet = (
    sourceFacets: Record<string, JsonObject>,
    isException: boolean
  ): JsonObject => {
    const prev = isObj(sourceFacets.recurrences) ? clone(sourceFacets.recurrences) : {};
    for (const key of ['rule', 'endRule', 'freq', 'frequency', 'interval', 'byWeekday', 'byMonthDay', 'count', 'until']) {
      delete prev[key];
    }
    return {
      ...prev,
      ...(isException ? { enabled: false } : {}),
      parentSeriesId: k.seriesId,
      originDate: k.originDate,
      occIdx: k.occIdx,
      isException,
    };
  };

  let base: CanonicalRecord;
  if (existing) {
    base = clone(existing);
  } else {
    const baseFacets = clone(series.facets);
    baseFacets.recurrences = buildMaterializedRecurrenceFacet(
      baseFacets,
      cmd.kind === 'record.detach_recurrence'
    );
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
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      deletedAt: null,
    };
  }

  let next: CanonicalRecord;
  if (cmd.kind === 'record.complete_recurrence') {
    const priorStatus = existing ? existing.statusCode : series.statusCode;
    const nextFacets = clone(base.facets);
    if (!isClosedStatus(priorStatus)) {
      const prevCore = isObj(nextFacets.core) ? clone(nextFacets.core) : {};
      nextFacets.core = { ...prevCore, statusBeforeComplete: priorStatus };
    }
    next = { ...base, facets: nextFacets, statusCode: cmd.nextStatusCode ?? 'termine', updatedAtMs: nowMs };
  } else {
    const mergedFacets = cmd.overridePatch.facets
      ? mergeFacets(base.facets, cmd.overridePatch.facets)
      : clone(base.facets);
    mergedFacets.recurrences = buildMaterializedRecurrenceFacet(mergedFacets, true);
    next = { ...base, ...clone(cmd.overridePatch), id: base.id, recurrenceOriginKey: originKey, facets: mergedFacets };
  }

  const acc = ctx.createAcc();
  await acc.saveRecord(existing, next);

  if (cmd.kind === 'record.complete_recurrence' && cmd.cloneSubtree === true && !existing) {
    const descendants = (await ctx.collectSubtree([series], true)).filter((node) => node.id !== series.id);
    const idMap = new Map<UUIDv7, UUIDv7>([[series.id, next.id]]);
    for (const d of descendants) idMap.set(d.id, generateUuidV7(nowMs));
    for (const d of descendants) {
      const descFacets = clone(d.facets);
      delete descFacets.recurrences;
      const shiftedDesc = deltaDays !== null && deltaDays !== 0 ? shiftRecordDates(d, deltaDays, undefined) : clone(d);
      if (customFieldId && deltaDays !== null && deltaDays !== 0) {
        const descCustomIso = readRecordPrimaryDateIso(d, primaryDateField);
        const shiftedDescCustom = descCustomIso ? shiftLocalIso(descCustomIso, { deltaDays }) : null;
        if (shiftedDescCustom) {
          applyCustomDateFacet(descFacets, customFieldId, shiftedDescCustom);
        }
      }
      await acc.saveRecord(null, {
        ...shiftedDesc,
        id: idMap.get(d.id)!,
        parentId: d.parentId ? (idMap.get(d.parentId) ?? next.id) : next.id,
        recurrenceOriginKey: null,
        facets: descFacets,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        deletedAt: null,
      });
    }
  }
  return acc.finish(cid, 'action.edit');
}
