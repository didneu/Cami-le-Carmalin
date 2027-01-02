/**
 * @file src/renderer/universalRenderer.ts
 * @description Orchestrateur déclaratif `UniversalRenderer` (`src/renderer/`) :
 *   coordonne le cycle de vie (`mount`/`unmount`/`refresh`), l'Undo/Redo, les bus et les
 *   sous-modules frères (`carnetViewHost`, `rendererChromeMount`, `rendererWorkspaceCycle`,
 *   `rendererPreferences`, `rendererShellActions`). Zéro import de `views`, `briques`, `templates`.
 */

import type { SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { CanonicalSpace, DeviceZoomPrefs } from '../contracts/store.ts';
import { resolveHideRecurrencesByDefault } from '../compute/moduleKeyUtils.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { DEFAULT_ZOOM_PREFS, getActiveTheme } from '../theme/themeController.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import type { PermanentBannerStackController } from '../ui-kit/bannersAndOpfsScreens.ts';
import { resolveDoc } from '../ui-kit/domUtils.ts';
import { createDefaultFieldRegistry } from '../ui-kit/fieldRegistry.ts';
import type { FirstRunProfileDraft } from '../ui-kit/firstRunScreen.ts';
import type { HeaderOptionM1Controller } from '../ui-kit/headerOptionM1.ts';
import type { MainMenuDrawerController } from '../ui-kit/mainMenuDrawer.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import type { ProgressFeedbackController } from '../ui-kit/progressFeedback.ts';
import {
  createDefaultViewFiltersState,
  type ViewFiltersState,
} from '../ui-kit/viewFiltersStateHelpers.ts';
import {
  clearRegisteredBriquePlugins,
  clearRegisteredViewPlugins,
  normalizeViewId,
  registerBriquePlugin,
  registerViewPlugin,
  type BriquePluginLoader,
  type CarnetViewHostController,
  type ViewPluginLoader,
} from './carnetViewHost.ts';
import { buildShellChrome, disposeShellChrome } from './rendererChromeMount.ts';
import { isTypingTarget } from './rendererHelpers.ts';
import {
  hydrateShellPreferences,
  notifyBlockedResult,
  notifyUndoToast,
  performUndoRedo,
  saveFirstRunProfile,
  toHeaderSummary,
  type AiPilotLoader,
  type UniversalRendererController,
  type UniversalRendererOptions,
  type UniversalRendererState,
} from './rendererPreferences.ts';
import {
  attachShellGlobalListeners,
  registerRendererUiHandlers,
} from './rendererShellActions.ts';
import { createWorkspaceCycleController } from './rendererWorkspaceCycle.ts';
import type { CarnetToolsAndShareBridgeController } from './carnetToolsAndShareBridge.ts';
import type { ShellModalsBridgeController } from './shellModalsBridge.ts';
import type { ShellSyncAndProfileBridgeController } from './shellSyncAndProfileBridge.ts';

export {
  clearRegisteredBriquePlugins,
  clearRegisteredViewPlugins,
  normalizeViewId,
  registerBriquePlugin,
  registerViewPlugin,
  type AiPilotLoader,
  type BriquePluginLoader,
  type UniversalRendererController,
  type UniversalRendererOptions,
  type UniversalRendererState,
  type ViewPluginLoader,
};

const DEFAULT_PAGE_LIMIT = 50;

export function createUniversalRenderer(
  options: UniversalRendererOptions
): UniversalRendererController {
  const { commandBus, queryBus, uiActionBus, progressBus, userContext, entitlementGate } = options;
  const i18nSvc = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const nowFn = options.now ?? Date.now;
  const appVersion = options.appVersion ?? '2.0.0.0';
  const fieldRegistry = options.fieldRegistry ?? createDefaultFieldRegistry(i18nSvc);
  const instancePluginLoaders = new Map<string, ViewPluginLoader>();

  let doc: Document | null = null;
  let shellEl: HTMLElement | null = null;
  let mainViewportEl: HTMLElement | null = null;
  let mounted = false;
  let disposed = false;
  let renderInFlight = false;
  let pendingRefresh = false;
  let userToggledToolbar = false;
  let latestQuerySeq = 0;
  let renderSeq = 0;
  let offset = 0;
  let totalCount = 0;
  let internalDispatchDepth = 0;
  let homeMode = false;
  let currentReadOnly = false;
  let includeArchived = false;
  let includeTrashed = false;
  let devMode = false;
  let currentTheme = 'dark';
  let currentZoomPrefs: DeviceZoomPrefs = { ...DEFAULT_ZOOM_PREFS };
  let activeCarnetId: UUIDv7 | null = null;
  let activeTableId: UUIDv7 | null = null;
  let activeViewId = 'list';
  let searchQuery = '';
  let statusFilter: SystemStatusCode[] = [];
  let filtersState: ViewFiltersState = createDefaultViewFiltersState();
  let lastHideRecSig: string | null = null;
  let lastActiveSpace: CanonicalSpace | null = null;
  let banners: PermanentBannerStackController | null = null;
  let ownsBanners = false;
  let header: HeaderOptionM1Controller | null = null;
  let progressUi: ProgressFeedbackController | null = null;
  let actionBar: FixedContextActionBarController | null = null;
  let notifications: NotificationStackController | null = null;
  let menuDrawer: MainMenuDrawerController | null = null;
  let syncBridge: ShellSyncAndProfileBridgeController | null = null;
  let bridge: ShellModalsBridgeController | null = null;
  let toolsBridge: CarnetToolsAndShareBridgeController | null = null;
  let viewHost: CarnetViewHostController | null = null;
  const cleanups: Array<() => void> = [];

  const runInternalDispatch = async <T>(fn: () => Promise<T>): Promise<T> => {
    internalDispatchDepth += 1;
    try {
      return await fn();
    } finally {
      internalDispatchDepth -= 1;
    }
  };

  const pushBlockedResult = (res: CommandExecutionResult): void => {
    notifyBlockedResult(notifications, res, nowFn);
  };

  const pushUndoToast = (titleKey: string): void => {
    notifyUndoToast(notifications, titleKey, nowFn);
  };

  async function hydrateInitialPreferences(notifyOnReconcile = false): Promise<void> {
    if (!doc || !bridge) return;
    const syncSnap = syncBridge?.getHeaderSnapshot();
    const res = await hydrateShellPreferences({
      doc,
      bridge,
      dataPort: options.dataPort,
      queryBus,
      userContext,
      entitlementGate,
      menuDrawer,
      googleAccountEmail: syncSnap?.accountLabel ?? null,
      googleAccountDisplayName: syncSnap?.accountDisplayName ?? null,
      isDisposed: () => disposed,
    });
    if (!res) return;
    if (res.theme) currentTheme = res.theme;
    currentZoomPrefs = { ...res.zoomPrefs };
    devMode = res.devMode;
    if (res.reconciled && notifyOnReconcile) {
      notifications?.push({
        id: `reconcile-${nowFn()}`,
        level: 'info',
        titleKey: 'nav.sync_profile_reconciled',
        persistent: false,
      });
    }
  }

  async function handleFirstRunCreate(draft?: FirstRunProfileDraft): Promise<void> {
    if (disposed || !bridge) return;
    await runInternalDispatch(async () => {
      const ok = await saveFirstRunProfile({
        draft,
        userContext,
        commandBus,
        nowFn,
        pushBlockedResult,
      });
      if (!ok) return;
      homeMode = false;
      await bridge!.createQuickCarnet({ direct: true });
    });
  }

  const handleUndoRedo = (dir: 'undo' | 'redo'): Promise<void> => performUndoRedo({
    dir,
    activeCarnetId,
    homeMode,
    commandBus,
    notifications,
    nowFn,
    runInternalDispatch,
    pushBlockedResult,
    requestRefresh,
  });

  const cycle = createWorkspaceCycleController({
    appVersion,
    pageLimit: DEFAULT_PAGE_LIMIT,
    hasAiPilotLoader: Boolean(options.aiPilotLoader),
    isSmallScreen: options.isSmallScreen,
    win: options.win,
    commandBus,
    queryBus,
    uiActionBus,
    userContext,
    entitlementGate,
    fieldRegistry,
    stack,
    i18nSvc,
    nowFn,
    instancePluginLoaders,
    getDoc: () => doc,
    getMainViewport: () => mainViewportEl,
    getHeader: () => header,
    getActionBar: () => actionBar,
    getBanners: () => banners,
    getViewHost: () => viewHost,
    isDisposed: () => disposed,
    isRenderStale: (seq) => seq !== renderSeq,
    getHomeMode: () => homeMode,
    getActiveTableId: () => activeTableId,
    getActiveViewId: () => activeViewId,
    getSearchQuery: () => searchQuery,
    getStatusFilter: () => statusFilter,
    getFiltersState: () => filtersState,
    getZoomPrefs: () => currentZoomPrefs,
    getIncludeArchived: () => includeArchived,
    getIncludeTrashed: () => includeTrashed,
    getOffset: () => offset,
    getReadOnly: () => currentReadOnly,
    getCurrentTheme: () => (doc ? getActiveTheme(doc) : currentTheme),
    getLastActiveSpace: () => lastActiveSpace,
    setLastActiveSpace: (sp) => { lastActiveSpace = sp; },
    setCurrentReadOnly: (ro) => { currentReadOnly = ro; },
    setActiveCarnetId: (id) => { activeCarnetId = id; },
    setTotalCount: (n) => { totalCount = n; },
    setOffset: (n) => { offset = n; },
    setLatestQuerySeq: (seq) => { latestQuerySeq = seq; },
    isQuerySeqCurrent: (seq) => seq === latestQuerySeq,
    applySearchFromInput: (q) => {
      searchQuery = q;
      filtersState = { ...filtersState, searchQuery: q };
      offset = 0;
    },
    applyFiltersFromPanel: (next) => {
      filtersState = next;
      searchQuery = next.searchQuery;
      statusFilter = [...next.statusFilter];
      offset = 0;
    },
    runInternalDispatch,
    pushBlockedResult,
    pushUndoToast,
    pushInfo: (titleKey: string) => {
      notifications?.push({
        id: `info-${nowFn()}`,
        level: 'info',
        titleKey,
        persistent: false,
      });
    },
    onFirstRunCreate: handleFirstRunCreate,
    onCreateCarnet: () => { void bridge?.createQuickCarnet(); },
    onOpenCarnetSettings: (carnetId) => { void bridge?.openCarnetModal(carnetId); },
    onRestoreOrSync: () => { syncBridge?.openFirstRunRestoreOrSyncModal(); },
    onOpenBackupModal: () => { bridge?.openBackupModal(); },
    pwaInstall: options.pwaInstall,
    onRequestRefresh: requestRefresh,
  });

  async function runRender(): Promise<void> {
    if (!mounted || disposed) return;
    const seq = ++renderSeq;
    const carnets = await queryBus.listSpaces('carnet');
    if (disposed || seq !== renderSeq) return;
    if (carnets.length === 0) {
      activeCarnetId = null;
      header?.update({ carnets: [] });
      await cycle.mountFirstRun();
      return;
    }
    if (homeMode) {
      await cycle.mountCarnetsHub(carnets, activeCarnetId);
      return;
    }
    const found = activeCarnetId ? carnets.find((c) => c.id === activeCarnetId) : undefined;
    const active = found ?? carnets[0];
    if (active.id !== activeCarnetId) {
      activeCarnetId = active.id;
      activeViewId = normalizeViewId(active.payload?.defaultViewId);
      offset = 0;
    }
    const hideRec = resolveHideRecurrencesByDefault(active.payload?.hideRecurrencesByDefault);
    const nextHideRecSig = `${active.id}|${hideRec ? '1' : '0'}`;
    if (nextHideRecSig !== lastHideRecSig) {
      lastHideRecSig = nextHideRecSig;
      filtersState = { ...filtersState, showRecurrences: !hideRec };
    }
    await cycle.renderWorkspace(carnets, active, seq);
  }

  async function requestRefresh(): Promise<void> {
    if (!mounted || disposed) return;
    if (renderInFlight) {
      pendingRefresh = true;
      return;
    }
    renderInFlight = true;
    let passes = 0;
    try {
      do {
        pendingRefresh = false;
        passes += 1;
        await runRender();
      } while (pendingRefresh && passes < 10 && mounted && !disposed);
    } catch (err) {
      if (!disposed) throw err;
    } finally {
      renderInFlight = false;
      pendingRefresh = false;
    }
  }

  async function mount(container: HTMLElement): Promise<void> {
    if (mounted) unmount();
    disposed = false;
    mounted = true;
    userToggledToolbar = false;
    doc = resolveDoc(options.doc ?? container.ownerDocument, 'UniversalRenderer.mount');
    const chrome = buildShellChrome({
      doc, container, win: options.win, appVersion, schemaVersion: options.schemaVersion,
      isSmallScreen: options.isSmallScreen, bannersOverride: options.banners,
      urlApi: options.urlApi, dataPort: options.dataPort, commandBus, queryBus, uiActionBus,
      progressBus, userContext, entitlementGate, crashGuard: options.crashGuard,
      computeWorkerClient: options.computeWorkerClient,
      syncOptions: options.syncOptions,
      fieldRegistry, stack, i18nSvc, nowFn, isDisposed: () => disposed,
      getDevMode: () => devMode,
      setDevMode: (v) => { devMode = v; },
      setZoomPrefs: (prefs) => { currentZoomPrefs = { ...prefs }; },
      setCurrentTheme: (theme) => {
        currentTheme = theme;
        menuDrawer?.setTheme(theme);
      },
      getReadOnly: () => currentReadOnly,
      getIncludeTrashed: () => includeTrashed,
      getActiveCarnetId: () => activeCarnetId,
      clearActiveCarnetId: () => { activeCarnetId = null; },
      getActiveTableId: () => activeTableId,
      getLastActiveSpace: () => lastActiveSpace,
      getFiltersState: () => filtersState,
      getProjectedOccurrences: () => cycle.getProjectedOccurrences(),
      onUserToggledToolbar: () => { userToggledToolbar = true; },
      onSyncSnapshot: () => cycle.syncSnapshot(lastActiveSpace),
      onActionBarStateChange: () => cycle.syncLiveViewState(),
      onUndo: () => { void handleUndoRedo('undo'); },
      onBeforeExportBackup: options.onBeforeExportBackup,
      onAfterRestore: async () => {
        commandBus.invalidateAllUndo();
        homeMode = false;
        await syncBridge?.hydrate();
        await hydrateInitialPreferences(true);
        await requestRefresh();
      },
      onAfterSyncReload: async () => {
        await hydrateInitialPreferences(true);
        await requestRefresh();
      },
      onHeaderToolbarAction: (actionId) => {
        if (actionId === 'show_completed') {
          filtersState = { ...filtersState, showCompleted: !filtersState.showCompleted };
          offset = 0;
          void requestRefresh();
        } else if (actionId === 'show_recurrences') {
          filtersState = { ...filtersState, showRecurrences: !filtersState.showRecurrences };
          offset = 0;
          void requestRefresh();
        } else if (actionId === 'select_all') {
          cycle.selectAllVisible();
        } else if (actionId === 'dnd_nesting') {
          const on = cycle.toggleDndNesting();
          notifications?.push({
            id: `dnd-${nowFn()}`,
            level: 'info',
            titleKey: on ? 'nav.dnd_nesting_on' : 'nav.dnd_nesting_off',
            persistent: false,
          });
          void requestRefresh();
        } else if (actionId === 'toggle_expand_all') {
          cycle.toggleExpandAll();
          void requestRefresh();
        }
      },
      onRequestRefresh: requestRefresh,
      runInternalDispatch,
      pushBlockedResult,
      pushUndoToast,
    });
    shellEl = chrome.shellEl;
    mainViewportEl = chrome.mainViewportEl;
    banners = chrome.banners;
    ownsBanners = chrome.ownsBanners;
    notifications = chrome.notifications;
    syncBridge = chrome.syncBridge;
    bridge = chrome.bridge;
    toolsBridge = chrome.toolsBridge;
    viewHost = chrome.viewHost;
    menuDrawer = chrome.menuDrawer;
    header = chrome.header;
    progressUi = chrome.progressUi;
    actionBar = chrome.actionBar;
    cleanups.push(...chrome.cleanups);
    cleanups.push(...attachShellGlobalListeners({
      doc, win: options.win, isSmallScreenOverride: options.isSmallScreen, stack,
      isDisposed: () => disposed, isMounted: () => mounted,
      hasUserToggledToolbar: () => userToggledToolbar,
      setToolbarCollapsed: (c) => header?.setToolbarCollapsed(c),
      isTypingTarget, onUndoRedo: handleUndoRedo,
    }));
    cleanups.push(...registerRendererUiHandlers({
      uiActionBus, queryBus, stack, getBridge: () => bridge,
      getNotifications: () => notifications, getActionBar: () => actionBar,
      getActiveCarnetId: () => activeCarnetId,
      setHomeMode: (v) => { homeMode = v; },
      setActiveCarnet: (cid, tid) => {
        if (activeCarnetId && activeCarnetId !== cid) {
          const prevCarnetId = activeCarnetId;
          void import('./carnetEditorDraftHelpers.ts')
            .then(({ purgeVaultEditorDrafts }) => purgeVaultEditorDrafts(options.dataPort, prevCarnetId))
            .catch(() => {});
        }
        activeCarnetId = cid;
        activeTableId = tid;
      },
      setActiveViewId: (vid) => { activeViewId = vid; },
      setOffset: (v) => { offset = v; },
      applyFilterPatch: (a) => {
        if (a.searchQuery !== undefined) {
          searchQuery = a.searchQuery;
          filtersState = { ...filtersState, searchQuery: a.searchQuery };
        }
        if (a.statusFilter !== undefined) {
          statusFilter = [...a.statusFilter];
          filtersState = { ...filtersState, statusFilter: [...a.statusFilter] };
        }
        if (a.includeArchived !== undefined) includeArchived = a.includeArchived;
        if (a.includeTrashed !== undefined) includeTrashed = a.includeTrashed;
      },
      resetAllFilters: () => {
        searchQuery = '';
        statusFilter = [];
        const hideRec = resolveHideRecurrencesByDefault(lastActiveSpace?.payload?.hideRecurrencesByDefault);
        filtersState = createDefaultViewFiltersState({ showRecurrences: !hideRec });
        includeArchived = false;
        includeTrashed = false;
      },
      requestRefresh,
    }));
    cleanups.push(commandBus.subscribe(() => {
      if (internalDispatchDepth === 0 && !renderInFlight && mounted && !disposed) {
        void requestRefresh();
      }
    }));
    cleanups.push(userContext.subscribe(() => {
      void import('./carnetEditorDraftHelpers.ts')
        .then(({ purgeVaultEditorDrafts }) => purgeVaultEditorDrafts(options.dataPort))
        .catch(() => {});
    }));
    await hydrateInitialPreferences();
    await syncBridge?.hydrate();
    if (syncBridge?.getHeaderSnapshot().accountLabel) {
      await hydrateInitialPreferences(false);
    }
    await requestRefresh();
  }

  function unmount(): void {
    void import('./carnetEditorDraftHelpers.ts')
      .then(({ purgeVaultEditorDrafts }) => purgeVaultEditorDrafts(options.dataPort))
      .catch(() => {});
    disposed = true;
    mounted = false;
    activeCarnetId = null;
    activeTableId = null;
    renderSeq += 1;
    latestQuerySeq += 1;
    lastActiveSpace = null;
    lastHideRecSig = null;
    for (const fn of cleanups.splice(0)) fn();
    cycle.teardownContent();
    viewHost?.unmountAll();
    viewHost = null;
    disposeShellChrome({
      actionBar,
      notifications,
      progressUi,
      header,
      banners,
      ownsBanners,
      menuDrawer,
      syncBridge,
      bridge,
      toolsBridge,
      shellEl,
    });
    actionBar = null;
    notifications = null;
    progressUi = null;
    header = null;
    banners = null;
    ownsBanners = false;
    menuDrawer = null;
    syncBridge = null;
    bridge = null;
    toolsBridge = null;
    shellEl = null;
    mainViewportEl = null;
    doc = null;
  }

  return {
    mount, unmount, refresh: requestRefresh,
    registerViewPlugin(viewId, loader): void {
      if (viewId.trim().length > 0) instancePluginLoaders.set(normalizeViewId(viewId), loader);
    },
    getState: (): UniversalRendererState => ({
      mounted, homeMode, activeCarnetId, activeTableId, activeViewId,
      readOnly: currentReadOnly, searchQuery, statusFilter: [...statusFilter],
      includeTrashed, offset, totalCount,
      activePluginId: viewHost?.getActivePluginId() ?? null,
    }),
    getBridge: () => bridge,
    getSyncBridge: () => syncBridge,
    getNotifications: () => notifications,
  };
}
