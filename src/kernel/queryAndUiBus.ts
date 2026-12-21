/**
 * @file src/kernel/queryAndUiBus.ts
 * @description Bus déclaratifs de lecture/navigation du Micro-Noyau (`src/kernel/`) :
 *   - `QueryBus` : compteur monotone anti-course `requestSeq`, plafond `30..80`,
 *     étanchéité stricte `vault_scope` Cloud IA (`Arbitrage n°29`) et `getSchemaSummary` ;
 *   - `UiActionBus` & `AppContextSnapshot` : routage déclaratif d'actions d'interface
 *     et observation réactive immuable du contexte courant.
 */
import type { SupportedLocale, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type {
  AppContextSnapshot, QueryAccessOptions, QueryBusContract, QueryLinksRequest,
  QueryRecordsRequest, QueryRecordsResponse, QuerySchemaSummary, UiAction, UiActionBusContract,
} from '../contracts/aiPilot.ts';
import type { DataDictionaryEntry, FieldDefinition, FieldType } from '../contracts/extensibility.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace, SpaceKind } from '../contracts/store.ts';
import type { PaginatedRecordsPage, PaginatedRecordsQuery } from '../contracts/workers.ts';
import type { DataDictionaryRegistry } from '../i18n/dataDictionary.ts';

export const MIN_QUERY_PAGE_LIMIT = 30;
export const DEFAULT_QUERY_PAGE_LIMIT = 50;
export const MAX_QUERY_PAGE_LIMIT = 80;

const VALID_FIELD_TYPES: ReadonlySet<string> = new Set<FieldType>([
  'text', 'long_text', 'number', 'money_cents', 'date', 'datetime', 'boolean', 'select',
  'multi_select', 'url', 'email', 'phone', 'address',
  'media', 'sensor_measure', 'relation', 'lookup', 'rollup', 'formula',
]);

/** Port d'accès données en lecture seule satisfait nativement par `DataWorkerClient`. */
export interface QueryBusDataPort {
  queryRecords(query: PaginatedRecordsQuery): Promise<{ readonly page: PaginatedRecordsPage }>;
  getRecord(recordId: UUIDv7, includeDeleted?: boolean): Promise<{ readonly record: CanonicalRecord | null }>;
  getSpace(spaceId: UUIDv7 | 'app_global_preferences', includeDeleted?: boolean): Promise<{ readonly space: CanonicalSpace | null }>;
  listSpaces(spaceKind?: SpaceKind, includeDeleted?: boolean): Promise<{ readonly spaces: readonly CanonicalSpace[] }>;
  queryLinks(params: {
    readonly recordId: UUIDv7;
    readonly direction?: 'outgoing' | 'incoming' | 'both';
    readonly relationType?: string;
    readonly scopeCarnetId?: UUIDv7 | null;
    readonly includeDeleted?: boolean;
  }): Promise<{ readonly links: readonly CanonicalLink[]; readonly incomingCount: number }>;
}

/** Options étendues compatibles `QueryAccessOptions` avec liste opt-in coffre. */
export interface QueryAccessWithOptIn extends QueryAccessOptions {
  readonly allowVaultOptInCarnetIds?: readonly UUIDv7[];
}

export interface QueryBusOptions {
  readonly dataPort: QueryBusDataPort;
  readonly dataDictionary?: Pick<DataDictionaryRegistry, 'listEntries'>;
  readonly isCarnetVaultEncrypted?: (carnetId: UUIDv7) => boolean;
}

export interface QueryBus extends QueryBusContract {
  nextRequestSeq(): number;
  getLatestRequestSeq(): number;
  getRecord(recordId: UUIDv7, opts?: QueryAccessWithOptIn): Promise<CanonicalRecord | null>;
  getSpace(spaceId: UUIDv7 | 'app_global_preferences', opts?: QueryAccessWithOptIn): Promise<CanonicalSpace | null>;
  listSpaces(kind?: SpaceKind, opts?: QueryAccessWithOptIn): Promise<readonly CanonicalSpace[]>;
}

/** Instantané initial par défaut de l'application (`AppContextSnapshot`). */
export const DEFAULT_APP_CONTEXT_SNAPSHOT: AppContextSnapshot = {
  activeCarnetId: null,
  activeCarnetName: null,
  activeTableId: null,
  activeViewId: null,
  selectedRecordIds: [],
  searchQuery: '',
  statusFilter: [],
  readOnly: false,
  isVaultLocked: false,
  locale: 'fr' as SupportedLocale,
  aiReadOnlyMode: false,
  aiCapabilityEnabled: false,
};

export type UiActionBus = UiActionBusContract;
type UiActionHandler<K extends UiAction['kind']> = (
  action: Extract<UiAction, { readonly kind: K }>
) => void | boolean | Promise<void | boolean>;

/** Borne strictement toute pagination `queryRecords` dans `[30, 80]`. */
export function clampQueryPageLimit(limit?: number): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) return DEFAULT_QUERY_PAGE_LIMIT;
  return Math.min(MAX_QUERY_PAGE_LIMIT, Math.max(MIN_QUERY_PAGE_LIMIT, Math.trunc(limit)));
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

const isCloudAiRequest = (opts?: QueryAccessOptions): boolean =>
  opts?.actorKind === 'ai' && opts?.cloudContext === true;

/** Vérifie si un espace Carnet possède un coffre-fort (`vaultKeyRing` / `vault_keys` / drapeau coffre). */
export function isSpaceVaultEncrypted(
  space: CanonicalSpace | null | undefined,
  isCarnetVaultEncrypted?: (carnetId: UUIDv7) => boolean
): boolean {
  if (!space) return false;
  if (isCarnetVaultEncrypted?.(space.id) === true) return true;
  const directKeyRing = (space as unknown as { readonly vaultKeyRing?: unknown }).vaultKeyRing;
  if (directKeyRing !== undefined && directKeyRing !== null) return true;
  const p = space.payload;
  if (!isPlainObject(p)) return false;
  return Boolean(
    p.vaultKeyRing ?? p.vault_keys ?? p.vaultKeys ?? p.vault_scope ?? p.vaultScope ??
      (p.isEncrypted === true || p.encrypted === true)
  );
}

function buildSanitizedPaginatedQuery(req: QueryRecordsRequest): PaginatedRecordsQuery {
  const offset = typeof req.offset === 'number' && Number.isFinite(req.offset) ? Math.max(0, Math.trunc(req.offset)) : 0;
  return {
    ownerCarnetId: req.ownerCarnetId,
    ...(req.kind !== undefined ? { kind: req.kind } : {}),
    ...(req.parentId !== undefined ? { parentId: req.parentId } : {}),
    ...(req.includeArchived !== undefined ? { includeArchived: req.includeArchived } : {}),
    ...(req.includeTrashed !== undefined ? { includeTrashed: req.includeTrashed } : {}),
    ...(req.onlyTrashed !== undefined ? { onlyTrashed: req.onlyTrashed } : {}),
    ...(req.searchQuery !== undefined ? { searchQuery: req.searchQuery } : {}),
    ...(req.searchMode !== undefined ? { searchMode: req.searchMode } : {}),
    ...(req.searchCaseSensitive !== undefined ? { searchCaseSensitive: req.searchCaseSensitive } : {}),
    ...(req.statusFilter !== undefined ? { statusFilter: [...req.statusFilter] } : {}),
    ...(req.carnetIds !== undefined ? { carnetIds: [...req.carnetIds] } : {}),
    ...(req.tableId !== undefined ? { tableId: req.tableId } : {}),
    ...(req.excludeStatuses !== undefined ? { excludeStatuses: [...req.excludeStatuses] } : {}),
    ...(req.priorityFilter !== undefined ? { priorityFilter: [...req.priorityFilter] } : {}),
    ...(req.categoryIds !== undefined ? { categoryIds: [...req.categoryIds] } : {}),
    ...(req.dateRange !== undefined ? { dateRange: { ...req.dateRange } } : {}),
    ...(req.nowUtcMs !== undefined ? { nowUtcMs: req.nowUtcMs } : {}),
    ...(req.hasReminders !== undefined ? { hasReminders: req.hasReminders } : {}),
    ...(req.onlyRecurring !== undefined ? { onlyRecurring: req.onlyRecurring } : {}),
    ...(req.onlyVaultScope !== undefined ? { onlyVaultScope: req.onlyVaultScope } : {}),
    ...(req.vaultLocked !== undefined ? { vaultLocked: req.vaultLocked } : {}),
    ...(req.facetFilters !== undefined ? { facetFilters: structuredClone(req.facetFilters) } : {}),
    ...(req.sortBy !== undefined ? { sortBy: req.sortBy } : {}),
    ...(req.sortFacetKey !== undefined ? { sortFacetKey: req.sortFacetKey } : {}),
    ...(req.sortDirection !== undefined ? { sortDirection: req.sortDirection } : {}),
    limit: clampQueryPageLimit(req.limit),
    offset,
  };
}

function isFieldDefinitionCandidate(value: unknown): value is FieldDefinition {
  return isPlainObject(value) && typeof value.fieldId === 'string' && value.fieldId.length > 0 &&
    typeof value.type === 'string' && VALID_FIELD_TYPES.has(value.type);
}

function extractSpaceFields(
  space: CanonicalSpace | null,
  tableId?: UUIDv7 | null
): { readonly fields: readonly FieldDefinition[]; readonly enabledBriqueIds: readonly string[] } {
  if (!space || !isPlainObject(space.payload)) return { fields: [], enabledBriqueIds: [] };
  const enabledBriqueIds = Array.isArray(space.payload.enabledModules)
    ? space.payload.enabledModules.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [];

  const collected: FieldDefinition[] = [];
  const pushIfMatched = (candidate: unknown, fallbackTableId: UUIDv7 | null = null): void => {
    if (!isFieldDefinitionCandidate(candidate)) return;
    const effectiveTableId = candidate.tableId ?? fallbackTableId;
    if (tableId !== undefined && tableId !== null && effectiveTableId !== null && effectiveTableId !== tableId) return;
    if (tableId === null && effectiveTableId !== null) return;
    const { tableId: _ignored, ...rest } = candidate;
    collected.push({
      ...rest,
      ...(typeof effectiveTableId === 'string' && effectiveTableId.length > 0 ? { tableId: effectiveTableId } : {}),
    });
  };

  if (Array.isArray(space.payload.customFields)) for (const item of space.payload.customFields) pushIfMatched(item);
  if (Array.isArray(space.payload.fields)) for (const item of space.payload.fields) pushIfMatched(item);
  if (Array.isArray(space.payload.tables)) {
    for (const rawTable of space.payload.tables) {
      if (!isPlainObject(rawTable) || typeof rawTable.id !== 'string') continue;
      if ((tableId !== undefined && tableId !== null && rawTable.id !== tableId) || tableId === null) continue;
      if (Array.isArray(rawTable.fields)) for (const item of rawTable.fields) pushIfMatched(item, rawTable.id);
    }
  }

  const deduped = new Map<string, FieldDefinition>();
  for (const field of collected) deduped.set(`${field.tableId ?? '*'}::${field.fieldId}`, field);
  return { fields: Array.from(deduped.values()), enabledBriqueIds };
}

function sliceFilteredPage(
  page: PaginatedRecordsPage,
  offset: number,
  safeItems: CanonicalRecord[]
): QueryRecordsResponse['page'] & { readonly excludedVaultCount: number } {
  const excludedVaultCount = page.items.length - safeItems.length;
  if (excludedVaultCount === 0) return { ...page, excludedVaultCount: 0 };
  const nextTotal = Math.max(safeItems.length, page.totalCount - excludedVaultCount);
  const hasMore = page.hasMore && offset + page.items.length < page.totalCount;
  return { items: safeItems, totalCount: nextTotal, hasMore, nextOffset: hasMore ? page.nextOffset : null, excludedVaultCount };
}

/** Instancie le bus de lecture typé `QueryBus` adossé au `DataWorkerClient`. */
export function createQueryBus(options: QueryBusOptions): QueryBus {
  const { dataPort, dataDictionary, isCarnetVaultEncrypted } = options;
  let seqCounter = 0;

  const nextRequestSeq = (): number => {
    seqCounter += 1;
    return seqCounter;
  };
  const resolveRequestSeq = (requested?: number): number => {
    if (typeof requested === 'number' && Number.isFinite(requested) && requested > 0) {
      const normalized = Math.trunc(requested);
      if (normalized > seqCounter) seqCounter = normalized;
      return normalized;
    }
    return nextRequestSeq();
  };

  async function isCarnetBlockedForCloudAi(carnetId: UUIDv7, optInIds: ReadonlySet<UUIDv7>): Promise<boolean> {
    if (optInIds.has(carnetId)) return false;
    if (isCarnetVaultEncrypted?.(carnetId) === true) return true;
    const { space } = await dataPort.getSpace(carnetId, true);
    return isSpaceVaultEncrypted(space, isCarnetVaultEncrypted);
  }

  async function queryRecords(req: QueryRecordsRequest): Promise<QueryRecordsResponse> {
    const requestSeq = resolveRequestSeq(req.requestSeq);
    const cleanQuery = buildSanitizedPaginatedQuery(req);
    const cloudAi = isCloudAiRequest(req);
    const optInIds = new Set(req.allowVaultOptInCarnetIds ?? []);

    if (cloudAi && cleanQuery.carnetIds && cleanQuery.carnetIds.length > 0) {
      const allowedIds: UUIDv7[] = [];
      let blockedCount = 0;
      for (const cid of new Set(cleanQuery.carnetIds)) {
        if (await isCarnetBlockedForCloudAi(cid, optInIds)) {
          blockedCount += 1;
        } else {
          allowedIds.push(cid);
        }
      }
      if (allowedIds.length === 0) {
        return {
          page: { items: [], totalCount: 0, hasMore: false, nextOffset: null },
          requestSeq,
          excludedVaultCount: blockedCount,
        };
      }
      const allowedSet = new Set<UUIDv7>(allowedIds);
      const safeOwner =
        cleanQuery.ownerCarnetId !== null && allowedSet.has(cleanQuery.ownerCarnetId)
          ? cleanQuery.ownerCarnetId
          : null;
      const scopedQuery: PaginatedRecordsQuery = {
        ...cleanQuery,
        ownerCarnetId: safeOwner,
        carnetIds: allowedIds,
      };
      const { page } = await dataPort.queryRecords(scopedQuery);
      const safeItems = page.items.filter((item) => {
        if (item.ownerCarnetId !== null) {
          if (optInIds.has(item.ownerCarnetId)) return allowedSet.has(item.ownerCarnetId);
          if (!allowedSet.has(item.ownerCarnetId)) return false;
        }
        return item.vaultScope === null;
      });
      const res = sliceFilteredPage(page, scopedQuery.offset, safeItems);
      return {
        page: { items: res.items, totalCount: res.totalCount, hasMore: res.hasMore, nextOffset: res.nextOffset },
        requestSeq,
        excludedVaultCount: blockedCount + res.excludedVaultCount,
      };
    }

    if (cloudAi && cleanQuery.ownerCarnetId !== null) {
      if (await isCarnetBlockedForCloudAi(cleanQuery.ownerCarnetId, optInIds)) {
        return { page: { items: [], totalCount: 0, hasMore: false, nextOffset: null }, requestSeq, excludedVaultCount: 1 };
      }
      const { page } = await dataPort.queryRecords(cleanQuery);
      if (optInIds.has(cleanQuery.ownerCarnetId)) return { page, requestSeq, excludedVaultCount: 0 };
      const res = sliceFilteredPage(page, cleanQuery.offset, page.items.filter((i) => i.vaultScope === null));
      return { page: { items: res.items, totalCount: res.totalCount, hasMore: res.hasMore, nextOffset: res.nextOffset }, requestSeq, excludedVaultCount: res.excludedVaultCount };
    }

    if (cloudAi && cleanQuery.ownerCarnetId === null) {
      const [{ page }, { spaces }] = await Promise.all([
        dataPort.queryRecords(cleanQuery),
        dataPort.listSpaces('carnet', true),
      ]);
      const encryptedIds = new Set(
        spaces.filter((s) => !optInIds.has(s.id) && isSpaceVaultEncrypted(s, isCarnetVaultEncrypted)).map((s) => s.id)
      );
      const safeItems = page.items.filter((item) => {
        if (item.ownerCarnetId !== null) {
          if (optInIds.has(item.ownerCarnetId)) return true;
          if (encryptedIds.has(item.ownerCarnetId) || isCarnetVaultEncrypted?.(item.ownerCarnetId) === true) return false;
        }
        return item.vaultScope === null;
      });
      const res = sliceFilteredPage(page, cleanQuery.offset, safeItems);
      return { page: { items: res.items, totalCount: res.totalCount, hasMore: res.hasMore, nextOffset: res.nextOffset }, requestSeq, excludedVaultCount: res.excludedVaultCount };
    }

    const { page } = await dataPort.queryRecords(cleanQuery);
    return { page, requestSeq, excludedVaultCount: 0 };
  }

  async function getRecord(recordId: UUIDv7, opts?: QueryAccessWithOptIn): Promise<CanonicalRecord | null> {
    const { record } = await dataPort.getRecord(recordId, opts?.includeDeleted);
    if (!record || !isCloudAiRequest(opts)) return record;
    const optInIds = new Set(opts?.allowVaultOptInCarnetIds ?? []);
    if (record.ownerCarnetId !== null) {
      if (optInIds.has(record.ownerCarnetId)) return record;
      if (record.vaultScope !== null) return null;
      return (await isCarnetBlockedForCloudAi(record.ownerCarnetId, optInIds)) ? null : record;
    }
    return record.vaultScope === null ? record : null;
  }

  async function getSpace(
    spaceId: UUIDv7 | 'app_global_preferences',
    opts?: QueryAccessWithOptIn
  ): Promise<CanonicalSpace | null> {
    const { space } = await dataPort.getSpace(spaceId, opts?.includeDeleted);
    if (!space || !isCloudAiRequest(opts)) return space;
    const optInIds = new Set(opts?.allowVaultOptInCarnetIds ?? []);
    if (optInIds.has(space.id)) return space;
    return isSpaceVaultEncrypted(space, isCarnetVaultEncrypted) ? null : space;
  }

  async function listSpaces(kind?: SpaceKind, opts?: QueryAccessWithOptIn): Promise<readonly CanonicalSpace[]> {
    const { spaces } = await dataPort.listSpaces(kind, opts?.includeDeleted);
    if (!isCloudAiRequest(opts)) return spaces;
    const optInIds = new Set(opts?.allowVaultOptInCarnetIds ?? []);
    return spaces.filter((space) => optInIds.has(space.id) || !isSpaceVaultEncrypted(space, isCarnetVaultEncrypted));
  }

  async function queryLinks(req: QueryLinksRequest): Promise<readonly CanonicalLink[]> {
    const cloudAi = isCloudAiRequest(req);
    const optInIds = new Set(req.allowVaultOptInCarnetIds ?? []);
    if (cloudAi) {
      if (req.scopeCarnetId && (await isCarnetBlockedForCloudAi(req.scopeCarnetId, optInIds))) return [];
      const rootRec = (await dataPort.getRecord(req.recordId, req.includeDeleted)).record;
      if (rootRec) {
        const rootCarnet = rootRec.ownerCarnetId;
        if (rootCarnet !== null) {
          if (!optInIds.has(rootCarnet) && (rootRec.vaultScope !== null || (await isCarnetBlockedForCloudAi(rootCarnet, optInIds)))) {
            return [];
          }
        } else if (rootRec.vaultScope !== null) {
          return [];
        }
      }
    }

    const { links } = await dataPort.queryLinks(req);
    if (!cloudAi || links.length === 0) return links;

    const carnetBlockedCache = new Map<UUIDv7, boolean>();
    const isCarnetBlockedCached = async (cid: UUIDv7): Promise<boolean> => {
      if (optInIds.has(cid)) return false;
      const hit = carnetBlockedCache.get(cid);
      if (hit !== undefined) return hit;
      const blocked = await isCarnetBlockedForCloudAi(cid, optInIds);
      carnetBlockedCache.set(cid, blocked);
      return blocked;
    };

    const recBlockedCache = new Map<UUIDv7, boolean>();
    const isRecordBlockedCached = async (rid: UUIDv7): Promise<boolean> => {
      const hit = recBlockedCache.get(rid);
      if (hit !== undefined) return hit;
      const rec = (await dataPort.getRecord(rid, true)).record;
      let blocked = false;
      if (rec) {
        if (rec.ownerCarnetId !== null) {
          blocked = !optInIds.has(rec.ownerCarnetId) && (rec.vaultScope !== null || (await isCarnetBlockedCached(rec.ownerCarnetId)));
        } else {
          blocked = rec.vaultScope !== null;
        }
      }
      recBlockedCache.set(rid, blocked);
      return blocked;
    };

    const safeLinks: CanonicalLink[] = [];
    for (const link of links) {
      if (link.scopeCarnetId && (await isCarnetBlockedCached(link.scopeCarnetId))) continue;
      if (await isRecordBlockedCached(link.sourceId)) continue;
      if (await isRecordBlockedCached(link.targetId)) continue;
      safeLinks.push(link);
    }
    return safeLinks;
  }

  async function getSchemaSummary(carnetId: UUIDv7 | null, tableId?: UUIDv7 | null): Promise<QuerySchemaSummary> {
    const space = carnetId !== null ? await getSpace(carnetId) : null;
    const { fields, enabledBriqueIds } = extractSpaceFields(space, tableId);
    const dictionary: readonly DataDictionaryEntry[] = dataDictionary
      ? dataDictionary.listEntries({ carnetId, ...(tableId !== undefined ? { tableId } : {}), enabledBriqueIds })
      : [];
    return { carnetId, ...(tableId !== undefined ? { tableId } : {}), fields, dictionary };
  }

  return {
    nextRequestSeq, getLatestRequestSeq: () => seqCounter,
    queryRecords, getRecord, getSpace, listSpaces, queryLinks, getSchemaSummary,
  };
}

function cloneContextSnapshot(snapshot: AppContextSnapshot): AppContextSnapshot {
  return {
    ...snapshot,
    selectedRecordIds: [...snapshot.selectedRecordIds],
    statusFilter: [...snapshot.statusFilter] as readonly SystemStatusCode[],
  };
}

/** Instancie le bus déclaratif d'actions d'interface et d'observation `AppContextSnapshot`. */
export function createUiActionBus(initialSnapshot: Partial<AppContextSnapshot> = {}): UiActionBus {
  let snapshot = cloneContextSnapshot({ ...DEFAULT_APP_CONTEXT_SNAPSHOT, ...initialSnapshot });
  const handlersByKind = new Map<UiAction['kind'], Set<(action: UiAction) => void | boolean | Promise<void | boolean>>>();
  const contextListeners = new Set<(snap: AppContextSnapshot) => void>();

  function registerHandler<K extends UiAction['kind']>(kind: K, handler: UiActionHandler<K>): () => void {
    let bucket = handlersByKind.get(kind);
    if (!bucket) { bucket = new Set(); handlersByKind.set(kind, bucket); }
    const typedHandler = handler as (action: UiAction) => void | boolean | Promise<void | boolean>;
    bucket.add(typedHandler);
    return () => {
      const current = handlersByKind.get(kind);
      if (!current) return;
      current.delete(typedHandler);
      if (current.size === 0) handlersByKind.delete(kind);
    };
  }

  async function dispatchUiAction(action: UiAction): Promise<boolean> {
    const bucket = handlersByKind.get(action.kind);
    if (!bucket || bucket.size === 0) return false;
    let handled = false;
    for (const handler of [...bucket]) if ((await handler(action)) !== false) handled = true;
    return handled;
  }

  function updateContextSnapshot(patch: Partial<AppContextSnapshot>): void {
    snapshot = cloneContextSnapshot({
      ...snapshot,
      ...patch,
      ...(patch.selectedRecordIds !== undefined ? { selectedRecordIds: [...patch.selectedRecordIds] } : {}),
      ...(patch.statusFilter !== undefined ? { statusFilter: [...patch.statusFilter] } : {}),
    });
    const copy = cloneContextSnapshot(snapshot);
    for (const listener of [...contextListeners]) {
      try {
        listener(copy);
      } catch {
        // Isole les erreurs d'abonnés contexte UI.
      }
    }
  }

  return {
    dispatchUiAction,
    registerHandler,
    getContextSnapshot: () => cloneContextSnapshot(snapshot),
    updateContextSnapshot,
    subscribeContext: (listener) => {
      contextListeners.add(listener);
      return () => { contextListeners.delete(listener); };
    },
  };
}
