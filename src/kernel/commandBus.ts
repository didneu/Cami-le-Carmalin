/**
 * @file src/kernel/commandBus.ts
 * @description Bus central de commandes transactionnel (`src/kernel/`, `ANNEXE_2 §12.2 & §12.8`) :
 *   idempotence anti-double-soumission, rejet mécanique IA Niveau 2, verrou `READ_ONLY_CARNET`,
 *   protection `LAST_ADMIN_PROTECTED`, `CommandBatch` atomique + rollback compensatoire, et `Undo/Redo` HLC.
 */
import type { CarnetAccessLevel, CarnetVisibility, HlcTimestamp, JsonObject, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type {
  AppCommand, CommandBatch, CommandBusContract, CommandErrorCode, CommandExecutionResult,
  UndoExpectedEntityHlc, UndoHistorySnapshot, UndoableOperation, UndoableTransaction,
} from '../contracts/commands.ts';
import type { EntitlementGateContract } from '../contracts/entitlements.ts';
import type { CarnetAccessRule, UserContextContract } from '../contracts/extensibility.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace, SpaceKind, SyncEntityTable } from '../contracts/store.ts';
import type { PaginatedRecordsPage, PaginatedRecordsQuery } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { UndoStack, createUndoStack } from './undoStack.ts';

export const DEFAULT_IDEMPOTENCY_CACHE_SIZE = 128;
const MAX_LINK_CACHE = 256;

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
export interface CommandBusEvent {
  readonly type: 'dispatch' | 'batch' | 'undo' | 'redo' | 'invalidate' | 'vault_purge';
  readonly carnetId: UUIDv7 | null; readonly affectedIds: readonly UUIDv7[]; readonly transactionId?: UUIDv7;
}
export type CommandBusListener = (event: CommandBusEvent) => void;
export interface CommandBusOptions {
  readonly dataPort: CommandBusDataPort; readonly userContext: UserContextContract;
  readonly entitlementGate: EntitlementGateContract; readonly undoStack?: UndoStack;
  readonly now?: () => number; readonly idempotencyCacheSize?: number; readonly isVaultLocked?: (carnetId: UUIDv7) => boolean;
}

type CommandFail = Extract<CommandExecutionResult, { ok: false }>;
interface StepSuccess {
  readonly ok: true; readonly affectedIds: UUIDv7[]; readonly undoCarnetId: UUIDv7 | null; readonly labelKey: string;
  readonly undoable: boolean; readonly doOps: UndoableOperation[]; readonly undoOps: UndoableOperation[]; readonly expectedEntityHlcs: UndoExpectedEntityHlc[];
}
type StepOutcome = StepSuccess | CommandFail;
interface TxAcc {
  saveRecord(before: CanonicalRecord | null, next: CanonicalRecord): Promise<UUIDv7>;
  saveSpace(before: CanonicalSpace | null, next: CanonicalSpace): Promise<UUIDv7>;
  saveLink(before: CanonicalLink | null, next: CanonicalLink): Promise<UUIDv7>;
  finish(undoCarnetId: UUIDv7 | null, labelKey: string): StepSuccess;
}

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = <T>(v: T): T => structuredClone(v);
const dedupeIds = (ids: readonly UUIDv7[]): UUIDv7[] => Array.from(new Set(ids));
const ERR_KEYS: Partial<Record<CommandErrorCode, readonly [string, string]>> = {
  READ_ONLY_CARNET: ['notify.blocked_readonly_why', 'notify.blocked_readonly_how'],
  LAST_ADMIN_PROTECTED: ['notify.blocked_last_admin_why', 'notify.blocked_last_admin_how'],
  AI_HUMAN_CONFIRMATION_REQUIRED: ['notify.ai_confirm_required_why', 'notify.ai_confirm_required_how'],
  CONFLICT: ['notify.undo_conflict_why', 'notify.undo_conflict_how'],
  VALIDATION_ERROR: ['notify.validation_error_why', 'notify.validation_error_how'],
};
const fail = (code: CommandErrorCode): CommandFail => {
  const [whyKey, howToUnblockKey] = ERR_KEYS[code] ?? ['notify.blocked_default_why', 'notify.blocked_default_how'];
  return { ok: false, code, whyKey, howToUnblockKey };
};
const upsertOp = (entityTable: SyncEntityTable, entityId: UUIDv7, entity: object): UndoableOperation => ({
  entityTable, entityId, opKind: 'upsert_fields', patch: clone({ ...entity, hlcUpdated: '' }) as unknown as JsonObject,
});
const tombstoneOp = (entityTable: SyncEntityTable, entityId: UUIDv7, extra?: JsonObject): UndoableOperation => ({
  entityTable, entityId, opKind: 'delete_tombstone', patch: { deletedAt: '', ...(extra ?? {}) },
});
const profileUid = (sp: CanonicalSpace): UUIDv7 => (typeof sp.payload?.userId === 'string' && sp.payload.userId ? sp.payload.userId : sp.id);
const doneIrreversible = (affectedIds: UUIDv7[], labelKey: string): StepSuccess => ({
  ok: true, affectedIds, undoCarnetId: null, labelKey, undoable: false, doOps: [], undoOps: [], expectedEntityHlcs: [],
});
const dedupeHlcs = (entries: readonly UndoExpectedEntityHlc[]): UndoExpectedEntityHlc[] => {
  const m = new Map<UUIDv7, HlcTimestamp>();
  for (const e of entries) m.set(e.entityId, e.expectedHlc);
  return Array.from(m, ([entityId, expectedHlc]) => ({ entityId, expectedHlc }));
};
const isEntitlementReadOnly = (space: CanonicalSpace, gate: EntitlementGateContract): boolean =>
  space.templateId?.trim() ? gate.isCarnetReadOnlyByEntitlement(space.templateId) : gate.getSnapshot().mode === 'downgraded_readonly';
function extractAccessRule(space: CanonicalSpace): CarnetAccessRule {
  const src = isObj(space.payload?.access) ? space.payload.access : (space.payload ?? {});
  const v = src.visibility, acl: Record<UUIDv7, CarnetAccessLevel> = {};
  if (isObj(src.acl)) for (const [u, l] of Object.entries(src.acl)) if (l === 'none' || l === 'read' || l === 'write') acl[u] = l;
  return {
    visibility: (v === 'private' || v === 'shared' || v === 'public' ? v : 'private') as CarnetVisibility,
    ownerUserId: typeof src.ownerUserId === 'string' && src.ownerUserId ? src.ownerUserId : null, acl,
  };
}
function mergeFacets(base: Record<string, JsonObject>, patch?: Record<string, JsonObject>): Record<string, JsonObject> {
  const out = clone(base);
  if (patch) for (const [k, v] of Object.entries(patch)) if (isObj(v)) out[k] = { ...(out[k] ?? {}), ...clone(v) };
  return out;
}
function shiftIsoLocal(iso: string | null, deltaMs: number): string | null {
  if (!iso || !Number.isFinite(deltaMs) || deltaMs === 0) return iso;
  const dOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const dt = new Date(dOnly ? `${iso}T00:00:00.000Z` : (iso.endsWith('Z') ? iso : `${iso}Z`));
  return Number.isNaN(dt.getTime()) ? iso : new Date(dt.getTime() + deltaMs).toISOString().slice(0, dOnly ? 10 : 19);
}
function setLru<K, V>(map: Map<K, V>, key: K, val: V, maxSize: number): void {
  map.delete(key); map.set(key, val);
  while (map.size > maxSize) { const k = map.keys().next(); if (k.done) break; map.delete(k.value); }
}

/** Bus central de commandes transactionnel (`CommandBusContract`) du Micro-Noyau. */
export class CommandBus implements CommandBusContract {
  private readonly opts: CommandBusOptions;
  private readonly undoStack: UndoStack;
  private readonly now: () => number;
  private readonly idemLimit: number;
  private readonly inFlight = new Map<string, Promise<CommandExecutionResult>>();
  private readonly completed = new Map<string, CommandExecutionResult>();
  private readonly linkCache = new Map<UUIDv7, CanonicalLink>();
  private readonly listeners = new Set<CommandBusListener>();

  constructor(options: CommandBusOptions) {
    this.opts = options; this.undoStack = options.undoStack ?? createUndoStack();
    this.now = options.now ?? Date.now; this.idemLimit = Math.max(1, options.idempotencyCacheSize ?? DEFAULT_IDEMPOTENCY_CACHE_SIZE);
  }

  subscribe(listener: CommandBusListener): () => void {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  getUndoSnapshot(carnetId: UUIDv7): UndoHistorySnapshot { return this.undoStack.getSnapshot(carnetId); }
  invalidateForRemoteEntities(entityIds: readonly UUIDv7[]): number {
    const count = this.undoStack.invalidateForRemoteEntities(entityIds);
    if (count > 0) this.notify({ type: 'invalidate', carnetId: null, affectedIds: [...entityIds] });
    return count;
  }
  purgeForVaultScope(carnetId: UUIDv7): void {
    this.undoStack.purgeForVaultScope(carnetId);
    this.notify({ type: 'vault_purge', carnetId, affectedIds: [] });
  }

  dispatch(command: AppCommand): Promise<CommandExecutionResult> {
    return this.runIdempotent(command.idempotencyToken, async () => {
      const r = await this.executeStep(command);
      return r.ok ? this.commitAndNotify('dispatch', r.undoCarnetId, r.labelKey, r.undoable, r.doOps, [...r.undoOps].reverse(), dedupeHlcs(r.expectedEntityHlcs), r.affectedIds) : r;
    });
  }

  dispatchBatch(batch: CommandBatch): Promise<CommandExecutionResult> {
    if (!batch.commands?.length) return Promise.resolve(fail('VALIDATION_ERROR'));
    return this.runIdempotent(batch.idempotencyToken, async () => {
      const cmds: AppCommand[] = batch.commands.map((c) => ({
        ...c, actorKind: batch.actorKind === 'ai' ? 'ai' : (c.actorKind ?? batch.actorKind),
        actorUserId: c.actorUserId !== undefined ? c.actorUserId : batch.actorUserId,
        targetCarnetId: c.targetCarnetId !== undefined ? c.targetCarnetId : batch.carnetId,
      }));
      for (const c of cmds) { const e = await this.checkAiLevel2(c); if (e) return e; }
      const applied: StepSuccess[] = [];
      for (const c of cmds) {
        let out: StepOutcome;
        try { out = await this.executeStep(c); } catch { out = fail('VALIDATION_ERROR'); }
        if (!out.ok) {
          for (let i = applied.length - 1; i >= 0; i -= 1) { try { await this.replayOps([...applied[i].undoOps].reverse()); } catch { /* compense */ } }
          return out;
        }
        applied.push(out);
      }
      const cid = batch.carnetId ?? applied.find((s) => s.undoCarnetId !== null)?.undoCarnetId ?? null;
      return this.commitAndNotify(
        'batch', cid, batch.labelKey, applied.every((s) => s.undoable),
        applied.flatMap((s) => s.doOps), [...applied].reverse().flatMap((s) => [...s.undoOps].reverse()),
        dedupeHlcs(applied.flatMap((s) => s.expectedEntityHlcs)), applied.flatMap((s) => s.affectedIds), batch.batchId
      );
    });
  }

  undo(carnetId: UUIDv7): Promise<CommandExecutionResult> { return this.runUndoOrRedo(carnetId, 'undo'); }
  redo(carnetId: UUIDv7): Promise<CommandExecutionResult> { return this.runUndoOrRedo(carnetId, 'redo'); }

  private commitAndNotify(
    type: 'dispatch' | 'batch', carnetId: UUIDv7 | null, labelKey: string, undoable: boolean,
    doOps: UndoableOperation[], undoOps: UndoableOperation[], expectedEntityHlcs: UndoExpectedEntityHlc[], rawIds: readonly UUIDv7[], preferredTxId?: UUIDv7
  ): CommandExecutionResult {
    let transactionId: UUIDv7 | undefined;
    if (undoable && carnetId && (doOps.length > 0 || undoOps.length > 0)) {
      transactionId = preferredTxId || generateUuidV7(this.now());
      this.undoStack.push({ transactionId, carnetId, labelKey, createdAtMs: this.now(), expectedEntityHlcs, doOps, undoOps });
    }
    const affectedIds = dedupeIds(rawIds);
    this.notify({ type, carnetId, affectedIds, transactionId });
    return transactionId ? { ok: true, affectedIds, transactionId } : { ok: true, affectedIds };
  }

  private async runUndoOrRedo(carnetId: UUIDv7, dir: 'undo' | 'redo'): Promise<CommandExecutionResult> {
    const tx = dir === 'undo' ? this.undoStack.peekUndo(carnetId) : this.undoStack.peekRedo(carnetId);
    if (!tx) return fail('VALIDATION_ERROR');
    const err = (await this.assertWritable([carnetId], null)) ?? (await this.verifyExpectedHlcs(tx));
    if (err) return err;
    if (dir === 'undo') this.undoStack.popUndo(carnetId); else this.undoStack.popRedo(carnetId);
    const { newHlcs, affectedIds } = await this.replayOps(dir === 'undo' ? tx.undoOps : tx.doOps);
    this.undoStack.syncExpectedHlcs(carnetId, dir, newHlcs);
    const updated: UndoableTransaction = { ...tx, expectedEntityHlcs: newHlcs };
    if (dir === 'undo') this.undoStack.pushRedo(updated); else this.undoStack.pushUndoAfterRedo(updated);
    this.notify({ type: dir, carnetId, affectedIds, transactionId: tx.transactionId });
    return { ok: true, affectedIds, transactionId: tx.transactionId };
  }

  private runIdempotent(rawToken: string | undefined, runner: () => Promise<CommandExecutionResult>): Promise<CommandExecutionResult> {
    const token = typeof rawToken === 'string' && rawToken.trim().length > 0 ? rawToken.trim() : null;
    if (!token) return runner();
    const cached = this.completed.get(token);
    if (cached) { setLru(this.completed, token, cached, this.idemLimit); return Promise.resolve(cached); }
    const existing = this.inFlight.get(token);
    if (existing) return existing;
    const p = runner().then((r) => { if (r.ok) setLru(this.completed, token, r, this.idemLimit); return r; }).finally(() => { this.inFlight.delete(token); });
    this.inFlight.set(token, p);
    return p;
  }

  private createAcc(): TxAcc {
    const doOps: UndoableOperation[] = [], undoOps: UndoableOperation[] = [];
    const expectedEntityHlcs: UndoExpectedEntityHlc[] = [], affectedIds: UUIDv7[] = [];
    const push = (id: UUIDv7, hlc: HlcTimestamp, d: UndoableOperation, u: UndoableOperation): UUIDv7 => {
      doOps.push(d); undoOps.push(u); expectedEntityHlcs.push({ entityId: id, expectedHlc: hlc }); affectedIds.push(id); return id;
    };
    return {
      saveRecord: async (b, n) => {
        const clean: CanonicalRecord = { ...clone(n), hlcUpdated: '' };
        const s = await this.opts.dataPort.upsertRecord(clean);
        return push(s.recordId, s.hlc, upsertOp('records', s.recordId, clean), b ? upsertOp('records', b.id, b) : tombstoneOp('records', s.recordId));
      },
      saveSpace: async (b, n) => {
        const clean: CanonicalSpace = { ...clone(n), hlcUpdated: '' };
        const s = await this.opts.dataPort.upsertSpace(clean);
        return push(s.spaceId, s.hlc, upsertOp('spaces', s.spaceId, clean), b ? upsertOp('spaces', b.id, b) : tombstoneOp('spaces', s.spaceId));
      },
      saveLink: async (b, n) => {
        const clean: CanonicalLink = { ...clone(n), hlcUpdated: '' };
        const s = await this.opts.dataPort.upsertLink(clean);
        setLru(this.linkCache, s.linkId, clone(clean), MAX_LINK_CACHE);
        return push(s.linkId, s.hlc, upsertOp('links', s.linkId, clean), b ? upsertOp('links', b.id, b) : tombstoneOp('links', s.linkId, { sourceId: clean.sourceId }));
      },
      finish: (undoCarnetId, labelKey) => ({ ok: true, affectedIds, undoCarnetId, labelKey, undoable: true, doOps, undoOps, expectedEntityHlcs }),
    };
  }

  private async checkAiLevel2(cmd: AppCommand): Promise<CommandFail | null> {
    if (cmd.actorKind !== 'ai') return null;
    if (cmd.kind === 'record.purge' || cmd.kind === 'space.delete' || cmd.kind === 'brique.purge_zero_trace') return fail('AI_HUMAN_CONFIRMATION_REQUIRED');
    if (cmd.kind === 'space.upsert' && cmd.space.kind === 'user_profile') {
      const existing = (await this.opts.dataPort.getSpace(cmd.space.id)).space;
      for (const k of ['role', 'appLockConfig', 'pendingResetEnvelope'] as const) {
        const v = cmd.space.payload?.[k];
        if (v !== undefined && JSON.stringify(v) !== JSON.stringify(existing?.payload?.[k])) return fail('AI_HUMAN_CONFIRMATION_REQUIRED');
      }
    }
    return null;
  }

  private async assertWritable(ids: readonly (UUIDv7 | null | undefined)[], actorUserId?: UUIDv7 | null): Promise<CommandFail | null> {
    const ctx = this.opts.userContext;
    const actor = (actorUserId ? ctx.listUsers().find((u) => u.userId === actorUserId) : null) ?? ctx.getActiveUser();
    for (const cid of new Set(ids.filter((x): x is UUIDv7 => Boolean(x)))) {
      if (this.opts.isVaultLocked?.(cid)) return fail('LOCKED_VAULT');
      const sp = (await this.opts.dataPort.getSpace(cid)).space;
      if (!sp) continue;
      if (sp.kind === 'meta_carnet') return fail('READ_ONLY_CARNET');
      if (sp.kind === 'carnet' && (!ctx.canWriteCarnet(extractAccessRule(sp), actor) || isEntitlementReadOnly(sp, this.opts.entitlementGate))) {
        return fail('READ_ONLY_CARNET');
      }
    }
    return null;
  }

  private async loadRecords(ids: readonly UUIDv7[]): Promise<CanonicalRecord[]> {
    const out: CanonicalRecord[] = [];
    for (const id of ids) { const r = (await this.opts.dataPort.getRecord(id)).record; if (r) out.push(r); }
    return out;
  }

  private async queryAllRecords(ownerCarnetId: UUIDv7 | null, includeAll: boolean): Promise<CanonicalRecord[]> {
    const items: CanonicalRecord[] = [];
    let offset = 0;
    while (true) {
      const { page } = await this.opts.dataPort.queryRecords({ ownerCarnetId, includeArchived: includeAll, includeTrashed: includeAll, limit: 80, offset });
      items.push(...page.items);
      if (!page.hasMore || page.nextOffset === null) return items;
      offset = page.nextOffset;
    }
  }

  private async executeStep(cmd: AppCommand): Promise<StepOutcome> {
    const aiErr = await this.checkAiLevel2(cmd);
    if (aiErr) return aiErr;
    const dp = this.opts.dataPort;

    switch (cmd.kind) {
      case 'record.create': {
        const cid = cmd.targetCarnetId ?? cmd.record.ownerCarnetId;
        const err = await this.assertWritable([cid], cmd.actorUserId);
        if (err) return err;
        const id = cmd.record.id?.trim() || generateUuidV7(this.now());
        if ((await dp.getRecord(id, true)).record) return fail('CONFLICT');
        const acc = this.createAcc();
        await acc.saveRecord(null, { ...clone(cmd.record), id, ownerCarnetId: cid, deletedAt: null });
        return acc.finish(cid, 'action.new_element');
      }
      case 'record.update': {
        const b = (await dp.getRecord(cmd.recordId)).record;
        if (!b) return fail('VALIDATION_ERROR');
        const target = cmd.targetCarnetId ?? b.ownerCarnetId ?? cmd.patch.ownerCarnetId ?? null;
        const err = await this.assertWritable([target, b.ownerCarnetId], cmd.actorUserId);
        if (err) return err;
        const next: CanonicalRecord = {
          ...clone(b), ...clone(cmd.patch), id: b.id, createdAtMs: b.createdAtMs, createdBy: b.createdBy,
          facets: cmd.patch.facets ? mergeFacets(b.facets, cmd.patch.facets) : clone(b.facets),
        };
        const acc = this.createAcc();
        await acc.saveRecord(b, next);
        return acc.finish(next.ownerCarnetId ?? target, 'action.edit');
      }
      case 'record.trash':
      case 'record.restore': {
        const roots = cmd.recordIds.length ? await this.loadRecords(cmd.recordIds) : [];
        if (!roots.length) return fail('VALIDATION_ERROR');
        const targets = cmd.kind === 'record.trash' && cmd.cascadeActiveChildren ? await this.collectSubtree(roots, true) : roots;
        const err = await this.assertWritable([cmd.targetCarnetId, ...targets.map((r) => r.ownerCarnetId)], cmd.actorUserId);
        if (err) return err;
        const nowMs = this.now(), acc = this.createAcc();
        for (const b of targets) {
          await acc.saveRecord(b, cmd.kind === 'record.trash'
            ? { ...clone(b), statusCode: 'supprime', trashedAtMs: nowMs }
            : { ...clone(b), statusCode: b.statusCode === 'supprime' ? 'active' : b.statusCode, trashedAtMs: null, deletedAt: null });
        }
        return acc.finish(cmd.targetCarnetId ?? roots[0].ownerCarnetId, cmd.kind === 'record.trash' ? 'action.delete' : 'action.restore');
      }
      case 'record.purge': {
        if (!cmd.confirmedDoubleCheck || !cmd.recordIds.length) return fail('VALIDATION_ERROR');
        const recs = await this.loadRecords(cmd.recordIds);
        const err = await this.assertWritable([cmd.targetCarnetId, ...recs.map((r) => r.ownerCarnetId)], cmd.actorUserId);
        if (err) return err;
        for (const id of cmd.recordIds) await dp.deleteTombstone('records', id);
        this.undoStack.invalidateForRemoteEntities(cmd.recordIds);
        return doneIrreversible([...cmd.recordIds], 'action.delete_permanently');
      }
      case 'record.transfer_carnet': return this.execTransferCarnet(cmd);
      case 'record.propagate_wbs': return this.execPropagateWbs(cmd);
      case 'record.complete_recurrence':
      case 'record.detach_recurrence': return this.execRecurrence(cmd);
      case 'space.upsert': {
        if (cmd.space.kind === 'user_profile' && cmd.space.payload?.role !== undefined && cmd.space.payload.role !== 'admin' && this.opts.userContext.isLastActiveAdmin(profileUid(cmd.space))) {
          return fail('LAST_ADMIN_PROTECTED');
        }
        const ex = (await dp.getSpace(cmd.space.id)).space;
        if (ex?.kind === 'carnet') { const err = await this.assertWritable([ex.id], cmd.actorUserId); if (err) return err; }
        else if (!ex && cmd.space.kind === 'carnet' && isEntitlementReadOnly(cmd.space, this.opts.entitlementGate)) return fail('READ_ONLY_CARNET');
        const acc = this.createAcc();
        const sid = await acc.saveSpace(ex, { ...clone(cmd.space), deletedAt: null });
        return acc.finish(cmd.space.kind === 'carnet' ? sid : (cmd.targetCarnetId ?? sid), 'action.save');
      }
      case 'space.delete': {
        const ex = (await dp.getSpace(cmd.spaceId)).space;
        const uid = ex?.kind === 'user_profile' ? profileUid(ex) : (!ex ? cmd.spaceId : null);
        if (uid && this.opts.userContext.isLastActiveAdmin(uid)) return fail('LAST_ADMIN_PROTECTED');
        if (ex?.kind === 'carnet') { const err = await this.assertWritable([ex.id], cmd.actorUserId); if (err) return err; }
        if (!cmd.confirmedDoubleCheck) return fail('VALIDATION_ERROR');
        if (ex?.kind === 'carnet') { await dp.deleteCarnetZeroTrace(cmd.spaceId); this.undoStack.purgeForVaultScope(cmd.spaceId); }
        else { await dp.deleteTombstone('spaces', cmd.spaceId); this.undoStack.invalidateForRemoteEntities([cmd.spaceId]); }
        return doneIrreversible([cmd.spaceId], 'action.delete_permanently');
      }
      case 'brique.enable': {
        const sp = (await dp.getSpace(cmd.carnetId)).space;
        if (!sp || (sp.kind !== 'carnet' && sp.kind !== 'meta_carnet')) return fail('VALIDATION_ERROR');
        if (sp.kind === 'meta_carnet') return fail('READ_ONLY_CARNET');
        const err = await this.assertWritable([cmd.carnetId], cmd.actorUserId);
        if (err) return err;
        const cur = Array.isArray(sp.payload.enabledModules) ? [...(sp.payload.enabledModules as string[])] : [];
        const acc = this.createAcc();
        await acc.saveSpace(sp, { ...clone(sp), payload: { ...clone(sp.payload), ...(cmd.initialConfigPatch ? clone(cmd.initialConfigPatch) : {}), enabledModules: cur.includes(cmd.briqueId) ? cur : [...cur, cmd.briqueId] } });
        return acc.finish(cmd.carnetId, 'action.save');
      }
      case 'brique.purge_zero_trace': {
        const sp = (await dp.getSpace(cmd.carnetId)).space;
        if (!sp) return fail('VALIDATION_ERROR');
        const err = await this.assertWritable([cmd.carnetId], cmd.actorUserId);
        if (err) return err;
        if (!cmd.confirmedDoubleCheck) return fail('VALIDATION_ERROR');
        await dp.purgeBriqueFacet(cmd.carnetId, cmd.briqueId);
        if (sp.kind === 'carnet') {
          const p = clone(sp.payload);
          p.enabledModules = (Array.isArray(sp.payload.enabledModules) ? (sp.payload.enabledModules as string[]) : []).filter((id) => id !== cmd.briqueId);
          delete p[cmd.briqueId];
          await dp.upsertSpace({ ...clone(sp), payload: p, hlcUpdated: '' });
        }
        this.undoStack.purgeForVaultScope(cmd.carnetId);
        return doneIrreversible([cmd.carnetId], 'action.delete_permanently');
      }
      case 'link.upsert': {
        const cid = cmd.targetCarnetId ?? cmd.link.scopeCarnetId;
        const err = await this.assertWritable([cid], cmd.actorUserId);
        if (err) return err;
        const before = (await dp.queryLinks({ recordId: cmd.link.sourceId, direction: 'outgoing', includeDeleted: true })).links.find((l) => l.id === cmd.link.id && l.deletedAt === null) ?? null;
        const acc = this.createAcc();
        await acc.saveLink(before, { ...clone(cmd.link), deletedAt: null });
        return acc.finish(cid, 'action.save');
      }
      case 'link.delete': {
        const cached = this.linkCache.get(cmd.linkId) ?? null;
        const cid = cmd.targetCarnetId ?? cached?.scopeCarnetId ?? null;
        const err = await this.assertWritable([cid], cmd.actorUserId);
        if (err) return err;
        await dp.deleteTombstone('links', cmd.linkId);
        if (cached && cid) {
          const hlc = await this.readEntityHlc('links', cmd.linkId, cached.sourceId);
          return {
            ok: true, affectedIds: [cmd.linkId], undoCarnetId: cid, labelKey: 'action.remove', undoable: true,
            doOps: [tombstoneOp('links', cmd.linkId, { sourceId: cached.sourceId })],
            undoOps: [upsertOp('links', cached.id, cached)], expectedEntityHlcs: hlc ? [{ entityId: cmd.linkId, expectedHlc: hlc }] : [],
          };
        }
        this.undoStack.invalidateForRemoteEntities([cmd.linkId]);
        return doneIrreversible([cmd.linkId], 'action.remove');
      }
    }
  }

  private async execTransferCarnet(cmd: Extract<AppCommand, { kind: 'record.transfer_carnet' }>): Promise<StepOutcome> {
    const dp = this.opts.dataPort;
    const dest = cmd.rootRecordIds.length ? (await dp.getSpace(cmd.destinationCarnetId)).space : null;
    if (!dest) return fail('VALIDATION_ERROR');
    const destErr = await this.assertWritable([cmd.destinationCarnetId], cmd.actorUserId);
    if (destErr) return destErr;
    const roots = await this.loadRecords(cmd.rootRecordIds);
    if (!roots.length) return fail('VALIDATION_ERROR');
    if (cmd.mode === 'move') {
      const srcErr = await this.assertWritable([cmd.sourceCarnetId, ...roots.map((r) => r.ownerCarnetId)], cmd.actorUserId);
      if (srcErr) return srcErr;
    }
    const subtree = await this.collectSubtree(roots, false), acc = this.createAcc();
    if (cmd.enableBriqueIds?.length) {
      const cur = Array.isArray(dest.payload.enabledModules) ? [...(dest.payload.enabledModules as string[])] : [];
      const nextMods = Array.from(new Set([...cur, ...cmd.enableBriqueIds]));
      if (nextMods.length !== cur.length) await acc.saveSpace(dest, { ...clone(dest), payload: { ...clone(dest.payload), enabledModules: nextMods } });
    }
    if (cmd.mode === 'move') {
      const ids = new Set(subtree.map((r) => r.id));
      for (const b of subtree) {
        await acc.saveRecord(b, { ...clone(b), ownerCarnetId: cmd.destinationCarnetId, parentId: b.parentId && ids.has(b.parentId) ? b.parentId : null });
        for (const lk of (await dp.queryLinks({ recordId: b.id, direction: 'outgoing' })).links) {
          if (lk.scopeCarnetId === b.ownerCarnetId) await acc.saveLink(lk, { ...clone(lk), scopeCarnetId: cmd.destinationCarnetId });
        }
      }
    } else {
      const nowMs = this.now(), idMap = new Map<UUIDv7, UUIDv7>(subtree.map((r) => [r.id, generateUuidV7(nowMs)]));
      for (const s of subtree) {
        await acc.saveRecord(null, { ...clone(s), id: idMap.get(s.id)!, ownerCarnetId: cmd.destinationCarnetId, parentId: s.parentId ? (idMap.get(s.parentId) ?? null) : null, createdAtMs: nowMs, updatedAtMs: nowMs, deletedAt: null });
      }
      for (const s of subtree) {
        for (const lk of (await dp.queryLinks({ recordId: s.id, direction: 'outgoing' })).links) {
          await acc.saveLink(null, { ...clone(lk), id: generateUuidV7(nowMs), scopeCarnetId: cmd.destinationCarnetId, sourceId: idMap.get(lk.sourceId) ?? lk.sourceId, targetId: idMap.get(lk.targetId) ?? lk.targetId, deletedAt: null });
        }
      }
    }
    return acc.finish(cmd.destinationCarnetId, 'action.move');
  }

  private async execPropagateWbs(cmd: Extract<AppCommand, { kind: 'record.propagate_wbs' }>): Promise<StepOutcome> {
    const parent = (await this.opts.dataPort.getRecord(cmd.parentRecordId)).record;
    if (!parent) return fail('VALIDATION_ERROR');
    const cid = cmd.targetCarnetId ?? parent.ownerCarnetId;
    const err = await this.assertWritable([cid], cmd.actorUserId);
    if (err) return err;
    const acc = this.createAcc();
    if (cmd.scope === 'status_reopen_parent') {
      let cur: CanonicalRecord | null = parent;
      const seen = new Set<UUIDv7>();
      while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        if (cur.statusCode === 'termine') await acc.saveRecord(cur, { ...clone(cur), statusCode: cmd.targetStatus ?? 'active' });
        cur = cur.parentId ? (await this.opts.dataPort.getRecord(cur.parentId)).record : null;
      }
      return acc.finish(cid, 'action.edit');
    }
    const nowMs = this.now();
    for (const n of await this.collectSubtree([parent], cmd.scope !== 'branch_move')) {
      let next: CanonicalRecord = clone(n);
      if (cmd.scope === 'dates_shift' && typeof cmd.deltaMs === 'number') {
        const d = cmd.deltaMs;
        next = { ...next, startUtcMs: n.startUtcMs !== null ? n.startUtcMs + d : null, endUtcMs: n.endUtcMs !== null ? n.endUtcMs + d : null, dueUtcMs: n.dueUtcMs !== null ? n.dueUtcMs + d : null, startLocal: shiftIsoLocal(n.startLocal, d), endLocal: shiftIsoLocal(n.endLocal, d), dueLocal: shiftIsoLocal(n.dueLocal, d) };
      } else if (cmd.scope === 'status_close' || cmd.scope === 'status_intermediate') {
        const st: SystemStatusCode = cmd.targetStatus ?? (cmd.scope === 'status_close' ? 'termine' : 'en_attente');
        next = { ...next, statusCode: st, trashedAtMs: st === 'supprime' ? nowMs : n.trashedAtMs };
      } else if (cmd.scope === 'attributes_apply' && cmd.attributesPatch) {
        const p = cmd.attributesPatch;
        next = { ...next, ...(typeof p.priorityCode === 'string' ? { priorityCode: p.priorityCode as CanonicalRecord['priorityCode'] } : {}), ...(isObj(p.facets) ? { facets: mergeFacets(n.facets, p.facets as Record<string, JsonObject>) } : {}) };
      } else if (cmd.scope === 'branch_move' && cmd.attributesPatch) {
        const p = cmd.attributesPatch;
        next = { ...next, ownerCarnetId: typeof p.ownerCarnetId === 'string' ? p.ownerCarnetId : n.ownerCarnetId, ...(n.id === parent.id && p.parentId !== undefined ? { parentId: p.parentId as UUIDv7 | null } : {}), ...(n.id === parent.id && typeof p.rankKey === 'string' ? { rankKey: p.rankKey } : {}) };
      }
      await acc.saveRecord(n, next);
    }
    return acc.finish(cid, 'action.edit');
  }

  private async execRecurrence(cmd: Extract<AppCommand, { kind: 'record.complete_recurrence' | 'record.detach_recurrence' }>): Promise<StepOutcome> {
    const series = (await this.opts.dataPort.getRecord(cmd.seriesRecordId)).record;
    if (!series) return fail('VALIDATION_ERROR');
    const cid = cmd.targetCarnetId ?? series.ownerCarnetId;
    const err = await this.assertWritable([cid], cmd.actorUserId);
    if (err) return err;
    const k = cmd.idempotencyKey;
    const originKey = k.serialized?.trim() ? k.serialized.trim() : `${k.seriesId}|${k.originDate}|${k.occIdx}`;
    const existing = (await this.queryAllRecords(cid, true)).find((r) => r.recurrenceOriginKey === originKey) ?? null;
    const nowMs = cmd.kind === 'record.complete_recurrence' ? cmd.completedAtMs : this.now();
    const base: CanonicalRecord = existing ? clone(existing) : {
      ...clone(series), id: generateUuidV7(nowMs), recurrenceOriginKey: originKey, startLocal: k.originDate, createdAtMs: nowMs, updatedAtMs: nowMs, deletedAt: null,
    };
    const next: CanonicalRecord = cmd.kind === 'record.complete_recurrence'
      ? { ...base, statusCode: cmd.nextStatusCode ?? 'termine', updatedAtMs: nowMs }
      : { ...base, ...clone(cmd.overridePatch), id: base.id, recurrenceOriginKey: originKey };
    const acc = this.createAcc();
    await acc.saveRecord(existing, next);
    return acc.finish(cid, 'action.edit');
  }

  private async collectSubtree(roots: readonly CanonicalRecord[], activeOnly: boolean): Promise<CanonicalRecord[]> {
    const byId = new Map<UUIDv7, CanonicalRecord>(roots.map((r) => [r.id, r]));
    const all: CanonicalRecord[] = [];
    for (const cid of new Set(roots.map((r) => r.ownerCarnetId))) all.push(...(await this.queryAllRecords(cid, !activeOnly)));
    const queue = roots.map((r) => r.id);
    while (queue.length > 0) {
      const pid = queue.shift()!;
      for (const c of all) {
        if (c.parentId !== pid || byId.has(c.id)) continue;
        if (activeOnly && (c.statusCode === 'termine' || c.statusCode === 'archivable' || c.statusCode === 'supprime')) continue;
        byId.set(c.id, c); queue.push(c.id);
      }
    }
    return Array.from(byId.values());
  }

  private async readEntityHlc(table: SyncEntityTable, entityId: UUIDv7, sourceId?: UUIDv7): Promise<HlcTimestamp | null> {
    if (table === 'records') return (await this.opts.dataPort.getRecord(entityId, true)).record?.hlcUpdated ?? null;
    if (table === 'spaces') return (await this.opts.dataPort.getSpace(entityId, true)).space?.hlcUpdated ?? null;
    if (table === 'links' && sourceId) return (await this.opts.dataPort.queryLinks({ recordId: sourceId, direction: 'outgoing', includeDeleted: true })).links.find((l) => l.id === entityId)?.hlcUpdated ?? null;
    return null;
  }

  private async verifyExpectedHlcs(tx: UndoableTransaction): Promise<CommandFail | null> {
    const meta = new Map<UUIDv7, { table: SyncEntityTable; sourceId?: UUIDv7 }>();
    for (const op of [...tx.doOps, ...tx.undoOps]) meta.set(op.entityId, { table: op.entityTable, sourceId: (typeof op.patch?.sourceId === 'string' ? op.patch.sourceId : undefined) ?? meta.get(op.entityId)?.sourceId });
    for (const exp of tx.expectedEntityHlcs) {
      const info = meta.get(exp.entityId);
      if (info && (await this.readEntityHlc(info.table, exp.entityId, info.sourceId)) !== exp.expectedHlc) {
        this.undoStack.invalidateForRemoteEntities([exp.entityId]); return fail('CONFLICT');
      }
    }
    return null;
  }

  private async replayOps(ops: readonly UndoableOperation[]): Promise<{ readonly newHlcs: UndoExpectedEntityHlc[]; readonly affectedIds: UUIDv7[] }> {
    const hlcMap = new Map<UUIDv7, HlcTimestamp>(), affectedIds: UUIDv7[] = [], dp = this.opts.dataPort;
    for (const op of ops) {
      affectedIds.push(op.entityId);
      if (op.opKind === 'delete_tombstone') {
        await dp.deleteTombstone(op.entityTable, op.entityId);
        const hlc = await this.readEntityHlc(op.entityTable, op.entityId, typeof op.patch?.sourceId === 'string' ? op.patch.sourceId : undefined);
        if (hlc) hlcMap.set(op.entityId, hlc);
      } else if (op.opKind === 'upsert_fields') {
        const patch = { ...clone(op.patch), hlcUpdated: '' };
        if (op.entityTable === 'records') { const s = await dp.upsertRecord(patch as unknown as CanonicalRecord); hlcMap.set(s.recordId, s.hlc); }
        else if (op.entityTable === 'spaces') { const s = await dp.upsertSpace(patch as unknown as CanonicalSpace); hlcMap.set(s.spaceId, s.hlc); }
        else if (op.entityTable === 'links') { const s = await dp.upsertLink(patch as unknown as CanonicalLink); hlcMap.set(s.linkId, s.hlc); }
      }
    }
    return { newHlcs: Array.from(hlcMap, ([entityId, expectedHlc]) => ({ entityId, expectedHlc })), affectedIds: dedupeIds(affectedIds) };
  }

  private notify(event: CommandBusEvent): void {
    for (const l of Array.from(this.listeners)) { try { l(event); } catch { /* Isole les erreurs d'abonnés */ } }
  }
}

export function createCommandBus(options: CommandBusOptions): CommandBus { return new CommandBus(options); }
