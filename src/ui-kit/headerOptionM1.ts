/**
 * @file src/ui-kit/headerOptionM1.ts
 * @description En-tête adaptatif `Option M1` (<= 420 lignes, REGLES_UI_UX.md §5.1) :
 *   1 ligne PC / <= 2 lignes smartphone, Logo `#brand-logo`, Menu `☰`, Cartouche `5A`
 *   (`data-carnet-tone`, liste plate <= 3 Carnets ou sections pliables `A1`/`B1`),
 *   mention `Lecture seule`, badge partage masqué en solo, pastille `Option H1` 4 états,
 *   découplage `#btn-header-auth` (+ `Reconnecter Drive`) / `#header-sync-badge`,
 *   barre d'outils repliable avec débordement `…` sans mutation de `menuPrefs` et `.trash-icon-svg`.
 */
import type { ButtonLabelMode, CarnetToneId, CarnetVisibility, HeaderSecurityState } from '../contracts/core.ts';
import type { UserMenuPreferences } from '../contracts/extensibility.ts';
import type { DeltaSyncStatus, I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createBrandLogoSvg, createIconSvg } from '../theme/icons.ts';
import { createButton, type ButtonController, type ButtonVariant } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import { navigationOverlayStack, type NavigationOverlayStack, type OverlayCloseReason } from './modalStack.ts';

export interface HeaderCarnetSummary {
  readonly id: string; readonly name: string; readonly iconId: string; readonly toneId: CarnetToneId;
  readonly categoryId?: string | null; readonly categoryLabel?: string | null;
  readonly readOnly?: boolean; readonly visibility?: CarnetVisibility;
}
export interface HeaderAuthState { readonly isAuthenticated: boolean; readonly label?: string; }
export interface HeaderToolbarAction {
  readonly id: string; readonly label: string; readonly iconId?: string; readonly trashIcon?: boolean;
  readonly variant?: ButtonVariant; readonly requiresWrite?: boolean; readonly essential?: boolean;
  readonly counter?: number; readonly onClick?: () => void;
}
export interface HeaderOptionM1Props {
  readonly activeCarnet: HeaderCarnetSummary | null; readonly carnets: readonly HeaderCarnetSummary[];
  readonly multiUserEnabled?: boolean; readonly canCreateCarnet?: boolean;
  readonly securityState: HeaderSecurityState; readonly showUnsecuredBadge?: boolean; readonly canLockNow?: boolean;
  readonly authState?: HeaderAuthState; readonly syncStatus?: DeltaSyncStatus;
  readonly toolbarActions?: readonly HeaderToolbarAction[]; readonly showToolbar?: boolean;
  readonly toolbarCollapsed?: boolean; readonly trashCount?: number; readonly menuPrefs?: UserMenuPreferences;
  readonly buttonLabelMode?: ButtonLabelMode; readonly maxVisibleToolbarActions?: number;
  readonly isSmallScreen?: boolean; readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract; readonly doc?: Document;
  readonly onOpenMenu?: () => void; readonly onSelectCarnet?: (carnetId: string) => void;
  readonly onCreateCarnet?: () => void; readonly onOpenCarnetSettings?: (carnetId: string) => void;
  readonly onLockNow?: () => void; readonly onConfigureSecurity?: () => void;
  readonly onAuthClick?: () => void; readonly onReconnectDrive?: () => void;
  readonly onSyncBadgeClick?: () => void; readonly onOpenTrash?: () => void;
  readonly onToggleToolbar?: (collapsed: boolean) => void; readonly onToolbarAction?: (actionId: string) => void;
}
export interface HeaderOptionM1Controller {
  readonly element: HTMLElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  update(nextProps: Partial<HeaderOptionM1Props>): void;
  setToolbarCollapsed(collapsed: boolean): void;
  closePopovers(): void;
}

const DEFAULT_MOBILE_MAX_ACTIONS = 4;
const ESSENTIAL_ACTION_IDS = new Set(['new_element', 'display_filters', 'tools', 'trash']);
const UNCATEGORIZED_KEY = '__uncategorized__';
function detectSmallViewport(override?: boolean): boolean {
  if (typeof override === 'boolean') return override;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try { return window.matchMedia('(max-width: 640px)').matches; } catch { return false; }
  }
  return false;
}
function defaultToolbarActions(t: I18nContract, trashCount = 0, onOpenTrash?: () => void): HeaderToolbarAction[] {
  return [
    { id: 'new_element', label: t.t('action.new_element'), iconId: '1B', variant: 'primary', requiresWrite: true, essential: true },
    { id: 'display_filters', label: t.t('nav.display_filters'), iconId: '2B', variant: 'neutral', requiresWrite: false, essential: true },
    { id: 'tools', label: t.t('nav.tools'), iconId: '3B', variant: 'neutral', requiresWrite: false, essential: true },
    { id: 'trash', label: t.t('nav.trash'), trashIcon: true, variant: 'ghost', requiresWrite: true, essential: true, counter: trashCount, onClick: onOpenTrash },
  ];
}
function orderToolbarActions(rawActions: readonly HeaderToolbarAction[], menuPrefs?: UserMenuPreferences, readOnly = false): HeaderToolbarAction[] {
  const visible = rawActions.filter((a) => !(readOnly && a.requiresWrite === true));
  if (!menuPrefs) return [...visible];
  const orderIndex = new Map<string, number>();
  menuPrefs.actionOrder.forEach((id, idx) => orderIndex.set(id, idx));
  const pinnedSet = new Set(menuPrefs.pinnedActionIds);
  return [...visible].sort((a, b) => {
    const aPin = a.essential === true || ESSENTIAL_ACTION_IDS.has(a.id) || pinnedSet.has(a.id);
    const bPin = b.essential === true || ESSENTIAL_ACTION_IDS.has(b.id) || pinnedSet.has(b.id);
    if (aPin !== bPin) return aPin ? -1 : 1;
    const aIdx = orderIndex.get(a.id);
    const bIdx = orderIndex.get(b.id);
    if (aIdx !== undefined && bIdx !== undefined) return aIdx - bIdx;
    return aIdx !== undefined ? -1 : bIdx !== undefined ? 1 : 0;
  });
}
function formatSyncLabel(status: DeltaSyncStatus | undefined, t: I18nContract): string {
  if (!status || status.state === 'idle') {
    return status?.transport === 'none' ? t.t('nav.sync_local_only') : t.t('nav.sync_idle');
  }
  if (status.state === 'syncing') return t.t('nav.sync_syncing');
  if (status.state === 'offline_queued') return t.t('nav.sync_offline', { count: status.pendingOpsCount });
  return t.t('nav.sync_error');
}

export function createHeaderOptionM1(initialProps: HeaderOptionM1Props): HeaderOptionM1Controller {
  const doc = resolveDoc(initialProps.doc, 'createHeaderOptionM1');
  const t = initialProps.i18n ?? defaultI18n;
  const overlayStack = initialProps.stack ?? navigationOverlayStack;
  let props: HeaderOptionM1Props = { ...initialProps };
  let toolbarCollapsed = Boolean(initialProps.toolbarCollapsed);
  let mountedButtons: ButtonController[] = [];
  let popoverButtons: ButtonController[] = [];
  let listenerCleanups: Array<() => void> = [];
  let activePopoverEl: HTMLElement | null = null;
  let activePopoverId: string | null = null;
  let activePopoverCleanup: (() => void) | null = null;
  const collapsedCategories = new Set<string>();

  const headerEl = mkEl(doc, 'header', 'cami-header cami-ui-zone');
  headerEl.setAttribute('role', 'banner');
  headerEl.setAttribute('data-header-option', 'M1');

  const listen = (el: EventTarget, event: string, fn: EventListener): void => {
    el.addEventListener(event, fn);
    listenerCleanups.push(() => el.removeEventListener(event, fn));
  };
  const updateHeaderTotalHeight = (hasToolbar: boolean): void => {
    const rootStyle = doc.documentElement?.style;
    if (!rootStyle) return;
    const rectFn = (headerEl as unknown as { getBoundingClientRect?: () => { height: number } }).getBoundingClientRect;
    const measured = typeof rectFn === 'function' ? Math.round(rectFn.call(headerEl).height) : 0;
    const fallback = hasToolbar && !toolbarCollapsed ? 104 : 56;
    rootStyle.setProperty('--cami-header-total-height', `${measured > 0 ? measured : fallback}px`);
  };
  let activeCartoucheEl: HTMLButtonElement | null = null;
  function cleanupPopoverResources(reason: OverlayCloseReason): void {
    for (const btn of popoverButtons) btn.unmount();
    popoverButtons = [];
    activePopoverCleanup?.();
    activePopoverCleanup = null;
    if (activePopoverEl?.parentNode) activePopoverEl.parentNode.removeChild(activePopoverEl);
    activePopoverEl = null;
    const id = activePopoverId;
    activePopoverId = null;
    if (id === 'cami-carnet-selector-5a' && activeCartoucheEl) {
      activeCartoucheEl.setAttribute('aria-expanded', 'false');
    }
    if (id) overlayStack.pop(id, reason);
  }
  const closePopovers = (): void => cleanupPopoverResources('programmatic');

  function openOverlayPopover(id: string, ariaLabel: string, buildBody: (panel: HTMLElement) => void, restoreTo?: HTMLElement): void {
    const isSame = activePopoverId === id;
    closePopovers();
    if (isSame) return;
    const backdrop = mkEl(doc, 'div', 'cami-popover-backdrop');
    backdrop.setAttribute('data-popover-id', id);
    const panel = mkEl(doc, 'div', 'cami-popover-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', ariaLabel);
    buildBody(panel);
    backdrop.appendChild(panel);
    const onBackdrop = (ev: Event): void => { if (ev.target === backdrop) closePopovers(); };
    backdrop.addEventListener('click', onBackdrop);
    doc.body.appendChild(backdrop);
    activePopoverEl = backdrop;
    activePopoverId = id;
    activePopoverCleanup = () => backdrop.removeEventListener('click', onBackdrop);
    overlayStack.push({ id, kind: 'popover', container: backdrop, restoreFocusTo: restoreTo, onRequestClose: (reason) => cleanupPopoverResources(reason) });
  }

  function addPopoverBtn(host: HTMLElement, label: string, variant: ButtonVariant, onClick: () => void, attrs: Record<string, string>, iconId?: string, trashIcon?: boolean): ButtonController {
    const btn = createButton({ label, variant, iconId, trashIcon, labelMode: 'icon_text', doc, onClick });
    for (const [k, v] of Object.entries(attrs)) btn.element.setAttribute(k, v);
    btn.mount(host);
    popoverButtons.push(btn);
    return btn;
  }

  function renderCarnetOptionBtn(carnet: HeaderCarnetSummary): HTMLButtonElement {
    const isActive = props.activeCarnet?.id === carnet.id;
    const itemBtn = mkEl(doc, 'button', isActive ? 'cami-drawer-item cami-carnet-opt--active' : 'cami-drawer-item') as HTMLButtonElement;
    itemBtn.type = 'button';
    itemBtn.setAttribute('data-carnet-id', carnet.id);
    itemBtn.setAttribute('data-carnet-tone', carnet.toneId);
    if (isActive) itemBtn.setAttribute('aria-current', 'true');
    itemBtn.appendChild(createIconSvg(carnet.iconId, { sizePx: 18, doc }));
    itemBtn.appendChild(mkEl(doc, 'span', undefined, carnet.name));
    if (carnet.readOnly) itemBtn.appendChild(mkEl(doc, 'span', 'cami-header-readonly', t.t('security.readonly_badge')));
    itemBtn.addEventListener('click', () => { closePopovers(); props.onSelectCarnet?.(carnet.id); });
    return itemBtn;
  }
  function openCarnetSelector5A(triggerEl: HTMLElement): void {
    openOverlayPopover('cami-carnet-selector-5a', t.t('nav.carnet_selector'), (panel) => {
      triggerEl.setAttribute('aria-expanded', 'true');
      panel.setAttribute('data-selector-5a', 'true');
      const hasCat = props.carnets.some((c) => Boolean(c.categoryLabel?.trim() || c.categoryId?.trim()));
      const useCategorized = props.carnets.length > 3 && hasCat;
      const listWrap = mkEl(doc, 'div', 'cami-carnet-selector-list');
      listWrap.setAttribute('data-carnet-list-mode', useCategorized ? 'categorized' : 'flat');
      if (!useCategorized) {
        for (const carnet of props.carnets) listWrap.appendChild(renderCarnetOptionBtn(carnet));
      } else {
        const groups = new Map<string, { label: string; items: HeaderCarnetSummary[] }>();
        for (const carnet of props.carnets) {
          const catKey = carnet.categoryId?.trim() || carnet.categoryLabel?.trim() || UNCATEGORIZED_KEY;
          const catLabel = carnet.categoryLabel?.trim() || (catKey === UNCATEGORIZED_KEY ? t.t('modal3.uncategorized') : catKey);
          const entry = groups.get(catKey) ?? { label: catLabel, items: [] };
          entry.items.push(carnet);
          groups.set(catKey, entry);
        }
        const orderedEntries = Array.from(groups.entries()).sort(([a], [b]) => (a === UNCATEGORIZED_KEY ? 1 : b === UNCATEGORIZED_KEY ? -1 : 0));
        for (const [catKey, group] of orderedEntries) {
          const section = mkEl(doc, 'section', 'cami-carnet-category-group');
          section.setAttribute('data-category-key', catKey);
          const isCollapsed = collapsedCategories.has(catKey);
          const toggle = mkEl(doc, 'button', 'cami-carnet-category-toggle', group.label) as HTMLButtonElement;
          toggle.type = 'button';
          toggle.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
          const itemsHost = mkEl(doc, 'div', 'cami-carnet-category-items');
          if (isCollapsed) itemsHost.setAttribute('hidden', '');
          for (const c of group.items) itemsHost.appendChild(renderCarnetOptionBtn(c));
          toggle.addEventListener('click', () => {
            const nowCollapsed = !collapsedCategories.has(catKey);
            if (nowCollapsed) collapsedCategories.add(catKey); else collapsedCategories.delete(catKey);
            if (nowCollapsed) itemsHost.setAttribute('hidden', ''); else itemsHost.removeAttribute('hidden');
            toggle.setAttribute('aria-expanded', nowCollapsed ? 'false' : 'true');
          });
          section.appendChild(toggle);
          section.appendChild(itemsHost);
          listWrap.appendChild(section);
        }
      }
      panel.appendChild(listWrap);
      const footerActions = mkEl(doc, 'div', 'cami-carnet-selector-actions');
      const activeReadOnly = props.activeCarnet?.readOnly === true;
      if (props.canCreateCarnet !== false) {
        addPopoverBtn(footerActions, `+ ${t.t('action.new_carnet')}`, 'primary', () => { closePopovers(); props.onCreateCarnet?.(); }, { 'data-action': 'new-carnet' });
      }
      if (props.activeCarnet && !activeReadOnly) {
        const carnetId = props.activeCarnet.id;
        addPopoverBtn(footerActions, t.t('modal3.open_for_carnet'), 'neutral', () => { closePopovers(); props.onOpenCarnetSettings?.(carnetId); }, { 'data-action': 'open-carnet-settings' });
      }
      if (footerActions.childNodes.length > 0) panel.appendChild(footerActions);
    }, triggerEl);
  }
  function openSecurityPanelH1(triggerEl: HTMLElement): void {
    openOverlayPopover('cami-security-panel-h1', t.t('security.configure'), (panel) => {
      panel.setAttribute('data-security-panel', 'true');
      panel.appendChild(mkEl(doc, 'strong', 'cami-security-panel-title', t.t(`security.${props.securityState}`)));
      panel.appendChild(mkEl(doc, 'p', 'cami-security-panel-desc', t.t(`security.explain_${props.securityState}`)));
      const actions = mkEl(doc, 'div', 'cami-security-panel-actions');
      if (props.canLockNow && props.onLockNow) {
        addPopoverBtn(actions, t.t('security.lock_now'), 'primary', () => { closePopovers(); props.onLockNow?.(); }, { 'data-action': 'lock-now' });
      }
      addPopoverBtn(actions, t.t('security.configure'), 'neutral', () => { closePopovers(); props.onConfigureSecurity?.(); }, { 'data-action': 'configure-security' });
      panel.appendChild(actions);
    }, triggerEl);
  }
  function renderToolbar(readOnly: boolean): void {
    const shouldShow = props.showToolbar !== undefined ? props.showToolbar : props.activeCarnet !== null;
    if (!shouldShow) { updateHeaderTotalHeight(false); return; }
    const toolbarWrap = mkEl(doc, 'div', 'cami-header-toolbar');
    toolbarWrap.setAttribute('role', 'toolbar');
    toolbarWrap.setAttribute('data-toolbar-collapsed', toolbarCollapsed ? 'true' : 'false');
    const toggleBtn = mkEl(doc, 'button', 'cami-btn cami-btn--ghost cami-toolbar-toggle', toolbarCollapsed ? '▾' : '▴') as HTMLButtonElement;
    toggleBtn.type = 'button';
    toggleBtn.setAttribute('data-action', 'toggle-toolbar');
    toggleBtn.setAttribute('aria-expanded', toolbarCollapsed ? 'false' : 'true');
    toggleBtn.setAttribute('aria-label', toolbarCollapsed ? t.t('action.expand') : t.t('action.collapse'));
    listen(toggleBtn, 'click', () => { toolbarCollapsed = !toolbarCollapsed; props.onToggleToolbar?.(toolbarCollapsed); render(); });
    toolbarWrap.appendChild(toggleBtn);
    if (!toolbarCollapsed) {
      const baseActions = props.toolbarActions ?? defaultToolbarActions(t, props.trashCount ?? 0, props.onOpenTrash);
      const ordered = orderToolbarActions(baseActions, props.menuPrefs, readOnly);
      const cap = Math.max(1, props.maxVisibleToolbarActions ?? (detectSmallViewport(props.isSmallScreen) ? DEFAULT_MOBILE_MAX_ACTIONS : ordered.length));
      const directActions = ordered.length > cap ? ordered.slice(0, cap) : ordered;
      const overflowActions = ordered.length > cap ? ordered.slice(cap) : [];
      const labelMode = props.buttonLabelMode ?? 'icon_text';
      const itemsHost = mkEl(doc, 'div', 'cami-header-toolbar-items');
      for (const item of directActions) {
        const label = item.trashIcon && typeof item.counter === 'number' && item.counter > 0 ? `${item.label} (${item.counter})` : item.label;
        const btn = createButton({
          label, iconId: item.iconId, trashIcon: item.trashIcon, variant: item.variant ?? 'neutral', labelMode, doc,
          onClick: () => { item.onClick?.(); props.onToolbarAction?.(item.id); },
        });
        btn.element.setAttribute('data-action-id', item.id);
        btn.mount(itemsHost);
        mountedButtons.push(btn);
      }
      if (overflowActions.length > 0) {
        const moreBtn = createButton({
          label: '…', variant: 'ghost', labelMode: 'text_only', ariaLabel: t.t('nav.overflow_more'), title: t.t('nav.overflow_more'), doc,
          onClick: () => openOverlayPopover('cami-toolbar-overflow', t.t('nav.overflow_more'), (panel) => {
            panel.setAttribute('data-toolbar-overflow-menu', 'true');
            for (const ov of overflowActions) {
              addPopoverBtn(panel, ov.label, 'ghost', () => { closePopovers(); ov.onClick?.(); props.onToolbarAction?.(ov.id); }, { 'data-action-id': ov.id }, ov.iconId, ov.trashIcon);
            }
          }, moreBtn.element),
        });
        moreBtn.element.setAttribute('data-action', 'toolbar-overflow');
        moreBtn.mount(itemsHost);
        mountedButtons.push(moreBtn);
      }
      toolbarWrap.appendChild(itemsHost);
    }
    headerEl.appendChild(toolbarWrap);
    updateHeaderTotalHeight(true);
  }
  function render(): void {
    for (const btn of mountedButtons) btn.unmount();
    mountedButtons = [];
    for (const fn of listenerCleanups) fn();
    listenerCleanups = [];
    headerEl.replaceChildren();
    const active = props.activeCarnet;
    const isReadOnly = active?.readOnly === true;
    const leftZone = mkEl(doc, 'div', 'cami-header-left');
    leftZone.appendChild(createBrandLogoSvg({ sizePx: 32, id: 'brand-logo', ariaLabel: t.t('app.name'), doc }));
    const menuBtn = createButton({
      label: '☰', variant: 'ghost', labelMode: 'text_only', ariaLabel: t.t('nav.open_menu'), title: t.t('nav.open_menu'),
      className: 'cami-header-menu-btn', doc, onClick: () => props.onOpenMenu?.(),
    });
    menuBtn.element.setAttribute('data-action', 'open-menu');
    menuBtn.mount(leftZone);
    mountedButtons.push(menuBtn);
    const cartouche = mkEl(doc, 'button', 'cami-header-cartouche') as HTMLButtonElement;
    cartouche.type = 'button';
    cartouche.setAttribute('data-selector-trigger', '5A');
    cartouche.setAttribute('aria-haspopup', 'dialog');
    cartouche.setAttribute('aria-expanded', activePopoverId === 'cami-carnet-selector-5a' ? 'true' : 'false');
    cartouche.setAttribute('title', t.t('nav.carnet_selector'));
    if (active) {
      cartouche.setAttribute('data-carnet-tone', active.toneId);
      cartouche.appendChild(createIconSvg(active.iconId, { sizePx: 20, doc }));
      cartouche.appendChild(mkEl(doc, 'span', 'cami-header-cartouche-name', active.name));
    } else {
      cartouche.appendChild(createIconSvg('1B', { sizePx: 20, doc }));
      cartouche.appendChild(mkEl(doc, 'span', 'cami-header-cartouche-name', t.t('app.name')));
    }
    if (props.carnets.length > 1) {
      const countEl = mkEl(doc, 'span', 'cami-header-cartouche-count', `(${props.carnets.length})`);
      countEl.setAttribute('data-carnets-count', String(props.carnets.length));
      cartouche.appendChild(countEl);
    }
    const chevronEl = mkEl(doc, 'span', 'cami-header-cartouche-chevron', '▾');
    chevronEl.setAttribute('aria-hidden', 'true');
    cartouche.appendChild(chevronEl);
    activeCartoucheEl = cartouche;
    listen(cartouche, 'click', () => openCarnetSelector5A(cartouche));
    leftZone.appendChild(cartouche);
    if (active && isReadOnly) {
      const roBadge = mkEl(doc, 'span', 'cami-header-readonly', t.t('security.readonly_badge'));
      roBadge.setAttribute('data-readonly-badge', 'true');
      leftZone.appendChild(roBadge);
    }
    if (active && !isReadOnly) {
      const gearBtn = createButton({
        label: '⚙', variant: 'ghost', labelMode: 'text_only', ariaLabel: t.t('modal3.open_for_carnet'), title: t.t('modal3.open_for_carnet'),
        className: 'cami-header-settings-btn', doc, onClick: () => props.onOpenCarnetSettings?.(active.id),
      });
      gearBtn.element.setAttribute('data-action', 'carnet-settings');
      gearBtn.mount(leftZone);
      mountedButtons.push(gearBtn);
    }
    if (props.multiUserEnabled === true && active) {
      const vis: CarnetVisibility = active.visibility ?? 'private';
      const visBadge = mkEl(doc, 'span', 'cami-badge cami-header-visibility-badge', t.t(`security.visibility_${vis}`));
      visBadge.setAttribute('data-visibility', vis);
      leftZone.appendChild(visBadge);
    }
    if (!(props.securityState === 'unsecured' && props.showUnsecuredBadge === false)) {
      const pill = mkEl(doc, 'button', 'cami-security-pill', t.t(`security.${props.securityState}`)) as HTMLButtonElement;
      pill.type = 'button';
      pill.setAttribute('data-security-state', props.securityState);
      listen(pill, 'click', () => openSecurityPanelH1(pill));
      leftZone.appendChild(pill);
    }
    const rightZone = mkEl(doc, 'div', 'cami-header-right');
    const authBtn = createButton({
      id: 'btn-header-auth',
      label: props.authState?.label ?? (props.authState?.isAuthenticated ? t.t('nav.auth_connected') : t.t('nav.auth_login')),
      variant: 'neutral', labelMode: props.buttonLabelMode ?? 'icon_text', doc, onClick: () => props.onAuthClick?.(),
    });
    authBtn.mount(rightZone);
    mountedButtons.push(authBtn);
    if (props.syncStatus?.needsReconnectDrive === true) {
      const reconnectBtn = createButton({ label: t.t('nav.reconnect_drive'), variant: 'primary', doc, onClick: () => props.onReconnectDrive?.() });
      reconnectBtn.element.setAttribute('data-action', 'reconnect-drive');
      reconnectBtn.mount(rightZone);
      mountedButtons.push(reconnectBtn);
    }
    const syncBadge = mkEl(doc, 'button', 'cami-badge cami-header-sync-badge', formatSyncLabel(props.syncStatus, t)) as HTMLButtonElement;
    syncBadge.type = 'button';
    syncBadge.id = 'header-sync-badge';
    syncBadge.setAttribute('data-sync-state', props.syncStatus?.state ?? 'idle');
    syncBadge.setAttribute('data-sync-transport', props.syncStatus?.transport ?? 'none');
    listen(syncBadge, 'click', () => props.onSyncBadgeClick?.());
    rightZone.appendChild(syncBadge);
    headerEl.appendChild(leftZone);
    headerEl.appendChild(rightZone);
    renderToolbar(isReadOnly);
  }
  render();
  return {
    get element(): HTMLElement { return headerEl; },
    mount(container): void {
      container.appendChild(headerEl);
      updateHeaderTotalHeight(props.showToolbar !== undefined ? props.showToolbar : props.activeCarnet !== null);
    },
    unmount(): void {
      closePopovers();
      for (const btn of mountedButtons) btn.unmount();
      mountedButtons = [];
      for (const fn of listenerCleanups) fn();
      listenerCleanups = [];
      if (headerEl.parentNode) headerEl.parentNode.removeChild(headerEl);
      doc.documentElement?.style?.setProperty('--cami-header-total-height', '0px');
    },
    update(nextProps): void {
      const keys = Object.keys(nextProps) as Array<keyof HeaderOptionM1Props>;
      const isSyncOrAuthOnly = keys.length > 0 && keys.every((k) => k === 'authState' || k === 'syncStatus');
      if (!isSyncOrAuthOnly) closePopovers();
      props = { ...props, ...nextProps };
      if (typeof nextProps.toolbarCollapsed === 'boolean') toolbarCollapsed = nextProps.toolbarCollapsed;
      render();
    },
    setToolbarCollapsed(collapsed): void { toolbarCollapsed = Boolean(collapsed); render(); },
    closePopovers,
  };
}
