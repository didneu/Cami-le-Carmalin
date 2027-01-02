/**
 * @file src/ui-kit/mainMenuDrawer.ts
 * @description Tiroir latéral gauche Menu Principal ☰ (<= 240 lignes, REGLES_UI_UX.md §5.1) :
 *   - Enregistré dans `NavigationOverlayStack` (`kind: 'drawer'`) pour Échap, backdrop et Retour Android `5C`
 *   - Contenu exact à 6 entrées (zéro bouton grisé, zéro mot « Santé »)
 *   - Lien Guide `<a href="./docs/mode-d-emploi.html" target="_blank" rel="noopener noreferrer">`
 *   - Raccourci discret Mode Développeur : 5 clics rapides (<= 2 500 ms) sur la version en pied de menu.
 */

import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import { navigationOverlayStack, type NavigationOverlayStack, type OverlayCloseReason } from './modalStack.ts';

export const DEV_MODE_CLICK_TARGET = 5;
export const DEV_MODE_WINDOW_MS = 2500;
export const USER_GUIDE_HREF = './docs/mode-d-emploi.html';

export function buildGuideHref(theme?: string): string {
  const trimmed = typeof theme === 'string' ? theme.trim() : '';
  return trimmed.length > 0
    ? `${USER_GUIDE_HREF}?theme=${encodeURIComponent(trimmed)}`
    : USER_GUIDE_HREF;
}

export interface MainMenuDrawerProps {
  readonly appVersion: string;
  readonly currentDevMode?: boolean;
  readonly activeTheme?: string;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
  readonly doc?: Document;
  readonly now?: () => number;
  readonly onOpenCarnets?: () => void;
  readonly onOpenModalGlobal?: () => void;
  readonly onOpenModalDevice?: () => void;
  readonly onOpenModalShared?: () => void;
  readonly onOpenBackupZip?: () => void;
  readonly onToggleDevMode?: (nextEnabled: boolean) => void;
  readonly onClose?: (reason: OverlayCloseReason) => void;
}

export interface MainMenuDrawerController {
  readonly element: HTMLDivElement;
  open(restoreFocusTo?: HTMLElement | null): void;
  close(reason?: OverlayCloseReason): void;
  isOpen(): boolean;
  setDevMode(enabled: boolean): void;
  getDevMode(): boolean;
  setTheme(theme: string): void;
  dispose(): void;
}

export function createMainMenuDrawer(props: MainMenuDrawerProps): MainMenuDrawerController {
  const doc = resolveDoc(props.doc, 'createMainMenuDrawer');
  const t = props.i18n ?? defaultI18n;
  const overlayStack = props.stack ?? navigationOverlayStack;
  const getNow = props.now ?? (() => Date.now());
  const drawerId = 'cami-main-menu-drawer';

  let openState = false;
  let devMode = Boolean(props.currentDevMode);
  let windowStartAt: number | null = null;
  let rapidClicks = 0;

  const backdrop = mkEl(doc, 'div', 'cami-drawer-backdrop') as HTMLDivElement;
  backdrop.setAttribute('data-drawer-id', drawerId);

  const nav = mkEl(doc, 'nav', 'cami-drawer') as HTMLElement;
  nav.setAttribute('role', 'navigation');
  nav.setAttribute('aria-label', t.t('menu.title'));

  const header = mkEl(doc, 'header', 'cami-drawer-header');
  const titleEl = mkEl(doc, 'h2', 'cami-drawer-title', t.t('menu.title'));
  const closeBtn = mkEl(doc, 'button', 'btn-modal-close', '×') as HTMLButtonElement;
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', t.t('menu.close'));
  closeBtn.setAttribute('title', t.t('menu.close'));
  header.appendChild(titleEl);
  header.appendChild(closeBtn);

  const body = mkEl(doc, 'div', 'cami-drawer-body');

  function makeMenuButton(id: string, label: string, onClick?: () => void): HTMLButtonElement {
    const btn = mkEl(doc, 'button', 'cami-drawer-item', label) as HTMLButtonElement;
    btn.type = 'button';
    btn.setAttribute('data-menu-entry', id);
    btn.addEventListener('click', () => {
      close('programmatic');
      onClick?.();
    });
    return btn;
  }

  function makeSectionHeading(label: string): HTMLElement {
    const heading = mkEl(doc, 'div', 'cami-drawer-section-title', label);
    heading.setAttribute('role', 'heading');
    heading.setAttribute('aria-level', '3');
    return heading;
  }

  // 1. Mes Carnets
  body.appendChild(makeMenuButton('my-carnets', t.t('menu.my_carnets'), props.onOpenCarnets));

  // 2. Section Réglages (zéro mot « Santé »)
  body.appendChild(makeSectionHeading(t.t('menu.section_settings')));
  body.appendChild(makeMenuButton('modal-global', t.t('menu.global_prefs'), props.onOpenModalGlobal));
  body.appendChild(makeMenuButton('modal-device', t.t('menu.device_diagnostic'), props.onOpenModalDevice));
  body.appendChild(makeMenuButton('modal-shared', t.t('menu.shared_catalogs'), props.onOpenModalShared));

  // 3. Section Sauvegarde & Aide
  body.appendChild(makeSectionHeading(t.t('menu.section_backup_help')));
  body.appendChild(makeMenuButton('backup-zip', t.t('menu.backup_restore'), props.onOpenBackupZip));

  const guideHref = buildGuideHref(props.activeTheme);
  const guideLink = mkEl(doc, 'a', 'cami-drawer-item', `${t.t('menu.getting_started')} ↗`) as HTMLAnchorElement;
  guideLink.href = guideHref;
  guideLink.setAttribute('href', guideHref);
  guideLink.target = '_blank';
  guideLink.setAttribute('target', '_blank');
  guideLink.rel = 'noopener noreferrer';
  guideLink.setAttribute('rel', 'noopener noreferrer');
  guideLink.setAttribute('data-menu-entry', 'guide-link');
  body.appendChild(guideLink);

  // 4. Pied de menu discret avec raccourci 5 clics Mode Développeur
  const footer = mkEl(doc, 'footer', 'cami-drawer-footer');
  const versionBtn = mkEl(
    doc,
    'button',
    'cami-drawer-version-trigger',
    t.t('menu.footer_version', { version: props.appVersion })
  ) as HTMLButtonElement;
  versionBtn.type = 'button';
  versionBtn.setAttribute('data-dev-mode-trigger', 'true');
  versionBtn.setAttribute('data-dev-mode', devMode ? 'true' : 'false');
  footer.appendChild(versionBtn);

  nav.appendChild(header);
  nav.appendChild(body);
  nav.appendChild(footer);
  backdrop.appendChild(nav);

  const onVersionClick = (): void => {
    const nowMs = getNow();
    if (windowStartAt === null || nowMs - windowStartAt > DEV_MODE_WINDOW_MS) {
      windowStartAt = nowMs;
      rapidClicks = 1;
      return;
    }
    rapidClicks += 1;
    if (rapidClicks >= DEV_MODE_CLICK_TARGET) {
      windowStartAt = null;
      rapidClicks = 0;
      devMode = !devMode;
      versionBtn.setAttribute('data-dev-mode', devMode ? 'true' : 'false');
      props.onToggleDevMode?.(devMode);
    }
  };

  let pointerDownSeen = false;
  let pointerDownOnBackdrop = false;
  const onBackdropPointerDown = (ev: Event): void => {
    pointerDownSeen = true;
    pointerDownOnBackdrop = ev.target === backdrop;
  };
  const onCloseClick = (): void => close('close_button');
  const onBackdropClick = (ev: Event): void => {
    const startedInside = pointerDownSeen && !pointerDownOnBackdrop;
    pointerDownSeen = false;
    pointerDownOnBackdrop = false;
    if (ev.target === backdrop && !startedInside) close('backdrop');
  };

  versionBtn.addEventListener('click', onVersionClick);
  closeBtn.addEventListener('click', onCloseClick);
  backdrop.addEventListener('pointerdown', onBackdropPointerDown);
  backdrop.addEventListener('mousedown', onBackdropPointerDown);
  backdrop.addEventListener('click', onBackdropClick);

  function close(reason: OverlayCloseReason = 'programmatic'): void {
    if (!openState) return;
    openState = false;
    if (backdrop.parentNode) {
      backdrop.parentNode.removeChild(backdrop);
    }
    overlayStack.pop(drawerId, reason);
    props.onClose?.(reason);
  }

  function open(restoreFocusTo?: HTMLElement | null): void {
    if (openState) return;
    openState = true;
    doc.body.appendChild(backdrop);
    overlayStack.push({
      id: drawerId,
      kind: 'drawer',
      container: backdrop,
      restoreFocusTo,
      onRequestClose: (reason) => close(reason),
    });
  }

  return {
    get element(): HTMLDivElement {
      return backdrop;
    },
    open,
    close,
    isOpen: (): boolean => openState,
    setDevMode(enabled: boolean): void {
      devMode = Boolean(enabled);
      versionBtn.setAttribute('data-dev-mode', devMode ? 'true' : 'false');
    },
    getDevMode: (): boolean => devMode,
    setTheme(theme: string): void {
      const nextHref = buildGuideHref(theme);
      guideLink.href = nextHref;
      guideLink.setAttribute('href', nextHref);
    },
    dispose(): void {
      close('programmatic');
      versionBtn.removeEventListener('click', onVersionClick);
      closeBtn.removeEventListener('click', onCloseClick);
      backdrop.removeEventListener('pointerdown', onBackdropPointerDown);
      backdrop.removeEventListener('mousedown', onBackdropPointerDown);
      backdrop.removeEventListener('click', onBackdropClick);
    },
  };
}
