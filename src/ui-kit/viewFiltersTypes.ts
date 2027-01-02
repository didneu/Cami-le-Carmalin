/**
 * @file src/ui-kit/viewFiltersTypes.ts
 * @description Types partagés et prédicats purs du panneau « Affichage & Filtres »
 *   (`G.4` + `I.13` + `Q13`/`C3-14`/`C3-15`, strict DAG `ui-kit`, `<= 220` lignes).
 */

import type { ButtonLabelMode } from '../contracts/core.ts';
import type { BriqueFilterDescriptor, BriqueSortDescriptor } from '../contracts/plugins.ts';
import type { DeviceZoomPrefs } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { NavigationOverlayStack, OverlayCloseReason } from './modalStack.ts';
import {
  cloneCategoryFilterByFacet,
  normalizeSortCriteriaList,
  type SearchQueryValidationResult,
  type ViewDateFilterField,
  type ViewFiltersCategoryGroup,
  type ViewFiltersCategoryOption,
  type ViewFiltersCustomOption,
  type ViewFiltersState,
  type ViewSearchMode,
} from './viewFiltersStateHelpers.ts';

export {
  DEFAULT_VIEW_FILTERS,
  countActiveViewFilters,
  createDefaultViewFiltersState,
  normalizeSortCriteriaList,
  type SearchQueryValidationResult,
  type ViewDateFilterField,
  type ViewFiltersCategoryGroup,
  type ViewFiltersCategoryOption,
  type ViewFiltersCustomOption,
  type ViewFiltersDateRange,
  type ViewFiltersState,
  type ViewQuickDateFilter,
  type ViewSearchMode,
  type ViewSortBy,
  type ViewSortCriterion,
  type ViewSortDir,
} from './viewFiltersStateHelpers.ts';

export interface ViewFiltersDateFieldOption {
  readonly value: ViewDateFilterField;
  readonly label: string;
}

export interface ViewFiltersDynamicMetadata {
  readonly categoryGroups?: readonly ViewFiltersCategoryGroup[];
  readonly customStatuses?: readonly ViewFiltersCustomOption[];
  readonly customPriorities?: readonly ViewFiltersCustomOption[];
  readonly dateFieldOptions?: readonly ViewFiltersDateFieldOption[];
  readonly briqueFilterDescriptors?: readonly BriqueFilterDescriptor[];
  readonly briqueSortDescriptors?: readonly BriqueSortDescriptor[];
}

export interface ViewFiltersAndZoomPanelOptions extends ViewFiltersDynamicMetadata {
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
    categories?: readonly ViewFiltersCategoryOption[],
    metadata?: ViewFiltersDynamicMetadata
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
  const sortCriteria = normalizeSortCriteriaList(src.sortCriteria, src.sortBy, src.sortDir);
  return {
    searchQuery: src.searchQuery,
    searchMode: src.searchMode,
    statusFilter: [...src.statusFilter],
    customStatusFilter: src.customStatusFilter ? [...src.customStatusFilter] : [],
    priorityFilter: [...src.priorityFilter],
    customPriorityFilter: src.customPriorityFilter ? [...src.customPriorityFilter] : [],
    categoryFilter: [...src.categoryFilter],
    categoryFilterByFacet: cloneCategoryFilterByFacet(src.categoryFilterByFacet),
    dateRange: {
      fromIso: src.dateRange?.fromIso ?? null,
      toIso: src.dateRange?.toIso ?? null,
    },
    dateField: src.dateField ?? 'any',
    quickDateFilter: src.quickDateFilter ?? null,
    onlyDuplicates: Boolean(src.onlyDuplicates),
    hasMedia: Boolean(src.hasMedia),
    recurrenceUnits: src.recurrenceUnits ? [...src.recurrenceUnits] : [],
    sortBy: sortCriteria[0].field,
    sortDir: sortCriteria[0].dir,
    sortCriteria,
    showCompleted: Boolean(src.showCompleted),
    showArchivable: Boolean(src.showArchivable),
    showRecurrences: Boolean(src.showRecurrences),
  };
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
    if (depth < 0) return { ok: true, warningMessage: t.t('filters.error_invalid_boolean') };
  }
  if (quotes % 2 !== 0 || depth !== 0) {
    return { ok: true, warningMessage: t.t('filters.error_invalid_boolean') };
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
