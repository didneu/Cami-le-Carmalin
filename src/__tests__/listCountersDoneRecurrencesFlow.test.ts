/**
 * @file src/__tests__/listCountersDoneRecurrencesFlow.test.ts
 * @description Tests de couture bout-en-bout sans aucun mock (Prompt Correctif 4.1) :
 *   SQLite réel (`NodeSqliteTestDriver`) + `DataWorker` + `CommandBus` + `QueryBus`
 *   + `UniversalRenderer` + `listViewPlugin` + Briques Carnet `#1`.
 *   Vérifie : compteurs globaux/Corbeille/en-tête, élément actif unique + dépliage inline
 *   (`Arbitrage n°25`), case « Terminé » (masquage + Undo + propagation WBS atomique),
 *   récurrences/occurrences (`hideRecurrencesByDefault` <-> `showRecurrences`, projection,
 *   complétion/détachement) et 3 catégories négatives.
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
const FIXED_NOW_MS = Date.UTC(2026, 4, 15, 10, 0, 0);

interface RealFlowEnv {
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

async function waitUntil(label: string, pred: () => boolean, maxAttempts = 80, stepMs = 12): Promise<void> {
  for (let i = 0; i < maxAttempts; i += 1) {
    if (pred()) return;
    await flush(stepMs);
  }
  assert.ok(pred(), `Condition non satisfaite : ${label}`);
}

function clearOverlayStack(): void {
  for (let i = 0; i < 20; i += 1) {
    const top = navigationOverlayStack.getTop();
    if (!top) break;
    navigationOverlayStack.pop(top.id, 'programmatic');
  }
}

async function setupEnv(): Promise<RealFlowEnv> {
  registerDefaultCarnet1Plugins();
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
  await client.init('list-counters-done-recurrences.sqlite');

  const userContext = createUserContext();
  const baseUser = userContext.getActiveUser()!;
  userContext.upsertUser({
    ...baseUser,
    displayName: 'Admin Correctif',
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
  };
}

let uuidSeed = 2000;

function makeCarnet(
  ownerId: string | null,
  name: string,
  payloadOverrides: JsonObject = {},
  accessOverride?: { readonly visibility: 'private' | 'shared' | 'public'; readonly ownerUserId: string | null; readonly acl: Record<string, 'read' | 'write'> }
): CanonicalSpace {
  const created = createCarnetFromBlueprint(BLUEPRINT_CARNET_1, {
    name,
    generateUuid: () => generateUuidV7((uuidSeed += 10)),
    access: accessOverride ?? { visibility: 'private', ownerUserId: ownerId, acl: {} },
  });
  return {
    id: created.spaceId,
    kind: 'carnet',
    name: created.name,
    templateId: created.templateId,
    payload: {
      ...created.payload,
      ...payloadOverrides,
    },
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
  };
}

function makeRec(
  carnetId: string,
  overrides: Partial<CanonicalRecord> & { title: string; rankKey: string }
): CanonicalRecord {
  return {
    id: overrides.id ?? generateUuidV7((uuidSeed += 10)),
    ownerCarnetId: carnetId,
    parentId: overrides.parentId ?? null,
    kind: 'element',
    rankKey: overrides.rankKey,
    title: overrides.title,
    timeMode: overrides.timeMode ?? 'none',
    startLocal: overrides.startLocal ?? null,
    endLocal: overrides.endLocal ?? null,
    startTz: overrides.startTz ?? null,
    endTz: overrides.endTz ?? null,
    startUtcMs: overrides.startUtcMs ?? null,
    endUtcMs: overrides.endUtcMs ?? null,
    dueLocal: overrides.dueLocal ?? null,
    dueUtcMs: overrides.dueUtcMs ?? null,
    reminders: overrides.reminders ?? [],
    statusCode: overrides.statusCode ?? 'active',
    priorityCode: overrides.priorityCode ?? 'normale',
    facets: overrides.facets ?? {},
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
    recurrenceOriginKey: overrides.recurrenceOriginKey ?? null,
    trashedAtMs: null,
    deletedAt: null,
  };
}

function createRenderer(env: RealFlowEnv): UniversalRendererController {
  return createUniversalRenderer({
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
}

function teardown(env: RealFlowEnv, renderer: UniversalRendererController | null): void {
  renderer?.unmount();
  clearOverlayStack();
  env.client.terminate();
  env.driver.close();
  clearRegisteredViewPlugins();
  clearRegisteredBriquePlugins();
  env.harness.cleanup();
}

test('Flux 1 & 2 — Compteurs synchronisés (#header-total-elements, Corbeille (N), en-tête) + actif unique & dépliage inline (Arbitrage n°25)', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnet(ownerId, 'Carnet Compteurs');
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const recA = makeRec(carnet.id, {
      title: 'Dossier Alpha',
      rankKey: 'a0',
      dueLocal: '2026-05-20',
      timeMode: 'date_only',
      facets: { core: { description: 'Contenu complet Alpha' } },
    });
    const recB = makeRec(carnet.id, {
      title: 'Dossier Bêta',
      rankKey: 'a1',
      facets: { core: { description: 'Contenu complet Bêta' } },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: recA });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: recB });

    renderer = createRenderer(env);
    await renderer.mount(env.root);
    await waitUntil('liste montée avec 2 éléments', () => {
      return env.root.querySelector('#header-total-elements')?.getAttribute('data-total-elements-count') === '2';
    });

    // Strictement 0 barre active tant qu'aucun élément n'est actif ni sélectionné
    assert.equal(env.root.querySelectorAll('.cami-action-bar--fixed').length, 0);
    assert.equal(
      env.root.querySelector('[data-list-view-header="true"]')?.getAttribute('data-list-visible-count'),
      '2'
    );

    // Clic A -> actif + déplié inline sans ouvrir l'éditeur + strictement 1 seule barre d'action fixe
    (env.root.querySelector(`[data-record-id="${recA.id}"] [data-list-title="true"]`) as HTMLElement).click();
    await waitUntil('Alpha actif et déplié', () => {
      const row = env.root.querySelector(`[data-record-id="${recA.id}"]`);
      return row?.getAttribute('data-active-element') === 'true' && row?.querySelector('[data-list-row-details="true"]') !== null;
    });
    assert.equal(env.root.querySelectorAll('.cami-action-bar--fixed').length, 1);
    assert.equal(env.harness.document.querySelector('.cami-editor-modal'), null);
    assert.equal(
      env.root.querySelector(`[data-record-id="${recA.id}"] [data-list-row-details="true"]`)?.textContent?.includes('Contenu complet Alpha'),
      true
    );

    // Clic B -> A perd instantanément son marquage actif, B devient actif & déplié
    (env.root.querySelector(`[data-record-id="${recB.id}"] [data-list-title="true"]`) as HTMLElement).click();
    await waitUntil('Bêta actif et Alpha désactivé', () => {
      const rowA = env.root.querySelector(`[data-record-id="${recA.id}"]`);
      const rowB = env.root.querySelector(`[data-record-id="${recB.id}"]`);
      return rowA?.getAttribute('data-active-element') === null && rowB?.getAttribute('data-active-element') === 'true';
    });
    assert.equal(env.root.querySelectorAll('.cami-action-bar--fixed').length, 1);

    // Clic « Modifier » dans la barre d'action active -> ouvre la modale d'édition sur Bêta
    (env.root.querySelector('[data-action-id="edit"]') as HTMLElement).click();
    await waitUntil('éditeur ouvert sur Bêta', () => {
      const inp = env.harness.document.querySelector('[data-editor-field="title"]') as HTMLInputElement | null;
      return inp?.value === 'Dossier Bêta';
    });
    (env.harness.document.querySelector('.cami-editor-modal .btn-modal-close') as unknown as HTMLElement).click();
    await waitUntil('éditeur fermé', () => env.harness.document.querySelector('.cami-editor-modal') === null);

    // Fermer la barre active (×) retire immédiatement le marquage actif visuel
    (env.root.querySelector('.cami-action-bar--fixed [data-action-id="close-active"]') as HTMLElement).click();
    await waitUntil('marquage actif retiré', () => env.root.querySelector('[data-active-element="true"]') === null);

    // Mettre Alpha en Corbeille -> #header-total-elements passe à 1 et Corbeille (1)
    await env.commandBus.dispatch({
      kind: 'record.trash',
      targetCarnetId: carnet.id,
      recordIds: [recA.id],
    });
    await waitUntil('compteur global passe à 1', () => {
      return env.root.querySelector('#header-total-elements')?.getAttribute('data-total-elements-count') === '1';
    });
    const trashBtnText = env.root.querySelector('[data-action-id="trash"]')?.textContent ?? '';
    assert.equal(trashBtnText.includes('(1)'), true, `Corbeille (1) attendu, reçu: ${trashBtnText}`);

    // Ouvrir Corbeille -> en-tête Corbeille (1) + .trash-icon-svg, puis restaurer -> retour à 2
    await env.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: true });
    await waitUntil('en-tête Corbeille (1)', () => {
      return (env.root.querySelector('[data-list-trash-header="true"]')?.textContent ?? '').includes('Corbeille (1)');
    });
    assert.ok(env.root.querySelector('[data-list-trash-header="true"] .trash-icon-svg'));
    assert.equal((env.root.innerHTML ?? '').includes('🗑️'), false);

    (env.root.querySelector(`[data-list-restore="${recA.id}"]`) as HTMLElement).click();
    await waitUntil('Corbeille vide après restauration', () => {
      return (env.root.querySelector('[data-list-trash-header="true"]')?.textContent ?? '').includes('Corbeille (0)');
    });
    assert.equal(
      env.root.querySelector('#header-total-elements')?.getAttribute('data-total-elements-count'),
      '2'
    );
  } finally {
    teardown(env, renderer);
  }
});

test('Flux 3 — Case Terminé (masquage immédiat + Undo) & propagation WBS (modale choix + 1 Undo atomique)', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnet(ownerId, 'Carnet WBS', { hideCompletedByDefault: true });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const solo = makeRec(carnet.id, { title: 'Tâche Solo', rankKey: 'a0' });
    const parent = makeRec(carnet.id, { title: 'Projet Parent', rankKey: 'a1' });
    const child1 = makeRec(carnet.id, { title: 'Sous-tâche 1', rankKey: 'a0', parentId: parent.id });
    const child2 = makeRec(carnet.id, { title: 'Sous-tâche 2', rankKey: 'a1', parentId: parent.id });
    for (const r of [solo, parent, child1, child2]) {
      await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: r });
    }

    renderer = createRenderer(env);
    await renderer.mount(env.root);
    await waitUntil('liste montée avec Solo et Parent', () => {
      return env.root.querySelector(`[data-record-id="${solo.id}"]`) !== null;
    });

    // Cocher Terminé sur Solo -> disparaît immédiatement (hideCompletedByDefault) + toast Undo + hiddenCompletedCount = 1
    const soloDoneCb = env.root.querySelector(
      `[data-record-id="${solo.id}"] [data-list-toggle-done="true"]`
    ) as HTMLInputElement;
    soloDoneCb.checked = true;
    soloDoneCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    await waitUntil('Solo masqué immédiatement', () => {
      return env.root.querySelector(`[data-record-id="${solo.id}"]`) === null;
    });
    assert.equal(
      env.root.querySelector('[data-hidden-kind="completed"]')?.textContent?.includes('1'),
      true
    );

    // Undo restaure Solo immédiatement
    await env.commandBus.undo(carnet.id);
    await waitUntil('Solo restauré par Undo', () => {
      return env.root.querySelector(`[data-record-id="${solo.id}"]`) !== null;
    });

    // Cocher Terminé sur Parent avec 2 enfants actifs -> ouvre la modale choix WBS -> Clôturer branche
    const parentDoneCb = env.root.querySelector(
      `[data-record-id="${parent.id}"] [data-list-toggle-done="true"]`
    ) as HTMLInputElement;
    parentDoneCb.checked = true;
    parentDoneCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    await waitUntil('modale WBS ouverte', () => {
      return env.harness.document.querySelector('[data-wbs-complete-choice="branch"]') !== null;
    });
    (env.harness.document.querySelector('[data-wbs-complete-choice="branch"]') as unknown as HTMLElement).click();

    await waitUntil('Parent et 2 enfants terminés', () => {
      return env.root.querySelector(`[data-record-id="${parent.id}"]`) === null;
    });
    const pAfter = (await env.client.getRecord(parent.id)).record;
    const c1After = (await env.client.getRecord(child1.id)).record;
    const c2After = (await env.client.getRecord(child2.id)).record;
    assert.equal(pAfter?.statusCode, 'termine');
    assert.equal(c1After?.statusCode, 'termine');
    assert.equal(c2After?.statusCode, 'termine');

    // 1 seul Undo restaure toute la branche atomiquement
    await env.commandBus.undo(carnet.id);
    const pUndone = (await env.client.getRecord(parent.id)).record;
    const c1Undone = (await env.client.getRecord(child1.id)).record;
    const c2Undone = (await env.client.getRecord(child2.id)).record;
    assert.equal(pUndone?.statusCode, 'active');
    assert.equal(c1Undone?.statusCode, 'active');
    assert.equal(c2Undone?.statusCode, 'active');
  } finally {
    teardown(env, renderer);
  }
});

test('Flux 4 — Récurrences (hideRecurrencesByDefault <-> showRecurrences, projection dueLocal seul, complétion occurrence & éditeur)', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnet(ownerId, 'Carnet Récurrences', {
      hideCompletedByDefault: true,
      hideRecurrencesByDefault: true,
      primaryDateField: 'due',
    });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const normalRec = makeRec(carnet.id, { title: 'Tâche Ponctuelle', rankKey: 'a0' });
    const recurringDueOnly = makeRec(carnet.id, {
      title: 'Facture Hebdo',
      rankKey: 'a1',
      timeMode: 'date_only',
      startLocal: null,
      dueLocal: '2026-05-15',
      facets: {
        recurrences: {
          rule: { frequency: 'weekly', interval: 1, endRule: { kind: 'none' } },
        },
      },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: normalRec });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: recurringDueOnly });

    renderer = createRenderer(env);
    await renderer.mount(env.root);

    // Par défaut (hideRecurrencesByDefault: true), la fiche maître reste visible et seules les occurrences virtuelles sont masquées
    await waitUntil('occurrences virtuelles masquées par défaut', () => {
      const chip = env.root.querySelector('[data-hidden-kind="recurrences"]')?.textContent ?? '';
      return chip.length > 0 && !chip.startsWith('0 ');
    });
    assert.ok(env.root.querySelector(`[data-record-id="${recurringDueOnly.id}"]`), 'La fiche maître reste visible');
    assert.equal(env.root.querySelector(`[data-virtual-occurrence="true"][data-series-record-id="${recurringDueOnly.id}"]`), null);

    // Activer « Afficher les récurrences » via Affichage & Filtres -> les occurrences virtuelles (cyan) apparaissent
    (env.root.querySelector('.cami-filters-trigger') as HTMLElement).click();
    await waitUntil('panneau filtres ouvert', () => {
      return env.harness.document.querySelector('[data-filters-toggle="showRecurrences"]') !== null;
    });
    const recToggle = env.harness.document.querySelector(
      '[data-filters-toggle="showRecurrences"]'
    ) as unknown as HTMLInputElement;
    recToggle.checked = true;
    recToggle.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (env.harness.document.querySelector('.cami-filters-panel .btn-modal-close') as unknown as HTMLElement).click();

    await waitUntil('occurrence virtuelle 2026-05-22 projetée en cyan', () => {
      const row = env.root.querySelector(`[data-virtual-occurrence="true"][data-series-record-id="${recurringDueOnly.id}"]`);
      return row?.getAttribute('data-occurrence-key') === `${recurringDueOnly.id}|2026-05-22|1`
        && row.classList.contains('cami-list-row--virtual-occurrence');
    });

    // Occurrence virtuelle : zéro case Terminé, zéro case sélection multiple, bouton « Modifier l'élément maître »
    const virtualRow = env.root.querySelector(`[data-occurrence-key="${recurringDueOnly.id}|2026-05-22|1"]`)!;
    assert.equal(virtualRow.querySelector('[data-list-toggle-done="true"]'), null, '0 case Terminé sur virtuelle');
    assert.equal(virtualRow.querySelector('[data-list-select="true"]'), null, '0 case sélection sur virtuelle');

    (virtualRow.querySelector('[data-list-title="true"]') as HTMLElement).click();
    await waitUntil('bouton Modifier l élément maître visible dans détails inline', () => {
      return (
        env.root.querySelector('[data-action="edit-master-record"]') !== null &&
        env.root.querySelector('[data-action="complete-occurrence"]') === null &&
        env.root.querySelector('[data-action="detach-occurrence"]') === null
      );
    });

    // Clic « Modifier l'élément maître » -> éditeur ouvert sur le maître avec résumé FR dans l'en-tête Récurrences
    (env.root.querySelector('[data-action="edit-master-record"]') as HTMLElement).click();
    await waitUntil('éditeur ouvert sur le maître avec brique récurrences + résumé FR', () => {
      const headerSummary = env.harness.document.querySelector(
        '.cami-editor-modal [data-editor-section="recurrences"] .cami-editor-accordion-summary'
      )?.textContent ?? '';
      return env.harness.document.querySelector('.cami-editor-modal [data-editor-section="recurrences"]') !== null
        && headerSummary.includes('Hebdomadaire');
    });
    assert.equal(
      env.harness.document.querySelector('.cami-editor-modal .cami-editor-essential .cami-editor-accordion-summary'),
      null,
      'Le résumé ne doit pas apparaître près des dates'
    );
    (env.harness.document.querySelector('.cami-editor-modal .btn-modal-close') as unknown as HTMLElement).click();
    await waitUntil('éditeur fermé', () => env.harness.document.querySelector('.cami-editor-modal') === null);

    // Cocher Terminé sur le maître -> historique créé (termine) + maître avancé à 2026-05-22 (toujours actif en 1re ligne)
    const masterDoneCb = env.root.querySelector(
      `[data-record-id="${recurringDueOnly.id}"] [data-list-toggle-done="true"]`
    ) as HTMLInputElement;
    masterDoneCb.checked = true;
    masterDoneCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    await waitUntil('maître avancé à 2026-05-22 et prochaine virtuelle à 2026-05-29', () => {
      const masterRow = env.root.querySelector(`[data-record-id="${recurringDueOnly.id}"]`);
      const nextVirtual = env.root.querySelector(
        `[data-virtual-occurrence="true"][data-occurrence-key="${recurringDueOnly.id}|2026-05-29|1"]`
      );
      return masterRow?.getAttribute('data-primary-date') === '2026-05-22' && nextVirtual !== null;
    });
    const seriesAfter = (await env.client.getRecord(recurringDueOnly.id)).record;
    assert.equal(seriesAfter?.statusCode, 'active');
    assert.equal(seriesAfter?.dueLocal, '2026-05-22');
  } finally {
    teardown(env, renderer);
  }
});

test('Flux 5 — 3 catégories négatives (annulation WBS 0 écriture, readOnly sans Terminé mais dépliage OK, changement Carnet + unmount propre)', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet1 = makeCarnet(ownerId, 'Carnet Principal');
    const roSpace = makeCarnet(ownerId, 'Carnet Lecture Seule', {}, {
      visibility: 'shared',
      ownerUserId: generateUuidV7(FIXED_NOW_MS - 1000),
      acl: { [ownerId!]: 'read' },
    });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet1.id, space: carnet1 });
    await env.client.upsertSpace(roSpace);

    const parent = makeRec(carnet1.id, { title: 'Parent Annulable', rankKey: 'a0' });
    const child = makeRec(carnet1.id, { title: 'Enfant Actif', rankKey: 'a0', parentId: parent.id });
    const roRec = makeRec(roSpace.id, {
      title: 'Archive Lecture Seule',
      rankKey: 'a0',
      facets: { core: { description: 'Détail lisible en readOnly' } },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet1.id, record: parent });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet1.id, record: child });
    await env.client.upsertRecord(roRec);

    renderer = createRenderer(env);
    await renderer.mount(env.root);
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: carnet1.id });
    await waitUntil('carnet1 monté', () => env.root.querySelector(`[data-record-id="${parent.id}"]`) !== null);

    // Négatif (1) : Annuler la modale WBS -> 0 écriture en base
    const cb = env.root.querySelector(
      `[data-record-id="${parent.id}"] [data-list-toggle-done="true"]`
    ) as HTMLInputElement;
    cb.checked = true;
    cb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    await waitUntil('modale WBS ouverte', () => {
      return env.harness.document.querySelector('[data-wbs-complete-choice="cancel"]') !== null;
    });
    (env.harness.document.querySelector('[data-wbs-complete-choice="cancel"]') as unknown as HTMLElement).click();
    await waitUntil('modale WBS fermée', () => {
      return env.harness.document.querySelector('[data-wbs-complete-choice="cancel"]') === null;
    });
    assert.equal((await env.client.getRecord(parent.id)).record?.statusCode, 'active');
    assert.equal((await env.client.getRecord(child.id)).record?.statusCode, 'active');

    // Négatif (2) : Basculer vers le Carnet readOnly -> aucune case Terminé, mais dépliage inline lecture directe fonctionne
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: roSpace.id });
    await waitUntil('carnet readOnly monté', () => {
      return env.root.querySelector(`[data-record-id="${roRec.id}"]`) !== null;
    });
    assert.equal(env.root.querySelector('[data-list-toggle-done="true"]'), null);
    (env.root.querySelector(`[data-record-id="${roRec.id}"] [data-list-title="true"]`) as HTMLElement).click();
    await waitUntil('détails inline lisibles en readOnly', () => {
      return (
        env.root.querySelector('[data-list-row-details="true"]')?.textContent?.includes('Détail lisible en readOnly') === true
      );
    });
    assert.equal(env.root.querySelectorAll('.cami-action-bar--fixed').length, 1);

    // Négatif (3) : Cycle unmount() propre sans fuite DOM
    renderer.unmount();
    assert.equal(env.root.children.length, 0);
  } finally {
    teardown(env, renderer);
  }
});

test('Flux 6 — Correctifs post-4.1 : réconciliation email sync, Terminé à droite, barre V1 & sélecteur, filtre sans doublon, entités inline', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const pcUserId = '01950000-0000-7000-8000-00000000aa01';
    const phoneUserId = '01950000-0000-7000-8000-00000000bb02';
    const otherUserId = '01950000-0000-7000-8000-00000000cc03';

    await env.client.upsertSpace({
      id: pcUserId,
      kind: 'user_profile',
      name: 'Camille PC',
      templateId: null,
      payload: { userId: pcUserId, displayName: 'Camille PC', email: 'Camille@Example.org', role: 'admin' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    await env.client.upsertSpace({
      id: phoneUserId,
      kind: 'user_profile',
      name: 'Camille Mobile',
      templateId: null,
      payload: { userId: phoneUserId, displayName: 'Camille Mobile', email: '  camille@example.org  ', role: 'admin' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    await env.client.upsertSpace({
      id: otherUserId,
      kind: 'user_profile',
      name: 'Autre',
      templateId: null,
      payload: { userId: otherUserId, displayName: 'Autre', email: 'autre@example.org', role: 'admin' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    await env.client.setDeviceKv('active_user_id', phoneUserId);
    await env.client.setDeviceKv('device_settings', { activeUserId: phoneUserId });

    const ownCarnet = makeCarnet(pcUserId, 'Carnet Synchro PC');
    const foreignCarnet = makeCarnet(otherUserId, 'Carnet Tiers');
    await env.client.upsertSpace(ownCarnet);
    await env.client.upsertSpace(foreignCarnet);

    const recEntity = makeRec(ownCarnet.id, {
      title: 'Contact support',
      rankKey: 'a0',
      facets: { core: { description: 'Site https://example.org et mail contact@example.org' } },
    });
    const recVault = {
      ...makeRec(ownCarnet.id, {
        title: 'Secret coffre',
        rankKey: 'a1',
        facets: { core: { description: 'Ne pas exposer https://secret.example.org' } },
      }),
      vaultScope: 'vault-main',
    };
    await env.client.upsertRecord(recEntity);
    await env.client.upsertRecord(recVault);

    renderer = createRenderer(env);
    await renderer.mount(env.root);
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: ownCarnet.id });
    await waitUntil('carnet synchronisé déverrouillé en écriture', () => {
      return env.root.querySelector(`[data-record-id="${recEntity.id}"]`) !== null;
    });

    // 1. Profil mobile réconcilié avec PC (même email normalisé) => écriture rétablie
    assert.equal(env.userContext.getActiveUser()?.userId, pcUserId);
    assert.equal(renderer.getState().readOnly, false);

    // 2. Ordre 2.B1 : Date principale + Case Terminé dans .cami-list-row-main, Case de sélection à droite dans .cami-list-row-meta
    assert.notEqual(
      env.root.querySelector(`[data-record-id="${recEntity.id}"] .cami-list-row-main [data-list-primary-date="true"]`),
      null
    );
    assert.notEqual(
      env.root.querySelector(`[data-record-id="${recEntity.id}"] .cami-list-row-main .cami-list-done-slot [data-list-toggle-done="true"]`),
      null
    );
    assert.equal(
      env.root.querySelector(`[data-record-id="${recEntity.id}"] .cami-list-row-main [data-list-select="true"]`),
      null
    );
    assert.notEqual(
      env.root.querySelector(`[data-record-id="${recEntity.id}"] .cami-list-row-meta [data-list-select="true"]`),
      null
    );

    // 3. Barre d'outils V1 complète + micro visible + sélecteur de vue + zéro doublon Filtres
    for (const id of [
      'new_element', 'quick_voice', 'display_filters', 'tools',
      'rename_carnet', 'save_now', 'show_completed', 'show_recurrences',
      'select_all', 'dnd_nesting', 'toggle_expand_all', 'sort_order',
      'quick_zoom', 'print', 'vault_lock', 'trash',
    ]) {
      const tbBtn = env.root.querySelector(`.cami-header [data-action-id="${id}"]`) as HTMLElement | null;
      assert.notEqual(tbBtn, null, `bouton manquant: ${id}`);
      assert.equal(tbBtn?.querySelector('.cami-btn-label'), null, `libellé visible inattendu sur: ${id}`);
      assert.ok((tbBtn?.getAttribute('title') ?? '').trim().length > 0, `infobulle title manquante sur: ${id}`);
      assert.ok((tbBtn?.getAttribute('aria-label') ?? '').trim().length > 0, `aria-label manquant sur: ${id}`);
    }
    assert.notEqual(env.root.querySelector('[data-header-view-selector="true"]'), null);
    assert.equal((env.root.querySelector('.cami-filters-trigger-wrap') as HTMLElement | null)?.hidden, true);

    // 4. Entités interactives lazy inline : visibles sur élément normal, bloquées sur vaultScope
    (env.root.querySelector(`[data-record-id="${recEntity.id}"] [data-list-title="true"]`) as HTMLElement).click();
    await waitUntil('liens entités inline affichés', () => {
      return env.root.querySelector(`[data-record-id="${recEntity.id}"] [data-list-row-entities="true"] a.cami-list-entity-link`) !== null;
    });
    const entityHrefs = Array.from(
      env.root.querySelectorAll(`[data-record-id="${recEntity.id}"] a.cami-list-entity-link`)
    ).map((a) => a.getAttribute('href'));
    assert.ok(entityHrefs.some((h) => h?.startsWith('https://example.org')));
    assert.ok(entityHrefs.some((h) => h === 'mailto:contact@example.org'));

    (env.root.querySelector(`[data-record-id="${recVault.id}"] [data-list-title="true"]`) as HTMLElement).click();
    await waitUntil('détails coffre dépliés', () => {
      return env.root.querySelector(`[data-record-id="${recVault.id}"] [data-list-row-details="true"]`) !== null;
    });
    assert.equal(env.root.querySelector(`[data-record-id="${recVault.id}"] [data-list-row-entities="true"]`), null);

    // 5. Isolation conservée pour un autre email distinct
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: foreignCarnet.id });
    await waitUntil('carnet tiers ouvert en lecture seule', () => {
      return renderer?.getState().activeCarnetId === foreignCarnet.id && renderer?.getState().readOnly === true;
    });
  } finally {
    teardown(env, renderer);
  }
});

test('Flux 7 — Projection récurrences (passé + à venir, annuelle today+1j, ancres start/end/custom, plafond 5 ans & dateRange explicite)', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnet(ownerId, 'Carnet Récurrences Multi-Dates', {
      hideCompletedByDefault: true,
      hideRecurrencesByDefault: false,
      primaryDateField: 'due',
    });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    // 1. Mensuel démarré il y a 4 mois (FIXED_NOW_MS = 2026-05-15) -> occurrences passées + à venir
    const pastMonthly = makeRec(carnet.id, {
      title: 'Relevé Mensuel Passé',
      rankKey: 'a0',
      timeMode: 'date_only',
      dueLocal: '2026-01-15',
      facets: {
        recurrences: { rule: { frequency: 'monthly', interval: 1, endRule: { kind: 'none' } } },
      },
    });
    // 2. Annuel avec échéance today + 1 j (2026-05-16) -> au moins 3 occurrences virtuelles
    const yearlyFuture = makeRec(carnet.id, {
      title: 'Assurance Annuelle',
      rankKey: 'a1',
      timeMode: 'date_only',
      dueLocal: '2026-05-16',
      facets: {
        recurrences: { rule: { frequency: 'yearly', interval: 1, endRule: { kind: 'none' } } },
      },
    });
    // 3. Ancre 'start', 'end' et 'custom:date_controle'
    const anchoredStart = makeRec(carnet.id, {
      title: 'Série Ancre Début',
      rankKey: 'a2',
      timeMode: 'date_only',
      startLocal: '2026-05-02',
      dueLocal: '2026-05-06',
      facets: {
        recurrences: {
          rule: {
            frequency: 'monthly',
            interval: 1,
            anchor: 'start',
            endRule: { kind: 'count', maxOccurrences: 2 },
          },
        },
      },
    });
    const anchoredEnd = makeRec(carnet.id, {
      title: 'Série Ancre Fin',
      rankKey: 'a3',
      timeMode: 'date_only',
      startLocal: '2026-05-02',
      endLocal: '2026-05-09',
      facets: {
        recurrences: {
          rule: {
            frequency: 'monthly',
            interval: 1,
            anchor: 'end',
            endRule: { kind: 'count', maxOccurrences: 2 },
          },
        },
      },
    });
    const anchoredCustom = makeRec(carnet.id, {
      title: 'Contrôle Technique',
      rankKey: 'a4',
      timeMode: 'none',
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
    // 4. Cas négatif : règle sans aucune date -> 0 occurrence virtuelle, 0 crash
    const undatedRecurring = makeRec(carnet.id, {
      title: 'Récurrence Sans Date',
      rankKey: 'a5',
      facets: {
        recurrences: { rule: { frequency: 'weekly', interval: 1, endRule: { kind: 'none' } } },
      },
    });
    // 5. Cas négatif : quotidienne démarrée il y a 5 ans -> plafonnée à 400 avec futur préservé
    const fiveYearsDaily = makeRec(carnet.id, {
      title: 'Routine 5 Ans',
      rankKey: 'a6',
      timeMode: 'date_only',
      dueLocal: '2021-05-15',
      facets: {
        recurrences: { rule: { frequency: 'daily', interval: 1, endRule: { kind: 'none' } } },
      },
    });

    for (const rec of [
      pastMonthly,
      yearlyFuture,
      anchoredStart,
      anchoredEnd,
      anchoredCustom,
      undatedRecurring,
      fiveYearsDaily,
    ]) {
      await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: rec });
    }

    renderer = createRenderer(env);
    await renderer.mount(env.root);

    await waitUntil('occurrences virtuelles projetées dans la vue liste', () => {
      return (
        env.root.querySelector(`[data-occurrence-key="${pastMonthly.id}|2026-02-15|1"]`) !== null &&
        env.root.querySelector(`[data-occurrence-key="${yearlyFuture.id}|2029-05-16|3"]`) !== null
      );
    });

    // Passé + futur sur le mensuel démarré il y a 4 mois
    assert.notEqual(env.root.querySelector(`[data-occurrence-key="${pastMonthly.id}|2026-02-15|1"]`), null);
    assert.notEqual(env.root.querySelector(`[data-occurrence-key="${pastMonthly.id}|2026-04-15|3"]`), null);
    assert.notEqual(env.root.querySelector(`[data-occurrence-key="${pastMonthly.id}|2026-06-15|5"]`), null);

    // Annuel today + 1 j : au moins 3 occurrences virtuelles
    const yearlyRows = env.root.querySelectorAll(
      `[data-virtual-occurrence="true"][data-series-record-id="${yearlyFuture.id}"]`
    );
    assert.ok(yearlyRows.length >= 3, `>= 3 virtuelles annuelles attendues, reçu ${yearlyRows.length}`);

    // primaryDateField='due' prime sur les anciennes ancres rule.anchor par élément (zéro repli silencieux si dueLocal absent)
    assert.notEqual(env.root.querySelector(`[data-occurrence-key="${anchoredStart.id}|2026-06-06|1"]`), null);
    assert.equal(
      env.root.querySelectorAll(`[data-virtual-occurrence="true"][data-series-record-id="${anchoredEnd.id}"]`).length,
      0
    );
    assert.equal(
      env.root.querySelectorAll(`[data-virtual-occurrence="true"][data-series-record-id="${anchoredCustom.id}"]`).length,
      0
    );

    // Sans date : maître présent, 0 virtuelle
    assert.notEqual(env.root.querySelector(`[data-record-id="${undatedRecurring.id}"]`), null);
    assert.equal(
      env.root.querySelectorAll(`[data-virtual-occurrence="true"][data-series-record-id="${undatedRecurring.id}"]`).length,
      0
    );

    // Quotidienne 5 ans : plafonnée à 400 et conserve le futur (2026-05-15 et 2027-05-15)
    const daily5yRows = env.root.querySelectorAll(
      `[data-virtual-occurrence="true"][data-series-record-id="${fiveYearsDaily.id}"]`
    );
    assert.equal(daily5yRows.length, 400);
    const daily5yKeys = Array.from(daily5yRows).map(
      (el) => el.getAttribute('data-occurrence-key') ?? ''
    );
    assert.equal(
      daily5yKeys.some((k) => k.includes('|2026-05-15|')),
      true,
      'occurrence du jour 2026-05-15 attendue dans les 400 conservées'
    );
    assert.equal(
      daily5yKeys.some((k) => k.includes('|2027-05-15|')),
      true,
      'occurrence future 2027-05-15 attendue dans les 400 conservées'
    );

    // Filtre dateRange explicite strictement prioritaire via le panneau Affichage & Filtres
    (env.root.querySelector('.cami-filters-trigger') as HTMLElement).click();
    await waitUntil('panneau filtres ouvert (dateRange)', () => {
      return env.harness.document.querySelector('[data-filters-date="from"]') !== null;
    });
    const fromInp = env.harness.document.querySelector(
      '[data-filters-date="from"]'
    ) as unknown as HTMLInputElement;
    const toInp = env.harness.document.querySelector(
      '[data-filters-date="to"]'
    ) as unknown as HTMLInputElement;
    fromInp.value = '2026-04-01';
    fromInp.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    toInp.value = '2026-06-30';
    toInp.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (env.harness.document.querySelector('.cami-filters-panel .btn-modal-close') as unknown as HTMLElement).click();

    await waitUntil('filtre dateRange explicite appliqué (Option 1B : virtuelles dans la plage projetées)', () => {
      return (
        env.root.querySelector(`[data-record-id="${pastMonthly.id}"]`) === null &&
        env.root.querySelector(`[data-occurrence-key="${pastMonthly.id}|2026-04-15|3"]`) !== null &&
        env.root.querySelector(`[data-record-id="${anchoredStart.id}"]`) !== null &&
        env.root.querySelector(`[data-occurrence-key="${anchoredStart.id}|2026-06-06|1"]`) !== null
      );
    });
    assert.notEqual(env.root.querySelector(`[data-occurrence-key="${pastMonthly.id}|2026-05-15|4"]`), null);
    assert.equal(env.root.querySelector(`[data-occurrence-key="${yearlyFuture.id}|2027-05-16|1"]`), null);
  } finally {
    teardown(env, renderer);
  }
});

function createMobileRenderer(env: RealFlowEnv): UniversalRendererController {
  return createUniversalRenderer({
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
    isSmallScreen: true,
  });
}

test('Flux 8 — Clic direct [data-action-id="show_recurrences"] (aria-pressed, passé+futur, annuelle, startLocal seul, ancre end à Terminé, remasquage)', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnet(ownerId, 'Carnet Barre Récurrences', {
      hideCompletedByDefault: true,
      hideRecurrencesByDefault: true,
      primaryDateField: 'end',
    });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const pastMonthly = makeRec(carnet.id, {
      title: 'Loyer Mensuel',
      rankKey: 'a0',
      timeMode: 'date_only',
      dueLocal: '2026-02-15',
      endLocal: '2026-02-15',
      facets: {
        recurrences: { rule: { frequency: 'monthly', interval: 1, endRule: { kind: 'none' } } },
      },
    });
    const yearlyFuture = makeRec(carnet.id, {
      title: 'Cotisation Annuelle',
      rankKey: 'a1',
      timeMode: 'date_only',
      dueLocal: '2026-06-20',
      endLocal: '2026-06-20',
      facets: {
        recurrences: { rule: { frequency: 'yearly', interval: 1, endRule: { kind: 'none' } } },
      },
    });
    const startOnly = makeRec(carnet.id, {
      title: 'Réunion Début Seul',
      rankKey: 'a2',
      timeMode: 'date_only',
      startLocal: '2026-05-05',
      endLocal: '2026-05-05',
      dueLocal: null,
      facets: {
        recurrences: { rule: { frequency: 'monthly', interval: 1, anchor: 'start', endRule: { kind: 'count', maxOccurrences: 3 } } },
      },
    });
    const endAnchored = makeRec(carnet.id, {
      title: 'Clôture Ancre Fin',
      rankKey: 'a3',
      timeMode: 'date_only',
      startLocal: '2026-05-02',
      endLocal: '2026-05-09',
      dueLocal: null,
      facets: {
        recurrences: { rule: { frequency: 'monthly', interval: 1, anchor: 'end', endRule: { kind: 'count', maxOccurrences: 3 } } },
      },
    });
    for (const r of [pastMonthly, yearlyFuture, startOnly, endAnchored]) {
      await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: r });
    }

    renderer = createRenderer(env);
    await renderer.mount(env.root);

    await waitUntil('barre prête avec show_recurrences inactif', () => {
      const btn = env.root.querySelector('.cami-header [data-action-id="show_recurrences"]');
      const chip = env.root.querySelector('[data-hidden-kind="recurrences"]')?.textContent ?? '';
      return btn !== null && btn.getAttribute('aria-pressed') === 'false' && chip.length > 0;
    });
    assert.equal(
      env.root.querySelector('.cami-header [data-action-id="show_recurrences"]')?.classList.contains('cami-toolbar-action--active'),
      false
    );
    assert.equal(env.root.querySelectorAll('[data-virtual-occurrence="true"]').length, 0);

    // 1er clic direct -> aria-pressed="true", classe active, occurrences passées + futures + annuelle + startLocal seul visibles
    (env.root.querySelector('.cami-header [data-action-id="show_recurrences"]') as HTMLElement).click();
    await waitUntil('occurrences virtuelles affichées après clic direct', () => {
      const btn = env.root.querySelector('.cami-header [data-action-id="show_recurrences"]');
      return (
        btn?.getAttribute('aria-pressed') === 'true' &&
        btn.classList.contains('cami-toolbar-action--active') &&
        env.root.querySelector(`[data-occurrence-key="${pastMonthly.id}|2026-03-15|1"]`) !== null &&
        env.root.querySelector(`[data-occurrence-key="${pastMonthly.id}|2026-06-15|4"]`) !== null &&
        env.root.querySelector(`[data-occurrence-key="${yearlyFuture.id}|2027-06-20|1"]`) !== null &&
        env.root.querySelector(`[data-occurrence-key="${startOnly.id}|2026-06-05|1"]`) !== null
      );
    });
    assert.equal(env.root.querySelector('[data-hidden-kind="recurrences"]'), null);

    // Passage à Terminé d'une fiche maître à ancre 'end' -> originKey basée sur endLocal (2026-05-09), pas startLocal (2026-05-02)
    const endDoneCb = env.root.querySelector(
      `[data-record-id="${endAnchored.id}"] [data-list-toggle-done="true"]`
    ) as HTMLInputElement;
    endDoneCb.checked = true;
    endDoneCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    let materializedEndFound = false;
    for (let i = 0; i < 80; i += 1) {
      const allRecs = (await env.client.queryRecords({ ownerCarnetId: carnet.id, limit: 100, offset: 0 })).page.items;
      if (allRecs.some((r) => r.recurrenceOriginKey === `${endAnchored.id}|2026-05-09|0` && r.statusCode === 'termine')) {
        materializedEndFound = true;
        break;
      }
      await flush(12);
    }
    assert.ok(
      materializedEndFound,
      'La clé matérialisée doit utiliser l’ancre endLocal (2026-05-09)'
    );

    // 2e clic direct -> aria-pressed="false", 0 occurrence virtuelle affichée, maître endAnchored avancé visible à 2026-06-09
    (env.root.querySelector('.cami-header [data-action-id="show_recurrences"]') as HTMLElement).click();
    await waitUntil('occurrences virtuelles remasquées au 2e clic et maître avancé visible', () => {
      const btn = env.root.querySelector('.cami-header [data-action-id="show_recurrences"]');
      const virtuals = Array.from(env.root.querySelectorAll('[data-virtual-occurrence="true"]'));
      const masterRow = env.root.querySelector(`[data-record-id="${endAnchored.id}"]`);
      return (
        btn?.getAttribute('aria-pressed') === 'false' &&
        !btn.classList.contains('cami-toolbar-action--active') &&
        virtuals.length === 0 &&
        masterRow?.getAttribute('data-primary-date') === '2026-06-09'
      );
    });
  } finally {
    teardown(env, renderer);
  }
});

test('Flux 9 — État pressed dans le menu débordement mobile …, parent WBS replié & limite SQL > 50', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnet(ownerId, 'Carnet Mobile & WBS', {
      hideCompletedByDefault: true,
      hideRecurrencesByDefault: true,
    });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const parent = makeRec(carnet.id, { title: 'Parent WBS Replié', rankKey: 'a0' });
    const childRecurring = makeRec(carnet.id, {
      title: 'Sous-tâche Récurrente',
      rankKey: 'a0',
      parentId: parent.id,
      timeMode: 'date_only',
      startLocal: '2026-05-15',
      dueLocal: '2026-05-15',
      facets: {
        recurrences: { rule: { frequency: 'monthly', interval: 1, endRule: { kind: 'count', maxOccurrences: 3 } } },
      },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: parent });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: childRecurring });

    renderer = createMobileRenderer(env);
    await renderer.mount(env.root);

    // 1. Parent replié -> le compteur d'occurrences masquées inaccessibles n'est PAS annoncé
    await waitUntil('parent WBS monté replié', () => {
      return env.root.querySelector(`[data-record-id="${parent.id}"] [data-list-expand="true"]`) !== null;
    });
    assert.equal(
      env.root.querySelector('[data-hidden-kind="recurrences"]'),
      null,
      'Aucune occurrence masquée inaccessible ne doit être annoncée sous un parent replié'
    );

    // Déplier le parent -> le compteur réapparaît aussitôt
    (env.root.querySelector(`[data-record-id="${parent.id}"] [data-list-expand="true"]`) as HTMLElement).click();
    await waitUntil('badge récurrences masquées visible après dépliage', () => {
      return (env.root.querySelector('[data-hidden-kind="recurrences"]')?.textContent ?? '').includes('2');
    });

    // 2. Déplier la barre d'outils mobile (repliée par défaut) puis ouvrir le menu débordement …
    (env.root.querySelector('[data-action="toggle-toolbar"]') as HTMLElement).click();
    await waitUntil('bouton débordement … visible sur mobile', () => {
      return env.root.querySelector('[data-action="toolbar-overflow"]') !== null;
    });
    (env.root.querySelector('[data-action="toolbar-overflow"]') as HTMLElement).click();
    await waitUntil('menu débordement ouvert (inactif)', () => {
      const btn = env.harness.document.querySelector('[data-toolbar-overflow-menu="true"] [data-action-id="show_recurrences"]');
      return btn !== null && btn.getAttribute('aria-pressed') === 'false';
    });
    const ovBtnBefore = env.harness.document.querySelector(
      '[data-toolbar-overflow-menu="true"] [data-action-id="show_recurrences"]'
    ) as unknown as HTMLElement;
    assert.equal(ovBtnBefore.classList.contains('cami-toolbar-action--active'), false);
    ovBtnBefore.click();

    await waitUntil('occurrences projetées après clic mobile', () => {
      return env.root.querySelector(`[data-occurrence-key="${childRecurring.id}|2026-06-15|1"]`) !== null;
    });

    // Rouvrir le menu … -> l'état actif est bien visible (aria-pressed="true" + .cami-toolbar-action--active)
    (env.root.querySelector('[data-action="toolbar-overflow"]') as HTMLElement).click();
    await waitUntil('menu débordement ouvert (actif)', () => {
      const btn = env.harness.document.querySelector('[data-toolbar-overflow-menu="true"] [data-action-id="show_recurrences"]');
      return btn !== null && btn.getAttribute('aria-pressed') === 'true' && btn.classList.contains('cami-toolbar-action--active');
    });
    clearOverlayStack();

    // 3. Limite SQL > 50 : ajouter 55 tâches normales puis 1 tâche récurrente au-delà du rang 50
    const carnetBig = makeCarnet(ownerId, 'Carnet >50', {
      hideCompletedByDefault: true,
      hideRecurrencesByDefault: true,
    });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnetBig.id, space: carnetBig });
    for (let i = 0; i < 55; i += 1) {
      const padded = String(i).padStart(3, '0');
      await env.commandBus.dispatch({
        kind: 'record.create',
        targetCarnetId: carnetBig.id,
        record: makeRec(carnetBig.id, { title: `Tâche ${padded}`, rankKey: `a${padded}` }),
      });
    }
    const lateRecurring = makeRec(carnetBig.id, {
      title: 'Récurrente Rang 56',
      rankKey: 'z999',
      timeMode: 'date_only',
      startLocal: '2026-05-15',
      dueLocal: '2026-05-15',
      facets: {
        recurrences: { rule: { frequency: 'monthly', interval: 1, endRule: { kind: 'count', maxOccurrences: 3 } } },
      },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnetBig.id, record: lateRecurring });

    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: carnetBig.id });
    await waitUntil('compteur récurrences masquées détecté au-delà du rang 50', () => {
      return (env.root.querySelector('[data-hidden-kind="recurrences"]')?.textContent ?? '').includes('2');
    });
  } finally {
    teardown(env, renderer);
  }
});

test('Flux 10 — Couture réelle primaryDateField Carnet : projection, complétion 1re occurrence et éditeur sans select d’ancrage', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnet(ownerId, 'Carnet Date Personnalisée', {
      hideCompletedByDefault: true,
      hideRecurrencesByDefault: false,
      primaryDateField: 'custom:date_controle',
      customFields: [
        { fieldId: 'date_controle', customLabel: 'Date contrôle', type: 'date', order: 0 },
      ],
    });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    const series = makeRec(carnet.id, {
      title: 'Inspection Annuelle',
      rankKey: 'a0',
      timeMode: 'date_only',
      startLocal: '2026-05-01',
      dueLocal: '2026-05-05',
      facets: {
        custom: { date_controle: '2026-05-20' },
        recurrences: {
          enabled: true,
          rule: {
            frequency: 'monthly',
            interval: 1,
            anchor: 'due',
            endRule: { kind: 'count', maxOccurrences: 3 },
          },
        },
      },
    });
    await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: series });

    renderer = createRenderer(env);
    await renderer.mount(env.root);

    // 1. Projection pilotée par custom:date_controle (2026-06-20, 2026-07-20) malgré rule.anchor='due'
    await waitUntil('occurrences projetées sur custom:date_controle', () => {
      return (
        env.root.querySelector(`[data-occurrence-key="${series.id}|2026-06-20|1"]`) !== null &&
        env.root.querySelector(`[data-occurrence-key="${series.id}|2026-07-20|2"]`) !== null
      );
    });

    // 2. Ouvrir l'éditeur -> zéro <select name="anchor"> et mention lecture seule reflète Date contrôle
    (env.root.querySelector(`[data-record-id="${series.id}"] [data-list-title="true"]`) as HTMLElement).click();
    await waitUntil('barre action active affichée', () => env.root.querySelector('[data-action-id="edit"]') !== null);
    (env.root.querySelector('[data-action-id="edit"]') as HTMLElement).click();
    await waitUntil('éditeur ouvert avec mention lecture seule Carnet', () => {
      return env.harness.document.querySelector('.cami-editor-modal [data-recurrence-anchor-info="true"]') !== null;
    });
    assert.equal(env.harness.document.querySelector('.cami-editor-modal select[name="anchor"]'), null);
    assert.equal(
      env.harness.document.querySelector('.cami-editor-modal [data-recurrence-anchor-info="true"]')?.textContent,
      i18n.t('brique.recurrences.anchor_readonly_carnet', { field: 'Date contrôle (20/05/2026)' })
    );
    (env.harness.document.querySelector('.cami-editor-modal .btn-modal-close') as unknown as HTMLElement).click();
    await waitUntil('éditeur fermé proprement', () => env.harness.document.querySelector('.cami-editor-modal') === null);

    // 3. Compléter la 1re occurrence (maître) -> originKey basée sur custom:date_controle (2026-05-20)
    const doneCb = env.root.querySelector(
      `[data-record-id="${series.id}"] [data-list-toggle-done="true"]`
    ) as HTMLInputElement;
    doneCb.checked = true;
    doneCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    let materializedFound = false;
    for (let i = 0; i < 80; i += 1) {
      const allRecs = (await env.client.queryRecords({ ownerCarnetId: carnet.id, limit: 100, offset: 0 })).page.items;
      if (allRecs.some((r) => r.recurrenceOriginKey === `${series.id}|2026-05-20|0` && r.statusCode === 'termine')) {
        materializedFound = true;
        break;
      }
      await flush(12);
    }
    assert.ok(materializedFound, 'La complétion de la 1re occurrence doit utiliser custom:date_controle (2026-05-20)');
  } finally {
    teardown(env, renderer);
  }
});

test('Flux 11 — Tri par défaut primary_date (start/due/end/custom:*), ordre 2.B1, tons 1.A et priorité dynamique 3.C1', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnet(ownerId, 'Carnet Tri Principal', {
      hideCompletedByDefault: false,
      primaryDateField: 'start',
      customFields: [
        { fieldId: 'date_controle', customLabel: 'Date contrôle', type: 'date', showInList: true, order: 0 },
      ],
    });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });

    // FIXED_NOW_MS = 2026-05-15T10:00:00Z
    const rAlpha = makeRec(carnet.id, {
      title: 'Alpha',
      rankKey: 'a0',
      timeMode: 'date_only',
      startLocal: '2026-05-25',
      dueLocal: '2026-05-10', // en retard sur due, futur sur start
      endLocal: '2026-05-30',
      priorityCode: 'normale',
      facets: { custom: { date_controle: '2026-05-28' } },
    });
    const rBeta = makeRec(carnet.id, {
      title: 'Bêta',
      rankKey: 'a1',
      timeMode: 'date_only',
      startLocal: '2026-05-05', // en retard sur start
      dueLocal: '2026-05-22',
      endLocal: '2026-05-12', // en retard sur end
      priorityCode: 'normale',
      facets: { custom: { date_controle: '2026-05-04' } }, // en retard sur custom
    });
    const rGamma = makeRec(carnet.id, {
      title: 'Gamma Super',
      rankKey: 'a2',
      timeMode: 'date_only',
      startLocal: '2026-05-18',
      dueLocal: '2026-05-19',
      endLocal: '2026-05-20',
      priorityCode: 'super',
      facets: { custom: { date_controle: '2026-05-17' } },
    });
    const rUndated = makeRec(carnet.id, {
      title: 'Sans Date',
      rankKey: 'a3',
      priorityCode: 'critique',
    });
    for (const r of [rAlpha, rBeta, rGamma, rUndated]) {
      await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: r });
    }

    renderer = createRenderer(env);
    await renderer.mount(env.root);

    const readRowIds = (): string[] =>
      Array.from(env.root.querySelectorAll('.cami-list-row')).map(
        (el) => el.getAttribute('data-record-id') ?? ''
      );

    // 1. Défaut 'start' : Bêta (05/05, overdue) -> Gamma (18/05, prio:super) -> Alpha (25/05, prio:normale) -> Sans Date (prio:critique)
    await waitUntil('tri primary_date=start monté', () => readRowIds().join(',') === `${rBeta.id},${rGamma.id},${rAlpha.id},${rUndated.id}`);
    assert.equal(env.root.querySelector(`[data-record-id="${rBeta.id}"]`)?.getAttribute('data-row-tone'), 'overdue');
    assert.equal(
      env.root.querySelector(`[data-record-id="${rBeta.id}"] .cami-badge--priority`)?.getAttribute('data-priority'),
      'critique'
    );
    assert.equal(env.root.querySelector(`[data-record-id="${rGamma.id}"]`)?.getAttribute('data-row-tone'), 'prio:super');
    assert.equal(env.root.querySelector(`[data-record-id="${rUndated.id}"]`)?.getAttribute('data-row-tone'), 'prio:critique');
    assert.equal(
      env.root.querySelector(`[data-record-id="${rUndated.id}"] [data-list-primary-date="true"]`)?.textContent,
      '—'
    );

    // 2. Bascule sur 'due' : Alpha (10/05, overdue) -> Gamma (19/05) -> Bêta (22/05, redevient normale) -> Sans Date
    const updatePrimary = async (field: 'start' | 'due' | 'end' | 'custom:date_controle'): Promise<void> => {
      const latestSpace = (await env.client.getSpace(carnet.id)).space!;
      await env.commandBus.dispatch({
        kind: 'space.upsert',
        targetCarnetId: carnet.id,
        space: { ...latestSpace, payload: { ...latestSpace.payload, primaryDateField: field } },
      });
    };

    await updatePrimary('due');
    await waitUntil('tri primary_date=due appliqué', () => readRowIds().join(',') === `${rAlpha.id},${rGamma.id},${rBeta.id},${rUndated.id}`);
    assert.equal(env.root.querySelector(`[data-record-id="${rAlpha.id}"]`)?.getAttribute('data-row-tone'), 'overdue');
    assert.equal(env.root.querySelector(`[data-record-id="${rBeta.id}"]`)?.getAttribute('data-row-tone'), 'prio:normale');
    assert.equal(env.root.querySelector(`[data-record-id="${rAlpha.id}"] [data-list-due="true"]`), null);

    // 3. Bascule sur 'end' : Bêta (12/05, overdue) -> Gamma (20/05) -> Alpha (30/05) -> Sans Date
    await updatePrimary('end');
    await waitUntil('tri primary_date=end appliqué', () => readRowIds().join(',') === `${rBeta.id},${rGamma.id},${rAlpha.id},${rUndated.id}`);
    assert.equal(
      env.root.querySelector(`[data-record-id="${rBeta.id}"] [data-list-primary-date="true"]`)?.textContent,
      '12/05/2026'
    );
    assert.equal(env.root.querySelector(`[data-record-id="${rBeta.id}"]`)?.getAttribute('data-row-tone'), 'overdue');

    // 4. Bascule sur 'custom:date_controle' : Bêta (04/05) -> Gamma (17/05) -> Alpha (28/05) -> Sans Date
    await updatePrimary('custom:date_controle');
    await waitUntil('tri primary_date=custom appliqué', () => {
      return (
        readRowIds().join(',') === `${rBeta.id},${rGamma.id},${rAlpha.id},${rUndated.id}` &&
        env.root.querySelector(`[data-record-id="${rBeta.id}"] [data-list-primary-date="true"]`)?.textContent === '04/05/2026'
      );
    });
    assert.equal(env.root.querySelector(`[data-record-id="${rBeta.id}"] [data-list-custom-date="date_controle"]`), null);

    // 5. Filtre « Critique » (critique_dynamic 3.C1) avec primaryDateField='custom:date_controle' -> retient Bêta (retard) + Sans Date (critique)
    (env.root.querySelector('.cami-filters-trigger') as HTMLElement).click();
    await waitUntil('panneau filtres ouvert (critique)', () => {
      return env.harness.document.querySelector('[data-filter-priority="critique"]') !== null;
    });
    const critBtn = env.harness.document.querySelector(
      '[data-filter-priority="critique"]'
    ) as unknown as HTMLElement;
    critBtn.click();
    (env.harness.document.querySelector('.cami-filters-panel .btn-modal-close') as unknown as HTMLElement).click();

    await waitUntil('filtre critique_dynamic sur custom:date_controle appliqué', () => {
      return readRowIds().join(',') === `${rBeta.id},${rUndated.id}`;
    });
  } finally {
    teardown(env, renderer);
  }
});

test('Flux 12 — Modèle v1 strict : complétion maître récurrent (historique + avance + 1 Undo), zéro virtuelle inactive & enabled:false', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnet(ownerId, 'Carnet Prompt 3 V1', { hideCompletedByDefault: true, hideRecurrencesByDefault: true, primaryDateField: 'due' });
    await env.commandBus.dispatch({ kind: 'space.upsert', targetCarnetId: carnet.id, space: carnet });
    const ponctuel = makeRec(carnet.id, { title: 'Ponctuel Daté', rankKey: 'a0', timeMode: 'date_only', dueLocal: '2026-05-18' });
    const series = makeRec(carnet.id, { title: 'Série Active', rankKey: 'a1', timeMode: 'date_only', dueLocal: '2026-05-15', facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1 } } } });
    const disabled = makeRec(carnet.id, { title: 'Sans Réc', rankKey: 'a2', timeMode: 'date_only', dueLocal: '2026-05-19', facets: { recurrences: { enabled: false, rule: { frequency: 'weekly', interval: 1 } } } });
    for (const r of [ponctuel, series, disabled]) await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: r });
    renderer = createRenderer(env);
    await renderer.mount(env.root);
    await waitUntil('3 lignes montées', () => env.root.querySelector(`[data-record-id="${ponctuel.id}"]`) !== null && env.root.querySelector(`[data-record-id="${disabled.id}"]`) !== null);
    assert.equal(env.root.querySelector(`[data-record-id="${disabled.id}"] .cami-ico-recurrence`), null);
    const toggleCb = (sel: string, checked: boolean): void => { const el = env.root.querySelector(sel) as HTMLInputElement; el.checked = checked; el.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event); };
    const setToggles = async (keys: readonly string[]): Promise<void> => {
      (env.root.querySelector('.cami-filters-trigger') as HTMLElement).click();
      await waitUntil('filtres ouverts', () => env.harness.document.querySelector('[data-filters-toggle="showCompleted"]') !== null);
      for (const k of keys) { const el = env.harness.document.querySelector(`[data-filters-toggle="${k}"]`) as unknown as HTMLInputElement; el.checked = true; el.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event); }
      (env.harness.document.querySelector('.cami-filters-panel .btn-modal-close') as unknown as HTMLElement).click();
    };
    toggleCb(`[data-record-id="${ponctuel.id}"] [data-list-toggle-done="true"]`, true);
    await waitUntil('ponctuel masqué', () => env.root.querySelector(`[data-record-id="${ponctuel.id}"]`) === null);
    await setToggles(['showCompleted']);
    await waitUntil('ponctuel coché affiché', () => env.root.querySelector(`[data-record-id="${ponctuel.id}"]`)?.classList.contains('cami-list-row--completed') === true);
    toggleCb(`[data-record-id="${ponctuel.id}"] [data-list-toggle-done="true"]`, false);
    await waitUntil('ponctuel rouvert', () => env.root.querySelector(`[data-record-id="${ponctuel.id}"]`)?.getAttribute('data-status-code') === 'active');
    toggleCb(`[data-record-id="${series.id}"] [data-list-toggle-done="true"]`, true);
    await waitUntil('historique créé et maître avancé à 2026-05-22', () => env.root.querySelector(`[data-record-id="${series.id}"]`)?.getAttribute('data-primary-date') === '2026-05-22' && env.root.querySelector(`[data-occurrence-key="${series.id}|2026-05-15|0"]`)?.classList.contains('cami-list-row--completed') === true);
    const histId = env.root.querySelector(`[data-occurrence-key="${series.id}|2026-05-15|0"]`)!.getAttribute('data-record-id')!;
    assert.equal(((await env.client.getRecord(histId)).record!.facets.recurrences as Record<string, unknown>)?.enabled, true);
    assert.equal(env.root.querySelectorAll(`[data-virtual-occurrence="true"][data-series-record-id="${histId}"]`).length, 0);
    assert.equal((await env.commandBus.undo(carnet.id)).ok, true);
    await waitUntil('Undo restaure le maître à 2026-05-15 sans historique', () => env.root.querySelector(`[data-record-id="${series.id}"]`)?.getAttribute('data-primary-date') === '2026-05-15' && env.root.querySelector(`[data-occurrence-key="${series.id}|2026-05-15|0"]`) === null);
    for (const statusCode of ['termine', 'archivable', 'supprime'] as const) await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: carnet.id, record: makeRec(carnet.id, { title: `Inact ${statusCode}`, rankKey: 'b0', timeMode: 'date_only', dueLocal: '2026-05-15', statusCode, facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1 } } } }) });
    await setToggles(['showRecurrences', 'showCompleted', 'showArchivable']);
    await flush(60);
    assert.equal(env.root.querySelectorAll('[data-virtual-occurrence="true"][data-status-code="termine"], [data-virtual-occurrence="true"][data-status-code="archivable"], [data-virtual-occurrence="true"][data-status-code="supprime"]').length, 0);
  } finally { teardown(env, renderer); }
});
