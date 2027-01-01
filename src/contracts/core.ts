/**
 * @file src/contracts/core.ts
 * @description Types primitifs et énumérations littérales pures (0 octet runtime)
 *   du socle « Cami le Carmalin » (ARCHITECTURE_TECHNIQUE §12.1–§12.2, REGLES_CONCEPTION_DEV.md §2–§4).
 *   Contient exclusivement des déclarations `export type` et `export interface`.
 */

// ---------------------------------------------------------------------------
// 1. IDENTITÉ, HORLOGES ET FORMATS CANONIQUES
// ---------------------------------------------------------------------------

/** Identifiant RFC 9562 UUIDv7 (128 bits, triable lexicographiquement, jamais réutilisé). */
export type UUIDv7 = string;

/**
 * Horloge Logique Hybride lexicographique :
 * `<epoch_ms_13digits_zero_padded>-<logical_counter_4hex_lowercase>-<device_id_short>`.
 */
export type HlcTimestamp = string;

/** Numéro entier positif de version de schéma déclaratif (`>= 1`). */
export type SchemaVersion = number;

/** Date-heure murale locale ISO sans décalage UTC (`YYYY-MM-DDTHH:mm:ss`). */
export type IsoLocalDateTime = string;

/** Date calendaire pure ISO (`YYYY-MM-DD`). */
export type IsoDateOnly = string;

/** Identifiant de fuseau horaire IANA (ex. `'Europe/Paris'`, `'America/New_York'`). */
export type IanaTimeZone = string;

// ---------------------------------------------------------------------------
// 2. RÉGIMES TEMPORELS, STATUTS SYSTÈME, PRIORITÉS, RÉCURRENCES & RAPPELS
// ---------------------------------------------------------------------------

/** 4 régimes temporels canoniques des éléments (`records.time_mode`). */
export type TimeMode = 'none' | 'date_only' | 'floating' | 'zoned';

/** 8 codes de statuts système permanents et verrouillés (`records.status_code`). */
export type SystemStatusCode =
  | 'active'
  | 'nouveau'
  | 'en_attente'
  | 'bloque'
  | 'reporte'
  | 'termine'
  | 'archivable'
  | 'supprime';

/** 6 niveaux canoniques de priorité (`records.priority_code`, nullable en magasin `I.1`). */
export type PriorityCode = 'faible' | 'normale' | 'important' | 'urgent' | 'critique' | 'super';

/** Unité de durée maximale d'une série récurrente. */
export type RecurrenceDurationUnit = 'day' | 'week' | 'month' | 'year';

/** Limite facultative de fin d'une série récurrente (1re occurrence incluse pour `count`). */
export type RecurrenceEndRule =
  | { readonly kind: 'none' }
  | { readonly kind: 'date'; readonly untilLocal: IsoDateOnly }
  | { readonly kind: 'duration'; readonly amount: number; readonly unit: RecurrenceDurationUnit }
  | { readonly kind: 'count'; readonly maxOccurrences: number };

/**
 * Format canonique sérialisé d'idempotence d'occurrence récurrente :
 * `<series_id>|<origin_date>|<occ_idx>` (`records.recurrence_origin_key`).
 */
export type RecurrenceOriginKey = string;

/** Clé structurée d'idempotence d'occurrence récurrente anti-doublons hors-ligne. */
export interface RecurrenceIdempotencyKey {
  readonly seriesId: UUIDv7;
  readonly originDate: IsoDateOnly;
  readonly occIdx: number;
  readonly serialized?: RecurrenceOriginKey;
}

/** Type de déclenchement d'un rappel. */
export type ReminderKind = 'relative' | 'fixed';

/** Unité d'un rappel relatif (y compris multi-mois avant l'échéance ou le début). */
export type ReminderRelativeUnit = 'minute' | 'hour' | 'day' | 'week' | 'month';

/** Point d'ancrage temporel d'un rappel relatif. */
export type ReminderAnchor = 'start' | 'due';

/** Règle de rappel persistée dans `records.reminders_json` et exportable en `VALARM`. */
export interface ReminderRule {
  readonly id: UUIDv7;
  readonly kind: ReminderKind;
  readonly unit?: ReminderRelativeUnit;
  readonly value?: number;
  readonly anchor?: ReminderAnchor;
  readonly fixedAtLocal?: IsoLocalDateTime;
  readonly label?: string;
  readonly dismissedAtMs?: number | null;
  readonly snoozedUntilMs?: number | null;
}

// ---------------------------------------------------------------------------
// 3. APPARENCE, LOCALISATION, AFFICHAGE & PORTÉES DE PARAMÈTRES
// ---------------------------------------------------------------------------

/** 4 thèmes visuels canoniques WCAG AA définis dans `src/theme/`. */
export type ThemeId = 'dark' | 'light' | 'forest' | 'leger';

/** 3 densités d'affichage par appareil. */
export type DensityId = 'compact' | 'normal' | 'comfort';

/** 6 langues officielles cibles chargées paresseusement (`src/i18n/<lang>.json`). */
export type SupportedLocale = 'fr' | 'en' | 'nl' | 'de' | 'es' | 'it';

/** Mode d'affichage des libellés de boutons sur l'appareil courant. */
export type ButtonLabelMode = 'icon_text' | 'icon_only' | 'text_only';

/** 3 modes de hauteur des cases du Calendrier mensuel. */
export type CalendarHeightMode = 'adaptive_week' | 'weighted_month' | 'fixed';

/** 12 identifiants sémantiques de teintes de Carnet (zéro couleur en dur hors `src/theme/`). */
export type CarnetToneId =
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | '11'
  | '12';

/** 4 portées normatives des modales de paramètres. */
export type SettingsScopeId = 'global' | 'device' | 'carnet' | 'shared';

/** Mode de présentation de la brique transverse de progression fluide (`progress-feedback`). */
export type ProgressPresentationMode = 'thin_bar' | 'panel';

// ---------------------------------------------------------------------------
// 4. MÉDIAS, GOUVERNANCE MULTI-UTILISATEURS & SÉCURITÉ D'EN-TÊTE
// ---------------------------------------------------------------------------

/** 4 sous-types multi-médias gérés par `media_blobs`. */
export type MediaKind = 'image' | 'audio' | 'video' | 'document';

/** Cycle de vie physique d'un média binaire OPFS / distant / archive froide / GC. */
export type MediaStorageState =
  | 'local_only'
  | 'synced'
  | 'remote_stub'
  | 'archived_cold'
  | 'orphan_pending_gc';

/** Rôle d'un profil utilisateur (8e prise Jour 1). */
export type UserRole = 'admin' | 'standard';

/** Mode fonctionnel autorisé ou actif pour un utilisateur. */
export type AppMode = 'simple' | 'expert';

/** Visibilité d'un Carnet (`private` par défaut à la création). */
export type CarnetVisibility = 'private' | 'shared' | 'public';

/** Niveau d'accès effectif sur un Carnet. */
export type CarnetAccessLevel = 'none' | 'read' | 'write';

/** Code pays supporté pour le calcul hors-ligne des jours fériés nationaux (`Q16`). */
export type HolidayPresetCountryCode = 'FR' | 'BE' | 'CH' | 'LU' | 'CA-QC';

/**
 * Configuration unifiée des jours ouvrés, fériés et jours de congé d'un Carnet (`Q16` / `C4-13`).
 * Partagée par le Socle, le moteur de calcul et les modules sans couplage à une brique.
 */
export interface BusinessDaysConfig {
  readonly enabled?: boolean;
  readonly nonWorkingDays?: readonly number[];
  readonly holidays?: readonly IsoDateOnly[];
  readonly leaveDates?: readonly IsoDateOnly[];
  readonly holidayPresetCountry?: HolidayPresetCountryCode | null;
}

/** Alias rétrocompatible de `BusinessDaysConfig` (`Q16` / `C4-13`, incluant `leaveDates`). */
export type BusinessDaysConfigV2 = BusinessDaysConfig;

/** Politique de libération mémoire de `ComputeWorker` (`'immediate'` 0 ms ou `'interactive'` 3 000 ms). */
export type ComputeIdlePolicy = 'immediate' | 'interactive';

/** Fréquence de base d'une règle de récurrence. */
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

/** Occurrence ordinale d'un jour de semaine dans le mois (ex. 2e mardi). */
export interface RecurrenceNthWeekday {
  readonly ordinal: number;
  readonly weekday: number;
}

/** Clé d'ancrage de date pour une règle de récurrence (dates natives ou champ date personnalisé). */
export type RecurrenceAnchorKey = 'due' | 'start' | 'end' | `custom:${string}`;

/** Spécification pure d'une règle de récurrence (réutilise `RecurrenceEndRule`). */
export interface RecurrenceRuleSpec {
  readonly frequency: RecurrenceFrequency;
  readonly interval: number;
  readonly byWeekdays?: readonly number[];
  readonly byMonthDay?: number | null;
  readonly nthWeekday?: RecurrenceNthWeekday | null;
  readonly anchor?: RecurrenceAnchorKey;
  readonly businessDaysOnly?: boolean;
  readonly businessDaysConfig?: BusinessDaysConfigV2;
  readonly occurrencesPerDay?: number;
  readonly byWeeksOfMonth?: readonly (1 | 2 | 3 | 4 | 5)[];
  readonly byWeekDaysMap?: Readonly<Record<string, readonly number[]>>;
  readonly byMonths?: readonly number[];
  readonly endRule?: RecurrenceEndRule;
  readonly excludedOriginDates?: readonly IsoDateOnly[];
  readonly maxWindowOccurrences?: number;
}

/** Créneau virtuel matérialisable produit par `ComputeWorker` sans écriture SQL. */
export interface VirtualOccurrenceSlot {
  readonly seriesRecordId: UUIDv7;
  readonly originDate: string;
  readonly occIdx: number;
  readonly occurrenceTotal?: number;
  readonly originKey: RecurrenceOriginKey;
  readonly startLocal: string;
  readonly endLocal: string | null;
  readonly dueLocal: string | null;
  readonly anchorCustomFieldKey?: string;
  readonly anchorCustomLocal?: string | null;
}

/** Politique typée de masquage par défaut des occurrences récurrentes (`C6-3`). */
export type HideRecurrencesByDefaultSetting = boolean;

/** Types de transport supportés par le moteur différentiel `DeltaSync`. */
export type DeltaSyncTransportKind =
  | 'none'
  | 'local_folder'
  | 'google_drive'
  | 'android_saf'
  | 'onedrive'
  | 'php_server';

/** 4 états de la pastille de sécurité cliquable d'en-tête (`Option H1`). */
export type HeaderSecurityState =
  | 'unsecured'
  | 'locked_unencrypted'
  | 'carnet_encrypted'
  | 'all_encrypted';

// ---------------------------------------------------------------------------
// 5. PAYLOADS JSON PURS & « UNKNOWN-FIELD PASS-THROUGH »
// ---------------------------------------------------------------------------

/** Valeur scalaire JSON sérialisable. */
export type JsonPrimitive = string | number | boolean | null;

/** Valeur JSON récursive pure. */
export type JsonValue = JsonPrimitive | JsonObject | JsonArray;

/** Tableau JSON récursif. */
export type JsonArray = JsonValue[];

/** Objet JSON pur à clés textuelles. */
export interface JsonObject {
  [key: string]: JsonValue;
}

/**
 * Sac de champs inconnus préservés intacts entre versions v2
 * (invariant « Unknown-Field Pass-Through », REGLES_PROJET.md §3.6).
 */
export type UnknownFieldsBag = Record<string, JsonValue>;
