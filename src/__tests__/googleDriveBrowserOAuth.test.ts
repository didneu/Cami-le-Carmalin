/**
 * @file src/__tests__/googleDriveBrowserOAuth.test.ts
 * @description Tests unitaires et d'intégration du connecteur OAuth2 Google Drive navigateur
 *   (`googleDriveBrowserOAuth.ts` — Option 2 Temps 1, zéro Firebase, zéro secret client) :
 *   - Priorité de résolution : override > ./cami-config.json > envClientId > '' ;
 *   - Rejet défensif des JSON invalides / 404 / hors-ligne / protocole file: ;
 *   - Popup navigateur (vérification stricte origin + source + state), anti-redirection en iframe ;
 *   - Relais postMessage même origine + nettoyage barre d'adresse ;
 *   - Intégration GoogleDriveAuthSession (responseType='token' en popup, PKCE 'code' conservé hors popup)
 *     et notification 4B sans boucle dans ShellSyncAndProfileBridge quand Drive n'est pas activé.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import { createMemoryGdriveKeyBackend } from '../data-engine/googleDriveKeyStore.ts';
import { GoogleDriveAuthSession } from '../data-engine/googleDriveAuthSession.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createProgressBus } from '../kernel/progressBus.ts';
import { createQueryBus } from '../kernel/queryAndUiBus.ts';
import { createUserContext } from '../kernel/userContext.ts';
import {
  loadRuntimeGoogleDriveClientId,
  openGoogleDriveBrowserPopup,
  parseRuntimeGoogleDriveConfig,
  relayBrowserGoogleDriveOAuthCallbackIfPresent,
} from '../renderer/googleDriveBrowserOAuth.ts';
import { createShellSyncAndProfileBridge } from '../renderer/shellSyncAndProfileBridge.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import { createNodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function createMockWindowForPopup(options?: {
  readonly origin?: string;
  readonly pathname?: string;
  readonly insideIframe?: boolean;
  readonly userAgent?: string;
  readonly blockPopup?: boolean;
  readonly online?: boolean;
}) {
  const origin = options?.origin ?? 'https://app.example.org';
  const pathname = options?.pathname ?? '/cami/';
  const listeners = new Map<string, Set<(ev: MessageEvent) => void>>();
  const assignedUrls: string[] = [];
  let popupClosed = false;
  let openedUrl: string | null = null;
  let popupCloseCalled = false;

  const popupWin = {
    get closed() {
      return popupClosed;
    },
    location: { origin: 'https://accounts.google.com', search: '', hash: '' },
    close: () => {
      popupClosed = true;
      popupCloseCalled = true;
    },
  };

  const fakeWin: Record<string, unknown> = {
    location: {
      origin,
      pathname,
      href: `${origin}${pathname}`,
      search: '',
      hash: '',
      assign: (url: string) => {
        assignedUrls.push(url);
      },
    },
    navigator: {
      onLine: options?.online ?? true,
      userAgent: options?.userAgent ?? 'Mozilla/5.0 (X11; Linux x86_64)',
    },
    document: { title: 'Cami le Carmalin' },
    history: {
      replaceState: (_state: unknown, _title: string, _url?: string) => undefined,
    },
    open: (url: string) => {
      openedUrl = url;
      return options?.blockPopup ? null : popupWin;
    },
    addEventListener: (type: string, fn: (ev: MessageEvent) => void) => {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener: (type: string, fn: (ev: MessageEvent) => void) => {
      listeners.get(type)?.delete(fn);
    },
  };
  fakeWin.self = fakeWin;
  fakeWin.top = options?.insideIframe ? {} : fakeWin;

  return {
    win: fakeWin as unknown as Window,
    popupWin,
    getOpenedUrl: () => openedUrl,
    getAssignedUrls: () => assignedUrls,
    isPopupCloseCalled: () => popupCloseCalled,
    setPopupClosed: (next: boolean) => {
      popupClosed = next;
    },
    emitMessage: (ev: { origin: string; source?: unknown; data: unknown }) => {
      const fns = listeners.get('message');
      if (!fns) return;
      for (const fn of [...fns]) fn(ev as MessageEvent);
    },
  };
}

test('parseRuntimeGoogleDriveConfig & loadRuntimeGoogleDriveClientId — priorité cami-config.json > env et validation stricte', async () => {
  assert.deepEqual(parseRuntimeGoogleDriveConfig(null), {});
  assert.deepEqual(parseRuntimeGoogleDriveConfig([]), {});
  assert.deepEqual(parseRuntimeGoogleDriveConfig({ googleDriveClientId: 'bad id with spaces' }), {});
  assert.deepEqual(parseRuntimeGoogleDriveConfig({ googleDriveClientId: 'short' }), {});
  assert.deepEqual(
    parseRuntimeGoogleDriveConfig({ googleDriveClientId: '12345678-abc.apps.googleusercontent.com' }),
    { googleDriveClientId: '12345678-abc.apps.googleusercontent.com' }
  );

  // 1) override explicite prioritaire sans fetch
  let fetchCalled = 0;
  const fromOverride = await loadRuntimeGoogleDriveClientId({
    override: '99999999-override.apps.googleusercontent.com',
    envClientId: '11111111-env.apps.googleusercontent.com',
    baseUrl: 'https://mon-domaine.fr/cami/',
    fetchImpl: async () => {
      fetchCalled += 1;
      return new Response('{}', { status: 200 });
    },
  });
  assert.equal(fromOverride, '99999999-override.apps.googleusercontent.com');
  assert.equal(fetchCalled, 0);

  // 2) ./cami-config.json prioritaire sur envClientId
  let requestedUrl = '';
  const fromConfig = await loadRuntimeGoogleDriveClientId({
    envClientId: '11111111-env.apps.googleusercontent.com',
    baseUrl: 'https://mon-domaine.fr/cami/index.html',
    fetchImpl: async (input) => {
      requestedUrl = String(input);
      return new Response(
        JSON.stringify({ googleDriveClientId: '22222222-selfhost.apps.googleusercontent.com' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    },
  });
  assert.equal(requestedUrl, 'https://mon-domaine.fr/cami/cami-config.json');
  assert.equal(fromConfig, '22222222-selfhost.apps.googleusercontent.com');

  // 3) 404 ou JSON invalide -> repli silencieux sur envClientId
  const fromEnvFallback = await loadRuntimeGoogleDriveClientId({
    envClientId: '11111111-env.apps.googleusercontent.com',
    baseUrl: 'https://officiel.example.org/',
    fetchImpl: async () => new Response('Not Found', { status: 404 }),
  });
  assert.equal(fromEnvFallback, '11111111-env.apps.googleusercontent.com');

  // 4) Ni config ni env + protocole file: -> '' sans fetch ni erreur
  let fileFetchCalls = 0;
  const fromFile = await loadRuntimeGoogleDriveClientId({
    baseUrl: 'file:///home/user/cami/index.html',
    fetchImpl: async () => {
      fileFetchCalls += 1;
      return new Response('{}', { status: 200 });
    },
  });
  assert.equal(fromFile, '');
  assert.equal(fileFetchCalls, 0);
});

test('openGoogleDriveBrowserPopup — filtre strict origin/source/state, résout grant et bloque location.assign en iframe', async () => {
  const mock = createMockWindowForPopup({ origin: 'https://app.example.org', insideIframe: true });
  const pending = openGoogleDriveBrowserPopup({
    win: mock.win,
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=test&state=st_ok_123',
    expectedState: 'st_ok_123',
    timeoutMs: 2_000,
    pollIntervalMs: 50,
  });

  // Tentatives invalides : mauvaise origine, mauvaise source, mauvais state -> ignorées
  mock.emitMessage({
    origin: 'https://evil.example.net',
    source: mock.popupWin,
    data: { state: 'st_ok_123', access_token: 'ya29.evil_origin' },
  });
  mock.emitMessage({
    origin: 'https://app.example.org',
    source: {},
    data: { state: 'st_ok_123', access_token: 'ya29.evil_source' },
  });
  mock.emitMessage({
    origin: 'https://app.example.org',
    source: mock.popupWin,
    data: { state: 'wrong_state', access_token: 'ya29.evil_state' },
  });

  // Message légitime : même origine + même popup + bon state
  mock.emitMessage({
    origin: 'https://app.example.org',
    source: mock.popupWin,
    data: { state: 'st_ok_123', access_token: 'ya29.valid_popup_token', expires_in: '3600' },
  });

  const grant = await pending;
  assert.equal(grant.accessToken, 'ya29.valid_popup_token');
  assert.equal(grant.expiresInSec, 3600);
  assert.equal(mock.isPopupCloseCalled(), true);
  assert.ok(mock.getOpenedUrl()?.startsWith('https://accounts.google.com/'));

  // Popup bloquée dans une iframe (même sur UA mobile) -> JAMAIS de location.assign
  const blockedIframe = createMockWindowForPopup({
    insideIframe: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Mobile)',
    blockPopup: true,
  });
  await assert.rejects(
    () =>
      openGoogleDriveBrowserPopup({
        win: blockedIframe.win,
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=test&state=st2',
        expectedState: 'st2',
      }),
    /fenêtres surgissantes/i
  );
  assert.equal(blockedIframe.getAssignedUrls().length, 0);
});

test('relayBrowserGoogleDriveOAuthCallbackIfPresent — relaie à opener sur même origine et nettoie URL', () => {
  const posted: Array<{ data: unknown; targetOrigin: string }> = [];
  let replacedPath: string | null = null;
  let closed = false;
  const opener = {
    postMessage: (data: unknown, targetOrigin: string) => {
      posted.push({ data, targetOrigin });
    },
  };
  const fakePopupWin = {
    opener,
    parent: null,
    location: {
      origin: 'https://mon-domaine.fr',
      pathname: '/cami/',
      search: '',
      hash: '#state=st_relay_1&access_token=ya29.relayed_token&expires_in=3600',
    },
    document: { title: 'Cami' },
    history: {
      replaceState: (_s: unknown, _t: string, url: string) => {
        replacedPath = url;
      },
    },
    close: () => {
      closed = true;
    },
  } as unknown as Window;

  const relayed = relayBrowserGoogleDriveOAuthCallbackIfPresent(fakePopupWin);
  assert.equal(relayed, true);
  assert.equal(posted.length, 1);
  assert.equal(posted[0]!.targetOrigin, 'https://mon-domaine.fr');
  assert.equal((posted[0]!.data as Record<string, string>).access_token, 'ya29.relayed_token');
  assert.equal(replacedPath, '/cami/');
  assert.equal(closed, true);
});

test('GoogleDriveAuthSession + ShellSyncAndProfileBridge — popup token chiffré & notification 4B sans boucle', async () => {
  // 1) GoogleDriveAuthSession utilise response_type=token par défaut quand openInteractivePopup est fourni
  const driver = createNodeSqliteTestDriver();
  initializeCanonicalDatabase(driver);
  const keyBackend = createMemoryGdriveKeyBackend();
  let capturedUrl = '';
  const session = new GoogleDriveAuthSession({
    driver,
    clientId: '12345678-test.apps.googleusercontent.com',
    redirectUri: 'https://app.example.org/cami/',
    keyBackend,
    now: () => 1_766_600_000_000,
    host: {
      openInteractivePopup: async ({ authUrl, responseType }) => {
        capturedUrl = authUrl;
        assert.equal(responseType, 'token');
        return {
          accessToken: 'ya29.popup_encrypted_ok',
          expiresInSec: 3600,
          accountEmail: 'demo@example.org',
        };
      },
    },
  });

  await session.startInteractiveAuth();
  assert.ok(capturedUrl.includes('response_type=token'));
  assert.equal(session.getSnapshot().connected, true);
  assert.equal(session.getSnapshot().accountEmail, 'demo@example.org');
  session.dispose();
  driver.close();

  // 2) Sans Client ID (loadGoogleDrive -> null), connectGoogleDrive affiche une notif 4B sans ré-ouvrir la modale
  const pushedNotifs: Array<{ level: string; titleKey: string; whyKey?: string; howToUnblockKey?: string }> = [];
  let openGlobalCalls = 0;
  const bridgeDriver = createNodeSqliteTestDriver();
  const workerDriver: DataWorkerDriverLike = {
    exec: (sql, params) => bridgeDriver.exec(sql, params),
    query: (sql, params) => bridgeDriver.query(sql, params),
    queryOne: (sql, params) => bridgeDriver.queryOne(sql, params),
    transaction: (fn) => bridgeDriver.transaction(fn),
    getUserVersion: () => bridgeDriver.getUserVersion(),
    setUserVersion: (v) => bridgeDriver.setUserVersion(v),
    quickCheck: () => bridgeDriver.quickCheck(),
    close: () => {},
    writePreMigrationSnapshot: async () => 'cami_pre_migration_v0.sqlite',
    restorePreMigrationSnapshot: async () => true,
  };
  let workerPort!: WorkerPortLike;
  const workerController = createDataWorkerController({
    openDriver: async () => workerDriver,
    postMessage: (msg) => {
      workerPort.onmessage?.({ data: msg });
    },
  });
  workerPort = {
    onmessage: null,
    onerror: null,
    postMessage: (msg) => {
      void workerController.handleRequest(msg as DataWorkerRequest).then((res) => {
        queueMicrotask(() => workerPort.onmessage?.({ data: res }));
      });
    },
    terminate: () => {},
  };
  const dataClient = createDataWorkerClient({ workerFactory: () => workerPort });
  await dataClient.init('test-browser-oauth.sqlite3');
  const queryBus = createQueryBus({ dataPort: dataClient });
  const commandBus = createCommandBus({
    dataPort: dataClient,
    entitlementGate: createEntitlementGate(),
    userContext: createUserContext(),
  });
  const progressBus = createProgressBus();
  const mockNotificationStack: NotificationStackController = {
    element: {} as HTMLDivElement,
    push: (item) => {
      pushedNotifs.push({
        level: item.level,
        titleKey: item.titleKey,
        whyKey: item.whyKey,
        howToUnblockKey: item.howToUnblockKey,
      });
      return item.id ?? 'mock-notif';
    },
    dismiss: () => true,
    clearAll: () => undefined,
    getActive: () => [],
    mount: () => undefined,
    unmount: () => undefined,
  };
  const bridge = createShellSyncAndProfileBridge({
    dataPort: dataClient,
    commandBus,
    queryBus,
    progressBus,
    lazyProviders: {
      loadGoogleDrive: async () => null,
    },
    notificationStack: mockNotificationStack,
    onOpenGlobalModal: async () => {
      openGlobalCalls += 1;
    },
  });

  await bridge.connectGoogleDrive();
  assert.equal(openGlobalCalls, 0, 'connectGoogleDrive ne doit plus ré-ouvrir la Modale 1 en boucle');
  assert.equal(pushedNotifs.length, 1);
  assert.equal(pushedNotifs[0]!.level, 'blocked');
  assert.equal(pushedNotifs[0]!.titleKey, 'sync.drive_not_configured_title');
  assert.equal(pushedNotifs[0]!.whyKey, 'sync.drive_not_configured_why');
  assert.equal(pushedNotifs[0]!.howToUnblockKey, 'sync.drive_not_configured_how');
  bridge.dispose();
  progressBus.dispose();
  dataClient.terminate();
  bridgeDriver.close();

  // 3) Vérifier aussi public/sw.js pour la règle Network-First sur cami-config.json
  const swContent = fs.readFileSync(path.join(process.cwd(), 'public', 'sw.js'), 'utf8');
  assert.equal(swContent.includes('/cami-config.json'), true);
});
