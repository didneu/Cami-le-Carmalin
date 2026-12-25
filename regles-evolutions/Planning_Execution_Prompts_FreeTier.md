# Planning d'Exécution Free Tier — Étape 4 · Sous-tranche 4.1c

> **Source :** généré et actualisé le `25/12/2026` à partir de `/regles-evolutions/Nouveaux_Prompts.md` (`12` micro-prompts de code `4.1c.1A` à `4.1c.9` + `4` micro-prompts d'audit `N+1` découpés Free Tier `Prompts 13A–13D` `[Neon]`, tous livrés `100 % clé en main`).
> **Versionnage :** `APP_VERSION` reste figée à **`v2.0.0.0`** pendant toute la série (aucun bump sans demande explicite).
> **Discipline anti-compaction par défaut :** **« 1 prompt = 1 nouveau chat vierge »** après **Push GitHub** du prompt précédent. Nouveau chat vierge **100 % obligatoire** pour tout `[Neon]`, tout changement de compartiment DAG, toute scission/recette UI visuelle et **chaque micro-prompt d'audit (`13A` à `13D`)**.

---

## 1. Synthèse de charge & répartition des modèles IA

| Indicateur | Valeur retenue (`4.1c`) |
| --- | --- |
| **Micro-prompts de code** | **`12`** (`Prompts 1 à 12` : `4.1c.1A–1B`, `4.1c.2`, `4.1c.3`, `4.1c.4`, `4.1c.5`, `4.1c.6`, `4.1c.7`, `4.1c.8A–8C`, `4.1c.9`) |
| **Audit `N+1` découpé Free Tier** | **`4` micro-prompts `[Neon]`** (`Prompts 13A–13C` Inspection lecture seule + Arbitrage ➔ `Prompt 13D` Assainissement en `1..M` micro-passes & Capitalisation ; pas de `N+2` car `4.1c` ne clôt pas l'Étape 4 entière) |
| **Répartition modèles** | **`2` `[Flash]`** (`Prompts 1, 5`) + **`4` `[Hydrogen]`** (`Prompts 4, 6, 9, 10`) + **`5` `[Helium]`** (`Prompts 3, 7, 8, 11, 12`) + **`5` `[Neon]`** (`Prompt 2` moteur `dedup O(N)` + `Prompts 13A, 13B, 13C, 13D`) |
| **Cadence Free Tier retenue** | **`5` jours prudents** (`4` prompts/j sur `Jours 1–3` code + `3` micro-prompts `[Neon]` lecture seule sur `Jour 4` + `1..M` micro-prompt(s) `[Neon]` d'assainissement & capitalisation sur `Jour 5`, plafond `2–3` micro-prompts d'audit `[Neon]`/j) |
| **Règle d'hygiène contextuelle** | **`1` prompt = `1` nouveau chat vierge** après Push GitHub (`0` tolérance d'enchaînement sur `[Neon]`, changement de compartiment DAG, scission majeure ou micro-prompt d'audit) |

---

## 2. Calendrier prudent jour par jour (Sous-tranche `4.1c`)

### Jour 1 — Contrats purs (`0` o) & Moteurs de Calcul Purs `Compute` (`4` prompts : `1×Flash`, `1×Neon`, `1×Helium`, `1×Hydrogen`)

- [Flash] **Prompt 1 (`4.1c.1A`)** : Contrats purs (`0` o runtime) `shareAndEntities.ts`, `LocalDeviceSettings` (`mapProvider`, `interactiveEntitiesHeuristicEnabled`) et `deduplicate_analyze` (`src/contracts/`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `contractsZeroRuntime` ➔ Push GitHub*
- [Neon] **Prompt 2 (`4.1c.1B`)** : Moteur pur de dédoublonnage `O(N)` (`deduplicationEngine.ts`, `3` catégories, `v1SourceId`, `vault_scope` Fail-Closed, `3 000` fiches) & câblage paresseux `ComputeWorker` (`src/compute/`) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ `lint` + `test:guard` + `deduplicationEngine` + `computeWorker` ➔ Push GitHub*
- [Helium] **Prompt 3 (`4.1c.2`)** : Détecteur heuristique `6` langues, exclusions anti-faux-positifs, allowlist URI & générateur `vCard 3.0` `75` octets UTF-8 (`src/compute/interactiveEntitiesDetector.ts` + `vcard30Builder.ts`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `interactiveEntitiesDetector` ➔ Push GitHub*
- [Hydrogen] **Prompt 4 (`4.1c.3`)** : Moteur pur de partage multi-canaux `shareChannels.ts` (`sms:` iOS `&body=` vs Android/PC `?body=`, seuil `1 500` car. sans troncature, zéro réseau public) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `shareChannels` ➔ Push GitHub*

### Jour 2 — Socle `i18n`/CSS, `ShareChannelsPanel` + Scission Modale 2 (`AG-02`) & Les `2` Briques Transverses `alwaysActive` (`4` prompts : `1×Flash`, `1×Hydrogen`, `2×Helium`)

- [Flash] **Prompt 5 (`4.1c.4`)** : Socle `i18n` (`dedup.*`, `entities.*`, `share.*`, `modal2.*`, `tools.*`) & styles CSS natifs `src/theme/{base,print}.css` (tokens `--cami-*`, responsive `768 px`, `@media print`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `i18nAndDictionary` / `themeAndZoom` ➔ Push GitHub*
- [Hydrogen] **Prompt 6 (`4.1c.5`)** : Panneau unifié `src/ui-kit/shareChannelsPanel.ts` (sans import `compute`, garde `vault_scope`) & scission préventive `modalsGlobalAndDevice.ts ➔ modalDeviceSettings.ts` (`AG-02` + réglages carte PC & heuristique) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `shareChannelsPanelAndModal2` + `scopeModals` ➔ Push GitHub*
- [Helium] **Prompt 7 (`4.1c.6`)** : Brique transverse `9ᵉ` `src/briques/deduplication/{index,dedupComparePanel}.ts` (`alwaysActive`, panneau `G.2`, `5` actions sans pré-cochage suspects, fusion `1` `Undo` WBS+`links`, `dismissedDuplicatePairs`, `vault_scope`, `readOnly`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `briqueDeduplication` ➔ Push GitHub*
- [Helium] **Prompt 8 (`4.1c.7`)** : Brique transverse `12ᵉ` `src/briques/interactive-entities/{index,entityActionChips}.ts` (`alwaysActive`, lecture seule heuristique, actions édition, vCard `3.0` révoquée `unmount()`, Contact Picker, anti-doublon Annuaire sans import croisé, garde `vault_scope`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `briqueInteractiveEntities` ➔ Push GitHub*

### Jour 3 — Câblage Complet Renderer / Éditeur / `appEntry.ts`, Intégration Bout-en-Bout & Recette Playwright (`4` prompts : `2×Hydrogen`, `2×Helium`)

- [Hydrogen] **Prompt 9 (`4.1c.8A`)** : Pont `src/renderer/carnetToolsAndShareBridge.ts`, normalisation `shellCarnetSettingsMapper.ts` (Modale 2) & couture Modale 3 `onCheckDuplicates` (`shellModalsBridge.ts`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `scopeModals` + `carnetToolsAndShareBridge` ➔ Push GitHub*
- [Hydrogen] **Prompt 10 (`4.1c.8B`)** : Câblage `ActionBar` (`Partager` individuel + lot + `readOnly`), menu clavier `Outils` (`Vérifier les doublons` + Modale 2) & `rendererChromeMount.ts` (`src/renderer/`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `universalRenderer` + `appShell` ➔ Push GitHub*
- [Helium] **Prompt 11 (`4.1c.8C`)** : Câblage Modale d'édition (`Partager`, pré-alerte douce doublon, `interactive-entities` `unmount()` `0 ms`) & enregistrement paresseux `src/appEntry.ts` (`() => import(...)`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `elementEditorModal` + `appShell` + `build` ➔ Push GitHub*
- [Helium] **Prompt 12 (`4.1c.9`)** : Suite bout-en-bout sans mock `src/__tests__/carnet1DedupEntitiesShareFlow.test.ts`, synchronisation `/ARCHITECTURE_MAP.md` & **recette navigateur réel Chromium Playwright** (`1280×800` + `390×844`, `0` erreur console) — *Nouveau chat vierge ➔ `lint` + `npm test` + `check-version` + `build` + `test:guard` + Playwright ➔ Push GitHub*

### Jour 4 — Audit `N+1` Lecture Seule Découpé Free Tier (`100 % Clé en main`) & Porte d'Arrêt Arbitrage (`3` micro-prompts `[Neon]` Mode Max)

- [Neon] **Prompt 13A (`N+1` Lot `1/3`)** : Batterie mécanique (`lint`, `npm test`, `check-version`, `build`, `test:guard`) & inspection clé en main Contrats (`0` o) + Moteurs purs `Compute` (`Prompts 1–4`) ➔ crée `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md` (`EN_COURS_AUDIT — Lot 1/3`) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*
- [Neon] **Prompt 13B (`N+1` Lot `2/3`)** : Inspection clé en main `i18n`/CSS, `UI-Kit`/Modale 2 (`AG-02`), `2` Briques `alwaysActive` & Câblage `Renderer`/`appEntry` (`Prompts 5–11`) ➔ complète le rapport (`EN_COURS_AUDIT — Lot 2/3`) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*
- [Neon] **Prompt 13C (`N+1` Lot `3/3`)** : Audit `Prompt 12`, recette navigateur réel Chromium (`1280×800` + `390×844`), filet rapide Tables des matières `Règles & Décisions ➔ Code`, synthèse consolidée (`EN ATTENTE D'ARBITRAGE`), propositions `Option A/B/C/D` & **Porte d'arrêt Arbitrage** — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*

### Jour 5 — Assainissement Validé, Consolidation Historique & Étape 6 Capitalisation (`1..M` micro-prompt(s) `[Neon]` Mode Max)

- [Neon] **Prompt 13D (`N+1` Clôture)** : Implémentation des correctifs arbitrés après `13C` *(découpée automatiquement en micro-passes `13D.1..13D.M` `<= 5–6` fichiers si nécessaire)*, validations complètes (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`, Playwright si UI touchée), consolidation dans `HISTORIQUE_ETAPES_ET_AUDITS.md` (dont solde `AG-02`), suppression du rapport temporaire, resynchronisation doc & **Étape 6 Capitalisation généraliste** (porte d'arrêt règles) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*

---

## 3. Protocole de transition entre prompts & prévention des blocages

1. **Routine obligatoire après chaque prompt (code ou micro-prompt d'audit) :**
   - Vérifier que `Version : v2.0.0.0 (inchangée)` figure en tête du compte-rendu et que les contrôles attendus sont verts (`0` classe `.cami-*` orpheline, `0` clé `t()` manquante, `0` violation DAG ou anti-compaction).
   - Copier le message de commit fourni dans le panneau GitHub d'AI Studio, puis cliquer **Push** (ou **Pull** préalable si besoin) avant d'ouvrir le chat vierge suivant.
2. **Gestion d'incident sans acharnement :**
   - Si un prompt `[Flash]`, `[Hydrogen]` ou `[Helium]` bloque sur une erreur non triviale (max `2` essais identiques ou `3` cycles correction-relance), interrompre, basculer sur **`Neon` (Mode Max)** si le diagnostic est complexe, puis revenir au modèle conseillé dès le prompt suivant.
   - Lors des recettes Playwright (`Prompts 12, 13C` et `13D` si UI modifiée), toujours exécuter `timeout -k 2 10s playwright-cli close-all` avant et après la session, et ne jamais lancer manuellement `npm run dev` en arrière-plan.
3. **Suite après clôture du `Prompt 13D` (`4.1c` assainie, capitalisée et poussée) :**
   - Ouvrir un **nouveau chat vierge (`Neon`)** pour lancer la **`Phase 8` de la sous-tranche `4.1d`** (`DeltaSync` Dossier local / Android SAF ➔ Google Drive résilient + Profils d'appareil `Solution 2`).
