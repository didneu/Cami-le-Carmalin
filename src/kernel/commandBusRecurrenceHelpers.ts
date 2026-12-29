/**
 * @file src/kernel/commandBusRecurrenceHelpers.ts
 * @description Exécuteur transactionnel des commandes de récurrences (`record.complete_recurrence`,
 *   `record.detach_recurrence`) extrait de `commandBusHelpers.ts` (scission préventive `<= 22 Ko`).
 */

import type { JsonObject, UUIDv7 } from '../contracts/core.ts';
import type { AppCommand } from '../contracts/commands.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../contracts/workerQueries.ts';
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
