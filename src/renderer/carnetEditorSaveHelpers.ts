/**
 * @file src/renderer/carnetEditorSaveHelpers.ts
 * @description Helpers de création de brouillon, sauvegarde, routage récurrence (`Q9`/`C3-3`),
 *   décalage proportionnel des dates descendants (`C1-6`) et suppression cascade WBS (`C1-7`)
 *   extraits de `carnetEditorAndNotice.ts` (`C6-3` <= 20 Ko).
 */

import type {
  JsonObject,
  PriorityCode,
  RecurrenceIdempotencyKey,
  SystemStatusCode,
  TimeMode,
} from '../contracts/core.ts';
import type { AppCommand } from '../contracts/commands.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../contracts/workerQueries.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { localIsoToUtcMs } from '../compute/dateTimeMath.ts';
import {
  normalizePrimaryDateField,
  parseCustomAnchorFieldKey,
  readRecordPrimaryDateIso,
} from '../compute/primaryDateMath.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { mkEl } from '../ui-kit/domUtils.ts';
import {
  hasDraftActiveRecurrence,
  hasEditorModule,
  resolveDraftPrimaryDateIso,
} from '../ui-kit/elementEditorTypes.ts';
import type { ElementEditorDraft } from '../ui-kit/elementEditorModal.ts';
import { createModal } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { draftToFacets } from './carnetEditorDraftHelpers.ts';
import type { CarnetEditorOpenParams, EditorAndNoticeDeps } from './carnetEditorToolsHelpers.ts';
import {
  createBlankCanonicalRecord,
  extractEnabledModules,
  formatLocalDateIso,
  isPlainRecord,
  readNonEmptyStr,
} from './rendererHelpers.ts';

export interface CreateEmptyDraftOptions {
  readonly nowMs?: number;
  readonly parentRecord?: CanonicalRecord | null;
  readonly inheritedCategoryIdsByFacet?: Readonly<Record<string, readonly string[]>>;
  readonly prefillPrimaryDateOnCreate?: boolean;
}

function resolveDefaultTimeMode(space: CanonicalSpace): TimeMode {
  const raw = space.payload?.defaultTimeMode;
  if (raw === 'none' || raw === 'date_only' || raw === 'floating' || raw === 'zoned') {
    return raw;
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return 'floating';
  }
  return 'none';
}

function hasTimeComponent(raw: string | null | undefined): boolean {
  return typeof raw === 'string' && /[T ]\d{2}:\d{2}/.test(raw.trim());
}

function toYmdOnly(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  return match ? match[1] : null;
}

function diffCalendarDays(oldYmd: string, newYmd: string): number {
  const [oy, om, od] = oldYmd.split('-').map(Number);
  const [ny, nm, nd] = newYmd.split('-').map(Number);
  if (!Number.isFinite(oy) || !Number.isFinite(ny)) return 0;
  const oldMs = Date.UTC(oy, (om || 1) - 1, od || 1);
  const newMs = Date.UTC(ny, (nm || 1) - 1, nd || 1);
  return Math.round((newMs - oldMs) / 86_400_000);
}

function isRecordActiveRecurringMaster(record: CanonicalRecord): boolean {
  if (record.recurrenceOriginKey !== null) return false;
  const rec = record.facets?.recurrences;
  if (!isPlainRecord(rec)) return false;
  if (rec.enabled === false || rec.isException === true) return false;
  const unit = typeof rec.unit === 'string' ? rec.unit.trim().toLowerCase() : '';
  return unit.length > 0 && unit !== 'aucune' && unit !== 'none';
}

function collectInheritedCategories(
  space: CanonicalSpace,
  enabledModules: readonly string[],
  opts?: CreateEmptyDraftOptions
): { readonly facets: Record<string, JsonObject>; readonly singleCategoryIds?: string[] } {
  const catKeys = enabledModules.filter((m) => m === 'categories' || m.startsWith('categories:'));
  if (catKeys.length === 0) return { facets: {} };
  const facets: Record<string, JsonObject> = {};
  for (const key of catKeys) {
    let ids: string[] = [];
    const parentEntry = opts?.parentRecord?.facets?.[key];
    if (isPlainRecord(parentEntry)) {
      const raw = Array.isArray(parentEntry.categoryIds)
        ? parentEntry.categoryIds
        : (Array.isArray(parentEntry.ids) ? parentEntry.ids : []);
      ids = raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    }
    if (ids.length === 0 && opts?.inheritedCategoryIdsByFacet?.[key]) {
      ids = opts.inheritedCategoryIdsByFacet[key].filter(
        (v): v is string => typeof v === 'string' && v.trim().length > 0
      );
    }
    if (ids.length > 0) {
      facets[key] = { categoryIds: [...ids] };
    }
  }
  const singleIds =
    catKeys.length === 1 && isPlainRecord(facets[catKeys[0]]) && Array.isArray(facets[catKeys[0]].categoryIds)
      ? (facets[catKeys[0]].categoryIds as string[])
      : undefined;
  return { facets, ...(singleIds ? { singleCategoryIds: [...singleIds] } : {}) };
}

/** Construit le brouillon initial de création (`Q10` pré-remplissage date, héritage catégorie, Zéro Trace `C3-11`). */
export function createEmptyEditorDraft(
  space: CanonicalSpace,
  opts?: CreateEmptyDraftOptions
): ElementEditorDraft {
  const enabledModules = extractEnabledModules(space);
  const hasPriorites = hasEditorModule(enabledModules, 'priorites');
  const primaryDateField = normalizePrimaryDateField(space.payload?.primaryDateField);
  const shouldPrefillDate =
    opts?.prefillPrimaryDateOnCreate ?? (space.payload?.prefillPrimaryDateOnCreate === true);

  let timeMode = resolveDefaultTimeMode(space);
  let startLocal: string | null = null;
  let endLocal: string | null = null;
  let dueLocal: string | null = null;
  const customFieldValues: Record<string, string> = {};
  const { facets, singleCategoryIds } = collectInheritedCategories(space, enabledModules, opts);

  if (shouldPrefillDate) {
    const parentIso = opts?.parentRecord
      ? readRecordPrimaryDateIso(opts.parentRecord, primaryDateField)
      : null;
    const prefillDate = toYmdOnly(parentIso) ?? formatLocalDateIso(opts?.nowMs ?? Date.now());
    const customKey = parseCustomAnchorFieldKey(primaryDateField);
    if (customKey) {
      customFieldValues[customKey] = prefillDate;
      facets.custom = { ...(isPlainRecord(facets.custom) ? facets.custom : {}), [customKey]: prefillDate };
    } else if (primaryDateField === 'due') {
      dueLocal = prefillDate;
    } else if (primaryDateField === 'end') {
      endLocal = prefillDate;
      if (timeMode === 'none') timeMode = 'date_only';
    } else {
      startLocal = prefillDate;
      if (timeMode === 'none') timeMode = 'date_only';
    }
  }

  return {
    title: '',
    statusCode: readNonEmptyStr(space.payload?.defaultStatus, 'active') as SystemStatusCode,
    priorityCode: hasPriorites
      ? (readNonEmptyStr(space.payload?.defaultPriority, 'normale') as PriorityCode)
      : null,
    timeMode,
    startLocal,
    endLocal,
    startTz: null,
    endTz: null,
    dueLocal,
    reminders: [],
    parentId: opts?.parentRecord?.id ?? null,
    ...(singleCategoryIds ? { categoryIds: singleCategoryIds } : {}),
    ...(Object.keys(customFieldValues).length > 0 ? { customFieldValues } : {}),
    facets,
  };
}

export function computeDraftUtcTimestamps(draft: ElementEditorDraft): {
  readonly startUtcMs: number | null;
  readonly endUtcMs: number | null;
  readonly dueUtcMs: number | null;
} {
  const dueTz = draft.timeMode === 'zoned' ? (draft.endTz ?? draft.startTz) : null;
  const dueUtcMs = draft.dueLocal ? localIsoToUtcMs(draft.dueLocal, dueTz, '23:59:59') : null;
  if (draft.timeMode === 'none') {
    return { startUtcMs: null, endUtcMs: null, dueUtcMs };
  }
  if (draft.timeMode === 'date_only') {
    return {
      startUtcMs: draft.startLocal ? localIsoToUtcMs(draft.startLocal, null, '00:00:00') : null,
      endUtcMs: draft.endLocal ? localIsoToUtcMs(draft.endLocal, null, '23:59:59') : null,
      dueUtcMs,
    };
  }
  if (draft.timeMode === 'zoned') {
    return {
      startUtcMs: draft.startLocal ? localIsoToUtcMs(draft.startLocal, draft.startTz) : null,
      endUtcMs: draft.endLocal ? localIsoToUtcMs(draft.endLocal, draft.endTz) : null,
      dueUtcMs,
    };
  }
  return {
    startUtcMs: draft.startLocal ? localIsoToUtcMs(draft.startLocal, null) : null,
    endUtcMs: draft.endLocal ? localIsoToUtcMs(draft.endLocal, null) : null,
    dueUtcMs,
  };
}

function openWbsChoiceModal<TChoice extends string>(opts: {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly title: string;
  readonly message: string;
  readonly dataAttr: string;
  readonly primaryLabel: string;
  readonly primaryVariant: 'primary' | 'danger';
  readonly primaryChoice: TChoice;
  readonly secondaryLabel: string;
  readonly secondaryChoice: TChoice;
}): Promise<TChoice> {
  return new Promise<TChoice>((resolve) => {
    let settled = false;
    const buttons: ButtonController[] = [];
    const finish = (choice: TChoice): void => {
      if (settled) return;
      settled = true;
      for (const b of buttons) b.unmount();
      resolve(choice);
    };
    const content = mkEl(opts.doc, 'div', 'cami-confirm-body');
    content.appendChild(mkEl(opts.doc, 'p', 'cami-confirm-message', opts.message));
    const footer = mkEl(opts.doc, 'div', 'cami-confirm-actions');
    const modal = createModal({
      title: opts.title,
      content,
      footer,
      stack: opts.stack,
      doc: opts.doc,
      onClose: () => finish(opts.secondaryChoice),
    });
    const closeWith = (choice: TChoice): void => {
      finish(choice);
      void modal.close('programmatic');
    };
    const primaryBtn = createButton({
      label: opts.primaryLabel,
      variant: opts.primaryVariant,
      doc: opts.doc,
      onClick: () => closeWith(opts.primaryChoice),
    });
    primaryBtn.element.setAttribute(opts.dataAttr, opts.primaryChoice);
    primaryBtn.mount(footer);
    buttons.push(primaryBtn);

    const secondaryBtn = createButton({
      label: opts.secondaryLabel,
      variant: 'ghost',
      doc: opts.doc,
      onClick: () => closeWith(opts.secondaryChoice),
    });
    secondaryBtn.element.setAttribute(opts.dataAttr, opts.secondaryChoice);
    secondaryBtn.mount(footer);
    buttons.push(secondaryBtn);
    modal.open();
  });
}

export function openWbsDateShiftModal(params: {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly parentTitle: string;
  readonly deltaDays: number;
  readonly descendantCount: number;
}): Promise<'branch' | 'parent_only'> {
  const signedDelta = params.deltaDays > 0 ? `+${params.deltaDays}` : String(params.deltaDays);
  return openWbsChoiceModal<'branch' | 'parent_only'>({
    doc: params.doc,
    stack: params.stack,
    title: params.i18nSvc.t('editor.wbs_date_shift_title'),
    message: params.i18nSvc.t('editor.wbs_date_shift_msg', {
      title: params.parentTitle,
      delta: signedDelta,
      count: params.descendantCount,
    }),
    dataAttr: 'data-wbs-shift-choice',
    primaryLabel: params.i18nSvc.t('editor.wbs_date_shift_apply'),
    primaryVariant: 'primary',
    primaryChoice: 'branch',
    secondaryLabel: params.i18nSvc.t('editor.wbs_date_shift_parent_only'),
    secondaryChoice: 'parent_only',
  });
}

export function openWbsTrashCascadeModal(params: {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly parentTitle: string;
  readonly activeChildrenCount: number;
}): Promise<'branch' | 'cancel'> {
  return openWbsChoiceModal<'branch' | 'cancel'>({
    doc: params.doc,
    stack: params.stack,
    title: params.i18nSvc.t('editor.wbs_trash_title'),
    message: params.i18nSvc.t('editor.wbs_trash_msg', {
      title: params.parentTitle,
      count: params.activeChildrenCount,
    }),
    dataAttr: 'data-wbs-trash-choice',
    primaryLabel: params.i18nSvc.t('editor.wbs_trash_branch', { count: params.activeChildrenCount }),
    primaryVariant: 'danger',
    primaryChoice: 'branch',
    secondaryLabel: params.i18nSvc.t('action.cancel'),
    secondaryChoice: 'cancel',
  });
}

/** Enregistre un brouillon d'éditeur avec Zéro Trace (`C3-11`), `Q9` (`Taratata`), routage récurrence (`C3-3`) et décalage WBS (`C1-6`). */
export async function saveCarnetEditorDraft(
  deps: EditorAndNoticeDeps,
  params: CarnetEditorOpenParams,
  draft: ElementEditorDraft
): Promise<void> {
  const ts = deps.nowFn();
  const actorId = deps.userContext.getActiveUser()?.userId ?? null;
  const enabledModules = extractEnabledModules(params.space);
  const hasPriorites = hasEditorModule(enabledModules, 'priorites');
  const hasRecurrences = hasEditorModule(enabledModules, 'recurrences');
  const primaryDateField: RecurrenceAnchorKey = normalizePrimaryDateField(
    params.space.payload?.primaryDateField
  );
  const facets = draftToFacets(draft, enabledModules);
  const safePriorityCode: PriorityCode | null = hasPriorites ? draft.priorityCode : null;

  const hasStartOrEnd = Boolean(draft.startLocal?.trim() || draft.endLocal?.trim());
  const effectiveTimeMode: TimeMode =
    draft.timeMode === 'none' && hasStartOrEnd
      ? (hasTimeComponent(draft.startLocal) || hasTimeComponent(draft.endLocal) ? 'floating' : 'date_only')
      : draft.timeMode;
  const effectiveDraft = effectiveTimeMode === draft.timeMode
    ? draft
    : { ...draft, timeMode: effectiveTimeMode };
  const { startUtcMs, endUtcMs, dueUtcMs } = computeDraftUtcTimestamps(effectiveDraft);
  const startLocal = effectiveTimeMode === 'none' ? null : effectiveDraft.startLocal;
  const endLocal = effectiveTimeMode === 'none' ? null : effectiveDraft.endLocal;
  const startTz = effectiveTimeMode === 'zoned' ? effectiveDraft.startTz : null;
  const endTz = effectiveTimeMode === 'zoned' ? effectiveDraft.endTz : null;

  const openStatuses = new Set(['active', 'nouveau', 'en_attente', 'bloque', 'reporte']);

  let shiftDeltaDays = 0;
  let shouldShiftBranch = false;
  if (
    params.mode === 'edit' &&
    params.record &&
    params.descendantIds &&
    params.descendantIds.length > 0
  ) {
    const oldYmd = toYmdOnly(readRecordPrimaryDateIso(params.record, primaryDateField));
    const newYmd = toYmdOnly(resolveDraftPrimaryDateIso(effectiveDraft, primaryDateField));
    if (oldYmd && newYmd && oldYmd !== newYmd) {
      shiftDeltaDays = diffCalendarDays(oldYmd, newYmd);
      if (shiftDeltaDays !== 0) {
        const choice = await openWbsDateShiftModal({
          doc: params.doc,
          stack: deps.stack,
          i18nSvc: deps.i18nSvc,
          parentTitle: draft.title || params.record.title,
          deltaDays: shiftDeltaDays,
          descendantCount: params.descendantIds.length,
        });
        shouldShiftBranch = choice === 'branch';
      }
    }
  }

  const res = await deps.runInternalDispatch(() => {
    if (params.mode === 'edit' && params.record) {
      const clearArchived =
        params.record.archivedAtMs !== null && openStatuses.has(draft.statusCode);
      const resetRecurrenceOrigin =
        hasRecurrences &&
        hasDraftActiveRecurrence({ ...draft, facets }) &&
        params.record.recurrenceOriginKey !== null;

      const closingRecurringMaster =
        hasRecurrences &&
        isRecordActiveRecurringMaster(params.record) &&
        params.record.statusCode !== 'termine' &&
        draft.statusCode === 'termine';

      const basePatch: Partial<CanonicalRecord> = {
        title: draft.title,
        statusCode: closingRecurringMaster ? params.record.statusCode : draft.statusCode,
        ...(clearArchived ? { archivedAtMs: null } : {}),
        ...(resetRecurrenceOrigin ? { recurrenceOriginKey: null } : {}),
        priorityCode: safePriorityCode,
        timeMode: effectiveTimeMode,
        startLocal,
        endLocal,
        startTz,
        endTz,
        startUtcMs,
        endUtcMs,
        dueLocal: draft.dueLocal,
        dueUtcMs,
        reminders: draft.reminders,
        parentId: draft.parentId,
        facets,
        updatedAtMs: ts,
      };

      const updateCmd: AppCommand = {
        kind: 'record.update',
        targetCarnetId: params.space.id,
        recordId: params.record.id,
        patch: basePatch,
      };

      if (closingRecurringMaster) {
        const anchorYmd =
          toYmdOnly(resolveDraftPrimaryDateIso(effectiveDraft, primaryDateField)) ??
          toYmdOnly(readRecordPrimaryDateIso(params.record, primaryDateField)) ??
          formatLocalDateIso(ts);
        const occKey: RecurrenceIdempotencyKey = {
          seriesId: params.record.id,
          originDate: anchorYmd,
          occIdx: 0,
        };
        const completeCmd: AppCommand = {
          kind: 'record.complete_recurrence',
          targetCarnetId: params.space.id,
          seriesRecordId: params.record.id,
          idempotencyKey: occKey,
          completedAtMs: ts,
        };
        return deps.commandBus.dispatchBatch({
          batchId: generateUuidV7(ts),
          carnetId: params.space.id,
          labelKey: 'workspace.occurrence_completed',
          commands: [updateCmd, completeCmd],
        });
      }

      if (shouldShiftBranch && shiftDeltaDays !== 0) {
        const shiftCmd: AppCommand = {
          kind: 'record.propagate_wbs',
          targetCarnetId: params.space.id,
          parentRecordId: params.record.id,
          scope: 'dates_shift',
          deltaDays: shiftDeltaDays,
        };
        return deps.commandBus.dispatchBatch({
          batchId: generateUuidV7(ts),
          carnetId: params.space.id,
          labelKey: 'editor.wbs_date_shift_apply',
          commands: [updateCmd, shiftCmd],
        });
      }

      return deps.commandBus.dispatch(updateCmd);
    }

    const base = createBlankCanonicalRecord({
      ownerCarnetId: params.space.id,
      tableId: params.activeTableId,
      title: draft.title,
      statusCode: draft.statusCode,
      priorityCode: safePriorityCode,
      actorId,
      timestampMs: ts,
      timeMode: effectiveTimeMode,
      parentId: draft.parentId,
      facets,
    });
    const rec: CanonicalRecord = {
      ...base,
      startLocal,
      endLocal,
      startTz,
      endTz,
      startUtcMs,
      endUtcMs,
      dueLocal: draft.dueLocal,
      dueUtcMs,
      reminders: draft.reminders,
    };
    return deps.commandBus.dispatch({ kind: 'record.create', targetCarnetId: params.space.id, record: rec });
  });

  if (!res.ok) {
    deps.onBlockedResult(res);
    throw new Error(res.code);
  }
  deps.onSavedToast(params.mode === 'create' ? 'workspace.element_created' : 'notify.saved');
  params.onSaved?.(draft.title, params.mode);
  await deps.onRequestRefresh();
}

/** Supprime un élément depuis l'éditeur avec modale cascade WBS si descendants actifs (`C1-7`). */
export async function deleteCarnetEditorRecord(
  deps: EditorAndNoticeDeps,
  params: CarnetEditorOpenParams
): Promise<boolean> {
  if (!params.record) return false;
  const activeDescendantCount = params.descendantIds?.length ?? 0;
  let cascadeActiveChildren = false;
  if (activeDescendantCount > 0) {
    const choice = await openWbsTrashCascadeModal({
      doc: params.doc,
      stack: deps.stack,
      i18nSvc: deps.i18nSvc,
      parentTitle: params.record.title,
      activeChildrenCount: activeDescendantCount,
    });
    if (choice === 'cancel') return false;
    cascadeActiveChildren = true;
  }
  const targetId = params.record.id;
  const res = await deps.runInternalDispatch(() => deps.commandBus.dispatch({
    kind: 'record.trash',
    targetCarnetId: params.space.id,
    recordIds: [targetId],
    ...(cascadeActiveChildren ? { cascadeActiveChildren: true } : {}),
  }));
  if (!res.ok) {
    deps.onBlockedResult(res);
    throw new Error(res.code);
  }
  deps.onSavedToast('workspace.element_trashed');
  params.onDeleted?.();
  await deps.onRequestRefresh();
  return true;
}
