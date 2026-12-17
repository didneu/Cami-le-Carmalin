# Nouveaux Prompts — Étape 3 · Tranche 3.1 (Alignements initiaux, Contrats `0` octet & Socle de Données Sûr)

> **Cadre officiel (`Option 1` & `Option permanente 10A` — `17/12/2026`) :**
> - **Phases `6` & `7` :** `🔒 VALIDÉES ET VERROUILLÉES` pour la Tranche `3.1` (`Node.js v22.24.0` + `node:sqlite` OK ; paquet `@sqlite.org/sqlite-wasm` installé au Prompt `8`).
> - **Phase `8` :** 13 micro-prompts autonomes (`1` seul compartiment DAG et `1` à `3` fichiers applicatifs max par prompt), zéro incrément automatique de `APP_VERSION` (`v2.0.0.0` conservée).
> - **Planning d'exécution prudent Free Tier :** [`/regles-evolutions/Planning_Execution_Prompts_FreeTier.md`](./regles-evolutions/Planning_Execution_Prompts_FreeTier.md).
> - **Règle d'envoi :** envoyer **un seul prompt à la fois**, vérifier que les contrôles passent (`npm run lint` en premier, puis `npm run test:guard` et le test ciblé), et effectuer un **commit / push GitHub** après chaque prompt validé.

---

## Prompt 1 : Lot 3.1.1 (Étape 1/2) — Alignements initiaux coquille & garde-fou mécanique `[Flash]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Mode Défaut)
COMPARTIMENT DAG : Configuration coquille & Garde-fou mécanique (2 fichiers max)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Appliquer les alignements techniques initiaux pré-Étape 3 dans `index.html` et `src/__tests__/architectureGuard.test.ts` sans créer encore aucun autre fichier applicatif.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `index.html` (32 lignes) et `src/__tests__/architectureGuard.test.ts` (lignes 120 à 215 et 400 à 505).

MODIFICATIONS CHIRURGICALES EXACTES (2 FICHIERS)
1. `index.html` (ligne 3) :
   • Remplacer `<html lang="fr" data-theme="sombre">` par `<html lang="fr" data-theme="dark">` afin de s'aligner sur les 4 identifiants canoniques de thèmes (`dark`, `light`, `forest`, `leger` — `REGLES_UI.md §2.1`).
   • Ne toucher aucune autre ligne (`index.html` doit rester strictement `< 150` lignes).

2. `src/__tests__/architectureGuard.test.ts` :
   • Dans `analyzeImportGraph()` (lignes 150–152), remplacer la règle actuelle sur `fromLayer === 'data-engine'` par la règle DAG à sens unique validée (`REGLES_CONCEPTION_DEV.md §2`) :
     - `src/data-engine/` peut importer `src/contracts/`, `src/data-engine/`, et UNIQUEMENT les 3 micro-utilitaires purs sans DOM de `src/compute/` :
       `src/compute/uuidv7.ts`, `src/compute/hlc.ts`, `src/compute/rankKey.ts`.
     - Tout autre import de `src/data-engine/` vers `src/compute/` (ex. `src/compute/zipEngine.ts`, `src/compute/recurrenceEngine.ts`) doit continuer à déclencher une violation explicite.
     - `src/compute/` demeure 100 % aveugle à `src/data-engine/` (sens strictement unidirectionnel, zéro cycle).
   • Dans le contrôle des Tables des matières de `/regles-evolutions/` (lignes 404–414), exempter également les noms exacts `Nouveaux_Prompts.md` et `Planning_Execution_Prompts_FreeTier.md` (en plus de `*-Nouveaux_Prompts.md` et `*-Planning_Execution_Prompts_FreeTier.md`), conformément à `/REGLES_PROJET.md §1.2` et `REGLES_EVOLUTIONS.md §1.3`.
   • Dans les auto-tests synthétiques (lignes 454–500), ajouter 3 assertions concrètes prouvant que :
     1) `src/data-engine/store.ts` -> `../compute/uuidv7.ts` (ainsi que `hlc.ts` et `rankKey.ts`) est AUTORISÉ (`0` violation) ;
     2) `src/data-engine/store.ts` -> `../compute/zipEngine.ts` (ou autre module métier compute) est BLOQUÉ ;
     3) `src/compute/hlc.ts` -> `../data-engine/store.ts` est BLOQUÉ.

CAS LIMITES À VÉRIFIER
• Préserver intactes toutes les autres vérifications du garde-fou (plafonds, couleurs hors `src/theme/`, `localStorage`, `eval()`, dépendances bannies, SAF, versionnage).
• Conserver `src/__tests__/architectureGuard.test.ts` strictement `< 1 500` lignes.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm test`

CHECKLIST D'ACCEPTATION
- [ ] `index.html` porte `data-theme="dark"` et reste `< 150` lignes.
- [ ] L'exception DAG unidirectionnelle `data-engine -> compute/{uuidv7,hlc,rankKey}` est active et couverte par ses 3 auto-tests synthétiques.
- [ ] `Planning_Execution_Prompts_FreeTier.md` est proprement exempté du contrôle TOC.
- [ ] `npm run lint`, `npm run test:guard` et `npm test` passent à 100 %, `APP_VERSION` inchangée (`v2.0.0.0`).
- [ ] Fournir en fin de réponse le compte-rendu normé (`/REGLES_PROJET.md §4`) et un message de commit prêt à copier-coller.
````

---

## Prompt 2 : Lot 3.1.1 (Étape 2/2) — Typage TypeScript strict (`tsconfig.json` + `tsconfig.worker.json`) `[Flash]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Mode Défaut)
COMPARTIMENT DAG : Configuration compilateur TypeScript & scripts (3 fichiers max)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Activer le mode TypeScript strict (`"strict": true`) sur le code principal, créer la configuration dédiée aux Web Workers (`tsconfig.worker.json`) et raccorder la double vérification dans `npm run lint` (`ANNEXE_2 §12.8`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `tsconfig.json` et `package.json`.

MODIFICATIONS CHIRURGICALES EXACTES (3 FICHIERS)
1. `tsconfig.json` :
   • Activer `"strict": true` dans `compilerOptions`.
   • Ajouter `"src/**/*.worker.ts"` dans `"exclude"` (en conservant `"dist"`, `"dist_pret_a_heberger"`, `"reference_historique_v1"`) afin que les Web Workers soient vérifiés avec leur propre `lib: ["ES2022", "WebWorker"]` sans conflit DOM (`window`/`document`).
2. `tsconfig.worker.json` *(nouveau fichier à la racine)* :
   • Configurer `compilerOptions` avec `"target": "ES2022"`, `"module": "ESNext"`, `"moduleResolution": "bundler"`, `"strict": true`, `"lib": ["ES2022", "WebWorker"]`, `"skipLibCheck": true`, `"isolatedModules": true`, `"moduleDetection": "force"`, `"allowImportingTsExtensions": true`, `"resolveJsonModule": true`, `"noEmit": true`, `"paths": { "@/*": ["./*"] }`.
   • Inclure `"src/**/*.worker.ts"`, `"src/contracts/**/*.ts"`, `"src/compute/**/*.ts"`, `"src/data-engine/**/*.ts"` et exclure `"dist"`, `"dist_pret_a_heberger"`, `"reference_historique_v1"`, `"src/__tests__/**"`.
   • Cas limite crucial : tant qu'aucun fichier `src/**/*.worker.ts` ni `src/contracts/` n'existe encore aujourd'hui, vérifier que `tsc -p tsconfig.worker.json --noEmit` passe proprement SANS erreur TS18003 (« No inputs were found ») en incluant au besoin un garde-fou propre ou en vérifiant son comportement réel avec `npm run lint` (si TS18003 se déclenche quand aucun fichier ne correspond à `include`, inclure aussi `"src/appEntry.ts"` temporairement ou utiliser `"files": []` ? NON — mieux : vérifier directement en exécutant `npm run lint` ; si TS18003 survient sur dossier vide, ajuster proprement `tsconfig.worker.json` pour qu'il passe sur un arbre vide puis couvre automatiquement les futurs `src/contracts/`, `src/compute/`, `src/data-engine/` et `*.worker.ts`).
3. `package.json` *(modification chirurgicale avec `replace_file_content`, jamais `write_to_file`)* :
   • Mettre à jour uniquement le script `"lint"` :
     `"lint": "tsc --noEmit && tsc -p tsconfig.worker.json --noEmit"`
   • Ne modifier aucune dépendance ni `version`.

CAS LIMITES À VÉRIFIER
• Si l'activation de `"strict": true` révèle une erreur de typage mineure dans `src/appEntry.ts`, `vite.config.ts`, `scripts/syncVersion.ts` ou `src/__tests__/*.test.ts`, la corriger chirurgicalement sans altérer aucun comportement.
• Vérifier que `reference_historique_v1/` reste 100 % exclu des deux `tsconfig`.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm test`

CHECKLIST D'ACCEPTATION
- [ ] `tsconfig.json` a `"strict": true` et exclut `src/**/*.worker.ts` et `reference_historique_v1`.
- [ ] `tsconfig.worker.json` cible `["ES2022", "WebWorker"]` en mode strict et passe sans erreur TS18003.
- [ ] `npm run lint` vérifie les deux configurations TypeScript.
- [ ] `npm run test:guard` et `npm test` passent à 100 %, `APP_VERSION` inchangée (`v2.0.0.0`).
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 3 : Lot 3.1.2 — Contrats TypeScript purs `0` octet runtime (Partie 1/2 : `core`, `store`, `extensibility`) `[Neon]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — fondations de contrats critiques)
COMPARTIMENT DAG : `src/contracts/` uniquement (3 fichiers, 0 octet runtime)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Créer la première moitié du compartiment `src/contracts/` : types et interfaces TypeScript pures uniquement (`export type` et `export interface` exclusivement — INTERDICTION ABSOLUE de tout `enum`, constante runtime, classe ou fonction afin de garantir `0` octet en production), alignée au millimètre sur `ANNEXE_2 §10 & §12.1–§12.2` et `REGLES_CONCEPTION_DEV.md §2–§4`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` lignes 333 à 515 (`§12.1` & `§12.2`) et lignes 267 à 315 (`§10`).

FICHIERS À CRÉER (3 FICHIERS, CHACUN `150–400` LIGNES, PLAFOND DUR `<= 600` L.)
1. `src/contracts/core.ts` :
   • `UUIDv7`, `HlcTimestamp`, `SchemaVersion`, `IsoLocalDateTime`, `IsoDateOnly`, `IanaTimeZone`.
   • `TimeMode` (`'none' | 'date_only' | 'floating' | 'zoned'`).
   • `SystemStatusCode` (les 8 statuts système verrouillés exacts : `'active' | 'nouveau' | 'en_attente' | 'bloque' | 'reporte' | 'termine' | 'archivable' | 'supprime'`).
   • `PriorityCode` (`'normale' | 'important' | 'urgent' | 'critique' | 'super'`).
   • `RecurrenceEndRule` (`{ kind: 'none' } | { kind: 'date'; untilLocal: IsoDateOnly } | { kind: 'duration'; amount: number; unit: 'day' | 'week' | 'month' | 'year' } | { kind: 'count'; maxOccurrences: number }`).
   • `RecurrenceIdempotencyKey` (`seriesId: UUIDv7`, `originDate: IsoDateOnly`, `occIdx: number`, plus format canonique sérialisé `string`).
   • `ReminderRule` (`id: UUIDv7`, `kind: 'relative' | 'fixed'`, `unit?: 'minute' | 'hour' | 'day' | 'week' | 'month'`, `value?: number`, `anchor?: 'start' | 'due'`, `fixedAtLocal?: IsoLocalDateTime`, `label?: string`).
   • `ThemeId` (`'dark' | 'light' | 'forest' | 'leger'`), `DensityId` (`'compact' | 'normal' | 'comfort'`).
   • `SupportedLocale` (`'fr' | 'en' | 'nl' | 'de' | 'es' | 'it'`).
   • `ButtonLabelMode` (`'icon_text' | 'icon_only' | 'text_only'`).
   • `CalendarHeightMode` (`'adaptive_week' | 'weighted_month' | 'fixed'`).
   • `CarnetToneId` (`'1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | '11' | '12'`).
   • `MediaKind` (`'image' | 'audio' | 'video' | 'document'`), `MediaStorageState` (`'local_only' | 'synced' | 'remote_stub' | 'archived_cold' | 'orphan_pending_gc'`).
   • `SettingsScopeId` (`'global' | 'device' | 'carnet' | 'shared'`).
   • `UserRole` (`'admin' | 'standard'`), `AppMode` (`'simple' | 'expert'`).
   • `CarnetVisibility` (`'private' | 'shared' | 'public'`), `CarnetAccessLevel` (`'none' | 'read' | 'write'`).
   • `HeaderSecurityState` (`'unsecured' | 'locked_unencrypted' | 'carnet_encrypted' | 'all_encrypted'`).
   • `ProgressPresentationMode` (`'thin_bar' | 'panel'`).
   • `JsonValue`, `JsonObject`, `UnknownFieldsBag` (pour « Unknown-Field Pass-Through »).

2. `src/contracts/store.ts` *(importe uniquement `import type` depuis `./core.ts`)* :
   • `CanonicalRecord` (exactement aligné sur le DDL `records` : `id`, `ownerCarnetId: UUIDv7 | null`, `parentId: UUIDv7 | null`, `kind: 'element' | 'person_physical' | 'person_legal' | 'shared_resource' | \`tbl_${string}\``, `rankKey`, `title`, `timeMode`, `startLocal`, `endLocal`, `startTz`, `endTz`, `startUtcMs`, `endUtcMs`, `dueLocal`, `dueUtcMs`, `reminders: ReminderRule[]`, `statusCode: SystemStatusCode`, `priorityCode: PriorityCode`, `facets: Record<string, JsonObject>`, `fieldHlc: Record<string, HlcTimestamp>`, `vaultScope: string | null`, `encryptedPayload: VaultEnvelope | null`, `schemaVersion`, `createdBy: UUIDv7 | null`, `updatedBy: UUIDv7 | null`, `createdAtMs`, `updatedAtMs`, `hlcUpdated`, `archivedAtMs`, `archivePackId`, `sealedHash`, `recurrenceOriginKey`, `trashedAtMs`, `deletedAt`, plus champ optionnel `unknownFields?: UnknownFieldsBag`).
   • `CanonicalLink` (`id`, `scopeCarnetId: UUIDv7 | null`, `sourceId`, `targetId`, `relationType`, `meta: LinkMeta`, `schemaVersion`, `hlcUpdated`, `deletedAt`), avec `LinkMeta` incluant `targetLabelSnapshot?: string` (strictement absent si cible `vault_scope`), `roles?: string[]`, attributs optionnels de relation multitable (`JsonObject`).
   • `SpaceKind` (`'carnet' | 'meta_carnet' | 'user_profile' | 'user_blueprint' | 'user_module' | 'shared_catalog' | 'app_global_preferences'`).
   • `CanonicalSpace` (`id`, `kind: SpaceKind`, `name`, `templateId: string | null`, `payload: JsonObject`, `fieldHlc: Record<string, HlcTimestamp>`, `schemaVersion`, `hlcUpdated`, `deletedAt`).
   • `MetaCarnetConfig` (`sourceCarnetIds: UUIDv7[]`, `defaultViewId?: string`, `toneOverrides?: Record<UUIDv7, CarnetToneId>`, `hideUndatedPanel?: boolean`).
   • `ResourceAssignment` (`resourceId: UUIDv7`, `requiredQty: number`, `assignedLinks: Array<{ linkId: UUIDv7; targetRecordId: UUIDv7; qty: number }>`).
   • `SyncEntityTable` (`'records' | 'links' | 'spaces' | 'media_blobs'`), `SyncOpKind` (`'upsert_fields' | 'delete_tombstone' | 'purge_brique_facet'`), `SyncJournalEntry` (`opId`, `hlc`, `deviceId`, `actorUserId: UUIDv7 | null`, `entityTable`, `entityId`, `opKind`, `patch: JsonObject`, `schemaVersion`, `pushedMask`).
   • `MediaBlobMeta` (toutes les colonnes de `media_blobs` dont `mediaKind`, `durationMs`, `thumbnailBlobId`, `storageState`, `archiveRef`).
   • `DerivedFieldValue` (`ownerCarnetId`, `fieldKey`, `recordId`, `valNum`, `valInt`, `valText`, `valDate`).
   • `DeviceZoomPrefs` (`dataScalePct: number`, `uiScalePct: number`, `pinchEnabled: boolean`).
   • `CalendarMonthDevicePrefs` (`heightMode: CalendarHeightMode`, `maxItemsPerCell?: number`, `zoomPct?: number`).
   • `LocalDeviceSettings` (`deviceId`, `activeUserId`, `density`, `zoomPrefs`, `buttonLabelMode`, `showUnsecuredBadge`, `calendarMonthPrefs`, `devMode`, `devTierSim`, `trashSnoozeUntilMs`, `sensorConsents`).
   • `DuplicateClassification` (`'exact' | 'valid_distinct' | 'suspect'`), `DismissedDuplicatePair` (`recordIdA: UUIDv7`, `recordIdB: UUIDv7`, `dismissedAtMs: number`).
   • Facettes transversales : `PhysicalPersonFacet`, `LegalEntityFacet`, `SharedResourceFacet`, `AffiliationMeta`, `UserRelationItem`.
   • Sécurité & coffre : `VaultEnvelope` (`alg: 'AES-GCM-256'`, `iv: string`, `ct: string`, `keyId: string`), `VaultKeyRing` (`keyId`, `pbkdf2Iterations`, `pinEnvelope`, `recoveryEnvelope`, `adminRecoveryEnvelope?`, `pinHint?`), `AppLockConfig` (`enabled`, `mode: 'access_only' | 'global_vault'`, `autoLockIdleMinutes`, `backgroundGraceSeconds`, `biometricsEnabled?`, `adminEscrowEnabled`), `AdminRecoveryEnvelope`, `PendingResetEnvelope` (`id`, `targetUserId`, `createdAtMs`, `expiresAtMs`, `revokedAtMs`, `encryptedDek`, `issuedByAdminId`).
   • Exports & cycles : `TextExportConfig`, `TrashPolicyConfig`, `ArchiveBatchMeta`, `ArchivePolicyConfig`.
   • `ZipInputEntry`, `ZipExtractedEntry`, `ZipCodecContract` (`createZip(entries: readonly ZipInputEntry[]): Promise<Uint8Array>`, `extractZip(bytes: Uint8Array): Promise<ZipExtractedEntry[]>`) — contrat pur permettant l'inversion de dépendance entre `src/data-engine/` et `src/compute/zipEngine.ts` sans violer le DAG.

3. `src/contracts/extensibility.ts` *(importe uniquement `import type` depuis `./core.ts` et `./store.ts`)* :
   • Micro-prises Multitables (`Arbitrage n°28`) :
     - `RelationCardinality` (`'1-1' | '1-N' | 'N-N'`), `RelationFieldConfig` (`targetTableId: UUIDv7`, `cardinality: RelationCardinality`, `inverseLabelKey?: string`, `strongDependency?: boolean`, `linkMetaFields?: FieldDefinition[]`).
     - `LookupFieldConfig` (`relationFieldId: UUIDv7`, `targetFieldId: UUIDv7`).
     - `RollupAggregation` (`'count' | 'sum' | 'sum_cents' | 'avg' | 'min' | 'max' | 'concat'`), `RollupFieldConfig` (`relationFieldId: UUIDv7`, `targetFieldId?: UUIDv7`, `aggregation: RollupAggregation`).
     - `CarnetTableDefinition` (`tableId: UUIDv7`, `labelKey?: string`, `customLabel?: string`, `iconId?: string`, `isPrimary?: boolean`, `fields: FieldDefinition[]`, `defaultViewId?: string`).
   • Prises Jour 1 (1 à 6 + 8 + `DataDictionary`) :
     - `FieldType` (palette des 12+ types utiles : `'text' | 'long_text' | 'number' | 'money_cents' | 'date' | 'datetime' | 'boolean' | 'select' | 'multi_select' | 'media' | 'sensor_measure' | 'relation' | 'lookup' | 'rollup' | 'formula'`).
     - `FieldDefinition` (`fieldId: UUIDv7`, `tableId?: UUIDv7`, `type: FieldType`, `labelKey?: string`, `customLabel?: string`, `descriptionKey?: string`, `customDescription?: string`, `required?: boolean`, `options?`, `relationConfig?`, `lookupConfig?`, `rollupConfig?`, `formulaAst?`, `sensorKind?`, `briqueId?: string`, `order: number`).
     - `DataDictionaryEntry` (`carnetId: UUIDv7 | null`, `tableId?: UUIDv7 | null`, `fieldId: string`, `sourceKind: 'core' | 'brique' | 'custom' | 'user_module' | 'computed'`, `briqueId?: string`, `shortLabelKey?: string`, `shortLabelFallback?: string`, `descriptionKey?: string`, `descriptionFallback?: string`, `valueType: FieldType | 'status' | 'priority' | 'link'`).
     - `SavedViewConfig` (`viewId: UUIDv7`, `tableId?: UUIDv7`, `pluginId: string`, `name`, `filters`, `sorts`, `visibleFieldIds?`, `groupByFieldId?`).
     - `UserBlueprint` (`blueprintId: UUIDv7`, `name`, `categoryId?`, `iconId`, `toneId: CarnetToneId`, `timeMode: TimeMode`, `enabledModules: string[]`, `customFields: FieldDefinition[]`, `tables?: CarnetTableDefinition[]`, `savedViews?: SavedViewConfig[]`, `schemaVersion: SchemaVersion`).
     - `UserModuleDefinition` (`moduleId: \`u_${string}\``, `name`, `fields: FieldDefinition[]`, `schemaVersion: SchemaVersion`).
     - `FormulaAstNode` (union discriminée JSON pure 100 % déclarative : `'literal' | 'field_ref' | 'binary_op' | 'unary_op' | 'fn_call' | 'conditional'`, zéro chaîne de code exécutable).
     - `SensorKind` (`'camera_barcode' | 'microphone_audio' | 'geolocation' | 'pedometer' | 'nfc' | 'bluetooth_scale'`), `SensorCapabilityState`, `SensorAdapterContract`.
     - 8ᵉ prise Multi-Utilisateurs : `UserMenuPreferences` (`preset: 'epure' | 'complet' | 'personnalise'`, `pinnedActionIds: string[]`, `actionOrder: string[]`), `UserProfile` (`userId: UUIDv7`, `displayName`, `email?`, `icsOwnCalendarTarget?`, `icsPreferLocalOpen?`, `role: UserRole`, `locale: SupportedLocale`, `allowedAppMode: AppMode`, `defaultPublicCarnetAccess: CarnetAccessLevel`, `canCreatePrivateCarnet: boolean`, `canShareOwnCarnet: boolean`, `canCreatePublicCarnet: boolean`, `categoryOverrides?: Record<UUIDv7, string>`, `menuPrefs: UserMenuPreferences`, `appLockConfig?: AppLockConfig`, `pendingResetEnvelope?: PendingResetEnvelope | null`, `dismissedDuplicatePairs?: DismissedDuplicatePair[]`), `CarnetAccessRule` (`visibility: CarnetVisibility`, `ownerUserId: UUIDv7 | null`, `acl: Record<UUIDv7, CarnetAccessLevel>`), `UserContextContract`.

CAS LIMITES À GARANTIR
• Tous les champs temporels optionnels (`dueLocal`, `startUtcMs`, `archivedAtMs`, `trashedAtMs`, `deletedAt`) sont explicitement typés `| null` pour correspondre exactement aux lignes SQLite.
• Zéro couleur hex/rgba, zéro import hors `src/contracts/`, zéro valeur runtime (zéro `enum`, zéro `const`).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`

CHECKLIST D'ACCEPTATION
- [ ] Les 3 fichiers compilent sans erreur sous `tsconfig.json` (`strict: true`) ET `tsconfig.worker.json`.
- [ ] Zéro code exécutable (uniquement `export type` / `export interface` / `import type`).
- [ ] Chaque fichier reste `<= 600` lignes (cible `150–400` l.).
- [ ] `npm run lint` et `npm run test:guard` passent à 100 %, `APP_VERSION` inchangée.
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 4 : Lot 3.1.3 (Étape 1/2) — Contrats TypeScript purs (Partie 2a : `entitlements`, `plugins`, `commands`) `[Hydrogen]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (ou Neon si disponible)
COMPARTIMENT DAG : `src/contracts/` uniquement (3 fichiers, 0 octet runtime)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Créer la suite des contrats TypeScript purs dans `src/contracts/` : `entitlements.ts` (7ᵉ prise Jour 1), `plugins.ts` (`BriquePlugin`, `ViewPlugin`, `CarnetBlueprint`, `FieldRegistryContract`) et `commands.ts` (`CommandBusContract`, `Undo/Redo`, `ProgressBusContract`, `UiNotification` 4 niveaux dont `4B`, `PermanentBannerState`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `src/contracts/core.ts`, `src/contracts/store.ts`, `src/contracts/extensibility.ts` et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` lignes 496 à 515 (`§12.2`).

FICHIERS À CRÉER (3 FICHIERS, `export type` / `export interface` UNIQUEMENT, `<= 400` L. CHACUN)
1. `src/contracts/entitlements.ts` :
   • `LicenseTier` (`'gratuit' | 'plus' | 'complet' | 'expert'`).
   • `CapabilityId` (template literal typé ou union documentée : `'template:*'`, `'brique:*'`, `'feature:mode_expert'`, `'feature:multitable_studio'`, `'service:managed_sync'`, etc. — jamais de test direct sur un nom commercial d'étage dans le code métier).
   • `QuotaId` (`'max_carnets' | 'max_media_mb' | 'max_custom_fields'`).
   • `LicensePayload` (`licenseId`, `tier`, `capabilities: CapabilityId[]`, `quotas: Partial<Record<QuotaId, number>>`, `issuedAtMs`, `expiresAtMs: number | null`, `graceUntilMs: number | null`, `signatureB64`, `keyVersion`).
   • `EntitlementSnapshot` (`mode: 'dev_unrestricted' | 'trial' | 'licensed' | 'downgraded_readonly'`, `activeTier: LicenseTier`, `trialExpiresAtMs: number | null`, `inGracePeriod: boolean`, `capabilities: readonly CapabilityId[]`, `quotas: Partial<Record<QuotaId, number>>`).
   • `EntitlementGateContract` (`can(capability: CapabilityId): boolean`, `quota(id: QuotaId): number | null`, `getSnapshot(): EntitlementSnapshot`, `isCarnetReadOnlyByEntitlement(carnetTemplateId: string): boolean`).

2. `src/contracts/plugins.ts` :
   • `BriqueUsageReport` (`briqueId: string`, `affectedRecordsCount: number`, `labelsCount: number`, `summaryKey: string`).
   • `BriquePlugin` :
     - `readonly id: string`, `readonly labelKey: string`, `readonly descriptionKey: string`, `readonly iconId: string`;
     - `readonly alwaysActive?: boolean` *(vrai uniquement pour les 10 briques socles obligatoires hors Sélection de modules)*;
     - `readonly requiredCapability?: CapabilityId`;
     - `readonly isTransversalShared?: boolean` *(ex. `acteurs`, `ressources` : interdit la destruction des référentiels partagés lors de `purgeZeroTrace`)*;
     - `mount(ctx: BriqueMountContext): void | Promise<void>`;
     - `unmount(): void | Promise<void>`;
     - `detecterUsageDansDonnees(records: readonly CanonicalRecord[], space: CanonicalSpace): BriqueUsageReport | null`;
     - `preparerDestinationAvantTransfert(records: readonly CanonicalRecord[], targetSpace: CanonicalSpace): { nextSpacePatch: JsonObject; addedReferenceCount: number }`;
     - `purgeZeroTrace(carnetId: UUIDv7): Promise<void>`;
     - `getDataDictionaryEntries?(carnetId: UUIDv7): readonly DataDictionaryEntry[]`.
   • `BriqueMountContext`, `ViewMountContext`, `ViewPlugin` (`id`, `labelKey`, `iconId`, `supportsMultitable?: boolean`, `mount(ctx)`, `unmount()`).
   • `CarnetBlueprint` (manifeste JSON pur : `templateId`, `publicGroup: 'particuliers' | 'entreprises'`, `titleKey`, `descriptionKey`, `noticeHtmlId`, `iconId`, `defaultToneId`, `defaultTimeMode`, `defaultViewId`, `allowedViewIds`, `defaultEnabledModules`, `tables?: CarnetTableDefinition[]`, `requiredCapability?`, `schemaVersion`).
   • `CarnetInstanceConfig` (configuration stockée dans `spaces.payload_json` pour `kind = 'carnet'` : `categoryId`, `iconId`, `toneId`, `timeMode`, `defaultViewId`, `enabledModules`, `hideCompletedByDefault`, `hideArchivableByDefault`, `hideRecurrencesByDefault`, `customFields`, `tables?`, `savedViews`, `access: CarnetAccessRule`, `trashPolicy`, `archivePolicy`, `vaultKeyRing?`, `settings: JsonObject`).
   • `FieldRegistryContract` (`register`, `get`, `listAll`, `has`).

3. `src/contracts/commands.ts` :
   • `AppCommandKind` & `AppCommand` (union discriminée couvrant création/édition/suppression/restauration d'élément, transfert inter-Carnets, propagation WBS atomique, complétion/détachement d'occurrence récurrente avec `idempotencyKey`, modification de `spaces`, activation/purge `Option B` de brique, mise à jour de `links`, avec champ optionnel `idempotencyToken?: string` contre double-soumission et `targetCarnetId?: UUIDv7 | null` pour vérification Lecture seule + routage depuis Carnet combiné).
   • `CommandExecutionResult` (`ok: true`, `affectedIds`, `transactionId?` | `ok: false`, `code: 'READ_ONLY_CARNET' | 'LAST_ADMIN_PROTECTED' | 'LOCKED_VAULT' | 'ENTITLEMENT_RESTRICTED' | 'QUOTA_EXCEEDED' | 'CONFLICT' | 'VALIDATION_ERROR'`, `whyKey: string`, `howToUnblockKey: string`, `shortcutActionId?: string`).
   • `UndoableOperation`, `UndoableTransaction` (`transactionId`, `carnetId`, `labelKey`, `createdAtMs`, `expectedEntityHlcs: ReadonlyArray<{ entityId: UUIDv7; expectedHlc: HlcTimestamp }>`, `doOps`, `undoOps`).
   • `UndoHistorySnapshot` (`carnetId`, `canUndo`, `canRedo`, `undoCount`, `redoCount`, `lastLabelKey: string | null`).
   • `CommandBusContract` (`dispatch`, `undo`, `redo`, `getUndoSnapshot`, `invalidateForRemoteEntities`, `purgeForVaultScope`).
   • `UiNotificationLevel` (`'info' | 'undo' | 'blocked' | 'critical'`), `UiNotification` (`id`, `level`, `titleKey`, `whyKey?`, `howToUnblockKey?`, `params?`, `persistent: boolean`, `autoDismissMs?: number`, `actionLabelKey?: string`, `onActionId?: string`, `dedupeKey?: string`).
   • `PermanentBannerPriority` (`1 | 2 | 3`), `PermanentBannerState` (`kind: 'multi_tab_standby' | 'pwa_update_ready' | 'entitlement_readonly'`, `priority: PermanentBannerPriority`, `visible: boolean`, `deferredWhileModalOpen?: boolean`).
   • `ProgressPhaseMode` (`'indeterminate' | 'determinate'`), `ProgressEvent` (`operationId: string`, `source: 'data_worker' | 'compute_worker' | 'kernel'`, `presentation: ProgressPresentationMode`, `phaseMode: ProgressPhaseMode`, `labelKey: string`, `labelParams?: Record<string, string | number>`, `percent?: number`, `cancellable: boolean`, `done?: boolean`, `cancelled?: boolean`, `errorCode?: string`), `ProgressBusContract` (`start`, `emit`, `complete`, `cancel`, `subscribe`, `getActiveOperations`).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`

CHECKLIST D'ACCEPTATION
- [ ] Les 3 fichiers compilent sous `tsconfig.json` (`strict: true`) et `tsconfig.worker.json`.
- [ ] Zéro code exécutable (0 `enum`, 0 constante runtime).
- [ ] Aucun import hors `src/contracts/`.
- [ ] `npm run lint` et `npm run test:guard` passent à 100 %, `APP_VERSION` inchangée.
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 5 : Lot 3.1.3 (Étape 2/2) — Contrats Workers (`workers.ts`), barrel `index.ts` & Test `0` octet runtime `[Flash]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Mode Défaut)
COMPARTIMENT DAG : `src/contracts/` + test dédié (2 fichiers applicatifs + 1 test)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Finaliser le compartiment `src/contracts/` avec les contrats RPC des 2 Workers mutualisés (`workers.ts`), le barrel `index.ts` (`export type *` uniquement) et poser le test automatisé garantissant l'invariant « `src/contracts/` = `0` octet runtime ».

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `src/contracts/core.ts`, `src/contracts/store.ts`, `src/contracts/extensibility.ts`, `src/contracts/commands.ts` et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` lignes 496 à 595 (`§12.2`, `§12.4`, `§12.7`).

FICHIERS À CRÉER (3 FICHIERS)
1. `src/contracts/workers.ts` *(types purs uniquement)* :
   • `PaginatedRecordsQuery` (`ownerCarnetId`, `kind?`, `parentId?`, `includeArchived?: boolean`, `includeTrashed?: boolean`, `searchQuery?: string`, `statusFilter?: readonly SystemStatusCode[]`, `limit: number` *[plafond UI `30–80`]*, `offset: number`).
   • `PaginatedRecordsPage` (`items: CanonicalRecord[]`, `totalCount: number`, `hasMore: boolean`, `nextOffset: number | null`).
   • `DataDictionaryLabelMap` (`Record<string, { shortLabel: string; description: string }>` — transmis par RPC du noyau au `DataWorker` pour que le Worker reste 100 % aveugle à `src/i18n/`).
   • `DataWorkerRequest` & `DataWorkerResponse` (enveloppes RPC corrélées par `requestId: string` : `init`, `quick_check`, `query_records`, `upsert_record`, `upsert_space`, `upsert_link`, `delete_tombstone`, `purge_brique_facet`, `get_device_kv`, `set_device_kv`, `export_backup_zip`, `import_backup_zip`, `create_pre_migration_backup`, `restore_pre_migration_backup`, `get_diagnostic_report`, `sync_dictionary_labels`, `shutdown_for_handoff`, plus flux unidirectionnel `ProgressEvent` Workers ➔ UI).
   • `ComputeWorkerRequest` & `ComputeWorkerResponse` (enveloppes RPC corrélées par `requestId: string` : `deduplicate_analyze`, `zip_create`, `zip_extract`, `vault_encrypt`, `vault_decrypt`, `recurrence_expand`, `license_verify_ed25519`, `rollup_evaluate`, `formula_evaluate`, plus flux `ProgressEvent`).
   • `DeltaSyncTransportKind` (`'none' | 'local_folder' | 'google_drive' | 'android_saf' | 'onedrive' | 'php_server'`), `DeltaSyncStatus` (`transport`, `state: 'idle' | 'syncing' | 'offline_queued' | 'auth_expired' | 'error'`, `lastSuccessAtMs: number | null`, `pendingOpsCount: number`, `needsReconnectDrive?: boolean`, `lastErrorCode?: string`).
   • `OpfsBlockedCause` (`'insecure_context' | 'unsupported_browser' | 'storage_refused'`), `OpfsGuardState` (`status: 'ready' | 'standby_other_tab' | 'blocked'`, `blockedCause?: OpfsBlockedCause`, `isLeader: boolean`, `storagePersisted: boolean`).
   • `AnonymizedErrorLogEntry` (`atMs: number`, `code: string`, `source: 'window' | 'promise' | 'data_worker' | 'compute_worker' | 'rpc_timeout' | 'hlc_drift' | 'quota'`).
   • `AnonymizedDiagnosticReport` (liste blanche exacte `ANNEXE_2 §12.7` : `appVersion`, `dbSchemaVersion`, `platformOs`, `browserEngine`, `storageMode: 'opfs-sahpool' | 'opfs_blocked'`, `storagePersisted`, `quotaUsageBytes: { sqliteBytes: number; mediaBytes: number; trashAndOrphanBytes: number; browserQuotaBytes: number | null }`, `quickCheckStatus: 'ok' | 'corrupted' | 'unknown'`, `swState: 'active' | 'waiting' | 'unsupported' | 'unregistered'`, `syncTransportType: DeltaSyncTransportKind`, `counts: { carnets: number; records: number; links: number; mediaBlobs: number }`, `recentErrors: AnonymizedErrorLogEntry[]` *[max 20]* — strictement zéro titre, nom, email, ID de Carnet ni chemin disque).
   • `I18nContract` (`getLocale(): SupportedLocale`, `setLocale(locale: SupportedLocale): Promise<void>`, `t(key: string, params?: Record<string, string | number>): string`, `formatDate`, `formatNumber`, `formatCurrencyCents`).

2. `src/contracts/index.ts` :
   • Uniquement des `export type * from './...';` sur les 7 sous-modules (`core.ts`, `store.ts`, `extensibility.ts`, `entitlements.ts`, `plugins.ts`, `commands.ts`, `workers.ts`).

3. `src/__tests__/contractsZeroRuntime.test.ts` :
   • Test `node:test` qui scanne tous les fichiers `src/contracts/*.ts` et vérifie mécaniquement que :
     - les 8 fichiers attendus existent (`core`, `store`, `extensibility`, `entitlements`, `plugins`, `commands`, `workers`, `index`) ;
     - aucun fichier ne déclare d'`enum`, `class`, `function`, `const`, `let`, `var`, ni d'`import` sans `type` (garantie `0` octet runtime) ;
     - la compilation `esbuild` (déjà en `devDependencies`) de `src/contracts/index.ts` produit un bundle vide (`0` instruction exécutable).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `tsx --test src/__tests__/contractsZeroRuntime.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] Tous les contrats `ANNEXE_2 §12.2` (8 fichiers) sont complets et compilent en strict (main + worker).
- [ ] `contractsZeroRuntime.test.ts` prouve `0` octet runtime dans `src/contracts/`.
- [ ] `npm run lint` et `npm run test:guard` passent à 100 %, `APP_VERSION` inchangée.
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 6 : Lot 3.1.4 — Utilitaires purs sans DOM (`UUIDv7`, `HLC` anti-dérive `5 min`, `rank_key` base-62) `[Neon]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — algorithmes critiques identité/sync/ordre)
COMPARTIMENT DAG : `src/compute/` uniquement (3 fichiers applicatifs + 1 test + script `package.json`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter les 3 micro-utilitaires purs sans DOM autorisés en import unidirectionnel depuis `src/data-engine/` (`ANNEXE_2 §12.3 & §12.8`) : générateur `UUIDv7` RFC 9562 monotone, Horloge Logique Hybride `HLC` avec garde-fou anti-dérive `MAX_DRIFT_MS = 300 000 ms` (`5 min`), et indexation fractionnaire `rank_key` base-62 ASCII avec rééquilibrage local si `> 64` caractères.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `src/contracts/core.ts` et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` lignes 523 à 529 et 605 à 609.

FICHIERS À CRÉER / METTRE À JOUR
1. `src/compute/uuidv7.ts` *(pur, zéro DOM, zéro dépendance externe)* :
   • `generateUuidV7(nowMs?: number): UUIDv7` : strictement conforme RFC 9562 (48 bits timestamp ms big-endian, 4 bits version `0111`, 12 bits compteur monotone intra-milliseconde garanti strictement croissant même lors de 1 000 créations dans la même milliseconde — avec débordement propre sur `nowMs + 1` si `counter > 0xfff` —, 2 bits variant `10`, 62 bits aléatoires via `globalThis.crypto.getRandomValues()`).
   • `isValidUuidV7(value: string): value is UUIDv7` et `extractUuidV7TimestampMs(id: UUIDv7): number`.
   • `resetUuidV7StateForTest(): void` *(pour tests déterministes uniquement)*.

2. `src/compute/hlc.ts` *(pur, zéro DOM)* :
   • Constante `MAX_DRIFT_MS = 300_000` (`5` minutes).
   • Format lexicographique triable exact : `<epoch_ms_13digits_zero_padded>-<logical_counter_4hex_lowercase>-<device_id_short>` (ex. `0001734432000-0000-a1b2c3d4`).
   • `parseHlc(raw: string): ParsedHlc | null`, `formatHlc(parsed: ParsedHlc): HlcTimestamp`, `compareHlc(a: HlcTimestamp, b: HlcTimestamp): -1 | 0 | 1`.
   • `createHlcClock(deviceId: string, nowProvider?: () => number)` exposant :
     - `tick(): HlcTimestamp` (strictement monotone même si l'horloge système recule) ;
     - `receive(remoteHlc: HlcTimestamp): { nextHlc: HlcTimestamp; driftDetected: boolean; driftMs: number; errorCode?: 'HLC_DRIFT_DETECTED' }` : si `remote.physicalMs > localNow + MAX_DRIFT_MS`, **plafonner** l'horloge locale à `Math.max(state.physicalMs, localNow + MAX_DRIFT_MS)` (jamais d'empoisonnement futur illimité !), incrémenter le compteur logique et retourner `driftDetected: true` + `errorCode: 'HLC_DRIFT_DETECTED'`.

3. `src/compute/rankKey.ts` *(pur, zéro DOM)* :
   • Alphabet strict base-62 ASCII triable en ordre binaire SQLite (`0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz`).
   • Constante `RANK_KEY_REBALANCE_THRESHOLD = 64`.
   • `generateRankKeyBetween(prev: string | null, next: string | null): string` : génère une clé lexicographique strictement comprise entre `prev` et `next` (`prev < mid < next`), gérant `prev === null` (insertion en tête), `next === null` (insertion en queue) et les deux `null` (première clé `'a0'`).
   • `needsRankRebalance(key: string): boolean` (`key.length > 64`).
   • `rebalanceSiblingRankKeys(orderedIds: readonly UUIDv7[]): Array<{ id: UUIDv7; rankKey: string }>` : réattribue des clés courtes uniformément espacées (`<= 4` car.) sur les seuls frères fournis, en préservant strictement l'ordre.

4. `src/__tests__/identityAndOrdering.test.ts` *(et raccorder ce fichier + `contractsZeroRuntime.test.ts` dans `"test:domain"` et `"test"` de `package.json` via `replace_file_content`)* :
   • Cas de tests concrets obligatoires :
     - `UUIDv7` : format exact RFC 9562 (version `7`, variant `8/9/a/b`), unicité et tri lexicographique strict sur `2 000` générations rafale dans la même ms, extraction fidèle du timestamp.
     - `HLC` : monotonicité si l'horloge système recule (`now - 10 000 ms`), fusion normale avec delta distant dans la fenêtre `< 5 min`, et garde-fou anti-dérive sur delta distant à `+1 an` (`driftDetected === true`, `errorCode === 'HLC_DRIFT_DETECTED'`, horloge locale plafonnée à `now + MAX_DRIFT_MS`).
     - `rank_key` : insertions répétées `100` fois entre deux mêmes voisins (vérifiant `prev < mid < next` à chaque étape), détection de `needsRankRebalance` dès `> 64` caractères, puis rééquilibrage local préservant l'ordre strict et ramenant toutes les clés à `<= 4` caractères.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:domain`

CHECKLIST D'ACCEPTATION
- [ ] Les 3 modules `src/compute/{uuidv7,hlc,rankKey}.ts` n'importent aucun module DOM ni `src/data-engine/`.
- [ ] Tous les cas limites (rafale intra-ms, recul horloge, dérive `+1 an`, `100` insertions répétées + rééquilibrage `> 64` car.) sont verts.
- [ ] Chaque module reste `<= 300` lignes.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:domain` passent à 100 %, `APP_VERSION` inchangée.
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 7 : Lot 3.1.5 — Interface `SqlStorageDriver`, DDL Canonique 5 structures & Tests `node:sqlite` `[Neon]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — schéma SQLite canonique critique)
COMPARTIMENT DAG : `src/data-engine/` uniquement (2 fichiers applicatifs + 2 fichiers de test + script `package.json`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Poser l'interface testable `SqlStorageDriver`, le DDL SQL exact des 5 structures fixes du Magasin Canonique (`ANNEXE_2 §12.1`) avec `PRAGMA quick_check` et politique de migrations `PRAGMA user_version`, ainsi que le pilote de test adossé au module natif `node:sqlite` (`Node.js 22+`) et sa suite `npm run test:storage`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` lignes 337 à 495 (`§12.1`) et lignes 595 à 601 (`§12.8`).
▸ Lire `src/contracts/store.ts` et `src/contracts/core.ts`.

FICHIERS À CRÉER / METTRE À JOUR
1. `src/data-engine/sqlDriver.ts` :
   • Types `SqlBindValue = string | number | null | Uint8Array`, `SqlRow = Record<string, SqlBindValue>`.
   • Interface `SqlStorageDriver` :
     - `exec(sql: string, params?: readonly SqlBindValue[]): void`;
     - `query<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlBindValue[]): T[]`;
     - `queryOne<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlBindValue[]): T | null`;
     - `transaction<T>(fn: () => T): T` *(rollback garanti si exception, y compris sur `QuotaExceededError`)*;
     - `getUserVersion(): number`, `setUserVersion(version: number): void`;
     - `quickCheck(): 'ok' | string`;
     - `close(): void`.

2. `src/data-engine/schemaDdl.ts` :
   • `CURRENT_DB_SCHEMA_VERSION = 1`.
   • DDL exact et complet de `ANNEXE_2 §12.1` (zéro omission) :
     - `records` (avec `CHECK` sur les 8 `status_code` dont `'archivable'`, `time_mode`, `priority_code`, `kind`, `due_local`/`due_utc_ms`/`reminders_json`, `created_by`/`updated_by`, `created_at_ms`/`updated_at_ms`, `archived_at_ms`/`archive_pack_id`/`sealed_hash`, `recurrence_origin_key`, `trashed_at_ms`, `deleted_at`) + ses 9 index exacts dont `idx_records_carnet_kind` et l'index unique partiel `idx_records_recurrence_origin`.
     - `links` (orientation `source_id -> target_id`, `scope_carnet_id` nullable, `meta_json`) + ses 3 index (`idx_links_source`, `idx_links_target`, `idx_links_scope_carnet`).
     - `spaces` (`CHECK` sur les 7 `kind` dont `'meta_carnet'` et `'user_profile'`) + `idx_spaces_kind`.
     - `local_device_kv`, `derived_fts` (`USING fts5(record_id UNINDEXED, owner_carnet_id UNINDEXED, kind UNINDEXED, title, body_text, tokenize = 'unicode61 remove_diacritics 2')`), `derived_field_values` + ses 3 index (`idx_dfv_num`, `idx_dfv_int`, `idx_dfv_date`).
     - `sync_journal` (avec `actor_user_id` et `CHECK` sur `entity_table` et `op_kind`) + 2 index.
     - `media_blobs` (avec `CHECK` sur `media_kind` et `storage_state` dont `'archived_cold'`, `archive_ref`) + 2 index.
   • `initializeCanonicalDatabase(driver: SqlStorageDriver, hooks?: { onBeforeMigration?: (fromVersion: number, toVersion: number) => void }): { quickCheckStatus: 'ok' | string; previousVersion: number; currentVersion: number; migrated: boolean }` :
     - Configure `PRAGMA foreign_keys = OFF;`.
     - Si la base n'est pas vierge, exécute `driver.quickCheck()` en premier ; si `!== 'ok'`, bloque immédiatement toute migration/écriture et retourne `quickCheckStatus` (conformément à `ANNEXE_2 §12.4`).
     - Avant migration `fromVersion < CURRENT_DB_SCHEMA_VERSION` (quand `fromVersion > 0`), appelle `hooks?.onBeforeMigration(fromVersion, CURRENT_DB_SCHEMA_VERSION)`.
     - Applique le DDL dans une transaction unique, pose `user_version = 1`, puis enregistre l'horodatage `last_migration_at_ms` dans `local_device_kv`.

3. `src/__tests__/helpers/nodeSqliteTestDriver.ts` :
   • Implémente `SqlStorageDriver` au-dessus de `DatabaseSync` importé depuis `'node:sqlite'` (`:memory:` par défaut, zéro dépendance externe).
   • Gère les transactions imbriquées proprement (`SAVEPOINT` ou rejet propre), `quickCheck()` (`PRAGMA quick_check`), `getUserVersion()` / `setUserVersion()`.

4. `src/__tests__/storageSchema.test.ts` *(et raccorder dans `"test:storage"` et `"test"` de `package.json` via `replace_file_content`)* :
   • Vérifier :
     - Création complète des 5 structures + `local_device_kv` + `derived_fts` + `derived_field_values` + tous les index (incluant `idx_records_carnet_kind`, `idx_records_recurrence_origin`, `idx_links_scope_carnet`).
     - `CHECK` SQLite : accepte les 8 `status_code` dont `'archivable'`, rejette un statut invalide ; accepte `'meta_carnet'` et `'user_profile'` dans `spaces.kind`, rejette un `kind` inconnu.
     - Index unique partiel `idx_records_recurrence_origin` : rejette deux occurrences actives ayant le même `(owner_carnet_id, recurrence_origin_key)`, mais autorise la réinsertion si la précédente a `deleted_at IS NOT NULL`, et autorise plusieurs lignes à `recurrence_origin_key IS NULL`.
     - `FTS5` `derived_fts` : recherche insensible aux accents (`remove_diacritics 2`, ex. `echeance` trouve `Échéance`) et filtrage par `kind UNINDEXED`.
     - Idempotence d'un second appel `initializeCanonicalDatabase()` (`migrated === false`, `quickCheckStatus === 'ok'`).
     - Appel effectif de `onBeforeMigration` si une base simulée est à `user_version = 0` avec table existante, et blocage immédiat sans écriture si `quickCheck()` renvoie une erreur simulée.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:storage`

CHECKLIST D'ACCEPTATION
- [ ] Zéro table SQL par Carnet ou par Brique : strictement les 5 structures + `local_device_kv` de `ANNEXE_2 §12.1`.
- [ ] `node:sqlite` natif exécuté sans aucune dépendance supplémentaire.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:storage` passent à 100 %, `APP_VERSION` inchangée.
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 8 : Lot 3.1.6 (Étape 1/2) — `@sqlite.org/sqlite-wasm`, Build Vite `.wasm` & Garde-fous OPFS `[Neon]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — pilote SQLite-Wasm OPFS & configuration build)
COMPARTIMENT DAG : `src/data-engine/` + `vite.config.ts` (3 fichiers + installation `@sqlite.org/sqlite-wasm`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Installer `@sqlite.org/sqlite-wasm`, adapter `vite.config.ts` pour les Web Workers ES + `.wasm` + précache `SW_PRECACHE_MANIFEST` sans `COOP/COEP`, créer le pilote navigateur `OpfsSahpoolDriver` (`opfs-sahpool`) et les garde-fous OPFS (`Web Locks`, `BroadcastChannel`, 3 causes OPFS bloqué, détection `QuotaExceededError`, copie de sécurité OPFS pré-migration).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `vite.config.ts`, `src/data-engine/sqlDriver.ts`, `src/contracts/workers.ts` et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` lignes 537 à 548 (`§12.4`) et 595 à 600 (`§12.8`).

DÉPENDANCE PHASE 7 À INSTALLER (1 SEUL APPEL `install_applet_package`)
▸ Installer uniquement `@sqlite.org/sqlite-wasm` (ne toucher aucune autre dépendance ; conserver zéro `COOP/COEP` et zéro dépendance bannie).

FICHIERS À MODIFIER / CRÉER (3 FICHIERS)
1. `vite.config.ts` :
   • Ajouter `worker: { format: 'es' }`.
   • Dans `optimizeDeps.exclude`, ajouter `'@sqlite.org/sqlite-wasm'` aux côtés de `'reference_historique_v1'`.
   • Activer la minification de production (`minify: 'esbuild'`, `cssMinify: true`, `cssCodeSplit: true`) pour respecter le budget Micro-Noyau `< 15 %` (`ANNEXE_2 §12.8`).
   • Dans `.htaccess` généré dans `closeBundle()`, ajouter `AddType application/wasm .wasm` dans `mod_mime` et `application/wasm` dans `DEFLATE`.
   • Dans `closeBundle()`, collecter la liste relative (`./assets/...`) de tous les fichiers générés dans `dist/assets/` (JS, CSS, Workers, `.wasm`) et l'injecter dans `dist/sw.js` en remplaçant le marqueur `const SW_PRECACHE_MANIFEST = [];` par le tableau JSON trié (sans casser `sw.js` si le marqueur n'est pas encore présent avant le Prompt 13).
   • Conserver `base: './'`, l'exclusion totale de `reference_historique_v1`, et le miroir `dist_pret_a_heberger/`.

2. `src/data-engine/opfsSahpoolDriver.ts` :
   • Implémente `SqlStorageDriver` au-dessus de `@sqlite.org/sqlite-wasm` en utilisant exclusivement le VFS **`opfs-sahpool`** (`installOpfsSAHPoolVfs({ directory: '/cami-le-carmalin-v2', initialCapacity: 6 })` — zéro `SharedArrayBuffer`, zéro `COOP/COEP`).
   • Expose `openOpfsSahpoolDriver(dbFilename?: string): Promise<OpfsSahpoolDriver>` ainsi que :
     - `exportDatabaseBytes(): Uint8Array` (sérialisation binaire SQLite pour copie pré-migration OPFS) ;
     - `writePreMigrationSnapshot(fromVersion: number): Promise<string>` (`cami_pre_migration_v<N>.sqlite` dans OPFS) ;
     - `restorePreMigrationSnapshot(snapshotName?: string): Promise<boolean>` ;
     - `listPreMigrationSnapshots(): Promise<string[]>` ;
     - `isQuotaExceededError(err: unknown): boolean` (détection fiable DOMException `QuotaExceededError`, code 22, ou erreur `SQLITE_FULL`).

3. `src/data-engine/opfsGuards.ts` :
   • `detectOpfsAvailability()` : détecte sans jamais ouvrir de mode RAM volatil les 3 cas de refus propre (`ANNEXE_2 §12.4`) :
     1) `!isSecureContext` -> `'insecure_context'` ;
     2) absence de `navigator.storage?.getDirectory` -> `'unsupported_browser'` ;
     3) échec test OPFS (`SecurityError` / `NotAllowedError` / `QuotaExceededError`) -> `'storage_refused'` ;
     sinon `'ready'`.
   • `requestPersistentStorageSafe(): Promise<boolean>` (appelle `navigator.storage?.persist?.()` sans jamais lever d'exception).
   • `createOpfsTabCoordinator(callbacks: { onBecameLeader: () => Promise<void>; onStandbyRequested: () => Promise<void>; onStateChange: (state: OpfsGuardState) => void })` :
     - Coordination multi-onglets via `navigator.locks.request('cami_v2_opfs_leader', ...)` + `BroadcastChannel('cami_v2_opfs_bus')`.
     - Lorsqu'un 2ᵉ onglet détecte qu'un leader détient déjà le verrou, bascule immédiatement en `status: 'standby_other_tab'` (zéro ouverture concurrente d'OPFS).
     - Expose `requestTakeover(): Promise<void>` : émet `HANDOFF_REQUEST` sur le canal ➔ le leader exécute `onStandbyRequested()` (flush + fermeture propre SQLite) puis libère son verrou et émet `HANDOFF_READY` ➔ le 2ᵉ onglet acquiert le verrou et exécute `onBecameLeader()`.
     - Expose `dispose(): void` (fermeture canal & libération propre).

CAS LIMITES À VÉRIFIER
• Zéro `localStorage` utilisé dans `src/data-engine/`.
• Aucun accès direct à `window` dans `opfsSahpoolDriver.ts` (exécuté dans `DataWorker` — `globalThis` / `self` uniquement, compilé par `tsconfig.worker.json`).
• `opfsGuards.ts` doit tolérer l'absence de `BroadcastChannel` ou `navigator.locks` (ex. environnement Node de test) en fournissant des gardes défensifs propres.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:storage`
4. `npm run build` *(vérifier que le build Vite génère bien `dist/` et `dist_pret_a_heberger/` avec `@sqlite.org/sqlite-wasm` sans erreur)*

CHECKLIST D'ACCEPTATION
- [ ] `@sqlite.org/sqlite-wasm` installé et exclu d'`optimizeDeps`.
- [ ] `vite.config.ts` configure `worker.format: 'es'`, `.wasm` dans `.htaccess`, minification prod et `SW_PRECACHE_MANIFEST`.
- [ ] `opfsSahpoolDriver.ts` et `opfsGuards.ts` compilent sous les deux `tsconfig` stricts (`<= 400` l. chacun).
- [ ] `npm run lint`, `npm run test:guard`, `npm run test:storage` et `npm run build` passent à 100 %, `APP_VERSION` inchangée.
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 9 : Lot 3.1.6 (Étape 2/2) — `DataWorker` permanent, Client RPC typé & `FormDrafts` (`local_device_kv`) `[Neon]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — orchestration Worker RPC & protection brouillons)
COMPARTIMENT DAG : `src/data-engine/` uniquement (3 fichiers applicatifs)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Créer le Worker permanent `src/data-engine/data.worker.ts`, son client RPC typé `src/data-engine/dataWorkerClient.ts` (avec watchdog `15 s`, annulation et flux `ProgressEvent`), et le gestionnaire de brouillons `src/data-engine/formDraftsStore.ts` (`local_device_kv`, debounce `400 ms`, expiration `14` j, strictement interdit sur disque pour tout Carnet chiffré `vault_scope`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `src/contracts/workers.ts`, `src/data-engine/sqlDriver.ts`, `src/data-engine/schemaDdl.ts`, `src/data-engine/opfsSahpoolDriver.ts`.
▸ Lire `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` lignes 609 à 615 (`FormDrafts` & watchdog RPC).

FICHIERS À CRÉER (3 FICHIERS, `150–350` L. CHACUN)
1. `src/data-engine/formDraftsStore.ts` :
   • Clé canonique dans `local_device_kv` : `draft:<formType>:<carnetId|global>:<recordId|new>`.
   • Constantes : `FORM_DRAFT_DEBOUNCE_MS = 400`, `FORM_DRAFT_TTL_MS = 14 * 24 * 60 * 60 * 1000`.
   • Règle de sécurité cryptographique impérative (`REGLES_CONCEPTION_DEV.md §3`) :
     - Lorsque `isVaultScoped === true` (Carnet chiffré `vault_scope IS NOT NULL`), le brouillon est conservé **exclusivement dans une `Map` en RAM de session** et **JAMAIS écrit dans `local_device_kv`** ; une méthode `purgeVaultDrafts(carnetId?: UUIDv7)` efface immédiatement ces brouillons RAM au verrouillage.
   • Fonctions : `saveFormDraft(driver, entry, nowMs)`, `loadFormDraft(driver, key, nowMs)` (purge automatique si expiré `> 14 j`), `clearFormDraft(driver, key)`, `purgeExpiredFormDrafts(driver, nowMs)`, et `createDebouncedDraftSaver()` (`400 ms`, zéro timer zombie après `dispose()`).

2. `src/data-engine/data.worker.ts` *(compilé par `tsconfig.worker.json`)* :
   • Point d'entrée Web Worker ES permanent (`self.onmessage`).
   • Maintient l'instance unique `OpfsSahpoolDriver` (ouverte uniquement sur requête RPC `'init'`, jamais automatiquement au chargement du script afin que la coordination multi-onglets `opfsGuards.ts` garde le contrôle exclusif du verrou !).
   • Gère proprement les messages `DataWorkerRequest` socle disponibles à ce stade :
     - `'init'` : ouvre `opfs-sahpool`, exécute `initializeCanonicalDatabase` avec copie OPFS pré-migration automatique via `writePreMigrationSnapshot`, purge les brouillons expirés (`> 14 j`), renvoie `{ ok: true, quickCheckStatus, schemaVersion }` ;
     - `'quick_check'` : renvoie le résultat courant de `PRAGMA quick_check` ;
     - `'get_device_kv'` / `'set_device_kv'` : lecture/écriture sur `local_device_kv` ;
     - `'sync_dictionary_labels'` : mémorise en RAM du Worker la table `DataDictionaryLabelMap` injectée par le noyau (pour que `DataWorker` reste 100 % indépendant de `src/i18n/`) ;
     - `'create_pre_migration_backup'` / `'restore_pre_migration_backup'` ;
     - `'shutdown_for_handoff'` : ferme proprement la connexion SQLite avant passation de verrou multi-onglets.
   • Intercepte systématiquement `isQuotaExceededError(err)` pour retourner un code structuré `'QUOTA_EXCEEDED'` sans jamais crasher le Worker.
   • Expose une fonction helper `emitProgress(event: ProgressEvent)` qui poste le flux de progression vers le thread principal.

3. `src/data-engine/dataWorkerClient.ts` :
   • Client typé côté thread principal instanciant `new Worker(new URL('./data.worker.ts', import.meta.url), { type: 'module' })`.
   • Corrélation par `requestId` (`UUIDv7` ou compteur monotone), **watchdog RPC configurable (`15 000 ms` par défaut)** rejetant proprement avec code `'DATA_WORKER_TIMEOUT'`.
   • Abonnement aux `ProgressEvent` émis par `DataWorker` (`onProgress(listener)` -> fonction de désabonnement) et hook `onWorkerError(listener)` pour le futur `crashGuard.ts` (`Tranche 3.3`).
   • Méthode `terminate()` propre rejetant toute requête en vol sans fuite mémoire.

CAS LIMITES À VÉRIFIER
• Aucun import vers `src/i18n/`, `src/kernel/`, `src/theme/`, `src/ui-kit/`, `src/renderer/`.
• `data.worker.ts` doit rester extensible proprement pour les handlers des dépôts (Prompt 10) et de `.zip` / Diagnostic (Prompts 12–13) tout en restant `<= 400` lignes.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint` *(vérifie que `data.worker.ts` compile parfaitement sous `tsconfig.worker.json` !)*
2. `npm run test:guard`
3. `npm run test:storage`

CHECKLIST D'ACCEPTATION
- [ ] `formDraftsStore.ts` garantit zéro écriture disque sur `vault_scope` et expiration `14` jours.
- [ ] `data.worker.ts` n'ouvre SQLite que sur commande `'init'` et se ferme proprement sur `'shutdown_for_handoff'`.
- [ ] `dataWorkerClient.ts` implémente corrélation RPC, watchdog `15 s` et flux `ProgressEvent`.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:storage` passent à 100 %, `APP_VERSION` inchangée.
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 10 : Lot 3.1.7 — Dépôts CRUD paginés (`30–80` l.), `Unknown-Field Pass-Through` & Journal `sync_journal` `[Neon]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — intégrité données, FTS5, HLC & fusion texte long Option B)
COMPARTIMENT DAG : `src/data-engine/` uniquement (3 fichiers applicatifs + 1 test + raccordement `data.worker.ts` / `package.json`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Construire les 3 dépôts canoniques du Magasin Indépendant (`recordsRepository.ts`, `spacesRepository.ts`, `syncJournalWriter.ts`), raccordés sur `SqlStorageDriver` et testés intégralement sous `node:sqlite` : pagination stricte `30–80` lignes, `FTS5` `derived_fts` hors `vault_scope`, liens orientés `links` + `scope_carnet_id` + `target_label_snapshot` (exclu sur `vault_scope`), `Unknown-Field Pass-Through`, purge chirurgicale `Option B` préservant les référentiels transversaux, et fusion champ par champ `HLC` incluant la concaténation visible déterministe et idempotente sur conflit texte long (`Option B`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `src/data-engine/sqlDriver.ts`, `src/data-engine/schemaDdl.ts`, `src/compute/uuidv7.ts`, `src/compute/hlc.ts`, `src/compute/rankKey.ts`, `src/contracts/store.ts`.
▸ Lire `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` lignes 523 à 530 (`§12.3` fusion HLC & Option B texte long) et `/regles-evolutions/REGLES_CONCEPTION_DEV.md` section `§3` & `§4.2`.

FICHIERS À CRÉER / METTRE À JOUR
1. `src/data-engine/syncJournalWriter.ts` :
   • `appendSyncOp(driver, op)` : écrit dans `sync_journal` avec `op_id = generateUuidV7()`, `hlc`, `device_id`, `actor_user_id`, `entity_table`, `entity_id`, `op_kind`, `patch_json`.
   • `mergeFieldMapsWithHlc(localObj, localFieldHlc, remotePatch, remoteHlc, options)` :
     - Fusion champ par champ Niveau 1 (colonnes cœur) et Niveau 2 (`facets.<brique_id>.<prop>` et `facets.custom.<field_id>`).
     - **Unknown-Field Pass-Through :** toute clé ou facette inconnue est conservée intacte et jamais écrasée par `undefined` ou `null`.
     - **Concaténation visible anti-perte (`Option B` validée) :** sur conflit concurrent réel hors-ligne (modification locale locale non encore synchronisée ET valeur distante différente sur un champ texte long `notes`/`description` `>= 120` car. ou multi-lignes `\n`), concatène les deux versions avec un séparateur clair traduisible fourni par paramètre (`conflictSeparator`, ex. `--- Conflit de synchronisation : version [Appareil / Date] ---`), version au `HLC` le plus récent en haut, version concurrente dessous, avec marqueur d'idempotence empêchant toute double concaténation si le même delta est rejoué, et renvoie `longTextConflictMerged: true` (pour que l'UI affiche le raccourci `[ Ouvrir l'élément ]`). Si la fiche appartient à un Carnet `vault_scope` verrouillé, ne tente pas de concaténer du texte chiffré sur disque : renvoie `deferredEncryptedConflict: true`.

2. `src/data-engine/recordsRepository.ts` :
   • Constantes `MIN_PAGE_LIMIT = 30`, `DEFAULT_PAGE_LIMIT = 50`, `MAX_PAGE_LIMIT = 80` (tout `limit` demandé est borné dans `[1, 80]` côté requête paginée UI afin de respecter la règle `30–80` l.).
   • `upsertRecord(driver, input, ctx)` :
     - Attribue un `UUIDv7` immuable à la création (jamais réutilisé après purge), renseigne `created_at_ms` (immuable) et `updated_at_ms` (mis à jour uniquement sur modification métier réelle, jamais sur réindexation/synchro), `created_by`/`updated_by`, `hlc_updated`.
     - Met à jour atomiquement `derived_fts` (`record_id`, `owner_carnet_id`, `kind`, `title`, `body_text`) **UNIQUEMENT si `vault_scope === null && deleted_at === null`** ; sinon supprime toute entrée résiduelle dans `derived_fts` (zéro texte en clair sur disque pour `vault_scope`).
     - Écrit l'opération correspondante dans `sync_journal` dans la même transaction.
   • `queryRecordsPage(driver, query: PaginatedRecordsQuery): PaginatedRecordsPage` :
     - Filtrage SQL par `owner_carnet_id`, `kind` (utilisant `idx_records_carnet_kind`), `parent_id`, `status_code`, `archived_at_ms`, `trashed_at_ms`, `deleted_at IS NULL`, recherche `FTS5` sur `derived_fts` (avec échappement sûr de la requête utilisateur FTS5), pagination `LIMIT / OFFSET` + `totalCount`.
   • `upsertLink` / `deleteLinkTombstone` / `getLinksForRecord` :
     - Orientation invariante `source_id -> target_id` + `scope_carnet_id` (null uniquement pour liens purement transversaux).
     - `target_label_snapshot` renseigné dans `meta_json` uniquement si la cible n'est PAS sous `vault_scope` (jamais de fuite de titre chiffré).
     - `countIncomingLinks(driver, targetRecordId): number` (pour l'avertissement pré-purge définitive).
   • `purgeBriqueFacetZeroTrace(driver, carnetId, briqueId, ctx)` :
     - Supprime physiquement la clé `facets[briqueId]` (via `delete`) sur tous les `records` du Carnet (actifs, archivés et Corbeille), supprime les entrées `derived_field_values` associées, et **si la brique est transversale (`acteurs` / `ressources`), purge uniquement les `links` où `scope_carnet_id = carnetId` sans JAMAIS toucher aux fiches transversales (`owner_carnet_id IS NULL`)**.
     - Préserve 100 % des autres facettes actives (`Option B`) et journalise `purge_brique_facet` dans `sync_journal`.

3. `src/data-engine/spacesRepository.ts` :
   • CRUD défensif sur `spaces` (`upsertSpace`, `getSpaceById`, `listSpacesByKind`, `deleteSpaceTombstone`) avec `Unknown-Field Pass-Through` sur `payload_json`, `field_hlc_json`, écriture `sync_journal`, et **protection anti-suppression des entités transversales (`owner_carnet_id IS NULL`)** lors de la suppression d'un Carnet (`deleteCarnetZeroTrace` purge uniquement `records` du Carnet, `links` de `scope_carnet_id = carnetId` et le `space` du Carnet).
   • Helpers `getDeviceKv<T>` / `setDeviceKv<T>` / `deleteDeviceKv` sur `local_device_kv` (Portée 2 strictement jamais écrite dans `sync_journal`).

4. `src/__tests__/storageRepositories.test.ts` *(+ ajout dans `"test:storage"` et `"test"` de `package.json`, et branchement minimal des handlers `'query_records'`, `'upsert_record'`, `'upsert_space'`, `'upsert_link'`, `'purge_brique_facet'` dans `src/data-engine/data.worker.ts` — garder `data.worker.ts <= 400` l.)* :
   • Tester sous `node:sqlite` :
     - Pagination `120` éléments par tranches de `50` (`totalCount = 120`, `items.length <= 80`, `hasMore`).
     - `FTS5` indexe une fiche claire (`kind = 'tbl_planetes'` filtrable) et **n'indexe JAMAIS** une fiche `vault_scope !== null`.
     - `Unknown-Field Pass-Through` : une colonne/clé JSON inconnue `futureV3Flag: { ok: true }` survit intacte à une mise à jour.
     - `purgeBriqueFacetZeroTrace` (`Option B`) : retire `facets.etats` à 100 % sans altérer `facets.priorites` ni les fiches transversales `owner_carnet_id IS NULL`.
     - `links` : `target_label_snapshot` présent pour cible claire, strictement omis pour cible `vault_scope`, et `countIncomingLinks` exact.
     - Conflit texte long `Option B` : deux versions concurrentes `>= 120` car. sont concaténées dans l'ordre `HLC` décroissant avec séparateur, et un rejeu du même delta est 100 % idempotent (zéro double concaténation).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:storage`

CHECKLIST D'ACCEPTATION
- [ ] Tous les modules restent `<= 500` lignes (cible `200–400` l.).
- [ ] Zéro donnée `local_device_kv` dans `sync_journal` ; zéro texte `vault_scope` dans `derived_fts` ou `target_label_snapshot`.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:storage` passent à 100 %, `APP_VERSION` inchangée.
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 11 : Lot 3.1.8 (Étape 1/3) — Moteur ZIP natif `DeflateRaw` (`src/compute/zipEngine.ts`) `[Hydrogen]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (ou Flash — transplantation chirurgicale bornée)
COMPARTIMENT DAG : `src/compute/` uniquement (1 fichier applicatif + 1 fichier de test + script `package.json`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Transplanter chirurgicalement le moteur ZIP natif `DeflateRaw` éprouvé de la `v1.8.0.8` dans `src/compute/zipEngine.ts` (sans aucune dépendance externe, compatible 100 % navigateur + Node.js, implémentant `ZipCodecContract`), afin de servir ensuite les sauvegardes `.zip` (Prompt 12) sans jamais violer le DAG.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `src/contracts/store.ts` (`ZipInputEntry`, `ZipExtractedEntry`, `ZipCodecContract`).
▸ Lire par fenêtre ciblée `/reference_historique_v1/src/autonomousEngines.ts` lignes 190 à 305 (moteur `NativeZipEngine`, `CRC32`, `DeflateRaw` / `CompressionStream` / `DecompressionStream` et repli `STORE`).

FICHIERS À CRÉER / METTRE À JOUR
1. `src/compute/zipEngine.ts` *(pur, zéro DOM, zéro import vers `reference_historique_v1/` ni `src/data-engine/`, `<= 350` l.)* :
   • Constante `MAX_ZIP_ARCHIVE_BYTES = 128 * 1024 * 1024` et plafond anti-zip-bomb (`MAX_EXTRACTED_TOTAL_BYTES = 256 * 1024 * 1024`, `MAX_ZIP_ENTRIES = 10_000`).
   • Normalisation et sécurisation stricte des noms de chemins dans les archives extraites (rejet des chemins absolus, `..` / path traversal, octets nuls).
   • Calcul `CRC32` exact et vérification systématique du `CRC32` à l'extraction (rejet avec erreur explicite en cas d'archive corrompue ou tronquée).
   • Export `nativeZipCodec: ZipCodecContract` (`createZip` + `extractZip`) ainsi que les helpers `utf8ToBytes` / `bytesToUtf8` et `computeSha256Hex(bytes: Uint8Array): Promise<string>` (via `globalThis.crypto.subtle.digest('SHA-256', ...)`).

2. `src/__tests__/zipEngine.test.ts` *(+ raccordement dans `"test:domain"` et `"test"` de `package.json` via `replace_file_content`)* :
   • Aller-retour complet (`createZip` ➔ `extractZip`) sur entrées UTF-8 avec accents/émojis (`LISEZ-MOI.txt`, `data/records.jsonl`, `lecture_humaine/elements.csv`) + binaire arbitraire.
   • Archive vide (`[]`), fichier vide (`0` octet), et rejet propre d'une archive corrompue (1 octet modifié -> erreur `CRC32`), tronquée ou contenant un chemin malveillant `../evil.txt`.
   • Vérification déterministe de `computeSha256Hex`.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:domain`

CHECKLIST D'ACCEPTATION
- [ ] `src/compute/zipEngine.ts` implémente `ZipCodecContract`, reste `<= 350` lignes et n'importe aucun fichier v1 ni DOM.
- [ ] Protection anti-corruption (`CRC32`) et anti-path-traversal (`..`) vérifiée par tests.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:domain` passent à 100 %, `APP_VERSION` inchangée.
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 12 : Lot 3.1.8 (Étape 2/3) — Sauvegarde & Restauration `.zip` double couche (`JSONL + CSV humains + Dictionnaire`) `[Neon]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — intégrité sauvegarde/restauration & sécurité vault_scope)
COMPARTIMENT DAG : `src/data-engine/` uniquement (2 fichiers applicatifs + 1 test + script `package.json`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter l'exportateur et l'importateur d'archives ouvertes `.zip` (`cami_v2_backup_AAAA-MM-JJ.zip`) conformes à `ANNEXE_2 §12.8` : double couche (`data/*.jsonl` fidèle machine + `lecture_humaine/*.csv` en `UTF-8 BOM` / `;` anti-formules + `Dictionnaire_donnees.csv` dynamique issu des libellés `DataDictionary` injectés), exclusion stricte des Carnets chiffrés (`vault_scope`) des CSV par défaut, et restauration en **Fusion intelligente par défaut** *(avec option décochée par défaut de restauration des supprimés à `HLC` frais)* ou **Remplacement complet** préservant `local_device_kv`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `src/contracts/store.ts`, `src/contracts/workers.ts`, `src/data-engine/recordsRepository.ts`, `src/data-engine/spacesRepository.ts`, `src/data-engine/syncJournalWriter.ts`.
▸ Lire `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` lignes 601 à 605 (`§12.8` point 3).

RÈGLE DAG CRITIQUE
▸ NE JAMAIS importer `src/compute/zipEngine.ts` dans `src/data-engine/` ! Recevoir `zipCodec: ZipCodecContract` en paramètre (inversion de dépendance propre via `src/contracts/store.ts`).

FICHIERS À CRÉER / METTRE À JOUR
1. `src/data-engine/backupZipExporter.ts` :
   • `exportCanonicalBackupZip(driver, zipCodec, options)` :
     - Options : `includeHumanCsv` (défaut `true`), `includeDictionaryCsv` (défaut `true`), `includeVaultCarnetsInHumanCsv` (défaut **`false`** — ne produit jamais en clair un Carnet `vault_scope` sans déverrouillage explicite préalable fourni en RAM via `decryptedRecordsMap?`), `dictionaryLabels?: DataDictionaryLabelMap`, `onProgress?: (ev: ProgressEvent) => void`.
     - Produit les entrées exactes :
       1) `LISEZ-MOI.txt` (explication en français simple sans jargon, vocabulaire « élément / sous-élément / Carnet », avertissement si des Carnets protégés par PIN sont exclus des CSV humains) ;
       2) `data/spaces.jsonl`, `data/records.jsonl`, `data/links.jsonl`, `data/media_blobs.jsonl` (source technique fidèle, 1 objet JSON par ligne, zéro donnée `local_device_kv`) + `data/manifest.json` (`format_version: 2`, `app_version`, `db_schema_version`, `created_at_iso`, `counts`, `sha256_data` calculé via Web Crypto `crypto.subtle.digest('SHA-256', ...)`) ;
       3) `lecture_humaine/carnets.csv`, `lecture_humaine/elements.csv`, `lecture_humaine/liens.csv` (`UTF-8 BOM` `\uFEFF`, séparateur `;`, échappement RFC 4180 + protection anti-formules Excel préfixant `'` devant `=`, `+`, `-`, `@`, `\t`, `\r`, colonne `ID` stable conservée, titres de colonnes en français simple issus de `dictionaryLabels` avec repli propre, valeurs humaines lisibles au lieu d'IDs bruts ; **Carnets `vault_scope` exclus par défaut**) ;
       4) `lecture_humaine/Dictionnaire_donnees.csv` généré dynamiquement uniquement pour les champs réellement présents (zéro champ absent/obsolète).
     - Nom de fichier suggéré : `cami_v2_backup_AAAA-MM-JJ.zip`.

2. `src/data-engine/backupZipImporter.ts` :
   • `inspectBackupZip(bytes, zipCodec)` : valide `data/manifest.json` + intégrité `sha256_data`, compte Carnets, éléments actifs, éléments supprimés (`deleted_at` / `supprime`), liens, médias et Carnets chiffrés sans modifier la base (aperçu préalable avant confirmation).
   • `importCanonicalBackupZip(driver, bytes, zipCodec, options)` :
     - Modes :
       1) `'smart_merge'` (**défaut**) : fusionne les `spaces`, `records`, `links` et `media_blobs` via `HLC` / `mergeFieldMapsWithHlc` (avec `Unknown-Field Pass-Through`), ne ressuscite PAS les éléments supprimés sauf si `restoreDeletedItems === true` (**décoché par défaut**), auquel cas les éléments supprimés réinjectés reçoivent un **nouveau `HLC` frais** et `deleted_at = null` / `trashed_at_ms = null` afin que `DeltaSync` propage la récupération.
       2) `'full_replace'` : appelle `onBeforeDestructiveReplace()` (hook pour copie de sécurité OPFS pré-restauration), vide `records`, `links`, `spaces`, `media_blobs`, `derived_fts`, `derived_field_values` et réimporte intégralement `data/*.jsonl` dans une transaction unique, **tout en préservant 100 % de `local_device_kv`** (réglages de cet appareil intacts).
     - Reconstruit `derived_fts` uniquement pour `vault_scope IS NULL AND deleted_at IS NULL`.
     - Émet des `ProgressEvent` fluides (`0 % -> 100 %`) et supporte `AbortSignal`.

3. `src/__tests__/backupZip.test.ts` *(+ raccordement dans `"test:storage"` et `"test"` de `package.json` ; le test importe `nativeZipCodec` depuis `../compute/zipEngine.ts` et le passe aux fonctions de `src/data-engine/`)* :
   • Export ➔ inspection ➔ réimport sur base `node:sqlite` vierge : parité stricte `spaces` / `records` / `links` / `Unknown-Field Pass-Through`.
   • Vérification que les Carnets `vault_scope` sont bien présents chiffrés dans `data/records.jsonl` mais **absents** de `lecture_humaine/elements.csv` par défaut.
   • Vérification anti-formule CSV (`=SUM(A1)` neutralisé) + présence `UTF-8 BOM` + `Dictionnaire_donnees.csv` sans champ orphelin.
   • Vérification `'smart_merge'` : ne ressuscite pas un élément supprimé par défaut, le ressuscite avec `HLC` frais si `restoreDeletedItems: true`.
   • Vérification `'full_replace'` : appelle `onBeforeDestructiveReplace`, restaure tout et **préserve intact `local_device_kv`**.
   • Rejet propre d'une archive dont `sha256_data` a été altéré.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:storage`

CHECKLIST D'ACCEPTATION
- [ ] Zéro import de `src/compute/zipEngine.ts` dans `src/data-engine/` (DAG 100 % intact).
- [ ] `backupZipExporter.ts` et `backupZipImporter.ts` restent `<= 450` lignes chacun.
- [ ] Tous les cas limites (`vault_scope`, BOM/anti-formules, `sha256_data`, `smart_merge` vs `full_replace`, préservation `local_device_kv`) sont couverts et verts.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:storage` passent à 100 %, `APP_VERSION` inchangée.
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller.
````

---

## Prompt 13 : Lot 3.1.8 (Étape 3/3) — Diagnostic anonymisé, Service Worker PWA v2 (`public/sw.js`) & Clôture Tranche 3.1 `[Flash]`

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Mode Défaut)
COMPARTIMENT DAG : `src/data-engine/diagnosticReport.ts` & `public/sw.js` + test dédié (2 fichiers applicatifs + 1 test)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Achever la Tranche 3.1 en créant le générateur de rapport de diagnostic local strictement anonymisé (`ANNEXE_2 §12.7`), en basculant `public/sw.js` vers la stratégie PWA v2 sans interruption (zéro `self.skipWaiting()` inconditionnel dans `install`, préfixe `cami-le-carmalin-v2-`, précache `SW_PRECACHE_MANIFEST` incluant `.wasm`, zéro `firebase`), puis en exécutant la validation complète de fin de Tranche (`lint`, suite intégrale `npm test`, `check-version`, `npm run build`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md`.
▸ Lire `public/sw.js` (lignes 1 à 40 et 235 à 295) et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` lignes 582 à 592 (`§12.7`).
▸ Lire `src/contracts/workers.ts` (`AnonymizedDiagnosticReport`, `AnonymizedErrorLogEntry`) et `src/data-engine/sqlDriver.ts`.

FICHIERS À CRÉER / MODIFIER
1. `src/data-engine/diagnosticReport.ts` *(<= 250 l.)* :
   • `recordAnonymizedError(driver, entry, nowMs)` : conserve un tampon circulaire strict des **`20` dernières erreurs techniques** (`diag_errors` dans `local_device_kv`), en filtrant sur une liste blanche stricte (`atMs`, `code` alphanumérique/underscore tronqué `<= 64` car., `source` parmi l'union typée — jamais de message libre ni de pile pouvant contenir un titre, nom, email ou chemin disque).
   • `buildAnonymizedDiagnosticReport(driver, runtimeInfo): AnonymizedDiagnosticReport` :
     - Construit l'objet exclusivement par liste blanche (`ANNEXE_2 §12.7`) : `appVersion`, `dbSchemaVersion` (`driver.getUserVersion()`), `platformOs`, `browserEngine`, `storageMode`, `storagePersisted`, `quotaUsageBytes` (`sqliteBytes`, `mediaBytes` agrégé depuis `media_blobs`, `trashAndOrphanBytes`, `browserQuotaBytes`), `quickCheckStatus`, `swState`, `syncTransportType`, `counts` (`carnets`, `records`, `links`, `mediaBlobs` via requêtes SQL `COUNT(*)`), `recentErrors` (max `20`).
     - Inclure `computeTrashThresholdWarning(driver, thresholds?)` : agrégation SQL `< 1 ms` évaluant si Corbeille + médias orphelins dépassent `>= 50 Mo` ou `>= 200` éléments (`ANNEXE_2 §12.6`).
     - Zéro appel réseau, zéro titre/nom/email/ID de Carnet/URL/chemin disque.

2. `public/sw.js` :
   • Mettre à jour l'en-tête (`Cami le Carmalin | Service Worker Hors-Ligne v2`), `SW_APP_VERSION = '2.0.0.0'`, `CACHE_PREFIX = 'cami-le-carmalin-v2-'`.
   • Déclarer en tête `const SW_PRECACHE_MANIFEST = [];` (injecté automatiquement par `vite.config.ts` lors du `build` avec les chunks JS, CSS, Workers et `.wasm`) et précacher `SW_PRECACHE_MANIFEST` lors de l'événement `install`.
   • **RETIRER impérativement `await self.skipWaiting();` de l'événement `install` (ligne 247 actuelle)** afin que le nouvel état `waiting` fonctionne réellement et laisse l'UI afficher le bandeau priorité 2 *« Nouvelle version prête »* + `[ Actualiser ]` sans jamais couper une saisie en cours (`ANNEXE_2 §12.7`).
   • Conserver `SKIP_WAITING` dans le gestionnaire `message` (`data.type === 'SKIP_WAITING'`).
   • Dans `activate`, nettoyer les anciens caches commençant par `CACHE_PREFIX` **ainsi que** les anciens caches historiques `'mes-agendas-autonomes-pwa-'` (migration propre, sans jamais toucher à OPFS ni IndexedDB).
   • Vérifier l'absence totale de toute référence `firebase` et conserver des chemins strictement relatifs (`./`).

3. `src/__tests__/diagnosticAndSw.test.ts` *(+ raccordement dans `"test:storage"` et `"test"` de `package.json`)* :
   • Tester `buildAnonymizedDiagnosticReport` sur une base `node:sqlite` peuplée avec des données sensibles fictives (`title: 'Secret Medical'`, `email: 'alice@example.com'`, `name: 'Mon Carnet Privé'`) et vérifier par sérialisation JSON que **aucune** de ces chaînes n'apparaît dans le rapport.
   • Tester la limite circulaire stricte à `20` erreurs sur `recordAnonymizedError` (insertion de `25` erreurs -> exactement `20` conservées, les plus récentes).
   • Tester `computeTrashThresholdWarning` sous et au-dessus des seuils `200` éléments / `50 Mo`.
   • Tester statiquement `public/sw.js` : présence de `cami-le-carmalin-v2-`, `SW_PRECACHE_MANIFEST`, `SKIP_WAITING` dans `message`, **absence** de `self.skipWaiting()` dans le bloc `install`, absence de `firebase`.

4. Raccordement final minimal de `data.worker.ts` : ajouter le handler `'get_diagnostic_report'` appelant `buildAnonymizedDiagnosticReport` (en veillant à garder `data.worker.ts <= 400` l.).

VÉRIFICATIONS FINALES DE CLÔTURE DE TRANCHE 3.1 (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm test` *(suite intégrale incluant `architectureGuard.test.ts` et tous les tests Tranche 3.1)*
3. `npm run check-version`
4. `npm run build` *(vérifier que `dist/sw.js` reçoit bien `SW_PRECACHE_MANIFEST` avec le `.wasm` et les chunks)*

CHECKLIST D'ACCEPTATION
- [ ] Rapport diagnostic 100 % anonymisé (zéro donnée personnelle) + tampon `20` erreurs + seuil Corbeille `50 Mo / 200`.
- [ ] `public/sw.js` v2 n'appelle plus `skipWaiting()` dans `install`, nettoie les anciens caches et précache `SW_PRECACHE_MANIFEST`.
- [ ] `npm run lint`, `npm test`, `npm run check-version` et `npm run build` passent à 100 %, `APP_VERSION` inchangée (`v2.0.0.0`).
- [ ] Fournir le compte-rendu normé et un message de commit prêt à copier-coller, et indiquer que la Tranche 3.1 est prête pour la revue & mini-clôture avant de passer à la Phase 6–8 de la Tranche 3.2 (Option permanente 10A).
````
