/**
 * @file src/contracts/aiPilot.ts
 * @description Contrats purs (0 octet runtime) de la 9e Prise Extensible Jour 1 :
 *   pilotage IA optionnel « Parler à Cami » (`Arbitrage n°29`, `REGLES_CONCEPTION_DEV.md §4.4`,
 *   `ARCHITECTURE_TECHNIQUE §10`). Bus déclaratifs `QueryBusContract` et `UiActionBusContract`,
 *   instantané `AppContextSnapshot`, adaptateur agnostique `AiProviderAdapter`,
 *   configuration chiffrée `AiUserConfig` / `EncryptedApiKeyEnvelope` et contrat paresseux `AiPilotContract`.
 */

import type {
  JsonObject,
  SupportedLocale,
  SystemStatusCode,
  UUIDv7,
  UnknownFieldsBag,
} from './core.ts';
import type {
  CanonicalLink,
  CanonicalRecord,
  CanonicalSpace,
  SpaceKind,
} from './store.ts';
import type {
  DataDictionaryEntry,
  FieldDefinition,
} from './extensibility.ts';
import type {
  AiActorKind,
  AiSafetyTier,
  CommandBatch,
  CommandBusContract,
  UiNotification,
} from './commands.ts';
import type {
  PaginatedRecordsPage,
  PaginatedRecordsQuery,
} from './workers.ts';

export type { AiActorKind, AiSafetyTier, CommandBatch } from './commands.ts';

// ---------------------------------------------------------------------------
// 1. BUS DE REQUÊTES TYPÉES (`QueryBusContract`) — LECTURES PAGINÉES & ISOLATION VAULT
// ---------------------------------------------------------------------------

/** Requête paginée sur `records` avec séquence anti-course et filtrage `vault_scope`. */
export interface QueryRecordsRequest extends PaginatedRecordsQuery {
  readonly requestSeq?: number;
  readonly actorKind?: AiActorKind;
  readonly cloudContext?: boolean;
  readonly allowVaultOptInCarnetIds?: readonly UUIDv7[];
}

/** Résultat paginé de `QueryBusContract.queryRecords`. */
export interface QueryRecordsResponse {
  readonly page: PaginatedRecordsPage;
  readonly requestSeq: number;
  readonly excludedVaultCount: number;
}

/** Options de lecture unitaire ou de liste respectant le contexte Cloud / coffre. */
export interface QueryAccessOptions {
  readonly includeDeleted?: boolean;
  readonly actorKind?: AiActorKind;
  readonly cloudContext?: boolean;
  readonly allowVaultOptInCarnetIds?: readonly UUIDv7[];
}

/** Requête sur le graphe relationnel `links` autour d'une fiche. */
export interface QueryLinksRequest {
  readonly recordId: UUIDv7;
  readonly direction?: 'outgoing' | 'incoming' | 'both';
  readonly relationType?: string;
  readonly scopeCarnetId?: UUIDv7 | null;
  readonly includeDeleted?: boolean;
  readonly actorKind?: AiActorKind;
  readonly cloudContext?: boolean;
  readonly allowVaultOptInCarnetIds?: readonly UUIDv7[];
}

/** Résumé auto-découvrable des champs et du `DataDictionary` d'un Carnet/table. */
export interface QuerySchemaSummary {
  readonly carnetId: UUIDv7 | null;
  readonly tableId?: UUIDv7 | null;
  readonly fields: readonly FieldDefinition[];
  readonly dictionary: readonly DataDictionaryEntry[];
}

/** Bus de lecture sûre vers `DataWorker` (aucun dump complet, respect `vault_scope`). */
export interface QueryBusContract {
  queryRecords(req: QueryRecordsRequest): Promise<QueryRecordsResponse>;
  getRecord(recordId: UUIDv7, opts?: QueryAccessOptions): Promise<CanonicalRecord | null>;
  getSpace(spaceId: UUIDv7 | 'app_global_preferences', opts?: QueryAccessOptions): Promise<CanonicalSpace | null>;
  listSpaces(kind?: SpaceKind, opts?: QueryAccessOptions): Promise<readonly CanonicalSpace[]>;
  queryLinks(req: QueryLinksRequest): Promise<readonly CanonicalLink[]>;
  getSchemaSummary(carnetId: UUIDv7 | null, tableId?: UUIDv7 | null): Promise<QuerySchemaSummary>;
}

// ---------------------------------------------------------------------------
// 2. BUS D'ACTIONS UI DÉCLARATIVES (`UiActionBusContract`) & INSTANTANÉ CONTEXTE
// ---------------------------------------------------------------------------

/** Union discriminée des actions d'interface déclaratives (zéro sélecteur CSS ni clic simulé). */
export type UiAction =
  | { readonly kind: 'open_carnet'; readonly carnetId: UUIDv7; readonly tableId?: UUIDv7 | null }
  | { readonly kind: 'open_home' }
  | { readonly kind: 'open_record'; readonly recordId: UUIDv7; readonly carnetId?: UUIDv7 | null }
  | { readonly kind: 'switch_view'; readonly viewId: string; readonly savedViewId?: UUIDv7 | null }
  | {
      readonly kind: 'apply_filters';
      readonly searchQuery?: string;
      readonly statusFilter?: readonly SystemStatusCode[];
      readonly includeArchived?: boolean;
      readonly includeTrashed?: boolean;
    }
  | { readonly kind: 'reset_filters' }
  | { readonly kind: 'open_modal'; readonly modalId: 'global' | 'device' | 'carnet' | 'shared' | 'backup_zip' }
  | { readonly kind: 'close_top_overlay' }
  | { readonly kind: 'notify'; readonly notification: UiNotification };

/** Instantané réactif du contexte affiché partagé entre UI manuelle et module IA. */
export interface AppContextSnapshot {
  readonly activeCarnetId: UUIDv7 | null;
  readonly activeCarnetName: string | null;
  readonly activeTableId: UUIDv7 | null;
  readonly activeViewId: string | null;
  readonly selectedRecordIds: readonly UUIDv7[];
  readonly searchQuery: string;
  readonly statusFilter: readonly SystemStatusCode[];
  readonly readOnly: boolean;
  readonly isVaultLocked: boolean;
  readonly locale: SupportedLocale;
  readonly aiReadOnlyMode: boolean;
  readonly aiCapabilityEnabled: boolean;
}

/** Bus déclaratif d'actions d'interface et d'observation du contexte courant. */
export interface UiActionBusContract {
  dispatchUiAction(action: UiAction): Promise<boolean>;
  registerHandler<K extends UiAction['kind']>(
    kind: K,
    handler: (action: Extract<UiAction, { readonly kind: K }>) => void | boolean | Promise<void | boolean>
  ): () => void;
  getContextSnapshot(): AppContextSnapshot;
  updateContextSnapshot(patch: Partial<AppContextSnapshot>): void;
  subscribeContext(listener: (snapshot: AppContextSnapshot) => void): () => void;
}

// ---------------------------------------------------------------------------
// 3. ADAPTATEUR FOURNISSEUR AGNOSTIQUE (`AiProviderAdapter`) & OUTILS
// ---------------------------------------------------------------------------

/** Familles de fournisseurs supportées sans verrouillage éditeur. */
export type AiProviderKind =
  | 'gemini_byok'
  | 'openai_compatible_byok'
  | 'anthropic_byok'
  | 'local_ollama'
  | 'os_native_ai'
  | 'managed_service';

/** Descripteur déclaratif d'un méta-outil exposé à l'IA avec palier de sûreté. */
export interface AiToolDescriptor {
  readonly name: string;
  readonly descriptionKey: string;
  readonly safetyTier: AiSafetyTier;
  readonly inputSchema: JsonObject;
}

/** Message d'un tour conversationnel (balisé anti-injection pour les retours d'outils). */
export interface AiTurnMessage {
  readonly role: 'user' | 'assistant' | 'tool';
  readonly content: string;
  readonly createdAtMs: number;
  readonly toolName?: string;
  readonly untrustedDataTagged?: boolean;
}

/** Appel d'outil structuré demandé par le modèle lors d'un tour. */
export interface AiToolCall {
  readonly callId: string;
  readonly toolName: string;
  readonly args: JsonObject;
}

/** Requête structurée adressée à un `AiProviderAdapter`. */
export interface AiProviderRequest {
  readonly messages: readonly AiTurnMessage[];
  readonly contextSnapshot: AppContextSnapshot;
  readonly tools: readonly AiToolDescriptor[];
  readonly maxToolSteps: number;
  readonly readOnlyMode: boolean;
  readonly signal?: AbortSignal;
  readonly estimatedInputTokens?: number;
}

/** Réponse structurée retournée par un `AiProviderAdapter`. */
export interface AiProviderResponse {
  readonly assistantText: string;
  readonly toolCalls: readonly AiToolCall[];
  readonly finishReason: 'stop' | 'tool_calls' | 'aborted' | 'limit_reached' | 'error';
  readonly estimatedInputTokens?: number;
  readonly estimatedOutputTokens?: number;
  readonly errorCode?: string;
}

/** Adaptateur interchangeable (BYOK, local Ollama, IA native OS ou relais managé). */
export interface AiProviderAdapter {
  readonly id: string;
  readonly kind: AiProviderKind;
  readonly requiresNetwork: boolean;
  readonly corsCompatibleInPwa: boolean;
  isAvailable(): Promise<boolean>;
  runTurn(req: AiProviderRequest): Promise<AiProviderResponse>;
}

// ---------------------------------------------------------------------------
// 4. CONFIGURATION UTILISATEUR CHIFFRÉE & CONTRAT PARESSEUX `AiPilotContract`
// ---------------------------------------------------------------------------

/** Enveloppe chiffrée `AES-GCM-256` (`PBKDF2-SHA256`) de clé API (jamais en clair). */
export interface EncryptedApiKeyEnvelope {
  readonly version: 1;
  readonly providerKind: AiProviderKind;
  readonly algorithm: 'AES-GCM-256';
  readonly kdf: 'PBKDF2-SHA256';
  readonly saltB64: string;
  readonly ivB64: string;
  readonly ciphertextB64: string;
  readonly updatedAtMs: number;
}

/** Préférences « Parler à Cami » persistées dans `user_profile` (zéro clé en clair). */
export interface AiUserConfig {
  readonly enabled: boolean;
  readonly readOnlyDefault: boolean;
  readonly preferredProvider: AiProviderKind | null;
  readonly syncEncryptedKeyAcrossDevices: boolean;
  readonly encryptedApiKeyEnvelope?: EncryptedApiKeyEnvelope | null;
  readonly vaultOptInCarnetIds: readonly UUIDv7[];
  readonly monthlyTokenAlertThreshold?: number | null;
  readonly unknownFields?: UnknownFieldsBag;
}

/** Forme structurelle minimale d'un conteneur DOM compatible Worker (`ARCHITECTURE_TECHNIQUE §12.2`). */
export interface AiDomContainerLike {
  readonly nodeType: number;
  readonly isConnected: boolean;
  textContent: string | null;
}

/** Contexte de montage du futur module paresseux `import()` « Parler à Cami ». */
export interface AiPilotMountContext<TContainer = AiDomContainerLike> {
  readonly container: TContainer;
  readonly queryBus: QueryBusContract;
  readonly commandBus: CommandBusContract;
  readonly uiActionBus: UiActionBusContract;
  readonly readOnlyMode: boolean;
  readonly signal?: AbortSignal;
}

/** Contrat du futur module satellite paresseux « Parler à Cami » (`0` octet au boot). */
export interface AiPilotContract<TContainer = AiDomContainerLike> {
  mount(ctx: AiPilotMountContext<TContainer>): void | Promise<void>;
  unmount(): void | Promise<void>;
  isReady(): boolean;
  setReadOnlyMode(readOnly: boolean): void;
  abortActiveTurn(): void;
}
