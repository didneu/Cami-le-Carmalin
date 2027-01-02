/**
 * @file src/renderer/templateNoticeModal.ts
 * @description Modale DOM pur de notice particulière d'un modèle (`C4-12` / `C4-14`),
 *   séparée de `templateRegistry.ts` pour garder `ui-kit/modal.ts` hors du bundle boot.
 */

import type { CarnetBlueprint } from '../contracts/plugins.ts';
import { i18n } from '../i18n/i18n.ts';
import { createButton } from '../ui-kit/button.ts';
import { resolveDoc } from '../ui-kit/domUtils.ts';
import { createModal, type ModalController } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';

export interface OpenTemplateNoticeModalOptions {
  readonly blueprint: CarnetBlueprint;
  readonly userProfile?: {
    readonly dismissedTemplateNotices?: readonly string[];
  } | null;
  readonly ignoreDismissed?: boolean;
  readonly onDismissTemplateNotice?: (templateId: string) => void | Promise<void>;
  readonly currentTheme?: string;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
}

const NOTICE_HTML_ID_REGEX = /^[a-z0-9-]+$/;
const ALLOWED_THEMES: ReadonlySet<string> = new Set(['dark', 'forest', 'light', 'leger']);

/** Modale DOM pur de notice particulière du modèle (`C4-12` / `C4-14`). */
export function openTemplateFirstOpenNoticeModal(
  opts: OpenTemplateNoticeModalOptions
): ModalController | null {
  const { blueprint, userProfile } = opts;
  if (opts.ignoreDismissed !== true && userProfile?.dismissedTemplateNotices?.includes(blueprint.templateId)) {
    return null;
  }
  if (!NOTICE_HTML_ID_REGEX.test(blueprint.noticeHtmlId)) {
    return null;
  }

  const activeDoc = resolveDoc(opts.doc, 'openTemplateFirstOpenNoticeModal');
  const safeTheme = opts.currentTheme && ALLOWED_THEMES.has(opts.currentTheme) ? opts.currentTheme : 'light';

  const container = activeDoc.createElement('div');
  container.className = 'cami-template-notice-container';

  const descEl = activeDoc.createElement('p');
  descEl.className = 'cami-template-notice-desc';
  descEl.textContent = i18n.t(blueprint.descriptionKey);
  container.appendChild(descEl);

  const linkWrap = activeDoc.createElement('div');
  linkWrap.className = 'cami-template-notice-link-wrap';

  const tplPrefix = blueprint.i18nPrefix?.trim() || `template.${blueprint.templateId}`;
  const openFullKey = `${tplPrefix}.notice_open_full`;
  const openFullTxt = i18n.t(openFullKey);
  const noticeLink = activeDoc.createElement('a');
  noticeLink.href = `./docs/notices/${blueprint.noticeHtmlId}.html?theme=${safeTheme}`;
  noticeLink.target = '_blank';
  noticeLink.rel = 'noopener noreferrer';
  noticeLink.className = 'cami-template-notice-link';
  noticeLink.textContent = openFullTxt !== openFullKey
    ? openFullTxt
    : i18n.t('template.notice_default_open_full');
  linkWrap.appendChild(noticeLink);
  container.appendChild(linkWrap);

  const dismissWrap = activeDoc.createElement('label');
  dismissWrap.className = 'cami-template-notice-dismiss';

  const checkbox = activeDoc.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.setAttribute('type', 'checkbox');
  checkbox.className = 'cami-template-notice-checkbox';
  dismissWrap.appendChild(checkbox);

  const dismissKey = `${tplPrefix}.notice_dont_show_again`;
  const dismissTxt = i18n.t(dismissKey);
  const dismissText = activeDoc.createElement('span');
  dismissText.className = 'cami-template-notice-dismiss-text';
  dismissText.textContent = dismissTxt !== dismissKey
    ? dismissTxt
    : i18n.t('template.notice_default_dont_show_again');
  dismissWrap.appendChild(dismissText);
  container.appendChild(dismissWrap);

  const footer = activeDoc.createElement('div');
  footer.className = 'cami-template-notice-footer';

  const titleKey = `${tplPrefix}.notice_title`;
  const translatedTitle = i18n.t(titleKey);
  const title = translatedTitle !== titleKey ? translatedTitle : i18n.t(blueprint.titleKey);

  let modal!: ModalController;
  const confirmBtn = createButton({
    doc: activeDoc,
    label: i18n.t('action.close'),
    variant: 'primary',
    onClick: () => void modal.close('programmatic'),
  });
  confirmBtn.mount(footer);

  modal = createModal({
    title,
    content: container,
    footer,
    doc: activeDoc,
    stack: opts.stack,
    toneId: blueprint.defaultToneId,
    onClose: () => {
      confirmBtn.unmount();
      if (checkbox.checked) {
        void opts.onDismissTemplateNotice?.(blueprint.templateId);
      }
    },
  });

  modal.open();
  return modal;
}
