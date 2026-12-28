/**
 * @file src/renderer/listRecurrenceProjection.ts
 * @description Projection fenêtrée pure des occurrences récurrentes et filtrage
 *   `hideRecurrencesByDefault` / `showRecurrences` pour la Vue Liste (`4.1` correctif).
 *   - Charge `recurrenceEngine.ts` paresseusement via `import()` dynamique (`0` octet au boot) ;
 *   - Fenêtre bornée anti-saturation `B1` (`[J-30 .. J+90]` par défaut ou plage de filtre active) ;
 *   - Dédoublonnage strict contre toutes les occurrences déjà matérialisées (`recurrenceOriginKey`) ;
 *   - Identification par clé composite `ProjectedListOccurrenceMeta` (`A1`) et préservation du tri.
 */

import type { IsoDateOnly, RecurrenceIdempotencyKey, UUIDv7 } from '../contracts/core.ts';
import type { ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import { addCalendarDays } from '../compute/dateTimeMath.ts';
import type { ViewFiltersState } from '../ui-kit/viewFiltersAndZoomPanel.ts';

const DEFAULT_LOOKBACK_DAYS = -30;
const DEFAULT_LOOKAHEAD_DAYS = 90;
const MAX_VIRTUAL_PER_SERIES_RANGE = 30;
const MAX_EXPAND_PER_SERIES = 120;

const VALID_FREQUENCIES = new Set(['daily', 'weekly', 'monthly', 'yearly']);

export interface ProjectListRecurrencesParams {
  readonly items: readonly CanonicalRecord[];
  readonly materializedOriginKeys: ReadonlySet<string>;
  readonly enabledModules: readonly string[];
  readonly includeTrashed: boolean;
  readonly filters: ViewFiltersState;
  readonly nowMs: number;
}

export interface ProjectListRecurrencesResult {
  readonly records: readonly CanonicalRecord[];
  readonly projectedOccurrences: Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  readonly hiddenRecurrencesCount: number;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function isPlainObj(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Date civile locale `YYYY-MM-DD` depuis un timestamp `ms` (sans jamais utiliser UTC). */
export function localDateIsoFromMs(nowMs: number): IsoDateOnly {
  const d = new Date(nowMs);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Indique si la brique `recurrences` est active sur le Carnet courant. */
export function isRecurrencesModuleEnabled(enabledModules: readonly string[]): boolean {
  return enabledModules.some((m) => m === 'recurrences' || m.startsWith('recurrences:'));
}

/** Vérification légère de présence d'une règle de récurrence sans charger `recurrenceEngine`. */
export function hasRecurrenceRuleFacet(record: CanonicalRecord): boolean {
  const facets = isPlainObj(record.facets) ? record.facets : null;
  const recFacet = facets && isPlainObj(facets.recurrences) ? facets.recurrences : null;
  const rule = recFacet && isPlainObj(recFacet.rule) ? recFacet.rule : recFacet;
  if (!rule) return false;
  return typeof rule.frequency === 'string' && VALID_FREQUENCIES.has(rule.frequency);
}

/** Indique si un enregistrement appartient à une série récurrente ou en est une occurrence. */
export function isRecurringRecord(record: CanonicalRecord): boolean {
  if (typeof record.recurrenceOriginKey === 'string' && record.recurrenceOriginKey.trim().length > 0) {
    return true;
  }
  return hasRecurrenceRuleFacet(record);
}

/** Sérialise canoniquement une clé d'occurrence `<seriesId>|<originDate>|<occIdx>`. */
export function formatRecurrenceOriginKey(
  seriesId: UUIDv7,
  originDate: IsoDateOnly,
  occIdx: number
): string {
  return `${seriesId}|${originDate}|${occIdx}`;
}

/** Parse une clé canonique `<seriesId>|<originDate>|<occIdx>` en `RecurrenceIdempotencyKey`. */
export function parseRecurrenceOriginKey(raw: string): RecurrenceIdempotencyKey | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parts = trimmed.split('|');
  if (parts.length !== 3) return null;
  const [seriesId, originDate, rawIdx] = parts;
  const occIdx = Number.parseInt(rawIdx, 10);
  if (!seriesId || !/^\d{4}-\d{2}-\d{2}$/.test(originDate) || !Number.isFinite(occIdx) || occIdx < 0) {
    return null;
  }
  return {
    seriesId: seriesId as UUIDv7,
    originDate,
    occIdx,
    serialized: formatRecurrenceOriginKey(seriesId as UUIDv7, originDate, occIdx),
  };
}

/** Calcule la fenêtre bornée `B1` (`[J-30 .. J+90]` ou plage de filtre active). */
export function resolveRecurrenceWindowBounds(
  filters: ViewFiltersState,
  nowMs: number
): {
  readonly windowStartIso: IsoDateOnly;
  readonly windowEndIso: IsoDateOnly;
  readonly hasExplicitDateRange: boolean;
} {
  const todayIso = localDateIsoFromMs(nowMs);
  const rawFrom = filters.dateRange?.fromIso?.trim() || null;
  const rawTo = filters.dateRange?.toIso?.trim() || null;
  const hasExplicitDateRange = Boolean(rawFrom || rawTo);
  const defaultStart = addCalendarDays(todayIso, DEFAULT_LOOKBACK_DAYS) ?? todayIso;
  const defaultEnd = addCalendarDays(todayIso, DEFAULT_LOOKAHEAD_DAYS) ?? todayIso;
  const windowStartIso = rawFrom ? rawFrom.slice(0, 10) : defaultStart;
  const windowEndIso = rawTo
    ? rawTo.slice(0, 10)
    : (rawFrom ? (addCalendarDays(windowStartIso, DEFAULT_LOOKAHEAD_DAYS) ?? defaultEnd) : defaultEnd);
  if (windowEndIso < windowStartIso) {
    return { windowStartIso, windowEndIso: windowStartIso, hasExplicitDateRange };
  }
  return { windowStartIso, windowEndIso, hasExplicitDateRange };
}

function compareNullableIso(a: string | null, b: string | null, dir: 1 | -1): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? -1 * dir : 1 * dir;
}

function sortProjectedRecordsIfDateSorted(
  records: CanonicalRecord[],
  filters: ViewFiltersState
): CanonicalRecord[] {
  if (filters.sortBy !== 'due' && filters.sortBy !== 'start') {
    return records;
  }
  const dir: 1 | -1 = filters.sortDir === 'desc' ? -1 : 1;
  return [...records].sort((a, b) => {
    const cmp = filters.sortBy === 'due'
      ? compareNullableIso(a.dueLocal, b.dueLocal, dir)
      : compareNullableIso(a.startLocal, b.startLocal, dir);
    if (cmp !== 0) return cmp;
    if (a.rankKey !== b.rankKey) return a.rankKey < b.rankKey ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Applique le masquage des récurrences (`showRecurrences === false`) ou projette
 * les occurrences virtuelles dédoublonnées pour la Vue Liste (`import()` paresseux).
 */
export async function projectListRecordsWithRecurrences(
  params: ProjectListRecurrencesParams
): Promise<ProjectListRecurrencesResult> {
  const { items, materializedOriginKeys, enabledModules, includeTrashed, filters, nowMs } = params;
  if (includeTrashed) {
    return { records: items, projectedOccurrences: {}, hiddenRecurrencesCount: 0 };
  }

  const moduleActive = isRecurrencesModuleEnabled(enabledModules);
  if (!filters.showRecurrences) {
    const visible: CanonicalRecord[] = [];
    let hiddenRecurrencesCount = 0;
    for (const rec of items) {
      if (isRecurringRecord(rec)) {
        hiddenRecurrencesCount += 1;
      } else {
        visible.push(rec);
      }
    }
    return {
      records: visible,
      projectedOccurrences: {},
      hiddenRecurrencesCount,
    };
  }

  if (!moduleActive) {
    return { records: items, projectedOccurrences: {}, hiddenRecurrencesCount: 0 };
  }

  const allMaterialized = new Set<string>(materializedOriginKeys);
  const projectedOccurrences: Record<string, ProjectedListOccurrenceMeta> = {};

  for (const rec of items) {
    if (typeof rec.recurrenceOriginKey === 'string' && rec.recurrenceOriginKey.trim().length > 0) {
      allMaterialized.add(rec.recurrenceOriginKey.trim());
      const parsed = parseRecurrenceOriginKey(rec.recurrenceOriginKey);
      if (parsed) {
        projectedOccurrences[rec.id] = {
          displayId: rec.id,
          seriesRecordId: parsed.seriesId,
          occurrenceKey: parsed,
          isVirtualOccurrence: false,
          isDetachedOccurrence: true,
        };
      }
    }
  }

  const hasAnyEligibleSeries = items.some(
    (rec) => !rec.recurrenceOriginKey && hasRecurrenceRuleFacet(rec) && Boolean(rec.startLocal || rec.dueLocal)
  );
  if (!hasAnyEligibleSeries) {
    return { records: items, projectedOccurrences, hiddenRecurrencesCount: 0 };
  }

  const { expandRecurrenceWindow, extractRecurrenceRule } = await import(
    '../compute/recurrenceEngine.ts'
  );
  const { windowStartIso, windowEndIso, hasExplicitDateRange } = resolveRecurrenceWindowBounds(
    filters,
    nowMs
  );
  const projectedList: CanonicalRecord[] = [];

  for (const rec of items) {
    const rule = extractRecurrenceRule(rec);
    const isSeries = rule !== null && !rec.recurrenceOriginKey;
    const hasAnchorDate = Boolean(rec.startLocal || rec.dueLocal);
    if (!isSeries || !hasAnchorDate) {
      projectedList.push(rec);
      continue;
    }

    const anchorDateIso = (rec.startLocal ?? rec.dueLocal)!.slice(0, 10);
    const effStart = !hasExplicitDateRange && anchorDateIso < windowStartIso
      ? anchorDateIso
      : windowStartIso;
    const effEnd = !hasExplicitDateRange && anchorDateIso > windowEndIso
      ? (addCalendarDays(anchorDateIso, DEFAULT_LOOKAHEAD_DAYS) ?? anchorDateIso)
      : windowEndIso;
    const expanded = expandRecurrenceWindow({
      seriesRecords: [rec],
      windowStartIso: effStart,
      windowEndIso: effEnd,
      maxOccurrencesPerSeries: MAX_EXPAND_PER_SERIES,
    });

    const unmaterialized = expanded.occurrences.filter(
      (slot) => !allMaterialized.has(slot.originKey)
    );
    if (unmaterialized.length === 0) {
      continue;
    }

    const chosenSlots = hasExplicitDateRange
      ? unmaterialized.slice(0, MAX_VIRTUAL_PER_SERIES_RANGE)
      : [unmaterialized[0]];

    for (const slot of chosenSlots) {
      const displayId = slot.originKey;
      const occKey: RecurrenceIdempotencyKey = {
        seriesId: slot.seriesRecordId,
        originDate: slot.originDate,
        occIdx: slot.occIdx,
        serialized: slot.originKey,
      };
      const virtualRecord: CanonicalRecord = {
        ...rec,
        id: displayId,
        startLocal: rec.startLocal ? slot.startLocal : null,
        endLocal: rec.endLocal ? slot.endLocal : null,
        dueLocal: rec.dueLocal ? slot.dueLocal : null,
      };
      projectedOccurrences[displayId] = {
        displayId,
        seriesRecordId: rec.id,
        occurrenceKey: occKey,
        isVirtualOccurrence: true,
        isDetachedOccurrence: false,
      };
      projectedList.push(virtualRecord);
    }
  }

  return {
    records: sortProjectedRecordsIfDateSorted(projectedList, filters),
    projectedOccurrences,
    hiddenRecurrencesCount: 0,
  };
}
