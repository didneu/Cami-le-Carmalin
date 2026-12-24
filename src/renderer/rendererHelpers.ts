/**
 * @file src/renderer/rendererHelpers.ts
 * @description Helpers purs partagés par `universalRenderer`, `carnetViewHost` et
 *   `workspaceViewBuilder` (`src/renderer/`, zéro import de `views`, `briques`, `templates`).
 */

import type { JsonObject, JsonValue, PriorityCode, SystemStatusCode, TimeMode, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { PaginatedSortField } from '../contracts/workerQueries.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { compileSafeRegexQuery, compileSearchQuery, validateSafeRegexPattern } from '../compute/searchQueryMatcher.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { ElementEditorDraft } from '../ui-kit/elementEditorModal.ts';
import type { SearchQueryValidationResult, ViewFiltersState, ViewSearchMode, ViewSortBy } from '../ui-kit/viewFiltersAndZoomPanel.ts';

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

export const SORT_FIELD_MAP: Readonly<Record<ViewSortBy, PaginatedSortField>> = {
  rank: 'rank',
  due: 'due_local',
  start: 'start_local',
  priority: 'priority',
  title: 'title',
  updated: 'updated_at',
};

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
  let quotes = 0;
  let depth = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '"') quotes += 1;
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (depth < 0) return { ok: false, errorMessage: i18nSvc.t('filters.error_invalid_boolean') };
  }
  if (quotes % 2 !== 0 || depth !== 0) {
    return { ok: false, errorMessage: i18nSvc.t('filters.error_invalid_boolean') };
  }
  compileSearchQuery(trimmed);
  return { ok: true };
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

export function recordToEditorDraft(rec: CanonicalRecord): ElementEditorDraft {
  const facets = isPlainRecord(rec.facets)
    ? (structuredClone(rec.facets) as Record<string, JsonObject>)
    : {};
  const durees = facets.durees;
  const cats = facets.categories;
  const custom = facets.custom;
  return {
    id: rec.id,
    title: rec.title,
    statusCode: rec.statusCode,
    priorityCode: rec.priorityCode,
    timeMode: rec.timeMode,
    startLocal: rec.startLocal,
    endLocal: rec.endLocal,
    startTz: rec.startTz,
    endTz: rec.endTz,
    dueLocal: rec.dueLocal,
    reminders: structuredClone(rec.reminders ?? []),
    parentId: rec.parentId,
    plannedMinutes: typeof durees?.plannedMinutes === 'number' ? durees.plannedMinutes : null,
    actualMinutes: typeof durees?.actualMinutes === 'number' ? durees.actualMinutes : null,
    categoryIds: Array.isArray(cats?.ids)
      ? cats.ids.filter((v): v is string => typeof v === 'string')
      : [],
    customFieldValues: isPlainRecord(custom)
      ? { ...(custom as Record<string, JsonValue>) }
      : {},
    facets,
    createdAtMs: rec.createdAtMs,
    updatedAtMs: rec.updatedAtMs,
  };
}

export function draftToFacets(draft: ElementEditorDraft): Record<string, JsonObject> {
  const next = structuredClone(draft.facets ?? {});
  if (draft.plannedMinutes !== undefined || draft.actualMinutes !== undefined) {
    next.durees = {
      ...(next.durees ?? {}),
      plannedMinutes: draft.plannedMinutes ?? null,
      actualMinutes: draft.actualMinutes ?? null,
    };
  }
  if (draft.categoryIds && draft.categoryIds.length > 0) {
    next.categories = { ...(next.categories ?? {}), ids: [...draft.categoryIds] };
  }
  if (draft.customFieldValues && Object.keys(draft.customFieldValues).length > 0) {
    next.custom = { ...(next.custom ?? {}), ...draft.customFieldValues };
  }
  return next;
}
