/**
 * @file src/briques/deduplication/index.ts
 * @description 9ᵉ Brique transverse `alwaysActive` « Dédoublonnage intelligent » (`deduplication`) :
 *   - étanche (`0` import croisé), `purgeZeroTrace()` no-op Fail-Closed, `unmount()` `0 ms` (`Map` par conteneur) ;
 *   - analyse via `ComputeWorkerClient` injecté (`ProgressBus` + `AbortSignal`) ;
 *   - réexporte les `5` actions `CommandBus` et `findNearDuplicateCandidates` (pré-alerte `.cami-callout-explain`).
 */

import type { UUIDv7 } from '../../contracts/core.ts';
import type { CommandExecutionResult } from '../../contracts/commands.ts';
import type { DuplicateAnalysisResult } from '../../contracts/computeWorkers.ts';
import type {
  BriqueMountContext,
  BriquePlugin,
  BriqueTransferPreparationResult,
  BriqueUsageReport,
} from '../../contracts/plugins.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  DismissedDuplicatePair,
} from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { analyzeDuplicates } from '../../compute/deduplicationEngine.ts';
import type { ComputeWorkerClient } from '../../compute/computeWorkerClient.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';
import {
  buildDuplicatePairKey,
  renderDedupComparePanel,
  type DedupPairAction,
} from './dedupComparePanel.ts';
import {
  buildSpaceWithDismissedPair,
  computeMergedSurvivorLocal,
  countActiveDescendants,
  findNearDuplicateCandidates,
  isPlainObject,
  keepBothDuplicatePair,
  keepOnlyOneDuplicate,
  linkDuplicatePair,
  mergeDuplicatePair,
  mergeDuplicatePairsBatch,
  readDismissedPairs,
  type FindNearDuplicatesOptions,
  type NearDuplicateCandidate,
} from './dedupMergeHelpers.ts';

export {
  buildMergeDuplicateBatch,
  buildSpaceWithDismissedPair,
  countActiveDescendants,
  findNearDuplicateCandidates,
  keepBothDuplicatePair,
  keepOnlyOneDuplicate,
  linkDuplicatePair,
  mergeDuplicatePair,
  mergeDuplicatePairsBatch,
} from './dedupMergeHelpers.ts';
export type {
  DedupActionOptions,
  FindNearDuplicatesOptions,
  KeepOnlyOneDuplicateOptions,
  MergeDuplicatePairInput,
  NearDuplicateCandidate,
} from './dedupMergeHelpers.ts';
export {
  buildDuplicatePairKey,
  computeRecordComparisonRows,
  isPairDefaultSelected,
  renderDedupComparePanel,
} from './dedupComparePanel.ts';
export type {
  ComputeRecordComparisonRowsOptions,
  DedupCompareFieldRow,
  DedupComparePanelCallbacks,
  DedupComparePanelOptions,
  DedupPairAction,
  DedupPairActionOutcome,
} from './dedupComparePanel.ts';

export interface DeduplicationMountContext extends BriqueMountContext<HTMLElement> {
  readonly records?: readonly CanonicalRecord[];
  readonly links?: readonly CanonicalLink[];
  readonly computeWorkerClient?: Pick<ComputeWorkerClient, 'analyzeDeduplication'>;
  readonly lockedVaultScopes?: readonly string[];
  readonly includeDismissed?: boolean;
  readonly prioritiesEnabled?: boolean;
  readonly fieldLabels?: Readonly<Record<string, string>>;
  readonly onConfirmCascadeChildren?: (
    record: CanonicalRecord,
    activeChildrenCount: number
  ) => Promise<boolean>;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
  readonly onAnalysisComplete?: (duplicates: readonly DuplicateAnalysisResult[]) => void;
  readonly onActionComplete?: (
    result: CommandExecutionResult,
    action: DedupPairAction | 'batch_merge'
  ) => void;
}

export interface DeduplicationBriquePlugin extends BriquePlugin<HTMLElement> {
  readonly briqueId: 'deduplication';
  mount(ctx: DeduplicationMountContext): Promise<void>;
  unmount(container?: HTMLElement): void;
  findNearDuplicateCandidates(
    draft: CanonicalRecord,
    existingRecords: readonly CanonicalRecord[],
    options?: FindNearDuplicatesOptions
  ): readonly NearDuplicateCandidate[];
  renderNearDuplicateCallout(
    container: HTMLElement,
    candidates: readonly NearDuplicateCandidate[],
    i18nSvc?: I18nContract,
    docOverride?: Document
  ): HTMLElement | null;
}

interface MountedDedupSession {
  readonly container: HTMLElement;
  readonly abortController: AbortController;
  readonly cleanupExternalSignal: () => void;
  cleanupPanel: () => void;
}

const activeSessions = new Map<HTMLElement, MountedDedupSession>();

function isSpaceVaultScoped(space: CanonicalSpace, records: readonly CanonicalRecord[]): boolean {
  if (typeof space.payload?.vaultScope === 'string' && space.payload.vaultScope.trim().length > 0) {
    return true;
  }
  if (isPlainObject(space.payload?.vault_keys) || isPlainObject(space.payload?.vaultKeys)) {
    return true;
  }
  return records.some((r) => r.ownerCarnetId === space.id && r.vaultScope !== null);
}

/** Affiche la pré-alerte douce `.cami-callout-explain` avant création (non bloquante). */
export function renderNearDuplicateCallout(
  container: HTMLElement,
  candidates: readonly NearDuplicateCandidate[],
  i18nSvc: I18nContract = defaultI18n,
  docOverride?: Document
): HTMLElement | null {
  container.replaceChildren();
  if (candidates.length === 0) return null;
  const doc = resolveDoc(docOverride ?? container.ownerDocument ?? undefined, 'renderNearDuplicateCallout');
  const box = mkEl(doc, 'div', 'cami-callout-explain');
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  box.setAttribute('data-dedup-near-callout', 'true');
  box.appendChild(
    mkEl(doc, 'strong', undefined, i18nSvc.t('dedup.near_duplicate_why', { title: candidates[0].record.title }))
  );
  box.appendChild(mkEl(doc, 'p', undefined, i18nSvc.t('dedup.near_duplicate_how')));
  container.appendChild(box);
  return box;
}

function destroySession(session: MountedDedupSession): void {
  activeSessions.delete(session.container);
  session.cleanupExternalSignal();
  session.cleanupPanel();
  session.abortController.abort();
  session.container.replaceChildren();
}

function unmountDedup(container?: HTMLElement): void {
  if (container) {
    const target = activeSessions.get(container);
    if (target) destroySession(target);
    return;
  }
  for (const session of Array.from(activeSessions.values())) destroySession(session);
}

async function runAnalysis(
  ctx: DeduplicationMountContext,
  records: readonly CanonicalRecord[],
  dismissedPairs: readonly DismissedDuplicatePair[],
  signal: AbortSignal
): Promise<readonly DuplicateAnalysisResult[]> {
  const handle = ctx.progressBus?.start({
    source: ctx.computeWorkerClient ? 'compute_worker' : 'kernel',
    presentation: 'panel',
    phaseMode: 'determinate',
    labelKey: 'dedup.analyzing',
    cancellable: true,
    onCancel: () => {
      if (!signal.aborted) activeSessions.get(ctx.container)?.abortController.abort();
    },
  });
  try {
    if (ctx.computeWorkerClient) {
      const resp = await ctx.computeWorkerClient.analyzeDeduplication(
        {
          records,
          carnetId: ctx.carnetId,
          dismissedPairs,
          includeDismissed: true,
          lockedVaultScopes: ctx.lockedVaultScopes,
        },
        { signal }
      );
      if (handle) ctx.progressBus?.complete(handle.operationId);
      return resp.duplicates;
    }
    const duplicates = analyzeDuplicates({
      records,
      carnetId: ctx.carnetId,
      dismissedPairs,
      includeDismissed: true,
      lockedVaultScopes: ctx.lockedVaultScopes,
      signal,
      onProgress: (p) => {
        if (!handle) return;
        ctx.progressBus?.emit({
          operationId: handle.operationId,
          source: 'kernel',
          presentation: 'panel',
          phaseMode: 'determinate',
          labelKey: 'dedup.analyzing',
          percent: p.percent,
          cancellable: true,
          done: p.percent >= 100,
        });
      },
    });
    if (handle) ctx.progressBus?.complete(handle.operationId);
    return duplicates;
  } catch (err) {
    if (handle) {
      ctx.progressBus?.complete(handle.operationId, err instanceof Error ? err.name : 'DEDUP_ERROR');
    }
    throw err;
  }
}

async function mountDedup(ctx: DeduplicationMountContext): Promise<void> {
  const container = ctx.container;
  unmountDedup(container);
  const doc = resolveDoc(ctx.doc ?? container.ownerDocument ?? undefined, 'deduplicationBriquePlugin');
  const i18nSvc = ctx.i18n ?? defaultI18n;
  const abortController = new AbortController();
  const onExternalAbort = (): void => destroySession(session);
  if (ctx.signal) {
    if (ctx.signal.aborted) return;
    ctx.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const session: MountedDedupSession = {
    container,
    abortController,
    cleanupExternalSignal: () => ctx.signal?.removeEventListener('abort', onExternalAbort),
    cleanupPanel: () => {},
  };
  activeSessions.set(container, session);

  let currentSpace: CanonicalSpace = ctx.space;
  let currentRecords: CanonicalRecord[] = [...(ctx.records ?? [])];
  let currentLinks: CanonicalLink[] = [...(ctx.links ?? [])];
  const recordsById = new Map<UUIDv7, CanonicalRecord>(currentRecords.map((r) => [r.id, r]));
  const dismissedPairs = readDismissedPairs(currentSpace);
  const isVaultScoped = isSpaceVaultScoped(currentSpace, currentRecords);
  let includeDismissed = ctx.includeDismissed === true;
  let duplicates: readonly DuplicateAnalysisResult[] = [];

  const loadLinksForRecordIds = async (recordIds: readonly UUIDv7[]): Promise<void> => {
    if (!ctx.queryBus || recordIds.length === 0) return;
    const linksMap = new Map<string, CanonicalLink>(currentLinks.map((l) => [l.id, l]));
    for (const recordId of recordIds) {
      if (abortController.signal.aborted) break;
      const found = await ctx.queryBus.queryLinks({
        recordId,
        direction: 'both',
        scopeCarnetId: ctx.carnetId,
      });
      for (const link of found) linksMap.set(link.id, link);
    }
    currentLinks = Array.from(linksMap.values());
  };

  const removeResolvedRecordIds = (removedIds: ReadonlySet<UUIDv7>): void => {
    for (const id of removedIds) recordsById.delete(id);
    currentRecords = currentRecords.filter((r) => !removedIds.has(r.id));
    duplicates = duplicates.filter(
      (d) => !removedIds.has(d.recordIdA) && !removedIds.has(d.recordIdB)
    );
  };

  const isPrioritiesActive = (): boolean => {
    if (typeof ctx.prioritiesEnabled === 'boolean') return ctx.prioritiesEnabled;
    const mods = Array.isArray(ctx.enabledModules)
      ? ctx.enabledModules
      : Array.isArray(currentSpace.payload?.enabledModules)
        ? (currentSpace.payload.enabledModules as readonly unknown[])
        : [];
    return mods.some((m) => typeof m === 'string' && (m === 'priorites' || m.startsWith('priorites:')));
  };

  const render = (analyzing: boolean): void => {
    if (abortController.signal.aborted) return;
    session.cleanupPanel();
    session.cleanupPanel = renderDedupComparePanel(container, {
      duplicates,
      recordsById,
      readOnly: ctx.readOnly,
      isVaultScoped,
      includeDismissed,
      dismissedCount: duplicates.filter((d) => d.dismissed === true).length,
      prioritiesEnabled: isPrioritiesActive(),
      fieldLabels: ctx.fieldLabels,
      analyzing,
      doc,
      i18n: i18nSvc,
      signal: abortController.signal,
      callbacks: {
        onToggleIncludeDismissed: (next) => {
          includeDismissed = next;
          render(false);
        },
        onPairAction: async (pair, action) => {
          if (ctx.readOnly || !ctx.commandBus) return false;
          const recA = recordsById.get(pair.recordIdA);
          const recB = recordsById.get(pair.recordIdB);
          if (!recA || !recB) return false;
          let res: CommandExecutionResult;
          if (action === 'keep_both') {
            res = await keepBothDuplicatePair(ctx.commandBus, currentSpace, recA.id, recB.id);
            if (res.ok) {
              currentSpace = buildSpaceWithDismissedPair(currentSpace, recA.id, recB.id).space;
              const key = buildDuplicatePairKey(recA.id, recB.id);
              duplicates = duplicates.map((d) =>
                buildDuplicatePairKey(d.recordIdA, d.recordIdB) === key ? { ...d, dismissed: true } : d
              );
              render(false);
            }
          } else if (action === 'keep_a' || action === 'keep_b') {
            const dropRec = action === 'keep_a' ? recB : recA;
            const childCount = countActiveDescendants(dropRec.id, currentRecords);
            let confirmedCascade = false;
            if (childCount > 0 && ctx.onConfirmCascadeChildren) {
              confirmedCascade = await ctx.onConfirmCascadeChildren(dropRec, childCount);
              if (!confirmedCascade) {
                const blocked: CommandExecutionResult = {
                  ok: false,
                  code: 'VALIDATION_ERROR',
                  whyKey: 'dedup.keep_one_children_why',
                  howToUnblockKey: 'dedup.keep_one_children_how',
                };
                ctx.onActionComplete?.(blocked, action);
                return { ok: false, statusKey: blocked.whyKey };
              }
            }
            res = await keepOnlyOneDuplicate(ctx.commandBus, ctx.carnetId, dropRec.id, {
              allRecords: currentRecords,
              confirmCascadeChildren: confirmedCascade,
            });
            if (res.ok) {
              removeResolvedRecordIds(new Set([dropRec.id]));
              render(false);
            } else if (res.whyKey) {
              ctx.onActionComplete?.(res, action);
              return { ok: false, statusKey: res.whyKey };
            }
          } else if (action === 'merge_a') {
            await loadLinksForRecordIds([recA.id, recB.id]);
            res = await mergeDuplicatePair(ctx.commandBus, {
              carnetId: ctx.carnetId,
              survivor: recA,
              absorbed: recB,
              allRecords: currentRecords,
              allLinks: currentLinks,
            });
            if (res.ok) {
              const nextSurv = computeMergedSurvivorLocal(recA, recB, recordsById);
              recordsById.set(recA.id, nextSurv);
              currentRecords = currentRecords.map((r) => (r.id === recA.id ? nextSurv : r));
              removeResolvedRecordIds(new Set([recB.id]));
              render(false);
            }
          } else {
            await loadLinksForRecordIds([recA.id, recB.id]);
            res = await linkDuplicatePair(ctx.commandBus, ctx.carnetId, recA.id, recB.id, currentLinks);
          }
          ctx.onActionComplete?.(res, action);
          return res.ok;
        },
        onBatchMerge: async (pairs) => {
          if (ctx.readOnly || !ctx.commandBus || pairs.length === 0) return false;
          const involvedIds = Array.from(
            new Set(pairs.flatMap((p) => [p.recordIdA, p.recordIdB]))
          );
          await loadLinksForRecordIds(involvedIds);
          const batchRes = await mergeDuplicatePairsBatch(ctx.commandBus, {
            carnetId: ctx.carnetId,
            pairs,
            allRecords: currentRecords,
            allLinks: currentLinks,
          });
          if (batchRes.result.ok && batchRes.absorbedIds.length > 0) {
            for (const [id, nextRec] of batchRes.updatedSurvivors.entries()) {
              recordsById.set(id, nextRec);
            }
            currentRecords = currentRecords.map((r) => batchRes.updatedSurvivors.get(r.id) ?? r);
            removeResolvedRecordIds(new Set(batchRes.absorbedIds));
            render(false);
          }
          ctx.onActionComplete?.(batchRes.result, 'batch_merge');
          return batchRes.result.ok;
        },
      },
    });
  };

  render(true);
  try {
    duplicates = await runAnalysis(ctx, currentRecords, dismissedPairs, abortController.signal);
    if (abortController.signal.aborted) return;
    if (ctx.links === undefined && duplicates.length > 0) {
      const candidateIds = Array.from(
        new Set(duplicates.flatMap((d) => [d.recordIdA, d.recordIdB]))
      );
      await loadLinksForRecordIds(candidateIds);
      if (abortController.signal.aborted) return;
    }
    ctx.onAnalysisComplete?.(duplicates);
    render(false);
  } catch {
    if (!abortController.signal.aborted) {
      duplicates = [];
      render(false);
    }
  }
}

/** Définition canonique de la 9ᵉ brique transverse `alwaysActive` (`deduplication`). */
export const deduplicationBriquePlugin: DeduplicationBriquePlugin = {
  id: 'deduplication',
  briqueId: 'deduplication',
  labelKey: 'brique.deduplication.label',
  descriptionKey: 'dedup.panel_title',
  iconId: '18B',
  alwaysActive: true,
  allowMultipleInstances: false,
  mount: mountDedup,
  unmount: unmountDedup,
  findNearDuplicateCandidates,
  renderNearDuplicateCallout,
  detecterUsageDansDonnees(
    _records: readonly CanonicalRecord[],
    space: CanonicalSpace
  ): BriqueUsageReport | null {
    const count = readDismissedPairs(space).length;
    return count > 0
      ? {
          briqueId: 'deduplication',
          affectedRecordsCount: 0,
          labelsCount: count,
          summaryKey: 'brique.deduplication.label',
        }
      : null;
  },
  preparerDestinationAvantTransfert(): BriqueTransferPreparationResult {
    return { nextSpacePatch: {}, addedReferenceCount: 0 };
  },
  async purgeZeroTrace(_carnetId: UUIDv7): Promise<void> {
    // Brique `alwaysActive` : no-op strict Fail-Closed (aucune suppression de données).
  },
};

export default deduplicationBriquePlugin;
