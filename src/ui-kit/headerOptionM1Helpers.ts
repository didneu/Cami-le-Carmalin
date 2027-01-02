/**
 * @file src/ui-kit/headerOptionM1Helpers.ts
 * @description Types publics, utilitaires de barre d'outils et constructeurs de popovers
 *   pour l'en-tête adaptatif `Option M1` (`src/ui-kit/headerOptionM1.ts`, `REGLES_UI_UX.md §5.1`).
 */
import type {
  ButtonLabelMode,
  CarnetToneId,
  CarnetVisibility,
  HeaderSecurityState,
} from '../contracts/core.ts';
import type { UserMenuPreferences } from '../contracts/extensibility.ts';
import type { DeltaSyncStatus, I18nContract } from '../contracts/workers.ts';
import { createIconSvg } from '../theme/icons.ts';
import type { ButtonController, ButtonVariant } from './button.ts';
import { mkEl } from './domUtils.ts';
import type { NavigationOverlayStack } from './modalStack.ts';

export interface HeaderCarnetSummary {
  readonly id: string;
  readonly name: string;
  readonly iconId: string;
  readonly toneId: CarnetToneId;
  readonly categoryId?: string | null;
  readonly categoryLabel?: string | null;
  readonly readOnly?: boolean;
  readonly visibility?: CarnetVisibility;
}

export interface HeaderAuthState {
  readonly isAuthenticated: boolean;
  readonly label?: string;
  readonly locationLabel?: string;
  readonly tooltip?: string;
}

export interface HeaderToolbarAction {
  readonly id: string;
  readonly label: string;
  readonly title?: string;
  readonly className?: string;
  readonly pressed?: boolean;
  readonly disabled?: boolean;
  readonly iconId?: string;
  readonly trashIcon?: boolean;
  readonly variant?: ButtonVariant;
  readonly requiresWrite?: boolean;
  readonly essential?: boolean;
  readonly counter?: number;
  readonly onClick?: () => void;
}

export interface HeaderViewSelectorOption {
  readonly id: string;
  readonly label: string;
  readonly disabled?: boolean;
  readonly title?: string;
}

export interface HeaderViewSelector {
  readonly activeViewId: string;
  readonly ariaLabel: string;
  readonly options: readonly HeaderViewSelectorOption[];
  readonly onChange: (viewId: string) => void;
}

export interface HeaderOptionM1Props {
  readonly activeCarnet: HeaderCarnetSummary | null;
  readonly carnets: readonly HeaderCarnetSummary[];
  readonly totalElementsCount?: number;
  readonly totalElementsTitle?: string;
  readonly multiUserEnabled?: boolean;
  readonly canCreateCarnet?: boolean;
  readonly securityState: HeaderSecurityState;
  readonly showUnsecuredBadge?: boolean;
  readonly canLockNow?: boolean;
  readonly authState?: HeaderAuthState;
  readonly syncStatus?: DeltaSyncStatus;
  readonly toolbarActions?: readonly HeaderToolbarAction[];
  readonly viewSelector?: HeaderViewSelector;
  readonly showToolbar?: boolean;
  readonly toolbarCollapsed?: boolean;
  readonly trashCount?: number;
  readonly appVersion?: string;
  readonly menuPrefs?: UserMenuPreferences;
  readonly buttonLabelMode?: ButtonLabelMode;
  readonly maxVisibleToolbarActions?: number;
  readonly isSmallScreen?: boolean;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
  readonly doc?: Document;
  readonly onOpenMenu?: () => void;
  readonly onSelectCarnet?: (carnetId: string) => void;
  readonly onCreateCarnet?: () => void;
  readonly onOpenCarnetSettings?: (carnetId: string) => void;
  readonly onLockNow?: () => void;
  readonly onConfigureSecurity?: () => void;
  readonly onAuthClick?: () => void;
  readonly onReconnectDrive?: () => void;
  readonly onSyncBadgeClick?: () => void;
  readonly onOpenTrash?: () => void;
  readonly onToggleToolbar?: (collapsed: boolean) => void;
  readonly onToolbarAction?: (actionId: string) => void;
  readonly onReorderToolbarActions?: (nextOrder: readonly string[]) => void;
}

export interface HeaderOptionM1Controller {
  readonly element: HTMLElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  update(nextProps: Partial<HeaderOptionM1Props>): void;
  setToolbarCollapsed(collapsed: boolean): void;
  closePopovers(): void;
}

export type AddHeaderPopoverBtn = (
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
) => ButtonController;

export const DEFAULT_MOBILE_MAX_ACTIONS = 4;
const UNCATEGORIZED_KEY = '__uncategorized__';

export function detectSmallViewport(override?: boolean): boolean {
  if (typeof override === 'boolean') return override;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      return window.matchMedia('(max-width: 640px)').matches;
    } catch {
      return false;
    }
  }
  return false;
}

export function defaultToolbarActions(
  t: I18nContract,
  trashCount = 0,
  onOpenTrash?: () => void
): HeaderToolbarAction[] {
  return [
    {
      id: 'new_element',
      label: t.t('action.new_element'),
      iconId: '25B',
      variant: 'primary',
      requiresWrite: true,
      essential: true,
    },
    {
      id: 'display_filters',
      label: t.t('nav.display_filters'),
      iconId: '17B',
      variant: 'neutral',
      requiresWrite: false,
      essential: true,
    },
    {
      id: 'tools',
      label: t.t('nav.tools'),
      iconId: '57B',
      variant: 'neutral',
      requiresWrite: false,
      essential: true,
    },
    {
      id: 'trash',
      label: t.t('nav.trash'),
      trashIcon: true,
      variant: 'ghost',
      requiresWrite: true,
      essential: true,
      counter: trashCount,
      onClick: onOpenTrash,
    },
  ];
}

export interface OrderedToolbarActions {
  readonly visible: HeaderToolbarAction[];
  readonly overflow: HeaderToolbarAction[];
}

export function orderToolbarActions(
  rawActions: readonly HeaderToolbarAction[],
  menuPrefs?: UserMenuPreferences,
  readOnly = false,
  maxVisible?: number
): OrderedToolbarActions {
  const filtered = rawActions.filter(
    (a) => !(readOnly && (a.requiresWrite === true || a.id === 'quick_voice'))
  );
  let sorted: HeaderToolbarAction[];
  if (!menuPrefs || menuPrefs.actionOrder.length === 0) {
    sorted = [...filtered];
  } else {
    const orderIndex = new Map<string, number>();
    menuPrefs.actionOrder.forEach((id, idx) => orderIndex.set(id, idx));
    sorted = [...filtered].sort((a, b) => {
      const aIdx = orderIndex.get(a.id);
      const bIdx = orderIndex.get(b.id);
      if (aIdx !== undefined && bIdx !== undefined) return aIdx - bIdx;
      if (aIdx !== undefined) return -1;
      if (bIdx !== undefined) return 1;
      return 0;
    });
  }

  const quickVoice = sorted.find((a) => a.id === 'quick_voice') ?? null;
  const rest = sorted.filter((a) => a.id !== 'quick_voice');

  let visibleRest: HeaderToolbarAction[];
  let overflow: HeaderToolbarAction[];

  if (!menuPrefs || menuPrefs.preset === 'complet') {
    visibleRest = rest;
    overflow = [];
  } else if (menuPrefs.preset === 'personnalise') {
    const pinned = new Set(menuPrefs.pinnedActionIds);
    visibleRest = rest.filter((a) => pinned.has(a.id));
    overflow = rest.filter((a) => !pinned.has(a.id));
  } else {
    const pinned = new Set(
      menuPrefs.pinnedActionIds.length > 0
        ? menuPrefs.pinnedActionIds
        : rest.filter((a) => a.essential).map((a) => a.id)
    );
    visibleRest = rest.filter((a) => pinned.has(a.id));
    overflow = rest.filter((a) => !pinned.has(a.id));
  }

  if (typeof maxVisible === 'number') {
    const cap = Math.max(1, Math.trunc(maxVisible));
    const maxRest = quickVoice ? Math.max(0, cap - 1) : cap;
    if (visibleRest.length > maxRest) {
      overflow = [...visibleRest.slice(maxRest), ...overflow];
      visibleRest = visibleRest.slice(0, maxRest);
    }
  }

  const visible = quickVoice ? [...visibleRest, quickVoice] : visibleRest;
  return { visible, overflow };
}

export function formatSyncLabel(status: DeltaSyncStatus | undefined, t: I18nContract): string {
  if (!status || status.state === 'idle') {
    return status?.transport === 'none' ? t.t('nav.sync_local_only') : t.t('nav.sync_idle');
  }
  if (status.state === 'syncing') return t.t('nav.sync_syncing');
  if (status.state === 'offline_queued') {
    return t.t('nav.sync_offline', { count: status.pendingOpsCount });
  }
  return t.t('nav.sync_error');
}

export function formatHeaderLocationTooltip(
  opts: {
    readonly authState?: HeaderAuthState;
    readonly syncStatus?: DeltaSyncStatus;
    readonly appVersion?: string;
  },
  t: I18nContract
): string {
  const explicit = opts.authState?.locationLabel?.trim();
  let storage = explicit || '';
  if (!storage) {
    const transport = opts.syncStatus?.transport ?? 'none';
    if (transport === 'local_folder') {
      storage = t.t('nav.location_local_folder');
    } else if (transport === 'android_saf') {
      storage = t.t('nav.location_android_saf');
    } else if (transport === 'google_drive') {
      const acc = opts.authState?.isAuthenticated && opts.authState.label
        ? opts.authState.label.trim()
        : '';
      storage = acc
        ? t.t('nav.location_google_drive_account', { account: acc })
        : t.t('nav.location_google_drive');
    } else if (transport === 'none') {
      storage = t.t('nav.location_opfs');
    } else {
      storage = transport;
    }
  }
  const base = t.t('nav.header_location_tooltip', {
    storage,
    version: opts.appVersion ?? '2.0.0.0',
  });
  return opts.authState?.tooltip ? `${opts.authState.tooltip} · ${base}` : base;
}

export function renderCarnetOptionBtn(
  doc: Document,
  t: I18nContract,
  carnet: HeaderCarnetSummary,
  activeCarnetId: string | undefined,
  onSelect: (carnetId: string) => void
): HTMLButtonElement {
  const isActive = activeCarnetId === carnet.id;
  const className = isActive ? 'cami-drawer-item cami-carnet-opt--active' : 'cami-drawer-item';
  const itemBtn = mkEl(doc, 'button', className) as HTMLButtonElement;
  itemBtn.type = 'button';
  itemBtn.setAttribute('data-carnet-id', carnet.id);
  itemBtn.setAttribute('data-carnet-tone', carnet.toneId);
  if (isActive) itemBtn.setAttribute('aria-current', 'true');
  itemBtn.appendChild(createIconSvg(carnet.iconId, { sizePx: 18, doc }));
  itemBtn.appendChild(mkEl(doc, 'span', undefined, carnet.name));
  if (carnet.readOnly) {
    itemBtn.appendChild(mkEl(doc, 'span', 'cami-header-readonly', t.t('security.readonly_badge')));
  }
  itemBtn.addEventListener('click', () => onSelect(carnet.id));
  return itemBtn;
}

export function buildCarnetSelectorPopover(
  panel: HTMLElement,
  opts: {
    readonly doc: Document;
    readonly t: I18nContract;
    readonly props: HeaderOptionM1Props;
    readonly collapsedCategories: Set<string>;
    readonly closePopovers: () => void;
    readonly addPopoverBtn: AddHeaderPopoverBtn;
  }
): void {
  const { doc, t, props, collapsedCategories, closePopovers, addPopoverBtn } = opts;
  panel.setAttribute('data-selector-5a', 'true');
  const hasCat = props.carnets.some((c) => Boolean(c.categoryLabel?.trim() || c.categoryId?.trim()));
  const useCategorized = props.carnets.length > 3 && hasCat;
  const listWrap = mkEl(doc, 'div', 'cami-carnet-selector-list');
  listWrap.setAttribute('data-carnet-list-mode', useCategorized ? 'categorized' : 'flat');

  const onSelectCarnet = (carnetId: string): void => {
    closePopovers();
    props.onSelectCarnet?.(carnetId);
  };

  if (!useCategorized) {
    for (const carnet of props.carnets) {
      listWrap.appendChild(
        renderCarnetOptionBtn(doc, t, carnet, props.activeCarnet?.id, onSelectCarnet)
      );
    }
  } else {
    const groups = new Map<string, { label: string; items: HeaderCarnetSummary[] }>();
    for (const carnet of props.carnets) {
      const catKey = carnet.categoryId?.trim() || carnet.categoryLabel?.trim() || UNCATEGORIZED_KEY;
      const catLabel =
        carnet.categoryLabel?.trim() ||
        (catKey === UNCATEGORIZED_KEY ? t.t('modal3.uncategorized') : catKey);
      const entry = groups.get(catKey) ?? { label: catLabel, items: [] };
      entry.items.push(carnet);
      groups.set(catKey, entry);
    }
    const orderedEntries = Array.from(groups.entries()).sort(([a], [b]) => {
      if (a === UNCATEGORIZED_KEY) return 1;
      if (b === UNCATEGORIZED_KEY) return -1;
      return 0;
    });
    for (const [catKey, group] of orderedEntries) {
      const section = mkEl(doc, 'section', 'cami-carnet-category-group');
      section.setAttribute('data-category-key', catKey);
      const isCollapsed = collapsedCategories.has(catKey);
      const toggle = mkEl(doc, 'button', 'cami-carnet-category-toggle', group.label) as HTMLButtonElement;
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      const itemsHost = mkEl(doc, 'div', 'cami-carnet-category-items');
      if (isCollapsed) itemsHost.setAttribute('hidden', '');
      for (const carnet of group.items) {
        itemsHost.appendChild(
          renderCarnetOptionBtn(doc, t, carnet, props.activeCarnet?.id, onSelectCarnet)
        );
      }
      toggle.addEventListener('click', () => {
        const nowCollapsed = !collapsedCategories.has(catKey);
        if (nowCollapsed) {
          collapsedCategories.add(catKey);
          itemsHost.setAttribute('hidden', '');
        } else {
          collapsedCategories.delete(catKey);
          itemsHost.removeAttribute('hidden');
        }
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
    addPopoverBtn(
      footerActions,
      `+ ${t.t('action.new_carnet')}`,
      'primary',
      () => {
        closePopovers();
        props.onCreateCarnet?.();
      },
      { 'data-action': 'new-carnet' }
    );
  }
  if (props.activeCarnet && !activeReadOnly) {
    const carnetId = props.activeCarnet.id;
    addPopoverBtn(
      footerActions,
      t.t('modal3.open_for_carnet'),
      'neutral',
      () => {
        closePopovers();
        props.onOpenCarnetSettings?.(carnetId);
      },
      { 'data-action': 'open-carnet-settings' }
    );
  }
  if (footerActions.childNodes.length > 0) panel.appendChild(footerActions);
}

export function buildSecurityPanelPopover(
  panel: HTMLElement,
  opts: {
    readonly doc: Document;
    readonly t: I18nContract;
    readonly props: HeaderOptionM1Props;
    readonly closePopovers: () => void;
    readonly addPopoverBtn: AddHeaderPopoverBtn;
  }
): void {
  const { doc, t, props, closePopovers, addPopoverBtn } = opts;
  panel.setAttribute('data-security-panel', 'true');
  panel.appendChild(
    mkEl(doc, 'strong', 'cami-security-panel-title', t.t(`security.${props.securityState}`))
  );
  panel.appendChild(
    mkEl(doc, 'p', 'cami-security-panel-desc', t.t(`security.explain_${props.securityState}`))
  );
  const actions = mkEl(doc, 'div', 'cami-security-panel-actions');
  if (props.canLockNow && props.onLockNow) {
    addPopoverBtn(
      actions,
      t.t('security.lock_now'),
      'primary',
      () => {
        closePopovers();
        props.onLockNow?.();
      },
      { 'data-action': 'lock-now' }
    );
  }
  addPopoverBtn(
    actions,
    t.t('security.configure'),
    'neutral',
    () => {
      closePopovers();
      props.onConfigureSecurity?.();
    },
    { 'data-action': 'configure-security' }
  );
  panel.appendChild(actions);
}

type LazyMenuDndModule = typeof import('./menuDragAndDrop.ts');
type LazyMenuDndController = import('./menuDragAndDrop.ts').MenuDragController;
let cachedLazyMenuDnd: LazyMenuDndModule | null = null;
let pendingLazyMenuDnd: Promise<LazyMenuDndModule> | null = null;

function loadLazyMenuDnd(): Promise<LazyMenuDndModule> {
  if (cachedLazyMenuDnd) return Promise.resolve(cachedLazyMenuDnd);
  if (!pendingLazyMenuDnd) {
    pendingLazyMenuDnd = import('./menuDragAndDrop.ts').then((m) => {
      cachedLazyMenuDnd = m;
      return m;
    });
  }
  return pendingLazyMenuDnd;
}

/** Lie paresseusement `menuDragAndDrop.ts` au premier `pointerdown`, `touchstart` ou `dragstart`. */
export function bindLazyMenuDrag(opts: {
  readonly doc: Document;
  readonly host: HTMLElement;
  readonly mode: 'horizontal' | 'vertical';
  readonly targetAttr?: string;
  readonly getFullOrder: () => readonly string[];
  readonly onReorder: (nextOrder: readonly string[]) => void;
}): () => void {
  let ctrl: LazyMenuDndController | null = null;
  let disposed = false;
  const matches = (target: EventTarget | null): boolean => {
    if (!opts.targetAttr) return true;
    const el = target as { nodeType?: number; closest?: (s: string) => Element | null } | null;
    return Boolean(el && el.nodeType === 1 && el.closest?.(`[${opts.targetAttr}]`));
  };
  const ensure = (cb: (c: LazyMenuDndController) => void): void => {
    if (disposed) return;
    if (ctrl) {
      cb(ctrl);
      return;
    }
    void loadLazyMenuDnd().then((mod) => {
      if (disposed) return;
      if (!ctrl) {
        const cfg = {
          doc: opts.doc,
          host: opts.host,
          getFullOrder: opts.getFullOrder,
          onReorder: opts.onReorder,
        };
        ctrl = opts.mode === 'horizontal'
          ? mod.attachToolbarHorizontalDrag(cfg)
          : mod.attachModalVerticalDrag(cfg);
      }
      cb(ctrl);
    }).catch(() => { /* ignore lazy chunk failure */ });
  };
  const bindReleaseStart = (
    ev: Event,
    upEvt: string,
    cancelEvt: string,
    invoke: (c: LazyMenuDndController) => void
  ): void => {
    if (!matches(ev.target)) return;
    if (ctrl) {
      invoke(ctrl);
      return;
    }
    let released = false;
    const onRel = (): void => { released = true; };
    opts.doc.addEventListener(upEvt, onRel, { once: true });
    opts.doc.addEventListener(cancelEvt, onRel, { once: true });
    ensure((c) => {
      opts.doc.removeEventListener(upEvt, onRel);
      opts.doc.removeEventListener(cancelEvt, onRel);
      if (!released) invoke(c);
    });
  };
  const onPd = (ev: Event): void =>
    bindReleaseStart(ev, 'pointerup', 'pointercancel', (c) => c.handlePointerDown(ev as PointerEvent));
  const onTs = (ev: Event): void =>
    bindReleaseStart(ev, 'touchend', 'touchcancel', (c) => c.handleTouchStart(ev as TouchEvent));
  const onDs = (ev: Event): void => {
    if (matches(ev.target)) ensure((c) => c.handleDragStart(ev as DragEvent));
  };
  opts.host.addEventListener('pointerdown', onPd);
  opts.host.addEventListener('touchstart', onTs, { passive: true });
  opts.host.addEventListener('dragstart', onDs);
  return () => {
    disposed = true;
    opts.host.removeEventListener('pointerdown', onPd);
    opts.host.removeEventListener('touchstart', onTs);
    opts.host.removeEventListener('dragstart', onDs);
    ctrl?.dispose();
    ctrl = null;
  };
}

