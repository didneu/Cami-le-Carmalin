/**
 * @file src/renderer/carnetToolsAndShareBridge.ts
 * @description Pont applicatif `Outils` (popover clavier Échap + retour focus),
 *   assistant de dédoublonnage (`import()` paresseux `'deduplication'` + `unmount()`),
 *   partage multi-canaux (`ShareChannelsPanel` + `ShareChannelAdapter`) et préférences
 *   entités/cartes Modale 2 (`mapProvider`, heuristique). Zéro import statique `src/briques/`.
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { BriqueMountContext, BriquePlugin } from '../contracts/plugins.ts';
import type { MapProviderId } from '../contracts/shareAndEntities.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { ComputeWorkerClient } from '../compute/computeWorkerClient.ts';
import type { ShareNavigatorLike } from '../compute/shareChannels.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import { isSpaceVaultEncrypted, type QueryBus, type UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { mkEl } from '../ui-kit/domUtils.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack, OverlayCloseReason } from '../ui-kit/modalStack.ts';
import type { ShareChannelsPanelController } from '../ui-kit/shareChannelsPanel.ts';
import { getRegisteredBriquePluginLoader, type BriquePluginLoader } from './carnetViewHost.ts';
import { extractEnabledModules } from './rendererHelpers.ts';
import {
  isCarnetSpaceReadOnly,
  type ShellModalsBridgeController,
} from './shellModalsBridge.ts';

const TOOLS_POPOVER_ID = 'cami-tools-menu-popover';
const DEDUP_MODAL_ID = 'cami-modal-deduplication-assistant';
const DEDUP_PAGE_LIMIT = 80;
const MAX_DEDUP_PAGES = 100;

export interface EntityDevicePreferences {
  readonly mapProvider: MapProviderId;
  readonly interactiveEntitiesHeuristicEnabled: boolean;
}

export interface ToolsMenuContext {
  readonly carnetId: UUIDv7 | null;
  readonly readOnly?: boolean;
}

export interface CarnetToolsAndShareBridgeOptions {
  readonly doc: Document;
  readonly win?: Window;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly uiActionBus: UiActionBus;
  readonly progressBus: ProgressBus;
  readonly userContext: UserContext;
  readonly entitlementGate: EntitlementGate;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly getBridge: () => ShellModalsBridgeController | null;
  readonly getBriqueLoader?: (briqueId: string) => BriquePluginLoader | undefined;
  readonly computeWorkerClient?: Pick<ComputeWorkerClient, 'analyzeDeduplication'>;
  readonly shareNavigator?: ShareNavigatorLike | null;
  readonly onRequestRefresh?: () => void | Promise<void>;
  readonly onNotifyInfo?: (titleKey: string) => void;
  readonly onBlockedResult?: (res: CommandExecutionResult) => void;
  readonly isDisposed?: () => boolean;
}

export interface CarnetToolsAndShareBridgeController {
  openToolsMenu(anchorEl: HTMLElement | null, ctx?: ToolsMenuContext): void;
  closeToolsMenu(): void;
  openDeduplicationAssistant(carnetId: UUIDv7): Promise<ModalController | null>;
  openShareForRecords(
    records: readonly CanonicalRecord[],
    space: CanonicalSpace | null
  ): Promise<ShareChannelsPanelController | null>;
  readEntityDevicePreferences(): Promise<EntityDevicePreferences>;
  dispose(): void;
}

function isVaultScopedShare(
  records: readonly CanonicalRecord[],
  space: CanonicalSpace | null
): boolean {
  if (isSpaceVaultEncrypted(space)) {
    return true;
  }
  return records.some((rec) => typeof rec.vaultScope === 'string' && rec.vaultScope.trim().length > 0);
}

function safeUnmountBrique(plugin: BriquePlugin<HTMLElement>, container: HTMLElement): void {
  try {
    const unmountFn = plugin.unmount as (target?: HTMLElement) => void | Promise<void>;
    void unmountFn(container);
  } catch {
    /* ignore plugin teardown error */
  }
}

async function loadAllCarnetRecords(
  queryBus: QueryBus,
  carnetId: UUIDv7,
  signal: AbortSignal
): Promise<CanonicalRecord[]> {
  const all: CanonicalRecord[] = [];
  const seen = new Set<string>();
  let offset = 0;

  for (let pageIndex = 0; pageIndex < MAX_DEDUP_PAGES; pageIndex += 1) {
    if (signal.aborted) break;
    const res = await queryBus.queryRecords({
      ownerCarnetId: carnetId,
      includeArchived: true,
      includeTrashed: false,
      limit: DEDUP_PAGE_LIMIT,
      offset,
    });
    const items = res.page.items;
    if (items.length === 0) break;

    let added = 0;
    for (const item of items) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        all.push(item);
        added += 1;
      }
    }

    if (added === 0 || items.length < DEDUP_PAGE_LIMIT || all.length >= res.page.totalCount) {
      break;
    }
    offset += items.length;
  }

  return all;
}

function resolveShareNavigator(
  override: ShareNavigatorLike | null | undefined,
  win?: Window
): ShareNavigatorLike | null | undefined {
  if (override !== undefined) return override;
  if (win && typeof win.navigator !== 'undefined') {
    return win.navigator as unknown as ShareNavigatorLike;
  }
  return undefined;
}

export function createCarnetToolsAndShareBridge(
  options: CarnetToolsAndShareBridgeOptions
): CarnetToolsAndShareBridgeController {
  const { doc, i18nSvc, stack } = options;
  let disposed = false;
  let toolsPopoverOpen = false;
  let toolsPopoverEl: HTMLElement | null = null;
  let toolsPopoverBtns: ButtonController[] = [];
  let toolsPopoverCleanups: Array<() => void> = [];
  let activeDedupModal: ModalController | null = null;
  const activeSharePanels = new Set<ShareChannelsPanelController>();

  const isInactive = (): boolean => disposed || options.isDisposed?.() === true;

  function closeToolsMenuInternal(reason: OverlayCloseReason): void {
    if (!toolsPopoverOpen) return;
    toolsPopoverOpen = false;

    for (const btn of toolsPopoverBtns) {
      btn.unmount();
    }
    toolsPopoverBtns = [];

    for (const cleanup of toolsPopoverCleanups.splice(0)) {
      cleanup();
    }

    if (toolsPopoverEl?.parentNode) {
      toolsPopoverEl.parentNode.removeChild(toolsPopoverEl);
    }
    toolsPopoverEl = null;

    stack.pop(TOOLS_POPOVER_ID, reason);
  }

  function closeToolsMenu(): void {
    closeToolsMenuInternal('programmatic');
  }

  function openToolsMenu(anchorEl: HTMLElement | null, ctx: ToolsMenuContext = { carnetId: null }): void {
    if (isInactive()) return;
    if (toolsPopoverOpen) {
      closeToolsMenuInternal('programmatic');
      return;
    }

    const backdrop = mkEl(doc, 'div', 'cami-popover-backdrop');
    backdrop.setAttribute('data-popover-id', TOOLS_POPOVER_ID);
    backdrop.setAttribute('data-tools-popover', 'true');

    const panel = mkEl(doc, 'div', 'cami-popover-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', i18nSvc.t('tools.menu_title'));
    panel.setAttribute('data-tools-menu', 'true');

    panel.appendChild(mkEl(doc, 'strong', 'cami-security-panel-title', i18nSvc.t('tools.menu_title')));

    const listEl = mkEl(doc, 'div', 'cami-carnet-actions-tab');

    if (ctx.carnetId) {
      const targetCarnetId = ctx.carnetId;
      const dedupBtn = createButton({
        label: i18nSvc.t('tools.check_duplicates'),
        variant: 'neutral',
        labelMode: 'icon_text',
        doc,
        onClick: () => {
          closeToolsMenuInternal('programmatic');
          void openDeduplicationAssistant(targetCarnetId);
        },
      });
      dedupBtn.element.setAttribute('data-tools-action', 'check-duplicates');
      dedupBtn.mount(listEl);
      toolsPopoverBtns.push(dedupBtn);
    }

    const deviceBtn = createButton({
      label: i18nSvc.t('tools.device_settings'),
      variant: 'neutral',
      labelMode: 'icon_text',
      doc,
      onClick: () => {
        closeToolsMenuInternal('programmatic');
        void options.getBridge()?.openDeviceModal();
      },
    });
    deviceBtn.element.setAttribute('data-tools-action', 'device-settings');
    deviceBtn.mount(listEl);
    toolsPopoverBtns.push(deviceBtn);

    panel.appendChild(listEl);
    backdrop.appendChild(panel);

    let pointerDownSeen = false;
    let pointerDownOnBackdrop = false;
    const onBackdropPointerDown = (ev: Event): void => {
      pointerDownSeen = true;
      pointerDownOnBackdrop = ev.target === backdrop;
    };
    const onBackdropClick = (ev: Event): void => {
      const startedInside = pointerDownSeen && !pointerDownOnBackdrop;
      pointerDownSeen = false;
      pointerDownOnBackdrop = false;
      if (ev.target === backdrop && !startedInside) {
        closeToolsMenuInternal('backdrop');
      }
    };
    backdrop.addEventListener('pointerdown', onBackdropPointerDown);
    backdrop.addEventListener('mousedown', onBackdropPointerDown);
    backdrop.addEventListener('click', onBackdropClick);
    toolsPopoverCleanups.push(() => {
      backdrop.removeEventListener('pointerdown', onBackdropPointerDown);
      backdrop.removeEventListener('mousedown', onBackdropPointerDown);
      backdrop.removeEventListener('click', onBackdropClick);
    });

    doc.body.appendChild(backdrop);
    toolsPopoverEl = backdrop;
    toolsPopoverOpen = true;

    stack.push({
      id: TOOLS_POPOVER_ID,
      kind: 'popover',
      container: backdrop,
      restoreFocusTo: anchorEl,
      onRequestClose: (reason) => {
        closeToolsMenuInternal(reason);
      },
    });
  }

  async function openDeduplicationAssistant(carnetId: UUIDv7): Promise<ModalController | null> {
    if (isInactive()) return null;

    if (activeDedupModal) {
      const prev = activeDedupModal;
      activeDedupModal = null;
      await prev.close('programmatic');
    }

    const space = await options.queryBus.getSpace(carnetId);
    if (!space || space.kind !== 'carnet' || isInactive()) {
      return null;
    }

    const lookup = options.getBriqueLoader ?? getRegisteredBriquePluginLoader;
    const loader = lookup('deduplication');
    if (!loader) {
      return null;
    }

    const { createModal } = await import('../ui-kit/modal.ts');
    if (isInactive()) {
      return null;
    }

    const readOnly = isCarnetSpaceReadOnly(space, options.userContext, options.entitlementGate);
    const abortController = new AbortController();
    const hostEl = mkEl(doc, 'div', 'cami-modal-form');
    hostEl.setAttribute('data-dedup-modal-host', 'true');

    const footerEl = mkEl(doc, 'div', 'cami-modal-actions');
    let mountedPlugin: BriquePlugin<HTMLElement> | null = null;
    let cleanedUp = false;

    const closeBtn = createButton({
      label: i18nSvc.t('action.close'),
      variant: 'neutral',
      doc,
      onClick: () => {
        void modal.close('close_button');
      },
    });
    closeBtn.element.setAttribute('data-action', 'close-dedup-modal');
    closeBtn.mount(footerEl);

    const cleanupModal = (): void => {
      if (cleanedUp) return;
      cleanedUp = true;
      abortController.abort();
      if (mountedPlugin) {
        const pluginRef = mountedPlugin;
        mountedPlugin = null;
        safeUnmountBrique(pluginRef, hostEl);
      }
      closeBtn.unmount();
      if (activeDedupModal === modal) {
        activeDedupModal = null;
      }
    };

    const modal = createModal({
      id: DEDUP_MODAL_ID,
      title: i18nSvc.t('dedup.panel_title'),
      scopeBadge: { scope: 'carnet', carnetName: space.name },
      content: hostEl,
      footer: footerEl,
      isFormModal: false,
      doc,
      stack,
      onClose: () => {
        cleanupModal();
      },
    });

    activeDedupModal = modal;
    modal.open();

    const [plugin, records] = await Promise.all([
      loader(),
      loadAllCarnetRecords(options.queryBus, space.id, abortController.signal),
    ]);

    if (abortController.signal.aborted || isInactive() || !modal.isOpen()) {
      safeUnmountBrique(plugin, hostEl);
      return null;
    }

    mountedPlugin = plugin;
    const mountCtx = {
      carnetId: space.id,
      space,
      container: hostEl,
      readOnly,
      enabledModules: extractEnabledModules(space),
      commandBus: options.commandBus,
      progressBus: options.progressBus,
      queryBus: options.queryBus,
      uiActionBus: options.uiActionBus,
      signal: abortController.signal,
      records,
      computeWorkerClient: options.computeWorkerClient,
      doc,
      i18n: i18nSvc,
      onActionComplete: (res: CommandExecutionResult, action: string) => {
        if (!res.ok) {
          options.onBlockedResult?.(res);
          return;
        }
        if (action === 'merge_a' || action === 'batch_merge') {
          options.onNotifyInfo?.('dedup.merge_done');
        } else if (action === 'keep_a' || action === 'keep_b') {
          options.onNotifyInfo?.('dedup.keep_done');
        } else if (action === 'keep_both') {
          options.onNotifyInfo?.('dedup.dismiss_done');
        } else if (action === 'link') {
          options.onNotifyInfo?.('dedup.link_done');
        }
        void options.onRequestRefresh?.();
      },
    } as unknown as BriqueMountContext<HTMLElement>;

    await plugin.mount(mountCtx);
    return modal;
  }

  async function openShareForRecords(
    records: readonly CanonicalRecord[],
    space: CanonicalSpace | null
  ): Promise<ShareChannelsPanelController | null> {
    if (isInactive()) return null;
    const [{ createShareChannelsPanel }, { createShareChannelAdapter, formatRecordsForShare }] = await Promise.all([
      import('../ui-kit/shareChannelsPanel.ts'),
      import('../compute/shareChannels.ts'),
    ]);
    if (isInactive()) return null;
    const adapter = createShareChannelAdapter(resolveShareNavigator(options.shareNavigator, options.win));
    const isVaultScoped = isVaultScopedShare(records, space);
    const subject = records.length === 1 ? records[0].title : space?.name;

    const panel = createShareChannelsPanel({
      adapter,
      isVaultScoped,
      title: i18nSvc.t('share.panel_title'),
      subject,
      formatText: (shareOpts) => formatRecordsForShare(records, shareOpts),
      doc,
      stack,
      i18n: i18nSvc,
      onClose: () => {
        activeSharePanels.delete(panel);
      },
    });

    activeSharePanels.add(panel);
    panel.open();
    return panel;
  }

  async function readEntityDevicePreferences(): Promise<EntityDevicePreferences> {
    const bridge = options.getBridge();
    if (!bridge) {
      return {
        mapProvider: 'openstreetmap',
        interactiveEntitiesHeuristicEnabled: true,
      };
    }
    const settings = await bridge.readDeviceSettings();
    return {
      mapProvider: settings.mapProvider ?? 'openstreetmap',
      interactiveEntitiesHeuristicEnabled: settings.interactiveEntitiesHeuristicEnabled ?? true,
    };
  }

  function dispose(): void {
    disposed = true;
    closeToolsMenuInternal('programmatic');
    if (activeDedupModal) {
      const dedupRef = activeDedupModal;
      activeDedupModal = null;
      void dedupRef.close('programmatic');
    }
    for (const panel of Array.from(activeSharePanels)) {
      void panel.close('programmatic');
    }
    activeSharePanels.clear();
  }

  return {
    openToolsMenu,
    closeToolsMenu,
    openDeduplicationAssistant,
    openShareForRecords,
    readEntityDevicePreferences,
    dispose,
  };
}
