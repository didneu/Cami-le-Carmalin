/**
 * @file src/renderer/rendererWorkspaceCycleHelpers.ts
 * @description Helpers purs et constructeurs de callbacks Vue Liste / Modale 6 gabarits /
 *   double confirmation de purge Corbeille (`P0.6`, `P1.3`, scission préventive `2A` de
 *   `rendererWorkspaceCycle.ts`). Zéro import de `views`, `briques`, `templates`.
 */

import type { PriorityCode, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import { openConfirmDialog } from '../ui-kit/confirmDialog.ts';
import type { ElementEditorCapacityNotice } from '../ui-kit/elementEditorModal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { ViewFiltersState } from '../ui-kit/viewFiltersAndZoomPanel.ts';
import type { CarnetViewHostController, CarnetViewLiveData } from './carnetViewHost.ts';
import {
  createBlankCanonicalRecord,
  extractCarnetCatalogs,
  extractEnabledModules,
  isPlainRecord,
  readNonEmptyStr,
} from './rendererHelpers.ts';

const DEFAULT_DAILY_MAX_ITEMS = 8;

/** Collecte récursivement tous les identifiants descendants d'un élément WBS (anti-cycle). */
export function collectDescendantIds(
  records: readonly CanonicalRecord[],
  rootId: string
): string[] {
  const descendants: string[] = [];
  const queue: string[] = [rootId];
  const visited = new Set<string>(queue);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const candidate of records) {
      if (candidate.parentId === cur && !visited.has(candidate.id)) {
        visited.add(candidate.id);
        descendants.push(candidate.id);
        queue.push(candidate.id);
      }
    }
  }
  return descendants;
}

/** Construit un évaluateur calme de capacité journalière (si `planification-capacite` active). */
export function buildCapacityEvaluator(
  space: CanonicalSpace,
  records: readonly CanonicalRecord[],
  i18nSvc: I18nContract,
  excludeRecordId?: string
): ((dateLocal: string | null) => ElementEditorCapacityNotice | null) | undefined {
  const enabledModules = extractEnabledModules(space);
  const hasCapacity = enabledModules.some(
    (m) => m === 'planification-capacite' || m.startsWith('planification-capacite:')
  );
  if (!hasCapacity) return undefined;

  const rawCfg = isPlainRecord(space.payload?.['planification-capacite'])
    ? space.payload['planification-capacite']
    : null;
  const maxItems = (
    rawCfg && typeof rawCfg.maxItemsPerDay === 'number' && rawCfg.maxItemsPerDay > 0
      ? Math.floor(rawCfg.maxItemsPerDay)
      : DEFAULT_DAILY_MAX_ITEMS
  );

  return (dateLocal: string | null): ElementEditorCapacityNotice | null => {
    if (!dateLocal || dateLocal.trim().length < 10) return null;
    const dayIso = dateLocal.trim().slice(0, 10);
    let count = 1;
    for (const rec of records) {
      if (rec.id === excludeRecordId) continue;
      if (rec.trashedAtMs !== null || rec.deletedAt !== null) continue;
      if (rec.statusCode === 'termine' || rec.statusCode === 'archivable' || rec.statusCode === 'supprime') {
        continue;
      }
      const anchor = rec.startLocal ?? rec.dueLocal;
      if (anchor && anchor.slice(0, 10) === dayIso) {
        count += 1;
      }
    }
    if (count > maxItems) {
      return {
        level: 'warn',
        message: i18nSvc.t('capacity.callout_over_title', {
          date: dayIso,
          count,
          max: maxItems,
        }),
      };
    }
    return {
      level: 'info',
      message: i18nSvc.t('capacity.callout_load_title', {
        date: dayIso,
        count,
        max: maxItems,
      }),
    };
  };
}

export interface BuildListViewDataParams {
  readonly doc: Document;
  readonly win?: Window;
  readonly activeSpace: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly readOnly: boolean;
  readonly items: readonly CanonicalRecord[];
  readonly totalInCarnet: number;
  readonly includeTrashed: boolean;
  readonly hasFilters: boolean;
  readonly hiddenByDefaultsCount: number;
  readonly filters: ViewFiltersState;
  readonly viewHost: CarnetViewHostController;
  readonly commandBus: CommandBus;
  readonly uiActionBus: UiActionBus;
  readonly userContext: UserContext;
  readonly i18nSvc: I18nContract;
  readonly stack: NavigationOverlayStack;
  readonly nowFn: () => number;
  readonly isDisposed: () => boolean;
  readonly getActionBar: () => FixedContextActionBarController | null;
  readonly syncSnapshot: (space: CanonicalSpace) => void;
  readonly applyFiltersFromPanel: (next: ViewFiltersState) => void;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
  readonly onRequestRefresh: () => Promise<void>;
}

/** Détection légère `SpeechRecognition` (`0` octet de logique vocale au boot). */
function hasSpeechRecognition(win?: Window): boolean {
  const target = (win ?? (typeof window !== 'undefined' ? window : undefined)) as
    | { readonly SpeechRecognition?: unknown; readonly webkitSpeechRecognition?: unknown }
    | undefined;
  return (
    typeof target?.SpeechRecognition === 'function' ||
    typeof target?.webkitSpeechRecognition === 'function'
  );
}

/** Construit les données et callbacks de `ViewPlugin` Liste (`P0.6`, `P1.3`, `4.1e`). */
export function buildListViewDataPayload(p: BuildListViewDataParams): CarnetViewLiveData {
  const catalogs = extractCarnetCatalogs(p.activeSpace, p.i18nSvc);
  const defaultPrio = readNonEmptyStr(p.activeSpace.payload?.defaultPriority, 'normale');
  const supportsVoiceInput = !p.readOnly && !p.includeTrashed && hasSpeechRecognition(p.win);

  const createQuickRecord = async (title: string, statusCode: SystemStatusCode): Promise<boolean> => {
    const cleanTitle = title.trim();
    if (cleanTitle.length === 0) return false;
    const ts = p.nowFn();
    const rec = createBlankCanonicalRecord({
      ownerCarnetId: p.activeSpace.id,
      tableId: p.activeTableId,
      title: cleanTitle,
      statusCode,
      priorityCode: defaultPrio as PriorityCode,
      actorId: p.userContext.getActiveUser()?.userId ?? null,
      timestampMs: ts,
    });
    const out = await p.runInternalDispatch(() => p.commandBus.dispatch({
      kind: 'record.create',
      targetCarnetId: p.activeSpace.id,
      record: rec,
    }));
    if (!out.ok) {
      p.pushBlockedResult(out);
      return false;
    }
    p.pushUndoToast('workspace.element_created');
    void p.onRequestRefresh();
    return true;
  };

  return {
    records: p.items,
    totalInCarnet: p.totalInCarnet,
    includeTrashed: p.includeTrashed,
    hasActiveFilters: p.hasFilters,
    hiddenByDefaultsCount: p.hiddenByDefaultsCount,
    supportsVoiceInput,
    customFields: catalogs.customFields,
    categoryLabels: catalogs.categoryLabels,
    statusLabels: catalogs.statusLabels,
    priorityLabels: catalogs.priorityLabels,
    nowMs: p.nowFn(),
    onQuickCreate: (title: string, statusCode: SystemStatusCode) => {
      void createQuickRecord(title, statusCode);
    },
    onVoiceInputRequest: (signal?: AbortSignal) => {
      if (p.readOnly || p.includeTrashed || p.isDisposed() || signal?.aborted) return;
      const triggerEl = p.doc.querySelector?.('[data-list-voice-create="true"]') as HTMLElement | null;
      void import('./quickVoiceCreate.ts')
        .then(({ startQuickVoiceCreate }) => {
          if (p.isDisposed() || signal?.aborted) return;
          return startQuickVoiceCreate({
            win: p.win,
            doc: p.doc,
            stack: p.stack,
            i18nService: p.i18nSvc,
            signal,
            triggerEl,
            onCreateNouveau: (title: string) => createQuickRecord(title, 'nouveau'),
          });
        })
        .catch(() => {
          /* ignore lazy voice chunk load abort */
        });
    },
    onOpenRecord: (recordId: UUIDv7) => {
      const target = p.items.find((r) => r.id === recordId);
      if (!target) return;
      p.getActionBar()?.activateRecord(target.id, target.title);
      p.syncSnapshot(p.activeSpace);
      p.viewHost.openEditorModal({
        doc: p.doc,
        mode: 'edit',
        space: p.activeSpace,
        activeTableId: p.activeTableId,
        record: target,
        readOnly: p.readOnly,
        customFields: catalogs.customFields,
        categoryOptions: catalogs.categoryOptions,
        parentCandidates: p.items.map((r) => ({ id: r.id, title: r.title })),
        descendantIds: collectDescendantIds(p.items, target.id),
        onEvaluateCapacity: buildCapacityEvaluator(p.activeSpace, p.items, p.i18nSvc, target.id),
      });
    },
    onReorderRecord: (recordId: UUIDv7, nextRankKey: string) => {
      void p.runInternalDispatch(() => p.commandBus.dispatch({
        kind: 'record.update',
        targetCarnetId: p.activeSpace.id,
        recordId,
        patch: { rankKey: nextRankKey, updatedAtMs: p.nowFn() },
      })).then((out) => {
        if (!out.ok) p.pushBlockedResult(out);
        else void p.onRequestRefresh();
      });
    },
    onRestoreRecord: (recordId: UUIDv7) => {
      void p.runInternalDispatch(() => p.commandBus.dispatch({
        kind: 'record.restore',
        targetCarnetId: p.activeSpace.id,
        recordIds: [recordId],
      })).then((out) => {
        if (!out.ok) p.pushBlockedResult(out);
        else void p.onRequestRefresh();
      });
    },
    onPurgeRecord: (recordId: UUIDv7) => {
      const target = p.items.find((r) => r.id === recordId);
      const targetTitle = target?.title ?? '';
      void openConfirmDialog({
        title: p.i18nSvc.t('workspace.purge_confirm_title'),
        message: p.i18nSvc.t('workspace.purge_confirm_msg', { title: targetTitle }),
        step2Message: p.i18nSvc.t('workspace.purge_confirm_step2'),
        destructive: true,
        doubleConfirm: true,
        doc: p.doc,
        stack: p.stack,
      }).then((confirmed) => {
        if (!confirmed || p.isDisposed()) return;
        return p.runInternalDispatch(() => p.commandBus.dispatch({
          kind: 'record.purge',
          targetCarnetId: p.activeSpace.id,
          recordIds: [recordId],
          confirmedDoubleCheck: true,
        })).then((out) => {
          if (!out.ok) p.pushBlockedResult(out);
          else void p.onRequestRefresh();
        });
      });
    },
    onResetFilters: () => {
      void p.uiActionBus.dispatchUiAction({ kind: 'reset_filters' });
    },
    onShowHiddenDefaults: () => {
      p.applyFiltersFromPanel({ ...p.filters, showCompleted: true, showArchivable: true });
      void p.onRequestRefresh();
    },
    onBackToCarnet: () => {
      void p.uiActionBus.dispatchUiAction({ kind: 'apply_filters', includeTrashed: false });
    },
  };
}
