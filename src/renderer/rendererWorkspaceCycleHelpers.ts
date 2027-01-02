/**
 * @file src/renderer/rendererWorkspaceCycleHelpers.ts
 * @description Helpers purs, chargement des compteurs indépendants et constructeurs de callbacks
 *   Vue Liste / Modale 6 gabarits / double confirmation de purge Corbeille (scission préventive
 *   de `rendererWorkspaceCycle.ts`). Zéro import de `views`, `briques`, `templates`.
 */

import type {
  RecurrenceIdempotencyKey,
  SystemStatusCode,
  UUIDv7,
} from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type {
  ListRecordHierarchyMove,
  ProjectedListOccurrenceMeta,
} from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import type { ElementEditorCapacityNotice } from '../ui-kit/elementEditorModal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { ViewFiltersState } from '../ui-kit/viewFiltersStateHelpers.ts';
import type { CarnetViewHostController, CarnetViewLiveData } from './carnetViewHost.ts';
import { normalizePrimaryDateField } from '../compute/primaryDateMath.ts';
import { buildHierarchyMoveRecordPatches } from './hierarchyMoveHelpers.ts';
import { handleToggleRecordDone } from './listCompletionHelpers.ts';
import {
  handleVirtualOccurrenceDrop,
  tryReabsorbExceptionOnDrop,
} from './recurrenceExceptionDndHelpers.ts';
import {
  extractCarnetCatalogs,
  extractEnabledModules,
  isPlainRecord,
} from './rendererHelpers.ts';

export { buildHierarchyMoveRecordPatches } from './hierarchyMoveHelpers.ts';
export {
  loadWorkspaceCountsAndKeys,
  queryAndProjectPluginView,
  type ProjectedWorkspaceQueryResult,
  type WorkspaceCountsSnapshot,
} from './workspaceViewBuilder.ts';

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
  readonly searchDirectMatchIds?: ReadonlySet<string>;
  readonly searchAncestorIds?: ReadonlySet<string>;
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
  readonly onExpandParent?: (parentId: UUIDv7) => void;
  readonly onToggleDetails?: (recordId: string, expanded: boolean) => void;
  readonly onSelectionChange?: (selectedIds: ReadonlySet<string>) => void;
  readonly applyFiltersFromPanel: (next: ViewFiltersState) => void;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
  readonly pushInfo?: (titleKey: string) => void;
  readonly onRequestRefresh: () => Promise<void>;
}

/** Construit les données et callbacks de `ViewPlugin` Liste (`4.1` correctif). */
export function buildListViewDataPayload(p: BuildListViewDataParams): CarnetViewLiveData {
  const catalogs = extractCarnetCatalogs(p.activeSpace, p.i18nSvc);
  const supportsVoiceInput = !p.readOnly && !p.includeTrashed;

  const createQuickRecord = async (
    title: string,
    statusCode: SystemStatusCode,
    applyPrefillAndFilter = false
  ): Promise<boolean> => {
    const cleanTitle = title.trim();
    if (cleanTitle.length === 0) return false;
    const { buildQuickCreateCanonicalRecord } = await import('./carnetEditorToolsHelpers.ts');
    const rec = buildQuickCreateCanonicalRecord({
      space: p.activeSpace,
      activeTableId: p.activeTableId,
      title: cleanTitle,
      statusCode,
      actorId: p.userContext.getActiveUser()?.userId ?? null,
      timestampMs: p.nowFn(),
      categoryFilter: p.filters.categoryFilter,
      applyPrefillAndFilter,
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
    adoptTargetDateOnDrop: true,
    useExternalActionBar: true,
    projectedOccurrences: projectedOccurrencesSafe,
    searchDirectMatchIds: p.searchDirectMatchIds,
    searchAncestorIds: p.searchAncestorIds,
    carnetPrimaryDateField: normalizePrimaryDateField(p.activeSpace.payload?.primaryDateField),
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
            onNotifyError: p.pushInfo ? (reasonKey) => p.pushInfo?.(reasonKey) : undefined,
            onCreateNouveau: (title: string) => createQuickRecord(title, 'nouveau', true),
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
    onOpenRecord: (recordId: UUIDv7, explicitOccKey?: RecurrenceIdempotencyKey | null) => {
      const occMeta = projectedOccurrencesSafe[recordId];
      const isVirtual = Boolean(occMeta?.isVirtualOccurrence);
      const occurrenceKey = isVirtual ? null : (explicitOccKey ?? occMeta?.occurrenceKey ?? null);
      const openWithRecord = (target: CanonicalRecord): void => {
        p.getActionBar()?.activateRecord(target.id, target.title);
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
          parentCandidates: p.items
            .filter((r) => !projectedOccurrencesSafe[r.id]?.isVirtualOccurrence)
            .map((r) => ({ id: r.id, title: r.title })),
          descendantIds: collectDescendantIds(p.items, target.id),
          onEvaluateCapacity: buildCapacityEvaluator(p.activeSpace, p.items, p.i18nSvc, target.id),
        });
      };

      if (isVirtual && occMeta) {
        const localMaster = p.items.find((r) => r.id === occMeta.seriesRecordId);
        if (localMaster) {
          openWithRecord(localMaster);
          return;
        }
        if (p.queryBus) {
          void p.queryBus.getRecord(occMeta.seriesRecordId).then((seriesRec) => {
            if (seriesRec && !p.isDisposed()) openWithRecord(seriesRec);
          });
        }
        return;
      }
      const target = p.items.find((r) => r.id === recordId);
      if (target) openWithRecord(target);
    },
    onReorderRecord: (recordId: UUIDv7, nextRankKey: string) => {
      const meta = projectedOccurrencesSafe[recordId];
      if (meta?.isVirtualOccurrence) return;
      void p.runInternalDispatch(() => p.commandBus.dispatch({
        kind: 'record.update',
        targetCarnetId: p.activeSpace.id,
        recordId,
        patch: { rankKey: nextRankKey, updatedAtMs: p.nowFn() },
      })).then((out) => {
        if (!out.ok) p.pushBlockedResult(out);
        else void p.onRequestRefresh();
      });
    },
    onMoveRecord: (move: ListRecordHierarchyMove) => {
      if (move.blockedReason === 'locked_noop') {
        p.pushInfo?.('listView.dnd_nesting_locked');
        return;
      }
      if (move.blockedReason === 'forbidden') {
        p.pushInfo?.('listView.dnd_move_forbidden');
        return;
      }
      const nowMs = p.nowFn();
      const actorUserId = p.userContext.getActiveUser()?.userId ?? null;
      const dndExcCtx = {
        activeSpace: p.activeSpace,
        items: p.items,
        projectedOccurrences: projectedOccurrencesSafe,
        commandBus: p.commandBus,
        queryBus: p.queryBus,
        actorUserId,
        nowMs,
        isDisposed: p.isDisposed,
        runInternalDispatch: p.runInternalDispatch,
        pushBlockedResult: p.pushBlockedResult,
        pushUndoToast: p.pushUndoToast,
        pushInfo: p.pushInfo,
        onRequestRefresh: p.onRequestRefresh,
      };
      const meta = projectedOccurrencesSafe[move.movedRecordId];
      if (meta?.isVirtualOccurrence) {
        void handleVirtualOccurrenceDrop(dndExcCtx, move, meta);
        return;
      }

      const movedRec = p.items.find((r) => r.id === move.movedRecordId) ?? null;
      const runStandardMove = (): void => {
        const carnetPrimaryDateField = normalizePrimaryDateField(p.activeSpace.payload?.primaryDateField);
        const built = buildHierarchyMoveRecordPatches({
          records: p.items,
          move,
          nowMs,
          actorUserId,
          carnetPrimaryDateField,
        });
        if (built.blockedReason) {
          p.pushInfo?.(
            built.blockedReason === 'locked_noop'
              ? 'listView.dnd_nesting_locked'
              : 'listView.dnd_move_forbidden'
          );
          return;
        }
        if (built.patches.length === 0) return;
        const commands = built.patches.map((entry) => ({
          kind: 'record.update' as const,
          targetCarnetId: p.activeSpace.id,
          actorUserId,
          recordId: entry.recordId,
          patch: entry.patch,
          skipReopenAncestors: true,
        }));
        void p.runInternalDispatch(() => p.commandBus.dispatchBatch({
          batchId: generateUuidV7(nowMs),
          carnetId: p.activeSpace.id,
          labelKey: 'listView.dnd_moved_toast',
          actorUserId,
          commands,
        })).then((out) => {
          if (!out.ok) {
            p.pushBlockedResult(out);
            return;
          }
          if (move.nextParentId !== null) {
            p.onExpandParent?.(move.nextParentId);
          }
          p.pushUndoToast('listView.dnd_moved_toast');
          void p.onRequestRefresh();
        });
      };

      if (movedRec?.recurrenceOriginKey) {
        void tryReabsorbExceptionOnDrop(dndExcCtx, move, movedRec).then((reabsorbed) => {
          if (!reabsorbed && !p.isDisposed()) runStandardMove();
        });
        return;
      }
      runStandardMove();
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
      void import('../ui-kit/confirmDialog.ts')
        .then(({ openConfirmDialog }) => openConfirmDialog({
          title: p.i18nSvc.t('workspace.purge_confirm_title'),
          message: p.i18nSvc.t('workspace.purge_confirm_msg', { title: targetTitle }),
          step2Message: p.i18nSvc.t('workspace.purge_confirm_step2'),
          destructive: true,
          doubleConfirm: true,
          doc: p.doc,
          stack: p.stack,
        }))
        .then((confirmed) => {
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
