/**
 * @file src/renderer/quickVoiceCreate.ts
 * @description Dictée vocale rapide « Nouveau » (`4.1e`, `import()` paresseux au clic).
 */

import type { SupportedLocale } from '../contracts/core.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n } from '../i18n/i18n.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  openVoiceListeningBanner,
  openVoiceQuickCreateModal,
  type VoiceFallbackReason,
  type VoiceListeningBannerController,
  type VoiceQuickCreateModalOptions,
} from '../ui-kit/voiceQuickCreateModal.ts';

/** Timeout d'inactivité borné par défaut (invariant `B1`). */
export const DEFAULT_VOICE_INACTIVITY_TIMEOUT_MS = 12_000;

interface SpeechAlternativeLike {
  readonly transcript?: string;
}

interface SpeechResultLike {
  readonly isFinal?: boolean;
  readonly length: number;
  readonly [index: number]: SpeechAlternativeLike | undefined;
}

interface SpeechResultListLike {
  readonly length: number;
  readonly [index: number]: SpeechResultLike | undefined;
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex?: number;
  readonly results?: SpeechResultListLike;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error?: string;
  readonly message?: string;
}

export interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop?(): void;
  abort?(): void;
}

export type SpeechRecognitionCtorLike = new () => SpeechRecognitionInstanceLike;

interface SpeechWindowLike {
  readonly SpeechRecognition?: SpeechRecognitionCtorLike;
  readonly webkitSpeechRecognition?: SpeechRecognitionCtorLike;
  readonly navigator?: { readonly onLine?: boolean };
}

/** Résultat terminal d'une session de dictée vocale rapide. */
export type QuickVoiceOutcome =
  | 'created'
  | 'fallback_created'
  | 'cancelled'
  | 'unsupported'
  | 'busy'
  | 'error';

export interface QuickVoiceCreateResult {
  readonly outcome: QuickVoiceOutcome;
  readonly transcript: string | null;
  readonly fallbackReason?: VoiceFallbackReason;
}

export type QuickVoiceSessionState = 'listening' | 'committing' | 'fallback' | 'idle';

export interface QuickVoiceCreateOptions {
  readonly win?: Window | SpeechWindowLike;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18nService?: I18nContract;
  readonly signal?: AbortSignal;
  readonly inactivityTimeoutMs?: number;
  readonly triggerEl?: HTMLElement | null;
  readonly onCreateNouveau: (title: string) => Promise<boolean | void> | boolean | void;
  readonly onStatusChange?: (state: QuickVoiceSessionState) => void;
  readonly onOpenFallback?: (opts: VoiceQuickCreateModalOptions) => Promise<boolean>;
}

const BCP47_BY_LOCALE: Readonly<Record<SupportedLocale, string>> = {
  fr: 'fr-FR',
  en: 'en-US',
  nl: 'nl-NL',
  de: 'de-DE',
  es: 'es-ES',
  it: 'it-IT',
};

let activeSessionAbort: AbortController | null = null;

function resolveSpeechCtor(win?: Window | SpeechWindowLike | null): SpeechRecognitionCtorLike | null {
  const target = (win ?? (typeof window !== 'undefined' ? window : null)) as SpeechWindowLike | null;
  if (!target) return null;
  const ctor = target.SpeechRecognition ?? target.webkitSpeechRecognition;
  return typeof ctor === 'function' ? ctor : null;
}

/** Vérifie la présence native de `SpeechRecognition` ou `webkitSpeechRecognition`. */
export function isSpeechRecognitionSupported(win?: Window | SpeechWindowLike | null): boolean {
  return resolveSpeechCtor(win) !== null;
}

/** Indique si une session vocale est actuellement active. */
export function isQuickVoiceSessionActive(): boolean {
  return activeSessionAbort !== null && !activeSessionAbort.signal.aborted;
}

/** Annule proprement l'éventuelle session vocale active. */
export function cancelActiveQuickVoiceSession(): void {
  activeSessionAbort?.abort();
}

/** Convertit la langue `i18n` courante en balise BCP 47 pour `SpeechRecognition.lang`. */
export function resolveSpeechRecognitionLang(locale?: string): string {
  const key = (locale ?? 'fr').toLowerCase().slice(0, 2) as SupportedLocale;
  return BCP47_BY_LOCALE[key] ?? 'fr-FR';
}

/** Normalise une transcription brute (espaces multiples et bordures). */
export function normalizeVoiceTranscript(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim();
}

/** Mappe un code d'erreur `SpeechRecognitionErrorEvent.error` vers un motif `i18n`. */
export function mapSpeechErrorToReason(errorCode?: string | null): VoiceFallbackReason | 'aborted' {
  switch (errorCode) {
    case 'not-allowed':
      return 'not-allowed';
    case 'service-not-allowed':
      return 'service-not-allowed';
    case 'network':
      return 'network';
    case 'no-speech':
      return 'no-speech';
    case 'audio-capture':
      return 'audio-capture';
    case 'aborted':
      return 'aborted';
    default:
      return 'unknown';
  }
}

function detachRecognitionHandlers(rec: SpeechRecognitionInstanceLike): void {
  rec.onaudiostart = null;
  rec.onspeechstart = null;
  rec.onresult = null;
  rec.onerror = null;
  rec.onend = null;
}

function stopRecognitionSafely(rec: SpeechRecognitionInstanceLike): void {
  try {
    if (typeof rec.abort === 'function') {
      rec.abort();
    } else if (typeof rec.stop === 'function') {
      rec.stop();
    }
  } catch {
    /* ignore teardown errors from SpeechRecognition */
  }
}

/**
 * Démarre une session unique de dictée vocale rapide « Nouveau » avec garde
 * anti-concurrence, nettoyage garanti (`finally`), timeout `12 s` et modale de repli.
 */
export async function startQuickVoiceCreate(
  options: QuickVoiceCreateOptions
): Promise<QuickVoiceCreateResult> {
  if (options.signal?.aborted) {
    return { outcome: 'cancelled', transcript: null };
  }
  if (isQuickVoiceSessionActive()) {
    return { outcome: 'busy', transcript: null };
  }

  const win = (options.win ?? (typeof window !== 'undefined' ? window : null)) as SpeechWindowLike | null;
  const i18nSvc = options.i18nService ?? i18n;
  const openFallback = options.onOpenFallback ?? openVoiceQuickCreateModal;
  const timeoutMs =
    typeof options.inactivityTimeoutMs === 'number' && options.inactivityTimeoutMs > 0
      ? options.inactivityTimeoutMs
      : DEFAULT_VOICE_INACTIVITY_TIMEOUT_MS;

  const sessionAbort = new AbortController();
  activeSessionAbort = sessionAbort;

  const onExternalAbort = (): void => {
    sessionAbort.abort();
  };
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });

  const openFallbackFlow = async (
    reason: VoiceFallbackReason,
    initialText?: string
  ): Promise<QuickVoiceCreateResult> => {
    if (sessionAbort.signal.aborted) {
      return { outcome: 'cancelled', transcript: null };
    }
    options.onStatusChange?.('fallback');
    let savedTitle: string | null = null;
    const created = await openFallback({
      reason,
      initialText,
      doc: options.doc,
      stack: options.stack,
      i18nService: i18nSvc,
      signal: sessionAbort.signal,
      onCreate: async (title: string) => {
        const res = await options.onCreateNouveau(title);
        if (res === false) return false;
        savedTitle = title;
        return true;
      },
    });
    if (created) {
      return { outcome: 'fallback_created', transcript: savedTitle, fallbackReason: reason };
    }
    return { outcome: 'cancelled', transcript: null, fallbackReason: reason };
  };

  let inactivityTimer: ReturnType<typeof setTimeout> | null = null;
  let banner: VoiceListeningBannerController | null = null;
  let rec: SpeechRecognitionInstanceLike | null = null;

  const clearInactivityTimer = (): void => {
    if (inactivityTimer !== null) {
      clearTimeout(inactivityTimer);
      inactivityTimer = null;
    }
  };

  const disposeBanner = (): void => {
    const active = banner;
    banner = null;
    active?.dispose();
  };

  try {
    if (win?.navigator?.onLine === false) {
      return await openFallbackFlow('offline');
    }

    const SpeechRec = resolveSpeechCtor(win);
    if (!SpeechRec) {
      return { outcome: 'unsupported', transcript: null };
    }

    let interimText = '';
    let sessionCommitted = false;
    let settled = false;

    const captureOutcome = await new Promise<
      | { kind: 'commit'; text: string }
      | { kind: 'fallback'; reason: VoiceFallbackReason; initialText: string }
      | { kind: 'cancelled' }
    >((resolveCapture) => {
      const resolveOnce = (
        val:
          | { kind: 'commit'; text: string }
          | { kind: 'fallback'; reason: VoiceFallbackReason; initialText: string }
          | { kind: 'cancelled' }
      ): void => {
        if (settled) return;
        settled = true;
        clearInactivityTimer();
        sessionAbort.signal.removeEventListener('abort', onSessionAbort);
        if (rec) {
          detachRecognitionHandlers(rec);
          stopRecognitionSafely(rec);
        }
        disposeBanner();
        resolveCapture(val);
      };

      const commitIfValid = (rawText: string): boolean => {
        const clean = normalizeVoiceTranscript(rawText);
        if (!clean || sessionCommitted || settled) return false;
        sessionCommitted = true;
        resolveOnce({ kind: 'commit', text: clean });
        return true;
      };

      const resetInactivityTimer = (): void => {
        clearInactivityTimer();
        inactivityTimer = setTimeout(() => {
          if (settled || sessionCommitted) return;
          if (interimText.length > 0) {
            commitIfValid(interimText);
            return;
          }
          resolveOnce({ kind: 'fallback', reason: 'timeout', initialText: '' });
        }, timeoutMs);
      };

      const onSessionAbort = (): void => {
        resolveOnce({ kind: 'cancelled' });
      };

      sessionAbort.signal.addEventListener('abort', onSessionAbort, { once: true });

      try {
        rec = new SpeechRec();
        rec.lang = resolveSpeechRecognitionLang(i18nSvc.getLocale());
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        rec.continuous = false;
      } catch {
        resolveOnce({ kind: 'fallback', reason: 'start-error', initialText: '' });
        return;
      }

      if (options.doc) {
        banner = openVoiceListeningBanner({
          doc: options.doc,
          i18nService: i18nSvc,
          signal: sessionAbort.signal,
          triggerEl: options.triggerEl,
          onStop: () => {
            sessionAbort.abort();
          },
        });
      } else {
        options.triggerEl?.classList.add('cami-voice-btn--listening');
      }

      options.onStatusChange?.('listening');
      resetInactivityTimer();

      rec.onaudiostart = () => {
        if (!settled && !sessionCommitted) resetInactivityTimer();
      };

      rec.onspeechstart = () => {
        if (!settled && !sessionCommitted) resetInactivityTimer();
      };

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        if (settled || sessionCommitted) return;
        const results = event?.results;
        if (!results || typeof results.length !== 'number') return;

        let finalBuf = '';
        let interimBuf = '';
        for (let i = 0; i < results.length; i += 1) {
          const item = results[i];
          const text = item?.[0]?.transcript ?? '';
          if (!text) continue;
          if (item?.isFinal) {
            finalBuf += `${text} `;
          } else {
            interimBuf += `${text} `;
          }
        }

        const cleanFinal = normalizeVoiceTranscript(finalBuf);
        const cleanInterim = normalizeVoiceTranscript(interimBuf);
        interimText = cleanFinal || cleanInterim;
        banner?.setInterimText(interimText);
        resetInactivityTimer();

        if (cleanFinal.length > 0) {
          commitIfValid(cleanFinal);
        }
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (settled || sessionCommitted) return;
        const mapped = mapSpeechErrorToReason(event?.error);
        if (mapped === 'aborted') {
          resolveOnce({ kind: 'cancelled' });
          return;
        }
        resolveOnce({ kind: 'fallback', reason: mapped, initialText: interimText });
      };

      rec.onend = () => {
        if (settled || sessionCommitted) return;
        if (interimText.length > 0) {
          commitIfValid(interimText);
          return;
        }
        resolveOnce({ kind: 'fallback', reason: 'no-speech', initialText: '' });
      };

      try {
        rec.start();
      } catch {
        resolveOnce({ kind: 'fallback', reason: 'start-error', initialText: interimText });
      }
    });

    if (captureOutcome.kind === 'cancelled') {
      return { outcome: 'cancelled', transcript: null };
    }

    if (captureOutcome.kind === 'fallback') {
      return await openFallbackFlow(captureOutcome.reason, captureOutcome.initialText);
    }

    options.onStatusChange?.('committing');
    const created = await options.onCreateNouveau(captureOutcome.text);
    if (created === false) {
      return { outcome: 'error', transcript: captureOutcome.text };
    }
    return { outcome: 'created', transcript: captureOutcome.text };
  } finally {
    clearInactivityTimer();
    options.signal?.removeEventListener('abort', onExternalAbort);
    if (rec) {
      detachRecognitionHandlers(rec);
    }
    disposeBanner();
    options.triggerEl?.classList.remove('cami-voice-btn--listening');
    if (activeSessionAbort === sessionAbort) {
      activeSessionAbort = null;
    }
    options.onStatusChange?.('idle');
  }
}
