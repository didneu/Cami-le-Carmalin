# Audit Global Transversal & État des Lieux — Étape 3 Complète (Mère Déclarative : Tranches 3.1 + 3.2 + 3.3)

> **Date de l'audit :** `19/12/2026` · **Modèle d'exécution :** `Neon` (`Prompt 13` — Audit Global `N+2` de fin d'Étape 3) · **Version applicative :** `v2.0.0.0` *(inchangée)*
> **Statut de l'audit :** **`EN ATTENTE D'ARBITRAGE`** *(Étape 1 à Étape 4 exécutées en lecture seule stricte du code applicatif ; aucune modification de `src/`, `index.html`, `public/`, tests, configuration ni fichier de règles effectuée — porte d'arrêt obligatoire active en attente d'accord explicite avant l'Étape 5).*
> **Périmètre audité :** Intégralité des **6 compartiments actifs** de l'Étape 3 (`Tranche 3.1` Stockage & Contrats + `Tranche 3.2` Thème, `i18n` & UI-Kit + `Tranche 3.3` Micro-Noyau, `ComputeWorker`, `UniversalRenderer` & 9ᵉ Prise Jour 1) — `67` modules TS applicatifs (`src/`), `25` suites de tests (`src/__tests__/`), `public/`, `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.worker.json`, `package.json`, `.gitignore`, build de production réel `dist/` + miroir `dist_pret_a_heberger/`, et documentation de gouvernance/suivi avant ouverture de l'Étape 4.

---

## Table des matières

- **1. Verdict Exécutif, Contrôles Automatisés & Synthèse des 3 Tranches (`3.1 / 3.2 / 3.3`)** — *Portée : résultats des 4 commandes officielles (`lint`, `test`, `check-version`, `build`), métriques de volumétrie/budget `dist/` & `dist_pret_a_heberger/`, synthèse transversale des coutures `3.1 ⇄ 3.2 ⇄ 3.3` et contrôle par exception des règles & décisions de l'Étape 3*
  - 1.1. Résultats des contrôles automatisés, anti-gel et métriques de volumétrie
  - 1.2. Budget du bundle `dist/`, précache `dist/sw.js` et parité `dist_pret_a_heberger/`
  - 1.3. Synthèse des 3 Tranches (`3.1 / 3.2 / 3.3`) et coutures bout-en-bout
  - 1.4. Contrôle par exception — Conformité intégrale règles & décisions de l'Étape 3
- **2. Matrice des 9 Familles d'Invariants Préventifs (`REGLES_CONCEPTION_DEV.md §6`)** — *Portée : audit systématique des 9 familles (sérialisation Workers, courses/idempotence, `Undo/Redo`, centimes/dates, charge/fuites/bundle, hors-ligne `dist/`/`sw.js`, permissions/secrets/`vault_scope`/IA, migrations OPFS/multi-onglets/gardes, anti-cycle/anti-deadlock/anti-gel)*
- **3. Recette en Navigateur Réel sur le Build de Production `dist/` (4 Configurations)** — *Portée : vérification Chromium headless (`0` erreur console, `0` requête externe) sur Desktop `1440×900`, Mobile `390×844`, mode hors-ligne simulé (`offline: true` + `./docs/mode-d-emploi.html`) et émulation `@media print` A4*
- **4. Anomalies Critiques & Régressions Majeures (`P0.1` à `P0.5`)** — *Portée : `actor_user_id` toujours `null` dans `sync_journal`, faux IDs `pl-1`/`pp-1` cassant les affiliations Modale 4, import `.zip` `full_replace` sans double confirmation ni ré-hydratation, boucle `while (true)` non bornée dans `CommandBus.queryAllRecords`, et disparition des titres d'éléments en `@media print` A4*
- **5. Faiblesses de Robustesse, Câblage & Conformité (`P1.1` à `P1.6`)** — *Portée : zoom `Ctrl+0`/pincement non persisté, défaut `hideCompletedByDefault`/`hideArchivableByDefault`, double `PermanentBannerStack`, promesses RPC pendantes sur `worker.onerror`, restauration pré-migration OPFS sans reset cache/double confirmation, et `sync_journal` non purgé sur `full_replace`*
- **6. Hygiène, Compacité & Marge Modulaire (`P2.1` à `P2.5`)** — *Portée : entrées manquantes dans `.gitignore`, marge étroite sous `600 l.`, poids `public/icon.svg` (`554 Ko`), révocation synchrone de `Blob URL`, et extension du garde statique anti-`while (true)`*
- **7. Dérives Documentaires de Clôture d'Étape 3 (`D.1` à `D.2`) & Audit `/REGLE_SYSTEME_AI_STUDIO.md`** — *Portée : synchronisation des documents de suivi avant ouverture de l'Étape 4 et verdict `/REGLES_PROJET.md §2.0`*
- **8. Options d'Arbitrage, Choix Techniques & Protocole de Reprise en Chat Vierge** — *Portée : Options `A / B / C / D`, 2 arbitrages techniques (`1A/1B` et `2A/2B`), et bloc de message prêt à copier pour exécuter l'Étape 5 en chat vierge*

---

## 1. Verdict Exécutif, Contrôles Automatisés & Synthèse des 3 Tranches (`3.1 / 3.2 / 3.3`)

**Verdict global : La Mère Déclarative de l'Étape 3 (`Tranches 3.1 + 3.2 + 3.3`) est solidement charpentée, 100 % fonctionnelle hors-ligne sur le vrai build `dist/` (`0` erreur console, `0` requête réseau externe, `25/25` suites / `169/169` tests verts, Micro-Noyau à `13,9 % < 15 %`, `0` octet IA au boot, `ComputeWorker` dormant à `0 Mo`), MAIS l'audit transversal inter-tranches et la recette visuelle `@media print` sur `dist/` ont révélé `5` défauts critiques (`P0.1`–`P0.5`) et `6` faiblesses de robustesse/câblage (`P1.1`–`P1.6`) qu'il convient d'assainir avant d'ouvrir l'Étape 4 (`Carnet #1`, `DeltaSync`, Migration v1).**

En particulier, deux défauts critiques impactent directement la charnière **Étape 3 ➔ Étape 4** (`P0.1` : `sync_journal.actor_user_id` toujours `null` faute de persistance de `active_user_id` dans `local_device_kv`, et `P1.6` : `sync_journal` non vidé lors d'un `import_backup_zip` en mode `full_replace`), tandis que la recette visuelle A4 sur `dist/` a capturé un défaut bloquant d'impression (`P0.5` : tous les titres d'éléments disparaissent en `@media print` car `.cami-card-trigger` est un `<button>` masqué par `print.css:53`).

### 1.1. Résultats des contrôles automatisés, anti-gel et métriques de volumétrie

| Contrôle (ordre strict) | Commande exécutée | Statut | Détail mesuré |
| :--- | :--- | :---: | :--- |
| **1. Typage strict + Worker** | `npm run lint` | **PASS** | `0` erreur (`tsc --noEmit -p tsconfig.json` + `tsc --noEmit -p tsconfig.worker.json`) |
| **2. Suite complète & Garde-fou** | `npm test` | **PASS** | **`25 / 25` fichiers, `169 / 169` tests passants** (`0` échec, `31 853 ms`, encadrés par `scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=120000`) |
| **3. Cohérence version** | `npm run check-version` | **PASS** | **`v2.0.0.0`** cohérente sur les `5` cibles (`src/appEntry.ts`, `index.html`, `package.json`, `metadata.json`, `public/manifest.webmanifest`) |
| **4. Build PWA hors-ligne** | `npm run build` | **PASS** | `1,36 s` (`47` modules transformés), synchronisation `dist/` ➔ `dist_pret_a_heberger/` (`18` fichiers identiques) |

- **Volumétrie globale `src/` :** `67` fichiers TypeScript applicatifs (`927 797 o`), dont `src/kernel/` = `128 977 o` (**`13,9 %`**, sous le plafond **`< 15 %`**).
- **Plafond dur `<= 600` l. par module applicatif :** `67 / 67` conformes. Fichiers les plus proches du plafond : `src/renderer/universalRenderer.ts` (`595 l.`), `src/contracts/workers.ts` (`581 l.`), `src/renderer/shellModalsBridge.ts` (`575 l.`), `src/data-engine/data.worker.ts` (`560 l.`), `src/data-engine/backupZipImporter.ts` (`522 l.`), `src/data-engine/dataWorkerClient.ts` (`499 l.`), `src/renderer/workspaceViewBuilder.ts` (`490 l.`), `src/ui-kit/modalsGlobalAndDevice.ts` (`479 l.`), `src/ui-kit/modalsCarnetAndShared.ts` (`465 l.`), `src/data-engine/syncJournalWriter.ts` (`462 l.`), `src/compute/computeWorkerClient.ts` (`455 l.`), `src/data-engine/recordsRepository.ts` (`450 l.`), `src/kernel/commandBus.ts` (`443 l.`), `src/appEntry.ts` (`161 l.`).
- **Plafond dur `< 1 500` l. par fichier de test :** `25 / 25` conformes (max : `src/__tests__/architectureGuard.test.ts` à `1 361 l.`).
- **Plafonds GitHub (`< 10 Mo` / fichier) :** respectés sur 100 % du dépôt (max : `reference_historique_v1/index.html` `0,55 Mo`, `public/icon.svg` `0,53 Mo`).

### 1.2. Budget du bundle `dist/`, précache `dist/sw.js` et parité `dist_pret_a_heberger/`

| Artefact `dist/` | Taille brute | Gzip | Rôle & Conformité |
| :--- | :---: | :---: | :--- |
| `dist/index.html` | `5,03 Ko` | `2,08 Ko` | Coquille neutre (`base: './'`, zéro chemin absolu `/...`) |
| `dist/assets/index-CQpugcl4.js` | `292,37 Ko` | `84,03 Ko` | Micro-Noyau + UI-Kit + `UniversalRenderer` (`0` o IA, `0` o `sqlite3InitModule`, `0` o `papaparse`/`rrule`/`xlsx`, `0` `SharedArrayBuffer`, `0` URL externe) |
| `dist/assets/index-Bj3QOjHs.css` | `63,31 Ko` | `9,13 Ko` | CSS natif pur (`src/theme/*.css`, zéro Tailwind) |
| `dist/assets/compute.worker-gSo0HrdG.js` | `14,21 Ko` | — | `ComputeWorker` paresseux (**`0 Mo` au boot**, auto-terminaison `60 s`) |
| `dist/assets/data.worker-Ck7o8f96.js` | `400,92 Ko` | — | `DataWorker` (`SQLite-Wasm` + `opfs-sahpool` + Option `Z1` `nativeZipCodec`) |
| `dist/assets/sqlite3-opfs-async-proxy-DZfWh9lZ.js` | `32,43 Ko` | — | Proxy asynchrone OPFS SQLite |
| `dist/assets/sqlite3-1OfyVWLO.wasm` | `909,46 Ko` | `420,23 Ko` | Moteur SQLite-Wasm local |
| `dist/docs/mode-d-emploi.html` | `5,71 Ko` | — | Guide autonome hors-ligne précaché dans `dist/sw.js` |
| `dist/sw.js` | `5,69 Ko` | — | Précache complet (`16` entrées en cache actif `cami-le-carmalin-v2-v2.0.0.0-434dfd875593`), zéro `skipWaiting()` automatique dans `install` |

- **Parité `dist/` ⇄ `dist_pret_a_heberger/` :** `18 / 18` fichiers rigoureusement identiques.
- **Note budget précache :** `public/icon.svg` pèse `554 Ko` (PNG encodé en base64 encapsulé dans un `<svg>`), soit ~18 % du poids total du précache `dist/` (`3,05 Mo`) — consigné en `P2.3`.

### 1.3. Synthèse des 3 Tranches (`3.1 / 3.2 / 3.3`) et coutures bout-en-bout

| Tranche | Périmètre livré | Verdict | Coutures & écarts transversaux détectés |
| :--- | :--- | :---: | :--- |
| **Tranche 3.1** *(Stockage & Contrats)* | `src/contracts/` (`0` o runtime), `SQLite-Wasm + OPFS` (`opfs-sahpool`), DDL `v1`, `recordsRepository`, `spacesRepository`, `syncJournalWriter`, `backupZipExporter`/`Importer` double couche (`JSONL` + `CSV` + Dictionnaire), `diagnosticReport`, `opfsGuards`, `data.worker` | **Solide** | Couture `active_user_id` manquante (`P0.1`) ; `sync_journal` non purgé en `full_replace` (`P1.6`) ; `cachedDeviceId`/`hlcClock` non réinitialisés sur `restore_pre_migration_backup` (`P1.5`) ; `worker.onerror` ne rejette pas immédiatement les RPC en vol (`P1.4`). |
| **Tranche 3.2** *(Thème, `i18n` & UI-Kit)* | `src/theme/` (5 thèmes, 20 teintes, `base.css`, `print.css`, sprite SVG), `src/i18n/` (`fr.json` + `i18n.ts`), `19` primitives `src/ui-kit/` (Modales 1–4, `HeaderOptionM1`, `MainMenuDrawer`, `FirstRunScreen`, `FixedContextActionBar`, `ZoomPanelAndPinch`, 3 écrans OPFS) | **Solide** | Régression `@media print` masquant `.cami-card-trigger` (`P0.5`) ; faux IDs `pl-1`/`pp-1` en Modale 4 (`P0.2`) ; `PermanentBannerStack` monté en double (`P1.3`). |
| **Tranche 3.3** *(Micro-Noyau, `ComputeWorker`, `UniversalRenderer` & 9ᵉ Prise)* | `src/compute/` (`ComputeWorker` paresseux + `zipEngine`), `src/kernel/` (`CommandBus`, `UndoStack`, `QueryBus`, `UiActionBus`, `EntitlementGate`, `UserContext`, `ProgressBus`, `CrashGuard`, `PwaAndTabsController`), `src/renderer/` (`UniversalRenderer`, `workspaceViewBuilder`, `shellModalsBridge`), `src/appEntry.ts` | **Solide** | Import `.zip` `full_replace` sans double confirmation ni ré-hydratation (`P0.3`) ; `while (true)` non borné dans `CommandBus.queryAllRecords` (`P0.4`) ; zoom `Ctrl+0`/pincement non persisté (`P1.1`) ; défaut `hideCompletedByDefault`/`hideArchivableByDefault` à `false` (`P1.2`). |

### 1.4. Contrôle par exception — Conformité intégrale règles & décisions de l'Étape 3

Périmètre contrôlé via les Tables des matières (`REGLES_EVOLUTIONS.md §1.1`) et le Bloc Exécutif `§1` : `/REGLES_PROJET.md §1–§5`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md §1–§6`, `/regles-evolutions/REGLES_UI.md §1–§6`, `ANNEXE_1 §9–§11`, `ANNEXE_2 §4, §6, §10–§12`, `ANNEXE_3`, `Arbitrages n°22–30` et `Strategie_Reimplantation_FromScratch_Mere_Declarative.md`. **Seuls écarts constatés (tous les autres points normatifs de l'Étape 3 sont conformes) :**
- **`ANNEXE_2 §12.1` (8ᵉ Prise Jour 1 — Traçabilité `sync_journal.actor_user_id`) :** `active_user_id` jamais persisté dans `local_device_kv` ➔ **`P0.1`**.
- **`REGLES_UI.md §3.2`, `REGLES_CONCEPTION_DEV.md §3` & `ANNEXE_2 §12.8` (Double confirmation destructive & sous-case `restoreDeletedItems`) :** import `.zip` `full_replace` et restauration pré-migration OPFS sans double confirmation `ConfirmDialog` + option `restoreDeletedItems` non exposée ➔ **`P0.3`**, **`P1.5`**.
- **`REGLES_CONCEPTION_DEV.md §2 & §6` (Anti-cycle / anti-gel dur sur boucles et graphes WBS) :** `while (true)` non borné dans `CommandBus.queryAllRecords` et absence de plafond de nœuds/profondeur sur `collectSubtree`/`execPropagateWbsStep` ➔ **`P0.4`**.
- **`REGLES_UI.md §2.5` (Impression A4 sobre lisible) :** `print.css:53` masque les titres d'éléments `.cami-card-trigger` et n'exclut pas les barres de recherche / création rapide / pagination ➔ **`P0.5`**.
- **`REGLES_PROJET.md §3.8`, `Arbitrage n°22` & `REGLES_UI.md §6.2` (Masquage par défaut `Terminé` et `Archivable`) :** initialisés à `false` dans `shellModalsBridge.ts:181, 525` au lieu de `true` ➔ **`P1.2`** *(soumis à arbitrage `1A/1B`)*.
- **`REGLES_PROJET.md §3.7` (`.gitignore` natifs & clés privées) :** `ios/App/build/`, `src-tauri/target/`, `*.pem`, `*.key` absents de `.gitignore` ➔ **`P2.1`**.
- **Synchronisation documentaire de clôture (`Inventaire` Groupe 3 + clôture Étape 3) :** ➔ **`D.1`–`D.2`**.

---

## 2. Matrice des 9 Familles d'Invariants Préventifs (`REGLES_CONCEPTION_DEV.md §6`)

| # | Famille d'invariant (`§6`) | Statut | Vérifications effectuées & constats associés |
| :-: | :--- | :---: | :--- |
| **1** | **Sérialisation `structuredClone()` Workers & Pass-Through** | **OK** *(sauf `P0.2`)* | `DataWorker` & `ComputeWorker` échangent exclusivement des payloads clonables (`structuredClone`) ; Unknown-Field Pass-Through validé sur Modales 1, 3, 4 et `recordsRepository`. Anomalie de couture d'identifiant sur Modale 4 (`P0.2`). |
| **2** | **Courses asynchrones (`requestSeq`), anti-double-soumission & idempotence** | **OK** *(sauf `P1.4`)* | `requestSeq` actif sur `UniversalRenderer`, verrou `inFlight` + `idempotencyToken` actif sur création rapide et `CommandBus`. Amélioration souhaitable sur le rejet immédiat des RPC en vol lors d'un `worker.onerror` (`P1.4`). |
| **3** | **Intégrité `Action ➔ Undo ➔ Redo` (`records`, `links`, `FTS5`, `sync_journal`, WBS)** | **ATTENTION** | `Undo/Redo` plafonné (`30` / Carnet, `60` global), `space.upsert` exclu de la pile, `Ctrl+Z`/`Ctrl+Y` validés en Chromium réel sur `dist/`. Mais `sync_journal.actor_user_id` vaut toujours `null` (`P0.1`) et `full_replace` ne purge pas `sync_journal` (`P1.6`). |
| **4** | **Exactitude entière aux centimes `INTEGER` & socle dates/DST** | **OK** | `compute.worker.ts` applique `Number.isSafeInteger` + `ROLLUP_OVERFLOW` sur `sum_cents` ; `formatCurrencyCents` pur entier ; `CanonicalRecord` porte `timeMode`, `startLocal`, `startTz`, `startUtcMs` prêts pour l'Étape 4. |
| **5** | **Charge, fuites mémoire (`unmount`, `Blob URL`, `AbortSignal`) & budget `dist/`** | **ATTENTION** | `src/kernel/` = `13,9 % < 15 %`, `0` o IA au boot, `ComputeWorker` dormant à `0 Mo`, `unmount()` vérifié sur les primitives. Écarts : double `PermanentBannerStack` (`P1.3`), révocation synchrone de `Blob URL` (`P2.4`), `icon.svg` `554 Ko` (`P2.3`). |
| **6** | **Conformité production hors-ligne `dist/` & `dist/sw.js`** | **OK** | `base: './'`, `0` chemin absolu `/...`, `0` `COOP/COEP`/`SharedArrayBuffer`, `16` ressources précachées (chunks JS/CSS, `.wasm`, `docs/mode-d-emploi.html`, icônes), `skipWaiting` absent de `install`. Recette hors-ligne `offline: true` validée à 100 %. |
| **7** | **Étanchéité permissions, secrets, `vault_scope` & IA** | **OK** | Verrou double `readOnly` (DOM + `CommandBus` incluant `link.delete`), isolation `visibility: 'private'` même entre admins, `LAST_ADMIN_PROTECTED`, non-fuite `vault_scope` dans CSV/JSON/diagnostics/`target_label_snapshot`/`QueryBus` Cloud IA, rejet mécanique `AI_HUMAN_CONFIRMATION_REQUIRED`. |
| **8** | **Migrations OPFS, multi-onglets & `architectureGuard.test.ts`** | **ATTENTION** | Copie pré-migration OPFS + `PRAGMA quick_check` + bascule multi-onglets `shutdown_for_handoff` validés ; `architectureGuard.test.ts` 100 % vert (`0` XSS, `0` `.cami-*` orpheline, `0` `🗑️`/`scale()`, `{ passive: false }` `touchmove`). Écarts : restauration pré-migration (`P1.5`), `.gitignore` (`P2.1`), `@media print` (`P0.5`). |
| **9** | **Résilience anti-cycle, anti-deadlock & anti-gel transversal** | **ATTENTION** | `scripts/runTestsSafe.mjs` (`10 s / 20 s / 120 s`), `--test-timeout=15000`, `inspect.custom`, `ROLLBACK` garanti dans `opfsSahpoolDriver.ts`, garde anti-bombe `maxBytes` sur `zipEngine.ts`, garde `reloading` sur `controllerchange`. Écart : `while (true)` non borné dans `CommandBus.queryAllRecords` + plafonds WBS (`P0.4`). |

---

## 3. Recette en Navigateur Réel sur le Build de Production `dist/` (4 Configurations)

Recette exécutée sur un serveur HTTP statique local servant directement le dossier **`dist/`** (sans en-têtes `COOP/COEP`, types MIME stricts identiques à GitHub Pages) dans **Chromium headless (`playwright-cli`)** :

| Configuration | Résultat | Erreurs console / Req. externes | Preuves vérifiées en direct sur `dist/` |
| :--- | :---: | :---: | :--- |
| **1. Desktop (`1440×900`)** | **PASS** | **`0` / `0`** | Boot OPFS + SQLite-Wasm `DataWorker`, Écran d'Accueil Option 1 (mention confidentialité présente, `0` champ mot de passe, lien `./docs/mode-d-emploi.html`), création Carnet, création rapide 2 éléments, `Ctrl+Z` / `Ctrl+Y` (`2 ➔ 1 ➔ 2`), ouverture/fermeture Modales 1, 2 (diagnostic `v2.0.0.0`), 3, 4 (croix `×` sur toutes), export `.zip` fonctionnel (`cami_v2_backup_2026-12-19.zip` téléchargé). |
| **2. Mobile (`390×844`)** | **PASS** *(note `P1.3`)* | **`0` / `0`** | `scrollWidth === innerWidth` (**`390 === 390`**, `0 px` de débordement horizontal) sur First-Run, Workspace et Modales 1–4 ; en-tête Option M1 compact 2 lignes (`142 px`), tiroir `☰`, `.trash-icon-svg` conforme. Confirmation live dans le DOM de `bannerStacks: 2` (`P1.3`). |
| **3. Mode hors-ligne (`offline: true`)** | **PASS** | **`0` / `0`** | Service Worker `cami-le-carmalin-v2-v2.0.0.0-434dfd875593` actif (`activated`, **`16` entrées précachées**) ; rechargement complet avec `navigator.onLine === false` 100 % fonctionnel (données OPFS conservées, `recordsVisible: 1`) ; ouverture hors-ligne de `./docs/mode-d-emploi.html` réussie (**`HTTP 200`**, titre *« Guide de démarrage v2 — Cami le Carmalin (v2.0.0.0) »*, `4 379` caractères). |
| **4. Émulation `@media print` A4** | **ÉCHEC (`P0.5`)** | **`0` / `0`** | En-tête (`.cami-header`), bandeaux (`.cami-banner-stack`) et toasts (`.cami-toast-stack`) bien masqués (`display: none`), **MAIS** capture visuelle A4 prouvant que **tous les titres d'éléments disparaissent complètement** (`.cami-card-trigger` est un `<button>` masqué par `print.css:53`) et que les barres `.cami-workspace-filters` et `.cami-workspace-quick-create` restent affichées (`display: flex`). |

---

## 4. Anomalies Critiques & Régressions Majeures (`P0.1` à `P0.5`)

### `P0.1` — `sync_journal.actor_user_id` toujours `null` (`active_user_id` jamais persisté dans `local_device_kv`)
- **Localisation :** `src/data-engine/data.worker.ts:186` vs `src/renderer/shellModalsBridge.ts` & `src/renderer/universalRenderer.ts`.
- **Constat :** `data.worker.ts:186` résout `actorUserId` pour chaque entrée écrite dans `sync_journal` via `getDeviceKv<string | null>(driver, 'active_user_id')`. Or aucun module du dépôt n'écrit la clé `'active_user_id'` dans `local_device_kv` (`activeUserId` n'est stocké que dans le JSON `device_settings`).
- **Risque :** Rupture de la couture Tranche `3.1 ⇄ 3.3` sur la 8ᵉ Prise Jour 1 (`ANNEXE_2 §12.1`) : l'intégralité du journal `DeltaSync` enregistre `actor_user_id = null`, compromettant la traçabilité multi-utilisateurs à l'ouverture de l'Étape 4.
- **Piste corrective :** Synchroniser `setDeviceKv('active_user_id', activeUserId)` lors de l'hydratation et de tout changement de profil actif dans `universalRenderer.ts` / `shellModalsBridge.ts`, et ajouter un repli défensif dans `data.worker.ts` lisant `device_settings.activeUserId` si `'active_user_id'` est absent + test d'intégration vérifiant `sync_journal.actor_user_id`.

### `P0.2` — Affiliations orphelines en Modale 4 (`openSharedCatalogsModal`) lors d'ajouts enchaînés
- **Localisation :** `src/ui-kit/modalsCarnetAndShared.ts:411` & `:426` vs `src/renderer/shellModalsBridge.ts:406-416`.
- **Constat :** Lorsqu'une Personne morale est ajoutée dans Modale 4, `modalsCarnetAndShared.ts:411` l'insère dans le tableau local `entities` avec un identifiant factice `pl-${entities.length + 1}` (`pl-1`) au lieu du vrai `UUIDv7` persisté par `shellModalsBridge.ts:406-409` (même problème `pp-${persons.length + 1}` pour les personnes physiques). Si l'utilisateur crée ensuite une Personne physique affiliée à cette Personne morale sans fermer Modale 4, le lien `affiliation` persisté en base SQLite pointe vers `targetId = 'pl-1'` (enregistrement inexistant).
- **Risque :** Corruption silencieuse des liens d'affiliation dans la base canonique SQLite et rupture des vues relationnelles de l'Étape 4.
- **Piste corrective :** Faire retourner l'`UUIDv7` créé par `onAddLegalEntity` / `onAddPhysicalPerson` (`Promise<string | void>`) dans `shellModalsBridge.ts`, utiliser cet ID réel dans `modalsCarnetAndShared.ts` (en attendant la promesse avant mise à jour de `entities` / `persons` et `refreshAffiliationOptions()`), et couvrir le scénario par un test unitaire dédié.

### `P0.3` — Import `.zip` en mode `full_replace` sans double confirmation destructrice, sans option `restoreDeletedItems` et sans ré-hydratation des préférences
- **Localisation :** `src/renderer/shellModalsBridge.ts:487-513`.
- **Constat :** `onImportZip` appelle directement `importBackupZip(..., 'full_replace', false)` sans ouvrir `openConfirmDialog({ destructive: true, doubleConfirm: true })`, alors que ce mode exécute `DELETE FROM records / links / spaces / media_blobs`. Par ailleurs, `restoreDeletedItems` est codé en dur à `false` (sous-case manquante en mode `smart_merge`, `ANNEXE_2 §12.8`) et après restauration seul `onReloadView()` est appelé sans ré-hydrater le thème, les profils ni `activeUserId`.
- **Risque :** Perte de données irréversible sur un seul clic accidentel + incohérence visuelle/profil entre la base restaurée et l'état RAM actif.
- **Piste corrective :** Exiger une double confirmation `openConfirmDialog` avant `full_replace`, exposer la case facultative `restoreDeletedItems` en mode `smart_merge` (décochée par défaut) et déclencher une ré-hydratation complète (préférences, profils, `active_user_id`, vues) après import réussi.

### `P0.4` — Boucle `while (true)` non bornée dans `CommandBus.queryAllRecords` et absence de plafond dur WBS
- **Localisation :** `src/kernel/commandBus.ts:223` (`queryAllRecords`), `src/kernel/commandBus.ts:383` (`collectSubtree`), `src/kernel/commandBusHelpers.ts:257` (`execPropagateWbsStep`).
- **Constat :** `CommandBus.queryAllRecords` boucle avec `while (true)` sans compteur maximal de pages (`MAX_QUERY_PAGES`) ni vérification de progression monotone (`if (page.nextOffset <= offset) break;`). De même, `collectSubtree` et `execPropagateWbsStep` protègent les cycles mais sans plafond dur de nœuds/profondeur.
- **Risque :** En cas de mock défectueux ou d'anomalie de pagination `DataWorker`, gel infini du thread principal (violation de l'invariant anti-gel `REGLES_CONCEPTION_DEV.md §2 & §6`).
- **Piste corrective :** Borner `queryAllRecords` avec `MAX_QUERY_PAGES` (ex. `500`) + garde monotone `nextOffset > offset`, ajouter `MAX_SUBTREE_NODES` / `MAX_WBS_ANCESTOR_DEPTH`, et ajouter un test négatif prouvant l'arrêt déterministe sur pagination non monotone ou graphe profond.

### `P0.5` — Régression critique `@media print` A4 (prouvée visuellement sur `dist/`) : titres d'éléments masqués et champs de saisie imprimés
- **Localisation :** `src/theme/print.css:53` (`button:not(.cami-print-keep) { display: none !important; }`) et `src/ui-kit/card.ts:115-119` (`.cami-card-trigger`).
- **Constat :** Les titres de cartes interactives avec actions sont rendus dans un `<button class="cami-card-trigger">` sans `.cami-print-keep`. En impression A4, `print.css:53` masque **tous les titres d'éléments**, ne laissant sur la feuille que des cadres quasi vides contenant les badges `Activé` / `Normale`. De plus, `.cami-workspace-filters` (champ de recherche), `.cami-workspace-quick-create` (création rapide), `.cami-workspace-pagination`, `.cami-popover-backdrop` et `.cami-first-run-install` ne sont pas masqués dans `print.css`.
- **Risque :** Impression A4 totalement inutilisable (contenu métier principal effacé + contrôles d'interface imprimés).
- **Piste corrective :** Exclure `.cami-card-trigger` du masquage dans `print.css` (ou lui ajouter `.cami-print-keep` et un style plat sans bordure/padding de bouton), et ajouter `.cami-workspace-filters`, `.cami-workspace-quick-create`, `.cami-workspace-pagination`, `.cami-popover-backdrop`, `.cami-first-run-install` à la liste `display: none !important` de `src/theme/print.css`, puis re-vérifier visuellement par capture `@media print` A4 sur `dist/`.

---

## 5. Faiblesses de Robustesse, Câblage & Conformité (`P1.1` à `P1.6`)

### `P1.1` — Zoom `Ctrl+0` et pincement tactile `P1` non persistés dans `local_device_kv`
- **Localisation :** `src/appEntry.ts:109-110`.
- **Constat :** `onZoomChange` applique `applyZoomPrefs(next, doc)` en RAM mais ne sauvegarde jamais `next` dans `device_settings` (`local_device_kv`). Au rechargement, le zoom revient à `100 %` et Modale 2 affiche des valeurs désynchronisées.
- **Piste corrective :** Persister `zoomPrefs` via `dataWorkerClient.setDeviceKv('device_settings', ...)` (fusionné sans perte) et resynchroniser l'état local du shell.

### `P1.2` — Masquage par défaut `Terminé` / `Archivable` initialisé à `false` au lieu de `true` *(Arbitrage 1A/1B)*
- **Localisation :** `src/renderer/shellModalsBridge.ts:181` & `:525`.
- **Constat :** À la création d'un Carnet, `hideCompletedByDefault` et `hideArchivableByDefault` sont initialisés à `false`, alors que `REGLES_PROJET.md §3.8`, `Arbitrage n°22` et `REGLES_UI.md §6.2` actent le masquage par défaut indépendant de `Terminé` et `Archivable` (`true` par défaut).
- **Piste corrective :** Passer `hideCompletedByDefault: true` et `hideArchivableByDefault: true` par défaut (en mettant à jour les tests concernés si Option `1A` retenue) ou maintenir `false` sur la coquille nue 3.3 et activer `true` sur les templates métier Étape 4 (Option `1B`).

### `P1.3` — Double `PermanentBannerStack` monté simultanément dans le DOM et collision `--cami-banner-height`
- **Localisation :** `src/appEntry.ts:136` (via `pwaAndTabsController`) & `src/renderer/universalRenderer.ts:482`.
- **Constat :** Vérifié en direct dans Chromium (`bannerStacks: 2`). Les deux instances montent un `.cami-banner-stack` distinct (celle de `universalRenderer.ts` sans `isFormModalOpen`) et écrivent toutes deux la même variable globale `--cami-banner-height` sur `document.documentElement`, créant un risque d'écrasement mutuel (`0px`) et de bandeaux superposés.
- **Piste corrective :** Injecter une instance unique partagée de `PermanentBannerStack` (créée dans `appEntry.ts` avec `isFormModalOpen`) vers `pwaController` et `universalRenderer`.

### `P1.4` — Promesses RPC en vol laissées en attente jusqu'au timeout lors d'un `worker.onerror` fatal
- **Localisation :** `src/data-engine/dataWorkerClient.ts:139` & `src/compute/computeWorkerClient.ts:343`.
- **Constat :** En cas de crash `worker.onerror`, les listeners d'erreur sont avertis mais la map `pending` n'est pas immédiatement vidée/rejetée ; les appelants restent bloqués `15 s` à `30 s` jusqu'au watchdog.
- **Piste corrective :** Rejeter immédiatement toutes les promesses `pending` avec une erreur explicite `WORKER_CRASHED` et nettoyer leurs timers dès `worker.onerror`.

### `P1.5` — Restauration pré-migration OPFS sans réinitialisation `cachedDeviceId`/`hlcClock`, sans double confirmation ni ré-hydratation UI
- **Localisation :** `src/data-engine/data.worker.ts:502` & `src/renderer/shellModalsBridge.ts:294-305`.
- **Constat :** `restore_pre_migration_backup` recharge le fichier SQLite sauvegardé mais conserve `cachedDeviceId` et `hlcClock` en RAM ; côté UI, `onRestoreOpfsBackup` déclenche l'écrasement destructif sans `openConfirmDialog({ destructive: true, doubleConfirm: true })` et ne ré-hydrate pas les préférences.
- **Piste corrective :** Réinitialiser `cachedDeviceId = null` et réaligner `hlcClock` dans `data.worker.ts` après restauration, protéger `onRestoreOpfsBackup` par double confirmation et ré-hydrater l'interface après succès.

### `P1.6` — `sync_journal` non vidé lors d'un `import_backup_zip` en mode `full_replace`
- **Localisation :** `src/data-engine/backupZipImporter.ts:417`.
- **Constat :** Le mode `full_replace` purge `records`, `links`, `spaces`, `media_blobs`, `derived_fts` et `derived_field_values`, mais conserve les entrées non poussées de `sync_journal` d'avant le remplacement.
- **Risque :** Dès activation de `DeltaSync` (Étape 4), d'anciennes mutations locales d'avant la restauration complète seraient poussées vers le Cloud sur des identifiants supprimés/remplacés.
- **Piste corrective :** Ajouter `DELETE FROM sync_journal` dans la transaction `full_replace` de `backupZipImporter.ts` et vérifier ce comportement par test unitaire.

---

## 6. Hygiène, Compacité & Marge Modulaire (`P2.1` à `P2.5`)

- **`P2.1` — `.gitignore` incomplet (`REGLES_PROJET.md §3.7`) :** ajouter `ios/App/build/`, `src-tauri/target/`, `*.pem`, `*.key` pour prévenir tout push accidentel d'artefact natif ou de clé privée `Ed25519`.
- **`P2.2` — Marge étroite sous le plafond `600 l.` :** `universalRenderer.ts` (`595 l.`), `workers.ts` (`581 l.`) et `shellModalsBridge.ts` (`575 l.`) n'ont plus que `5` à `25` lignes de marge avant l'Étape 4 ; `appEntry.ts` est à `161 l.` (vs commentaire cible `<= 160 l.`). Extraire si les correctifs `P0`/`P1` rapprochent `shellModalsBridge.ts` ou `universalRenderer.ts` du seuil `595–600 l.`.
- **`P2.3` — Poids de `public/icon.svg` (`554 Ko`, ~18 % du précache `dist/`) *(Arbitrage 2A/2B)* :** le fichier encapsule un PNG base64 redondant avec `icon-192.png` / `icon-512.png`. Le remplacer par un vrai SVG vectoriel léger (`< 5 Ko`, dérivé de `icons.ts` `#brand-logo`) ferait économiser `~550 Ko` sur chaque précache PWA et sur le dépôt Git.
- **`P2.4` — Révocation synchrone de `Blob URL` :** dans `crashGuard.ts:196` et `shellModalsBridge.ts:450`, `URL.revokeObjectURL(url)` est appelé dans le même tick que `anchor.click()`, ce qui peut interrompre le téléchargement sous Safari/Firefox ; différer légèrement (`setTimeout(..., 1000)` avec suivi et révocation dans `dispose()`).
- **`P2.5` — Garde statique `architectureGuard.test.ts` :** ajouter un contrôle détectant tout `while (true)` non commenté/non borné dans `src/kernel/` et `src/renderer/` pour pérenniser le correctif `P0.4`.

---

## 7. Dérives Documentaires de Clôture d'Étape 3 (`D.1` à `D.2`) & Audit `/REGLE_SYSTEME_AI_STUDIO.md`

- **`D.1` — Décalage Groupe 3 dans `/regles-evolutions/Inventaire_Chronologique_Points_A_Definir_Ou_Modifier.md` (lignes 20, 61–63) :** indique encore *« Tranches 3.1 & 3.2 ✅ CLÔTURÉES & STABILISÉES, Tranche 3.3 en cadrage »* alors que la Tranche `3.3` est livrée et clôturée.
- **`D.2` — Synchronisation complète de clôture d'Étape 3 (à appliquer uniquement en Étape 5 après assainissement validé) :**
  - Passer `/regles-evolutions/Audit_Etat_Situation_Etape_3.md` à `✅ APPLIQUÉ` ;
  - Mettre à jour `/ARCHITECTURE_MAP.md` (mention Étape 3 complète clôturée + éventuel nouveau sous-module extrait), `/REPRISE_TRAVAIL.md` (`STATUT: INACTIF`, prêt pour ouverture de l'Étape 4), `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md` (§1 Bloc Exécutif), `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md`, `/regles-evolutions/Resume_Suivi_Global_Projet.md`, `/regles-evolutions/Inventaire_Chronologique_Points_A_Definir_Ou_Modifier.md` et `/regles-evolutions/ANNEXE_3_FEUILLE_DE_ROUTE_JALONS.md`.
- **Audit `/REGLE_SYSTEME_AI_STUDIO.md` (`REGLES_PROJET.md §2.0` — clôture de jalon complet) :** **`✅ CONFORME — 0 modification requise`**. La règle d'amorce rappelle déjà de manière concise les lectures obligatoires post-compaction, la primauté `/REGLES_PROJET.md §4` sur le versionnage, les disjoncteurs anti-gel (`timeout -k 3`, `runTestsSafe.mjs`, `playwright-cli close-all`, arrêt après 2 échecs) et la progression visible. Aucun nouveau fichier transversal de règles n'a été créé nécessitant un référencement supplémentaire.

---

## 8. Options d'Arbitrage, Choix Techniques & Protocole de Reprise en Chat Vierge

### 8.1. Options proposées pour l'Étape 5 (Assainissement & Clôture d'Étape 3)

- **Option A — Complète *(Recommandée)* :** `P0.1`–`P0.5` + `P1.1`–`P1.6` + `P2.1`–`P2.5` + tests unitaires `P0`/`P1` + re-recette complète `dist/` (4 modes incluant preuve visuelle `@media print` A4 corrigée) + clôture documentaire `D.1`–`D.2` *(en 2–3 micro-passes courtes avec suivi `/REPRISE_TRAVAIL.md`, `APP_VERSION` maintenue à `v2.0.0.0`)*.
- **Option B — Critique ciblée :** `P0.1`–`P0.5` + `P1.6` (`sync_journal` sur `full_replace`) + tests majeurs + re-recette `dist/` + clôture documentaire `D.1`–`D.2`.
- **Option C — À la carte :** sélection libre par identifiants (ex. `P0.1, P0.2, P0.3, P0.4, P0.5, P1.1, P1.3, P1.6, P2.1, D.1, D.2`).
- **Option D — Différé en chat vierge :** sécurisation immédiate du présent rapport par Push GitHub, puis exécution de l'Étape 5 dans un nouveau chat vierge `Neon` via le bloc prêt à copier ci-dessous.

### 8.2. Choix techniques à arbitrer explicitement

1. **Arbitrage `1` (`P1.2`) — Masquage par défaut `Terminé` et `Archivable` à la création d'un Carnet :**
   - **`1A` *(Recommandé — conforme `REGLES_PROJET.md §3.8` & `Arbitrage n°22`)* :** initialiser `hideCompletedByDefault: true` et `hideArchivableByDefault: true` dès la création d'un Carnet en Étape 3 (et mettre à jour les tests correspondants).
   - **`1B` :** conserver `false` sur la coquille générique Étape 3 et activer `true` uniquement via les templates métier de l'Étape 4.
2. **Arbitrage `2` (`P2.3`) — Poids de `public/icon.svg` (`554 Ko`, PNG base64 embarqué) :**
   - **`2A` *(Recommandé)* :** remplacer `public/icon.svg` par un SVG vectoriel pur (`< 5 Ko`) cohérent avec `#brand-logo`, réduisant le précache PWA de ~550 Ko.
   - **`2B` :** conserver `public/icon.svg` tel quel (illustration raster exacte conservée).

### 8.3. Protocole & bloc prêt à copier pour reprise en chat vierge (Étape 5)

En cas de choix **Option D** (ou après compaction), pousser d'abord ce rapport sur GitHub puis ouvrir un nouveau chat vierge **`Neon`** avec le message suivant (en remplaçant `<OPTION_RETENUE>` par votre arbitrage, ex. `Option A + 1A + 2A`) :

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT DAG : Étape 5 du Prompt 13 (Assainissement & Clôture documentaire d'Étape 3)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Exécute directement l'Étape 5 de l'audit global transversal `/regles-evolutions/Audit_Etat_Situation_Etape_3.md` selon mon arbitrage validé : **<OPTION_RETENUE>**.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/Audit_Etat_Situation_Etape_3.md`.

EXÉCUTION ATTENDUE
1. Implémenter en micro-passes chirurgicales courtes (<= 3–4 fichiers par passe, avec suivi `/REPRISE_TRAVAIL.md` si > 1 passe, respect strict du DAG et du plafond <= 600 l.) uniquement les items validés dans `<OPTION_RETENUE>` + tests unitaires `P0`/`P1`.
2. Exécuter dans l'ordre exact : `npm run lint`, `npm test`, `npm run check-version`, `npm run build` (encadrés par `timeout -k 3`).
3. Re-valider en navigateur réel Chromium sur le build `dist/` les 4 modes (Desktop `1440×900`, Mobile `390×844`, Hors-ligne `offline: true` + `./docs/mode-d-emploi.html`, `@media print` A4 avec preuve visuelle que les titres d'éléments s'impriment et que les barres de saisie sont masquées, `0` erreur console, `0` requête externe).
4. Passer `/regles-evolutions/Audit_Etat_Situation_Etape_3.md` à `✅ APPLIQUÉ`, synchroniser les documents de clôture d'Étape 3 (`D.1`–`D.2`, `/REPRISE_TRAVAIL.md` à `INACTIF`) et livrer le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub sans incrémenter `APP_VERSION`.
````
