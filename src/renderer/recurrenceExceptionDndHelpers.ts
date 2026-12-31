/**
 * @file src/renderer/recurrenceExceptionDndHelpers.ts
 * @description Helpers DnD d'exceptions récurrentes (modèle v1 strict) :
 *   - Drop d'occurrence virtuelle sur même date ➔ réordonnancement visuel sans créer d'exception ;
 *   - Drop d'occurrence virtuelle sur autre date ➔ création d'exception autonome (`record.detach_recurrence`,
 *     `facets.recurrences.enabled = false`) en `1 Undo` atomique ;
 *   - Drop d'exception existante : `J1 -> J2 -> J3` conserve `originDate = J1` ; `J1 -> J2 -> J1`
 *     non modifiée et toujours générée par le maître ➔ réabsorption en virtuel (`1 Undo`).
 */

import type { IsoDateOnly, JsonObject, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { ListRecordHierarchyMove, ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../contracts/workerQueries.ts';
import { localIsoToUtcMs, parseIsoDateParts, shiftLocalIso } from '../compute/dateTimeMath.ts';
import {
  normalizePrimaryDateField,
  parseCustomAnchorFieldKey,
  readRecordPrimaryDateIso,
} from '../compute/primaryDateMath.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { QueryBus } from '../kernel/queryAndUiBus.ts';
import {
  isSeriesActiveForProjection,
  parseRecurrenceOriginKey,
} from './listRecurrenceProjection.ts';
import { isPlainRecord } from './rendererHelpers.ts';

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export interface RecurrenceExceptionDndContext {
  readonly activeSpace: CanonicalSpace;
  readonly items: readonly CanonicalRecord[];
  readonly projectedOccurrences: Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  readonly commandBus: CommandBus;
  readonly queryBus?: QueryBus;
  readonly actorUserId: UUIDv7 | null;
  readonly nowMs: number;
  readonly isDisposed: () => boolean;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
  readonly pushInfo?: (messageKey: string) => void;
  readonly onRequestRefresh: () => Promise<void>;
}

function diffYmd(fromIso: string | null, toIso: string | null): number | null {
  if (!fromIso || !toIso) return null;
  const a = parseIsoDateParts(fromIso);
  const b = parseIsoDateParts(toIso);
  if (!a || !b) return null;
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / DAY_MS);
}

function shiftDateField(
  localIso: string | null,
  utcMs: number | null,
  tz: string | null,
  deltaDays: number
): { readonly local: string | null; readonly utcMs: number | null } {
  if (localIso === null) return { local: null, utcMs };
  const shifted = shiftLocalIso(localIso, { deltaDays }) ?? localIso;
  const hasTz = typeof tz === 'string' && tz.trim().length > 0;
  const nextUtc = utcMs !== null || hasTz ? (localIsoToUtcMs(shifted, tz) ?? utcMs) : null;
  return { local: shifted, utcMs: nextUtc };
}

function buildDetachedDateOverridePatch(
  series: CanonicalRecord,
  targetDate: IsoDateOnly,
  primaryField: RecurrenceAnchorKey,
  nowMs: number,
  nextRankKey?: string
): Partial<CanonicalRecord> {
  const anchorIso = readRecordPrimaryDateIso(series, primaryField);
  const deltaDays = diffYmd(anchorIso, targetDate);
  const customFieldId = parseCustomAnchorFieldKey(primaryField);
  const patchFacets: Record<string, JsonObject> = {
    recurrences: { enabled: false },
  };

  if (deltaDays !== null && anchorIso !== null) {
    const start = shiftDateField(series.startLocal, series.startUtcMs, series.startTz, deltaDays);
    const end = shiftDateField(series.endLocal, series.endUtcMs, series.endTz ?? series.startTz, deltaDays);
    const due = shiftDateField(series.dueLocal, series.dueUtcMs, series.startTz, deltaDays);
    if (customFieldId) {
      const shiftedCustom = shiftLocalIso(anchorIso, { deltaDays }) ?? targetDate;
      const prevCustom = isPlainRecord(series.facets.custom) ? { ...series.facets.custom } : {};
      patchFacets.custom = { ...prevCustom, [customFieldId]: shiftedCustom };
    }
    return {
      startLocal: start.local,
      startUtcMs: start.utcMs,
      endLocal: end.local,
      endUtcMs: end.utcMs,
      dueLocal: due.local,
      dueUtcMs: due.utcMs,
      ...(nextRankKey ? { rankKey: nextRankKey } : {}),
      facets: patchFacets,
      updatedAtMs: nowMs,
    };
  }

  if (customFieldId) {
    const prevCustom = isPlainRecord(series.facets.custom) ? { ...series.facets.custom } : {};
    patchFacets.custom = { ...prevCustom, [customFieldId]: targetDate };
    return {
      ...(nextRankKey ? { rankKey: nextRankKey } : {}),
      facets: patchFacets,
      updatedAtMs: nowMs,
    };
  }
  if (primaryField === 'due') {
    return {
      dueLocal: targetDate,
      dueUtcMs: localIsoToUtcMs(targetDate, series.startTz),
      ...(nextRankKey ? { rankKey: nextRankKey } : {}),
      facets: patchFacets,
      updatedAtMs: nowMs,
    };
  }
  if (primaryField === 'end') {
    return {
      endLocal: targetDate,
      endUtcMs: localIsoToUtcMs(targetDate, series.endTz ?? series.startTz),
      ...(nextRankKey ? { rankKey: nextRankKey } : {}),
      facets: patchFacets,
      updatedAtMs: nowMs,
    };
  }
  return {
    startLocal: targetDate,
    startUtcMs: localIsoToUtcMs(targetDate, series.startTz),
    ...(nextRankKey ? { rankKey: nextRankKey } : {}),
    facets: patchFacets,
    updatedAtMs: nowMs,
  };
}

function stableJson(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function normalizeFacetMapForCompare(
  facets: Record<string, JsonObject>,
  customAnchorFieldId: string | null
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(facets)) {
    if (key === 'recurrences') continue;
    if (!isPlainRecord(val)) {
      out[key] = val;
      continue;
    }
    const copy: Record<string, unknown> = { ...val };
    if (key === 'core') {
      delete copy.statusBeforeComplete;
      delete copy.preTrashStatus;
      delete copy.previousParentId;
    }
    if (key === 'custom' && customAnchorFieldId) {
      delete copy[customAnchorFieldId];
    }
    if (Object.keys(copy).length > 0) {
      out[key] = copy;
    }
  }
  return out;
}

/**
 * Vérifie si une exception est restée strictement non modifiée par rapport à son maître
 * (titre, notes/description, statut, catégories, priorité, champs libres hors date ancre, rappels).
 */
export function isExceptionUnmodifiedVsMaster(
  exceptionRec: CanonicalRecord,
  masterRec: CanonicalRecord,
  carnetPrimaryDateField: RecurrenceAnchorKey
): boolean {
  if (exceptionRec.title !== masterRec.title) return false;
  if (exceptionRec.statusCode !== masterRec.statusCode) return false;
  if (exceptionRec.priorityCode !== masterRec.priorityCode) return false;
  if (exceptionRec.parentId !== masterRec.parentId) return false;
  if (exceptionRec.timeMode !== masterRec.timeMode) return false;
  if (stableJson(exceptionRec.reminders) !== stableJson(masterRec.reminders)) return false;

  const customAnchorId = parseCustomAnchorFieldKey(carnetPrimaryDateField);
  const excFacets = normalizeFacetMapForCompare(exceptionRec.facets, customAnchorId);
  const masFacets = normalizeFacetMapForCompare(masterRec.facets, customAnchorId);
  return stableJson(excFacets) === stableJson(masFacets);
}

/**
 * Traite le Drag & Drop d'une occurrence virtuelle (`isVirtualOccurrence === true`).
 * Retourne `true` (toujours intercepté).
 */
export async function handleVirtualOccurrenceDrop(
  ctx: RecurrenceExceptionDndContext,
  move: ListRecordHierarchyMove,
  meta: ProjectedListOccurrenceMeta
): Promise<boolean> {
  if (move.position === 'inside' || move.position === 'root') {
    ctx.pushInfo?.('listView.dnd_move_forbidden');
    return true;
  }
  const occDate = meta.occurrenceKey.originDate;
  const rawTarget = move.adoptedPrimaryDate?.trim().slice(0, 10) ?? null;
  const targetDate = rawTarget && YMD_RE.test(rawTarget) ? (rawTarget as IsoDateOnly) : null;

  // Même date (ou cible sans date) : réordonnancement visuel sans créer d'exception.
  if (!targetDate || targetDate === occDate) {
    return true;
  }

  const series =
    ctx.items.find((r) => r.id === meta.seriesRecordId) ??
    (ctx.queryBus ? await ctx.queryBus.getRecord(meta.seriesRecordId) : null);
  if (!series || ctx.isDisposed()) return true;

  const primaryField = normalizePrimaryDateField(ctx.activeSpace.payload?.primaryDateField);
  const movedRank = move.rankUpdates.find((u) => u.id === move.movedRecordId)?.rankKey;
  const overridePatch = buildDetachedDateOverridePatch(series, targetDate, primaryField, ctx.nowMs, movedRank);

  const out = await ctx.runInternalDispatch(() =>
    ctx.commandBus.dispatch({
      kind: 'record.detach_recurrence',
      targetCarnetId: ctx.activeSpace.id,
      actorUserId: ctx.actorUserId,
      seriesRecordId: meta.seriesRecordId,
      idempotencyKey: meta.occurrenceKey,
      overridePatch,
    })
  );
  if (!out.ok) {
    ctx.pushBlockedResult(out);
    return true;
  }
  ctx.pushUndoToast('workspace.occurrence_detached');
  await ctx.onRequestRefresh();
  return true;
}

/**
 * Rationalisation v1 sur déplacement d'une exception existante (`recurrenceOriginKey != null`) :
 * - `J1 -> J2 -> J3` : retourne `false` (le déplacement normal conserve `originDate = J1`).
 * - `J1 -> J2 -> J1` : si non modifiée, sans sous-éléments et toujours générée par le maître,
 *   réabsorbe l'exception en virtuel en `1 Undo` atomique et retourne `true`.
 */
export async function tryReabsorbExceptionOnDrop(
  ctx: RecurrenceExceptionDndContext,
  move: ListRecordHierarchyMove,
  moved: CanonicalRecord
): Promise<boolean> {
  if (!moved.recurrenceOriginKey) return false;
  const originKey = parseRecurrenceOriginKey(moved.recurrenceOriginKey);
  if (!originKey) return false;
  const recFacet = isPlainRecord(moved.facets?.recurrences) ? moved.facets.recurrences : null;
  const isException =
    recFacet?.isException === true || recFacet?.detached === true || originKey.occIdx >= 1;
  if (!isException) return false;

  const rawTarget = move.adoptedPrimaryDate?.trim().slice(0, 10) ?? null;
  const targetDate = rawTarget && YMD_RE.test(rawTarget) ? (rawTarget as IsoDateOnly) : null;
  if (!targetDate || targetDate !== originKey.originDate) {
    // `J1 -> J2 -> J3` : laisser le déplacement normal conserver `recurrenceOriginKey` (`J1`).
    return false;
  }

  const primaryField = normalizePrimaryDateField(ctx.activeSpace.payload?.primaryDateField);
  const currentDate = readRecordPrimaryDateIso(moved, primaryField)?.slice(0, 10) ?? null;
  if (currentDate === originKey.originDate) {
    return false;
  }

  const series =
    ctx.items.find((r) => r.id === originKey.seriesId) ??
    (ctx.queryBus ? await ctx.queryBus.getRecord(originKey.seriesId) : null);
  if (!series || !isSeriesActiveForProjection(series) || ctx.isDisposed()) {
    return false;
  }

  const allRecords = ctx.queryBus
    ? (await ctx.queryBus.queryRecords({
        ownerCarnetId: ctx.activeSpace.id,
        includeArchived: false,
        includeTrashed: false,
        limit: 500,
        offset: 0,
      })).page.items
    : ctx.items;
  if (ctx.isDisposed()) return false;

  const hasSubElements = allRecords.some(
    (r) => r.parentId === moved.id && r.deletedAt === null && r.trashedAtMs === null
  );
  if (hasSubElements) return false;

  if (!isExceptionUnmodifiedVsMaster(moved, series, primaryField)) {
    return false;
  }

  const { expandRecurrenceWindow } = await import('../compute/recurrenceEngine.ts');
  if (ctx.isDisposed()) return false;
  const expanded = expandRecurrenceWindow({
    seriesRecords: [series],
    windowStartIso: originKey.originDate,
    windowEndIso: originKey.originDate,
    carnetPrimaryDateField: primaryField,
  });
  const stillGeneratesOrigin = expanded.occurrences.some(
    (slot) => slot.originDate === originKey.originDate &&
      (slot.originKey === originKey.serialized || slot.occIdx === originKey.occIdx)
  );
  if (!stillGeneratesOrigin) return false;

  const out = await ctx.runInternalDispatch(() =>
    ctx.commandBus.dispatch({
      kind: 'record.detach_recurrence',
      targetCarnetId: ctx.activeSpace.id,
      actorUserId: ctx.actorUserId,
      seriesRecordId: series.id,
      idempotencyKey: originKey,
      overridePatch: {},
      reabsorbRecordId: moved.id,
    })
  );
  if (!out.ok) {
    ctx.pushBlockedResult(out);
    return true;
  }
  ctx.pushUndoToast('workspace.occurrence_reabsorbed');
  await ctx.onRequestRefresh();
  return true;
}
