/**
 * @file src/views/list/listViewWbsHelpers.ts
 * @description Helpers purs sans DOM pour la Vue Liste WBS (sous-tranche 4.1b.8) :
 *   arborescence déterministe triée par `rankKey` avec garde anti-cycle `parentId`,
 *   calcul de clé fractionnaire `rank_key` voisine et résolution stricte des 5 états
 *   vides `G.3` (`REGLES_UI_UX.md §6.2 & §7`).
 */

import type { PriorityCode } from '../../contracts/core.ts';
import type { ProjectedListOccurrenceMeta } from '../../contracts/plugins.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../../contracts/workerQueries.ts';
import {
  normalizePrimaryDateField,
  resolveEffectivePriorityForCarnet,
} from '../../compute/primaryDateMath.ts';
import { generateRankKeyBetween } from '../../compute/rankKey.ts';

export {
  expandSearchAncestorBranches,
  type ExpandedSearchBranchesResult,
} from '../../compute/searchAncestorBranches.ts';

/** Profondeur maximale bornée afin de prévenir tout dépassement de pile. */
export const MAX_WBS_DEPTH = 32;

/** Représentation d'une ligne WBS prête au rendu dans la Vue Liste. */
export interface WbsVisibleRow {
  readonly record: CanonicalRecord;
  readonly parentId: string | null;
  readonly depth: number;
  readonly childCount: number;
  readonly hasChildren: boolean;
  readonly isExpanded: boolean;
  readonly isOrphanParent: boolean;
}

/** Les 5 états vides strictement distincts `G.3` de la Vue Liste. */
export type ListEmptyStateKind =
  | 'trash_empty'
  | 'filtered_empty'
  | 'hidden_by_defaults'
  | 'readonly_empty'
  | 'carnet_empty';

/** Paramètres de résolution de l'état vide `G.3`. */
export interface ListEmptyStateParams {
  readonly totalInCarnet: number;
  readonly visibleCount: number;
  readonly includeTrashed: boolean;
  readonly hasActiveFilters: boolean;
  readonly hiddenByDefaultsCount: number;
  readonly readOnly: boolean;
}

function compareByRankKey(a: CanonicalRecord, b: CanonicalRecord): number {
  const rankA = typeof a.rankKey === 'string' ? a.rankKey : '';
  const rankB = typeof b.rankKey === 'string' ? b.rankKey : '';
  if (rankA < rankB) return -1;
  if (rankA > rankB) return 1;
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

function isRecordObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Construit les lignes WBS visibles triées par `rankKey` en protégeant contre
 * tout cycle corrompu (`A.parentId = B`, `B.parentId = A` ou auto-référence).
 * Les éléments d'un cycle sont promus à la racine sans jamais boucler ni disparaître.
 */
export function buildVisibleWbsRows(
  records: readonly CanonicalRecord[],
  expandedIds: ReadonlySet<string>,
  projectedOccurrences?: Readonly<Record<string, ProjectedListOccurrenceMeta>>
): WbsVisibleRow[] {
  if (records.length === 0) return [];

  const byId = new Map<string, CanonicalRecord>();
  for (const rec of records) {
    byId.set(rec.id, rec);
  }

  const childrenMap = new Map<string, CanonicalRecord[]>();
  const roots: CanonicalRecord[] = [];
  const orphanIds = new Set<string>();

  for (const rec of records) {
    const parentId = rec.parentId;
    if (typeof parentId === 'string' && parentId.length > 0 && parentId !== rec.id) {
      if (byId.has(parentId)) {
        let bucket = childrenMap.get(parentId);
        if (!bucket) {
          bucket = [];
          childrenMap.set(parentId, bucket);
        }
        bucket.push(rec);
        continue;
      }
      orphanIds.add(rec.id);
    }
    roots.push(rec);
  }

  const rows: WbsVisibleRow[] = [];
  const visited = new Set<string>();

  const emitSubtree = (
    node: CanonicalRecord,
    depth: number,
    effectiveParentId: string | null,
    isOrphanParent: boolean
  ): void => {
    if (visited.has(node.id)) return;
    visited.add(node.id);

    const children = childrenMap.get(node.id) ?? [];
    const childCount = projectedOccurrences
      ? children.filter((child) => projectedOccurrences[child.id]?.isVirtualOccurrence !== true).length
      : children.length;
    const hasChildren = children.length > 0;
    const isExpanded = hasChildren && expandedIds.has(node.id);
    const boundedDepth = Math.min(depth, MAX_WBS_DEPTH);

    rows.push({
      record: node,
      parentId: effectiveParentId,
      depth: boundedDepth,
      childCount,
      hasChildren,
      isExpanded,
      isOrphanParent,
    });

    if (hasChildren && isExpanded) {
      for (const child of children) {
        emitSubtree(child, boundedDepth + 1, node.id, false);
      }
    }
  };

  for (const root of roots) {
    emitSubtree(root, 0, null, orphanIds.has(root.id));
  }

  // Garde anti-cycle : tout élément encore non visité fait partie d'un cycle fermé
  // ou descend d'un cycle replié ; on ne promeut que les cycles réellement isolés.
  const reachable = new Set<string>();
  const markReachable = (nodeId: string): void => {
    if (reachable.has(nodeId)) return;
    reachable.add(nodeId);
    const kids = childrenMap.get(nodeId) ?? [];
    for (const kid of kids) {
      markReachable(kid.id);
    }
  };
  for (const root of roots) {
    markReachable(root.id);
  }

  const cycleCandidates = records.filter((rec) => !reachable.has(rec.id));
  for (const candidate of cycleCandidates) {
    if (!visited.has(candidate.id)) {
      emitSubtree(candidate, 0, null, true);
    }
  }

  return rows;
}

/** Retourne tous les identifiants présents (y compris sous des parents repliés). */
export function collectAllRecordIds(records: readonly CanonicalRecord[]): Set<string> {
  const ids = new Set<string>();
  for (const rec of records) {
    ids.add(rec.id);
  }
  return ids;
}

/**
 * Filtre le compteur d'occurrences masquées pour ne pas annoncer d'occurrences
 * inaccessibles lorsque toutes les fiches maîtres récurrentes sont sous un parent WBS replié.
 */
export function resolveAccessibleHiddenRecurrencesCount(
  records: readonly CanonicalRecord[],
  expandedIds: ReadonlySet<string>,
  hiddenRecurrencesCount: number
): number {
  const safeCount = Math.max(0, hiddenRecurrencesCount);
  if (safeCount === 0 || records.length === 0) return safeCount;

  const allMasters = records.filter(
    (rec) => !rec.recurrenceOriginKey && resolveRecordRecurrenceState(rec).isRecurring
  );
  if (allMasters.length === 0) return safeCount;

  const activeMasters = allMasters.filter(
    (rec) =>
      rec.deletedAt === null &&
      rec.trashedAtMs === null &&
      rec.archivedAtMs === null &&
      rec.statusCode !== 'termine' &&
      rec.statusCode !== 'archivable' &&
      rec.statusCode !== 'supprime'
  );
  if (activeMasters.length === 0) return 0;

  const visibleIds = new Set(
    buildVisibleWbsRows(records, expandedIds).map((row) => row.record.id)
  );
  return activeMasters.some((rec) => visibleIds.has(rec.id)) ? safeCount : 0;
}

/**
 * Retourne les frères directs triés par `rankKey` d'un élément donné.
 * Les orphelins et racines partagent la fratrie racine (`null`).
 */
export function getDirectSiblings(
  records: readonly CanonicalRecord[],
  movingId: string
): CanonicalRecord[] {
  const byId = new Map<string, CanonicalRecord>();
  for (const rec of records) {
    byId.set(rec.id, rec);
  }
  const target = byId.get(movingId);
  if (!target) return [];

  const targetParent =
    target.parentId && target.parentId !== target.id && byId.has(target.parentId)
      ? target.parentId
      : null;

  return records
    .filter((rec) => {
      const recParent =
        rec.parentId && rec.parentId !== rec.id && byId.has(rec.parentId) ? rec.parentId : null;
      return recParent === targetParent;
    })
    .sort(compareByRankKey);
}

/**
 * Calcule la nouvelle clé `rank_key` pour déplacer `movingId` vers `targetIndex`
 * dans sa fratrie `siblings`, sans renuméroter les autres éléments.
 * Retourne `null` si le déplacement est invalide, hors bornes ou sans effet.
 */
export function computeReorderRankKey(
  siblings: readonly CanonicalRecord[],
  movingId: string,
  targetIndex: number
): string | null {
  if (siblings.length <= 1) return null;

  const sorted = [...siblings].sort(compareByRankKey);
  const currentIndex = sorted.findIndex((item) => item.id === movingId);
  if (currentIndex === -1) return null;

  if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= sorted.length) {
    return null;
  }
  if (targetIndex === currentIndex) return null;

  const withoutMoving = sorted.filter((item) => item.id !== movingId);
  const prevItem = targetIndex > 0 ? withoutMoving[targetIndex - 1] : null;
  const nextItem = targetIndex < withoutMoving.length ? withoutMoving[targetIndex] : null;

  const prevKey = prevItem ? prevItem.rankKey : null;
  const nextKey = nextItem ? nextItem.rankKey : null;

  try {
    return generateRankKeyBetween(prevKey, nextKey);
  } catch {
    return null;
  }
}

/**
 * Résout strictement les 5 états vides distincts `G.3` (`REGLES_UI_UX.md §7`).
 * `trash_empty` reste prioritaire et n'est jamais confondu avec `filtered_empty`.
 */
export function resolveListEmptyStateKind(params: ListEmptyStateParams): ListEmptyStateKind | null {
  if (params.visibleCount > 0) return null;
  if (params.includeTrashed) return 'trash_empty';
  if (params.hasActiveFilters) return 'filtered_empty';
  if (params.totalInCarnet > 0 && params.hiddenByDefaultsCount > 0) return 'hidden_by_defaults';
  if (params.readOnly) return 'readonly_empty';
  return 'carnet_empty';
}

/** Teste si une brique (simple ou multi-instance `<id>:<uuid>`) est active. */
export function hasEnabledModulePrefix(
  enabledModules: readonly string[],
  briqueId: string
): boolean {
  const prefix = `${briqueId}:`;
  for (const mod of enabledModules) {
    if (mod === briqueId || mod.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

/** Détecte l'état de récurrence et d'exception d'un élément canonique. */
export function resolveRecordRecurrenceState(record: CanonicalRecord): {
  readonly isRecurring: boolean;
  readonly isException: boolean;
} {
  const facets = isRecordObject(record.facets) ? record.facets : {};
  const recFacet = isRecordObject(facets.recurrences) ? facets.recurrences : null;
  const isException =
    Boolean(recFacet && recFacet.isException === true) ||
    Boolean(recFacet && recFacet.detached === true);
  if (isException) {
    return { isRecurring: false, isException: true };
  }
  if (recFacet && (recFacet.enabled === false || recFacet.isRecurring === false)) {
    return { isRecurring: false, isException: false };
  }
  const hasOriginKey =
    typeof record.recurrenceOriginKey === 'string' && record.recurrenceOriginKey.trim().length > 0;
  const hasRule = Boolean(recFacet && isRecordObject(recFacet.rule));
  return {
    isRecurring: hasOriginKey || hasRule,
    isException: false,
  };
}

/** Extrait les identifiants de catégories associés à un élément (simple ou multi-instance). */
export function readRecordCategoryIds(record: CanonicalRecord): string[] {
  const facets = isRecordObject(record.facets) ? record.facets : {};
  const collected = new Set<string>();

  for (const [key, value] of Object.entries(facets)) {
    if (key !== 'categories' && !key.startsWith('categories:')) continue;
    if (!isRecordObject(value)) continue;
    const rawList = value.categoryIds ?? value.category_ids ?? value.ids;
    if (!Array.isArray(rawList)) continue;
    for (const item of rawList) {
      if (typeof item === 'string' && item.trim().length > 0) {
        collected.add(item.trim());
      }
    }
  }

  return Array.from(collected);
}

/**
 * Résout la priorité effective d'un élément en Vue Liste (`3.C1`) :
 * un élément actif en retard sur `primaryDateField` bascule sur `'critique'` (sauf `'super'`).
 */
export function resolveEffectiveListPriority(
  record: CanonicalRecord,
  nowMs: number = Date.now(),
  primaryDateField?: RecurrenceAnchorKey | string | null
): PriorityCode | null {
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  const d = new Date(safeNow);
  const yyyy = String(d.getFullYear()).padStart(4, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return resolveEffectivePriorityForCarnet(
    record,
    normalizePrimaryDateField(primaryDateField),
    safeNow,
    `${yyyy}-${mm}-${dd}`
  );
}

/** Extrait l'éventuel identifiant de priorité personnalisée (`facets.priorites.customPriorityId`). */
export function readRecordCustomPriorityId(record: CanonicalRecord): string | null {
  const facets = isRecordObject(record.facets) ? record.facets : {};
  const prioFacet = isRecordObject(facets.priorites) ? facets.priorites : null;
  const raw = prioFacet?.customPriorityId;
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : null;
}
