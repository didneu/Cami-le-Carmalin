/**
 * @file src/ui-kit/modal.ts
 * @description Primitive `Modal` DOM pur TypeScript (<= 300 lignes)
 *   du socle UI-Kit de « Cami le Carmalin » (REGLES_UI_UX.md §2.6, §3.1, §3.3).
 *   - Badge de portée ou tampon de contexte Carnet (`Nouvel élément ▸ [Nom]`)
 *   - Croix `×` (`.btn-modal-close`, >= 44×44 px), fermeture backdrop, FocusTrap & 5C
 *   - Garde-fou anti-perte sur formulaire modifié (`dirty`) via `ConfirmDialog`
 *     avec protection anti-réentrance contre les appels concurrents à `close()`.
 */

import type { CarnetToneId, SettingsScopeId } from '../contracts/core.ts';
import { i18n } from '../i18n/i18n.ts';
import { createBadge, type BadgeController } from './badge.ts';
import { openConfirmDialog } from './confirmDialog.ts';
import { resolveDoc } from './domUtils.ts';
import {
  navigationOverlayStack,
  type NavigationOverlayStack,
  type OverlayCloseReason,
} from './modalStack.ts';

export interface ModalScopeBadge {
  readonly scope: SettingsScopeId;
  readonly carnetName?: string;
}

export interface ModalProps {
  readonly id?: string;
  readonly title: string;
  readonly scopeBadge?: ModalScopeBadge;
  readonly contextStamp?: string;
  readonly content: HTMLElement;
  readonly footer?: HTMLElement;
  readonly isFormModal?: boolean;
  readonly isDirty?: () => boolean;
  readonly closeOnBackdrop?: boolean;
  readonly onSaveShortcut?: () => void;
  readonly onConfirmDiscard?: () => Promise<boolean>;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly stack?: NavigationOverlayStack;
  readonly doc?: Document;
  readonly className?: string;
  readonly toneId?: CarnetToneId;
}

export interface ModalController {
  open(): void;
  close(reason?: OverlayCloseReason): Promise<boolean>;
  setDirty(dirty: boolean): void;
  setTitle(title: string): void;
  isOpen(): boolean;
  readonly element: HTMLDivElement;
  readonly bodyElement: HTMLDivElement;
}

let modalSeq = 0;

export function createModal(props: ModalProps): ModalController {
  const activeDoc = resolveDoc(props.doc, 'createModal');
  const overlayStack = props.stack ?? navigationOverlayStack;
  const modalId = props.id ?? `cami-modal-${++modalSeq}`;
  const titleId = `${modalId}-title`;
  const closeOnBackdrop = props.closeOnBackdrop ?? true;

  let isOpenState = false;
  let manualDirty = false;
  let pendingClosePromise: Promise<boolean> | null = null;
  let scopeBadgeCtrl: BadgeController | null = null;
  let pointerDownSeen = false;
  let pointerDownOnBackdrop = false;

  const backdrop = activeDoc.createElement('div') as HTMLDivElement;
  backdrop.className = 'cami-modal-backdrop';
  backdrop.setAttribute('data-modal-id', modalId);

  const dialog = activeDoc.createElement('div') as HTMLDivElement;
  dialog.className = 'cami-modal';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', titleId);

  if (props.className) {
    for (const token of props.className.trim().split(/\s+/).filter(Boolean)) {
      dialog.classList.add(token);
    }
  }
  if (props.toneId) {
    dialog.setAttribute('data-carnet-tone', props.toneId);
  }

  const header = activeDoc.createElement('header');
  header.className = 'cami-modal-header';

  const headerMeta = activeDoc.createElement('div');
  headerMeta.className = 'cami-modal-header-meta';

  if (props.scopeBadge) {
    scopeBadgeCtrl = createBadge({
      kind: 'scope',
      scope: props.scopeBadge.scope,
      carnetName: props.scopeBadge.carnetName,
      doc: activeDoc,
    });
    scopeBadgeCtrl.mount(headerMeta);
  }

  if (props.contextStamp) {
    const stampEl = activeDoc.createElement('span');
    stampEl.className = 'cami-modal-context-stamp';
    stampEl.textContent = props.contextStamp;
    headerMeta.appendChild(stampEl);
  }

  const titleEl = activeDoc.createElement('h2');
  titleEl.className = 'cami-modal-title';
  titleEl.id = titleId;
  titleEl.textContent = props.title;
  headerMeta.appendChild(titleEl);

  const closeBtn = activeDoc.createElement('button') as HTMLButtonElement;
  closeBtn.type = 'button';
  closeBtn.className = 'btn-modal-close';
  closeBtn.setAttribute('aria-label', i18n.t('action.close'));
  closeBtn.setAttribute('title', i18n.t('action.close'));
  closeBtn.textContent = '×';

  header.appendChild(headerMeta);
  header.appendChild(closeBtn);

  const bodyElement = activeDoc.createElement('div') as HTMLDivElement;
  bodyElement.className = 'cami-modal-body';
  bodyElement.appendChild(props.content);

  dialog.appendChild(header);
  dialog.appendChild(bodyElement);

  if (props.footer) {
    const footerEl = activeDoc.createElement('footer');
    footerEl.className = 'cami-modal-footer';
    footerEl.appendChild(props.footer);
    dialog.appendChild(footerEl);
  }

  backdrop.appendChild(dialog);

  function checkDirty(): boolean {
    return manualDirty || Boolean(props.isDirty?.());
  }

  function confirmDiscard(): Promise<boolean> {
    if (props.onConfirmDiscard) {
      return props.onConfirmDiscard();
    }
    return openConfirmDialog({
      title: i18n.t('modal.dirty_title'),
      message: i18n.t('modal.dirty_message'),
      confirmLabel: i18n.t('modal.dirty_confirm'),
      cancelLabel: i18n.t('modal.dirty_stay'),
      destructive: true,
      doc: activeDoc,
      stack: overlayStack,
    });
  }

  const onCloseBtnClick = (): void => {
    void close('close_button');
  };

  const onBackdropPointerDown = (event: Event): void => {
    pointerDownSeen = true;
    pointerDownOnBackdrop = event.target === backdrop;
  };

  const onBackdropClick = (event: Event): void => {
    const startedInside = pointerDownSeen && !pointerDownOnBackdrop;
    pointerDownSeen = false;
    pointerDownOnBackdrop = false;
    if (closeOnBackdrop && event.target === backdrop && !startedInside) {
      void close('backdrop');
    }
  };

  function finalizeClose(reason: OverlayCloseReason): void {
    if (!isOpenState) return;
    isOpenState = false;
    pointerDownSeen = false;
    pointerDownOnBackdrop = false;
    closeBtn.removeEventListener('click', onCloseBtnClick);
    backdrop.removeEventListener('pointerdown', onBackdropPointerDown);
    backdrop.removeEventListener('mousedown', onBackdropPointerDown);
    backdrop.removeEventListener('click', onBackdropClick);
    if (scopeBadgeCtrl) {
      scopeBadgeCtrl.unmount();
    }
    if (backdrop.parentNode) {
      backdrop.parentNode.removeChild(backdrop);
    }
    overlayStack.pop(modalId, reason);
    props.onClose?.(reason);
  }

  function close(reason: OverlayCloseReason = 'programmatic'): Promise<boolean> {
    if (!isOpenState) {
      return Promise.resolve(true);
    }
    if (pendingClosePromise) {
      return pendingClosePromise;
    }

    const shouldGuardDirty = reason !== 'programmatic' && checkDirty();
    if (!shouldGuardDirty) {
      finalizeClose(reason);
      return Promise.resolve(true);
    }

    pendingClosePromise = (async () => {
      try {
        const confirmed = await confirmDiscard();
        if (!confirmed) {
          return false;
        }
        finalizeClose(reason);
        return true;
      } finally {
        pendingClosePromise = null;
      }
    })();

    return pendingClosePromise;
  }

  function open(): void {
    if (isOpenState) return;
    isOpenState = true;
    if (scopeBadgeCtrl && !scopeBadgeCtrl.element.parentNode) {
      headerMeta.insertBefore(scopeBadgeCtrl.element, headerMeta.firstChild ?? null);
    }
    pointerDownSeen = false;
    pointerDownOnBackdrop = false;
    closeBtn.addEventListener('click', onCloseBtnClick);
    backdrop.addEventListener('pointerdown', onBackdropPointerDown);
    backdrop.addEventListener('mousedown', onBackdropPointerDown);
    backdrop.addEventListener('click', onBackdropClick);
    activeDoc.body.appendChild(backdrop);

    overlayStack.push({
      id: modalId,
      kind: 'modal',
      container: backdrop,
      isFormModal: Boolean(props.isFormModal),
      isDirty: checkDirty,
      onSaveShortcut: props.onSaveShortcut,
      onRequestClose: async (reason) => {
        await close(reason);
      },
    });
  }

  return {
    open,
    close,
    setDirty(dirty: boolean): void {
      manualDirty = Boolean(dirty);
    },
    setTitle(title: string): void {
      titleEl.textContent = title;
    },
    isOpen(): boolean {
      return isOpenState;
    },
    get element(): HTMLDivElement {
      return backdrop;
    },
    get bodyElement(): HTMLDivElement {
      return bodyElement;
    },
  };
}
