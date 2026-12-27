/**
 * @file src/__tests__/googleDriveAuthSession.test.ts
 * @description Tests unitaires et de couture réels (`node:sqlite` + Web Crypto + `nativeZipCodec`)
 *   de la session Google Drive OAuth2 PKCE résiliente (`lot 4.1d.4`, `ARCHITECTURE_TECHNIQUE §12.3`) :
 *   - CryptoKey AES-GCM-256 non-extractable (`exportKey` échoue), IV 96 bits unique, zéro `localStorage` ;
 *   - PKCE S256 sans secret client + rejet `state` invalide/expiré/protocole interdit ;
 *   - Mécanisme 1 : persistance chiffrée `local_device_kv.gdrive_session_enc` (absente de `spaces`/`.zip`) + corruption ;
 *   - Mécanisme 2 : renouvellement silencieux proactif (`~50ᵉ min` / `< 5 min`) + verrou `inFlight` (`B1`) ;
 *   - Mécanisme 3 : contrôle au réveil (`visibilitychange`, `focus`, `online`) ;
 *   - Mécanisme 4 : interception douce `401`/`403` -> `'auth_expired'` (`needsReconnectDrive: true`) sans perte locale,
 *     `signOutAndRevokeBestEffort()` et `dispose()` propre.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import { getDeviceKv, setDeviceKv, upsertSpace } from '../data-engine/spacesRepository.ts';
import { upsertRecord, getRecordById } from '../data-engine/recordsRepository.ts';
import { exportCanonicalBackupZip } from '../data-engine/backupZipExporter.ts';
import { nativeZipCodec } from '../compute/zipEngine.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { createHlcClock } from '../compute/hlc.ts';
import {
  base64ToBytes,
  createIndexedDbGdriveKeyBackend,
  createMemoryGdriveKeyBackend,
  decryptGdriveSessionPayload,
  encryptGdriveSessionPayload,
  GDRIVE_DEFAULT_AES_KEY_ID,
  GDRIVE_GCM_IV_BYTES,
  GDRIVE_SESSION_ENVELOPE_VERSION,
  GDRIVE_SESSION_KV_KEY,
  generateNonExtractableGdriveAesKey,
  loadEncryptedGdriveSessionKv,
  saveEncryptedGdriveSessionKv,
  type GdriveSessionTokenPayload,
} from '../data-engine/googleDriveKeyStore.ts';
import {
  buildGoogleDriveAuthUrl,
  createOAuthPkcePair,
  GDRIVE_PENDING_PKCE_KV_KEY,
  GDRIVE_PROACTIVE_REFRESH_AFTER_ISSUE_MS,
  GDRIVE_PROACTIVE_REFRESH_BEFORE_EXPIRY_MS,
  GOOGLE_DRIVE_OAUTH_SCOPE,
  GoogleDriveAuthSession,
  type OAuthHostAdapter,
  type OAuthTokenGrantResult,
} from '../data-engine/googleDriveAuthSession.ts';
import { NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function createDriver(): NodeSqliteTestDriver {
  const driver = new NodeSqliteTestDriver(':memory:');
  initializeCanonicalDatabase(driver);
  return driver;
}

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

interface ControllableHost {
  readonly host: OAuthHostAdapter;
  readonly navigatedUrls: string[];
  setOnline(online: boolean): void;
  setHidden(hidden: boolean): void;
  emitFocus(): void;
  getListenerCounts(): { visibility: number; focus: number; network: number };
}

function createControllableHost(options?: {
  fetchImpl?: typeof fetch;
  requestSilentToken?: OAuthHostAdapter['requestSilentToken'];
  initialOnline?: boolean;
  initialHidden?: boolean;
}): ControllableHost {
  let online = options?.initialOnline ?? true;
  let hidden = options?.initialHidden ?? false;
  const navigatedUrls: string[] = [];
  const visListeners = new Set<(h: boolean) => void>();
  const focusListeners = new Set<() => void>();
  const netListeners = new Set<(o: boolean) => void>();

  const host: OAuthHostAdapter = {
    navigateToAuthUrl: (url) => {
      navigatedUrls.push(url);
    },
    requestSilentToken: options?.requestSilentToken,
    isOnline: () => online,
    isHidden: () => hidden,
    subscribeVisibility: (fn) => {
      visListeners.add(fn);
      return () => {
        visListeners.delete(fn);
      };
    },
    subscribeFocus: (fn) => {
      focusListeners.add(fn);
      return () => {
        focusListeners.delete(fn);
      };
    },
    subscribeNetwork: (fn) => {
      netListeners.add(fn);
      return () => {
        netListeners.delete(fn);
      };
    },
    fetchImpl: options?.fetchImpl,
  };

  return {
    host,
    navigatedUrls,
    setOnline(next: boolean) {
      online = next;
      for (const fn of [...netListeners]) fn(next);
    },
    setHidden(next: boolean) {
      hidden = next;
      for (const fn of [...visListeners]) fn(next);
    },
    emitFocus() {
      for (const fn of [...focusListeners]) fn();
    },
    getListenerCounts() {
      return {
        visibility: visListeners.size,
        focus: focusListeners.size,
        network: netListeners.size,
      };
    },
  };
}

function createMockIdbFactory(): IDBFactory {
  const stores = new Map<string, Map<IDBValidKey, unknown>>();
  return {
    open(dbName: string): IDBOpenDBRequest {
      if (!stores.has(dbName)) stores.set(dbName, new Map());
      const storeMap = stores.get(dbName)!;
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
                const req = { result: storeMap.get(k), error: null, onerror: null, onsuccess: null };
                queueMicrotask(() => tx.oncomplete?.());
                return req;
              },
              put(v: unknown, k: IDBValidKey) {
                storeMap.set(k, v);
                const req = { result: k, error: null, onerror: null, onsuccess: null };
                queueMicrotask(() => tx.oncomplete?.());
                return req;
              },
              delete(k: IDBValidKey) {
                storeMap.delete(k);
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

test('CryptoKey AES-GCM-256 non-extractable (exportKey échoue), IV 96 bits unique et IndexedDB injectable', async () => {
  const key = await generateNonExtractableGdriveAesKey();
  assert.equal(key.extractable, false);
  assert.equal(key.algorithm.name, 'AES-GCM');

  await assert.rejects(() => globalThis.crypto.subtle.exportKey('raw', key));
  await assert.rejects(() => globalThis.crypto.subtle.exportKey('jwk', key));

  const idbBackend = createIndexedDbGdriveKeyBackend({ indexedDb: createMockIdbFactory() });
  const payload: GdriveSessionTokenPayload = {
    accessToken: 'ya29.secret_token_alpha_12345',
    refreshToken: '1//0g_refresh_secret_999',
    tokenType: 'Bearer',
    scope: GOOGLE_DRIVE_OAUTH_SCOPE,
    expiresAtMs: 2_000_000,
    issuedAtMs: 1_000_000,
    accountEmail: 'alice@example.com',
  };

  const env1 = await encryptGdriveSessionPayload(payload, { backend: idbBackend, nowMs: 1_000_000 });
  const env2 = await encryptGdriveSessionPayload(payload, { backend: idbBackend, nowMs: 1_000_500 });

  assert.equal(env1.v, GDRIVE_SESSION_ENVELOPE_VERSION);
  assert.equal(env1.alg, 'AES-GCM');
  assert.equal(base64ToBytes(env1.ivB64).byteLength, GDRIVE_GCM_IV_BYTES);
  assert.notEqual(env1.ivB64, env2.ivB64, 'Chaque écriture doit générer un IV 96 bits aléatoire unique');
  assert.notEqual(env1.ctB64, env2.ctB64);
  assert.equal(JSON.stringify(env1).includes('ya29.secret_token_alpha_12345'), false);

  const storedKey = await idbBackend.getKey(GDRIVE_DEFAULT_AES_KEY_ID);
  assert.ok(storedKey);
  assert.equal(storedKey.extractable, false);

  const decrypted = await decryptGdriveSessionPayload(env1, { backend: idbBackend });
  assert.deepEqual(decrypted, payload);

  const tampered = { ...env1, ctB64: env1.ctB64.slice(0, -4) + 'AAAA' };
  assert.equal(await decryptGdriveSessionPayload(tampered, { backend: idbBackend }), null);
});

test('Mécanisme 1 — Persistance chiffrée local_device_kv.gdrive_session_enc absente de spaces et .zip, zéro localStorage', async () => {
  const driver = createDriver();
  const keyBackend = createMemoryGdriveKeyBackend();
  const originalLocalStorage = (globalThis as Record<string, unknown>).localStorage;
  let localStorageTouched = 0;

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: new Proxy(
      {},
      {
        get() {
          localStorageTouched += 1;
          throw new Error('localStorage ne doit jamais être appelé par GoogleDriveAuthSession.');
        },
      }
    ),
  });

  try {
    const payload: GdriveSessionTokenPayload = {
      accessToken: 'ya29.top_secret_drive_token',
      tokenType: 'Bearer',
      scope: GOOGLE_DRIVE_OAUTH_SCOPE,
      expiresAtMs: 5_000_000,
      issuedAtMs: 1_400_000,
      accountEmail: 'claire@example.com',
    };
    await saveEncryptedGdriveSessionKv(driver, payload, { backend: keyBackend, nowMs: 1_400_000 });

    const rawKv = getDeviceKv<Record<string, unknown>>(driver, GDRIVE_SESSION_KV_KEY);
    assert.ok(rawKv);
    assert.equal(rawKv.v, 2);
    assert.equal(JSON.stringify(rawKv).includes('ya29.top_secret_drive_token'), false);

    const syncJournalRows = driver.query('SELECT * FROM sync_journal;');
    assert.equal(syncJournalRows.length, 0, 'local_device_kv ne doit jamais écrire dans sync_journal');
    const spacesRows = driver.query('SELECT * FROM spaces;');
    assert.equal(spacesRows.length, 0);

    const backup = await exportCanonicalBackupZip(driver, nativeZipCodec, { includeHumanCsv: true });
    const entries = await nativeZipCodec.extractZip(backup.zipBytes);
    for (const entry of entries) {
      const text = new TextDecoder().decode(entry.data);
      assert.equal(text.includes(GDRIVE_SESSION_KV_KEY), false);
      assert.equal(text.includes('ya29.top_secret_drive_token'), false);
    }

    assert.equal(localStorageTouched, 0);
  } finally {
    if (originalLocalStorage === undefined) {
      delete (globalThis as Record<string, unknown>).localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: originalLocalStorage,
      });
    }
    driver.close();
  }
});

test('PKCE S256 sans secret client, validation stricte state/URL et échange de code', async () => {
  const driver = createDriver();
  const keyBackend = createMemoryGdriveKeyBackend();
  const tokenRequests: Array<{ url: string; body: string }> = [];

  const ctrlHost = createControllableHost({
    fetchImpl: async (input, init) => {
      const url = String(input);
      const body = String(init?.body ?? '');
      if (url.includes('/token')) {
        tokenRequests.push({ url, body });
        return makeJsonResponse({
          access_token: 'ya29.pkce_fresh_token',
          refresh_token: '1//0g_pkce_refresh',
          expires_in: 3600,
          token_type: 'Bearer',
          scope: GOOGLE_DRIVE_OAUTH_SCOPE,
        });
      }
      if (url.includes('/drive/v3/about')) {
        return makeJsonResponse({
          user: {
            emailAddress: 'jean@example.com',
            displayName: 'Jean Dupont',
            permissionId: 'perm-42',
          },
        });
      }
      return makeJsonResponse({}, 404);
    },
  });

  let nowMs = 1_700_000_000_000;
  const session = new GoogleDriveAuthSession({
    driver,
    keyBackend,
    clientId: 'client-public-123.apps.googleusercontent.com',
    redirectUri: 'https://cami.example.org/oauth/callback',
    host: ctrlHost.host,
    now: () => nowMs,
    fetchAccountIdentityOnSignIn: true,
  });

  try {
    const pkce = await createOAuthPkcePair();
    assert.equal(pkce.codeChallengeMethod, 'S256');
    assert.ok(pkce.codeVerifier.length >= 43);
    assert.notEqual(pkce.codeVerifier, pkce.codeChallenge);

    assert.throws(
      () =>
        buildGoogleDriveAuthUrl({
          clientId: 'cid',
          redirectUri: 'javascript:alert(1)',
          codeChallenge: pkce.codeChallenge,
          state: pkce.state,
        }),
      /Protocole interdit/
    );

    const started = await session.startInteractiveAuth();
    assert.equal(ctrlHost.navigatedUrls.length, 1);
    const parsedUrl = new URL(started.authUrl);
    assert.equal(parsedUrl.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(parsedUrl.searchParams.get('code_challenge'), started.codeChallenge);
    assert.equal(parsedUrl.searchParams.get('client_secret'), null);

    await assert.rejects(
      () => session.consumeOAuthCallback({ search: `?code=abc&state=wrong_state` }),
      /state invalide/
    );

    const restarted = await session.startInteractiveAuth();
    const snap = await session.consumeOAuthCallback({
      url: `https://cami.example.org/oauth/callback?code=auth_code_777&state=${restarted.state}`,
    });

    assert.equal(snap.connected, true);
    assert.equal(snap.state, 'idle');
    assert.equal(snap.needsReconnectDrive, false);
    assert.equal(snap.accountEmail, 'jean@example.com');
    assert.equal(snap.accountDisplayName, 'Jean Dupont');
    assert.equal(snap.hasRefreshTimer, true);
    assert.equal(getDeviceKv(driver, GDRIVE_PENDING_PKCE_KV_KEY), undefined);

    assert.equal(tokenRequests.length, 1);
    const postedParams = new URLSearchParams(tokenRequests[0].body);
    assert.equal(postedParams.get('grant_type'), 'authorization_code');
    assert.equal(postedParams.get('client_secret'), null, 'Strictement zéro secret client PKCE');
    assert.ok((postedParams.get('code_verifier') ?? '').length >= 43);

    const sessionReloaded = new GoogleDriveAuthSession({
      driver,
      keyBackend,
      clientId: 'client-public-123.apps.googleusercontent.com',
      redirectUri: 'https://cami.example.org/oauth/callback',
      now: () => nowMs,
    });
    try {
      const restored = await sessionReloaded.restoreSession();
      assert.equal(restored.connected, true);
      assert.equal(restored.accountEmail, 'jean@example.com');
      assert.equal(await sessionReloaded.getValidAccessToken(), 'ya29.pkce_fresh_token');
    } finally {
      sessionReloaded.dispose();
    }
  } finally {
    session.dispose();
    driver.close();
  }
});

test('Mécanisme 2 — Renouvellement silencieux proactif (~50ᵉ min & < 5 min) + anti-réentrance inFlight', async () => {
  const driver = createDriver();
  const keyBackend = createMemoryGdriveKeyBackend();
  let nowMs = 1_700_000_000_000;
  let refreshCount = 0;
  const pendingGate: { release: (() => void) | null } = { release: null };

  const ctrlHost = createControllableHost({
    requestSilentToken: async (): Promise<OAuthTokenGrantResult> => {
      refreshCount += 1;
      await new Promise<void>((resolve) => {
        pendingGate.release = resolve;
      });
      return {
        accessToken: `ya29.rotated_token_${refreshCount}`,
        expiresInSec: 3600,
      };
    },
  });

  const session = new GoogleDriveAuthSession({
    driver,
    keyBackend,
    clientId: 'client-public-123.apps.googleusercontent.com',
    redirectUri: 'https://cami.example.org/oauth/callback',
    host: ctrlHost.host,
    now: () => nowMs,
  });

  try {
    await session.applyDirectTokenGrant({
      accessToken: 'ya29.initial_token',
      expiresInSec: 3600,
      accountEmail: 'luc@example.com',
    });

    assert.equal(session.isTokenRefreshDue(nowMs + 49 * 60 * 1000), false);
    assert.equal(session.isTokenRefreshDue(nowMs + GDRIVE_PROACTIVE_REFRESH_AFTER_ISSUE_MS), true);
    assert.equal(
      session.isTokenRefreshDue(nowMs + 3600 * 1000 - GDRIVE_PROACTIVE_REFRESH_BEFORE_EXPIRY_MS),
      true
    );

    nowMs += 56 * 60 * 1000;
    const p1 = session.refreshSilently({ reason: 'on_demand' });
    const p2 = session.refreshSilently({ reason: 'on_demand' });
    const p3 = session.refreshSilently({ reason: 'wake_up' });
    assert.equal(session.getSnapshot().inFlightRefresh, true);

    await Promise.resolve();
    assert.equal(refreshCount, 1, 'Le verrou inFlight doit dédupliquer les rafraîchissements concurrents');
    assert.ok(pendingGate.release);
    pendingGate.release();

    const results = await Promise.all([p1, p2, p3]);
    assert.deepEqual(results, [true, true, true]);
    assert.equal(session.getSnapshot().inFlightRefresh, false);
    assert.equal(await session.getValidAccessToken(), 'ya29.rotated_token_1');
  } finally {
    session.dispose();
    driver.close();
  }
});

test('Mécanisme 3 — Contrôle au réveil (visibilitychange, focus, online) et bascule hors-ligne douce', async () => {
  const driver = createDriver();
  const keyBackend = createMemoryGdriveKeyBackend();
  let nowMs = 1_700_000_000_000;
  let refreshCalls = 0;

  const ctrlHost = createControllableHost({
    requestSilentToken: async () => {
      refreshCalls += 1;
      return {
        accessToken: `ya29.wake_refreshed_${refreshCalls}`,
        expiresInSec: 3600,
      };
    },
  });

  const session = new GoogleDriveAuthSession({
    driver,
    keyBackend,
    clientId: 'client-public-123.apps.googleusercontent.com',
    redirectUri: 'https://cami.example.org/oauth/callback',
    host: ctrlHost.host,
    now: () => nowMs,
  });

  try {
    await session.applyDirectTokenGrant({
      accessToken: 'ya29.before_sleep',
      expiresInSec: 3600,
      accountEmail: 'nina@example.com',
    });

    ctrlHost.setHidden(true);
    assert.equal(session.getSnapshot().hasRefreshTimer, false);

    ctrlHost.setOnline(false);
    assert.equal(session.getDeltaSyncStatus(3).state, 'offline_queued');
    assert.equal(session.getDeltaSyncStatus(3).pendingOpsCount, 3);
    assert.equal(session.getSnapshot().needsReconnectDrive, false);

    nowMs += 52 * 60 * 1000;
    ctrlHost.setHidden(false);
    const offlineWake = await session.handleWakeUpCheck('focus');
    assert.equal(offlineWake.action, 'offline');
    assert.equal(refreshCalls, 0);

    ctrlHost.setOnline(true);
    const onlineWake = await session.handleWakeUpCheck('online');
    assert.equal(onlineWake.action === 'refreshed' || onlineWake.action === 'valid', true);
    assert.equal(refreshCalls, 1);
    assert.equal(session.getDeltaSyncStatus().state, 'idle');
    assert.equal(await session.getValidAccessToken(), 'ya29.wake_refreshed_1');

    nowMs += 57 * 60 * 1000;
    const focusWake = await session.handleWakeUpCheck('focus');
    assert.equal(focusWake.action, 'refreshed');
    assert.equal(refreshCalls, 2);
    assert.equal(await session.getValidAccessToken(), 'ya29.wake_refreshed_2');
  } finally {
    session.dispose();
    driver.close();
  }
});

test('Mécanisme 4 — Interception douce 401/403 -> auth_expired + needsReconnectDrive sans perte locale & signOutAndRevokeBestEffort', async () => {
  const driver = createDriver();
  const keyBackend = createMemoryGdriveKeyBackend();
  const revokedTokens: string[] = [];
  let nowMs = 1_700_000_000_000;

  const deviceId = generateUuidV7(nowMs);
  const hlcClock = createHlcClock(deviceId, () => nowMs);
  const carnet = upsertSpace(
    driver,
    { kind: 'carnet', name: 'Mon Carnet local protégé' },
    { hlc: hlcClock.tick(), deviceId, nowMs }
  );
  const rec = upsertRecord(
    driver,
    { ownerCarnetId: carnet.id, kind: 'element', title: 'Rendez-vous médical important' },
    { hlc: hlcClock.tick(), deviceId, nowMs: nowMs + 1 }
  );

  const ctrlHost = createControllableHost({
    fetchImpl: async (input, init) => {
      if (String(input).includes('/revoke')) {
        const params = new URLSearchParams(String(init?.body ?? ''));
        revokedTokens.push(params.get('token') ?? '');
        return new Response('', { status: 200 });
      }
      return makeJsonResponse({}, 404);
    },
  });

  const session = new GoogleDriveAuthSession({
    driver,
    keyBackend,
    clientId: 'client-public-123.apps.googleusercontent.com',
    redirectUri: 'https://cami.example.org/oauth/callback',
    host: ctrlHost.host,
    now: () => nowMs,
  });

  try {
    await session.applyDirectTokenGrant({
      accessToken: 'ya29.valid_before_401',
      refreshToken: '1//0g_revoke_me',
      expiresInSec: 3600,
      accountEmail: 'marc@example.com',
    });

    const status401 = await session.notifyHttpAuthFailure(401, 'DRIVE_TOKEN_REVOKED');
    assert.equal(status401.transport, 'google_drive');
    assert.equal(status401.state, 'auth_expired');
    assert.equal(status401.needsReconnectDrive, true);
    assert.equal(status401.lastErrorCode, 'DRIVE_TOKEN_REVOKED');
    assert.equal(await session.getValidAccessToken(), null);

    const status403 = await session.notifyHttpAuthFailure(403);
    assert.equal(status403.state, 'auth_expired');
    assert.equal(status403.needsReconnectDrive, true);
    assert.equal(status403.lastErrorCode, 'GDRIVE_HTTP_403');

    const localRec = getRecordById(driver, rec.id);
    assert.equal(localRec?.title, 'Rendez-vous médical important', 'Zéro perte de donnée locale sur 401/403');

    const reconnectStart = await session.startInteractiveAuth();
    const reconnectUrl = new URL(reconnectStart.authUrl);
    assert.equal(reconnectUrl.searchParams.get('login_hint'), 'marc@example.com');

    await session.applyDirectTokenGrant({
      accessToken: 'ya29.reconnected_token',
      refreshToken: '1//0g_revoke_after_reconnect',
      expiresInSec: 3600,
      accountEmail: 'marc@example.com',
    });
    assert.equal(session.getDeltaSyncStatus().state, 'idle');
    assert.equal(session.getSnapshot().needsReconnectDrive, false);

    const signOut = await session.signOutAndRevokeBestEffort();
    assert.equal(signOut.revokedRemotely, true);
    assert.deepEqual(revokedTokens, ['1//0g_revoke_after_reconnect']);
    assert.equal(getDeviceKv(driver, GDRIVE_SESSION_KV_KEY), undefined);
    assert.equal(await keyBackend.getKey(GDRIVE_DEFAULT_AES_KEY_ID), null);
    assert.equal(session.getSnapshot().connected, false);
  } finally {
    session.dispose();
    driver.close();
  }
});

test('Négatifs — Corruption gdrive_session_enc purgée proprement, dispose() sans fuite et zéro window.open', async () => {
  const driver = createDriver();
  const keyBackend = createMemoryGdriveKeyBackend();
  const ctrlHost = createControllableHost();

  setDeviceKv(driver, GDRIVE_SESSION_KV_KEY, {
    v: 2,
    alg: 'AES-GCM',
    keyId: GDRIVE_DEFAULT_AES_KEY_ID,
    ivB64: '!!!CORROMPU!!!',
    ctB64: 'not-valid-cipher',
    updatedAtMs: 12345,
  });

  const session = new GoogleDriveAuthSession({
    driver,
    keyBackend,
    clientId: 'client-public-123.apps.googleusercontent.com',
    redirectUri: 'https://cami.example.org/oauth/callback',
    host: ctrlHost.host,
  });

  try {
    const snap = await session.restoreSession();
    assert.equal(snap.connected, false);
    assert.equal(snap.state, 'auth_expired');
    assert.equal(snap.needsReconnectDrive, true);
    assert.equal(snap.lastErrorCode, 'GDRIVE_SESSION_CORRUPTED');
    assert.equal(getDeviceKv(driver, GDRIVE_SESSION_KV_KEY), undefined);

    const directLoad = await loadEncryptedGdriveSessionKv(driver, { backend: keyBackend });
    assert.deepEqual(directLoad, { payload: null, corrupted: false });

    assert.deepEqual(ctrlHost.getListenerCounts(), { visibility: 1, focus: 1, network: 1 });
    session.dispose();
    assert.deepEqual(ctrlHost.getListenerCounts(), { visibility: 0, focus: 0, network: 0 });
    assert.equal(session.getSnapshot().hasRefreshTimer, false);

    const afterDispose = await session.handleWakeUpCheck('focus');
    assert.equal(afterDispose.action, 'ignored_disposed');
    await assert.rejects(() => session.startInteractiveAuth(), /disposed/);

    for (const rel of [
      'src/data-engine/googleDriveKeyStore.ts',
      'src/data-engine/googleDriveOAuthHelpers.ts',
      'src/data-engine/googleDriveAuthSession.ts',
    ]) {
      const code = fs.readFileSync(path.resolve(rel), 'utf8');
      assert.equal(code.includes('window.open('), false, `window.open interdit dans ${rel}`);
      assert.equal(code.includes('localStorage.'), false, `localStorage interdit dans ${rel}`);
    }
  } finally {
    session.dispose();
    driver.close();
  }
});
