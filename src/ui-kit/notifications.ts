/**
 * @file src/ui-kit/notifications.ts
 * @description Système unifié `NotificationStack` à 4 niveaux stricts (`info`, `undo`,
 *   `blocked` 4B persistant dédupliqué, `critical` persistant) et encart contextuel
 *   `.cami-callout-explain` en TypeScript pur + DOM natif (`REGLES_UI.md §3.4`).
 */

import type { UiNotification } from '../contracts/commands.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createButton, type ButtonController } from './button.ts';

export const INFO_AUTO_DISMISS_MS = 4000;
export const UNDO_AUTO_DISMISS_MS = 6000;

export interface NotificationStackOptions {
  readonly i18n?: I18nContract;
  readonly onAction?: (actionId: string, notif: UiNotification) => void;
  readonly doc?: Document;
  readonly now?: () => number;
}

export interface NotificationStackController {
  readonly element: HTMLDivElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  push(notif: UiNotification): string;
  dismiss(id: string): boolean;
  clearAll(): void;
  getActive(): readonly UiNotification[];
}

export interface ExplainCalloutOptions {
  readonly whyText: string;
  readonly howToUnblockText: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly doc?: Document;
}

export interface ExplainCalloutController {
  readonly element: HTMLDivElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  update(next: Partial<Pick<ExplainCalloutOptions, 'whyText' | 'howToUnblockText' | 'actionLabel'>>): void;
}

interface ActiveToastEntry {
  id: string;
  notif: UiNotification;
  toastEl: HTMLDivElement;
  actionButton: ButtonController | null;
  closeButton: HTMLButtonElement | null;
  closeHandler: (() => void) | null;
  timerId: ReturnType<typeof setTimeout> | null;
  remainingMs: number;
  timerStartedAtMs: number;
  hoverPaused: boolean;
  focusPaused: boolean;
  pauseListeners: Array<{ type: string; handler: () => void }>;
}

let autoNotifSeq = 0;

function resolveDoc(doc?: Document): Document {
  const active = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!active) throw new Error('NotificationStack requiert un Document actif.');
  return active;
}

function makeParagraph(doc: Document, className: string, text: string): HTMLParagraphElement {
  const el = doc.createElement('p') as HTMLParagraphElement;
  el.className = className;
  el.textContent = text;
  return el;
}

function normalizeNotification(notif: UiNotification): UiNotification {
  const id = notif.id && notif.id.trim().length > 0 ? notif.id : `cami-notif-${++autoNotifSeq}`;
  const persistent = notif.level === 'blocked' || notif.level === 'critical' ? true : Boolean(notif.persistent);
  let autoDismissMs: number | undefined;
  if (!persistent) {
    if (typeof notif.autoDismissMs === 'number' && Number.isFinite(notif.autoDismissMs) && notif.autoDismissMs > 0) {
      autoDismissMs = notif.autoDismissMs;
    } else if (notif.level === 'undo') {
      autoDismissMs = UNDO_AUTO_DISMISS_MS;
    } else if (notif.level === 'info') {
      autoDismissMs = INFO_AUTO_DISMISS_MS;
    }
  }
  return { ...notif, id, persistent, autoDismissMs };
}

export function createNotificationStack(options: NotificationStackOptions = {}): NotificationStackController {
  const doc = resolveDoc(options.doc);
  const translator = options.i18n ?? defaultI18n;
  const nowFn = options.now ?? (() => Date.now());
  const root = doc.createElement('div') as HTMLDivElement;
  root.className = 'cami-toast-stack';
  root.setAttribute('data-cami-notifications', 'true');
  const entriesById = new Map<string, ActiveToastEntry>();

  const syncRootLayer = (): void => {
    const hasCritical = Array.from(entriesById.values()).some((e) => e.notif.level === 'critical');
    if (hasCritical) root.style.setProperty('z-index', 'var(--cami-z-critical-alert)');
    else root.style.removeProperty('z-index');
  };

  const clearEntryTimer = (entry: ActiveToastEntry): void => {
    if (entry.timerId !== null) { clearTimeout(entry.timerId); entry.timerId = null; }
  };

  const startEntryTimer = (entry: ActiveToastEntry): void => {
    if (entry.notif.persistent || entry.remainingMs <= 0 || entry.hoverPaused || entry.focusPaused) return;
    clearEntryTimer(entry);
    entry.timerStartedAtMs = nowFn();
    entry.timerId = setTimeout(() => { entry.timerId = null; dismiss(entry.id); }, entry.remainingMs);
  };

  const pauseEntryTimer = (entry: ActiveToastEntry): void => {
    if (entry.timerId === null) return;
    entry.remainingMs = Math.max(0, entry.remainingMs - Math.max(0, nowFn() - entry.timerStartedAtMs));
    clearEntryTimer(entry);
  };

  const resumeEntryTimer = (entry: ActiveToastEntry): void => {
    if (entry.notif.persistent || entry.hoverPaused || entry.focusPaused) return;
    if (entry.remainingMs <= 0) { dismiss(entry.id); return; }
    startEntryTimer(entry);
  };

  function detachEntryResources(entry: ActiveToastEntry): void {
    clearEntryTimer(entry);
    if (entry.closeButton && entry.closeHandler) entry.closeButton.removeEventListener('click', entry.closeHandler);
    entry.closeButton = null;
    entry.closeHandler = null;
    for (const { type, handler } of entry.pauseListeners) entry.toastEl.removeEventListener(type, handler);
    entry.pauseListeners = [];
    if (entry.actionButton) { entry.actionButton.unmount(); entry.actionButton = null; }
  }

  function renderToastContent(entry: ActiveToastEntry): void {
    const { notif, toastEl } = entry;
    const isCritical = notif.level === 'critical';
    detachEntryResources(entry);

    toastEl.className = `cami-toast cami-toast--${notif.level}`;
    toastEl.setAttribute('role', isCritical ? 'alert' : 'status');
    toastEl.setAttribute('aria-live', isCritical ? 'assertive' : 'polite');
    toastEl.setAttribute('aria-atomic', 'true');
    toastEl.setAttribute('data-level', notif.level);
    toastEl.setAttribute('data-notification-id', notif.id);
    if (notif.dedupeKey) toastEl.setAttribute('data-dedupe-key', notif.dedupeKey);
    else toastEl.removeAttribute('data-dedupe-key');
    toastEl.tabIndex = -1;

    const contentWrap = doc.createElement('div');
    contentWrap.className = 'cami-toast-content';
    const titleText = translator.t(notif.titleKey, notif.params);
    if (titleText.length > 0) contentWrap.appendChild(makeParagraph(doc, 'cami-toast-title', titleText));
    if (notif.level === 'blocked' || notif.whyKey) {
      contentWrap.appendChild(
        makeParagraph(doc, 'cami-toast-why', translator.t(notif.whyKey ?? 'notify.blocked_default_why', notif.params))
      );
    }
    if (notif.level === 'blocked' || notif.howToUnblockKey) {
      contentWrap.appendChild(
        makeParagraph(doc, 'cami-toast-how', translator.t(notif.howToUnblockKey ?? 'notify.blocked_default_how', notif.params))
      );
    }

    const actionsWrap = doc.createElement('div');
    actionsWrap.className = 'cami-toast-actions';
    if (notif.level === 'undo' || Boolean(notif.actionLabelKey || notif.onActionId)) {
      const actionLabelKey = notif.actionLabelKey ?? (notif.level === 'undo' ? 'notify.undo_action' : 'action.confirm');
      const actionId = notif.onActionId ?? (notif.level === 'undo' ? 'undo' : notif.id);
      const actionBtn = createButton({
        label: translator.t(actionLabelKey, notif.params),
        variant: notif.level === 'undo' ? 'primary' : 'neutral',
        className: 'cami-toast-action-btn',
        onClick: () => {
          options.onAction?.(actionId, notif);
          if (notif.level !== 'critical') dismiss(entry.id);
        },
      });
      actionBtn.mount(actionsWrap);
      entry.actionButton = actionBtn;
    }

    const closeBtn = doc.createElement('button') as HTMLButtonElement;
    closeBtn.type = 'button';
    closeBtn.className = 'cami-toast-close';
    closeBtn.setAttribute('aria-label', translator.t('action.close'));
    closeBtn.setAttribute('title', translator.t('action.close'));
    closeBtn.textContent = '×';
    const closeHandler = () => { dismiss(entry.id); };
    closeBtn.addEventListener('click', closeHandler);
    entry.closeButton = closeBtn;
    entry.closeHandler = closeHandler;
    actionsWrap.appendChild(closeBtn);
    toastEl.replaceChildren(contentWrap, actionsWrap);

    if (notif.level === 'undo' && !notif.persistent) {
      const listeners = [
        { type: 'mouseenter', handler: () => { entry.hoverPaused = true; pauseEntryTimer(entry); } },
        { type: 'mouseleave', handler: () => { entry.hoverPaused = false; resumeEntryTimer(entry); } },
        { type: 'focusin', handler: () => { entry.focusPaused = true; pauseEntryTimer(entry); } },
        { type: 'focusout', handler: () => { entry.focusPaused = false; resumeEntryTimer(entry); } },
      ];
      for (const l of listeners) toastEl.addEventListener(l.type, l.handler);
      entry.pauseListeners = listeners;
    }

    entry.remainingMs = notif.autoDismissMs ?? 0;
    entry.hoverPaused = false;
    entry.focusPaused = false;
    if (!notif.persistent && entry.remainingMs > 0) startEntryTimer(entry);
  }

  function findExisting(normalized: UiNotification): ActiveToastEntry | null {
    if (normalized.dedupeKey) {
      for (const entry of entriesById.values()) {
        if (entry.notif.dedupeKey === normalized.dedupeKey) return entry;
      }
    }
    return entriesById.get(normalized.id) ?? null;
  }

  function push(rawNotif: UiNotification): string {
    const normalized = normalizeNotification(rawNotif);
    const existing = findExisting(normalized);
    if (existing) {
      if (existing.id !== normalized.id) {
        entriesById.delete(existing.id);
        existing.id = normalized.id;
        entriesById.set(normalized.id, existing);
      }
      existing.notif = normalized;
      renderToastContent(existing);
      syncRootLayer();
      existing.toastEl.focus();
      return normalized.id;
    }

    const entry: ActiveToastEntry = {
      id: normalized.id, notif: normalized, toastEl: doc.createElement('div') as HTMLDivElement,
      actionButton: null, closeButton: null, closeHandler: null, timerId: null,
      remainingMs: normalized.autoDismissMs ?? 0, timerStartedAtMs: 0,
      hoverPaused: false, focusPaused: false, pauseListeners: [],
    };
    entriesById.set(normalized.id, entry);
    renderToastContent(entry);
    root.appendChild(entry.toastEl);
    syncRootLayer();
    return normalized.id;
  }

  function dismiss(id: string): boolean {
    const entry = entriesById.get(id);
    if (!entry) return false;
    entriesById.delete(id);
    detachEntryResources(entry);
    if (entry.toastEl.parentNode) entry.toastEl.parentNode.removeChild(entry.toastEl);
    syncRootLayer();
    return true;
  }

  const clearAll = (): void => { for (const id of Array.from(entriesById.keys())) dismiss(id); };

  return {
    get element(): HTMLDivElement { return root; },
    mount(container): void { container.appendChild(root); },
    unmount(): void { clearAll(); if (root.parentNode) root.parentNode.removeChild(root); },
    push, dismiss, clearAll,
    getActive(): readonly UiNotification[] { return Array.from(entriesById.values(), (e) => ({ ...e.notif })); },
  };
}

export function createExplainCallout(options: ExplainCalloutOptions): ExplainCalloutController {
  const doc = resolveDoc(options.doc);
  const el = doc.createElement('div') as HTMLDivElement;
  el.className = 'cami-callout-explain';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');

  const whyEl = makeParagraph(doc, 'cami-callout-explain-why', options.whyText);
  const howEl = makeParagraph(doc, 'cami-callout-explain-how', options.howToUnblockText);
  el.appendChild(whyEl);
  el.appendChild(howEl);

  let actionBtn: ButtonController | null = null;
  const renderAction = (label?: string): void => {
    if (actionBtn) { actionBtn.unmount(); actionBtn = null; }
    if (label && label.trim().length > 0) {
      actionBtn = createButton({
        label, variant: 'neutral', className: 'cami-callout-explain-action',
        onClick: options.onAction ? () => options.onAction?.() : undefined,
      });
      actionBtn.mount(el);
    }
  };
  renderAction(options.actionLabel);

  return {
    get element(): HTMLDivElement { return el; },
    mount(container): void { container.appendChild(el); },
    unmount(): void {
      if (actionBtn) { actionBtn.unmount(); actionBtn = null; }
      if (el.parentNode) el.parentNode.removeChild(el);
    },
    update(next): void {
      if (typeof next.whyText === 'string') whyEl.textContent = next.whyText;
      if (typeof next.howToUnblockText === 'string') howEl.textContent = next.howToUnblockText;
      if (next.actionLabel !== undefined) renderAction(next.actionLabel);
    },
  };
}
