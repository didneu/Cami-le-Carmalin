# Planning d'Exécution Free Tier — Étape 4 · Sous-tranche 4.1b

> **Source :** généré le `21/12/2026` à partir de `/Nouveaux_Prompts.md` (`13` micro-prompts de code `4.1b.1A` à `4.1b.11` + `Prompt 14` Audit `N+1` `[Neon]`).
> **Versionnage :** `APP_VERSION` reste figée à **`v2.0.0.0`** pendant toute la série (aucun bump sans demande explicite).
> **Discipline anti-compaction par défaut :** **« 1 prompt = 1 nouveau chat vierge »** après **Push GitHub** du prompt précédent. Nouveau chat vierge **100 % obligatoire** pour tout changement de compartiment DAG, toute scission/recette UI visuelle et le `Prompt 14` d'audit `[Neon]`.

## Table des matières

- **1. Synthèse de charge & répartition des modèles IA** — *Portée : volume exact des `14` prompts (`3×Flash`, `3×Hydrogen`, `7×Helium` + `1×Neon` Audit `N+1`), durée prudente `4` jours Free Tier sans variante courte risquée*
- **2. Calendrier prudent jour par jour (Sous-tranche `4.1b`)** — *Portée : découpage opérationnel `Jour 1` à `Jour 4` (dont bloc dédié `Prompt 14` Audit `N+1`), modèle IA en tête de ligne, compartiment DAG, vérifications et routine Push GitHub*
- **3. Protocole de transition entre prompts & prévention des blocages** — *Portée : vérifications obligatoires entre chats vierges, tolérance encadrée, bascule `Défaut ➔ Max` en cas d'incident et ouverture de la `Phase 8` de `4.1c`*

---

## 1. Synthèse de charge & répartition des modèles IA

| Indicateur | Valeur retenue (`4.1b`) |
| --- | --- |
| **Micro-prompts de code** | **`13`** (`Prompts 1 à 13` : `4.1b.1A–1B`, `4.1b.2`, `4.1b.3`, `4.1b.4`, `4.1b.5`, `4.1b.6`, `4.1b.7`, `4.1b.8`, `4.1b.9`, `4.1b.10A–10B`, `4.1b.11`) |
| **Audit de clôture** | **`1`** (`Prompt 14` — Audit `N+1` `[Neon]` Mode Max ; pas de `N+2` car `4.1b` ne clôt pas l'Étape 4 entière) |
| **Répartition modèles** | **`3` prompts `[Flash]`** (`Prompts 1, 2, 3`) + **`3` prompts `[Hydrogen]`** (`Prompts 4, 8, 10`) + **`7` prompts `[Helium]`** (`Prompts 5, 6, 7, 9, 11, 12, 13`) + **`1` bloc `[Neon]` Audit `N+1`** (`Prompt 14`) |
| **Cadence Free Tier retenue** | **`4` jours prudents** (`5` prompts en `Jour 1`, `4` prompts/jour sur `Jour 2` et `Jour 3` à forte densité UI/scissions/recette Playwright + `1` bloc dédié final pour l'audit & l'assainissement) |
| **Règle d'hygiène contextuelle** | **`1` prompt = `1` nouveau chat vierge** après Push GitHub (`0` tolérance d'enchaînement sur changement de compartiment DAG, scission majeure ou Audit `[Neon]`) |

---

## 2. Calendrier prudent jour par jour (Sous-tranche `4.1b`)

### Jour 1 — Socle `i18n`/CSS/`UI-Kit`, Template `#1` + Notice HTML & `4` Premières Briques `#1` (`5` prompts : `3×Flash`, `1×Hydrogen`, `1×Helium`)

- [Flash] **Prompt 1 (`4.1b.1A`)** : Socle `i18n` (`E.2` verbatim, `F.3`, `G.3`, `priority.faible`/`none`, `fieldType` `15 ➔ 19`, `DataDictionary`) & jetons CSS `Faible` / séparation échelles (`src/i18n/` + `src/theme/`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `i18nAndDictionary` / `themeAndZoom` ➔ Push GitHub*
- [Flash] **Prompt 2 (`4.1b.1B`)** : `FieldRegistry` (`15 ➔ 19` types), badges `customLabel?` & garde pincement `I.13` sur champ actif (`src/ui-kit/{fieldRegistry,badge,zoomPanelAndPinch}.ts`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + tests UI-Kit ciblés ➔ Push GitHub*
- [Flash] **Prompt 3 (`4.1b.2`)** : Manifeste JSON pur `src/templates/01-carnet-echeances.json`, notice HTML `< 10 Ko` `public/docs/notices/01-carnet-echeances.html`, `src/renderer/templateRegistry.ts` (`Option M1`, `1ʳᵉ` ouverture) & alignement `entitlementGate.ts` — *Nouveau chat vierge ➔ `lint` + `test:guard` + `templateCarnet1` ➔ Push GitHub*
- [Hydrogen] **Prompt 4 (`4.1b.3`)** : Briques optionnelles `#1` `src/briques/priorites/index.ts` & `src/briques/durees/index.ts` (couture réelle `CommandBus` + purge `Option B` ➔ `priority_code = null`, `unmount()` `0 ms`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `briquesPrioritesDurees` ➔ Push GitHub*
- [Helium] **Prompt 5 (`4.1b.4`)** : Briques optionnelles `#1` `src/briques/categories/index.ts` (`Option M1`) & `src/briques/recurrences/index.ts` (`3` limites `RecurrenceEndRule` + pont `CommandBus`, `unmount()` `0 ms`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `briquesCategoriesRecurrences` ➔ Push GitHub*

### Jour 2 — Brique A Capacité, Modale `6` Gabarits, `Affichage & Filtres` & Vue Liste Autonome (`4` prompts UI/logique : `1×Hydrogen`, `3×Helium`)

- [Helium] **Prompt 6 (`4.1b.5`)** : Brique A `src/briques/planification-capacite/{capacityPlannerMath,index}.ts` (jours ouvrés, capacité/jour `.cami-callout-explain`, report auto `auto_report_respecter_capacite_jour` borné `365` j en `1` `CommandBatch` `Undo` atomique) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `briquePlanificationCapacite` ➔ Push GitHub*
- [Helium] **Prompt 7 (`4.1b.6`)** : Modale d'édition d'élément responsive **`6` gabarits** (`src/ui-kit/{elementEditorModal,elementEditorSections}.ts` + grille `6` gabarits `src/theme/{base,print}.css`, bloc essentiel `Choix D1`, `Ctrl+S`, garde *dirty*, Zéro Trace) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `elementEditorModal` ➔ Push GitHub*
- [Hydrogen] **Prompt 8 (`4.1b.7`)** : Panneau **`Affichage & Filtres`** (`src/ui-kit/viewFiltersAndZoomPanel.ts`, popover desktop + `bottom-sheet` mobile `<= 640 px`, recherche `3` voies, bloc zoom visible dès l'ouverture `G.4` + reclassement Catégories de Carnets `A1`/`B1`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `viewFiltersAndZoomPanel` ➔ Push GitHub*
- [Helium] **Prompt 9 (`4.1b.8`)** : Vue Liste autonome `ViewPlugin` (`src/views/list/{index,listViewWbsHelpers}.ts` : WBS pliable `expandedIds`, drag sans poignée + clavier `rank_key`, `5` champs `#1`, `5` états vides `G.3`, Corbeille `.trash-icon-svg`, `touch-action: pan-y`, `unmount()` `0 ms`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `listView` ➔ Push GitHub*

### Jour 3 — Scissions Préventives Legacy, Câblage Paresseux `#1`, Intégration Bout-en-Bout & Recette Playwright (`4` prompts : `1×Hydrogen`, `3×Helium`)

- [Hydrogen] **Prompt 10 (`4.1b.9`)** : Scission préventive Modale 3 (`modalsCarnetAndShared.ts ➔ modalCarnetConfigTabs.ts`, retrait cap legacy `architectureCompactionGuard.ts`, statuts/priorités personnalisés, Brique A, `12` `ALWAYS_ACTIVE_BRIQUE_IDS`, `'etats_personnalises'`, `'list'`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `scopeModals` ➔ Push GitHub*
- [Helium] **Prompt 11 (`4.1b.10A`)** : Scission préventive `UniversalRenderer ➔ carnetViewHost.ts` & allègement `workspaceViewBuilder.ts` (retrait caps legacy, montage paresseux `ViewPlugin`/`BriquePlugin`, `Affichage & Filtres`, Modale `6` gabarits, Notice `1ʳᵉ` ouverture, dissociation `includeTrashed` `G.3`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `universalRenderer` ➔ Push GitHub*
- [Helium] **Prompt 12 (`4.1b.10B`)** : Scission préventive `shellModalsBridge.ts ➔ shellCarnetSettingsMapper.ts` (`G.4` rollback zoom `Pincement ➔ Modale 2 Annuler`, blueprint `#1`, retrait cap legacy) & câblage paresseux `src/appEntry.ts` (`import()` vue/briques/template `#1` + `ReminderScheduler`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `appShell` + `build` ➔ Push GitHub*
- [Helium] **Prompt 13 (`4.1b.11`)** : Suite d'intégration bout-en-bout sans mock `src/__tests__/carnet1CoreFlow.test.ts`, synchronisation `/ARCHITECTURE_MAP.md` (`35–180` l.) & **recette navigateur réel Chromium Playwright** (desktop `1280×800` + mobile `390×844`, `0` erreur console) — *Nouveau chat vierge ➔ `lint` + `npm test` + `check-version` + `build` + `test:guard` + Playwright ➔ Push GitHub*

### Jour 4 — Bloc Dédié Final : Audit Complet `N+1`, Arbitrage & Assainissement de `4.1b` (`1` bloc dédié `[Neon]` Mode Max)

- [Neon] **Prompt 14 (`N+1`)** : Audit complet (lecture seule + recette navigateur réel desktop/mobile), sauvegarde réutilisable dans `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1b.md`, porte d'arrêt arbitrage (`Option A/B/C/D`), puis assainissement validé (ou ajustement `Option D` calibré `Helium`/`Neon`) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub après Étape 2 puis après Étape 5*

---

## 3. Protocole de transition entre prompts & prévention des blocages

1. **Routine obligatoire après chaque prompt :**
   - Vérifier que `Version : v2.0.0.0 (inchangée)` figure en tête du compte-rendu et que `npm run lint` + `npm run test:guard` + tests ciblés sont verts (`0` classe `.cami-*` orpheline, `0` clé `t()` manquante, `0` violation DAG ou anti-compaction).
   - Copier le message de commit fourni dans le panneau GitHub d'AI Studio, puis cliquer **Push** (ou **Pull** préalable si besoin) avant d'ouvrir le chat vierge suivant.
2. **Gestion d'incident sans acharnement :**
   - Si un prompt `[Flash]`, `[Hydrogen]` ou `[Helium]` bloque sur une erreur non triviale (max `2` essais identiques ou `3` cycles correction-relance), interrompre, basculer sur **`Neon` (Mode Max)** si le diagnostic est complexe, puis revenir au modèle conseillé dès le prompt suivant.
   - Lors des recettes Playwright (`Prompts 13 & 14`), toujours exécuter `timeout -k 3 15s playwright-cli close-all` avant et après la session, et ne jamais lancer manuellement `npm run dev` en arrière-plan.
3. **Suite après clôture du `Prompt 14` (`4.1b` assainie et poussée) :**
   - Ouvrir un **nouveau chat vierge (`Neon` ou `Helium`)** pour lancer la **`Phase 8` de la sous-tranche `4.1c`** (Briques transverses obligatoires `deduplication` `9ᵉ` & `interactive-entities` `12ᵉ` + socle de partage unifié multi-canaux).
