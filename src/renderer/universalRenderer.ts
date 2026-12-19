/**
 * @file src/renderer/universalRenderer.ts
 * @description Moteur de rendu déclaratif `UniversalRenderer` (<= 600 l.) piloté par
 *   `spaces` + `FieldRegistry` + `DataDictionary` + Micro-Noyau (`CommandBus`, `QueryBus`,
 *   `UiActionBus`, `ProgressBus`, `UserContext`, `EntitlementGate`). Zéro import de `views`, `briques`, `templates`.
 */

import type { CarnetToneId, JsonObject, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { UserProfile } from '../contracts/extensibility.ts';
import type { AiPilotContract, AppContextSnapshot } from '../contracts/aiPilot.ts';
import type { FieldRegistryContract, ViewPlugin } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { CrashGuardController } from '../kernel/crashGuard.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import { bridgeWorkerProgress, type ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import { normalizeUserProfile, type UserContext } from '../kernel/userContext.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { applyDensity, applyTheme, applyZoomPrefs } from '../theme/themeController.ts';
import { writeVisualBootCache } from '../theme/visualBootCache.ts';
import { createFixedContextActionBar, type FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import { createPermanentBannerStack, type PermanentBannerStackController } from '../ui-kit/bannersAndOpfsScreens.ts';
import { mkEl, resolveDoc } from '../ui-kit/domUtils.ts';
import { createDefaultFieldRegistry } from '../ui-kit/fieldRegistry.ts';
import { createFirstRunScreen, type FirstRunProfileDraft, type FirstRunScreenController } from '../ui-kit/firstRunScreen.ts';
import { createHeaderOptionM1, type HeaderCarnetSummary, type HeaderOptionM1Controller } from '../ui-kit/headerOptionM1.ts';
import { createMainMenuDrawer, type MainMenuDrawerController } from '../ui-kit/mainMenuDrawer.ts';
import { navigationOverlayStack, type NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { createNotificationStack, type NotificationStackController } from '../ui-kit/notifications.ts';
import { createProgressFeedback, type ProgressFeedbackController } from '../ui-kit/progressFeedback.ts';
import {
  createShellModalsBridge, DEVICE_SETTINGS_KV_KEY, isCarnetSpaceReadOnly,
  type ShellModalsBridgeController, type ShellModalsDataPort, type UrlObjectApiLike,
} from './shellModalsBridge.ts';
import {
  createOperationalBarActions, createPersistentWorkspaceShell, openQuickEditTitleModal,
  renderRecordsBody, type PersistentWorkspaceShellHandle, type RenderedRecordsBodyHandle,
} from './workspaceViewBuilder.ts';

export type ViewPluginLoader = () => Promise<ViewPlugin<HTMLElement>>;
export type AiPilotLoader = () => Promise<AiPilotContract<HTMLElement>>;

const globalViewPluginLoaders = new Map<string, ViewPluginLoader>();
export function registerViewPlugin(viewId: string, loader: ViewPluginLoader): void {
  if (viewId.trim().length > 0) globalViewPluginLoaders.set(viewId.trim(), loader);
}
export function clearRegisteredViewPlugins(): void { globalViewPluginLoaders.clear(); }

export interface UniversalRendererOptions {
  readonly dataPort: ShellModalsDataPort; readonly commandBus: CommandBus; readonly queryBus: QueryBus;
  readonly uiActionBus: UiActionBus; readonly progressBus: ProgressBus; readonly userContext: UserContext;
  readonly entitlementGate: EntitlementGate; readonly crashGuard: Pick<CrashGuardController, 'getRecentErrors'>;
  readonly fieldRegistry?: FieldRegistryContract<HTMLElement>; readonly aiPilotLoader?: AiPilotLoader;
  readonly appVersion?: string; readonly schemaVersion?: number; readonly isSmallScreen?: boolean;
  readonly doc?: Document; readonly win?: Window; readonly stack?: NavigationOverlayStack;
  readonly banners?: PermanentBannerStackController;
  readonly urlApi?: UrlObjectApiLike; readonly i18n?: I18nContract; readonly now?: () => number;
}
export interface UniversalRendererState {
  readonly mounted: boolean; readonly homeMode: boolean; readonly activeCarnetId: UUIDv7 | null;
  readonly activeTableId: UUIDv7 | null; readonly activeViewId: string; readonly readOnly: boolean;
  readonly searchQuery: string; readonly statusFilter: readonly SystemStatusCode[];
  readonly includeTrashed: boolean; readonly offset: number; readonly totalCount: number; readonly activePluginId: string | null;
}
export interface UniversalRendererController {
  mount(container: HTMLElement): Promise<void>; unmount(): void; refresh(): Promise<void>;
  registerViewPlugin(viewId: string, loader: ViewPluginLoader): void;
  getState(): UniversalRendererState; getBridge(): ShellModalsBridgeController | null; getNotifications(): NotificationStackController | null;
}

const DEFAULT_PAGE_LIMIT = 50;
const ALL_NON_TRASHED_STATUSES: readonly SystemStatusCode[] = ['active', 'nouveau', 'en_attente', 'bloque', 'reporte', 'termine', 'archivable'];
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const readStr = (v: unknown, fb: string): string => (typeof v === 'string' && v.trim().length > 0 ? v : fb);

function detectIsSmallViewport(override?: boolean, win?: Window): boolean {
  if (typeof override === 'boolean') return override;
  const w = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (w && typeof w.matchMedia === 'function') { try { return w.matchMedia('(max-width: 640px)').matches; } catch { return false; } }
  return false;
}
function toHeaderSummary(space: CanonicalSpace, userCtx: UserContext, gate: EntitlementGate): HeaderCarnetSummary {
  const p = isObj(space.payload) ? space.payload : {};
  const vis = isObj(p.access) && (p.access.visibility === 'private' || p.access.visibility === 'shared' || p.access.visibility === 'public') ? p.access.visibility : 'private';
  return { id: space.id, name: space.name, iconId: readStr(p.iconId, '1B'), toneId: readStr(p.toneId, '1') as CarnetToneId, categoryId: typeof p.categoryId === 'string' ? p.categoryId : null, readOnly: isCarnetSpaceReadOnly(space, userCtx, gate), visibility: vis };
}
function resolveEffectiveStatusFilter(space: CanonicalSpace, explicitFilter: readonly SystemStatusCode[], includeTrashed: boolean): SystemStatusCode[] | undefined {
  if (explicitFilter.length > 0) return [...explicitFilter];
  if (includeTrashed) return undefined;
  const hideCompleted = space.payload?.hideCompletedByDefault === true, hideArchivable = space.payload?.hideArchivableByDefault === true;
  if (!hideCompleted && !hideArchivable) return undefined;
  return ALL_NON_TRASHED_STATUSES.filter((s) => !(hideCompleted && s === 'termine') && !(hideArchivable && s === 'archivable'));
}

export function createUniversalRenderer(options: UniversalRendererOptions): UniversalRendererController {
  const { commandBus, queryBus, uiActionBus, progressBus, userContext, entitlementGate, crashGuard } = options;
  const i18nSvc = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const nowFn = options.now ?? Date.now;
  const appVersion = options.appVersion ?? '2.0.0.0';
  const fieldRegistry = options.fieldRegistry ?? createDefaultFieldRegistry(i18nSvc);
  const instancePluginLoaders = new Map<string, ViewPluginLoader>();

  let doc: Document | null = null, shellEl: HTMLElement | null = null, mainViewportEl: HTMLElement | null = null;
  let mounted = false, disposed = false, renderInFlight = false, pendingRefresh = false, userToggledToolbar = false;
  let latestQuerySeq = 0, renderSeq = 0, offset = 0, totalCount = 0, internalDispatchDepth = 0;
  let homeMode = false, currentReadOnly = false, includeArchived = false, includeTrashed = false, devMode = false;
  let activeCarnetId: UUIDv7 | null = null, activeTableId: UUIDv7 | null = null, activeViewId = 'liste';
  let searchQuery = '', statusFilter: SystemStatusCode[] = [], lastActiveSpace: CanonicalSpace | null = null;

  let banners: PermanentBannerStackController | null = null, ownsBanners = false, header: HeaderOptionM1Controller | null = null;
  let progressUi: ProgressFeedbackController | null = null, actionBar: FixedContextActionBarController | null = null;
  let notifications: NotificationStackController | null = null, menuDrawer: MainMenuDrawerController | null = null, bridge: ShellModalsBridgeController | null = null;
  let activeFirstRun: FirstRunScreenController | null = null, activeWorkspaceShell: PersistentWorkspaceShellHandle | null = null;
  let activeRecordsBody: RenderedRecordsBodyHandle | null = null, activePlugin: ViewPlugin<HTMLElement> | null = null, activePluginAbort: AbortController | null = null;
  const cleanups: Array<() => void> = [];

  const isTypingTarget = (target: EventTarget | null): boolean => {
    const el = target as { tagName?: string; isContentEditable?: boolean } | null;
    const tag = typeof el?.tagName === 'string' ? el.tagName.toUpperCase() : '';
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable === true;
  };
  const runInternalDispatch = async <T>(fn: () => Promise<T>): Promise<T> => {
    internalDispatchDepth += 1;
    try { return await fn(); } finally { internalDispatchDepth -= 1; }
  };
  const pushBlockedResult = (res: CommandExecutionResult): void => {
    if (!res.ok && notifications) notifications.push({ id: `blocked-${res.code}-${nowFn()}`, level: 'blocked', titleKey: 'workspace.action_blocked', whyKey: res.whyKey, howToUnblockKey: res.howToUnblockKey, persistent: true, dedupeKey: res.code });
  };
  const pushUndoToast = (titleKey: string): void => {
    notifications?.push({ id: `undo-${nowFn()}`, level: 'undo', titleKey, actionLabelKey: 'notify.undo_action', onActionId: 'undo', persistent: false });
  };

  async function handleUndoRedo(dir: 'undo' | 'redo'): Promise<void> {
    if (!activeCarnetId || homeMode) return;
    const snap = commandBus.getUndoSnapshot(activeCarnetId);
    if (dir === 'undo' ? !snap.canUndo : !snap.canRedo) return;
    const res = await runInternalDispatch(() => (dir === 'undo' ? commandBus.undo(activeCarnetId!) : commandBus.redo(activeCarnetId!)));
    if (!res.ok) { pushBlockedResult(res); return; }
    notifications?.push({ id: `${dir}-${nowFn()}`, level: 'info', titleKey: dir === 'undo' ? 'notify.undone' : 'notify.redone', persistent: false });
    await requestRefresh();
  }

  function teardownWorkspaceContent(): void {
    activePluginAbort?.abort(); activePluginAbort = null;
    if (activePlugin) { try { void activePlugin.unmount(); } catch { /* ignore */ } activePlugin = null; }
    activeFirstRun?.unmount(); activeFirstRun = null;
    activeRecordsBody?.dispose(); activeRecordsBody = null;
    activeWorkspaceShell?.unmount(); activeWorkspaceShell = null;
    mainViewportEl?.replaceChildren();
  }

  function syncSnapshot(carnetSpace: CanonicalSpace | null): void {
    lastActiveSpace = carnetSpace;
    const selIds = actionBar ? Array.from(actionBar.getState().selectedIds) : [];
    const activeId = actionBar?.getState().activeRecordId ?? null;
    const patch: Partial<AppContextSnapshot> = {
      activeCarnetId: homeMode ? null : (carnetSpace?.id ?? null), activeCarnetName: homeMode ? null : (carnetSpace?.name ?? null),
      activeTableId: homeMode ? null : activeTableId, activeViewId: homeMode ? null : activeViewId,
      selectedRecordIds: selIds.length > 0 ? selIds : activeId ? [activeId] : [],
      searchQuery, statusFilter: [...statusFilter], readOnly: currentReadOnly, locale: i18nSvc.getLocale(),
      aiCapabilityEnabled: Boolean(options.aiPilotLoader) && entitlementGate.can('feature:ai_assistant'),
    };
    uiActionBus.updateContextSnapshot(patch);
  }

  function syncBanners(): void {
    if (!banners) return;
    const showRo = entitlementGate.getSnapshot().mode === 'downgraded_readonly' && currentReadOnly;
    if (showRo) banners.upsertBanner({ kind: 'entitlement_readonly', priority: 3, visible: true, deferredWhileModalOpen: false });
    else banners.removeBanner('entitlement_readonly');
  }

  async function hydrateInitialPreferences(): Promise<void> {
    if (!doc || !bridge) return;
    const [prefsSpace, profiles, devSettings] = await Promise.all([
      queryBus.getSpace('app_global_preferences'), queryBus.listSpaces('user_profile'), bridge.readDeviceSettings(),
    ]);
    if (disposed) return;
    const th = prefsSpace?.payload?.theme;
    if (th === 'dark' || th === 'light' || th === 'forest' || th === 'leger') { applyTheme(th, doc); writeVisualBootCache({ theme: th }); }
    for (const ps of profiles) userContext.upsertUser(normalizeUserProfile({ ...ps.payload, userId: ps.id }));
    const preferredUid = devSettings.activeUserId && profiles.some((ps) => ps.id === devSettings.activeUserId)
      ? devSettings.activeUserId : (profiles[0]?.id ?? null);
    if (preferredUid) userContext.setActiveUser(preferredUid);
    await options.dataPort.setDeviceKv('active_user_id', preferredUid ?? null);
    applyDensity(devSettings.density, doc); applyZoomPrefs(devSettings.zoomPrefs, doc);
    writeVisualBootCache({ density: devSettings.density });
    devMode = devSettings.devMode; menuDrawer?.setDevMode(devMode);
    if (devSettings.devTierSim !== null) entitlementGate.setDevSimulatedTier(devSettings.devTierSim);
  }

  async function handleFirstRunCreate(draft?: FirstRunProfileDraft): Promise<void> {
    if (disposed || !bridge) return;
    const name = draft?.displayName?.trim() ?? '', email = draft?.email?.trim() ?? '';
    await runInternalDispatch(async () => {
      if (name.length > 0 || email.length > 0) {
        const existing = userContext.getActiveUser();
        const nextProfile: UserProfile = normalizeUserProfile({
          ...(existing ?? {}), userId: existing?.userId ?? generateUuidV7(nowFn()),
          displayName: name || (existing?.displayName ?? 'Cami'), email: email || (existing?.email ?? ''),
          icsOwnCalendarTarget: existing?.icsOwnCalendarTarget ?? '', role: 'admin',
        });
        const res = await commandBus.dispatch({
          kind: 'space.upsert',
          space: { id: nextProfile.userId, kind: 'user_profile', name: nextProfile.displayName, templateId: null, payload: nextProfile as unknown as JsonObject, fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null },
        });
        if (!res.ok) { pushBlockedResult(res); return; }
        userContext.upsertUser(nextProfile);
      }
      homeMode = false;
      await bridge!.createQuickCarnet({ direct: true });
    });
  }

  function mountFirstRun(): void {
    if (!doc || !mainViewportEl) return;
    teardownWorkspaceContent();
    currentReadOnly = false; totalCount = 0;
    header?.update({ activeCarnet: null, showToolbar: false, securityState: 'unsecured' });
    actionBar?.deactivateRecord(); actionBar?.clearSelection(); syncBanners();
    const activeUser = userContext.getActiveUser();
    activeFirstRun = createFirstRunScreen({
      appVersion, doc, win: options.win, i18n: i18nSvc,
      initialProfile: activeUser ? { displayName: activeUser.displayName, email: activeUser.email ?? '' } : undefined,
      onCreateFirstCarnet: (draft) => { void handleFirstRunCreate(draft); },
      onRestoreOrSync: () => { bridge?.openBackupModal(); }, onImportBackup: () => { bridge?.openBackupModal(); },
    });
    activeFirstRun.mount(mainViewportEl);
    syncSnapshot(null);
  }

  async function renderDefaultWorkspaceBody(shell: PersistentWorkspaceShellHandle, space: CanonicalSpace, readOnly: boolean, seq: number): Promise<void> {
    if (!doc || disposed || seq !== renderSeq) return;
    const reqSeq = queryBus.nextRequestSeq(); latestQuerySeq = reqSeq;
    const effStatus = resolveEffectiveStatusFilter(space, statusFilter, includeTrashed);
    const [recordsRes, schemaSummary] = await Promise.all([
      queryBus.queryRecords({
        ownerCarnetId: space.id, kind: activeTableId ? `tbl_${activeTableId}` : undefined,
        searchQuery: searchQuery.trim() || undefined, statusFilter: effStatus,
        includeArchived, includeTrashed, limit: DEFAULT_PAGE_LIMIT, offset, requestSeq: reqSeq,
      }),
      queryBus.getSchemaSummary(space.id, activeTableId),
    ]);
    if (disposed || seq !== renderSeq || reqSeq !== latestQuerySeq) return;
    totalCount = recordsRes.page.totalCount;

    const currentBarActiveId = actionBar?.getState().activeRecordId ?? null;
    if (currentBarActiveId && !recordsRes.page.items.some((r) => r.id === currentBarActiveId)) {
      actionBar?.deactivateRecord();
    }

    const barState = actionBar?.getState();
    const toneId = readStr(space.payload?.toneId, '1') as CarnetToneId;
    const hasFilters = Boolean(searchQuery.trim() || statusFilter.length > 0 || includeTrashed);
    const hideCompleted = space.payload?.hideCompletedByDefault === true && statusFilter.length === 0 && !includeTrashed;

    activeRecordsBody?.dispose();
    activeRecordsBody = renderRecordsBody({
      doc, hostEl: shell.bodyHostEl, i18nSvc, fieldRegistry,
      items: recordsRes.page.items, totalCount, offset, pageLimit: DEFAULT_PAGE_LIMIT,
      schemaSummary, carnetId: space.id, toneId, readOnly, hasFilters,
      activeRecordId: barState?.activeRecordId ?? null,
      selectedIds: barState?.selectedIds ?? new Set(),
      onSelectRecord: (rec) => { actionBar?.activateRecord(rec.id, rec.title); syncSnapshot(lastActiveSpace); },
      onToggleStatus: (rec, nextStatus) => {
        void runInternalDispatch(() => commandBus.dispatch({ kind: 'record.update', targetCarnetId: space.id, recordId: rec.id, patch: { statusCode: nextStatus, updatedAtMs: nowFn() } }))
          .then((res) => {
            if (!res.ok) { pushBlockedResult(res); return; }
            const hiddenAfterDone = nextStatus === 'termine' && hideCompleted;
            if (hiddenAfterDone && actionBar?.getState().activeRecordId === rec.id) actionBar.deactivateRecord();
            pushUndoToast(hiddenAfterDone ? 'workspace.element_marked_done_hidden' : 'notify.saved');
            void requestRefresh();
          });
      },
      onTrashRecord: (rec) => {
        void runInternalDispatch(() => commandBus.dispatch({ kind: 'record.trash', targetCarnetId: space.id, recordIds: [rec.id] }))
          .then((res) => {
            if (!res.ok) { pushBlockedResult(res); return; }
            if (actionBar?.getState().activeRecordId === rec.id) actionBar.deactivateRecord();
            pushUndoToast('workspace.element_trashed');
            void requestRefresh();
          });
      },
      onResetFilters: () => { void uiActionBus.dispatchUiAction({ kind: 'reset_filters' }); },
      onFocusQuickCreate: () => { shell.focusQuickCreate(); },
      onPageChange: (nextOffset) => { offset = nextOffset; void requestRefresh(); },
    });
  }

  async function renderWorkspace(carnets: readonly CanonicalSpace[], activeSpace: CanonicalSpace, seq: number): Promise<void> {
    if (!doc || !mainViewportEl || disposed || seq !== renderSeq) return;
    const readOnly = isCarnetSpaceReadOnly(activeSpace, userContext, entitlementGate);
    currentReadOnly = readOnly; activeCarnetId = activeSpace.id;
    const summaries = carnets.map((c) => toHeaderSummary(c, userContext, entitlementGate));
    header?.update({
      activeCarnet: summaries.find((s) => s.id === activeSpace.id) ?? null, carnets: summaries, showToolbar: true,
      canCreateCarnet: !readOnly || carnets.length === 0 || entitlementGate.getSnapshot().mode !== 'downgraded_readonly',
    });
    actionBar?.setReadOnly(readOnly); syncBanners();

    const loader = instancePluginLoaders.get(activeViewId) ?? globalViewPluginLoaders.get(activeViewId);
    const isPluginView = Boolean(loader);
    const toneId = readStr(activeSpace.payload?.toneId, '1') as CarnetToneId;
    const hasFilters = Boolean(searchQuery.trim() || statusFilter.length > 0 || includeTrashed);
    const desiredKey = `${activeSpace.id}|${activeTableId ?? ''}|${readOnly ? '1' : '0'}|${isPluginView ? 'p' : 'd'}`;

    if (!activeWorkspaceShell || activeWorkspaceShell.key !== desiredKey) {
      teardownWorkspaceContent();
      activeWorkspaceShell = createPersistentWorkspaceShell({
        doc, i18nSvc, space: activeSpace, readOnly, isPluginView,
        initialSearchQuery: searchQuery, initialHasFilters: hasFilters, activeTableId,
        getActorUserId: () => userContext.getActiveUser()?.userId ?? null, nowFn,
        onSearchChange: (nextQuery) => { searchQuery = nextQuery; offset = 0; void requestRefresh(); },
        onResetFilters: () => { void uiActionBus.dispatchUiAction({ kind: 'reset_filters' }); },
        onQuickCreate: async (record, idempotencyToken) => {
          const res = await runInternalDispatch(() => commandBus.dispatch({ kind: 'record.create', targetCarnetId: activeSpace.id, record, idempotencyToken }));
          if (!res.ok) { pushBlockedResult(res); return false; }
          pushUndoToast('workspace.element_created');
          await requestRefresh();
          return true;
        },
      });
      mainViewportEl.appendChild(activeWorkspaceShell.element);
    } else {
      activeWorkspaceShell.updateHeader({ name: activeSpace.name, toneId, searchQuery, hasFilters });
    }

    if (loader) {
      activePluginAbort?.abort(); activePluginAbort = null;
      if (activePlugin) { try { void activePlugin.unmount(); } catch { /* ignore */ } activePlugin = null; }
      activeRecordsBody?.dispose(); activeRecordsBody = null;
      activeWorkspaceShell.bodyHostEl.replaceChildren();
      const pluginHost = mkEl(doc, 'div', 'cami-workspace-plugin-host');
      pluginHost.setAttribute('data-view-plugin-id', activeViewId);
      activeWorkspaceShell.bodyHostEl.appendChild(pluginHost);
      const controller = new AbortController(); activePluginAbort = controller;
      const plugin = await loader();
      if (disposed || seq !== renderSeq || controller.signal.aborted) { try { await plugin.unmount(); } catch { /* ignore */ } return; }
      activePlugin = plugin;
      const enabledMods = Array.isArray(activeSpace.payload?.enabledModules) ? activeSpace.payload.enabledModules.filter((m): m is string => typeof m === 'string') : [];
      await plugin.mount({ carnetId: activeSpace.id, space: activeSpace, container: pluginHost, activeTableId, readOnly, enabledModules: enabledMods, commandBus, progressBus, queryBus, uiActionBus, signal: controller.signal });
      syncSnapshot(activeSpace);
      return;
    }
    await renderDefaultWorkspaceBody(activeWorkspaceShell, activeSpace, readOnly, seq);
    syncSnapshot(activeSpace);
  }

  async function runRender(): Promise<void> {
    if (!mounted || disposed) return;
    const seq = ++renderSeq, carnets = await queryBus.listSpaces('carnet');
    if (disposed || seq !== renderSeq) return;
    if (carnets.length === 0 || homeMode) {
      activeCarnetId = carnets.length === 0 ? null : activeCarnetId;
      header?.update({ carnets: carnets.map((c) => toHeaderSummary(c, userContext, entitlementGate)) });
      mountFirstRun(); return;
    }
    const active = (activeCarnetId ? carnets.find((c) => c.id === activeCarnetId) : undefined) ?? carnets[0];
    if (active.id !== activeCarnetId) { activeCarnetId = active.id; activeViewId = readStr(active.payload?.defaultViewId, 'liste'); offset = 0; }
    await renderWorkspace(carnets, active, seq);
  }

  async function requestRefresh(): Promise<void> {
    if (!mounted || disposed) return;
    if (renderInFlight) { pendingRefresh = true; return; }
    renderInFlight = true;
    let passes = 0;
    try { do { pendingRefresh = false; passes += 1; await runRender(); } while (pendingRefresh && passes < 10 && mounted && !disposed); } finally { renderInFlight = false; pendingRefresh = false; }
  }

  function handleActionBarAction(actionId: string, state: ReturnType<FixedContextActionBarController['getState']>): void {
    if (!activeCarnetId || !doc) return;
    const cid = activeCarnetId;
    const targetIds = state.activeRecordId ? [state.activeRecordId] : Array.from(state.selectedIds);
    if (targetIds.length === 0) return;

    if (actionId === 'edit' && targetIds.length === 1) {
      const recId = targetIds[0];
      void queryBus.getRecord(recId).then((rec) => {
        if (!rec || !doc || disposed) return;
        openQuickEditTitleModal({
          doc, stack, i18nSvc, currentTitle: rec.title,
          onSave: async (nextTitle) => {
            const res = await runInternalDispatch(() => commandBus.dispatch({ kind: 'record.update', targetCarnetId: cid, recordId: recId, patch: { title: nextTitle, updatedAtMs: nowFn() } }));
            if (!res.ok) { pushBlockedResult(res); return false; }
            actionBar?.activateRecord(recId, nextTitle);
            pushUndoToast('notify.saved');
            await requestRefresh();
            return true;
          },
        });
      });
      return;
    }

    if (actionId === 'duplicate' && targetIds.length === 1) {
      void (async () => {
        const src = await queryBus.getRecord(targetIds[0]);
        if (!src || disposed) return;
        const ts = nowFn(), actorId = userContext.getActiveUser()?.userId ?? src.createdBy;
        const copyRec: CanonicalRecord = {
          ...structuredClone(src), id: generateUuidV7(ts), title: `${src.title} (${i18nSvc.t('workspace.copy_suffix')})`,
          createdBy: actorId, updatedBy: actorId, createdAtMs: ts, updatedAtMs: ts, hlcUpdated: '', archivedAtMs: null, trashedAtMs: null, deletedAt: null,
        };
        const res = await runInternalDispatch(() => commandBus.dispatch({ kind: 'record.create', targetCarnetId: cid, record: copyRec }));
        if (!res.ok) { pushBlockedResult(res); return; }
        pushUndoToast('workspace.element_duplicated');
        await requestRefresh();
      })();
      return;
    }

    if (actionId === 'delete' || actionId === 'archive') {
      void (async () => {
        const ts = nowFn();
        const res = await runInternalDispatch(() =>
          actionId === 'delete'
            ? commandBus.dispatch({ kind: 'record.trash', targetCarnetId: cid, recordIds: targetIds })
            : targetIds.length === 1
              ? commandBus.dispatch({ kind: 'record.update', targetCarnetId: cid, recordId: targetIds[0], patch: { statusCode: 'archivable', archivedAtMs: ts, updatedAtMs: ts } })
              : commandBus.dispatchBatch({
                  batchId: generateUuidV7(ts), carnetId: cid, labelKey: 'action.archive',
                  commands: targetIds.map((rid) => ({ kind: 'record.update' as const, targetCarnetId: cid, recordId: rid, patch: { statusCode: 'archivable' as const, archivedAtMs: ts, updatedAtMs: ts } })),
                })
        );
        if (!res.ok) { pushBlockedResult(res); return; }
        actionBar?.deactivateRecord(); actionBar?.clearSelection();
        pushUndoToast(actionId === 'delete' ? 'workspace.element_trashed' : 'workspace.element_archived');
        await requestRefresh();
      })();
    }
  }

  function registerUiHandlers(): void {
    cleanups.push(uiActionBus.registerHandler('open_carnet', async (a) => {
      homeMode = false; const changed = activeCarnetId !== a.carnetId; activeCarnetId = a.carnetId; activeTableId = a.tableId ?? null;
      if (changed) { const sp = await queryBus.getSpace(a.carnetId); activeViewId = sp ? readStr(sp.payload?.defaultViewId, 'liste') : 'liste'; offset = 0; actionBar?.deactivateRecord(); actionBar?.clearSelection(); }
      await requestRefresh(); return true;
    }));
    cleanups.push(uiActionBus.registerHandler('open_home', async () => { homeMode = true; await requestRefresh(); return true; }));
    cleanups.push(uiActionBus.registerHandler('switch_view', async (a) => { activeViewId = a.viewId; homeMode = false; offset = 0; await requestRefresh(); return true; }));
    cleanups.push(uiActionBus.registerHandler('apply_filters', async (a) => {
      if (a.searchQuery !== undefined) searchQuery = a.searchQuery; if (a.statusFilter !== undefined) statusFilter = [...a.statusFilter];
      if (a.includeArchived !== undefined) includeArchived = a.includeArchived; if (a.includeTrashed !== undefined) includeTrashed = a.includeTrashed;
      offset = 0; await requestRefresh(); return true;
    }));
    cleanups.push(uiActionBus.registerHandler('reset_filters', async () => { searchQuery = ''; statusFilter = []; includeArchived = false; includeTrashed = false; offset = 0; await requestRefresh(); return true; }));
    cleanups.push(uiActionBus.registerHandler('open_modal', async (a) => {
      if (!bridge) return false;
      if (a.modalId === 'global') await bridge.openGlobalModal();
      else if (a.modalId === 'device') await bridge.openDeviceModal();
      else if (a.modalId === 'shared') await bridge.openSharedModal();
      else if (a.modalId === 'backup_zip') bridge.openBackupModal();
      else if (a.modalId === 'carnet' && activeCarnetId) await bridge.openCarnetModal(activeCarnetId);
      return true;
    }));
    cleanups.push(uiActionBus.registerHandler('notify', (a) => { notifications?.push(a.notification); return true; }));
    cleanups.push(uiActionBus.registerHandler('open_record', async (a) => {
      if (a.carnetId && a.carnetId !== activeCarnetId) { homeMode = false; activeCarnetId = a.carnetId; await requestRefresh(); }
      const rec = await queryBus.getRecord(a.recordId); actionBar?.activateRecord(a.recordId, rec?.title); return true;
    }));
    cleanups.push(uiActionBus.registerHandler('close_top_overlay', () => { const top = stack.getTop(); return top ? stack.pop(top.id, 'programmatic') : false; }));
  }

  async function mount(container: HTMLElement): Promise<void> {
    if (mounted) unmount();
    disposed = false; mounted = true; userToggledToolbar = false;
    doc = resolveDoc(options.doc ?? container.ownerDocument, 'UniversalRenderer.mount');
    shellEl = mkEl(doc, 'div', 'cami-app-shell');
    if (options.banners) { banners = options.banners; ownsBanners = false; }
    else { banners = createPermanentBannerStack({ doc, i18n: i18nSvc, isFormModalOpen: () => stack.hasOpenFormModal(), onViewOffer: () => { void bridge?.openDeviceModal(); } }); ownsBanners = true; banners.mount(shellEl); }
    notifications = createNotificationStack({ doc, i18n: i18nSvc, now: nowFn, onAction: (actionId) => { if (actionId === 'undo') void handleUndoRedo('undo'); } });
    bridge = createShellModalsBridge({
      dataPort: options.dataPort, commandBus, queryBus, uiActionBus, progressBus, userContext, entitlementGate, crashGuard,
      notificationStack: notifications, getMenuDrawer: () => menuDrawer, appVersion, schemaVersion: options.schemaVersion,
      doc, win: options.win, stack, urlApi: options.urlApi, i18n: i18nSvc, now: nowFn,
      onAfterRestore: async () => { await hydrateInitialPreferences(); await requestRefresh(); },
      onReloadView: async () => { await requestRefresh(); },
      onSettingsApplied: async (s) => { devMode = s.devMode; header?.update({ buttonLabelMode: s.buttonLabelMode, showUnsecuredBadge: s.showUnsecuredBadge }); actionBar?.setLabelMode(s.buttonLabelMode); await requestRefresh(); },
      onCarnetDeleted: async (deletedId) => { if (activeCarnetId === deletedId) activeCarnetId = null; await requestRefresh(); },
    });
    menuDrawer = createMainMenuDrawer({
      appVersion, currentDevMode: devMode, stack, i18n: i18nSvc, doc, now: nowFn,
      onOpenCarnets: () => { void uiActionBus.dispatchUiAction({ kind: 'open_home' }); },
      onOpenModalGlobal: () => { void bridge?.openGlobalModal(); }, onOpenModalDevice: () => { void bridge?.openDeviceModal(); },
      onOpenModalShared: () => { void bridge?.openSharedModal(); }, onOpenBackupZip: () => { bridge?.openBackupModal(); },
      onToggleDevMode: (enabled) => {
        devMode = enabled;
        void (async () => {
          if (!bridge || disposed) return;
          try {
            const cur = await bridge.readDeviceSettings();
            if (disposed) return;
            await options.dataPort.setDeviceKv(DEVICE_SETTINGS_KV_KEY, { ...cur, devMode: enabled, devTierSim: enabled ? cur.devTierSim : null } as unknown as JsonObject);
            if (!disposed) notifications?.push({ id: `dev-${nowFn()}`, level: 'info', titleKey: enabled ? 'menu.dev_mode_enabled' : 'menu.dev_mode_disabled', persistent: false });
          } catch { /* Worker interrompu lors d'un unmount */ }
        })();
      },
    });
    const initialSmall = detectIsSmallViewport(options.isSmallScreen, options.win);
    header = createHeaderOptionM1({
      activeCarnet: null, carnets: [], securityState: 'unsecured', stack, i18n: i18nSvc, doc,
      isSmallScreen: options.isSmallScreen, toolbarCollapsed: initialSmall,
      onOpenMenu: () => menuDrawer?.open(),
      onSelectCarnet: (carnetId) => { void uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId }); },
      onCreateCarnet: () => { void bridge?.createQuickCarnet(); },
      onOpenCarnetSettings: (carnetId) => { void bridge?.openCarnetModal(carnetId); },
      onConfigureSecurity: () => { void bridge?.openGlobalModal(); },
      onOpenTrash: () => { void uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: !includeTrashed }); },
      onToggleToolbar: () => { userToggledToolbar = true; },
      onToolbarAction: (actionId) => {
        if (actionId === 'new_element' && !currentReadOnly) activeWorkspaceShell?.focusQuickCreate();
        else if (actionId === 'display_filters') activeWorkspaceShell?.focusSearch();
        else if (actionId === 'tools') void bridge?.openDeviceModal();
      },
    });
    header.mount(shellEl);
    progressUi = createProgressFeedback({ doc, win: options.win, i18n: i18nSvc, now: nowFn });
    progressUi.mount(shellEl);
    cleanups.push(progressUi.attachBus(progressBus));
    const subscribeProgress = options.dataPort.onProgress;
    if (subscribeProgress) cleanups.push(bridgeWorkerProgress(progressBus, (listener) => subscribeProgress.call(options.dataPort, listener)));

    const actionBarSlot = mkEl(doc, 'div', 'cami-action-bar-slot');
    shellEl.appendChild(actionBarSlot);
    const barActions = createOperationalBarActions(i18nSvc);
    actionBar = createFixedContextActionBar({
      state: { activeRecordId: null, expandedIds: new Set(), selectedIds: new Set() },
      readOnly: currentReadOnly, individualActions: barActions.individualActions, batchActions: barActions.batchActions,
      i18nService: i18nSvc, doc, onStateChange: () => { syncSnapshot(lastActiveSpace); }, onAction: handleActionBarAction,
    });
    actionBar.mount(actionBarSlot);

    mainViewportEl = mkEl(doc, 'main', 'cami-viewport-main');
    shellEl.appendChild(mainViewportEl);
    notifications.mount(shellEl);
    container.appendChild(shellEl);

    const winRef = options.win ?? (typeof window !== 'undefined' ? window : undefined);
    if (options.isSmallScreen === undefined && winRef && typeof winRef.matchMedia === 'function') {
      try {
        const mq = winRef.matchMedia('(max-width: 640px)');
        const onMqChange = (ev: MediaQueryListEvent): void => { if (!userToggledToolbar) header?.setToolbarCollapsed(ev.matches); };
        if (typeof mq.addEventListener === 'function') { mq.addEventListener('change', onMqChange); cleanups.push(() => mq.removeEventListener('change', onMqChange)); }
      } catch { /* ignore */ }
    }

    const onKeyDown = (ev: KeyboardEvent): void => {
      if (disposed || !mounted || !(ev.ctrlKey || ev.metaKey) || ev.altKey || stack.getDepth() > 0 || isTypingTarget(doc?.activeElement ?? ev.target)) return;
      const k = typeof ev.key === 'string' ? ev.key.toLowerCase() : '';
      if (k === 'z' && !ev.shiftKey) { ev.preventDefault(); void handleUndoRedo('undo'); }
      else if (k === 'y' || (k === 'z' && ev.shiftKey)) { ev.preventDefault(); void handleUndoRedo('redo'); }
    };
    doc.addEventListener('keydown', onKeyDown as EventListener);
    const activeDocRef = doc;
    cleanups.push(() => activeDocRef.removeEventListener('keydown', onKeyDown as EventListener));
    registerUiHandlers();
    cleanups.push(commandBus.subscribe(() => { if (internalDispatchDepth === 0 && !renderInFlight && mounted && !disposed) void requestRefresh(); }));
    await hydrateInitialPreferences();
    await requestRefresh();
  }

  function unmount(): void {
    disposed = true; mounted = false; ++renderSeq; ++latestQuerySeq; lastActiveSpace = null;
    for (const fn of cleanups.splice(0)) fn();
    teardownWorkspaceContent();
    actionBar?.unmount(); actionBar = null; notifications?.unmount(); notifications = null;
    progressUi?.unmount(); progressUi = null; header?.unmount(); header = null;
    if (ownsBanners) banners?.unmount();
    banners = null; ownsBanners = false; menuDrawer?.dispose(); menuDrawer = null; bridge?.dispose(); bridge = null;
    if (shellEl?.parentNode) shellEl.parentNode.removeChild(shellEl);
    shellEl = null; mainViewportEl = null; doc = null;
  }

  return {
    mount, unmount, refresh: requestRefresh,
    registerViewPlugin(viewId, loader): void { if (viewId.trim().length > 0) instancePluginLoaders.set(viewId.trim(), loader); },
    getState: (): UniversalRendererState => ({
      mounted, homeMode, activeCarnetId, activeTableId, activeViewId, readOnly: currentReadOnly,
      searchQuery, statusFilter: [...statusFilter], includeTrashed, offset, totalCount, activePluginId: activePlugin?.id ?? null,
    }),
    getBridge: () => bridge, getNotifications: () => notifications,
  };
}
