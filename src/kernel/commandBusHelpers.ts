/**
 * @file src/kernel/commandBusHelpers.ts
 * @description Micro-module d'aide interne du `CommandBus` (`src/kernel/`, Arbitrage 3A) :
 *   types internes d'accumulation transactionnelle, utilitaires purs (clonage, HLC, ACL, décalage
 *   de dates, LRU) et exécuteurs spécialisés (`transfer_carnet`, `propagate_wbs`, récurrences).
 */

import type {
  CarnetAccessLevel,
  CarnetVisibility,
  HlcTimestamp,
  JsonObject,
  SystemStatusCode,
  UUIDv7,
} from '../contracts/core.ts';
import type {
  AppCommand,
  CommandErrorCode,
  CommandExecutionResult,
  UndoExpectedEntityHlc,
  UndoableOperation,
} from '../contracts/commands.ts';
import type { EntitlementGateContract } from '../contracts/entitlements.ts';
import type { CarnetAccessRule } from '../contracts/extensibility.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace, SpaceKind, SyncEntityTable } from '../contracts/store.ts';
import type { PaginatedRecordsPage, PaginatedRecordsQuery } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';

/** Port d'accès données minimal satisfait nativement par `DataWorkerClient`. */
export interface CommandBusDataPort {
  getRecord(recordId: UUIDv7, includeDeleted?: boolean): Promise<{ readonly record: CanonicalRecord | null }>;
  upsertRecord(record: CanonicalRecord): Promise<{ readonly recordId: UUIDv7; readonly hlc: HlcTimestamp }>;
  getSpace(spaceId: UUIDv7 | 'app_global_preferences', includeDeleted?: boolean): Promise<{ readonly space: CanonicalSpace | null }>;
  listSpaces(spaceKind?: SpaceKind, includeDeleted?: boolean): Promise<{ readonly spaces: readonly CanonicalSpace[] }>;
  upsertSpace(space: CanonicalSpace): Promise<{ readonly spaceId: UUIDv7 | 'app_global_preferences'; readonly hlc: HlcTimestamp }>;
  queryLinks(params: { readonly recordId: UUIDv7; readonly direction?: 'outgoing' | 'incoming' | 'both'; readonly relationType?: string; readonly scopeCarnetId?: UUIDv7 | null; readonly includeDeleted?: boolean }): Promise<{ readonly links: readonly CanonicalLink[]; readonly incomingCount: number }>;
  upsertLink(link: CanonicalLink): Promise<{ readonly linkId: UUIDv7; readonly hlc: HlcTimestamp }>;
  deleteTombstone(entityTable: SyncEntityTable, entityId: UUIDv7, hlc?: HlcTimestamp): Promise<{ readonly entityId: UUIDv7 }>;
  purgeBriqueFacet(carnetId: UUIDv7, briqueId: string): Promise<{ readonly purgedCount: number }>;
  deleteCarnetZeroTrace(carnetId: UUIDv7): Promise<{ readonly carnetId: UUIDv7; readonly deletedRecordsCount: number; readonly deletedLinksCount: number }>;
  queryRecords(query: PaginatedRecordsQuery): Promise<{ readonly page: PaginatedRecordsPage }>;
}

export type CommandFail = Extract<CommandExecutionResult, { ok: false }>;

export interface StepSuccess {
  readonly ok: true;
  readonly affectedIds: UUIDv7[];
  readonly undoCarnetId: UUIDv7 | null;
  readonly labelKey: string;
  readonly undoable: boolean;
  readonly doOps: UndoableOperation[];
  readonly undoOps: UndoableOperation[];
  readonly expectedEntityHlcs: UndoExpectedEntityHlc[];
}

export type StepOutcome = StepSuccess | CommandFail;

export interface TxAcc {
  saveRecord(before: CanonicalRecord | null, next: CanonicalRecord): Promise<UUIDv7>;
  saveSpace(before: CanonicalSpace | null, next: CanonicalSpace): Promise<UUIDv7>;
  saveLink(before: CanonicalLink | null, next: CanonicalLink): Promise<UUIDv7>;
  finish(undoCarnetId: UUIDv7 | null, labelKey: string): StepSuccess;
}

export interface CommandStepHelperContext {
  readonly dataPort: CommandBusDataPort;
  readonly now: () => number;
  createAcc(): TxAcc;
  assertWritable(ids: readonly (UUIDv7 | null | undefined)[], actorUserId?: UUIDv7 | null): Promise<CommandFail | null>;
  loadRecords(ids: readonly UUIDv7[]): Promise<CanonicalRecord[]>;
  queryAllRecords(ownerCarnetId: UUIDv7 | null, includeAll: boolean): Promise<CanonicalRecord[]>;
  collectSubtree(roots: readonly CanonicalRecord[], activeOnly: boolean): Promise<CanonicalRecord[]>;
}

const ERR_KEYS: Partial<Record<CommandErrorCode, readonly [string, string]>> = {
  READ_ONLY_CARNET: ['notify.blocked_readonly_why', 'notify.blocked_readonly_how'],
  LAST_ADMIN_PROTECTED: ['notify.blocked_last_admin_why', 'notify.blocked_last_admin_how'],
  AI_HUMAN_CONFIRMATION_REQUIRED: ['notify.ai_confirm_required_why', 'notify.ai_confirm_required_how'],
  CONFLICT: ['notify.undo_conflict_why', 'notify.undo_conflict_how'],
  VALIDATION_ERROR: ['notify.validation_error_why', 'notify.validation_error_how'],
};
const MAX_WBS_ANCESTOR_DEPTH = 256;

export const isObj = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

export const clone = <T>(v: T): T => structuredClone(v);

export const dedupeIds = (ids: readonly UUIDv7[]): UUIDv7[] => Array.from(new Set(ids));

export const fail = (code: CommandErrorCode): CommandFail => {
  const [whyKey, howToUnblockKey] = ERR_KEYS[code] ?? ['notify.blocked_default_why', 'notify.blocked_default_how'];
  return { ok: false, code, whyKey, howToUnblockKey };
};

export const upsertOp = (entityTable: SyncEntityTable, entityId: UUIDv7, entity: object): UndoableOperation => ({
  entityTable,
  entityId,
  opKind: 'upsert_fields',
  patch: clone({ ...entity, hlcUpdated: '' }) as unknown as JsonObject,
});

export const tombstoneOp = (entityTable: SyncEntityTable, entityId: UUIDv7, extra?: JsonObject): UndoableOperation => ({
  entityTable,
  entityId,
  opKind: 'delete_tombstone',
  patch: { deletedAt: '', ...(extra ?? {}) },
});

export const profileUid = (sp: CanonicalSpace): UUIDv7 =>
  typeof sp.payload?.userId === 'string' && sp.payload.userId ? sp.payload.userId : sp.id;

export const doneIrreversible = (affectedIds: UUIDv7[], labelKey: string): StepSuccess => ({
  ok: true,
  affectedIds,
  undoCarnetId: null,
  labelKey,
  undoable: false,
  doOps: [],
  undoOps: [],
  expectedEntityHlcs: [],
});

export const dedupeHlcs = (entries: readonly UndoExpectedEntityHlc[]): UndoExpectedEntityHlc[] => {
  const m = new Map<UUIDv7, HlcTimestamp>();
  for (const e of entries) m.set(e.entityId, e.expectedHlc);
  return Array.from(m, ([entityId, expectedHlc]) => ({ entityId, expectedHlc }));
};

export const isEntitlementReadOnly = (space: CanonicalSpace, gate: EntitlementGateContract): boolean =>
  space.templateId?.trim() ? gate.isCarnetReadOnlyByEntitlement(space.templateId) : false;

export function extractAccessRule(space: CanonicalSpace): CarnetAccessRule {
  const src = isObj(space.payload?.access) ? space.payload.access : (space.payload ?? {});
  const v = src.visibility;
  const acl: Record<UUIDv7, CarnetAccessLevel> = {};
  if (isObj(src.acl)) {
    for (const [u, l] of Object.entries(src.acl)) {
      if (l === 'none' || l === 'read' || l === 'write') acl[u] = l;
    }
  }
  return {
    visibility: (v === 'private' || v === 'shared' || v === 'public' ? v : 'private') as CarnetVisibility,
    ownerUserId: typeof src.ownerUserId === 'string' && src.ownerUserId ? src.ownerUserId : null,
    acl,
  };
}

export function mergeFacets(base: Record<string, JsonObject>, patch?: Record<string, JsonObject>): Record<string, JsonObject> {
  const out = clone(base);
  if (patch) {
    for (const [k, v] of Object.entries(patch)) {
      if (isObj(v)) out[k] = { ...(out[k] ?? {}), ...clone(v) };
    }
  }
  return out;
}

export function shiftIsoLocal(iso: string | null, deltaMs: number): string | null {
  if (!iso || !Number.isFinite(deltaMs) || deltaMs === 0) return iso;
  const dOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const dt = new Date(dOnly ? `${iso}T00:00:00.000Z` : (iso.endsWith('Z') ? iso : `${iso}Z`));
  return Number.isNaN(dt.getTime()) ? iso : new Date(dt.getTime() + deltaMs).toISOString().slice(0, dOnly ? 10 : 19);
}

export function setLru<K, V>(map: Map<K, V>, key: K, val: V, maxSize: number): void {
  map.delete(key);
  map.set(key, val);
  while (map.size > maxSize) {
    const k = map.keys().next();
    if (k.done) break;
    map.delete(k.value);
  }
}

export async function execTransferCarnetStep(
  ctx: CommandStepHelperContext,
  cmd: Extract<AppCommand, { kind: 'record.transfer_carnet' }>
): Promise<StepOutcome> {
  const dp = ctx.dataPort;
  const dest = cmd.rootRecordIds.length ? (await dp.getSpace(cmd.destinationCarnetId)).space : null;
  if (!dest) return fail('VALIDATION_ERROR');
  const destErr = await ctx.assertWritable([cmd.destinationCarnetId], cmd.actorUserId);
  if (destErr) return destErr;
  const roots = await ctx.loadRecords(cmd.rootRecordIds);
  if (!roots.length) return fail('VALIDATION_ERROR');
  if (cmd.mode === 'move') {
    const srcErr = await ctx.assertWritable([cmd.sourceCarnetId, ...roots.map((r) => r.ownerCarnetId)], cmd.actorUserId);
    if (srcErr) return srcErr;
  }
  const subtree = await ctx.collectSubtree(roots, false);
  const acc = ctx.createAcc();
  if (cmd.enableBriqueIds?.length) {
    const cur = Array.isArray(dest.payload.enabledModules) ? [...(dest.payload.enabledModules as string[])] : [];
    const nextMods = Array.from(new Set([...cur, ...cmd.enableBriqueIds]));
    if (nextMods.length !== cur.length) {
      await acc.saveSpace(dest, { ...clone(dest), payload: { ...clone(dest.payload), enabledModules: nextMods } });
    }
  }
  if (cmd.mode === 'move') {
    const ids = new Set(subtree.map((r) => r.id));
    for (const b of subtree) {
      await acc.saveRecord(b, {
        ...clone(b),
        ownerCarnetId: cmd.destinationCarnetId,
        parentId: b.parentId && ids.has(b.parentId) ? b.parentId : null,
      });
      for (const lk of (await dp.queryLinks({ recordId: b.id, direction: 'outgoing' })).links) {
        if (lk.scopeCarnetId === b.ownerCarnetId) {
          await acc.saveLink(lk, { ...clone(lk), scopeCarnetId: cmd.destinationCarnetId });
        }
      }
    }
  } else {
    const nowMs = ctx.now();
    const idMap = new Map<UUIDv7, UUIDv7>(subtree.map((r) => [r.id, generateUuidV7(nowMs)]));
    for (const s of subtree) {
      await acc.saveRecord(null, {
        ...clone(s),
        id: idMap.get(s.id)!,
        ownerCarnetId: cmd.destinationCarnetId,
        parentId: s.parentId ? (idMap.get(s.parentId) ?? null) : null,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        deletedAt: null,
      });
    }
    for (const s of subtree) {
      for (const lk of (await dp.queryLinks({ recordId: s.id, direction: 'outgoing' })).links) {
        await acc.saveLink(null, {
          ...clone(lk),
          id: generateUuidV7(nowMs),
          scopeCarnetId: cmd.destinationCarnetId,
          sourceId: idMap.get(lk.sourceId) ?? lk.sourceId,
          targetId: idMap.get(lk.targetId) ?? lk.targetId,
          deletedAt: null,
        });
      }
    }
  }
  return acc.finish(cmd.destinationCarnetId, 'action.move');
}

export async function execPropagateWbsStep(
  ctx: CommandStepHelperContext,
  cmd: Extract<AppCommand, { kind: 'record.propagate_wbs' }>
): Promise<StepOutcome> {
  const parent = (await ctx.dataPort.getRecord(cmd.parentRecordId)).record;
  if (!parent) return fail('VALIDATION_ERROR');
  const cid = cmd.targetCarnetId ?? parent.ownerCarnetId;
  const err = await ctx.assertWritable([cid], cmd.actorUserId);
  if (err) return err;
  const acc = ctx.createAcc();
  if (cmd.scope === 'status_reopen_parent') {
    let cur: CanonicalRecord | null = parent;
    const seen = new Set<UUIDv7>();
    while (cur && !seen.has(cur.id) && seen.size < MAX_WBS_ANCESTOR_DEPTH) {
      seen.add(cur.id);
      if (cur.statusCode === 'termine') {
        await acc.saveRecord(cur, { ...clone(cur), statusCode: cmd.targetStatus ?? 'active' });
      }
      cur = cur.parentId ? (await ctx.dataPort.getRecord(cur.parentId)).record : null;
    }
    return acc.finish(cid, 'action.edit');
  }
  const nowMs = ctx.now();
  for (const n of await ctx.collectSubtree([parent], cmd.scope !== 'branch_move')) {
    let next: CanonicalRecord = clone(n);
    if (cmd.scope === 'dates_shift' && typeof cmd.deltaMs === 'number') {
      const d = cmd.deltaMs;
      next = {
        ...next,
        startUtcMs: n.startUtcMs !== null ? n.startUtcMs + d : null,
        endUtcMs: n.endUtcMs !== null ? n.endUtcMs + d : null,
        dueUtcMs: n.dueUtcMs !== null ? n.dueUtcMs + d : null,
        startLocal: shiftIsoLocal(n.startLocal, d),
        endLocal: shiftIsoLocal(n.endLocal, d),
        dueLocal: shiftIsoLocal(n.dueLocal, d),
      };
    } else if (cmd.scope === 'status_close' || cmd.scope === 'status_intermediate') {
      const st: SystemStatusCode = cmd.targetStatus ?? (cmd.scope === 'status_close' ? 'termine' : 'en_attente');
      next = { ...next, statusCode: st, trashedAtMs: st === 'supprime' ? nowMs : n.trashedAtMs };
    } else if (cmd.scope === 'attributes_apply' && cmd.attributesPatch) {
      const p = cmd.attributesPatch;
      next = {
        ...next,
        ...(typeof p.priorityCode === 'string' ? { priorityCode: p.priorityCode as CanonicalRecord['priorityCode'] } : {}),
        ...(isObj(p.facets) ? { facets: mergeFacets(n.facets, p.facets as Record<string, JsonObject>) } : {}),
      };
    } else if (cmd.scope === 'branch_move' && cmd.attributesPatch) {
      const p = cmd.attributesPatch;
      next = {
        ...next,
        ownerCarnetId: typeof p.ownerCarnetId === 'string' ? p.ownerCarnetId : n.ownerCarnetId,
        ...(n.id === parent.id && p.parentId !== undefined ? { parentId: p.parentId as UUIDv7 | null } : {}),
        ...(n.id === parent.id && typeof p.rankKey === 'string' ? { rankKey: p.rankKey } : {}),
      };
    }
    await acc.saveRecord(n, next);
  }
  return acc.finish(cid, 'action.edit');
}

export async function execRecurrenceStep(
  ctx: CommandStepHelperContext,
  cmd: Extract<AppCommand, { kind: 'record.complete_recurrence' | 'record.detach_recurrence' }>
): Promise<StepOutcome> {
  const series = (await ctx.dataPort.getRecord(cmd.seriesRecordId)).record;
  if (!series) return fail('VALIDATION_ERROR');
  const cid = cmd.targetCarnetId ?? series.ownerCarnetId;
  const err = await ctx.assertWritable([cid], cmd.actorUserId);
  if (err) return err;
  const k = cmd.idempotencyKey;
  const originKey = k.serialized?.trim() ? k.serialized.trim() : `${k.seriesId}|${k.originDate}|${k.occIdx}`;
  const existing = (await ctx.queryAllRecords(cid, true)).find((r) => r.recurrenceOriginKey === originKey) ?? null;
  const nowMs = cmd.kind === 'record.complete_recurrence' ? cmd.completedAtMs : ctx.now();
  const base: CanonicalRecord = existing
    ? clone(existing)
    : {
        ...clone(series),
        id: generateUuidV7(nowMs),
        recurrenceOriginKey: originKey,
        startLocal: k.originDate,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        deletedAt: null,
      };
  const next: CanonicalRecord =
    cmd.kind === 'record.complete_recurrence'
      ? { ...base, statusCode: cmd.nextStatusCode ?? 'termine', updatedAtMs: nowMs }
      : { ...base, ...clone(cmd.overridePatch), id: base.id, recurrenceOriginKey: originKey };
  const acc = ctx.createAcc();
  await acc.saveRecord(existing, next);
  return acc.finish(cid, 'action.edit');
}
