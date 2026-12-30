/**
 * @file src/ui-kit/modalStack.ts
 * @description Pile unique partagée `NavigationOverlayStack` (<= 340 lignes) :
 *   Retour mobile/Android (5C) via `history.pushState`/`popstate` (sans altérer l'URL),
 *   empilement `z-index = 400 + index * 10`, FocusTrap clavier, Échap sommet, blocage
 *   scroll arrière-plan et raccourci `Ctrl+S`/`Cmd+S` (REGLES_UI_UX.md §2.5, §3.1, §3.3, §5.1).
 */

export type OverlayKind = 'modal' | 'drawer' | 'popover';
export type OverlayCloseReason = 'escape' | 'backdrop' | 'close_button' | 'history_back' | 'programmatic';

export interface OverlayEntry {
  readonly id: string;
  readonly kind: OverlayKind;
  readonly container: HTMLElement;
  readonly isFormModal?: boolean;
  readonly isDirty?: () => boolean;
  readonly onSaveShortcut?: () => void;
  readonly onRequestClose: (reason: OverlayCloseReason) => void | Promise<void>;
  readonly restoreFocusTo?: HTMLElement | null;
}

export interface OverlayStackSnapshot {
  readonly depth: number;
  readonly hasOpenFormModal: boolean;
  readonly top: OverlayEntry | null;
}

export type OverlayStackListener = (snapshot: OverlayStackSnapshot) => void;

export interface NavigationOverlayStackOptions {
  readonly win?: Window;
  readonly doc?: Document;
  readonly baseZIndex?: number;
}

export interface NavigationOverlayStack {
  push(entry: OverlayEntry): void;
  pop(entryId: string, reason?: OverlayCloseReason): boolean;
  subscribe(fn: OverlayStackListener): () => void;
  hasOpenFormModal(): boolean;
  getDepth(): number;
  getTop(): OverlayEntry | null;
  contains(entryId: string): boolean;
  getZIndex(entryId: string): number | null;
  dispose(): void;
}

interface InternalOverlayRecord {
  readonly entry: OverlayEntry;
  readonly restoreFocusTo: HTMLElement | null;
  zIndex: number;
}

const DEFAULT_MODAL_BASE_Z = 400;
const DRAWER_BASE_Z = 200;
const Z_STEP = 10;

export function readCamiOverlayId(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null;
  const candidate = (state as { camiOverlayId?: unknown }).camiOverlayId;
  return typeof candidate === 'string' && candidate.length > 0 ? candidate : null;
}

function isElementHidden(el: HTMLElement, win: Window | null): boolean {
  if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true' || el.hasAttribute('inert')) return true;
  if (el.style?.display === 'none' || el.style?.visibility === 'hidden') return true;
  if (win && typeof win.getComputedStyle === 'function') {
    try {
      const cs = win.getComputedStyle(el);
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return true;
    } catch { /* ignore detached nodes */ }
  }
  return false;
}

function isFocusableElement(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled') || (el as HTMLButtonElement).disabled === true) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' && ((el as HTMLInputElement).type === 'hidden' || el.getAttribute('type') === 'hidden')) return false;
  const rawTabIndex = el.getAttribute('tabindex');
  if (rawTabIndex !== null) {
    const parsed = Number.parseInt(rawTabIndex, 10);
    return !Number.isNaN(parsed) && parsed >= 0;
  }
  return tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (tag === 'A' && el.hasAttribute('href'));
}

function collectFocusableElements(root: HTMLElement, win: Window | null): HTMLElement[] {
  const result: HTMLElement[] = [];
  const walk = (parent: HTMLElement): void => {
    const children = parent.children;
    if (!children) return;
    for (let i = 0; i < children.length; i += 1) {
      const child = children[i] as HTMLElement;
      if (isElementHidden(child, win)) continue;
      if (isFocusableElement(child)) result.push(child);
      walk(child);
    }
  };
  walk(root);
  return result;
}

function isDescendantOf(node: Node | null, ancestor: HTMLElement): boolean {
  for (let curr: Node | null = node; curr; curr = curr.parentNode) if (curr === ancestor) return true;
  return false;
}

function safeFocus(el: HTMLElement | null): void {
  if (!el || typeof el.focus !== 'function' || ('isConnected' in el && el.isConnected === false)) return;
  try { el.focus(); } catch { /* ignore */ }
}

export function createNavigationOverlayStack(options: NavigationOverlayStackOptions = {}): NavigationOverlayStack {
  const baseZIndex = options.baseZIndex ?? DEFAULT_MODAL_BASE_Z;
  const records: InternalOverlayRecord[] = [];
  const listeners = new Set<OverlayStackListener>();

  let attachedWin: Window | null = null;
  let attachedDoc: Document | null = null;
  let savedBodyOverflow: string | null = null;
  let hasSentinelHistoryEntry = false;
  let deferredSentinelBack = false;
  let pendingSentinelBack = false;
  let flushScheduled = false;
  let pendingPopstateGuardCount = 0;
  let disposed = false;

  const resolveWin = (): Window | null => options.win ?? (typeof window !== 'undefined' ? window : null);
  const resolveDoc = (): Document | null => options.doc ?? resolveWin()?.document ?? (typeof document !== 'undefined' ? document : null);
  const getTop = (): OverlayEntry | null => (records.length > 0 ? records[records.length - 1].entry : null);
  const hasOpenFormModal = (): boolean => records.some((r) => r.entry.isFormModal === true);

  function notify(): void {
    const snapshot: OverlayStackSnapshot = { depth: records.length, hasOpenFormModal: hasOpenFormModal(), top: getTop() };
    for (const fn of [...listeners]) fn(snapshot);
  }

  function syncZIndices(): void {
    let modalIndex = 0;
    let nonModalIndex = 0;
    for (const rec of records) {
      let z: number;
      if (rec.entry.kind === 'modal') {
        z = baseZIndex + modalIndex * Z_STEP;
        modalIndex += 1;
      } else {
        z = modalIndex === 0
          ? DRAWER_BASE_Z + nonModalIndex * Z_STEP
          : baseZIndex + (modalIndex - 1) * Z_STEP + 5 + nonModalIndex;
        nonModalIndex += 1;
      }
      rec.zIndex = z;
      rec.entry.container.style.zIndex = String(z);
      rec.entry.container.setAttribute('data-overlay-z', String(z));
      rec.entry.container.setAttribute('data-overlay-id', rec.entry.id);
    }
  }

  function lockBodyScroll(doc: Document | null): void {
    const body = doc?.body;
    if (!body) return;
    if (savedBodyOverflow === null) savedBodyOverflow = body.style.overflow ?? '';
    body.setAttribute('data-overlay-open', 'true');
    body.style.overflow = 'hidden';
  }
  function unlockBodyScroll(doc: Document | null): void {
    const body = doc?.body;
    if (!body) return;
    body.removeAttribute('data-overlay-open');
    body.style.overflow = savedBodyOverflow ?? '';
    savedBodyOverflow = null;
  }
  function focusContainer(container: HTMLElement, win: Window | null): void {
    const focusables = collectFocusableElements(container, win);
    if (focusables.length > 0) { safeFocus(focusables[0]); return; }
    if (!container.hasAttribute('tabindex')) container.setAttribute('tabindex', '-1');
    safeFocus(container);
  }

  function pushSentinel(win: Window | null, overlayId: string): void {
    if (!win?.history || typeof win.history.pushState !== 'function') return;
    try {
      win.history.pushState({ camiOverlayId: overlayId }, '');
      hasSentinelHistoryEntry = true;
    } catch {
      hasSentinelHistoryEntry = false;
    }
  }

  function replaceSentinel(win: Window | null, overlayId: string): void {
    if (!win?.history || typeof win.history.replaceState !== 'function') return;
    try {
      win.history.replaceState({ camiOverlayId: overlayId }, '');
      hasSentinelHistoryEntry = true;
    } catch {
      /* ignore: keep existing sentinel state */
    }
  }

  function flushDeferredSentinelBack(): void {
    flushScheduled = false;
    if (disposed || pendingPopstateGuardCount > 0 || !deferredSentinelBack || records.length > 0) return;
    deferredSentinelBack = false;
    const win = resolveWin();
    if (!win?.history) {
      hasSentinelHistoryEntry = false;
      return;
    }
    const canSafelyPopSentinel =
      hasSentinelHistoryEntry === true &&
      readCamiOverlayId(win.history.state) !== null &&
      (typeof win.history.length !== 'number' || win.history.length > 1) &&
      typeof win.history.back === 'function';
    if (!canSafelyPopSentinel) {
      hasSentinelHistoryEntry = false;
      return;
    }
    hasSentinelHistoryEntry = false;
    pendingSentinelBack = true;
    try {
      win.history.back();
    } catch {
      pendingSentinelBack = false;
    }
  }

  function scheduleFlushDeferredSentinelBack(): void {
    if (flushScheduled || disposed || pendingPopstateGuardCount > 0 || !deferredSentinelBack) return;
    flushScheduled = true;
    queueMicrotask(flushDeferredSentinelBack);
  }

  const onPopState = (event: Event): void => {
    if (disposed) return;
    const win = resolveWin();
    if (pendingSentinelBack) {
      pendingSentinelBack = false;
      const top = getTop();
      if (top && readCamiOverlayId(win?.history?.state) === null) {
        pushSentinel(win, top.id);
      }
      return;
    }
    const currentState = (event as PopStateEvent)?.state ?? win?.history?.state;
    if (readCamiOverlayId(currentState) !== null) return;

    const topRec = records[records.length - 1];
    if (!topRec) return;

    hasSentinelHistoryEntry = false;
    const finish = (): void => {
      if (disposed) return;
      const top = getTop();
      if (top && !hasSentinelHistoryEntry) {
        pushSentinel(win, top.id);
      } else if (
        records.length === 0 &&
        hasSentinelHistoryEntry &&
        readCamiOverlayId(win?.history?.state) !== null
      ) {
        deferredSentinelBack = true;
      }
    };

    const result = topRec.entry.onRequestClose('history_back');
    if (result && typeof (result as Promise<void>).then === 'function') {
      pendingPopstateGuardCount += 1;
      const done = (): void => {
        finish();
        pendingPopstateGuardCount = Math.max(0, pendingPopstateGuardCount - 1);
        if (deferredSentinelBack) scheduleFlushDeferredSentinelBack();
      };
      void (result as Promise<void>).then(done, done);
    } else {
      finish();
      if (deferredSentinelBack) scheduleFlushDeferredSentinelBack();
    }
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (disposed) return;
    const top = getTop();
    if (!top) return;

    const win = resolveWin();
    const doc = resolveDoc();

    if (event.key === 'Escape') {
      if (event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      void top.onRequestClose('escape');
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') {
      if (typeof top.onSaveShortcut === 'function') {
        event.preventDefault();
        top.onSaveShortcut();
      }
      return;
    }
    if (event.key === 'Tab') {
      const focusables = collectFocusableElements(top.container, win);
      if (focusables.length === 0) {
        event.preventDefault();
        focusContainer(top.container, win);
        return;
      }
      const active = (doc?.activeElement as HTMLElement | null) ?? null;
      const currentIdx = active ? focusables.indexOf(active) : -1;
      const nextIdx = event.shiftKey
        ? (currentIdx <= 0 ? focusables.length - 1 : currentIdx - 1)
        : (currentIdx < 0 || currentIdx >= focusables.length - 1 ? 0 : currentIdx + 1);
      event.preventDefault();
      safeFocus(focusables[nextIdx]);
    }
  };

  function detachListeners(): void {
    if (attachedWin) { attachedWin.removeEventListener('popstate', onPopState); attachedWin = null; }
    if (attachedDoc) { attachedDoc.removeEventListener('keydown', onKeyDown as EventListener); attachedDoc = null; }
  }

  function ensureListenersAttached(): void {
    const win = resolveWin();
    const doc = resolveDoc();
    if (win !== attachedWin) {
      if (attachedWin) attachedWin.removeEventListener('popstate', onPopState);
      if (win) win.addEventListener('popstate', onPopState);
      attachedWin = win;
    }
    if (doc !== attachedDoc) {
      if (attachedDoc) attachedDoc.removeEventListener('keydown', onKeyDown as EventListener);
      if (doc) doc.addEventListener('keydown', onKeyDown as EventListener);
      attachedDoc = doc;
    }
  }

  if (options.win || options.doc) ensureListenersAttached();

  return {
    push(entry: OverlayEntry): void {
      if (disposed || records.some((r) => r.entry.id === entry.id)) return;
      ensureListenersAttached();
      const win = resolveWin();
      const doc = resolveDoc();
      const triggerEl = entry.restoreFocusTo !== undefined
        ? entry.restoreFocusTo
        : ((doc?.activeElement as HTMLElement | null) ?? null);

      const rec: InternalOverlayRecord = { entry, restoreFocusTo: triggerEl, zIndex: baseZIndex };
      records.push(rec);

      if (win?.history) {
        if (deferredSentinelBack && readCamiOverlayId(win.history.state) !== null) {
          deferredSentinelBack = false;
          replaceSentinel(win, entry.id);
        } else if (pendingSentinelBack) {
          deferredSentinelBack = false;
        } else if (hasSentinelHistoryEntry && readCamiOverlayId(win.history.state) !== null) {
          deferredSentinelBack = false;
          replaceSentinel(win, entry.id);
        } else {
          deferredSentinelBack = false;
          pushSentinel(win, entry.id);
        }
      }

      syncZIndices();
      lockBodyScroll(doc);
      focusContainer(entry.container, win);
      notify();
    },

    pop(entryId: string, reason: OverlayCloseReason = 'programmatic'): boolean {
      const idx = records.findIndex((r) => r.entry.id === entryId);
      if (idx === -1) return false;
      const [removed] = records.splice(idx, 1);
      const win = resolveWin();
      const doc = resolveDoc();

      syncZIndices();

      if (records.length === 0) {
        if (reason !== 'history_back' && hasSentinelHistoryEntry) {
          deferredSentinelBack = true;
          scheduleFlushDeferredSentinelBack();
        }
        unlockBodyScroll(doc);
        safeFocus(removed.restoreFocusTo);
      } else {
        const nextTop = records[records.length - 1].entry;
        if (hasSentinelHistoryEntry && win?.history && readCamiOverlayId(win.history.state) !== null) {
          replaceSentinel(win, nextTop.id);
        }
        if (removed.restoreFocusTo && isDescendantOf(removed.restoreFocusTo, nextTop.container)) {
          safeFocus(removed.restoreFocusTo);
        } else {
          focusContainer(nextTop.container, win);
        }
      }

      notify();
      return true;
    },

    subscribe(fn: OverlayStackListener): () => void {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    hasOpenFormModal,
    getDepth: (): number => records.length,
    getTop,
    contains: (entryId: string): boolean => records.some((r) => r.entry.id === entryId),
    getZIndex: (entryId: string): number | null => records.find((r) => r.entry.id === entryId)?.zIndex ?? null,
    dispose(): void {
      const hadEntries = records.length > 0;
      disposed = true;
      records.length = 0;
      hasSentinelHistoryEntry = false;
      deferredSentinelBack = false;
      pendingSentinelBack = false;
      pendingPopstateGuardCount = 0;
      flushScheduled = false;
      unlockBodyScroll(attachedDoc ?? resolveDoc());
      detachListeners();
      if (hadEntries) notify();
      listeners.clear();
    },
  };
}

/** Instance globale partagée de la pile de navigation des superpositions. */
export const navigationOverlayStack: NavigationOverlayStack = createNavigationOverlayStack();
