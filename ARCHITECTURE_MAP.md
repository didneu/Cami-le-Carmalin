# Carte d'Architecture — « Cami le Carmalin » (`v2.0.0.0+`)

> **RÈGLE IMPÉRATIVE PRÉALABLE :** Avant toute analyse, planification, génération de prompts (`Nouveaux_Prompts.md`) ou modification de fichier, **lis intégralement `/REGLES_PROJET.md` et `/REPRISE_TRAVAIL.md`** (`view_file`), ainsi que **`/regles-evolutions/REGLES_EVOLUTIONS.md`** et **`/regles-evolutions/REGLES_CONCEPTION_DEV.md`** dès que le Mode d'évolution ou toute conception/écriture de code est actif, et **`/regles-evolutions/REGLES_UI.md`** pour toute modification d'ergonomie, thèmes, modales ou styles.

Ce guide synthétique cartographie la nouvelle architecture modulaire de **« Cami le Carmalin »** (coquille vierge `v2.0.0.0`, **`Étape 2 ✅ Clôturée le 17/12/2026`**, prête pour les `Étapes 3 ➔ 4 ➔ 5 / E.1–E.8`) et conserve les pointeurs d'extraction exacts vers l'archive historique `v1.8.0.8`.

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

- **`index.html`** (`< 150` l.) : coquille HTML vierge (`<div id="cami-root"></div>`, `<meta name="theme-color">`, lien manifeste PWA et amorçage `./src/appEntry.ts`).
- **`src/appEntry.ts`** : point d'entrée unique et source canonique de `APP_VERSION` (`2.0.0.0`) et `APP_NAME` (`Cami le Carmalin`).
- **`vite.config.ts`** : build PWA 100 % hors-ligne (`base: './'`, zéro `COOP/COEP`, estampillage `sw.js`, génération `dist/` et `dist_pret_a_heberger/`, exclusion totale de `/reference_historique_v1/`).
- **`scripts/syncVersion.ts`** : synchronisation (`npm run bump-version`) et contrôle (`npm run check-version`) de `APP_VERSION` et `"name": "Cami le Carmalin"`.
- **`.github/workflows/deploy.yml` & `.gitignore`** : déploiement GitHub Pages (`./dist`, `--legacy-peer-deps`) et exclusions strictes (`dist*`, `*.pdf`, `public/icones_catalogue/`, `public/assets/`, `.aistudio/`, secrets).

---

## 2. Carte vivante de `src/` (état courant & emplacements réservés)

| Compartiment / Rôle | Statut actuel | Fichiers actifs ou prévus |
| :--- | :--- | :--- |
| **Point d'entrée & Thème coquille** | **Actif (Phase 1C)** | `src/appEntry.ts`, `src/theme/shell.css` |
| **Tests socle & Garde-fou mécanique** | **Actif (Phase 1C)** | `src/__tests__/appShell.test.ts`, `src/__tests__/architectureGuard.test.ts` |
| **`src/contracts/`** *(types purs `0` o)* | *Prévu Étape `3`* | 8 prises Jour 1 : `FieldDefinition` *(+ `RelationFieldConfig` / `LookupFieldConfig` / `RollupFieldConfig`)*, `CarnetTableDefinition`, `SavedViewConfig` *(+ `tableId?`)*, `UserBlueprint`, `UserModuleDefinition`, `FormulaAstNode`, `SensorAdapterContract`, `EntitlementContract`, `UserContextContract`, `MetaCarnetConfig`, `ResourceAssignment`, `DeviceZoomPrefs`, `AppLockConfig`/`AdminRecoveryEnvelope`, `DataDictionaryEntry` *(scopé `tableId?`)*, `ReminderRule`, `ProgressBusContract`, `BriquePlugin` |
| **`src/data-engine/`** *(Worker n°1)* | *Prévu Étapes `3–4`* | `DataWorker` (`SQLite-Wasm + OPFS` `opfs-sahpool`, gestion `QuotaExceededError` à chaud, import sens unique limité aux utilitaires purs sans DOM `UUIDv7`/`HLC`/`rank_key` de `src/compute/`), 5 structures canoniques (`'meta_carnet'`, `'user_profile'`, `records.kind = 'tbl_<id>'` + `idx_records_carnet_kind`, `recurrence_origin_key` + `idx_records_recurrence_origin`, `created_by`/`updated_by`, `created_at_ms`/`updated_at_ms`, `due_local`/`reminders_json`, `links` orientés `source_id ➔ target_id` + `scope_carnet_id` + `idx_links_scope_carnet` + `target_label_snapshot`, `derived_fts.kind`, `actor_user_id`), `DeltaSync` (concaténation visible conflit texte long) + `4` mécanismes Google Drive résilients (`CryptoKey` non-extractable en `IndexedDB`, dès `4.1`), primitives SAF, OAuth2, `carnet1LegacyMigrator.ts` |
| **`src/compute/`** *(Worker n°2)* | *Prévu Étapes `3–5`* | `ComputeWorker` paresseux (`0 Mo` au repos) : récurrences, rappels `VALARM`, dédoublonnage 3 catégories, finances centimes `INTEGER`, `PBKDF2/AES-GCM` (`vault_scope` & Coffre Global `V1(b)` RAM + séquestre Admin), `licenseCrypto.ts` (`Ed25519` en `E.8`), ZIP/XLSX, vignettes, lookups/rollups multitables (`Étape 5`) & futur `formulaEngine.ts` AST (`E.7`) |
| **`src/kernel/`** *(Micro-Noyau `< 15 %`)* | *Prévu Étape `3`* | `CommandBus` *(verrou Lecture seule, routage Carnet combiné & propagation WBS atomique)*, **`ProgressBus`** *(Workers ➔ UI, délai `250 ms`)*, `EntitlementGate`, pile `Undo/Redo` (30 actions), slots UI, `mount()`/`unmount()`, micro-cache anti-flash `<= 3` clés |
| **`src/theme/`, `src/ui-kit/`, `src/i18n/`** | *Prévu Étape `3`* | Design Tokens CSS natif (4 thèmes WCAG AA, agrandissement dissocié `--cami-scale-data`/`--cami-scale-ui`, cadrage viewport `Option 8A`), 6 primitives DOM pur (barre d'action unique fixe, indicateur de progression fluide `60 fps`), menus allégés `Option M1`, 4 modales de portée, Mode Développeur, icônes Clay 3D & récurrence/exception `<symbol>`, socle `i18n` `import()` (`fr` dès `3.1` puis `en, nl, de, es, it` en `Étape 5`) & `DataDictionary` |
| **`src/renderer/` & `src/views/`** | *Prévu Étapes `3–5`* | `UniversalRenderer`, `FieldRegistry`, Écran d'Accueil, vues autonomes `ViewPlugin` en `import()` (dont Calendrier mensuel hauteur variable/zooms, « Carnet combiné » `E.5` avec volet `Sans date (N)`, `10ᵉ` Vue Tableau `TableViewPlugin` & Vue Arbre relationnel multitables) |
| **`src/briques/` & `src/templates/`** | *Prévu Étapes `4–5`* | Catalogue ouvert de Briques étanches en `import()` (**10** socle `alwaysActive` dont Dédoublonnage & **`progress-feedback`** + `Brique E` dès `4.2` + `Acteurs` `Option A` dès `4.3` + `Ressources partagées` `R1`/`S1` en `Étape 5` + `10` fondatrices + futures sans limite) & `58+` Templates JSON purs (`#1` dès `4.1`, `#2–#58+` en `Étape 5`, dont `#57` Astronomie & `#58` Catalogue/Coûts de revient multitables) |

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

- **Plafonds modulaires & économie de contexte :** tout module `src/**/*.ts` reste entre **`150` et `400` lignes** (plafond dur **`<= 600` l.**), `index.html < 150` l., tests `< 1 500` l. Lors d'une consultation dans `/reference_historique_v1/`, localiser d'abord par `grep -rn` puis lire par fenêtre de 150–250 lignes.
- **Contraintes GitHub (Push & Pages) :** chemins strictement relatifs (`base: './'`), zéro `COOP/COEP`, `< 500` fichiers/push et `< 10 Mo`/fichier.
- **Commandes de vérification :** `npm run lint` (`tsc --noEmit`), `npm run test:guard` (garde-fou architectural & auto-tests), `npm test`, `npm run check-version`, `npm run build`.
- **Conformité permanente Google Drive virtuel / Android SAF (6 règles intégrales) :** `[voir /regles-evolutions/REGLES_CONCEPTION_DEV.md §5.1]` *(source unique sans duplication)*.
