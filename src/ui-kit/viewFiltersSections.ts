/**
 * @file src/ui-kit/viewFiltersSections.ts
 * @description Constructeurs de sections DOM du panneau « Affichage & Filtres »
 *   (recherche 3 voies + warning non bloquant Q12, Statuts + personnalisés, Priorités/Catégories
 *   Option M1 Zéro Trace pilotées par descripteurs BriquePlugin, plage de dates, tris empilés).
 */

import type { PriorityCode, SystemStatusCode } from '../contracts/core.ts';
import type { BriqueFilterDescriptor } from '../contracts/plugins.ts';
import { mkEl } from './domUtils.ts';
import { createField } from './field.ts';
import {
  buildCategoryOptionsFromDescriptor,
  buildDureesFilterSection,
  buildQuickFiltersSection,
  buildStackedSortSection,
  buildToggleChipGroup,
  createFiltersSection,
  type FiltersSectionBuildCtx,
  type SortFieldOptionItem,
} from './viewFiltersQuickAndSort.ts';
import {
  fallbackValidateSearchQuery,
  hasModuleActive,
  setFilterCalloutMessage,
  type ViewDateFilterField,
  type ViewFiltersCategoryGroup,
  type ViewFiltersCategoryOption,
  type ViewFiltersCustomOption,
  type ViewSearchMode,
  type ViewSortBy,
} from './viewFiltersTypes.ts';

export { buildToggleChipGroup, createFiltersSection, type FiltersSectionBuildCtx };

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

const CORE_SORT_FIELDS: ReadonlyArray<{ readonly field: ViewSortBy; readonly labelKey: string }> = [
  { field: 'primary_date', labelKey: 'filters.sort_primary_date' },
  { field: 'rank', labelKey: 'filters.sort_rank' },
  { field: 'due', labelKey: 'filters.sort_due' },
  { field: 'start', labelKey: 'filters.sort_start' },
  { field: 'status', labelKey: 'filters.sort_status' },
  { field: 'title', labelKey: 'filters.sort_title' },
  { field: 'created', labelKey: 'filters.sort_created' },
  { field: 'updated', labelKey: 'filters.sort_updated' },
];

const VALID_SORT_FIELD_SET: ReadonlySet<string> = new Set([
  'primary_date', 'rank', 'due', 'start', 'priority',
  'status', 'categorie', 'duree', 'title', 'created', 'updated',
]);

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

  const searchErrorCallout = mkEl(ctx.doc, 'div', 'cami-callout-explain cami-filters-error');
  searchErrorCallout.setAttribute('data-filters-search-error', 'true');
  searchErrorCallout.setAttribute('role', 'status');
  setFilterCalloutMessage(searchErrorCallout, null);

  const searchWarnCallout = mkEl(ctx.doc, 'div', 'cami-callout-explain cami-filters-warning');
  searchWarnCallout.setAttribute('data-filters-search-warning', 'true');
  searchWarnCallout.setAttribute('role', 'status');
  setFilterCalloutMessage(searchWarnCallout, null);

  const applySearchDraft = (): void => {
    const check = ctx.validateSearchQuery
      ? ctx.validateSearchQuery(draftQuery, draftMode)
      : fallbackValidateSearchQuery(draftQuery, draftMode, ctx.t);
    if (!check.ok) {
      setFilterCalloutMessage(searchWarnCallout, null);
      setFilterCalloutMessage(
        searchErrorCallout,
        check.errorMessage ?? ctx.t.t('filters.error_invalid_regex')
      );
      return;
    }
    setFilterCalloutMessage(searchErrorCallout, null);
    setFilterCalloutMessage(searchWarnCallout, check.warningMessage ?? null);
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
  sec.appendChild(searchErrorCallout);
  sec.appendChild(searchWarnCallout);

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

function resolveDescriptorForFacet(
  descriptors: readonly BriqueFilterDescriptor[] | undefined,
  facetPrefix: string,
  id?: string
): BriqueFilterDescriptor | undefined {
  if (!descriptors) return undefined;
  return descriptors.find((d) => {
    if (id && d.id !== id) return false;
    return d.facetKey === facetPrefix || d.facetKey.startsWith(`${facetPrefix}:`);
  });
}

function resolveSortOptionsForPanel(
  ctx: FiltersSectionBuildCtx,
  hasPriorites: boolean
): SortFieldOptionItem[] {
  const result: SortFieldOptionItem[] = [];
  const seen = new Set<string>();
  const pushOpt = (opt: SortFieldOptionItem): void => {
    const k = `${opt.value}|${opt.facetKey ?? ''}`;
    if (seen.has(k)) return;
    seen.add(k);
    result.push(opt);
  };

  for (const core of CORE_SORT_FIELDS) {
    if (core.field === 'status') {
      if (ctx.briqueSortDescriptors !== undefined) {
        const briqueDescs = [...ctx.briqueSortDescriptors].sort(
          (a, b) => (a.order ?? 100) - (b.order ?? 100)
        );
        for (const desc of briqueDescs) {
          if (!VALID_SORT_FIELD_SET.has(desc.sortField)) continue;
          pushOpt({
            value: desc.sortField as ViewSortBy,
            label: ctx.t.t(desc.labelKey),
            defaultDir: desc.defaultDirection,
            facetKey: desc.sortFacetKey,
          });
        }
      } else {
        if (hasPriorites) {
          pushOpt({ value: 'priority', label: ctx.t.t('filters.sort_priority'), defaultDir: 'desc' });
        }
        if (hasModuleActive(ctx.enabledModules, 'categories')) {
          pushOpt({ value: 'categorie', label: ctx.t.t('filters.sort_categorie'), defaultDir: 'asc' });
        }
        if (hasModuleActive(ctx.enabledModules, 'durees')) {
          pushOpt({ value: 'duree', label: ctx.t.t('filters.sort_duree'), defaultDir: 'asc' });
        }
      }
    }
    pushOpt({ value: core.field, label: ctx.t.t(core.labelKey), defaultDir: 'asc' });
  }
  return result;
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

  const fieldOpts = ctx.dateFieldOptions && ctx.dateFieldOptions.length > 0
    ? ctx.dateFieldOptions
    : [
        { value: 'any' as const, label: ctx.t.t('filters.date_field_any') },
        { value: 'primary' as const, label: ctx.t.t('filters.date_field_primary') },
        { value: 'start' as const, label: ctx.t.t('filters.date_field_start') },
        { value: 'due' as const, label: ctx.t.t('filters.date_field_due') },
        { value: 'end' as const, label: ctx.t.t('filters.date_field_end') },
      ];
  const dateFieldCtrl = createField({
    name: 'filters_date_field',
    label: ctx.t.t('filters.date_field_label'),
    control: 'select',
    value: initial.dateField ?? 'any',
    options: fieldOpts.map((o) => ({ value: o.value, label: o.label })),
    doc: ctx.doc,
    onChange: (v) => ctx.emitFilters({ ...ctx.getState(), dateField: String(v) as ViewDateFilterField }),
  });
  dateFieldCtrl.control.setAttribute('data-filters-date-field', 'true');
  dateFieldCtrl.mount(dateSec);
  ctx.panelFields.push(dateFieldCtrl);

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

  const sortOptions = resolveSortOptionsForPanel(ctx, hasPriorites);
  buildStackedSortSection(ctx, body, sortOptions);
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
  if (!hasRecurrences) return;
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
  const statusSec = createFiltersSection(ctx.doc, body, 'statuses', ctx.t.t('filters.section_statuses'));
  buildToggleChipGroup(
    ctx,
    statusSec,
    NON_TRASHED_STATUSES.map((code) => ({ id: code, label: ctx.t.t(`status.${code}`) })),
    ctx.getState().statusFilter,
    'data-filter-status',
    (nextStatuses) => ctx.emitFilters({ ...ctx.getState(), statusFilter: nextStatuses })
  );
  if (ctx.customStatuses && ctx.customStatuses.length > 0) {
    statusSec.appendChild(mkEl(ctx.doc, 'p', 'cami-filters-sublabel', ctx.t.t('filters.custom_statuses_label')));
    const customWrap = mkEl(ctx.doc, 'div', 'cami-filters-custom-wrap');
    customWrap.setAttribute('data-filters-custom-statuses', 'true');
    buildToggleChipGroup(
      ctx,
      customWrap,
      ctx.customStatuses.map((s) => ({ id: s.id, label: s.label })),
      ctx.getState().customStatusFilter ?? [],
      'data-filter-custom-status',
      (nextCustom) => ctx.emitFilters({ ...ctx.getState(), customStatusFilter: nextCustom })
    );
    statusSec.appendChild(customWrap);
  }

  if (!hasPriorites) return;
  const prioDesc = resolveDescriptorForFacet(ctx.briqueFilterDescriptors, 'priorites');
  const prioSec = createFiltersSection(
    ctx.doc,
    body,
    'priorities',
    ctx.t.t(prioDesc?.labelKey ?? 'filters.section_priorities')
  );
  buildToggleChipGroup(
    ctx,
    prioSec,
    PRIORITY_FILTER_OPTIONS.map((code) => ({ id: code, label: ctx.t.t(`priority.${code}`) })),
    ctx.getState().priorityFilter,
    'data-filter-priority',
    (nextPrios) => ctx.emitFilters({ ...ctx.getState(), priorityFilter: nextPrios })
  );

  const customPrios: ViewFiltersCustomOption[] =
    ctx.customPriorities && ctx.customPriorities.length > 0
      ? [...ctx.customPriorities]
      : (prioDesc?.options ?? [])
          .filter((o) => o.value.startsWith('custom:'))
          .map((o) => ({ id: o.value.slice('custom:'.length), label: o.label ?? o.value }));
  if (customPrios.length > 0) {
    prioSec.appendChild(mkEl(ctx.doc, 'p', 'cami-filters-sublabel', ctx.t.t('filters.custom_priorities_label')));
    const customWrap = mkEl(ctx.doc, 'div', 'cami-filters-custom-wrap');
    customWrap.setAttribute('data-filters-custom-priorities', 'true');
    buildToggleChipGroup(
      ctx,
      customWrap,
      customPrios.map((p) => ({ id: p.id, label: p.label })),
      ctx.getState().customPriorityFilter ?? [],
      'data-filter-custom-priority',
      (nextCustom) => ctx.emitFilters({ ...ctx.getState(), customPriorityFilter: nextCustom })
    );
    prioSec.appendChild(customWrap);
  }
}

export function buildCategoriesFilterSection(
  ctx: FiltersSectionBuildCtx,
  body: HTMLElement,
  categories: readonly ViewFiltersCategoryOption[]
): void {
  const catSec = createFiltersSection(ctx.doc, body, 'categories', ctx.t.t('filters.section_categories'));
  const catDescs = (ctx.briqueFilterDescriptors ?? []).filter(
    (d) => d.facetKey === 'categories' || d.facetKey.startsWith('categories:')
  );
  const groups: ViewFiltersCategoryGroup[] =
    ctx.categoryGroups && ctx.categoryGroups.length > 0
      ? [...ctx.categoryGroups]
      : catDescs.length > 0
        ? catDescs.map((d) => ({
            facetKey: d.facetKey,
            label: ctx.t.t(d.labelKey),
            items: buildCategoryOptionsFromDescriptor(d, ctx.t),
            allowNoneOption: d.allowNoneOption !== false,
          }))
        : categories.length > 0
          ? [{
              facetKey: 'categories',
              label: ctx.t.t('filters.section_categories'),
              items: categories,
              allowNoneOption: true,
            }]
          : [];

  if (groups.length === 0) {
    catSec.appendChild(mkEl(ctx.doc, 'p', 'cami-editor-empty-hint', ctx.t.t('editor.categories_empty')));
    return;
  }

  for (const group of groups) {
    const groupWrap = mkEl(ctx.doc, 'div', 'cami-filters-category-group');
    groupWrap.setAttribute('data-filter-category-facet', group.facetKey);
    if (groups.length > 1) {
      groupWrap.appendChild(mkEl(ctx.doc, 'p', 'cami-filters-sublabel', group.label));
    }
    const items: ViewFiltersCategoryOption[] = [
      ...(group.allowNoneOption !== false
        ? [{ id: '__none__', label: ctx.t.t('filters.category_none') }]
        : []),
      ...group.items,
    ];
    const currentByFacet = ctx.getState().categoryFilterByFacet ?? {};
    const selectedForGroup =
      currentByFacet[group.facetKey] ??
      (groups.length === 1 ? ctx.getState().categoryFilter : []);
    buildToggleChipGroup(
      ctx,
      groupWrap,
      items,
      selectedForGroup,
      'data-filter-category',
      (nextForFacet) => {
        const cur = ctx.getState();
        const nextByFacet: Record<string, readonly string[]> = { ...(cur.categoryFilterByFacet ?? {}) };
        if (nextForFacet.length > 0) nextByFacet[group.facetKey] = nextForFacet;
        else delete nextByFacet[group.facetKey];
        const flatUnion = Array.from(new Set(Object.values(nextByFacet).flat()));
        ctx.emitFilters({
          ...cur,
          categoryFilterByFacet: nextByFacet,
          categoryFilter: groups.length === 1 ? nextForFacet : flatUnion,
        });
      }
    );
    catSec.appendChild(groupWrap);
  }
}

/** Construit l'ensemble des sections de filtres et tris pilotées par les descripteurs briques. */
export function buildAllFilterAndSortSections(
  ctx: FiltersSectionBuildCtx,
  body: HTMLElement,
  categories: readonly ViewFiltersCategoryOption[]
): void {
  const hasDescs = ctx.briqueFilterDescriptors !== undefined;
  const hasPriorites = hasDescs
    ? Boolean(resolveDescriptorForFacet(ctx.briqueFilterDescriptors, 'priorites'))
    : hasModuleActive(ctx.enabledModules, 'priorites');
  const hasCategories = hasDescs
    ? Boolean(resolveDescriptorForFacet(ctx.briqueFilterDescriptors, 'categories'))
    : hasModuleActive(ctx.enabledModules, 'categories');
  const hasRecurrences = hasDescs
    ? Boolean(resolveDescriptorForFacet(ctx.briqueFilterDescriptors, 'recurrences'))
    : hasModuleActive(ctx.enabledModules, 'recurrences');
  const recUnitsDesc = resolveDescriptorForFacet(
    ctx.briqueFilterDescriptors,
    'recurrences',
    'recurrence_units'
  );
  const dureesDesc = resolveDescriptorForFacet(ctx.briqueFilterDescriptors, 'durees');
  const hasDurees = hasDescs ? Boolean(dureesDesc) : hasModuleActive(ctx.enabledModules, 'durees');

  buildSearchFilterSection(ctx, body);
  buildQuickFiltersSection(ctx, body, hasRecurrences, recUnitsDesc);
  buildStatusesAndPrioritiesSections(ctx, body, hasPriorites);
  if (hasCategories) {
    buildCategoriesFilterSection(ctx, body, categories);
  }
  if (hasDurees) {
    buildDureesFilterSection(ctx, body, dureesDesc);
  }
  buildDatesAndSortSections(ctx, body, hasPriorites);
  buildDisplayTogglesSection(ctx, body, hasRecurrences);
}
