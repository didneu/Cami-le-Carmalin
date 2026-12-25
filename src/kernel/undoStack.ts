/**
 * @file src/kernel/undoStack.ts
 * @description Pile `Undo / Redo` en RAM scopée par Carnet du Micro-Noyau (`src/kernel/`)
 *   conforme `ARCHITECTURE_TECHNIQUE §12.8` & `REGLES_CONCEPTION_DEV.md §2` :
 *   - plafond `MAX_UNDO_PER_CARNET = 30` actions par Carnet ;
 *   - plafond global RAM `MAX_UNDO_GLOBAL_RAM = 60` (éviction des transactions les plus
 *     anciennes selon `createdAtMs` sur les Carnets les moins récents, en préservant le Carnet courant) ;
 *   - invalidation ciblée `invalidateForRemoteEntities` sur delta distant `DeltaSync` ;
 *   - purge intégrale `purgeForVaultScope` dès verrouillage d'un Carnet chiffré.
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { UndoHistorySnapshot, UndoableTransaction } from '../contracts/commands.ts';

/** Nombre maximal de transactions conservées par Carnet sur une pile. */
export const MAX_UNDO_PER_CARNET = 30;

/** Plafond global en RAM toutes piles confondues (`undo` + `redo`). */
export const MAX_UNDO_GLOBAL_RAM = 60;

function cloneTx(tx: UndoableTransaction): UndoableTransaction {
  return structuredClone(tx);
}

function removeOldestByCreatedAt(stack: UndoableTransaction[]): boolean {
  if (stack.length === 0) return false;
  let oldestIdx = 0;
  let oldestTime = stack[0].createdAtMs;
  for (let i = 1; i < stack.length; i += 1) {
    if (stack[i].createdAtMs < oldestTime) {
      oldestTime = stack[i].createdAtMs;
      oldestIdx = i;
    }
  }
  stack.splice(oldestIdx, 1);
  return true;
}

/**
 * Pile `Undo / Redo` en RAM scopée par Carnet avec plafonds `30` / `60`,
 * invalidation ciblée sur `DeltaSync` et purge immédiate sur verrouillage `vault_scope`.
 */
export class UndoStack {
  private readonly undoByCarnet = new Map<UUIDv7, UndoableTransaction[]>();
  private readonly redoByCarnet = new Map<UUIDv7, UndoableTransaction[]>();
  private readonly lastTouchByCarnet = new Map<UUIDv7, number>();
  private touchSeq = 0;

  /**
   * Empile une nouvelle transaction sur le Carnet cible, vide sa pile `redo`,
   * applique le plafond local `30` puis le plafond global RAM `60`.
   */
  push(tx: UndoableTransaction): void {
    this.pushInto(this.undoByCarnet, tx, true);
  }

  /** Dépile et retourne la transaction `Undo` au sommet du Carnet (ou `null`). */
  popUndo(carnetId: UUIDv7): UndoableTransaction | null {
    return this.popFrom(this.undoByCarnet, carnetId);
  }

  /** Empile une transaction annulée sur la pile `Redo` du Carnet. */
  pushRedo(tx: UndoableTransaction): void {
    this.pushInto(this.redoByCarnet, tx, false);
  }

  /** Dépile et retourne la transaction `Redo` au sommet du Carnet (ou `null`). */
  popRedo(carnetId: UUIDv7): UndoableTransaction | null {
    return this.popFrom(this.redoByCarnet, carnetId);
  }

  /** Ré-empile une transaction rétablie sur `Undo` sans vider la pile `Redo` restante. */
  pushUndoAfterRedo(tx: UndoableTransaction): void {
    this.pushInto(this.undoByCarnet, tx, false);
  }

  /** Consulte sans dépiler la transaction `Undo` au sommet du Carnet. */
  peekUndo(carnetId: UUIDv7): UndoableTransaction | null {
    return this.peekFrom(this.undoByCarnet, carnetId);
  }

  /** Consulte sans dépiler la transaction `Redo` au sommet du Carnet. */
  peekRedo(carnetId: UUIDv7): UndoableTransaction | null {
    return this.peekFrom(this.redoByCarnet, carnetId);
  }

  /** Retourne l'instantané UI courant de l'historique `Undo / Redo` pour un Carnet. */
  getSnapshot(carnetId: UUIDv7): UndoHistorySnapshot {
    const undoStack = this.undoByCarnet.get(carnetId);
    const redoStack = this.redoByCarnet.get(carnetId);
    const undoCount = undoStack?.length ?? 0;
    const redoCount = redoStack?.length ?? 0;
    return {
      carnetId,
      canUndo: undoCount > 0,
      canRedo: redoCount > 0,
      undoCount,
      redoCount,
      lastLabelKey: undoCount > 0 && undoStack ? undoStack[undoCount - 1].labelKey : null,
    };
  }

  /**
   * Supprime de toutes les piles `undo` et `redo` les transactions touchant au moins
   * un identifiant de `entityIds` (delta distant `DeltaSync`) et retourne le total invalidé.
   */
  invalidateForRemoteEntities(entityIds: readonly UUIDv7[]): number {
    if (!entityIds || entityIds.length === 0) return 0;
    const targetIds = new Set<UUIDv7>(entityIds);
    let invalidated = 0;

    for (const map of [this.undoByCarnet, this.redoByCarnet]) {
      for (const [carnetId, stack] of Array.from(map.entries())) {
        const kept = stack.filter(
          (tx) => !tx.expectedEntityHlcs.some((entry) => targetIds.has(entry.entityId))
        );
        const removed = stack.length - kept.length;
        if (removed > 0) {
          invalidated += removed;
          if (kept.length === 0) map.delete(carnetId);
          else map.set(carnetId, kept);
          this.cleanupTouchIfEmpty(carnetId);
        }
      }
    }
    return invalidated;
  }

  /** Vide intégralement les piles `undo` et `redo` d'un Carnet chiffré dès verrouillage. */
  purgeForVaultScope(carnetId: UUIDv7): void {
    this.undoByCarnet.delete(carnetId);
    this.redoByCarnet.delete(carnetId);
    this.lastTouchByCarnet.delete(carnetId);
  }

  /** Retourne le nombre total de transactions stockées en RAM (toutes piles `undo` + `redo`). */
  getTotalStoredCount(): number {
    let total = 0;
    for (const stack of this.undoByCarnet.values()) total += stack.length;
    for (const stack of this.redoByCarnet.values()) total += stack.length;
    return total;
  }

  /** Met à jour les HLC attendus des transactions restantes d'une pile après un Undo/Redo local réussi. */
  syncExpectedHlcs(
    carnetId: UUIDv7,
    target: 'undo' | 'redo',
    updates: readonly { readonly entityId: UUIDv7; readonly expectedHlc: string }[]
  ): void {
    if (updates.length === 0) return;
    const stack = (target === 'undo' ? this.undoByCarnet : this.redoByCarnet).get(carnetId);
    if (!stack || stack.length === 0) return;
    const byId = new Map(updates.map((u) => [u.entityId, u.expectedHlc]));
    for (const tx of stack) {
      for (const entry of tx.expectedEntityHlcs) {
        const nextHlc = byId.get(entry.entityId);
        if (nextHlc !== undefined) (entry as { expectedHlc: string }).expectedHlc = nextHlc;
      }
    }
  }

  /** Vide intégralement toutes les piles en RAM. */
  clear(): void {
    this.undoByCarnet.clear();
    this.redoByCarnet.clear();
    this.lastTouchByCarnet.clear();
    this.touchSeq = 0;
  }

  private pushInto(
    map: Map<UUIDv7, UndoableTransaction[]>,
    tx: UndoableTransaction,
    clearRedo: boolean
  ): void {
    const carnetId = tx.carnetId;
    if (!carnetId) return;
    let stack = map.get(carnetId);
    if (!stack) {
      stack = [];
      map.set(carnetId, stack);
    }
    stack.push(cloneTx(tx));
    if (clearRedo) this.redoByCarnet.delete(carnetId);
    while (stack.length > MAX_UNDO_PER_CARNET) stack.shift();
    this.touchSeq += 1;
    this.lastTouchByCarnet.set(carnetId, this.touchSeq);
    this.enforceGlobalRamCap(carnetId);
  }

  private popFrom(map: Map<UUIDv7, UndoableTransaction[]>, carnetId: UUIDv7): UndoableTransaction | null {
    const stack = map.get(carnetId);
    if (!stack || stack.length === 0) return null;
    const tx = stack.pop() ?? null;
    if (stack.length === 0) map.delete(carnetId);
    this.cleanupTouchIfEmpty(carnetId);
    return tx ? cloneTx(tx) : null;
  }

  private peekFrom(map: Map<UUIDv7, UndoableTransaction[]>, carnetId: UUIDv7): UndoableTransaction | null {
    const stack = map.get(carnetId);
    if (!stack || stack.length === 0) return null;
    return cloneTx(stack[stack.length - 1]);
  }

  private cleanupTouchIfEmpty(carnetId: UUIDv7): void {
    const hasUndo = (this.undoByCarnet.get(carnetId)?.length ?? 0) > 0;
    const hasRedo = (this.redoByCarnet.get(carnetId)?.length ?? 0) > 0;
    if (!hasUndo && !hasRedo) this.lastTouchByCarnet.delete(carnetId);
  }

  private enforceGlobalRamCap(protectedCarnetId: UUIDv7): void {
    let total = this.getTotalStoredCount();
    if (total <= MAX_UNDO_GLOBAL_RAM) return;

    const others = new Set<UUIDv7>();
    for (const id of this.undoByCarnet.keys()) if (id !== protectedCarnetId) others.add(id);
    for (const id of this.redoByCarnet.keys()) if (id !== protectedCarnetId) others.add(id);
    const ordered = Array.from(others).sort(
      (a, b) => (this.lastTouchByCarnet.get(a) ?? 0) - (this.lastTouchByCarnet.get(b) ?? 0)
    );

    for (const cid of ordered) {
      while (total > MAX_UNDO_GLOBAL_RAM && this.evictOneFromCarnet(cid)) total -= 1;
      if (total <= MAX_UNDO_GLOBAL_RAM) return;
    }
    while (total > MAX_UNDO_GLOBAL_RAM && this.evictOneFromCarnet(protectedCarnetId)) total -= 1;
  }

  private evictOneFromCarnet(carnetId: UUIDv7): boolean {
    const undoStack = this.undoByCarnet.get(carnetId);
    const redoStack = this.redoByCarnet.get(carnetId);
    const hasUndo = Boolean(undoStack && undoStack.length > 0);
    const hasRedo = Boolean(redoStack && redoStack.length > 0);
    if (!hasUndo && !hasRedo) return false;

    if (hasUndo && hasRedo && undoStack && redoStack) {
      const oldestUndo = Math.min(...undoStack.map((t) => t.createdAtMs));
      const oldestRedo = Math.min(...redoStack.map((t) => t.createdAtMs));
      removeOldestByCreatedAt(oldestRedo < oldestUndo ? redoStack : undoStack);
    } else if (hasUndo && undoStack) {
      removeOldestByCreatedAt(undoStack);
    } else if (hasRedo && redoStack) {
      removeOldestByCreatedAt(redoStack);
    }

    if (undoStack && undoStack.length === 0) this.undoByCarnet.delete(carnetId);
    if (redoStack && redoStack.length === 0) this.redoByCarnet.delete(carnetId);
    this.cleanupTouchIfEmpty(carnetId);
    return true;
  }
}

export function createUndoStack(): UndoStack {
  return new UndoStack();
}
