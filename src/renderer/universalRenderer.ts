/**
 * @file src/renderer/universalRenderer.ts
 * @description Moteur de rendu déclaratif `UniversalRenderer` (<= 600 l.) piloté par
 *   `spaces` + `FieldRegistry` + `DataDictionary` + Micro-Noyau (`CommandBus`, `QueryBus`,
 *   `UiActionBus`, `ProgressBus`, `UserContext`, `EntitlementGate`). Zéro import de `views`, `briques`, `templates`.
 */

import type { CarnetToneId, JsonObject, PriorityCode, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { FieldDefinition, UserProfile } from '../contracts/extensibility.ts';
import type { AiPilotContract, AppContextSnapshot, QuerySchemaSummary } from '../contracts/aiPilot.ts';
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
import { createBadge, type BadgeController } from '../ui-kit/badge.ts';
import { createEmptyState, createPermanentBannerStack, type EmptyStateController, type PermanentBannerStackController } from '../ui-kit/bannersAndOpfsScreens.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { createCard, type CardController } from '../ui-kit/card.ts';
import { mkEl, resolveDoc } from '../ui-kit/domUtils.ts';
import { createDefaultFieldRegistry } from '../ui-kit/fieldRegistry.ts';
import { createFirstRunScreen, type FirstRunProfileDraft, type FirstRunScreenController } from '../ui-kit/firstRunScreen.ts';
import { createHeaderOptionM1, type HeaderCarnetSummary, type HeaderOptionM1Controller } from '../ui-kit/headerOptionM1.ts';
import { createMainMenuDrawer, type MainMenuDrawerController } from '../ui-kit/mainMenuDrawer.ts';
import { navigationOverlayStack, type NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { createNotificationStack, type NotificationStackController } from '../ui-kit/notifications.ts';
import { createProgressFeedback, type ProgressFeedbackController } from '../ui-kit/progressFeedback.ts';
import { createShellModalsBridge, isCarnetSpaceReadOnly, type ShellModalsBridgeController, type ShellModalsDataPort, type UrlObjectApiLike } from './shellModalsBridge.ts';

export type ViewPluginLoader = () => Promise<ViewPlugin<HTMLElement>>;
export type AiPilotLoader = () => Promise<AiPilotContract<HTMLElement>>;

const globalViewPluginLoaders = new Map<string, ViewPluginLoader>();
export function registerViewPlugin(viewId: string, loader: ViewPluginLoader): void {
  if (viewId.trim().length > 0) globalViewPluginLoaders.set(viewId.trim(), loader);
}
export function clearRegisteredViewPlugins(): void { globalViewPluginLoaders.clear(); }

export interface UniversalRendererOptions {
  readonly dataPort: ShellModalsDataPort;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly uiActionBus: UiActionBus;
  readonly progressBus: ProgressBus;
  readonly userContext: UserContext;
  readonly entitlementGate: EntitlementGate;
  readonly crashGuard: Pick<CrashGuardController, 'getRecentErrors'>;
  readonly fieldRegistry?: FieldRegistryContract<HTMLElement>;
  readonly aiPilotLoader?: AiPilotLoader;
  readonly appVersion?: string;
  readonly schemaVersion?: number;
  readonly isSmallScreen?: boolean;
  readonly doc?: Document;
  readonly win?: Window;
  readonly stack?: NavigationOverlayStack;
  readonly urlApi?: UrlObjectApiLike;
  readonly i18n?: I18nContract;
  readonly now?: () => number;
}

export interface UniversalRendererState {
  readonly mounted: boolean; readonly homeMode: boolean; readonly activeCarnetId: UUIDv7 | null;
  readonly activeTableId: UUIDv7 | null; readonly activeViewId: string; readonly readOnly: boolean;
  readonly searchQuery: string; readonly statusFilter: readonly SystemStatusCode[];
  readonly includeTrashed: boolean; readonly offset: number; readonly totalCount: number; readonly activePluginId: string | null;
}

export interface UniversalRendererController {
  mount(container: HTMLElement): Promise<void>;
  unmount(): void;
  refresh(): Promise<void>;
  registerViewPlugin(viewId: string, loader: ViewPluginLoader): void;
  getState(): UniversalRendererState;
  getBridge(): ShellModalsBridgeController | null;
  getNotifications(): NotificationStackController | null;
}

const DEFAULT_PAGE_LIMIT = 50;
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const readStr = (v: unknown, fb: string): string => (typeof v === 'string' && v.trim().length > 0 ? v : fb);

function toHeaderSummary(space: CanonicalSpace, userCtx: UserContext, gate: EntitlementGate): HeaderCarnetSummary {
  const p = isObj(space.payload) ? space.payload : {};
  const vis = isObj(p.access) && (p.access.visibility === 'private' || p.access.visibility === 'shared' || p.access.visibility === 'public')
    ? p.access.visibility : 'private';
  return {
    id: space.id, name: space.name, iconId: readStr(p.iconId, '1B'), toneId: readStr(p.toneId, '1') as CarnetToneId,
    categoryId: typeof p.categoryId === 'string' ? p.categoryId : null,
    readOnly: isCarnetSpaceReadOnly(space, userCtx, gate), visibility: vis,
  };
}

function readFacetFieldValue(record: CanonicalRecord, field: FieldDefinition): JsonObject[string] | undefined {
  const facets = isObj(record.facets) ? record.facets : {};
  if (field.briqueId && isObj(facets[field.briqueId])) {
    const val = (facets[field.briqueId] as Record<string, unknown>)[field.fieldId];
    if (val !== undefined) return val as JsonObject[string];
  }
  const custom = isObj(facets.custom) ? facets.custom : facets;
  return custom[field.fieldId] as JsonObject[string] | undefined;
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
  let mounted = false, disposed = false, renderInFlight = false, pendingRefresh = false;
  let latestQuerySeq = 0, renderSeq = 0, offset = 0, totalCount = 0;
  let homeMode = false, currentReadOnly = false, includeArchived = false, includeTrashed = false, devMode = false;
  let activeCarnetId: UUIDv7 | null = null, activeTableId: UUIDv7 | null = null, activeViewId = 'liste';
  let searchQuery = '', statusFilter: SystemStatusCode[] = [], lastActiveSpace: CanonicalSpace | null = null;

  let banners: PermanentBannerStackController | null = null, header: HeaderOptionM1Controller | null = null;
  let progressUi: ProgressFeedbackController | null = null, actionBar: FixedContextActionBarController | null = null;
  let notifications: NotificationStackController | null = null, menuDrawer: MainMenuDrawerController | null = null, bridge: ShellModalsBridgeController | null = null;
  let activeFirstRun: FirstRunScreenController | null = null, activeEmptyState: EmptyStateController | null = null;
  let activePlugin: ViewPlugin<HTMLElement> | null = null, activePluginAbort: AbortController | null = null;
  let activeCards: CardController[] = [], workspaceButtons: ButtonController[] = [], workspaceBadges: BadgeController[] = [], workspaceListeners: Array<() => void> = [];
  const cleanups: Array<() => void> = [];

  const isTypingTarget = (target: EventTarget | null): boolean => {
    const el = target as { tagName?: string; isContentEditable?: boolean } | null;
    const tag = typeof el?.tagName === 'string' ? el.tagName.toUpperCase() : '';
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable === true;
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
    const res = dir === 'undo' ? await commandBus.undo(activeCarnetId) : await commandBus.redo(activeCarnetId);
    if (!res.ok) { pushBlockedResult(res); return; }
    notifications?.push({ id: `${dir}-${nowFn()}`, level: 'info', titleKey: dir === 'undo' ? 'notify.undone' : 'notify.redone', persistent: false });
    await requestRefresh();
  }

  function teardownWorkspaceContent(): void {
    activePluginAbort?.abort(); activePluginAbort = null;
    if (activePlugin) { try { void activePlugin.unmount(); } catch { /* ignore */ } activePlugin = null; }
    activeFirstRun?.unmount(); activeFirstRun = null; activeEmptyState?.unmount(); activeEmptyState = null;
    for (const c of activeCards) c.unmount();
    for (const b of workspaceButtons) b.unmount();
    for (const bg of workspaceBadges) bg.unmount();
    for (const fn of workspaceListeners) fn();
    activeCards = []; workspaceButtons = []; workspaceBadges = []; workspaceListeners = [];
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
    banners.setBanners(showRo ? [{ kind: 'entitlement_readonly', priority: 3, visible: true, deferredWhileModalOpen: false }] : []);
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
    if (profiles.length > 0) userContext.setActiveUser(profiles[0].id);
    applyDensity(devSettings.density, doc); applyZoomPrefs(devSettings.zoomPrefs, doc);
    writeVisualBootCache({ density: devSettings.density });
    devMode = devSettings.devMode; menuDrawer?.setDevMode(devMode);
    if (devSettings.devTierSim !== null) entitlementGate.setDevSimulatedTier(devSettings.devTierSim);
  }

  async function handleFirstRunCreate(draft?: FirstRunProfileDraft): Promise<void> {
    if (disposed || !bridge) return;
    const name = draft?.displayName?.trim() ?? '', email = draft?.email?.trim() ?? '';
    if (name.length > 0 || email.length > 0) {
      const existing = userContext.getActiveUser();
      const nextProfile: UserProfile = normalizeUserProfile({
        ...(existing ?? {}), userId: existing?.userId ?? generateUuidV7(nowFn()),
        displayName: name || (existing?.displayName ?? 'Cami'), email: email || (existing?.email ?? ''),
        icsOwnCalendarTarget: existing?.icsOwnCalendarTarget ?? (email || ''), role: 'admin',
      });
      const res = await commandBus.dispatch({
        kind: 'space.upsert',
        space: { id: nextProfile.userId, kind: 'user_profile', name: nextProfile.displayName, templateId: null, payload: nextProfile as unknown as JsonObject, fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null },
      });
      if (!res.ok) { pushBlockedResult(res); return; }
      userContext.upsertUser(nextProfile);
    }
    homeMode = false;
    await bridge.createQuickCarnet({ direct: true });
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

  function renderRecordsList(listWrap: HTMLElement, items: readonly CanonicalRecord[], schemaSummary: QuerySchemaSummary, carnetId: UUIDv7, toneId: CarnetToneId, readOnly: boolean): void {
    if (!doc) return;
    const activeDoc = doc, barState = actionBar?.getState(), visibleFields = schemaSummary.fields.slice(0, 3);
    for (const record of items) {
      const card = createCard({
        title: record.title, toneId, interactive: true, doc: activeDoc,
        selected: Boolean(barState?.selectedIds.has(record.id)), active: barState?.activeRecordId === record.id,
        onSelect: () => { actionBar?.activateRecord(record.id, record.title); syncSnapshot(lastActiveSpace); },
      });
      card.element.setAttribute('data-record-id', record.id); card.element.setAttribute('data-status-code', record.statusCode);
      const metaRow = mkEl(activeDoc, 'div', 'cami-workspace-card-meta');
      const statusBadge = createBadge({ kind: 'status', status: record.statusCode, doc: activeDoc });
      const prioBadge = createBadge({ kind: 'priority', priority: record.priorityCode, doc: activeDoc });
      statusBadge.mount(metaRow); prioBadge.mount(metaRow); workspaceBadges.push(statusBadge, prioBadge);
      card.body.appendChild(metaRow);

      if (visibleFields.length > 0) {
        const fieldsRow = mkEl(activeDoc, 'div', 'cami-workspace-card-fields');
        for (const field of visibleFields) {
          const val = readFacetFieldValue(record, field);
          const desc = val !== undefined ? fieldRegistry.get(field.type) : undefined;
          if (!desc?.render) continue;
          const slot = mkEl(activeDoc, 'div', 'cami-workspace-card-field-slot');
          desc.render(slot, field, val, 'badge'); fieldsRow.appendChild(slot);
        }
        if (fieldsRow.childNodes.length > 0) card.body.appendChild(fieldsRow);
      }
      if (!readOnly) {
        const rowActions = mkEl(activeDoc, 'div', 'cami-workspace-card-actions');
        const nextStatus: SystemStatusCode = record.statusCode === 'termine' ? 'active' : 'termine';
        const toggleBtn = createButton({
          label: i18nSvc.t(record.statusCode === 'termine' ? 'workspace.reopen_status' : 'workspace.mark_done'), variant: 'ghost', doc: activeDoc,
          onClick: (ev) => {
            ev.stopPropagation();
            void commandBus.dispatch({ kind: 'record.update', targetCarnetId: carnetId, recordId: record.id, patch: { statusCode: nextStatus, updatedAtMs: nowFn() } })
              .then((res) => { if (!res.ok) pushBlockedResult(res); else { pushUndoToast('notify.saved'); void requestRefresh(); } });
          },
        });
        toggleBtn.element.setAttribute('data-record-action', 'toggle-status'); toggleBtn.element.setAttribute('data-target-record-id', record.id);
        toggleBtn.mount(rowActions);
        const trashBtn = createButton({
          label: i18nSvc.t('action.delete'), trashIcon: true, variant: 'danger', doc: activeDoc,
          onClick: (ev) => {
            ev.stopPropagation();
            void commandBus.dispatch({ kind: 'record.trash', targetCarnetId: carnetId, recordIds: [record.id] })
              .then((res) => {
                if (!res.ok) { pushBlockedResult(res); return; }
                if (actionBar?.getState().activeRecordId === record.id) actionBar.deactivateRecord();
                pushUndoToast('workspace.element_trashed'); void requestRefresh();
              });
          },
        });
        trashBtn.element.setAttribute('data-record-action', 'trash'); trashBtn.element.setAttribute('data-target-record-id', record.id);
        trashBtn.mount(rowActions); workspaceButtons.push(toggleBtn, trashBtn); card.body.appendChild(rowActions);
      }
      card.mount(listWrap); activeCards.push(card);
    }
  }

  async function renderDefaultWorkspaceBody(workspaceEl: HTMLElement, space: CanonicalSpace, readOnly: boolean, seq: number): Promise<void> {
    if (!doc || disposed || seq !== renderSeq) return;
    const reqSeq = queryBus.nextRequestSeq(); latestQuerySeq = reqSeq;
    const [recordsRes, schemaSummary] = await Promise.all([
      queryBus.queryRecords({
        ownerCarnetId: space.id, kind: activeTableId ? `tbl_${activeTableId}` : undefined,
        searchQuery: searchQuery.trim() || undefined, statusFilter: statusFilter.length > 0 ? statusFilter : undefined,
        includeArchived, includeTrashed, limit: DEFAULT_PAGE_LIMIT, offset, requestSeq: reqSeq,
      }),
      queryBus.getSchemaSummary(space.id, activeTableId),
    ]);
    if (disposed || seq !== renderSeq || reqSeq !== latestQuerySeq) return;
    totalCount = recordsRes.page.totalCount;
    const toneId = readStr(space.payload?.toneId, '1') as CarnetToneId;
    const defaultPriority = readStr(space.payload?.defaultPriority, 'normale') as PriorityCode;
    const defaultStatus = readStr(space.payload?.defaultStatus, 'active') as SystemStatusCode;

    if (!readOnly) {
      const quickCreate = mkEl(doc, 'div', 'cami-workspace-quick-create');
      const quickInput = mkEl(doc, 'input', 'cami-field-control cami-workspace-quick-create-input') as HTMLInputElement;
      quickInput.type = 'text'; quickInput.setAttribute('type', 'text'); quickInput.setAttribute('data-quick-create-input', 'true');
      quickInput.setAttribute('placeholder', i18nSvc.t('workspace.quick_create_placeholder')); quickInput.setAttribute('aria-label', i18nSvc.t('workspace.quick_create_placeholder'));
      const quickErr = mkEl(doc, 'p', 'cami-workspace-quick-create-error'); quickErr.setAttribute('data-quick-create-error', 'true');

      const submitQuickCreate = async (): Promise<void> => {
        const title = quickInput.value.trim();
        if (!title) { quickInput.setAttribute('aria-invalid', 'true'); quickErr.textContent = i18nSvc.t('field.required_error'); return; }
        quickInput.removeAttribute('aria-invalid'); quickErr.textContent = '';
        const ts = nowFn(), actorId = userContext.getActiveUser()?.userId ?? null;
        const record: CanonicalRecord = {
          id: generateUuidV7(ts), ownerCarnetId: space.id, parentId: null, kind: activeTableId ? `tbl_${activeTableId}` : 'element',
          rankKey: 'n', title, timeMode: 'none', startLocal: null, endLocal: null, startTz: null, endTz: null,
          startUtcMs: null, endUtcMs: null, dueLocal: null, dueUtcMs: null, reminders: [],
          statusCode: defaultStatus, priorityCode: defaultPriority, facets: {}, fieldHlc: {},
          vaultScope: null, encryptedPayload: null, schemaVersion: 1, createdBy: actorId, updatedBy: actorId,
          createdAtMs: ts, updatedAtMs: ts, hlcUpdated: '', archivedAtMs: null, archivePackId: null,
          sealedHash: null, recurrenceOriginKey: null, trashedAtMs: null, deletedAt: null,
        };
        const res = await commandBus.dispatch({ kind: 'record.create', targetCarnetId: space.id, record });
        if (!res.ok) { pushBlockedResult(res); return; }
        quickInput.value = ''; quickInput.blur(); pushUndoToast('workspace.element_created'); await requestRefresh();
      };
      const onInputClear = (): void => { if (quickErr.textContent) { quickErr.textContent = ''; quickInput.removeAttribute('aria-invalid'); } };
      const onInputKey = (ev: KeyboardEvent): void => { if (ev.key === 'Enter') { ev.preventDefault(); void submitQuickCreate(); } };
      quickInput.addEventListener('input', onInputClear); quickInput.addEventListener('keydown', onInputKey as EventListener);
      workspaceListeners.push(() => { quickInput.removeEventListener('input', onInputClear); quickInput.removeEventListener('keydown', onInputKey as EventListener); });
      const addBtn = createButton({ label: `+ ${i18nSvc.t('action.new_element')}`, variant: 'primary', doc, onClick: () => { void submitQuickCreate(); } });
      addBtn.element.setAttribute('data-action', 'quick-create-submit');
      quickCreate.appendChild(quickInput); addBtn.mount(quickCreate); workspaceButtons.push(addBtn);
      quickCreate.appendChild(quickErr); workspaceEl.appendChild(quickCreate);
    }

    const listWrap = mkEl(doc, 'div', 'cami-workspace-list'); listWrap.setAttribute('data-workspace-list', 'true');
    if (recordsRes.page.items.length === 0) {
      const hasFilters = Boolean(searchQuery.trim() || statusFilter.length > 0 || includeTrashed);
      activeEmptyState = createEmptyState({
        title: hasFilters ? i18nSvc.t('empty.filtered_elements') : i18nSvc.t('empty.carnet_elements'),
        actionLabel: hasFilters ? i18nSvc.t('empty.reset_filters') : i18nSvc.t('empty.create_element'),
        readOnly: hasFilters ? false : readOnly, doc,
        onAction: () => {
          if (hasFilters) { void uiActionBus.dispatchUiAction({ kind: 'reset_filters' }); return; }
          (workspaceEl.querySelector('[data-quick-create-input="true"]') as HTMLElement | null)?.focus();
        },
      });
      activeEmptyState.mount(listWrap);
    } else {
      renderRecordsList(listWrap, recordsRes.page.items, schemaSummary, space.id, toneId, readOnly);
    }
    workspaceEl.appendChild(listWrap);

    if (offset > 0 || offset + recordsRes.page.items.length < totalCount) {
      const pager = mkEl(doc, 'nav', 'cami-workspace-pagination');
      const prevBtn = createButton({ label: i18nSvc.t('workspace.page_prev'), variant: 'neutral', disabled: offset <= 0, doc, onClick: () => { offset = Math.max(0, offset - DEFAULT_PAGE_LIMIT); void requestRefresh(); } });
      prevBtn.mount(pager); workspaceButtons.push(prevBtn);
      pager.appendChild(mkEl(doc, 'span', 'cami-workspace-page-info', i18nSvc.t('workspace.page_info', { page: Math.floor(offset / DEFAULT_PAGE_LIMIT) + 1, total: Math.max(1, Math.ceil(totalCount / DEFAULT_PAGE_LIMIT)) })));
      const nextBtn = createButton({ label: i18nSvc.t('workspace.page_next'), variant: 'neutral', disabled: offset + recordsRes.page.items.length >= totalCount, doc, onClick: () => { offset += DEFAULT_PAGE_LIMIT; void requestRefresh(); } });
      nextBtn.mount(pager); workspaceButtons.push(nextBtn);
      workspaceEl.appendChild(pager);
    }
  }

  async function renderWorkspace(carnets: readonly CanonicalSpace[], activeSpace: CanonicalSpace, seq: number): Promise<void> {
    if (!doc || !mainViewportEl || disposed || seq !== renderSeq) return;
    teardownWorkspaceContent();
    const readOnly = isCarnetSpaceReadOnly(activeSpace, userContext, entitlementGate);
    currentReadOnly = readOnly; activeCarnetId = activeSpace.id;
    const summaries = carnets.map((c) => toHeaderSummary(c, userContext, entitlementGate));
    header?.update({
      activeCarnet: summaries.find((s) => s.id === activeSpace.id) ?? null, carnets: summaries, showToolbar: true,
      canCreateCarnet: !readOnly || carnets.length === 0 || entitlementGate.getSnapshot().mode !== 'downgraded_readonly',
    });
    actionBar?.setReadOnly(readOnly); syncBanners();

    const toneId = readStr(activeSpace.payload?.toneId, '1') as CarnetToneId;
    const workspaceEl = mkEl(doc, 'section', 'cami-workspace cami-data-zone');
    workspaceEl.setAttribute('data-carnet-id', activeSpace.id); workspaceEl.setAttribute('data-carnet-tone', toneId); workspaceEl.setAttribute('data-readonly', readOnly ? 'true' : 'false');
    const wsHeader = mkEl(doc, 'header', 'cami-workspace-header');
    const titleRow = mkEl(doc, 'div', 'cami-workspace-title-row');
    titleRow.appendChild(mkEl(doc, 'h1', 'cami-workspace-title', activeSpace.name));
    if (readOnly) {
      const ro = mkEl(doc, 'span', 'cami-badge cami-workspace-readonly-badge', i18nSvc.t('security.readonly_badge'));
      ro.setAttribute('data-readonly-badge', 'true'); titleRow.appendChild(ro);
    }
    wsHeader.appendChild(titleRow);

    const filtersBar = mkEl(doc, 'div', 'cami-workspace-filters');
    const searchInput = mkEl(doc, 'input', 'cami-field-control cami-workspace-search-input') as HTMLInputElement;
    searchInput.type = 'search'; searchInput.value = searchQuery; searchInput.setAttribute('type', 'search'); searchInput.setAttribute('data-workspace-search', 'true');
    searchInput.setAttribute('placeholder', i18nSvc.t('workspace.search_placeholder')); searchInput.setAttribute('aria-label', i18nSvc.t('workspace.search_placeholder'));
    const onSearchInput = (): void => { searchQuery = searchInput.value; offset = 0; void requestRefresh(); };
    searchInput.addEventListener('input', onSearchInput); searchInput.addEventListener('change', onSearchInput);
    workspaceListeners.push(() => { searchInput.removeEventListener('input', onSearchInput); searchInput.removeEventListener('change', onSearchInput); });
    filtersBar.appendChild(searchInput);
    if (searchQuery.trim() || statusFilter.length > 0 || includeTrashed) {
      const resetBtn = createButton({ label: i18nSvc.t('empty.reset_filters'), variant: 'neutral', doc, onClick: () => { void uiActionBus.dispatchUiAction({ kind: 'reset_filters' }); } });
      resetBtn.element.setAttribute('data-action', 'reset-filters'); resetBtn.mount(filtersBar); workspaceButtons.push(resetBtn);
    }
    wsHeader.appendChild(filtersBar); workspaceEl.appendChild(wsHeader); mainViewportEl.appendChild(workspaceEl);

    const loader = instancePluginLoaders.get(activeViewId) ?? globalViewPluginLoaders.get(activeViewId);
    if (loader) {
      const pluginHost = mkEl(doc, 'div', 'cami-workspace-plugin-host'); pluginHost.setAttribute('data-view-plugin-id', activeViewId);
      workspaceEl.appendChild(pluginHost);
      const controller = new AbortController(); activePluginAbort = controller;
      const plugin = await loader();
      if (disposed || seq !== renderSeq || controller.signal.aborted) { try { await plugin.unmount(); } catch { /* ignore */ } return; }
      activePlugin = plugin;
      const enabledMods = Array.isArray(activeSpace.payload?.enabledModules) ? activeSpace.payload.enabledModules.filter((m): m is string => typeof m === 'string') : [];
      await plugin.mount({ carnetId: activeSpace.id, space: activeSpace, container: pluginHost, activeTableId, readOnly, enabledModules: enabledMods, commandBus, progressBus, queryBus, uiActionBus, signal: controller.signal });
      syncSnapshot(activeSpace); return;
    }
    await renderDefaultWorkspaceBody(workspaceEl, activeSpace, readOnly, seq);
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
    try { do { pendingRefresh = false; await runRender(); } while (pendingRefresh && mounted && !disposed); } finally { renderInFlight = false; }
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
    disposed = false; mounted = true;
    doc = resolveDoc(options.doc ?? container.ownerDocument, 'UniversalRenderer.mount');
    shellEl = mkEl(doc, 'div', 'cami-app-shell');
    banners = createPermanentBannerStack({ doc, i18n: i18nSvc, onViewOffer: () => { void bridge?.openDeviceModal(); } });
    banners.mount(shellEl);
    notifications = createNotificationStack({ doc, i18n: i18nSvc, now: nowFn, onAction: (actionId) => { if (actionId === 'undo') void handleUndoRedo('undo'); } });
    bridge = createShellModalsBridge({
      dataPort: options.dataPort, commandBus, queryBus, uiActionBus, progressBus, userContext, entitlementGate, crashGuard,
      notificationStack: notifications, getMenuDrawer: () => menuDrawer, appVersion, schemaVersion: options.schemaVersion,
      doc, win: options.win, stack, urlApi: options.urlApi, i18n: i18nSvc, now: nowFn,
      onReloadView: async () => { await requestRefresh(); },
      onSettingsApplied: async (s) => { devMode = s.devMode; header?.update({ buttonLabelMode: s.buttonLabelMode, showUnsecuredBadge: s.showUnsecuredBadge }); actionBar?.setLabelMode(s.buttonLabelMode); await requestRefresh(); },
      onCarnetDeleted: async (deletedId) => { if (activeCarnetId === deletedId) activeCarnetId = null; await requestRefresh(); },
    });
    menuDrawer = createMainMenuDrawer({
      appVersion, currentDevMode: devMode, stack, i18n: i18nSvc, doc, now: nowFn,
      onOpenCarnets: () => { void uiActionBus.dispatchUiAction({ kind: 'open_home' }); },
      onOpenModalGlobal: () => { void bridge?.openGlobalModal(); }, onOpenModalDevice: () => { void bridge?.openDeviceModal(); },
      onOpenModalShared: () => { void bridge?.openSharedModal(); }, onOpenBackupZip: () => { bridge?.openBackupModal(); },
      onToggleDevMode: (enabled) => { devMode = enabled; },
    });
    header = createHeaderOptionM1({
      activeCarnet: null, carnets: [], securityState: 'unsecured', stack, i18n: i18nSvc, doc, isSmallScreen: options.isSmallScreen,
      onOpenMenu: () => menuDrawer?.open(),
      onSelectCarnet: (carnetId) => { void uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId }); },
      onCreateCarnet: () => { void bridge?.createQuickCarnet(); },
      onOpenCarnetSettings: (carnetId) => { void bridge?.openCarnetModal(carnetId); },
      onConfigureSecurity: () => { void bridge?.openGlobalModal(); },
      onOpenTrash: () => { void uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: !includeTrashed }); },
      onToolbarAction: (actionId) => {
        if (actionId === 'new_element' && !currentReadOnly) (mainViewportEl?.querySelector('[data-quick-create-input="true"]') as HTMLElement | null)?.focus();
        else if (actionId === 'display_filters') (mainViewportEl?.querySelector('[data-workspace-search="true"]') as HTMLElement | null)?.focus();
        else if (actionId === 'tools') void bridge?.openDeviceModal();
      },
    });
    header.mount(shellEl);
    progressUi = createProgressFeedback({ doc, win: options.win, i18n: i18nSvc, now: nowFn });
    progressUi.mount(shellEl);
    cleanups.push(progressUi.attachBus(progressBus));
    const subscribeProgress = options.dataPort.onProgress;
    if (subscribeProgress) cleanups.push(bridgeWorkerProgress(progressBus, (listener) => subscribeProgress.call(options.dataPort, listener)));
    mainViewportEl = mkEl(doc, 'main', 'cami-viewport-main');
    shellEl.appendChild(mainViewportEl);
    actionBar = createFixedContextActionBar({
      state: { activeRecordId: null, expandedIds: new Set(), selectedIds: new Set() },
      readOnly: currentReadOnly, i18nService: i18nSvc, doc, onStateChange: () => { syncSnapshot(lastActiveSpace); },
      onAction: (actionId, state) => {
        if (!activeCarnetId || (actionId !== 'delete' && actionId !== 'archive')) return;
        const targetIds = state.activeRecordId ? [state.activeRecordId] : Array.from(state.selectedIds);
        if (targetIds.length === 0) return;
        void (async () => {
          const res = actionId === 'delete'
            ? await commandBus.dispatch({ kind: 'record.trash', targetCarnetId: activeCarnetId!, recordIds: targetIds })
            : await commandBus.dispatch({ kind: 'record.update', targetCarnetId: activeCarnetId!, recordId: targetIds[0], patch: { statusCode: 'archivable', archivedAtMs: nowFn() } });
          if (!res.ok) { pushBlockedResult(res); return; }
          actionBar?.deactivateRecord(); actionBar?.clearSelection();
          pushUndoToast(actionId === 'delete' ? 'workspace.element_trashed' : 'notify.saved'); await requestRefresh();
        })();
      },
    });
    actionBar.mount(shellEl); notifications.mount(shellEl); container.appendChild(shellEl);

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
    cleanups.push(commandBus.subscribe(() => { if (!renderInFlight && mounted && !disposed) void requestRefresh(); }));
    await hydrateInitialPreferences();
    await requestRefresh();
  }

  function unmount(): void {
    disposed = true; mounted = false; ++renderSeq; ++latestQuerySeq; lastActiveSpace = null;
    for (const fn of cleanups.splice(0)) fn();
    teardownWorkspaceContent();
    actionBar?.unmount(); actionBar = null; notifications?.unmount(); notifications = null;
    progressUi?.unmount(); progressUi = null; header?.unmount(); header = null;
    banners?.unmount(); banners = null; menuDrawer?.dispose(); menuDrawer = null; bridge?.dispose(); bridge = null;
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
