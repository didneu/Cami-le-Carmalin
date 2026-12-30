/**
 * @file src/renderer/hierarchyMoveHelpers.ts
 * @description Helpers purs d'application atomique (`1 Undo`) d'un `ListRecordHierarchyMove`.
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { ListRecordHierarchyMove } from '../contracts/plugins.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../contracts/workerQueries.ts';
import { localIsoToUtcMs, shiftLocalIso } from '../compute/dateTimeMath.ts';

const LEADING_YMD_REGEX = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/;
const MS_PER_UTC_DAY = 86_400_000;
const MAX_TREE_STEPS = 512;

export interface RecordPatchEntry {
  readonly recordId: UUIDv7;
  readonly patch: Partial<CanonicalRecord>;
}

export interface BuildHierarchyMovePatchesParams {
  readonly records: readonly CanonicalRecord[];
  readonly move: ListRecordHierarchyMove;
  readonly nowMs: number;
  readonly actorUserId?: UUIDv7 | null;
  readonly carnetPrimaryDateField?: RecurrenceAnchorKey;
}

export interface BuildHierarchyMovePatchesResult {
  readonly patches: readonly RecordPatchEntry[];
  readonly blockedReason?: 'locked_noop' | 'forbidden';
}

function parseLeadingYmdUtcMs(raw: string | null | undefined): number | null {
  if (typeof raw !== 'string') return null;
  const match = LEADING_YMD_REGEX.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

function diffYmd(fromRaw: string | null | undefined, toYmd: string): number {
  const fromMs = parseLeadingYmdUtcMs(fromRaw);
  const toMs = parseLeadingYmdUtcMs(toYmd);
  if (fromMs === null || toMs === null) return 0;
  return Math.round((toMs - fromMs) / MS_PER_UTC_DAY);
}

function shiftDateFieldsByDays(
  rec: CanonicalRecord,
  deltaDays: number
): Partial<CanonicalRecord> {
  if (deltaDays === 0) return {};
  const patch: Record<string, unknown> = {};
  const startTz = rec.startTz ?? null;
  const endTz = rec.endTz ?? startTz;
  if (typeof rec.startLocal === 'string' && parseLeadingYmdUtcMs(rec.startLocal) !== null) {
    const shifted = shiftLocalIso(rec.startLocal, { deltaDays });
    if (shifted) {
      patch.startLocal = shifted;
      patch.startUtcMs = localIsoToUtcMs(shifted, startTz);
    }
  }
  if (typeof rec.dueLocal === 'string' && parseLeadingYmdUtcMs(rec.dueLocal) !== null) {
    const shifted = shiftLocalIso(rec.dueLocal, { deltaDays });
    if (shifted) {
      patch.dueLocal = shifted;
      patch.dueUtcMs = localIsoToUtcMs(shifted, startTz);
    }
  }
  if (typeof rec.endLocal === 'string' && parseLeadingYmdUtcMs(rec.endLocal) !== null) {
    const shifted = shiftLocalIso(rec.endLocal, { deltaDays });
    if (shifted) {
      patch.endLocal = shifted;
      patch.endUtcMs = localIsoToUtcMs(shifted, endTz);
    }
  }
  return patch as Partial<CanonicalRecord>;
}

function collectDescendantRecords(
  records: readonly CanonicalRecord[],
  rootId: UUIDv7
): CanonicalRecord[] {
  const childrenByParent = new Map<string, CanonicalRecord[]>();
  for (const rec of records) {
    if (!rec.parentId) continue;
    const list = childrenByParent.get(rec.parentId);
    if (list) list.push(rec);
    else childrenByParent.set(rec.parentId, [rec]);
  }
  const result: CanonicalRecord[] = [];
  const visited = new Set<string>([rootId]);
  const queue: string[] = [rootId];
  let steps = 0;
  while (queue.length > 0 && steps < MAX_TREE_STEPS) {
    const cur = queue.shift()!;
    steps += 1;
    const kids = childrenByParent.get(cur) ?? [];
    for (const child of kids) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      result.push(child);
      queue.push(child.id);
    }
  }
  return result;
}

/**
 * Calcule en une passe l'ensemble des patches `CanonicalRecord` pour un déplacement WBS atomique.
 */
export function buildHierarchyMoveRecordPatches(
  params: BuildHierarchyMovePatchesParams
): BuildHierarchyMovePatchesResult {
  const { records, move, nowMs, actorUserId, carnetPrimaryDateField } = params;
  if (move.blockedReason) {
    return { patches: [], blockedReason: move.blockedReason };
  }

  const byId = new Map<string, CanonicalRecord>();
  for (const rec of records) byId.set(rec.id, rec);

  const moved = byId.get(move.movedRecordId);
  if (!moved) {
    return { patches: [], blockedReason: 'forbidden' };
  }

  const patchMap = new Map<UUIDv7, Record<string, unknown>>();
  const mergePatch = (id: UUIDv7, next: Partial<CanonicalRecord>): void => {
    const entries = Object.entries(next);
    if (entries.length === 0) return;
    const cur = patchMap.get(id) ?? {};
    for (const [k, v] of entries) cur[k] = v;
    patchMap.set(id, cur);
  };

  // 1. Parent cible sur l'élément déplacé
  if ((moved.parentId ?? null) !== (move.nextParentId ?? null)) {
    mergePatch(moved.id, { parentId: move.nextParentId });
  }

  // 2. Nouvelles clés d'ordre `rankKey` de la fratrie
  for (const upd of move.rankUpdates) {
    const rec = byId.get(upd.id);
    if (!rec) continue;
    if (rec.rankKey !== upd.rankKey) {
      mergePatch(upd.id, { rankKey: upd.rankKey });
    }
  }

  // 3. Adoption de la date cible (préservation de l'heure murale et de l'écart `end_local`)
  if (move.adoptedPrimaryDate !== null && parseLeadingYmdUtcMs(move.adoptedPrimaryDate) !== null) {
    const targetYmd = move.adoptedPrimaryDate.trim().slice(0, 10);
    const primarySource =
      parseLeadingYmdUtcMs(moved.startLocal) !== null
        ? moved.startLocal
        : parseLeadingYmdUtcMs(moved.dueLocal) !== null
          ? moved.dueLocal
          : parseLeadingYmdUtcMs(moved.endLocal) !== null
            ? moved.endLocal
            : null;
    if (primarySource !== null) {
      const deltaDays = diffYmd(primarySource, targetYmd);
      if (deltaDays !== 0) {
        mergePatch(moved.id, shiftDateFieldsByDays(moved, deltaDays));
      }
    } else if (carnetPrimaryDateField === 'due') {
      mergePatch(moved.id, {
        dueLocal: targetYmd,
        dueUtcMs: localIsoToUtcMs(targetYmd, moved.startTz ?? null),
      });
    } else {
      mergePatch(moved.id, {
        startLocal: targetYmd,
        startUtcMs: localIsoToUtcMs(targetYmd, moved.startTz ?? null),
      });
    }
  }

  // 4. Décalage des descendants datés
  if (move.descendantDateShiftDays !== 0) {
    const descendants = collectDescendantRecords(records, moved.id);
    for (const desc of descendants) {
      const shifted = shiftDateFieldsByDays(desc, move.descendantDateShiftDays);
      mergePatch(desc.id, shifted);
    }
  }

  // 5. Réouverture des ancêtres cibles marqués `termine` si l'élément déplacé est actif
  if (moved.statusCode !== 'termine' && move.nextParentId !== null) {
    const visited = new Set<string>();
    let cursor: string | null = move.nextParentId;
    let steps = 0;
    while (cursor !== null && steps < MAX_TREE_STEPS) {
      if (visited.has(cursor)) break;
      visited.add(cursor);
      steps += 1;
      const ancestor = byId.get(cursor);
      if (!ancestor) break;
      if (ancestor.statusCode === 'termine') {
        mergePatch(ancestor.id, { statusCode: 'active' });
      }
      cursor = ancestor.parentId ?? null;
    }
  }

  const patches: RecordPatchEntry[] = [];
  for (const [recordId, raw] of patchMap.entries()) {
    const patch: Partial<CanonicalRecord> = {
      ...(raw as Partial<CanonicalRecord>),
      updatedAtMs: nowMs,
      ...(actorUserId ? { updatedBy: actorUserId } : {}),
    };
    patches.push({ recordId, patch });
  }

  return { patches };
}
