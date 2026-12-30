/**
 * @file src/ui-kit/viewFiltersStateHelpers.ts
 * @description Types et helpers purs légers de l'état des filtres de vue (`<= 3 Ko`).
 *   Permet au chargeur initial et au moteur de rendu de manipuler `ViewFiltersState`
 *   sans importer le panneau DOM `viewFiltersAndZoomPanel.ts` au démarrage.
 */

import type {
  CarnetToneId,
  PriorityCode,
  SystemStatusCode,
} from '../contracts/core.ts';

export type ViewSearchMode = 'simple' | 'boolean' | 'regex';
export type ViewSortBy = 'primary_date' | 'rank' | 'due' | 'start' | 'priority' | 'title' | 'updated';
export type ViewSortDir = 'asc' | 'desc';

export interface ViewFiltersDateRange {
  readonly fromIso: string | null;
  readonly toIso: string | null;
}

export interface ViewFiltersState {
  readonly searchQuery: string;
  readonly searchMode: ViewSearchMode;
  readonly statusFilter: readonly SystemStatusCode[];
  readonly priorityFilter: readonly (PriorityCode | 'none')[];
  readonly categoryFilter: readonly string[];
  readonly dateRange: ViewFiltersDateRange;
  readonly sortBy: ViewSortBy;
  readonly sortDir: ViewSortDir;
  readonly showCompleted: boolean;
  readonly showArchivable: boolean;
  readonly showRecurrences: boolean;
}

export interface ViewFiltersCategoryOption {
  readonly id: string;
  readonly label: string;
  readonly toneId?: CarnetToneId;
}

export interface SearchQueryValidationResult {
  readonly ok: boolean;
  readonly errorMessage?: string;
}

/** Crée un état `ViewFiltersState` par défaut propre et immuable. */
export function createDefaultViewFiltersState(
  overrides?: Partial<ViewFiltersState>
): ViewFiltersState {
  return {
    searchQuery: overrides?.searchQuery ?? '',
    searchMode: overrides?.searchMode ?? 'simple',
    statusFilter: overrides?.statusFilter ? [...overrides.statusFilter] : [],
    priorityFilter: overrides?.priorityFilter ? [...overrides.priorityFilter] : [],
    categoryFilter: overrides?.categoryFilter ? [...overrides.categoryFilter] : [],
    dateRange: {
      fromIso: overrides?.dateRange?.fromIso ?? null,
      toIso: overrides?.dateRange?.toIso ?? null,
    },
    sortBy: overrides?.sortBy ?? 'primary_date',
    sortDir: overrides?.sortDir ?? 'asc',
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
  if (state.statusFilter.length > 0) {
    count += 1;
  }
  if (state.priorityFilter.length > 0) {
    count += 1;
  }
  if (state.categoryFilter.length > 0) {
    count += 1;
  }
  const fromIso = state.dateRange?.fromIso ?? null;
  const toIso = state.dateRange?.toIso ?? null;
  const hasFrom = typeof fromIso === 'string' && fromIso.trim().length > 0;
  const hasTo = typeof toIso === 'string' && toIso.trim().length > 0;
  if (hasFrom || hasTo) {
    count += 1;
  }
  return count;
}
