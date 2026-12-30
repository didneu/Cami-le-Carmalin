/**
 * @file src/__tests__/multiDeviceAndSafConnections.test.ts
 * @description Tests de non-régression ciblés :
 *   1. Accès en écriture multi-postes sur un Carnet créé sur un autre ordinateur (même e-mail / compte Google / propriétaire orphelin solo) tout en préservant l'isolation multi-utilisateurs.
 *   2. Connexions Dossier local & Stockage Android (SAF) : appel synchrone à showDirectoryPicker, conservation de android_saf, annulation silencieuse, retour inline + toast sur iframe/navigateur non supporté et First-Run.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { CarnetAccessRule } from '../contracts/extensibility.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import { SafLocalSyncTransport } from '../data-engine/safLocalTransport.ts';
import type { SafDirectoryHandleLike } from '../data-engine/safLocalHelpers.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createCrashGuard } from '../kernel/crashGuard.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createProgressBus } from '../kernel/progressBus.ts';
import { createQueryBus, createUiActionBus } from '../kernel/queryAndUiBus.ts';
import { createDefaultSoloAdminProfile, createUserContext } from '../kernel/userContext.ts';
import { i18n } from '../i18n/i18n.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import { openGlobalSettingsModal } from '../ui-kit/modalsGlobalAndDevice.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import { createShellSyncAndProfileBridge } from '../renderer/shellSyncAndProfileBridge.ts';
import { createLazyShellSyncOptions } from '../renderer/shellSyncTransportsFactory.ts';
import {
  clearRegisteredViewPlugins,
  createUniversalRenderer,
  type UniversalRendererController,
} from '../renderer/universalRenderer.ts';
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

async function setupEnv() {
  const harness = installDomHarness();
  const rootNode = harness.document.createElement('div');
  harness.document.body.appendChild(rootNode);
  const root = rootNode as unknown as HTMLElement;
  const driver = createNodeSqliteTestDriver();
  let portRef: WorkerPortLike | null = null;
  let terminated = false;
  const controller = createDataWorkerController({
    openDriver: async () => toWorkerDriver(driver),
    postMessage: (msg) => {
      if (terminated) return;
      const cloned = structuredClone(msg);
      queueMicrotask(() => {
        if (!terminated) portRef?.onmessage?.({ data: cloned });
      });
    },
  });
  const client = createDataWorkerClient({
    timeoutMs: 5_000,
    workerFactory: () => {
      const port: WorkerPortLike = {
        onmessage: null,
        onerror: null,
        postMessage: (msg) => {
          void controller.handleRequest(msg as DataWorkerRequest).then((res) => {
            if (terminated) return;
            const cloned = structuredClone(res);
            queueMicrotask(() => {
              if (!terminated) portRef?.onmessage?.({ data: cloned });
            });
          });
        },
        terminate: () => {
          terminated = true;
        },
      };
      portRef = port;
      return port;
    },
  });
  await client.init('test-multi-device-saf.sqlite3');
  const userContext = createUserContext();
  const entitlementGate = createEntitlementGate();
  const commandBus = createCommandBus({ dataPort: client, userContext, entitlementGate });
  const queryBus = createQueryBus({ dataPort: client });
  const uiActionBus = createUiActionBus();
  const progressBus = createProgressBus();
  const crashGuard = createCrashGuard();
  return {
    harness,
    root,
    driver,
    client,
    userContext,
    entitlementGate,
    commandBus,
    queryBus,
    uiActionBus,
    progressBus,
    crashGuard,
    cleanup() {
      for (let i = 0; i < 32; i += 1) {
        const top = navigationOverlayStack.getTop();
        if (!top || !navigationOverlayStack.pop(top.id, 'programmatic')) break;
      }
      clearRegisteredViewPlugins();
      crashGuard.dispose();
      progressBus.dispose();
      client.terminate();
      driver.close();
      harness.cleanup();
    },
  };
}

function makePrivateCarnet(ownerUserId: string, name: string): CanonicalSpace {
  return {
    id: generateUuidV7(),
    kind: 'carnet',
    name,
    templateId: '01-carnet-echeances',
    payload: {
      access: { visibility: 'private', ownerUserId, acl: {} },
      defaultViewId: 'list',
      iconId: '1B',
      toneId: '1',
    },
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
  };
}

function makeRecord(ownerCarnetId: string, title: string): CanonicalRecord {
  const ts = Date.now();
  return {
    id: generateUuidV7(ts),
    ownerCarnetId,
    parentId: null,
    kind: 'element',
    rankKey: 'n',
    title,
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
    createdAtMs: ts,
    updatedAtMs: ts,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
  };
}

function makeMockDirHandle(name: string): SafDirectoryHandleLike {
  return {
    kind: 'directory',
    name,
    getDirectoryHandle: async () => makeMockDirHandle('sub'),
    getFileHandle: async () => {
      const err = new Error('NotFoundError');
      err.name = 'NotFoundError';
      throw err;
    },
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
  };
}

const flush = (ms = 25): Promise<void> => new Promise((r) => setTimeout(r, ms));

test('UserContext — accès écriture multi-postes par e-mail normalisé, propriétaire orphelin solo et isolation stricte tiers', () => {
  const pcA = createDefaultSoloAdminProfile({
    userId: '01950000-0000-7000-8000-000000001111',
    displayName: 'Jean PC A',
    email: 'Jean.Dupont@Gmail.com',
  });
  const pcB = createDefaultSoloAdminProfile({
    userId: '01950000-0000-7000-8000-000000002222',
    displayName: 'Jean PC B',
    email: '  jean.dupont@gmail.com ',
  });
  const otherAdmin = createDefaultSoloAdminProfile({
    userId: '01950000-0000-7000-8000-000000003333',
    displayName: 'Autre',
    email: 'autre@example.org',
  });

  const ctx = createUserContext({ initialUsers: [pcA, pcB, otherAdmin], activeUserId: pcB.userId });
  const carnetA: CarnetAccessRule = { visibility: 'private', ownerUserId: pcA.userId, acl: {} };
  const carnetB: CarnetAccessRule = { visibility: 'private', ownerUserId: pcB.userId, acl: {} };
  const carnetOther: CarnetAccessRule = { visibility: 'private', ownerUserId: otherAdmin.userId, acl: {} };

  assert.equal(ctx.canWriteCarnet(carnetA, pcB), true, 'PC B (même e-mail) peut écrire dans Carnet A');
  assert.equal(ctx.canWriteCarnet(carnetB, pcB), true, 'PC B peut écrire dans Carnet B');
  assert.equal(ctx.getEffectiveAccess(carnetOther, pcB), 'none', 'Carnet d un tiers strictement isolé');

  // Propriétaire orphelin (Carnet créé avant sauvegarde du user_profile) :
  // - débloqué en espace mono-identité admin
  const soloCtx = createUserContext({ initialUsers: [pcA, pcB], activeUserId: pcB.userId });
  const orphanCarnet: CarnetAccessRule = {
    visibility: 'private',
    ownerUserId: '01950000-0000-7000-8000-000000009999',
    acl: {},
  };
  assert.equal(soloCtx.canWriteCarnet(orphanCarnet, pcB), true);
  // - mais bloqué dès qu'un second utilisateur distinct existe
  assert.equal(ctx.getEffectiveAccess(orphanCarnet, pcB), 'none');
});

test('Multi-postes bout-en-bout — Carnets PC A et PC B (égalité 1-1), compte Google et sauvegarde e-mail Modale 1', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const pcAId = '01950000-0000-7000-8000-00000000aa11';
    const pcBId = '01950000-0000-7000-8000-00000000bb22';
    const thirdPartyId = '01950000-0000-7000-8000-00000000cc33';

    await env.client.upsertSpace({
      id: pcAId,
      kind: 'user_profile',
      name: 'Jean',
      templateId: null,
      payload: { userId: pcAId, displayName: 'Jean', email: 'jean@gmail.com', role: 'admin' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    await env.client.upsertSpace({
      id: pcBId,
      kind: 'user_profile',
      name: 'Jean',
      templateId: null,
      payload: { userId: pcBId, displayName: 'Jean', email: 'JEAN@gmail.com', role: 'admin' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    await env.client.upsertSpace({
      id: thirdPartyId,
      kind: 'user_profile',
      name: 'Tiers',
      templateId: null,
      payload: { userId: thirdPartyId, displayName: 'Tiers', email: 'tiers@example.org', role: 'admin' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    await env.client.setDeviceKv('active_user_id', pcBId);
    await env.client.setDeviceKv('device_settings', { activeUserId: pcBId });

    const carnetA = makePrivateCarnet(pcAId, 'Carnet PC A');
    const carnetB = makePrivateCarnet(pcBId, 'Carnet PC B');
    const carnetThird = makePrivateCarnet(thirdPartyId, 'Carnet Tiers');
    await env.client.upsertSpace(carnetA);
    await env.client.upsertSpace(carnetB);
    await env.client.upsertSpace(carnetThird);

    renderer = createUniversalRenderer({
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
    });
    await renderer.mount(env.root);

    // Profil éphémère de démarrage purgé : seuls les 3 profils persistés sont dans UserContext
    assert.equal(env.userContext.listUsers().length, 3);

    // Carnet A (créé sur PC A) est bien éditable depuis PC B
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: carnetA.id });
    await flush(30);
    assert.equal(renderer.getState().readOnly, false);
    const writeA = await env.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: carnetA.id,
      record: makeRecord(carnetA.id, 'Note ajoutée depuis PC B'),
    });
    assert.equal(writeA.ok, true);

    // Carnet B (créé sur PC B) est également éditable en même temps (pas de blocage 1 vs 1)
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: carnetB.id });
    await flush(30);
    assert.equal(renderer.getState().readOnly, false);
    const writeB = await env.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: carnetB.id,
      record: makeRecord(carnetB.id, 'Note PC B'),
    });
    assert.equal(writeB.ok, true);

    // Carnet d'un tiers reste strictement bloqué en lecture seule
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: carnetThird.id });
    await flush(30);
    assert.equal(renderer.getState().readOnly, true);
    const writeThird = await env.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: carnetThird.id,
      record: makeRecord(carnetThird.id, 'Tentative non autorisée'),
    });
    assert.equal(writeThird.ok, false);
  } finally {
    renderer?.unmount();
    env.cleanup();
  }
});

test('Multi-postes — compte Google connecté déverrouille un Carnet PC A même si le profil local PC B avait un e-mail vide', async () => {
  const env = await setupEnv();
  let renderer: UniversalRendererController | null = null;
  try {
    const pcAId = '01950000-0000-7000-8000-00000000dd11';
    const pcBId = '01950000-0000-7000-8000-00000000ee22';

    await env.client.upsertSpace({
      id: pcAId,
      kind: 'user_profile',
      name: 'Alice',
      templateId: null,
      payload: { userId: pcAId, displayName: 'Alice', email: 'alice@gmail.com', role: 'admin' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    await env.client.upsertSpace({
      id: pcBId,
      kind: 'user_profile',
      name: 'Utilisateur',
      templateId: null,
      payload: { userId: pcBId, displayName: 'Utilisateur', email: '', role: 'admin' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    await env.client.setDeviceKv('active_user_id', pcBId);
    await env.client.setDeviceKv('device_settings', { activeUserId: pcBId });

    const carnetA = makePrivateCarnet(pcAId, 'Carnet Alice PC A');
    await env.client.upsertSpace(carnetA);

    const mockDriveAuth = {
      getSnapshot: () => ({
        connected: true,
        state: 'idle' as const,
        accountEmail: 'alice@gmail.com',
        accountDisplayName: 'Alice',
        needsReconnectDrive: false,
        lastSuccessAtMs: null,
      }),
      subscribe: () => () => {},
      restoreSession: async () => undefined,
      getValidAccessToken: async () => 'tok',
      notifyHttpAuthFailure: async () => ({
        transport: 'google_drive' as const,
        state: 'idle' as const,
        lastSuccessAtMs: null,
        pendingOpsCount: 0,
        needsReconnectDrive: false,
      }),
    };

    renderer = createUniversalRenderer({
      dataPort: env.client,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      uiActionBus: env.uiActionBus,
      progressBus: env.progressBus,
      userContext: env.userContext,
      entitlementGate: env.entitlementGate,
      crashGuard: env.crashGuard,
      syncOptions: {
        initialTransport: 'google_drive',
        gdriveAuthSession: mockDriveAuth,
      },
      doc: env.harness.document as unknown as Document,
      win: env.harness.window as unknown as Window,
    });
    await renderer.mount(env.root);
    await env.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: carnetA.id });
    await flush(30);

    assert.equal(env.userContext.getActiveUser()?.userId, pcAId);
    assert.equal(renderer.getState().readOnly, false);
  } finally {
    renderer?.unmount();
    env.cleanup();
  }
});

test('Local / Android SAF — appel synchrone à showDirectoryPicker avant import paresseux, conservation de android_saf, annulation et retours clairs', async () => {
  const env = await setupEnv();
  try {
    const events: string[] = [];
    const pushedNotifs: Array<{ level: string; titleKey: string; whyKey?: string }> = [];
    const mockNotifications: NotificationStackController = {
      element: env.harness.document.createElement('div') as unknown as HTMLDivElement,
      push: (item) => {
        pushedNotifs.push({ level: item.level, titleKey: item.titleKey, whyKey: item.whyKey });
        return item.id ?? 'n';
      },
      dismiss: () => true,
      clearAll: () => undefined,
      getActive: () => [],
      mount: () => undefined,
      unmount: () => undefined,
    };

    const fakeDir = makeMockDirHandle('MonDossierCami');
    let pickerBehavior: 'ok' | 'abort' | 'iframe' | 'unsupported' = 'ok';
    const fakeWin = {
      self: {} as unknown,
      top: {} as unknown,
      showDirectoryPicker: undefined as
        | ((opts?: unknown) => Promise<SafDirectoryHandleLike>)
        | undefined,
    };
    fakeWin.self = fakeWin;
    fakeWin.top = fakeWin;
    fakeWin.showDirectoryPicker = () => {
      events.push('picker_called_sync');
      if (pickerBehavior === 'abort') {
        const err = new Error('User aborted');
        err.name = 'AbortError';
        return Promise.reject(err);
      }
      if (pickerBehavior === 'iframe') {
        const err = new Error("Cross origin sub frames aren't allowed to show a file picker.");
        err.name = 'SecurityError';
        return Promise.reject(err);
      }
      return Promise.resolve(fakeDir);
    };

    const lazyOpts = createLazyShellSyncOptions({
      dataPort: env.client,
      win: fakeWin as unknown as Window,
      doc: env.harness.document as unknown as Document,
    });
    const origLoadSaf = lazyOpts.lazyProviders!.loadSafTransport!;
    const bridge = createShellSyncAndProfileBridge({
      dataPort: env.client,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      progressBus: env.progressBus,
      notificationStack: mockNotifications,
      doc: env.harness.document as unknown as Document,
      win: fakeWin as unknown as Window,
      lazyProviders: {
        ...lazyOpts.lazyProviders,
        loadSafTransport: async () => {
          events.push('load_saf_called');
          return origLoadSaf();
        },
      },
    });

    // 1. Appel synchrone avant le chargement paresseux + conservation du mode android_saf
    const p = bridge.chooseLocalFolder('android_saf');
    assert.deepEqual(events, ['picker_called_sync'], 'showDirectoryPicker doit être appelé synchronement dans le tick du clic');
    await p;
    assert.deepEqual(events, ['picker_called_sync', 'load_saf_called']);
    assert.equal(bridge.getHeaderSnapshot().syncTransport, 'android_saf');
    assert.equal(bridge.getHeaderSnapshot().hasLocalFolderHandle, true);

    // 2. Annulation utilisateur (AbortError) -> aucune erreur ni toast bloquant
    const saf2 = new SafLocalSyncTransport({
      host: {
        showDirectoryPicker: async () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          throw err;
        },
      },
    });
    const bridgeAbort = createShellSyncAndProfileBridge({
      dataPort: env.client,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      progressBus: env.progressBus,
      notificationStack: mockNotifications,
      safTransport: saf2,
      doc: env.harness.document as unknown as Document,
      win: fakeWin as unknown as Window,
    });
    const beforeAbortCount = pushedNotifs.length;
    await bridgeAbort.chooseLocalFolder('local_folder');
    assert.equal(pushedNotifs.length, beforeAbortCount);

    // 3. Blocage iframe dans Modale 1 -> alerte inline [data-sync-action-feedback] + toast bloqué
    pickerBehavior = 'iframe';
    const bridgeIframe = createShellSyncAndProfileBridge({
      dataPort: env.client,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      progressBus: env.progressBus,
      notificationStack: mockNotifications,
      doc: env.harness.document as unknown as Document,
      win: fakeWin as unknown as Window,
      lazyProviders: lazyOpts.lazyProviders,
    });
    const modal = openGlobalSettingsModal({
      profile: createDefaultSoloAdminProfile(),
      globalPrefs: {
        theme: 'dark',
        rootFolderName: 'Cami-le-Carmalin',
        syncTransport: 'android_saf',
        syncHeartbeatSeconds: 30,
        maxLocalBackups: 10,
        vaultAutoLockMinutes: 15,
      },
      syncConnection: bridgeIframe.getGlobalSyncConnectionOptions(),
      getSyncConnection: () => bridgeIframe.getGlobalSyncConnectionOptions(),
      doc: env.harness.document as unknown as Document,
      stack: navigationOverlayStack,
      i18n,
      onSave: async () => undefined,
    });
    const pickBtn = modal.element.querySelector('[data-sync-action="choose-local-folder"]') as HTMLButtonElement;
    assert.ok(pickBtn !== null);
    const beforeModalIframeNotifs = pushedNotifs.length;
    pickBtn.click();
    await flush(30);
    const fbEl = modal.element.querySelector('[data-sync-action-feedback="true"]');
    assert.ok(fbEl !== null, 'Le retour d erreur inline doit apparaître directement dans .cami-sync-panel');
    assert.ok((fbEl!.textContent ?? '').includes('cadre intégré'));
    assert.equal(pushedNotifs.length, beforeModalIframeNotifs, 'Pas de toast flottant redondant par-dessus la Modale 1');
    await modal.close('programmatic');

    // 4. Navigateur sans showDirectoryPicker (Android Chrome / Firefox / Safari) en First-Run -> toast clair sans rejet non géré
    const unsupportedWin = { self: {} as unknown, top: {} as unknown };
    unsupportedWin.self = unsupportedWin;
    unsupportedWin.top = unsupportedWin;
    const unsupportedLazy = createLazyShellSyncOptions({
      dataPort: env.client,
      win: unsupportedWin as unknown as Window,
      doc: env.harness.document as unknown as Document,
    });
    const bridgeUnsupported = createShellSyncAndProfileBridge({
      dataPort: env.client,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      progressBus: env.progressBus,
      notificationStack: mockNotifications,
      doc: env.harness.document as unknown as Document,
      win: unsupportedWin as unknown as Window,
      lazyProviders: unsupportedLazy.lazyProviders,
    });
    const firstRunModal = await bridgeUnsupported.openFirstRunRestoreOrSyncModal();
    assert.ok(firstRunModal);
    const localChoiceBtn = firstRunModal.element.querySelector('[data-first-run-choice="local-sync"]') as HTMLButtonElement;
    assert.ok(localChoiceBtn !== null);
    localChoiceBtn.dispatchEvent(new MockEvent('click', { bubbles: true }) as unknown as Event);
    await flush(30);
    assert.ok(
      pushedNotifs.some((n) => n.titleKey === 'sync.saf_unsupported_title'),
      'Le choix First-Run Dossier local/SAF doit afficher une notification explicative claire si non supporté'
    );

    bridge.dispose();
    bridgeAbort.dispose();
    bridgeIframe.dispose();
    bridgeUnsupported.dispose();
  } finally {
    env.cleanup();
  }
});
