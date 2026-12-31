/**
 * @file src/renderer/carnetViewHost.ts
 * @description Hôte du cycle de vie d'un Carnet ouvert (`src/renderer/`) :
 *   registres paresseux `ViewPlugin` & `BriquePlugin`, démontage 0 ms (`AbortController`),
 *   panneau « Affichage & Filtres » (`G.4`), et délégation modale 6 gabarits / notice Template.
 *   Zéro import de `views`, `briques`, `templates`.
 */

import type { JsonObject, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { BriquePlugin, FieldRegistryContract, ViewMountContext, ViewPlugin } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace, DeviceZoomPrefs } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { parseBriqueModuleKey } from '../compute/moduleKeyUtils.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import { applyZoomPrefs } from '../theme/themeController.ts';
import { mkEl } from '../ui-kit/domUtils.ts';
import type { ElementEditorModalController } from '../ui-kit/elementEditorModal.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type {
  ViewFiltersAndZoomPanelController,
} from '../ui-kit/viewFiltersAndZoomPanel.ts';
import type {
  ViewFiltersCategoryOption,
  ViewFiltersState,
} from '../ui-kit/viewFiltersStateHelpers.ts';
import type {
  CarnetEditorOpenParams,
  EditorAndNoticeDeps,
} from './carnetEditorAndNotice.ts';
import {
  extractCarnetCatalogs,
  extractEnabledModules,
  normalizeViewId,
  validateWorkspaceSearchQuery,
} from './rendererHelpers.ts';
import {
  DEVICE_SETTINGS_KV_KEY,
  type ShellModalsBridgeController,
  type ShellModalsDataPort,
} from './shellModalsBridge.ts';

export { extractEnabledModules, normalizeViewId, validateWorkspaceSearchQuery } from './rendererHelpers.ts';
export type { CarnetEditorOpenParams } from './carnetEditorAndNotice.ts';

export type ViewPluginLoader = () => Promise<ViewPlugin<HTMLElement>>;
export type BriquePluginLoader = () => Promise<BriquePlugin<HTMLElement>>;

const globalViewLoaders = new Map<string, ViewPluginLoader>();
const globalBriqueLoaders = new Map<string, BriquePluginLoader>();
const WORKSPACE_SCOPED_BRIQUES: ReadonlySet<string> = new Set(['planification-capacite']);

export function registerViewPlugin(viewId: string, loader: ViewPluginLoader): void {
  if (viewId.trim().length > 0) globalViewLoaders.set(normalizeViewId(viewId), loader);
}

export function clearRegisteredViewPlugins(): void {
  globalViewLoaders.clear();
}

export function registerBriquePlugin(briqueId: string, loader: BriquePluginLoader): void {
  const parsed = parseBriqueModuleKey(briqueId.trim());
  if (parsed.isValid) globalBriqueLoaders.set(parsed.briqueId, loader);
}

export function clearRegisteredBriquePlugins(): void {
  globalBriqueLoaders.clear();
}

export function getRegisteredViewPluginLoader(viewId: string): ViewPluginLoader | undefined {
  return globalViewLoaders.get(normalizeViewId(viewId));
}

export function getRegisteredBriquePluginLoader(briqueId: string): BriquePluginLoader | undefined {
  const parsed = parseBriqueModuleKey(briqueId.trim());
  return parsed.isValid ? globalBriqueLoaders.get(parsed.briqueId) : undefined;
}

export interface CarnetViewHostOptions {
  readonly dataPort: ShellModalsDataPort;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly uiActionBus: UiActionBus;
  readonly progressBus: ProgressBus;
  readonly userContext: UserContext;
  readonly fieldRegistry: FieldRegistryContract<HTMLElement>;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly getBridge: () => ShellModalsBridgeController | null;
  readonly getToolsBridge?: () => {
    openShareForRecords(records: readonly CanonicalRecord[], space: CanonicalSpace | null): unknown;
    readEntityDevicePreferences(): Promise<{
      readonly mapProvider: 'openstreetmap' | 'google' | 'apple';
      readonly interactiveEntitiesHeuristicEnabled: boolean;
    }>;
  } | null;
  readonly onBlockedResult: (res: CommandExecutionResult) => void;
  readonly onSavedToast: (titleKey: string) => void;
  readonly onZoomPersisted: (prefs: DeviceZoomPrefs) => void;
  readonly onRequestRefresh: () => Promise<void>;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
}

export type CarnetViewLiveData = Omit<
  ViewMountContext<HTMLElement>,
  | 'carnetId'
  | 'space'
  | 'container'
  | 'activeTableId'
  | 'readOnly'
  | 'enabledModules'
  | 'commandBus'
  | 'progressBus'
  | 'queryBus'
  | 'uiActionBus'
  | 'signal'
>;

export interface CarnetViewMountParams {
  readonly doc: Document;
  readonly hostEl: HTMLElement;
  readonly space: CanonicalSpace;
  readonly viewId: string;
  readonly activeTableId: UUIDv7 | null;
  readonly readOnly: boolean;
  readonly viewLoader: ViewPluginLoader | undefined;
  readonly viewData?: CarnetViewLiveData;
  readonly isStale: () => boolean;
}

export interface CarnetFiltersMountParams {
  readonly doc: Document;
  readonly win?: Window;
  readonly slotEl: HTMLElement;
  readonly space: CanonicalSpace;
  readonly initialFilters: ViewFiltersState;
  readonly initialZoomPrefs: DeviceZoomPrefs;
  readonly isSmallScreen?: boolean;
  readonly hideFiltersTrigger?: boolean;
  readonly onApplyFilters: (next: ViewFiltersState) => void;
}

export interface CarnetViewHostController {
  mountView(params: CarnetViewMountParams): Promise<boolean>;
  mountFiltersPanel(params: CarnetFiltersMountParams): void;
  openFiltersPanel(): void;
  syncFiltersPanel(
    next: ViewFiltersState,
    enabledModules?: readonly string[],
    categoryOptions?: readonly ViewFiltersCategoryOption[]
  ): void;
  openEditorModal(params: CarnetEditorOpenParams): Promise<ElementEditorModalController | null>;
  maybeOpenTemplateNotice(doc: Document, space: CanonicalSpace, currentTheme: string): Promise<void>;
  teardownViewContent(): void;
  disposeFiltersPanel(): void;
  unmountAll(): void;
  getActivePluginId(): string | null;
  getMountedBriqueIds(): readonly string[];
}

function safeUnmount(plugin: { unmount(): void | Promise<void> }): void {
  try {
    void plugin.unmount();
  } catch {
    /* ignore plugin teardown errors */
  }
}

export function createCarnetViewHost(options: CarnetViewHostOptions): CarnetViewHostController {
  const { commandBus, queryBus, uiActionBus, progressBus, i18nSvc, stack } = options;
  let activeViewPlugin: ViewPlugin<HTMLElement> | null = null;
  let activeViewHostEl: HTMLElement | null = null;
  let activeViewAbort: AbortController | null = null;
  let activeBriquesAbort: AbortController | null = null;
  const activeBriques = new Map<string, BriquePlugin<HTMLElement>>();
  const activeBriqueSlots = new Map<string, { readonly slot: HTMLElement; readonly instanceId?: string }>();
  let activeFiltersPanel: ViewFiltersAndZoomPanelController | null = null;
  let pendingFiltersParams: CarnetFiltersMountParams | null = null;
  let pendingFiltersState: ViewFiltersState | null = null;
  let pendingFiltersModules: readonly string[] | null = null;
  let pendingFiltersCategories: readonly ViewFiltersCategoryOption[] | undefined = undefined;
  let filtersPlaceholderCleanup: (() => void) | null = null;
  let filtersLoadSeq = 0;
  let filtersOpenInFlight: Promise<void> | null = null;
  let activeEditorModal: ElementEditorModalController | null = null;
  let activeNoticeModal: ModalController | null = null;
  let mountedKey: string | null = null;
  let lastFiltersSig = '';
  let lastModulesSig = '';
  let lastCategoriesSig = '';
  let mountSeq = 0;
  let editorSeq = 0;
  let hostDisposed = false;
  const shownNoticeTemplates = new Set<string>();

  function teardownViewContent(): void {
    mountSeq += 1;
    mountedKey = null;
    activeViewHostEl = null;
    activeViewAbort?.abort();
    activeViewAbort = null;
    activeBriquesAbort?.abort();
    activeBriquesAbort = null;
    if (activeViewPlugin) {
      const vp = activeViewPlugin;
      activeViewPlugin = null;
      safeUnmount(vp);
    }
    const mountedList = Array.from(activeBriques.values());
    activeBriques.clear();
    activeBriqueSlots.clear();
    for (const bp of mountedList) safeUnmount(bp);
    editorSeq += 1;
    if (activeEditorModal) {
      const modal = activeEditorModal;
      activeEditorModal = null;
      void modal.close('programmatic');
    }
    if (activeNoticeModal) {
      const notice = activeNoticeModal;
      activeNoticeModal = null;
      void notice.close('programmatic');
    }
  }

  function disposeFiltersPanel(): void {
    filtersLoadSeq += 1;
    filtersOpenInFlight = null;
    pendingFiltersParams = null;
    pendingFiltersState = null;
    pendingFiltersModules = null;
    pendingFiltersCategories = undefined;
    filtersPlaceholderCleanup?.();
    filtersPlaceholderCleanup = null;
    activeFiltersPanel?.unmount();
    activeFiltersPanel = null;
    lastFiltersSig = '';
    lastModulesSig = '';
    lastCategoriesSig = '';
  }

  async function mountSingleBrique(
    loader: BriquePluginLoader,
    space: CanonicalSpace,
    slot: HTMLElement,
    instanceId: string | undefined,
    readOnly: boolean,
    enabledModules: readonly string[],
    signal: AbortSignal,
    isAborted: () => boolean,
    onMounted: (plugin: BriquePlugin<HTMLElement>) => void,
    extraCtx?: Record<string, unknown>
  ): Promise<boolean> {
    const plugin = await loader();
    if (hostDisposed || signal.aborted || isAborted()) {
      safeUnmount(plugin);
      return false;
    }
    onMounted(plugin);
    await plugin.mount({
      ...(extraCtx ?? {}),
      carnetId: space.id,
      instanceId,
      space,
      container: slot,
      readOnly,
      enabledModules,
      commandBus,
      progressBus,
      queryBus,
      uiActionBus,
      signal,
    });
    return true;
  }

  function extractLiveRecords(viewData?: CarnetViewLiveData): readonly CanonicalRecord[] {
    const raw = (viewData as { readonly records?: readonly CanonicalRecord[] } | undefined)?.records;
    return Array.isArray(raw) ? raw : [];
  }

  async function mountView(params: CarnetViewMountParams): Promise<boolean> {
    const enabledModules = extractEnabledModules(params.space);
    const normView = normalizeViewId(params.viewId);
    const roFlag = params.readOnly ? '1' : '0';
    const nextKey = `${params.space.id}|${params.activeTableId ?? ''}|${normView}|${roFlag}|${enabledModules.join(',')}`;
    if (!params.viewLoader) {
      if (mountedKey !== null) teardownViewContent();
      return false;
    }
    const liveRecords = extractLiveRecords(params.viewData);
    if (mountedKey === nextKey && activeViewPlugin && activeViewHostEl) {
      if (typeof activeViewPlugin.update === 'function') {
        await activeViewPlugin.update({
          ...(params.viewData ?? {}),
          carnetId: params.space.id,
          space: params.space,
          container: activeViewHostEl,
          activeTableId: params.activeTableId,
          readOnly: params.readOnly,
          enabledModules,
          commandBus,
          progressBus,
          queryBus,
          uiActionBus,
          signal: activeViewAbort?.signal,
        });
      }
      for (const [fullKey, bp] of activeBriques.entries()) {
        const meta = activeBriqueSlots.get(fullKey);
        if (!meta || activeBriquesAbort?.signal.aborted) continue;
        await bp.mount({
          ...({ doc: params.doc, records: liveRecords, nowMs: options.nowFn() } as Record<string, unknown>),
          carnetId: params.space.id,
          instanceId: meta.instanceId,
          space: params.space,
          container: meta.slot,
          readOnly: params.readOnly,
          enabledModules,
          commandBus,
          progressBus,
          queryBus,
          uiActionBus,
          signal: activeBriquesAbort?.signal,
        });
      }
      return true;
    }
    teardownViewContent();
    const seq = mountSeq;
    const abort = new AbortController();
    activeViewAbort = abort;
    params.hostEl.replaceChildren();
    const pluginHost = mkEl(params.doc, 'div', 'cami-workspace-plugin-host');
    pluginHost.setAttribute('data-view-plugin-id', normView);
    params.hostEl.appendChild(pluginHost);
    const plugin = await params.viewLoader();
    if (hostDisposed || seq !== mountSeq || abort.signal.aborted || params.isStale()) {
      safeUnmount(plugin);
      return false;
    }
    activeViewPlugin = plugin;
    activeViewHostEl = pluginHost;
    mountedKey = nextKey;
    await plugin.mount({
      ...(params.viewData ?? {}),
      carnetId: params.space.id,
      space: params.space,
      container: pluginHost,
      activeTableId: params.activeTableId,
      readOnly: params.readOnly,
      enabledModules,
      commandBus,
      progressBus,
      queryBus,
      uiActionBus,
      signal: abort.signal,
    });
    if (hostDisposed || seq !== mountSeq || abort.signal.aborted || params.isStale()) return false;
    const bAbort = new AbortController();
    activeBriquesAbort = bAbort;
    const seen = new Set<string>();
    const briqueHost = mkEl(params.doc, 'div', 'cami-workspace-briques-host');
    briqueHost.setAttribute('data-briques-host', 'true');
    for (const rawKey of enabledModules) {
      const parsed = parseBriqueModuleKey(rawKey);
      if (!parsed.isValid || !WORKSPACE_SCOPED_BRIQUES.has(parsed.briqueId) || seen.has(parsed.fullKey)) {
        continue;
      }
      const loader = globalBriqueLoaders.get(parsed.briqueId);
      if (!loader) continue;
      seen.add(parsed.fullKey);
      const slot = mkEl(params.doc, 'div', 'cami-workspace-brique-slot');
      slot.setAttribute('data-brique-id', parsed.briqueId);
      if (parsed.instanceId) slot.setAttribute('data-brique-instance-id', parsed.instanceId);
      const ok = await mountSingleBrique(
        loader,
        params.space,
        slot,
        parsed.instanceId ?? undefined,
        params.readOnly,
        enabledModules,
        bAbort.signal,
        () => seq !== mountSeq || params.isStale(),
        (bp) => {
          activeBriques.set(parsed.fullKey, bp);
          activeBriqueSlots.set(parsed.fullKey, { slot, instanceId: parsed.instanceId ?? undefined });
        },
        { doc: params.doc, records: liveRecords, nowMs: options.nowFn() }
      );
      if (!ok) return false;
      briqueHost.appendChild(slot);
    }
    if (briqueHost.childNodes.length > 0 && !bAbort.signal.aborted && seq === mountSeq) {
      params.hostEl.appendChild(briqueHost);
    }
    return true;
  }

  async function persistZoomPrefs(nextPrefs: DeviceZoomPrefs): Promise<void> {
    const br = options.getBridge();
    if (!br || hostDisposed) return;
    try {
      const cur = await br.readDeviceSettings();
      if (hostDisposed) return;
      const payload = { ...cur, zoomPrefs: { ...nextPrefs } } as unknown as JsonObject;
      await options.dataPort.setDeviceKv(DEVICE_SETTINGS_KV_KEY, payload);
    } catch {
      /* ignore unmount race */
    }
  }

  function mountFiltersPanel(params: CarnetFiltersMountParams): void {
    disposeFiltersPanel();
    params.slotEl.replaceChildren();
    pendingFiltersParams = params;
    pendingFiltersState = params.initialFilters;
    const initialModules = extractEnabledModules(params.space);
    const initialCategories = extractCarnetCatalogs(params.space, i18nSvc).categoryOptions;
    pendingFiltersModules = initialModules;
    pendingFiltersCategories = initialCategories;
    lastFiltersSig = JSON.stringify(params.initialFilters);
    lastModulesSig = JSON.stringify(initialModules);
    lastCategoriesSig = JSON.stringify(initialCategories);
    const wrapEl = mkEl(params.doc, 'div', 'cami-filters-trigger-wrap') as HTMLDivElement;
    if (params.hideFiltersTrigger) {
      wrapEl.hidden = true;
    }
    const triggerBtn = mkEl(params.doc, 'button', 'cami-btn cami-filters-trigger') as HTMLButtonElement;
    triggerBtn.type = 'button';
    triggerBtn.setAttribute('aria-haspopup', 'dialog');
    triggerBtn.setAttribute('aria-expanded', 'false');
    triggerBtn.setAttribute('aria-label', i18nSvc.t('nav.display_filters'));
    const onTriggerClick = (): void => {
      void ensureAndOpenFiltersPanel();
    };
    triggerBtn.addEventListener('click', onTriggerClick);
    wrapEl.appendChild(triggerBtn);
    params.slotEl.appendChild(wrapEl);
    filtersPlaceholderCleanup = () => {
      triggerBtn.removeEventListener('click', onTriggerClick);
      wrapEl.remove();
    };
  }

  async function ensureAndOpenFiltersPanel(): Promise<void> {
    if (hostDisposed) return;
    if (activeFiltersPanel) {
      activeFiltersPanel.open();
      return;
    }
    const params = pendingFiltersParams;
    if (!params) return;
    const mySeq = filtersLoadSeq;
    if (filtersOpenInFlight) {
      await filtersOpenInFlight;
      return;
    }
    const task = (async () => {
      const { createViewFiltersAndZoomPanel } = await import('../ui-kit/viewFiltersAndZoomPanel.ts');
      if (hostDisposed || mySeq !== filtersLoadSeq || !pendingFiltersParams) return;
      const latestParams = pendingFiltersParams;
      filtersPlaceholderCleanup?.();
      filtersPlaceholderCleanup = null;
      latestParams.slotEl.replaceChildren();
      const panel = createViewFiltersAndZoomPanel({
        initialFilters: pendingFiltersState ?? latestParams.initialFilters,
        initialZoomPrefs: latestParams.initialZoomPrefs,
        enabledModules: pendingFiltersModules ?? extractEnabledModules(latestParams.space),
        categoryOptions: pendingFiltersCategories ?? extractCarnetCatalogs(latestParams.space, i18nSvc).categoryOptions,
        isSmallScreen: latestParams.isSmallScreen,
        hideTrigger: latestParams.hideFiltersTrigger,
        doc: latestParams.doc,
        win: latestParams.win,
        stack,
        i18n: i18nSvc,
        validateSearchQuery: (q, mode) => validateWorkspaceSearchQuery(q, mode, i18nSvc),
        onChange: (next) => {
          if (!validateWorkspaceSearchQuery(next.searchQuery, next.searchMode, i18nSvc).ok) return;
          pendingFiltersState = next;
          lastFiltersSig = JSON.stringify(next);
          latestParams.onApplyFilters(next);
        },
        onZoomChange: (nextPrefs) => {
          applyZoomPrefs(nextPrefs, latestParams.doc);
          options.onZoomPersisted(nextPrefs);
          void persistZoomPrefs(nextPrefs);
        },
      });
      activeFiltersPanel = panel;
      panel.mount(latestParams.slotEl);
      panel.open();
    })();
    filtersOpenInFlight = task;
    try {
      await task;
    } finally {
      if (filtersOpenInFlight === task) {
        filtersOpenInFlight = null;
      }
    }
  }

  const editorDeps: EditorAndNoticeDeps = {
    commandBus,
    queryBus,
    uiActionBus,
    progressBus,
    userContext: options.userContext,
    fieldRegistry: options.fieldRegistry,
    stack,
    i18nSvc,
    nowFn: options.nowFn,
    isDisposed: () => hostDisposed,
    getBriqueLoader: (id) => globalBriqueLoaders.get(id),
    mountSingleBrique,
    safeUnmount,
    onBlockedResult: options.onBlockedResult,
    onSavedToast: options.onSavedToast,
    onRequestRefresh: options.onRequestRefresh,
    runInternalDispatch: options.runInternalDispatch,
    onShareRecords: (records, space) => {
      void options.getToolsBridge?.()?.openShareForRecords(records, space);
    },
    readEntityPreferences: async () => {
      const tb = options.getToolsBridge?.();
      if (!tb) {
        return { mapProvider: 'openstreetmap', interactiveEntitiesHeuristicEnabled: true };
      }
      return tb.readEntityDevicePreferences();
    },
    dataPort: options.dataPort,
  };

  return {
    mountView,
    mountFiltersPanel,
    openFiltersPanel: () => {
      void ensureAndOpenFiltersPanel();
    },
    syncFiltersPanel(next, enabledModules, categoryOptions): void {
      const nextFiltersSig = JSON.stringify(next);
      if (nextFiltersSig !== lastFiltersSig) {
        lastFiltersSig = nextFiltersSig;
        pendingFiltersState = next;
        activeFiltersPanel?.setFilters(next);
      }
      if (enabledModules) {
        const nextModulesSig = JSON.stringify(enabledModules);
        const nextCategoriesSig = categoryOptions ? JSON.stringify(categoryOptions) : lastCategoriesSig;
        if (nextModulesSig !== lastModulesSig || nextCategoriesSig !== lastCategoriesSig) {
          lastModulesSig = nextModulesSig;
          lastCategoriesSig = nextCategoriesSig;
          pendingFiltersModules = enabledModules;
          pendingFiltersCategories = categoryOptions;
          activeFiltersPanel?.setEnabledModules(enabledModules, categoryOptions);
        }
      }
    },
    async openEditorModal(params): Promise<ElementEditorModalController | null> {
      const mySeq = ++editorSeq;
      if (activeEditorModal) {
        void activeEditorModal.close('programmatic');
        activeEditorModal = null;
      }
      const { openCarnetEditorModal } = await import('./carnetEditorAndNotice.ts');
      const { isEditorDraftVaultScoped, loadElementEditorDraft } = await import('./carnetEditorDraftHelpers.ts');
      if (hostDisposed || mySeq !== editorSeq) return null;
      let restorableDraft = params.restorableDraft ?? null;
      if (!params.readOnly && restorableDraft === null) {
        restorableDraft = await loadElementEditorDraft(
          options.dataPort,
          {
            carnetId: params.space.id,
            recordId: params.mode === 'edit' ? (params.record?.id ?? null) : null,
            isVaultScoped: isEditorDraftVaultScoped(params.space, params.record),
          },
          options.nowFn()
        );
        if (hostDisposed || mySeq !== editorSeq) return null;
      }
      const ctrl = openCarnetEditorModal(editorDeps, { ...params, restorableDraft }, (closed) => {
        if (activeEditorModal === closed) activeEditorModal = null;
      });
      activeEditorModal = ctrl;
      return ctrl;
    },
    async maybeOpenTemplateNotice(doc, space, currentTheme): Promise<void> {
      const hasNotice = typeof space.payload?.templateNoticeKey === 'string'
        || typeof space.payload?.templateNoticeBody === 'string'
        || Boolean(space.templateId);
      if (!hasNotice || hostDisposed) return;
      const { openTemplateNoticeIfNeeded } = await import('./carnetEditorAndNotice.ts');
      if (hostDisposed) return;
      const modal = await openTemplateNoticeIfNeeded(editorDeps, shownNoticeTemplates, doc, space, currentTheme);
      if (modal && !hostDisposed) activeNoticeModal = modal;
    },
    teardownViewContent,
    disposeFiltersPanel,
    unmountAll(): void {
      hostDisposed = true;
      teardownViewContent();
      disposeFiltersPanel();
    },
    getActivePluginId: () => activeViewPlugin?.id ?? null,
    getMountedBriqueIds: () => Array.from(activeBriques.keys()),
  };
}
