/**
 * @file src/data-engine/recordsQueryEngine.ts
 * @description Moteur de requêtes paginées en 3 voies (`I.3`) et lookup `O(1)`
 *   d'occurrences récurrentes (`I.7`) sur `records` :
 *   - Voie 1 : SQL paramétré + jointure `derived_fts` (`FTS5`) directe hors coffre ;
 *   - Voie 2 : SQL paramétré (+ pré-filtre `FTS5` sûr sans `OR`/`NOT` bloquant) + `searchQueryMatcher` RAM ;
 *   - Voie 3 : Étanchéité stricte `vault_scope` (exclusion si verrouillé / RAM uniquement si `vaultLocked === false`).
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type {
  PaginatedDateRangeFilter,
  PaginatedRecordsPage,
  PaginatedRecordsQuery,
  PaginatedSortField,
  RecurrenceAnchorKey,
} from '../contracts/workerQueries.ts';
import { normalizePrimaryDateField } from '../compute/primaryDateMath.ts';
import {
  compileSafeRegexQuery,
  compileSearchQuery,
  extractFts5SafeTerms,
  matchesCompiledSearch,
  matchesSafeRegexQuery,
  type SearchAstNode,
} from '../compute/searchQueryMatcher.ts';
import { VALID_PRIORITY_CODES, rowToCanonicalRecord } from './recordMappers.ts';
import {
  buildRecordSearchHaystack,
  compareRecordsByFacet,
  formatLocalDateOnlyFromMs,
  formatLocalDateTimeFromMs,
  isRecordRecurring,
  matchesCategoryIds,
  matchesFacetFilters,
  matchesPriorityFilterWithPrimaryDate,
} from './recordsQueryRamHelpers.ts';
import type { SqlBindValue, SqlRow, SqlStorageDriver } from './sqlDriver.ts';

export const MIN_PAGE_LIMIT = 30;
export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 80;

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const PRIORITY_RANK_SQL =
  "CASE r.priority_code WHEN 'super' THEN 6 WHEN 'critique' THEN 5 WHEN 'urgent' THEN 4 WHEN 'important' THEN 3 WHEN 'normale' THEN 2 WHEN 'faible' THEN 1 ELSE 0 END";
const STATUS_RANK_SQL =
  "CASE r.status_code WHEN 'nouveau' THEN 1 WHEN 'active' THEN 2 WHEN 'en_attente' THEN 3 WHEN 'bloque' THEN 4 WHEN 'reporte' THEN 5 WHEN 'termine' THEN 6 WHEN 'archivable' THEN 7 WHEN 'supprime' THEN 8 ELSE 9 END";

const STANDARD_PRIMARY_DATE_COLS: Readonly<
  Record<'start' | 'due' | 'end', { readonly utcCol: string; readonly localCol: string }>
> = {
  start: { utcCol: 'r.start_utc_ms', localCol: 'r.start_local' },
  due: { utcCol: 'r.due_utc_ms', localCol: 'r.due_local' },
  end: { utcCol: 'r.end_utc_ms', localCol: 'r.end_local' },
};

/** Borne toute taille de page dans `[1, MAX_PAGE_LIMIT]` (`<= 80`). */
export function clampPageLimit(limit?: number): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) return DEFAULT_PAGE_LIMIT;
  return Math.min(MAX_PAGE_LIMIT, Math.max(1, Math.trunc(limit)));
}

/** Construit une expression `FTS5 MATCH` sûre contre les opérateurs et caractères réservés. */
export function buildSafeFts5MatchQuery(rawQuery: string): string | null {
  const tokens = rawQuery
    .trim()
    .split(/\s+/)
    .map((tok) => tok.replace(/"/g, '').trim())
    .filter((tok) => tok.length > 0 && /[\p{L}\p{N}]/u.test(tok));
  return tokens.length > 0 ? tokens.map((tok) => `"${tok}"*`).join(' AND ') : null;
}

function buildFts5MatchFromTerms(terms: readonly string[]): string | null {
  return terms.length > 0 ? terms.map((term) => `"${term}"*`).join(' AND ') : null;
}

function collectConjunctiveFtsTerms(
  node: SearchAstNode | null,
  safeSet: ReadonlySet<string>,
  out: Set<string>
): void {
  if (node === null) return;
  if (node.kind === 'term') {
    if (safeSet.has(node.value)) out.add(node.value);
    return;
  }
  if (node.kind === 'and') {
    collectConjunctiveFtsTerms(node.left, safeSet, out);
    collectConjunctiveFtsTerms(node.right, safeSet, out);
  }
}

function makePage(
  items: CanonicalRecord[],
  totalCount: number,
  offset: number,
  vaultLockedFlag: boolean
): PaginatedRecordsPage {
  const hasMore = offset + items.length < totalCount;
  return {
    items,
    totalCount,
    hasMore,
    nextOffset: hasMore ? offset + items.length : null,
    ...(vaultLockedFlag ? { vaultLocked: true } : {}),
  };
}

function runPaginatedSql(
  driver: SqlStorageDriver,
  joinSql: string,
  whereSql: string,
  params: readonly SqlBindValue[],
  orderBySql: string,
  limit: number,
  offset: number,
  vaultLockedFlag: boolean
): PaginatedRecordsPage {
  const totalCount = Number(
    driver.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM records r ${joinSql} WHERE ${whereSql};`,
      params
    )?.cnt ?? 0
  );
  const items = driver
    .query<SqlRow>(
      `SELECT r.* FROM records r ${joinSql} WHERE ${whereSql} ORDER BY ${orderBySql} LIMIT ? OFFSET ?;`,
      [...params, limit, offset]
    )
    .map(rowToCanonicalRecord);
  return makePage(items, totalCount, offset, vaultLockedFlag);
}

function buildSingleDateColumnClause(
  isoCol: string,
  msCol: string,
  range: PaginatedDateRangeFilter,
  params: SqlBindValue[]
): string | null {
  const parts: string[] = [];
  if (typeof range.fromIso === 'string' && range.fromIso.trim().length > 0) {
    parts.push(`${isoCol} >= ?`);
    params.push(range.fromIso.trim());
  }
  if (typeof range.toIso === 'string' && range.toIso.trim().length > 0) {
    const trimmed = range.toIso.trim();
    parts.push(`${isoCol} <= ?`);
    params.push(ISO_DATE_ONLY_REGEX.test(trimmed) ? `${trimmed}T23:59:59.999` : trimmed);
  }
  if (typeof range.fromUtcMs === 'number' && Number.isFinite(range.fromUtcMs)) {
    parts.push(`${msCol} >= ?`);
    params.push(Math.trunc(range.fromUtcMs));
  }
  if (typeof range.toUtcMs === 'number' && Number.isFinite(range.toUtcMs)) {
    parts.push(`${msCol} <= ?`);
    params.push(Math.trunc(range.toUtcMs));
  }
  return parts.length > 0 ? `(${parts.join(' AND ')})` : null;
}

function buildDateRangeClause(range: PaginatedDateRangeFilter, params: SqlBindValue[]): string | null {
  const { field } = range;
  if (field === 'start' || field === 'due' || field === 'end') {
    const isoCol = `r.${field}_local`;
    const msCol = `r.${field}_utc_ms`;
    const pred = buildSingleDateColumnClause(isoCol, msCol, range, params);
    if (!pred) return null;
    return range.includeUndated ? `(${pred} OR (${isoCol} IS NULL AND ${msCol} IS NULL))` : pred;
  }

  const branches = [
    buildSingleDateColumnClause('r.start_local', 'r.start_utc_ms', range, params),
    buildSingleDateColumnClause('r.due_local', 'r.due_utc_ms', range, params),
    buildSingleDateColumnClause('r.end_local', 'r.end_utc_ms', range, params),
  ].filter((p): p is string => p !== null);
  if (branches.length === 0) return null;
  if (range.includeUndated) {
    branches.push(
      '(r.start_local IS NULL AND r.due_local IS NULL AND r.end_local IS NULL AND r.start_utc_ms IS NULL AND r.due_utc_ms IS NULL AND r.end_utc_ms IS NULL)'
    );
  }
  return `(${branches.join(' OR ')})`;
}

function buildOrderBySql(query: PaginatedRecordsQuery): string {
  const sortBy: PaginatedSortField = query.sortBy ?? 'rank';
  const dir = (query.sortDirection ?? (sortBy === 'priority' ? 'desc' : 'asc')) === 'desc' ? 'DESC' : 'ASC';
  switch (sortBy) {
    case 'title':
      return `LOWER(r.title) ${dir}, r.id ASC`;
    case 'start_local':
      return `CASE WHEN r.start_local IS NULL THEN 1 ELSE 0 END ASC, r.start_local ${dir}, r.rank_key ASC, r.id ASC`;
    case 'due_local':
      return `CASE WHEN r.due_local IS NULL THEN 1 ELSE 0 END ASC, r.due_local ${dir}, r.rank_key ASC, r.id ASC`;
    case 'end_local':
      return `r.end_local IS NULL, r.end_local ${dir}, r.updated_at_ms DESC, r.rank_key ASC, r.id ASC`;
    case 'priority':
      return dir === 'DESC'
        ? `${PRIORITY_RANK_SQL} DESC, r.id ASC`
        : `CASE WHEN r.priority_code IS NULL THEN 1 ELSE 0 END ASC, ${PRIORITY_RANK_SQL} ASC, r.id ASC`;
    case 'status':
      return `${STATUS_RANK_SQL} ${dir}, r.id ASC`;
    case 'created_at':
      return `r.created_at_ms ${dir}, r.id ASC`;
    case 'updated_at':
      return `r.updated_at_ms ${dir}, r.id ASC`;
    default:
      return `r.rank_key ${dir}, r.id ASC`;
  }
}

interface CritiqueDynamicSqlContext {
  readonly primaryDateField: RecurrenceAnchorKey;
  readonly nowMs: number;
  readonly todayIso: string;
  readonly nowLocalIso: string;
}

function buildCritiqueDynamicSqlClause(
  ctx: CritiqueDynamicSqlContext,
  params: SqlBindValue[]
): string {
  const activeGuard =
    "(r.priority_code IS NULL OR r.priority_code != 'super')" +
    ' AND r.archived_at_ms IS NULL' +
    ' AND r.trashed_at_ms IS NULL' +
    " AND r.status_code NOT IN ('termine', 'archivable', 'supprime')";

  if (
    ctx.primaryDateField !== 'start' &&
    ctx.primaryDateField !== 'due' &&
    ctx.primaryDateField !== 'end'
  ) {
    return `(r.priority_code = 'critique' OR (${activeGuard}))`;
  }

  const cols = STANDARD_PRIMARY_DATE_COLS[ctx.primaryDateField];
  params.push(ctx.todayIso, ctx.nowMs, ctx.nowLocalIso);
  const dateOverdueExpr =
    `((${cols.localCol} IS NOT NULL AND LENGTH(TRIM(${cols.localCol})) = 10 AND TRIM(${cols.localCol}) < ?)` +
    ` OR ((${cols.localCol} IS NULL OR LENGTH(TRIM(${cols.localCol})) != 10)` +
    ` AND ${cols.utcCol} IS NOT NULL AND ${cols.utcCol} < ?)` +
    ` OR (${cols.utcCol} IS NULL AND ${cols.localCol} IS NOT NULL` +
    ` AND LENGTH(TRIM(${cols.localCol})) > 10 AND REPLACE(TRIM(${cols.localCol}), ' ', 'T') < ?))`;
  return `(r.priority_code = 'critique' OR (${activeGuard} AND ${dateOverdueExpr}))`;
}

function buildBaseWhereClauses(
  query: PaginatedRecordsQuery,
  critiqueCtx: CritiqueDynamicSqlContext
): { readonly where: string[]; readonly params: SqlBindValue[] } {
  const where: string[] = ['r.deleted_at IS NULL'];
  const params: SqlBindValue[] = [];

  if (query.carnetIds !== undefined) {
    where.push(`r.owner_carnet_id IN (${query.carnetIds.map(() => '?').join(', ')})`);
    params.push(...query.carnetIds);
  } else if (query.ownerCarnetId === null) {
    where.push('r.owner_carnet_id IS NULL');
  } else {
    where.push('r.owner_carnet_id = ?');
    params.push(query.ownerCarnetId);
  }

  if (query.kind !== undefined) {
    where.push('r.kind = ?');
    params.push(query.kind);
  } else if (typeof query.tableId === 'string' && query.tableId.trim().length > 0) {
    const trimmed = query.tableId.trim();
    where.push('r.kind = ?');
    params.push(trimmed.startsWith('tbl_') ? trimmed : `tbl_${trimmed}`);
  }

  if (query.parentId === null) {
    where.push('r.parent_id IS NULL');
  } else if (query.parentId !== undefined) {
    where.push('r.parent_id = ?');
    params.push(query.parentId);
  }

  if (!query.includeArchived) where.push('r.archived_at_ms IS NULL');
  if (query.onlyTrashed === true) {
    where.push("(r.trashed_at_ms IS NOT NULL OR r.status_code = 'supprime')");
  } else if (!query.includeTrashed) {
    where.push("(r.trashed_at_ms IS NULL AND r.status_code != 'supprime')");
  }

  if (query.statusFilter && query.statusFilter.length > 0) {
    where.push(`r.status_code IN (${query.statusFilter.map(() => '?').join(', ')})`);
    params.push(...query.statusFilter);
  }
  if (query.excludeStatuses && query.excludeStatuses.length > 0) {
    where.push(`r.status_code NOT IN (${query.excludeStatuses.map(() => '?').join(', ')})`);
    params.push(...query.excludeStatuses);
  }

  if (query.priorityFilter && query.priorityFilter.length > 0) {
    const prioOr: string[] = [];
    const regularPrios: string[] = [];
    for (const item of query.priorityFilter) {
      if (item === 'none') {
        prioOr.push('r.priority_code IS NULL');
      } else if (item === 'critique_dynamic') {
        prioOr.push(buildCritiqueDynamicSqlClause(critiqueCtx, params));
      } else if (VALID_PRIORITY_CODES.has(item)) {
        regularPrios.push(item);
      }
    }
    if (regularPrios.length > 0) {
      prioOr.push(`r.priority_code IN (${regularPrios.map(() => '?').join(', ')})`);
      params.push(...regularPrios);
    }
    where.push(prioOr.length > 0 ? `(${prioOr.join(' OR ')})` : '1 = 0');
  }

  if (query.dateRange) {
    const dateClause = buildDateRangeClause(query.dateRange, params);
    if (dateClause) where.push(dateClause);
  }
  if (query.hasReminders === true) where.push("r.reminders_json != '[]'");
  if (query.onlyRecurring === true) {
    where.push('r.facets_json LIKE ?');
    params.push('%"recurrences"%');
  }
  if (query.onlyVaultScope === true) where.push('r.vault_scope IS NOT NULL');

  return { where, params };
}

/**
 * Lecture `O(1)` d'une occurrence matérialisée via l'index unique partiel
 * `idx_records_recurrence_origin` (`I.7`). Retourne `null` si `originKey` est vide ou absent.
 */
export function getRecordByRecurrenceOriginKey(
  driver: SqlStorageDriver,
  ownerCarnetId: UUIDv7 | null,
  originKey: string,
  opts?: { readonly includeDeleted?: boolean }
): CanonicalRecord | null {
  const safeOriginKey = typeof originKey === 'string' ? originKey.trim() : '';
  if (safeOriginKey.length === 0) return null;

  const where: string[] = ownerCarnetId === null ? ['owner_carnet_id IS NULL'] : ['owner_carnet_id = ?'];
  const params: SqlBindValue[] = ownerCarnetId === null ? [] : [ownerCarnetId];
  where.push('recurrence_origin_key = ?');
  params.push(safeOriginKey);
  if (!opts?.includeDeleted) where.push('deleted_at IS NULL');

  const row = driver.queryOne<SqlRow>(
    `SELECT * FROM records WHERE ${where.join(' AND ')} LIMIT 1;`,
    params
  );
  return row ? rowToCanonicalRecord(row) : null;
}

/**
 * Exécute une requête paginée stricte (`1..80` l.) en 3 voies (`I.3`) :
 * - Voie 1 : SQL paramétré + jointure `derived_fts` (`FTS5`) directe hors coffre ;
 * - Voie 2 : SQL paramétré + `searchQueryMatcher` en RAM (booléen / phrases / filtres facettes) ;
 * - Voie 3 : Étanchéité `vault_scope` (exclusion stricte si `vaultLocked !== false`, RAM si `false`).
 */
export function queryRecordsPage(
  driver: SqlStorageDriver,
  query: PaginatedRecordsQuery
): PaginatedRecordsPage {
  const limit = clampPageLimit(query.limit);
  const offset = Math.max(0, Number.isFinite(query.offset) ? Math.trunc(query.offset) : 0);
  const rawSearch = typeof query.searchQuery === 'string' ? query.searchQuery.trim() : '';
  const hasSearch = rawSearch.length > 0;
  const vaultLockedFlag = query.vaultLocked === true;
  const allowVaultSearch = query.vaultLocked === false;

  if (query.carnetIds !== undefined && query.carnetIds.length === 0) {
    return makePage([], 0, offset, vaultLockedFlag);
  }
  if (hasSearch && !allowVaultSearch && query.onlyVaultScope === true) {
    return makePage([], 0, offset, vaultLockedFlag);
  }

  const isRegexSearch = hasSearch && query.searchMode === 'regex';
  const caseSensitive = query.searchCaseSensitive === true;
  const compiledRegex = isRegexSearch
    ? compileSafeRegexQuery(rawSearch, { caseSensitive })
    : null;
  if (isRegexSearch && (!compiledRegex || !compiledRegex.ok || compiledRegex.isEmpty)) {
    return makePage([], 0, offset, vaultLockedFlag);
  }

  const compiled =
    hasSearch && !isRegexSearch
      ? compileSearchQuery(rawSearch, { caseSensitive })
      : null;
  if (hasSearch && !isRegexSearch && (!compiled || compiled.isEmpty)) {
    return makePage([], 0, offset, vaultLockedFlag);
  }

  const normalizedPrimaryDateField = normalizePrimaryDateField(query.primaryDateField);
  const nowMs =
    typeof query.nowUtcMs === 'number' && Number.isFinite(query.nowUtcMs)
      ? Math.trunc(query.nowUtcMs)
      : Date.now();
  const todayIso = formatLocalDateOnlyFromMs(nowMs);
  const nowLocalIso = formatLocalDateTimeFromMs(nowMs);

  const { where, params } = buildBaseWhereClauses(query, {
    primaryDateField: normalizedPrimaryDateField,
    nowMs,
    todayIso,
    nowLocalIso,
  });
  if (hasSearch && !allowVaultSearch) where.push('r.vault_scope IS NULL');

  const wantedCategories =
    query.categoryIds && query.categoryIds.length > 0 ? new Set(query.categoryIds) : null;
  const hasFacetFilters =
    query.facetFilters !== undefined && Object.keys(query.facetFilters).length > 0;
  const sortFacetKey =
    typeof query.sortFacetKey === 'string' ? query.sortFacetKey.trim() : '';
  const needsFacetSort = query.sortBy === 'facet' && sortFacetKey.length > 0;
  const hasCritiqueDynamic = query.priorityFilter?.includes('critique_dynamic') === true;
  const needsCustomCritiqueDynamicRam =
    hasCritiqueDynamic && normalizedPrimaryDateField.startsWith('custom:');
  const needsRamFilter =
    wantedCategories !== null ||
    query.onlyRecurring === true ||
    hasFacetFilters ||
    needsFacetSort ||
    needsCustomCritiqueDynamicRam;
  const orderBySql = buildOrderBySql(query);

  if (!hasSearch && !needsRamFilter) {
    return runPaginatedSql(driver, '', where.join(' AND '), params, orderBySql, limit, offset, vaultLockedFlag);
  }

  const canUseDirectFts =
    hasSearch &&
    !isRegexSearch &&
    !caseSensitive &&
    compiled !== null &&
    compiled.isSimpleFtsCompatible &&
    !allowVaultSearch &&
    !needsRamFilter &&
    query.searchMode !== 'boolean';

  if (canUseDirectFts && compiled) {
    const ftsExpr = buildFts5MatchFromTerms(extractFts5SafeTerms(compiled));
    if (ftsExpr) {
      return runPaginatedSql(
        driver,
        'INNER JOIN derived_fts f ON f.record_id = r.id',
        [...where, 'derived_fts MATCH ?'].join(' AND '),
        [...params, ftsExpr],
        orderBySql,
        limit,
        offset,
        vaultLockedFlag
      );
    }
  }

  let joinSql = '';
  if (hasSearch && !isRegexSearch && compiled && !allowVaultSearch) {
    const conjunctiveTerms = new Set<string>();
    collectConjunctiveFtsTerms(compiled.ast, new Set(extractFts5SafeTerms(compiled)), conjunctiveTerms);
    const preFilterExpr = buildFts5MatchFromTerms(Array.from(conjunctiveTerms));
    if (preFilterExpr) {
      joinSql = 'INNER JOIN derived_fts f ON f.record_id = r.id';
      where.push('derived_fts MATCH ?');
      params.push(preFilterExpr);
    }
  }

  const candidates = driver
    .query<SqlRow>(`SELECT r.* FROM records r ${joinSql} WHERE ${where.join(' AND ')} ORDER BY ${orderBySql};`, params)
    .map(rowToCanonicalRecord);

  const filtered = candidates.filter((record) => {
    if (query.onlyRecurring === true && !isRecordRecurring(record)) return false;
    if (wantedCategories && !matchesCategoryIds(record, wantedCategories)) return false;
    if (hasFacetFilters && query.facetFilters && !matchesFacetFilters(record, query.facetFilters)) return false;
    if (
      needsCustomCritiqueDynamicRam &&
      query.priorityFilter &&
      !matchesPriorityFilterWithPrimaryDate(
        record,
        query.priorityFilter,
        normalizedPrimaryDateField,
        nowMs,
        todayIso
      )
    ) {
      return false;
    }
    if (hasSearch) {
      if (!allowVaultSearch && record.vaultScope !== null) return false;
      const haystack = buildRecordSearchHaystack(record);
      if (isRegexSearch && compiledRegex) {
        if (!matchesSafeRegexQuery(compiledRegex, haystack)) return false;
      } else if (compiled) {
        if (!matchesCompiledSearch(compiled, haystack)) return false;
      }
    }
    return true;
  });

  if (needsFacetSort) {
    const sortDir = query.sortDirection === 'desc' ? 'desc' : 'asc';
    filtered.sort((a, b) => compareRecordsByFacet(a, b, sortFacetKey, sortDir));
  }

  return makePage(filtered.slice(offset, offset + limit), filtered.length, offset, vaultLockedFlag);
}
