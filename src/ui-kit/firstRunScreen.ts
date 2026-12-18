/**
 * @file src/ui-kit/firstRunScreen.ts
 * @description Écran d'Accueil premier lancement (`First-Run`, <= 220 lignes, REGLES_UI.md §5.3) :
 *   - Symbole marque `.cami-first-run-logo` (sans dupliquer `#brand-logo` de l'en-tête)
 *   - Titre, badge version `v<appVersion>`, message gratuit à vie 100 % hors-ligne
 *   - 2 boutons d'action majeurs : `[ + Créer mon premier Carnet ]` & `[ Importer une sauvegarde v1 ou externe ]`
 *   - Lien Guide `<a href="./docs/mode-d-emploi.html" target="_blank" rel="noopener noreferrer">`
 *   - Conseil d'installation navigateur masqué strictement en mode `standalone`/natif.
 */

import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createIconSvg } from '../theme/icons.ts';
import { createButton, type ButtonController } from './button.ts';

export interface BeforeInstallPromptLike {
  prompt(): Promise<unknown> | void;
}

export interface FirstRunScreenProps {
  readonly appVersion: string;
  readonly isStandalone?: boolean;
  readonly isIosSafari?: boolean;
  readonly canPromptInstall?: boolean;
  readonly installPromptEvent?: BeforeInstallPromptLike | null;
  readonly userAgent?: string;
  readonly i18n?: I18nContract;
  readonly doc?: Document;
  readonly win?: Window;
  readonly onCreateFirstCarnet: () => void;
  readonly onImportBackup: () => void;
  readonly onInstallClick?: () => void;
}

export interface FirstRunScreenController {
  readonly element: HTMLElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  setInstallPrompt(promptEvent: BeforeInstallPromptLike | null): void;
}

const GUIDE_HREF = './docs/mode-d-emploi.html';

function resolveDoc(doc?: Document): Document {
  const active = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!active) throw new Error('createFirstRunScreen requiert un Document actif.');
  return active;
}

function mkEl(doc: Document, tag: string, className?: string, text?: string): HTMLElement {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function isStandaloneMode(override?: boolean, win?: Window): boolean {
  if (typeof override === 'boolean') return override;
  const activeWin = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (activeWin && typeof activeWin.matchMedia === 'function') {
    try {
      if (activeWin.matchMedia('(display-mode: standalone)').matches) return true;
    } catch {
      /* ignore */
    }
  }
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as { standalone?: boolean }) : undefined;
  return nav?.standalone === true;
}

export function detectIosSafari(override?: boolean, userAgent?: string): boolean {
  if (typeof override === 'boolean') return override;
  const ua = userAgent ?? (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '');
  if (!ua) return false;
  return /iphone|ipad|ipod/i.test(ua) && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
}

export function createFirstRunScreen(props: FirstRunScreenProps): FirstRunScreenController {
  const doc = resolveDoc(props.doc);
  const t = props.i18n ?? defaultI18n;
  let currentPromptEvent = props.installPromptEvent ?? null;
  let mountedButtons: ButtonController[] = [];

  const section = mkEl(doc, 'section', 'cami-first-run') as HTMLElement;
  section.setAttribute('aria-label', t.t('firstRun.welcome_title'));

  function render(): void {
    for (const btn of mountedButtons) btn.unmount();
    mountedButtons = [];
    section.replaceChildren();

    const logoSvg = createIconSvg('cami-ico-brand-logo', {
      sizePx: 64,
      className: 'cami-first-run-logo',
      ariaLabel: t.t('app.name'),
      doc,
    });
    section.appendChild(logoSvg);

    const versionBadge = mkEl(doc, 'span', 'cami-badge cami-first-run-version', `v${props.appVersion}`);
    section.appendChild(versionBadge);

    section.appendChild(mkEl(doc, 'h1', 'cami-first-run-title', t.t('firstRun.welcome_title')));
    section.appendChild(mkEl(doc, 'p', 'cami-first-run-subtitle', t.t('firstRun.welcome_subtitle')));
    section.appendChild(mkEl(doc, 'p', 'cami-first-run-promise', t.t('firstRun.free_promise')));

    const actionsWrap = mkEl(doc, 'div', 'cami-first-run-actions');
    const createBtn = createButton({
      label: `+ ${t.t('firstRun.create_first_carnet')}`,
      variant: 'primary',
      className: 'cami-first-run-create-btn',
      onClick: () => props.onCreateFirstCarnet(),
    });
    createBtn.element.setAttribute('data-first-run-action', 'create-carnet');
    createBtn.mount(actionsWrap);
    mountedButtons.push(createBtn);

    const importBtn = createButton({
      label: t.t('firstRun.import_backup'),
      variant: 'neutral',
      className: 'cami-first-run-import-btn',
      onClick: () => props.onImportBackup(),
    });
    importBtn.element.setAttribute('data-first-run-action', 'import-backup');
    importBtn.mount(actionsWrap);
    mountedButtons.push(importBtn);
    section.appendChild(actionsWrap);

    const guideLink = mkEl(doc, 'a', 'cami-first-run-guide-link', `${t.t('firstRun.guide_link')} ↗`) as HTMLAnchorElement;
    guideLink.href = GUIDE_HREF;
    guideLink.setAttribute('href', GUIDE_HREF);
    guideLink.target = '_blank';
    guideLink.setAttribute('target', '_blank');
    guideLink.rel = 'noopener noreferrer';
    guideLink.setAttribute('rel', 'noopener noreferrer');
    guideLink.setAttribute('data-first-run-guide', 'true');
    section.appendChild(guideLink);

    if (!isStandaloneMode(props.isStandalone, props.win)) {
      const installBox = mkEl(doc, 'aside', 'cami-first-run-install');
      installBox.setAttribute('data-install-advice', 'true');
      installBox.appendChild(mkEl(doc, 'p', 'cami-first-run-install-text', t.t('firstRun.install_advice')));

      const hasInstallPrompt = Boolean(props.canPromptInstall || currentPromptEvent);
      if (hasInstallPrompt) {
        const installBtn = createButton({
          label: t.t('firstRun.install_button'),
          variant: 'neutral',
          className: 'cami-first-run-install-btn',
          onClick: () => {
            if (currentPromptEvent) void currentPromptEvent.prompt();
            props.onInstallClick?.();
          },
        });
        installBtn.element.setAttribute('data-first-run-action', 'install-app');
        installBtn.mount(installBox);
        mountedButtons.push(installBtn);
      }

      if (detectIosSafari(props.isIosSafari, props.userAgent)) {
        const iosHint = mkEl(doc, 'p', 'cami-first-run-ios-hint', t.t('firstRun.install_ios_hint'));
        iosHint.setAttribute('data-ios-install-hint', 'true');
        installBox.appendChild(iosHint);
      }

      section.appendChild(installBox);
    }
  }

  render();

  return {
    get element(): HTMLElement {
      return section;
    },
    mount(container): void {
      container.appendChild(section);
      render();
    },
    unmount(): void {
      for (const btn of mountedButtons) btn.unmount();
      mountedButtons = [];
      if (section.parentNode) section.parentNode.removeChild(section);
    },
    setInstallPrompt(promptEvent): void {
      currentPromptEvent = promptEvent;
      render();
    },
  };
}
