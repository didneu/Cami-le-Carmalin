/**
 * @file src/renderer/rendererHelpers.ts
 * @description Helpers purs partagés par `universalRenderer`, `carnetViewHost` et
 *   `workspaceViewBuilder` (`src/renderer/`, zéro import de `views`, `briques`, `templates`).
 */

import type {
  CarnetToneId,
  JsonObject,
  JsonValue,
  PriorityCode,
  SystemStatusCode,
  TimeMode,
  UUIDv7,
} from '../contracts/core.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type {
  PaginatedPriorityFilterItem,
  PaginatedSortField,
  RecordSortCriterion,
  RecurrenceAnchorKey,
} from '../contracts/workerQueries.ts';
import type { I18nContract } from '../contracts/workers.ts';
import {
  normalizePrimaryDateField,
  parseCustomAnchorFieldKey,
} from '../compute/primaryDateMath.ts';
import { compileSafeRegexQuery, compileSearchQuery, validateSafeRegexPattern } from '../compute/searchQueryMatcher.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type {
  ElementCategoryOption,
  ElementEditorPriorityOption,
  ElementEditorStatusOption,
} from '../ui-kit/elementEditorModal.ts';
import type {
  SearchQueryValidationResult,
  ViewFiltersCategoryGroup,
  ViewFiltersCustomOption,
  ViewFiltersState,
  ViewSearchMode,
  ViewSortBy,
} from '../ui-kit/viewFiltersStateHelpers.ts';
import type { ViewFiltersDateFieldOption } from '../ui-kit/viewFiltersTypes.ts';

export const SYSTEM_STATUS_ORDER: readonly SystemStatusCode[] = [
  'active',
  'nouveau',
  'en_attente',
  'bloque',
  'reporte',
  'termine',
  'archivable',
  'supprime',
];

export const ALL_NON_TRASHED_STATUSES: readonly SystemStatusCode[] = [
  'active',
  'nouveau',
  'en_attente',
  'bloque',
  'reporte',
  'termine',
  'archivable',
];

export const PRIORITY_ORDER: readonly PriorityCode[] = [
  'faible',
  'normale',
  'important',
  'urgent',
  'critique',
  'super',
];

/** Priorités sélectionnables manuellement (exclut `'critique'`, calculée dynamiquement). */
export const MANUAL_PRIORITY_ORDER: readonly PriorityCode[] = [
  'faible',
  'normale',
  'important',
  'urgent',
  'super',
];

export const SORT_FIELD_MAP: Readonly<Record<ViewSortBy, PaginatedSortField>> = {
  primary_date: 'start_local',
  rank: 'rank',
  due: 'due_local',
  start: 'start_local',
  priority: 'priority',
  status: 'status',
  categorie: 'categorie',
  duree: 'duree',
  title: 'title',
  created: 'created_at',
  updated: 'updated_at',
};

/** Traduit la pile de critères de tri UI (`sortCriteria[]`) vers `RecordSortCriterion[]`. */
export function resolveWorkspaceSortCriteria(
  filters: ViewFiltersState,
  space?: Pick<CanonicalSpace, 'payload'> | null
): RecordSortCriterion[] {
  const raw = filters.sortCriteria && filters.sortCriteria.length > 0
    ? filters.sortCriteria
    : [{ field: filters.sortBy, dir: filters.sortDir }];
  return raw.map((crit) => {
    if (crit.field === 'primary_date') {
      const resolved = resolveWorkspacePrimaryDateSortQuery('primary_date', space);
      return {
        field: resolved.sortBy,
        direction: crit.dir === 'desc' ? 'desc' : 'asc',
        ...(resolved.sortFacetKey ? { facetKey: resolved.sortFacetKey } : {}),
      };
    }
    return {
      field: SORT_FIELD_MAP[crit.field] ?? 'rank',
      direction: crit.dir === 'desc' ? 'desc' : 'asc',
      ...(typeof crit.facetKey === 'string' && crit.facetKey.trim().length > 0
        ? { facetKey: crit.facetKey.trim() }
        : {}),
    };
  });
}

export interface ResolvedWorkspaceSortQuery {
  readonly primaryDateField: RecurrenceAnchorKey;
  readonly sortBy: PaginatedSortField;
  readonly sortFacetKey?: string;
}

/**
 * Résout le champ de tri paginé et la clé de facette éventuelle à partir de `sortBy`
 * et de `space.payload.primaryDateField` (`'start' | 'due' | 'end' | 'custom:<id>'`).
 */
export function resolveWorkspacePrimaryDateSortQuery(
  sortBy: ViewSortBy,
  space?: Pick<CanonicalSpace, 'payload'> | null
): ResolvedWorkspaceSortQuery {
  const primaryDateField = normalizePrimaryDateField(space?.payload?.primaryDateField);
  if (sortBy === 'primary_date') {
    const customKey = parseCustomAnchorFieldKey(primaryDateField);
    if (customKey) {
      return {
        primaryDateField,
        sortBy: 'facet',
        sortFacetKey: `custom.${customKey}`,
      };
    }
    if (primaryDateField === 'due') {
      return { primaryDateField, sortBy: 'due_local' };
    }
    if (primaryDateField === 'end') {
      return { primaryDateField, sortBy: 'end_local' };
    }
    return { primaryDateField, sortBy: 'start_local' };
  }
  return {
    primaryDateField,
    sortBy: SORT_FIELD_MAP[sortBy],
  };
}

/**
 * Traduit le filtre de priorité UI vers `PaginatedRecordsQuery` :
 * `'critique'` active `'critique_dynamic'` (`3.C1`, date principale dépassée ou priorité critique).
 */
export function resolveWorkspacePriorityFilter(
  priorityFilter: readonly (PriorityCode | 'none')[]
): PaginatedPriorityFilterItem[] | undefined {
  if (priorityFilter.length === 0) return undefined;
  return priorityFilter.map((item) => (item === 'critique' ? 'critique_dynamic' : item));
}

export const isPlainRecord = (v: unknown): v is Record<string, unknown> => (
  v !== null && typeof v === 'object' && !Array.isArray(v)
);

export const readNonEmptyStr = (v: unknown, fb: string): string => (
  typeof v === 'string' && v.trim().length > 0 ? v : fb
);

export function normalizeViewId(rawViewId: unknown): string {
  if (typeof rawViewId !== 'string') return 'list';
  const trimmed = rawViewId.trim();
  if (trimmed.length === 0 || trimmed === 'liste') return 'list';
  return trimmed;
}

export function extractEnabledModules(space: CanonicalSpace): string[] {
  const raw = space.payload?.enabledModules;
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
}

export function formatLocalDateIso(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function extractCategoryLabelsFromSpace(space: CanonicalSpace): Record<string, string> {
  const labels: Record<string, string> = {};
  const payload = space.payload;
  if (!isPlainRecord(payload)) return labels;
  for (const [key, val] of Object.entries(payload)) {
    if (key !== 'categories' && !key.startsWith('categories:')) continue;
    if (!isPlainRecord(val) || !Array.isArray(val.items)) continue;
    for (const item of val.items) {
      if (!isPlainRecord(item)) continue;
      if (typeof item.id === 'string' && typeof item.label === 'string' && item.id.trim().length > 0) {
        labels[item.id] = item.label;
      }
    }
  }
  return labels;
}

export interface CarnetResolvedCatalogs {
  readonly statusOptions: readonly ElementEditorStatusOption[];
  readonly priorityOptions: readonly ElementEditorPriorityOption[];
  readonly categoryOptions: readonly ElementCategoryOption[];
  readonly categoryGroups: readonly ViewFiltersCategoryGroup[];
  readonly customStatuses: readonly ViewFiltersCustomOption[];
  readonly customPriorities: readonly ViewFiltersCustomOption[];
  readonly dateFieldOptions: readonly ViewFiltersDateFieldOption[];
  readonly statusLabels: Readonly<Record<string, string>>;
  readonly priorityLabels: Readonly<Record<string, string>>;
  readonly categoryLabels: Readonly<Record<string, string>>;
  readonly customFields: readonly FieldDefinition[];
}

const VALID_TONE_IDS: ReadonlySet<string> = new Set([
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12',
]);

function normalizeToneId(raw: unknown): CarnetToneId {
  return typeof raw === 'string' && VALID_TONE_IDS.has(raw) ? (raw as CarnetToneId) : '1';
}

/** Extrait l'ensemble des catalogues (statuts, priorités, catégories, champs libres) d'un Carnet. */
export function extractCarnetCatalogs(
  space: CanonicalSpace,
  i18nSvc: I18nContract
): CarnetResolvedCatalogs {
  const payload = isPlainRecord(space.payload) ? space.payload : {};
  const statusLabels: Record<string, string> = {};
  const customStatuses: ViewFiltersCustomOption[] = [];
  const seenCustomStatuses = new Set<string>();
  const statusOptions: ElementEditorStatusOption[] = SYSTEM_STATUS_ORDER.map((code) => ({
    code,
    label: i18nSvc.t(`status.${code}`),
  }));
  const rawStatuses = [
    ...(Array.isArray(payload.customStatuses) ? payload.customStatuses : []),
    ...(isPlainRecord(payload.statuts) && Array.isArray(payload.statuts.customStatuses)
      ? payload.statuts.customStatuses
      : []),
  ];
  for (const item of rawStatuses) {
    if (!isPlainRecord(item)) continue;
    const id = readNonEmptyStr(item.id, '');
    const label = readNonEmptyStr(item.label, '');
    if (!id || !label || seenCustomStatuses.has(id)) continue;
    seenCustomStatuses.add(id);
    statusLabels[id] = label;
    customStatuses.push({ id, label });
    statusOptions.push({ code: 'active', label, customId: id });
  }

  const priorityLabels: Record<string, string> = {};
  const customPriorities: ViewFiltersCustomOption[] = [];
  const seenCustomPrios = new Set<string>();
  const priorityOptions: ElementEditorPriorityOption[] = [
    { code: null, label: i18nSvc.t('editor.priority_none') },
    ...MANUAL_PRIORITY_ORDER.map((code) => ({ code, label: i18nSvc.t(`priority.${code}`) })),
  ];
  const rawPrios = Array.isArray(payload.customPriorities)
    ? payload.customPriorities
    : (isPlainRecord(payload.priorites) && Array.isArray(payload.priorites.customPriorities)
      ? payload.priorites.customPriorities
      : []);
  for (const item of rawPrios) {
    if (!isPlainRecord(item)) continue;
    const id = readNonEmptyStr(item.id, '');
    const label = readNonEmptyStr(item.label, '');
    if (!id || !label || seenCustomPrios.has(id)) continue;
    seenCustomPrios.add(id);
    priorityLabels[id] = label;
    customPriorities.push({ id, label });
    priorityOptions.push({ code: 'normale', label, customId: id });
  }

  const categoryLabels = extractCategoryLabelsFromSpace(space);
  const categoryOptions: ElementCategoryOption[] = [];
  const categoryGroups: ViewFiltersCategoryGroup[] = [];
  const seenCatIds = new Set<string>();
  for (const [key, val] of Object.entries(payload)) {
    if (key !== 'categories' && !key.startsWith('categories:')) continue;
    if (!isPlainRecord(val) || !Array.isArray(val.items)) continue;
    const groupItems: ElementCategoryOption[] = [];
    const seenInGroup = new Set<string>();
    for (const item of val.items) {
      if (!isPlainRecord(item)) continue;
      const id = readNonEmptyStr(item.id, '');
      const label = readNonEmptyStr(item.label, '');
      if (!id || !label) continue;
      const opt: ElementCategoryOption = { id, label, toneId: normalizeToneId(item.toneId) };
      if (!seenInGroup.has(id)) {
        seenInGroup.add(id);
        groupItems.push(opt);
      }
      if (!seenCatIds.has(id)) {
        seenCatIds.add(id);
        categoryOptions.push(opt);
      }
    }
    const groupLabel = readNonEmptyStr(val.label, '')
      || readNonEmptyStr(val.name, '')
      || (key === 'categories' ? i18nSvc.t('filters.section_categories') : i18nSvc.t('brique.categories.label'));
    categoryGroups.push({
      facetKey: key,
      label: groupLabel,
      items: groupItems,
      allowNoneOption: true,
    });
  }

  const customFields = Array.isArray(payload.customFields)
    ? (payload.customFields as unknown as FieldDefinition[])
    : [];

  const dateFieldOptions: ViewFiltersDateFieldOption[] = [
    { value: 'any', label: i18nSvc.t('filters.date_field_any') },
    { value: 'primary', label: i18nSvc.t('filters.date_field_primary') },
    { value: 'start', label: i18nSvc.t('filters.date_field_start') },
    { value: 'due', label: i18nSvc.t('filters.date_field_due') },
    { value: 'end', label: i18nSvc.t('filters.date_field_end') },
  ];
  for (const field of customFields) {
    if (field.type === 'date' || field.type === 'datetime') {
      const lbl = readNonEmptyStr(field.customLabel, '')
        || (field.labelKey ? i18nSvc.t(field.labelKey) : field.fieldId);
      dateFieldOptions.push({ value: `custom:${field.fieldId}`, label: lbl });
    }
  }

  return {
    statusOptions,
    priorityOptions,
    categoryOptions,
    categoryGroups,
    customStatuses,
    customPriorities,
    dateFieldOptions,
    statusLabels,
    priorityLabels,
    categoryLabels,
    customFields,
  };
}

export function detectIsSmallViewport(override?: boolean, win?: Window): boolean {
  if (typeof override === 'boolean') return override;
  const w = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (w && typeof w.matchMedia === 'function') {
    try {
      return w.matchMedia('(max-width: 640px)').matches;
    } catch {
      return false;
    }
  }
  return false;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean } | null;
  const tag = typeof el?.tagName === 'string' ? el.tagName.toUpperCase() : '';
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable === true;
}

export function resolveEffectiveStatusFilter(
  space: CanonicalSpace,
  explicitFilter: readonly SystemStatusCode[],
  includeTrashed: boolean,
  filtersState: ViewFiltersState
): SystemStatusCode[] | undefined {
  if (explicitFilter.length > 0) return [...explicitFilter];
  if (includeTrashed) return undefined;
  const hideCompleted = space.payload?.hideCompletedByDefault === true && !filtersState.showCompleted;
  const hideArchivable = space.payload?.hideArchivableByDefault === true && !filtersState.showArchivable;
  if (!hideCompleted && !hideArchivable) return undefined;
  return ALL_NON_TRASHED_STATUSES.filter((s) => !(hideCompleted && s === 'termine') && !(hideArchivable && s === 'archivable'));
}

export function validateWorkspaceSearchQuery(
  query: string,
  mode: ViewSearchMode,
  i18nSvc: I18nContract
): SearchQueryValidationResult {
  const trimmed = query.trim();
  if (trimmed.length === 0 || mode === 'simple') return { ok: true };
  if (mode === 'regex') {
    const check = validateSafeRegexPattern(trimmed);
    const compiled = check.ok ? compileSafeRegexQuery(trimmed) : null;
    if (!check.ok || !compiled?.ok) {
      return { ok: false, errorMessage: i18nSvc.t('filters.error_invalid_regex') };
    }
    return { ok: true };
  }
  const compiled = compileSearchQuery(trimmed);
  return {
    ok: true,
    ...(compiled.hasSyntaxAnomaly && compiled.syntaxWarning
      ? { warningMessage: compiled.syntaxWarning }
      : {}),
  };
}

export function hasCustomStatusPriorityFilters(filters: ViewFiltersState): boolean {
  return (filters.customStatusFilter?.length ?? 0) > 0 || (filters.customPriorityFilter?.length ?? 0) > 0;
}

export function applyCustomStatusPriorityFilters(
  records: readonly CanonicalRecord[],
  filters: ViewFiltersState
): CanonicalRecord[] {
  const customStatuses = filters.customStatusFilter ?? [];
  const customPrios = filters.customPriorityFilter ?? [];
  if (customStatuses.length === 0 && customPrios.length === 0) return [...records];
  const statusSet = new Set(customStatuses);
  const prioSet = new Set(customPrios);
  return records.filter((rec) => {
    const facets = isPlainRecord(rec.facets) ? rec.facets : {};
    if (statusSet.size > 0) {
      const stFacet = isPlainRecord(facets.statuts) ? facets.statuts : null;
      const coreFacet = isPlainRecord(facets.core) ? facets.core : null;
      const sid = readNonEmptyStr(stFacet?.customStatusId, '') || readNonEmptyStr(coreFacet?.customStatusId, '');
      if (!sid || !statusSet.has(sid)) return false;
    }
    if (prioSet.size > 0) {
      const prFacet = isPlainRecord(facets.priorites) ? facets.priorites : null;
      const coreFacet = isPlainRecord(facets.core) ? facets.core : null;
      const pid = readNonEmptyStr(prFacet?.customPriorityId, '') || readNonEmptyStr(coreFacet?.customPriorityId, '');
      if (!pid || !prioSet.has(pid)) return false;
    }
    return true;
  });
}

export interface BlankRecordInit {
  readonly ownerCarnetId: UUIDv7;
  readonly tableId: UUIDv7 | null;
  readonly title: string;
  readonly statusCode: SystemStatusCode;
  readonly priorityCode: PriorityCode | null;
  readonly actorId: UUIDv7 | null;
  readonly timestampMs: number;
  readonly timeMode?: TimeMode;
  readonly parentId?: UUIDv7 | null;
  readonly facets?: Record<string, JsonObject>;
}

/** Fabrique canonique partagée entre création rapide et modale d'édition 6 gabarits. */
export function createBlankCanonicalRecord(init: BlankRecordInit): CanonicalRecord {
  return {
    id: generateUuidV7(init.timestampMs),
    ownerCarnetId: init.ownerCarnetId,
    parentId: init.parentId ?? null,
    kind: init.tableId ? `tbl_${init.tableId}` : 'element',
    rankKey: 'n',
    title: init.title,
    timeMode: init.timeMode ?? 'none',
    startLocal: null,
    endLocal: null,
    startTz: null,
    endTz: null,
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: init.statusCode,
    priorityCode: init.priorityCode,
    facets: init.facets ?? {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: init.actorId,
    updatedBy: init.actorId,
    createdAtMs: init.timestampMs,
    updatedAtMs: init.timestampMs,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
  };
}

export function buildDuplicateRecord(
  src: CanonicalRecord,
  actorId: UUIDv7 | null,
  timestampMs: number,
  copySuffix: string
): CanonicalRecord {
  return {
    ...structuredClone(src),
    id: generateUuidV7(timestampMs),
    title: `${src.title} (${copySuffix})`,
    createdBy: actorId,
    updatedBy: actorId,
    createdAtMs: timestampMs,
    updatedAtMs: timestampMs,
    hlcUpdated: '',
    archivedAtMs: null,
    trashedAtMs: null,
    deletedAt: null,
  };
}

