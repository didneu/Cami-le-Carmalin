/**
 * @file src/contracts/workers.ts
 * @description Contrats purs (0 octet runtime) des Workers mutualisés (`DataWorker`
 *   et `ComputeWorker`), pagination UI 30–80 lignes, enveloppes RPC corrélées,
 *   états de synchronisation et de garde OPFS, rapport de diagnostic anonymisé
 *   et abstraction i18n (`ANNEXE_2 §12.2, §12.4, §12.7`).
 */

import type {
  HlcTimestamp,
  IsoDateOnly,
  JsonObject,
  JsonValue,
  SupportedLocale,
  SystemStatusCode,
  UUIDv7,
} from './core.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  DuplicateClassification,
  RecordKind,
  SpaceKind,
  SyncEntityTable,
  VaultEnvelope,
  ZipExtractedEntry,
  ZipInputEntry,
} from './store.ts';
import type { ProgressEvent } from './commands.ts';
import type { LicensePayload } from './entitlements.ts';
import type { FormulaAstNode, RollupAggregation } from './extensibility.ts';

// ---------------------------------------------------------------------------
// 1. REQUÊTES PAGINÉES (PLAFOND UI 30–80 LIGNES) & DICTIONNAIRE DE LIBELLÉS
// ---------------------------------------------------------------------------

/**
 * Critères d'interrogation paginée de fiches records exécutée par `DataWorker`.
 * Plafond strict UI : `limit` borné entre 30 et 80 éléments par page.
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
}

/** Page de résultats retournée par `DataWorker` au fil d'eau du défilement virtuel. */
export interface PaginatedRecordsPage {
  readonly items: CanonicalRecord[];
  readonly totalCount: number;
  readonly hasMore: boolean;
  readonly nextOffset: number | null;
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
// 2. ÉTATS DE SYNCHRONISATION (DELTASYNC) & GARDE-FOU OPFS
// ---------------------------------------------------------------------------

/** Types de transport supportés par le moteur différentiel `DeltaSync`. */
export type DeltaSyncTransportKind =
  | 'none'
  | 'local_folder'
  | 'google_drive'
  | 'android_saf'
  | 'onedrive'
  | 'php_server';

/** État de la machine à états de synchronisation multi-supports. */
export type DeltaSyncState =
  | 'idle'
  | 'syncing'
  | 'offline_queued'
  | 'auth_expired'
  | 'error';

/** État réactif de la synchronisation exposé à la barre d'action supérieure. */
export interface DeltaSyncStatus {
  readonly transport: DeltaSyncTransportKind;
  readonly state: DeltaSyncState;
  readonly lastSuccessAtMs: number | null;
  readonly pendingOpsCount: number;
  readonly needsReconnectDrive?: boolean;
  readonly lastErrorCode?: string;
}

/** Causes réelles de blocage d'accès à l'OPFS (`ANNEXE_2 §12.4`). */
export type OpfsBlockedCause =
  | 'insecure_context'
  | 'unsupported_browser'
  | 'storage_refused';

/** État du garde-fou OPFS et de l'élection de leader multi-onglets. */
export interface OpfsGuardState {
  readonly status: 'ready' | 'standby_other_tab' | 'blocked';
  readonly blockedCause?: OpfsBlockedCause;
  readonly isLeader: boolean;
  readonly storagePersisted: boolean;
}

// ---------------------------------------------------------------------------
// 3. RAPPORT DE DIAGNOSTIC TECHNIQUE ANONYMISÉ (LISTE BLANCHE ANNEXE_2 §12.7)
// ---------------------------------------------------------------------------

/** Origine d'un incident technique intercepté dans le journal d'erreurs local. */
export type AnonymizedErrorSource =
  | 'window'
  | 'promise'
  | 'data_worker'
  | 'compute_worker'
  | 'rpc_timeout'
  | 'hlc_drift'
  | 'quota';

/** Entrée anonymisée d'erreur technique (strictement zéro donnée personnelle). */
export interface AnonymizedErrorLogEntry {
  readonly atMs: number;
  readonly code: string;
  readonly source: AnonymizedErrorSource;
}

/** Ventilation des volumes de données mesurés sur le stockage local. */
export interface DiagnosticQuotaUsage {
  readonly sqliteBytes: number;
  readonly mediaBytes: number;
  readonly trashAndOrphanBytes: number;
  readonly browserQuotaBytes: number | null;
}

/** Compteurs globaux d'entités déclaratives et métier. */
export interface DiagnosticEntityCounts {
  readonly carnets: number;
  readonly records: number;
  readonly links: number;
  readonly mediaBlobs: number;
}

/** Informations d'exécution anonymisées injectées par le thread principal pour le diagnostic. */
export interface DiagnosticRuntimeInfo {
  readonly appVersion?: string;
  readonly platformOs?: string;
  readonly browserEngine?: string;
  readonly storageMode?: 'opfs-sahpool' | 'opfs_blocked';
  readonly storagePersisted?: boolean;
  readonly sqliteBytes?: number;
  readonly mediaBytes?: number;
  readonly trashAndOrphanBytes?: number;
  readonly browserQuotaBytes?: number | null;
  readonly quickCheckStatus?: 'ok' | 'corrupted' | 'unknown';
  readonly swState?: 'active' | 'waiting' | 'unsupported' | 'unregistered';
  readonly syncTransportType?: DeltaSyncTransportKind;
}

/**
 * Rapport de diagnostic technique local anonymisé (Modale 2).
 * Liste blanche stricte : strictement aucun titre, nom, email, ID de Carnet ni chemin disque.
 */
export interface AnonymizedDiagnosticReport {
  readonly appVersion: string;
  readonly dbSchemaVersion: number;
  readonly platformOs: string;
  readonly browserEngine: string;
  readonly storageMode: 'opfs-sahpool' | 'opfs_blocked';
  readonly storagePersisted: boolean;
  readonly quotaUsageBytes: DiagnosticQuotaUsage;
  readonly quickCheckStatus: 'ok' | 'corrupted' | 'unknown';
  readonly swState: 'active' | 'waiting' | 'unsupported' | 'unregistered';
  readonly syncTransportType: DeltaSyncTransportKind;
  readonly counts: DiagnosticEntityCounts;
  readonly recentErrors: readonly AnonymizedErrorLogEntry[];
}

// ---------------------------------------------------------------------------
// 4. PROTOCOLE RPC DATA-WORKER (COMMANDES D'ACCÈS AU MAGASIN SQLITE + OPFS)
// ---------------------------------------------------------------------------

/** Requête RPC émise par le thread principal vers `DataWorker`. */
export type DataWorkerRequest =
  | { readonly requestId: string; readonly kind: 'init'; readonly dbName?: string; readonly appVersion?: string }
  | { readonly requestId: string; readonly kind: 'quick_check' }
  | { readonly requestId: string; readonly kind: 'query_records'; readonly query: PaginatedRecordsQuery }
  | { readonly requestId: string; readonly kind: 'upsert_record'; readonly record: CanonicalRecord }
  | { readonly requestId: string; readonly kind: 'upsert_space'; readonly space: CanonicalSpace }
  | { readonly requestId: string; readonly kind: 'upsert_link'; readonly link: CanonicalLink }
  | {
      readonly requestId: string;
      readonly kind: 'delete_tombstone';
      readonly entityTable: SyncEntityTable;
      readonly entityId: UUIDv7;
      readonly hlc?: HlcTimestamp;
    }
  | {
      readonly requestId: string;
      readonly kind: 'purge_brique_facet';
      readonly carnetId: UUIDv7;
      readonly briqueId: string;
    }
  | { readonly requestId: string; readonly kind: 'get_device_kv'; readonly key: string }
  | { readonly requestId: string; readonly kind: 'set_device_kv'; readonly key: string; readonly value: JsonValue }
  | {
      readonly requestId: string;
      readonly kind: 'export_backup_zip';
      readonly carnetIds?: readonly UUIDv7[];
      readonly includeHumanCsv?: boolean;
      readonly includeDictionaryCsv?: boolean;
      readonly includeVaultCarnetsInHumanCsv?: boolean;
      readonly appVersion?: string;
    }
  | {
      readonly requestId: string;
      readonly kind: 'import_backup_zip';
      readonly zipBytes: Uint8Array;
      readonly mode?: 'smart_merge' | 'full_replace';
      readonly restoreDeletedItems?: boolean;
    }
  | { readonly requestId: string; readonly kind: 'create_pre_migration_backup'; readonly fromVersion: number }
  | { readonly requestId: string; readonly kind: 'restore_pre_migration_backup'; readonly fromVersion?: number }
  | {
      readonly requestId: string;
      readonly kind: 'get_diagnostic_report';
      readonly runtimeInfo?: DiagnosticRuntimeInfo;
    }
  | { readonly requestId: string; readonly kind: 'sync_dictionary_labels'; readonly labels: DataDictionaryLabelMap }
  | { readonly requestId: string; readonly kind: 'shutdown_for_handoff' }
  | DataWorkerExtendedRequest;

/** Réponse de succès retournée par `DataWorker` au thread principal. */
export type DataWorkerSuccessResponse =
  | {
      readonly requestId: string;
      readonly kind: 'init';
      readonly ok: true;
      readonly schemaVersion: number;
      readonly quickCheckStatus: 'ok' | 'corrupted';
    }
  | {
      readonly requestId: string;
      readonly kind: 'quick_check';
      readonly ok: true;
      readonly status: 'ok' | 'corrupted' | 'unknown';
      readonly details?: string;
    }
  | { readonly requestId: string; readonly kind: 'query_records'; readonly ok: true; readonly page: PaginatedRecordsPage }
  | { readonly requestId: string; readonly kind: 'upsert_record'; readonly ok: true; readonly recordId: UUIDv7; readonly hlc: HlcTimestamp }
  | { readonly requestId: string; readonly kind: 'upsert_space'; readonly ok: true; readonly spaceId: UUIDv7 | 'app_global_preferences'; readonly hlc: HlcTimestamp }
  | { readonly requestId: string; readonly kind: 'upsert_link'; readonly ok: true; readonly linkId: UUIDv7; readonly hlc: HlcTimestamp }
  | { readonly requestId: string; readonly kind: 'delete_tombstone'; readonly ok: true; readonly entityId: UUIDv7 }
  | { readonly requestId: string; readonly kind: 'purge_brique_facet'; readonly ok: true; readonly purgedCount: number }
  | { readonly requestId: string; readonly kind: 'get_device_kv'; readonly ok: true; readonly value: JsonValue | undefined }
  | { readonly requestId: string; readonly kind: 'set_device_kv'; readonly ok: true }
  | { readonly requestId: string; readonly kind: 'export_backup_zip'; readonly ok: true; readonly zipBytes: Uint8Array; readonly fileName: string }
  | {
      readonly requestId: string;
      readonly kind: 'import_backup_zip';
      readonly ok: true;
      readonly restoredCounts: {
        readonly carnets: number;
        readonly records: number;
        readonly links: number;
        readonly mediaBlobs: number;
      };
    }
  | { readonly requestId: string; readonly kind: 'create_pre_migration_backup'; readonly ok: true; readonly backupPath: string }
  | { readonly requestId: string; readonly kind: 'restore_pre_migration_backup'; readonly ok: true }
  | { readonly requestId: string; readonly kind: 'get_diagnostic_report'; readonly ok: true; readonly report: AnonymizedDiagnosticReport }
  | { readonly requestId: string; readonly kind: 'sync_dictionary_labels'; readonly ok: true }
  | { readonly requestId: string; readonly kind: 'shutdown_for_handoff'; readonly ok: true }
  | DataWorkerExtendedSuccessResponse;

/** Réponse d'erreur retournée par `DataWorker` au thread principal. */
export interface DataWorkerErrorResponse {
  readonly requestId: string;
  readonly ok: false;
  readonly error: string;
  readonly code?: string;
}

/** Réponse RPC corrélée complète émise par `DataWorker`. */
export type DataWorkerResponse = DataWorkerSuccessResponse | DataWorkerErrorResponse;

/** Notification asynchrone unidirectionnelle émise par `DataWorker` vers `ProgressBus`. */
export interface DataWorkerProgressNotification {
  readonly kind: 'progress_event';
  readonly event: ProgressEvent;
}

/** Enveloppe de message descendant reçu depuis `DataWorker`. */
export type DataWorkerMessage = DataWorkerResponse | DataWorkerProgressNotification;

// ---------------------------------------------------------------------------
// 4.1 COMMANDES RPC DATA-WORKER ÉTENDUES (MICRO-NOYAU TRANCHE 3.3)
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

/** Union des 5 requêtes RPC étendues préparées pour DataWorkerRequest (raccordement complet Tranche 3.3). */
export type DataWorkerExtendedRequest =
  | DataWorkerGetRecordRequest
  | DataWorkerGetSpaceRequest
  | DataWorkerListSpacesRequest
  | DataWorkerQueryLinksRequest
  | DataWorkerDeleteCarnetRequest;

/** Union des 5 réponses RPC de succès étendues préparées pour DataWorkerSuccessResponse (raccordement complet Tranche 3.3). */
export type DataWorkerExtendedSuccessResponse =
  | DataWorkerGetRecordResponse
  | DataWorkerGetSpaceResponse
  | DataWorkerListSpacesResponse
  | DataWorkerQueryLinksResponse
  | DataWorkerDeleteCarnetResponse;

// ---------------------------------------------------------------------------
// 5. PROTOCOLE RPC COMPUTE-WORKER (CALCULS LOURDS, CRYPTO, ZIP, RÉCURRENCES)
// ---------------------------------------------------------------------------

/** Résultat unitaire d'analyse de doublons pour une paire de fiches. */
export interface DuplicateAnalysisResult {
  readonly recordIdA: UUIDv7;
  readonly recordIdB: UUIDv7;
  readonly classification: DuplicateClassification;
  readonly similarityScore: number;
  readonly reason: string;
}

/** Requête RPC émise par le thread principal vers `ComputeWorker`. */
export type ComputeWorkerRequest =
  | {
      readonly requestId: string;
      readonly kind: 'deduplicate_analyze';
      readonly records: readonly CanonicalRecord[];
      readonly carnetId?: UUIDv7 | null;
    }
  | {
      readonly requestId: string;
      readonly kind: 'zip_create';
      readonly entries: readonly ZipInputEntry[];
    }
  | {
      readonly requestId: string;
      readonly kind: 'zip_extract';
      readonly zipBytes: Uint8Array;
    }
  | {
      readonly requestId: string;
      readonly kind: 'vault_encrypt';
      readonly plaintext: string;
      readonly keyId: string;
      readonly rawKey: Uint8Array;
    }
  | {
      readonly requestId: string;
      readonly kind: 'vault_decrypt';
      readonly envelope: VaultEnvelope;
      readonly rawKey: Uint8Array;
    }
  | {
      readonly requestId: string;
      readonly kind: 'recurrence_expand';
      readonly seriesRecord: CanonicalRecord;
      readonly fromDate: IsoDateOnly;
      readonly toDate: IsoDateOnly;
      readonly limit?: number;
    }
  | {
      readonly requestId: string;
      readonly kind: 'license_verify_ed25519';
      readonly rawPayload: string;
      readonly signatureB64: string;
      readonly publicKeyB64: string;
    }
  | {
      readonly requestId: string;
      readonly kind: 'rollup_evaluate';
      readonly targetFieldId: string;
      readonly aggregation: RollupAggregation;
      readonly values: readonly (number | string | null)[];
    }
  | {
      readonly requestId: string;
      readonly kind: 'formula_evaluate';
      readonly ast: FormulaAstNode;
      readonly context: JsonObject;
    };

/** Réponse de succès retournée par `ComputeWorker` au thread principal. */
export type ComputeWorkerSuccessResponse =
  | {
      readonly requestId: string;
      readonly kind: 'deduplicate_analyze';
      readonly ok: true;
      readonly duplicates: readonly DuplicateAnalysisResult[];
    }
  | {
      readonly requestId: string;
      readonly kind: 'zip_create';
      readonly ok: true;
      readonly zipBytes: Uint8Array;
    }
  | {
      readonly requestId: string;
      readonly kind: 'zip_extract';
      readonly ok: true;
      readonly entries: readonly ZipExtractedEntry[];
    }
  | {
      readonly requestId: string;
      readonly kind: 'vault_encrypt';
      readonly ok: true;
      readonly envelope: VaultEnvelope;
    }
  | {
      readonly requestId: string;
      readonly kind: 'vault_decrypt';
      readonly ok: true;
      readonly plaintext: string;
    }
  | {
      readonly requestId: string;
      readonly kind: 'recurrence_expand';
      readonly ok: true;
      readonly occurrences: readonly CanonicalRecord[];
    }
  | {
      readonly requestId: string;
      readonly kind: 'license_verify_ed25519';
      readonly ok: true;
      readonly valid: boolean;
      readonly payload?: LicensePayload;
      readonly errorCode?: string;
    }
  | {
      readonly requestId: string;
      readonly kind: 'rollup_evaluate';
      readonly ok: true;
      readonly result: number | string | null;
    }
  | {
      readonly requestId: string;
      readonly kind: 'formula_evaluate';
      readonly ok: true;
      readonly result: JsonValue;
    };

/** Réponse d'erreur retournée par `ComputeWorker` au thread principal. */
export interface ComputeWorkerErrorResponse {
  readonly requestId: string;
  readonly ok: false;
  readonly error: string;
  readonly code?: string;
}

/** Réponse RPC corrélée complète émise par `ComputeWorker`. */
export type ComputeWorkerResponse = ComputeWorkerSuccessResponse | ComputeWorkerErrorResponse;

/** Notification asynchrone unidirectionnelle émise par `ComputeWorker` vers `ProgressBus`. */
export interface ComputeWorkerProgressNotification {
  readonly kind: 'progress_event';
  readonly event: ProgressEvent;
}

/** Enveloppe de message descendant reçu depuis `ComputeWorker`. */
export type ComputeWorkerMessage = ComputeWorkerResponse | ComputeWorkerProgressNotification;

// ---------------------------------------------------------------------------
// 6. CONTRAT INTERNATIONALISATION (I18N) DU NOYAU
// ---------------------------------------------------------------------------

/**
 * Contrat pur du service d'internationalisation et de formatage localisé
 * (`src/i18n/`, ANNEXE_2 §12.7). Zéro dépendance externe, adossé à l'API standard `Intl`.
 */
export interface I18nContract {
  getLocale(): SupportedLocale;
  setLocale(locale: SupportedLocale): Promise<void>;
  t(key: string, params?: Record<string, string | number>): string;
  formatDate(date: Date | number | string, options?: Intl.DateTimeFormatOptions): string;
  formatNumber(value: number, options?: Intl.NumberFormatOptions): string;
  formatCurrencyCents(cents: number, currency?: string): string;
}
