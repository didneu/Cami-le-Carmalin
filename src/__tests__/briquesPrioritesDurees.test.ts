/**
 * @file src/__tests__/briquesPrioritesDurees.test.ts
 * @description Tests unitaires, de couture réelle SQLite/CommandBus/DataDictionary
 *   et les 3 catégories de tests négatifs obligatoires pour :
 *   - `src/briques/priorites/index.ts`
 *   - `src/briques/durees/index.ts`
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { SystemStatusCode } from '../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import { createDataDictionary } from '../i18n/dataDictionary.ts';
import { i18n } from '../i18n/i18n.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createUndoStack } from '../kernel/undoStack.ts';
import { createUserContext } from '../kernel/userContext.ts';
import prioritesDefault, {
  LOCKED_PRIORITY_CODES,
  prioritesBriquePlugin,
  readCustomPrioritiesFromSpace,
  resolveEffectivePriority,
  type CustomPriorityDef,
  type PriorityFacetChange,
} from '../briques/priorites/index.ts';
import dureesDefault, {
  MAX_DURATION_MINUTES,
  dureesBriquePlugin,
  formatDurationDelta,
  formatDurationHuman,
  parseDurationMinutes,
  readDurationFacet,
  type DurationFacetChange,
} from '../briques/durees/index.ts';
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
  let clock = 1_766_000_000_000;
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

  return { baseDriver, client, bus, nextNow, cleanup };
}

function makeSpace(
  overrides: Partial<CanonicalSpace> & Pick<CanonicalSpace, 'id' | 'kind' | 'name'>
): CanonicalSpace {
  return {
    templateId: '1',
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
    ownerCarnetId: null,
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    timeMode: 'none',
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
    priorityCode: 'normale',
    facets: {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_766_000_000_000,
    updatedAtMs: 1_766_000_000_000,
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

test('Contrats BriquePlugin priorites & durees et métadonnées canoniques', () => {
  assert.equal(prioritesDefault.briqueId, 'priorites');
  assert.equal(prioritesBriquePlugin.id, 'priorites');
  assert.equal(prioritesBriquePlugin.labelKey, 'brique.priorites.label');
  assert.equal(prioritesBriquePlugin.alwaysActive, false);
  assert.equal(prioritesBriquePlugin.allowMultipleInstances, false);
  assert.equal(prioritesBriquePlugin.requiredCapability, 'brique:priorites');
  assert.deepEqual(LOCKED_PRIORITY_CODES, ['faible', 'normale', 'important', 'urgent', 'super']);

  assert.equal(dureesDefault.briqueId, 'durees');
  assert.equal(dureesBriquePlugin.id, 'durees');
  assert.equal(dureesBriquePlugin.labelKey, 'brique.durees.label');
  assert.equal(dureesBriquePlugin.alwaysActive, false);
  assert.equal(dureesBriquePlugin.allowMultipleInstances, false);
  assert.equal(dureesBriquePlugin.requiredCapability, 'brique:durees');
});

test('Couture réelle sans mock : CommandBus + NodeSqliteTestDriver + DataDictionary purge Option B sur priorites', async () => {
  const env = await createRealIntegrationEnv();
  try {
    const carnetId = generateUuidV7(env.nextNow());
    const recId = generateUuidV7(env.nextNow());
    const space = makeSpace({
      id: carnetId,
      kind: 'carnet',
      name: 'Carnet #1 Échéances',
      payload: {
        enabledModules: ['priorites', 'durees'],
        priorites: {
          customPriorities: [{ id: 'vip-1', label: 'Stratégique', basePriorityCode: 'urgent', order: 1 }],
        },
      },
    });
    const upSpace = await env.bus.dispatch({ kind: 'space.upsert', space });
    assert.equal(upSpace.ok, true);

    const record = makeRecord({
      id: recId,
      ownerCarnetId: carnetId,
      title: 'Préparer dossier annuel',
      priorityCode: 'important',
      facets: {
        priorites: { customPriorityId: 'vip-1' },
        durees: { plannedMinutes: 60, actualMinutes: 75 },
      },
    });
    const createRec = await env.bus.dispatch({ kind: 'record.create', record });
    assert.equal(createRec.ok, true);

    const dictionary = createDataDictionary(i18n);
    dictionary.registerEntries(prioritesBriquePlugin.getDictionaryEntries(carnetId));
    dictionary.registerEntries(dureesBriquePlugin.getDictionaryEntries(carnetId));

    const beforeScope = { carnetId, enabledBriqueIds: ['priorites', 'durees'] };
    const beforeMap = dictionary.resolveLabelMap(beforeScope);
    assert.ok('priorites.priority_level' in beforeMap);
    assert.ok('durees.planned_minutes' in beforeMap);
    assert.ok('durees.actual_minutes' in beforeMap);

    const beforeUsagePrio = prioritesBriquePlugin.detecterUsageDansDonnees([record], space);
    assert.equal(beforeUsagePrio?.affectedRecordsCount, 1);
    assert.equal(beforeUsagePrio?.labelsCount, 1);

    // Purge Zéro Trace Option B de `priorites` via le vrai CommandBus
    const purgeCmd = await env.bus.dispatch({
      kind: 'brique.purge_zero_trace',
      carnetId,
      briqueId: 'priorites',
      confirmedDoubleCheck: true,
    });
    assert.equal(purgeCmd.ok, true);

    const sqlRow = env.baseDriver.queryOne<{ priority_code: string | null; facets_json: string }>(
      'SELECT priority_code, facets_json FROM records WHERE id = ?',
      [recId]
    );
    assert.ok(sqlRow !== undefined && sqlRow !== null, 'La fiche doit exister en SQLite');
    assert.equal(sqlRow?.priority_code, null);
    const parsedFacets = JSON.parse(sqlRow?.facets_json ?? '{}') as Record<string, unknown>;
    assert.equal(parsedFacets.priorites, undefined);
    assert.deepEqual(parsedFacets.durees, { plannedMinutes: 60, actualMinutes: 75 });

    const spaceAfter = (await env.client.getSpace(carnetId)).space!;
    assert.deepEqual(spaceAfter.payload.enabledModules, ['durees']);
    assert.equal(spaceAfter.payload.priorites, undefined);

    const recAfter = (await env.client.getRecord(recId)).record!;
    assert.equal(prioritesBriquePlugin.detecterUsageDansDonnees([recAfter], spaceAfter), null);
    const dureesUsageAfter = dureesBriquePlugin.detecterUsageDansDonnees([recAfter], spaceAfter);
    assert.equal(dureesUsageAfter?.affectedRecordsCount, 1);

    await prioritesBriquePlugin.purgeZeroTrace(carnetId);
    const purgedDictEntries = dictionary.purgeBriqueEntries(carnetId, 'priorites');
    assert.equal(purgedDictEntries, 2);

    const afterScope = { carnetId, enabledBriqueIds: ['durees'] };
    const afterMap = dictionary.resolveLabelMap(afterScope);
    assert.equal('priorites.priority_level' in afterMap, false);
    assert.equal('priorites.custom_priority_id' in afterMap, false);
    assert.ok('durees.planned_minutes' in afterMap);
    assert.ok('durees.actual_minutes' in afterMap);
    const legendRows = dictionary.exportLegendRows(afterScope);
    const plannedRow = legendRows.find((r) => r[0] === 'durees.planned_minutes');
    assert.ok(plannedRow !== undefined);
    assert.equal(plannedRow?.[4], 'min');
  } finally {
    env.cleanup();
  }
});

test('resolveEffectivePriority : Faible, Normale, Critique dynamique échu actif, Super préservé, et personnalisée', () => {
  const nowMs = 1_766_500_000_000;
  const customDefs: CustomPriorityDef[] = [
    { id: 'c1', label: 'Client Or', basePriorityCode: 'important' },
  ];

  assert.deepEqual(
    resolveEffectivePriority({ statusCode: 'active', priorityCode: 'faible', dueUtcMs: null, facets: {} }, nowMs),
    { code: 'faible', isDynamicOverdue: false, customLabel: null }
  );
  assert.deepEqual(
    resolveEffectivePriority({ statusCode: 'active', priorityCode: 'normale', dueUtcMs: nowMs + 60_000, facets: {} }, nowMs),
    { code: 'normale', isDynamicOverdue: false, customLabel: null }
  );
  assert.deepEqual(
    resolveEffectivePriority({ statusCode: 'active', priorityCode: null, dueUtcMs: null, facets: {} }, nowMs),
    { code: null, isDynamicOverdue: false, customLabel: null }
  );

  // Critique dynamique sur chaque statut actif échu (sauf 'super')
  const activeStatuses: SystemStatusCode[] = ['active', 'nouveau', 'en_attente', 'bloque', 'reporte'];
  for (const st of activeStatuses) {
    assert.deepEqual(
      resolveEffectivePriority({ statusCode: st, priorityCode: 'normale', dueUtcMs: nowMs - 1_000, facets: {} }, nowMs),
      { code: 'critique', isDynamicOverdue: true, customLabel: null }
    );
  }

  // Jamais Critique si terminé, archivable ou supprimé
  for (const closedStatus of ['termine', 'archivable', 'supprime'] as const) {
    assert.deepEqual(
      resolveEffectivePriority(
        { statusCode: closedStatus, priorityCode: 'urgent', dueUtcMs: nowMs - 10_000, facets: {} },
        nowMs
      ),
      { code: 'urgent', isDynamicOverdue: false, customLabel: null }
    );
  }

  // Super reste Super même en retard actif
  assert.deepEqual(
    resolveEffectivePriority({ statusCode: 'active', priorityCode: 'super', dueUtcMs: nowMs - 50_000, facets: {} }, nowMs),
    { code: 'super', isDynamicOverdue: false, customLabel: null }
  );

  // Priorité personnalisée non échue puis échue
  assert.deepEqual(
    resolveEffectivePriority(
      { statusCode: 'active', priorityCode: 'important', dueUtcMs: nowMs + 5_000, facets: { priorites: { customPriorityId: 'c1' } } },
      nowMs,
      customDefs
    ),
    { code: 'important', isDynamicOverdue: false, customLabel: 'Client Or' }
  );
  assert.deepEqual(
    resolveEffectivePriority(
      { statusCode: 'active', priorityCode: 'important', dueUtcMs: nowMs - 5_000, facets: { priorites: { customPriorityId: 'c1' } } },
      nowMs,
      customDefs
    ),
    { code: 'critique', isDynamicOverdue: true, customLabel: null }
  );

  const readFromSpace = readCustomPrioritiesFromSpace({
    payload: {
      priorites: {
        customPriorities: [{ id: 'c2', label: 'VIP', priorityCode: 'urgent', order: 2 }],
      },
    },
  });
  assert.equal(readFromSpace.length, 1);
  assert.equal(readFromSpace[0]?.basePriorityCode, 'urgent');
});

test('durees : formatDurationHuman, parseDurationMinutes, delta lisible et Unknown-Field Pass-Through', async () => {
  assert.equal(formatDurationHuman(0), '0 min');
  assert.equal(formatDurationHuman(45), '45 min');
  assert.equal(formatDurationHuman(90), '1 h 30');
  assert.equal(formatDurationHuman(120), '2 h');
  assert.equal(formatDurationHuman(null), '');
  assert.equal(formatDurationHuman(undefined), '');
  assert.equal(formatDurationHuman(Number.NaN), '');
  assert.equal(formatDurationHuman(-5), '');
  assert.equal(formatDurationHuman(MAX_DURATION_MINUTES + 1), '');

  assert.equal(parseDurationMinutes('0'), 0);
  assert.equal(parseDurationMinutes('90'), 90);
  assert.equal(parseDurationMinutes('1h30'), 90);
  assert.equal(parseDurationMinutes('1 h 30'), 90);
  assert.equal(parseDurationMinutes('2h'), 120);
  assert.equal(parseDurationMinutes('45 min'), 45);

  assert.ok(formatDurationDelta(60, 75, i18n).includes('15 min'));
  assert.ok(formatDurationDelta(60, 45, i18n).includes('15 min'));
  assert.ok(formatDurationDelta(60, 60, i18n).length > 0);
  assert.equal(formatDurationDelta(60, null, i18n), '');

  // Unknown-Field Pass-Through lors d'une édition montée
  const harness = installDomHarness();
  try {
    const container = harness.document.createElement('div');
    let lastFacet: Record<string, unknown> | null = null;
    dureesBriquePlugin.mount({
      container: container as unknown as HTMLElement,
      carnetId: 'carnet-1',
      space: makeSpace({ id: 'carnet-1', kind: 'carnet', name: 'Carnet 1' }),
      enabledModules: ['durees'],
      readOnly: false,
      doc: harness.document as unknown as Document,
      record: {
        id: 'rec-1',
        hlcUpdated: '',
        facets: {
          durees: { plannedMinutes: 60, futureV3Note: 'keep-me' },
        },
      },
      onFacetChange: (change: DurationFacetChange) => {
        lastFacet = change.facet;
      },
    });
    const actualInput = container.querySelector('input[name="actualMinutes"]');
    assert.ok(actualInput !== null);
    actualInput!.value = '1 h 30';
    actualInput!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.deepEqual(lastFacet, { plannedMinutes: 60, actualMinutes: 90, futureV3Note: 'keep-me' });
    const deltaText = container.querySelector('.cami-brique-duration-delta')?.textContent ?? '';
    assert.ok(deltaText.includes('30 min'));
  } finally {
    dureesBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('Tests négatifs (1) & (2) : rejets sans mutation silencieuse et entrées corrompues sans crash', async () => {
  // Catégorie (2) : entrées invalides / facettes corrompues
  assert.equal(parseDurationMinutes('-15'), null);
  assert.equal(parseDurationMinutes('abc'), null);
  assert.equal(parseDurationMinutes('9999999'), null);
  assert.equal(parseDurationMinutes('1h75'), null);
  assert.equal(parseDurationMinutes(Number.NaN), null);
  assert.equal(parseDurationMinutes(-1), null);
  assert.equal(parseDurationMinutes(MAX_DURATION_MINUTES + 1), null);

  assert.deepEqual(
    readDurationFacet({ facets: { durees: 'corrupt-string' } } as unknown as Pick<CanonicalRecord, 'facets'>),
    { plannedMinutes: null, actualMinutes: null }
  );
  assert.deepEqual(
    readDurationFacet({ facets: { durees: ['bad'] } } as unknown as Pick<CanonicalRecord, 'facets'>),
    { plannedMinutes: null, actualMinutes: null }
  );
  assert.deepEqual(
    readDurationFacet({ facets: { durees: { plannedMinutes: -10, actualMinutes: 'oops' } } }),
    { plannedMinutes: null, actualMinutes: null }
  );

  // Catégorie (1) : modification rejetée / annulée dans les contrôles montés -> aucune mutation silencieuse
  const harness = installDomHarness();
  try {
    const prioBox = harness.document.createElement('div');
    const initialPrioFacet = { keepMeta: 'orig' };
    const spaceRo = makeSpace({ id: 'c1', kind: 'carnet', name: 'C1' });
    prioritesBriquePlugin.mount({
      container: prioBox as unknown as HTMLElement,
      carnetId: 'c1',
      space: spaceRo,
      enabledModules: ['priorites'],
      readOnly: false,
      doc: harness.document as unknown as Document,
      record: makeRecord({ id: 'r1', title: 'R1', priorityCode: 'normale', facets: { priorites: initialPrioFacet } }),
      onFacetChange: () => false,
    });
    const selectEl = prioBox.querySelector('select');
    assert.ok(selectEl !== null);
    selectEl!.value = 'urgent';
    selectEl!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
    assert.ok(selectEl!.value === 'normale', 'Le select doit revenir à normale après rejet');
    assert.ok(selectEl!.getAttribute('aria-invalid') === 'true');
    assert.deepEqual(initialPrioFacet, { keepMeta: 'orig' });

    // Valeur interdite directe ('critique') refusée aussi
    selectEl!.value = 'critique';
    selectEl!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.ok(selectEl!.value === 'normale');
    prioritesBriquePlugin.unmount();

    const durBox = harness.document.createElement('div');
    const initialDurFacet = { plannedMinutes: 45, actualMinutes: 60 };
    dureesBriquePlugin.mount({
      container: durBox as unknown as HTMLElement,
      carnetId: 'c1',
      space: spaceRo,
      enabledModules: ['durees'],
      readOnly: false,
      doc: harness.document as unknown as Document,
      record: { id: 'r1', hlcUpdated: '', facets: { durees: initialDurFacet } },
      onFacetChange: () => false,
    });
    const plannedInput = durBox.querySelector('input[name="plannedMinutes"]');
    assert.ok(plannedInput !== null);
    plannedInput!.value = '-30';
    plannedInput!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.ok(plannedInput!.getAttribute('aria-invalid') === 'true');
    assert.deepEqual(initialDurFacet, { plannedMinutes: 45, actualMinutes: 60 });

    // Saisie syntaxiquement valide mais rejetée par onFacetChange -> rollback visuel
    plannedInput!.value = '2h';
    plannedInput!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
    assert.ok(plannedInput!.value === '45 min');
    assert.deepEqual(initialDurFacet, { plannedMinutes: 45, actualMinutes: 60 });
  } finally {
    prioritesBriquePlugin.unmount();
    dureesBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('Test négatif (3) : cycle mount -> interaction -> unmount -> remount -> unmount Zéro Trace et mode readOnly', async () => {
  const harness = installDomHarness();
  try {
    const prioContainer = harness.document.createElement('div');
    const prioCalls: PriorityFacetChange[] = [];
    const durCalls: DurationFacetChange[] = [];
    const countOf = (arr: readonly unknown[]): number => arr.length;
    const lifeSpace = makeSpace({ id: 'c-life', kind: 'carnet', name: 'C-Life' });
    const mountPrio = () => {
      prioritesBriquePlugin.mount({
        container: prioContainer as unknown as HTMLElement,
        carnetId: 'c-life',
        space: lifeSpace,
        enabledModules: ['priorites'],
        readOnly: false,
        doc: harness.document as unknown as Document,
        record: makeRecord({ id: 'r-life', title: 'R', priorityCode: 'faible' }),
        onFacetChange: (ch: PriorityFacetChange) => {
          prioCalls.push(ch);
        },
      });
    };

    mountPrio();
    const firstSelect = prioContainer.querySelector('select');
    assert.ok(firstSelect !== null);
    firstSelect!.value = 'important';
    firstSelect!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.equal(countOf(prioCalls), 1);

    prioritesBriquePlugin.unmount();
    assert.ok(countOf(prioContainer.children) === 0, 'Conteneur priorites vide après 1er unmount');
    firstSelect!.value = 'urgent';
    firstSelect!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.equal(countOf(prioCalls), 1, 'Aucun écouteur résiduel après unmount priorites');

    mountPrio();
    assert.ok(countOf(prioContainer.children) === 1);
    prioritesBriquePlugin.unmount();
    assert.ok(countOf(prioContainer.children) === 0, 'Conteneur priorites vide après 2e unmount');

    // Cycle complet sur durees
    const durContainer = harness.document.createElement('div');
    const mountDur = () => {
      dureesBriquePlugin.mount({
        container: durContainer as unknown as HTMLElement,
        carnetId: 'c-life',
        space: lifeSpace,
        enabledModules: ['durees'],
        readOnly: false,
        doc: harness.document as unknown as Document,
        record: { id: 'r-life', hlcUpdated: '', facets: { durees: { plannedMinutes: 30 } } },
        onFacetChange: (ch: DurationFacetChange) => {
          durCalls.push(ch);
        },
      });
    };

    mountDur();
    const firstInput = durContainer.querySelector('input[name="actualMinutes"]');
    assert.ok(firstInput !== null);
    firstInput!.value = '45 min';
    firstInput!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.equal(countOf(durCalls), 1);

    dureesBriquePlugin.unmount();
    assert.ok(countOf(durContainer.children) === 0, 'Conteneur durees vide après 1er unmount');
    firstInput!.value = '2h';
    firstInput!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.equal(countOf(durCalls), 1, 'Aucun écouteur résiduel après unmount durees');

    mountDur();
    assert.ok(countOf(durContainer.children) === 1);
    dureesBriquePlugin.unmount();
    assert.ok(countOf(durContainer.children) === 0, 'Conteneur durees vide après 2e unmount');

    // Mode readOnly : aucun <input>, <select> ni <button>
    const roSpace = makeSpace({ id: 'c-ro', kind: 'carnet', name: 'RO' });
    prioritesBriquePlugin.mount({
      container: prioContainer as unknown as HTMLElement,
      carnetId: 'c-ro',
      space: roSpace,
      enabledModules: ['priorites'],
      readOnly: true,
      doc: harness.document as unknown as Document,
      record: makeRecord({ id: 'r-ro', title: 'RO', priorityCode: 'urgent' }),
    });
    assert.ok(prioContainer.querySelectorAll('select, input, button').length === 0);
    assert.ok(prioContainer.querySelector('.cami-badge') !== null);
    prioritesBriquePlugin.unmount();

    dureesBriquePlugin.mount({
      container: durContainer as unknown as HTMLElement,
      carnetId: 'c-ro',
      space: roSpace,
      enabledModules: ['durees'],
      readOnly: true,
      doc: harness.document as unknown as Document,
      record: { id: 'r-ro', hlcUpdated: '', facets: { durees: { plannedMinutes: 90, actualMinutes: 120 } } },
    });
    assert.ok(durContainer.querySelectorAll('select, input, button').length === 0);
    const roText = durContainer.textContent ?? '';
    assert.ok(roText.includes('1 h 30'));
    assert.ok(roText.includes('2 h'));
    dureesBriquePlugin.unmount();
    assert.ok(countOf(durContainer.children) === 0);
  } finally {
    prioritesBriquePlugin.unmount();
    dureesBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('P1.2 & P2.3 — Isolation multi-conteneurs simultanés (priorites/durees) & preparerDestinationAvantTransfert', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const space = makeSpace({ id: 'c-multi', kind: 'carnet', name: 'Multi' });

    // 2 montages simultanés priorites -> démonter A laisse B 100 % opérationnel
    const boxA = harness.document.createElement('div');
    const boxB = harness.document.createElement('div');
    const callsB: PriorityFacetChange[] = [];
    prioritesBriquePlugin.mount({
      container: boxA as unknown as HTMLElement,
      carnetId: 'c-multi',
      space,
      enabledModules: ['priorites'],
      readOnly: false,
      doc,
      record: makeRecord({ id: 'r-a', title: 'A', priorityCode: 'faible' }),
    });
    prioritesBriquePlugin.mount({
      container: boxB as unknown as HTMLElement,
      carnetId: 'c-multi',
      space,
      enabledModules: ['priorites'],
      readOnly: false,
      doc,
      record: makeRecord({ id: 'r-b', title: 'B', priorityCode: 'normale' }),
      onFacetChange: (ch: PriorityFacetChange) => { callsB.push(ch); },
    });
    prioritesBriquePlugin.unmount(boxA as unknown as HTMLElement);
    assert.equal(boxA.children.length, 0);
    const selB = boxB.querySelector('select');
    assert.ok(selB !== null);
    selB!.value = 'urgent';
    selB!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.equal(callsB.length, 1);
    assert.equal(callsB[0].priorityCode, 'urgent');
    prioritesBriquePlugin.unmount(boxB as unknown as HTMLElement);
    assert.equal(boxB.children.length, 0);

    // 2 montages simultanés durees -> démonter A laisse B 100 % opérationnel
    const durA = harness.document.createElement('div');
    const durB = harness.document.createElement('div');
    const durCallsB: DurationFacetChange[] = [];
    dureesBriquePlugin.mount({
      container: durA as unknown as HTMLElement,
      carnetId: 'c-multi',
      space,
      enabledModules: ['durees'],
      readOnly: false,
      doc,
      record: { id: 'r-a', hlcUpdated: '', facets: { durees: { plannedMinutes: 15 } } },
    });
    dureesBriquePlugin.mount({
      container: durB as unknown as HTMLElement,
      carnetId: 'c-multi',
      space,
      enabledModules: ['durees'],
      readOnly: false,
      doc,
      record: { id: 'r-b', hlcUpdated: '', facets: { durees: { plannedMinutes: 30 } } },
      onFacetChange: (ch: DurationFacetChange) => { durCallsB.push(ch); },
    });
    dureesBriquePlugin.unmount(durA as unknown as HTMLElement);
    assert.equal(durA.children.length, 0);
    const inpB = durB.querySelector('input[name="actualMinutes"]');
    assert.ok(inpB !== null);
    inpB!.value = '45';
    inpB!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.equal(durCallsB.length, 1);
    dureesBriquePlugin.unmount(durB as unknown as HTMLElement);

    // P2.3 : preparerDestinationAvantTransfert copie idempotente des priorités personnalisées
    const srcSpace = makeSpace({
      id: 'c-src',
      kind: 'carnet',
      name: 'Src',
      payload: {
        priorites: {
          customPriorities: [
            { id: 'cp-1', label: 'VIP', basePriorityCode: 'urgent', order: 1 },
            { id: 'cp-2', label: 'Interne', basePriorityCode: 'faible', order: 2 },
          ],
        },
      },
    });
    const destSpace = makeSpace({
      id: 'c-dst',
      kind: 'carnet',
      name: 'Dst',
      payload: {
        priorites: {
          customPriorities: [{ id: 'cp-1', label: 'VIP', basePriorityCode: 'urgent', order: 1 }],
        },
      },
    });
    const prep = prioritesBriquePlugin.preparerDestinationAvantTransfert(
      [
        makeRecord({ id: 'r1', title: 'R1', facets: { priorites: { customPriorityId: 'cp-1' } } }),
        makeRecord({ id: 'r2', title: 'R2', facets: { priorites: { customPriorityId: 'cp-2' } } }),
      ],
      destSpace,
      srcSpace
    );
    assert.equal(prep.addedReferenceCount, 1, 'Seul cp-2 manquant doit être copié (idempotence)');
    assert.ok(prep.nextSpacePatch.priorites !== undefined);
  } finally {
    prioritesBriquePlugin.unmount();
    dureesBriquePlugin.unmount();
    harness.cleanup();
  }
});
