/**
 * @file src/renderer/rendererWorkspaceCycle.ts
 * @description Cycle de rendu de l'espace de travail (`First-Run`, coquille persistante de Carnet,
 *   compteurs globaux & Corbeille, projection récurrences, état actif/déplié unique et montage
 *   `ViewPlugin`/`BriquePlugin`). Zéro import de `views`, `briques`, `templates`.
 */

import type { CarnetToneId, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { AppContextSnapshot } from '../contracts/aiPilot.ts';
import type { FieldRegistryContract, ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace, DeviceZoomPrefs } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import type { PermanentBannerStackController } from '../ui-kit/bannersAndOpfsScreens.ts';
import type { CarnetsHubScreenController } from '../ui-kit/carnetsHubScreen.ts';
import type { FirstRunProfileDraft, FirstRunScreenController } from '../ui-kit/firstRunScreen.ts';
import type { HeaderOptionM1Controller } from '../ui-kit/headerOptionM1.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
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
import { buildWorkspaceHeaderUpdate, collectWbsParentIds } from './headerToolbarBuilder.ts';
import { extractCarnetCatalogs, readNonEmptyStr } from './rendererHelpers.ts';
import { toHeaderSummary } from './rendererPreferences.ts';
import { buildListViewDataPayload, loadWorkspaceCountsAndKeys, queryAndProjectPluginView } from './rendererWorkspaceCycleHelpers.ts';
import { isCarnetSpaceReadOnly } from './shellModalsBridge.ts';
import { loadAndRenderRecordsBody, type RenderedRecordsBodyHandle } from './workspaceRecordsList.ts';
import { mountCarnetsHubEntry, mountFirstRunEntry } from './workspaceEntryScreens.ts';
import { createPersistentWorkspaceShell, type PersistentWorkspaceShellHandle } from './workspaceViewBuilder.ts';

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
  readonly stack: NavigationOverlayStack;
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
  readonly onCreateCarnet?: () => void;
  readonly onOpenCarnetSettings?: (carnetId: UUIDv7) => void;
  readonly onRestoreOrSync?: () => void;
  readonly onOpenBackupModal: () => void;
  readonly onRequestRefresh: () => Promise<void>;
}

export interface WorkspaceCycleController {
  teardownContent(): void;
  syncSnapshot(carnetSpace: CanonicalSpace | null): void;
  syncBanners(): void;
  syncLiveViewState(): void;
  getProjectedOccurrences(): Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  toggleExpandAll(): void;
  toggleDndNesting(): boolean;
  selectAllVisible(): void;
  mountFirstRun(): void;
  mountCarnetsHub(carnets: readonly CanonicalSpace[], activeCarnetId: UUIDv7 | null): void;
  renderWorkspace(
    carnets: readonly CanonicalSpace[],
    activeSpace: CanonicalSpace,
    seq: number
  ): Promise<void>;
}

interface LivePluginViewCache {
  readonly doc: Document;
  readonly hostEl: HTMLElement;
  readonly activeSpace: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly viewId: string;
  readonly readOnly: boolean;
  readonly loader: ViewPluginLoader;
  readonly items: readonly CanonicalRecord[];
  readonly totalInCarnet: number;
  readonly visibleCount: number;
  readonly includeTrashed: boolean;
  readonly hasFilters: boolean;
  readonly hiddenByDefaultsCount: number;
  readonly hiddenCompletedCount: number;
  readonly hiddenArchivableCount: number;
  readonly hiddenRecurrencesCount: number;
  readonly projectedOccurrences: Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  readonly filters: ViewFiltersState;
}

export function createWorkspaceCycleController(d: WorkspaceCycleDeps): WorkspaceCycleController {
  let activeFirstRun: FirstRunScreenController | null = null;
  let activeCarnetsHub: CarnetsHubScreenController | null = null;
  let activeWorkspaceShell: PersistentWorkspaceShellHandle | null = null;
  let activeRecordsBody: RenderedRecordsBodyHandle | null = null;
  const expandedDetailIds = new Set<string>();
  const expandedWbsIds = new Set<string>();
  let dndNestingEnabled = false;
  let lastTrashCount = 0;
  let lastScopeKey = '';
  let latestProjectedOccurrences: Readonly<Record<string, ProjectedListOccurrenceMeta>> = {};
  let liveViewCache: LivePluginViewCache | null = null;
  let syncingLiveView = false;

  const computeHasFilters = (): boolean => (
    d.getSearchQuery().trim().length > 0 || countActiveViewFilters(d.getFiltersState()) > 0
  );

  function teardownContent(): void {
    d.getViewHost()?.teardownViewContent();
    d.getViewHost()?.disposeFiltersPanel();
    activeFirstRun?.unmount();
    activeFirstRun = null;
    activeCarnetsHub?.unmount();
    activeCarnetsHub = null;
    activeRecordsBody?.dispose();
    activeRecordsBody = null;
    activeWorkspaceShell?.unmount();
    activeWorkspaceShell = null;
    liveViewCache = null;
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

  function buildCachedViewData(cache: LivePluginViewCache) {
    const viewHost = d.getViewHost()!;
    const barState = d.getActionBar()?.getState();
    const activeRecordId = barState?.activeRecordId ?? null;
    const selectedIds = barState ? new Set<string>(barState.selectedIds) : new Set<string>();
    return buildListViewDataPayload({
      doc: cache.doc,
      win: d.win,
      activeSpace: cache.activeSpace,
      activeTableId: cache.activeTableId,
      readOnly: cache.readOnly,
      items: cache.items,
      totalInCarnet: cache.totalInCarnet,
      visibleCount: cache.visibleCount,
      includeTrashed: cache.includeTrashed,
      hasFilters: cache.hasFilters,
      hiddenByDefaultsCount: cache.hiddenByDefaultsCount,
      hiddenCompletedCount: cache.hiddenCompletedCount,
      hiddenArchivableCount: cache.hiddenArchivableCount,
      hiddenRecurrencesCount: cache.hiddenRecurrencesCount,
      activeRecordId,
      selectedIds,
      expandedIds: new Set<string>(expandedWbsIds),
      expandedDetailIds: new Set<string>(expandedDetailIds),
      dndNestingEnabled,
      projectedOccurrences: cache.projectedOccurrences,
      filters: cache.filters,
      viewHost,
      commandBus: d.commandBus,
      queryBus: d.queryBus,
      uiActionBus: d.uiActionBus,
      userContext: d.userContext,
      i18nSvc: d.i18nSvc,
      stack: d.stack,
      nowFn: d.nowFn,
      isDisposed: d.isDisposed,
      getActionBar: d.getActionBar,
      syncSnapshot,
      onActivateRecord: (recordId) => {
        const bar = d.getActionBar();
        if (!bar) return;
        syncingLiveView = true;
        try {
          if (recordId === null) {
            bar.deactivateRecord();
          } else {
            const target = cache.items.find((r) => r.id === recordId);
            bar.activateRecord(recordId, target?.title);
          }
        } finally {
          syncingLiveView = false;
        }
        syncSnapshot(cache.activeSpace);
        syncLiveViewState();
      },
      onToggleExpand: (_recordId, nextExpanded) => {
        expandedWbsIds.clear();
        for (const id of nextExpanded) expandedWbsIds.add(id);
        syncLiveViewState();
      },
      onToggleDetails: (recordId, expanded) => {
        if (expanded) expandedDetailIds.add(recordId);
        else expandedDetailIds.delete(recordId);
        syncLiveViewState();
      },
      onSelectionChange: (nextSelected) => {
        const bar = d.getActionBar();
        if (!bar) return;
        syncingLiveView = true;
        try {
          bar.setSelectedIds(nextSelected);
        } finally {
          syncingLiveView = false;
        }
        syncSnapshot(cache.activeSpace);
        syncLiveViewState();
      },
      applyFiltersFromPanel: d.applyFiltersFromPanel,
      runInternalDispatch: d.runInternalDispatch,
      pushBlockedResult: d.pushBlockedResult,
      pushUndoToast: d.pushUndoToast,
      onRequestRefresh: d.onRequestRefresh,
    });
  }

  function syncLiveViewState(): void {
    if (syncingLiveView || !liveViewCache || d.isDisposed()) return;
    const viewHost = d.getViewHost();
    if (!viewHost) return;
    const cache = liveViewCache;
    void viewHost.mountView({
      doc: cache.doc,
      hostEl: cache.hostEl,
      space: cache.activeSpace,
      viewId: cache.viewId,
      activeTableId: cache.activeTableId,
      readOnly: cache.readOnly,
      viewLoader: cache.loader,
      viewData: buildCachedViewData(cache),
      isStale: () => d.isDisposed(),
    });
  }

  function mountFirstRun(): void {
    const doc = d.getDoc();
    const mainViewportEl = d.getMainViewport();
    if (!doc || !mainViewportEl) return;
    teardownContent();
    expandedDetailIds.clear();
    latestProjectedOccurrences = {};
    lastScopeKey = '';
    d.setCurrentReadOnly(false);
    d.setTotalCount(0);
    syncBanners();
    activeFirstRun = mountFirstRunEntry({
      appVersion: d.appVersion,
      doc,
      win: d.win,
      mainViewportEl,
      i18nSvc: d.i18nSvc,
      userContext: d.userContext,
      header: d.getHeader(),
      actionBar: d.getActionBar(),
      onFirstRunCreate: d.onFirstRunCreate,
      onRestoreOrSync: d.onRestoreOrSync ?? d.onOpenBackupModal,
      onOpenBackupModal: d.onOpenBackupModal,
    });
    syncSnapshot(null);
  }

  function mountCarnetsHub(carnets: readonly CanonicalSpace[], activeCarnetId: UUIDv7 | null): void {
    const doc = d.getDoc();
    const mainViewportEl = d.getMainViewport();
    if (!doc || !mainViewportEl) return;
    teardownContent();
    expandedDetailIds.clear();
    latestProjectedOccurrences = {};
    lastScopeKey = '';
    d.setCurrentReadOnly(false);
    d.setTotalCount(0);
    syncBanners();
    activeCarnetsHub = mountCarnetsHubEntry({
      carnets,
      activeCarnetId,
      doc,
      mainViewportEl,
      i18nSvc: d.i18nSvc,
      userContext: d.userContext,
      entitlementGate: d.entitlementGate,
      uiActionBus: d.uiActionBus,
      header: d.getHeader(),
      actionBar: d.getActionBar(),
      onCreateCarnet: d.onCreateCarnet,
      onFirstRunCreate: d.onFirstRunCreate,
      onOpenCarnetSettings: d.onOpenCarnetSettings,
      onOpenBackupModal: d.onOpenBackupModal,
    });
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
      viewHost.syncFiltersPanel(
        d.getFiltersState(),
        extractEnabledModules(activeSpace),
        extractCarnetCatalogs(activeSpace, d.i18nSvc).categoryOptions
      );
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
      hideFiltersTrigger: true,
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
    const includeTrashed = d.getIncludeTrashed();
    const scopeKey = `${activeSpace.id}|${includeTrashed ? 'trash' : 'carnet'}`;
    if (scopeKey !== lastScopeKey) {
      lastScopeKey = scopeKey;
      expandedDetailIds.clear();
      d.getActionBar()?.deactivateRecord();
    }

    const summaries = carnets.map((c) => toHeaderSummary(c, d.userContext, d.entitlementGate));
    const canCreate = (
      !readOnly ||
      carnets.length === 0 ||
      d.entitlementGate.getSnapshot().mode !== 'downgraded_readonly'
    );
    const activeSummary = summaries.find((s) => s.id === activeSpace.id) ?? null;
    const pushHdr = (tc: number, tot?: number): void => {
      lastTrashCount = tc;
      const flt = d.getFiltersState();
      d.getHeader()?.update(buildWorkspaceHeaderUpdate({
        i18nSvc: d.i18nSvc, activeSummary, summaries, canCreateCarnet: canCreate,
        menuPrefs: d.userContext.getActiveUser()?.menuPrefs,
        multiUserEnabled: d.userContext.listUsers().length > 1,
        trashCount: tc, totalElementsCount: tot, includeTrashed, readOnly,
        items: liveViewCache?.items ?? [],
        selectedCount: d.getActionBar()?.getState().selectedIds.size ?? 0,
        showCompleted: flt.showCompleted, showRecurrences: flt.showRecurrences,
        dndNestingEnabled, expandedWbsIds,
        activeViewId: normalizeViewId(d.getActiveViewId()),
        onOpenTrash: () => { void d.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: !d.getIncludeTrashed() }); },
        onSelectView: (vid) => { void d.uiActionBus.dispatchUiAction({ kind: 'switch_view', viewId: vid }); },
      }));
    };
    pushHdr(lastTrashCount);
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
      const loaded = await queryAndProjectPluginView({
        queryBus: d.queryBus,
        activeSpace,
        activeTableId: d.getActiveTableId(),
        searchQuery: d.getSearchQuery(),
        explicitStatus: d.getStatusFilter(),
        filters,
        includeArchived: d.getIncludeArchived(),
        includeTrashed,
        pageLimit: d.pageLimit,
        offset: d.getOffset(),
        reqSeq,
        nowMs: d.nowFn(),
        isStale: () => d.isDisposed() || d.isRenderStale(seq) || !d.isQuerySeqCurrent(reqSeq),
      });
      if (!loaded) return;
      latestProjectedOccurrences = loaded.projectedOccurrences;

      d.setTotalCount(loaded.visibleCount);
      pushHdr(loaded.trashCount, loaded.headerTotalCount);

      const currentActiveId = d.getActionBar()?.getState().activeRecordId ?? null;
      if (currentActiveId && !loaded.records.some((r) => r.id === currentActiveId)) {
        syncingLiveView = true;
        try {
          d.getActionBar()?.deactivateRecord();
        } finally {
          syncingLiveView = false;
        }
      }

      const nextCache: LivePluginViewCache = {
        doc,
        hostEl: activeWorkspaceShell.bodyHostEl,
        activeSpace,
        activeTableId: d.getActiveTableId(),
        viewId: normView,
        readOnly,
        loader,
        items: loaded.records,
        totalInCarnet: loaded.totalInCarnet,
        visibleCount: loaded.visibleCount,
        includeTrashed,
        hasFilters: computeHasFilters(),
        hiddenByDefaultsCount: loaded.hiddenByDefaultsCount,
        hiddenCompletedCount: loaded.hiddenCompletedCount,
        hiddenArchivableCount: loaded.hiddenArchivableCount,
        hiddenRecurrencesCount: loaded.hiddenRecurrencesCount,
        projectedOccurrences: loaded.projectedOccurrences,
        filters,
      };
      liveViewCache = nextCache;
      pushHdr(loaded.trashCount, loaded.headerTotalCount);
      await viewHost.mountView({
        doc,
        hostEl: activeWorkspaceShell.bodyHostEl,
        space: activeSpace,
        viewId: normView,
        activeTableId: d.getActiveTableId(),
        readOnly,
        viewLoader: loader,
        viewData: buildCachedViewData(nextCache),
        isStale: () => d.isDisposed() || d.isRenderStale(seq),
      });
      if (d.isDisposed() || d.isRenderStale(seq)) return;
      syncSnapshot(activeSpace);
      void viewHost.maybeOpenTemplateNotice(doc, activeSpace, d.getCurrentTheme());
      return;
    }

    liveViewCache = null;
    latestProjectedOccurrences = {};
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
      includeTrashed,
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
    const fallbackCounts = await loadWorkspaceCountsAndKeys({
      queryBus: d.queryBus,
      activeSpace,
      activeTableId: d.getActiveTableId(),
      includeTrashed,
      explicitStatusFilter: d.getStatusFilter(),
      filters: d.getFiltersState(),
      pageTotalCount: loaded.totalCount,
    });
    if (d.isDisposed() || d.isRenderStale(seq)) return;
    d.setTotalCount(loaded.totalCount);
    const headerTotalCount = includeTrashed ? fallbackCounts.activeCarnetCount : loaded.totalCount;
    d.getHeader()?.update({
      trashCount: fallbackCounts.trashCount,
      totalElementsCount: headerTotalCount,
      totalElementsTitle: d.i18nSvc.t('nav.header_total_elements_title', {
        count: headerTotalCount,
      }),
    });
    activeRecordsBody?.dispose();
    activeRecordsBody = loaded.handle;
    syncSnapshot(activeSpace);
    void viewHost.maybeOpenTemplateNotice(doc, activeSpace, d.getCurrentTheme());
  }

  return {
    teardownContent,
    syncSnapshot,
    syncBanners,
    syncLiveViewState,
    getProjectedOccurrences: () => latestProjectedOccurrences,
    toggleExpandAll(): void {
      const parents = collectWbsParentIds(liveViewCache?.items ?? []);
      const allExp = parents.length > 0 && parents.every((id) => expandedWbsIds.has(id));
      expandedWbsIds.clear();
      if (!allExp) for (const id of parents) expandedWbsIds.add(id);
      syncLiveViewState();
    },
    toggleDndNesting(): boolean {
      dndNestingEnabled = !dndNestingEnabled;
      syncLiveViewState();
      return dndNestingEnabled;
    },
    selectAllVisible(): void {
      const bar = d.getActionBar();
      const items = liveViewCache?.items ?? [];
      if (!bar || items.length === 0) return;
      const cur = bar.getState().selectedIds;
      const allSel = cur.size >= items.length;
      syncingLiveView = true;
      try { bar.setSelectedIds(allSel ? new Set() : new Set(items.map((r) => r.id))); }
      finally { syncingLiveView = false; }
      if (liveViewCache) syncSnapshot(liveViewCache.activeSpace);
      syncLiveViewState();
    },
    mountFirstRun,
    mountCarnetsHub,
    renderWorkspace,
  };
}
