/**
 * @file src/data-engine/recordsQueryRamHelpers.ts
 * @description Helpers purs de filtrage facettes/catégories/récurrences, extraction de
 *   texte recherchable et tri RAM par facette (`sortBy: 'facet'` + `sortFacetKey`, `I.3` / `1A`).
 *   Extrait de `recordsQueryEngine.ts` pour préserver le seuil préventif `<= 450` l.
 */

import type { JsonObject, JsonValue } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type {
  PaginatedPriorityFilterItem,
  PaginatedSortDirection,
  RecurrenceAnchorKey,
} from '../contracts/workerQueries.ts';
import {
  isRecordPrimaryDateOverdue,
  normalizePrimaryDateField,
  resolveEffectivePriorityForCarnet,
} from '../compute/primaryDateMath.ts';
import { deepJsonEqual, isPlainJsonObject } from './hlcFieldMerger.ts';
import { extractFtsBodyText } from './recordMappers.ts';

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
 * Évalue en RAM `priorityFilter` lorsque `'critique_dynamic'` cible une
 * `primaryDateField` personnalisée (`'custom:*'`) via `primaryDateMath.ts` (`3.C1`).
 */
export function matchesPriorityFilterWithPrimaryDate(
  record: CanonicalRecord,
  priorityFilter: readonly PaginatedPriorityFilterItem[],
  primaryDateField: RecurrenceAnchorKey | string | undefined,
  nowMs: number,
  todayIso?: string
): boolean {
  const normalizedField = normalizePrimaryDateField(primaryDateField);
  const effectiveTodayIso = todayIso ?? formatLocalDateOnlyFromMs(nowMs);

  for (const item of priorityFilter) {
    if (item === 'none') {
      if (record.priorityCode === null || record.priorityCode === undefined) {
        return true;
      }
      continue;
    }
    if (item === 'critique_dynamic') {
      const effectivePriority = resolveEffectivePriorityForCarnet(
        record,
        normalizedField,
        nowMs,
        effectiveTodayIso
      );
      if (
        effectivePriority === 'critique' ||
        (record.priorityCode !== 'super' &&
          isRecordPrimaryDateOverdue(record, normalizedField, nowMs, effectiveTodayIso))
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

export function isRecordRecurring(record: CanonicalRecord): boolean {
  const facet = record.facets.recurrences;
  if (!isPlainJsonObject(facet)) return false;
  return (
    isPlainJsonObject(facet.rule) ||
    (typeof facet.frequency === 'string' && facet.frequency.trim().length > 0)
  );
}

export function matchesCategoryIds(
  record: CanonicalRecord,
  wantedSet: ReadonlySet<string>
): boolean {
  for (const [key, value] of Object.entries(record.facets)) {
    if (!isPlainJsonObject(value) || (key !== 'categories' && !key.startsWith('categories:'))) {
      continue;
    }
    const facet = value as JsonObject;
    if (typeof facet.categoryId === 'string' && wantedSet.has(facet.categoryId)) return true;
    if (typeof facet.value === 'string' && wantedSet.has(facet.value)) return true;
    for (const arr of [facet.categoryIds, facet.ids, facet.values]) {
      if (Array.isArray(arr) && arr.some((item) => typeof item === 'string' && wantedSet.has(item))) {
        return true;
      }
    }
  }
  return false;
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

export function buildRecordSearchHaystack(record: CanonicalRecord): readonly (string | null)[] {
  const core = isPlainJsonObject(record.facets.core) ? record.facets.core : null;
  const desc = core && typeof core.description === 'string' ? core.description : null;
  const notes = core && typeof core.notes === 'string' ? core.notes : null;
  return [record.title, desc, notes, extractFtsBodyText(record.facets)];
}

/**
 * Résout une valeur scalaire triable depuis `record.facets` via une clé `facetKey`
 * (`'finance.amountCents'`, `'custom.order'`, `'etats_personnalises:<uuid>.label'`, etc.).
 */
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
