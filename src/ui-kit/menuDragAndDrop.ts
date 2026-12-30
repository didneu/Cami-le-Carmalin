/**
 * @file src/ui-kit/menuDragAndDrop.ts
 * @description DnD paresseux (`Option 5A`, `0 Ko` boot) Ligne 2 et Modale 1.
 */

export const MENU_MOUSE_DRAG_THRESHOLD_PX = 5;
export const MENU_TOUCH_HOLD_MS = 260;
export const MENU_TOUCH_CANCEL_PX = 12;
const CLICK_SUPPRESS_MS = 300;

export type MenuDropPosition = 'before' | 'after';

export interface MenuDragController {
  handlePointerDown(ev: PointerEvent): void;
  handleTouchStart(ev: TouchEvent): void;
  handleDragStart(ev: DragEvent): void;
  dispose(): void;
}

export interface MenuAxisDragOptions {
  readonly doc: Document;
  readonly host: HTMLElement;
  readonly getFullOrder: () => readonly string[];
  readonly onReorder: (nextOrder: readonly string[]) => void;
}

interface DropState {
  readonly targetId: string;
  readonly el: HTMLElement;
  readonly position: MenuDropPosition;
}

/** Calcule le nouvel ordre après déplacement de `draggedId` avant ou après `targetId`. */
export function computeReorderedMenuIds(
  order: readonly string[],
  draggedId: string,
  targetId: string,
  position: MenuDropPosition
): string[] {
  if (draggedId === targetId || !order.includes(draggedId) || !order.includes(targetId)) {
    return [...order];
  }
  const next = order.filter((id) => id !== draggedId);
  const idx = next.indexOf(targetId);
  next.splice(position === 'after' ? idx + 1 : idx, 0, draggedId);
  return next;
}

function asEl(node: EventTarget | null): Element | null {
  return node && typeof node === 'object' && (node as { nodeType?: number }).nodeType === 1
    ? (node as Element)
    : null;
}

function findItem(target: EventTarget | null, host: HTMLElement, attr: string): HTMLElement | null {
  const el = asEl(target);
  const match = el && typeof el.closest === 'function' ? el.closest(`[${attr}]`) : null;
  if (!match || (typeof host.contains === 'function' && !host.contains(match))) return null;
  return match as HTMLElement;
}

function isInteractiveChild(target: EventTarget | null, item: HTMLElement): boolean {
  const el = asEl(target);
  if (!el || el === item || typeof el.closest !== 'function') return false;
  return Boolean(el.closest('button, input, select, textarea, a'));
}

interface MenuRect {
  left: number;
  top: number;
  w: number;
  h: number;
}

interface PendingMouse {
  id: string;
  el: HTMLElement;
  x: number;
  y: number;
  pointerId: number;
}

interface PendingTouch {
  id: string;
  el: HTMLElement;
  x: number;
  y: number;
  timer: ReturnType<typeof setTimeout>;
}

interface BestCandidate {
  el: HTMLElement;
  id: string;
  dist: number;
  pos: MenuDropPosition;
}

function readBox(el: HTMLElement): MenuRect | null {
  const fn = (el as unknown as { getBoundingClientRect?: () => DOMRect }).getBoundingClientRect;
  if (typeof fn !== 'function') return null;
  const r = fn.call(el);
  if (!r || !Number.isFinite(r.left) || !Number.isFinite(r.top)) return null;
  return { left: r.left, top: r.top, w: r.width, h: r.height };
}

function createEngine(
  opts: MenuAxisDragOptions,
  horizontal: boolean,
  attr: 'data-action-id' | 'data-menu-order-id',
  excludeInteractive: boolean
): MenuDragController {
  const { doc, host, getFullOrder, onReorder } = opts;
  let disposed = false;
  let suppressClickUntil = 0;
  let drop: DropState | null = null;
  let active: {
    source: 'pointer' | 'touch' | 'html5';
    id: string;
    el: HTMLElement;
    pointerId: number | null;
  } | null = null;
  let pendingMouse: PendingMouse | null = null;
  let pendingTouch: PendingTouch | null = null;

  const clearDrop = (): void => {
    const marked = host.querySelectorAll('.is-menu-drop-before, .is-menu-drop-after');
    for (let i = 0; i < marked.length; i += 1) {
      marked[i].classList.remove('is-menu-drop-before', 'is-menu-drop-after');
    }
    drop = null;
  };

  const clearTouch = (): void => {
    if (pendingTouch) clearTimeout(pendingTouch.timer);
    pendingTouch = null;
  };

  const begin = (source: 'pointer' | 'touch' | 'html5', el: HTMLElement, id: string, pointerId: number | null): void => {
    active = { source, id, el, pointerId };
    el.classList.add('is-menu-dragging');
    host.classList.add('is-menu-reordering');
  };

  const finish = (commit: boolean): void => {
    clearTouch();
    pendingMouse = null;
    const prev = active;
    const tgt = drop;
    clearDrop();
    active = null;
    if (prev) {
      prev.el.classList.remove('is-menu-dragging');
      host.classList.remove('is-menu-reordering');
    }
    if (!commit || !prev || !tgt || disposed) return;
    suppressClickUntil = Date.now() + CLICK_SUPPRESS_MS;
    const cur = getFullOrder();
    const next = computeReorderedMenuIds(cur, prev.id, tgt.targetId, tgt.position);
    if (next.length === cur.length && next.some((id, i) => id !== cur[i])) {
      onReorder(next);
    }
  };

  const pickTarget = (target: EventTarget | null, x: number, y: number): DropState | null => {
    if (!active) return null;
    const side = (b: MenuRect): MenuDropPosition =>
      horizontal ? (x < b.left + b.w / 2 ? 'before' : 'after') : (y < b.top + b.h / 2 ? 'before' : 'after');
    const direct = findItem(target, host, attr);
    const directId = direct?.getAttribute(attr);
    if (direct && directId && directId !== active.id) {
      const box = readBox(direct);
      return { targetId: directId, el: direct, position: box ? side(box) : 'after' };
    }
    const nodes = host.querySelectorAll(`[${attr}]`);
    let best: BestCandidate | null = null;
    for (let i = 0; i < nodes.length; i += 1) {
      const el = nodes[i] as HTMLElement;
      const id = el.getAttribute(attr);
      if (!id || id === active.id) continue;
      const box = readBox(el);
      if (!box) continue;
      const cx = box.left + box.w / 2;
      const cy = box.top + box.h / 2;
      const dist = horizontal ? Math.hypot(x - cx, (y - cy) * 2) : Math.hypot((x - cx) * 2, y - cy);
      if (!best || dist < best.dist) best = { el, id, dist, pos: side(box) };
    }
    return best ? { targetId: best.id, el: best.el, position: best.pos } : null;
  };

  const mark = (next: DropState | null): void => {
    clearDrop();
    if (!next) return;
    next.el.classList.add(next.position === 'before' ? 'is-menu-drop-before' : 'is-menu-drop-after');
    drop = next;
  };

  const canDrag = (target: EventTarget | null): { el: HTMLElement; id: string } | null => {
    if (disposed) return null;
    const el = findItem(target, host, attr);
    const id = el?.getAttribute(attr);
    if (!el || !id || (excludeInteractive && isInteractiveChild(target, el))) return null;
    return { el, id };
  };

  const onClickCap = (ev: Event): void => {
    if (Date.now() < suppressClickUntil) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  };
  const onPointerMove = (ev: Event): void => {
    const pe = ev as PointerEvent;
    const x = Number.isFinite(pe.clientX) ? pe.clientX : 0;
    const y = Number.isFinite(pe.clientY) ? pe.clientY : 0;
    if (pendingMouse && pe.pointerId === pendingMouse.pointerId && !active) {
      if (Math.hypot(x - pendingMouse.x, y - pendingMouse.y) < MENU_MOUSE_DRAG_THRESHOLD_PX) return;
      const pm = pendingMouse;
      pendingMouse = null;
      begin('pointer', pm.el, pm.id, pm.pointerId);
    }
    if (!active || active.source !== 'pointer' || active.pointerId !== pe.pointerId) return;
    ev.preventDefault();
    mark(pickTarget(ev.target, x, y));
  };
  const onPointerUp = (ev: Event): void => {
    const pe = ev as PointerEvent;
    if (pendingMouse && pe.pointerId === pendingMouse.pointerId && !active) {
      pendingMouse = null;
      return;
    }
    if (!active || active.source !== 'pointer' || active.pointerId !== pe.pointerId) return;
    const resolved = pickTarget(ev.target, pe.clientX ?? 0, pe.clientY ?? 0);
    if (resolved) mark(resolved);
    finish(true);
  };
  const onPointerCancel = (): void => {
    pendingMouse = null;
    if (active?.source === 'pointer') finish(false);
  };
  const onTouchMove = (ev: Event): void => {
    const touch = (ev as TouchEvent).touches?.[0];
    if (!touch || disposed) return;
    if (pendingTouch && !active) {
      if (Math.hypot(touch.clientX - pendingTouch.x, touch.clientY - pendingTouch.y) > MENU_TOUCH_CANCEL_PX) {
        clearTouch();
      }
      return;
    }
    if (!active || active.source !== 'touch') return;
    ev.preventDefault();
    const hit = typeof doc.elementFromPoint === 'function' ? doc.elementFromPoint(touch.clientX, touch.clientY) : ev.target;
    mark(pickTarget(hit, touch.clientX, touch.clientY));
  };
  const onTouchEnd = (): void => {
    clearTouch();
    if (active?.source === 'touch') finish(true);
  };
  const onTouchCancel = (): void => {
    clearTouch();
    if (active?.source === 'touch') finish(false);
  };
  const onDragOver = (ev: Event): void => {
    if (!active || active.source !== 'html5' || disposed) return;
    ev.preventDefault();
    const de = ev as DragEvent;
    mark(pickTarget(ev.target, de.clientX ?? 0, de.clientY ?? 0));
  };
  const onDrop = (ev: Event): void => {
    if (!active || active.source !== 'html5' || disposed) return;
    ev.preventDefault();
    const de = ev as DragEvent;
    const resolved = pickTarget(ev.target, de.clientX ?? 0, de.clientY ?? 0);
    if (resolved) mark(resolved);
    finish(true);
  };
  const onDragEnd = (): void => { if (active?.source === 'html5') finish(false); };

  host.addEventListener('click', onClickCap, true);
  host.addEventListener('dragover', onDragOver);
  host.addEventListener('drop', onDrop);
  host.addEventListener('dragend', onDragEnd);
  doc.addEventListener('pointermove', onPointerMove);
  doc.addEventListener('pointerup', onPointerUp);
  doc.addEventListener('pointercancel', onPointerCancel);
  doc.addEventListener('touchmove', onTouchMove, { passive: false });
  doc.addEventListener('touchend', onTouchEnd);
  doc.addEventListener('touchcancel', onTouchCancel);

  return {
    handlePointerDown(ev): void {
      if (ev.pointerType === 'touch' || (typeof ev.button === 'number' && ev.button !== 0)) return;
      const hit = canDrag(ev.target);
      if (!hit) return;
      pendingMouse = {
        id: hit.id,
        el: hit.el,
        x: Number.isFinite(ev.clientX) ? ev.clientX : 0,
        y: Number.isFinite(ev.clientY) ? ev.clientY : 0,
        pointerId: typeof ev.pointerId === 'number' ? ev.pointerId : 1,
      };
    },
    handleTouchStart(ev): void {
      const touch = ev.touches?.[0];
      if (!touch || (ev.touches && ev.touches.length > 1)) return;
      const hit = canDrag(ev.target);
      if (!hit) return;
      clearTouch();
      const timer = setTimeout(() => {
        pendingTouch = null;
        if (!disposed) begin('touch', hit.el, hit.id, null);
      }, MENU_TOUCH_HOLD_MS);
      pendingTouch = { id: hit.id, el: hit.el, x: touch.clientX, y: touch.clientY, timer };
    },
    handleDragStart(ev): void {
      const hit = canDrag(ev.target);
      if (!hit) return;
      pendingMouse = null;
      clearTouch();
      if (active && active.source !== 'html5') finish(false);
      begin('html5', hit.el, hit.id, null);
      try { ev.dataTransfer?.setData('text/plain', hit.id); } catch { /* ignore */ }
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      finish(false);
      host.removeEventListener('click', onClickCap, true);
      host.removeEventListener('dragover', onDragOver);
      host.removeEventListener('drop', onDrop);
      host.removeEventListener('dragend', onDragEnd);
      doc.removeEventListener('pointermove', onPointerMove);
      doc.removeEventListener('pointerup', onPointerUp);
      doc.removeEventListener('pointercancel', onPointerCancel);
      doc.removeEventListener('touchmove', onTouchMove);
      doc.removeEventListener('touchend', onTouchEnd);
      doc.removeEventListener('touchcancel', onTouchCancel);
    },
  };
}

/** Active le glisser-déposer horizontal des boutons `[data-action-id]` de la Ligne 2. */
export const attachToolbarHorizontalDrag = (opts: MenuAxisDragOptions): MenuDragController =>
  createEngine(opts, true, 'data-action-id', false);

/** Active le glisser-déposer vertical des lignes `[data-menu-order-id]` dans Modale 1. */
export const attachModalVerticalDrag = (opts: MenuAxisDragOptions): MenuDragController =>
  createEngine(opts, false, 'data-menu-order-id', true);
