/**
 * @file src/data-engine/formDraftsStore.ts
 * @description Gestionnaire `FormDrafts` (`local_device_kv`, debounce 400 ms, TTL 14 j)
 *   avec isolation RAM stricte pour tout Carnet chiffré (`isVaultScoped === true`).
 */

import type { JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';

export const FORM_DRAFT_KEY_PREFIX = 'draft:';
export const FORM_DRAFT_DEBOUNCE_MS = 400;
export const FORM_DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;

const GLOBAL_CARNET_SEG = 'global';
const NEW_RECORD_SEG = 'new';

export interface FormDraftKeyParts {
  readonly formType: string;
  readonly carnetId?: UUIDv7 | null;
  readonly recordId?: UUIDv7 | null;
}

export interface FormDraftEntry<T extends JsonValue = JsonValue> extends FormDraftKeyParts {
  /** `true` pour un Carnet chiffré (`vault_scope IS NOT NULL`) : RAM de session uniquement. */
  readonly isVaultScoped: boolean;
  readonly payload: T;
}

export interface StoredFormDraft<T extends JsonValue = JsonValue> {
  readonly key: string;
  readonly formType: string;
  readonly carnetId: UUIDv7 | null;
  readonly recordId: UUIDv7 | null;
  readonly isVaultScoped: boolean;
  readonly payload: T;
  readonly savedAtMs: number;
  readonly expiresAtMs: number;
}

export type FormDraftLookup = string | (FormDraftKeyParts & { readonly isVaultScoped?: boolean });

export interface DebouncedDraftSaverOptions {
  readonly driver?: SqlStorageDriver | null;
  readonly debounceMs?: number;
  readonly now?: () => number;
  readonly onSave?: (entry: FormDraftEntry, nowMs: number) => void | Promise<void>;
  readonly onError?: (error: unknown) => void;
}

export interface DebouncedDraftSaver {
  schedule(entry: FormDraftEntry): void;
  flush(target?: FormDraftLookup): void;
  cancel(target?: FormDraftLookup): void;
  cancelVaultDrafts(carnetId?: UUIDv7): void;
  hasPending(target?: FormDraftLookup): boolean;
  dispose(): void;
}

interface PersistedDraftEnvelope {
  readonly formType: string;
  readonly carnetId: UUIDv7 | null;
  readonly recordId: UUIDv7 | null;
  readonly payload: JsonValue;
  readonly savedAtMs: number;
  readonly expiresAtMs: number;
}

/** Stockage RAM de session exclusivement réservé aux brouillons `isVaultScoped === true`. */
const vaultDraftsRamStore = new Map<string, StoredFormDraft>();

function normalizeSegment(value: string | null | undefined, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (trimmed.includes(':')) {
    throw new Error(`Segment de clé FormDraft invalide (':' interdit) : "${trimmed}"`);
  }
  return trimmed;
}

function normalizeNullableId(value: UUIDv7 | null | undefined, sentinel: string): UUIDv7 | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && trimmed !== sentinel ? trimmed : null;
}

function isExpired(savedAtMs: number, expiresAtMs: number, nowMs: number): boolean {
  return nowMs - savedAtMs > FORM_DRAFT_TTL_MS || nowMs > expiresAtMs;
}

function resolveLookupKey(lookup: FormDraftLookup): string {
  return typeof lookup === 'string' ? lookup : buildFormDraftKey(lookup);
}

function isExplicitVaultLookup(lookup: FormDraftLookup): boolean {
  return typeof lookup !== 'string' && lookup.isVaultScoped === true;
}

function parsePersistedEnvelope(rawJson: string): PersistedDraftEnvelope | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<PersistedDraftEnvelope> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.formType !== 'string' ||
      typeof parsed.savedAtMs !== 'number' ||
      typeof parsed.expiresAtMs !== 'number' ||
      !('payload' in parsed)
    ) {
      return null;
    }
    return {
      formType: parsed.formType,
      carnetId: typeof parsed.carnetId === 'string' ? parsed.carnetId : null,
      recordId: typeof parsed.recordId === 'string' ? parsed.recordId : null,
      payload: parsed.payload as JsonValue,
      savedAtMs: parsed.savedAtMs,
      expiresAtMs: parsed.expiresAtMs,
    };
  } catch {
    return null;
  }
}

/** Construit la clé canonique `draft:<formType>:<carnetId|global>:<recordId|new>`. */
export function buildFormDraftKey(parts: FormDraftKeyParts): string {
  const formType = normalizeSegment(parts.formType, '');
  if (!formType) throw new Error('formType est requis pour construire une clé FormDraft.');
  const carnetSeg = normalizeSegment(parts.carnetId, GLOBAL_CARNET_SEG);
  const recordSeg = normalizeSegment(parts.recordId, NEW_RECORD_SEG);
  return `${FORM_DRAFT_KEY_PREFIX}${formType}:${carnetSeg}:${recordSeg}`;
}

/** Décompose une clé canonique `draft:<formType>:<carnetId|global>:<recordId|new>`. */
export function parseFormDraftKey(key: string): FormDraftKeyParts | null {
  if (!key.startsWith(FORM_DRAFT_KEY_PREFIX)) return null;
  const parts = key.slice(FORM_DRAFT_KEY_PREFIX.length).split(':');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  return {
    formType: parts[0],
    carnetId: parts[1] === GLOBAL_CARNET_SEG ? null : parts[1],
    recordId: parts[2] === NEW_RECORD_SEG ? null : parts[2],
  };
}

/**
 * Enregistre un brouillon : RAM uniquement si `isVaultScoped === true` (zéro écriture SQLite/OPFS),
 * sinon persistance dans `local_device_kv`.
 */
export function saveFormDraft<T extends JsonValue = JsonValue>(
  driver: SqlStorageDriver | null,
  entry: FormDraftEntry<T>,
  nowMs: number = Date.now()
): StoredFormDraft<T> {
  const key = buildFormDraftKey(entry);
  const savedAtMs = Math.trunc(nowMs);
  const expiresAtMs = savedAtMs + FORM_DRAFT_TTL_MS;
  const stored: StoredFormDraft<T> = {
    key,
    formType: entry.formType.trim(),
    carnetId: normalizeNullableId(entry.carnetId, GLOBAL_CARNET_SEG),
    recordId: normalizeNullableId(entry.recordId, NEW_RECORD_SEG),
    isVaultScoped: entry.isVaultScoped,
    payload: entry.payload,
    savedAtMs,
    expiresAtMs,
  };

  if (entry.isVaultScoped) {
    vaultDraftsRamStore.set(key, stored);
    return stored;
  }

  if (!driver) {
    throw new Error('SqlStorageDriver requis pour persister un brouillon dans local_device_kv.');
  }

  vaultDraftsRamStore.delete(key);
  const envelope: PersistedDraftEnvelope = {
    formType: stored.formType,
    carnetId: stored.carnetId,
    recordId: stored.recordId,
    payload: stored.payload,
    savedAtMs: stored.savedAtMs,
    expiresAtMs: stored.expiresAtMs,
  };
  driver.exec(
    `INSERT INTO local_device_kv (key, value_json, updated_at_ms)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_at_ms = excluded.updated_at_ms;`,
    [key, JSON.stringify(envelope), savedAtMs]
  );
  return stored;
}

/** Charge un brouillon actif (RAM ou `local_device_kv`) et purge automatiquement s'il a dépassé `14` j. */
export function loadFormDraft<T extends JsonValue = JsonValue>(
  driver: SqlStorageDriver | null,
  lookup: FormDraftLookup,
  nowMs: number = Date.now()
): StoredFormDraft<T> | null {
  const key = resolveLookupKey(lookup);
  const ramEntry = vaultDraftsRamStore.get(key);
  if (ramEntry) {
    if (isExpired(ramEntry.savedAtMs, ramEntry.expiresAtMs, nowMs)) {
      vaultDraftsRamStore.delete(key);
      return null;
    }
    return ramEntry as StoredFormDraft<T>;
  }

  if (isExplicitVaultLookup(lookup) || !driver) return null;

  const row = driver.queryOne<{ value_json: string; updated_at_ms: number }>(
    'SELECT value_json, updated_at_ms FROM local_device_kv WHERE key = ?;',
    [key]
  );
  if (!row) return null;

  const parsed = parsePersistedEnvelope(row.value_json);
  if (!parsed) {
    driver.exec('DELETE FROM local_device_kv WHERE key = ?;', [key]);
    return null;
  }

  const effectiveSavedAt = Number.isFinite(parsed.savedAtMs) ? parsed.savedAtMs : Number(row.updated_at_ms);
  if (isExpired(effectiveSavedAt, parsed.expiresAtMs, nowMs)) {
    driver.exec('DELETE FROM local_device_kv WHERE key = ?;', [key]);
    return null;
  }

  return {
    key,
    formType: parsed.formType,
    carnetId: parsed.carnetId,
    recordId: parsed.recordId,
    isVaultScoped: false,
    payload: parsed.payload as T,
    savedAtMs: effectiveSavedAt,
    expiresAtMs: parsed.expiresAtMs,
  };
}

/** Supprime un brouillon de la RAM et, hors `vault_scope`, de `local_device_kv`. */
export function clearFormDraft(driver: SqlStorageDriver | null, lookup: FormDraftLookup): boolean {
  const key = resolveLookupKey(lookup);
  const removedFromRam = vaultDraftsRamStore.delete(key);
  if (isExplicitVaultLookup(lookup) || !driver) return removedFromRam;

  const existing = driver.queryOne<{ key: string }>('SELECT key FROM local_device_kv WHERE key = ?;', [key]);
  if (!existing) return removedFromRam;
  driver.exec('DELETE FROM local_device_kv WHERE key = ?;', [key]);
  return true;
}

/** Efface immédiatement de la RAM les brouillons `vault_scope` (ciblé par Carnet ou session complète). */
export function purgeVaultDrafts(carnetId?: UUIDv7): number {
  if (carnetId === undefined) {
    const count = vaultDraftsRamStore.size;
    vaultDraftsRamStore.clear();
    return count;
  }
  let purged = 0;
  for (const [key, entry] of vaultDraftsRamStore.entries()) {
    if (entry.carnetId === carnetId) {
      vaultDraftsRamStore.delete(key);
      purged += 1;
    }
  }
  return purged;
}

/** Purge tous les brouillons expirés (`> 14` jours) en RAM et dans `local_device_kv`. */
export function purgeExpiredFormDrafts(
  driver: SqlStorageDriver | null,
  nowMs: number = Date.now()
): number {
  let purgedCount = 0;
  for (const [key, entry] of vaultDraftsRamStore.entries()) {
    if (isExpired(entry.savedAtMs, entry.expiresAtMs, nowMs)) {
      vaultDraftsRamStore.delete(key);
      purgedCount += 1;
    }
  }
  if (!driver) return purgedCount;

  const rows = driver.query<{ key: string; value_json: string; updated_at_ms: number }>(
    'SELECT key, value_json, updated_at_ms FROM local_device_kv WHERE key LIKE ?;',
    [`${FORM_DRAFT_KEY_PREFIX}%`]
  );
  const expiredKeys: string[] = [];
  for (const row of rows) {
    const parsed = parsePersistedEnvelope(row.value_json);
    const savedAt = parsed && Number.isFinite(parsed.savedAtMs) ? parsed.savedAtMs : Number(row.updated_at_ms);
    if (!parsed || isExpired(savedAt, parsed.expiresAtMs, nowMs)) {
      expiredKeys.push(row.key);
    }
  }

  if (expiredKeys.length > 0) {
    driver.transaction(() => {
      for (const key of expiredKeys) driver.exec('DELETE FROM local_device_kv WHERE key = ?;', [key]);
    });
    purgedCount += expiredKeys.length;
  }
  return purgedCount;
}

/** Sauvegardeur debouncé (`400 ms` par défaut) garantissant zéro timer zombie après `dispose()`. */
export function createDebouncedDraftSaver(
  options: DebouncedDraftSaverOptions = {}
): DebouncedDraftSaver {
  const debounceMs = Math.max(0, options.debounceMs ?? FORM_DRAFT_DEBOUNCE_MS);
  const nowFn = options.now ?? Date.now;
  const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; entry: FormDraftEntry }>();
  let disposed = false;

  const executeSave = (entry: FormDraftEntry): void => {
    const nowMs = nowFn();
    try {
      if (options.onSave) {
        const res = options.onSave(entry, nowMs);
        if (res && typeof (res as Promise<void>).catch === 'function') {
          void (res as Promise<void>).catch((err) => options.onError?.(err));
        }
      } else {
        saveFormDraft(options.driver ?? null, entry, nowMs);
      }
    } catch (err) {
      if (options.onError) options.onError(err);
      else throw err;
    }
  };

  const schedule = (entry: FormDraftEntry): void => {
    if (disposed) return;
    const key = buildFormDraftKey(entry);
    const existing = pending.get(key);
    if (existing) clearTimeout(existing.timer);
    const timer = setTimeout(() => {
      pending.delete(key);
      if (!disposed) executeSave(entry);
    }, debounceMs);
    pending.set(key, { timer, entry });
  };

  const flush = (target?: FormDraftLookup): void => {
    if (disposed) return;
    if (target !== undefined) {
      const key = resolveLookupKey(target);
      const item = pending.get(key);
      if (!item) return;
      clearTimeout(item.timer);
      pending.delete(key);
      executeSave(item.entry);
      return;
    }
    const items = Array.from(pending.values());
    for (const item of items) clearTimeout(item.timer);
    pending.clear();
    for (const item of items) {
      if (!disposed) executeSave(item.entry);
    }
  };

  const cancel = (target?: FormDraftLookup): void => {
    if (target !== undefined) {
      const key = resolveLookupKey(target);
      const item = pending.get(key);
      if (!item) return;
      clearTimeout(item.timer);
      pending.delete(key);
      return;
    }
    for (const item of pending.values()) clearTimeout(item.timer);
    pending.clear();
  };

  const cancelVaultDrafts = (carnetId?: UUIDv7): void => {
    for (const [key, item] of pending.entries()) {
      if (!item.entry.isVaultScoped) continue;
      if (carnetId === undefined || normalizeNullableId(item.entry.carnetId, GLOBAL_CARNET_SEG) === carnetId) {
        clearTimeout(item.timer);
        pending.delete(key);
      }
    }
  };

  const hasPending = (target?: FormDraftLookup): boolean =>
    target !== undefined ? pending.has(resolveLookupKey(target)) : pending.size > 0;

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    cancel();
  };

  return { schedule, flush, cancel, cancelVaultDrafts, hasPending, dispose };
}
