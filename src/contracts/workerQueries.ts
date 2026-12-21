/**
 * @file src/contracts/workerQueries.ts
 * @description Contrats purs (0 octet runtime) des requêtes paginées enrichies (`I.3`),
 *   de la politique d'inactivité `ComputeWorker` (`Option A`), des spécifications de
 *   récurrences, et des enveloppes RPC de lecture/calcul préparées pour `4.1a`.
 */

import type {
  IsoDateOnly,
  JsonValue,
  PriorityCode,
  RecurrenceEndRule,
  RecurrenceOriginKey,
  SystemStatusCode,
  UUIDv7,
} from './core.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  RecordKind,
  SpaceKind,
} from './store.ts';

// ---------------------------------------------------------------------------
// 1. REQUÊTES PAGINÉES (`I.3`, PLAFOND UI 30–80 LIGNES) & DICTIONNAIRE
// ---------------------------------------------------------------------------

/** Champ temporel ciblé par le filtre de plage de dates d'une requête paginée. */
export type PaginatedDateRangeField = 'start' | 'due' | 'end' | 'any';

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
  | 'rank'
  | 'title'
  | 'start_local'
  | 'due_local'
  | 'priority'
  | 'status'
  | 'created_at'
  | 'updated_at'
  | 'facet';

/** Sens de tri des résultats paginés. */
export type PaginatedSortDirection = 'asc' | 'desc';

/**
 * Critères d'interrogation paginée de fiches `records` exécutée par `DataWorker`.
 * Plafond strict UI : `limit` borné entre 30 et 80 éléments par page.
 * Tous les filtres `I.3` sont optionnels pour garantir 100 % de rétrocompatibilité.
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
  readonly dateRange?: PaginatedDateRangeFilter;
  readonly facetFilters?: Record<string, JsonValue>;
  readonly hasReminders?: boolean;
  readonly onlyRecurring?: boolean;
  readonly onlyVaultScope?: boolean;
  readonly vaultLocked?: boolean;
  readonly searchMode?: PaginatedSearchMode;
  readonly searchCaseSensitive?: boolean;
  readonly sortBy?: PaginatedSortField;
  readonly sortFacetKey?: string;
  readonly sortDirection?: PaginatedSortDirection;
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
// 2. POLITIQUE D'INACTIVITÉ COMPUTE-WORKER (`Option A`)
// ---------------------------------------------------------------------------

/**
 * Politique de libération mémoire de `ComputeWorker` :
 * - `'immediate'` : arrêt `0 ms` après une tâche lourde ponctuelle.
 * - `'interactive'` : veille `3 000 ms` pour la navigation calendaire fluide.
 */
export type ComputeIdlePolicy = 'immediate' | 'interactive';

// ---------------------------------------------------------------------------
// 3. CONTRATS PURS DE RÉCURRENCES POUR `ComputeWorker` (`4.1a.3`)
// ---------------------------------------------------------------------------

/** Fréquence de base d'une règle de récurrence. */
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

/** Occurrence ordinale d'un jour de semaine dans le mois (ex. 2e mardi). */
export interface RecurrenceNthWeekday {
  readonly ordinal: number;
  readonly weekday: number;
}

/** Spécification pure d'une règle de récurrence (réutilise `core.ts#RecurrenceEndRule`). */
export interface RecurrenceRuleSpec {
  readonly frequency: RecurrenceFrequency;
  readonly interval: number;
  readonly byWeekdays?: readonly number[];
  readonly byMonthDay?: number | null;
  readonly nthWeekday?: RecurrenceNthWeekday | null;
  readonly endRule?: RecurrenceEndRule;
  readonly excludedOriginDates?: readonly IsoDateOnly[];
  readonly maxWindowOccurrences?: number;
}

/** Créneau virtuel matérialisable produit par `ComputeWorker` sans écriture SQL. */
export interface VirtualOccurrenceSlot {
  readonly seriesRecordId: UUIDv7;
  readonly originDate: string;
  readonly occIdx: number;
  readonly originKey: RecurrenceOriginKey;
  readonly startLocal: string;
  readonly endLocal: string | null;
  readonly dueLocal: string | null;
}

/** Entrée d'expansion fenêtrée de séries récurrentes dans `ComputeWorker`. */
export interface ComputeRecurrenceExpandInput {
  readonly seriesRecords: readonly CanonicalRecord[];
  readonly windowStartIso: string;
  readonly windowEndIso: string;
  readonly maxOccurrencesPerSeries?: number;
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

/** Union des 5 requêtes RPC étendues intégrées à `DataWorkerRequest`. */
export type DataWorkerExtendedRequest =
  | DataWorkerGetRecordRequest
  | DataWorkerGetSpaceRequest
  | DataWorkerListSpacesRequest
  | DataWorkerQueryLinksRequest
  | DataWorkerDeleteCarnetRequest;

/** Union des 5 réponses RPC de succès étendues intégrées à `DataWorkerSuccessResponse`. */
export type DataWorkerExtendedSuccessResponse =
  | DataWorkerGetRecordResponse
  | DataWorkerGetSpaceResponse
  | DataWorkerListSpacesResponse
  | DataWorkerQueryLinksResponse
  | DataWorkerDeleteCarnetResponse;
