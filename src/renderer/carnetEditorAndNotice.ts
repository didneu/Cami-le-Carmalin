/**
 * @file src/renderer/carnetEditorAndNotice.ts
 * @description Modale d'édition d'élément 6 gabarits (`G.1`) et modale de 1ʳᵉ ouverture
 *   de notice Template (`F.1`) déléguées par `carnetViewHost.ts` (`src/renderer/`).
 */

import type {
  CarnetToneId,
  JsonObject,
  PriorityCode,
  RecurrenceIdempotencyKey,
  SystemStatusCode,
  TimeMode,
  UUIDv7,
} from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { FieldDefinition, UserProfile } from '../contracts/extensibility.ts';
import type { BriquePlugin, FieldRegistryContract } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../contracts/workerQueries.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { localIsoToUtcMs } from '../compute/dateTimeMath.ts';
import { parseBriqueModuleKey } from '../compute/moduleKeyUtils.ts';
import { normalizePrimaryDateField } from '../compute/primaryDateMath.ts';
import {
  parseCustomAnchorFieldKey,
  toDateOnlyIso,
} from '../compute/recurrenceMath.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import { normalizeUserProfile, type UserContext } from '../kernel/userContext.ts';
import {
  createElementEditorModal,
  type ElementEditorCapacityNotice,
  type ElementEditorDraft,
  type ElementEditorModalController,
  type ElementLinkSummary,
} from '../ui-kit/elementEditorModal.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  createElementEditorDraftSaver,
  doesDraftDifferFromRecord,
  isEditorDraftVaultScoped,
} from './carnetEditorDraftHelpers.ts';
import {
  buildDraftPreviewRecord,
  checkEditorNearDuplicates,
  mountEditorInteractiveEntities,
  type EditorEntityPrefs,
} from './carnetEditorToolsHelpers.ts';
import type { ShellModalsDataPort } from './shellModalsBridge.ts';
import {
  createBlankCanonicalRecord,
  draftToFacets,
  extractCarnetCatalogs,
  extractEnabledModules,
  readNonEmptyStr,
  recordToEditorDraft,
} from './rendererHelpers.ts';
import { loadTemplateBlueprint, openTemplateFirstOpenNoticeModal } from './templateRegistry.ts';

export type { EditorEntityPrefs } from './carnetEditorToolsHelpers.ts';

export type BriqueLoaderFn = () => Promise<BriquePlugin<HTMLElement>>;

export interface CarnetEditorOpenParams {
  readonly doc: Document;
  readonly mode: 'create' | 'edit';
  readonly space: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly record?: CanonicalRecord;
  readonly restorableDraft?: ElementEditorDraft | null;
  readonly occurrenceKey?: RecurrenceIdempotencyKey | null;
  readonly readOnly: boolean;
  readonly customFields?: readonly FieldDefinition[];
  readonly parentCandidates?: readonly { readonly id: string; readonly title: string }[];
  readonly descendantIds?: readonly string[];
  readonly categoryOptions?: readonly {
    readonly id: string;
    readonly label: string;
    readonly toneId: CarnetToneId;
  }[];
  readonly links?: readonly ElementLinkSummary[];
  readonly onEvaluateCapacity?: (dateLocal: string | null) => ElementEditorCapacityNotice | null;
  readonly onOpenLinkedRecord?: (recordId: string) => void;
  readonly onShare?: (records: readonly CanonicalRecord[], space: CanonicalSpace) => void;
  readonly onSaved?: (title: string, mode: 'create' | 'edit') => void;
  readonly onDelete?: () => Promise<void>;
}

export interface EditorAndNoticeDeps {
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly uiActionBus: UiActionBus;
  readonly progressBus: ProgressBus;
  readonly userContext: UserContext;
  readonly fieldRegistry: FieldRegistryContract<HTMLElement>;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly isDisposed: () => boolean;
  readonly getBriqueLoader: (briqueId: string) => BriqueLoaderFn | undefined;
  readonly mountSingleBrique: (
    loader: BriqueLoaderFn,
    space: CanonicalSpace,
    slot: HTMLElement,
    instanceId: string | undefined,
    readOnly: boolean,
    enabledModules: readonly string[],
    signal: AbortSignal,
    isAborted: () => boolean,
    onMounted: (plugin: BriquePlugin<HTMLElement>) => void,
    extraCtx?: Record<string, unknown>
  ) => Promise<boolean>;
  readonly safeUnmount: (plugin: { unmount(): void | Promise<void> }) => void;
  readonly onBlockedResult: (res: CommandExecutionResult) => void;
  readonly onSavedToast: (titleKey: string) => void;
  readonly onRequestRefresh: () => Promise<void>;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly onShareRecords?: (records: readonly CanonicalRecord[], space: CanonicalSpace) => void;
  readonly readEntityPreferences?: () => Promise<EditorEntityPrefs>;
  readonly dataPort?: Pick<ShellModalsDataPort, 'getDeviceKv' | 'setDeviceKv'>;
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

function readDraftAnchorSource(draft: ElementEditorDraft): {
  readonly dueLocal: string | null;
  readonly startLocal: string | null;
  readonly endLocal: string | null;
  readonly facets: Record<string, JsonObject>;
} {
  const nextFacets: Record<string, JsonObject> = { ...(draft.facets ?? {}) };
  if (draft.customFieldValues && Object.keys(draft.customFieldValues).length > 0) {
    nextFacets.custom = {
      ...(nextFacets.custom && typeof nextFacets.custom === 'object' ? nextFacets.custom : {}),
      ...draft.customFieldValues,
    } as JsonObject;
  }
  return {
    dueLocal: draft.dueLocal,
    startLocal: draft.startLocal,
    endLocal: draft.endLocal,
    facets: nextFacets,
  };
}

function readExactDraftAnchorIso(draft: ElementEditorDraft, anchor: RecurrenceAnchorKey): string {
  const customKey = parseCustomAnchorFieldKey(anchor);
  if (customKey) {
    const liveVal = draft.customFieldValues?.[customKey];
    if (typeof liveVal === 'string') return toDateOnlyIso(liveVal) ?? '';
    const src = readDraftAnchorSource(draft);
    const customObj = src.facets.custom as Record<string, unknown> | undefined;
    const cfObj = src.facets.customFields as Record<string, unknown> | undefined;
    const raw = customObj?.[customKey] ?? cfObj?.[customKey] ?? src.facets[customKey];
    if (typeof raw === 'string') return toDateOnlyIso(raw) ?? '';
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const obj = raw as Record<string, unknown>;
      const cand = obj.value ?? obj.date ?? obj.local;
      if (typeof cand === 'string') return toDateOnlyIso(cand) ?? '';
    }
    return '';
  }
  if (anchor === 'start') return toDateOnlyIso(draft.startLocal) ?? '';
  if (anchor === 'end') return toDateOnlyIso(draft.endLocal) ?? '';
  return toDateOnlyIso(draft.dueLocal) ?? '';
}

export function createEmptyEditorDraft(space: CanonicalSpace): ElementEditorDraft {
  return {
    title: '',
    statusCode: readNonEmptyStr(space.payload?.defaultStatus, 'active') as SystemStatusCode,
    priorityCode: readNonEmptyStr(space.payload?.defaultPriority, 'normale') as PriorityCode,
    timeMode: resolveDefaultTimeMode(space),
    startLocal: null,
    endLocal: null,
    startTz: null,
    endTz: null,
    dueLocal: null,
    reminders: [],
    parentId: null,
    facets: {},
  };
}

function computeDraftUtcTimestamps(draft: ElementEditorDraft): {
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

export async function saveCarnetEditorDraft(
  deps: EditorAndNoticeDeps,
  params: CarnetEditorOpenParams,
  draft: ElementEditorDraft
): Promise<void> {
  const ts = deps.nowFn();
  const actorId = deps.userContext.getActiveUser()?.userId ?? null;
  const enabledModules = extractEnabledModules(params.space);
  const facets = draftToFacets(draft, enabledModules);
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
  const res = await deps.runInternalDispatch(() => {
    if (params.mode === 'edit' && params.record) {
      const clearArchived =
        params.record.archivedAtMs !== null && openStatuses.has(draft.statusCode);
      return deps.commandBus.dispatch({
        kind: 'record.update',
        targetCarnetId: params.space.id,
        recordId: params.record.id,
        patch: {
          title: draft.title,
          statusCode: draft.statusCode,
          ...(clearArchived ? { archivedAtMs: null } : {}),
          priorityCode: draft.priorityCode,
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
        },
      });
    }
    const base = createBlankCanonicalRecord({
      ownerCarnetId: params.space.id,
      tableId: params.activeTableId,
      title: draft.title,
      statusCode: draft.statusCode,
      priorityCode: draft.priorityCode,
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

export function openCarnetEditorModal(
  deps: EditorAndNoticeDeps,
  params: CarnetEditorOpenParams,
  onClosed: (ctrl: ElementEditorModalController) => void
): ElementEditorModalController {
  const enabledModules = extractEnabledModules(params.space);
  const activeSet = new Set(enabledModules.map((k) => parseBriqueModuleKey(k).briqueId));
  const catalogs = extractCarnetCatalogs(params.space, deps.i18nSvc);
  const initialDraft = params.mode === 'edit' && params.record
    ? recordToEditorDraft(params.record, enabledModules)
    : createEmptyEditorDraft(params.space);
  const defaultDeleteHandler = params.mode === 'edit' && params.record && !params.readOnly
    ? async (): Promise<void> => {
      const targetId = params.record!.id;
      const res = await deps.runInternalDispatch(() => deps.commandBus.dispatch({
        kind: 'record.trash',
        targetCarnetId: params.space.id,
        recordIds: [targetId],
      }));
      if (!res.ok) {
        deps.onBlockedResult(res);
        throw new Error(res.code);
      }
      deps.onSavedToast('workspace.element_trashed');
      await deps.onRequestRefresh();
    }
    : undefined;

  const shareHandler = params.onShare ?? deps.onShareRecords;
  const customFieldDefs = params.customFields ?? catalogs.customFields;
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

  const carnetPrimaryDateField = normalizePrimaryDateField(
    params.space.payload?.primaryDateField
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
  let draftDirtySeen = false;
  const onPageFlush = (): void => {
    if (draftSaver && !draftSavedOrDiscarded) void draftSaver.flush();
  };
  const winRef = params.doc.defaultView;
  if (draftSaver && winRef) {
    winRef.addEventListener('pagehide', onPageFlush);
    params.doc.addEventListener('visibilitychange', onPageFlush);
  }
  const detachFlushListeners = (): void => {
    if (draftSaver && winRef) {
      winRef.removeEventListener('pagehide', onPageFlush);
      params.doc.removeEventListener('visibilitychange', onPageFlush);
    }
  };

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
    links: params.links,
    onEvaluateCapacity: params.onEvaluateCapacity,
    onOpenLinkedRecord: params.onOpenLinkedRecord,
    onShare: shareHandler && params.mode === 'edit'
      ? (draft) => {
        shareHandler([buildPreview(draft)], params.space);
      }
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
      const resolvedKey = enabledModules.find(
        (k) => parseBriqueModuleKey(k).briqueId === parsed.briqueId
      );
      const resolvedInstance = resolvedKey ? parseBriqueModuleKey(resolvedKey).instanceId : parsed.instanceId;
      const abort = new AbortController();
      let ref: BriquePlugin<HTMLElement> | null = null;
      const extraCtx: Record<string, unknown> = {
        doc: params.doc,
        syncDraftOnInput: true,
        record: params.record ?? {
          id: draft.id ?? '',
          startLocal: draft.startLocal,
          endLocal: draft.endLocal,
          dueLocal: draft.dueLocal,
          facets: draft.facets,
          hlcUpdated: '',
        },
        ...(parsed.briqueId === 'recurrences'
          ? {
              carnetPrimaryDateField,
              customDateFields: customFieldDefs
                .filter((f) => f.type === 'date' || f.type === 'datetime')
                .map((f) => ({ fieldId: f.fieldId, label: f.customLabel || f.fieldId })),
              getExactAnchorDateIso: (_anchor?: RecurrenceAnchorKey) => (
                readExactDraftAnchorIso(draft, carnetPrimaryDateField)
              ),
              getAnchorDateIso: (_anchor?: RecurrenceAnchorKey) => (
                readExactDraftAnchorIso(draft, carnetPrimaryDateField)
              ),
              ...(subscribeDatesChange ? { subscribeDatesChange } : {}),
            }
          : {}),
        ...(parsed.briqueId === 'recurrences' && params.occurrenceKey
          ? { occurrenceKey: params.occurrenceKey }
          : {}),
        onFacetChange: (change: {
          readonly facetKey?: string;
          readonly briqueId?: string;
          readonly categoryIds?: readonly string[];
          readonly value?: JsonObject | null;
          readonly facet?: JsonObject | null;
        }) => {
          const nextFacets = { ...draft.facets };
          const key = change.facetKey ?? change.briqueId;
          const nextVal = change.value !== undefined ? change.value : change.facet;
          if (key) {
            if (nextVal && Object.keys(nextVal).length > 0) nextFacets[key] = nextVal;
            else delete nextFacets[key];
          }
          onPatch({
            facets: nextFacets,
            ...(Array.isArray(change.categoryIds) ? { categoryIds: [...change.categoryIds] } : {}),
          });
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
        resolvedInstance ?? undefined,
        params.readOnly,
        enabledModules,
        abort.signal,
        () => false,
        (bp) => {
          ref = bp;
        },
        extraCtx
      );
      return () => {
        unsubscribeOccurrence?.();
        abort.abort();
        if (ref) {
          const p = ref;
          ref = null;
          deps.safeUnmount(p);
        }
      };
    },
    onDraftChange: draftSaver
      ? (draft) => {
        draftDirtySeen = true;
        draftSaver.schedule(draft);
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
        if (reason !== 'programmatic' && draftDirtySeen) {
          void draftSaver.clear();
        } else {
          void draftSaver.flush();
        }
      }
      draftSaver?.dispose();
      onClosed(ctrl);
    },
  });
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
