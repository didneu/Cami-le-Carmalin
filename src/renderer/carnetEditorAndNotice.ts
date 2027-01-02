/**
 * @file src/renderer/carnetEditorAndNotice.ts
 * @description Modale d'édition d'élément 6 gabarits (`G.1`) et modale de 1ʳᵉ ouverture
 *   de notice Template (`F.1`) déléguées par `carnetViewHost.ts` (`<= 20 Ko`, `C6-3`).
 *   Monte réellement `priorites`/`durees`/`categories:*`/`recurrences` via `BriquePlugin`
 *   sans `delete nextFacets[...]` (Pass-Through) et unifie le cycle des brouillons (`Q11`).
 */

import type {
  CarnetToneId,
  JsonObject,
  PriorityCode,
} from '../contracts/core.ts';
import type { UserProfile } from '../contracts/extensibility.ts';
import type { BriquePlugin } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import { parseBriqueModuleKey } from '../compute/moduleKeyUtils.ts';
import { normalizePrimaryDateField } from '../compute/primaryDateMath.ts';
import { normalizeUserProfile } from '../kernel/userContext.ts';
import {
  createElementEditorModal,
  type ElementEditorDraft,
  type ElementEditorModalController,
} from '../ui-kit/elementEditorModal.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import {
  createElementEditorDraftSaver,
  doesDraftDifferFromRecord,
  extractCategoryInstanceLabels,
  isEditorDraftVaultScoped,
  recordToEditorDraft,
} from './carnetEditorDraftHelpers.ts';
import {
  createEmptyEditorDraft,
  deleteCarnetEditorRecord,
  saveCarnetEditorDraft,
  type CreateEmptyDraftOptions,
} from './carnetEditorSaveHelpers.ts';
import {
  buildDraftPluginRecord,
  buildDraftPreviewRecord,
  buildPassThroughClearedFacet,
  checkEditorNearDuplicates,
  mountEditorInteractiveEntities,
  readExactDraftAnchorIso,
  resolveMountInstanceArg,
  type BriqueLoaderFn,
  type CarnetEditorOpenParams,
  type EditorAndNoticeDeps,
  type EditorEntityPrefs,
} from './carnetEditorToolsHelpers.ts';
import {
  extractCarnetCatalogs,
  extractEnabledModules,
  readNonEmptyStr,
} from './rendererHelpers.ts';
import { openTemplateFirstOpenNoticeModal } from './templateNoticeModal.ts';
import { loadTemplateBlueprint } from './templateRegistry.ts';

export type {
  BriqueLoaderFn,
  CarnetEditorOpenParams,
  EditorAndNoticeDeps,
  EditorEntityPrefs,
} from './carnetEditorToolsHelpers.ts';
export {
  createEmptyEditorDraft,
  deleteCarnetEditorRecord,
  saveCarnetEditorDraft,
  type CreateEmptyDraftOptions,
} from './carnetEditorSaveHelpers.ts';

interface EditorFacetChangeEvent {
  readonly facetKey?: string;
  readonly briqueId?: string;
  readonly instanceId?: string | null;
  readonly priorityCode?: PriorityCode | null;
  readonly customPriorityId?: string | null;
  readonly plannedMinutes?: number | null;
  readonly actualMinutes?: number | null;
  readonly categoryIds?: readonly string[];
  readonly value?: JsonObject | null;
  readonly facet?: JsonObject | null;
}

export function openCarnetEditorModal(
  deps: EditorAndNoticeDeps,
  params: CarnetEditorOpenParams,
  onClosed: (ctrl: ElementEditorModalController) => void
): ElementEditorModalController {
  const enabledModules = extractEnabledModules(params.space);
  const activeSet = new Set(enabledModules.map((k) => parseBriqueModuleKey(k).briqueId));
  const catalogs = extractCarnetCatalogs(params.space, deps.i18nSvc);
  const categoryInstanceLabels = extractCategoryInstanceLabels(params.space);
  const initialDraft = params.mode === 'edit' && params.record
    ? recordToEditorDraft(params.record, enabledModules)
    : createEmptyEditorDraft(params.space, {
      nowMs: deps.nowFn(),
      parentRecord: params.parentRecord,
      inheritedCategoryIdsByFacet: params.inheritedCategoryIdsByFacet,
    });

  const shareHandler = params.onShare ?? deps.onShareRecords;
  const customFieldDefs = params.customFields ?? catalogs.customFields;
  const carnetPrimaryDateField = normalizePrimaryDateField(params.space.payload?.primaryDateField);
  const buildPreview = (draft: ElementEditorDraft): CanonicalRecord =>
    buildDraftPreviewRecord(
      {
        space: params.space,
        activeTableId: params.activeTableId,
        record: params.record,
        enabledModules,
        userContext: deps.userContext,
        nowFn: deps.nowFn,
      },
      draft
    );

  const draftSaver = !params.readOnly && deps.dataPort
    ? createElementEditorDraftSaver({
      dataPort: deps.dataPort,
      scope: {
        carnetId: params.space.id,
        recordId: params.mode === 'edit' ? (params.record?.id ?? null) : null,
        isVaultScoped: isEditorDraftVaultScoped(params.space, params.record),
      },
      nowFn: deps.nowFn,
    })
    : null;

  const restorableDraft =
    !params.readOnly &&
    params.restorableDraft &&
    doesDraftDifferFromRecord(params.restorableDraft, initialDraft)
      ? params.restorableDraft
      : null;

  let draftSavedOrDiscarded = false;
  let loadedRecurrencePlugin: BriquePlugin<HTMLElement> | null = null;
  let ctrlRef: ElementEditorModalController | null = null;

  const onPageHideFlush = (): void => {
    if (draftSaver && !draftSavedOrDiscarded) void draftSaver.flush();
  };
  const onVisibilityFlush = (): void => {
    if (params.doc.visibilityState !== 'hidden') return;
    if (draftSaver && !draftSavedOrDiscarded) void draftSaver.flush();
  };
  const winRef = params.doc.defaultView;
  if (draftSaver && winRef) {
    winRef.addEventListener('pagehide', onPageHideFlush);
    params.doc.addEventListener('visibilitychange', onVisibilityFlush);
  }
  const detachFlushListeners = (): void => {
    if (draftSaver && winRef) {
      winRef.removeEventListener('pagehide', onPageHideFlush);
      params.doc.removeEventListener('visibilitychange', onVisibilityFlush);
    }
  };

  const defaultDeleteHandler = params.mode === 'edit' && params.record && !params.readOnly
    ? async (): Promise<void> => {
      const deleted = await deleteCarnetEditorRecord(deps, params);
      if (deleted) {
        draftSavedOrDiscarded = true;
        await draftSaver?.clear();
        await ctrlRef?.close('programmatic');
      }
    }
    : undefined;

  const formatRecurrenceSummary = (draft: ElementEditorDraft): string | null => {
    if (!loadedRecurrencePlugin?.formatRecordSummary) return null;
    const raw = loadedRecurrencePlugin.formatRecordSummary({
      record: buildPreview(draft),
      space: params.space,
      enabledModules,
      carnetPrimaryDateField,
      nowMs: deps.nowFn(),
    });
    if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim();
    if (Array.isArray(raw) && raw.length > 0 && typeof raw[0]?.label === 'string') {
      return raw[0].label;
    }
    return null;
  };

  const singleCatInstance =
    enabledModules.filter((m) => m === 'categories' || m.startsWith('categories:')).length <= 1;

  const ctrl = createElementEditorModal({
    mode: params.mode,
    record: initialDraft,
    restorableDraft,
    carnetToneId: readNonEmptyStr(params.space.payload?.toneId, '1') as CarnetToneId,
    carnetName: params.space.name,
    enabledModules,
    carnetPrimaryDateField,
    readOnly: params.readOnly,
    statusOptions: catalogs.statusOptions,
    priorityOptions: catalogs.priorityOptions,
    customFields: customFieldDefs,
    parentCandidates: params.parentCandidates,
    descendantIds: params.descendantIds,
    categoryOptions: params.categoryOptions ?? catalogs.categoryOptions,
    categoryInstanceLabels,
    links: params.links,
    allowCascadeDelete: !params.onDelete && !params.readOnly,
    onEvaluateCapacity: params.onEvaluateCapacity,
    onFormatRecurrenceSummary: activeSet.has('recurrences') ? formatRecurrenceSummary : undefined,
    onOpenLinkedRecord: params.onOpenLinkedRecord,
    onShare: shareHandler && params.mode === 'edit'
      ? (draft) => shareHandler([buildPreview(draft)], params.space)
      : undefined,
    onCheckNearDuplicates: params.mode === 'create' && !params.readOnly
      ? (draft, slot) => checkEditorNearDuplicates(
        {
          doc: params.doc,
          space: params.space,
          queryBus: deps.queryBus,
          i18nSvc: deps.i18nSvc,
          isDisposed: deps.isDisposed,
          getBriqueLoader: deps.getBriqueLoader,
          buildPreviewRecord: buildPreview,
        },
        draft,
        slot
      )
      : undefined,
    onMountInteractiveEntities: (slot, draft, readOnly) => mountEditorInteractiveEntities(
      {
        doc: params.doc,
        mode: params.mode,
        space: params.space,
        record: params.record,
        enabledModules,
        customFieldDefs,
        commandBus: deps.commandBus,
        queryBus: deps.queryBus,
        progressBus: deps.progressBus,
        uiActionBus: deps.uiActionBus,
        i18nSvc: deps.i18nSvc,
        isDisposed: deps.isDisposed,
        getBriqueLoader: deps.getBriqueLoader,
        readEntityPreferences: deps.readEntityPreferences,
        buildPreviewRecord: buildPreview,
      },
      slot,
      draft,
      readOnly
    ),
    fieldRegistry: deps.fieldRegistry,
    doc: params.doc,
    stack: deps.stack,
    onDelete: params.onDelete ?? defaultDeleteHandler,
    onMountBriqueSection: (briqueKey, host, draft, onPatch, subscribeDatesChange) => {
      const parsed = parseBriqueModuleKey(briqueKey);
      if (!parsed.isValid || !activeSet.has(parsed.briqueId)) return undefined;
      const loader = deps.getBriqueLoader(parsed.briqueId);
      if (!loader) return undefined;
      const { facetKey, instanceId } = resolveMountInstanceArg(parsed, enabledModules);
      const abort = new AbortController();

      const extraCtx: Record<string, unknown> = {
        doc: params.doc,
        i18n: deps.i18nSvc,
        nowMs: deps.nowFn(),
        syncDraftOnInput: true,
        record: buildDraftPluginRecord(draft, params.record),
        ...(parsed.briqueId === 'recurrences'
          ? {
              carnetPrimaryDateField,
              customDateFields: customFieldDefs
                .filter((f) => f.type === 'date' || f.type === 'datetime')
                .map((f) => ({ fieldId: f.fieldId, label: f.customLabel || f.fieldId })),
              getExactAnchorDateIso: () => readExactDraftAnchorIso(draft, carnetPrimaryDateField),
              getAnchorDateIso: () => readExactDraftAnchorIso(draft, carnetPrimaryDateField),
              ...(subscribeDatesChange ? { subscribeDatesChange } : {}),
              ...(params.occurrenceKey ? { occurrenceKey: params.occurrenceKey } : {}),
            }
          : {}),
        onFacetChange: (change: EditorFacetChangeEvent) => {
          const nextFacets: Record<string, JsonObject> = { ...draft.facets };
          const key = change.facetKey ?? facetKey ?? change.briqueId;
          const nextVal = change.value !== undefined ? change.value : change.facet;
          if (key) {
            if (nextVal && Object.keys(nextVal).length > 0) {
              nextFacets[key] = nextVal;
            } else {
              nextFacets[key] = buildPassThroughClearedFacet(parsed.briqueId, draft.facets[key]);
            }
          }
          const patch: Partial<ElementEditorDraft> = { facets: nextFacets };
          if (parsed.briqueId === 'priorites') {
            if (change.priorityCode !== undefined) patch.priorityCode = change.priorityCode;
            if (change.customPriorityId !== undefined) patch.customPriorityId = change.customPriorityId;
          }
          if (parsed.briqueId === 'durees') {
            if (change.plannedMinutes !== undefined) patch.plannedMinutes = change.plannedMinutes;
            if (change.actualMinutes !== undefined) patch.actualMinutes = change.actualMinutes;
          }
          if (parsed.briqueId === 'categories' && singleCatInstance && Array.isArray(change.categoryIds)) {
            patch.categoryIds = [...change.categoryIds];
          }
          onPatch(patch);
          return true;
        },
      };

      const unsubscribeOccurrence =
        parsed.briqueId === 'recurrences' && params.occurrenceKey
          ? deps.commandBus.subscribe((ev) => {
              if (ev.type === 'dispatch' && ev.carnetId === params.space.id) {
                void deps.onRequestRefresh();
              }
            })
          : null;

      void deps.mountSingleBrique(
        loader,
        params.space,
        host,
        instanceId,
        params.readOnly,
        enabledModules,
        abort.signal,
        () => false,
        (bp) => {
          if (parsed.briqueId === 'recurrences') {
            loadedRecurrencePlugin = bp;
            ctrlRef?.syncRecurrenceSummary();
          }
        },
        extraCtx
      );

      return () => {
        unsubscribeOccurrence?.();
        abort.abort();
      };
    },
    onDraftChange: draftSaver
      ? (draft) => {
        if (!doesDraftDifferFromRecord(draft, initialDraft)) {
          void draftSaver.clear();
        } else {
          draftSaver.schedule(draft);
        }
      }
      : undefined,
    onDiscardDraft: draftSaver
      ? async () => {
        draftSavedOrDiscarded = true;
        await draftSaver.clear();
      }
      : undefined,
    onSave: async (draft) => {
      await saveCarnetEditorDraft(deps, params, draft);
      draftSavedOrDiscarded = true;
      await draftSaver?.clear();
    },
    onClose: (reason) => {
      detachFlushListeners();
      if (draftSaver && !draftSavedOrDiscarded) {
        if (reason !== 'programmatic') {
          void draftSaver.clear();
        } else {
          void draftSaver.flush();
        }
      }
      draftSaver?.dispose();
      onClosed(ctrl);
    },
  });
  ctrlRef = ctrl;
  ctrl.open();
  return ctrl;
}

export async function openTemplateNoticeIfNeeded(
  deps: EditorAndNoticeDeps,
  shownNoticeTemplates: Set<string>,
  doc: Document,
  space: CanonicalSpace,
  currentTheme: string
): Promise<ModalController | null> {
  const tplId = typeof space.templateId === 'string' ? space.templateId.trim() : '';
  if (!tplId || shownNoticeTemplates.has(tplId) || deps.isDisposed()) return null;
  const activeUser = deps.userContext.getActiveUser();
  if (activeUser?.dismissedTemplateNotices?.includes(tplId)) return null;
  const blueprint = await loadTemplateBlueprint(tplId);
  if (!blueprint || deps.isDisposed()) return null;
  shownNoticeTemplates.add(tplId);
  return openTemplateFirstOpenNoticeModal({
    blueprint,
    userProfile: activeUser,
    currentTheme,
    doc,
    stack: deps.stack,
    onDismissTemplateNotice: async (dismissedId) => {
      const cur = deps.userContext.getActiveUser();
      const prev = cur?.dismissedTemplateNotices ?? [];
      if (!cur || prev.includes(dismissedId)) return;
      const updated: UserProfile = normalizeUserProfile({
        ...cur,
        dismissedTemplateNotices: [...prev, dismissedId],
      });
      const spaceRec = {
        id: updated.userId,
        kind: 'user_profile' as const,
        name: updated.displayName,
        templateId: null,
        payload: updated as unknown as JsonObject,
        fieldHlc: {},
        schemaVersion: 1,
        hlcUpdated: '',
        deletedAt: null,
      };
      const res = await deps.runInternalDispatch(() => deps.commandBus.dispatch({
        kind: 'space.upsert',
        space: spaceRec,
      }));
      if (res.ok) deps.userContext.upsertUser(updated);
    },
  });
}
