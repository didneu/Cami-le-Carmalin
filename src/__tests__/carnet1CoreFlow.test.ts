/**
 * @file src/__tests__/carnet1CoreFlow.test.ts
 * @description Suite d'intégration bout-en-bout Carnet #1 SANS AUCUN MOCK de stockage
 *   ni de noyau (sous-tranche 4.1b.11) :
 *   NodeSqliteTestDriver + DataWorker + CommandBus + QueryBus + UiActionBus
 *   + UniversalRenderer + listViewPlugin + 5 Briques #1 + Template 01-carnet-echeances.json.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import blueprintCarnet1Raw from '../templates/01-carnet-echeances.json' with { type: 'json' };
import type { JsonObject, JsonValue } from '../contracts/core.ts';
import type { CarnetBlueprint } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace, DeviceZoomPrefs } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { registerDefaultCarnet1Plugins } from '../appEntry.ts';
import {
  executeAutoReportOverdueBatch,
  planAutoReportOverdueRecords,
  type CapacityPlannerConfig,
} from '../briques/planification-capacite/index.ts';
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
import {
  clearTemplateRegistry,
  createCarnetFromBlueprint,
} from '../renderer/templateRegistry.ts';
import {
  clearRegisteredBriquePlugins,
  clearRegisteredViewPlugins,
  createUniversalRenderer,
  type UniversalRendererController,
} from '../renderer/universalRenderer.ts';
import {
  applyZoomPrefs,
  DEFAULT_ZOOM_PREFS,
  getActiveZoomPrefs,
  resetZoomPrefs,
} from '../theme/themeController.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import { attachDataPinchZoom } from '../ui-kit/zoomPanelAndPinch.ts';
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

interface RealIntegrationEnv {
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
}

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

function flush(ms = 12): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntil(pred: () => boolean, maxAttempts = 60, stepMs = 10): Promise<void> {
  for (let i = 0; i < maxAttempts; i += 1) {
    if (pred()) return;
    await flush(stepMs);
  }
  assert.ok(pred(), 'Condition asynchrone non satisfaite avant délai max');
}

function clearOverlayStack(): void {
  for (let i = 0; i < 20; i += 1) {
    const top = navigationOverlayStack.getTop();
    if (!top) break;
    navigationOverlayStack.pop(top.id, 'programmatic');
  }
}

async function setupRealEnv(existingDriver?: NodeSqliteTestDriver): Promise<RealIntegrationEnv> {
  registerDefaultCarnet1Plugins();
  const harness = installDomHarness();
  const root = harness.document.createElement('div');
  root.id = 'cami-root';
  harness.document.body.appendChild(root);

  const driver = existingDriver ?? createNodeSqliteTestDriver();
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
  await client.init('carnet1-core-flow.sqlite');

  const userContext = createUserContext();
  const entitlementGate = createEntitlementGate();
  const progressBus = createProgressBus();
  const dataDictionary = createDataDictionary(i18n);
  const commandBus = createCommandBus({ dataPort: client, userContext, entitlementGate });
  const queryBus = createQueryBus({ dataPort: client, dataDictionary });
  const uiActionBus = createUiActionBus();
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
  };
}

function createRendererForEnv(
  env: RealIntegrationEnv,
  nowFn: () => number = () => 1_760_000_000_000
): UniversalRendererController {
  return createUniversalRenderer({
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
    now: nowFn,
  });
}

function teardownEnv(
  env: RealIntegrationEnv,
  renderer: UniversalRendererController | null,
  closeDriver = true
): void {
  renderer?.unmount();
  clearOverlayStack();
  clearRegisteredViewPlugins();
  clearRegisteredBriquePlugins();
  clearTemplateRegistry();
  resetZoomPrefs(env.harness.document as unknown as Document);
  env.crashGuard.dispose();
  env.progressBus.dispose();
  env.client.terminate();
  if (closeDriver) env.driver.close();
  env.harness.cleanup();
}

function makeCarnetSpaceFromBlueprint(
  ownerUserId: string | null,
  name: string,
  extraPayload: JsonObject = {},
  seedBase = 1000
): CanonicalSpace {
  let step = seedBase;
  const created = createCarnetFromBlueprint(BLUEPRINT_CARNET_1, {
    name,
    generateUuid: () => generateUuidV7((step += 10)),
    access: { visibility: 'private', ownerUserId, acl: {} },
  });
  return {
    id: created.spaceId,
    kind: 'carnet',
    name: created.name,
    templateId: created.templateId,
    payload: { ...created.payload, ...extraPayload },
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
  };
}

function makeElementRecord(
  carnetId: string,
  title: string,
  ts: number,
  overrides: Partial<CanonicalRecord> = {}
): CanonicalRecord {
  return {
    id: generateUuidV7(ts),
    ownerCarnetId: carnetId,
    parentId: null,
    kind: 'element',
    rankKey: 'n',
    title,
    timeMode: 'date_only',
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
    createdAtMs: ts,
    updatedAtMs: ts,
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

function setFieldValue(el: unknown, value: string, eventType: 'input' | 'change' = 'input'): void {
  const ctrl = el as { value: string; dispatchEvent: (ev: unknown) => void };
  ctrl.value = value;
  ctrl.dispatchEvent(new MockEvent(eventType, { bubbles: true }));
}

// ---------------------------------------------------------------------------
// SCÉNARIO A — Naissance Carnet #1 & Notice 1re ouverture
// ---------------------------------------------------------------------------
test('Scénario A — Naissance Carnet #1 (Option M1) & Notice 1re ouverture persistante', async () => {
  const driver = createNodeSqliteTestDriver();
  let env1: RealIntegrationEnv | null = null;
  let env2: RealIntegrationEnv | null = null;
  let renderer1: UniversalRendererController | null = null;
  let renderer2: UniversalRendererController | null = null;

  try {
    env1 = await setupRealEnv(driver);
    const ownerId = env1.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnetSpaceFromBlueprint(ownerId, 'Carnet Échéances Réel');

    assert.equal(carnet.templateId, '01-carnet-echeances');
    assert.equal(carnet.payload.defaultViewId, 'list');
    const enabled = carnet.payload.enabledModules as string[];
    const catKey = enabled.find((k) => k.startsWith('categories:'));
    assert.ok(catKey !== undefined, 'Option M1 doit générer categories:<uuidv7>');
    assert.match(catKey, /^categories:[0-9a-f-]{36}$/i);

    const upRes = await env1.commandBus.dispatch({
      kind: 'space.upsert',
      targetCarnetId: carnet.id,
      space: carnet,
    });
    assert.equal(upRes.ok, true);

    renderer1 = createRendererForEnv(env1);
    await renderer1.mount(env1.root);

    await waitUntil(
      () => env1!.harness.document.querySelector('.cami-template-notice-container') !== null
    );
    const noticeCheckbox = env1.harness.document.querySelector(
      '.cami-template-notice-checkbox'
    ) as unknown as { checked: boolean; dispatchEvent: (e: unknown) => void };
    assert.ok(noticeCheckbox !== null);
    noticeCheckbox.checked = true;
    noticeCheckbox.dispatchEvent(new MockEvent('change', { bubbles: true }));

    const closeBtn = env1.harness.document.querySelector(
      '.cami-template-notice-footer button'
    ) as unknown as { click: () => void };
    closeBtn.click();

    await waitUntil(() =>
      Boolean(
        env1!.userContext
          .getActiveUser()
          ?.dismissedTemplateNotices?.includes('01-carnet-echeances')
      )
    );

    const userRow = driver.queryOne<{ payload_json: string }>(
      "SELECT payload_json FROM spaces WHERE kind = 'user_profile' AND deleted_at IS NULL LIMIT 1;"
    );
    assert.ok(userRow !== null, 'Le profil utilisateur doit être persisté en SQLite');
    const parsedProfile = JSON.parse(userRow.payload_json) as {
      dismissedTemplateNotices?: string[];
    };
    assert.ok(parsedProfile.dismissedTemplateNotices?.includes('01-carnet-echeances'));

    teardownEnv(env1, renderer1, false);
    env1 = null;
    renderer1 = null;

    // 2e ouverture sur la même base SQLite : la notice ne doit plus s'ouvrir
    env2 = await setupRealEnv(driver);
    renderer2 = createRendererForEnv(env2);
    await renderer2.mount(env2.root);
    await flush(50);

    assert.equal(
      env2.harness.document.querySelectorAll('.cami-template-notice-container').length,
      0,
      'La notice masquée via dismissedTemplateNotices ne doit plus réapparaître'
    );
  } finally {
    if (env1) teardownEnv(env1, renderer1, false);
    if (env2) teardownEnv(env2, renderer2, true);
    else {
      try { driver.close(); } catch { /* déjà fermé */ }
    }
  }
});

// ---------------------------------------------------------------------------
// SCÉNARIO B — CRUD Modale 6 Gabarits & WBS + Propagation + Undo atomique
// ---------------------------------------------------------------------------
test('Scénario B — CRUD Modale 6 gabarits, SQLite v2, WBS selectedIds et propagation + Undo', async () => {
  const env = await setupRealEnv();
  let renderer: UniversalRendererController | null = null;

  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    // Pré-masquer la notice pour isoler la modale 6 gabarits
    const activeUser = env.userContext.getActiveUser()!;
    env.userContext.upsertUser({
      ...activeUser,
      dismissedTemplateNotices: ['01-carnet-echeances'],
    });

    const carnet = makeCarnetSpaceFromBlueprint(ownerId, 'Projet WBS');
    const catInstKey = (carnet.payload.enabledModules as string[]).find((k) =>
      k.startsWith('categories:')
    )!;
    const catId = generateUuidV7(2000);
    carnet.payload[catInstKey] = {
      items: [{ id: catId, label: 'Admin', toneId: '2' }],
    };
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    let clock = 1_760_010_000_000;
    renderer = createRendererForEnv(env, () => (clock += 1000));
    await renderer.mount(env.root);
    await waitUntil(() => env.root.querySelector('[data-action-id="new_element"]') !== null);

    // 1. Créer élément parent via la modale 6 gabarits
    (env.root.querySelector('[data-action-id="new_element"]') as unknown as { click: () => void }).click();
    await waitUntil(() => env.harness.document.querySelector('[data-editor-field="title"]') !== null);

    setFieldValue(env.harness.document.querySelector('[data-editor-field="title"]'), 'Dossier Principal');
    setFieldValue(
      env.harness.document.querySelector('[data-editor-field="description"]'),
      'Description complète du parent'
    );
    await waitUntil(
      () => env.harness.document.querySelector('[data-editor-brique-slot="priorites"] .cami-brique-priority-select') !== null
    );
    await waitUntil(
      () => env.harness.document.querySelector('[data-editor-brique-slot="durees"] input[name="plannedMinutes"]') !== null
    );
    setFieldValue(
      env.harness.document.querySelector('[data-editor-brique-slot="priorites"] .cami-brique-priority-select'),
      'faible',
      'change'
    );
    setFieldValue(
      env.harness.document.querySelector('[data-editor-brique-slot="durees"] input[name="plannedMinutes"]'),
      '45',
      'change'
    );
    await flush(15);

    // Ajouter un rappel dans la modale
    const addRemBtn = env.harness.document.querySelector(
      '[data-editor-action="add-reminder"]'
    ) as unknown as { click: () => void };
    assert.ok(addRemBtn !== null);
    addRemBtn.click();

    // Sélectionner la catégorie via la brique montée dans la modale 6 gabarits
    await waitUntil(
      () => env.harness.document.querySelector(`.cami-editor-modal [data-category-id="${catId}"]`) !== null
    );
    (
      env.harness.document.querySelector(`.cami-editor-modal [data-category-id="${catId}"]`) as unknown as {
        click: () => void;
      }
    ).click();
    await flush(20);

    (env.harness.document.querySelector('[data-editor-action="save"]') as unknown as { click: () => void }).click();
    await waitUntil(() => env.root.querySelectorAll('.cami-list-row').length === 1);

    const parentRow = env.driver.queryOne<{
      id: string;
      priority_code: string | null;
      facets_json: string;
      reminders_json: string;
    }>("SELECT id, priority_code, facets_json, reminders_json FROM records WHERE title = 'Dossier Principal';");
    assert.ok(parentRow !== null);
    assert.equal(env.driver.getUserVersion(), 2, 'Le schéma SQLite doit être en v2 (records v2)');
    assert.equal(parentRow.priority_code, 'faible');
    const parsedFacets = JSON.parse(parentRow.facets_json) as Record<string, Record<string, unknown>>;
    assert.equal(parsedFacets.core?.description, 'Description complète du parent');
    assert.equal(parsedFacets.durees?.plannedMinutes, 45);
    const savedCatFacet = parsedFacets[catInstKey] ?? parsedFacets.categories;
    const savedCatIds = (savedCatFacet?.categoryIds ?? savedCatFacet?.ids ?? []) as string[];
    assert.ok(savedCatIds.includes(catId), 'La catégorie sélectionnée doit être persistée en SQLite');
    const savedReminders = JSON.parse(parentRow.reminders_json) as unknown[];
    assert.equal(savedReminders.length, 1);

    // 2. Créer 2 sous-éléments rattachés au parent via la modale 6 gabarits
    for (const subTitle of ['Sous-étape 1', 'Sous-étape 2']) {
      (env.root.querySelector('[data-action-id="new_element"]') as unknown as { click: () => void }).click();
      await waitUntil(() => env.harness.document.querySelector('[data-editor-field="parentId"]') !== null);
      setFieldValue(env.harness.document.querySelector('[data-editor-field="title"]'), subTitle);
      setFieldValue(
        env.harness.document.querySelector('[data-editor-field="parentId"]'),
        parentRow.id,
        'change'
      );
      (env.harness.document.querySelector('[data-editor-action="save"]') as unknown as { click: () => void }).click();
      await waitUntil(() => env.harness.document.querySelector('.cami-editor-modal') === null);
    }

    const childRows = env.driver.query<{ id: string; parent_id: string | null }>(
      'SELECT id, parent_id FROM records WHERE parent_id = ?;',
      [parentRow.id]
    );
    assert.equal(childRows.length, 2, 'Les 2 sous-éléments doivent pointer sur parent_id');

    // 3. Dépli / sélection / repli / redépli WBS en conservant selectedIds
    await waitUntil(() => env.root.querySelector('[data-list-expand="true"]') !== null);
    (env.root.querySelector('[data-list-expand="true"]') as unknown as { click: () => void }).click();
    await waitUntil(() => env.root.querySelectorAll('.cami-list-row').length === 3);

    const firstChildId = childRows[0].id;
    const childCheckbox = env.root.querySelector(
      `[data-record-id="${firstChildId}"] [data-list-select="true"]`
    ) as unknown as { checked: boolean; dispatchEvent: (e: unknown) => void };
    assert.ok(childCheckbox !== null);
    childCheckbox.checked = true;
    childCheckbox.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await flush(15);

    // Replier puis redéplier le parent : la sélection de l'enfant doit survivre intacte
    (env.root.querySelector('[data-list-expand="true"]') as unknown as { click: () => void }).click();
    await waitUntil(() => env.root.querySelectorAll('.cami-list-row').length === 1);
    (env.root.querySelector('[data-list-expand="true"]') as unknown as { click: () => void }).click();
    await waitUntil(() => env.root.querySelectorAll('.cami-list-row').length === 3);

    const childRowAfter = env.root.querySelector(`[data-record-id="${firstChildId}"]`);
    assert.ok(childRowAfter !== null);
    assert.equal(
      childRowAfter.classList.contains('cami-list-row--selected'),
      true,
      'selectedIds doit être conservé après repli/dépli WBS'
    );

    // 4. Propagation parent -> enfants (record.trash avec cascadeActiveChildren) + Undo atomique
    const trashRes = await env.commandBus.dispatch({
      kind: 'record.trash',
      targetCarnetId: carnet.id,
      recordIds: [parentRow.id],
      cascadeActiveChildren: true,
    });
    assert.equal(trashRes.ok, true);
    const trashedCount = env.driver.queryOne<{ cnt: number }>(
      "SELECT COUNT(*) AS cnt FROM records WHERE owner_carnet_id = ? AND status_code = 'supprime' AND trashed_at_ms IS NOT NULL;",
      [carnet.id]
    )?.cnt;
    assert.equal(trashedCount, 3, 'La mise en corbeille du parent doit propager aux 2 enfants');

    const undoRes = await env.commandBus.undo(carnet.id);
    assert.equal(undoRes.ok, true);
    const restoredCount = env.driver.queryOne<{ cnt: number }>(
      "SELECT COUNT(*) AS cnt FROM records WHERE owner_carnet_id = ? AND status_code != 'supprime' AND trashed_at_ms IS NULL;",
      [carnet.id]
    )?.cnt;
    assert.equal(restoredCount, 3, 'Un seul Undo doit restaurer atomiquement le parent et ses 2 enfants');
    await flush(30);
  } finally {
    teardownEnv(env, renderer, true);
  }
});

// ---------------------------------------------------------------------------
// SCÉNARIO C — Récurrences O(1) & Brique A Report Auto + Undo 1 coup
// ---------------------------------------------------------------------------
test('Scénario C — Récurrences O(1) (#cami-ico-recurrence) & Brique A Report Auto atomique', async () => {
  const env = await setupRealEnv();
  let renderer: UniversalRendererController | null = null;

  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    env.userContext.upsertUser({
      ...env.userContext.getActiveUser()!,
      dismissedTemplateNotices: ['01-carnet-echeances'],
    });
    const carnet = makeCarnetSpaceFromBlueprint(ownerId, 'Carnet Récurrences & Capacité', {
      primaryDateField: 'due',
    });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const seriesId = generateUuidV7(3000);
    const rec1 = makeElementRecord(carnet.id, 'Relevé compteur mensuel', 3010, {
      dueLocal: '2026-04-06',
      recurrenceOriginKey: null,
      facets: {
        recurrences: {
          seriesId,
          rule: {
            frequency: 'daily',
            interval: 1,
            anchor: 'fixed',
            endCondition: { kind: 'never' },
          },
        },
      },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: rec1 });

    // Q9 Option 2 : compléter l'occurrence maître (occIdx: 0) crée le clone historique ponctuel et avance le maître au 2026-04-07
    const compRes = await env.commandBus.dispatch({
      kind: 'record.complete_recurrence',
      targetCarnetId: carnet.id,
      seriesRecordId: rec1.id,
      idempotencyKey: { seriesId: rec1.id, originDate: '2026-04-06', occIdx: 0 },
      completedAtMs: 1_760_020_000_000,
    });
    assert.equal(compRes.ok, true);

    const masterAfter = await env.queryBus.getRecord(rec1.id);
    assert.equal(masterAfter?.dueLocal, '2026-04-07', 'Le maître récurrent doit avancer à la prochaine échéance');
    assert.equal(masterAfter?.recurrenceOriginKey, null);
    const afterCompletePage = await env.queryBus.queryRecords({
      ownerCarnetId: carnet.id,
      includeArchived: false,
      includeTrashed: false,
      limit: 20,
      offset: 0,
    });
    const historyClone = afterCompletePage.page.items.find(
      (r) => r.id !== rec1.id && r.statusCode === 'termine' && r.dueLocal === '2026-04-06'
    );
    assert.ok(historyClone !== undefined, 'Un clone historique ponctuel pur doit être créé à la complétion maître');
    assert.equal(historyClone.recurrenceOriginKey, null);
    assert.equal(historyClone.facets.recurrences, undefined);

    // Détachement d'exception future -> lookup O(1) via recurrence_origin_key sans interférer avec les échus < 2026-04-10
    const detachKey = { seriesId: rec1.id, originDate: '2026-04-15', occIdx: 1 };
    const detachRes = await env.commandBus.dispatch({
      kind: 'record.detach_recurrence',
      targetCarnetId: carnet.id,
      seriesRecordId: rec1.id,
      idempotencyKey: detachKey,
      overridePatch: { title: 'Relevé compteur exceptionnel' },
    });
    assert.equal(detachRes.ok, true);

    const detachedRes = await env.client.getRecordByRecurrenceOriginKey(
      carnet.id,
      `${rec1.id}|2026-04-15|1`
    );
    assert.ok(detachedRes.record !== null, 'L’exception détachée doit exister via lookup O(1) recurrence_origin_key');
    assert.equal(detachedRes.record.ownerCarnetId, carnet.id);
    assert.equal(detachedRes.record.dueLocal, '2026-04-15');

    renderer = createRendererForEnv(env);
    await renderer.mount(env.root);
    await waitUntil(() => env.root.querySelectorAll('.cami-list-row').length >= 1);

    const recIconUse = env.root.querySelector('use[href="#cami-ico-recurrence"]');
    assert.ok(recIconUse !== null, 'La vue liste doit afficher le symbole SVG #cami-ico-recurrence');

    // Brique A : Report auto des échus en respectant capacité jour (1 max/jour, lun-ven)
    const late1 = makeElementRecord(carnet.id, 'Échéance retard 1', 3100, { dueLocal: '2026-04-08' });
    const late2 = makeElementRecord(carnet.id, 'Échéance retard 2', 3110, { dueLocal: '2026-04-09' });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: late1 });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: late2 });

    const capConfig: CapacityPlannerConfig = {
      maxItemsPerDay: 1,
      maxMinutesPerDay: null,
      reportMode: 'spread_business_days',
    };
    const allActive = (await env.queryBus.queryRecords({
      ownerCarnetId: carnet.id,
      includeArchived: false,
      includeTrashed: false,
      limit: 50,
      offset: 0,
    })).page.items;

    // 2026-04-10 = vendredi -> 1er échu vendredi 10, 2e décalé lundi 13 (saut week-end 11-12), 3e mardi 14
    const plan = planAutoReportOverdueRecords(
      allActive,
      '2026-04-10',
      capConfig,
      { enabled: true, nonWorkingDays: [6, 7], holidays: [], leaveDates: [] },
      'due'
    );
    assert.equal(plan.moves.length, 3);
    const batchRes = await executeAutoReportOverdueBatch(env.commandBus, carnet.id, plan);
    assert.equal(batchRes.ok, true);

    const afterLate1 = await env.queryBus.getRecord(late1.id);
    const afterLate2 = await env.queryBus.getRecord(late2.id);
    assert.ok(afterLate1?.dueLocal !== '2026-04-08');
    assert.ok(afterLate2?.dueLocal !== '2026-04-09');
    assert.notEqual(afterLate1?.dueLocal, afterLate2?.dueLocal, 'Respect strict de la capacité 1/jour');
    assert.ok(
      !['2026-04-11', '2026-04-12'].includes(afterLate1?.dueLocal ?? '') &&
      !['2026-04-11', '2026-04-12'].includes(afterLate2?.dueLocal ?? ''),
      'Aucun report ne doit tomber un week-end non ouvré'
    );

    // Retour exact en 1 seul Undo atomique
    const undoBatch = await env.commandBus.undo(carnet.id);
    assert.equal(undoBatch.ok, true);
    assert.equal((await env.queryBus.getRecord(late1.id))?.dueLocal, '2026-04-08');
    assert.equal((await env.queryBus.getRecord(late2.id))?.dueLocal, '2026-04-09');
  } finally {
    teardownEnv(env, renderer, true);
  }
});

// ---------------------------------------------------------------------------
// SCÉNARIO D — Affichage & Filtres, Recherche 3 voies & 5 États Vides G.3
// ---------------------------------------------------------------------------
test('Scénario D — Recherche 3 voies (simple, booléen, regex valide/invalide) & 5 États Vides G.3', async () => {
  const env = await setupRealEnv();
  let renderer: UniversalRendererController | null = null;

  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    env.userContext.upsertUser({
      ...env.userContext.getActiveUser()!,
      dismissedTemplateNotices: ['01-carnet-echeances'],
    });

    const carnet = makeCarnetSpaceFromBlueprint(ownerId, 'Carnet Recherche & Vides');
    const roCarnet = makeCarnetSpaceFromBlueprint(
      'other-owner-uuid',
      'Carnet Lecture Seule',
      {
        access: { visibility: 'shared', ownerUserId: 'other-owner-uuid', acl: { [ownerId!]: 'read' } },
      },
      4000
    );
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: roCarnet.id, space: roCarnet });

    renderer = createRendererForEnv(env);
    await renderer.mount(env.root);
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: carnet.id });

    // 1/5 : carnet_empty
    await waitUntil(() => env.root.querySelector('[data-empty-state="carnet_empty"]') !== null);

    // 2/5 : trash_empty (icône .trash-icon-svg, zéro emoji corbeille)
    await env.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: true });
    await waitUntil(() => env.root.querySelector('[data-empty-state="trash_empty"]') !== null);
    assert.ok(env.root.querySelector('.trash-icon-svg') !== null);
    assert.equal((env.root.textContent ?? '').includes('\u{1F5D1}'), false);
    await env.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: false });

    // 3/5 : hidden_by_defaults (uniquement des éléments terminés avec hideCompletedByDefault: true)
    const doneRec = makeElementRecord(carnet.id, 'Archive terminée', 4100, { statusCode: 'termine' });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: doneRec });
    await renderer.refresh();
    await waitUntil(() => env.root.querySelector('[data-empty-state="hidden_by_defaults"]') !== null);

    // Ajout d'éléments actifs pour recherche 3 voies + filtered_empty
    await env.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: carnet.id,
      record: makeElementRecord(carnet.id, 'Facture EDF 2026', 4110),
    });
    await env.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: carnet.id,
      record: makeElementRecord(carnet.id, 'Facture Eau', 4120),
    });
    await env.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: carnet.id,
      record: makeElementRecord(carnet.id, 'Réunion Projet', 4130),
    });

    // Recherche 3 voies réelle via QueryBus -> DataWorker -> SQLite FTS5 / RAM
    const rSimple = await env.queryBus.queryRecords({
      ownerCarnetId: carnet.id,
      searchQuery: 'Facture',
      searchMode: 'simple',
      limit: 30,
      offset: 0,
    });
    assert.equal(rSimple.page.totalCount, 2);

    const rBool = await env.queryBus.queryRecords({
      ownerCarnetId: carnet.id,
      searchQuery: 'Facture AND NOT Eau',
      searchMode: 'boolean',
      limit: 30,
      offset: 0,
    });
    assert.equal(rBool.page.totalCount, 1);
    assert.equal(rBool.page.items[0].title, 'Facture EDF 2026');

    const rRegex = await env.queryBus.queryRecords({
      ownerCarnetId: carnet.id,
      searchQuery: '^Facture\\s+EDF',
      searchMode: 'regex',
      limit: 30,
      offset: 0,
    });
    assert.equal(rRegex.page.totalCount, 1);
    assert.equal(rRegex.page.items[0].title, 'Facture EDF 2026');

    // Regex invalide dans le panneau Affichage & Filtres -> .cami-callout-explain affiché
    const filtersTrigger = env.root.querySelector('.cami-filters-trigger') as unknown as { click: () => void };
    assert.ok(filtersTrigger !== null);
    filtersTrigger.click();
    await waitUntil(() => env.harness.document.querySelector('[data-filters-search-mode="true"]') !== null);
    setFieldValue(env.harness.document.querySelector('[data-filters-search-mode="true"]'), 'regex', 'change');
    const searchPanelInput = env.harness.document.querySelector('[data-filters-search="true"]');
    assert.ok(searchPanelInput !== null);
    setFieldValue(searchPanelInput, '[unclosed', 'input');
    await waitUntil(() => {
      const err = env.harness.document.querySelector('[data-filters-search-error="true"].cami-callout-explain');
      return err !== null && !err.hasAttribute('hidden') && (err.textContent ?? '').trim().length > 0;
    });
    (env.harness.document.querySelector('.cami-filters-panel .btn-modal-close') as unknown as { click: () => void }).click();

    // 4/5 : filtered_empty
    await env.uiActionBus.dispatchUiAction({ kind: 'apply_filters', searchQuery: 'IntrouvableXYZ999' });
    await waitUntil(() => env.root.querySelector('[data-empty-state="filtered_empty"]') !== null);
    await env.uiActionBus.dispatchUiAction({ kind: 'reset_filters' });

    // 5/5 : readonly_empty sans aucun contrôle d'écriture
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: roCarnet.id });
    await waitUntil(() => env.root.querySelector('[data-empty-state="readonly_empty"]') !== null);
    assert.equal(env.root.querySelector('[data-list-quick-create="true"]'), null);
    assert.equal(env.root.querySelector('[data-action-id="new_element"]'), null);
    assert.equal(env.root.querySelector('[data-empty-action="create_element"]'), null);
  } finally {
    teardownEnv(env, renderer, true);
  }
});

// ---------------------------------------------------------------------------
// SCÉNARIO E — Zoom & Rollback G.4 + Blocage pincement I.13 + Démontage 0 ms
// ---------------------------------------------------------------------------
test('Scénario E — Séparation zoom data/ui, rollback Modale 2 (125% -> 145% -> 125%), I.13 & unmount 0 ms', async () => {
  const env = await setupRealEnv();
  let renderer: UniversalRendererController | null = null;
  let pinchDetach: (() => void) | null = null;

  try {
    const doc = env.harness.document as unknown as Document;
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    env.userContext.upsertUser({
      ...env.userContext.getActiveUser()!,
      dismissedTemplateNotices: ['01-carnet-echeances'],
    });
    const carnet = makeCarnetSpaceFromBlueprint(ownerId, 'Carnet Zoom');
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    renderer = createRendererForEnv(env);
    await renderer.mount(env.root);
    await waitUntil(() => env.root.querySelector('.cami-filters-trigger') !== null);

    // 1. Séparation stricte --cami-scale-data vs --cami-scale-ui & réglage 125 % via Affichage & Filtres
    (env.root.querySelector('.cami-filters-trigger') as unknown as { click: () => void }).click();
    await waitUntil(() => doc.querySelector('[data-zoom-input="ui"]') !== null);
    setFieldValue(doc.querySelector('[data-zoom-input="ui"]'), '110', 'change');
    await flush(30);
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-data'), '1');
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-ui'), '1.1');

    setFieldValue(doc.querySelector('[data-zoom-input="data"]'), '125', 'change');
    await flush(30);
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-data'), '1.25');
    assert.equal(
      doc.documentElement.style.getPropertyValue('--cami-scale-ui'),
      '1.1',
      '--cami-scale-ui ne doit pas bouger lors d’un changement de --cami-scale-data'
    );
    (doc.querySelector('.cami-filters-panel .btn-modal-close') as unknown as { click: () => void }).click();

    // 2. Cycle G.4 : Modale 2 prévisualisation 145 % -> Annuler -> retour exact 125 %
    const deviceModal = await renderer.getBridge()!.openDeviceModal();
    await waitUntil(() => doc.querySelector('[data-modal-id="cami-modal-device-settings"] [data-zoom-input="data"]') !== null);
    setFieldValue(doc.querySelector('[data-modal-id="cami-modal-device-settings"] [data-zoom-input="data"]'), '145', 'change');
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-data'), '1.45');

    const closePromise = deviceModal.close('close_button');
    await flush(10);
    const discardBtn = doc.querySelector(
      '[data-confirm-dialog="true"] [data-confirm-action="confirm"], [data-modal-id] [data-action="confirm"], .cami-confirm-modal .btn-danger, .cami-confirm-modal .btn-primary'
    ) as unknown as { click: () => void } | null;
    if (discardBtn) discardBtn.click();
    await closePromise;
    await waitUntil(() => doc.querySelector('[data-modal-id="cami-modal-device-settings"]') === null);

    assert.equal(
      doc.documentElement.style.getPropertyValue('--cami-scale-data'),
      '1.25',
      'Le rollback G.4 doit restaurer exactement 125 % après Annuler en Modale 2'
    );

    // 3. I.13 : Pincement ignoré lorsqu'un <input> a le focus
    let pinchCalled = 0;
    const viewport = env.root.querySelector('.cami-viewport-main') as HTMLElement;
    const focusedInput = env.root.querySelector('[data-workspace-search="true"]') as unknown as HTMLElement;
    const pinchCtrl = attachDataPinchZoom({
      target: viewport,
      getPrefs: (): DeviceZoomPrefs => getActiveZoomPrefs(),
      doc,
      onChange: () => {
        pinchCalled += 1;
      },
    });
    pinchDetach = pinchCtrl.detach;
    (doc as unknown as { activeElement: unknown }).activeElement = focusedInput;

    const startEv = new MockEvent('touchstart', { bubbles: true, cancelable: true }) as unknown as Record<string, unknown>;
    startEv.touches = [
      { clientX: 100, clientY: 100 },
      { clientX: 200, clientY: 100 },
    ];
    viewport.dispatchEvent(startEv as unknown as Event);

    const moveEv = new MockEvent('touchmove', { bubbles: true, cancelable: true }) as unknown as Record<string, unknown>;
    moveEv.touches = [
      { clientX: 50, clientY: 100 },
      { clientX: 250, clientY: 100 },
    ];
    viewport.dispatchEvent(moveEv as unknown as Event);
    assert.equal(pinchCalled, 0, 'Le pincement tactile doit être ignoré quand un <input> a le focus (I.13)');

    // 4. Démontage 0 ms : 0 nœud résiduel, 0 overlay, 0 fuite de timer
    pinchDetach();
    pinchDetach = null;
    renderer.unmount();
    renderer = null;

    assert.equal(env.root.childNodes.length, 0, 'unmount() doit vider 100 % du conteneur racine');
    assert.equal(navigationOverlayStack.getDepth(), 0, 'unmount() ne doit laisser aucun overlay ouvert');
    assert.equal(doc.querySelectorAll('.cami-modal, .cami-filters-panel').length, 0);
  } finally {
    pinchDetach?.();
    teardownEnv(env, renderer, true);
  }
});

// ---------------------------------------------------------------------------
// SCÉNARIO F — Assainissement 4.1b (P0.1, P0.2, P0.5, P1.3 & Arbitrage 1A)
// ---------------------------------------------------------------------------
test('Scénario F — P0.1 récurrences 6 gabarits, P0.2 *UtcMs, P0.5 M1 categories, P1.3 Delete & Arbitrage 1A', async () => {
  const env = await setupRealEnv();
  let renderer: UniversalRendererController | null = null;

  try {
    const doc = env.harness.document as unknown as Document;
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    env.userContext.upsertUser({
      ...env.userContext.getActiveUser()!,
      dismissedTemplateNotices: ['01-carnet-echeances'],
    });
    const baseCarnet = makeCarnetSpaceFromBlueprint(ownerId, 'Carnet Assaini 4.1b');
    const enabled = Array.isArray(baseCarnet.payload.enabledModules)
      ? (baseCarnet.payload.enabledModules as string[])
      : [];
    const catInstKey = enabled.find((m) => m.startsWith('categories:')) ?? `categories:${generateUuidV7()}`;
    const carnet: CanonicalSpace = {
      ...baseCarnet,
      payload: {
        ...baseCarnet.payload,
        [catInstKey]: {
          items: [
            { id: 'cat-admin', label: 'Administratif', toneId: '2' },
            { id: 'cat-perso', label: 'Personnel', toneId: '5' },
          ],
        },
      },
    };
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    renderer = createRendererForEnv(env);
    await renderer.mount(env.root);
    await waitUntil(() => env.root.querySelector('[data-brique-id="planification-capacite"]') !== null);

    // Arbitrage 1A : seule la brique de portée Carnet (planification-capacite) est montée dans le workspace
    assert.equal(env.root.querySelector('[data-brique-id="priorites"]'), null);
    assert.equal(env.root.querySelector('[data-brique-id="durees"]'), null);
    assert.equal(env.root.querySelector('[data-brique-id="categories"]'), null);
    assert.equal(env.root.querySelector('[data-brique-id="recurrences"]'), null);

    // P1.3 : le panneau Affichage & Filtres expose les catégories du Carnet
    (env.root.querySelector('.cami-filters-trigger') as unknown as { click: () => void }).click();
    await waitUntil(() => doc.querySelector('[data-filter-category="cat-admin"]') !== null);
    assert.ok(doc.querySelector('[data-filter-category="cat-perso"]') !== null);
    (doc.querySelector('.cami-filters-panel .btn-modal-close') as unknown as { click: () => void }).click();

    // P0.1 + P0.2 + P0.5 : création via modale 6 gabarits avec échéance, catégorie M1 et récurrence hebdo
    (env.root.querySelector('[data-action-id="new_element"]') as unknown as { click: () => void }).click();
    await waitUntil(() => doc.querySelector('[data-editor-field="title"]') !== null);

    setFieldValue(doc.querySelector('[data-editor-field="title"]'), 'Déclaration mensuelle', 'input');
    setFieldValue(doc.querySelector('[data-editor-field="timeMode"]'), 'date_only', 'change');
    setFieldValue(doc.querySelector('[data-editor-field="dueLocal"]'), '2026-12-28', 'change');
    setFieldValue(doc.querySelector('[data-editor-field="startLocal"]'), '2026-12-27', 'change');
    setFieldValue(doc.querySelector('[data-editor-field="endLocal"]'), '2026-12-28', 'change');

    // Sélectionner la catégorie via la brique montée dans l'éditeur
    await waitUntil(() => doc.querySelector('.cami-brique-category-toggle') !== null);
    (doc.querySelector('.cami-brique-category-toggle') as unknown as { click: () => void }).click();

    // Régler la récurrence dans la brique montée (syncDraftOnInput)
    await waitUntil(() => doc.querySelector('select[name="frequency"]') !== null);
    setFieldValue(doc.querySelector('select[name="frequency"]'), 'weekly', 'change');

    (doc.querySelector('[data-editor-action="save"]') as unknown as { click: () => void }).click();
    await waitUntil(() => (env.root.textContent ?? '').includes('Déclaration mensuelle'));

    const createdList = await env.queryBus.queryRecords({ ownerCarnetId: carnet.id, limit: 20, offset: 0 });
    assert.equal(createdList.page.totalCount, 1);
    const createdRec = createdList.page.items[0];
    // P0.2 : timestamps UTC calculés à la création
    assert.equal(typeof createdRec.dueUtcMs, 'number');
    assert.equal(typeof createdRec.startUtcMs, 'number');
    assert.equal(typeof createdRec.endUtcMs, 'number');
    // P0.1 : règle de récurrence bien persistée dans facets.recurrences
    const recFacet = createdRec.facets.recurrences as Record<string, unknown> | undefined;
    assert.ok(recFacet !== undefined);
    assert.equal((recFacet?.rule as Record<string, unknown> | undefined)?.frequency, 'weekly');
    // P0.5 : catégories persistées sous la clé canonique Option M1 avec categoryIds et sans clé nue dupliquée
    const catFacet = createdRec.facets[catInstKey] as Record<string, unknown> | undefined;
    assert.deepEqual(catFacet?.categoryIds, ['cat-admin']);
    assert.equal(createdRec.facets.categories, undefined, 'Aucune clé nue categories dupliquée autorisée');

    // P1.3 + Arbitrage n°25 : clic sur la ligne -> actif + déplié inline, puis bouton Modifier -> éditeur + Supprimer
    const rowTitle = env.root.querySelector(
      `[data-series-record-id="${createdRec.id}"] [data-list-title="true"], [data-record-id="${createdRec.id}"] [data-list-title="true"]`
    ) as unknown as {
      click: () => void;
    };
    assert.ok(rowTitle !== null);
    rowTitle.click();
    await waitUntil(() => env.root.querySelector('[data-list-row-details="true"]') !== null);
    const editActionBtn = env.root.querySelector('[data-action-id="edit"]') as unknown as {
      click: () => void;
    } | null;
    assert.ok(editActionBtn !== null);
    editActionBtn.click();
    await waitUntil(() => doc.querySelector('[data-editor-action="delete"]') !== null);
    (doc.querySelector('[data-editor-action="delete"]') as unknown as { click: () => void }).click();
    await waitUntil(
      () =>
        env.root.querySelector(`[data-series-record-id="${createdRec.id}"]`) === null &&
        env.root.querySelector(`[data-record-id="${createdRec.id}"]`) === null
    );
    const trashed = (await env.client.getRecord(createdRec.id)).record;
    assert.equal(trashed?.statusCode, 'supprime');
  } finally {
    teardownEnv(env, renderer, true);
  }
});

// ---------------------------------------------------------------------------
// SCÉNARIO G — Drag & Drop hiérarchique Vue Liste, adoption date & 1 Undo atomique
// ---------------------------------------------------------------------------
test('Scénario G — DnD Vue Liste : inside (+9 j descendants & dépli B), root, et 1 Undo atomique', async () => {
  const env = await setupRealEnv();
  let renderer: UniversalRendererController | null = null;

  try {
    const doc = env.harness.document as unknown as Document;
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    env.userContext.upsertUser({
      ...env.userContext.getActiveUser()!,
      dismissedTemplateNotices: ['01-carnet-echeances'],
    });
    const carnet = makeCarnetSpaceFromBlueprint(ownerId, 'Carnet DnD WBS');
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const recA = makeElementRecord(carnet.id, 'Élément A', 5010, {
      rankKey: 'a0',
      startLocal: '2026-06-01',
      startUtcMs: Date.UTC(2026, 5, 1),
      endLocal: '2026-06-02',
      endUtcMs: Date.UTC(2026, 5, 2),
    });
    const recA1 = makeElementRecord(carnet.id, 'Sous-élément A1', 5020, {
      parentId: recA.id,
      rankKey: 'a0',
      startLocal: '2026-06-03',
      startUtcMs: Date.UTC(2026, 5, 3),
    });
    const recB = makeElementRecord(carnet.id, 'Parent B', 5030, {
      rankKey: 'a2',
      startLocal: '2026-06-10',
      startUtcMs: Date.UTC(2026, 5, 10),
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: recA });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: recA1 });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: recB });

    renderer = createRendererForEnv(env);
    await renderer.mount(env.root);
    await waitUntil(() => env.root.querySelector(`[data-list-record-id="${recA.id}"]`) !== null);
    await waitUntil(() => env.root.querySelector(`[data-list-record-id="${recB.id}"]`) !== null);

    // Activer le verrou d'imbrication via le bouton réel d'en-tête (ou via le menu débordement … en preset epure)
    let nestingBtn = env.root.querySelector('[data-action-id="dnd_nesting"]') as unknown as {
      click: () => void;
    } | null;
    if (!nestingBtn) {
      const overflowBtn = env.root.querySelector('[data-action="toolbar-overflow"]') as unknown as {
        click: () => void;
      } | null;
      assert.ok(overflowBtn !== null, 'Le bouton débordement … doit être présent en preset epure');
      overflowBtn.click();
      await waitUntil(
        () => doc.querySelector('[data-toolbar-overflow-menu="true"] [data-action-id="dnd_nesting"]') !== null
      );
      nestingBtn = doc.querySelector('[data-toolbar-overflow-menu="true"] [data-action-id="dnd_nesting"]') as unknown as {
        click: () => void;
      } | null;
    }
    assert.ok(nestingBtn !== null, 'Le bouton dnd_nesting doit être présent dans l’en-tête ou son débordement');
    nestingBtn.click();
    await waitUntil(
      () => env.root.querySelector('.cami-list-rows')?.getAttribute('data-dnd-nesting') === 'true'
    );

    const rowA = env.root.querySelector(`[data-list-record-id="${recA.id}"]`) as unknown as HTMLElement;
    const rowB = env.root.querySelector(`[data-list-record-id="${recB.id}"]`) as unknown as HTMLElement;
    assert.equal(rowA.getAttribute('data-primary-date'), '2026-06-01');
    assert.equal(rowB.getAttribute('data-primary-date'), '2026-06-10');

    rowB.getBoundingClientRect = () =>
      ({
        left: 0,
        right: 400,
        top: 100,
        bottom: 200,
        width: 400,
        height: 100,
        x: 0,
        y: 100,
        toJSON: () => ({}),
      }) as DOMRect;

    // 1. Déplacer A en 'inside' de B (clientY=150 -> centre)
    rowA.dispatchEvent(new MockEvent('dragstart', { cancelable: true }) as unknown as Event);
    rowB.dispatchEvent(new MockEvent('dragover', { clientX: 50, clientY: 150, cancelable: true }) as unknown as Event);
    rowB.dispatchEvent(new MockEvent('drop', { clientX: 50, clientY: 150, cancelable: true }) as unknown as Event);

    await waitUntil(() => {
      const aNode = env.root.querySelector(`[data-list-record-id="${recA.id}"]`);
      return aNode?.getAttribute('data-parent-id') === recB.id;
    });

    const aAfterMove1 = (await env.queryBus.getRecord(recA.id))!;
    const a1AfterMove1 = (await env.queryBus.getRecord(recA1.id))!;
    assert.equal(aAfterMove1.parentId, recB.id);
    assert.equal(aAfterMove1.startLocal, '2026-06-10', 'A doit adopter la date cible de B');
    assert.equal(aAfterMove1.endLocal, '2026-06-11', 'L’écart end_local de A doit être préservé');
    assert.equal(a1AfterMove1.startLocal, '2026-06-12', 'A1 doit être décalé de +9 jours');

    const aRowAfter = env.root.querySelector(`[data-list-record-id="${recA.id}"]`);
    assert.equal(aRowAfter?.getAttribute('data-depth'), '1', 'B doit être déplié automatiquement');

    // Déplier A pour rendre A1 visible puis remonter A1 à la racine via .cami-hierarchy-root-dropzone
    const expandABtn = env.root.querySelector(
      `[data-list-record-id="${recA.id}"] [data-list-expand="true"]`
    ) as unknown as { click: () => void };
    assert.ok(expandABtn !== null);
    expandABtn.click();
    await waitUntil(() => env.root.querySelector(`[data-list-record-id="${recA1.id}"]`) !== null);

    const rowA1 = env.root.querySelector(`[data-list-record-id="${recA1.id}"]`) as HTMLElement;
    const rootDz = env.root.querySelector('.cami-hierarchy-root-dropzone') as HTMLElement;
    assert.ok(rootDz !== null);

    // 2. Déplacer A1 vers 'root'
    rowA1.dispatchEvent(new MockEvent('dragstart', { cancelable: true }) as unknown as Event);
    assert.equal(rootDz.hidden, false, 'La zone racine doit s’afficher lors du drag d’un sous-élément');
    rootDz.dispatchEvent(new MockEvent('dragover', { clientX: 50, clientY: 20, cancelable: true }) as unknown as Event);
    rootDz.dispatchEvent(new MockEvent('drop', { clientX: 50, clientY: 20, cancelable: true }) as unknown as Event);

    await waitUntil(() => {
      const a1Node = env.root.querySelector(`[data-list-record-id="${recA1.id}"]`);
      return a1Node !== null && a1Node.getAttribute('data-parent-id') === '';
    });

    const a1AfterRoot = (await env.queryBus.getRecord(recA1.id))!;
    assert.equal(a1AfterRoot.parentId, null);
    assert.equal(a1AfterRoot.startLocal, '2026-06-12', 'La date de A1 doit être conservée lors du passage racine');

    // 3. Undo #1 -> restaure A1 sous A (date 2026-06-12)
    const undo1 = await env.commandBus.undo(carnet.id);
    assert.equal(undo1.ok, true);
    const a1AfterUndo1 = (await env.queryBus.getRecord(recA1.id))!;
    assert.equal(a1AfterUndo1.parentId, recA.id);
    assert.equal(a1AfterUndo1.startLocal, '2026-06-12');

    // 4. Undo #2 (1 seul Undo atomique pour tout le move A inside B) -> restaure A, A1, rankKey et dates
    const undo2 = await env.commandBus.undo(carnet.id);
    assert.equal(undo2.ok, true);
    const aRestored = (await env.queryBus.getRecord(recA.id))!;
    const a1Restored = (await env.queryBus.getRecord(recA1.id))!;
    assert.equal(aRestored.parentId, null);
    assert.equal(aRestored.rankKey, 'a0');
    assert.equal(aRestored.startLocal, '2026-06-01');
    assert.equal(aRestored.endLocal, '2026-06-02');
    assert.equal(a1Restored.parentId, recA.id);
    assert.equal(a1Restored.startLocal, '2026-06-03');
    assert.equal(doc.getElementById('dnd-hierarchy-floating-badge'), null);
  } finally {
    teardownEnv(env, renderer, true);
  }
});

test('Couture Prompt 5 — recherche WBS auto-dépliante (restauration à l’effacement) & brouillons éditeur (standard + coffre RAM)', async () => {
  const env = await setupRealEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const doc = env.harness.document as unknown as Document;
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    env.userContext.upsertUser({
      ...env.userContext.getActiveUser()!,
      dismissedTemplateNotices: ['01-carnet-echeances'],
    });
    const carnet = makeCarnetSpaceFromBlueprint(ownerId, 'Carnet Recherche & Brouillons');
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const gp = makeElementRecord(carnet.id, 'Programme Alpha', 6010, { rankKey: 'a0' });
    const parent = makeElementRecord(carnet.id, 'Lot Beta', 6020, { parentId: gp.id, rankKey: 'a1' });
    const leaf = makeElementRecord(carnet.id, 'Zirconium introuvable ailleurs', 6030, {
      parentId: parent.id,
      rankKey: 'a2',
    });
    const sibling = makeElementRecord(carnet.id, 'Branche non concernée', 6040, { rankKey: 'b0' });
    for (const rec of [gp, parent, leaf, sibling]) {
      const r = await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: rec });
      assert.equal(r.ok, true);
    }

    renderer = createRendererForEnv(env);
    await renderer.mount(env.root);
    await waitUntil(() => env.root.querySelector(`[data-list-record-id="${gp.id}"]`) !== null);
    // Par défaut : grand-parent et parent repliés, sous-élément niveau 2 masqué
    assert.equal(env.root.querySelector(`[data-list-record-id="${leaf.id}"]`), null);

    // 1. Recherche ciblant uniquement le sous-élément de niveau 2
    const searchInput = env.root.querySelector('[data-workspace-search="true"]') as unknown as HTMLInputElement;
    assert.ok(searchInput);
    searchInput.value = 'Zirconium';
    searchInput.dispatchEvent(new MockEvent('input') as unknown as Event);

    await waitUntil(() => env.root.querySelector(`[data-list-record-id="${leaf.id}"]`) !== null);
    assert.equal(
      env.root.querySelector(`[data-list-record-id="${gp.id}"]`)?.getAttribute('data-search-match'),
      'ancestor'
    );
    assert.equal(
      env.root.querySelector(`[data-list-record-id="${parent.id}"]`)?.getAttribute('data-search-match'),
      'ancestor'
    );
    assert.equal(
      env.root.querySelector(`[data-list-record-id="${leaf.id}"]`)?.getAttribute('data-search-match'),
      'direct'
    );
    assert.equal(env.root.querySelector(`[data-list-record-id="${sibling.id}"]`), null);

    // 2. Effacement de la recherche -> restauration exacte du pliage initial
    searchInput.value = '';
    searchInput.dispatchEvent(new MockEvent('input') as unknown as Event);
    await waitUntil(() => env.root.querySelector(`[data-list-record-id="${sibling.id}"]`) !== null);
    assert.equal(env.root.querySelector(`[data-list-record-id="${leaf.id}"]`), null);
    assert.equal(
      env.root.querySelector(`[data-list-record-id="${gp.id}"]`)?.getAttribute('data-search-match'),
      null
    );

    // 3. Brouillon automatique réel sur Carnet standard (local_device_kv)
    const {
      buildElementEditorDraftKey,
      loadElementEditorDraft,
      purgeVaultEditorDrafts,
      saveElementEditorDraftNow,
    } = await import('../renderer/carnetEditorDraftHelpers.ts');
    const draftKey = buildElementEditorDraftKey(carnet.id, gp.id);
    const openRowTitle = (id: string): void => {
      const titleEl = env.root.querySelector(`[data-list-record-id="${id}"] [data-list-title="true"]`) as unknown as HTMLElement;
      assert.ok(titleEl, `Titre introuvable pour ${id}`);
      titleEl.dispatchEvent(new MockEvent('dblclick', { bubbles: true }) as unknown as Event);
    };

    openRowTitle(gp.id);
    await waitUntil(() => doc.querySelector('[data-editor-field="title"]') !== null);
    const titleInp1 = doc.querySelector('[data-editor-field="title"]') as unknown as HTMLInputElement;
    titleInp1.value = 'Programme Alpha BROUILLON';
    titleInp1.dispatchEvent(new MockEvent('input') as unknown as Event);
    // Ouvrir un autre élément ferme programmatiquement l'éditeur #1 et flush le brouillon
    openRowTitle(sibling.id);
    await flush(30);
    await waitUntil(() => {
      const inp = doc.querySelector('[data-editor-field="title"]') as unknown as HTMLInputElement | null;
      return inp !== null && inp.value === 'Branche non concernée';
    });
    const storedStd = await env.client.getDeviceKv(draftKey);
    assert.ok(storedStd, 'Le brouillon standard doit être persisté dans local_device_kv');

    // Réouverture de gp -> bandeau affiché -> Restaurer -> Enregistrer -> brouillon purgé
    openRowTitle(gp.id);
    await waitUntil(() => doc.querySelector('[data-editor-draft-banner="true"]') !== null);
    (doc.querySelector('[data-editor-draft-action="restore"]') as unknown as HTMLButtonElement).click();
    assert.equal(
      (doc.querySelector('[data-editor-field="title"]') as unknown as HTMLInputElement).value,
      'Programme Alpha BROUILLON'
    );
    (doc.querySelector('[data-editor-action="save"]') as unknown as HTMLButtonElement).click();
    await waitUntil(() => doc.querySelector('[data-editor-field="title"]') === null);
    const purgedStd = await env.client.getDeviceKv(draftKey);
    assert.equal(purgedStd ?? null, null, 'Le brouillon doit être purgé après enregistrement réussi');

    // 4. Carnet chiffré (vaultScope != null) : zéro lecture/écriture local_device_kv (RAM Worker uniquement via form_draft_*)
    const vaultCarnet: CanonicalSpace = {
      ...carnet,
      id: generateUuidV7(9000),
      name: 'Coffre Secret',
      payload: { ...carnet.payload, vaultScope: 'vault-secret-1' },
    };
    const vaultRec = makeElementRecord(vaultCarnet.id, 'Note secrète', 9010, {
      vaultScope: 'vault-secret-1',
    });
    const vaultKey = buildElementEditorDraftKey(vaultCarnet.id, vaultRec.id);
    let kvCalls = 0;
    const spyPort = {
      getDeviceKv: async <T extends JsonValue = JsonValue>(k: string) => {
        kvCalls += 1;
        return env.client.getDeviceKv<T>(k);
      },
      setDeviceKv: async (k: string, v: JsonValue) => {
        kvCalls += 1;
        await env.client.setDeviceKv(k, v);
      },
      saveFormDraft: (entry: Parameters<typeof env.client.saveFormDraft>[0]) => env.client.saveFormDraft(entry),
      loadFormDraft: (lookup: Parameters<typeof env.client.loadFormDraft>[0]) => env.client.loadFormDraft(lookup),
      clearFormDraft: (lookup: Parameters<typeof env.client.clearFormDraft>[0]) => env.client.clearFormDraft(lookup),
      purgeVaultDrafts: (carnetId?: string) => env.client.purgeVaultDrafts(carnetId),
    };
    await purgeVaultEditorDrafts(spyPort);
    await saveElementEditorDraftNow(
      spyPort,
      { carnetId: vaultCarnet.id, recordId: vaultRec.id, isVaultScoped: true },
      {
        title: 'Note secrète modifiée',
        statusCode: 'active',
        priorityCode: 'normale',
        timeMode: 'none',
        startLocal: null,
        endLocal: null,
        startTz: null,
        endTz: null,
        dueLocal: null,
        reminders: [],
        parentId: null,
        facets: {},
      }
    );
    assert.equal(kvCalls, 0, 'Zéro appel local_device_kv en coffre chiffré');
    const diskRow = await env.client.getDeviceKv(vaultKey);
    assert.equal(diskRow, undefined, 'Zéro ligne sur disque/SQLite pour un Carnet chiffré');
    const ramLoaded = await loadElementEditorDraft(
      spyPort,
      { carnetId: vaultCarnet.id, recordId: vaultRec.id, isVaultScoped: true }
    );
    assert.equal(ramLoaded?.title, 'Note secrète modifiée');
    assert.equal(kvCalls, 0, 'Zéro lecture local_device_kv en coffre chiffré');
    await purgeVaultEditorDrafts(spyPort, vaultCarnet.id);
  } finally {
    teardownEnv(env, renderer, true);
  }
});

