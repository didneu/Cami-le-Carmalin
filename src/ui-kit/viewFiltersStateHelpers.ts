/**
 * @file src/ui-kit/viewFiltersStateHelpers.ts
 * @description Types et helpers purs légers de l'état des filtres de vue (`<= 5 Ko`).
 *   Permet au chargeur initial et au moteur de rendu de manipuler `ViewFiltersState`
 *   sans importer le panneau DOM `viewFiltersAndZoomPanel.ts` au démarrage.
 */

import type {
  CarnetToneId,
  PriorityCode,
  RecurrenceFrequency,
  SystemStatusCode,
} from '../contracts/core.ts';

export type ViewSearchMode = 'simple' | 'boolean' | 'regex';
export type ViewSortBy =
  | 'primary_date'
  | 'rank'
  | 'due'
  | 'start'
  | 'priority'
  | 'status'
  | 'categorie'
  | 'duree'
  | 'title'
  | 'updated'
  | 'created';
export type ViewSortDir = 'asc' | 'desc';
export type ViewQuickDateFilter = 'overdue' | 'today' | 'this_week' | 'this_month';
export type ViewDateFilterField = 'any' | 'primary' | 'start' | 'due' | 'end' | `custom:${string}`;

export interface ViewSortCriterion {
  readonly field: ViewSortBy;
  readonly dir: ViewSortDir;
  readonly facetKey?: string;
}

export interface ViewFiltersDateRange {
  readonly fromIso: string | null;
  readonly toIso: string | null;
}

export interface ViewFiltersState {
  readonly searchQuery: string;
  readonly searchMode: ViewSearchMode;
  readonly statusFilter: readonly SystemStatusCode[];
  readonly customStatusFilter?: readonly string[];
  readonly priorityFilter: readonly (PriorityCode | 'none')[];
  readonly customPriorityFilter?: readonly string[];
  readonly categoryFilter: readonly string[];
  readonly categoryFilterByFacet?: Readonly<Record<string, readonly string[]>>;
  readonly dateRange: ViewFiltersDateRange;
  readonly dateField?: ViewDateFilterField;
  readonly quickDateFilter?: ViewQuickDateFilter | null;
  readonly onlyDuplicates?: boolean;
  readonly hasMedia?: boolean;
  readonly recurrenceUnits?: readonly RecurrenceFrequency[];
  readonly sortBy: ViewSortBy;
  readonly sortDir: ViewSortDir;
  readonly sortCriteria?: readonly ViewSortCriterion[];
  readonly showCompleted: boolean;
  readonly showArchivable: boolean;
  readonly showRecurrences: boolean;
}

export interface ViewFiltersCategoryOption {
  readonly id: string;
  readonly label: string;
  readonly toneId?: CarnetToneId;
}

export interface ViewFiltersCategoryGroup {
  readonly facetKey: string;
  readonly label: string;
  readonly items: readonly ViewFiltersCategoryOption[];
  readonly allowNoneOption?: boolean;
}

export interface ViewFiltersCustomOption {
  readonly id: string;
  readonly label: string;
}

export interface SearchQueryValidationResult {
  readonly ok: boolean;
  readonly errorMessage?: string;
  readonly warningMessage?: string;
}

export function cloneCategoryFilterByFacet(
  raw: Readonly<Record<string, readonly string[]>> | undefined
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!raw) return out;
  for (const [k, list] of Object.entries(raw)) {
    if (Array.isArray(list) && list.length > 0) {
      out[k] = [...list];
    }
  }
  return out;
}

export function normalizeSortCriteriaList(
  criteria: readonly ViewSortCriterion[] | undefined,
  fallbackField: ViewSortBy,
  fallbackDir: ViewSortDir
): ViewSortCriterion[] {
  if (Array.isArray(criteria) && criteria.length > 0) {
    return criteria.map((c) => ({
      field: c.field,
      dir: c.dir === 'desc' ? 'desc' : 'asc',
      ...(typeof c.facetKey === 'string' && c.facetKey.trim().length > 0
        ? { facetKey: c.facetKey.trim() }
        : {}),
    }));
  }
  return [{ field: fallbackField, dir: fallbackDir === 'desc' ? 'desc' : 'asc' }];
}

/** Crée un état `ViewFiltersState` par défaut propre et immuable. */
export function createDefaultViewFiltersState(
  overrides?: Partial<ViewFiltersState>
): ViewFiltersState {
  const rawCriteria = overrides?.sortCriteria;
  const sortBy = overrides?.sortBy ?? rawCriteria?.[0]?.field ?? 'primary_date';
  const sortDir = overrides?.sortDir ?? rawCriteria?.[0]?.dir ?? 'asc';
  const sortCriteria = normalizeSortCriteriaList(rawCriteria, sortBy, sortDir);
  return {
    searchQuery: overrides?.searchQuery ?? '',
    searchMode: overrides?.searchMode ?? 'simple',
    statusFilter: overrides?.statusFilter ? [...overrides.statusFilter] : [],
    customStatusFilter: overrides?.customStatusFilter ? [...overrides.customStatusFilter] : [],
    priorityFilter: overrides?.priorityFilter ? [...overrides.priorityFilter] : [],
    customPriorityFilter: overrides?.customPriorityFilter ? [...overrides.customPriorityFilter] : [],
    categoryFilter: overrides?.categoryFilter ? [...overrides.categoryFilter] : [],
    categoryFilterByFacet: cloneCategoryFilterByFacet(overrides?.categoryFilterByFacet),
    dateRange: {
      fromIso: overrides?.dateRange?.fromIso ?? null,
      toIso: overrides?.dateRange?.toIso ?? null,
    },
    dateField: overrides?.dateField ?? 'any',
    quickDateFilter: overrides?.quickDateFilter ?? null,
    onlyDuplicates: Boolean(overrides?.onlyDuplicates),
    hasMedia: Boolean(overrides?.hasMedia),
    recurrenceUnits: overrides?.recurrenceUnits ? [...overrides.recurrenceUnits] : [],
    sortBy: sortCriteria[0].field,
    sortDir: sortCriteria[0].dir,
    sortCriteria,
    showCompleted: overrides?.showCompleted ?? false,
    showArchivable: overrides?.showArchivable ?? false,
    showRecurrences: overrides?.showRecurrences ?? false,
  };
}

export const DEFAULT_VIEW_FILTERS: ViewFiltersState = createDefaultViewFiltersState();

/**
 * Compte les critères de filtre actifs dans `state`.
 * Ne compte jamais `includeTrashed` (dissocié selon `G.3`).
 */
export function countActiveViewFilters(state: ViewFiltersState): number {
  let count = 0;
  if (typeof state.searchQuery === 'string' && state.searchQuery.trim().length > 0) {
    count += 1;
  }
  if (state.statusFilter.length > 0 || (state.customStatusFilter?.length ?? 0) > 0) {
    count += 1;
  }
  if (state.priorityFilter.length > 0 || (state.customPriorityFilter?.length ?? 0) > 0) {
    count += 1;
  }
  const hasCatByFacet = Boolean(
    state.categoryFilterByFacet &&
      Object.values(state.categoryFilterByFacet).some((arr) => Array.isArray(arr) && arr.length > 0)
  );
  if (state.categoryFilter.length > 0 || hasCatByFacet) {
    count += 1;
  }
  const fromIso = state.dateRange?.fromIso ?? null;
  const toIso = state.dateRange?.toIso ?? null;
  const hasFrom = typeof fromIso === 'string' && fromIso.trim().length > 0;
  const hasTo = typeof toIso === 'string' && toIso.trim().length > 0;
  if (hasFrom || hasTo) {
    count += 1;
  }
  if (state.quickDateFilter) {
    count += 1;
  }
  if (state.onlyDuplicates) {
    count += 1;
  }
  if (state.hasMedia) {
    count += 1;
  }
  if ((state.recurrenceUnits?.length ?? 0) > 0) {
    count += 1;
  }
  return count;
}
