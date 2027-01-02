/**
 * @file src/ui-kit/headerOptionM1.ts
 * @description En-tête adaptatif `Option M1` (`REGLES_UI_UX.md §5.1`) :
 *   1 ligne PC / <= 2 lignes smartphone, Logo `#brand-logo`, Menu `☰`, Cartouche `5A`,
 *   compteur global d'éléments `#header-total-elements`, mention `Lecture seule`,
 *   badge partage masqué en solo, pastille `Option H1` 4 états, découplage
 *   `#btn-header-auth` (+ `Reconnecter Drive`) / `#header-sync-badge`,
 *   barre d'outils repliable avec débordement `…` sans mutation de `menuPrefs` et `.trash-icon-svg`.
 */
import type { CarnetVisibility } from '../contracts/core.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createBrandLogoSvg, createIconSvg } from '../theme/icons.ts';
import { createButton, type ButtonController, type ButtonVariant } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import {
  navigationOverlayStack,
  type OverlayCloseReason,
} from './modalStack.ts';
import {
  DEFAULT_MOBILE_MAX_ACTIONS,
  bindLazyMenuDrag,
  buildCarnetSelectorPopover,
  buildSecurityPanelPopover,
  defaultToolbarActions,
  detectSmallViewport,
  formatHeaderLocationTooltip,
  formatSyncLabel,
  orderToolbarActions,
  type HeaderAuthState,
  type HeaderCarnetSummary,
  type HeaderOptionM1Controller,
  type HeaderOptionM1Props,
  type HeaderToolbarAction,
} from './headerOptionM1Helpers.ts';

export type {
  HeaderAuthState,
  HeaderCarnetSummary,
  HeaderOptionM1Controller,
  HeaderOptionM1Props,
  HeaderToolbarAction,
};

export function createHeaderOptionM1(
  initialProps: HeaderOptionM1Props
): HeaderOptionM1Controller {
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
  let activeCartoucheEl: HTMLButtonElement | null = null;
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
    const rectHolder = headerEl as unknown as {
      getBoundingClientRect?: () => { height: number };
    };
    const measured =
      typeof rectHolder.getBoundingClientRect === 'function'
        ? Math.round(rectHolder.getBoundingClientRect().height)
        : 0;
    const fallback = hasToolbar && !toolbarCollapsed ? 104 : 56;
    rootStyle.setProperty('--cami-header-total-height', `${measured > 0 ? measured : fallback}px`);
  };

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

  function openOverlayPopover(
    id: string,
    ariaLabel: string,
    buildBody: (panel: HTMLElement) => void,
    restoreTo?: HTMLElement
  ): void {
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
    let pointerDownSeen = false;
    let pointerDownOnBackdrop = false;
    const onBackdropPointerDown = (ev: Event): void => {
      pointerDownSeen = true;
      pointerDownOnBackdrop = ev.target === backdrop;
    };
    const onBackdrop = (ev: Event): void => {
      const startedInside = pointerDownSeen && !pointerDownOnBackdrop;
      pointerDownSeen = false;
      pointerDownOnBackdrop = false;
      if (ev.target === backdrop && !startedInside) closePopovers();
    };
    backdrop.addEventListener('pointerdown', onBackdropPointerDown);
    backdrop.addEventListener('mousedown', onBackdropPointerDown);
    backdrop.addEventListener('click', onBackdrop);
    doc.body.appendChild(backdrop);
    activePopoverEl = backdrop;
    activePopoverId = id;
    activePopoverCleanup = () => {
      backdrop.removeEventListener('pointerdown', onBackdropPointerDown);
      backdrop.removeEventListener('mousedown', onBackdropPointerDown);
      backdrop.removeEventListener('click', onBackdrop);
    };
    overlayStack.push({
      id,
      kind: 'popover',
      container: backdrop,
      restoreFocusTo: restoreTo,
      onRequestClose: (reason) => cleanupPopoverResources(reason),
    });
  }

  function addPopoverBtn(
    host: HTMLElement,
    label: string,
    variant: ButtonVariant,
    onClick: () => void,
    attrs: Record<string, string>,
    iconId?: string,
    trashIcon?: boolean,
    pressed?: boolean,
    disabled?: boolean,
    title?: string
  ): ButtonController {
    const btn = createButton({
      label,
      variant,
      iconId,
      trashIcon,
      className: pressed ? 'cami-toolbar-action--active' : undefined,
      labelMode: 'icon_text',
      title: title ?? label,
      ariaLabel: title ?? label,
      disabled,
      doc,
      onClick,
    });
    for (const [k, v] of Object.entries(attrs)) btn.element.setAttribute(k, v);
    if (typeof pressed === 'boolean') {
      btn.element.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    }
    btn.mount(host);
    popoverButtons.push(btn);
    return btn;
  }

  function openCarnetSelector5A(triggerEl: HTMLElement): void {
    openOverlayPopover(
      'cami-carnet-selector-5a',
      t.t('nav.carnet_selector'),
      (panel) => {
        triggerEl.setAttribute('aria-expanded', 'true');
        buildCarnetSelectorPopover(panel, {
          doc,
          t,
          props,
          collapsedCategories,
          closePopovers,
          addPopoverBtn,
        });
      },
      triggerEl
    );
  }

  function openSecurityPanelH1(triggerEl: HTMLElement): void {
    openOverlayPopover(
      'cami-security-panel-h1',
      t.t('security.configure'),
      (panel) => {
        buildSecurityPanelPopover(panel, {
          doc,
          t,
          props,
          closePopovers,
          addPopoverBtn,
        });
      },
      triggerEl
    );
  }

  function renderToolbar(readOnly: boolean): void {
    const shouldShow =
      props.showToolbar !== undefined ? props.showToolbar : props.activeCarnet !== null;
    const isExpanded = shouldShow && !toolbarCollapsed;
    headerEl.setAttribute('data-toolbar-collapsed', isExpanded ? 'false' : 'true');
    if (!isExpanded) {
      updateHeaderTotalHeight(false);
      return;
    }

    const toolbarWrap = mkEl(doc, 'div', 'cami-header-toolbar');
    toolbarWrap.setAttribute('role', 'toolbar');
    const baseActions =
      props.toolbarActions ?? defaultToolbarActions(t, props.trashCount ?? 0, props.onOpenTrash);
    const defaultCap = detectSmallViewport(props.isSmallScreen)
      ? DEFAULT_MOBILE_MAX_ACTIONS
      : undefined;
    const cap =
      props.maxVisibleToolbarActions !== undefined
        ? Math.max(1, props.maxVisibleToolbarActions)
        : defaultCap;
    const { visible: directActions, overflow: overflowActions } = orderToolbarActions(
      baseActions,
      props.menuPrefs,
      readOnly,
      cap
    );
    const itemsHost = mkEl(doc, 'div', 'cami-header-toolbar-items');
    const regularDirect = directActions.filter((a) => a.id !== 'quick_voice');
    const voiceDirect = directActions.find((a) => a.id === 'quick_voice') ?? null;

    const mountDirectActionBtn = (item: HeaderToolbarAction): void => {
      const hasCounter = typeof item.counter === 'number' && item.counter > 0;
      const hasTrashCount = Boolean(item.trashIcon && hasCounter);
      const label = hasCounter ? `${item.label} (${item.counter})` : item.label;
      const tooltip = item.title
        ? (hasCounter && !item.title.includes(`(${item.counter})`) ? `${item.title} (${item.counter})` : item.title)
        : label;
      const cls = [item.className, item.pressed ? 'cami-toolbar-action--active' : '']
        .filter(Boolean)
        .join(' ');
      const btn = createButton({
        label,
        iconId: item.iconId,
        trashIcon: item.trashIcon,
        variant: item.variant ?? 'neutral',
        labelMode: 'icon_only',
        className: cls || undefined,
        title: tooltip,
        ariaLabel: tooltip,
        disabled: item.disabled,
        doc,
        onClick: () => {
          item.onClick?.();
          props.onToolbarAction?.(item.id);
        },
      });
      if (hasTrashCount) {
        const countBadge = mkEl(
          doc,
          'span',
          'cami-toolbar-trash-count',
          `(${item.counter})`
        );
        countBadge.setAttribute('data-trash-count', String(item.counter));
        btn.element.appendChild(countBadge);
      }
      btn.element.setAttribute('data-action-id', item.id);
      if (typeof item.pressed === 'boolean') {
        btn.element.setAttribute('aria-pressed', item.pressed ? 'true' : 'false');
      }
      btn.mount(itemsHost);
      mountedButtons.push(btn);
    };

    for (const item of regularDirect) {
      mountDirectActionBtn(item);
    }

    if (overflowActions.length > 0) {
      const moreBtn = createButton({
        label: '…',
        variant: 'ghost',
        labelMode: 'text_only',
        ariaLabel: t.t('nav.overflow_more'),
        title: t.t('nav.overflow_more'),
        doc,
        onClick: () =>
          openOverlayPopover(
            'cami-toolbar-overflow',
            t.t('nav.overflow_more'),
            (panel) => {
              panel.setAttribute('data-toolbar-overflow-menu', 'true');
              for (const ov of overflowActions) {
                const hasCounter = typeof ov.counter === 'number' && ov.counter > 0;
                const ovLabel = hasCounter ? `${ov.label} (${ov.counter})` : ov.label;
                const ovTitle = ov.title
                  ? (hasCounter && !ov.title.includes(`(${ov.counter})`) ? `${ov.title} (${ov.counter})` : ov.title)
                  : ovLabel;
                const ovAttrs: Record<string, string> = { 'data-action-id': ov.id };
                if (hasCounter) ovAttrs['data-action-counter'] = String(ov.counter);
                addPopoverBtn(
                  panel,
                  ovLabel,
                  'ghost',
                  () => {
                    closePopovers();
                    ov.onClick?.();
                    props.onToolbarAction?.(ov.id);
                  },
                  ovAttrs,
                  ov.iconId,
                  ov.trashIcon,
                  ov.pressed,
                  ov.disabled,
                  ovTitle
                );
              }
            },
            moreBtn.element
          ),
      });
      moreBtn.element.setAttribute('data-action', 'toolbar-overflow');
      moreBtn.mount(itemsHost);
      mountedButtons.push(moreBtn);
    }

    if (props.viewSelector && props.viewSelector.options.length > 0) {
      const selCfg = props.viewSelector;
      const selectEl = mkEl(doc, 'select', 'cami-field-control cami-header-view-select') as HTMLSelectElement;
      selectEl.setAttribute('data-header-view-selector', 'true');
      selectEl.setAttribute('aria-label', selCfg.ariaLabel);
      for (const opt of selCfg.options) {
        const optEl = mkEl(doc, 'option', undefined, opt.label) as HTMLOptionElement;
        optEl.value = opt.id;
        if (opt.disabled) optEl.disabled = true;
        if (opt.title) optEl.title = opt.title;
        if (opt.id === selCfg.activeViewId) optEl.selected = true;
        selectEl.appendChild(optEl);
      }
      selectEl.value = selCfg.activeViewId;
      listen(selectEl, 'change', () => selCfg.onChange(selectEl.value));
      itemsHost.appendChild(selectEl);
    }

    if (voiceDirect) {
      mountDirectActionBtn(voiceDirect);
    }

    if (directActions.length > 1) {
      let currentOrder = [
        ...regularDirect,
        ...overflowActions,
        ...(voiceDirect ? [voiceDirect] : []),
      ].map((a) => a.id);
      listenerCleanups.push(
        bindLazyMenuDrag({
          doc,
          host: itemsHost,
          mode: 'horizontal',
          targetAttr: 'data-action-id',
          getFullOrder: () => currentOrder,
          onReorder: (nextOrder) => {
            currentOrder = [...nextOrder];
            props.onReorderToolbarActions?.(nextOrder);
          },
        })
      );
    }

    toolbarWrap.appendChild(itemsHost);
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
    const shouldShowTb =
      props.showToolbar !== undefined ? props.showToolbar : props.activeCarnet !== null;
    const leftZone = mkEl(doc, 'div', 'cami-header-left');
    const brandBtn = mkEl(doc, 'button', 'cami-header-brand-btn') as HTMLButtonElement;
    brandBtn.type = 'button';
    brandBtn.setAttribute('data-action', 'toggle-toolbar');
    brandBtn.setAttribute('aria-expanded', shouldShowTb && !toolbarCollapsed ? 'true' : 'false');
    const tbTitle = toolbarCollapsed ? t.t('nav.show_toolbar') : t.t('nav.hide_toolbar');
    brandBtn.setAttribute('title', tbTitle);
    brandBtn.setAttribute('aria-label', tbTitle);
    brandBtn.appendChild(
      createBrandLogoSvg({ sizePx: 32, id: 'brand-logo', ariaLabel: t.t('app.name'), doc })
    );
    listen(brandBtn, 'click', () => {
      toolbarCollapsed = !toolbarCollapsed;
      props.onToggleToolbar?.(toolbarCollapsed);
      render();
    });
    leftZone.appendChild(brandBtn);

    const menuBtn = createButton({
      label: '☰',
      variant: 'ghost',
      labelMode: 'text_only',
      ariaLabel: t.t('nav.open_menu'),
      title: t.t('nav.open_menu'),
      className: 'cami-header-menu-btn',
      doc,
      onClick: () => props.onOpenMenu?.(),
    });
    menuBtn.element.setAttribute('data-action', 'open-menu');
    menuBtn.mount(leftZone);
    mountedButtons.push(menuBtn);

    const cartouche = mkEl(doc, 'button', 'cami-header-cartouche') as HTMLButtonElement;
    cartouche.type = 'button';
    cartouche.setAttribute('data-selector-trigger', '5A');
    cartouche.setAttribute('aria-haspopup', 'dialog');
    cartouche.setAttribute(
      'aria-expanded',
      activePopoverId === 'cami-carnet-selector-5a' ? 'true' : 'false'
    );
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
      const countEl = mkEl(
        doc,
        'span',
        'cami-header-cartouche-count',
        `(${props.carnets.length})`
      );
      countEl.setAttribute('data-carnets-count', String(props.carnets.length));
      cartouche.appendChild(countEl);
    }
    const chevronEl = mkEl(doc, 'span', 'cami-header-cartouche-chevron', '▾');
    chevronEl.setAttribute('aria-hidden', 'true');
    cartouche.appendChild(chevronEl);
    activeCartoucheEl = cartouche;
    listen(cartouche, 'click', () => openCarnetSelector5A(cartouche));
    leftZone.appendChild(cartouche);

    if (active !== null && typeof props.totalElementsCount === 'number') {
      const countVal = Math.max(0, Math.trunc(props.totalElementsCount));
      const totalTitle =
        props.totalElementsTitle ?? t.t('action.elements_count', { count: countVal });
      const totalBadge = mkEl(
        doc,
        'span',
        'cami-badge cami-header-total-elements',
        String(countVal)
      );
      totalBadge.id = 'header-total-elements';
      totalBadge.setAttribute('data-total-elements-count', String(countVal));
      totalBadge.setAttribute('title', totalTitle);
      totalBadge.setAttribute('aria-label', totalTitle);
      leftZone.appendChild(totalBadge);
    }

    if (active && isReadOnly) {
      const roBadge = mkEl(doc, 'span', 'cami-header-readonly', t.t('security.readonly_badge'));
      roBadge.setAttribute('data-readonly-badge', 'true');
      leftZone.appendChild(roBadge);
    }
    if (active && !isReadOnly) {
      const gearBtn = createButton({
        label: '⚙',
        variant: 'ghost',
        labelMode: 'text_only',
        ariaLabel: t.t('modal3.open_for_carnet'),
        title: t.t('modal3.open_for_carnet'),
        className: 'cami-header-settings-btn',
        doc,
        onClick: () => props.onOpenCarnetSettings?.(active.id),
      });
      gearBtn.element.setAttribute('data-action', 'carnet-settings');
      gearBtn.mount(leftZone);
      mountedButtons.push(gearBtn);
    }
    if (props.multiUserEnabled === true && active) {
      const vis: CarnetVisibility = active.visibility ?? 'private';
      const visBadge = mkEl(
        doc,
        'span',
        'cami-badge cami-header-visibility-badge',
        t.t(`security.visibility_${vis}`)
      );
      visBadge.setAttribute('data-visibility', vis);
      leftZone.appendChild(visBadge);
    }
    if (!(props.securityState === 'unsecured' && props.showUnsecuredBadge === false)) {
      const pill = mkEl(
        doc,
        'button',
        'cami-security-pill',
        t.t(`security.${props.securityState}`)
      ) as HTMLButtonElement;
      pill.type = 'button';
      pill.setAttribute('data-security-state', props.securityState);
      listen(pill, 'click', () => openSecurityPanelH1(pill));
      leftZone.appendChild(pill);
    }

    const rightZone = mkEl(doc, 'div', 'cami-header-right');
    const authLabel =
      props.authState?.label ??
      (props.authState?.isAuthenticated ? t.t('nav.auth_connected') : t.t('nav.auth_login'));
    const locationTooltip = formatHeaderLocationTooltip(
      { authState: props.authState, syncStatus: props.syncStatus, appVersion: props.appVersion },
      t
    );
    const authBtn = createButton({
      id: 'btn-header-auth',
      label: authLabel,
      variant: 'neutral',
      labelMode: props.buttonLabelMode ?? 'icon_text',
      title: locationTooltip,
      ariaLabel: `${authLabel} — ${locationTooltip}`,
      doc,
      onClick: () => props.onAuthClick?.(),
    });
    authBtn.mount(rightZone);
    mountedButtons.push(authBtn);

    if (props.syncStatus?.needsReconnectDrive === true) {
      const reconnectBtn = createButton({
        label: t.t('nav.reconnect_drive'),
        variant: 'primary',
        doc,
        onClick: () => props.onReconnectDrive?.(),
      });
      reconnectBtn.element.setAttribute('data-action', 'reconnect-drive');
      reconnectBtn.mount(rightZone);
      mountedButtons.push(reconnectBtn);
    }

    const syncLabel = formatSyncLabel(props.syncStatus, t);
    const syncBadge = mkEl(
      doc,
      'button',
      'cami-badge cami-header-sync-badge',
      syncLabel
    ) as HTMLButtonElement;
    syncBadge.type = 'button';
    syncBadge.id = 'header-sync-badge';
    syncBadge.setAttribute('data-sync-state', props.syncStatus?.state ?? 'idle');
    syncBadge.setAttribute('data-sync-transport', props.syncStatus?.transport ?? 'none');
    const syncTooltip = `${syncLabel} — ${locationTooltip}`;
    syncBadge.setAttribute('title', syncTooltip);
    syncBadge.setAttribute('aria-label', syncTooltip);
    listen(syncBadge, 'click', () => props.onSyncBadgeClick?.());
    rightZone.appendChild(syncBadge);

    headerEl.appendChild(leftZone);
    headerEl.appendChild(rightZone);
    renderToolbar(isReadOnly);
  }

  render();

  return {
    get element(): HTMLElement {
      return headerEl;
    },
    mount(container): void {
      container.appendChild(headerEl);
      const hasTb = props.showToolbar !== undefined ? props.showToolbar : props.activeCarnet !== null;
      updateHeaderTotalHeight(hasTb);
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
      const isSyncOrAuthOnly =
        keys.length > 0 && keys.every((k) => k === 'authState' || k === 'syncStatus');
      if (!isSyncOrAuthOnly) closePopovers();
      props = { ...props, ...nextProps };
      if (typeof nextProps.toolbarCollapsed === 'boolean') {
        toolbarCollapsed = nextProps.toolbarCollapsed;
      }
      render();
    },
    setToolbarCollapsed(collapsed): void {
      toolbarCollapsed = Boolean(collapsed);
      render();
    },
    closePopovers,
  };
}
