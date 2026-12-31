/**
 * @file src/views/list/listViewDragAndDrop.ts
 * @description Contrôleur interactif Drag & Drop hiérarchique fidèle v1 pour la Vue Liste :
 *   mixte sélection texte souris (`>= 9 px` vertical ou sortie de ligne), appui long tactile
 *   `260 ms` (annulé si `> 12 px`), HTML5 DnD, zone racine et suppression du clic fantôme.
 */

import type { UUIDv7 } from '../../contracts/core.ts';
import type {
  ListRecordHierarchyDropPosition,
  ListRecordHierarchyMove,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import {
  computeHierarchyHoverZone,
  computeHierarchyMovePlan,
  shouldSuppressElementDragForTextSelection,
  type DragRowBoundsLike,
} from './listViewDndPlan.ts';
import {
  FLOATING_BADGE_ID,
  ROOT_DROPZONE_CLASS,
  ROW_SELECTOR,
  asElement,
  createDndVisualsController,
  findRow,
  getRowRecordId,
  isExcludedInteractiveTarget,
  isSelectableTextTarget,
  readRowRect,
} from './listViewDragVisuals.ts';

export { FLOATING_BADGE_ID, ROOT_DROPZONE_CLASS };

const MOUSE_DRAG_START_PX = 5;
const TOUCH_HOLD_MS = 260;
const TOUCH_CANCEL_MOVE_PX = 12;
const POST_DRAG_CLICK_SUPPRESS_MS = 300;

export interface ListViewDndContext {
  readonly records: readonly CanonicalRecord[];
  readonly readOnly: boolean;
  readonly includeTrashed: boolean;
  readonly dndNestingEnabled?: boolean;
  readonly adoptTargetDateOnDrop?: boolean;
  readonly rootDropzoneEl: HTMLElement | null;
  readonly onMoveRecord?: (move: ListRecordHierarchyMove) => void;
  readonly onLegacyReorder?: (movedRecordId: UUIDv7, targetRecordId: UUIDv7) => void;
}

export interface ListViewDragAndDropOptions {
  readonly doc: Document;
  readonly win?: Window;
  readonly container: HTMLElement;
  readonly i18nSvc: I18nContract;
  readonly getContext: () => ListViewDndContext;
}

export interface ListViewDragAndDropController {
  syncState(): void;
  dispose(): void;
}

interface ActiveDragState {
  readonly source: 'html5' | 'pointer' | 'touch';
  readonly movedRecordId: UUIDv7;
  readonly movedParentId: string;
  readonly isVirtual: boolean;
  readonly sourceRow: HTMLElement;
  readonly pointerId: number | null;
}

interface HoverTargetState {
  readonly targetRecordId: UUIDv7 | null;
  readonly move: ListRecordHierarchyMove;
}

/** Crée le contrôleur Drag & Drop hiérarchique complet pour la Vue Liste. */
export function createListViewDragAndDropController(
  options: ListViewDragAndDropOptions
): ListViewDragAndDropController {
  const { doc, container, i18nSvc, getContext } = options;
  const win = options.win ?? (typeof window !== 'undefined' ? window : undefined);
  const visuals = createDndVisualsController({ doc, win, container, i18nSvc });
  const abort = new AbortController();
  const { signal } = abort;

  let rowsAbort: AbortController | null = null;
  let activeDrag: ActiveDragState | null = null;
  let hoverState: HoverTargetState | null = null;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let suppressClickUntilMs = 0;
  let disposed = false;

  let mousePending: {
    readonly row: HTMLElement;
    readonly recordId: UUIDv7;
    readonly startX: number;
    readonly startY: number;
    readonly pointerId: number;
    readonly startedOnText: boolean;
    readonly rowRect: DragRowBoundsLike | null;
  } | null = null;

  let touchPending: {
    readonly row: HTMLElement;
    readonly recordId: UUIDv7;
    readonly startX: number;
    readonly startY: number;
    readonly timer: ReturnType<typeof setTimeout>;
  } | null = null;

  const isNestingEnabled = (): boolean => {
    const ctx = getContext();
    if (ctx.dndNestingEnabled !== undefined) return Boolean(ctx.dndNestingEnabled);
    return container.querySelector('.cami-list-rows')?.getAttribute('data-dnd-nesting') === 'true';
  };

  const isDndAllowed = (): boolean => {
    const ctx = getContext();
    return !ctx.readOnly && !ctx.includeTrashed && !disposed;
  };

  const getSelectionText = (): string => {
    try {
      return (win?.getSelection?.()?.toString() ?? '').trim();
    } catch {
      return '';
    }
  };

  const clearSelection = (): void => {
    try {
      win?.getSelection?.()?.removeAllRanges?.();
    } catch {
      /* ignore */
    }
  };

  const pointTarget = (x: number, y: number, fallback: EventTarget | null): EventTarget | null => (
    typeof doc.elementFromPoint === 'function' && Number.isFinite(x)
      ? (doc.elementFromPoint(x, y) ?? fallback)
      : fallback
  );

  const syncRootDropzone = (): void => {
    const show = Boolean(
      activeDrag && !activeDrag.isVirtual && activeDrag.movedParentId.length > 0 && isNestingEnabled()
    );
    visuals.syncRootDropzone(getContext().rootDropzoneEl, show);
  };

  const clearHover = (): void => {
    visuals.clearHoverRow();
    getContext().rootDropzoneEl?.classList.remove('is-dnd-root-target');
    hoverState = null;
  };

  const cancelTouchPending = (): void => {
    if (!touchPending) return;
    clearTimeout(touchPending.timer);
    touchPending = null;
  };

  const restoreMousePending = (): void => {
    if (!mousePending) return;
    if (isDndAllowed()) mousePending.row.setAttribute('draggable', 'true');
    mousePending = null;
  };

  const endDrag = (suppressClick: boolean): void => {
    visuals.stopAutoScroll();
    clearHover();
    if (activeDrag) {
      activeDrag.sourceRow.classList.remove('is-dnd-dragging', 'cami-list-row--dragging');
    }
    activeDrag = null;
    doc.body?.classList?.remove('is-dnd-dragging', 'is-dnd-dragging-subelement');
    syncRootDropzone();
    visuals.removeBadge();
    if (suppressClick) suppressClickUntilMs = Date.now() + POST_DRAG_CLICK_SUPPRESS_MS;
  };

  const startDrag = (
    source: ActiveDragState['source'],
    row: HTMLElement,
    recordId: UUIDv7,
    pointerId: number | null
  ): void => {
    const parentId = row.getAttribute('data-parent-id') ?? '';
    const isVirtual = row.getAttribute('data-virtual-occurrence') === 'true';
    clearSelection();
    activeDrag = { source, movedRecordId: recordId, movedParentId: parentId, isVirtual, sourceRow: row, pointerId };
    row.classList.add('is-dnd-dragging', 'cami-list-row--dragging');
    doc.body?.classList?.add('is-dnd-dragging');
    if (isNestingEnabled() && parentId.length > 0 && !isVirtual) {
      doc.body?.classList?.add('is-dnd-dragging-subelement');
    }
    syncRootDropzone();
  };

  const updateHoverAt = (target: EventTarget | null, clientX: number, clientY: number): void => {
    if (!activeDrag) return;
    lastPointerX = clientX;
    lastPointerY = clientY;
    const ctx = getContext();
    const nesting = isNestingEnabled();
    const adoptDate = ctx.adoptTargetDateOnDrop !== false;
    const el = asElement(target);
    const dz = ctx.rootDropzoneEl;

    if (dz && !dz.hidden && el && (el === dz || (typeof dz.contains === 'function' && dz.contains(el)))) {
      visuals.clearHoverRow();
      dz.classList.add('is-dnd-root-target');
      const move = computeHierarchyMovePlan({
        records: ctx.records,
        movedRecordId: activeDrag.movedRecordId,
        targetRecordId: null,
        position: 'root',
        dndNestingEnabled: nesting,
        adoptTargetDateOnDrop: adoptDate,
      });
      hoverState = { targetRecordId: null, move };
      visuals.updateBadge(move, clientX, clientY);
      return;
    }

    dz?.classList.remove('is-dnd-root-target');
    const row = el ? findRow(el, container) : null;
    const targetId = row ? getRowRecordId(row) : null;
    if (!row || !targetId || targetId === activeDrag.movedRecordId) {
      clearHover();
      visuals.updateBadge(null, clientX, clientY);
      return;
    }

    const rect = readRowRect(row);
    const effectiveNesting = activeDrag.isVirtual ? false : nesting;
    const position: ListRecordHierarchyDropPosition = rect && Number.isFinite(clientY)
      ? computeHierarchyHoverZone(clientY, rect, effectiveNesting)
      : 'after';
    let move = computeHierarchyMovePlan({
      records: ctx.records,
      movedRecordId: activeDrag.movedRecordId,
      targetRecordId: targetId,
      position,
      dndNestingEnabled: effectiveNesting,
      adoptTargetDateOnDrop: adoptDate,
    });
    const rowDateRaw = row.getAttribute('data-primary-date')?.trim().slice(0, 10) ?? '';
    const rowDate = /^\d{4}-\d{2}-\d{2}$/.test(rowDateRaw) ? rowDateRaw : null;
    if (activeDrag.isVirtual) {
      const targetDate = rowDate ?? move.adoptedPrimaryDate;
      if (move.blockedReason === 'locked_noop' && position !== 'inside') {
        move = { ...move, blockedReason: undefined, adoptedPrimaryDate: targetDate };
      } else if (!move.blockedReason && targetDate && move.adoptedPrimaryDate !== targetDate) {
        move = { ...move, adoptedPrimaryDate: targetDate };
      }
    } else if (adoptDate && !move.blockedReason && rowDate && move.adoptedPrimaryDate !== rowDate) {
      move = { ...move, adoptedPrimaryDate: rowDate };
    }
    visuals.markRowHover(row, move);
    hoverState = { targetRecordId: targetId, move };
    visuals.updateBadge(move, clientX, clientY);
  };

  const commitDrop = (): void => {
    const pending = hoverState;
    const drag = activeDrag;
    endDrag(Boolean(drag));
    if (!drag || !pending) return;
    const ctx = getContext();
    if (ctx.onMoveRecord) {
      ctx.onMoveRecord(pending.move);
      return;
    }
    if (!pending.move.blockedReason && pending.targetRecordId && ctx.onLegacyReorder) {
      ctx.onLegacyReorder(drag.movedRecordId, pending.targetRecordId);
    }
  };

  const driveAutoScroll = (): void => {
    visuals.startAutoScroll(() => lastPointerY, () => Boolean(activeDrag) && !disposed);
  };

  container.addEventListener(
    'click',
    (ev: Event) => {
      if (Date.now() < suppressClickUntilMs) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    },
    { capture: true, signal }
  );

  const onDragStart = (ev: Event): void => {
    if (!isDndAllowed()) return;
    const row = findRow(ev.currentTarget ?? ev.target, container);
    if (!row) return;
    const tgt = asElement(ev.target);
    if (isExcludedInteractiveTarget(tgt, row)) {
      ev.preventDefault();
      return;
    }
    const recordId = getRowRecordId(row);
    if (!recordId) return;
    const isText = isSelectableTextTarget(tgt, row);
    if (
      shouldSuppressElementDragForTextSelection({
        pointerType: 'mouse',
        targetTagName: isText ? 'SPAN' : tgt?.tagName,
        isInsideSelectableText: isText,
        selectionText: getSelectionText(),
      })
    ) {
      if (ev.cancelable) ev.preventDefault();
      return;
    }
    ev.stopPropagation();
    restoreMousePending();
    cancelTouchPending();
    const dragEv = ev as DragEvent;
    if (dragEv.dataTransfer) {
      dragEv.dataTransfer.effectAllowed = 'move';
      try {
        dragEv.dataTransfer.setData('text/plain', recordId);
      } catch {
        /* ignore */
      }
    }
    startDrag('html5', row, recordId, null);
  };

  const onDragOver = (ev: Event): void => {
    if (!activeDrag || activeDrag.source !== 'html5') return;
    ev.preventDefault();
    ev.stopPropagation();
    const dragEv = ev as DragEvent;
    if (dragEv.dataTransfer) dragEv.dataTransfer.dropEffect = 'move';
    const x = Number.isFinite(dragEv.clientX) ? dragEv.clientX : lastPointerX;
    const y = Number.isFinite(dragEv.clientY) ? dragEv.clientY : lastPointerY;
    updateHoverAt(pointTarget(x, y, ev.currentTarget ?? ev.target), x, y);
    driveAutoScroll();
  };

  const onDrop = (ev: Event): void => {
    if (!activeDrag || activeDrag.source !== 'html5') return;
    ev.preventDefault();
    ev.stopPropagation();
    const dragEv = ev as DragEvent;
    const x = Number.isFinite(dragEv.clientX) ? dragEv.clientX : lastPointerX;
    const y = Number.isFinite(dragEv.clientY) ? dragEv.clientY : lastPointerY;
    updateHoverAt(pointTarget(x, y, ev.currentTarget ?? ev.target), x, y);
    commitDrop();
  };

  const onDragEnd = (): void => {
    if (activeDrag?.source === 'html5') endDrag(true);
  };

  const onPointerDown = (ev: Event): void => {
    const pe = ev as PointerEvent;
    if (pe.pointerType !== 'mouse' || pe.button !== 0 || !isDndAllowed()) return;
    const row = findRow(ev.currentTarget ?? pe.target, container);
    if (!row) return;
    const tgt = asElement(pe.target);
    if (isExcludedInteractiveTarget(tgt, row)) return;
    const recordId = getRowRecordId(row);
    if (!recordId) return;
    const startedOnText = isSelectableTextTarget(tgt, row);
    if (startedOnText) row.setAttribute('draggable', 'false');
    mousePending = {
      row,
      recordId,
      startX: pe.clientX,
      startY: pe.clientY,
      pointerId: pe.pointerId,
      startedOnText,
      rowRect: readRowRect(row),
    };
  };

  const onTouchStart = (ev: Event): void => {
    const te = ev as TouchEvent;
    if (!isDndAllowed()) return;
    if (!te.touches || te.touches.length !== 1) {
      cancelTouchPending();
      if (activeDrag?.source === 'touch') endDrag(false);
      return;
    }
    const row = findRow(ev.currentTarget ?? te.target, container);
    if (!row) return;
    if (isExcludedInteractiveTarget(asElement(te.target), row)) return;
    const recordId = getRowRecordId(row);
    if (!recordId) return;
    cancelTouchPending();
    const touch = te.touches[0];
    const timer = setTimeout(() => {
      touchPending = null;
      if (!isDndAllowed() || activeDrag) return;
      startDrag('touch', row, recordId, null);
      visuals.updateBadge(
        computeHierarchyMovePlan({
          records: getContext().records,
          movedRecordId: recordId,
          targetRecordId: null,
          position: 'after',
          dndNestingEnabled: isNestingEnabled(),
          adoptTargetDateOnDrop: false,
        }),
        touch.clientX,
        touch.clientY
      );
    }, TOUCH_HOLD_MS);
    touchPending = { row, recordId, startX: touch.clientX, startY: touch.clientY, timer };
  };

  const onTouchMove = (ev: Event): void => {
    const te = ev as TouchEvent;
    const touch = te.touches?.[0];
    if (!touch) return;
    if (activeDrag?.source === 'touch') {
      if (te.cancelable) te.preventDefault();
      updateHoverAt(pointTarget(touch.clientX, touch.clientY, ev.target), touch.clientX, touch.clientY);
      driveAutoScroll();
      return;
    }
    if (touchPending && Math.hypot(touch.clientX - touchPending.startX, touch.clientY - touchPending.startY) > TOUCH_CANCEL_MOVE_PX) {
      cancelTouchPending();
    }
  };

  const onTouchEnd = (): void => {
    cancelTouchPending();
    if (activeDrag?.source === 'touch') commitDrop();
  };

  const onTouchCancel = (): void => {
    cancelTouchPending();
    if (activeDrag?.source === 'touch') endDrag(false);
  };

  const bindTargets = (): void => {
    rowsAbort?.abort();
    rowsAbort = new AbortController();
    const rs = rowsAbort.signal;
    const dz = getContext().rootDropzoneEl;
    if (dz) {
      dz.addEventListener('dragover', onDragOver, { signal: rs });
      dz.addEventListener('drop', onDrop, { signal: rs });
    }
    for (const node of Array.from(container.querySelectorAll(ROW_SELECTOR))) {
      const row = node as HTMLElement;
      row.addEventListener('dragstart', onDragStart, { signal: rs });
      row.addEventListener('dragover', onDragOver, { signal: rs });
      row.addEventListener('drop', onDrop, { signal: rs });
      row.addEventListener('dragend', onDragEnd, { signal: rs });
      row.addEventListener('pointerdown', onPointerDown, { signal: rs });
      row.addEventListener('touchstart', onTouchStart, { passive: true, signal: rs });
      row.addEventListener('touchmove', onTouchMove, { passive: false, signal: rs });
      row.addEventListener('touchend', onTouchEnd, { signal: rs });
      row.addEventListener('touchcancel', onTouchCancel, { signal: rs });
    }
  };

  if (win) {
    win.addEventListener(
      'pointermove',
      (ev: Event) => {
        const pe = ev as PointerEvent;
        if (activeDrag?.source === 'pointer' && pe.pointerId === activeDrag.pointerId) {
          updateHoverAt(pointTarget(pe.clientX, pe.clientY, pe.target), pe.clientX, pe.clientY);
          driveAutoScroll();
          return;
        }
        if (!mousePending || pe.pointerId !== mousePending.pointerId || activeDrag) return;
        const dx = pe.clientX - mousePending.startX;
        const dy = pe.clientY - mousePending.startY;
        if (mousePending.startedOnText) {
          const suppressed = shouldSuppressElementDragForTextSelection({
            pointerType: 'mouse',
            targetTagName: 'SPAN',
            isInsideSelectableText: true,
            selectionText: getSelectionText(),
            pointerDeltaY: dy,
            pointerClientX: pe.clientX,
            pointerClientY: pe.clientY,
            rowRect: mousePending.rowRect,
          });
          if (suppressed) return;
        } else if (Math.hypot(dx, dy) < MOUSE_DRAG_START_PX) {
          return;
        }
        const pending = mousePending;
        restoreMousePending();
        startDrag('pointer', pending.row, pending.recordId, pending.pointerId);
        updateHoverAt(pointTarget(pe.clientX, pe.clientY, pe.target), pe.clientX, pe.clientY);
        driveAutoScroll();
      },
      { signal }
    );
    win.addEventListener(
      'pointerup',
      (ev: Event) => {
        const pe = ev as PointerEvent;
        if (activeDrag?.source === 'pointer' && pe.pointerId === activeDrag.pointerId) commitDrop();
        else if (mousePending && pe.pointerId === mousePending.pointerId) restoreMousePending();
      },
      { signal }
    );
    win.addEventListener(
      'pointercancel',
      () => {
        restoreMousePending();
        if (activeDrag?.source === 'pointer') endDrag(false);
      },
      { signal }
    );
  }

  bindTargets();

  return {
    syncState(): void {
      if (disposed) return;
      if (!isDndAllowed() && activeDrag) endDrag(false);
      else syncRootDropzone();
      bindTargets();
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      rowsAbort?.abort();
      rowsAbort = null;
      cancelTouchPending();
      restoreMousePending();
      endDrag(false);
      abort.abort();
    },
  };
}
