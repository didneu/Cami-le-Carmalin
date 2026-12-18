# Audit Complet & État des Lieux — Tranche 3.2 (Habillage, 4 Thèmes WCAG AA, Icônes Clay 3D, `i18n`/`DataDictionary`, Primitives `ui-kit`, Menus `Option M1`, 4 Modales de Portée, Coquille `Option 2A` & Guide v2)

> **Date de l'audit :** `18/12/2026` · **Modèle d'exécution :** `Neon` (Prompt 12 — Audit N+1) · **Version applicative :** `v2.0.0.0` *(inchangée)*
> **Statut de l'audit :** **`✅ APPLIQUÉ` (`18/12/2026` — Option A complète + Arbitrages `1A` & `2A`)** — Tous les constats `P0.1`–`P0.5`, `P1.1`–`P1.9`, `P2.1`–`P2.3` et `D.1`–`D.3` ont été corrigés, vérifiés (`npm run lint` PASS, `125/125` tests PASS, `npm run check-version` PASS `v2.0.0.0`, `npm run build` PASS, recette navigateur Chromium desktop `1440×900` & mobile `390×844` sans erreur console) et documentés.
> **Périmètre audité & assaini :** Prompts `1` à `11` (`Lots 3.2.1` à `3.2.10`) — `src/theme/*`, `src/i18n/*`, `src/ui-kit/*`, `src/appEntry.ts` (`111` l.), `scripts/syncVersion.ts`, `index.html`, `public/docs/mode-d-emploi.html`, `src/__tests__/helpers/domTestHarness.ts` et les 10 suites de tests Tranche 3.2.

---

## Table des matières

- **1. Verdict Exécutif, Contrôles Automatisés & Bilan Prompt par Prompt (`1` à `11`)** — *Portée : résultats des 4 commandes officielles (`lint`, `test`, `check-version`, `build`), conformité aux invariants (`DAG`, sécurité, vocabulaire, plafonds modulaires) et synthèse par lot `3.2.1`–`3.2.10`*
  - 1.1. Résultats des contrôles automatisés et métriques de volumétrie
  - 1.2. Conformité aux invariants transverses (`§3` & `REGLES_UI.md`)
  - 1.3. Bilan détaillé par prompt (`Prompts 1 à 11`)
- **2. Anomalies Critiques & Bogues Fonctionnels (`P0.1` à `P0.5`)** — *Portée : défauts bloquants ou cassant l'expérience réelle en navigateur (popovers invisibles sous `overflow: hidden`, course async `history.back()`, câblage `appEntry.ts`, `touchmove` passif, rollback Modale 2)*
- **3. Faiblesses, Incohérences, Cas Limites & Tests Manquants (`P1.1` à `P1.9`)** — *Portée : styles CSS manquants dans `base.css`, `doc?: Document` sur primitives de base, bogues `actionBar.ts`, lacunes `i18n`/hardcodés, validations Modales 1–4, `DataDictionary` multitable/purge, sécurité URL/`syncVersion`, cas limites et couverture de tests*
- **4. Lourdeurs, Duplications & Dette Évitable (`P2.1` à `P2.3`)** — *Portée : volumétrie `domTestHarness.ts`, helpers dupliqués/double `render()`, micro-détails CSS et cycle de vie*
- **5. Dérives Documentaires à Resynchroniser (`D.1` à `D.3`)** — *Portée : décalages d'état entre `/ARCHITECTURE_MAP.md`, `/Nouveaux_Prompts.md`, `Reflexion_Generalisation_Agendas_Universels.md` et `Strategie_Reimplantation_FromScratch_Mere_Declarative.md`*
- **6. Options d'Arbitrage, Choix Techniques & Protocole de Reprise en Chat Vierge** — *Portée : options A/B/C/D, 2 choix techniques à trancher et bloc de message prêt à copier pour exécution directe en chat vierge*

---

## 1. Verdict Exécutif, Contrôles Automatisés & Bilan Prompt par Prompt (`1` à `11`)

**Verdict global : Architecture saine, typage strict vert et 100 % des tests actuels passants (`119/119`), MAIS plusieurs défauts réels en navigateur (`P0.1`–`P0.5`) et une dette de styles CSS (`P1.1`) doivent impérativement être assainis avant de passer à la Tranche `3.3`.**
Le socle respecte parfaitement les invariants structurels (`0` framework UI, `0` Tailwind, `0` couleur hors `src/theme/`, `0` `window.alert`/`confirm`/`open`, `0` emoji `🗑️`, `0` vocabulaire interdit « tâche » / « Santé », `0` violation DAG, tous les modules applicatifs `<= 600` l. et `appEntry.ts` à `99` l.). En revanche, le harnais DOM purement synchrone (`domTestHarness.ts`) et l'absence de rendu CSS réel en tests Node ont masqué des défauts majeurs qui apparaissent immédiatement dans un navigateur (popovers d'en-tête complètement clippés hors écran, course asynchrone `history.back()` / `pushState()`, `touchmove` passif bloquant le pincement, `viewport` dépourvu de `.cami-data-zone`, et Modales 1–4 en partie non stylées ou non persistées dans `appEntry.ts`).

### 1.1. Résultats des contrôles automatisés et métriques de volumétrie

| Contrôle (ordre strict) | Commande | Statut | Détail mesuré |
| :--- | :--- | :---: | :--- |
| **1. Typage strict + Worker** | `npm run lint` | **PASS** | `0` erreur (`tsconfig.json` strict + `tsconfig.worker.json`) |
| **2. Suite complète & Garde-fou** | `npm test` | **PASS** | **`119 / 119`** tests passants (`0` échec, `4 223 ms`, dont `architectureGuard.test.ts`) |
| **3. Cohérence version** | `npm run check-version` | **PASS** | **`v2.0.0.0`** cohérente (`appEntry`, `package.json`, `metadata.json`, `manifest`, `index.html`, `recordMappers`) |
| **4. Build PWA hors-ligne** | `npm run build` | **PASS** | `vite build` `233 ms` · `dist/index.html` `5,03 Ko` · `CSS` `42,26 Ko` · `JS` `129,95 Ko` · `dist/sw.js` `13,9 Ko` (`SW_PRECACHE_MANIFEST` injecté + `./docs/mode-d-emploi.html` précaché) |

- **Volumétrie des modules applicatifs Tranche 3.2 :** tous conformes au plafond dur `<= 600` l. (max : `modalsCarnetAndShared.ts` `420` l., `headerOptionM1.ts` `419` l., `modalsGlobalAndDevice.ts` `417` l., `progressFeedback.ts` `356` l., `modalStack.ts` `337` l., `actionBar.ts` `332` l., `bannersAndOpfsScreens.ts` `328` l., `notifications.ts` `318` l. ; `src/appEntry.ts` = **`99` l.** `<= 120` l. ; `index.html` = **`34` l.** `< 150` l. ; `public/docs/mode-d-emploi.html` = **`12,8 Ko`** `< 30 Ko`).
- **Volumétrie des tests :** tous `< 1 500` l. (max Tranche 3.2 : `feedbackAndBanners.test.ts` `659` l.). Seul `src/__tests__/helpers/domTestHarness.ts` atteint **`651` l.** (hors contrôle `<= 600` l. du garde-fou, mais supérieur à sa cible interne `<= 420` l. — voir `P2.1`).

### 1.2. Conformité aux invariants transverses (`§3` & `REGLES_UI.md`)

- **DAG étanche & sécurité :** `0` violation DAG, `0` import vers `/reference_historique_v1/`, `0` `eval()` / `new Function()`, `0` `window.alert`/`confirm`/`open`. Seuls 2 usages contrôlés d'`innerHTML` : sprite SVG statique compile-time (`icons.ts:156`) et nettoyage vide `= ''` (`appEntry.ts:36,90`). Un point préventif de validation de schéma URL sur `thumbnailSrc` (`P1.7`).
- **Couleurs, `localStorage`, `scale()`, emoji `🗑️` :** `0` couleur hex/rgb/hsl hors `src/theme/`, `localStorage` cantonné à `src/theme/visualBootCache.ts` (`3` clés strictes, `0` `.clear()`), `scale()` cantonné uniquement à `#brand-logo:hover` (`base.css:194`), `0` emoji `🗑️` dans le DOM et le code UI (`.trash-icon-svg` exclusif).
- **Vocabulaire strict & Zéro Trace :** `0` occurrence visible de « tâche / sous-tâche » ni « Santé » ; les `10` briques socles obligatoires (`MANDATORY_CORE_BRIQUES`) sont masquées hors `devMode: true` ; aucun bouton grisé ni onglet factice (`Ressources partagées` et `Archives` absents avant Étape 5, sélecteur de langue masqué tant que `isLanguageSelectorVisible() === false`).
- **4 Thèmes WCAG AA (`tokens.css`) :** palettes `dark`, `light`, `forest`, `leger` + 8 statuts (dont `archivable` sarcelle `#042f2e`/`#99f6e4`/`#14b8a6` et `#ccfbf1`/`#115e59`/`#0f766e`) et 12 teintes Carnet alignés sur `REGLES_UI.md §2.4`.

### 1.3. Bilan détaillé par prompt (`Prompts 1 à 11`)

| Prompt / Lot | Périmètre | Statut | Points marquants & écarts détectés |
| :---: | :--- | :---: | :--- |
| **Prompt 1 (`3.2.1`)** | `tokens.css`, `base.css`, `print.css` | ⚠️ Partiel | 4 thèmes WCAG AA, `Option 8A`, `print.css` solides, mais `base.css` ne couvre pas les classes introduites ensuite en Lots `3.2.8`–`3.2.9` (`P0.1`, `P1.1`) + détail checkbox `44px` (`P2.3`). |
| **Prompt 2 (`3.2.2`)** | `visualBootCache.ts`, `themeController.ts`, `domTestHarness.ts` | ⚠️ Partiel | Micro-cache `<= 3` clés et zoom dissocié solides ; écriture par défaut inutile au boot vierge (`P2.3`), `MockHistory.back()` synchrone (`P0.2`/`P1.9`), harnais à `651` l. (`P2.1`). |
| **Prompt 3 (`3.2.3`)** | `clay3dSymbols.ts`, `icons.ts` | ✅ Conforme | `73` icônes Clay 3D (`1B`–`72B` + `73B`) + `4` symboles système (`#brand-logo`, `.trash-icon-svg`, récurrence + exception), sprite idempotent, repli défensif. |
| **Prompt 4 (`3.2.4`)** | `fr.json`, `i18n.ts`, `dataDictionary.ts` | ⚠️ Partiel | Pluriels/interpolation/`Intl` propres ; clés `tier.*` et `fieldType.*` manquantes dans `fr.json` (`P1.4`), collision CSV multitable et purge Carnet/champ manquantes dans `dataDictionary.ts` (`P1.6`). |
| **Prompt 5 (`3.2.5a`)** | `button.ts`, `badge.ts`, `card.ts` | ⚠️ Partiel | Variantes, `ButtonLabelMode`, 8 statuts propres ; `doc?: Document` manquant sur les 3 primitives (`P1.2`), libellés récurrence en dur (`P1.4`), `thumbnailSrc` sans garde schéma URL (`P1.7`). |
| **Prompt 6 (`3.2.5b`)** | `field.ts`, `fieldRegistry.ts`, `actionBar.ts` | ⚠️ Partiel | `15` `FieldType` et préservation `selectedIds`/`expandedIds` conformes ; 3 bogues dans `actionBar.ts` (`P1.3`), chaînes en dur et helper mort `nVal` (`P1.4`, `P2.2`). |
| **Prompt 7 (`3.2.6`)** | `modalStack.ts`, `modal.ts`, `confirmDialog.ts` | ⚠️ Partiel | Z-index, FocusTrap, `Ctrl+S`, double confirmation propres ; course asynchrone `history.back()`/`pushState()` en navigateur réel (`P0.2`), libellés en dur `confirmDialog.ts` (`P1.4`), `scopeBadgeCtrl` non démonté (`P2.3`). |
| **Prompt 8 (`3.2.7`)** | `notifications.ts`, `progressFeedback.ts`, `bannersAndOpfsScreens.ts` | ⚠️ Partiel | Anti-clignotement `250 ms`, lisseur `rAF`, 4 niveaux `4B`, 3 écrans OPFS propres ; `deferredWhileModalOpen` bloquant dans `bannersAndOpfsScreens.ts` (`P1.8`), CSS de boutons fermer/blocs OPFS incomplets (`P1.1`). |
| **Prompt 9 (`3.2.8`)** | `headerOptionM1.ts`, `mainMenuDrawer.ts`, `firstRunScreen.ts` | ❌ Bloquant UI | Logique `5A`, `H1`, `6` entrées menu `☰` et 5 clics Mode Dev conformes, mais `.cami-popover-backdrop`/`.cami-popover-panel` sans CSS sont clippés invisibles (`P0.1`) et fermeture tiroir ➔ ouverture modale déclenche la course `history.back()` (`P0.2`). |
| **Prompt 10 (`3.2.9`)** | `zoomPanelAndPinch.ts`, `modalsGlobalAndDevice.ts`, `modalsCarnetAndShared.ts` | ❌ Bogues | Structure 4 portées & 10 briques masquées conformes, mais `touchmove` passif casse le pincement (`P0.4`), annulation Modale 2 ne restaure ni zoom ni `devMode` (`P0.5`), CSS formulaires/teintes/zoom absents (`P1.1`), défauts `submitSave`/Modale 3/4 (`P1.5`). |
| **Prompt 11 (`3.2.10`)** | `appEntry.ts`, `index.html`, `mode-d-emploi.html`, `appShell.test.ts` | ⚠️ Partiel | `index.html` (`34` l.) et Guide v2 (`12,8 Ko`, sans « Santé »/« tâche ») propres ; `appEntry.ts` souffre de `P0.3` (`.cami-data-zone`, sauvegardes perdues, toast Dev Mode intempestif, clics muets) et `mode-d-emploi.html` n'est pas suivi par `syncVersion.ts` (`P1.7`). |

---

## 2. Anomalies Critiques & Bogues Fonctionnels (`P0.1` à `P0.5`)

### `P0.1` — Popovers d'en-tête (`5A`, `H1`, `…`) clippés hors écran et invisibles en navigateur réel
- **Localisation :** `src/ui-kit/headerOptionM1.ts:161–163`, `src/theme/base.css:22, 43`
- **Risque concret :** `.cami-popover-backdrop` et `.cami-popover-panel` n'ont aucune règle CSS dans `base.css`. Comme `html, body` impose `overflow: hidden` et `#cami-root` occupe `100dvh`, tout popover monté dans `doc.body` est rendu sous la ligne de flottaison et **100 % invisible** à l'utilisateur (impossible d'ouvrir le sélecteur de Carnet `5A`, la pastille sécurité `H1` ou le menu `…` sur mobile).
- **Piste corrective :** Ajouter dans `src/theme/base.css` le positionnement fixe et le style complet de `.cami-popover-backdrop` (`position: fixed; inset: 0; z-index: var(--cami-z-popover);`) et `.cami-popover-panel` (surface élevée, bordure, ombre, `max-height`, `overflow: auto`, mise en page des catégories `A1`/`B1` et actions `H1`).

### `P0.2` — Course asynchrone `history.back()` / `history.pushState()` dans `NavigationOverlayStack` (`5C`)
- **Localisation :** `src/ui-kit/modalStack.ts:173–196, 283–288`, `src/ui-kit/mainMenuDrawer.ts:91–94`, `src/ui-kit/modal.ts:144–191`
- **Risque concret :** En navigateur réel, `history.back()` est asynchrone. Lors d'un enchaînement `fermer overlay A ➔ ouvrir overlay B` dans le même tick (ex. clic dans le Menu `☰` pour ouvrir Modale 1/2/4, ou annulation d'un `ConfirmDialog` sur `popstate` dirty suivie de `restoreHistoryIfRefused()`), `pushState(B)` s'exécute avant que le `popstate` de `history.back()` ne survienne, dépilant alors l'entrée de `B` ou cassant le bouton Retour Android `5C`.
- **Piste corrective :** Introduire une gestion déterministe de la pile historique dans `modalStack.ts` (ex. remplacement `replaceState` lors d'une transition atomique ou file sérialisée / différé micro-tâche avec garde d'état `history.state?.camiOverlayId` au lieu d'un simple compteur fragile), et enrichir `MockHistory` d'un mode asynchrone dans les tests pour vérifier la non-régression.

### `P0.3` — Coquille interactive `Option 2A` (`src/appEntry.ts`) : `.cami-data-zone` absent, sauvegardes perdues & toast erroné
- **Localisation :** `src/appEntry.ts:32, 40, 43, 68–78, 85–86`
- **Risque concret :** (1) `viewport` ne porte pas `.cami-data-zone`, rendant `--cami-scale-data` inopérant sur la zone principale ; (2) `applyBootVisualCache()` n'initialise pas `globalPrefs.theme` ni `deviceSettings.density` ; (3) Modale 1 (`onSave: () => {}`) et Modale 2 (`onSave: (s) => notifyDevMode(s.devMode)`) perdent les réglages en mémoire à la réouverture, ne mettent pas à jour l'en-tête (`showUnsecuredBadge`, `buttonLabelMode`) et affichent un faux toast *« Mode Développeur désactivé. »* à chaque sauvegarde ; (4) Modale 4 repart de listes vides à chaque ouverture ; (5) `Connexion`, `Synchronisé`, `Configurer la sécurité…` et `+ Nouveau Carnet` n'ont aucun feedback au clic ; (6) `banners` ne passe pas `isFormModalOpen: () => navigationOverlayStack.hasOpenFormModal()` ; (7) `Ctrl+0` ne resynchronise pas `deviceSettings.zoomPrefs`.
- **Piste corrective :** Maintenir un état local de coquille cohérent (`appEntry.ts` restant `<= 120` l., ou délégué à un micro-helper dédié si besoin), poser `cami-viewport-main cami-data-zone`, ne notifier `devMode` que sur changement réel, synchroniser `header.update(...)`, câbler `isFormModalOpen` et informer proprement les actions Tranche 3.3/4.1.

### `P0.4` — Pincement tactile 2 doigts (`attachDataPinchZoom`) inopérant en navigateur mobile (`touchmove` passif)
- **Localisation :** `src/ui-kit/zoomPanelAndPinch.ts:244, 258–261`
- **Risque concret :** Sans `{ passive: false }` sur `touchmove`, Chrome/Safari/Firefox ignorent `preventDefault()` et déclenchent le zoom navigateur global au lieu de faire varier `--cami-scale-data`.
- **Piste corrective :** Passer `{ passive: false }` sur `touchmove` et `{ passive: true }` sur `touchstart`/`touchend`/`touchcancel` (avec détachement symétrique dans `detach()`).

### `P0.5` — Annulation de la Modale 2 (Appareil) ne restaure ni le zoom ni l'état `devMode`
- **Localisation :** `src/ui-kit/modalsGlobalAndDevice.ts:281, 311, 351, 406`
- **Risque concret :** L'utilisateur modifie le zoom ou bascule `devMode` puis clique **Annuler** : `density` est bien restauré, mais `--cami-scale-data` / `--cami-scale-ui` et le `devMode` notifié via `onToggleDevMode` restent modifiés de manière incohérente.
- **Piste corrective :** Capturer `initialZoomPrefs` et `initialDevMode` à l'ouverture ; sur fermeture `!saved`, appeler `applyZoomPrefs(initialZoomPrefs, doc)` et révoquer `onToggleDevMode(initialDevMode)` si `draft.devMode !== initialDevMode`.

---

## 3. Faiblesses, Incohérences, Cas Limites & Tests Manquants (`P1.1` à `P1.9`)

### `P1.1` — Styles CSS manquants dans `src/theme/base.css` (Modales 1–4, panneau Zoom, 12 teintes, switches, OPFS)
- **Localisation :** `src/theme/base.css` vs classes émises par `modalsGlobalAndDevice.ts`, `modalsCarnetAndShared.ts`, `zoomPanelAndPinch.ts`, `field.ts`, `notifications.ts`, `bannersAndOpfsScreens.ts`, `firstRunScreen.ts`
- **Risque :** Les formulaires des 4 modales, le panneau d'agrandissement dissocié, la grille des 12 pastilles de teintes Carnet (`.cami-tone-picker` / `.cami-tone-swatch` sans couleur !), les lignes de réordonnancement de menus (`.cami-menu-order-row`), l'inspecteur Mode Dev, les switches/cases (`.cami-field-check-row`, `.cami-field-switch`), les boutons de fermeture de toasts/bandeaux et les blocs A/B des écrans OPFS s'affichent sans mise en page dédiée.
- **Piste corrective :** Compléter `src/theme/base.css` en utilisant exclusivement les Design Tokens de `src/theme/tokens.css` (zéro couleur en dur, contrastes WCAG AA, respect de `44×44 px` tactile).

### `P1.2` — Paramètre `doc?: Document` absent des 3 primitives de base (`button.ts`, `badge.ts`, `card.ts`)
- **Localisation :** `src/ui-kit/button.ts:43`, `src/ui-kit/badge.ts:93`, `src/ui-kit/card.ts:35` et leurs appelants
- **Risque :** Tous les composants `ui-kit` acceptant un `doc` personnalisé instancient en réalité leurs boutons/badges sur le `document` global.
- **Piste corrective :** Ajouter `readonly doc?: Document` à `ButtonProps`, `BadgeProps` et `CardProps`, l'utiliser pour `createElement` et `createIconSvg`, et le propager depuis les composants parents.

### `P1.3` — Trois bogues fonctionnels dans `src/ui-kit/actionBar.ts`
- **Localisation :** `src/ui-kit/actionBar.ts:285, 297, 306`
- **Risque :** (1) `expandRecord(id)` sans `title` conserve `activeRecordTitle` de l'élément précédent ; (2) `attachKeydown(true)` s'attache dès la création (fuite d'écouteur si non démonté) au lieu de `mount()` ; (3) `Escape` ne vérifie que `.cami-modal-backdrop, .cami-modal` et ignore `.cami-drawer-backdrop`, `.cami-popover-backdrop` et `navigationOverlayStack.getDepth() > 0` (fermer un tiroir/popover désactive aussi l'élément actif).
- **Piste corrective :** Remplacer `title ?? currentState.activeRecordTitle` par `title`, déplacer `attachKeydown(true)` dans `mount()`, et vérifier `navigationOverlayStack.getDepth() > 0` + `.cami-drawer-backdrop, .cami-popover-backdrop` avant de désactiver `activeRecordId`.

### `P1.4` — Clés `i18n` manquantes (`tier.*`, `fieldType.*`) et libellés français en dur hors `fr.json`
- **Localisation :** `src/i18n/fr.json`, `src/ui-kit/{badge,fieldRegistry,actionBar,confirmDialog,bannersAndOpfsScreens,headerOptionM1,zoomPanelAndPinch,modalsGlobalAndDevice,modalsCarnetAndShared}.ts`
- **Risque :** `tier.{gratuit,plus,complet,expert}` et les 15 clés `fieldType.*` manquent dans `fr.json`. Une cinquantaine de chaînes visibles (explications `H1`, `Connexion`/`Compte connecté`, libellés des Modales 1–4, `Continuer…`, `Voir pour un autre navigateur`, aria-labels zoom, `+ Sous-élément`/`Supprimer`) sont codées en dur, en écart avec `REGLES_PROJET.md §3.1` et bloquant la future bascule 6 langues.
- **Piste corrective :** Ajouter les clés manquantes dans `src/i18n/fr.json` et basculer les libellés visibles et `aria-label` correspondants sur `t(...)`.

### `P1.5` — Validation, ordre `submitSave()` et réinitialisation de formulaires dans Modales 1–4
- **Localisation :** `src/ui-kit/modalsGlobalAndDevice.ts:253–257, 396–398`, `src/ui-kit/modalsCarnetAndShared.ts:148, 230, 279, 334–402`
- **Risque :** (1) `submitSave()` bascule `saved = true; dirty = false` *avant* `await options.onSave(...)` (perte de `dirty`/rollback si `onSave` rejette) ; (2) Modale 3 ignore un nom de Carnet vidé au lieu de signaler une erreur inline via `setError()` et peut afficher un module actif absent de `draft.enabledModuleIds` ; (3) Modale 4 autorise l'ajout de fiches vides, ne vide pas les champs après ajout (risque de doublons par double-clic), laisse `affiliatedEntityIds` toujours vide `[]` et affiche un séparateur `· ` orphelin si `email` est absent.
- **Piste corrective :** Poser `saved = true; dirty = false` uniquement après résolution de `await options.onSave(...)` ; valider `carnet_name` via `setError()` ; synchroniser `enabledModuleIds` à l'initialisation ; valider et réinitialiser les champs d'ajout en Modale 4 (+ sélecteur multi-affiliation optionnel et formatage propre sans séparateur vide).

### `P1.6` — `DataDictionary` : collision de code en export CSV multitable & API de purge incomplète (« Zéro Trace »)
- **Localisation :** `src/i18n/dataDictionary.ts:238–247`
- **Risque :** Sur un Carnet multitable, deux tables portant le même `fieldId` produisent des lignes de légende CSV ambiguës (`[entry.fieldId, ...]` sans `tableId`). L'absence de `purgeCarnetEntries(carnetId)` et `removeEntry(scope, fieldId)` empêche la suppression Zéro Trace hors brique.
- **Piste corrective :** Préfixer le code légende par `${entry.tableId}.${entry.fieldId}` lorsque `entry.tableId` est défini (et `scope.tableId === undefined`), et ajouter `removeEntry` + `purgeCarnetEntries`.

### `P1.7` — Sécurité URL préventive sur `Card.thumbnailSrc` & version non synchronisée dans `mode-d-emploi.html`
- **Localisation :** `src/ui-kit/card.ts:82–86`, `scripts/syncVersion.ts`, `public/docs/mode-d-emploi.html:6, 215, 323`
- **Risque :** (1) `card.ts` affecte `thumbnailSrc` directement à `img.src` sans bloquer `javascript:` ou `data:text/html` ; (2) Lors du prochain `npm run bump-version`, `public/docs/mode-d-emploi.html` restera figé à `v2.0.0.0`.
- **Piste corrective :** Filtrer `thumbnailSrc` sur une liste blanche sûre (`blob:`, `data:image/`, `./`, `/`, `https://`, `http://`) et intégrer `public/docs/mode-d-emploi.html` dans `scripts/syncVersion.ts` (synchro + `check-version`).

### `P1.8` — Cas limites `PermanentBannerStack` (`deferredWhileModalOpen`) et `headerOptionM1` (`+ Nouveau Carnet` en `readOnly`)
- **Localisation :** `src/ui-kit/bannersAndOpfsScreens.ts:177`, `src/ui-kit/headerOptionM1.ts:241`
- **Risque :** (1) Si un bandeau PWA est injecté avec `deferredWhileModalOpen: true`, un appel ultérieur à `refresh()` après fermeture de modale ne le réaffiche jamais ; (2) Masquer `+ Nouveau Carnet` quand le Carnet consulté est `readOnly` bloque un utilisateur disposant pourtant de `canCreateCarnet: true` (voir Arbitrage technique n°1 en §6).
- **Piste corrective :** Traiter `deferredWhileModalOpen === true` comme une demande d'activation du report conditionné par `isFormModalOpen()` (et non un masquage permanent), et découpler `canCreateCarnet` de `activeCarnet.readOnly` selon arbitrage.

### `P1.9` — Lacunes de couverture de tests automatisés
- **Localisation :** `src/__tests__/{appShell,modalAndConfirm,scopeModals,navigationShell,fieldAndActionBar}.test.ts`
- **Risque :** Absence de tests sur : (1) le parcours interactif réel de `mountShell()` (`appEntry.ts`) ; (2) la course asynchrone `history.back()` + `pushState()` (`P0.2`) ; (3) l'option `{ passive: false }` de `touchmove` (`P0.4`) ; (4) le rollback zoom/`devMode` sur annulation Modale 2 (`P0.5`) ; (5) les garde-fous `actionBar.ts` et Modale 3/4 (`P1.3`, `P1.5`).
- **Piste corrective :** Ajouter des tests unitaires dédiés à chaque correctif `P0`/`P1` validé.

---

## 4. Lourdeurs, Duplications & Dette Évitable (`P2.1` à `P2.3`)

- **`P2.1` — `src/__tests__/helpers/domTestHarness.ts` (`651` l.) :** dépasse la cible indiquée dans son commentaire d'en-tête (`<= 420 lignes`), même s'il reste conforme à `architectureGuard.test.ts`. Piste : corriger le commentaire ou compacter/scinder si besoin lors de l'ajout du mode `history.back()` asynchrone.
- **`P2.2` — Duplications de micro-helpers & double `render()` :** `resolveDoc`/`mkEl`/`clampInt` répétés dans 5–6 fichiers `ui-kit`, helper mort `nVal` dans `fieldRegistry.ts:261`, double appel initial `render()` dans `headerOptionM1.ts:396,399` et `firstRunScreen.ts:170,178`. Piste : centraliser `domUtils.ts` léger (`<= 60` l.) ou nettoyer ponctuellement, supprimer `nVal` et éviter le double `render()` au `mount()`.
- **`P2.3` — Micro-détails CSS / boot / cycle de vie :** (a) `applyBootVisualCache()` (`themeController.ts:154`) réécrit les défauts dans `localStorage` même sur démarrage vierge ; (b) `base.css:862` superpose `transition: transform 0.12s linear` au lisseur `rAF` 60 fps ; (c) `base.css:109–123` applique `44×44 px` directement sur `<input type="checkbox|radio">` au lieu de la ligne `.cami-field-check-row` ; (d) `modal.ts:99` ne démonte pas `scopeBadgeCtrl` dans `finalizeClose()`.

---

## 5. Dérives Documentaires à Resynchroniser (`D.1` à `D.3`)

- **`D.1` — `/ARCHITECTURE_MAP.md` (ligne 5) :** affiche encore `Lots 3.2.1–3.2.6 ✅ Exécutés` et *« prête pour les Tranches 3.2 (suite) »* alors que les `11` prompts (`Lots 3.2.1–3.2.10`) sont exécutés.
- **`D.2` — `/Nouveaux_Prompts.md` (lignes 4 & 34) :** bandeau d'avancement encore figé à `Prompts 1 à 6 / 11 ✅ EXÉCUTÉS · Prochain prompt : Prompt 7`.
- **`D.3` — `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md` (§1 lignes 41 & 71) et `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md` (§6 lignes 247–248) :** indiquent encore la Tranche `3.2` arrêtée en fin de `Phases 6–7` (`Prochaine étape : Phase 8`) au lieu de *Tranche 3.2 exécutée / auditée et prête pour la Tranche `3.3`*.

*(Contrôle `/REGLES_PROJET.md §2.0` : ce fichier d'audit étant un instantané de jalon analogue à `Audit_Etat_Situation_Tranche_3_1.md`, il ne crée aucune règle transversale permanente et ne nécessite pas d'ajout dans les listes de lectures obligatoires ni dans `/REGLE_SYSTEME_AI_STUDIO.md`.)*

---

## 6. Options d'Arbitrage, Choix Techniques & Protocole de Reprise en Chat Vierge

### 6.1. Options proposées à votre arbitrage

- **Option A — Assainissement complet (recommandée) :** tous les **`P0` (`P0.1`–`P0.5`)** + tous les **`P1` (`P1.1`–`P1.9`)** + **`P2` (`P2.2`–`P2.3`, et optionnellement `P2.1`)** + resynchronisation documentaire **`D.1`–`D.3`** + tests unitaires associés *(en 2 à 3 micro-passes chirurgicales suivies via `/REPRISE_TRAVAIL.md`, sans bump de version)*.
- **Option B — Critique `P0` + Styles/Tests majeurs :** **`P0.1`–`P0.5`** + **`P1.1`** (CSS réel des modales/zoom/teintes) + **`P1.3`** (`actionBar.ts`) + **`P1.9`** (tests de non-régression `P0`) + **`D.1`–`D.3`**.
- **Option C — À la carte :** sélection libre par identifiants exacts *(ex. `P0.1, P0.2, P0.3, P0.4, P0.5, P1.1, P1.2, P1.4, D.1–D.3`)*.
- **Option D — Différé en chat vierge :** sécurisation immédiate du présent audit sur GitHub, puis reprise ultérieure dans un nouveau chat vierge `Neon` avec le bloc ci-dessous.

### 6.2. Choix techniques à arbitrer (2 points rapides)

1. **`P1.8` — Bouton `+ Nouveau Carnet` dans le sélecteur `5A` lorsqu'un Carnet `readOnly` est ouvert :**
   - *Choix 1A (recommandé) :* piloter `+ Nouveau Carnet` uniquement par `props.canCreateCarnet !== false` (un utilisateur qui consulte un Carnet public en lecture seule peut tout de même créer son propre Carnet privé ; seuls les réglages/écritures du Carnet actif restent masqués).
   - *Choix 1B :* conserver le masquage actuel dès que `activeCarnet.readOnly === true`.
2. **`P1.4` — Centralisation `i18n` des libellés en dur dans les Modales 1–4 :**
   - *Choix 2A (recommandé) :* migrer dès maintenant l'ensemble des libellés visibles manquants (`tier.*`, `fieldType.*`, Modales 1–4, `H1`, `confirmDialog`, `actionBar`) dans `src/i18n/fr.json` pour une Tranche 3.2 100 % propre.
   - *Choix 2B :* n'ajouter maintenant que les clés cassées/référencées (`tier.*`, `fieldType.*`) et différer les libellés internes des Modales 1–4 à l'Étape 5 (`6` langues).

### 6.3. Protocole & bloc prêt à copier pour reprise en chat vierge (`Option D` ou suite après Push)

```text
MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

Lis intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/Audit_Etat_Situation_Tranche_3_2.md`.
J'ai arbitré l'Étape 5 du Prompt 12 (Tranche 3.2) avec le périmètre suivant :
- Option retenue : [Option A / Option B / Option C : lister les IDs P0.x, P1.x, P2.x, D.x]
- Choix techniques : [1A ou 1B] · [2A ou 2B]

Implémente directement les corrections, améliorations et tests unitaires validés en passes chirurgicales courtes (avec suivi `/REPRISE_TRAVAIL.md` si > 3 fichiers, plafonds `<= 600` l. et `appEntry.ts <= 120` l. respectés), puis exécute dans l'ordre `npm run lint`, `npm test`, `npm run check-version`, `npm run build`, passe `/regles-evolutions/Audit_Etat_Situation_Tranche_3_2.md` à `✅ APPLIQUÉ`, resynchronise `/ARCHITECTURE_MAP.md` et `/REPRISE_TRAVAIL.md` (`INACTIF`, prêt pour la Tranche `3.3`), et livre le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub sans incrémenter `APP_VERSION`.
```
