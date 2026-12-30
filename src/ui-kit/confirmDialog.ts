/**
 * @file src/ui-kit/confirmDialog.ts
 * @description Primitive `ConfirmDialog` DOM pur TypeScript (<= 240 lignes)
 *   pour confirmations simples et doubles confirmations obligatoires sans jamais
 *   recourir à `window.alert()`, `window.confirm()` ni `window.open()` (REGLES_UI_UX.md §3.2).
 */

import { i18n } from '../i18n/i18n.ts';
import { createButton, type ButtonController } from './button.ts';
import { resolveDoc } from './domUtils.ts';
import {
  navigationOverlayStack,
  type NavigationOverlayStack,
  type OverlayCloseReason,
} from './modalStack.ts';

export interface ConfirmDialogOptions {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly destructive?: boolean;
  readonly doubleConfirm?: boolean;
  readonly step1ContinueLabel?: string;
  readonly step2Message?: string;
  readonly step2ConfirmLabel?: string;
  readonly closeOnBackdrop?: boolean;
  readonly id?: string;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
}

let confirmSeq = 0;

export function openConfirmDialog(options: ConfirmDialogOptions): Promise<boolean> {
  const activeDoc = resolveDoc(options.doc, 'openConfirmDialog');
  const overlayStack = options.stack ?? navigationOverlayStack;
  const dialogId = options.id ?? `cami-confirm-${++confirmSeq}`;
  const titleId = `${dialogId}-title`;
  const descId = `${dialogId}-desc`;
  const closeOnBackdrop = options.closeOnBackdrop ?? true;
  const isDouble = Boolean(options.doubleConfirm);
  const isDestructive = Boolean(options.destructive);

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let step: 1 | 2 = 1;
    let pointerDownSeen = false;
    let pointerDownOnBackdrop = false;
    const mountedButtons: ButtonController[] = [];

    const backdrop = activeDoc.createElement('div') as HTMLDivElement;
    backdrop.className = 'cami-modal-backdrop cami-confirm-backdrop';
    backdrop.setAttribute('data-confirm-dialog', 'true');
    backdrop.setAttribute('data-modal-id', dialogId);

    const dialog = activeDoc.createElement('div') as HTMLDivElement;
    dialog.className = 'cami-modal cami-confirm-dialog';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', titleId);
    dialog.setAttribute('aria-describedby', descId);
    if (isDouble) {
      dialog.setAttribute('data-double-confirm', 'true');
      dialog.setAttribute('data-confirm-step', '1');
    }

    const header = activeDoc.createElement('header');
    header.className = 'cami-modal-header';

    const titleEl = activeDoc.createElement('h2');
    titleEl.className = 'cami-modal-title';
    titleEl.id = titleId;
    titleEl.textContent = options.title;

    const closeBtn = activeDoc.createElement('button') as HTMLButtonElement;
    closeBtn.type = 'button';
    closeBtn.className = 'btn-modal-close';
    closeBtn.setAttribute('aria-label', i18n.t('action.close'));
    closeBtn.setAttribute('title', i18n.t('action.close'));
    closeBtn.textContent = '×';

    header.appendChild(titleEl);
    header.appendChild(closeBtn);

    const body = activeDoc.createElement('div');
    body.className = 'cami-modal-body';

    const messageEl = activeDoc.createElement('p');
    messageEl.className = 'cami-confirm-message';
    messageEl.id = descId;
    messageEl.textContent = options.message;
    body.appendChild(messageEl);

    const step2Host = activeDoc.createElement('div');
    step2Host.className = 'cami-confirm-step-host';
    if (isDouble) {
      const hintEl = activeDoc.createElement('p');
      hintEl.className = 'cami-callout-explain';
      hintEl.textContent = i18n.t('modal.double_confirm_hint');
      step2Host.appendChild(hintEl);
    }
    body.appendChild(step2Host);

    const footer = activeDoc.createElement('footer');
    footer.className = 'cami-modal-footer';

    dialog.appendChild(header);
    dialog.appendChild(body);
    dialog.appendChild(footer);
    backdrop.appendChild(dialog);

    function clearFooterButtons(): void {
      for (const btn of mountedButtons) {
        btn.unmount();
      }
      mountedButtons.length = 0;
      footer.replaceChildren();
    }

    function cleanup(reason: OverlayCloseReason): void {
      pointerDownSeen = false;
      pointerDownOnBackdrop = false;
      closeBtn.removeEventListener('click', onCloseClick);
      backdrop.removeEventListener('pointerdown', onBackdropPointerDown);
      backdrop.removeEventListener('mousedown', onBackdropPointerDown);
      backdrop.removeEventListener('click', onBackdropClick);
      clearFooterButtons();
      if (backdrop.parentNode) {
        backdrop.parentNode.removeChild(backdrop);
      }
      overlayStack.pop(dialogId, reason);
    }

    function settle(result: boolean, reason: OverlayCloseReason): void {
      if (settled) return;
      settled = true;
      cleanup(reason);
      resolve(result);
    }

    const onCloseClick = (): void => {
      settle(false, 'close_button');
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
        settle(false, 'backdrop');
      }
    };

    function renderFooter(): void {
      clearFooterButtons();

      const cancelBtn = createButton({
        label: options.cancelLabel ?? i18n.t('action.cancel'),
        variant: 'neutral',
        doc: activeDoc,
        onClick: () => settle(false, 'close_button'),
      });
      cancelBtn.element.setAttribute('data-confirm-action', 'cancel');
      cancelBtn.mount(footer);
      mountedButtons.push(cancelBtn);

      if (isDouble && step === 1) {
        const continueBtn = createButton({
          label: options.step1ContinueLabel ?? i18n.t('confirm.continue'),
          variant: isDestructive ? 'danger' : 'primary',
          doc: activeDoc,
          onClick: () => {
            step = 2;
            dialog.setAttribute('data-confirm-step', '2');
            step2Host.replaceChildren();
            const warnEl = activeDoc.createElement('p');
            warnEl.className = 'cami-callout-explain';
            warnEl.setAttribute('data-confirm-step-panel', '2');
            warnEl.textContent = options.step2Message ?? i18n.t('confirm.final_warning');
            step2Host.appendChild(warnEl);
            renderFooter();
          },
        });
        continueBtn.element.setAttribute('data-confirm-action', 'continue');
        continueBtn.mount(footer);
        mountedButtons.push(continueBtn);
      } else {
        const finalLabel = isDouble
          ? (options.step2ConfirmLabel ?? options.confirmLabel ?? i18n.t('confirm.final_button'))
          : (options.confirmLabel ?? i18n.t('action.confirm'));
        const confirmBtn = createButton({
          label: finalLabel,
          variant: isDestructive || isDouble ? 'danger' : 'primary',
          doc: activeDoc,
          onClick: () => settle(true, 'programmatic'),
        });
        confirmBtn.element.setAttribute(
          'data-confirm-action',
          isDouble ? 'confirm-final' : 'confirm'
        );
        confirmBtn.mount(footer);
        mountedButtons.push(confirmBtn);
        if (isDouble && step === 2) {
          cancelBtn.element.focus();
        }
      }
    }

    renderFooter();
    closeBtn.addEventListener('click', onCloseClick);
    backdrop.addEventListener('pointerdown', onBackdropPointerDown);
    backdrop.addEventListener('mousedown', onBackdropPointerDown);
    backdrop.addEventListener('click', onBackdropClick);

    activeDoc.body.appendChild(backdrop);

    overlayStack.push({
      id: dialogId,
      kind: 'modal',
      container: backdrop,
      isFormModal: false,
      onRequestClose: (reason) => {
        settle(false, reason);
      },
    });
  });
}
