/**
 * @file src/renderer/listRecurrenceProjection.ts
 * @description Projection fenêtrée pure des occurrences récurrentes (V1 + fins V2) :
 *   - Charge `recurrenceEngine.ts` paresseusement via `import()` dynamique (`0` octet au boot) ;
 *   - Horizon V1 glissant de 12 mois (début du mois courant -> `+12 mois`), borné par les fins V2 ;
 *   - Garde toujours la fiche maître visible ; `showRecurrences === false` masque uniquement
 *     les occurrences virtuelles (comportement V1) et remonte leur nombre ;
 *   - Filtrage `dateRange` appliqué APRÈS projection pour inclure les séries démarrées avant `fromIso`.
 */

import type { IsoDateOnly, JsonObject, RecurrenceIdempotencyKey, UUIDv7 } from '../contracts/core.ts';
import type { ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { BusinessDaysConfigV2, RecurrenceAnchorKey, RecurrenceRuleSpec } from '../contracts/workerQueries.ts';
import { addCalendarMonths } from '../compute/dateTimeMath.ts';
import {
  normalizePrimaryDateField,
  readRecordPrimaryDateIso,
} from '../compute/primaryDateMath.ts';
import type { ViewFiltersState } from '../ui-kit/viewFiltersStateHelpers.ts';

const DEFAULT_HORIZON_MONTHS = 12;
const MIN_FUTURE_OCCURRENCES = 3;
const MAX_EXPAND_PER_SERIES = 400;

const VALID_FREQUENCIES = new Set([
  'daily', 'jour',
  'weekly', 'semaine',
  'monthly', 'mois',
  'yearly', 'annee', 'année',
]);

export interface ProjectListRecurrencesParams {
  readonly items: readonly CanonicalRecord[];
  readonly materializedOriginKeys: ReadonlySet<string>;
  readonly enabledModules: readonly string[];
  readonly includeTrashed: boolean;
  readonly filters: ViewFiltersState;
  readonly nowMs: number;
  readonly space?: Pick<CanonicalSpace, 'payload'> | null;
  readonly carnetPrimaryDateField?: RecurrenceAnchorKey;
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

function readSpaceBusinessDaysConfig(
  space?: Pick<CanonicalSpace, 'payload'> | null
): BusinessDaysConfigV2 | undefined {
  const raw = space?.payload?.businessDaysConfig;
  if (!isPlainObj(raw)) return undefined;
  const nonWorkingDays = Array.isArray(raw.nonWorkingDays)
    ? Array.from(new Set(raw.nonWorkingDays.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7))).sort((a, b) => a - b)
    : undefined;
  const holidays = Array.isArray(raw.holidays)
    ? Array.from(new Set(raw.holidays.filter((d): d is IsoDateOnly => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))).sort()
    : undefined;
  if (typeof raw.enabled !== 'boolean' && nonWorkingDays === undefined && holidays === undefined) {
    return undefined;
  }
  return {
    ...(typeof raw.enabled === 'boolean' ? { enabled: raw.enabled } : {}),
    ...(nonWorkingDays !== undefined ? { nonWorkingDays } : {}),
    ...(holidays !== undefined ? { holidays } : {}),
  };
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

/** Vérification légère de présence d'une règle active sans charger `recurrenceEngine`. */
export function hasRecurrenceRuleFacet(record: CanonicalRecord): boolean {
  const facets = isPlainObj(record.facets) ? record.facets : null;
  const recFacet = facets && isPlainObj(facets.recurrences) ? facets.recurrences : null;
  if (!recFacet) return false;
  if (recFacet.enabled === false || recFacet.isRecurring === false) return false;
  const rule = isPlainObj(recFacet.rule) ? recFacet.rule : recFacet;
  const rawFreq = rule.frequency ?? rule.unit;
  return typeof rawFreq === 'string' && VALID_FREQUENCIES.has(rawFreq.trim().toLowerCase());
}

/** Indique si un enregistrement appartient à une série récurrente ou en est une occurrence. */
export function isRecurringRecord(record: CanonicalRecord): boolean {
  if (typeof record.recurrenceOriginKey === 'string' && record.recurrenceOriginKey.trim().length > 0) {
    return true;
  }
  return hasRecurrenceRuleFacet(record);
}

/** Indique si une fiche ouverte est éligible à la projection d'occurrences virtuelles. */
export function isSeriesActiveForProjection(rec: CanonicalRecord): boolean {
  return (
    rec.statusCode !== 'termine' &&
    rec.statusCode !== 'archivable' &&
    rec.statusCode !== 'supprime' &&
    rec.deletedAt === null &&
    rec.trashedAtMs === null &&
    rec.archivedAtMs === null
  );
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

/** Calcule l'horizon glissant V1 (début du mois courant -> +12 mois) ou la plage explicite. */
export function resolveRecurrenceWindowBounds(
  filters: ViewFiltersState,
  nowMs: number
): {
  readonly windowStartIso: IsoDateOnly;
  readonly windowEndIso: IsoDateOnly;
  readonly hasExplicitDateRange: boolean;
} {
  const todayIso = localDateIsoFromMs(nowMs);
  const monthStartIso = `${todayIso.slice(0, 7)}-01`;
  const rawFrom = filters.dateRange?.fromIso?.trim() || null;
  const rawTo = filters.dateRange?.toIso?.trim() || null;
  const hasExplicitDateRange = Boolean(rawFrom || rawTo);
  const defaultEnd = addCalendarMonths(todayIso, DEFAULT_HORIZON_MONTHS) ?? todayIso;
  const windowStartIso = rawFrom ? rawFrom.slice(0, 10) : monthStartIso;
  const windowEndIso = rawTo
    ? rawTo.slice(0, 10)
    : (rawFrom ? (addCalendarMonths(windowStartIso, DEFAULT_HORIZON_MONTHS) ?? defaultEnd) : defaultEnd);
  if (windowEndIso < windowStartIso) {
    return { windowStartIso, windowEndIso: windowStartIso, hasExplicitDateRange };
  }
  return { windowStartIso, windowEndIso, hasExplicitDateRange };
}

function maxIsoDate(a: IsoDateOnly, b: IsoDateOnly): IsoDateOnly {
  return a >= b ? a : b;
}

function applyCustomAnchorDateToFacets(
  facets: CanonicalRecord['facets'],
  fieldKey: string,
  shiftedLocal: string
): CanonicalRecord['facets'] {
  const nextFacets: Record<string, JsonObject> = { ...facets };
  const prevCustom = isPlainObj(facets.custom) ? facets.custom : null;
  const prevCustomFields = isPlainObj(facets.customFields) ? facets.customFields : null;
  if (prevCustom && fieldKey in prevCustom) {
    nextFacets.custom = { ...prevCustom, [fieldKey]: shiftedLocal } as JsonObject;
    return nextFacets;
  }
  if (prevCustomFields && fieldKey in prevCustomFields) {
    nextFacets.customFields = { ...prevCustomFields, [fieldKey]: shiftedLocal } as JsonObject;
    return nextFacets;
  }
  if (fieldKey in facets) {
    const prevDirect = facets[fieldKey];
    if (isPlainObj(prevDirect)) {
      if (typeof prevDirect.value === 'string') {
        nextFacets[fieldKey] = { ...prevDirect, value: shiftedLocal } as JsonObject;
        return nextFacets;
      }
      if (typeof prevDirect.date === 'string') {
        nextFacets[fieldKey] = { ...prevDirect, date: shiftedLocal } as JsonObject;
        return nextFacets;
      }
      if (typeof prevDirect.local === 'string') {
        nextFacets[fieldKey] = { ...prevDirect, local: shiftedLocal } as JsonObject;
        return nextFacets;
      }
    } else {
      (nextFacets as Record<string, unknown>)[fieldKey] = shiftedLocal;
      return nextFacets;
    }
  }
  nextFacets.custom = { ...(prevCustom ?? {}), [fieldKey]: shiftedLocal } as JsonObject;
  return nextFacets;
}

function matchesExplicitDateRange(
  record: CanonicalRecord,
  fromIso: string | null,
  toIso: string | null,
  extraDateIso?: string | null
): boolean {
  const min = fromIso ? fromIso.trim().slice(0, 10) : null;
  const max = toIso ? toIso.trim().slice(0, 10) : null;
  if (!min && !max) return true;
  const candidates = [record.startLocal, record.dueLocal, record.endLocal, extraDateIso ?? null]
    .filter((v): v is string => typeof v === 'string' && v.trim().length >= 10)
    .map((v) => v.trim().slice(0, 10));
  if (candidates.length === 0) return false;
  return candidates.some((d) => (!min || d >= min) && (!max || d <= max));
}

function compareNullableIso(a: string | null, b: string | null, dir: 1 | -1): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? -1 * dir : 1 * dir;
}

function sortProjectedRecordsIfDateSorted(
  records: CanonicalRecord[],
  filters: ViewFiltersState,
  effectiveCarnetPrimary?: RecurrenceAnchorKey
): CanonicalRecord[] {
  if (
    filters.sortBy !== 'due' &&
    filters.sortBy !== 'start' &&
    filters.sortBy !== 'primary_date'
  ) {
    return records;
  }
  const dir: 1 | -1 = filters.sortDir === 'desc' ? -1 : 1;
  const sortField: RecurrenceAnchorKey =
    filters.sortBy === 'due'
      ? 'due'
      : filters.sortBy === 'start'
        ? 'start'
        : normalizePrimaryDateField(effectiveCarnetPrimary);
  return [...records].sort((a, b) => {
    const cmp = compareNullableIso(
      readRecordPrimaryDateIso(a, sortField),
      readRecordPrimaryDateIso(b, sortField),
      dir
    );
    if (cmp !== 0) return cmp;
    if (a.rankKey !== b.rankKey) return a.rankKey < b.rankKey ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Projette les occurrences virtuelles V1 + limites V2 pour la Vue Liste.
 * - La fiche maître reste toujours visible (soumise au filtre `dateRange` post-projection).
 * - Quand `showRecurrences === false`, seules les occurrences virtuelles sont masquées.
 */
export async function projectListRecordsWithRecurrences(
  params: ProjectListRecurrencesParams
): Promise<ProjectListRecurrencesResult> {
  const { items, materializedOriginKeys, enabledModules, includeTrashed, filters, nowMs } = params;
  const hasCarnetPrimaryOverride =
    params.carnetPrimaryDateField !== undefined || params.space !== undefined;
  const effectiveCarnetPrimary: RecurrenceAnchorKey | undefined = hasCarnetPrimaryOverride
    ? normalizePrimaryDateField(
        params.carnetPrimaryDateField ?? params.space?.payload?.primaryDateField
      )
    : undefined;
  const businessDaysConfig = readSpaceBusinessDaysConfig(params.space);
  if (includeTrashed || !isRecurrencesModuleEnabled(enabledModules)) {
    return { records: items, projectedOccurrences: {}, hiddenRecurrencesCount: 0 };
  }

  const allMaterialized = new Set<string>(materializedOriginKeys);
  const projectedOccurrences: Record<string, ProjectedListOccurrenceMeta> = {};

  for (const rec of items) {
    if (typeof rec.recurrenceOriginKey === 'string' && rec.recurrenceOriginKey.trim().length > 0) {
      allMaterialized.add(rec.recurrenceOriginKey.trim());
      const parsed = parseRecurrenceOriginKey(rec.recurrenceOriginKey);
      if (parsed) {
        const recFacet = isPlainObj(rec.facets?.recurrences) ? rec.facets.recurrences : null;
        const isException =
          recFacet?.isException === true ||
          recFacet?.detached === true ||
          parsed.occIdx >= 1;
        projectedOccurrences[rec.id] = {
          displayId: rec.id,
          seriesRecordId: parsed.seriesId,
          occurrenceKey: parsed,
          isVirtualOccurrence: false,
          isDetachedOccurrence: isException,
        };
      }
    }
  }

  const hasCandidateSeries = items.some(
    (rec) => !rec.recurrenceOriginKey && isSeriesActiveForProjection(rec) && hasRecurrenceRuleFacet(rec)
  );
  if (!hasCandidateSeries) {
    return { records: items, projectedOccurrences, hiddenRecurrencesCount: 0 };
  }

  const {
    computeNextOccurrenceAfter,
    computeRecurrenceEndDateIso,
    expandRecurrenceWindow,
    extractRecurrenceRule,
    resolveRecurrenceAnchorIso,
  } = await import('../compute/recurrenceEngine.ts');

  const hasAnyEligibleSeries = items.some((rec) => {
    if (rec.recurrenceOriginKey || !isSeriesActiveForProjection(rec)) return false;
    const rule = extractRecurrenceRule(rec);
    return (
      rule !== null &&
      resolveRecurrenceAnchorIso(rec, effectiveCarnetPrimary ?? rule.anchor) !== null
    );
  });
  if (!hasAnyEligibleSeries) {
    return { records: items, projectedOccurrences, hiddenRecurrencesCount: 0 };
  }

  const todayIso = localDateIsoFromMs(nowMs);
  const rawFrom = filters.dateRange?.fromIso?.trim() || null;
  const rawTo = filters.dateRange?.toIso?.trim() || null;
  const fromIso = rawFrom ? rawFrom.slice(0, 10) : null;
  const toIso = rawTo ? rawTo.slice(0, 10) : null;
  const hasExplicitDateRange = Boolean(fromIso || toIso);
  const defaultHorizonEndIso = addCalendarMonths(todayIso, DEFAULT_HORIZON_MONTHS) ?? todayIso;
  const baseHorizonEndIso = fromIso
    ? maxIsoDate(defaultHorizonEndIso, addCalendarMonths(fromIso, DEFAULT_HORIZON_MONTHS) ?? defaultHorizonEndIso)
    : defaultHorizonEndIso;
  const hideVirtuals = !filters.showRecurrences;
  const projectedList: CanonicalRecord[] = [];
  let hiddenRecurrencesCount = 0;

  const resolveSeriesWindowEndIso = (
    rec: CanonicalRecord,
    rule: RecurrenceRuleSpec,
    anchorIso: IsoDateOnly
  ): IsoDateOnly => {
    if (toIso) return toIso;
    if (rule.endRule && rule.endRule.kind !== 'none') {
      if (rule.endRule.kind === 'count') {
        return '9999-12-31';
      }
      return computeRecurrenceEndDateIso(anchorIso, rule.endRule) ?? baseHorizonEndIso;
    }
    let pivotIso = maxIsoDate(todayIso, anchorIso);
    if (fromIso && fromIso > pivotIso) {
      pivotIso = fromIso;
    }
    let cursor = pivotIso;
    for (let i = 0; i < MIN_FUTURE_OCCURRENCES; i += 1) {
      const nextSlot = computeNextOccurrenceAfter(
        rec,
        cursor,
        undefined,
        effectiveCarnetPrimary,
        businessDaysConfig ? { businessDaysConfig } : undefined
      );
      if (!nextSlot) break;
      cursor = nextSlot.originDate;
    }
    return maxIsoDate(baseHorizonEndIso, cursor);
  };

  for (const rec of items) {
    const isActiveSeries = !rec.recurrenceOriginKey && isSeriesActiveForProjection(rec);
    const rule = isActiveSeries ? extractRecurrenceRule(rec) : null;
    const anchorIso = rule
      ? resolveRecurrenceAnchorIso(rec, effectiveCarnetPrimary ?? rule.anchor)
      : null;

    // Le maître réel est toujours évalué en 1ʳᵉ ligne (rattrapage `taratata` : jamais masqué par un occ 0 legacy).
    const masterDisplayed =
      !hasExplicitDateRange || matchesExplicitDateRange(rec, fromIso, toIso, anchorIso);
    if (masterDisplayed) {
      projectedList.push(rec);
    }

    // Zéro calcul si la série est inactive/sans règle ; sous plage explicite `dateRange`,
    // projeter les occurrences virtuelles dans la fenêtre même si le maître est hors plage (Option 1B).
    if (!rule || !anchorIso) continue;
    if (!masterDisplayed && !hasExplicitDateRange) continue;

    const seriesWindowStartIso = fromIso && fromIso > anchorIso ? fromIso : anchorIso;
    const seriesWindowEndIso = resolveSeriesWindowEndIso(rec, rule, anchorIso);
    if (seriesWindowEndIso < seriesWindowStartIso) continue;

    const expanded = expandRecurrenceWindow({
      seriesRecords: [rec],
      windowStartIso: seriesWindowStartIso,
      windowEndIso: seriesWindowEndIso,
      maxOccurrencesPerSeries: MAX_EXPAND_PER_SERIES,
      ...(effectiveCarnetPrimary !== undefined
        ? { carnetPrimaryDateField: effectiveCarnetPrimary }
        : {}),
      ...(businessDaysConfig !== undefined ? { businessDaysConfig } : {}),
    });

    const virtualSlots = expanded.occurrences.filter(
      (slot) => !(slot.originDate === anchorIso && slot.occIdx === 0) && !allMaterialized.has(slot.originKey)
    );

    if (hideVirtuals) {
      hiddenRecurrencesCount += virtualSlots.length;
      continue;
    }

    for (const slot of virtualSlots) {
      const displayId = slot.originKey;
      const occKey: RecurrenceIdempotencyKey = {
        seriesId: slot.seriesRecordId,
        originDate: slot.originDate,
        occIdx: slot.occIdx,
        serialized: slot.originKey,
      };
      const virtualFacets =
        slot.anchorCustomFieldKey && slot.anchorCustomLocal
          ? applyCustomAnchorDateToFacets(
              rec.facets,
              slot.anchorCustomFieldKey,
              slot.anchorCustomLocal
            )
          : rec.facets;
      const virtualRecord: CanonicalRecord = {
        ...rec,
        id: displayId,
        startLocal: rec.startLocal ? slot.startLocal : null,
        endLocal: rec.endLocal ? slot.endLocal : null,
        dueLocal: rec.dueLocal ? slot.dueLocal : null,
        facets: virtualFacets,
      };
      const slotAnchorDate = slot.anchorCustomLocal ?? slot.originDate;
      if (hasExplicitDateRange && !matchesExplicitDateRange(virtualRecord, fromIso, toIso, slotAnchorDate)) {
        continue;
      }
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
    records: sortProjectedRecordsIfDateSorted(projectedList, filters, effectiveCarnetPrimary),
    projectedOccurrences,
    hiddenRecurrencesCount,
  };
}
