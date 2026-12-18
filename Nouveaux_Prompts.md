# Nouveaux Prompts — Étape 3 · Tranche 3.3 (Micro-Noyau, 9ᵉ Prise Jour 1, ComputeWorker, UniversalRenderer, Accueil Option 1 & Audits N+1 / N+2)

> **Périmètre verrouillé (Phases 6–8, 18/12/2026) :** 11 micro-prompts de code (`Lots 3.3.1` à `3.3.11`, **Option `Z1`** retenue pour `nativeZipCodec` dans `DataWorker`, `0` nouvelle dépendance npm) + **`Prompt 12 (N+1)`** d'audit complet de la Tranche `3.3` + **`Prompt 13 (N+2)`** d'audit global transversal clôturant l'intégralité de l'**Étape 3** (`Tranches 3.1 + 3.2 + 3.3`).
> **Versionnage :** `APP_VERSION` reste figée à **`v2.0.0.0`** sur toute la série (aucun bump sans demande explicite).
> **Planning Free Tier :** voir `/regles-evolutions/Planning_Execution_Prompts_FreeTier.md` (discipline par défaut : **1 prompt = 1 nouveau chat vierge** après Push GitHub).

---

## Prompt 1 : Lot 3.3.1 — Contrats 9ᵉ Prise Jour 1 « Parler à Cami », `CommandBatch`, `AI_HUMAN_CONFIRMATION_REQUIRED` & Capacités IA (`src/contracts/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge recommandé)
COMPARTIMENT DAG : src/contracts/ (0 octet runtime strict) + test dédié src/__tests__/contractsZeroRuntime.test.ts
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Poser dans `src/contracts/` (strictement 0 octet runtime en production) les contrats purs de la 9ᵉ Prise Extensible Jour 1 (« Parler à Cami », Arbitrage n°29) : bus déclaratifs `QueryBusContract` et `UiActionBusContract`, instantané `AppContextSnapshot`, lots atomiques `CommandBatch`, sécurité IA en 3 niveaux (`AiSafetyTier`, `AiActorKind`, rejet `AI_HUMAN_CONFIRMATION_REQUIRED`), adaptateur agnostique `AiProviderAdapter`, configuration utilisateur `AiUserConfig` / `EncryptedApiKeyEnvelope`, et capacités atomiques `feature:ai_assistant` / `service:ai_assistant`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire les sections pertinentes de `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §4.4, §5.2) et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` (§10, §11, §12.2).
▸ Lire `/src/contracts/commands.ts`, `/src/contracts/entitlements.ts`, `/src/contracts/extensibility.ts`, `/src/contracts/workers.ts` et `/src/__tests__/contractsZeroRuntime.test.ts`.

FICHIERS CIBLÉS (3 fichiers source + 1 fichier test)
1. CRÉER `src/contracts/aiPilot.ts` (cible <= 260 lignes)
2. MODIFIER `src/contracts/commands.ts` (plafond <= 600 lignes)
3. MODIFIER `src/contracts/entitlements.ts` (plafond <= 600 lignes)
4. MODIFIER `src/__tests__/contractsZeroRuntime.test.ts` (mise à jour de `EXPECTED_CONTRACT_FILES` de 8 à 9 fichiers)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/contracts/aiPilot.ts` (types et interfaces uniquement — zéro `const`, `let`, `var`, `function`, `class`, `enum`, uniquement `import type`) :
   • `AiSafetyTier` : `0 | 1 | 2` (0 = lecture seule / navigation, 1 = mutation réversible couverte par `Undo`, 2 = action destructive ou sensible exigeant une confirmation humaine réelle).
   • `AiActorKind` : `'human' | 'ai'`.
   • `CommandBatch` :
     - `batchId: UUIDv7`
     - `carnetId: UUIDv7 | null`
     - `labelKey: string`
     - `actorKind?: AiActorKind`
     - `actorUserId?: UUIDv7 | null`
     - `idempotencyToken?: string`
     - `commands: readonly AppCommand[]`
   • `QueryRecordsRequest` : étend ou compose `PaginatedRecordsQuery` avec `requestSeq?: number`, `actorKind?: AiActorKind`, `cloudContext?: boolean`, `allowVaultOptInCarnetIds?: readonly UUIDv7[]`.
   • `QueryLinksRequest` : `{ recordId: UUIDv7; direction?: 'outgoing' | 'incoming' | 'both'; relationType?: string; scopeCarnetId?: UUIDv7 | null; includeDeleted?: boolean }`.
   • `QuerySchemaSummary` : `{ carnetId: UUIDv7 | null; tableId?: UUIDv7 | null; fields: readonly FieldDefinition[]; dictionary: readonly DataDictionaryEntry[] }`.
   • `QueryBusContract` :
     - `queryRecords(req: QueryRecordsRequest): Promise<{ readonly page: PaginatedRecordsPage; readonly requestSeq: number; readonly excludedVaultCount: number }>`
     - `getRecord(recordId: UUIDv7, opts?: { readonly includeDeleted?: boolean; readonly actorKind?: AiActorKind; readonly cloudContext?: boolean }): Promise<CanonicalRecord | null>`
     - `getSpace(spaceId: UUIDv7 | 'app_global_preferences'): Promise<CanonicalSpace | null>`
     - `listSpaces(kind?: SpaceKind, opts?: { readonly includeDeleted?: boolean; readonly actorKind?: AiActorKind; readonly cloudContext?: boolean }): Promise<readonly CanonicalSpace[]>`
     - `queryLinks(req: QueryLinksRequest): Promise<readonly CanonicalLink[]>`
     - `getSchemaSummary(carnetId: UUIDv7 | null, tableId?: UUIDv7 | null): Promise<QuerySchemaSummary>`
   • `UiAction` (union discriminée déclarative, zéro sélecteur CSS ni clic simulé) :
     - `{ readonly kind: 'open_carnet'; readonly carnetId: UUIDv7; readonly tableId?: UUIDv7 | null }`
     - `{ readonly kind: 'open_home' }`
     - `{ readonly kind: 'open_record'; readonly recordId: UUIDv7; readonly carnetId?: UUIDv7 | null }`
     - `{ readonly kind: 'switch_view'; readonly viewId: string; readonly savedViewId?: UUIDv7 | null }`
     - `{ readonly kind: 'apply_filters'; readonly searchQuery?: string; readonly statusFilter?: readonly SystemStatusCode[]; readonly includeArchived?: boolean; readonly includeTrashed?: boolean }`
     - `{ readonly kind: 'reset_filters' }`
     - `{ readonly kind: 'open_modal'; readonly modalId: 'global' | 'device' | 'carnet' | 'shared' | 'backup_zip' }`
     - `{ readonly kind: 'close_top_overlay' }`
     - `{ readonly kind: 'notify'; readonly notification: UiNotification }`
   • `AppContextSnapshot` :
     - `activeCarnetId: UUIDv7 | null`
     - `activeCarnetName: string | null`
     - `activeTableId: UUIDv7 | null`
     - `activeViewId: string | null`
     - `selectedRecordIds: readonly UUIDv7[]`
     - `searchQuery: string`
     - `statusFilter: readonly SystemStatusCode[]`
     - `readOnly: boolean`
     - `isVaultLocked: boolean`
     - `locale: SupportedLocale`
     - `aiReadOnlyMode: boolean`
     - `aiCapabilityEnabled: boolean`
   • `UiActionBusContract` :
     - `dispatchUiAction(action: UiAction): Promise<boolean>`
     - `registerHandler<K extends UiAction['kind']>(kind: K, handler: (action: Extract<UiAction, { readonly kind: K }>) => void | boolean | Promise<void | boolean>): () => void`
     - `getContextSnapshot(): AppContextSnapshot`
     - `updateContextSnapshot(patch: Partial<AppContextSnapshot>): void`
     - `subscribeContext(listener: (snapshot: AppContextSnapshot) => void): () => void`
   • `AiProviderKind` : `'gemini_byok' | 'openai_compatible_byok' | 'anthropic_byok' | 'local_ollama' | 'os_native_ai' | 'managed_service'`.
   • `AiToolDescriptor` : `{ readonly name: string; readonly descriptionKey: string; readonly safetyTier: AiSafetyTier; readonly inputSchema: JsonObject }`.
   • `AiTurnMessage` : `{ readonly role: 'user' | 'assistant' | 'tool'; readonly content: string; readonly createdAtMs: number; readonly toolName?: string; readonly untrustedDataTagged?: boolean }`.
   • `AiProviderRequest` & `AiProviderResponse` : échanges structurés avec `signal?: AbortSignal`, `maxToolSteps: number`, `tools: readonly AiToolDescriptor[]`, `estimatedInputTokens?: number`, `estimatedOutputTokens?: number`.
   • `AiProviderAdapter` : `{ readonly id: string; readonly kind: AiProviderKind; readonly requiresNetwork: boolean; readonly corsCompatibleInPwa: boolean; isAvailable(): Promise<boolean>; runTurn(req: AiProviderRequest): Promise<AiProviderResponse> }`.
   • `EncryptedApiKeyEnvelope` : `{ readonly version: 1; readonly providerKind: AiProviderKind; readonly algorithm: 'AES-GCM-256'; readonly kdf: 'PBKDF2-SHA256'; readonly saltB64: string; readonly ivB64: string; readonly ciphertextB64: string; readonly updatedAtMs: number }` (jamais de clé API en clair).
   • `AiUserConfig` : `{ readonly enabled: boolean; readonly readOnlyDefault: boolean; readonly preferredProvider: AiProviderKind | null; readonly syncEncryptedKeyAcrossDevices: boolean; readonly encryptedApiKeyEnvelope?: EncryptedApiKeyEnvelope | null; readonly vaultOptInCarnetIds: readonly UUIDv7[]; readonly monthlyTokenAlertThreshold?: number | null; readonly unknownFields?: UnknownFieldsBag }`.
   • `AiPilotContract` : interface du futur module paresseux `import()` (`mount`, `unmount`, `isReady`, `setReadOnlyMode`, `abortActiveTurn`).

▸ 2. `src/contracts/commands.ts` :
   • Importer uniquement en `import type { AiActorKind, CommandBatch } from './aiPilot.ts';` (attention : éviter tout cycle runtime, et s'assurer que `aiPilot.ts` n'importe `AppCommand` / `UiNotification` qu'en `import type`, ce qui est strictement légal en TypeScript `0` octet). Vérifier que `architectureGuard.test.ts` ne détecte aucun cycle DFS entre `commands.ts` et `aiPilot.ts` !
   • ATTENTION CRITIQUE AU GARDE-FOU DAG (`architectureGuard.test.ts`) : le détecteur DFS de cycles inspecte TOUS les imports `.ts` y compris `import type`. Il est donc **INTERDIT** que `commands.ts` importe `aiPilot.ts` pendant que `aiPilot.ts` importe `commands.ts` !
   • SOLUTION PROPRE SANS CYCLE :
     - Déclarer `AiActorKind` (`'human' | 'ai'`), `AiSafetyTier` (`0 | 1 | 2`) et `CommandBatch` directement dans `src/contracts/commands.ts` (puisque `CommandBatch` compose `AppCommand` et est consommé par `CommandBusContract.dispatchBatch`).
     - Dans `src/contracts/aiPilot.ts`, importer `import type { AiActorKind, AiSafetyTier, CommandBatch, UiNotification } from './commands.ts';` (sens unique `aiPilot.ts ➔ commands.ts`, zéro cycle !), et ré-exporter en `export type { AiActorKind, AiSafetyTier, CommandBatch } from './commands.ts';` si utile.
   • Dans `src/contracts/commands.ts` :
     - Ajouter `readonly actorKind?: AiActorKind;` à `AppCommandBase`.
     - Ajouter `| 'AI_HUMAN_CONFIRMATION_REQUIRED'` à `CommandErrorCode`.
     - Ajouter `dispatchBatch(batch: CommandBatch): Promise<CommandExecutionResult>;` à `CommandBusContract`.

▸ 3. `src/contracts/entitlements.ts` :
   • Ajouter explicitement dans `CapabilityId` les littéraux documentés :
     - `| 'feature:ai_assistant'`
     - `| 'service:ai_assistant'`
   • Conserver toutes les capacités existantes et les modèles génériques `` `feature:${string}` `` / `` `service:${string}` `` sans rupture.

▸ 4. `src/__tests__/contractsZeroRuntime.test.ts` :
   • Ajouter `'aiPilot.ts'` dans `EXPECTED_CONTRACT_FILES` (9 fichiers au total) et mettre à jour le message/titre de test (`8` ➔ `9` fichiers).

CAS LIMITES & INVARIANTS À GARANTIR
• Zéro cycle dans le graphe d'imports de `src/contracts/` (vérifié par `architectureGuard.test.ts` DFS 3 couleurs).
• Compilation `esbuild` de `src/contracts/index.ts` et `src/contracts/aiPilot.ts` strictement vide (`0` octet runtime).
• Compatibilité stricte avec `tsconfig.json` ET `tsconfig.worker.json` (aucun type DOM exclusif comme `HTMLElement` dans `src/contracts/`).
• Zéro clé API en clair dans `AiUserConfig` / `EncryptedApiKeyEnvelope`.

VÉRIFICATION OBLIGATOIRE (DANS CET ORDRE EXACT)
1. `npm run lint` (`tsc --noEmit && tsc -p tsconfig.worker.json --noEmit`)
2. `npm run test:guard`
3. `npm run test:domain`

CHECKLIST D'ACCEPTATION
- [ ] `src/contracts/aiPilot.ts` existe, ne contient que des `export type`/`export interface` et `<= 260` lignes.
- [ ] `src/contracts/commands.ts` expose `AiActorKind`, `AiSafetyTier`, `CommandBatch`, `actorKind?`, `'AI_HUMAN_CONFIRMATION_REQUIRED'` et `dispatchBatch(batch)`.
- [ ] `src/contracts/entitlements.ts` expose `'feature:ai_assistant'` et `'service:ai_assistant'`.
- [ ] `src/__tests__/contractsZeroRuntime.test.ts` passe avec les 9 fichiers et `0` octet esbuild.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:domain` passent à 100 % sans erreur.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 2 : Lot 3.3.2 — Extension Contrats Plugins, 5 RPC `DataWorker` & Export Barrel (`src/contracts/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Nouveau chat vierge recommandé)
COMPARTIMENT DAG : src/contracts/ (0 octet runtime strict)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Compléter les contrats de plugins (`src/contracts/plugins.ts`), exposer les 5 commandes RPC manquantes du `DataWorker` (`src/contracts/workers.ts`) nécessaires au Micro-Noyau (`CommandBus`, `QueryBus`, `UniversalRenderer`), et ré-exporter `aiPilot.ts` dans le barrel `src/contracts/index.ts` en maintenant l'invariant strict 0 octet runtime.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/src/contracts/plugins.ts`, `/src/contracts/workers.ts`, `/src/contracts/index.ts`, `/src/contracts/aiPilot.ts` ainsi que les signatures exportées de `/src/data-engine/recordsRepository.ts` (`getRecordById`, `getLinksForRecord`, `countIncomingLinks`) et `/src/data-engine/spacesRepository.ts` (`getSpaceById`, `listSpacesByKind`, `deleteCarnetZeroTrace`).

FICHIERS CIBLÉS (3 fichiers source)
1. MODIFIER `src/contracts/plugins.ts` (plafond <= 600 lignes)
2. MODIFIER `src/contracts/workers.ts` (plafond <= 600 lignes)
3. MODIFIER `src/contracts/index.ts` (barrel `export type *`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/contracts/plugins.ts` :
   • Importer en type uniquement : `import type { QueryBusContract, UiActionBusContract } from './aiPilot.ts';` (sens unique `plugins.ts ➔ aiPilot.ts`, zéro cycle).
   • Ajouter dans `BriqueMountContext<TContainer>` et dans `ViewMountContext<TContainer>` les propriétés optionnelles :
     - `readonly queryBus?: QueryBusContract;`
     - `readonly uiActionBus?: UiActionBusContract;`

▸ 2. `src/contracts/workers.ts` :
   • Vérifier l'import de `SpaceKind` depuis `./core.ts` (ou `./store.ts`, selon son fichier d'origine — vérifier avant d'importer).
   • Ajouter ces 5 requêtes dans l'union `DataWorkerRequest` :
     1. `{ readonly requestId: string; readonly kind: 'get_record'; readonly recordId: UUIDv7; readonly includeDeleted?: boolean }`
     2. `{ readonly requestId: string; readonly kind: 'get_space'; readonly spaceId: UUIDv7 | 'app_global_preferences'; readonly includeDeleted?: boolean }`
     3. `{ readonly requestId: string; readonly kind: 'list_spaces'; readonly spaceKind?: SpaceKind; readonly includeDeleted?: boolean }`
     4. `{ readonly requestId: string; readonly kind: 'query_links'; readonly recordId: UUIDv7; readonly direction?: 'outgoing' | 'incoming' | 'both'; readonly relationType?: string; readonly scopeCarnetId?: UUIDv7 | null; readonly includeDeleted?: boolean }`
     5. `{ readonly requestId: string; readonly kind: 'delete_carnet_zero_trace'; readonly carnetId: UUIDv7 }`
   • Ajouter les 5 réponses correspondantes dans `DataWorkerSuccessResponse` :
     1. `{ readonly requestId: string; readonly kind: 'get_record'; readonly ok: true; readonly record: CanonicalRecord | null }`
     2. `{ readonly requestId: string; readonly kind: 'get_space'; readonly ok: true; readonly space: CanonicalSpace | null }`
     3. `{ readonly requestId: string; readonly kind: 'list_spaces'; readonly ok: true; readonly spaces: readonly CanonicalSpace[] }`
     4. `{ readonly requestId: string; readonly kind: 'query_links'; readonly ok: true; readonly links: readonly CanonicalLink[]; readonly incomingCount: number }`
     5. `{ readonly requestId: string; readonly kind: 'delete_carnet_zero_trace'; readonly ok: true; readonly carnetId: UUIDv7; readonly deletedRecordsCount: number; readonly deletedLinksCount: number }`
   • NOTE DE COMPILATION CRITIQUE : `src/data-engine/data.worker.ts` possède un `switch (request.kind)` exhaustif (`const exhaustive: never = request;`). Vérifier immédiatement par `npm run lint` si l'ajout des 5 cas dans `DataWorkerRequest` provoque une erreur d'exhaustivité dans `src/data-engine/data.worker.ts`. Si `tsc --noEmit` signale cette exhaustivité, NE PAS laisser la base cassée : prévoir dans `DataWorkerRequest` uniquement les types alignés et, **si et seulement si** `tsc` bloque sur `data.worker.ts`, signaler ce point — OU mieux : ne pas casser `npm run lint` en vérifiant l'erreur exacte. Attention : en TypeScript, `default: const exhaustive: never = request` va immédiatement échouer au `tsc` tant que `data.worker.ts` n'a pas les 5 `case`.
   • RÈGLE DE CONTINUITÉ COMPILABLE (`REGLES_EVOLUTIONS.md §3.1`) : l'application doit compiler proprement à la fin de CHAQUE prompt ! Par conséquent, si `src/data-engine/data.worker.ts` échoue sur `exhaustive: never` après l'ajout des 5 RPC dans `workers.ts`, **NE PAS ajouter de stub bricolé dans `data.worker.ts`** ; au lieu de cela, garder le compartiment `contracts/` propre en laissant `workers.ts` recevoir ses 5 nouveaux types d'interfaces de payload/réponse exportés (`DataWorkerExtendedReadRequest`, etc.) et **n'unir ces 5 cas dans `DataWorkerRequest` qu'au Prompt 3** OU ajouter un court `case` temporaire `NOT_IMPLEMENTED` uniquement s'il ne viole pas le compartiment.
   • ARBITRAGE STRICT POUR GARANTIR `1` COMPARTIMENT ET `0` ERREUR `tsc` :
     - Dans le présent **Prompt 2 (`src/contracts/` uniquement)** :
       1. Mettre à jour `src/contracts/plugins.ts` (`queryBus?`, `uiActionBus?`).
       2. Mettre à jour `src/contracts/index.ts` (`export type * from './aiPilot.ts';`).
       3. Dans `src/contracts/workers.ts`, définir et exporter les interfaces nommées `DataWorkerGetRecordRequest`, `DataWorkerGetSpaceRequest`, `DataWorkerListSpacesRequest`, `DataWorkerQueryLinksRequest`, `DataWorkerDeleteCarnetRequest` ainsi que leurs 5 interfaces de succès `DataWorkerGetRecordResponse`, `DataWorkerGetSpaceResponse`, `DataWorkerListSpacesResponse`, `DataWorkerQueryLinksResponse`, `DataWorkerDeleteCarnetResponse` (le raccordement final dans les unions `DataWorkerRequest` / `DataWorkerSuccessResponse` sera effectué conjointement avec les `case` exhaustifs de `data.worker.ts` dans le Prompt 3).
     - Ainsi, `Prompt 2` touche **exclusivement `src/contracts/`**, reste **100 % compilable** (`npm run lint` vert) et prépare exactement tous les types pour le Prompt 3 !

▸ 3. `src/contracts/index.ts` :
   • Ajouter `export type * from './aiPilot.ts';`.

CAS LIMITES & INVARIANTS À GARANTIR
• `src/contracts/` conserve exactement 9 fichiers et `0` octet esbuild.
• Zéro modification hors `src/contracts/`.
• Zéro cycle d'imports dans `src/contracts/`.
• `npm run lint` passe à 100 % (main + worker).

VÉRIFICATION OBLIGATOIRE (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:domain`

CHECKLIST D'ACCEPTATION
- [ ] `BriqueMountContext` et `ViewMountContext` exposent `queryBus?` et `uiActionBus?`.
- [ ] `src/contracts/workers.ts` définit et exporte les 5 couples d'interfaces RPC (`get_record`, `get_space`, `list_spaces`, `query_links`, `delete_carnet_zero_trace`) alignés sur `recordsRepository.ts` et `spacesRepository.ts`.
- [ ] `src/contracts/index.ts` ré-exporte `export type * from './aiPilot.ts';`.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:domain` passent à 100 %.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 3 : Lot 3.3.3 — 5 RPC `DataWorker`, Option `Z1` (`nativeZipCodec` par défaut) & Façade `DataWorkerClient` (`src/data-engine/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge obligatoire — changement de compartiment DAG)
COMPARTIMENT DAG : src/data-engine/ (+ union RPC dans src/contracts/workers.ts et liste blanche Option Z1 dans architectureGuard.test.ts)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Raccorder dans `DataWorker` et `DataWorkerClient` les 5 RPC manquantes (`get_record`, `get_space`, `list_spaces`, `query_links`, `delete_carnet_zero_trace`), appliquer l'**Option Z1 validée par le développeur** (injection par défaut de `nativeZipCodec` dans `data.worker.ts` + autorisation explicite de `src/compute/zipEngine.ts` dans `architectureGuard.test.ts`), et couvrir le protocole RPC par des tests `structuredClone()` et négatifs.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/src/contracts/workers.ts`, `/src/data-engine/data.worker.ts`, `/src/data-engine/dataWorkerClient.ts`, `/src/data-engine/recordsRepository.ts` (lignes 170–210 & 370–410), `/src/data-engine/spacesRepository.ts` (lignes 110–230) et `/src/__tests__/architectureGuard.test.ts` (lignes 145–175).
▸ Lire `/src/__tests__/opfsAndDrafts.test.ts` pour vérifier comment `DataWorkerClient` et `createDataWorkerController` y sont testés.

FICHIERS CIBLÉS
1. MODIFIER `src/contracts/workers.ts` (rattacher les 5 interfaces définies au Prompt 2 dans `DataWorkerRequest` et `DataWorkerSuccessResponse`)
2. MODIFIER `src/data-engine/data.worker.ts` (plafond <= 600 lignes — actuellement 492 l., rester concis <= 560 l.)
3. MODIFIER `src/data-engine/dataWorkerClient.ts` (plafond <= 600 lignes — actuellement 379 l., rester <= 490 l.)
4. MODIFIER `src/__tests__/architectureGuard.test.ts` (Option Z1 validée par le développeur : ajouter `'src/compute/zipEngine.ts'` dans la liste blanche `isAllowedCompute` pour `src/data-engine/ ➔ src/compute/` vers la ligne 157, sans toucher aux autres règles)
5. COMPLÉTER `src/__tests__/opfsAndDrafts.test.ts` (ou créer `src/__tests__/dataWorkerRpc.test.ts` si `opfsAndDrafts.test.ts` approche les 500 l. ; si un nouveau fichier test est créé, l'ajouter aux scripts `test` et `test:storage` de `package.json`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. Option `Z1` — Codec ZIP par défaut dans `DataWorker` :
   • Dans `src/__tests__/architectureGuard.test.ts` (~ligne 157), étendre la liste blanche `src/data-engine/ ➔ src/compute/` avec `'src/compute/zipEngine.ts'` (module 100 % pur sans DOM ni dépendance externe).
   • Dans `src/data-engine/data.worker.ts`, importer `nativeZipCodec` depuis `'../compute/zipEngine.ts'` et l'utiliser comme défaut de `zipCodec` dans `createDataWorkerController` : `const zipCodec = options.zipCodec === undefined ? nativeZipCodec : options.zipCodec;` (permettant encore aux tests d'injecter un codec custom ou `null` explicite si souhaité).
   • Vérifier ainsi que `createDataWorkerController()` sans option exécute `export_backup_zip` et `import_backup_zip` de bout en bout en vrai navigateur sans erreur `ZIP_CODEC_NOT_CONFIGURED`.

▸ 2. Implémentation des 5 RPC dans `src/data-engine/data.worker.ts` :
   • Importer `getRecordById`, `getLinksForRecord`, `countIncomingLinks` depuis `./recordsRepository.ts` et `getSpaceById`, `listSpacesByKind`, `deleteCarnetZeroTrace` depuis `./spacesRepository.ts`.
   • Traiter les 5 `case` dans `handleRequest` :
     - `case 'get_record'` : appelle `getRecordById(requireDriver(), request.recordId, { includeDeleted: request.includeDeleted })` et renvoie `{ requestId, kind: 'get_record', ok: true, record }`.
     - `case 'get_space'` : appelle `getSpaceById(requireDriver(), request.spaceId, { includeDeleted: request.includeDeleted })` et renvoie `{ requestId, kind: 'get_space', ok: true, space }`.
     - `case 'list_spaces'` : si `request.spaceKind` est fourni, appelle `listSpacesByKind(requireDriver(), request.spaceKind, { includeDeleted: request.includeDeleted })` ; sinon liste tous les espaces actifs (ou tous si `includeDeleted: true`, dans l'ordre `name ASC`) via une requête dédiée propre de `spacesRepository.ts` ou un helper court (sans SQL brut dupliqué hors repository — réutiliser `listSpacesByKind` si `spaceKind` présent ou lire tous les `SpaceKind` canoniques / ajouter un paramètre optionnel `spaceKind?: SpaceKind` si nécessaire dans `spacesRepository.ts` en restant <= 3 fichiers de `src/data-engine/`). Note : dans `data.worker.ts`, si `request.spaceKind` est omis, on peut itérer sur les `7` valeurs `SpaceKind` connues via `listSpacesByKind` afin de ne même pas toucher `spacesRepository.ts` !
     - `case 'query_links'` : appelle `getLinksForRecord(requireDriver(), request.recordId, { direction: request.direction, relationType: request.relationType, scopeCarnetId: request.scopeCarnetId, includeDeleted: request.includeDeleted })` et `countIncomingLinks(requireDriver(), request.recordId)` puis renvoie `{ requestId, kind: 'query_links', ok: true, links, incomingCount }`.
     - `case 'delete_carnet_zero_trace'` : appelle `deleteCarnetZeroTrace(requireDriver(), request.carnetId, resolveSyncContext(driver))` et renvoie `{ requestId, kind: 'delete_carnet_zero_trace', ok: true, carnetId: request.carnetId, deletedRecordsCount: res.deletedRecordsCount, deletedLinksCount: res.deletedLinksCount }`.

▸ 3. Façade typée complète dans `src/data-engine/dataWorkerClient.ts` :
   • Ajouter les méthodes pratiques typées (déléguant toutes à `this.request(...)`) :
     - `queryRecords(query, options?)`
     - `getRecord(recordId, includeDeleted?, options?)`
     - `upsertRecord(record, options?)`
     - `getSpace(spaceId, includeDeleted?, options?)`
     - `listSpaces(spaceKind?, includeDeleted?, options?)`
     - `upsertSpace(space, options?)`
     - `queryLinks(params, options?)`
     - `upsertLink(link, options?)`
     - `purgeBriqueFacet(carnetId, briqueId, options?)`
     - `deleteCarnetZeroTrace(carnetId, options?)`
     - `exportBackupZip(params?, options?)`
     - `importBackupZip(params, options?)`
   • Veiller à ce que `src/data-engine/dataWorkerClient.ts` reste sous `520` lignes et `src/data-engine/data.worker.ts` sous `560` lignes (plafond dur `<= 600` l.).

▸ 4. Tests unitaires & Invariants préventifs (`REGLES_CONCEPTION_DEV.md §6`) :
   • Tester les 5 nouvelles RPC de bout en bout sur `NodeSqliteTestDriver` + `createDataWorkerController` + `DataWorkerClient` avec un pont de test qui passe **chaque requête et chaque réponse par `structuredClone()`** (famille d'invariant n°1 : sérialisation réelle Worker).
   • Tester `export_backup_zip` ➔ `import_backup_zip` avec `createDataWorkerController()` **sans injecter `options.zipCodec`** (validation directe de l'Option `Z1`).
   • Tester `delete_carnet_zero_trace` : supprime les `records` et `links` scopés au Carnet tout en préservant les entités transversales (`owner_carnet_id IS NULL`) et les autres Carnets.
   • Couvrir les 3 catégories de tests négatifs :
     1. Annulation via `AbortSignal` (avant envoi et en vol) sans fuite dans `pending` ;
     2. Requêtes invalides (`get_record` sur ID inexistant ➔ `null`, `delete_carnet_zero_trace` sur Carnet inexistant ➔ `0` supprimé sans erreur, appel avant `init` ➔ erreur `DB_NOT_INITIALIZED`) ;
     3. Cycle complet `init` ➔ requêtes ➔ `shutdownForHandoff` ➔ `terminate()` (toutes les requêtes en vol rejetées proprement avec `DATA_WORKER_TERMINATED`, `getPendingCount() === 0`).

VÉRIFICATION OBLIGATOIRE (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:storage`

CHECKLIST D'ACCEPTATION
- [ ] `src/__tests__/architectureGuard.test.ts` autorise `'src/compute/zipEngine.ts'` pour `src/data-engine/` et tous les garde-fous passent.
- [ ] `createDataWorkerController()` sans `options.zipCodec` exécute `export_backup_zip` et `import_backup_zip` via `nativeZipCodec`.
- [ ] Les 5 nouvelles RPC (`get_record`, `get_space`, `list_spaces`, `query_links`, `delete_carnet_zero_trace`) fonctionnent via `DataWorkerClient` et traversent `structuredClone()` sans perte.
- [ ] `data.worker.ts <= 600` l. et `dataWorkerClient.ts <= 600` l.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:storage` passent à 100 %.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 4 : Lot 3.3.4 — `ComputeWorker` Paresseux (`0 Mo` RAM au repos) & Client RPC (`src/compute/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge obligatoire — changement de compartiment DAG)
COMPARTIMENT DAG : src/compute/ (autorisé uniquement : src/contracts/ et src/compute/ — zéro DOM, zéro data-engine)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Construire le Worker n°2 paresseux `ComputeWorker` (`src/compute/compute.worker.ts`) et son client RPC paresseux `ComputeWorkerClient` (`src/compute/computeWorkerClient.ts`) respectant strictement l'invariant **`0 Mo` de RAM au repos** (zéro instanciation au boot, spawn au 1ᵉʳ appel réel, arrêt automatique après inactivité, watchdog 30 s, `AbortSignal`, flux `ProgressEvent`, opérations ZIP et `rollup_evaluate` exact aux centimes `INTEGER`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §4.1, §6) et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` (§5, §12.8).
▸ Lire `/src/contracts/workers.ts` (section 5 `ComputeWorkerRequest` / `ComputeWorkerResponse`), `/src/compute/zipEngine.ts` et `/src/data-engine/dataWorkerClient.ts` (pour harmoniser le style du client RPC).

FICHIERS CIBLÉS (2 nouveaux fichiers source + 1 nouveau fichier test)
1. CRÉER `src/compute/compute.worker.ts` (cible 200–320 lignes, plafond <= 600 l.)
2. CRÉER `src/compute/computeWorkerClient.ts` (cible 240–360 lignes, plafond <= 600 l.)
3. CRÉER `src/__tests__/computeWorker.test.ts` (cible 200–350 lignes)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/compute/compute.worker.ts` :
   • 100 % pur sans DOM (compatible `tsconfig.worker.json` et Node `node:test`).
   • Exposer une fabrique testable `createComputeWorkerController(options?)` retournant `{ handleRequest, registerHandler, emitProgress }`, ainsi qu'une instance par défaut `computeWorkerController` branchée sur `self.onmessage` uniquement lorsqu'on s'exécute dans un vrai contexte Worker (`typeof self !== 'undefined' && typeof (self as any).postMessage === 'function' && typeof window === 'undefined'`).
   • Implémenter dès la Tranche 3.3 :
     - `zip_create` : délègue à `nativeZipCodec.createZip(request.entries)`, émet `ProgressEvent` (`source: 'compute_worker'`, `presentation: 'panel'`, début/fin).
     - `zip_extract` : délègue à `nativeZipCodec.extractZip(request.zipBytes)`, émet `ProgressEvent`.
     - `rollup_evaluate` : fonction pure exportée `evaluateRollupAggregation(aggregation, values)` traitant exactement :
       • `'count'` : compte les valeurs non `null`/`undefined` (renvoie `0` sur tableau vide).
       • `'sum'` : somme numérique exacte sur nombres finis (`0` sur tableau vide).
       • `'sum_cents'` : arithmétique entière stricte aux centimes `INTEGER` (`Math.trunc` / rejet ou conversion sûre des entiers sûrs, zéro dérive flottante type `0.1 + 0.2`, renvoie un entier `number`, `0` si aucune valeur numérique).
       • `'avg'` : moyenne arithmétique des nombres finis (`null` si aucun nombre).
       • `'min'` / `'max'` : min / max numérique ou lexicographique cohérent (`null` si tableau vide ou que des `null`).
       • `'concat'` : concaténation des valeurs non vides séparées par `', '` (`''` si vide).
     - Pour les opérations planifiées en Étapes `4`–`5` (`deduplicate_analyze`, `vault_encrypt`, `vault_decrypt`, `recurrence_expand`, `license_verify_ed25519`, `formula_evaluate`) : vérifier d'abord `extraHandlers.get(request.kind)` (permettant leur branchement futur sans alourdir le noyau), sinon retourner une `ComputeWorkerErrorResponse` propre `{ ok: false, code: 'NOT_IMPLEMENTED', error: ... }` sans lever d'exception non attrapée.

▸ 2. `src/compute/computeWorkerClient.ts` :
   • Constantes exportées : `DEFAULT_COMPUTE_WORKER_TIMEOUT_MS = 30_000`, `DEFAULT_COMPUTE_IDLE_TERMINATE_MS = 60_000`, codes `COMPUTE_WORKER_TIMEOUT_CODE`, `COMPUTE_WORKER_ABORTED_CODE`, `COMPUTE_WORKER_TERMINATED_CODE`.
   • **Invariant paresseux strict (`0 Mo` RAM au repos) :**
     - Le constructeur **n'appelle jamais** `workerFactory()`. `isRunning()` retourne `false` après construction.
     - Le Worker n'est instancié qu'au premier `request(...)`.
     - Dès que `pending.size === 0`, un minuteur d'inactivité (`idleTerminateMs`, désactivable si `<= 0`) termine automatiquement le Worker et remet `worker = null` afin de libérer 100 % de la RAM (`isRunning()` repasse à `false`). Un appel ultérieur ré-instancie proprement un Worker neuf.
     - Un compteur `getSpawnCount()` est exposé pour les tests et diagnostics.
   • Watchdog par requête (`timeoutMs` par défaut `30 000 ms`), support `AbortSignal` (avant envoi et en vol), support `transfer?: Transferable[]`, abonnements `onProgress(listener)` et `onWorkerError(listener)` (pour `ProgressBus` et `crashGuard.ts`), et `terminate()` / `dispose()` propre.
   • Méthodes typées de commodité : `createZip(entries, opts?)`, `extractZip(zipBytes, opts?)`, `evaluateRollup(params, opts?)`.

▸ 3. `src/__tests__/computeWorker.test.ts` :
   • Vérifier `isRunning() === false` et `getSpawnCount() === 0` juste après `createComputeWorkerClient()` (preuve de `0 Mo` au boot).
   • Vérifier le spawn paresseux au 1ᵉʳ appel, la réutilisation sur un 2ᵉ appel immédiat (`spawnCount === 1`), l'arrêt automatique après `idleTerminateMs` court (ex. `30 ms`) puis le respawn propre au 3ᵉ appel (`spawnCount === 2`).
   • Vérifier le round-trip `structuredClone()` sur `zip_create` ➔ `zip_extract` (fichiers texte + binaire).
   • Vérifier `rollup_evaluate` sur les 7 agrégations, y compris `sum_cents` (`[10, 20, 30]` ➔ `60`, valeurs négatives, tableau vide, valeurs `null` ignorées) et `0` dérive flottante.
   • Couvrir les 3 catégories de tests négatifs :
     1. Annulation `AbortSignal` et timeout watchdog (`COMPUTE_WORKER_TIMEOUT`) émettant `onWorkerError` avec `source: 'rpc_timeout'` ;
     2. Opération non encore activée (`formula_evaluate`) ➔ rejet `ComputeWorkerRpcError` propre avec code `'NOT_IMPLEMENTED'` ; entrées `rollup_evaluate` vides / `NaN` / `null` ;
     3. Cycle complet `request` ➔ `terminate()` en vol (`COMPUTE_WORKER_TERMINATED`, `pending === 0`) ➔ `dispose()`.

VÉRIFICATION OBLIGATOIRE (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npx tsx --test src/__tests__/computeWorker.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `src/compute/compute.worker.ts` et `src/compute/computeWorkerClient.ts` respectent strictement le DAG (`contracts` + `compute` uniquement, zéro DOM).
- [ ] Le client ne démarre aucun Worker au constructeur et libère le Worker après inactivité.
- [ ] `zip_create`, `zip_extract` et `rollup_evaluate` (7 agrégations dont `sum_cents` entier exact) passent via `structuredClone()`.
- [ ] `npm run lint`, `npm run test:guard` et `computeWorker.test.ts` passent à 100 %.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 5 : Lot 3.3.5 — Socle Micro-Noyau : `ProgressBus`, `EntitlementGate` & `UserContext` (`src/kernel/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge obligatoire — changement de compartiment DAG)
COMPARTIMENT DAG : src/kernel/ (aveugle aux renderer, views, briques et templates)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Construire les 3 premiers piliers du Micro-Noyau (`src/kernel/`) : le bus unique de progression `ProgressBus` (`progressBus.ts`), le contrôleur de capacités atomiques `EntitlementGate` (`entitlementGate.ts` en mode neutre + simulateur Dev + garantie Zéro prise d'otage), et le contexte utilisateur / contrôle d'accès `UserContext` (`userContext.ts` avec création silencieuse solo admin, isolation stricte `private`/`shared`/`public` et invariant `isLastActiveAdmin`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §4.1, §5.2) et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` (§11, §12.2, §12.8).
▸ Lire `/src/contracts/commands.ts`, `/src/contracts/entitlements.ts`, `/src/contracts/extensibility.ts` et `/src/ui-kit/progressFeedback.ts` (pour vérifier la compatibilité exacte avec `attachBus(bus: ProgressBusContract)`).

FICHIERS CIBLÉS (3 nouveaux fichiers source + 1 nouveau fichier test)
1. CRÉER `src/kernel/progressBus.ts` (cible 150–230 lignes)
2. CRÉER `src/kernel/entitlementGate.ts` (cible 180–260 lignes)
3. CRÉER `src/kernel/userContext.ts` (cible 180–260 lignes)
4. CRÉER `src/__tests__/kernelFoundation.test.ts` (cible 240–380 lignes)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/kernel/progressBus.ts` :
   • Implémente intégralement `ProgressBusContract` (`start`, `emit`, `complete`, `cancel`, `subscribe`, `getActiveOperations`).
   • Chaque `start(options)` génère un `operationId` (`options.operationId` ou `generateUuidV7()`), instancie un `AbortController`, enregistre l'opération active (en bornant `percent` sur `[0, 100]` si `phaseMode === 'determinate'`, et sans jamais inventer de faux `%` en `'indeterminate'`), notifie les abonnés et retourne `{ operationId, signal }`.
   • `emit(event)` met à jour l'opération active (monotonie défensive optionnelle si non `done`/`cancelled`), crée l'entrée si elle arrive directement d'un Worker (ex. `DataWorker` ou `ComputeWorker`) et notifie les abonnés. Si `event.done || event.cancelled`, notifie d'abord l'état terminal aux abonnés (afin que `progressFeedback.ts` effectue le maintien `250 ms` à 100 %) puis retire l'opération de la carte active.
   • `cancel(operationId)` : vérifie que l'opération existe et est `cancellable`, déclenche `controller.abort()` et `options.onCancel?.()`, émet l'événement `cancelled: true` et retourne `true` (sinon `false`).
   • Helper exporté `bridgeWorkerProgress(bus: ProgressBusContract, onProgress: (fn: (event: ProgressEvent) => void) => () => void): () => void` pour raccorder `DataWorkerClient` et `ComputeWorkerClient` sans fuite d'écouteur.
   • Méthode `dispose()` annulant/vidant les écouteurs proprement.

▸ 2. `src/kernel/entitlementGate.ts` :
   • Implémente `EntitlementGateContract` (`can`, `quota`, `getSnapshot`, `isCarnetReadOnlyByEntitlement`) + méthodes de pilotage `setDevSimulatedTier(tier: LicenseTier | null)`, `applyLicensePayload(payload: LicensePayload | null, nowMs?: number)`, `setMode(mode: EntitlementMode)`.
   • **Mode par défaut (`dev_unrestricted`) :** tant que le Jalon `E.8` n'est pas activé, `can(...)` retourne `true` pour toutes les capacités, `quota(...)` retourne `null` (illimité), `isCarnetReadOnlyByEntitlement(...)` retourne `false`.
   • **Simulateur d'étages Dev Mode (`setDevSimulatedTier`) :** mappe de façon pure et déclarative les capacités et quotas des 4 étages (`gratuit`, `plus`, `complet`, `expert`), y compris `'feature:mode_expert'`, `'feature:multitable_studio'`, `'feature:ai_assistant'`, `'service:managed_sync'`, `'service:ai_assistant'` et matching wildcard (`'template:*'`, `'brique:*'`, `'view:*'`).
   • **Garantie « Zéro prise d'otage » :** en mode `downgraded_readonly` ou lorsque `can(\`template:${carnetTemplateId}\`) === false`, `isCarnetReadOnlyByEntitlement(carnetTemplateId)` retourne `true` (bloquant uniquement l'écriture dans `CommandBus` et masquant les boutons d'édition dans l'UI, tandis que lecture, recherche, impression A4 et exports restent toujours autorisés).

▸ 3. `src/kernel/userContext.ts` :
   • Implémente `UserContextContract` (`getActiveUser`, `listUsers`, `getEffectiveAccess`, `canWriteCarnet`, `isLastActiveAdmin`, `canUseExpertMode`) + helpers :
     - `createDefaultSoloAdminProfile(overrides?)` : crée silencieusement le 1ᵉʳ profil solo (`role: 'admin'`, `locale: 'fr'`, `allowedAppMode: 'simple'`, `defaultPublicCarnetAccess: 'read'`, les 3 droits de création/partage à `true`, `menuPrefs` Épuré par défaut) — zéro écran de login imposé en solo.
     - `normalizeUserProfile(raw)` : parseur défensif préservant `unknownFields` (*Unknown-Field Pass-Through*) et n'écrasant jamais de champ existant par `undefined`/`null`.
     - `setUsers(profiles, activeUserId?)`, `setActiveUser(userId)`, `upsertUser(profile)`, `subscribe(listener)`.
   • **Matrice d'accès stricte (`getEffectiveAccess(rule, user?)`) :**
     1. Utilisateur absent ➔ `'none'`.
     2. `rule.visibility === 'private'` : **uniquement** `rule.ownerUserId === user.userId` (ou `ownerUserId === null` en solo sans multi-utilisateur) obtient `'write'` ; **tout autre utilisateur — y compris un autre `admin` — reçoit strictement `'none'`** !
     3. `rule.visibility === 'shared'` : propriétaire ➔ `'write'` ; sinon `rule.acl[user.userId] ?? 'none'` (un administrateur sans entrée ACL ne peut pas forcer l'accès en écriture sur un Carnet partagé dont il n'est pas destinataire, sauf si propriétaire ; si un `admin` a un accès explicite `'read'`, respecter l'invariant « un administrateur ne peut être restreint en lecture seule » uniquement sur les Carnets publics ou qu'il administre — préciser clairement : sur `'public'`, un `admin` obtient toujours `'write'`, tandis qu'un utilisateur `'standard'` obtient `rule.acl[user.userId] ?? user.defaultPublicCarnetAccess ?? 'read'`).
     4. `canWriteCarnet(rule, user?)` retourne `getEffectiveAccess(rule, user) === 'write'`.
   • **Invariant `isLastActiveAdmin(userId)` :** retourne `true` si `userId` a `role === 'admin'` et qu'il n'existe aucun autre profil actif avec `role === 'admin'`.

▸ 4. `src/__tests__/kernelFoundation.test.ts` :
   • Tester `ProgressBus` : cycle `start ➔ emit ➔ complete`, `cancel()` déclenchant `AbortSignal` + `onCancel`, `cancel()` sur opération non annulable (`false`), pont `bridgeWorkerProgress` + désabonnement sans fuite.
   • Tester `EntitlementGate` : mode `dev_unrestricted`, simulation des 4 étages (`gratuit` ➔ `expert`), wildcards `'template:*'`, `feature:ai_assistant`, mode `downgraded_readonly` activant `isCarnetReadOnlyByEntitlement`.
   • Tester `UserContext` : création silencieuse solo `admin`, isolation absolue d'un Carnet `private` vis-à-vis d'un 2ᵉ utilisateur **même `admin`**, accès `public` par défaut en `'read'` pour un standard, `isLastActiveAdmin` avec 1 admin (`true`) puis 2 admins (`false`), `normalizeUserProfile` avec champs inconnus préservés (*Unknown-Field Pass-Through*).
   • Couvrir les 3 catégories de tests négatifs (annulation, entrées invalides/IDs inconnus, cycles `subscribe`/`unsubscribe`/`dispose`).

VÉRIFICATION OBLIGATOIRE (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npx tsx --test src/__tests__/kernelFoundation.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `src/kernel/{progressBus,entitlementGate,userContext}.ts` respectent le DAG strict (aucun import de `renderer`, `views`, `briques` ou `templates`) et chacun reste `<= 280` lignes.
- [ ] `ProgressBus` est 100 % compatible avec `ProgressFeedbackController.attachBus(...)`.
- [ ] Un Carnet `visibility: 'private'` est strictement inaccessible (`'none'`) à tout autre utilisateur, y compris un second administrateur.
- [ ] `isLastActiveAdmin` protège le dernier administrateur actif.
- [ ] `npm run lint`, `npm run test:guard` et `kernelFoundation.test.ts` passent à 100 %.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 6 : Lot 3.3.6 — Pile `Undo / Redo` Scopée par Carnet, `CommandBus` & `CommandBatch` Atomique (`src/kernel/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/kernel/ (aveugle aux renderer, views, briques et templates)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Construire le cœur transactionnel du Micro-Noyau : la pile `Undo / Redo` scopée par Carnet (`src/kernel/undoStack.ts`) et le bus central `CommandBus` (`src/kernel/commandBus.ts`) avec `CommandBatch` atomique + rollback compensatoire, verrou anti-double-soumission, verrou dur `READ_ONLY_CARNET`, routage Carnet combiné, protection `LAST_ADMIN_PROTECTED`, et rejet mécanique `AI_HUMAN_CONFIRMATION_REQUIRED` pour toute action Niveau 2 émise par l'IA (`actorKind: 'ai'`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §4.1, §4.4, §6) et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` (§12.2, §12.8).
▸ Lire `/src/contracts/commands.ts`, `/src/contracts/store.ts`, `/src/kernel/userContext.ts`, `/src/kernel/entitlementGate.ts` et `/src/data-engine/dataWorkerClient.ts`.

FICHIERS CIBLÉS (2 nouveaux fichiers source + 1 nouveau fichier test)
1. CRÉER `src/kernel/undoStack.ts` (cible 180–260 lignes)
2. CRÉER `src/kernel/commandBus.ts` (cible 380–540 lignes, plafond dur <= 600 l.)
3. CRÉER `src/__tests__/commandBusAndUndo.test.ts` (cible 350–550 lignes)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/kernel/undoStack.ts` :
   • Constantes : `MAX_UNDO_PER_CARNET = 30`, `MAX_UNDO_GLOBAL_RAM = 60`.
   • `push(tx: UndoableTransaction)` : empile dans `undoByCarnet[tx.carnetId]`, vide la pile `redoByCarnet[tx.carnetId]` du même Carnet, tronque la pile du Carnet à `30` max, puis applique le plafond global RAM `60` en évinçant les transactions les plus anciennes (selon `createdAtMs`) des Carnets les moins récents (en préservant le Carnet courant).
   • `popUndo(carnetId)` / `pushRedo(tx)` / `popRedo(carnetId)` / `pushUndoAfterRedo(tx)` / `peekUndo(carnetId)` / `peekRedo(carnetId)`.
   • `getSnapshot(carnetId): UndoHistorySnapshot`.
   • `invalidateForRemoteEntities(entityIds: readonly UUIDv7[]): number` : supprime de toutes les piles `undo` et `redo` les transactions dont au moins un `expectedEntityHlcs[i].entityId` figure dans `entityIds`, et retourne le nombre total de transactions invalidées.
   • `purgeForVaultScope(carnetId: UUIDv7): void` : vide intégralement les piles `undo` et `redo` du Carnet chiffré dès verrouillage.
   • `getTotalStoredCount(): number` (pour tester le plafond global `60`).

▸ 2. `src/kernel/commandBus.ts` :
   • Interface d'adaptation `CommandBusDataPort` (satisfaite nativement par `DataWorkerClient` sans couplage fort au Web Worker navigateur) exposant `getRecord`, `upsertRecord`, `getSpace`, `listSpaces`, `upsertSpace`, `queryLinks`, `upsertLink`, `deleteTombstone`, `purgeBriqueFacet`, `deleteCarnetZeroTrace`, `queryRecords`.
   • Implémente `CommandBusContract` (`dispatch`, `dispatchBatch`, `undo`, `redo`, `getUndoSnapshot`, `invalidateForRemoteEntities`, `purgeForVaultScope`) + abonnement `subscribe(listener)` (pour notifier `UniversalRenderer` après toute mutation / `Undo` / `Redo`).
   • **Contrôles de garde exécutés AVANT toute écriture SQLite :**
     1. *Anti-double-soumission :* si `idempotencyToken` est déjà en cours d'exécution ou récemment validé (cache borné LRU ex. 128 jetons), retourner le résultat idempotent / bloquer la ré-exécution concurrente.
     2. *Sécurité IA Niveau 2 (9ᵉ Prise Jour 1 — Arbitrage n°29) :* si `actorKind === 'ai'`, rejeter **mécaniquement** avec `{ ok: false, code: 'AI_HUMAN_CONFIRMATION_REQUIRED', whyKey: 'notify.ai_confirm_required_why', howToUnblockKey: 'notify.ai_confirm_required_how' }` dès que la commande est `record.purge`, `space.delete`, `brique.purge_zero_trace`, ou `space.upsert` modifiant le `role` / `appLockConfig` / `pendingResetEnvelope` d'un `'user_profile'` — **même si `confirmedDoubleCheck: true` a été passé par l'appelant**.
     3. *Verrou Lecture seule & Carnet combiné :* résoudre le Carnet cible réel (`targetCarnetId` ou `ownerCarnetId`). Si l'espace cible est `kind === 'meta_carnet'`, rejeter en `VALIDATION_ERROR` / `READ_ONLY_CARNET` tant qu'une cible `carnet` concrète n'est pas routée. Si `space.kind === 'carnet'`, vérifier `userContext.canWriteCarnet(access)` ET `!entitlementGate.isCarnetReadOnlyByEntitlement(templateId)`. Si bloqué ➔ `{ ok: false, code: 'READ_ONLY_CARNET', whyKey: 'notify.blocked_readonly_why', howToUnblockKey: 'notify.blocked_readonly_how' }`.
     4. *Invariant anti-verrouillage dernier administrateur (`LAST_ADMIN_PROTECTED`) :* lors d'un `space.upsert` sur `kind === 'user_profile'` (rétrogradation `admin ➔ standard`) ou d'un `space.delete` sur un profil utilisateur, interroger `userContext.isLastActiveAdmin(userId)` ; si `true` ➔ `{ ok: false, code: 'LAST_ADMIN_PROTECTED', whyKey: 'notify.blocked_last_admin_why', howToUnblockKey: 'notify.blocked_last_admin_how' }`.
     5. *Double confirmation obligatoire :* pour `record.purge`, `space.delete`, `brique.purge_zero_trace`, rejeter en `VALIDATION_ERROR` si `!confirmedDoubleCheck`.
   • **Exécution & capture `UndoableTransaction` :**
     - Supporter toutes les commandes `AppCommand` :
       • `record.create`, `record.update`, `record.trash` (passe `statusCode = 'supprime'` + `deletedAt` ou statut corbeille selon `CanonicalRecord`, avec cascade optionnelle aux sous-éléments actifs), `record.restore`, `record.purge` (`deleteTombstone`, non empilé en `Undo` car définitif), `record.transfer_carnet` (copie ou déplacement atomique de branche WBS + mise à jour `scopeCarnetId` des liens), `record.propagate_wbs` (`dates_shift`, `status_close`, `status_intermediate`, `status_reopen_parent`, `attributes_apply`, `branch_move` en 1 transaction `Undo`), `record.complete_recurrence` / `record.detach_recurrence` (mise à jour idempotente portant `recurrenceOriginKey`), `space.upsert`, `space.delete` (`deleteCarnetZeroTrace` pour un Carnet ou `deleteTombstone` pour un autre espace), `brique.enable`, `brique.purge_zero_trace`, `link.upsert`, `link.delete`.
     - Capturer l'état précédent exact avant mutation pour générer `doOps`, `undoOps` et `expectedEntityHlcs` (les HLC retournés par `DataWorker` après l'écriture `do`).
   • **`dispatchBatch(batch: CommandBatch)` atomique :**
     - Rejeter immédiatement si `batch.commands.length === 0` (`VALIDATION_ERROR`).
     - Appliquer le verrou `idempotencyToken` et propager `batch.actorKind` / `batch.actorUserId` à chaque sous-commande (garantissant qu'une sous-commande Niveau 2 dans un lot IA est rejetée avant toute écriture).
     - Exécuter séquentiellement ; en cas d'échec à l'étape `k`, exécuter un **rollback compensatoire inverse (`k-1 ➔ 0`)** rejouant les `undoOps` déjà appliqués afin que SQLite revienne à son état initial intact, sans rien pousser sur la pile `Undo`, et retourner l'erreur de la sous-commande fautive.
     - En cas de succès complet, fusionner tous les `doOps`, `undoOps` (en ordre inverse) et `expectedEntityHlcs` en **1 seule `UndoableTransaction`** sur la pile du Carnet.
   • **`undo(carnetId)` & `redo(carnetId)` :**
     - Vérifier que chaque entité de `expectedEntityHlcs` possède toujours le HLC attendu dans `DataWorker` (sinon rejeter avec `{ ok: false, code: 'CONFLICT', whyKey: 'notify.undo_conflict_why', howToUnblockKey: 'notify.undo_conflict_how' }` et invalider la transaction).
     - Rejouer les `undoOps` (ou `doOps` pour `redo`), mettre à jour les nouveaux `expectedEntityHlcs` pour la pile inverse (`redo` / `undo`), et retourner `{ ok: true, affectedIds, transactionId }`.
   • Co-livrer dans `src/i18n/fr.json` les clés pédagogiques `4B` référencées (`notify.ai_confirm_required_why`, `notify.ai_confirm_required_how`, `notify.blocked_last_admin_why`, `notify.blocked_last_admin_how`, `notify.undo_conflict_why`, `notify.undo_conflict_how`, `notify.validation_error_why`, `notify.validation_error_how`).

▸ 3. `src/__tests__/commandBusAndUndo.test.ts` (adossé à `NodeSqliteTestDriver` + `createDataWorkerController` + `DataWorkerClient`) :
   • **Invariant `Action ➔ Undo ➔ Redo`** sur SQLite réel : créer un élément ➔ modifier titre/statut ➔ `undo` ➔ vérifier retour à l'octet près dans `records` & `FTS5` ➔ `redo` ➔ vérifier rétablissement exact.
   • **Invariant `CommandBatch` atomique :**
     - Lot de 3 créations/mises à jour ➔ `1` seul `undo()` défait les 3 ; `1` seul `redo()` rétablit les 3.
     - Lot où la 3ᵉ commande échoue (ex. `READ_ONLY_CARNET` ou `VALIDATION_ERROR`) ➔ rollback compensatoire complet des 2 premières commandes vérifié en SQLite (`0` résidu).
   • **Sécurité & Permissions :**
     - Carnet en `readOnly` (ACL ou `EntitlementGate`) ➔ rejet `READ_ONLY_CARNET` + 0 ligne écrite en base.
     - Rétrogradation/suppression du dernier `admin` ➔ rejet `LAST_ADMIN_PROTECTED`.
     - Commande `record.purge` / `space.delete` / `brique.purge_zero_trace` avec `actorKind: 'ai'` et même `confirmedDoubleCheck: true` ➔ rejet mécanique `AI_HUMAN_CONFIRMATION_REQUIRED` + 0 modification en base.
   • **Plafonds & Invalidation pile `Undo` :**
     - 35 actions sur 1 Carnet ➔ plafond `30` respecté ; 3 Carnets × 25 actions ➔ plafond global RAM `60` respecté.
     - `invalidateForRemoteEntities([recordId])` ➔ invalide la transaction ciblée ; `purgeForVaultScope(carnetId)` ➔ vide intégralement les piles du Carnet.
     - Double-soumission concurrente avec même `idempotencyToken` ➔ 1 seule écriture réelle.

VÉRIFICATION OBLIGATOIRE (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npx tsx --test src/__tests__/commandBusAndUndo.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `undoStack.ts <= 280` l. et `commandBus.ts <= 600` l., zéro import de `renderer`/`views`/`briques`/`templates`.
- [ ] `Action ➔ Undo ➔ Redo` vérifié bout-en-bout sur SQLite réel (`NodeSqliteTestDriver`).
- [ ] `CommandBatch` produit 1 seule transaction `Undo` et réalise un rollback compensatoire intégral sur échec partiel.
- [ ] Rejet mécanique `AI_HUMAN_CONFIRMATION_REQUIRED` prouvé pour `actorKind: 'ai'` même avec `confirmedDoubleCheck: true`.
- [ ] `READ_ONLY_CARNET` et `LAST_ADMIN_PROTECTED` bloqués avant toute écriture SQLite.
- [ ] `npm run lint`, `npm run test:guard` et `commandBusAndUndo.test.ts` passent à 100 %.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 7 : Lot 3.3.7 — `QueryBus`, `UiActionBus` & Filet Anti-Crash Global `crashGuard.ts` (`src/kernel/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge obligatoire après Neon)
COMPARTIMENT DAG : src/kernel/ (aveugle aux renderer, views, briques et templates)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Compléter le Micro-Noyau avec les bus déclaratifs de lecture/navigation (`src/kernel/queryAndUiBus.ts` : `QueryBus` anti-course `requestSeq` + filtrage `vault_scope` Cloud IA, et `UiActionBus` + `AppContextSnapshot`) et le filet anti-crash global (`src/kernel/crashGuard.ts` : interception erreurs/Workers, ring buffer de 20 erreurs anonymisées, 1 redémarrage auto max par Worker, et écran de secours minimal DOM pur avec révocation `URL.revokeObjectURL`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §4.4, §6) et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` (§10, §12.7, §12.8).
▸ Lire `/src/contracts/aiPilot.ts`, `/src/contracts/workers.ts`, `/src/i18n/dataDictionary.ts` et `/src/theme/base.css` (pour co-livrer toute classe `.cami-rescue-*` utilisée par `crashGuard.ts`).

FICHIERS CIBLÉS (2 nouveaux fichiers source dans `src/kernel/` + co-livraison CSS/i18n + 1 nouveau fichier test)
1. CRÉER `src/kernel/queryAndUiBus.ts` (cible 220–340 lignes)
2. CRÉER `src/kernel/crashGuard.ts` (cible 220–300 lignes)
3. MODIFIER `src/theme/base.css` & `src/i18n/fr.json` (uniquement les classes `.cami-rescue-*` et clés `rescue.*` utilisées par `crashGuard.ts` — zéro classe ni clé orpheline)
4. CRÉER `src/__tests__/queryUiBusAndCrashGuard.test.ts` (cible 240–360 lignes)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/kernel/queryAndUiBus.ts` :
   • `createQueryBus({ dataPort, dataDictionary?, isCarnetVaultEncrypted? })` implémentant `QueryBusContract` :
     - Gère un compteur monotone interne `nextRequestSeq()` et retourne `requestSeq` sur `queryRecords`, permettant aux vues de rejeter toute réponse obsolète (`res.requestSeq < latestSeq`).
     - Applique le plafond de pagination `30..80` sur `queryRecords` (délégué à `DataWorker`).
     - **Étanchéité `vault_scope` pour l'IA Cloud (`Arbitrage n°29`) :** lorsque `req.actorKind === 'ai'` et `req.cloudContext === true`, tout Carnet dont `vaultKeyRing` est non nul (ou identifié par `isCarnetVaultEncrypted(carnetId)`) et absent de `req.allowVaultOptInCarnetIds` est **strictement exclu** :
       • `listSpaces` retire ces Carnets de la liste ;
       • `getRecord` retourne `null` si le record appartient à un tel Carnet ;
       • `queryRecords` retourne une page vide `{ items: [], totalCount: 0, hasMore: false, nextOffset: null }` avec `excludedVaultCount >= 1` si `ownerCarnetId` est chiffré sans opt-in, et filtre hors résultats tout élément issu d'un Carnet chiffré si `ownerCarnetId === null`.
     - `getSchemaSummary(carnetId, tableId?)` agrège les champs du Carnet/table depuis `getSpace(carnetId)` et les entrées de `dataDictionary` (auto-découverte des champs sans couplage aux Briques/Templates).
   • `createUiActionBus(initialSnapshot?)` implémentant `UiActionBusContract` :
     - `registerHandler(kind, handler)` retourne une fonction de désabonnement.
     - `dispatchUiAction(action)` exécute le(s) gestionnaire(s) enregistré(s) pour `action.kind` et retourne `true` si au moins un gestionnaire a traité l'action, sinon `false`.
     - `getContextSnapshot()` retourne une copie superficielle immuable ; `updateContextSnapshot(patch)` fusionne et notifie les abonnés `subscribeContext(listener)`.

▸ 2. `src/kernel/crashGuard.ts` :
   • Constantes : `MAX_ANONYMIZED_ERROR_LOG = 20`, `MAX_AUTO_RESTARTS_PER_WORKER = 1`.
   • `createCrashGuard(options)` acceptant `{ doc?, win?, i18n?, onRestartDataWorker?, onRestartComputeWorker?, onExportEmergencyZip?, onCopyDiagnostic?, onReload? }` :
     - Maintient un ring buffer FIFO borné à **20 entrées `AnonymizedErrorLogEntry`** (`{ atMs, code, source }`) — **sanitisation stricte** : `code` est normalisé en code technique court majuscule `[A-Z0-9_]` (`<= 48` car.), garantissant que **zéro titre, nom, e-mail, extrait de texte ou chemin de fichier** ne peut jamais entrer dans le journal.
     - `recordError(source, code)` ajoute au ring buffer ; `getRecentErrors()` retourne une copie immuable.
     - `installGlobalHandlers()` branche `win.addEventListener('error', ...)` et `win.addEventListener('unhandledrejection', ...)`.
     - `handleWorkerFailure(workerKind: 'data_worker' | 'compute_worker', code: string)` : enregistre l'erreur ; si le compteur de redémarrage de ce Worker est `< 1` et qu'un callback de redémarrage existe, tente **1 seul redémarrage automatique** (`return { restarted: true }`). Au 2ᵉ échec (ou si le redémarrage échoue), bascule vers `showRescueScreen(code)` et retourne `{ restarted: false, rescueShown: true }`.
     - `showRescueScreen(reasonCode)` : monte un écran de secours minimal en **DOM pur** (`.cami-rescue-screen`, zéro `innerHTML`, zéro couleur en dur hors `src/theme/base.css`, `role="alertdialog"`, `aria-modal="true"`) proposant :
       1. Bouton `[ Télécharger une sauvegarde de secours (.zip) ]` : appelle `onExportEmergencyZip()`, crée un `Blob` + `URL.createObjectURL(blob)`, déclenche un téléchargement sur un `<a>` temporaire, puis **révoque systématiquement `URL.revokeObjectURL(url)`** (dans un `finally` / microtask).
       2. Bouton `[ Copier le diagnostic anonymisé ]` : appelle `onCopyDiagnostic?.()` ou copie le JSON anonymisé.
       3. Bouton `[ Recharger l'application ]` : appelle `onReload?.()` ou `win.location.reload()`.
     - `dispose()` : détache tous les écouteurs globaux `window`, démonte l'écran de secours si présent, et révoque toute `Blob URL` éventuellement en attente.

▸ 3. `src/__tests__/queryUiBusAndCrashGuard.test.ts` :
   • Tester `QueryBus` : incrément monotone `requestSeq`, détection d'une réponse périmée sur appels concurrents désordonnés, exclusion stricte des Carnets `vault_scope` sur `actorKind: 'ai'` + `cloudContext: true`, autorisation explicite sur `allowVaultOptInCarnetIds`, `getSchemaSummary`.
   • Tester `UiActionBus` : `registerHandler` / `dispatchUiAction` / désabonnement, `updateContextSnapshot` + `subscribeContext`.
   • Tester `crashGuard.ts` :
     - Injection de 25 erreurs ➔ ring buffer borné à 20, aucune chaîne personnelle brute (ex. `'secret@mail.com'`) ne subsiste dans `getRecentErrors()`.
     - 1ᵉʳ crash `data_worker` ➔ redémarrage auto (`restarted: true`, pas d'écran de secours) ; 2ᵉ crash ➔ affichage écran de secours (`rescueShown: true`).
     - Clic sur export de secours ➔ vérifie l'appel `URL.createObjectURL` suivi obligatoirement de `URL.revokeObjectURL`.
     - 3 catégories négatives : absence de gestionnaire `UiActionBus` (`false`), échec de `onExportEmergencyZip` géré sans planter l'écran de secours, cycle complet `installGlobalHandlers` ➔ `showRescueScreen` ➔ `dispose()` (0 écouteur résiduel, DOM nettoyé).

VÉRIFICATION OBLIGATOIRE (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npx tsx --test src/__tests__/queryUiBusAndCrashGuard.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `src/kernel/queryAndUiBus.ts` et `src/kernel/crashGuard.ts` respectent le DAG strict et les plafonds (`<= 350` l. chacun).
- [ ] Aucune classe `.cami-rescue-*` orpheline ni clé `rescue.*` orpheline (`architectureGuard.test.ts` vert).
- [ ] `QueryBus` bloque par défaut tout Carnet `vault_scope` pour `actorKind: 'ai'` + `cloudContext: true`.
- [ ] `crashGuard.ts` limite le journal à 20 codes anonymisés, tente 1 redémarrage max par Worker et révoque chaque `Blob URL`.
- [ ] `npm run lint`, `npm run test:guard` et `queryUiBusAndCrashGuard.test.ts` passent à 100 %.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 8 : Lot 3.3.8 — Micro-Retouche Modale 1 : Libellé `.ics` & Mention de Confidentialité Locale (`src/i18n/` + `src/theme/` + `src/ui-kit/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Nouveau chat vierge obligatoire — changement de compartiment DAG)
COMPARTIMENT DAG : src/i18n/ + src/theme/ + src/ui-kit/ (co-livraison stricte anti-silo CSS/i18n/UI)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Appliquer la micro-retouche validée en Arbitrage n°29 (`REGLES_UI.md §6.2`) dans la Modale 1 (`openGlobalSettingsModal`) : clarifier le libellé, l'exemple (placeholder) et l'aide du champ d'adresse e-mail de calendrier `.ics`, et afficher la mention rassurante de confidentialité locale juste sous les champs *Nom affiché* et *Adresse e-mail principale*.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§5.3 et §6.2).
▸ Lire `/src/ui-kit/modalsGlobalAndDevice.ts` (lignes 85–140), `/src/ui-kit/field.ts` (pour vérifier les props `placeholder` et `helpText`), `/src/i18n/fr.json` (lignes 95–116) et `/src/__tests__/scopeModals.test.ts`.

FICHIERS CIBLÉS (3 fichiers source + 1 fichier test)
1. MODIFIER `src/i18n/fr.json`
2. MODIFIER `src/theme/base.css`
3. MODIFIER `src/ui-kit/modalsGlobalAndDevice.ts` (plafond <= 600 l. — actuellement 433 l.)
4. MODIFIER `src/__tests__/scopeModals.test.ts`

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. Clés exactes dans `src/i18n/fr.json` :
   • Modifier la clé existante :
     - `"modal1.ics_target": "Adresse e-mail de votre calendrier (.ics)"`
   • Ajouter les 3 nouvelles clés exactes :
     - `"modal1.ics_target_placeholder": "ex. prenom.nom@gmail.com (identique à l'e-mail principal si vide)"`
     - `"modal1.ics_target_help": "Adresse e-mail associée à votre agenda (Google Calendar, Outlook, Apple…) pour y recevoir vos invitations .ics, uniquement si elle diffère de votre e-mail principal."`
     - `"profile.local_privacy_notice": "Ces informations restent strictement dans votre application pour son fonctionnement interne (profil local, invitations .ics). Elles ne sont ni envoyées, ni collectées, ni utilisées nulle part ailleurs."`

▸ 2. Style natif co-livré dans `src/theme/base.css` (zéro couleur codée en dur) :
   • Ajouter `.cami-profile-privacy-notice` utilisant uniquement des variables CSS de `tokens.css` (`--cami-surface-alt`, `--cami-border`, `--cami-ink-muted`, `--cami-font-xs`, `--cami-radius-sm`, `--cami-space-2`, `--cami-scale-ui`), sobre, lisible (contraste WCAG AA sur les 4 thèmes) et bien espacé.

▸ 3. Rendu dans `src/ui-kit/modalsGlobalAndDevice.ts` (section 1 « Mon profil utilisateur ») :
   • Ordre visuel exact dans `profileSec` :
     1. Champ `display_name` (*Nom affiché*) ;
     2. Champ `email` (*Adresse e-mail principale*) ;
     3. Paragraphe `<p class="cami-profile-privacy-notice" data-privacy-notice="profile-local">` contenant `t.t('profile.local_privacy_notice')` (placé **juste en dessous** des champs Nom affiché & Adresse e-mail principale) ;
     4. Champ `ics_target` construit avec `label: t.t('modal1.ics_target')`, `placeholder: t.t('modal1.ics_target_placeholder')` et `helpText: t.t('modal1.ics_target_help')` (en conservant intacte la synchronisation auto `email ➔ ics_target` tant que `icsTouched === false`) ;
     5. Interrupteur `ics_prefer_local`.
   • Vérifier que tous les boutons/champs continuent d'être démontés proprement dans `onClose`.

▸ 4. Tests dans `src/__tests__/scopeModals.test.ts` :
   • Vérifier que Modale 1 affiche exactement :
     - le libellé `"Adresse e-mail de votre calendrier (.ics)"`,
     - l'attribut `placeholder` contenant `identique à l'e-mail principal si vide`,
     - le texte d'aide `.cami-field-help` expliquant Google Calendar / Outlook / Apple,
     - la mention `.cami-profile-privacy-notice` (`data-privacy-notice="profile-local"`) placée immédiatement après le champ `email` et avant le champ `ics_target`.
   • Vérifier les 3 catégories négatives :
     1. Modification d'`email`/`ics_target` puis clic sur *Annuler* ➔ rollback sans appel `onSave` ;
     2. Champ `ics_target` laissé vide lorsque `email` est vide ➔ sauvegarde autorisée sans blocage ;
     3. Cycle complet ouvrir Modale 1 ➔ fermer ➔ rouvrir ➔ présence unique de la mention (zéro doublon DOM).

VÉRIFICATION OBLIGATOIRE (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] Les libellés exacts validés en Arbitrage n°29 figurent dans `src/i18n/fr.json` (zéro texte UI en dur dans `modalsGlobalAndDevice.ts`).
- [ ] `.cami-profile-privacy-notice` est stylé via variables CSS uniquement et n'est pas orphelin.
- [ ] La mention de confidentialité apparaît juste sous Nom affiché et Adresse e-mail principale dans Modale 1.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 %.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 9 : Lot 3.3.9 — Écran d'Accueil `Option 1` : Profil Local Rapide Facultatif & Bouton Restaurer / Synchroniser (`src/i18n/` + `src/theme/` + `src/ui-kit/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge recommandé)
COMPARTIMENT DAG : src/i18n/ + src/theme/ + src/ui-kit/ (co-livraison stricte anti-silo CSS/i18n/UI)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Faire évoluer l'Écran d'Accueil (`src/ui-kit/firstRunScreen.ts`) vers l'**Option 1 validée en Arbitrage n°29 (`REGLES_UI.md §5.3`)** : proposer un encart de profil local rapide 100 % facultatif (*Nom affiché* + *Adresse e-mail principale* + mention rassurante de confidentialité locale, **zéro mot de passe ni PIN imposé au 1ᵉʳ démarrage**), un bouton explicite **`[ J'ai déjà mes données (Restaurer / Synchroniser) ]`**, et préserver le masquage strict du conseil d'installation en mode `standalone`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§5.3).
▸ Lire `/src/ui-kit/firstRunScreen.ts`, `/src/ui-kit/field.ts`, `/src/i18n/fr.json` (lignes 220–240) et `/src/__tests__/navigationShell.test.ts`.

FICHIERS CIBLÉS (3 fichiers source + 1 fichier test)
1. MODIFIER `src/i18n/fr.json`
2. MODIFIER `src/theme/base.css`
3. MODIFIER `src/ui-kit/firstRunScreen.ts` (cible <= 270 lignes, plafond <= 600 l.)
4. MODIFIER `src/__tests__/navigationShell.test.ts`

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. Clés exactes dans `src/i18n/fr.json` :
   • Ajouter les 4 clés :
     - `"firstRun.quick_profile_title": "Votre profil local (facultatif)"`
     - `"firstRun.display_name_placeholder": "ex. Marie, Jean…"`
     - `"firstRun.email_placeholder": "ex. prenom.nom@exemple.fr"`
     - `"firstRun.restore_or_sync": "J'ai déjà mes données (Restaurer / Synchroniser)"`
   • Réutiliser les clés déjà existantes `"modal1.display_name"`, `"modal1.email"` et `"profile.local_privacy_notice"` (zéro duplication).
   • Conserver `"firstRun.import_backup"` si encore référencé par un test ou l'enlever uniquement s'il n'est plus utilisé nulle part (`grep` préalable pour éviter toute clé orpheline ! Si le bouton secondaire porte désormais `"firstRun.restore_or_sync"`, vérifier si `"firstRun.import_backup"` est utilisé ailleurs ; s'il ne l'est plus, le retirer proprement de `fr.json` ou l'utiliser comme libellé dans la modale d'import afin qu'il n'y ait **zéro clé orpheline** dans `architectureGuard.test.ts`).

▸ 2. Styles natifs co-livrés dans `src/theme/base.css` :
   • Ajouter les classes `.cami-first-run-profile`, `.cami-first-run-profile-title`, `.cami-first-run-profile-grid`, `.cami-first-run-restore-btn` (100 % variables CSS `tokens.css`, grille 2 colonnes sur desktop basculant en 1 colonne sur `@media (max-width: 640px)`, aucun débordement horizontal, zéro couleur en dur).

▸ 3. Évolution de `src/ui-kit/firstRunScreen.ts` :
   • Exporter `export interface FirstRunProfileDraft { readonly displayName: string; readonly email: string; }`.
   • Étendre `FirstRunScreenProps` de façon 100 % rétrocompatible :
     - `readonly initialProfile?: Partial<FirstRunProfileDraft>;`
     - `readonly onProfileChange?: (draft: FirstRunProfileDraft) => void;`
     - `readonly onCreateFirstCarnet: (profileDraft?: FirstRunProfileDraft) => void;`
     - `readonly onRestoreOrSync?: () => void;` (si omis, repli automatique sur `props.onImportBackup` afin de ne casser aucun appelant existant)
     - `readonly onImportBackup: () => void;`
   • Étendre `FirstRunScreenController` avec `getProfileDraft(): FirstRunProfileDraft`.
   • Structure DOM dans `render()` :
     1. Logo `.cami-first-run-logo`, badge version `v<appVersion>`, titre `h1`, sous-titre, promesse 100 % hors-ligne.
     2. Encart `<section class="cami-first-run-profile" data-first-run-profile="true">` :
        - Titre `<h2 class="cami-first-run-profile-title">` (`firstRun.quick_profile_title`) ;
        - Grille `.cami-first-run-profile-grid` contenant 2 champs `createField` (`first_run_display_name` type `text` avec `placeholder: t.t('firstRun.display_name_placeholder')`, et `first_run_email` type `email` avec `placeholder: t.t('firstRun.email_placeholder')`) ;
        - **Strictement aucun champ mot de passe ni code PIN** (`type="password"` interdit) ;
        - Mention `<p class="cami-profile-privacy-notice" data-privacy-notice="profile-local">` contenant `t.t('profile.local_privacy_notice')` **juste en dessous des deux champs**.
     3. Zone `.cami-first-run-actions` avec 2 boutons majeurs :
        - `[ + Créer mon premier Carnet ]` (`variant: 'primary'`, `data-first-run-action="create-carnet"`), transmettant `{ displayName: draft.displayName.trim(), email: draft.email.trim() }` à `onCreateFirstCarnet` — **fonctionne immédiatement même si les deux champs sont laissés vides** !
        - `[ J'ai déjà mes données (Restaurer / Synchroniser) ]` (`variant: 'neutral'`, `className: 'cami-first-run-restore-btn'`, `data-first-run-action="restore-sync"`), appelant `props.onRestoreOrSync ? props.onRestoreOrSync() : props.onImportBackup()`.
     4. Lien Guide `<a href="./docs/mode-d-emploi.html" target="_blank" rel="noopener noreferrer">` + conseil d'installation navigateur masqué strictement quand `isStandaloneMode(...) === true`.
   • **Préservation de la saisie lors de `setInstallPrompt(...)` :** ne pas perdre les valeurs tapées dans `draft.displayName` et `draft.email` si `setInstallPrompt(...)` déclenche un `render()` !
   • Démonter proprement tous les `FieldController` ET `ButtonController` dans `unmount()` et avant chaque `render()`.

▸ 4. Tests dans `src/__tests__/navigationShell.test.ts` :
   • Mettre à jour et enrichir les assertions `First-Run` :
     - Présence des 2 champs facultatifs (Nom affiché + Adresse e-mail) et de la mention de confidentialité `.cami-profile-privacy-notice` ;
     - Absence stricte de tout `<input type="password">` ;
     - Clic sur `[ + Créer mon premier Carnet ]` champs vides ➔ accepté sans erreur, passe `{ displayName: '', email: '' }` ;
     - Saisie `Marie` + `marie@exemple.fr`, appel `setInstallPrompt(...)` ➔ saisie préservée, puis clic créer ➔ passe `{ displayName: 'Marie', email: 'marie@exemple.fr' }` ;
     - Clic sur `[ J'ai déjà mes données (Restaurer / Synchroniser) ]` ➔ déclenche `onRestoreOrSync` (ou `onImportBackup` par repli) ;
     - Masquage strict de l'encart d'installation en `isStandalone: true` ;
     - Cycle complet `mount` ➔ saisie ➔ `unmount` ➔ `mount` propre sans fuite DOM.
   • **Garde-fou anti-gel (`REGLES_CONCEPTION_DEV.md §6`) :** vérifier d'abord les APIs réellement exposées par `domTestHarness.ts` (aucune référence à une propriété absente), comparer les nœuds DOM via scalaires ou `assert.ok(a === b)` (jamais `assert.equal` sur nœuds/harnais) et encadrer chaque test par `try { ... } finally { harness.cleanup(); }`.

VÉRIFICATION OBLIGATOIRE (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] Écran d'Accueil conforme Option 1 (profil local rapide facultatif + mention confidentialité + zéro mot de passe imposé + bouton `[ J'ai déjà mes données (Restaurer / Synchroniser) ]`).
- [ ] `setInstallPrompt(...)` préserve la saisie en cours dans les champs profil.
- [ ] Zéro classe `.cami-*` orpheline et zéro clé `i18n` orpheline (`architectureGuard.test.ts` vert).
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 %.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 10 : Lot 3.3.10 — `UniversalRenderer` Déclaratif & Pont Réel des 4 Modales (`src/renderer/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge obligatoire — changement de compartiment DAG)
COMPARTIMENT DAG : src/renderer/ (autorisé : contracts, data-engine, compute, kernel, theme, ui-kit, i18n, renderer — INTERDIT : briques, templates, views en import statique)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Construire le moteur de rendu déclaratif `UniversalRenderer` (`src/renderer/universalRenderer.ts`) piloté par `spaces` + `FieldRegistry` + `DataDictionary` + Micro-Noyau (`CommandBus`, `QueryBus`, `UiActionBus`, `ProgressBus`, `UserContext`, `EntitlementGate`), ainsi que le pont réel des 4 Modales de portée et des actions shell (`src/renderer/shellModalsBridge.ts`) remplaçant les états simulés par les vraies écritures SQLite/Worker.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §4.1, §4.4, §6) et `/regles-evolutions/REGLES_UI.md` (§1.3, §3.4, §5.1–§5.4, §6).
▸ Lire `/src/contracts/plugins.ts`, `/src/contracts/aiPilot.ts`, `/src/kernel/commandBus.ts`, `/src/kernel/queryAndUiBus.ts`, `/src/ui-kit/headerOptionM1.ts`, `/src/ui-kit/firstRunScreen.ts`, `/src/ui-kit/modalsGlobalAndDevice.ts`, `/src/ui-kit/modalsCarnetAndShared.ts` et `/src/ui-kit/actionBar.ts`.

FICHIERS CIBLÉS (2 nouveaux fichiers source dans `src/renderer/` + co-livraison CSS/i18n + 1 nouveau fichier test)
1. CRÉER `src/renderer/shellModalsBridge.ts` (cible 240–340 lignes, plafond <= 600 l.)
2. CRÉER `src/renderer/universalRenderer.ts` (cible 320–450 lignes, plafond <= 600 l.)
3. MODIFIER `src/theme/base.css` & `src/i18n/fr.json` (uniquement les classes `.cami-workspace*` et clés `workspace.*` effectivement utilisées — zéro orpheline)
4. CRÉER `src/__tests__/universalRenderer.test.ts` (cible 300–480 lignes)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/renderer/shellModalsBridge.ts` :
   • Orchestre les 4 Modales de portée et la sauvegarde ZIP sur le vrai Micro-Noyau :
     - **Modale 1 (Préférences générales & Profil)** : lit le profil actif + `app_global_preferences` via `QueryBus`, sauvegarde via `CommandBus` (`space.upsert`), met à jour le thème/micro-cache anti-flash et `UserContext`.
     - **Modale 2 (Réglages appareil & Diagnostic)** : lit/sauve `LocalDeviceSettings` dans `local_device_kv` (`DataWorker`), construit le diagnostic réel via `DataWorker.getDiagnosticReport()` enrichi des erreurs anonymisées de `crashGuard.getRecentErrors()` (plus aucun `SAMPLE_DIAG` figé !), pilote le Mode Développeur local + simulateur d'étages (`entitlementGate.setDevSimulatedTier`), export `.zip` et restauration pré-migration OPFS.
     - **Modale 3 (Réglages du Carnet actif)** : lit le `CanonicalSpace` actif, sauvegarde via `CommandBus` (`space.upsert`), suppression de Carnet avec double confirmation via `CommandBus` (`space.delete`, `confirmedDoubleCheck: true`).
     - **Modale 4 (Référentiels partagés)** : lit et crée les `person_physical`, `person_legal` (`records` avec `ownerCarnetId: null`) et catalogues partagés (`spaces` `kind: 'shared_catalog'`) via `CommandBus` / `QueryBus`.
     - **Export / Import `.zip` (avec `ProgressBus` & révocation `Blob URL`) :** déclenche `exportBackupZip` / `importBackupZip` en reliant la progression au `ProgressBus`, révoque systématiquement `URL.revokeObjectURL` après téléchargement, et recharge la vue active après restauration.
     - **Création rapide d'un Carnet vierge (`createQuickCarnet`) :** ouvre une courte modale (ou crée directement le 1ᵉʳ Carnet par défaut nommé via `i18n` lors du 1ᵉʳ lancement) en passant par `CommandBus` (`space.upsert` avec `kind: 'carnet'`, `visibility: 'private'` par défaut, `enabledModules: []`), puis ouvre immédiatement le Carnet via `UiActionBus`.

▸ 2. `src/renderer/universalRenderer.ts` :
   • **Zéro import statique de `src/views/`, `src/briques/` ou `src/templates/`.**
   • Registre paresseux de vues injectable : `registerViewPlugin(viewId: string, loader: () => Promise<ViewPlugin<HTMLElement>>)` permettant aux futures vues de l'Étape 4–5 de se brancher par `import()` sans modifier le noyau.
   • **Flux complet First-Run Option 1 ⇄ Espace de travail Carnet :**
     - Au `mount(container)`, charge les Carnets via `QueryBus.listSpaces('carnet')`.
     - Si `0` Carnet (ou navigation `open_home`), affiche `createFirstRunScreen` (`Option 1`). Si l'utilisateur saisit un `Nom affiché` / `E-mail` puis clique `[ + Créer mon premier Carnet ]`, persiste d'abord ce profil dans `spaces (kind: 'user_profile')` via `CommandBus`, crée le 1ᵉʳ Carnet (ou ouvre le flux de création) et bascule vers l'espace de travail du Carnet actif.
     - Si l'utilisateur clique `[ J'ai déjà mes données (Restaurer / Synchroniser) ]`, déclenche le pont d'import/restauration (`shellModalsBridge`).
   • **Rendu déclaratif du Carnet actif (vue par défaut socle tant qu'aucun `ViewPlugin` externe n'est enregistré pour `viewId`) :**
     - Affiche l'en-tête de Carnet, la barre d'action unique fixe (`createActionBar`), un champ de recherche filtrée (`requestSeq` anti-course sur `QueryBus.queryRecords`), la liste paginée (`30–80` l.) des éléments rendus via `createCard` + `FieldRegistry` + `DataDictionary`, et l'état vide (`createEmptyState`) quand 0 élément.
     - **Strict verrouillage Lecture seule (`readOnly`) :** calcule `readOnly = !userContext.canWriteCarnet(access) || entitlementGate.isCarnetReadOnlyByEntitlement(templateId)`. Lorsque `readOnly === true`, **aucun** bouton `[ + Nouvel élément ]`, édition, changement de statut ni mise à la corbeille n'est créé ni inséré dans le DOM (ni même `hidden` ou `disabled`).
     - Lorsque `readOnly === false`, permet la création rapide d'un élément (`record.create`), le basculement de statut (`record.update`) et la mise à la corbeille (`record.trash`) via `CommandBus` (avec toast `undo` cliquable et affichage `4B` persistant en cas de rejet `CommandBus`).
   • **Raccourcis clavier & `UiActionBus` / `AppContextSnapshot` :**
     - Écoute `Ctrl+Z` / `Cmd+Z` (`commandBus.undo(activeCarnetId)`) et `Ctrl+Y` / `Cmd+Shift+Z` (`commandBus.redo(activeCarnetId)`) hors champs de saisie actifs.
     - Enregistre sur `UiActionBus` les gestionnaires `open_carnet`, `open_home`, `switch_view`, `apply_filters`, `reset_filters`, `open_modal`, `notify`, et maintient `AppContextSnapshot` synchronisé à chaque changement d'état (prêt Jour 1 pour « Parler à Cami » sans charger 1 seul octet d'IA).
   • **`unmount()` propre :** démonte la vue/First-Run active, les cartes, la barre d'action, les écouteurs clavier, `commandBus` et `uiActionBus` (zéro fuite mémoire sur bascules répétées).

▸ 3. `src/__tests__/universalRenderer.test.ts` (sur `NodeSqliteTestDriver` + `domTestHarness`) :
   • Parcours complet : démarrage vierge ➔ Écran d'Accueil `Option 1` ➔ saisie profil `Claire` + clic `[ + Créer mon premier Carnet ]` ➔ profil persisté dans SQLite (`user_profile`) + 1ᵉʳ Carnet créé et affiché ➔ ajout d'un élément via UI ➔ `Ctrl+Z` (`Undo`) retire l'élément ➔ `Ctrl+Y` (`Redo`) le rétablit.
   • **Test d'étanchéité `readOnly` :** ouvrir un Carnet `public` avec un utilisateur `standard` (`defaultPublicCarnetAccess: 'read'`) ou via `EntitlementGate` ➔ vérifier que **0** bouton de création/modification/suppression n'existe dans le DOM et que le badge Lecture seule est affiché.
   • **Test `UiActionBus` & `AppContextSnapshot` :** `dispatchUiAction({ kind: 'open_carnet', ... })` et `{ kind: 'apply_filters', searchQuery: '...' }` mettent à jour le DOM et `getContextSnapshot()`.
   • **Test injection `ViewPlugin` paresseux :** enregistrer un `ViewPlugin` factice ➔ vérifier son `mount()` puis son `unmount()` à la bascule de Carnet.
   • **3 catégories négatives + non-fuite :**
     1. Rejet `CommandBus` (`READ_ONLY_CARNET`) ➔ notification persistante `4B` (`blocked`) affichée dans `NotificationStack` ;
     2. Saisie de titre vide lors de la création d'élément ➔ refusée proprement sans écriture SQLite ;
     3. Bascule répétée `10` fois entre 2 Carnets + `unmount()` ➔ DOM nettoyé et aucune accumulation d'écouteurs clavier/bus (1 seul `Undo` par `Ctrl+Z`, jamais 10).
   • **Garde-fous anti-gel & anti-réentrance (`REGLES_CONCEPTION_DEV.md §2 & §6`) :** protéger les gestionnaires de bus (`CommandBus`/`QueryBus`/`UiActionBus`) et observateurs contre toute réentrance infinie ; dans les tests, vérifier au préalable les APIs réelles de `domTestHarness.ts`/`NodeSqliteTestDriver`, proscrire `assert.equal`/`deepEqual` sur objets DOM/pilotes (comparer des scalaires ou `===`), et libérer systématiquement `renderer.unmount()`, `driver.close()` et `harness.cleanup()` dans `try ... finally`.

VÉRIFICATION OBLIGATOIRE (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npx tsx --test src/__tests__/universalRenderer.test.ts`
   • *(En exécution directe via `npx tsx --test`, toujours passer `--test-timeout=15000` ; zéro réessai aveugle en cas de timeout, isoler `--test-name-pattern`.)*

CHECKLIST D'ACCEPTATION
- [ ] `src/renderer/universalRenderer.ts` et `src/renderer/shellModalsBridge.ts` respectent le DAG strict (zéro import de `views`, `briques`, `templates`) et `<= 600` l. chacun.
- [ ] Parcours First-Run Option 1 ➔ création Carnet ➔ CRUD élément ➔ `Ctrl+Z`/`Ctrl+Y` fonctionne bout-en-bout sur SQLite.
- [ ] En mode `readOnly`, zéro contrôle d'écriture n'est présent dans le DOM.
- [ ] Zéro classe `.cami-*` orpheline et zéro clé `i18n` orpheline.
- [ ] `npm run lint`, `npm run test:guard` et `universalRenderer.test.ts` passent à 100 %.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 11 : Lot 3.3.11 — Coordination PWA / OPFS Multi-Onglets, Assemblage Final `src/appEntry.ts` & Clôture Technique Tranche 3.3

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/kernel/pwaAndTabsController.ts + src/appEntry.ts (point d'entrée final) + tests/scripts/doc carte
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Finaliser l'assemblage réel de la Mère Déclarative en clôturant techniquement la Tranche `3.3` : créer le contrôleur PWA & multi-onglets OPFS (`src/kernel/pwaAndTabsController.ts`), raccorder `src/appEntry.ts` (mince `<= 160` l., testable par injection) au vrai Micro-Noyau (`crashGuard`, `opfsGuards`, `DataWorkerClient`, `ComputeWorkerClient` paresseux `0 Mo` au boot, `ProgressBus`, `CommandBus`, `QueryBus`, `UiActionBus`, `UniversalRenderer`), enregistrer tous les nouveaux tests dans `package.json`, mettre à jour `/ARCHITECTURE_MAP.md` et vérifier le build réel `dist/` + recette navigateur (desktop & mobile).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §3, §5, §6).
▸ Lire `/src/appEntry.ts`, `/src/data-engine/opfsGuards.ts`, `/src/ui-kit/bannersAndOpfsScreens.ts`, `/src/theme/visualBootCache.ts`, `/src/i18n/dataDictionary.ts`, `/src/__tests__/appShell.test.ts` et `/package.json`.

FICHIERS CIBLÉS
1. CRÉER `src/kernel/pwaAndTabsController.ts` (cible 200–300 lignes)
2. MODIFIER `src/appEntry.ts` (plafond <= 160 lignes — mince et lisible)
3. MODIFIER `package.json` (scripts `test`, `test:domain`, `test:storage`, `test:ui`, et ajout optionnel `test:kernel` — ZERO nouvelle dépendance !)
4. MODIFIER `src/__tests__/appShell.test.ts` (couvrir le démarrage réel, les 3 écrans OPFS bloqués, multi-onglets standby, resync micro-cache anti-flash et `ComputeWorker` dormant)
5. MODIFIER `/ARCHITECTURE_MAP.md` (refléter l'état actif de `src/kernel/`, `src/renderer/`, `src/compute/` et des nouveaux tests — respecter strictement la plage 35–180 lignes)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/kernel/pwaAndTabsController.ts` :
   • Orchestre les 4 responsabilités transversales de cycle de vie navigateur/PWA :
     1. **Garde-fou OPFS & Multi-onglets (`createOpfsTabCoordinator`) :**
        - Démarre la détection OPFS réelle ; si `'blocked'` (`insecure_context`, `unsupported_browser`, `storage_refused`), monte immédiatement `createOpfsBlockedScreen` dans le conteneur dédié (**zéro mode dégradé silencieux en RAM !**) avec bouton `[ Réessayer après réglage ]` relançant la détection.
        - Si `'standby_other_tab'`, active le bandeau permanent `multi_tab_standby` avec action `[ Basculer l'édition sur cet onglet ]` appelant `coordinator.requestTakeover()`.
        - Lorsqu'un autre onglet réclame le verrou (`onStandbyRequested`), exécute `await dataWorkerClient.shutdownForHandoff()` avant de céder le leadership.
        - Lorsqu'il devient leader (`onBecameLeader`), exécute `await dataWorkerClient.init(dbName, appVersion)` et déclenche le callback `onDatabaseReady()`.
     2. **Service Worker PWA (`./sw.js`, chemins relatifs uniquement) :**
        - Enregistre défensivement `navigator.serviceWorker.register('./sw.js', { scope: './' })` (uniquement si `'serviceWorker' in navigator` et `isSecureContext` et non désactivé en tests).
        - Détecte une nouvelle version `waiting` (`registration.waiting` ou `updatefound ➔ installed`), active le bandeau permanent `pwa_update_ready` (respectant `deferredWhileModalOpen` tant qu'une modale de formulaire est ouverte), et sur clic `[ Actualiser ]` poste `{ type: 'SKIP_WAITING' }` puis recharge proprement sur `controllerchange`.
        - Expose `getSwState(): 'active' | 'waiting' | 'unsupported' | 'unregistered'` pour le rapport de diagnostic réel.
     3. **Resynchronisation micro-cache anti-flash (`<= 3` clés) :**
        - Dès `onDatabaseReady()`, lit `app_global_preferences` (`spaces`) et `local_device_kv`, resynchronise `saveVisualBootCache(...)`, applique le thème/densité/zoom réels, et appelle `dataWorkerClient.syncDictionaryLabels(dataDictionary.exportLabelMap())` (préservant l'étanchéité `DataWorker` vis-à-vis de `src/i18n/`).
     4. **`dispose()` propre :** libère `coordinator.dispose()`, écouteurs `serviceWorker` et écran OPFS bloqué.

▸ 2. `src/appEntry.ts` (`<= 160` lignes) :
   • Conserver `export const APP_VERSION = '2.0.0.0';` et `export const APP_NAME = 'Cami le Carmalin';` intacts en tête de fichier.
   • `export function mountShell(targetDoc?: Document, options?: MountShellOptions): { unmount(): void; ready: Promise<void> }` :
     - Compatibilité 100 % rétrocompatible avec `mountShell(doc)` sans 2ᵉ argument !
     - En mode navigateur réel : instancie `DataWorkerClient`, `ComputeWorkerClient` (paresseux, `0 Mo` au repos), `ProgressBus` (ponté aux 2 Workers), `EntitlementGate`, `UserContext`, `CommandBus`, `QueryBus`, `UiActionBus`, `crashGuard`, `pwaAndTabsController`, `UniversalRenderer` & `shellModalsBridge`.
     - En mode test Node (`options?.dataWorkerClient` / `options?.opfsProbe` / `options?.skipSwRegistration`, ou repli automatique en l'absence de `Worker` global dans le harnais Node) : permet d'injecter un `DataWorkerClient` adossé à `NodeSqliteTestDriver` ou une sonde OPFS simulée afin de tester tous les états réels (`ready`, `standby_other_tab`, 3 causes `blocked`) sans dépendance navigateur.
     - Vérifier qu'au boot normal, `computeWorkerClient.isRunning() === false` et qu'**aucun octet de code IA** n'est importé.
     - `unmount()` nettoie proprement toute l'arborescence (`crashGuard.dispose()`, `pwaController.dispose()`, `renderer.unmount()`, `progressBus.dispose()`, `computeWorkerClient.dispose()`, `dataWorkerClient.terminate()`, `root.replaceChildren()`).

▸ 3. `package.json` :
   • Ajouter les 5 nouveaux fichiers de test de la Tranche 3.3 dans `scripts.test` :
     - `src/__tests__/computeWorker.test.ts`
     - `src/__tests__/kernelFoundation.test.ts`
     - `src/__tests__/commandBusAndUndo.test.ts`
     - `src/__tests__/queryUiBusAndCrashGuard.test.ts`
     - `src/__tests__/universalRenderer.test.ts`
   • Ajouter `computeWorker.test.ts` à `test:domain`, ajouter `kernelFoundation.test.ts`, `commandBusAndUndo.test.ts`, `queryUiBusAndCrashGuard.test.ts` à un nouveau script `"test:kernel"` (et `universalRenderer.test.ts` à `test:ui`).
   • **NE MODIFIER AUCUNE DÉPENDANCE (`dependencies` / `devDependencies`) ni `"version"`.**

▸ 4. `src/__tests__/appShell.test.ts` :
   • Préserver tous les tests existants (`APP_NAME`, `APP_VERSION`, `Guide de démarrage v2`, montage coquille, Modales 1/2/4, 5 clics Dev Mode) et les enrichir :
     - Vérifier `opfsBlocked` (`insecure_context`, `unsupported_browser`, `storage_refused`) ➔ affiche l'écran pédagogique OPFS bloqué, zéro mode dégradé RAM, zéro écriture Carnet ;
     - Vérifier `standby_other_tab` ➔ affiche le bandeau permanent multi-onglets ;
     - Vérifier que `ComputeWorkerClient` n'est pas instancié au boot (`0 Mo` au repos) ;
     - Vérifier le démontage complet `unmount()` (`root.childNodes.length === 0`, `0` fuite).
   • **Garde-fous anti-gel, verrous & anti-boucle (`REGLES_CONCEPTION_DEV.md §2, §3 & §6`) :** dans `pwaAndTabsController.ts`, garantir qu'aucun rechargement `controllerchange` ne boucle sans clic explicite sur `[ Actualiser ]` et que la bascule de leadership OPFS n'acquiert aucun verrou réentrant ; dans `appShell.test.ts`, proscrire `assert.*Equal` sur DOM/contrôleurs et exécuter `unmount()` + `cleanup()` + `close()` dans `try ... finally`.

▸ 5. Vérifications complètes de fin de lot + Recette navigateur réelle :
   • Exécuter dans cet ordre exact :
     1. `npm run lint`
     2. `npm test` (toute la suite + `architectureGuard.test.ts`)
     3. `npm run check-version`
     4. `npm run build`
   • Inspecter la taille des chunks générés dans `dist/assets/` (vérifier que le noyau de boot reste léger `< 15 %` / raisonnable, zéro code IA dans `dist/`, `dist/sw.js` précachant chunks + `.wasm` + `docs/mode-d-emploi.html`).
   • Exécuter une **recette en navigateur réel** (Chromium headless / Playwright sur l'application lancée, desktop `1440×900` + mobile `390×844`) : vérifier l'affichage propre de l'Écran d'Accueil Option 1 (profil facultatif, mention confidentialité, bouton Restaurer/Synchroniser), la création d'un Carnet, l'ajout/annulation d'un élément, l'ouverture de Modale 1 (nouveau libellé `.ics` + mention confidentialité) et **`0` erreur console**.

CHECKLIST D'ACCEPTATION
- [ ] `src/kernel/pwaAndTabsController.ts <= 300` l. et `src/appEntry.ts <= 160` l.
- [ ] Les 3 écrans OPFS bloqués et le bandeau multi-onglets fonctionnent sans mode dégradé RAM.
- [ ] `ComputeWorker` reste à `0 Mo` au repos au boot et `0` octet de code IA n'est embarqué au boot.
- [ ] `package.json` exécute l'intégralité des tests (Tranches 3.1 + 3.2 + 3.3) via `npm test`.
- [ ] `/ARCHITECTURE_MAP.md` est à jour et respecte la plage `35–180` lignes.
- [ ] `npm run lint`, `npm test`, `npm run check-version`, `npm run build` et la recette navigateur (desktop + mobile, `0` erreur console) passent à 100 %.
- [ ] `APP_VERSION` reste à `v2.0.0.0`.
````

---

## Prompt 12 : Audit complet, Sauvegarde de l'État des Lieux & Assainissement de la Tranche 3.3 (`Prompt N+1`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : Audit transverse de toute la série Tranche 3.3 (Prompts 1 à 11)
VERSIONNAGE : Ne pas incrémenter APP_VERSION sauf demande explicite (conserver v2.0.0.0)

OBJECTIF
Nous venons de terminer la série Tranche 3.3 (Prompts 1 à 11 : 9ᵉ Prise Jour 1 « Parler à Cami », 5 RPC DataWorker + Option Z1 `nativeZipCodec`, `ComputeWorker` paresseux, Micro-Noyau `ProgressBus`/`EntitlementGate`/`UserContext`/`Undo-Redo`/`CommandBus`/`CommandBatch`/`QueryBus`/`UiActionBus`/`crashGuard`/`pwaAndTabsController`, micro-retouche `.ics` + mention confidentialité Modale 1, Écran d'Accueil Option 1, `UniversalRenderer` et assemblage `src/appEntry.ts`). Réalise un audit complet, rigoureux et sans complaisance de toute son implémentation, sauvegarde l'état des lieux de façon réutilisable dans un futur chat vierge, soumets tes propositions de corrections et d'améliorations à mon arbitrage, attends mon accord explicite, puis implémente directement le code correctif et amélioratif validé.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Consulter `/Nouveaux_Prompts.md` (périmètre et checklists des Prompts 1 à 11) ainsi que les sections de spécifications/règles concernées (`REGLES_CONCEPTION_DEV.md §2, §3, §4.1, §4.4, §5.2, §6`, `REGLES_UI.md §5.3, §5.4, §6.2`, `ANNEXE_2_ARCHITECTURE_TECHNIQUE.md §10, §11, §12.2, §12.4, §12.7, §12.8` et `Arbitrage n°29`).
▸ Inspecter l'ensemble des fichiers créés ou modifiés durant la Tranche 3.3 :
   • `src/contracts/{aiPilot,commands,entitlements,plugins,workers,index}.ts`
   • `src/data-engine/{data.worker,dataWorkerClient}.ts`
   • `src/compute/{compute.worker,computeWorkerClient}.ts`
   • `src/kernel/{progressBus,entitlementGate,userContext,undoStack,commandBus,queryAndUiBus,crashGuard,pwaAndTabsController}.ts`
   • `src/renderer/{universalRenderer,shellModalsBridge}.ts`
   • `src/ui-kit/{modalsGlobalAndDevice,firstRunScreen}.ts`, `src/theme/base.css`, `src/i18n/fr.json`, `src/appEntry.ts`, `package.json`
   • `src/__tests__/{contractsZeroRuntime,architectureGuard,opfsAndDrafts,computeWorker,kernelFoundation,commandBusAndUndo,queryUiBusAndCrashGuard,scopeModals,navigationShell,universalRenderer,appShell}.test.ts`

DÉROULEMENT STRICT EN 5 ÉTAPES OBLIGATOIRES
1. AUDIT COMPLET (LECTURE SEULE DU CODE APPLICATIF)
   • Exécuter dans cet ordre exact : `npm run lint`, `npm test`, `npm run check-version`, `npm run build`.
   • Vérifier l'implémentation intégrale de la Tranche 3.3 :
     - bogues, coutures multi-modules (`DataWorker` ⇄ `CommandBus` ⇄ `QueryBus` ⇄ `UniversalRenderer` ⇄ `appEntry.ts`), contrats/DAG (`0` octet runtime `src/contracts/`, aucun import de `views`/`briques`/`templates` dans `kernel`/`renderer`), Option `Z1` (`nativeZipCodec` actif par défaut dans `DataWorker`) ;
     - sécurité : XSS/`innerHTML`, `eval()`/`new Function()`, zéro `window.alert`/`confirm`/`open`, rejet mécanique `AI_HUMAN_CONFIRMATION_REQUIRED` sur `actorKind: 'ai'`, exclusion `vault_scope` sur `QueryBus` Cloud IA, zéro donnée personnelle dans le ring buffer `20` erreurs de `crashGuard.ts`, zéro clé API en clair ;
     - hygiène UI/CSS/`i18n` : zéro classe `.cami-*` orpheline, clés `t()` + `{{var}}`, zéro texte UI français en dur hors `t()`, `{ passive: false }` sur `touchmove`, zéro `🗑️`/`scale()` hors `#brand-logo`, ARIA/clavier, vocabulaire générique (« élément / sous-élément », « Carnet », « Calendriers »), libellé `.ics` + mention de confidentialité locale exacts en Modale 1 et Écran d'Accueil Option 1, absence de champ mot de passe au 1ᵉʳ lancement ;
     - tests négatifs obligatoires : annulation/rollback compensatoire `CommandBatch`, saisies vides/invalides, cycles ouvrir/fermer/rouvrir & bascules de Carnets + `unmount()` / `URL.revokeObjectURL` / `AbortSignal` ;
     - invariants applicables de `REGLES_CONCEPTION_DEV.md §6` : `structuredClone()`, courses `requestSeq` & anti-double-soumission, `Action ➔ Undo ➔ Redo` + plafonds `30`/`60`, `ComputeWorker` dormant à `0 Mo` au boot, `0` octet IA au boot, étanchéité `readOnly` (retrait DOM + rejet `CommandBus`), `LAST_ADMIN_PROTECTED`, 3 écrans OPFS sans RAM volatil, multi-onglets `shutdown_for_handoff`, plafonds `<= 600` l. et dérives specs/doc ;
     - anti-gel, anti-réentrance & timeouts (`REGLES_CONCEPTION_DEV.md §2, §3, §6` & `REGLES_EVOLUTIONS.md §2.10.1`) : présence `--test-timeout=15000` sur tous les scripts `test*` de `package.json`, `inspect.custom`/gardes `Proxy`/purge `cleanup()` dans `src/__tests__/helpers/`, zéro `assert.*Equal` sur objets DOM/circulaires, zéro boucle `controllerchange`/observateur/verrou imbriqué.
   • **Contrôle supplémentaire par exception — Conformité règles & décisions documentaires :** via les Tables des matières (`REGLES_EVOLUTIONS.md §1.1`), vérifier le respect effectif dans la Tranche 3.3 des règles normatives (`REGLES_PROJET`, `REGLES_EVOLUTIONS`, `REGLES_CONCEPTION_DEV`, `REGLES_UI`) et des décisions/arbitrages applicables (`Arbitrage n°29`, `Strategie`, `ANNEXE_1`/`2`/`3`, `Inventaire` 26 paramètres, `Inventaire_Chronologique`) ; ne consigner dans `Audit_Etat_Situation_Tranche_3_3.md` et ne corriger (après accord) que les seuls écarts détectés (`P0`/`P1`/`D`), ou 1 ligne de périmètre `✅ 0 écart` si tout est conforme.
   • Exécuter une **recette en navigateur réel** (desktop `1440×900` + mobile `390×844`, `0` erreur console) couvrant l'Écran d'Accueil Option 1, la création d'un Carnet, l'ajout/édition/`Undo`/`Redo` d'un élément, Modale 1 (`.ics` + mention confidentialité) et Modale 2 (diagnostic réel non figé).
   • INTERDICTION de modifier un fichier applicatif (`src/`, `index.html`, `public/`, tests, config) durant l'audit.

2. SAUVEGARDE RÉUTILISABLE EN CHAT VIERGE & SYNTHÈSE
   • Sauvegarder l'état des lieux complet dans `/regles-evolutions/Audit_Etat_Situation_Tranche_3_3.md` (en-tête daté + statut `EN ATTENTE D'ARBITRAGE`, `## Table des matières` enrichie obligatoire pour `architectureGuard.test.ts`, résultats des contrôles et bilan par prompt `1..11`, constats classés `P0.x`/`P1.x`/`P2.x`/`D.x` avec risque et piste corrective, protocole + bloc de message prêt à copier pour reprise en chat vierge).
   • Afficher dans la réponse un résumé clair et structuré de cet état des lieux, plus un message de commit GitHub prêt à copier pour sécuriser le fichier d'audit.

3. PROPOSITIONS DE CORRECTIONS ET D'AMÉLIORATIONS
   • Lister par priorité (`P0`, `P1`, `P2`, `D`) les corrections/améliorations envisagées, regroupées en options claires :
     - Option A (complète : `P0 + P1 + P2 + D`),
     - Option B (critique : `P0` + tests majeurs),
     - Option C (à la carte par IDs),
     - Option D (différé en chat vierge).
   • Signaler tout choix technique éventuel à arbitrer.

4. ARBITRAGE ET VALIDATION (PORTE D'ARRÊT OBLIGATOIRE)
   • Soumettre ces propositions à ma décision et STOPPER ICI : attendre mon accord explicite sur le périmètre retenu avant toute modification de code.

5. IMPLÉMENTATION DIRECTE APRÈS VALIDATION
   • Dès mon accord explicite (dans ce chat ou lors de la reprise en chat vierge), implémenter directement le code correctif et amélioratif validé (en passes chirurgicales courtes si `> 3` fichiers avec suivi `/REPRISE_TRAVAIL.md` si multi-passes, DAG et plafonds `<= 600` l. respectés) + tests unitaires `P0`/`P1`.
   • Exécuter dans l'ordre : `npm run lint`, `npm test`, `npm run check-version`, `npm run build` (plus recette navigateur réelle desktop + mobile si UI/câblage touché).
   • Passer `/regles-evolutions/Audit_Etat_Situation_Tranche_3_3.md` à `✅ APPLIQUÉ`, resynchroniser `/ARCHITECTURE_MAP.md` et `/REPRISE_TRAVAIL.md` (`INACTIF`), et livrer le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub (sans incrémenter `APP_VERSION` sauf demande explicite).
````

---

## Prompt 13 : Audit Global Transversal, Sauvegarde de l'État des Lieux & Assainissement de Fin d'Étape 3 (`Prompt N+2`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : Audit Global Transversal de toute l'Étape 3 (Tranches 3.1 + 3.2 + 3.3 — Mère Déclarative complète)
VERSIONNAGE : Ne pas incrémenter APP_VERSION sauf demande explicite (conserver v2.0.0.0)

OBJECTIF
La Tranche 3.3 clôture l'intégralité de l'**Étape 3 — Construction de la Mère Déclarative** (`Tranche 3.1` Stockage & Contrats + `Tranche 3.2` Thème, `i18n` & UI-Kit + `Tranche 3.3` Micro-Noyau, `ComputeWorker`, `UniversalRenderer` & 9ᵉ Prise Jour 1). Avant d'ouvrir l'Étape 4 (`Carnet #1`, `DeltaSync`, Migration v1), réalise un **audit global transversal complet** sur l'ensemble du dépôt et du build réel `dist/`, sauvegarde l'état des lieux de façon réutilisable dans un futur chat vierge, soumets tes propositions d'assainissement à mon arbitrage, attends mon accord explicite, puis implémente directement les corrections validées et prépare la clôture documentaire complète de l'Étape 3.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/REGLES_EVOLUTIONS.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` et `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md`.
▸ Lire les résumés d'audit des tranches précédentes : `/regles-evolutions/Audit_Etat_Situation_Tranche_3_2.md` et `/regles-evolutions/Audit_Etat_Situation_Tranche_3_3.md`, ainsi que la tête du Fichier Maître (`/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md` §1) et `/regles-evolutions/ANNEXE_3_FEUILLE_DE_ROUTE_JALONS.md`.
▸ Inspecter transversalement l'ensemble des 6 compartiments actifs de `src/`, `public/`, `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.worker.json`, `package.json`, `.gitignore` et les artefacts compilés de `dist/` + `dist_pret_a_heberger/`.

DÉROULEMENT STRICT EN 5 ÉTAPES OBLIGATOIRES
1. AUDIT GLOBAL TRANSVERSAL (LECTURE SEULE DU CODE APPLICATIF)
   • Exécuter dans cet ordre exact : `npm run lint`, `npm test`, `npm run check-version`, `npm run build`.
   • Vérifier les coutures et parcours bout-en-bout **entre les 3 Tranches (`3.1 ⇄ 3.2 ⇄ 3.3`)** :
     - Démarrage à froid ➔ micro-cache anti-flash ➔ sonde OPFS / leader multi-onglets ➔ `DataWorker` (`SQLite-Wasm + OPFS` + `PRAGMA quick_check`) ➔ resync `DataDictionary` & préférences ➔ Écran d'Accueil Option 1 ➔ sauvegarde profil ➔ création Carnet ➔ CRUD éléments + `Undo/Redo` + `CommandBatch` ➔ Modales 1–4 ➔ sauvegarde/restauration `.zip` double couche (`JSONL` + `CSV` humains + `Dictionnaire`) via `nativeZipCodec` ➔ diagnostic anonymisé.
   • Auditer systématiquement les **8 familles d'invariants préventifs (`REGLES_CONCEPTION_DEV.md §6`)** sur toute la base de code :
     1. Sérialisation réelle `structuredClone()` des Workers (`DataWorker` & `ComputeWorker`) et *Unknown-Field Pass-Through* ;
     2. Courses asynchrones (`requestSeq`), anti-double-soumission `CommandBus` et idempotence ;
     3. Intégrité `Action ➔ Undo ➔ Redo` sur `records`, `links`, `FTS5`, `sync_journal` et arbre WBS ;
     4. Exactitude entière aux centimes `INTEGER` (`rollup_evaluate` `sum_cents`, `formatCurrencyCents`) et socle prêt pour les pièges DST / dates de l'Étape 4 ;
     5. Charge, fuites mémoire (`unmount()`, `Blob URL` révoquées, `AbortSignal`) et **budget du bundle principal `dist/`** (poids du Micro-Noyau au boot, `ComputeWorker` dormant à `0 Mo` au repos, `0` octet de code IA au boot, zéro import horizontal, zéro dépendance superflue) ;
     6. **Conformité production hors-ligne de `dist/` et `dist/sw.js`** : `base: './'`, zéro chemin absolu `/...`, zéro `COOP/COEP` / `SharedArrayBuffer`, précache complet de `dist/sw.js` (tous les chunks JS/CSS, `.wasm`, `docs/mode-d-emploi.html`, icônes manifeste), absence de `skipWaiting()` automatique dans `install` ;
     7. Étanchéité permissions & secrets : verrou double `readOnly` (DOM + `CommandBus`), isolation `visibility: 'private'` même entre admins, `LAST_ADMIN_PROTECTED`, non-fuite `vault_scope` dans CSV/JSON/diagnostics/`target_label_snapshot`/`QueryBus` Cloud IA, rejet mécanique `AI_HUMAN_CONFIRMATION_REQUIRED` ;
     8. Migrations SQLite incrémentales (copie pré-migration OPFS + `PRAGMA quick_check`), bascule multi-onglets `opfs-sahpool` (`shutdown_for_handoff`), et conformité `architectureGuard.test.ts` (plafonds `<= 600` l., XSS, CSS `.cami-*`, `i18n`, vocabulaire, `touchmove`, GitHub `< 10 Mo` & `.gitignore`) ;
     9. Résilience anti-cycle, anti-deadlock & anti-gel transversal (`REGLES_CONCEPTION_DEV.md §2, §3 & §6`) : garde `visited` + plafond d'itérations sur tout parcours WBS/graphe, `timeoutMs` + `AbortSignal` sur RPC Workers, `ROLLBACK` transactionnel garanti, absence de réentrance `navigator.locks`/`controllerchange`/observateurs/écho onglets, isolation complète des tests (`try ... finally` + purge `rAF`/timers/globaux), `inspect.custom` sur helpers et `--test-timeout=15000` dans `package.json`.
   • **RECETTE EN NAVIGATEUR RÉEL SUR `dist/` (OBLIGATOIRE POUR `Prompt N+2`) :**
     - Servir le vrai build de production `dist/` (via `vite preview` / serveur statique local) et vérifier dans Chromium headless / Playwright (**`0` erreur console** et **`0` requête réseau externe**) les 4 configurations obligatoires :
       1. **Desktop (`1440×900`)** : boot complet, First-Run Option 1, création Carnet, CRUD + `Ctrl+Z`/`Ctrl+Y`, Modales 1–4, export `.zip` ;
       2. **Mobile (`390×844`)** : zéro débordement horizontal, en-tête Option M1, tiroir `☰`, First-Run Option 1, Modales 1–4 ;
       3. **Mode hors-ligne simulé (`offline: true` après 1ʳᵉ visite et activation SW)** : rechargement complet 100 % fonctionnel depuis le cache `dist/sw.js` + ouverture `./docs/mode-d-emploi.html` hors-ligne ;
       4. **Émulation `@media print` A4** : vérification du masquage propre de l'interface système (en-tête, tiroir, bandeaux, toasts) et lisibilité du contenu imprimable.
   • Vérifier la cohérence globale de la documentation avant ouverture de l'Étape 4 (`/ARCHITECTURE_MAP.md`, `/REPRISE_TRAVAIL.md`, `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md` §1, `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md`, `/regles-evolutions/Resume_Suivi_Global_Projet.md`, `/regles-evolutions/Inventaire_Chronologique_Points_A_Definir_Ou_Modifier.md`) ainsi que `/REGLE_SYSTEME_AI_STUDIO.md` (`REGLES_PROJET.md §2.0` — clôture de jalon complet : proposer uniquement si une mise à jour est nécessaire, sans éditer sans accord).
   • **Contrôle supplémentaire par exception — Conformité intégrale règles & décisions de l'Étape 3 :** via les Tables des matières (`REGLES_EVOLUTIONS.md §1.1`) et le Bloc Exécutif `§1`, vérifier qu'aucune règle normative ni décision/arbitrage documentaire acté de l'Étape 3 (`Tranches 3.1 + 3.2 + 3.3`) n'est omis ou contredit dans le code ; n'inscrire dans `Audit_Etat_Situation_Etape_3.md` et ne corriger (après accord) que les seuls écarts constatés (`P0`/`P1`/`D`), ou 1 ligne de périmètre `✅ 0 écart` si tout est conforme.
   • INTERDICTION de modifier un fichier applicatif (`src/`, `index.html`, `public/`, tests, config) ni un fichier de règles durant l'audit.

2. SAUVEGARDE RÉUTILISABLE EN CHAT VIERGE & SYNTHÈSE
   • Sauvegarder l'état des lieux global dans `/regles-evolutions/Audit_Etat_Situation_Etape_3.md` (en-tête daté + statut `EN ATTENTE D'ARBITRAGE`, `## Table des matières` enrichie obligatoire, synthèse des 3 Tranches `3.1 / 3.2 / 3.3`, matrice des 8 familles d'invariants §6, résultats de la recette `dist/` sur les 4 modes, constats classés `P0.x`/`P1.x`/`P2.x`/`D.x`, protocole + bloc de message prêt à copier pour reprise en chat vierge).
   • Afficher dans la réponse un résumé clair et structuré de cet état des lieux global, plus un message de commit GitHub prêt à copier pour sécuriser le fichier d'audit.

3. PROPOSITIONS DE CORRECTIONS, D'ASSAINISSEMENT & DE CLÔTURE D'ÉTAPE 3
   • Lister par priorité (`P0`, `P1`, `P2`, `D`) les corrections/améliorations envisagées, regroupées en options claires :
     - Option A (complète : `P0 + P1 + P2 + D` + mise à jour documentaire de clôture d'Étape 3),
     - Option B (critique : `P0` + tests majeurs + clôture documentaire),
     - Option C (à la carte par IDs),
     - Option D (différé en chat vierge).
   • Signaler tout choix technique à arbitrer ou toute proposition d'évolution de `/REGLE_SYSTEME_AI_STUDIO.md` si détectée.

4. ARBITRAGE ET VALIDATION (PORTE D'ARRÊT OBLIGATOIRE)
   • Soumettre ces propositions à ma décision et STOPPER ICI : attendre mon accord explicite sur le périmètre retenu avant toute modification de code ou de documentation de clôture.

5. IMPLÉMENTATION DIRECTE APRÈS VALIDATION & CLÔTURE D'ÉTAPE 3
   • Dès mon accord explicite (dans ce chat ou lors de la reprise en chat vierge), implémenter directement le code correctif et amélioratif validé (en passes chirurgicales courtes si `> 3` fichiers avec suivi `/REPRISE_TRAVAIL.md` si multi-passes, DAG et plafonds `<= 600` l. respectés) + tests unitaires `P0`/`P1`.
   • Exécuter dans l'ordre : `npm run lint`, `npm test`, `npm run check-version`, `npm run build` et re-valider sur `dist/` (desktop + mobile + hors-ligne + `@media print` si UI/build/SW touché).
   • Passer `/regles-evolutions/Audit_Etat_Situation_Etape_3.md` à `✅ APPLIQUÉ`, synchroniser les documents de suivi de clôture d'Étape 3 (`/ARCHITECTURE_MAP.md`, `/REPRISE_TRAVAIL.md` à `INACTIF`, Bloc Exécutif `§1`, `Strategie`, `Resume_Suivi_Global_Projet.md`, `Inventaire_Chronologique_Points_A_Definir_Ou_Modifier.md`), et livrer le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub (sans incrémenter `APP_VERSION` sauf demande explicite).
````
