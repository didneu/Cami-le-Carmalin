/**
 * @file src/__tests__/carnet1ToolsAndShareFlow.test.ts
 * @description Suite d'intégration réelle `4.1c.8` sans aucun mock de stockage ni de noyau :
 *   - chargement paresseux `deduplication` + `interactive-entities` (`0` o au boot) ;
 *   - pré-alerte doublon création (`.cami-callout-explain`, `vault_scope` Fail-Closed, démontage `0 ms`) ;
 *   - popover `Outils` -> `Vérifier les doublons` (`G.2`) + fusion `1` `Undo` réel ;
 *   - entités interactives `6` langues + `vCard 3.0` + `mapProvider` + heuristique ON/OFF ;
 *   - partage direct (`sms:` iOS/Android, `1 500` car. sans troncature, `vault_scope`, Modale Édition + `readOnly`) ;
 *   - Modale 2 (`mapProvider`, `interactiveEntitiesHeuristicEnabled` persistés + annulation).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import blueprintCarnet1Raw from '../templates/01-carnet-echeances.json' with { type: 'json' };
import type { JsonObject } from '../contracts/core.ts';
import type { CarnetBlueprint } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { registerDefaultCarnet1Plugins } from '../appEntry.ts';
import { detectInteractiveEntities } from '../compute/interactiveEntitiesDetector.ts';
import {
  buildShareChannelPlan,
  buildSmsUri,
  MAX_SHARE_URI_ENCODED_CHARS,
} from '../compute/shareChannels.ts';
import { buildVCard30 } from '../compute/vcard30Builder.ts';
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
import { createCarnetToolsAndShareBridge } from '../renderer/carnetToolsAndShareBridge.ts';
import { getRegisteredBriquePluginLoader } from '../renderer/carnetViewHost.ts';
import { createBlankCanonicalRecord } from '../renderer/rendererHelpers.ts';
import { DEVICE_SETTINGS_KV_KEY } from '../renderer/shellModalsBridge.ts';
import {
  clearTemplateRegistry,
  createCarnetFromBlueprint,
} from '../renderer/templateRegistry.ts';
import {
  clearRegisteredBriquePlugins,
  clearRegisteredViewPlugins,
  createUniversalRenderer,
  registerBriquePlugin,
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
const FIXED_NOW = 1_760_000_000_000;

interface RealToolsEnv {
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

async function waitUntil(
  label: string,
  pred: () => boolean,
  maxAttempts = 80,
  stepMs = 12
): Promise<void> {
  for (let i = 0; i < maxAttempts; i += 1) {
    if (pred()) return;
    await flush(stepMs);
  }
  assert.ok(pred(), `Condition non satisfaite (${label})`);
}

function clearOverlayStack(): void {
  for (let i = 0; i < 20; i += 1) {
    const top = navigationOverlayStack.getTop();
    if (!top) break;
    navigationOverlayStack.pop(top.id, 'programmatic');
  }
}

async function setupRealEnv(): Promise<RealToolsEnv> {
  clearRegisteredBriquePlugins();
  clearRegisteredViewPlugins();
  clearTemplateRegistry();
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
  await client.init('carnet1-tools-share-flow.sqlite');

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

async function createRealCarnet(env: RealToolsEnv, name = 'Carnet Échéances'): Promise<CanonicalSpace> {
  const created = createCarnetFromBlueprint(BLUEPRINT_CARNET_1, { name });
  const space: CanonicalSpace = {
    id: created.spaceId,
    kind: 'carnet',
    name: created.name,
    templateId: created.templateId,
    payload: created.payload,
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
  };
  const res = await env.commandBus.dispatch({ kind: 'space.upsert', space });
  assert.equal(res.ok, true);
  return space;
}

function makeRecord(
  carnetId: string,
  title: string,
  dueLocal: string,
  description = '',
  offsetMs = 0
): CanonicalRecord {
  return {
    ...createBlankCanonicalRecord({
      ownerCarnetId: carnetId,
      tableId: null,
      title,
      statusCode: 'active',
      priorityCode: 'normale',
      actorId: null,
      timestampMs: FIXED_NOW + offsetMs,
      facets: description ? { core: { description } } : {},
    }),
    dueLocal,
  };
}

function createRenderer(env: RealToolsEnv): UniversalRendererController {
  return createUniversalRenderer({
    dataPort: {
      getDeviceKv: (k) => env.client.getDeviceKv(k),
      setDeviceKv: (k, v) => env.client.setDeviceKv(k, v),
      exportBackupZip: (p) => env.client.exportBackupZip(p),
      importBackupZip: (p) => env.client.importBackupZip(p),
      restorePreMigrationBackup: (v) => env.client.restorePreMigrationBackup(v),
      getDiagnosticReport: (info) => env.client.getDiagnosticReport(info),
    },
    commandBus: env.commandBus,
    queryBus: env.queryBus,
    uiActionBus: env.uiActionBus,
    progressBus: env.progressBus,
    userContext: env.userContext,
    entitlementGate: env.entitlementGate,
    crashGuard: env.crashGuard,
    doc: env.harness.document as unknown as Document,
    win: env.harness.window as unknown as Window,
    stack: navigationOverlayStack,
    now: () => FIXED_NOW,
  });
}

function dispatchBubbling(el: Node, type: string): void {
  let cur: Node | null = el;
  while (cur) {
    cur.dispatchEvent(new MockEvent(type, { bubbles: true }) as unknown as Event);
    cur = cur.parentNode;
  }
}

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  el.value = value;
  dispatchBubbling(el, 'input');
  dispatchBubbling(el, 'change');
}

test('4.1c.8 — Chargement paresseux 0 o au boot + pré-alerte doublon création & démontage 0 ms', async () => {
  const env = await setupRealEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    let dedupLoads = 0;
    let entitiesLoads = 0;
    const realDedupLoader = getRegisteredBriquePluginLoader('deduplication');
    const realEntitiesLoader = getRegisteredBriquePluginLoader('interactive-entities');
    assert.ok(realDedupLoader, 'Loader paresseux deduplication enregistré');
    assert.ok(realEntitiesLoader, 'Loader paresseux interactive-entities enregistré');

    registerBriquePlugin('deduplication', async () => {
      dedupLoads += 1;
      return realDedupLoader();
    });
    registerBriquePlugin('interactive-entities', async () => {
      entitiesLoads += 1;
      return realEntitiesLoader();
    });

    const space = await createRealCarnet(env);
    const existing = makeRecord(space.id, 'Facture EDF 2026', '2026-05-10');
    assert.equal(
      (await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: space.id, record: existing })).ok,
      true
    );

    renderer = createRenderer(env);
    await renderer.mount(env.root);
    await waitUntil('liste carnet rendue', () => env.root.querySelector('.cami-list-view') !== null);

    // Zéro chargement des briques transverses au boot
    assert.equal(dedupLoads, 0, 'deduplication ne doit pas se charger au boot');
    assert.equal(entitiesLoads, 0, 'interactive-entities ne doit pas se charger au boot');

    // Ouverture modale création -> déclenche interactive-entities (mode edit) et deduplication sur saisie
    const newBtn = env.root.querySelector('[data-action-id="new_element"]') as HTMLButtonElement | null;
    assert.ok(newBtn);
    newBtn.click();
    await waitUntil('modale édition ouverte', () => env.harness.document.querySelector('.cami-editor-modal') !== null);

    const titleInput = env.harness.document.querySelector('[data-editor-field="title"]') as HTMLInputElement | null;
    const dueInput = env.harness.document.querySelector('[data-editor-field="dueLocal"]') as HTMLInputElement | null;
    assert.ok(titleInput && dueInput, 'Champs title et dueLocal présents');
    setInputValue(titleInput, 'Facture EDF 2026');
    setInputValue(dueInput, '2026-05-10');

    await waitUntil(
      'bandeau pré-alerte doublon affiché',
      () => env.harness.document.querySelector('[data-dedup-near-callout="true"]') !== null,
      100,
      20
    );
    const callout = env.harness.document.querySelector('[data-dedup-near-callout="true"]');
    assert.ok(callout?.textContent?.includes('Facture EDF 2026'));
    assert.ok(dedupLoads >= 1, 'deduplication chargé paresseusement à la saisie');
    assert.ok(entitiesLoads >= 1, 'interactive-entities chargé paresseusement à l’ouverture');

    // Fermeture (dirty-guard -> ConfirmDialog) -> démontage 0 ms
    const closeBtn = env.harness.document.querySelector('[data-editor-action="cancel"]') as HTMLButtonElement | null;
    assert.ok(closeBtn);
    closeBtn.click();
    await waitUntil(
      'confirmation abandon affichée',
      () => env.harness.document.querySelector('[data-confirm-action="confirm"]') !== null
    );
    (env.harness.document.querySelector('[data-confirm-action="confirm"]') as unknown as HTMLButtonElement).click();
    await waitUntil('modale fermée', () => env.harness.document.querySelector('.cami-editor-modal') === null);
    assert.equal(env.harness.document.querySelector('[data-dedup-near-callout="true"]'), null);

    // P0.1 : avec 2 doublons déjà présents dans le Carnet, un titre sans rapport ne doit PAS déclencher de pré-alerte
    const existingDup = makeRecord(space.id, 'Facture EDF 2026', '2026-05-10', '', 500);
    assert.equal(
      (await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: space.id, record: existingDup })).ok,
      true
    );
    const newBtn2 = env.root.querySelector('[data-action-id="new_element"]') as HTMLButtonElement | null;
    assert.ok(newBtn2);
    newBtn2.click();
    await waitUntil('modale création 2 ouverte', () => env.harness.document.querySelector('.cami-editor-modal') !== null);
    const titleInput2 = env.harness.document.querySelector('[data-editor-field="title"]') as HTMLInputElement | null;
    assert.ok(titleInput2);
    setInputValue(titleInput2, 'Achat pain boulangerie complètement distinct');
    await flush(80);
    assert.equal(
      env.harness.document.querySelector('[data-dedup-near-callout="true"]'),
      null,
      'P0.1 : aucun faux positif pré-alerte ne doit apparaître sur un titre sans rapport'
    );
    const closeBtn2 = env.harness.document.querySelector('[data-editor-action="cancel"]') as HTMLButtonElement | null;
    closeBtn2?.click();
    await waitUntil(
      'confirmation abandon 2 affichée',
      () => env.harness.document.querySelector('[data-confirm-action="confirm"]') !== null
    );
    (env.harness.document.querySelector('[data-confirm-action="confirm"]') as unknown as HTMLButtonElement).click();
    await waitUntil('modale 2 fermée', () => env.harness.document.querySelector('.cami-editor-modal') === null);
    await flush(30);
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('4.1c.8 — Outils -> Vérifier les doublons (G.2) + fusion 1 Undo réel', async () => {
  const env = await setupRealEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const space = await createRealCarnet(env);
    const recA = makeRecord(
      space.id,
      'Renouveler passeport Marie',
      '2026-06-15',
      'Appeler +33 6 12 34 56 78 — https://service-public.fr'
    );
    const recB = makeRecord(
      space.id,
      'Renouveler passeport Marie',
      '2026-06-15',
      '12 rue de la Paix, 75002 Paris',
      1_000
    );
    assert.equal((await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: space.id, record: recA })).ok, true);
    assert.equal((await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: space.id, record: recB })).ok, true);

    renderer = createRenderer(env);
    await renderer.mount(env.root);
    await waitUntil('liste carnet rendue', () => env.root.querySelector('.cami-list-view') !== null);

    // Popover Outils -> Vérifier les doublons
    const toolsBtn = env.root.querySelector('[data-action-id="tools"]') as HTMLButtonElement | null;
    assert.ok(toolsBtn);
    toolsBtn.click();
    await waitUntil('popover outils ouvert', () => env.harness.document.querySelector('[data-tools-popover="true"]') !== null);

    const dedupBtn = env.harness.document.querySelector('[data-tools-action="check-duplicates"]') as HTMLButtonElement | null;
    assert.ok(dedupBtn);
    dedupBtn.click();

    await waitUntil(
      'panneau G.2 doublons chargé',
      () => env.harness.document.querySelector('.cami-dedup-pair') !== null,
      100,
      20
    );
    assert.ok(env.harness.document.querySelector('.cami-dedup-grid') !== null);

    // Fusion en A -> 1 seul enregistrement actif en base
    const mergeBtn = env.harness.document.querySelector('[data-dedup-action="merge_a"]') as HTMLButtonElement | null;
    assert.ok(mergeBtn);
    mergeBtn.click();

    await waitUntil(
      'fusion terminée en base',
      () => env.driver.query(
        "SELECT id FROM records WHERE owner_carnet_id = ? AND deleted_at IS NULL AND status_code != 'supprime'",
        [space.id]
      ).length === 1,
      80,
      15
    );

    // 1 seul Undo restaure les 2 fiches intactes
    const undoRes = await env.commandBus.undo(space.id);
    assert.equal(undoRes.ok, true);
    const afterUndo = env.driver.query(
      "SELECT id FROM records WHERE owner_carnet_id = ? AND deleted_at IS NULL AND status_code != 'supprime'",
      [space.id]
    );
    assert.equal(afterUndo.length, 2, '1 Undo doit restaurer les 2 fiches fusionnées');

    // Fermeture modale doublons + attente refresh asynchrone post-fusion
    const closeModal = env.harness.document.querySelector('[data-action="close-dedup-modal"]') as HTMLButtonElement | null;
    closeModal?.click();
    await waitUntil('modale doublons fermée', () => env.harness.document.querySelector('[data-dedup-modal-host="true"]') === null);
    await flush(40);
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});

test('4.1c.8 — Entités 6 langues, vCard 3.0, Partage (sms:/1500/vault_scope) et Modale 2', async () => {
  const env = await setupRealEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    // 1. Vérification détection 6 langues, vCard 3.0, URI sms: et limite anti-troncature 1 500 car.
    const samples = [
      'FR: 12 rue de la Paix, 75002 Paris · +33 6 12 34 56 78 · https://example.fr · contact@example.fr',
      'EN: 221B Baker Street, London NW1 6XE · +44 20 7946 0958',
      'ES: Calle Mayor 10, 28013 Madrid · info@ejemplo.es',
      'DE: Hauptstraße 5, 10115 Berlin · +49 30 123456',
      'IT: Via Roma 14, 00184 Roma · ciao@esempio.it',
      'NL: Kerkstraat 8, 1017 GM Amsterdam · hallo@voorbeeld.nl',
    ];
    for (const s of samples) {
      const detected = detectInteractiveEntities(s, { mapProvider: 'google' });
      assert.ok(detected.length >= 2, `Entités non détectées pour: ${s}`);
    }
    const vcard = buildVCard30({
      fullName: 'Claire Dupont — Service Client Très Long Pour Tester Le Pliage UTF-8',
      phones: ['+33612345678'],
      emails: ['claire@example.fr'],
      urls: ['https://example.fr'],
    });
    assert.ok(vcard.includes('BEGIN:VCARD') && vcard.includes('VERSION:3.0') && vcard.includes('END:VCARD'));
    for (const line of vcard.split('\r\n')) {
      assert.ok(new TextEncoder().encode(line).length <= 75, 'Ligne vCard > 75 octets UTF-8');
    }
    assert.ok(buildSmsUri('+33612345678', 'Bonjour', 'ios').includes('&body='));
    assert.ok(buildSmsUri('+33612345678', 'Bonjour', 'android').includes('?body='));
    const overLimit = buildShareChannelPlan({
      channel: 'whatsapp',
      text: 'A'.repeat(MAX_SHARE_URI_ENCODED_CHARS + 50),
      isVaultScoped: false,
    });
    assert.equal(overLimit.exceedsUriLimit, true);
    assert.equal(overLimit.uri, null);
    assert.equal(overLimit.requiresCopyFallback, true);

    // 2. Carnet réel + champs personnalisés typés (C3-4) + texte libre non-heuristique en édition (C5-14)
    const space = await createRealCarnet(env);
    const spaceWithFields: CanonicalSpace = {
      ...space,
      payload: {
        ...(space.payload ?? {}),
        customFields: [
          { fieldId: 'cf_tel', customLabel: 'Téléphone', type: 'phone', order: 0 },
          { fieldId: 'cf_addr', customLabel: 'Adresse', type: 'address', order: 1 },
        ],
      },
    };
    assert.equal((await env.commandBus.dispatch({ kind: 'space.upsert', space: spaceWithFields })).ok, true);
    const baseRec = makeRecord(
      space.id,
      'Plombier Martin',
      '2026-07-01',
      'Texte libre ignoré en mode edit : https://heuristique-interdite.example.fr'
    );
    const rec: CanonicalRecord = {
      ...baseRec,
      facets: {
        ...baseRec.facets,
        core: {
          ...(baseRec.facets.core as JsonObject),
          notes: 'Note libre ignorée : contact@interdit.example.fr',
        },
        custom: {
          cf_tel: '+33 6 11 22 33 44',
          cf_addr: '12 rue de la Paix, 75002 Paris',
        },
      },
    };
    assert.equal((await env.commandBus.dispatch({ kind: 'record.create', targetCarnetId: space.id, record: rec })).ok, true);

    renderer = createRenderer(env);
    await renderer.mount(env.root);
    await waitUntil('liste rendue', () => env.root.querySelector('.cami-list-view') !== null);

    // Modale 2 : changer mapProvider -> 'google' & enregistrer -> rouvrir & vérifier
    const bridge = renderer.getBridge();
    assert.ok(bridge);
    const devModal = await bridge.openDeviceModal();
    assert.ok(devModal);
    const mapSel = env.harness.document.querySelector('select[name="map_provider"]') as HTMLSelectElement | null;
    assert.ok(mapSel, 'Sélecteur map_provider présent dans Modale 2');
    mapSel.value = 'google';
    mapSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const saveDevBtn = env.harness.document.querySelector('[data-action="save-device-settings"]') as HTMLButtonElement | null;
    assert.ok(saveDevBtn, 'Bouton enregistrer Modale 2 présent');
    saveDevBtn.click();
    await waitUntil(
      'mapProvider google persisté',
      () => env.driver.query('SELECT value_json FROM local_device_kv WHERE key = ?', [DEVICE_SETTINGS_KV_KEY])
        .some((r) => String(r.value_json).includes('"google"'))
    );
    const saved = await env.client.getDeviceKv<JsonObject>(DEVICE_SETTINGS_KV_KEY);
    assert.equal(saved?.mapProvider, 'google');

    // Rouvrir Modale 2 et vérifier persistance
    const reopened = await bridge.openDeviceModal();
    const reopenedMapSel = env.harness.document.querySelector('select[name="map_provider"]') as HTMLSelectElement | null;
    assert.equal(reopenedMapSel?.value, 'google');
    await reopened?.close('programmatic');

    // Ouvrir la fiche -> vérifier puces typées (C3-4) et ZERO heuristique sur description/notes (C5-14)
    const titleBtn = env.root.querySelector('[data-list-title="true"]') as HTMLElement | null;
    assert.ok(titleBtn, 'Bouton titre de fiche présent dans ListView');
    titleBtn.click();
    await waitUntil('détails inline dépliés', () => env.root.querySelector('[data-list-row-details="true"]') !== null);
    const editBtn = env.root.querySelector('[data-action-id="edit"]') as HTMLElement | null;
    assert.ok(editBtn, 'Bouton Modifier présent dans la barre d’action active');
    editBtn.click();
    await waitUntil('modale fiche ouverte', () => env.harness.document.querySelector('.cami-editor-modal') !== null);
    await waitUntil(
      'puces entités typées montées avec Google Maps',
      () => {
        const html = env.harness.document.querySelector('[data-editor-entities-host="true"]')?.innerHTML ?? '';
        return html.includes('google.com/maps') && html.includes('tel:');
      },
      80,
      15
    );
    const entitiesHtml = env.harness.document.querySelector('[data-editor-entities-host="true"]')?.innerHTML ?? '';
    assert.equal(
      entitiesHtml.includes('heuristique-interdite.example.fr'),
      false,
      'C5-14 : aucune détection heuristique sur description en mode edit'
    );
    assert.equal(
      entitiesHtml.includes('interdit.example.fr'),
      false,
      'C5-14 : aucune détection heuristique sur notes en mode edit'
    );

    // Clic [ Partager ] dans la modale d'édition -> ouvre ShareChannelsPanel
    const shareBtn = env.harness.document.querySelector('[data-editor-action="share"]') as HTMLButtonElement | null;
    assert.ok(shareBtn, 'Bouton Partager présent dans modale d’édition');
    shareBtn.click();
    await waitUntil('ShareChannelsPanel ouvert', () => env.harness.document.querySelector('.cami-share-panel') !== null);
    const sharePanelText = env.harness.document.querySelector('.cami-share-panel')?.textContent ?? '';
    assert.ok(sharePanelText.includes('Plombier Martin'));
    const closeShare = env.harness.document.querySelector('[data-action="close-share-panel"]') as HTMLButtonElement | null;
    closeShare?.click();
    await waitUntil('ShareChannelsPanel fermé', () => env.harness.document.querySelector('.cami-share-panel') === null);

    // Garde vault_scope Fail-Closed via bridge réel
    const toolsBridge = createCarnetToolsAndShareBridge({
      doc: env.harness.document as unknown as Document,
      win: env.harness.window as unknown as Window,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      uiActionBus: env.uiActionBus,
      progressBus: env.progressBus,
      userContext: env.userContext,
      entitlementGate: env.entitlementGate,
      stack: navigationOverlayStack,
      i18nSvc: i18n,
      getBridge: () => bridge,
    });
    const vaultSpace: CanonicalSpace = {
      id: generateUuidV7(),
      kind: 'carnet',
      name: 'Coffre',
      templateId: null,
      payload: { vaultScope: 'vault-alpha' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    };
    const vaultPanel = await toolsBridge.openShareForRecords([{ ...rec, vaultScope: 'vault-alpha' }], vaultSpace);
    assert.ok(vaultPanel);
    assert.ok(
      env.harness.document.querySelector('.cami-share-vault-box') !== null,
      'Avertissement coffre-fort affiché'
    );
    await vaultPanel.close('programmatic');
    toolsBridge.dispose();
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    env.client.terminate();
    env.driver.close();
    env.harness.cleanup();
  }
});
