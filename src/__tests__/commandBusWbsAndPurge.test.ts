/**
 * @file src/__tests__/commandBusWbsAndPurge.test.ts
 * @description Tests bout-en-bout Micro-Noyau (Prompt 5 — fichier frère de `commandBusAndUndo.test.ts`) :
 *   - C1-3 : rejet `parentId` virtuel (`virt|...`), occurrence virtuelle, inexistant, corbeille, hors Carnet ou cyclique ;
 *   - C1-4 & C4-2 : `reopenClosedAncestors` unifié (`create`, `restore`, reparentage `update`) réouvrant `termine` ET
 *     `archivable` (`archivedAtMs: null`) + `Undo` + indicateur explicite `parentDetachedToRoot` ;
 *   - C1-5 : `record.purge` garde WBS `hasActiveDescendantsOutside`, détachement orphelins `parentId: null`, et retrait
 *     de `suppressedDates` sur la série parente lors de la purge d'une exception (restitution `J1`) ;
 *   - C1-6 : `shiftRecordDates` décale `facets.custom[fieldId]` (ISO date/datetime) ;
 *   - C1-2 : garde WBS avant avance de maître récurrent même quand `nextSlot !== null` ;
 *   - Q9 Option 2 (§5.1 / C6-1) & C1-10 : clone historique `H` ponctuel pur (`recurrenceOriginKey: null`, sans
 *     `facets.recurrences`), conservation des 5 statuts ouverts, avancement intra-jour `occurrencesPerDay`,
 *     et verrou noyau rejetant la complétion d'une non-maître ;
 *   - C1-16, C1-17 & C3-12 : garde Zéro Trace `MODULE_DISABLED`, import dynamique `commandBusRecurrenceHelpers.ts`,
 *     et nettoyage complet `briqueConfigs`/`customPriorities`/`defaultDurationMinutes` sur `brique.purge_zero_trace` ;
 *   - C4-10, C5-10 & C5-12 : `pwaAndTabsController` (`beforeinstallprompt`, `reg.update()` borné par cooldown
 *     au retour de visibilité en ligne, et `syncDictionaryLabels` multi-Carnets).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { IsoDateOnly, JsonValue, RecurrenceIdempotencyKey, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace, SpaceKind } from '../contracts/store.ts';
import type { DataDictionaryLabelMap, DataWorkerRequest } from '../contracts/workers.ts';
import { expandRecurrenceWindow } from '../compute/recurrenceEngine.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import {
  createDataWorkerController,
  type DataWorkerDriverLike,
} from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import type { OpfsEnvironmentProbe } from '../data-engine/opfsGuards.ts';
import { createDataDictionary } from '../i18n/dataDictionary.ts';
import { i18n } from '../i18n/i18n.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { shiftRecordDates } from '../kernel/commandBusHelpers.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import {
  createPwaAndTabsController,
  type BeforeInstallPromptEventLike,
  type PwaEventTargetLike,
  type ServiceWorkerContainerLike,
} from '../kernel/pwaAndTabsController.ts';
import { createUndoStack } from '../kernel/undoStack.ts';
import { createUserContext } from '../kernel/userContext.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

const occKey = (seriesId: UUIDv7, originDate: IsoDateOnly, occIdx: number): RecurrenceIdempotencyKey => ({
  seriesId,
  originDate,
  occIdx,
  serialized: `${seriesId}|${originDate}|${occIdx}`,
});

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
  carnetId: string,
  overrides: Partial<CanonicalRecord> = {}
): CanonicalRecord {
  const now = 1_765_400_000_000;
  return {
    id: overrides.id ?? generateUuidV7(now),
    ownerCarnetId: carnetId,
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
    createdAtMs: now,
    updatedAtMs: now,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    title: 'Élément',
    ...overrides,
  };
}

function createReadyProbe(): OpfsEnvironmentProbe {
  const dir = {
    getDirectoryHandle: async () => dir,
    getFileHandle: async () => ({}),
    removeEntry: async () => {},
  };
  return {
    isSecureContext: true,
    storage: {
      persisted: async () => true,
      getDirectory: async () => dir,
    },
  };
}

async function createKernelEnv(options: { readonly enabledModules?: readonly string[] } = {}) {
  const baseDriver = createNodeSqliteTestDriver();
  let clock = 1_765_400_000_000;
  const nextNow = () => {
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

  await client.init('kernel_wbs_purge_test.sqlite', { appVersion: '2.0.0.0' });

  const userContext = createUserContext();
  const entitlementGate = createEntitlementGate();
  const undoStack = createUndoStack();

  const carnetId = generateUuidV7(nextNow());
  const carnet = makeSpace({
    id: carnetId,
    kind: 'carnet',
    name: 'Carnet Principal',
    payload: {
      primaryDateField: 'due',
      enabledModules: [...(options.enabledModules ?? ['recurrences', 'priorites', 'durees'])],
      briqueConfigs: {
        priorites: { enabled: true },
        durees: { defaultDurationMinutes: 45 },
      },
      customPriorities: [{ id: 'p1', label: 'Critique' }],
      defaultPriority: 'p1',
      defaultDurationMinutes: 45,
    },
  });
  await client.upsertSpace(carnet);

  const bus = createCommandBus({
    dataPort: client,
    userContext,
    entitlementGate,
    undoStack,
    now: nextNow,
  });

  return {
    baseDriver,
    client,
    bus,
    undoStack,
    carnetId,
    carnet,
    nextNow,
    dispose() {
      terminated = true;
      client.terminate();
      baseDriver.close();
    },
  };
}

test('C1-3 — Rejet parentId virtuel, inexistant, corbeille, autre Carnet, auto-parent et cycle', async () => {
  const env = await createKernelEnv();
  try {
    const otherCarnetId = generateUuidV7(env.nextNow());
    await env.client.upsertSpace(
      makeSpace({
        id: otherCarnetId,
        kind: 'carnet',
        name: 'Autre Carnet',
        payload: { enabledModules: [] },
      })
    );

    const foreignParent = makeRecord(otherCarnetId, { id: generateUuidV7(env.nextNow()), title: 'Parent autre carnet' });
    await env.client.upsertRecord(foreignParent);

    const trashedParent = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Parent en corbeille',
      statusCode: 'supprime',
      trashedAtMs: env.nextNow(),
    });
    await env.client.upsertRecord(trashedParent);

    for (const badParentId of [
      'virt|series-1|2026-06-01|1',
      `${generateUuidV7(env.nextNow())}|2026-06-01|1`,
      generateUuidV7(env.nextNow()),
      foreignParent.id,
      trashedParent.id,
    ]) {
      const res = await env.bus.dispatch({
        kind: 'record.create',
        targetCarnetId: env.carnetId,
        record: makeRecord(env.carnetId, {
          id: generateUuidV7(env.nextNow()),
          title: 'Enfant invalide',
          parentId: badParentId,
        }),
      });
      assert.equal(res.ok, false, `record.create doit rejeter parentId=${badParentId}`);
      if (!res.ok) assert.equal(res.code, 'VALIDATION_ERROR');
    }

    const rootA = makeRecord(env.carnetId, { id: generateUuidV7(env.nextNow()), title: 'Racine A' });
    const childB = makeRecord(env.carnetId, { id: generateUuidV7(env.nextNow()), title: 'Enfant B', parentId: rootA.id });
    assert.equal((await env.bus.dispatch({ kind: 'record.create', targetCarnetId: env.carnetId, record: rootA })).ok, true);
    assert.equal((await env.bus.dispatch({ kind: 'record.create', targetCarnetId: env.carnetId, record: childB })).ok, true);

    const virtUpdate = await env.bus.dispatch({
      kind: 'record.update',
      targetCarnetId: env.carnetId,
      recordId: childB.id,
      patch: { parentId: 'virt|abc|2026-06-01|1' },
    });
    assert.equal(virtUpdate.ok, false);
    if (!virtUpdate.ok) assert.equal(virtUpdate.code, 'VALIDATION_ERROR');

    const selfUpdate = await env.bus.dispatch({
      kind: 'record.update',
      targetCarnetId: env.carnetId,
      recordId: rootA.id,
      patch: { parentId: rootA.id },
    });
    assert.equal(selfUpdate.ok, false);

    const cycleUpdate = await env.bus.dispatch({
      kind: 'record.update',
      targetCarnetId: env.carnetId,
      recordId: rootA.id,
      patch: { parentId: childB.id },
    });
    assert.equal(cycleUpdate.ok, false, 'Cycle A -> B -> A interdit');
  } finally {
    env.dispose();
  }
});

test('C1-4 & C4-2 — reopenClosedAncestors unifié (create, restore, reparentage) sur termine & archivable + Undo + parentDetachedToRoot', async () => {
  const env = await createKernelEnv();
  try {
    const grandParent = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Grand-parent archivable',
      statusCode: 'archivable',
      archivedAtMs: 1_765_000_000_000,
    });
    const parentDone = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Parent terminé',
      parentId: grandParent.id,
      statusCode: 'termine',
      archivedAtMs: null,
    });
    await env.client.upsertRecord(grandParent);
    await env.client.upsertRecord(parentDone);

    // 1. record.create d'un enfant actif rouvre parentDone ET grandParent (archivedAtMs: null)
    const createdChild = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Nouvel enfant actif',
      parentId: parentDone.id,
      statusCode: 'active',
    });
    const createRes = await env.bus.dispatch({
      kind: 'record.create',
      targetCarnetId: env.carnetId,
      record: createdChild,
    });
    assert.equal(createRes.ok, true);

    assert.equal((await env.client.getRecord(parentDone.id)).record!.statusCode, 'active');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.statusCode, 'active');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.archivedAtMs, null, 'archivedAtMs réinitialisé à null');

    // Undo atomique restaure l'état antérieur (archivable + archivedAtMs + termine + suppression enfant)
    assert.equal((await env.bus.undo(env.carnetId)).ok, true);
    assert.equal((await env.client.getRecord(parentDone.id)).record!.statusCode, 'termine');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.statusCode, 'archivable');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.archivedAtMs, 1_765_000_000_000);
    assert.equal((await env.client.getRecord(createdChild.id)).record, null);

    // 2. Reparentage d'un enfant actif vers un parent fermé -> rouvre ancêtres + Undo
    const freeChild = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Enfant libre',
      statusCode: 'active',
      parentId: null,
    });
    await env.client.upsertRecord(freeChild);
    const reparentRes = await env.bus.dispatch({
      kind: 'record.update',
      targetCarnetId: env.carnetId,
      recordId: freeChild.id,
      patch: { parentId: parentDone.id },
    });
    assert.equal(reparentRes.ok, true);
    assert.equal((await env.client.getRecord(parentDone.id)).record!.statusCode, 'active');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.statusCode, 'active');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.archivedAtMs, null);

    assert.equal((await env.bus.undo(env.carnetId)).ok, true);
    assert.equal((await env.client.getRecord(freeChild.id)).record!.parentId, null);
    assert.equal((await env.client.getRecord(parentDone.id)).record!.statusCode, 'termine');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.statusCode, 'archivable');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.archivedAtMs, 1_765_000_000_000);

    // 3. record.restore d'un enfant actif dont le parent est présent (terminé) -> parentDetachedToRoot: false & ancêtres rouverts
    const trashedChild = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Enfant corbeille',
      parentId: parentDone.id,
      statusCode: 'supprime',
      trashedAtMs: env.nextNow(),
    });
    await env.client.upsertRecord(trashedChild);
    const restoreRes = await env.bus.dispatch({
      kind: 'record.restore',
      targetCarnetId: env.carnetId,
      recordIds: [trashedChild.id],
    });
    assert.equal(restoreRes.ok, true);
    if (restoreRes.ok) {
      assert.equal(restoreRes.parentDetachedToRoot, false);
    }
    assert.equal((await env.client.getRecord(trashedChild.id)).record!.parentId, parentDone.id);
    assert.equal((await env.client.getRecord(parentDone.id)).record!.statusCode, 'active');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.statusCode, 'active');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.archivedAtMs, null);

    assert.equal((await env.bus.undo(env.carnetId)).ok, true);
    assert.equal((await env.client.getRecord(trashedChild.id)).record!.statusCode, 'supprime');
    assert.equal((await env.client.getRecord(grandParent.id)).record!.statusCode, 'archivable');

    // 4. record.restore d'un enfant dont le parent est absent/supprimé -> détaché racine + parentDetachedToRoot: true
    const orphanTrashed = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Enfant orphelin corbeille',
      parentId: generateUuidV7(env.nextNow()),
      statusCode: 'supprime',
      trashedAtMs: env.nextNow(),
    });
    await env.client.upsertRecord(orphanTrashed);
    const restoreOrphan = await env.bus.dispatch({
      kind: 'record.restore',
      targetCarnetId: env.carnetId,
      recordIds: [orphanTrashed.id],
    });
    assert.equal(restoreOrphan.ok, true);
    if (restoreOrphan.ok) {
      assert.equal(restoreOrphan.parentDetachedToRoot, true, 'C4-2 : parentDetachedToRoot explicite');
    }
    assert.equal((await env.client.getRecord(orphanTrashed.id)).record!.parentId, null);
  } finally {
    env.dispose();
  }
});

test('C1-5 — record.purge : garde WBS active, détachement orphelins et restitution J1 (retrait suppressedDates)', async () => {
  const env = await createKernelEnv();
  try {
    // 1. Blocage WBS si descendant actif hors recordIds
    const parent = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Parent purge',
      statusCode: 'supprime',
      trashedAtMs: env.nextNow(),
    });
    const activeChild = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Enfant actif',
      parentId: parent.id,
      statusCode: 'active',
    });
    await env.client.upsertRecord(parent);
    await env.client.upsertRecord(activeChild);

    const blockedPurge = await env.bus.dispatch({
      kind: 'record.purge',
      targetCarnetId: env.carnetId,
      recordIds: [parent.id],
      confirmedDoubleCheck: true,
    });
    assert.equal(blockedPurge.ok, false, 'record.purge bloqué si enfant actif hors sélection');
    if (!blockedPurge.ok) {
      assert.equal(blockedPurge.code, 'VALIDATION_ERROR');
      assert.equal(blockedPurge.whyKey, 'notify.wbs_parent_blocked_why');
    }

    // 2. Enfant non actif (termine) -> purge autorisée + détachement parentId: null
    await env.client.upsertRecord({ ...activeChild, statusCode: 'termine' });
    const okPurgeParent = await env.bus.dispatch({
      kind: 'record.purge',
      targetCarnetId: env.carnetId,
      recordIds: [parent.id],
      confirmedDoubleCheck: true,
    });
    assert.equal(okPurgeParent.ok, true);
    assert.equal((await env.client.getRecord(parent.id)).record, null, 'Parent purgé');
    const detachedChild = (await env.client.getRecord(activeChild.id)).record!;
    assert.equal(detachedChild.parentId, null, 'Enfant orphelin détaché proprement à la racine');

    // 3. Purge d'une exception détachée -> retire J1 de suppressedDates sur la série parente
    const series = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Réunion Hebdo',
      statusCode: 'active',
      timeMode: 'zoned',
      dueLocal: '2026-05-04T09:00',
      dueUtcMs: Date.UTC(2026, 4, 4, 9, 0, 0),
      startTz: 'UTC',
      facets: {
        recurrences: {
          rule: {
            frequency: 'weekly',
            interval: 1,
            anchorMode: 'fixed_schedule',
            suppressedDates: ['2026-05-11', '2026-05-18'],
            excludedOriginDates: ['2026-05-11', '2026-05-18'],
          },
          suppressedDates: ['2026-05-11', '2026-05-18'],
          excludedOriginDates: ['2026-05-11', '2026-05-18'],
        },
      },
    });
    const exceptionJ1 = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Réunion Hebdo (décalée)',
      statusCode: 'supprime',
      trashedAtMs: env.nextNow(),
      recurrenceOriginKey: `${series.id}|2026-05-11|1`,
    });
    await env.client.upsertRecord(series);
    await env.client.upsertRecord(exceptionJ1);

    const beforeOccs = expandRecurrenceWindow({
      seriesRecords: [series],
      windowStartIso: '2026-05-01',
      windowEndIso: '2026-05-25',
      carnetPrimaryDateField: 'due',
    }).occurrences;
    assert.equal(beforeOccs.some((o) => o.originDate === '2026-05-25'), true);
    assert.equal(beforeOccs.some((o) => o.originDate === '2026-05-11'), false);

    const purgeExc = await env.bus.dispatch({
      kind: 'record.purge',
      targetCarnetId: env.carnetId,
      recordIds: [exceptionJ1.id],
      confirmedDoubleCheck: true,
    });
    assert.equal(purgeExc.ok, true);

    const refreshedSeries = (await env.client.getRecord(series.id)).record!;
    const recFacet = refreshedSeries.facets.recurrences as Record<string, unknown>;
    const recRule = recFacet.rule as Record<string, unknown>;
    assert.deepEqual(recFacet.suppressedDates, ['2026-05-18']);
    assert.deepEqual(recRule.suppressedDates, ['2026-05-18']);
    assert.deepEqual(recFacet.excludedOriginDates, ['2026-05-18']);
    assert.deepEqual(recRule.excludedOriginDates, ['2026-05-18']);

    const afterOccs = expandRecurrenceWindow({
      seriesRecords: [refreshedSeries],
      windowStartIso: '2026-05-01',
      windowEndIso: '2026-05-25',
      carnetPrimaryDateField: 'due',
    }).occurrences;
    assert.equal(
      afterOccs.some((o) => o.originDate === '2026-05-11'),
      true,
      'J1 est restituée après retrait de suppressedDates lors de la purge de l’exception'
    );
  } finally {
    env.dispose();
  }
});

test('C1-6 — shiftRecordDates & record.propagate_wbs (dates_shift) décalent facets.custom[fieldId]', async () => {
  const env = await createKernelEnv();
  try {
    const sample = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      dueLocal: '2026-06-10T09:00',
      dueUtcMs: Date.UTC(2026, 5, 10, 9, 0, 0),
      startTz: 'UTC',
      facets: {
        custom: {
          dateLivraison: '2026-06-12',
          jalonPrecis: '2026-06-12T14:30',
          commentaire: 'Ne pas modifier 2026-06-12',
          budget: 1500,
        },
      },
    });
    const shifted = shiftRecordDates(sample, 2);
    const customFacet = (shifted.facets?.custom ?? {}) as Record<string, unknown>;
    assert.equal(customFacet.dateLivraison, '2026-06-14');
    assert.equal(customFacet.jalonPrecis, '2026-06-14T14:30');
    assert.equal(customFacet.commentaire, 'Ne pas modifier 2026-06-12');
    assert.equal(customFacet.budget, 1500);

    const parent = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Projet',
      dueLocal: '2026-06-10T09:00',
      dueUtcMs: Date.UTC(2026, 5, 10, 9, 0, 0),
      startTz: 'UTC',
    });
    const child = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Sous-tâche',
      parentId: parent.id,
      dueLocal: '2026-06-11T09:00',
      dueUtcMs: Date.UTC(2026, 5, 11, 9, 0, 0),
      startTz: 'UTC',
      facets: { custom: { dateCible: '2026-06-15' } },
    });
    await env.client.upsertRecord(parent);
    await env.client.upsertRecord(child);

    const propRes = await env.bus.dispatch({
      kind: 'record.propagate_wbs',
      targetCarnetId: env.carnetId,
      parentRecordId: parent.id,
      scope: 'dates_shift',
      deltaDays: 3,
    });
    assert.equal(propRes.ok, true);
    const updatedChild = (await env.client.getRecord(child.id)).record!;
    assert.equal((updatedChild.facets.custom as Record<string, unknown>).dateCible, '2026-06-18');
  } finally {
    env.dispose();
  }
});

test('C1-2, Q9 Option 2 (§5.1 / C6-1) & C1-10 — garde WBS avant avance, 5 statuts ouverts, intra-jour et verrou non-maître', async () => {
  const env = await createKernelEnv({ enabledModules: ['recurrences'] });
  try {
    // 1. C1-2 : maître avec enfant actif -> complétion bloquée même quand nextSlot !== null
    const masterWbs = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Série WBS',
      statusCode: 'active',
      timeMode: 'zoned',
      dueLocal: '2026-05-15T09:00',
      dueUtcMs: Date.UTC(2026, 4, 15, 9, 0, 0),
      startTz: 'UTC',
      facets: {
        recurrences: {
          rule: { frequency: 'weekly', interval: 1, anchorMode: 'fixed_schedule' },
        },
      },
    });
    const activeChild = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Enfant actif bloquant',
      parentId: masterWbs.id,
      statusCode: 'active',
    });
    await env.client.upsertRecord(masterWbs);
    await env.client.upsertRecord(activeChild);

    const blockedMaster = await env.bus.dispatch({
      kind: 'record.complete_recurrence',
      targetCarnetId: env.carnetId,
      seriesRecordId: masterWbs.id,
      idempotencyKey: occKey(masterWbs.id, '2026-05-15', 0),
      completedAtMs: Date.UTC(2026, 4, 15, 10, 0, 0),
    });
    assert.equal(blockedMaster.ok, false, 'C1-2 : maître récurrent bloqué par enfant actif');
    if (!blockedMaster.ok) {
      assert.equal(blockedMaster.code, 'VALIDATION_ERROR');
      assert.equal(blockedMaster.whyKey, 'notify.wbs_parent_blocked_why');
    }

    // En dispatchBatch fermant l'enfant + complétant le maître -> autorisé !
    const batchAllowed = await env.bus.dispatchBatch({
      batchId: generateUuidV7(env.nextNow()),
      carnetId: env.carnetId,
      labelKey: 'undo.batch',
      commands: [
        {
          kind: 'record.update',
          targetCarnetId: env.carnetId,
          recordId: activeChild.id,
          patch: { statusCode: 'termine' },
        },
        {
          kind: 'record.complete_recurrence',
          targetCarnetId: env.carnetId,
          seriesRecordId: masterWbs.id,
          idempotencyKey: occKey(masterWbs.id, '2026-05-15', 0),
          completedAtMs: Date.UTC(2026, 4, 15, 10, 0, 0),
        },
      ],
    });
    assert.equal(batchAllowed.ok, true);

    // 2. Q9 Option 2 + C1-10 : 5 statuts ouverts conservés sur le maître + clone historique H ponctuel pur
    const openStatuses = ['active', 'nouveau', 'en_attente', 'bloque', 'reporte'] as const;
    for (const status of openStatuses) {
      const m = makeRecord(env.carnetId, {
        id: generateUuidV7(env.nextNow()),
        title: `Série ${status}`,
        statusCode: status,
        timeMode: 'zoned',
        dueLocal: '2026-06-01T10:00',
        dueUtcMs: Date.UTC(2026, 5, 1, 10, 0, 0),
        startTz: 'UTC',
        facets: {
          recurrences: {
            rule: { frequency: 'weekly', interval: 1, anchorMode: 'fixed_schedule' },
          },
        },
      });
      await env.client.upsertRecord(m);

      const res = await env.bus.dispatch({
        kind: 'record.complete_recurrence',
        targetCarnetId: env.carnetId,
        seriesRecordId: m.id,
        idempotencyKey: occKey(m.id, '2026-06-01', 0),
        completedAtMs: Date.UTC(2026, 5, 1, 11, 0, 0),
      });
      assert.equal(res.ok, true, `Complétion réussie pour statut ouvert ${status}`);

      const advanced = (await env.client.getRecord(m.id)).record!;
      assert.equal(advanced.id, m.id, 'Le maître conserve son ID');
      assert.equal(advanced.statusCode, status, `Le maître conserve son statut ouvert ${status}`);
      assert.equal(advanced.dueLocal?.slice(0, 10), '2026-06-08');

      const all = (await env.client.queryRecords({ ownerCarnetId: env.carnetId, limit: 200, offset: 0 })).page.items;
      const cloneH = all.find((r) => r.id !== m.id && r.title === `Série ${status}` && r.statusCode === 'termine')!;
      assert.ok(cloneH, `Clone historique H créé pour ${status}`);
      assert.equal(cloneH.recurrenceOriginKey, null, 'Q9 Option 2 : clone H ponctuel pur (recurrenceOriginKey: null)');
      assert.equal(cloneH.facets.recurrences, undefined, 'Q9 Option 2 : clone H sans facets.recurrences');
      assert.equal((cloneH.facets.core as Record<string, unknown>)?.statusBeforeComplete, status);

      // Undo restaure maître d'origine et retire H
      assert.equal((await env.bus.undo(env.carnetId)).ok, true);
      assert.equal((await env.client.getRecord(m.id)).record!.dueLocal?.slice(0, 10), '2026-06-01');
      assert.equal((await env.client.getRecord(cloneH.id)).record, null);
    }

    // 3. C1-10 : avancement intra-jour occurrencesPerDay = 3 avec endRule count = 5
    const intraMaster = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Prise médicament',
      statusCode: 'en_attente',
      timeMode: 'zoned',
      dueLocal: '2026-07-01T08:00',
      dueUtcMs: Date.UTC(2026, 6, 1, 8, 0, 0),
      startTz: 'UTC',
      facets: {
        recurrences: {
          rule: {
            frequency: 'daily',
            interval: 1,
            occurrencesPerDay: 3,
            anchorMode: 'fixed_schedule',
            endRule: { kind: 'count', maxOccurrences: 5 },
          },
        },
      },
    });
    await env.client.upsertRecord(intraMaster);

    // 1re prise du 2026-07-01 -> reste sur 2026-07-01, intraDayIndex = 1
    assert.equal(
      (
        await env.bus.dispatch({
          kind: 'record.complete_recurrence',
          targetCarnetId: env.carnetId,
          seriesRecordId: intraMaster.id,
          idempotencyKey: occKey(intraMaster.id, '2026-07-01', 0),
          completedAtMs: Date.UTC(2026, 6, 1, 8, 30, 0),
        })
      ).ok,
      true
    );
    let cur = (await env.client.getRecord(intraMaster.id)).record!;
    assert.equal(cur.dueLocal?.slice(0, 10), '2026-07-01');
    assert.equal(cur.statusCode, 'en_attente');
    assert.equal((cur.facets.recurrences as Record<string, unknown>).intraDayIndex, 1);

    // 2e prise -> reste sur 2026-07-01, intraDayIndex = 2
    assert.equal(
      (
        await env.bus.dispatch({
          kind: 'record.complete_recurrence',
          targetCarnetId: env.carnetId,
          seriesRecordId: intraMaster.id,
          idempotencyKey: occKey(intraMaster.id, '2026-07-01', 0),
          completedAtMs: Date.UTC(2026, 6, 1, 13, 0, 0),
        })
      ).ok,
      true
    );
    cur = (await env.client.getRecord(intraMaster.id)).record!;
    assert.equal(cur.dueLocal?.slice(0, 10), '2026-07-01');
    assert.equal((cur.facets.recurrences as Record<string, unknown>).intraDayIndex, 2);

    // 3e prise -> bascule au 2026-07-02, intraDayIndex = 0
    assert.equal(
      (
        await env.bus.dispatch({
          kind: 'record.complete_recurrence',
          targetCarnetId: env.carnetId,
          seriesRecordId: intraMaster.id,
          idempotencyKey: occKey(intraMaster.id, '2026-07-01', 0),
          completedAtMs: Date.UTC(2026, 6, 1, 20, 0, 0),
        })
      ).ok,
      true
    );
    cur = (await env.client.getRecord(intraMaster.id)).record!;
    assert.equal(cur.dueLocal?.slice(0, 10), '2026-07-02');
    assert.equal((cur.facets.recurrences as Record<string, unknown>).intraDayIndex, 0);

    // 4. Verrou noyau Q9 Option 2 : rejet de toute tentative de compléter une non-maître
    const rejectOccIdx = await env.bus.dispatch({
      kind: 'record.complete_recurrence',
      targetCarnetId: env.carnetId,
      seriesRecordId: intraMaster.id,
      idempotencyKey: occKey(intraMaster.id, '2026-07-02', 1),
      completedAtMs: Date.UTC(2026, 6, 2, 9, 0, 0),
    });
    assert.equal(rejectOccIdx.ok, false, 'Rejet occIdx !== 0');
    if (!rejectOccIdx.ok) assert.equal(rejectOccIdx.code, 'VALIDATION_ERROR');

    const rejectOriginMismatch = await env.bus.dispatch({
      kind: 'record.complete_recurrence',
      targetCarnetId: env.carnetId,
      seriesRecordId: intraMaster.id,
      idempotencyKey: occKey(intraMaster.id, '2026-07-09', 0),
      completedAtMs: Date.UTC(2026, 6, 9, 9, 0, 0),
    });
    assert.equal(rejectOriginMismatch.ok, false, 'Rejet originDate différente de la date maître');
    if (!rejectOriginMismatch.ok) assert.equal(rejectOriginMismatch.code, 'VALIDATION_ERROR');

    const detachedExc = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Exception détachée',
      recurrenceOriginKey: `${intraMaster.id}|2026-07-03|1`,
      dueLocal: '2026-07-03T08:00',
      dueUtcMs: Date.UTC(2026, 6, 3, 8, 0, 0),
      startTz: 'UTC',
      facets: { recurrences: { rule: { frequency: 'daily', interval: 1 } } },
    });
    await env.client.upsertRecord(detachedExc);
    const rejectDetached = await env.bus.dispatch({
      kind: 'record.complete_recurrence',
      targetCarnetId: env.carnetId,
      seriesRecordId: detachedExc.id,
      idempotencyKey: occKey(detachedExc.id, '2026-07-03', 0),
      completedAtMs: Date.UTC(2026, 6, 3, 9, 0, 0),
    });
    assert.equal(rejectDetached.ok, false, 'Rejet record avec recurrenceOriginKey !== null');
  } finally {
    env.dispose();
  }
});

test('C1-16, C1-17 & C3-12 — garde MODULE_DISABLED, import dynamique commandBusRecurrenceHelpers et purge Zéro Trace', async () => {
  const env = await createKernelEnv({ enabledModules: ['priorites', 'durees'] });
  try {
    // 1. C1-17 : vérification statique zéro import statique de commandBusRecurrenceHelpers.ts
    const busSource = fs.readFileSync(path.join(process.cwd(), 'src/kernel/commandBus.ts'), 'utf8');
    assert.equal(
      /from\s+['"]\.\/commandBusRecurrenceHelpers\.ts['"]/.test(busSource),
      false,
      'C1-17 : aucun import statique de commandBusRecurrenceHelpers.ts dans commandBus.ts'
    );
    assert.equal(
      busSource.includes("import('./commandBusRecurrenceHelpers.ts')"),
      true,
      'C1-17 : chargement dynamique await import() présent'
    );

    // 2. C1-16 : MODULE_DISABLED sur complete_recurrence & detach_recurrence quand recurrences absente
    const series = makeRecord(env.carnetId, {
      id: generateUuidV7(env.nextNow()),
      title: 'Série bloquée',
      dueLocal: '2026-06-01T09:00',
      dueUtcMs: Date.UTC(2026, 5, 1, 9, 0, 0),
      startTz: 'UTC',
      facets: { recurrences: { rule: { frequency: 'weekly', interval: 1 } } },
    });
    await env.client.upsertRecord(series);

    const compDisabled = await env.bus.dispatch({
      kind: 'record.complete_recurrence',
      targetCarnetId: env.carnetId,
      seriesRecordId: series.id,
      idempotencyKey: occKey(series.id, '2026-06-01', 0),
      completedAtMs: Date.UTC(2026, 5, 1, 10, 0, 0),
    });
    assert.equal(compDisabled.ok, false);
    if (!compDisabled.ok) assert.equal(compDisabled.code, 'MODULE_DISABLED');

    const detachDisabled = await env.bus.dispatch({
      kind: 'record.detach_recurrence',
      targetCarnetId: env.carnetId,
      seriesRecordId: series.id,
      idempotencyKey: occKey(series.id, '2026-06-08', 1),
      overridePatch: { title: 'Modifiée' },
    });
    assert.equal(detachDisabled.ok, false);
    if (!detachDisabled.ok) assert.equal(detachDisabled.code, 'MODULE_DISABLED');

    // 3. C3-12 : brique.purge_zero_trace nettoie briqueConfigs, customPriorities, defaultPriority & defaultDurationMinutes
    const purgePrio = await env.bus.dispatch({
      kind: 'brique.purge_zero_trace',
      targetCarnetId: env.carnetId,
      carnetId: env.carnetId,
      briqueId: 'priorites',
      confirmedDoubleCheck: true,
    });
    assert.equal(purgePrio.ok, true);

    const purgeDurees = await env.bus.dispatch({
      kind: 'brique.purge_zero_trace',
      targetCarnetId: env.carnetId,
      carnetId: env.carnetId,
      briqueId: 'durees',
      confirmedDoubleCheck: true,
    });
    assert.equal(purgeDurees.ok, true);

    const cleanSpace = (await env.client.getSpace(env.carnetId)).space!;
    const payload = cleanSpace.payload as Record<string, unknown>;
    const briqueConfigs = (payload.briqueConfigs ?? {}) as Record<string, unknown>;
    assert.equal(payload.customPriorities, undefined, 'C3-12 : customPriorities supprimé');
    assert.equal(payload.defaultPriority, undefined, 'C3-12 : defaultPriority supprimé');
    assert.equal(payload.defaultDurationMinutes, undefined, 'C3-12 : defaultDurationMinutes supprimé');
    assert.equal(briqueConfigs.priorites, undefined, 'C3-12 : briqueConfigs.priorites supprimé');
    assert.equal(briqueConfigs.durees, undefined, 'C3-12 : briqueConfigs.durees supprimé');
  } finally {
    env.dispose();
  }
});

test('C4-10, C5-10 & C5-12 — pwaAndTabsController : beforeinstallprompt, reg.update() cooldown et syncDictionaryLabels multi-Carnets', async () => {
  const harness = installDomHarness();
  const env = await createKernelEnv({ enabledModules: ['priorites'] });
  let controller: ReturnType<typeof createPwaAndTabsController> | null = null;
  try {
    await env.client.upsertSpace({
      ...env.carnet,
      payload: {
        ...env.carnet.payload,
        customFields: [
          {
            fieldId: 'client_ref',
            type: 'text',
            customLabel: 'Référence Client',
            customDescription: 'Code client du projet',
          },
        ],
      },
    });
    const carnet2Id = generateUuidV7(env.nextNow());
    await env.client.upsertSpace(
      makeSpace({
        id: carnet2Id,
        kind: 'carnet',
        name: 'Carnet Secondaire',
        payload: {
          enabledModules: ['durees'],
          customFields: [
            {
              fieldId: 'montant_ttc',
              type: 'number',
              customLabel: 'Montant TTC',
              customDescription: 'Budget estimé',
            },
          ],
        },
      })
    );

    const syncedLabelsHistory: DataDictionaryLabelMap[] = [];
    const wrappedPort = {
      init: (dbName?: string, opts?: { readonly appVersion?: string }) => env.client.init(dbName, opts),
      shutdownForHandoff: () => env.client.shutdownForHandoff(),
      getSpace: (spaceId: 'app_global_preferences') => env.client.getSpace(spaceId),
      listSpaces: (kind?: SpaceKind, inc?: boolean) => env.client.listSpaces(kind, inc),
      getDeviceKv: <T extends JsonValue>(k: string) => env.client.getDeviceKv<T>(k),
      async syncDictionaryLabels(labels: DataDictionaryLabelMap): Promise<void> {
        syncedLabelsHistory.push(labels);
        await env.client.syncDictionaryLabels(labels);
      },
    };

    const winListeners = new Map<string, Set<(ev: Event) => void>>();
    const fakeWin: PwaEventTargetLike = {
      addEventListener(type, fn) {
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type)!.add(fn);
      },
      removeEventListener(type, fn) {
        winListeners.get(type)?.delete(fn);
      },
    };

    let updateCalls = 0;
    const swContainer: ServiceWorkerContainerLike = {
      controller: { postMessage() {} },
      async register() {
        return {
          active: { postMessage() {} },
          async update() {
            updateCalls += 1;
          },
        };
      },
    };

    let nowMs = 1_000_000;
    let online = true;
    const bannerHost = harness.document.createElement('div');
    const blockedHost = harness.document.createElement('div');
    harness.document.body.appendChild(bannerHost);
    harness.document.body.appendChild(blockedHost);

    let visibilityState: 'visible' | 'hidden' = 'visible';
    Object.defineProperty(harness.document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });

    const installEvents: Array<{ canPromptInstall: boolean; isInstalled: boolean }> = [];
    controller = createPwaAndTabsController({
      dataWorkerClient: wrappedPort,
      dataDictionary: createDataDictionary(i18n),
      bannerContainer: bannerHost as unknown as HTMLElement,
      blockedContainer: blockedHost as unknown as HTMLElement,
      onDatabaseReady: () => {},
      opfsProbe: createReadyProbe(),
      serviceWorker: swContainer,
      isSecureContext: true,
      skipSwRegistration: false,
      doc: harness.document as unknown as Document,
      win: fakeWin,
      now: () => nowMs,
      swUpdateCooldownMs: 60_000,
      isOnline: () => online,
    });
    const unsubInstall = controller.subscribeInstallAvailability((st) => installEvents.push(st));

    await controller.start();

    // C5-12 : les customFields des 2 Carnets actifs ont été synchronisés dans syncDictionaryLabels
    assert.ok(syncedLabelsHistory.length >= 1, 'syncDictionaryLabels appelé au boot');
    const lastLabels = syncedLabelsHistory[syncedLabelsHistory.length - 1];
    assert.equal(lastLabels['client_ref']?.shortLabel, 'Référence Client');
    assert.equal(lastLabels['montant_ttc']?.shortLabel, 'Montant TTC');

    // C4-10 : beforeinstallprompt capturé -> preventDefault() -> promptInstall()
    assert.equal(controller.canPromptInstall(), false);
    assert.equal(await controller.promptInstall(), 'unavailable');

    let prevented = false;
    let promptCalled = 0;
    const installEv = {
      preventDefault() {
        prevented = true;
      },
      async prompt() {
        promptCalled += 1;
      },
      userChoice: Promise.resolve({ outcome: 'accepted' as const }),
    } as unknown as BeforeInstallPromptEventLike;

    for (const fn of Array.from(winListeners.get('beforeinstallprompt') ?? [])) fn(installEv);
    assert.equal(prevented, true, 'preventDefault() appelé sur beforeinstallprompt');
    assert.equal(controller.canPromptInstall(), true);
    assert.equal(installEvents[installEvents.length - 1]?.canPromptInstall, true);

    const outcome = await controller.promptInstall();
    assert.equal(outcome, 'accepted');
    assert.equal(promptCalled, 1);
    assert.equal(controller.isAppInstalled(), true);
    assert.equal(controller.canPromptInstall(), false);
    unsubInstall();

    // C5-10 (Q22) : visibilitychange déclenche reg.update() en ligne, bloqué hors-ligne et borné par cooldown
    const emitVis = () => {
      harness.document.dispatchEvent(new MockEvent('visibilitychange'));
    };

    online = false;
    visibilityState = 'visible';
    emitVis();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(updateCalls, 0, 'Hors-ligne : reg.update() non appelé');

    online = true;
    emitVis();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(updateCalls, 1, 'Retour visible en ligne : 1er reg.update() déclenché');

    // Dans la fenêtre cooldown (30s < 60s) -> bloqué
    nowMs += 30_000;
    emitVis();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(updateCalls, 1, 'Cooldown actif : reg.update() ignoré');

    // Force bypass le cooldown
    assert.equal(await controller.checkForPwaUpdate({ force: true }), true);
    assert.equal(updateCalls, 2);

    // Après expiration du cooldown (+65s) -> autorisé à nouveau
    nowMs += 65_000;
    emitVis();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(updateCalls, 3, 'Après cooldown : reg.update() à nouveau autorisé');
  } finally {
    controller?.dispose();
    env.dispose();
    harness.cleanup();
  }
});
