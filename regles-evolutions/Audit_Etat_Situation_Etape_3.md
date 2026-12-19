# Audit Global Transversal & État des Lieux — Étape 3 Complète (Mère Déclarative : Tranches 3.1 + 3.2 + 3.3)

> **Date de l'audit :** `19/12/2026` · **Modèle d'exécution :** `Neon` (`Prompt 13` — Audit Global `N+2` de fin d'Étape 3) · **Version applicative :** `v2.0.0.0` *(inchangée)*
> **Statut de l'audit :** **`✅ APPLIQUÉ`** *(19/12/2026 — Exécution intégrale de l'arbitrage `Option D` [`Option A + 1A + 2A`] en 3 micro-passes `D1/3`, `D2/3` et `D3/3` par **Helium** : `P0.1`–`P0.5`, `P1.1`–`P1.6`, `P2.1`–`P2.5` et `D.1`–`D.2` appliqués et vérifiés, `APP_VERSION` maintenue à `v2.0.0.0`, Étape 3 complète officiellement clôturée & stabilisée).*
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

### 1.5. Bilan post-assainissement (`Passes D1/3 + D2/3 + D3/3` — `19/12/2026`) — `✅ APPLIQUÉ`

Tous les constats arbitrés (`Option A + 1A + 2A`) ont été appliqués et validés sur le build de production `dist/` :
- **Contrôles automatisés post-fix (ordre strict) :**
  - `npm run lint` : **PASS** (`0` erreur sur `tsconfig.json` + `tsconfig.worker.json`).
  - `npm test` : **PASS** (**`25 / 25` suites, `176 / 176` tests**, `0` échec, `30 773 ms`, incluant `architectureGuard.test.ts` `10/10` et nouveaux tests `P0`/`P1`).
  - `npm run check-version` : **PASS** (**`v2.0.0.0`** inchangée sur les `5` cibles).
  - `npm run build` : **PASS** (`1,25 s`, `48` modules transformés, parité `dist/` ⇄ `dist_pret_a_heberger/` **`18 / 18` fichiers identiques**, poids total `dist/` `2 756 954 o` / `2,63 Mio`).
  - **Métriques post-fix :** `68` fichiers TS applicatifs (`940 715 o`), `src/kernel/` = `130 350 o` (**`13,86 % < 15 %`**), **`dist/icon.svg` = `1 810 o`** (`< 5 Ko`, `-99,7 %` vs `554 Ko`), nouveau sous-module `src/renderer/shellBackupHelpers.ts` (`196 l.`), `shellModalsBridge.ts` (`540 l.`), `universalRenderer.ts` (`589 l.`), `appEntry.ts` (`175 l.`).
- **Recette Chromium réelle post-fix sur `dist/` (4 modes, `0` erreur console, `0` requête externe) :**
  - **Mode 1 — Desktop (`1440×900`) : PASS** — boot OPFS + SQLite-Wasm, First-Run `Option 1` (`0` champ mot de passe, lien `./docs/mode-d-emploi.html`), création Carnet, création rapide 2 éléments, `Ctrl+Z`/`Ctrl+Y` (`2 ➔ 1 ➔ 2`), **`bannerStacks: 1`** (`P1.3` résolu), ouverture/fermeture Modales 1–4 avec croix `×`, téléchargement `cami_v2_backup_2026-12-19.zip`.
  - **Mode 2 — Émulation `@media print` A4 (`P0.5` résolu) : PASS** — capture `.playwright-cli/e3-postfix-print-a4.png` inspectée visuellement : titres `.cami-card-trigger` (*« Alpha Element Test »*, *« Beta Element Test »*) parfaitement lisibles (`display: inline-block`, `rgb(0, 0, 0)` sur `rgb(255, 255, 255)`) ; `.cami-header`, `.cami-banner-stack`, `.cami-toast-stack`, `.cami-workspace-filters` et `.cami-workspace-quick-create` tous à `display: none` (`.cami-workspace-pagination` absent du DOM à 2 éléments et couvert par `print.css`).
  - **Mode 3 — Mobile (`390×844`) : PASS** — `scrollWidth === innerWidth` (`390 === 390`, `0 px` débordement), `bannerStacks: 1`, en-tête `142 px`, `hasTrashEmoji: false`, tiroir `☰` et Modales 1–4 sans débordement.
  - **Mode 4 — Hors-ligne simulé (`offline: true`) : PASS** — SW `cami-le-carmalin-v2-v2.0.0.0-46d41c333d56` actif (`activated`, `16` entrées précachées, contrôleur actif après reload), rechargement `navigator.onLine === false` (`recordsVisible: 2`, `bannerStacks: 1`, `0` erreur console), `./docs/mode-d-emploi.html` ouvert hors-ligne (`HTTP 200`, *« Guide de démarrage v2 — Cami le Carmalin (v2.0.0.0) »*, `4 379` car.).
- **Clôture documentaire (`D.1`–`D.2`) : PASS** — `/ARCHITECTURE_MAP.md`, `/REPRISE_TRAVAIL.md` (`INACTIF`), `Inventaire`, `Reflexion §1`, `Strategie`, `Resume_Suivi_Global_Projet.md` et `ANNEXE_3` synchronisés pour ouverture de l'**Étape 4**.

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

### 8.3. Protocole & 3 micro-prompts prêts à copier pour exécution par **Helium** (Option D · `Option A + 1A + 2A`)

**Verdict d'ingénierie sur le choix du modèle :** **Oui, `Helium` est pleinement capable d'exécuter l'intégralité de l'assainissement `Option A + 1A + 2A` sans erreur ni mauvaise interprétation**, car 100 % des causes racines sont déjà diagnostiquées à la ligne près (aucune recherche architecturale ni conception ouverte). La seule condition de fiabilité pour un modèle plus léger que `Neon` est d'**éviter un bloc monolithique de 16 items / ~15 fichiers** et de l'exécuter en **3 micro-passes courtes, séquentielles et vérifiées** (`Passe D1/3` ➔ Push GitHub ➔ `Passe D2/3` ➔ Push GitHub ➔ `Passe D3/3` ➔ Push GitHub), idéalement chacune dans un **nouveau chat vierge `Helium`**. *(Filet de sécurité `REGLES_PROJET.md §2.2` : si `Helium` rencontre un blocage persistant après 1 tentative sur une passe, il stoppe, met à jour `/REPRISE_TRAVAIL.md` et rend la main pour reprise `Neon`.)*

---

#### Passe `D1/3` — Couches `DataEngine`, `Compute` & `Kernel` (`P0.1` partiel, `P0.4`, `P1.4`, `P1.5` partiel, `P1.6`, `P2.4` partiel, `P2.5`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge — Passe D1/3 de l'Option D)
COMPARTIMENT DAG : DataEngine + Compute + Kernel + Garde-fou (aucune retouche UI/CSS dans cette passe)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Exécute UNIQUEMENT la **Passe D1/3** de l'assainissement de fin d'Étape 3 (`/regles-evolutions/Audit_Etat_Situation_Etape_3.md`, arbitrage validé : `Option A + 1A + 2A`), portant sur les couches basses (`DataWorker`, `DataWorkerClient`, `ComputeWorkerClient`, `backupZipImporter`, `CommandBus`, `crashGuard`, `architectureGuard.test.ts`) et leurs tests unitaires.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire les sections §4–§6 de `/regles-evolutions/Audit_Etat_Situation_Etape_3.md`.
▸ Lire les zones ciblées des fichiers listés ci-dessous avant toute modification (`view_file`).

MODIFICATIONS CHIRURGICALES EXACTES (PLAFOND <= 600 L. PAR MODULE, ZÉRO RACCOURCI)

1. **`P0.1` (repli défensif Worker) & `P1.5` (reset cache sur restauration OPFS) — `src/data-engine/data.worker.ts` :**
   • Autour de la ligne `186` (`resolveWriteContext`) : lire d'abord `getDeviceKv<string | null>(driver, 'active_user_id')`. Si absent ou vide, ajouter un repli défensif qui lit `getDeviceKv<Record<string, unknown> | null>(driver, 'device_settings')` et extrait `deviceSettings.activeUserId` (chaîne non vide) avant de retomber sur `null`.
   • Dans le `case 'restore_pre_migration_backup':` (autour de la ligne `502`, juste après `driver.exec('PRAGMA foreign_keys = OFF;');`) : réinitialiser `cachedDeviceId = null;` et `hlcClock = null;` (exactement comme dans `shutdown_for_handoff` lignes `512–513`) afin que la prochaine écriture relise le `device_id` restauré et réaligne l'horloge HLC.

2. **`P1.6` (purge `sync_journal` sur `full_replace`) — `src/data-engine/backupZipImporter.ts` :**
   • Dans le bloc `if (mode === 'full_replace')` (autour de la ligne `417`) qui exécute déjà `DELETE FROM records/links/spaces/media_blobs/derived_fts/derived_field_values` : ajouter `driver.exec('DELETE FROM sync_journal;');` dans la même transaction afin d'empêcher tout rejeu d'opérations locales obsolètes lors de la future `DeltaSync` Étape 4.

3. **`P1.4` (rejet immédiat des promesses RPC en vol sur `worker.onerror`) — `src/data-engine/dataWorkerClient.ts` & `src/compute/computeWorkerClient.ts` :**
   • Dans `dataWorkerClient.ts` (gestionnaire `worker.onerror` autour de la ligne `139`) et dans `computeWorkerClient.ts` (gestionnaire `worker.onerror` autour de la ligne `343`) : créer une helper locale `rejectAllPending(reason: Error)` qui parcourt toutes les entrées de la map `pending`, exécute `clearTimeout(entry.timer)` (si présent), détache éventuel `AbortSignal`, supprime les entrées et appelle `entry.reject(reason)` avec une erreur explicite portant le code `'WORKER_CRASHED'` (en conservant la notification des écouteurs d'erreur existants).

4. **`P0.4` (bornes dures anti-gel sur boucles & WBS) — `src/kernel/commandBus.ts` & `src/kernel/commandBusHelpers.ts` :**
   • Dans `commandBus.ts` :
     - Définir `const MAX_QUERY_PAGES = 500;` et `const MAX_SUBTREE_NODES = 10_000;`.
     - Dans `queryAllRecords` (autour de la ligne `223`) : remplacer `while (true)` par une boucle bornée `for (let pageIndex = 0; pageIndex < MAX_QUERY_PAGES; pageIndex += 1)` avec garde monotone obligatoire `if (page.nextOffset === null || page.nextOffset <= offset) break;` (et lever une erreur explicite si le plafond `MAX_QUERY_PAGES` est atteint alors que `page.nextOffset !== null`).
     - Dans `collectSubtree` (autour de la ligne `383`) : ajouter un garde de sécurité `if (visited.size >= MAX_SUBTREE_NODES) break;` (ou plafond dur d'itérations) en complément du `Set` anti-cycle.
   • Dans `commandBusHelpers.ts` :
     - Définir `const MAX_WBS_ANCESTOR_DEPTH = 256;`.
     - Dans `execPropagateWbsStep` (autour de la ligne `257`) : borner la remontée des ancêtres par `seen.size < MAX_WBS_ANCESTOR_DEPTH` en complément de `seen.has(currentParentId)`.

5. **`P2.4` (révocation différée sûre de `Blob URL`) — `src/kernel/crashGuard.ts` :**
   • Autour de la ligne `196` (téléchargement diagnostic JSON) : ne pas appeler `URL.revokeObjectURL(url)` dans le même tick synchrone que `anchor.click()`. Planifier la révocation via un `setTimeout(..., 1000)` stocké dans un `Set` (avec `.unref?.()` si disponible) et révoquer/annuler proprement tous les timers & `Blob URL` pendants dans `dispose()` (compatibilité anti-fuite tests).

6. **`P2.5` (garde statique anti-`while (true)`) — `src/__tests__/architectureGuard.test.ts` :**
   • Ajouter un contrôle dans `architectureGuard.test.ts` (en vérifiant que le fichier reste `< 1 500 l.`) qui interdit tout `while (true)` (avec espaces tolérés `while\s*\(\s*true\s*\)`) dans `src/kernel/*.ts` et `src/renderer/*.ts`.

7. **Tests unitaires ciblés `P0`/`P1` à ajouter :**
   • `src/__tests__/dataWorkerAndBackup.test.ts` (ou suite storage existante) :
     - Tester `P0.1` (repli `device_settings.activeUserId` et clé `active_user_id` retrouvés dans `sync_journal.actor_user_id`).
     - Tester `P1.6` (`import_backup_zip` en mode `full_replace` vide bien `sync_journal`).
     - Tester `P1.5` (`restore_pre_migration_backup` réinitialise bien le cache device/HLC).
   • `src/__tests__/dataWorkerClient.test.ts` / `computeWorker.test.ts` (ou suite kernel/compute existante) :
     - Tester `P1.4` : déclencher un `onerror` pendant une requête RPC en vol et vérifier que la promesse rejette immédiatement (sans attendre le timeout) avec `WORKER_CRASHED`.
   • `src/__tests__/commandBusAndUndo.test.ts` :
     - Tester `P0.4` : simuler une pagination non monotone (`nextOffset <= offset`) dans `queryRecords` et vérifier l'arrêt immédiat sans boucle infinie.

VÉRIFICATIONS OBLIGATOIRES DE FIN DE PASSE D1/3 (DISJONCTEURS ANTI-GEL)
1. `timeout -k 3 45s npm run lint` (`0` erreur sur `tsconfig.json` + `tsconfig.worker.json`).
2. `timeout -k 3 35s npm run test:guard`.
3. `timeout -k 3 45s npm run test:storage`.
4. `timeout -k 3 45s npm run test:kernel`.
5. Mettre à jour `/REPRISE_TRAVAIL.md` (`STATUT: EN_COURS`, `[x] Passe D1/3`, `[>] Passe D2/3`, `[ ] Passe D3/3`, `< 35` lignes) — ne PAS encore passer `Audit_Etat_Situation_Etape_3.md` à `✅ APPLIQUÉ`.
6. Si un blocage persiste après 2 tentatives distinctes sur une même erreur, STOPPER immédiatement et rendre la main avec diagnostic précis (sans boucle de rustines).
7. Livrer le compte-rendu normé (`/REGLES_PROJET.md §4`, `Version : v2.0.0.0 (inchangée)`) + message de commit GitHub prêt à copier (`fix: passe D1/3 assainissement data-engine, compute et kernel (Audit Etape 3)`).
````

---

#### Passe `D2/3` — Couches `Theme/Print`, `UI-Kit`, `Renderer`, `appEntry.ts` & `Assets/Hygiène` (`P0.1` UI, `P0.2`, `P0.3`, `P0.5`, `P1.1`, `P1.2/1A`, `P1.3`, `P1.5` UI, `P2.1`, `P2.2`, `P2.3/2A`, `P2.4` UI)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge — Passe D2/3 de l'Option D)
COMPARTIMENT DAG : Theme/Print + i18n + UI-Kit + Renderer + appEntry + Assets/Config
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Exécute UNIQUEMENT la **Passe D2/3** de l'assainissement de fin d'Étape 3 (`/regles-evolutions/Audit_Etat_Situation_Etape_3.md`, arbitrage validé : `Option A + 1A + 2A`), portant sur l'impression A4, Modale 4, sauvegarde/restauration ZIP & OPFS, `PermanentBannerStack` unique, persistance zoom, défaut `1A` (`hideCompletedByDefault`/`hideArchivableByDefault`), `public/icon.svg` (`2A`) et `.gitignore`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire les sections §4–§6 de `/regles-evolutions/Audit_Etat_Situation_Etape_3.md`.
▸ Lire les fichiers ciblés ci-dessous (`view_file`) avant toute édition.

CONTRAINTES CRITIQUES À RESPECTER IMPÉRATIVEMENT
• **Plafond `<= 600 l.` (`P2.2`) :** `universalRenderer.ts` est à `595 l.` et `shellModalsBridge.ts` à `575 l.`. Pour garder une marge confortable (`<= 520 l.`), **extraire impérativement** la modale Sauvegarde/Restauration `.zip`, le téléchargement `Blob URL` différé (`P2.4`) et la confirmation de restauration pré-migration OPFS (`P1.5`) dans un nouveau sous-module dédié **`src/renderer/shellBackupHelpers.ts`** (`<= 220 l.`).
• **Zéro classe `.cami-*` orpheline et zéro texte UI français en dur hors `t()` :** toute nouvelle clé `t('...')` doit être ajoutée dans `src/i18n/fr.json` (et utilisée dans le code) ; aucune classe CSS `.cami-*` ajoutée sans règle correspondante dans `src/theme/*.css` (vérifié par `architectureGuard.test.ts`).

MODIFICATIONS CHIRURGICALES EXACTES

1. **`P0.5` (impression A4 lisible) — `src/theme/print.css` :**
   • Ligne `53` : remplacer `button:not(.cami-print-keep)` par `button:not(.cami-print-keep):not(.cami-card-trigger)` afin que les titres d'éléments (`.cami-card-trigger` créés dans `src/ui-kit/card.ts:117`) restent parfaitement visibles en impression A4 !
   • Ajouter une règle dédiée dans `@media print` pour `.cami-card-trigger` : `display: inline !important; border: none !important; padding: 0 !important; margin: 0 !important; text-align: left !important; font: inherit !important; color: #000000 !important;`.
   • Ajouter les sélecteurs suivants au bloc `display: none !important;` de `src/theme/print.css` (lignes `39–55`) :
     `.cami-workspace-filters`, `.cami-workspace-quick-create`, `.cami-workspace-pagination`, `.cami-popover-backdrop`, `.cami-first-run-install`.

2. **`P0.2` (vrais `UUIDv7` sur créations Modale 4) — `src/ui-kit/modalsCarnetAndShared.ts` & `src/renderer/shellModalsBridge.ts` :**
   • Dans `modalsCarnetAndShared.ts` :
     - Faire évoluer les types de callbacks (`lines 65–66`) :
       `readonly onAddPhysicalPerson?: (facet: PhysicalPersonFacet, affiliatedEntityIds: string[]) => void | string | Promise<void | string>;`
       `readonly onAddLegalEntity?: (facet: LegalEntityFacet) => void | string | Promise<void | string>;`
     - Lors de l'ajout d'une Personne morale (autour de la ligne `411`) : `await options.onAddLegalEntity?.(facet)` ; si une chaîne non vide (le vrai `UUIDv7`) est retournée, l'utiliser comme `id` dans `entities.push({ id: persistedId, facet })` (repli `pl-${entities.length + 1}` uniquement si le callback retourne `undefined` dans un test unitaire isolé), puis rafraîchir le rendu & la liste des options d'affiliation (`refreshAffiliationOptions()`).
     - Appliquer exactement la même mécanique pour `onAddPhysicalPerson` (autour de la ligne `376`, `const returnedId = await options.onAddPhysicalPerson?.(facet, affiliatedIds); const id = typeof returnedId === 'string' && returnedId ? returnedId : ...`). Protéger contre les double-clics pendant l'`await` (désactiver le bouton le temps de la promesse).
   • Dans `shellModalsBridge.ts` (`lines 397–416`) : faire retourner `rec.id` (`Promise<string>`) par `onAddPhysicalPerson` et `onAddLegalEntity`.

3. **`P0.3` + `P1.5` (UI) + `P2.2` + `P2.4` (UI) — Nouveau sous-module `src/renderer/shellBackupHelpers.ts` + `src/renderer/shellModalsBridge.ts` + `src/i18n/fr.json` :**
   • Créer `src/renderer/shellBackupHelpers.ts` (`<= 220 l.`) contenant :
     - `triggerDeferredBlobDownload(doc, blob, filename, pendingCleanups)`: télécharge un `Blob` via `<a>` et diffère `URL.revokeObjectURL(url)` via `setTimeout(..., 1000)` enregistré dans `pendingCleanups` (révoqué proprement dans `dispose()`).
     - `confirmAndRestoreOpfsBackup(...)` (`P1.5`) : demande une double confirmation destructrice via `openConfirmDialog({ destructive: true, doubleConfirm: true, ... })` (avec nouvelles clés `i18n` dans `src/i18n/fr.json`), exécute `dataPort.restorePreMigrationBackup()`, affiche un toast de succès et appelle `onAfterRestore()` (qui déclenche la ré-hydratation complète préférences/profils/vues !).
     - `openBackupZipModal(...)` (`P0.3`) :
       • Mode `smart_merge` vs `full_replace` ;
       • Ajouter une case à cocher (`createField({ control: 'checkbox', ... })`) **« Restaurer aussi les éléments supprimés depuis cette sauvegarde »** (`restoreDeletedItems`, décochée par défaut `false`), visible/active uniquement lorsque le mode est `smart_merge` (masquée ou désactivée en `full_replace`), avec sa clé `i18n` dédiée dans `src/i18n/fr.json` ;
       • Si le mode choisi est `full_replace`, ouvrir **obligatoirement** `openConfirmDialog({ destructive: true, doubleConfirm: true, ... })` (avec clés `i18n` dédiées) AVANT d'appeler `importBackupZip(bytes, 'full_replace', false)` — si l'utilisateur annule, ne rien importer ;
       • Après tout import `.zip` réussi (`smart_merge` ou `full_replace`), appeler `onAfterRestore()` pour ré-hydrater intégralement thème, densité, zoom, profils, `active_user_id` et vues.
   • Brancher `shellBackupHelpers.ts` depuis `shellModalsBridge.ts` (réduisant `shellModalsBridge.ts` sous `500 l.`).

4. **`P0.1` (sync `active_user_id` dans `local_device_kv`) & `P1.2` (Arbitrage `1A`) — `src/renderer/shellModalsBridge.ts` & `src/renderer/universalRenderer.ts` :**
   • `P0.1` : à chaque sauvegarde de `device_settings` contenant `activeUserId` (dans `shellModalsBridge.ts`) ET lors de l'hydratation initiale dans `universalRenderer.ts` (`hydrateInitialPreferences`), synchroniser `dataPort.setDeviceKv('active_user_id', activeUserId ?? null)`.
   • `P1.2` (**Arbitrage `1A` validé**) : dans `shellModalsBridge.ts` lignes `181` et `525`, passer les valeurs par défaut à `hideCompletedByDefault: true` et `hideArchivableByDefault: true`. Vérifier si un test existant dans `universalRenderer.test.ts` ou `appShell.test.ts` supposait `false` par défaut à la création d'un Carnet et l'ajuster proprement si nécessaire (sans affaiblir le test).

5. **`P1.3` (instance unique `PermanentBannerStack`) & `P1.1` (persistance zoom `Ctrl+0`/pincement) — `src/kernel/pwaAndTabsController.ts`, `src/renderer/universalRenderer.ts`, `src/appEntry.ts` :**
   • `P1.3` :
     - Dans `pwaAndTabsController.ts` : exposer `readonly banners: PermanentBannerStackController;` sur le contrôleur retourné (ou accepter un `banners?: PermanentBannerStackController` injecté) afin qu'il n'y ait **qu'une seule** instance `.cami-banner-stack` montée dans le DOM (celle équipée de `isFormModalOpen`).
     - Dans `universalRenderer.ts` : accepter `readonly banners?: PermanentBannerStackController;` dans les options ; si fourni, l'utiliser au lieu d'en créer une 2ᵉ à la ligne `482` (et ne pas la démonter si elle appartient au parent) ; si non fourni (tests isolés de `universalRenderer`), créer l'instance locale de repli avec `isFormModalOpen`.
     - Dans `appEntry.ts` : passer l'instance unique `banners` de `pwaController` à `createUniversalRenderer(...)` (et garder `appEntry.ts <= 160 l.` si possible, sinon mettre à jour le commentaire d'en-tête pour `<= 180 l.`). Vérifier que `document.querySelectorAll('.cami-banner-stack').length === 1` au runtime !
   • `P1.1` :
     - Dans `appEntry.ts` (`lines 109–110`) : lors de `Ctrl+0` (`attachZoomKeyboardShortcut`) et du pincement tactile `P1` (`attachDataPinchZoom`), après `applyZoomPrefs(next, doc)`, persister `next` dans `local_device_kv` (`device_settings`) via un helper asynchrone (fusionné avec le `device_settings` courant sans écraser les autres champs) + notifier/mettre à jour les réglages en mémoire du renderer pour que Modale 2 reste synchronisée.

6. **`P2.1` (`.gitignore`) & `P2.3` (Arbitrage `2A` — `public/icon.svg` `< 5 Ko`) :**
   • Dans `/.gitignore` : ajouter `ios/App/build/`, `src-tauri/target/`, `*.pem`, `*.key`.
   • Dans `/public/icon.svg` (**Arbitrage `2A` validé**) : remplacer le SVG de `554 Ko` contenant un PNG base64 par un SVG vectoriel pur (`< 5 Ko`, `viewBox="0 0 64 64"` ou `0 0 512 512`) reprenant fidèlement les tracés vectoriels du logo `#brand-logo` de `src/theme/icons.ts` (fond arrondi bleu nuit `#0f172a` + tracés vectoriels propres du carnet/caméléon Cami). Vérifier `wc -c public/icon.svg < 5120`.

7. **Tests unitaires ciblés `P0`/`P1` à ajouter :**
   • `src/__tests__/scopeModals.test.ts` : tester `P0.2` (création Personne morale retournant un `UUIDv7` ➔ création Personne physique affiliée dans la même session Modale 4 ➔ `affiliatedEntityIds` contient le vrai `UUIDv7`, jamais `'pl-1'`).
   • `src/__tests__/universalRenderer.test.ts` & `src/__tests__/appShell.test.ts` :
     - Tester `P0.3` (annulation double confirmation `full_replace` n'appelle PAS `importBackupZip` ; confirmation complète appelle `importBackupZip` puis ré-hydrate ; case `restoreDeletedItems` transmise en `smart_merge`).
     - Tester `P1.1` (changement de zoom via raccourci/pincement persiste dans `device_settings`).
     - Tester `P1.2` (`1A` : nouveau Carnet créé avec `hideCompletedByDefault: true` et `hideArchivableByDefault: true`).
     - Tester `P1.3` (`document.querySelectorAll('.cami-banner-stack').length === 1` au montage complet `appEntry`).

VÉRIFICATIONS OBLIGATOIRES DE FIN DE PASSE D2/3 (DISJONCTEURS ANTI-GEL)
1. `timeout -k 3 45s npm run lint` (`0` erreur).
2. `timeout -k 3 35s npm run test:guard` (vérifie `<= 600 l.`, zéro `.cami-*` orpheline, zéro clé `t()` manquante, zéro `while (true)`).
3. `timeout -k 3 45s npm run test:ui` (ou en 2 sous-lots courts si besoin).
4. `timeout -k 3 45s npm run test:bundle`.
5. Mettre à jour `/REPRISE_TRAVAIL.md` (`STATUT: EN_COURS`, `[x] Passe D1/3`, `[x] Passe D2/3`, `[>] Passe D3/3`, `< 35` lignes).
6. Si un blocage persiste après 2 tentatives distinctes sur une même erreur, STOPPER et rendre la main avec diagnostic précis.
7. Livrer le compte-rendu normé (`/REGLES_PROJET.md §4`, `Version : v2.0.0.0 (inchangée)`) + message de commit GitHub prêt à copier (`fix: passe D2/3 print A4, modale 4, import zip, banner unique, zoom, defauts 1A et icon.svg 2A`).
````

---

#### Passe `D3/3` — Validation Complète, Recette Navigateur Réelle `dist/` (4 Modes) & Clôture Documentaire d'Étape 3 (`D.1`–`D.2`)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge — Passe D3/3 Finale de l'Option D)
COMPARTIMENT DAG : Tests globaux + Build dist/ + Recette Chromium 4 modes + Clôture documentaire Étape 3
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Exécute la **Passe D3/3 finale** de l'assainissement de fin d'Étape 3 : exécuter la chaîne complète de validation, re-valider en navigateur réel Chromium sur le vrai build `dist/` les 4 configurations obligatoires (avec preuve visuelle que `@media print` A4 affiche désormais les titres d'éléments et masque les champs de saisie), puis clôturer officiellement la documentation de l'Étape 3 (`D.1`–`D.2`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/Audit_Etat_Situation_Etape_3.md`.
▸ Lire les sections à synchroniser dans `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md` (§1), `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md`, `/regles-evolutions/Resume_Suivi_Global_Projet.md`, `/regles-evolutions/Inventaire_Chronologique_Points_A_Definir_Ou_Modifier.md` et `/regles-evolutions/ANNEXE_3_FEUILLE_DE_ROUTE_JALONS.md`.

ÉTAPES STRICTES À EXÉCUTER DANS L'ORDRE

1. **Contrôles automatisés complets (ordre strict, encadrés `timeout -k 3`) :**
   • `timeout -k 3 45s npm run lint` (`0` erreur).
   • `timeout -k 3 130s npm test` (toutes les suites + `architectureGuard.test.ts` 100 % vertes).
   • `timeout -k 3 25s npm run check-version` (`v2.0.0.0` inchangée).
   • `timeout -k 3 60s npm run build` (vérifier parité `dist/` ⇄ `dist_pret_a_heberger/` et poids `dist/icon.svg < 5 Ko`).

2. **Recette en navigateur réel Chromium (`playwright-cli`) sur le build de production `dist/` (4 modes, `0` erreur console, `0` requête externe) :**
   • Servir `dist/` via un serveur HTTP statique local éphémère (`127.0.0.1:4173`, sans `COOP/COEP`, avec `trap "playwright-cli close-all >/dev/null 2>&1 || true; kill $SRV_PID 2>/dev/null || true" EXIT`, encadré par `timeout -k 3 45s`).
   • **Mode 1 — Desktop (`1440×900`) :** boot OPFS + SQLite-Wasm, First-Run Option 1, création Carnet, création rapide 2 éléments, `Ctrl+Z` / `Ctrl+Y`, vérification `document.querySelectorAll('.cami-banner-stack').length === 1` (`P1.3`), ouverture/fermeture Modales 1–4, export `.zip`.
   • **Mode 2 — Émulation `@media print` A4 (preuve visuelle `P0.5`) :** capturer `.playwright-cli/e3-postfix-print-a4.png` et inspecter visuellement (`view_file`) + vérifier en DOM que :
     - `.cami-card-trigger` a `getComputedStyle(el).display !== 'none'` et que les titres des éléments sont lisibles en noir sur blanc ;
     - `.cami-header`, `.cami-banner-stack`, `.cami-toast-stack`, `.cami-workspace-filters`, `.cami-workspace-quick-create` ont tous `display === 'none'`.
   • **Mode 3 — Mobile (`390×844`) :** `scrollWidth === innerWidth` (`0 px` débordement horizontal), `bannerStacks === 1`, tiroir `☰`, Modales 1–4.
   • **Mode 4 — Mode hors-ligne simulé (`offline: true`) :** attendre `navigator.serviceWorker.ready`, recharger 1 fois en ligne pour contrôleur SW actif, passer `setOffline(true)`, recharger l'application (vérifier `recordsVisible >= 1`, `0` erreur console) et ouvrir `./docs/mode-d-emploi.html` hors-ligne (`HTTP 200`, titre v2.0.0.0).
   • Si la recette révèle un écart de code mineur, appliquer un correctif chirurgical ciblé puis re-exécuter `lint` + `test` + `build` + contrôle navigateur (max 2 tentatives, sinon STOP et diagnostic).

3. **Clôture documentaire officielle de l'Étape 3 (`D.1`–`D.2`) — zéro modification de règles (`REGLES_PROJET.md §2.0`) :**
   • Passer `/regles-evolutions/Audit_Etat_Situation_Etape_3.md` au statut **`✅ APPLIQUÉ`** (avec résumé chiffré des contrôles post-fix : `lint`, nb suites/tests verts, `check-version`, `build`, poids `icon.svg`, preuve visuelle `@media print` A4 + 4 modes `dist/`).
   • Mettre à jour `/ARCHITECTURE_MAP.md` (`35–180 l.`) : ajouter `src/renderer/shellBackupHelpers.ts` et acter l'**Étape 3 complète `✅ CLÔTURÉE & STABILISÉE`**.
   • Mettre à jour `/regles-evolutions/Inventaire_Chronologique_Points_A_Definir_Ou_Modifier.md` (`D.1` : Groupe 3 — Tranches `3.1`, `3.2` et `3.3` + Audit Global `N+2` `✅ CLÔTURÉS & STABILISÉS`, Étape 3 complète clôturée).
   • Mettre à jour en cohérence (`/REGLES_EVOLUTIONS.md §3.2`) :
     - `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md` (§1 Bloc Exécutif `< 90 l.`, total avant `§2 < 120 l.`),
     - `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md` (Étape 3 complète clôturée, ouverture prête pour Étape 4),
     - `/regles-evolutions/Resume_Suivi_Global_Projet.md` (format en 10 phases numérotées + préfixe `FAIT :`),
     - `/regles-evolutions/ANNEXE_3_FEUILLE_DE_ROUTE_JALONS.md` (jalon Étape 3 marqué clôturé).
   • Remettre `/REPRISE_TRAVAIL.md` (`< 35 l.`) à **`STATUT: INACTIF`** en actant la clôture complète de l'**Étape 3** et en annonçant l'ouverture de l'**Étape 4** (`Carnet #1`, `DeltaSync`, Migration v1).

4. **Garde-fou final & Compte-rendu :**
   • Exécuter `timeout -k 3 35s npm run test:guard` (vérifie tous les plafonds documentaires : `ARCHITECTURE_MAP`, `REPRISE_TRAVAIL`, `Reflexion §1`, Tables des matières).
   • Livrer le compte-rendu normé (`/REGLES_PROJET.md §4`, `Version : v2.0.0.0 (inchangée)`) + rappel GitHub et message de commit prêt à copier (`docs: cloture officielle de l'etape 3 apres assainissement et recette dist 4 modes`).
````

