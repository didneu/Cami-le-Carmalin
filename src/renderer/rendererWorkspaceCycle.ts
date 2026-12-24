/**
 * @file src/renderer/rendererWorkspaceCycle.ts
 * @description Cycle de rendu de l'espace de travail (`First-Run`, coquille persistante de Carnet,
 *   panneau « Affichage & Filtres », montage `ViewPlugin`/`BriquePlugin` ou liste canonique).
 *   Zéro import de `views`, `briques`, `templates`.
 */

import type { CarnetToneId, PriorityCode, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { AppContextSnapshot } from '../contracts/aiPilot.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { FieldRegistryContract } from '../contracts/plugins.ts';
import type { CanonicalSpace, DeviceZoomPrefs } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import type { PermanentBannerStackController } from '../ui-kit/bannersAndOpfsScreens.ts';
import {
  createFirstRunScreen,
  type FirstRunProfileDraft,
  type FirstRunScreenController,
} from '../ui-kit/firstRunScreen.ts';
import type { HeaderOptionM1Controller } from '../ui-kit/headerOptionM1.ts';
import {
  countActiveViewFilters,
  type ViewFiltersState,
} from '../ui-kit/viewFiltersAndZoomPanel.ts';
import {
  extractEnabledModules,
  getRegisteredViewPluginLoader,
  normalizeViewId,
  type CarnetViewHostController,
  type ViewPluginLoader,
} from './carnetViewHost.ts';
import {
  createBlankCanonicalRecord,
  extractCategoryLabelsFromSpace,
  readNonEmptyStr,
  resolveEffectiveStatusFilter,
  SORT_FIELD_MAP,
} from './rendererHelpers.ts';
import { toHeaderSummary } from './rendererPreferences.ts';
import { isCarnetSpaceReadOnly } from './shellModalsBridge.ts';
import {
  loadAndRenderRecordsBody,
  type RenderedRecordsBodyHandle,
} from './workspaceRecordsList.ts';
import {
  createPersistentWorkspaceShell,
  type PersistentWorkspaceShellHandle,
} from './workspaceViewBuilder.ts';

export interface WorkspaceCycleDeps {
  readonly appVersion: string;
  readonly pageLimit: number;
  readonly hasAiPilotLoader: boolean;
  readonly isSmallScreen?: boolean;
  readonly win?: Window;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly uiActionBus: UiActionBus;
  readonly userContext: UserContext;
  readonly entitlementGate: EntitlementGate;
  readonly fieldRegistry: FieldRegistryContract<HTMLElement>;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly instancePluginLoaders: ReadonlyMap<string, ViewPluginLoader>;
  readonly getDoc: () => Document | null;
  readonly getMainViewport: () => HTMLElement | null;
  readonly getHeader: () => HeaderOptionM1Controller | null;
  readonly getActionBar: () => FixedContextActionBarController | null;
  readonly getBanners: () => PermanentBannerStackController | null;
  readonly getViewHost: () => CarnetViewHostController | null;
  readonly isDisposed: () => boolean;
  readonly isRenderStale: (seq: number) => boolean;
  readonly getHomeMode: () => boolean;
  readonly getActiveTableId: () => UUIDv7 | null;
  readonly getActiveViewId: () => string;
  readonly getSearchQuery: () => string;
  readonly getStatusFilter: () => readonly SystemStatusCode[];
  readonly getFiltersState: () => ViewFiltersState;
  readonly getZoomPrefs: () => DeviceZoomPrefs;
  readonly getIncludeArchived: () => boolean;
  readonly getIncludeTrashed: () => boolean;
  readonly getOffset: () => number;
  readonly getReadOnly: () => boolean;
  readonly getCurrentTheme: () => string;
  readonly getLastActiveSpace: () => CanonicalSpace | null;
  readonly setLastActiveSpace: (sp: CanonicalSpace | null) => void;
  readonly setCurrentReadOnly: (ro: boolean) => void;
  readonly setActiveCarnetId: (id: UUIDv7 | null) => void;
  readonly setTotalCount: (n: number) => void;
  readonly setOffset: (n: number) => void;
  readonly setLatestQuerySeq: (seq: number) => void;
  readonly isQuerySeqCurrent: (seq: number) => boolean;
  readonly applySearchFromInput: (q: string) => void;
  readonly applyFiltersFromPanel: (next: ViewFiltersState) => void;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
  readonly onFirstRunCreate: (draft?: FirstRunProfileDraft) => Promise<void>;
  readonly onOpenBackupModal: () => void;
  readonly onRequestRefresh: () => Promise<void>;
}

export interface WorkspaceCycleController {
  teardownContent(): void;
  syncSnapshot(carnetSpace: CanonicalSpace | null): void;
  syncBanners(): void;
  mountFirstRun(): void;
  renderWorkspace(
    carnets: readonly CanonicalSpace[],
    activeSpace: CanonicalSpace,
    seq: number
  ): Promise<void>;
}

export function createWorkspaceCycleController(d: WorkspaceCycleDeps): WorkspaceCycleController {
  let activeFirstRun: FirstRunScreenController | null = null;
  let activeWorkspaceShell: PersistentWorkspaceShellHandle | null = null;
  let activeRecordsBody: RenderedRecordsBodyHandle | null = null;

  const computeHasFilters = (): boolean => (
    d.getSearchQuery().trim().length > 0 || countActiveViewFilters(d.getFiltersState()) > 0
  );

  function teardownContent(): void {
    d.getViewHost()?.teardownViewContent();
    d.getViewHost()?.disposeFiltersPanel();
    activeFirstRun?.unmount();
    activeFirstRun = null;
    activeRecordsBody?.dispose();
    activeRecordsBody = null;
    activeWorkspaceShell?.unmount();
    activeWorkspaceShell = null;
    d.getMainViewport()?.replaceChildren();
  }

  function syncSnapshot(carnetSpace: CanonicalSpace | null): void {
    d.setLastActiveSpace(carnetSpace);
    const home = d.getHomeMode();
    const actionBar = d.getActionBar();
    const selIds = actionBar ? Array.from(actionBar.getState().selectedIds) : [];
    const activeId = actionBar?.getState().activeRecordId ?? null;
    const patch: Partial<AppContextSnapshot> = {
      activeCarnetId: home ? null : (carnetSpace?.id ?? null),
      activeCarnetName: home ? null : (carnetSpace?.name ?? null),
      activeTableId: home ? null : d.getActiveTableId(),
      activeViewId: home ? null : d.getActiveViewId(),
      selectedRecordIds: selIds.length > 0 ? selIds : (activeId ? [activeId] : []),
      searchQuery: d.getSearchQuery(),
      statusFilter: [...d.getStatusFilter()],
      readOnly: d.getReadOnly(),
      locale: d.i18nSvc.getLocale(),
      aiCapabilityEnabled: d.hasAiPilotLoader && d.entitlementGate.can('feature:ai_assistant'),
    };
    d.uiActionBus.updateContextSnapshot(patch);
  }

  function syncBanners(): void {
    const banners = d.getBanners();
    if (!banners) return;
    const downgraded = d.entitlementGate.getSnapshot().mode === 'downgraded_readonly';
    if (downgraded && d.getReadOnly()) {
      banners.upsertBanner({
        kind: 'entitlement_readonly',
        priority: 3,
        visible: true,
        deferredWhileModalOpen: false,
      });
    } else {
      banners.removeBanner('entitlement_readonly');
    }
  }

  function mountFirstRun(): void {
    const doc = d.getDoc();
    const mainViewportEl = d.getMainViewport();
    if (!doc || !mainViewportEl) return;
    teardownContent();
    d.setCurrentReadOnly(false);
    d.setTotalCount(0);
    d.getHeader()?.update({ activeCarnet: null, showToolbar: false, securityState: 'unsecured' });
    d.getActionBar()?.deactivateRecord();
    d.getActionBar()?.clearSelection();
    syncBanners();
    const u = d.userContext.getActiveUser();
    activeFirstRun = createFirstRunScreen({
      appVersion: d.appVersion,
      doc,
      win: d.win,
      i18n: d.i18nSvc,
      initialProfile: u ? { displayName: u.displayName, email: u.email ?? '' } : undefined,
      onCreateFirstCarnet: (draft) => {
        void d.onFirstRunCreate(draft);
      },
      onRestoreOrSync: d.onOpenBackupModal,
      onImportBackup: d.onOpenBackupModal,
    });
    activeFirstRun.mount(mainViewportEl);
    syncSnapshot(null);
  }

  function ensureShell(
    activeSpace: CanonicalSpace,
    readOnly: boolean,
    isPluginView: boolean
  ): void {
    const doc = d.getDoc();
    const mainViewportEl = d.getMainViewport();
    const viewHost = d.getViewHost();
    if (!doc || !mainViewportEl || !viewHost) return;
    const toneId = readNonEmptyStr(activeSpace.payload?.toneId, '1') as CarnetToneId;
    const hasFilters = computeHasFilters();
    const activeTableId = d.getActiveTableId();
    const desiredKey = (
      `${activeSpace.id}|${activeTableId ?? ''}|${readOnly ? '1' : '0'}|${isPluginView ? 'p' : 'd'}`
    );
    if (activeWorkspaceShell && activeWorkspaceShell.key === desiredKey) {
      activeWorkspaceShell.updateHeader({
        name: activeSpace.name,
        toneId,
        searchQuery: d.getSearchQuery(),
        hasFilters,
      });
      viewHost.syncFiltersPanel(d.getFiltersState(), extractEnabledModules(activeSpace));
      return;
    }
    teardownContent();
    activeWorkspaceShell = createPersistentWorkspaceShell({
      doc,
      i18nSvc: d.i18nSvc,
      space: activeSpace,
      readOnly,
      isPluginView,
      initialSearchQuery: d.getSearchQuery(),
      initialHasFilters: hasFilters,
      activeTableId,
      getActorUserId: () => d.userContext.getActiveUser()?.userId ?? null,
      nowFn: d.nowFn,
      onSearchChange: (q) => {
        d.applySearchFromInput(q);
        viewHost.syncFiltersPanel(d.getFiltersState());
        void d.onRequestRefresh();
      },
      onResetFilters: () => {
        void d.uiActionBus.dispatchUiAction({ kind: 'reset_filters' });
      },
      onQuickCreate: async (record, idempotencyToken) => {
        const res = await d.runInternalDispatch(() => d.commandBus.dispatch({
          kind: 'record.create',
          targetCarnetId: activeSpace.id,
          record,
          idempotencyToken,
        }));
        if (!res.ok) {
          d.pushBlockedResult(res);
          return false;
        }
        d.pushUndoToast('workspace.element_created');
        await d.onRequestRefresh();
        return true;
      },
    });
    mainViewportEl.appendChild(activeWorkspaceShell.element);
    viewHost.mountFiltersPanel({
      doc,
      win: d.win,
      slotEl: activeWorkspaceShell.filtersSlotEl,
      space: activeSpace,
      initialFilters: d.getFiltersState(),
      initialZoomPrefs: d.getZoomPrefs(),
      isSmallScreen: d.isSmallScreen,
      onApplyFilters: (next) => {
        d.applyFiltersFromPanel(next);
        void d.onRequestRefresh();
      },
    });
  }

  async function renderWorkspace(
    carnets: readonly CanonicalSpace[],
    activeSpace: CanonicalSpace,
    seq: number
  ): Promise<void> {
    const doc = d.getDoc();
    const viewHost = d.getViewHost();
    if (!doc || !d.getMainViewport() || !viewHost || d.isDisposed() || d.isRenderStale(seq)) {
      return;
    }
    const readOnly = isCarnetSpaceReadOnly(activeSpace, d.userContext, d.entitlementGate);
    d.setCurrentReadOnly(readOnly);
    d.setActiveCarnetId(activeSpace.id);
    const summaries = carnets.map((c) => toHeaderSummary(c, d.userContext, d.entitlementGate));
    const canCreate = (
      !readOnly ||
      carnets.length === 0 ||
      d.entitlementGate.getSnapshot().mode !== 'downgraded_readonly'
    );
    d.getHeader()?.update({
      activeCarnet: summaries.find((s) => s.id === activeSpace.id) ?? null,
      carnets: summaries,
      showToolbar: true,
      canCreateCarnet: canCreate,
    });
    d.getActionBar()?.setReadOnly(readOnly);
    syncBanners();

    const normView = normalizeViewId(d.getActiveViewId());
    const loader = d.instancePluginLoaders.get(normView) ?? getRegisteredViewPluginLoader(normView);
    ensureShell(activeSpace, readOnly, Boolean(loader));
    if (!activeWorkspaceShell) return;

    if (loader) {
      activeRecordsBody?.dispose();
      activeRecordsBody = null;
      const reqSeq = d.queryBus.nextRequestSeq();
      d.setLatestQuerySeq(reqSeq);
      const filters = d.getFiltersState();
      const includeTrashed = d.getIncludeTrashed();
      const effStatus = resolveEffectiveStatusFilter(activeSpace, d.getStatusFilter(), includeTrashed, filters);
      const hasDate = Boolean(filters.dateRange.fromIso || filters.dateRange.toIso);
      const res = await d.queryBus.queryRecords({
        ownerCarnetId: activeSpace.id,
        kind: d.getActiveTableId() ? `tbl_${d.getActiveTableId()}` : undefined,
        searchQuery: d.getSearchQuery().trim() || undefined,
        searchMode: filters.searchMode,
        statusFilter: effStatus,
        priorityFilter: filters.priorityFilter.length > 0 ? [...filters.priorityFilter] : undefined,
        categoryIds: filters.categoryFilter.length > 0 ? [...filters.categoryFilter] : undefined,
        dateRange: hasDate ? { field: 'any', fromIso: filters.dateRange.fromIso, toIso: filters.dateRange.toIso } : undefined,
        sortBy: SORT_FIELD_MAP[filters.sortBy],
        sortDirection: filters.sortDir,
        includeArchived: d.getIncludeArchived(),
        includeTrashed: includeTrashed ? true : undefined,
        onlyTrashed: includeTrashed ? true : undefined,
        limit: d.pageLimit,
        offset: d.getOffset(),
        requestSeq: reqSeq,
      });
      if (d.isDisposed() || d.isRenderStale(seq) || !d.isQuerySeqCurrent(reqSeq)) return;
      const items = res.page.items;
      const hasFilters = computeHasFilters();
      let totalInCarnet = res.page.totalCount;
      let hiddenByDefaultsCount = 0;
      if (items.length === 0 && !includeTrashed && !hasFilters) {
        const allRes = await d.queryBus.queryRecords({
          ownerCarnetId: activeSpace.id,
          kind: d.getActiveTableId() ? `tbl_${d.getActiveTableId()}` : undefined,
          includeArchived: true,
          includeTrashed: false,
          limit: 1,
          offset: 0,
        });
        if (d.isDisposed() || d.isRenderStale(seq)) return;
        totalInCarnet = allRes.page.totalCount;
        hiddenByDefaultsCount = totalInCarnet;
      }
      d.setTotalCount(res.page.totalCount);
      const defaultPrio = readNonEmptyStr(activeSpace.payload?.defaultPriority, 'normale');
      const customFields = Array.isArray(activeSpace.payload?.customFields)
        ? (activeSpace.payload.customFields as unknown as FieldDefinition[])
        : [];
      await viewHost.mountView({
        doc,
        hostEl: activeWorkspaceShell.bodyHostEl,
        space: activeSpace,
        viewId: normView,
        activeTableId: d.getActiveTableId(),
        readOnly,
        viewLoader: loader,
        viewData: {
          records: items,
          totalInCarnet,
          includeTrashed,
          hasActiveFilters: hasFilters,
          hiddenByDefaultsCount,
          customFields,
          categoryLabels: extractCategoryLabelsFromSpace(activeSpace),
          onQuickCreate: (title, statusCode) => {
            const ts = d.nowFn();
            const rec = createBlankCanonicalRecord({
              ownerCarnetId: activeSpace.id,
              tableId: d.getActiveTableId(),
              title,
              statusCode,
              priorityCode: defaultPrio as PriorityCode,
              actorId: d.userContext.getActiveUser()?.userId ?? null,
              timestampMs: ts,
            });
            void d.runInternalDispatch(() => d.commandBus.dispatch({
              kind: 'record.create',
              targetCarnetId: activeSpace.id,
              record: rec,
            })).then((out) => {
              if (!out.ok) {
                d.pushBlockedResult(out);
                return;
              }
              d.pushUndoToast('workspace.element_created');
              void d.onRequestRefresh();
            });
          },
          onOpenRecord: (recordId) => {
            const target = items.find((r) => r.id === recordId);
            if (!target) return;
            d.getActionBar()?.activateRecord(target.id, target.title);
            syncSnapshot(activeSpace);
            viewHost.openEditorModal({
              doc,
              mode: 'edit',
              space: activeSpace,
              activeTableId: d.getActiveTableId(),
              record: target,
              readOnly,
              customFields,
              parentCandidates: items.map((r) => ({ id: r.id, title: r.title })),
            });
          },
          onReorderRecord: (recordId, nextRankKey) => {
            void d.runInternalDispatch(() => d.commandBus.dispatch({
              kind: 'record.update',
              targetCarnetId: activeSpace.id,
              recordId,
              patch: { rankKey: nextRankKey, updatedAtMs: d.nowFn() },
            })).then((out) => {
              if (!out.ok) d.pushBlockedResult(out);
              else void d.onRequestRefresh();
            });
          },
          onRestoreRecord: (recordId) => {
            void d.runInternalDispatch(() => d.commandBus.dispatch({
              kind: 'record.restore',
              targetCarnetId: activeSpace.id,
              recordIds: [recordId],
            })).then((out) => {
              if (!out.ok) d.pushBlockedResult(out);
              else void d.onRequestRefresh();
            });
          },
          onPurgeRecord: (recordId) => {
            void d.runInternalDispatch(() => d.commandBus.dispatch({
              kind: 'record.purge',
              targetCarnetId: activeSpace.id,
              recordIds: [recordId],
              confirmedDoubleCheck: true,
            })).then((out) => {
              if (!out.ok) d.pushBlockedResult(out);
              else void d.onRequestRefresh();
            });
          },
          onResetFilters: () => {
            void d.uiActionBus.dispatchUiAction({ kind: 'reset_filters' });
          },
          onShowHiddenDefaults: () => {
            d.applyFiltersFromPanel({ ...filters, showCompleted: true, showArchivable: true });
            void d.onRequestRefresh();
          },
          onBackToCarnet: () => {
            void d.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: false });
          },
        },
        isStale: () => d.isDisposed() || d.isRenderStale(seq),
      });
      if (d.isDisposed() || d.isRenderStale(seq)) return;
      syncSnapshot(activeSpace);
      void viewHost.maybeOpenTemplateNotice(doc, activeSpace, d.getCurrentTheme());
      return;
    }

    viewHost.teardownViewContent();
    const reqSeq = d.queryBus.nextRequestSeq();
    d.setLatestQuerySeq(reqSeq);
    const loaded = await loadAndRenderRecordsBody({
      doc,
      hostEl: activeWorkspaceShell.bodyHostEl,
      space: activeSpace,
      activeTableId: d.getActiveTableId(),
      readOnly,
      searchQuery: d.getSearchQuery(),
      statusFilter: d.getStatusFilter(),
      filtersState: d.getFiltersState(),
      includeArchived: d.getIncludeArchived(),
      includeTrashed: d.getIncludeTrashed(),
      offset: d.getOffset(),
      pageLimit: d.pageLimit,
      requestSeq: reqSeq,
      isStale: () => d.isDisposed() || d.isRenderStale(seq) || !d.isQuerySeqCurrent(reqSeq),
      queryBus: d.queryBus,
      commandBus: d.commandBus,
      uiActionBus: d.uiActionBus,
      actionBar: d.getActionBar(),
      fieldRegistry: d.fieldRegistry,
      i18nSvc: d.i18nSvc,
      nowFn: d.nowFn,
      runInternalDispatch: d.runInternalDispatch,
      pushBlockedResult: d.pushBlockedResult,
      pushUndoToast: d.pushUndoToast,
      onSyncSnapshot: () => syncSnapshot(d.getLastActiveSpace()),
      onFocusQuickCreate: () => activeWorkspaceShell?.focusQuickCreate(),
      onPageChange: (nextOffset) => {
        d.setOffset(nextOffset);
        void d.onRequestRefresh();
      },
      onRequestRefresh: d.onRequestRefresh,
    });
    if (!loaded || d.isDisposed() || d.isRenderStale(seq)) return;
    d.setTotalCount(loaded.totalCount);
    activeRecordsBody?.dispose();
    activeRecordsBody = loaded.handle;
    syncSnapshot(activeSpace);
    void viewHost.maybeOpenTemplateNotice(doc, activeSpace, d.getCurrentTheme());
  }

  return {
    teardownContent,
    syncSnapshot,
    syncBanners,
    mountFirstRun,
    renderWorkspace,
  };
}
