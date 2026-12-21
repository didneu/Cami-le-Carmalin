# Audit Complet & État des Lieux — Sous-tranche 4.1a (Contrats, Moteurs Purs & Récurrences, SQLite v2 & CRDT Niveau 2, Dépôts/ZIP/`DataWorker`, `EntitlementGate`, `CommandBus` & `ReminderScheduler`)

> **Date de l'audit :** `21/12/2026` · **Modèle d'exécution :** `Neon` (`Prompt 14` — Audit `N+1`) · **Version applicative :** `v2.0.0.0` *(inchangée)*
> **Statut de l'audit :** **`✅ APPLIQUÉ`** *(Étape 5 exécutée le `21/12/2026` — Option A complète `P0.1–P0.3` + `P1.1–P1.8` + `P2.1–P2.2` + `D.1–D.2` + tests unitaires `P0`/`P1` + arbitrages `1A + 2A + 3A + 4A`, `APP_VERSION` `v2.0.0.0` inchangée).*
> **Périmètre audité :** Prompts `1` à `13` (`Sous-tranche 4.1a.1a` à `4.1a.9`) — `src/contracts/{core,store,extensibility,entitlements,plugins,commands,workers,workerQueries,index}.ts`, `src/compute/{dateTimeMath,reminderMath,moduleKeyUtils,searchQueryMatcher,recurrenceMath,recurrenceEngine,compute.worker,computeWorkerClient}.ts`, `src/data-engine/{schemaDdl,recordMappers,hlcFieldMerger,syncJournalWriter,spacesRepository,recordsQueryEngine,recordsRepository,backupZipMergeHelpers,backupZipImporter,backupZipExporter,dataWorkerHandlers,data.worker,dataWorkerClient}.ts`, `src/kernel/{entitlementGate,commandBusBriquesAndTrash,commandBus,commandBusHelpers,reminderScheduler,queryAndUiBus}.ts`, `src/renderer/workspaceViewBuilder.ts` (micro-garde nullabilité `priorityCode`) et les `17` fichiers de tests/gardes associés.

---

## Table des matières

- **1. Verdict Exécutif, Contrôles Automatisés & Conformité** — *Portée : résultats des 5 commandes officielles (`lint`, `test`, `check-version`, `build`, `test:guard` sur `dist/`), volumétrie/anti-compaction, invariants `REGLES_CONCEPTION_DEV.md §6`, contrôle par exception des règles & décisions documentaires `Point 4.0` et bilan Prompt `1..13`*
  - 1.1. Résultats des contrôles automatisés et métriques de volumétrie
  - 1.2. Conformité aux invariants transverses (`§3` & `REGLES_CONCEPTION_DEV.md §6`)
  - 1.3. Contrôle par exception — Conformité aux règles normatives & décisions documentaires (`Point 4.0`)
  - 1.4. Bilan synthétique par prompt (`Prompts 1 à 13`)
- **2. Anomalies Critiques (`P0.1` à `P0.3`)** — *Portée : contournement `vault_scope` Cloud IA via `carnetIds` + 6 filtres `I.3` perdus dans `QueryBus`, fuite de `spaces.payload[facetKey]` après purge Zéro Trace `Option B` / `Undo` de `brique.enable`, et perte silencieuse des effacements `null` de facettes en fusion CRDT*
- **3. Bogues Fonctionnels, Coutures & Écarts Documentaires (`P1.1` à `P1.8`)** — *Portée : collision `recordsById` sur occurrences virtuelles dans `reminderScheduler`, options `PaginatedRecordsQuery` mortes (`A1`/`I.3`), écart `I.7` + lookup `includeDeleted: true` dans `execRecurrenceStep`, doublon contractuel `GetRecordByRecurrenceOriginKeyRequest` + reliquat `recurrence_expand`, divergence `'tags'` vs `'etiquettes'`, `ComputeWorkerClient` sans `teardownWorker()` sur crash, `extractFts5SafeTerms` sur `OR`, et signatures `CoreRecordFacet` / `BriquePlugin`*
- **4. Hygiène, Seuils Préventifs & Durcissement Défensif (`P2.1` à `P2.2`)** — *Portée : 7 modules `4.1a` au-dessus du seuil préventif `450` l. (dont `backupZipExporter.ts` à `26 007 / 26 624` o et `src/contracts/workers.ts` à `578 / 600` l.) et micro-durcissements `DataWorker`/`upsertLink`/`AbortSignal`*
- **5. Dérives Documentaires à Resynchroniser (`D.1` à `D.2`)** — *Portée : mise à jour différée en Étape 5 de `/REPRISE_TRAVAIL.md` et de l'en-tête métriques de `/ARCHITECTURE_MAP.md`*
- **6. Propositions d'Arbitrage, Choix Techniques & Protocole de Reprise en Chat Vierge** — *Portée : regroupement en Options `A / B / C / D`, 4 arbitrages techniques ouverts, avis de délégation `Helium` et bloc standard prêt à copier pour reprise en chat vierge*
- **7. Journal d'Application (Étape 5 — ✅ APPLIQUÉ le `21/12/2026`)** — *Portée : synthèse des correctifs livrés (`P0.1–P0.3`, `P1.1–P1.8`, `P2.1–P2.2`, `D.1–D.2`), scissions préventives `4A` et résultats finaux des 5 contrôles (`30/30` suites, `237/237` tests, `11/11` gardes sur `dist/`)*

---

## 1. Verdict Exécutif, Contrôles Automatisés & Conformité

**Verdict global : Socle de la sous-tranche `4.1a` très solide sur l'architecture DAG, le typage strict, le découpage en micro-modules et la couverture unitaire (`npm run lint`, `229/229` tests, `check-version` `v2.0.0.0`, `npm run build` PWA avec chunk paresseux `recurrenceEngine` et `test:guard` `11/11` sur `dist/`), MAIS l'audit transverse des coutures révèle `3` anomalies critiques (`P0.1`–`P0.3`), `8` défauts fonctionnels ou écarts de spécifications (`P1.1`–`P1.8`), `2` sujets de marge/durcissement (`P2.1`–`P2.2`) et `2` dérives documentaires (`D.1`–`D.2`).**

Les 3 anomalies `P0` portent toutes sur des **coutures inter-modules invisibles aux tests isolés** :
1. **`QueryBus` (`P0.1`)** laisse passer `carnetIds` sans contrôle Cloud IA `vault_scope` sur chaque Carnet de la liste et laisse tomber silencieusement `6` filtres `I.3` de `PaginatedRecordsQuery`.
2. **`CommandBus` ➔ `spacesRepository` (`P0.2`)** laisse survivre `spaces.payload[facetKey]` en SQLite après `brique.purge_zero_trace` (et après `Undo` de `brique.enable`) à cause de `mergePayloadPassThrough`, rompant l'invariant *Zéro Trace* `Option B`.
3. **`recordsRepository` ➔ `hlcFieldMerger` (`P0.3`)** émet des effacements `facets.<brique>.<prop>: null` que `mergeFieldMapsWithHlc` rejette silencieusement hors des 4 chemins codés en dur dans `KNOWN_NULLABLE_SCHEMA_KEYS`.

Note recette navigateur : conformément au périmètre de `4.1a` (socle pur sans UI visible hormis la micro-garde vérifiée `if (record.priorityCode)` dans `src/renderer/workspaceViewBuilder.ts:349-353`), aucune recette navigateur n'a été déclenchée en lecture seule.

### 1.1. Résultats des contrôles automatisés et métriques de volumétrie

| Contrôle (ordre strict) | Commande bornée (`timeout -k 3`) | Statut | Détail mesuré |
| :--- | :--- | :---: | :--- |
| **1. Typage strict + Worker** | `npm run lint` | **PASS** | `0` erreur (`tsc --noEmit` + `tsc -p tsconfig.worker.json --noEmit`) |
| **2. Suite complète & Garde-fou** | `npm test` | **PASS** | **`30 / 30`** fichiers · **`229 / 229`** tests passants (`0` échec, `41 408 ms`) |
| **3. Cohérence version** | `npm run check-version` | **PASS** | **`v2.0.0.0`** cohérente sur les `6` cibles |
| **4. Build PWA hors-ligne** | `npm run build` | **PASS** | `51` modules (`1,40 s`) · `index-*.js` `309,14 Ko` (`89,84 Ko` gzip) · `recurrenceEngine-*.js` **`13,07 Ko`** (chunk dynamique paresseux) · `data.worker-*.js` `422,97 Ko` · `compute.worker-*.js` `14,85 Ko` |
| **5. Garde-fou sur `dist/`** | `npm run test:guard` | **PASS** | **`11 / 11`** contrôles passants (`1 622 ms`, précache `dist/sw.js` & chemins `./` conformes) |

- **Volumétrie des modules applicatifs (`<= 600` l. dur / `<= 26 624` o dur / `450` l. préventif) :** `0` dépassement dur, mais **`7` modules `4.1a` dépassent le seuil préventif `450` l.** :
  - `src/contracts/workers.ts` : **`578` l.** / `17 816` o *(à 22 l. du plafond dur `600` l.)*
  - `src/data-engine/dataWorkerClient.ts` : **`535` l.** / `18 429` o
  - `src/data-engine/backupZipExporter.ts` : **`502` l.** / **`26 007` o** *(à `617` octets du plafond dur `26 624` o !)*
  - `src/data-engine/hlcFieldMerger.ts` : **`493` l.** / `20 091` o
  - `src/compute/computeWorkerClient.ts` : **`488` l.** / `16 730` o
  - `src/kernel/reminderScheduler.ts` : **`473` l.** / `16 074` o
  - `src/data-engine/recordsRepository.ts` : **`460` l.** / `23 263` o
- **Volumétrie des tests (`< 1 500` l. dur) :** tous conformes ; les plus denses sont `architectureGuard.test.ts` (`1 437` l.), `commandBusAndUndo.test.ts` (`1 332` l.), `storageRepositories.test.ts` (`1 209` l.) et `storageSchema.test.ts` (`1 087` l.).

### 1.2. Conformité aux invariants transverses (`§3` & `REGLES_CONCEPTION_DEV.md §6`)

- **Contrats `0` octet runtime :** ✅ validé (`contractsZeroRuntime.test.ts` — compilation `esbuild` strictement vide sur `index.ts` et `aiPilot.ts`).
- **DAG étanche & sécurité statique :** ✅ `0` fuite vers `/reference_historique_v1/`, `0` import interdit entre compartiments, `0` `eval()`, `0` `new Function()`, `0` `new RegExp(userInput)`, `0` `window.alert`/`confirm`/`open`, `0` `innerHTML`/`insertAdjacentHTML` dans `src/{contracts,compute,data-engine,kernel}/`, requêtes SQL 100 % paramétrées et échappement FTS5 sûr.
- **Migration SQLite `1 ➔ 2` & Rollback :** ✅ `schemaDdl.ts` recrée les `34` colonnes explicitement, les `9` index, `derived_fts` sans fuite `vault_scope`, invoque `onBeforeMigration(1, 2)`, bloque sur `PRAGMA quick_check !== 'ok'`, et `storageSchema.test.ts` valide le rollback atomique et l'idempotence.
- **Mémoire `ComputeWorker` `Option A` :** ✅ `0 Mo` au boot, `idlePolicy: 'immediate'` (`0 ms`) / `'interactive'` (`3 000 ms`), `await import('./recurrenceEngine.ts')` paresseux prouvé par le chunk séparé `dist/assets/recurrenceEngine-*.js` (`13,07 Ko`) — *hors défaut `P1.6` sur `port.onerror`*.
- **Validation `CarnetBlueprint` (`F.1`) :** ✅ `architectureTemplateGuard.ts` est bien aligné sur `CarnetBlueprint` (`templateId`, `publicGroup: 'particuliers' | 'entreprises'`, `defaultEnabledModules`, `schemaVersion`).
- **Harnais & anti-gel (`§2.10.1`) :** ✅ tous les scripts `package.json` passent par `scripts/runTestsSafe.mjs` avec `--test-timeout` ; tests négatifs présents sur chaque suite (rollback, saisies hostiles, cycles `start/dispose`, `AbortSignal`, `terminate()`).
- **Invariants présentant un écart détecté :** `A1` (`P0.1`, `P1.2`), `vault_scope` Cloud IA (`P0.1`), *Zéro Trace* `Option B` (`P0.2`), CRDT Niveau 2 effacement de facettes (`P0.3`), `I.7` récurrences (`P1.3`), `I.8` occurrences virtuelles multiples (`P1.1`).

### 1.3. Contrôle par exception — Conformité aux règles normatives & décisions documentaires (`Point 4.0`)

Contrôle vérifié sur les arbitrages `Point 4.0` applicables à `4.1a` (`I.1`–`I.8`, `I.12`, `D.4`, `E.1`–`E.2`, `F.1`, `F.4`, `Option A`, `Option M1`, `REGLES_CONCEPTION_DEV.md §2–§6`) :
- **Conformes (`0` écart) :** `I.1` (`priority_code` nullable + `'faible'` en DDL/mappers/ZIP/UI micro-garde), `D.4` (types `LinkMeta`/`CarnetBlueprint`/export `data/`), `E.1`–`E.2` (`feature:no_ads` retiré en `gratuit`/`trial`/`downgraded_readonly` et préservé si licence payante/add-on), `F.1` (`CarnetBlueprint` + `architectureTemplateGuard.ts`), `F.4` (délais/structure), `Option A` (`0 ms`/`3 000 ms` + `import()` paresseux `recurrenceEngine`).
- **Écarts détectés (consignés en §2–§3) :**
  - `I.2` : `CoreRecordFacet` dans `src/contracts/store.ts` incomplet (`P1.8`) ; `RESERVED_NATIVE_FACET_KEYS` sans `'planification-capacite'` ni `'acteurs'` (`P1.5`).
  - `I.3` : 6 filtres perdus dans `QueryBus` (`P0.1`) ; `searchMode: 'regex'`, `searchCaseSensitive`, `sortBy: 'facet'`/`sortFacetKey` non câblés (`P1.2`).
  - `I.4` & `Option M1` : fuite `spaces.payload[facetKey]` après purge Zéro Trace (`P0.2`) ; `BriquePlugin.canArchiveRecords` / `BriqueUsageReport` / `getDataDictionaryEntries` incomplets (`P1.8`) ; `MULTI_INSTANCE_BRIQUE_IDS` élargi vs `REGLES_CONCEPTION_DEV.md §4.2` (`P1.5`).
  - `I.5` : divergence `'brique:tags'` vs `'etiquettes'` (`P1.5`).
  - `I.6` : conforme (mémorisation/restauration `facets.core.preTrashStatus`, détachement orphelin, réouverture `'termine'` & `'archivable'`, `DST`-safe `deltaDays`), sous réserve de `P0.3` pour la synchro distante de l'effacement `preTrashStatus: null`.
  - `I.7` : `facets.recurrences` supprimé entièrement au lieu de conserver `{ parentSeriesId, originDate, occIdx, isException }` + lookup `includeDeleted: true` (`P1.3`).
  - `I.8` : conforme sur `setTimeout` unique, overflow 32-bit, `preserveUpdatedAtMs`, `vault_scope` Web Notification et purge `90` j, mais collision `recordsById` sur plusieurs occurrences virtuelles d'une même série (`P1.1`).

### 1.4. Bilan synthétique par prompt (`Prompts 1 à 13`)

| Prompt | Lot / Périmètre | État | Constats rattachés |
| :---: | :--- | :---: | :--- |
| **1** | `4.1a.1a` — `core.ts`, `store.ts`, `extensibility.ts` | ⚠️ Partiel | `P1.8` (`CoreRecordFacet`) |
| **2** | `4.1a.1b` — `entitlements.ts`, `plugins.ts`, `commands.ts` | ⚠️ Partiel | `P1.8` (`BriquePlugin` / `I.4`) |
| **3** | `4.1a.1c` — `workerQueries.ts`, `workers.ts`, `index.ts` | ⚠️ Partiel | `P1.4` (doublon divergent), `P2.1` (`workers.ts` `578` l.) |
| **4** | `4.1a.2a` — `dateTimeMath.ts`, `reminderMath.ts`, `moduleKeyUtils.ts` | ⚠️ Partiel | `P1.5` (`'etiquettes'` vs `'tags'`, clés réservées) |
| **5** | `4.1a.2b` — `searchQueryMatcher.ts` | ⚠️ Partiel | `P1.7` (`extractFts5SafeTerms` sur `OR`), `P1.2` (casse/regex) |
| **6** | `4.1a.3` — `recurrenceMath.ts`, `recurrenceEngine.ts`, `compute.worker.ts`, `computeWorkerClient.ts` | ⚠️ Partiel | `P1.4` (`recurrence_expand`), `P1.6` (`port.onerror`), `P2.1` |
| **7** | `4.1a.4` — `schemaDdl.ts`, `recordMappers.ts`, `workspaceViewBuilder.ts` | ✅ Conforme | `0` défaut (`priorityCode` micro-garde & migration `1 ➔ 2` OK) |
| **8** | `4.1a.5` — `hlcFieldMerger.ts`, `syncJournalWriter.ts`, `spacesRepository.ts` | ❌ Critique | `P0.2` (`mergePayloadPassThrough`), `P0.3` (`null` facettes CRDT), `P2.1` |
| **9** | `4.1a.6a` — `recordsQueryEngine.ts`, `recordsRepository.ts` | ⚠️ Partiel | `P1.2` (`regex`/`caseSensitive`/`sortBy: 'facet'`), `P2.1`, `P2.2` |
| **10** | `4.1a.6b` & `4.1a.7` — `backupZip*`, `dataWorkerHandlers.ts`, `data.worker.ts`, `dataWorkerClient.ts` | ⚠️ Partiel | `P2.1` (`backupZipExporter.ts` `26 007` o, `dataWorkerClient.ts` `535` l.), `P2.2` |
| **11** | `4.1a.8` — `entitlementGate.ts`, `commandBusBriquesAndTrash.ts`, `commandBus.ts`, `commandBusHelpers.ts` | ❌ Critique | `P0.2` (purge `spaces.payload` & `Undo`), `P1.3` (`I.7`), `P1.5` (`tags`) |
| **12** | `4.1a.9` — `reminderScheduler.ts`, `queryAndUiBus.ts` | ❌ Critique | `P0.1` (`vault_scope` `carnetIds` + 6 filtres perdus), `P1.1`, `P2.1` |
| **13** | `4.1a` Gardes & Cartographie (`architectureTemplateGuard.ts`, `architectureGuard.test.ts`, `ARCHITECTURE_MAP.md`) | ⚠️ Partiel | `D.1` (`/REPRISE_TRAVAIL.md`), `D.2` (`ARCHITECTURE_MAP.md` l. 5) |

---

## 2. Anomalies Critiques (`P0.1` à `P0.3`)

### `P0.1` — Contournement `vault_scope` Cloud IA via `carnetIds` et perte silencieuse de 6 filtres `I.3` dans `QueryBus`
- **Fichier & lignes :** `src/kernel/queryAndUiBus.ts:113-138` (`buildSanitizedPaginatedQuery`) et `219-256` (`queryRecords`).
- **Risque concret :**
  1. **Faille d'étanchéité Cloud IA (`Arbitrage n°29`) :** lorsque `actorKind === 'ai' && cloudContext === true` et que la requête fournit `carnetIds` (ex. `ownerCarnetId: carnetPublic` et `carnetIds: [carnetPublic, carnetCoffre]`), `queryRecords` (l. 225) ne vérifie `isCarnetBlockedForCloudAi` que sur `cleanQuery.ownerCarnetId`, jamais sur les éléments de `cleanQuery.carnetIds`. Or `recordsQueryEngine.ts:239-241` donne priorité absolue à `carnetIds` sur `ownerCarnetId`. De plus, si `ownerCarnetId` est dans `allowVaultOptInCarnetIds` (l. 230), la page entière est renvoyée **sans filtrage** même pour des fiches coffrées issues d'un autre Carnet de `carnetIds`.
  2. **Rupture fonctionnelle (`I.3` & invariant `A1`) :** `buildSanitizedPaginatedQuery` omet `onlyTrashed`, `searchMode`, `searchCaseSensitive`, `nowUtcMs`, `facetFilters` et `sortFacetKey`. Toute vue ou requête passant par `QueryBus` perd ces 6 critères.
- **Piste corrective :**
  - Relayer les 6 champs manquants dans `buildSanitizedPaginatedQuery` (en clonant `facetFilters`).
  - Dans `queryRecords` lorsque `cloudAi === true` et `cleanQuery.carnetIds !== undefined`, filtrer chaque ID de `carnetIds` via `isCarnetBlockedForCloudAi(cid, optInIds)` avant d'interroger `dataPort.queryRecords` (retourner une page vide avec `excludedVaultCount` si tous sont bloqués), puis filtrer les items retournés sur `item.ownerCarnetId` et `item.vaultScope === null` pour tout Carnet hors `optInIds`.
  - Ajouter 2 tests dédiés dans `src/__tests__/queryUiBusAndCrashGuard.test.ts` (relais des 6 filtres + test négatif Cloud IA avec `carnetIds` mixant public/opt-in et coffre).

### `P0.2` — Fuite de configuration de brique dans `spaces.payload` après purge « Zéro Trace » `Option B` et `Undo` de `brique.enable`
- **Fichiers & lignes :** `src/kernel/commandBusBriquesAndTrash.ts:153-159, 186-192` ; `src/data-engine/spacesRepository.ts:56-81, 143` ; `src/data-engine/recordsRepository.ts:380-459`.
- **Risque concret :**
  - Dans `execBriquePurgeZeroTraceStep` (l. 187–191), le bus construit `nextPayload`, exécute `delete nextPayload[check.facetKey]` et appelle `dataPort.upsertSpace({ ...sp, payload: nextPayload })`.
  - Or `spacesRepository.upsertSpace` (l. 143) appelle `mergePayloadPassThrough(ex.payload, input.payload)`, qui clone `ex.payload` et **ne retire jamais une clé absente** (et refuse même `null` sur un objet simple l. 77).
  - Résultat : la configuration utilisateur de la brique/instance purgée (`spaces.payload[facetKey]`, incluant `instanceLabel`, libellés ou listes personnalisées) **reste présente dans SQLite** après une purge censée être « Zéro Trace » (`Option B` / `I.4`). Le même problème laisse une clé résiduelle après `Undo` d'un `brique.enable` ayant créé `spaces.payload[moduleKey]`.
- **Piste corrective :**
  - **Option chirurgicale propre :** supprimer atomiquement `payload[facetKey]` (et ses clés `field_hlc` correspondantes + retrait de `enabledModules` si souhaité, ou via une option explicite `removePayloadKeys?: readonly string[]` / nettoyage dans `purgeBriqueFacetZeroTrace` côté `recordsRepository.ts` en mettant à jour la ligne `spaces` dans la même transaction SQLite), et supporter le retrait ciblé d'une clé de configuration brique lors de l'`Undo` de `brique.enable` sans compromettre le « Unknown-Field Pass-Through » sur toutes les autres clés.
  - Ajouter des tests de bout en bout sur SQLite réel dans `commandBusAndUndo.test.ts` et `storageRepositories.test.ts` prouvant que `spaces.payload[facetKey]` est strictement `undefined` après purge et après `Undo` de `brique.enable`, tandis qu'un champ inconnu voisin (`futureV3Flag`) survit intact.

### `P0.3` — Effacements (`null`) de propriétés de facettes silencieusement ignorés en fusion CRDT
- **Fichier & lignes :** `src/data-engine/hlcFieldMerger.ts:34-48, 255-259, 314`.
- **Risque concret :**
  - `recordsRepository.upsertRecord` produit des patches différentiels `facets.<brique>.<prop>: null` lorsqu'une propriété de facette est effacée (`computeDifferentialPatch`).
  - Lors de la fusion CRDT (`mergeFieldMapsWithHlc`, l. 314), `if (remoteVal === null && !isNullableAllowedPath(fieldPath, localVal)) return;` rejette tout chemin `facets.*` absent de `KNOWN_NULLABLE_SCHEMA_KEYS` (qui ne cite que 4 chemins `facets.*` : `statuts.customStatusId`, `priorites.customPriorityId`, `core.description`, `core.notes`).
  - Conséquence : tout effacement distant sur `facets.core.preTrashStatus`, `facets.core.previousParentId`, `facets.core.statusBeforeComplete`, ou sur n'importe quelle brique (`categories:*`, `etats_personnalises:*`, `finance`, `tags`/`etiquettes`, `checklists`, etc.) est **silencieusement perdu** en synchronisation multi-appareils ou en `smart_merge`.
- **Piste corrective :**
  - Compléter `KNOWN_NULLABLE_SCHEMA_KEYS` avec `facets.core.preTrashStatus`, `facets.core.previousParentId`, `facets.core.statusBeforeComplete`.
  - Dans `isNullableAllowedPath(fieldPath, existingVal)`, autoriser `null` sur toute feuille `facets.<brique>.<prop>` (`segs.length >= 3`, hors `__unknown_fields__`) lorsque `existingVal` n'est pas un objet simple (ou gérer l'effacement explicite tout en maintenant l'interdiction absolue d'écraser une clé racine inconnue ou un sac `__unknown_fields__` par `null`).
  - Vérifier que le test négatif `Pass-Through` (`crdtFieldMerger.test.ts:488`) reste 100 % vert et ajouter un test couvrant l'effacement CRDT d'une propriété de facette (ex. `facets.core.preTrashStatus: null` et `facets.finance.budget: null`).

---

## 3. Bogues Fonctionnels, Coutures & Écarts Documentaires (`P1.1` à `P1.8`)

### `P1.1` — Collision `recordsById` dans `reminderScheduler.ts` sur plusieurs occurrences virtuelles d'une même série
- **Fichier & lignes :** `src/kernel/reminderScheduler.ts:380-407` (et `src/compute/reminderMath.ts` pour la clé d'occurrence).
- **Risque concret :** plusieurs occurrences virtuelles d'une même série partagent `record.id === seriesId` et ne diffèrent que par `originDate` / `startLocal`. `recordsById.set(record.id, record)` écrase les occurrences précédentes ; `dismiss()` ou `snooze()` sur la 1ʳᵉ occurrence enregistre alors l'acquittement dans `local_device_kv` sous l'`originDate` de la dernière occurrence, laissant la 1ʳᵉ sonner indéfiniment.
- **Piste corrective :** conserver une clé d'instance composite (`${record.id}|${record.originDate ?? record.startLocal ?? record.dueLocal ?? ''}`) reliant chaque candidat retourné par `collectDueAndUpcomingReminders` à son `ReminderSchedulerRecord` exact (et l'inclure dans `alertKey`), avec un test dédié sur 2 occurrences virtuelles échues de la même série dans `reminderScheduler.test.ts`.

### `P1.2` — Options `PaginatedRecordsQuery` déclarées mais ignorées (`searchMode: 'regex'`, `searchCaseSensitive`, `sortBy: 'facet'` / `sortFacetKey`) — Invariant `A1` & `I.3`
- **Fichiers & lignes :** `src/data-engine/recordsQueryEngine.ts:166-189, 370-437` ; `src/compute/searchQueryMatcher.ts` ; `src/contracts/workerQueries.ts:36-96`.
- **Risque concret :** `searchMode: 'regex'` exécute en silence le matcher booléen (sans mode Regex ni retour d'erreur anti-ReDoS), `searchCaseSensitive: true` est ignoré, et `sortBy: 'facet'` + `sortFacetKey` retombe silencieusement sur `r.rank_key`. Cela contredit l'invariant `A1` (*zéro option déclarée morte*) et `I.3`.
- **Piste corrective :** *soumis à l'Arbitrage 1* — implémenter `searchCaseSensitive`, le tri `'facet'` par `sortFacetKey` en Voie 2 et le mode `'regex'` borné anti-ReDoS (ou retirer temporairement les champs non encore livrés jusqu'à `4.1b`).

### `P1.3` — Écart documentaire `I.7` & mutation d'une occurrence purgée dans `execRecurrenceStep`
- **Fichier & lignes :** `src/kernel/commandBusHelpers.ts:342-377`.
- **Risque concret :**
  1. `execRecurrenceStep` (l. 343) appelle `getRecordByRecurrenceOriginKey(cid, originKey, true)` (`includeDeleted: true`). Si l'occurrence avait été purgée définitivement (`deletedAt !== null`), `execRecurrenceStep` met à jour et resauvegarde une fiche toujours tombstonée (`deletedAt !== null`) au lieu d'en créer une vivante (l'index unique partiel `WHERE deleted_at IS NULL` autorisant un nouvel `UUIDv7` actif).
  2. `delete baseFacets.recurrences` (l. 353) supprime tout `facets.recurrences` au lieu de ne retirer que `rule`/`endRule`/`freq`/`frequency` et de conserver `{ parentSeriesId, originDate, occIdx, isException }` (`I.7`), privant `<symbol id="cami-ico-recurrence-exception">` (`src/ui-kit/badge.ts:53,139`) de son drapeau natif `isException`.
- **Piste corrective :** passer `includeDeleted: false` au lookup `O(1)` (et au repli `queryAllRecords`), et *selon l'Arbitrage 2* restaurer `{ parentSeriesId, originDate, occIdx, isException }` dans `facets.recurrences` (`isException: cmd.kind === 'record.detach_recurrence'`).

### `P1.4` — Dérive contractuelle `GetRecordByRecurrenceOriginKeyRequest` & reliquat `recurrence_expand`
- **Fichiers & lignes :** `src/contracts/workerQueries.ts:184-189` vs `src/contracts/workers.ts:186-192, 454-460` ; `src/compute/compute.worker.ts:345`.
- **Risque concret :** le type exporté `GetRecordByRecurrenceOriginKeyRequest` dans `workerQueries.ts` expose `carnetId: UUIDv7` (sans `null`, sans `includeDeleted?`), alors que `DataWorkerRequest` dans `workers.ts` redéfinit une variante inline avec `ownerCarnetId: UUIDv7 | null` et `includeDeleted?: boolean`. En parallèle, `ComputeWorkerRequest` garde une commande morte `recurrence_expand` (`NOT_IMPLEMENTED`) en doublon de `expand_recurrences`.
- **Piste corrective :** aligner `GetRecordByRecurrenceOriginKeyRequest` sur `ownerCarnetId: UUIDv7 | null` + `includeDeleted?: boolean` et l'importer dans `DataWorkerRequest` (`workers.ts`) ; supprimer le doublon mort `recurrence_expand` (ou vérifier son test négatif `NOT_IMPLEMENTED` dans `computeWorker.test.ts` en le basculant sur un `kind` inconnu/test dédié).

### `P1.5` — Divergence `'tags'` vs `'etiquettes'` et périmètre `moduleKeyUtils.ts`
- **Fichiers & lignes :** `src/kernel/entitlementGate.ts:27` vs `src/compute/moduleKeyUtils.ts:40-60`.
- **Risque concret :** `EntitlementGate` autorise `'brique:tags'` en étage Gratuit alors que `moduleKeyUtils.ts` déclare `'etiquettes'` en multi-instance : `entitlementGate.can('brique:etiquettes:<uuid>')` échoue à tort en mode licencié `gratuit`/`plus` ! Par ailleurs, `RESERVED_NATIVE_FACET_KEYS` (`moduleKeyUtils.ts:40-48`) omet `'planification-capacite'` et `'acteurs'` (`I.2`), et `MULTI_INSTANCE_BRIQUE_IDS` contient 5 briques de plus que `REGLES_CONCEPTION_DEV.md §4.2`.
- **Piste corrective :** *soumis à l'Arbitrage 3* — unifier l'identifiant entre `entitlementGate.ts` et `moduleKeyUtils.ts` et confirmer les listes `MULTI_INSTANCE_BRIQUE_IDS` et `RESERVED_NATIVE_FACET_KEYS`.

### `P1.6` — `ComputeWorkerClient` ne démonte pas le Worker crashé sur `port.onerror`
- **Fichier & lignes :** `src/compute/computeWorkerClient.ts:363-376`.
- **Risque concret :** après une erreur fatale du Worker (`port.onerror`), `this.rejectAllPending(...)` rejette les promesses en cours mais `this.teardownWorker()` n'est pas appelé : `this.worker` reste accroché au Worker crashé et tout appel ultérieur échoue au lieu de déclencher un respawn paresseux propre.
- **Piste corrective :** appeler `this.teardownWorker()` dans `port.onerror` et ajouter un test de respawn post-crash dans `src/__tests__/computeWorker.test.ts`.

### `P1.7` — `extractFts5SafeTerms` traite un nœud `OR` comme conjonctif (`AND`)
- **Fichier & lignes :** `src/compute/searchQueryMatcher.ts:332-352` (et `src/__tests__/searchQueryMatcher.test.ts:137-140`).
- **Risque concret :** pour `impot OR urssaf`, `extractFts5SafeTerms` retourne `['impot', 'urssaf']`. Bien que `recordsQueryEngine.ts` s'en protège en Voie 2 via son propre `collectConjunctiveFtsTerms`, tout autre consommateur utilisant `extractFts5SafeTerms` comme termes obligatoires `FTS5 AND` subirait des faux négatifs sur `OR`.
- **Piste corrective :** retourner `[]` sur un nœud `or` dans `collectRequiredFts5SafeTerms` (véritables termes conjonctifs obligatoires) et mettre à jour `searchQueryMatcher.test.ts:137-140` — ou clarifier/scinder l'API si une extraction de termes de surlignage est souhaitée.

### `P1.8` — Signatures incomplètes dans `src/contracts/store.ts` (`I.2`) et `src/contracts/plugins.ts` (`I.4`)
- **Fichiers & lignes :** `src/contracts/store.ts:322-325` ; `src/contracts/plugins.ts:89-165`.
- **Risque concret :** `CoreRecordFacet` ne déclare pas encore les champs déjà écrits par `CommandBus` (`preTrashStatus?`, `previousParentId?`, `statusBeforeComplete?`) ni ceux prévus pour `4.1b`/`4.4` (`v1SourceId?`, `icsUid?`). Dans `plugins.ts`, `BriquePlugin.canArchiveRecords?(): boolean` ne porte pas la signature `(records, space): BriqueArchiveGuardResult` (`I.4`), et `BriqueUsageReport` / `getDataDictionaryEntries` manquent `instanceId?: string` (`I.4`).
- **Piste corrective :** enrichir ces interfaces de manière strictement rétrocompatible (propriétés/paramètres optionnels, `0` octet runtime préservé).

---

## 4. Hygiène, Seuils Préventifs & Durcissement Défensif (`P2.1` à `P2.2`)

### `P2.1` — Marge très serrée sous les plafonds durs (`<= 600` l. / `<= 26 624` o) sur 2 modules `4.1a` (et 5 autres `> 450` l.)
- **Fichiers concernés :**
  - **Prioritaires :** `src/data-engine/backupZipExporter.ts` (**`502` l. / `26 007` o** — marge restante de **`617` octets** avant échec du garde-fou !) et `src/contracts/workers.ts` (**`578` l.** — marge restante de **`22` lignes** avant échec du plafond dur `600` l.).
  - **À surveiller (`> 450` l. mais marge confortable) :** `dataWorkerClient.ts` (`535` l.), `hlcFieldMerger.ts` (`493` l.), `computeWorkerClient.ts` (`488` l.), `reminderScheduler.ts` (`473` l.), `recordsRepository.ts` (`460` l.).
- **Piste corrective :** *soumis à l'Arbitrage 4* — scinder dès maintenant `backupZipExporter.ts` (extraire `backupZipCsvHelpers.ts`) et alléger `src/contracts/workers.ts` (déplacer les contrats `ComputeWorker*` dans `workerQueries.ts` ou un fichier dédié — en mettant à jour `EXPECTED_CONTRACT_FILES` dans `contractsZeroRuntime.test.ts` si nouveau fichier).

### `P2.2` — Micro-durcissements défensifs `DataWorker` / `recordsRepository` / `backupZipImporter`
- **Points ciblés :**
  1. `src/data-engine/dataWorkerHandlers.ts:251` (`handlePurgeBriqueFacet`) : si `req.briqueId` ET `req.instanceId` sont fournis conjointement, vérifier que `parseBriqueModuleKey(req.instanceId).briqueId === req.briqueId` (rejet `VALIDATION_ERROR` sinon, par symétrie avec `commandBusBriquesAndTrash.ts:173`).
  2. `src/data-engine/recordsRepository.ts:286-329` (`upsertLink`) : ajouter un contrôle différentiel avant écriture dans `sync_journal` pour éviter les opérations no-op répétées.
  3. `src/data-engine/backupZipImporter.ts:385` : ajouter `checkAbort(options.signal, emit)` dans la boucle `mediaBlobs` par symétrie avec `spaces`/`records`/`links`.

---

## 5. Dérives Documentaires à Resynchroniser (`D.1` à `D.2`)

- **`D.1` — `/REPRISE_TRAVAIL.md` :** indique encore la clôture `Session 4.0.8` (`Point 4.0`) et la prochaine action `Phase 8 de la sous-tranche 4.1a`. À actualiser en Étape 5 (`STATUT: INACTIF`, clôture `4.1a` + audit `Prompt 14`, prochaine action : `Phase 8` de la sous-tranche `4.1b`).
- **`D.2` — `/ARCHITECTURE_MAP.md` (ligne 5) :** la §2 recense déjà les nouveaux modules `4.1a`, mais la ligne 5 conserve les anciens totaux Étape 3 (`68` modules, `25/25` suites / `176/176` tests) au lieu de l'état réel (`30/30` suites, `229/229` tests, `11/11` gardes). À resynchroniser en Étape 5 avec les chiffres finaux post-assainissement.
- *Contrôle `/REGLES_PROJET.md §2.0` :* le présent fichier d'audit est un compte-rendu ponctuel de fin de sous-tranche (non normatif) ; aucun ajout aux listes de lectures obligatoires ni modification de `/REGLE_SYSTEME_AI_STUDIO.md` n'est requis.

---

## 6. Propositions d'Arbitrage, Choix Techniques & Protocole de Reprise en Chat Vierge

### 6.1. Options proposées

- **Option A — Assainissement complet (recommandée) :** `P0.1–P0.3` + `P1.1–P1.8` + `P2.1–P2.2` + `D.1–D.2` + tous les tests unitaires de régression associés. Laisse un socle `4.1a` irréprochable et confortable en marge modulaire avant d'ouvrir `4.1b`.
- **Option B — Critique `P0` + majeurs fonctionnels prioritaires :** `P0.1–P0.3` + `P1.1`, `P1.3` (lookup), `P1.5`, `P1.6` + `D.1–D.2` + tests unitaires `P0`/`P1` correspondants (reporte `P1.2`, `P1.4`, `P1.7`, `P1.8`, `P2.1–P2.2`).
- **Option C — À la carte par IDs :** sélection libre des identifiants souhaités (ex. `P0.1, P0.2, P0.3, P1.1, P1.3, P1.5, P2.1, D.1, D.2`).
- **Option D — Report en chat vierge :** conserver l'état des lieux sauvegardé ici, pousser sur GitHub, et exécuter l'Étape 5 dans un nouveau chat vierge.

### 6.2. Choix techniques à arbitrer (`1` à `4`)

1. **Arbitrage 1 (`P1.2` — `PaginatedRecordsQuery` & Invariant `A1`) :**
   - **`1A` (Recommandé) :** Implémenter dès maintenant `searchCaseSensitive`, le tri RAM `'facet'` (`sortFacetKey`) et un mode `'regex'` borné avec validation statique anti-ReDoS (sans risque de gel).
   - **`1B` :** Retirer temporairement `searchMode: 'regex'`, `searchCaseSensitive` et `sortBy: 'facet'`/`sortFacetKey` jusqu'à `4.1b` pour respecter strictement `A1` sans alourdir `4.1a`.
2. **Arbitrage 2 (`P1.3` — Métadonnées `facets.recurrences` sur occurrence matérialisée `I.7`) :**
   - **`2A` (Recommandé, conforme `I.7`) :** Ne retirer que `rule`/`endRule`/`freq`/`frequency` et conserver `{ parentSeriesId, originDate, occIdx, isException }` dans `facets.recurrences` (alimente `<symbol id="cami-ico-recurrence-exception">`).
   - **`2B` :** Conserver la suppression complète de `facets.recurrences` (et corriger uniquement le lookup `includeDeleted: false`).
3. **Arbitrage 3 (`P1.5` — Identifiant `'etiquettes'` vs `'tags'` & `MULTI_INSTANCE_BRIQUE_IDS`) :**
   - **`3A` (Recommandé) :** Unifier sur `'etiquettes'` (cohérent avec le français canonique `priorites`, `categories`, `durees`, `rappels`, `recurrences`, `etats_personnalises`) dans `entitlementGate.ts` (avec tolérance optionnelle ou alignement strict sur `'etiquettes'`), ajouter `'planification-capacite'` et `'acteurs'` dans `RESERVED_NATIVE_FACET_KEYS`, et conserver `MULTI_INSTANCE_BRIQUE_IDS` tel quel (ou le restreindre à `etats_personnalises` + `categories` selon `REGLES_CONCEPTION_DEV.md §4.2` — préciser si restriction souhaitée).
   - **`3B` :** Aligner `moduleKeyUtils.ts` sur `'tags'` au lieu de `'etiquettes'`.
4. **Arbitrage 4 (`P2.1` — Scission préventive des 2 modules proches des plafonds durs) :**
   - **`4A` (Recommandé) :** Scinder dès maintenant `backupZipExporter.ts` (`26 007 / 26 624` o) et `src/contracts/workers.ts` (`578 / 600` l.).
   - **`4B` :** Reporter ces scissions aux prochains lots de `4.1b`.

### 6.3. Avis synthétique sur une délégation éventuelle à `Helium` (si `Option D` est choisie)

Les anomalies **`P0.1`** (étanchéité Cloud IA multi-Carnets), **`P0.2`** (coexistence *Zéro Trace* `Option B` et *Unknown-Field Pass-Through* sur `spaces.payload`) et **`P0.3`** (règle de nullabilité CRDT Niveau 2 sans casser le Pass-Through) touchent des **invariants critiques de sécurité et de persistance**. Une exécution directe par **`Neon`** (soit en réponse directe ici, soit en reprise `Option D` `Neon`) reste la voie la plus sûre ; si vous choisissez `Option D` et souhaitez malgré tout déléguer à `Helium`, ce ne sera viable qu'après figeage des arbitrages `1..4` et découpage strict en 2 micro-passes ultra-spécifiées.

### 6.4. Protocole & bloc standard de reprise en chat vierge (`Option D`)

> **Arbitrage validé :** **`Option D` (plan standard `Neon`, Mode Max)** · **`Option A` complète** (`P0.1–P0.3` + `P1.1–P1.8` + `P2.1–P2.2` + `D.1–D.2` + tests unitaires `P0`/`P1`) · **Arbitrages techniques recommandés `1A + 2A + 3A + 4A`**.
> Poussez d'abord ce fichier sur GitHub, ouvrez un **nouveau chat vierge (`Neon`, Mode Max)** et collez directement le bloc prêt à l'emploi ci-dessous :

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT DAG : Assainissement transverse Sous-tranche 4.1a (Étape 5 de l'audit Prompt 14)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Exécute l'Étape 5 (Implémentation directe après validation) de l'audit sauvegardé dans `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1a.md` selon mon arbitrage validé ci-dessous :
▸ Périmètre validé : Option A complète (`P0.1–P0.3` + `P1.1–P1.8` + `P2.1–P2.2` + `D.1–D.2` + tests unitaires `P0`/`P1`) + Arbitrages techniques recommandés `1A + 2A + 3A + 4A` (conserver `MULTI_INSTANCE_BRIQUE_IDS` en l'état pour `3A`)

CONSIGNES IMPÉRATIVES
1. Lis intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1a.md`.
2. Applique directement les correctifs et tests unitaires (`P0`/`P1`) du périmètre validé en micro-passes chirurgicales courtes (`<= 5-6` fichiers par passe avec suivi `/REPRISE_TRAVAIL.md` si multi-passes, respect strict du DAG, des plafonds `<= 600` l. / `<= 26 Ko` et de `REGLES_CONCEPTION_DEV.md §6`).
3. Exécute dans l'ordre strict (commandes bornées `timeout -k 3 <N>s`) : `npm run lint`, `npm test`, `npm run check-version`, `npm run build` et `npm run test:guard` (sur `dist/`).
4. Passe `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1a.md` à `✅ APPLIQUÉ`, resynchronise `/ARCHITECTURE_MAP.md` et `/REPRISE_TRAVAIL.md` (`INACTIF`, prochaine action : `Phase 8` de la sous-tranche `4.1b`), puis livre le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub sans incrémenter `APP_VERSION`.
````

---

## 7. Journal d'Application (Étape 5 — ✅ APPLIQUÉ le `21/12/2026`)

- **Périmètre exécuté :** Option A complète (`P0.1–P0.3` + `P1.1–P1.8` + `P2.1–P2.2` + `D.1–D.2` + tests unitaires de régression `P0`/`P1`) + arbitrages `1A + 2A + 3A + 4A` (`MULTI_INSTANCE_BRIQUE_IDS` conservé en l'état, `APP_VERSION` maintenue à `v2.0.0.0`).
- **Correctifs majeurs appliqués :**
  - `P0.1` (`src/kernel/queryAndUiBus.ts`) : relais complet des `6` filtres `I.3` (`onlyTrashed`, `searchMode`, `searchCaseSensitive`, `nowUtcMs`, `facetFilters` cloné, `sortFacetKey`) et verrouillage Cloud IA `vault_scope` sur chaque ID de `carnetIds` avant requête + post-filtrage strict.
  - `P0.2` (`src/contracts/workers.ts`, `src/data-engine/{spacesRepository,recordsRepository,dataWorkerHandlers,dataWorkerClient}.ts`, `src/kernel/{commandBus,commandBusHelpers,commandBusBriquesAndTrash}.ts`) : suppression explicite et atomique de `spaces.payload[facetKey]` (+ `fieldHlc` associé) lors de `purgeBriqueFacetZeroTrace` et via `removePayloadKeys` sur `upsertSpace` / `Undo` de `brique.enable`, en préservant intégralement le *Unknown-Field Pass-Through* et les clés voisines.
  - `P0.3` (`src/data-engine/hlcFieldMerger.ts`) : nullabilité CRDT autorisée sur `facets.core.{preTrashStatus,previousParentId,statusBeforeComplete}` et sur les feuilles de facettes des briques v2 connues (`u_*` et `<brique>:<uuid>` inclus) tout en continuant d'ignorer `null` sur toute brique future inconnue (`Pass-Through`).
  - `P1.1` (`src/compute/reminderMath.ts`, `src/kernel/reminderScheduler.ts`) : clé composite `buildReminderOccurrenceKey` pour isoler plusieurs occurrences virtuelles échues d'une même série sur `dismiss()`/`snooze()`.
  - `P1.2 / 1A` (`src/contracts/workerQueries.ts`, `src/compute/{searchQueryMatcher,searchRegexMatcher}.ts`, `src/data-engine/{recordsQueryEngine,recordsQueryRamHelpers}.ts`) : implémentation `searchCaseSensitive`, tri RAM `sortBy: 'facet'` + `sortFacetKey` et mode `searchMode: 'regex'` borné avec validation statique anti-ReDoS `O(n)` Fail-Closed.
  - `P1.3 / 2A` (`src/kernel/commandBusHelpers.ts`) : lookup `getRecordByRecurrenceOriginKey(..., false)` (`includeDeleted: false`) et conservation des métadonnées `I.7` (`{ parentSeriesId, originDate, occIdx, isException }`) dans `facets.recurrences` après retrait des paramètres de règle.
  - `P1.4` (`src/contracts/{workerQueries,workers,computeWorkers}.ts`, `src/compute/compute.worker.ts`) : alignement unique `GetRecordByRecurrenceOriginKeyRequest` (`ownerCarnetId: UUIDv7 | null`, `includeDeleted?`) et suppression du reliquat `recurrence_expand`.
  - `P1.5 / 3A` (`src/kernel/entitlementGate.ts`, `src/compute/moduleKeyUtils.ts`) : unification `'brique:etiquettes'` en étage Gratuit/Plus, ajout de `'planification-capacite'` et `'acteurs'` dans `RESERVED_NATIVE_FACET_KEYS`, conservation de `MULTI_INSTANCE_BRIQUE_IDS`.
  - `P1.6` (`src/compute/computeWorkerClient.ts`) : `teardownWorker()` appelé dans `port.onerror` pour permettre un respawn paresseux propre après crash.
  - `P1.7` (`src/compute/searchQueryMatcher.ts`) : `collectRequiredFts5SafeTerms` retourne `[]` sur un nœud `OR` (zéro faux négatif `FTS5`).
  - `P1.8` (`src/contracts/{store,plugins}.ts`) : enrichissement rétrocompatible de `CoreRecordFacet`, `BriqueUsageReport`, `BriqueArchiveGuardResult` et `BriquePlugin` (`0` octet runtime préservé).
  - `P2.1 / 4A` & `P2.2` : scissions préventives `workers.ts` (`407` l.) + `computeWorkers.ts` (`158` l.), `backupZipExporter.ts` (`366` l. / `11,8 Ko`) + `backupZipCsvHelpers.ts` (`446` l. / `18,3 Ko`), `recordsQueryEngine.ts` (`435` l.) + `recordsQueryRamHelpers.ts` (`131` l.) ; contrôle différentiel no-op sur `upsertLink`, cohérence `briqueId`/`instanceId` dans `handlePurgeBriqueFacet` et `checkAbort` sur `mediaBlobs` dans `backupZipImporter.ts`.
- **Vérifications finales (`21/12/2026`) :** `npm run lint` (`0` erreur) · `npm test` (**`30/30` suites, `237/237` tests passés**) · `npm run check-version` (**`v2.0.0.0`**) · `npm run build` (`51` modules, `1,55 s`, chunk `recurrenceEngine` `13,07 Ko`) · `npm run test:guard` sur `dist/` (**`11/11` gardes passés**).

