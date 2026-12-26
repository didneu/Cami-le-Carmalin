# Carte d'Architecture — « Cami le Carmalin » (`v2.0.0.0+`)

> **RÈGLE IMPÉRATIVE PRÉALABLE (2 PROFILS) :** Exécution `Phase 9` ➔ lire `/regles-evolutions/ETAT_REPRISE.md`, cette carte et `/regles-evolutions/MEMO_EXECUTION_COURTE.md` (+ sections citées par le prompt). Conception, prompts (`/regles-evolutions/PROMPTS_ACTIFS.md`), audit (`N+1`/`N+2`/Global) ou règles ➔ lire `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md` + Tables des matières & sections pertinentes (`REGLES_CONCEPTION_DEV.md`, `REGLES_UI_UX.md`, `GABARITS_AUDITS.md`).

Ce guide cartographie l'architecture modulaire actuelle de **« Cami le Carmalin »** (`v2.0.0.0`, **`Étape 2 ✅`**, **`Étape 3 ✅`**, **`4.1a ✅`**, **`4.1b ✅`** — Vue Liste WBS, `5` Briques `#1`, Modale `6` gabarits, `Affichage & Filtres`, Template `#1` `01-carnet-echeances.json` + notice précachée `sw.js` ; **`121` modules TypeScript runtime**, **`src/kernel/` = `11,04 % < 15 %`**, **`39/39` suites · `305/305` tests**, prête pour `4.1c–4.8` et **`Étape 5`**) ainsi que les pointeurs d'extraction vers l'archive historique `v1.8.0.8`.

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
- **`vite.config.ts`** : build PWA 100 % hors-ligne (`base: './'`, zéro `COOP/COEP`, estampillage `sw.js` + `SW_BUILD_REVISION` incluant `public/docs/**/*.html`, injection `SW_PRECACHE_MANIFEST` récursif `assets/` + `docs/**/*.html`, pont dev-only `import()` JSON sans erreur MIME, génération `dist/` et `dist_pret_a_heberger/`, exclusion totale de `/reference_historique_v1/`).
- **`scripts/syncVersion.ts` & `scripts/runTestsSafe.mjs`** : synchronisation/contrôle de `APP_VERSION` (`npm run bump-version` / `check-version`) et superviseur OS anti-gel des tests (isolation par fichier, `--test-timeout=10000 --file-timeout=20000`, anti-flood sortie `2 Mo`, watchdog `idle-timeout`, détection timeout interne `code 124`, `--test-force-exit`, `SIGKILL` groupe de processus).
- **`.github/workflows/deploy.yml` & `.gitignore`** : déploiement GitHub Pages (`./dist`, `--legacy-peer-deps`) et exclusions strictes (`dist*`, `*.pdf`, `public/icones_catalogue/`, `public/assets/`, `.aistudio/`, secrets).

---

## 2. Carte vivante de `src/` (état courant & emplacements réservés)

| Compartiment / Rôle | Statut actuel | Fichiers actifs ou prévus |
| :--- | :--- | :--- |
| **Point d'entrée & Thème coquille** | **Actif (Tranche 3.3 + `4.1b.10B` ✅)** | `src/appEntry.ts` (chargement paresseux `() => import(...)` vue/briques/template `#1`, `ReminderScheduler` ➔ `NotificationStack`, `0` octet IA au boot), `index.html` (`tokens.css`, `base.css`, `print.css`) |
| **Tests socle & Garde-fou mécanique** | **Actif (Tranches 3.1–3.3 + `4.1a` + `4.1b` ✅)** | `src/__tests__/{appShell,architectureGuard,architectureGuardDist,contractsZeroRuntime,identityAndOrdering,computeTimeAndModules,searchQueryMatcher,recurrenceEngine,zipEngine,computeWorker,storageSchema,storageRepositories,crdtFieldMerger,backupZip,diagnosticAndSw,opfsAndDrafts,dataWorkerRpc,kernelFoundation,commandBusAndUndo,queryUiBusAndCrashGuard,reminderScheduler,themeAndZoom,iconsAndSymbols,i18nAndDictionary,uiPrimitivesBase,fieldAndActionBar,modalAndConfirm,feedbackAndBanners,navigationShell,scopeModals,universalRenderer,elementEditorModal,viewFiltersAndZoomPanel,listView,templateCarnet1,briquesPrioritesDurees,briquesCategoriesRecurrences,briquePlanificationCapacite,carnet1CoreFlow}.test.ts`, gardes `architecture{Compaction,Template,Canonical,DistAndAntiFreeze,Doc}Guard.ts`, helpers `nodeSqliteTestDriver.ts`, `domTestHarness.ts` |
| **`src/contracts/`** *(types purs `0` o)* | **Actif (Tranches 3.1 + 3.3 + `4.1a–b` ✅)** | 11 sous-modules `0` octet : `core.ts`, `store.ts`, `extensibility.ts`, `entitlements.ts`, `plugins.ts` *(`ViewPlugin.update`, `ViewMountContext` live)*, `commands.ts`, `workers.ts`, `computeWorkers.ts`, `workerQueries.ts` *(`I.3` paginé, `ComputeIdlePolicy`)*, `aiPilot.ts` *(9ᵉ Prise Jour 1 `0` o IA)*, `index.ts` |
| **`src/compute/`** *(utilitaires & Worker n°2)* | **Actif Socle + `4.1a.2–3` ✅** | Actifs : `src/compute/{uuidv7,hlc,rankKey,dateTimeMath,searchQueryMatcher,searchRegexMatcher,reminderMath,moduleKeyUtils,recurrenceMath,recurrenceEngine,zipEngine,compute.worker,computeWorkerClient}.ts` (`UUIDv7`, `HLC`, `rank_key`, `DST`, recherche AST/casse & regex anti-ReDoS `1A`, rappels `occurrenceKey`, récurrences pures + `3` limites, ZIP `DeflateRaw` + CRC32, `ComputeWorker` paresseux `0 Mo`). *Prévu Étapes `4–5`* : dédoublonnage, finances centimes, `PBKDF2/AES-GCM`, `Ed25519` |
| **`src/data-engine/`** *(Worker n°1 & Magasin)* | **Actif Socle + `4.1a.4–7` ✅** | Actifs : `schemaDdl.ts` (5 structures fixes + `local_device_kv`), `recordMappers.ts`, `sqlDriver.ts`, `opfsSahpoolDriver.ts` (`@sqlite.org/sqlite-wasm`), `opfsGuards.ts`, `formDraftsStore.ts`, `hlcFieldMerger.ts` (CRDT HLC Niveau 1/2), `syncJournalWriter.ts`, `recordsRepository.ts`, `recordsQueryEngine.ts` + `recordsQueryRamHelpers.ts` *(recherche 3 voies `I.3`, tri `'facet'`)*, `spacesRepository.ts`, `backupZipExporter.ts` + `backupZipCsvHelpers.ts`, `backupZipImporter.ts`, `backupZipMergeHelpers.ts`, `diagnosticReport.ts`, `dataWorkerClient.ts`, `data.worker.ts`, `dataWorkerHandlers.ts`. *Prévu Étapes `4.1+`* : `DeltaSync` Local/Drive/SAF, OAuth2, `carnet1LegacyMigrator.ts` |
| **`src/kernel/`** *(Micro-Noyau `< 15 %`)* | **Actif (Tranche 3.3 + `4.1a.7–9` ✅)** | Actifs : `entitlementGate.ts` *(`I.5`/`E.2`)*, `userContext.ts`, `progressBus.ts`, `undoStack.ts` *(30 actions/Carnet)*, `commandBus.ts` + `commandBusHelpers.ts` + `commandBusBriquesAndTrash.ts` *(idempotence, Lecture seule, anti-IA Niveau 2, `I.4` Fail-Closed/M1, `I.6` corbeille/WBS, `I.7` récurrences `O(1)`, batch/rollback)*, `queryAndUiBus.ts`, `reminderScheduler.ts` *(`I.8`)*, `crashGuard.ts`, `pwaAndTabsController.ts` |
| **`src/theme/`, `src/ui-kit/`, `src/i18n/`** | **Actif (Tranches 3.2–3.3 + `4.1b.6–9` ✅)** | Tokens CSS (`tokens.css`, `base.css`, `print.css`), 4 thèmes WCAG AA, micro-cache anti-flash, `themeController`, Clay 3D (`1B–73B` + symboles), `i18n` (`fr.json`) & `DataDictionary` Zéro Trace, primitives (`domUtils`, `button`, `badge`, `card`, `field`, `fieldRegistry`, `actionBar`), `NavigationOverlayStack`, `Modal`/`ConfirmDialog`, modale `6` gabarits (`elementEditor{Types,Reminders,Fields,Sections,Modal}`), panneau unifié (`viewFilters{AndZoomPanel,Sections,Types}`, `carnetCategoriesManager`), `notifications`, `progressFeedback`, `bannersAndOpfsScreens`, `headerOptionM1`, `mainMenuDrawer`, `firstRunScreen`, `zoomPanelAndPinch`, 4 modales (`modalsGlobalAndDevice`, `modalsCarnetAndShared` + `modalCarnet{Types,BaseTabs,ConfigTabs}`, `modalSharedCatalogs`) |
| **`src/renderer/` & `src/views/`** | **Actif Socle + Vue Liste `#1` (`4.1b` ✅)** | `src/renderer/{universalRenderer,carnetViewHost,carnetEditorAndNotice,workspaceViewBuilder,workspaceRecordsList,rendererHelpers,rendererShellActions,rendererPreferences,rendererChromeMount,rendererWorkspaceCycle,rendererWorkspaceCycleHelpers,shellCarnetSettingsMapper,shellModalsBridge,shellBackupHelpers,templateRegistry}.ts` (`UniversalRenderer`, registres paresseux `ViewPlugin`/`BriquePlugin`, modale `6` gabarits, `Affichage & Filtres`, notice Template `#1`, dissociation Corbeille `G.3`, zoom `G.4`, 4 Modales, `.zip`) · **Vue active :** `src/views/list/{index,listViewRowRenderer,listViewWbsHelpers}.ts` (`listViewPlugin` WBS, drag & drop, clavier `Alt+Flèches`, `5` états vides `G.3`, `.trash-icon-svg`). *Prévu Étapes `4–5`* : Calendrier mensuel, « Carnet combiné » `E.5`, `TableViewPlugin`, Vue Arbre relationnel |
| **`src/briques/` & `src/templates/`** | **Actif Carnet `#1` (`4.1b` ✅) / Suite Étapes `4–5`** | **5 Briques `#1` actives (`import()` étanches, zéro import croisé) :** `src/briques/priorites/{index,prioritesHelpers}.ts`, `src/briques/durees/index.ts`, `src/briques/categories/{index,categoriesHelpers}.ts` *(`Option M1` multi-instance)*, `src/briques/recurrences/{index,recurrenceHelpers}.ts`, `src/briques/planification-capacite/{index,capacityPlannerMath}.ts` *(Brique A report auto `CommandBatch` + capacité)* · **Template `#1` actif :** `src/templates/01-carnet-echeances.json` *(JSON pur `0` o JS au boot)*. *Prévu Étapes `4.2–5`* : autres briques (`alwaysActive`, `Brique E`, `Acteurs`, `Ressources`) & Templates `#2–#58+` |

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
- **Commandes de vérification :** `npm run lint` (`tsc --noEmit`), `npm run test:guard` (DAG, plafonds lignes & Ko, ratio Micro-Noyau `< 15 %`, anti-compaction, `briqueId`/RPC, `confirmedDoubleCheck`, `btn-action*`, `toISOString().slice(0,10)`, liens relatifs et Tables des matières Markdown, conformité HTML autonome `public/docs/`, anti-gel & auto-tests), `npm run test:domain` / `test:storage` / `test:kernel` / `test:ui`, `npm test` (supervisé `scripts/runTestsSafe.mjs`), `npm run check-version`, `npm run build`.
- **Conformité permanente Google Drive virtuel / Android SAF (6 règles intégrales) :** `[voir /regles-evolutions/REGLES_CONCEPTION_DEV.md §5.1]` *(source unique sans duplication)*.
