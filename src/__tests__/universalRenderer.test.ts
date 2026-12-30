/**
 * @file src/__tests__/universalRenderer.test.ts
 * @description Tests bout-en-bout de `UniversalRenderer` et `ShellModalsBridge` (Lot 3.3.10)
 *   sur SQLite réel (`NodeSqliteTestDriver` + `DataWorker`) et `domTestHarness`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { BriquePlugin, ViewPlugin } from '../contracts/plugins.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createCrashGuard } from '../kernel/crashGuard.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createProgressBus } from '../kernel/progressBus.ts';
import { createQueryBus, createUiActionBus } from '../kernel/queryAndUiBus.ts';
import { createDefaultSoloAdminProfile, createUserContext } from '../kernel/userContext.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  clearRegisteredBriquePlugins,
  clearRegisteredViewPlugins,
  createUniversalRenderer,
  registerBriquePlugin,
  registerViewPlugin,
  type UniversalRendererController,
} from '../renderer/universalRenderer.ts';
import {
  buildUpdatedCarnetPayload,
  spaceToCarnetSettings,
} from '../renderer/shellCarnetSettingsMapper.ts';
import { deduplicationBriquePlugin } from '../briques/deduplication/index.ts';
import { installDomHarness, MockEvent, type DomHarnessInstance } from './helpers/domTestHarness.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function toWorkerDriver(base: NodeSqliteTestDriver): DataWorkerDriverLike {
  return {
    exec: (sql, params) => base.exec(sql, params),
    query: (sql, params) => base.query(sql, params),
    queryOne: (sql, params) => base.queryOne(sql, params),
    transaction: (fn) => base.transaction(fn),
    getUserVersion: () => base.getUserVersion(),
    setUserVersion: (v) => base.setUserVersion(v),
    quickCheck: () => base.quickCheck(),
    close: () => {},
    writePreMigrationSnapshot: async () => 'cami_pre_migration_v0.sqlite',
    restorePreMigrationSnapshot: async () => true,
  };
}

function createWorkerBridge(baseDriver: NodeSqliteTestDriver) {
  let portRef: WorkerPortLike | null = null;
  let terminated = false;
  const controller = createDataWorkerController({
    openDriver: async () => toWorkerDriver(baseDriver),
    postMessage: (msg) => {
      if (terminated) return;
      const cloned = structuredClone(msg);
      queueMicrotask(() => { if (!terminated) portRef?.onmessage?.({ data: cloned }); });
    },
  });
  const client = createDataWorkerClient({
    timeoutMs: 5_000,
    workerFactory: () => {
      portRef = {
        onmessage: null, onerror: null, onmessageerror: null,
        postMessage(rawReq) {
          if (terminated) return;
          const clonedReq = structuredClone(rawReq) as DataWorkerRequest;
          void (async () => {
            const rawResp = await controller.handleRequest(clonedReq);
            if (terminated) return;
            const clonedResp = structuredClone(rawResp);
            queueMicrotask(() => { if (!terminated) portRef?.onmessage?.({ data: clonedResp }); });
          })();
        },
        terminate() { terminated = true; portRef = null; },
      };
      return portRef;
    },
  });
  return { client, controller };
}

const flush = (ms = 20): Promise<void> => new Promise((r) => setTimeout(r, ms));
async function waitUntil(pred: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!pred()) {
    if (Date.now() - start > timeoutMs) throw new Error('waitUntil_timeout');
    await flush(15);
  }
}

function clearOverlayStack(): void {
  for (let i = 0; i < 32; i += 1) {
    const top = navigationOverlayStack.getTop();
    if (!top) break;
    if (!navigationOverlayStack.pop(top.id, 'programmatic')) break;
  }
}

function makeCarnetSpace(
  id: string,
  name: string,
  opts: {
    visibility?: 'private' | 'public';
    ownerUserId?: string | null;
    templateId?: string | null;
    defaultViewId?: string;
    enabledModules?: string[];
  } = {}
): CanonicalSpace {
  return {
    id, kind: 'carnet', name, templateId: opts.templateId ?? null,
    payload: {
      categoryId: null, iconId: '1B', toneId: '2', timeMode: 'none',
      defaultViewId: opts.defaultViewId ?? 'liste',
      enabledModules: opts.enabledModules ?? [],
      hideCompletedByDefault: false, hideArchivableByDefault: false, hideRecurrencesByDefault: false,
      customFields: [], savedViews: [],
      access: { visibility: opts.visibility ?? 'private', ownerUserId: opts.ownerUserId ?? null, acl: {} },
      trashPolicy: { autoPurgeDays: null, warnMediaThresholdMb: 50, warnItemsThreshold: 200 },
      archivePolicy: { includeArchivesInSearchByDefault: false, autoSuggestAfterDays: null, coldMediaOffloadEnabled: false, requireSealForProbativeRecords: false },
      settings: {},
    },
    fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
  };
}

function makeMockBriquePlugin(
  id: string,
  handlers: { mount?: BriquePlugin<HTMLElement>['mount']; unmount?: BriquePlugin<HTMLElement>['unmount'] } = {}
): BriquePlugin<HTMLElement> {
  return {
    id,
    labelKey: `module.${id}`,
    descriptionKey: `module.${id}_desc`,
    iconId: '1B',
    mount: handlers.mount ?? (() => {}),
    unmount: handlers.unmount ?? (() => {}),
    detecterUsageDansDonnees: () => null,
    preparerDestinationAvantTransfert: () => ({ nextSpacePatch: {}, addedReferenceCount: 0 }),
    purgeZeroTrace: async () => {},
  };
}

function makeElementRecord(carnetId: string, title: string, nowMs = Date.now()): CanonicalRecord {
  return {
    id: generateUuidV7(nowMs), ownerCarnetId: carnetId, parentId: null, kind: 'element', rankKey: 'n',
    title, timeMode: 'none', startLocal: null, endLocal: null, startTz: null, endTz: null,
    startUtcMs: null, endUtcMs: null, dueLocal: null, dueUtcMs: null, reminders: [],
    statusCode: 'active', priorityCode: 'normale', facets: {}, fieldHlc: {},
    vaultScope: null, encryptedPayload: null, schemaVersion: 1, createdBy: null, updatedBy: null,
    createdAtMs: nowMs, updatedAtMs: nowMs, hlcUpdated: '', archivedAtMs: null, archivePackId: null,
    sealedHash: null, recurrenceOriginKey: null, trashedAtMs: null, deletedAt: null,
  };
}

async function setupEnv(userCtxOverride?: ReturnType<typeof createUserContext>) {
  const harness: DomHarnessInstance = installDomHarness();
  const driver = createNodeSqliteTestDriver();
  const { client } = createWorkerBridge(driver);
  await client.init();
  const userContext = userCtxOverride ?? createUserContext();
  const entitlementGate = createEntitlementGate();
  const commandBus = createCommandBus({ dataPort: client, userContext, entitlementGate });
  const queryBus = createQueryBus({ dataPort: client });
  const uiActionBus = createUiActionBus();
  const progressBus = createProgressBus();
  const crashGuard = createCrashGuard({ doc: harness.document as unknown as Document, win: harness.window as unknown as Window });
  const rootEl = harness.document.createElement('div');
  harness.document.body.appendChild(rootEl);
  const root = rootEl as unknown as HTMLElement;
  return { harness, driver, client, userContext, entitlementGate, commandBus, queryBus, uiActionBus, progressBus, crashGuard, root };
}

test('First-Run Option 1 -> profil Claire -> 1er Carnet -> ajout élément -> Ctrl+Z Undo -> Ctrl+Y Redo sur SQLite', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    renderer = createUniversalRenderer({
      dataPort: env.client, commandBus: env.commandBus, queryBus: env.queryBus,
      uiActionBus: env.uiActionBus, progressBus: env.progressBus, userContext: env.userContext,
      entitlementGate: env.entitlementGate, crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document, win: env.harness.window as unknown as Window,
    });
    await renderer.mount(env.root);

    assert.ok(env.root.querySelector('.cami-first-run') !== null, 'First-Run Option 1 affiché au démarrage vierge');
    const nameInput = env.root.querySelector('input[name="first_run_display_name"]') as any;
    const emailInput = env.root.querySelector('input[name="first_run_email"]') as any;
    assert.ok(nameInput !== null && emailInput !== null);
    nameInput.value = 'Claire';
    nameInput.dispatchEvent(new MockEvent('input', { bubbles: true }));
    emailInput.value = 'claire@example.fr';
    emailInput.dispatchEvent(new MockEvent('input', { bubbles: true }));

    const createBtn = env.root.querySelector('[data-first-run-action="create-carnet"]') as any;
    createBtn.click();

    await waitUntil(() => env.root.querySelector('.cami-workspace') !== null);
    const profiles = await env.queryBus.listSpaces('user_profile');
    assert.equal(profiles.length, 1);
    assert.equal(profiles[0].name, 'Claire');

    const carnets = await env.queryBus.listSpaces('carnet');
    assert.equal(carnets.length, 1);
    const carnetId = carnets[0].id;

    const quickInput = env.root.querySelector('[data-quick-create-input="true"]') as any;
    const quickBtn = env.root.querySelector('[data-action="quick-create-submit"]') as any;
    quickInput.value = 'Acheter du pain';
    quickBtn.click();

    await waitUntil(() => env.root.querySelectorAll('[data-record-id]').length === 1);
    assert.ok((env.root.querySelector('[data-record-id]')?.textContent ?? '').includes('Acheter du pain'));

    env.harness.document.dispatchEvent(new MockEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
    await waitUntil(() => env.root.querySelectorAll('[data-record-id]').length === 0);
    const afterUndo = await env.queryBus.queryRecords({ ownerCarnetId: carnetId, limit: 30, offset: 0 });
    assert.equal(afterUndo.page.totalCount, 0);

    env.harness.document.dispatchEvent(new MockEvent('keydown', { key: 'y', ctrlKey: true, bubbles: true, cancelable: true }));
    await waitUntil(() => env.root.querySelectorAll('[data-record-id]').length === 1);
    const afterRedo = await env.queryBus.queryRecords({ ownerCarnetId: carnetId, limit: 30, offset: 0 });
    assert.equal(afterRedo.page.totalCount, 1);
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('Audit Tranche 3.3 (P0.1, P0.2, P0.6, P1.1-P1.5, P1.9, P2.5, P2.6) — focus recherche, barre action, modales, ARIA & mobile', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    // Pré-seeding Unknown-Field Pass-Through (P1.1) et syncTransport (P1.2)
    await env.client.upsertSpace({
      id: 'app_global_preferences', kind: 'app_global_preferences', name: 'App Global Preferences',
      templateId: null, payload: { theme: 'dark', accent: '5', syncTransport: 'google_drive', futureGlobalFlag: 'keep-me' },
      fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
    });
    await env.client.upsertSpace({
      id: 'shared_catalog_lists', kind: 'shared_catalog', name: 'Shared Catalog Lists',
      templateId: null, payload: { categories: [], priorities: [], futureCatalogKey: 'preserve-me' },
      fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
    });

    renderer = createUniversalRenderer({
      dataPort: env.client, commandBus: env.commandBus, queryBus: env.queryBus,
      uiActionBus: env.uiActionBus, progressBus: env.progressBus, userContext: env.userContext,
      entitlementGate: env.entitlementGate, crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document, win: env.harness.window as unknown as Window,
      isSmallScreen: true,
    });
    await renderer.mount(env.root);

    // First-Run : laisse icsOwnCalendarTarget vide (P2.5) et crée Carnet irréversible dans Undo (P0.2/1A)
    const nameInput = env.root.querySelector('input[name="first_run_display_name"]') as any;
    const emailInput = env.root.querySelector('input[name="first_run_email"]') as any;
    nameInput.value = 'Claire';
    nameInput.dispatchEvent(new MockEvent('input', { bubbles: true }));
    emailInput.value = 'claire@exemple.fr';
    emailInput.dispatchEvent(new MockEvent('input', { bubbles: true }));
    (env.root.querySelector('[data-first-run-action="create-carnet"]') as any).click();
    await waitUntil(() => env.root.querySelector('.cami-workspace') !== null);

    // P2.6 : ruban header replié par défaut sur mobile (isSmallScreen: true) et totalement absent du DOM
    assert.equal(env.root.querySelector('.cami-header')?.getAttribute('data-toolbar-collapsed'), 'true');
    assert.equal(env.root.querySelector('.cami-header-toolbar'), null);

    const profiles = await env.queryBus.listSpaces('user_profile');
    assert.equal(profiles[0]?.payload?.icsOwnCalendarTarget, '');

    // P1.4 : double clic rapide création rapide -> 1 seul élément créé
    const quickInput = env.root.querySelector('[data-quick-create-input="true"]') as any;
    const quickBtn = env.root.querySelector('[data-action="quick-create-submit"]') as any;
    quickInput.value = 'Rappel dentiste';
    quickBtn.click();
    quickBtn.click();
    await waitUntil(() => env.root.querySelectorAll('[data-record-id]').length === 1);
    await flush(30);
    assert.equal(env.root.querySelectorAll('[data-record-id]').length, 1);

    // P0.1 : l'input de recherche reste exactement le même nœud DOM pendant la saisie
    const searchBefore = env.root.querySelector('[data-workspace-search="true"]') as any;
    assert.ok(searchBefore !== null);
    searchBefore.value = 'dent';
    searchBefore.dispatchEvent(new MockEvent('input', { bubbles: true }));
    await flush(40);
    const searchAfter = env.root.querySelector('[data-workspace-search="true"]');
    assert.ok(searchBefore === searchAfter, 'Le champ recherche ne doit pas être démonté/remonté');
    assert.equal(env.root.querySelectorAll('[data-record-id]').length, 1);
    searchBefore.value = '';
    searchBefore.dispatchEvent(new MockEvent('input', { bubbles: true }));
    await flush(40);

    // P1.9 : carte avec actions n'a pas role="button" sur <article> et utilise .cami-card-trigger
    const cardEl = env.root.querySelector('[data-record-id]') as any;
    assert.equal(cardEl.getAttribute('role'), null);
    const triggerBtn = cardEl.querySelector('.cami-card-trigger') as any;
    assert.ok(triggerBtn !== null);

    // P0.6 / 2A : clic carte active FixedContextActionBar dans .cami-action-bar-slot AVANT <main> avec 4 actions réelles
    triggerBtn.click();
    const shellChildren = Array.from(env.root.querySelector('.cami-app-shell')?.children ?? []);
    const slotIdx = shellChildren.findIndex((c) => c.classList.contains('cami-action-bar-slot'));
    const mainIdx = shellChildren.findIndex((c) => c.tagName === 'MAIN');
    assert.ok(slotIdx > 0 && mainIdx > slotIdx, 'FixedContextActionBar doit être placée sous le header et avant <main>');
    assert.ok(env.root.querySelector('.cami-action-bar-slot .cami-action-bar') !== null);
    assert.ok(env.root.querySelector('[data-action-id="edit"]') !== null);
    assert.ok(env.root.querySelector('[data-action-id="duplicate"]') !== null);
    assert.ok(env.root.querySelector('[data-action-id="archive"]') !== null);
    assert.ok(env.root.querySelector('[data-action-id="delete"]') !== null);
    assert.equal(env.root.querySelector('[data-action-id="sub_element"]') === null, true);
    assert.equal(env.root.querySelector('[data-action-id="transfer_ics"]') === null, true);
    assert.equal(env.root.querySelector('[data-action-id="move"]') === null, true);

    // Action Dupliquer réelle -> 2 éléments dans SQLite
    (env.root.querySelector('[data-action-id="duplicate"]') as any).click();
    await waitUntil(() => env.root.querySelectorAll('[data-record-id]').length === 2);

    // Action Modifier (modale d'édition 6 gabarits) -> titre mis à jour
    (env.root.querySelector('[data-action-id="edit"]') as any).click();
    await waitUntil(() => env.harness.document.querySelector('[data-editor-field="title"]') !== null);
    const editInput = env.harness.document.querySelector('[data-editor-field="title"]') as any;
    editInput.value = 'Dentiste confirmé';
    editInput.dispatchEvent(new MockEvent('input', { bubbles: true }));
    (env.harness.document.querySelector('[data-editor-action="save"]') as any).click();
    await waitUntil(() => (env.root.textContent ?? '').includes('Dentiste confirmé'));

    // P1.9 : clic sur Marquer terminé n'active pas la barre d'action et affiche un toast Undo
    const closeBarBtn = env.root.querySelector('[data-action-id="close-active"]') as any;
    assert.ok(closeBarBtn !== null, 'Le bouton de fermeture de FixedContextActionBar doit exister');
    closeBarBtn.click();
    (env.root.querySelector('[data-record-action="toggle-status"]') as any).click();
    await waitUntil(() => (env.root.querySelector('.cami-toast-stack')?.textContent ?? '').length > 0);
    assert.equal(env.root.querySelector('.cami-action-bar-slot .cami-action-bar') === null, true);

    // P0.2 / 1A : plusieurs Ctrl+Z ne suppriment jamais le Carnet
    for (let i = 0; i < 6; i += 1) {
      env.harness.document.dispatchEvent(new MockEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
      await flush(30);
    }
    const carnetsAfterUndo = await env.queryBus.listSpaces('carnet');
    assert.equal(carnetsAfterUndo.length, 1, 'Le Carnet ne doit jamais être supprimé par Ctrl+Z');
    assert.ok(env.root.querySelector('.cami-workspace') !== null);

    // P2.5 + P1.1 : aperçu thème Modale 1 sans Enregistrer n'écrit pas dans localStorage, et Enregistrer préserve accent + futureGlobalFlag
    const bridge = renderer.getBridge()!;
    env.harness.window.localStorage.setItem('cami_v2_theme', 'dark');
    const m1Preview = await bridge.openGlobalModal();
    (env.harness.document.querySelector('[data-theme-choice="forest"]') as any).click();
    assert.equal(env.harness.window.localStorage.getItem('cami_v2_theme'), 'dark', 'Aperçu ne persiste pas avant Enregistrer');
    const closingPreview = m1Preview.close('close_button');
    const discardConfirmBtn = env.harness.document.querySelector('[data-confirm-dialog="true"] [data-confirm-action="confirm"]') as any;
    assert.ok(discardConfirmBtn !== null, 'Le garde-fou anti-perte ConfirmDialog doit s ouvrir sur fermeture modifiée');
    discardConfirmBtn.click();
    await closingPreview;
    assert.equal(env.harness.document.documentElement.getAttribute('data-theme'), 'dark');

    const m1Save = await bridge.openGlobalModal();
    (env.harness.document.querySelector('[data-theme-choice="light"]') as any).click();
    (env.harness.document.querySelector('[data-action="save-global-settings"]') as any).click();
    await waitUntil(() => !m1Save.isOpen());
    const savedPrefs = await env.queryBus.getSpace('app_global_preferences');
    assert.equal(savedPrefs?.payload?.theme, 'light');
    assert.equal(savedPrefs?.payload?.accent, '5');
    assert.equal(savedPrefs?.payload?.futureGlobalFlag, 'keep-me');

    // P1.1 Modale 4 : préserve futureCatalogKey
    const m4 = await bridge.openSharedModal();
    (env.harness.document.querySelector('input[name="new_carnet_cat"]') as any).value = 'Maison';
    (env.harness.document.querySelector('[data-action="add-category"]') as any).click();
    await flush(30);
    await m4.close('programmatic');
    const savedCatalog = await env.queryBus.getSpace('shared_catalog_lists');
    assert.equal(savedCatalog?.payload?.futureCatalogKey, 'preserve-me');

    // P1.2 : Modale 2 affiche le vrai syncTransport configuré (google_drive)
    const m2 = await bridge.openDeviceModal();
    const diagText = env.harness.document.querySelector('[data-diagnostic-panel="true"]')?.textContent ?? '';
    assert.equal(diagText.includes('google_drive'), true);
    await m2.close('programmatic');

    // P1.3 : import ZIP corrompu génère une notification critical persistante sans rejet non capté
    await assert.rejects(() => bridge.importBackupZip(new Uint8Array([1, 2, 3, 4]), 'smart_merge', false));
    assert.ok(env.root.querySelector('[data-level="critical"]') !== null);

    // P1.5 : 5 clics devMode depuis le menu persistent devMode: true dans local_device_kv
    (env.root.querySelector('.cami-header-menu-btn') as any).click();
    const versionBtn = env.harness.document.querySelector('.cami-drawer-version-trigger') as any;
    for (let i = 0; i < 5; i += 1) versionBtn.click();
    await flush(40);
    const devKv = await env.client.getDeviceKv('device_settings');
    assert.equal((devKv as Record<string, unknown> | undefined)?.devMode, true);
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});


test('Étanchéité stricte readOnly : 0 contrôle d écriture dans le DOM (UserContext standard & EntitlementGate)', async () => {
  const ownerId = generateUuidV7(1000);
  const stdUser = createDefaultSoloAdminProfile({
    userId: generateUuidV7(2000), displayName: 'Lecteur', role: 'standard', defaultPublicCarnetAccess: 'read',
  });
  const env = await setupEnv(createUserContext({ initialUsers: [stdUser], activeUserId: stdUser.userId }));
  let renderer: UniversalRendererController | null = null;
  try {
    const publicCarnet = makeCarnetSpace(generateUuidV7(3000), 'Carnet Public', { visibility: 'public', ownerUserId: ownerId });
    await env.client.upsertSpace(publicCarnet);
    await env.client.upsertRecord(makeElementRecord(publicCarnet.id, 'Élément consultable'));

    renderer = createUniversalRenderer({
      dataPort: env.client, commandBus: env.commandBus, queryBus: env.queryBus,
      uiActionBus: env.uiActionBus, progressBus: env.progressBus, userContext: env.userContext,
      entitlementGate: env.entitlementGate, crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document, win: env.harness.window as unknown as Window,
    });
    await renderer.mount(env.root);

    const ws = env.root.querySelector('.cami-workspace');
    assert.equal(ws?.getAttribute('data-readonly'), 'true');
    assert.ok(env.root.querySelectorAll('[data-readonly-badge="true"]').length >= 1);
    assert.equal(env.root.querySelectorAll('[data-quick-create-input="true"]').length, 0);
    assert.equal(env.root.querySelectorAll('[data-action="quick-create-submit"]').length, 0);
    assert.equal(env.root.querySelectorAll('[data-record-action="toggle-status"]').length, 0);
    assert.equal(env.root.querySelectorAll('[data-record-action="trash"]').length, 0);
    assert.equal(env.root.querySelectorAll('[data-action="carnet-settings"]').length, 0);
    assert.equal(env.root.querySelectorAll('[data-action-id="new_element"]').length, 0);

    // Vérifie aussi le verrouillage EntitlementGate sur template payant en offre gratuite
    const admin = createDefaultSoloAdminProfile({ userId: ownerId, role: 'admin' });
    env.userContext.setUsers([admin], admin.userId);
    env.entitlementGate.setDevSimulatedTier('gratuit');
    const proCarnet = makeCarnetSpace(generateUuidV7(4000), 'Carnet Pro', { visibility: 'private', ownerUserId: ownerId, templateId: 'template:31' });
    await env.client.upsertSpace(proCarnet);
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: proCarnet.id });
    assert.equal(env.root.querySelector('.cami-workspace')?.getAttribute('data-readonly'), 'true');
    assert.equal(env.root.querySelectorAll('[data-quick-create-input="true"]').length, 0);
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('UiActionBus, AppContextSnapshot et injection ViewPlugin paresseux (mount + unmount)', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const c1 = makeCarnetSpace(generateUuidV7(1000), 'Alpha', { ownerUserId: ownerId });
    const c2 = makeCarnetSpace(generateUuidV7(1010), 'Bêta', { ownerUserId: ownerId });
    await env.client.upsertSpace(c1);
    await env.client.upsertSpace(c2);
    await env.client.upsertRecord(makeElementRecord(c1.id, 'Dentiste jeudi', 1100));
    await env.client.upsertRecord(makeElementRecord(c1.id, 'Arroser plantes', 1200));
    await env.client.upsertRecord(makeElementRecord(c2.id, 'Facture fibre', 1300));

    renderer = createUniversalRenderer({
      dataPort: env.client, commandBus: env.commandBus, queryBus: env.queryBus,
      uiActionBus: env.uiActionBus, progressBus: env.progressBus, userContext: env.userContext,
      entitlementGate: env.entitlementGate, crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document, win: env.harness.window as unknown as Window,
    });
    await renderer.mount(env.root);

    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c2.id });
    assert.equal(env.uiActionBus.getContextSnapshot().activeCarnetId, c2.id);
    assert.equal(env.uiActionBus.getContextSnapshot().activeCarnetName, 'Bêta');
    assert.equal(env.root.querySelector('.cami-workspace-title')?.textContent, 'Bêta');

    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c1.id });
    await env.uiActionBus.dispatchUiAction({ kind: 'apply_filters', searchQuery: 'Dentiste' });
    assert.equal(env.uiActionBus.getContextSnapshot().searchQuery, 'Dentiste');
    assert.equal(env.root.querySelectorAll('[data-record-id]').length, 1);

    await env.uiActionBus.dispatchUiAction({ kind: 'reset_filters' });
    assert.equal(env.uiActionBus.getContextSnapshot().searchQuery, '');
    assert.equal(env.root.querySelectorAll('[data-record-id]').length, 2);

    let pluginMounts = 0;
    let pluginUnmounts = 0;
    const mockPlugin: ViewPlugin<HTMLElement> = {
      id: 'kanban_mock', labelKey: 'modal3.view_kanban', iconId: '1B',
      mount(ctx) {
        pluginMounts += 1;
        const marker = env.harness.document.createElement('div');
        marker.setAttribute('data-mock-plugin', ctx.carnetId);
        (ctx.container as any).appendChild(marker);
      },
      unmount() { pluginUnmounts += 1; },
    };
    registerViewPlugin('kanban_mock', async () => mockPlugin);
    await env.uiActionBus.dispatchUiAction({ kind: 'switch_view', viewId: 'kanban_mock' });
    assert.equal(pluginMounts, 1);
    assert.ok(env.root.querySelector('[data-mock-plugin]') !== null);

    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c2.id });
    assert.equal(pluginUnmounts, 1);
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('Pont réel des 4 Modales, diagnostic réel crashGuard, export/import ZIP + révocation URL', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  let createUrlCalls = 0;
  let revokeUrlCalls = 0;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const carnet = makeCarnetSpace(generateUuidV7(1000), 'Carnet Principal', { ownerUserId: ownerId });
    await env.client.upsertSpace(carnet);
    env.crashGuard.recordError('data_worker', 'SQLITE_BUSY_RETRY');

    renderer = createUniversalRenderer({
      dataPort: env.client, commandBus: env.commandBus, queryBus: env.queryBus,
      uiActionBus: env.uiActionBus, progressBus: env.progressBus, userContext: env.userContext,
      entitlementGate: env.entitlementGate, crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document, win: env.harness.window as unknown as Window,
      urlApi: {
        createObjectURL() { createUrlCalls += 1; return `blob:mock-${createUrlCalls}`; },
        revokeObjectURL() { revokeUrlCalls += 1; },
      },
    });
    await renderer.mount(env.root);
    const bridge = renderer.getBridge()!;

    // Modale 1 : thème persisté
    const m1 = await bridge.openGlobalModal();
    const lightBtn = env.harness.document.querySelector('[data-theme-choice="light"]') as any;
    assert.ok(lightBtn !== null);
    lightBtn.click();
    const save1 = env.harness.document.querySelector('[data-action="save-global-settings"]') as any;
    assert.ok(save1 !== null);
    save1.click();
    await waitUntil(() => !m1.isOpen());
    const prefs = await env.queryBus.getSpace('app_global_preferences');
    assert.equal(prefs?.payload?.theme, 'light');

    // Modale 2 : diagnostic réel crashGuard présent dans le DOM
    const m2 = await bridge.openDeviceModal();
    const diagText = env.harness.document.querySelector('[data-diagnostic-panel="true"]')?.textContent ?? '';
    assert.ok(diagText.includes('SQLITE_BUSY_RETRY'));
    const save2 = env.harness.document.querySelector('[data-action="save-device-settings"]') as any;
    assert.ok(save2 !== null);
    save2.click();
    await waitUntil(() => !m2.isOpen());
    const devSettings = await bridge.readDeviceSettings();
    assert.ok(devSettings.deviceId.length > 0);

    // Modale 3 & Modale 4
    const m3 = await bridge.openCarnetModal(carnet.id);
    assert.ok(m3 !== null);
    await m3!.close('programmatic');
    const m4 = await bridge.openSharedModal();
    await m4.close('programmatic');

    // Export / Import ZIP avec révocation Blob URL différée (P2.4 : 0 immédiat, 1 au dispose/unmount)
    const exp = await bridge.exportBackupZip();
    assert.equal(createUrlCalls, 1);
    assert.equal(revokeUrlCalls, 0, 'La révocation Blob URL est différée (1 000 ms) pour ne pas couper le téléchargement');
    assert.ok(exp.byteLength > 0);
    const rawExp = await env.client.exportBackupZip({ appVersion: '2.0.0.0' });
    const imp = await bridge.importBackupZip(rawExp.zipBytes, 'smart_merge', false);
    assert.ok(imp.carnets >= 1);
    renderer.unmount();
    assert.equal(revokeUrlCalls, 1, 'La révocation Blob URL est bien exécutée au démontage');
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('3 catégories négatives (rejet 4B, titre vide sans SQLite, 10 bascules sans fuite écouteurs)', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const c1 = makeCarnetSpace(generateUuidV7(1000), 'Carnet Un', { ownerUserId: ownerId, templateId: 'template:31' });
    const c2 = makeCarnetSpace(generateUuidV7(1010), 'Carnet Deux', { ownerUserId: ownerId, templateId: 'template:1' });
    await env.client.upsertSpace(c1);
    await env.client.upsertSpace(c2);
    await env.client.upsertRecord(makeElementRecord(c1.id, 'Élément protégé'));

    renderer = createUniversalRenderer({
      dataPort: env.client, commandBus: env.commandBus, queryBus: env.queryBus,
      uiActionBus: env.uiActionBus, progressBus: env.progressBus, userContext: env.userContext,
      entitlementGate: env.entitlementGate, crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document, win: env.harness.window as unknown as Window,
    });
    await renderer.mount(env.root);
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c1.id });

    // Négatif 2 : titre vide refusé proprement sans écriture SQLite
    const quickInput = env.root.querySelector('[data-quick-create-input="true"]') as any;
    const quickBtn = env.root.querySelector('[data-action="quick-create-submit"]') as any;
    quickInput.value = '   ';
    quickBtn.click();
    await flush(20);
    assert.ok((env.root.querySelector('[data-quick-create-error="true"]')?.textContent ?? '').length > 0);
    const beforeBlocked = await env.queryBus.queryRecords({ ownerCarnetId: c1.id, limit: 30, offset: 0 });
    assert.equal(beforeBlocked.page.totalCount, 1);

    // Négatif 1 : rejet CommandBus READ_ONLY_CARNET sur template payant (P0.5) -> notification persistante 4B (blocked)
    env.entitlementGate.setMode('downgraded_readonly');
    assert.equal(env.entitlementGate.isCarnetReadOnlyByEntitlement('template:1'), false, 'Carnet gratuit reste inscriptible');
    const trashBtn = env.root.querySelector('[data-record-action="trash"]') as any;
    trashBtn.click();
    await waitUntil(() => env.root.querySelector('[data-level="blocked"]') !== null);
    assert.equal(env.root.querySelector('[data-level="blocked"]')?.getAttribute('data-level'), 'blocked');
    env.entitlementGate.setMode('dev_unrestricted');
    await renderer.refresh();

    // Négatif 3 : bascule répétée 10 fois entre 2 Carnets + 1 Undo + unmount() propre
    for (let i = 0; i < 10; i += 1) {
      await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: i % 2 === 0 ? c2.id : c1.id });
    }
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c1.id });

    const qi = env.root.querySelector('[data-quick-create-input="true"]') as any;
    const qb = env.root.querySelector('[data-action="quick-create-submit"]') as any;
    qi.value = 'Item A'; qb.click();
    await waitUntil(() => env.root.querySelectorAll('[data-record-id]').length === 2);
    const qi2 = env.root.querySelector('[data-quick-create-input="true"]') as any;
    const qb2 = env.root.querySelector('[data-action="quick-create-submit"]') as any;
    qi2.value = 'Item B'; qb2.click();
    await waitUntil(() => env.root.querySelectorAll('[data-record-id]').length === 3);

    // 1 seul Ctrl+Z ne doit annuler que Item B (1 undo, jamais 10)
    env.harness.document.dispatchEvent(new MockEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
    await waitUntil(() => env.root.querySelectorAll('[data-record-id]').length === 2);
    const afterOneUndo = await env.queryBus.queryRecords({ ownerCarnetId: c1.id, limit: 30, offset: 0 });
    assert.equal(afterOneUndo.page.totalCount, 2);

    // unmount() nettoie le DOM et détache les écouteurs clavier
    renderer.unmount();
    assert.ok(env.root.querySelector('.cami-app-shell') === null);
    env.harness.document.dispatchEvent(new MockEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
    await flush(25);
    const afterUnmountKey = await env.queryBus.queryRecords({ ownerCarnetId: c1.id, limit: 30, offset: 0 });
    assert.equal(afterUnmountKey.page.totalCount, 2);
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('Passe D2/3 (P0.1, P0.3, P1.2/1A, P1.5 UI) — Defauts 1A, active_user_id, double confirm full_replace & restoreDeletedItems', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  const importCalls: Array<{ mode?: string; restoreDeletedItems?: boolean }> = [];
  const origImport = env.client.importBackupZip.bind(env.client);
  env.client.importBackupZip = async (params) => {
    importCalls.push({ mode: params.mode, restoreDeletedItems: params.restoreDeletedItems });
    return origImport(params);
  };
  try {
    const activeUserId = env.userContext.getActiveUser()?.userId ?? generateUuidV7(1000);
    await env.client.upsertSpace({
      id: activeUserId, kind: 'user_profile', name: 'Alice', templateId: null,
      payload: { userId: activeUserId, displayName: 'Alice', email: 'alice@ex.fr', role: 'admin', locale: 'fr', allowedAppMode: 'simple', defaultPublicCarnetAccess: 'read', canCreatePrivateCarnet: true, canShareOwnCarnet: true, canCreatePublicCarnet: true },
      fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
    });
    await env.client.upsertSpace({
      id: 'app_global_preferences', kind: 'app_global_preferences', name: 'App Global Preferences',
      templateId: null, payload: { theme: 'forest' }, fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
    });
    renderer = createUniversalRenderer({
      dataPort: env.client, commandBus: env.commandBus, queryBus: env.queryBus,
      uiActionBus: env.uiActionBus, progressBus: env.progressBus, userContext: env.userContext,
      entitlementGate: env.entitlementGate, crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document, win: env.harness.window as unknown as Window,
    });
    await renderer.mount(env.root);

    // P0.1 : active_user_id synchronisé dans local_device_kv à l'hydratation
    assert.equal(await env.client.getDeviceKv('active_user_id'), activeUserId);

    // P1.2 (1A) : nouveau Carnet créé avec hideCompletedByDefault=true et hideArchivableByDefault=true
    const bridge = renderer.getBridge()!;
    const createdCarnet = await bridge.createQuickCarnet({ direct: true, name: 'Carnet 1A' });
    assert.ok(createdCarnet !== null);
    assert.equal(createdCarnet!.payload?.hideCompletedByDefault, true);
    assert.equal(createdCarnet!.payload?.hideArchivableByDefault, true);

    // Prépare un ZIP de sauvegarde valide avec thème 'forest'
    const exported = await env.client.exportBackupZip({ appVersion: '2.0.0.0' });
    env.harness.document.documentElement.setAttribute('data-theme', 'dark');

    // P0.3 : modale sauvegarde ZIP — case restoreDeletedItems visible en smart_merge, masquée en full_replace
    const backupModal = await bridge.openBackupModal();
    assert.ok(backupModal);
    const modeSel = backupModal.element.querySelector('select[name="backup_import_mode"]') as HTMLSelectElement;
    const restoreCb = backupModal.element.querySelector('[data-backup-restore-deleted="true"]') as HTMLInputElement;
    const restoreFieldWrap = restoreCb.closest('.cami-field') as HTMLElement;
    const fileInput = backupModal.element.querySelector('[data-backup-file-input="true"]') as any;
    fileInput.files = [{ arrayBuffer: async () => exported.zipBytes.buffer.slice(exported.zipBytes.byteOffset, exported.zipBytes.byteOffset + exported.zipBytes.byteLength) }];

    assert.equal(restoreCb.disabled, false);
    assert.equal(restoreFieldWrap.hasAttribute('hidden'), false);
    assert.equal(restoreCb.checked, false, 'Décochée par défaut');

    // Passe en full_replace -> case masquée et désactivée
    modeSel.value = 'full_replace';
    modeSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(restoreCb.disabled, true);
    assert.equal(restoreFieldWrap.hasAttribute('hidden'), true);

    // Annulation double confirmation full_replace -> importBackupZip NON appelé
    (backupModal.element.querySelector('[data-action="backup-import-zip"]') as HTMLElement).click();
    await waitUntil(() => env.harness.document.querySelector('[data-confirm-dialog="true"]') !== null);
    (env.harness.document.querySelector('[data-confirm-action="cancel"]') as unknown as HTMLElement).click();
    await flush(30);
    assert.equal(importCalls.length, 0, 'Annuler la double confirmation ne doit jamais importer');

    // Double confirmation complète full_replace -> importBackupZip appelé + ré-hydratation thème 'forest'
    (backupModal.element.querySelector('[data-action="backup-import-zip"]') as HTMLElement).click();
    await waitUntil(() => env.harness.document.querySelector('[data-confirm-action="continue"]') !== null);
    (env.harness.document.querySelector('[data-confirm-action="continue"]') as unknown as HTMLElement).click();
    await waitUntil(() => env.harness.document.querySelector('[data-confirm-action="confirm-final"]') !== null);
    (env.harness.document.querySelector('[data-confirm-action="confirm-final"]') as unknown as HTMLElement).click();
    await waitUntil(() => importCalls.length === 1);
    assert.deepEqual(importCalls[0], { mode: 'full_replace', restoreDeletedItems: false });
    await waitUntil(() => env.harness.document.documentElement.getAttribute('data-theme') === 'forest');

    // Mode smart_merge avec case restoreDeletedItems cochée -> transmise à true
    const mergeModal = await bridge.openBackupModal();
    assert.ok(mergeModal);
    const mergeCb = mergeModal.element.querySelector('[data-backup-restore-deleted="true"]') as HTMLInputElement;
    const mergeFile = mergeModal.element.querySelector('[data-backup-file-input="true"]') as any;
    mergeFile.files = fileInput.files;
    mergeCb.checked = true;
    mergeCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (mergeModal.element.querySelector('[data-action="backup-import-zip"]') as HTMLElement).click();
    await waitUntil(() => importCalls.length === 2);
    assert.deepEqual(importCalls[1], { mode: 'smart_merge', restoreDeletedItems: true });
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('4.1b.10A — alias liste->list, chargement paresseux BriquePlugin M1, modale 6 gabarits, filtres & G.3 Corbeille', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const cList = makeCarnetSpace(generateUuidV7(1000), 'Carnet Liste', { ownerUserId: ownerId });
    const instId = generateUuidV7(1005);
    const cPlugin = makeCarnetSpace(generateUuidV7(1010), 'Carnet Briques', {
      ownerUserId: ownerId,
      defaultViewId: 'liste',
      enabledModules: [`planification-capacite:${instId}`, 'priorites'],
    });
    await env.client.upsertSpace(cList);
    await env.client.upsertSpace(cPlugin);

    // 1. G.3 : includeTrashed=true sur Corbeille vide -> 'trash_empty' (jamais 'filtered_empty')
    renderer = createUniversalRenderer({
      dataPort: env.client, commandBus: env.commandBus, queryBus: env.queryBus,
      uiActionBus: env.uiActionBus, progressBus: env.progressBus, userContext: env.userContext,
      entitlementGate: env.entitlementGate, crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document, win: env.harness.window as unknown as Window,
    });
    await renderer.mount(env.root);
    assert.equal(renderer.getState().activeViewId, 'list');
    assert.ok(env.root.querySelector('[data-filters-panel-slot="true"]') !== null);

    await env.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: true });
    await waitUntil(() => env.root.querySelector('[data-empty-state="trash_empty"]') !== null);
    assert.equal(env.root.querySelector('[data-empty-state="filtered_empty"]'), null);
    assert.equal(env.root.querySelector('[data-action="reset-filters"]'), null);
    await env.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: false });

    // 2. Modale 6 gabarits sur création (bouton new_element)
    const newElBtn = env.root.querySelector('[data-action-id="new_element"]') as any;
    assert.ok(newElBtn !== null);
    newElBtn.click();
    await waitUntil(() => env.harness.document.querySelector('[data-editor-field="title"]') !== null);
    const titleInput = env.harness.document.querySelector('[data-editor-field="title"]') as any;
    titleInput.value = 'Créé via 6 gabarits';
    titleInput.dispatchEvent(new MockEvent('input', { bubbles: true }));
    (env.harness.document.querySelector('[data-editor-action="save"]') as any).click();
    await waitUntil(() => (env.root.textContent ?? '').includes('Créé via 6 gabarits'));

    // 3. Alias 'liste' -> 'list' + chargement paresseux BriquePlugin active uniquement (Zéro Trace)
    let viewMountedFor: string | null = null;
    let activeBriqueLoads = 0;
    let inactiveBriqueLoads = 0;
    const listPlugin: ViewPlugin<HTMLElement> = {
      id: 'list', labelKey: 'modal3.view_list', iconId: '1B',
      mount(ctx) {
        viewMountedFor = ctx.carnetId;
        const node = env.harness.document.createElement('div');
        node.setAttribute('data-list-plugin-carnet', ctx.carnetId);
        (ctx.container as any).appendChild(node);
      },
      unmount() {},
    };
    let mountedRecordsLen = -1;
    let elementBriqueLoads = 0;
    const activeBrique = makeMockBriquePlugin('planification-capacite', {
      mount(ctx) {
        mountedRecordsLen = Array.isArray((ctx as { records?: unknown[] }).records)
          ? ((ctx as { records?: unknown[] }).records as unknown[]).length
          : -1;
        const node = env.harness.document.createElement('span');
        node.setAttribute('data-brique-mounted', ctx.instanceId ?? ctx.carnetId);
        (ctx.container as any).appendChild(node);
      },
    });
    registerViewPlugin('list', async () => listPlugin);
    registerBriquePlugin('planification-capacite', async () => { activeBriqueLoads += 1; return activeBrique; });
    registerBriquePlugin('priorites', async () => {
      elementBriqueLoads += 1;
      return makeMockBriquePlugin('priorites');
    });
    registerBriquePlugin('budget', async () => {
      inactiveBriqueLoads += 1;
      return makeMockBriquePlugin('budget');
    });

    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: cPlugin.id });
    assert.equal(renderer.getState().activeViewId, 'list');
    assert.equal(viewMountedFor, cPlugin.id);
    assert.equal(activeBriqueLoads, 1);
    assert.equal(mountedRecordsLen, 1, 'planification-capacite reçoit bien records[] réel du Carnet');
    assert.equal(elementBriqueLoads, 0, 'Arbitrage 1A : priorites (portée élément) ne monte jamais dans le workspace');
    assert.equal(inactiveBriqueLoads, 0, 'Une brique inactive ne doit jamais être chargée (Zéro Trace)');
    assert.equal(
      env.root.querySelector(`[data-brique-id="planification-capacite"][data-brique-instance-id="planification-capacite:${instId}"]`) !== null,
      true
    );
    assert.equal(env.root.querySelector('[data-brique-id="priorites"]'), null);
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    clearRegisteredBriquePlugins();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('4.1b.10A négatifs — annulation modale 6 gabarits, réponses obsolètes & regex invalide, cycle unmount 1x', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const c1 = makeCarnetSpace(generateUuidV7(1000), 'Alpha', {
      ownerUserId: ownerId,
      enabledModules: ['planification-capacite', 'priorites'],
    });
    const c2 = makeCarnetSpace(generateUuidV7(1010), 'Bêta', { ownerUserId: ownerId });
    await env.client.upsertSpace(c1);
    await env.client.upsertSpace(c2);
    await env.client.upsertRecord(makeElementRecord(c1.id, 'Item Alpha', 1100));
    await env.client.upsertRecord(makeElementRecord(c2.id, 'Item Bêta', 1200));

    renderer = createUniversalRenderer({
      dataPort: env.client, commandBus: env.commandBus, queryBus: env.queryBus,
      uiActionBus: env.uiActionBus, progressBus: env.progressBus, userContext: env.userContext,
      entitlementGate: env.entitlementGate, crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document, win: env.harness.window as unknown as Window,
    });
    await renderer.mount(env.root);

    // (1) Annulation : ouvrir modale 6 gabarits, modifier titre, annuler -> 0 commande dispatchée
    const dispatchedKinds: string[] = [];
    const origDispatch = env.commandBus.dispatch.bind(env.commandBus);
    env.commandBus.dispatch = async (cmd) => {
      dispatchedKinds.push(cmd.kind);
      return origDispatch(cmd);
    };
    (env.root.querySelector('[data-action-id="new_element"]') as any).click();
    await waitUntil(() => env.harness.document.querySelector('[data-editor-field="title"]') !== null);
    const titleInput = env.harness.document.querySelector('[data-editor-field="title"]') as any;
    titleInput.value = 'Brouillon annulé';
    titleInput.dispatchEvent(new MockEvent('input', { bubbles: true }));
    (env.harness.document.querySelector('[data-editor-action="cancel"]') as any).click();
    await flush(25);
    const discardBtn = env.harness.document.querySelector('[data-confirm-dialog="true"] [data-confirm-action="confirm"]') as any;
    if (discardBtn) discardBtn.click();
    await flush(30);
    assert.equal(dispatchedKinds.length, 0, 'Annuler la modale 6 gabarits ne doit dispatcher aucune commande');

    // (2a) Regex invalide dans Affichage & Filtres -> erreur affichée, 0 requête en erreur
    const queryCalls: string[] = [];
    const origQuery = env.queryBus.queryRecords.bind(env.queryBus);
    let delayFirstAlpha = false;
    let releaseAlpha: (() => void) | null = null;
    env.queryBus.queryRecords = async (req) => {
      queryCalls.push(`${req.ownerCarnetId}:${req.searchQuery ?? ''}`);
      const res = await origQuery(req);
      if (delayFirstAlpha && req.ownerCarnetId === c1.id) {
        delayFirstAlpha = false;
        await new Promise<void>((resolve) => { releaseAlpha = resolve; });
      }
      return res;
    };
    (env.root.querySelector('[data-action-id="display_filters"]') as any).click();
    await waitUntil(() => env.harness.document.querySelector('[data-filters-search-mode="true"]') !== null);
    const modeSel = env.harness.document.querySelector('[data-filters-search-mode="true"]') as any;
    modeSel.value = 'regex';
    modeSel.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await flush(25);
    const queriesBeforeBadRegex = queryCalls.length;
    const searchInput = env.harness.document.querySelector('[data-filters-search="true"]') as any;
    searchInput.value = '[invalid(';
    searchInput.dispatchEvent(new MockEvent('input', { bubbles: true }));
    await flush(25);
    const errEl = env.harness.document.querySelector('[data-filters-search-error="true"]') as HTMLElement | null;
    assert.ok((errEl?.textContent ?? '').length > 0, 'La regex invalide doit afficher un message d erreur');
    assert.equal(queryCalls.length, queriesBeforeBadRegex, 'La regex invalide ne doit lancer aucune requête');
    const closeFiltersBtn = env.harness.document.querySelector('.cami-filters-panel .cami-modal-close') as any;
    closeFiltersBtn?.click();

    // (2b) Réponse tardive obsolète (renderInFlight/pendingRefresh + latestQuerySeq) : Alpha -> Bêta
    delayFirstAlpha = true;
    const pAlpha = env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c1.id });
    await waitUntil(() => releaseAlpha !== null);
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c2.id });
    releaseAlpha!();
    await pAlpha;
    await waitUntil(() => (env.root.textContent ?? '').includes('Item Bêta'));
    await flush(30);
    assert.ok((env.root.textContent ?? '').includes('Item Bêta'));
    assert.equal((env.root.textContent ?? '').includes('Item Alpha'), false);

    // (3) Cycle mount -> switch carnet -> unmount -> re-mount -> unmount : 1 unmount exact par montage
    let vpUnmounts = 0;
    let bpUnmounts = 0;
    let vpMounts = 0;
    let bpMounts = 0;
    registerViewPlugin('list', async () => ({
      id: 'list', labelKey: 'modal3.view_list', iconId: '1B',
      mount() { vpMounts += 1; },
      unmount() { vpUnmounts += 1; },
    }));
    registerBriquePlugin('planification-capacite', async () => makeMockBriquePlugin('planification-capacite', {
      mount() { bpMounts += 1; },
      unmount() { bpUnmounts += 1; },
    }));
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c1.id });
    assert.equal(vpMounts, 1);
    assert.equal(bpMounts, 1);
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c2.id });
    assert.equal(vpUnmounts, 1);
    assert.equal(bpUnmounts, 1);
    assert.equal(vpMounts, 2);
    renderer.unmount();
    assert.equal(vpUnmounts, 2);
    assert.equal(bpUnmounts, 1);
    assert.equal(env.root.querySelector('.cami-app-shell'), null);

    await renderer.mount(env.root);
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c1.id });
    assert.equal(vpMounts, 3);
    assert.ok(bpMounts >= 2, 'planification-capacite remontée et rafraîchie avec les records');

    // (4) P0.6 : Purge définitive protégée par double confirmation explicite
    const trashRec = makeElementRecord(c1.id, 'À purger P0.6', 1300);
    await env.client.upsertRecord({ ...trashRec, statusCode: 'supprime', trashedAtMs: 1350 });
    const purgeRef: { fn: ((id: string) => void) | null } = { fn: null };
    registerViewPlugin('list', async () => ({
      id: 'list', labelKey: 'modal3.view_list', iconId: '1B',
      mount(ctx) {
        purgeRef.fn = ctx.onPurgeRecord ?? null;
      },
      unmount() {},
    }));
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c2.id });
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: c1.id });
    await env.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: true });
    assert.ok(purgeRef.fn !== null);

    // Annuler la double confirmation -> élément préservé
    purgeRef.fn!(trashRec.id);
    await waitUntil(() => env.harness.document.querySelector('[data-confirm-dialog="true"] [data-double-confirm="true"]') !== null);
    (env.harness.document.querySelector('[data-confirm-dialog="true"] [data-confirm-action="cancel"]') as any).click();
    await flush(30);
    assert.ok((await env.client.getRecord(trashRec.id)).record !== null, 'Annulation doit préserver l élément');

    // Confirmer les 2 étapes -> élément purgé
    purgeRef.fn!(trashRec.id);
    await waitUntil(() => env.harness.document.querySelector('[data-confirm-dialog="true"] [data-double-confirm="true"]') !== null);
    (env.harness.document.querySelector('[data-confirm-dialog="true"] [data-confirm-action="continue"]') as any).click();
    await flush(20);
    (env.harness.document.querySelector('[data-confirm-dialog="true"] [data-confirm-action="confirm-final"]') as any).click();
    let purgedCheck = (await env.client.getRecord(trashRec.id)).record;
    for (let i = 0; i < 30 && purgedCheck !== null; i += 1) {
      await flush(15);
      purgedCheck = (await env.client.getRecord(trashRec.id)).record;
    }
    assert.equal(purgedCheck, null, 'L élément doit être purgé après double confirmation');

    renderer.unmount();
    assert.equal(env.root.querySelector('.cami-app-shell'), null);
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    clearRegisteredBriquePlugins();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('Lot 4.1c.7 — Pont Outils & Modale 3 -> deduplication (+ unmount), ActionBar Partager normal/readOnly et persistance Modale 2', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const ownerId = env.userContext.getActiveUser()?.userId ?? null;
    const c1 = makeCarnetSpace(generateUuidV7(1000), 'Maison', { ownerUserId: ownerId });
    const recA = makeElementRecord(c1.id, 'Révision chaudière', 1100);
    const recB = makeElementRecord(c1.id, 'Révision chaudière', 1200);
    await env.client.upsertSpace(c1);
    await env.client.upsertRecord(recA);
    await env.client.upsertRecord(recB);

    let dedupMountCount = 0;
    let dedupUnmountCount = 0;
    registerBriquePlugin('deduplication', async () => ({
      ...deduplicationBriquePlugin,
      async mount(ctx) {
        dedupMountCount += 1;
        await deduplicationBriquePlugin.mount(ctx);
      },
      unmount() {
        dedupUnmountCount += 1;
        deduplicationBriquePlugin.unmount();
      },
    }));

    renderer = createUniversalRenderer({
      dataPort: env.client, commandBus: env.commandBus, queryBus: env.queryBus,
      uiActionBus: env.uiActionBus, progressBus: env.progressBus, userContext: env.userContext,
      entitlementGate: env.entitlementGate, crashGuard: env.crashGuard,
      doc: env.harness.document as unknown as Document, win: env.harness.window as unknown as Window,
    });
    await renderer.mount(env.root);

    // (1) Popover Outils -> fermeture Échap -> ouverture Vérifier les doublons -> montage réel deduplication + unmount()
    const toolsBtn = env.root.querySelector('[data-action-id="tools"]') as HTMLElement | null;
    assert.ok(toolsBtn !== null, 'Le bouton Outils doit être présent dans le ruban');
    toolsBtn.click();
    assert.ok(env.harness.document.querySelector('[data-tools-popover="true"]') !== null);
    env.harness.document.dispatchEvent(new MockEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(env.harness.document.querySelector('[data-tools-popover="true"]'), null);

    toolsBtn.click();
    (env.harness.document.querySelector('[data-tools-action="check-duplicates"]') as any).click();
    await waitUntil(() => env.harness.document.querySelector('[data-dedup-modal-host="true"] [data-dedup-panel="true"]') !== null);
    assert.equal(dedupMountCount, 1);
    (env.harness.document.querySelector('[data-action="close-dedup-modal"]') as any).click();
    await waitUntil(() => env.harness.document.querySelector('[data-dedup-modal-host="true"]') === null);
    assert.equal(dedupUnmountCount, 1, 'Fermeture modale deduplication doit appeler unmount() exactement une fois');

    // (2) Modale 3 (Onglet Actions) -> Vérifier les doublons -> ouvre la même modale deduplication + unmount()
    const bridge = renderer.getBridge()!;
    const m3 = await bridge.openCarnetModal(c1.id);
    assert.ok(m3 !== null);
    const actionsTabBtn = env.harness.document.querySelector('[data-tab-id="actions"]') as any;
    actionsTabBtn?.click();
    (env.harness.document.querySelector('[data-action="check-duplicates"]') as any).click();
    await waitUntil(() => env.harness.document.querySelector('[data-dedup-modal-host="true"] [data-dedup-panel="true"]') !== null);
    assert.equal(dedupMountCount, 2);
    (env.harness.document.querySelector('[data-action="close-dedup-modal"]') as any).click();
    await waitUntil(() => env.harness.document.querySelector('[data-dedup-modal-host="true"]') === null);
    assert.equal(dedupUnmountCount, 2);
    await m3.close('programmatic');

    // (3) ActionBar Partager (mode normal) -> ouvre ShareChannelsPanel avec l'élément sélectionné
    const firstTrigger = env.root.querySelector('.cami-card-trigger') as HTMLElement | null;
    assert.ok(firstTrigger !== null);
    firstTrigger.click();
    const shareBtn = env.root.querySelector('[data-action-id="share"]') as HTMLElement | null;
    assert.ok(shareBtn !== null, 'Le bouton Partager doit apparaître dans FixedContextActionBar');
    shareBtn.click();
    await waitUntil(() => env.harness.document.querySelector('.cami-share-panel [data-share-preview="true"]') !== null);
    const previewTxt = env.harness.document.querySelector('[data-share-preview="true"]')?.textContent ?? '';
    assert.equal(previewTxt.includes('Révision chaudière'), true);
    (env.harness.document.querySelector('[data-action="close-share-panel"]') as any)?.click();
    await waitUntil(() => env.harness.document.querySelector('.cami-share-panel') === null);
    (env.root.querySelector('[data-action-id="close-active"]') as HTMLElement | null)?.click();

    // (4) Modale 2 : persistance mapProvider + interactiveEntitiesHeuristicEnabled dans local_device_kv
    const m2 = await bridge.openDeviceModal();
    const mapSel = env.harness.document.querySelector('select[name="map_provider"]') as any;
    const heurChk = env.harness.document.querySelector('input[name="interactive_entities_heuristic"]') as any;
    assert.ok(mapSel !== null && heurChk !== null, 'Les contrôles Modale 2 Entités & Cartes doivent être rendus');
    assert.equal(mapSel.value, 'openstreetmap');
    assert.equal(heurChk.checked, true);
    mapSel.value = 'google';
    mapSel.dispatchEvent(new MockEvent('change', { bubbles: true }));
    heurChk.checked = false;
    heurChk.dispatchEvent(new MockEvent('change', { bubbles: true }));
    (env.harness.document.querySelector('[data-action="save-device-settings"]') as any).click();
    await waitUntil(() => !m2.isOpen());
    const persistedKv = await env.client.getDeviceKv('device_settings') as Record<string, unknown> | undefined;
    assert.equal(persistedKv?.mapProvider, 'google');
    assert.equal(persistedKv?.interactiveEntitiesHeuristicEnabled, false);
    const readBack = await bridge.readDeviceSettings();
    assert.equal(readBack.mapProvider, 'google');
    assert.equal(readBack.interactiveEntitiesHeuristicEnabled, false);

    // (5) Mode readOnly : ActionBar conserve Partager (requiresWrite: false) et retire toute écriture
    const stdUser = createDefaultSoloAdminProfile({
      userId: generateUuidV7(9000), displayName: 'Lecteur', role: 'standard', defaultPublicCarnetAccess: 'read',
    });
    const publicCarnet = makeCarnetSpace(generateUuidV7(9100), 'Public Lecture', { visibility: 'public', ownerUserId: ownerId });
    await env.client.upsertSpace(publicCarnet);
    await env.client.upsertRecord(makeElementRecord(publicCarnet.id, 'Note consultable', 1300));
    env.userContext.setUsers([stdUser], stdUser.userId);
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: publicCarnet.id });
    assert.equal(env.root.querySelector('.cami-workspace')?.getAttribute('data-readonly'), 'true');
    const roCard = env.root.querySelector('[data-record-id]') as HTMLElement | null;
    assert.ok(roCard !== null);
    roCard.click();
    assert.ok(env.root.querySelector('[data-action-id="share"]') !== null, 'Partager doit rester actif en readOnly');
    assert.equal(env.root.querySelector('[data-action-id="edit"]'), null);
    assert.equal(env.root.querySelector('[data-action-id="duplicate"]'), null);
    assert.equal(env.root.querySelector('[data-action-id="archive"]'), null);
    assert.equal(env.root.querySelector('[data-action-id="delete"]'), null);
    (env.root.querySelector('[data-action-id="share"]') as HTMLElement).click();
    await waitUntil(() => env.harness.document.querySelector('.cami-share-panel [data-share-preview="true"]') !== null);
    assert.equal(
      (env.harness.document.querySelector('[data-share-preview="true"]')?.textContent ?? '').includes('Note consultable'),
      true
    );
    renderer.unmount();
    assert.equal(env.harness.document.querySelector('.cami-share-panel'), null, 'unmount() doit fermer le panneau Partager actif');
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    clearRegisteredBriquePlugins();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('Lot 4.1d.8 — First-Run choix (.zip vs Synchro), en-tête découplé Auth/Synchro, invalidation Undo (4B), conflit Option B, reprise profils Solution 2 et dispose()', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  let authDisposed = 0;
  let authReconnectCalls = 0;
  let authStateSnap = {
    connected: true,
    accountEmail: 'cami@test.local',
    needsReconnectDrive: false,
    state: 'idle' as const,
    lastSuccessAtMs: null as number | null,
  };
  const authListeners = new Set<() => void>();
  const fakeAuth = {
    getSnapshot: () => ({ ...authStateSnap }),
    subscribe: (fn: () => void) => {
      authListeners.add(fn);
      return () => { authListeners.delete(fn); };
    },
    getValidAccessToken: async () => 'tok',
    notifyHttpAuthFailure: async () => ({
      transport: 'google_drive' as const,
      state: 'auth_expired' as const,
      lastSuccessAtMs: null,
      pendingOpsCount: 0,
      needsReconnectDrive: true,
    }),
    refreshSilently: async () => {
      authReconnectCalls += 1;
      authStateSnap = { ...authStateSnap, needsReconnectDrive: false, connected: true };
      for (const fn of authListeners) fn();
      return true;
    },
    dispose: () => { authDisposed += 1; },
  };
  const remoteDevId = generateUuidV7(25000);
  const targetCarnetId = generateUuidV7(25100);
  const targetRecordId = generateUuidV7(25200);
  const remoteProfileId = generateUuidV7(25300);
  const remoteOp = {
    opId: generateUuidV7(25400),
    deviceId: remoteDevId,
    actorUserId: null,
    entityTable: 'records',
    entityId: targetRecordId,
    opKind: 'upsert_fields',
    hlc: '999999999999-0001-remote01',
    patch: { id: targetRecordId, ownerCarnetId: targetCarnetId, title: 'Distant' },
    schemaVersion: 1,
    pushedMask: 1,
  };
  const fakeFiles = new Map<string, Uint8Array>([
    [`deltas/dev_${remoteDevId}.jsonl`, new TextEncoder().encode(`${JSON.stringify(remoteOp)}\n`)],
  ]);
  const fakeTransport = {
    kind: 'google_drive' as const,
    transportId: 'google_drive:test',
    readFile: async (p: string) => {
      const b = fakeFiles.get(p);
      return b ? { bytes: b, etag: 'e1' } : null;
    },
    writeFile: async (p: string, bytes: Uint8Array) => {
      fakeFiles.set(p, bytes);
      return { byteSize: bytes.byteLength, etag: 'e2' };
    },
    listFiles: async (prefix: string) => Array.from(fakeFiles.entries())
      .filter(([k]) => k.startsWith(prefix))
      .map(([path, bytes]) => ({ path, byteSize: bytes.byteLength, etag: 'e1' })),
  };
  const openedRecordIds: string[] = [];
  env.uiActionBus.registerHandler('open_record', (a) => {
    if (a.kind === 'open_record') openedRecordIds.push(a.recordId);
  });
  try {
    let applyCalled = 0;
    const syncDataPort = {
      getDeviceKv: <T extends import('../contracts/core.ts').JsonValue = import('../contracts/core.ts').JsonValue>(k: string) => env.client.getDeviceKv<T>(k),
      setDeviceKv: (k: string, v: import('../contracts/core.ts').JsonValue) => env.client.setDeviceKv(k, v),
      getDiagnosticReport: (info?: import('../contracts/workers.ts').DiagnosticRuntimeInfo) => env.client.getDiagnosticReport(info),
      exportBackupZip: (p?: Omit<Extract<DataWorkerRequest, { kind: 'export_backup_zip' }>, 'requestId' | 'kind'>) => env.client.exportBackupZip(p),
      importBackupZip: (p: Omit<Extract<DataWorkerRequest, { kind: 'import_backup_zip' }>, 'requestId' | 'kind'>) => env.client.importBackupZip(p),
      restorePreMigrationBackup: (v?: number) => env.client.restorePreMigrationBackup(v),
      onProgress: (l: (ev: import('../contracts/commands.ts').ProgressEvent) => void) => env.client.onProgress(l),
      pullPendingSyncOps: async () => ({ ops: [], hasMore: false, deviceId: generateUuidV7(25001) }),
      markSyncOpsPushed: async () => ({ markedCount: 0 }),
      applyRemoteSyncOps: async () => {
        applyCalled += 1;
        return {
          result: {
            appliedCount: 1,
            longTextConflictRecordIds: [targetRecordId],
            deferredVaultCount: 0,
            latestHlc: remoteOp.hlc,
          },
        };
      },
      exportDeltaPack: async () => ({
        packBytes: new Uint8Array(0),
        sha256: '',
        snapshotHlc: remoteOp.hlc,
        tombstoneHorizonHlc: remoteOp.hlc,
        recordCount: 0,
        spaceCount: 0,
        linkCount: 0,
        mediaBlobCount: 0,
      }),
      importDeltaPack: async () => ({
        snapshotHlc: remoteOp.hlc,
        tombstoneHorizonHlc: remoteOp.hlc,
        replayedLocalOpsCount: 0,
        rebuiltFtsCount: 0,
      }),
      getSyncState: async () => ({
        deviceId: generateUuidV7(25001),
        pendingOpsCount: 0,
        latestLocalHlc: null,
        lastSyncHlc: null,
        lastCompactedAtMs: null,
        cursors: {},
      }),
    };
    renderer = createUniversalRenderer({
      dataPort: syncDataPort,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      uiActionBus: env.uiActionBus,
      progressBus: env.progressBus,
      userContext: env.userContext,
      entitlementGate: env.entitlementGate,
      crashGuard: env.crashGuard,
      syncOptions: {
        gdriveAuthSession: fakeAuth,
        gdriveTransport: fakeTransport,
        initialTransport: 'google_drive',
      },
      doc: env.harness.document as unknown as Document,
      win: env.harness.window as unknown as Window,
    });
    await renderer.mount(env.root);

    // 1. First-Run : bouton Restaurer/Synchroniser propose le choix .zip vs Synchro
    const restoreBtn = env.root.querySelector('[data-first-run-action="restore-sync"]') as HTMLElement | null;
    assert.ok(restoreBtn !== null, 'Le bouton First-Run restore-sync doit exister');
    restoreBtn.click();
    await waitUntil(() => env.harness.document.querySelector('[data-modal-id="cami-modal-first-run-restore-sync"]') !== null);
    assert.ok(env.harness.document.querySelector('[data-first-run-choice="zip"]'));
    assert.ok(env.harness.document.querySelector('[data-first-run-choice="local-sync"]'));
    assert.ok(env.harness.document.querySelector('[data-first-run-choice="drive-sync"]'));
    (env.harness.document.querySelector('[data-first-run-choice="zip"]') as unknown as HTMLElement).click();
    await waitUntil(() => env.harness.document.querySelector('[data-modal-id="cami-modal-backup-zip"]') !== null);
    clearOverlayStack();

    // 2. Préparer carnet + fiche + opération dans UndoStack pour vérifier invalidation 4B + profil distant
    await env.client.upsertSpace(makeCarnetSpace(targetCarnetId, 'Synchro'));
    await env.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId,
      record: { ...makeElementRecord(targetCarnetId, 'Initial', 1000), id: targetRecordId },
    });
    await env.client.upsertSpace({
      id: 'app_global_preferences',
      kind: 'app_global_preferences',
      name: 'App Global Preferences',
      templateId: null,
      payload: {
        syncTransport: 'google_drive',
        device_profiles: {
          [remoteProfileId]: {
            deviceProfileId: remoteProfileId,
            shortCode: 'ABCD',
            deviceName: 'Bureau Dist',
            updatedAtMs: 1700000000000,
            prefs: { density: 'compact' },
          },
        },
      },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    assert.equal(env.commandBus.getUndoSnapshot(targetCarnetId).canUndo, true);

    // 3. Reconnecter Drive découplé dans l'en-tête puis synchro manuelle via #header-sync-badge
    authStateSnap = { ...authStateSnap, needsReconnectDrive: true };
    for (const fn of authListeners) fn();
    const reconnectBtn = env.root.querySelector('[data-action="reconnect-drive"]') as HTMLElement | null;
    assert.ok(reconnectBtn !== null, 'Le bouton Reconnecter Drive doit apparaître');
    reconnectBtn.click();
    await waitUntil(() => authReconnectCalls === 1 && applyCalled === 1);
    assert.equal(env.commandBus.getUndoSnapshot(targetCarnetId).canUndo, false, 'La pile Undo doit être invalidée après synchro distante (4B)');

    // 4. Notification conflit texte long Option B + bouton [Ouvrir l'élément]
    const conflictBtn = env.harness.document.querySelector('.cami-toast-stack .cami-toast-action-btn') as HTMLElement | null;
    assert.ok(conflictBtn !== null, 'Le bouton Ouvrir l élément doit apparaître sur conflit Option B');
    conflictBtn.click();
    await waitUntil(() => openedRecordIds.includes(targetRecordId));

    // 5. Reprise profils Solution 2 ouverte automatiquement sur OPFS vierge après 1re synchro
    assert.ok(
      env.harness.document.querySelector('[data-modal-id="cami-modal-device-profile-recovery"]') !== null,
      'La modale de reprise profils Solution 2 doit s ouvrir après 1re synchro sur OPFS vierge'
    );

    // 6. dispose() propre sur unmount()
    renderer.unmount();
    assert.equal(authDisposed, 1, 'unmount() doit disposer gdriveAuthSession');
    assert.equal(renderer.getSyncBridge(), null);
    assert.equal(env.harness.document.querySelector('[data-modal-id="cami-modal-device-profile-recovery"]'), null);
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    clearRegisteredBriquePlugins();
    env.crashGuard.dispose();
    env.progressBus.dispose();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('Prompt 4 — shellCarnetSettingsMapper persiste primaryDateField (défaut start) en préservant Pass-Through', () => {
  const spaceDefault = makeCarnetSpace('carnet-p4-1', 'Carnet Défaut');
  const sDefault = spaceToCarnetSettings(spaceDefault, false);
  assert.equal(sDefault.primaryDateField, 'start');

  const spaceWithFuture = {
    ...spaceDefault,
    payload: {
      ...spaceDefault.payload,
      primaryDateField: 'invalid_value',
      futureCarnetFlag: 'keep-me',
    },
  };
  assert.equal(spaceToCarnetSettings(spaceWithFuture, false).primaryDateField, 'start');

  const updatedDue = buildUpdatedCarnetPayload(spaceWithFuture, {
    ...sDefault,
    primaryDateField: 'due',
  });
  assert.equal(updatedDue.primaryDateField, 'due');
  assert.equal(updatedDue.futureCarnetFlag, 'keep-me');

  const updatedCustom = buildUpdatedCarnetPayload(spaceWithFuture, {
    ...sDefault,
    primaryDateField: 'custom:cf_date_1',
  });
  assert.equal(updatedCustom.primaryDateField, 'custom:cf_date_1');
  assert.equal(updatedCustom.futureCarnetFlag, 'keep-me');

  const updatedInvalid = buildUpdatedCarnetPayload(spaceWithFuture, {
    ...sDefault,
    primaryDateField: 'custom:   ' as 'start',
  });
  assert.equal(updatedInvalid.primaryDateField, 'start');
});
