# Audit & État de Situation Complet — Fin de Tranche `3.1` (« Cami le Carmalin » `v2.0.0.0`)

> **Date de l'audit :** `17/12/2026` · **Version applicative auditée :** `v2.0.0.0` *(inchangée)*
> **Statut d'application :** **`✅ APPLIQUÉ (`17/12/2026`) — Micro-lot `3.1.9` (Option 1 complète : `P0.1`–`P0.5`, `P1.1`–`P1.8`, `P2.1`–`P2.2`, `D.1`–`D.4`, arbitrages `3.1` codec ZIP injectable DAG-pur, `3.2` suppression de `[ref:...]` visible, `3.3` `dependencies` laissées intactes)***.
> **Objet :** Photographie technique exhaustive de la **Tranche `3.1`** (Lots `3.1.1` à `3.1.8`, `13` prompts) ayant servi de base au micro-lot d'assainissement `3.1.9` avant d'engager la **Tranche `3.2`**.

## Table des matières

- **1. Verdict Exécutif & Résultats des Vérifications Automatiques** — *`[Synthèse]` Portée : bilan global par lot `3.1.1` à `3.1.8`, contrôles `lint`/`test`/`check-version`/`build` et métriques de volumétrie*
- **2. Anomalies Critiques & Violations de Contrat à Corriger en Priorité (`P0`)** — *`[Correctifs prioritaires]` Portée : 5 défauts bloquants pour la fiabilité de `DeltaSync`, la purge « Zéro Trace », les contrats `ComputeWorker` et l'hébergement GitHub Pages*
- **3. Faiblesses, Incohérences & Lacunes de Couverture de Tests (`P1`)** — *`[Durcissement]` Portée : 9 points de robustesse (`DataWorker` RPC, 4 modules sans tests, `APP_VERSION` en dur, cas limites `vault_scope` / import ZIP / OPFS / diagnostic, vigilance build Vite `.wasm`)*
- **4. Lourdeurs, Duplications & Dette Technique Légère (`P2`)** — *`[Assainissement]` Portée : 3 opportunités de factorisation (`recordMappers.ts`, double `quick_check`, dépendances v1 dormantes)*
- **5. Petites Dérives Documentaires à Resynchroniser (`D`)** — *`[Documentation]` Portée : 4 écarts factuels mineurs (`Reflexion`, `Strategie`, `ARCHITECTURE_MAP`, `ANNEXE_2` mode WAL)*
- **6. Protocole de Reprise en Chat Vierge (Plan d'Application Optionnel `Lot 3.1.9`)** — *`[Exécution différée]` Portée : découpage chirurgical proposé (`1–3` fichiers par passe, modèles IA recommandés) et commande de reprise prête à copier*

---

## 1. Verdict Exécutif & Résultats des Vérifications Automatiques

### 1.1. Contrôles techniques exécutés sur le dépôt en l'état (`17/12/2026`)
- **`npm run lint`** (`tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.worker.json`) : **OK (`0` erreur)**.
- **`npm test`** (`node --test` sur `9` suites) : **OK (`50/50` tests réussis en `2,17 s`)**, incluant le garde-fou mécanique `src/__tests__/architectureGuard.test.ts` et le contrôle `0` octet runtime `src/__tests__/contractsZeroRuntime.test.ts`.
- **`npm run check-version`** : **OK (`v2.0.0.0` cohérent entre `src/appEntry.ts`, `index.html`, `package.json`, `metadata.json`, `public/manifest.webmanifest` et `vite.config.ts`)**.
- **`npm run build`** : **OK (`vite build` en `165 ms`, génération de `dist/` et `dist_pret_a_heberger/`)** — *voir point de vigilance `P1.9` concernant le futur bundling du Worker et du `.wasm` dès que `src/appEntry.ts` les importera en Tranche `3.3`*.
- **Volumétrie & garde-fous architecturaux :**
  - `26` fichiers applicatifs dans `src/` (`src/appEntry.ts` + `8` fichiers `src/contracts/` + `4` fichiers `src/compute/` + `13` fichiers `src/data-engine/`), **tous strictement `<= 600` lignes** (plafond max observé : `src/data-engine/recordsRepository.ts` à `459` l.).
  - `index.html` à `31` l. (`< 150` l.), `0` couleur codée en dur hors `src/theme/`, `0` donnée métier dans `localStorage`, `0` `eval()`/`new Function()`, `0` cycle DAG, `0` référence `firebase`, `src/contracts/` compilé par `esbuild` = **`0` octet runtime**.

### 1.2. Bilan par Lot de la Tranche `3.1`

| Lot | Périmètre | Statut audit | Points relevés |
| :--- | :--- | :--- | :--- |
| **`3.1.1`** | Alignements initiaux (`index.html`, `architectureGuard.test.ts`, `tsconfig*.json`, `vite.config.ts`) | **Sain** | `P1.9` (vigilance build `.wasm` en `3.3`), `P2.3` (déps v1 dormantes) |
| **`3.1.2`** | Contrats socle (`core.ts`, `store.ts`, `extensibility.ts`, `entitlements.ts`) | **Très propre (`0` o)** | Aucune anomalie bloquante |
| **`3.1.3`** | Contrats plugins, commandes & workers (`plugins.ts`, `commands.ts`, `workers.ts`, `index.ts`) | **À ajuster (`P0`)** | `P0.4` (`formula_evaluate` chaîne & `rollup_evaluate`), `P1.1` (`init` / `diagnostic` / `backup` RPC) |
| **`3.1.4`** | Utilitaires purs (`uuidv7.ts`, `hlc.ts`, `rankKey.ts`) | **Excellent** | Tests très solides, zéro défaut détecté (`D.3` coquille doc) |
| **`3.1.5`** | Moteur ZIP (`zipEngine.ts`) & DDL SQLite (`sqlDriver.ts`, `schemaDdl.ts`) | **Solide** | `D.4` (note WAL à documenter en Annexe 2) |
| **`3.1.6`** | Pilote OPFS, garde-fous multi-onglets, `FormDrafts` & pont `DataWorker` | **À renforcer (`P1`)** | `P1.1`, `P1.2` (`0` test sur 4 modules), `P1.6`, `P1.7`, `P2.2` |
| **`3.1.7`** | `syncJournalWriter.ts`, `recordsRepository.ts`, `spacesRepository.ts` | **Bogues `P0` critiques** | `P0.1`, `P0.2`, `P0.3`, `P1.4`, `P2.1` |
| **`3.1.8`** | Export/Import `.zip`, Diagnostic anonymisé & `public/sw.js` v2 | **Bon mais à polir** | `P0.5` (`sw.js` sous-dossier), `P1.3`, `P1.5`, `P1.8`, `P2.1` |

---

## 2. Anomalies Critiques & Violations de Contrat à Corriger en Priorité (`P0`)

### `P0.1` — Patch `sync_journal` incomplet dans `src/data-engine/recordsRepository.ts` (`upsertRecord`)
- **Constat précis :** Lors d'une écriture via `upsertRecord()`, l'objet `patch` journalisé dans `sync_journal` ne contient qu'un sous-ensemble réduit (`ownerCarnetId`, `parentId`, `kind`, `rankKey`, `statusCode`, `priorityCode`, `vaultScope`, `deletedAt`, et hors coffre `title`, `facets`, `unknownFields`). Il **omet ~18 colonnes canoniques** : `timeMode`, `startLocal`, `endLocal`, `startTz`, `endTz`, `startUtcMs`, `endUtcMs`, `dueLocal`, `dueUtcMs`, `reminders`, **`encryptedPayload`** *(critique pour les fiches `vault_scope` !)*, `archivedAtMs`, `archivePackId`, `sealedHash`, `recurrenceOriginKey`, `trashedAtMs`, `createdAtMs`, `updatedAtMs`, `createdBy`, `updatedBy`.
- **Risque réel :** Dès la Tranche `4.1` (`DeltaSync`), tout appareil synchronisé depuis `sync_journal` perdra silencieusement les dates, les rappels, les données chiffrées de coffre (`encryptedPayload`), l'archivage et l'idempotence des récurrences.
- **Correction proposée :** Journaliser dans `patch` l'ensemble des colonnes réellement créées ou modifiées (en comparant avec `existing`), tout en respectant l'étanchéité `vault_scope` (en coffre : journaliser `encryptedPayload` + métadonnées de structure non sensibles, jamais de `title`/`facets` en clair ni les champs temporels classés chiffrés).

### `P0.2` — Estampillage `fieldHlc` incomplet et sur-estampillé dans `src/data-engine/recordsRepository.ts` (`upsertRecord`)
- **Constat précis :** À chaque édition métier (`!ctx.isSyncOrReindex`), `upsertRecord()` estampille **systématiquement** `nextFieldHlc.title = ctx.hlc` et `nextFieldHlc.statusCode = ctx.hlc` — même lorsque ni le titre ni le statut n'ont été modifiés — et n'estampille **aucune autre colonne de niveau 1** (`priorityCode`, `parentId`, `rankKey`, dates, `dueLocal`, `reminders`, `archivedAtMs`, `trashedAtMs`, `encryptedPayload`, etc.).
- **Risque réel :** Contredit le contrat de fusion champ par champ par `HLC` (spécification technique de synchronisation `ANNEXE_2_ARCHITECTURE_TECHNIQUE.md §12.3`) : une modification d'un autre champ écrase artificiellement l'horodatage de `title` et `statusCode`, et peut donc écraser une édition distante plus récente sur ces champs non touchés.
- **Correction proposée :** Comparer chaque champ de niveau 1 (et chaque clé de `facets`) avec l'état `existing` et n'écrire `nextFieldHlc[champ] = ctx.hlc` que pour les champs effectivement créés ou modifiés.

### `P0.3` — Purge « Zéro Trace » incomplète sur `derived_field_values` (`brique:prop`) dans `src/data-engine/recordsRepository.ts` (`purgeBriqueFacetZeroTrace`)
- **Constat précis :** La suppression dans `derived_field_values` cible `field_key = ?`, `${briqueId}.%` et `facets.${briqueId}.%`, mais **omet `${briqueId}:%`**. Or le schéma canonique des index dérivés (`ANNEXE_2_ARCHITECTURE_TECHNIQUE.md §12.1`) définit la convention `field_key` sous la forme **`brique:prop`** (séparateur deux-points `:`).
- **Risque réel :** Des lignes résiduelles dans `derived_field_values` survivront à la désactivation `Option B` d'une brique, violant la règle absolue « Zéro Trace ».
- **Correction proposée :** Ajouter `OR field_key LIKE ?` avec `${briqueId}:%` dans `purgeBriqueFacetZeroTrace()` et ajouter une assertion explicite `etats:stateId` dans `src/__tests__/storageRepositories.test.ts`.

### `P0.4` — Contradiction de contrat dans `src/contracts/workers.ts` (`ComputeWorkerRequest`)
- **Constat précis :**
  1. La requête `formula_evaluate` déclare `readonly expression: string` au lieu d'un arbre déclaratif `readonly ast: FormulaAstNode`, ce qui contredit la règle stricte d'interdiction des chaînes exécutables et d'évaluation AST pure (`REGLES_CONCEPTION_DEV.md §4.4`).
  2. La requête `rollup_evaluate` déclare `rollupType: 'sum' | 'count' | 'average' | 'min' | 'max'` et `values: readonly (number | null)[]`, en divergence avec le type canonique `RollupAggregation` défini dans `src/contracts/extensibility.ts` (`'count' | 'sum' | 'sum_cents' | 'avg' | 'min' | 'max' | 'concat'` — `'average'` au lieu de `'avg'`, absence de `'sum_cents'` et `'concat'`, impossibilité de passer des chaînes).
- **Risque réel :** Blocage de typage et divergence de contrat dès l'implémentation de `ComputeWorker` en `Tranche 3.3` et des Rollups/Formules.
- **Correction proposée :** Importer `type { FormulaAstNode, RollupAggregation }` depuis `./extensibility.ts` dans `src/contracts/workers.ts`, remplacer `expression: string` par `ast: FormulaAstNode`, et aligner `rollup_evaluate` sur `aggregation: RollupAggregation` et `values: readonly (number | string | null)[]`.

### `P0.5` — Résolution d'URL erronée en sous-dossier GitHub Pages dans `public/sw.js` (`warmUrlGraphIntoCache`)
- **Constat précis :** Dans `public/sw.js`, `warmUrlGraphIntoCache()` construit les URLs via `new URL(raw, selfOrigin)` en recevant `self.location.origin` (appels lors de `WARM_OFFLINE_CACHE` et `PRECACHE_URLS`). Sur un hébergement statique en sous-dossier (`https://<user>.github.io/<repo>/`), un chemin relatif tel que `./docs/mode-d-emploi.html` est ainsi résolu vers `https://<user>.github.io/docs/mode-d-emploi.html` (`404`) au lieu de `https://<user>.github.io/<repo>/docs/mode-d-emploi.html`. *(Par contraste, `matchAppShellFallback()` utilise déjà correctement `self.location.href`.)*
- **Risque réel :** Échec silencieux du préchauffage hors-ligne de la documentation et des assets sur GitHub Pages.
- **Correction proposée :** Remplacer la base de résolution dans `warmUrlGraphIntoCache()` par `self.location.href` (tout en conservant la vérification d'origine identique `parsed.origin !== self.location.origin`), et ajouter une vérification statique dédiée dans `src/__tests__/diagnosticAndSw.test.ts`.

---

## 3. Faiblesses, Incohérences & Lacunes de Couverture de Tests (`P1`)

### `P1.1` — Câblage RPC incomplet et asymétries dans `DataWorker` (`data.worker.ts`, `workers.ts`, `dataWorkerClient.ts`)
- **`delete_tombstone` non câblé :** Renvoie `NOT_IMPLEMENTED` dans `data.worker.ts`, alors que `deleteRecordTombstone`, `deleteLinkTombstone` et `deleteSpaceTombstone` existent déjà dans les dépôts (zéro blocage DAG).
- **`export_backup_zip` / `import_backup_zip` non câblés & options manquantes :** Le contrat `DataWorkerRequest` ne transporte pas les options utiles (`includeHumanCsv`, `includeDictionaryCsv`, `includeVaultCarnetsInHumanCsv`, `mode`, `restoreDeletedItems`) et `data.worker.ts` renvoie `NOT_IMPLEMENTED`. Comme `data-engine` ne peut pas importer `compute/zipEngine.ts` (règle DAG), prévoir clairement soit l'injection du `ZipCodecContract` côté contrôleur/appelant, soit des primitives de sérialisation/application dans `DataWorker` orchestrées par le `kernel` (`Tranche 3.3`).
- **Type de réponse `init` incomplet :** `DataWorkerSuccessResponse` pour `kind: 'init'` dans `src/contracts/workers.ts` omet `quickCheckStatus`, obligeant `data.worker.ts` et `dataWorkerClient.ts` à bricoler une intersection de type ad-hoc.
- **`get_diagnostic_report` sans métadonnées d'exécution :** La requête `get_diagnostic_report` n'accepte pas de champ optionnel `runtimeInfo`, si bien que `data.worker.ts` génère toujours des valeurs par défaut pour `platformOs`, `browserEngine`, `swState`, `syncTransportType`, `storagePersisted` et `browserQuotaBytes`.
- **HLC potentiellement non monotone via `explicitHlc` :** Dans `data.worker.ts` (`resolveSyncContext`), si un appelant fournit `request.record.hlcUpdated`, ce `HLC` est retourné tel quel sans être injecté dans `hlcClock.receive(explicitHlc)`, risquant un retour arrière horloger sur le `tick()` local suivant.

### `P1.2` — Absence totale de tests unitaires sur 4 modules critiques du Lot `3.1.6`
- **Constat précis :** Aucun fichier de `src/__tests__/` n'importe :
  - `src/data-engine/opfsGuards.ts` (`379` l.) — 3 diagnostics d'indisponibilité OPFS (`private_browsing`, `site_data_blocked`, `api_unsupported`), verrou multi-onglets `Web Locks`/`BroadcastChannel`, classification `QuotaExceededError`, `storage.persist()` ;
  - `src/data-engine/formDraftsStore.ts` (`401` l.) — **blocage absolu d'écriture disque sur `vault_scope`**, debounce `400 ms`, purge automatique `14` jours, plafond de brouillons, isolation stricte Portée 2 (`0` entrée `sync_journal`) ;
  - `src/data-engine/dataWorkerClient.ts` (`355` l.) — corrélation `requestId`, watchdog `15 s` / `30 s`, annulation `AbortSignal`, propagation `onProgress`, tolérance à `1` crash/redémarrage puis escalade ;
  - `src/data-engine/opfsSahpoolDriver.ts` (`388` l.) — nommage/validation des snapshots pré-migration et classification d'erreurs.
- **Amélioration proposée :** Ajouter une suite dédiée `src/__tests__/opfsAndDrafts.test.ts` (mock léger de `Worker` / `navigator.locks` + vrai `NodeSqliteTestDriver` pour `formDraftsStore.ts`) afin de verrouiller mécaniquement ces garanties de sécurité avant la `Tranche 3.3`.

### `P1.3` — Version `'2.0.0.0'` codée en dur hors de `scripts/syncVersion.ts`
- **Constat précis :** `src/data-engine/backupZipExporter.ts` (`DEFAULT_BACKUP_APP_VERSION = '2.0.0.0'`) et `src/data-engine/diagnosticReport.ts` (`runtimeInfo?.appVersion ?? '2.0.0.0'`) codent `'2.0.0.0'` en dur sans être couverts par `scripts/syncVersion.ts`.
- **Risque réel :** Au premier `npm run bump-version` ultérieur, les sauvegardes `.zip` et les rapports de diagnostic continueront d'annoncer `'2.0.0.0'`.
- **Correction proposée :** Transmettre `appVersion` depuis le point d'entrée (`appEntry.ts` ➔ `DataWorker.init`), et/ou rendre `scripts/syncVersion.ts` conscient de ces constantes (ou imposer `appVersion` dans les options avec valeur par défaut synchronisée).

### `P1.4` — Cas limites sécurité & convergence HLC dans `src/data-engine/syncJournalWriter.ts` (`mergeFieldMapsWithHlc`)
- **Champs temporels absents de `ENCRYPTED_SENSITIVE_KEYS` :** La liste protège `title`, `notes`, `description`, `facets`, `unknownFields`, mais omet `startLocal`, `endLocal`, `startTz`, `endTz`, `startUtcMs`, `endUtcMs`, `dueLocal`, `dueUtcMs` et `reminders`, qui sont classés chiffrés sous `vault_scope` dans les règles de chiffrement (`ANNEXE_2_ARCHITECTURE_TECHNIQUE.md §12.5`).
- **HLC figé lors d'une fusion texte long `Option B` :** Quand `localHlc > remoteHlc`, la fusion conserve `nextFieldHlc[fieldPath] = topHlc` (= `localHlc`). Le contenu fusionné porte donc le même `HLC` que l'ancienne version locale non fusionnée, ce qui peut empêcher sa ré-émission vers un pair ayant déjà reçu `localHlc`. Il convient de permettre l'injection d'un `mergedHlc` frais (supérieur à `max(localHlc, remoteHlc)`) lors d'une concaténation effective.
- **Marqueur `[ref:xxxxxxxx]` visible dans la note :** L'ancre d'idempotence `[ref:...]` est insérée directement dans le texte utilisateur de la note ; à arbitrer (soit la conserver discrètement en fin de séparateur, soit détecter l'idempotence par présence de la sous-chaîne / empreinte dans les métadonnées).

### `P1.5` — Cas limites dans `src/data-engine/backupZipImporter.ts`
- **Transition clair ➔ `vault_scope` dans `mergeActiveRecord` :** Si une fiche passe de `vaultScope === null` à `vaultScope !== null` lors d'un `smart_merge`, le `title` en clair local risque d'être conservé à côté du `vaultScope` distant.
- **Index dérivés résiduels sur tombstone entrant :** Quand un tombstone issu du `.zip` supplante une fiche active locale en `smart_merge`, les lignes correspondantes de `derived_field_values` ne sont pas purgées *(seul `derived_fts` est reconstruit en fin d'import)*.
- **Résurrection `restoreDeletedItems: true` asymétrique :** Les `spaces` et `records` ressuscités écrivent une opération `upsert_fields` dans `sync_journal` à `HLC` frais, mais pas les `links` ressuscités, et `media_blobs` ignore l'option `restoreDeletedItems`.

### `P1.6` — Promesse flottante non capturée dans `src/data-engine/opfsGuards.ts` (`createOpfsTabCoordinator`)
- **Constat précis :** Lorsque `autoStart` vaut `true` (défaut), `void start()` est lancé immédiatement sans gestionnaire `.catch(...)`. Si `onBecameLeader()` ou `navigator.locks.request()` rejette, l'exception échappe en `unhandledrejection`.
- **Correction proposée :** Capturer les erreurs dans `start()` (et les router vers un callback optionnel `onError` ou `console.error`) ou passer `autoStart` à `false` par défaut pour que l'appelant attende `await coordinator.start()`.

### `P1.7` — Fermeture irrécupérable en cas d'échec de `importDb()` dans `src/data-engine/opfsSahpoolDriver.ts` (`restorePreMigrationSnapshot`)
- **Constat précis :** `restorePreMigrationSnapshot()` ferme `this.db` avant d'appeler `poolUtil.importDb()`. Si `importDb()` échoue (snapshot corrompu, `QuotaExceededError`), la base reste fermée (`this.db = null`) sans tentative de réouverture sécurisée.
- **Correction proposée :** Encadrer `importDb()` dans un `try/catch` qui tente au moins de rouvrir la base précédente (ou remonte un état d'erreur explicite de récupération) afin de ne pas laisser le pilote dans un état cassé silencieux.

### `P1.8` — Incohérences mineures de comptage dans `src/data-engine/diagnosticReport.ts`
- **`counts.carnets` :** Compte uniquement `kind = 'carnet'`, alors que `backupZipExporter.ts` compte `kind IN ('carnet', 'meta_carnet')`. Aligner les deux ou exposer un sous-compteur cohérent.
- **`computeTrashThresholdWarning` :** Calcule le volume média des éléments en Corbeille uniquement via la table `links` ; si de futures briques référencent des IDs de médias dans `facets` (sans entrée `links`), ce volume serait sous-estimé (soit imposer que tout média attaché crée toujours un `link` `has_media`, soit vérifier aussi `media_blobs` orphelins).

### `P1.9` — Chaîne de build Vite `DataWorker` + `sqlite3.wasm` non encore exercée en production
- **Constat précis :** C'est normal à l'issue de la Tranche `3.1` car `src/appEntry.ts` reste la coquille neutre jusqu'à la `Tranche 3.3` : `npm run build` ne transforme actuellement que `4` modules (`dist/assets/index-*.css` et `index-*.js`, `SW_PRECACHE_MANIFEST` à `2` entrées, `0` fichier `.wasm`).
- **Point de vigilance :** Dès que `src/kernel/` instanciera `DataWorker` en `Tranche 3.3`, vérifier immédiatement `npm run build` puis inspecter `dist/assets/` et `dist/sw.js` pour confirmer que le worker ESM et `sqlite3.wasm` sont bien émis, servis avec des chemins relatifs `./` et injectés dans `SW_PRECACHE_MANIFEST`.

---

## 4. Lourdeurs, Duplications & Dette Technique Légère (`P2`)

### `P2.1` — Duplication de mappers SQLite, requêtes SQL et petits helpers dans `src/data-engine/`
- **Constat précis :** Plusieurs blocs quasi identiques sont copiés-collés dans 2 à 4 fichiers :
  - Mapping ligne SQL ➔ `CanonicalRecord` / `CanonicalSpace` (`recordsRepository.ts`, `spacesRepository.ts`, `backupZipExporter.ts`, `backupZipImporter.ts`) ;
  - Extraction de texte FTS (`extractFtsBodyText` / `extractFtsBodyTextFromFacets`) ;
  - Requête `UPSERT_RECORD_SQL` (dupliquée entre `recordsRepository.ts` et `backupZipImporter.ts`) ;
  - `hasExistingSchemaObjects` (`schemaDdl.ts` et `data.worker.ts`) ;
  - Formatage de nom de snapshot pré-migration (`opfsSahpoolDriver.ts` et `data.worker.ts`) ;
  - Petits utilitaires (`asStr`/`asNum`/`parseJsonObject`, `toExactArrayBuffer`/`toExactBuffer`).
- **Amélioration proposée :** Extraire un sous-module interne court `src/data-engine/recordMappers.ts` (`~150–180` l.) partagé entre les dépôts et les modules d'import/export ZIP. Gain immédiat : suppression de la dérive silencieuse si une colonne évolue, et allègement des 3 plus gros fichiers (`recordsRepository.ts` `459` ➔ `~340` l., `backupZipImporter.ts` `427` ➔ `~350` l., `backupZipExporter.ts` `422` ➔ `~350` l.).

### `P2.2` — Double exécution de `PRAGMA quick_check` au démarrage dans `DataWorker.handleInit`
- **Constat précis :** Sur une base existante à migrer, `data.worker.ts` exécute `driver.quickCheck()` avant le snapshot pré-migration, puis `initializeCanonicalDatabase()` ré-exécute `driver.quickCheck()` immédiatement après.
- **Amélioration proposée :** Ajouter une option `skipInitialQuickCheck?: boolean` à `initializeCanonicalDatabase()` (utilisable uniquement quand l'appelant vient déjà de valider `quickCheck() === 'ok'` dans la même séquence d'ouverture).

### `P2.3` — Dépendances v1 dormantes dans `package.json`
- **Constat précis :** `papaparse`, `@types/papaparse`, `rrule` et `xlsx` sont toujours présentes dans `package.json` mais ne sont importées nulle part en `3.1` (`backupZipExporter.ts` gère son propre CSV natif).
- **Amélioration proposée :** Décider si elles restent volontairement en attente pour la `Tranche 4.4` (`.xlsx`/CSV) — auquel cas `rrule` au moins peut probablement être retiré si le moteur de récurrence est intégralement transplanté depuis `/reference_historique_v1/` sans `rrule`.

---

## 5. Petites Dérives Documentaires à Resynchroniser (`D`)

1. **`D.1` — `regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md` (Bloc Exécutif `§1`) :** mentionne encore *« Phase 8 générée : /Nouveaux_Prompts.md — 13 prompts »* au lieu de `Tranche 3.1 ✅ Clôturée & Stabilisée (50/50 tests)`.
2. **`D.2` — `regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md` (Statut Vivant `§6`) :** indique encore le lancement imminent du Prompt 1 de la Tranche `3.1` au lieu de la clôture `3.1` et de l'ouverture prochaine de la `Tranche 3.2`.
3. **`D.3` — `ARCHITECTURE_MAP.md` (section 2, ligne `src/compute/`) :** coquille typographique *« `rank_key` base64 rééquilibré »* à corriger en **`base-62`** (conforme à `src/compute/rankKey.ts` et aux spécifications).
4. **`D.4` — `regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` (Schéma SQL `§12.1`) :** mentionne encore `PRAGMA journal_mode = WAL`, alors que `src/data-engine/schemaDdl.ts` l'omet intentionnellement car le VFS `opfs-sahpool` de `@sqlite.org/sqlite-wasm` ne supporte pas le mode `WAL`. Ajouter une note explicite dans `ANNEXE_2 §12.1` pour verrouiller cette décision technique.

---

## 6. Protocole de Reprise en Chat Vierge (Plan d'Application Optionnel `Lot 3.1.9`)

Lorsque vous souhaiterez appliquer ces corrections et améliorations dans un **nouveau chat vierge**, vous pourrez choisir librement :
- **Option A (Recommandée avant `Tranche 3.2` / `4.1`) :** Appliquer l'intégralité du micro-lot d'assainissement `3.1.9` (`P0` + `P1` + `P2` + `D`) en **4 courtes passes chirurgicales** (`1–3` fichiers par passe, zéro risque de surcharge) :
  1. **Passe `3.1.9a` (`Neon` ou `Hydrogen`) — Contrats & Intégrité `sync_journal` / `fieldHlc` / Purge Zéro Trace :** `src/contracts/workers.ts`, `src/data-engine/recordsRepository.ts`, `src/data-engine/syncJournalWriter.ts` (`P0.1`, `P0.2`, `P0.3`, `P0.4`, `P1.4`).
  2. **Passe `3.1.9b` (`Hydrogen` ou `Flash`) — Factorisation `recordMappers.ts`, Import/Export ZIP & Diagnostic :** création de `src/data-engine/recordMappers.ts` + retouches ciblées sur `backupZipExporter.ts`, `backupZipImporter.ts`, `diagnosticReport.ts` (`P1.3`, `P1.5`, `P1.8`, `P2.1`).
  3. **Passe `3.1.9c` (`Flash` ou `Hydrogen`) — `DataWorker`, Garde-fous OPFS & `public/sw.js` :** `data.worker.ts`, `dataWorkerClient.ts`, `opfsGuards.ts`, `opfsSahpoolDriver.ts`, `schemaDdl.ts`, `public/sw.js` (`P0.5`, `P1.1`, `P1.6`, `P1.7`, `P2.2`).
  4. **Passe `3.1.9d` (`Flash`) — Couverture tests Lot `3.1.6` & Resynchronisation documentaire :** création de `src/__tests__/opfsAndDrafts.test.ts` + compléments tests `P0`/`P1` + alignements `D.1`–`D.4` (`P1.2`, `D.1`–`D.4`, option `P2.3` selon arbitrage).
- **Option B (Minimaliste) :** N'appliquer que les `5` correctifs **`P0`** (`P0.1` à `P0.5`) + les tests manquants **`P1.2`** et reporter `P1`/`P2` selon besoin.
- **Option C (À la carte) :** Citer uniquement les identifiants souhaités (ex. `P0.1, P0.2, P0.3, P0.4, P0.5, P1.2, D.1–D.4`).

### Message prêt à copier pour démarrer le futur chat vierge

````
Lis /REGLES_PROJET.md, /REPRISE_TRAVAIL.md et /regles-evolutions/Audit_Etat_Situation_Tranche_3_1.md.
Nous voulons appliquer les corrections/améliorations de la Tranche 3.1 consignées dans cet audit avant de passer à la Tranche 3.2 :
- Périmètre souhaité : [indiquer : Option A complète / Option B (P0 + P1.2) / liste d'IDs exacts].
Propose un plan court de validation (ou génère les micro-prompts correspondants) sans incrémenter APP_VERSION.
````
