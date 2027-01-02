/**
 * @file src/__tests__/syncResilienceAndSafReauth.test.ts
 * @description Tests de couture réels (sans mock intermédiaire) pour Prompt 7 :
 *   - `C5-4` : compaction RPC `sync_compact_journal` purgeant réellement SQLite `sync_journal` après `.pack`.
 *   - `C5-5` : réessai silencieux `401` Google Drive borné à 1 tentative, vrai `If-Match` HTTP (zéro ETag synthétique),
 *     et écriture KV PKCE/session acquittée via `createKvBridgedSqlDriver`.
 *   - `C5-6` : reprise SAF `queryPermission === 'prompt'` (libellé SAF dédié, jamais Google Drive),
 *     ré-autorisation synchrone dans le tick du clic (`G-3`), purge IDB via `disconnectSync` et `fallbackRequired` médias.
 *   - `C5-7` : persistance complète des préférences de profil appareil repris dans `local_device_kv.device_settings`
 *     et `visualBootCache` survivant à `hydrateShellPreferences()`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { JsonObject } from '../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest, DeltaSyncStatus } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import {
  SyncTransportError,
  type SyncTransportAdapter,
  type SyncTransportFileInfo,
  type SyncTransportReadResult,
  type SyncTransportWriteOptions,
  type SyncTransportWriteResult,
} from '../data-engine/deltaSyncTypes.ts';
import { GoogleDriveAuthSession } from '../data-engine/googleDriveAuthSession.ts';
import { createMemoryGdriveKeyBackend } from '../data-engine/googleDriveKeyStore.ts';
import { GoogleDriveSyncTransport } from '../data-engine/googleDriveTransport.ts';
import type { GoogleDriveAuthSessionLike } from '../data-engine/googleDriveTransportHelpers.ts';
import {
  buildWritableOverrideKey,
  PRIMARY_SAF_DIR_HANDLE_KEY,
} from '../data-engine/safLocalHelpers.ts';
import { SafLocalSyncTransport } from '../data-engine/safLocalTransport.ts';
import { i18n } from '../i18n/i18n.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createCrashGuard } from '../kernel/crashGuard.ts';
import { DEVICE_PROFILES_MAP_KEY, type ComfortDevicePrefs } from '../kernel/deviceProfileManager.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createProgressBus } from '../kernel/progressBus.ts';
import { createQueryBus, createUiActionBus } from '../kernel/queryAndUiBus.ts';
import { createDefaultSoloAdminProfile, createUserContext } from '../kernel/userContext.ts';
import { hydrateShellPreferences } from '../renderer/rendererPreferences.ts';
import { executeRpcSyncCycle, type SyncKvDataPort } from '../renderer/shellDeltaSyncRunner.ts';
import { createShellSyncAndProfileBridge } from '../renderer/shellSyncAndProfileBridge.ts';
import { createKvBridgedSqlDriver } from '../renderer/shellSyncTransportsFactory.ts';
import { clearRegisteredViewPlugins, createUniversalRenderer } from '../renderer/universalRenderer.ts';
import { readVisualBootCache } from '../theme/visualBootCache.ts';
import { createGlobalSyncPanel } from '../ui-kit/modalGlobalSyncSection.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import { installDomHarness } from './helpers/domTestHarness.ts';
import { MockSafFs } from './helpers/mockSafFs.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function makeAuthExpiredStatus(code = 'AUTH_EXPIRED'): DeltaSyncStatus {
  return {
    transport: 'google_drive',
    state: 'auth_expired',
    lastSuccessAtMs: null,
    pendingOpsCount: 0,
    needsReconnectDrive: true,
    lastErrorCode: code,
  };
}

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

class InMemorySyncTransport implements SyncTransportAdapter {
  readonly kind = 'local_folder' as const;
  readonly transportId = 'mem:sync-resilience';
  readonly files = new Map<string, Uint8Array>();

  async readFile(path: string): Promise<SyncTransportReadResult | null> {
    const data = this.files.get(path);
    if (!data) return null;
    return { bytes: data.slice(), etag: `mem:${data.byteLength}` };
  }

  async writeFile(
    path: string,
    bytes: Uint8Array,
    _opts?: SyncTransportWriteOptions
  ): Promise<SyncTransportWriteResult> {
    this.files.set(path, bytes.slice());
    return { byteSize: bytes.byteLength, etag: `mem:${bytes.byteLength}` };
  }

  async listFiles(prefix: string): Promise<readonly SyncTransportFileInfo[]> {
    const clean = prefix.replace(/^\/+/, '');
    const out: SyncTransportFileInfo[] = [];
    for (const [p, b] of this.files.entries()) {
      if (!clean || p.startsWith(clean)) {
        out.push({ path: p, byteSize: b.byteLength, etag: `mem:${b.byteLength}` });
      }
    }
    return out;
  }
}

async function createRealWorkerHarness() {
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
  await client.init('sync_resilience_test.sqlite3');
  return {
    driver,
    client,
    dispose: () => {
      terminated = true;
      client.terminate();
      driver.close();
    },
  };
}

function makeRecord(carnetId: string, title: string, nowMs: number): CanonicalRecord {
  return {
    id: generateUuidV7(nowMs),
    ownerCarnetId: carnetId,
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
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
  };
}

function readHeaderValue(headers: HeadersInit | undefined, key: string): string | undefined {
  if (!headers) return undefined;
  if (headers instanceof Headers) return headers.get(key) ?? undefined;
  if (Array.isArray(headers)) {
    const found = headers.find(([k]) => k.toLowerCase() === key.toLowerCase());
    return found?.[1];
  }
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === key.toLowerCase()) return v;
  }
  return undefined;
}

test('C5-5a — Google Drive 401 -> refreshSilently(force:true) -> 200 réussi, puis 401 -> 401 borné à 1 réessai -> AUTH_EXPIRED', async () => {
  // 1. Cas réussi : 401 -> refreshSilently -> 200
  let token = 'tok-expired-1';
  const refreshCalls: Array<{ reason?: string; force?: boolean }> = [];
  const authFailures: number[] = [];
  const seenAuthHeaders: string[] = [];

  const authSessionOk: GoogleDriveAuthSessionLike = {
    getValidAccessToken: async () => token,
    refreshSilently: async (opts) => {
      refreshCalls.push({ reason: opts?.reason, force: opts?.force });
      token = 'tok-fresh-2';
      return true;
    },
    notifyHttpAuthFailure: async (status) => {
      authFailures.push(status);
      return makeAuthExpiredStatus();
    },
  };

  let downloadAttempts = 0;
  const fetchOk: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    seenAuthHeaders.push(readHeaderValue(init?.headers, 'Authorization') ?? '');
    if (url.includes('/files?')) {
      return new Response(
        JSON.stringify({
          files: [{ id: 'file-manifest-1', name: 'manifest.json', size: '11', version: '3' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    downloadAttempts += 1;
    if (downloadAttempts === 1) {
      return new Response(JSON.stringify({ error: { message: 'Invalid Credentials' } }), { status: 401 });
    }
    return new Response('{"ok":true}', {
      status: 200,
      headers: { ETag: '"real-http-etag-1"' },
    });
  };

  const transportOk = new GoogleDriveSyncTransport({
    authSession: authSessionOk,
    rootFolderId: 'root-folder-1',
    fetchImpl: fetchOk,
    baseRetryDelayMs: 0,
  });
  const readRes = await transportOk.readFile('manifest.json');
  assert.ok(readRes !== null);
  assert.equal(decoder.decode(readRes.bytes), '{"ok":true}');
  assert.equal(readRes.etag, '"real-http-etag-1"');
  assert.equal(refreshCalls.length, 1);
  assert.deepEqual(refreshCalls[0], { reason: 'on_demand', force: true });
  assert.equal(authFailures.length, 0);
  assert.equal(seenAuthHeaders[seenAuthHeaders.length - 1], 'Bearer tok-fresh-2');

  // 2. Cas double 401 : strictement borné à 1 réessai silencieux -> AUTH_EXPIRED + notifyHttpAuthFailure
  let failRefreshCount = 0;
  let failNotifyStatus = 0;
  let failHttpCalls = 0;
  const authSessionFail: GoogleDriveAuthSessionLike = {
    getValidAccessToken: async () => (failRefreshCount === 0 ? 'tok-bad-1' : 'tok-bad-2'),
    refreshSilently: async () => {
      failRefreshCount += 1;
      return true;
    },
    notifyHttpAuthFailure: async (status) => {
      failNotifyStatus = status;
      return makeAuthExpiredStatus();
    },
  };
  const fetchAlways401: typeof fetch = async () => {
    failHttpCalls += 1;
    return new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), { status: 401 });
  };

  const transportFail = new GoogleDriveSyncTransport({
    authSession: authSessionFail,
    rootFolderId: 'root-folder-1',
    fetchImpl: fetchAlways401,
    baseRetryDelayMs: 0,
  });
  await assert.rejects(
    () => transportFail.readFile('manifest.json'),
    (err: unknown) => err instanceof SyncTransportError && err.code === 'AUTH_EXPIRED'
  );
  assert.equal(failRefreshCount, 1);
  assert.equal(failHttpCalls, 2);
  assert.equal(failNotifyStatus, 401);
});

test('C5-5b — Google Drive PATCH n’envoie If-Match que sur un vrai ETag HTTP (jamais sur v: / md5: / m: synthétique)', async () => {
  const patchIfMatchValues: Array<string | undefined> = [];
  const authSession: GoogleDriveAuthSessionLike = {
    getValidAccessToken: async () => 'tok-valid',
    notifyHttpAuthFailure: async () => makeAuthExpiredStatus(),
  };
  const fetchSpy: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('/files?')) {
      return new Response(
        JSON.stringify({
          files: [{ id: 'file-1', name: 'manifest.json', size: '12', version: '7', md5Checksum: 'abc' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (init?.method === 'PATCH') {
      patchIfMatchValues.push(readHeaderValue(init.headers, 'If-Match'));
      return new Response(JSON.stringify({ id: 'file-1', name: 'manifest.json', size: '14', version: '8' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: '"http-etag-after-patch"' },
      });
    }
    throw new Error(`Unexpected request: ${init?.method} ${url}`);
  };

  const transport = new GoogleDriveSyncTransport({
    authSession,
    rootFolderId: 'root-folder-1',
    fetchImpl: fetchSpy,
    baseRetryDelayMs: 0,
  });

  await transport.writeFile('manifest.json', encoder.encode('{"step":1}'), { ifMatchEtag: '"v:7"' });
  await transport.writeFile('manifest.json', encoder.encode('{"step":2}'), { ifMatchEtag: 'v:7' });
  await transport.writeFile('manifest.json', encoder.encode('{"step":3}'), { ifMatchEtag: '"md5:abc"' });
  await transport.writeFile('manifest.json', encoder.encode('{"step":4}'), { ifMatchEtag: 'm:2027-01-01T00:00:00Z' });
  await transport.writeFile('manifest.json', encoder.encode('{"step":5}'), { ifMatchEtag: '"real-http-etag-9"' });

  assert.equal(patchIfMatchValues.length, 5);
  assert.equal(patchIfMatchValues[0], undefined);
  assert.equal(patchIfMatchValues[1], undefined);
  assert.equal(patchIfMatchValues[2], undefined);
  assert.equal(patchIfMatchValues[3], undefined);
  assert.equal(patchIfMatchValues[4], '"real-http-etag-9"');
});

test('C5-5c — createKvBridgedSqlDriver acquitte réellement les écritures KV PKCE et session avant navigation/résolution', async () => {
  const store = new Map<string, unknown>();
  const timeline: string[] = [];
  const dataPort: SyncKvDataPort = {
    getDeviceKv: async (key) => (store.has(key) ? (store.get(key) as never) : undefined),
    setDeviceKv: async (key, value) => {
      await new Promise((r) => setTimeout(r, 15));
      if (value === null) store.delete(key);
      else store.set(key, value);
      timeline.push(`kv_written:${key}`);
    },
  };

  const driver = await createKvBridgedSqlDriver(dataPort);
  const session = new GoogleDriveAuthSession({
    driver,
    clientId: 'client-id-test.apps.googleusercontent.com',
    redirectUri: 'http://localhost:3000/',
    keyBackend: createMemoryGdriveKeyBackend(),
    host: {
      navigateToAuthUrl: () => {
        timeline.push('navigate');
      },
      isOnline: () => true,
    },
  });

  try {
    await session.startInteractiveAuth({ responseType: 'code' });
    const pkceIdx = timeline.indexOf('kv_written:gdrive_oauth_pkce_pending');
    const navIdx = timeline.indexOf('navigate');
    assert.ok(pkceIdx >= 0, 'gdrive_oauth_pkce_pending doit être persisté');
    assert.ok(navIdx > pkceIdx, 'navigateToAuthUrl doit attendre l’acquittement KV PKCE');

    await session.applyDirectTokenGrant({
      accessToken: 'ya29.test-token-acquitte',
      expiresInSec: 3600,
    });
    assert.ok(
      timeline.includes('kv_written:gdrive_session_enc'),
      'applyDirectTokenGrant doit acquitter gdrive_session_enc avant de se résoudre'
    );
    assert.ok(store.has('gdrive_session_enc'));
  } finally {
    session.dispose();
  }
});

test('C5-4 — executeRpcSyncCycle appelle sync_compact_journal via RPC et purge réellement SQLite sync_journal après .pack', async () => {
  const env = await createRealWorkerHarness();
  try {
    const now = 1_767_000_000_000;
    const carnet: CanonicalSpace = {
      id: generateUuidV7(now),
      kind: 'carnet',
      name: 'Carnet Compaction',
      templateId: '01-carnet-echeances',
      payload: { toneId: '1', iconId: '1B' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    };
    await env.client.upsertSpace(carnet);
    await env.client.upsertRecord(makeRecord(carnet.id, 'Élément A', now + 10));
    await env.client.upsertRecord(makeRecord(carnet.id, 'Élément B', now + 20));

    const beforeRows = env.driver.query<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM sync_journal');
    assert.ok((beforeRows[0]?.cnt ?? 0) >= 3, 'sync_journal doit contenir les opérations locales avant synchro');

    const adapter = new InMemorySyncTransport();
    const ac = new AbortController();
    const res = await executeRpcSyncCycle({
      dataPort: env.client,
      adapter,
      signal: ac.signal,
      vaultLocked: false,
      nowMs: now + 100,
      compactionMinOps: 1,
      compactionMinBytes: 1,
      allowCompaction: true,
    });

    assert.equal(res.pendingOpsCount, 0);
    assert.ok(adapter.files.has('snapshots/base_active.pack'), 'Le snapshot base_active.pack doit être publié');

    const afterPushed = env.driver.query<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM sync_journal WHERE pushed_mask != 0'
    );
    assert.equal(afterPushed[0]?.cnt, 0, 'sync_compact_journal doit purger les lignes poussées de sync_journal');

    // Vérifier qu'une opération non poussée reste protégée par compactSyncJournal
    await env.client.upsertRecord(makeRecord(carnet.id, 'Élément C non poussé', now + 200));
    await env.client.compactSyncJournal('9999999999999-9999-zzzz');
    const unpushedRows = env.driver.query<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM sync_journal WHERE pushed_mask = 0'
    );
    assert.equal(unpushedRows[0]?.cnt, 1, 'Les opérations non poussées ne doivent jamais être purgées');
  } finally {
    env.dispose();
  }
});

test('C5-6 — Reprise SAF (queryPermission=prompt) : état SAF dédié, ré-autorisation synchrone G-3, purge IDB sur disconnectSync et fallbackRequired médias', async () => {
  const dom = installDomHarness();
  const env = await createRealWorkerHarness();
  try {
    const safFs = new MockSafFs({
      rootName: 'Dossier-Cami-Local',
      permissionState: 'prompt',
      grantPermissionOnRequest: true,
      blockedSubdirs: ['medias'],
    });
    const rootHandle = safFs.getRootHandle();
    await safFs.idbStore.putFsaHandle(PRIMARY_SAF_DIR_HANDLE_KEY, rootHandle);
    const overrideKey = buildWritableOverrideKey(rootHandle, 'manifest.json');
    await safFs.idbStore.putFsaFileHandle(overrideKey, safFs.createExternalFileHandle('manifest.json', '{}'));

    await env.client.upsertSpace({
      id: 'app_global_preferences',
      kind: 'app_global_preferences',
      name: 'Préférences globales',
      templateId: null,
      payload: { syncTransport: 'local_folder' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });

    const userContext = createUserContext({ initialUsers: [createDefaultSoloAdminProfile()] });
    const entitlementGate = createEntitlementGate();
    const commandBus = createCommandBus({ dataPort: env.client, userContext, entitlementGate });
    const queryBus = createQueryBus({ dataPort: env.client });
    const progressBus = createProgressBus();

    // Transport créé avec rootHandle: null -> hydratation depuis IDB
    const safTransport = new SafLocalSyncTransport({
      rootHandle: null,
      idbStore: safFs.idbStore,
      host: safFs.createHostAdapter(),
      writeRetryDelayMs: 0,
    });

    const bridge = createShellSyncAndProfileBridge({
      dataPort: env.client,
      commandBus,
      queryBus,
      progressBus,
      safTransport,
      doc: dom.document as unknown as Document,
      win: dom.window as unknown as Window,
      stack: navigationOverlayStack,
      i18n,
    });

    try {
      await bridge.hydrate();
      const snapPrompt = bridge.getHeaderSnapshot();
      assert.equal(snapPrompt.syncTransport, 'local_folder');
      assert.equal(snapPrompt.needsReauthSaf, true);
      assert.equal(snapPrompt.needsReconnectDrive, false);
      assert.equal(snapPrompt.syncState, 'auth_expired');
      assert.equal(snapPrompt.authState.isAuthenticated, false);
      assert.ok(snapPrompt.authState.label?.includes('Dossier-Cami-Local'));
      assert.ok(!snapPrompt.authState.label?.toLowerCase().includes('google drive'));

      // Modale 1 : bouton dédié SAF + zéro mention Google Drive
      const panel = createGlobalSyncPanel({
        doc: dom.document as unknown as Document,
        t: i18n,
        getSyncConnection: () => bridge.getGlobalSyncConnectionOptions(),
        onActionError: () => {},
      });
      panel.render('local_folder', 'Dossier-Cami-Local');
      const panelText = panel.element.textContent ?? '';
      assert.ok(panelText.includes('Ré-autorisation'), 'La modale doit afficher l’état SAF dédié');
      assert.ok(!panelText.toLowerCase().includes('google drive'), 'La modale SAF ne doit jamais citer Google Drive');
      assert.ok(panel.element.querySelector('[data-sync-action="reauthorize-local-folder"]') !== null);
      panel.dispose();

      // Clic en-tête : requestPermission doit partir SYNCHRONEMENT dans le tick du clic (0 await avant geste G-3)
      assert.equal(safFs.permissionRequests.length, 0);
      bridge.handleHeaderAuthClick();
      assert.deepEqual(
        safFs.permissionRequests,
        ['readwrite'],
        'requestPermission({ mode: readwrite }) doit être appelé synchronement avant tout await'
      );

      // Attendre la fin de la ré-autorisation et du cycle de synchro déclenché
      await new Promise((r) => setTimeout(r, 80));
      const snapReady = bridge.getHeaderSnapshot();
      assert.equal(snapReady.needsReauthSaf, false);
      assert.equal(snapReady.authState.isAuthenticated, true);
      assert.equal(snapReady.syncState, 'idle');

      // Propagation fallbackRequired sur medias/ bloqué
      const mediaRes = await safTransport.writeFile('medias/photo_blocked.webp', new Uint8Array([1, 2, 3]));
      assert.equal(mediaRes.etag, null);
      assert.equal(mediaRes.fallbackRequired, true);

      // disconnectSync purge le handle racine ET les entrées IDB associées
      await bridge.disconnectSync();
      assert.equal(safTransport.getRootHandle(), null);
      assert.equal(await safFs.idbStore.getFsaHandle(PRIMARY_SAF_DIR_HANDLE_KEY), null);
      assert.deepEqual(await safFs.idbStore.listFileKeys(), []);
      const snapAfterDisconnect = bridge.getHeaderSnapshot();
      assert.equal(snapAfterDisconnect.syncTransport, 'none');
      assert.equal(snapAfterDisconnect.needsReauthSaf, false);
      assert.equal(snapAfterDisconnect.hasLocalFolderHandle, false);
    } finally {
      bridge.dispose();
    }
  } finally {
    env.dispose();
    dom.cleanup();
  }
});

test('C5-7 — Reprise d’un profil appareil persiste tous les champs dans local_device_kv.device_settings et visualBootCache et survit à hydrateShellPreferences()', async () => {
  const dom = installDomHarness();
  const env = await createRealWorkerHarness();
  clearRegisteredViewPlugins();
  try {
    const rootEl = dom.document.createElement('div');
    dom.document.body.appendChild(rootEl);

    const userContext = createUserContext({ initialUsers: [createDefaultSoloAdminProfile()] });
    const entitlementGate = createEntitlementGate();
    const commandBus = createCommandBus({ dataPort: env.client, userContext, entitlementGate });
    const queryBus = createQueryBus({ dataPort: env.client });
    const uiActionBus = createUiActionBus();
    const progressBus = createProgressBus();
    const crashGuard = createCrashGuard();

    const remoteProfileId = generateUuidV7(1_767_000_000_500);
    const remoteComfortPrefs: ComfortDevicePrefs = {
      density: 'compact',
      zoomPrefs: { dataScalePct: 120, uiScalePct: 115, pinchEnabled: false },
      buttonLabelMode: 'icon_only',
      showUnsecuredBadge: false,
      calendarMonthPrefs: { heightMode: 'weighted_month', maxItemsPerCell: 6 },
      mapProvider: 'apple',
      interactiveEntitiesHeuristicEnabled: false,
    };

    const profilesMap: JsonObject = {
      [remoteProfileId]: {
        deviceProfileId: remoteProfileId,
        deviceName: 'Tablette Salon',
        shortCode: 'AB23',
        prefs: remoteComfortPrefs as unknown as JsonObject,
        updatedAtMs: 1_767_000_000_500,
      },
    };

    await env.client.upsertSpace({
      id: 'app_global_preferences',
      kind: 'app_global_preferences',
      name: 'Préférences globales',
      templateId: null,
      payload: {
        theme: 'forest',
        [DEVICE_PROFILES_MAP_KEY]: profilesMap,
      },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });

    const renderer = createUniversalRenderer({
      dataPort: env.client,
      commandBus,
      queryBus,
      uiActionBus,
      progressBus,
      userContext,
      entitlementGate,
      crashGuard,
      doc: dom.document as unknown as Document,
      win: dom.window as unknown as Window,
      stack: navigationOverlayStack,
      i18n,
    });

    try {
      await renderer.mount(rootEl as unknown as HTMLElement);
      const syncBridge = renderer.getSyncBridge();
      const modalsBridge = renderer.getBridge();
      assert.ok(syncBridge !== null && modalsBridge !== null);

      const modalOpts = await syncBridge.loadDeviceProfilesModalOptions();
      await modalOpts.onResumeProfile?.(remoteProfileId);

      // 1. Vérification immédiate dans local_device_kv.device_settings et visualBootCache
      const persisted = await modalsBridge.readDeviceSettings();
      assert.equal(persisted.density, 'compact');
      assert.deepEqual(persisted.zoomPrefs, { dataScalePct: 120, uiScalePct: 115, pinchEnabled: false });
      assert.equal(persisted.buttonLabelMode, 'icon_only');
      assert.equal(persisted.showUnsecuredBadge, false);
      assert.deepEqual(persisted.calendarMonthPrefs, { heightMode: 'weighted_month', maxItemsPerCell: 6 });
      assert.equal(persisted.mapProvider, 'apple');
      assert.equal(persisted.interactiveEntitiesHeuristicEnabled, false);

      const bootCache = readVisualBootCache();
      assert.equal(bootCache.density, 'compact');
      assert.equal(bootCache.theme, 'forest');

      // 2. Simulation de rechargement complet via hydrateShellPreferences()
      const hydrated = await hydrateShellPreferences({
        doc: dom.document as unknown as Document,
        bridge: modalsBridge,
        dataPort: env.client,
        queryBus,
        userContext,
        entitlementGate,
        menuDrawer: null,
        isDisposed: () => false,
      });
      assert.ok(hydrated !== null);
      assert.deepEqual(hydrated.zoomPrefs, { dataScalePct: 120, uiScalePct: 115, pinchEnabled: false });
      assert.equal(dom.document.documentElement.getAttribute('data-density'), 'compact');
      const afterReload = await modalsBridge.readDeviceSettings();
      assert.equal(afterReload.buttonLabelMode, 'icon_only');
      assert.equal(afterReload.showUnsecuredBadge, false);
      assert.deepEqual(afterReload.calendarMonthPrefs, { heightMode: 'weighted_month', maxItemsPerCell: 6 });
      assert.equal(afterReload.mapProvider, 'apple');
      assert.equal(afterReload.interactiveEntitiesHeuristicEnabled, false);
    } finally {
      renderer.unmount();
    }
  } finally {
    clearRegisteredViewPlugins();
    env.dispose();
    dom.cleanup();
  }
});
