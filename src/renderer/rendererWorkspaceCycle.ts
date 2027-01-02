/**
 * @file src/renderer/rendererWorkspaceCycle.ts
 * @description Cycle de rendu de l'espace de travail (`First-Run`, coquille persistante de Carnet,
 *   compteurs globaux & Corbeille, projection récurrences, état actif/déplié unique et montage
 *   `ViewPlugin`/`BriquePlugin`). Zéro import de `views`, `briques`, `templates`.
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { AppContextSnapshot } from '../contracts/aiPilot.ts';
import type { ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import {
  clearCarnetPrintPageStyle,
  syncCarnetPrintPageStyle,
} from '../theme/printSettingsStyle.ts';
import type { CarnetsHubScreenController } from '../ui-kit/carnetsHubScreen.ts';
import type { FirstRunScreenController } from '../ui-kit/firstRunScreen.ts';
import {
  countActiveViewFilters,
  type ViewFiltersState,
} from '../ui-kit/viewFiltersStateHelpers.ts';
import {
  getRegisteredViewPluginLoader,
  normalizeViewId,
  type ViewPluginLoader,
} from './carnetViewHost.ts';
import { buildWorkspaceHeaderUpdate, collectWbsParentIds } from './headerToolbarBuilder.ts';
import { isRecurrencesModuleEnabled } from './listRecurrenceProjection.ts';
import { extractEnabledModules } from './rendererHelpers.ts';
import { toHeaderSummary } from './rendererPreferences.ts';
import { buildListViewDataPayload, queryAndProjectPluginView } from './rendererWorkspaceCycleHelpers.ts';
import {
  ensurePersistentWorkspaceShell,
  renderFallbackWorkspaceRecordsBody,
  type WorkspaceCycleController,
  type WorkspaceCycleDeps,
} from './rendererWorkspaceShellHelpers.ts';
import { isCarnetSpaceReadOnly } from './shellModalsBridge.ts';
import type { RenderedRecordsBodyHandle } from './workspaceRecordsList.ts';
import { mountCarnetsHubEntry, mountFirstRunEntry } from './workspaceEntryScreens.ts';
import type { PersistentWorkspaceShellHandle } from './workspaceViewBuilder.ts';

export type { WorkspaceCycleController, WorkspaceCycleDeps };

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
  readonly searchDirectMatchIds?: ReadonlySet<string>;
  readonly searchAncestorIds?: ReadonlySet<string>;
  readonly filters: ViewFiltersState;
}

export function createWorkspaceCycleController(d: WorkspaceCycleDeps): WorkspaceCycleController {
  let activeFirstRun: FirstRunScreenController | null = null;
  let activeCarnetsHub: CarnetsHubScreenController | null = null;
  let activeWorkspaceShell: PersistentWorkspaceShellHandle | null = null;
  let activeRecordsBody: RenderedRecordsBodyHandle | null = null;
  const expandedDetailIds = new Set<string>();
  const expandedWbsIds = new Set<string>();
  let preSearchExpandedWbsIds: Set<string> | null = null;
  let dndNestingEnabled = false;
  let lastTrashCount = 0;
  let lastScopeKey = '';
  let activeDisplayRecordId: string | null = null;
  let latestProjectedOccurrences: Readonly<Record<string, ProjectedListOccurrenceMeta>> = {};
  let liveViewCache: LivePluginViewCache | null = null;
  let syncingLiveView = false;
  let entryLoadSeq = 0;

  const computeHasFilters = (): boolean => (
    d.getSearchQuery().trim().length > 0 || countActiveViewFilters(d.getFiltersState()) > 0
  );

  function teardownContent(): void {
    entryLoadSeq += 1;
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
    activeDisplayRecordId = null;
    liveViewCache = null;
    const doc = d.getDoc();
    if (doc) clearCarnetPrintPageStyle(doc);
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
    const barActiveId = barState?.activeRecordId ?? null;
    let activeRecordId: string | null = barActiveId;
    if (barActiveId === null) {
      activeDisplayRecordId = null;
    } else if (activeDisplayRecordId !== null) {
      const occMeta = cache.projectedOccurrences[activeDisplayRecordId];
      const matchesVirtual =
        Boolean(occMeta?.isVirtualOccurrence && occMeta.seriesRecordId === barActiveId) &&
        cache.items.some((r) => r.id === activeDisplayRecordId);
      if (activeDisplayRecordId === barActiveId || matchesVirtual) {
        activeRecordId = activeDisplayRecordId;
      } else {
        activeDisplayRecordId = barActiveId;
      }
    }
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
      searchDirectMatchIds: cache.searchDirectMatchIds,
      searchAncestorIds: cache.searchAncestorIds,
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
          activeDisplayRecordId = recordId;
          if (recordId === null) {
            bar.deactivateRecord();
          } else {
            const occMeta = cache.projectedOccurrences[recordId];
            const barId = occMeta?.isVirtualOccurrence ? occMeta.seriesRecordId : recordId;
            const target = cache.items.find((r) => r.id === barId) ?? cache.items.find((r) => r.id === recordId);
            bar.activateRecord(barId, target?.title);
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
      onExpandParent: (parentId) => {
        expandedWbsIds.add(parentId);
      },
      onToggleDetails: (recordId, expanded) => {
        if (expanded) expandedDetailIds.add(recordId);
        else expandedDetailIds.delete(recordId);
        syncLiveViewState();
      },
      onSelectionChange: (nextSelected) => {
        const bar = d.getActionBar();
        if (!bar) return;
        const filtered = new Set<string>();
        for (const id of nextSelected) {
          if (!cache.projectedOccurrences[id]?.isVirtualOccurrence) filtered.add(id);
        }
        syncingLiveView = true;
        try {
          bar.setSelectedIds(filtered);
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
      pushInfo: d.pushInfo,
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

  async function mountFirstRun(): Promise<void> {
    const doc = d.getDoc();
    const mainViewportEl = d.getMainViewport();
    if (!doc || !mainViewportEl) return;
    teardownContent();
    const mySeq = entryLoadSeq;
    expandedDetailIds.clear();
    preSearchExpandedWbsIds = null;
    latestProjectedOccurrences = {};
    lastScopeKey = '';
    d.setCurrentReadOnly(false);
    d.setTotalCount(0);
    syncBanners();
    const ctrl = await mountFirstRunEntry({
      appVersion: d.appVersion,
      doc,
      win: d.win,
      mainViewportEl,
      i18nSvc: d.i18nSvc,
      userContext: d.userContext,
      header: d.getHeader(),
      actionBar: d.getActionBar(),
      pwaInstall: d.pwaInstall,
      onFirstRunCreate: d.onFirstRunCreate,
      onRestoreOrSync: d.onRestoreOrSync ?? d.onOpenBackupModal,
      onOpenBackupModal: d.onOpenBackupModal,
      isStale: () => d.isDisposed() || mySeq !== entryLoadSeq,
    });
    if (!ctrl) return;
    if (d.isDisposed() || mySeq !== entryLoadSeq) {
      ctrl.unmount();
      return;
    }
    activeFirstRun = ctrl;
    syncSnapshot(null);
  }

  async function mountCarnetsHub(
    carnets: readonly CanonicalSpace[],
    activeCarnetId: UUIDv7 | null
  ): Promise<void> {
    const doc = d.getDoc();
    const mainViewportEl = d.getMainViewport();
    if (!doc || !mainViewportEl) return;
    teardownContent();
    const mySeq = entryLoadSeq;
    expandedDetailIds.clear();
    preSearchExpandedWbsIds = null;
    latestProjectedOccurrences = {};
    lastScopeKey = '';
    d.setCurrentReadOnly(false);
    d.setTotalCount(0);
    syncBanners();
    const ctrl = await mountCarnetsHubEntry({
      carnets,
      activeCarnetId,
      doc,
      mainViewportEl,
      i18nSvc: d.i18nSvc,
      userContext: d.userContext,
      entitlementGate: d.entitlementGate,
      uiActionBus: d.uiActionBus,
      queryBus: d.queryBus,
      header: d.getHeader(),
      actionBar: d.getActionBar(),
      onCreateCarnet: d.onCreateCarnet,
      onFirstRunCreate: d.onFirstRunCreate,
      onOpenCarnetSettings: d.onOpenCarnetSettings,
      onOpenBackupModal: d.onOpenBackupModal,
      isStale: () => d.isDisposed() || mySeq !== entryLoadSeq,
    });
    if (!ctrl) return;
    if (d.isDisposed() || mySeq !== entryLoadSeq) {
      ctrl.unmount();
      return;
    }
    activeCarnetsHub = ctrl;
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
    activeWorkspaceShell = ensurePersistentWorkspaceShell({
      doc,
      win: d.win,
      mainViewportEl,
      viewHost,
      currentShell: activeWorkspaceShell,
      activeSpace,
      activeTableId: d.getActiveTableId(),
      readOnly,
      isPluginView,
      isSmallScreen: d.isSmallScreen,
      searchQuery: d.getSearchQuery(),
      hasFilters: computeHasFilters(),
      filtersState: d.getFiltersState(),
      zoomPrefs: d.getZoomPrefs(),
      commandBus: d.commandBus,
      uiActionBus: d.uiActionBus,
      userContext: d.userContext,
      i18nSvc: d.i18nSvc,
      nowFn: d.nowFn,
      teardownContent,
      applySearchFromInput: d.applySearchFromInput,
      applyFiltersFromPanel: d.applyFiltersFromPanel,
      getFiltersState: d.getFiltersState,
      runInternalDispatch: d.runInternalDispatch,
      pushBlockedResult: d.pushBlockedResult,
      pushUndoToast: d.pushUndoToast,
      onRequestRefresh: d.onRequestRefresh,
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
    syncCarnetPrintPageStyle(doc, activeSpace);
    const readOnly = isCarnetSpaceReadOnly(activeSpace, d.userContext, d.entitlementGate);
    d.setCurrentReadOnly(readOnly);
    d.setActiveCarnetId(activeSpace.id);
    const includeTrashed = d.getIncludeTrashed();
    const scopeKey = `${activeSpace.id}|${includeTrashed ? 'trash' : 'carnet'}`;
    if (scopeKey !== lastScopeKey) {
      lastScopeKey = scopeKey;
      expandedDetailIds.clear();
      preSearchExpandedWbsIds = null;
      activeDisplayRecordId = null;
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
        projectedOccurrences: liveViewCache?.projectedOccurrences,
        selectedCount: d.getActionBar()?.getState().selectedIds.size ?? 0,
        showCompleted: flt.showCompleted, showRecurrences: flt.showRecurrences,
        recurrencesEnabled: isRecurrencesModuleEnabled(extractEnabledModules(activeSpace)),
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
      const isSearchActive = d.getSearchQuery().trim().length > 0 && !includeTrashed;
      if (isSearchActive) {
        if (preSearchExpandedWbsIds === null) {
          preSearchExpandedWbsIds = new Set<string>(expandedWbsIds);
        }
        if (loaded.searchAncestorIds) {
          for (const ancId of loaded.searchAncestorIds) expandedWbsIds.add(ancId);
        }
      } else if (preSearchExpandedWbsIds !== null) {
        expandedWbsIds.clear();
        for (const id of preSearchExpandedWbsIds) expandedWbsIds.add(id);
        preSearchExpandedWbsIds = null;
      }

      d.setTotalCount(loaded.visibleCount);
      pushHdr(loaded.trashCount, loaded.headerTotalCount);

      const currentActiveId = d.getActionBar()?.getState().activeRecordId ?? null;
      const hasVisibleActive =
        currentActiveId !== null &&
        (loaded.records.some((r) => r.id === currentActiveId) ||
          (activeDisplayRecordId !== null &&
            loaded.projectedOccurrences[activeDisplayRecordId]?.seriesRecordId === currentActiveId &&
            loaded.records.some((r) => r.id === activeDisplayRecordId)));
      if (currentActiveId && !hasVisibleActive) {
        syncingLiveView = true;
        try {
          activeDisplayRecordId = null;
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
        searchDirectMatchIds: loaded.searchDirectMatchIds,
        searchAncestorIds: loaded.searchAncestorIds,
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
    const nextBodyHandle = await renderFallbackWorkspaceRecordsBody({
      doc,
      shell: activeWorkspaceShell,
      activeSpace,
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
      isRenderCancelled: () => d.isDisposed() || d.isRenderStale(seq),
      queryBus: d.queryBus,
      commandBus: d.commandBus,
      uiActionBus: d.uiActionBus,
      header: d.getHeader(),
      actionBar: d.getActionBar(),
      fieldRegistry: d.fieldRegistry,
      i18nSvc: d.i18nSvc,
      nowFn: d.nowFn,
      setTotalCount: d.setTotalCount,
      setOffset: d.setOffset,
      runInternalDispatch: d.runInternalDispatch,
      pushBlockedResult: d.pushBlockedResult,
      pushUndoToast: d.pushUndoToast,
      onSyncSnapshot: () => syncSnapshot(d.getLastActiveSpace()),
      onRequestRefresh: d.onRequestRefresh,
    });
    if (!nextBodyHandle) return;
    activeRecordsBody?.dispose();
    activeRecordsBody = nextBodyHandle;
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
      const items = (liveViewCache?.items ?? []).filter(
        (r) => !liveViewCache?.projectedOccurrences[r.id]?.isVirtualOccurrence
      );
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
