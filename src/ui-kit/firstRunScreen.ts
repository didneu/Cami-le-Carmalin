/**
 * @file src/ui-kit/firstRunScreen.ts
 * @description Écran d'Accueil premier lancement (`First-Run` Option 1, <= 270 lignes, REGLES_UI_UX.md §5.3) :
 *   - Symbole marque `.cami-first-run-logo` (sans dupliquer `#brand-logo` de l'en-tête)
 *   - Titre, badge version `v<appVersion>`, message gratuit à vie 100 % hors-ligne
 *   - Profil local rapide 100 % facultatif (Nom affiché + Adresse e-mail, zéro mot de passe/PIN) + mention confidentialité
 *   - 2 boutons majeurs : `[ + Créer mon premier Carnet ]` & `[ J'ai déjà mes données (Restaurer / Synchroniser) ]`
 *   - Lien Guide `<a href="./docs/mode-d-emploi.html" target="_blank" rel="noopener noreferrer">`
 *   - Conseil d'installation navigateur masqué strictement en mode `standalone`/natif.
 */

import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createIconSvg } from '../theme/icons.ts';
import { createButton, type ButtonController } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';

export interface BeforeInstallPromptLike {
  prompt(): Promise<unknown> | void;
}

export interface FirstRunProfileDraft {
  readonly displayName: string;
  readonly email: string;
}

export interface FirstRunScreenProps {
  readonly appVersion: string;
  readonly isStandalone?: boolean;
  readonly isIosSafari?: boolean;
  readonly canPromptInstall?: boolean;
  readonly installPromptEvent?: BeforeInstallPromptLike | null;
  readonly userAgent?: string;
  readonly initialProfile?: Partial<FirstRunProfileDraft>;
  readonly i18n?: I18nContract;
  readonly doc?: Document;
  readonly win?: Window;
  readonly onProfileChange?: (draft: FirstRunProfileDraft) => void;
  readonly onCreateFirstCarnet: (profileDraft?: FirstRunProfileDraft) => void;
  readonly onRestoreOrSync?: () => void;
  readonly onImportBackup: () => void;
  readonly onInstallClick?: () => void;
}

export interface FirstRunScreenController {
  readonly element: HTMLElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  setInstallPrompt(promptEvent: BeforeInstallPromptLike | null): void;
  getProfileDraft(): FirstRunProfileDraft;
}

const GUIDE_HREF = './docs/mode-d-emploi.html';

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
  const doc = resolveDoc(props.doc, 'createFirstRunScreen');
  const t = props.i18n ?? defaultI18n;
  let currentPromptEvent = props.installPromptEvent ?? null;
  let mountedButtons: ButtonController[] = [];
  let mountedFields: FieldController[] = [];
  let displayNameField: FieldController | null = null;
  let emailField: FieldController | null = null;
  let installSlotEl: HTMLElement | null = null;
  let installBtnCtrl: ButtonController | null = null;

  let draft: FirstRunProfileDraft = {
    displayName: typeof props.initialProfile?.displayName === 'string' ? props.initialProfile.displayName : '',
    email: typeof props.initialProfile?.email === 'string' ? props.initialProfile.email : '',
  };

  const section = mkEl(doc, 'section', 'cami-first-run') as HTMLElement;
  section.setAttribute('aria-label', t.t('firstRun.welcome_title'));

  function syncDraftFromFields(): void {
    const nextDisplayName = displayNameField ? String(displayNameField.getValue()) : draft.displayName;
    const nextEmail = emailField ? String(emailField.getValue()) : draft.email;
    if (nextDisplayName !== draft.displayName || nextEmail !== draft.email) {
      draft = { displayName: nextDisplayName, email: nextEmail };
    }
  }

  function updateDraftField(field: 'displayName' | 'email', rawValue: string): void {
    if (draft[field] === rawValue) return;
    draft = { ...draft, [field]: rawValue };
    props.onProfileChange?.({ displayName: draft.displayName, email: draft.email });
  }

  function teardownInstallSlot(): void {
    installBtnCtrl?.unmount();
    installBtnCtrl = null;
    installSlotEl?.replaceChildren();
  }

  function teardownControls(): void {
    syncDraftFromFields();
    teardownInstallSlot();
    installSlotEl = null;
    for (const field of mountedFields) field.unmount();
    for (const btn of mountedButtons) btn.unmount();
    mountedFields = [];
    mountedButtons = [];
    displayNameField = null;
    emailField = null;
  }

  function renderInstallSlot(): void {
    if (!installSlotEl) return;
    teardownInstallSlot();
    if (isStandaloneMode(props.isStandalone, props.win)) return;
    const installBox = mkEl(doc, 'aside', 'cami-first-run-install');
    installBox.setAttribute('data-install-advice', 'true');
    installBox.appendChild(mkEl(doc, 'p', 'cami-first-run-install-text', t.t('firstRun.install_advice')));
    if (props.canPromptInstall || currentPromptEvent) {
      const installBtn = createButton({
        label: t.t('firstRun.install_button'), variant: 'neutral',
        className: 'cami-first-run-install-btn', doc,
        onClick: () => {
          if (currentPromptEvent) void currentPromptEvent.prompt();
          props.onInstallClick?.();
        },
      });
      installBtn.element.setAttribute('data-first-run-action', 'install-app');
      installBtn.mount(installBox);
      installBtnCtrl = installBtn;
    }
    if (detectIosSafari(props.isIosSafari, props.userAgent)) {
      const iosHint = mkEl(doc, 'p', 'cami-first-run-ios-hint', t.t('firstRun.install_ios_hint'));
      iosHint.setAttribute('data-ios-install-hint', 'true');
      installBox.appendChild(iosHint);
    }
    installSlotEl.appendChild(installBox);
  }

  function render(): void {
    teardownControls();
    section.replaceChildren();

    section.appendChild(createIconSvg('cami-ico-brand-logo', {
      sizePx: 64, className: 'cami-first-run-logo', ariaLabel: t.t('app.name'), doc,
    }));
    section.appendChild(mkEl(doc, 'span', 'cami-badge cami-first-run-version', `v${props.appVersion}`));
    section.appendChild(mkEl(doc, 'h1', 'cami-first-run-title', t.t('firstRun.welcome_title')));
    section.appendChild(mkEl(doc, 'p', 'cami-first-run-subtitle', t.t('firstRun.welcome_subtitle')));
    section.appendChild(mkEl(doc, 'p', 'cami-first-run-promise', t.t('firstRun.free_promise')));

    const profileBox = mkEl(doc, 'section', 'cami-first-run-profile');
    profileBox.setAttribute('data-first-run-profile', 'true');
    profileBox.appendChild(mkEl(doc, 'h2', 'cami-first-run-profile-title', t.t('firstRun.quick_profile_title')));

    const profileGrid = mkEl(doc, 'div', 'cami-first-run-profile-grid');
    displayNameField = createField({
      name: 'first_run_display_name', label: t.t('modal1.display_name'), control: 'text',
      value: draft.displayName, placeholder: t.t('firstRun.display_name_placeholder'), doc,
      onInput: (val) => updateDraftField('displayName', String(val)),
      onChange: (val) => updateDraftField('displayName', String(val)),
    });
    displayNameField.control.setAttribute('autocomplete', 'name');
    displayNameField.mount(profileGrid);
    mountedFields.push(displayNameField);

    emailField = createField({
      name: 'first_run_email', label: t.t('modal1.email'), control: 'text',
      value: draft.email, placeholder: t.t('firstRun.email_placeholder'), doc,
      onInput: (val) => updateDraftField('email', String(val)),
      onChange: (val) => updateDraftField('email', String(val)),
    });
    (emailField.control as HTMLInputElement).type = 'email';
    emailField.control.setAttribute('type', 'email');
    emailField.control.setAttribute('autocomplete', 'email');
    emailField.mount(profileGrid);
    mountedFields.push(emailField);

    profileBox.appendChild(profileGrid);
    const privacyNotice = mkEl(doc, 'p', 'cami-profile-privacy-notice', t.t('profile.local_privacy_notice'));
    privacyNotice.setAttribute('data-privacy-notice', 'profile-local');
    profileBox.appendChild(privacyNotice);
    section.appendChild(profileBox);

    const actionsWrap = mkEl(doc, 'div', 'cami-first-run-actions');
    const createBtn = createButton({
      label: `+ ${t.t('firstRun.create_first_carnet')}`, variant: 'primary',
      className: 'cami-first-run-create-btn', doc,
      onClick: () => {
        syncDraftFromFields();
        props.onCreateFirstCarnet({ displayName: draft.displayName.trim(), email: draft.email.trim() });
      },
    });
    createBtn.element.setAttribute('data-first-run-action', 'create-carnet');
    createBtn.mount(actionsWrap);
    mountedButtons.push(createBtn);

    const importBtn = createButton({
      label: t.t('firstRun.import_backup'), variant: 'neutral',
      className: 'cami-first-run-import-btn', doc,
      onClick: () => props.onImportBackup(),
    });
    importBtn.element.setAttribute('data-first-run-action', 'import-backup');
    importBtn.mount(actionsWrap);
    mountedButtons.push(importBtn);

    const restoreBtn = createButton({
      label: t.t('firstRun.restore_or_sync'), variant: 'neutral',
      className: 'cami-first-run-restore-btn', doc,
      onClick: () => (props.onRestoreOrSync ? props.onRestoreOrSync() : props.onImportBackup()),
    });
    restoreBtn.element.setAttribute('data-first-run-action', 'restore-sync');
    restoreBtn.mount(actionsWrap);
    mountedButtons.push(restoreBtn);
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

    installSlotEl = mkEl(doc, 'div', 'cami-first-run-install-slot');
    section.appendChild(installSlotEl);
    renderInstallSlot();
  }

  render();

  return {
    get element(): HTMLElement { return section; },
    mount(container): void {
      if (mountedButtons.length === 0 && mountedFields.length === 0) render();
      container.appendChild(section);
    },
    unmount(): void {
      teardownControls();
      section.replaceChildren();
      if (section.parentNode) section.parentNode.removeChild(section);
    },
    setInstallPrompt(promptEvent): void {
      currentPromptEvent = promptEvent;
      renderInstallSlot();
    },
    getProfileDraft(): FirstRunProfileDraft {
      syncDraftFromFields();
      return { displayName: draft.displayName, email: draft.email };
    },
  };
}
