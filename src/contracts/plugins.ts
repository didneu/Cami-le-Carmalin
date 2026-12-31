/**
 * @file src/contracts/plugins.ts
 * @description Contrats purs (0 octet runtime) des commandes transverses de plugins :
 *   `BriquePlugin`, `ViewPlugin`, `CarnetBlueprint`, `CarnetInstanceConfig` et
 *   `FieldRegistryContract` (`ARCHITECTURE_TECHNIQUE §12.2`, `REGLES_CONCEPTION_DEV.md §4.2–§4.3`).
 */

import type {
  CarnetToneId,
  JsonObject,
  JsonValue,
  PriorityCode,
  RecurrenceIdempotencyKey,
  SchemaVersion,
  SystemStatusCode,
  TimeMode,
  UUIDv7,
  UnknownFieldsBag,
} from './core.ts';
import type {
  ArchivePolicyConfig,
  CanonicalRecord,
  CanonicalSpace,
  TrashPolicyConfig,
  VaultKeyRing,
} from './store.ts';
import type {
  CarnetAccessRule,
  CarnetTableDefinition,
  DataDictionaryEntry,
  FieldDefinition,
  FieldType,
  SavedViewConfig,
} from './extensibility.ts';
import type { CapabilityId } from './entitlements.ts';
import type { CommandBusContract, ProgressBusContract } from './commands.ts';
import type { QueryBusContract, UiActionBusContract } from './aiPilot.ts';
import type { RecurrenceAnchorKey } from './workerQueries.ts';

// ---------------------------------------------------------------------------
// 1. ABSTRACTION DE CONTENEUR COMPATIBLE DOM & WEB WORKER (STRICT TS)
// ---------------------------------------------------------------------------

/**
 * Forme structurelle minimale d'un nœud conteneur DOM (`HTMLElement` satisfait
 * nativement ce contrat sans nécessiter `lib: ["DOM"]` dans `tsconfig.worker.json`).
 */
export interface DomContainerLike {
  readonly nodeType: number;
  readonly isConnected: boolean;
  textContent: string | null;
}

// ---------------------------------------------------------------------------
// 2. BRIQUES MODULAIRES ÉTANCHES (`BriquePlugin`) — ZÉRO TRACE & OPTION B
// ---------------------------------------------------------------------------

/** Rapport d'audit de présence de données d'une brique sur un ensemble d'éléments. */
export interface BriqueUsageReport {
  readonly briqueId: string;
  readonly instanceId?: string;
  readonly affectedRecordsCount: number;
  readonly labelsCount: number;
  readonly summaryKey: string;
}

/** Résultat détaillé du garde-fou d'archivage fourni par une brique (`I.4`). */
export interface BriqueArchiveGuardResult {
  readonly allowed: boolean;
  readonly reasonKey?: string;
  readonly blockingRecordIds?: readonly UUIDv7[];
}

/** Préparation déclarative d'un Carnet cible avant transfert inter-Carnets. */
export interface BriqueTransferPreparationResult {
  readonly nextSpacePatch: JsonObject;
  readonly addedReferenceCount: number;
}

/** Contexte transmis à `BriquePlugin.mount()` (conteneur cible, portée et bus noyau). */
export interface BriqueMountContext<TContainer = DomContainerLike> {
  readonly carnetId: UUIDv7;
  /** Format `'<briqueId>:<uuidv7>'` lorsque `allowMultipleInstances === true`. */
  readonly instanceId?: string;
  readonly space: CanonicalSpace;
  readonly container: TContainer;
  readonly readOnly: boolean;
  readonly enabledModules: readonly string[];
  readonly carnetPrimaryDateField?: RecurrenceAnchorKey;
  readonly commandBus?: CommandBusContract;
  readonly progressBus?: ProgressBusContract;
  readonly queryBus?: QueryBusContract;
  readonly uiActionBus?: UiActionBusContract;
  readonly signal?: AbortSignal;
}

/**
 * Contrat d'une Brique modulaire étanche chargée paresseusement via `import()`.
 * - `alwaysActive: true` est réservé exclusivement aux 12 briques socles obligatoires
 *   absentes de *Sélection de modules*.
 * - `isTransversalShared: true` (ex. `acteurs`, `ressources`) protège les référentiels
 *   transversaux (`owner_carnet_id IS NULL` / `shared_catalog`) lors de `purgeZeroTrace`.
 */
export interface BriquePlugin<TContainer = DomContainerLike> {
  readonly id: string;
  readonly labelKey: string;
  readonly descriptionKey: string;
  readonly iconId: string;
  readonly alwaysActive?: boolean;
  readonly allowMultipleInstances?: boolean;
  readonly requiredCapability?: CapabilityId;
  readonly isTransversalShared?: boolean;
  mount(ctx: BriqueMountContext<TContainer>): void | Promise<void>;
  unmount(): void | Promise<void>;
  canArchiveRecords?(
    records?: readonly CanonicalRecord[],
    space?: CanonicalSpace
  ): boolean | BriqueArchiveGuardResult;
  detecterUsageDansDonnees(
    records: readonly CanonicalRecord[],
    space: CanonicalSpace
  ): BriqueUsageReport | null;
  preparerDestinationAvantTransfert(
    records: readonly CanonicalRecord[],
    targetSpace: CanonicalSpace
  ): BriqueTransferPreparationResult;
  purgeZeroTrace(carnetId: UUIDv7, instanceId?: string): Promise<void>;
  getDataDictionaryEntries?(
    carnetId: UUIDv7,
    instanceId?: string
  ): readonly DataDictionaryEntry[];
}

// ---------------------------------------------------------------------------
// 3. VUES AUTONOMES (`ViewPlugin`)
// ---------------------------------------------------------------------------

/** État partagé de la barre d'action fixe (structurellement identique à `FixedBarState`). */
export interface ViewActionBarState {
  readonly activeRecordId: string | null;
  readonly activeRecordTitle?: string;
  readonly expandedIds: ReadonlySet<string>;
  readonly selectedIds: ReadonlySet<string>;
}

/** Métadonnées d'occurrence projetée en Vue Liste (clé composite anti-ambiguïté `A1`). */
export interface ProjectedListOccurrenceMeta {
  readonly displayId: string;
  readonly seriesRecordId: UUIDv7;
  readonly occurrenceKey: RecurrenceIdempotencyKey;
  readonly isVirtualOccurrence: boolean;
  readonly isDetachedOccurrence?: boolean;
}

/** Position de dépôt hiérarchique WBS lors d'un glisser-déposer en Vue Liste. */
export type ListRecordHierarchyDropPosition = 'before' | 'after' | 'inside' | 'root';

/** Plan pur de déplacement hiérarchique WBS et d'adoption éventuelle de date cible. */
export interface ListRecordHierarchyMove {
  readonly movedRecordId: UUIDv7;
  readonly targetRecordId: UUIDv7 | null;
  readonly position: ListRecordHierarchyDropPosition;
  readonly nextParentId: UUIDv7 | null;
  readonly rankUpdates: ReadonlyArray<{ readonly id: UUIDv7; readonly rankKey: string }>;
  readonly adoptedPrimaryDate: string | null;
  readonly descendantDateShiftDays: number;
  readonly blockedReason?: 'locked_noop' | 'forbidden';
}

/** Contexte transmis à `ViewPlugin.mount()` / `update()` pour le rendu d'une vue de Carnet. */
export interface ViewMountContext<TContainer = DomContainerLike> {
  readonly carnetId: UUIDv7;
  readonly space: CanonicalSpace;
  readonly container: TContainer;
  readonly activeTableId?: UUIDv7 | null;
  readonly readOnly: boolean;
  readonly enabledModules: readonly string[];
  readonly carnetPrimaryDateField?: RecurrenceAnchorKey;
  readonly savedView?: SavedViewConfig | null;
  readonly records?: readonly CanonicalRecord[];
  readonly totalInCarnet?: number;
  readonly visibleCount?: number;
  readonly includeTrashed?: boolean;
  readonly hasActiveFilters?: boolean;
  readonly hiddenByDefaultsCount?: number;
  readonly hiddenCompletedCount?: number;
  readonly hiddenArchivableCount?: number;
  readonly hiddenRecurrencesCount?: number;
  readonly activeRecordId?: string | null;
  readonly selectedIds?: ReadonlySet<string>;
  readonly expandedIds?: ReadonlySet<string>;
  readonly expandedDetailIds?: ReadonlySet<string>;
  readonly dndNestingEnabled?: boolean;
  readonly adoptTargetDateOnDrop?: boolean;
  readonly useExternalActionBar?: boolean;
  readonly projectedOccurrences?: Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  readonly searchDirectMatchIds?: ReadonlySet<string>;
  readonly searchAncestorIds?: ReadonlySet<string>;
  readonly customFields?: readonly FieldDefinition[];
  readonly statusLabels?: Readonly<Record<string, string>>;
  readonly priorityLabels?: Readonly<Record<string, string>>;
  readonly categoryLabels?: Readonly<Record<string, string>>;
  readonly nowMs?: number;
  readonly onQuickCreate?: (title: string, statusCode: SystemStatusCode) => void;
  readonly onOpenRecord?: (
    recordId: UUIDv7,
    occurrenceKey?: RecurrenceIdempotencyKey | null
  ) => void;
  readonly onActivateRecord?: (recordId: string | null) => void;
  readonly onToggleExpand?: (recordId: UUIDv7, expandedIds: ReadonlySet<string>) => void;
  readonly onToggleDetails?: (recordId: string, expanded: boolean) => void;
  readonly onToggleDone?: (recordId: string, done: boolean) => void;
  readonly onCompleteOccurrence?: (
    seriesRecordId: UUIDv7,
    occurrenceKey: RecurrenceIdempotencyKey
  ) => void;
  readonly onDetachOccurrence?: (
    seriesRecordId: UUIDv7,
    occurrenceKey: RecurrenceIdempotencyKey
  ) => void;
  readonly onAction?: (actionId: string, state: ViewActionBarState) => void;
  readonly onReorderRecord?: (recordId: UUIDv7, nextRankKey: string) => void;
  readonly onMoveRecord?: (move: ListRecordHierarchyMove) => void;
  readonly onRestoreRecord?: (recordId: UUIDv7) => void;
  readonly onPurgeRecord?: (recordId: UUIDv7) => void;
  readonly onResetFilters?: () => void;
  readonly onShowHiddenDefaults?: () => void;
  readonly onBackToCarnet?: () => void;
  readonly onSelectionChange?: (selectedIds: ReadonlySet<string>) => void;
  readonly supportsVoiceInput?: boolean;
  readonly onVoiceInputRequest?: (signal?: AbortSignal) => void;
  readonly commandBus?: CommandBusContract;
  readonly progressBus?: ProgressBusContract;
  readonly queryBus?: QueryBusContract;
  readonly uiActionBus?: UiActionBusContract;
  readonly signal?: AbortSignal;
}

/** Contrat d'une Vue autonome chargée à la volée via `import()` (zéro import croisé). */
export interface ViewPlugin<TContainer = DomContainerLike> {
  readonly id: string;
  readonly labelKey: string;
  readonly iconId: string;
  readonly supportsMultitable?: boolean;
  readonly requiredCapability?: CapabilityId;
  mount(ctx: ViewMountContext<TContainer>): void | Promise<void>;
  update?(ctx: ViewMountContext<TContainer>): void | Promise<void>;
  unmount(): void | Promise<void>;
}

// ---------------------------------------------------------------------------
// 4. TEMPLATES D'ARCHÉTYPES (`CarnetBlueprint`) & INSTANCES (`CarnetInstanceConfig`)
// ---------------------------------------------------------------------------

/** Groupe public des 58+ archétypes de Carnets (`29 + 29` à parité stricte). */
export type CarnetPublicGroup = 'particuliers' | 'entreprises';

/** Manifeste JSON pur d'un Template d'archétype (`src/templates/`, 0 octet JS au boot). */
export interface CarnetBlueprint {
  readonly templateId: string;
  readonly publicGroup: CarnetPublicGroup;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly noticeHtmlId: string;
  readonly iconId: string;
  readonly defaultToneId: CarnetToneId;
  readonly defaultTimeMode: TimeMode;
  readonly defaultViewId: string;
  readonly allowedViewIds: readonly string[];
  readonly defaultEnabledModules: readonly string[];
  readonly defaultCategoryId?: string | null;
  readonly defaultVisibleFieldIds?: readonly string[];
  readonly defaultFields?: readonly FieldDefinition[];
  readonly defaultStatus?: SystemStatusCode;
  readonly defaultPriority?: PriorityCode | null;
  readonly hideCompletedByDefault?: boolean;
  readonly hideArchivableByDefault?: boolean;
  readonly hideRecurrencesByDefault?: boolean;
  readonly tables?: readonly CarnetTableDefinition[];
  readonly requiredCapability?: CapabilityId;
  readonly schemaVersion: SchemaVersion;
  readonly unknownFields?: UnknownFieldsBag;
}

/** Configuration complète d'une instance de Carnet stockée dans `spaces.payload_json`. */
export interface CarnetInstanceConfig {
  readonly categoryId: UUIDv7 | string | null;
  readonly iconId: string;
  readonly toneId: CarnetToneId;
  readonly timeMode: TimeMode;
  readonly defaultViewId: string;
  readonly enabledModules: string[];
  readonly hideCompletedByDefault: boolean;
  readonly hideArchivableByDefault: boolean;
  readonly hideRecurrencesByDefault: boolean;
  readonly customFields: FieldDefinition[];
  readonly tables?: CarnetTableDefinition[];
  readonly savedViews: SavedViewConfig[];
  readonly access: CarnetAccessRule;
  readonly trashPolicy: TrashPolicyConfig;
  readonly archivePolicy: ArchivePolicyConfig;
  readonly vaultKeyRing?: VaultKeyRing | null;
  readonly settings: JsonObject;
  readonly unknownFields?: UnknownFieldsBag;
}

// ---------------------------------------------------------------------------
// 5. REGISTRE DÉCLARATIF UNIQUE DE CHAMPS (`FieldRegistryContract`)
// ---------------------------------------------------------------------------

/** Contexte de rendu d'un champ atomique ou relationnel dans `UniversalRenderer`. */
export type FieldRenderMode = 'form' | 'badge' | 'cell' | 'filter';

/** Descripteur enregistré dans le `FieldRegistry` pour un `FieldType` donné. */
export interface FieldRendererDescriptor<TContainer = DomContainerLike> {
  readonly fieldType: FieldType;
  readonly labelKey: string;
  readonly supportsSorting?: boolean;
  readonly supportsFiltering?: boolean;
  formatDisplayValue(value: JsonValue | undefined, field: FieldDefinition): string;
  render?(
    container: TContainer,
    field: FieldDefinition,
    value: JsonValue | undefined,
    mode: FieldRenderMode
  ): void;
}

/** Contrat du registre central de champs partagé par Templates, Mode Simple et Mode Expert. */
export interface FieldRegistryContract<TContainer = DomContainerLike> {
  register(descriptor: FieldRendererDescriptor<TContainer>): void;
  get(fieldType: FieldType): FieldRendererDescriptor<TContainer> | undefined;
  listAll(): readonly FieldRendererDescriptor<TContainer>[];
  has(fieldType: FieldType): boolean;
}
