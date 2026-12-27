/**
 * @file src/__tests__/googleDriveAndProfiles.test.ts
 * @description Tests E2E de couture complète du lot `4.1d` (`4.1d.9`) :
 *   `node:sqlite` + `DataWorker` RPC (`createDataWorkerController`/`Client`)
 *   + `GoogleDriveAuthSession` (`AES-GCM-256` `CryptoKey` non-extractable `IndexedDB`)
 *   + `GoogleDriveSyncTransport` (serveur HTTP REST v3 simulé fidèle)
 *   + `DeviceProfileManager` (`Solution 2`) + `UniversalRenderer` + `NotificationStack`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerMessage, DataWorkerRequest, DataWorkerResponse } from '../contracts/workers.ts';
import { generateUuidV7, isValidUuidV7 } from '../compute/uuidv7.ts';
import { bytesToUtf8, nativeZipCodec, utf8ToBytes } from '../compute/zipEngine.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type DataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import {
  createIndexedDbGdriveKeyBackend,
  GDRIVE_DEFAULT_AES_KEY_ID,
  GDRIVE_SESSION_KV_KEY,
} from '../data-engine/googleDriveKeyStore.ts';
import {
  GOOGLE_DRIVE_OAUTH_SCOPE,
  GoogleDriveAuthSession,
  type OAuthHostAdapter,
} from '../data-engine/googleDriveAuthSession.ts';
import {
  createGoogleDriveSyncTransport,
  GDRIVE_FOLDER_MIME_TYPE,
} from '../data-engine/googleDriveTransport.ts';
import type { SyncTransportAdapter } from '../data-engine/deltaSyncTypes.ts';
import { DEFAULT_CONFLICT_SEPARATOR } from '../data-engine/hlcFieldMerger.ts';
import { getRecordById } from '../data-engine/recordsRepository.ts';
import { getDeviceKv, listSpacesByKind } from '../data-engine/spacesRepository.ts';
import { createDataDictionary } from '../i18n/dataDictionary.ts';
import { i18n } from '../i18n/i18n.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createCrashGuard } from '../kernel/crashGuard.ts';
import {
  ACTIVE_DEVICE_PROFILE_KV_KEY,
  createDeviceProfileManager,
  isValidShortCode,
  SYNC_DEVICE_ID_KV_KEY,
  type ComfortDevicePrefs,
} from '../kernel/deviceProfileManager.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createProgressBus } from '../kernel/progressBus.ts';
import { createQueryBus, createUiActionBus } from '../kernel/queryAndUiBus.ts';
import { createUserContext } from '../kernel/userContext.ts';
import type { ShellModalsDataPort } from '../renderer/shellModalsBridge.ts';
import type { SyncGoogleDriveAuthAdapter } from '../renderer/shellSyncAndProfileBridge.ts';
import { createLazyShellSyncOptions } from '../renderer/shellSyncTransportsFactory.ts';
import {
  clearRegisteredBriquePlugins,
  clearRegisteredViewPlugins,
  createUniversalRenderer,
  registerBriquePlugin,
  registerViewPlugin,
  type UniversalRendererController,
} from '../renderer/universalRenderer.ts';
import { navigationOverlayStack } from '../ui-kit/modalStack.ts';
import { installDomHarness, MockEvent, type DomHarnessInstance, type MockElement } from './helpers/domTestHarness.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function clearOverlayStack(): void {
  for (let i = 0; i < 32; i += 1) {
    const top = navigationOverlayStack.getTop();
    if (!top) break;
    if (!navigationOverlayStack.pop(top.id, 'programmatic')) break;
  }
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

const BASE_MS = 1_766_500_000_000;
const SECRET_ACCESS_TOKEN = 'ya29.e2e_secret_access_token_xyz_9876';
const SECRET_REFRESH_TOKEN = '1//0g_e2e_secret_refresh_token_xyz_5432';
const RECONNECT_ACCESS_TOKEN = 'ya29.e2e_reconnected_token_ok_2222';

function createMockIdbFactory(): IDBFactory {
  const dbs = new Map<string, Map<IDBValidKey, unknown>>();
  return {
    open(dbName: string): IDBOpenDBRequest {
      if (!dbs.has(dbName)) dbs.set(dbName, new Map());
      const store = dbs.get(dbName)!;
      const openReq = {
        result: null as unknown as IDBDatabase,
        error: null,
        onupgradeneeded: null as (() => void) | null,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onblocked: null as (() => void) | null,
      };
      const dbMock = {
        objectStoreNames: { contains: () => true },
        createObjectStore: () => ({}),
        close: () => {},
        transaction: () => {
          const tx = {
            error: null,
            oncomplete: null as (() => void) | null,
            onerror: null as (() => void) | null,
            onabort: null as (() => void) | null,
            objectStore: () => ({
              get(k: IDBValidKey) {
                const req = { result: store.get(k), error: null, onerror: null, onsuccess: null };
                queueMicrotask(() => tx.oncomplete?.());
                return req;
              },
              put(v: unknown, k: IDBValidKey) {
                store.set(k, v);
                const req = { result: k, error: null, onerror: null, onsuccess: null };
                queueMicrotask(() => tx.oncomplete?.());
                return req;
              },
              delete(k: IDBValidKey) {
                store.delete(k);
                const req = { result: undefined, error: null, onerror: null, onsuccess: null };
                queueMicrotask(() => tx.oncomplete?.());
                return req;
              },
            }),
          };
          return tx;
        },
      };
      openReq.result = dbMock as unknown as IDBDatabase;
      queueMicrotask(() => {
        openReq.onupgradeneeded?.();
        openReq.onsuccess?.();
      });
      return openReq as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;
}

interface FakeDriveNode {
  id: string;
  name: string;
  parentId: string;
  mimeType: string;
  bytes: Uint8Array;
  etag: string;
  version: number;
  modifiedTime: string;
}

function findSubarray(haystack: Uint8Array, needle: Uint8Array, fromIndex: number): number {
  for (let i = fromIndex; i <= haystack.length - needle.length; i += 1) {
    let ok = true;
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) {
        ok = false;
        break;
      }
    }
    if (ok) return i;
  }
  return -1;
}

function createFakeDriveHttpServer() {
  let seq = 0;
  let forcedAuthStatus: 401 | 403 | null = null;
  let expectedBearer: string | null = null;
  const nodes = new Map<string, FakeDriveNode>();
  const authHeaders: string[] = [];

  const toMeta = (n: FakeDriveNode) => ({
    id: n.id,
    name: n.name,
    size: String(n.bytes.byteLength),
    modifiedTime: n.modifiedTime,
    version: String(n.version),
  });

  const findByQuery = (q: string): FakeDriveNode[] => {
    const parentMatch = /'([^']+)' in parents/.exec(q);
    const parentId = parentMatch ? parentMatch[1] : null;
    const nameMatch = /name = '([^']+)'/.exec(q);
    const name = nameMatch ? nameMatch[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\') : null;
    const onlyFolder = q.includes(`mimeType = '${GDRIVE_FOLDER_MIME_TYPE}'`);
    const excludeFolder = q.includes(`mimeType != '${GDRIVE_FOLDER_MIME_TYPE}'`);
    const out: FakeDriveNode[] = [];
    for (const node of nodes.values()) {
      if (parentId && node.parentId !== parentId) continue;
      if (name && node.name !== name) continue;
      if (onlyFolder && node.mimeType !== GDRIVE_FOLDER_MIME_TYPE) continue;
      if (excludeFolder && node.mimeType === GDRIVE_FOLDER_MIME_TYPE) continue;
      out.push(node);
    }
    return out;
  };

  const parseMultipart = (rawBytes: Uint8Array, contentType: string) => {
    const bm = /boundary=([^\s;]+)/.exec(contentType);
    if (!bm) throw new Error('Boundary multipart absent');
    const boundary = `--${bm[1]}`;
    const rawStr = bytesToUtf8(rawBytes);
    const first = rawStr.indexOf(boundary);
    const second = rawStr.indexOf(boundary, first + boundary.length);
    const part1 = rawStr.slice(first + boundary.length, second);
    const meta = JSON.parse(part1.slice(part1.indexOf('\r\n\r\n') + 4).trim()) as {
      name: string;
      parents?: string[];
    };
    const marker = utf8ToBytes(`\r\n${boundary}\r\n`);
    const sepIdx = findSubarray(rawBytes, marker, 0);
    const bodyStart = findSubarray(rawBytes, utf8ToBytes('\r\n\r\n'), sepIdx + marker.byteLength) + 4;
    const bodyEnd = findSubarray(rawBytes, utf8ToBytes(`\r\n${boundary}--`), bodyStart);
    return { meta, body: rawBytes.slice(bodyStart, bodyEnd) };
  };

  const fetchImpl: typeof fetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    const auth = headers.get('Authorization') ?? '';
    authHeaders.push(auth);

    if (forcedAuthStatus !== null) {
      const code = forcedAuthStatus;
      forcedAuthStatus = null;
      return new Response('Auth Failure', { status: code });
    }
    if (expectedBearer && auth !== `Bearer ${expectedBearer}`) {
      return new Response('Unauthorized', { status: 401 });
    }

    const url = new URL(urlStr);
    if (method === 'GET' && url.pathname.endsWith('/drive/v3/files')) {
      const matched = findByQuery(url.searchParams.get('q') ?? '');
      return new Response(JSON.stringify({ files: matched.map(toMeta) }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    const getMatch = /\/drive\/v3\/files\/([^/?]+)$/.exec(url.pathname);
    if (method === 'GET' && getMatch && url.searchParams.get('alt') === 'media') {
      const node = nodes.get(decodeURIComponent(getMatch[1]));
      if (!node) return new Response('Not Found', { status: 404 });
      return new Response(new Uint8Array(node.bytes), {
        status: 200,
        headers: { 'Content-Type': node.mimeType, ETag: node.etag },
      });
    }
    if (method === 'POST' && url.pathname.endsWith('/drive/v3/files') && !url.pathname.includes('/upload/')) {
      const payload = JSON.parse(String(init?.body ?? '{}')) as {
        name: string;
        mimeType: string;
        parents?: string[];
      };
      seq += 1;
      const node: FakeDriveNode = {
        id: `folder_${seq}`,
        name: payload.name,
        parentId: payload.parents?.[0] ?? 'root',
        mimeType: payload.mimeType,
        bytes: new Uint8Array(0),
        etag: `"etag-f-${seq}"`,
        version: 1,
        modifiedTime: '2026-12-27T10:00:00.000Z',
      };
      nodes.set(node.id, node);
      return new Response(JSON.stringify({ id: node.id, name: node.name }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (method === 'POST' && url.pathname.endsWith('/upload/drive/v3/files')) {
      const { meta, body } = parseMultipart(
        new Uint8Array(init?.body as ArrayBuffer),
        headers.get('Content-Type') ?? ''
      );
      seq += 1;
      const id = `file_${seq}`;
      const node: FakeDriveNode = {
        id,
        name: meta.name,
        parentId: meta.parents?.[0] ?? 'root',
        mimeType: 'application/octet-stream',
        bytes: body,
        etag: `"etag-${id}-v1"`,
        version: 1,
        modifiedTime: '2026-12-27T10:00:00.000Z',
      };
      nodes.set(id, node);
      return new Response(JSON.stringify(toMeta(node)), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: node.etag },
      });
    }
    const patchMatch = /\/upload\/drive\/v3\/files\/([^/?]+)$/.exec(url.pathname);
    if (method === 'PATCH' && patchMatch) {
      const node = nodes.get(decodeURIComponent(patchMatch[1]));
      if (!node) return new Response('Not Found', { status: 404 });
      const ifMatch = headers.get('If-Match');
      if (ifMatch && ifMatch !== node.etag) return new Response('Precondition Failed', { status: 412 });
      node.bytes = new Uint8Array(init?.body as ArrayBuffer);
      node.version += 1;
      node.etag = `"etag-${node.id}-v${node.version}"`;
      return new Response(JSON.stringify(toMeta(node)), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ETag: node.etag },
      });
    }
    const delMatch = /\/drive\/v3\/files\/([^/?]+)$/.exec(url.pathname);
    if (method === 'DELETE' && delMatch) {
      nodes.delete(decodeURIComponent(delMatch[1]));
      return new Response(null, { status: 204 });
    }
    return new Response(`Unhandled ${method} ${urlStr}`, { status: 500 });
  };

  return {
    fetchImpl,
    authHeaders,
    setNextAuthFailure: (code: 401 | 403 | null) => {
      forcedAuthStatus = code;
    },
    setExpectedBearer: (token: string | null) => {
      expectedBearer = token;
    },
    hasFileName: (name: string) => [...nodes.values()].some((n) => n.name === name),
  };
}

function withInteractiveReconnectOverride(
  session: GoogleDriveAuthSession,
  onInteractiveReconnect: () => Promise<void>
): SyncGoogleDriveAuthAdapter {
  return {
    getSnapshot: () => session.getSnapshot(),
    subscribe: (listener) => session.subscribe(() => listener()),
    getValidAccessToken: (signal) => session.getValidAccessToken(signal),
    notifyHttpAuthFailure: (status, code) => session.notifyHttpAuthFailure(status, code),
    restoreSession: () => session.restoreSession(),
    refreshSilently: (o) => session.refreshSilently(o),
    startInteractiveAuth: async () => {
      await onInteractiveReconnect();
    },
    signOutAndRevokeBestEffort: (signal) => session.signOutAndRevokeBestEffort(signal),
    dispose: () => session.dispose(),
  };
}

async function waitUntil(pred: () => boolean, label: string, timeoutMs = 4000): Promise<void> {
  const start = Date.now();
  while (!pred()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`waitUntil dépassé (${timeoutMs} ms) : ${label}`);
    }
    await new Promise((r) => setTimeout(r, 10));
  }
}

interface E2EDeviceEnv {
  readonly driver: NodeSqliteTestDriver;
  readonly client: DataWorkerClient;
  readonly dataPort: ShellModalsDataPort;
  readonly commandBus: ReturnType<typeof createCommandBus>;
  readonly queryBus: ReturnType<typeof createQueryBus>;
  readonly uiActionBus: ReturnType<typeof createUiActionBus>;
  readonly progressBus: ReturnType<typeof createProgressBus>;
  readonly userContext: ReturnType<typeof createUserContext>;
  readonly entitlementGate: ReturnType<typeof createEntitlementGate>;
  readonly crashGuard: ReturnType<typeof createCrashGuard>;
  readonly authSession: GoogleDriveAuthSession;
  readonly keyBackend: ReturnType<typeof createIndexedDbGdriveKeyBackend>;
  readonly transport: ReturnType<typeof createGoogleDriveSyncTransport>;
  readonly harness: DomHarnessInstance;
  readonly root: MockElement;
  readonly now: () => number;
  readonly advance: (ms: number) => number;
  readonly close: () => void;
}

async function createE2EDeviceEnv(opts: {
  readonly server: ReturnType<typeof createFakeDriveHttpServer>;
  readonly startMs?: number;
  readonly authHost?: OAuthHostAdapter;
  readonly initialToken?: string;
  readonly refreshToken?: string;
  readonly accountEmail?: string;
}): Promise<E2EDeviceEnv> {
  let nowMs = opts.startMs ?? BASE_MS;
  const driver = createNodeSqliteTestDriver(':memory:');
  const harness = installDomHarness({ url: 'https://cami.example.org/' });
  const root = harness.document.createElement('div');
  root.id = 'cami-root';
  harness.document.body.appendChild(root);

  let closed = false;
  let onMsg: ((ev: { readonly data: unknown }) => void) | null = null;
  const controller = createDataWorkerController({
    openDriver: async () => toWorkerDriver(driver),
    zipCodec: nativeZipCodec,
    appVersion: '2.0.0.0',
    now: () => nowMs,
    postMessage: (msg: DataWorkerMessage) => {
      if (!closed) queueMicrotask(() => onMsg?.({ data: msg }));
    },
  });
  const port: WorkerPortLike = {
    get onmessage() { return onMsg; },
    set onmessage(fn) { onMsg = fn; },
    onerror: null,
    onmessageerror: null,
    postMessage(raw) {
      if (closed) return;
      const req = raw as DataWorkerRequest;
      void controller.handleRequest(req).then((res: DataWorkerResponse) => {
        if (!closed) queueMicrotask(() => onMsg?.({ data: res }));
      });
    },
    terminate() {
      closed = true;
      onMsg = null;
    },
  };

  const client = createDataWorkerClient({ workerFactory: () => port });
  await client.init(':memory:', { appVersion: '2.0.0.0' });

  const idbFactory = createMockIdbFactory();
  const keyBackend = createIndexedDbGdriveKeyBackend({ indexedDb: idbFactory });
  const authSession = new GoogleDriveAuthSession({
    driver,
    keyBackend,
    clientId: 'e2e-public-client.apps.googleusercontent.com',
    redirectUri: 'https://cami.example.org/oauth/callback',
    host: opts.authHost,
    now: () => nowMs,
  });

  if (opts.initialToken) {
    await authSession.applyDirectTokenGrant({
      accessToken: opts.initialToken,
      refreshToken: opts.refreshToken,
      expiresInSec: 3600,
      accountEmail: opts.accountEmail ?? 'e2e@example.org',
    });
  }

  const transport = createGoogleDriveSyncTransport({
    authSession,
    fetchImpl: opts.server.fetchImpl,
    now: () => nowMs,
    maxRetries: 1,
    baseRetryDelayMs: 0,
    maxRetryDelayMs: 0,
  });

  const dataPort: ShellModalsDataPort = {
    getDeviceKv: (k) => client.getDeviceKv(k),
    setDeviceKv: (k, v) => client.setDeviceKv(k, v),
    exportBackupZip: (p) => client.exportBackupZip(p),
    importBackupZip: (p) => client.importBackupZip(p),
    restorePreMigrationBackup: (v) => client.restorePreMigrationBackup(v),
    getDiagnosticReport: (info) => client.getDiagnosticReport(info),
    pullPendingSyncOps: (p) => client.pullPendingSyncOps(p),
    markSyncOpsPushed: (ids, bit) => client.markSyncOpsPushed(ids, bit),
    applyRemoteSyncOps: (p) => client.applyRemoteSyncOps(p),
    exportDeltaPack: (p) => client.exportDeltaPack(p),
    importDeltaPack: (p) => client.importDeltaPack(p),
    getSyncState: (tid) => client.getSyncState(tid),
  };

  const progressBus = createProgressBus();
  const entitlementGate = createEntitlementGate();
  const userContext = createUserContext();
  const commandBus = createCommandBus({ dataPort: client, userContext, entitlementGate });
  const queryBus = createQueryBus({ dataPort: client, dataDictionary: createDataDictionary(i18n) });
  const uiActionBus = createUiActionBus();
  const crashGuard = createCrashGuard({
    doc: harness.document as unknown as Document,
    win: harness.window as unknown as Window,
  });

  return {
    driver,
    client,
    dataPort,
    commandBus,
    queryBus,
    uiActionBus,
    progressBus,
    userContext,
    entitlementGate,
    crashGuard,
    authSession,
    keyBackend,
    transport,
    harness,
    root,
    now: () => nowMs,
    advance: (ms) => {
      nowMs += ms;
      return nowMs;
    },
    close() {
      closed = true;
      authSession.dispose();
      crashGuard.dispose();
      progressBus.dispose();
      client.terminate();
      driver.close();
      harness.cleanup();
    },
  };
}

function registerMinimalListView(): void {
  registerViewPlugin('list', async () => {
    let wrap: HTMLElement | null = null;
    const renderItems = (host: HTMLElement, records: readonly CanonicalRecord[]) => {
      const doc = host.ownerDocument ?? document;
      if (!wrap) {
        wrap = doc.createElement('div');
        wrap.setAttribute('data-view-plugin', 'list');
        host.appendChild(wrap);
      }
      wrap.replaceChildren();
      for (const r of records) {
        const row = doc.createElement('div');
        row.setAttribute('data-record-id', r.id);
        row.textContent = r.title;
        wrap.appendChild(row);
      }
    };
    return {
      id: 'list',
      labelKey: 'view.list',
      iconId: '1B',
      mount(ctx) {
        renderItems(ctx.container, ctx.records ?? []);
      },
      update(nextCtx) {
        renderItems(nextCtx.container, nextCtx.records ?? []);
      },
      unmount() {
        wrap?.remove();
        wrap = null;
      },
    };
  });
}

function makeCarnet(id: UUIDv7, name: string, _nowMs: number): CanonicalSpace {
  return {
    id,
    kind: 'carnet',
    name,
    templateId: null,
    payload: { tone: '1', activeViews: ['list'], activeBriques: [] },
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
  };
}

function makeRecord(ownerCarnetId: UUIDv7, id: UUIDv7, title: string, nowMs: number, notes?: string): CanonicalRecord {
  return {
    id,
    ownerCarnetId,
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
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
    facets: notes ? { core: { notes } } : {},
    fieldHlc: {},
    hlcUpdated: '',
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
  };
}

// ---------------------------------------------------------------------------
// 1. Chiffrement / déchiffrement gdrive_session_enc (CryptoKey non-extractable, zéro localStorage)
// ---------------------------------------------------------------------------
test('E2E 1 — gdrive_session_enc chiffré/déchiffré avec CryptoKey non-extractable IndexedDB et zéro localStorage', async () => {
  const server = createFakeDriveHttpServer();
  const env = await createE2EDeviceEnv({ server });
  const origLs = (globalThis as Record<string, unknown>).localStorage;
  let lsHits = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: new Proxy({}, {
      get() {
        lsHits += 1;
        throw new Error('localStorage interdit dans GoogleDriveAuthSession.');
      },
    }),
  });

  try {
    await env.authSession.applyDirectTokenGrant({
      accessToken: SECRET_ACCESS_TOKEN,
      refreshToken: SECRET_REFRESH_TOKEN,
      expiresInSec: 3600,
      accountEmail: 'alice@example.org',
    });

    // Vérifier CryptoKey non-extractable dans IndexedDB
    const storedKey = await env.keyBackend.getKey(GDRIVE_DEFAULT_AES_KEY_ID);
    assert.ok(storedKey, 'La clé AES-GCM doit être stockée dans IndexedDB');
    assert.equal(storedKey.extractable, false, 'La clé AES-GCM doit être non-extractable');
    await assert.rejects(() => globalThis.crypto.subtle.exportKey('raw', storedKey));

    // Vérifier enveloppe chiffrée en local_device_kv sans jeton en clair
    const rawEnc = getDeviceKv<Record<string, unknown>>(env.driver, GDRIVE_SESSION_KV_KEY);
    assert.ok(rawEnc);
    assert.equal(rawEnc.v, 2);
    assert.equal(rawEnc.alg, 'AES-GCM');
    assert.equal(JSON.stringify(rawEnc).includes(SECRET_ACCESS_TOKEN), false);
    assert.equal(JSON.stringify(rawEnc).includes(SECRET_REFRESH_TOKEN), false);

    // Rechargement dans une nouvelle instance GoogleDriveAuthSession sur la même base + même IndexedDB
    const reloaded = new GoogleDriveAuthSession({
      driver: env.driver,
      keyBackend: env.keyBackend,
      clientId: 'e2e-public-client.apps.googleusercontent.com',
      redirectUri: 'https://cami.example.org/oauth/callback',
      now: env.now,
    });
    try {
      const snap = await reloaded.restoreSession();
      assert.equal(snap.connected, true);
      assert.equal(snap.accountEmail, 'alice@example.org');
      assert.equal(await reloaded.getValidAccessToken(), SECRET_ACCESS_TOKEN);
    } finally {
      reloaded.dispose();
    }

    assert.equal(lsHits, 0, 'Zéro accès localStorage pendant le chiffrement/déchiffrement de session');
  } finally {
    if (origLs === undefined) delete (globalThis as Record<string, unknown>).localStorage;
    else Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: origLs });
    env.close();
  }
});

// ---------------------------------------------------------------------------
// 2. Dégradation douce sur 401/403 : bascule locale, Reconnecter Drive, reprise propre
// ---------------------------------------------------------------------------
test('E2E 2 — Dégradation douce 401/403 : bascule locale sans perte, Reconnecter Drive et reprise propre', async () => {
  const server = createFakeDriveHttpServer();
  const env = await createE2EDeviceEnv({
    server,
    initialToken: SECRET_ACCESS_TOKEN,
    refreshToken: SECRET_REFRESH_TOKEN,
    accountEmail: 'claire@example.org',
  });
  let renderer: UniversalRendererController | null = null;
  registerMinimalListView();

  try {
    const carnetId = generateUuidV7(BASE_MS + 1);
    const recId = generateUuidV7(BASE_MS + 2);
    await env.client.upsertSpace(makeCarnet(carnetId, 'Carnet Résilient', BASE_MS));
    await env.client.upsertSpace({
      id: 'app_global_preferences',
      kind: 'app_global_preferences',
      name: 'App Global Preferences',
      templateId: null,
      payload: { syncTransport: 'google_drive' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    await env.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: carnetId,
      record: makeRecord(carnetId, recId, 'Fiche locale intouchable', BASE_MS),
    });

    const authAdapter = withInteractiveReconnectOverride(env.authSession, async () => {
      await env.authSession.applyDirectTokenGrant({
        accessToken: RECONNECT_ACCESS_TOKEN,
        refreshToken: SECRET_REFRESH_TOKEN,
        expiresInSec: 3600,
        accountEmail: 'claire@example.org',
      });
    });

    renderer = createUniversalRenderer({
      dataPort: env.dataPort,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      uiActionBus: env.uiActionBus,
      progressBus: env.progressBus,
      userContext: env.userContext,
      entitlementGate: env.entitlementGate,
      crashGuard: env.crashGuard,
      syncOptions: {
        gdriveAuthSession: authAdapter,
        gdriveTransport: env.transport,
        initialTransport: 'google_drive',
      },
      doc: env.harness.document as unknown as Document,
      win: env.harness.window as unknown as Window,
      now: env.now,
    });
    await renderer.mount(env.root as unknown as HTMLElement);

    for (const status of [401, 403] as const) {
      server.setNextAuthFailure(status);
      const ok = await renderer.getSyncBridge()!.runSyncNow({ manual: true });
      assert.equal(ok, false);

      // Bascule douce sans perte locale
      const snap = renderer.getSyncBridge()!.getHeaderSnapshot();
      assert.equal(snap.syncState, 'auth_expired');
      assert.equal(snap.needsReconnectDrive, true);
      assert.equal(getRecordById(env.driver, recId)?.title, 'Fiche locale intouchable');

      // Bouton Reconnecter Drive visible dans l'en-tête découplé
      const reconnectBtn = env.root.querySelector('[data-action="reconnect-drive"]') as HTMLElement | null;
      assert.ok(reconnectBtn !== null, `Le bouton Reconnecter Drive doit apparaître après HTTP ${status}`);
      assert.equal(env.root.querySelector('#header-sync-badge')?.getAttribute('data-sync-state'), 'auth_expired');

      // Reprise propre après reconnexion
      server.setExpectedBearer(RECONNECT_ACCESS_TOKEN);
      reconnectBtn.click();
      await waitUntil(
        () => renderer!.getSyncBridge()!.getHeaderSnapshot().syncState === 'idle',
        `reprise synchro après ${status}`
      );
      assert.equal(renderer.getSyncBridge()!.getHeaderSnapshot().needsReconnectDrive, false);
      assert.equal(env.root.querySelector('[data-action="reconnect-drive"]'), null);
      assert.equal(getRecordById(env.driver, recId)?.title, 'Fiche locale intouchable');
      assert.equal((await env.client.getSyncState('google_drive')).pendingOpsCount, 0);
    }
  } finally {
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    clearRegisteredBriquePlugins();
    env.close();
  }
});

// ---------------------------------------------------------------------------
// 3. OPFS vierge -> 1re synchro -> openDeviceProfileRecoveryModal (Reprendre vs Copier)
// ---------------------------------------------------------------------------
test('E2E 3 — OPFS vierge -> 1re synchro -> reprise profils Solution 2 (Reprendre vs Copier, sync_device_id distincts)', async () => {
  const server = createFakeDriveHttpServer();
  const devA = await createE2EDeviceEnv({
    server,
    startMs: BASE_MS,
    initialToken: SECRET_ACCESS_TOKEN,
    accountEmail: 'sync@example.org',
  });
  const devB = await createE2EDeviceEnv({
    server,
    startMs: BASE_MS + 10_000,
    initialToken: SECRET_ACCESS_TOKEN,
    accountEmail: 'sync@example.org',
  });
  const devC = await createE2EDeviceEnv({
    server,
    startMs: BASE_MS + 20_000,
    initialToken: SECRET_ACCESS_TOKEN,
    accountEmail: 'sync@example.org',
  });
  let rendererB: UniversalRendererController | null = null;
  let rendererC: UniversalRendererController | null = null;
  registerMinimalListView();

  try {
    // 1) Appareil A crée un Carnet + son profil de confort Solution 2 et pousse sur Drive
    const mgrA = createDeviceProfileManager({
      commandBus: devA.commandBus,
      queryBus: devA.queryBus,
      getDeviceKv: (k) => devA.client.getDeviceKv(k),
      setDeviceKv: (k, v) => devA.client.setDeviceKv(k, v),
      now: devA.now,
    });
    const profA = await mgrA.ensureActiveDeviceProfile('Bureau Principal', {
      density: 'comfort',
      zoomPrefs: { dataScalePct: 120, uiScalePct: 105, pinchEnabled: true },
    });
    const carnetId = generateUuidV7(BASE_MS + 1);
    await devA.client.upsertSpace(makeCarnet(carnetId, 'Carnet Multi-Appareils', BASE_MS));
    await devA.client.upsertSpace({
      id: 'app_global_preferences',
      kind: 'app_global_preferences',
      name: 'App Global Preferences',
      templateId: null,
      payload: { syncTransport: 'google_drive' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });

    const rendererA = createUniversalRenderer({
      dataPort: devA.dataPort,
      commandBus: devA.commandBus,
      queryBus: devA.queryBus,
      uiActionBus: devA.uiActionBus,
      progressBus: devA.progressBus,
      userContext: devA.userContext,
      entitlementGate: devA.entitlementGate,
      crashGuard: devA.crashGuard,
      syncOptions: { gdriveAuthSession: devA.authSession, gdriveTransport: devA.transport, initialTransport: 'google_drive' },
      doc: devA.harness.document as unknown as Document,
      win: devA.harness.window as unknown as Window,
      now: devA.now,
    });
    await rendererA.mount(devA.root as unknown as HTMLElement);
    await rendererA.getSyncBridge()!.runSyncNow({ manual: true });
    rendererA.unmount();

    // 2) Appareil B (OPFS vierge) : 1re synchro -> modale reprise -> "Reprendre"
    assert.equal(await devB.client.getDeviceKv(ACTIVE_DEVICE_PROFILE_KV_KEY), undefined);
    const appliedComfortB: unknown[] = [];
    rendererB = createUniversalRenderer({
      dataPort: devB.dataPort,
      commandBus: devB.commandBus,
      queryBus: devB.queryBus,
      uiActionBus: devB.uiActionBus,
      progressBus: devB.progressBus,
      userContext: devB.userContext,
      entitlementGate: devB.entitlementGate,
      crashGuard: devB.crashGuard,
      syncOptions: {
        gdriveAuthSession: devB.authSession,
        gdriveTransport: devB.transport,
        initialTransport: 'google_drive',
        onApplyComfortPrefs: (p) => { appliedComfortB.push(p); },
      },
      doc: devB.harness.document as unknown as Document,
      win: devB.harness.window as unknown as Window,
      now: devB.now,
    });
    await rendererB.mount(devB.root as unknown as HTMLElement);
    await rendererB.getSyncBridge()!.runSyncNow({ manual: true });

    await waitUntil(
      () => devB.harness.document.querySelector('[data-modal-id="cami-modal-device-profile-recovery"]') !== null,
      'ouverture modale reprise profil B'
    );
    const resumeBtn = devB.harness.document.querySelector('[data-recovery-action="resume"]') as HTMLElement | null;
    assert.ok(resumeBtn !== null, 'Le bouton Reprendre doit être présent');
    resumeBtn.click();
    await waitUntil(
      () => devB.harness.document.querySelector('[data-modal-id="cami-modal-device-profile-recovery"]') === null,
      'fermeture modale reprise après Reprendre'
    );

    const devIdA = String(await devA.client.getDeviceKv(SYNC_DEVICE_ID_KV_KEY));
    const devIdB = String(await devB.client.getDeviceKv(SYNC_DEVICE_ID_KV_KEY));
    assert.equal(isValidUuidV7(devIdA), true);
    assert.equal(isValidUuidV7(devIdB), true);
    assert.notEqual(devIdB, devIdA, 'Reprendre ne doit jamais copier sync_device_id');
    assert.equal(await devB.client.getDeviceKv(ACTIVE_DEVICE_PROFILE_KV_KEY), profA.profile.deviceProfileId);
    assert.ok(appliedComfortB.length >= 1, 'Les préférences de confort reprises doivent être appliquées');

    // 3) Appareil C (OPFS vierge) : 1re synchro -> modale reprise -> "Copier"
    const appliedComfortC: unknown[] = [];
    rendererC = createUniversalRenderer({
      dataPort: devC.dataPort,
      commandBus: devC.commandBus,
      queryBus: devC.queryBus,
      uiActionBus: devC.uiActionBus,
      progressBus: devC.progressBus,
      userContext: devC.userContext,
      entitlementGate: devC.entitlementGate,
      crashGuard: devC.crashGuard,
      syncOptions: {
        gdriveAuthSession: devC.authSession,
        gdriveTransport: devC.transport,
        initialTransport: 'google_drive',
        onApplyComfortPrefs: (p) => { appliedComfortC.push(p); },
      },
      doc: devC.harness.document as unknown as Document,
      win: devC.harness.window as unknown as Window,
      now: devC.now,
    });
    await rendererC.mount(devC.root as unknown as HTMLElement);
    await rendererC.getSyncBridge()!.runSyncNow({ manual: true });

    await waitUntil(
      () => devC.harness.document.querySelector('[data-modal-id="cami-modal-device-profile-recovery"]') !== null,
      'ouverture modale reprise profil C'
    );
    const copyBtn = devC.harness.document.querySelector('[data-recovery-action="copy"]') as HTMLElement | null;
    assert.ok(copyBtn !== null, 'Le bouton Copier doit être présent');
    copyBtn.click();
    await waitUntil(
      () => devC.harness.document.querySelector('[data-modal-id="cami-modal-device-profile-recovery"]') === null,
      'fermeture modale reprise après Copier'
    );

    const devIdC = String(await devC.client.getDeviceKv(SYNC_DEVICE_ID_KV_KEY));
    const activeProfileIdC = String(await devC.client.getDeviceKv(ACTIVE_DEVICE_PROFILE_KV_KEY));
    assert.equal(isValidUuidV7(devIdC), true);
    assert.notEqual(devIdC, devIdA, 'Copier ne doit jamais réutiliser sync_device_id de A');
    assert.notEqual(devIdC, devIdB, 'Copier ne doit jamais réutiliser sync_device_id de B');
    assert.notEqual(activeProfileIdC, profA.profile.deviceProfileId, 'Copier doit créer un nouvel ID de profil');

    const prefsC = await devC.queryBus.getSpace('app_global_preferences');
    const profilesMap = prefsC?.payload?.device_profiles as Record<string, { shortCode: string; deviceName: string }>;
    const copied = profilesMap[activeProfileIdC];
    assert.ok(copied, 'Le profil copié doit être présent dans app_global_preferences');
    assert.equal(isValidShortCode(copied.shortCode), true);
    assert.notEqual(copied.shortCode, profA.profile.shortCode);
    assert.ok(copied.deviceName.endsWith('(copie)'));
    assert.ok(appliedComfortC.length >= 1);
  } finally {
    rendererB?.unmount();
    rendererC?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    clearRegisteredBriquePlugins();
    devA.close();
    devB.close();
    devC.close();
  }
});

// ---------------------------------------------------------------------------
// 4. Anti-fuite absolue : aucun jeton OAuth, ni gdrive_session_enc, ni sync_device_id
// ---------------------------------------------------------------------------
test('E2E 4 — Anti-fuite absolue : zéro jeton OAuth, gdrive_session_enc ou sync_device_id dans spaces.payload, .zip et diagnostic', async () => {
  const server = createFakeDriveHttpServer();
  const env = await createE2EDeviceEnv({
    server,
    initialToken: SECRET_ACCESS_TOKEN,
    refreshToken: SECRET_REFRESH_TOKEN,
    accountEmail: 'privacy@example.org',
  });

  try {
    const mgr = createDeviceProfileManager({
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      getDeviceKv: (k) => env.client.getDeviceKv(k),
      setDeviceKv: (k, v) => env.client.setDeviceKv(k, v),
      now: env.now,
    });
    const pollutedPrefs: ComfortDevicePrefs & Record<string, unknown> = {
      density: 'normal',
      oauthToken: SECRET_ACCESS_TOKEN,
      gdrive_session_enc: 'FAKE_LEAK',
      sync_device_id: 'SHOULD_BE_STRIPPED',
    };
    const prof = await mgr.ensureActiveDeviceProfile('Téléphone Test', pollutedPrefs);
    const syncDeviceId = String(await env.client.getDeviceKv(SYNC_DEVICE_ID_KV_KEY));
    assert.equal(syncDeviceId, prof.syncDeviceId);
    assert.notEqual(syncDeviceId, prof.profile.deviceProfileId);

    const carnetId = generateUuidV7(BASE_MS + 1);
    await env.client.upsertSpace(makeCarnet(carnetId, 'Carnet Privé', BASE_MS));
    await env.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: carnetId,
      record: makeRecord(carnetId, generateUuidV7(BASE_MS + 2), 'Note ordinaire', BASE_MS, 'Texte normal'),
    });

    const tokenAndKeyForbidden = [
      SECRET_ACCESS_TOKEN,
      SECRET_REFRESH_TOKEN,
      GDRIVE_SESSION_KV_KEY,
      'sync_device_id',
    ];
    const allForbidden = [...tokenAndKeyForbidden, syncDeviceId];

    // 1) Toutes les lignes SQLite spaces.payload (strictement zéro fuite, y compris syncDeviceId)
    const spaces = listSpacesByKind(env.driver, 'app_global_preferences')
      .concat(listSpacesByKind(env.driver, 'carnet'));
    const spacesFullText = JSON.stringify(spaces);
    const spacesPayloadText = JSON.stringify(spaces.map((s) => s.payload));
    for (const needle of tokenAndKeyForbidden) {
      assert.equal(spacesFullText.includes(needle), false, `Fuite détectée dans spaces : ${needle}`);
    }
    for (const needle of allForbidden) {
      assert.equal(spacesPayloadText.includes(needle), false, `Fuite détectée dans spaces.payload : ${needle}`);
    }

    // 2) Export .zip intégral (couche data/* + lecture_humaine/*)
    const exported = await env.client.exportBackupZip({
      appVersion: '2.0.0.0',
      includeHumanCsv: true,
      includeDictionaryCsv: true,
    });
    const zipEntries = await nativeZipCodec.extractZip(exported.zipBytes);
    assert.ok(zipEntries.length >= 5);
    for (const entry of zipEntries) {
      const text = bytesToUtf8(entry.data);
      for (const needle of tokenAndKeyForbidden) {
        assert.equal(text.includes(needle), false, `Fuite détectée dans .zip (${entry.path}) : ${needle}`);
      }
      if (entry.path === 'data/spaces.jsonl') {
        for (const line of text.split('\n').filter(Boolean)) {
          const parsed = JSON.parse(line) as { payload?: unknown };
          assert.equal(
            JSON.stringify(parsed.payload ?? {}).includes(syncDeviceId),
            false,
            'sync_device_id ne doit jamais figurer dans spaces.jsonl payload'
          );
        }
      } else if (!entry.path.endsWith('.jsonl')) {
        assert.equal(text.includes(syncDeviceId), false, `Fuite sync_device_id dans ${entry.path}`);
      }
    }

    // 3) Rapport de diagnostic anonymisé
    const diag = await env.client.getDiagnosticReport({
      appVersion: '2.0.0.0',
      swState: 'active',
      syncTransportType: 'google_drive',
    });
    const diagText = JSON.stringify(diag.report);
    for (const needle of allForbidden) {
      assert.equal(diagText.includes(needle), false, `Fuite détectée dans le rapport de diagnostic : ${needle}`);
    }
  } finally {
    env.close();
  }
});

// ---------------------------------------------------------------------------
// 5. Notification conflit texte long Option B ([ Ouvrir l'élément ]) + invalidation Undo (4B)
// ---------------------------------------------------------------------------
test('E2E 5 — Conflit texte long Option B : fusion déterministe, notification [Ouvrir l’élément] et invalidation Undo (4B)', async () => {
  const server = createFakeDriveHttpServer();
  const devA = await createE2EDeviceEnv({
    server,
    startMs: BASE_MS,
    initialToken: SECRET_ACCESS_TOKEN,
    accountEmail: 'collab@example.org',
  });
  const devB = await createE2EDeviceEnv({
    server,
    startMs: BASE_MS,
    initialToken: SECRET_ACCESS_TOKEN,
    accountEmail: 'collab@example.org',
  });
  let rendererB: UniversalRendererController | null = null;
  registerMinimalListView();

  try {
    const carnetId = generateUuidV7(BASE_MS + 1);
    const recId = generateUuidV7(BASE_MS + 2);
    const baseNote = 'Version de base commune.\nDeuxième ligne.';
    await devA.client.upsertSpace(makeCarnet(carnetId, 'Carnet Conflit', BASE_MS));
    await devA.client.upsertSpace({
      id: 'app_global_preferences',
      kind: 'app_global_preferences',
      name: 'App Global Preferences',
      templateId: null,
      payload: { syncTransport: 'google_drive' },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    });
    await devA.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: carnetId,
      record: makeRecord(carnetId, recId, 'Compte-rendu long', BASE_MS, baseNote),
    });

    // Synchro initiale A -> Drive -> B
    const rendererA = createUniversalRenderer({
      dataPort: devA.dataPort,
      commandBus: devA.commandBus,
      queryBus: devA.queryBus,
      uiActionBus: devA.uiActionBus,
      progressBus: devA.progressBus,
      userContext: devA.userContext,
      entitlementGate: devA.entitlementGate,
      crashGuard: devA.crashGuard,
      syncOptions: {
        gdriveAuthSession: devA.authSession,
        gdriveTransport: devA.transport,
        initialTransport: 'google_drive',
      },
      doc: devA.harness.document as unknown as Document,
      win: devA.harness.window as unknown as Window,
      now: devA.now,
    });
    await rendererA.mount(devA.root as unknown as HTMLElement);
    await rendererA.getSyncBridge()!.runSyncNow({ manual: true });

    const openedIds: string[] = [];
    devB.uiActionBus.registerHandler('open_record', (action) => {
      if (action.kind === 'open_record') openedIds.push(action.recordId);
    });

    rendererB = createUniversalRenderer({
      dataPort: devB.dataPort,
      commandBus: devB.commandBus,
      queryBus: devB.queryBus,
      uiActionBus: devB.uiActionBus,
      progressBus: devB.progressBus,
      userContext: devB.userContext,
      entitlementGate: devB.entitlementGate,
      crashGuard: devB.crashGuard,
      syncOptions: {
        gdriveAuthSession: devB.authSession,
        gdriveTransport: devB.transport,
        initialTransport: 'google_drive',
      },
      doc: devB.harness.document as unknown as Document,
      win: devB.harness.window as unknown as Window,
      now: devB.now,
    });
    await rendererB.mount(devB.root as unknown as HTMLElement);
    await rendererB.getSyncBridge()!.runSyncNow({ manual: true });
    assert.ok(getRecordById(devB.driver, recId) !== null);

    // Édition concurrente sur A (poussée vers Drive)
    devA.advance(2_000);
    const textA = 'Paragraphe rédigé sur Appareil A.\n' + 'A'.repeat(130);
    await devA.commandBus.dispatch({
      kind: 'record.update',
      targetCarnetId: carnetId,
      recordId: recId,
      patch: { facets: { core: { notes: textA } } },
    });
    await rendererA.getSyncBridge()!.runSyncNow({ manual: true });
    rendererA.unmount();

    // Édition concurrente sur B (empilée dans UndoStack de B -> canUndo === true)
    devB.advance(3_000);
    const textB = 'Paragraphe rédigé sur Appareil B.\n' + 'B'.repeat(130);
    await devB.commandBus.dispatch({
      kind: 'record.update',
      targetCarnetId: carnetId,
      recordId: recId,
      patch: { facets: { core: { notes: textB } } },
    });
    assert.equal(devB.commandBus.getUndoSnapshot(carnetId).canUndo, true);

    // Synchro sur B -> fusion Option B + invalidation Undo (4B) + toast [Ouvrir l'élément]
    await rendererB.getSyncBridge()!.runSyncNow({ manual: true });

    const merged = getRecordById(devB.driver, recId);
    const mergedNotes = String((merged?.facets.core as { notes?: string } | undefined)?.notes ?? '');
    assert.ok(mergedNotes.includes(textA), 'Le texte A doit être conservé');
    assert.ok(mergedNotes.includes(textB), 'Le texte B doit être conservé');
    assert.ok(mergedNotes.includes(DEFAULT_CONFLICT_SEPARATOR), 'Le séparateur Option B doit être présent');
    assert.ok(mergedNotes.indexOf(textB) < mergedNotes.indexOf(textA), 'Ordre HLC déterministe (B avant A)');

    assert.equal(
      devB.commandBus.getUndoSnapshot(carnetId).canUndo,
      false,
      'La pile Undo doit être invalidée après application distante (4B)'
    );

    const openConflictBtn = devB.harness.document.querySelector(
      '.cami-toast-stack .cami-toast-action-btn'
    ) as HTMLElement | null;
    assert.ok(openConflictBtn !== null, 'Le bouton [ Ouvrir l’élément ] doit être affiché');
    openConflictBtn.click();
    await waitUntil(() => openedIds.includes(recId), 'navigation open_record vers élément en conflit');
    await new Promise((resolve) => setTimeout(resolve, 25));
  } finally {
    rendererB?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    clearRegisteredBriquePlugins();
    devA.close();
    devB.close();
  }
});

// ---------------------------------------------------------------------------
// 6. Réactivité Modales 1 & 2, profils Solution 2 et mode Local uniquement (P1.3, P2.4)
// ---------------------------------------------------------------------------
test('E2E 6 — Mode Local uniquement, réactivité Modale 1 et propagation confort/profils Modale 2', async () => {
  const server = createFakeDriveHttpServer();
    const env = await createE2EDeviceEnv({
      server,
      startMs: BASE_MS,
      accountEmail: 'modal-sync@example.org',
    });
    const authAdapter = withInteractiveReconnectOverride(env.authSession, async () => {
      await env.authSession.applyDirectTokenGrant({
        accessToken: SECRET_ACCESS_TOKEN,
        refreshToken: SECRET_REFRESH_TOKEN,
        expiresInSec: 3600,
        accountEmail: 'modal-sync@example.org',
      });
    });
    let renderer: UniversalRendererController | null = null;
    registerMinimalListView();

    try {
      // 1) Pré-créer un profil distant existant pour tester le rafraîchissement Modale 2
      const remoteMgr = createDeviceProfileManager({
        commandBus: env.commandBus,
        queryBus: env.queryBus,
        getDeviceKv: async () => undefined,
        setDeviceKv: async () => undefined,
        now: env.now,
      });
      const remoteProf = await remoteMgr.ensureActiveDeviceProfile('Ancien Bureau', {
        density: 'compact',
        buttonLabelMode: 'icon_only',
      });

      renderer = createUniversalRenderer({
        dataPort: env.dataPort,
        commandBus: env.commandBus,
        queryBus: env.queryBus,
        uiActionBus: env.uiActionBus,
        progressBus: env.progressBus,
        userContext: env.userContext,
        entitlementGate: env.entitlementGate,
        crashGuard: env.crashGuard,
        syncOptions: {
          gdriveAuthSession: authAdapter,
          gdriveTransport: env.transport,
          initialTransport: 'none',
        },
        doc: env.harness.document as unknown as Document,
        win: env.harness.window as unknown as Window,
        now: env.now,
      });
      await renderer.mount(env.root as unknown as HTMLElement);

      // Vérifier libellé "Local uniquement" dans le Header Option M1 en mode transport='none'
      const headerSyncBadge = env.harness.document.querySelector('#header-sync-badge') as MockElement | null;
      assert.ok(headerSyncBadge !== null, 'Badge synchro du Header présent');
      assert.ok(
        headerSyncBadge.textContent.includes(i18n.t('nav.sync_local_only')),
        `Attendu "${i18n.t('nav.sync_local_only')}", obtenu "${headerSyncBadge.textContent}"`
      );

      // 2) Ouvrir Modale 1 : état initial "Local uniquement", basculer vers Google Drive puis action rapide
      const m1 = await renderer.getBridge()!.openGlobalModal();
      const syncPanel = env.harness.document.querySelector('[data-sync-connection-panel="true"]') as MockElement | null;
      assert.ok(syncPanel !== null, 'Panneau synchro Modale 1 présent');
      assert.ok(syncPanel.textContent.includes(i18n.t('sync.state_local_only')));

      const transportSelect = env.harness.document.querySelector('select[name="sync_transport"]') as MockElement | null;
      assert.ok(transportSelect !== null);
      transportSelect.value = 'google_drive';
      transportSelect.dispatchEvent(new MockEvent('change', { bubbles: true }));

      const connectBtn = env.harness.document.querySelector('[data-sync-action="connect-drive"]') as MockElement | null;
      assert.ok(connectBtn !== null, 'Bouton Connecter Google Drive affiché');
      connectBtn.click();
      await waitUntil(
        () => (env.harness.document.querySelector('[data-sync-action="disconnect"]') as MockElement | null) !== null,
        'panneau Modale 1 rafraîchi après connexion Google Drive'
      );
      assert.equal(renderer.getSyncBridge()!.getHeaderSnapshot().syncTransport, 'google_drive');
      const savedPrefsAfterConnect = await env.queryBus.getSpace('app_global_preferences');
      assert.equal(savedPrefsAfterConnect?.payload?.syncTransport, 'google_drive');

      // Changer le transport via le sélecteur Modale 1 -> 'none' et enregistrer -> hydrate() appelé
      transportSelect.value = 'none';
      transportSelect.dispatchEvent(new MockEvent('change', { bubbles: true }));
      const saveM1Btn = env.harness.document.querySelector('[data-action="save-global-settings"]') as MockElement | null;
      assert.ok(saveM1Btn !== null);
      saveM1Btn.click();
      await waitUntil(() => !m1.isOpen(), 'fermeture Modale 1 après enregistrement');
      assert.equal(renderer.getSyncBridge()!.getHeaderSnapshot().syncTransport, 'none');

      // 3) Ouvrir Modale 2 : modifier densité & bouton labels -> sauvegarder -> vérifier device_profiles
      const m2 = await renderer.getBridge()!.openDeviceModal();
      const densitySel = env.harness.document.querySelector('select[name="density"]') as MockElement | null;
      const btnModeSel = env.harness.document.querySelector('select[name="button_label_mode"]') as MockElement | null;
      assert.ok(densitySel !== null && btnModeSel !== null);
      densitySel.value = 'comfort';
      densitySel.dispatchEvent(new MockEvent('change', { bubbles: true }));
      btnModeSel.value = 'text_only';
      btnModeSel.dispatchEvent(new MockEvent('change', { bubbles: true }));

      // Cliquer "Reprendre" sur le profil distant -> section profils se rafraîchit en direct
      const resumeBtn = env.harness.document.querySelector(
        `[data-device-profile-id="${remoteProf.profile.deviceProfileId}"] [data-profile-action="resume"]`
      ) as MockElement | null;
      assert.ok(resumeBtn !== null, 'Bouton Reprendre présent pour le profil distant');
      resumeBtn.click();
      await waitUntil(
        () => {
          const activeCard = env.harness.document.querySelector('[data-active-device-profile]') as MockElement | null;
          return activeCard?.getAttribute('data-active-device-profile') === remoteProf.profile.deviceProfileId;
        },
        'section profils Modale 2 rafraîchie après Reprendre'
      );

      const saveM2Btn = env.harness.document.querySelector('[data-action="save-device-settings"]') as MockElement | null;
      assert.ok(saveM2Btn !== null);
      saveM2Btn.click();
      await waitUntil(() => !m2.isOpen(), 'fermeture Modale 2 après enregistrement');

      const prefsSpace = await env.queryBus.getSpace('app_global_preferences');
      const profilesMap = (prefsSpace?.payload?.device_profiles ?? {}) as Record<string, { prefs?: ComfortDevicePrefs }>;
      const updatedActive = profilesMap[remoteProf.profile.deviceProfileId];
      assert.equal(updatedActive?.prefs?.density, 'comfort');
      assert.equal(updatedActive?.prefs?.buttonLabelMode, 'text_only');
    } finally {
      renderer?.unmount();
      clearOverlayStack();
      clearRegisteredViewPlugins();
      clearRegisteredBriquePlugins();
      env.close();
    }
  });

// ---------------------------------------------------------------------------
// 7. Annulation ProgressBus -> AbortController + fabrique paresseuse (P2.3, P1.1)
// ---------------------------------------------------------------------------
test('E2E 7 — Annulation ProgressBus annule réellement le cycle DeltaSync et fabrique paresseuse valide', async () => {
  const server = createFakeDriveHttpServer();
  const env = await createE2EDeviceEnv({
    server,
    startMs: BASE_MS,
    initialToken: SECRET_ACCESS_TOKEN,
    accountEmail: 'abort@example.org',
  });
  let renderer: UniversalRendererController | null = null;
  let readEntered = false;
  let signalAborted = false;
  let releaseRead: () => void = () => {};
  registerMinimalListView();

  try {
    const slowAdapter: SyncTransportAdapter = {
      kind: 'google_drive',
      transportId: 'google_drive',
      readFile: (_path, signal) =>
        new Promise((resolve, reject) => {
          readEntered = true;
          if (signal?.aborted) {
            signalAborted = true;
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
            return;
          }
          signal?.addEventListener('abort', () => {
            signalAborted = true;
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
          releaseRead = () => resolve(null);
        }),
      writeFile: (path, bytes, writeOpts) => env.transport.writeFile(path, bytes, writeOpts),
      listFiles: (prefix, signal) => env.transport.listFiles(prefix, signal),
    };

    renderer = createUniversalRenderer({
      dataPort: env.dataPort,
      commandBus: env.commandBus,
      queryBus: env.queryBus,
      uiActionBus: env.uiActionBus,
      progressBus: env.progressBus,
      userContext: env.userContext,
      entitlementGate: env.entitlementGate,
      crashGuard: env.crashGuard,
      syncOptions: {
        gdriveAuthSession: env.authSession,
        gdriveTransport: slowAdapter,
        initialTransport: 'google_drive',
      },
      doc: env.harness.document as unknown as Document,
      win: env.harness.window as unknown as Window,
      now: env.now,
    });
    await renderer.mount(env.root as unknown as HTMLElement);

    let capturedOpId: string | null = null;
    const unsub = env.progressBus.subscribe((events) => {
      const hit = events.find((ev) => !ev.done && ev.cancellable);
      if (hit) capturedOpId = hit.operationId;
    });
    const syncPromise = renderer.getSyncBridge()!.runSyncNow({ manual: true });
    await waitUntil(() => readEntered && capturedOpId !== null, 'transport readFile et ProgressBus démarrés');
    env.progressBus.cancel(capturedOpId!);
    const changed = await syncPromise;
    unsub();

    assert.equal(signalAborted, true, 'ProgressBus.cancel doit propager AbortController.abort() au transport');
    assert.equal(changed, false);
    assert.equal(renderer.getSyncBridge()!.getHeaderSnapshot().syncState, 'idle');

    // Vérifier aussi la fabrique paresseuse sans dépendance DOM lourde
    const lazyOpts = createLazyShellSyncOptions({
      dataPort: env.dataPort,
      win: env.harness.window as unknown as Window,
      doc: env.harness.document as unknown as Document,
    });
    assert.equal(typeof lazyOpts.lazyProviders?.loadSafTransport, 'function');
    assert.equal(typeof lazyOpts.lazyProviders?.loadGoogleDrive, 'function');
    assert.equal(typeof lazyOpts.lazyProviders?.loadPowerGovernor, 'function');
    const gov = await lazyOpts.lazyProviders!.loadPowerGovernor!();
    assert.ok(gov !== null);
    gov.dispose();
  } finally {
    releaseRead();
    renderer?.unmount();
    clearOverlayStack();
    clearRegisteredViewPlugins();
    clearRegisteredBriquePlugins();
    env.close();
  }
});
