/**
 * @file src/__tests__/briquePlanificationCapacite.test.ts
 * @description Tests unitaires, de couture réelle SQLite (`NodeSqliteTestDriver` + `CommandBus`)
 *   et les 3 catégories de tests négatifs obligatoires pour la Brique A `planification-capacite`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { SystemStatusCode } from '../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { shiftLocalIso } from '../compute/dateTimeMath.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import { createDataDictionary } from '../i18n/dataDictionary.ts';
import { i18n } from '../i18n/i18n.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createUndoStack } from '../kernel/undoStack.ts';
import { createUserContext } from '../kernel/userContext.ts';
import planifDefault, {
  MAX_CAPACITY_SEARCH_DAYS,
  computeDayCapacityLoad,
  createDefaultCapacityPlannerConfig,
  executeAutoReportOverdueBatch,
  findNextWorkingDayIso,
  formatLocalDateIso,
  isWorkingDayIso,
  normalizeCapacityPlannerConfig,
  planAutoReportOverdueRecords,
  planificationCapaciteBriquePlugin,
  renderCapacityCallout,
  type CapacityPlannerConfig,
} from '../briques/planification-capacite/index.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function toWorkerDriver(baseDriver: NodeSqliteTestDriver): DataWorkerDriverLike {
  return {
    exec: (sql, params) => baseDriver.exec(sql, params),
    query: (sql, params) => baseDriver.query(sql, params),
    queryOne: (sql, params) => baseDriver.queryOne(sql, params),
    transaction: (fn) => baseDriver.transaction(fn),
    getUserVersion: () => baseDriver.getUserVersion(),
    setUserVersion: (v) => baseDriver.setUserVersion(v),
    quickCheck: () => baseDriver.quickCheck(),
    close: () => {},
    writePreMigrationSnapshot: async () => 'cami_pre_migration_v0.sqlite',
    restorePreMigrationSnapshot: async () => true,
  };
}

async function createRealIntegrationEnv() {
  const baseDriver = createNodeSqliteTestDriver();
  let clock = 1_766_100_000_000;
  const nextNow = (): number => {
    clock += 10;
    return clock;
  };
  let portRef: WorkerPortLike | null = null;
  let terminated = false;

  const controller = createDataWorkerController({
    openDriver: async () => toWorkerDriver(baseDriver),
    postMessage: (msg) => {
      if (terminated) return;
      const cloned = structuredClone(msg);
      queueMicrotask(() => {
        if (!terminated) portRef?.onmessage?.({ data: cloned });
      });
    },
    now: nextNow,
  });

  const client = createDataWorkerClient({
    timeoutMs: 5_000,
    workerFactory: () => {
      portRef = {
        onmessage: null,
        onerror: null,
        onmessageerror: null,
        postMessage(rawReq) {
          if (terminated) return;
          const clonedReq = structuredClone(rawReq) as DataWorkerRequest;
          queueMicrotask(() => {
            void (async () => {
              if (terminated) return;
              const rawResp = await controller.handleRequest(clonedReq);
              if (terminated) return;
              portRef?.onmessage?.({ data: structuredClone(rawResp) });
            })();
          });
        },
        terminate() {
          terminated = true;
        },
      };
      return portRef;
    },
  });

  await client.init();
  const userContext = createUserContext();
  const entitlementGate = createEntitlementGate();
  const undoStack = createUndoStack();
  const bus = createCommandBus({
    dataPort: client,
    userContext,
    entitlementGate,
    undoStack,
    now: nextNow,
  });

  const cleanup = (): void => {
    client.terminate();
    baseDriver.close();
  };

  return { client, bus, baseDriver, cleanup };
}

function makeSpace(
  overrides: Partial<CanonicalSpace> & Pick<CanonicalSpace, 'id' | 'kind' | 'name'>
): CanonicalSpace {
  return {
    templateId: '01-carnet-echeances',
    payload: {},
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
    ...overrides,
  };
}

function makeRecord(
  overrides: Partial<CanonicalRecord> & Pick<CanonicalRecord, 'id' | 'title'>
): CanonicalRecord {
  return {
    ownerCarnetId: 'carnet-default',
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    timeMode: 'floating',
    startLocal: null,
    endLocal: null,
    startTz: 'Europe/Paris',
    endTz: 'Europe/Paris',
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'active' as SystemStatusCode,
    priorityCode: 'normale',
    facets: {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_766_100_000_000,
    updatedAtMs: 1_766_100_000_000,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...overrides,
  };
}

function countOf(items: ArrayLike<unknown>): number {
  return items.length;
}

test('Contrat BriquePlugin, DataDictionary et calculs purs DST/minutes de planification-capacite', () => {
  assert.equal(planifDefault, planificationCapaciteBriquePlugin);
  assert.equal(planificationCapaciteBriquePlugin.id, 'planification-capacite');
  assert.equal(planificationCapaciteBriquePlugin.briqueId, 'planification-capacite');
  assert.equal(planificationCapaciteBriquePlugin.labelKey, 'brique.planification_capacite.label');
  assert.equal(planificationCapaciteBriquePlugin.alwaysActive, false);
  assert.equal(planificationCapaciteBriquePlugin.allowMultipleInstances, false);
  assert.equal(planificationCapaciteBriquePlugin.requiredCapability, 'brique:planification-capacite');
  assert.equal(MAX_CAPACITY_SEARCH_DAYS, 365);

  const dict = createDataDictionary(i18n);
  dict.registerEntries(planificationCapaciteBriquePlugin.getDictionaryEntries('c-1'));
  const entries = dict.listEntries({ carnetId: 'c-1', enabledBriqueIds: ['planification-capacite'] });
  assert.ok(entries.some((e) => e.fieldId === 'planification-capacite.config'));

  const cfg: CapacityPlannerConfig = {
    workingDays: [1, 2, 3, 4, 5],
    nonWorkingDates: ['2026-12-21'],
    maxItemsPerDay: 2,
    maxMinutesPerDay: 60,
    autoReportOverdueToToday: true,
    auto_report_respecter_capacite_jour: true,
  };

  assert.equal(isWorkingDayIso('2026-12-18', cfg), true);
  assert.equal(isWorkingDayIso('2026-12-19', cfg), false);
  assert.equal(isWorkingDayIso('2026-12-20', cfg), false);
  assert.equal(isWorkingDayIso('2026-12-21', cfg), false);
  assert.equal(findNextWorkingDayIso('2026-12-19', cfg), '2026-12-22');

  const rec = makeRecord({
    id: 'r-dur',
    title: 'Avec durée',
    dueLocal: '2026-12-18T14:30',
    facets: { durees: { plannedMinutes: 45 } },
  });
  const load = computeDayCapacityLoad('2026-12-18', [rec], cfg);
  assert.equal(load.itemCount, 1);
  assert.equal(load.totalMinutes, 45);
  assert.equal(load.remainingItems, 1);
  assert.equal(load.remainingMinutes, 15);
  assert.equal(load.isOverCapacity, false);
  assert.equal(load.isNonWorkingDay, false);

  const loadExcluded = computeDayCapacityLoad('2026-12-18', [rec], cfg, 'r-dur');
  assert.equal(loadExcluded.itemCount, 0);
  assert.equal(loadExcluded.totalMinutes, 0);
});

test('Couture réelle sans mock : SQLite + CommandBatch atomique, 1 seul Undo et Redo, respect/non-respect capacité', async () => {
  const env = await createRealIntegrationEnv();
  try {
    const carnetId = generateUuidV7();
    // Vendredi 2026-12-18 (prochain jour ouvré après week-end = lundi 2026-12-21)
    const todayIso = '2026-12-18';
    const respectConfig: CapacityPlannerConfig = {
      workingDays: [1, 2, 3, 4, 5],
      nonWorkingDates: [],
      maxItemsPerDay: 2,
      maxMinutesPerDay: null,
      autoReportOverdueToToday: true,
      auto_report_respecter_capacite_jour: true,
    };

    const carnetSpace = makeSpace({
      id: carnetId,
      kind: 'carnet',
      name: 'Carnet Capacité',
      payload: {
        enabledModules: ['planification-capacite'],
        briqueConfigs: {
          'planification-capacite': {
            workingDays: [...respectConfig.workingDays],
            nonWorkingDates: [],
            maxItemsPerDay: 2,
            maxMinutesPerDay: null,
            autoReportOverdueToToday: true,
            auto_report_respecter_capacite_jour: true,
          },
        },
      },
    });
    assert.equal((await env.bus.dispatch({ kind: 'space.upsert', space: carnetSpace })).ok, true);

    const overdue1Id = generateUuidV7();
    const overdue2Id = generateUuidV7();
    const overdue3Id = generateUuidV7();
    const doneOverdueId = generateUuidV7();
    const todayExistingId = generateUuidV7();

    const initialRecords: CanonicalRecord[] = [
      makeRecord({
        id: overdue1Id,
        ownerCarnetId: carnetId,
        title: 'Échu 1',
        rankKey: 'a1',
        dueLocal: '2026-12-15T09:15',
      }),
      makeRecord({
        id: overdue2Id,
        ownerCarnetId: carnetId,
        title: 'Échu 2',
        rankKey: 'a2',
        dueLocal: '2026-12-16T10:30',
      }),
      makeRecord({
        id: overdue3Id,
        ownerCarnetId: carnetId,
        title: 'Échu 3',
        rankKey: 'a3',
        dueLocal: '2026-12-17T14:45',
      }),
      makeRecord({
        id: doneOverdueId,
        ownerCarnetId: carnetId,
        title: 'Échu terminé',
        rankKey: 'a4',
        statusCode: 'termine',
        dueLocal: '2026-12-14T08:00',
      }),
      makeRecord({
        id: todayExistingId,
        ownerCarnetId: carnetId,
        title: 'Déjà aujourd hui',
        rankKey: 'a5',
        dueLocal: '2026-12-18T11:00',
      }),
    ];

    for (const rec of initialRecords) {
      const res = await env.bus.dispatch({
        kind: 'record.create',
        record: rec,
        targetCarnetId: carnetId,
      });
      assert.equal(res.ok, true);
    }

    const undoCountBefore = env.bus.getUndoSnapshot(carnetId).undoCount;
    const respectPlan = planAutoReportOverdueRecords(initialRecords, todayIso, respectConfig);
    assert.equal(respectPlan.warningCode, null);
    assert.equal(respectPlan.unplacedIds.length, 0);
    assert.equal(respectPlan.moves.length, 3);
    assert.equal(respectPlan.moves.some((m) => m.recordId === doneOverdueId), false);

    const execRes = await executeAutoReportOverdueBatch(env.bus, carnetId, respectPlan);
    assert.equal(execRes.ok, true);
    assert.equal(env.bus.getUndoSnapshot(carnetId).undoCount, undoCountBefore + 1);

    const after1 = (await env.client.getRecord(overdue1Id)).record!;
    const after2 = (await env.client.getRecord(overdue2Id)).record!;
    const after3 = (await env.client.getRecord(overdue3Id)).record!;
    const afterDone = (await env.client.getRecord(doneOverdueId)).record!;

    assert.equal(after1.dueLocal, '2026-12-18T09:15');
    assert.equal(after2.dueLocal, '2026-12-21T10:30');
    assert.equal(after3.dueLocal, '2026-12-21T14:45');
    assert.equal(afterDone.dueLocal, '2026-12-14T08:00');
    assert.ok(after1.dueUtcMs !== null && after2.dueUtcMs !== null && after3.dueUtcMs !== null);

    // 1 seul Undo restaure exactement les 3 dates d'origine
    const undoRes = await env.bus.undo(carnetId);
    assert.equal(undoRes.ok, true);
    assert.equal((await env.client.getRecord(overdue1Id)).record!.dueLocal, '2026-12-15T09:15');
    assert.equal((await env.client.getRecord(overdue2Id)).record!.dueLocal, '2026-12-16T10:30');
    assert.equal((await env.client.getRecord(overdue3Id)).record!.dueLocal, '2026-12-17T14:45');

    // Redo ré-applique les 3 déplacements d'un bloc
    const redoRes = await env.bus.redo(carnetId);
    assert.equal(redoRes.ok, true);
    assert.equal((await env.client.getRecord(overdue1Id)).record!.dueLocal, '2026-12-18T09:15');
    assert.equal((await env.client.getRecord(overdue2Id)).record!.dueLocal, '2026-12-21T10:30');
    assert.equal((await env.client.getRecord(overdue3Id)).record!.dueLocal, '2026-12-21T14:45');

    // Revenir à S0 et vérifier le mode auto_report_respecter_capacite_jour: false
    assert.equal((await env.bus.undo(carnetId)).ok, true);
    const ignoreCapConfig: CapacityPlannerConfig = {
      ...respectConfig,
      auto_report_respecter_capacite_jour: false,
    };
    const ignorePlan = planAutoReportOverdueRecords(initialRecords, todayIso, ignoreCapConfig);
    assert.equal(ignorePlan.moves.length, 3);
    assert.equal((await executeAutoReportOverdueBatch(env.bus, carnetId, ignorePlan)).ok, true);
    assert.equal((await env.client.getRecord(overdue1Id)).record!.dueLocal, '2026-12-18T09:15');
    assert.equal((await env.client.getRecord(overdue2Id)).record!.dueLocal, '2026-12-18T10:30');
    assert.equal((await env.client.getRecord(overdue3Id)).record!.dueLocal, '2026-12-18T14:45');
  } finally {
    env.cleanup();
  }
});

test('Test négatif (1) : plan vide n écrit rien dans la pile Undo et Undo restaure S0', async () => {
  const env = await createRealIntegrationEnv();
  try {
    const carnetId = generateUuidV7();
    await env.bus.dispatch({
      kind: 'space.upsert',
      space: makeSpace({ id: carnetId, kind: 'carnet', name: 'Vide Undo' }),
    });
    const before = env.bus.getUndoSnapshot(carnetId);
    const emptyPlan = planAutoReportOverdueRecords([], '2026-12-18', createDefaultCapacityPlannerConfig());
    assert.equal(emptyPlan.moves.length, 0);

    const execEmpty = await executeAutoReportOverdueBatch(env.bus, carnetId, emptyPlan);
    assert.equal(execEmpty.ok, true);
    assert.equal(execEmpty.affectedIds.length, 0);

    const after = env.bus.getUndoSnapshot(carnetId);
    assert.equal(after.undoCount, before.undoCount);
    assert.equal(after.canUndo, false);
  } finally {
    env.cleanup();
  }
});

test('Test négatif (2) : entrées invalides et bornage B1 (365 j, workingDays vide, maxItemsPerDay <= 0)', () => {
  const rec = makeRecord({ id: 'r-b1', title: 'B1', dueLocal: '2026-12-10T09:00' });

  const noDaysCfg: CapacityPlannerConfig = {
    workingDays: [],
    nonWorkingDates: [],
    maxItemsPerDay: 5,
    maxMinutesPerDay: null,
    autoReportOverdueToToday: true,
    auto_report_respecter_capacite_jour: true,
  };
  const startNoDays = Date.now();
  const planNoDays = planAutoReportOverdueRecords([rec], '2026-12-18', noDaysCfg);
  assert.ok(Date.now() - startNoDays < 50);
  assert.equal(planNoDays.moves.length, 0);
  assert.deepEqual(planNoDays.unplacedIds, ['r-b1']);
  assert.equal(planNoDays.warningCode, 'NO_WORKING_DAYS');
  assert.equal(findNextWorkingDayIso('2026-12-18', noDaysCfg), null);

  // Tous les jours bloqués sur > 365 j -> borné strictement à MAX_CAPACITY_SEARCH_DAYS
  const blockedDates: string[] = [];
  for (let i = 0; i < 380; i += 1) {
    const d = shiftLocalIso('2026-12-18', { deltaDays: i });
    if (d) blockedDates.push(d);
  }
  const allBlockedCfg: CapacityPlannerConfig = {
    workingDays: [1, 2, 3, 4, 5, 6, 7],
    nonWorkingDates: blockedDates,
    maxItemsPerDay: 5,
    maxMinutesPerDay: null,
    autoReportOverdueToToday: true,
    auto_report_respecter_capacite_jour: true,
  };
  const startBlocked = Date.now();
  assert.equal(findNextWorkingDayIso('2026-12-18', allBlockedCfg, 9999), null);
  const planBlocked = planAutoReportOverdueRecords([rec], '2026-12-18', allBlockedCfg);
  assert.ok(Date.now() - startBlocked < 50);
  assert.equal(planBlocked.moves.length, 0);
  assert.deepEqual(planBlocked.unplacedIds, ['r-b1']);
  assert.equal(planBlocked.warningCode, 'CAPACITY_SEARCH_EXHAUSTED');

  // Normalisation défensive des capacités invalides
  const normZero = normalizeCapacityPlannerConfig({ maxItemsPerDay: 0, maxMinutesPerDay: 5 });
  assert.equal(normZero.maxItemsPerDay, 1);
  assert.equal(normZero.maxMinutesPerDay, 15);

  const normNeg = normalizeCapacityPlannerConfig({ maxItemsPerDay: -3, maxMinutesPerDay: -10 });
  assert.equal(normNeg.maxItemsPerDay, 1);
  assert.equal(normNeg.maxMinutesPerDay, 15);
});

test('Test négatif (3) : cycle mount -> update -> unmount -> remount -> unmount et readOnly sans bouton', async () => {
  const harness = installDomHarness();
  const env = await createRealIntegrationEnv();
  try {
    const carnetId = generateUuidV7();
    const space = makeSpace({
      id: carnetId,
      kind: 'carnet',
      name: 'Cycle DOM',
      payload: {
        enabledModules: ['planification-capacite'],
        briqueConfigs: {
          'planification-capacite': {
            workingDays: [1, 2, 3, 4, 5],
            nonWorkingDates: [],
            maxItemsPerDay: 1,
            maxMinutesPerDay: null,
            autoReportOverdueToToday: true,
            auto_report_respecter_capacite_jour: true,
          },
        },
      },
    });
    await env.bus.dispatch({ kind: 'space.upsert', space });
    const overdue = makeRecord({
      id: generateUuidV7(),
      ownerCarnetId: carnetId,
      title: 'Échu DOM',
      dueLocal: '2026-12-16T08:00',
    });
    await env.bus.dispatch({ kind: 'record.create', record: overdue, targetCarnetId: carnetId });

    const container = harness.document.createElement('div');
    let appliedCount = 0;

    // 1. Mount actif avec bouton de report
    planificationCapaciteBriquePlugin.mount({
      container: container as unknown as HTMLElement,
      carnetId,
      space,
      enabledModules: ['planification-capacite'],
      readOnly: false,
      todayIso: '2026-12-18',
      records: [overdue],
      commandBus: env.bus,
      doc: harness.document as unknown as Document,
      onAutoReportApplied: () => {
        appliedCount += 1;
      },
    });
    assert.ok(container.querySelector('.cami-callout-explain') !== null);
    const btn = container.querySelector('button.cami-capacity-report-btn');
    assert.ok(btn !== null);

    // 2. Render callout états non ouvré et dépassement
    const calloutBox = harness.document.createElement('div');
    renderCapacityCallout(
      calloutBox as unknown as HTMLElement,
      computeDayCapacityLoad('2026-12-19', [], createDefaultCapacityPlannerConfig()),
      i18n,
      harness.document as unknown as Document
    );
    assert.equal(
      calloutBox.querySelector('.cami-callout-explain')?.getAttribute('data-capacity-state'),
      'non_working'
    );

    renderCapacityCallout(
      calloutBox as unknown as HTMLElement,
      computeDayCapacityLoad(
        '2026-12-18',
        [
          makeRecord({ id: 'a', title: 'A', dueLocal: '2026-12-18' }),
          makeRecord({ id: 'b', title: 'B', dueLocal: '2026-12-18' }),
        ],
        { ...createDefaultCapacityPlannerConfig(), maxItemsPerDay: 1 }
      ),
      i18n,
      harness.document as unknown as Document
    );
    assert.equal(
      calloutBox.querySelector('.cami-callout-explain')?.getAttribute('data-capacity-state'),
      'over_capacity'
    );

    // 3. Unmount -> 0 nœud résiduel et écouteur détaché
    planificationCapaciteBriquePlugin.unmount();
    assert.equal(countOf(container.children), 0);
    btn!.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(appliedCount, 0);

    // 4. Re-mount en readOnly -> zéro bouton de report
    planificationCapaciteBriquePlugin.mount({
      container: container as unknown as HTMLElement,
      carnetId,
      space,
      enabledModules: ['planification-capacite'],
      readOnly: true,
      todayIso: '2026-12-18',
      records: [overdue],
      commandBus: env.bus,
      doc: harness.document as unknown as Document,
    });
    assert.ok(container.querySelector('.cami-callout-explain') !== null);
    assert.equal(countOf(container.querySelectorAll('button')), 0);
    assert.equal(countOf(container.querySelectorAll('input')), 0);

    // 5. Unmount final -> 0 nœud résiduel
    planificationCapaciteBriquePlugin.unmount();
    assert.equal(countOf(container.children), 0);
  } finally {
    planificationCapaciteBriquePlugin.unmount();
    env.cleanup();
    harness.cleanup();
  }
});

test('P1.5 & P1.2 — formatLocalDateIso utilise la date locale et 2 montages simultanés sont isolés', () => {
  const harness = installDomHarness();
  try {
    // P1.5 : formatLocalDateIso formate YYYY-MM-DD en horaire local (sans décalage toISOString UTC)
    const localMidnight = new Date(2026, 6, 15, 0, 30, 0).getTime();
    assert.equal(formatLocalDateIso(localMidnight), '2026-07-15');
    const localLateNight = new Date(2026, 11, 31, 23, 45, 0).getTime();
    assert.equal(formatLocalDateIso(localLateNight), '2026-12-31');

    // P1.2 : 2 conteneurs montés simultanément -> unmount(boxA) préserve boxB
    const doc = harness.document as unknown as Document;
    const space = makeSpace({ id: 'c-cap-2', kind: 'carnet', name: 'Cap2' });
    const boxA = harness.document.createElement('div');
    const boxB = harness.document.createElement('div');
    planificationCapaciteBriquePlugin.mount({
      container: boxA as unknown as HTMLElement,
      carnetId: 'c-cap-2',
      space,
      enabledModules: ['planification-capacite'],
      readOnly: true,
      todayIso: '2026-12-18',
      records: [],
      doc,
    });
    planificationCapaciteBriquePlugin.mount({
      container: boxB as unknown as HTMLElement,
      carnetId: 'c-cap-2',
      space,
      enabledModules: ['planification-capacite'],
      readOnly: true,
      todayIso: '2026-12-18',
      records: [makeRecord({ id: 'r1', title: 'R1', dueLocal: '2026-12-18' })],
      doc,
    });
    assert.ok(boxA.querySelector('.cami-callout-explain') !== null);
    assert.ok(boxB.querySelector('.cami-callout-explain') !== null);

    planificationCapaciteBriquePlugin.unmount(boxA as unknown as HTMLElement);
    assert.equal(boxA.children.length, 0);
    assert.ok(boxB.querySelector('.cami-callout-explain') !== null, 'boxB doit rester monté');
    planificationCapaciteBriquePlugin.unmount(boxB as unknown as HTMLElement);
    assert.equal(boxB.children.length, 0);
  } finally {
    planificationCapaciteBriquePlugin.unmount();
    harness.cleanup();
  }
});
