/**
 * @file src/__tests__/recurrenceEngine.test.ts
 * @description Tests unitaires complets du moteur pur `src/compute/recurrenceEngine.ts`
 *   et du cycle `ComputeWorkerClient` (`4.1a.3`, `Option A`, plafond `B1`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { CanonicalRecord } from '../contracts/store.ts';
import type { ComputeWorkerRequest } from '../contracts/workers.ts';
import {
  HARD_MAX_OCCURRENCES_PER_SERIES,
  MAX_OCCURRENCES_PER_SERIES,
  buildRecurrenceOriginKey,
  computeNextActiveOccurrenceIso,
  computeNextOccurrenceAfter,
  computeRecurrenceEndDateIso,
  expandRecurrenceWindow,
  extractRecurrenceRule,
  resolveRecurrenceAnchorIso,
} from '../compute/recurrenceEngine.ts';
import { createComputeWorkerController } from '../compute/compute.worker.ts';
import {
  COMPUTE_WORKER_ABORTED_CODE,
  COMPUTE_WORKER_TERMINATED_CODE,
  ComputeWorkerRpcError,
  createComputeWorkerClient,
  type WorkerPortLike,
} from '../compute/computeWorkerClient.ts';
import { projectListRecordsWithRecurrences } from '../renderer/listRecurrenceProjection.ts';
import { createDefaultViewFiltersState } from '../ui-kit/viewFiltersAndZoomPanel.ts';

function makeSeriesRecord(overrides: Partial<CanonicalRecord> = {}): CanonicalRecord {
  return {
    id: '01950000-0000-7000-8000-000000000001',
    ownerCarnetId: '01950000-0000-7000-8000-0000000000aa',
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    title: 'Série test',
    timeMode: 'floating',
    startLocal: '2026-01-01T09:30',
    endLocal: '2026-01-01T10:45',
    startTz: 'Europe/Paris',
    endTz: 'Europe/Paris',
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
    createdAtMs: 1_767_225_600_000,
    updatedAtMs: 1_767_225_600_000,
    hlcUpdated: '1767225600000-0000-dev1',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...overrides,
  };
}

function createWorkerBridge(options: { responseDelayMs?: number } = {}) {
  let terminatedCount = 0;
  const controller = createComputeWorkerController();

  const client = createComputeWorkerClient({
    timeoutMs: 5_000,
    idleTerminateMs: 40,
    workerFactory: () => {
      let dead = false;
      const port: WorkerPortLike = {
        onmessage: null,
        onerror: null,
        onmessageerror: null,
        postMessage(rawReq) {
          if (dead) return;
          const req = structuredClone(rawReq) as ComputeWorkerRequest;
          const run = async () => {
            if (options.responseDelayMs && options.responseDelayMs > 0) {
              await new Promise((r) => setTimeout(r, options.responseDelayMs));
            }
            if (dead) return;
            const resp = await controller.handleRequest(req);
            if (dead) return;
            port.onmessage?.({ data: structuredClone(resp) });
          };
          queueMicrotask(() => {
            void run();
          });
        },
        terminate() {
          if (dead) return;
          dead = true;
          terminatedCount += 1;
        },
      };
      return port;
    },
  });

  return {
    client,
    getTerminatedCount: () => terminatedCount,
  };
}

test('buildRecurrenceOriginKey et extractRecurrenceRule (formats canoniques & alias legacy)', () => {
  assert.equal(
    buildRecurrenceOriginKey('series-1', '2026-03-15', 4),
    'series-1|2026-03-15|4'
  );
  assert.equal(
    buildRecurrenceOriginKey('series-1', '2026-03-15T14:00', 2.9),
    'series-1|2026-03-15|2'
  );

  // Format canonique imbriqué `{ rule: { ... } }`
  const canonicalRec = makeSeriesRecord({
    facets: {
      recurrences: {
        rule: {
          frequency: 'weekly',
          interval: 2,
          byWeekdays: [5, 1, 3, 1],
          endRule: { kind: 'count', maxOccurrences: 6 },
          excludedOriginDates: ['2026-01-19', '2026-01-05'],
        },
      },
    },
  });
  const extracted = extractRecurrenceRule(canonicalRec);
  assert.deepEqual(extracted, {
    frequency: 'weekly',
    interval: 2,
    byWeekdays: [1, 3, 5],
    endRule: { kind: 'count', maxOccurrences: 6 },
    excludedOriginDates: ['2026-01-05', '2026-01-19'],
  });

  // Format partiel / alias legacy (`until_date`, `after_duration` avec `weeks`, unité FR `mois`)
  const legacyRec = makeSeriesRecord({
    facets: {
      recurrences: {
        unit: 'mois',
        endRule: { kind: 'after_duration', value: 3, unit: 'weeks' },
      },
    },
  });
  assert.deepEqual(extractRecurrenceRule(legacyRec), {
    frequency: 'monthly',
    interval: 1,
    endRule: { kind: 'duration', amount: 3, unit: 'week' },
  });

  const legacyUntilRec = makeSeriesRecord({
    facets: {
      recurrences: {
        frequency: 'daily',
        endRule: { kind: 'until_date', untilIso: '2026-01-10' },
      },
    },
  });
  assert.deepEqual(extractRecurrenceRule(legacyUntilRec)?.endRule, {
    kind: 'date',
    untilLocal: '2026-01-10',
  });
});

test('Fréquences daily, weekly multi-jours, monthly 31 & nthWeekday, yearly 29 février', () => {
  // 1. Quotidienne + préservation heure murale DST + durées relatives (end - start) et (due - start)
  const dailyRec = makeSeriesRecord({
    id: 'ser-daily',
    startLocal: '2026-03-28T09:30:15',
    endLocal: '2026-03-28T11:00:15',
    dueLocal: '2026-03-29T18:00:00',
    facets: {
      recurrences: {
        rule: { frequency: 'daily', interval: 2, anchor: 'start' },
      },
    },
  });
  const dailyOut = expandRecurrenceWindow({
    seriesRecords: [dailyRec],
    windowStartIso: '2026-03-28',
    windowEndIso: '2026-04-02',
  });
  assert.deepEqual(
    dailyOut.occurrences.map((o) => ({
      originDate: o.originDate,
      occIdx: o.occIdx,
      originKey: o.originKey,
      startLocal: o.startLocal,
      endLocal: o.endLocal,
      dueLocal: o.dueLocal,
    })),
    [
      {
        originDate: '2026-03-28',
        occIdx: 0,
        originKey: 'ser-daily|2026-03-28|0',
        startLocal: '2026-03-28T09:30:15',
        endLocal: '2026-03-28T11:00:15',
        dueLocal: '2026-03-29T18:00:00',
      },
      {
        originDate: '2026-03-30',
        occIdx: 1,
        originKey: 'ser-daily|2026-03-30|1',
        startLocal: '2026-03-30T09:30:15',
        endLocal: '2026-03-30T11:00:15',
        dueLocal: '2026-03-31T18:00:00',
      },
      {
        originDate: '2026-04-01',
        occIdx: 2,
        originKey: 'ser-daily|2026-04-01|2',
        startLocal: '2026-04-01T09:30:15',
        endLocal: '2026-04-01T11:00:15',
        dueLocal: '2026-04-02T18:00:00',
      },
    ]
  );

  // 2. Hebdomadaire multi-jours (Lun/Mer/Ven toutes les 2 semaines depuis Mercredi 2026-01-07)
  const weeklyRec = makeSeriesRecord({
    id: 'ser-weekly',
    startLocal: '2026-01-07',
    endLocal: null,
    dueLocal: null,
    facets: {
      recurrences: {
        rule: { frequency: 'weekly', interval: 2, byWeekdays: [1, 3, 5] },
      },
    },
  });
  const weeklyOut = expandRecurrenceWindow({
    seriesRecords: [weeklyRec],
    windowStartIso: '2026-01-01',
    windowEndIso: '2026-02-05',
  });
  assert.deepEqual(
    weeklyOut.occurrences.map((o) => [o.originDate, o.occIdx]),
    [
      ['2026-01-07', 0],
      ['2026-01-09', 1],
      ['2026-01-19', 2],
      ['2026-01-21', 3],
      ['2026-01-23', 4],
      ['2026-02-02', 5],
      ['2026-02-04', 6],
    ]
  );

  // Vérification d'invariance d'occIdx sur fenêtre décalée
  const weeklyShifted = expandRecurrenceWindow({
    seriesRecords: [weeklyRec],
    windowStartIso: '2026-01-20',
    windowEndIso: '2026-02-05',
  });
  assert.deepEqual(
    weeklyShifted.occurrences.map((o) => [o.originDate, o.occIdx]),
    [
      ['2026-01-21', 3],
      ['2026-01-23', 4],
      ['2026-02-02', 5],
      ['2026-02-04', 6],
    ]
  );

  // 3. Mensuelle jour 31 (bornage fin de mois 31 -> 28 -> 31 -> 30)
  const monthly31 = makeSeriesRecord({
    id: 'ser-m31',
    startLocal: '2026-01-31T08:00',
    endLocal: null,
    dueLocal: null,
    facets: {
      recurrences: {
        rule: { frequency: 'monthly', interval: 1, byMonthDay: 31 },
      },
    },
  });
  const m31Out = expandRecurrenceWindow({
    seriesRecords: [monthly31],
    windowStartIso: '2026-01-01',
    windowEndIso: '2026-05-31',
  });
  assert.deepEqual(
    m31Out.occurrences.map((o) => o.originDate),
    ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']
  );

  // 4. Mensuelle nthWeekday (dernier vendredi du mois, ordinal -1)
  const lastFriday = makeSeriesRecord({
    id: 'ser-last-fri',
    startLocal: '2026-01-01',
    endLocal: null,
    dueLocal: null,
    facets: {
      recurrences: {
        rule: {
          frequency: 'monthly',
          interval: 1,
          nthWeekday: { ordinal: -1, weekday: 5 },
        },
      },
    },
  });
  const lastFriOut = expandRecurrenceWindow({
    seriesRecords: [lastFriday],
    windowStartIso: '2026-01-01',
    windowEndIso: '2026-04-30',
  });
  assert.deepEqual(
    lastFriOut.occurrences.map((o) => o.originDate),
    ['2026-01-30', '2026-02-27', '2026-03-27', '2026-04-24']
  );

  // 5. Annuelle 29 février sur 2028 -> 2029 -> 2032
  const leapYearly = makeSeriesRecord({
    id: 'ser-leap',
    startLocal: '2028-02-29T10:00',
    endLocal: null,
    dueLocal: null,
    facets: {
      recurrences: {
        rule: { frequency: 'yearly', interval: 1 },
      },
    },
  });
  const leapOut = expandRecurrenceWindow({
    seriesRecords: [leapYearly],
    windowStartIso: '2028-01-01',
    windowEndIso: '2032-12-31',
  });
  assert.deepEqual(
    leapOut.occurrences.map((o) => o.originDate),
    ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']
  );
});

test('3 limites RecurrenceEndRule, exclusions, séries inéligibles et computeNextOccurrenceAfter', () => {
  // Limite 1 : until_date / date
  const untilRec = makeSeriesRecord({
    id: 'ser-until',
    startLocal: '2026-01-01',
    facets: {
      recurrences: {
        rule: {
          frequency: 'daily',
          interval: 1,
          endRule: { kind: 'date', untilLocal: '2026-01-03' },
        },
      },
    },
  });
  const untilOut = expandRecurrenceWindow({
    seriesRecords: [untilRec],
    windowStartIso: '2026-01-01',
    windowEndIso: '2026-01-20',
  });
  assert.deepEqual(
    untilOut.occurrences.map((o) => o.originDate),
    ['2026-01-01', '2026-01-02', '2026-01-03']
  );
  assert.equal(computeNextOccurrenceAfter(untilRec, '2026-01-02')?.originDate, '2026-01-03');
  assert.equal(computeNextOccurrenceAfter(untilRec, '2026-01-03'), null);

  // Limite 2 : max_occurrences / count
  const countRec = makeSeriesRecord({
    id: 'ser-count',
    startLocal: '2026-02-01',
    facets: {
      recurrences: {
        rule: {
          frequency: 'weekly',
          interval: 1,
          endRule: { kind: 'count', maxOccurrences: 3 },
        },
      },
    },
  });
  const countOut = expandRecurrenceWindow({
    seriesRecords: [countRec],
    windowStartIso: '2026-02-01',
    windowEndIso: '2026-05-01',
  });
  assert.deepEqual(
    countOut.occurrences.map((o) => [o.originDate, o.occIdx]),
    [
      ['2026-02-01', 0],
      ['2026-02-08', 1],
      ['2026-02-15', 2],
    ]
  );
  assert.equal(computeNextOccurrenceAfter(countRec, '2026-02-08', 1)?.originDate, '2026-02-15');
  assert.equal(computeNextOccurrenceAfter(countRec, '2026-02-15', 2), null);

  // Limite 3 : after_duration / duration (days, weeks, months, years)
  assert.equal(
    computeRecurrenceEndDateIso('2026-01-10', { kind: 'duration', amount: 5, unit: 'day' }),
    '2026-01-15'
  );
  assert.equal(
    computeRecurrenceEndDateIso('2026-01-01', { kind: 'duration', amount: 2, unit: 'week' }),
    '2026-01-15'
  );
  assert.equal(
    computeRecurrenceEndDateIso('2026-01-31', { kind: 'duration', amount: 1, unit: 'month' }),
    '2026-02-28'
  );
  assert.equal(
    computeRecurrenceEndDateIso('2028-02-29', { kind: 'duration', amount: 1, unit: 'year' }),
    '2029-02-28'
  );

  const durationRec = makeSeriesRecord({
    id: 'ser-dur',
    startLocal: '2026-01-01',
    facets: {
      recurrences: {
        rule: {
          frequency: 'weekly',
          interval: 1,
          endRule: { kind: 'duration', amount: 2, unit: 'week' },
        },
      },
    },
  });
  const durOut = expandRecurrenceWindow({
    seriesRecords: [durationRec],
    windowStartIso: '2026-01-01',
    windowEndIso: '2026-03-01',
  });
  assert.deepEqual(
    durOut.occurrences.map((o) => o.originDate),
    ['2026-01-01', '2026-01-08', '2026-01-15']
  );
  assert.equal(computeNextOccurrenceAfter(durationRec, '2026-01-15'), null);

  // Exclusion des dates matérialisées (occIdx conservé) + séries supprimées/archivées/sans date
  const excludedRec = makeSeriesRecord({
    id: 'ser-excl',
    startLocal: '2026-04-01',
    facets: {
      recurrences: {
        rule: {
          frequency: 'daily',
          interval: 1,
          excludedOriginDates: ['2026-04-02'],
          endRule: { kind: 'count', maxOccurrences: 4 },
        },
      },
    },
  });
  const trashedRec = makeSeriesRecord({
    id: 'ser-trash',
    trashedAtMs: 1_767_225_700_000,
    facets: { recurrences: { rule: { frequency: 'daily', interval: 1 } } },
  });
  const deletedRec = makeSeriesRecord({
    id: 'ser-del',
    deletedAt: '1767225700000-0001-dev1',
    facets: { recurrences: { rule: { frequency: 'daily', interval: 1 } } },
  });
  const supprimeStatusRec = makeSeriesRecord({
    id: 'ser-suppr',
    statusCode: 'supprime',
    facets: { recurrences: { rule: { frequency: 'daily', interval: 1 } } },
  });
  const archivedRec = makeSeriesRecord({
    id: 'ser-arch',
    archivedAtMs: 1_767_225_800_000,
    facets: { recurrences: { rule: { frequency: 'daily', interval: 1 } } },
  });
  const doneRec = makeSeriesRecord({
    id: 'ser-done',
    statusCode: 'termine',
    facets: { recurrences: { enabled: true, rule: { frequency: 'daily', interval: 1 } } },
  });
  const archivableRec = makeSeriesRecord({
    id: 'ser-archivable',
    statusCode: 'archivable',
    facets: { recurrences: { enabled: true, rule: { frequency: 'daily', interval: 1 } } },
  });
  const disabledRec = makeSeriesRecord({
    id: 'ser-disabled',
    facets: { recurrences: { enabled: false, rule: { frequency: 'daily', interval: 1 } } },
  });
  const undatedRec = makeSeriesRecord({
    id: 'ser-nodate',
    startLocal: null,
    endLocal: null,
    dueLocal: null,
    facets: { recurrences: { rule: { frequency: 'daily', interval: 1 } } },
  });

  const mixedOut = expandRecurrenceWindow({
    seriesRecords: [
      excludedRec,
      trashedRec,
      deletedRec,
      supprimeStatusRec,
      archivedRec,
      doneRec,
      archivableRec,
      disabledRec,
      undatedRec,
    ],
    windowStartIso: '2026-04-01',
    windowEndIso: '2026-04-10',
  });
  assert.deepEqual(
    mixedOut.occurrences.map((o) => [o.seriesRecordId, o.originDate, o.occIdx]),
    [
      ['ser-excl', '2026-04-01', 0],
      ['ser-excl', '2026-04-03', 2],
      ['ser-excl', '2026-04-04', 3],
    ]
  );
  assert.equal(computeNextOccurrenceAfter(doneRec, '2026-04-01', 0), null);
  assert.equal(computeNextOccurrenceAfter(archivableRec, '2026-04-01', 0), null);
  assert.equal(computeNextOccurrenceAfter(disabledRec, '2026-04-01', 0), null);
  const nextAfterExcluded = computeNextOccurrenceAfter(excludedRec, '2026-04-01', 0);
  assert.equal(nextAfterExcluded?.originDate, '2026-04-03');
  assert.equal(nextAfterExcluded?.occIdx, 2);

  // Série ancrée uniquement sur dueLocal (startLocal: null) + 3 limites de fin (Carnet #1)
  const dueOnlyCount = makeSeriesRecord({
    id: 'ser-due-count',
    startLocal: null,
    endLocal: null,
    dueLocal: '2026-05-01T14:00',
    facets: {
      recurrences: {
        rule: {
          frequency: 'daily',
          interval: 2,
          anchor: 'due',
          endRule: { kind: 'count', maxOccurrences: 3 },
        },
      },
    },
  });
  const dueOnlyDate = makeSeriesRecord({
    id: 'ser-due-date',
    startLocal: null,
    endLocal: null,
    dueLocal: '2026-05-01',
    facets: {
      recurrences: {
        rule: {
          frequency: 'daily',
          interval: 2,
          anchor: 'due',
          endRule: { kind: 'date', untilLocal: '2026-05-05' },
        },
      },
    },
  });
  const dueOnlyDuration = makeSeriesRecord({
    id: 'ser-due-dur',
    startLocal: null,
    endLocal: null,
    dueLocal: '2026-05-01',
    facets: {
      recurrences: {
        rule: {
          frequency: 'daily',
          interval: 3,
          anchor: 'due',
          endRule: { kind: 'duration', amount: 6, unit: 'day' },
        },
      },
    },
  });
  const dueCountOut = expandRecurrenceWindow({
    seriesRecords: [dueOnlyCount],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-05-20',
  });
  assert.deepEqual(
    dueCountOut.occurrences.map((o) => [o.originDate, o.dueLocal, o.occIdx]),
    [
      ['2026-05-01', '2026-05-01T14:00', 0],
      ['2026-05-03', '2026-05-03T14:00', 1],
      ['2026-05-05', '2026-05-05T14:00', 2],
    ]
  );
  const dueDateOut = expandRecurrenceWindow({
    seriesRecords: [dueOnlyDate],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-05-20',
  });
  assert.deepEqual(
    dueDateOut.occurrences.map((o) => o.originDate),
    ['2026-05-01', '2026-05-03', '2026-05-05']
  );
  const dueDurOut = expandRecurrenceWindow({
    seriesRecords: [dueOnlyDuration],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-05-20',
  });
  assert.deepEqual(
    dueDurOut.occurrences.map((o) => o.originDate),
    ['2026-05-01', '2026-05-04', '2026-05-07']
  );
  assert.equal(computeNextOccurrenceAfter(dueOnlyCount, '2026-05-01', 0)?.dueLocal, '2026-05-03T14:00');
});

test('Tests négatifs (1/3) : règles corrompues, dates invalides, fenêtre inversée et byWeekdays vide', () => {
  const zeroInterval = makeSeriesRecord({
    id: 'bad-0',
    facets: { recurrences: { rule: { frequency: 'daily', interval: 0 } } },
  });
  const negInterval = makeSeriesRecord({
    id: 'bad-neg',
    facets: { recurrences: { rule: { frequency: 'daily', interval: -5 } } },
  });
  const badStart = makeSeriesRecord({
    id: 'bad-date',
    startLocal: '2026-02-30',
    endLocal: null,
    dueLocal: null,
    facets: { recurrences: { rule: { frequency: 'daily', interval: 1 } } },
  });
  const emptyWeekdays = makeSeriesRecord({
    id: 'weekly-empty-days',
    startLocal: '2026-01-05',
    facets: { recurrences: { rule: { frequency: 'weekly', interval: 1, byWeekdays: [] } } },
  });

  assert.equal(extractRecurrenceRule(zeroInterval), null);
  assert.equal(extractRecurrenceRule(negInterval), null);
  assert.equal(computeNextOccurrenceAfter(zeroInterval, '2026-01-01'), null);
  assert.equal(computeNextOccurrenceAfter(badStart, '2026-01-01'), null);

  // Repli sûr sur byWeekdays: [] -> utilise le jour de semaine de startLocal (Lundi)
  const out = expandRecurrenceWindow({
    seriesRecords: [zeroInterval, negInterval, badStart, emptyWeekdays],
    windowStartIso: '2026-01-01',
    windowEndIso: '2026-01-20',
  });
  assert.deepEqual(
    out.occurrences.map((o) => [o.seriesRecordId, o.originDate]),
    [
      ['weekly-empty-days', '2026-01-05'],
      ['weekly-empty-days', '2026-01-12'],
      ['weekly-empty-days', '2026-01-19'],
    ]
  );

  // Fenêtre inversée (windowEndIso < windowStartIso) -> liste vide sans exception
  const reversed = expandRecurrenceWindow({
    seriesRecords: [emptyWeekdays],
    windowStartIso: '2026-06-10',
    windowEndIso: '2026-06-01',
  });
  assert.deepEqual(reversed, { occurrences: [], truncatedSeriesIds: [] });
});

test('Tests négatifs (2/3) : plafond anti-saturation B1 sur série quotidienne 10 ans (< 50 ms)', () => {
  const tenYearDaily = makeSeriesRecord({
    id: 'ser-10y',
    startLocal: '2026-01-01T08:00',
    facets: {
      recurrences: {
        rule: { frequency: 'daily', interval: 1 },
      },
    },
  });

  const t0 = performance.now();
  const outDefault = expandRecurrenceWindow({
    seriesRecords: [tenYearDaily],
    windowStartIso: '2026-01-01',
    windowEndIso: '2036-01-01',
  });
  const elapsedMs = performance.now() - t0;

  assert.equal(outDefault.occurrences.length, MAX_OCCURRENCES_PER_SERIES);
  assert.deepEqual(outDefault.truncatedSeriesIds, ['ser-10y']);
  assert.ok(elapsedMs < 50, `Expansion 10 ans trop lente : ${elapsedMs.toFixed(2)} ms`);

  // Plafond dur <= 1 000 même si un appelant demande 5 000
  const outCapped = expandRecurrenceWindow({
    seriesRecords: [tenYearDaily],
    windowStartIso: '2026-01-01',
    windowEndIso: '2036-01-01',
    maxOccurrencesPerSeries: 5_000,
  });
  assert.equal(outCapped.occurrences.length, HARD_MAX_OCCURRENCES_PER_SERIES);
  assert.deepEqual(outCapped.truncatedSeriesIds, ['ser-10y']);
});

test('Tests négatifs (3/3) : cycle ComputeWorkerClient immediate, respawn, AbortSignal et terminate()', async () => {
  const bridge = createWorkerBridge({ responseDelayMs: 15 });
  const series = makeSeriesRecord({
    id: 'ser-rpc',
    startLocal: '2026-05-01T09:00',
    facets: { recurrences: { rule: { frequency: 'daily', interval: 1 } } },
  });

  try {
    // 1. Terminaison immédiate (idlePolicy: 'immediate')
    const r1 = await bridge.client.expandRecurrences(
      {
        seriesRecords: [series],
        windowStartIso: '2026-05-01',
        windowEndIso: '2026-05-03',
      },
      { idlePolicy: 'immediate' }
    );
    assert.equal(r1.output.occurrences.length, 3);
    assert.equal(bridge.client.isRunning(), false);
    assert.equal(bridge.client.getSpawnCount(), 1);
    assert.equal(bridge.getTerminatedCount(), 1);

    // 2. Redémarrage transparent sur la requête suivante
    const r2 = await bridge.client.expandRecurrences(
      {
        seriesRecords: [series],
        windowStartIso: '2026-05-01',
        windowEndIso: '2026-05-02',
      },
      { idlePolicy: 'interactive' }
    );
    assert.equal(r2.output.occurrences.length, 2);
    assert.equal(bridge.client.isRunning(), true);
    assert.equal(bridge.client.getSpawnCount(), 2);

    // 3. Annulation AbortSignal en vol
    const ac = new AbortController();
    const abortedCall = bridge.client.expandRecurrences(
      {
        seriesRecords: [series],
        windowStartIso: '2026-05-01',
        windowEndIso: '2026-05-05',
      },
      { signal: ac.signal, idlePolicy: 'immediate' }
    );
    ac.abort();
    await assert.rejects(
      () => abortedCall,
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_ABORTED_CODE
    );
    assert.equal(bridge.client.getPendingCount(), 0);
    assert.equal(bridge.client.isRunning(), false);

    // 4. terminate() propre en vol sans timer orphelin
    const inFlight = bridge.client.expandRecurrences({
      seriesRecords: [series],
      windowStartIso: '2026-05-01',
      windowEndIso: '2026-05-05',
    });
    bridge.client.terminate();
    await assert.rejects(
      () => inFlight,
      (err: unknown) =>
        err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_TERMINATED_CODE
    );
    assert.equal(bridge.client.isRunning(), false);
    assert.equal(bridge.client.getPendingCount(), 0);
  } finally {
    bridge.client.dispose();
  }
});

test('Ancrage multi-dates partagé : start (défaut), due, end, custom:<key> & cohérence moteur/projection', async () => {
  const nowMs = new Date(2026, 4, 15, 10, 0, 0).getTime(); // 2026-05-15 local

  const multiDateBase = makeSeriesRecord({
    id: 'ser-multi',
    startLocal: '2026-05-01T08:00',
    dueLocal: '2026-05-05T18:00',
    endLocal: '2026-05-10T20:00',
    facets: {
      custom: { date_controle: '2026-05-20T09:15' },
      date_directe: '2026-05-25' as unknown as Record<string, never>,
    },
  });

  // Résolution unifiée et stricte des ancres (défaut 'start', zéro repli silencieux inter-champs)
  assert.equal(resolveRecurrenceAnchorIso(multiDateBase), '2026-05-01');
  assert.equal(resolveRecurrenceAnchorIso(multiDateBase, 'due'), '2026-05-05');
  assert.equal(resolveRecurrenceAnchorIso(multiDateBase, 'start'), '2026-05-01');
  assert.equal(resolveRecurrenceAnchorIso(multiDateBase, 'end'), '2026-05-10');
  assert.equal(resolveRecurrenceAnchorIso(multiDateBase, 'custom:date_controle'), '2026-05-20');
  assert.equal(resolveRecurrenceAnchorIso(multiDateBase, 'custom:date_directe'), '2026-05-25');
  assert.equal(resolveRecurrenceAnchorIso(multiDateBase, 'custom:inexistant'), null);

  // Zéro repli silencieux vers un autre champ quand le champ cible est vide
  assert.equal(
    resolveRecurrenceAnchorIso({ dueLocal: null, startLocal: null, endLocal: '2026-06-12' }),
    null
  );
  assert.equal(
    resolveRecurrenceAnchorIso({ dueLocal: null, startLocal: '2026-06-01', endLocal: '2026-06-12' }, 'due'),
    null
  );
  assert.equal(
    resolveRecurrenceAnchorIso({ dueLocal: null, startLocal: null, endLocal: '2026-06-12' }, 'end'),
    '2026-06-12'
  );
  assert.equal(
    resolveRecurrenceAnchorIso({ dueLocal: null, startLocal: null, endLocal: null, facets: {} }),
    null
  );

  // Parsing défensif dans extractRecurrenceRule
  const recEndRule = makeSeriesRecord({
    id: 'ser-anchor-end',
    startLocal: '2026-05-01',
    dueLocal: '2026-05-05',
    endLocal: '2026-05-10',
    facets: {
      recurrences: {
        rule: {
          frequency: 'monthly',
          interval: 1,
          anchor: 'end',
          endRule: { kind: 'count', maxOccurrences: 3 },
        },
      },
    },
  });
  const recStartRule = makeSeriesRecord({
    id: 'ser-anchor-start',
    startLocal: '2026-05-01',
    dueLocal: '2026-05-05',
    endLocal: '2026-05-10',
    facets: {
      recurrences: {
        rule: {
          frequency: 'monthly',
          interval: 1,
          anchor: 'start',
          endRule: { kind: 'count', maxOccurrences: 3 },
        },
      },
    },
  });
  const recCustomRule = makeSeriesRecord({
    id: 'ser-anchor-custom',
    startLocal: null,
    endLocal: null,
    dueLocal: '2026-05-25',
    facets: {
      custom: { date_controle: '2026-05-20T09:15' },
      recurrences: {
        rule: {
          frequency: 'monthly',
          interval: 1,
          anchor: 'custom:date_controle',
          endRule: { kind: 'count', maxOccurrences: 3 },
        },
      },
    },
  });
  const recCustomOnly = makeSeriesRecord({
    id: 'ser-anchor-custom-only',
    startLocal: null,
    endLocal: null,
    dueLocal: null,
    facets: {
      custom: { date_controle: '2026-05-20' },
      recurrences: {
        rule: {
          frequency: 'monthly',
          interval: 1,
          anchor: 'custom:date_controle',
          endRule: { kind: 'count', maxOccurrences: 3 },
        },
      },
    },
  });

  assert.equal(extractRecurrenceRule(recEndRule)?.anchor, 'end');
  assert.equal(extractRecurrenceRule(recStartRule)?.anchor, 'start');
  assert.equal(extractRecurrenceRule(recCustomRule)?.anchor, 'custom:date_controle');

  // Moteur : décalages proportionnels sur start, end et custom:date_controle
  const startEngine = expandRecurrenceWindow({
    seriesRecords: [recStartRule],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-12-31',
  });
  assert.deepEqual(
    startEngine.occurrences.map((o) => [o.originDate, o.startLocal, o.dueLocal, o.endLocal]),
    [
      ['2026-05-01', '2026-05-01', '2026-05-05', '2026-05-10'],
      ['2026-06-01', '2026-06-01', '2026-06-05', '2026-06-10'],
      ['2026-07-01', '2026-07-01', '2026-07-05', '2026-07-10'],
    ]
  );

  const endEngine = expandRecurrenceWindow({
    seriesRecords: [recEndRule],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-12-31',
  });
  assert.deepEqual(
    endEngine.occurrences.map((o) => [o.originDate, o.startLocal, o.dueLocal, o.endLocal]),
    [
      ['2026-05-10', '2026-05-01', '2026-05-05', '2026-05-10'],
      ['2026-06-10', '2026-06-01', '2026-06-05', '2026-06-10'],
      ['2026-07-10', '2026-07-01', '2026-07-05', '2026-07-10'],
    ]
  );

  const customEngine = expandRecurrenceWindow({
    seriesRecords: [recCustomRule],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-12-31',
  });
  assert.deepEqual(
    customEngine.occurrences.map((o) => [
      o.originDate,
      o.dueLocal,
      o.anchorCustomFieldKey,
      o.anchorCustomLocal,
    ]),
    [
      ['2026-05-20', '2026-05-25', 'date_controle', '2026-05-20T09:15'],
      ['2026-06-20', '2026-06-25', 'date_controle', '2026-06-20T09:15'],
      ['2026-07-20', '2026-07-25', 'date_controle', '2026-07-20T09:15'],
    ]
  );

  // Cohérence 100 % avec projectListRecordsWithRecurrences (y compris fiche sans dates natives)
  const shown = createDefaultViewFiltersState({ showRecurrences: true });
  const projected = await projectListRecordsWithRecurrences({
    items: [recStartRule, recEndRule, recCustomRule, recCustomOnly],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: shown,
    nowMs,
  });

  const virtualsOf = (seriesId: string) =>
    projected.records.filter(
      (r) =>
        projected.projectedOccurrences[r.id]?.isVirtualOccurrence &&
        projected.projectedOccurrences[r.id]?.seriesRecordId === seriesId
    );

  assert.deepEqual(
    virtualsOf('ser-anchor-start').map((r) => r.startLocal),
    ['2026-06-01', '2026-07-01']
  );
  assert.deepEqual(
    virtualsOf('ser-anchor-end').map((r) => r.endLocal),
    ['2026-06-10', '2026-07-10']
  );
  assert.deepEqual(
    virtualsOf('ser-anchor-custom').map((r) => [
      r.dueLocal,
      (r.facets.custom as Record<string, unknown>)?.date_controle,
    ]),
    [
      ['2026-06-25', '2026-06-20T09:15'],
      ['2026-07-25', '2026-07-20T09:15'],
    ]
  );
  assert.deepEqual(
    virtualsOf('ser-anchor-custom-only').map((r) => [
      r.startLocal,
      r.dueLocal,
      (r.facets.custom as Record<string, unknown>)?.date_controle,
    ]),
    [
      [null, null, '2026-06-20'],
      [null, null, '2026-07-20'],
    ]
  );
});

test('Projection passé + à venir, annuelle future (today+1j), plafond 5 ans (futur préservé) & dateRange prioritaire', async () => {
  const nowMs = new Date(2026, 4, 15, 10, 0, 0).getTime(); // 2026-05-15 local
  const shown = createDefaultViewFiltersState({ showRecurrences: true });

  // 1. Élément mensuel daté il y a 4 mois (sans fin) -> occurrences passées + présentes + à venir
  const pastMonthly = makeSeriesRecord({
    id: 'ser-past-4m',
    startLocal: null,
    endLocal: null,
    dueLocal: '2026-01-15',
    facets: {
      recurrences: { rule: { frequency: 'monthly', interval: 1, anchor: 'due', endRule: { kind: 'none' } } },
    },
  });
  const pastRes = await projectListRecordsWithRecurrences({
    items: [pastMonthly],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: shown,
    nowMs,
  });
  const pastVirtualDue = pastRes.records
    .filter((r) => pastRes.projectedOccurrences[r.id]?.isVirtualOccurrence)
    .map((r) => r.dueLocal);
  assert.equal(pastVirtualDue.includes('2026-02-15'), true, 'occurrence passée -3m attendue');
  assert.equal(pastVirtualDue.includes('2026-03-15'), true, 'occurrence passée -2m attendue');
  assert.equal(pastVirtualDue.includes('2026-04-15'), true, 'occurrence passée -1m attendue');
  assert.equal(pastVirtualDue.includes('2026-05-15'), true, 'occurrence du jour attendue');
  assert.equal(pastVirtualDue.includes('2026-06-15'), true, 'occurrence future +1m attendue');
  assert.equal(pastVirtualDue.includes('2027-05-15'), true, 'horizon +12m attendu');

  // 2. Élément annuel avec échéance today + 1 j -> au moins 3 occurrences virtuelles projetées
  const yearlyTomorrow = makeSeriesRecord({
    id: 'ser-yearly-t1',
    startLocal: null,
    endLocal: null,
    dueLocal: '2026-05-16',
    facets: {
      recurrences: { rule: { frequency: 'yearly', interval: 1, anchor: 'due', endRule: { kind: 'none' } } },
    },
  });
  const yearlyRes = await projectListRecordsWithRecurrences({
    items: [yearlyTomorrow],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: shown,
    nowMs,
  });
  const yearlyVirtualDates = yearlyRes.records
    .filter((r) => yearlyRes.projectedOccurrences[r.id]?.isVirtualOccurrence)
    .map((r) => r.dueLocal);
  assert.ok(yearlyVirtualDates.length >= 3, `>= 3 virtuelles attendues, reçu ${yearlyVirtualDates.length}`);
  assert.deepEqual(yearlyVirtualDates.slice(0, 3), ['2027-05-16', '2028-05-16', '2029-05-16']);

  // 3. Cas négatifs : règle sans aucune date -> 0 occurrence, 0 crash
  const undated = makeSeriesRecord({
    id: 'ser-no-date-proj',
    startLocal: null,
    endLocal: null,
    dueLocal: null,
    facets: {
      recurrences: { rule: { frequency: 'monthly', interval: 1 } },
    },
  });
  const undatedRes = await projectListRecordsWithRecurrences({
    items: [undated],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: shown,
    nowMs,
  });
  assert.equal(undatedRes.records.length, 1);
  assert.equal(Object.keys(undatedRes.projectedOccurrences).length, 0);

  // 4. Cas négatif : série quotidienne démarrée il y a 5 ans -> plafonnée à 400 en conservant le futur
  const fiveYearsDaily = makeSeriesRecord({
    id: 'ser-daily-5y',
    startLocal: null,
    endLocal: null,
    dueLocal: '2021-05-15',
    facets: {
      recurrences: { rule: { frequency: 'daily', interval: 1, anchor: 'due', endRule: { kind: 'none' } } },
    },
  });
  const engine5y = expandRecurrenceWindow({
    seriesRecords: [fiveYearsDaily],
    windowStartIso: '2021-05-15',
    windowEndIso: '2027-05-15',
  });
  assert.equal(engine5y.occurrences.length, MAX_OCCURRENCES_PER_SERIES);
  assert.deepEqual(engine5y.truncatedSeriesIds, ['ser-daily-5y']);
  assert.equal(engine5y.occurrences.some((o) => o.originDate === '2026-05-15'), true);
  assert.equal(engine5y.occurrences[engine5y.occurrences.length - 1].originDate, '2027-05-15');

  const proj5y = await projectListRecordsWithRecurrences({
    items: [fiveYearsDaily],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: shown,
    nowMs,
  });
  const proj5yVirtuals = proj5y.records.filter(
    (r) => proj5y.projectedOccurrences[r.id]?.isVirtualOccurrence
  );
  assert.equal(proj5yVirtuals.length, MAX_OCCURRENCES_PER_SERIES);
  assert.equal(proj5yVirtuals.some((r) => r.dueLocal === '2026-05-15'), true);
  assert.equal(proj5yVirtuals.some((r) => r.dueLocal === '2027-05-15'), true);

  // 5. Cas négatif : filtre dateRange explicite strictement prioritaire sur le passé/futur
  const explicitRangeFilters = createDefaultViewFiltersState({
    showRecurrences: true,
    dateRange: { fromIso: '2026-04-01', toIso: '2026-06-30' },
  });
  const rangedRes = await projectListRecordsWithRecurrences({
    items: [pastMonthly],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: explicitRangeFilters,
    nowMs,
  });
  assert.deepEqual(
    rangedRes.records.map((r) => r.dueLocal),
    ['2026-04-15', '2026-05-15', '2026-06-15']
  );
});

test('carnetPrimaryDateField prioritaire sur rule.anchor (Pass-Through conservé) et défaut start', () => {
  const series = makeSeriesRecord({
    id: 'ser-carnet-override',
    startLocal: '2026-05-01',
    dueLocal: '2026-05-05',
    endLocal: '2026-05-10',
    facets: {
      custom: { date_visite: '2026-05-20' },
      recurrences: {
        rule: {
          frequency: 'monthly',
          interval: 1,
          anchor: 'due',
          endRule: { kind: 'count', maxOccurrences: 3 },
        },
      },
    },
  });

  // Pass-Through : rule.anchor reste intact à l'extraction
  assert.equal(extractRecurrenceRule(series)?.anchor, 'due');

  // Override vers 'end' via carnetPrimaryDateField
  const byEnd = expandRecurrenceWindow({
    seriesRecords: [series],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-08-31',
    carnetPrimaryDateField: 'end',
  });
  assert.deepEqual(
    byEnd.occurrences.map((o) => o.originDate),
    ['2026-05-10', '2026-06-10', '2026-07-10']
  );
  assert.equal(
    computeNextOccurrenceAfter(series, '2026-05-10', 0, 'end')?.originDate,
    '2026-06-10'
  );

  // Override vers 'custom:date_visite' via carnetPrimaryDateField
  const byCustom = expandRecurrenceWindow({
    seriesRecords: [series],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-08-31',
    carnetPrimaryDateField: 'custom:date_visite',
  });
  assert.deepEqual(
    byCustom.occurrences.map((o) => [o.originDate, o.anchorCustomFieldKey, o.anchorCustomLocal]),
    [
      ['2026-05-20', 'date_visite', '2026-05-20'],
      ['2026-06-20', 'date_visite', '2026-06-20'],
      ['2026-07-20', 'date_visite', '2026-07-20'],
    ]
  );
  assert.equal(
    computeNextOccurrenceAfter(series, '2026-05-20', 0, 'custom:date_visite')?.anchorCustomLocal,
    '2026-06-20'
  );

  // Défaut 'start' si ni carnetPrimaryDateField ni rule.anchor ne sont définis
  const noAnchorSeries = makeSeriesRecord({
    id: 'ser-no-anchor',
    startLocal: '2026-05-01',
    dueLocal: '2026-05-05',
    endLocal: '2026-05-10',
    facets: {
      recurrences: {
        rule: {
          frequency: 'monthly',
          interval: 1,
          endRule: { kind: 'count', maxOccurrences: 2 },
        },
      },
    },
  });
  const defaultOut = expandRecurrenceWindow({
    seriesRecords: [noAnchorSeries],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-07-31',
  });
  assert.deepEqual(
    defaultOut.occurrences.map((o) => o.originDate),
    ['2026-05-01', '2026-06-01']
  );
});

test('Garde stricte maître inactif (enabled: true ignoré si statusCode !== active ou archivé/corbeille/supprimé)', () => {
  const baseRule = { enabled: true, rule: { frequency: 'daily' as const, interval: 1 } };
  const inactiveCases: CanonicalRecord[] = [
    makeSeriesRecord({ id: 'inact-termine', statusCode: 'termine', facets: { recurrences: baseRule } }),
    makeSeriesRecord({ id: 'inact-archivable', statusCode: 'archivable', facets: { recurrences: baseRule } }),
    makeSeriesRecord({ id: 'inact-supprime', statusCode: 'supprime', facets: { recurrences: baseRule } }),
    makeSeriesRecord({ id: 'inact-archived', statusCode: 'active', archivedAtMs: 1_767_225_900_000, facets: { recurrences: baseRule } }),
    makeSeriesRecord({ id: 'inact-trashed', statusCode: 'active', trashedAtMs: 1_767_225_900_000, facets: { recurrences: baseRule } }),
    makeSeriesRecord({ id: 'inact-deleted', statusCode: 'active', deletedAt: '1767225900000-0001-dev1', facets: { recurrences: baseRule } }),
  ];
  const out = expandRecurrenceWindow({ seriesRecords: inactiveCases, windowStartIso: '2026-01-01', windowEndIso: '2026-01-31' });
  assert.equal(out.occurrences.length, 0);
  assert.equal(out.truncatedSeriesIds.length, 0);
  for (const rec of inactiveCases) {
    assert.equal(computeNextOccurrenceAfter(rec, '2026-01-01'), null);
    assert.equal(computeNextActiveOccurrenceIso(rec, '2026-01-01'), null);
  }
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

test('Option 1B — statuts ouverts éligibles, D_0 occurrencesPerDay > 1, daily + businessDaysOnly + count', async () => {
  const nowMs = Date.UTC(2026, 4, 1, 10, 0, 0); // Vendredi 2026-05-01
  const showAllFilters = createDefaultViewFiltersState({ showRecurrences: true });

  // 1. Statuts ouverts (nouveau, en_attente, bloque, reporte) projettent leurs virtuelles ; clos bloqués
  for (const openStatus of ['nouveau', 'en_attente', 'bloque', 'reporte'] as const) {
    const rec = makeSeriesRecord({
      id: `ser-open-${openStatus}`,
      statusCode: openStatus,
      dueLocal: '2026-05-01',
      startLocal: null,
      facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1, anchor: 'due', endRule: { kind: 'count', maxOccurrences: 3 } } } },
    });
    const res = await projectListRecordsWithRecurrences({
      items: [rec],
      materializedOriginKeys: new Set(),
      enabledModules: ['recurrences'],
      includeTrashed: false,
      filters: showAllFilters,
      nowMs,
    });
    assert.deepEqual(
      res.records.map((r) => r.dueLocal),
      ['2026-05-01', '2026-05-08', '2026-05-15'],
      `Statut ouvert ${openStatus} doit projeter ses occurrences virtuelles`
    );
  }

  for (const closedStatus of ['termine', 'archivable', 'supprime'] as const) {
    const rec = makeSeriesRecord({
      id: `ser-closed-${closedStatus}`,
      statusCode: closedStatus,
      dueLocal: '2026-05-01',
      startLocal: null,
      facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1, anchor: 'due', endRule: { kind: 'count', maxOccurrences: 3 } } } },
    });
    const res = await projectListRecordsWithRecurrences({
      items: [rec],
      materializedOriginKeys: new Set(),
      enabledModules: ['recurrences'],
      includeTrashed: false,
      filters: showAllFilters,
      nowMs,
    });
    assert.equal(res.records.length, 1, `Statut clos ${closedStatus} ne doit projeter aucune virtuelle`);
  }

  // 2. occurrencesPerDay: 3 -> projette les créneaux supplémentaires (occIdx 1 et 2) sur D_0 sans dupliquer occIdx 0
  const multiDay = makeSeriesRecord({
    id: 'ser-multi-d0',
    dueLocal: '2026-05-01',
    startLocal: null,
    facets: {
      recurrences: {
        enabled: true,
        rule: { frequency: 'daily', interval: 1, anchor: 'due', occurrencesPerDay: 3, endRule: { kind: 'count', maxOccurrences: 5 } },
      },
    },
  });
  const multiRes = await projectListRecordsWithRecurrences({
    items: [multiDay],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: showAllFilters,
    nowMs,
  });
  assert.deepEqual(
    multiRes.records.map((r) => `${r.dueLocal}:${r.id}`),
    [
      '2026-05-01:ser-multi-d0',
      '2026-05-01:ser-multi-d0|2026-05-01|1',
      '2026-05-01:ser-multi-d0|2026-05-01|2',
      '2026-05-02:ser-multi-d0|2026-05-02|0',
      '2026-05-02:ser-multi-d0|2026-05-02|1',
    ]
  );

  // 3. daily + businessDaysOnly + count = 2 à partir d'un vendredi : week-end sauté sans consommer le quota
  const friBiz = makeSeriesRecord({
    id: 'ser-fri-biz-count',
    startLocal: '2026-05-01',
    dueLocal: null,
    endLocal: null,
    facets: {
      recurrences: {
        enabled: true,
        rule: { frequency: 'daily', interval: 1, businessDaysOnly: true, endRule: { kind: 'count', maxOccurrences: 2 } },
      },
    },
  });
  const friExp = expandRecurrenceWindow({
    seriesRecords: [friBiz],
    windowStartIso: '2026-05-01',
    windowEndIso: '2026-05-10',
  });
  assert.deepEqual(
    friExp.occurrences.map((o) => `${o.originDate}#${o.occIdx}`),
    ['2026-05-01#0', '2026-05-04#1']
  );
  const nextAfterFri = computeNextOccurrenceAfter(friBiz, '2026-05-01', 0);
  assert.equal(nextAfterFri?.originDate, '2026-05-04');
  assert.equal(nextAfterFri?.occIdx, 1);
  assert.equal(computeNextOccurrenceAfter(friBiz, '2026-05-04', 1), null);
});



