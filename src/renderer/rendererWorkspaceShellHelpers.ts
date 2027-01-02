/**
 * @file src/renderer/rendererWorkspaceShellHelpers.ts
 * @description Helpers de cycle de coquille persistante et de rendu fallback non-plugin
 *   extraits de `rendererWorkspaceCycle.ts` (scission préventive `<= 22 Ko`, strict DAG `renderer`).
 */

import type { CarnetToneId, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { FieldRegistryContract, ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalSpace, DeviceZoomPrefs } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import type { PermanentBannerStackController } from '../ui-kit/bannersAndOpfsScreens.ts';
import type { FirstRunProfileDraft } from '../ui-kit/firstRunScreen.ts';
import type { HeaderOptionM1Controller } from '../ui-kit/headerOptionM1.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { ViewFiltersState } from '../ui-kit/viewFiltersStateHelpers.ts';
import {
  extractEnabledModules,
  type CarnetViewHostController,
  type ViewPluginLoader,
} from './carnetViewHost.ts';
import { extractCarnetCatalogs, readNonEmptyStr } from './rendererHelpers.ts';
import { loadWorkspaceCountsAndKeys } from './rendererWorkspaceCycleHelpers.ts';
import {
  loadAndRenderRecordsBody,
  type RenderedRecordsBodyHandle,
} from './workspaceRecordsList.ts';
import {
  createPersistentWorkspaceShell,
  type PersistentWorkspaceShellHandle,
} from './workspaceViewBuilder.ts';
import type { PwaInstallBridge } from './rendererPreferences.ts';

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
  readonly pushInfo?: (titleKey: string) => void;
  readonly onFirstRunCreate: (draft?: FirstRunProfileDraft) => Promise<void>;
  readonly onCreateCarnet?: () => void;
  readonly onOpenCarnetSettings?: (carnetId: UUIDv7) => void;
  readonly onRestoreOrSync?: () => void;
  readonly onOpenBackupModal: () => void;
  readonly pwaInstall?: PwaInstallBridge;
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
  mountFirstRun(): Promise<void>;
  mountCarnetsHub(carnets: readonly CanonicalSpace[], activeCarnetId: UUIDv7 | null): Promise<void>;
  renderWorkspace(
    carnets: readonly CanonicalSpace[],
    activeSpace: CanonicalSpace,
    seq: number
  ): Promise<void>;
}

export interface EnsureWorkspaceShellParams {
  readonly doc: Document;
  readonly win?: Window;
  readonly mainViewportEl: HTMLElement;
  readonly viewHost: CarnetViewHostController;
  readonly currentShell: PersistentWorkspaceShellHandle | null;
  readonly activeSpace: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly readOnly: boolean;
  readonly isPluginView: boolean;
  readonly isSmallScreen?: boolean;
  readonly searchQuery: string;
  readonly hasFilters: boolean;
  readonly filtersState: ViewFiltersState;
  readonly zoomPrefs: DeviceZoomPrefs;
  readonly commandBus: CommandBus;
  readonly uiActionBus: UiActionBus;
  readonly userContext: UserContext;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly teardownContent: () => void;
  readonly applySearchFromInput: (q: string) => void;
  readonly applyFiltersFromPanel: (next: ViewFiltersState) => void;
  readonly getFiltersState: () => ViewFiltersState;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
  readonly onRequestRefresh: () => Promise<void>;
}

/** Réutilise ou recrée la coquille persistante du Carnet actif et synchronise son panneau filtres. */
export function ensurePersistentWorkspaceShell(
  p: EnsureWorkspaceShellParams
): PersistentWorkspaceShellHandle {
  const toneId = readNonEmptyStr(p.activeSpace.payload?.toneId, '1') as CarnetToneId;
  const desiredKey =
    `${p.activeSpace.id}|${p.activeTableId ?? ''}|${p.readOnly ? '1' : '0'}|${p.isPluginView ? 'p' : 'd'}`;

  if (p.currentShell && p.currentShell.key === desiredKey) {
    p.currentShell.updateHeader({
      name: p.activeSpace.name,
      toneId,
      searchQuery: p.searchQuery,
      hasFilters: p.hasFilters,
    });
    p.viewHost.syncFiltersPanel(
      p.filtersState,
      extractEnabledModules(p.activeSpace),
      extractCarnetCatalogs(p.activeSpace, p.i18nSvc).categoryOptions,
      p.activeSpace
    );
    return p.currentShell;
  }

  p.teardownContent();
  const nextShell = createPersistentWorkspaceShell({
    doc: p.doc,
    i18nSvc: p.i18nSvc,
    space: p.activeSpace,
    readOnly: p.readOnly,
    isPluginView: p.isPluginView,
    initialSearchQuery: p.searchQuery,
    initialHasFilters: p.hasFilters,
    activeTableId: p.activeTableId,
    getActorUserId: () => p.userContext.getActiveUser()?.userId ?? null,
    nowFn: p.nowFn,
    onSearchChange: (q) => {
      p.applySearchFromInput(q);
      p.viewHost.syncFiltersPanel(p.getFiltersState());
      void p.onRequestRefresh();
    },
    onResetFilters: () => {
      void p.uiActionBus.dispatchUiAction({ kind: 'reset_filters' });
    },
    onQuickCreate: async (record, idempotencyToken) => {
      const res = await p.runInternalDispatch(() => p.commandBus.dispatch({
        kind: 'record.create',
        targetCarnetId: p.activeSpace.id,
        record,
        idempotencyToken,
      }));
      if (!res.ok) {
        p.pushBlockedResult(res);
        return false;
      }
      p.pushUndoToast('workspace.element_created');
      await p.onRequestRefresh();
      return true;
    },
  });
  p.mainViewportEl.appendChild(nextShell.element);
  p.viewHost.mountFiltersPanel({
    doc: p.doc,
    win: p.win,
    slotEl: nextShell.filtersSlotEl,
    space: p.activeSpace,
    initialFilters: p.filtersState,
    initialZoomPrefs: p.zoomPrefs,
    isSmallScreen: p.isSmallScreen,
    hideFiltersTrigger: true,
    onApplyFilters: (next) => {
      p.applyFiltersFromPanel(next);
      void p.onRequestRefresh();
    },
  });
  return nextShell;
}

export interface RenderFallbackRecordsBodyParams {
  readonly doc: Document;
  readonly shell: PersistentWorkspaceShellHandle;
  readonly activeSpace: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly readOnly: boolean;
  readonly searchQuery: string;
  readonly statusFilter: readonly SystemStatusCode[];
  readonly filtersState: ViewFiltersState;
  readonly includeArchived: boolean;
  readonly includeTrashed: boolean;
  readonly offset: number;
  readonly pageLimit: number;
  readonly requestSeq: number;
  readonly isStale: () => boolean;
  readonly isRenderCancelled: () => boolean;
  readonly queryBus: QueryBus;
  readonly commandBus: CommandBus;
  readonly uiActionBus: UiActionBus;
  readonly header: HeaderOptionM1Controller | null;
  readonly actionBar: FixedContextActionBarController | null;
  readonly fieldRegistry: FieldRegistryContract<HTMLElement>;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly setTotalCount: (n: number) => void;
  readonly setOffset: (n: number) => void;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
  readonly onSyncSnapshot: () => void;
  readonly onRequestRefresh: () => Promise<void>;
}

/** Charge et rend le corps fallback non-plugin (`loadAndRenderRecordsBody`) avec mise à jour des compteurs. */
export async function renderFallbackWorkspaceRecordsBody(
  p: RenderFallbackRecordsBodyParams
): Promise<RenderedRecordsBodyHandle | null> {
  const loaded = await loadAndRenderRecordsBody({
    doc: p.doc,
    hostEl: p.shell.bodyHostEl,
    space: p.activeSpace,
    activeTableId: p.activeTableId,
    readOnly: p.readOnly,
    searchQuery: p.searchQuery,
    statusFilter: p.statusFilter,
    filtersState: p.filtersState,
    includeArchived: p.includeArchived,
    includeTrashed: p.includeTrashed,
    offset: p.offset,
    pageLimit: p.pageLimit,
    requestSeq: p.requestSeq,
    isStale: p.isStale,
    queryBus: p.queryBus,
    commandBus: p.commandBus,
    uiActionBus: p.uiActionBus,
    actionBar: p.actionBar,
    fieldRegistry: p.fieldRegistry,
    i18nSvc: p.i18nSvc,
    nowFn: p.nowFn,
    runInternalDispatch: p.runInternalDispatch,
    pushBlockedResult: p.pushBlockedResult,
    pushUndoToast: p.pushUndoToast,
    onSyncSnapshot: p.onSyncSnapshot,
    onFocusQuickCreate: () => p.shell.focusQuickCreate(),
    onPageChange: (nextOffset) => {
      p.setOffset(nextOffset);
      void p.onRequestRefresh();
    },
    onRequestRefresh: p.onRequestRefresh,
  });
  if (!loaded || p.isRenderCancelled()) return null;

  const fallbackCounts = await loadWorkspaceCountsAndKeys({
    queryBus: p.queryBus,
    activeSpace: p.activeSpace,
    activeTableId: p.activeTableId,
    includeTrashed: p.includeTrashed,
    explicitStatusFilter: p.statusFilter,
    filters: p.filtersState,
    pageTotalCount: loaded.totalCount,
  });
  if (p.isRenderCancelled()) return null;

  p.setTotalCount(loaded.totalCount);
  const headerTotalCount = p.includeTrashed ? fallbackCounts.activeCarnetCount : loaded.totalCount;
  p.header?.update({
    trashCount: fallbackCounts.trashCount,
    totalElementsCount: headerTotalCount,
    totalElementsTitle: p.i18nSvc.t('nav.header_total_elements_title', {
      count: headerTotalCount,
    }),
  });
  return loaded.handle;
}
