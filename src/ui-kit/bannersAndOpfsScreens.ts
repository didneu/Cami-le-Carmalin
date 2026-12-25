/**
 * @file src/ui-kit/bannersAndOpfsScreens.ts
 * @description Les 3 bandeaux permanents hiérarchisés (`1 > 2 > 3` avec report MAJ PWA
 *   si modale formulaire ouverte), les 3 écrans pédagogiques de refus OPFS (Bloc A fenêtre
 *   privée + Bloc B historique/données de sites bloquées par navigateur) et `EmptyState`
 *   respectant le mode Lecture seule strict (`REGLES_UI_UX.md §1.3 & §5.4`, `ARCHITECTURE_TECHNIQUE §12.4`).
 */

import type { PermanentBannerKind, PermanentBannerState } from '../contracts/commands.ts';
import type { I18nContract, OpfsBlockedCause } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createIconSvg } from '../theme/icons.ts';
import { createButton, type ButtonController, type ButtonVariant } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';

export type BrowserFamily = 'firefox' | 'safari' | 'chromium' | 'other';

export interface PermanentBannerStackOptions {
  readonly i18n?: I18nContract;
  readonly isFormModalOpen?: () => boolean;
  readonly onTakeoverTab?: () => void;
  readonly onReloadPwa?: () => void;
  readonly onViewOffer?: () => void;
  readonly doc?: Document;
}

export interface PermanentBannerStackController {
  readonly element: HTMLDivElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  setBanners(banners: readonly PermanentBannerState[]): void;
  upsertBanner(banner: PermanentBannerState): void;
  removeBanner(kind: PermanentBannerKind): void;
  refresh(): void;
  getVisibleKinds(): readonly PermanentBannerKind[];
}

export interface OpfsBlockedScreenOptions {
  readonly cause: OpfsBlockedCause;
  readonly userAgent?: string;
  readonly i18n?: I18nContract;
  readonly onRetry: () => void;
  readonly doc?: Document;
}

export interface OpfsBlockedScreenController {
  readonly element: HTMLElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
}

export interface EmptyStateOptions {
  readonly title: string;
  readonly description?: string;
  readonly iconId?: string;
  readonly actionLabel?: string;
  readonly readOnly?: boolean;
  readonly onAction?: () => void;
  readonly doc?: Document;
}

export interface EmptyStateController {
  readonly element: HTMLElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
}

const BANNER_KIND_ORDER: Readonly<Record<PermanentBannerKind, number>> = {
  multi_tab_standby: 1,
  pwa_update_ready: 2,
  entitlement_readonly: 3,
};

export function detectBrowserFamily(userAgent: string): BrowserFamily {
  const ua = typeof userAgent === 'string' ? userAgent.toLowerCase() : '';
  if (!ua) return 'other';
  if (/firefox|fxios/i.test(ua)) return 'firefox';
  if (/edg\/|edga|edgios|chrome\/|crios|chromium|brave|opr\//i.test(ua)) return 'chromium';
  if (/safari\//i.test(ua) && !/chrome|crios|chromium|edg|firefox|fxios|android/i.test(ua)) return 'safari';
  return 'other';
}

export function createPermanentBannerStack(
  options: PermanentBannerStackOptions = {}
): PermanentBannerStackController {
  const doc = resolveDoc(options.doc, 'createPermanentBannerStack');
  const translator = options.i18n ?? defaultI18n;
  const root = mkEl(doc, 'div', 'cami-banner-stack') as HTMLDivElement;
  root.setAttribute('role', 'region');
  root.setAttribute('data-cami-banner-stack', 'true');

  let storedBanners: PermanentBannerState[] = [];
  let visibleKinds: PermanentBannerKind[] = [];
  let dismissedPwa = false;
  let activeButtons: ButtonController[] = [];
  let closeListeners: Array<{ el: HTMLButtonElement; fn: () => void }> = [];

  const setBannerHeight = (px: number): void => {
    doc.documentElement?.style?.setProperty('--cami-banner-height', `${Math.max(0, Math.round(px))}px`);
  };

  const cleanupResources = (): void => {
    for (const btn of activeButtons) btn.unmount();
    activeButtons = [];
    for (const { el, fn } of closeListeners) el.removeEventListener('click', fn);
    closeListeners = [];
  };

  function renderBannerNode(banner: PermanentBannerState): HTMLDivElement {
    const isPwa = banner.kind === 'pwa_update_ready';
    const el = mkEl(doc, 'div', isPwa ? 'cami-banner cami-banner--info' : 'cami-banner') as HTMLDivElement;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('data-banner-kind', banner.kind);
    el.setAttribute('data-banner-priority', String(banner.priority));

    const meta: Record<PermanentBannerKind, { msg: string; action: string; variant: ButtonVariant; onClick: () => void }> = {
      multi_tab_standby: {
        msg: 'banner.multi_tab.message', action: 'banner.multi_tab.action', variant: 'primary',
        onClick: () => options.onTakeoverTab?.(),
      },
      pwa_update_ready: {
        msg: 'banner.sw_update.message', action: 'banner.sw_update.action', variant: 'primary',
        onClick: () => options.onReloadPwa?.(),
      },
      entitlement_readonly: {
        msg: 'banner.readonly_downgrade.message', action: 'banner.readonly_downgrade.action', variant: 'neutral',
        onClick: () => options.onViewOffer?.(),
      },
    };
    const cfg = meta[banner.kind];
    const actionsEl = mkEl(doc, 'div', 'cami-banner-actions');
    const btn = createButton({ label: translator.t(cfg.action), variant: cfg.variant, doc, onClick: cfg.onClick });
    btn.mount(actionsEl);
    activeButtons.push(btn);

    if (isPwa) {
      const closeBtn = mkEl(doc, 'button', 'cami-banner-close', '×') as HTMLButtonElement;
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', translator.t('action.close'));
      closeBtn.setAttribute('title', translator.t('action.close'));
      const onClose = () => { dismissedPwa = true; render(); };
      closeBtn.addEventListener('click', onClose);
      closeListeners.push({ el: closeBtn, fn: onClose });
      actionsEl.appendChild(closeBtn);
    }

    el.appendChild(mkEl(doc, 'span', 'cami-banner-message', translator.t(cfg.msg)));
    el.appendChild(actionsEl);
    return el;
  }

  function render(): void {
    cleanupResources();
    root.replaceChildren();
    const deduped = new Map<PermanentBannerKind, PermanentBannerState>();
    for (const banner of storedBanners) deduped.set(banner.kind, banner);

    const sorted = Array.from(deduped.values()).sort((a, b) =>
      a.priority !== b.priority ? a.priority - b.priority : BANNER_KIND_ORDER[a.kind] - BANNER_KIND_ORDER[b.kind]
    );

    const modalOpen = Boolean(options.isFormModalOpen?.());
    const renderedKinds: PermanentBannerKind[] = [];
    for (const banner of sorted) {
      if (banner.visible !== true) continue;
      const isDeferred = options.isFormModalOpen
        ? modalOpen && banner.deferredWhileModalOpen !== false
        : banner.deferredWhileModalOpen === true;
      if (banner.kind === 'pwa_update_ready' && (dismissedPwa || isDeferred)) {
        continue;
      }
      root.appendChild(renderBannerNode(banner));
      renderedKinds.push(banner.kind);
    }

    visibleKinds = renderedKinds;
    if (renderedKinds.length === 0) {
      setBannerHeight(0);
    } else {
      const rectH = typeof root.getBoundingClientRect === 'function' ? root.getBoundingClientRect().height : 0;
      const measured = Math.max(rectH, typeof root.offsetHeight === 'number' ? root.offsetHeight : 0);
      setBannerHeight(measured > 0 ? measured : renderedKinds.length * 44);
    }
  }

  setBannerHeight(0);
  return {
    get element(): HTMLDivElement { return root; },
    mount(container): void { container.appendChild(root); render(); },
    unmount(): void {
      cleanupResources();
      root.replaceChildren();
      visibleKinds = [];
      setBannerHeight(0);
      if (root.parentNode) root.parentNode.removeChild(root);
    },
    setBanners(banners): void {
      const wasPwa = storedBanners.some((b) => b.kind === 'pwa_update_ready' && b.visible);
      const isPwa = banners.some((b) => b.kind === 'pwa_update_ready' && b.visible);
      if (!wasPwa && isPwa) dismissedPwa = false;
      storedBanners = banners.map((b) => ({ ...b }));
      render();
    },
    upsertBanner(banner): void {
      const wasPwa = storedBanners.some((b) => b.kind === 'pwa_update_ready' && b.visible);
      if (banner.kind === 'pwa_update_ready' && banner.visible && !wasPwa) dismissedPwa = false;
      const idx = storedBanners.findIndex((b) => b.kind === banner.kind);
      if (idx >= 0) storedBanners[idx] = { ...banner };
      else storedBanners.push({ ...banner });
      render();
    },
    removeBanner(kind): void {
      const next = storedBanners.filter((b) => b.kind !== kind);
      if (next.length === storedBanners.length) return;
      storedBanners = next;
      render();
    },
    refresh(): void { render(); },
    getVisibleKinds(): readonly PermanentBannerKind[] { return [...visibleKinds]; },
  };
}

export function createOpfsBlockedScreen(options: OpfsBlockedScreenOptions): OpfsBlockedScreenController {
  const doc = resolveDoc(options.doc, 'createOpfsBlockedScreen');
  const translator = options.i18n ?? defaultI18n;
  const ua = options.userAgent ?? (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '');
  const browserFamily = detectBrowserFamily(ua);

  const section = mkEl(doc, 'section', 'cami-opfs-screen');
  section.setAttribute('role', 'alert');
  section.setAttribute('aria-live', 'assertive');
  section.setAttribute('data-opfs-cause', options.cause);
  section.setAttribute('data-browser-family', browserFamily);

  if (options.cause === 'insecure_context' || options.cause === 'unsupported_browser') {
    const prefix = `opfs.${options.cause}`;
    section.appendChild(mkEl(doc, 'h1', 'cami-opfs-title', translator.t(`${prefix}.title`)));
    section.appendChild(mkEl(doc, 'p', 'cami-opfs-message', translator.t(`${prefix}.message`)));
    section.appendChild(mkEl(doc, 'p', 'cami-opfs-hint', translator.t(`${prefix}.hint`)));
  } else {
    section.appendChild(mkEl(doc, 'h1', 'cami-opfs-title', translator.t('opfs.storage_refused.title')));
    section.appendChild(mkEl(doc, 'p', 'cami-opfs-message', translator.t('opfs.storage_refused.message')));

    const blockA = mkEl(doc, 'div', 'cami-opfs-block');
    blockA.setAttribute('data-opfs-block', 'a');
    blockA.appendChild(mkEl(doc, 'h2', undefined, translator.t('opfs.storage_refused.block_a_title')));
    blockA.appendChild(mkEl(doc, 'p', undefined, translator.t('opfs.storage_refused.block_a_desc')));
    section.appendChild(blockA);

    const blockB = mkEl(doc, 'div', 'cami-opfs-block');
    blockB.setAttribute('data-opfs-block', 'b');
    blockB.appendChild(mkEl(doc, 'h2', undefined, translator.t('opfs.storage_refused.block_b_title')));
    blockB.appendChild(mkEl(doc, 'p', undefined, translator.t('opfs.storage_refused.block_b_desc')));

    const hints: ReadonlyArray<{ family: Exclude<BrowserFamily, 'other'>; text: string }> = [
      { family: 'firefox', text: translator.t('opfs.storage_refused.hint_firefox') },
      { family: 'chromium', text: translator.t('opfs.storage_refused.hint_chromium') },
      { family: 'safari', text: translator.t('opfs.storage_refused.hint_safari') },
    ];

    if (browserFamily === 'other') {
      const list = mkEl(doc, 'ul', 'cami-opfs-browser-list');
      for (const item of hints) {
        const li = mkEl(doc, 'li', undefined, item.text);
        li.setAttribute('data-browser-hint', item.family);
        list.appendChild(li);
      }
      blockB.appendChild(list);
    } else {
      const primary = hints.find((h) => h.family === browserFamily)!;
      const primaryEl = mkEl(doc, 'p', 'cami-opfs-browser-hint', primary.text);
      primaryEl.setAttribute('data-browser-hint', primary.family);
      blockB.appendChild(primaryEl);

      const details = mkEl(doc, 'details', 'cami-opfs-other-browsers');
      details.appendChild(mkEl(doc, 'summary', undefined, translator.t('opfs.other_browsers')));
      const otherList = mkEl(doc, 'ul');
      for (const item of hints) {
        if (item.family === browserFamily) continue;
        const li = mkEl(doc, 'li', undefined, item.text);
        li.setAttribute('data-browser-hint', item.family);
        otherList.appendChild(li);
      }
      details.appendChild(otherList);
      blockB.appendChild(details);
    }
    section.appendChild(blockB);
  }

  const retryButton = createButton({
    label: translator.t('opfs.retry_button'), variant: 'primary', className: 'cami-opfs-retry-btn', doc,
    onClick: () => options.onRetry(),
  });
  retryButton.mount(section);

  return {
    get element(): HTMLElement { return section; },
    mount(container): void { container.appendChild(section); },
    unmount(): void { retryButton.unmount(); if (section.parentNode) section.parentNode.removeChild(section); },
  };
}

export function createEmptyState(options: EmptyStateOptions): EmptyStateController {
  const doc = resolveDoc(options.doc, 'createEmptyState');
  const section = mkEl(doc, 'section', 'cami-empty-state');
  section.setAttribute('role', 'status');

  if (options.iconId) {
    section.appendChild(createIconSvg(options.iconId, { sizePx: 40, className: 'cami-empty-state-icon', doc }));
  }
  section.appendChild(mkEl(doc, 'h2', 'cami-empty-state-title', options.title));
  if (options.description && options.description.trim().length > 0) {
    section.appendChild(mkEl(doc, 'p', 'cami-empty-state-desc', options.description));
  }

  let actionButton: ButtonController | null = null;
  if (options.readOnly !== true && options.actionLabel && options.actionLabel.trim().length > 0) {
    actionButton = createButton({
      label: options.actionLabel, variant: 'primary', className: 'cami-empty-state-action', doc,
      onClick: options.onAction ? () => options.onAction?.() : undefined,
    });
    actionButton.mount(section);
  }

  return {
    get element(): HTMLElement { return section; },
    mount(container): void { container.appendChild(section); },
    unmount(): void {
      if (actionButton) { actionButton.unmount(); actionButton = null; }
      if (section.parentNode) section.parentNode.removeChild(section);
    },
  };
}
