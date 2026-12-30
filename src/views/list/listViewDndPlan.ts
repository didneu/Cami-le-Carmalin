/**
 * @file src/views/list/listViewDndPlan.ts
 * @description Calculs purs Drag & Drop hiérarchique WBS v1 pour la Vue Liste :
 *   zones de survol, garde anti-cycle, dates UTC pures `YYYY-MM-DD`, planification
 *   `computeHierarchyMovePlan` (verrou, rééquilibrage `'n'`, adoption de date cible)
 *   et garde sélection texte souris.
 */

import type { UUIDv7 } from '../../contracts/core.ts';
import type {
  ListRecordHierarchyDropPosition,
  ListRecordHierarchyMove,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import {
  generateRankKeyBetween,
  needsRankRebalance,
  rebalanceSiblingRankKeys,
} from '../../compute/rankKey.ts';

export const MOUSE_DRAG_VERTICAL_ESCAPE_PX = 9;
const NESTING_EDGE_RATIO = 0.28;
const MS_PER_UTC_DAY = 86_400_000;
const LEADING_YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/;
const MAX_ANCESTOR_STEPS = 256;

export interface HoverZoneRectLike {
  readonly top: number;
  readonly height: number;
}

export interface DragRowBoundsLike {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface ComputeHierarchyMovePlanParams {
  readonly records: readonly CanonicalRecord[];
  readonly movedRecordId: UUIDv7;
  readonly targetRecordId: UUIDv7 | null;
  readonly position: ListRecordHierarchyDropPosition;
  readonly dndNestingEnabled?: boolean;
  readonly adoptTargetDateOnDrop?: boolean;
}

export interface ShouldSuppressElementDragOptions {
  readonly pointerType?: string | null;
  readonly targetTagName?: string | null;
  readonly isInsideExplicitDragHandle?: boolean;
  readonly isInsideInteractiveControl?: boolean;
  readonly isContentEditable?: boolean;
  readonly isTouchTextUnlocked?: boolean;
  readonly selectionText?: string | null;
  readonly isInsideSelectableText?: boolean;
  readonly pointerDeltaY?: number;
  readonly leftRowBounds?: boolean;
  readonly pointerClientX?: number;
  readonly pointerClientY?: number;
  readonly rowRect?: DragRowBoundsLike | null;
}

function parseStrictYmdMs(raw: string | null | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const match = LEADING_YMD_REGEX.exec(raw.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const utcMs = Date.UTC(year, month - 1, day);
  const check = new Date(utcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return utcMs;
}

function formatUtcDateYmd(utcMs: number): string {
  const date = new Date(utcMs);
  const yyyy = String(date.getUTCFullYear()).padStart(4, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function compareByRankAndId(a: CanonicalRecord, b: CanonicalRecord): number {
  const rankA = typeof a.rankKey === 'string' ? a.rankKey : '';
  const rankB = typeof b.rankKey === 'string' ? b.rankKey : '';
  if (rankA < rankB) return -1;
  if (rankA > rankB) return 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function buildRecordMap(records: readonly CanonicalRecord[]): Map<string, CanonicalRecord> {
  const byId = new Map<string, CanonicalRecord>();
  for (const rec of records) {
    byId.set(rec.id, rec);
  }
  return byId;
}

function resolveEffectiveParentId(
  record: CanonicalRecord,
  byId: ReadonlyMap<string, CanonicalRecord>
): UUIDv7 | null {
  const pid = record.parentId;
  if (typeof pid !== 'string' || pid.length === 0 || pid === record.id) return null;
  return byId.has(pid) ? (pid as UUIDv7) : null;
}

function buildBlockedMove(
  movedRecordId: UUIDv7,
  targetRecordId: UUIDv7 | null,
  position: ListRecordHierarchyDropPosition,
  currentParentId: UUIDv7 | null,
  blockedReason: 'locked_noop' | 'forbidden'
): ListRecordHierarchyMove {
  return {
    movedRecordId,
    targetRecordId,
    position,
    nextParentId: currentParentId,
    rankUpdates: [],
    adoptedPrimaryDate: null,
    descendantDateShiftDays: 0,
    blockedReason,
  };
}

function hasDuplicateRankKeys(items: readonly CanonicalRecord[]): boolean {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.rankKey)) return true;
    seen.add(item.rankKey);
  }
  return false;
}

function computeSiblingRankUpdates(
  siblings: readonly CanonicalRecord[],
  moved: CanonicalRecord,
  insertIndex: number
): ReadonlyArray<{ readonly id: UUIDv7; readonly rankKey: string }> {
  const idx = Math.max(0, Math.min(insertIndex, siblings.length));
  const orderedIds: UUIDv7[] = [
    ...siblings.slice(0, idx).map((item) => item.id),
    moved.id,
    ...siblings.slice(idx).map((item) => item.id),
  ];

  const prevKey = idx > 0 ? siblings[idx - 1].rankKey : null;
  const nextKey = idx < siblings.length ? siblings[idx].rankKey : null;
  const collides =
    (prevKey !== null && prevKey === moved.rankKey) ||
    (nextKey !== null && nextKey === moved.rankKey) ||
    (prevKey !== null && nextKey !== null && prevKey >= nextKey);

  if (collides || hasDuplicateRankKeys([...siblings, moved])) {
    return rebalanceSiblingRankKeys(orderedIds);
  }

  try {
    const key = generateRankKeyBetween(prevKey, nextKey);
    const used = siblings.some((item) => item.rankKey === key);
    if (used || needsRankRebalance(key)) {
      return rebalanceSiblingRankKeys(orderedIds);
    }
    return [{ id: moved.id, rankKey: key }];
  } catch {
    return rebalanceSiblingRankKeys(orderedIds);
  }
}

/** Zone de dépôt fidèle v1 : `<= 28 %` before, `>= 72 %` after, centre inside (ou `50 %`). */
export function computeHierarchyHoverZone(
  clientY: number,
  rect: HoverZoneRectLike,
  nestingEnabled: boolean
): 'before' | 'after' | 'inside' {
  const safeHeight = Math.max(1, Number(rect.height) || 1);
  const ratio = (Number(clientY) - Number(rect.top)) / safeHeight;
  if (!nestingEnabled) return ratio < 0.5 ? 'before' : 'after';
  if (ratio <= NESTING_EDGE_RATIO) return 'before';
  if (ratio >= 1 - NESTING_EDGE_RATIO) return 'after';
  return 'inside';
}

/** Garde anti-cycle : interdit auto-parentage et déplacement vers un descendant. */
export function canAssignParentRecord(
  records: readonly CanonicalRecord[],
  movedId: UUIDv7,
  nextParentId: UUIDv7 | null
): boolean {
  if (nextParentId === null) return true;
  if (movedId === nextParentId) return false;

  const byId = buildRecordMap(records);
  const visited = new Set<string>();
  let cursor: string | null = nextParentId;
  let steps = 0;

  while (cursor !== null && steps < MAX_ANCESTOR_STEPS) {
    if (cursor === movedId) return false;
    if (visited.has(cursor)) return true;
    visited.add(cursor);

    const node = byId.get(cursor);
    if (!node) return true;
    cursor = resolveEffectiveParentId(node, byId);
    steps++;
  }
  return steps < MAX_ANCESTOR_STEPS;
}

/** Extrait la date `YYYY-MM-DD` prioritaire (`startLocal`, `dueLocal`, `endLocal`). */
export function extractPrimaryDateYmd(
  record: Pick<CanonicalRecord, 'startLocal' | 'dueLocal' | 'endLocal'> | null | undefined
): string | null {
  if (!record) return null;
  for (const raw of [record.startLocal, record.dueLocal, record.endLocal]) {
    const ms = parseStrictYmdMs(raw);
    if (ms !== null) return formatUtcDateYmd(ms);
  }
  return null;
}

/** Décale une date `YYYY-MM-DD` de `deltaDays` jours en UTC pur (sans dérive DST). */
export function shiftYmdByDays(ymd: string, deltaDays: number): string {
  const ms = parseStrictYmdMs(ymd);
  if (ms === null || !Number.isFinite(deltaDays)) return ymd;
  const whole = Math.trunc(deltaDays);
  return whole === 0 ? formatUtcDateYmd(ms) : formatUtcDateYmd(ms + whole * MS_PER_UTC_DAY);
}

/** Écart signé en jours calendaires (`toYmd - fromYmd`) en UTC pur. */
export function diffYmdDays(fromYmd: string, toYmd: string): number {
  const fromMs = parseStrictYmdMs(fromYmd);
  const toMs = parseStrictYmdMs(toYmd);
  if (fromMs === null || toMs === null) return 0;
  return Math.round((toMs - fromMs) / MS_PER_UTC_DAY);
}

/** Calcule le plan pur complet d'un déplacement Drag & Drop WBS en Vue Liste. */
export function computeHierarchyMovePlan(
  params: ComputeHierarchyMovePlanParams
): ListRecordHierarchyMove {
  const {
    records,
    movedRecordId,
    targetRecordId,
    position,
    dndNestingEnabled = true,
    adoptTargetDateOnDrop = true,
  } = params;

  const byId = buildRecordMap(records);
  const moved = byId.get(movedRecordId);
  if (!moved) {
    return buildBlockedMove(movedRecordId, targetRecordId, position, null, 'forbidden');
  }

  const currentParentId = resolveEffectiveParentId(moved, byId);
  let target: CanonicalRecord | null = null;
  let nextParentId: UUIDv7 | null = null;

  if (position === 'root') {
    nextParentId = null;
  } else {
    if (targetRecordId === null || targetRecordId === movedRecordId) {
      return buildBlockedMove(movedRecordId, targetRecordId, position, currentParentId, 'forbidden');
    }
    target = byId.get(targetRecordId) ?? null;
    if (!target) {
      return buildBlockedMove(movedRecordId, targetRecordId, position, currentParentId, 'forbidden');
    }
    nextParentId = position === 'inside' ? target.id : resolveEffectiveParentId(target, byId);
  }

  if (dndNestingEnabled === false && (position === 'inside' || nextParentId !== currentParentId)) {
    return buildBlockedMove(movedRecordId, targetRecordId, position, currentParentId, 'locked_noop');
  }
  if (!canAssignParentRecord(records, movedRecordId, nextParentId)) {
    return buildBlockedMove(movedRecordId, targetRecordId, position, currentParentId, 'forbidden');
  }

  const siblings = records
    .filter((rec) => rec.id !== movedRecordId && resolveEffectiveParentId(rec, byId) === nextParentId)
    .sort(compareByRankAndId);

  let insertIndex = siblings.length;
  if (position === 'before' && target) {
    const idx = siblings.findIndex((item) => item.id === target.id);
    insertIndex = idx >= 0 ? idx : 0;
  } else if (position === 'after' && target) {
    const idx = siblings.findIndex((item) => item.id === target.id);
    insertIndex = idx >= 0 ? idx + 1 : siblings.length;
  }

  const rankUpdates = computeSiblingRankUpdates(siblings, moved, insertIndex);
  let adoptedPrimaryDate: string | null = null;
  let descendantDateShiftDays = 0;

  if (adoptTargetDateOnDrop !== false && position !== 'root' && target !== null) {
    const targetYmd = extractPrimaryDateYmd(target);
    if (targetYmd !== null) {
      adoptedPrimaryDate = targetYmd;
      const oldMovedYmd = extractPrimaryDateYmd(moved);
      descendantDateShiftDays = oldMovedYmd !== null ? diffYmdDays(oldMovedYmd, targetYmd) : 0;
    }
  }

  return {
    movedRecordId,
    targetRecordId,
    position,
    nextParentId,
    rankUpdates,
    adoptedPrimaryDate,
    descendantDateShiftDays,
  };
}

function hasPointerLeftRowRect(opts: ShouldSuppressElementDragOptions): boolean {
  if (opts.leftRowBounds === true) return true;
  const rect = opts.rowRect;
  const x = opts.pointerClientX;
  const y = opts.pointerClientY;
  if (!rect || typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return false;
  }
  return x < rect.left || x > rect.right || y < rect.top || y > rect.bottom;
}

/** Garde sélection texte souris (bascule en drag dès `>= 9 px` vertical ou sortie de ligne). */
export function shouldSuppressElementDragForTextSelection(
  opts: ShouldSuppressElementDragOptions | null | undefined
): boolean {
  if (!opts) return false;
  if (opts.isInsideExplicitDragHandle) return false;
  if (opts.isInsideInteractiveControl || opts.isContentEditable) return true;

  const tag = String(opts.targetTagName ?? '').trim().toUpperCase();
  if (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' ||
    tag === 'A' ||
    tag === 'LABEL'
  ) {
    return true;
  }

  const pointerType = String(opts.pointerType ?? '').trim().toLowerCase();
  if (pointerType === 'touch' || pointerType === 'pen') {
    if (opts.isTouchTextUnlocked) return true;
    return typeof opts.selectionText === 'string' && opts.selectionText.trim().length > 0;
  }

  const escapedY =
    typeof opts.pointerDeltaY === 'number' &&
    Number.isFinite(opts.pointerDeltaY) &&
    Math.abs(opts.pointerDeltaY) >= MOUSE_DRAG_VERTICAL_ESCAPE_PX;
  if (escapedY || hasPointerLeftRowRect(opts)) return false;

  if (typeof opts.selectionText === 'string' && opts.selectionText.trim().length > 0) return true;
  return Boolean(opts.isInsideSelectableText);
}
