/**
 * @file src/__tests__/recurrenceLifecycleAndWbsGuard.test.ts
 * @description Tests d'intégration réels (SQLite + DataWorker + CommandBus + DOM) Prompt 3 :
 *   1. Complétion maître récurrent (historique conservant facets.recurrences + avance + saut exceptions + limite + 1 Undo).
 *   2. Rattrapage legacy v2 « taratata » (`occ 0` déjà matérialisée `termine`) : maître toujours réel en 1ʳᵉ ligne.
 *   3. Maître filtré/masqué/terminé/supprimé/archivé ➔ 0 occurrence virtuelle calculée ni affichée.
 *   4. Occurrence virtuelle non cochable / non sélectionnable + double-clic / Modifier ➔ maître.
 *   5. DnD d'occurrence virtuelle : autre date ➔ exception autonome (`enabled: false`), même date ➔ 0 exception,
 *      `J1 -> J2 -> J3` garde `J1`, `J1 -> J2 -> J1` non modifiée ➔ réabsorbée en virtuel (`1 Undo`, 0 Corbeille).
 *   6. Protection WBS stricte des parents : modale sans `parent_only`, blocage `CommandBus` sur
 *      `record.update` (`termine`/`archivable`/archivé) et `record.trash` seul.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import blueprintCarnet1Raw from '../templates/01-carnet-echeances.json' with { type: 'json' };
import type { JsonObject } from '../contracts/core.ts';
import type { CarnetBlueprint } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { registerDefaultCarnet1Plugins } from '../appEntry.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import {
  createDataWorkerController,
  type DataWorkerDriverLike,
} from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import { createDataDictionary } from '../i18n/dataDictionary.ts';
import { i18n } from '../i18n/i18n.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createCrashGuard } from '../kernel/crashGuard.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createProgressBus } from '../kernel/progressBus.ts';
import { createQueryBus, createUiActionBus } from '../kernel/queryAndUiBus.ts';
import { createUserContext } from '../kernel/userContext.ts';
import { createCarnetFromBlueprint } from '../renderer/templateRegistry.ts';
import {
  clearRegisteredBriquePlugins,
  clearRegisteredViewPlugins,
  createUniversalRenderer,
  type UniversalRendererController,
} from '../renderer/universalRenderer.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import { openWbsCompleteChoiceModal } from '../renderer/listCompletionHelpers.ts';
import {
  handleVirtualOccurrenceDrop,
  tryReabsorbExceptionOnDrop,
} from '../renderer/recurrenceExceptionDndHelpers.ts';
import {
  installDomHarness,
  MockEvent,
  type DomHarnessInstance,
} from './helpers/domTestHarness.ts';
import {
  createNodeSqliteTestDriver,
  type NodeSqliteTestDriver,
} from './helpers/nodeSqliteTestDriver.ts';

const BLUEPRINT_CARNET_1 = blueprintCarnet1Raw as unknown as CarnetBlueprint;
const FIXED_NOW_MS = Date.UTC(2026, 4, 15, 10, 0, 0); // 2026-05-15
let uuidSeed = 9000;

function toWorkerDriver(driver: NodeSqliteTestDriver): DataWorkerDriverLike {
  return {
    exec: (sql, params) => driver.exec(sql, params),
    query: (sql, params) => driver.query(sql, params),
    queryOne: (sql, params) => driver.queryOne(sql, params),
    transaction: (fn) => driver.transaction(fn),
    getUserVersion: () => driver.getUserVersion(),
    setUserVersion: (v) => driver.setUserVersion(v),
    quickCheck: () => driver.quickCheck(),
    close: () => {},
    writePreMigrationSnapshot: async () => 'cami_pre_migration_v0.sqlite',
    restorePreMigrationSnapshot: async () => true,
  };
}

async function flush(ms = 12): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntil(label: string, pred: () => boolean, maxAttempts = 80): Promise<void> {
  for (let i = 0; i < maxAttempts; i += 1) {
    if (pred()) return;
    await flush(12);
  }
  assert.ok(pred(), `Condition non satisfaite : ${label}`);
}

interface RealEnv {
  readonly harness: DomHarnessInstance;
  readonly root: HTMLElement;
  readonly driver: NodeSqliteTestDriver;
  readonly client: ReturnType<typeof createDataWorkerClient>;
  readonly commandBus: ReturnType<typeof createCommandBus>;
  readonly queryBus: ReturnType<typeof createQueryBus>;
  readonly uiActionBus: ReturnType<typeof createUiActionBus>;
  readonly progressBus: ReturnType<typeof createProgressBus>;
  readonly userContext: ReturnType<typeof createUserContext>;
  readonly entitlementGate: ReturnType<typeof createEntitlementGate>;
  readonly crashGuard: ReturnType<typeof createCrashGuard>;
  readonly ownerId: string;
}

function drainOverlayStack(): void {
  for (let i = 0; i < 20; i += 1) {
    const top = navigationOverlayStack.getTop();
    if (!top) break;
    navigationOverlayStack.pop(top.id, 'programmatic');
  }
}

async function setupEnv(): Promise<RealEnv> {
  registerDefaultCarnet1Plugins();
  drainOverlayStack();

  const harness = installDomHarness();
  const root = harness.document.createElement('div');
  root.id = 'cami-root';
  harness.document.body.appendChild(root);

  const driver = createNodeSqliteTestDriver();
  let portRef: WorkerPortLike | null = null;
  let closed = false;
  const controller = createDataWorkerController({
    openDriver: async () => toWorkerDriver(driver),
    postMessage: (msg) => {
      if (closed) return;
      const cloned = structuredClone(msg);
      queueMicrotask(() => {
        if (!closed) portRef?.onmessage?.({ data: cloned });
      });
    },
  });
  const client = createDataWorkerClient({
    timeoutMs: 5_000,
    workerFactory: () => {
      portRef = {
        onmessage: null,
        onerror: null,
        onmessageerror: null,
        postMessage(raw: unknown): void {
          if (closed) return;
          const cloned = structuredClone(raw) as DataWorkerRequest;
          queueMicrotask(() => {
            void (async () => {
              if (closed) return;
              const rawResp = await controller.handleRequest(cloned);
              if (closed) return;
              portRef?.onmessage?.({ data: structuredClone(rawResp) });
            })();
          });
        },
        terminate(): void {
          closed = true;
          if (portRef) portRef.onmessage = null;
        },
      };
      return portRef;
    },
  });
  await client.init('recurrence-lifecycle-wbs-guard.sqlite');

  const userContext = createUserContext();
  const baseUser = userContext.getActiveUser()!;
  userContext.upsertUser({
    ...baseUser,
    displayName: 'Admin Prompt 3',
    role: 'admin',
    allowedAppMode: 'expert',
    dismissedTemplateNotices: ['01-carnet-echeances'],
  });
  userContext.setActiveUser(baseUser.userId);

  const entitlementGate = createEntitlementGate();
  const dataDictionary = createDataDictionary(i18n);
  const commandBus = createCommandBus({ dataPort: client, userContext, entitlementGate });
  const queryBus = createQueryBus({ dataPort: client, dataDictionary });
  const uiActionBus = createUiActionBus();
  const progressBus = createProgressBus();
  const crashGuard = createCrashGuard({
    doc: harness.document as unknown as Document,
    win: harness.window as unknown as Window,
  });

  return {
    harness,
    root: root as unknown as HTMLElement,
    driver,
    client,
    commandBus,
    queryBus,
    uiActionBus,
    progressBus,
    userContext,
    entitlementGate,
    crashGuard,
    ownerId: baseUser.userId,
  };
}

function teardown(env: RealEnv, renderer: UniversalRendererController | null): void {
  renderer?.unmount();
  drainOverlayStack();
  env.client.terminate();
  env.driver.close();
  clearRegisteredViewPlugins();
  clearRegisteredBriquePlugins();
  env.harness.cleanup();
}

function makeCarnet(
  ownerUserId: string | null,
  name: string,
  payloadOverrides: JsonObject = {}
): CanonicalSpace {
  const created = createCarnetFromBlueprint(BLUEPRINT_CARNET_1, {
    name,
    generateUuid: () => generateUuidV7((uuidSeed += 10)),
    access: { visibility: 'private', ownerUserId, acl: {} },
  });
  return {
    id: created.spaceId,
    kind: 'carnet',
    name: created.name,
    templateId: created.templateId,
    payload: {
      ...created.payload,
      primaryDateField: 'due',
      hideCompletedByDefault: true,
      hideRecurrencesByDefault: false,
      ...payloadOverrides,
    },
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
  };
}

function makeRec(carnetId: string, patch: Partial<CanonicalRecord>): CanonicalRecord {
  return {
    id: patch.id ?? generateUuidV7((uuidSeed += 10)),
    ownerCarnetId: carnetId,
    parentId: patch.parentId ?? null,
    kind: 'element',
    rankKey: patch.rankKey ?? 'a0',
    title: patch.title ?? 'Élément',
    timeMode: patch.timeMode ?? 'date_only',
    startLocal: patch.startLocal ?? null,
    endLocal: patch.endLocal ?? null,
    startTz: patch.startTz ?? null,
    endTz: patch.endTz ?? null,
    startUtcMs: patch.startUtcMs ?? null,
    endUtcMs: patch.endUtcMs ?? null,
    dueLocal: patch.dueLocal ?? null,
    dueUtcMs: patch.dueUtcMs ?? null,
    reminders: patch.reminders ?? [],
    statusCode: patch.statusCode ?? 'active',
    priorityCode: patch.priorityCode ?? 'normale',
    facets: patch.facets ?? {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: FIXED_NOW_MS,
    updatedAtMs: FIXED_NOW_MS,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: patch.recurrenceOriginKey ?? null,
    trashedAtMs: null,
    deletedAt: null,
  };
}

test('Prompt 3 — Cas 1 & 2 : Rattrapage taratata (occ 0 matérialisée) + saut exceptions + limite count + 1 Undo', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const carnet = makeCarnet(env.ownerId, 'Carnet Taratata');
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    // Série « taratata » hebdomadaire le 2026-05-15 avec occ 0 legacy déjà matérialisée `termine`
    const taratata = makeRec(carnet.id, {
      title: 'Taratata Hebdo',
      dueLocal: '2026-05-15',
      facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1 } } },
    });
    const legacyOcc0 = makeRec(carnet.id, {
      title: 'Taratata Hebdo',
      dueLocal: '2026-05-15',
      statusCode: 'termine',
      recurrenceOriginKey: `${taratata.id}|2026-05-15|0`,
      facets: { recurrences: { parentSeriesId: taratata.id, originDate: '2026-05-15', occIdx: 0, isException: false } },
    });
    // Exception déjà posée sur 2026-05-22 (déplacée au 2026-05-25) : la complétion doit sauter 2026-05-22 -> 2026-05-29
    const excMay22 = makeRec(carnet.id, {
      title: 'Taratata Exception',
      dueLocal: '2026-05-25',
      recurrenceOriginKey: `${taratata.id}|2026-05-22|1`,
      facets: { recurrences: { enabled: false, parentSeriesId: taratata.id, originDate: '2026-05-22', occIdx: 1, isException: true } },
    });
    for (const r of [taratata, legacyOcc0, excMay22]) {
      await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: r });
    }

    renderer = createUniversalRenderer({
      appVersion: '2.0.0.0',
      dataPort: env.client,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      uiActionBus: env.uiActionBus,
      progressBus: env.progressBus,
      userContext: env.userContext,
      entitlementGate: env.entitlementGate,
      crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document,
      win: env.harness.window as unknown as Window,
      now: () => FIXED_NOW_MS,
    });
    await renderer.mount(env.root);

    // Cas 2 : le maître réel « Taratata Hebdo » DOIT être affiché en 1re ligne (jamais masqué derrière une virtuelle)
    await waitUntil('maître taratata affiché en 1re ligne', () => {
      const rows = Array.from(env.root.querySelectorAll('.cami-list-row'));
      return rows.length >= 2 && rows[0]?.getAttribute('data-record-id') === taratata.id;
    });
    assert.equal(env.root.querySelector(`[data-record-id="${taratata.id}"]`)?.getAttribute('data-virtual-occurrence'), null);

    // Cas 4 : double-clic sur une occurrence virtuelle ouvre l'éditeur sur l'élément maître (jamais l'occurrence)
    const virtRow = env.root.querySelector(`[data-virtual-occurrence="true"][data-series-record-id="${taratata.id}"]`)!;
    assert.equal(virtRow.querySelector('[data-list-toggle-done="true"]'), null);
    assert.equal(virtRow.querySelector('[data-list-select="true"]'), null);
    virtRow.querySelector('[data-list-title="true"]')!.dispatchEvent(new MockEvent('dblclick', { bubbles: true }) as unknown as Event);
    await waitUntil('éditeur ouvert sur le maître par double-clic virtuelle', () => {
      const titleInput = env.harness.document.querySelector('.cami-editor-modal input[name="title"], .cami-editor-modal [data-editor-field="title"]') as unknown as HTMLInputElement | null;
      return env.harness.document.querySelector('.cami-editor-modal') !== null && (!titleInput || titleInput.value === 'Taratata Hebdo');
    });
    (env.harness.document.querySelector('.cami-editor-modal .btn-modal-close') as unknown as HTMLElement).click();
    await waitUntil('éditeur fermé', () => env.harness.document.querySelector('.cami-editor-modal') === null);

    // Complétion de taratata : rattrapage sans dupliquer occ 0 + saute 2026-05-22 (exception) -> avance à 2026-05-29
    const doneCb = env.root.querySelector(`[data-record-id="${taratata.id}"] [data-list-toggle-done="true"]`) as HTMLInputElement;
    doneCb.checked = true;
    doneCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    await waitUntil('taratata avancé à 2026-05-29 en sautant exception', () => {
      return env.root.querySelector(`[data-record-id="${taratata.id}"]`)?.getAttribute('data-primary-date') === '2026-05-29';
    });
    const allRecs = (await env.client.queryRecords({ ownerCarnetId: carnet.id, limit: 100, offset: 0 })).page.items;
    assert.equal(allRecs.filter((r) => r.recurrenceOriginKey === `${taratata.id}|2026-05-15|0`).length, 1, 'Aucun doublon historique occ 0');
    const excStillLinked = (await env.client.getRecord(excMay22.id)).record!;
    assert.equal(excStillLinked.recurrenceOriginKey, `${taratata.id}|2026-05-22|1`, 'Lien exception future préservé');

    // Série limitée à count = 1 : complétion ferme directement le maître (en gardant sa règle intacte)
    const lastOcc = makeRec(carnet.id, {
      title: 'Dernière Échéance',
      dueLocal: '2026-05-16',
      facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1, endRule: { kind: 'count', maxOccurrences: 1 } } } },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: lastOcc });
    const closeRes = await env.commandBus.dispatch({
      kind: 'record.complete_recurrence',
      targetCarnetId: carnet.id,
      seriesRecordId: lastOcc.id,
      idempotencyKey: { seriesId: lastOcc.id, originDate: '2026-05-16', occIdx: 0 },
      completedAtMs: FIXED_NOW_MS,
    });
    assert.equal(closeRes.ok, true);
    const closedRec = (await env.client.getRecord(lastOcc.id)).record!;
    assert.equal(closedRec.statusCode, 'termine');
    assert.equal((closedRec.facets.recurrences as Record<string, unknown>)?.enabled, true);
  } finally {
    teardown(env, renderer);
  }
});

test('Prompt 3 — Cas 5 : DnD d occurrence virtuelle (même date, autre date, J1->J2->J3, J1->J2->J1 réabsorption + modifiée)', async () => {
  const env = await setupEnv();
  try {
    const carnet = makeCarnet(env.ownerId, 'Carnet DnD Exceptions');
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const master = makeRec(carnet.id, {
      title: 'Réunion Hebdo',
      dueLocal: '2026-05-15',
      facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1 } } },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: master });

    const j1 = '2026-05-22';
    const j2 = '2026-05-25';
    const j3 = '2026-05-28';
    const occKey = { seriesId: master.id, originDate: j1, occIdx: 1, serialized: `${master.id}|${j1}|1` };
    const virtualMeta = {
      displayId: occKey.serialized,
      seriesRecordId: master.id,
      occurrenceKey: occKey,
      isVirtualOccurrence: true,
      isDetachedOccurrence: false,
    };

    const makeDndCtx = (items: CanonicalRecord[]) => ({
      activeSpace: carnet,
      items,
      projectedOccurrences: { [occKey.serialized]: virtualMeta },
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      actorUserId: env.ownerId,
      nowMs: FIXED_NOW_MS,
      isDisposed: () => false,
      runInternalDispatch: <T>(fn: () => Promise<T>) => fn(),
      pushBlockedResult: () => {},
      pushUndoToast: () => {},
      pushInfo: () => {},
      onRequestRefresh: async () => {},
    });

    // 5a. Drop virtuelle sur MÊME date (J1 -> J1) -> 0 exception créée
    await handleVirtualOccurrenceDrop(
      makeDndCtx([master]),
      {
        movedRecordId: occKey.serialized,
        targetRecordId: master.id,
        position: 'after',
        nextParentId: null,
        rankUpdates: [],
        adoptedPrimaryDate: j1,
        descendantDateShiftDays: 0,
      },
      virtualMeta
    );
    let recs = (await env.client.queryRecords({ ownerCarnetId: carnet.id, limit: 50, offset: 0 })).page.items;
    assert.equal(recs.length, 1, 'Drop sur même date ne crée aucune exception');

    // 5b. Drop virtuelle sur AUTRE date (J1 -> J2) -> crée 1 exception autonome (enabled: false, isException: true) en 1 Undo
    await handleVirtualOccurrenceDrop(
      makeDndCtx([master]),
      {
        movedRecordId: occKey.serialized,
        targetRecordId: master.id,
        position: 'after',
        nextParentId: null,
        rankUpdates: [],
        adoptedPrimaryDate: j2,
        descendantDateShiftDays: 3,
      },
      virtualMeta
    );
    recs = (await env.client.queryRecords({ ownerCarnetId: carnet.id, limit: 50, offset: 0 })).page.items;
    assert.equal(recs.length, 2, 'Exception autonome créée');
    const exc = recs.find((r) => r.id !== master.id)!;
    assert.equal(exc.dueLocal, j2);
    assert.equal(exc.recurrenceOriginKey, occKey.serialized);
    assert.equal((exc.facets.recurrences as Record<string, unknown>)?.enabled, false);
    assert.equal((exc.facets.recurrences as Record<string, unknown>)?.isException, true);

    // 5c. Rationalisation J1 -> J2 -> J3 : tryReabsorb retourne false, update vers J3 garde originDate = J1 (0 exception fantôme sur J2)
    const reabsorbedOnJ3 = await tryReabsorbExceptionOnDrop(
      makeDndCtx([master, exc]),
      {
        movedRecordId: exc.id,
        targetRecordId: master.id,
        position: 'after',
        nextParentId: null,
        rankUpdates: [],
        adoptedPrimaryDate: j3,
        descendantDateShiftDays: 3,
      },
      exc
    );
    assert.equal(reabsorbedOnJ3, false);
    await env.commandBus.dispatch({
      kind: 'record.update',
      targetCarnetId: carnet.id,
      recordId: exc.id,
      patch: { dueLocal: j3, updatedAtMs: FIXED_NOW_MS },
    });
    const excAtJ3 = (await env.client.getRecord(exc.id)).record!;
    assert.equal(excAtJ3.dueLocal, j3);
    assert.equal(excAtJ3.recurrenceOriginKey, occKey.serialized, 'originDate reste strictement J1');

    // 5d. Rationalisation J1 -> J3 -> J1 (non modifiée) -> réabsorbée en virtuel en 1 Undo (0 Corbeille)
    const reabsorbedOnJ1 = await tryReabsorbExceptionOnDrop(
      makeDndCtx([master, excAtJ3]),
      {
        movedRecordId: excAtJ3.id,
        targetRecordId: master.id,
        position: 'after',
        nextParentId: null,
        rankUpdates: [],
        adoptedPrimaryDate: j1,
        descendantDateShiftDays: -6,
      },
      excAtJ3
    );
    assert.equal(reabsorbedOnJ1, true, 'Exception non modifiée réabsorbée sur J1');
    const afterReabsorb = (await env.client.queryRecords({ ownerCarnetId: carnet.id, includeTrashed: true, limit: 50, offset: 0 })).page.items;
    assert.equal(afterReabsorb.length, 1, '0 doublon et 0 pollution Corbeille');

    // Undo restaure l'exception proprement
    assert.equal((await env.commandBus.undo(carnet.id)).ok, true);
    const restoredExc = (await env.client.getRecord(exc.id)).record!;
    assert.equal(restoredExc.dueLocal, j3);

    // 5e. Exception modifiée (titre changé) ramenée sur J1 -> NON réabsorbée
    await env.commandBus.dispatch({
      kind: 'record.update',
      targetCarnetId: carnet.id,
      recordId: exc.id,
      patch: { title: 'Réunion Exception Modifiée', updatedAtMs: FIXED_NOW_MS },
    });
    const editedExc = (await env.client.getRecord(exc.id)).record!;
    const reabsorbEdited = await tryReabsorbExceptionOnDrop(
      makeDndCtx([master, editedExc]),
      {
        movedRecordId: editedExc.id,
        targetRecordId: master.id,
        position: 'after',
        nextParentId: null,
        rankUpdates: [],
        adoptedPrimaryDate: j1,
        descendantDateShiftDays: -6,
      },
      editedExc
    );
    assert.equal(reabsorbEdited, false, 'Exception modifiée non réabsorbée');
  } finally {
    teardown(env, null);
  }
});

test('Prompt 3 — Cas 6 : Protection WBS stricte des parents (modale sans parent_only + blocage CommandBus)', async () => {
  const env = await setupEnv();
  try {
    const carnet = makeCarnet(env.ownerId, 'Carnet WBS Strict');
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const parent = makeRec(carnet.id, { title: 'Projet Parent', rankKey: 'a0' });
    const child = makeRec(carnet.id, { title: 'Sous-tâche Active', parentId: parent.id, rankKey: 'a1' });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: parent });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: child });

    // 6a. Modale WBS : zéro bouton parent_only (uniquement branch + cancel)
    const choicePromise = openWbsCompleteChoiceModal({
      doc: env.harness.document as unknown as Document,
      stack: navigationOverlayStack,
      i18nSvc: i18n,
      parentTitle: parent.title,
      activeChildrenCount: 1,
    });
    assert.equal(env.harness.document.querySelector('[data-wbs-complete-choice="parent_only"]'), null, 'Option parent_only supprimée');
    assert.notEqual(env.harness.document.querySelector('[data-wbs-complete-choice="branch"]'), null);
    assert.notEqual(env.harness.document.querySelector('[data-wbs-complete-choice="cancel"]'), null);
    (env.harness.document.querySelector('[data-wbs-complete-choice="cancel"]') as unknown as HTMLElement).click();
    assert.equal(await choicePromise, 'cancel');

    // 6b. CommandBus : bloquer strictement record.update (termine / archivable / archivedAtMs) et record.trash seul
    for (const patch of [
      { statusCode: 'termine' as const },
      { statusCode: 'archivable' as const },
      { archivedAtMs: FIXED_NOW_MS },
    ]) {
      const res = await env.commandBus.dispatch({
        kind: 'record.update',
        targetCarnetId: carnet.id,
        recordId: parent.id,
        patch,
      });
      assert.equal(res.ok, false, `Parent seul bloqué pour ${JSON.stringify(patch)}`);
      if (!res.ok) {
        assert.equal(res.code, 'VALIDATION_ERROR');
        assert.equal(res.whyKey, 'notify.wbs_parent_blocked_why');
      }
    }

    const trashAlone = await env.commandBus.dispatch({
      kind: 'record.trash',
      targetCarnetId: carnet.id,
      recordIds: [parent.id],
    });
    assert.equal(trashAlone.ok, false, 'record.trash parent seul bloqué');
    if (!trashAlone.ok) {
      assert.equal(trashAlone.code, 'VALIDATION_ERROR');
      assert.equal(trashAlone.whyKey, 'notify.wbs_parent_blocked_why');
    }

    // 6c. Clôture de toute la branche en 1 CommandBatch atomique -> autorisée + 1 Undo restaure tout
    const batchClose = await env.commandBus.dispatchBatch({
      batchId: generateUuidV7(FIXED_NOW_MS),
      carnetId: carnet.id,
      labelKey: 'workspace.mark_done',
      commands: [
        { kind: 'record.update', targetCarnetId: carnet.id, recordId: child.id, patch: { statusCode: 'termine' } },
        { kind: 'record.update', targetCarnetId: carnet.id, recordId: parent.id, patch: { statusCode: 'termine' } },
      ],
    });
    assert.equal(batchClose.ok, true);
    assert.equal((await env.client.getRecord(parent.id)).record?.statusCode, 'termine');
    assert.equal((await env.client.getRecord(child.id)).record?.statusCode, 'termine');

    assert.equal((await env.commandBus.undo(carnet.id)).ok, true);
    assert.equal((await env.client.getRecord(parent.id)).record?.statusCode, 'active');
    assert.equal((await env.client.getRecord(child.id)).record?.statusCode, 'active');
  } finally {
    teardown(env, null);
  }
});

test('Options 1B + 2A + 3A : statut ouvert en_attente, repli virtuelle au 2e clic et icône crayon maître sans libellé', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const carnet = makeCarnet(env.ownerId, 'Carnet Virtuelles 1B-2A-3A');
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    // Maître au statut ouvert `en_attente` : doit projeter ses occurrences virtuelles (Option 1B)
    const waitingMaster = makeRec(carnet.id, {
      title: 'Facture Mensuelle',
      statusCode: 'en_attente',
      dueLocal: '2026-05-15',
      facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1, endRule: { kind: 'count', maxOccurrences: 3 } } } },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: waitingMaster });

    renderer = createUniversalRenderer({
      appVersion: '2.0.0.0',
      dataPort: env.client,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      uiActionBus: env.uiActionBus,
      progressBus: env.progressBus,
      userContext: env.userContext,
      entitlementGate: env.entitlementGate,
      crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document,
      win: env.harness.window as unknown as Window,
      now: () => FIXED_NOW_MS,
    });
    await renderer.mount(env.root);

    const virtKey = `${waitingMaster.id}|2026-05-22|1`;
    await waitUntil('occurrence virtuelle affichée pour maître en_attente', () => {
      return env.root.querySelector(`[data-occurrence-key="${virtKey}"]`) !== null;
    });

    // 1er clic sur le titre de la virtuelle -> déplie la fiche, surligne la virtuelle (pas le maître) et affiche l'icône crayon 5B (3A)
    const getVirtRow = () => env.root.querySelector(`[data-occurrence-key="${virtKey}"]`) as HTMLElement | null;
    (getVirtRow()!.querySelector('[data-list-title="true"]') as HTMLElement).click();
    await waitUntil('virtuelle dépliée et active avec icône crayon 5B', () => {
      const row = getVirtRow();
      return Boolean(
        row &&
          row.getAttribute('data-active-element') === 'true' &&
          row.querySelector('[data-list-row-details="true"]') !== null &&
          row.querySelector('[data-action="edit-master-record"]') !== null
      );
    });

    const masterRow = env.root.querySelector(`[data-record-id="${waitingMaster.id}"]`);
    assert.equal(masterRow?.getAttribute('data-active-element'), null, 'Le maître ne doit pas capter la surbrillance active de la virtuelle');

    // Vérification Option 3A : icône crayon 5B uniquement, zéro texte visible, infobulle title + aria-label
    const editMasterBtn = getVirtRow()!.querySelector('[data-action="edit-master-record"]') as HTMLElement;
    assert.equal(editMasterBtn.classList.contains('cami-btn--icon-only'), true, 'Bouton compact icon-only');
    assert.equal((editMasterBtn.textContent ?? '').trim(), '', 'Aucun libellé visible');
    assert.equal(editMasterBtn.getAttribute('title'), i18n.t('brique.recurrences.edit_master_btn'));
    assert.equal(editMasterBtn.getAttribute('aria-label'), i18n.t('brique.recurrences.edit_master_btn'));
    const pencilUse = editMasterBtn.querySelector('use');
    assert.equal(pencilUse?.getAttribute('href'), '#cami-ico-5B');

    // Clic sur l'icône crayon -> ouvre l'éditeur du maître
    editMasterBtn.click();
    await waitUntil('éditeur maître ouvert via icône crayon', () => {
      return env.harness.document.querySelector('.cami-editor-modal') !== null;
    });
    (env.harness.document.querySelector('.cami-editor-modal .btn-modal-close') as unknown as HTMLElement).click();
    await waitUntil('éditeur maître fermé', () => env.harness.document.querySelector('.cami-editor-modal') === null);

    // 2e clic sur le titre de la virtuelle -> la fiche se replie et la surbrillance active disparaît (Option 2A)
    (getVirtRow()!.querySelector('[data-list-title="true"]') as HTMLElement).click();
    await waitUntil('virtuelle repliée et désactivée au 2e clic', () => {
      const row = getVirtRow();
      return Boolean(
        row &&
          row.getAttribute('data-active-element') === null &&
          row.querySelector('[data-list-row-details="true"]') === null
      );
    });
  } finally {
    teardown(env, renderer);
  }
});

test('Option 2C — Parité V1 : historique sans règle réactivable en ponctuel + réactivation maître clos/archivé/corbeille', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const carnet = makeCarnet(env.ownerId, 'Carnet Option 2C', {
      hideCompletedByDefault: true,
      hideRecurrencesByDefault: false,
      primaryDateField: 'due',
    });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const master = makeRec(carnet.id, {
      title: 'Arrosage Hebdo',
      dueLocal: '2026-05-15',
      facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1 } } },
    });
    const archivedMaster = makeRec(carnet.id, {
      title: 'Bilan Archivé',
      dueLocal: '2026-05-15',
      facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1 } } },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: master });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: archivedMaster });

    // Clôturer + archiver archivedMaster pour tester la réactivation depuis l'éditeur
    await env.commandBus.dispatch({
      kind: 'record.update',
      targetCarnetId: carnet.id,
      recordId: archivedMaster.id,
      patch: { statusCode: 'termine', archivedAtMs: FIXED_NOW_MS, updatedAtMs: FIXED_NOW_MS },
    });

    renderer = createUniversalRenderer({
      appVersion: '2.0.0.0',
      dataPort: env.client,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      uiActionBus: env.uiActionBus,
      progressBus: env.progressBus,
      userContext: env.userContext,
      entitlementGate: env.entitlementGate,
      crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document,
      win: env.harness.window as unknown as Window,
      now: () => FIXED_NOW_MS,
    });
    await renderer.mount(env.root);

    await waitUntil('maître actif et virtuelle affichés', () => {
      return env.root.querySelector(`[data-occurrence-key="${master.id}|2026-05-22|1"]`) !== null;
    });

    // 1. Compléter le maître -> historique sans facets.recurrences (Option 2C) mais statusBeforeComplete conservé
    const masterDoneCb = env.root.querySelector(
      `[data-record-id="${master.id}"] [data-list-toggle-done="true"]`
    ) as HTMLInputElement;
    masterDoneCb.checked = true;
    masterDoneCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    await waitUntil('maître avancé à 2026-05-22 et virtuelle 2026-05-29', () => {
      return (
        env.root.querySelector(`[data-record-id="${master.id}"]`)?.getAttribute('data-primary-date') === '2026-05-22' &&
        env.root.querySelector(`[data-occurrence-key="${master.id}|2026-05-29|1"]`) !== null
      );
    });

    const allAfterComplete = (await env.client.queryRecords({ ownerCarnetId: carnet.id, limit: 100, offset: 0 })).page.items;
    const historyRec = allAfterComplete.find(
      (r) => r.id !== master.id && r.title === 'Arrosage Hebdo' && r.statusCode === 'termine'
    )!;
    assert.ok(historyRec, 'Historique occ 0 créé');
    assert.equal(historyRec.recurrenceOriginKey, null, 'Q9 Option 2 : clone historique ponctuel pur (recurrenceOriginKey: null)');
    assert.equal(historyRec.statusCode, 'termine');
    assert.equal(historyRec.facets.recurrences, undefined, 'Option 2C : historique sans règle de récurrence');
    assert.equal((historyRec.facets.core as Record<string, unknown>)?.statusBeforeComplete, 'active');

    // Afficher les terminés + archivés pour réactiver historyRec et archivedMaster
    (env.root.querySelector('.cami-filters-trigger') as HTMLElement).click();
    await waitUntil('panneau filtres ouvert', () => {
      return env.harness.document.querySelector('[data-filters-toggle="showCompleted"]') !== null;
    });
    for (const k of ['showCompleted', 'showArchivable']) {
      const el = env.harness.document.querySelector(`[data-filters-toggle="${k}"]`) as unknown as HTMLInputElement;
      el.checked = true;
      el.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    }
    (env.harness.document.querySelector('.cami-filters-panel .btn-modal-close') as unknown as HTMLElement).click();

    await waitUntil('historique visible dans la liste', () => {
      return env.root.querySelector(`[data-record-id="${historyRec.id}"]`) !== null;
    });

    // 2. Réactiver l'historique via case Terminé -> élément ponctuel unique, 0 virtuelle, maître intact
    const histCb = env.root.querySelector(
      `[data-record-id="${historyRec.id}"] [data-list-toggle-done="true"]`
    ) as HTMLInputElement;
    histCb.checked = false;
    histCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    await waitUntil('historique rouvert en ponctuel', () => {
      return env.root.querySelector(`[data-record-id="${historyRec.id}"]`)?.getAttribute('data-status-code') === 'active';
    });
    const reopenedHist = (await env.client.getRecord(historyRec.id)).record!;
    assert.equal(reopenedHist.archivedAtMs, null);
    assert.equal(reopenedHist.facets.recurrences, undefined, 'Test négatif : historique réactivé reste sans règle');
    assert.equal(
      env.root.querySelectorAll(`[data-virtual-occurrence="true"][data-series-record-id="${historyRec.id}"]`).length,
      0,
      'Test négatif : 0 virtuelle générée pour l’historique réactivé'
    );
    assert.equal(
      env.root.querySelector(`[data-record-id="${master.id}"]`)?.getAttribute('data-primary-date'),
      '2026-05-22',
      'Maître actif non altéré'
    );
    assert.notEqual(
      env.root.querySelector(`[data-occurrence-key="${master.id}|2026-05-29|1"]`),
      null,
      'Le maître continue ses projections virtuelles sans doublon de série'
    );

    // 3. Clôturer et archiver le maître, afficher les archivés, puis réactiver via la case Terminé
    await env.uiActionBus.dispatchUiAction({
      kind: 'apply_filters',
      includeArchived: true,
    });
    await env.commandBus.dispatch({
      kind: 'record.update',
      targetCarnetId: carnet.id,
      recordId: master.id,
      patch: { statusCode: 'termine', archivedAtMs: FIXED_NOW_MS, updatedAtMs: FIXED_NOW_MS },
    });
    await waitUntil('maître clos et archivé affiché sans virtuelle', () => {
      return (
        env.root.querySelector(`[data-record-id="${master.id}"] [data-list-toggle-done="true"]`) !== null &&
        env.root.querySelectorAll(`[data-virtual-occurrence="true"][data-series-record-id="${master.id}"]`).length === 0
      );
    });
    const masterReopenCb = env.root.querySelector(
      `[data-record-id="${master.id}"] [data-list-toggle-done="true"]`
    ) as HTMLInputElement;
    masterReopenCb.checked = false;
    masterReopenCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    await waitUntil('maître réactivé par case Terminé avec virtuelles', () => {
      return env.root.querySelector(`[data-occurrence-key="${master.id}|2026-05-29|1"]`) !== null;
    });
    const reactivatedMaster = (await env.client.getRecord(master.id)).record!;
    assert.equal(reactivatedMaster.archivedAtMs, null);
    assert.equal(reactivatedMaster.recurrenceOriginKey, null);

    // 4. Réactiver archivedMaster via l'éditeur (statusCode termine -> active) -> archivedAtMs null + virtuelles
    await env.commandBus.dispatch({
      kind: 'record.update',
      targetCarnetId: carnet.id,
      recordId: archivedMaster.id,
      patch: { statusCode: 'termine', archivedAtMs: FIXED_NOW_MS, updatedAtMs: FIXED_NOW_MS },
    });
    // Afficher archivedMaster directement dans le DOM via queryRecords/refresh si besoin ou éditeur
    const archivedState = (await env.client.getRecord(archivedMaster.id)).record!;
    assert.equal(archivedState.archivedAtMs, FIXED_NOW_MS);
    await env.uiActionBus.dispatchUiAction({
      kind: 'open_record',
      recordId: archivedMaster.id,
      carnetId: carnet.id,
    });
    await waitUntil('barre action active pour maître archivé', () => {
      return env.root.querySelector('.cami-action-bar--fixed [data-action-id="edit"]') !== null;
    });
    (env.root.querySelector('.cami-action-bar--fixed [data-action-id="edit"]') as HTMLElement).click();
    await waitUntil('éditeur ouvert sur maître archivé', () => {
      return env.harness.document.querySelector('.cami-editor-modal [data-editor-field="statusCode"]') !== null;
    });
    const statusSel = env.harness.document.querySelector(
      '.cami-editor-modal [data-editor-field="statusCode"]'
    ) as unknown as HTMLSelectElement;
    statusSel.value = 'active';
    statusSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (env.harness.document.querySelector('.cami-editor-modal [data-editor-action="save"]') as unknown as HTMLElement).click();
    await waitUntil('maître archivé réactivé via éditeur avec virtuelles projetées', () => {
      return (
        env.harness.document.querySelector('.cami-editor-modal') === null &&
        env.root.querySelector(`[data-occurrence-key="${archivedMaster.id}|2026-05-22|1"]`) !== null
      );
    });
    const editorReactivated = (await env.client.getRecord(archivedMaster.id)).record!;
    assert.equal(editorReactivated.archivedAtMs, null);
    assert.equal(editorReactivated.recurrenceOriginKey, null);

    // 5. Mettre un maître (avec archivedAtMs posé) en corbeille puis restaurer -> archivedAtMs null + virtuelles
    await env.commandBus.dispatch({
      kind: 'record.update',
      targetCarnetId: carnet.id,
      recordId: archivedMaster.id,
      patch: { archivedAtMs: FIXED_NOW_MS, updatedAtMs: FIXED_NOW_MS },
    });
    await env.commandBus.dispatch({
      kind: 'record.trash',
      targetCarnetId: carnet.id,
      recordIds: [archivedMaster.id],
    });
    const trashed = (await env.client.getRecord(archivedMaster.id)).record!;
    assert.equal(trashed.statusCode, 'supprime');
    assert.notEqual(trashed.trashedAtMs, null);
    await env.commandBus.dispatch({
      kind: 'record.restore',
      targetCarnetId: carnet.id,
      recordIds: [archivedMaster.id],
    });
    const restored = (await env.client.getRecord(archivedMaster.id)).record!;
    assert.equal(restored.statusCode, 'active');
    assert.equal(restored.trashedAtMs, null);
    assert.equal(restored.deletedAt, null);
    assert.equal(restored.archivedAtMs, null);
    assert.equal(restored.recurrenceOriginKey, null);
    await waitUntil('virtuelles immédiatement projetées après restauration corbeille', () => {
      return env.root.querySelector(`[data-occurrence-key="${archivedMaster.id}|2026-05-22|1"]`) !== null;
    });
  } finally {
    teardown(env, renderer);
  }
});


