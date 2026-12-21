# Carte d'Architecture — « Cami le Carmalin » (`v2.0.0.0+`)

> **RÈGLE IMPÉRATIVE PRÉALABLE :** Avant toute analyse, planification, génération de prompts (`Nouveaux_Prompts.md`) ou modification de fichier, **lis intégralement `/REGLES_PROJET.md` et `/REPRISE_TRAVAIL.md`** (`view_file`), ainsi que **`/regles-evolutions/REGLES_EVOLUTIONS.md`** et **`/regles-evolutions/REGLES_CONCEPTION_DEV.md`** dès que le Mode d'évolution ou toute conception/écriture de code est actif, et **`/regles-evolutions/REGLES_UI.md`** pour toute modification d'ergonomie, thèmes, modales ou styles.

Ce guide synthétique cartographie la nouvelle architecture modulaire de **« Cami le Carmalin »** (coquille vierge `v2.0.0.0`, **`Étape 2 ✅ Clôturée`**, **`Étape 3 ✅ Clôturée le 19/12/2026`**, **`Sous-tranche 4.1a ✅ CLÔTURÉE & ASSAINIE le 21/12/2026`** — Prompts `1–13` + Audit `Prompt 14` `Option A + 1A + 2A + 3A + 4A` + durcissement règles `G1–G9`, `85` modules TS applicatifs / `89` fichiers `src/`, **`30/30` suites / `238/238` tests**, **`12/12` gardes sur `dist/`**, prête pour la sous-tranche **`4.1b`** [`Carnet #1` UI, Vues, Briques & Templates] puis `4.2–4.4` et **`Étape 5 / E.1–E.8`**) et conserve les pointeurs d'extraction exacts vers l'archive historique `v1.8.0.8`.

---

## 1. Vue d'ensemble des 6 compartiments étanches (DAG v2 sans cycle ni import horizontal)

```
src/contracts/ (0 octet runtime)
  ➔ src/data-engine/ (DataWorker) & src/compute/ (ComputeWorker paresseux)
  ➔ src/kernel/ (< 15 %, aveugle aux Briques/Templates) & src/theme/ + src/ui-kit/ + src/i18n/
  ➔ src/renderer/ (UniversalRenderer + FieldRegistry)
  ➔ src/views/ (import(), zéro import croisé) & src/briques/ (catalogue ouvert import(), zéro import croisé) & src/templates/ (58+ JSON purs)
  ➔ src/appEntry.ts (point d'entrée unique)
```

- **`index.html`** (`< 150` l.) : coquille HTML vierge (`<div id="cami-root"></div>`, `<meta name="theme-color">`, `data-theme="dark"`, lien manifeste PWA et amorçage `./src/appEntry.ts`).
- **`src/appEntry.ts`** : point d'entrée unique et source canonique de `APP_VERSION` (`2.0.0.0`) et `APP_NAME` (`Cami le Carmalin`).
- **`public/sw.js`** : Service Worker PWA v2 hors-ligne (`CACHE_PREFIX = 'cami-le-carmalin-v2-'`, `SW_PRECACHE_MANIFEST` injecté avec `.wasm` et chunks, zéro `skipWaiting` dans `install`, zéro `firebase`).
- **`vite.config.ts`** : build PWA 100 % hors-ligne (`base: './'`, zéro `COOP/COEP`, estampillage `sw.js`, injection `SW_PRECACHE_MANIFEST`, génération `dist/` et `dist_pret_a_heberger/`, exclusion totale de `/reference_historique_v1/`).
- **`scripts/syncVersion.ts` & `scripts/runTestsSafe.mjs`** : synchronisation/contrôle de `APP_VERSION` (`npm run bump-version` / `check-version`) et superviseur OS anti-gel des tests (isolation par fichier, `--test-timeout=10000 --file-timeout=20000`, anti-flood sortie `2 Mo`, watchdog `idle-timeout`, détection timeout interne `code 124`, `--test-force-exit`, `SIGKILL` groupe de processus).
- **`.github/workflows/deploy.yml` & `.gitignore`** : déploiement GitHub Pages (`./dist`, `--legacy-peer-deps`) et exclusions strictes (`dist*`, `*.pdf`, `public/icones_catalogue/`, `public/assets/`, `.aistudio/`, secrets).

---

## 2. Carte vivante de `src/` (état courant & emplacements réservés)

| Compartiment / Rôle | Statut actuel | Fichiers actifs ou prévus |
| :--- | :--- | :--- |
| **Point d'entrée & Thème coquille** | **Actif (Tranche 3.3 ✅)** | `src/appEntry.ts` (assemblage final `<= 160` l., testable par injection, `0` octet IA au boot), `index.html` (`tokens.css`, `base.css`, `print.css`) |
| **Tests socle & Garde-fou mécanique** | **Actif (Tranches 3.1 + 3.2 + 3.3 + `4.1a` ✅)** | `src/__tests__/{appShell,architectureGuard,contractsZeroRuntime,identityAndOrdering,computeTimeAndModules,searchQueryMatcher,recurrenceEngine,zipEngine,computeWorker,storageSchema,storageRepositories,crdtFieldMerger,backupZip,diagnosticAndSw,opfsAndDrafts,dataWorkerRpc,kernelFoundation,commandBusAndUndo,queryUiBusAndCrashGuard,reminderScheduler,themeAndZoom,iconsAndSymbols,i18nAndDictionary,uiPrimitivesBase,fieldAndActionBar,modalAndConfirm,feedbackAndBanners,navigationShell,scopeModals,universalRenderer,elementEditorModal}.test.ts`, modules `architectureCompactionGuard.ts` *(anti-compaction Option 1A)*, `architectureTemplateGuard.ts` *(schéma `CarnetBlueprint` `F.1`)* & `architectureCanonicalGuard.ts` *(cohérence `briqueId`, intégrité RPC & veille `> 450 l. / > 22 Ko`)*, helpers `nodeSqliteTestDriver.ts`, `domTestHarness.ts` *(protégés anti-gel `inspect.custom`, gardes `Proxy`, parité DOM & purge `cleanup()`)* |
| **`src/contracts/`** *(types purs `0` o)* | **Actif (Tranches 3.1 + 3.3 + `4.1a` ✅)** | 11 sous-modules `0` octet : `core.ts`, `store.ts`, `extensibility.ts`, `entitlements.ts`, `plugins.ts`, `commands.ts`, `workers.ts`, `computeWorkers.ts` *(RPC `ComputeWorker` scindé `4A`)*, `workerQueries.ts` *(`I.3` requêtes paginées, `ComputeIdlePolicy`)*, `aiPilot.ts` *(9ᵉ Prise Jour 1 `0` o IA)*, `index.ts` (prises multitables, `'meta_carnet'`, `'user_profile'`, `DataDictionary`, `AnonymizedDiagnosticReport`) |
| **`src/compute/`** *(utilitaires & Worker n°2)* | **Actif Socle + `4.1a.2–3` ✅** | Actifs : `src/compute/{uuidv7,hlc,rankKey,dateTimeMath,searchQueryMatcher,searchRegexMatcher,reminderMath,moduleKeyUtils,recurrenceMath,recurrenceEngine,zipEngine,compute.worker,computeWorkerClient}.ts` (`UUIDv7`, `HLC`, `rank_key`, `DST`, recherche AST/casse & regex bornée anti-ReDoS `1A`, rappels `occurrenceKey`, récurrences pures + `3` limites, ZIP `DeflateRaw` + CRC32, `ComputeWorker` paresseux `0 Mo` / `Option A` `0 ms` & `3 s` / watchdog `30 s`). *Prévu Étapes `4–5`* : dédoublonnage 3 catégories, finances centimes, `PBKDF2/AES-GCM`, `Ed25519` |
| **`src/data-engine/`** *(Worker n°1 & Magasin)* | **Actif Socle + `4.1a.4–7` ✅** | Actifs : `schemaDdl.ts` (5 structures fixes + `local_device_kv`), `recordMappers.ts` (mapping SQLite/canonique partagé), `sqlDriver.ts`, `opfsSahpoolDriver.ts` (`@sqlite.org/sqlite-wasm`), `opfsGuards.ts`, `formDraftsStore.ts`, `hlcFieldMerger.ts` (CRDT HLC Niveau 1/2 `spaces.payload`, nullabilité facettes v2 & patch différentiel), `syncJournalWriter.ts`, `recordsRepository.ts`, `recordsQueryEngine.ts` + `recordsQueryRamHelpers.ts` *(recherche 3 voies `I.3`, regex/casse, tri `'facet'`)*, `spacesRepository.ts`, `backupZipExporter.ts` + `backupZipCsvHelpers.ts` *(scindé `4A`)*, `backupZipImporter.ts`, `backupZipMergeHelpers.ts`, `diagnosticReport.ts`, `dataWorkerClient.ts`, `data.worker.ts`, `dataWorkerHandlers.ts`. *Prévu Étapes `4.1+`* : `DeltaSync` Local/Drive résilient/SAF, OAuth2, `carnet1LegacyMigrator.ts` |
| **`src/kernel/`** *(Micro-Noyau `< 15 %`)* | **Actif (Tranche 3.3 + `4.1a.7–9` ✅)** | Actifs : `entitlementGate.ts` *(`I.5`/`E.2`)*, `userContext.ts`, `progressBus.ts` *(ponté `DataWorker` + `ComputeWorker`, délai `250 ms`)*, `undoStack.ts` *(30 actions par Carnet)*, `commandBus.ts` + `commandBusHelpers.ts` + `commandBusBriquesAndTrash.ts` *(idempotence, verrou Lecture seule, anti-IA Niveau 2, `I.4` Fail-Closed/M1, `I.6` corbeille/WBS, `I.7` récurrences `O(1)`, batch/rollback)*, `queryAndUiBus.ts` *(`QueryBus` `requestSeq`/`30..80`/`vault_scope`/relais `I.3`/`19` `FieldType` + `UiActionBus`)*, `reminderScheduler.ts` *(`I.8` unique `setTimeout`, `preserveUpdatedAtMs`, `local_device_kv` `90` j, étanchéité `vault_scope`)*, `crashGuard.ts` *(ring buffer `<= 20`, 1 restart max, écran secours)*, `pwaAndTabsController.ts` *(OPFS multi-onglets sans RAM, SW `./sw.js` anti-boucle, resync micro-cache `<= 3` clés & `syncDictionaryLabels`)* |
| **`src/theme/`, `src/ui-kit/`, `src/i18n/`** | **Actif (Tranches 3.2 + 3.3 + `4.1b.6` ✅)** | Tokens CSS (`tokens.css`, `base.css`, `print.css`), 4 thèmes WCAG AA, micro-cache anti-flash, `themeController`, Clay 3D (`1B–73B` + symboles), `i18n` (`fr.json`) & `DataDictionary` Zéro Trace, primitives UI (`domUtils`, `button`, `badge`, `card`, `field`, `fieldRegistry`, `actionBar`), `NavigationOverlayStack`, `Modal`/`ConfirmDialog`, `elementEditorTypes`/`elementEditorReminders`/`elementEditorFields`/`elementEditorSections`/`elementEditorModal` *(modale d'édition `6` gabarits)*, `notifications`, `progressFeedback`, `bannersAndOpfsScreens`, en-tête `Option M1`, `mainMenuDrawer`, `firstRunScreen` *(Option 1 profil facultatif + confidentialité)*, `zoomPanelAndPinch`, 4 modales par portée (`modalsGlobalAndDevice`, `modalsCarnetAndShared`) |
| **`src/renderer/` & `src/views/`** | **Actif Socle (Étape 3 ✅ Clôturée) / Vues Étapes `4–5`** | Actifs : `src/renderer/{universalRenderer,workspaceViewBuilder,shellModalsBridge,shellBackupHelpers,templateRegistry}.ts` (`UniversalRenderer` déclaratif, 4 Modales réelles, export/import `.zip` avec double confirm & `restoreDeletedItems`, double confirm OPFS, `Blob URL` différé, prise paresseuse `ViewPlugin`/`AiPilot`). *Prévu Étapes `4–5`* : vues autonomes `ViewPlugin` en `import()` (Calendrier mensuel hauteur variable/zooms, « Carnet combiné » `E.5` avec volet `Sans date (N)`, `10ᵉ` Vue Tableau `TableViewPlugin` & Vue Arbre relationnel multitables) |
| **`src/briques/` & `src/templates/`** | **Actif Manifeste #1 (`4.1b` ✅) / Suite Étapes `4–5`** | Catalogue ouvert de Briques étanches en `import()` (**10** socle `alwaysActive` dont Dédoublonnage & **`progress-feedback`** + `Brique E` dès `4.2` + `Acteurs` `Option A` dès `4.3` + `Ressources partagées` `R1`/`S1` en `Étape 5` + `10` fondatrices + futures sans limite) & `58+` Templates JSON purs (Actif : `#1` `01-carnet-echeances.json`, `#2–#58+` en `Étape 5`, dont `#57` Astronomie & `#58` Catalogue/Coûts de revient multitables) |

---

## 3. Pointeurs d'extraction chirurgicale vers `/reference_historique_v1/` *(archive figée `v1.8.0.8`)*

*L'archive `/reference_historique_v1/` est strictement exclue du compilateur (`tsconfig.json`, `vite.config.ts`) et ne doit jamais être importée par `src/`. Elle sert uniquement de référence de transplantation :*

| Domaine à transplanter | Fichiers sources de référence dans `/reference_historique_v1/` | Compartiment cible v2 |
| :--- | :--- | :--- |
| **Dates, récurrences hiérarchiques & cache** | `src/domain/{datesAndIdentity,recurrenceMath,recurrenceEngine,incrementalViewCache}.ts` · `src/__tests__/datesAndRecurrence.test.ts` | `src/compute/` |
| **Arborescence WBS, filtres/Regex, tri, fusion 3-voies & États** | `src/domain/{hierarchyAndSelection,filtersSearchAndSort,syncConflictArbitration,modulesAndStates}.ts` · `src/__tests__/hierarchyAndFilters.test.ts` | `src/compute/` & `src/briques/` |
| **Primitives Android SAF, Drive virtuel, OAuth2 & veille** | `src/storage/connection/{idbAndConnectionHelpers,googleDriveAccountSession,oneDriveAccountSession,googleWorkspaceAuth,powerGovernor}.ts` · `src/storage/ioAndSync/{localAdapters,cloudRestAdapter,storageSyncEngine,tabLockAndWal}.ts` · `src/__tests__/{storageConnection,storageIoAndSync}.test.ts` | `src/data-engine/` |
| **Coffre-fort chiffré `PBKDF2 / AES-GCM`** | `src/storage/vault/credentialVault.ts` · `src/__tests__/storageVault.test.ts` | `src/compute/` & `src/data-engine/` |
| **ZIP (`DeflateRaw`), CSV, Excel `.xlsx` & Google Sheets** | `src/{autonomousEngines,zipLocalSync,excelSync,googleSheetsSync}.ts` · `src/domain/spreadsheetAdvancedEngine.ts` · `src/__tests__/importExportAndSecurity.test.ts` | `src/compute/` & `src/data-engine/` |
| **Icônes Clay 3D (`1B`–`72B`), thèmes, HTML autonome & PWA** | `src/ui/core/clay3dIcons.ts` · `src/styles/01-themes-and-base.css` … `06-print-touch-responsive.css` · `src/{userManualHtml,pwaManager,playfulLogoEscape}.ts` | `src/theme/`, `src/renderer/` & `public/` |

---

## 4. Hygiène, Tests ciblés & Lien unique Android SAF

- **Plafonds modulaires, anti-compaction & économie de contexte :** tout module `src/**/*.ts` reste entre **`150` et `400` lignes aérées** (seuil de scission préventive **`450` l. ou `22 Ko`**, plafond dur **`<= 600` l. / `<= 26 Ko`**, zéro compaction `[voir /regles-evolutions/REGLES_CONCEPTION_DEV.md §2]`), `index.html < 150` l., tests `< 1 500` l. Lors d'une consultation dans `/reference_historique_v1/`, localiser d'abord par `grep -rn` puis lire par fenêtre de 150–250 lignes.
- **Contraintes GitHub (Push & Pages) :** chemins strictement relatifs (`base: './'`), zéro `COOP/COEP`, `< 500` fichiers/push et `< 10 Mo`/fichier.
- **Commandes de vérification :** `npm run lint` (`tsc --noEmit`), `npm run test:guard` (garde-fou architectural, superviseur `runTestsSafe.mjs`, anti-gel harnais/boucles & auto-tests), `npm run test:domain` / `test:storage` / `test:kernel` / `test:ui`, `npm test` (tous les scripts `test*` supervisés par `scripts/runTestsSafe.mjs` avec `--test-timeout=10000 --file-timeout=20000 --total-timeout=...`), `npm run check-version`, `npm run build`.
- **Conformité permanente Google Drive virtuel / Android SAF (6 règles intégrales) :** `[voir /regles-evolutions/REGLES_CONCEPTION_DEV.md §5.1]` *(source unique sans duplication)*.
