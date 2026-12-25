# Audit Complet & État des Lieux — Sous-tranche 4.1b (Carnet `#1` Utilisable, `5` Briques, Vue Liste WBS, Modale `6` Gabarits, `Affichage & Filtres` & Intégration Bout-en-Bout)

> **Date de l'audit :** `24/12/2026` · **Modèle d'exécution :** `Neon` (`Prompt 14` — Audit `N+1`) · **Version applicative :** `v2.0.0.0` *(inchangée)*
> **Statut de l'audit :** **`✅ APPLIQUÉ`** *(Assainissement intégral exécuté le `25/12/2026` — `Option A` complète `P0.1–P0.6` + `P1.1–P1.8` + `P2.1–P2.4` + `D.1–D.3` + arbitrages `1A + 2A + 3A + 4A` · Vérifications finales après correctifs : `npm run lint` `0` erreur, `npm test` `39/39` suites / `305/305` tests, `npm run check-version` `v2.0.0.0`, `npm run build` `0` avertissement en `1,28 s`, `npm run test:guard` `13/13` sur `dist/`, recette Chromium `1280×800` + `390×844` `0` erreur console).*
> **Périmètre audité :** Prompts `1` à `13` (`Sous-tranche 4.1b`) — `src/i18n/{fr.json,dataDictionary.ts}`, `src/theme/{tokens,base,print}.css`, `src/templates/01-carnet-echeances.json`, `public/docs/notices/01-carnet-echeances.html`, `src/kernel/entitlementGate.ts`, `src/briques/{priorites,durees,categories,recurrences,planification-capacite}/*`, `src/ui-kit/{fieldRegistry,badge,zoomPanelAndPinch,elementEditor*,viewFilters*,modalsCarnetAndShared,modalCarnet*,modalSharedCatalogs}.ts`, `src/views/list/*`, `src/renderer/{templateRegistry,carnetViewHost,carnetEditorAndNotice,universalRenderer,workspaceViewBuilder,workspaceRecordsList,rendererWorkspaceCycle,rendererWorkspaceCycleHelpers,rendererShellActions,rendererChromeMount,rendererPreferences,rendererHelpers,shellModalsBridge,shellCarnetSettingsMapper}.ts`, `src/appEntry.ts`, `vite.config.ts`, `public/sw.js` et les `13` suites de tests/gardes associées.

---

## Table des matières

- **1. Verdict Exécutif, Contrôles Automatisés, Recette Navigateur & Conformité** — *Portée : résultats des 5 commandes officielles (`lint`, `test`, `check-version`, `build`, `test:guard`), recette navigateur réel Chromium (desktop `1280×800` + mobile `390×844`), métriques de volumétrie/poids `dist/`, invariants `REGLES_CONCEPTION_DEV.md §2 & §6`, contrôle par exception (`Point 4.0`) et bilan Prompt `1..13`*
  - 1.1. Résultats des contrôles automatisés, poids `dist/` et volumétrie
  - 1.2. Recette navigateur réel Chromium (desktop `1280×800` + mobile `390×844`)
  - 1.3. Conformité aux invariants transverses (`§3` & `REGLES_CONCEPTION_DEV.md §2 & §6`)
  - 1.4. Contrôle par exception — Conformité aux règles normatives & décisions documentaires (`Point 4.0`)
  - 1.5. Bilan synthétique par prompt (`Prompts 1 à 13`)
- **2. Anomalies Critiques (`P0.1` à `P0.6`)** — *Portée : perte silencieuse des règles de récurrence à la sauvegarde, `*UtcMs` jamais calculés dans la Modale `6` gabarits, tri d'« Affichage & Filtres » écrasé par la Vue Liste, Notice `01-carnet-echeances.html` absente du précache `dist/sw.js`, désalignement Option M1 `categories:<uuidv7>` (Modale `6` + `DataDictionary`) et purge Corbeille sans double confirmation*
- **3. Bogues Fonctionnels, Zéro Trace, Visuels & Accessibilité (`P1.1` à `P1.8`)** — *Portée : fuites Zéro Trace `recurrences`/Modale 3, montage orphelin des `5` briques sous la Vue Liste + collision de sessions singletons, coutures manquantes (`categoryOptions`, `'critique'` dynamique en liste, éditeur complet), défauts visuels confirmés en recette (`[hidden]` sur `.cami-callout-explain` et bouton Notice), bug date UTC `planification-capacite`, lacunes `fieldRegistry.ts`, fuites listeners/A11y/éditeur et notice HTML `01` (`leger` WCAG AA + priorités)*
- **4. Hygiène, Seuils Préventifs & Polish (`P2.1` à `P2.4`)** — *Portée : `5` modules `4.1b` `> 450` l./`> 22 Ko` + `architectureGuard.test.ts` à `1 482 / 1 500` l. + reliquat `zoomPanelAndPinch.ts`, avertissement Vite 8 JSON & hash `SW_BUILD_REVISION`, transfert `priorites`/`categories`, et fallbacks i18n/polish UI mineur*
- **5. Dérives Documentaires & Wording (`D.1` à `D.3`)** — *Portée : écart de wording `E.2` (`fr.json` vs `REGLES_UI.md §5.3`), libellés de priorités (`Importante`/`Urgente`/`Super` vs `I.1`), et resynchronisation `/REPRISE_TRAVAIL.md` + `/ARCHITECTURE_MAP.md`*
- **6. Propositions d'Arbitrage, Choix Techniques & Protocole de Reprise en Chat Vierge** — *Portée : regroupement en Options `A / B / C / D`, `4` choix techniques à arbitrer, avis synthétique sur une délégation éventuelle à `Helium` et bloc standard prêt à copier pour reprise en chat vierge*

---

## 1. Verdict Exécutif, Contrôles Automatisés, Recette Navigateur & Conformité

**Verdict global : La sous-tranche `4.1b` délivre un socle architectural très propre sur le plan du DAG (`0` import interdit, chunks paresseux `list` + `5` briques + manifeste JSON séparés dans `dist/`, `npm run lint` `0` erreur, `38/38` suites / `296/296` tests, `check-version` `v2.0.0.0`, `test:guard` `12/12` sur `dist/`, `0` erreur console en navigateur réel desktop et mobile), MAIS l'audit bout-en-bout des coutures et la recette visuelle Chromium mettent au jour `6` anomalies critiques (`P0.1`–`P0.6`), `8` défauts fonctionnels/visuels/Zéro Trace (`P1.1`–`P1.8`), `4` sujets d'hygiène/seuils (`P2.1`–`P2.4`) et `3` écarts documentaires/wording (`D.1`–`D.3`).**

Les 6 anomalies `P0` sont toutes des **ruptures de bout en bout invisibles aux tests isolés** :
1. **`P0.1` (Récurrences perdues)** : `recurrencesBriquePlugin` n'envoie pas `facetKey` dans `onChange`, donc `carnetEditorAndNotice.ts` ignore systématiquement la règle à l'enregistrement.
2. **`P0.2` (`*UtcMs` toujours `null`)** : `saveCarnetEditorDraft` enregistre `dueLocal`/`startLocal`/`endLocal` sans calculer `dueUtcMs`/`startUtcMs`/`endUtcMs`, cassant la priorité dynamique `'critique'`, les rappels `ReminderScheduler` et le tri UTC.
3. **`P0.3` (Tri écrasé)** : `buildVisibleWbsRows` retrie toujours les racines et enfants par `rankKey`, annulant tout tri choisi dans `Affichage & Filtres`.
4. **`P0.4` (Hors-ligne rompu sur Notice)** : `public/docs/notices/01-carnet-echeances.html` n'est pas précachée dans `dist/sw.js`.
5. **`P0.5` (Option M1 `categories:<uuidv7>`)** : `rendererHelpers.ts` lit/écrit la clé nue `facets.categories.ids` au lieu de la clé instanciée `facets['categories:<uuidv7>'].categoryIds`, et `dataDictionary.ts` masque les entrées `categories` Option M1.
6. **`P0.6` (Purge Corbeille)** : `onPurgeRecord` exécute une suppression définitive avec `confirmedDoubleCheck: true` codé en dur sans aucune boîte de double confirmation.

### 1.1. Résultats des contrôles automatisés, poids `dist/` et volumétrie

| Contrôle (ordre strict) | Commande bornée (`timeout -k 3`) | Statut | Détail mesuré |
| :--- | :--- | :---: | :--- |
| **1. Typage strict + Worker** | `timeout -k 3 40s npm run lint` | **PASS** | `0` erreur (`tsc --noEmit` + `tsc -p tsconfig.worker.json --noEmit`) |
| **2. Suite complète & Garde-fou** | `timeout -k 3 90s npm test` | **PASS** | **`38 / 38`** fichiers · **`296 / 296`** tests passants (`0` échec, `48 810 ms`) |
| **3. Cohérence version** | `timeout -k 3 20s npm run check-version` | **PASS** | **`v2.0.0.0`** cohérente sur les `6` cibles |
| **4. Build PWA hors-ligne** | `timeout -k 3 60s npm run build` | **PASS** | `94` modules (`1,40 s`) · `index-*.js` `423,09 Ko` (`122,63 Ko` gzip) · `index-*.css` `91,31 Ko` · `data.worker-*.js` `431,38 Ko` · `compute.worker-*.js` `14,81 Ko` · `sqlite3.wasm` `909,46 Ko` *(1 avertissement Vite 8 JSON `P2.2`)* |
| **5. Garde-fou sur `dist/`** | `timeout -k 3 45s npm run test:guard` | **PASS** | **`12 / 12`** gardes passants (`1 583 ms`, chemins `./`, zéro CDN, `sw.js` présent) |

- **Chunks paresseux `4.1b` dans `dist/assets/` (chargement dynamique vérifié) :** `01-carnet-echeances-*.js` (`0,84 Ko`), `durees-*.js` (`7,19 Ko`), `priorites-*.js` (`8,05 Ko`), `categories-*.js` (`8,74 Ko`), `planification-capacite-*.js` (`10,09 Ko`), `recurrenceEngine-*.js` (`13,07 Ko`), `list-*.js` (`16,34 Ko`), `recurrences-*.js` (`17,23 Ko`).
- **Volumétrie des modules applicatifs (`<= 600` l. / `<= 26 624` o dur ; seuil préventif `450` l.) :** `0` dépassement dur (les `3` scissions préventives Modale 3 / `UniversalRenderer` / `ShellModalsBridge` ont tenu leurs objectifs), mais **`5` modules `4.1b`** dépassent le seuil préventif (`P2.1`) :
  - `src/briques/priorites/index.ts` : **`570` l.** / `19 990` o *(marge `30` l.)*
  - `src/renderer/rendererWorkspaceCycle.ts` : **`526` l.** / `20 465` o
  - `src/briques/recurrences/index.ts` : **`469` l.** / `19 815` o
  - `src/briques/durees/index.ts` : **`467` l.** / `16 867` o
  - `src/renderer/shellModalsBridge.ts` : `378` l. / **`22 098` o**
  - *(Hors `4.1b`, à noter également : `src/ui-kit/modalsGlobalAndDevice.ts` est à `479` l. / `26 329` o, à `295` o du plafond dur).*
- **Volumétrie des tests (`< 1 500` l. dur) :** tous conformes ; les `12` suites `4.1b` sont saines (`282` à `1 068` l.), mais **`src/__tests__/architectureGuard.test.ts` atteint `1 482` l.** (marge restante de **`18` lignes** avant échec du plafond dur `1 500` l. — `P2.1`).

### 1.2. Recette navigateur réel Chromium (desktop `1280×800` + mobile `390×844`)

Recette exécutée sur `http://localhost:3000` via `playwright-cli` (`--browser=chromium`, `playwright-cli close-all` avant et après) :

| Scénario vérifié | Résultat | Constats précis (DOM & captures d'écran) |
| :--- | :---: | :--- |
| **Accueil `E.2` (desktop `1280×800`)** | **OK** | En-tête M1, logo, version `v2.0.0.0`, profil local facultatif, CTA `+ Créer mon premier Carnet`, lien `./docs/mode-d-emploi.html`, encart installation PWA, `0` erreur console. |
| **Création Carnet `#1` + Notice `1ʳᵉ` ouverture** | **⚠️ Visuel** | La modale Notice s'ouvre bien à la 1ʳᵉ ouverture avec lien `./docs/notices/01-carnet-echeances.html?theme=dark` et case *Ne plus afficher*, mais son bouton `Fermer` utilise des classes v1 mortes (`btn-action btn-action-primary`) → bouton navigateur brut non stylé (`P1.4`). |
| **Vue Liste WBS + création rapide + sélection** | **⚠️ Visuel / UX** | Création rapide `Payer facture EDF` fonctionnelle + toast `Undo` + barre d'action contextuelle (`1 élément sélectionné`, `.trash-icon-svg` = `2`, `0` `🗑️`). **Mais** les `5` briques complètes (dont formulaire Récurrence et Durées) sont montées orphelines sous la Vue Liste avec `Charge du ... : 0 / 5` (`P1.2`). |
| **Modale `6` gabarits (desktop `1280×800`)** | **⚠️ Visuel** | Ouverture, champs cœur et `6` accordéons fonctionnels, **mais** `2` bandeaux orange vides (`.cami-editor-capacity-callout[hidden]` et `.cami-editor-save-error[hidden]`) et des pastilles compteurs vides sont visibles à cause de l'absence de `[hidden] { display: none !important; }` (`P1.4`), et aucun bouton Supprimer n'est câblé (`P1.3`). |
| **`Affichage & Filtres` (desktop `1280×800`)** | **OK (1 lacune)** | `data-layout="popover"`, bloc `AGRANDISSEMENT & AFFICHAGE` visible d'emblée (`219 px`), `0` débordement horizontal (`1280 / 1280`). Section Catégories vide (`Aucune catégorie`, `P1.3`). Toast `Undo` se superpose légèrement au bas du panneau (`P2.4`). |
| **`Affichage & Filtres` (mobile `390×844`)** | **OK** | `data-layout="bottom-sheet"`, bloc zoom visible d'emblée (`272 px`), **`scrollWidth === 390 === innerWidth`** (`0` débordement horizontal avant et après ouverture). |
| **Console navigateur (total session)** | **PASS** | **`0` erreur, `0` avertissement** sur l'ensemble des parcours desktop + mobile. |

### 1.3. Conformité aux invariants transverses (`§3` & `REGLES_CONCEPTION_DEV.md §2 & §6`)

- **DAG & isolation :** ✅ zéro `.ts` dans `src/templates/`, zéro import croisé entre briques ou vues, zéro import `compute`/`kernel` depuis `src/ui-kit/`, zéro import statique de vues/briques/templates dans `src/renderer/` ou `src/appEntry.ts` (seuls `import()` dynamiques), zéro import vers `/reference_historique_v1/`.
- **Sécurité statique :** ✅ `0` `eval()`, `0` `new Function()`, `0` `window.alert`/`confirm`/`open`, `0` `outerHTML`/`insertAdjacentHTML`, `0` `innerHTML` dans tout `4.1b` (le seul `innerHTML` du dépôt reste le sprite SVG statique `src/theme/icons.ts:156`), validation regex stricte de `noticeHtmlId` dans `templateRegistry.ts` (`^[a-z0-9-]+$`). *Point à durcir : allowlist `http:`/`https:` dans `fieldRegistry.ts` (`P1.6`).*
- **CSS / `i18n` / Accessibilité :** ✅ `0` emoji `🗑️`, `scale()` strictement limité à `#brand-logo:hover` (`base.css:195`), `{ passive: false }` vérifié sur `touchmove` dans `zoomPanelAndPinch.ts:265`, séparation `--cami-scale-data` / `--cami-scale-ui` respectée, `0` classe `.cami-*` orpheline ajoutée en `4.1b`, `0` clé `t('...')` manquante (`action.selected_count` résolu via `_zero`/`_one`/`_other`), contrastes `Faible` vérifiés sur les 4 thèmes dans `tokens.css` (`>= 4,5:1`). *Écarts à corriger : `[hidden]` en `base.css` (`P1.4`), contraste `leger` dans la notice HTML (`P1.8`), focus d'ouverture du panneau Filtres (`P1.7`), quelques textes français de repli/dictionnaire hors `t()` (`P1.6`, `P2.4`).*
- **Vocabulaire générique :** ✅ *Carnet*, *élément/sous-élément*, *Calendriers* respectés sur le socle `4.1b`.
- **Tests négatifs & cycle de vie :** ✅ présents dans les `12` suites `4.1b` (annulation/rollback dont zoom `G.4`, bornage `B1` `365` j, doublons, cycles `unmount()` `0 ms`, `URL.revokeObjectURL`). *Lacunes ciblées : réutilisation d'`AbortController` dans `list/index.ts` (`P1.7`), singletons `activeSession` dans `4` briques (`P1.2`), couverture d'intégration sur sauvegarde récurrence / `*UtcMs` / tri / purge Corbeille.*
- **Invariants présentant un écart détecté :** `A1` (`P0.1`, `P0.3`, `P1.3`), `B1` (`P1.7` plafond `MAX_DURATION_MINUTES`), dates locales/UTC (`P0.2`, `P1.5`), hors-ligne `dist/sw.js` (`P0.4`), *Zéro Trace* (`P1.1`), double confirmation destructrice (`P0.6`).

### 1.4. Contrôle par exception — Conformité aux règles normatives & décisions documentaires (`Point 4.0`)

Périmètre contrôlé (`C.3`, `C.5`, `D.4`, `E.2`, `F.1–F.4`, `G.1–G.4`, `I.1`, `I.4`, `I.5`, `I.13`, `Option M1`, `REGLES_UI.md §5.3 & §6–§7`, `REGLES_CONCEPTION_DEV.md §2, §4 & §6`) :
- **Conformes (`0` écart) :** `C.3` (1ʳᵉ ouverture Notice + mémorisation `dont_show_again`), `C.5` (séparation Statuts système verrouillés / personnalisés + garde anti-suppression), `D.4` (manifeste JSON pur `01-carnet-echeances.json`), `F.1`–`F.4` (format `CarnetBlueprint`, `publicGroup`, registre paresseux, `0` code `.ts` dans `src/templates/`), `G.1`–`G.4` (zoom dissocié `--cami-scale-data`/`--cami-scale-ui`, pincement `{ passive: false }`, panneau `Affichage & Filtres` popover desktop + bottom-sheet mobile avec bloc zoom d'emblée et rollback sur Annuler), `I.13` (scissions préventives Modale 3 / `UniversalRenderer` / `ShellModalsBridge`).
- **Écarts détectés (consignés en §2–§5) :**
  - `E.2` : divergence de formulation du texte d'accueil dans `src/i18n/fr.json:238-239` par rapport à `REGLES_UI.md §5.3` (`D.1`).
  - `I.1` : priorité dynamique `'critique'` non évaluée dans `listViewRowRenderer.ts` (`P1.3`) et rendue inopérante par `dueUtcMs === null` (`P0.2`) ; `'critique'` sélectionnable par erreur comme priorité par défaut en Modale 3 (`P1.1`) ; libellés `Importante`/`Urgente`/`Super` vs `I.1` (`D.2`) ; notice HTML inexacte (`P1.8`).
  - `I.4` & `Option M1` : lecture/écriture clé nue `facets.categories` au lieu de `categories:<uuidv7>` dans `rendererHelpers.ts` et filtre `dataDictionary.ts` (`P0.5`) ; fuites Zéro Trace `recurrences` / Modale 3 (`P1.1`).
  - `I.5` : cohérence des clés de modules vérifiée (`entitlementGate.ts` OK), reliquat mineur de clés `fr.json` (`D.2`).

### 1.5. Bilan synthétique par prompt (`Prompts 1 à 13`)

| Prompt | Lot / Périmètre | État | Constats rattachés |
| :---: | :--- | :---: | :--- |
| **1** | `fr.json`, `dataDictionary.ts`, `tokens.css`, `base.css`, `print.css` | ⚠️ Partiel | `P0.5` (`dataDictionary.ts`), `P1.4` (`[hidden]` CSS), `D.1`, `D.2` |
| **2** | `01-carnet-echeances.json`, `01-carnet-echeances.html`, `templateRegistry.ts`, `entitlementGate.ts` | ❌ Critique | `P0.4` (`sw.js` précache), `P1.4` (bouton Notice), `P1.8` (notice `leger`/priorités), `P2.4` |
| **3** | Briques `priorites` & `durees` | ⚠️ Partiel | `P1.2` (singleton `activeSession`), `P2.1` (`priorites` `570` l., `durees` `467` l.), `P2.3` |
| **4** | Briques `categories` & `recurrences` | ❌ Critique | `P0.1` (`facetKey` manquant), `P1.2` (singleton), `P1.7` (`inFlight`), `P2.1`, `P2.3` |
| **5** | Brique `planification-capacite` | ⚠️ Partiel | `P1.2` (singleton + `0/5` orphelin), `P1.5` (date UTC vs locale) |
| **6** | `fieldRegistry.ts`, `badge.ts`, `zoomPanelAndPinch.ts` | ⚠️ Partiel | `P1.6` (`fieldRegistry.ts`), `P2.1` (reliquat `architectureCompactionGuard.ts`) |
| **7** | Modale `6` gabarits (`elementEditor*`) | ⚠️ Partiel | `P1.4` (bandeaux/badges `[hidden]`), `P1.7` (accordéon récurrence, plafond durée, `date_only`) |
| **8** | Panneau `Affichage & Filtres` (`viewFilters*`) | ⚠️ Partiel | `P1.1` (Zéro Trace `recurrences`), `P1.7` (focus clavier à l'ouverture) |
| **9** | Vue Liste autonome WBS (`src/views/list/*`) | ❌ Critique | `P0.3` (tri écrasé par `rankKey`), `P1.1` (badge récurrence Zéro Trace), `P1.3` (`'critique'` dynamique), `P1.7` (`AbortController`) |
| **10** | Scission Modale 3 (`modalsCarnetAndShared`, `modalCarnet*`, `modalSharedCatalogs`) | ⚠️ Partiel | `P1.1` (`critique` en défaut + Zéro Trace Tab 2) |
| **11** | Scission `UniversalRenderer` + `carnetViewHost` + `shellModalsBridge` + `shellCarnetSettingsMapper` | ❌ Critique | `P0.1`, `P0.2`, `P0.5`, `P0.6`, `P1.2`, `P1.3`, `P2.1` |
| **12** | `appEntry.ts` + `carnet1CoreFlow.test.ts` + câblage paresseux | ⚠️ Partiel | `P2.2` (import JSON Vite 8 + `SW_BUILD_REVISION`), couverture lacunaire sur `P0.1–P0.3`/`P0.6` |
| **13** | Gardes finaux & cartographie (`architectureCompactionGuard`, `architectureGuard`, `ARCHITECTURE_MAP`) | ⚠️ Partiel | `P2.1` (`architectureGuard.test.ts` `1 482` l. + reliquat `zoomPanelAndPinch`), `D.3` |

---

## 2. Anomalies Critiques (`P0.1` à `P0.6`)

### `P0.1` — Perte silencieuse de la règle de récurrence à l'enregistrement depuis la Modale `6` gabarits
- **Fichiers & lignes :** `src/briques/recurrences/index.ts:366` ; `src/renderer/carnetEditorAndNotice.ts:211-226`.
- **Cause & risque concret :**
  - Lorsque l'utilisateur configure une récurrence dans la Modale `6` gabarits et clique sur *Enregistrer la récurrence*, `recurrencesBriquePlugin` invoque `ctx.onChange?.({ briqueId: 'recurrences', rule, facet })` **sans propriété `facetKey`**.
  - Dans `carnetEditorAndNotice.ts:217`, le pont écoute `if (change.facetKey) { ... }` : `change.facetKey` vaut `undefined`, la mutation est ignorée en silence et **`draft.facets.recurrences` n'est jamais sauvegardé**.
  - De plus, si l'utilisateur modifie les champs de récurrence et clique directement sur *Enregistrer* en bas de la Modale `6` gabarits sans cliquer d'abord sur le bouton interne *Enregistrer la récurrence*, la règle reste perdue.
- **Piste corrective :**
  - Émettre `{ facetKey: 'recurrences', value: facet, briqueId: 'recurrences', rule, facet }` depuis `recurrences/index.ts` (et refléter aussi les changements live ou sur `validate`/sauvegarde), et dans `carnetEditorAndNotice.ts` résoudre le `facetKey` par repli `change.facetKey ?? change.briqueId` (`change.value ?? change.facet`).
  - Ajouter un test d'intégration bout-en-bout dans `carnet1CoreFlow.test.ts` prouvant la persistance SQLite de `facets.recurrences.rule` via la Modale `6` gabarits.

### `P0.2` — `dueUtcMs`, `startUtcMs` et `endUtcMs` jamais calculés à la sauvegarde de la Modale `6` gabarits
- **Fichier & lignes :** `src/renderer/carnetEditorAndNotice.ts:118-132, 147-155`.
- **Cause & risque concret :**
  - `saveCarnetEditorDraft` crée/met à jour les fiches avec `dueLocal`, `startLocal`, `endLocal` et `timezone`, mais laisse `dueUtcMs`, `startUtcMs` et `endUtcMs` à `null` (en création) ou inchangés/périmés (en édition) sans jamais appeler `localIsoToUtcMs(...)` (`src/compute/dateTimeMath.ts`).
  - Conséquence directe : la priorité dynamique `'critique'` en retard (`resolveEffectivePriorityCode`), les tris SQL/RAM par échéance (`due_utc_ms`), le filtrage par période et le déclenchement des rappels (`ReminderScheduler`) ne fonctionnent sur **aucun élément créé ou modifié via la Modale `6` gabarits**.
- **Piste corrective :**
  - Calculer `dueUtcMs`, `startUtcMs` et `endUtcMs` via `localIsoToUtcMs(localIso, draft.timezone)` (en respectant `timeMode`: `date_only` à minuit/fin de journée canonique, `floating` / `zoned` avec le fuseau du draft, et `null` lorsque `timeMode === 'none'` ou date vide) en création comme en mise à jour.
  - Ajouter des tests unitaires & d'intégration vérifiant la persistance des `*UtcMs` et le basculement automatique en `'critique'` pour une échéance passée.

### `P0.3` — Ordre de tri sélectionné dans « Affichage & Filtres » détruit par la Vue Liste
- **Fichier & lignes :** `src/views/list/listViewWbsHelpers.ts:95-98` (`buildVisibleWbsRows`).
- **Cause & risque concret :**
  - `queryBus.queryRecords` retourne les fiches déjà triées selon `sortBy` (`due`, `priority`, `title`, `updated`, `rank`, `facet`) et `sortDirection` (`asc`/`desc`).
  - Mais `buildVisibleWbsRows` exécute systématiquement `roots.sort(compareByRankKey)` et `children.sort(compareByRankKey)` sur chaque liste avant affichage. Tout changement de tri dans le panneau `Affichage & Filtres` est donc **complètement annulé visuellement**.
- **Piste corrective :**
  - Préserver l'ordre d'entrée fourni par `records` (qui reflète le tri actif issu de `QueryBus`) lors de la construction de l'arbre WBS (`roots` et `children` conservent leur ordre d'arrivée ; n'appliquer `compareByRankKey` que si explicitement demandé en mode `rank asc`).
  - Ajouter un test dédié dans `listView.test.ts` (ex. tri par titre `Z -> A` et par échéance) prouvant que la Vue Liste respecte l'ordre reçu tout en préservant l'imbrication parent ➔ enfants.

### `P0.4` — Notice HTML `01-carnet-echeances.html` absente du précache hors-ligne `dist/sw.js`
- **Fichiers & lignes :** `vite.config.ts:208-210` ; `public/sw.js:9-18`.
- **Cause & risque concret :**
  - `public/sw.js` ne code en dur que `./docs/mode-d-emploi.html` dans `CORE_PRECACHE_URLS`, et le plugin Vite de précache (`vite.config.ts:208-210`) ne scanne que `dist/assets/`.
  - Vérification directe dans `dist/sw.js` après `npm run build` : `./docs/notices/01-carnet-echeances.html` est **absente du manifeste de précache**. Hors-ligne au 1ᵉʳ lancement (avant visite préalable), le lien *Ouvrir la notice complète* échoue — en violation directe de `REGLES_PROJET.md §3.4` et `REGLES_CONCEPTION_DEV.md §4.3 / §6`.
- **Piste corrective :**
  - Scanner récursivement `dist/docs/` (tous les `*.html` dont `docs/notices/*.html`) lors de l'injection `SW_PRECACHE_MANIFEST` dans `vite.config.ts` (en dédupliquant avec `CORE_PRECACHE_URLS`) et vérifier la présence de `./docs/notices/01-carnet-echeances.html` dans `dist/sw.js` via `architectureGuard.test.ts` / `test:guard`.

### `P0.5` — Désalignement de clé Option M1 (`categories:<uuidv7>`) dans la Modale `6` gabarits et `DataDictionary`
- **Fichiers & lignes :** `src/renderer/rendererHelpers.ts:236, 253-255, 274-276` ; `src/i18n/dataDictionary.ts:132`.
- **Cause & risque concret :**
  1. Un Carnet créé depuis le manifeste `#1` active `categories` sous forme instanciée Option M1 (`categories:<uuidv7>`). La brique `categories` lit/écrit `record.facets['categories:<uuidv7>'].categoryIds`.
  2. Or `recordToEditorDraft` (`rendererHelpers.ts:236`) lit uniquement la clé nue `facets.categories?.ids` (ignorant totalement les clés `categories:<uuidv7>`), et `draftToFacets` (l. 274–276) recopie `draft.categoryIds` sous la clé nue `next.categories = { ids: ... }` (et ne l'efface jamais quand vide), créant une double source de vérité incohérente et perdant les catégories existantes à la réouverture de la Modale `6` gabarits.
  3. Dans `src/i18n/dataDictionary.ts:132`, le filtrage `!enabledBriques.has(entry.briqueId)` compare les clés brutes `categories:<uuidv7>` à `'categories'`, masquant à tort les entrées du dictionnaire de données pour toute brique instanciée Option M1.
- **Piste corrective :**
  - Résoudre la clé d'instance active (`categories:<uuidv7>` si présente dans `space.enabledModules`, sinon `'categories'`) dans `recordToEditorDraft` et `draftToFacets` (en lisant `categoryIds` avec repli legacy `ids`, et en mettant à jour la clé canonique sans polluer de clé nue en double).
  - Dans `dataDictionary.ts`, normaliser les préfixes de `enabledBriques` (`parseBriqueModuleKey` ou split avant `':'`) avant le contrôle d'appartenance.
  - Ajouter des tests de non-régression dans `carnet1CoreFlow.test.ts` et `elementEditorModal.test.ts`.

### `P0.6` — Purge définitive en Corbeille (`onPurgeRecord`) sans double confirmation utilisateur
- **Fichier & lignes :** `src/renderer/rendererWorkspaceCycle.ts:444-454`.
- **Cause & risque concret :**
  - Cliquer sur *Supprimer définitivement* dans la Corbeille appelle directement `commandBus.dispatch({ kind: 'record.purge', recordId, confirmedDoubleCheck: true })` avec **`confirmedDoubleCheck: true` codé en dur**, sans jamais afficher la boîte modale de double confirmation (`openConfirmDialog({ destructive: true, doubleConfirm: true })`).
  - Un clic accidentel détruit irréversiblement la fiche en SQLite sans filet de sécurité (`REGLES_CONCEPTION_DEV.md §4.1`, `REGLES_UI.md`).
- **Piste corrective :**
  - Ouvrir `openConfirmDialog({ ..., destructive: true, doubleConfirm: true, stack, doc, i18n })` avant d'émettre `record.purge` ; n'envoyer `confirmedDoubleCheck: true` que si l'utilisateur confirme explicitement les 2 étapes.
  - Ajouter un test négatif dans `universalRenderer.test.ts` (annulation de la confirmation = `0` dispatch `record.purge`) et un test positif (confirmation validée = purge exécutée).

---

## 3. Bogues Fonctionnels, Zéro Trace, Visuels & Accessibilité (`P1.1` à `P1.8`)

### `P1.1` — Fuites « Zéro Trace » sur `recurrences` et réglages Carnet (Modale 3 Tab 2)
- **Fichiers & lignes :** `src/views/list/listViewRowRenderer.ts:350-358` ; `src/ui-kit/viewFiltersSections.ts:296-306` ; `src/ui-kit/modalCarnetBaseTabs.ts:32, 164-183`.
- **Constats :**
  1. `listViewRowRenderer.ts` rend le badge récurrence dès que `facets.recurrences` existe, même si le module `recurrences` est désactivé sur le Carnet.
  2. `viewFiltersSections.ts` affiche toujours la case *Afficher les récurrences* même lorsque `recurrences` n'est pas dans `enabledModules`.
  3. `modalCarnetBaseTabs.ts` inclut `'critique'` dans `PRIORITY_SELECT_CODES` (alors que `'critique'` est strictement dynamique/automatique en retard selon `I.1`), et affiche `default_priority`, `default_duration` et `hide_recurrences` même quand les briques `priorites`, `durees` ou `recurrences` sont désactivées.
- **Piste corrective :** Conditionner strictement chaque élément DOM sur l'activation effective du module correspondant (`hasEnabledModulePrefix`) et retirer `'critique'` de `PRIORITY_SELECT_CODES`.

### `P1.2` — Montage orphelin des `5` briques sous la Vue Liste + collision des sessions singletons *(confirmé visuellement en recette navigateur)*
- **Fichiers & lignes :** `src/renderer/carnetViewHost.ts:304-331` ; `src/briques/{priorites,durees,recurrences,planification-capacite}/index.ts` (`activeSession` au niveau module).
- **Constats :**
  1. `carnetViewHost.ts:304-331` monte systématiquement les `5` briques (`priorites`, `durees`, `categories`, `recurrences`, `planification-capacite`) dans un conteneur sous la Vue Liste **sans `record` ni `records`** : l'utilisateur voit un formulaire complet de récurrence (*Enregistrer la récurrence / Annuler*), des champs *Durée prévue / réelle*, un sélecteur *Priorité* orphelin et un bandeau *Charge du jour : 0 / 5* toujours figé à `0` même après création de fiches.
  2. Quatre briques stockent `let activeSession` en variable globale de module : ouvrir puis fermer la Modale `6` gabarits (qui monte ces mêmes briques) **écrase et démonte silencieusement** le slot du workspace !
- **Piste corrective :** *soumis à l'Arbitrage 1* — ne monter dans le slot workspace que les briques à portée *vue/Carnet* (ex. `planification-capacite` alimenté par les `records` réels du Carnet) et réserver les briques à portée *élément* (`priorites`, `durees`, `categories`, `recurrences`) à la Modale `6` gabarits / Modale 3 ; et remplacer le singleton module `activeSession` par un `WeakMap<HTMLElement, Session>` (ou `Map<HTMLElement, Session>`) pour supporter plusieurs montages simultanés sans collision.

### `P1.3` — Coutures fonctionnelles incomplètes (`Affichage & Filtres`, Vue Liste `'critique'`, Modale `6` gabarits)
- **Fichiers & lignes :** `src/renderer/carnetViewHost.ts:354-374` ; `src/views/list/listViewRowRenderer.ts:370-379` ; `src/renderer/carnetEditorAndNotice.ts:177-196` ; `src/renderer/rendererWorkspaceCycle.ts:407-422` ; `src/renderer/rendererShellActions.ts:50-67`.
- **Constats :**
  1. `carnetViewHost.ts` ne transmet jamais `categoryOptions` à `createViewFiltersAndZoomPanel` : la section Catégories du panneau `Affichage & Filtres` affiche toujours *Aucune catégorie définie* même quand le Carnet en possède (constaté en recette).
  2. `listViewRowRenderer.ts` affiche `rec.priorityCode` brut sans résoudre la priorité dynamique `'critique'` pour un élément en retard (`dueUtcMs < now` & statut actif, y compris si `priorityCode === null`) ni résoudre le libellé d'une `customPriorityId`.
  3. L'ouverture de la Modale `6` gabarits (`carnetEditorAndNotice.ts`, `rendererWorkspaceCycle.ts`, `rendererShellActions.ts`) ne câble pas `customStatuses`, `customPriorities`, `categoryOptions`, `onEvaluateCapacity`, `descendantIds`, `links` ni `onDelete` (pas de mise à la Corbeille depuis l'éditeur), et `rendererShellActions.ts` omet en plus `customFields` et `parentCandidates`.
- **Piste corrective :** Extraire les catalogues (`customStatuses`, `customPriorities`, `categoryOptions`, `customFields`) depuis `space.payload` via un helper partagé de `rendererHelpers.ts`, les relayer au panneau Filtres, à la Vue Liste (avec résolution dynamique `'critique'`) et à la Modale `6` gabarits (avec `onEvaluateCapacity`, `descendantIds` et `onDelete`).

### `P1.4` — Défauts visuels confirmés en recette navigateur (`[hidden]` CSS et bouton Notice v1)
- **Fichiers & lignes :** `src/theme/base.css:797` (et bloc `.cami-editor-accordion-count`) ; `src/renderer/templateRegistry.ts:242`.
- **Constats (observés directement sur les captures Chromium) :**
  1. `.cami-callout-explain { display: flex; }` (et les pastilles compteurs d'accordéon) écrasent l'attribut HTML natif `hidden` faute de règle `[hidden] { display: none !important; }` : la Modale `6` gabarits affiche **2 bandeaux orange vides** en permanence ainsi que des contours de pastilles vides sur chaque accordéon à `0`.
  2. Le bouton *Fermer* de la modale Notice (`templateRegistry.ts:242`) utilise les anciennes classes v1 `'btn-action btn-action-primary'` absentes de `base.css`, rendant un bouton gris natif non stylé.
- **Piste corrective :** Ajouter `[hidden] { display: none !important; }` en socle dans `src/theme/base.css` et remplacer `'btn-action btn-action-primary'` par `'cami-btn cami-btn--primary'` dans `templateRegistry.ts:242`.

### `P1.5` — Décalage de date UTC vs locale dans `planification-capacite`
- **Fichier & lignes :** `src/briques/planification-capacite/index.ts:235`.
- **Cause & risque concret :** `new Date(nowFn()).toISOString().slice(0, 10)` calcule la date du jour en **UTC** au lieu de l'heure locale : en `Europe/Paris` (UTC+1 / UTC+2), entre `00:00` et `01:59` locale, la capacité du jour affiche la veille.
- **Piste corrective :** Utiliser les composantes locales (`getFullYear()`, `getMonth() + 1`, `getDate()`) ou le helper canonique de `dateTimeMath.ts` et ajouter un test dédié à un horodatage `23:30 UTC` (`01:30` Paris J+1).

### `P1.6` — Lacunes de `fieldRegistry.ts` (`renderEdit`, `renderRead`, allowlist URL & i18n)
- **Fichier & lignes :** `src/ui-kit/fieldRegistry.ts:73-76, 117-190`.
- **Constats :**
  1. `validateUrl` n'emploie qu'une liste noire partielle (`javascript:`, `data:`, `file:`) au lieu d'une allowlist stricte `http:` / `https:` (laissant passer `vbscript:`, `blob:`, `ftp:`, etc.) et retourne un texte français en dur `'Protocole non autorisé'`.
  2. `renderEdit` retombe sur `<input type="text">` pour `number`, `date`, `datetime` et `multi_select` ; `renderRead` n'appelle pas `formatFieldValue`.
- **Piste corrective :** Passer `validateUrl` en allowlist stricte (`protocol === 'http:' || protocol === 'https:'`) avec message via `i18n.t(...)`, supporter les types d'inputs natifs (`number`, `date`, `datetime-local`, cases `multi_select`) dans `renderEdit` et déléguer le formatage de `renderRead` à `formatFieldValue`.

### `P1.7` — Rétention d'écouteurs DOM, focus clavier & cas limites éditeur/briques
- **Fichiers & lignes :** `src/views/list/index.ts:89, 256-332` ; `src/briques/recurrences/index.ts:397-417` ; `src/ui-kit/viewFiltersAndZoomPanel.ts:276-317` ; `src/ui-kit/elementEditorSections.ts:238` ; `src/ui-kit/elementEditorModal.ts:264-271` ; `src/ui-kit/elementEditorFields.ts:169-170`.
- **Constats :**
  1. `src/views/list/index.ts` crée un unique `AbortController` au `mount()` et rattache de nouveaux écouteurs à chaque `render()` sans réinitialiser de contrôleur de rendu, retenant les références de listeners entre rendus jusqu'au `unmount()`.
  2. `recurrences/index.ts` (`completeBtn` / `detachBtn`) n'a ni verrou `inFlight` anti-double-clic ni remontée d'erreur si le `CommandBus` refuse l'action.
  3. `viewFiltersAndZoomPanel.ts` (`open()`) ne déplace pas le focus clavier dans la boîte de dialogue (gênant au clavier / lecteur d'écran).
  4. `elementEditorSections.ts:238` laisse l'accordéon `recurrences` fermé même quand une règle existe ; `elementEditorModal.ts:264-271` n'applique pas le plafond `B1` `MAX_DURATION_MINUTES` (`525 600` min = `365` j) ; `elementEditorFields.ts:169-170` passant `timeMode` à `date_only` conserve l'ancienne chaîne datetime dans `draft` alors que `<input type="date">` s'efface visuellement.
- **Piste corrective :** Utiliser un `renderAbort` renouvelé à chaque `render()` dans `list/index.ts` ; ajouter `inFlight` + retour d'erreur dans `recurrences/index.ts` ; focaliser le 1ᵉʳ contrôle focusable dans `viewFiltersAndZoomPanel.open()` ; ouvrir automatiquement l'accordéon `recurrences` lorsqu'une règle existe, borner les durées à `525 600` min et tronquer `YYYY-MM-DD` lors du passage en `date_only`.

### `P1.8` — Notice HTML `01-carnet-echeances.html` : priorités inexactes & contraste WCAG AA en thème `leger`
- **Fichier & lignes :** `public/docs/notices/01-carnet-echeances.html:44-55, 205`.
- **Constats :**
  1. La ligne 205 présente `Critique` comme un niveau manuel, omet `Super Critique` et `Non prioritaire`, et ne mentionne pas le basculement automatique en retard.
  2. Le thème `leger` (l. 44–55) utilise `#ffffff`/`#fafafa` et `#71717a` sur `#f4f4f5` (contraste `~4,3:1 < 4,5:1` WCAG AA) au lieu de la palette pierre/lin conforme à `REGLES_UI.md §2.2`.
- **Piste corrective :** Aligner les tokens CSS du thème `leger` de la notice sur `src/theme/tokens.css` (contraste `>= 4,5:1`) et corriger la description des priorités (niveaux manuels + `'critique'` automatique en retard).

---

## 4. Hygiène, Seuils Préventifs & Polish (`P2.1` à `P2.4`)

### `P2.1` — Seuils préventifs (`> 450` l. / `> 22 Ko`), `architectureGuard.test.ts` (`1 482 / 1 500` l.) & reliquat mort
- **Fichiers :**
  - `src/__tests__/architectureGuard.test.ts` : **`1 482` l.** (à **`18` lignes** du plafond dur `1 500` l. !).
  - `src/briques/priorites/index.ts` (`570` l.), `src/renderer/rendererWorkspaceCycle.ts` (`526` l.), `src/briques/recurrences/index.ts` (`469` l.), `src/briques/durees/index.ts` (`467` l.), `src/renderer/shellModalsBridge.ts` (`22 098` o).
  - `src/__tests__/architectureCompactionGuard.ts:53` : conserve encore l'entrée legacy morte `'src/ui-kit/zoomPanelAndPinch.ts'` (alors que ce fichier ne fait que `308` l.).
- **Piste corrective :** *soumis à l'Arbitrage 2* — extraire dès maintenant une partie des tests `4.1b` hors de `architectureGuard.test.ts` (vers un `architectureGuardDist.test.ts` ou similaire), retirer l'entrée morte de `architectureCompactionGuard.ts`, et scinder préventivement `priorites/index.ts` (`570` l.) et `rendererWorkspaceCycle.ts` (`526` l.).

### `P2.2` — Avertissement Vite 8 JSON & empreinte `SW_BUILD_REVISION` incomplète
- **Fichiers :** `src/appEntry.ts:75` ; `vite.config.ts:44`.
- **Constats :** Vite 8 émet un avertissement au build car `import('../templates/01-carnet-echeances.json')` n'inclut pas `{ with: { type: 'json' } }` ; et `SW_BUILD_REVISION` dans `vite.config.ts:44` ne hashe ni les `.json` (`src/templates/`, `src/i18n/`) ni `public/docs/`, risquant une invalidation de cache SW manquée après modification d'une notice ou d'un manifeste.
- **Piste corrective :** Ajouter `{ with: { type: 'json' } }` dans `src/appEntry.ts:75` et inclure `.json` + `public/docs/` dans le calcul de `SW_BUILD_REVISION`.

### `P2.3` — Transfert inter-Carnets (`preparerDestinationAvantTransfert`) incomplet sur `priorites` et `categories`
- **Fichiers :** `src/briques/priorites/index.ts` ; `src/briques/categories/index.ts`.
- **Constat :** `preparerDestinationAvantTransfert` vérifie le module mais ne copie pas dans `targetSpace.payload` les définitions de priorités personnalisées (`customPriorityId`) ni les entrées du catalogue de catégories référencées par les fiches déplacées.
- **Piste corrective :** Dupliquer de manière idempotente dans `targetSpace.payload` les définitions manquantes référencées par les fiches transférées (avec tests unitaires associés).

### `P2.4` — Fallbacks français hors `t()` & polish UI mineur
- **Fichiers :** `src/renderer/templateRegistry.ts:218, 233` (textes de repli français en dur), `getDataDictionaryEntries` des `5` briques (libellés/descriptions français en dur au lieu de clés `i18n`), superposition visuelle mineure du toast `Undo` au-dessus du pied du panneau `Affichage & Filtres` (`z-index`), et redondance visuelle du bouton *Affichage & Filtres* affiché deux fois à l'écran (barre d'outils d'en-tête + barre du Carnet).

---

## 5. Dérives Documentaires & Wording (`D.1` à `D.3`)

- **`D.1` — Wording d'accueil `E.2` (`src/i18n/fr.json:238-239` vs `REGLES_UI.md §5.3`) :** *soumis à l'Arbitrage 3* — les clés `first_run.subtitle` / `first_run.privacy_note` actuelles paraphrasent légèrement le texte acté dans `REGLES_UI.md §5.3`.
- **`D.2` — Libellés de priorités (`src/i18n/fr.json` vs `REGLES_CONCEPTION_DEV.md §4.1 / I.1`) :** *soumis à l'Arbitrage 4* — `fr.json` affiche `Importante` / `Urgente` / `Super` là où `I.1` et `REGLES_CONCEPTION_DEV.md §4.1` indiquent `Important` / `Urgent` / `Super Critique` (et deux anciennes clés non utilisées `brique.etats.label` / `brique.finances.label` subsistent).
- **`D.3` — `/REPRISE_TRAVAIL.md` & `/ARCHITECTURE_MAP.md` :** `/REPRISE_TRAVAIL.md` pointe encore sur la clôture `4.1a` et l'en-tête métriques de `/ARCHITECTURE_MAP.md` sera à resynchroniser en Étape 5 (`STATUT: INACTIF`, totaux finaux de tests/gardes et modules scindés).
- *Contrôle `/REGLES_PROJET.md §2.0` :* ce rapport est un état des lieux ponctuel de fin de sous-tranche ; aucun ajout aux listes de lectures obligatoires ni modification de `/REGLE_SYSTEME_AI_STUDIO.md` n'est requis.

---

## 6. Propositions d'Arbitrage, Choix Techniques & Protocole de Reprise en Chat Vierge

### 6.1. Options proposées

- **Option A — Assainissement complet (recommandée) :** `P0.1–P0.6` + `P1.1–P1.8` + `P2.1–P2.4` + `D.1–D.3` + tests unitaires et d'intégration de régression + recette navigateur desktop & mobile post-correctifs. Rend le Carnet `#1` véritablement utilisable, propre visuellement et conforme hors-ligne avant d'ouvrir `4.2`.
- **Option B — Critique `P0` + majeurs visuels/coutures `P1` :** `P0.1–P0.6` + `P1.1`, `P1.2`, `P1.3`, `P1.4`, `P1.5` + `D.3` + tests majeurs `P0`/`P1` + recette navigateur (reporte `P1.6–P1.8`, `P2.1–P2.4`, `D.1–D.2`).
- **Option C — À la carte par IDs :** sélection libre des identifiants souhaités (ex. `P0.1–P0.6, P1.1–P1.5, P2.1, P2.2, D.3`).
- **Option D — Report en chat vierge :** conserver cet état des lieux sauvegardé, pousser sur GitHub, et exécuter l'Étape 5 dans un nouveau chat vierge.

### 6.2. Choix techniques à arbitrer (`1` à `4`)

1. **Arbitrage 1 (`P1.2` — Portée des briques affichées dans le workspace sous la Vue Liste) :**
   - **`1A` (Recommandé) :** Ne monter dans le bandeau/slot workspace que les briques à portée *Carnet/vue* (`planification-capacite` alimenté par les vrais `records` du Carnet) ; réserver les briques à portée *élément* (`priorites`, `durees`, `categories`, `recurrences`) à la Modale `6` gabarits et aux réglages Carnet (Modale 3) + rendre toutes les briques multi-instances sûres (`WeakMap` au lieu du singleton module).
   - **`1B` :** Conserver un tiroir repliable dédié *Outils du Carnet* fermé par défaut (pour `planification-capacite` + gestion rapide des catégories du Carnet), sans jamais afficher `priorites`/`durees`/`recurrences` hors d'une fiche.
2. **Arbitrage 2 (`P2.1` — Scissions préventives dès maintenant) :**
   - **`2A` (Recommandé) :** Scinder `architectureGuard.test.ts` (`1 482 / 1 500` l.), `src/briques/priorites/index.ts` (`570` l.) et `src/renderer/rendererWorkspaceCycle.ts` (`526` l.) dès l'Étape 5 + nettoyer le reliquat `zoomPanelAndPinch.ts`.
   - **`2B` :** Scinder uniquement `architectureGuard.test.ts` (urgence `18` l.) et reporter les scissions applicatives `> 450` l. à `4.2`.
3. **Arbitrage 3 (`D.1` — Texte d'accueil `E.2` dans `src/i18n/fr.json`) :**
   - **`3A` (Recommandé) :** Aligner strictement `fr.json` sur la formulation canonique de `REGLES_UI.md §5.3`.
   - **`3B` :** Conserver la formulation actuelle de `fr.json` (plus courte et déjà validée en capture).
4. **Arbitrage 4 (`D.2` — Libellés de priorités `I.1`) :**
   - **`4A` (Recommandé) :** Aligner `fr.json` (et la notice `01-carnet-echeances.html`) sur `REGLES_CONCEPTION_DEV.md §4.1 / I.1` (`Faible`, `Normal`, `Important`, `Urgent`, `Critique`, `Super Critique`, `Non prioritaire`).
   - **`4B` :** Conserver les formes féminines actuelles (`Faible`, `Normale`, `Importante`, `Urgente`, `Critique`, `Super`) et simplement corriger la notice `01` en cohérence.

### 6.3. Avis synthétique sur une délégation éventuelle à `Helium` (si `Option D` est choisie)

Cet assainissement touche **`6` coutures transverses multi-modules** (`briques` ⇄ `ui-kit` ⇄ `views/list` ⇄ `renderer` ⇄ `theme/base.css` ⇄ `vite.config.ts`/`sw.js`), le **refactoring de `4` singletons `activeSession`** (`P1.2`), le **câblage complet des catalogues dans l'éditeur et la Vue Liste** (`P0.5`, `P1.3`) et **une recette visuelle Chromium desktop + mobile** à revalider après correctifs. Une exécution par **`Neon` (Mode Max)** reste nettement plus fiable ; une délégation à `Helium` en `Option D` ne serait envisageable qu'en la découpant strictement en `3` micro-passes ultra-cadrées (`<= 5` fichiers chacune) une fois les arbitrages `1..4` tranchés.

### 6.4. Protocole & bloc standard de reprise en chat vierge (`Option D`)

> **Arbitrage validé :** **`Option D` (plan standard `Neon`, Mode Max)** · **`Option A` complète (recommandée)** (`P0.1–P0.6` + `P1.1–P1.8` + `P2.1–P2.4` + `D.1–D.3` + tests unitaires/intégration `P0`/`P1` + recette navigateur desktop & mobile) · **Arbitrages techniques recommandés `1A + 2A + 3A + 4A`**.
> Poussez d'abord ce fichier sur GitHub, ouvrez un **nouveau chat vierge (`Neon`, Mode Max)** et collez directement le bloc prêt à l'emploi ci-dessous :

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT DAG : Assainissement transverse Sous-tranche 4.1b (Étape 5 de l'audit Prompt 14)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Exécute l'Étape 5 (Implémentation directe après validation) de l'audit sauvegardé dans `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1b.md` selon mon arbitrage validé ci-dessous :
▸ Périmètre validé : Option A complète (`P0.1–P0.6` + `P1.1–P1.8` + `P2.1–P2.4` + `D.1–D.3` + tests unitaires/intégration `P0`/`P1`) + Arbitrages techniques recommandés `1A + 2A + 3A + 4A`

CONSIGNES IMPÉRATIVES
1. Lis intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1b.md`.
2. Applique directement les correctifs et tests unitaires/intégration (`P0`/`P1`) du périmètre validé en micro-passes chirurgicales courtes (`<= 5-6` fichiers par passe avec suivi `/REPRISE_TRAVAIL.md` si multi-passes, respect strict du DAG, des plafonds `<= 600` l. / `<= 26 Ko` et de `REGLES_CONCEPTION_DEV.md §6`).
3. Exécute dans l'ordre strict (commandes bornées `timeout -k 3 <N>s`) : `npm run lint`, `npm test`, `npm run check-version`, `npm run build`, `npm run test:guard` (sur `dist/`), puis une recette navigateur réel Chromium (`desktop 1280×800` + `mobile 390×844`, `playwright-cli close-all` avant et après, `0` erreur console) si l'UI ou le câblage a été modifié.
4. Passe `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1b.md` à `✅ APPLIQUÉ`, resynchronise `/ARCHITECTURE_MAP.md` et `/REPRISE_TRAVAIL.md` (`INACTIF`), puis livre le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub sans incrémenter `APP_VERSION`.
````
