/**
 * @file src/contracts/extensibility.ts
 * @description Contrats purs (0 octet runtime) des Prises Extensibles Jour 1
 *   (prises 1 à 6, 8e prise Multi-Utilisateurs, DataDictionary et micro-prises
 *   Carnets bases relationnelles multitables — ARCHITECTURE_TECHNIQUE §10 & §12.2).
 */

import type {
  AppMode,
  CarnetAccessLevel,
  CarnetToneId,
  CarnetVisibility,
  JsonObject,
  JsonValue,
  SchemaVersion,
  SupportedLocale,
  TimeMode,
  UUIDv7,
  UnknownFieldsBag,
  UserRole,
} from './core.ts';
import type {
  AppLockConfig,
  DismissedDuplicatePair,
  PendingResetEnvelope,
} from './store.ts';

// ---------------------------------------------------------------------------
// 1. MICRO-PRISES MULTITABLES (`Arbitrage n°28`) & PALETTE DE CHAMPS
// ---------------------------------------------------------------------------

/** Cardinalité d'une relation typée entre tables (`links.relation_type = 'rel_<fieldId>'`). */
export type RelationCardinality = '1-1' | '1-N' | 'N-N';

/** Configuration déclarative d'un champ Relation multitable ou inter-entités. */
export interface RelationFieldConfig {
  readonly targetTableId: UUIDv7;
  readonly targetCarnetId?: UUIDv7 | null;
  readonly cardinality: RelationCardinality;
  readonly inverseLabelKey?: string;
  readonly strongDependency?: boolean;
  readonly linkMetaFields?: FieldDefinition[];
}

/** Configuration d'un champ miroir lecture seule (`Lookup`) tiré d'une fiche reliée. */
export interface LookupFieldConfig {
  readonly relationFieldId: UUIDv7;
  readonly targetFieldId: UUIDv7;
}

/** Agrégations exactes autorisées sur un champ `Rollup` (centimes `INTEGER` via `sum_cents`). */
export type RollupAggregation =
  | 'count'
  | 'sum'
  | 'sum_cents'
  | 'avg'
  | 'min'
  | 'max'
  | 'concat';

/** Configuration d'un champ d'agrégation (`Rollup`) évalué sans cycle dans `ComputeWorker`. */
export interface RollupFieldConfig {
  readonly relationFieldId: UUIDv7;
  readonly targetFieldId?: UUIDv7;
  readonly aggregation: RollupAggregation;
}

/** Palette déclarative des 19 types atomiques et relationnels de champs. */
export type FieldType =
  | 'text'
  | 'long_text'
  | 'number'
  | 'money_cents'
  | 'date'
  | 'datetime'
  | 'boolean'
  | 'select'
  | 'multi_select'
  | 'url'
  | 'email'
  | 'phone'
  | 'address'
  | 'media'
  | 'sensor_measure'
  | 'relation'
  | 'lookup'
  | 'rollup'
  | 'formula';

/** Option d'un champ `select` ou `multi_select`. */
export interface FieldOptionItem {
  readonly id: string;
  readonly labelKey?: string;
  readonly customLabel?: string;
  readonly toneId?: CarnetToneId;
}

/**
 * Définition déclarative d'un champ (Template, champ personnalisé Mode Simple,
 * table multitable ou futur Module utilisateur). `fieldId` UUIDv7 est immuable.
 */
export interface FieldDefinition {
  readonly fieldId: UUIDv7;
  readonly tableId?: UUIDv7;
  readonly type: FieldType;
  readonly labelKey?: string;
  readonly customLabel?: string;
  readonly descriptionKey?: string;
  readonly customDescription?: string;
  readonly unit?: string;
  readonly required?: boolean;
  readonly options?: FieldOptionItem[];
  readonly relationConfig?: RelationFieldConfig;
  readonly lookupConfig?: LookupFieldConfig;
  readonly rollupConfig?: RollupFieldConfig;
  readonly formulaAst?: FormulaAstNode;
  readonly sensorKind?: SensorKind;
  readonly briqueId?: string;
  readonly showInList?: boolean;
  readonly filterable?: boolean;
  readonly sortable?: boolean;
  readonly order: number;
}

/** Définition déclarative d'une table interne dans un Carnet multitable (`records.kind = 'tbl_<tableId>'`). */
export interface CarnetTableDefinition {
  readonly tableId: UUIDv7;
  readonly labelKey?: string;
  readonly customLabel?: string;
  readonly iconId?: string;
  readonly isPrimary?: boolean;
  readonly fields: FieldDefinition[];
  readonly defaultViewId?: string;
}

// ---------------------------------------------------------------------------
// 2. DICTIONNAIRE DE DONNÉES (`DataDictionary`), VUES SAUVEGARDÉES & CRÉATION LIBRE
// ---------------------------------------------------------------------------

/** Provenance d'une entrée du `DataDictionary` (garantie Zéro Trace). */
export type DataDictionarySourceKind =
  | 'core'
  | 'brique'
  | 'custom'
  | 'user_module'
  | 'computed';

/** Type logique exposé dans le `DataDictionary` et la légende d'export `.zip`/`.xlsx`. */
export type DataDictionaryValueType = FieldType | 'status' | 'priority' | 'link';

/** Entrée traduisible du dictionnaire central scopée par `(carnetId, tableId?, fieldId)`. */
export interface DataDictionaryEntry {
  readonly carnetId: UUIDv7 | null;
  readonly tableId?: UUIDv7 | null;
  readonly fieldId: string;
  readonly sourceKind: DataDictionarySourceKind;
  readonly briqueId?: string;
  readonly shortLabelKey?: string;
  readonly shortLabelFallback?: string;
  readonly descriptionKey?: string;
  readonly descriptionFallback?: string;
  readonly valueType: DataDictionaryValueType;
  readonly unit?: string;
}

/** Opérateurs déclaratifs de filtre d'une vue sauvegardée. */
export type SavedViewFilterOperator =
  | 'eq'
  | 'neq'
  | 'contains'
  | 'not_contains'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'in'
  | 'not_in'
  | 'is_empty'
  | 'is_not_empty'
  | 'regex';

/** Règle de filtre déclarative d'une vue sauvegardée. */
export interface SavedViewFilterRule {
  readonly fieldId: string;
  readonly operator: SavedViewFilterOperator;
  readonly value?: JsonValue;
}

/** Règle de tri déclarative d'une vue sauvegardée. */
export interface SavedViewSortRule {
  readonly fieldId: string;
  readonly direction: 'asc' | 'desc';
}

/** Configuration persistée d'une vue (mono-table, table interne multitable ou multi-vues Expert). */
export interface SavedViewConfig {
  readonly viewId: UUIDv7;
  readonly tableId?: UUIDv7;
  readonly pluginId: string;
  readonly name: string;
  readonly filters: SavedViewFilterRule[];
  readonly sorts: SavedViewSortRule[];
  readonly visibleFieldIds?: string[];
  readonly groupByFieldId?: string;
}

/** Modèle de Carnet libre exportable sans donnée privée (`.cami-template.json`). */
export interface UserBlueprint {
  readonly blueprintId: UUIDv7;
  readonly name: string;
  readonly categoryId?: UUIDv7 | string;
  readonly iconId: string;
  readonly toneId: CarnetToneId;
  readonly timeMode: TimeMode;
  readonly enabledModules: string[];
  readonly customFields: FieldDefinition[];
  readonly tables?: CarnetTableDefinition[];
  readonly savedViews?: SavedViewConfig[];
  readonly schemaVersion: SchemaVersion;
  readonly unknownFields?: UnknownFieldsBag;
}

/** Identifiant préfixé d'un module déclaratif utilisateur (`records.facets['u_<uuid>']`). */
export type UserModuleId = `u_${string}`;

/** Définition versionnée d'un module déclaratif utilisateur (`.cami-module.json`). */
export interface UserModuleDefinition {
  readonly moduleId: UserModuleId;
  readonly name: string;
  readonly fields: FieldDefinition[];
  readonly schemaVersion: SchemaVersion;
  readonly unknownFields?: UnknownFieldsBag;
}

// ---------------------------------------------------------------------------
// 3. FORMULES DÉCLARATIVES AST PURES (`Jalon E.7`) — ZÉRO CODE EXÉCUTABLE
// ---------------------------------------------------------------------------

/** Opérateurs binaires purs autorisés dans l'AST déclaratif. */
export type FormulaBinaryOperator =
  | '+'
  | '-'
  | '*'
  | '/'
  | '=='
  | '!='
  | '<'
  | '<='
  | '>'
  | '>='
  | 'and'
  | 'or';

/** Opérateurs unaires purs autorisés dans l'AST déclaratif. */
export type FormulaUnaryOperator = '-' | 'not';

/** Fonctions pures blanches évaluables en sandbox dans `ComputeWorker`. */
export type FormulaFunctionName =
  | 'abs'
  | 'round'
  | 'floor'
  | 'ceil'
  | 'min'
  | 'max'
  | 'sum'
  | 'avg'
  | 'count'
  | 'concat'
  | 'coalesce'
  | 'days_between';

/**
 * Arbre syntaxique JSON 100 % déclaratif (zéro chaîne de code exécutable,
 * zéro `eval()` / `new Function()`).
 */
export type FormulaAstNode =
  | { readonly kind: 'literal'; readonly value: string | number | boolean | null }
  | { readonly kind: 'field_ref'; readonly fieldId: string; readonly scope?: 'self' | 'parent' | 'children' | 'links' }
  | { readonly kind: 'binary_op'; readonly op: FormulaBinaryOperator; readonly left: FormulaAstNode; readonly right: FormulaAstNode }
  | { readonly kind: 'unary_op'; readonly op: FormulaUnaryOperator; readonly operand: FormulaAstNode }
  | { readonly kind: 'fn_call'; readonly fn: FormulaFunctionName; readonly args: readonly FormulaAstNode[] }
  | { readonly kind: 'conditional'; readonly test: FormulaAstNode; readonly consequent: FormulaAstNode; readonly alternate: FormulaAstNode };

// ---------------------------------------------------------------------------
// 4. CAPTEURS MULTI-OS (`SensorAdapterContract`)
// ---------------------------------------------------------------------------

/** Types de capteurs pris en charge via ponts PWA / Capacitor / Tauri. */
export type SensorKind =
  | 'camera_barcode'
  | 'microphone_audio'
  | 'geolocation'
  | 'pedometer'
  | 'nfc'
  | 'bluetooth_scale';

/** Mode d'acquisition d'une mesure capteur. */
export type SensorAcquisitionMode = 'instant_capture' | 'periodic_delta';

/** État courant de disponibilité et consentement d'un capteur sur l'appareil. */
export type SensorCapabilityState =
  | 'available'
  | 'permission_required'
  | 'denied'
  | 'unavailable';

/** Mesure brute structurée retournée par un pont capteur. */
export interface SensorMeasurement {
  readonly sensorKind: SensorKind;
  readonly value: number | string;
  readonly unit?: string;
  readonly capturedAtMs: number;
  readonly accuracy?: number;
  readonly meta?: JsonObject;
}

/** Options facultatives d'acquisition capteur (fenêtre périodique ou annulation). */
export interface SensorReadOptions {
  readonly fromMs?: number;
  readonly toMs?: number;
  readonly signal?: AbortSignal;
}

/** Contrat universel d'adaptateur capteur (repli manuel garanti si indisponible). */
export interface SensorAdapterContract {
  readonly sensorKind: SensorKind;
  readonly acquisitionMode: SensorAcquisitionMode;
  readonly unit?: string;
  isAvailableOnCurrentDevice(): Promise<boolean>;
  getCapabilityState(): Promise<SensorCapabilityState>;
  requestConsent(): Promise<boolean>;
  readMeasurement(options?: SensorReadOptions): Promise<SensorMeasurement | null>;
}

// ---------------------------------------------------------------------------
// 5. 8E PRISE JOUR 1 — GOUVERNANCE MULTI-UTILISATEURS & CONTRÔLE D'ACCÈS
// ---------------------------------------------------------------------------

/** Préréglage d'affichage de la barre/menu d'actions (`Option M1`). */
export type UserMenuPreset = 'epure' | 'complet' | 'personnalise';

/** Préférences synchronisées de composition et d'ordre des menus (`user_profile`). */
export interface UserMenuPreferences {
  readonly preset: UserMenuPreset;
  readonly pinnedActionIds: string[];
  readonly actionOrder: string[];
}

/** Profil utilisateur canonique stocké dans `spaces (kind = 'user_profile')`. */
export interface UserProfile {
  readonly userId: UUIDv7;
  readonly displayName: string;
  readonly email?: string;
  readonly personRecordId?: UUIDv7 | null;
  readonly icsOwnCalendarTarget?: string;
  readonly icsPreferLocalOpen?: boolean;
  readonly role: UserRole;
  readonly locale: SupportedLocale;
  readonly allowedAppMode: AppMode;
  readonly defaultPublicCarnetAccess: CarnetAccessLevel;
  readonly canCreatePrivateCarnet: boolean;
  readonly canShareOwnCarnet: boolean;
  readonly canCreatePublicCarnet: boolean;
  readonly categoryOverrides?: Record<UUIDv7, string>;
  readonly menuPrefs: UserMenuPreferences;
  readonly appLockConfig?: AppLockConfig;
  readonly pendingResetEnvelope?: PendingResetEnvelope | null;
  readonly dismissedDuplicatePairs?: DismissedDuplicatePair[];
  readonly dismissedTemplateNotices?: readonly string[];
  readonly unknownFields?: UnknownFieldsBag;
}

/** Règle de propriété et d'accès d'un Carnet (`visibility: 'private'` par défaut). */
export interface CarnetAccessRule {
  readonly visibility: CarnetVisibility;
  readonly ownerUserId: UUIDv7 | null;
  readonly acl: Record<UUIDv7, CarnetAccessLevel>;
}

/** Contrat de résolution du contexte utilisateur courant et des droits d'accès. */
export interface UserContextContract {
  getActiveUser(): UserProfile | null;
  listUsers(): readonly UserProfile[];
  getEffectiveAccess(rule: CarnetAccessRule, user?: UserProfile | null): CarnetAccessLevel;
  canWriteCarnet(rule: CarnetAccessRule, user?: UserProfile | null): boolean;
  isLastActiveAdmin(userId: UUIDv7): boolean;
  canUseExpertMode(user?: UserProfile | null): boolean;
}
