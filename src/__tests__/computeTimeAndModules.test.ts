/**
 * @file src/__tests__/computeTimeAndModules.test.ts
 * @description Tests unitaires complets (positifs + 3 catégories négatives) des
 *   3 moteurs purs de `src/compute/` :
 *   - `dateTimeMath.ts` (DST Europe/Paris & America/New_York, bissextiles, fins de mois) ;
 *   - `reminderMath.ts` (`date_only` à `09:00`, multi-mois, exclusions, dismissed/snoozed) ;
 *   - `moduleKeyUtils.ts` (`Option M1`, 12 `alwaysActive`, Fail-Closed `assertPurgeableBriqueTarget`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { ReminderRule, SystemStatusCode } from '../contracts/core.ts';
import {
  addCalendarDays,
  addCalendarMonths,
  daysInMonth,
  isLeapYear,
  isValidIanaTimeZone,
  localIsoToUtcMs,
  parseIsoDateParts,
  shiftLocalIso,
} from '../compute/dateTimeMath.ts';
import {
  DEFAULT_DATE_ONLY_REMINDER_TIME,
  REMINDER_EXCLUDED_STATUSES,
  collectDueAndUpcomingReminders,
  computeReminderTriggerUtcMs,
  resolveReminderAnchorIso,
  type ReminderRecordInput,
} from '../compute/reminderMath.ts';
import {
  ALWAYS_ACTIVE_BRIQUE_IDS,
  MULTI_INSTANCE_BRIQUE_IDS,
  PROTECTED_NON_PURGEABLE_FACET_KEYS,
  RESERVED_NATIVE_FACET_KEYS,
  assertPurgeableBriqueTarget,
  buildBriqueInstanceKey,
  extractBriqueIdFromCapability,
  isAlwaysActiveBrique,
  isMultiInstanceBrique,
  isProtectedFacetKey,
  parseBriqueModuleKey,
} from '../compute/moduleKeyUtils.ts';

function makeRecord(overrides: Partial<ReminderRecordInput> = {}): ReminderRecordInput {
  return {
    id: '01950000-0000-7000-8000-000000000101',
    ownerCarnetId: '01950000-0000-7000-8000-000000000010',
    title: 'Élément test rappel',
    timeMode: 'zoned',
    startLocal: '2026-04-15T10:00:00',
    startTz: 'Europe/Paris',
    dueLocal: '2026-04-20T14:00:00',
    reminders: [],
    statusCode: 'active',
    deletedAt: null,
    trashedAtMs: null,
    archivedAtMs: null,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// 1. dateTimeMath.ts — CALENDRIER, BISSEXTILES, FINS DE MOIS & TRANSITIONS DST
// ---------------------------------------------------------------------------

test('dateTimeMath — années bissextiles, jours par mois, fin de mois et addCalendarDays', () => {
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(2026), false);
  assert.equal(isLeapYear(2028), true);
  assert.equal(isLeapYear(1900), false);
  assert.equal(isLeapYear(2000), true);

  assert.equal(daysInMonth(2026, 2), 28);
  assert.equal(daysInMonth(2028, 2), 29);
  assert.equal(daysInMonth(2026, 4), 30);
  assert.equal(daysInMonth(2026, 12), 31);

  assert.equal(addCalendarDays('2026-03-28', 2), '2026-03-30');
  assert.equal(addCalendarDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addCalendarDays('2028-03-01', -1), '2028-02-29');
  assert.equal(addCalendarDays('2026-03-28T09:00:00', 2), '2026-03-30T09:00:00');

  assert.equal(addCalendarMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addCalendarMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(addCalendarMonths('2026-01-15', -1), '2025-12-15');
  assert.equal(addCalendarMonths('2026-05-31T09:15', -3), '2026-02-28T09:15');
});

test('dateTimeMath — transitions DST Europe/Paris (mars & octobre) et America/New_York', () => {
  // Printemps Europe/Paris : passage à l'heure d'été le 2026-03-29 (journée de 23 h)
  const shiftedSpring = shiftLocalIso('2026-03-28T09:00:00', { deltaDays: 2 });
  assert.equal(shiftedSpring, '2026-03-30T09:00:00');

  const beforeSpringUtc = localIsoToUtcMs('2026-03-28T09:00:00', 'Europe/Paris');
  const afterSpringUtc = localIsoToUtcMs(shiftedSpring, 'Europe/Paris');
  assert.equal(beforeSpringUtc, Date.UTC(2026, 2, 28, 8, 0, 0));
  assert.equal(afterSpringUtc, Date.UTC(2026, 2, 30, 7, 0, 0));
  assert.equal((afterSpringUtc ?? 0) - (beforeSpringUtc ?? 0), 47 * 3_600_000);

  // Automne Europe/Paris : passage à l'heure d'hiver le 2026-10-25 (journée de 25 h)
  const shiftedAutumn = shiftLocalIso('2026-10-24T09:00:00', { deltaDays: 2 });
  assert.equal(shiftedAutumn, '2026-10-26T09:00:00');

  const beforeAutumnUtc = localIsoToUtcMs('2026-10-24T09:00:00', 'Europe/Paris');
  const afterAutumnUtc = localIsoToUtcMs(shiftedAutumn, 'Europe/Paris');
  assert.equal(beforeAutumnUtc, Date.UTC(2026, 9, 24, 7, 0, 0));
  assert.equal(afterAutumnUtc, Date.UTC(2026, 9, 26, 8, 0, 0));
  assert.equal((afterAutumnUtc ?? 0) - (beforeAutumnUtc ?? 0), 49 * 3_600_000);

  // Heure inexistante au printemps : décalage propre vers l'heure valide suivante (03:30 CEST = 01:30Z)
  const parisGapUtc = localIsoToUtcMs('2026-03-29T02:30:00', 'Europe/Paris');
  assert.equal(parisGapUtc, Date.UTC(2026, 2, 29, 1, 30, 0));

  // Heure ambiguë à l'automne : résolution déterministe sans NaN
  const parisOverlapUtc = localIsoToUtcMs('2026-10-25T02:30:00', 'Europe/Paris');
  assert.ok(
    parisOverlapUtc === Date.UTC(2026, 9, 25, 0, 30, 0) ||
      parisOverlapUtc === Date.UTC(2026, 9, 25, 1, 30, 0),
    'L heure ambiguë d automne doit résoudre sur une occurrence UTC exacte'
  );

  // America/New_York : printemps 2026-03-08 (UTC-5 -> UTC-4), gap 02:30 -> 03:30 EDT (07:30Z)
  const nyShifted = shiftLocalIso('2026-03-07T09:00:00', { deltaDays: 2 });
  assert.equal(nyShifted, '2026-03-09T09:00:00');
  const nyBefore = localIsoToUtcMs('2026-03-07T09:00:00', 'America/New_York');
  const nyAfter = localIsoToUtcMs(nyShifted, 'America/New_York');
  assert.equal(nyBefore, Date.UTC(2026, 2, 7, 14, 0, 0));
  assert.equal(nyAfter, Date.UTC(2026, 2, 9, 13, 0, 0));

  const nyGapUtc = localIsoToUtcMs('2026-03-08T02:30:00', 'America/New_York');
  assert.equal(nyGapUtc, Date.UTC(2026, 2, 8, 7, 30, 0));

  // date_only avec defaultTimeOfDay et rétrocompatibilité deltaMs
  assert.equal(shiftLocalIso('2026-03-28', { deltaDays: 2 }), '2026-03-30');
  assert.equal(shiftLocalIso('2026-03-28T09:00:00', { deltaMs: 3_600_000 }), '2026-03-28T10:00:00');
  assert.equal(
    localIsoToUtcMs('2026-03-30', 'Europe/Paris', '09:00:00'),
    Date.UTC(2026, 2, 30, 7, 0, 0)
  );
  assert.equal(localIsoToUtcMs('2026-03-30', 'UTC'), Date.UTC(2026, 2, 30, 0, 0, 0));
  assert.equal(isValidIanaTimeZone('Europe/Paris'), true);
});

// ---------------------------------------------------------------------------
// 2. reminderMath.ts — RAPPELS DATE_ONLY 09:00, MULTI-MOIS, EXCLUSIONS & SNOOZE
// ---------------------------------------------------------------------------

test('reminderMath — date_only à 09:00, rappels multi-mois DST-safe et ancrages start/due', () => {
  assert.equal(DEFAULT_DATE_ONLY_REMINDER_TIME, '09:00:00');

  const dateOnlyRecord = makeRecord({
    timeMode: 'date_only',
    startLocal: '2026-04-10',
    dueLocal: '2026-04-15',
    startTz: 'Europe/Paris',
  });

  // Par défaut ancré sur dueLocal (2026-04-15 à 09:00 CEST = 07:00Z), -30 min -> 06:30Z
  const ruleDefaultDue: ReminderRule = {
    id: 'r-due-30m',
    kind: 'relative',
    unit: 'minute',
    value: -30,
  };
  assert.equal(resolveReminderAnchorIso(dateOnlyRecord, ruleDefaultDue), '2026-04-15');
  assert.equal(
    computeReminderTriggerUtcMs(dateOnlyRecord, ruleDefaultDue),
    Date.UTC(2026, 3, 15, 6, 30, 0)
  );

  // Rappel multi-mois franchissant la transition DST mars (2026-04-15 - 2 mois = 2026-02-15 à 09:00 CET = 08:00Z)
  const ruleMultiMonth: ReminderRule = {
    id: 'r-2months',
    kind: 'relative',
    unit: 'month',
    value: -2,
    anchor: 'due',
  };
  assert.equal(
    computeReminderTriggerUtcMs(dateOnlyRecord, ruleMultiMonth),
    Date.UTC(2026, 1, 15, 8, 0, 0)
  );

  // Ancrage explicite 'start'
  const ruleStartWeek: ReminderRule = {
    id: 'r-start-1w',
    kind: 'relative',
    unit: 'week',
    value: -1,
    anchor: 'start',
  };
  assert.equal(resolveReminderAnchorIso(dateOnlyRecord, ruleStartWeek), '2026-04-10');
  assert.equal(
    computeReminderTriggerUtcMs(dateOnlyRecord, ruleStartWeek),
    Date.UTC(2026, 3, 3, 7, 0, 0)
  );

  // Rappel à date/heure fixe
  const ruleFixed: ReminderRule = {
    id: 'r-fixed',
    kind: 'fixed',
    fixedAtLocal: '2026-03-20T08:15:00',
  };
  assert.equal(
    computeReminderTriggerUtcMs(dateOnlyRecord, ruleFixed),
    Date.UTC(2026, 2, 20, 7, 15, 0)
  );
});

test('reminderMath — exclusions statuts/corbeille/archive, dismissedAtMs, snoozedUntilMs et tri déterministe', () => {
  const baseRule: ReminderRule = {
    id: 'r-1',
    kind: 'relative',
    unit: 'hour',
    value: -1,
    anchor: 'due',
  };

  // Exclusions statuts système
  const excludedStatuses: SystemStatusCode[] = ['termine', 'archivable', 'supprime'];
  for (const statusCode of excludedStatuses) {
    assert.equal(REMINDER_EXCLUDED_STATUSES.has(statusCode), true);
    assert.equal(
      computeReminderTriggerUtcMs(makeRecord({ statusCode }), baseRule),
      null
    );
  }

  // Exclusions deletedAt / trashedAtMs / archivedAtMs
  assert.equal(
    computeReminderTriggerUtcMs(makeRecord({ deletedAt: '0001700000000-0000-dev1' }), baseRule),
    null
  );
  assert.equal(
    computeReminderTriggerUtcMs(makeRecord({ trashedAtMs: 1_700_000_000_000 }), baseRule),
    null
  );
  assert.equal(
    computeReminderTriggerUtcMs(makeRecord({ archivedAtMs: 1_700_000_000_000 }), baseRule),
    null
  );

  // dismissedAtMs ignoré, snoozedUntilMs prioritaire
  const dismissedRule: ReminderRule = { ...baseRule, dismissedAtMs: 1_700_000_000_000 };
  assert.equal(computeReminderTriggerUtcMs(makeRecord(), dismissedRule), null);

  const snoozedTarget = Date.UTC(2026, 3, 20, 15, 30, 0);
  const snoozedRule: ReminderRule = { ...baseRule, snoozedUntilMs: snoozedTarget };
  assert.equal(computeReminderTriggerUtcMs(makeRecord(), snoozedRule), snoozedTarget);

  // Collecte triée par (triggerAtMs, recordId, ruleId) + nextTriggerAtMs exact
  const nowMs = Date.UTC(2026, 3, 20, 11, 30, 0);
  const recB = makeRecord({
    id: '01950000-0000-7000-8000-000000000202',
    dueLocal: '2026-04-20T14:00:00',
    reminders: [
      { id: 'r-b2', kind: 'relative', unit: 'hour', value: -1, anchor: 'due' }, // 11:00Z (due)
      { id: 'r-b1', kind: 'relative', unit: 'hour', value: -1, anchor: 'due' }, // 11:00Z (due, trie avant r-b2)
      { id: 'r-b3', kind: 'relative', unit: 'minute', value: -15, anchor: 'due' }, // 11:45Z (futur)
    ],
  });
  const recA = makeRecord({
    id: '01950000-0000-7000-8000-000000000101',
    dueLocal: '2026-04-20T14:00:00',
    reminders: [
      { id: 'r-a1', kind: 'relative', unit: 'hour', value: -1, anchor: 'due' }, // 11:00Z (due, trie avant recB)
      { id: 'r-a2', kind: 'relative', unit: 'minute', value: -5, anchor: 'due' }, // 11:55Z (futur plus tardif)
    ],
  });

  const collected = collectDueAndUpcomingReminders([recB, recA], nowMs);
  assert.equal(collected.dueNow.length, 3);
  assert.deepEqual(
    collected.dueNow.map((item) => `${item.recordId}:${item.ruleId}`),
    [
      '01950000-0000-7000-8000-000000000101:r-a1',
      '01950000-0000-7000-8000-000000000202:r-b1',
      '01950000-0000-7000-8000-000000000202:r-b2',
    ]
  );
  assert.equal(collected.nextTriggerAtMs, Date.UTC(2026, 3, 20, 11, 45, 0));
});

// ---------------------------------------------------------------------------
// 3. moduleKeyUtils.ts — IDENTIFIANTS OPTION M1 & CONSTANTES CANONIQUES
// ---------------------------------------------------------------------------

test('moduleKeyUtils — 12 alwaysActive gelées, parseBriqueModuleKey, buildBriqueInstanceKey et capacités', () => {
  assert.equal(ALWAYS_ACTIVE_BRIQUE_IDS.length, 12);
  assert.equal(Object.isFrozen(ALWAYS_ACTIVE_BRIQUE_IDS), true);
  assert.equal(PROTECTED_NON_PURGEABLE_FACET_KEYS.has('core'), true);
  assert.equal(RESERVED_NATIVE_FACET_KEYS.has('priorites'), true);
  assert.equal(RESERVED_NATIVE_FACET_KEYS.has('planification-capacite'), true);
  assert.equal(RESERVED_NATIVE_FACET_KEYS.has('acteurs'), true);
  assert.equal(MULTI_INSTANCE_BRIQUE_IDS.has('etats_personnalises'), true);

  const single = parseBriqueModuleKey('priorites');
  assert.deepEqual(single, {
    briqueId: 'priorites',
    instanceId: null,
    fullKey: 'priorites',
    isValid: true,
  });

  const instanceKey = buildBriqueInstanceKey(
    'etats_personnalises',
    '01950000-0000-7000-8000-000000000001'
  );
  assert.equal(instanceKey, 'etats_personnalises:01950000-0000-7000-8000-000000000001');

  const multi = parseBriqueModuleKey(instanceKey);
  assert.deepEqual(multi, {
    briqueId: 'etats_personnalises',
    instanceId: instanceKey,
    fullKey: instanceKey,
    isValid: true,
  });

  assert.equal(extractBriqueIdFromCapability(`brique:${instanceKey}`), 'etats_personnalises');
  assert.equal(extractBriqueIdFromCapability('brique:priorites'), 'priorites');
  assert.equal(isAlwaysActiveBrique('brique:interactive-entities'), true);
  assert.equal(isAlwaysActiveBrique('priorites'), false);
  assert.equal(isProtectedFacetKey('core'), true);
  assert.equal(isProtectedFacetKey('__unknown_fields__'), true);
  assert.equal(isProtectedFacetKey('priorites'), false);
  assert.equal(isMultiInstanceBrique('etats_personnalises'), true);
  assert.equal(isMultiInstanceBrique('priorites'), false);
});

// ---------------------------------------------------------------------------
// 4. TESTS NÉGATIFS OBLIGATOIRES (3 CATÉGORIES)
// ---------------------------------------------------------------------------

test('Tests négatifs catégorie 1 — saisies invalides (dates impossibles, NaN, fuseau inconnu, clés SQL)', () => {
  assert.equal(parseIsoDateParts('2026-02-30'), null);
  assert.equal(parseIsoDateParts('2026-02-29'), null);
  assert.equal(parseIsoDateParts('2026-13-01'), null);
  assert.equal(parseIsoDateParts('2026-00-10'), null);
  assert.equal(parseIsoDateParts('2026-03-10T24:00:00'), null);
  assert.equal(parseIsoDateParts('invalid'), null);
  assert.equal(parseIsoDateParts(''), null);

  assert.equal(addCalendarDays('2026-02-30', 1), null);
  assert.equal(addCalendarDays('2026-03-01', Number.NaN), null);
  assert.equal(addCalendarMonths('2026-03-01', Number.POSITIVE_INFINITY), null);
  assert.equal(shiftLocalIso(null, { deltaDays: 1 }), null);
  assert.equal(shiftLocalIso('invalid', { deltaMs: 1000 }), null);
  assert.equal(shiftLocalIso('2026-03-28', { deltaDays: Number.NaN }), null);

  assert.equal(isValidIanaTimeZone('Mars/Phobos'), false);
  assert.equal(localIsoToUtcMs('2026-03-29T09:00:00', 'Mars/Phobos'), null);
  assert.equal(localIsoToUtcMs('2026-02-30', 'Europe/Paris'), null);

  // Clés module malformées / injections
  for (const badKey of [
    '',
    ' ',
    'priorites;DROP',
    'priorites;DROP TABLE records',
    "priorites' OR '1'='1",
    'priorites%20',
    '../core',
    'a/b',
    'a:b:c',
    'etats_personnalises:',
    ':01950000-0000-7000-8000-000000000001',
  ]) {
    assert.equal(parseBriqueModuleKey(badKey).isValid, false, `Doit rejeter "${badKey}"`);
    assert.equal(assertPurgeableBriqueTarget(badKey).ok, false, `Purge doit rejeter "${badKey}"`);
  }

  assert.equal(extractBriqueIdFromCapability('brique:*'), null);
  assert.throws(() => buildBriqueInstanceKey('priorites;DROP', '0195-1'));
  assert.throws(() => buildBriqueInstanceKey('etats_personnalises', 'bad/uuid'));
});

test('Tests négatifs catégorie 2 — rejets Fail-Closed de assertPurgeableBriqueTarget et cibles autorisées', () => {
  // Toutes les 12 briques alwaysActive rejetées (nues ou avec suffixe :uuid)
  for (const alwaysId of ALWAYS_ACTIVE_BRIQUE_IDS) {
    const bareRes = assertPurgeableBriqueTarget(alwaysId);
    assert.equal(bareRes.ok, false, `alwaysActive "${alwaysId}" doit être rejetée`);
    const instRes = assertPurgeableBriqueTarget(
      `${alwaysId}:01950000-0000-7000-8000-000000000001`
    );
    assert.equal(instRes.ok, false, `alwaysActive "${alwaysId}:<uuid>" doit être rejetée`);
  }

  // Facettes protégées rejetées
  for (const protectedKey of ['core', 'statuts', 'custom', '__unknown_fields__']) {
    assert.equal(
      assertPurgeableBriqueTarget(protectedKey).ok,
      false,
      `Facette protégée "${protectedKey}" doit être rejetée`
    );
  }

  // Brique multi-instance nue sans :<uuid> rejetée Fail-Closed
  const bareMulti = assertPurgeableBriqueTarget('etats_personnalises');
  assert.equal(bareMulti.ok, false);
  assert.equal(assertPurgeableBriqueTarget('categories').ok, false);

  // Cibles valides acceptées : instance explicite multi-instance et brique mono-instance optionnelle
  const validMultiKey = 'etats_personnalises:01950000-0000-7000-8000-000000000001';
  const acceptedMulti = assertPurgeableBriqueTarget(validMultiKey);
  assert.deepEqual(acceptedMulti, {
    ok: true,
    briqueId: 'etats_personnalises',
    instanceId: validMultiKey,
    facetKey: validMultiKey,
  });

  const acceptedSingle = assertPurgeableBriqueTarget('priorites');
  assert.deepEqual(acceptedSingle, {
    ok: true,
    briqueId: 'priorites',
    instanceId: null,
    facetKey: 'priorites',
  });
});

test('Tests négatifs catégorie 3 — limites et absence de boucle infinie sur rappels (vide, expirés, NaN)', () => {
  const nowMs = Date.UTC(2026, 4, 1, 12, 0, 0);

  // Liste vide -> aucun rappel, nextTriggerAtMs: null
  const emptyRes = collectDueAndUpcomingReminders([], nowMs);
  assert.deepEqual(emptyRes, { dueNow: [], nextTriggerAtMs: null });

  // nowMs invalide -> repli propre sans boucle
  assert.deepEqual(collectDueAndUpcomingReminders([makeRecord()], Number.NaN), {
    dueNow: [],
    nextTriggerAtMs: null,
  });

  // Rappel déjà expiré seul -> dueNow rempli, nextTriggerAtMs strictement null
  const expiredOnly = makeRecord({
    dueLocal: '2026-04-01T10:00:00',
    reminders: [{ id: 'r-old', kind: 'relative', unit: 'minute', value: -10, anchor: 'due' }],
  });
  const expiredRes = collectDueAndUpcomingReminders([expiredOnly], nowMs);
  assert.equal(expiredRes.dueNow.length, 1);
  assert.equal(expiredRes.nextTriggerAtMs, null);

  // Mixte rappel expiré + rappel futur + ancre null + valeur NaN
  const mixedRecord = makeRecord({
    id: '01950000-0000-7000-8000-000000000303',
    startLocal: null,
    dueLocal: '2026-05-02T10:00:00',
    startTz: 'UTC',
    reminders: [
      { id: 'r-missing-start', kind: 'relative', unit: 'minute', value: -10, anchor: 'start' },
      { id: 'r-nan', kind: 'relative', unit: 'minute', value: Number.NaN, anchor: 'due' },
      { id: 'r-future', kind: 'relative', unit: 'hour', value: -1, anchor: 'due' },
    ],
  });
  const mixedRes = collectDueAndUpcomingReminders([expiredOnly, mixedRecord], nowMs);
  assert.equal(mixedRes.dueNow.length, 1);
  assert.equal(mixedRes.nextTriggerAtMs, Date.UTC(2026, 4, 2, 9, 0, 0));
});
