/**
 * @file src/data-engine/recordsQueryRamHelpers.ts
 * @description Helpers purs de filtrage facettes/catégories (`Option M1` par `facetKey` +
 *   `__none__`), récurrences strictes (`C1-12`), plage de dates (`primary`/`custom:*`),
 *   priorités (`Q14`/`C3-15`), extraction de texte recherchable enrichi des libellés résolus (`Q12`)
 *   et tri RAM par facette (`sortBy: 'facet'` + `sortFacetKey`, `I.3` / `1A`).
 */

import type { JsonObject, JsonValue, RecurrenceFrequency } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type {
  PaginatedDateRangeFilter,
  PaginatedPriorityFilterItem,
  PaginatedSortDirection,
  RecurrenceAnchorKey,
} from '../contracts/workerQueries.ts';
import {
  isRecordDynamicCritique,
  normalizePrimaryDateField,
  readRecordPrimaryDateIso,
  readRecordPrimaryDateUtcMs,
  resolveEffectivePriorityForCarnet,
} from '../compute/primaryDateMath.ts';
import { deepJsonEqual, isPlainJsonObject } from './hlcFieldMerger.ts';
import { extractFtsBodyText } from './recordMappers.ts';
import {
  PRIORITY_LABELS_FR,
  STATUS_LABELS_FR,
  type CarnetQuerySpaceMeta,
} from './recordsQuerySortHelpers.ts';

export const UNCATEGORIZED_CATEGORY_TOKEN = '__none__';

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Formate un horodatage UTC en date civile locale `YYYY-MM-DD` (zéro `toISOString().slice(0, 10)`). */
export function formatLocalDateOnlyFromMs(nowMs: number): string {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const d = new Date(safeMs);
  const year = String(d.getFullYear()).padStart(4, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Formate un horodatage UTC en date/heure murale locale `YYYY-MM-DDTHH:mm:ss`. */
export function formatLocalDateTimeFromMs(nowMs: number): string {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const d = new Date(safeMs);
  const datePart = formatLocalDateOnlyFromMs(safeMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${datePart}T${hh}:${mm}:${ss}`;
}

/**
 * Évalue en RAM `priorityFilter` aligné sur V1 (`Q14` / `C3-9` / `C3-15`) :
 * `'critique_dynamic'` retient `'critique'` explicite OU `'urgent'` en retard uniquement
 * lorsque `prioritesEnabled !== false`.
 */
export function matchesPriorityFilterWithPrimaryDate(
  record: CanonicalRecord,
  priorityFilter: readonly PaginatedPriorityFilterItem[],
  primaryDateField: RecurrenceAnchorKey | string | undefined,
  nowMs: number,
  todayIso?: string,
  options?: { readonly prioritesEnabled?: boolean }
): boolean {
  const normalizedField = normalizePrimaryDateField(primaryDateField);
  const effectiveTodayIso = todayIso ?? formatLocalDateOnlyFromMs(nowMs);
  const prioritiesEnabled = options?.prioritesEnabled !== false;

  for (const item of priorityFilter) {
    if (item === 'none') {
      if (record.priorityCode === null || record.priorityCode === undefined) {
        return true;
      }
      continue;
    }
    if (item === 'critique_dynamic') {
      if (
        record.priorityCode === 'critique' ||
        isRecordDynamicCritique(record, normalizedField, nowMs, effectiveTodayIso, {
          prioritiesEnabled,
        })
      ) {
        return true;
      }
      continue;
    }
    if (record.priorityCode === item) {
      return true;
    }
  }
  return false;
}

/**
 * Détermine si une fiche est une série récurrente active (`C1-12`) :
 * exige `facet.enabled !== false && facet.isException !== true` en plus d'une règle ou fréquence.
 */
export function isRecordRecurring(record: CanonicalRecord): boolean {
  const facet = record.facets.recurrences;
  if (!isPlainJsonObject(facet)) return false;
  if (facet.enabled === false || facet.isException === true) return false;
  return (
    isPlainJsonObject(facet.rule) ||
    (typeof facet.frequency === 'string' && facet.frequency.trim().length > 0)
  );
}

/** Extrait la fréquence normalisée (`daily`/`weekly`/`monthly`/`yearly`) d'une fiche récurrente active. */
export function extractRecordRecurrenceFrequency(record: CanonicalRecord): RecurrenceFrequency | null {
  if (!isRecordRecurring(record)) return null;
  const facet = record.facets.recurrences;
  if (!isPlainJsonObject(facet)) return null;
  const raw =
    isPlainJsonObject(facet.rule) && typeof facet.rule.frequency === 'string'
      ? facet.rule.frequency
      : typeof facet.frequency === 'string'
        ? facet.frequency
        : '';
  const normalized = raw.trim().toLowerCase();
  if (
    normalized === 'daily' ||
    normalized === 'weekly' ||
    normalized === 'monthly' ||
    normalized === 'yearly'
  ) {
    return normalized;
  }
  return null;
}

function collectCategoryIdsFromFacetObject(facet: JsonObject, out: Set<string>): void {
  if (typeof facet.categoryId === 'string' && facet.categoryId.trim()) out.add(facet.categoryId.trim());
  if (typeof facet.value === 'string' && facet.value.trim()) out.add(facet.value.trim());
  for (const arr of [facet.categoryIds, facet.ids, facet.values]) {
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      if (typeof item === 'string' && item.trim()) out.add(item.trim());
    }
  }
}

/**
 * Filtre par catégories avec prise en charge « Sans catégorie » (`'__none__'`) et
 * ciblage optionnel par instance `facetKey` (`Option M1`, `C3-14`).
 */
export function matchesCategoryIds(
  record: CanonicalRecord,
  wantedSet: ReadonlySet<string>,
  facetKey?: string
): boolean {
  const presentIds = new Set<string>();
  if (facetKey !== undefined) {
    const targetFacet = record.facets[facetKey];
    if (isPlainJsonObject(targetFacet)) {
      collectCategoryIdsFromFacetObject(targetFacet, presentIds);
    }
  } else {
    for (const [key, value] of Object.entries(record.facets)) {
      if (!isPlainJsonObject(value) || (key !== 'categories' && !key.startsWith('categories:'))) {
        continue;
      }
      collectCategoryIdsFromFacetObject(value, presentIds);
    }
  }

  if (presentIds.size === 0) {
    return wantedSet.has(UNCATEGORIZED_CATEGORY_TOKEN);
  }
  for (const id of presentIds) {
    if (wantedSet.has(id)) return true;
  }
  return false;
}

/** Filtre multi-instances `Option M1` : chaque instance `facetKey` doit satisfaire sa sélection. */
export function matchesCategoryFilterByFacet(
  record: CanonicalRecord,
  filterByFacet: Readonly<Record<string, readonly string[]>>
): boolean {
  for (const [facetKey, wantedList] of Object.entries(filterByFacet)) {
    if (!wantedList || wantedList.length === 0) continue;
    if (!matchesCategoryIds(record, new Set(wantedList), facetKey)) {
      return false;
    }
  }
  return true;
}

function matchesSingleDateFieldRange(
  iso: string | null,
  utcMs: number | null,
  range: PaginatedDateRangeFilter
): boolean {
  const hasFromIso = typeof range.fromIso === 'string' && range.fromIso.trim().length > 0;
  const hasToIso = typeof range.toIso === 'string' && range.toIso.trim().length > 0;
  const hasFromMs = typeof range.fromUtcMs === 'number' && Number.isFinite(range.fromUtcMs);
  const hasToMs = typeof range.toUtcMs === 'number' && Number.isFinite(range.toUtcMs);
  if (!hasFromIso && !hasToIso && !hasFromMs && !hasToMs) return true;

  if (iso === null && utcMs === null) {
    return range.includeUndated === true;
  }
  if (hasFromIso) {
    if (iso === null || iso < range.fromIso!.trim()) return false;
  }
  if (hasToIso) {
    const trimmed = range.toIso!.trim();
    const upper = ISO_DATE_ONLY_REGEX.test(trimmed) ? `${trimmed}T23:59:59.999` : trimmed;
    if (iso === null || iso > upper) return false;
  }
  if (hasFromMs) {
    if (utcMs === null || utcMs < Math.trunc(range.fromUtcMs!)) return false;
  }
  if (hasToMs) {
    if (utcMs === null || utcMs > Math.trunc(range.toUtcMs!)) return false;
  }
  return true;
}

/** Évalue en RAM `dateRange` pour `'primary'`, `'custom:*'`, `'start'`, `'due'`, `'end'` ou `'any'`. */
export function matchesDateRangeInRam(
  record: CanonicalRecord,
  range: PaginatedDateRangeFilter,
  primaryDateField: RecurrenceAnchorKey
): boolean {
  const resolvedField = range.field === 'primary' ? primaryDateField : range.field;
  if (resolvedField === 'any') {
    const fields: RecurrenceAnchorKey[] = ['start', 'due', 'end'];
    if (primaryDateField.startsWith('custom:')) fields.push(primaryDateField);
    let hasAnyDate = false;
    for (const f of fields) {
      const iso = readRecordPrimaryDateIso(record, f);
      const ms = readRecordPrimaryDateUtcMs(record, f);
      if (iso !== null || ms !== null) hasAnyDate = true;
      if ((iso !== null || ms !== null) && matchesSingleDateFieldRange(iso, ms, { ...range, includeUndated: false })) {
        return true;
      }
    }
    return !hasAnyDate && range.includeUndated === true;
  }

  const target = normalizePrimaryDateField(resolvedField);
  const iso = readRecordPrimaryDateIso(record, target);
  const ms = readRecordPrimaryDateUtcMs(record, target);
  return matchesSingleDateFieldRange(iso, ms, range);
}

export function matchesFacetFilters(
  record: CanonicalRecord,
  facetFilters: Readonly<Record<string, JsonValue>>
): boolean {
  for (const [path, expected] of Object.entries(facetFilters)) {
    const dotIdx = path.indexOf('.');
    if (dotIdx > 0) {
      const facetObj = record.facets[path.slice(0, dotIdx)];
      if (
        !isPlainJsonObject(facetObj) ||
        !deepJsonEqual(facetObj[path.slice(dotIdx + 1)], expected)
      ) {
        return false;
      }
    } else if (!deepJsonEqual(record.facets[path], expected)) {
      return false;
    }
  }
  return true;
}

/**
 * Construit le texte recherchable complet d'une fiche (titre, description, notes, facettes
 * et libellés résolus des catégories / priorités / statuts du Carnet, `Q12`).
 */
export function buildRecordSearchHaystack(
  record: CanonicalRecord,
  spaceMeta?: CarnetQuerySpaceMeta,
  dynamicPriorityCtx?: {
    readonly primaryDateField: RecurrenceAnchorKey;
    readonly nowMs: number;
    readonly todayIso: string;
  }
): readonly (string | null)[] {
  const core = isPlainJsonObject(record.facets.core) ? record.facets.core : null;
  const desc = core && typeof core.description === 'string' ? core.description : null;
  const notes = core && typeof core.notes === 'string' ? core.notes : null;
  const extraLabels: string[] = [];

  const statusFr = STATUS_LABELS_FR[record.statusCode];
  if (statusFr) extraLabels.push(statusFr);
  if (spaceMeta) {
    const customStatusId =
      (isPlainJsonObject(record.facets.statuts) && typeof record.facets.statuts.customStatusId === 'string'
        ? record.facets.statuts.customStatusId.trim()
        : '') ||
      (core && typeof core.customStatusId === 'string' ? core.customStatusId.trim() : '');
    if (customStatusId) {
      const lbl = spaceMeta.statusLabels.get(customStatusId);
      if (lbl) extraLabels.push(lbl);
    }

    if (spaceMeta.prioritesEnabled) {
      const effPrio = dynamicPriorityCtx
        ? resolveEffectivePriorityForCarnet(
            record,
            dynamicPriorityCtx.primaryDateField,
            dynamicPriorityCtx.nowMs,
            dynamicPriorityCtx.todayIso,
            { prioritiesEnabled: true }
          )
        : record.priorityCode;
      if (effPrio && PRIORITY_LABELS_FR[effPrio]) extraLabels.push(PRIORITY_LABELS_FR[effPrio]);
      if (record.priorityCode && record.priorityCode !== effPrio && PRIORITY_LABELS_FR[record.priorityCode]) {
        extraLabels.push(PRIORITY_LABELS_FR[record.priorityCode]);
      }
      const customPrioId =
        isPlainJsonObject(record.facets.priorites) && typeof record.facets.priorites.customPriorityId === 'string'
          ? record.facets.priorites.customPriorityId.trim()
          : '';
      if (customPrioId) {
        const lbl = spaceMeta.priorityLabels.get(customPrioId);
        if (lbl) extraLabels.push(lbl);
      }
    }

    if (spaceMeta.categoryLabelsByFacet.size > 0 || spaceMeta.categoryLabels.size > 0) {
      for (const [key, val] of Object.entries(record.facets)) {
        if (!isPlainJsonObject(val) || (key !== 'categories' && !key.startsWith('categories:'))) {
          continue;
        }
        const catIds = new Set<string>();
        collectCategoryIdsFromFacetObject(val, catIds);
        const perFacet = spaceMeta.categoryLabelsByFacet.get(key);
        for (const cid of catIds) {
          const lbl = perFacet?.get(cid) ?? spaceMeta.categoryLabels.get(cid);
          if (lbl) extraLabels.push(lbl);
        }
      }
    }
  } else if (record.priorityCode && PRIORITY_LABELS_FR[record.priorityCode]) {
    extraLabels.push(PRIORITY_LABELS_FR[record.priorityCode]);
  }

  return [record.title, desc, notes, extractFtsBodyText(record.facets), ...extraLabels];
}

function extractSortableScalar(raw: JsonValue | undefined): string | number | boolean | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (isPlainJsonObject(raw)) {
    const candidate = raw.value ?? raw.date ?? raw.local;
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      return trimmed.length > 0 ? trimmed : null;
    }
    if (typeof candidate === 'number') return Number.isFinite(candidate) ? candidate : null;
    if (typeof candidate === 'boolean') return candidate;
  }
  return null;
}

export function readRecordFacetSortValue(
  record: CanonicalRecord,
  sortFacetKey: string
): string | number | boolean | null {
  const normalizedPath = sortFacetKey.startsWith('facets.')
    ? sortFacetKey.slice('facets.'.length)
    : sortFacetKey;
  if (!normalizedPath) return null;

  const segments = normalizedPath.split('.');
  let current: JsonValue | undefined = record.facets[segments[0]];
  for (let i = 1; i < segments.length; i += 1) {
    if (!isPlainJsonObject(current)) {
      current = undefined;
      break;
    }
    current = current[segments[i]];
  }

  const direct = extractSortableScalar(current);
  if (direct !== null) return direct;

  if (segments.length === 2 && segments[0] === 'custom') {
    const fieldKey = segments[1];
    const cfObj = record.facets.customFields;
    if (isPlainJsonObject(cfObj)) {
      const fromCustomFields = extractSortableScalar(cfObj[fieldKey]);
      if (fromCustomFields !== null) return fromCustomFields;
    }
    return extractSortableScalar(record.facets[fieldKey]);
  }
  return null;
}

function compareStr(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function compareRankAndId(left: CanonicalRecord, right: CanonicalRecord): number {
  const rankCmp = compareStr(left.rankKey, right.rankKey);
  if (rankCmp !== 0) return rankCmp;
  return compareStr(left.id, right.id);
}

/**
 * Compare deux fiches par valeur de facette (`sortBy: 'facet'` + `sortFacetKey`, `1A`).
 * Les valeurs absentes (`null`) sont toujours placées en fin de liste,
 * puis tie-break strict sur `rankKey ASC` et `id ASC` (aligné SQLite).
 */
export function compareRecordsByFacet(
  left: CanonicalRecord,
  right: CanonicalRecord,
  sortFacetKey: string,
  direction: PaginatedSortDirection
): number {
  const leftVal = readRecordFacetSortValue(left, sortFacetKey);
  const rightVal = readRecordFacetSortValue(right, sortFacetKey);

  if (leftVal === null && rightVal === null) {
    return compareRankAndId(left, right);
  }
  if (leftVal === null) return 1;
  if (rightVal === null) return -1;

  let cmp = 0;
  if (typeof leftVal === 'number' && typeof rightVal === 'number') {
    cmp = leftVal - rightVal;
  } else if (typeof leftVal === 'boolean' && typeof rightVal === 'boolean') {
    cmp = Number(leftVal) - Number(rightVal);
  } else {
    cmp = compareStr(String(leftVal).toLowerCase(), String(rightVal).toLowerCase());
  }

  if (cmp !== 0) {
    return direction === 'desc' ? -cmp : cmp;
  }
  return compareRankAndId(left, right);
}
