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
  isPlainObject,
  keepBothDuplicatePair,
  keepOnlyOneDuplicate,
  linkDuplicatePair,
  mergeDuplicatePair,
  readDismissedPairs,
  type NearDuplicateCandidate,
} from './dedupMergeHelpers.ts';

export {
  buildMergeDuplicateBatch,
  findNearDuplicateCandidates,
  keepBothDuplicatePair,
  keepOnlyOneDuplicate,
  linkDuplicatePair,
  mergeDuplicatePair,
} from './dedupMergeHelpers.ts';
export type {
  DedupActionOptions,
  FindNearDuplicatesOptions,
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
  DedupCompareFieldRow,
  DedupComparePanelCallbacks,
  DedupComparePanelOptions,
  DedupPairAction,
} from './dedupComparePanel.ts';

export interface DeduplicationMountContext extends BriqueMountContext<HTMLElement> {
  readonly records?: readonly CanonicalRecord[];
  readonly links?: readonly CanonicalLink[];
  readonly computeWorkerClient?: Pick<ComputeWorkerClient, 'analyzeDeduplication'>;
  readonly lockedVaultScopes?: readonly string[];
  readonly includeDismissed?: boolean;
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

  const records = ctx.records ?? [];
  const links = ctx.links ?? [];
  const recordsById = new Map<UUIDv7, CanonicalRecord>(records.map((r) => [r.id, r]));
  const dismissedPairs = readDismissedPairs(ctx.space);
  const isVaultScoped = isSpaceVaultScoped(ctx.space, records);
  let includeDismissed = ctx.includeDismissed === true;
  let duplicates: readonly DuplicateAnalysisResult[] = [];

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
            res = await keepBothDuplicatePair(ctx.commandBus, ctx.space, recA.id, recB.id);
            if (res.ok) {
              const key = buildDuplicatePairKey(recA.id, recB.id);
              duplicates = duplicates.map((d) =>
                buildDuplicatePairKey(d.recordIdA, d.recordIdB) === key ? { ...d, dismissed: true } : d
              );
            }
          } else if (action === 'keep_a') {
            res = await keepOnlyOneDuplicate(ctx.commandBus, ctx.carnetId, recB.id);
          } else if (action === 'keep_b') {
            res = await keepOnlyOneDuplicate(ctx.commandBus, ctx.carnetId, recA.id);
          } else if (action === 'merge_a') {
            res = await mergeDuplicatePair(ctx.commandBus, {
              carnetId: ctx.carnetId,
              survivor: recA,
              absorbed: recB,
              allRecords: records,
              allLinks: links,
            });
          } else {
            res = await linkDuplicatePair(ctx.commandBus, ctx.carnetId, recA.id, recB.id, links);
          }
          ctx.onActionComplete?.(res, action);
          return res.ok;
        },
        onBatchMerge: async (pairs) => {
          if (ctx.readOnly || !ctx.commandBus || pairs.length === 0) return false;
          let allOk = true;
          for (const pair of pairs) {
            if (abortController.signal.aborted) break;
            const recA = recordsById.get(pair.recordIdA);
            const recB = recordsById.get(pair.recordIdB);
            if (!recA || !recB) continue;
            const res = await mergeDuplicatePair(ctx.commandBus, {
              carnetId: ctx.carnetId,
              survivor: recA,
              absorbed: recB,
              allRecords: records,
              allLinks: links,
            });
            ctx.onActionComplete?.(res, 'batch_merge');
            if (!res.ok) allOk = false;
          }
          return allOk;
        },
      },
    });
  };

  render(true);
  try {
    duplicates = await runAnalysis(ctx, records, dismissedPairs, abortController.signal);
    if (abortController.signal.aborted) return;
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
