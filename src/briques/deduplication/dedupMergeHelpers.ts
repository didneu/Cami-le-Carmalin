/**
 * @file src/briques/deduplication/dedupMergeHelpers.ts
 * @description Helpers purs et actions `CommandBus` de la brique `deduplication` :
 *   - `buildMergeDuplicateBatch` / `mergeDuplicatePair` (`1` `CommandBatch` / `1` `Undo` sans cycle WBS ni lien en double) ;
 *   - `keepBothDuplicatePair`, `keepOnlyOneDuplicate`, `linkDuplicatePair` ;
 *   - `findNearDuplicateCandidates` (isolement strict `vault_scope`, lecture seule).
 */

import type { JsonObject, ReminderRule, UUIDv7 } from '../../contracts/core.ts';
import type {
  AiActorKind,
  AppCommand,
  CommandBatch,
  CommandBusContract,
  CommandExecutionResult,
} from '../../contracts/commands.ts';
import type { DuplicateAnalysisResult } from '../../contracts/computeWorkers.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  DismissedDuplicatePair,
} from '../../contracts/store.ts';
import { analyzeDuplicates } from '../../compute/deduplicationEngine.ts';
import { generateUuidV7 } from '../../compute/uuidv7.ts';

const MAX_WBS_DEPTH = 256;
const DEFAULT_MAX_NEAR_DUPLICATES = 3;

export interface DedupActionOptions {
  readonly actorKind?: AiActorKind;
  readonly actorUserId?: UUIDv7 | null;
  readonly idempotencyToken?: string;
  readonly nowMs?: number;
}

export interface KeepOnlyOneDuplicateOptions extends DedupActionOptions {
  readonly allRecords?: readonly CanonicalRecord[];
  readonly confirmCascadeChildren?: boolean;
}

export interface MergeDuplicatePairInput extends DedupActionOptions {
  readonly carnetId: UUIDv7;
  readonly survivor: CanonicalRecord;
  readonly absorbed: CanonicalRecord;
  readonly allRecords: readonly CanonicalRecord[];
  readonly allLinks: readonly CanonicalLink[];
  readonly batchId?: UUIDv7;
  readonly labelKey?: string;
}

export interface MergeDuplicatePairsBatchInput extends DedupActionOptions {
  readonly carnetId: UUIDv7;
  readonly pairs: readonly DuplicateAnalysisResult[];
  readonly allRecords: readonly CanonicalRecord[];
  readonly allLinks: readonly CanonicalLink[];
  readonly batchId?: UUIDv7;
  readonly labelKey?: string;
}

export interface MergeDuplicatePairsBatchResult {
  readonly result: CommandExecutionResult;
  readonly absorbedIds: readonly UUIDv7[];
  readonly updatedSurvivors: ReadonlyMap<UUIDv7, CanonicalRecord>;
}

export interface NearDuplicateCandidate {
  readonly record: CanonicalRecord;
  readonly result: DuplicateAnalysisResult;
}

export interface FindNearDuplicatesOptions {
  readonly carnetId?: UUIDv7 | null;
  readonly dismissedPairs?: readonly DismissedDuplicatePair[];
  readonly lockedVaultScopes?: readonly string[];
  readonly maxResults?: number;
  readonly signal?: AbortSignal;
}

export function isPlainObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Construit la clé canonique triée `min|max` identique à `deduplicationEngine`. */
export function buildPairKey(recordIdA: UUIDv7, recordIdB: UUIDv7): string {
  return recordIdA < recordIdB ? `${recordIdA}|${recordIdB}` : `${recordIdB}|${recordIdA}`;
}

function readDismissedMap(space: CanonicalSpace): Record<string, DismissedDuplicatePair> {
  const raw = space.payload?.dismissedDuplicatePairs;
  const out: Record<string, DismissedDuplicatePair> = {};
  const addEntry = (item: unknown): void => {
    if (!isPlainObject(item)) return;
    const a = typeof item.recordIdA === 'string' ? item.recordIdA : '';
    const b = typeof item.recordIdB === 'string' ? item.recordIdB : '';
    const ts =
      typeof item.dismissedAtMs === 'number' && Number.isFinite(item.dismissedAtMs)
        ? item.dismissedAtMs
        : 0;
    if (!a || !b || a === b) return;
    const [minId, maxId] = a < b ? [a, b] : [b, a];
    out[buildPairKey(minId, maxId)] = { recordIdA: minId, recordIdB: maxId, dismissedAtMs: ts };
  };
  if (Array.isArray(raw)) {
    for (const item of raw) addEntry(item);
  } else if (isPlainObject(raw)) {
    for (const item of Object.values(raw)) addEntry(item);
  }
  return out;
}

export function readDismissedPairs(space: CanonicalSpace): readonly DismissedDuplicatePair[] {
  return Object.values(readDismissedMap(space));
}

function mergeText(survivorText: unknown, absorbedText: unknown): string | undefined {
  const a = typeof survivorText === 'string' ? survivorText.trim() : '';
  const b = typeof absorbedText === 'string' ? absorbedText.trim() : '';
  if (!b) return undefined;
  if (!a) return b;
  return a === b ? undefined : `${a}\n\n${b}`;
}

function mergeReminders(
  base: readonly ReminderRule[],
  extra: readonly ReminderRule[]
): ReminderRule[] | undefined {
  if (extra.length === 0) return undefined;
  const seen = new Set(base.map((r) => JSON.stringify(r)));
  const additions: ReminderRule[] = [];
  for (const rule of extra) {
    const key = JSON.stringify(rule);
    if (!seen.has(key)) {
      seen.add(key);
      additions.push(rule);
    }
  }
  return additions.length > 0 ? [...base, ...additions] : undefined;
}

function isAncestorOf(
  ancestorId: UUIDv7,
  nodeId: UUIDv7,
  recordsById: ReadonlyMap<UUIDv7, CanonicalRecord>
): boolean {
  let cursor = recordsById.get(nodeId)?.parentId ?? null;
  const visited = new Set<UUIDv7>([nodeId]);
  for (let depth = 0; cursor !== null && depth < MAX_WBS_DEPTH; depth += 1) {
    if (cursor === ancestorId) return true;
    if (visited.has(cursor)) return false;
    visited.add(cursor);
    cursor = recordsById.get(cursor)?.parentId ?? null;
  }
  return false;
}

function buildComplementaryPatch(
  survivor: CanonicalRecord,
  absorbed: CanonicalRecord,
  recordsById: ReadonlyMap<UUIDv7, CanonicalRecord>
): Partial<CanonicalRecord> {
  const patch: Record<string, unknown> = {};
  if (isAncestorOf(absorbed.id, survivor.id, recordsById)) {
    let nextParent = absorbed.parentId;
    if (
      nextParent === survivor.id ||
      (nextParent !== null && isAncestorOf(survivor.id, nextParent, recordsById))
    ) {
      nextParent = null;
    }
    patch.parentId = nextParent;
  }
  if (survivor.startLocal === null && absorbed.startLocal !== null) {
    patch.startLocal = absorbed.startLocal;
    patch.startTz = absorbed.startTz;
    patch.startUtcMs = absorbed.startUtcMs;
  }
  if (survivor.endLocal === null && absorbed.endLocal !== null) {
    patch.endLocal = absorbed.endLocal;
    patch.endTz = absorbed.endTz;
    patch.endUtcMs = absorbed.endUtcMs;
  }
  if (survivor.dueLocal === null && absorbed.dueLocal !== null) {
    patch.dueLocal = absorbed.dueLocal;
    patch.dueUtcMs = absorbed.dueUtcMs;
  }
  if (survivor.priorityCode === null && absorbed.priorityCode !== null) {
    patch.priorityCode = absorbed.priorityCode;
  }
  const mergedReminders = mergeReminders(survivor.reminders, absorbed.reminders);
  if (mergedReminders) patch.reminders = mergedReminders;

  const facetPatch: Record<string, JsonObject> = {};
  const survCore = isPlainObject(survivor.facets?.core) ? survivor.facets.core : {};
  const absCore = isPlainObject(absorbed.facets?.core) ? absorbed.facets.core : {};
  const corePatch: JsonObject = {};
  const mergedDesc = mergeText(survCore.description, absCore.description);
  const mergedNotes = mergeText(survCore.notes, absCore.notes);
  if (mergedDesc !== undefined) corePatch.description = mergedDesc;
  if (mergedNotes !== undefined) corePatch.notes = mergedNotes;
  if (Object.keys(corePatch).length > 0) facetPatch.core = corePatch;

  for (const [facetKey, absVal] of Object.entries(absorbed.facets ?? {})) {
    if (facetKey === 'core' || !isPlainObject(absVal) || Object.keys(absVal).length === 0) continue;
    const survVal = survivor.facets?.[facetKey];
    if (!isPlainObject(survVal) || Object.keys(survVal).length === 0) {
      facetPatch[facetKey] = structuredClone(absVal);
    }
  }
  if (Object.keys(facetPatch).length > 0) patch.facets = facetPatch;
  return patch as Partial<CanonicalRecord>;
}

function errorResult(whyKey = 'dedup.error_action'): CommandExecutionResult {
  return { ok: false, code: 'VALIDATION_ERROR', whyKey, howToUnblockKey: 'dedup.near_duplicate_how' };
}

/** Construit le `CommandBatch` atomique (`1` seul `Undo`) de fusion WBS + `links` + Corbeille. */
export function buildMergeDuplicateBatch(input: MergeDuplicatePairInput): CommandBatch | null {
  const { carnetId, survivor, absorbed, allRecords, allLinks } = input;
  if (
    survivor.id === absorbed.id ||
    survivor.vaultScope !== absorbed.vaultScope ||
    survivor.ownerCarnetId !== carnetId ||
    absorbed.ownerCarnetId !== carnetId
  ) {
    return null;
  }

  const recordsById = new Map<UUIDv7, CanonicalRecord>();
  for (const rec of allRecords) recordsById.set(rec.id, rec);
  recordsById.set(survivor.id, survivor);
  recordsById.set(absorbed.id, absorbed);

  const commands: AppCommand[] = [];
  const survPatch = buildComplementaryPatch(survivor, absorbed, recordsById);
  if (Object.keys(survPatch).length > 0) {
    commands.push({
      kind: 'record.update',
      recordId: survivor.id,
      targetCarnetId: carnetId,
      patch: survPatch,
    });
  }

  for (const rec of allRecords) {
    if (
      rec.deletedAt !== null ||
      rec.statusCode === 'supprime' ||
      rec.id === survivor.id ||
      rec.id === absorbed.id ||
      rec.parentId !== absorbed.id ||
      rec.vaultScope !== survivor.vaultScope
    ) {
      continue;
    }
    commands.push({
      kind: 'record.update',
      recordId: rec.id,
      targetCarnetId: carnetId,
      patch: { parentId: survivor.id },
    });
  }

  const existingLinkKeys = new Set<string>();
  for (const link of allLinks) {
    if (link.deletedAt !== null) continue;
    if (link.sourceId === survivor.id || link.targetId === survivor.id) {
      existingLinkKeys.add(`${link.sourceId}|${link.targetId}|${link.relationType}`);
    }
  }
  for (const link of allLinks) {
    if (link.deletedAt !== null || (link.sourceId !== absorbed.id && link.targetId !== absorbed.id)) {
      continue;
    }
    commands.push({
      kind: 'link.delete',
      linkId: link.id,
      sourceRecordId: link.sourceId,
      targetCarnetId: carnetId,
    });
    const nextSourceId = link.sourceId === absorbed.id ? survivor.id : link.sourceId;
    const nextTargetId = link.targetId === absorbed.id ? survivor.id : link.targetId;
    if (nextSourceId === nextTargetId) continue;
    const dedupKey = `${nextSourceId}|${nextTargetId}|${link.relationType}`;
    if (existingLinkKeys.has(dedupKey)) continue;
    existingLinkKeys.add(dedupKey);
    commands.push({
      kind: 'link.upsert',
      targetCarnetId: carnetId,
      link: {
        ...structuredClone(link),
        id: generateUuidV7(input.nowMs),
        sourceId: nextSourceId,
        targetId: nextTargetId,
        hlcUpdated: '',
        deletedAt: null,
      },
    });
  }

  commands.push({
    kind: 'record.trash',
    recordIds: [absorbed.id],
    cascadeActiveChildren: false,
    targetCarnetId: carnetId,
  });

  return {
    batchId: input.batchId ?? generateUuidV7(input.nowMs),
    carnetId,
    labelKey: input.labelKey ?? 'dedup.merge_done',
    actorKind: input.actorKind,
    actorUserId: input.actorUserId,
    idempotencyToken: input.idempotencyToken,
    commands,
  };
}

/** Construit le `CanonicalSpace` mis à jour avec une paire ignorée supplémentaire. */
export function buildSpaceWithDismissedPair(
  space: CanonicalSpace,
  recordIdA: UUIDv7,
  recordIdB: UUIDv7,
  nowMs?: number
): { readonly space: CanonicalSpace; readonly alreadyDismissed: boolean } {
  const [minId, maxId] = recordIdA < recordIdB ? [recordIdA, recordIdB] : [recordIdB, recordIdA];
  const currentMap = readDismissedMap(space);
  const key = buildPairKey(minId, maxId);
  if (key in currentMap) {
    return { space, alreadyDismissed: true };
  }
  const nextMap: Record<string, DismissedDuplicatePair> = {
    ...currentMap,
    [key]: { recordIdA: minId, recordIdB: maxId, dismissedAtMs: nowMs ?? Date.now() },
  };
  return {
    alreadyDismissed: false,
    space: {
      ...structuredClone(space),
      payload: {
        ...structuredClone(space.payload ?? {}),
        dismissedDuplicatePairs: nextMap as unknown as JsonObject,
      },
    },
  };
}

/** Action 1 (`Tout conserver`) : mémorise la paire dans `space.payload.dismissedDuplicatePairs`. */
export async function keepBothDuplicatePair(
  commandBus: CommandBusContract,
  space: CanonicalSpace,
  recordIdA: UUIDv7,
  recordIdB: UUIDv7,
  opts: DedupActionOptions = {}
): Promise<CommandExecutionResult> {
  if (!recordIdA || !recordIdB || recordIdA === recordIdB) return errorResult();
  const built = buildSpaceWithDismissedPair(space, recordIdA, recordIdB, opts.nowMs);
  if (built.alreadyDismissed) {
    return { ok: true, affectedIds: [space.id] };
  }
  return commandBus.dispatch({
    kind: 'space.upsert',
    targetCarnetId: space.kind === 'carnet' ? space.id : null,
    actorKind: opts.actorKind,
    actorUserId: opts.actorUserId,
    idempotencyToken: opts.idempotencyToken,
    space: built.space,
  });
}

/** Compte de manière bornée (`B1`) les descendants actifs (non supprimés / non corbeille) d'un élément WBS. */
export function countActiveDescendants(
  parentId: UUIDv7,
  allRecords: readonly CanonicalRecord[]
): number {
  if (!parentId || allRecords.length === 0) return 0;
  const childrenByParent = new Map<UUIDv7, UUIDv7[]>();
  for (const rec of allRecords) {
    if (rec.parentId === null || rec.deletedAt !== null || rec.trashedAtMs !== null || rec.statusCode === 'supprime') {
      continue;
    }
    const list = childrenByParent.get(rec.parentId);
    if (list) list.push(rec.id);
    else childrenByParent.set(rec.parentId, [rec.id]);
  }
  const visited = new Set<UUIDv7>([parentId]);
  const queue: UUIDv7[] = [parentId];
  let count = 0;
  for (let steps = 0; queue.length > 0 && steps < MAX_WBS_DEPTH * 8; steps += 1) {
    const cur = queue.shift()!;
    for (const childId of childrenByParent.get(cur) ?? []) {
      if (visited.has(childId)) continue;
      visited.add(childId);
      count += 1;
      queue.push(childId);
    }
  }
  return count;
}

/** Action 2 (`Garder A` / `Garder B`) : garde WBS anti-cascade silencieuse avant `record.trash`. */
export async function keepOnlyOneDuplicate(
  commandBus: CommandBusContract,
  carnetId: UUIDv7,
  dropRecordId: UUIDv7,
  opts: KeepOnlyOneDuplicateOptions = {}
): Promise<CommandExecutionResult> {
  if (!dropRecordId) return errorResult();
  const activeChildren = opts.allRecords ? countActiveDescendants(dropRecordId, opts.allRecords) : 0;
  if (activeChildren > 0 && opts.confirmCascadeChildren !== true) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      whyKey: 'dedup.keep_one_children_why',
      howToUnblockKey: 'dedup.keep_one_children_how',
    };
  }
  return commandBus.dispatch({
    kind: 'record.trash',
    recordIds: [dropRecordId],
    cascadeActiveChildren: activeChildren > 0 && opts.confirmCascadeChildren === true,
    targetCarnetId: carnetId,
    actorKind: opts.actorKind,
    actorUserId: opts.actorUserId,
    idempotencyToken: opts.idempotencyToken,
  });
}

function applyPatchToRecordLocal(
  rec: CanonicalRecord,
  patch: Partial<CanonicalRecord>
): CanonicalRecord {
  const nextFacets = { ...rec.facets };
  if (patch.facets && isPlainObject(patch.facets)) {
    for (const [k, v] of Object.entries(patch.facets)) {
      if (isPlainObject(v) && isPlainObject(nextFacets[k])) {
        nextFacets[k] = { ...(nextFacets[k] as JsonObject), ...v };
      } else if (v !== undefined) {
        nextFacets[k] = v;
      }
    }
  }
  return { ...rec, ...patch, facets: nextFacets };
}

/** Applique localement la fusion `absorbed -> survivor` pour synchroniser l'état UI en mémoire. */
export function computeMergedSurvivorLocal(
  survivor: CanonicalRecord,
  absorbed: CanonicalRecord,
  recordsById: ReadonlyMap<UUIDv7, CanonicalRecord>
): CanonicalRecord {
  const patch = buildComplementaryPatch(survivor, absorbed, recordsById);
  return Object.keys(patch).length > 0 ? applyPatchToRecordLocal(survivor, patch) : survivor;
}

/** Action 3 (`Fusionner`) : transfert WBS + `links` + champs complémentaires en `1` `Undo`. */
export async function mergeDuplicatePair(
  commandBus: CommandBusContract,
  input: MergeDuplicatePairInput
): Promise<CommandExecutionResult> {
  const batch = buildMergeDuplicateBatch(input);
  return batch ? commandBus.dispatchBatch(batch) : errorResult();
}

/** Action 3bis (lot) : fusionne plusieurs paires en `1` seul `CommandBatch` (`1` seul `Undo`), sans réutiliser un élément déjà absorbé. */
export async function mergeDuplicatePairsBatch(
  commandBus: CommandBusContract,
  input: MergeDuplicatePairsBatchInput
): Promise<MergeDuplicatePairsBatchResult> {
  const workingRecords = new Map<UUIDv7, CanonicalRecord>(
    input.allRecords.map((r) => [r.id, r])
  );
  let workingLinks: CanonicalLink[] = [...input.allLinks];
  const absorbedIds = new Set<UUIDv7>();
  const updatedSurvivors = new Map<UUIDv7, CanonicalRecord>();
  const allCommands: AppCommand[] = [];

  for (const pair of input.pairs) {
    if (absorbedIds.has(pair.recordIdA) || absorbedIds.has(pair.recordIdB)) continue;
    const survivor = workingRecords.get(pair.recordIdA);
    const absorbed = workingRecords.get(pair.recordIdB);
    if (!survivor || !absorbed) continue;

    const singleBatch = buildMergeDuplicateBatch({
      carnetId: input.carnetId,
      survivor,
      absorbed,
      allRecords: Array.from(workingRecords.values()),
      allLinks: workingLinks,
      nowMs: input.nowMs,
    });
    if (!singleBatch) continue;

    allCommands.push(...singleBatch.commands);
    absorbedIds.add(absorbed.id);
    const nextSurvivor = computeMergedSurvivorLocal(survivor, absorbed, workingRecords);
    workingRecords.set(survivor.id, nextSurvivor);
    updatedSurvivors.set(survivor.id, nextSurvivor);
    workingRecords.delete(absorbed.id);

    for (const [id, rec] of workingRecords.entries()) {
      if (rec.parentId === absorbed.id) {
        workingRecords.set(id, { ...rec, parentId: survivor.id });
      }
    }
    const deletedLinkIds = new Set(
      singleBatch.commands
        .filter((c): c is Extract<AppCommand, { kind: 'link.delete' }> => c.kind === 'link.delete')
        .map((c) => c.linkId)
    );
    const addedLinks = singleBatch.commands
      .filter((c): c is Extract<AppCommand, { kind: 'link.upsert' }> => c.kind === 'link.upsert')
      .map((c) => c.link);
    workingLinks = [
      ...workingLinks.filter((l) => !deletedLinkIds.has(l.id)),
      ...addedLinks,
    ];
  }

  if (allCommands.length === 0) {
    return { result: errorResult(), absorbedIds: [], updatedSurvivors };
  }

  const batch: CommandBatch = {
    batchId: input.batchId ?? generateUuidV7(input.nowMs),
    carnetId: input.carnetId,
    labelKey: input.labelKey ?? 'dedup.merge_done',
    actorKind: input.actorKind,
    actorUserId: input.actorUserId,
    idempotencyToken: input.idempotencyToken,
    commands: allCommands,
  };
  const result = await commandBus.dispatchBatch(batch);
  return {
    result,
    absorbedIds: result.ok ? Array.from(absorbedIds) : [],
    updatedSurvivors: result.ok ? updatedSurvivors : new Map(),
  };
}

/** Action 4 (`Relier`) : crée un lien `relationType: 'related'` idempotent. */
export async function linkDuplicatePair(
  commandBus: CommandBusContract,
  carnetId: UUIDv7,
  recordIdA: UUIDv7,
  recordIdB: UUIDv7,
  existingLinks: readonly CanonicalLink[] = [],
  opts: DedupActionOptions = {}
): Promise<CommandExecutionResult> {
  if (!recordIdA || !recordIdB || recordIdA === recordIdB) return errorResult();
  const alreadyLinked = existingLinks.some(
    (l) =>
      l.deletedAt === null &&
      l.relationType === 'related' &&
      ((l.sourceId === recordIdA && l.targetId === recordIdB) ||
        (l.sourceId === recordIdB && l.targetId === recordIdA))
  );
  if (alreadyLinked) return { ok: true, affectedIds: [recordIdA, recordIdB] };
  return commandBus.dispatch({
    kind: 'link.upsert',
    targetCarnetId: carnetId,
    actorKind: opts.actorKind,
    actorUserId: opts.actorUserId,
    idempotencyToken: opts.idempotencyToken,
    link: {
      id: generateUuidV7(opts.nowMs),
      scopeCarnetId: carnetId,
      sourceId: recordIdA,
      targetId: recordIdB,
      relationType: 'related',
      meta: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    },
  });
}

/** Détecte des doublons proches avant création (`vault_scope` Fail-Closed, zéro écriture). */
export function findNearDuplicateCandidates(
  draft: CanonicalRecord,
  existingRecords: readonly CanonicalRecord[],
  options: FindNearDuplicatesOptions = {}
): readonly NearDuplicateCandidate[] {
  const maxResults = Math.max(1, options.maxResults ?? DEFAULT_MAX_NEAR_DUPLICATES);
  const locked = new Set(options.lockedVaultScopes ?? []);
  if (draft.vaultScope !== null && locked.has(draft.vaultScope)) return [];
  const draftId = draft.id || '__draft_near_dup__';
  const draftRecord: CanonicalRecord = {
    ...draft,
    id: draftId,
    deletedAt: null,
    encryptedPayload: null,
  };
  const byId = new Map<UUIDv7, CanonicalRecord>();
  const scoped: CanonicalRecord[] = [draftRecord];
  for (const rec of existingRecords) {
    if (!rec || rec.id === draftId || rec.deletedAt !== null || rec.encryptedPayload !== null) continue;
    if (rec.vaultScope !== draft.vaultScope) continue;
    byId.set(rec.id, rec);
    scoped.push(rec);
  }
  if (scoped.length < 2) return [];
  const matches = analyzeDuplicates({
    records: scoped,
    carnetId: options.carnetId ?? draft.ownerCarnetId,
    dismissedPairs: options.dismissedPairs,
    includeDismissed: false,
    lockedVaultScopes: options.lockedVaultScopes,
    signal: options.signal,
  });
  const candidates: NearDuplicateCandidate[] = [];
  for (const m of matches) {
    if (m.classification === 'valid_distinct') continue;
    const otherId =
      m.recordIdA === draftId ? m.recordIdB : m.recordIdB === draftId ? m.recordIdA : null;
    if (!otherId) continue;
    const other = byId.get(otherId);
    if (!other) continue;
    candidates.push({ record: other, result: m });
    if (candidates.length >= maxResults) break;
  }
  return candidates;
}
