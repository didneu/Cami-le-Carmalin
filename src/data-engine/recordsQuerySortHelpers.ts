/**
 * @file src/data-engine/recordsQuerySortHelpers.ts
 * @description Helpers purs de résolution des catalogues Carnet (libellés résolus `Q12` &
 *   garde `prioritesEnabled` `C3-15`), filtres rapides V1 (`overdue`, `today`, `this_week`,
 *   `this_month`, `onlyDuplicates`, `hasMedia`) et tri multi-critères empilé (`Q13` / `C3-8`).
 *   Compatible `tsconfig.worker.json` (zéro DOM, DAG `data-engine` strict).
 */

import type { JsonObject, JsonValue, PriorityCode, SystemStatusCode } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type {
  PaginatedQuickDateFilter,
  PaginatedRecordsQuery,
  PaginatedSortField,
  RecordSortCriterion,
  RecurrenceAnchorKey,
} from '../contracts/workerQueries.ts';
import {
  isRecordOverdue,
  readRecordPrimaryDateIso,
  resolveEffectivePriorityForCarnet,
} from '../compute/primaryDateMath.ts';
import { isPlainJsonObject } from './hlcFieldMerger.ts';
import type { SqlBindValue, SqlStorageDriver } from './sqlDriver.ts';
import { safeParseJson } from './syncJournalWriter.ts';

export const STATUS_LABELS_FR: Readonly<Record<SystemStatusCode, string>> = {
  active: 'Activé',
  nouveau: 'Nouveau',
  en_attente: 'En attente',
  bloque: 'Bloqué',
  reporte: 'Reporté',
  termine: 'Terminé',
  archivable: 'Archivable',
  supprime: 'Supprimé',
};

export const PRIORITY_LABELS_FR: Readonly<Record<PriorityCode, string>> = {
  faible: 'Faible',
  normale: 'Normale',
  important: 'Important',
  urgent: 'Urgent',
  critique: 'Critique',
  super: 'Super Critique',
};

const PRIORITY_RANK_MAP: Readonly<Record<PriorityCode, number>> = {
  super: 6,
  critique: 5,
  urgent: 4,
  important: 3,
  normale: 2,
  faible: 1,
};

const STATUS_RANK_MAP: Readonly<Record<SystemStatusCode, number>> = {
  nouveau: 1,
  active: 2,
  en_attente: 3,
  bloque: 4,
  reporte: 5,
  termine: 6,
  archivable: 7,
  supprime: 8,
};

export interface CarnetQuerySpaceMeta {
  readonly prioritesEnabled: boolean;
  readonly categoryLabels: ReadonlyMap<string, string>;
  readonly categoryLabelsByFacet: ReadonlyMap<string, ReadonlyMap<string, string>>;
  readonly priorityLabels: ReadonlyMap<string, string>;
  readonly statusLabels: ReadonlyMap<string, string>;
}

const DEFAULT_SPACE_META: CarnetQuerySpaceMeta = {
  prioritesEnabled: true,
  categoryLabels: new Map(),
  categoryLabelsByFacet: new Map(),
  priorityLabels: new Map(),
  statusLabels: new Map(),
};

function readLabelFromObject(obj: JsonObject): string | null {
  for (const key of ['label', 'name', 'shortLabel']) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  }
  return null;
}

function collectListLabels(raw: JsonValue | undefined, target: Map<string, string>): void {
  if (!Array.isArray(raw)) return;
  for (const item of raw) {
    if (!isPlainJsonObject(item) || typeof item.id !== 'string' || !item.id.trim()) continue;
    const label = readLabelFromObject(item);
    if (label) target.set(item.id.trim(), label);
  }
}

function parseSpaceMetaFromPayload(payload: JsonObject): CarnetQuerySpaceMeta {
  const prioritesEnabled = Array.isArray(payload.enabledModules)
    ? payload.enabledModules.some(
        (m) => typeof m === 'string' && (m === 'priorites' || m.startsWith('priorites:'))
      )
    : true;

  const categoryLabels = new Map<string, string>();
  const categoryLabelsByFacet = new Map<string, Map<string, string>>();
  for (const [key, val] of Object.entries(payload)) {
    if (key !== 'categories' && !key.startsWith('categories:')) continue;
    const perFacet = new Map<string, string>();
    if (Array.isArray(val)) {
      collectListLabels(val, perFacet);
    } else if (isPlainJsonObject(val)) {
      collectListLabels(val.items, perFacet);
    }
    if (perFacet.size > 0) {
      categoryLabelsByFacet.set(key, perFacet);
      for (const [cid, lbl] of perFacet.entries()) {
        if (!categoryLabels.has(cid)) categoryLabels.set(cid, lbl);
      }
    }
  }

  const priorityLabels = new Map<string, string>();
  if (prioritesEnabled) {
    collectListLabels(payload.customPriorities, priorityLabels);
    if (isPlainJsonObject(payload.priorites)) {
      collectListLabels(payload.priorites.customPriorities, priorityLabels);
      collectListLabels(payload.priorites.items, priorityLabels);
    }
  }

  const statusLabels = new Map<string, string>();
  collectListLabels(payload.customStatuses, statusLabels);
  if (isPlainJsonObject(payload.statuts)) {
    collectListLabels(payload.statuts.customStatuses, statusLabels);
    collectListLabels(payload.statuts.items, statusLabels);
  }

  return { prioritesEnabled, categoryLabels, categoryLabelsByFacet, priorityLabels, statusLabels };
}

/** Charge les métadonnées de catalogues & brique `priorites` des Carnets interrogés. */
export function loadSpaceMetaMapForQuery(
  driver: SqlStorageDriver,
  query: PaginatedRecordsQuery
): Map<string, CarnetQuerySpaceMeta> {
  const ids: string[] = [];
  if (query.carnetIds && query.carnetIds.length > 0) {
    ids.push(...query.carnetIds);
  } else if (typeof query.ownerCarnetId === 'string' && query.ownerCarnetId.trim().length > 0) {
    ids.push(query.ownerCarnetId.trim());
  }
  const map = new Map<string, CarnetQuerySpaceMeta>();
  if (ids.length === 0) return map;

  const placeholders = ids.map(() => '?').join(', ');
  const rows = driver.query<{ id: string; payload_json: string }>(
    `SELECT id, payload_json FROM spaces WHERE deleted_at IS NULL AND id IN (${placeholders});`,
    ids as SqlBindValue[]
  );
  for (const row of rows) {
    const payload = safeParseJson<JsonObject>(row.payload_json, {});
    map.set(String(row.id), parseSpaceMetaFromPayload(payload));
  }
  return map;
}

export function resolveRecordSpaceMeta(
  record: CanonicalRecord,
  spaceMetaMap: ReadonlyMap<string, CarnetQuerySpaceMeta>
): CarnetQuerySpaceMeta {
  if (record.ownerCarnetId) {
    const found = spaceMetaMap.get(record.ownerCarnetId);
    if (found) return found;
  }
  return DEFAULT_SPACE_META;
}

/** Normalise les alias de champ de tri (`start`/`due`/`updated`) vers leurs noms canoniques. */
export function normalizeSortField(field: PaginatedSortField | undefined): PaginatedSortField {
  switch (field) {
    case 'start':
      return 'start_local';
    case 'due':
      return 'due_local';
    case 'updated':
      return 'updated_at';
    default:
      return field ?? 'rank';
  }
}

/** Résout la pile effective de critères de tri (`sortCriteria[]` prioritaire sur `sortBy`). */
export function resolveEffectiveSortCriteria(
  query: PaginatedRecordsQuery
): readonly RecordSortCriterion[] {
  if (query.sortCriteria && query.sortCriteria.length > 0) {
    return query.sortCriteria.map((c) => ({
      field: normalizeSortField(c.field),
      direction: c.direction === 'desc' ? 'desc' : 'asc',
      ...(typeof c.facetKey === 'string' && c.facetKey.trim().length > 0
        ? { facetKey: c.facetKey.trim() }
        : {}),
    }));
  }
  const field = normalizeSortField(query.sortBy);
  const direction = query.sortDirection ?? (field === 'priority' ? 'desc' : 'asc');
  const facetKey = typeof query.sortFacetKey === 'string' ? query.sortFacetKey.trim() : '';
  return [
    {
      field,
      direction: direction === 'desc' ? 'desc' : 'asc',
      ...(facetKey ? { facetKey } : {}),
    },
  ];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocalYmd(d: Date): string {
  return `${String(d.getFullYear()).padStart(4, '0')}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function computeLocalWeekBounds(nowMs: number): { readonly startIso: string; readonly endIso: string } {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const base = new Date(safeMs);
  const localMidnight = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const dayOfWeek = localMidnight.getDay(); // 0=Dim .. 6=Sam
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(localMidnight.getFullYear(), localMidnight.getMonth(), localMidnight.getDate() + offsetToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return { startIso: formatLocalYmd(monday), endIso: formatLocalYmd(sunday) };
}

/** Évalue les 4 filtres rapides calendaires V1 (`overdue`, `today`, `this_week`, `this_month`). */
export function matchesQuickDateFilter(
  record: CanonicalRecord,
  quickFilter: PaginatedQuickDateFilter,
  primaryDateField: RecurrenceAnchorKey,
  nowMs: number,
  todayIso: string
): boolean {
  if (quickFilter === 'overdue') {
    return isRecordOverdue(record, primaryDateField, nowMs, todayIso);
  }
  const iso = readRecordPrimaryDateIso(record, primaryDateField);
  if (!iso || iso.length < 10) return false;
  const dateOnly = iso.slice(0, 10);
  if (quickFilter === 'today') {
    return dateOnly === todayIso;
  }
  if (quickFilter === 'this_week') {
    const { startIso, endIso } = computeLocalWeekBounds(nowMs);
    return dateOnly >= startIso && dateOnly <= endIso;
  }
  // this_month
  return dateOnly.slice(0, 7) === todayIso.slice(0, 7);
}

/** Normalise un titre pour la détection de doublons (parité V1, sans import hors DAG). */
export function normalizeDuplicateTitleKey(rawTitle: string): string {
  return rawTitle
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isEligibleForDuplicateDetection(record: CanonicalRecord, allowVaultSearch: boolean): boolean {
  if (!allowVaultSearch && record.vaultScope !== null) return false;
  if (record.deletedAt !== null || record.trashedAtMs !== null || record.archivedAtMs !== null) {
    return false;
  }
  if (record.statusCode === 'termine' || record.statusCode === 'supprime') return false;
  return true;
}

/** Retourne l'ensemble des clés de titre apparaissant au moins 2 fois parmi les candidats actifs. */
export function collectDuplicateTitleKeys(
  records: readonly CanonicalRecord[],
  allowVaultSearch: boolean
): Set<string> {
  const counts = new Map<string, number>();
  for (const record of records) {
    if (!isEligibleForDuplicateDetection(record, allowVaultSearch)) continue;
    const key = normalizeDuplicateTitleKey(record.title);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const dupKeys = new Set<string>();
  for (const [key, count] of counts.entries()) {
    if (count >= 2) dupKeys.add(key);
  }
  return dupKeys;
}

/** Vérifie si une fiche appartient aux doublons de titre détectés. */
export function isRecordInDuplicateKeys(
  record: CanonicalRecord,
  duplicateKeys: ReadonlySet<string>,
  allowVaultSearch: boolean
): boolean {
  if (!isEligibleForDuplicateDetection(record, allowVaultSearch)) return false;
  const key = normalizeDuplicateTitleKey(record.title);
  return key.length > 0 && duplicateKeys.has(key);
}

/** Charge les identifiants des fiches liées à un média actif dans `links` / `media_blobs`. */
export function loadMediaLinkedRecordIds(driver: SqlStorageDriver): Set<string> {
  const rows = driver.query<{ source_id: string }>(
    `SELECT DISTINCT l.source_id
     FROM links l
     LEFT JOIN media_blobs m ON m.id = l.target_id
     WHERE l.deleted_at IS NULL
       AND (
         (m.id IS NOT NULL AND m.deleted_at IS NULL)
         OR l.relation_type = 'attachment'
         OR l.relation_type LIKE 'media%'
       );`
  );
  return new Set(rows.map((r) => String(r.source_id)));
}

function hasNonEmptyMediaValue(val: JsonValue | undefined): boolean {
  if (val === undefined || val === null || val === false) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (typeof val === 'number') return Number.isFinite(val) && val > 0;
  if (Array.isArray(val)) return val.length > 0;
  if (isPlainJsonObject(val)) {
    for (const k of ['items', 'mediaIds', 'blobIds', 'attachments', 'files']) {
      if (hasNonEmptyMediaValue(val[k])) return true;
    }
    return Object.keys(val).length > 0 && val.enabled !== false && val.count !== 0;
  }
  return false;
}

/** Détermine si une fiche porte au moins un média (lien `media_blobs` ou facette média). */
export function recordHasMedia(
  record: CanonicalRecord,
  mediaLinkedIds: ReadonlySet<string>
): boolean {
  if (mediaLinkedIds.has(record.id)) return true;
  for (const key of ['media', 'medias', 'attachments', 'pieces_jointes']) {
    if (hasNonEmptyMediaValue(record.facets[key])) return true;
  }
  if (isPlainJsonObject(record.facets.core)) {
    for (const key of ['mediaIds', 'attachments', 'media']) {
      if (hasNonEmptyMediaValue(record.facets.core[key])) return true;
    }
  }
  return false;
}

function extractRecordDurationMinutes(record: CanonicalRecord): number | null {
  const facet = record.facets.durees;
  if (!isPlainJsonObject(facet)) return null;
  for (const key of ['plannedMinutes', 'actualMinutes', 'durationMinutes', 'minutes']) {
    const raw = facet[key];
    if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) return raw;
  }
  return null;
}

function extractPrimaryCategoryLabel(
  record: CanonicalRecord,
  meta: CarnetQuerySpaceMeta,
  facetKey?: string
): string | null {
  const entries = facetKey
    ? (isPlainJsonObject(record.facets[facetKey]) ? [[facetKey, record.facets[facetKey]] as const] : [])
    : Object.entries(record.facets).filter(
        ([k, v]) => isPlainJsonObject(v) && (k === 'categories' || k.startsWith('categories:'))
      );

  const labels: string[] = [];
  for (const [key, rawObj] of entries) {
    const obj = rawObj as JsonObject;
    const ids: string[] = [];
    if (typeof obj.categoryId === 'string' && obj.categoryId.trim()) ids.push(obj.categoryId.trim());
    if (typeof obj.value === 'string' && obj.value.trim()) ids.push(obj.value.trim());
    for (const arr of [obj.categoryIds, obj.ids, obj.values]) {
      if (Array.isArray(arr)) {
        for (const it of arr) {
          if (typeof it === 'string' && it.trim()) ids.push(it.trim());
        }
      }
    }
    const perFacet = meta.categoryLabelsByFacet.get(key);
    for (const id of ids) {
      labels.push((perFacet?.get(id) ?? meta.categoryLabels.get(id) ?? id).toLowerCase());
    }
  }
  if (labels.length === 0) return null;
  labels.sort();
  return labels[0];
}

function compareNullableStrings(
  left: string | null,
  right: string | null,
  dir: 'asc' | 'desc'
): number {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  const cmp = left < right ? -1 : left > right ? 1 : 0;
  return dir === 'desc' ? -cmp : cmp;
}

function compareNullableNumbers(
  left: number | null,
  right: number | null,
  dir: 'asc' | 'desc'
): number {
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  const cmp = left - right;
  return dir === 'desc' ? -cmp : cmp;
}

function compareStr(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export interface MultiSortContext {
  readonly primaryDateField: RecurrenceAnchorKey;
  readonly nowMs: number;
  readonly todayIso: string;
  readonly spaceMetaMap: ReadonlyMap<string, CarnetQuerySpaceMeta>;
  readonly readFacetValue: (record: CanonicalRecord, facetKey: string) => string | number | boolean | null;
}

function compareSingleCriterion(
  left: CanonicalRecord,
  right: CanonicalRecord,
  criterion: RecordSortCriterion,
  ctx: MultiSortContext
): number {
  const dir = criterion.direction === 'desc' ? 'desc' : 'asc';
  const field = normalizeSortField(criterion.field);

  switch (field) {
    case 'primary_date': {
      const lIso = readRecordPrimaryDateIso(left, ctx.primaryDateField);
      const rIso = readRecordPrimaryDateIso(right, ctx.primaryDateField);
      return compareNullableStrings(lIso, rIso, dir);
    }
    case 'start_local':
      return compareNullableStrings(left.startLocal, right.startLocal, dir);
    case 'due_local':
      return compareNullableStrings(left.dueLocal, right.dueLocal, dir);
    case 'end_local':
      return compareNullableStrings(left.endLocal, right.endLocal, dir);
    case 'priority': {
      const lMeta = resolveRecordSpaceMeta(left, ctx.spaceMetaMap);
      const rMeta = resolveRecordSpaceMeta(right, ctx.spaceMetaMap);
      const lEff = resolveEffectivePriorityForCarnet(left, ctx.primaryDateField, ctx.nowMs, ctx.todayIso, {
        prioritiesEnabled: lMeta.prioritesEnabled,
      });
      const rEff = resolveEffectivePriorityForCarnet(right, ctx.primaryDateField, ctx.nowMs, ctx.todayIso, {
        prioritiesEnabled: rMeta.prioritesEnabled,
      });
      const lRank = lEff ? (PRIORITY_RANK_MAP[lEff] ?? 0) : null;
      const rRank = rEff ? (PRIORITY_RANK_MAP[rEff] ?? 0) : null;
      return compareNullableNumbers(lRank, rRank, dir);
    }
    case 'status': {
      const lRank = STATUS_RANK_MAP[left.statusCode] ?? 9;
      const rRank = STATUS_RANK_MAP[right.statusCode] ?? 9;
      const cmp = lRank - rRank;
      return dir === 'desc' ? -cmp : cmp;
    }
    case 'categorie': {
      const lMeta = resolveRecordSpaceMeta(left, ctx.spaceMetaMap);
      const rMeta = resolveRecordSpaceMeta(right, ctx.spaceMetaMap);
      const lCat = extractPrimaryCategoryLabel(left, lMeta, criterion.facetKey);
      const rCat = extractPrimaryCategoryLabel(right, rMeta, criterion.facetKey);
      return compareNullableStrings(lCat, rCat, dir);
    }
    case 'duree': {
      const lDur = extractRecordDurationMinutes(left);
      const rDur = extractRecordDurationMinutes(right);
      return compareNullableNumbers(lDur, rDur, dir);
    }
    case 'title': {
      const cmp = compareStr(left.title.toLowerCase(), right.title.toLowerCase());
      return dir === 'desc' ? -cmp : cmp;
    }
    case 'created_at': {
      const cmp = left.createdAtMs - right.createdAtMs;
      return dir === 'desc' ? -cmp : cmp;
    }
    case 'updated_at': {
      const cmp = left.updatedAtMs - right.updatedAtMs;
      return dir === 'desc' ? -cmp : cmp;
    }
    case 'facet': {
      if (!criterion.facetKey) return 0;
      const lVal = ctx.readFacetValue(left, criterion.facetKey);
      const rVal = ctx.readFacetValue(right, criterion.facetKey);
      if (lVal === null && rVal === null) return 0;
      if (lVal === null) return 1;
      if (rVal === null) return -1;
      let cmp = 0;
      if (typeof lVal === 'number' && typeof rVal === 'number') {
        cmp = lVal - rVal;
      } else if (typeof lVal === 'boolean' && typeof rVal === 'boolean') {
        cmp = Number(lVal) - Number(rVal);
      } else {
        cmp = compareStr(String(lVal).toLowerCase(), String(rVal).toLowerCase());
      }
      return dir === 'desc' ? -cmp : cmp;
    }
    default: {
      const cmp = compareStr(left.rankKey, right.rankKey);
      return dir === 'desc' ? -cmp : cmp;
    }
  }
}

/** Compare deux fiches selon une pile ordonnée de critères (`sortCriteria[]`, tie-break déterministe). */
export function compareRecordsByCriteria(
  left: CanonicalRecord,
  right: CanonicalRecord,
  criteria: readonly RecordSortCriterion[],
  ctx: MultiSortContext
): number {
  for (const criterion of criteria) {
    const cmp = compareSingleCriterion(left, right, criterion, ctx);
    if (cmp !== 0) return cmp;
  }
  if (criteria.length === 1 && normalizeSortField(criteria[0].field) === 'end_local') {
    const updCmp = right.updatedAtMs - left.updatedAtMs;
    if (updCmp !== 0) return updCmp;
  }
  const rankCmp = compareStr(left.rankKey, right.rankKey);
  if (rankCmp !== 0) return rankCmp;
  return compareStr(left.id, right.id);
}
