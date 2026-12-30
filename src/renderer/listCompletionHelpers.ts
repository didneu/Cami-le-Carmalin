/**
 * @file src/renderer/listCompletionHelpers.ts
 * @description Clôture / réouverture d'éléments (`Terminé`), propagation WBS par choix explicite
 *   (`REGLES_CONCEPTION_DEV.md §4.1`, `Arbitrage n°26`, `1` `CommandBatch` = `1` `Undo`),
 *   toast `Undo` immédiat si masqué par défaut, et complétion/détachement d'occurrences récurrentes.
 */

import type {
  JsonObject,
  RecurrenceIdempotencyKey,
  SystemStatusCode,
  UUIDv7,
} from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { normalizePrimaryDateField } from '../compute/primaryDateMath.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { QueryBus } from '../kernel/queryAndUiBus.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { mkEl } from '../ui-kit/domUtils.ts';
import { createModal } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { ViewFiltersState } from '../ui-kit/viewFiltersAndZoomPanel.ts';
import {
  formatRecurrenceOriginKey,
  hasRecurrenceRuleFacet,
  isSeriesActiveForProjection,
} from './listRecurrenceProjection.ts';
import { isPlainRecord } from './rendererHelpers.ts';

const VALID_REOPEN_STATUSES: ReadonlySet<string> = new Set([
  'active',
  'nouveau',
  'en_attente',
  'bloque',
  'reporte',
]);

export type WbsCompleteChoice = 'branch' | 'parent_only' | 'cancel';

export interface ToggleDoneContext {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly activeSpace: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly items: readonly CanonicalRecord[];
  readonly projectedOccurrences: Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  readonly filters: ViewFiltersState;
  readonly commandBus: CommandBus;
  readonly queryBus?: QueryBus;
  readonly isDisposed: () => boolean;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
  readonly onRequestRefresh: () => Promise<void>;
}

/** Collecte les descendants WBS encore actifs (non terminés/archivés/supprimés). */
export function collectActiveWbsDescendants(
  records: readonly CanonicalRecord[],
  rootId: string
): CanonicalRecord[] {
  const result: CanonicalRecord[] = [];
  const queue: string[] = [rootId];
  const visited = new Set<string>(queue);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const candidate of records) {
      if (candidate.parentId !== cur || visited.has(candidate.id)) continue;
      visited.add(candidate.id);
      queue.push(candidate.id);
      if (
        candidate.deletedAt === null &&
        candidate.trashedAtMs === null &&
        candidate.archivedAtMs === null &&
        candidate.statusCode !== 'termine' &&
        candidate.statusCode !== 'archivable' &&
        candidate.statusCode !== 'supprime'
      ) {
        result.push(candidate);
      }
    }
  }
  return result;
}

/** Mémorise `facets.core.statusBeforeComplete` avant passage au statut `termine`. */
export function buildDonePatchFacets(record: CanonicalRecord): Record<string, JsonObject> {
  const nextFacets = isPlainRecord(record.facets)
    ? (structuredClone(record.facets) as Record<string, JsonObject>)
    : {};
  const prevCore = isPlainRecord(nextFacets.core) ? { ...nextFacets.core } : {};
  if (record.statusCode !== 'termine' && record.statusCode !== 'supprime') {
    prevCore.statusBeforeComplete = record.statusCode;
  }
  nextFacets.core = prevCore;
  return nextFacets;
}

/** Lit le statut précédent sauvegardé avant clôture (`facets.core.statusBeforeComplete`). */
export function readStatusBeforeComplete(record: CanonicalRecord): SystemStatusCode {
  const core = isPlainRecord(record.facets?.core) ? record.facets.core : null;
  const raw = typeof core?.statusBeforeComplete === 'string' ? core.statusBeforeComplete : '';
  return VALID_REOPEN_STATUSES.has(raw) ? (raw as SystemStatusCode) : 'active';
}

/** Ouvre la modale accessible de choix de propagation WBS (`×`, `Échap`, `FocusTrap`, zéro `window.confirm`). */
export function openWbsCompleteChoiceModal(params: {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly parentTitle: string;
  readonly activeChildrenCount: number;
}): Promise<WbsCompleteChoice> {
  const { doc, stack, i18nSvc, parentTitle, activeChildrenCount } = params;
  return new Promise<WbsCompleteChoice>((resolve) => {
    let settled = false;
    const buttons: ButtonController[] = [];
    const finish = (choice: WbsCompleteChoice): void => {
      if (settled) return;
      settled = true;
      for (const b of buttons) b.unmount();
      resolve(choice);
    };

    const content = mkEl(doc, 'div', 'cami-confirm-body');
    const msg = mkEl(
      doc,
      'p',
      'cami-confirm-message',
      i18nSvc.t('workspace.wbs_complete_msg', {
        title: parentTitle,
        count: activeChildrenCount,
      })
    );
    content.appendChild(msg);

    const footer = mkEl(doc, 'div', 'cami-confirm-actions');
    const modal = createModal({
      title: i18nSvc.t('workspace.wbs_complete_title'),
      content,
      footer,
      stack,
      doc,
      onClose: () => finish('cancel'),
    });

    const closeWith = (choice: WbsCompleteChoice): void => {
      finish(choice);
      void modal.close('programmatic');
    };

    const branchBtn = createButton({
      label: i18nSvc.t('workspace.wbs_complete_branch', { count: activeChildrenCount }),
      variant: 'primary',
      doc,
      onClick: () => closeWith('branch'),
    });
    branchBtn.element.setAttribute('data-wbs-complete-choice', 'branch');
    branchBtn.mount(footer);
    buttons.push(branchBtn);

    const parentBtn = createButton({
      label: i18nSvc.t('workspace.wbs_complete_parent_only'),
      variant: 'neutral',
      doc,
      onClick: () => closeWith('parent_only'),
    });
    parentBtn.element.setAttribute('data-wbs-complete-choice', 'parent_only');
    parentBtn.mount(footer);
    buttons.push(parentBtn);

    const cancelBtn = createButton({
      label: i18nSvc.t('action.cancel'),
      variant: 'ghost',
      doc,
      onClick: () => closeWith('cancel'),
    });
    cancelBtn.element.setAttribute('data-wbs-complete-choice', 'cancel');
    cancelBtn.mount(footer);
    buttons.push(cancelBtn);

    modal.open();
  });
}

/** Exécute la complétion ou le détachement d'une occurrence récurrente via `CommandBus`. */
export async function executeOccurrenceAction(
  ctx: Pick<
    ToggleDoneContext,
    | 'activeSpace'
    | 'filters'
    | 'nowFn'
    | 'commandBus'
    | 'runInternalDispatch'
    | 'pushBlockedResult'
    | 'pushUndoToast'
    | 'onRequestRefresh'
  >,
  kind: 'complete' | 'detach',
  seriesRecordId: UUIDv7,
  occurrenceKey: RecurrenceIdempotencyKey
): Promise<boolean> {
  const ts = ctx.nowFn();
  const res = await ctx.runInternalDispatch(() => {
    if (kind === 'complete') {
      return ctx.commandBus.dispatch({
        kind: 'record.complete_recurrence',
        targetCarnetId: ctx.activeSpace.id,
        seriesRecordId,
        idempotencyKey: occurrenceKey,
        completedAtMs: ts,
      });
    }
    return ctx.commandBus.dispatch({
      kind: 'record.detach_recurrence',
      targetCarnetId: ctx.activeSpace.id,
      seriesRecordId,
      idempotencyKey: occurrenceKey,
      overridePatch: {},
    });
  });
  if (!res.ok) {
    ctx.pushBlockedResult(res);
    return false;
  }
  const willHideCompleted =
    ctx.activeSpace.payload?.hideCompletedByDefault === true && !ctx.filters.showCompleted;
  const toastKey = kind === 'complete'
    ? (willHideCompleted ? 'workspace.element_marked_done_hidden' : 'workspace.occurrence_completed')
    : 'workspace.occurrence_detached';
  ctx.pushUndoToast(toastKey);
  await ctx.onRequestRefresh();
  return true;
}

/** Bascule le statut « Terminé » d'un élément (récurrence, WBS, masquage immédiat + Undo). */
export async function handleToggleRecordDone(
  ctx: ToggleDoneContext,
  recordId: string,
  targetDone: boolean
): Promise<boolean> {
  const occMeta = ctx.projectedOccurrences[recordId];
  if (targetDone && occMeta?.isVirtualOccurrence) {
    return executeOccurrenceAction(ctx, 'complete', occMeta.seriesRecordId, occMeta.occurrenceKey);
  }

  const realId = occMeta?.isVirtualOccurrence ? occMeta.seriesRecordId : recordId;
  const record =
    ctx.items.find((r) => r.id === recordId) ??
    (ctx.queryBus ? await ctx.queryBus.getRecord(realId) : null);
  if (!record || ctx.isDisposed()) return false;

  if (
    targetDone &&
    !record.recurrenceOriginKey &&
    hasRecurrenceRuleFacet(record) &&
    isSeriesActiveForProjection(record)
  ) {
    const { extractRecurrenceRule, resolveRecurrenceAnchorIso } = await import(
      '../compute/recurrenceEngine.ts'
    );
    if (ctx.isDisposed()) return false;
    const rule = extractRecurrenceRule(record);
    const primaryField = normalizePrimaryDateField(ctx.activeSpace.payload?.primaryDateField);
    const anchorIso = rule ? resolveRecurrenceAnchorIso(record, primaryField) : null;
    if (anchorIso) {
      const occKey: RecurrenceIdempotencyKey = {
        seriesId: record.id,
        originDate: anchorIso,
        occIdx: 0,
        serialized: formatRecurrenceOriginKey(record.id, anchorIso, 0),
      };
      return executeOccurrenceAction(ctx, 'complete', record.id, occKey);
    }
  }

  const ts = ctx.nowFn();
  if (!targetDone) {
    const prevStatus = readStatusBeforeComplete(record);
    const res = await ctx.runInternalDispatch(() =>
      ctx.commandBus.dispatch({
        kind: 'record.update',
        targetCarnetId: ctx.activeSpace.id,
        recordId: record.id,
        patch: { statusCode: prevStatus, updatedAtMs: ts },
      })
    );
    if (!res.ok) {
      ctx.pushBlockedResult(res);
      return false;
    }
    ctx.pushUndoToast('workspace.element_reopened');
    await ctx.onRequestRefresh();
    return true;
  }

  const allItems = ctx.queryBus
    ? (await ctx.queryBus.queryRecords({
        ownerCarnetId: ctx.activeSpace.id,
        kind: ctx.activeTableId ? `tbl_${ctx.activeTableId}` : undefined,
        includeArchived: false,
        includeTrashed: false,
        limit: 500,
        offset: 0,
      })).page.items
    : ctx.items;
  if (ctx.isDisposed()) return false;
  const activeDescendants = collectActiveWbsDescendants(allItems, record.id);

  let choice: WbsCompleteChoice = 'parent_only';
  if (activeDescendants.length > 0) {
    choice = await openWbsCompleteChoiceModal({
      doc: ctx.doc,
      stack: ctx.stack,
      i18nSvc: ctx.i18nSvc,
      parentTitle: record.title,
      activeChildrenCount: activeDescendants.length,
    });
    if (choice === 'cancel' || ctx.isDisposed()) {
      await ctx.onRequestRefresh();
      return false;
    }
  }

  const res = await ctx.runInternalDispatch(() => {
    if (choice === 'branch' && activeDescendants.length > 0) {
      const targets = [record, ...activeDescendants];
      return ctx.commandBus.dispatchBatch({
        batchId: generateUuidV7(ts),
        carnetId: ctx.activeSpace.id,
        labelKey: 'workspace.mark_done',
        commands: targets.map((item) => ({
          kind: 'record.update' as const,
          targetCarnetId: ctx.activeSpace.id,
          recordId: item.id,
          patch: {
            statusCode: 'termine' as const,
            facets: buildDonePatchFacets(item),
            updatedAtMs: ts,
          },
        })),
      });
    }
    return ctx.commandBus.dispatch({
      kind: 'record.update',
      targetCarnetId: ctx.activeSpace.id,
      recordId: record.id,
      patch: {
        statusCode: 'termine',
        facets: buildDonePatchFacets(record),
        updatedAtMs: ts,
      },
    });
  });

  if (!res.ok) {
    ctx.pushBlockedResult(res);
    return false;
  }
  const willHideCompleted =
    ctx.activeSpace.payload?.hideCompletedByDefault === true && !ctx.filters.showCompleted;
  ctx.pushUndoToast(
    willHideCompleted ? 'workspace.element_marked_done_hidden' : 'workspace.element_marked_done'
  );
  await ctx.onRequestRefresh();
  return true;
}

/** Exécute l'action rapide `toggle_done` depuis `FixedContextActionBar` (individuel ou lot). */
export async function handleActionBarToggleDone(
  ctx: ToggleDoneContext,
  targetIds: readonly string[]
): Promise<boolean> {
  if (targetIds.length === 0) return false;
  if (targetIds.length === 1) {
    const id = targetIds[0];
    const occMeta = ctx.projectedOccurrences[id];
    const existing =
      ctx.items.find((r) => r.id === id) ??
      (ctx.queryBus
        ? await ctx.queryBus.getRecord(occMeta?.isVirtualOccurrence ? occMeta.seriesRecordId : id)
        : null);
    if (!existing || ctx.isDisposed()) return false;
    const nextDone = occMeta?.isVirtualOccurrence ? true : existing.statusCode !== 'termine';
    return handleToggleRecordDone(ctx, id, nextDone);
  }

  const resolvedRecords: CanonicalRecord[] = [];
  const seenIds = new Set<string>();
  for (const id of targetIds) {
    const meta = ctx.projectedOccurrences[id];
    const realId = meta?.isVirtualOccurrence ? meta.seriesRecordId : id;
    if (seenIds.has(realId)) continue;
    seenIds.add(realId);
    const rec =
      ctx.items.find((r) => r.id === id) ??
      (ctx.queryBus ? await ctx.queryBus.getRecord(realId) : null);
    if (rec) resolvedRecords.push(rec);
  }
  if (resolvedRecords.length === 0 || ctx.isDisposed()) return false;

  const allDone = resolvedRecords.every((r) => r.statusCode === 'termine');
  const ts = ctx.nowFn();
  const res = await ctx.runInternalDispatch(() =>
    ctx.commandBus.dispatchBatch({
      batchId: generateUuidV7(ts),
      carnetId: ctx.activeSpace.id,
      labelKey: allDone ? 'workspace.reopen_status' : 'workspace.mark_done',
      commands: resolvedRecords.map((item) => ({
        kind: 'record.update' as const,
        targetCarnetId: ctx.activeSpace.id,
        recordId: item.id,
        patch: allDone
          ? { statusCode: readStatusBeforeComplete(item), updatedAtMs: ts }
          : { statusCode: 'termine' as const, facets: buildDonePatchFacets(item), updatedAtMs: ts },
      })),
    })
  );
  if (!res.ok) {
    ctx.pushBlockedResult(res);
    return false;
  }
  const willHideCompleted =
    !allDone &&
    ctx.activeSpace.payload?.hideCompletedByDefault === true &&
    !ctx.filters.showCompleted;
  ctx.pushUndoToast(
    allDone
      ? 'workspace.element_reopened'
      : (willHideCompleted ? 'workspace.element_marked_done_hidden' : 'workspace.element_marked_done')
  );
  await ctx.onRequestRefresh();
  return true;
}
