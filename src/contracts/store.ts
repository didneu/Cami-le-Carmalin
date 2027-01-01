/**
 * @file src/contracts/store.ts
 * @description Contrats purs (0 octet runtime) alignés sur les 5 structures canoniques
 *   du Magasin SQLite (`ARCHITECTURE_TECHNIQUE §12.1–§12.2`), les facettes transversales, le coffre
 *   `AES-GCM-256`, les cycles Corbeille/Archivage et l'inversion de dépendance ZIP.
 */

import type {
  ButtonLabelMode,
  CalendarHeightMode,
  CarnetAccessLevel,
  CarnetToneId,
  CarnetVisibility,
  DeltaSyncTransportKind,
  DensityId,
  HlcTimestamp,
  IanaTimeZone,
  IsoDateOnly,
  IsoLocalDateTime,
  JsonObject,
  JsonValue,
  MediaKind,
  MediaStorageState,
  PriorityCode,
  RecurrenceOriginKey,
  ReminderRule,
  SchemaVersion,
  SystemStatusCode,
  ThemeId,
  TimeMode,
  UUIDv7,
  UnknownFieldsBag,
} from './core.ts';
import type { MapProviderId } from './shareAndEntities.ts';

// ---------------------------------------------------------------------------
// 1. SÉCURITÉ, COFFRE-FORT AES-GCM-256 & RÉCUPÉRATION ADMINISTRATEUR
// ---------------------------------------------------------------------------

/** Enveloppe chiffrée `AES-GCM-256` (IV aléatoire 96 bits unique par écriture). */
export interface VaultEnvelope {
  readonly alg: 'AES-GCM-256';
  readonly iv: string;
  readonly ct: string;
  readonly keyId: string;
}

/** Enveloppe de séquestre Administrateur permettant la réinitialisation sans exposition UI. */
export interface AdminRecoveryEnvelope {
  readonly alg: 'AES-GCM-256';
  readonly iv: string;
  readonly ct: string;
  readonly adminKeyId: string;
  readonly createdAtMs: number;
  readonly createdByAdminId: UUIDv7 | null;
}

/** Trousseau de clés multi-enveloppes (`spaces.payload_json.vault_keys`). */
export interface VaultKeyRing {
  readonly keyId: string;
  readonly pbkdf2Iterations: number;
  readonly pinEnvelope: VaultEnvelope;
  readonly recoveryEnvelope: VaultEnvelope;
  readonly adminRecoveryEnvelope?: AdminRecoveryEnvelope | null;
  readonly pinHint?: string;
}

/** Mode de verrouillage complet au démarrage (`V1(a)` vs `V1(b)`). */
export type AppLockMode = 'access_only' | 'global_vault';

/** Configuration du verrouillage au démarrage (`Option V1` + `Option U1`). */
export interface AppLockConfig {
  readonly enabled: boolean;
  readonly mode: AppLockMode;
  readonly autoLockIdleMinutes: number;
  readonly backgroundGraceSeconds: number;
  readonly biometricsEnabled?: boolean;
  readonly adminEscrowEnabled: boolean;
}

/** Enveloppe temporaire révocable (`TTL 24 h`) de réinitialisation à distance par Admin. */
export interface PendingResetEnvelope {
  readonly id: UUIDv7;
  readonly targetUserId: UUIDv7;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
  readonly revokedAtMs: number | null;
  readonly encryptedDek: VaultEnvelope;
  readonly issuedByAdminId: UUIDv7;
}

// ---------------------------------------------------------------------------
// 2. STRUCTURES CANONIQUES SQLITE (`records`, `links`, `spaces`, `derived`, `sync`, `media`)
// ---------------------------------------------------------------------------

/** Discriminant `records.kind` (mono-table, multitable `tbl_<id>` ou entité transversale). */
export type RecordKind =
  | 'element'
  | 'person_physical'
  | 'person_legal'
  | 'shared_resource'
  | `tbl_${string}`;

/** Entité canonique alignée colonne pour colonne sur le DDL `records` (`ARCHITECTURE_TECHNIQUE §12.1`). */
export interface CanonicalRecord {
  readonly id: UUIDv7;
  readonly ownerCarnetId: UUIDv7 | null;
  readonly parentId: UUIDv7 | null;
  readonly kind: RecordKind;
  readonly rankKey: string;
  readonly title: string;
  readonly timeMode: TimeMode;
  readonly startLocal: IsoLocalDateTime | IsoDateOnly | null;
  readonly endLocal: IsoLocalDateTime | IsoDateOnly | null;
  readonly startTz: IanaTimeZone | null;
  readonly endTz: IanaTimeZone | null;
  readonly startUtcMs: number | null;
  readonly endUtcMs: number | null;
  readonly dueLocal: IsoLocalDateTime | IsoDateOnly | null;
  readonly dueUtcMs: number | null;
  readonly reminders: ReminderRule[];
  readonly statusCode: SystemStatusCode;
  readonly priorityCode: PriorityCode | null;
  readonly facets: Record<string, JsonObject>;
  readonly fieldHlc: Record<string, HlcTimestamp>;
  readonly vaultScope: string | null;
  readonly encryptedPayload: VaultEnvelope | null;
  readonly schemaVersion: SchemaVersion;
  readonly createdBy: UUIDv7 | null;
  readonly updatedBy: UUIDv7 | null;
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
  readonly hlcUpdated: HlcTimestamp;
  readonly archivedAtMs: number | null;
  readonly archivePackId: string | null;
  readonly sealedHash: string | null;
  readonly recurrenceOriginKey: RecurrenceOriginKey | null;
  readonly trashedAtMs: number | null;
  readonly deletedAt: HlcTimestamp | null;
  readonly unknownFields?: UnknownFieldsBag;
}

/**
 * Métadonnées d'un lien orienté (`links.meta_json`).
 * Invariant cryptographique : `targetLabelSnapshot` est strictement absent si la cible
 * appartient à un Carnet chiffré (`vault_scope IS NOT NULL`).
 */
export interface LinkMeta {
  readonly targetLabelSnapshot?: string;
  readonly roles?: string[];
  readonly relationAttrs?: JsonObject;
  readonly unknownFields?: UnknownFieldsBag;
  readonly [key: string]: JsonValue | undefined;
}

/** Lien relationnel orienté aligné sur le DDL `links` (`sourceId -> targetId`). */
export interface CanonicalLink {
  readonly id: UUIDv7;
  readonly scopeCarnetId: UUIDv7 | null;
  readonly sourceId: UUIDv7;
  readonly targetId: UUIDv7;
  readonly relationType: string;
  readonly meta: LinkMeta;
  readonly schemaVersion: SchemaVersion;
  readonly hlcUpdated: HlcTimestamp;
  readonly deletedAt: HlcTimestamp | null;
  readonly unknownFields?: UnknownFieldsBag;
}

/** 7 catégories canoniques du registre déclaratif synchronisable (`spaces.kind`). */
export type SpaceKind =
  | 'carnet'
  | 'meta_carnet'
  | 'user_profile'
  | 'user_blueprint'
  | 'user_module'
  | 'shared_catalog'
  | 'app_global_preferences';

/** Espace déclaratif synchronisable aligné sur le DDL `spaces`. */
export interface CanonicalSpace {
  readonly id: UUIDv7 | 'app_global_preferences';
  readonly kind: SpaceKind;
  readonly name: string;
  readonly templateId: string | null;
  readonly payload: JsonObject;
  readonly fieldHlc: Record<string, HlcTimestamp>;
  readonly schemaVersion: SchemaVersion;
  readonly hlcUpdated: HlcTimestamp;
  readonly deletedAt: HlcTimestamp | null;
  readonly unknownFields?: UnknownFieldsBag;
}

/** Configuration d'un « Carnet combiné » (projection virtuelle multi-Carnets 0 copie). */
export interface MetaCarnetConfig {
  readonly sourceCarnetIds: UUIDv7[];
  readonly defaultViewId?: string;
  readonly toneOverrides?: Record<UUIDv7, CarnetToneId>;
  readonly hideUndatedPanel?: boolean;
}

/** Lien nominatif d'affectation d'une ressource partagée (via `links`, 0 duplication). */
export interface ResourceAssignedLink {
  readonly linkId: UUIDv7;
  readonly targetRecordId: UUIDv7;
  readonly qty: number;
}

/** Besoin générique + affectations nominatives d'une ressource partagée (`R1`/`S1`). */
export interface ResourceAssignment {
  readonly resourceId: UUIDv7;
  readonly requiredQty: number;
  readonly assignedLinks: ResourceAssignedLink[];
}

/** Table cible tracée dans `sync_journal`. */
export type SyncEntityTable = 'records' | 'links' | 'spaces' | 'media_blobs';

/** Nature d'une opération différentielle dans `sync_journal`. */
export type SyncOpKind = 'upsert_fields' | 'delete_tombstone' | 'purge_brique_facet';

/** Entrée canonique du journal différentiel `DeltaSync` (`sync_journal`). */
export interface SyncJournalEntry {
  readonly opId: UUIDv7;
  readonly hlc: HlcTimestamp;
  readonly deviceId: UUIDv7;
  readonly actorUserId: UUIDv7 | null;
  readonly entityTable: SyncEntityTable;
  readonly entityId: UUIDv7;
  readonly opKind: SyncOpKind;
  readonly patch: JsonObject;
  readonly schemaVersion: SchemaVersion;
  readonly pushedMask: number;
}

/** Métadonnées d'un binaire multi-média hors SQLite (`media_blobs`). */
export interface MediaBlobMeta {
  readonly id: UUIDv7;
  readonly sha256: string;
  readonly mediaKind: MediaKind;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly durationMs: number | null;
  readonly width: number | null;
  readonly height: number | null;
  readonly thumbnailBlobId: UUIDv7 | null;
  readonly vaultScope: string | null;
  readonly ivB64: string | null;
  readonly storageState: MediaStorageState;
  readonly archiveRef: string | null;
  readonly schemaVersion: SchemaVersion;
  readonly hlcUpdated: HlcTimestamp;
  readonly deletedAt: HlcTimestamp | null;
  readonly unknownFields?: UnknownFieldsBag;
}

/** Projection locale indexée et jetable (`derived_field_values`, jamais synchronisée). */
export interface DerivedFieldValue {
  readonly ownerCarnetId: UUIDv7;
  readonly fieldKey: string;
  readonly recordId: UUIDv7;
  readonly valNum: number | null;
  readonly valInt: number | null;
  readonly valText: string | null;
  readonly valDate: IsoDateOnly | IsoLocalDateTime | null;
}

// ---------------------------------------------------------------------------
// 3. RÉGLAGES LOCAUX D'APPAREIL (`local_device_kv`) & DÉDOUBLONNAGE
// ---------------------------------------------------------------------------

/** Échelles d'agrandissement dissociées par appareil (`Option A` + `G1` + `P1`). */
export interface DeviceZoomPrefs {
  readonly dataScalePct: number;
  readonly uiScalePct: number;
  readonly pinchEnabled: boolean;
}

/** Préférences locales d'affichage du Calendrier mensuel (`local_device_kv`). */
export interface CalendarMonthDevicePrefs {
  readonly heightMode: CalendarHeightMode;
  readonly maxItemsPerCell?: number;
  readonly zoomPct?: number;
}

/**
 * Préférences de confort propres à un appareil (`Q20` / `Solution 2`).
 * Le thème de couleurs (`theme`) est canoniquement rattaché à l'appareil (jamais synchronisé globalement).
 */
export interface ComfortDevicePrefs {
  readonly theme?: ThemeId;
  readonly density?: DensityId;
  readonly zoomPrefs?: DeviceZoomPrefs;
  readonly buttonLabelMode?: ButtonLabelMode;
  /** @deprecated Déplacé vers `AppGlobalPreferences.showUnsecuredBadge` (`Q20`, lecture Pass-Through). */
  readonly showUnsecuredBadge?: boolean;
  readonly calendarMonthPrefs?: CalendarMonthDevicePrefs;
  readonly mapProvider?: MapProviderId;
  readonly interactiveEntitiesHeuristicEnabled?: boolean;
}

/** État technique local d'appareil (Portée 2 — `local_device_kv`, jamais synchronisé). */
export interface LocalDeviceSettings {
  readonly deviceId: UUIDv7;
  readonly activeUserId: UUIDv7 | null;
  readonly theme?: ThemeId;
  readonly density: DensityId;
  readonly zoomPrefs: DeviceZoomPrefs;
  readonly buttonLabelMode: ButtonLabelMode;
  /** @deprecated Déplacé vers `AppGlobalPreferences.showUnsecuredBadge` (`Q20`, conservé en transition). */
  readonly showUnsecuredBadge: boolean;
  readonly calendarMonthPrefs: CalendarMonthDevicePrefs;
  readonly devMode: boolean;
  readonly devTierSim: 'gratuit' | 'plus' | 'complet' | 'expert' | null;
  readonly trashSnoozeUntilMs: number | null;
  readonly sensorConsents: Record<string, boolean>;
  readonly mapProvider?: MapProviderId;
  readonly interactiveEntitiesHeuristicEnabled?: boolean;
}

/** Profil d'appareil nommé (`Solution 2`, map `app_global_preferences.payload.device_profiles`). */
export interface DeviceProfileEntry {
  readonly deviceProfileId: UUIDv7;
  readonly shortCode: string;
  readonly deviceName: string;
  readonly updatedAtMs: number;
  readonly prefs: Record<string, JsonValue>;
}

/** Alias canonique de `DeviceProfileEntry`. */
export type DeviceProfile = DeviceProfileEntry;

/** Dictionnaire fusionnable Niveau 2 des profils d'appareil indexé par `deviceProfileId`. */
export type DeviceProfileMap = Record<string, DeviceProfileEntry>;

/**
 * Préférences globales synchronisées entre appareils (`spaces.id = 'app_global_preferences'`, `Q20`).
 * - `showUnsecuredBadge` est canoniquement global (Modale 1).
 * - `theme` est conservé optionnel uniquement en lecture Pass-Through legacy (déplacé vers Appareil `Q20`).
 */
export interface AppGlobalPreferences {
  readonly showUnsecuredBadge: boolean;
  /** @deprecated Déplacé vers les réglages Appareil (`LocalDeviceSettings.theme` / `ComfortDevicePrefs.theme`, `Q20`). */
  readonly theme?: ThemeId;
  readonly rootFolderName: string;
  readonly syncTransport: DeltaSyncTransportKind;
  readonly syncHeartbeatSeconds?: number;
  readonly maxLocalBackups?: number;
  readonly vaultAutoLockMinutes: number;
  readonly deviceProfiles?: DeviceProfileMap;
  readonly unknownFields?: UnknownFieldsBag;
}

/** Règle stricte de propriété et d'accès d'un Carnet (objet canonique, zéro chaîne legacy, `C4-15`). */
export interface CarnetAccessRule {
  readonly visibility: CarnetVisibility;
  readonly ownerUserId: UUIDv7 | null;
  readonly acl: Record<UUIDv7, CarnetAccessLevel>;
}

/** 3 catégories strictes du moteur de dédoublonnage (`deduplication`). */
export type DuplicateClassification = 'exact' | 'valid_distinct' | 'suspect';

/** Paire de doublons validée/ignorée mémorisée pour éviter toute alerte répétitive. */
export interface DismissedDuplicatePair {
  readonly recordIdA: UUIDv7;
  readonly recordIdB: UUIDv7;
  readonly dismissedAtMs: number;
}

// ---------------------------------------------------------------------------
// 4. FACETTES TRANSVERSALES (CŒUR, 2 ANNUAIRES & ACTIFS PARTAGÉS)
// ---------------------------------------------------------------------------

/** Facette cœur protégée des champs texte et métadonnées socle (`records.facets.core`, `I.2`). */
export interface CoreRecordFacet {
  readonly description?: string | null;
  readonly notes?: string | null;
  readonly preTrashStatus?: SystemStatusCode | null;
  readonly previousParentId?: UUIDv7 | null;
  readonly statusBeforeComplete?: SystemStatusCode | null;
  readonly v1SourceId?: string | null;
  readonly icsUid?: string | null;
}

/** Lien relationnel de l'utilisateur envers une fiche Annuaire (`user_relations[]`). */
export interface UserRelationItem {
  readonly roleTypeId: string;
  readonly roleLabel?: string;
  readonly scope?: string;
  readonly notes?: string;
}

/** Facette d'une Personne physique (`records.kind = 'person_physical'`). */
export interface PhysicalPersonFacet {
  readonly firstName?: string;
  readonly lastName?: string;
  readonly nickname?: string;
  readonly email?: string;
  readonly phone?: string;
  readonly mobile?: string;
  readonly address?: string;
  readonly birthDate?: IsoDateOnly | null;
  readonly notes?: string;
  readonly userRelations?: UserRelationItem[];
  readonly unknownFields?: UnknownFieldsBag;
}

/** Facette d'une Personne morale (`records.kind = 'person_legal'`). */
export interface LegalEntityFacet {
  readonly legalName?: string;
  readonly tradeName?: string;
  readonly registrationNumber?: string;
  readonly vatNumber?: string;
  readonly email?: string;
  readonly phone?: string;
  readonly website?: string;
  readonly address?: string;
  readonly notes?: string;
  readonly userRelations?: UserRelationItem[];
  readonly unknownFields?: UnknownFieldsBag;
}

/** Facette d'une Ressource partagée (`records.kind = 'shared_resource'`). */
export interface SharedResourceFacet {
  readonly categoryId?: string;
  readonly resourceType?: string;
  readonly quantityTotal?: number;
  readonly unit?: string;
  readonly location?: string;
  readonly identifierCode?: string;
  readonly isNominative?: boolean;
  readonly notes?: string;
  readonly unknownFields?: UnknownFieldsBag;
}

/** Métadonnées d'affiliation N-à-N multi-rôles (`links.relation_type = 'affiliation'`). */
export interface AffiliationMeta {
  readonly roles: string[];
  readonly isPrimary?: boolean;
  readonly startDate?: IsoDateOnly | null;
  readonly endDate?: IsoDateOnly | null;
  readonly notes?: string;
}

// ---------------------------------------------------------------------------
// 5. EXPORTS TEXTUELS, CYCLES CORBEILLE / ARCHIVAGE & CONTRAT ZIP
// ---------------------------------------------------------------------------

/** Paramétrage de l'exportation textuelle `.txt` / `[ Copier ]` (`ARCHITECTURE_TECHNIQUE §12.8`). */
export interface TextExportConfig {
  readonly includeTitles: boolean;
  readonly includeDates: boolean;
  readonly includeDueDates?: boolean;
  readonly includeStatuses?: boolean;
  readonly includePriorities?: boolean;
  readonly includeDescriptions?: boolean;
  readonly includeSubItems?: boolean;
  readonly includeCustomFields?: boolean;
  readonly separator?: string;
}

/** Politique unifiée de Corbeille par Carnet (`C4-2`, `C4-15` ; `autoPurgeDays: null` = illimité). */
export interface TrashPolicyConfig {
  readonly autoPurgeDays: number | null;
  readonly warnMediaThresholdMb: number;
  readonly warnItemsThreshold: number;
}

/** Alias canonique de `TrashPolicyConfig`. */
export type TrashPolicy = TrashPolicyConfig;

/** Métadonnées d'un lot physique d'archive externe (`.cami-archive.zip` / `.pack`). */
export interface ArchiveBatchMeta {
  readonly packId: string;
  readonly fileName: string;
  readonly createdAtMs: number;
  readonly recordCount: number;
  readonly mediaCount: number;
  readonly sha256: string;
  readonly periodFrom: IsoDateOnly | null;
  readonly periodTo: IsoDateOnly | null;
  readonly isVaultScoped: boolean;
  readonly sealedHash: string | null;
}

/** Politique unifiée d'archivage hybride d'un Carnet (`C4-15`). */
export interface ArchivePolicyConfig {
  readonly includeArchivesInSearchByDefault: boolean;
  readonly autoSuggestAfterDays: number | null;
  readonly coldMediaOffloadEnabled: boolean;
  readonly requireSealForProbativeRecords: boolean;
}

/** Alias canonique de `ArchivePolicyConfig`. */
export type ArchivePolicy = ArchivePolicyConfig;

/** Instantané sérialisable d'un brouillon de formulaire géré par `DataWorker` (`C3-16`). */
export interface StoredFormDraftSnapshot {
  readonly key: string;
  readonly formType: string;
  readonly carnetId: UUIDv7 | null;
  readonly recordId: UUIDv7 | null;
  readonly isVaultScoped: boolean;
  readonly payload: JsonValue;
  readonly savedAtMs: number;
  readonly expiresAtMs: number;
}

/** Compteurs d'aperçu retournés avant restauration d'une sauvegarde `.zip` (`C5-3`). */
export interface BackupZipInspectionCounts {
  readonly spaces: number;
  readonly carnets: number;
  readonly activeRecords: number;
  readonly deletedRecords: number;
  readonly trashedRecords: number;
  readonly links: number;
  readonly mediaBlobs: number;
  readonly vaultCarnets: number;
  readonly vaultRecords: number;
}

/** Rapport synthétique sérialisable retourné par le RPC `inspect_backup_zip` (`C5-3`). */
export interface BackupZipInspectionSummary {
  readonly valid: true;
  readonly formatVersion: number;
  readonly appVersion: string;
  readonly dbSchemaVersion: number;
  readonly createdAtIso: string;
  readonly sha256Data: string;
  readonly counts: BackupZipInspectionCounts;
  readonly hasHumanCsv: boolean;
  readonly hasDictionaryCsv: boolean;
  readonly hasDevicePreferences?: boolean;
  readonly mediaBinariesCount?: number;
}

/** Agrégat de compteurs par statut d'un espace sans troncature de pagination (`C3-1`). */
export interface SpaceStatusCountsSummary {
  readonly ownerCarnetId: UUIDv7 | null;
  readonly totalActive: number;
  readonly activeLeafCount: number;
  readonly trashedCount: number;
  readonly archivedCount: number;
  readonly byStatus: Readonly<Partial<Record<SystemStatusCode, number>>>;
}

/** Entrée légère de l'index hiérarchique WBS complet d'un espace (`C3-1`). */
export interface SpaceWbsIndexItem {
  readonly id: UUIDv7;
  readonly parentId: UUIDv7 | null;
  readonly title: string;
  readonly statusCode: SystemStatusCode;
  readonly rankKey: string;
  readonly recurrenceOriginKey: RecurrenceOriginKey | null;
  readonly trashedAtMs: number | null;
  readonly archivedAtMs: number | null;
}

/** Entrée binaire à empaqueter dans une archive `.zip` autonome. */
export interface ZipInputEntry {
  readonly path: string;
  readonly data: Uint8Array;
  readonly mtimeMs?: number;
}

/** Entrée binaire extraite d'une archive `.zip`. */
export interface ZipExtractedEntry {
  readonly path: string;
  readonly data: Uint8Array;
  readonly compressedSize: number;
  readonly uncompressedSize: number;
}

/**
 * Contrat pur d'inversion de dépendance pour le moteur ZIP (`DeflateRaw`),
 * reliant `src/data-engine/` à `src/compute/zipEngine.ts` sans violation DAG.
 */
export interface ZipCodecContract {
  createZip(entries: readonly ZipInputEntry[]): Promise<Uint8Array>;
  extractZip(bytes: Uint8Array): Promise<ZipExtractedEntry[]>;
}
