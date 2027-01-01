# Prompts Actifs — Plan Correctif Consolidé `C-1`–`C-6` (`Option A` : `84` IDs + `5` Détecteurs `§4.8` + `1` `Prompt N+1` unique)

> **Source canonique :** [`/regles-evolutions/SUIVI_ECARTS_V1_V2.md`](./SUIVI_ECARTS_V1_V2.md) (`§4.6` Matrice, `§4.7` Arbitrages `25/25` `Option A`, `§4.8` Capitalisation `Option A`, `§5.1` `Taratata`) · **Planning :** [`/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`](./PLANNING_PROMPTS_FREETIER.md).
> **Périmètre exact (`95/95` constats tracés, `0` oubli, `0` hors périmètre) :**
> - **`84` IDs retenus (`Prompts 1`–`17`) :** `17` `C-1` (`C1-1`–`C1-13`, `C1-15`–`C1-18`) · `14` `C-2` (`C2-1`–`C2-14`) · `17` `C-3` (`C3-1`–`C3-17`) · `16` `C-4` (`C4-1`–`C4-10`, `C4-12`–`C4-15`, `C4-17`–`C4-18`) · `16` `C-5` (`C5-1`–`C5-10`, `C5-12`–`C5-17`) · `4` `C-6` (`C6-1`–`C6-3`, `C6-5`) + **`5` détecteurs mécaniques `§4.8`** (`G-1`–`G-5`).
> - **`11` IDs exclus du code (`0` modification sur ces points) :** `1` clos hors code (`C6-4` `Q24`), `4` `Volontaire V2` (`C2-16` `Q3`, `C4-11` `Q8`, `C4-16` `Q18`, `C5-11` `Q23`), `6` acquis validés à préserver (`C1-14`, `C2-15`, `C3-18`, `C4-19`, `C5-18`, `C6-6`) + volet enrichissement complet `C5-9` reporté fin `Étape 4` (`Q21`).
> - **Volume & Discipline :** **`18` prompts** (`17` correctifs DAG + `1` court `Prompt 18` `N+1` unique · `2×Hydrogen`, `7×Helium`, `9×Neon`) · **`1` prompt = `1` nouveau chat vierge** · **`APP_VERSION` = `v2.0.0.0` inchangée** · **Pyramide Palier 1 obligatoire sur `Prompts 1`–`17`** (`lint` ➔ `test:guard` ➔ `test:files -- <1–5 fichiers>` ; interdiction de `npm test` et `npm run test:ui` complets avant `Prompt 18`) · Push GitHub après chaque prompt validé.

## Table de traçabilité 100 % (`84` IDs arbitrés + `5` Détecteurs `§4.8` ➔ `Prompts 1`–`17`)

| Prompt | Modèle | Compartiment / Strate | IDs principaux & Détecteurs soldés | Pré-scissions `> 22 KiB` & Tests `> 1 350` l. |
| :--- | :---: | :--- | :--- | :--- |
| **Prompt 1** | `Helium` | Garde-fous `§4.8` & Thème CSS | `G-1`, `G-2`, `G-3`, `G-4` *(doc/scripts)*, `C4-8`, `C6-5` *(garde)* | Scission `architectureCanonicalGuard.ts` (`22,5 Ko`) · fichier test frère |
| **Prompt 2** | `Neon` | Contrats `0` o `Q17` & `i18n` Socle | `Q17` (`C1-17`, `C2-14`, `C3-15`, `C4-18` contrats), `C1-18` *(clés)*, `C6-3` *(constante)*, contrats `C3-1`/`C3-8`/`C4-2`/`C4-13`/`C4-14`/`C4-15`/`C4-17`/`C5-3`/`C5-4` | — |
| **Prompt 3** | `Helium` | Moteurs purs `src/compute/` | `C1-11` *(moteur)*, `C3-7` *(`Q12` AST)*, `C3-9` *(`Q14`)*, `C4-13` *(`Q16` fériés/congés)*, `C1-10` *(intra-jour)* | Scission `recurrenceEngine.test.ts` (`1 442` l.) |
| **Prompt 4** | `Neon` | Magasin `src/data-engine/` | `C3-1` *(agrégats/index)*, `C3-7` *(SQL=RAM)*, `C3-8` *(`Q13` moteur)*, `C1-12`, `C3-12` *(SQL)*, `C3-14` *(filtre)*, `C3-16` *(RPC brouillons)*, RPC `C5-3`/`C5-4` | Pré-scission **`recordsRepository.ts`** (`24,7 Ko`) · scission `storageRepositories.test.ts` (`1 487` l.) |
| **Prompt 5** | `Neon` | Micro-Noyau `src/kernel/` | `C1-2`, `C1-3` *(noyau)*, `C1-4`, `C1-5`, `C1-6` *(noyau)*, `C1-10`, `C1-13` *(noyau)*, `C1-16` *(noyau)*, `C1-17` *(`import()`)*, `C6-1` *(`Q9` noyau)*, `C3-12` *(noyau)*, `C4-10` *(`beforeinstallprompt`)*, `C5-10` *(`reg.update`)*, `C5-12` *(dictionnaire)* | Scission **`commandBusAndUndo.test.ts`** (`1 495` l.) |
| **Prompt 6** | `Neon` | Sauvegarde `.zip` & CSV humain | `C5-1`, `C5-2`, `C5-3`, `C5-12`, `C6-1` *(colonne CSV)* | Pré-scission **`backupZipImporter.ts`** (`24,7 Ko`) |
| **Prompt 7** | `Neon` | Synchro Drive, SAF & Profils | `C5-4`, `C5-5`, `C5-6`, `C5-7` | Pré-scission **`shellSyncAndProfileBridge.ts`** (`23,1 Ko`) · scission `googleDriveAndProfiles.test.ts` (`1 446` l.) |
| **Prompt 8** | `Helium` | Briques `#1` (`recurrences`, `priorites`, `durees`, `categories`) | `C1-11` *(éditeur/résumés)*, `C1-17` *(résumés paresseux)*, `C3-9` *(`Q14` brique)*, `C3-11` *(`durees`)*, `C3-13` *(plugins)*, `C3-14` *(`categories`)* | — |
| **Prompt 9** | `Helium` | Briques `capacite`, `dedup`, `entities` | `C3-10` *(`Q15` 2 modes)*, `C4-13` *(conso `businessDaysConfig`)*, `C5-16`, `C5-17` | — |
| **Prompt 10** | `Hydrogen` | En-tête `M1`, Barre fixe, Progression, Clay 3D | `C1-15` *(barre)*, `C2-1`, `C2-2` *(`Q2`)*, `C2-3` *(`Q6`)*, `C2-7` *(`allSelected`)*, `C2-8`, `C2-9` *(`Escape`)*, `C2-11` *(`11B_unlocked`)*, `C4-6` *(variantes)*, `C4-9` *(`Q7`)*, `C5-10` *(tooltip)*, `C6-2` | — |
| **Prompt 11** | `Helium` | Modales 1, 2 & 4 (`ui-kit/`) | `C2-1` *(preset `epure`)*, `C2-2` *(Modale 2)*, `C4-3` *(M1/M4)*, `C4-4`, `C4-5` *(`Q19` M1/M2)*, `C4-7`, `C4-17` *(`Q20`)*, `C4-18` *(M1)*, `C5-10` *(Diagnostic)* | Scission **`scopeModals.test.ts`** (`1 487` l.) |
| **Prompt 12** | `Helium` | Modale 3, Ponts & `templateRegistry` | `C1-18` *(UI)*, `C3-14` *(M3)*, `C4-1`, `C4-3` *(M3)*, `C4-5` *(`Q19` M3)*, `C4-6` *(lazy)*, `C4-12`, `C4-13` *(`Q16` Onglet 2)*, `C4-14`, `C4-15`, `C4-18` *(M3)* | — |
| **Prompt 13** | `Neon` | Éditeur, Montage Briques, Brouillons, Dictée | `C1-6` *(éditeur)*, `C1-7` *(éditeur)*, `C3-3` *(`Q10`)*, `C3-4`, `C3-5` *(`Q6`/`Q10`)*, `C3-6` *(`Q11`)*, `C3-11` *(éditeur)*, `C3-13` *(slots)*, `C3-14` *(éditeur)*, `C3-16` *(retrait doublon)*, `C5-14`, `C6-1` *(`recurrenceOriginKey: null`)* | Pré-scission **`carnetEditorAndNotice.ts`** (`23,4 Ko`) |
| **Prompt 14** | `Hydrogen` | Filtres/Tris V1, 1er lancement/Hub, Print, Doc | `C3-7` *(UI)*, `C3-8` *(`Q13` UI)*, `C3-14` *(filtres)*, `C3-15` *(filtres)*, `C3-17`, `C4-10` *(UI/Hub)*, `C5-8`, `C5-9` *(`Q21`)* | — |
| **Prompt 15** | `Helium` | Vue Liste 58 Templates, DnD & Entités | `C1-8` *(rendu)*, `C1-17` *(Liste)*, `C2-6`, `C2-7` *(Lecture seule)*, `C2-9` *(Liste)*, `C2-10` *(CSS/clic)*, `C2-11` *(i18n)*, `C2-12`, `C2-13`, `C2-14`, `C3-9` *(`Q14` Date principale)*, `C4-2` *(*Vider*)*, `C5-13` | — |
| **Prompt 16** | `Neon` | Couture Actions, WBS, Compteur `Q5`, Lazy `share` | `C1-1`, `C1-2` *(UI)*, `C1-3` *(UI)*, `C1-6` *(DnD)*, `C1-7` *(modale)*, `C1-9`, `C1-13` *(Zéro Trace)*, `C1-16` *(UI)*, `C2-4` *(`Q1`)*, `C3-1` *(renderer)*, `C3-2` *(`Q5`)*, `C3-11` *(fallback)*, `C4-2` *(fallback)*, `C5-15`, `C6-2` *(`Q5`)* | Scission **`listCountersDoneRecurrencesFlow.test.ts`** (`1 494` l.) |
| **Prompt 17** | `Neon` | Couture Cycle/Hôte, `Q4`, `Q15`, Verrou `G-5`/`G-4` | `C1-8` *(proj)*, `C1-15` *(garde)*, `C1-17` *(proj)*, `C1-18` *(doc)*, `C2-5` *(`Q4`)*, `C2-10` *(sync unique)*, `C3-10` *(hôte)*, `C4-2` *(toasts/policy)*, `C5-2` *(`invalidateAllUndo`)*, `C6-3` *(final)*, `C6-5` *(`RECETTE`)*, `G-4` *(`delete *Facets`)*, **`G-5`** | Pré-scissions **`carnetViewHost.ts`** (`23,2 Ko`) & **`rendererWorkspaceCycle.ts`** (`23,2 Ko`) · scission `universalRenderer.test.ts` (`1 455` l.) |
| **Prompt 18** | `Neon` | **Audit `Prompt N+1` unique** | Validation globale Palier 3 (`npm test`, `build`, `dist/`, Chromium `1280×800` & `390×844`) & clôture | — |

---

## Prompt 1 : Garde-fous mécaniques `G-1`–`G-4` (`§4.8`), Tokens CSS (`C4-8`) & Garde `*PROMPTS_ACTIFS.md` (`C6-5`) [Helium]

````
Prompt 1 : Garde-fous mécaniques `G-1`–`G-4` (`§4.8`), Tokens CSS (`C4-8`) & Garde `*PROMPTS_ACTIFS.md` (`C6-5`) [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : Garde-fous `src/__tests__/architecture*` & Thème CSS `src/theme/` + `currentTheme`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Sécuriser d'emblée toute la série corrective en installant les détecteurs mécaniques `G-1`, `G-2`, `G-3` et `G-4` (volet doc/scripts) avec auto-tests synthétiques, tout en corrigeant simultanément les 5 tokens CSS manquants + `currentTheme` (`C4-8`) et l'exemption `*PROMPTS_ACTIFS.md` (`C6-5`) pour garder `test:guard` 100 % vert.

PARITÉ V1 & LOCALISATION
▸ Source V1 : 100 % nouveau V2 (garde-fous mécaniques `§4.8` & tokens CSS Socle `REGLES_UI_UX.md §2.3`, `§4.2`, `§5.4`).
▸ Strate autorisée : `Socle` (`src/__tests__/`, `src/theme/`, `src/renderer/`).
▸ Écart acté : le sous-contrôle `delete *Facets[...]` de `G-4` et le détecteur `G-5` seront activés au Prompt 17 après les refactors `Q17`/`C3-14`/`C3-16`/`C4-6`/`C5-15` pour éviter tout rouge intermédiaire.

LECTURES PRÉALABLES
▸ Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) + `SUIVI_ECARTS_V1_V2.md` (`§4.8`, `C4-8` l.215, `C6-5` l.292).
▸ Fichiers : `src/__tests__/architectureCanonicalGuard.ts`, `src/__tests__/architectureDistAndAntiFreezeGuard.ts`, `src/__tests__/architectureDocGuard.ts`, `src/__tests__/architectureGuard.test.ts` (fenêtre l.720–780), `src/theme/tokens.css`, `src/theme/base.css` (lignes citées `C4-8`), `src/renderer/universalRenderer.ts` (l.95–175), `src/renderer/rendererChromeMount.ts` (l.255–285).

FICHIERS & SPÉCIFICATIONS
▸ Scission préventive (`> 22 Ko`) : créer `src/__tests__/architectureBrowserAndCssGuard.ts` (helper pur) pour accueillir `G-1` et `G-3` afin de maintenir `architectureCanonicalGuard.ts` `<= 20 Ko`.
▸ `G-1` : (a) tout `var(--cami-*)` de `src/theme/{base,print}.css` déclaré dans `tokens.css` (ou liste blanche JS documentée) ; (b) interdiction `display: none` sur `#cami-svg-sprite` ; (c) `position: fixed` obligatoire sur `.cami-progress-feedback` et `.cami-toast-stack`.
▸ `C4-8` : résoudre les 5 tokens manquants (`--cami-surface-elevated`, `--cami-focus-ring`, `--cami-on-accent`, `--cami-radius-pill`, `--cami-font-2xl`) dans `tokens.css`/`base.css` ; actualiser `currentTheme` via `getActiveTheme()` dans `universalRenderer.ts` / `rendererChromeMount.ts` (`onSettingsApplied`) pour que la Notice HTML reçoive le thème actif courant.
▸ `G-2` & `C6-5` (`architectureDistAndAntiFreezeGuard.ts` + `architectureGuard.test.ts:749`) : diagnostic explicite si `dist/assets/index-*.js` non minifié (`compile_applet`), alerte préventive console non bloquante si `>= 440 kB` (`88 %` de `500 kB`), et élargissement de l'exemption TOC à `*PROMPTS_ACTIFS.md` et `*PLANNING_PROMPTS_FREETIER.md`.
▸ `G-3` (`architectureBrowserAndCssGuard.ts`) : (a) `history.back()`/`history.go(` interdit hors `modalStack.ts` et gardé par `history.state` ; (b) `click` `target === backdrop` exigeant `pointerdown`/`mousedown` ; (c) zéro `await` avant `showDirectoryPicker`/`showOpenFilePicker`/`showSaveFilePicker` dans `src/ui-kit/` & `src/renderer/` ; (d) signalement `<button>` associé à une classe `user-select: text` dans `src/views/`.
▸ `G-4` (volet doc/scripts dans `architectureDocGuard.ts`) : vérifier la correspondance `## Prompt X` entre `PROMPTS_ACTIFS.md` et `PLANNING_PROMPTS_FREETIER.md`, et vérifier que tout `npm run <script>` cité dans `PROMPTS_ACTIFS.md` existe dans `package.json`.

TESTS & CAS E/S
▸ Créer un fichier frère `src/__tests__/architectureGuardCapitalisation.test.ts` (et l'enregistrer dans `package.json` `test` et `test:guard`) afin de garder `architectureGuard.test.ts` `< 1 350` l.
▸ Auto-tests synthétiques positifs ET négatifs pour chaque règle `G-1` (token manquant, `#cami-svg-sprite { display: none }`, `.cami-toast-stack` sans `fixed`), `G-2` (bundle non minifié / `>= 440 kB`), `G-3` (`history.back` hors `modalStack`, `await` avant `showDirectoryPicker`, `<button>` `user-select: text`) et `G-4` (Prompt manquant dans `PLANNING`, script `npm run` inexistant).
▸ Couture `C4-8` : vérifier dans `themeAndZoom.test.ts` la résolution effective des 5 tokens et le rafraîchissement `?theme=` après changement de thème.

VÉRIFICATIONS (Palier 1 strict — zéro `npm test` complet ni `test:ui` complet)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/architectureGuardCapitalisation.test.ts src/__tests__/themeAndZoom.test.ts`

ACCEPTATION
- `G-1`, `G-2`, `G-3`, `G-4` (doc/scripts) actifs avec auto-tests positif/négatif et `test:guard` 100 % vert.
- 0 token `--cami-*` non défini dans `base.css`/`print.css` et `currentTheme` synchronisé à chaud (`C4-8`).
- `architectureCanonicalGuard.ts` & `architectureBrowserAndCssGuard.ts` `<= 20 Ko`, `architectureGuard.test.ts < 1 350` l., `C6-5` exemption `*PROMPTS_ACTIFS.md` active.
````

---

## Prompt 2 : Extension générique des Contrats `0` o (`Q17`, `C1-17`, `C2-14`, `C3-15`, `C4-18`), RPC, Configs & `i18n` Socle [Neon]

````
Prompt 2 : Extension générique des Contrats `0` o (`Q17`, `C1-17`, `C2-14`, `C3-15`, `C4-18`), RPC, Configs & `i18n` Socle [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT : `src/contracts/` (`0` o runtime) + constante canonique & `src/i18n/fr.json`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Poser proprement en tête du DAG tous les contrats TypeScript `0` octet et clés `i18n` Socle requis par l'extension `BriquePlugin` (`Q17`), les nouveaux RPC Worker (`C3-1`, `C5-3`, `C5-4`), la frontière Global/Appareil (`Q20`), les jours de congé (`Q16`), le multi-tri (`Q13`) et la constante unique `hideRecurrencesByDefault` (`C6-3`).

PARITÉ V1 & LOCALISATION
▸ Source V1 : 100 % nouveau V2 (contrats 4 Strates `REGLES_CONCEPTION_DEV.md §2 & §4.2` + arbitrages `§4.7` `Q1`–`Q22`).
▸ Strate autorisée : `Socle` (`src/contracts/` `0` o runtime strict, `src/i18n/fr.json`, `src/templates/01-carnet-echeances.json`).
▸ Écarts actés : `primaryDateField` reste `'start'` par défaut partout (`Q18`), `theme` passe dans les réglages Appareil et `showUnsecuredBadge` dans Global (`Q20`).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`§4.7` `Q10`, `Q13`, `Q16`, `Q17`, `Q20`, `C1-18`, `C4-2`, `C4-14`, `C4-15`, `C6-3`).
▸ Fichiers : `src/contracts/plugins.ts`, `src/contracts/store.ts`, `src/contracts/core.ts`, `src/contracts/workers.ts`, `src/contracts/workerQueries.ts`, `src/templates/01-carnet-echeances.json`.

FICHIERS & SPÉCIFICATIONS
▸ `src/contracts/plugins.ts` (`Q17`, `C1-17`, `C2-14`, `C3-13`, `C3-15`, `C4-18`) : enrichir `BriquePlugin` de hooks optionnels 100 % génériques (`editorSlot?: 'primary' | 'accordion'`, `formatRecordSummary?`, `getFilterDescriptors?`, `getSortDescriptors?`, `getConfigTabDescriptor?`, `getHeaderMenuActions?`, `resolveEffectivePriority?`, `listProjectionHook?`) et typer la capacité générique de ligne `allowNesting?: boolean` (`C2-14`) sans jamais nommer une brique précise dans `contracts/`.
▸ `src/contracts/store.ts` & `src/contracts/core.ts` :
  • Enrichir `BusinessDaysConfig` avec `leaveDates?: readonly string[]` (`YYYY-MM-DD`, jours de congé `Q16` / `C4-13`).
  • Unifier `CarnetAccessRule` (objet strict, zéro chaîne `'local_private'`), `TrashPolicy` et `ArchivePolicy` (`C4-2`, `C4-15`).
  • Ajouter `prefillPrimaryDateOnCreate?: boolean` et `i18nPrefix?: string` sur `CarnetBlueprint` (`Q10` / `C3-3`, `C4-14`) ; renseigner `"prefillPrimaryDateOnCreate": true` et `"i18nPrefix": "template.01"` dans `src/templates/01-carnet-echeances.json` (sans toucher `primaryDateField` qui reste `'start'` par `Q18`).
  • Déplacer le champ canonique `theme` vers le profil/réglage Appareil (`DeviceProfile` / `ComfortDevicePrefs`, tout en gardant la lecture Pass-Through éventuelle de l'ancien champ global) et déplacer `showUnsecuredBadge` vers `AppGlobalPreferences` (`Q20` / `C4-17`).
  • Définir un type/constante canonique partagé pour `hideRecurrencesByDefault` (`C6-3` — constante pure dans un helper `src/compute/moduleKeyUtils.ts` pour préserver `src/contracts/` à `0` o runtime !).
▸ `src/contracts/workers.ts` & `src/contracts/workerQueries.ts` : déclarer `sync_compact_journal` (`C5-4`), `inspect_backup_zip` (`C5-3`), `query_space_status_counts` + `list_space_wbs_index` (`C3-1`), RPC `form_draft_*` (`C3-16`), `sortCriteria?: readonly RecordSortCriterion[]` multi-niveaux (`Q13` / `C3-8`), filtres rapides (`quickDateFilter`, `onlyDuplicates`, `recurrenceUnits`, `hasMedia`, `categoryFilterByFacet`, `customDateFieldId`), et `includeNotes?: boolean` sur l'export CSV (`C5-12`).
▸ `src/i18n/fr.json` : ajouter les 7 clés Socle `date.wd_short_1..7` (`C1-18`), `common.yes`/`common.no` (`C2-11`), libellés SAF ré-autorisation (`C5-6`), jours de congé / préréglage fériés (`Q16`), modes de report capacité (`Q15`), filtres rapides/multi-tri (`Q13`), diagnostic MAJ/cache (`Q22`) et libellés CSV externalisés (`C5-12`).

TESTS & CAS E/S
▸ Mettre à jour `src/__tests__/contractsZeroRuntime.test.ts` (vérifier `0` octet runtime strict de tous les fichiers `src/contracts/*.ts` + zéro référence à une brique optionnelle) et `src/__tests__/i18nAndDictionary.test.ts` (présence et non-vacuité des nouvelles clés Socle).
▸ Test négatif : un `CarnetBlueprint` sans `prefillPrimaryDateOnCreate` vaut `false` par défaut (non-fuite hors Carnet `#1`).

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/contractsZeroRuntime.test.ts src/__tests__/i18nAndDictionary.test.ts src/__tests__/templateCarnet1.test.ts`

ACCEPTATION
- `src/contracts/` reste à `0` octet runtime (`contractsZeroRuntime.test.ts` vert) et ne cite aucune brique optionnelle.
- Tous les types RPC, `BriquePlugin`, `BusinessDaysConfig` (`leaveDates`), Global/Appareil (`Q20`) et `01-carnet-echeances.json` compilent sans erreur.
- Clés `i18n` Socle ajoutées sans couplage à `brique.recurrences.*`.
````

---

## Prompt 3 : Moteurs purs `src/compute/` — Fériés/Congés (`Q16`), Recherche (`Q12`), `Critique` V1 (`Q14`) & Récurrences (`C1-11`, `C1-10`) [Helium]

````
Prompt 3 : Moteurs purs `src/compute/` — Fériés/Congés (`Q16`), Recherche (`Q12`), `Critique` V1 (`Q14`) & Récurrences (`C1-11`, `C1-10`) [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/compute/` (fonctions pures, zéro DOM, zéro Worker)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Aligner les moteurs de calcul purs sur les arbitrages actés : calcul hors-ligne des jours fériés nationaux + jours de congé (`Q16`), recherche booléenne `ET`/`OU`/`NON` MAJUSCULES strictes + `\"` + avertissement non bloquant (`Q12`), règle `Critique` V1 `Urgent && retard` (`Q14`), préservation des clés `"M:W"` + pré-sélection auto modifiable *N fois/période* (`C1-11`) et avancement intra-jour `occurrencesPerDay` (`C1-10`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/domain/recurrenceMath.ts` (l.383–400, 677–822), `/reference_historique_v1/src/domain/filtersSearchAndSort.ts` (l.1067–1297), `/reference_historique_v1/src/domain/referenceTablesAndSchema.ts` (l.625–641), `/reference_historique_v1/src/domain/datesAndIdentity.ts` (l.458–486).
▸ Strate autorisée : `Socle` pur (`src/compute/`).
▸ Écarts volontaires actés : `Q12` conserve les opérateurs en MAJUSCULES strictes (anti-faux-positifs FR) ; `Q16` ajoute `leaveDates` et un calculateur hors-ligne de fériés ; `C1-11` génère une pré-sélection visible et librement modifiable (sans jamais écraser les retouches utilisateur).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C1-10`, `C1-11`, `C3-7`, `C3-9`, `C4-13`, `§4.7` `Q12`, `Q14`, `Q16`).
▸ Fichiers : `src/compute/primaryDateMath.ts`, `src/compute/searchQueryMatcher.ts`, `src/compute/recurrenceMath.ts`, `src/compute/recurrenceAdvancedSlots.ts`, `src/compute/recurrenceEngine.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/compute/businessDaysHolidays.ts` (nouveau module pur `<= 15 Ko`) : calcul 100 % hors-ligne des jours fériés nationaux par année (`FR`, `BE`, `CH`, `LU`, `CA-QC` via algorithme de Pâques Meeus/Jones/Butcher) retournant `YYYY-MM-DD[]` triés, + helper pur `isBusinessDay(ymd, config)` intégrant `nonWorkingDays`, `holidays` ET `leaveDates` (`Q16` / `C4-13`).
▸ `src/compute/primaryDateMath.ts` : unifier la date civile de retard et aligner la fonction d'évaluation `Critique` sur **`Urgent` (`priorityCode === 'urgente'`) ET en retard** (`Q14` / `C3-9`), en dissociant nettement `isRecordOverdue()` (Socle pur, pour la couleur de la Date principale sur tous les retards) de la promotion `Critique` (déléguable/inopérante si `priorites` désactivée, `C3-15`).
▸ `src/compute/searchQueryMatcher.ts` (`Q12` / `C3-7`) : conserver `ET`/`OU`/`NON`/`AND`/`OR`/`NOT` en **MAJUSCULES strictes**, gérer les guillemets échappés `\"`, retourner un `syntaxWarning` **non bloquant** sur parenthèse/guillemet ouvert tout en évaluant la partie valide, et garantir la correspondance `includes()` insensible aux accents/casse.
▸ `src/compute/recurrenceMath.ts`, `recurrenceAdvancedSlots.ts` & `recurrenceEngine.ts` :
  • Utiliser `isBusinessDay` (incluant `leaveDates`) partout où `businessDaysConfig` s'applique (`Q16`).
  • Préserver et normaliser les clés `"M:W"` (`month:week`) dans `byWeekDaysMap` + exposer un générateur pur `computeAutoPreselectedSlots(unit, count, anchorYmd)` répartissant régulièrement `N` jours/semaines/mois espacés depuis la Date principale (`C1-11`, distinct de `occurrencesPerDay`).
  • Sur `computeNextOccurrenceAfter` (`C1-10`), quand `occurrencesPerDay > 1`, évaluer l'index intra-jour `occIdx + 1` sur le même jour avant d'avancer au lendemain.

TESTS & CAS E/S
▸ **Scission obligatoire avant ajout :** `src/__tests__/recurrenceEngine.test.ts` fait `1 442` l. (`> 1 350` l.) — extraire les nouveaux tests `C1-10`/`C1-11`/`Q16` dans un fichier frère `src/__tests__/recurrencePreselectAndHolidays.test.ts` enregistré dans `package.json` (`test` & `test:domain`).
▸ Cas V1 & négatifs : fériés FR/BE 2026–2027 (Pâques, Ascension, Pentecôte) + `leaveDates` décale la récurrence ; `et`/`ou` minuscules traités comme mots littéraux, `ET`/`OU` comme opérateurs, `\"` et parenthèse non fermée retournent `syntaxWarning` sans bloquer ; `normale` en retard ➔ `isRecordOverdue = true` mais `Critique = false`, `urgente` en retard ➔ `Critique = true` ; `occurrencesPerDay = 3` avance `0 ➔ 1 ➔ 2 ➔ lendemain 0` ; `"1:1"` préservé en `"M:W"`.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/primaryDateMath.test.ts src/__tests__/searchQueryMatcher.test.ts src/__tests__/recurrenceEngine.test.ts src/__tests__/recurrencePreselectAndHolidays.test.ts`

ACCEPTATION
- Calcul fériés hors-ligne + `leaveDates` opérationnel et pur ; `Critique` = `Urgent && retard` uniquement.
- Recherche `ET`/`OU`/`NON` MAJUSCULES + `\"` + `syntaxWarning` non bloquant.
- Pré-sélection auto `C1-11`, clés `"M:W"` et avance intra-jour `C1-10` couverts ; tous modules `<= 22 Ko` et fichiers tests `< 1 350` l.
````

---

## Prompt 4 : Magasin `src/data-engine/` — Pré-scission `recordsRepository.ts`, Agrégats sans plafond `80`, Parité SQL/RAM, Multi-tri & Brouillons uniques [Neon]

````
Prompt 4 : Magasin `src/data-engine/` — Pré-scission `recordsRepository.ts`, Agrégats sans plafond `80`, Parité SQL/RAM, Multi-tri & Brouillons uniques [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT : `src/data-engine/` (SQLite, Requêtes, Brouillons & Pont RPC Worker)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Assainir le magasin SQLite/Worker : pré-scinder `recordsRepository.ts` (`> 22 KiB`), lever la troncature silencieuse `limit: 80` via agrégats SQL et index WBS léger (`C3-1`), aligner Voie 1/Voie 2 sur `includes()` + libellés résolus (`Q12`), livrer le tri multi-critères et tous les filtres rapides V1 (`Q13`, `C1-12`, `C3-14`), compléter la purge `Option B` (`C3-12`) et exposer `formDraftsStore.ts` + RPC `inspect_backup_zip` / `sync_compact_journal` (`C3-16`, `C5-3`, `C5-4`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/domain/filtersSearchAndSort.ts` (l.103–146, 3878–3959), `/reference_historique_v1/src/__tests__/hierarchyAndFilters.test.ts` (l.3470 `onlyRecurring`).
▸ Strate autorisée : `Socle` (`src/data-engine/`), sans fuite de brique désactivée (`C3-15`, `C3-12`).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C1-12`, `C3-1`, `C3-7`, `C3-8`, `C3-12`, `C3-14`, `C3-15`, `C3-16`, `C5-3`, `C5-4`, `C6-3`).
▸ Fichiers : `src/data-engine/recordsRepository.ts`, `src/data-engine/recordsQueryEngine.ts`, `src/data-engine/recordsQueryRamHelpers.ts`, `src/data-engine/formDraftsStore.ts`, `src/data-engine/dataWorkerHandlers.ts`, `src/data-engine/dataWorkerClient.ts`.

FICHIERS & SPÉCIFICATIONS
▸ **Pré-scission obligatoire (`C6-3`) :** scinder `src/data-engine/recordsRepository.ts` (`24 672` o ➔ `<= 20 Ko`) en extrayant `src/data-engine/recordsRepositoryPurgeHelpers.ts` (purge `Option B` + agrégats SQL).
▸ `C3-12` (purge `Option B` complète) : dans `purgeBriqueFacetZeroTrace`, supprimer outre `space.payload[facetKey]` les résidus `briqueConfigs[facetKey]`, `customPriorities`/`defaultPriority` (si `priorites`), `defaultDurationMinutes` (si `durees`) et leurs `field_hlc` associés.
▸ `C3-1` (sans plafond `80`) : ajouter `querySpaceStatusCounts(spaceId)` (SQL `GROUP BY status_code` + feuilles actives globales hors parents WBS pour `Q5`) et `listSpaceWbsIndex(spaceId)` (lecture légère `{ id, parentId, title, statusCode, recurrenceOriginKey }` complète sans `MAX_PAGE_LIMIT = 80`), exposés en RPC Worker.
▸ `Q12` / `C3-7`, `Q13` / `C3-8`, `C1-12`, `C3-14`, `C3-15` (`recordsQueryEngine.ts` + `recordsQueryRamHelpers.ts`) :
  • Parité stricte Voie 1 / Voie 2 sur `includes()` (sous-chaîne interne) + indexation des libellés résolus (catégories/priorités/statuts du Carnet).
  • `isRecordRecurring` exige `facet.enabled !== false && facet.isException !== true` (post-filtre RAM ou SQL strict, `C1-12`).
  • **Tri multi-critères empilé** (`sortCriteria[]` : `primary_date`, `rank`, `due`, `start`, `priority` dynamique `Urgent && retard` uniquement si brique `priorites` active, `status`, `categorie`, `duree`, `title`, `updated`) + filtres rapides V1 (`overdue`, `today`, `this_week`, `this_month`, `duplicates`, `recurrenceUnits`, `hasMedia`), « Sans catégorie » (`__none__`), `dateRange` sur `primaryDateField: 'custom:*'`, et `matchesCategoryIds` ciblé par `facetKey` (`Option M1`, `C3-14`).
▸ `C3-16`, `C5-3`, `C5-4` (`formDraftsStore.ts`, `dataWorkerHandlers.ts`, `dataWorkerClient.ts`) : exposer les RPC `form_draft_save` / `form_draft_load` / `form_draft_clear` / `form_draft_purge_vault` (source unique de brouillons), `inspect_backup_zip` et `sync_compact_journal`.

TESTS & CAS E/S
▸ **Scission obligatoire avant ajout :** `src/__tests__/storageRepositories.test.ts` fait `1 487` l. (`> 1 350` l.) — créer un fichier frère `src/__tests__/queryParityAndPurge.test.ts` enregistré dans `package.json` (`test` & `test:storage`).
▸ **Test de parité déterministe SQL vs RAM obligatoire (`METHODOLOGIE_EVOLUTION.md §2.8`) :** sur jeu > `100` fiches (prouvant l'absence de troncature `80`), vérifier résultats identiques Voie 1 vs Voie 2 pour recherche milieu de mot, `onlyRecurring` (excluant `enabled: false` & exceptions), `dateRange` sur `custom:*`, multi-tri empilé et `categories:<uuidv7>` isolés par instance.
▸ Test négatif : purge `Option B` `priorites`/`planification-capacite`/`durees` laisse `0` résidu dans `spaces.payload` et `detecterUsageDansDonnees === 0` ; `priority` dynamique inopérant si `priorites` désactivée.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/queryParityAndPurge.test.ts src/__tests__/dataWorkerRpc.test.ts src/__tests__/opfsAndDrafts.test.ts`

ACCEPTATION
- `recordsRepository.ts` et son sous-module `<= 20 Ko` ; `0` troncature à `80` sur compteurs/index WBS.
- Parité SQL vs RAM vérifiée, multi-tri + filtres rapides V1 + `Option M1` par `facetKey` + purge `Option B` sans résidu.
- RPC `form_draft_*`, `inspect_backup_zip` et `sync_compact_journal` câblés bout-en-bout côté Worker/Client.
````

---

## Prompt 5 : Micro-Noyau `src/kernel/` — WBS strict (`C1-2`–`C1-5`), Récurrences `Q9`/`§5.1` (`C6-1`, `C1-10`), Zéro Trace (`C1-16`, `C1-17`) & PWA (`C5-10`) [Neon]

````
Prompt 5 : Micro-Noyau `src/kernel/` — WBS strict (`C1-2`–`C1-5`), Récurrences `Q9`/`§5.1` (`C6-1`, `C1-10`), Zéro Trace (`C1-16`, `C1-17`) & PWA (`C5-10`) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT : `src/kernel/` (Micro-Noyau `< 15 %`, zéro import UI/Brique)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Verrouiller l'intégrité transactionnelle dans `CommandBus` : protection WBS stricte sur maître récurrent et purge définitive (`C1-2`–`C1-5`), clôture maître récurrent `Q9` Option 2 (`§5.1 Taratata` / `C6-1`) avec verrou non-maître et conservation du statut ouvert (`C1-10`), garde Zéro Trace `MODULE_DISABLED` + chargement dynamique `commandBusRecurrenceHelpers.ts` (`C1-16`, `C1-17`), et cycle PWA (`C4-10`, `C5-10`, `C5-12`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/domain/recurrenceEngine.ts` (l.223–295), `/reference_historique_v1/src/domain/hierarchyAndSelection.ts` (l.347–462, 1395–1519), `/reference_historique_v1/src/pwaManager.ts` (l.187–212).
▸ Strate autorisée : `Socle` Micro-Noyau (`src/kernel/` `< 15 %`).
▸ Écart acté (`Q9` Option 2) : le maître `M` conserve son ID et avance à l'échéance suivante ; le clone historique `H` est créé en ponctuel pur (`recurrenceOriginKey: null`, sans `facets.recurrences`), avec verrou noyau interdisant de terminer un non-maître.

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`§5.1`, `C1-2`–`C1-6`, `C1-10`, `C1-13`, `C1-16`, `C1-17`, `C3-12`, `C4-2`, `C4-10`, `C5-10`, `C5-12`, `C6-1`).
▸ Fichiers : `src/kernel/commandBus.ts`, `src/kernel/commandBusHelpers.ts`, `src/kernel/commandBusRecurrenceHelpers.ts`, `src/kernel/commandBusBriquesAndTrash.ts`, `src/kernel/pwaAndTabsController.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/kernel/commandBus.ts` & `commandBusHelpers.ts` :
  • Rejeter tout `parentId` virtuel (`virt|...`) ou inexistant dans le Carnet sur `record.create` / `record.update` (`C1-3`).
  • Unifier `reopenClosedAncestors` sur `record.create` (enfant actif), `record.restore` (enfant restauré actif) et `record.update` (transition actif OU changement `parentId` d'un enfant actif), en réouvrant `termine` ET `archivable` avec `archivedAtMs: null` (`C1-4`).
  • Sur `record.purge` (`C1-5`) : garde `hasActiveDescendantsOutside`, détachement `parentId: null` des enfants orphelins, et retrait de la date d'origine dans `suppressedDates` de la série parente si l'élément purgé était une exception.
  • Supporter `facets.custom[fieldId]` dans `shiftRecordDates` (`C1-6`).
  • Garde `MODULE_DISABLED` sur `record.complete_recurrence` / `record.detach_recurrence` quand `recurrences` est absent de `targetSpace.payload.enabledModules` (`C1-16`), et remplacer l'import statique de `commandBusRecurrenceHelpers.ts` par `await import('./commandBusRecurrenceHelpers.ts')` (`C1-17`).
▸ `src/kernel/commandBusRecurrenceHelpers.ts` :
  • Vérifier la garde WBS `hasActiveDescendantsOutside` avant toute avance de maître récurrent même quand `nextSlot !== null` (`C1-2`).
  • Implémenter `Q9` Option 2 (`C6-1` / `§5.1`) : clone historique `H` ponctuel pur (`recurrenceOriginKey: null`, `facets.recurrences` absent), conservation du statut ouvert d'origine sur `advancedMaster` + avancement intra-jour `occurrencesPerDay` (`C1-10`), et **verrou noyau rejetant toute tentative de compléter une occurrence non-maître**.
▸ `src/kernel/commandBusBriquesAndTrash.ts` : `record.restore` appelle `reopenClosedAncestors` et retourne un indicateur explicite `parentDetachedToRoot: boolean` si parent absent/supprimé (`C1-4`, `C4-2`) ; aligner `execBriquePurgeZeroTraceStep` sur `C3-12`.
▸ `src/kernel/pwaAndTabsController.ts` : écouter `beforeinstallprompt` (`C4-10`), déclencher `reg.update()` borné par cooldown au retour de visibilité en ligne (`Q22` / `C5-10`), et rafraîchir `syncDictionaryLabels` sur l'ensemble des Carnets actifs (`C5-12`).

TESTS & CAS E/S
▸ **Scission obligatoire avant ajout :** `src/__tests__/commandBusAndUndo.test.ts` fait `1 495` l. (5 l. du plafond!) — créer un fichier frère `src/__tests__/commandBusWbsAndPurge.test.ts` enregistré dans `package.json` (`test` & `test:kernel`).
▸ Tests aller-retour & négatifs (`C1-13`) : `create`/`restore`/reparentage réouvre parent `termine` ET `archivable` (`archivedAtMs: null`) + `Undo` ; `record.purge` bloque sur enfant actif, nettoie orphelins et restitue `J1` en retirant `suppressedDates` ; clôture maître avec 5 statuts ouverts ➔ clone `H` `recurrenceOriginKey: null` + maître conserve son statut ; rejet `parentId: 'virt|...'` ; rejet `complete_recurrence` non-maître et `MODULE_DISABLED` quand brique `recurrences` désactivée.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/commandBusWbsAndPurge.test.ts src/__tests__/recurrenceLifecycleAndWbsGuard.test.ts src/__tests__/diagnosticAndSw.test.ts`

ACCEPTATION
- Micro-Noyau reste `< 15 %`, `commandBusRecurrenceHelpers.ts` chargé en `import()` dynamique uniquement.
- `Q9` Option 2 (`§5.1`), `C1-2`–`C1-5`, `C1-10`, `C1-16` vérifiés par tests aller-retour et négatifs sans mock.
- `commandBusAndUndo.test.ts` intact (`< 1 500` l.) et nouveau fichier frère enregistré.
````

---

## Prompt 6 : Sauvegarde `.zip` complète, Restauration sécurisée & Couche CSV humaine (`C5-1`, `C5-2`, `C5-3`, `C5-12`, `C6-1` CSV) [Neon]

````
Prompt 6 : Sauvegarde `.zip` complète, Restauration sécurisée & Couche CSV humaine (`C5-1`, `C5-2`, `C5-3`, `C5-12`, `C6-1` CSV) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT : `src/data-engine/backupZip*` + `src/renderer/shellBackupHelpers.ts`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Rendre les archives `.zip` 100 % complètes, sûres et compatibles Android SAF : pré-scinder `backupZipImporter.ts` (`> 22 KiB`), inclure `device_preferences.json` + binaires `medias/` (`SHA-256`) + `parseMedia` Pass-Through (`C5-1`), sécuriser `full_replace`/`smart_merge` (`C5-2`), assainir le CSV humain (`C5-12`, `C6-1`) et câbler l'aperçu pré-restauration + SAF + export mono-Carnet (`C5-3`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/zipLocalSync.ts` (l.162–197), `/reference_historique_v1/src/ui/core/backupImportExportUi.ts` (l.18, 139–386, 491).
▸ Strate autorisée : `Socle` (`src/data-engine/` + `src/renderer/`), avec respect strict des 6 règles SAF (`REGLES_CONCEPTION_DEV.md §5.1`) et Zéro Trace CSV (`§4.2`).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C5-1`, `C5-2`, `C5-3`, `C5-12`, `C6-1`, `C6-3`).
▸ Fichiers : `src/data-engine/backupZipExporter.ts`, `src/data-engine/backupZipCsvHelpers.ts`, `src/data-engine/backupZipImporter.ts`, `src/data-engine/backupZipMergeHelpers.ts`, `src/data-engine/dataWorkerHandlers.ts` (l.375–430), `src/renderer/shellBackupHelpers.ts`.

FICHIERS & SPÉCIFICATIONS
▸ **Pré-scission obligatoire (`C6-3`) :** scinder `src/data-engine/backupZipImporter.ts` (`24 654` o ➔ `<= 20 Ko`) en extrayant `src/data-engine/backupZipImportRestoreHelpers.ts` (vérification `SHA-256` médias, purge cursors, écriture tombstones).
▸ `C5-1` (`backupZipExporter.ts`, `backupZipImporter.ts`, `backupZipMergeHelpers.ts`) : exporter/restaurer `data/device_preferences.json` (miroir filtré hors secrets/OAuth) et les binaires `medias/<sha256>.<ext>` avec contrôle `SHA-256` à l'import ; ajouter `extractUnknown` / `unknownFields` dans `parseMedia`.
▸ `C5-2` (`dataWorkerHandlers.ts`, `backupZipImporter.ts`) : câbler `onBeforeDestructiveReplace ➔ writePreMigrationSnapshot` avant `full_replace`, purger `sync_cursors` et réinitialiser `cachedDeviceId` / `hlcClock` ; en `smart_merge`, journaliser `delete_tombstone` dans `sync_journal` sur suppression gagnante et restaurer `facets.core.preTrashStatus ?? 'active'` lors d'une résurrection.
▸ `C5-12` & `C6-1` (`backupZipCsvHelpers.ts`, `backupZipExporter.ts`) : garder la colonne `priority_code` par `hasEnabledModulePrefix(space, 'priorites')` ; introduire `includeNotes` (`false` par défaut) ; ajouter la colonne `recurrenceOriginKey` dans `lecture_humaine/elements.csv` (`Q9`) ; externaliser tous les libellés CSV/`LISEZ-MOI` via `i18n` / `DataDictionary` rafraîchi pour chaque Carnet avant export.
▸ `C5-3` (`shellBackupHelpers.ts`) : utiliser `readSafCompatibleBytes(file)` (zéro `file.arrayBuffer()` brut), appeler `inspect_backup_zip` pour afficher un récapitulatif pré-restauration avant confirmation, offrir le sélecteur *Tous les Carnets / Carnet actif* (`carnetIds`) + case *Inclure les notes dans le CSV* (décochée par défaut), et poser `inFlight` + `setLoading` + bandeau d'erreur inline (`A4`).

TESTS & CAS E/S
▸ Mettre à jour/étendre `src/__tests__/backupZip.test.ts` (`849` l.) et `src/__tests__/carnetsHubAndSmartMerge.test.ts` : aller-retour complet export ➔ `inspect_backup_zip` ➔ `full_replace` / `smart_merge` avec `device_preferences.json` (sans fuite token OAuth), binaire `medias/` + rejet sur `SHA-256` corrompu, `unknownFields` conservé sur `parseMedia`, colonne `recurrenceOriginKey` présente, `Priorité` absente si brique désactivée, notes absentes par défaut, résurrection restaurant `preTrashStatus`, `delete_tombstone` présent dans `sync_journal`.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/backupZip.test.ts src/__tests__/carnetsHubAndSmartMerge.test.ts src/__tests__/dataWorkerRpc.test.ts`

ACCEPTATION
- `backupZipImporter.ts` & sous-module `<= 20 Ko`.
- `.zip` inclut `device_preferences.json` + `medias/` vérifiés `SHA-256`, sauvegarde OPFS préalable sur `full_replace`, zéro `file.arrayBuffer()` dans `shellBackupHelpers.ts`.
- CSV humain Zéro Trace (`Priorité` gardée, `includeNotes: false` par défaut, `recurrenceOriginKey` exporté, `0` libellé FR en dur).
````

---

## Prompt 7 : Synchro Google Drive, Dossier local / SAF & Profils Appareil (`C5-4`, `C5-5`, `C5-6`, `C5-7`) [Neon]

````
Prompt 7 : Synchro Google Drive, Dossier local / SAF & Profils Appareil (`C5-4`, `C5-5`, `C5-6`, `C5-7`) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT : `src/data-engine/{googleDrive*,safLocal*,deltaSyncRpcHandlers}` & `src/renderer/shellSync*`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Fiabiliser la synchronisation multi-postes bout-en-bout : pré-scinder `shellSyncAndProfileBridge.ts` (`> 22 KiB`), câbler `compactJournal` via RPC Worker (`C5-4`), ajouter le réessai silencieux `401` + ETag réel + KV acquitté sur Google Drive (`C5-5`), corriger la reprise/déconnexion SAF (`C5-6`) et persister réellement les préférences d'un profil appareil repris/copié (`C5-7`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/storage/connection/googleDriveAccountSession.ts` (l.370–533), `/reference_historique_v1/src/storage/ioAndSync/localAdapters.ts`.
▸ Strate autorisée : `Socle` (`import()` paresseux transports préservé, `REGLES_CONCEPTION_DEV.md §5.1` 6 règles SAF + zéro `await` avant `showDirectoryPicker`).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C5-4`, `C5-5`, `C5-6`, `C5-7`, `C6-3`).
▸ Fichiers : `src/data-engine/googleDriveTransportHelpers.ts`, `src/data-engine/googleDriveTransport.ts`, `src/data-engine/safLocalTransport.ts`, `src/data-engine/deltaSyncRpcHandlers.ts`, `src/renderer/shellSyncTransportsFactory.ts`, `src/renderer/shellDeltaSyncRunner.ts`, `src/renderer/shellSyncAndProfileBridge.ts`, `src/renderer/rendererChromeMount.ts` (l.195–225).

FICHIERS & SPÉCIFICATIONS
▸ **Pré-scission obligatoire (`C6-3`) :** scinder `src/renderer/shellSyncAndProfileBridge.ts` (`23 134` o ➔ `<= 20 Ko`) en extrayant `src/renderer/shellSafReauthHelpers.ts` (hydratation/ré-autorisation permission SAF + déconnexion propre).
▸ `C5-4` (`deltaSyncRpcHandlers.ts`, `shellDeltaSyncRunner.ts`) : implémenter le handler RPC `sync_compact_journal` appelant `compactJournal(snapshotHlc)` et le câbler dans `rpcStore` de `shellDeltaSyncRunner.ts`.
▸ `C5-5` (`googleDriveTransportHelpers.ts`, `googleDriveTransport.ts`, `shellSyncTransportsFactory.ts`) : sur HTTP `401`, effectuer **1** tentative unique `refreshSilently({ reason: 'on_demand', force: true })` + réessai avant `AUTH_EXPIRED` ; n'envoyer `If-Match` HTTP que sur un vrai ETag HTTP (jamais sur `"v:..."`/`"md5:..."` synthétique) ; rendre `await`-ée/acquittée l'écriture KV PKCE/session dans `createKvBridgedSqlDriver`.
▸ `C5-6` (`safLocalTransport.ts`, `shellSafReauthHelpers.ts`, `shellSyncAndProfileBridge.ts`) : après hydratation du handle FSA depuis IDB, appeler `queryPermission({ mode: 'readwrite' })` pour distinguer *Prêt* vs *Ré-autorisation dossier requise* (libellé SAF dédié, jamais « Google Drive ») avec clic en-tête lançant `requestPermission({ mode: 'readwrite' })` dans le tick du clic ; appeler `safTransport.clearRootHandle()` dans `disconnectSync` ; propager `fallbackRequired` au lieu de `{ etag: null }` dans `safLocalTransport.ts:353-356`.
▸ `C5-7` (`rendererChromeMount.ts:200-213`) : dans `onApplyComfortPrefs`, persister **tous** les champs de `ComfortDevicePrefs` (`theme`, `density`, `zoomPrefs`, `buttonLabelMode`, `calendarMonthPrefs`, `mapProvider`, `interactiveEntitiesHeuristicEnabled`) dans `local_device_kv.device_settings` ET `visualBootCache` avant d'appeler `onReloadView()`.

TESTS & CAS E/S
▸ **Scission obligatoire avant ajout :** `src/__tests__/googleDriveAndProfiles.test.ts` fait `1 446` l. (`> 1 350` l.) — créer `src/__tests__/syncResilienceAndSafReauth.test.ts` enregistré dans `package.json` (`test` & `test:ui`).
▸ Cas de couture réels sans mock intermédiaire : `401 ➔ refreshSilently ➔ 200` réussi (et `401 ➔ 401 ➔ AUTH_EXPIRED` borné à 1 réessai) ; `PATCH` sans ETag HTTP n'envoie pas `If-Match: "v:..."` ; `compactJournal` purge effectivement `sync_journal` via RPC après `.pack` ; reprise SAF avec `queryPermission === 'prompt'` affiche l'état SAF (non Google Drive) et `disconnectSync` purge IDB ; reprise d'un profil appareil survit à `hydrateShellPreferences()`.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/googleDriveTransport.test.ts src/__tests__/deltaSyncAndSaf.test.ts src/__tests__/multiDeviceAndSafConnections.test.ts src/__tests__/syncResilienceAndSafReauth.test.ts`

ACCEPTATION
- `shellSyncAndProfileBridge.ts` & sous-module `<= 20 Ko` ; aucun `await` avant geste navigateur SAF (`G-3`).
- Compaction `sync_journal` active en RPC, réessai `401` Drive + vrai ETag + KV acquitté, reprise/déconnexion SAF fidèles et reprise de profil persistée après rechargement.
````

---

## Prompt 8 : Briques `#1` — `recurrences` (`C1-11`, `C1-17` résumés paresseux), `priorites` (`Q14`, `C3-9`, `C3-13`), `durees` (`C3-11`, `C3-13`) & `categories` `Option M1` (`C3-14`) [Helium]

````
Prompt 8 : Briques `#1` — `recurrences` (`C1-11`, `C1-17` résumés paresseux), `priorites` (`Q14`, `C3-9`, `C3-13`), `durees` (`C3-11`, `C3-13`) & `categories` `Option M1` (`C3-14`) [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/briques/{recurrences,priorites,durees,categories}/` (étanches, zéro import croisé)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Implémenter les nouveaux hooks `BriquePlugin` (`Q17`) sur les 4 premières Briques `#1` : résumés paresseux + clés `"M:W"` + pré-sélection auto modifiable *N fois/période* (`C1-11`, `C1-17`), source unique `Critique` V1 `Urgent && retard` + schéma unifié `priorites` (`Q14`, `C3-9`, `C3-13`), montage éditeur réel `priorites`/`durees` (`C3-13`, `C3-11`), et isolation `Option M1` sans `delete *Facets` (`C3-14`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/ui/core/recurrenceBuilderUi.ts`, `/reference_historique_v1/src/domain/recurrenceMath.ts` (l.383–400, 677–822), `/reference_historique_v1/src/domain/referenceTablesAndSchema.ts` (l.625–641).
▸ Strate autorisée : `Brique Zéro Trace` (`src/briques/*`), `0` import croisé entre briques, `0` référence au Carnet `#1`.
▸ Arbitrages actés : `C1-11` (pré-sélection auto modifiable sans écraser les retouches manuelles + distinction nette `occurrencesPerDay`) ; `Q14` (`Urgent && retard` uniquement).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C1-11`, `C1-17`, `C3-9`, `C3-11`, `C3-13`, `C3-14`, `C3-15`, `§4.7` `Q14`, `Q17`).
▸ Fichiers : `src/briques/recurrences/{index,recurrenceHelpers,recurrenceAdvancedFieldsUi}.ts`, `src/i18n/recurrenceSummary{,Advanced}.ts`, `src/briques/priorites/{index,prioritesHelpers}.ts`, `src/briques/durees/index.ts`, `src/briques/categories/{index,categoriesHelpers}.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/briques/recurrences/` (`C1-11`, `C1-17`) :
  • Exposer `formatRecordSummary`, `getHeaderMenuActions` (`show_recurrences`) et `getFilterDescriptors` sur `recurrencesBriquePlugin` en chargeant `recurrenceSummary{,Advanced}.ts` uniquement depuis la brique (préparant la suppression de ses `31 Ko` statiques du boot).
  • Préserver/formater/éditer les clés `"M:W"` de `byWeekDaysMap` dans `recurrenceHelpers.ts`, `recurrenceAdvancedFieldsUi.ts` et `recurrenceSummaryAdvanced.ts` ; ajouter la **pré-sélection automatique visible et librement modifiable** pour *N fois par semaine / mois / an* (via `computeAutoPreselectedSlots`), sans jamais écraser une retouche manuelle et bien séparée de `occurrencesPerDay`.
  • Utiliser les clés i18n Socle `date.wd_short_1..7` (`C1-18`) et écrire `{ enabled: false }` Pass-Through en mode `'none'` (zéro `delete *Facets[...]`).
▸ `src/briques/priorites/` (`Q14`, `C3-9`, `C3-13`, `C3-15`) : unifier `resolveEffectivePriority` sur `primaryDateField` civil + règle V1 **`Urgent && en retard`** ; unifier lecture/écriture des priorités personnalisées (`space.payload.priorites` avec repli Pass-Through `customPriorities`) ; exposer `editorSlot: 'primary'` + descripteurs filtre/tri/config Modale 3.
▸ `src/briques/durees/index.ts` (`C3-11`, `C3-13`) : exposer `editorSlot: 'primary'` (saisie humaine `1h30`, plafond `525 600` min, écart prévu/réel) et corriger `detecterUsageDansDonnees` pour ignorer une facette vide `{ plannedMinutes: null, actualMinutes: null }`.
▸ `src/briques/categories/` (`C3-14`) : remplacer `delete nextFacets[facetKey]` (`index.ts:175`) par une mise à jour Pass-Through sûre (`{ ...existing, categoryIds: [] }` ou helper pur dédié) préservant les instances sœurs `categories:<uuidv7>`.

TESTS & CAS E/S
▸ Mettre à jour/enrichir `src/__tests__/briquesPrioritesDurees.test.ts`, `src/__tests__/briquesCategoriesRecurrences.test.ts` et `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` :
  • `C1-11` : choix *3 fois par semaine* pré-coche 3 jours espacés modifiables à la main ; sauvegarde préserve `"1:1"` en `byWeekDaysMap` et affiche son résumé fidèle.
  • `Q14` : `resolveEffectivePriority` renvoie `'critique'` uniquement pour `urgente` + retard sur `primaryDateField` (`'start'`/`'due'`/`'end'`/`'custom:*'`), jamais pour `normale` en retard.
  • `C3-11` & `C3-14` : `detecterUsageDansDonnees` sur `{ plannedMinutes: null, actualMinutes: null }` retourne `0` ; 2 instances `categories:<uuid1>` & `<uuid2>` s'éditent sans jamais effacer l'autre ; `unmount()` nettoie tous les écouteurs (`AbortSignal`).

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/briquesPrioritesDurees.test.ts src/__tests__/briquesCategoriesRecurrences.test.ts src/__tests__/recurrenceV2SummariesAndAnchor.test.ts`

ACCEPTATION
- 0 import croisé entre briques ; tous les fichiers `<= 22 Ko` ; zéro `delete nextFacets[...]` dans `src/briques/`.
- `C1-11` (pré-sélection modifiable + `"M:W"`), `Q14` (`Urgent && retard`), `C3-11`, `C3-13` et `C3-14` vérifiés par tests positifs et négatifs.
````


---

## Prompt 9 : Briques `planification-capacite` (`Q15`, `Q16`, `C3-10`, `C4-13`), `deduplication` & `interactive-entities` (`C5-16`, `C5-17`) [Helium]

````
Prompt 9 : Briques `planification-capacite` (`Q15`, `Q16`, `C3-10`, `C4-13`), `deduplication` & `interactive-entities` (`C5-16`, `C5-17`) [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/briques/{planification-capacite,deduplication,interactive-entities}/`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Unifier la brique `planification-capacite` sur `businessDaysConfig` (`Q16`) + clé unique + `primaryDateField` avec report **strictement manuel en 2 modes explicites** (`Q15` / `C3-10`), rendre `dedupComparePanel` générique 58 Templates avec garde WBS (`C5-16`) et harmoniser les métadonnées/clés Annuaire d'`interactive-entities` (`C5-16`, `C5-17`).

PARITÉ V1 & LOCALISATION
▸ Source V1 : 100 % nouveau V2 pour `planification-capacite` (Brique A), `deduplication` (9ᵉ) et `interactive-entities` (12ᵉ) ; harmonisation Annuaire sur `contracts/store.ts` (`PhysicalPersonFacet`/`LegalEntityFacet`).
▸ Strate autorisée : `Brique Zéro Trace` & `Socle alwaysActive` (`src/briques/*`), zéro import croisé.
▸ Arbitrages actés : `Q15` (zéro mutation silencieuse au chargement ; action manuelle + Undo avec sélecteur 2 modes : **(a) ventiler/lisser sur aujourd'hui et jours ouvrés suivants** sous plafond max/jour, ou **(b) tout reporter sur aujourd'hui**) ; `Q16` (consommation exclusive de `space.payload.businessDaysConfig`, incluant `holidays` et `leaveDates`).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C3-10`, `C4-13`, `C5-16`, `C5-17`, `§4.7` `Q15`, `Q16`).
▸ Fichiers : `src/briques/planification-capacite/{index,capacityPlannerMath}.ts`, `src/briques/deduplication/{index,dedupComparePanel,dedupMergeHelpers}.ts`, `src/briques/interactive-entities/{index,entityDirectoryHelpers}.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/briques/planification-capacite/` (`Q15`, `Q16`, `C3-10`, `C4-13`) :
  • Source unique : lire `space.payload.briqueConfigs['planification-capacite']` (défaut `maxItemsPerDay = 5`, `reportMode: 'spread_business_days' | 'all_today'`) et consommer `space.payload.businessDaysConfig` (`nonWorkingDays`, `holidays`, `leaveDates` via `isBusinessDay`) — supprimer le doublon `workingDays`/`nonWorkingDates`.
  • Ancrer la charge et le report sur `space.payload.primaryDateField` (`readRecordPrimaryDateIso` / écriture sur le champ principal, y compris `custom:*`).
  • **Report strictement manuel (`Q15`) :** zéro mutation au chargement ; exposer le choix de mode *(a) Ventiler/lisser sur jours ouvrés sous le plafond max/jour* vs *(b) Tout reporter sur aujourd'hui* (réglage brique + sélecteur sur l'action manuelle), exécuter via `dispatchBatch` (`1 Undo`) et invoquer `onAutoReportApplied`.
▸ `src/briques/deduplication/` (`C5-16`) : rendre `computeRecordComparisonRows` générique (inclure tous les `facets.custom` du Carnet, masquer `priorityCode` si `priorites` désactivée) ; dans `keepOnlyOneDuplicate`, détecter d'éventuels descendants actifs avant envoi en corbeille et avertir explicitement l'utilisateur (zéro cascade silencieuse).
▸ `src/briques/interactive-entities/` (`C5-16`, `C5-17`) : aligner `addContactToDirectory` sur `primaryEmail`/`primaryMobile` (ou `genericEmail`/`switchboardPhone` pour personne morale), laisser `hlcUpdated: ''`, `fieldHlc: {}` et `schemaVersion: 1` (laissant le `DataWorker` appliquer le `deviceId` canonique), et exposer proprement `clearClipboardOnVaultLock` pour le futur hook coffre (`E.6`).

TESTS & CAS E/S
▸ Enrichir `src/__tests__/briquePlanificationCapacite.test.ts`, `src/__tests__/briqueDeduplication.test.ts`, `src/__tests__/briqueInteractiveEntities.test.ts` :
  • `Q15` : `6` retards avec plafond `2`/jour + 1 jour férié + 1 jour de congé ➔ mode `(a)` ventile `2` aujourd'hui, saute férié/congé, place `2` puis `2` ; mode `(b)` place les `6` sur aujourd'hui ; zéro mutation au simple montage.
  • `C5-16` / `C5-17` : comparaison doublons sur Carnet hors `#1` (sans `priorites`, avec `facets.custom`) n'affiche pas `priorityCode` et compare `facets.custom` ; `addContactToDirectory` produit `hlcUpdated === ''`, `schemaVersion === 1` et les clés `primaryEmail`/`primaryMobile`.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/briquePlanificationCapacite.test.ts src/__tests__/briqueDeduplication.test.ts src/__tests__/briqueInteractiveEntities.test.ts`

ACCEPTATION
- 0 duplication de jours chômés/fériés ; report capacité 100 % manuel avec 2 modes testés (`spread_business_days` et `all_today`) respectant `holidays` + `leaveDates`.
- `dedupComparePanel` Zéro Trace & générique 58 Templates ; `addContactToDirectory` aligné sur `contracts/store.ts` sans `'entities-dir'`.
````

---

## Prompt 10 : En-tête `Option M1` (`C2-1`–`C2-3`, `C2-7`, `C2-8`, `C1-15`), Barre fixe (`C2-4`, `C2-9`), Progression (`Q7`/`C4-9`) & Clay 3D (`C4-6`, `C2-11`) [Hydrogen]

````
Prompt 10 : En-tête `Option M1` (`C2-1`–`C2-3`, `C2-7`, `C2-8`, `C1-15`), Barre fixe (`C2-4`, `C2-9`), Progression (`Q7`/`C4-9`) & Clay 3D (`C4-6`, `C2-11`) [Hydrogen]

MODÈLE IA : Hydrogen (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/theme/clay3d*`, `src/ui-kit/{headerOptionM1*,actionBar,progressFeedback}.ts` & `src/renderer/headerToolbarBuilder.ts`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Aligner l'en-tête, la barre d'actions fixe, la barre de progression et les icônes Clay 3D sur les arbitrages `Q1`, `Q2`, `Q6`, `Q7`, `Q22` et `C6-2` : Ligne 2 strictement `icon_only` avec infobulles + filtrage `preset`/`pinnedActionIds`, micro `26B` unique à l'extrême droite de la Ligne 2, retrait vues `(Bientôt)`/`vault_lock`/`show_recurrences` hors brique, bouton `[ Annuler ]` à droite sur la barre de progression et variantes Clay 3D manquantes.

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/ui/core/clay3dIcons.ts` (l.75–78, 129–145, 253, 477), `/reference_historique_v1/src/ui/views/headerController.ts` (l.996), `/reference_historique_v1/src/pwaManager.ts` (tooltip stockage).
▸ Strate autorisée : `Socle` (`src/theme/`, `src/ui-kit/`, `src/renderer/headerToolbarBuilder.ts`).
▸ Arbitrages actés : `Q1` (barre fixe alignée V1), `Q2` (Ligne 2 toujours `icon_only` avec infobulles explicatives), `Q6` (micro `26B` toujours visible hors Lecture seule/Corbeille, **uniquement sur la Ligne 2 à son extrême droite**), `Q7` (barre basse minimaliste + discret `[ Annuler ]` tout à droite sur la même ligne si `cancellable === true`, purge `'panel'`), `Q3` (`#brand-logo` inchangé).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C1-15`, `C2-1`–`C2-4`, `C2-7`–`C2-9`, `C2-11`, `C4-6`, `C4-9`, `C5-10`, `C6-2`, `§4.7` `Q1`, `Q2`, `Q6`, `Q7`, `Q22`).
▸ Fichiers : `src/theme/clay3dCoreSymbols.ts`, `src/theme/clay3dExtendedSymbols.ts`, `src/theme/icons.ts`, `src/ui-kit/headerOptionM1.ts`, `src/ui-kit/headerOptionM1Helpers.ts`, `src/renderer/headerToolbarBuilder.ts`, `src/ui-kit/actionBar.ts`, `src/ui-kit/progressFeedback.ts`, `src/theme/base.css` (sections `.cami-progress-feedback`).

FICHIERS & SPÉCIFICATIONS
▸ `src/theme/clay3dCoreSymbols.ts`, `clay3dExtendedSymbols.ts` & `icons.ts` (`C2-11`, `C4-6`) : ajouter les 3 variantes Clay 3D V1 exactes `'11B_unlocked'`, `'13B_collapse'` et `'39B_collapse'` et les référencer dans `ALL_CLAY3D_ICON_IDS`.
▸ `src/ui-kit/headerOptionM1.ts` & `headerOptionM1Helpers.ts` :
  • `orderToolbarActions` (`C2-1`) : filtrer et répartir `visible` / `overflow` selon `menuPrefs.preset` (`epure`/`complet`/`personnalise`) et `menuPrefs.pinnedActionIds` (tout en maintenant `quick_voice` en dernière position extrême droite quand présent).
  • `Q2` / `C2-2` / `C6-2` : Ligne 2 strictement `icon_only` avec `title` + `aria-label` explicatifs complets en infobulle.
  • `C2-8` : dans `addPopoverBtn`, transmettre `disabled` et le formatage `counter` (ex. Corbeille `(N)`).
  • `Q22` / `C5-10` : enrichir l'infobulle du badge Auth/Synchro en-tête avec l'emplacement actif détaillé (OPFS local, dossier SAF, compte Google Drive).
▸ `src/renderer/headerToolbarBuilder.ts` :
  • Retirer les 4 `<option disabled>` `(Bientôt)` (`viewOptions` ne contient que les vues livrées) et retirer `vault_lock` tant que le coffre n'est pas actif (`C2-3`, `C2-8`).
  • Placer `quick_voice` (`26B`) **à l'extrême droite de la Ligne 2** uniquement si `!readOnly && !includeTrashed` (`Q6` / `C2-3`, `C6-2`).
  • Omettre `show_recurrences` (`9B`) quand `!recurrencesEnabled` (`C1-15`), basculer `'11B'`/`'11B_unlocked'` et `'13B'`/`'13B_collapse'` (`C2-11`, `C4-6`), autoriser `select_all` en Lecture seule (`C2-7`) et calculer `allSelected` sur les seuls éléments sélectionnables (`!isVirtualOccurrence`, `C2-7`).
▸ `src/ui-kit/actionBar.ts` (`C2-9`, `Q1`/`C2-4`) : permettre à `Escape` de vider `selectedIds` lorsqu'aucun élément actif n'est ouvert ; préparer les icônes Clay 3D et les actions `sub_element`/`move_up`/`move_down`.
▸ `src/ui-kit/progressFeedback.ts` + `src/theme/base.css` (`Q7` / `C4-9`, `C6-2`) : purger le code mort `'panel'` ; afficher un discret bouton `[ Annuler ]` tout à fait à droite sur la même ligne uniquement quand `event.cancellable === true`, appelant `attachedBus.requestCancel(opId)` + `options.onCancel?.(opId)`.

TESTS & CAS E/S
▸ Mettre à jour `src/__tests__/iconsAndSymbols.test.ts`, `src/__tests__/navigationShell.test.ts`, `src/__tests__/fieldAndActionBar.test.ts`, `src/__tests__/feedbackAndBanners.test.ts` :
  • Preuve d'effet métier dans les 2 états : `preset: 'epure'` et `pinnedActionIds` réduisent réellement les boutons visibles de la Ligne 2 ; `recurrencesEnabled: false` omet totalement `show_recurrences` ; `quick_voice` présent en dernière position droite de la Ligne 2 (et absent en Corbeille/Lecture seule) ; popover `…` conserve `disabled` et `(3)` ; `progressFeedback` `cancellable: true` déclenche `requestCancel` + `onCancel`, `cancellable: false` n'affiche aucun bouton ; `Escape` vide `selectedIds`.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/iconsAndSymbols.test.ts src/__tests__/navigationShell.test.ts src/__tests__/fieldAndActionBar.test.ts src/__tests__/feedbackAndBanners.test.ts`

ACCEPTATION
- Ligne 2 `icon_only` + infobulles (`Q2`), micro `26B` unique extrême droite (`Q6`), zéro vue `(Bientôt)`/`vault_lock`, `show_recurrences` absent hors brique (`C1-15`).
- Barre de progression avec `[ Annuler ]` droite même ligne + zéro code mort `'panel'` (`Q7`), 3 variantes Clay 3D ajoutées.
````

---

## Prompt 11 : Modales 1, 2 & 4 — Frontière Global/Appareil (`Q20`), Masquage non livré (`Q19`), Profils (`C4-7`), Diagnostic PWA (`Q22`) & CRUD Catalogues (`C4-3`, `C4-4`) [Helium]

````
Prompt 11 : Modales 1, 2 & 4 — Frontière Global/Appareil (`Q20`), Masquage non livré (`Q19`), Profils (`C4-7`), Diagnostic PWA (`Q22`) & CRUD Catalogues (`C4-3`, `C4-4`) [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/{modalsGlobalAndDevice,modalDeviceSettings,modalDeviceProfilesSection,modalSharedCatalogs}.ts`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Assainir les Modales 1, 2 et 4 : appliquer la séparation franche Global vs Appareil (`Q20` : thème 100 % par appareil en Modale 2, `showUnsecuredBadge` en Global Modale 1), masquer les contrôles de lots non livrés en Pass-Through (`Q19`), corriger le preset *Épuré* et le catalogue dynamique (`C4-5`, `C4-18`), fiabiliser la prévisualisation/reprise de profil (`C4-7`), ajouter les boutons Diagnostic MAJ/Cache (`Q22`) et livrer le CRUD complet + gardes `A4` en Modale 4 (`C4-3`, `C4-4`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/ui/modals/settingsAndRefTablesModal.ts` (annuaire Personnes/Acteurs CRUD), `/reference_historique_v1/src/pwaManager.ts` (boutons MAJ/cache).
▸ Strate autorisée : `Socle` (`src/ui-kit/`), zéro nom de brique optionnelle codé en dur (`C4-18`).
▸ Arbitrages actés : `Q2` (précision libellés en Modale 2 : Ligne 2 toujours `icon_only` infobulles, libellés dans menus/modales), `Q19` (masquage strict non livré + Pass-Through), `Q20` (thème Appareil / `showUnsecuredBadge` Global), `Q22` (MAJ + Vider cache sans toucher OPFS), `Q8` (4 thèmes + 2 zooms + 3 densités conservés).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C2-1`, `C2-2`, `C4-3`, `C4-4`, `C4-5`, `C4-7`, `C4-17`, `C4-18`, `C5-10`, `§4.7` `Q2`, `Q19`, `Q20`, `Q22`).
▸ Fichiers : `src/ui-kit/modalsGlobalAndDevice.ts`, `src/ui-kit/modalDeviceSettings.ts`, `src/ui-kit/modalDeviceProfilesSection.ts`, `src/ui-kit/modalSharedCatalogs.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/ui-kit/modalsGlobalAndDevice.ts` (Modale 1 — Global) :
  • Retirer le sélecteur de thème (déplacé Modale 2 `Q20`) et ajouter la bascule `showUnsecuredBadge` (`Q20` / `C4-17`).
  • Masquer en Pass-Through les champs non livrés/non consommés : `ics_target`, `ics_prefer_local`, `vaultAutoLockMinutes`, `syncHeartbeatSeconds`, `maxLocalBackups` (`Q19` / `C4-5`, `C4-17`).
  • Corriger le preset `epure` (actions socles essentielles `locked: true`, `pinnedActionIds` non vide) et consommer dynamiquement `availableMenuActions` sans `show_recurrences`/`vault_lock` codés en dur (`C2-1`, `C4-5`, `C4-18`).
  • Sur refus/échec `onSave` (`Promise` rejetée ou `false`), garder la modale ouverte avec bandeau d'erreur inline (`C4-3`).
▸ `src/ui-kit/modalDeviceSettings.ts` & `modalDeviceProfilesSection.ts` (Modale 2 — Cet appareil) :
  • Ajouter le sélecteur de **thème de couleurs indépendant par appareil** (`applyTheme(id, doc, false)` en aperçu, restauré sur Annuler, `Q20` / `C4-17`) et retirer `showUnsecuredBadge` (`Q20`).
  • Passer `persist = false` sur l'aperçu `applyDensity(nextDensity, doc, false)` (restauré sur Annuler) et resynchroniser `draft` + contrôles immédiatement après *Reprendre* ou *Copier* un profil appareil (`C4-7`).
  • Documenter en UI que `buttonLabelMode` régit menus/modales (Ligne 2 toujours `icon_only` infobulles `Q2` / `C2-2`), masquer *Calendrier Mensuel* (`Q19` / `C4-5`), et ajouter dans l'onglet Diagnostic les 2 boutons ***Vérifier les mises à jour*** (`onCheckPwaUpdate`) et ***Vider le cache applicatif*** (`onClearAppCache`, préservant OPFS, `Q22` / `C5-10`).
▸ `src/ui-kit/modalSharedCatalogs.ts` (Modale 4 — Catalogues partagés) :
  • Ajouter Modifier & Supprimer contrôlés sur les 4 onglets (Personnes physiques, Personnes morales, Catégories de Carnets, Destinataires), multi-affiliations N-à-N + `user_relations[]` + listes partagées (*types de rôles d'acteurs*, *rôles utilisateur*, *lieux*) et garde `isDirty` à la fermeture (`C4-4`).
  • Envelopper tous les callbacks dans `try/catch` + `inFlight` + `setLoading` et supprimer tout fallback d'ID factice `pp-*`/`pl-*` quand le callback échoue (`C4-3`).

TESTS & CAS E/S
▸ **Scission obligatoire avant ajout :** `src/__tests__/scopeModals.test.ts` fait `1 487` l. (`> 1 350` l.) — créer un fichier frère `src/__tests__/scopeModalsHardening.test.ts` enregistré dans `package.json` (`test` & `test:ui`).
▸ Cas positifs & négatifs : annuler Modale 2 après aperçu `density`/`theme` ne modifie ni `localStorage` ni le DOM final ; reprendre un profil met à jour `draft` avant *Enregistrer* ; `onSave` rejeté en Modale 1 ou `onAdd*` rejeté en Modale 4 garde la modale ouverte, affiche l'erreur et n'ajoute aucune ligne fantôme ; preset *Épuré* produit des actions épinglées valides ; boutons Diagnostic appellent `onCheckPwaUpdate`/`onClearAppCache` ; CRUD complet Modale 4 + `isDirty` actif.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/scopeModalsHardening.test.ts src/__tests__/themeAndZoom.test.ts`

ACCEPTATION
- Frontière Global (`showUnsecuredBadge`) vs Appareil (`theme`) respectée (`Q20`), zéro champ de lot non livré exposé (`Q19`), Pass-Through préservé.
- Modale 2 (`C4-7`, `Q22`) et Modale 4 (`C4-3`, `C4-4`) 100 % fiables sous `A4`, `scopeModals.test.ts` `< 1 500` l.
````

---

## Prompt 12 : Modale 3, Jours fériés/congés (`Q16`), Ponts `shellModalsBridge` & `templateRegistry` (`C4-1`, `C4-3`, `C4-5`, `C4-6`, `C4-12`–`C4-15`, `C4-18`) [Helium]

````
Prompt 12 : Modale 3, Jours fériés/congés (`Q16`), Ponts `shellModalsBridge` & `templateRegistry` (`C4-1`, `C4-3`, `C4-5`, `C4-6`, `C4-12`–`C4-15`, `C4-18`) [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/modalCarnet*`, `src/ui-kit/modalsCarnetAndShared.ts`, `src/renderer/{shellModalsBridge,shellCarnetSettingsMapper,templateRegistry}.ts`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Rendre Modale 3, ses ponts et la fabrique de Carnets 100 % opérationnels et agnostiques : restaurer le lazy-load Clay 3D (`C4-6`), source unique jours ouvrés/fériés 1 clic/congés en Onglet 2 (`Q16`/`C4-13`), câbler *Corbeille*/*Exporter*/*Notice* et flux `Option B` (`C4-1`), gardes `A4` (`C4-3`), multi-instances `Option M1` (`C3-14`), vues/modules dynamiques (`Q19`/`C4-5`/`C4-18`), et création de Carnet générique sans fuite Zéro Trace (`C4-12`, `C4-14`, `C4-15`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/ui/modals/settingsAndRefTablesModal.ts` (l.228–229), `/reference_historique_v1/src/ui/modals/modulesSelectionModal.ts`.
▸ Strate autorisée : `Socle` (`src/ui-kit/` + `src/renderer/`), zéro référence au Carnet `#1` codée en dur (`C4-14`), zéro fuite Zéro Trace (`C4-15`).
▸ Arbitrages actés : `Q16` (source unique Onglet 2 + import 1 clic fériés nationaux hors-ligne + section explicite jours de congé `leaveDates`), `Q18` (`primaryDateField: 'start'` par défaut), `Q19` (masquage vues/modules/réglages non livrés en Pass-Through).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C1-18`, `C3-14`, `C4-1`, `C4-3`, `C4-4`, `C4-5`, `C4-6`, `C4-12`–`C4-15`, `C4-18`, `C6-3`, `§4.7` `Q16`, `Q19`).
▸ Fichiers : `src/ui-kit/modalCarnetBusinessDaysSection.ts`, `src/ui-kit/modalCarnetBaseTabs.ts`, `src/ui-kit/modalCarnetConfigTabs.ts`, `src/ui-kit/modalCarnetTypes.ts`, `src/ui-kit/modalsCarnetAndShared.ts`, `src/renderer/shellModalsBridge.ts`, `src/renderer/shellCarnetSettingsMapper.ts`, `src/renderer/templateRegistry.ts`.

FICHIERS & SPÉCIFICATIONS
▸ **Découpage conseillé (`<= 22 Ko`/fichier) :** garder `shellModalsBridge.ts` (`21,7 Ko`) sous `22 Ko` en déléguant les helpers d'annuaire/Option B si nécessaire.
▸ `src/ui-kit/modalCarnetBusinessDaysSection.ts` (`Q16`, `C4-13`, `C1-18`) : utiliser les clés Socle `date.wd_short_1..7`, ajouter le sélecteur pays/année + bouton **1 clic « Ajouter les jours fériés »** (`computeNationalHolidays`), et ajouter la **section explicite « Jours de congé »** (`leaveDates`, ajout/suppression `YYYY-MM-DD`).
▸ `src/ui-kit/modalCarnetBaseTabs.ts`, `modalCarnetConfigTabs.ts` & `modalCarnetTypes.ts` :
  • Remplacer `import { CLAY3D_ICON_IDS } from '../theme/clay3dSymbols.ts'` par `ALL_CLAY3D_ICON_IDS` depuis `../theme/icons.ts` + appel paresseux `ensureExtendedIconsLoaded()` à l'ouverture de la Modale 3 (`C4-6`).
  • Supprimer le doublon `workingDays`/`nonWorkingDates` en Onglet 4 (`Q16` / `C4-13`), masquer vues/modules/réglages non livrés en Pass-Through (`Q19` / `C4-5`), utiliser les descripteurs dynamiques `BriquePlugin` (`C4-18`, `C3-15`) et remplacer `nextConfigId` par `generateUuidV7()` (`C4-12`).
▸ `src/ui-kit/modalsCarnetAndShared.ts` (`C4-1`, `C4-3`, `C3-14`) : ajouter en Onglet 5 le bouton *Notice particulière* (`onReopenTemplateNotice`), intercepter toute désactivation de module en Onglet 4 (`detecterUsageDansDonnees` ➔ choix conserver dormant vs purge physique double confirmation `Option B`), permettre d'ajouter/gérer plusieurs instances `categories:<uuidv7>` (`C3-14`), et ajouter verrou `inFlight` + `setLoading` + `try/catch` sur `submitSave` et `delete-carnet` (`C4-3`).
▸ `src/renderer/shellModalsBridge.ts`, `shellCarnetSettingsMapper.ts` & `templateRegistry.ts` :
  • Câbler `onOpenTrash`, `onExportCarnet`, `onReopenTemplateNotice`, `optionalModules`, `availableMenuActions`, `onCheckPwaUpdate`, `onClearAppCache`, et faire rejeter `onSave` sur refus `CommandBus` (`C4-1`, `C4-3`, `C4-18`, `Q22`).
  • Charger tous les annuaires Modale 4 sans plafond `80` (`C4-4` / `C3-1`), retirer la déduplication cassant `Option M1` (`C3-14`) et utiliser `DEFAULT_HIDE_RECURRENCES_BY_DEFAULT` (`C6-3`).
  • Passer la création de Carnet par `listRegisteredTemplates()` sans codage en dur `#1` + utiliser `blueprint.i18nPrefix` (`C4-14`) ; dans `instantiateSpaceFromBlueprint`, n'écrire `defaultPriority` que si `'priorites'` est actif, initialiser `access` en objet `CarnetAccessRule` valide, aligner `trashPolicy`/`archivePolicy` (`C4-2`, `C4-15`), et instancier le bouton de `openTemplateFirstOpenNoticeModal` via `createButton()` avec démontage écouteur dans `onClose` (`C4-12`).

TESTS & CAS E/S
▸ Enrichir `src/__tests__/scopeModalsHardening.test.ts` et `src/__tests__/templateCarnet1.test.ts` :
  • Coutures réelles : cliquer *Corbeille*, *Exporter* et *Notice particulière* en Modale 3 exécute réellement les callbacks ; décocher une brique utilisée déclenche la double confirmation `Option B` ; import 1 clic fériés FR + ajout jour de congé persiste dans `businessDaysConfig` ; créer un Carnet sans `'priorites'` laisse `defaultPriority` absent et `access.visibility === 'private'` (objet) ; zéro import statique vers `clay3dSymbols.ts` dans `modalCarnetBaseTabs.ts`.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/scopeModalsHardening.test.ts src/__tests__/templateCarnet1.test.ts src/__tests__/multiDeviceAndSafConnections.test.ts`

ACCEPTATION
- Lazy-load des 54 icônes Clay 3D restauré (`modalCarnetBaseTabs.ts` ne tire plus `clay3dSymbols.ts`).
- `C4-1`, `C4-3`, `C4-5`, `C4-12`–`C4-15`, `C4-18` et `Q16` vérifiés sans mock, tous modules `<= 22 Ko`.
````

---

## Prompt 13 : Éditeur 6 gabarits, Montage réel Briques `#1`, Brouillons uniques & Dictée vocale (`C3-3`–`C3-6`, `C3-11`, `C3-13`, `C3-14`, `C3-16`, `C1-6`, `C1-7`, `C5-14`, `C6-1`) [Neon]

````
Prompt 13 : Éditeur 6 gabarits, Montage réel Briques `#1`, Brouillons uniques & Dictée vocale (`C3-3`–`C3-6`, `C3-11`, `C3-13`, `C3-14`, `C3-16`, `C1-6`, `C1-7`, `C5-14`, `C6-1`) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/{elementEditor*,voiceQuickCreateModal}.ts` & `src/renderer/{carnetEditor*,rendererHelpers,quickVoiceCreate}.ts`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Assainir complètement la chaîne d'édition et la dictée vocale : pré-scinder `carnetEditorAndNotice.ts` (`> 22 KiB`), monter réellement `priorites`/`durees` + multi-instances `categories:*` via `BriquePlugin` sans import statique `recurrenceSummary*.ts` (`C3-13`, `C3-14`, `C1-17`), unifier les brouillons sur `formDraftsStore` (`C3-6`, `C3-16`), appliquer `Q6`/`Q9`/`Q10`/`Q11`, fermer les fuites Zéro Trace (`C3-11`, `C5-14`, `C3-4`) et câbler décalage dates/cascade WBS (`C1-6`, `C1-7`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/ui/modals/elementEditorAndMediaModal.ts` (l.799–806, 872–956, 1090–1123, 2100–2488, 2845), `/reference_historique_v1/src/ui/core/formDraftPersistenceUi.ts` (l.335–350).
▸ Strate autorisée : `Socle` (hôte éditeur & dictée) + `Brique Zéro Trace` (montage dynamique des champs).
▸ Arbitrages actés : `Q6` (repli modale saisie manuelle si `SpeechRecognition` absent), `Q9` (`recurrenceOriginKey: null` à l'édition d'une règle active — cas `Taratata` `§5.1`), `Q10` (pré-remplissage date principale piloté par `blueprint.prefillPrimaryDateOnCreate` + soumission `Enter` sur titre), `Q11` (conserver bandeau opt-in V2 + nettoyage baseline/fermeture/coffre).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`§5.1`, `C1-6`, `C1-7`, `C1-17`, `C3-3`–`C3-6`, `C3-11`, `C3-13`, `C3-14`, `C3-16`, `C5-14`, `C6-1`, `C6-3`).
▸ Fichiers : `src/ui-kit/elementEditorFields.ts`, `src/ui-kit/elementEditorSections.ts`, `src/ui-kit/elementEditorModal.ts`, `src/renderer/carnetEditorAndNotice.ts`, `src/renderer/carnetEditorDraftHelpers.ts`, `src/renderer/carnetEditorToolsHelpers.ts`, `src/renderer/rendererHelpers.ts`, `src/renderer/quickVoiceCreate.ts`, `src/ui-kit/voiceQuickCreateModal.ts`.

FICHIERS & SPÉCIFICATIONS
▸ **Pré-scission obligatoire (`C6-3`) :** scinder `src/renderer/carnetEditorAndNotice.ts` (`23 361` o ➔ `<= 20 Ko`) en extrayant `src/renderer/carnetEditorSaveHelpers.ts` (sauvegarde, routage récurrence, décalage dates descendants, suppression cascade). Maintenir `elementEditorModal.ts` (`21,9 Ko`) `<= 22 Ko`.
▸ `elementEditorFields.ts`, `elementEditorSections.ts`, `elementEditorModal.ts` :
  • Retirer les contrôles `priorites`/`durees` codés en dur et monter les plugins `BriquePlugin` dans des slots dédiés (`C3-13`), boucler avec `filter` pour créer un accordéon par instance `categories:<uuidv7>` (`C3-14`), et retirer les imports statiques `recurrenceSummary*.ts` (`C1-17`).
  • Afficher `#element-form-hierarchy-lock-hint` et verrouiller statuts terminaux/Supprimer si `descendantIds` actifs (`C3-3`) ; autoriser `endLocal < startLocal` si `timeMode === 'none'` ; lire `carnetPrimaryDateField` dans `updateCapacity` ; soumettre sur `Enter` dans le champ titre (`Q10` / `C3-3`).
▸ `carnetEditorAndNotice.ts`, `carnetEditorSaveHelpers.ts`, `rendererHelpers.ts` :
  • Pré-remplir la date principale (`parent || today`) uniquement si `prefillPrimaryDateOnCreate === true` (`Q10` / `C3-3`) + hériter catégorie filtrée/parent ; router la clôture d'un maître récurrent vers `record.complete_recurrence` (`C3-3`) ; remettre `recurrenceOriginKey: null` lorsqu'une règle de récurrence active est enregistrée (`Q9` / `C6-1` / `§5.1`).
  • Si la date principale d'un parent WBS change, proposer le décalage proportionnel des descendants en `1 Undo` (`C1-6`) ; sur Supprimer un parent actif, ouvrir la modale cascade WBS *Toute la branche / Annuler* (`C1-7`).
  • Zéro Trace (`C3-11`, `C3-14`, `G-4`) : dans `draftToFacets`, n'écrire `facets.durees` que si brique active + valeur non nulle ; forcer `priorityCode: null` si `priorites` inactive ; isoler chaque `categories:<uuidv7>` sans effacer les sœurs ; supprimer `delete nextFacets[key]` (`carnetEditorAndNotice.ts:517`) au profit de Pass-Through `{ enabled: false }` / mise à jour sûre.
▸ `carnetEditorDraftHelpers.ts` (`Q11` / `C3-6`, `C3-16`) : déléguer entièrement le stockage/RAM/TTL aux RPC `form_draft_*` (`formDraftsStore.ts`, zéro seconde `Map` dupliquée), filtrer `visibilityState === 'hidden'`, purger le brouillon sur retour baseline ou fermeture explicite Annuler/`×` même si `draftDirtySeen === false`, et brancher `purgeVaultEditorDrafts` au changement d'utilisateur/Carnet/verrouillage.
▸ `carnetEditorToolsHelpers.ts` (`C3-4`, `C5-14`) : lire `draft.customFieldValues` + `facets.custom` (`C3-4`), forcer strictement `mode: 'edit'` (sans `sourceText` heuristique) pour `interactive-entities`, et déléguer la détection doublon au module chargé `briques/deduplication` (sans réimplémentation).
▸ `quickVoiceCreate.ts` & `voiceQuickCreateModal.ts` (`Q6`, `Q10`, `C3-5`) : ouvrir `voiceQuickCreateModal` quand `SpeechRecognition` est absent ou sur Stop/2ᵉ clic micro (pré-rempli du texte intermédiaire), ajouter bouton « Relancer le micro », notifier toute erreur, et appliquer `prefillPrimaryDateOnCreate` + catégorie filtrée.

TESTS & CAS E/S
▸ Mettre à jour `src/__tests__/elementEditorModal.test.ts`, `src/__tests__/quickVoiceCreate.test.ts`, `src/__tests__/carnet1ToolsAndShareFlow.test.ts` :
  • Coutures réelles : Carnet sans `durees`/`priorites` ➔ sauvegarde produit `0` clé `facets.durees` et `priorityCode: null` ; 2 instances `categories:*` montées et persistées indépendamment ; enregistrer règle récurrente sur fiche héritant d'un `recurrenceOriginKey` le remet à `null` (`Taratata`) ; `mode: 'edit'` ne déclenche aucune heuristique sur notes ; `Enter` sur titre soumet ; dictée sans `SpeechRecognition` ouvre la modale manuelle ; brouillon purgé sur Annuler et `visibilityState === 'hidden'`.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/elementEditorModal.test.ts src/__tests__/quickVoiceCreate.test.ts src/__tests__/carnet1ToolsAndShareFlow.test.ts src/__tests__/opfsAndDrafts.test.ts`

ACCEPTATION
- `carnetEditorAndNotice.ts` & `carnetEditorSaveHelpers.ts` `<= 20 Ko` ; `0` import statique `recurrenceSummary*.ts` dans `elementEditor*.ts` ; `0` `delete nextFacets[...]`.
- Briques `priorites`/`durees`/`categories:*` montées réellement, `Taratata` (`Q9`), `Q6`/`Q10`/`Q11`, `C3-4`, `C3-11`, `C3-16` et `C5-14` vérifiés sans mock.
````


---

## Prompt 14 : Panneau Filtres & Tris V1 (`Q12`, `Q13`), 1er lancement/Hub (`C3-17`, `C4-10`), `@media print` (`C5-8`) & Mode d'emploi (`Q21`/`C5-9`) [Hydrogen]

````
Prompt 14 : Panneau Filtres & Tris V1 (`Q12`, `Q13`), 1er lancement/Hub (`C3-17`, `C4-10`), `@media print` (`C5-8`) & Mode d'emploi (`Q21`/`C5-9`) [Hydrogen]

MODÈLE IA : Hydrogen (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/{viewFilters*,firstRunScreen,carnetsHubScreen,carnetCategoriesManager,mainMenuDrawer}.ts`, `src/renderer/workspaceEntryScreens.ts`, `src/theme/print.css`, `public/docs/mode-d-emploi.html`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Compléter les écrans périphériques et filtres : tri multi-critères empilé + tous les filtres rapides V1 pilotés par descripteurs `BriquePlugin` (`Q12`, `Q13`, `C3-14`, `C3-15`), 3 CTA distincts au 1er lancement + Hub groupé par Catégorie de Carnet (`C3-17`, `C4-10`), impression `@media print` fidèle (`C5-8`) et correctifs rapides du Mode d'emploi (`Q21` / `C5-9`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/domain/filtersSearchAndSort.ts` (l.103–146, 3878–3959), `/reference_historique_v1/src/styles/06-print-touch-responsive.css` (l.62–79).
▸ Strate autorisée : `Socle` (`ui-kit/`, `theme/`, `renderer/`, `public/docs/`).
▸ Arbitrages actés : `Q13` (tri multi-critères empilé + filtres rapides complets V1 maintenant), `Q21` (`?theme=` sur lien tiroir + correction mention médias `.zip` maintenant ; enrichissement complet Mode d'emploi reporté fin `Étape 4`).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C3-7`, `C3-8`, `C3-14`, `C3-15`, `C3-17`, `C4-10`, `C5-8`, `C5-9`, `C6-3`, `§4.7` `Q12`, `Q13`, `Q21`).
▸ Fichiers : `src/ui-kit/viewFiltersSections.ts`, `src/ui-kit/viewFiltersAndZoomPanel.ts`, `src/ui-kit/viewFiltersTypes.ts`, `src/ui-kit/firstRunScreen.ts`, `src/ui-kit/carnetsHubScreen.ts`, `src/ui-kit/carnetCategoriesManager.ts`, `src/renderer/workspaceEntryScreens.ts`, `src/theme/print.css`, `src/ui-kit/mainMenuDrawer.ts`, `public/docs/mode-d-emploi.html`.

FICHIERS & SPÉCIFICATIONS
▸ `viewFiltersSections.ts`, `viewFiltersAndZoomPanel.ts`, `viewFiltersTypes.ts` (`Q12`, `Q13`, `C3-14`, `C3-15`, `C3-17`, `C6-3`) :
  • Ajouter l'éditeur de **tri multi-critères empilé** (`primary_date`, `rank`, `due`, `start`, `priority`, `status`, `categorie`, `duree`, `title`, `updated`) et les **filtres rapides V1** (*En retard*, *Aujourd'hui*, *Cette semaine*, *Ce mois*, *Doublons*, *Unités de périodicité*, *Avec médias*, *Sans catégorie* `__none__`, chips `customStatuses`/`customPriorities`).
  • Grouper les filtres `categories:*` par instance `Option M1` (`C3-14`), piloter les sections briques via les descripteurs `BriquePlugin` (`C3-15`), afficher `syntaxWarning` non bloquant en recherche (`Q12`), utiliser `DEFAULT_HIDE_RECURRENCES_BY_DEFAULT` (`C6-3`) et retirer le ré-export trompeur de `carnetCategoriesManager.ts` dans `viewFiltersAndZoomPanel.ts` (`C3-17`).
▸ `firstRunScreen.ts`, `workspaceEntryScreens.ts`, `carnetsHubScreen.ts` (`C3-17`, `C4-10`) :
  • Exposer distinctement les **3 CTA** du 1er lancement (*Créer* / *Importer une sauvegarde* via `onImportBackup` / *Me connecter pour restaurer*) et relier `setInstallPrompt` au contrôleur `beforeinstallprompt`.
  • Regrouper les Carnets du Hub en sections repliables par Catégorie via `carnetCategoriesManager.ts` (`C3-17`, `C4-10`) et remplacer le texte `⚙` (`carnetsHubScreen.ts:131`) par une icône Clay 3D (`3B`/`22B`).
▸ `src/theme/print.css` (`C5-8`) : consommer les réglages d'impression du Carnet (`@page` dynamique taille/orientation/marges), afficher les valeurs saisies des champs dans `.cami-editor-modal` à l'impression (style texte plat ou miroir imprimable), ajouter `break-inside: avoid` sur `.cami-list-row` et la classe `.cami-print-page-break`.
▸ `src/ui-kit/mainMenuDrawer.ts` & `public/docs/mode-d-emploi.html` (`Q21` / `C5-9`) : passer `?theme=<activeTheme>` sur le lien `./docs/mode-d-emploi.html` du tiroir et aligner la mention des médias `.zip` dans `mode-d-emploi.html` sur la réalité implémentée au Prompt 6 (respecter plafond `<= 30 Ko`).

TESTS & CAS E/S
▸ Mettre à jour `src/__tests__/viewFiltersAndZoomPanel.test.ts`, `src/__tests__/carnetsHubAndSmartMerge.test.ts`, `src/__tests__/navigationShell.test.ts`, `src/__tests__/themeAndZoom.test.ts` :
  • Preuve d'effet métier : ajout de 2 critères de tri + filtre rapide *En retard* / *Sans catégorie* émet un état filtré exact ; brique `priorites`/`recurrences` désactivée masque leurs sections de filtre ; 1er lancement rend les 3 CTA actifs ; Hub groupe les Carnets par catégorie avec icône SVG (zéro `⚙`) ; lien tiroir contient `?theme=forest` quand `forest` est actif.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/viewFiltersAndZoomPanel.test.ts src/__tests__/carnetsHubAndSmartMerge.test.ts src/__tests__/navigationShell.test.ts src/__tests__/themeAndZoom.test.ts`

ACCEPTATION
- Tri multi-critères + filtres rapides V1 + groupement `Option M1` + descripteurs briques opérationnels.
- 3 CTA 1er lancement, Hub groupé sans `⚙`, `@media print` complet et `?theme=` Mode d'emploi validés.
````

---

## Prompt 15 : Vue Liste générique 58 Templates, Repliage, DnD, Corbeille & Entités (`C1-8`, `C2-6`, `C2-7`, `C2-9`–`C2-14`, `Q14`/`C3-9`, `C4-2`, `C5-13`) [Helium]

````
Prompt 15 : Vue Liste générique 58 Templates, Repliage, DnD, Corbeille & Entités (`C1-8`, `C2-6`, `C2-7`, `C2-9`–`C2-14`, `Q14`/`C3-9`, `C4-2`, `C5-13`) [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/views/list/*` & `src/theme/base.css` (1 règle `.cami-list-primary-date`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Finaliser la généricité 58 Templates et la parité V1 de la Vue Liste : rendu de tous les `customFields` `showInList: true` (`C2-12`), DnD basé sur `carnetPrimaryDateField` & capacité générique `allowNesting` (`C2-13`, `C2-14`), visuel `Q14` (Date principale couleur `Critique` sur autres retards), préfixe `(k) Titre` (`C1-8`), double-clic chevron récursif (`C2-6`), *Vider la corbeille* (`C4-2`), montage paresseux `interactive-entities` (`C5-13`) et suppression de tout import statique `recurrenceSummary*.ts` (`C1-17`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/ui/views/listAndDailyViews.ts` (l.1537–1559), `/reference_historique_v1/src/ui/views/surgicalAndProgressiveView.ts` (l.348, 432–455), `/reference_historique_v1/src/domain/recurrenceMath.ts` (l.259–276 `formatElementDisplayTitle`).
▸ Strate autorisée : `Socle` (`src/views/list/*`), **zéro référence en dur aux briques optionnelles** (préparation directe au détecteur `G-5(c)` du Prompt 17).
▸ Arbitrages actés : `Q14` (seul `Urgent && retard` passe `Critique` ; pour les autres éléments en retard, bordure et badge gardent la couleur de leur priorité mais la **Date principale** prend la couleur `Critique`).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C1-8`, `C1-17`, `C2-6`, `C2-7`, `C2-9`–`C2-14`, `C3-9`, `C4-2`, `C5-13`, `§4.7` `Q14`, `Q17`).
▸ Fichiers : `src/views/list/index.ts`, `src/views/list/listViewRowRenderer.ts`, `src/views/list/listViewPrimaryDateHelpers.ts`, `src/views/list/listViewRowDetails.ts`, `src/views/list/listViewDndPlan.ts`, `src/views/list/listViewDragAndDrop.ts`, `src/views/list/listViewDragVisuals.ts`, `src/views/list/listViewWbsHelpers.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/views/list/index.ts` : regrouper l'activation + dépliage détail d'une ligne via un callback combiné unique (`onToggleRowActivation` ➔ 1 seul rendu, `C2-10`) ; ajouter le bouton *Vider la corbeille* dans l'en-tête Corbeille (double confirmation, `C4-2`) ; autoriser la sélection en Lecture seule (`C2-7`).
▸ `src/views/list/listViewRowRenderer.ts` & `listViewPrimaryDateHelpers.ts` :
  • Retirer l'import statique `recurrenceSummary*.ts` et consommer le résumé fourni par hook `BriquePlugin` (`C1-17`).
  • Afficher `(${occurrenceDayIndex}) ${rec.title}` dès `occurrenceDayTotal > 1 && occurrenceDayIndex >= 2` sans altérer le titre stocké (`C1-8`).
  • Appliquer la règle visuelle **`Q14`** (`C3-9`) : sur tout élément actif en retard hors `Urgent`, conserver la couleur de bordure et de badge de sa priorité, mais appliquer la couleur `Critique` sur `.cami-list-primary-date`.
  • Rendre de façon générique tout `CustomFieldSchema` non-date avec `showInList: true` (ou `visibleFieldIds`) via un formateur pur partagé (`C2-12`).
  • Ajouter `dblclick` sur `.cami-list-expand` pour déplier récursivement toute la sous-arborescence (`C2-6`) ; unifier `tabindex="0"` par ligne (`C2-9`) ; utiliser l'attribut générique `data-dnd-non-nestable` (`allowNesting === false`, `C2-14`).
▸ `src/views/list/listViewRowDetails.ts` :
  • Retirer l'import statique `recurrenceSummary*.ts` et l'import direct `interactiveEntitiesDetector.ts` ; monter paresseusement la brique `interactive-entities` (`mode: 'read'`, avec `mapProvider`, `interactiveEntitiesHeuristicEnabled` de Modale 2 et garde `isInteractiveEntitiesVaultScoped`, `C5-13`).
  • Remplacer `'Oui'`/`'Non'` en dur par `i18nSvc.t('common.yes')`/`t('common.no')` (`C2-11`), et conditionner le bouton d'édition maître au descripteur générique de ligne (`C1-17`, `C2-14`).
▸ `listViewDndPlan.ts`, `listViewDragAndDrop.ts`, `listViewDragVisuals.ts`, `listViewWbsHelpers.ts` & `base.css` :
  • Transmettre `carnetPrimaryDateField` à `computeHierarchyMovePlan` et calculer `adoptedPrimaryDate`/`descendantDateShiftDays` via `readRecordPrimaryDateIso` (`C2-13`).
  • Remplacer `isVirtual` / `data-virtual-occurrence` par `data-dnd-non-nestable` (`C2-14`), exclure les lignes non déplaçables dans `getDirectSiblings` (`Alt+↑/↓`, `C2-9`) et aligner `user-select` sur `.cami-list-primary-date` (`C2-10`).

TESTS & CAS E/S
▸ Mettre à jour `src/__tests__/listView.test.ts` (`1 268` l. — rester `< 1 350` l. en fusionnant/mettant à jour les cas existants), `src/__tests__/listViewDndPlan.test.ts`, `src/__tests__/briqueInteractiveEntities.test.ts` :
  • Cas V1 & 58 Templates : champ `money_cents`/`select` avec `showInList: true` visible ligne repliée ; élément `normale` en retard conserve sa bordure/badge `normale` avec `.cami-list-primary-date` en classe `Critique` ; `(2) Titre` affiché ; `dblclick` chevron déplie récursivement 3 niveaux ; `computeHierarchyMovePlan` décale `custom:date_echeance` ; `listViewRowDetails` respecte `interactiveEntitiesHeuristicEnabled: false` et `vault_keys`.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/listView.test.ts src/__tests__/listViewDndPlan.test.ts src/__tests__/briqueInteractiveEntities.test.ts`

ACCEPTATION
- `0` import statique `recurrenceSummary*.ts` ni référence brique optionnelle en dur dans `src/views/list/`.
- `C2-12`, `C2-13`, `C2-14`, `Q14`, `C1-8`, `C2-6`, `C4-2` (*Vider*) et `C5-13` vérifiés ; tous fichiers `<= 22 Ko` et `listView.test.ts < 1 350` l.
````

---

## Prompt 16 : Couture Actions, WBS, Compteur V1 `#header-total-elements` (`Q5`), Barre fixe (`Q1`) & Lazy `shareChannels` (`C1-1`–`C1-9`, `C1-16`, `C3-1`, `C3-2`, `C5-15`) [Neon]

````
Prompt 16 : Couture Actions, WBS, Compteur V1 `#header-total-elements` (`Q5`), Barre fixe (`Q1`) & Lazy `shareChannels` (`C1-1`–`C1-9`, `C1-16`, `C3-1`, `C3-2`, `C5-15`) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT : `src/renderer/{listCompletionHelpers,hierarchyMoveHelpers,recurrenceExceptionDndHelpers,rendererShellActions,carnetToolsAndShareBridge,workspaceViewBuilder,workspaceRecordsList}.ts`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Raccorder proprement les actions métier du `renderer/` aux moteurs assainis : `toggle_done` groupé/unitaire unifié avec WBS + récurrences + Zéro Trace (`C1-1`, `C1-2`, `C1-16`), décalage/réabsorption DnD complets (`C1-4`, `C1-6`, `C1-9`, `C2-13`), modale cascade WBS générique (`C1-7`), barre fixe complète V1 + mode Corbeille (`Q1`/`C2-4`, `C4-2`), compteur V1 `#header-total-elements` sans plafond `80` (`Q5`/`C3-1`/`C3-2`), Zéro Trace fallback (`C3-11`) et `import()` dynamique de `shareChannels.ts` (`C5-15`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/domain/hierarchyAndSelection.ts` (l.219–284, 1395–1444, 3182–3192 `countGlobalHeaderElements`), `/reference_historique_v1/src/ui/views/surgicalAndProgressiveView.ts` (l.323–331).
▸ Strate autorisée : `Socle` (`src/renderer/`), avec garde stricte `isRecurrencesModuleEnabled` et `0` chargement statique de `shareChannels.ts`.
▸ Arbitrages actés : `Q1` (barre fixe unique V2 enrichie `+ Sous-élément`, `Monter`/`Descendre`, icônes Clay 3D + mode Corbeille *Restaurer*/*Purger*), `Q5` (`#header-total-elements` = feuilles actives globales hors parents/virtuels, indépendant des filtres, réagit uniquement à *Afficher terminées*).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`C1-1`–`C1-4`, `C1-6`, `C1-7`, `C1-9`, `C1-13`, `C1-16`, `C2-4`, `C3-1`, `C3-2`, `C3-8`, `C3-11`, `C4-2`, `C5-15`, `C6-2`, `§4.7` `Q1`, `Q5`).
▸ Fichiers : `src/renderer/listCompletionHelpers.ts`, `src/renderer/hierarchyMoveHelpers.ts`, `src/renderer/recurrenceExceptionDndHelpers.ts`, `src/renderer/rendererShellActions.ts`, `src/renderer/carnetToolsAndShareBridge.ts`, `src/renderer/workspaceViewBuilder.ts`, `src/renderer/workspaceRecordsList.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `listCompletionHelpers.ts` (`C1-1`, `C1-2`, `C1-16`) : faire passer le lot `toggle_done` (`targetIds.length > 1`) par la même logique métier que le cas unitaire : `archivedAtMs: null` sur toute réouverture, contrôle WBS `collectActiveWbsDescendants` (y compris avant clôture de maître récurrent `C1-2`), et routage vers `record.complete_recurrence` uniquement si `isRecurrencesModuleEnabled(enabledModules)` en `1 Undo` atomique (`dispatchBatch`).
▸ `hierarchyMoveHelpers.ts` & `recurrenceExceptionDndHelpers.ts` (`C1-4`, `C1-6`, `C1-9`, `C1-16`, `C2-13`) : utiliser `carnetPrimaryDateField` pour `primarySource`, décaler `facets.custom[fieldId]`, réouvrir `archivable` + `archivedAtMs: null` ; dans `tryReabsorbExceptionOnDrop`, retour immédiat `false` sans `import()` si `recurrences` désactivée (`C1-16`), sinon passer `readSpaceBusinessDaysConfig(ctx.activeSpace)` (avec `leaveDates`) à `expandRecurrenceWindow` (`C1-9`).
▸ `rendererShellActions.ts` & `carnetToolsAndShareBridge.ts` (`C1-3`, `C1-7`, `C3-1`, `C3-3`, `C5-15`) :
  • Modale WBS générique paramétrée (*Terminer* / *Corbeille* / *Archiver* : « Toute la branche » ou « Annuler ») dans tous les handlers suppression/archivage (`C1-7`).
  • Charger `parentCandidates` via `listSpaceWbsIndex` (sans plafond `80`) en excluant toute virtuelle et `supprime` (`C1-3`, `C3-1`), et transmettre `onEvaluateCapacity` uniformément (`C3-3`).
  • Déplacer `import('../compute/shareChannels.ts')` en `await import(...)` dynamique dans `openShareForRecords()` (`C5-15`).
▸ `workspaceViewBuilder.ts` & `workspaceRecordsList.ts` (`Q1`/`C2-4`, `Q5`/`C3-1`/`C3-2`, `C3-8`, `C3-11`, `C4-2`) :
  • Aligner `createOperationalBarActions` sur `Q1` (`sub_element` `37B`, `move_up` `35B`, `move_down` `36B`, icônes Clay 3D sur tous les boutons) et, en mode Corbeille (`includeTrashed`), exposer uniquement *Restaurer* et *Purger* (idem dans le fallback `workspaceRecordsList.ts`, `C4-2`).
  • Remplacer `limit: 500` par `querySpaceStatusCounts` + `listSpaceWbsIndex` (`C3-1`) et calculer `#header-total-elements` selon `Q5` (feuilles actives globales hors parents WBS et hors virtuelles, réagissant uniquement à *Afficher terminées*, `C3-2`, `C6-2`).
  • Zéro Trace (`C3-11`) : `priorityCode: null` si `priorites` inactive, garder badges/filtres résiduels par `enabledModules`, et transmettre `sortCriteria[]` + `dateRange` `custom:*` (`C3-8`).

TESTS & CAS E/S
▸ **Scission obligatoire avant ajout :** `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` fait `1 494` l. (`> 1 350` l.) — créer un fichier frère `src/__tests__/zeroTraceAndBulkWbsFlow.test.ts` enregistré dans `package.json` (`test` & `test:ui`).
▸ Coutures réelles & non-fuite (`C1-13`) : Carnet avec `recurrences` désactivée + facette résiduelle ➔ `toggle_done` traite l'élément comme ponctuel, DnD ne tente aucune réabsorption, `show_recurrences` absent ; lot `toggle_done` sur 2 fiches (dont 1 maître récurrent et 1 parent avec enfant actif) propose cascade et exécute en `1 Undo` ; `#header-total-elements` sur Carnet > `90` fiches compte les seules feuilles globales et reste invariant quand un filtre texte est saisi ; mode Corbeille n'expose que *Restaurer*/*Purger*.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/zeroTraceAndBulkWbsFlow.test.ts src/__tests__/carnet1CoreFlow.test.ts src/__tests__/carnet1ToolsAndShareFlow.test.ts`

ACCEPTATION
- `shareChannels.ts` absent du graphe d'imports statiques de boot (`C5-15`) ; `0` troncature `80` dans `workspaceViewBuilder.ts`.
- `Q1`, `Q5`, `C1-1`–`C1-9`, `C1-16`, `C3-11` et `C4-2` vérifiés par coutures réelles sans mock ; `listCountersDoneRecurrencesFlow.test.ts < 1 500` l.
````

---

## Prompt 17 : Couture Cycle/Hôte, `toggle_expand_all` (`Q4`), Capacité (`Q15`), Verrouillage `G-5` + `G-4` & `RECETTE_UTILISATEUR.md` (`C6-3`, `C6-5`) [Neon]

````
Prompt 17 : Couture Cycle/Hôte, `toggle_expand_all` (`Q4`), Capacité (`Q15`), Verrouillage `G-5` + `G-4` & `RECETTE_UTILISATEUR.md` (`C6-3`, `C6-5`) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT : `src/renderer/{carnetViewHost,rendererWorkspaceCycle*,listRecurrenceProjection,universalRenderer}.ts` + Garde-fou `G-5`/`G-4` + Docs vivantes
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Achever la couture complète du shell en pré-scindant les 2 derniers modules `> 22 KiB` (`carnetViewHost.ts` et `rendererWorkspaceCycle.ts`, `C6-3`), aligner `toggle_expand_all` (`Q4`), la projection paresseuse `(k) Titre` (`C1-8`, `C1-17`), `planification-capacite` (`Q15`/`C3-10`), les toasts/politique Corbeille (`C4-2`) et `invalidateAllUndo` (`C5-2`), puis **verrouiller mécaniquement `G-5` et `G-4` (`delete *Facets`)** et rafraîchir `RECETTE_UTILISATEUR.md` + `ARCHITECTURE_MAP.md` (`C6-5`, `C1-18`).

PARITÉ V1 & LOCALISATION
▸ Sources V1 vérifiées 1-à-1 : `/reference_historique_v1/src/ui/views/listAndDailyViews.ts` (l.2921–3048 `hdr-toggle-expand-all`), `/reference_historique_v1/src/ui/modals/elementEditorAndMediaModal.ts` (l.3381–3405 toasts Corbeille).
▸ Strate autorisée : `Socle` (`src/renderer/`, `src/__tests__/`) + docs vivantes (`RECETTE_UTILISATEUR.md`, `ARCHITECTURE_MAP.md`).
▸ Arbitrages actés : `Q4` (`toggle_expand_all` bascule `expandedWbsIds` + `expandedDetailIds`, actif dès `items.length > 0`, resynchro `pushHdr`) ; `Q15` (capacité nourrie sur toutes les fiches actives non filtrées + rafraîchissement immédiat après report manuel).

LECTURES PRÉALABLES
▸ Profil 1 + `SUIVI_ECARTS_V1_V2.md` (`§4.8` `G-4`/`G-5`, `C1-8`, `C1-15`, `C1-17`, `C1-18`, `C2-5`, `C2-10`, `C3-10`, `C4-2`, `C5-2`, `C6-3`, `C6-5`).
▸ Fichiers : `src/renderer/carnetViewHost.ts`, `src/renderer/rendererWorkspaceCycle.ts`, `src/renderer/rendererWorkspaceCycleHelpers.ts`, `src/renderer/listRecurrenceProjection.ts`, `src/renderer/universalRenderer.ts`, `src/__tests__/architectureBrowserAndCssGuard.ts`, `src/__tests__/architectureGuardCapitalisation.test.ts`.

FICHIERS & SPÉCIFICATIONS
▸ **Pré-scissions obligatoires (`C6-3`) :**
  • Scinder `src/renderer/carnetViewHost.ts` (`23 198` o ➔ `<= 20 Ko`) via `src/renderer/carnetViewHostBriquesHelpers.ts`.
  • Scinder `src/renderer/rendererWorkspaceCycle.ts` (`23 192` o ➔ `<= 20 Ko`) via `src/renderer/rendererWorkspaceCycleActions.ts`.
▸ `carnetViewHost.ts` & sous-module (`Q15`, `C3-10`, `Q12`) : alimenter `mountCapacity` avec l'ensemble des fiches actives non filtrées du Carnet (sans troncature `80`), câbler `onAutoReportApplied ➔ onRequestRefresh`, et rendre `validateWorkspaceSearchQuery` non bloquant (affichage `syntaxWarning` sans geler le filtrage, `C3-7`).
▸ `rendererWorkspaceCycle.ts`, `rendererWorkspaceCycleActions.ts`, `rendererWorkspaceCycleHelpers.ts`, `listRecurrenceProjection.ts`, `universalRenderer.ts` :
  • `Q4` / `C2-5` : `toggleExpandAll` bascule conjointement `expandedWbsIds` et `expandedDetailIds`, reste actif dès `items.length > 0`, et rappelle `pushHdr(...)` après `onToggleExpand`, `onToggleDetails`, `dblclick` récursif et `toggleExpandAll`.
  • `C2-10` : regrouper activation + détails dans un unique `syncLiveViewState()` (1 seul rendu par clic).
  • `C4-2` : émettre `pushUndoToast` sur `record.restore` (avec mention explicite si `parentDetachedToRoot`), toast info sur `record.purge` / *Vider la corbeille*, et évaluer non intrusivement `trashPolicy` (seuil/rétention).
  • `C3-10` : supprimer `buildCapacityEvaluator` dupliqué dans `rendererWorkspaceCycleHelpers.ts` au profit de `capacityPlannerMath.ts` (`briqueConfigs['planification-capacite']` + `businessDaysConfig`).
  • `C1-8`, `C1-15`, `C1-17`, `C5-2`, `C6-3` : renseigner `occurrenceDayIndex`/`occurrenceDayTotal` dans `listRecurrenceProjection.ts` (chargé paresseusement via hook `recurrences`), garder `show_recurrences` par `isRecurrencesModuleEnabled` + `DEFAULT_HIDE_RECURRENCES_BY_DEFAULT` dans `universalRenderer.ts`, et appeler `commandBus.invalidateAllUndo()` dans `onAfterRestore`.
▸ **Activation finale `G-5` + `G-4` (`delete *Facets[...]`) (`§4.8`) :** dans `architectureBrowserAndCssGuard.ts` & `architectureGuardCapitalisation.test.ts` :
  • `G-4` : interdire `delete *Facets[...]` dans `src/renderer/` et `src/briques/`.
  • `G-5` : (a) aucun fichier `src/data-engine/*.ts` ou `src/compute/*.ts` orphelin hors `src/__tests__/` ; (b) interdiction d'import statique vers `clay3dSymbols.ts` (hors registre) et `shareChannels.ts` depuis le graphe de boot ; (c) zéro référence en dur aux briques optionnelles dans `src/views/` hors contrat générique `BriquePlugin`. Auto-tests synthétiques positifs/négatifs inclus.
▸ **Docs vivantes (`C6-5`, `C1-18`) :** actualiser les items obsolètes de `regles-evolutions/RECETTE_UTILISATEUR.md` et corriger le chemin `src/i18n/recurrenceSummary*.ts` + les nouveaux sous-modules dans `/ARCHITECTURE_MAP.md`.

TESTS & CAS E/S
▸ **Scission obligatoire avant ajout :** `src/__tests__/universalRenderer.test.ts` fait `1 455` l. (`> 1 350` l.) — créer `src/__tests__/workspaceExpandCapacityAndUndo.test.ts` enregistré dans `package.json` (`test` & `test:ui`).
▸ Coutures réelles : `toggle_expand_all` bascule à la fois WBS et détails sur Carnet sans sous-élément et resynchronise `pressed` après clic unitaire ; 1 seul re-rendu liste par clic carte ; `onAfterRestore` vide la pile `Undo` ; `G-4` (`delete *Facets`) et `G-5` (`a`/`b`/`c`) 100 % verts sur tout le dépôt.

VÉRIFICATIONS (Palier 1 strict)
▸ `timeout -k 3 45s npm run lint`
▸ `timeout -k 3 35s npm run test:guard`
▸ `timeout -k 3 45s npm run test:files -- src/__tests__/workspaceExpandCapacityAndUndo.test.ts src/__tests__/architectureGuardCapitalisation.test.ts src/__tests__/zeroTraceAndBulkWbsFlow.test.ts`

ACCEPTATION
- Les 6 modules `> 22 KiB` de `C6-3` sont tous `<= 20 Ko` ; `G-1`–`G-5` 100 % actifs et verts.
- `Q4`, `Q15`, `C1-8`, `C1-15`, `C1-17`, `C2-10`, `C4-2`, `C5-2` et `C6-5` vérifiés sans mock.
````

---

## Prompt 18 : Audit complet & Assainissement du Plan Correctif Consolidé `C-1`–`C-6` (`Prompt N+1` unique) [Neon]

````
Prompt 18 : Audit complet & Assainissement du Plan Correctif Consolidé `C-1`–`C-6` (`Prompt N+1` unique) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit complet en 6 étapes du Plan Correctif Consolidé `C-1`–`C-6` (Prompts 1 à 17 — `84` IDs arbitrés + `5` détecteurs `G-1`–`G-5`) — protocole `/regles-evolutions/GABARITS_AUDITS.md` (§1 & §2)
VERSION : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Auditer en lecture seule l'ensemble de la série corrective (Prompts 1 à 17), exécuter la batterie complète Palier 3 + recette navigateur réel Chromium (`1280×800` & `390×844`), consigner les constats dans `/regles-evolutions/Audit_Etat_Situation_Correctif_C1_C6.md`, soumettre les options d'arbitrage et STOPPER avant tout assainissement (Étapes 1–4), puis appliquer le périmètre arbitré, consolider dans `HISTORIQUE_ETAPES_AUDITS.md` & `SUIVI_ECARTS_V1_V2.md` et capitaliser (Étapes 5–6).

LECTURES & CIBLES
▸ Profil 2 ciblé : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/GABARITS_AUDITS.md` (§1–§2), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.7`, `§4.8`, `§5.1`) et les fichiers modifiés/créés en Prompts 1–17.
▸ Points de vigilance spécifiques : (1) étanchéité Zéro Trace complète (`recurrences`, `priorites`, `durees`, `categories` multi-instances `Option M1`) sur Carnet hors `#1` ; (2) budget boot `dist/assets/index-*.js < 500 kB` (et contrôle seuil préventif `440 kB` après sortie de `recurrenceSummary*.ts`, `clay3dSymbols.ts` et `shareChannels.ts`) ; (3) parité SQL vs RAM sans troncature `80`, clôture maître `Q9` (`Taratata`) et report manuel `Q15` (2 modes) ; (4) `0` module `src/` `> 22 KiB` non justifié et `0` fichier `.test.ts >= 1 500` l. ; (5) `0` modification hors périmètre sur les `11` IDs exclus (`Volontaire V2` / Acquis / `C6-4`).

DÉROULEMENT (6 ÉTAPES — `/regles-evolutions/GABARITS_AUDITS.md §1`)
1. Batterie mécanique complète Palier 3 séquentielle (`timeout -k 3 45s npm run lint` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 25s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 35s npm run test:guard` sur `dist/`) + inspection lecture seule des coutures réelles bout-en-bout (`Hôte ➔ Plugin ➔ Moteur ➔ DOM`) + contrôle par exception `Règles ➔ Code` et `V1 ➔ V2`.
2. Recette navigateur réel Chromium (`1280×800` + `390×844`, `timeout -k 2 10s playwright-cli close-all` avant/après, `0` erreur console) exerçant : parcours nominal création/édition/filtres/multi-tri/ZIP, `1` état d'erreur en modale ouverte (Modale 3/4), `1` cycle aller-retour récurrence `Q9` + Corbeille + Undo, `1` vrai clic souris dans un conteneur `draggable`, historique préalable `[PREV_URL, APP_URL]` (`ModalStack`), et vérification visuelle `Q2` (Ligne 2 `icon_only` infobulles), `Q6` (micro extrême droite), `Q7` (`[ Annuler ]` droite), `Q14` (Date principale couleur `Critique`).
3. Sauvegarder `/regles-evolutions/Audit_Etat_Situation_Correctif_C1_C6.md` (`EN ATTENTE D'ARBITRAGE`), afficher synthèse + options A/B/C/D + message de commit, et STOPPER à l'Étape 4.
4. Après accord explicite : exécuter Étapes 5–6 (micro-passes `<= 5–6` fichiers si nécessaire, consolidation `HISTORIQUE_ETAPES_AUDITS.md`, mise à jour statut clôture dans `SUIVI_ECARTS_V1_V2.md`, suppression rapport temporaire, synchro `ARCHITECTURE_MAP.md` / `COCKPIT_PROJET.md §1` / `ETAT_REPRISE.md`, puis Porte d'arrêt Étape 6 Capitalisation).
````
