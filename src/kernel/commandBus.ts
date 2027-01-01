/**
 * @file src/kernel/commandBus.ts
 * @description Bus central de commandes transactionnel (`src/kernel/`, `ARCHITECTURE_TECHNIQUE §12.2 & §12.8`) :
 *   idempotence anti-double-soumission, rejet mécanique IA Niveau 2, verrou `READ_ONLY_CARNET`,
 *   réouverture auto ancêtres WBS (`I.6`), `preserveUpdatedAtMs` (`I.8`),
 *   `CommandBatch` atomique + rollback compensatoire, et `Undo/Redo` HLC.
 */

import type { HlcTimestamp, UUIDv7 } from '../contracts/core.ts';
import type {
  AppCommand, CommandBatch, CommandBusContract, CommandExecutionResult,
  UndoExpectedEntityHlc, UndoHistorySnapshot, UndoableOperation, UndoableTransaction,
} from '../contracts/commands.ts';
import type { EntitlementGateContract } from '../contracts/entitlements.ts';
import type { UserContextContract } from '../contracts/extensibility.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { UndoStack, createUndoStack } from './undoStack.ts';
import {
  type CommandBusDataPort, type CommandFail, type CommandStepHelperContext, type StepOutcome,
  type StepSuccess, type TxAcc, SPACE_UNDO_REMOVE_KEYS_FIELD, clone, dedupeHlcs, dedupeIds,
  execPropagateWbsStep, execTransferCarnetStep,
  extractAccessRule, fail, hasActiveDescendantsOutside, isActiveRecordState, isClosedStatus,
  isEntitlementReadOnly, isModuleEnabledOnSpace, mergeFacets, reopenClosedAncestors, setLru,
  tombstoneOp, upsertOp, validateRealParentId,
} from './commandBusHelpers.ts';
import {
  type SpaceLinkStepDeps, collectRecordSubtree, execBriqueEnableStep, execBriquePurgeZeroTraceStep,
  execPurgeStep, execSpaceOrLinkStep, execTrashOrRestoreStep, queryAllRecordsPaged,
  replayUndoOperations, verifyTransactionHlcs,
} from './commandBusBriquesAndTrash.ts';

export type { CommandBusDataPort };
export const DEFAULT_IDEMPOTENCY_CACHE_SIZE = 128;
const MAX_LINK_CACHE = 256;

export interface CommandBusEvent {
  readonly type: 'dispatch' | 'batch' | 'undo' | 'redo' | 'invalidate' | 'vault_purge';
  readonly carnetId: UUIDv7 | null;
  readonly affectedIds: readonly UUIDv7[];
  readonly transactionId?: UUIDv7;
}

export type CommandBusListener = (event: CommandBusEvent) => void;

export interface CommandBusOptions {
  readonly dataPort: CommandBusDataPort;
  readonly userContext: UserContextContract;
  readonly entitlementGate: EntitlementGateContract;
  readonly undoStack?: UndoStack;
  readonly now?: () => number;
  readonly idempotencyCacheSize?: number;
  readonly isVaultLocked?: (carnetId: UUIDv7) => boolean;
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
  private readonly stepCtx: CommandStepHelperContext;
  private readonly spaceLinkDeps: SpaceLinkStepDeps;

  constructor(options: CommandBusOptions) {
    this.opts = options;
    this.undoStack = options.undoStack ?? createUndoStack();
    this.now = options.now ?? Date.now;
    this.idemLimit = Math.max(1, options.idempotencyCacheSize ?? DEFAULT_IDEMPOTENCY_CACHE_SIZE);
    this.stepCtx = {
      dataPort: options.dataPort,
      now: this.now,
      createAcc: () => this.createAcc(),
      assertWritable: (ids, actorUserId) => this.assertWritable(ids, actorUserId),
      loadRecords: (ids) => this.loadRecords(ids),
      queryAllRecords: (cid, includeAll) => queryAllRecordsPaged(options.dataPort, cid, includeAll),
      collectSubtree: (roots, activeOnly) => collectRecordSubtree(options.dataPort, roots, activeOnly),
    };
    this.spaceLinkDeps = {
      userContext: options.userContext,
      entitlementGate: options.entitlementGate,
      linkCache: this.linkCache,
      maxLinkCache: MAX_LINK_CACHE,
      purgeCarnetUndo: (carnetId) => this.undoStack.purgeForVaultScope(carnetId),
      invalidateUndoEntities: (entityIds) => {
        this.undoStack.invalidateForRemoteEntities(entityIds);
      },
    };
  }

  subscribe(listener: CommandBusListener): () => void {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getUndoSnapshot(carnetId: UUIDv7): UndoHistorySnapshot {
    return this.undoStack.getSnapshot(carnetId);
  }

  invalidateForRemoteEntities(entityIds: readonly UUIDv7[]): number {
    const count = this.undoStack.invalidateForRemoteEntities(entityIds);
    if (count > 0) this.notify({ type: 'invalidate', carnetId: null, affectedIds: [...entityIds] });
    return count;
  }

  invalidateAllUndo(): void {
    if (this.undoStack.getTotalStoredCount() === 0) return;
    this.undoStack.clear();
    this.notify({ type: 'invalidate', carnetId: null, affectedIds: [] });
  }

  purgeForVaultScope(carnetId: UUIDv7): void {
    this.undoStack.purgeForVaultScope(carnetId);
    this.notify({ type: 'vault_purge', carnetId, affectedIds: [] });
  }

  dispatch(command: AppCommand): Promise<CommandExecutionResult> {
    return this.runIdempotent(command.idempotencyToken, async () => {
      const r = await this.executeStep(command);
      if (!r.ok) return r;
      return this.commitAndNotify(
        'dispatch', r.undoCarnetId, r.labelKey, r.undoable,
        r.doOps, [...r.undoOps].reverse(), dedupeHlcs(r.expectedEntityHlcs), r.affectedIds,
        undefined, r.parentDetachedToRoot
      );
    });
  }

  dispatchBatch(batch: CommandBatch): Promise<CommandExecutionResult> {
    if (!batch.commands?.length) return Promise.resolve(fail('VALIDATION_ERROR'));
    return this.runIdempotent(batch.idempotencyToken, async () => {
      const cmds: AppCommand[] = batch.commands.map((c) => ({
        ...c,
        actorKind: batch.actorKind === 'ai' ? 'ai' : (c.actorKind ?? batch.actorKind),
        actorUserId: c.actorUserId !== undefined ? c.actorUserId : batch.actorUserId,
        targetCarnetId: c.targetCarnetId !== undefined ? c.targetCarnetId : batch.carnetId,
      }));
      for (const c of cmds) {
        const aiErr = await this.checkAiLevel2(c);
        if (aiErr) return aiErr;
      }
      const closingIdsInBatch = new Set<UUIDv7>();
      for (const c of cmds) {
        if (
          c.kind === 'record.update' &&
          (isClosedStatus(c.patch.statusCode as CanonicalRecord['statusCode']) ||
            (c.patch.archivedAtMs !== undefined && c.patch.archivedAtMs !== null))
        ) {
          closingIdsInBatch.add(c.recordId);
        }
      }
      const applied: StepSuccess[] = [];
      for (const c of cmds) {
        let out: StepOutcome;
        try {
          out = await this.executeStep(c, closingIdsInBatch);
        } catch {
          out = fail('VALIDATION_ERROR');
        }
        if (!out.ok) {
          for (let i = applied.length - 1; i >= 0; i -= 1) {
            try {
              await replayUndoOperations(
                this.opts.dataPort, [...applied[i].undoOps].reverse(), this.linkCache, MAX_LINK_CACHE
              );
            } catch {
              // Compense au mieux en cas d'erreur de rollback.
            }
          }
          return out;
        }
        applied.push(out);
      }
      const cid = batch.carnetId ?? applied.find((s) => s.undoCarnetId !== null)?.undoCarnetId ?? null;
      const hasDetachedFlag = applied.some((s) => s.parentDetachedToRoot !== undefined);
      const anyParentDetached = hasDetachedFlag ? applied.some((s) => s.parentDetachedToRoot === true) : undefined;
      return this.commitAndNotify(
        'batch', cid, batch.labelKey, applied.every((s) => s.undoable),
        applied.flatMap((s) => s.doOps),
        [...applied].reverse().flatMap((s) => [...s.undoOps].reverse()),
        dedupeHlcs(applied.flatMap((s) => s.expectedEntityHlcs)),
        applied.flatMap((s) => s.affectedIds),
        batch.batchId,
        anyParentDetached
      );
    });
  }

  undo(carnetId: UUIDv7): Promise<CommandExecutionResult> {
    return this.runUndoOrRedo(carnetId, 'undo');
  }

  redo(carnetId: UUIDv7): Promise<CommandExecutionResult> {
    return this.runUndoOrRedo(carnetId, 'redo');
  }

  private commitAndNotify(
    type: 'dispatch' | 'batch', carnetId: UUIDv7 | null, labelKey: string, undoable: boolean,
    doOps: UndoableOperation[], undoOps: UndoableOperation[],
    expectedEntityHlcs: UndoExpectedEntityHlc[], rawIds: readonly UUIDv7[], preferredTxId?: UUIDv7,
    parentDetachedToRoot?: boolean
  ): CommandExecutionResult {
    let transactionId: UUIDv7 | undefined;
    if (undoable && carnetId && (doOps.length > 0 || undoOps.length > 0)) {
      transactionId = preferredTxId || generateUuidV7(this.now());
      this.undoStack.push({
        transactionId, carnetId, labelKey, createdAtMs: this.now(), expectedEntityHlcs, doOps, undoOps,
      });
    }
    const affectedIds = dedupeIds(rawIds);
    this.notify({ type, carnetId, affectedIds, transactionId });
    return {
      ok: true,
      affectedIds,
      ...(transactionId ? { transactionId } : {}),
      ...(parentDetachedToRoot !== undefined ? { parentDetachedToRoot } : {}),
    };
  }

  private async runUndoOrRedo(carnetId: UUIDv7, dir: 'undo' | 'redo'): Promise<CommandExecutionResult> {
    const tx = dir === 'undo' ? this.undoStack.peekUndo(carnetId) : this.undoStack.peekRedo(carnetId);
    if (!tx) return fail('VALIDATION_ERROR');
    const writeErr = await this.assertWritable([carnetId], null);
    if (writeErr) return writeErr;
    const hlcErr = await verifyTransactionHlcs(this.opts.dataPort, tx, (id) => {
      this.undoStack.invalidateForRemoteEntities([id]);
    });
    if (hlcErr) return hlcErr;
    if (dir === 'undo') this.undoStack.popUndo(carnetId);
    else this.undoStack.popRedo(carnetId);
    const { newHlcs, affectedIds } = await replayUndoOperations(
      this.opts.dataPort, dir === 'undo' ? tx.undoOps : tx.doOps, this.linkCache, MAX_LINK_CACHE
    );
    this.undoStack.syncExpectedHlcs(carnetId, dir, newHlcs);
    const updated: UndoableTransaction = { ...tx, expectedEntityHlcs: newHlcs };
    if (dir === 'undo') this.undoStack.pushRedo(updated);
    else this.undoStack.pushUndoAfterRedo(updated);
    this.notify({ type: dir, carnetId, affectedIds, transactionId: tx.transactionId });
    return { ok: true, affectedIds, transactionId: tx.transactionId };
  }

  private runIdempotent(
    rawToken: string | undefined, runner: () => Promise<CommandExecutionResult>
  ): Promise<CommandExecutionResult> {
    const token = typeof rawToken === 'string' && rawToken.trim().length > 0 ? rawToken.trim() : null;
    if (!token) return runner();
    const cached = this.completed.get(token);
    if (cached) {
      setLru(this.completed, token, cached, this.idemLimit);
      return Promise.resolve(cached);
    }
    const existing = this.inFlight.get(token);
    if (existing) return existing;
    const pending = runner()
      .then((r) => {
        if (r.ok) setLru(this.completed, token, r, this.idemLimit);
        return r;
      })
      .finally(() => {
        this.inFlight.delete(token);
      });
    this.inFlight.set(token, pending);
    return pending;
  }

  private createAcc(): TxAcc {
    const doOps: UndoableOperation[] = [];
    const undoOps: UndoableOperation[] = [];
    const expectedEntityHlcs: UndoExpectedEntityHlc[] = [];
    const affectedIds: UUIDv7[] = [];
    const push = (id: UUIDv7, hlc: HlcTimestamp, d: UndoableOperation, u: UndoableOperation): UUIDv7 => {
      doOps.push(d);
      undoOps.push(u);
      expectedEntityHlcs.push({ entityId: id, expectedHlc: hlc });
      affectedIds.push(id);
      return id;
    };
    return {
      saveRecord: async (b, n, opts) => {
        const clean: CanonicalRecord = { ...clone(n), hlcUpdated: '' };
        const s = opts?.preserveUpdatedAtMs !== undefined
          ? await this.opts.dataPort.upsertRecord(clean, { preserveUpdatedAtMs: opts.preserveUpdatedAtMs })
          : await this.opts.dataPort.upsertRecord(clean);
        return push(
          s.recordId, s.hlc, upsertOp('records', s.recordId, clean),
          b ? upsertOp('records', b.id, b) : tombstoneOp('records', s.recordId)
        );
      },
      deleteRecord: async (b) => {
        await this.opts.dataPort.deleteTombstone('records', b.id);
        const hlc = (await this.opts.dataPort.getRecord(b.id, true)).record?.hlcUpdated ?? '';
        return push(b.id, hlc, tombstoneOp('records', b.id), upsertOp('records', b.id, b));
      },
      saveSpace: async (b, n, opts) => {
        const clean: CanonicalSpace = { ...clone(n), hlcUpdated: '' };
        const s = opts?.removePayloadKeys?.length
          ? await this.opts.dataPort.upsertSpace(clean, { removePayloadKeys: opts.removePayloadKeys })
          : await this.opts.dataPort.upsertSpace(clean);
        const doEntity = opts?.removePayloadKeys?.length
          ? { ...clean, [SPACE_UNDO_REMOVE_KEYS_FIELD]: [...opts.removePayloadKeys] }
          : clean;
        const undoEntity = b
          ? (opts?.undoRemovePayloadKeys?.length
              ? { ...b, [SPACE_UNDO_REMOVE_KEYS_FIELD]: [...opts.undoRemovePayloadKeys] }
              : b)
          : null;
        return push(
          s.spaceId, s.hlc, upsertOp('spaces', s.spaceId, doEntity),
          undoEntity ? upsertOp('spaces', undoEntity.id, undoEntity) : tombstoneOp('spaces', s.spaceId)
        );
      },
      saveLink: async (b, n) => {
        const clean: CanonicalLink = { ...clone(n), hlcUpdated: '' };
        const s = await this.opts.dataPort.upsertLink(clean);
        setLru(this.linkCache, s.linkId, clone(clean), MAX_LINK_CACHE);
        return push(
          s.linkId, s.hlc, upsertOp('links', s.linkId, clean),
          b ? upsertOp('links', b.id, b) : tombstoneOp('links', s.linkId, { sourceId: clean.sourceId })
        );
      },
      finish: (undoCarnetId, labelKey) => ({
        ok: true, affectedIds, undoCarnetId, labelKey, undoable: true, doOps, undoOps, expectedEntityHlcs,
      }),
    };
  }

  private async checkAiLevel2(cmd: AppCommand): Promise<CommandFail | null> {
    if (cmd.actorKind !== 'ai') return null;
    if (cmd.kind === 'record.purge' || cmd.kind === 'space.delete' || cmd.kind === 'brique.purge_zero_trace') {
      return fail('AI_HUMAN_CONFIRMATION_REQUIRED');
    }
    if (cmd.kind === 'space.upsert' && cmd.space.kind === 'user_profile') {
      const existing = (await this.opts.dataPort.getSpace(cmd.space.id)).space;
      for (const k of ['role', 'appLockConfig', 'pendingResetEnvelope'] as const) {
        const v = cmd.space.payload?.[k];
        if (v !== undefined && JSON.stringify(v) !== JSON.stringify(existing?.payload?.[k])) {
          return fail('AI_HUMAN_CONFIRMATION_REQUIRED');
        }
      }
    }
    return null;
  }

  private async assertWritable(
    ids: readonly (UUIDv7 | null | undefined)[], actorUserId?: UUIDv7 | null
  ): Promise<CommandFail | null> {
    const ctx = this.opts.userContext;
    const actor = (actorUserId ? ctx.listUsers().find((u) => u.userId === actorUserId) : null) ?? ctx.getActiveUser();
    for (const cid of new Set(ids.filter((x): x is UUIDv7 => Boolean(x)))) {
      if (this.opts.isVaultLocked?.(cid)) return fail('LOCKED_VAULT');
      const sp = (await this.opts.dataPort.getSpace(cid)).space;
      if (!sp) continue;
      if (sp.kind === 'meta_carnet') return fail('READ_ONLY_CARNET');
      if (
        sp.kind === 'carnet' &&
        (!ctx.canWriteCarnet(extractAccessRule(sp), actor) || isEntitlementReadOnly(sp, this.opts.entitlementGate))
      ) {
        return fail('READ_ONLY_CARNET');
      }
    }
    return null;
  }

  private async loadRecords(ids: readonly UUIDv7[]): Promise<CanonicalRecord[]> {
    const out: CanonicalRecord[] = [];
    for (const id of ids) {
      const r = (await this.opts.dataPort.getRecord(id)).record;
      if (r) out.push(r);
    }
    return out;
  }

  private async executeStep(
    cmd: AppCommand,
    closingIdsInBatch?: ReadonlySet<UUIDv7>
  ): Promise<StepOutcome> {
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
        const parentErr = await validateRealParentId(dp, cmd.record.parentId, id, cid);
        if (parentErr) return parentErr;
        const createdRec: CanonicalRecord = { ...clone(cmd.record), id, ownerCarnetId: cid, deletedAt: null };
        const acc = this.createAcc();
        await acc.saveRecord(null, createdRec);
        if (isActiveRecordState(createdRec) && createdRec.parentId !== null) {
          await reopenClosedAncestors(this.stepCtx, acc, createdRec.parentId, createdRec.id, 'active');
        }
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
        if (cmd.patch.parentId !== undefined && cmd.patch.parentId !== null) {
          const parentErr = await validateRealParentId(dp, cmd.patch.parentId, b.id, next.ownerCarnetId);
          if (parentErr) return parentErr;
        }
        const transitionsToClosed = isClosedStatus(next.statusCode) && !isClosedStatus(b.statusCode);
        const transitionsToArchived = next.archivedAtMs !== null && b.archivedAtMs === null;
        if (transitionsToClosed || transitionsToArchived) {
          const allowed = new Set<UUIDv7>([b.id, ...(closingIdsInBatch ?? [])]);
          if (await hasActiveDescendantsOutside(this.stepCtx, [b], allowed)) {
            return fail(
              'VALIDATION_ERROR',
              'notify.wbs_parent_blocked_why',
              'notify.wbs_parent_blocked_how'
            );
          }
        }
        const undoBefore = clone(b);
        if (cmd.patch.facets) {
          for (const [fk, nextObj] of Object.entries(next.facets)) {
            if (!nextObj || typeof nextObj !== 'object' || Array.isArray(nextObj)) continue;
            const prevObj = b.facets[fk];
            const patchObj: Record<string, unknown> = prevObj ? clone(prevObj) : {};
            let touched = false;
            for (const prop of Object.keys(nextObj)) {
              if (!prevObj || !(prop in prevObj)) {
                patchObj[prop] = null;
                touched = true;
              }
            }
            if (touched) undoBefore.facets[fk] = patchObj as typeof nextObj;
          }
        }
        const acc = this.createAcc();
        await acc.saveRecord(
          undoBefore, next,
          cmd.preserveUpdatedAtMs !== undefined ? { preserveUpdatedAtMs: cmd.preserveUpdatedAtMs } : undefined
        );
        const wasClosed = b.statusCode === 'termine' || b.statusCode === 'archivable' || b.archivedAtMs !== null;
        const parentChanged = next.parentId !== b.parentId;
        if (
          isActiveRecordState(next) &&
          next.parentId !== null &&
          cmd.skipReopenAncestors !== true &&
          (wasClosed || parentChanged)
        ) {
          await reopenClosedAncestors(this.stepCtx, acc, next.parentId, next.id, 'active');
        }
        return acc.finish(next.ownerCarnetId ?? target, 'action.edit');
      }
      case 'record.trash':
      case 'record.restore':
        return execTrashOrRestoreStep(this.stepCtx, cmd);
      case 'record.purge':
        return execPurgeStep(this.stepCtx, cmd, (ids) => {
          this.undoStack.invalidateForRemoteEntities(ids);
        });
      case 'record.transfer_carnet':
        return execTransferCarnetStep(this.stepCtx, cmd);
      case 'record.propagate_wbs':
        return execPropagateWbsStep(this.stepCtx, cmd);
      case 'record.complete_recurrence':
      case 'record.detach_recurrence':
        return this.dispatchRecurrenceCommand(cmd, closingIdsInBatch);
      case 'brique.enable':
        return execBriqueEnableStep(this.stepCtx, cmd);
      case 'brique.purge_zero_trace':
        return execBriquePurgeZeroTraceStep(this.stepCtx, cmd, (cid) => this.undoStack.purgeForVaultScope(cid));
      case 'space.upsert':
      case 'space.delete':
      case 'link.upsert':
      case 'link.delete':
        return execSpaceOrLinkStep(this.stepCtx, cmd, this.spaceLinkDeps);
    }
  }

  private async dispatchRecurrenceCommand(
    cmd: Extract<AppCommand, { kind: 'record.complete_recurrence' | 'record.detach_recurrence' }>,
    closingIdsInBatch?: ReadonlySet<UUIDv7>
  ): Promise<StepOutcome> {
    const dp = this.opts.dataPort;
    const series = (await dp.getRecord(cmd.seriesRecordId)).record;
    if (!series) return fail('VALIDATION_ERROR');
    const cid = cmd.targetCarnetId ?? series.ownerCarnetId;
    const writeErr = await this.assertWritable([cid], cmd.actorUserId);
    if (writeErr) return writeErr;
    const targetSpace = cid ? (await dp.getSpace(cid)).space : null;
    if (!isModuleEnabledOnSpace(targetSpace, 'recurrences')) {
      return fail('MODULE_DISABLED');
    }
    const { execRecurrenceStep } = await import('./commandBusRecurrenceHelpers.ts');
    return execRecurrenceStep(this.stepCtx, cmd, closingIdsInBatch);
  }

  private notify(event: CommandBusEvent): void {
    for (const l of Array.from(this.listeners)) {
      try {
        l(event);
      } catch {
        // Isole les erreurs d'abonnés.
      }
    }
  }
}

export function createCommandBus(options: CommandBusOptions): CommandBus {
  return new CommandBus(options);
}
