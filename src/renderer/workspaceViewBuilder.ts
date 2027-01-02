/**
 * @file src/renderer/workspaceViewBuilder.ts
 * @description Coquille DOM persistante de l'espace de travail déclaratif (`src/renderer/`) :
 *   en-tête Carnet, recherche sans perte de focus, slot `Affichage & Filtres`, création rapide
 *   anti-double-clic et actions opérationnelles `FixedContextActionBar`.
 */

import type { CarnetToneId, PriorityCode, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { QueryBus } from '../kernel/queryAndUiBus.ts';
import type { ActionBarItem } from '../ui-kit/actionBar.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { mkEl } from '../ui-kit/domUtils.ts';
import type { ViewFiltersState } from '../ui-kit/viewFiltersStateHelpers.ts';
import { expandSearchAncestorBranches } from '../compute/searchAncestorBranches.ts';
import {
  isRecurrencesModuleEnabled,
  projectListRecordsWithRecurrences,
} from './listRecurrenceProjection.ts';
import {
  applyCustomStatusPriorityFilters,
  createBlankCanonicalRecord,
  extractEnabledModules,
  hasCustomStatusPriorityFilters,
  readNonEmptyStr,
  resolveEffectiveStatusFilter,
  resolveWorkspacePrimaryDateSortQuery,
  resolveWorkspacePriorityFilter,
  resolveWorkspaceSortCriteria,
} from './rendererHelpers.ts';

export {
  createBlankCanonicalRecord,
  resolveWorkspacePrimaryDateSortQuery,
  type BlankRecordInit,
  type ResolvedWorkspaceSortQuery,
} from './rendererHelpers.ts';
export {
  renderRecordsBody,
  type RecordsBodyRenderContext,
  type RenderedRecordsBodyHandle,
} from './workspaceRecordsList.ts';

/** Actions opérationnelles exposées par `FixedContextActionBar`. */
export function createOperationalBarActions(i18nSvc: I18nContract): {
  readonly individualActions: readonly ActionBarItem[];
  readonly batchActions: readonly ActionBarItem[];
} {
  return {
    individualActions: [
      { id: 'edit', label: i18nSvc.t('action.edit'), variant: 'primary', requiresWrite: true },
      { id: 'toggle_done', label: i18nSvc.t('workspace.toggle_done'), variant: 'neutral', requiresWrite: true },
      { id: 'duplicate', label: i18nSvc.t('action.duplicate'), variant: 'neutral', requiresWrite: true },
      { id: 'share', label: i18nSvc.t('action.share'), variant: 'ghost', requiresWrite: false },
      { id: 'archive', label: i18nSvc.t('action.archive'), variant: 'ghost', requiresWrite: true },
      { id: 'delete', label: i18nSvc.t('action.remove'), trashIcon: true, variant: 'danger', requiresWrite: true },
    ],
    batchActions: [
      { id: 'toggle_done', label: i18nSvc.t('workspace.toggle_done'), variant: 'primary', requiresWrite: true },
      { id: 'share', label: i18nSvc.t('action.share'), variant: 'neutral', requiresWrite: false },
      { id: 'archive', label: i18nSvc.t('action.archive'), variant: 'ghost', requiresWrite: true },
      { id: 'delete', label: i18nSvc.t('action.delete'), trashIcon: true, variant: 'danger', requiresWrite: true },
    ],
  };
}

export interface PersistentWorkspaceShellOptions {
  readonly doc: Document;
  readonly i18nSvc: I18nContract;
  readonly space: CanonicalSpace;
  readonly readOnly: boolean;
  readonly isPluginView: boolean;
  readonly initialSearchQuery: string;
  readonly initialHasFilters: boolean;
  readonly activeTableId: UUIDv7 | null;
  readonly getActorUserId: () => UUIDv7 | null;
  readonly nowFn: () => number;
  readonly onSearchChange: (nextQuery: string) => void;
  readonly onResetFilters: () => void;
  readonly onQuickCreate: (record: CanonicalRecord, idempotencyToken: string) => Promise<boolean>;
}

export interface PersistentWorkspaceShellHandle {
  readonly key: string;
  readonly element: HTMLElement;
  readonly filtersSlotEl: HTMLElement;
  readonly bodyHostEl: HTMLElement;
  updateHeader(next: {
    readonly name: string;
    readonly toneId: CarnetToneId;
    readonly searchQuery: string;
    readonly hasFilters: boolean;
  }): void;
  focusSearch(): void;
  focusQuickCreate(): void;
  unmount(): void;
}

export function createPersistentWorkspaceShell(
  opts: PersistentWorkspaceShellOptions
): PersistentWorkspaceShellHandle {
  const { doc, i18nSvc, space, readOnly, isPluginView } = opts;
  const toneId = readNonEmptyStr(space.payload?.toneId, '1') as CarnetToneId;
  const defaultPriority = readNonEmptyStr(space.payload?.defaultPriority, 'normale') as PriorityCode;
  const defaultStatus = readNonEmptyStr(space.payload?.defaultStatus, 'active') as SystemStatusCode;
  const key = `${space.id}|${opts.activeTableId ?? ''}|${readOnly ? '1' : '0'}|${isPluginView ? 'p' : 'd'}`;

  const workspaceEl = mkEl(doc, 'section', 'cami-workspace cami-data-zone');
  workspaceEl.setAttribute('data-carnet-id', space.id);
  workspaceEl.setAttribute('data-carnet-tone', toneId);
  workspaceEl.setAttribute('data-readonly', readOnly ? 'true' : 'false');

  const wsHeader = mkEl(doc, 'header', 'cami-workspace-header');
  const titleRow = mkEl(doc, 'div', 'cami-workspace-title-row');
  const titleEl = mkEl(doc, 'h1', 'cami-workspace-title', space.name);
  titleRow.appendChild(titleEl);
  if (readOnly) {
    const ro = mkEl(doc, 'span', 'cami-badge cami-workspace-readonly-badge', i18nSvc.t('security.readonly_badge'));
    ro.setAttribute('data-readonly-badge', 'true');
    titleRow.appendChild(ro);
  }
  wsHeader.appendChild(titleRow);

  const filtersBar = mkEl(doc, 'div', 'cami-workspace-filters');
  const searchInput = mkEl(doc, 'input', 'cami-field-control cami-workspace-search-input') as HTMLInputElement;
  searchInput.type = 'search';
  searchInput.value = opts.initialSearchQuery;
  searchInput.setAttribute('type', 'search');
  searchInput.setAttribute('data-workspace-search', 'true');
  searchInput.setAttribute('placeholder', i18nSvc.t('workspace.search_placeholder'));
  searchInput.setAttribute('aria-label', i18nSvc.t('workspace.search_placeholder'));

  const cleanups: Array<() => void> = [];
  const shellButtons: ButtonController[] = [];
  const onSearchInput = (): void => {
    opts.onSearchChange(searchInput.value);
  };
  searchInput.addEventListener('input', onSearchInput);
  searchInput.addEventListener('change', onSearchInput);
  cleanups.push(() => {
    searchInput.removeEventListener('input', onSearchInput);
    searchInput.removeEventListener('change', onSearchInput);
  });
  filtersBar.appendChild(searchInput);

  const filtersSlotEl = mkEl(doc, 'div', 'cami-workspace-filters-slot');
  filtersSlotEl.setAttribute('data-filters-panel-slot', 'true');
  filtersBar.appendChild(filtersSlotEl);

  let resetBtn: ButtonController | null = null;
  const syncResetButton = (hasFilters: boolean): void => {
    if (hasFilters && !resetBtn) {
      resetBtn = createButton({
        label: i18nSvc.t('empty.reset_filters'),
        variant: 'neutral',
        doc,
        onClick: opts.onResetFilters,
      });
      resetBtn.element.setAttribute('data-action', 'reset-filters');
      resetBtn.mount(filtersBar);
    } else if (!hasFilters && resetBtn) {
      resetBtn.unmount();
      resetBtn = null;
    }
  };
  syncResetButton(opts.initialHasFilters);
  wsHeader.appendChild(filtersBar);
  workspaceEl.appendChild(wsHeader);

  let quickInputRef: HTMLInputElement | null = null;
  if (!readOnly && !isPluginView) {
    const quickCreate = mkEl(doc, 'div', 'cami-workspace-quick-create');
    const quickInput = mkEl(doc, 'input', 'cami-field-control cami-workspace-quick-create-input') as HTMLInputElement;
    quickInput.type = 'text';
    quickInput.setAttribute('type', 'text');
    quickInput.setAttribute('data-quick-create-input', 'true');
    quickInput.setAttribute('placeholder', i18nSvc.t('workspace.quick_create_placeholder'));
    quickInput.setAttribute('aria-label', i18nSvc.t('workspace.quick_create_placeholder'));
    quickInputRef = quickInput;
    const quickErr = mkEl(doc, 'p', 'cami-workspace-quick-create-error');
    quickErr.setAttribute('data-quick-create-error', 'true');

    let inFlight = false;
    let submitSeq = 0;
    const addBtn = createButton({
      label: `+ ${i18nSvc.t('action.new_element')}`,
      variant: 'primary',
      doc,
      onClick: () => {
        void submitQuickCreate();
      },
    });
    addBtn.element.setAttribute('data-action', 'quick-create-submit');

    const submitQuickCreate = async (): Promise<void> => {
      if (inFlight) return;
      const title = quickInput.value.trim();
      if (!title) {
        quickInput.setAttribute('aria-invalid', 'true');
        quickErr.textContent = i18nSvc.t('field.required_error');
        return;
      }
      quickInput.removeAttribute('aria-invalid');
      quickErr.textContent = '';
      inFlight = true;
      addBtn.setDisabled(true);
      try {
        const ts = opts.nowFn();
        const record = createBlankCanonicalRecord({
          ownerCarnetId: space.id,
          tableId: opts.activeTableId,
          title,
          statusCode: defaultStatus,
          priorityCode: defaultPriority,
          actorId: opts.getActorUserId(),
          timestampMs: ts,
        });
        const token = `quick-create:${space.id}:${++submitSeq}:${ts}`;
        const ok = await opts.onQuickCreate(record, token);
        if (ok) {
          quickInput.value = '';
          quickInput.blur();
        }
      } finally {
        inFlight = false;
        addBtn.setDisabled(false);
      }
    };

    const onInputClear = (): void => {
      if (quickErr.textContent) {
        quickErr.textContent = '';
        quickInput.removeAttribute('aria-invalid');
      }
    };
    const onInputKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        void submitQuickCreate();
      }
    };
    quickInput.addEventListener('input', onInputClear);
    quickInput.addEventListener('keydown', onInputKey as EventListener);
    cleanups.push(() => {
      quickInput.removeEventListener('input', onInputClear);
      quickInput.removeEventListener('keydown', onInputKey as EventListener);
    });
    quickCreate.appendChild(quickInput);
    addBtn.mount(quickCreate);
    shellButtons.push(addBtn);
    quickCreate.appendChild(quickErr);
    workspaceEl.appendChild(quickCreate);
  }

  const bodyHostEl = mkEl(doc, 'div', 'cami-workspace-body-host');
  workspaceEl.appendChild(bodyHostEl);

  return {
    key,
    element: workspaceEl,
    filtersSlotEl,
    bodyHostEl,
    updateHeader(next): void {
      titleEl.textContent = next.name;
      workspaceEl.setAttribute('data-carnet-tone', next.toneId);
      if (searchInput.value !== next.searchQuery) searchInput.value = next.searchQuery;
      syncResetButton(next.hasFilters);
    },
    focusSearch(): void {
      searchInput.focus();
    },
    focusQuickCreate(): void {
      quickInputRef?.focus();
    },
    unmount(): void {
      resetBtn?.unmount();
      resetBtn = null;
      for (const b of shellButtons) b.unmount();
      for (const fn of cleanups) fn();
      if (workspaceEl.parentNode) workspaceEl.parentNode.removeChild(workspaceEl);
    },
  };
}

export interface WorkspaceCountsSnapshot {
  readonly trashCount: number;
  readonly activeCarnetCount: number;
  readonly allNonTrashedCount: number;
  readonly hiddenCompletedCount: number;
  readonly hiddenArchivableCount: number;
  readonly materializedOriginKeys: ReadonlySet<string>;
  readonly allRecords?: readonly CanonicalRecord[];
}

/** Charge les compteurs (Corbeille, masqués par défaut indépendants) et les clés matérialisées. */
export async function loadWorkspaceCountsAndKeys(params: {
  readonly queryBus: QueryBus;
  readonly activeSpace: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly includeTrashed: boolean;
  readonly explicitStatusFilter: readonly SystemStatusCode[];
  readonly filters: ViewFiltersState;
  readonly pageTotalCount: number;
  readonly needAllRecords?: boolean;
}): Promise<WorkspaceCountsSnapshot> {
  const { queryBus, activeSpace, activeTableId, includeTrashed, explicitStatusFilter, filters } = params;
  const kind = activeTableId ? `tbl_${activeTableId}` : undefined;

  if (includeTrashed) {
    const activeStatus = resolveEffectiveStatusFilter(activeSpace, [], false, filters);
    const activeRes = await queryBus.queryRecords({
      ownerCarnetId: activeSpace.id,
      kind,
      statusFilter: activeStatus,
      includeArchived: false,
      includeTrashed: false,
      limit: 1,
      offset: 0,
    });
    return {
      trashCount: params.pageTotalCount,
      activeCarnetCount: activeRes.page.totalCount,
      allNonTrashedCount: activeRes.page.totalCount,
      hiddenCompletedCount: 0,
      hiddenArchivableCount: 0,
      materializedOriginKeys: new Set(),
    };
  }

  const hideCompleted =
    activeSpace.payload?.hideCompletedByDefault === true &&
    !filters.showCompleted &&
    explicitStatusFilter.length === 0;
  const hideArchivable =
    activeSpace.payload?.hideArchivableByDefault === true &&
    !filters.showArchivable &&
    explicitStatusFilter.length === 0;
  const enabledModules = extractEnabledModules(activeSpace);
  const needAllScan =
    Boolean(params.needAllRecords) ||
    hideCompleted ||
    hideArchivable ||
    isRecurrencesModuleEnabled(enabledModules) ||
    params.pageTotalCount === 0;

  const [trashRes, allRes] = await Promise.all([
    queryBus.queryRecords({
      ownerCarnetId: activeSpace.id,
      kind,
      includeArchived: true,
      includeTrashed: true,
      onlyTrashed: true,
      limit: 1,
      offset: 0,
    }),
    needAllScan
      ? queryBus.queryRecords({
          ownerCarnetId: activeSpace.id,
          kind,
          includeArchived: true,
          includeTrashed: false,
          limit: 500,
          offset: 0,
        })
      : Promise.resolve(null),
  ]);

  let hiddenCompletedCount = 0;
  let hiddenArchivableCount = 0;
  const materializedOriginKeys = new Set<string>();
  if (allRes) {
    for (const rec of allRes.page.items) {
      if (hideCompleted && rec.statusCode === 'termine') hiddenCompletedCount += 1;
      if (hideArchivable && rec.statusCode === 'archivable') hiddenArchivableCount += 1;
      if (typeof rec.recurrenceOriginKey === 'string' && rec.recurrenceOriginKey.trim().length > 0) {
        materializedOriginKeys.add(rec.recurrenceOriginKey.trim());
      }
    }
  }

  return {
    trashCount: trashRes.page.totalCount,
    activeCarnetCount: params.pageTotalCount,
    allNonTrashedCount: allRes ? allRes.page.totalCount : params.pageTotalCount,
    hiddenCompletedCount,
    hiddenArchivableCount,
    materializedOriginKeys,
    allRecords: allRes ? allRes.page.items : undefined,
  };
}

export interface ProjectedWorkspaceQueryResult {
  readonly records: readonly CanonicalRecord[];
  readonly projectedOccurrences: Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  readonly searchDirectMatchIds?: ReadonlySet<string>;
  readonly searchAncestorIds?: ReadonlySet<string>;
  readonly visibleCount: number;
  readonly totalInCarnet: number;
  readonly headerTotalCount: number;
  readonly trashCount: number;
  readonly hiddenByDefaultsCount: number;
  readonly hiddenCompletedCount: number;
  readonly hiddenArchivableCount: number;
  readonly hiddenRecurrencesCount: number;
}

/** Exécute la requête principale d'une vue plugin + compteurs + projection récurrences. */
export async function queryAndProjectPluginView(params: {
  readonly queryBus: QueryBus;
  readonly activeSpace: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly searchQuery: string;
  readonly explicitStatus: readonly SystemStatusCode[];
  readonly filters: ViewFiltersState;
  readonly includeArchived: boolean;
  readonly includeTrashed: boolean;
  readonly pageLimit: number;
  readonly offset: number;
  readonly reqSeq: number;
  readonly nowMs: number;
  readonly isStale: () => boolean;
}): Promise<ProjectedWorkspaceQueryResult | null> {
  const {
    queryBus,
    activeSpace,
    activeTableId,
    searchQuery,
    explicitStatus,
    filters,
    includeArchived,
    includeTrashed,
    pageLimit,
    offset,
    reqSeq,
    nowMs,
    isStale,
  } = params;
  const effStatus = resolveEffectiveStatusFilter(activeSpace, explicitStatus, includeTrashed, filters);
  const sortQuery = resolveWorkspacePrimaryDateSortQuery(filters.sortBy, activeSpace);
  const sortCriteria = resolveWorkspaceSortCriteria(filters, activeSpace);
  const primarySort = sortCriteria[0];
  const enabledModules = extractEnabledModules(activeSpace);
  const recurrencesActive = !includeTrashed && isRecurrencesModuleEnabled(enabledModules);
  const hasDate = Boolean(filters.dateRange.fromIso || filters.dateRange.toIso);
  const deferDateRange = hasDate && recurrencesActive && filters.showRecurrences;
  const hasByFacet = Boolean(
    filters.categoryFilterByFacet &&
      Object.values(filters.categoryFilterByFacet).some((arr) => Array.isArray(arr) && arr.length > 0)
  );
  const hasCustomFilter = hasCustomStatusPriorityFilters(filters);
  const res = await queryBus.queryRecords({
    ownerCarnetId: activeSpace.id,
    kind: activeTableId ? `tbl_${activeTableId}` : undefined,
    searchQuery: searchQuery.trim() || undefined,
    searchMode: filters.searchMode,
    statusFilter: effStatus,
    priorityFilter: resolveWorkspacePriorityFilter(filters.priorityFilter),
    nowUtcMs: nowMs,
    primaryDateField: sortQuery.primaryDateField,
    categoryIds: !hasByFacet && filters.categoryFilter.length > 0 ? [...filters.categoryFilter] : undefined,
    categoryFilterByFacet: hasByFacet ? filters.categoryFilterByFacet : undefined,
    dateRange: hasDate && !deferDateRange
      ? { field: filters.dateField ?? 'any', fromIso: filters.dateRange.fromIso, toIso: filters.dateRange.toIso }
      : undefined,
    quickDateFilter: filters.quickDateFilter ?? null,
    onlyDuplicates: filters.onlyDuplicates ? true : undefined,
    hasMedia: filters.hasMedia ? true : undefined,
    recurrenceUnits: filters.recurrenceUnits && filters.recurrenceUnits.length > 0
      ? [...filters.recurrenceUnits]
      : undefined,
    sortBy: primarySort?.field ?? sortQuery.sortBy,
    sortFacetKey: primarySort?.facetKey ?? sortQuery.sortFacetKey,
    sortDirection: primarySort?.direction ?? filters.sortDir,
    sortCriteria,
    includeArchived,
    includeTrashed: includeTrashed ? true : undefined,
    onlyTrashed: includeTrashed ? true : undefined,
    limit: (recurrencesActive || hasCustomFilter) ? Math.max(pageLimit, 500) : pageLimit,
    offset: (deferDateRange || hasCustomFilter) ? 0 : offset,
    requestSeq: reqSeq,
  });
  if (isStale()) return null;

  const customFilteredItems = hasCustomFilter
    ? applyCustomStatusPriorityFilters(res.page.items, filters)
    : res.page.items;

  const isSearchActive = searchQuery.trim().length > 0;
  const counts = await loadWorkspaceCountsAndKeys({
    queryBus,
    activeSpace,
    activeTableId,
    includeTrashed,
    explicitStatusFilter: explicitStatus,
    filters,
    pageTotalCount: hasCustomFilter ? customFilteredItems.length : res.page.totalCount,
    needAllRecords: isSearchActive && !includeTrashed,
  });
  if (isStale()) return null;

  const projected = await projectListRecordsWithRecurrences({
    items: customFilteredItems,
    materializedOriginKeys: counts.materializedOriginKeys,
    enabledModules,
    includeTrashed,
    filters,
    nowMs,
    space: activeSpace,
  });
  if (isStale()) return null;

  const expandedSearch =
    isSearchActive && !includeTrashed && counts.allRecords
      ? expandSearchAncestorBranches(projected.records, counts.allRecords)
      : null;
  const finalRecords = expandedSearch ? expandedSearch.recordsWithAncestors : projected.records;
  const baseTotalCount = hasCustomFilter ? customFilteredItems.length : res.page.totalCount;
  const visibleCount = (deferDateRange || hasCustomFilter)
    ? projected.records.length
    : Math.max(0, baseTotalCount + (projected.records.length - customFilteredItems.length));
  const hiddenByDefaultsCount =
    counts.hiddenCompletedCount +
    counts.hiddenArchivableCount +
    projected.hiddenRecurrencesCount;
  const totalInCarnet = includeTrashed
    ? counts.trashCount
    : Math.max(counts.allNonTrashedCount, visibleCount);
  const headerTotalCount = includeTrashed ? counts.activeCarnetCount : visibleCount;

  return {
    records: finalRecords,
    projectedOccurrences: projected.projectedOccurrences,
    searchDirectMatchIds: expandedSearch?.directMatchIds,
    searchAncestorIds: expandedSearch?.ancestorIds,
    visibleCount,
    totalInCarnet,
    headerTotalCount,
    trashCount: counts.trashCount,
    hiddenByDefaultsCount,
    hiddenCompletedCount: counts.hiddenCompletedCount,
    hiddenArchivableCount: counts.hiddenArchivableCount,
    hiddenRecurrencesCount: projected.hiddenRecurrencesCount,
  };
}
