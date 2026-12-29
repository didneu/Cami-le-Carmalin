/**
 * @file src/ui-kit/viewFiltersSections.ts
 * @description Constructeurs de sections DOM du panneau « Affichage & Filtres »
 *   (recherche 3 voies, Statuts, Priorités/Catégories Zéro Trace, plage de dates, tris).
 */

import type { CarnetToneId, PriorityCode, SystemStatusCode } from '../contracts/core.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { mkEl } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';
import {
  fallbackValidateSearchQuery,
  setFilterCalloutMessage,
  type SearchQueryValidationResult,
  type ViewFiltersCategoryOption,
  type ViewFiltersState,
  type ViewSearchMode,
  type ViewSortBy,
  type ViewSortDir,
} from './viewFiltersTypes.ts';

export const NON_TRASHED_STATUSES: readonly SystemStatusCode[] = [
  'active',
  'nouveau',
  'en_attente',
  'bloque',
  'reporte',
  'termine',
  'archivable',
];

export const PRIORITY_FILTER_OPTIONS: readonly (PriorityCode | 'none')[] = [
  'none',
  'faible',
  'normale',
  'important',
  'urgent',
  'critique',
  'super',
];

export interface FiltersSectionBuildCtx {
  readonly doc: Document;
  readonly t: I18nContract;
  readonly getState: () => ViewFiltersState;
  readonly emitFilters: (next: ViewFiltersState) => void;
  readonly panelFields: FieldController[];
  readonly panelCleanups: Array<() => void>;
  readonly validateSearchQuery?: (
    query: string,
    mode: ViewSearchMode
  ) => SearchQueryValidationResult;
}

export function createFiltersSection(
  doc: Document,
  parent: HTMLElement,
  key: string,
  title: string
): HTMLElement {
  const sec = mkEl(doc, 'section', 'cami-filters-section');
  sec.setAttribute('data-filters-section', key);
  sec.appendChild(mkEl(doc, 'h3', 'cami-filters-section-title', title));
  parent.appendChild(sec);
  return sec;
}

export function buildToggleChipGroup<T extends string>(
  ctx: FiltersSectionBuildCtx,
  sec: HTMLElement,
  items: readonly { id: T; label: string; toneId?: CarnetToneId }[],
  selected: readonly T[],
  attrName: string,
  onToggle: (nextSelected: T[]) => void
): void {
  const pills = mkEl(ctx.doc, 'div', 'cami-filters-pills');
  const selectedSet = new Set<T>(selected);
  for (const item of items) {
    const chip = mkEl(ctx.doc, 'button', 'cami-filters-pill', item.label) as HTMLButtonElement;
    chip.type = 'button';
    chip.setAttribute(attrName, item.id);
    if (item.toneId) chip.setAttribute('data-carnet-tone', item.toneId);
    chip.setAttribute('aria-pressed', selectedSet.has(item.id) ? 'true' : 'false');
    const onClick = (): void => {
      if (selectedSet.has(item.id)) selectedSet.delete(item.id);
      else selectedSet.add(item.id);
      chip.setAttribute('aria-pressed', selectedSet.has(item.id) ? 'true' : 'false');
      onToggle(Array.from(selectedSet));
    };
    chip.addEventListener('click', onClick);
    ctx.panelCleanups.push(() => chip.removeEventListener('click', onClick));
    pills.appendChild(chip);
  }
  sec.appendChild(pills);
}

export function buildSearchFilterSection(
  ctx: FiltersSectionBuildCtx,
  body: HTMLElement
): void {
  const initial = ctx.getState();
  const sec = createFiltersSection(ctx.doc, body, 'search', ctx.t.t('filters.section_search'));
  let draftQuery = initial.searchQuery;
  let draftMode: ViewSearchMode = initial.searchMode;

  const searchInput = mkEl(ctx.doc, 'input', 'cami-field-control') as HTMLInputElement;
  searchInput.type = 'search';
  searchInput.value = draftQuery;
  searchInput.setAttribute('type', 'search');
  searchInput.setAttribute('data-filters-search', 'true');
  searchInput.setAttribute('placeholder', ctx.t.t('filters.search_placeholder'));
  searchInput.setAttribute('aria-label', ctx.t.t('filters.search_placeholder'));
  sec.appendChild(searchInput);

  const searchCallout = mkEl(ctx.doc, 'div', 'cami-callout-explain cami-filters-error');
  searchCallout.setAttribute('data-filters-search-error', 'true');
  searchCallout.setAttribute('role', 'status');
  setFilterCalloutMessage(searchCallout, null);

  const applySearchDraft = (): void => {
    const check = ctx.validateSearchQuery
      ? ctx.validateSearchQuery(draftQuery, draftMode)
      : fallbackValidateSearchQuery(draftQuery, draftMode, ctx.t);
    if (!check.ok) {
      setFilterCalloutMessage(
        searchCallout,
        check.errorMessage ?? ctx.t.t('filters.error_invalid_regex')
      );
      return;
    }
    setFilterCalloutMessage(searchCallout, null);
    ctx.emitFilters({ ...ctx.getState(), searchQuery: draftQuery, searchMode: draftMode });
  };

  const modeField = createField({
    name: 'filters_search_mode',
    label: ctx.t.t('filters.search_mode_label'),
    control: 'select',
    value: draftMode,
    options: [
      { value: 'simple', label: ctx.t.t('filters.search_mode_simple') },
      { value: 'boolean', label: ctx.t.t('filters.search_mode_boolean') },
      { value: 'regex', label: ctx.t.t('filters.search_mode_regex') },
    ],
    doc: ctx.doc,
    onChange: (val) => {
      draftMode = String(val) as ViewSearchMode;
      applySearchDraft();
    },
  });
  modeField.control.setAttribute('data-filters-search-mode', 'true');
  modeField.mount(sec);
  ctx.panelFields.push(modeField);
  sec.appendChild(searchCallout);

  const onInput = (): void => {
    draftQuery = searchInput.value;
    applySearchDraft();
  };
  searchInput.addEventListener('input', onInput);
  searchInput.addEventListener('change', onInput);
  ctx.panelCleanups.push(() => {
    searchInput.removeEventListener('input', onInput);
    searchInput.removeEventListener('change', onInput);
  });
}

export function buildDatesAndSortSections(
  ctx: FiltersSectionBuildCtx,
  body: HTMLElement,
  hasPriorites: boolean
): void {
  const initial = ctx.getState();
  const dateSec = createFiltersSection(ctx.doc, body, 'dates', ctx.t.t('filters.section_dates'));
  const dateGrid = mkEl(ctx.doc, 'div', 'cami-filters-grid');
  let draftFrom = initial.dateRange.fromIso ?? '';
  let draftTo = initial.dateRange.toIso ?? '';

  const dateCallout = mkEl(ctx.doc, 'div', 'cami-callout-explain cami-filters-error');
  dateCallout.setAttribute('data-filters-date-error', 'true');
  dateCallout.setAttribute('role', 'status');
  setFilterCalloutMessage(dateCallout, null);

  const applyDates = (): void => {
    const fromNorm = draftFrom.trim().length > 0 ? draftFrom.trim() : null;
    const toNorm = draftTo.trim().length > 0 ? draftTo.trim() : null;
    if (fromNorm && toNorm && fromNorm > toNorm) {
      setFilterCalloutMessage(dateCallout, ctx.t.t('filters.error_date_range'));
      return;
    }
    setFilterCalloutMessage(dateCallout, null);
    ctx.emitFilters({ ...ctx.getState(), dateRange: { fromIso: fromNorm, toIso: toNorm } });
  };

  const fromField = createField({
    name: 'filters_date_from',
    label: ctx.t.t('filters.date_from'),
    control: 'date',
    value: draftFrom,
    doc: ctx.doc,
    onChange: (v) => {
      draftFrom = String(v);
      applyDates();
    },
  });
  fromField.control.setAttribute('data-filters-date', 'from');
  fromField.mount(dateGrid);

  const toField = createField({
    name: 'filters_date_to',
    label: ctx.t.t('filters.date_to'),
    control: 'date',
    value: draftTo,
    doc: ctx.doc,
    onChange: (v) => {
      draftTo = String(v);
      applyDates();
    },
  });
  toField.control.setAttribute('data-filters-date', 'to');
  toField.mount(dateGrid);
  ctx.panelFields.push(fromField, toField);
  dateSec.appendChild(dateGrid);
  dateSec.appendChild(dateCallout);

  const sortSec = createFiltersSection(ctx.doc, body, 'sort', ctx.t.t('filters.section_sort'));
  const sortGrid = mkEl(ctx.doc, 'div', 'cami-filters-grid');
  const sortOptions: Array<{ value: ViewSortBy; label: string }> = [
    { value: 'primary_date', label: ctx.t.t('filters.sort_primary_date') },
    { value: 'rank', label: ctx.t.t('filters.sort_rank') },
    { value: 'due', label: ctx.t.t('filters.sort_due') },
    { value: 'start', label: ctx.t.t('filters.sort_start') },
    ...(hasPriorites
      ? [{ value: 'priority' as const, label: ctx.t.t('filters.sort_priority') }]
      : []),
    { value: 'title', label: ctx.t.t('filters.sort_title') },
    { value: 'updated', label: ctx.t.t('filters.sort_updated') },
  ];
  const sortByField = createField({
    name: 'filters_sort_by',
    label: ctx.t.t('filters.sort_by_label'),
    control: 'select',
    value: initial.sortBy,
    options: sortOptions,
    doc: ctx.doc,
    onChange: (v) => ctx.emitFilters({ ...ctx.getState(), sortBy: String(v) as ViewSortBy }),
  });
  sortByField.control.setAttribute('data-filters-sort-by', 'true');
  sortByField.mount(sortGrid);

  const sortDirField = createField({
    name: 'filters_sort_dir',
    label: ctx.t.t('filters.sort_dir_label'),
    control: 'select',
    value: initial.sortDir,
    options: [
      { value: 'asc', label: ctx.t.t('filters.sort_asc') },
      { value: 'desc', label: ctx.t.t('filters.sort_desc') },
    ],
    doc: ctx.doc,
    onChange: (v) => ctx.emitFilters({ ...ctx.getState(), sortDir: String(v) as ViewSortDir }),
  });
  sortDirField.control.setAttribute('data-filters-sort-dir', 'true');
  sortDirField.mount(sortGrid);
  ctx.panelFields.push(sortByField, sortDirField);
  sortSec.appendChild(sortGrid);
}

export function buildDisplayTogglesSection(
  ctx: FiltersSectionBuildCtx,
  body: HTMLElement,
  hasRecurrences = true
): void {
  const initial = ctx.getState();
  const sec = createFiltersSection(ctx.doc, body, 'display', ctx.t.t('filters.section_display'));
  const completedFld = createField({
    name: 'filters_show_completed',
    label: ctx.t.t('filters.show_completed'),
    control: 'checkbox',
    value: initial.showCompleted,
    doc: ctx.doc,
    onChange: (v) => ctx.emitFilters({ ...ctx.getState(), showCompleted: Boolean(v) }),
  });
  completedFld.control.setAttribute('data-filters-toggle', 'showCompleted');
  completedFld.mount(sec);

  const archivableFld = createField({
    name: 'filters_show_archivable',
    label: ctx.t.t('filters.show_archivable'),
    control: 'checkbox',
    value: initial.showArchivable,
    doc: ctx.doc,
    onChange: (v) => ctx.emitFilters({ ...ctx.getState(), showArchivable: Boolean(v) }),
  });
  archivableFld.control.setAttribute('data-filters-toggle', 'showArchivable');
  archivableFld.mount(sec);

  ctx.panelFields.push(completedFld, archivableFld);
  if (!hasRecurrences) {
    return;
  }
  const recurrencesFld = createField({
    name: 'filters_show_recurrences',
    label: ctx.t.t('filters.show_recurrences'),
    control: 'checkbox',
    value: initial.showRecurrences,
    doc: ctx.doc,
    onChange: (v) => ctx.emitFilters({ ...ctx.getState(), showRecurrences: Boolean(v) }),
  });
  recurrencesFld.control.setAttribute('data-filters-toggle', 'showRecurrences');
  recurrencesFld.mount(sec);
  ctx.panelFields.push(recurrencesFld);
}

export function buildStatusesAndPrioritiesSections(
  ctx: FiltersSectionBuildCtx,
  body: HTMLElement,
  hasPriorites: boolean
): void {
  const statusSec = createFiltersSection(
    ctx.doc,
    body,
    'statuses',
    ctx.t.t('filters.section_statuses')
  );
  buildToggleChipGroup(
    ctx,
    statusSec,
    NON_TRASHED_STATUSES.map((code) => ({ id: code, label: ctx.t.t(`status.${code}`) })),
    ctx.getState().statusFilter,
    'data-filter-status',
    (nextStatuses) => ctx.emitFilters({ ...ctx.getState(), statusFilter: nextStatuses })
  );
  if (!hasPriorites) {
    return;
  }
  const prioSec = createFiltersSection(
    ctx.doc,
    body,
    'priorities',
    ctx.t.t('filters.section_priorities')
  );
  buildToggleChipGroup(
    ctx,
    prioSec,
    PRIORITY_FILTER_OPTIONS.map((code) => ({ id: code, label: ctx.t.t(`priority.${code}`) })),
    ctx.getState().priorityFilter,
    'data-filter-priority',
    (nextPrios) => ctx.emitFilters({ ...ctx.getState(), priorityFilter: nextPrios })
  );
}

export function buildCategoriesFilterSection(
  ctx: FiltersSectionBuildCtx,
  body: HTMLElement,
  categories: readonly ViewFiltersCategoryOption[]
): void {
  const catSec = createFiltersSection(
    ctx.doc,
    body,
    'categories',
    ctx.t.t('filters.section_categories')
  );
  if (categories.length === 0) {
    catSec.appendChild(mkEl(ctx.doc, 'p', 'cami-editor-empty-hint', ctx.t.t('editor.categories_empty')));
    return;
  }
  buildToggleChipGroup(
    ctx,
    catSec,
    categories,
    ctx.getState().categoryFilter,
    'data-filter-category',
    (nextCats) => ctx.emitFilters({ ...ctx.getState(), categoryFilter: nextCats })
  );
}
