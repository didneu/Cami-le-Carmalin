# Historique Chronologique des Étapes, Arbitrages & Audits — « Cami le Carmalin »

> **RÔLE DE CE FICHIER (MÉMOIRE D'AUDIT GLOBAL DU DÉVELOPPEMENT) :**
> Registre chronologique unique consignant tout ce qui a été décidé, livré, audité, corrigé et reporté à chaque Étape et Tranche depuis la bascule `v1.8.0.8 ➔ v2.0.0.0`.
> - **Usage quotidien (`Phases 2–9`) :** **non chargé** pendant le développement courant afin de préserver la légèreté du contexte.
> - **Usage Audit (`Prompt N+2` Transversal d'Étape ou `Audit Global de l'Application` Origine ➔ Stade actuel) :** source maîtresse permettant de retracer l'historique complet du développement, de vérifier la cohérence transversale des choix et de contrôler ligne par ligne le **Registre des points reportés / dettes à re-vérifier (`§7`)**.
> - **Entretien permanent :** à chaque clôture d'audit (`N+1`, `N+2` ou `Audit Global`, `✅ APPLIQUÉ`), une fiche synthétique et la mise à jour de `§7` sont consignées ici avant suppression du rapport temporaire (`GABARITS_AUDITS.md`). Les rapports d'audit bruts complets restent consultables dans l'historique GitHub.

---

## Table des matières

- **1. Phase 1 (`v1.8.0.6`–`v1.8.0.8`) & Étape 0 — Socle Sain et Gel du Référentiel d'Or** — *Portée : jalons `S.1`–`S.4`, module `États` v1, abandon monolithe HTML/`jsPDF`, figeage `v1.8.0.8`*
- **2. Étape 1 (`Phases 1A–1D`) — Bascule Remix `v2.0.0.0` & Coquille Neuve** — *Portée : nouveau dépôt, archivage `/reference_historique_v1/`, garde-fou DAG mécanique, bascule règles*
- **3. Étape 2 Allégée (`Ateliers 2A–2B`, `Phase 2C` & `30` Arbitrages Fondateurs)** — *Portée : synthèse consolidée des `30` décisions d'architecture, UI Niveau 1 et DDL/contrats du Socle*
- **4. Étape 3 Complète (`Tranches 3.1`, `3.2`, `3.3` & Audit Global `N+2`)** — *Portée : livrables, bilans des 4 audits appliqués (`P0`–`P2`, options retenues), métriques et recette `dist/` 4 modes*
  - 4.1. Tranche `3.1` & Micro-lot `3.1.9` (`17/12/2026`)
  - 4.2. Tranche `3.2` & Audit `N+1` (`18/12/2026`)
  - 4.3. Tranche `3.3` & Audit `N+1` (`19/12/2026`)
  - 4.4. Audit Global Transversal `N+2` de Fin d'Étape 3 (`19/12/2026`)
- **5. Étape 4 (`Point 4.0` & Tranches `4.1a`–`4.8`) — Parité `v1 ➔ v2` Carnet `#1`** — *Portée : 8 micro-sessions `4.0.1–4.0.8` (dont `13` angles morts `I.1–I.13`), clôtures `4.1a`, `4.1b` et `4.1c`, tranches suivantes*
  - 5.1. `Point 4.0` (`Sessions 4.0.1` à `4.0.8`, `20/12/2026`)
  - 5.2. Sous-tranche `4.1a` & Audit `N+1` (`21/12/2026`)
  - 5.3. Sous-tranche `4.1b` & Audit `N+1` (`24–25/12/2026`)
  - 5.4. Sous-tranche `4.1c` & Audit `N+1` (`26/12/2026`)
- **6. Évolutions Transversales de Gouvernance & Capitalisation Règles** — *Portée : allègement 2 profils, garde-fous mécaniques et protocole d'audit en 6 étapes (`100 % Neon`)*
- **7. Registre Consolidé des Points Reportés, Limites Assumées & Contrôles pour l'Audit Global Futur** — *`[Transversal]` Portée : checklist vivante des points différés, vigilances techniques, ressources `Phase 7` et recettes sur matériel réel à re-vérifier lors de l'audit global*

---

## 1. Phase 1 (`v1.8.0.6`–`v1.8.0.8`) & Étape 0 — Socle Sain et Gel du Référentiel d'Or

- **Statut :** `🔒 VERROUILLÉE (13/12/2026)` — archive figée dans `/reference_historique_v1/` (strictement exclue de `tsconfig.json` et `vite.config.ts`).
- **Accomplissements clés sur l'ancienne base `v1` :**
  - **Jalons `S.1`–`S.2` :** assainissement du domaine pur (`dates`, récurrences hiérarchiques, WBS), stockage FSA/Android SAF (`6` règles permanentes) et coffre-fort chiffré `PBKDF2 / AES-GCM`.
  - **Jalon `S.3` :** retrait des boutons/onglets grisés factices, factorisation des `72+1` icônes Clay 3D en `<symbol>` (`v1.8.0.6`), abandon définitif du monolithe `.html` unique de l'app entière, suppression de `jsPDF` et adoption des documentations/exports **HTML 100 % autonomes hors-ligne** (`v1.8.0.8`).
  - **Module « États personnalisés » `v1` & Lot Précurseur :** implémentation `11/11` + parité *Zéro Trace* `Option B` (`275/275` tests verts sur `v1.8.0.8`) ; 1ʳᵉ rédaction des prompts `.ics` conservée en référence dans `/reference_historique_v1/`.
  - **Jalon `S.4` & Étape 0 :** figeage officiel de la `v1.8.0.8` comme **Référentiel d'Or** suite à l'arbitrage stratégique **Voie B** (réimplantation propre *from scratch* autour de la Mère Déclarative).

---

## 2. Étape 1 (`Phases 1A–1D`) — Bascule Remix `v2.0.0.0` & Coquille Neuve

- **Statut :** `🔒 VERROUILLÉE (14/12/2026)` — `APP_VERSION` initialisée à `v2.0.0.0`, `"name": "Cami le Carmalin"` dans `metadata.json`.
- **Phases achevées :**
  - **`1A` :** duplication Remix et nouveau dépôt GitHub dédié.
  - **`1B` :** archivage intégral de l'ancien `src/` (`84` fichiers) et de l'ancien `index.html` dans `/reference_historique_v1/` ; création de la coquille neuve **TypeScript pur + DOM natif (`0` framework) + CSS natif (`0` Tailwind)** (`index.html < 150` l., `src/appEntry.ts`).
  - **`1C` :** bascule de `/REGLES_PROJET.md` *(depuis déplacé dans `/regles-evolutions/REGLES_PROJET.md`)*, `/ARCHITECTURE_MAP.md` et pose du garde-fou mécanique `src/__tests__/architectureGuard.test.ts` (DAG `6` compartiments, plafonds modulaires, zéro import `/reference_historique_v1/`).
  - **`1D` (`1D.1`–`1D.3`) :** toilettage documentaire complet et adoption du dossier externe v2 `'Cami-le-Carmalin'` (préservant en lecture seule `'Mes-agendas_autonomes'` pour la migration `v1 ➔ v2`).

---

## 3. Étape 2 Allégée (`Ateliers 2A–2B`, `Phase 2C` & `30` Arbitrages Fondateurs)

- **Statut :** `✅ CLÔTURÉE & STABILISÉE (17/12/2026, réouvrable)`.
- **Livrables structurants verrouillés :**
  - **Atelier `2A` (UI Niveau 1, `REGLES_UI_UX.md`) :** 4 thèmes WCAG AA (`dark`, `light`, `forest`, `leger`), boutons 3D biseautés, poignées invisibles, agrandissement dissocié (`--cami-scale-data` / `--cami-scale-ui` + pincement `P1`), modale d'édition responsive `6` gabarits, menus allégés `Option M1`, barre d'action unique fixe sous en-tête, cadrage `Option 8A` + tactile sans rail, 4 modales de portée, 3 bandeaux permanents + 3 écrans `OPFS`, double accès Corbeille, Menu `☰` sans « Santé » + Mode Développeur `5` clics, pastille sécurité `H1`.
  - **Atelier `2B` & `Phase 2C` (Architecture & Données, `ARCHITECTURE_TECHNIQUE §12`) :** Magasin Canonique `Option 2` (`5` structures fixes : `records`, `links`, `spaces`, `derived_indexes`, `sync_journal + media_blobs` + `local_device_kv`) dans `@sqlite.org/sqlite-wasm` + `opfs-sahpool` sans `COOP/COEP` ; Micro-Noyau Strict `Option B` (`< 15 %`, `6` compartiments étanches, `src/contracts/` `0` octet runtime) ; archive `.zip` double couche `JSONL + CSV humains + Dictionnaire_donnees.csv` ; `UUIDv7` jamais réutilisé + `HLC` anti-dérive + `Unknown-Field Pass-Through` ; `Undo/Redo` scopé + `FormDrafts` ; `crashGuard.ts` ; `sw.js` v2 sans `skipWaiting()` auto ; cadence permanente **`Option 10A`** (`1` tranche à la fois).
- **Synthèse des `30` arbitrages fondateurs validés (`12/12/2026`–`18/12/2026`, tous reportés dans les règles et annexes) :**
  1. **Identité, catalogue & simplicité (`n°1, 8, 9, 11, 13, 28`) :** « Cami le Carmalin », vocable « Carnet » / « Calendriers » / « élément / sous-élément », parité **`58` modèles (`29` Particuliers + `29` TPE/Artisans)** incluant les Carnets bases relationnelles multitables (`#57 Astronomie`, `#58 Catalogue/Coûts de Revient`, `0` nouvelle table SQLite via `records.kind = 'tbl_<table_id>'` + `idx_records_carnet_kind`, `10ᵉ` Vue Tableau & Vue Arbre relationnel).
  2. **Architecture & 9 Prises Jour 1 (`n°2, 3, 14–19, 24, 29, 30`) :** `FieldDefinition`, `SavedViewConfig`, `UserBlueprint`, `UserModuleDefinition`, `FormulaAstNode` (AST pur zéro `eval()`), `SensorAdapterContract`, `EntitlementContract`/`EntitlementGate`, `UserContextContract` (Multi-Utilisateurs privé par défaut + anti-blocage dernier admin + Lecture seule stricte), **`AiPilotContract` (9ᵉ Prise Jour 1 « Parler à Cami » posée en `3.3` à `0` octet IA au boot, BYOK Scénario 2 + clé chiffrée `AES-GCM-256` sous Code Maître unique)**, et `4` points de vigilance performance petits appareils (`n°30`).
  3. **Métier, Statuts, Briques & Fiabilité (`n°4–7, 10, 12, 20, 22, 23–27`) :** `8` statuts système verrouillés (dont `Archivable` sarcelle), limites facultatives de récurrences, Archivage Hybride, `DeltaSync` dès `#1`, `DataDictionary` `i18n` `6` langues (`fr, en, nl, de, es, it`), `2` Annuaires partagés + `.ics` obligatoire `100 % VEVENT + VALARM`, `deduplication` (`3` catégories), `progress-feedback` (`250 ms`, `60 fps`), propagation WBS, liens rompus `3` états, rappels multiples multi-mois, `Acteurs` `Option A`, `Ressources partagées` `R1`/`S1`, `Carnet combiné` `meta_carnet`, impression dialogue unique, export `.txt`, `4` mécanismes Google Drive, verrouillage démarrage `V1`/`U1` + séquestre Admin.
  4. **Distribution & Multi-OS (`n°2, 21`) :** `4` étages (*Gratuit à vie*, *Plus*, *Complet*, *Expert*), essai `30` j sans CB, licences `Ed25519` hors-ligne, *Zéro prise d'otage*, emballages Multi-OS hors-ligne depuis un unique `dist/` (PWA + Capacitor Android/iOS + Tauri Desktop).

---

## 4. Étape 3 Complète (`Tranches 3.1`, `3.2`, `3.3` & Audit Global `N+2`)

- **Statut global Étape 3 :** `✅ CLÔTURÉE & STABILISÉE (19/12/2026)` — `APP_VERSION` = `v2.0.0.0` inchangée.

### 4.1. Tranche `3.1` & Micro-lot `3.1.9` (`17/12/2026`)
- **Périmètre livré (`Lots 3.1.1`–`3.1.8`, `13` prompts) :** alignements initiaux (`index.html`, `tsconfig*.json`, `vite.config.ts`, `architectureGuard.test.ts`), `src/contracts/` (`0` octet runtime), `src/compute/{uuidv7,hlc,rankKey,zipEngine}.ts`, `src/data-engine/{sqlDriver,schemaDdl,recordMappers,opfsSahpoolDriver,opfsGuards,formDraftsStore,syncJournalWriter,recordsRepository,spacesRepository,backupZipExporter,backupZipImporter,diagnosticReport,data.worker,dataWorkerClient}.ts`, `public/sw.js` v2.
- **Bilan Audit `N+1` (`✅ APPLIQUÉ` via Micro-lot `3.1.9` — Option 1 complète + arbitrages `3.1–3.3`) :**
  - *`P0.1`–`P0.5` corrigés :* patch `sync_journal` complet (~18 colonnes manquantes dont `encryptedPayload`), estampillage différentiel `fieldHlc`, purge `derived_field_values` sur `${briqueId}:%`, alignement `ComputeWorkerRequest` (`FormulaAstNode` & `RollupAggregation`), base `self.location.href` dans `sw.js` (GitHub Pages sous-dossier).
  - *`P1.1`–`P1.8`, `P2.1`–`P2.2`, `D.1`–`D.4` corrigés :* câblage `delete_tombstone`/ZIP codec injectable DAG-pur, ajout suite `opfsAndDrafts.test.ts`, réception `HLC` monotone, suppression `[ref:...]` visible.
  - *Décision conservée (`3.3`) :* dépendances v1 dormantes laissées dans `package.json` en attente de `4.4` (à contrôler en audit global).
- **Métriques de clôture :** `lint` `0` err., `10/10` suites, `check-version` `v2.0.0.0`, `build` OK.

### 4.2. Tranche `3.2` & Audit `N+1` (`18/12/2026`)
- **Périmètre livré (`Lots 3.2.1`–`3.2.10`, `11` prompts) :** `src/theme/{tokens,base,print}.css`, `visualBootCache.ts`, `themeController.ts`, `clay3dSymbols.ts` (`73` icônes + `4` symboles), `icons.ts`, `src/i18n/{fr.json,i18n,dataDictionary}.ts`, `19` modules et composants `src/ui-kit/` (regroupant les **`6` primitives UI de base** — Modale, Bouton, Champ, Carte, Badge, Barre d'actions — et les composants composites Modales 1–4, `HeaderOptionM1`, `MainMenuDrawer`, `FirstRunScreen`, `ModalStack`, `ZoomPanelAndPinch`, `3` écrans OPFS), `public/docs/mode-d-emploi.html`, `src/__tests__/helpers/domTestHarness.ts`.
- **Bilan Audit `N+1` (`✅ APPLIQUÉ` — Option A + Arbitrages `1A`, `2A`) :**
  - *`P0.1`–`P0.5` corrigés :* CSS `.cami-popover-backdrop`/`.cami-popover-panel` (auparavant clippés sous `overflow: hidden`), gestion déterministe asynchrone `history.back()`/`pushState()` (`ModalStack`), câblage `.cami-data-zone` et persistance coquille, `{ passive: false }` sur `touchmove` pincement, rollback zoom/`devMode` à l'annulation Modale 2.
  - *`P1.1`–`P1.9`, `P2.1`–`P2.3`, `D.1`–`D.3` corrigés :* styles manquants `base.css`, `doc?: Document`, correctifs `actionBar.ts`, clés `tier.*`/`fieldType.*`, garde URL `thumbnailSrc`, suivi `mode-d-emploi.html` dans `syncVersion.ts`.
  - *Capitalisation garde-fou (`Option 1`) :* ajout des contrôles mécaniques classes `.cami-*` orphelines, clés `t()`/`{{var}}`, vocabulaire interdit, `{ passive: false }`, anti-XSS, `sw.js` sans `skipWaiting()`, contrôle `dist/` hors-ligne.
- **Métriques de clôture :** `lint` `0` err., `127/127` tests, recette Chromium desktop `1440×900` + mobile `390×844` `0` erreur console.

### 4.3. Tranche `3.3` & Audit `N+1` (`19/12/2026`)
- **Périmètre livré (`Lots 3.3.1`–`3.3.11`, `11` prompts) :** `src/contracts/aiPilot.ts` (9ᵉ Prise Jour 1 `0` o IA), `5` RPC `DataWorker` + Option `Z1` (`nativeZipCodec`), `src/compute/{compute.worker,computeWorkerClient}.ts` (`0 Mo` au repos), Micro-Noyau `src/kernel/{progressBus,entitlementGate,userContext,undoStack,commandBus,commandBusHelpers,queryAndUiBus,crashGuard,pwaAndTabsController}.ts`, `src/renderer/{universalRenderer,workspaceViewBuilder,shellModalsBridge}.ts`, Écran d'Accueil Option 1, `src/appEntry.ts`.
- **Bilan Audit `N+1` (`✅ APPLIQUÉ` — Option A + `1A + 2A + 3A` + Dispositif Anti-Gel) :**
  - *`P0.1`–`P0.6` corrigés :* perte de focus recherche + double re-rendu, `Ctrl+Z` annulant `space.upsert` Carnet, faille `readOnly` sur `link.delete`, filtrage `vault_scope` Cloud IA sur `getSpace`/`queryLinks`, déblocage templates gratuits en `downgraded_readonly`, repositionnement `FixedContextActionBar` sous `<header>` & masquage des boutons non actifs avant `4.1`/`4.6` (`2A`).
  - *`P1.1`–`P1.10`, `P2.1`–`P2.6`, `D.1`–`D.4` corrigés :* Pass-Through Modales 1 & 4, `syncTransportType`, anti-double-soumission création rapide, persistance `devMode`/`activeUserId`, `onRestartComputeWorker`, filtre `carnetIds`, `ownerUserId: null` multi-utilisateurs, état vide `Terminé`.
  - *Dispositif anti-gel ajouté :* superviseur OS `scripts/runTestsSafe.mjs` (`10 s / 20 s`, `SIGKILL` groupe de processus, `code 124`, anti-flood `2 Mo`).
- **Métriques de clôture :** `lint` `0` err., `25/25` suites · `169/169` tests, recette Chromium desktop + mobile `0` erreur console.

### 4.4. Audit Global Transversal `N+2` de Fin d'Étape 3 (`19/12/2026`)
- **Exécution (`Prompt 13`, `Option D` : `Option A + 1A + 2A`, passes `D1/3`–`D3/3`, `✅ APPLIQUÉ`) :**
  - *`P0.1`–`P0.5` corrigés :* persistance `active_user_id` dans `local_device_kv` (`sync_journal.actor_user_id`), vrais `UUIDv7` en Modale 4, nouveau `src/renderer/shellBackupHelpers.ts` (double confirm `full_replace` + ré-hydratation), bornes anti-`while (true)` `CommandBus`, visibilité titres `.cami-card-trigger` en `@media print` A4.
  - *`P1.1`–`P1.6`, `P2.1`–`P2.5`, `D.1`–`D.2` corrigés :* zoom `Ctrl+0`/pincement persisté, défauts `1A` (`hideCompletedByDefault`/`hideArchivableByDefault: true`), `PermanentBannerStack` unique, rejet immédiat RPC sur `worker.onerror`, reset cache + double confirm OPFS, purge `sync_journal` sur `full_replace`, `.gitignore`, vectorisation `public/icon.svg` (`554 Ko ➔ 1 810 o`), révocation différée `Blob URL`, garde anti-`while (true)`.
- **Métriques finales Étape 3 :** `68` modules `src/` (`src/kernel/` = **`13,86 % < 15 %`**), `25/25` suites · `176/176` tests, `build` `1,25 s` (`dist/` ⇄ `dist_pret_a_heberger/` `18/18`), recette Chromium `dist/` **4 configurations** (*Desktop `1440×900`*, *Mobile `390×844`*, *Hors-ligne SW `16` entrées + `./docs/mode-d-emploi.html`*, *`@media print` A4*) : **`0` erreur console, `0` requête externe**.

---

## 5. Étape 4 (`Point 4.0` & Tranches `4.1a`–`4.8`) — Parité `v1 ➔ v2` Carnet `#1`

### 5.1. `Point 4.0` — Cadrage Préalable & Découpage DAG (`Sessions 4.0.1`–`4.0.8`, `20/12/2026`)
- **Statut :** `🔒 CLÔTURÉ (20/12/2026)` — `100 %` doc/architecture, `0` modif `src/`, plan opérationnel figé dans [`PLAN_ETAPE_4_DAG_TRANCHES.md`](./PLAN_ETAPE_4_DAG_TRANCHES.md) (`12` tranches/sous-tranches `4.1a–4.8`, estimées initialement à `98` prompts puis ajustées à `~108` au fil du découpage réel `4.1a–4.1c`, complétées par les audits `N+1` et `N+2` découpés Free Tier).
- **Décisions clés validées sur les `8` sessions :**
  - `4.0.1` (`A`, `B`) : **Option 1 Google Drive** (valider `DeltaSync` d'abord sur Dossier local/SAF hors-ligne, puis Google Drive PKCE dès `4.1d`).
  - `4.0.2` (`C.1–C.7`) : `7` briques optionnelles extraites pour `#1`, `5` priorités système (`Faible` + `NULL` + `Critique` dynamique), multi-instanciation uniforme `Option M1-Multi-instance` (`etats_personnalises`, `categories`), Brique A report auto, Brique J unifiée (Google Sheets différé Étape 5), `8` vues livrées en Étape 4, Archivage Hybride complet + `.zip` intégral avancés en Étape 4.
  - `4.0.3` (`D.1–D.5`) : **`12ᵉ` brique `alwaysActive` `interactive-entities`** (`url`/`email`/`phone`/`address`, OSM défaut, allowlist URI, garde `vault_scope`, vCard `3.0`), partage unifié `shareChannels.ts` (`<= 1 500` car.), spécification `computed-fields` (moteur Étape 5), bibliothèque `3` niveaux (`FieldType 15 ➔ 19` Étape 4, `➔ 23` Étape 5), déchargement mémoire **`Option A-Mémoire`** (`unmount()` `0 ms`, `ComputeWorker` `0 ms / 3 s`).
  - `4.0.4` (`E.1–E.2`) : profils d'appareil **`Solution 2`** (`sync_device_id` toujours neuf vs `device_profile_id` + code `4` car. dans `device_profiles[id]`), capacité `'feature:no_ads'` (`mode !== 'trial'`) et publicité hybride calme `Ajustement 1` + `Option 2B` (`3` sanctuaires, zéro donnée Cami, livrée uniquement en `Jalon E.8`).
  - `4.0.5` (`F.1–F.4`) : `CarnetBlueprint` source unique, manifeste `#1` (`01-carnet-echeances.json`, `5` champs visibles ; `5` briques pré-cochées et `5` vues déclarées dès `4.1b`, portées à `6` briques avec `acteurs` en `4.3b` puis `8` vues en `4.7`) et notice autonome `01-carnet-echeances.html` (`user_profile.dismissedTemplateNotices?`).
  - `4.0.6` (`G.1–G.4`, `H`) : Modale `6` gabarits (`Choix D1` Description en haut), comparatif `deduplication` `5` actions, `5` états vides `#1`/Corbeille, panneau `Affichage & Filtres` exposant le zoom dès l'ouverture, double `import()` paresseux & anti-`O(N²)`.
  - `4.0.7` (`I.1–I.13`) : **`13` angles morts tranchés** (`I.1` migration SQLite `1 ➔ 2` `priority_code` nullable/`'faible'`, `I.2` `facets.core` & `PROTECTED_NON_PURGEABLE_FACET_KEYS`, `I.3` `PaginatedRecordsQuery` & recherche `3` voies, `I.4` `Option M1` + `canArchiveRecords()`, `I.5` `EntitlementGate` `#1`/vues anglaises, `I.6` `preTrashStatus`/WBS/`DST`, `I.7` `execRecurrenceStep` `O(1)`, `I.8` `reminderScheduler.ts`, `I.9` CRDT différentiel + `LEVEL2_MERGEABLE_SPACE_MAPS` + horizon `> 180` j, `I.10` `.zip` intégral/médias `<= 25 Mo`/Archivage `C.7`, `I.11` `interactive-entities` `6` langues + `sms:` multi-OS + `icsUid`, `I.12` migration `v1 ➔ v2` PIN RAM & `v1SourceId`, `I.13` scissions préventives, A11y & doublures tests).
  - `4.0.8` (`J`, `K`) : découpage DAG `4.1a–4.1d` + plan `4.2–4.8` (dont `zeroTraceAssertionHelper.ts` en `4.2`, scission `4.3a`/`4.3b`, écran bilan post-migration en `4.5`, import `.ics` entrant inclus dès `4.6`).

### 5.2. Sous-tranche `4.1a` & Audit `N+1` (`21/12/2026`)
- **Périmètre livré (`Prompts 1`–`13` — Fondation Données, Calculs Purs & Micro-Noyau `#1`) :** extensions `src/contracts/` + `workerQueries.ts` + `computeWorkers.ts` (`0` o), `src/compute/{dateTimeMath,reminderMath,moduleKeyUtils,searchQueryMatcher,searchRegexMatcher,recurrenceMath,recurrenceEngine}.ts` + `ComputeWorker` `idlePolicy` `0 ms / 3 s`, migration SQLite `user_version 1 ➔ 2` (`schemaDdl.ts`, `recordMappers.ts`), `hlcFieldMerger.ts` (`LEVEL2_MERGEABLE_SPACE_MAPS`), `recordsQueryEngine.ts` + `recordsQueryRamHelpers.ts`, `backupZipMergeHelpers.ts` + `backupZipCsvHelpers.ts`, `dataWorkerHandlers.ts`, `entitlementGate.ts` aligné `#1`/`feature:no_ads`, `commandBusBriquesAndTrash.ts`, `reminderScheduler.ts`, `architectureTemplateGuard.ts`.
- **Bilan Audit `N+1` (`Prompt 14` — `✅ APPLIQUÉ` le `21/12/2026`, `Option A` + `1A + 2A + 3A + 4A`) :**
  - *`P0.1`–`P0.3` corrigés :* relais des `6` filtres `I.3` + verrou `vault_scope` Cloud IA sur `carnetIds` (`queryAndUiBus.ts`), purge atomique de `spaces.payload[facetKey]` via `removePayloadKeys` en respectant le Pass-Through, nullabilité CRDT autorisée sur `facets.core.*` et briques v2 connues (`hlcFieldMerger.ts`).
  - *`P1.1`–`P1.8`, `P2.1`–`P2.2`, `D.1`–`D.2` corrigés :* clé composite `buildReminderOccurrenceKey`, `searchCaseSensitive`/`sortBy: 'facet'`/`regex` anti-ReDoS (`1A`), lookup `includeDeleted: false` + métadonnées `I.7` (`2A`), unification `'brique:etiquettes'` + conservation `MULTI_INSTANCE_BRIQUE_IDS` (`3A`), `teardownWorker()` sur crash, `OR` en `FTS5`, scissions préventives `workers.ts`/`backupZipExporter.ts`/`recordsQueryEngine.ts` (`4A`).
- **Métriques de clôture :** `lint` `0` err., `30/30` suites · `237/237` tests, `check-version` `v2.0.0.0`, `build` `1,55 s` (chunk `recurrenceEngine` `13,07 Ko`), `test:guard` `11/11` sur `dist/`.

### 5.3. Sous-tranche `4.1b` & Audit `N+1` (`24–25/12/2026`)
- **Périmètre livré (`Prompts 1`–`13` — Carnet `#1` Utilisable localement) :** `src/templates/01-carnet-echeances.json`, `public/docs/notices/01-carnet-echeances.html`, `5` briques `#1` (`priorites`, `durees`, `categories` Option M1, `recurrences`, `planification-capacite` Brique A report auto), Modale `6` gabarits (`elementEditor*`), panneau `Affichage & Filtres` (`viewFilters*`, `carnetCategoriesManager`), Vue Liste WBS (`src/views/list/*`), scissions `modalCarnetConfigTabs.ts`/`modalSharedCatalogs.ts`/`carnetViewHost.ts`/`carnetEditorAndNotice.ts`/`rendererWorkspaceCycle*`, `carnet1CoreFlow.test.ts`.
- **Bilan Audit `N+1` (`Prompt 14` — `✅ APPLIQUÉ` le `25/12/2026`, `Option A` + `1A + 2A + 3A + 4A`) :**
  - *`P0.1`–`P0.6` corrigés :* envoi `facetKey` récurrences à la sauvegarde, calcul `*UtcMs` dans `saveCarnetEditorDraft`, respect du tri `Affichage & Filtres` dans Vue Liste, précache récursif `public/docs/**/*.html` dans `dist/sw.js`, alignement `Option M1` `categories:<uuidv7>` (`rendererHelpers.ts` + `dataDictionary.ts`), vraie double confirmation avant purge Corbeille.
  - *`P1.1`–`P1.8`, `P2.1`–`P2.4`, `D.1`–`D.3` corrigés :* étanchéité Zéro Trace `recurrences`/Modale 3, scope workspace limité à `planification-capacite` + `WeakMap` anti-collision multi-instances (`1A`), câblage `categoryOptions`/`'critique'` dynamique/suppression éditeur, `[hidden] { display: none !important; }` & retrait `btn-action*` mort, correction date locale (anti-UTC `toISOString().slice(0,10)`) dans `planification-capacite`, notice `01` thème `leger` WCAG AA, scissions préventives `architectureGuardDist.test.ts`/`prioritesHelpers.ts`/`rendererWorkspaceCycleHelpers.ts` (`2A`), `{ with: { type: 'json' } }` Vite 8 + hash `SW_BUILD_REVISION` `.json`/`docs/`, transfert inter-Carnets `priorites`/`categories`, alignement wording `E.2` (`3A`) & libellés priorités `I.1` (`4A`).
- **Métriques de clôture :** `lint` `0` err., **`39/39` suites · `305/305` tests**, `check-version` `v2.0.0.0`, `build` `0` avertissement (`1,28 s`), `test:guard` `13/13` sur `dist/`, recette Chromium `1280×800` + `390×844` **`0` erreur console**.

### 5.4. Sous-tranche `4.1c` & Audit `N+1` (`26/12/2026`)
- **Périmètre livré (`Prompts 1`–`8` — Briques Transverses `deduplication` `9ᵉ` & `interactive-entities` `12ᵉ` + Partage multi-canaux + solde `AG-02`) :** contrats `src/contracts/{shareAndEntities,computeWorkers,store}.ts` (`0` o), moteurs `src/compute/{deduplicationEngine,interactiveEntitiesDetector,vcard30Builder,shareChannels,compute.worker,computeWorkerClient}.ts`, UI-Kit `shareChannelsPanel.ts` & scission `modalsGlobalAndDevice.ts ➔ modalDeviceSettings.ts` (`AG-02`), briques étanches `src/briques/deduplication/*` (`G.2`) et `src/briques/interactive-entities/*` (`6` langues, vCard `3.0`, Contact Picker Android), ponts `src/renderer/{carnetToolsAndShareBridge,carnetEditorToolsHelpers,carnetEditorAndNotice,rendererChromeMount,shellCarnetSettingsMapper,shellModalsBridge,workspaceViewBuilder}.ts`, `src/appEntry.ts`, `carnet1ToolsAndShareFlow.test.ts`.
- **Bilan Audit `N+1` (`Prompt 9` — `✅ APPLIQUÉ` le `26/12/2026`, `Option A` complète en `2` micro-passes bornées) :**
  - *`P0.1` corrigé :* filtre strict sur `draftId` dans `checkEditorNearDuplicates` (suppression du faux positif pré-alerte lorsque le Carnet comporte déjà 2 doublons), Fail-Closed `vaultScope`/`vault_keys` complet et remplacement de l'import statique `deduplicationEngine.ts` par un `import()` dynamique (chunk boot `index-*.js` allégé de `461,5 Ko ➔ 455,2 Ko`, zéro moteur de dédoublonnage au boot).
  - *`P1.1`–`P1.3` corrigés :* alignement couture Annuaire partagé `interactive-entities` sur la facette canonique `facets.annuaire` (Modale 4, avec lecture rétrocompatible `facets[kind]`), état réactif `currentSpace`/`currentRecords`/`duplicates` + re-rendu immédiat dans `deduplication/index.ts` (anti-écrasement `keep_both` séquentiels) + `mergeDuplicatePairsBatch` en `1` seul `Undo`, suppression du plafond `200` fiches `loadCarnetLinks` au profit d'un chargement ciblé sur tous les IDs candidats.
  - *`P2.1`–`P2.3` & `D.1` corrigés :* clé `dedup.analyzing` dans `compute.worker.ts`, séparation `channelCleanups` (`shareChannelsPanel.ts`) et attachement `cleanups[]` (`entityActionChips.ts`), suppression du titre `h3` doublé dans `.cami-dedup-toolbar`, toast `dedup.keep_done`, retrait paramètre mort `lockedVaultScopes`, précision aide `modal2.entities_heuristic_help` et solde formel **`AG-02`** (`§7`).
- **Métriques de clôture :** `lint` `0` err., **`46/46` suites · `349/349` tests**, `check-version` `v2.0.0.0`, `build` (`0,97 s`, `deduplicationEngine` lazy `6,83 Ko`), `test:guard` `15/15` sur `dist/`, **`124` modules runtime** (`src/kernel/` = **`10,41 % < 15 %`**), bench anti-ReDoS `6` langues `16,95 ms`, recette Chromium `1280×800` + `390×844` **`0` erreur console**.
- **Capitalisation Étape 6 (`26/12/2026`, propositions `1` + `2` appliquées) :** garde-fou mécanique `validateDistLazyComputeEngines` sur `dist/assets/index-*.js` (`deduplicationEngine` & `recurrenceEngine` strictement hors chunk boot + auto-test dans `architectureGuardDist.test.ts`) et précision de l'invariant `A1` dans `REGLES_CONCEPTION_DEV.md` (vérification de la clé de facette canonique avant toute écriture d'entité partagée multi-tranches).

---

## 6. Évolutions Transversales de Gouvernance & Capitalisation Règles (`25/12/2026`)

- **Allègement de gouvernance (`Option 2`) :** mise en place des `2` profils de lecture (`/regles-evolutions/MEMO_EXECUTION_COURTE.md` `~10 Ko` pour Phase 9 vs profil Conception/Audit), cure minceur sans perte des fichiers de règles (`REGLES_PROJET.md <= 28 Ko`, `METHODOLOGIE_EVOLUTION.md <= 28 Ko`, `ARCHITECTURE_MAP.md <= 16 Ko`, `ETAT_REPRISE.md <= 3 Ko` verrouillés mécaniquement) et ajout de **`3` micro-détecteurs mécaniques** dans `src/__tests__/architectureCanonicalGuard.ts` (anti-`confirmedDoubleCheck: true` non confirmé, anti-`btn-action*`, anti-`toISOString().slice(0,10)` dans `src/briques/` & `src/views/`).
- **Gabarits 100 % généralistes ➔ Prompts `100 % clé en main` à la génération (Développement & 3 types d'audits découpés Free Tier) :**
  - *Développement (`Phase 8 ➔ 9`) :* gabarit généraliste intégré dans [`METHODOLOGIE_EVOLUTION.md §2.8`](./METHODOLOGIE_EVOLUTION.md) (`Option 1A`) ; toutes les règles, invariants, cas E/S et commandes bornées sont extraits une seule fois à la génération et livrés en clair dans chaque micro-prompt (zéro renvoi paresseux vers les annexes en `Phase 9`).
  - *Audits (`Tranche N+1`, `Étape N+2` & `Audit Global de l'Application`, `100 % Neon`) :* gabarits 100 % agnostiques dans [`GABARITS_AUDITS.md`](./GABARITS_AUDITS.md) ; extraction effectuée **à la génération** (et via passe courte `AG-0 ➔ /regles-evolutions/Audit_Global_Prompts.md` pour l'Audit Global) produisant des micro-prompts découpés Free Tier **100 % clé en main** (`N+1A..Z`, `N+2A..D`, `AG-1..AG-4`, cadence `2–3` micro-prompts `[Neon]`/j max, séparation Inspection vs Assainissement `<= 5–6` fichiers/passe, filet de sécurité Tables des matières au dernier lot d'inspection et **Étape 6 — Capitalisation généraliste**).
- **Rationalisation & centralisation complète dans `/regles-evolutions/` (`25/12/2026`) :** création du présent registre `HISTORIQUE_ETAPES_AUDITS.md`, rapatriement sans perte des points ouverts vers `PLAN_ETAPE_4_DAG_TRANCHES.md` et `FEUILLE_DE_ROUTE_JALONS.md`, allègement de `COCKPIT_PROJET.md` en Cockpit léger, suppression des `15` documents clos/doublons *(conservés dans l'historique GitHub)* et regroupement dans `/regles-evolutions/` de tous les fichiers de gouvernance, prompts, planning et reprise (`REGLES_PROJET.md`, `MEMO_EXECUTION_COURTE.md`, `INSTRUCTIONS_SYSTEME_AI_STUDIO.md`, `ETAT_REPRISE.md`, `PROMPTS_ACTIFS.md`, `PLANNING_PROMPTS_FREETIER.md` ; seuls `/README.md` et `/ARCHITECTURE_MAP.md` restent à la racine ; exemption de `## Table des matières` appliquée aux fichiers courts/opérationnels).

---

## 7. Registre Consolidé des Points Reportés, Limites Assumées & Contrôles pour l'Audit Global Futur

*Cette section rassemble de manière vivante tout ce qui a été sciemment reporté, laissé en vigilance technique ou non encore vérifiable sur matériel réel, afin qu'aucun angle mort n'échappe au futur **Audit Global du développement** :*

| ID | Origine | Point à contrôler ou solder lors de l'Audit Global | Échéance / Cible prévue | Statut |
| :--- | :--- | :--- | :--- | :--- |
| **`AG-01`** | `3.1` (`P2.3`, choix `3.3`) | Dépendances `package.json` héritées de `v1` encore présentes (`xlsx`, `papaparse`, `rrule`, etc.) : vérifier que `xlsx`/`papaparse` sont strictement confinées en `await import()` dans `ComputeWorker` (`0` o au boot), supprimer `rrule` si inutilisée après `4.1a` (`recurrenceEngine.ts` pur) et vérifier le classement en `devDependencies` des outils/types de build (`@types/papaparse`, `vite`). | `Tranche 4.4` / Audit Global `Étape 4` | Ouvert |
| **`AG-02`** | `4.1b` (Audit `N+1`) | Scission préventive `src/ui-kit/modalsGlobalAndDevice.ts` (`16 177` o, `430` l.) ➔ frère `src/ui-kit/modalDeviceSettings.ts` (`15 154` o, `458` l.) et retrait de `LEGACY_STAGE3_COMPACTION_CAPS` réalisés en `4.1c` (`4.1c.5`) ; tous les modules `4.1b`/`4.1c` restent sous le plafond dur `<= 26 Ko` (`shellModalsBridge.ts` à `21,69 Ko` en simple vigilance préventive pour `4.1d`). | `4.1c` (`Prompt 9`) | **Soldé (`26/12/2026`)** |
| **`AG-03`** | `3.3` (`2A`) | Actions volontairement masquées sur `FixedContextActionBar` en `3.3` (`+ Sous-élément`, `Transférer (.ics)`, `Déplacer`) : vérifier leur réactivation progressive et l'absence de tout bouton mort à travers `4.1b` ➔ `4.6`. | `4.1b`–`4.6` / Audit Global `Étape 4` | En cours |
| **`AG-04`** | `4.0.1` (`B`) / `4.1d` | **Google Drive OAuth2 (`Phase 7`) :** les tests automatisés utilisent `MockSafFs`/`MockSyncTransport` (`100 %` hors-ligne) ; vérifier la recette sur **vrai compte Google Drive** et le passage de l'écran de consentement Google Cloud de **Test (`7` j) ➔ Production** avant diffusion publique. | `4.1d` (recette réelle) & `E.8` (Production) | Ouvert |
| **`AG-05`** | `3.1` / `4.1d` / `4.5` | **Android SAF, Chrome Android réel, iOS Safari & Multi-OS :** les tests Node/Playwright Linux ne remplacent pas un test réel sur smartphone Android (SAF dossier `'Cami-le-Carmalin'`, Contact Picker, pincement `P1`, bouton Retour `5C`, réinstallation sans perte `hasFragileUserData`), iOS Safari (`sms:&body=`, `OPFS`, mode privé) et emballages Desktop `Tauri`. | Clôture `Étape 4` & `Jalon E.6` | Ouvert |
| **`AG-06`** | `4.0.2` (`C.4`) | Connecteur **Google Sheets** volontairement différé de `Brique J` (`4.4`) vers l'**Étape 5** (`Option 4A`). | `Étape 5` | Différé assumé |
| **`AG-07`** | `4.0.3` (`D.3`–`D.4`) | **Brique `computed-fields`** (Mode Simple + Mode Expert `feature:custom_formulas` + `2` notices HTML + audit `6` points) et **Bibliothèque `3` niveaux** (`FieldType 19 ➔ 23` + `5` blocs copy-on-insert) : contrats posés en `4.0`/`4.1a`, moteur & UI différés en **Étape 5**. | `Étape 5` (`E.4`/`E.7`) | Différé assumé |
| **`AG-08`** | `4.0.4` (`E.2`) | **Publicité hybride calme (`Option 3` / `Ajustement 1` / `Option 2B`) :** capacité `'feature:no_ads'` câblée en `4.1a`, mais `AdSlotController`, CMP RGPD/ATT et pont publicitaire natif strictement différés au **`Jalon E.8`**. Contrôler l'absence totale de trace pub tant que `E.8` n'est pas ouvert. | `Jalon E.8` (`Étape 5`) | Différé assumé |
| **`AG-09`** | `4.1a` (`P1.5`, `3A`) | `MULTI_INSTANCE_BRIQUE_IDS` conservé en l'état en `4.1a` : vérifier l'alignement final avec `REGLES_CONCEPTION_DEV.md §4.2` et le test canonique `zeroTraceAssertionHelper.ts` (`5` surfaces) dès la **Tranche `4.2`**. | `Tranche 4.2` | Ouvert |
| **`AG-10`** | `4.1b` (`P2.4`) | Contrôler le passage `100 % i18n` (clés `t()` au lieu de libellés FR résiduels dans `getDataDictionaryEntries` des `5` briques et `templateRegistry.ts`) avant l'ouverture des `5` autres langues (`en, nl, de, es, it`). | `Étape 5` (`i18n` `6` langues) | Ouvert |
| **`AG-11`** | `SPECIFICATIONS` & `FEUILLE_DE_ROUTE` | **Avant verrouillage final global du projet :** vérifier la présence des exemples chiffrés E/S vérifiés (`#5`, `#6`, `#9`, `#31`, `#7`), des mentions légales de non-certification (`#7`, `#31`, `#44`, `#47`), des CGV/Vie Privée/crédits open-source, et de la matrice complète de recette multi-OS + `Fixture d'Or` `v1 ➔ v2`. | Fin `Étape 4` (`Fixture d'Or`) & Fin `Étape 5` | Ouvert |
