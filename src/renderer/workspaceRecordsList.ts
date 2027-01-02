/**
 * @file src/renderer/workspaceRecordsList.ts
 * @description Rendu de la liste paginée de cartes d'éléments (`src/renderer/`) avec
 *   états vides strictement dissociés (`trash_empty` vs `filtered_empty` vs `carnet_empty`, `G.3`).
 */

import type { CarnetToneId, JsonObject, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { QuerySchemaSummary } from '../contracts/aiPilot.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { FieldRegistryContract } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import { createBadge, type BadgeController } from '../ui-kit/badge.ts';
import { createEmptyState, type EmptyStateController } from '../ui-kit/bannersAndOpfsScreens.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { createCard, type CardController } from '../ui-kit/card.ts';
import { mkEl } from '../ui-kit/domUtils.ts';
import { countActiveViewFilters, type ViewFiltersState } from '../ui-kit/viewFiltersStateHelpers.ts';
import {
  applyCustomStatusPriorityFilters,
  hasCustomStatusPriorityFilters,
  isPlainRecord,
  readNonEmptyStr,
  resolveEffectiveStatusFilter,
  resolveWorkspacePrimaryDateSortQuery,
  resolveWorkspacePriorityFilter,
  resolveWorkspaceSortCriteria,
} from './rendererHelpers.ts';

function readFacetFieldValue(record: CanonicalRecord, field: FieldDefinition): JsonObject[string] | undefined {
  const facets = isPlainRecord(record.facets) ? record.facets : {};
  if (field.briqueId && isPlainRecord(facets[field.briqueId])) {
    const val = (facets[field.briqueId] as Record<string, unknown>)[field.fieldId];
    if (val !== undefined) return val as JsonObject[string];
  }
  const custom = isPlainRecord(facets.custom) ? facets.custom : facets;
  return custom[field.fieldId] as JsonObject[string] | undefined;
}

export interface RecordsBodyRenderContext {
  readonly doc: Document;
  readonly hostEl: HTMLElement;
  readonly i18nSvc: I18nContract;
  readonly fieldRegistry: FieldRegistryContract<HTMLElement>;
  readonly items: readonly CanonicalRecord[];
  readonly totalCount: number;
  readonly offset: number;
  readonly pageLimit: number;
  readonly schemaSummary: QuerySchemaSummary;
  readonly carnetId: UUIDv7;
  readonly toneId: CarnetToneId;
  readonly readOnly: boolean;
  readonly hasFilters: boolean;
  readonly includeTrashed?: boolean;
  readonly activeRecordId: string | null;
  readonly selectedIds: ReadonlySet<string>;
  readonly onSelectRecord: (record: CanonicalRecord) => void;
  readonly onToggleStatus: (record: CanonicalRecord, nextStatus: SystemStatusCode) => void;
  readonly onTrashRecord: (record: CanonicalRecord) => void;
  readonly onResetFilters: () => void;
  readonly onExitTrash?: () => void;
  readonly onFocusQuickCreate: () => void;
  readonly onPageChange: (nextOffset: number) => void;
}

export interface RenderedRecordsBodyHandle {
  dispose(): void;
}

function mountEmptyListState(
  ctx: RecordsBodyRenderContext,
  listWrap: HTMLElement
): EmptyStateController {
  const { doc, i18nSvc, readOnly } = ctx;
  const isTrash = ctx.includeTrashed === true;
  const emptyKind = isTrash ? 'trash_empty' : (ctx.hasFilters ? 'filtered_empty' : 'carnet_empty');
  listWrap.setAttribute('data-empty-state', emptyKind);
  const title = isTrash
    ? i18nSvc.t('empty.trash_elements')
    : ctx.hasFilters
      ? i18nSvc.t('empty.filtered_elements')
      : i18nSvc.t('empty.carnet_elements');
  const actionLabel = (isTrash || ctx.hasFilters)
    ? i18nSvc.t('empty.reset_filters')
    : i18nSvc.t('empty.create_element');
  const emptyState = createEmptyState({
    title,
    actionLabel,
    readOnly: (isTrash || ctx.hasFilters) ? false : readOnly,
    doc,
    onAction: () => {
      if (isTrash) {
        if (ctx.onExitTrash) ctx.onExitTrash();
        else ctx.onResetFilters();
      } else if (ctx.hasFilters) {
        ctx.onResetFilters();
      } else {
        ctx.onFocusQuickCreate();
      }
    },
  });
  emptyState.mount(listWrap);
  return emptyState;
}

export function renderRecordsBody(ctx: RecordsBodyRenderContext): RenderedRecordsBodyHandle {
  const { doc, hostEl, i18nSvc, items, totalCount, offset, pageLimit, readOnly } = ctx;
  const cards: CardController[] = [];
  const buttons: ButtonController[] = [];
  const badges: BadgeController[] = [];
  let emptyState: EmptyStateController | null = null;
  hostEl.replaceChildren();

  const listWrap = mkEl(doc, 'div', 'cami-workspace-list');
  listWrap.setAttribute('data-workspace-list', 'true');

  if (items.length === 0) {
    emptyState = mountEmptyListState(ctx, listWrap);
  } else {
    const visibleFields = ctx.schemaSummary.fields.slice(0, 3);
    for (const record of items) {
      const card = createCard({
        title: record.title,
        toneId: ctx.toneId,
        interactive: true,
        hasChildActions: !readOnly,
        doc,
        selected: ctx.selectedIds.has(record.id),
        active: ctx.activeRecordId === record.id,
        onSelect: () => {
          ctx.onSelectRecord(record);
        },
      });
      card.element.setAttribute('data-record-id', record.id);
      card.element.setAttribute('data-status-code', record.statusCode);
      const metaRow = mkEl(doc, 'div', 'cami-workspace-card-meta');
      const statusBadge = createBadge({ kind: 'status', status: record.statusCode, doc });
      statusBadge.mount(metaRow);
      badges.push(statusBadge);
      if (record.priorityCode) {
        const prioBadge = createBadge({ kind: 'priority', priority: record.priorityCode, doc });
        prioBadge.mount(metaRow);
        badges.push(prioBadge);
      }
      card.body.appendChild(metaRow);
      if (visibleFields.length > 0) {
        const fieldsRow = mkEl(doc, 'div', 'cami-workspace-card-fields');
        for (const field of visibleFields) {
          const val = readFacetFieldValue(record, field);
          const desc = val !== undefined ? ctx.fieldRegistry.get(field.type) : undefined;
          if (!desc?.render) continue;
          const slot = mkEl(doc, 'div', 'cami-workspace-card-field-slot');
          desc.render(slot, field, val, 'badge');
          fieldsRow.appendChild(slot);
        }
        if (fieldsRow.childNodes.length > 0) card.body.appendChild(fieldsRow);
      }
      if (!readOnly) {
        const rowActions = mkEl(doc, 'div', 'cami-workspace-card-actions');
        const nextStatus: SystemStatusCode = record.statusCode === 'termine' ? 'active' : 'termine';
        const toggleBtn = createButton({
          label: i18nSvc.t(record.statusCode === 'termine' ? 'workspace.reopen_status' : 'workspace.mark_done'),
          variant: 'ghost',
          doc,
          onClick: (ev) => {
            ev.stopPropagation();
            ctx.onToggleStatus(record, nextStatus);
          },
        });
        toggleBtn.element.setAttribute('data-record-action', 'toggle-status');
        toggleBtn.element.setAttribute('data-target-record-id', record.id);
        toggleBtn.mount(rowActions);
        const trashBtn = createButton({
          label: i18nSvc.t('action.delete'),
          trashIcon: true,
          variant: 'danger',
          doc,
          onClick: (ev) => {
            ev.stopPropagation();
            ctx.onTrashRecord(record);
          },
        });
        trashBtn.element.setAttribute('data-record-action', 'trash');
        trashBtn.element.setAttribute('data-target-record-id', record.id);
        trashBtn.mount(rowActions);
        buttons.push(toggleBtn, trashBtn);
        card.body.appendChild(rowActions);
      }
      card.mount(listWrap);
      cards.push(card);
    }
  }
  hostEl.appendChild(listWrap);

  let pagerEl: HTMLElement | null = null;
  if (offset > 0 || offset + items.length < totalCount) {
    const pager = mkEl(doc, 'nav', 'cami-workspace-pagination');
    pagerEl = pager;
    const prevBtn = createButton({
      label: i18nSvc.t('workspace.page_prev'),
      variant: 'neutral',
      disabled: offset <= 0,
      doc,
      onClick: () => {
        ctx.onPageChange(Math.max(0, offset - pageLimit));
      },
    });
    prevBtn.mount(pager);
    buttons.push(prevBtn);
    pager.appendChild(mkEl(doc, 'span', 'cami-workspace-page-info', i18nSvc.t('workspace.page_info', {
      page: Math.floor(offset / pageLimit) + 1,
      total: Math.max(1, Math.ceil(totalCount / pageLimit)),
    })));
    const nextBtn = createButton({
      label: i18nSvc.t('workspace.page_next'),
      variant: 'neutral',
      disabled: offset + items.length >= totalCount,
      doc,
      onClick: () => {
        ctx.onPageChange(offset + pageLimit);
      },
    });
    nextBtn.mount(pager);
    buttons.push(nextBtn);
    hostEl.appendChild(pager);
  }

  return {
    dispose(): void {
      emptyState?.unmount();
      emptyState = null;
      for (const c of cards) c.unmount();
      for (const b of buttons) b.unmount();
      for (const bg of badges) bg.unmount();
      if (listWrap.parentNode === hostEl) {
        hostEl.removeChild(listWrap);
      }
      if (pagerEl && pagerEl.parentNode === hostEl) {
        hostEl.removeChild(pagerEl);
      }
    },
  };
}

export interface LoadAndRenderRecordsParams {
  readonly doc: Document;
  readonly hostEl: HTMLElement;
  readonly space: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly readOnly: boolean;
  readonly searchQuery: string;
  readonly statusFilter: readonly SystemStatusCode[];
  readonly filtersState: ViewFiltersState;
  readonly includeArchived: boolean;
  readonly includeTrashed: boolean;
  readonly offset: number;
  readonly pageLimit: number;
  readonly requestSeq: number;
  readonly isStale: () => boolean;
  readonly queryBus: QueryBus;
  readonly commandBus: CommandBus;
  readonly uiActionBus: UiActionBus;
  readonly actionBar: FixedContextActionBarController | null;
  readonly fieldRegistry: FieldRegistryContract<HTMLElement>;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
  readonly onSyncSnapshot: () => void;
  readonly onFocusQuickCreate: () => void;
  readonly onPageChange: (nextOffset: number) => void;
  readonly onRequestRefresh: () => Promise<void>;
}

export async function loadAndRenderRecordsBody(
  params: LoadAndRenderRecordsParams
): Promise<{ readonly totalCount: number; readonly handle: RenderedRecordsBodyHandle } | null> {
  const { space, activeTableId, searchQuery, statusFilter, filtersState, includeTrashed } = params;
  const effStatus = resolveEffectiveStatusFilter(space, statusFilter, includeTrashed, filtersState);
  const sortQuery = resolveWorkspacePrimaryDateSortQuery(filtersState.sortBy, space);
  const sortCriteria = resolveWorkspaceSortCriteria(filtersState, space);
  const primarySort = sortCriteria[0];
  const hasDate = Boolean(filtersState.dateRange.fromIso || filtersState.dateRange.toIso);
  const hasByFacet = Boolean(
    filtersState.categoryFilterByFacet &&
      Object.values(filtersState.categoryFilterByFacet).some((arr) => Array.isArray(arr) && arr.length > 0)
  );
  const hasCustomFilter = hasCustomStatusPriorityFilters(filtersState);
  const [recordsRes, schemaSummary] = await Promise.all([
    params.queryBus.queryRecords({
      ownerCarnetId: space.id,
      kind: activeTableId ? `tbl_${activeTableId}` : undefined,
      searchQuery: searchQuery.trim() || undefined,
      searchMode: filtersState.searchMode,
      statusFilter: effStatus,
      priorityFilter: resolveWorkspacePriorityFilter(filtersState.priorityFilter),
      nowUtcMs: params.nowFn(),
      primaryDateField: sortQuery.primaryDateField,
      categoryIds: !hasByFacet && filtersState.categoryFilter.length > 0 ? [...filtersState.categoryFilter] : undefined,
      categoryFilterByFacet: hasByFacet ? filtersState.categoryFilterByFacet : undefined,
      dateRange: hasDate
        ? { field: filtersState.dateField ?? 'any', fromIso: filtersState.dateRange.fromIso, toIso: filtersState.dateRange.toIso }
        : undefined,
      quickDateFilter: filtersState.quickDateFilter ?? null,
      onlyDuplicates: filtersState.onlyDuplicates ? true : undefined,
      hasMedia: filtersState.hasMedia ? true : undefined,
      recurrenceUnits: filtersState.recurrenceUnits && filtersState.recurrenceUnits.length > 0
        ? [...filtersState.recurrenceUnits]
        : undefined,
      sortBy: primarySort?.field ?? sortQuery.sortBy,
      sortFacetKey: primarySort?.facetKey ?? sortQuery.sortFacetKey,
      sortDirection: primarySort?.direction ?? filtersState.sortDir,
      sortCriteria,
      includeArchived: params.includeArchived,
      includeTrashed: includeTrashed ? true : undefined,
      onlyTrashed: includeTrashed ? true : undefined,
      limit: hasCustomFilter ? Math.max(params.pageLimit, 500) : params.pageLimit,
      offset: hasCustomFilter ? 0 : params.offset,
      requestSeq: params.requestSeq,
    }),
    params.queryBus.getSchemaSummary(space.id, activeTableId),
  ]);
  if (params.isStale()) return null;
  const filteredItems = hasCustomFilter
    ? applyCustomStatusPriorityFilters(recordsRes.page.items, filtersState)
    : recordsRes.page.items;
  const displayItems = hasCustomFilter
    ? filteredItems.slice(params.offset, params.offset + params.pageLimit)
    : filteredItems;
  const totalCount = hasCustomFilter ? filteredItems.length : recordsRes.page.totalCount;
  const activeId = params.actionBar?.getState().activeRecordId ?? null;
  if (activeId && !displayItems.some((r) => r.id === activeId)) {
    params.actionBar?.deactivateRecord();
  }
  const barState = params.actionBar?.getState();
  const hasFilters = searchQuery.trim().length > 0 || countActiveViewFilters(filtersState) > 0;
  const hideCompleted = (
    space.payload?.hideCompletedByDefault === true &&
    !filtersState.showCompleted &&
    statusFilter.length === 0 &&
    !includeTrashed
  );
  const handle = renderRecordsBody({
    doc: params.doc,
    hostEl: params.hostEl,
    i18nSvc: params.i18nSvc,
    fieldRegistry: params.fieldRegistry,
    items: displayItems,
    totalCount,
    offset: params.offset,
    pageLimit: params.pageLimit,
    schemaSummary,
    carnetId: space.id,
    toneId: readNonEmptyStr(space.payload?.toneId, '1') as CarnetToneId,
    readOnly: params.readOnly,
    hasFilters,
    includeTrashed,
    activeRecordId: barState?.activeRecordId ?? null,
    selectedIds: barState?.selectedIds ?? new Set(),
    onSelectRecord: (rec) => {
      params.actionBar?.activateRecord(rec.id, rec.title);
      params.onSyncSnapshot();
    },
    onToggleStatus: (rec, nextStatus) => {
      void params.runInternalDispatch(() => params.commandBus.dispatch({
        kind: 'record.update',
        targetCarnetId: space.id,
        recordId: rec.id,
        patch: { statusCode: nextStatus, updatedAtMs: params.nowFn() },
      })).then((res) => {
        if (!res.ok) {
          params.pushBlockedResult(res);
          return;
        }
        const hidden = nextStatus === 'termine' && hideCompleted;
        if (hidden && params.actionBar?.getState().activeRecordId === rec.id) {
          params.actionBar.deactivateRecord();
        }
        params.pushUndoToast(hidden ? 'workspace.element_marked_done_hidden' : 'notify.saved');
        void params.onRequestRefresh();
      });
    },
    onTrashRecord: (rec) => {
      void params.runInternalDispatch(() => params.commandBus.dispatch({
        kind: 'record.trash',
        targetCarnetId: space.id,
        recordIds: [rec.id],
      })).then((res) => {
        if (!res.ok) {
          params.pushBlockedResult(res);
          return;
        }
        if (params.actionBar?.getState().activeRecordId === rec.id) {
          params.actionBar.deactivateRecord();
        }
        params.pushUndoToast('workspace.element_trashed');
        void params.onRequestRefresh();
      });
    },
    onResetFilters: () => {
      void params.uiActionBus.dispatchUiAction({ kind: 'reset_filters' });
    },
    onExitTrash: () => {
      void params.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: false });
    },
    onFocusQuickCreate: params.onFocusQuickCreate,
    onPageChange: params.onPageChange,
  });
  return { totalCount: recordsRes.page.totalCount, handle };
}
