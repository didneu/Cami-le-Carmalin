/**
 * @file src/__tests__/listViewDndPlan.test.ts
 * @description Tests unitaires purs de planification Drag & Drop hiérarchique WBS v1
 *   (`src/views/list/listViewDndPlan.ts`) : zones de survol, rééquilibrage automatique
 *   sur clés `'n'` identiques, imbrication racine/sous-élément, sortie racine, garde anti-cycle,
 *   verrou `dndNestingEnabled`, adoption/désactivation de date cible (`adoptTargetDateOnDrop`),
 *   arithmétique `YYYY-MM-DD` UTC pure et garde sélection texte souris.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import {
  MOUSE_DRAG_VERTICAL_ESCAPE_PX,
  canAssignParentRecord,
  computeHierarchyHoverZone,
  computeHierarchyMovePlan,
  diffYmdDays,
  extractPrimaryDateYmd,
  shiftYmdByDays,
  shouldSuppressElementDragForTextSelection,
} from '../views/list/listViewDndPlan.ts';

function makeRecord(overrides: Partial<CanonicalRecord> & { id: string }): CanonicalRecord {
  const { id: rawId, ...rest } = overrides;
  const id = rawId as UUIDv7;
  return {
    id,
    ownerCarnetId: '01950000-0000-7000-8000-000000000001' as UUIDv7,
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    title: `Élément ${id}`,
    timeMode: 'floating',
    startLocal: null,
    endLocal: null,
    startTz: null,
    endTz: null,
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'active',
    priorityCode: null,
    facets: {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_765_000_000_000,
    updatedAtMs: 1_765_000_000_000,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...rest,
  };
}

function applyRankUpdates(
  records: readonly CanonicalRecord[],
  updates: ReadonlyArray<{ readonly id: UUIDv7; readonly rankKey: string }>
): Map<string, string> {
  const map = new Map<string, string>();
  for (const rec of records) {
    map.set(rec.id, rec.rankKey);
  }
  for (const u of updates) {
    map.set(u.id, u.rankKey);
  }
  return map;
}

const ID_A = '01950000-0000-7000-8000-0000000000a1' as UUIDv7;
const ID_B = '01950000-0000-7000-8000-0000000000b2' as UUIDv7;
const ID_C = '01950000-0000-7000-8000-0000000000c3' as UUIDv7;
const ID_D = '01950000-0000-7000-8000-0000000000d4' as UUIDv7;
const ID_E = '01950000-0000-7000-8000-0000000000e5' as UUIDv7;

test('computeHierarchyHoverZone — zones fidèles v1 (28 % / 72 % si imbrication active, 50 % sinon)', () => {
  const rect = { top: 100, height: 100 };

  assert.equal(computeHierarchyHoverZone(100, rect, true), 'before');
  assert.equal(computeHierarchyHoverZone(128, rect, true), 'before');
  assert.equal(computeHierarchyHoverZone(129, rect, true), 'inside');
  assert.equal(computeHierarchyHoverZone(150, rect, true), 'inside');
  assert.equal(computeHierarchyHoverZone(171, rect, true), 'inside');
  assert.equal(computeHierarchyHoverZone(172, rect, true), 'after');
  assert.equal(computeHierarchyHoverZone(200, rect, true), 'after');

  assert.equal(computeHierarchyHoverZone(149, rect, false), 'before');
  assert.equal(computeHierarchyHoverZone(150, rect, false), 'after');
  assert.equal(computeHierarchyHoverZone(160, rect, false), 'after');
});

test('Helpers dates calendaires UTC pures — extractPrimaryDateYmd, shiftYmdByDays & diffYmdDays', () => {
  assert.equal(
    extractPrimaryDateYmd({ startLocal: '2026-03-29T01:30:00', dueLocal: '2026-04-01', endLocal: '2026-04-05' }),
    '2026-03-29'
  );
  assert.equal(
    extractPrimaryDateYmd({ startLocal: null, dueLocal: '2026-04-02T09:00:00', endLocal: '2026-04-05' }),
    '2026-04-02'
  );
  assert.equal(
    extractPrimaryDateYmd({ startLocal: null, dueLocal: null, endLocal: '2026-04-05' }),
    '2026-04-05'
  );
  assert.equal(extractPrimaryDateYmd({ startLocal: null, dueLocal: null, endLocal: null }), null);

  // Traversée DST printemps/automne sans dérive fuseau horaire
  assert.equal(shiftYmdByDays('2026-03-28', 2), '2026-03-30');
  assert.equal(shiftYmdByDays('2026-10-24', 2), '2026-10-26');
  assert.equal(diffYmdDays('2026-03-28', '2026-03-30'), 2);
  assert.equal(diffYmdDays('2026-10-26', '2026-10-24'), -2);
  assert.equal(diffYmdDays('2026-02-31', '2026-03-01'), 0);
});

test('computeHierarchyMovePlan — réordonnancement entre deux éléments ayant rankKey === "n" rééquilibre proprement', () => {
  const a = makeRecord({ id: ID_A, rankKey: 'n', startLocal: '2026-05-10' });
  const b = makeRecord({ id: ID_B, rankKey: 'n', startLocal: '2026-05-10' });
  const c = makeRecord({ id: ID_C, rankKey: 'n', startLocal: '2026-05-10' });

  // Déplacer B avant A (cas 2 éléments identiques 'n')
  const plan2 = computeHierarchyMovePlan({
    records: [a, b],
    movedRecordId: ID_B,
    targetRecordId: ID_A,
    position: 'before',
  });
  assert.equal(plan2.blockedReason, undefined);
  assert.equal(plan2.nextParentId, null);
  assert.equal(plan2.rankUpdates.length, 2);
  const rankMap2 = applyRankUpdates([a, b], plan2.rankUpdates);
  assert.equal((rankMap2.get(ID_B) ?? '') < (rankMap2.get(ID_A) ?? ''), true);

  // Déplacer C entre A et B (cas 3 éléments identiques 'n')
  const plan3 = computeHierarchyMovePlan({
    records: [a, b, c],
    movedRecordId: ID_C,
    targetRecordId: ID_A,
    position: 'after',
  });
  assert.equal(plan3.blockedReason, undefined);
  assert.equal(plan3.rankUpdates.length, 3);
  const rankMap3 = applyRankUpdates([a, b, c], plan3.rankUpdates);
  assert.equal((rankMap3.get(ID_A) ?? '') < (rankMap3.get(ID_C) ?? ''), true);
  assert.equal((rankMap3.get(ID_C) ?? '') < (rankMap3.get(ID_B) ?? ''), true);
});

test('computeHierarchyMovePlan — racine déposée inside une cible adopte parent, date cible et descendantDateShiftDays', () => {
  const moved = makeRecord({ id: ID_A, rankKey: 'a0', startLocal: '2026-05-10' });
  const target = makeRecord({ id: ID_B, rankKey: 'a1', startLocal: '2026-05-15T14:00:00' });

  const plan = computeHierarchyMovePlan({
    records: [moved, target],
    movedRecordId: ID_A,
    targetRecordId: ID_B,
    position: 'inside',
  });

  assert.equal(plan.blockedReason, undefined);
  assert.equal(plan.nextParentId, ID_B);
  assert.equal(plan.adoptedPrimaryDate, '2026-05-15');
  assert.equal(plan.descendantDateShiftDays, 5);
  assert.equal(plan.rankUpdates.length >= 1, true);

  // Si l'élément déplacé n'avait pas de date, descendantDateShiftDays vaut 0
  const undatedMoved = makeRecord({ id: ID_C, rankKey: 'a2', startLocal: null, dueLocal: null, endLocal: null });
  const planUndated = computeHierarchyMovePlan({
    records: [undatedMoved, target],
    movedRecordId: ID_C,
    targetRecordId: ID_B,
    position: 'inside',
  });
  assert.equal(planUndated.adoptedPrimaryDate, '2026-05-15');
  assert.equal(planUndated.descendantDateShiftDays, 0);
});

test('computeHierarchyMovePlan — before/after sur un sous-élément adopte son parentId et la date cible', () => {
  const parent = makeRecord({ id: ID_A, rankKey: 'a0', startLocal: '2026-05-01' });
  const child = makeRecord({ id: ID_B, parentId: ID_A, rankKey: 'a1', dueLocal: '2026-05-08' });
  const rootMoved = makeRecord({ id: ID_C, rankKey: 'a2', startLocal: '2026-05-12' });

  const planBefore = computeHierarchyMovePlan({
    records: [parent, child, rootMoved],
    movedRecordId: ID_C,
    targetRecordId: ID_B,
    position: 'before',
  });
  assert.equal(planBefore.blockedReason, undefined);
  assert.equal(planBefore.nextParentId, ID_A);
  assert.equal(planBefore.adoptedPrimaryDate, '2026-05-08');
  assert.equal(planBefore.descendantDateShiftDays, -4);
  const rankBefore = applyRankUpdates([parent, child, rootMoved], planBefore.rankUpdates);
  assert.equal((rankBefore.get(ID_C) ?? '') < (rankBefore.get(ID_B) ?? ''), true);

  const planAfter = computeHierarchyMovePlan({
    records: [parent, child, rootMoved],
    movedRecordId: ID_C,
    targetRecordId: ID_B,
    position: 'after',
  });
  assert.equal(planAfter.blockedReason, undefined);
  assert.equal(planAfter.nextParentId, ID_A);
  const rankAfter = applyRankUpdates([parent, child, rootMoved], planAfter.rankUpdates);
  assert.equal((rankAfter.get(ID_B) ?? '') < (rankAfter.get(ID_C) ?? ''), true);
});

test('computeHierarchyMovePlan — transfert entre parents et sortie racine (root conserve la date, before racine adopte)', () => {
  const p1 = makeRecord({ id: ID_A, rankKey: 'a0', startLocal: '2026-06-01' });
  const p2 = makeRecord({ id: ID_B, rankKey: 'a1', startLocal: '2026-06-10' });
  const child1 = makeRecord({ id: ID_C, parentId: ID_A, rankKey: 'a0', startLocal: '2026-06-02' });
  const child2 = makeRecord({ id: ID_D, parentId: ID_B, rankKey: 'a0', startLocal: '2026-06-11' });

  // Sous-élément transféré inside un autre parent
  const toP2 = computeHierarchyMovePlan({
    records: [p1, p2, child1, child2],
    movedRecordId: ID_C,
    targetRecordId: ID_B,
    position: 'inside',
  });
  assert.equal(toP2.nextParentId, ID_B);
  assert.equal(toP2.adoptedPrimaryDate, '2026-06-10');
  assert.equal(toP2.descendantDateShiftDays, 8);

  // Sous-élément déposé after un enfant d'un autre parent
  const afterChild2 = computeHierarchyMovePlan({
    records: [p1, p2, child1, child2],
    movedRecordId: ID_C,
    targetRecordId: ID_D,
    position: 'after',
  });
  assert.equal(afterChild2.nextParentId, ID_B);
  assert.equal(afterChild2.adoptedPrimaryDate, '2026-06-11');
  assert.equal(afterChild2.descendantDateShiftDays, 9);

  // Sortie explicite 'root' -> nextParentId = null, date conservée
  const toRoot = computeHierarchyMovePlan({
    records: [p1, p2, child1, child2],
    movedRecordId: ID_C,
    targetRecordId: null,
    position: 'root',
  });
  assert.equal(toRoot.blockedReason, undefined);
  assert.equal(toRoot.nextParentId, null);
  assert.equal(toRoot.adoptedPrimaryDate, null);
  assert.equal(toRoot.descendantDateShiftDays, 0);

  // Sortie via 'before' sur un élément racine -> nextParentId = null + date cible
  const beforeRoot = computeHierarchyMovePlan({
    records: [p1, p2, child1, child2],
    movedRecordId: ID_C,
    targetRecordId: ID_B,
    position: 'before',
  });
  assert.equal(beforeRoot.nextParentId, null);
  assert.equal(beforeRoot.adoptedPrimaryDate, '2026-06-10');
  assert.equal(beforeRoot.descendantDateShiftDays, 8);
});

test('computeHierarchyMovePlan & canAssignParentRecord — anti-cycle forbidden et verrou dndNestingEnabled locked_noop', () => {
  const root = makeRecord({ id: ID_A, rankKey: 'a0' });
  const child = makeRecord({ id: ID_B, parentId: ID_A, rankKey: 'a0' });
  const grandChild = makeRecord({ id: ID_C, parentId: ID_B, rankKey: 'a0' });
  const otherRoot = makeRecord({ id: ID_D, rankKey: 'a1' });
  const otherChild = makeRecord({ id: ID_E, parentId: ID_D, rankKey: 'a0' });
  const records = [root, child, grandChild, otherRoot, otherChild];

  assert.equal(canAssignParentRecord(records, ID_A, ID_A), false);
  assert.equal(canAssignParentRecord(records, ID_A, ID_C), false);
  assert.equal(canAssignParentRecord(records, ID_A, ID_D), true);
  assert.equal(canAssignParentRecord(records, ID_C, null), true);

  // Parent déposé dans son propre petit-enfant -> forbidden
  const cycleMove = computeHierarchyMovePlan({
    records,
    movedRecordId: ID_A,
    targetRecordId: ID_C,
    position: 'inside',
  });
  assert.equal(cycleMove.blockedReason, 'forbidden');
  assert.deepEqual(cycleMove.rankUpdates, []);

  // Verrou dndNestingEnabled === false : 'inside' bloqué
  const lockedInside = computeHierarchyMovePlan({
    records,
    movedRecordId: ID_D,
    targetRecordId: ID_A,
    position: 'inside',
    dndNestingEnabled: false,
  });
  assert.equal(lockedInside.blockedReason, 'locked_noop');
  assert.deepEqual(lockedInside.rankUpdates, []);

  // Verrou dndNestingEnabled === false : changement de parent via 'before' bloqué
  const lockedReparent = computeHierarchyMovePlan({
    records,
    movedRecordId: ID_E,
    targetRecordId: ID_B,
    position: 'before',
    dndNestingEnabled: false,
  });
  assert.equal(lockedReparent.blockedReason, 'locked_noop');

  // Verrou dndNestingEnabled === false : réordonnancement dans la même fratrie autorisé
  const sameSiblingAllowed = computeHierarchyMovePlan({
    records,
    movedRecordId: ID_D,
    targetRecordId: ID_A,
    position: 'before',
    dndNestingEnabled: false,
  });
  assert.equal(sameSiblingAllowed.blockedReason, undefined);
  assert.equal(sameSiblingAllowed.nextParentId, null);
  assert.equal(sameSiblingAllowed.rankUpdates.length, 1);
});

test('computeHierarchyMovePlan — adoptTargetDateOnDrop: false conserve les dates (prêt pour Vue Journée)', () => {
  const moved = makeRecord({ id: ID_A, rankKey: 'a0', startLocal: '2026-05-10' });
  const target = makeRecord({ id: ID_B, rankKey: 'a1', startLocal: '2026-05-20' });

  const plan = computeHierarchyMovePlan({
    records: [moved, target],
    movedRecordId: ID_A,
    targetRecordId: ID_B,
    position: 'inside',
    adoptTargetDateOnDrop: false,
  });

  assert.equal(plan.blockedReason, undefined);
  assert.equal(plan.nextParentId, ID_B);
  assert.equal(plan.adoptedPrimaryDate, null);
  assert.equal(plan.descendantDateShiftDays, 0);
});

test('shouldSuppressElementDragForTextSelection — sélection texte souris horizontale et bascule >= 9 px ou sortie du cadre', () => {
  const rowRect = { left: 10, right: 310, top: 100, bottom: 140 };

  assert.equal(MOUSE_DRAG_VERTICAL_ESCAPE_PX, 9);

  // Sélection horizontale dans le titre (< 9 px vertical, à l'intérieur du cadre) -> drag suspendu
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      pointerType: 'mouse',
      isInsideSelectableText: true,
      pointerDeltaY: 4,
      pointerClientX: 120,
      pointerClientY: 120,
      rowRect,
    }),
    true
  );
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      pointerType: 'mouse',
      isInsideSelectableText: true,
      pointerDeltaY: 8.9,
      leftRowBounds: false,
    }),
    true
  );

  // Sortie verticale >= 9 px -> bascule en drag autorisé
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      pointerType: 'mouse',
      isInsideSelectableText: true,
      pointerDeltaY: 9,
      pointerClientX: 120,
      pointerClientY: 120,
      rowRect,
    }),
    false
  );
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      pointerType: 'mouse',
      isInsideSelectableText: true,
      pointerDeltaY: -10,
      rowRect,
    }),
    false
  );

  // Sortie du rectangle de la ligne -> bascule en drag autorisé
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      pointerType: 'mouse',
      isInsideSelectableText: true,
      pointerDeltaY: 2,
      pointerClientX: 320,
      pointerClientY: 120,
      rowRect,
    }),
    false
  );
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      pointerType: 'mouse',
      isInsideSelectableText: true,
      leftRowBounds: true,
    }),
    false
  );

  // Fidélité v1 : poignée explicite / contrôles / tactile
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      isInsideExplicitDragHandle: true,
      isInsideSelectableText: true,
      pointerDeltaY: 0,
    }),
    false
  );
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      pointerType: 'mouse',
      targetTagName: 'BUTTON',
      pointerDeltaY: 20,
    }),
    true
  );
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      pointerType: 'touch',
      isInsideSelectableText: true,
      isTouchTextUnlocked: false,
    }),
    false
  );
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      pointerType: 'touch',
      isInsideSelectableText: true,
      isTouchTextUnlocked: true,
    }),
    true
  );
  assert.equal(
    shouldSuppressElementDragForTextSelection({
      pointerType: 'mouse',
      selectionText: 'Texte sélectionné',
      pointerDeltaY: 1,
    }),
    true
  );
});
