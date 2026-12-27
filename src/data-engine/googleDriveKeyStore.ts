/**
 * @file src/data-engine/googleDriveKeyStore.ts
 * @description `CryptoKey` `AES-GCM-256` non-extractable en `IndexedDB` (injectable) et
 *   chiffrement `v2` de `local_device_kv.gdrive_session_enc` (`§12.3`, lot `4.1d.4`, Worker).
 */

import type { JsonObject } from '../contracts/core.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';
import { deleteDeviceKv, getDeviceKv, setDeviceKv } from './spacesRepository.ts';

export const GDRIVE_SESSION_KV_KEY = 'gdrive_session_enc';
export const GDRIVE_SESSION_ENVELOPE_VERSION = 2 as const;
export const GDRIVE_DEFAULT_AES_KEY_ID = 'gdrive_device_aes_gcm_256_v2';
export const GDRIVE_KEYSTORE_IDB_NAME = 'cami_v2_gdrive_keystore';
export const GDRIVE_KEYSTORE_IDB_STORE = 'crypto_keys';
export const GDRIVE_GCM_IV_BYTES = 12;

const DEFAULT_IDB_TIMEOUT_MS = 5_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface GdriveCryptoKeyBackend {
  getKey(keyId: string): Promise<CryptoKey | null>;
  putKey(keyId: string, key: CryptoKey): Promise<void>;
  deleteKey(keyId: string): Promise<void>;
}

export interface GdriveEncryptedSessionEnvelope extends JsonObject {
  readonly v: typeof GDRIVE_SESSION_ENVELOPE_VERSION;
  readonly alg: 'AES-GCM';
  readonly keyId: string;
  readonly ivB64: string;
  readonly ctB64: string;
  readonly updatedAtMs: number;
}

export interface GdriveSessionTokenPayload {
  readonly accessToken: string;
  readonly refreshToken?: string;
  readonly tokenType: string;
  readonly scope: string;
  readonly expiresAtMs: number;
  readonly issuedAtMs: number;
  readonly accountEmail?: string;
  readonly accountDisplayName?: string;
  readonly accountUserId?: string;
  readonly authExpired?: boolean;
  readonly lastErrorCode?: string;
}

export interface GdriveKeyStoreOptions {
  readonly backend: GdriveCryptoKeyBackend;
  readonly keyId?: string;
  readonly nowMs?: number;
}

export interface LoadGdriveSessionKvResult {
  readonly payload: GdriveSessionTokenPayload | null;
  readonly corrupted: boolean;
}

function optStr(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  return s.length > 0 ? s : undefined;
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto API (crypto.subtle) indisponible.');
  return subtle;
}

export function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.buffer instanceof ArrayBuffer && bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + 0x8000)));
  }
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = optStr(b64);
  if (!clean) throw new Error('Chaîne Base64 vide.');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function createMemoryGdriveKeyBackend(): GdriveCryptoKeyBackend {
  const keys = new Map<string, CryptoKey>();
  return {
    getKey: async (id) => keys.get(id) ?? null,
    putKey: async (id, key) => {
      keys.set(id, key);
    },
    deleteKey: async (id) => {
      keys.delete(id);
    },
  };
}

function execIdbKeyOp<T>(
  factory: IDBFactory,
  dbName: string,
  storeName: string,
  timeoutMs: number,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let done = false;
    let db: IDBDatabase | null = null;
    const end = (ok: boolean, val: unknown): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      db?.close();
      if (ok) resolve(val as T);
      else reject(val);
    };
    const timer = setTimeout(() => end(false, new Error(`Délai IndexedDB (${timeoutMs} ms).`)), timeoutMs);
    (timer as unknown as { unref?: () => void })?.unref?.();

    const openReq = factory.open(dbName, 1);
    openReq.onupgradeneeded = () => {
      if (!openReq.result.objectStoreNames.contains(storeName)) openReq.result.createObjectStore(storeName);
    };
    openReq.onerror = () => end(false, openReq.error ?? new Error('Échec IndexedDB.'));
    openReq.onblocked = () => end(false, new Error('IndexedDB bloqué.'));
    openReq.onsuccess = () => {
      db = openReq.result;
      try {
        const tx = db.transaction(storeName, mode);
        const req = run(tx.objectStore(storeName));
        req.onerror = () => end(false, req.error ?? new Error('Erreur requête IndexedDB.'));
        tx.oncomplete = () => end(true, req.result);
        tx.onerror = () => end(false, tx.error ?? new Error('Erreur transaction IndexedDB.'));
        tx.onabort = () => end(false, tx.error ?? new Error('Transaction IndexedDB annulée.'));
      } catch (err) {
        end(false, err);
      }
    };
  });
}

/** Backend `IndexedDB` dédié persistant la `CryptoKey` non-extractable par appareil. */
export function createIndexedDbGdriveKeyBackend(options?: {
  readonly dbName?: string;
  readonly storeName?: string;
  readonly indexedDb?: IDBFactory;
  readonly timeoutMs?: number;
}): GdriveCryptoKeyBackend {
  const dbName = optStr(options?.dbName) ?? GDRIVE_KEYSTORE_IDB_NAME;
  const storeName = optStr(options?.storeName) ?? GDRIVE_KEYSTORE_IDB_STORE;
  const timeoutMs = Math.max(500, Math.trunc(options?.timeoutMs ?? DEFAULT_IDB_TIMEOUT_MS));
  const idb = (): IDBFactory => {
    const f = options?.indexedDb ?? globalThis.indexedDB;
    if (!f) throw new Error('IndexedDB indisponible.');
    return f;
  };
  return {
    getKey: async (keyId) => {
      const v = await execIdbKeyOp<unknown>(idb(), dbName, storeName, timeoutMs, 'readonly', (s) => s.get(keyId));
      return v && typeof v === 'object' ? (v as CryptoKey) : null;
    },
    putKey: async (keyId, key) => {
      await execIdbKeyOp(idb(), dbName, storeName, timeoutMs, 'readwrite', (s) => s.put(key, keyId));
    },
    deleteKey: async (keyId) => {
      await execIdbKeyOp(idb(), dbName, storeName, timeoutMs, 'readwrite', (s) => s.delete(keyId));
    },
  };
}

export async function generateNonExtractableGdriveAesKey(): Promise<CryptoKey> {
  const key = await getSubtle().generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  if (key.extractable) throw new Error('CryptoKey AES-GCM-256 non-extractable requise.');
  return key;
}

export async function getOrCreateGdriveAesKey(
  backend: GdriveCryptoKeyBackend,
  options?: { readonly keyId?: string; readonly createIfMissing?: boolean }
): Promise<CryptoKey | null> {
  const keyId = optStr(options?.keyId) ?? GDRIVE_DEFAULT_AES_KEY_ID;
  const existing = await backend.getKey(keyId);
  if (existing) {
    if (existing.extractable) throw new Error('Clé locale refusée (extractable).');
    return existing;
  }
  if (!options?.createIfMissing) return null;
  const key = await generateNonExtractableGdriveAesKey();
  await backend.putKey(keyId, key);
  return key;
}

function normalizePayload(raw: unknown): GdriveSessionTokenPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const accessToken = optStr(o.accessToken) ?? '';
  const authExpired = o.authExpired === true;
  if ((!accessToken && !authExpired) || !Number.isFinite(o.expiresAtMs) || !Number.isFinite(o.issuedAtMs)) {
    return null;
  }
  const out: Record<string, unknown> = {
    accessToken,
    tokenType: optStr(o.tokenType) ?? 'Bearer',
    scope: optStr(o.scope) ?? '',
    expiresAtMs: Math.trunc(o.expiresAtMs as number),
    issuedAtMs: Math.trunc(o.issuedAtMs as number),
  };
  for (const k of ['refreshToken', 'accountEmail', 'accountDisplayName', 'accountUserId', 'lastErrorCode']) {
    const v = optStr(o[k]);
    if (v) out[k] = v;
  }
  if (authExpired) out.authExpired = true;
  return out as unknown as GdriveSessionTokenPayload;
}

export async function encryptGdriveSessionPayload(
  payload: GdriveSessionTokenPayload,
  options: GdriveKeyStoreOptions
): Promise<GdriveEncryptedSessionEnvelope> {
  const keyId = optStr(options.keyId) ?? GDRIVE_DEFAULT_AES_KEY_ID;
  const key = await getOrCreateGdriveAesKey(options.backend, { keyId, createIfMissing: true });
  if (!key) throw new Error('CryptoKey AES-GCM-256 indisponible.');
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(GDRIVE_GCM_IV_BYTES));
  const cipher = await getSubtle().encrypt(
    { name: 'AES-GCM', iv: toExactArrayBuffer(iv) },
    key,
    toExactArrayBuffer(encoder.encode(JSON.stringify(payload)))
  );
  return {
    v: GDRIVE_SESSION_ENVELOPE_VERSION,
    alg: 'AES-GCM',
    keyId,
    ivB64: bytesToBase64(iv),
    ctB64: bytesToBase64(new Uint8Array(cipher)),
    updatedAtMs: Math.trunc(options.nowMs ?? Date.now()),
  };
}

/** Déchiffre une enveloppe `v2` `gdrive_session_enc` (`null` sur corruption ou clé absente). */
export async function decryptGdriveSessionPayload(
  envelope: unknown,
  options: Pick<GdriveKeyStoreOptions, 'backend' | 'keyId'>
): Promise<GdriveSessionTokenPayload | null> {
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) return null;
  const o = envelope as Record<string, unknown>;
  const envKeyId = optStr(o.keyId);
  const ivB64 = optStr(o.ivB64);
  const ctB64 = optStr(o.ctB64);
  if (o.v !== GDRIVE_SESSION_ENVELOPE_VERSION || o.alg !== 'AES-GCM' || !envKeyId || !ivB64 || !ctB64) {
    return null;
  }
  try {
    const key = await getOrCreateGdriveAesKey(options.backend, {
      keyId: optStr(options.keyId) ?? envKeyId,
      createIfMissing: false,
    });
    if (!key) return null;
    const iv = base64ToBytes(ivB64);
    const ct = base64ToBytes(ctB64);
    if (iv.byteLength !== GDRIVE_GCM_IV_BYTES || ct.byteLength < 16) return null;
    const plain = await getSubtle().decrypt(
      { name: 'AES-GCM', iv: toExactArrayBuffer(iv) },
      key,
      toExactArrayBuffer(ct)
    );
    return normalizePayload(JSON.parse(decoder.decode(new Uint8Array(plain))));
  } catch {
    return null;
  }
}

export async function saveEncryptedGdriveSessionKv(
  driver: SqlStorageDriver,
  payload: GdriveSessionTokenPayload,
  options: GdriveKeyStoreOptions
): Promise<GdriveEncryptedSessionEnvelope> {
  const nowMs = Math.trunc(options.nowMs ?? Date.now());
  const envelope = await encryptGdriveSessionPayload(payload, { ...options, nowMs });
  setDeviceKv(driver, GDRIVE_SESSION_KV_KEY, envelope, nowMs);
  return envelope;
}

export async function loadEncryptedGdriveSessionKv(
  driver: SqlStorageDriver,
  options: Pick<GdriveKeyStoreOptions, 'backend' | 'keyId'> & { readonly purgeCorrupted?: boolean }
): Promise<LoadGdriveSessionKvResult> {
  const raw = getDeviceKv<unknown>(driver, GDRIVE_SESSION_KV_KEY);
  if (raw === undefined) return { payload: null, corrupted: false };
  const payload = await decryptGdriveSessionPayload(raw, options);
  if (!payload) {
    if (options.purgeCorrupted !== false) deleteDeviceKv(driver, GDRIVE_SESSION_KV_KEY);
    return { payload: null, corrupted: true };
  }
  return { payload, corrupted: false };
}

export async function clearEncryptedGdriveSessionKv(
  driver: SqlStorageDriver,
  options?: {
    readonly backend?: GdriveCryptoKeyBackend;
    readonly keyId?: string;
    readonly deleteKey?: boolean;
  }
): Promise<void> {
  deleteDeviceKv(driver, GDRIVE_SESSION_KV_KEY);
  if (options?.deleteKey && options.backend) {
    await options.backend.deleteKey(optStr(options.keyId) ?? GDRIVE_DEFAULT_AES_KEY_ID);
  }
}
