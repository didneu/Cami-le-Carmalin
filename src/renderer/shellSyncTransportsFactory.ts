/**
 * @file src/renderer/shellSyncTransportsFactory.ts
 * @description Fabrique paresseuse (`import()`) des transports de production `DeltaSync` (`P0.2`, `P1.1`) :
 *   - `SafLocalSyncTransport` (W3C FSA / Android SAF + store `IndexedDB` `fsa_handles`) ;
 *   - `GoogleDriveAuthSession` + `GoogleDriveSyncTransport` (`CryptoKey` `IndexedDB` + pont KV `DataWorker`) ;
 *   - `PowerAndSyncGovernor` (visibilité, réseau, batterie, cycle de vie navigateur).
 *   Zéro import statique des moteurs lourds au démarrage (`dist/assets/index-*.js < 500 Ko`).
 */

import type { JsonValue } from '../contracts/core.ts';
import type { SqlBindValue, SqlRow, SqlStorageDriver } from '../data-engine/sqlDriver.ts';
import type {
  SafDirectoryHandleLike,
  SafDirectoryPickerOptions,
  SafFileHandleLike,
  SafHostAdapter,
  SafIdbHandleStore,
  SafSaveFilePickerOptions,
} from '../data-engine/safLocalHelpers.ts';
import type { OAuthHostAdapter } from '../data-engine/googleDriveOAuthHelpers.ts';
import type { PowerBatteryManagerLike, PowerGovernorHostAdapter } from '../data-engine/powerGovernor.ts';
import type {
  LazyShellSyncProviders,
  ShellSyncAndProfileBridgeOptions,
  SyncKvDataPort,
} from './shellSyncAndProfileBridge.ts';

const SAF_IDB_NAME = 'cami_v2_saf_handles';
const SAF_IDB_STORE = 'fsa_handles';
const IDB_TIMEOUT_MS = 4_000;
const GDRIVE_PRELOAD_KV_KEYS = ['gdrive_session_enc', 'gdrive_oauth_pkce_pending'] as const;

export interface CreateLazyShellSyncOptionsParams {
  readonly dataPort: SyncKvDataPort;
  readonly win?: Window;
  readonly doc?: Document;
  readonly googleDriveClientId?: string;
  readonly googleDriveRedirectUri?: string;
  readonly now?: () => number;
}

function getWin(win?: Window): Window | undefined {
  return win ?? (typeof window !== 'undefined' ? window : undefined);
}

function getDoc(doc?: Document, win?: Window): Document | undefined {
  return doc ?? win?.document ?? (typeof document !== 'undefined' ? document : undefined);
}

function execIdb<T>(
  factory: IDBFactory,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    let db: IDBDatabase | null = null;
    const finish = (ok: boolean, val: unknown): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      db?.close();
      if (ok) resolve(val as T);
      else reject(val);
    };
    const timer = setTimeout(() => finish(false, new Error('Délai IndexedDB SAF dépassé.')), IDB_TIMEOUT_MS);
    const req = factory.open(SAF_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(SAF_IDB_STORE)) {
        req.result.createObjectStore(SAF_IDB_STORE);
      }
    };
    req.onerror = () => finish(false, req.error ?? new Error('Ouverture IndexedDB SAF échouée.'));
    req.onblocked = () => finish(false, new Error('IndexedDB SAF bloqué.'));
    req.onsuccess = () => {
      db = req.result;
      try {
        const tx = db.transaction(SAF_IDB_STORE, mode);
        const op = run(tx.objectStore(SAF_IDB_STORE));
        op.onerror = () => finish(false, op.error ?? new Error('Requête IndexedDB SAF échouée.'));
        tx.oncomplete = () => finish(true, op.result);
        tx.onerror = () => finish(false, tx.error ?? new Error('Transaction IndexedDB SAF échouée.'));
        tx.onabort = () => finish(false, tx.error ?? new Error('Transaction IndexedDB SAF annulée.'));
      } catch (err) {
        finish(false, err);
      }
    };
  });
}

function createBrowserSafIdbHandleStore(win?: Window): SafIdbHandleStore | undefined {
  const idb = (win as { indexedDB?: IDBFactory } | undefined)?.indexedDB ?? globalThis.indexedDB;
  if (!idb) return undefined;
  return {
    async getFsaHandle(id) {
      const val = await execIdb<unknown>(idb, 'readonly', (s) => s.get(id)).catch(() => null);
      return val && typeof val === 'object' ? (val as SafDirectoryHandleLike) : null;
    },
    async putFsaHandle(id, handle) {
      await execIdb(idb, 'readwrite', (s) => s.put(handle, id));
    },
    async deleteFsaHandle(id) {
      await execIdb(idb, 'readwrite', (s) => s.delete(id));
    },
    async getFsaFileHandle(id) {
      const val = await execIdb<unknown>(idb, 'readonly', (s) => s.get(id)).catch(() => null);
      return val && typeof val === 'object' ? (val as SafFileHandleLike) : null;
    },
    async putFsaFileHandle(id, handle) {
      await execIdb(idb, 'readwrite', (s) => s.put(handle, id));
    },
    async deleteFsaFileHandle(id) {
      await execIdb(idb, 'readwrite', (s) => s.delete(id));
    },
    async listFsaFileHandlesByPrefix(prefix) {
      const keys = await execIdb<IDBValidKey[]>(idb, 'readonly', (s) => s.getAllKeys()).catch(() => []);
      const results: Array<{ key: string; handle: SafFileHandleLike }> = [];
      for (const rawKey of keys) {
        if (typeof rawKey !== 'string' || !rawKey.startsWith(prefix)) continue;
        const val = await execIdb<unknown>(idb, 'readonly', (s) => s.get(rawKey)).catch(() => null);
        if (val && typeof val === 'object') {
          results.push({ key: rawKey, handle: val as SafFileHandleLike });
        }
      }
      return results;
    },
  };
}

function createBrowserSafHostAdapter(win?: Window, nowFn: () => number = Date.now): SafHostAdapter {
  const w = win as (Window & {
    showDirectoryPicker?: (opts?: SafDirectoryPickerOptions) => Promise<SafDirectoryHandleLike>;
    showSaveFilePicker?: (opts?: SafSaveFilePickerOptions) => Promise<SafFileHandleLike>;
  }) | undefined;
  return {
    showDirectoryPicker: w?.showDirectoryPicker
      ? (opts) => w.showDirectoryPicker!(opts)
      : undefined,
    showSaveFilePicker: w?.showSaveFilePicker
      ? (opts) => w.showSaveFilePicker!(opts)
      : undefined,
    isUserActivationActive: () => {
      const nav = w?.navigator as { userActivation?: { isActive?: boolean } } | undefined;
      return nav?.userActivation?.isActive === true;
    },
    now: nowFn,
  };
}

export interface KvBridgedSqlDriver extends SqlStorageDriver {
  flushPendingWrites(): Promise<void>;
}

/**
 * Pont synchrone `SqlStorageDriver` minimaliste sur `local_device_kv` pour héberger
 * `GoogleDriveAuthSession` sur le thread principal avec persistance Worker sérialisée et acquittée.
 */
export async function createKvBridgedSqlDriver(dataPort: SyncKvDataPort): Promise<KvBridgedSqlDriver> {
  const cache = new Map<string, string>();
  for (const key of GDRIVE_PRELOAD_KV_KEYS) {
    try {
      const val = await dataPort.getDeviceKv(key);
      if (val !== undefined && val !== null) cache.set(key, JSON.stringify(val));
    } catch {
      // Ignorer un échec transitoire de préchargement KV
    }
  }

  let writeChain: Promise<void> = Promise.resolve();
  let pendingWrites = 0;
  const enqueueWrite = (key: string, value: JsonValue): void => {
    pendingWrites += 1;
    writeChain = writeChain.then(async () => {
      try {
        await dataPort.setDeviceKv(key, value);
      } catch {
        // Éviter tout rejet non géré sur écriture pontée
      } finally {
        pendingWrites = Math.max(0, pendingWrites - 1);
      }
    });
  };

  const driver: KvBridgedSqlDriver = {
    exec(sql: string, params: readonly SqlBindValue[] = []): void {
      const norm = sql.trim().toUpperCase();
      const key = typeof params[0] === 'string' ? params[0] : '';
      if (!key) return;
      if (norm.startsWith('INSERT INTO LOCAL_DEVICE_KV')) {
        const rawJson = typeof params[1] === 'string' ? params[1] : 'null';
        cache.set(key, rawJson);
        try {
          const parsed = JSON.parse(rawJson) as JsonValue;
          enqueueWrite(key, parsed);
        } catch {
          // Valeur non sérialisable ignorée
        }
      } else if (norm.startsWith('DELETE FROM LOCAL_DEVICE_KV')) {
        cache.delete(key);
        enqueueWrite(key, null);
      }
    },
    query<T extends SqlRow = SqlRow>(sql: string, params: readonly SqlBindValue[] = []): T[] {
      const one = driver.queryOne<T>(sql, params);
      return one ? [one] : [];
    },
    queryOne<T extends SqlRow = SqlRow>(sql: string, params: readonly SqlBindValue[] = []): T | null {
      const key = typeof params[0] === 'string' ? params[0] : '';
      if (!key || !cache.has(key)) return null;
      const norm = sql.trim().toUpperCase();
      if (norm.includes('SELECT VALUE_JSON')) {
        return { value_json: cache.get(key) ?? '' } as unknown as T;
      }
      if (norm.includes('SELECT KEY')) {
        return { key } as unknown as T;
      }
      return null;
    },
    transaction<T>(fn: () => T): T {
      return fn();
    },
    getUserVersion: () => 1,
    setUserVersion: () => undefined,
    quickCheck: () => 'ok',
    close: () => {
      cache.clear();
    },
    async flushPendingWrites(): Promise<void> {
      for (let pass = 0; pass < 32; pass += 1) {
        const current = writeChain;
        await current;
        if (pendingWrites === 0 && writeChain === current) break;
      }
    },
  };
  return driver;
}

function createBrowserOAuthHostAdapter(
  win: Window | undefined,
  doc: Document | undefined,
  browserOAuth: {
    openGoogleDriveBrowserPopup: typeof import('./googleDriveBrowserOAuth.ts').openGoogleDriveBrowserPopup;
    requestGoogleDriveSilentTokenInBrowser: typeof import('./googleDriveBrowserOAuth.ts').requestGoogleDriveSilentTokenInBrowser;
  },
  redirectUri: string
): OAuthHostAdapter {
  return {
    openInteractivePopup: win
      ? ({ authUrl, state }) =>
          browserOAuth.openGoogleDriveBrowserPopup({
            win,
            authUrl,
            expectedState: state,
          })
      : undefined,
    requestSilentToken:
      win && doc
        ? ({ clientId, scope, loginHint, signal }) =>
            browserOAuth.requestGoogleDriveSilentTokenInBrowser({
              win,
              doc,
              clientId,
              redirectUri,
              scope,
              loginHint,
              signal,
            })
        : undefined,
    isOnline: () => (win?.navigator ? win.navigator.onLine !== false : true),
    isHidden: () => (doc ? doc.hidden === true : false),
    subscribeVisibility: doc
      ? (listener) => {
          const handler = () => listener(doc.hidden === true);
          doc.addEventListener('visibilitychange', handler);
          return () => doc.removeEventListener('visibilitychange', handler);
        }
      : undefined,
    subscribeFocus: typeof win?.addEventListener === 'function'
      ? (listener) => {
          win.addEventListener('focus', listener);
          return () => win.removeEventListener('focus', listener);
        }
      : undefined,
    subscribeNetwork: typeof win?.addEventListener === 'function'
      ? (listener) => {
          const onOnline = () => listener(true);
          const onOffline = () => listener(false);
          win.addEventListener('online', onOnline);
          win.addEventListener('offline', onOffline);
          return () => {
            win.removeEventListener('online', onOnline);
            win.removeEventListener('offline', onOffline);
          };
        }
      : undefined,
    fetchImpl: typeof fetch === 'function' ? fetch.bind(globalThis) : undefined,
  };
}

function createBrowserPowerHostAdapter(win?: Window, doc?: Document): PowerGovernorHostAdapter {
  const nav = win?.navigator as (Navigator & {
    getBattery?: () => Promise<PowerBatteryManagerLike>;
  }) | undefined;
  return {
    isHidden: () => (doc ? doc.hidden === true : false),
    isOnline: () => (win?.navigator ? win.navigator.onLine !== false : true),
    getBattery: nav?.getBattery
      ? async () => {
          try {
            return await nav.getBattery!();
          } catch {
            return null;
          }
        }
      : undefined,
    setLowPowerAttribute: doc?.documentElement
      ? (active) => {
          if (active) doc.documentElement.setAttribute('data-low-power', 'true');
          else doc.documentElement.removeAttribute('data-low-power');
        }
      : undefined,
    subscribeVisibility: doc
      ? (listener) => {
          const handler = () => listener(doc.hidden === true);
          doc.addEventListener('visibilitychange', handler);
          return () => doc.removeEventListener('visibilitychange', handler);
        }
      : undefined,
    subscribeNetwork: typeof win?.addEventListener === 'function'
      ? (listener) => {
          const onOnline = () => listener(true);
          const onOffline = () => listener(false);
          win.addEventListener('online', onOnline);
          win.addEventListener('offline', onOffline);
          return () => {
            win.removeEventListener('online', onOnline);
            win.removeEventListener('offline', onOffline);
          };
        }
      : undefined,
    subscribeLifecycle: typeof win?.addEventListener === 'function'
      ? (listener) => {
          const onSleep = () => listener('sleep');
          const onWake = () => listener('wake');
          win.addEventListener('pagehide', onSleep);
          win.addEventListener('pageshow', onWake);
          return () => {
            win.removeEventListener('pagehide', onSleep);
            win.removeEventListener('pageshow', onWake);
          };
        }
      : undefined,
  };
}

function resolveGoogleDriveRedirectUri(win?: Window, override?: string): string {
  if (override && override.trim().length > 0) return override.trim();
  if (win?.location?.origin && win.location.origin !== 'null') {
    const rawPath = win.location.pathname || '/';
    const canonicalPath = rawPath.replace(/\/index\.html$/i, '/');
    return `${win.location.origin}${canonicalPath || '/'}`;
  }
  return 'http://localhost:3000/';
}

/**
 * Construit les options `syncOptions` paresseuses câblées depuis `src/appEntry.ts` :
 * aucun transport n'est importé ni instancié tant qu'il n'est pas réellement sollicité.
 */
export function createLazyShellSyncOptions(
  params: CreateLazyShellSyncOptionsParams
): Partial<ShellSyncAndProfileBridgeOptions> {
  const win = getWin(params.win);
  const doc = getDoc(params.doc, win);
  const nowFn = params.now ?? Date.now;

  const lazyProviders: LazyShellSyncProviders = {
    pickLocalDirectoryNow: (): Promise<SafDirectoryHandleLike> => {
      const w = win as (Window & {
        showDirectoryPicker?: (opts?: SafDirectoryPickerOptions) => Promise<SafDirectoryHandleLike>;
      }) | undefined;
      const picker = w?.showDirectoryPicker;
      if (typeof picker !== 'function') {
        const err = new Error('FSA showDirectoryPicker is not supported by host.');
        (err as { code?: string }).code = 'SAF_UNSUPPORTED_BROWSER';
        return Promise.reject(err);
      }
      let pending: Promise<SafDirectoryHandleLike>;
      try {
        pending = picker.call(w, { id: 'cami_carmalin_root', mode: 'readwrite' });
      } catch (syncErr) {
        pending = Promise.reject(syncErr);
      }
      return pending.catch((err) => {
        const name = err && typeof err === 'object' ? String((err as { name?: unknown }).name ?? '') : '';
        if (err instanceof TypeError || name === 'NotSupportedError' || name === 'InvalidArgumentError') {
          return picker.call(w, { mode: 'readwrite' });
        }
        throw err;
      });
    },

    loadSafTransport: async () => {
      const [{ SafLocalSyncTransport }, { PRIMARY_SAF_DIR_HANDLE_KEY }] = await Promise.all([
        import('../data-engine/safLocalTransport.ts'),
        import('../data-engine/safLocalHelpers.ts'),
      ]);
      const idbStore = createBrowserSafIdbHandleStore(win);
      const transport = new SafLocalSyncTransport({
        idbStore,
        host: createBrowserSafHostAdapter(win, nowFn),
      });
      const persisted = await idbStore?.getFsaHandle(PRIMARY_SAF_DIR_HANDLE_KEY).catch(() => null);
      if (persisted) await transport.setRootHandle(persisted, false).catch(() => undefined);
      return transport;
    },

    loadGoogleDrive: async () => {
      const browserOAuth = await import('./googleDriveBrowserOAuth.ts');
      const clientId = await browserOAuth.loadRuntimeGoogleDriveClientId({
        override: params.googleDriveClientId,
        baseUrl: win?.location?.href,
      });
      if (!clientId) return null;
      const [{ GoogleDriveAuthSession }, { GoogleDriveSyncTransport }, { createIndexedDbGdriveKeyBackend, createMemoryGdriveKeyBackend }] =
        await Promise.all([
          import('../data-engine/googleDriveAuthSession.ts'),
          import('../data-engine/googleDriveTransport.ts'),
          import('../data-engine/googleDriveKeyStore.ts'),
        ]);
      const kvDriver = await createKvBridgedSqlDriver(params.dataPort);
      const idb = (win as { indexedDB?: IDBFactory } | undefined)?.indexedDB ?? globalThis.indexedDB;
      const keyBackend = idb
        ? createIndexedDbGdriveKeyBackend({ indexedDb: idb })
        : createMemoryGdriveKeyBackend();
      const redirectUri = resolveGoogleDriveRedirectUri(win, params.googleDriveRedirectUri);
      const authSession = new GoogleDriveAuthSession({
        driver: kvDriver,
        clientId,
        redirectUri,
        keyBackend,
        host: createBrowserOAuthHostAdapter(win, doc, browserOAuth, redirectUri),
        fetchAccountIdentityOnSignIn: true,
        now: nowFn,
      });
      const search = win?.location?.search ?? '';
      const hash = win?.location?.hash ?? '';
      const hasOAuthReturn =
        (search.includes('state=') || hash.includes('state=')) &&
        (search.includes('code=') || hash.includes('access_token=') || search.includes('access_token='));
      if (hasOAuthReturn) {
        await authSession.consumeOAuthCallback({ search, hash }).catch(() => undefined);
        browserOAuth.stripOAuthParamsFromLocation(win);
      }
      const transport = new GoogleDriveSyncTransport({
        authSession,
        fetchImpl: typeof fetch === 'function' ? fetch.bind(globalThis) : undefined,
        now: nowFn,
      });
      return { authSession, transport };
    },

    loadPowerGovernor: async () => {
      const { PowerAndSyncGovernor } = await import('../data-engine/powerGovernor.ts');
      return new PowerAndSyncGovernor({
        now: nowFn,
        host: createBrowserPowerHostAdapter(win, doc),
      });
    },
  };

  return { lazyProviders };
}
