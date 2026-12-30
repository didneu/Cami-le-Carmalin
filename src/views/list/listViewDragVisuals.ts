/**
 * @file src/views/list/listViewDragVisuals.ts
 * @description Helpers DOM visuels, zones de dépôt, badge flottant `#dnd-hierarchy-floating-badge`
 *   et autoscroll `requestAnimationFrame` pour `listViewDragAndDrop.ts`.
 */

import type { UUIDv7 } from '../../contracts/core.ts';
import type { ListRecordHierarchyMove } from '../../contracts/plugins.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import type { DragRowBoundsLike } from './listViewDndPlan.ts';

export const FLOATING_BADGE_ID = 'dnd-hierarchy-floating-badge';
export const ROOT_DROPZONE_CLASS = 'cami-hierarchy-root-dropzone';
export const ROW_SELECTOR = '[data-list-record-id], [data-record-id]';

const INTERACTIVE_EXCLUDE_SELECTOR = [
  '[data-list-toggle-done="true"]',
  '.cami-list-done-slot',
  '[data-list-select="true"]',
  '[data-list-expand="true"]',
  '[data-list-restore]',
  '[data-list-purge]',
  'input',
  'select',
  'textarea',
  'a',
  'video',
  'audio',
  '[contenteditable="true"]',
].join(', ');

const SELECTABLE_TEXT_SELECTOR = [
  '[data-list-title="true"]',
  '.cami-list-primary-date',
  '.cami-list-due',
  '.cami-list-custom-date',
].join(', ');

const HOVER_CLASSES = [
  'is-dnd-drop-before',
  'is-dnd-drop-after',
  'is-dnd-drop-inside',
  'is-dnd-drop-forbidden',
] as const;

const AUTOSCROLL_EDGE_PX = 64;
const AUTOSCROLL_MAX_SPEED_PX = 16;
const BADGE_OFFSET_X = 14;
const BADGE_OFFSET_Y = 14;

export function asElement(target: EventTarget | null): Element | null {
  if (!target) return null;
  if (typeof (target as Element).closest === 'function') return target as Element;
  const parent = (target as Node).parentNode;
  return parent && typeof (parent as Element).closest === 'function' ? (parent as Element) : null;
}

export function getRowRecordId(row: HTMLElement): UUIDv7 | null {
  const id = row.getAttribute('data-list-record-id') || row.getAttribute('data-record-id');
  return id && id.length > 0 ? id : null;
}

export function findRow(target: EventTarget | null, container: HTMLElement): HTMLElement | null {
  const el = asElement(target);
  if (!el) return null;
  const row = el.closest(ROW_SELECTOR) as HTMLElement | null;
  if (!row) return null;
  if (typeof container.contains === 'function' && !container.contains(row)) return null;
  return row;
}

export function isExcludedInteractiveTarget(el: Element | null, row: HTMLElement): boolean {
  if (!el || el === row) return false;
  if (el.closest(INTERACTIVE_EXCLUDE_SELECTOR)) return true;
  const btn = el.closest('button');
  return Boolean(btn && btn.getAttribute('data-list-title') !== 'true');
}

export function isSelectableTextTarget(el: Element | null, row: HTMLElement): boolean {
  if (!el || el === row) return false;
  return Boolean(el.closest(SELECTABLE_TEXT_SELECTOR));
}

export function readRowRect(el: HTMLElement): (DragRowBoundsLike & { readonly height: number }) | null {
  if (typeof el.getBoundingClientRect !== 'function') return null;
  const rect = el.getBoundingClientRect();
  if (!rect || !Number.isFinite(rect.top) || !Number.isFinite(rect.height)) return null;
  return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, height: rect.height };
}

function findScrollContainer(el: HTMLElement, win: Window | undefined): HTMLElement | null {
  let cur: HTMLElement | null = el.parentElement;
  let steps = 0;
  while (cur && steps < 12) {
    if (
      typeof cur.scrollHeight === 'number' &&
      typeof cur.clientHeight === 'number' &&
      cur.scrollHeight > cur.clientHeight + 4
    ) {
      if (win && typeof win.getComputedStyle === 'function') {
        const oy = win.getComputedStyle(cur).overflowY;
        if (oy === 'auto' || oy === 'scroll' || oy === 'overlay') return cur;
      } else {
        return cur;
      }
    }
    cur = cur.parentElement;
    steps += 1;
  }
  return null;
}

function computeEdgeSpeed(y: number, top: number, bottom: number): number {
  if (y < top + AUTOSCROLL_EDGE_PX) {
    const ratio = Math.min(1, (top + AUTOSCROLL_EDGE_PX - y) / AUTOSCROLL_EDGE_PX);
    return -Math.ceil(ratio * AUTOSCROLL_MAX_SPEED_PX);
  }
  if (y > bottom - AUTOSCROLL_EDGE_PX) {
    const ratio = Math.min(1, (y - (bottom - AUTOSCROLL_EDGE_PX)) / AUTOSCROLL_EDGE_PX);
    return Math.ceil(ratio * AUTOSCROLL_MAX_SPEED_PX);
  }
  return 0;
}

export interface DndVisualsController {
  getBadgeLabel(move: ListRecordHierarchyMove): string;
  updateBadge(move: ListRecordHierarchyMove | null, x: number, y: number): void;
  removeBadge(): void;
  markRowHover(row: HTMLElement, move: ListRecordHierarchyMove): void;
  clearHoverRow(): void;
  syncRootDropzone(dz: HTMLElement | null, visible: boolean): void;
  startAutoScroll(pointerY: () => number, isActive: () => boolean): void;
  stopAutoScroll(): void;
}

export function createDndVisualsController(params: {
  readonly doc: Document;
  readonly win: Window | undefined;
  readonly container: HTMLElement;
  readonly i18nSvc: I18nContract;
}): DndVisualsController {
  const { doc, win, container, i18nSvc } = params;
  let badgeEl: HTMLElement | null = null;
  let hoveredRow: HTMLElement | null = null;
  let autoScrollRaf: number | null = null;

  const getBadgeLabel = (move: ListRecordHierarchyMove): string => {
    if (move.blockedReason === 'locked_noop') return i18nSvc.t('listView.dnd_nesting_locked');
    if (move.blockedReason === 'forbidden') return i18nSvc.t('listView.dnd_move_forbidden');
    if (move.position === 'root') return i18nSvc.t('listView.dnd_move_root');
    if (move.position === 'inside') return i18nSvc.t('listView.dnd_nest_inside');
    if (move.position === 'before') return i18nSvc.t('listView.dnd_move_before');
    return i18nSvc.t('listView.dnd_move_after');
  };

  const removeBadge = (): void => {
    if (badgeEl) {
      badgeEl.remove();
      badgeEl = null;
    }
    doc.getElementById?.(FLOATING_BADGE_ID)?.remove?.();
  };

  const updateBadge = (move: ListRecordHierarchyMove | null, x: number, y: number): void => {
    if (!move) {
      if (badgeEl) badgeEl.hidden = true;
      return;
    }
    if (!badgeEl) {
      badgeEl = doc.createElement('div');
      badgeEl.id = FLOATING_BADGE_ID;
      badgeEl.setAttribute('aria-hidden', 'true');
      doc.body.appendChild(badgeEl);
    }
    badgeEl.hidden = false;
    badgeEl.textContent = getBadgeLabel(move);
    badgeEl.classList.toggle('is-forbidden', Boolean(move.blockedReason));
    badgeEl.classList.toggle('is-root', !move.blockedReason && move.position === 'root');
    badgeEl.classList.toggle('is-inside', !move.blockedReason && move.position === 'inside');
    if (Number.isFinite(x) && Number.isFinite(y)) {
      badgeEl.style?.setProperty('left', `${Math.round(x + BADGE_OFFSET_X)}px`);
      badgeEl.style?.setProperty('top', `${Math.round(y + BADGE_OFFSET_Y)}px`);
    }
  };

  const clearHoverRow = (): void => {
    if (!hoveredRow) return;
    for (const cls of HOVER_CLASSES) hoveredRow.classList.remove(cls);
    hoveredRow = null;
  };

  const markRowHover = (row: HTMLElement, move: ListRecordHierarchyMove): void => {
    if (hoveredRow && hoveredRow !== row) clearHoverRow();
    for (const cls of HOVER_CLASSES) row.classList.remove(cls);
    hoveredRow = row;
    if (move.blockedReason) row.classList.add('is-dnd-drop-forbidden');
    else if (move.position === 'before') row.classList.add('is-dnd-drop-before');
    else if (move.position === 'after') row.classList.add('is-dnd-drop-after');
    else row.classList.add('is-dnd-drop-inside');
  };

  const syncRootDropzone = (dz: HTMLElement | null, visible: boolean): void => {
    if (!dz) return;
    dz.hidden = !visible;
    dz.classList.toggle('is-dnd-root-visible', visible);
    if (!visible) dz.classList.remove('is-dnd-root-target');
  };

  const stopAutoScroll = (): void => {
    if (autoScrollRaf === null) return;
    const id = autoScrollRaf;
    autoScrollRaf = null;
    if (win && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(id);
    } else if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(id);
    }
  };

  const startAutoScroll = (pointerY: () => number, isActive: () => boolean): void => {
    if (autoScrollRaf !== null || !isActive()) return;
    const schedule = (cb: FrameRequestCallback): number | null => {
      if (win && typeof win.requestAnimationFrame === 'function') return win.requestAnimationFrame(cb);
      if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
      return null;
    };
    const step = (): void => {
      if (!isActive()) {
        autoScrollRaf = null;
        return;
      }
      const y = pointerY();
      const scroller = findScrollContainer(container, win);
      if (scroller && typeof scroller.getBoundingClientRect === 'function') {
        const rect = scroller.getBoundingClientRect();
        const delta = computeEdgeSpeed(y, rect.top, rect.bottom);
        if (delta !== 0) scroller.scrollTop += delta;
      } else if (win && Number.isFinite(win.innerHeight) && win.innerHeight > 0) {
        const delta = computeEdgeSpeed(y, 0, win.innerHeight);
        if (delta !== 0 && typeof win.scrollBy === 'function') win.scrollBy(0, delta);
      }
      autoScrollRaf = schedule(step);
    };
    autoScrollRaf = schedule(step);
  };

  return {
    getBadgeLabel,
    updateBadge,
    removeBadge,
    markRowHover,
    clearHoverRow,
    syncRootDropzone,
    startAutoScroll,
    stopAutoScroll,
  };
}
