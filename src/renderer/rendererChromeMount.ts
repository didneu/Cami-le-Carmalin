/**
 * @file src/renderer/rendererChromeMount.ts
 * @description Construction de la coquille applicative (`UniversalRenderer`) :
 *   bandeaux, notifications, pont 4 Modales, hôte de vues, tiroir menu, en-tête M1 et barre
 *   d'action contextuelle. Zéro import de `views`, `briques`, `templates`.
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { FieldRegistryContract, ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace, DeviceZoomPrefs } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { ViewFiltersState } from '../ui-kit/viewFiltersStateHelpers.ts';
import type { ComputeWorkerClient } from '../compute/computeWorkerClient.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { CrashGuardController } from '../kernel/crashGuard.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import { bridgeWorkerProgress, type ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import { getActiveTheme } from '../theme/themeController.ts';
import {
  createFixedContextActionBar,
  type FixedContextActionBarController,
} from '../ui-kit/actionBar.ts';
import {
  createPermanentBannerStack,
  type PermanentBannerStackController,
} from '../ui-kit/bannersAndOpfsScreens.ts';
import { mkEl } from '../ui-kit/domUtils.ts';
import {
  createHeaderOptionM1,
  type HeaderOptionM1Controller,
} from '../ui-kit/headerOptionM1.ts';
import {
  createMainMenuDrawer,
  type MainMenuDrawerController,
} from '../ui-kit/mainMenuDrawer.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  createNotificationStack,
  type NotificationStackController,
} from '../ui-kit/notifications.ts';
import {
  createProgressFeedback,
  type ProgressFeedbackController,
} from '../ui-kit/progressFeedback.ts';
import {
  createCarnetToolsAndShareBridge,
  type CarnetToolsAndShareBridgeController,
} from './carnetToolsAndShareBridge.ts';
import {
  createCarnetViewHost,
  type CarnetViewHostController,
} from './carnetViewHost.ts';
import { detectIsSmallViewport } from './rendererHelpers.ts';
import { buildCapacityEvaluator } from './rendererWorkspaceCycleHelpers.ts';
import { applyAndPersistComfortDevicePrefs } from './rendererPreferences.ts';
import {
  executeActionBarCommand,
  persistDevModeFlag,
  persistToolbarActionOrder,
} from './rendererShellActions.ts';
import {
  createShellModalsBridge,
  DEVICE_SETTINGS_KV_KEY,
  type ShellModalsBridgeController,
  type ShellModalsDataPort,
  type UrlObjectApiLike,
} from './shellModalsBridge.ts';
import {
  createShellSyncAndProfileBridge,
  type ShellSyncAndProfileBridgeController,
  type ShellSyncAndProfileBridgeOptions,
} from './shellSyncAndProfileBridge.ts';
import { createOperationalBarActions } from './workspaceViewBuilder.ts';

export interface BuildShellChromeParams {
  readonly doc: Document;
  readonly container: HTMLElement;
  readonly win?: Window;
  readonly appVersion: string;
  readonly schemaVersion?: number;
  readonly isSmallScreen?: boolean;
  readonly bannersOverride?: PermanentBannerStackController;
  readonly urlApi?: UrlObjectApiLike;
  readonly dataPort: ShellModalsDataPort;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly uiActionBus: UiActionBus;
  readonly progressBus: ProgressBus;
  readonly userContext: UserContext;
  readonly entitlementGate: EntitlementGate;
  readonly crashGuard: Pick<CrashGuardController, 'getRecentErrors'>;
  readonly computeWorkerClient?: Pick<ComputeWorkerClient, 'analyzeDeduplication'>;
  readonly syncOptions?: Partial<ShellSyncAndProfileBridgeOptions>;
  readonly fieldRegistry: FieldRegistryContract<HTMLElement>;
  readonly stack: NavigationOverlayStack;
  readonly onBeforeExportBackup?: () => Promise<void>;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly isDisposed: () => boolean;
  readonly getDevMode: () => boolean;
  readonly setDevMode: (v: boolean) => void;
  readonly setZoomPrefs: (prefs: DeviceZoomPrefs) => void;
  readonly setCurrentTheme?: (theme: string) => void;
  readonly getReadOnly: () => boolean;
  readonly getIncludeTrashed: () => boolean;
  readonly getActiveCarnetId: () => UUIDv7 | null;
  readonly clearActiveCarnetId: () => void;
  readonly getActiveTableId: () => UUIDv7 | null;
  readonly getLastActiveSpace: () => CanonicalSpace | null;
  readonly getFiltersState: () => ViewFiltersState;
  readonly getProjectedOccurrences: () => Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  readonly onUserToggledToolbar: () => void;
  readonly onSyncSnapshot: () => void;
  readonly onActionBarStateChange: () => void;
  readonly onUndo: () => void;
  readonly onAfterRestore: () => Promise<void>;
  readonly onAfterSyncReload?: () => Promise<void>;
  readonly onHeaderToolbarAction?: (actionId: string) => void;
  readonly onRequestRefresh: () => Promise<void>;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
}

export interface BuiltShellChrome {
  readonly shellEl: HTMLElement;
  readonly mainViewportEl: HTMLElement;
  readonly banners: PermanentBannerStackController;
  readonly ownsBanners: boolean;
  readonly notifications: NotificationStackController;
  readonly syncBridge: ShellSyncAndProfileBridgeController;
  readonly bridge: ShellModalsBridgeController;
  readonly toolsBridge: CarnetToolsAndShareBridgeController;
  readonly viewHost: CarnetViewHostController;
  readonly menuDrawer: MainMenuDrawerController;
  readonly header: HeaderOptionM1Controller;
  readonly progressUi: ProgressFeedbackController;
  readonly actionBar: FixedContextActionBarController;
  readonly cleanups: Array<() => void>;
}

export function buildShellChrome(p: BuildShellChromeParams): BuiltShellChrome {
  const shellEl = mkEl(p.doc, 'div', 'cami-app-shell');
  const cleanups: Array<() => void> = [];
  let bridge: ShellModalsBridgeController | null = null;
  let menuDrawer: MainMenuDrawerController | null = null;
  let header: HeaderOptionM1Controller | null = null;
  let actionBar: FixedContextActionBarController | null = null;

  let banners: PermanentBannerStackController;
  let ownsBanners = false;
  if (p.bannersOverride) {
    banners = p.bannersOverride;
  } else {
    banners = createPermanentBannerStack({
      doc: p.doc,
      i18n: p.i18nSvc,
      isFormModalOpen: () => p.stack.hasOpenFormModal(),
      onViewOffer: () => {
        void bridge?.openDeviceModal();
      },
    });
    ownsBanners = true;
    banners.mount(shellEl);
  }

  const notifications = createNotificationStack({
    doc: p.doc,
    i18n: p.i18nSvc,
    now: p.nowFn,
    onAction: (actionId) => {
      if (actionId === 'undo') {
        p.onUndo();
      } else if (actionId.startsWith('open_conflict:')) {
        const recordId = actionId.slice('open_conflict:'.length);
        if (recordId) void p.uiActionBus.dispatchUiAction({ kind: 'open_record', recordId });
      }
    },
  });

  const syncBridge = createShellSyncAndProfileBridge({
    dataPort: p.dataPort,
    commandBus: p.commandBus,
    queryBus: p.queryBus,
    progressBus: p.progressBus,
    notificationStack: notifications,
    doc: p.doc,
    win: p.win,
    stack: p.stack,
    i18n: p.i18nSvc,
    now: p.nowFn,
    onReloadView: async () => {
      await (p.onAfterSyncReload ? p.onAfterSyncReload() : p.onRequestRefresh());
    },
    onOpenGlobalModal: async () => { await bridge?.openGlobalModal(); },
    onOpenBackupModal: () => { bridge?.openBackupModal(); },
    onApplyComfortPrefs: async (prefs) => {
      await applyAndPersistComfortDevicePrefs({
        prefs,
        doc: p.doc,
        dataPort: p.dataPort,
        userContext: p.userContext,
        bridge,
        header,
        actionBar,
        setZoomPrefs: p.setZoomPrefs,
        setCurrentTheme: (theme) => {
          p.setCurrentTheme?.(theme);
          menuDrawer?.setTheme(theme);
        },
      });
    },
    ...p.syncOptions,
  });

  const toolsBridge = createCarnetToolsAndShareBridge({
    doc: p.doc,
    win: p.win,
    commandBus: p.commandBus,
    queryBus: p.queryBus,
    uiActionBus: p.uiActionBus,
    progressBus: p.progressBus,
    userContext: p.userContext,
    entitlementGate: p.entitlementGate,
    stack: p.stack,
    i18nSvc: p.i18nSvc,
    getBridge: () => bridge,
    computeWorkerClient: p.computeWorkerClient,
    onRequestRefresh: p.onRequestRefresh,
    onNotifyInfo: (titleKey) => {
      notifications.push({
        id: `tools-${p.nowFn()}`,
        level: 'info',
        titleKey,
        persistent: false,
      });
    },
    onBlockedResult: p.pushBlockedResult,
    isDisposed: p.isDisposed,
  });

  bridge = createShellModalsBridge({
    dataPort: p.dataPort,
    commandBus: p.commandBus,
    queryBus: p.queryBus,
    uiActionBus: p.uiActionBus,
    progressBus: p.progressBus,
    userContext: p.userContext,
    entitlementGate: p.entitlementGate,
    crashGuard: p.crashGuard,
    syncBridge,
    notificationStack: notifications,
    getMenuDrawer: () => menuDrawer,
    getActiveCarnetId: p.getActiveCarnetId,
    onBeforeExportBackup: p.onBeforeExportBackup,
    appVersion: p.appVersion,
    schemaVersion: p.schemaVersion,
    doc: p.doc,
    win: p.win,
    stack: p.stack,
    urlApi: p.urlApi,
    i18n: p.i18nSvc,
    now: p.nowFn,
    onAfterRestore: p.onAfterRestore,
    onAfterProfileSaved: p.onAfterSyncReload,
    onReloadView: p.onRequestRefresh,
    onSettingsApplied: async (s) => {
      p.setDevMode(s.devMode);
      p.setZoomPrefs({ ...s.zoomPrefs });
      const activeTheme = getActiveTheme(p.doc);
      p.setCurrentTheme?.(activeTheme);
      menuDrawer?.setTheme(activeTheme);
      header?.update({
        buttonLabelMode: s.buttonLabelMode,
        showUnsecuredBadge: s.showUnsecuredBadge,
      });
      actionBar?.setLabelMode(s.buttonLabelMode);
      await p.onRequestRefresh();
    },
    onCarnetDeleted: async (deletedId) => {
      if (p.getActiveCarnetId() === deletedId) p.clearActiveCarnetId();
      await p.onRequestRefresh();
    },
    onCheckDuplicates: (carnetId) => {
      void toolsBridge.openDeduplicationAssistant(carnetId);
    },
  });

  const viewHost = createCarnetViewHost({
    dataPort: p.dataPort,
    commandBus: p.commandBus,
    queryBus: p.queryBus,
    uiActionBus: p.uiActionBus,
    progressBus: p.progressBus,
    userContext: p.userContext,
    fieldRegistry: p.fieldRegistry,
    stack: p.stack,
    i18nSvc: p.i18nSvc,
    nowFn: p.nowFn,
    getBridge: () => bridge,
    getToolsBridge: () => toolsBridge,
    onBlockedResult: p.pushBlockedResult,
    onSavedToast: p.pushUndoToast,
    onZoomPersisted: (prefs) => {
      p.setZoomPrefs({ ...prefs });
    },
    onRequestRefresh: p.onRequestRefresh,
    runInternalDispatch: p.runInternalDispatch,
  });

  menuDrawer = createMainMenuDrawer({
    appVersion: p.appVersion,
    currentDevMode: p.getDevMode(),
    activeTheme: getActiveTheme(p.doc),
    stack: p.stack,
    i18n: p.i18nSvc,
    doc: p.doc,
    now: p.nowFn,
    onOpenCarnets: () => {
      void p.uiActionBus.dispatchUiAction({ kind: 'open_home' });
    },
    onOpenModalGlobal: () => {
      void bridge?.openGlobalModal();
    },
    onOpenModalDevice: () => {
      void bridge?.openDeviceModal();
    },
    onOpenModalShared: () => {
      void bridge?.openSharedModal();
    },
    onOpenBackupZip: () => {
      bridge?.openBackupModal();
    },
    onToggleDevMode: (enabled) => {
      p.setDevMode(enabled);
      persistDevModeFlag({
        enabled,
        bridge,
        isDisposed: p.isDisposed,
        kvKey: DEVICE_SETTINGS_KV_KEY,
        setDeviceKv: (k, v) => p.dataPort.setDeviceKv(k, v),
        notify: (titleKey) => {
          notifications.push({
            id: `dev-${p.nowFn()}`,
            level: 'info',
            titleKey,
            persistent: false,
          });
        },
      });
    },
  });

  const initialHeaderSync = syncBridge.toHeaderProps();
  header = createHeaderOptionM1({
    activeCarnet: null,
    carnets: [],
    securityState: 'unsecured',
    authState: initialHeaderSync.authState,
    syncStatus: initialHeaderSync.syncStatus,
    appVersion: p.appVersion,
    stack: p.stack,
    i18n: p.i18nSvc,
    doc: p.doc,
    isSmallScreen: p.isSmallScreen,
    toolbarCollapsed: detectIsSmallViewport(p.isSmallScreen, p.win),
    onOpenMenu: () => menuDrawer?.open(),
    onAuthClick: () => syncBridge.handleHeaderAuthClick(),
    onReconnectDrive: () => { void syncBridge.handleHeaderReconnectDrive(); },
    onSyncBadgeClick: () => { void syncBridge.handleHeaderSyncBadgeClick(); },
    onSelectCarnet: (carnetId) => {
      void p.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId });
    },
    onCreateCarnet: () => {
      void bridge?.createQuickCarnet();
    },
    onOpenCarnetSettings: (carnetId) => {
      void bridge?.openCarnetModal(carnetId);
    },
    onConfigureSecurity: () => {
      void bridge?.openGlobalModal();
    },
    onOpenTrash: () => {
      void p.uiActionBus.dispatchUiAction({
        kind: 'apply_filters',
        includeTrashed: !p.getIncludeTrashed(),
      });
    },
    onToggleToolbar: p.onUserToggledToolbar,
    onReorderToolbarActions: (nextOrder) => {
      persistToolbarActionOrder({
        nextOrder,
        userContext: p.userContext,
        queryBus: p.queryBus,
        commandBus: p.commandBus,
        getHeader: () => header,
        isDisposed: p.isDisposed,
        pushBlockedResult: p.pushBlockedResult,
      });
    },
    onToolbarAction: (actionId) => {
      const space = p.getLastActiveSpace();
      if (actionId === 'new_element' && !p.getReadOnly() && space) {
        void p.queryBus.queryRecords({
          ownerCarnetId: space.id,
          kind: p.getActiveTableId() ? `tbl_${p.getActiveTableId()}` : undefined,
          includeArchived: false,
          includeTrashed: false,
          limit: 80,
          offset: 0,
        }).then(async (pageRes) => {
          if (p.isDisposed()) return;
          const { buildInheritedCategoryFilterMap } = await import('./carnetEditorToolsHelpers.ts');
          if (p.isDisposed()) return;
          const items = pageRes.page.items;
          const filtersState = p.getFiltersState();
          viewHost.openEditorModal({
            doc: p.doc,
            mode: 'create',
            space,
            activeTableId: p.getActiveTableId(),
            readOnly: false,
            inheritedCategoryIdsByFacet: buildInheritedCategoryFilterMap(space, filtersState.categoryFilter),
            parentCandidates: items.map((r) => ({ id: r.id, title: r.title })),
            onEvaluateCapacity: buildCapacityEvaluator(space, items, p.i18nSvc),
          });
        });
      } else if (actionId === 'quick_voice' && !p.getReadOnly() && !p.getIncludeTrashed() && space) {
        const triggerEl = header?.element.querySelector('[data-action-id="quick_voice"]') as HTMLElement | null;
        void import('./quickVoiceCreate.ts').then(({ startQuickVoiceCreate }) => {
          if (p.isDisposed()) return;
          return startQuickVoiceCreate({
            win: p.win,
            doc: p.doc,
            stack: p.stack,
            i18nService: p.i18nSvc,
            triggerEl,
            onNotifyError: (reasonKey) => {
              notifications.push({
                id: `voice-err-${p.nowFn()}`,
                level: 'blocked',
                titleKey: reasonKey,
                persistent: false,
              });
            },
            onCreateNouveau: async (title) => {
              const clean = title.trim();
              if (!clean) return false;
              const { buildQuickCreateCanonicalRecord } = await import('./carnetEditorToolsHelpers.ts');
              const rec = buildQuickCreateCanonicalRecord({
                space,
                activeTableId: p.getActiveTableId(),
                title: clean,
                statusCode: 'nouveau',
                actorId: p.userContext.getActiveUser()?.userId ?? null,
                timestampMs: p.nowFn(),
                categoryFilter: p.getFiltersState().categoryFilter,
                applyPrefillAndFilter: true,
              });
              const out = await p.runInternalDispatch(() => p.commandBus.dispatch({
                kind: 'record.create',
                targetCarnetId: space.id,
                record: rec,
              }));
              if (!out.ok) {
                p.pushBlockedResult(out);
                return false;
              }
              p.pushUndoToast('workspace.element_created');
              void p.onRequestRefresh();
              return true;
            },
          });
        }).catch(() => {
          /* ignore lazy voice chunk abort */
        });
      } else if (
        actionId === 'display_filters' ||
        actionId === 'sort_order' ||
        actionId === 'quick_zoom'
      ) {
        viewHost.openFiltersPanel();
      } else if (actionId === 'tools') {
        const triggerEl = (
          header?.element.querySelector('[data-action-id="tools"]') ??
          p.doc.activeElement
        ) as HTMLElement | null;
        toolsBridge.openToolsMenu(triggerEl, {
          carnetId: p.getActiveCarnetId(),
          readOnly: p.getReadOnly(),
        });
      } else if (actionId === 'rename_carnet' && space && !p.getReadOnly()) {
        void bridge?.openCarnetModal(space.id);
      } else if (actionId === 'save_now') {
        if (syncBridge.getHeaderSnapshot().syncTransport === 'none') {
          notifications.push({
            id: `save-${p.nowFn()}`,
            level: 'info',
            titleKey: 'nav.save_now_done',
            persistent: false,
          });
        } else {
          void syncBridge.runSyncNow({ manual: true });
        }
      } else if (actionId === 'print') {
        p.win?.print?.();
      } else if (actionId === 'vault_lock') {
        void bridge?.openGlobalModal();
      } else {
        p.onHeaderToolbarAction?.(actionId);
      }
    },
  });
  header.mount(shellEl);
  cleanups.push(syncBridge.subscribe(() => {
    header?.update(syncBridge.toHeaderProps());
  }));

  const progressUi = createProgressFeedback({
    doc: p.doc,
    win: p.win,
    i18n: p.i18nSvc,
    now: p.nowFn,
  });
  progressUi.mount(shellEl);
  cleanups.push(progressUi.attachBus(p.progressBus));
  if (p.dataPort.onProgress) {
    const sub = p.dataPort.onProgress;
    cleanups.push(bridgeWorkerProgress(p.progressBus, (l) => sub.call(p.dataPort, l)));
  }

  const barSlot = mkEl(p.doc, 'div', 'cami-action-bar-slot');
  shellEl.appendChild(barSlot);
  const barActions = createOperationalBarActions(p.i18nSvc);
  actionBar = createFixedContextActionBar({
    state: { activeRecordId: null, expandedIds: new Set(), selectedIds: new Set() },
    readOnly: p.getReadOnly(),
    individualActions: barActions.individualActions,
    batchActions: barActions.batchActions,
    i18nService: p.i18nSvc,
    doc: p.doc,
    onStateChange: () => {
      p.onSyncSnapshot();
      p.onActionBarStateChange();
    },
    onAction: (actionId, barState) => {
      const carnetId = p.getActiveCarnetId();
      const space = p.getLastActiveSpace();
      if (!carnetId || !space) return;
      const projectedOccurrences = p.getProjectedOccurrences();
      if (actionId === 'share') {
        const rawIds = barState.activeRecordId
          ? [barState.activeRecordId]
          : Array.from(barState.selectedIds);
        const targetIds = Array.from(
          new Set(
            rawIds.map((id) => {
              const meta = projectedOccurrences[id];
              return meta?.isVirtualOccurrence ? meta.seriesRecordId : id;
            })
          )
        );
        if (targetIds.length === 0) return;
        void Promise.all(targetIds.map((id) => p.queryBus.getRecord(id))).then((loaded) => {
          if (p.isDisposed()) return;
          const records = loaded.filter((rec): rec is CanonicalRecord => rec !== null);
          if (records.length > 0) {
            toolsBridge.openShareForRecords(records, space);
          }
        });
        return;
      }
      executeActionBarCommand({
        doc: p.doc,
        activeCarnetId: carnetId,
        activeTableId: p.getActiveTableId(),
        space,
        readOnly: p.getReadOnly(),
        actionId,
        barState,
        actionBar,
        viewHost,
        commandBus: p.commandBus,
        queryBus: p.queryBus,
        userContext: p.userContext,
        stack: p.stack,
        filters: p.getFiltersState(),
        projectedOccurrences,
        i18nSvc: p.i18nSvc,
        nowFn: p.nowFn,
        isDisposed: p.isDisposed,
        runInternalDispatch: p.runInternalDispatch,
        pushBlockedResult: p.pushBlockedResult,
        pushUndoToast: p.pushUndoToast,
        requestRefresh: p.onRequestRefresh,
      });
    },
  });
  actionBar.mount(barSlot);

  const mainViewportEl = mkEl(p.doc, 'main', 'cami-viewport-main');
  shellEl.appendChild(mainViewportEl);
  notifications.mount(shellEl);
  p.container.appendChild(shellEl);

  return {
    shellEl,
    mainViewportEl,
    banners,
    ownsBanners,
    notifications,
    syncBridge,
    bridge,
    toolsBridge,
    viewHost,
    menuDrawer,
    header,
    progressUi,
    actionBar,
    cleanups,
  };
}

export function disposeShellChrome(chrome: {
  readonly actionBar: FixedContextActionBarController | null;
  readonly notifications: NotificationStackController | null;
  readonly progressUi: ProgressFeedbackController | null;
  readonly header: HeaderOptionM1Controller | null;
  readonly banners: PermanentBannerStackController | null;
  readonly ownsBanners: boolean;
  readonly menuDrawer: MainMenuDrawerController | null;
  readonly syncBridge?: ShellSyncAndProfileBridgeController | null;
  readonly bridge: ShellModalsBridgeController | null;
  readonly toolsBridge?: CarnetToolsAndShareBridgeController | null;
  readonly shellEl: HTMLElement | null;
}): void {
  chrome.toolsBridge?.dispose();
  chrome.actionBar?.unmount();
  chrome.notifications?.unmount();
  chrome.progressUi?.unmount();
  chrome.header?.unmount();
  if (chrome.ownsBanners) chrome.banners?.unmount();
  chrome.menuDrawer?.dispose();
  chrome.syncBridge?.dispose();
  chrome.bridge?.dispose();
  if (chrome.shellEl?.parentNode) chrome.shellEl.parentNode.removeChild(chrome.shellEl);
}
