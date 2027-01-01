/**
 * @file src/contracts/commands.ts
 * @description Contrats purs (0 octet runtime) du Micro-Noyau (`src/kernel/`) :
 *   `CommandBusContract`, commandes typées `AppCommand`, pile `Undo/Redo` scopée par
 *   Carnet, notifications 4 niveaux (dont `4B`), bandeaux permanents et `ProgressBusContract`
 *   (`ARCHITECTURE_TECHNIQUE §12.2 & §12.8`, `REGLES_CONCEPTION_DEV.md §2 & §4.1`).
 */

import type {
  HlcTimestamp,
  JsonObject,
  ProgressPresentationMode,
  RecurrenceIdempotencyKey,
  SystemStatusCode,
  UUIDv7,
} from './core.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  SyncEntityTable,
  SyncOpKind,
} from './store.ts';

// ---------------------------------------------------------------------------
// 1. COMMANDES MÉTIER TYPÉES (`AppCommand`) & RÉSULTATS D'EXÉCUTION
// ---------------------------------------------------------------------------

/** Discriminants exhaustifs des mutations passant par le `CommandBus`. */
export type AppCommandKind =
  | 'record.create'
  | 'record.update'
  | 'record.trash'
  | 'record.restore'
  | 'record.purge'
  | 'record.transfer_carnet'
  | 'record.propagate_wbs'
  | 'record.complete_recurrence'
  | 'record.detach_recurrence'
  | 'space.upsert'
  | 'space.delete'
  | 'brique.enable'
  | 'brique.purge_zero_trace'
  | 'link.upsert'
  | 'link.delete';

/** Origine humaine ou IA d'une commande ou requête (`9e` Prise Jour 1 « Parler à Cami »). */
export type AiActorKind = 'human' | 'ai';

/**
 * Niveau de sûreté en 3 paliers des actions IA (`Arbitrage n°29`) :
 * - `0` : lecture seule / navigation ;
 * - `1` : mutation réversible couverte par `Undo` ;
 * - `2` : action destructive ou sensible exigeant une confirmation humaine réelle.
 */
export type AiSafetyTier = 0 | 1 | 2;

/** Champs transversaux de sécurité, d'idempotence et de routage de toute commande. */
export interface AppCommandBase {
  /** Jeton anti-double-soumission sur formulaires et déclenchements rapides. */
  readonly idempotencyToken?: string;
  /** Carnet cible vérifié en Lecture seule et routé depuis un Carnet combiné. */
  readonly targetCarnetId?: UUIDv7 | null;
  readonly actorUserId?: UUIDv7 | null;
  /** Acteur à l'origine de la commande (humain par défaut, ou `'ai'`). */
  readonly actorKind?: AiActorKind;
}

/** Portée d'une propagation WBS atomique parent -> sous-éléments (`Arbitrage n°26`). */
export type WbsPropagationScope =
  | 'dates_shift'
  | 'status_close'
  | 'status_intermediate'
  | 'status_reopen_parent'
  | 'attributes_apply'
  | 'branch_move';

/** Union discriminée de toutes les commandes d'écriture transitant par `CommandBus`. */
export type AppCommand =
  | (AppCommandBase & {
      readonly kind: 'record.create';
      readonly record: CanonicalRecord;
    })
  | (AppCommandBase & {
      readonly kind: 'record.update';
      readonly recordId: UUIDv7;
      readonly patch: Partial<CanonicalRecord>;
      /** Opt-out de la réouverture automatique d'ancêtres `'termine'`/`'archivable'` (`I.6`). */
      readonly skipReopenAncestors?: boolean;
      /** Préserve `updatedAtMs` lors des acquittements/reports de rappels (`I.8`). */
      readonly preserveUpdatedAtMs?: boolean;
    })
  | (AppCommandBase & {
      readonly kind: 'record.trash';
      readonly recordIds: readonly UUIDv7[];
      readonly cascadeActiveChildren?: boolean;
    })
  | (AppCommandBase & {
      readonly kind: 'record.restore';
      readonly recordIds: readonly UUIDv7[];
    })
  | (AppCommandBase & {
      readonly kind: 'record.purge';
      readonly recordIds: readonly UUIDv7[];
      readonly confirmedDoubleCheck: boolean;
    })
  | (AppCommandBase & {
      readonly kind: 'record.transfer_carnet';
      readonly rootRecordIds: readonly UUIDv7[];
      readonly sourceCarnetId: UUIDv7 | null;
      readonly destinationCarnetId: UUIDv7;
      readonly mode: 'copy' | 'move';
      readonly enableBriqueIds?: readonly string[];
    })
  | (AppCommandBase & {
      readonly kind: 'record.propagate_wbs';
      readonly parentRecordId: UUIDv7;
      readonly scope: WbsPropagationScope;
      /** Décalage calendaire `DST`-safe en jours, préféré à `deltaMs` (`I.6`). */
      readonly deltaDays?: number;
      readonly deltaMs?: number;
      readonly targetStatus?: SystemStatusCode;
      readonly attributesPatch?: JsonObject;
    })
  | (AppCommandBase & {
      readonly kind: 'record.complete_recurrence';
      readonly seriesRecordId: UUIDv7;
      readonly idempotencyKey: RecurrenceIdempotencyKey;
      readonly completedAtMs: number;
      readonly nextStatusCode?: SystemStatusCode;
      /** Clonage paresseux du sous-arbre WBS d'une série récurrente (`I.7`). */
      readonly cloneSubtree?: boolean;
    })
  | (AppCommandBase & {
      readonly kind: 'record.detach_recurrence';
      readonly seriesRecordId: UUIDv7;
      readonly idempotencyKey: RecurrenceIdempotencyKey;
      readonly overridePatch: Partial<CanonicalRecord>;
      /** Réabsorption v1 (`J1 -> J2 -> J1`) : supprime l'exception redondante en 1 Undo atomique. */
      readonly reabsorbRecordId?: UUIDv7;
    })
  | (AppCommandBase & {
      readonly kind: 'space.upsert';
      readonly space: CanonicalSpace;
    })
  | (AppCommandBase & {
      readonly kind: 'space.delete';
      readonly spaceId: UUIDv7;
      readonly confirmedDoubleCheck: boolean;
    })
  | (AppCommandBase & {
      readonly kind: 'brique.enable';
      readonly carnetId: UUIDv7;
      readonly briqueId: string;
      readonly instanceId?: string;
      readonly instanceLabel?: string;
      readonly initialConfigPatch?: JsonObject;
    })
  | (AppCommandBase & {
      readonly kind: 'brique.purge_zero_trace';
      readonly carnetId: UUIDv7;
      readonly briqueId: string;
      readonly instanceId?: string;
      readonly confirmedDoubleCheck: boolean;
    })
  | (AppCommandBase & {
      readonly kind: 'link.upsert';
      readonly link: CanonicalLink;
    })
  | (AppCommandBase & {
      readonly kind: 'link.delete';
      readonly linkId: UUIDv7;
      readonly sourceRecordId?: UUIDv7;
    });

/** Codes de rejet structurés (toujours accompagnés des clés pédagogiques `4B`). */
export type CommandErrorCode =
  | 'READ_ONLY_CARNET'
  | 'LAST_ADMIN_PROTECTED'
  | 'LOCKED_VAULT'
  | 'ENTITLEMENT_RESTRICTED'
  | 'AI_HUMAN_CONFIRMATION_REQUIRED'
  | 'MODULE_DISABLED'
  | 'QUOTA_EXCEEDED'
  | 'CONFLICT'
  | 'VALIDATION_ERROR';

/** Résultat déterministe d'une commande `CommandBus` (succès ou rejet pédagogique `4B`). */
export type CommandExecutionResult =
  | {
      readonly ok: true;
      readonly affectedIds: readonly UUIDv7[];
      readonly transactionId?: UUIDv7;
      readonly parentDetachedToRoot?: boolean;
    }
  | {
      readonly ok: false;
      readonly code: CommandErrorCode;
      readonly whyKey: string;
      readonly howToUnblockKey: string;
      readonly shortcutActionId?: string;
    };

// ---------------------------------------------------------------------------
// 2. PILE UNDO / REDO SCOPÉE PAR CARNET & CONTRAT `CommandBusContract`
// ---------------------------------------------------------------------------

/** Opération inversible élémentaire rejouée en `do` ou `undo`. */
export interface UndoableOperation {
  readonly entityTable: SyncEntityTable;
  readonly entityId: UUIDv7;
  readonly opKind: SyncOpKind;
  readonly patch: JsonObject;
}

/** Couple `(entityId, expectedHlc)` pour l'invalidation ciblée sur delta distant `DeltaSync`. */
export interface UndoExpectedEntityHlc {
  readonly entityId: UUIDv7;
  readonly expectedHlc: HlcTimestamp;
}

/** Transaction atomique inversible empilée en RAM (30 actions/Carnet, plafond global 60). */
export interface UndoableTransaction {
  readonly transactionId: UUIDv7;
  readonly carnetId: UUIDv7;
  readonly labelKey: string;
  readonly createdAtMs: number;
  readonly expectedEntityHlcs: ReadonlyArray<UndoExpectedEntityHlc>;
  readonly doOps: readonly UndoableOperation[];
  readonly undoOps: readonly UndoableOperation[];
}

/** État courant de la pile `Undo / Redo` pour un Carnet donné. */
export interface UndoHistorySnapshot {
  readonly carnetId: UUIDv7;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly undoCount: number;
  readonly redoCount: number;
  readonly lastLabelKey: string | null;
}

/** Lot atomique de commandes exécuté en 1 seule transaction `Undo` (`9e` Prise Jour 1). */
export interface CommandBatch {
  readonly batchId: UUIDv7;
  readonly carnetId: UUIDv7 | null;
  readonly labelKey: string;
  readonly actorKind?: AiActorKind;
  readonly actorUserId?: UUIDv7 | null;
  readonly idempotencyToken?: string;
  readonly commands: readonly AppCommand[];
}

/**
 * Contrat du bus central de commandes : verrou Lecture seule, anti-verrouillage Admin,
 * routage Carnet combiné, propagation WBS atomique, lots `CommandBatch` et pile `Undo / Redo`.
 */
export interface CommandBusContract {
  dispatch(command: AppCommand): Promise<CommandExecutionResult>;
  dispatchBatch(batch: CommandBatch): Promise<CommandExecutionResult>;
  undo(carnetId: UUIDv7): Promise<CommandExecutionResult>;
  redo(carnetId: UUIDv7): Promise<CommandExecutionResult>;
  getUndoSnapshot(carnetId: UUIDv7): UndoHistorySnapshot;
  invalidateForRemoteEntities(entityIds: readonly UUIDv7[]): number;
  purgeForVaultScope(carnetId: UUIDv7): void;
}

// ---------------------------------------------------------------------------
// 3. NOTIFICATIONS 4 NIVEAUX (DONT `4B`) & BANDEAUX PERMANENTS
// ---------------------------------------------------------------------------

/** 4 niveaux de `NotificationStack` (`blocked` = patron pédagogique persistant `4B`). */
export type UiNotificationLevel = 'info' | 'undo' | 'blocked' | 'critical';

/** Notification traduisible affichée dans la pile UI (jamais de `window.alert`). */
export interface UiNotification {
  readonly id: string;
  readonly level: UiNotificationLevel;
  readonly titleKey: string;
  readonly whyKey?: string;
  readonly howToUnblockKey?: string;
  readonly params?: Record<string, string | number>;
  readonly persistent: boolean;
  readonly autoDismissMs?: number;
  readonly actionLabelKey?: string;
  readonly onActionId?: string;
  readonly dedupeKey?: string;
}

/** Priorité stricte des bandeaux permanents d'en-tête (`1` = la plus haute). */
export type PermanentBannerPriority = 1 | 2 | 3;

/** Nature d'un bandeau permanent système. */
export type PermanentBannerKind =
  | 'multi_tab_standby'
  | 'pwa_update_ready'
  | 'entitlement_readonly';

/** État déclaratif d'un bandeau permanent (`deferredWhileModalOpen` pour mise à jour PWA). */
export interface PermanentBannerState {
  readonly kind: PermanentBannerKind;
  readonly priority: PermanentBannerPriority;
  readonly visible: boolean;
  readonly deferredWhileModalOpen?: boolean;
}

// ---------------------------------------------------------------------------
// 4. BUS UNIQUE DE PROGRESSION FLUIDE (`ProgressBusContract` — 10e BRIQUE SOCLE)
// ---------------------------------------------------------------------------

/** Régime de progression (phase externe opaque sans faux `%` vs phase mesurée). */
export type ProgressPhaseMode = 'indeterminate' | 'determinate';

/** Source émettrice d'un événement de progression vers l'UI. */
export type ProgressSource = 'data_worker' | 'compute_worker' | 'kernel';

/** Événement unidirectionnel de progression fluide (seuil anti-clignotement `250 ms`). */
export interface ProgressEvent {
  readonly operationId: string;
  readonly source: ProgressSource;
  readonly presentation: ProgressPresentationMode;
  readonly phaseMode: ProgressPhaseMode;
  readonly labelKey: string;
  readonly labelParams?: Record<string, string | number>;
  readonly percent?: number;
  readonly cancellable: boolean;
  readonly done?: boolean;
  readonly cancelled?: boolean;
  readonly errorCode?: string;
}

/** Paramètres d'ouverture d'une opération longue sur `ProgressBus`. */
export interface ProgressStartOptions {
  readonly operationId?: string;
  readonly source: ProgressSource;
  readonly presentation: ProgressPresentationMode;
  readonly phaseMode: ProgressPhaseMode;
  readonly labelKey: string;
  readonly labelParams?: Record<string, string | number>;
  readonly cancellable: boolean;
  readonly onCancel?: () => void;
}

/** Poignée retournée à l'appelant lors du démarrage d'une opération longue. */
export interface ProgressOperationHandle {
  readonly operationId: string;
  readonly signal: AbortSignal;
}

/** Écouteur abonné aux opérations actives du `ProgressBus`. */
export type ProgressBusListener = (events: readonly ProgressEvent[]) => void;

/** Contrat du bus unique de progression fluide reliant Workers et UI. */
export interface ProgressBusContract {
  start(options: ProgressStartOptions): ProgressOperationHandle;
  emit(event: ProgressEvent): void;
  complete(operationId: string, errorCode?: string): void;
  cancel(operationId: string): boolean;
  subscribe(listener: ProgressBusListener): () => void;
  getActiveOperations(): readonly ProgressEvent[];
}
