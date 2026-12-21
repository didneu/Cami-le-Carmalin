/**
 * @file src/__tests__/appShell.test.ts
 * @description Tests bout-en-bout du point d'entrée `src/appEntry.ts` et du contrôleur
 *   `src/kernel/pwaAndTabsController.ts` (v2.0.0.0 — Clôture Tranche 3.3) :
 *   - Identité, version et conformité Guide de démarrage v2
 *   - Montage rétrocompatible `mountShell(doc)` sans 2ᵉ argument & 5 clics Dev Mode
 *   - Persistance réelle SQLite (Modales 1/2/4, header sync, Ctrl+0)
 *   - 3 écrans OPFS bloqués sans mode dégradé RAM + reprise sur `[ Réessayer après réglage ]`
 *   - Multi-onglets `standby_other_tab`, bascule takeover et `shutdownForHandoff`
 *   - Resynchronisation micro-cache anti-flash (`<= 3` clés), `syncDictionaryLabels` & `ComputeWorker` dormant (`0 Mo`)
 *   - Service Worker PWA (`waiting`, report modale formulaire, anti-boucle `controllerchange`)
 *   - Démontage complet `unmount()` sans fuite.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { DataWorkerRequest, OpfsBlockedCause } from '../contracts/workers.ts';
import { createComputeWorkerClient } from '../compute/computeWorkerClient.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type DataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import type { OpfsEnvironmentProbe } from '../data-engine/opfsGuards.ts';
import { createDataDictionary } from '../i18n/dataDictionary.ts';
import { i18n } from '../i18n/i18n.ts';
import {
  createPwaAndTabsController,
  type ServiceWorkerContainerLike,
  type ServiceWorkerLike,
} from '../kernel/pwaAndTabsController.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import { getActiveZoomPrefs, applyZoomPrefs } from '../theme/themeController.ts';
import {
  clearTemplateRegistry,
  listRegisteredTemplateIds,
} from '../renderer/templateRegistry.ts';
import {
  clearRegisteredBriquePlugins,
  clearRegisteredViewPlugins,
} from '../renderer/universalRenderer.ts';
import {
  buildCarnetPayloadFromSettings,
  spaceToCarnetSettings,
} from '../renderer/shellCarnetSettingsMapper.ts';
import { APP_VERSION, APP_NAME, mountShell, type MountShellHandle } from '../appEntry.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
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

function createSqliteWorkerClient(baseDriver: NodeSqliteTestDriver): {
  client: DataWorkerClient;
  requests: DataWorkerRequest[];
} {
  let portRef: WorkerPortLike | null = null;
  let terminated = false;
  const requests: DataWorkerRequest[] = [];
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
          requests.push(clonedReq);
          void (async () => {
            const rawResp = await controller.handleRequest(clonedReq);
            if (terminated) return;
            const clonedResp = structuredClone(rawResp);
            queueMicrotask(() => { if (!terminated) portRef?.onmessage?.({ data: clonedResp }); });
          })();
        },
        terminate() { terminated = true; },
      };
      return portRef;
    },
  });
  return { client, requests };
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

function drainOverlayStack(): void {
  for (let i = 0; i < 32; i += 1) {
    const top = navigationOverlayStack.getTop();
    if (!top) break;
    if (!navigationOverlayStack.pop(top.id, 'programmatic')) break;
  }
}

function createSharedLockAndBusHub() {
  let lockHeld = false;
  const lockWaiters: Array<() => void> = [];
  const channels = new Set<{ onmessage: ((ev: { readonly data: unknown }) => void) | null }>();

  const locks = {
    async request<T>(
      name: string,
      opts: { readonly ifAvailable?: boolean; readonly signal?: AbortSignal },
      cb: (lock: { readonly name: string } | null) => Promise<T> | T
    ): Promise<T> {
      if (lockHeld) {
        if (opts.ifAvailable) return await cb(null);
        await new Promise<void>((resolve, reject) => {
          const onAbort = () => reject(new Error('LOCK_ABORTED'));
          opts.signal?.addEventListener('abort', onAbort, { once: true });
          lockWaiters.push(() => {
            opts.signal?.removeEventListener('abort', onAbort);
            resolve();
          });
        });
      }
      lockHeld = true;
      try {
        return await cb({ name });
      } finally {
        lockHeld = false;
        const next = lockWaiters.shift();
        if (next) next();
      }
    },
  };

  const makeProbe = (): OpfsEnvironmentProbe => ({
    ...createReadyProbe(),
    locks,
    createBroadcastChannel: () => {
      const ch = {
        onmessage: null as ((ev: { readonly data: unknown }) => void) | null,
        postMessage(data: unknown) {
          for (const other of Array.from(channels)) {
            if (other !== ch) queueMicrotask(() => other.onmessage?.({ data: structuredClone(data) }));
          }
        },
        close() { channels.delete(ch); ch.onmessage = null; },
      };
      channels.add(ch);
      return ch;
    },
  });

  return { makeProbe };
}

async function flushUi(ticks = 6): Promise<void> {
  for (let i = 0; i < ticks; i++) await new Promise((r) => setImmediate(r));
}

test('l identité de l application est Cami le Carmalin', () => {
  assert.equal(APP_NAME, 'Cami le Carmalin');
});

test('la version initiale du nouveau socle est v2.0.0.0', () => {
  assert.equal(APP_VERSION, '2.0.0.0');
});

test('Guide de démarrage v2 public/docs/mode-d-emploi.html est conforme', () => {
  const guidePath = path.resolve(process.cwd(), 'public/docs/mode-d-emploi.html');
  assert.equal(fs.existsSync(guidePath), true, 'Le fichier public/docs/mode-d-emploi.html existe');
  const stats = fs.statSync(guidePath);
  assert.equal(stats.size > 0 && stats.size < 30 * 1024, true, `Taille < 30 Ko (${stats.size} o)`);
  const content = fs.readFileSync(guidePath, 'utf8');
  assert.equal(content.includes('Cami le Carmalin'), true);
  assert.equal(content.includes('v2.0.0.0'), true);
  assert.equal(content.includes('Mes Agendas Autonomes'), false);
  assert.equal(/tâche/i.test(content), false);
  assert.equal(content.includes('🗑️'), false);
});

test('mountShell(doc) rétrocompatible monte le Micro-Noyau, First-Run, Menu ☰, 5 clics Dev Mode & démonte sans fuite', async () => {
  const harness = installDomHarness();
  let handle: MountShellHandle | null = null;
  try {
    const root = harness.document.createElement('div');
    root.id = 'cami-root';
    harness.document.body.appendChild(root);

    handle = mountShell(harness.document as unknown as Document);
    await handle.ready;

    assert.equal(Boolean(harness.document.getElementById('cami-svg-sprite')), true, 'Sprite SVG monté');
    assert.equal(Boolean(harness.document.querySelector('header.cami-header')), true, 'En-tête M1 présent');
    assert.equal(Boolean(harness.document.getElementById('brand-logo')), true, 'Logo #brand-logo présent');
    const viewport = harness.document.querySelector('.cami-viewport-main');
    assert.equal(Boolean(viewport?.classList.contains('cami-data-zone')), true, '.cami-data-zone présente');
    assert.equal(Boolean(viewport?.querySelector('.cami-first-run')), true, 'First-Run monté dans le viewport');
    assert.equal(handle.computeWorkerClient?.isRunning(), false, 'ComputeWorker dormant (0 Mo) au boot');

    const menuBtn = (harness.document.querySelector('.cami-header-menu-btn') ??
      harness.document.querySelector('[data-action="open-menu"]')) as { click(): void };
    menuBtn.click();
    assert.equal(Boolean(harness.document.querySelector('.cami-drawer')), true, 'Tiroir Menu ☰ ouvert');

    const versionBtn = harness.document.querySelector('.cami-drawer-version-trigger') as {
      click(): void; getAttribute(name: string): string | null;
    };
    for (let i = 0; i < 5; i++) versionBtn.click();
    assert.equal(versionBtn.getAttribute('data-dev-mode'), 'true', 'Mode Développeur activé après 5 clics');

    handle.unmount();
    handle = null;
    assert.equal(root.childNodes.length, 0, 'root nettoyé intégralement après unmount()');
  } finally {
    handle?.unmount();
    drainOverlayStack();
    harness.cleanup();
  }
});

test('mountShell() — P0.3 sur SQLite réel : persistance Modales 1/2/4, header sync & Ctrl+0', async () => {
  const harness = installDomHarness({ asyncHistory: true });
  const driver = createNodeSqliteTestDriver();
  let handle: MountShellHandle | null = null;
  try {
    const { client } = createSqliteWorkerClient(driver);
    const root = harness.document.createElement('div');
    root.id = 'cami-root';
    harness.document.body.appendChild(root);

    handle = mountShell(harness.document as unknown as Document, {
      dataWorkerClient: client,
      opfsProbe: createReadyProbe(),
      skipSwRegistration: true,
    });
    await handle.ready;

    const openMenu = () => (harness.document.querySelector('.cami-header-menu-btn') as { click(): void }).click();

    // Modale 1 : bascule thème vers light + sauvegarde en base SQLite
    openMenu();
    (harness.document.querySelector('[data-menu-entry="modal-global"]') as { click(): void }).click();
    await flushUi();
    const modal1 = harness.document.querySelector('.cami-modal');
    assert.equal(Boolean(modal1), true, 'Modale 1 reste ouverte après fermeture du tiroir');
    (modal1!.querySelector('[data-theme-choice="light"]') as { click(): void }).click();
    (modal1!.querySelector('[data-action="save-global-settings"]') as { click(): void }).click();
    await flushUi();
    assert.equal(harness.document.documentElement.getAttribute('data-theme'), 'light');

    // Modale 2 : désactiver show_unsecured_badge masque la pastille H1 sans toast Dev Mode parasite
    openMenu();
    (harness.document.querySelector('[data-menu-entry="modal-device"]') as { click(): void }).click();
    await flushUi();
    const modal2 = harness.document.querySelector('.cami-modal')!;
    const h1Toggle = modal2.querySelector('input[name="show_unsecured_badge"]') as {
      checked: boolean; dispatchEvent(ev: unknown): void;
    };
    h1Toggle.checked = false;
    h1Toggle.dispatchEvent(new (globalThis as { Event: new (t: string, o?: unknown) => unknown }).Event('change', { bubbles: true }));
    (modal2.querySelector('[data-action="save-device-settings"]') as { click(): void }).click();
    await flushUi();
    assert.equal(Boolean(harness.document.querySelector('.cami-security-pill')), false, 'Pastille H1 masquée');
    assert.equal((harness.document.querySelector('.cami-toast-stack')?.textContent ?? '').includes('Mode Développeur'), false);

    // Modale 4 : ajout catégorie 'Loisirs' persisté en base SQLite et visible à la réouverture
    openMenu();
    (harness.document.querySelector('[data-menu-entry="modal-shared"]') as { click(): void }).click();
    await flushUi();
    const modal4 = harness.document.querySelector('.cami-modal')!;
    (modal4.querySelector('input[name="new_carnet_cat"]') as { value: string }).value = 'Loisirs';
    (modal4.querySelector('[data-action="add-category"]') as { click(): void }).click();
    await flushUi();
    (modal4.querySelector('.btn-modal-close') as { click(): void }).click();
    await flushUi();

    openMenu();
    (harness.document.querySelector('[data-menu-entry="modal-shared"]') as { click(): void }).click();
    await flushUi();
    const modal4Reopen = harness.document.querySelector('.cami-modal')!;
    assert.equal(modal4Reopen.textContent.includes('Loisirs'), true, 'Catégorie Loisirs persistée dans SQLite');
    (modal4Reopen.querySelector('.btn-modal-close') as { click(): void }).click();
    await flushUi();

    handle.unmount();
    handle = null;
    assert.equal(root.childNodes.length, 0);
  } finally {
    handle?.unmount();
    drainOverlayStack();
    driver.close();
    harness.cleanup();
  }
});

test('mountShell() — 4.1b.10B : loaders paresseux #1, création Carnet #1 via Blueprint & cycle ReminderScheduler', async () => {
  const harness = installDomHarness();
  const driver = createNodeSqliteTestDriver();
  let handle: MountShellHandle | null = null;
  try {
    clearRegisteredViewPlugins();
    clearRegisteredBriquePlugins();
    clearTemplateRegistry();

    const { client } = createSqliteWorkerClient(driver);
    const root = harness.document.createElement('div');
    root.id = 'cami-root';
    harness.document.body.appendChild(root);

    handle = mountShell(harness.document as unknown as Document, {
      dataWorkerClient: client,
      opfsProbe: createReadyProbe(),
      skipSwRegistration: true,
    });
    await handle.ready;
    await flushUi(10);

    assert.equal(
      listRegisteredTemplateIds().includes('01-carnet-echeances'),
      true,
      'Template #1 enregistré en chargement paresseux'
    );

    (harness.document.querySelector('[data-selector-trigger="5A"]') as { click(): void }).click();
    (harness.document.querySelector('[data-action="new-carnet"]') as { click(): void }).click();
    await flushUi(10);

    const quickInput = harness.document.querySelector('input[name="quick_carnet_name"]') as { value: string };
    quickInput.value = 'Échéances Test 4.1b';
    (harness.document.querySelector('[data-action="create-quick-carnet-save"]') as { click(): void }).click();
    await flushUi(14);

    const { spaces } = await client.listSpaces('carnet');
    assert.equal(spaces.length, 1, 'Carnet #1 créé depuis Blueprint');
    const created = spaces[0];
    assert.equal(created.templateId, '01-carnet-echeances');
    assert.equal(created.name, 'Échéances Test 4.1b');
    assert.equal(created.payload.defaultViewId, 'list');
    const modules = Array.isArray(created.payload.enabledModules) ? created.payload.enabledModules : [];
    assert.equal(modules.length, 5, `5 briques #1 attendues (${JSON.stringify(modules)})`);
    assert.equal(
      modules.some((m) => typeof m === 'string' && /^categories:[0-9a-f-]{36}$/.test(m)),
      true,
      'Brique categories instanciée en Option M1 (<id>:<uuidv7>)'
    );

    // Ajoute un rappel futur sur un élément pour vérifier l'armement puis l'arrêt du timer ReminderScheduler
    const nowMs = Date.now();
    const futureDue = new Date(nowMs + 240_000).toISOString().slice(0, 19);
    const futureRem = new Date(nowMs + 120_000).toISOString().slice(0, 19);
    await client.upsertRecord({
      id: '01950000-0000-7000-8000-000000000101',
      ownerCarnetId: created.id,
      parentId: null,
      kind: 'element',
      rankKey: '000001',
      title: 'Rappel test',
      timeMode: 'zoned',
      startLocal: futureDue,
      endLocal: null,
      startTz: 'UTC',
      endTz: null,
      startUtcMs: nowMs + 240_000,
      endUtcMs: null,
      dueLocal: futureDue,
      dueUtcMs: nowMs + 240_000,
      reminders: [{ id: '01950000-0000-7000-8000-000000000102', kind: 'fixed', fixedAtLocal: futureRem }],
      statusCode: 'active',
      priorityCode: 'normale',
      facets: {},
      fieldHlc: {},
      vaultScope: null,
      encryptedPayload: null,
      schemaVersion: 1,
      createdBy: null,
      updatedBy: null,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      hlcUpdated: '',
      archivedAtMs: null,
      archivePackId: null,
      sealedHash: null,
      recurrenceOriginKey: null,
      trashedAtMs: null,
      deletedAt: null,
    });
    await handle.reminderScheduler?.refresh();
    assert.equal(handle.reminderScheduler?.hasPendingTimer(), true, 'Timer ReminderScheduler armé');

    handle.unmount();
    assert.equal(handle.reminderScheduler?.hasPendingTimer(), false, 'Timer ReminderScheduler coupé au unmount()');
    assert.equal(root.childNodes.length, 0, 'DOM nettoyé au unmount()');
    handle = null;
  } finally {
    handle?.unmount();
    drainOverlayStack();
    driver.close();
    harness.cleanup();
  }
});

test('mountShell() — G.4 Rollback Zoom (125 % actif -> Modale 2 aperçu 150 % -> Annuler -> 125 %)', async () => {
  const harness = installDomHarness();
  const driver = createNodeSqliteTestDriver();
  let handle: MountShellHandle | null = null;
  try {
    const { client } = createSqliteWorkerClient(driver);
    const root = harness.document.createElement('div');
    root.id = 'cami-root';
    harness.document.body.appendChild(root);

    handle = mountShell(harness.document as unknown as Document, {
      dataWorkerClient: client,
      opfsProbe: createReadyProbe(),
      skipSwRegistration: true,
    });
    await handle.ready;

    // Simule un zoom actif à 125 % (pincement tactile ou Affichage & Filtres) sans écriture device_settings
    applyZoomPrefs(
      { dataScalePct: 125, uiScalePct: 100, pinchEnabled: true },
      harness.document as unknown as Document
    );
    assert.equal(getActiveZoomPrefs().dataScalePct, 125);
    assert.equal(harness.document.documentElement.style.getPropertyValue('--cami-scale-data'), '1.25');

    // Ouvre Modale 2, prévisualise 150 % puis clique Annuler et confirme l'abandon
    (harness.document.querySelector('.cami-header-menu-btn') as { click(): void }).click();
    (harness.document.querySelector('[data-menu-entry="modal-device"]') as { click(): void }).click();
    await flushUi(10);

    const modal2 = harness.document.querySelector('.cami-modal')!;
    const dataInput = modal2.querySelector('[data-zoom-input="data"]') as {
      value: string; dispatchEvent(ev: unknown): void;
    };
    assert.equal(dataInput.value, '125', 'Modale 2 initialise le champ zoom à 125 % (état actif réconcilié)');
    dataInput.value = '150';
    dataInput.dispatchEvent(new MockEvent('change', { bubbles: true }));
    assert.equal(harness.document.documentElement.style.getPropertyValue('--cami-scale-data'), '1.5');

    const cancelBtn = Array.from(modal2.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Annuler'
    ) as { click(): void };
    cancelBtn.click();
    await flushUi(6);
    const confirmDiscard = harness.document.querySelector('[data-confirm-action="confirm"]') as { click(): void };
    confirmDiscard.click();
    await flushUi(8);

    assert.equal(
      harness.document.documentElement.style.getPropertyValue('--cami-scale-data'),
      '1.25',
      'Rollback G.4 doit restaurer exactement --cami-scale-data = 1.25 (ni 1.5 ni 1)'
    );
    assert.equal(
      getActiveZoomPrefs().dataScalePct,
      125,
      'Rollback G.4 doit restaurer exactement getActiveZoomPrefs().dataScalePct = 125'
    );
  } finally {
    handle?.unmount();
    drainOverlayStack();
    driver.close();
    harness.cleanup();
  }
});

test('mountShell() — 3 catégories de tests négatifs + Pass-Through Modale 3', async () => {
  const harness = installDomHarness();
  const driver = createNodeSqliteTestDriver();
  let handle: MountShellHandle | null = null;
  try {
    const { client } = createSqliteWorkerClient(driver);
    const root = harness.document.createElement('div');
    root.id = 'cami-root';
    harness.document.body.appendChild(root);

    handle = mountShell(harness.document as unknown as Document, {
      dataWorkerClient: client,
      opfsProbe: createReadyProbe(),
      skipSwRegistration: true,
    });
    await handle.ready;
    await flushUi(8);

    // Vérification Pass-Through Modale 3 (customStatuses, customPriorities, Brique A, customFields, clé inconnue)
    const mapped = spaceToCarnetSettings(
      {
        id: '01950000-0000-7000-8000-000000000200',
        kind: 'carnet',
        name: 'Carnet Config',
        templateId: '01-carnet-echeances',
        payload: {
          defaultViewId: 'list',
          unknownFutureKey: 'preserve-me',
          customStatuses: [{ id: 'st1', label: 'À valider', toneId: '4', statusCode: 'active' }],
          customPriorities: [{ id: 'pr1', label: 'P0 Critique', baseCode: 'critique', toneId: '2' }],
          briqueConfigs: {
            'planification-capacite': {
              workingDays: [1, 2, 3, 4],
              nonWorkingDates: ['2026-12-25'],
              maxItemsPerDay: 3,
              maxMinutesPerDay: 180,
              autoReportOverdueToToday: true,
              auto_report_respecter_capacite_jour: false,
            },
            futureBrique: { enabled: true },
          },
          defaultReminder: { enabled: true, value: 30, unit: 'minute', anchor: 'due' },
          customFields: [],
        },
        fieldHlc: {},
        schemaVersion: 1,
        hlcUpdated: '',
        deletedAt: null,
      },
      false
    );
    const rebuilt = buildCarnetPayloadFromSettings(
      {
        unknownFutureKey: 'preserve-me',
        briqueConfigs: { futureBrique: { enabled: true } },
      },
      mapped
    );
    assert.equal(rebuilt.unknownFutureKey, 'preserve-me', 'Unknown-Field Pass-Through conservé');
    assert.deepEqual(
      (rebuilt.briqueConfigs as Record<string, unknown>).futureBrique,
      { enabled: true },
      'Autres briqueConfigs préservées'
    );
    assert.equal(Array.isArray(rebuilt.customStatuses), true);
    assert.equal(Array.isArray(rebuilt.customPriorities), true);

    // Négatif (1) : Annulation Modale 2 (zoom + densité) -> rollback complet sans écriture DB
    applyZoomPrefs(
      { dataScalePct: 110, uiScalePct: 100, pinchEnabled: true },
      harness.document as unknown as Document
    );
    const openMenu = () => (harness.document.querySelector('.cami-header-menu-btn') as { click(): void }).click();
    openMenu();
    (harness.document.querySelector('[data-menu-entry="modal-device"]') as { click(): void }).click();
    await flushUi(8);
    const m2 = harness.document.querySelector('.cami-modal')!;
    const densitySel = m2.querySelector('select[name="density"]') as { value: string; dispatchEvent(ev: unknown): void };
    densitySel.value = 'compact';
    densitySel.dispatchEvent(new MockEvent('change', { bubbles: true }));
    const zoomInput = m2.querySelector('[data-zoom-input="data"]') as { value: string; dispatchEvent(ev: unknown): void };
    zoomInput.value = '140';
    zoomInput.dispatchEvent(new MockEvent('change', { bubbles: true }));
    (Array.from(m2.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Annuler') as { click(): void }).click();
    await flushUi(6);
    (harness.document.querySelector('[data-confirm-action="confirm"]') as { click(): void }).click();
    await flushUi(8);
    assert.equal(harness.document.documentElement.getAttribute('data-density'), 'normal', 'Densité restaurée');
    assert.equal(getActiveZoomPrefs().dataScalePct, 110, 'Zoom restauré');
    assert.equal(await client.getDeviceKv('device_settings'), undefined, 'Aucune écriture DB après Annuler Modale 2');

    // Négatif (2) : Création rapide Carnet avec nom vide rejetée sans espace fantôme
    (harness.document.querySelector('[data-selector-trigger="5A"]') as { click(): void }).click();
    (harness.document.querySelector('[data-action="new-carnet"]') as { click(): void }).click();
    await flushUi(8);
    const qInput = harness.document.querySelector('input[name="quick_carnet_name"]') as {
      value: string; getAttribute(n: string): string | null;
    };
    qInput.value = '   ';
    (harness.document.querySelector('[data-action="create-quick-carnet-save"]') as { click(): void }).click();
    await flushUi(6);
    assert.equal((await client.listSpaces('carnet')).spaces.length, 0, 'Aucun Carnet fantôme créé pour nom vide');
    (harness.document.querySelector('.btn-modal-close') as { click(): void }).click();
    await flushUi(6);

    // Crée un Carnet valide puis vérifie Négatif (1b) : annulation Modale 3 rollback sans écriture
    (harness.document.querySelector('[data-selector-trigger="5A"]') as { click(): void }).click();
    (harness.document.querySelector('[data-action="new-carnet"]') as { click(): void }).click();
    await flushUi(8);
    (harness.document.querySelector('input[name="quick_carnet_name"]') as { value: string }).value = 'Carnet Original';
    (harness.document.querySelector('[data-action="create-quick-carnet-save"]') as { click(): void }).click();
    await flushUi(12);
    const { spaces: afterCreate } = await client.listSpaces('carnet');
    const carnet = afterCreate[0];
    assert.equal(carnet.name, 'Carnet Original');

    const noticeClose = harness.document.querySelector(
      '[data-modal-id="cami-modal-template-notice"] .btn-modal-close'
    ) as { click(): void } | null;
    noticeClose?.click();
    await flushUi(4);

    (harness.document.querySelector('[data-action="carnet-settings"]') as { click(): void }).click();
    await flushUi(8);
    const m3 = harness.document.querySelector('[data-modal-id="cami-modal-carnet-settings"] .cami-modal')!;
    const cNameInput = m3.querySelector('input[name="carnet_name"]') as { value: string; dispatchEvent(ev: unknown): void };
    cNameInput.value = 'Modifié Annulé';
    cNameInput.dispatchEvent(new MockEvent('change', { bubbles: true }));
    (Array.from(m3.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Annuler') as { click(): void }).click();
    await flushUi(6);
    (harness.document.querySelector('[data-confirm-action="confirm"]') as { click(): void }).click();
    await flushUi(8);
    assert.equal((await client.getSpace(carnet.id)).space?.name, 'Carnet Original', 'Annulation Modale 3 sans écriture');

    // Négatif (3) : Cycle complet unmount -> re-mount -> unmount sans timer actif ni nœud DOM résiduel
    handle.unmount();
    assert.equal(handle.reminderScheduler?.hasPendingTimer(), false);
    assert.equal(root.childNodes.length, 0);

    const { client: client2 } = createSqliteWorkerClient(driver);
    handle = mountShell(harness.document as unknown as Document, {
      dataWorkerClient: client2,
      opfsProbe: createReadyProbe(),
      skipSwRegistration: true,
    });
    await handle.ready;
    await flushUi(8);
    assert.equal(Boolean(harness.document.querySelector('header.cami-header')), true, 'Re-mount sain');

    handle.unmount();
    assert.equal(handle.reminderScheduler?.hasPendingTimer(), false, 'Aucun timer résiduel après 2e unmount');
    assert.equal(root.childNodes.length, 0, 'Aucun nœud DOM résiduel après 2e unmount');
    handle = null;
  } finally {
    handle?.unmount();
    drainOverlayStack();
    driver.close();
    harness.cleanup();
  }
});


test('mountShell() — 3 écrans OPFS bloqués sans mode dégradé RAM ni écriture Carnet, puis reprise après retry', async () => {
  const cases: ReadonlyArray<{ cause: OpfsBlockedCause; probe: OpfsEnvironmentProbe }> = [
    { cause: 'insecure_context', probe: { isSecureContext: false } },
    { cause: 'unsupported_browser', probe: { isSecureContext: true, storage: {} } },
    {
      cause: 'storage_refused',
      probe: {
        isSecureContext: true,
        storage: { getDirectory: async () => { throw new Error('SecurityError'); } },
      },
    },
  ];

  for (const item of cases) {
    const harness = installDomHarness();
    const driver = createNodeSqliteTestDriver();
    let handle: MountShellHandle | null = null;
    try {
      let allowOpfs = false;
      const dynamicProbe: OpfsEnvironmentProbe = {
        get isSecureContext() { return allowOpfs ? true : item.probe.isSecureContext; },
        get storage() { return allowOpfs ? createReadyProbe().storage : item.probe.storage; },
      };
      const { client, requests } = createSqliteWorkerClient(driver);
      const root = harness.document.createElement('div');
      root.id = 'cami-root';
      harness.document.body.appendChild(root);

      handle = mountShell(harness.document as unknown as Document, {
        dataWorkerClient: client,
        opfsProbe: dynamicProbe,
        skipSwRegistration: true,
        userAgent: 'Mozilla/5.0 Firefox/130.0',
      });
      await handle.ready;

      const blockedEl = harness.document.querySelector('.cami-opfs-screen');
      assert.equal(Boolean(blockedEl), true, `Écran OPFS bloqué affiché pour ${item.cause}`);
      assert.equal(blockedEl?.getAttribute('data-opfs-cause'), item.cause);
      assert.equal(Boolean(harness.document.querySelector('.cami-app-shell')), false, 'Aucun workspace RAM dégradé');
      assert.equal(requests.some((r) => r.kind === 'init' || r.kind === 'upsert_space'), false, 'Zéro init/écriture DB');

      // Reprise propre après réglage sans blocage ni verrou réentrant
      allowOpfs = true;
      (blockedEl?.querySelector('.cami-opfs-retry-btn') as { click(): void }).click();
      await flushUi(10);
      assert.equal(Boolean(harness.document.querySelector('.cami-opfs-screen')), false, 'Écran bloqué démonté après retry');
      assert.equal(Boolean(harness.document.querySelector('.cami-first-run')), true, 'First-Run monté après retry');
      assert.equal(requests.some((r) => r.kind === 'init'), true, 'DataWorker initialisé après retry');
    } finally {
      handle?.unmount();
      drainOverlayStack();
      driver.close();
      harness.cleanup();
    }
  }
});

test('mountShell() — Multi-onglets standby_other_tab, bandeau permanent, takeover & shutdownForHandoff', async () => {
  const harness = installDomHarness();
  const driver1 = createNodeSqliteTestDriver();
  const driver2 = createNodeSqliteTestDriver();
  let handle1: MountShellHandle | null = null;
  let handle2: MountShellHandle | null = null;
  try {
    const hub = createSharedLockAndBusHub();
    const { client: client1, requests: req1 } = createSqliteWorkerClient(driver1);
    const { client: client2, requests: req2 } = createSqliteWorkerClient(driver2);

    const root1 = harness.document.createElement('div');
    root1.id = 'cami-root';
    harness.document.body.appendChild(root1);
    handle1 = mountShell(harness.document as unknown as Document, {
      dataWorkerClient: client1,
      opfsProbe: hub.makeProbe(),
      skipSwRegistration: true,
    });
    await handle1.ready;
    assert.equal(handle1.pwaController?.getOpfsState().isLeader, true, 'Onglet 1 est leader');

    // Simule un 2ᵉ onglet dans un conteneur distinct
    const doc2Harness = installDomHarness();
    try {
      const root2 = doc2Harness.document.createElement('div');
      root2.id = 'cami-root';
      doc2Harness.document.body.appendChild(root2);
      handle2 = mountShell(doc2Harness.document as unknown as Document, {
        dataWorkerClient: client2,
        opfsProbe: hub.makeProbe(),
        skipSwRegistration: true,
      });
      await handle2.ready;

      assert.equal(handle2.pwaController?.getOpfsState().status, 'standby_other_tab');
      const standbyBanner = doc2Harness.document.querySelector('[data-banner-kind="multi_tab_standby"]');
      assert.equal(Boolean(standbyBanner), true, 'Bandeau permanent multi_tab_standby affiché sur onglet 2');
      assert.equal(Boolean(doc2Harness.document.querySelector('.cami-app-shell')), false, 'Onglet 2 en veille sans écriture');

      // Clic sur `[ Basculer l'édition sur cet onglet ]`
      (standbyBanner?.querySelector('button') as { click(): void }).click();
      await flushUi(12);

      assert.equal(req1.some((r) => r.kind === 'shutdown_for_handoff'), true, 'Onglet 1 a appelé shutdownForHandoff()');
      assert.equal(handle2.pwaController?.getOpfsState().isLeader, true, 'Onglet 2 a repris le leadership');
      assert.equal(req2.some((r) => r.kind === 'init'), true, 'Onglet 2 a initialisé sa base');
      assert.equal(Boolean(doc2Harness.document.querySelector('.cami-first-run')), true, 'Workspace monté sur onglet 2');
    } finally {
      handle2?.unmount();
      handle2 = null;
      doc2Harness.cleanup();
    }
  } finally {
    handle1?.unmount();
    drainOverlayStack();
    driver1.close();
    driver2.close();
    harness.cleanup();
  }
});

test('mountShell() — Resync micro-cache anti-flash (<= 3 clés), syncDictionaryLabels & ComputeWorker 0 Mo au boot', async () => {
  const harness = installDomHarness();
  const driver = createNodeSqliteTestDriver();
  let handle: MountShellHandle | null = null;
  try {
    // Pré-remplit un micro-cache obsolète
    harness.window.localStorage.setItem('cami_v2_theme', 'forest');
    harness.window.localStorage.setItem('cami_v2_density', 'compact');

    // Pré-alimente SQLite canonique avec les vraies préférences
    const { client: seedClient } = createSqliteWorkerClient(driver);
    await seedClient.init();
    await seedClient.upsertSpace({
      id: 'app_global_preferences', kind: 'app_global_preferences', name: 'App Global Preferences',
      templateId: null, payload: { theme: 'light', accent: '3' }, fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
    });
    await seedClient.setDeviceKv('device_settings', {
      deviceId: '01950000-0000-7000-8000-000000000099', activeUserId: null, density: 'comfort',
      zoomPrefs: { dataScalePct: 115, uiScalePct: 105, pinchEnabled: true }, buttonLabelMode: 'icon_text',
      showUnsecuredBadge: true, calendarMonthPrefs: { heightMode: 'adaptive_week', maxItemsPerCell: 4 },
      devMode: false, devTierSim: null, trashSnoozeUntilMs: null, sensorConsents: {},
    });
    seedClient.terminate();

    const { client, requests } = createSqliteWorkerClient(driver);
    const computeClient = createComputeWorkerClient();
    const root = harness.document.createElement('div');
    root.id = 'cami-root';
    harness.document.body.appendChild(root);

    handle = mountShell(harness.document as unknown as Document, {
      dataWorkerClient: client,
      computeWorkerClient: computeClient,
      opfsProbe: createReadyProbe(),
      skipSwRegistration: true,
    });
    await handle.ready;

    assert.equal(harness.document.documentElement.getAttribute('data-theme'), 'light', 'Thème canonique appliqué');
    assert.equal(harness.document.documentElement.getAttribute('data-density'), 'comfort', 'Densité canonique appliquée');
    assert.equal(harness.window.localStorage.getItem('cami_v2_theme'), 'light', 'Micro-cache theme resynchronisé');
    assert.equal(harness.window.localStorage.getItem('cami_v2_density'), 'comfort', 'Micro-cache density resynchronisé');
    assert.equal(harness.window.localStorage.getItem('cami_v2_accent'), '3', 'Micro-cache accent resynchronisé');
    assert.equal(requests.some((r) => r.kind === 'sync_dictionary_labels'), true, 'syncDictionaryLabels appelé au boot');
    assert.equal(computeClient.isRunning(), false, 'ComputeWorker non instancié au boot (0 Mo)');
    assert.equal(computeClient.getSpawnCount(), 0, 'Zéro spawn ComputeWorker au boot');
  } finally {
    handle?.unmount();
    drainOverlayStack();
    driver.close();
    harness.cleanup();
  }
});

test('pwaAndTabsController — SW waiting, report si modale formulaire ouverte & anti-boucle controllerchange', async () => {
  const harness = installDomHarness();
  const driver = createNodeSqliteTestDriver();
  let controller: ReturnType<typeof createPwaAndTabsController> | null = null;
  let client: DataWorkerClient | null = null;
  try {
    const swListeners = new Map<string, Set<() => void>>();
    const postedToWaiting: unknown[] = [];
    const registeredCalls: Array<{ url: string; scope?: string }> = [];
    let reloadCount = 0;

    const waitingSw: ServiceWorkerLike = {
      state: 'installed',
      postMessage(msg) { postedToWaiting.push(msg); },
    };
    const swContainer: ServiceWorkerContainerLike = {
      controller: { postMessage() {} },
      async register(scriptUrl, opts) {
        registeredCalls.push({ url: scriptUrl, scope: opts?.scope });
        return { waiting: waitingSw, active: { postMessage() {} } };
      },
      addEventListener(type, fn) {
        if (!swListeners.has(type)) swListeners.set(type, new Set());
        swListeners.get(type)!.add(fn);
      },
      removeEventListener(type, fn) { swListeners.get(type)?.delete(fn); },
    };

    const emitControllerChange = () => {
      for (const fn of Array.from(swListeners.get('controllerchange') ?? [])) fn();
    };

    const created = createSqliteWorkerClient(driver);
    client = created.client;
    const bannerHost = harness.document.createElement('div');
    const blockedHost = harness.document.createElement('div');
    harness.document.body.appendChild(bannerHost);
    harness.document.body.appendChild(blockedHost);

    // Simule une modale de formulaire ouverte avant l'arrivée du SW waiting
    navigationOverlayStack.push({
      id: 'test-form-modal',
      kind: 'modal',
      isFormModal: true,
      container: bannerHost as unknown as HTMLElement,
      onRequestClose: () => {},
    });

    controller = createPwaAndTabsController({
      dataWorkerClient: client,
      dataDictionary: createDataDictionary(i18n),
      bannerContainer: bannerHost as unknown as HTMLElement,
      blockedContainer: blockedHost as unknown as HTMLElement,
      onDatabaseReady: () => {},
      opfsProbe: createReadyProbe(),
      serviceWorker: swContainer,
      isSecureContext: true,
      skipSwRegistration: false,
      onReload: () => { reloadCount += 1; },
      doc: harness.document as unknown as Document,
    });
    await controller.start();
    await flushUi();

    assert.equal(registeredCalls.length, 1);
    assert.equal(registeredCalls[0].url, './sw.js', 'Chemin relatif strict ./sw.js');
    assert.equal(registeredCalls[0].scope, './', 'Scope relatif strict ./');
    assert.equal(controller.getSwState(), 'waiting');

    // Modale formulaire ouverte -> bandeau pwa_update_ready différé
    assert.equal(Boolean(bannerHost.querySelector('[data-banner-kind="pwa_update_ready"]')), false, 'Bandeau différé si modale ouverte');

    // Fermeture de la modale -> bandeau visible
    navigationOverlayStack.pop('test-form-modal', 'programmatic');
    const pwaBanner = bannerHost.querySelector('[data-banner-kind="pwa_update_ready"]');
    assert.equal(Boolean(pwaBanner), true, 'Bandeau pwa_update_ready visible après fermeture modale');

    // Anti-boucle : controllerchange spontané SANS clic utilisateur -> 0 reload
    emitControllerChange();
    assert.equal(reloadCount, 0, 'Aucun rechargement sans clic explicite sur [ Actualiser ]');

    // Clic [ Actualiser ] -> poste SKIP_WAITING, puis controllerchange recharge 1 seule fois
    (pwaBanner?.querySelector('button') as { click(): void }).click();
    assert.equal(postedToWaiting.length, 1);
    assert.equal((postedToWaiting[0] as { type?: string }).type, 'SKIP_WAITING');

    emitControllerChange();
    emitControllerChange();
    assert.equal(reloadCount, 1, 'Rechargement exécuté exactement une seule fois (anti-boucle)');
  } finally {
    controller?.dispose();
    client?.terminate();
    drainOverlayStack();
    driver.close();
    harness.cleanup();
  }
});

test('mountShell() — P1.6 (relance ComputeWorker via CrashGuard) & P2.2 (appVersion transmis au init DataWorker)', async () => {
  const harness = installDomHarness();
  const driver = createNodeSqliteTestDriver();
  let handle: MountShellHandle | null = null;
  try {
    const { client, requests } = createSqliteWorkerClient(driver);
    interface MockComputePort {
      onmessage: ((ev: { readonly data: unknown }) => void) | null;
      onerror: ((ev: { readonly message?: string; readonly error?: unknown }) => void) | null;
      onmessageerror: ((ev: unknown) => void) | null;
      postMessage(msg: unknown): void;
      terminate(): void;
    }
    let computePort: MockComputePort | null = null;
    const getPort = (): MockComputePort | null => computePort;
    let terminateCount = 0;
    const computeClient = createComputeWorkerClient({
      workerFactory: () => {
        computePort = {
          onmessage: null,
          onerror: null,
          onmessageerror: null,
          postMessage() {},
          terminate() { terminateCount += 1; },
        };
        return computePort;
      },
    });
    const root = harness.document.createElement('div');
    root.id = 'cami-root';
    harness.document.body.appendChild(root);

    handle = mountShell(harness.document as unknown as Document, {
      dataWorkerClient: client,
      computeWorkerClient: computeClient,
      opfsProbe: createReadyProbe(),
      skipSwRegistration: true,
    });
    await handle.ready;

    // P2.2 : appVersion transmis directement sur l'appel init
    const initReq = requests.find((r) => r.kind === 'init');
    assert.ok(initReq && initReq.kind === 'init');
    assert.equal(initReq.appVersion, APP_VERSION);

    // P1.6 : 1re erreur ComputeWorker déclenche terminate() (redémarrage) sans écran de secours
    const pendingCall = computeClient.evaluateRollup({ targetFieldId: 'f', aggregation: 'count', values: [1] });
    pendingCall.catch(() => {});
    const p1 = getPort();
    assert.ok(p1 !== null);
    p1.onerror?.({ message: 'Compute crash 1' });
    await flushUi();
    assert.equal(terminateCount, 1, '1re erreur ComputeWorker redémarre le worker paresseux');
    assert.equal(harness.document.querySelector('.cami-rescue-screen'), null);

    // 2e erreur ComputeWorker déclenche l'écran de secours
    const pendingCall2 = computeClient.evaluateRollup({ targetFieldId: 'f', aggregation: 'count', values: [2] });
    pendingCall2.catch(() => {});
    const p2 = getPort();
    assert.ok(p2 !== null);
    p2.onerror?.({ message: 'Compute crash 2' });
    await flushUi();
    assert.ok(harness.document.querySelector('.cami-rescue-screen') !== null);
  } finally {
    handle?.unmount();
    drainOverlayStack();
    driver.close();
    harness.cleanup();
  }
});

test('mountShell() — P1.3 (PermanentBannerStack unique) & P1.1 (persistance zoom pincement / Ctrl+0 dans device_settings)', async () => {
  const harness = installDomHarness();
  const driver = createNodeSqliteTestDriver();
  let handle: MountShellHandle | null = null;
  try {
    const { client } = createSqliteWorkerClient(driver);
    const root = harness.document.createElement('div');
    root.id = 'cami-root';
    harness.document.body.appendChild(root);

    handle = mountShell(harness.document as unknown as Document, {
      dataWorkerClient: client,
      opfsProbe: createReadyProbe(),
      skipSwRegistration: true,
    });
    await handle.ready;

    // P1.3 : une seule instance .cami-banner-stack dans le DOM
    assert.equal(
      harness.document.querySelectorAll('.cami-banner-stack').length,
      1,
      'Une seule instance PermanentBannerStack doit être montée au runtime'
    );

    // P1.1 : pincement tactile sur .cami-viewport-main -> zoomPrefs persisté dans device_settings
    const viewport = harness.document.querySelector('.cami-viewport-main') as unknown as {
      dispatchEvent(ev: unknown): boolean;
    };
    const makeTouch = (type: string, touches: Array<{ clientX: number; clientY: number }>) => {
      const ev = new MockEvent(type, { cancelable: true, bubbles: true }) as unknown as Record<string, unknown>;
      ev.touches = touches;
      return ev;
    };
    viewport.dispatchEvent(makeTouch('touchstart', [{ clientX: 0, clientY: 0 }, { clientX: 100, clientY: 0 }]));
    viewport.dispatchEvent(makeTouch('touchmove', [{ clientX: 0, clientY: 0 }, { clientX: 120, clientY: 0 }]));
    viewport.dispatchEvent(makeTouch('touchend', []));
    await flushUi(10);

    const afterPinch = await client.getDeviceKv<{ zoomPrefs?: { dataScalePct?: number; uiScalePct?: number } }>('device_settings');
    assert.equal(afterPinch?.zoomPrefs?.dataScalePct, 120, 'Zoom pincement persisté dans device_settings');

    // Ctrl+0 -> réinitialise et persiste 100/100
    const resetEv = new MockEvent('keydown', { cancelable: true, bubbles: true });
    Object.assign(resetEv, { key: '0', ctrlKey: true });
    harness.document.dispatchEvent(resetEv);
    await flushUi(10);

    const afterReset = await client.getDeviceKv<{ zoomPrefs?: { dataScalePct?: number; uiScalePct?: number } }>('device_settings');
    assert.equal(afterReset?.zoomPrefs?.dataScalePct, 100, 'Reset Ctrl+0 persisté (dataScalePct)');
    assert.equal(afterReset?.zoomPrefs?.uiScalePct, 100, 'Reset Ctrl+0 persisté (uiScalePct)');
  } finally {
    handle?.unmount();
    drainOverlayStack();
    driver.close();
    harness.cleanup();
  }
});

