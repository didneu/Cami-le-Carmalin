/**
 * @file src/ui-kit/voiceQuickCreateModal.ts
 * @description Modale de repli saisie rapide « Nouveau » pour la dictée vocale (4.1e, Choix A)
 *   et bandeau d'écoute actif non-bloquant annulable (`AbortSignal`).
 *   - Utilise `createModal` + `NavigationOverlayStack` (`Échap`, focus restauré, verrou `inFlight`).
 *   - Zéro `window.alert`, zéro couleur en dur, `100 %` `i18n` (`4B`).
 */

import type { I18nContract } from '../contracts/workers.ts';
import { i18n } from '../i18n/i18n.ts';
import { createIconSvg } from '../theme/icons.ts';
import { createButton, type ButtonController } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import { createModal, type ModalController } from './modal.ts';
import type { NavigationOverlayStack } from './modalStack.ts';

/** Motifs explicites de repli vers la saisie rapide « Nouveau ». */
export type VoiceFallbackReason =
  | 'not-allowed'
  | 'service-not-allowed'
  | 'network'
  | 'no-speech'
  | 'audio-capture'
  | 'offline'
  | 'timeout'
  | 'start-error'
  | 'unsupported'
  | 'stopped'
  | 'unknown';

const REASON_KEY_MAP: Readonly<Record<VoiceFallbackReason, string>> = {
  'not-allowed': 'voice.reason_not_allowed',
  'service-not-allowed': 'voice.reason_service_not_allowed',
  network: 'voice.reason_network',
  'no-speech': 'voice.reason_no_speech',
  'audio-capture': 'voice.reason_audio_capture',
  offline: 'voice.reason_offline',
  timeout: 'voice.reason_timeout',
  'start-error': 'voice.reason_start_error',
  unsupported: 'voice.reason_unsupported',
  stopped: 'voice.reason_stopped',
  unknown: 'voice.reason_unknown',
};

/** Retourne la clé `i18n` décrivant le motif de repli vocal. */
export function resolveVoiceFallbackReasonKey(reason: VoiceFallbackReason): string {
  return REASON_KEY_MAP[reason] ?? REASON_KEY_MAP.unknown;
}

/** Options de la modale de repli saisie rapide « Nouveau ». */
export interface VoiceQuickCreateModalOptions {
  readonly reason: VoiceFallbackReason;
  readonly initialText?: string;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18nService?: I18nContract;
  readonly signal?: AbortSignal;
  readonly onCreate: (title: string) => Promise<boolean | void> | boolean | void;
  readonly onRetryMic?: () => void;
  readonly onCancel?: () => void;
}

/** Options du bandeau d'écoute vocale actif non-bloquant. */
export interface VoiceListeningBannerOptions {
  readonly doc?: Document;
  readonly i18nService?: I18nContract;
  readonly signal?: AbortSignal;
  readonly triggerEl?: HTMLElement | null;
  readonly onStop: () => void;
}

/** Contrôleur du bandeau d'écoute vocale actif. */
export interface VoiceListeningBannerController {
  readonly element: HTMLElement;
  setInterimText(text: string): void;
  setStatusText(text: string): void;
  dispose(): void;
}

/**
 * Ouvre la modale de repli saisie rapide « Nouveau » et résout `true` si un élément
 * a été créé, `false` en cas d'annulation ou de fermeture (`Échap`, `×`, backdrop, abort).
 */
export function openVoiceQuickCreateModal(options: VoiceQuickCreateModalOptions): Promise<boolean> {
  const doc = resolveDoc(options.doc, 'openVoiceQuickCreateModal');
  const i18nSvc = options.i18nService ?? i18n;

  if (options.signal?.aborted) {
    options.onCancel?.();
    return Promise.resolve(false);
  }

  return new Promise<boolean>((resolve) => {
    let settled = false;
    let inFlight = false;
    let closingAfterSave = false;
    let modal: ModalController | null = null;
    let retryBtn: ButtonController | null = null;
    let cancelBtn: ButtonController | null = null;
    let submitBtn: ButtonController | null = null;

    const finish = (created: boolean): void => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener('abort', onExternalAbort);
      input.removeEventListener('keydown', onInputKeyDown);
      input.removeEventListener('input', onInputChange);
      retryBtn?.unmount();
      cancelBtn?.unmount();
      submitBtn?.unmount();
      if (!created) {
        options.onCancel?.();
      }
      resolve(created);
    };

    const content = mkEl(doc, 'div', 'cami-voice-fallback-body');
    content.setAttribute('data-voice-fallback-modal', 'true');
    content.setAttribute('data-voice-fallback-reason', options.reason);

    const reasonCallout = mkEl(doc, 'div', 'cami-callout-explain cami-voice-fallback-reason');
    reasonCallout.setAttribute('role', 'note');
    reasonCallout.appendChild(
      mkEl(doc, 'p', 'cami-voice-fallback-reason-text', i18nSvc.t(resolveVoiceFallbackReasonKey(options.reason)))
    );
    reasonCallout.appendChild(
      mkEl(doc, 'p', 'cami-voice-fallback-hint', i18nSvc.t('voice.fallback_hint'))
    );
    content.appendChild(reasonCallout);

    const fieldWrap = mkEl(doc, 'div', 'cami-field cami-voice-fallback-field');
    const inputId = 'cami-voice-quick-title-input';
    const labelEl = mkEl(doc, 'label', 'cami-field-label', i18nSvc.t('voice.fallback_input_label'));
    labelEl.setAttribute('for', inputId);
    fieldWrap.appendChild(labelEl);

    const input = mkEl(doc, 'input', 'cami-field-control cami-voice-fallback-input') as HTMLInputElement;
    input.id = inputId;
    input.type = 'text';
    input.setAttribute('type', 'text');
    input.setAttribute('data-voice-fallback-input', 'true');
    input.setAttribute('placeholder', i18nSvc.t('voice.fallback_input_placeholder'));
    input.value = (options.initialText ?? '').replace(/\s+/g, ' ').trim();
    fieldWrap.appendChild(input);

    const errorEl = mkEl(doc, 'p', 'cami-voice-fallback-error');
    errorEl.setAttribute('role', 'alert');
    errorEl.setAttribute('data-voice-fallback-error', 'true');
    errorEl.setAttribute('hidden', 'hidden');
    fieldWrap.appendChild(errorEl);

    content.appendChild(fieldWrap);

    const showError = (msg: string): void => {
      errorEl.textContent = msg;
      errorEl.removeAttribute('hidden');
      input.setAttribute('aria-invalid', 'true');
    };

    const clearError = (): void => {
      errorEl.textContent = '';
      errorEl.setAttribute('hidden', 'hidden');
      input.removeAttribute('aria-invalid');
    };

    const setBusy = (busy: boolean): void => {
      inFlight = busy;
      input.disabled = busy;
      submitBtn?.setLoading(busy);
      retryBtn?.setDisabled(busy);
      cancelBtn?.setDisabled(busy);
    };

    const handleSubmit = async (): Promise<void> => {
      if (settled || inFlight) return;
      const cleanTitle = input.value.replace(/\s+/g, ' ').trim();
      if (cleanTitle.length === 0) {
        showError(i18nSvc.t('voice.fallback_error_empty'));
        input.focus?.();
        return;
      }

      clearError();
      setBusy(true);
      try {
        const result = await options.onCreate(cleanTitle);
        if (result === false) {
          setBusy(false);
          showError(i18nSvc.t('voice.fallback_error_save'));
          input.focus?.();
          return;
        }
        closingAfterSave = true;
        if (modal) {
          await modal.close('programmatic');
        }
        finish(true);
      } catch {
        if (!settled) {
          setBusy(false);
          showError(i18nSvc.t('voice.fallback_error_save'));
          input.focus?.();
        }
      }
    };

    const handleCancel = (): void => {
      if (settled || inFlight) return;
      if (modal) {
        void modal.close('close_button');
      } else {
        finish(false);
      }
    };

    const onInputChange = (): void => {
      if (errorEl.textContent) clearError();
    };

    const onInputKeyDown = (ev: Event): void => {
      const keyEv = ev as KeyboardEvent;
      if (keyEv.key === 'Enter') {
        keyEv.preventDefault();
        void handleSubmit();
      }
    };

    const onExternalAbort = (): void => {
      if (settled) return;
      if (modal) {
        void modal.close('programmatic');
      } else {
        finish(false);
      }
    };

    const footer = mkEl(doc, 'div', 'cami-voice-fallback-footer');
    if (options.onRetryMic) {
      retryBtn = createButton({
        label: i18nSvc.t('voice.fallback_retry_mic'),
        variant: 'neutral',
        iconId: '26B',
        doc,
        onClick: () => {
          if (settled || inFlight) return;
          inFlight = true;
          options.onRetryMic?.();
          if (modal) {
            void modal.close('programmatic');
          } else {
            finish(false);
          }
        },
      });
      retryBtn.element.setAttribute('data-voice-fallback-retry', 'true');
      retryBtn.mount(footer);
    }

    cancelBtn = createButton({
      label: i18nSvc.t('voice.fallback_cancel'),
      variant: 'neutral',
      labelMode: 'text_only',
      doc,
      onClick: handleCancel,
    });
    cancelBtn.element.setAttribute('data-voice-fallback-cancel', 'true');
    cancelBtn.mount(footer);

    submitBtn = createButton({
      label: i18nSvc.t('voice.fallback_submit'),
      variant: 'primary',
      labelMode: 'text_only',
      doc,
      onClick: () => {
        void handleSubmit();
      },
    });
    submitBtn.element.setAttribute('data-voice-fallback-submit', 'true');
    submitBtn.mount(footer);

    input.addEventListener('keydown', onInputKeyDown);
    input.addEventListener('input', onInputChange);
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    modal = createModal({
      id: 'cami-modal-voice-quick-create',
      title: i18nSvc.t('voice.fallback_title'),
      content,
      footer,
      closeOnBackdrop: true,
      doc,
      stack: options.stack,
      className: 'cami-voice-fallback-modal',
      onClose: () => {
        if (!settled && !closingAfterSave) {
          finish(false);
        }
      },
    });

    modal.open();
    input.focus?.();
  });
}

/**
 * Affiche un bandeau flottant léger et non-bloquant signalant l'écoute active
 * avec transcription intermédiaire en direct et bouton « Arrêter ».
 */
export function openVoiceListeningBanner(
  options: VoiceListeningBannerOptions
): VoiceListeningBannerController {
  const doc = resolveDoc(options.doc, 'openVoiceListeningBanner');
  const i18nSvc = options.i18nService ?? i18n;
  let disposed = false;

  const bar = mkEl(doc, 'div', 'cami-voice-listening-bar cami-no-print');
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  bar.setAttribute('data-voice-listening-bar', 'true');

  const indicator = mkEl(doc, 'span', 'cami-voice-listening-icon');
  indicator.appendChild(createIconSvg('26B', { sizePx: 22, doc }));
  bar.appendChild(indicator);

  const textGroup = mkEl(doc, 'div', 'cami-voice-listening-text');
  const statusEl = mkEl(doc, 'strong', 'cami-voice-listening-status', i18nSvc.t('voice.listening_title'));
  const interimEl = mkEl(doc, 'span', 'cami-voice-listening-interim', i18nSvc.t('voice.listening_hint'));
  interimEl.setAttribute('data-voice-interim', 'true');
  textGroup.appendChild(statusEl);
  textGroup.appendChild(interimEl);
  bar.appendChild(textGroup);

  const stopBtn = createButton({
    label: i18nSvc.t('voice.listening_stop'),
    variant: 'danger',
    labelMode: 'text_only',
    doc,
    onClick: () => {
      if (!disposed) options.onStop();
    },
  });
  stopBtn.element.setAttribute('data-voice-stop', 'true');
  stopBtn.mount(bar);

  const onAbort = (): void => {
    dispose();
  };

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    options.signal?.removeEventListener('abort', onAbort);
    options.triggerEl?.classList.remove('cami-voice-btn--listening');
    options.triggerEl?.removeAttribute('aria-pressed');
    stopBtn.unmount();
    if (bar.parentNode) {
      bar.parentNode.removeChild(bar);
    }
  }

  options.triggerEl?.classList.add('cami-voice-btn--listening');
  options.triggerEl?.setAttribute('aria-pressed', 'true');
  options.signal?.addEventListener('abort', onAbort, { once: true });
  doc.body.appendChild(bar);

  return {
    get element(): HTMLElement {
      return bar;
    },
    setInterimText(text: string): void {
      if (disposed) return;
      const clean = text.replace(/\s+/g, ' ').trim();
      interimEl.textContent = clean.length > 0 ? clean : i18nSvc.t('voice.listening_hint');
    },
    setStatusText(text: string): void {
      if (disposed) return;
      statusEl.textContent = text;
    },
    dispose,
  };
}
