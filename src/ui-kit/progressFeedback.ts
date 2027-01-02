/**
 * @file src/ui-kit/progressFeedback.ts
 * @description Composant UI officiel de la 10e brique socle obligatoire
 *   `progress-feedback` (`REGLES_UI_UX.md §5.4`, `ARCHITECTURE_TECHNIQUE §12.8`) :
 *   barre de progression minimaliste unique collée en bas d'écran (piste fine bleue
 *   + pourcentage discret à droite), seuil anti-clignotement `250 ms`, lisseur
 *   monotone `rAF` `60 fps` GPU-only (`--cami-progress-ratio`), maintien ~`250 ms`
 *   à `100 %`, transition `indeterminate -> determinate` et prefers-reduced-motion.
 */

import type { ProgressBusContract, ProgressEvent } from '../contracts/commands.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { resolveDoc } from './domUtils.ts';

export const PROGRESS_ANTI_FLICKER_MS = 250;
export const PROGRESS_DONE_HOLD_MS = 250;

export interface ProgressFeedbackOptions {
  readonly i18n?: I18nContract;
  readonly onCancel?: (operationId: string) => void;
  readonly win?: Window;
  readonly doc?: Document;
  readonly now?: () => number;
}

export interface ProgressFeedbackController {
  readonly element: HTMLDivElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  updateOperations(events: readonly ProgressEvent[]): void;
  attachBus(bus: ProgressBusContract): () => void;
}

interface OperationDomNodes {
  readonly wrapper: HTMLDivElement;
  readonly progressbar: HTMLDivElement;
  readonly fill: HTMLDivElement;
  readonly percentEl: HTMLSpanElement;
  cancelBtn: HTMLButtonElement | null;
}

interface OperationState {
  readonly operationId: string;
  event: ProgressEvent;
  startedAtMs: number;
  visible: boolean;
  finishing: boolean;
  doneAtMs: number | null;
  displayedPercent: number;
  targetPercent: number;
  revealTimer: ReturnType<typeof setTimeout> | null;
  doneHoldTimer: ReturnType<typeof setTimeout> | null;
  dom: OperationDomNodes | null;
}

const clampPercent = (value: number | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;

function mkDiv(doc: Document, className: string): HTMLDivElement {
  const el = doc.createElement('div') as HTMLDivElement;
  el.className = className;
  return el;
}

function isReducedMotionPreferred(win: Window | null): boolean {
  if (!win || typeof win.matchMedia !== 'function') return false;
  try {
    return Boolean(win.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

export function createProgressFeedback(options: ProgressFeedbackOptions = {}): ProgressFeedbackController {
  const win = options.win ?? (typeof window !== 'undefined' ? window : null);
  const doc = resolveDoc(options.doc ?? win?.document, 'createProgressFeedback');

  const translator = options.i18n ?? defaultI18n;
  const nowFn = options.now ?? (() => Date.now());
  const root = mkDiv(doc, 'cami-progress-feedback');
  root.setAttribute('data-cami-progress-feedback', 'true');

  const ops = new Map<string, OperationState>();
  let rafId: number | null = null;
  let attachedBus: ProgressBusContract | null = null;
  let busUnsubscribe: (() => void) | null = null;
  let isUnmounted = false;

  const scheduleRaf = (cb: (ts: number) => void): number =>
    win && typeof win.requestAnimationFrame === 'function'
      ? win.requestAnimationFrame(cb)
      : typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame(cb)
        : Number(setTimeout(() => cb(nowFn()), 16));

  const stopRaf = (): void => {
    if (rafId === null) return;
    const id = rafId;
    rafId = null;
    if (win && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(id);
    else if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
    else clearTimeout(id);
  };

  const clearOpTimers = (state: OperationState): void => {
    if (state.revealTimer !== null) {
      clearTimeout(state.revealTimer);
      state.revealTimer = null;
    }
    if (state.doneHoldTimer !== null) {
      clearTimeout(state.doneHoldTimer);
      state.doneHoldTimer = null;
    }
  };

  const destroyOpDom = (state: OperationState): void => {
    if (!state.dom) return;
    if (state.dom.wrapper.parentNode) {
      state.dom.wrapper.parentNode.removeChild(state.dom.wrapper);
    }
    state.dom = null;
  };

  const removeOperation = (operationId: string): void => {
    const state = ops.get(operationId);
    if (!state) return;
    clearOpTimers(state);
    destroyOpDom(state);
    ops.delete(operationId);
    if (ops.size === 0) stopRaf();
  };

  const syncReducedMotionAttr = (): boolean => {
    const reduced = isReducedMotionPreferred(win);
    if (reduced) root.setAttribute('data-reduced-motion', 'true');
    else root.removeAttribute('data-reduced-motion');
    return reduced;
  };

  function syncOpDom(state: OperationState): void {
    if (!state.dom) return;
    const { event, dom } = state;
    const labelText = translator.t(event.labelKey, event.labelParams);
    const isIndeterminate = event.phaseMode === 'indeterminate' && !state.finishing;

    dom.wrapper.setAttribute('data-operation-id', state.operationId);
    dom.progressbar.setAttribute('aria-label', labelText);

    if (isIndeterminate) {
      dom.wrapper.setAttribute('data-indeterminate', 'true');
      dom.wrapper.classList.add('cami-progress--indeterminate');
      dom.progressbar.removeAttribute('aria-valuenow');
      dom.percentEl.textContent = '';
    } else {
      dom.wrapper.removeAttribute('data-indeterminate');
      dom.wrapper.classList.remove('cami-progress--indeterminate');
      const rounded = Math.round(state.displayedPercent);
      dom.progressbar.setAttribute('aria-valuenow', String(rounded));
      dom.fill.style.setProperty(
        '--cami-progress-ratio',
        String(Number((state.displayedPercent / 100).toFixed(4)))
      );
      dom.percentEl.textContent = `${rounded} %`;
    }

    const canCancel = event.cancellable === true && !state.finishing;
    const cancelText = translator.t('action.cancel');
    const cancelAria = `${cancelText} — ${labelText}`;
    if (canCancel && !dom.cancelBtn) {
      const btn = doc.createElement('button') as HTMLButtonElement;
      btn.type = 'button';
      btn.className = 'cami-btn cami-btn--ghost cami-progress-cancel-btn';
      btn.textContent = cancelText;
      btn.setAttribute('title', cancelAria);
      btn.setAttribute('aria-label', cancelAria);
      btn.addEventListener('click', () => {
        if (state.finishing) return;
        const bus = attachedBus as (ProgressBusContract & { requestCancel?: (id: string) => unknown }) | null;
        if (typeof bus?.requestCancel === 'function') bus.requestCancel(state.operationId);
        else bus?.cancel?.(state.operationId);
        options.onCancel?.(state.operationId);
      });
      dom.wrapper.appendChild(btn);
      dom.cancelBtn = btn;
    } else if (canCancel && dom.cancelBtn) {
      dom.cancelBtn.textContent = cancelText;
      dom.cancelBtn.setAttribute('title', cancelAria);
      dom.cancelBtn.setAttribute('aria-label', cancelAria);
    } else if (!canCancel && dom.cancelBtn) {
      if (dom.cancelBtn.parentNode) dom.cancelBtn.parentNode.removeChild(dom.cancelBtn);
      dom.cancelBtn = null;
    }
  }

  function buildOpDom(state: OperationState): OperationDomNodes {
    const wrapper = mkDiv(doc, 'cami-progress-row');
    wrapper.setAttribute('data-operation-id', state.operationId);

    const progressbar = mkDiv(doc, 'cami-progress-track');
    progressbar.setAttribute('role', 'progressbar');
    progressbar.setAttribute('aria-valuemin', '0');
    progressbar.setAttribute('aria-valuemax', '100');
    progressbar.setAttribute('aria-live', 'polite');

    const fill = mkDiv(doc, 'cami-progress-thin-fill');
    fill.style.setProperty('--cami-progress-ratio', '0');
    progressbar.appendChild(fill);

    const percentEl = doc.createElement('span') as HTMLSpanElement;
    percentEl.className = 'cami-progress-percent';

    wrapper.appendChild(progressbar);
    wrapper.appendChild(percentEl);
    root.appendChild(wrapper);

    return { wrapper, progressbar, fill, percentEl, cancelBtn: null };
  }

  function revealOperation(state: OperationState): void {
    if (isUnmounted || state.visible) return;
    if (state.revealTimer !== null) {
      clearTimeout(state.revealTimer);
      state.revealTimer = null;
    }
    state.visible = true;
    state.dom = buildOpDom(state);
    if (syncReducedMotionAttr()) {
      state.displayedPercent = Math.max(state.displayedPercent, state.targetPercent);
    }
    syncOpDom(state);
    ensureRafRunning();
  }

  function tickRaf(): void {
    rafId = null;
    if (isUnmounted) return;
    const reduced = syncReducedMotionAttr();
    let needsMore = false;
    for (const state of ops.values()) {
      if (!state.visible || !state.dom) continue;
      if (
        (state.event.phaseMode !== 'determinate' && !state.finishing) ||
        state.displayedPercent >= state.targetPercent
      ) {
        continue;
      }
      if (reduced) {
        state.displayedPercent = state.targetPercent;
      } else {
        const diff = state.targetPercent - state.displayedPercent;
        if (diff <= 0.4) {
          state.displayedPercent = state.targetPercent;
        } else {
          state.displayedPercent = Math.min(
            state.targetPercent,
            state.displayedPercent + Math.max(0.5, diff * (state.finishing ? 0.5 : 0.35))
          );
          needsMore = true;
        }
      }
      syncOpDom(state);
    }
    if (needsMore) rafId = scheduleRaf(() => tickRaf());
  }

  function ensureRafRunning(): void {
    if (isUnmounted || rafId !== null) return;
    const reduced = syncReducedMotionAttr();
    let needsRaf = false;
    for (const state of ops.values()) {
      if (!state.visible || (state.event.phaseMode !== 'determinate' && !state.finishing)) continue;
      if (state.displayedPercent < state.targetPercent) {
        if (reduced) {
          state.displayedPercent = state.targetPercent;
          syncOpDom(state);
        } else {
          needsRaf = true;
        }
      }
    }
    if (needsRaf) rafId = scheduleRaf(() => tickRaf());
  }

  function beginDoneHold(state: OperationState): void {
    if (state.finishing) return;
    state.finishing = true;
    state.doneAtMs = nowFn();
    state.targetPercent = 100;
    if (syncReducedMotionAttr()) state.displayedPercent = 100;
    syncOpDom(state);
    ensureRafRunning();
    state.doneHoldTimer = setTimeout(() => {
      state.doneHoldTimer = null;
      removeOperation(state.operationId);
    }, PROGRESS_DONE_HOLD_MS);
  }

  function updateOperations(events: readonly ProgressEvent[]): void {
    if (isUnmounted) return;
    const currentNow = nowFn();
    const seenIds = new Set<string>();

    for (const event of events) {
      seenIds.add(event.operationId);
      let state = ops.get(event.operationId);
      if (!state) {
        if (event.done || event.cancelled) continue;
        const created: OperationState = {
          operationId: event.operationId,
          event,
          startedAtMs: currentNow,
          visible: false,
          finishing: false,
          doneAtMs: null,
          displayedPercent: 0,
          targetPercent: event.phaseMode === 'determinate' ? clampPercent(event.percent) : 0,
          revealTimer: null,
          doneHoldTimer: null,
          dom: null,
        };
        ops.set(event.operationId, created);
        created.revealTimer = setTimeout(() => {
          created.revealTimer = null;
          if (ops.has(event.operationId) && !created.visible) revealOperation(created);
        }, PROGRESS_ANTI_FLICKER_MS);
        continue;
      }

      state.event = event;
      if (event.phaseMode === 'determinate') {
        state.targetPercent = Math.max(state.targetPercent, state.displayedPercent, clampPercent(event.percent));
      }
      if (event.cancelled) {
        removeOperation(event.operationId);
        continue;
      }
      if (!state.visible && currentNow - state.startedAtMs >= PROGRESS_ANTI_FLICKER_MS) {
        revealOperation(state);
      }
      if (event.done) {
        if (!state.visible) removeOperation(event.operationId);
        else beginDoneHold(state);
        continue;
      }
      if (state.visible) {
        syncOpDom(state);
        ensureRafRunning();
      }
    }

    for (const [opId, state] of Array.from(ops.entries())) {
      if (state.finishing) {
        if (state.doneAtMs !== null && currentNow - state.doneAtMs >= PROGRESS_DONE_HOLD_MS) {
          removeOperation(opId);
        }
      } else if (!seenIds.has(opId)) {
        removeOperation(opId);
      }
    }
  }

  const detachBus = (): void => {
    if (busUnsubscribe) {
      busUnsubscribe();
      busUnsubscribe = null;
    }
    attachedBus = null;
  };

  return {
    get element(): HTMLDivElement {
      return root;
    },
    mount(container): void {
      isUnmounted = false;
      syncReducedMotionAttr();
      container.appendChild(root);
    },
    unmount(): void {
      isUnmounted = true;
      detachBus();
      stopRaf();
      for (const opId of Array.from(ops.keys())) removeOperation(opId);
      if (root.parentNode) root.parentNode.removeChild(root);
    },
    updateOperations,
    attachBus(bus: ProgressBusContract): () => void {
      detachBus();
      attachedBus = bus;
      updateOperations(bus.getActiveOperations());
      const unsub = bus.subscribe((events) => updateOperations(events));
      busUnsubscribe = unsub;
      return () => {
        if (busUnsubscribe === unsub) detachBus();
      };
    },
  };
}
