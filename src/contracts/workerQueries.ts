/**
 * @file src/contracts/workerQueries.ts
 * @description Contrats purs (0 octet runtime) des requêtes paginées enrichies (`I.3`),
 *   de la politique d'inactivité `ComputeWorker` (`Option A`), des spécifications de
 *   récurrences, et des enveloppes RPC de lecture/calcul préparées pour `4.1a`.
 */

import type {
  BusinessDaysConfigV2,
  ComputeIdlePolicy,
  HlcTimestamp,
  JsonValue,
  PriorityCode,
  RecurrenceAnchorKey,
  RecurrenceFrequency,
  RecurrenceNthWeekday,
  RecurrenceOriginKey,
  RecurrenceRuleSpec,
  SystemStatusCode,
  UUIDv7,
  VirtualOccurrenceSlot,
} from './core.ts';
import type {
  BackupZipInspectionSummary,
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  RecordKind,
  SpaceKind,
  SpaceStatusCountsSummary,
  SpaceWbsIndexItem,
  StoredFormDraftSnapshot,
  SyncJournalEntry,
} from './store.ts';

// ---------------------------------------------------------------------------
// 1. REQUÊTES PAGINÉES (`I.3`, PLAFOND UI 30–80 LIGNES) & DICTIONNAIRE
// ---------------------------------------------------------------------------

/** Champ temporel ciblé par le filtre de plage de dates d'une requête paginée. */
export type PaginatedDateRangeField = 'start' | 'due' | 'end' | 'any' | 'primary' | `custom:${string}`;

/** Filtre rapide calendaire (`Q13` / `C3-8`). */
export type PaginatedQuickDateFilter = 'overdue' | 'today' | 'this_week' | 'this_month';

/** Plage de dates optionnelle combinant bornes ISO locales et bornes UTC en ms. */
export interface PaginatedDateRangeFilter {
  readonly field: PaginatedDateRangeField;
  readonly fromIso?: string | null;
  readonly toIso?: string | null;
  readonly fromUtcMs?: number | null;
  readonly toUtcMs?: number | null;
  readonly includeUndated?: boolean;
}

/** Valeur de filtre sur la priorité (incluant `none` et `critique_dynamic` `I.3`). */
export type PaginatedPriorityFilterItem = PriorityCode | 'none' | 'critique_dynamic';

/** Mode de recherche textuelle sécurisée exécuté par `DataWorker` (`I.3`). */
export type PaginatedSearchMode = 'simple' | 'boolean' | 'regex';

/** Champ de tri supporté par la pagination de `DataWorker`. */
export type PaginatedSortField =
  | 'primary_date'
  | 'rank'
  | 'title'
  | 'start_local'
  | 'due_local'
  | 'end_local'
  | 'priority'
  | 'status'
  | 'created_at'
  | 'updated_at'
  | 'facet';

/** Sens de tri des résultats paginés. */
export type PaginatedSortDirection = 'asc' | 'desc';

/** Critère élémentaire d'un tri multi-niveaux empilé (`Q13` / `C3-8`). */
export interface RecordSortCriterion {
  readonly field: PaginatedSortField;
  readonly direction: PaginatedSortDirection;
  readonly facetKey?: string;
}

/**
 * Critères d'interrogation paginée de fiches `records` exécutée par `DataWorker`.
 * Plafond strict UI : `limit` borné entre 30 et 80 éléments par page.
 * Tous les filtres `I.3` / `Q13` sont optionnels pour garantir 100 % de rétrocompatibilité.
 */
export interface PaginatedRecordsQuery {
  readonly ownerCarnetId: UUIDv7 | null;
  readonly kind?: RecordKind | string;
  readonly parentId?: UUIDv7 | null;
  readonly includeArchived?: boolean;
  readonly includeTrashed?: boolean;
  readonly searchQuery?: string;
  readonly statusFilter?: readonly SystemStatusCode[];
  readonly limit: number;
  readonly offset: number;
  readonly carnetIds?: readonly UUIDv7[];
  readonly tableId?: UUIDv7 | null;
  readonly onlyTrashed?: boolean;
  readonly excludeStatuses?: readonly SystemStatusCode[];
  readonly priorityFilter?: readonly PaginatedPriorityFilterItem[];
  readonly nowUtcMs?: number;
  readonly categoryIds?: readonly string[];
  readonly categoryFilterByFacet?: Readonly<Record<string, readonly string[]>>;
  readonly dateRange?: PaginatedDateRangeFilter;
  readonly quickDateFilter?: PaginatedQuickDateFilter | null;
  readonly customDateFieldId?: string | null;
  readonly facetFilters?: Record<string, JsonValue>;
  readonly hasReminders?: boolean;
  readonly hasMedia?: boolean;
  readonly onlyRecurring?: boolean;
  readonly onlyDuplicates?: boolean;
  readonly recurrenceUnits?: readonly RecurrenceFrequency[];
  readonly onlyVaultScope?: boolean;
  readonly vaultLocked?: boolean;
  readonly searchMode?: PaginatedSearchMode;
  readonly searchCaseSensitive?: boolean;
  readonly sortBy?: PaginatedSortField;
  readonly sortFacetKey?: string;
  readonly sortDirection?: PaginatedSortDirection;
  readonly sortCriteria?: readonly RecordSortCriterion[];
  readonly primaryDateField?: RecurrenceAnchorKey;
}

/** Page de résultats retournée par `DataWorker` au fil d'eau du défilement virtuel. */
export interface PaginatedRecordsPage {
  readonly items: CanonicalRecord[];
  readonly totalCount: number;
  readonly hasMore: boolean;
  readonly nextOffset: number | null;
  readonly vaultLocked?: boolean;
}

/**
 * Registre de libellés injecté par RPC du noyau vers `DataWorker`.
 * Permet au Worker de générer des exports/projections sans jamais importer `src/i18n/`.
 */
export type DataDictionaryLabelMap = Record<
  string,
  {
    readonly shortLabel: string;
    readonly description: string;
  }
>;

// ---------------------------------------------------------------------------
// 2. RÉ-EXPORTS COMPUTE & CONTRATS D'EXPANSION DE RÉCURRENCES (`4.1a.3`)
// ---------------------------------------------------------------------------

export type {
  BusinessDaysConfigV2,
  ComputeIdlePolicy,
  RecurrenceAnchorKey,
  RecurrenceFrequency,
  RecurrenceNthWeekday,
  RecurrenceRuleSpec,
  VirtualOccurrenceSlot,
};

/** Entrée d'expansion fenêtrée de séries récurrentes dans `ComputeWorker`. */
export interface ComputeRecurrenceExpandInput {
  readonly seriesRecords: readonly CanonicalRecord[];
  readonly windowStartIso: string;
  readonly windowEndIso: string;
  readonly maxOccurrencesPerSeries?: number;
  readonly carnetPrimaryDateField?: RecurrenceAnchorKey;
  readonly businessDaysConfig?: BusinessDaysConfigV2;
}

/** Sortie d'expansion fenêtrée retournant les créneaux et les séries tronquées. */
export interface ComputeRecurrenceExpandOutput {
  readonly occurrences: readonly VirtualOccurrenceSlot[];
  readonly truncatedSeriesIds: readonly UUIDv7[];
}

// ---------------------------------------------------------------------------
// 4. REQUÊTES RPC PRÉPARÉES (`4.1a.3` & `4.1a.7` — HORS UNIONS POUR 0 IMPACT HORS CONTRATS)
// ---------------------------------------------------------------------------

/** Requête RPC pour le lookup O(1) d'occurrence par clé d'idempotence (`I.7`). */
export interface GetRecordByRecurrenceOriginKeyRequest {
  readonly requestId: string;
  readonly kind: 'get_record_by_recurrence_origin_key';
  readonly ownerCarnetId: UUIDv7 | null;
  readonly originKey: RecurrenceOriginKey;
  readonly includeDeleted?: boolean;
}

/** Réponse RPC préparée de succès pour `get_record_by_recurrence_origin_key`. */
export interface GetRecordByRecurrenceOriginKeyResponse {
  readonly requestId: string;
  readonly kind: 'get_record_by_recurrence_origin_key';
  readonly ok: true;
  readonly record: CanonicalRecord | null;
}

/** Requête RPC `ComputeWorker` préparée pour l'expansion batchée de récurrences. */
export interface ExpandRecurrencesComputeRequest {
  readonly requestId: string;
  readonly kind: 'expand_recurrences';
  readonly input: ComputeRecurrenceExpandInput;
}

/** Réponse RPC `ComputeWorker` préparée de succès pour `expand_recurrences`. */
export interface ExpandRecurrencesComputeResponse {
  readonly requestId: string;
  readonly kind: 'expand_recurrences';
  readonly ok: true;
  readonly output: ComputeRecurrenceExpandOutput;
}

// ---------------------------------------------------------------------------
// 5. COMMANDES RPC DATA-WORKER ÉTENDUES (LECTURES & SUPPRESSION CARNET)
// ---------------------------------------------------------------------------

/** Requête RPC `get_record` : lecture unitaire d'une fiche par identifiant. */
export interface DataWorkerGetRecordRequest {
  readonly requestId: string;
  readonly kind: 'get_record';
  readonly recordId: UUIDv7;
  readonly includeDeleted?: boolean;
}

/** Réponse RPC de succès `get_record`. */
export interface DataWorkerGetRecordResponse {
  readonly requestId: string;
  readonly kind: 'get_record';
  readonly ok: true;
  readonly record: CanonicalRecord | null;
}

/** Requête RPC `get_space` : lecture d'un espace déclaratif par identifiant. */
export interface DataWorkerGetSpaceRequest {
  readonly requestId: string;
  readonly kind: 'get_space';
  readonly spaceId: UUIDv7 | 'app_global_preferences';
  readonly includeDeleted?: boolean;
}

/** Réponse RPC de succès `get_space`. */
export interface DataWorkerGetSpaceResponse {
  readonly requestId: string;
  readonly kind: 'get_space';
  readonly ok: true;
  readonly space: CanonicalSpace | null;
}

/** Requête RPC `list_spaces` : liste des espaces déclaratifs par catégorie optionnelle. */
export interface DataWorkerListSpacesRequest {
  readonly requestId: string;
  readonly kind: 'list_spaces';
  readonly spaceKind?: SpaceKind;
  readonly includeDeleted?: boolean;
}

/** Réponse RPC de succès `list_spaces`. */
export interface DataWorkerListSpacesResponse {
  readonly requestId: string;
  readonly kind: 'list_spaces';
  readonly ok: true;
  readonly spaces: readonly CanonicalSpace[];
}

/** Requête RPC `query_links` : interrogation du graphe relationnel autour d'une fiche. */
export interface DataWorkerQueryLinksRequest {
  readonly requestId: string;
  readonly kind: 'query_links';
  readonly recordId: UUIDv7;
  readonly direction?: 'outgoing' | 'incoming' | 'both';
  readonly relationType?: string;
  readonly scopeCarnetId?: UUIDv7 | null;
  readonly includeDeleted?: boolean;
}

/** Réponse RPC de succès `query_links`. */
export interface DataWorkerQueryLinksResponse {
  readonly requestId: string;
  readonly kind: 'query_links';
  readonly ok: true;
  readonly links: readonly CanonicalLink[];
  readonly incomingCount: number;
}

/** Requête RPC `delete_carnet_zero_trace` : suppression Zéro Trace d'un Carnet. */
export interface DataWorkerDeleteCarnetRequest {
  readonly requestId: string;
  readonly kind: 'delete_carnet_zero_trace';
  readonly carnetId: UUIDv7;
}

/** Réponse RPC de succès `delete_carnet_zero_trace`. */
export interface DataWorkerDeleteCarnetResponse {
  readonly requestId: string;
  readonly kind: 'delete_carnet_zero_trace';
  readonly ok: true;
  readonly carnetId: UUIDv7;
  readonly deletedRecordsCount: number;
  readonly deletedLinksCount: number;
}

// ---------------------------------------------------------------------------
// 6. COMMANDES RPC DELTASYNC (`4.1d.1` — 0 OCTET RUNTIME)
// ---------------------------------------------------------------------------

/** Compte-rendu structuré de l'application atomique d'opérations distantes `DeltaSync`. */
export interface DeltaSyncApplyResult {
  readonly appliedCount: number;
  readonly longTextConflictRecordIds: readonly UUIDv7[];
  readonly deferredVaultCount: number;
  readonly latestHlc: HlcTimestamp | null;
}

/** Requête RPC `sync_pull_pending_ops` : lit les opérations locales non poussées (`pushed_mask = 0`). */
export interface DataWorkerSyncPullPendingOpsRequest {
  readonly requestId: string;
  readonly kind: 'sync_pull_pending_ops';
  readonly sinceHlc?: HlcTimestamp | null;
  readonly limit?: number;
}

/** Réponse RPC de succès `sync_pull_pending_ops`. */
export interface DataWorkerSyncPullPendingOpsResponse {
  readonly requestId: string;
  readonly kind: 'sync_pull_pending_ops';
  readonly ok: true;
  readonly ops: readonly SyncJournalEntry[];
  readonly hasMore: boolean;
  readonly deviceId: UUIDv7;
}

/** Requête RPC `sync_mark_ops_pushed` : acquitte des opérations locales poussées (`pushed_mask`). */
export interface DataWorkerSyncMarkOpsPushedRequest {
  readonly requestId: string;
  readonly kind: 'sync_mark_ops_pushed';
  readonly opIds: readonly UUIDv7[];
  readonly pushedMaskBit?: number;
}

/** Réponse RPC de succès `sync_mark_ops_pushed`. */
export interface DataWorkerSyncMarkOpsPushedResponse {
  readonly requestId: string;
  readonly kind: 'sync_mark_ops_pushed';
  readonly ok: true;
  readonly markedCount: number;
}

/** Requête RPC `sync_apply_remote_ops` : fusionne atomiquement des deltas distants (`skipSyncJournal`). */
export interface DataWorkerSyncApplyRemoteOpsRequest {
  readonly requestId: string;
  readonly kind: 'sync_apply_remote_ops';
  readonly ops: readonly SyncJournalEntry[];
  readonly vaultLocked?: boolean;
  readonly conflictSeparator?: string;
  readonly longTextMinLength?: number;
}

/** Réponse RPC de succès `sync_apply_remote_ops`. */
export interface DataWorkerSyncApplyRemoteOpsResponse {
  readonly requestId: string;
  readonly kind: 'sync_apply_remote_ops';
  readonly ok: true;
  readonly result: DeltaSyncApplyResult;
}

/** Requête RPC `sync_export_pack` : génère un snapshot compacté `.pack` (`DeflateRaw` + `SHA-256`). */
export interface DataWorkerSyncExportPackRequest {
  readonly requestId: string;
  readonly kind: 'sync_export_pack';
  readonly appVersion?: string;
  readonly nowMs?: number;
  readonly tombstoneRetentionDays?: number;
}

/** Réponse RPC de succès `sync_export_pack`. */
export interface DataWorkerSyncExportPackResponse {
  readonly requestId: string;
  readonly kind: 'sync_export_pack';
  readonly ok: true;
  readonly packBytes: Uint8Array;
  readonly sha256: string;
  readonly snapshotHlc: HlcTimestamp;
  readonly tombstoneHorizonHlc: HlcTimestamp;
  readonly recordCount: number;
  readonly spaceCount: number;
  readonly linkCount: number;
  readonly mediaBlobCount: number;
}

/** Requête RPC `sync_import_pack` : réconciliation complète depuis `.pack` + rejeu `pushed_mask = 0`. */
export interface DataWorkerSyncImportPackRequest {
  readonly requestId: string;
  readonly kind: 'sync_import_pack';
  readonly packBytes: Uint8Array;
  readonly expectedSha256?: string;
  readonly replayUnpushedLocalOps?: boolean;
  readonly vaultLocked?: boolean;
}

/** Réponse RPC de succès `sync_import_pack`. */
export interface DataWorkerSyncImportPackResponse {
  readonly requestId: string;
  readonly kind: 'sync_import_pack';
  readonly ok: true;
  readonly snapshotHlc: HlcTimestamp;
  readonly tombstoneHorizonHlc: HlcTimestamp;
  readonly replayedLocalOpsCount: number;
  readonly rebuiltFtsCount: number;
}

/** Requête RPC `sync_get_state` : lit l'état local `DeltaSync` (identifiant, curseurs, opérations en attente). */
export interface DataWorkerSyncGetStateRequest {
  readonly requestId: string;
  readonly kind: 'sync_get_state';
  readonly transportId?: string;
}

/** Réponse RPC de succès `sync_get_state`. */
export interface DataWorkerSyncGetStateResponse {
  readonly requestId: string;
  readonly kind: 'sync_get_state';
  readonly ok: true;
  readonly deviceId: UUIDv7;
  readonly pendingOpsCount: number;
  readonly latestLocalHlc: HlcTimestamp | null;
  readonly lastSyncHlc: HlcTimestamp | null;
  readonly lastCompactedAtMs: number | null;
  readonly cursors: Record<string, HlcTimestamp>;
}

/** Union des 11 requêtes RPC étendues intégrées à `DataWorkerRequest`. */
export type DataWorkerExtendedRequest =
  | DataWorkerGetRecordRequest
  | DataWorkerGetSpaceRequest
  | DataWorkerListSpacesRequest
  | DataWorkerQueryLinksRequest
  | DataWorkerDeleteCarnetRequest
  | DataWorkerSyncPullPendingOpsRequest
  | DataWorkerSyncMarkOpsPushedRequest
  | DataWorkerSyncApplyRemoteOpsRequest
  | DataWorkerSyncExportPackRequest
  | DataWorkerSyncImportPackRequest
  | DataWorkerSyncGetStateRequest;

/** Union des 11 réponses RPC de succès étendues intégrées à `DataWorkerSuccessResponse`. */
export type DataWorkerExtendedSuccessResponse =
  | DataWorkerGetRecordResponse
  | DataWorkerGetSpaceResponse
  | DataWorkerListSpacesResponse
  | DataWorkerQueryLinksResponse
  | DataWorkerDeleteCarnetResponse
  | DataWorkerSyncPullPendingOpsResponse
  | DataWorkerSyncMarkOpsPushedResponse
  | DataWorkerSyncApplyRemoteOpsResponse
  | DataWorkerSyncExportPackResponse
  | DataWorkerSyncImportPackResponse
  | DataWorkerSyncGetStateResponse;

// ---------------------------------------------------------------------------
// 7. CONTRATS RPC PRÉPARÉS (`C3-1`, `C3-16`, `C5-3`, `C5-4` — CÂBLÉS PROMPT 4)
// ---------------------------------------------------------------------------

/** Requête RPC `sync_compact_journal` : compacte `sync_journal` avant un horizon HLC (`C5-4`). */
export interface DataWorkerSyncCompactJournalRequest {
  readonly requestId: string;
  readonly kind: 'sync_compact_journal';
  readonly beforeHlc: HlcTimestamp;
}

/** Réponse RPC de succès `sync_compact_journal`. */
export interface DataWorkerSyncCompactJournalResponse {
  readonly requestId: string;
  readonly kind: 'sync_compact_journal';
  readonly ok: true;
  readonly compactedCount: number;
  readonly compactedAtMs: number;
}

/** Requête RPC `inspect_backup_zip` : aperçu sécurisé sans mutation SQLite (`C5-3`). */
export interface DataWorkerInspectBackupZipRequest {
  readonly requestId: string;
  readonly kind: 'inspect_backup_zip';
  readonly zipBytes: Uint8Array;
}

/** Réponse RPC de succès `inspect_backup_zip`. */
export interface DataWorkerInspectBackupZipResponse {
  readonly requestId: string;
  readonly kind: 'inspect_backup_zip';
  readonly ok: true;
  readonly report: BackupZipInspectionSummary;
}

/** Requête RPC `query_space_status_counts` : agrégats SQL par statut sans plafond 80 (`C3-1`). */
export interface DataWorkerQuerySpaceStatusCountsRequest {
  readonly requestId: string;
  readonly kind: 'query_space_status_counts';
  readonly ownerCarnetId: UUIDv7 | null;
  readonly carnetIds?: readonly UUIDv7[];
  readonly tableId?: UUIDv7 | null;
}

/** Réponse RPC de succès `query_space_status_counts`. */
export interface DataWorkerQuerySpaceStatusCountsResponse {
  readonly requestId: string;
  readonly kind: 'query_space_status_counts';
  readonly ok: true;
  readonly counts: SpaceStatusCountsSummary;
}

/** Requête RPC `list_space_wbs_index` : index hiérarchique léger complet sans plafond 80 (`C3-1`). */
export interface DataWorkerListSpaceWbsIndexRequest {
  readonly requestId: string;
  readonly kind: 'list_space_wbs_index';
  readonly ownerCarnetId: UUIDv7 | null;
  readonly carnetIds?: readonly UUIDv7[];
  readonly tableId?: UUIDv7 | null;
  readonly includeTrashed?: boolean;
  readonly includeArchived?: boolean;
}

/** Réponse RPC de succès `list_space_wbs_index`. */
export interface DataWorkerListSpaceWbsIndexResponse {
  readonly requestId: string;
  readonly kind: 'list_space_wbs_index';
  readonly ok: true;
  readonly items: readonly SpaceWbsIndexItem[];
}

/** Requête RPC `form_draft_save` : enregistre un brouillon (RAM si coffre-fort, sinon KV) (`C3-16`). */
export interface DataWorkerFormDraftSaveRequest {
  readonly requestId: string;
  readonly kind: 'form_draft_save';
  readonly formType: string;
  readonly carnetId?: UUIDv7 | null;
  readonly recordId?: UUIDv7 | null;
  readonly isVaultScoped: boolean;
  readonly payload: JsonValue;
}

/** Réponse RPC de succès `form_draft_save`. */
export interface DataWorkerFormDraftSaveResponse {
  readonly requestId: string;
  readonly kind: 'form_draft_save';
  readonly ok: true;
  readonly draft: StoredFormDraftSnapshot;
}

/** Requête RPC `form_draft_load` : lit un brouillon actif (purge auto si expiré) (`C3-16`). */
export interface DataWorkerFormDraftLoadRequest {
  readonly requestId: string;
  readonly kind: 'form_draft_load';
  readonly formType: string;
  readonly carnetId?: UUIDv7 | null;
  readonly recordId?: UUIDv7 | null;
  readonly isVaultScoped?: boolean;
}

/** Réponse RPC de succès `form_draft_load`. */
export interface DataWorkerFormDraftLoadResponse {
  readonly requestId: string;
  readonly kind: 'form_draft_load';
  readonly ok: true;
  readonly draft: StoredFormDraftSnapshot | null;
}

/** Requête RPC `form_draft_clear` : efface un brouillon ciblé (`C3-16`). */
export interface DataWorkerFormDraftClearRequest {
  readonly requestId: string;
  readonly kind: 'form_draft_clear';
  readonly formType: string;
  readonly carnetId?: UUIDv7 | null;
  readonly recordId?: UUIDv7 | null;
  readonly isVaultScoped?: boolean;
}

/** Réponse RPC de succès `form_draft_clear`. */
export interface DataWorkerFormDraftClearResponse {
  readonly requestId: string;
  readonly kind: 'form_draft_clear';
  readonly ok: true;
  readonly cleared: boolean;
}

/** Requête RPC `form_draft_purge_vault` : efface les brouillons RAM de session d'un coffre (`C3-16`). */
export interface DataWorkerFormDraftPurgeVaultRequest {
  readonly requestId: string;
  readonly kind: 'form_draft_purge_vault';
  readonly carnetId?: UUIDv7;
}

/** Réponse RPC de succès `form_draft_purge_vault`. */
export interface DataWorkerFormDraftPurgeVaultResponse {
  readonly requestId: string;
  readonly kind: 'form_draft_purge_vault';
  readonly ok: true;
  readonly purgedCount: number;
}

/** Union préparée des 8 requêtes RPC `C3-1`/`C3-16`/`C5-3`/`C5-4` (à unir au câblage Prompt 4). */
export type DataWorkerPreparedExtendedRequest =
  | DataWorkerSyncCompactJournalRequest
  | DataWorkerInspectBackupZipRequest
  | DataWorkerQuerySpaceStatusCountsRequest
  | DataWorkerListSpaceWbsIndexRequest
  | DataWorkerFormDraftSaveRequest
  | DataWorkerFormDraftLoadRequest
  | DataWorkerFormDraftClearRequest
  | DataWorkerFormDraftPurgeVaultRequest;

/** Union préparée des 8 réponses RPC de succès `C3-1`/`C3-16`/`C5-3`/`C5-4`. */
export type DataWorkerPreparedExtendedSuccessResponse =
  | DataWorkerSyncCompactJournalResponse
  | DataWorkerInspectBackupZipResponse
  | DataWorkerQuerySpaceStatusCountsResponse
  | DataWorkerListSpaceWbsIndexResponse
  | DataWorkerFormDraftSaveResponse
  | DataWorkerFormDraftLoadResponse
  | DataWorkerFormDraftClearResponse
  | DataWorkerFormDraftPurgeVaultResponse;
