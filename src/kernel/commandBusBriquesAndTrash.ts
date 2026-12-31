/**
 * @file src/kernel/commandBusBriquesAndTrash.ts
 * @description Sous-module extrait de `commandBus.ts` (scission préventive 4.1a.8, `I.4` & `I.6`) :
 *   - `execTrashOrRestoreStep` : corbeille avec `preTrashStatus`/`previousParentId` et détachement orphelin ;
 *   - `execBriqueEnableStep` : activation `Option M1` (`instanceId` / `instanceLabel` / config) en 1 `Undo` ;
 *   - `execBriquePurgeZeroTraceStep` : garde Fail-Closed `assertPurgeableBriqueTarget` + préservation instances sœurs ;
 *   - `execSpaceOrLinkStep` : mutations `space.upsert`, `space.delete`, `link.upsert` et `link.delete`.
 */

import type { HlcTimestamp, JsonObject, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type {
  AppCommand, UndoExpectedEntityHlc, UndoableOperation, UndoableTransaction,
} from '../contracts/commands.ts';
import type { EntitlementGateContract } from '../contracts/entitlements.ts';
import type { UserContextContract } from '../contracts/extensibility.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace, SyncEntityTable } from '../contracts/store.ts';
import { assertPurgeableBriqueTarget, parseBriqueModuleKey } from '../compute/moduleKeyUtils.ts';
import {
  type CommandBusDataPort, type CommandFail, type CommandStepHelperContext, type StepOutcome,
  SPACE_UNDO_REMOVE_KEYS_FIELD, clone, dedupeIds, doneIrreversible, fail,
  hasActiveDescendantsOutside, isClosedStatus, isEntitlementReadOnly, isObj,
  profileUid, setLru, tombstoneOp, upsertOp,
} from './commandBusHelpers.ts';

const RESTORABLE_STATUS_CODES: ReadonlySet<SystemStatusCode> = new Set([
  'active', 'nouveau', 'en_attente', 'bloque', 'reporte', 'termine', 'archivable',
]);
const MAX_QUERY_PAGES = 500;
const MAX_SUBTREE_NODES = 10_000;

export interface SpaceLinkStepDeps {
  readonly userContext: UserContextContract;
  readonly entitlementGate: EntitlementGateContract;
  readonly linkCache: Map<UUIDv7, CanonicalLink>;
  readonly maxLinkCache: number;
  purgeCarnetUndo(carnetId: UUIDv7): void;
  invalidateUndoEntities(entityIds: readonly UUIDv7[]): void;
}

function readPreTrashStatus(record: CanonicalRecord): SystemStatusCode | null {
  const coreFacet = isObj(record.facets.core) ? record.facets.core : null;
  const legacyTrashFacet = isObj(record.facets.corbeille) ? record.facets.corbeille : null;
  const candidate = coreFacet?.preTrashStatus ?? legacyTrashFacet?.preTrashStatus;
  if (typeof candidate === 'string' && RESTORABLE_STATUS_CODES.has(candidate as SystemStatusCode)) {
    return candidate as SystemStatusCode;
  }
  return null;
}

function buildTrashedFacets(record: CanonicalRecord): Record<string, JsonObject> {
  const nextFacets = clone(record.facets);
  if (record.statusCode !== 'supprime') {
    const prevCore = isObj(nextFacets.core) ? clone(nextFacets.core) : {};
    nextFacets.core = { ...prevCore, preTrashStatus: record.statusCode, previousParentId: record.parentId };
  }
  return nextFacets;
}

function buildRestoredFacets(record: CanonicalRecord): Record<string, JsonObject> {
  const nextFacets = clone(record.facets);
  if (isObj(nextFacets.core)) {
    const nextCore = clone(nextFacets.core);
    if ('preTrashStatus' in nextCore) nextCore.preTrashStatus = null;
    if ('previousParentId' in nextCore) nextCore.previousParentId = null;
    nextFacets.core = nextCore;
  }
  if (isObj(nextFacets.corbeille)) {
    nextFacets.corbeille = { preTrashStatus: null, previousParentId: null };
  }
  return nextFacets;
}

async function resolveRestoredParentId(
  ctx: CommandStepHelperContext, record: CanonicalRecord, restoredIds: ReadonlySet<UUIDv7>
): Promise<UUIDv7 | null> {
  if (record.parentId === null || record.parentId === record.id) return null;
  if (restoredIds.has(record.parentId)) return record.parentId;
  const parentRec = (await ctx.dataPort.getRecord(record.parentId, true)).record;
  if (!parentRec || parentRec.deletedAt !== null || parentRec.statusCode === 'supprime') return null;
  return record.parentId;
}

/** Exécute `record.trash` ou `record.restore` en 1 transaction `Undo` (`I.6`). */
export async function execTrashOrRestoreStep(
  ctx: CommandStepHelperContext,
  cmd: Extract<AppCommand, { kind: 'record.trash' | 'record.restore' }>
): Promise<StepOutcome> {
  const roots = cmd.recordIds.length > 0 ? await ctx.loadRecords(cmd.recordIds) : [];
  if (roots.length === 0) return fail('VALIDATION_ERROR');
  if (cmd.kind === 'record.trash' && cmd.cascadeActiveChildren !== true) {
    const rootIdSet = new Set<UUIDv7>(roots.map((r) => r.id));
    if (await hasActiveDescendantsOutside(ctx, roots, rootIdSet)) {
      return fail(
        'VALIDATION_ERROR',
        'notify.wbs_parent_blocked_why',
        'notify.wbs_parent_blocked_how'
      );
    }
  }
  const targets = cmd.kind === 'record.trash' && cmd.cascadeActiveChildren
    ? await ctx.collectSubtree(roots, true)
    : roots;
  const err = await ctx.assertWritable([cmd.targetCarnetId, ...targets.map((r) => r.ownerCarnetId)], cmd.actorUserId);
  if (err) return err;

  const nowMs = ctx.now();
  const acc = ctx.createAcc();
  if (cmd.kind === 'record.trash') {
    for (const b of targets) {
      await acc.saveRecord(b, {
        ...clone(b), statusCode: 'supprime', trashedAtMs: nowMs, facets: buildTrashedFacets(b),
      });
    }
    return acc.finish(cmd.targetCarnetId ?? roots[0].ownerCarnetId, 'action.delete');
  }

  const restoredIds = new Set<UUIDv7>(targets.map((r) => r.id));
  for (const b of targets) {
    const preStatus = readPreTrashStatus(b);
    const nextStatus: SystemStatusCode = b.statusCode === 'supprime' ? (preStatus ?? 'active') : b.statusCode;
    const nextParentId = await resolveRestoredParentId(ctx, b, restoredIds);
    await acc.saveRecord(b, {
      ...clone(b), statusCode: nextStatus, parentId: nextParentId,
      trashedAtMs: null, deletedAt: null,
      ...(isClosedStatus(nextStatus) ? {} : { archivedAtMs: null }),
      facets: buildRestoredFacets(b),
    });
  }
  return acc.finish(cmd.targetCarnetId ?? roots[0].ownerCarnetId, 'action.restore');
}

/** Active une brique mono-instance ou une instance `Option M1` en 1 transaction `Undo` (`I.4`). */
export async function execBriqueEnableStep(
  ctx: CommandStepHelperContext,
  cmd: Extract<AppCommand, { kind: 'brique.enable' }>
): Promise<StepOutcome> {
  const sp = (await ctx.dataPort.getSpace(cmd.carnetId)).space;
  if (!sp || (sp.kind !== 'carnet' && sp.kind !== 'meta_carnet')) return fail('VALIDATION_ERROR');
  if (sp.kind === 'meta_carnet') return fail('READ_ONLY_CARNET');
  const err = await ctx.assertWritable([cmd.carnetId], cmd.actorUserId);
  if (err) return err;

  const trimmedBrique = typeof cmd.briqueId === 'string' ? cmd.briqueId.trim() : '';
  const trimmedInstance = typeof cmd.instanceId === 'string' ? cmd.instanceId.trim() : '';
  const moduleKey = trimmedInstance.length > 0 ? trimmedInstance : trimmedBrique;
  const parsed = parseBriqueModuleKey(moduleKey);
  if (!parsed.isValid) return fail('VALIDATION_ERROR');
  if (trimmedInstance.length > 0 && trimmedBrique.length > 0 && parsed.briqueId !== trimmedBrique) {
    return fail('VALIDATION_ERROR');
  }

  const currentModules = Array.isArray(sp.payload.enabledModules) ? [...(sp.payload.enabledModules as string[])] : [];
  const nextPayload = clone(sp.payload);
  nextPayload.enabledModules = currentModules.includes(moduleKey) ? currentModules : [...currentModules, moduleKey];

  const hadModuleConfigBefore = Object.prototype.hasOwnProperty.call(sp.payload, moduleKey);
  const trimmedLabel = typeof cmd.instanceLabel === 'string' ? cmd.instanceLabel.trim() : '';
  const writesModuleConfig = trimmedLabel.length > 0 || Boolean(cmd.initialConfigPatch);
  if (writesModuleConfig) {
    const existingCfg = isObj(nextPayload[moduleKey]) ? clone(nextPayload[moduleKey] as JsonObject) : {};
    const patchCfg = cmd.initialConfigPatch ? clone(cmd.initialConfigPatch) : {};
    nextPayload[moduleKey] = {
      ...existingCfg, ...patchCfg,
      ...(trimmedLabel.length > 0 ? { instanceLabel: trimmedLabel } : {}),
    };
  }

  const beforePayload = clone(sp.payload);
  beforePayload.enabledModules = currentModules;
  const undoBeforeSpace = { ...clone(sp), payload: beforePayload };
  const addedModuleConfig = writesModuleConfig && !hadModuleConfigBefore;

  const acc = ctx.createAcc();
  await acc.saveSpace(
    undoBeforeSpace,
    { ...clone(sp), payload: nextPayload },
    addedModuleConfig ? { undoRemovePayloadKeys: [moduleKey] } : undefined
  );
  return acc.finish(cmd.carnetId, 'action.save');
}

/** Purge chirurgicale `Option B` (« Zéro Trace ») avec garde Fail-Closed préalable (`I.4`). */
export async function execBriquePurgeZeroTraceStep(
  ctx: CommandStepHelperContext,
  cmd: Extract<AppCommand, { kind: 'brique.purge_zero_trace' }>,
  onPurged: (carnetId: UUIDv7) => void
): Promise<StepOutcome> {
  const trimmedBrique = typeof cmd.briqueId === 'string' ? cmd.briqueId.trim() : '';
  const trimmedInstance = typeof cmd.instanceId === 'string' ? cmd.instanceId.trim() : '';
  const targetKey = trimmedInstance.length > 0 ? trimmedInstance : trimmedBrique;
  const check = assertPurgeableBriqueTarget(targetKey);
  if (!check.ok) return fail('VALIDATION_ERROR');
  if (trimmedInstance.length > 0 && trimmedBrique.length > 0 && check.briqueId !== trimmedBrique) {
    return fail('VALIDATION_ERROR');
  }

  const sp = (await ctx.dataPort.getSpace(cmd.carnetId)).space;
  if (!sp) return fail('VALIDATION_ERROR');
  const err = await ctx.assertWritable([cmd.carnetId], cmd.actorUserId);
  if (err) return err;
  if (!cmd.confirmedDoubleCheck) return fail('VALIDATION_ERROR');

  await ctx.dataPort.purgeBriqueFacet(
    cmd.carnetId, cmd.briqueId, check.instanceId ? { instanceId: check.instanceId } : undefined
  );
  if (sp.kind === 'carnet') {
    const nextPayload = clone(sp.payload);
    const cur = Array.isArray(sp.payload.enabledModules) ? (sp.payload.enabledModules as string[]) : [];
    nextPayload.enabledModules = cur.filter((id) => id !== check.facetKey);
    delete nextPayload[check.facetKey];
    await ctx.dataPort.upsertSpace(
      { ...clone(sp), payload: nextPayload, hlcUpdated: '' },
      { removePayloadKeys: [check.facetKey] }
    );
  }
  onPurged(cmd.carnetId);
  return doneIrreversible([cmd.carnetId], 'action.delete_permanently');
}

/** Exécute `space.upsert`, `space.delete`, `link.upsert` et `link.delete`. */
export async function execSpaceOrLinkStep(
  ctx: CommandStepHelperContext,
  cmd: Extract<AppCommand, { kind: 'space.upsert' | 'space.delete' | 'link.upsert' | 'link.delete' }>,
  deps: SpaceLinkStepDeps
): Promise<StepOutcome> {
  const dp = ctx.dataPort;
  if (cmd.kind === 'space.upsert') {
    const demotingAdmin =
      cmd.space.kind === 'user_profile' &&
      cmd.space.payload?.role !== undefined &&
      cmd.space.payload.role !== 'admin' &&
      deps.userContext.isLastActiveAdmin(profileUid(cmd.space));
    if (demotingAdmin) return fail('LAST_ADMIN_PROTECTED');
    const ex = (await dp.getSpace(cmd.space.id)).space;
    if (ex?.kind === 'carnet') {
      const err = await ctx.assertWritable([ex.id], cmd.actorUserId);
      if (err) return err;
    } else if (!ex && cmd.space.kind === 'carnet' && isEntitlementReadOnly(cmd.space, deps.entitlementGate)) {
      return fail('READ_ONLY_CARNET');
    }
    if (!ex && cmd.space.kind === 'carnet') {
      const saved = await dp.upsertSpace({ ...clone(cmd.space), deletedAt: null, hlcUpdated: '' });
      return doneIrreversible([saved.spaceId], 'action.save');
    }
    const acc = ctx.createAcc();
    const sid = await acc.saveSpace(ex, { ...clone(cmd.space), deletedAt: null });
    return acc.finish(cmd.space.kind === 'carnet' ? sid : (cmd.targetCarnetId ?? sid), 'action.save');
  }

  if (cmd.kind === 'space.delete') {
    const ex = (await dp.getSpace(cmd.spaceId)).space;
    const uid = ex?.kind === 'user_profile' ? profileUid(ex) : (!ex ? cmd.spaceId : null);
    if (uid && deps.userContext.isLastActiveAdmin(uid)) return fail('LAST_ADMIN_PROTECTED');
    if (ex?.kind === 'carnet') {
      const err = await ctx.assertWritable([ex.id], cmd.actorUserId);
      if (err) return err;
    }
    if (!cmd.confirmedDoubleCheck) return fail('VALIDATION_ERROR');
    if (ex?.kind === 'carnet') {
      await dp.deleteCarnetZeroTrace(cmd.spaceId);
      deps.purgeCarnetUndo(cmd.spaceId);
    } else {
      await dp.deleteTombstone('spaces', cmd.spaceId);
      deps.invalidateUndoEntities([cmd.spaceId]);
    }
    return doneIrreversible([cmd.spaceId], 'action.delete_permanently');
  }

  if (cmd.kind === 'link.upsert') {
    const cid = cmd.targetCarnetId ?? cmd.link.scopeCarnetId;
    const err = await ctx.assertWritable([cid], cmd.actorUserId);
    if (err) return err;
    const outgoing = await dp.queryLinks({ recordId: cmd.link.sourceId, direction: 'outgoing', includeDeleted: true });
    const before = outgoing.links.find((l) => l.id === cmd.link.id && l.deletedAt === null) ?? null;
    const acc = ctx.createAcc();
    await acc.saveLink(before, { ...clone(cmd.link), deletedAt: null });
    return acc.finish(cid, 'action.save');
  }

  let cached = deps.linkCache.get(cmd.linkId) ?? null;
  if (!cached && cmd.sourceRecordId) {
    const res = await dp.queryLinks({ recordId: cmd.sourceRecordId, direction: 'both', includeDeleted: true });
    const found = res.links.find((l) => l.id === cmd.linkId && l.deletedAt === null) ?? null;
    if (found) {
      cached = found;
      setLru(deps.linkCache, found.id, clone(found), deps.maxLinkCache);
    }
  }
  let resolvedScope: UUIDv7 | null = cached?.scopeCarnetId ?? null;
  if (!resolvedScope && cached) {
    resolvedScope = (await dp.getRecord(cached.sourceId, true)).record?.ownerCarnetId ?? null;
  }
  if (!cached && !cmd.targetCarnetId) return fail('VALIDATION_ERROR');
  const err = await ctx.assertWritable([cmd.targetCarnetId, resolvedScope], cmd.actorUserId);
  if (err) return err;
  await dp.deleteTombstone('links', cmd.linkId);
  deps.linkCache.delete(cmd.linkId);
  const undoCid = cmd.targetCarnetId ?? resolvedScope;
  if (cached && undoCid) {
    const hlc = await readEntityHlc(dp, 'links', cmd.linkId, cached.sourceId);
    return {
      ok: true, affectedIds: [cmd.linkId], undoCarnetId: undoCid, labelKey: 'action.remove', undoable: true,
      doOps: [tombstoneOp('links', cmd.linkId, { sourceId: cached.sourceId })],
      undoOps: [upsertOp('links', cached.id, cached)],
      expectedEntityHlcs: hlc ? [{ entityId: cmd.linkId, expectedHlc: hlc }] : [],
    };
  }
  deps.invalidateUndoEntities([cmd.linkId]);
  return doneIrreversible([cmd.linkId], 'action.remove');
}

export async function queryAllRecordsPaged(
  dp: CommandBusDataPort, ownerCarnetId: UUIDv7 | null, includeAll: boolean
): Promise<CanonicalRecord[]> {
  const items: CanonicalRecord[] = [];
  let offset = 0;
  for (let pageIndex = 0; pageIndex < MAX_QUERY_PAGES; pageIndex += 1) {
    const { page } = await dp.queryRecords({
      ownerCarnetId, includeArchived: includeAll, includeTrashed: includeAll, limit: 80, offset,
    });
    items.push(...page.items);
    if (!page.hasMore || page.nextOffset === null || page.nextOffset <= offset) return items;
    offset = page.nextOffset;
  }
  throw new Error(`Pagination queryRecords interrompue : plafond MAX_QUERY_PAGES (${MAX_QUERY_PAGES}) atteint.`);
}

export async function collectRecordSubtree(
  dp: CommandBusDataPort, roots: readonly CanonicalRecord[], activeOnly: boolean
): Promise<CanonicalRecord[]> {
  const byId = new Map<UUIDv7, CanonicalRecord>(roots.map((r) => [r.id, r]));
  const all: CanonicalRecord[] = [];
  for (const cid of new Set(roots.map((r) => r.ownerCarnetId))) {
    all.push(...(await queryAllRecordsPaged(dp, cid, !activeOnly)));
  }
  const queue = roots.map((r) => r.id);
  let iterations = 0;
  while (queue.length > 0 && byId.size < MAX_SUBTREE_NODES && iterations < MAX_SUBTREE_NODES) {
    iterations += 1;
    const pid = queue.shift()!;
    for (const c of all) {
      if (byId.size >= MAX_SUBTREE_NODES) break;
      if (c.parentId !== pid || byId.has(c.id)) continue;
      if (activeOnly && isClosedStatus(c.statusCode)) continue;
      byId.set(c.id, c);
      queue.push(c.id);
    }
  }
  return Array.from(byId.values());
}

export async function readEntityHlc(
  dp: CommandBusDataPort, table: SyncEntityTable, entityId: UUIDv7, sourceId?: UUIDv7
): Promise<HlcTimestamp | null> {
  if (table === 'records') return (await dp.getRecord(entityId, true)).record?.hlcUpdated ?? null;
  if (table === 'spaces') return (await dp.getSpace(entityId, true)).space?.hlcUpdated ?? null;
  if (table === 'links' && sourceId) {
    const res = await dp.queryLinks({ recordId: sourceId, direction: 'outgoing', includeDeleted: true });
    return res.links.find((l) => l.id === entityId)?.hlcUpdated ?? null;
  }
  return null;
}

export async function verifyTransactionHlcs(
  dp: CommandBusDataPort, tx: UndoableTransaction, onConflict: (entityId: UUIDv7) => void
): Promise<CommandFail | null> {
  const meta = new Map<UUIDv7, { table: SyncEntityTable; sourceId?: UUIDv7 }>();
  for (const op of [...tx.doOps, ...tx.undoOps]) {
    const patchSource = typeof op.patch?.sourceId === 'string' ? op.patch.sourceId : undefined;
    meta.set(op.entityId, { table: op.entityTable, sourceId: patchSource ?? meta.get(op.entityId)?.sourceId });
  }
  for (const exp of tx.expectedEntityHlcs) {
    const info = meta.get(exp.entityId);
    if (info && (await readEntityHlc(dp, info.table, exp.entityId, info.sourceId)) !== exp.expectedHlc) {
      onConflict(exp.entityId);
      return fail('CONFLICT');
    }
  }
  return null;
}

export async function replayUndoOperations(
  dp: CommandBusDataPort,
  ops: readonly UndoableOperation[],
  linkCache: Map<UUIDv7, CanonicalLink>,
  maxLinkCache: number
): Promise<{ readonly newHlcs: UndoExpectedEntityHlc[]; readonly affectedIds: UUIDv7[] }> {
  const hlcMap = new Map<UUIDv7, HlcTimestamp>();
  const affectedIds: UUIDv7[] = [];
  for (const op of ops) {
    affectedIds.push(op.entityId);
    if (op.opKind === 'delete_tombstone') {
      await dp.deleteTombstone(op.entityTable, op.entityId);
      if (op.entityTable === 'links') linkCache.delete(op.entityId);
      const srcId = typeof op.patch?.sourceId === 'string' ? op.patch.sourceId : undefined;
      const hlc = await readEntityHlc(dp, op.entityTable, op.entityId, srcId);
      if (hlc) hlcMap.set(op.entityId, hlc);
    } else if (op.opKind === 'upsert_fields') {
      const patch = { ...clone(op.patch), hlcUpdated: '' };
      if (op.entityTable === 'records') {
        const s = await dp.upsertRecord(patch as unknown as CanonicalRecord);
        hlcMap.set(s.recordId, s.hlc);
      } else if (op.entityTable === 'spaces') {
        const rawRemoveKeys = (patch as Record<string, unknown>)[SPACE_UNDO_REMOVE_KEYS_FIELD];
        delete (patch as Record<string, unknown>)[SPACE_UNDO_REMOVE_KEYS_FIELD];
        const removePayloadKeys = Array.isArray(rawRemoveKeys)
          ? rawRemoveKeys.filter((k): k is string => typeof k === 'string')
          : [];
        const s = removePayloadKeys.length > 0
          ? await dp.upsertSpace(patch as unknown as CanonicalSpace, { removePayloadKeys })
          : await dp.upsertSpace(patch as unknown as CanonicalSpace);
        hlcMap.set(s.spaceId, s.hlc);
      } else if (op.entityTable === 'links') {
        const link = patch as unknown as CanonicalLink;
        const s = await dp.upsertLink(link);
        setLru(linkCache, s.linkId, clone(link), maxLinkCache);
        hlcMap.set(s.linkId, s.hlc);
      }
    }
  }
  return {
    newHlcs: Array.from(hlcMap, ([entityId, expectedHlc]) => ({ entityId, expectedHlc })),
    affectedIds: dedupeIds(affectedIds),
  };
}
