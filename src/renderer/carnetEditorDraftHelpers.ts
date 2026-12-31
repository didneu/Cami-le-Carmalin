/**
 * @file src/renderer/carnetEditorDraftHelpers.ts
 * @description Brouillons éditeur (`draft:element_editor:<carnetId>:<recordId|new>`,
 *   debounce `400 ms`, TTL `14 j`) : `local_device_kv` ou Map RAM en coffre chiffré.
 */

import type { JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { ElementEditorDraft } from '../ui-kit/elementEditorModal.ts';
import type { ShellModalsDataPort } from './shellModalsBridge.ts';

export const ELEMENT_EDITOR_DRAFT_FORM_TYPE = 'element_editor';
export const ELEMENT_EDITOR_DRAFT_KEY_PREFIX = 'draft:';
export const ELEMENT_EDITOR_DRAFT_DEBOUNCE_MS = 400;
export const ELEMENT_EDITOR_DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;

interface DraftEnvelope {
  readonly formType: string;
  readonly carnetId: UUIDv7;
  readonly recordId: UUIDv7 | null;
  readonly payload: ElementEditorDraft;
  readonly savedAtMs: number;
  readonly expiresAtMs: number;
}

export interface EditorDraftScopeParams {
  readonly carnetId: UUIDv7;
  readonly recordId?: UUIDv7 | null;
  readonly isVaultScoped: boolean;
}

export interface ElementEditorDraftSaverOptions {
  readonly dataPort: Pick<ShellModalsDataPort, 'getDeviceKv' | 'setDeviceKv'>;
  readonly scope: EditorDraftScopeParams;
  readonly debounceMs?: number;
  readonly nowFn?: () => number;
  readonly onError?: (err: unknown) => void;
}

export interface ElementEditorDraftSaver {
  schedule(draft: ElementEditorDraft): void;
  flush(): Promise<void>;
  cancel(): void;
  clear(): Promise<void>;
  hasPending(): boolean;
  dispose(): void;
}

/** Stockage RAM de session strictement réservé aux Carnets chiffrés (`isVaultScoped === true`). */
const vaultEditorDraftsRam = new Map<string, DraftEnvelope>();

function sanitizeKeySegment(raw: string | null | undefined, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replaceAll(':', '_');
  return cleaned.length > 0 ? cleaned : fallback;
}

/** Construit la clé canonique `draft:element_editor:<carnetId>:<recordId|new>`. */
export function buildElementEditorDraftKey(
  carnetId: UUIDv7,
  recordId?: UUIDv7 | null
): string {
  const carnetSeg = sanitizeKeySegment(carnetId, 'global');
  const recordSeg = sanitizeKeySegment(recordId, 'new');
  return `${ELEMENT_EDITOR_DRAFT_KEY_PREFIX}${ELEMENT_EDITOR_DRAFT_FORM_TYPE}:${carnetSeg}:${recordSeg}`;
}

/** Détecte si le brouillon relève d'un Carnet/élément chiffré (`vault_scope` non nul). */
export function isEditorDraftVaultScoped(
  space: Pick<CanonicalSpace, 'payload'>,
  record?: Pick<CanonicalRecord, 'vaultScope' | 'encryptedPayload'> | null
): boolean {
  const spScope = space.payload?.vaultScope ?? space.payload?.vault_scope;
  if (typeof spScope === 'string' && spScope.trim().length > 0) return true;
  if (record && typeof record.vaultScope === 'string' && record.vaultScope.trim().length > 0) {
    return true;
  }
  if (record && record.encryptedPayload !== null && record.encryptedPayload !== undefined) {
    return true;
  }
  return false;
}

function normalizeForCompare(draft: ElementEditorDraft): string {
  const normalized = {
    title: draft.title ?? '',
    statusCode: draft.statusCode,
    customStatusId: draft.customStatusId ?? null,
    priorityCode: draft.priorityCode ?? null,
    customPriorityId: draft.customPriorityId ?? null,
    timeMode: draft.timeMode,
    startLocal: draft.startLocal ?? null,
    endLocal: draft.endLocal ?? null,
    startTz: draft.startTz ?? null,
    endTz: draft.endTz ?? null,
    dueLocal: draft.dueLocal ?? null,
    reminders: draft.reminders ?? [],
    parentId: draft.parentId ?? null,
    plannedMinutes: draft.plannedMinutes ?? null,
    actualMinutes: draft.actualMinutes ?? null,
    categoryIds: [...(draft.categoryIds ?? [])].sort(),
    customFieldValues: draft.customFieldValues ?? {},
    facets: draft.facets ?? {},
  };
  return JSON.stringify(normalized);
}

/** Indique si un brouillon restaurable diffère significativement de l'enregistrement de référence. */
export function doesDraftDifferFromRecord(
  draft: ElementEditorDraft,
  baseline: ElementEditorDraft
): boolean {
  return normalizeForCompare(draft) !== normalizeForCompare(baseline);
}

function isEnvelopeExpired(env: DraftEnvelope, nowMs: number): boolean {
  return nowMs - env.savedAtMs > ELEMENT_EDITOR_DRAFT_TTL_MS || nowMs > env.expiresAtMs;
}

function parseEnvelope(raw: unknown): DraftEnvelope | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    obj.formType !== ELEMENT_EDITOR_DRAFT_FORM_TYPE ||
    typeof obj.carnetId !== 'string' ||
    typeof obj.savedAtMs !== 'number' ||
    typeof obj.expiresAtMs !== 'number' ||
    !obj.payload ||
    typeof obj.payload !== 'object' ||
    Array.isArray(obj.payload)
  ) {
    return null;
  }
  return {
    formType: ELEMENT_EDITOR_DRAFT_FORM_TYPE,
    carnetId: obj.carnetId,
    recordId: typeof obj.recordId === 'string' ? obj.recordId : null,
    payload: obj.payload as ElementEditorDraft,
    savedAtMs: obj.savedAtMs,
    expiresAtMs: obj.expiresAtMs,
  };
}

function cloneDraftSafe(draft: ElementEditorDraft): ElementEditorDraft {
  try {
    return structuredClone(draft);
  } catch {
    return JSON.parse(JSON.stringify(draft)) as ElementEditorDraft;
  }
}

/** Lit un brouillon actif (RAM si coffre, `local_device_kv` sinon) et purge tout brouillon expiré. */
export async function loadElementEditorDraft(
  dataPort: Pick<ShellModalsDataPort, 'getDeviceKv' | 'setDeviceKv'>,
  scope: EditorDraftScopeParams,
  nowMs: number = Date.now()
): Promise<ElementEditorDraft | null> {
  const key = buildElementEditorDraftKey(scope.carnetId, scope.recordId);
  if (scope.isVaultScoped) {
    const ramEnv = vaultEditorDraftsRam.get(key);
    if (!ramEnv) return null;
    if (isEnvelopeExpired(ramEnv, nowMs)) {
      vaultEditorDraftsRam.delete(key);
      return null;
    }
    return cloneDraftSafe(ramEnv.payload);
  }

  let raw: JsonValue | undefined;
  try {
    raw = await dataPort.getDeviceKv<JsonValue>(key);
  } catch {
    return null;
  }
  if (raw === undefined || raw === null) return null;
  const env = parseEnvelope(raw);
  if (!env || isEnvelopeExpired(env, nowMs)) {
    try {
      await dataPort.setDeviceKv(key, null);
    } catch {
      /* ignore purge error */
    }
    return null;
  }
  return cloneDraftSafe(env.payload);
}

/** Enregistre immédiatement un brouillon (RAM uniquement en coffre chiffré). */
export async function saveElementEditorDraftNow(
  dataPort: Pick<ShellModalsDataPort, 'setDeviceKv'>,
  scope: EditorDraftScopeParams,
  draft: ElementEditorDraft,
  nowMs: number = Date.now()
): Promise<void> {
  const key = buildElementEditorDraftKey(scope.carnetId, scope.recordId);
  const safeNow = Math.trunc(nowMs);
  const envelope: DraftEnvelope = {
    formType: ELEMENT_EDITOR_DRAFT_FORM_TYPE,
    carnetId: scope.carnetId,
    recordId: scope.recordId ?? null,
    payload: cloneDraftSafe(draft),
    savedAtMs: safeNow,
    expiresAtMs: safeNow + ELEMENT_EDITOR_DRAFT_TTL_MS,
  };
  if (scope.isVaultScoped) {
    vaultEditorDraftsRam.set(key, envelope);
    return;
  }
  vaultEditorDraftsRam.delete(key);
  await dataPort.setDeviceKv(key, envelope as unknown as JsonValue);
}

/** Supprime immédiatement un brouillon (RAM et, hors coffre chiffré, `local_device_kv`). */
export async function clearElementEditorDraft(
  dataPort: Pick<ShellModalsDataPort, 'setDeviceKv'>,
  scope: EditorDraftScopeParams
): Promise<void> {
  const key = buildElementEditorDraftKey(scope.carnetId, scope.recordId);
  vaultEditorDraftsRam.delete(key);
  if (scope.isVaultScoped) return;
  await dataPort.setDeviceKv(key, null);
}

/** Purge de la RAM les brouillons de coffre chiffré (ciblé par Carnet ou session entière). */
export function purgeVaultEditorDrafts(carnetId?: UUIDv7): number {
  if (carnetId === undefined) {
    const count = vaultEditorDraftsRam.size;
    vaultEditorDraftsRam.clear();
    return count;
  }
  let purged = 0;
  for (const [key, env] of vaultEditorDraftsRam.entries()) {
    if (env.carnetId === carnetId) {
      vaultEditorDraftsRam.delete(key);
      purged += 1;
    }
  }
  return purged;
}

/** Crée un sauvegardeur debouncé (`400 ms`) sans timer zombie après `dispose()`. */
export function createElementEditorDraftSaver(
  opts: ElementEditorDraftSaverOptions
): ElementEditorDraftSaver {
  const debounceMs = Math.max(0, opts.debounceMs ?? ELEMENT_EDITOR_DRAFT_DEBOUNCE_MS);
  const nowFn = opts.nowFn ?? Date.now;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingDraft: ElementEditorDraft | null = null;
  let disposed = false;

  const persistPending = async (draft: ElementEditorDraft): Promise<void> => {
    try {
      await saveElementEditorDraftNow(opts.dataPort, opts.scope, draft, nowFn());
    } catch (err) {
      opts.onError?.(err);
    }
  };

  const cancel = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    pendingDraft = null;
  };

  return {
    schedule(draft: ElementEditorDraft): void {
      if (disposed) return;
      pendingDraft = cloneDraftSafe(draft);
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(() => {
        const toSave = pendingDraft;
        timer = null;
        pendingDraft = null;
        if (toSave && !disposed) {
          void persistPending(toSave);
        }
      }, debounceMs);
    },
    async flush(): Promise<void> {
      const toSave = pendingDraft;
      cancel();
      if (!toSave) return;
      await persistPending(toSave);
    },
    cancel,
    async clear(): Promise<void> {
      cancel();
      try {
        await clearElementEditorDraft(opts.dataPort, opts.scope);
      } catch (err) {
        opts.onError?.(err);
      }
    },
    hasPending: () => pendingDraft !== null,
    dispose(): void {
      disposed = true;
      cancel();
    },
  };
}
