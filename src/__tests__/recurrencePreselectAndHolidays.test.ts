/**
 * @file src/__tests__/recurrencePreselectAndHolidays.test.ts
 * @description Tests unitaires purs extraits de `recurrenceEngine.test.ts` (`< 1 350` l.) :
 *   - `Q16` / `C4-13` : calcul hors-ligne des fériés nationaux (`FR`, `BE`, `CH`, `LU`, `CA-QC`
 *     2026–2027), `isBusinessDay` avec `nonWorkingDays`, `holidays` et `leaveDates`,
 *     et décalage de récurrence sur `leaveDates`.
 *   - `C1-11` : préservation/normalisation des clés `"M:W"` de `byWeekDaysMap` et générateur pur
 *     `computeAutoPreselectedSlots(unit, count, anchorYmd)` (distinct de `occurrencesPerDay`).
 *   - `C1-10` : avancement intra-jour `0 -> 1 -> 2 -> lendemain 0` sur `computeNextOccurrenceAfter`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { CanonicalRecord } from '../contracts/store.ts';
import {
  SUPPORTED_HOLIDAY_PRESET_COUNTRIES,
  computeEasterSundayIso,
  computeNationalHolidaysForYear,
  computeNationalHolidaysForYears,
  isBusinessDay,
} from '../compute/businessDaysHolidays.ts';
import {
  computeAutoPreselectedSlots,
  computeNextActiveOccurrenceIso,
  computeNextOccurrenceAfter,
  expandRecurrenceWindow,
  extractRecurrenceRule,
  normalizeWeekDaysMap,
} from '../compute/recurrenceEngine.ts';
import { normalizeWeekDaysMapKey } from '../compute/recurrenceMath.ts';

function makeSeriesRecord(overrides: Partial<CanonicalRecord> = {}): CanonicalRecord {
  return {
    id: '01950000-0000-7000-8000-000000000101',
    ownerCarnetId: '01950000-0000-7000-8000-0000000000aa',
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    title: 'Série test',
    timeMode: 'floating',
    startLocal: '2026-05-01',
    endLocal: null,
    startTz: 'Europe/Paris',
    endTz: null,
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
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

test('Q16 — fériés nationaux hors-ligne FR/BE/CH/LU/CA-QC 2026–2027 (Pâques, Ascension, Pentecôte)', () => {
  assert.deepEqual(SUPPORTED_HOLIDAY_PRESET_COUNTRIES, ['FR', 'BE', 'CH', 'LU', 'CA-QC']);
  assert.equal(computeEasterSundayIso(2026), '2026-04-05');
  assert.equal(computeEasterSundayIso(2027), '2027-03-28');
  assert.equal(computeEasterSundayIso(1500), null);
  assert.equal(computeEasterSundayIso(2026.5), null);

  const fr2026 = computeNationalHolidaysForYear('FR', 2026);
  assert.deepEqual(fr2026, [
    '2026-01-01',
    '2026-04-06', // Lundi de Pâques
    '2026-05-01',
    '2026-05-08',
    '2026-05-14', // Ascension (+39)
    '2026-05-25', // Lundi de Pentecôte (+50)
    '2026-07-14',
    '2026-08-15',
    '2026-11-01',
    '2026-11-11',
    '2026-12-25',
  ]);

  const fr2027 = computeNationalHolidaysForYear('FR', 2027);
  assert.ok(fr2027.includes('2027-03-29'), 'Lundi de Pâques 2027');
  assert.ok(fr2027.includes('2027-05-06'), 'Ascension 2027');
  assert.ok(fr2027.includes('2027-05-17'), 'Lundi de Pentecôte 2027');

  const be2026 = computeNationalHolidaysForYear('BE', 2026);
  assert.ok(be2026.includes('2026-04-06'));
  assert.ok(be2026.includes('2026-05-14'));
  assert.ok(be2026.includes('2026-05-25'));
  assert.ok(be2026.includes('2026-07-21'), 'Fête nationale belge');
  assert.equal(be2026.includes('2026-07-14'), false);
  assert.equal(be2026.includes('2026-05-08'), false);

  const be2027 = computeNationalHolidaysForYear('BE', 2027);
  assert.ok(be2027.includes('2027-03-29'));
  assert.ok(be2027.includes('2027-05-06'));
  assert.ok(be2027.includes('2027-05-17'));

  const ch2026 = computeNationalHolidaysForYear('CH', 2026);
  assert.ok(ch2026.includes('2026-04-03'), 'Vendredi saint CH');
  assert.ok(ch2026.includes('2026-08-01'), 'Fête nationale suisse');

  const lu2026 = computeNationalHolidaysForYear('LU', 2026);
  assert.ok(lu2026.includes('2026-05-09'), "Journée de l'Europe LU");
  assert.ok(lu2026.includes('2026-06-23'), 'Fête nationale LU');

  const qc2026 = computeNationalHolidaysForYear('CA-QC', 2026);
  assert.ok(qc2026.includes('2026-05-18'), 'Patriotes 2026');
  assert.ok(qc2026.includes('2026-06-24'), 'Fête nationale Québec');
  assert.ok(qc2026.includes('2026-09-07'), 'Fête du Travail QC 2026');
  assert.ok(qc2026.includes('2026-10-12'), 'Action de grâce QC 2026');

  const range = computeNationalHolidaysForYears('FR', 2026, 2027);
  assert.equal(range.length, fr2026.length + fr2027.length);
  assert.deepEqual(computeNationalHolidaysForYears('FR', 2027, 2026), []);
});

test('Q16 — isBusinessDay & décalage de récurrence sur nonWorkingDays, holidays et leaveDates', () => {
  const cfg = {
    enabled: true,
    nonWorkingDays: [6, 7],
    holidays: ['2026-05-01'],
    leaveDates: ['2026-05-04', '2026-05-05'],
  };

  assert.equal(isBusinessDay('2026-04-30', cfg), true);
  assert.equal(isBusinessDay('2026-05-01', cfg), false, 'férié');
  assert.equal(isBusinessDay('2026-05-02', cfg), false, 'samedi');
  assert.equal(isBusinessDay('2026-05-04', cfg), false, 'jour de congé');
  assert.equal(isBusinessDay('2026-05-05', cfg), false, 'jour de congé');
  assert.equal(isBusinessDay('2026-05-06', cfg), true, 'mercredi ouvré');

  // Désactivé -> tout jour valide est ouvré ; date invalide -> false
  assert.equal(isBusinessDay('2026-05-04', { ...cfg, enabled: false }), true);
  assert.equal(isBusinessDay('2026-02-30', cfg), false);

  // Décalage mensuel : vendredi 1er mai férié + week-end + lundi/mardi congés -> mercredi 6 mai
  const monthlyRec = makeSeriesRecord({
    id: 'ser-leave-monthly',
    startLocal: '2026-04-01',
    facets: {
      recurrences: {
        enabled: true,
        rule: { frequency: 'monthly', interval: 1, byMonthDay: 1, businessDaysOnly: true },
      },
    },
  });
  const monthlyOut = expandRecurrenceWindow({
    seriesRecords: [monthlyRec],
    windowStartIso: '2026-04-01',
    windowEndIso: '2026-05-15',
    businessDaysConfig: cfg,
  });
  assert.deepEqual(
    monthlyOut.occurrences.map((o) => o.originDate),
    ['2026-04-01', '2026-05-06']
  );

  // Quotidienne avec leaveDates sur la règle elle-même : vérifie le parsing + filtrage
  const dailyLeave = makeSeriesRecord({
    id: 'ser-leave-daily',
    startLocal: '2026-05-01',
    facets: {
      recurrences: {
        enabled: true,
        rule: {
          frequency: 'daily',
          interval: 1,
          businessDaysOnly: true,
          businessDaysConfig: {
            enabled: true,
            holidays: ['2026-05-01'],
            leaveDates: ['2026-05-04', 'invalid-date'],
            holidayPresetCountry: 'fr' as 'FR',
          },
        },
      },
    },
  });
  const extracted = extractRecurrenceRule(dailyLeave);
  assert.deepEqual(extracted?.businessDaysConfig?.leaveDates, ['2026-05-04']);
  assert.equal(extracted?.businessDaysConfig?.holidayPresetCountry, 'FR');

  const dailyOut = expandRecurrenceWindow({
    seriesRecords: [dailyLeave],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-05-06',
  });
  assert.deepEqual(
    dailyOut.occurrences.map((o) => o.originDate),
    ['2026-05-05', '2026-05-06']
  );
});

test('C1-11 — préservation/normalisation clés "M:W" et computeAutoPreselectedSlots', () => {
  assert.equal(normalizeWeekDaysMapKey('1:1'), '1:1');
  assert.equal(normalizeWeekDaysMapKey(' 01:02 '), '1:2');
  assert.equal(normalizeWeekDaysMapKey('12:5'), '12:5');
  assert.equal(normalizeWeekDaysMapKey('13:1'), null);
  assert.equal(normalizeWeekDaysMapKey('1:6'), null);

  const normalized = normalizeWeekDaysMap({
    '1:1': [5, 1, 1],
    '01:1': [3],
    '6:2': [2],
    '99:1': [1],
  });
  assert.deepEqual(normalized, {
    '1:1': [1, 3, 5],
    '6:2': [2],
  });

  // Extraction & expansion annuelle distinguant mois 1 et mois 6 via "M:W"
  const yearlyMw = makeSeriesRecord({
    id: 'ser-mw-yearly',
    startLocal: '2026-01-01',
    facets: {
      recurrences: {
        enabled: true,
        rule: {
          frequency: 'yearly',
          interval: 1,
          byMonths: [1, 6],
          byWeeksOfMonth: [1],
          byWeekDaysMap: { '1:1': [1], '6:1': [5] },
        },
      },
    },
  });
  assert.deepEqual(extractRecurrenceRule(yearlyMw)?.byWeekDaysMap, {
    '1:1': [1],
    '6:1': [5],
  });
  const mwOut = expandRecurrenceWindow({
    seriesRecords: [yearlyMw],
    windowStartIso: '2026-01-01',
    windowEndIso: '2026-12-31',
  });
  assert.deepEqual(
    mwOut.occurrences.map((o) => o.originDate),
    ['2026-01-05', '2026-06-05'] // 1er lundi de janvier, 1er vendredi de juin
  );

  // Pré-sélection auto : semaine (3 fois depuis lundi 2026-05-04 -> lun, mer, ven)
  const weekPre = computeAutoPreselectedSlots('week', 3, '2026-05-04');
  assert.ok(weekPre);
  assert.deepEqual(weekPre.byWeekdays, [1, 3, 5]);
  assert.deepEqual(weekPre.previewDates, ['2026-05-04', '2026-05-06', '2026-05-08']);

  // Pré-sélection auto : mois (2 fois depuis 2026-05-01 -> 01 et 16)
  const monthPre = computeAutoPreselectedSlots('month', 2, '2026-05-01');
  assert.ok(monthPre);
  assert.deepEqual(monthPre.previewDates, ['2026-05-01', '2026-05-16']);
  assert.ok(monthPre.byWeeksOfMonth && monthPre.byWeeksOfMonth.length === 2);
  assert.ok(monthPre.byWeekDaysMap && Object.keys(monthPre.byWeekDaysMap).length === 2);

  // Pré-sélection auto : an (4 fois depuis 2026-01-15 -> trimestriel avec clés "M:W")
  const yearPre = computeAutoPreselectedSlots('year', 4, '2026-01-15');
  assert.ok(yearPre);
  assert.deepEqual(yearPre.byMonths, [1, 4, 7, 10]);
  assert.deepEqual(yearPre.previewDates, ['2026-01-15', '2026-04-15', '2026-07-15', '2026-10-15']);
  assert.ok(yearPre.byWeekDaysMap);
  assert.deepEqual(Object.keys(yearPre.byWeekDaysMap).sort(), ['10:3', '1:3', '4:3', '7:3']);

  // Entrées invalides -> null
  assert.equal(computeAutoPreselectedSlots('week', 0, '2026-05-04'), null);
  assert.equal(computeAutoPreselectedSlots('month', 2, '2026-02-30'), null);
});

test('C1-10 — computeNextOccurrenceAfter avance intra-jour (0 -> 1 -> 2 -> lendemain 0)', () => {
  const series = makeSeriesRecord({
    id: 'ser-c1-10',
    startLocal: '2026-05-01T08:00',
    facets: {
      recurrences: {
        enabled: true,
        rule: { frequency: 'daily', interval: 1, occurrencesPerDay: 3 },
      },
    },
  });

  const s1 = computeNextOccurrenceAfter(series, '2026-05-01', 0);
  assert.equal(s1?.originDate, '2026-05-01');
  assert.equal(s1?.occIdx, 1);
  assert.equal(s1?.occurrenceTotal, 3);

  const s2 = computeNextOccurrenceAfter(series, '2026-05-01', 1);
  assert.equal(s2?.originDate, '2026-05-01');
  assert.equal(s2?.occIdx, 2);
  assert.equal(s2?.occurrenceTotal, 3);

  const s3 = computeNextOccurrenceAfter(series, '2026-05-01', 2);
  assert.equal(s3?.originDate, '2026-05-02');
  assert.equal(s3?.occIdx, 0);
  assert.equal(s3?.occurrenceTotal, 3);

  // Avec currentOccIdx omis (boucle horizon de projection), avance directement au lendemain
  const sNextDay = computeNextOccurrenceAfter(series, '2026-05-01', undefined);
  assert.equal(sNextDay?.originDate, '2026-05-02');
  assert.equal(sNextDay?.occIdx, 0);

  // Respecte la borne count et date
  const cappedCount = makeSeriesRecord({
    id: 'ser-c1-10-cap',
    startLocal: '2026-05-01T08:00',
    facets: {
      recurrences: {
        enabled: true,
        rule: {
          frequency: 'daily',
          interval: 1,
          occurrencesPerDay: 3,
          endRule: { kind: 'count', maxOccurrences: 2 },
        },
      },
    },
  });
  assert.equal(computeNextOccurrenceAfter(cappedCount, '2026-05-01', 0)?.occIdx, 1);
  assert.equal(computeNextOccurrenceAfter(cappedCount, '2026-05-01', 1), null);
});

test('Parité V1 : multi-occurrences/jour, multi-semaines + byWeekDaysMap, multi-mois, jours ouvrés & fériés', () => {
  // 1. Quotidienne occurrencesPerDay: 3 -> D_0 émet occIdx 1, 2 (occurrenceTotal = 3), puis 0, 1, 2 les jours suivants
  const multiDayRec = makeSeriesRecord({
    id: 'ser-3x-day', startLocal: '2026-05-01T08:00', endLocal: null, dueLocal: null,
    facets: { recurrences: { enabled: true, rule: { frequency: 'daily', interval: 1, occurrencesPerDay: 3 } } },
  });
  const multiDayOut = expandRecurrenceWindow({ seriesRecords: [multiDayRec], windowStartIso: '2026-05-01', windowEndIso: '2026-05-03' });
  assert.deepEqual(
    multiDayOut.occurrences.map((o) => [o.originDate, o.occIdx, o.occurrenceTotal]),
    [
      ['2026-05-01', 1, 3], ['2026-05-01', 2, 3],
      ['2026-05-02', 0, 3], ['2026-05-02', 1, 3], ['2026-05-02', 2, 3],
      ['2026-05-03', 0, 3], ['2026-05-03', 1, 3], ['2026-05-03', 2, 3],
    ]
  );

  // maxCount avec occurrencesPerDay (maître compte pour 1 -> 5 total = maître + 4 slots)
  const multiDayCapped = makeSeriesRecord({
    ...multiDayRec, id: 'ser-3x-cap',
    facets: { recurrences: { enabled: true, rule: { frequency: 'daily', interval: 1, occurrencesPerDay: 3, endRule: { kind: 'count', maxOccurrences: 5 } } } },
  });
  assert.equal(expandRecurrenceWindow({ seriesRecords: [multiDayCapped], windowStartIso: '2026-05-01', windowEndIso: '2026-05-10' }).occurrences.length, 4);

  // 2. Mensuelle byWeeksOfMonth: [1, 3] + byWeekDaysMap: { '1': [1], '3': [5] } -> 1er lundi et 3e vendredi
  const multiWeeksRec = makeSeriesRecord({
    id: 'ser-multi-weeks', startLocal: '2026-01-01', endLocal: null, dueLocal: null,
    facets: { recurrences: { enabled: true, rule: { frequency: 'monthly', interval: 1, byWeeksOfMonth: [1, 3], byWeekDaysMap: { '1': [1], '3': [5] } } } },
  });
  assert.deepEqual(
    expandRecurrenceWindow({ seriesRecords: [multiWeeksRec], windowStartIso: '2026-01-01', windowEndIso: '2026-03-31' }).occurrences.map((o) => o.originDate),
    ['2026-01-05', '2026-01-16', '2026-02-02', '2026-02-20', '2026-03-02', '2026-03-20']
  );

  // 3. Annuelle byMonths: [1, 7] + jour 31 & bissextile 29 fév borné 28 fév
  const multiMonthsRec = makeSeriesRecord({
    id: 'ser-multi-months', startLocal: '2026-01-31', endLocal: null, dueLocal: null,
    facets: { recurrences: { enabled: true, rule: { frequency: 'yearly', interval: 1, byMonths: [1, 7], byMonthDay: 31 } } },
  });
  assert.deepEqual(
    expandRecurrenceWindow({ seriesRecords: [multiMonthsRec], windowStartIso: '2026-01-01', windowEndIso: '2027-12-31' }).occurrences.map((o) => o.originDate),
    ['2026-01-31', '2026-07-31', '2027-01-31', '2027-07-31']
  );

  const leapMonthRec = makeSeriesRecord({
    id: 'ser-leap-bymonths', startLocal: '2028-02-29', endLocal: null, dueLocal: null,
    facets: { recurrences: { enabled: true, rule: { frequency: 'yearly', interval: 1, byMonths: [2], byMonthDay: 29 } } },
  });
  assert.deepEqual(
    expandRecurrenceWindow({ seriesRecords: [leapMonthRec], windowStartIso: '2028-01-01', windowEndIso: '2032-12-31' }).occurrences.map((o) => o.originDate),
    ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']
  );

  // 4. businessDaysOnly: true avec vendredi férié 2026-05-01 -> décalé au lundi 2026-05-04
  const holidayMonthly = makeSeriesRecord({
    id: 'ser-holiday-monthly', startLocal: '2026-04-01', endLocal: null, dueLocal: null,
    facets: { recurrences: { enabled: true, rule: { frequency: 'monthly', interval: 1, byMonthDay: 1, businessDaysOnly: true } } },
  });
  assert.deepEqual(
    expandRecurrenceWindow({
      seriesRecords: [holidayMonthly], windowStartIso: '2026-04-01', windowEndIso: '2026-05-10',
      businessDaysConfig: { enabled: true, holidays: ['2026-05-01'] },
    }).occurrences.map((o) => o.originDate),
    ['2026-04-01', '2026-05-04']
  );

  const holidayDaily = makeSeriesRecord({
    id: 'ser-holiday-daily', startLocal: '2026-04-30', endLocal: null, dueLocal: null,
    facets: { recurrences: { enabled: true, rule: { frequency: 'daily', interval: 1, businessDaysOnly: true, businessDaysConfig: { holidays: ['2026-05-01'] } } } },
  });
  assert.deepEqual(
    expandRecurrenceWindow({ seriesRecords: [holidayDaily], windowStartIso: '2026-04-30', windowEndIso: '2026-05-05' }).occurrences.map((o) => o.originDate),
    ['2026-04-30', '2026-05-04', '2026-05-05']
  );
});

test('computeNextActiveOccurrenceIso (suppressedDates, untilDate, maxCount) & normalisation défensive', () => {
  const dailyUntil = makeSeriesRecord({
    id: 'ser-next-until', startLocal: '2026-04-01', endLocal: null, dueLocal: null,
    facets: { recurrences: { enabled: true, rule: { frequency: 'daily', interval: 1, endRule: { kind: 'date', untilLocal: '2026-04-04' } } } },
  });
  assert.equal(computeNextActiveOccurrenceIso(dailyUntil, '2026-04-01', { suppressedDates: ['2026-04-02'] }), '2026-04-03');
  assert.equal(computeNextActiveOccurrenceIso(dailyUntil, '2026-04-03', { suppressedDates: ['2026-04-04'] }), null);

  const dailyCount = makeSeriesRecord({
    id: 'ser-next-count', startLocal: '2026-04-01', endLocal: null, dueLocal: null,
    facets: { recurrences: { enabled: true, rule: { frequency: 'daily', interval: 1, endRule: { kind: 'count', maxOccurrences: 3 } } } },
  });
  assert.equal(computeNextActiveOccurrenceIso(dailyCount, '2026-04-01', { suppressedDates: ['2026-04-02'] }), '2026-04-03');
  assert.equal(computeNextActiveOccurrenceIso(dailyCount, '2026-04-03'), null);

  // Entrées invalides : normalisation défensive sans exception
  assert.equal(extractRecurrenceRule(makeSeriesRecord({ id: 'ser-bad-0', facets: { recurrences: { rule: { frequency: 'daily', interval: 1, occurrencesPerDay: 0 } } } }))?.occurrencesPerDay, undefined);
  assert.equal(extractRecurrenceRule(makeSeriesRecord({ id: 'ser-bad-99', facets: { recurrences: { rule: { frequency: 'daily', interval: 1, occurrencesPerDay: 99 } } } }))?.occurrencesPerDay, 12);

  const parsed = extractRecurrenceRule(makeSeriesRecord({
    id: 'ser-bad-months-hol',
    facets: {
      recurrences: {
        rule: {
          frequency: 'yearly', interval: 1, byMonths: [0, 13, 6], byWeeksOfMonth: [0, 6, 2],
          businessDaysConfig: { holidays: ['not-a-date', '2026-02-30', '2026-05-01'] },
        },
      },
    },
  }));
  assert.deepEqual(parsed?.byMonths, [6]);
  assert.deepEqual(parsed?.byWeeksOfMonth, [2]);
  assert.deepEqual(parsed?.businessDaysConfig?.holidays, ['2026-05-01']);
  assert.equal(extractRecurrenceRule(makeSeriesRecord({ id: 'ser-bad-all', facets: { recurrences: { rule: { frequency: 'yearly', interval: 1, byMonths: [0, 13] } } } }))?.byMonths, undefined);
});
