# Nouveaux Prompts — Étape 4 · Sous-tranche 4.1a (Socle Données, SQLite v2, CRDT Différentiel, Moteurs Purs & Micro-Noyau `#1`)

> **Périmètre verrouillé (Phase 8 de `4.1a`, 20/12/2026 — Option `10A`, `4.1a` uniquement) :** `13` micro-prompts de code strictement bornés (`1` compartiment DAG, `1–3` fichiers applicatifs `+1` scission préventive autorisée, `<= 400` l. net/prompt, `0` nouvelle dépendance npm) couvrant l'intégralité de `4.1a.1` à `4.1a.9` (avec subdivision propre `4.1a.1` ➔ `1a`/`1b`/`1c`, `4.1a.2` ➔ `2a`/`2b` et `4.1a.6` ➔ `6a`/`6b` suite à l'audit réel du code) + **`Prompt 14 (N+1)`** d'audit complet, sauvegarde de l'état des lieux et assainissement de la sous-tranche `4.1a`.
> **Versionnage :** `APP_VERSION` reste figée à **`v2.0.0.0`** sur toute la série (aucun bump sans demande explicite).
> **Planning Free Tier :** voir `/regles-evolutions/Planning_Execution_Prompts_FreeTier.md` (discipline par défaut : **1 prompt = 1 nouveau chat vierge** après Push GitHub).

---

## Prompt 1 : Sous-tranche 4.1a.1a — Contrats Socle Données, Priorité Nullable `'faible'` & `FieldType` (`15 ➔ 19`) (`src/contracts/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/contracts/ (0 octet runtime strict) + micro-garde de compilation `tsc --noEmit` (3 lignes sur consommateurs `PriorityCode`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Étendre les contrats purs socle dans `src/contracts/` (strictement `0` octet runtime en production) pour livrer les décisions `I.1` (priorité `'faible'` + `CanonicalRecord.priorityCode: PriorityCode | null`), `I.8` (`ReminderRule.dismissedAtMs?` / `snoozedUntilMs?`), `I.2` / `Solution 2` (`CoreRecordFacet`, `DeviceProfileEntry`, `DeviceProfileMap`), `D.4` (`FieldType` `15 ➔ 19` : `'url'`, `'email'`, `'phone'`, `'address'`) et `F.4` (`UserProfile.dismissedTemplateNotices?`), tout en maintenant immédiatement `npm run lint` (`tsc --noEmit`) vert à 100 %.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.1`, `I.2`, `I.8`) et `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §3, §4.1).
▸ Lire `/src/contracts/core.ts`, `/src/contracts/store.ts`, `/src/contracts/extensibility.ts` et `/src/__tests__/contractsZeroRuntime.test.ts`.
▸ Inspecter les seules lignes touchées par la nullabilité/`'faible'` de `PriorityCode` : `/src/data-engine/backupZipExporter.ts` (l. 70–78 & 333–337), `/src/renderer/workspaceViewBuilder.ts` (l. 344–352) et `/src/__tests__/uiPrimitivesBase.test.ts` (l. 242–255).

FICHIERS CIBLÉS (3 fichiers contrat + 2 micro-gardes de compilation + 1 fichier test)
1. MODIFIER `src/contracts/core.ts` (cible <= 160 lignes)
2. MODIFIER `src/contracts/store.ts` (cible <= 360 lignes)
3. MODIFIER `src/contracts/extensibility.ts` (cible <= 410 lignes, respecter le cap `LEGACY_STAGE3_COMPACTION_CAPS`)
4. MICRO-GARDE COMPILATION `tsc --noEmit` UNIQUEMENT (zéro logique métier anticipée) :
   - `src/data-engine/backupZipExporter.ts` (l. 71 : ajouter `faible: 'Faible'` ; l. 335 : garde `record.priorityCode ? ... : ''`)
   - `src/renderer/workspaceViewBuilder.ts` (l. 347–350 : ne créer/monter `prioBadge` que si `record.priorityCode !== null`)
   - `src/__tests__/uiPrimitivesBase.test.ts` (l. 245 : `Partial<Record<PriorityCode, string>>` jusqu'à ajout de la clé i18n `priority.faible` en `4.1b`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/contracts/core.ts` (0 octet runtime — types et interfaces uniquement) :
   • Étendre `PriorityCode` en union à 6 valeurs :
     `'faible' | 'normale' | 'important' | 'urgent' | 'critique' | 'super'`.
   • Étendre `ReminderRule` avec deux champs optionnels rétrocompatibles :
     - `readonly dismissedAtMs?: number | null;`
     - `readonly snoozedUntilMs?: number | null;`
   • Conserver strictement intacts tous les autres types existants (`UUIDv7`, `HlcTimestamp`, `SystemStatusCode`, `TimeMode`, `JsonObject`, etc.).

▸ 2. `src/contracts/store.ts` (0 octet runtime) :
   • Modifier `CanonicalRecord.priorityCode` :
     `readonly priorityCode: PriorityCode | null;` (reflète la possibilité de priorité vide/absente `I.1`, notamment lorsque la brique `priorites` est désactivée ou purgée).
   • Ajouter `CoreRecordFacet` :
     ```ts
     export interface CoreRecordFacet {
       readonly description?: string | null;
       readonly notes?: string | null;
     }
     ```
   • Ajouter les contrats de profils d'appareil nommés (`Solution 2`, distinct de `syncDeviceId`, stockés en map `app_global_preferences.payload.device_profiles`) :
     - `DeviceProfileEntry` : `{ readonly deviceProfileId: UUIDv7; readonly shortCode: string; readonly deviceName: string; readonly updatedAtMs: number; readonly prefs: Record<string, JsonValue>; }`
     - `DeviceProfileMap` : `Record<string, DeviceProfileEntry>`
     (harmoniser/lier proprement avec `DeviceProfileSnapshot` existant sans casser aucun import existant).

▸ 3. `src/contracts/extensibility.ts` (0 octet runtime) :
   • Étendre `FieldType` de `15` à `19` types en ajoutant exactement :
     `'url' | 'email' | 'phone' | 'address'`.
   • Ajouter sur `UserProfile` :
     `readonly dismissedTemplateNotices?: readonly string[];` (IDs de templates dont la notice de 1ʳᵉ ouverture a été masquée par l'utilisateur, `F.4`).
   • Ne pas compacter le code existant : préserver ou réduire le nombre de lignes multi-instructions.

▸ 4. Micro-gardes de compilation immédiate (`tsc --noEmit`) :
   • `src/data-engine/backupZipExporter.ts` : ajouter `faible: 'Faible'` dans `PRIORITY_FR` et sécuriser la lecture `record.priorityCode ? (PRIORITY_FR[record.priorityCode] ?? record.priorityCode) : ''` (l'enrichissement complet CSV/priorités personnalisées sera fait en Prompt `4.1a.6b`).
   • `src/renderer/workspaceViewBuilder.ts` : conditionner le montage de `prioBadge` à `if (record.priorityCode)` afin qu'un élément sans priorité (`null`) n'affiche aucun badge cassé.
   • `src/__tests__/uiPrimitivesBase.test.ts` : typer `expectedLabels` en `Partial<Record<PriorityCode, string>>` pour ne pas bloquer avant l'ajout des clés `fr.json` en `4.1b`.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ `src/contracts/` doit rester à **0 octet runtime** (zéro `const`, `let`, `var`, `function`, `class`, `enum` ; uniquement `import type` / `export type` / `interface`).
▸ Interdiction absolue de compacter plusieurs instructions par ligne ou de dépasser `180` caractères par ligne de code (`architectureCompactionGuard.ts`).
▸ Encadrer toute commande shell de test par `timeout -k 3 <N>s` et utiliser `scripts/runTestsSafe.mjs`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`tsc --noEmit` + `tsc -p tsconfig.worker.json --noEmit` : 0 erreur).
  2. `timeout -k 3 45s npm run test:guard` (0 violation DAG, 0 violation anti-compaction).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/contractsZeroRuntime.test.ts src/__tests__/uiPrimitivesBase.test.ts`.
▸ Vérifier qu'aucune valeur `APP_VERSION` n'a été modifiée (`v2.0.0.0`).

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer les ajouts de contrats et les résultats des contrôles, et fournir un message de commit GitHub prêt à copier (`feat(contracts): ...`).
````

---

## Prompt 2 : Sous-tranche 4.1a.1b — Contrats Capacités `E.2`, `BriquePlugin` (`Option M1` / `canArchiveRecords`), `CarnetBlueprint` (`F.1`) & `AppCommand` (`src/contracts/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/contracts/ (0 octet runtime strict)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Compléter les contrats purs de licences (`E.2`), de plugins/templates (`I.4`, `Option M1`, `canArchiveRecords()`, `CarnetBlueprint` source unique `F.1`) et de commandes transactionnelles (`I.4`, `I.6`, `I.7`, `I.8`) dans `src/contracts/` tout en maintenant `0` octet runtime et une rétrocompatibilité descendante totale sur les consommateurs existants.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.4`, `I.5`, `I.6`, `I.7`) et `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md` (l. 245–260 : `F.1`–`F.4`).
▸ Lire `/src/contracts/entitlements.ts`, `/src/contracts/plugins.ts` et `/src/contracts/commands.ts`.

FICHIERS CIBLÉS (3 fichiers contrat)
1. MODIFIER `src/contracts/entitlements.ts` (cible <= 160 lignes)
2. MODIFIER `src/contracts/plugins.ts` (cible <= 260 lignes)
3. MODIFIER `src/contracts/commands.ts` (cible <= 360 lignes)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/contracts/entitlements.ts` (0 octet runtime strict — ATTENTION : ne jamais déclarer de `const` runtime ici !) :
   • Ajouter dans le type `CapabilityId` (ou union de capacités `feature:*`) :
     - `'feature:no_ads'` (droit sans publicité, absent en `gratuit`, `trial` et `downgraded_readonly`, `E.2`) ;
     - `'feature:custom_formulas'` (formules libres utilisateur, `D.3`).
   • Déclarer le type littéral pur `AlwaysActiveBriqueId` recensant exactement les `12` briques socles obligatoires :
     `'wbs' | 'statuts' | 'filtres' | 'medias' | 'corbeille' | 'archivage' | 'annuaires' | 'ics' | 'deduplication' | 'progress-feedback' | 'tableur-impression-html' | 'interactive-entities'`.
     *(La constante runtime gelée `ALWAYS_ACTIVE_BRIQUE_IDS` sera créée dans `src/compute/moduleKeyUtils.ts` en Prompt `4.1a.2a` afin que `src/contracts/` conserve `0` octet runtime.)*

▸ 2. `src/contracts/plugins.ts` (0 octet runtime) :
   • Enrichir `BriquePlugin` (champs optionnels 100 % rétrocompatibles, `Option I.4-A` & `Option M1`) :
     - `readonly allowMultipleInstances?: boolean;`
     - `canArchiveRecords?(): boolean;`
   • Enrichir `BriqueMountContext` :
     - `readonly instanceId?: string;` (format `'<briqueId>:<uuidv7>'` lorsque `allowMultipleInstances === true`).
   • Mettre à jour `BriquePlugin.purgeZeroTrace` en signature rétrocompatible :
     - `purgeZeroTrace(carnetId: UUIDv7, instanceId?: string): Promise<void>;`
   • Enrichir `CarnetBlueprint` (source unique officielle `F.1`, tous les nouveaux champs optionnels pour rétrocompatibilité) :
     - `readonly defaultCategoryId?: string | null;`
     - `readonly defaultVisibleFieldIds?: readonly string[];`
     - `readonly defaultFields?: readonly FieldDefinition[];`
     - `readonly defaultStatus?: SystemStatusCode;`
     - `readonly defaultPriority?: PriorityCode | null;`
     - `readonly hideCompletedByDefault?: boolean;`
     - `readonly hideArchivableByDefault?: boolean;`
     - `readonly hideRecurrencesByDefault?: boolean;`
     *(Importer les types manquants `PriorityCode`, `SystemStatusCode`, `FieldDefinition` exclusivement via `import type`.)*

▸ 3. `src/contracts/commands.ts` (0 octet runtime) :
   • Sur la commande `brique.enable` : ajouter `readonly instanceId?: string;` et `readonly instanceLabel?: string;`.
   • Sur la commande `brique.purge_zero_trace` : ajouter `readonly instanceId?: string;`.
   • Sur la commande `record.propagate_wbs` : ajouter `readonly deltaDays?: number;` (décalage calendaire `DST`-safe en jours, préféré à `deltaMs` pour les changements d'heure, `I.6`).
   • Sur la commande `record.update` : ajouter :
     - `readonly skipReopenAncestors?: boolean;` (opt-out de la réouverture automatique d'ancêtres `'termine'`/`'archivable'`, `I.6`) ;
     - `readonly preserveUpdatedAtMs?: boolean;` (utilisé par les acquittements/reports de rappels pour ne pas fausser « Modifié le », `I.8`).
   • Sur la commande `record.complete_recurrence` : ajouter `readonly cloneSubtree?: boolean;` (clonage paresseux du sous-arbre WBS d'une série récurrente, `I.7`).

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ `src/contracts/` strictement à **0 octet runtime** (uniquement `import type`, `export type`, `interface`).
▸ Aucune ligne `> 180` caractères et `0` ligne multi-instructions.
▸ Encadrer toute commande shell de test par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (0 erreur main + worker).
  2. `timeout -k 3 45s npm run test:guard` (0 violation).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/contractsZeroRuntime.test.ts`.
▸ Vérifier qu'aucun fichier hors `src/contracts/` n'a été cassé par les champs optionnels.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, lister les extensions de contrats ajoutées, indiquer le statut des vérifications et fournir le message de commit GitHub prêt à copier (`feat(contracts): ...`).
````

---

## Prompt 3 : Sous-tranche 4.1a.1c — Scission `workers.ts ➔ workerQueries.ts`, `PaginatedRecordsQuery` (`I.3`), `ComputeIdlePolicy` (`Option A`) & Nouveaux RPC (`src/contracts/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/contracts/ (0 octet runtime strict) + tests de garde-fou contrat/compaction
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Scinder préventivement `src/contracts/workers.ts` en créant le sous-module frère `src/contracts/workerQueries.ts`, enrichir `PaginatedRecordsQuery` (`I.3`), ajouter `ComputeIdlePolicy` (`Option A`) et déclarer les nouveaux contrats RPC `DataWorker` / `ComputeWorker` nécessaires à `4.1a` (`get_record_by_recurrence_origin_key`, `instanceId?` sur `purge_brique_facet`, `preserveUpdatedAtMs?` sur `upsert_record`, `expand_recurrences`), tout en préservant 100 % la rétrocompatibilité des imports existants et en abaissant le cap anti-compaction de `workers.ts`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.3`, `I.4`, `I.7`, `I.8`) et `/regles-evolutions/Plan_Etape_4_DAG_Et_Tranches.md` (§2.1 : `4.1a.1`, `4.1a.3`, `4.1a.7`).
▸ Lire `/src/contracts/workers.ts`, `/src/contracts/index.ts`, `/src/contracts/aiPilot.ts`, `/src/__tests__/contractsZeroRuntime.test.ts` et `/src/__tests__/architectureCompactionGuard.ts` (l. 30–65).

FICHIERS CIBLÉS (3 fichiers contrat + 2 fichiers test/guard)
1. CRÉER `src/contracts/workerQueries.ts` (cible <= 220 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
2. MODIFIER `src/contracts/workers.ts` (aéré, <= 340 lignes, 0 ligne multi-instructions, ré-exporte `export type * from './workerQueries.ts'`)
3. MODIFIER `src/contracts/index.ts` (ajouter `export type * from './workerQueries.ts'`)
4. MODIFIER `src/__tests__/contractsZeroRuntime.test.ts` (`EXPECTED_CONTRACT_FILES` mis à jour de `9` à `10` fichiers incluant `'workerQueries.ts'`)
5. MODIFIER `src/__tests__/architectureCompactionGuard.ts` (retirer ou abaisser à `{ maxMultiStmtLines: 0, maxOverlongLines: 0, ... }` l'entrée héritée de `src/contracts/workers.ts` si totalement aérée)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/contracts/workerQueries.ts` (0 octet runtime) :
   • Déplacer/définir proprement `PaginatedRecordsPage` et enrichir `PaginatedRecordsQuery` (`I.3`) de façon 100 % rétrocompatible (tous les nouveaux filtres optionnels) :
     - Conservés : `ownerCarnetId: UUIDv7 | null`, `kind?`, `parentId?`, `includeArchived?`, `includeTrashed?`, `searchQuery?`, `statusFilter?`, `limit: number`, `offset: number`.
     - Nouveaux champs optionnels `I.3` :
       • `readonly carnetIds?: readonly UUIDv7[];` (recherche/vues multi-carnets ou Méta-Carnet)
       • `readonly tableId?: UUIDv7 | null;` (filtrage table interne)
       • `readonly excludeStatuses?: readonly SystemStatusCode[];` (masquage indépendant `'termine'` / `'archivable'`)
       • `readonly priorityFilter?: readonly (PriorityCode | 'none')[];`
       • `readonly categoryIds?: readonly string[];`
       • `readonly dateRange?: { readonly field: 'start' | 'due' | 'end' | 'any'; readonly fromIso?: string | null; readonly toIso?: string | null };`
       • `readonly hasReminders?: boolean;`
       • `readonly onlyRecurring?: boolean;`
       • `readonly onlyVaultScope?: boolean;`
       • `readonly vaultLocked?: boolean;` (bloque la recherche texte sur éléments coffrés sans fuite)
       • `readonly sortBy?: 'rank' | 'title' | 'start_local' | 'due_local' | 'priority' | 'status' | 'created_at' | 'updated_at';`
       • `readonly sortDirection?: 'asc' | 'desc';`
   • Définir `ComputeIdlePolicy = 'immediate' | 'interactive'` (`Option A` : `0 ms` immédiat pour tâches lourdes ponctuelles, `3 000 ms` interactif pour navigation calendaire).
   • Définir les contrats purs du calcul de récurrences dans `ComputeWorker` :
     - `RecurrenceEndRule` : `{ readonly kind: 'never' } | { readonly kind: 'until_date'; readonly untilIso: string } | { readonly kind: 'max_occurrences'; readonly maxCount: number } | { readonly kind: 'after_duration'; readonly amount: number; readonly unit: 'days' | 'weeks' | 'months' | 'years' }`.
     - `RecurrenceRuleSpec` : fréquence (`'daily' | 'weekly' | 'monthly' | 'yearly'`), `interval`, `byWeekdays?`, `byMonthDay?`, `nthWeekday?`, `endRule?`, `excludedOriginDates?`, `maxWindowOccurrences?`.
     - `VirtualOccurrenceSlot` : `{ readonly seriesRecordId: UUIDv7; readonly originDate: string; readonly occIdx: number; readonly originKey: string; readonly startLocal: string; readonly endLocal: string | null; readonly dueLocal: string | null }`.
     - `ComputeRecurrenceExpandInput` : `{ readonly seriesRecords: readonly CanonicalRecord[]; readonly windowStartIso: string; readonly windowEndIso: string; readonly maxOccurrencesPerSeries?: number }`.
     - `ComputeRecurrenceExpandOutput` : `{ readonly occurrences: readonly VirtualOccurrenceSlot[]; readonly truncatedSeriesIds: readonly UUIDv7[] }`.

▸ 2. `src/contracts/workers.ts` (0 octet runtime) :
   • Ré-exporter `export type * from './workerQueries.ts';` en tête/pied pour garantir qu'aucun consommateur existant important `PaginatedRecordsQuery` depuis `contracts/workers.ts` ne soit cassé.
   • Étendre `DataWorkerRequest` et `DataWorkerSuccessResponse` (vérifier qu'un `switch` exhaustif dans `data.worker.ts` ou `compute.worker.ts` continue de compiler — ATTENTION : si `data.worker.ts` ou `compute.worker.ts` possède un `const exhaustive: never = request;`, ajouter uniquement les champs optionnels sur les RPC existants OU un `case` de renvoi propre `NOT_IMPLEMENTED` uniquement si nécessaire ; **meilleure approche 100 % DAG-propre** : déclarer les types `GetRecordByRecurrenceOriginKeyRequest/Response` et `ExpandRecurrencesComputeRequest/Response` dans `workerQueries.ts`, et ajouter `instanceId?: string` sur `purge_brique_facet` + `preserveUpdatedAtMs?: boolean` sur `upsert_record` dans `workers.ts`, puis raccorder les deux nouveaux membres d'union `get_record_by_recurrence_origin_key` et `expand_recurrences` dans `workers.ts` dès leurs Prompts respectifs `4.1a.3` et `4.1a.7` — ainsi **ZERO fichier hors `src/contracts/`** n'est touché et `npm run lint` passe à 100 % !).
   • Aérer entièrement `src/contracts/workers.ts` (1 propriété par ligne, zéro ligne multi-instructions, zéro ligne `> 180` car.).

▸ 3. `src/contracts/index.ts`, `contractsZeroRuntime.test.ts` & `architectureCompactionGuard.ts` :
   • Ajouter `export type * from './workerQueries.ts';` dans `src/contracts/index.ts`.
   • Mettre à jour `EXPECTED_CONTRACT_FILES` (`9 ➔ 10` fichiers) dans `src/__tests__/contractsZeroRuntime.test.ts`.
   • Retirer `'src/contracts/workers.ts'` de `LEGACY_STAGE3_COMPACTION_CAPS` (ou abaisser son plafond à `0/0`) dans `src/__tests__/architectureCompactionGuard.ts` une fois le fichier entièrement aéré.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ `src/contracts/` = 0 octet runtime vérifié par `contractsZeroRuntime.test.ts`.
▸ Zéro ligne compactée dans `workerQueries.ts` et `workers.ts`.
▸ Encadrer toute commande shell par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (0 erreur).
  2. `timeout -k 3 45s npm run test:guard` (0 violation, cliquet anti-compaction abaissé).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/contractsZeroRuntime.test.ts`.
▸ Vérifier que `src/contracts/aiPilot.ts` (`QueryRecordsRequest`) hérite sans erreur des nouveaux champs de `PaginatedRecordsQuery`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la scission `workers.ts ➔ workerQueries.ts`, les résultats des tests et le message de commit GitHub prêt à copier (`refactor(contracts): ...`).
````

---

## Prompt 4 : Sous-tranche 4.1a.2a — Moteurs Purs `dateTimeMath.ts`, `reminderMath.ts` & `moduleKeyUtils.ts` (`src/compute/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/compute/ (moteurs purs sans DOM, sans SQLite, sans réseau) + test dédié & liste blanche DAG
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter dans `src/compute/` trois moteurs purs, déterministes et sans dépendance DOM :
1. `dateTimeMath.ts` : calculs calendaires et fuseaux `DST`-safe (`I.6`) ;
2. `reminderMath.ts` : évaluation pure des rappels multi-délais avec `09:00` par défaut sur `date_only`, exclusions de statuts, `dismissedAtMs` et `snoozedUntilMs` (`I.8`) ;
3. `moduleKeyUtils.ts` : source unique runtime des identifiants multi-instances `Option M1`, des `12` briques `alwaysActive`, des facettes non purgeables et des garde-fous Fail-Closed (`I.4`, `I.5`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.4`, `I.5`, `I.6`, `I.8`) et `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §4.1, §4.2, §6).
▸ Lire `/src/contracts/core.ts`, `/src/contracts/entitlements.ts`, `/src/contracts/store.ts` et `/src/__tests__/architectureGuard.test.ts` (l. 155–180 & autour de `1150–1175` pour la liste blanche DAG `data-engine -> compute`).
▸ Lire `/package.json` (l. 1–35 pour le câblage des scripts `test` et `test:domain`).

FICHIERS CIBLÉS (3 nouveaux modules `src/compute/` + 1 test dédié + 2 câblages guard/package)
1. CRÉER `src/compute/dateTimeMath.ts` (cible 180–280 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
2. CRÉER `src/compute/reminderMath.ts` (cible 160–260 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
3. CRÉER `src/compute/moduleKeyUtils.ts` (cible 120–200 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
4. CRÉER `src/__tests__/computeTimeAndModules.test.ts` (tests complets + 3 catégories négatives)
5. MODIFIER `src/__tests__/architectureGuard.test.ts` (ajouter `'src/compute/moduleKeyUtils.ts'` dans la liste blanche unidirectionnelle `data-engine -> compute`, sans dépasser `1 470` lignes)
6. MODIFIER `package.json` (ajouter `src/__tests__/computeTimeAndModules.test.ts` aux scripts `test` et `test:domain` via `replace_file_content` uniquement)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/compute/dateTimeMath.ts` (zéro DOM, zéro dépendance externe, `Intl.DateTimeFormat` natif) :
   • `parseIsoDateParts(iso: string)` : valide strictement `YYYY-MM-DD` (et `YYYY-MM-DDTHH:mm[:ss]`), rejette les dates impossibles (`2026-02-30`, `2026-13-01`, mois `00`).
   • `isLeapYear(year: number): boolean` & `daysInMonth(year: number, month1: number): number`.
   • `addCalendarDays(isoDate: string, deltaDays: number): string | null` : arithmétique pure en UTC sans dérive d'heure d'été/hiver (`2026-03-28 + 2 jours === '2026-03-30'`).
   • `addCalendarMonths(isoDate: string, deltaMonths: number): string | null` : bornage propre fin de mois (`2026-01-31 + 1 mois === '2026-02-28'`, `2028-01-31 + 1 mois === '2028-02-29'`).
   • `shiftLocalIso(iso: string | null, delta: { readonly deltaDays?: number; readonly deltaMs?: number }): string | null` :
     - Si `iso` est `YYYY-MM-DD` (`date_only`) et `deltaDays` fourni : utilise `addCalendarDays` (conserve le format `YYYY-MM-DD`).
     - Si `iso` est `YYYY-MM-DDTHH:mm[:ss]` et `deltaDays` fourni : décale la partie date via `addCalendarDays` **en conservant exactement l'heure murale `HH:mm[:ss]`** (résistant aux transitions DST printemps/automne `Europe/Paris` et `America/New_York` !).
     - Si seul `deltaMs` est fourni (rétrocompatibilité) : décale proprement sans produire `Invalid Date`.
   • `localIsoToUtcMs(localIso: string | null, timeZone?: string | null): number | null` :
     - Résout l'horodatage UTC exact pour un fuseau IANA (`Europe/Paris`, `UTC`, etc.) via `Intl.DateTimeFormat(..., { timeZone })` avec convergence itérative (`2` passes max) pour gérer correctement les transitions DST (printemps : heure inexistante décalée proprement vers l'heure valide suivante ; automne : résolution déterministe sans NaN).
     - Pour `date_only` (`YYYY-MM-DD`), accepte un paramètre optionnel `defaultTimeOfDay = '00:00:00'` (et `'09:00:00'` depuis `reminderMath.ts`).
     - Si `timeZone` invalide ou inconnu : repli propre sans exception non gérée (`null` ou UTC documenté).

▸ 2. `src/compute/reminderMath.ts` (`I.8`, pur et déterministe) :
   • Constante `DEFAULT_DATE_ONLY_REMINDER_TIME = '09:00:00'`.
   • Constante `REMINDER_EXCLUDED_STATUSES: ReadonlySet<SystemStatusCode> = new Set(['termine', 'archivable', 'supprime'])`.
   • `resolveReminderAnchorIso(record, rule)` : choisit `dueLocal` si `rule.anchor === 'due'` (ou par défaut si défini) sinon `startLocal` (avec repli documenté si l'ancre visée est `null` -> retourne `null`).
   • `computeReminderTriggerUtcMs(record, rule, options?: { readonly fallbackTimeZone?: string | null; readonly defaultDateOnlyTime?: string }) : number | null` :
     - Si `REMINDER_EXCLUDED_STATUSES.has(record.statusCode)` ou `record.deletedAt !== null` ou `record.trashedAtMs !== null` ou `record.archivedAtMs !== null` : retourne `null`.
     - Si `rule.dismissedAtMs !== null && rule.dismissedAtMs !== undefined` : retourne `null` (déjà marqué vu).
     - Si `typeof rule.snoozedUntilMs === 'number' && Number.isFinite(rule.snoozedUntilMs)` : retourne `rule.snoozedUntilMs` (report prioritaire).
     - Calcule l'ancre (`date_only` ➔ ancre à `09:00:00` locale via `dateTimeMath.localIsoToUtcMs`), puis applique l'offset (négatif ou positif : minutes, heures, jours calendaires, semaines, mois calendaires via `addCalendarMonths`/`addCalendarDays` avant conversion UTC pour rester `DST`-safe sur rappels multi-mois !).
   • `collectDueAndUpcomingReminders(records, nowMs, options?)` : retourne `{ dueNow: ReminderTriggerCandidate[]; nextTriggerAtMs: number | null }` trié de manière déterministe par `(triggerAtMs, recordId, ruleId)` afin d'alimenter un unique `setTimeout` dans `reminderScheduler.ts`.

▸ 3. `src/compute/moduleKeyUtils.ts` (`I.4`, `I.5`) :
   • `ALWAYS_ACTIVE_BRIQUE_IDS: readonly AlwaysActiveBriqueId[]` (`Object.freeze([...])` des `12` IDs exacts : `'wbs'`, `'statuts'`, `'filtres'`, `'medias'`, `'corbeille'`, `'archivage'`, `'annuaires'`, `'ics'`, `'deduplication'`, `'progress-feedback'`, `'tableur-impression-html'`, `'interactive-entities'`).
   • `PROTECTED_NON_PURGEABLE_FACET_KEYS: ReadonlySet<string>` (`'core'`, `'statuts'`, `'wbs'`, `'corbeille'`, `'archivage'`, `'medias'`, `'filtres'`, `'annuaires'`, `'ics'`, `'deduplication'`, `'progress-feedback'`, `'tableur-impression-html'`, `'interactive-entities'`).
   • `RESERVED_NATIVE_FACET_KEYS: ReadonlySet<string>` (`'core'`, `'statuts'`, `'priorites'`, `'categories'`, `'recurrences'`, `'durees'`, `'etats_personnalises'`).
   • `MULTI_INSTANCE_BRIQUE_IDS: ReadonlySet<string>` (ensemble extensible des briques multi-instanciables, incluant dès `4.1a` les identifiants multi-instances prévus : `'etats_personnalises'`, `'etiquettes'`, `'listes_choix'`, `'champs_libres'`, `'finance'`, `'checklists'`).
   • `parseBriqueModuleKey(rawKey: string): { readonly briqueId: string; readonly instanceId: string | null; readonly fullKey: string; readonly isValid: boolean }` :
     - Ex. `'priorites'` ➔ `{ briqueId: 'priorites', instanceId: null, fullKey: 'priorites', isValid: true }` ;
     - Ex. `'etats_personnalises:01950000-0000-7000-8000-000000000001'` ➔ `{ briqueId: 'etats_personnalises', instanceId: 'etats_personnalises:01950000-0000-7000-8000-000000000001', fullKey: '...', isValid: true }` ;
     - Tolère préfixe `'brique:'` dans un helper dédié `extractBriqueIdFromCapability(cap: string)` ;
     - Rejette chaîne vide, espaces, caractères non sûrs (`;`, `%`, `'`, `..`, `/`) ➔ `isValid: false`.
   • `buildBriqueInstanceKey(briqueId: string, instanceUuid: string): string` (valide les deux segments, lève une erreur explicite sinon).
   • `isAlwaysActiveBrique(keyOrId: string): boolean`, `isProtectedFacetKey(keyOrId: string): boolean`, `isMultiInstanceBrique(briqueId: string): boolean`, `assertPurgeableBriqueTarget(targetKey: string): { ok: true; briqueId: string; instanceId: string | null; facetKey: string } | { ok: false; reason: string }` (garde Fail-Closed réutilisable dans `recordsRepository.ts` ET `commandBusBriquesAndTrash.ts` : rejette clé invalide, rejette `ALWAYS_ACTIVE_BRIQUE_IDS`, rejette `PROTECTED_NON_PURGEABLE_FACET_KEYS`, rejette un `briqueId` nu si `isMultiInstanceBrique(briqueId)` sans `:<uuid>`).

RÈGLES DE QUALITÉ, TESTS NÉGATIFS OBLIGATOIRES & ANTI-GEL
▸ `src/__tests__/computeTimeAndModules.test.ts` doit couvrir :
  1. Passage heure d'été/hiver (`Europe/Paris` mars & octobre) sur `shiftLocalIso` et `localIsoToUtcMs` (l'heure murale `09:00` reste `09:00` après `+2` jours !), fin de mois `31 janv + 1 mois`, année bissextile `2028-02-29`.
  2. Rappels `date_only` à `09:00`, rappels multi-mois, exclusion `termine`/`archivable`/`supprime`, `dismissedAtMs` ignoré, `snoozedUntilMs` prioritaire, calcul exact de `nextTriggerAtMs`.
  3. **3 catégories de tests négatifs :**
     - Saisies invalides (`'2026-02-30'`, `'invalid'`, `NaN`, fuseau inconnu `'Mars/Phobos'`, clé module avec injection SQL `'priorites;DROP'`, chaîne vide) ;
     - Rejets Fail-Closed de `assertPurgeableBriqueTarget` (toutes les 12 `alwaysActive`, `'core'`, `'statuts'`, `'etats_personnalises'` nu sans `:uuid`, acceptation de `'etats_personnalises:<uuid>'` et de `'priorites'`) ;
     - Cycles / limites (rappel déjà expiré + rappel futur + `records` vide ➔ `nextTriggerAtMs: null`, zéro boucle infinie).
▸ Zéro compaction (`0` ligne multi-instructions, `0` ligne `> 180` car., `<= 26 Ko`).
▸ Encadrer les tests via `timeout -k 3` et `scripts/runTestsSafe.mjs`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint`
  2. `timeout -k 3 45s npm run test:guard`
  3. `timeout -k 3 60s npm run test:domain`
▸ Vérifier que `src/compute/` n'importe aucun autre compartiment hors `src/contracts/` et `src/compute/`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer les 3 moteurs purs créés et les résultats des tests, puis fournir le message de commit GitHub prêt à copier (`feat(compute): ...`).
````

---

## Prompt 5 : Sous-tranche 4.1a.2b — Moteur Pur de Recherche Booléenne `searchQueryMatcher.ts` (AST Linéaire, Zéro `eval()`, Anti-ReDoS) (`src/compute/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/compute/ (moteur pur sans DOM) + test dédié & liste blanche DAG
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Créer `src/compute/searchQueryMatcher.ts` (`I.3`) : un moteur pur de parsing et d'évaluation de recherche textuelle booléenne en temps strictement linéaire (`AND`, `OR`, `NOT` / `-`, guillemets `"phrase exacte"`, parenthèses bornées, désaccentuation Unicode `NFD` insensible à la casse), **sans `eval()`, sans `new Function()`, sans `new RegExp(userInput)`**, résistant aux entrées malveillantes (anti-ReDoS, plafond `<= 200` caractères et profondeur max `<= 10`), accompagné de `extractFts5SafeTerms()` pour le pré-filtrage SQLite `FTS5` de `recordsQueryEngine.ts`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.3`) et `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §6 — bornage `B1` & sécurité).
▸ Lire `/src/__tests__/architectureGuard.test.ts` (l. 160–175 pour la liste blanche DAG `data-engine -> compute`) et `/package.json` (`test` et `test:domain`).

FICHIERS CIBLÉS (1 nouveau module `src/compute/` + 1 test dédié + 2 câblages guard/package)
1. CRÉER `src/compute/searchQueryMatcher.ts` (cible 220–320 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
2. CRÉER `src/__tests__/searchQueryMatcher.test.ts` (tests exhaustifs + anti-ReDoS + 3 catégories négatives)
3. MODIFIER `src/__tests__/architectureGuard.test.ts` (ajouter `'src/compute/searchQueryMatcher.ts'` à la liste blanche `data-engine -> compute`)
4. MODIFIER `package.json` (ajouter `src/__tests__/searchQueryMatcher.test.ts` aux scripts `test` et `test:domain` via `replace_file_content` uniquement)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. Constantes de bornage (`B1`) dans `src/compute/searchQueryMatcher.ts` :
   • `MAX_SEARCH_QUERY_LENGTH = 200` (toute requête plus longue est tronquée proprement avant lexing avec drapeau `truncated: true`, jamais de crash).
   • `MAX_SEARCH_TOKENS = 64`.
   • `MAX_SEARCH_AST_DEPTH = 10`.
   • `normalizeSearchText(raw: string): string` : `raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()`.

▸ 2. Grammaire booléenne linéaire (parseur descendant récursif sans backtracking exponentiel) :
   • Tokens : `LPAREN '('`, `RPAREN ')'`, `AND` (mot-clé `AND` / `ET` en majuscules ou implicite entre deux termes contigus), `OR` (mot-clé `OR` / `OU` en majuscules), `NOT` (mot-clé `NOT` / `NON` en majuscules ou préfixe `-terme` / `-"phrase"`), `PHRASE` (`"..."` — guillemet non fermé toléré jusqu'à la fin de chaîne), `TERM` (mot normalisé).
   • Précédence standard : `NOT` > `AND` (explicite ou implicite) > `OR`.
   • AST typé exporté (`SearchAstNode` : `term | phrase | not | and | or`).
   • `compileSearchQuery(rawQuery: string): CompiledSearchQuery` :
     - Retourne `{ raw, normalized, ast: SearchAstNode | null, isEmpty, isSimpleFtsCompatible, positiveTerms, truncated }`.
     - `isSimpleFtsCompatible` vaut `true` uniquement si la requête ne contient que des termes simples / `AND` implicite sans `OR`, `NOT`, `-` ni parenthèses (permet à `recordsQueryEngine.ts` d'emprunter la voie `1` FTS5 directe `I.3`).
     - Parenthèses déséquilibrées (`((impot`, `facture))`) ou opérateurs orphelins (`AND OR`, `NOT`, `""`) : **jamais d'exception levée**, repli gracieux déterministe (termes valides conservés ou `ast: null` si vide).
   • `matchesCompiledSearch(compiled: CompiledSearchQuery, haystack: string | readonly (string | null | undefined)[]): boolean` :
     - Évaluation pure par `String.prototype.includes()` sur texte normalisé `NFD` (**zéro `new RegExp()`**, complexité linéaire garantie).
     - Si `compiled.isEmpty` ou `compiled.ast === null` : retourne `true`.
   • `extractFts5SafeTerms(compiled: CompiledSearchQuery): readonly string[]` :
     - Extrait les termes positifs sûrs (alphanumériques normalisés, sans opérateurs SQL/FTS5 spéciaux `*`, `"`, `^`, `:`, `;`) utilisables en pré-filtre SQLite FTS5 avant raffinage `matchesCompiledSearch`.

RÈGLES DE QUALITÉ, TESTS NÉGATIFS OBLIGATOIRES & ANTI-GEL
▸ `src/__tests__/searchQueryMatcher.test.ts` doit couvrir :
  1. Cas nominaux : mot simple, accents (`"échéance"` matche `"Echeance"`), `"phrase exacte"`, `AND` implicite et explicite, `OR`, `NOT` / `-terme`, parenthèses `(impot OR urssaf) -paye`, priorité `NOT > AND > OR`, `extractFts5SafeTerms`.
  2. **3 catégories de tests négatifs :**
     - Saisies invalides / malformées : chaîne vide, espaces seuls, `""`, `(((((`, `))))`, `AND OR NOT`, `-`, caractères spéciaux SQL/regex `(a+)+$`, `.*`, `' OR 1=1 --` ;
     - Anti-ReDoS & bornage `B1` : chaîne de `10 000` caractères avec `500` parenthèses imbriquées compilée et évaluée en `< 20 ms` (`truncated === true`, profondeur respectée, zéro stack overflow) ;
     - Étanchéité : `matchesCompiledSearch` avec tableau de champs contenant `null`/`undefined`/chaînes vides, et immutabilité de l'objet compilé réutilisé sur plusieurs appels successifs.
▸ Zéro compaction (`0` ligne multi-instructions, `0` ligne `> 180` car.).

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint`
  2. `timeout -k 3 45s npm run test:guard`
  3. `timeout -k 3 60s npm run test:domain`

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer le moteur `searchQueryMatcher.ts` et les résultats des tests, puis fournir le message de commit GitHub prêt à copier (`feat(compute): ...`).
````

---

## Prompt 6 : Sous-tranche 4.1a.3 — Moteur de Récurrences `recurrenceEngine.ts` & `ComputeWorker` `Option A` (`src/compute/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/compute/ (Worker paresseux + moteur pur) + contrat RPC `ComputeWorker`
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Transplanter et moderniser en TypeScript pur v2 le moteur de récurrences dans `src/compute/recurrenceEngine.ts` (sans jamais importer `/reference_historique_v1/`), le câbler en chargement paresseux `await import('./recurrenceEngine.ts')` dans `src/compute/compute.worker.ts`, et appliquer l'**Option A** (`DEFAULT_COMPUTE_IDLE_TERMINATE_MS = 3_000` + `idlePolicy?: 'immediate' | 'interactive'`) dans `src/compute/computeWorkerClient.ts`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Plan_Etape_4_DAG_Et_Tranches.md` (§2.1 : `4.1a.3`) et `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.7`, `I.12`).
▸ Consulter en lecture ciblée (par fenêtre de 150–250 lignes, **jamais d'import**) les algorithmes de référence dans `/reference_historique_v1/src/domain/recurrenceMath.ts` (l. 30–255 et 490–720) et `/reference_historique_v1/src/domain/recurrenceEngine.ts` (l. 45–90 et 370–560) pour respecter la fidélité métier des fréquences et des `3` limites de fin.
▸ Lire `/src/contracts/workerQueries.ts`, `/src/contracts/workers.ts`, `/src/compute/dateTimeMath.ts`, `/src/compute/compute.worker.ts`, `/src/compute/computeWorkerClient.ts` et `/src/__tests__/computeWorker.test.ts`.

FICHIERS CIBLÉS (3 fichiers `src/compute/` + 1 ajout union contrat + tests)
1. CRÉER `src/compute/recurrenceEngine.ts` (cible 280–400 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }` — si le code aéré approche `430` lignes, scinder immédiatement en `recurrenceMath.ts` + `recurrenceEngine.ts` en dérogation `+1` fichier)
2. MODIFIER `src/contracts/workers.ts` (ajouter l'unique cas `'expand_recurrences'` dans `ComputeWorkerRequest` et `ComputeWorkerSuccessResponse` — 0 octet runtime)
3. MODIFIER `src/compute/compute.worker.ts` (cible <= 430 lignes : handler paresseux `await import('./recurrenceEngine.ts')`, zéro import statique en tête)
4. MODIFIER `src/compute/computeWorkerClient.ts` (cible <= 520 lignes : `DEFAULT_COMPUTE_IDLE_TERMINATE_MS = 3_000`, `idlePolicy?: 'immediate' | 'interactive'`, méthode `expandRecurrences(...)`)
5. CRÉER `src/__tests__/recurrenceEngine.test.ts` + MODIFIER `src/__tests__/computeWorker.test.ts` + brancher `recurrenceEngine.test.ts` dans `package.json` (`test` et `test:domain`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/compute/recurrenceEngine.ts` (zéro DOM, zéro import v1, s'appuie sur `src/compute/dateTimeMath.ts`) :
   • `buildRecurrenceOriginKey(seriesRecordId: UUIDv7, originDate: string, occIdx: number): string` : format canonique déterministe `${seriesRecordId}|${originDate}|${occIdx}`.
   • `extractRecurrenceRule(record: CanonicalRecord): RecurrenceRuleSpec | null` : lecture défensive depuis `record.facets.recurrences` (tolère les anciens formats partiels sans crash).
   • Calcul des `3` limites facultatives de fin (`RecurrenceEndRule`) :
     1. `'until_date'` : arrêt strict dès que `originDate > untilIso` ;
     2. `'max_occurrences'` : arrêt strict dès `occIdx >= maxCount` (borné `>= 1`) ;
     3. `'after_duration'` : calcul de la date limite depuis la date de départ (`days`, `weeks`, `months`, `years` via `addCalendarDays` / `addCalendarMonths`).
   • Fréquences prises en charge :
     - `'daily'` (tous les `interval` jours) ;
     - `'weekly'` (toutes les `interval` semaines, `byWeekdays` ISO `1..7` triés, plusieurs jours/semaine supportés) ;
     - `'monthly'` (jour fixe du mois avec bornage fin de mois `31 ➔ 28/29/30` OU `nthWeekday` ex. 1ᵉʳ lundi / dernier vendredi du mois) ;
     - `'yearly'` (date annuelle avec gestion bissextile `29 fév ➔ 28 fév` les années non bissextiles).
   • `expandRecurrenceWindow(input: ComputeRecurrenceExpandInput): ComputeRecurrenceExpandOutput` :
     - Exclut les séries supprimées (`deletedAt !== null`, `statusCode === 'supprime'`, `trashedAtMs !== null`), archivées (`archivedAtMs !== null`) ou sans date de départ valide ;
     - Respecte `excludedOriginDates` (occurrences déjà matérialisées, complétées ou détachées) ;
     - Préserve l'heure murale `HH:mm[:ss]` et la durée relative `(end - start)` / `(due - start)` sur chaque `VirtualOccurrenceSlot` ;
     - **Plafond dur anti-boucle infinie (`B1`) :** `MAX_OCCURRENCES_PER_SERIES = 400` (surchargeable par `maxOccurrencesPerSeries` borné `<= 1 000`) et compteur d'itérations max ; si tronqué, ajoute `series.id` dans `truncatedSeriesIds`.
   • `computeNextOccurrenceAfter(record: CanonicalRecord, afterOriginDate: string, currentOccIdx?: number): VirtualOccurrenceSlot | null` : calcule l'occurrence suivante après complétion (retourne `null` si une limite `RecurrenceEndRule` est atteinte).

▸ 2. `src/compute/compute.worker.ts` (chargement paresseux strict) :
   • Ajouter le cas `'expand_recurrences'` dans le routeur du contrôleur.
   • **INTERDICTION d'importer `recurrenceEngine.ts` en haut du fichier** : charger exclusivement via `const { expandRecurrenceWindow } = await import('./recurrenceEngine.ts');` au moment de l'appel (respecte la règle `0` octet chargé au boot si aucune récurrence).
   • Vérifier `AbortSignal` / annulation propre si applicable.

▸ 3. `src/compute/computeWorkerClient.ts` (`Option A` — discipline mémoire mobile) :
   • Passer `DEFAULT_COMPUTE_IDLE_TERMINATE_MS` de `30_000` (ou valeur actuelle) à **`3_000`** (`3 s` pour `interactive`).
   • Ajouter `readonly idlePolicy?: ComputeIdlePolicy;` sur `ComputeWorkerCallOptions` (défaut `'interactive'`).
   • Comportement `scheduleIdleTerminate` :
     - Quand toutes les requêtes en vol sont terminées (`pending.size === 0`) :
       • si toutes les requêtes du cycle utilisaient `'immediate'` (ou si la dernière option reçue est `'immediate'`), planifier la terminaison immédiate (`0 ms` / micro-tâche / `setTimeout(..., 0)` ou immédiat si aucune nouvelle requête n'entre) pour libérer instantanément la RAM après import/export/calcul ponctuel ;
       • si `'interactive'`, armer le timer à `idleTerminateMs` (`3 000 ms` par défaut), réinitialisé sur toute nouvelle requête.
   • Exposer la méthode typée `expandRecurrences(input: ComputeRecurrenceExpandInput, options?: ComputeWorkerCallOptions)`.
   • Mettre à jour les assertions de `src/__tests__/computeWorker.test.ts` impactées par le passage à `3 000 ms` et ajouter des tests couvrant `'immediate'` vs `'interactive'` + appel `expandRecurrences` via `structuredClone()`.

RÈGLES DE QUALITÉ, TESTS NÉGATIFS OBLIGATOIRES & ANTI-GEL
▸ `src/__tests__/recurrenceEngine.test.ts` doit couvrir :
  1. Quotidienne, hebdo multi-jours, mensuelle `31` + `nthWeekday` (dernier vendredi), annuelle `29 février` sur `2028 ➔ 2029 ➔ 2032`, les `3` limites `RecurrenceEndRule` (`until_date`, `max_occurrences`, `after_duration`), exclusion des dates déjà matérialisées (`excludedOriginDates`), `computeNextOccurrenceAfter` qui retourne `null` à la limite.
  2. **3 catégories de tests négatifs :**
     - Règle corrompue (`interval: 0` ou `-5`, date de départ invalide, `windowEndIso < windowStartIso`, `byWeekdays: []`) ➔ repli sûr sans boucle infinie ni exception ;
     - Plafond anti-saturation `B1` : série quotidienne sur fenêtre de `10` ans bornée proprement (`truncatedSeriesIds` renseigné, temps d'exécution `< 50 ms`) ;
     - Cycle `ComputeWorkerClient` : terminaison `idlePolicy: 'immediate'`, redémarrage transparent sur la requête suivante, annulation `AbortSignal` et `terminate()` propre sans timer orphelin (`try ... finally`).

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint`
  2. `timeout -k 3 45s npm run test:guard` (vérifier `0` fuite vers `reference_historique_v1`, `<= 600` l., `0` compaction)
  3. `timeout -k 3 60s npm run test:domain`

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer le moteur `recurrenceEngine.ts`, la politique `Option A` et les résultats des tests, puis fournir le message de commit GitHub prêt à copier (`feat(compute): ...`).
````

---

## Prompt 7 : Sous-tranche 4.1a.4 — Migration SQLite `user_version 1 ➔ 2` (`priority_code` Nullable + `'faible'` + `facets.core`) (`src/data-engine/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/data-engine/ (schéma SQLite & mappers) + test de migration
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Faire évoluer le Magasin Canonique SQLite de `user_version 1` à `user_version 2` (`I.1`, `I.2`) avec une migration incrémentale transactionnelle, idempotente et sans aucune perte de données : autoriser `records.priority_code = NULL` (par défaut `NULL`) et la valeur `'faible'` dans la contrainte `CHECK`, recréer proprement la table `records` (`34` colonnes) et ses `9` index + triggers `records_fts`, appeler le hook pré-migration `onBeforeMigration(1, 2)`, et aligner `recordMappers.ts` (`asStrOrNull` sur `priority_code`, lecture/écriture sûre de `facets.core`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.1`, `I.2`) et `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§3, §6 — migrations SQLite & `PRAGMA quick_check`).
▸ Lire intégralement `/src/data-engine/schemaDdl.ts`, `/src/data-engine/recordMappers.ts` et `/src/__tests__/storageSchema.test.ts`.
▸ Vérifier les lignes `259–290` de `/src/data-engine/data.worker.ts` pour confirmer l'appel pré-migration automatique lorsque `previousVersion < CURRENT_DB_SCHEMA_VERSION`.

FICHIERS CIBLÉS (2 fichiers `src/data-engine/` + 1 fichier test)
1. MODIFIER `src/data-engine/schemaDdl.ts` (cible <= 380 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
2. MODIFIER `src/data-engine/recordMappers.ts` (cible <= 320 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
3. MODIFIER `src/__tests__/storageSchema.test.ts` (ajout des tests de migration `1 ➔ 2` sur base v1 peuplée + tests négatifs)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/data-engine/schemaDdl.ts` :
   • Passer `CURRENT_DB_SCHEMA_VERSION = 2`.
   • Mettre à jour la définition DDL fraîche (`createSchemaV2` / `SCHEMA_TABLES_SQL`) pour que la table `records` définisse :
     `priority_code TEXT DEFAULT NULL CHECK (priority_code IS NULL OR priority_code IN ('faible','normale','important','urgent','critique','super'))`
     (en conservant strictement les `34` colonnes dans le même ordre et les `9` index + table virtuelle `records_fts` + triggers synchrones).
   • Implémenter la migration incrémentale `migrateSchemaV1ToV2(driver)` exécutée dans `initializeCanonicalDatabase` quand `currentVersion === 1` :
     1. Appeler `options.onBeforeMigration?.(1, 2)` **avant** toute altération DDL ;
     2. Dans une transaction SQLite atomique (`driver.transaction(...)`) :
        - Désactiver/supprimer proprement les triggers FTS dépendants de `records` avant le renommage ;
        - Créer `records_v2` avec les `34` colonnes exactes et le nouveau `CHECK` nullable + `'faible'` ;
        - Copier **intégralement** toutes les lignes de `records` vers `records_v2` en listant explicitement les `34` colonnes (zéro `SELECT *` fragile, conservation intacte des `priority_code` existants `'normale'`, `'important'`, `'urgent'`, `'critique'`, `'super'`) ;
        - `DROP TABLE records;` puis `ALTER TABLE records_v2 RENAME TO records;` ;
        - Recréer les `9` index de `records` (`CREATE INDEX IF NOT EXISTS ...`) ainsi que les triggers `records_fts` ;
        - Reconstruire/resynchroniser l'index `records_fts` (`INSERT INTO records_fts(records_fts) VALUES('rebuild');`) ;
        - Exécuter `PRAGMA user_version = 2;`.
     3. Après commit, exécuter `PRAGMA quick_check` (ou laisser la vérification de fin d'initialisation valider `'ok'`).
   • Garantir l'idempotence totale : ré-appeler `initializeCanonicalDatabase` sur une base déjà en `user_version = 2` est un no-op complet (`migrated: false`, `currentVersion: 2`, `0` écriture DDL destructive).
   • Conserver `PRAGMA foreign_keys = OFF;` (cohérent avec le contrat multi-appareils / tombstones).

▸ 2. `src/data-engine/recordMappers.ts` :
   • `VALID_PRIORITY_CODES` : ensemble des 6 valeurs `'faible' | 'normale' | 'important' | 'urgent' | 'critique' | 'super'`.
   • `normalizePriorityCode(raw: unknown): PriorityCode | null` :
     - Retourne `null` si `raw === null || raw === undefined || raw === '' || raw === 'null'` ;
     - Retourne la valeur normalisée si valide dans `VALID_PRIORITY_CODES` ;
     - Repli défensif propre (`null`) sur valeur inconnue (jamais de chaîne littérale `"null"` !).
   • Dans `rowToCanonicalRecord(row)` : remplacer `String(row.priority_code) as PriorityCode` par `normalizePriorityCode(row.priority_code)` (via `asStrOrNull` / validation stricte).
   • Dans `recordToUpsertParams(record)` : écrire `record.priorityCode ?? null` (jamais `'normale'` forcé si l'appelant passe `null`).
   • Garantir que `facets.core` (`CoreRecordFacet` : `{ description?, notes? }`) est préservé tel quel en lecture/écriture JSON sans écrasement ni perte des autres clés (`Unknown-Field Pass-Through`).

RÈGLES DE QUALITÉ, TESTS NÉGATIFS OBLIGATOIRES & ANTI-GEL
▸ `src/__tests__/storageSchema.test.ts` doit couvrir :
  1. Base neuve initialisée directement en `user_version = 2` : accepte `priority_code = NULL`, `'faible'`, `'normale'`, `'super'`, rejette `'invalide'` par `CHECK`.
  2. **Migration réelle `user_version 1 ➔ 2` sur base v1 peuplée** (créer manuellement le schéma v1 exact avec l'ancien `CHECK NOT NULL` + insérer des `spaces`, `records`, `links`, `sync_journal`, `records_fts`, fixer `PRAGMA user_version = 1`, puis lancer `initializeCanonicalDatabase`) :
     - Vérifier l'appel à `onBeforeMigration(1, 2)` ;
     - Vérifier `user_version === 2` et `quickCheckStatus === 'ok'` ;
     - Vérifier `0` perte de données sur les `34` colonnes, présence des `9` index sur `records`, bon fonctionnement de la recherche `records_fts` après migration ;
     - Insérer après migration un élément avec `priority_code = NULL` et un autre avec `priority_code = 'faible'`, puis vérifier `rowToCanonicalRecord` (`priorityCode === null`, jamais `"null"` !).
  3. **3 catégories de tests négatifs :**
     - Rejet SQLite `CHECK` sur `priority_code = 'critique_invalide'` ;
     - Rollback transactionnel si une erreur survient en cours de migration `1 ➔ 2` (la base reste intacte en `user_version = 1` sans table `records_v2` orpheline) ;
     - Idempotence : double appel `initializeCanonicalDatabase` sur v2 + base corrompue détectée avant migration (`quickCheck !== 'ok'`).
▸ Zéro compaction dans `schemaDdl.ts` et `recordMappers.ts`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint`
  2. `timeout -k 3 45s npm run test:guard`
  3. `timeout -k 3 90s npm run test:storage`

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la migration SQLite `1 ➔ 2`, les garde-fous et les résultats des tests, puis fournir le message de commit GitHub prêt à copier (`feat(storage): ...`).
````

---

## Prompt 8 : Sous-tranche 4.1a.5 — Scission `syncJournalWriter.ts ➔ hlcFieldMerger.ts` (CRDT Niveau 2 `spaces.payload`) & Patch Différentiel `spacesRepository.ts` (`src/data-engine/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/data-engine/ (CRDT HLC & persistance `spaces`) + test dédié
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Scinder préventivement `src/data-engine/syncJournalWriter.ts` en extrayant le moteur de fusion HLC dans `src/data-engine/hlcFieldMerger.ts` (`I.1`, `I.2`, `Solution 2`), étendre la fusion champ-par-champ aux **4 maps Niveau 2 de `spaces.payload`** (`device_profiles`, `acl`, `categoryOverrides`, `dismissedDuplicatePairs`), rendre `spacesRepository.ts` **strictement différentiel** sur `sync_journal` (`0` op si aucun champ métier n'a changé), et garantir la préservation des clés nullables légitimes (`priorityCode`, `customStatusId`, `customPriorityId`) ainsi que l'Option B anti-perte sur textes longs (`facets.core.description` / `notes`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.1`, `I.2`) et `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§3, §6 — CRDT HLC & rétrocompatibilité).
▸ Lire intégralement `/src/data-engine/syncJournalWriter.ts` et `/src/data-engine/spacesRepository.ts`.
▸ Lire `/package.json` (`test` et `test:storage`).

FICHIERS CIBLÉS (3 fichiers `src/data-engine/` dont 1 scission préventive + 1 test dédié + `package.json`)
1. CRÉER `src/data-engine/hlcFieldMerger.ts` (cible 220–340 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
2. MODIFIER `src/data-engine/syncJournalWriter.ts` (ramené à <= 320 lignes, ré-exporte les symboles publics de `hlcFieldMerger.ts` pour rétrocompatibilité totale des imports existants)
3. MODIFIER `src/data-engine/spacesRepository.ts` (cible <= 340 lignes : patch différentiel strict + `field_hlc` Niveau 2 sur les 4 maps)
4. CRÉER `src/__tests__/crdtFieldMerger.test.ts` + brancher dans `package.json` (`test` et `test:storage` via `replace_file_content` uniquement)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/data-engine/hlcFieldMerger.ts` :
   • Extraire et enrichir `KNOWN_NULLABLE_SCHEMA_KEYS` en ajoutant explicitement :
     - `'priorityCode'`, `'priority_code'` ;
     - `'facets.statuts.customStatusId'` ;
     - `'facets.priorites.customPriorityId'` ;
     (en conservant toutes les clés nullables déjà présentes : `parentId`, `startLocal`, `endLocal`, `dueLocal`, `archivedAtMs`, `trashedAtMs`, `recurrenceOriginKey`, etc.).
   • Définir `LEVEL2_MERGEABLE_SPACE_MAPS: ReadonlySet<string>` contenant exactement les `4` maps métier :
     `new Set(['device_profiles', 'acl', 'categoryOverrides', 'dismissedDuplicatePairs'])`.
   • Implémenter l'aplatissement/reconstruction Niveau 2 (`flattenSpacePayloadForHlc`, `unflattenSpacePayloadFromHlc`, `mergeSpacePayloadWithHlc`) :
     - Pour toute clé `mapKey` appartenant à `LEVEL2_MERGEABLE_SPACE_MAPS` dont la valeur est un objet plain `{ [entryKey]: entryValue }`, chaque sous-entrée est suivie et fusionnée indépendamment sous la clé HLC **`payload.${mapKey}.${entryKey}`** !
     - Exemple concret multi-appareils (`Solution 2`) : l'appareil A met à jour `payload.device_profiles.profA` à `HLC_1`, l'appareil B met à jour `payload.device_profiles.profB` à `HLC_2` (sans connaître `profA`) ➔ après fusion LWW Niveau 2, **les deux profils `profA` ET `profB` coexistent sans écrasement mutuel** ! Même comportement garanti pour `acl`, `categoryOverrides` et `dismissedDuplicatePairs`.
     - Une suppression volontaire d'une entrée de map Niveau 2 est représentée proprement par `null` dans le patch différentiel (ou tombstone clé HLC) et résolue par comparaison HLC stricte.
   • **Option B textes longs (`facets.core.description`, `facets.core.notes`) :**
     - Lors d'une fusion `mergeFieldMapsWithHlc`, si un champ texte long (`facets.core.description` ou `facets.core.notes`) arrive avec un HLC plus ancien, ne jamais écraser ; si un HLC concurrent arrive avec `undefined` (absent d'une ancienne version), ne jamais effacer la valeur locale (Pass-Through) ; seuls une valeur explicite `string` ou un effacement explicite `null` de HLC strictement supérieur (ou égal avec tie-breaker `deviceId` supérieur) gagnent.
   • Exposer `computeDifferentialPatch(beforeMap, afterMap)` comparant proprement par égalité structurelle canonique (`deepJsonEqual`, sans sensibilité à l'ordre des clés d'objet) afin de retourner `{ changed: boolean; patch: Record<string, JsonValue | null>; changedKeys: string[] }`.

▸ 2. `src/data-engine/syncJournalWriter.ts` :
   • Ré-exporter `KNOWN_NULLABLE_SCHEMA_KEYS`, `LEVEL2_MERGEABLE_SPACE_MAPS`, `mergeFieldMapsWithHlc`, `mergeSpacePayloadWithHlc`, `computeDifferentialPatch` depuis `./hlcFieldMerger.ts` afin de ne casser aucun import existant (`backupZipImporter.ts`, tests, etc.).
   • Maintenir strictement la propreté de `appendSyncOp`, `readSyncOpsSince`, `compactSyncJournal` sous `<= 320` lignes.

▸ 3. `src/data-engine/spacesRepository.ts` :
   • Dans `upsertSpace(driver, space, syncCtx)` :
     - Lors d'une mise à jour d'un `space` existant, aplatir l'état précédent et le nouvel état (incluant le Niveau 2 sur les `4` maps `LEVEL2_MERGEABLE_SPACE_MAPS`) et calculer le patch **strictement différentiel** via `computeDifferentialPatch` ;
     - **Zéro bruit sync (`!changed`) :** si aucun champ métier (`name`, `templateId`, `payload`, `deletedAt`, `unknownFields`) n'a réellement changé, **n'écrire aucune nouvelle ligne dans `sync_journal`** et retourner l'espace existant intact (sans gonfler `hlc_updated`) ;
     - Si au moins un champ a changé : ne mettre à jour `fieldHlc[k] = syncCtx.hlc` **que pour les clés réellement modifiées** (y compris `payload.device_profiles.<id>`, `payload.acl.<uid>`, etc.), et n'inscrire dans `sync_journal.patch_json` que ce delta strictement différentiel.
     - À la création (`!existing`), enregistrer les clés initiales (incluant Niveau 2) dans `fieldHlc` et l'opération initiale dans `sync_journal`.

RÈGLES DE QUALITÉ, TESTS NÉGATIFS OBLIGATOIRES & ANTI-GEL
▸ `src/__tests__/crdtFieldMerger.test.ts` doit couvrir :
  1. Fusion concurrente 2 appareils sur `device_profiles`, `acl`, `categoryOverrides` et `dismissedDuplicatePairs` (conservation des deux entrées + arbitrage LWW HLC sur une même sous-clé).
  2. Nullabilité légitime : `priorityCode: null` gagne si HLC supérieur, mais `priorityCode: undefined` (ancienne version) n'efface jamais la valeur locale ; même contrôle pour `facets.statuts.customStatusId` et `facets.priorites.customPriorityId`.
  3. `spacesRepository.upsertSpace` strictement différentiel : ré-enregistrer le même espace (même avec clés d'objet dans un ordre différent) génère **`0` nouvelle ligne `sync_journal`** ; modifier 1 entrée de `device_profiles` ne journalise que `payload.device_profiles.<id>` sans toucher `fieldHlc` des autres champs.
  4. **3 catégories de tests négatifs :**
     - Clé inconnue mise à `null` ou `undefined` (ne doit pas effacer un champ inconnu / Pass-Through) ;
     - Objet `vaultLocked: true` (refus de fusionner en clair un champ chiffré ou préservation de l'enveloppe) ;
     - Map Niveau 2 malformée (ex. `acl: "corrompu"` ou `device_profiles: [1, 2]` au lieu d'un objet) ➔ repli défensif sûr sans crash ni perte des autres champs.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint`
  2. `timeout -k 3 45s npm run test:guard`
  3. `timeout -k 3 90s npm run test:storage`

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la scission `hlcFieldMerger.ts`, le CRDT Niveau 2 et les résultats des tests, puis fournir le message de commit GitHub prêt à copier (`feat(storage): ...`).
````

---

## Prompt 9 : Sous-tranche 4.1a.6a — Scission `recordsRepository.ts ➔ recordsQueryEngine.ts` (Différentiel, `O(1)` Récurrences, Purge Fail-Closed & Recherche 3 Voies `I.3`) (`src/data-engine/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/data-engine/ (dépôt `records` & moteur de requêtes) + test stockage
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Scinder préventivement `src/data-engine/recordsRepository.ts` en créant `src/data-engine/recordsQueryEngine.ts`, puis livrer quatre fondations critiques de `4.1a` :
1. Moteur `queryRecordsPage` en **3 voies (`I.3`)** (SQL+FTS5 / SQL+`searchQueryMatcher` / RAM `vault_scope` avec étanchéité `vaultLocked`) supportant tous les filtres/tris de `PaginatedRecordsQuery` ;
2. Lecture `O(1)` `getRecordByRecurrenceOriginKey` via `idx_records_recurrence_origin` (`I.7`) ;
3. Écriture `upsertRecord` **strictement différentielle** sur `sync_journal` (`0` op si `!businessChanged`, défaut `priorityCode = null`, option `preserveUpdatedAtMs`) (`I.1`, `I.8`) ;
4. Garde **Fail-Closed** centralisée dans `purgeBriqueFacetZeroTrace` via `src/compute/moduleKeyUtils.ts` (`I.4`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.1`, `I.3`, `I.4`, `I.7`, `I.8`).
▸ Lire intégralement `/src/data-engine/recordsRepository.ts`, `/src/data-engine/hlcFieldMerger.ts`, `/src/compute/searchQueryMatcher.ts`, `/src/compute/moduleKeyUtils.ts` et `/src/contracts/workerQueries.ts`.
▸ Consulter `/src/__tests__/storageRepositories.test.ts` (par fenêtre ciblée, 888 l.).

FICHIERS CIBLÉS (2 fichiers `src/data-engine/` dont 1 scission préventive + 1 fichier test)
1. CRÉER `src/data-engine/recordsQueryEngine.ts` (cible 260–380 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
2. MODIFIER `src/data-engine/recordsRepository.ts` (ramené à <= 340 lignes, ré-exporte `queryRecordsPage` et `getRecordByRecurrenceOriginKey` depuis `./recordsQueryEngine.ts` pour rétrocompatibilité totale)
3. MODIFIER `src/__tests__/storageRepositories.test.ts` (ajouter les tests `I.3`, `I.4`, `I.7`, différentiel, `preserveUpdatedAtMs` et 3 catégories négatives, rester strictement `< 1 350` l.)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/data-engine/recordsQueryEngine.ts` :
   • `getRecordByRecurrenceOriginKey(driver: SqlStorageDriver, ownerCarnetId: UUIDv7 | null, originKey: string, opts?: { readonly includeDeleted?: boolean }): CanonicalRecord | null` :
     - Requête indexée `O(1)` ciblant `idx_records_recurrence_origin` (`WHERE recurrence_origin_key = ?` + filtre `owner_carnet_id` et `deleted_at IS NULL` sauf `includeDeleted`).
     - Rejette proprement (`null`) si `originKey.trim().length === 0`.
   • `queryRecordsPage(driver: SqlStorageDriver, query: PaginatedRecordsQuery): PaginatedRecordsPage` — **Architecture 3 voies (`I.3`)** :
     - Bornage strict pagination : `limit` borné dans `[1, 500]` (les appels UI/QueryBus bornent à `30..80`), `offset >= 0`.
     - Filtres SQL paramétrés (`?`, zéro concaténation d'entrée utilisateur !) :
       • `ownerCarnetId` OU `carnetIds` (`IN (?, ...)`, si `carnetIds` vide `[]` ➔ page vide immédiate) ;
       • `kind`, `tableId` (`kind = 'tbl_' || tableId`), `parentId` (`IS NULL` si `null`, `= ?` si UUID) ;
       • `includeArchived` (par défaut `false` : `archived_at_ms IS NULL`), `includeTrashed` (par défaut `false` : `trashed_at_ms IS NULL AND status_code != 'supprime'`) ;
       • `statusFilter` (`IN (...)`) et `excludeStatuses` (`NOT IN (...)`) ;
       • `priorityFilter` (gère `'none'` ➔ `priority_code IS NULL` combiné par `OR` aux valeurs `'faible'..'super'`) ;
       • `dateRange` (`field: 'start' | 'due' | 'end' | 'any'`, bornes `fromIso` / `toIso`) ;
       • `hasReminders` (`reminders_json != '[]'`), `onlyRecurring` (`facets_json LIKE '%"recurrences"%'` vérifié finement), `onlyVaultScope` (`vault_scope IS NOT NULL`) ;
       • `categoryIds` (filtrage sur `facets.categories` / `categoryId`).
     - Tris sûrs via table de correspondance statique (`sortBy` + `sortDirection` `'asc' | 'desc'`, avec tie-breaker déterministe `id ASC`) ; pour `priority`, ordre métier exact (`super > critique > urgent > important > normale > faible > NULL`).
     - **3 voies pour `searchQuery` :**
       • *Voie 1 (FTS5 directe) :* si `compiled.isSimpleFtsCompatible && !hasVaultCandidates` et pas de filtre purement RAM, exécute la jointure `records_fts MATCH ?` (termes échappés via `extractFts5SafeTerms`, jamais de syntaxe brute utilisateur passée à FTS5 !).
       • *Voie 2 (SQL + `searchQueryMatcher`) :* si requête booléenne (`OR`, `NOT`, `-`, parenthèses, `"phrase"`) ou `categoryIds` / `onlyRecurring` : charge les candidats filtrés SQL (en pré-filtrant FTS5 uniquement s'il n'y a pas de `OR`/`NOT` racine bloquant), puis applique `matchesCompiledSearch(compiled, [r.title, r.facets.core?.description, r.facets.core?.notes])` en RAM avant tri et découpage `slice(offset, offset + limit)` avec `totalCount` exact.
       • *Voie 3 (étanchéité `vault_scope`) :* si `query.vaultLocked === true` ET `searchQuery` non vide : **exclut strictement tout élément `vaultScope !== null`** des résultats de recherche textuelle (zéro fuite d'information, même sur le titre ou la présence de texte).

▸ 2. `src/data-engine/recordsRepository.ts` :
   • `upsertRecord(driver, record, syncCtx, options?: { readonly preserveUpdatedAtMs?: boolean })` :
     - Défaut sur `priorityCode` : `record.priorityCode ?? null` (ne force plus `'normale'` !).
     - Si le `record` existe déjà : calcule le patch **strictement différentiel** (colonnes métier + clés `facets.<briqueId>` modifiées) via `computeDifferentialPatch` (`hlcFieldMerger.ts`).
     - **Zéro bruit sync :** si `!changed`, ne crée aucune ligne dans `sync_journal` et retourne l'enregistrement existant sans modifier `hlcUpdated`.
     - Si `changed` : met à jour `fieldHlc` uniquement sur les clés modifiées, journalise uniquement le patch différentiel dans `sync_journal`, et respecte `options?.preserveUpdatedAtMs === true` (conserve `existing.updatedAtMs` au lieu d'écraser avec `syncCtx.nowMs` — `I.8`).
   • `purgeBriqueFacetZeroTrace(driver, carnetId, briqueIdOrInstanceId, syncCtx)` — **Garde Fail-Closed (`I.4`)** :
     - Appelle `assertPurgeableBriqueTarget(briqueIdOrInstanceId)` depuis `../compute/moduleKeyUtils.ts` : si `!check.ok`, lève immédiatement une `Error` explicite (code/message `VALIDATION_ERROR` / motif exact) **sans modifier aucune ligne SQLite**.
     - Ciblage strict d'instance : supprime uniquement `facets[check.facetKey]` et les clés `fieldHlc` correspondantes (`facets.${check.facetKey}` ou préfixe exact `facets.${check.facetKey}.`), **jamais** `LIKE '${briqueId}:%'` qui détruirait d'autres instances sœurs !
     - Cas spécial `'priorites'` (`check.briqueId === 'priorites'`) : remet atomiquement dans la même transaction `records.priority_code = NULL`, `fieldHlc.priorityCode = syncCtx.hlc` (pour tous les éléments du Carnet dont `priority_code IS NOT NULL`), et journalise le delta dans `sync_journal`.

RÈGLES DE QUALITÉ, TESTS NÉGATIFS OBLIGATOIRES & ANTI-GEL
▸ `src/__tests__/storageRepositories.test.ts` doit vérifier :
  1. `queryRecordsPage` sur les 3 voies : recherche simple FTS5, requête booléenne `(impot OR urssaf) -paye`, filtre `excludeStatuses: ['termine', 'archivable']`, `priorityFilter: ['none', 'faible']`, `dateRange`, `sortBy: 'priority'`, pagination exacte `totalCount`/`hasMore`/`nextOffset`.
  2. `getRecordByRecurrenceOriginKey` : retrouve en `O(1)` l'occurrence exacte et retourne `null` hors correspondance.
  3. `upsertRecord` différentiel : no-op ➔ `0` ligne ajoutée dans `sync_journal` ; `preserveUpdatedAtMs: true` ➔ `updatedAtMs` inchangé malgré modification de `reminders`.
  4. `purgeBriqueFacetZeroTrace` : purge `'priorites'` remet `priority_code = NULL` + `fieldHlc.priorityCode` ; purge `'etats_personnalises:<uuid1>'` laisse `'etats_personnalises:<uuid2>'` 100 % intact.
  5. **3 catégories de tests négatifs :**
     - Rejets Fail-Closed : purge de `'wbs'`, `'statuts'`, `'core'`, `'archivage'`, `'tableur-impression-html'`, `'interactive-entities'`, et `'etats_personnalises'` nu (sans `:uuid`) ➔ rejetés sans aucune altération DB ;
     - Étanchéité `vault_scope` : `queryRecordsPage({ searchQuery: 'secret', vaultLocked: true })` ne renvoie aucun élément coffré ;
     - Saisies invalides sur `searchQuery` (`'(((" OR AND * ^'`, injection SQL `'test" OR 1=1 --'`) ➔ `0` erreur SQLite FTS5, résultat sûr.
▸ Zéro compaction dans `recordsQueryEngine.ts` et `recordsRepository.ts`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint`
  2. `timeout -k 3 45s npm run test:guard`
  3. `timeout -k 3 90s npm run test:storage`

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la scission `recordsQueryEngine.ts`, les 3 voies `I.3`, la purge Fail-Closed `I.4` et les résultats des tests, puis fournir le message de commit GitHub prêt à copier (`feat(storage): ...`).
````

---

## Prompt 10 : Sous-tranche 4.1a.6b — Scission `backupZipImporter.ts ➔ backupZipMergeHelpers.ts` & Alignement `backupZipExporter.ts` (`I.1`, `I.2`, `facets.core`) (`src/data-engine/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/data-engine/ (import/export `.zip`) + tests & abaissement cliquet anti-compaction
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Scinder et aérer `src/data-engine/backupZipImporter.ts` (actuellement `523` l. / `31.7 Ko`, au-dessus du plafond cible `<= 26 Ko`) en créant le sous-module frère `src/data-engine/backupZipMergeHelpers.ts`, aligner l'import et l'export `.zip` sur `priorityCode` nullable / `'faible'` / priorités personnalisées (`I.1`), les textes longs `facets.core.{description,notes}` dans les CSV humains via `DataDictionary` (`I.2`) et la fusion Niveau 2 des `4` maps `spaces.payload` (`hlcFieldMerger.ts`), puis abaisser les plafonds hérités de compaction dans `architectureCompactionGuard.ts`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.1`, `I.2`).
▸ Lire `/src/data-engine/backupZipImporter.ts`, `/src/data-engine/backupZipExporter.ts`, `/src/data-engine/hlcFieldMerger.ts`, `/src/__tests__/backupZip.test.ts` et `/src/__tests__/architectureCompactionGuard.ts` (l. 30–65).

FICHIERS CIBLÉS (3 fichiers `src/data-engine/` dont 1 scission préventive + 2 fichiers test/guard)
1. CRÉER `src/data-engine/backupZipMergeHelpers.ts` (cible 220–320 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
2. MODIFIER `src/data-engine/backupZipImporter.ts` (ramené à <= 350 lignes, `< 22 Ko`, 0 ligne multi-instructions, 0 ligne `> 180` car.)
3. MODIFIER `src/data-engine/backupZipExporter.ts` (cible <= 410 lignes, `< 25 Ko`, libellés FR complets + résolution priorité personnalisée + mapping CSV `facets.core.{description,notes}`)
4. MODIFIER `src/__tests__/backupZip.test.ts` (tests round-trip `priorityCode: null` / `'faible'` / priorité personnalisée, `facets.core`, fusion Niveau 2 `device_profiles` / `acl` + négatifs)
5. MODIFIER `src/__tests__/architectureCompactionGuard.ts` (abaisser/retirer le cap hérité de `src/data-engine/backupZipImporter.ts` et abaisser celui de `backupZipExporter.ts` selon le résultat réel mesuré)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/data-engine/backupZipMergeHelpers.ts` :
   • Extraire de `backupZipImporter.ts` les fonctions pures de parsing défensif (`parseSpace`, `parseRecord`, `parseLink`, `parseMedia`, `extractUnknown`, `parseJsonl`) et de fusion HLC (`mergeActiveSpace`, `mergeActiveRecord`, `mergeGroupedHlc`, `nextFreshHlcAbove`).
   • **Alignement `I.1` (`priorityCode`) :**
     - Dans `parseRecord` : utiliser `normalizePriorityCode(o.priorityCode)` (de `recordMappers.ts`) — accepte `null`, `''`, `'faible'`, `'normale'`, `'important'`, `'urgent'`, `'critique'`, `'super'` ; ne force plus `'normale'` quand `o.priorityCode === null` (tout en conservant `'normale'` UNIQUEMENT si une très vieille archive v1 omet complètement la propriété et que `o.priorityCode === undefined`? Non : conforme `I.1`, `null` reste `null`, et si absent/inconnu ➔ `null` pour respecter la cohérence avec `schemaDdl v2`, sauf valeur valide existante conservée intacte ! Vérifier qu'aucun test existant dans `backupZip.test.ts` n'attend `'normale'` sur une archive qui n'a pas de `priorityCode` — si un test passe explicitement `'normale'`, il est préservé).
     - Dans `mergeActiveRecord` : préserver `priorityCode: null` quand il gagne par HLC (`KNOWN_NULLABLE_SCHEMA_KEYS` contient `'priorityCode'`).
   • **Alignement `I.2` (CRDT Niveau 2 sur `spaces`) :**
     - Dans `mergeActiveSpace` : déléguer la fusion de `payload` à `mergeSpacePayloadWithHlc` (`hlcFieldMerger.ts`) afin que l'import en mode `'merge'` fusionne indépendamment les sous-entrées de `device_profiles`, `acl`, `categoryOverrides` et `dismissedDuplicatePairs` sans perte croisée entre appareils !

▸ 2. `src/data-engine/backupZipImporter.ts` :
   • Déléguer le parsing et la fusion à `./backupZipMergeHelpers.ts`.
   • Aérer entièrement le fichier restant (`<= 350` l., `< 22 Ko`, `0` ligne multi-instructions, `0` ligne `> 180` car.) afin de supprimer son exception historique `31_700` octets dans `architectureCompactionGuard.ts`.

▸ 3. `src/data-engine/backupZipExporter.ts` :
   • `PRIORITY_FR` complet : `{ faible: 'Faible', normale: 'Normale', important: 'Important', urgent: 'Urgent', critique: 'Critique', super: 'Super Critique' }`.
   • Résolution de la colonne `Priorité` dans `lecture_humaine/elements.csv` :
     - Si `record.facets.priorites?.customPriorityId` existe et correspond à une priorité personnalisée définie dans le `Carnet` (`space.payload.priorites` / `customPriorities`), afficher son libellé utilisateur ;
     - Sinon si `record.priorityCode !== null`, afficher `PRIORITY_FR[record.priorityCode] ?? record.priorityCode` ;
     - Sinon (`null`) : chaîne vide `''`.
   • Colonnes CSV dédiées lisibles pour `facets.core.description` et `facets.core.notes` :
     - Résoudre leurs intitulés et descriptions depuis `dictionaryLabels` (`['facets.core.description', 'core.description', 'description']` ➔ repli `'Description'`, et `['facets.core.notes', 'core.notes', 'notes']` ➔ repli `'Notes'`), uniquement si au moins un élément visible possède une description/note non vide (et éviter le doublon avec la boucle générique `presentFacets` !).

RÈGLES DE QUALITÉ, TESTS NÉGATIFS OBLIGATOIRES & ANTI-GEL
▸ `src/__tests__/backupZip.test.ts` doit vérifier :
  1. Export ➔ Inspect ➔ Import round-trip d'éléments avec `priorityCode: null`, `'faible'`, priorité personnalisée (`facets.priorites.customPriorityId`) et `facets.core.{description,notes}` (vérifier les colonnes propres dans `elements.csv` et `Dictionnaire_donnees.csv`, sans doublon `core — description`).
  2. Import en mode `'merge'` de `app_global_preferences` avec `device_profiles` venant de 2 appareils distincts : les 2 profils sont fusionnés sans perte.
  3. **3 catégories de tests négatifs :**
     - Archive `.zip` contenant un `priorityCode: "invalide_v99"` ou `null` ➔ normalisation défensive sûre sans crash SQLite ;
     - Archive corrompue (`CHECKSUM_MISMATCH`) ou `AbortSignal` annulé ➔ rollback propre sans corruption ;
     - Élément coffré (`vaultScope !== null`) avec `facets.core.notes` ➔ jamais exposé dans `lecture_humaine/elements.csv` lorsque le coffre n'est pas déverrouillé.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint`
  2. `timeout -k 3 45s npm run test:guard` (vérifier que le cap anti-compaction de `backupZipImporter.ts` est abaissé et passe 100 %)
  3. `timeout -k 3 90s npm run test:storage`

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la scission `backupZipMergeHelpers.ts`, l'abaissement du cliquet anti-compaction et les résultats des tests, puis fournir le message de commit GitHub prêt à copier (`refactor(storage): ...`).
````

---

## Prompt 11 : Sous-tranche 4.1a.7 — Scission `data.worker.ts ➔ dataWorkerHandlers.ts` & Mise à Jour `dataWorkerClient.ts` (Nouveaux RPC `4.1a` + `structuredClone()`) (`src/data-engine/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/data-engine/ (pont RPC DataWorker) + contrat RPC `workers.ts` & test RPC
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Scinder préventivement `src/data-engine/data.worker.ts` (`571` lignes, proche du plafond dur `600` l.) en extrayant les gestionnaires RPC dans `src/data-engine/dataWorkerHandlers.ts`, raccorder les nouveaux RPC de `4.1a` (`get_record_by_recurrence_origin_key`, `preserveUpdatedAtMs?` sur `upsert_record`, `instanceId?` sur `purge_brique_facet`, `PaginatedRecordsQuery` complet `I.3`) dans `contracts/workers.ts`, `dataWorkerHandlers.ts` et `dataWorkerClient.ts`, et valider les allers-retours `structuredClone()`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Plan_Etape_4_DAG_Et_Tranches.md` (§2.1 : `4.1a.7`) et `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.3`, `I.4`, `I.7`, `I.8`).
▸ Lire `/src/contracts/workers.ts`, `/src/data-engine/data.worker.ts`, `/src/data-engine/dataWorkerClient.ts` et `/src/__tests__/dataWorkerRpc.test.ts`.

FICHIERS CIBLÉS (3 fichiers `src/data-engine/` dont 1 scission préventive + 1 ajout union contrat + 1 test RPC)
1. MODIFIER `src/contracts/workers.ts` (ajouter l'unique cas `'get_record_by_recurrence_origin_key'` dans `DataWorkerRequest` et `DataWorkerSuccessResponse`, 0 octet runtime)
2. CRÉER `src/data-engine/dataWorkerHandlers.ts` (cible 260–360 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
3. MODIFIER `src/data-engine/data.worker.ts` (ramené à <= 280 lignes, contrôleur mince + pont Worker `onmessage`)
4. MODIFIER `src/data-engine/dataWorkerClient.ts` (cible <= 545 lignes, `< 20 Ko`, expose les nouveaux paramètres et méthodes typées)
5. MODIFIER `src/__tests__/dataWorkerRpc.test.ts` (tests `structuredClone()` des nouveaux RPC et cas d'erreur)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/contracts/workers.ts` :
   • Ajouter dans `DataWorkerRequest` :
     `{ readonly requestId: string; readonly kind: 'get_record_by_recurrence_origin_key'; readonly ownerCarnetId: UUIDv7 | null; readonly originKey: string; readonly includeDeleted?: boolean }`
   • Ajouter dans `DataWorkerSuccessResponse` :
     `{ readonly requestId: string; readonly kind: 'get_record_by_recurrence_origin_key'; readonly ok: true; readonly record: CanonicalRecord | null }`
   • Vérifier que `purge_brique_facet` comporte `readonly instanceId?: string` et `upsert_record` comporte `readonly preserveUpdatedAtMs?: boolean` (ajoutés en `4.1a.1c`, sinon les ajouter ici).

▸ 2. `src/data-engine/dataWorkerHandlers.ts` & `src/data-engine/data.worker.ts` :
   • Déplacer l'implémentation du routage des commandes RPC (`dispatchDataWorkerRequest` + `handleInit`, `handleQuickCheck`, `handleDeleteTombstone`) dans `dataWorkerHandlers.ts` tout en conservant **strictement** toutes les exportations publiques actuelles de `data.worker.ts` (`createDataWorkerController`, `dataWorkerController`, `emitProgress`, `DataWorkerCodedError`, interfaces publiques).
   • Raccorder les nouveaux comportements :
     - `case 'get_record_by_recurrence_origin_key'` ➔ appelle `getRecordByRecurrenceOriginKey(requireDriver(), req.ownerCarnetId, req.originKey, { includeDeleted: req.includeDeleted })`.
     - `case 'upsert_record'` ➔ passe `{ preserveUpdatedAtMs: req.preserveUpdatedAtMs }` à `upsertRecord(...)`.
     - `case 'purge_brique_facet'` ➔ passe `req.instanceId ?? req.briqueId` à `purgeBriqueFacetZeroTrace(...)` ; si `purgeBriqueFacetZeroTrace` lève une erreur de validation Fail-Closed, retourner une `DataWorkerErrorResponse` propre avec `code: 'VALIDATION_ERROR'` (sans crasher le Worker).
     - `case 'query_records'` ➔ transmet intégralement le `PaginatedRecordsQuery` étendu `I.3`.

▸ 3. `src/data-engine/dataWorkerClient.ts` :
   • Ajouter `getRecordByRecurrenceOriginKey(ownerCarnetId: UUIDv7 | null, originKey: string, includeDeleted?: boolean, options?: DataWorkerCallOptions)`.
   • Étendre rétrocompatiblément `upsertRecord(record: CanonicalRecord, options?: DataWorkerCallOptions & { readonly preserveUpdatedAtMs?: boolean })` : transmet `preserveUpdatedAtMs` dans le message RPC si défini.
   • Étendre rétrocompatiblément `purgeBriqueFacet(carnetId: UUIDv7, briqueId: string, options?: DataWorkerCallOptions & { readonly instanceId?: string })` : transmet `instanceId` dans le message RPC si défini.

RÈGLES DE QUALITÉ, TESTS NÉGATIFS OBLIGATOIRES & ANTI-GEL
▸ `src/__tests__/dataWorkerRpc.test.ts` doit vérifier (en passant systématiquement chaque message par `structuredClone()` dans le mock port Worker !) :
  1. `queryRecords` avec les nouveaux champs `I.3` (`excludeStatuses`, `priorityFilter`, `dateRange`, `sortBy`, `vaultLocked`) ;
  2. `getRecordByRecurrenceOriginKey` (trouvé & `null`) ;
  3. `upsertRecord` avec `preserveUpdatedAtMs: true` (`updatedAtMs` préservé) ;
  4. `purgeBriqueFacet` avec `instanceId` ciblé (`'etats_personnalises:<uuid>'`) ;
  5. **3 catégories de tests négatifs :**
     - `purgeBriqueFacet` sur brique `alwaysActive` (`'wbs'`) ou `briqueId` nu multi-instance ➔ `DataWorkerRpcError` avec `code === 'VALIDATION_ERROR'` (et Worker reste opérationnel pour les requêtes suivantes) ;
     - Appel `getRecordByRecurrenceOriginKey` avant `init` ➔ rejet propre `DB_NOT_INITIALIZED` ;
     - Annulation `AbortSignal` & `terminate()` en vol ➔ 0 timer pendant, `pending.size === 0` (`try ... finally`).
▸ Zéro compaction dans `dataWorkerHandlers.ts` et `data.worker.ts`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint`
  2. `timeout -k 3 45s npm run test:guard`
  3. `timeout -k 3 90s npm run test:storage`

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la scission `dataWorkerHandlers.ts`, les nouveaux RPC et les résultats des tests, puis fournir le message de commit GitHub prêt à copier (`feat(storage): ...`).
````

---

## Prompt 12 : Sous-tranche 4.1a.8 — `EntitlementGate` (`I.5`/`E.2`) & Scission `CommandBus` (`commandBusBriquesAndTrash.ts` + `commandBusHelpers.ts` : `I.4`, `I.6`, `I.7`) (`src/kernel/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/kernel/ (Micro-Noyau aveugle aux Briques/Vues/Templates) + tests noyau
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Aligner le Micro-Noyau `src/kernel/` sur toutes les décisions critiques de `4.1a` :
1. `entitlementGate.ts` (`I.5`, `E.2`) : résolution tolérante des IDs templates (`'01-carnet-echeances'` / `'template:01-carnet-echeances'` / `'1'`), `CORE_FREE_CAPABILITIES` aligné sur la parité `#1` (`12` `alwaysActive`, `6` briques `#1`, `'brique:etats_personnalises'`, `8` vues anglaises canoniques), retrait garanti de `'feature:no_ads'` en `'gratuit'` / `'trial'` / `'downgraded_readonly'`, et support `parseBriqueModuleKey()` sur `can('brique:<id>:<uuid>')` ;
2. Scission préventive `commandBus.ts ➔ commandBusBriquesAndTrash.ts` (`I.4`, `I.6`) : corbeille avec `preTrashStatus` + détachement orphelin, `brique.enable` `Option M1` (`instanceId`/`instanceLabel`), `brique.purge_zero_trace` Fail-Closed (double rempart avec `recordsRepository.ts`) ;
3. `commandBus.ts` & `commandBusHelpers.ts` (`I.6`, `I.7`, `I.8`) : réouverture auto des ancêtres `'termine'`/`'archivable'` dans `record.update` (opt-out `skipReopenAncestors`), propagation `preserveUpdatedAtMs`, `execPropagateWbsStep` `DST`-safe (`dateTimeMath.shiftLocalIso` + `deltaDays?`) couvrant `'archivable'` et `priorityCode: null`, et `execRecurrenceStep` en `O(1)` (`getRecordByRecurrenceOriginKey`) avec retrait règle de récurrence, `statusBeforeComplete` sans repli sur statut déjà clos, et clonage paresseux du sous-arbre WBS (`cloneSubtree`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.4`, `I.5`, `I.6`, `I.7`, `I.8`) et `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §4.1, §4.2, §5.2).
▸ Lire `/src/kernel/entitlementGate.ts`, `/src/kernel/commandBus.ts`, `/src/kernel/commandBusHelpers.ts`, `/src/compute/moduleKeyUtils.ts` et `/src/compute/dateTimeMath.ts`.
▸ Lire `/src/__tests__/kernelFoundation.test.ts` (l. 175–270), `/src/__tests__/commandBusAndUndo.test.ts` (fenêtre autour de trash, WBS, récurrences et briques) et `/src/__tests__/architectureCompactionGuard.ts` (l. 36–65).

FICHIERS CIBLÉS (3 fichiers `src/kernel/` + 1 scission préventive autorisée + 3 fichiers test/guard)
1. MODIFIER `src/kernel/entitlementGate.ts` (cible <= 290 lignes)
2. CRÉER `src/kernel/commandBusBriquesAndTrash.ts` (cible 160–240 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
3. MODIFIER `src/kernel/commandBus.ts` (ramené à <= 370 lignes, aéré, abaisse son cap dans `architectureCompactionGuard.ts`)
4. MODIFIER `src/kernel/commandBusHelpers.ts` (cible <= 410 lignes, 0 compaction)
5. MODIFIER `src/__tests__/kernelFoundation.test.ts` + `src/__tests__/commandBusAndUndo.test.ts` + `src/__tests__/architectureCompactionGuard.ts` (abaisser le cap de `commandBus.ts`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/kernel/entitlementGate.ts` (`I.5`, `E.2`) :
   • `CORE_FREE_CAPABILITIES` (étage `'gratuit'`) :
     - Templates gratuits : `'template:1'`, `'template:2'`, `'template:3'`, `'template:13'`, `'template:14'` (la résolution tolérante fait correspondre `'01-carnet-echeances'` ➔ `'template:1'`, `'02-...'` ➔ `'template:2'`, etc.) ;
     - Les `12` briques `alwaysActive` (`ALWAYS_ACTIVE_BRIQUE_IDS.map((id) => \`brique:${id}\`)`) ;
     - Les `6` briques pré-cochées `#1` + états personnalisés : `'brique:priorites'`, `'brique:categories'`, `'brique:recurrences'`, `'brique:durees'`, `'brique:rappels'`, `'brique:tags'`, `'brique:etats_personnalises'` *(remplacer partout `'brique:etats'` par `'brique:etats_personnalises'` dans `TIER_SPEC_MAP`, y compris sur `'plus'`)* ;
     - Les `8` vues anglaises canoniques Étape 4 : `'view:list'`, `'view:calendar-day'`, `'view:calendar-week'`, `'view:calendar-month'`, `'view:calendar-year'`, `'view:kanban'`, `'view:gallery'`, `'view:table'`.
   • `normalizeTemplateCapability(raw: string)` (`I.5`) :
     - Extrait le préfixe numérique initial si présent (`'01-carnet-echeances'` ou `'template:01-carnet-echeances'` ou `'1'` ou `'template:1'` ➔ vérifie la correspondance contre `'template:1'` ET contre `'template:01-carnet-echeances'`), afin que le Carnet `#1` ne soit JAMAIS verrouillé en lecture seule hors mode dev !
   • `matchesCapability(granted, requested)` :
     - Si `requested` commence par `'brique:'` et contient un `instanceId` (`'brique:etats_personnalises:<uuid>'`), normaliser via `parseBriqueModuleKey()` vers `'brique:etats_personnalises'` avant matching (support `Option M1`).
   • **Règle publicitaire `E.2` (`'feature:no_ads'`) :**
     - `'feature:no_ads'` est présent dans les étages payants `'plus'`, `'complet'`, `'expert'` (`licensed`), **jamais** dans `'gratuit'` ;
     - Dans `getSnapshot()` et `can('feature:no_ads')` : lorsque `mode === 'trial'` ou `mode === 'downgraded_readonly'` ou `activeTier === 'gratuit'`, filtrer/retirer systématiquement `'feature:no_ads'` (sauf si `mode === 'licensed'` avec une licence payante ou option explicite contenant `'feature:no_ads'`, ou en `dev_unrestricted`).

▸ 2. `src/kernel/commandBusBriquesAndTrash.ts` (scission préventive de `commandBus.ts`) :
   • `execTrashOrRestoreStep(ctx, cmd)` (`I.6`) :
     - Sur `record.trash` : sauvegarde l'état précédent dans `facets.core` ou métadonnée système dédiée `facets.corbeille = { preTrashStatus: b.statusCode, previousParentId: b.parentId }` (si pas déjà `'supprime'`), puis passe `statusCode: 'supprime'` et `trashedAtMs: nowMs`.
     - Sur `record.restore` : restaure `preTrashStatus` (si valide et `!== 'supprime'`, sinon `'active'`), remet `trashedAtMs: null`, nettoie `facets.corbeille`, et **vérifie l'existence/état du parent** (`b.parentId`) : si le parent est introuvable, supprimé (`deletedAt !== null`) ou encore en corbeille (`statusCode === 'supprime'`), détache proprement l'élément à la racine (`parentId: null`) sans jamais créer d'orphelin invisible !
   • `execBriqueEnableStep(ctx, cmd)` (`I.4`, `Option M1`) :
     - Calcule `moduleKey = cmd.instanceId?.trim() || cmd.briqueId`.
     - Ajoute `moduleKey` à `sp.payload.enabledModules` (dédupliqué), enregistre `instanceLabel` éventuel et `initialConfigPatch` sous `sp.payload[moduleKey]` (ou patch direct si rétrocompatible), en 1 transaction `Undo`.
   • `execBriquePurgeZeroTraceStep(ctx, cmd, onPurged)` (`I.4` — garde Fail-Closed) :
     - Appelle `assertPurgeableBriqueTarget(cmd.instanceId ?? cmd.briqueId)` (`src/compute/moduleKeyUtils.ts`) : si `!check.ok`, retourne immédiatement `fail('VALIDATION_ERROR')` **avant même d'appeler `dataPort.purgeBriqueFacet`** !
     - Vérifie `cmd.confirmedDoubleCheck === true`, appelle `dataPort.purgeBriqueFacet(cmd.carnetId, cmd.briqueId, { instanceId: cmd.instanceId })`, retire uniquement `targetKey` de `sp.payload.enabledModules` et supprime uniquement `sp.payload[targetKey]` (les autres instances sœurs `briqueId:<autreUuid>` restent 100 % intactes !), puis purge `undoStack` pour `carnetId`.

▸ 3. `src/kernel/commandBus.ts` & `src/kernel/commandBusHelpers.ts` :
   • Étendre `CommandBusDataPort` (rétrocompatible avec `DataWorkerClient` et les mocks tests existants — les nouvelles méthodes/options restent optionnelles si un mock de test ne les implémente pas encore, avec repli propre) :
     - `getRecordByRecurrenceOriginKey?(ownerCarnetId: UUIDv7 | null, originKey: string, includeDeleted?: boolean): Promise<{ readonly record: CanonicalRecord | null }>;`
     - `upsertRecord(record: CanonicalRecord, opts?: { readonly preserveUpdatedAtMs?: boolean }): Promise<...>;`
     - `purgeBriqueFacet(carnetId: UUIDv7, briqueId: string, opts?: { readonly instanceId?: string }): Promise<...>;`
   • Dans `commandBus.ts` (`case 'record.update'`) :
     - Propage `cmd.preserveUpdatedAtMs` à `saveRecord` ;
     - **Réouverture automatique d'ancêtres (`I.6`) :** lorsque l'élément passe d'un statut clos (`'termine' | 'archivable'`) vers un statut actif (`!['termine', 'archivable', 'supprime'].includes(next.statusCode)`), ET que `cmd.skipReopenAncestors !== true` ET `next.parentId !== null` : remonte la chaîne des ancêtres (bornée `MAX_WBS_ANCESTOR_DEPTH = 256`, anti-cycle `Set`) et rouvre tout ancêtre en `'termine'` ou `'archivable'` vers `'active'` **dans la même transaction `Undo`** !
   • Dans `commandBusHelpers.ts` (`execPropagateWbsStep`, `I.6`) :
     - `status_reopen_parent` couvre `'termine'` **ET** `'archivable'` ;
     - `dates_shift` utilise `shiftLocalIso(iso, { deltaDays: cmd.deltaDays, deltaMs: cmd.deltaMs })` de `src/compute/dateTimeMath.ts` (`DST`-safe quand `deltaDays` est fourni, et recalcule `startUtcMs`/`endUtcMs`/`dueUtcMs` via `localIsoToUtcMs` quand un fuseau est présent) ;
     - `attributes_apply` accepte explicitement `priorityCode: null` (`'priorityCode' in p && (p.priorityCode === null || typeof p.priorityCode === 'string')`).
   • Dans `commandBusHelpers.ts` (`execRecurrenceStep`, `I.7`) :
     - Recherche en **`O(1)`** via `dp.getRecordByRecurrenceOriginKey?.(cid, originKey, true)` (avec repli `queryAllRecords` uniquement si un mock minimal de test n'expose pas la méthode) ;
     - Lors de la matérialisation d'une occurrence (`!existing`) : **retire la règle de récurrence** (`delete nextFacets.recurrences`) de l'occurrence matérialisée pour éviter toute double génération ;
     - Sur `record.complete_recurrence` : enregistre `statusBeforeComplete` uniquement si le statut d'origine n'était pas déjà clos (`'termine' | 'archivable' | 'supprime'`, sinon aucun repli mensonger), passe au statut `cmd.nextStatusCode ?? 'termine'` ;
     - Si `cmd.cloneSubtree === true` et `!existing` : clone paresseusement les sous-éléments actifs directs/descendants de `series` sous le nouvel ID d'occurrence (avec décalage calendaire si dates présentes, dans la même transaction `Undo`).

RÈGLES DE QUALITÉ, TESTS NÉGATIFS OBLIGATOIRES & ANTI-GEL
▸ `src/__tests__/kernelFoundation.test.ts` : mettre à jour les assertions `EntitlementGate` pour `I.5` (`'01-carnet-echeances'` gratuit jamais read-only, `8` vues anglaises, `'brique:etats_personnalises'`, `'brique:etats_personnalises:<uuid>'`, `'feature:no_ads' === false` en `gratuit`, `trial`, `downgraded_readonly` et `true` en `plus`/`complet`/`expert`).
▸ `src/__tests__/commandBusAndUndo.test.ts` : ajouter les tests `I.4`, `I.6`, `I.7`, `I.8` :
  1. `record.trash` + `record.restore` restaure `preTrashStatus` (ex. `'en_attente'`) et détache `parentId = null` si le parent a été purgé/trashing ;
  2. `record.update` rouvre automatiquement un parent `'archivable'` / `'termine'` en 1 `Undo`, et respecte `skipReopenAncestors: true` ;
  3. `record.propagate_wbs` (`dates_shift` `deltaDays` `DST`-safe, `status_reopen_parent` sur `'archivable'`, `attributes_apply` avec `priorityCode: null`) ;
  4. `record.complete_recurrence` en `O(1)`, sans règle `recurrences` résiduelle, avec `cloneSubtree: true` réversible en 1 `Undo` ;
  5. **3 catégories de tests négatifs :**
     - Rejet Fail-Closed `brique.purge_zero_trace` sur `'wbs'`, `'archivage'`, `'interactive-entities'`, `'etats_personnalises'` nu (retourne `VALIDATION_ERROR`, `0` appel `purgeBriqueFacet`) ;
     - Rejet IA Niveau 2 (`actorKind: 'ai'`) toujours maintenu sur `brique.purge_zero_trace` et `record.purge` ;
     - Conflit HLC sur `Undo` d'une réouverture auto ou d'un `restore` + cycle circulaire parent/enfant borné sans boucle infinie.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint`
  2. `timeout -k 3 45s npm run test:guard` (vérifier abaissement du cap `commandBus.ts`, `0` violation DAG `kernel`)
  3. `timeout -k 3 60s npm run test:kernel`

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer les évolutions `EntitlementGate` et `CommandBus`, les résultats des tests, puis fournir le message de commit GitHub prêt à copier (`feat(kernel): ...`).
````

---

## Prompt 13 : Sous-tranche 4.1a.9 — `ReminderScheduler` (`I.8`), Relais `QueryBus`, Extraction `architectureTemplateGuard.ts` (`F.1`) & Clôture `4.1a` (`src/kernel/` + `src/__tests__/`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/kernel/ (ordonnanceur de rappels & QueryBus) + garde-fou templates & clôture `4.1a`
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Clore la sous-tranche `4.1a` en livrant :
1. `src/kernel/reminderScheduler.ts` (`I.8`) : ordonnanceur de rappels à **unique `setTimeout`** (zéro polling / zéro `setInterval`), pont vers `NotificationStack` (`[ Ouvrir ]`, `[ Reporter ]`, `[ Marquer vu ]`), Web `Notification` opt-in étanche `vault_scope` (jamais de titre/contenu d'élément coffré), persistance `dismissedAtMs`/`snoozedUntilMs` via `CommandBus` (`preserveUpdatedAtMs: true`) et déduplication `local_device_kv` (`90` j) pour occurrences virtuelles ;
2. Mise à jour de `src/kernel/queryAndUiBus.ts` (`VALID_FIELD_TYPES` `15 ➔ 19`, relais complet de `PaginatedRecordsQuery` `I.3`) ;
3. Extraction de `validateTemplateManifestJson` de `src/__tests__/architectureGuard.test.ts` (`1 460 / 1 500` l.) vers `src/__tests__/architectureTemplateGuard.ts` aligné sur le schéma unique `CarnetBlueprint` (`F.1`) ;
4. Mise à jour de `/ARCHITECTURE_MAP.md` (recensement des nouveaux modules `4.1a`) et validation intégrale (`lint`, `npm test`, `check-version`, `build`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (§3 : `I.8`) et `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md` (l. 248–253 : `F.1`).
▸ Lire `/src/kernel/queryAndUiBus.ts`, `/src/compute/reminderMath.ts`, `/src/contracts/plugins.ts` (`CarnetBlueprint`), `/src/__tests__/architectureGuard.test.ts` (l. 550–585 et appels à `validateTemplateManifestJson`) et `/src/__tests__/queryUiBusAndCrashGuard.test.ts`.

FICHIERS CIBLÉS (2 fichiers `src/kernel/` + 2 fichiers test/guard + `/ARCHITECTURE_MAP.md` + `package.json`)
1. CRÉER `src/kernel/reminderScheduler.ts` (cible 220–330 lignes, `{ maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }`)
2. MODIFIER `src/kernel/queryAndUiBus.ts` (cible <= 430 lignes, `VALID_FIELD_TYPES` `15 ➔ 19` + relais `PaginatedRecordsQuery` `I.3`)
3. CRÉER `src/__tests__/architectureTemplateGuard.ts` (aligné sur `CarnetBlueprint` `F.1`) + MODIFIER `src/__tests__/architectureGuard.test.ts` (importe `validateTemplateManifestJson` depuis `./architectureTemplateGuard.ts`, repasse `< 1 440` l.)
4. CRÉER `src/__tests__/reminderScheduler.test.ts` + MODIFIER `src/__tests__/queryUiBusAndCrashGuard.test.ts` + brancher `reminderScheduler.test.ts` dans `package.json` (`test` et `test:kernel`)
5. MODIFIER `/ARCHITECTURE_MAP.md` (ajouter les nouveaux modules `4.1a` en restant strictement dans `35..180` lignes)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/kernel/reminderScheduler.ts` (`I.8`, zéro DOM direct, zéro `setInterval`, zéro `window.alert`) :
   • `createReminderScheduler(options)` avec injections testables (`loadCandidateRecords`, `commandBus`, `uiActionBus`, `getDeviceKv`, `setDeviceKv`, `onNotify: (alert: ReminderAlertItem) => void`, `sendWebNotification?: (payload: { title: string; body: string; tag: string }) => void`, `isWebNotificationsOptIn?: () => boolean`, `now?: () => number`, `scheduleTimeout?`, `clearScheduledTimeout?`).
   • **Unique `setTimeout` sans polling :**
     - `refresh()` évalue les candidats via `collectDueAndUpcomingReminders` (`src/compute/reminderMath.ts`), filtre les clés déjà émises dans la session ou enregistrées dans `local_device_kv['reminder_virtual_ack_v1']` (purge automatique des entrées `> 90` jours = `7_776_000_000 ms`), émet les rappels échus via `onNotify`, puis arme **au maximum un seul `setTimeout`** pour `nextTriggerAtMs - now()` (borné à `MAX_TIMEOUT_CHUNK_MS = 2_147_483_647` / `3_600_000` ms si très lointain afin d'éviter l'overflow 32-bit de `setTimeout` !).
     - S'abonne optionnellement à `commandBus.subscribe(...)` pour recalculer dès qu'un élément change.
   • **3 actions exposées sur chaque `ReminderAlertItem` :**
     - `open()` : dispatch `uiActionBus.dispatchUiAction({ kind: 'open_record', recordId, carnetId })` ;
     - `snooze(snoozeUntilMs: number)` : sur élément réel, dispatch `record.update` avec `snoozedUntilMs` mis à jour sur la règle concernée et **`preserveUpdatedAtMs: true`** (ne fausse pas « Modifié le ») ; sur occurrence virtuelle, stocke le report dans `local_device_kv['reminder_virtual_ack_v1']` ;
     - `dismiss()` : sur élément réel, dispatch `record.update` avec `dismissedAtMs: now()` et **`preserveUpdatedAtMs: true`** ; sur occurrence virtuelle, enregistre l'acquittement dans `local_device_kv['reminder_virtual_ack_v1']` (purgé après `90` j).
   • **Étanchéité `vault_scope` sur Web `Notification` :**
     - Si `isWebNotificationsOptIn?.() === true` et `sendWebNotification` fourni :
       • si `record.vaultScope !== null` (élément coffré), **NE JAMAIS inclure `record.title` ni aucun champ métier** — utiliser uniquement des clés/libellés neutres génériques (`title: 'Rappel protégé'`, `body: 'Un rappel chiffré est arrivé à échéance.'` ou libellés injectés via `i18n` neutre) ;
       • sinon, transmettre le titre de l'élément.
   • `dispose()` : annule immédiatement le `setTimeout` actif, se désabonne de `commandBus`, vide l'état mémoire et rend tout appel ultérieur `refresh()` no-op (idempotent).

▸ 2. `src/kernel/queryAndUiBus.ts` :
   • Compléter `VALID_FIELD_TYPES` (`15 ➔ 19`) en ajoutant `'url'`, `'email'`, `'phone'`, `'address'`.
   • Dans `buildSanitizedPaginatedQuery(req)` : relayer proprement tous les nouveaux champs optionnels de `PaginatedRecordsQuery` (`carnetIds`, `tableId`, `excludeStatuses`, `priorityFilter`, `categoryIds`, `dateRange`, `hasReminders`, `onlyRecurring`, `onlyVaultScope`, `vaultLocked`, `sortBy`, `sortDirection`) en copiant les tableaux sans mutation.

▸ 3. `src/__tests__/architectureTemplateGuard.ts` & `src/__tests__/architectureGuard.test.ts` (`F.1`) :
   • Extraire `validateTemplateManifestJson` dans `src/__tests__/architectureTemplateGuard.ts` (ré-exporté par `architectureGuard.test.ts` pour rétrocompatibilité des tests existants).
   • Aligner la validation strictement sur le schéma unique `CarnetBlueprint` (`F.1`, zéro doublon d'alias legacy inventé) :
     - Obligatoires : `id` (string non vide), `titleKey` (string non vide), `descriptionKey` (string non vide), `publicGroup` (`'particuliers' | 'professionnels' | 'associations'`), `iconId` (string non vide), `defaultToneId` (string non vide), `defaultTimeMode` (`TimeMode`), `defaultViewId` (string non vide), `allowedViewIds` (tableau non vide de strings), `defaultModules` (tableau de strings), `schemaVersion` (entier `>= 1`) ;
     - Optionnels `F.1` validés par type s'ils sont présents : `defaultCategoryId` (`string | null`), `defaultVisibleFieldIds` (`string[]`), `defaultFields` (`array`), `defaultStatus` (`SystemStatusCode`), `defaultPriority` (`PriorityCode | null`), `hideCompletedByDefault` (`boolean`), `hideArchivableByDefault` (`boolean`), `hideRecurrencesByDefault` (`boolean`), `noticeHtmlId` (`string`), `requiredCapability` (`string`).
   • Mettre à jour les auto-tests de `validateTemplateManifestJson` dans `architectureGuard.test.ts` pour correspondre au schéma officiel `CarnetBlueprint` `F.1`, et vérifier que `architectureGuard.test.ts` reste confortablement `< 1 450` lignes.

▸ 4. `/ARCHITECTURE_MAP.md` :
   • Recenser sobrement les nouveaux modules de `4.1a` (`workerQueries.ts`, `dateTimeMath.ts`, `reminderMath.ts`, `moduleKeyUtils.ts`, `searchQueryMatcher.ts`, `recurrenceEngine.ts`, `hlcFieldMerger.ts`, `recordsQueryEngine.ts`, `backupZipMergeHelpers.ts`, `dataWorkerHandlers.ts`, `commandBusBriquesAndTrash.ts`, `reminderScheduler.ts`) en maintenant `/ARCHITECTURE_MAP.md` strictement entre `35` et `180` lignes.

RÈGLES DE QUALITÉ, TESTS NÉGATIFS OBLIGATOIRES & ANTI-GEL
▸ `src/__tests__/reminderScheduler.test.ts` doit couvrir (avec horloge virtuelle + faux timers injectés, zéro vrai `setTimeout` long !) :
  1. Déclenchement d'un rappel échu + armement d'un **unique** timer pour le prochain rappel futur (vérifier `scheduledCount === 1`, zéro polling) ;
  2. Actions `open()` (`UiActionBus`), `snooze()` et `dismiss()` avec `preserveUpdatedAtMs: true` ;
  3. Occurrences virtuelles : acquittement persisté dans `local_device_kv`, purge automatique des entrées `> 90` jours ;
  4. **3 catégories de tests négatifs :**
     - Élément `vault_scope !== null` avec Web `Notification` opt-in actif ➔ le titre secret N'APPARAÎT JAMAIS dans `sendWebNotification` ;
     - Cycle `start -> refresh -> dispose -> refresh -> dispose` : timer annulé, désabonnement complet, 0 rappel émis après `dispose()` ;
     - Délai > 24 jours (dépassement 32-bit `setTimeout`) borné proprement sans déclenchement immédiat erroné + erreur dans `onNotify` isolée sans casser les autres rappels.
▸ `src/__tests__/queryUiBusAndCrashGuard.test.ts` : vérifier le relais des nouveaux filtres `PaginatedRecordsQuery` `I.3` et l'acceptation des 4 nouveaux `FieldType` (`url`, `email`, `phone`, `address`) dans `getSchemaSummary`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS (CLÔTURE DE SOUS-TRANCHE `4.1a`)
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint`
  2. `timeout -k 3 130s npm test` (suite intégrale incluant `architectureGuard.test.ts` et tous les nouveaux tests `4.1a`)
  3. `timeout -k 3 25s npm run check-version` (vérifier `v2.0.0.0`)
  4. `timeout -k 3 60s npm run build` (build PWA `dist/` propre, vérifier ensuite `timeout -k 3 45s npm run test:guard` sur `dist/`)

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la clôture de la sous-tranche `4.1a`, les résultats complets (`lint`, `npm test`, `check-version`, `build`), et fournir le message de commit GitHub prêt à copier (`feat(4.1a): ...`).
````

---

## Prompt 14 : Audit complet, Sauvegarde de l'état des lieux & Assainissement de la sous-tranche 4.1a [Neon]

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : Audit transverse de toute la série Sous-tranche 4.1a (Prompts 1 à 13)
VERSIONNAGE : Ne pas incrémenter APP_VERSION sauf demande explicite (conserver v2.0.0.0)

OBJECTIF
Nous venons de terminer la série Sous-tranche 4.1a (Prompts 1 à 13 : Contrats `4.1a.1a–1c`, Moteurs Purs & Récurrences `4.1a.2a–3`, SQLite v2 & CRDT Niveau 2 `4.1a.4–5`, Dépôts, ZIP & DataWorker `4.1a.6a–7`, EntitlementGate, CommandBus & ReminderScheduler `4.1a.8–9`). Réalise un audit complet, rigoureux et sans complaisance de toute son implémentation, sauvegarde l'état des lieux de façon réutilisable dans un futur chat vierge, soumets tes propositions de corrections et d'améliorations à mon arbitrage, attends mon accord explicite, puis implémente directement le code correctif et amélioratif validé (ou prépare la délégation `Option D`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Consulter `/Nouveaux_Prompts.md` (périmètre et checklists des Prompts 1 à 13) ainsi que les sections de spécifications/règles concernées (`/regles-evolutions/Plan_Etape_4_DAG_Et_Tranches.md §2.1`, `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md §3 [I.1–I.8, I.12]`, `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md [F.1, F.4]` et `/regles-evolutions/REGLES_CONCEPTION_DEV.md §2, §3, §4, §5.2, §6`).
▸ Inspecter l'ensemble des fichiers créés ou modifiés durant la Sous-tranche 4.1a :
  - `src/contracts/{core,store,extensibility,entitlements,plugins,commands,workers,workerQueries,index}.ts`
  - `src/compute/{dateTimeMath,reminderMath,moduleKeyUtils,searchQueryMatcher,recurrenceEngine,compute.worker,computeWorkerClient}.ts`
  - `src/data-engine/{schemaDdl,recordMappers,hlcFieldMerger,syncJournalWriter,spacesRepository,recordsQueryEngine,recordsRepository,backupZipMergeHelpers,backupZipImporter,backupZipExporter,dataWorkerHandlers,data.worker,dataWorkerClient}.ts`
  - `src/kernel/{entitlementGate,commandBusBriquesAndTrash,commandBus,commandBusHelpers,reminderScheduler,queryAndUiBus}.ts`
  - `src/renderer/workspaceViewBuilder.ts` (micro-garde nullabilité `priorityCode`)
  - Tests & gardes : `contractsZeroRuntime.test.ts`, `computeTimeAndModules.test.ts`, `searchQueryMatcher.test.ts`, `recurrenceEngine.test.ts`, `computeWorker.test.ts`, `storageSchema.test.ts`, `crdtFieldMerger.test.ts`, `storageRepositories.test.ts`, `backupZip.test.ts`, `dataWorkerRpc.test.ts`, `kernelFoundation.test.ts`, `commandBusAndUndo.test.ts`, `reminderScheduler.test.ts`, `queryUiBusAndCrashGuard.test.ts`, `architectureTemplateGuard.ts`, `architectureCompactionGuard.ts`, `architectureGuard.test.ts`.

DÉROULEMENT STRICT EN 5 ÉTAPES OBLIGATOIRES
1. AUDIT COMPLET (LECTURE SEULE DU CODE APPLICATIF)
   • Exécuter dans cet ordre exact (chaque commande bornée `timeout -k 3 <N>s`) : `npm run lint`, `npm test`, `npm run check-version`, `npm run build` (puis `npm run test:guard` sur `dist/`).
   • Vérifier l'implémentation intégrale de la Sous-tranche 4.1a : bogues, coutures multi-modules (contrats ➔ compute ➔ data-engine ➔ kernel), contrat `0` octet runtime de `src/contracts/`, respect strict du DAG (aucune fuite vers `reference_historique_v1`, aucun import interdit), sécurité (zéro `eval()`, zéro `new Function()`, zéro `new RegExp(userInput)`, zéro injection SQL/FTS5, zéro `window.alert`/`confirm`/`open`), tests négatifs obligatoires (rollback migration `1 ➔ 2`, saisies invalides, cycles `start/dispose` + `AbortSignal`/`terminate()`), invariants applicables de `REGLES_CONCEPTION_DEV.md §6` (règles préventives `A1–A4` & bornage `B1`, sérialisation `structuredClone` Worker / Unknown-Field Pass-Through, courses/idempotence, `Undo/Redo`, dates/DST/années bissextiles, mémoire `ComputeWorker` `Option A` `0 ms` / `3 000 ms` + `await import()` paresseux, hors-ligne `dist/`/`sw.js`, `readOnly`/`vault_scope`/Zéro Trace/Fail-Closed multi-instances, CRDT Niveau 2 différentiel `0` op no-op, validation `CarnetBlueprint` `F.1`, harnais & `--test-timeout`), plafonds `<= 600` l. / `<= 26 Ko` / anti-compaction et cohérence `/ARCHITECTURE_MAP.md`.
   • Contrôle supplémentaire par exception (Règles & Décisions documentaires) : via les Tables des matières (`REGLES_EVOLUTIONS.md §1.1`) et les arbitrages/annexes applicables à `4.1a` (`Point 4.0` sessions `4.0.1`–`4.0.8`, notamment `I.1`–`I.8`, `I.12`, `D.4`, `E.1`–`E.2`, `F.1`, `F.4`, `Option A`, `Option M1`), vérifier qu'aucune règle normative ni décision documentaire actée n'a été omise ou contredite dans le code ; ne consigner dans l'audit et ne proposer en correction (`P0`/`P1`/`D`, après accord) que les seuls écarts détectés (ou 1 ligne de périmètre `✅ 0 écart` si tout est conforme).
   • Note recette navigateur : `4.1a` ne modifie pas l'UI visible (hormis la micro-garde `if (record.priorityCode)` dans `workspaceViewBuilder.ts`) ; une recette navigateur complète n'est requise que si un doute sur le câblage boot ou `workspaceViewBuilder.ts` est relevé lors de l'audit.
   • INTERDICTION de modifier un fichier applicatif (`src/`, `index.html`, `public/`, tests, config) durant l'audit.
2. SAUVEGARDE RÉUTILISABLE EN CHAT VIERGE & SYNTHÈSE
   • Sauvegarder l'état des lieux complet dans `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1a.md` (en-tête daté + statut `EN ATTENTE D'ARBITRAGE`, `## Table des matières` enrichie obligatoire pour `architectureGuard.test.ts`, résultats des contrôles et bilan par prompt `1..13`, constats classés `P0.x`/`P1.x`/`P2.x`/`D.x` avec risque et piste corrective, protocole + bloc de message prêt à copier pour reprise en chat vierge).
   • Afficher dans la réponse un résumé clair et structuré de cet état des lieux, plus un message de commit GitHub prêt à copier pour sécuriser le fichier d'audit.
3. PROPOSITIONS DE CORRECTIONS ET D'AMÉLIORATIONS
   • Lister par priorité (`P0`, `P1`, `P2`, `D`) les corrections/améliorations envisagées, regroupées en options claires : Option A (complète), Option B (critique `P0` + tests majeurs), Option C (à la carte par IDs), Option D (différé en chat vierge). Signaler tout choix technique à arbitrer et indiquer brièvement si une délégation à `Helium` serait envisageable si l'Option D était choisie (sans détailler ni modifier le bloc Option D standard avant arbitrage).
4. ARBITRAGE ET VALIDATION (PORTE D'ARRÊT OBLIGATOIRE)
   • Soumettre ces propositions à ma décision et STOPPER ICI : attendre mon accord explicite sur le périmètre retenu avant toute modification de code.
5. IMPLÉMENTATION DIRECTE OU DÉLÉGATION `OPTION D` APRÈS VALIDATION
   • Si Option D est retenue après mon arbitrage : si tu penses que `Helium` est capable de mener à bien les corrections sans erreur ni mauvaise interprétation, ajuste le prompt de l'Option D dans le fichier d'audit avec tous les détails et précisions nécessaires et utiles (fichiers, lignes/symboles, modifications chirurgicales exactes, micro-passes `<= 5–6` fichiers en chat vierge si large, cas limites, tests, commandes bornées `timeout -k 3` / `runTestsSafe.mjs` et escalade vers `Neon` après `1` blocage) puis donne le message de commit GitHub ; s'il vaut vraiment mieux appliquer les corrections toi-même, ne change rien au plan `Option D` standard (reprise `Neon`) et précise-le.
   • Sinon (Option A/B/C), implémenter directement le code correctif et amélioratif validé (en passes chirurgicales courtes si `> 3` fichiers avec suivi `/REPRISE_TRAVAIL.md` si multi-passes, DAG et plafonds `<= 600` l. respectés) + tests unitaires `P0`/`P1`.
   • Exécuter dans l'ordre : `npm run lint`, `npm test`, `npm run check-version`, `npm run build` (et `npm run test:guard` sur `dist/`).
   • Passer `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1a.md` à `✅ APPLIQUÉ`, resynchroniser `/ARCHITECTURE_MAP.md` et `/REPRISE_TRAVAIL.md` (`INACTIF`, prochaine action : `Phase 8` de la sous-tranche `4.1b`), et livrer le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub (sans incrémenter `APP_VERSION` sauf demande explicite).
````
