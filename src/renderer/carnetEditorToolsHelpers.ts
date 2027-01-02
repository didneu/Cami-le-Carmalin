/**
 * @file src/renderer/carnetEditorToolsHelpers.ts
 * @description Helpers d'intégration de la modale d'édition (`src/renderer/`) :
 *   - `extractTypedEntities` lit `draft.customFieldValues` + `facets.custom` (`C3-4`) ;
 *   - `mountEditorInteractiveEntities` force strictement `mode: 'edit'` sans `sourceText` heuristique (`C5-14`) ;
 *   - `checkEditorNearDuplicates` délègue intégralement au module chargé `briques/deduplication` (`C5-14`, `0` import statique `src/briques/`).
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
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { BriquePlugin, FieldRegistryContract } from '../contracts/plugins.ts';
import type { InteractiveEntityKind, MapProviderId } from '../contracts/shareAndEntities.ts';
import type { CanonicalRecord, CanonicalSpace, DismissedDuplicatePair } from '../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../contracts/workerQueries.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { localIsoToUtcMs } from '../compute/dateTimeMath.ts';
import { parseBriqueModuleKey } from '../compute/moduleKeyUtils.ts';
import { normalizePrimaryDateField, parseCustomAnchorFieldKey } from '../compute/primaryDateMath.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import type {
  ElementEditorCapacityNotice,
  ElementEditorDraft,
  ElementLinkSummary,
} from '../ui-kit/elementEditorModal.ts';
import { hasEditorModule } from '../ui-kit/elementEditorTypes.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { draftToFacets, type EditorDraftDataPort } from './carnetEditorDraftHelpers.ts';
import {
  createBlankCanonicalRecord,
  extractEnabledModules,
  formatLocalDateIso,
  readNonEmptyStr,
} from './rendererHelpers.ts';

export type EditorBriqueLoaderFn = () => Promise<BriquePlugin<HTMLElement>>;
export type BriqueLoaderFn = EditorBriqueLoaderFn;

export interface CarnetEditorOpenParams {
  readonly doc: Document;
  readonly mode: 'create' | 'edit';
  readonly space: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly record?: CanonicalRecord;
  readonly parentRecord?: CanonicalRecord | null;
  readonly inheritedCategoryIdsByFacet?: Readonly<Record<string, readonly string[]>>;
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
  readonly onDeleted?: () => void;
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
  readonly dataPort?: EditorDraftDataPort;
}

export interface EditorEntityPrefs {
  readonly mapProvider: MapProviderId;
  readonly interactiveEntitiesHeuristicEnabled: boolean;
}

export interface EditorPreviewContext {
  readonly space: CanonicalSpace;
  readonly activeTableId: string | null;
  readonly record?: CanonicalRecord;
  readonly enabledModules: readonly string[];
  readonly userContext: UserContext;
  readonly nowFn: () => number;
}

export interface EditorNearDupContext {
  readonly doc: Document;
  readonly space: CanonicalSpace;
  readonly queryBus: QueryBus;
  readonly i18nSvc: I18nContract;
  readonly isDisposed: () => boolean;
  readonly getBriqueLoader: (briqueId: string) => EditorBriqueLoaderFn | undefined;
  readonly buildPreviewRecord: (draft: ElementEditorDraft) => CanonicalRecord;
}

export interface EditorEntitiesMountContext {
  readonly doc: Document;
  readonly mode: 'create' | 'edit';
  readonly space: CanonicalSpace;
  readonly record?: CanonicalRecord;
  readonly enabledModules: readonly string[];
  readonly customFieldDefs: readonly FieldDefinition[];
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly progressBus: ProgressBus;
  readonly uiActionBus: UiActionBus;
  readonly i18nSvc: I18nContract;
  readonly isDisposed: () => boolean;
  readonly getBriqueLoader: (briqueId: string) => EditorBriqueLoaderFn | undefined;
  readonly readEntityPreferences?: () => Promise<EditorEntityPrefs>;
  readonly buildPreviewRecord: (draft: ElementEditorDraft) => CanonicalRecord;
}

interface LoadedDedupPluginLike extends BriquePlugin<HTMLElement> {
  readonly findNearDuplicateCandidates?: (
    draft: CanonicalRecord,
    existingRecords: readonly CanonicalRecord[],
    options?: {
      readonly carnetId?: string;
      readonly dismissedPairs?: readonly DismissedDuplicatePair[];
      readonly signal?: AbortSignal;
    }
  ) => ReadonlyArray<{ readonly record: CanonicalRecord }>;
  readonly renderNearDuplicateCallout?: (
    container: HTMLElement,
    candidates: ReadonlyArray<{ readonly record: CanonicalRecord }>,
    i18nSvc?: I18nContract,
    docOverride?: Document
  ) => HTMLElement | null;
}

function isPlainObj(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSpaceVaultEncrypted(space: CanonicalSpace): boolean {
  if (typeof space.payload?.vaultScope === 'string' && space.payload.vaultScope.trim().length > 0) {
    return true;
  }
  return isPlainObj(space.payload?.vault_keys) || isPlainObj(space.payload?.vaultKeys);
}

export function buildDraftPreviewRecord(
  ctx: EditorPreviewContext,
  draft: ElementEditorDraft
): CanonicalRecord {
  const facets = draftToFacets(draft, ctx.enabledModules);
  if (ctx.record) {
    return {
      ...ctx.record,
      title: draft.title,
      statusCode: draft.statusCode,
      priorityCode: draft.priorityCode,
      timeMode: draft.timeMode,
      dueLocal: draft.dueLocal,
      startLocal: draft.startLocal,
      endLocal: draft.endLocal,
      facets,
    };
  }
  const vaultScope =
    typeof ctx.space.payload?.vaultScope === 'string' && ctx.space.payload.vaultScope.trim()
      ? ctx.space.payload.vaultScope.trim()
      : null;
  return {
    ...createBlankCanonicalRecord({
      ownerCarnetId: ctx.space.id,
      tableId: ctx.activeTableId,
      title: draft.title,
      statusCode: draft.statusCode,
      priorityCode: draft.priorityCode,
      actorId: ctx.userContext.getActiveUser()?.userId ?? null,
      timestampMs: ctx.nowFn(),
      timeMode: draft.timeMode,
      parentId: draft.parentId,
      facets,
    }),
    vaultScope,
    dueLocal: draft.dueLocal,
    startLocal: draft.startLocal,
    endLocal: draft.endLocal,
  };
}

export function extractEntitySourceText(draft: ElementEditorDraft): string {
  const core = draft.facets.core;
  const coreObj = core && typeof core === 'object' && !Array.isArray(core) ? (core as JsonObject) : null;
  const parts: string[] = [draft.title];
  if (typeof coreObj?.description === 'string') parts.push(coreObj.description);
  if (typeof coreObj?.notes === 'string') parts.push(coreObj.notes);
  return parts.filter((s) => s.trim().length > 0).join('\n');
}

/** Extrait les champs typés (`url`, `email`, `phone`, `address`) depuis `draft.customFieldValues` + `facets.custom` (`C3-4`). */
export function extractTypedEntities(
  draft: ElementEditorDraft,
  customFieldDefs: readonly FieldDefinition[]
): Array<{ readonly kind: InteractiveEntityKind; readonly value: string; readonly label?: string }> {
  const customFacet = isPlainObj(draft.facets?.custom) ? draft.facets.custom : null;
  const legacyFacet = isPlainObj(draft.facets?.customFields) ? draft.facets.customFields : null;
  const liveValues = isPlainObj(draft.customFieldValues) ? draft.customFieldValues : null;
  if (!liveValues && !customFacet && !legacyFacet) return [];

  const allowed = new Set<InteractiveEntityKind>(['url', 'email', 'phone', 'address']);
  const out: Array<{ readonly kind: InteractiveEntityKind; readonly value: string; readonly label?: string }> = [];
  for (const def of customFieldDefs) {
    if (!allowed.has(def.type as InteractiveEntityKind)) continue;
    const raw = liveValues?.[def.fieldId] ?? customFacet?.[def.fieldId] ?? legacyFacet?.[def.fieldId];
    if (typeof raw === 'string' && raw.trim().length > 0) {
      out.push({
        kind: def.type as InteractiveEntityKind,
        value: raw.trim(),
        label: def.customLabel ?? def.labelKey,
      });
    }
  }
  return out;
}

function readDismissedPairs(space: CanonicalSpace): DismissedDuplicatePair[] {
  const raw = space.payload?.dismissedDuplicatePairs;
  const out: DismissedDuplicatePair[] = [];
  const pushItem = (item: unknown): void => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const rec = item as Record<string, unknown>;
    if (typeof rec.recordIdA === 'string' && typeof rec.recordIdB === 'string') {
      out.push({
        recordIdA: rec.recordIdA,
        recordIdB: rec.recordIdB,
        dismissedAtMs: typeof rec.dismissedAtMs === 'number' ? rec.dismissedAtMs : 0,
      });
    }
  };
  if (Array.isArray(raw)) raw.forEach(pushItem);
  else if (raw && typeof raw === 'object') Object.values(raw).forEach(pushItem);
  return out;
}

function safeUnmountWithContainer(plugin: BriquePlugin<HTMLElement>, container: HTMLElement): void {
  try {
    void (plugin.unmount as (target?: HTMLElement) => void | Promise<void>)(container);
  } catch {
    /* ignore plugin teardown error */
  }
}

/** Pré-alerte doublons déléguée intégralement au module chargé `briques/deduplication` (`C5-14`). */
export function checkEditorNearDuplicates(
  ctx: EditorNearDupContext,
  draft: ElementEditorDraft,
  slot: HTMLElement
): (() => void) | undefined {
  slot.replaceChildren();
  if (draft.title.trim().length < 2) return undefined;
  if (isSpaceVaultEncrypted(ctx.space)) return undefined;
  const loader = ctx.getBriqueLoader('deduplication');
  if (!loader) return undefined;
  const abort = new AbortController();
  void (async () => {
    const plugin = (await loader()) as LoadedDedupPluginLike;
    if (abort.signal.aborted || ctx.isDisposed()) return;
    if (
      typeof plugin.findNearDuplicateCandidates !== 'function' ||
      typeof plugin.renderNearDuplicateCallout !== 'function'
    ) {
      return;
    }
    const preview = ctx.buildPreviewRecord(draft);
    if (preview.vaultScope !== null || preview.encryptedPayload !== null) return;
    const { queryAllRecordsUnbounded } = await import('./shellModalsBridgeHelpers.ts');
    if (abort.signal.aborted || ctx.isDisposed()) return;
    const existing = await queryAllRecordsUnbounded(ctx.queryBus, {
      ownerCarnetId: ctx.space.id,
      includeArchived: false,
      includeTrashed: false,
    });
    if (abort.signal.aborted || ctx.isDisposed()) return;
    const draftRec: CanonicalRecord = {
      ...preview,
      id: '__draft_near_dup__',
      deletedAt: null,
      encryptedPayload: null,
    };
    const candidates = plugin.findNearDuplicateCandidates(draftRec, existing, {
      carnetId: ctx.space.id,
      dismissedPairs: readDismissedPairs(ctx.space),
      signal: abort.signal,
    });
    if (abort.signal.aborted || ctx.isDisposed()) return;
    plugin.renderNearDuplicateCallout(slot, candidates, ctx.i18nSvc, ctx.doc);
  })().catch(() => {
    /* ignore near-duplicate lookup error */
  });
  return () => {
    abort.abort();
    slot.replaceChildren();
  };
}

/** Monte `interactive-entities` en éditeur strictement en `mode: 'edit'` sans `sourceText` heuristique (`C5-14`). */
export function mountEditorInteractiveEntities(
  ctx: EditorEntitiesMountContext,
  slot: HTMLElement,
  draft: ElementEditorDraft,
  readOnly: boolean
): (() => void) | undefined {
  const loader = ctx.getBriqueLoader('interactive-entities');
  if (!loader) return undefined;
  const abort = new AbortController();
  let mountedPlugin: BriquePlugin<HTMLElement> | null = null;
  let cleaned = false;
  void (async () => {
    const [plugin, prefs] = await Promise.all([
      loader(),
      ctx.readEntityPreferences
        ? ctx.readEntityPreferences()
        : Promise.resolve<EditorEntityPrefs>({
          mapProvider: 'openstreetmap',
          interactiveEntitiesHeuristicEnabled: true,
        }),
    ]);
    if (cleaned || abort.signal.aborted || ctx.isDisposed()) {
      safeUnmountWithContainer(plugin, slot);
      return;
    }
    mountedPlugin = plugin;
    const previewRec = ctx.buildPreviewRecord(draft);
    await plugin.mount({
      carnetId: ctx.space.id,
      space: ctx.space,
      container: slot,
      readOnly,
      enabledModules: ctx.enabledModules,
      commandBus: ctx.commandBus,
      progressBus: ctx.progressBus,
      queryBus: ctx.queryBus,
      uiActionBus: ctx.uiActionBus,
      signal: abort.signal,
      mode: 'edit',
      sourceText: undefined,
      typedFields: extractTypedEntities(draft, ctx.customFieldDefs),
      record: previewRec,
      mapProvider: prefs.mapProvider,
      heuristicEnabled: false,
      doc: ctx.doc,
      i18n: ctx.i18nSvc,
    } as unknown as Parameters<BriquePlugin<HTMLElement>['mount']>[0]);
  })().catch(() => {
    /* ignore lazy entities mount error */
  });
  return () => {
    cleaned = true;
    abort.abort();
    if (mountedPlugin) {
      const p = mountedPlugin;
      mountedPlugin = null;
      safeUnmountWithContainer(p, slot);
    }
    slot.replaceChildren();
  };
}

function extractYmdIso(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw.trim());
  return match ? match[1] : null;
}

export function readExactDraftAnchorIso(draft: ElementEditorDraft, anchor: RecurrenceAnchorKey): string {
  const customKey = parseCustomAnchorFieldKey(anchor);
  if (customKey) {
    const liveVal = draft.customFieldValues?.[customKey];
    if (typeof liveVal === 'string') return extractYmdIso(liveVal) ?? '';
    const customObj = draft.facets.custom as Record<string, unknown> | undefined;
    const cfObj = draft.facets.customFields as Record<string, unknown> | undefined;
    const raw = customObj?.[customKey] ?? cfObj?.[customKey] ?? draft.facets[customKey];
    if (typeof raw === 'string') return extractYmdIso(raw) ?? '';
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const obj = raw as Record<string, unknown>;
      const cand = obj.value ?? obj.date ?? obj.local;
      if (typeof cand === 'string') return extractYmdIso(cand) ?? '';
    }
    return '';
  }
  if (anchor === 'start') return extractYmdIso(draft.startLocal) ?? '';
  if (anchor === 'end') return extractYmdIso(draft.endLocal) ?? '';
  return extractYmdIso(draft.dueLocal) ?? '';
}

export function buildPassThroughClearedFacet(
  briqueId: string,
  prevEntry: JsonObject | undefined
): JsonObject {
  const base = isPlainObj(prevEntry) ? { ...prevEntry } : {};
  if (briqueId === 'recurrences') return { ...base, enabled: false };
  if (briqueId === 'categories') return { ...base, categoryIds: [] };
  if (briqueId === 'durees') return { ...base, plannedMinutes: null, actualMinutes: null };
  if (briqueId === 'priorites') return { ...base, customPriorityId: null };
  return { ...base, enabled: false };
}

export function resolveMountInstanceArg(
  parsed: ReturnType<typeof parseBriqueModuleKey>,
  enabledModules: readonly string[]
): { readonly facetKey: string; readonly instanceId: string | undefined } {
  if (parsed.instanceId) {
    return { facetKey: parsed.fullKey, instanceId: parsed.fullKey };
  }
  const matched = enabledModules.find((k) => parseBriqueModuleKey(k).briqueId === parsed.briqueId);
  if (matched) {
    const mp = parseBriqueModuleKey(matched);
    return { facetKey: mp.fullKey, instanceId: mp.instanceId ? mp.fullKey : undefined };
  }
  return { facetKey: parsed.briqueId, instanceId: undefined };
}

export function buildDraftPluginRecord(
  draft: ElementEditorDraft,
  sourceRecord?: CanonicalRecord
): Record<string, unknown> {
  if (sourceRecord) {
    return {
      ...sourceRecord,
      title: draft.title,
      statusCode: draft.statusCode,
      priorityCode: draft.priorityCode,
      timeMode: draft.timeMode,
      startLocal: draft.startLocal,
      endLocal: draft.endLocal,
      dueLocal: draft.dueLocal,
      facets: draft.facets,
    };
  }
  return {
    id: draft.id ?? '',
    title: draft.title,
    statusCode: draft.statusCode,
    priorityCode: draft.priorityCode,
    timeMode: draft.timeMode,
    startLocal: draft.startLocal,
    endLocal: draft.endLocal,
    dueLocal: draft.dueLocal,
    facets: draft.facets,
    hlcUpdated: '',
  };
}

/** Construit la table d'héritage catégorie depuis le filtre actif du Carnet (`C3-3`/`C3-5`). */
export function buildInheritedCategoryFilterMap(
  space: CanonicalSpace,
  categoryFilter: string | readonly string[] | null | undefined
): Readonly<Record<string, readonly string[]>> | undefined {
  const rawList = Array.isArray(categoryFilter)
    ? categoryFilter
    : (typeof categoryFilter === 'string' ? [categoryFilter] : []);
  const cleanIds = rawList
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter((v) => v.length > 0);
  if (cleanIds.length === 0) return undefined;
  const enabledModules = extractEnabledModules(space);
  const firstCatKey = enabledModules.find((m) => m === 'categories' || m.startsWith('categories:'));
  if (!firstCatKey) return undefined;
  return { [firstCatKey]: cleanIds };
}

/** Construit une fiche rapide (saisie rapide / dictée vocale) avec `Q10` pré-remplissage date, catégorie filtrée et Zéro Trace (`C3-5`/`C3-11`). */
export function buildQuickCreateCanonicalRecord(params: {
  readonly space: CanonicalSpace;
  readonly activeTableId: UUIDv7 | null;
  readonly title: string;
  readonly statusCode: SystemStatusCode;
  readonly actorId: UUIDv7 | null;
  readonly timestampMs: number;
  readonly categoryFilter?: string | readonly string[] | null;
  readonly applyPrefillAndFilter?: boolean;
}): CanonicalRecord {
  const enabledModules = extractEnabledModules(params.space);
  const hasPriorites = hasEditorModule(enabledModules, 'priorites');
  const priorityCode: PriorityCode | null = hasPriorites
    ? (readNonEmptyStr(params.space.payload?.defaultPriority, 'normale') as PriorityCode)
    : null;
  const facets: Record<string, JsonObject> = {};
  let timeMode: TimeMode = 'none';
  let startLocal: string | null = null;
  let endLocal: string | null = null;
  let dueLocal: string | null = null;
  let startUtcMs: number | null = null;
  let endUtcMs: number | null = null;
  let dueUtcMs: number | null = null;

  if (params.applyPrefillAndFilter) {
    const inherited = buildInheritedCategoryFilterMap(params.space, params.categoryFilter);
    if (inherited) {
      for (const [key, ids] of Object.entries(inherited)) {
        facets[key] = { categoryIds: [...ids] };
      }
    }
    if (params.space.payload?.prefillPrimaryDateOnCreate === true) {
      const todayYmd = formatLocalDateIso(params.timestampMs);
      const primaryDateField = normalizePrimaryDateField(params.space.payload?.primaryDateField);
      const customKey = parseCustomAnchorFieldKey(primaryDateField);
      if (customKey) {
        facets.custom = { [customKey]: todayYmd };
      } else if (primaryDateField === 'due') {
        dueLocal = todayYmd;
        dueUtcMs = localIsoToUtcMs(todayYmd, null, '23:59:59');
      } else if (primaryDateField === 'end') {
        timeMode = 'date_only';
        endLocal = todayYmd;
        endUtcMs = localIsoToUtcMs(todayYmd, null, '23:59:59');
      } else {
        timeMode = 'date_only';
        startLocal = todayYmd;
        startUtcMs = localIsoToUtcMs(todayYmd, null, '00:00:00');
      }
    }
  }

  const base = createBlankCanonicalRecord({
    ownerCarnetId: params.space.id,
    tableId: params.activeTableId,
    title: params.title.trim(),
    statusCode: params.statusCode,
    priorityCode,
    actorId: params.actorId,
    timestampMs: params.timestampMs,
    timeMode,
    facets,
  });
  return {
    ...base,
    startLocal,
    endLocal,
    dueLocal,
    startUtcMs,
    endUtcMs,
    dueUtcMs,
  };
}
