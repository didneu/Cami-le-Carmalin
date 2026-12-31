# Prompts Actifs — Audits (`C-3`–`C-6`), Arbitrage Global (`Prompt 9`) & Phase 8 (`Prompt 10`)

> **Prompts clôturés (`v2.0.0.0`) :**
> - **Prompt 1 (`Option 2C`) :** réactivation récurrente alignée V1 — *Validé*.
> - **Prompt 2 (`A1 + B1`) :** verrou Parité V1 & 4 Strates + `SUIVI_ECARTS_V1_V2.md` — *Validé*.
> - **Prompt 3 (`C-1` — Statuts/WBS/Récurrences) :** `18` constats (`C1-1`–`C1-18`, `§4.1`) · **`C1-11` acté** *(pré-sélection auto modifiable + `"M:W"`)*.
> - **Prompt 4 (`C-2` — Vue Liste, En-tête, Barre d'actions, DnD & Raccourcis) :** `16` constats (`C2-1`–`C2-16`, `§4.2`) · **`C2-5`** *(portée `13B`)* et **`C2-16`** *(`#brand-logo`)* **reportés au Prompt 9** *(comme `§2.4`)*.
>
> **Cadre acté (`31/12/2026` — Option 3 + Séparation `8 / 9 / 10`) :** `0` modification `src/` sur `Prompts 5`–`10` · **Aucun arbitrage dans `Prompts 5`–`8`** : tous les points ouverts (`§2.4`, `Prompts 4`–`8`) sont reportés au **Prompt 9** *(zéro redondance + regroupement intelligent pour décider)* ; génération des prompts correctifs au **Prompt 10** *(regroupement intelligent pour corriger)*.
> **Restant :** `6×Neon` (`1` prompt = `1` nouveau chat vierge · `APP_VERSION` = `v2.0.0.0` · Push GitHub après chaque prompt).

---

## Prompt 5 : Audit Parité V1 & Répartition — Lot `C-3` (Éditeur, Brouillons, Dictée, Filtres/Tris/Recherche, Compteurs & Briques `#1`) [Neon]

````
Prompt 5 : Audit Parité V1 & Répartition — Lot `C-3` (Éditeur, Brouillons, Dictée, Filtres/Tris/Recherche, Compteurs & Briques `#1`) [Neon]

MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
CADRE OPTION 3 + REPORT AU PROMPT 9 : `0` codage et `0` arbitrage ici. Tout point métier ambigu ou `Volontaire V2` est consigné dans `SUIVI_ECARTS_V1_V2.md` avec la mention « Reporté à l'arbitrage global du Prompt 9 ».

OBJECTIF
Auditer en lecture seule le Lot `C-3` (Éditeur 6 gabarits, Brouillons automatiques, Dictée vocale, Filtres/Tris/Recherche WBS, Compteurs et Briques `#1` : `priorites`, `durees`, `categories`, `planification-capacite`) sur les 2 axes (*Parité V1 ➔ V2* + *Répartition 4 Strates*), consigner les constats inédits dans `SUIVI_ECARTS_V1_V2.md` (sans dupliquer `C-1`/`C-2`) et STOPPER sans toucher `src/`.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§4.1`, `§4.2`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.1`–`§4.2`).
▸ Référence V1 : `/reference_historique_v1/src/domain/{filtersSearchAndSort,modulesAndStates}.ts`, `/reference_historique_v1/src/ui/modals/` (éditeur, filtres, catégories), `/reference_historique_v1/src/__tests__/hierarchyAndFilters.test.ts`.
▸ Cibles V2 : `src/ui-kit/{carnetCategoriesManager,voiceQuickCreateModal,elementEditorDraftBanner}*`, modales éditeur & filtres (`grep -rn`), `src/renderer/{carnetEditorAndNotice,carnetEditorDraftHelpers,carnetEditorToolsHelpers,workspaceRecordsList,quickVoiceCreate}.ts`, `src/data-engine/{recordsQueryEngine,formDraftsStore}.ts`, `src/compute/{searchQueryMatcher,searchRegexMatcher,searchAncestorBranches,primaryDateMath}.ts`, `src/briques/{priorites,durees,categories,planification-capacite}/*`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : champs, valeurs par défaut, validations, raccourcis, annulation/brouillons éditeur, filtres/tris/recherche booléenne-regex + ancêtres WBS, compteurs (`#header-total-elements`, masquage Terminé/Archivable/Récurrences) et briques `priorites`, `durees`, `categories`, `planification-capacite` (renvoyer à `C1-x`/`C2-x` sans doublon).
▸ Axe 2 — Bonne répartition : auditer `carnetCategoriesManager` (`ui-kit/` vs `briques/categories/`), tri `critique_dynamic` (`recordsQueryEngine.ts`/`workspaceRecordsList.ts` vs `priorites`), filtres/tris/sections de briques optionnelles, Zéro Trace (`Option B`) et multi-instanciation `Option M1` (`categories`).

LIVRABLE & PORTE D'ARRÊT
▸ Consigner `C3-1`, `C3-2`… dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4` + `§4.3`, statut `Audité (correctifs différés après C-6 — Option 3)`), en taguant « Reporté à l'arbitrage global du Prompt 9 » tout point ambigu ou `Volontaire V2`.
▸ Lancer `timeout -k 3 35s npm run test:guard`, présenter la synthèse (sans arbitrage) et **STOPPER sans modifier `src/`**.
````

---

## Prompt 6 : Audit Parité V1 & Répartition — Lot `C-4` (Paramétrages, Modales 1–4, Thèmes, Tailles/Polices, Clay 3D, Corbeille, Notifications & Progression) [Neon]

````
Prompt 6 : Audit Parité V1 & Répartition — Lot `C-4` (Paramétrages, Modales 1–4, Thèmes, Tailles/Polices, Clay 3D, Corbeille, Notifications & Progression) [Neon]

MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
CADRE OPTION 3 + REPORT AU PROMPT 9 : `0` codage et `0` arbitrage ici. Tout point métier ambigu ou `Volontaire V2` est consigné dans `SUIVI_ECARTS_V1_V2.md` avec la mention « Reporté à l'arbitrage global du Prompt 9 ».

OBJECTIF
Auditer en lecture seule le Lot `C-4` (Paramétrages globaux & Carnet, Modales 1–4, Thèmes, Tailles/Polices/Zoom, Clay 3D, Corbeille, Notifications `4B`, Barre de progression et Template `#1` + Notice) sur les 2 axes (*Parité V1 ➔ V2* + *Répartition Global / Carnet / Template / Brique*), consigner les constats inédits dans `SUIVI_ECARTS_V1_V2.md` (sans dupliquer `C-1`–`C-3`) et STOPPER sans toucher `src/`.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_UI_UX.md` (TdM), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.1`–`§4.3`, ex. `C1-15`, `C1-18`, `C2-1`, `C2-2`, `C2-11`).
▸ Référence V1 : `/reference_historique_v1/src/ui/core/clay3dIcons.ts`, `/reference_historique_v1/src/styles/*`, `/reference_historique_v1/src/domain/referenceTablesAndSchema.ts`, `/reference_historique_v1/src/ui/modals/` (paramètres, corbeille, affichage).
▸ Cibles V2 : `src/theme/*`, `src/ui-kit/{modal*,zoomPanelAndPinch,notifications,progressFeedback,bannersAndOpfsScreens,firstRunScreen,carnetsHubScreen}.ts`, `src/renderer/{shellCarnetSettingsMapper,shellModalsBridge,rendererPreferences,templateRegistry}.ts`, `src/templates/01-carnet-echeances.json`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : 4 thèmes, tailles/polices/hauteurs/icônes Clay 3D (`1B`–`72B`), jours chômés & fériés, Corbeille (restauration, purge, parent absent), notifications et ergonomie des 4 modales (renvoyer à `C1-x`–`C3-x` sans doublon).
▸ Axe 2 — Bonne répartition : frontière Préférences globales (`app_global_preferences` / `device_profiles`), Réglages Carnet (`spaces.payload`), Déclaratif Template (`01-carnet-echeances.json` + notice `#1`) et Briques optionnelles (`modalCarnetBusinessDaysSection`, cas `#1` en dur dans `templateRegistry`/`carnetEditorAndNotice`).

LIVRABLE & PORTE D'ARRÊT
▸ Consigner `C4-1`, `C4-2`… dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4` + `§4.4`, statut `Audité (correctifs différés après C-6 — Option 3)`), en taguant « Reporté à l'arbitrage global du Prompt 9 » tout point ambigu ou `Volontaire V2`.
▸ Lancer `timeout -k 3 35s npm run test:guard`, présenter la synthèse (sans arbitrage) et **STOPPER sans modifier `src/`**.
````

---

## Prompt 7 : Audit Parité V1 & Répartition — Lot `C-5` (ZIP, Import/Export, Synchro Drive/SAF, Multi-postes, Impression HTML, Entités, Dédoublonnage & Mode d'emploi) [Neon]

````
Prompt 7 : Audit Parité V1 & Répartition — Lot `C-5` (ZIP, Import/Export, Synchro Drive/SAF, Multi-postes, Impression HTML, Entités, Dédoublonnage & Mode d'emploi) [Neon]

MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
CADRE OPTION 3 + REPORT AU PROMPT 9 : `0` codage et `0` arbitrage ici. Tout point métier ambigu ou `Volontaire V2` est consigné dans `SUIVI_ECARTS_V1_V2.md` avec la mention « Reporté à l'arbitrage global du Prompt 9 ».

OBJECTIF
Auditer en lecture seule le Lot `C-5` (Sauvegarde/Restauration `.zip` + fusion intelligente, Import/Export CSV, Synchro Drive/Local/SAF, Multi-postes, Partage, Briques socles `deduplication` & `interactive-entities`, Impression `@media print` & Mode d'emploi) sur les 2 axes (*Parité V1 ➔ V2* + *Répartition Socle / Briques `alwaysActive` / Templates / Carnets*), consigner dans `SUIVI_ECARTS_V1_V2.md` (sans dupliquer `C-1`–`C-4`) et STOPPER sans toucher `src/`.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§3`, `§4.1`, `§5.1`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.1`–`§4.4`).
▸ Référence V1 : `/reference_historique_v1/src/{zipLocalSync,storageModeController,excelSync,userManualHtml,pwaManager}.ts`, `/reference_historique_v1/src/storage/` (`grep -rn`).
▸ Cibles V2 : `src/data-engine/{backupZip*,deltaSync*,safLocal*,googleDrive*,diagnosticReport}.ts`, `src/renderer/{shellSync*,shellBackupHelpers,googleDriveBrowserOAuth,carnetToolsAndShareBridge}.ts`, `src/kernel/{userContext,deviceProfileManager,pwaAndTabsController}.ts`, `src/briques/{deduplication,interactive-entities}/*`, `src/theme/print.css`, `public/docs/*`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : sauvegardes `.zip` (fusion vs remplacement, CSV humains, conflits), flux Google Drive / SAF local (reconnexion douce, réconciliation multi-postes, profils appareil), impression A4 et mode d'emploi HTML.
▸ Axe 2 — Bonne répartition : généricité CSV/`.zip`/synchro hors Carnet `#1` (`DataDictionary`, `Unknown-Field Pass-Through`) ; chargement 100 % `import()` paresseux des briques `alwaysActive` (`deduplication`, `interactive-entities`) sans gonfler `kernel/` ni le boot.

LIVRABLE & PORTE D'ARRÊT
▸ Consigner `C5-1`, `C5-2`… dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4` + `§4.5`, statut `Audité (correctifs différés après C-6 — Option 3)`), en taguant « Reporté à l'arbitrage global du Prompt 9 » tout point ambigu ou `Volontaire V2`.
▸ Lancer `timeout -k 3 35s npm run test:guard`, présenter la synthèse (sans arbitrage) et **STOPPER sans modifier `src/`**.
````

---

## Prompt 8 : Audit transversal `COLLECTE_CAPITALISATION.md` (`Lots A`–`M`) & Consolidation brute `C-1`–`C-6` — Lot `C-6` (SANS arbitrage) [Neon]

````
Prompt 8 : Audit transversal `COLLECTE_CAPITALISATION.md` (`Lots A`–`M`) & Consolidation brute `C-1`–`C-6` — Lot `C-6` (SANS arbitrage) [Neon]

MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit transversal lecture seule & consolidation brute (`src/` et `COLLECTE_CAPITALISATION.md` intacts — `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
SÉPARATION STRICTE `8 / 9 / 10` : **AUCUN arbitrage** et **AUCUNE génération de prompts** ici. Tous les arbitrages (y compris ceux de `C-6`, `§2.4` et `Prompts 4`–`7`) sont **reportés au Prompt 9**.

OBJECTIF
Pointer chaque correctif/évolution de `COLLECTE_CAPITALISATION.md` (`Lots A`–`M`) face à `src/`, dédoublonner et consolider tous les constats `C1-x`–`C6-x` dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.6` : Matrice brute + Inventaire exhaustif des points ouverts pour le Prompt 9) et STOPPER sans arbitrage ni édition de `src/`.

LECTURES PRÉALABLES (ciblées)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§2`, `§4.1`–`§4.3`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§2`, `§4`, `§4.1`–`§4.5`).
▸ `/regles-evolutions/COLLECTE_CAPITALISATION.md` : lire l. 1–30 puis cibler `Lots A`–`M` via `grep -rn "^### .*Inventaire\|^### .*Détail\|^### .*Solutions" regles-evolutions/COLLECTE_CAPITALISATION.md`. **NE RIEN EXÉCUTER ni modifier dans ce fichier.**

CONTRÔLES OBLIGATOIRES
▸ 1. Pointage `Lots A`–`M` : pour chaque famille historique (DnD, récurrences, statuts/cases, WBS, barre d'actions, en-tête/Clay 3D, dictée, hub/fusion, multi-postes/SAF/Drive, progression, recherche WBS, brouillons, éditeur, jours fériés/date principale, repliage virtuel), statuer `Bien placé`, `Débordement mineur` ou `Débordement majeur à relocaliser` (strate attendue) et numéroter uniquement les constats inédits `C6-1`, `C6-2`…
▸ 2. Consolidation brute `C-1`–`C-6` (`SUIVI_ECARTS_V1_V2.md §4.6`) :
  • Matrice consolidée `C1-x`–`C6-x` dédoublonnée par priorité (`P0 Majeur / Débordement critique`, `P1 Moyen`, `P2 Cosmétique`, `Volontaire V2`), rappelant les arbitrages déjà actés (dont `C1-11`).
  • Inventaire exhaustif de **tous** les points en suspens à arbitrer au Prompt 9 sans exception (`§2.4`, Prompt 4 `C2-5` & `C2-16`, Prompts 5–7 `C-3`–`C-5` et tout point inédit de `C-6`) avec leurs IDs exacts.

LIVRABLE & PORTE D'ARRÊT
▸ Mettre à jour `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4` statut `C-6` : `Audité & consolidé (reporté au Prompt 9)` + `§4.6`) et lancer `timeout -k 3 35s npm run test:guard`.
▸ Présenter la synthèse factuelle (compteurs + liste des points renvoyés au Prompt 9) **sans soumettre d'options d'arbitrage**, et **STOPPER sans toucher `src/` ni `PROMPTS_ACTIFS.md`**.
````

---

## Prompt 9 : Session d'Arbitrage Global Consolidé — Tous Lots `C-1`–`C-6` (Zéro redondance, Zéro code, Zéro génération de prompts) [Neon]

````
Prompt 9 : Session d'Arbitrage Global Consolidé — Tous Lots `C-1`–`C-6` (Zéro redondance, Zéro code, Zéro génération de prompts) [Neon]

MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Arbitrage décisionnel uniquement (`src/` et `PROMPTS_ACTIFS.md` intacts — consignation finale dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
SÉPARATION STRICTE `8 / 9 / 10` : Ce Prompt 9 gère **exclusivement l'arbitrage global** (`0` édition `src/`, `0` génération de prompts — réservée au Prompt 10).

OBJECTIF
Soumettre de manière claire, synthétique et **sans aucune redondance** l'ensemble des questions à arbitrer issues de tous les lots (`§2.4`, Prompt 4 `C2-5` & `C2-16`, Prompts 5–7 `C-3`–`C-5` et Prompt 8 `C-6`) ainsi que le périmètre du plan correctif consolidé, puis consigner officiellement les décisions validées dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.7`) pour préparer le Prompt 10.

LECTURES PRÉALABLES (ultra-légères)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§2`, `§4` et `§4.6` — n'ouvrir `§4.1`–`§4.5` que sur un ID précis si nécessaire ; **ne pas relire `COLLECTE_CAPITALISATION.md` ni `src/`**).

DISCIPLINE IMPÉRATIVE D'ARBITRAGE
▸ 1. **Zéro redondance absolue :** fusionner toute question qui se recouvre ou qui dépend d'une même décision (ex. `§2.4` barre fixe vs inline lié à `C2-4`, ou choix d'extension brique couvrant plusieurs IDs) — jamais 2 questions distinctes pour un même sujet.
▸ 2. **Regroupement intelligent orienté arbitrage :** organiser les questions par **thèmes décisionnels cohérents** (ex. *Bloc 1 : En-tête, Logo & Barre d'actions*, *Bloc 2 : Vue Liste, Éditeur & Comportements métier*, *Bloc 3 : Architecture 4 Strates & Extension Briques*, *Bloc 4 : Périmètre global `A`/`B`/`C`/`D`*), en affichant pour chaque question les IDs exacts concernés, `2`–`3` options numérotées courtes + recommandation, et en rappelant brièvement les arbitrages déjà actés (dont `C1-11`) sans les rouvrir.
▸ 3. **Déroulement en 2 temps dans ce chat :**
  • **Temps 1 (`0` fichier modifié) :** ouvrir par le bandeau Profil 2, présenter les blocs décisionnels dédoublonnés + les 4 options de périmètre (**Option A** remise au propre complète, **Option B** P0 Parité V1 + Débordements critiques, **Option C** sélection à la carte par IDs, **Option D** report documenté) et **STOPPER en attente des décisions**.
  • **Temps 2 (après réponses & feu vert explicite) :** consigner officiellement chaque décision dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§2.4` si tranché, tableau `§4`, et `§4.7 — Arbitrages globaux actés au Prompt 9` avec liste exacte des IDs retenus / reportés / `Volontaire V2`), lancer `timeout -k 3 35s npm run test:guard`, rappeler le push GitHub et **STOPPER sans toucher `src/` ni `PROMPTS_ACTIFS.md`**.
````

---

## Prompt 10 : Phase 8 — Génération des Prompts de Correction Consolidés (après Arbitrage du Prompt 9) [Neon]

````
Prompt 10 : Phase 8 — Génération des Prompts de Correction Consolidés (après Arbitrage du Prompt 9) [Neon]

MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Phase 8 uniquement — Rédaction de `/regles-evolutions/PROMPTS_ACTIFS.md` & `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md` (`src/` intact)
VERSION : v2.0.0.0 (inchangée)
SÉPARATION STRICTE `8 / 9 / 10` : `0` modification `src/` et `0` réouverture d'arbitrage figé au Prompt 9.

OBJECTIF
À partir des arbitrages officiellement actés dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.6` & `§4.7`) par le Prompt 9, regrouper intelligemment les corrections et les arbitrages pour l'exécution, puis générer les prompts courts (+ `1` seul court **Prompt N+1 unique**) dans `/regles-evolutions/PROMPTS_ACTIFS.md` et synchroniser `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md` (`§1.1`, `§1.5`, `§1.6`), `/regles-evolutions/GABARITS_AUDITS.md` (gabarit court `Prompt N+1 unique`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4`, `§4.6`, `§4.7` — ouvrir `§4.1`–`§4.5` uniquement sur les IDs retenus pour les chemins/lignes exacts).

DISCIPLINE IMPÉRATIVE DE REGROUPEMENT POUR LES CORRECTIONS
▸ 1. **Regroupement intelligent orienté codage / architecture (et non par simple numéro de lot d'audit) :** rassembler dans un même prompt correctif tous les constats retenus (`C1-x`…`C6-x`) et tous les arbitrages actés (`§4.7`, `C1-11`, etc.) touchant **les mêmes strates, contrats ou familles de fichiers** pour éliminer toute double passe, conflit de signature ou régression croisée (ex. *Socle contrats & points d'extension briques* avant les correctifs briques ; *Noyau `CommandBus`/WBS/`recurrences`* ; *En-tête `Option M1`/Barre d'actions/Modales* ; *Vue Liste générique 58 Templates/Repliage/DnD/Raccourcis* ; *Éditeur/Filtres/Briques `#1`/Sync/ZIP/Tests*).
▸ 2. **Invariants Phase 8 (`METHODOLOGIE_EVOLUTION.md §1.5 & §1.6`) :**
  • Nombre minimal équilibré de prompts courts (`<= 6` fichiers/prompt ou micro-passes bornées avec checkpoint `ETAT_REPRISE.md`), choix adapté `Helium` vs `Neon`, ordre DAG strict sans cycle, table de traçabilité 100 % `ID ➔ Prompt` en en-tête et `0` ID hors périmètre arbitré.
  • Ajouter **un seul court `Prompt N+1 unique`** en fin de série (`GABARITS_AUDITS.md` : audit technique + tests + recette Chromium `1280×800` & `390×844` + `test:guard` + clôture).
  • Écriture par paquets `<= 25 Ko` (`Overwrite` puis `Append` si besoin).

LIVRABLE & PORTE D'ARRÊT
▸ Vérifier la présence effective de `SUIVI_ECARTS_V1_V2.md §4.7` (sinon STOPPER et alerter).
▸ Réécrire `/regles-evolutions/PROMPTS_ACTIFS.md` et `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`, puis lancer `timeout -k 3 35s npm run test:guard`.
▸ Présenter le récapitulatif du plan (nombre de prompts, modèles, traçabilité 100 % des IDs arbitrés) et **STOPPER sans modifier `src/`**.
````
