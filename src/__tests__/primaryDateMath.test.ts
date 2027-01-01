/**
 * @file src/__tests__/primaryDateMath.test.ts
 * @description Tests unitaires purs de `src/compute/primaryDateMath.ts`
 *   (défaut `'start'`, lecture multi-ancres, retard `3.C1`, priorité effective,
 *   formatage FR et précédence sémantique `1.A`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { CanonicalRecord } from '../contracts/store.ts';
import {
  DEFAULT_PRIMARY_DATE_FIELD,
  formatPrimaryDateDisplay,
  isRecordDynamicCritique,
  isRecordOverdue,
  isRecordPrimaryDateOverdue,
  normalizePrimaryDateField,
  readRecordPrimaryDateIso,
  readRecordPrimaryDateUtcMs,
  resolveEffectivePriorityForCarnet,
  resolveLocalTodayIso,
  resolvePrimaryDateTone,
} from '../compute/primaryDateMath.ts';
import {
  compareRecordsByFacet,
  readRecordFacetSortValue,
} from '../data-engine/recordsQueryRamHelpers.ts';

function makeRecord(overrides: Partial<CanonicalRecord> = {}): CanonicalRecord {
  return {
    id: '01950000-0000-7000-8000-000000000010',
    ownerCarnetId: '01950000-0000-7000-8000-0000000000aa',
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    title: 'Fiche test',
    timeMode: 'floating',
    startLocal: '2026-05-10',
    endLocal: '2026-05-20',
    startTz: 'Europe/Paris',
    endTz: 'Europe/Paris',
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: '2026-05-15',
    dueUtcMs: null,
    reminders: [],
    statusCode: 'active',
    priorityCode: 'normale',
    facets: {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_778_800_000_000,
    updatedAtMs: 1_778_800_000_000,
    hlcUpdated: '1778800000000-0000-dev1',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...overrides,
  };
}

test('DEFAULT_PRIMARY_DATE_FIELD et normalizePrimaryDateField (valides + invalides -> start)', () => {
  assert.equal(DEFAULT_PRIMARY_DATE_FIELD, 'start');
  assert.equal(normalizePrimaryDateField('start'), 'start');
  assert.equal(normalizePrimaryDateField('due'), 'due');
  assert.equal(normalizePrimaryDateField(' end '), 'end');
  assert.equal(normalizePrimaryDateField('custom:date_visite'), 'custom:date_visite');
  assert.equal(normalizePrimaryDateField(' custom: date_bilan '), 'custom:date_bilan');

  // Entrées invalides -> fallback strict 'start'
  for (const invalid of [null, undefined, '', '   ', 42, {}, 'invalid', 'custom:', 'custom:   ']) {
    assert.equal(normalizePrimaryDateField(invalid), 'start');
  }
});

test('readRecordPrimaryDateIso et readRecordPrimaryDateUtcMs (start, due, end, custom:*)', () => {
  const rec = makeRecord({
    startLocal: '2026-05-10T09:00',
    dueLocal: '2026-05-15',
    endLocal: '2026-05-20T18:30',
    facets: {
      custom: {
        date_visite: '2026-05-12T14:15',
        date_obj: { value: '2026-05-25' },
      },
    },
  });

  assert.equal(readRecordPrimaryDateIso(rec, 'start'), '2026-05-10T09:00');
  assert.equal(readRecordPrimaryDateIso(rec, 'due'), '2026-05-15');
  assert.equal(readRecordPrimaryDateIso(rec, 'end'), '2026-05-20T18:30');
  assert.equal(readRecordPrimaryDateIso(rec, 'custom:date_visite'), '2026-05-12T14:15');
  assert.equal(readRecordPrimaryDateIso(rec, 'custom:date_obj'), '2026-05-25');
  assert.equal(readRecordPrimaryDateIso(rec, 'custom:absente'), null);
  assert.equal(readRecordPrimaryDateIso(rec, undefined), '2026-05-10T09:00');

  // Pas de repli silencieux vers un autre champ si la Date principale choisie est vide
  const noStart = makeRecord({ startLocal: null, dueLocal: '2026-05-01' });
  assert.equal(readRecordPrimaryDateIso(noStart, 'start'), null);
  assert.equal(readRecordPrimaryDateUtcMs(noStart, 'start'), null);

  // Horodatage UTC persisté prioritaire
  const zoned = makeRecord({
    timeMode: 'zoned',
    startLocal: '2026-05-10T09:00',
    startUtcMs: 1_778_396_400_000,
    dueUtcMs: 1_778_803_200_000,
    endUtcMs: 1_779_294_600_000,
  });
  assert.equal(readRecordPrimaryDateUtcMs(zoned, 'start'), 1_778_396_400_000);
  assert.equal(readRecordPrimaryDateUtcMs(zoned, 'due'), 1_778_803_200_000);
  assert.equal(readRecordPrimaryDateUtcMs(zoned, 'end'), 1_779_294_600_000);

  // Fallback local wall time pour floating et custom:*
  const expectedVisitMs = new Date(2026, 4, 12, 14, 15, 0).getTime();
  assert.equal(readRecordPrimaryDateUtcMs(rec, 'custom:date_visite'), expectedVisitMs);

  // Dates invalides -> null
  const invalidRec = makeRecord({ startLocal: '2026-02-30' });
  assert.equal(readRecordPrimaryDateUtcMs(invalidRec, 'start'), null);
});

test('isRecordOverdue, isRecordDynamicCritique et resolveEffectivePriorityForCarnet (Q14 / C3-9 / C3-15)', () => {
  const todayIso = '2026-05-15';
  const nowMs = new Date(2026, 4, 15, 10, 0, 0).getTime();
  assert.equal(resolveLocalTodayIso(nowMs), todayIso);

  const rec = makeRecord({
    startLocal: '2026-05-14',
    dueLocal: '2026-05-15',
    endLocal: '2026-05-15T09:59',
    priorityCode: 'normale',
    facets: {
      custom: {
        date_visite: '2026-05-13',
        date_future: '2026-05-16',
      },
    },
  });

  // Retard Socle pur sur start, end, custom:* (avec ou sans todayIso explicite)
  assert.equal(isRecordOverdue(rec, 'start', nowMs), true);
  assert.equal(isRecordPrimaryDateOverdue(rec, 'start', nowMs, todayIso), true);
  assert.equal(isRecordPrimaryDateOverdue(rec, 'due', nowMs, todayIso), false);
  assert.equal(isRecordPrimaryDateOverdue(rec, 'end', nowMs, todayIso), true);
  assert.equal(isRecordPrimaryDateOverdue(rec, 'custom:date_visite', nowMs, todayIso), true);
  assert.equal(isRecordPrimaryDateOverdue(rec, 'custom:date_future', nowMs, todayIso), false);

  // Borne exacte horodatée
  const exactNow = makeRecord({ endLocal: '2026-05-15T10:00' });
  assert.equal(isRecordPrimaryDateOverdue(exactNow, 'end', nowMs, todayIso), false);

  // Q14 : 'normale' en retard -> isRecordOverdue = true, MAIS Critique = false & priorité reste 'normale'
  assert.equal(isRecordOverdue(rec, 'start', nowMs, todayIso), true);
  assert.equal(isRecordDynamicCritique(rec, 'start', nowMs, todayIso), false);
  assert.equal(resolveEffectivePriorityForCarnet(rec, 'start', nowMs, todayIso), 'normale');
  assert.equal(resolvePrimaryDateTone(rec, 'start', { nowMs, todayIso }), 'overdue');
  assert.equal(resolveEffectivePriorityForCarnet(rec, 'due', nowMs, todayIso), 'normale');

  // Q14 : 'urgent' en retard -> Critique = true & priorité promue en 'critique'
  const urgentOverdue = makeRecord({ startLocal: '2026-05-10', priorityCode: 'urgent' });
  assert.equal(isRecordOverdue(urgentOverdue, 'start', nowMs, todayIso), true);
  assert.equal(isRecordDynamicCritique(urgentOverdue, 'start', nowMs, todayIso), true);
  assert.equal(resolveEffectivePriorityForCarnet(urgentOverdue, 'start', nowMs, todayIso), 'critique');
  assert.equal(resolvePrimaryDateTone(urgentOverdue, 'start', { nowMs, todayIso }), 'overdue');

  // C3-15 : si brique priorites désactivée, isRecordOverdue reste true mais Critique est inopérant
  assert.equal(
    isRecordDynamicCritique(urgentOverdue, 'start', nowMs, todayIso, { prioritiesEnabled: false }),
    false
  );
  assert.equal(
    resolveEffectivePriorityForCarnet(urgentOverdue, 'start', nowMs, todayIso, { prioritiesEnabled: false }),
    'urgent'
  );
  assert.equal(
    resolvePrimaryDateTone(urgentOverdue, 'start', { nowMs, todayIso, prioritiesEnabled: false }),
    'overdue'
  );

  // 'urgent' non en retard -> pas Critique
  const urgentFuture = makeRecord({ startLocal: '2026-05-20', priorityCode: 'urgent' });
  assert.equal(isRecordDynamicCritique(urgentFuture, 'start', nowMs, todayIso), false);
  assert.equal(resolveEffectivePriorityForCarnet(urgentFuture, 'start', nowMs, todayIso), 'urgent');

  // 'super' en retard : reste 'super', Date principale en ton 'overdue'
  const superRec = makeRecord({ startLocal: '2026-05-01', priorityCode: 'super' });
  assert.equal(isRecordOverdue(superRec, 'start', nowMs, todayIso), true);
  assert.equal(isRecordDynamicCritique(superRec, 'start', nowMs, todayIso), false);
  assert.equal(resolveEffectivePriorityForCarnet(superRec, 'start', nowMs, todayIso), 'super');

  // Non-retard si termine, archivable, supprime, archivé, corbeille ou supprimé CRDT
  const nonActiveVariants: Partial<CanonicalRecord>[] = [
    { statusCode: 'termine' },
    { statusCode: 'archivable' },
    { statusCode: 'supprime' },
    { archivedAtMs: nowMs - 1_000 },
    { trashedAtMs: nowMs - 1_000 },
    { deletedAt: '1778800000000-0001-dev1' },
  ];
  for (const patch of nonActiveVariants) {
    const r = makeRecord({ startLocal: '2026-05-01', priorityCode: 'urgent', ...patch });
    assert.equal(isRecordOverdue(r, 'start', nowMs, todayIso), false);
    assert.equal(isRecordDynamicCritique(r, 'start', nowMs, todayIso), false);
    assert.equal(resolveEffectivePriorityForCarnet(r, 'start', nowMs, todayIso), 'urgent');
  }
});

test('formatPrimaryDateDisplay (JJ/MM/AAAA et JJ/MM/AAAA HH:mm)', () => {
  assert.equal(formatPrimaryDateDisplay('2026-05-14'), '14/05/2026');
  assert.equal(formatPrimaryDateDisplay('2026-05-14T09:05'), '14/05/2026 09:05');
  assert.equal(formatPrimaryDateDisplay('2026-05-14T09:05:42'), '14/05/2026 09:05');
  assert.equal(formatPrimaryDateDisplay('  2026-12-01  '), '01/12/2026');
  assert.equal(formatPrimaryDateDisplay(null), '');
  assert.equal(formatPrimaryDateDisplay(''), '');
  assert.equal(formatPrimaryDateDisplay('2026-02-30'), '');
  assert.equal(formatPrimaryDateDisplay('invalide'), '');
});

test('resolvePrimaryDateTone : précédence stricte 1.A et super en retard', () => {
  const todayIso = '2026-05-15';
  const nowMs = new Date(2026, 4, 15, 10, 0, 0).getTime();
  const baseOpts = { nowMs, todayIso };

  // supprime > tout
  assert.equal(
    resolvePrimaryDateTone(
      makeRecord({ statusCode: 'supprime', startLocal: '2026-05-01', priorityCode: 'super' }),
      'start',
      { ...baseOpts, isVirtual: true }
    ),
    'supprime'
  );
  assert.equal(
    resolvePrimaryDateTone(
      makeRecord({ statusCode: 'termine', deletedAt: '1778800000000-0001-dev1' }),
      'start',
      baseOpts
    ),
    'supprime'
  );
  assert.equal(
    resolvePrimaryDateTone(
      makeRecord({ statusCode: 'termine', trashedAtMs: nowMs }),
      'start',
      baseOpts
    ),
    'supprime'
  );

  // termine > archivable > virtual > overdue
  assert.equal(
    resolvePrimaryDateTone(
      makeRecord({ statusCode: 'termine', archivedAtMs: nowMs, startLocal: '2026-05-01' }),
      'start',
      { ...baseOpts, isVirtual: true }
    ),
    'termine'
  );
  assert.equal(
    resolvePrimaryDateTone(
      makeRecord({ statusCode: 'archivable', startLocal: '2026-05-01' }),
      'start',
      { ...baseOpts, isVirtual: true }
    ),
    'archivable'
  );
  assert.equal(
    resolvePrimaryDateTone(
      makeRecord({ archivedAtMs: nowMs, startLocal: '2026-05-01' }),
      'start',
      { ...baseOpts, isVirtual: true }
    ),
    'archivable'
  );

  // virtual > overdue
  assert.equal(
    resolvePrimaryDateTone(
      makeRecord({ startLocal: '2026-05-01', priorityCode: 'super' }),
      'start',
      { ...baseOpts, isVirtual: true }
    ),
    'virtual'
  );

  // overdue > priorité (y compris super : badge 'super', couleur 'overdue')
  const superOverdue = makeRecord({ startLocal: '2026-05-01', priorityCode: 'super' });
  assert.equal(resolveEffectivePriorityForCarnet(superOverdue, 'start', nowMs, todayIso), 'super');
  assert.equal(resolvePrimaryDateTone(superOverdue, 'start', baseOpts), 'overdue');

  // Priorités actives hors retard
  for (const prio of ['faible', 'normale', 'important', 'urgent', 'critique', 'super'] as const) {
    assert.equal(
      resolvePrimaryDateTone(
        makeRecord({ startLocal: '2026-05-20', priorityCode: prio }),
        'start',
        baseOpts
      ),
      `prio:${prio}`
    );
  }

  // Fallback default
  assert.equal(
    resolvePrimaryDateTone(
      makeRecord({ startLocal: '2026-05-20', priorityCode: null }),
      'start',
      baseOpts
    ),
    'default'
  );
  assert.equal(resolvePrimaryDateTone(null, 'start', baseOpts), 'default');
});

test('P1.4 — readRecordFacetSortValue & compareRecordsByFacet : chaînes vides nulls last en ASC et formes custom objet/customFields', () => {
  const emptyStr = makeRecord({ id: 'r-empty', facets: { custom: { date_audit: '   ' } } });
  const missing = makeRecord({ id: 'r-miss', facets: {} });
  const objVal = makeRecord({
    id: 'r-obj',
    facets: { custom: { date_audit: { value: '2026-06-15' } as unknown as string } },
  });
  const legacyCustomFields = makeRecord({
    id: 'r-cf',
    facets: { customFields: { date_audit: { local: '2026-04-01' } } as unknown as Record<string, never> },
  });
  const plainEarly = makeRecord({ id: 'r-plain', facets: { custom: { date_audit: '2026-05-10' } } });

  assert.equal(readRecordFacetSortValue(emptyStr, 'custom.date_audit'), null);
  assert.equal(readRecordFacetSortValue(missing, 'custom.date_audit'), null);
  assert.equal(readRecordFacetSortValue(objVal, 'custom.date_audit'), '2026-06-15');
  assert.equal(readRecordFacetSortValue(legacyCustomFields, 'custom.date_audit'), '2026-04-01');
  assert.equal(readRecordFacetSortValue(plainEarly, 'custom.date_audit'), '2026-05-10');

  const asc = [emptyStr, objVal, missing, plainEarly, legacyCustomFields].sort((a, b) =>
    compareRecordsByFacet(a, b, 'custom.date_audit', 'asc')
  );
  assert.deepEqual(
    asc.map((r) => r.id),
    ['r-cf', 'r-plain', 'r-obj', 'r-empty', 'r-miss'],
    'En ASC, les dates valides doivent précéder les chaînes vides et valeurs absentes (nulls last)'
  );

  const desc = [emptyStr, objVal, missing, plainEarly, legacyCustomFields].sort((a, b) =>
    compareRecordsByFacet(a, b, 'custom.date_audit', 'desc')
  );
  assert.deepEqual(
    desc.slice(0, 3).map((r) => r.id),
    ['r-obj', 'r-plain', 'r-cf']
  );
});

