/**
 * @file src/ui-kit/viewFiltersTypes.ts
 * @description Types partagés et prédicats purs du panneau « Affichage & Filtres »
 *   (`G.4` + `I.13`, strict DAG `ui-kit`, `<= 180` lignes).
 */

import type {
  ButtonLabelMode,
  CarnetToneId,
  PriorityCode,
  SystemStatusCode,
} from '../contracts/core.ts';
import type { DeviceZoomPrefs } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { NavigationOverlayStack, OverlayCloseReason } from './modalStack.ts';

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

export interface ViewFiltersAndZoomPanelOptions {
  readonly initialFilters: ViewFiltersState;
  readonly defaultFilters?: ViewFiltersState;
  readonly initialZoomPrefs: DeviceZoomPrefs;
  readonly enabledModules: readonly string[];
  readonly categoryOptions?: readonly ViewFiltersCategoryOption[];
  readonly isSmallScreen?: boolean;
  readonly isZoomShortcutPinned?: boolean;
  readonly triggerLabelMode?: ButtonLabelMode;
  readonly hideTrigger?: boolean;
  readonly validateSearchQuery?: (
    query: string,
    mode: ViewSearchMode
  ) => SearchQueryValidationResult;
  readonly onChange: (nextFilters: ViewFiltersState) => void;
  readonly onZoomChange: (nextPrefs: DeviceZoomPrefs) => void;
  readonly onTogglePinnedShortcut?: (pinned: boolean) => void;
  readonly onOpen?: () => void;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly win?: Window;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

export interface ViewFiltersAndZoomPanelController {
  readonly triggerButton: HTMLButtonElement;
  readonly element: HTMLDivElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  open(): void;
  close(reason?: OverlayCloseReason): void;
  isOpen(): boolean;
  getFilters(): ViewFiltersState;
  setFilters(next: ViewFiltersState): void;
  getZoomPrefs(): DeviceZoomPrefs;
  setZoomPrefs(next: DeviceZoomPrefs): void;
  setEnabledModules(
    modules: readonly string[],
    categories?: readonly ViewFiltersCategoryOption[]
  ): void;
  setPinnedShortcut(pinned: boolean): void;
}

export function detectSmallScreen(override: boolean | undefined, win: Window | null): boolean {
  if (typeof override === 'boolean') return override;
  if (win && typeof win.matchMedia === 'function') {
    try {
      return win.matchMedia('(max-width: 640px)').matches;
    } catch {
      return false;
    }
  }
  return false;
}

export function hasModuleActive(enabledModules: readonly string[], key: string): boolean {
  return enabledModules.some((mod) => mod === key || mod.startsWith(`${key}:`));
}

export function cloneFiltersState(src: ViewFiltersState): ViewFiltersState {
  return {
    searchQuery: src.searchQuery,
    searchMode: src.searchMode,
    statusFilter: [...src.statusFilter],
    priorityFilter: [...src.priorityFilter],
    categoryFilter: [...src.categoryFilter],
    dateRange: {
      fromIso: src.dateRange?.fromIso ?? null,
      toIso: src.dateRange?.toIso ?? null,
    },
    sortBy: src.sortBy,
    sortDir: src.sortDir,
    showCompleted: Boolean(src.showCompleted),
    showArchivable: Boolean(src.showArchivable),
    showRecurrences: Boolean(src.showRecurrences),
  };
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

export function fallbackValidateSearchQuery(
  query: string,
  mode: ViewSearchMode,
  t: I18nContract
): SearchQueryValidationResult {
  const trimmed = query.trim();
  if (trimmed.length === 0 || mode === 'simple') {
    return { ok: true };
  }
  if (mode === 'regex') {
    try {
      new RegExp(trimmed);
      return { ok: true };
    } catch {
      return { ok: false, errorMessage: t.t('filters.error_invalid_regex') };
    }
  }
  let quotes = 0;
  let depth = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '"') quotes += 1;
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (depth < 0) return { ok: false, errorMessage: t.t('filters.error_invalid_boolean') };
  }
  if (quotes % 2 !== 0 || depth !== 0) {
    return { ok: false, errorMessage: t.t('filters.error_invalid_boolean') };
  }
  return { ok: true };
}

export function setFilterCalloutMessage(el: HTMLElement, message: string | null): void {
  el.replaceChildren();
  if (message && message.trim().length > 0) {
    const msg = el.ownerDocument.createElement('p');
    msg.className = 'cami-callout-explain-why';
    msg.textContent = message;
    el.appendChild(msg);
    el.removeAttribute('hidden');
  } else {
    el.setAttribute('hidden', '');
  }
}
