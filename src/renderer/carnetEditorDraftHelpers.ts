/**
 * @file src/renderer/carnetEditorDraftHelpers.ts
 * @description Client fin des brouillons éditeur (`C3-6`, `C3-16`, `Q11`) :
 *   délègue intégralement le stockage, le TTL (`14 j`) et l'isolation RAM coffre-fort
 *   aux RPC `form_draft_*` (`formDraftsStore.ts` côté `DataWorker`, `0` seconde `Map` RAM).
 */

import type { JsonObject, JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { ElementEditorDraft } from '../ui-kit/elementEditorModal.ts';
import { isPlainRecord, readNonEmptyStr } from './rendererHelpers.ts';
import type { ShellModalsDataPort } from './shellModalsBridge.ts';

export const ELEMENT_EDITOR_DRAFT_FORM_TYPE = 'element_editor';
export const ELEMENT_EDITOR_DRAFT_KEY_PREFIX = 'draft:';
export const ELEMENT_EDITOR_DRAFT_DEBOUNCE_MS = 400;
export const ELEMENT_EDITOR_DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export type EditorDraftDataPort = Pick<
  ShellModalsDataPort,
  'saveFormDraft' | 'loadFormDraft' | 'clearFormDraft' | 'purgeVaultDrafts'
> & Partial<Pick<ShellModalsDataPort, 'getDeviceKv' | 'setDeviceKv'>>;

export interface EditorDraftScopeParams {
  readonly carnetId: UUIDv7;
  readonly recordId?: UUIDv7 | null;
  readonly isVaultScoped: boolean;
}

export interface ElementEditorDraftSaverOptions {
  readonly dataPort: EditorDraftDataPort;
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

function cloneDraftSafe(draft: ElementEditorDraft): ElementEditorDraft {
  try {
    return structuredClone(draft);
  } catch {
    return JSON.parse(JSON.stringify(draft)) as ElementEditorDraft;
  }
}

function extractDraftPayload(raw: unknown): ElementEditorDraft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.title !== 'string' || typeof obj.statusCode !== 'string') return null;
  return cloneDraftSafe(raw as ElementEditorDraft);
}

/** Lit un brouillon actif via RPC `form_draft_load` (`formDraftsStore.ts` source unique). */
export async function loadElementEditorDraft(
  dataPort: EditorDraftDataPort,
  scope: EditorDraftScopeParams,
  _nowMs: number = Date.now()
): Promise<ElementEditorDraft | null> {
  if (typeof dataPort.loadFormDraft !== 'function') {
    return null;
  }
  try {
    const res = await dataPort.loadFormDraft({
      formType: ELEMENT_EDITOR_DRAFT_FORM_TYPE,
      carnetId: scope.carnetId,
      recordId: scope.recordId ?? null,
      isVaultScoped: scope.isVaultScoped,
    });
    return res.draft ? extractDraftPayload(res.draft.payload) : null;
  } catch {
    return null;
  }
}

/** Enregistre immédiatement un brouillon via RPC `form_draft_save` (RAM si coffre, KV sinon). */
export async function saveElementEditorDraftNow(
  dataPort: EditorDraftDataPort,
  scope: EditorDraftScopeParams,
  draft: ElementEditorDraft,
  _nowMs: number = Date.now()
): Promise<void> {
  if (typeof dataPort.saveFormDraft !== 'function') return;
  await dataPort.saveFormDraft({
    formType: ELEMENT_EDITOR_DRAFT_FORM_TYPE,
    carnetId: scope.carnetId,
    recordId: scope.recordId ?? null,
    isVaultScoped: scope.isVaultScoped,
    payload: cloneDraftSafe(draft) as unknown as JsonValue,
  });
}

/** Supprime immédiatement un brouillon via RPC `form_draft_clear`. */
export async function clearElementEditorDraft(
  dataPort: EditorDraftDataPort,
  scope: EditorDraftScopeParams
): Promise<void> {
  if (typeof dataPort.clearFormDraft !== 'function') return;
  await dataPort.clearFormDraft({
    formType: ELEMENT_EDITOR_DRAFT_FORM_TYPE,
    carnetId: scope.carnetId,
    recordId: scope.recordId ?? null,
    isVaultScoped: scope.isVaultScoped,
  });
}

/** Purge côté `formDraftsStore.ts` (RPC `form_draft_purge_vault`) les brouillons RAM de coffre chiffré. */
export async function purgeVaultEditorDrafts(
  dataPort?: Pick<ShellModalsDataPort, 'purgeVaultDrafts'> | null,
  carnetId?: UUIDv7
): Promise<number> {
  if (!dataPort || typeof dataPort.purgeVaultDrafts !== 'function') {
    return 0;
  }
  try {
    const res = await dataPort.purgeVaultDrafts(carnetId);
    return res.purgedCount;
  } catch {
    return 0;
  }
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

/** Extrait les libellés d'instances `categories` / `categories:<uuidv7>` déclarées sur un Carnet. */
export function extractCategoryInstanceLabels(space: CanonicalSpace): Record<string, string> {
  const labels: Record<string, string> = {};
  const payload = space.payload;
  if (!isPlainRecord(payload)) return labels;
  for (const [key, val] of Object.entries(payload)) {
    if (key !== 'categories' && !key.startsWith('categories:')) continue;
    if (!isPlainRecord(val)) continue;
    const rawLabel =
      readNonEmptyStr(val.instanceLabel, '') ||
      readNonEmptyStr(val.label, '') ||
      readNonEmptyStr(val.name, '');
    if (rawLabel) labels[key] = rawLabel;
  }
  return labels;
}

/** Résout la clé canonique Option M1 (`categories:<uuidv7>` ou `categories`) d'un Carnet. */
export function resolveActiveCategoriesFacetKey(
  enabledModules: readonly string[] = [],
  facets?: Readonly<Record<string, JsonObject>>
): string {
  const activeInstance = enabledModules.find((k) => k.startsWith('categories:'));
  if (activeInstance) return activeInstance;
  if (enabledModules.includes('categories')) return 'categories';
  if (facets) {
    const existingInstance = Object.keys(facets).find((k) => k.startsWith('categories:'));
    if (existingInstance) return existingInstance;
  }
  return 'categories';
}

function readCategoryIdsFromFacets(
  facets: Readonly<Record<string, JsonObject>>,
  enabledModules: readonly string[]
): string[] {
  const primaryKey = resolveActiveCategoriesFacetKey(enabledModules, facets);
  const candidates: Array<JsonObject | undefined> = [facets[primaryKey]];
  for (const [key, val] of Object.entries(facets)) {
    if (key !== primaryKey && (key === 'categories' || key.startsWith('categories:'))) {
      candidates.push(val);
    }
  }
  for (const entry of candidates) {
    if (!isPlainRecord(entry)) continue;
    const raw = Array.isArray(entry.categoryIds)
      ? entry.categoryIds
      : (Array.isArray(entry.ids) ? entry.ids : null);
    if (raw) {
      return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    }
  }
  return [];
}

/** Hydrate un brouillon d'éditeur à partir d'un enregistrement canonique (Zéro Trace `C3-11`/`C3-14`). */
export function recordToEditorDraft(
  rec: CanonicalRecord,
  enabledModules: readonly string[] = []
): ElementEditorDraft {
  const facets = isPlainRecord(rec.facets)
    ? (structuredClone(rec.facets) as Record<string, JsonObject>)
    : {};
  const hasDurees = enabledModules.some((m) => m === 'durees' || m.startsWith('durees:'));
  const hasPriorites = enabledModules.some((m) => m === 'priorites' || m.startsWith('priorites:'));
  const catInstances = enabledModules.filter((m) => m === 'categories' || m.startsWith('categories:'));
  const durees = facets.durees;
  const custom = facets.custom;
  const statuts = facets.statuts;
  const priorites = facets.priorites;
  const planned = typeof durees?.plannedMinutes === 'number' ? durees.plannedMinutes : null;
  const actual = typeof durees?.actualMinutes === 'number' ? durees.actualMinutes : null;
  return {
    id: rec.id,
    title: rec.title,
    statusCode: rec.statusCode,
    customStatusId: typeof statuts?.customStatusId === 'string' ? statuts.customStatusId : null,
    priorityCode: hasPriorites ? rec.priorityCode : null,
    customPriorityId:
      hasPriorites && typeof priorites?.customPriorityId === 'string'
        ? priorites.customPriorityId
        : null,
    timeMode: rec.timeMode,
    startLocal: rec.startLocal,
    endLocal: rec.endLocal,
    startTz: rec.startTz,
    endTz: rec.endTz,
    dueLocal: rec.dueLocal,
    reminders: structuredClone(rec.reminders ?? []),
    parentId: rec.parentId,
    ...(hasDurees || planned !== null || actual !== null
      ? { plannedMinutes: planned, actualMinutes: actual }
      : {}),
    ...(catInstances.length <= 1
      ? { categoryIds: readCategoryIdsFromFacets(facets, enabledModules) }
      : {}),
    customFieldValues: isPlainRecord(custom)
      ? { ...(custom as Record<string, JsonValue>) }
      : {},
    facets,
    createdAtMs: rec.createdAtMs,
    updatedAtMs: rec.updatedAtMs,
  };
}

/** Sérialise un brouillon d'éditeur vers `facets` en respectant Zéro Trace (`C3-11`, `C3-14`, `G-4`). */
export function draftToFacets(
  draft: ElementEditorDraft,
  enabledModules: readonly string[] = []
): Record<string, JsonObject> {
  const next = structuredClone(draft.facets ?? {});
  const hasDurees = enabledModules.some((m) => m === 'durees' || m.startsWith('durees:'));
  const hasPriorites = enabledModules.some((m) => m === 'priorites' || m.startsWith('priorites:'));
  const catInstances = enabledModules.filter((m) => m === 'categories' || m.startsWith('categories:'));

  if (hasDurees) {
    const planned = draft.plannedMinutes ?? null;
    const actual = draft.actualMinutes ?? null;
    const prevDurees = isPlainRecord(next.durees) ? { ...next.durees } : null;
    if (planned !== null || actual !== null) {
      next.durees = {
        ...(prevDurees ?? {}),
        ...(planned !== null ? { plannedMinutes: planned } : {}),
        ...(actual !== null ? { actualMinutes: actual } : {}),
      };
      if (planned === null) delete next.durees.plannedMinutes;
      if (actual === null) delete next.durees.actualMinutes;
    } else if (prevDurees) {
      delete prevDurees.plannedMinutes;
      delete prevDurees.actualMinutes;
      if (Object.keys(prevDurees).length > 0) next.durees = prevDurees;
      else delete next.durees;
    }
  } else if (isPlainRecord(next.durees)) {
    const hasNonNullVal =
      next.durees.plannedMinutes != null ||
      next.durees.actualMinutes != null ||
      Object.keys(next.durees).some((k) => k !== 'plannedMinutes' && k !== 'actualMinutes');
    if (!hasNonNullVal) delete next.durees;
  }

  if (catInstances.length <= 1 && draft.categoryIds !== undefined) {
    const catKey = resolveActiveCategoriesFacetKey(enabledModules, next);
    const hasCatMod = catInstances.length === 1;
    const cleaned = draft.categoryIds.filter((v) => typeof v === 'string' && v.trim().length > 0);
    if (cleaned.length > 0 && hasCatMod) {
      const prevEntry = isPlainRecord(next[catKey]) ? { ...next[catKey] } : {};
      delete prevEntry.ids;
      next[catKey] = { ...prevEntry, categoryIds: cleaned };
    } else if (cleaned.length === 0 && isPlainRecord(next[catKey])) {
      const copy = { ...next[catKey] };
      delete copy.ids;
      delete copy.categoryIds;
      if (Object.keys(copy).length > 0) next[catKey] = copy;
      else delete next[catKey];
    }
  }

  if (draft.customStatusId) {
    next.statuts = { ...(next.statuts ?? {}), customStatusId: draft.customStatusId };
  } else if (isPlainRecord(next.statuts) && 'customStatusId' in next.statuts) {
    const copy = { ...next.statuts };
    delete copy.customStatusId;
    if (Object.keys(copy).length === 0) delete next.statuts;
    else next.statuts = copy;
  }

  if (hasPriorites && draft.customPriorityId) {
    next.priorites = { ...(next.priorites ?? {}), customPriorityId: draft.customPriorityId };
  } else if (isPlainRecord(next.priorites) && 'customPriorityId' in next.priorites) {
    const copy = { ...next.priorites };
    delete copy.customPriorityId;
    if (Object.keys(copy).length === 0) delete next.priorites;
    else next.priorites = copy;
  }

  if (draft.customFieldValues && Object.keys(draft.customFieldValues).length > 0) {
    next.custom = { ...(next.custom ?? {}), ...draft.customFieldValues };
  }
  return next;
}

