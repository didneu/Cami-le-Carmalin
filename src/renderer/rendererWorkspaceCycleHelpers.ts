/**
 * @file src/renderer/rendererWorkspaceCycleHelpers.ts
 * @description Helpers purs, chargement des compteurs indépendants et constructeurs de callbacks
 *   Vue Liste / Modale 6 gabarits / double confirmation de purge Corbeille (scission préventive
 *   de `rendererWorkspaceCycle.ts`). Zéro import de `views`, `briques`, `templates`.
 */

import type {
  PriorityCode,
  RecurrenceIdempotencyKey,
  SystemStatusCode,
  UUIDv7,
} from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import { openConfirmDialog } from '../ui-kit/confirmDialog.ts';
import type { ElementEditorCapacityNotice } from '../ui-kit/elementEditorModal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { ViewFiltersState } from '../ui-kit/viewFiltersAndZoomPanel.ts';
import type { CarnetViewHostController, CarnetViewLiveData } from './carnetViewHost.ts';
import {
  executeOccurrenceAction,
  handleToggleRecordDone,
} from './listCompletionHelpers.ts';
import {
  isRecurrencesModuleEnabled,
  projectListRecordsWithRecurrences,
} from './listRecurrenceProjection.ts';
import {
  createBlankCanonicalRecord,
  extractCarnetCatalogs,
  extractEnabledModules,
  isPlainRecord,
  readNonEmptyStr,
  resolveEffectiveStatusFilter,
  SORT_FIELD_MAP,
} from './rendererHelpers.ts';

const DEFAULT_DAILY_MAX_ITEMS = 8;

/** Collecte récursivement tous les identifiants descendants d'un élément WBS (anti-cycle). */
export function collectDescendantIds(
  records: readonly CanonicalRecord[],
  rootId: string
): string[] {
  const descendants: string[] = [];
  const queue: string[] = [rootId];
  const visited = new Set<string>(queue);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const candidate of records) {
      if (candidate.parentId === cur && !visited.has(candidate.id)) {
        visited.add(candidate.id);
        descendants.push(candidate.id);
        queue.push(candidate.id);
      }
    }
  }
  return descendants;
}

/** Construit un évaluateur calme de capacité journalière (si `planification-capacite` active). */
export function buildCapacityEvaluator(
  space: CanonicalSpace,
  records: readonly CanonicalRecord[],
  i18nSvc: I18nContract,
  excludeRecordId?: string
): ((dateLocal: string | null) => ElementEditorCapacityNotice | null) | undefined {
  const enabledModules = extractEnabledModules(space);
  const hasCapacity = enabledModules.some(
    (m) => m === 'planification-capacite' || m.startsWith('planification-capacite:')
  );
  if (!hasCapacity) return undefined;

  const rawCfg = isPlainRecord(space.payload?.['planification-capacite'])
    ? space.payload['planification-capacite']
    : null;
  const maxItems = (
    rawCfg && typeof rawCfg.maxItemsPerDay === 'number' && rawCfg.maxItemsPerDay > 0
      ? Math.floor(rawCfg.maxItemsPerDay)
      : DEFAULT_DAILY_MAX_ITEMS
  );

  return (dateLocal: string | null): ElementEditorCapacityNotice | null => {
    if (!dateLocal || dateLocal.trim().length < 10) return null;
    const dayIso = dateLocal.trim().slice(0, 10);
    let count = 1;
    for (const rec of records) {
      if (rec.id === excludeRecordId) continue;
      if (rec.trashedAtMs !== null || rec.deletedAt !== null) continue;
      if (rec.statusCode === 'termine' || rec.statusCode === 'archivable' || rec.statusCode === 'supprime') {
        continue;
      }
      const anchor = rec.startLocal ?? rec.dueLocal;
      if (anchor && anchor.slice(0, 10) === dayIso) {
        count += 1;
      }
    }
    if (count > maxItems) {
      return {
        level: 'warn',
        message: i18nSvc.t('capacity.callout_over_title', {
          date: dayIso,
          count,
          max: maxItems,
        }),
      };
    }
    return {
      level: 'info',
      message: i18nSvc.t('capacity.callout_load_title', {
        date: dayIso,
        count,
        max: maxItems,
      }),
    };
  };
}

export interface WorkspaceCountsSnapshot {
  readonly trashCount: number;
  readonly activeCarnetCount: number;
  readonly allNonTrashedCount: number;
  readonly hiddenCompletedCount: number;
  readonly hiddenArchivableCount: number;
  readonly materializedOriginKeys: ReadonlySet<string>;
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
  };
}

export interface ProjectedWorkspaceQueryResult {
  readonly records: readonly CanonicalRecord[];
  readonly projectedOccurrences: Readonly<Record<string, ProjectedListOccurrenceMeta>>;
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
  const enabledModules = extractEnabledModules(activeSpace);
  const recurrencesActive = !includeTrashed && isRecurrencesModuleEnabled(enabledModules);
  const hasDate = Boolean(filters.dateRange.fromIso || filters.dateRange.toIso);
  const deferDateRange = hasDate && recurrencesActive && filters.showRecurrences;
  const res = await queryBus.queryRecords({
    ownerCarnetId: activeSpace.id,
    kind: activeTableId ? `tbl_${activeTableId}` : undefined,
    searchQuery: searchQuery.trim() || undefined,
    searchMode: filters.searchMode,
    statusFilter: effStatus,
    priorityFilter: filters.priorityFilter.length > 0 ? [...filters.priorityFilter] : undefined,
    categoryIds: filters.categoryFilter.length > 0 ? [...filters.categoryFilter] : undefined,
    dateRange: hasDate && !deferDateRange
      ? { field: 'any', fromIso: filters.dateRange.fromIso, toIso: filters.dateRange.toIso }
      : undefined,
    sortBy: SORT_FIELD_MAP[filters.sortBy],
    sortDirection: filters.sortDir,
    includeArchived,
    includeTrashed: includeTrashed ? true : undefined,
    onlyTrashed: includeTrashed ? true : undefined,
    limit: recurrencesActive ? Math.max(pageLimit, 500) : pageLimit,
    offset: deferDateRange ? 0 : offset,
    requestSeq: reqSeq,
  });
  if (isStale()) return null;

  const counts = await loadWorkspaceCountsAndKeys({
    queryBus,
    activeSpace,
    activeTableId,
    includeTrashed,
    explicitStatusFilter: explicitStatus,
    filters,
    pageTotalCount: res.page.totalCount,
  });
  if (isStale()) return null;

  const projected = await projectListRecordsWithRecurrences({
    items: res.page.items,
    materializedOriginKeys: counts.materializedOriginKeys,
    enabledModules,
    includeTrashed,
    filters,
    nowMs,
    space: activeSpace,
  });
  if (isStale()) return null;
  const visibleCount = deferDateRange
    ? projected.records.length
    : Math.max(0, res.page.totalCount + (projected.records.length - res.page.items.length));
  const hiddenByDefaultsCount =
    counts.hiddenCompletedCount +
    counts.hiddenArchivableCount +
    projected.hiddenRecurrencesCount;
  const totalInCarnet = includeTrashed
    ? counts.trashCount
    : Math.max(counts.allNonTrashedCount, visibleCount);
  const headerTotalCount = includeTrashed ? counts.activeCarnetCount : visibleCount;

  return {
    records: projected.records,
    projectedOccurrences: projected.projectedOccurrences,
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

export interface BuildListViewDataParams {
  readonly doc: Document;
  readonly win?: Window;
  readonly activeSpace: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly readOnly: boolean;
  readonly items: readonly CanonicalRecord[];
  readonly totalInCarnet: number;
  readonly visibleCount?: number;
  readonly includeTrashed: boolean;
  readonly hasFilters: boolean;
  readonly hiddenByDefaultsCount: number;
  readonly hiddenCompletedCount?: number;
  readonly hiddenArchivableCount?: number;
  readonly hiddenRecurrencesCount?: number;
  readonly activeRecordId?: string | null;
  readonly selectedIds?: ReadonlySet<string>;
  readonly expandedIds?: ReadonlySet<string>;
  readonly expandedDetailIds?: ReadonlySet<string>;
  readonly dndNestingEnabled?: boolean;
  readonly projectedOccurrences?: Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  readonly filters: ViewFiltersState;
  readonly viewHost: CarnetViewHostController;
  readonly commandBus: CommandBus;
  readonly queryBus?: QueryBus;
  readonly uiActionBus: UiActionBus;
  readonly userContext: UserContext;
  readonly i18nSvc: I18nContract;
  readonly stack: NavigationOverlayStack;
  readonly nowFn: () => number;
  readonly isDisposed: () => boolean;
  readonly getActionBar: () => FixedContextActionBarController | null;
  readonly syncSnapshot: (space: CanonicalSpace) => void;
  readonly onActivateRecord?: (recordId: string | null) => void;
  readonly onToggleExpand?: (recordId: UUIDv7, expandedIds: ReadonlySet<string>) => void;
  readonly onToggleDetails?: (recordId: string, expanded: boolean) => void;
  readonly onSelectionChange?: (selectedIds: ReadonlySet<string>) => void;
  readonly applyFiltersFromPanel: (next: ViewFiltersState) => void;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
  readonly onRequestRefresh: () => Promise<void>;
}

/** Construit les données et callbacks de `ViewPlugin` Liste (`4.1` correctif). */
export function buildListViewDataPayload(p: BuildListViewDataParams): CarnetViewLiveData {
  const catalogs = extractCarnetCatalogs(p.activeSpace, p.i18nSvc);
  const defaultPrio = readNonEmptyStr(p.activeSpace.payload?.defaultPriority, 'normale');
  const supportsVoiceInput = !p.readOnly && !p.includeTrashed;

  const createQuickRecord = async (title: string, statusCode: SystemStatusCode): Promise<boolean> => {
    const cleanTitle = title.trim();
    if (cleanTitle.length === 0) return false;
    const ts = p.nowFn();
    const rec = createBlankCanonicalRecord({
      ownerCarnetId: p.activeSpace.id,
      tableId: p.activeTableId,
      title: cleanTitle,
      statusCode,
      priorityCode: defaultPrio as PriorityCode,
      actorId: p.userContext.getActiveUser()?.userId ?? null,
      timestampMs: ts,
    });
    const out = await p.runInternalDispatch(() => p.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: p.activeSpace.id,
      record: rec,
    }));
    if (!out.ok) {
      p.pushBlockedResult(out);
      return false;
    }
    p.pushUndoToast('workspace.element_created');
    void p.onRequestRefresh();
    return true;
  };

  const projectedOccurrencesSafe = p.projectedOccurrences ?? {};

  const toggleDoneCtx = {
    doc: p.doc,
    stack: p.stack,
    i18nSvc: p.i18nSvc,
    nowFn: p.nowFn,
    activeSpace: p.activeSpace,
    activeTableId: p.activeTableId,
    items: p.items,
    projectedOccurrences: projectedOccurrencesSafe,
    filters: p.filters,
    commandBus: p.commandBus,
    queryBus: p.queryBus,
    isDisposed: p.isDisposed,
    runInternalDispatch: p.runInternalDispatch,
    pushBlockedResult: p.pushBlockedResult,
    pushUndoToast: p.pushUndoToast,
    onRequestRefresh: p.onRequestRefresh,
  };

  return {
    records: p.items,
    totalInCarnet: p.totalInCarnet,
    visibleCount: p.visibleCount ?? p.items.length,
    includeTrashed: p.includeTrashed,
    hasActiveFilters: p.hasFilters,
    hiddenByDefaultsCount: p.hiddenByDefaultsCount,
    hiddenCompletedCount: p.hiddenCompletedCount ?? 0,
    hiddenArchivableCount: p.hiddenArchivableCount ?? 0,
    hiddenRecurrencesCount: p.hiddenRecurrencesCount ?? 0,
    activeRecordId: p.activeRecordId ?? null,
    selectedIds: p.selectedIds ?? new Set<string>(),
    expandedIds: p.expandedIds,
    expandedDetailIds: p.expandedDetailIds ?? new Set<string>(),
    dndNestingEnabled: p.dndNestingEnabled,
    useExternalActionBar: true,
    projectedOccurrences: projectedOccurrencesSafe,
    supportsVoiceInput,
    customFields: catalogs.customFields,
    categoryLabels: catalogs.categoryLabels,
    statusLabels: catalogs.statusLabels,
    priorityLabels: catalogs.priorityLabels,
    nowMs: p.nowFn(),
    onQuickCreate: (title: string, statusCode: SystemStatusCode) => {
      void createQuickRecord(title, statusCode);
    },
    onVoiceInputRequest: (signal?: AbortSignal) => {
      if (p.readOnly || p.includeTrashed || p.isDisposed() || signal?.aborted) return;
      const triggerEl = p.doc.querySelector?.('[data-list-voice-create="true"]') as HTMLElement | null;
      void import('./quickVoiceCreate.ts')
        .then(({ startQuickVoiceCreate }) => {
          if (p.isDisposed() || signal?.aborted) return;
          return startQuickVoiceCreate({
            win: p.win,
            doc: p.doc,
            stack: p.stack,
            i18nService: p.i18nSvc,
            signal,
            triggerEl,
            onCreateNouveau: (title: string) => createQuickRecord(title, 'nouveau'),
          });
        })
        .catch(() => {
          /* ignore lazy voice chunk load abort */
        });
    },
    onActivateRecord: p.onActivateRecord,
    onToggleExpand: p.onToggleExpand,
    onToggleDetails: p.onToggleDetails,
    onSelectionChange: p.onSelectionChange,
    onToggleDone: (recordId: string, done: boolean) => {
      void handleToggleRecordDone(toggleDoneCtx, recordId, done);
    },
    onCompleteOccurrence: (seriesRecordId: UUIDv7, occurrenceKey: RecurrenceIdempotencyKey) => {
      void executeOccurrenceAction(toggleDoneCtx, 'complete', seriesRecordId, occurrenceKey);
    },
    onDetachOccurrence: (seriesRecordId: UUIDv7, occurrenceKey: RecurrenceIdempotencyKey) => {
      void executeOccurrenceAction(toggleDoneCtx, 'detach', seriesRecordId, occurrenceKey);
    },
    onOpenRecord: (recordId: UUIDv7, explicitOccKey?: RecurrenceIdempotencyKey | null) => {
      const occMeta = projectedOccurrencesSafe[recordId];
      const occurrenceKey = explicitOccKey ?? occMeta?.occurrenceKey ?? null;
      const openWithRecord = (target: CanonicalRecord): void => {
        p.getActionBar()?.activateRecord(recordId, target.title);
        p.syncSnapshot(p.activeSpace);
        p.viewHost.openEditorModal({
          doc: p.doc,
          mode: 'edit',
          space: p.activeSpace,
          activeTableId: p.activeTableId,
          record: target,
          occurrenceKey,
          readOnly: p.readOnly,
          customFields: catalogs.customFields,
          categoryOptions: catalogs.categoryOptions,
          parentCandidates: p.items.map((r) => ({ id: r.id, title: r.title })),
          descendantIds: collectDescendantIds(p.items, target.id),
          onEvaluateCapacity: buildCapacityEvaluator(p.activeSpace, p.items, p.i18nSvc, target.id),
        });
      };

      if (occMeta?.isVirtualOccurrence && p.queryBus) {
        void p.queryBus.getRecord(occMeta.seriesRecordId).then((seriesRec) => {
          if (seriesRec && !p.isDisposed()) openWithRecord(seriesRec);
        });
        return;
      }
      const target = p.items.find((r) => r.id === recordId);
      if (target) openWithRecord(target);
    },
    onReorderRecord: (recordId: UUIDv7, nextRankKey: string) => {
      const meta = projectedOccurrencesSafe[recordId];
      const realId = meta?.isVirtualOccurrence ? meta.seriesRecordId : recordId;
      void p.runInternalDispatch(() => p.commandBus.dispatch({
        kind: 'record.update',
        targetCarnetId: p.activeSpace.id,
        recordId: realId,
        patch: { rankKey: nextRankKey, updatedAtMs: p.nowFn() },
      })).then((out) => {
        if (!out.ok) p.pushBlockedResult(out);
        else void p.onRequestRefresh();
      });
    },
    onRestoreRecord: (recordId: UUIDv7) => {
      void p.runInternalDispatch(() => p.commandBus.dispatch({
        kind: 'record.restore',
        targetCarnetId: p.activeSpace.id,
        recordIds: [recordId],
      })).then((out) => {
        if (!out.ok) p.pushBlockedResult(out);
        else void p.onRequestRefresh();
      });
    },
    onPurgeRecord: (recordId: UUIDv7) => {
      const target = p.items.find((r) => r.id === recordId);
      const targetTitle = target?.title ?? '';
      void openConfirmDialog({
        title: p.i18nSvc.t('workspace.purge_confirm_title'),
        message: p.i18nSvc.t('workspace.purge_confirm_msg', { title: targetTitle }),
        step2Message: p.i18nSvc.t('workspace.purge_confirm_step2'),
        destructive: true,
        doubleConfirm: true,
        doc: p.doc,
        stack: p.stack,
      }).then((confirmed) => {
        if (!confirmed || p.isDisposed()) return;
        return p.runInternalDispatch(() => p.commandBus.dispatch({
          kind: 'record.purge',
          targetCarnetId: p.activeSpace.id,
          recordIds: [recordId],
          confirmedDoubleCheck: true,
        })).then((out) => {
          if (!out.ok) p.pushBlockedResult(out);
          else void p.onRequestRefresh();
        });
      });
    },
    onResetFilters: () => {
      void p.uiActionBus.dispatchUiAction({ kind: 'reset_filters' });
    },
    onShowHiddenDefaults: () => {
      p.applyFiltersFromPanel({
        ...p.filters,
        showCompleted: true,
        showArchivable: true,
        showRecurrences: true,
      });
      void p.onRequestRefresh();
    },
    onBackToCarnet: () => {
      void p.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: false });
    },
  };
}
