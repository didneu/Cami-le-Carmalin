/**
 * @file src/ui-kit/elementEditorDraftBanner.ts
 * @description Bandeau discret de reprise/rejet de brouillon affiché en haut de la modale
 *   d'édition d'élément lorsqu'un brouillon non enregistré est retrouvé (`ui-kit`, `<= 4 Ko`).
 */

import { i18n } from '../i18n/i18n.ts';
import { createButton, type ButtonController } from './button.ts';
import { mkEl } from './domUtils.ts';

export interface ElementEditorDraftBannerHandle {
  readonly element: HTMLDivElement;
  dispose(): void;
}

export interface ElementEditorDraftBannerParams {
  readonly doc: Document;
  readonly onRestore: () => void;
  readonly onDiscard: () => void;
}

/** Construit le bandeau accessible « Un brouillon non enregistré a été retrouvé ». */
export function createElementEditorDraftBanner(
  params: ElementEditorDraftBannerParams
): ElementEditorDraftBannerHandle {
  const { doc } = params;
  const banner = mkEl(doc, 'div', 'cami-callout-explain cami-editor-draft-banner') as HTMLDivElement;
  banner.setAttribute('role', 'status');
  banner.setAttribute('data-editor-draft-banner', 'true');

  const msgEl = mkEl(
    doc,
    'span',
    'cami-editor-draft-banner-text',
    i18n.t('editor.draft_found_message')
  );
  banner.appendChild(msgEl);

  const actions = mkEl(doc, 'div', 'cami-editor-draft-banner-actions');
  const buttons: ButtonController[] = [];

  const restoreBtn = createButton({
    label: i18n.t('editor.draft_restore_button'),
    variant: 'primary',
    doc,
    onClick: params.onRestore,
  });
  restoreBtn.element.setAttribute('data-editor-draft-action', 'restore');
  restoreBtn.mount(actions);
  buttons.push(restoreBtn);

  const discardBtn = createButton({
    label: i18n.t('editor.draft_discard_button'),
    variant: 'neutral',
    doc,
    onClick: params.onDiscard,
  });
  discardBtn.element.setAttribute('data-editor-draft-action', 'discard');
  discardBtn.mount(actions);
  buttons.push(discardBtn);

  banner.appendChild(actions);

  return {
    element: banner,
    dispose(): void {
      while (buttons.length > 0) buttons.pop()?.unmount();
      if (banner.parentNode) banner.parentNode.removeChild(banner);
    },
  };
}
