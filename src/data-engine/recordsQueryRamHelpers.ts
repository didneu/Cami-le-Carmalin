/**
 * @file src/data-engine/recordsQueryRamHelpers.ts
 * @description Helpers purs de filtrage facettes/catégories/récurrences, extraction de
 *   texte recherchable et tri RAM par facette (`sortBy: 'facet'` + `sortFacetKey`, `I.3` / `1A`).
 *   Extrait de `recordsQueryEngine.ts` pour préserver le seuil préventif `<= 450` l.
 */

import type { JsonObject, JsonValue } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type { PaginatedSortDirection } from '../contracts/workerQueries.ts';
import { deepJsonEqual, isPlainJsonObject } from './hlcFieldMerger.ts';
import { extractFtsBodyText } from './recordMappers.ts';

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
    if (!isPlainJsonObject(current)) return null;
    current = current[segments[i]];
  }

  if (current === undefined || current === null) return null;
  if (typeof current === 'number') return Number.isFinite(current) ? current : null;
  if (typeof current === 'string' || typeof current === 'boolean') return current;
  return null;
}

/**
 * Compare deux fiches par valeur de facette (`sortBy: 'facet'` + `sortFacetKey`, `1A`).
 * Les valeurs absentes (`null`) sont toujours placées en fin de liste, puis tie-break sur `id ASC`.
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
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  }
  if (leftVal === null) return 1;
  if (rightVal === null) return -1;

  let cmp = 0;
  if (typeof leftVal === 'number' && typeof rightVal === 'number') {
    cmp = leftVal - rightVal;
  } else if (typeof leftVal === 'boolean' && typeof rightVal === 'boolean') {
    cmp = Number(leftVal) - Number(rightVal);
  } else {
    const leftText = String(leftVal).toLowerCase();
    const rightText = String(rightVal).toLowerCase();
    cmp = leftText < rightText ? -1 : leftText > rightText ? 1 : 0;
  }

  if (cmp !== 0) {
    return direction === 'desc' ? -cmp : cmp;
  }
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}
