/**
 * @file src/__tests__/briquePlanificationCapacite.test.ts
 * @description Tests unitaires, de couture réelle SQLite (`NodeSqliteTestDriver` + `CommandBus`)
 *   et négatifs pour la Brique A `planification-capacite` (`Q15`, `Q16`, `C3-10`, `C4-13`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { BusinessDaysConfig, SystemStatusCode } from '../contracts/core.ts';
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
  createDefaultBusinessDaysConfig,
  createDefaultCapacityPlannerConfig,
  executeAutoReportOverdueBatch,
  findNextWorkingDayIso,
  formatLocalDateIso,
  isWorkingDayIso,
  normalizeCapacityPlannerConfig,
  planAutoReportOverdueRecords,
  planificationCapaciteBriquePlugin,
  readBusinessDaysConfig,
  readCapacityPlannerConfig,
  readPrimaryDateField,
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
  const bus = createCommandBus({
    dataPort: client,
    userContext: createUserContext(),
    entitlementGate: createEntitlementGate(),
    undoStack: createUndoStack(),
    now: nextNow,
  });

  return {
    client,
    bus,
    baseDriver,
    cleanup(): void {
      client.terminate();
      baseDriver.close();
    },
  };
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

test('Contrat BriquePlugin, source unique businessDaysConfig (Q16) et charge sur primaryDateField', () => {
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

  const bizCfg: BusinessDaysConfig = {
    enabled: true,
    nonWorkingDays: [6, 7],
    holidays: ['2026-12-21'],
    leaveDates: ['2026-12-22'],
  };
  const space = makeSpace({
    id: 'c-q16',
    kind: 'carnet',
    name: 'Q16',
    payload: {
      primaryDateField: 'due',
      businessDaysConfig: { enabled: true, nonWorkingDays: [6, 7], holidays: ['2026-12-21'], leaveDates: ['2026-12-22'] },
      briqueConfigs: {
        'planification-capacite': { maxItemsPerDay: 2, maxMinutesPerDay: 60, reportMode: 'spread_business_days' },
      },
    },
  });
  const readCfg = readCapacityPlannerConfig(space);
  const readBiz = readBusinessDaysConfig(space);
  assert.equal(readCfg.maxItemsPerDay, 2);
  assert.equal(readCfg.reportMode, 'spread_business_days');
  assert.equal(readPrimaryDateField(space), 'due');
  assert.deepEqual(readBiz.holidays, ['2026-12-21']);
  assert.deepEqual(readBiz.leaveDates, ['2026-12-22']);
  assert.equal('workingDays' in (readCfg as unknown as Record<string, unknown>), false);
  assert.equal('nonWorkingDates' in (readCfg as unknown as Record<string, unknown>), false);

  assert.equal(isWorkingDayIso('2026-12-18', bizCfg), true);
  assert.equal(isWorkingDayIso('2026-12-19', bizCfg), false);
  assert.equal(isWorkingDayIso('2026-12-20', bizCfg), false);
  assert.equal(isWorkingDayIso('2026-12-21', bizCfg), false);
  assert.equal(isWorkingDayIso('2026-12-22', bizCfg), false);
  assert.equal(findNextWorkingDayIso('2026-12-19', bizCfg), '2026-12-23');

  const rec = makeRecord({
    id: 'r-dur',
    title: 'Avec durée',
    dueLocal: '2026-12-18T14:30',
    facets: { durees: { plannedMinutes: 45 } },
  });
  const load = computeDayCapacityLoad('2026-12-18', [rec], readCfg, undefined, bizCfg, 'due');
  assert.equal(load.itemCount, 1);
  assert.equal(load.totalMinutes, 45);
  assert.equal(load.remainingItems, 1);
  assert.equal(load.remainingMinutes, 15);
  assert.equal(load.isOverCapacity, false);
  assert.equal(load.isNonWorkingDay, false);

  // Sans repli inter-champs si primaryDateField = 'start' et seule dueLocal est renseignée
  const loadStart = computeDayCapacityLoad('2026-12-18', [rec], readCfg, undefined, bizCfg, 'start');
  assert.equal(loadStart.itemCount, 0);
});

test('Q15 : 6 retards, plafond 2/j + 1 férié + 1 congé -> spread_business_days vs all_today (1 Undo)', async () => {
  const env = await createRealIntegrationEnv();
  try {
    const carnetId = generateUuidV7();
    // Vendredi 2026-12-18 ; Samedi 19 & Dimanche 20 week-end ; Lundi 21 férié ; Mardi 22 congé ; Mercredi 23 & Jeudi 24 ouvrés
    const todayIso = '2026-12-18';
    const bizCfg: BusinessDaysConfig = {
      enabled: true,
      nonWorkingDays: [6, 7],
      holidays: ['2026-12-21'],
      leaveDates: ['2026-12-22'],
    };
    const space = makeSpace({
      id: carnetId,
      kind: 'carnet',
      name: 'Carnet Q15',
      payload: {
        enabledModules: ['planification-capacite'],
        primaryDateField: 'due',
        businessDaysConfig: { enabled: true, nonWorkingDays: [6, 7], holidays: ['2026-12-21'], leaveDates: ['2026-12-22'] },
        briqueConfigs: {
          'planification-capacite': {
            maxItemsPerDay: 2,
            maxMinutesPerDay: null,
            reportMode: 'spread_business_days',
          },
        },
      },
    });
    assert.equal((await env.bus.dispatch({ kind: 'space.upsert', space })).ok, true);

    const overdueIds = Array.from({ length: 6 }, () => generateUuidV7());
    const doneOverdueId = generateUuidV7();
    const records: CanonicalRecord[] = [
      ...overdueIds.map((id, i) =>
        makeRecord({
          id,
          ownerCarnetId: carnetId,
          title: `Retard ${i + 1}`,
          rankKey: `a${i + 1}`,
          dueLocal: `2026-12-${String(11 + i).padStart(2, '0')}T09:00`,
        })
      ),
      makeRecord({
        id: doneOverdueId,
        ownerCarnetId: carnetId,
        title: 'Terminé échu',
        rankKey: 'a9',
        statusCode: 'termine',
        dueLocal: '2026-12-10T08:00',
      }),
    ];
    for (const rec of records) {
      assert.equal((await env.bus.dispatch({ kind: 'record.create', record: rec, targetCarnetId: carnetId })).ok, true);
    }

    // Mode (a) : ventiler 2 aujourd'hui (18), saute week-end + férié (21) + congé (22), puis 2 (23) et 2 (24)
    const spreadPlan = planAutoReportOverdueRecords(
      records,
      todayIso,
      { maxItemsPerDay: 2, maxMinutesPerDay: null, reportMode: 'spread_business_days' },
      bizCfg,
      'due'
    );
    assert.equal(spreadPlan.moves.length, 6);
    assert.equal(spreadPlan.moves.some((m) => m.recordId === doneOverdueId), false);
    assert.deepEqual(
      spreadPlan.moves.map((m) => m.toDateIso),
      ['2026-12-18', '2026-12-18', '2026-12-23', '2026-12-23', '2026-12-24', '2026-12-24']
    );

    const undoBefore = env.bus.getUndoSnapshot(carnetId).undoCount;
    assert.equal((await executeAutoReportOverdueBatch(env.bus, carnetId, spreadPlan)).ok, true);
    assert.equal(env.bus.getUndoSnapshot(carnetId).undoCount, undoBefore + 1);
    assert.equal((await env.client.getRecord(overdueIds[0])).record!.dueLocal, '2026-12-18T09:00');
    assert.equal((await env.client.getRecord(overdueIds[2])).record!.dueLocal, '2026-12-23T09:00');
    assert.equal((await env.client.getRecord(overdueIds[4])).record!.dueLocal, '2026-12-24T09:00');
    assert.equal((await env.client.getRecord(doneOverdueId)).record!.dueLocal, '2026-12-10T08:00');

    // 1 seul Undo restaure les 6 dates
    assert.equal((await env.bus.undo(carnetId)).ok, true);
    assert.equal((await env.client.getRecord(overdueIds[0])).record!.dueLocal, '2026-12-11T09:00');
    assert.equal((await env.client.getRecord(overdueIds[5])).record!.dueLocal, '2026-12-16T09:00');

    // Mode (b) : tout reporter sur aujourd'hui
    const allTodayPlan = planAutoReportOverdueRecords(
      records,
      todayIso,
      { maxItemsPerDay: 2, maxMinutesPerDay: null, reportMode: 'all_today' },
      bizCfg,
      'due'
    );
    assert.equal(allTodayPlan.moves.length, 6);
    assert.deepEqual(
      allTodayPlan.moves.map((m) => m.toDateIso),
      ['2026-12-18', '2026-12-18', '2026-12-18', '2026-12-18', '2026-12-18', '2026-12-18']
    );
    assert.equal((await executeAutoReportOverdueBatch(env.bus, carnetId, allTodayPlan)).ok, true);
    for (const id of overdueIds) {
      assert.equal((await env.client.getRecord(id)).record!.dueLocal?.slice(0, 10), '2026-12-18');
    }
  } finally {
    env.cleanup();
  }
});

test('Ancrage primaryDateField custom:* : charge et report écrivent dans facets.custom sans perte Pass-Through', () => {
  const customRec = makeRecord({
    id: 'r-custom-date',
    title: 'Déclaration fiscale',
    dueLocal: '2026-12-30',
    facets: {
      custom: {
        echeance_fiscale: '2026-12-15',
        montant: 420,
      },
    },
  });
  const cfg: CapacityPlannerConfig = { maxItemsPerDay: 5, maxMinutesPerDay: null, reportMode: 'spread_business_days' };
  const biz = createDefaultBusinessDaysConfig();
  const load = computeDayCapacityLoad('2026-12-15', [customRec], cfg, undefined, biz, 'custom:echeance_fiscale');
  assert.equal(load.itemCount, 1);

  const plan = planAutoReportOverdueRecords([customRec], '2026-12-18', cfg, biz, 'custom:echeance_fiscale');
  assert.equal(plan.moves.length, 1);
  assert.equal(plan.moves[0].toDateIso, '2026-12-18');
  assert.deepEqual(plan.moves[0].patch.facets?.custom, {
    echeance_fiscale: '2026-12-18',
    montant: 420,
  });
});

test('Test négatif (1) : plan vide n écrit rien dans la pile Undo', async () => {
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
    assert.equal(env.bus.getUndoSnapshot(carnetId).undoCount, before.undoCount);
  } finally {
    env.cleanup();
  }
});

test('Test négatif (2) : bornage B1 (365 j, tous jours chômés, maxItemsPerDay <= 0) et mode all_today non bloqué', () => {
  const rec = makeRecord({ id: 'r-b1', title: 'B1', dueLocal: '2026-12-10T09:00' });
  const noDaysBiz: BusinessDaysConfig = { enabled: true, nonWorkingDays: [1, 2, 3, 4, 5, 6, 7], holidays: [], leaveDates: [] };
  const spreadCfg: CapacityPlannerConfig = { maxItemsPerDay: 5, maxMinutesPerDay: null, reportMode: 'spread_business_days' };

  const planNoDays = planAutoReportOverdueRecords([rec], '2026-12-18', spreadCfg, noDaysBiz, 'due');
  assert.equal(planNoDays.moves.length, 0);
  assert.deepEqual(planNoDays.unplacedIds, ['r-b1']);
  assert.equal(planNoDays.warningCode, 'NO_WORKING_DAYS');
  assert.equal(findNextWorkingDayIso('2026-12-18', noDaysBiz), null);

  // En mode all_today, l'utilisateur peut forcer le report sur aujourd'hui
  const forcePlan = planAutoReportOverdueRecords(
    [rec],
    '2026-12-18',
    { ...spreadCfg, reportMode: 'all_today' },
    noDaysBiz,
    'due'
  );
  assert.equal(forcePlan.moves.length, 1);
  assert.equal(forcePlan.moves[0].toDateIso, '2026-12-18');

  const blockedDates: string[] = [];
  for (let i = 0; i < 380; i += 1) {
    const d = shiftLocalIso('2026-12-18', { deltaDays: i });
    if (d) blockedDates.push(d);
  }
  const allBlockedBiz: BusinessDaysConfig = { enabled: true, nonWorkingDays: [], holidays: blockedDates, leaveDates: [] };
  assert.equal(findNextWorkingDayIso('2026-12-18', allBlockedBiz, 9999), null);
  const planBlocked = planAutoReportOverdueRecords([rec], '2026-12-18', spreadCfg, allBlockedBiz, 'due');
  assert.equal(planBlocked.moves.length, 0);
  assert.equal(planBlocked.warningCode, 'CAPACITY_SEARCH_EXHAUSTED');

  const normZero = normalizeCapacityPlannerConfig({ maxItemsPerDay: 0, maxMinutesPerDay: 5 });
  assert.equal(normZero.maxItemsPerDay, 1);
  assert.equal(normZero.maxMinutesPerDay, 15);
  assert.equal(normZero.reportMode, 'spread_business_days');
});

test('Test négatif (3) : zéro mutation au montage, sélecteur 2 modes manuel, unmount et readOnly', async () => {
  const harness = installDomHarness();
  const env = await createRealIntegrationEnv();
  try {
    const carnetId = generateUuidV7();
    const space = makeSpace({
      id: carnetId,
      kind: 'carnet',
      name: 'Cycle DOM Q15',
      payload: {
        enabledModules: ['planification-capacite'],
        primaryDateField: 'due',
        businessDaysConfig: { enabled: true, nonWorkingDays: [6, 7], holidays: [], leaveDates: [] },
        briqueConfigs: {
          'planification-capacite': { maxItemsPerDay: 1, maxMinutesPerDay: null, reportMode: 'spread_business_days' },
        },
      },
    });
    await env.bus.dispatch({ kind: 'space.upsert', space });
    const overdue1 = makeRecord({ id: generateUuidV7(), ownerCarnetId: carnetId, title: 'Échu 1', rankKey: 'a1', dueLocal: '2026-12-15T08:00' });
    const overdue2 = makeRecord({ id: generateUuidV7(), ownerCarnetId: carnetId, title: 'Échu 2', rankKey: 'a2', dueLocal: '2026-12-16T08:00' });
    await env.bus.dispatch({ kind: 'record.create', record: overdue1, targetCarnetId: carnetId });
    await env.bus.dispatch({ kind: 'record.create', record: overdue2, targetCarnetId: carnetId });

    const container = harness.document.createElement('div');
    let appliedModeDates: string[] = [];

    // 1. Montage : ZÉRO mutation silencieuse au chargement
    const undoBeforeMount = env.bus.getUndoSnapshot(carnetId).undoCount;
    planificationCapaciteBriquePlugin.mount({
      container: container as unknown as HTMLElement,
      carnetId,
      space,
      enabledModules: ['planification-capacite'],
      readOnly: false,
      todayIso: '2026-12-18',
      records: [overdue1, overdue2],
      commandBus: env.bus,
      doc: harness.document as unknown as Document,
      onAutoReportApplied: (_res, plan) => {
        appliedModeDates = plan.moves.map((m) => m.toDateIso);
      },
    });
    await Promise.resolve();
    assert.equal(env.bus.getUndoSnapshot(carnetId).undoCount, undoBeforeMount);
    assert.equal((await env.client.getRecord(overdue1.id)).record!.dueLocal, '2026-12-15T08:00');
    assert.ok(container.querySelector('.cami-callout-explain') !== null);
    assert.ok(container.querySelector('[data-capacity-manual-hint="true"]') !== null);

    // 2. Bascule sélecteur vers all_today + clic manuel -> applique les 2 sur 2026-12-18
    const select = container.querySelector('[data-capacity-report-mode="true"]') as unknown as HTMLSelectElement;
    const btn = container.querySelector('button.cami-capacity-report-btn') as unknown as HTMLButtonElement;
    assert.ok(select && btn);
    select.value = 'all_today';
    select.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    btn.dispatchEvent(new MockEvent('click', { bubbles: true }) as unknown as Event);
    await new Promise((r) => setTimeout(r, 30));
    assert.deepEqual(appliedModeDates, ['2026-12-18', '2026-12-18']);

    // 3. Render callout états non ouvré et dépassement
    const calloutBox = harness.document.createElement('div');
    renderCapacityCallout(
      calloutBox as unknown as HTMLElement,
      computeDayCapacityLoad('2026-12-19', [], createDefaultCapacityPlannerConfig(), undefined, createDefaultBusinessDaysConfig()),
      i18n,
      harness.document as unknown as Document
    );
    assert.equal(calloutBox.querySelector('.cami-callout-explain')?.getAttribute('data-capacity-state'), 'non_working');

    // 4. Unmount puis remount en readOnly -> zéro bouton ni select
    planificationCapaciteBriquePlugin.unmount();
    assert.equal(container.children.length, 0);

    planificationCapaciteBriquePlugin.mount({
      container: container as unknown as HTMLElement,
      carnetId,
      space,
      enabledModules: ['planification-capacite'],
      readOnly: true,
      todayIso: '2026-12-18',
      records: [overdue1, overdue2],
      commandBus: env.bus,
      doc: harness.document as unknown as Document,
    });
    assert.equal(container.querySelectorAll('button').length, 0);
    assert.equal(container.querySelectorAll('select').length, 0);
    planificationCapaciteBriquePlugin.unmount();
    assert.equal(container.children.length, 0);

    // 5. formatLocalDateIso local + isolation 2 conteneurs
    assert.equal(formatLocalDateIso(new Date(2026, 6, 15, 0, 30, 0).getTime()), '2026-07-15');
    assert.equal(formatLocalDateIso(new Date(2026, 11, 31, 23, 45, 0).getTime()), '2026-12-31');
  } finally {
    planificationCapaciteBriquePlugin.unmount();
    env.cleanup();
    harness.cleanup();
  }
});
