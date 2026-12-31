/**
 * @file src/compute/searchAncestorBranches.ts
 * @description Isolation et remontée des branches ancêtres WBS lors d'une recherche active
 *   (parité v1 `expandIsolatedSearchBranchElements`, fonction pure sans DOM avec garde anti-cycle).
 */

import type { CanonicalRecord } from '../contracts/store.ts';

/** Limite défensive de remontée WBS anti-boucle infinie sur données corrompues. */
const MAX_ANCESTOR_WALK_DEPTH = 64;

/** Résultat pur de l'expansion des ancêtres WBS d'une recherche active. */
export interface ExpandedSearchBranchesResult {
  readonly recordsWithAncestors: CanonicalRecord[];
  readonly directMatchIds: Set<string>;
  readonly ancestorIds: Set<string>;
}

/**
 * Pour chaque élément trouvé par la recherche (`matchedRecords`), remonte sa chaîne
 * `parentId` dans `allCarnetRecords` (avec garde anti-cycle) afin d'inclure ses ancêtres
 * WBS dans l'arborescence affichée sans polluer avec les branches sœurs non concernées.
 */
export function expandSearchAncestorBranches(
  matchedRecords: readonly CanonicalRecord[],
  allCarnetRecords: readonly CanonicalRecord[]
): ExpandedSearchBranchesResult {
  const directMatchIds = new Set<string>();
  const ancestorIds = new Set<string>();

  if (matchedRecords.length === 0) {
    return {
      recordsWithAncestors: [],
      directMatchIds,
      ancestorIds,
    };
  }

  const byId = new Map<string, CanonicalRecord>();
  for (const rec of allCarnetRecords) {
    byId.set(rec.id, rec);
  }
  for (const rec of matchedRecords) {
    directMatchIds.add(rec.id);
    if (!byId.has(rec.id)) {
      byId.set(rec.id, rec);
    }
  }

  const includedIds = new Set<string>(directMatchIds);
  for (const rec of matchedRecords) {
    const visited = new Set<string>([rec.id]);
    let curParentId = rec.parentId;
    while (
      typeof curParentId === 'string' &&
      curParentId.length > 0 &&
      !visited.has(curParentId) &&
      visited.size <= MAX_ANCESTOR_WALK_DEPTH
    ) {
      visited.add(curParentId);
      const parent = byId.get(curParentId);
      if (!parent) break;
      includedIds.add(parent.id);
      if (!directMatchIds.has(parent.id)) {
        ancestorIds.add(parent.id);
      }
      curParentId = parent.parentId;
    }
  }

  const recordsWithAncestors: CanonicalRecord[] = [];
  const emitted = new Set<string>();
  for (const rec of allCarnetRecords) {
    if (includedIds.has(rec.id) && !emitted.has(rec.id)) {
      emitted.add(rec.id);
      recordsWithAncestors.push(rec);
    }
  }
  for (const rec of matchedRecords) {
    if (!emitted.has(rec.id)) {
      emitted.add(rec.id);
      recordsWithAncestors.push(rec);
    }
  }

  return {
    recordsWithAncestors,
    directMatchIds,
    ancestorIds,
  };
}
