# Audit Complet & État des Lieux — Tranche 3.3 (9ᵉ Prise Jour 1 « Parler à Cami », 5 RPC `DataWorker` + Option `Z1`, `ComputeWorker` Paresseux, Micro-Noyau, Écran d'Accueil Option 1, `UniversalRenderer` & `appEntry.ts`)

> **Date de l'audit :** `19/12/2026` · **Modèle d'exécution :** `Neon` (`Prompt 12` — Audit `N+1`) · **Version applicative :** `v2.0.0.0` *(inchangée)*
> **Statut de l'audit :** **`✅ APPLIQUÉ`** *(19/12/2026 — Étape 5 exécutée selon l'arbitrage `Option A + 1A + 2A + 3A` + durcissement anti-gel `scripts/runTestsSafe.mjs` `10 s / 20 s` : `npm run lint` `0` erreur, `25/25` suites / `169/169` tests verts, `npm run check-version` `v2.0.0.0` inchangée, `npm run build` PWA OK, recette Chromium réelle desktop `1440×900` + mobile `390×844` `0` erreur console validée sur `P0.1`, `P0.2`, `P0.6`, `P1.2`, `P2.6`, dérives `D.1`–`D.4` resynchronisées et `/REPRISE_TRAVAIL.md` remis à `INACTIF`)*.
> **Périmètre audité :** Prompts `1` à `11` (`Lots 3.3.1` à `3.3.11`) — `src/contracts/{aiPilot,commands,entitlements,plugins,workers,index}.ts`, `src/data-engine/{data.worker,dataWorkerClient,backupZipExporter}.ts`, `src/compute/{compute.worker,computeWorkerClient}.ts`, `src/kernel/{progressBus,entitlementGate,userContext,undoStack,commandBus,queryAndUiBus,crashGuard,pwaAndTabsController}.ts`, `src/renderer/{universalRenderer,shellModalsBridge}.ts`, `src/ui-kit/{modalsGlobalAndDevice,firstRunScreen,actionBar}.ts`, `src/theme/base.css`, `src/i18n/fr.json`, `src/appEntry.ts`, `package.json`, et les `11` suites de tests Tranche 3.3.

---

## Table des matières

- **1. Verdict Exécutif, Contrôles Automatisés, Conformité & Recette Navigateur** — *Portée : résultats des 4 commandes officielles (`lint`, `test`, `check-version`, `build`), volumétrie et anti-gel, invariants `REGLES_CONCEPTION_DEV.md §6`, contrôle par exception des règles & décisions documentaires, bilan Prompt `1..11` et recette Chromium réelle (desktop `1440×900` + mobile `390×844`)*
  - 1.1. Résultats des contrôles automatisés, anti-gel/timeouts et métriques de volumétrie
  - 1.2. Conformité aux invariants transverses (`§3` & `REGLES_CONCEPTION_DEV.md §6`)
  - 1.3. Contrôle par exception — Conformité aux règles normatives & décisions documentaires
  - 1.4. Bilan détaillé par prompt (`Prompts 1 à 11`)
  - 1.5. Recette en navigateur réel (Chromium `1440×900` & `390×844`)
- **2. Anomalies Critiques, Sécurité & Bogues Fonctionnels (`P0.1` à `P0.6`)** — *Portée : défauts majeurs prouvés en navigateur réel ou sur les invariants de sécurité/droits (perte de focus recherche + double re-rendu, `Ctrl+Z` supprimant le Carnet, contournement `readOnly` sur `link.delete`, lacune `vault_scope` Cloud IA sur `getSpace`/`queryLinks`, blocage des templates gratuits en `downgraded_readonly`, et `FixedContextActionBar` mal positionnée / boutons muets)*
- **3. Faiblesses, Robustesse, Pass-Through & Tests Manquants (`P1.1` à `P1.10`)** — *Portée : violation « Unknown-Field Pass-Through » Modales 1 & 4, `syncTransportType` figé à `'none'`, rejets non gérés OPFS/ZIP, double-soumission création rapide, Mode Dev non persisté & `activeUserId` ignoré, redémarrage `ComputeWorker` non câblé, filtre `carnetIds` ignoré, `ownerUserId: null` en multi-utilisateurs, propagation clic/ARIA carte & état vide `Terminé`, et tests négatifs*
- **4. Hygiène, Finitions & Marge Modulaire (`P2.1` à `P2.6`)** — *Portée : progression ZIP indéterminée, signature `DataWorkerClient.init`, isolation abonnés `UiActionBus`, fuite mineure `activeModals`, prévisualisation thème/`icsOwnCalendarTarget` pré-rempli, et marge serrée sous le plafond `<= 600` l.*
- **5. Dérives Documentaires à Resynchroniser (`D.1` à `D.4`)** — *Portée : décalages d'état dans `/REPRISE_TRAVAIL.md`, `Reflexion_Generalisation_Agendas_Universels.md`, `Strategie_Reimplantation_FromScratch_Mere_Declarative.md` et `Resume_Suivi_Global_Projet.md` + contrôle `/REGLES_PROJET.md §2.0`*
- **6. Options d'Arbitrage, Choix Techniques & Protocole de Reprise en Chat Vierge** — *Portée : options `A / B / C / D`, 3 arbitrages techniques et bloc de message prêt à copier pour exécution directe après validation*

---

## 1. Verdict Exécutif, Contrôles Automatisés, Conformité & Recette Navigateur

**Verdict global : Socle technique et architectural remarquablement propre (`npm run lint`, `165/165` tests, `check-version` `v2.0.0.0`, `npm run build` PWA et `0` erreur console en Chromium réel), MAIS l'audit approfondi et la recette navigateur réelle révèlent `6` défauts critiques (`P0.1`–`P0.6`) et `10` faiblesses de robustesse/câblage (`P1.1`–`P1.10`) qu'il faut impérativement assainir avant le `Prompt N+2` (Audit Global Étape 3) et l'ouverture de l'Étape 4.**
La séparation DAG à 6 compartiments, le `0` octet runtime dans `src/contracts/`, le `0` octet IA au boot, le `ComputeWorker` dormant (`0 Mo` au démarrage), l'Option `Z1` (`nativeZipCodec` actif par défaut dans `DataWorker`), l'absence totale de classe `.cami-*` orpheline, de clé `t()` manquante et d'erreur console en Chromium sont intégralement validés. En revanche, l'inspection croisée des coutures (`CommandBus` ⇄ `QueryBus` ⇄ `UniversalRenderer` ⇄ `shellModalsBridge` ⇄ `appEntry.ts`) et le test live en Chromium ont mis en évidence des bogues bloquants invisibles aux tests unitaires isolés (recherche inutilisable car le champ perd le focus à la 1ʳᵉ lettre tapée, `Ctrl+Z` pouvant supprimer le Carnet actif, faille `readOnly` sur `link.delete`, fuite `vault_scope` sur `getSpace`/`queryLinks`, verrouillage à tort des templates gratuits en rétrogradation, et barre d'action contextuelle mal placée avec 5 boutons muets).

### 1.1. Résultats des contrôles automatisés, anti-gel/timeouts et métriques de volumétrie

| Contrôle (ordre strict) | Commande | Statut | Détail mesuré |
| :--- | :--- | :---: | :--- |
| **1. Typage strict + Worker** | `npm run lint` | **PASS** | `0` erreur (`tsc --noEmit -p tsconfig.json` + `tsconfig.worker.json`) |
| **2. Suite complète & Garde-fou** | `npm test` | **PASS** | **`165 / 165`** tests passants (`0` échec, `6 752 ms`, `25` suites dont `architectureGuard.test.ts` `41` contrôles) |
| **3. Cohérence version** | `npm run check-version` | **PASS** | **`v2.0.0.0`** cohérente sur les `6` cibles (`appEntry`, `package.json`, `metadata.json`, `manifest`, `index.html`, `recordMappers`) |
| **4. Build PWA hors-ligne** | `npm run build` | **PASS** | `dist/index.html` `5,03 Ko` · `index.css` `62,80 Ko` · `index.js` `282,19 Ko` · `data.worker` `400,21 Ko` · `compute.worker` `14,25 Ko` · `sqlite3.wasm` `909,46 Ko` · `sqlite3-opfs-async-proxy.js` `32,44 Ko` · `dist/sw.js` (`SW_PRECACHE_MANIFEST` complet + `./docs/mode-d-emploi.html`) |

- **Anti-gel, anti-réentrance & timeouts (`REGLES_EVOLUTIONS.md §2.10.1`) :** tous les scripts `test*` de `package.json` (`test`, `test:guard`, `test:domain`, `test:storage`, `test:kernel`, `test:ui`, `test:bundle`) portent `--test-timeout=15000` ; `domTestHarness.ts` intègre `inspect.custom`, gardes `Proxy` et purge complète `cleanup()` ; zéro `assert.*Equal` sur objets DOM/circulaires ; garde anti-boucle `controllerchange` (`reloading`) présent dans `pwaAndTabsController.ts`.
- **Volumétrie des modules applicatifs Tranche 3.3 :** tous conformes au plafond dur `<= 600` l. — les plus proches du plafond sont `src/kernel/commandBus.ts` (**`591` l.**), `src/renderer/universalRenderer.ts` (**`591` l.**), `src/contracts/workers.ts` (**`581` l.**), `src/data-engine/data.worker.ts` (**`559` l.**), `src/renderer/shellModalsBridge.ts` (**`522` l.**), `src/data-engine/dataWorkerClient.ts` (**`491` l.**), `src/ui-kit/modalsGlobalAndDevice.ts` (**`478` l.**), `src/compute/computeWorkerClient.ts` (**`455` l.**) et `src/appEntry.ts` (**`161` l.**, +1 l. vs cible souple `<= 160` l. du Prompt 11).
- **Volumétrie des tests :** tous `< 1 500` l. (max : `architectureGuard.test.ts` `1 307` l., `commandBusAndUndo.test.ts` `817` l., `scopeModals.test.ts` `736` l.).

### 1.2. Conformité aux invariants transverses (`§3` & `REGLES_CONCEPTION_DEV.md §6`)

- **DAG, Contrats `0` o & Boot léger :** `0` octet runtime dans `src/contracts/` ; aucun import de `views`/`briques`/`templates` dans `kernel`/`renderer` ; `0` octet IA, `0` `sqlite3InitModule`/`xlsx`/`papaparse`/`rrule` dans `dist/assets/index-*.js` (les seules occurrences du texte `xlsx` dans le bundle sont les libellés d'option de liste déroulante `modal3.spreadsheet_xlsx`) ; `ComputeWorker` strictement dormant à `0 Mo` au démarrage (`idleTimeoutMs = 60 000 ms`, `watchdogTimeoutMs = 30 000 ms`).
- **Option `Z1` (`nativeZipCodec`) :** actif par défaut dans `src/data-engine/data.worker.ts` (`export_backup_zip` et `import_backup_zip` utilisent `nativeZipCodec` sur `src/compute/zipEngine.ts` sans nécessiter le `ComputeWorker`).
- **Sécurité :** `0` `eval()` / `new Function()`, `0` `window.alert`/`confirm`/`open`, `0` clé API en clair ; seul `innerHTML` contrôlé sur sprite SVG statique (`src/theme/icons.ts`, whitelisté) ; rejet mécanique `AI_HUMAN_CONFIRMATION_REQUIRED` vérifié sur `actorKind: 'ai'` pour les opérations Niveau 2 (`commandBus.ts`) ; ring buffer `<= 20` entrées strictement anonymisées dans `crashGuard.ts` (emails/chemins/messages bruts purgés) ; `LAST_ADMIN_PROTECTED` appliqué sur rétrogradation et suppression (`commandBus.ts` + `userContext.ts`). **Écarts sécurité détectés :** `P0.3` (`link.delete` sans contrôle `readOnly`) et `P0.4` (`QueryBus.getSpace`/`queryLinks` sans filtrage `vault_scope` Cloud IA).
- **UI / CSS / `i18n` / Vocabulaire :** `0` classe `.cami-*` orpheline ; `0` clé `t()` manquante et `0` écart de placeholder `{{var}}` ; `0` emoji `🗑️` (`.trash-icon-svg` exclusif) ; `scale()` strictement cantonné à `#brand-logo:hover` (plus `scaleX()` sur la barre de progression GPU) ; `{ passive: false }` vérifié sur `touchmove` (`zoomPanelAndPinch.ts`) ; vocabulaire générique respecté (`élément / sous-élément`, `Carnet`, `Calendriers`, `0` *tâche* / *Santé*) ; libellé `.ics` exact + mention confidentialité locale vérifiés en First-Run Option 1 et Modale 1 ; zéro champ mot de passe au 1ᵉʳ lancement.
- **OPFS, multi-onglets & `Undo/Redo` :** 3 écrans OPFS sans repli RAM volatil ; `shutdown_for_handoff` via `BroadcastChannel` câblé dans `pwaAndTabsController.ts` ; `Undo/Redo` plafonné à `30` actions par Carnet et `60` actions totales avec `structuredClone()`. **Écarts détectés :** `P0.2` (`space.upsert` Carnet dans la pile `Undo`), `P0.5` (`downgraded_readonly` sur templates gratuits), `P1.1` (Pass-Through Modales 1 & 4), `P1.4` (anti-double-soumission création rapide).

### 1.3. Contrôle par exception — Conformité aux règles normatives & décisions documentaires

Périmètre contrôlé via les Tables des matières (`REGLES_EVOLUTIONS.md §1.1`) : `REGLES_PROJET.md`, `REGLES_EVOLUTIONS.md`, `REGLES_CONCEPTION_DEV.md §2–§6`, `REGLES_UI.md §5.2–§5.4, §6.2`, `ANNEXE_1 §9–§11`, `ANNEXE_2 §10, §11, §12.2, §12.4, §12.7, §12.8`, `Arbitrage n°29`, `Arbitrage n°30`, `Strategie` et `Inventaire` (`26` paramètres). **Seuls écarts constatés (tous les autres points du périmètre sont conformes) :**
- **`REGLES_CONCEPTION_DEV.md §3` & `REGLES_PROJET.md §3.6` (Unknown-Field Pass-Through) :** écart en `shellModalsBridge.ts` sur la sauvegarde des `spaces` `app_global_preferences` et `shared_catalog_lists` ➔ **`P1.1`**.
- **`REGLES_CONCEPTION_DEV.md §4.4` & `Arbitrage n°29` (`vault_scope` Cloud IA) :** exclusion `vault_scope` absente de `QueryBus.getSpace` et `QueryBus.queryLinks` ➔ **`P0.4`**.
- **`REGLES_CONCEPTION_DEV.md §5.2` & `ANNEXE_1 §9` (Zéro prise d'otage — Gratuit à vie) :** `EntitlementGate.isCarnetReadOnlyByEntitlement` verrouille aussi les templates `gratuit` en mode `downgraded_readonly` ➔ **`P0.5`**.
- **`REGLES_CONCEPTION_DEV.md §6` (Anti-double-soumission & étanchéité `readOnly`) :** création rapide sans verrou anti-double-clic ➔ **`P1.4`** ; `link.delete` contournant `assertWritable` après reload ➔ **`P0.3`**.
- **`REGLES_UI.md §5.2` & `Arbitrage n°25` (Barre d'action unique fixe sous l'en-tête & Zéro bouton mort) :** `FixedContextActionBar` montée sous `<main>` au lieu de sous `<header>`, non fermée quand la fiche disparaît et comportant 5 boutons muets ➔ **`P0.6`**.
- **Synchronisation documentaire de clôture (`REGLES_PROJET.md §4` & `REGLES_EVOLUTIONS.md`) :** `4` documents de suivi encore calés sur la Tranche `3.2` ➔ **`D.1`–`D.4`**.

### 1.4. Bilan détaillé par prompt (`Prompts 1 à 11`)

| Prompt / Lot | Périmètre | Statut | Points marquants & écarts détectés |
| :---: | :--- | :---: | :--- |
| **Prompt 1 (`3.3.1`)** | `src/contracts/{aiPilot,commands,entitlements,plugins,workers,index}.ts` | ⚠️ Partiel | Contrats `0` o propres, 9ᵉ Prise Jour 1 complète ; `QueryBusContract.getSpace` et `QueryLinksRequest` omettent `QueryAccessOptions`/`cloudContext` (`P0.4`) ; `workers.ts` à `581` l. (`P2.6`). |
| **Prompt 2 (`3.3.2`)** | `src/data-engine/{data.worker,dataWorkerClient}.ts` + Option `Z1` | ⚠️ Partiel | 5 RPC + `nativeZipCodec` par défaut + `structuredClone` conformes ; `export_backup_zip` ignore `request.carnetIds` (`P1.7`) ; `client.init()` omet `appVersion` (`P2.2`). |
| **Prompt 3 (`3.3.3`)** | `src/compute/{compute.worker,computeWorkerClient}.ts` | ✅ Conforme | Worker dormant `0 Mo`, idle `60 s`, watchdog `30 s`, `AbortSignal` & `ProgressEvent` solides ; détail cosmétique sur `emitZipProgress` (`P2.1`). |
| **Prompt 4 (`3.3.4`)** | `src/kernel/{progressBus,entitlementGate,userContext}.ts` | ⚠️ Partiel | `ProgressBus` (`250 ms`), `UserContext` (`LAST_ADMIN_PROTECTED`) propres ; `downgraded_readonly` verrouille les templates gratuits (`P0.5`) et `ownerUserId: null` perd l'accès en multi-utilisateurs (`P1.8`). |
| **Prompt 5 (`3.3.5`)** | `src/kernel/undoStack.ts` | ✅ Conforme | Plafonds `30`/`60`, scopes par Carnet, vérification `HLC`, purge `vault_scope` et `structuredClone` rigoureusement testés. |
| **Prompt 6 (`3.3.6`)** | `src/kernel/commandBus.ts` | ❌ Bogues | Idempotence, anti-IA Niveau 2, batch/rollback compensatoire et `LAST_ADMIN_PROTECTED` solides ; `space.upsert` Carnet annulable par `Ctrl+Z` (`P0.2`), `link.delete` contournant `readOnly` après reload (`P0.3`), `591` l. (`P2.6`). |
| **Prompt 7 (`3.3.7`)** | `src/kernel/{queryAndUiBus,crashGuard}.ts` | ⚠️ Partiel | `requestSeq`, plafond `30..80`, ring buffer `<= 20` anonymisé et écran secours propres ; `getSpace`/`queryLinks` sans garde `vault_scope` Cloud IA (`P0.4`) ; `UiActionBus` sans `try/catch` abonnés (`P2.3`). |
| **Prompt 8 (`3.3.8`)** | `src/kernel/pwaAndTabsController.ts` | ✅ Conforme | Handshake OPFS multi-onglets `shutdown_for_handoff`, 3 écrans OPFS sans RAM, `sw.js` anti-boucle, resync `<= 3` clés et `syncDictionaryLabels` conformes. |
| **Prompt 9 (`3.3.9`)** | Modale 1 `.ics` + confidentialité + Écran d'Accueil Option 1 | ✅ Conforme | Libellés exacts, mention confidentialité locale, zéro mot de passe au 1ᵉʳ lancement et CSS validés en Chromium ; micro-détails prévisualisation thème & pré-remplissage `.ics` (`P2.5`). |
| **Prompt 10 (`3.3.10`)** | `src/renderer/{universalRenderer,shellModalsBridge}.ts` | ❌ Bogues UI | Assemblage déclaratif propre et fonctionnel ; perte de focus recherche + double re-rendu (`P0.1`), barre d'action mal placée/muette (`P0.6`), Pass-Through Modales 1/4 (`P1.1`), `syncTransportType` figé (`P1.2`), erreurs ZIP/OPFS non captées (`P1.3`), double-clic création (`P1.4`), Mode Dev/`activeUserId` (`P1.5`), clic/ARIA carte (`P1.9`), `591` l. (`P2.6`). |
| **Prompt 11 (`3.3.11`)** | `src/appEntry.ts` + tests d'intégration | ⚠️ Partiel | Démarrage réel `SQLite-Wasm + OPFS` + SW sans erreur console et `0` o IA au boot ; `onRestartComputeWorker` omis dans `createCrashGuard` (`P1.6`) et `161` l. (`P2.6`). |

### 1.5. Recette en navigateur réel (Chromium `1440×900` & `390×844`)

Exécutée en lecture seule via `playwright-cli` (Chromium headless) sur `http://localhost:3000` :
- **Console navigateur :** **`0` erreur, `0` avertissement** sur l'ensemble des parcours Desktop et Mobile.
- **Écran d'Accueil Option 1 (`1440×900`) :** rendu visuel équilibré et lisible ; champs facultatifs *Nom affiché* et *Adresse e-mail principale*, mention de confidentialité locale exacte immédiatement sous les deux champs, **zéro champ mot de passe**, CTA `+ Créer mon premier Carnet` et `J'ai déjà mes données (Restaurer / Synchroniser)`, lien `Mode d'emploi rapide ↗` et encart conseil d'installation.
- **Création de Carnet & cycle Élément (`1440×900`) :** la saisie *Claire / claire@exemple.fr* + création ouvre immédiatement *Mon premier Carnet* dans `SQLite-Wasm + OPFS` ; l'ajout d'un élément affiche la carte + toast *« Élément créé. »* avec bouton *« Annuler »* (`Undo`) et icône vectorielle `.trash-icon-svg`. **Anomalies reproduites en direct :**
  1. Taper une seule lettre (`"R"`) dans `[data-workspace-search]` recrée tout le `<main>` et fait perdre le focus (`document.activeElement.tagName === "BODY"`, confirmant **`P0.1`**).
  2. Cliquer `Marquer terminé` masque l'élément (`Terminé` masqué par défaut), affiche le message trompeur *« Aucun élément dans ce Carnet pour l'instant »* et laisse `FixedContextActionBar` ouverte en bas d'écran (`P0.6`, `P1.9`).
  3. Enchaîner `Ctrl+Z` jusqu'à vider la pile du Carnet annule `space.upsert` et renvoie l'utilisateur à l'Écran d'Accueil (`P0.2`).
- **Modale 1 (`1440×900`) :** profil pré-hydraté (*Claire / claire@exemple.fr*), libellé exact *« Adresse e-mail de votre calendrier (.ics) »*, texte d'aide *Google Calendar, Outlook, Apple…* et mention de confidentialité locale vérifiés visuellement.
- **Modale 2 — Diagnostic réel (`1440×900`) :** rapport authentique issu du `DataWorker` et du navigateur (`Version applicative : 2.0.0.0`, `Stockage local OPFS : opfs-sahpool (temporaire)`, `Intégrité SQLite : ok`, `Espace disque utilisé : SQLite 336 Ko / Médias 0 Ko`, `Service Worker hors-ligne : active`, `Journal technique anonymisé (0)`).
- **Mobile (`390×844`) :** `scrollWidth === innerWidth === 390 px` (**zéro débordement horizontal**), carte + badges + toast *Annuler* + bouton `.trash-icon-svg` propres ; ruban déplié portant la hauteur d'en-tête à `230 px` (`P2.6`).

---

## 2. Anomalies Critiques, Sécurité & Bogues Fonctionnels (`P0.1` à `P0.6`)

### `P0.1` — Perte de focus à chaque frappe dans la recherche & double re-rendu systématique sur mutation
- **Localisation :** `src/renderer/universalRenderer.ts:387, 413, 565` (et `156, 217, 280, 293, 344`)
- **Risque concret :** (1) Reproduit en Chromium réel (`activeTag: "BODY"` après 1 touche) : `onSearchInput` appelle `requestRefresh()` ➔ `teardownWorkspaceContent()` ➔ `mainViewportEl.replaceChildren()`, détruisant et recréant `<input data-workspace-search>` à chaque lettre tapée — la recherche interactive est inutilisable au clavier ; (2) `commandBus.subscribe(() => { if (!renderInFlight && mounted && !disposed) void requestRefresh(); })` déclenche un re-rendu synchrone pendant `dispatch()`, suivi immédiatement du `await requestRefresh()` de l'appelant (double re-rendu complet + course entre `space.upsert(user_profile)` et `createQuickCarnet()` lors du 1ᵉʳ lancement).
- **Piste corrective :** Séparer la coquille persistante de l'espace de travail (en-tête Carnet, `<input data-workspace-search>` et barre de création rapide montés une fois par Carnet) du conteneur de liste de cartes qui seul est rafraîchi lors d'une recherche ou mutation (avec restauration prudente du focus/sélection si le Carnet change), et dédupliquer les rafraîchissements déclenchés par `commandBus.subscribe` vs appels explicites (drapeau `pendingRefresh` / file micro-tâche unique + garde durant la séquence First-Run).

### `P0.2` — `Ctrl+Z` dans un Carnet nouvellement créé supprime silencieusement le Carnet entier
- **Localisation :** `src/kernel/commandBus.ts:356–366`
- **Risque concret :** Reproduit en Chromium réel : lorsqu'un Carnet est créé (`space.upsert` avec `ex === null && cmd.space.kind === 'carnet'`), `commandBus.ts` empile `undoOp: deleteTombstone('spaces', sid)` dans la pile `Undo` scopée à ce Carnet (`sid`). Un utilisateur qui annule ses actions par réflexe (`Ctrl+Z`) finit par supprimer son propre Carnet sans confirmation (contredisant la double confirmation exigée pour toute suppression de Carnet) et se retrouve renvoyé à l'Écran d'Accueil.
- **Piste corrective :** Pour une création de Carnet (`!ex && cmd.space.kind === 'carnet'`), retourner `doneIrreversible([sid], 'action.save')` (la suppression d'un Carnet passant exclusivement par `space.delete` avec `confirmedDoubleCheck: true`), tout en conservant `Undo/Redo` pour les modifications de réglages d'un Carnet existant (`ex !== null`). *(Voir Arbitrage technique n°1 en §6.)*

### `P0.3` — Contournement `READ_ONLY_CARNET` & perte `Undo` sur `link.delete` après rechargement de session
- **Localisation :** `src/kernel/commandBus.ts:413–429`
- **Risque concret :** `link.delete` s'appuie uniquement sur un cache RAM de session (`this.linkCache`), jamais alimenté pour les liens déjà présents dans SQLite au démarrage. Si un appelant (humain ou futur module IA) appelle `link.delete` sans `targetCarnetId` sur un lien préexistant, `cid` vaut `null`, `assertWritable([null])` retourne `null` (succès) et **le lien d'un Carnet `readOnly` (droits multi-utilisateurs ou rétrogradation d'étage) est supprimé en contournant totalement la barrière de sécurité**.
- **Piste corrective :** Exiger soit une résolution persistante du lien avant suppression (nouvelle lecture `getLink` ou résolution via `sourceRecordId` + `queryLinks` si absent de `this.linkCache`) pour déterminer `scopeCarnetId` réel et exécuter `assertWritable([resolvedCarnetId])`, soit rejeter par `VALIDATION_ERROR` si aucun Carnet cible ne peut être vérifié (zéro bypass silencieux).

### `P0.4` — Fuite `vault_scope` Cloud IA sur `QueryBus.getSpace` et `QueryBus.queryLinks`
- **Localisation :** `src/contracts/aiPilot.ts:68–92`, `src/kernel/queryAndUiBus.ts:256–274`
- **Risque concret :** Contrairement à `queryRecords`, `getRecord` et `listSpaces`, ni `getSpace(spaceId)` ni `queryLinks(req)` ne prennent en compte `{ actorKind: 'ai', cloudContext: true }` ni n'excluent les espaces/liens rattachés à un Carnet chiffré (`vault_scope`). Un futur fournisseur IA Cloud pourrait interroger directement l'UUID d'un Carnet coffre ou le graphe `links` (incluant `metaJson`) d'une fiche protégée, en violation directe de l'`Arbitrage n°29` et de `REGLES_CONCEPTION_DEV.md §4.4`.
- **Piste corrective :** Ajouter `opts?: QueryAccessOptions` optionnel à `QueryBusContract.getSpace` et `actorKind?: AiActorKind; cloudContext?: boolean; allowVaultOptInCarnetIds?: readonly UUIDv7[]` à `QueryLinksRequest` (`src/contracts/aiPilot.ts`, rétrocompatible), puis filtrer systématiquement dans `src/kernel/queryAndUiBus.ts` les espaces chiffrés (`isSpaceVaultEncrypted`) et les liens dont `scopeCarnetId` ou la fiche source/cible appartient à un Carnet coffre hors opt-in.

### `P0.5` — Rétrogradation d'étage (`downgraded_readonly`) verrouille à tort les templates « Gratuit à vie »
- **Localisation :** `src/kernel/entitlementGate.ts:108–112`
- **Risque concret :** `isCarnetReadOnlyByEntitlement(carnetTemplateId)` retourne systématiquement `true` dès que `mode === 'downgraded_readonly'`, même si `carnetTemplateId` appartient aux templates gratuits à vie (`template:1`, etc.). En cas d'expiration d'essai 30 j ou de rétrogradation de licence, l'utilisateur perdrait l'écriture sur ses Carnets gratuits à vie, en contradiction directe avec `REGLES_CONCEPTION_DEV.md §5.2` et `ANNEXE_1 §9` (*Zéro prise d'otage*).
- **Piste corrective :** Vérifier l'appartenance de `carnetTemplateId` à l'étage `gratuit` (via `isFeatureAvailableInTier(templateFeatureId, 'gratuit')` ou table déclarative des templates gratuits) et ne retourner `true` en mode `downgraded_readonly` que pour les templates strictement d'étage supérieur (`plus`, `complet`, `expert`).

### `P0.6` — `FixedContextActionBar` mal positionnée, persistante après disparition de fiche & 5 boutons muets
- **Localisation :** `src/renderer/universalRenderer.ts:456, 539–551`, `src/theme/base.css`
- **Risque concret :** Constaté en Chromium (`r1-modal1-desktop.png` et snapshot) : (1) la barre contextuelle est montée dans `appShell` *après* `<main>`, apparaissant tout en bas de l'écran au lieu d'être fixe **sous l'en-tête** (`REGLES_UI.md §5.2`, `Arbitrage n°25`) ; (2) lorsqu'une fiche active disparaît de la liste visible (passage à `Terminé` ou mise en corbeille), la barre reste ouverte sur cet élément fantôme ; (3) `defaultIndividualActions` affiche `7` boutons et `defaultBatchActions` `5`, mais `onAction` ne traite que `delete` et `archive` — `edit`, `sub_element`, `duplicate`, `transfer_ics` et `move` sont des clics totalement muets (violation « Zéro clic mort »).
- **Piste corrective :** Monter `actionBar` immédiatement entre `<header>` et `<main>` ; fermer/désactiver `activeRecordId` dans `renderWorkspace()` si l'élément n'est plus présent dans les fiches visibles ; et n'exposer que les actions réellement opérationnelles en Tranche 3.3 (avec câblage complet de `edit` / `duplicate` selon l'Arbitrage technique n°2 en §6).

---

## 3. Faiblesses, Robustesse, Pass-Through & Tests Manquants (`P1.1` à `P1.10`)

### `P1.1` — Violation « Unknown-Field Pass-Through » sur la sauvegarde Modales 1 & 4
- **Localisation :** `src/renderer/shellModalsBridge.ts:241, 376`
- **Risque :** En Modale 1 (`openGlobalModal`), `upsertSpace` écrit `payload: next.globalPrefs` sans étendre `prefsSpace?.payload` (ce qui écrase `accent` et tout futur champ inconnu de `app_global_preferences`) ; en Modale 4 (`onUpdateSharedLists`), `payload: { carnetCategories, icsRecipients }` écrase tout autre champ stocké dans `shared_catalog_lists`.
- **Piste corrective :** Fusionner `{ ...(prefsSpace?.payload ?? {}), ...next.globalPrefs }` et `{ ...(listsSpace?.payload ?? {}), carnetCategories, icsRecipients }`.

### `P1.2` — Diagnostic Modale 2 code en dur `syncTransportType: 'none'`
- **Localisation :** `src/renderer/shellModalsBridge.ts:259`
- **Risque :** Le rapport de diagnostic anonymisé affiche toujours le transport `'none'`, même si l'utilisateur a configuré un transport dans `app_global_preferences.syncTransport`.
- **Piste corrective :** Lire `app_global_preferences.payload.syncTransport` (avec repli `'none'`) avant d'appeler `dataPort.getDiagnosticReport(...)`.

### `P1.3` — Rejets de promesses non interceptés sur Restauration OPFS & Import/Export ZIP
- **Localisation :** `src/renderer/shellModalsBridge.ts:275, 448–454`
- **Risque :** Si l'utilisateur sélectionne un fichier `.zip` corrompu, clique sur *Restaurer copie OPFS pré-migration* alors qu'aucune copie n'existe, ou si l'export échoue, l'exception se propage en `unhandledrejection` sans retour utilisateur clair (`notifications.push({ level: 'error' })`).
- **Piste corrective :** Encadrer `onRestoreOpfsBackup`, `onExportBackupZip` et `onImportBackupZip` de `try / catch` affichant une notification d'erreur explicite (`t(...)`, persistante en cas d'erreur critique).

### `P1.4` — Absence de garde anti-double-soumission sur la création rapide d'élément
- **Localisation :** `src/renderer/universalRenderer.ts:328–345`
- **Risque :** Un double-clic ou double appui `Entrée` rapide sur `+ Nouvel élément` déclenche deux `commandBus.dispatch('record.create')` concurrents avec deux `UUIDv7` distincts, créant des doublons en base (`REGLES_CONCEPTION_DEV.md §6`).
- **Piste corrective :** Poser un verrou `quickCreateInFlight` désactivant temporairement le bouton jusqu'à résolution (`try ... finally`) et transmettre un `idempotencyToken` stable par soumission.

### `P1.5` — Mode Développeur (5 clics Menu `☰`) non persisté & `devSettings.activeUserId` ignoré au boot
- **Localisation :** `src/renderer/universalRenderer.ts:199–200, 512`
- **Risque :** (1) Activer le Mode Développeur par 5 clics sur la version en bas du Menu `☰` met uniquement à jour la variable RAM `devMode` sans écrire `device_settings` dans `local_device_kv`, si bien que Modale 2 affiche encore la case décochée et que le réglage est perdu au rechargement ; (2) au boot, `hydrateInitialPreferences` active toujours `profiles[0].id` en ignorant `devSettings.activeUserId`.
- **Piste corrective :** Persister `devMode` via `dataPort.setDeviceKv('device_settings', ...)` lors du callback `onToggleDevMode`, et sélectionner `devSettings.activeUserId` dans `userContext.setUsers(profiles, preferredId)` lorsqu'il correspond à un profil existant.

### `P1.6` — `onRestartComputeWorker` omis dans `createCrashGuard` (`src/appEntry.ts`)
- **Localisation :** `src/appEntry.ts:112–119`
- **Risque :** Si le `ComputeWorker` paresseux rencontre une 1ʳᵉ erreur, `crashGuard.handleWorkerFailure('compute_worker', ...)` ne trouve aucun callback de redémarrage et affiche immédiatement l'écran de secours plein écran bloquant, au lieu de tenter le `1` redémarrage automatique prévu (`MAX_AUTO_RESTARTS_PER_WORKER = 1`).
- **Piste corrective :** Passer `onRestartComputeWorker: () => { computeClient.terminate(); }` (la prochaine tâche relançant proprement le Worker paresseux).

### `P1.7` — `export_backup_zip` ignore le paramètre optionnel `request.carnetIds`
- **Localisation :** `src/data-engine/data.worker.ts:448–459`, `src/data-engine/backupZipExporter.ts`
- **Risque :** Le contrat `DataWorkerRequest` expose `carnetIds?: readonly UUIDv7[]` pour les exports partiels, mais le paramètre est silencieusement ignoré et toute la base est exportée.
- **Piste corrective :** Propager `carnetIds` vers `exportBackupZip(...)` et filtrer les Carnets/fiches/liens exportés lorsque `carnetIds` est renseigné (en conservant l'export complet si absent).

### `P1.8` — Accès multi-utilisateurs sur Carnets solo préexistants (`ownerUserId: null`)
- **Localisation :** `src/kernel/userContext.ts:173`
- **Risque :** Lorsqu'un utilisateur solo crée ou migre un Carnet avec `ownerUserId: null` puis ajoute ultérieurement un 2ᵉ profil (`this.users.size > 1`), `isOwner` devient `false` pour tout le monde et un Carnet `private` (ou `shared` sans ACL) devient inaccessible (`'none'`) même à l'administrateur d'origine.
- **Piste corrective :** Autoriser explicitement `rule.ownerUserId === null && targetUser.role === 'admin'` (ou rattacher automatiquement `ownerUserId` au 1ᵉʳ admin lors de l'activation du multi-utilisateurs) tout en maintenant l'étanchéité absolue des Carnets `private` possédant un `ownerUserId` nominatif distinct.

### `P1.9` — Propagation de clic / ARIA imbriqué sur `.cami-card` & état vide ambigu après passage à `Terminé`
- **Localisation :** `src/renderer/universalRenderer.ts:440–465`, `src/ui-kit/card.ts`
- **Risque :** (1) En Chromium, le snapshot révèle un `<button>` imbriqué dans `role="button"` (invalide ARIA) et un clic sur `Marquer terminé` / `Corbeille` se propage à la carte, déclenchant involontairement `actionBar.expandRecord(...)` ; (2) lorsque le seul élément d'un Carnet est marqué `Terminé` (masqué par défaut), le libellé *« Aucun élément dans ce Carnet pour l'instant »* laisse croire à l'utilisateur que sa fiche a été perdue.
- **Piste corrective :** Appeler `event.stopPropagation()` sur les boutons d'action internes de la carte, éviter `role="button"` englobant des `<button>` enfants (utiliser un conteneur `<article>` avec titre/zone dédiée cliquable), et informer via un toast clair (*« Élément marqué terminé (masqué par défaut) »* + bouton *Annuler*) lorsqu'un élément est masqué.

### `P1.10` — Tests unitaires négatifs & de non-régression à compléter
- **Localisation :** `src/__tests__/{commandBusAndUndo,queryUiBusAndCrashGuard,kernelFoundation,universalRenderer,appShell,dataWorkerRpc}.test.ts`
- **Risque :** Les 6 défauts `P0` et les cas limites `P1.1`–`P1.9` n'étaient couverts par aucun test négatif ciblé.
- **Piste corrective :** Ajouter des tests unitaires dédiés pour chaque correctif retenu (`P0.1` conservation du nœud `<input data-workspace-search>` à travers `input`, `P0.2` non-suppression Carnet via `Undo`, `P0.3` rejet `READ_ONLY_CARNET` sur `link.delete` après reload, `P0.4` blocage `vault_scope` sur `getSpace`/`queryLinks`, `P0.5` écriture autorisée sur template gratuit en `downgraded_readonly`, `P1.1` Pass-Through Modales 1/4, `P1.3` gestion erreur ZIP corrompu, `P1.4` verrou double-clic création rapide).

---

## 4. Hygiène, Finitions & Marge Modulaire (`P2.1` à `P2.6`)

- **`P2.1` (`src/compute/compute.worker.ts:264–282`) :** `emitZipProgress` déclare `phaseMode: 'indeterminate'` tout en émettant `percent: 0 / 100` et `cancellable: true`, alors que `createZip`/`extractZip` n'acceptent pas d'`AbortSignal` — aligner `percent: null` et `cancellable: false` en phase opaque ZIP.
- **`P2.2` (`src/data-engine/dataWorkerClient.ts:230–232`) :** ajouter le paramètre optionnel `appVersion?: string` à `DataWorkerClient.init(dbName?, options?)` pour éviter le contournement via `request({ kind: 'init', ... })` dans `pwaAndTabsController.ts`.
- **`P2.3` (`src/kernel/queryAndUiBus.ts:329`) :** entourer l'appel des abonnés de `UiActionBus.updateContextSnapshot` d'un `try / catch` d'isolation (cohérence avec `CommandBus.notify` et `UserContext.notify`).
- **`P2.4` (`src/renderer/shellModalsBridge.ts:203, 207`) :** retirer chaque modale du `Set` `activeModals` dans son callback `onClose` afin d'éviter la rétention mémoire sur de longues sessions.
- **`P2.5` (`src/ui-kit/modalsGlobalAndDevice.ts:195`, `src/renderer/universalRenderer.ts:266`) :** passer `persist = false` lors de la prévisualisation de thème en Modale 1 (`applyTheme(opt.id, doc, false)`), corriger le commentaire d'en-tête (`<= 420 l.` vs `478` l.), et laisser `icsOwnCalendarTarget` vide au 1ᵉʳ lancement (puisque le texte d'aide précise *« identique à l'e-mail principal si vide »*).
- **`P2.6` (Marge modulaire `<= 600` l. & hauteur en-tête mobile) :** dégager de la marge sur `src/kernel/commandBus.ts` (`591` l.) et `src/renderer/universalRenderer.ts` (`591` l.), ramener `src/appEntry.ts` (`161` l.) sous `<= 160` l., et replier par défaut le ruban secondaire sur mobile (`< 640 px`) afin de réduire la hauteur d'en-tête (`230 px` mesurés sur `390×844`).

---

## 5. Dérives Documentaires à Resynchroniser (`D.1` à `D.4`)

- **`D.1` (`/REPRISE_TRAVAIL.md`) :** toujours figé sur la clôture de la Tranche `3.2` (`18/12/2026`) — à synchroniser après assainissement de la Tranche `3.3` (`STATUT: INACTIF`, prête pour `Prompt 13` Audit Global Étape 3).
- **`D.2` (`/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md`) :** `§1` (lignes `41` & `73`) indique encore la Tranche `3.3` comme « Prochaine étape ».
- **`D.3` (`/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md`) :** en-tête (ligne `3`) et `§6` encore calés sur `Tranches 3.1 & 3.2`.
- **`D.4` (`/regles-evolutions/Resume_Suivi_Global_Projet.md`) :** `§6.2`, `§8.3`, `§9` et `§10.2` à mettre à jour avec la réalisation de la Tranche `3.3` (`Lots 3.3.1`–`3.3.11` + `Prompt 12`).
- **Contrôle `/REGLES_PROJET.md §2.0` (`REGLE_SYSTEME_AI_STUDIO.md` & nouveau fichier `/regles-evolutions/`) :** le présent fichier `Audit_Etat_Situation_Tranche_3_3.md` est un rapport d'audit ponctuel de fin de tranche (identique par nature à `Audit_Etat_Situation_Tranche_3_1.md` et `Audit_Etat_Situation_Tranche_3_2.md`) et n'introduit aucune règle normative transversale : aucun ajout n'est requis dans les listes de lectures obligatoires ni dans `/REGLE_SYSTEME_AI_STUDIO.md`.

---

## 6. Options d'Arbitrage, Choix Techniques & Protocole de Reprise en Chat Vierge

### 6.1. Options proposées à votre arbitrage

| Option | Périmètre inclus | Recommandation |
| :---: | :--- | :--- |
| **Option A** *(Complète)* | Tous les constats **`P0.1`–`P0.6`** + **`P1.1`–`P1.10`** + **`P2.1`–`P2.6`** + **`D.1`–`D.4`** | **Recommandée** pour aborder le `Prompt 13` (Audit Global Étape 3) sur un socle irréprochable. |
| **Option B** *(Critique)* | **`P0.1`–`P0.6`** + tests négatifs majeurs (`P1.10`) + **`D.1`–`D.4`** | Minimum sûr avant Étape 4 si vous souhaitez différer `P1.1`–`P1.9` et `P2`. |
| **Option C** *(À la carte)* | Sélection explicite par IDs (ex. `P0.1–P0.6 + P1.1, P1.3, P1.4, P1.6 + D.1–D.4`) | Souple selon vos priorités immédiates. |
| **Option D** *(Différé)* | Aucune modification de code maintenant — reprise directe dans un futur chat vierge via le bloc `§6.3` | Utile pour sécuriser l'audit sur GitHub avant d'assainir. |

### 6.2. Choix techniques à arbitrer (`1` à `3`)

1. **Arbitrage `1` (`P0.2` — `Undo` sur création de Carnet) :**
   - **`1A` (Recommandé) :** la création d'un nouveau Carnet (`space.upsert` si `!ex && kind === 'carnet'`) n'est pas annulable par `Ctrl+Z` (la suppression d'un Carnet exigeant `space.delete` + double confirmation) ; seules les modifications d'un Carnet existant restent dans `Undo/Redo`.
   - **`1B` :** conserver `Undo` sur la création d'un Carnet, mais dans une pile globale distincte jamais déclenchée par `Ctrl+Z` depuis l'intérieur d'un Carnet.
2. **Arbitrage `2` (`P0.6` — Actions exposées dans `FixedContextActionBar` en Tranche 3.3) :**
   - **`2A` (Recommandé — Règle « Zéro bouton grisé / Zéro clic muet ») :** n'afficher en Tranche 3.3 que les actions réellement opérationnelles (`Modifier` le titre inline/rapide, `Dupliquer`, `Archiver`, `Supprimer`) et activer `+ Sous-élément`, `Transférer (.ics)` et `Déplacer` lors de leurs tranches dédiées (`4.1` / `4.6`).
   - **`2B` :** conserver les `7` boutons dès maintenant avec un toast explicatif clair sur ceux réservés à l'Étape 4.
3. **Arbitrage `3` (`P2.6` — Marge sous le plafond `<= 600` l.) :**
   - **`3A` (Recommandé) :** extraire un micro-module dédié si les correctifs `P0`/`P1` rapprochent `src/kernel/commandBus.ts` (`591` l.) ou `src/renderer/universalRenderer.ts` (`591` l.) du plafond `600` l.
   - **`3B` :** ne pas extraire tant que les deux fichiers restent strictement `<= 600` l.

### 6.3. Protocole & bloc prêt à copier pour reprise en chat vierge (`Neon`)

*Si vous choisissez de pousser cet audit sur GitHub puis d'exécuter l'assainissement dans un nouveau chat vierge (`Neon`), copiez-collez le bloc ci-dessous en remplaçant `<VOTRE_CHOIX>` (ex. `Option A + 1A + 2A + 3A`) :*

````
MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Exécute l'Étape 5 (Implémentation directe après validation) de l'audit sauvegardé dans `/regles-evolutions/Audit_Etat_Situation_Tranche_3_3.md` selon mon arbitrage validé ci-dessous :
▸ Périmètre validé : <VOTRE_CHOIX> (ex. Option A + 1A + 2A + 3A)

CONSIGNES IMPÉRATIVES
1. Lis intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/Audit_Etat_Situation_Tranche_3_3.md`.
2. Applique directement les correctifs et tests unitaires (`P0`/`P1`) du périmètre validé en passes chirurgicales propres (respect strict du DAG, des plafonds `<= 600` l., de `REGLES_CONCEPTION_DEV.md §6` et `REGLES_UI.md`, avec suivi `/REPRISE_TRAVAIL.md` si multi-passes).
3. Exécute dans l'ordre strict : `npm run lint`, `npm test`, `npm run check-version`, `npm run build`, puis une recette navigateur réelle Chromium (desktop `1440×900` + mobile `390×844`, `0` erreur console) vérifiant les correctifs UI/câblage (dont conservation du focus recherche, `Undo/Redo`, barre d'action sous l'en-tête, Modale 1 et Modale 2).
4. Passe `/regles-evolutions/Audit_Etat_Situation_Tranche_3_3.md` à `✅ APPLIQUÉ`, resynchronise `/ARCHITECTURE_MAP.md`, `/REPRISE_TRAVAIL.md` (`INACTIF`) et les documents `D.1`–`D.4`, puis livre le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub sans incrémenter `APP_VERSION`.
````
