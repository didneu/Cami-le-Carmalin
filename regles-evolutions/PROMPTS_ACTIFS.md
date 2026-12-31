# Prompts d'Exécution Actifs — Audit Complet Parité V1 & Répartition (`C-2` à `C-6`, Option 3 actée)

> **Rappel des prompts déjà clôturés (`v2.0.0.0`) :**
> - **Prompt 1 (`Option 2C`) :** réactivation d'un élément récurrent alignée V1 — *Exécuté & validé*.
> - **Prompt 2 (`Options A1 + B1`) :** verrou normatif Parité V1 & 4 Strates + table `SUIVI_ECARTS_V1_V2.md` — *Exécuté & validé*.
> - **Prompt 3 (`Lot C-1` — Statuts/Cases, WBS & Récurrences) :** `18` constats consignés (`C1-1`–`C1-18`) et arbitrés dans `SUIVI_ECARTS_V1_V2.md` (`§4.1`).
>
> **Cadre d'arbitrage acté (`31/12/2026`) :**
> - **Option 3 retenue :** enchaîner l'audit complet en lecture seule jusqu'à `C-6` **sans modifier `src/` entre les lots**, puis traiter un **plan correctif consolidé unique** après la synthèse `C-6`.
> - **Arbitrage `C1-11` acté :** pour *« N fois par semaine / mois / an »*, pré-sélection automatique par l'application de jours / semaines / mois espacés (visibles comme actifs et librement modifiables par l'utilisateur) + édition/affichage des clés `"M:W"`.
>
> **Découpage restant :** `5` prompts (`5×Neon`, Lots `C-2` à `C-6`).
> **Discipline :** `1` prompt = `1` nouveau chat vierge · **`APP_VERSION` = `v2.0.0.0` (inchangée)** · `src/` strictement intact · Progression visible `▶ <Lot/Test> — <repère bref> (max <N>s)` · Push GitHub après chaque prompt.

---

## Prompt 4 : Audit Parité V1 & Répartition — Lot `C-2` (Vue Liste, En-tête, Barre d'actions, Cartes/Repliage, Drag & Drop & Raccourcis) [Neon]

````
Prompt 4 : Audit Parité V1 & Répartition — Lot `C-2` (Vue Liste, En-tête, Barre d'actions, Cartes/Repliage, Drag & Drop & Raccourcis) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` strictement intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
CADRE OPTION 3 ACTÉ : Correctifs consolidés après `C-6` (`0` codage intermédiaire). Ne pas rouvrir d'arbitrage sur le calendrier de codage ; ne soumettre des options numérotées que s'il existe un choix métier ambigu ou un écart `Volontaire V2` à trancher (façon `C1-11`).

OBJECTIF
Auditer en lecture seule le Lot `C-2` (Vue Liste, En-tête Clay 3D, Barre d'actions, Cartes/dépliage-repliage, Drag & Drop des éléments imbriqués et des occurrences/menus, raccourcis clavier) sur les 2 axes (*Parité V1 ➔ V2* + *Bonne répartition Socle / Briques / Templates / Carnets*), consigner les constats inédits dans `SUIVI_ECARTS_V1_V2.md` (sans dupliquer `C1-1`–`C1-18`) et STOPPER sans toucher `src/`.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_UI_UX.md` (via Table des matières), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (dont `§4.1` pour éviter tout doublon avec `C1-1`–`C1-18`).
▸ Référence V1 : `/reference_historique_v1/src/ui/views/` (Vue Liste), `/reference_historique_v1/src/ui/core/` (en-tête, DnD, actions), `/reference_historique_v1/src/domain/uiLayoutAndTypography.ts`, `/reference_historique_v1/src/playfulLogoEscape.ts`.
▸ Cibles V2 : `src/views/list/*`, `src/ui-kit/{headerOptionM1,headerOptionM1Helpers,menuDragAndDrop,actionBar}.ts`, `src/renderer/{headerToolbarBuilder,hierarchyMoveHelpers,rendererWorkspaceCycle,rendererWorkspaceCycleHelpers,workspaceViewBuilder}.ts`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : comparer comportement de l'en-tête (Ligne 1 / Ligne 2, favoris, DnD de boutons), affichage des cartes en Vue Liste (alignement, dates, badges, surbrillance active, clic/double-clic, sélection texte souris, dépliage/repliage maître et virtuel), Drag & Drop (réordonnancement intra-niveau, imbrication enfant, verrouillage anti-cycle, zone de dépôt racine, tactile, exception récurrence), raccourcis clavier et barre d'actions (en respectant les écarts volontaires déjà actés ; référencer `C1-x` sans recréer les constats déjà consignés en `C-1`, ex. `C1-3`, `C1-6`, `C1-8`, `C1-9`, `C1-15`, `C1-16`).
▸ Axe 2 — Bonne répartition (Socle / Brique / Template / Carnet) :
  • Vérifier que la Vue Liste et son DnD sont 100 % génériques pour tous les 58 futurs Templates (aucun champ ou libellé du Carnet `#1` codé en dur, aucun rendu d'icône/badge/section de brique optionnelle quand la brique est désactivée).
  • Vérifier que le DnD hiérarchique WBS vit bien dans le Socle, tandis que le cas particulier DnD d'occurrence récurrente reste strictement conditionné par la brique `recurrences`.

LIVRABLE & PORTE D'ARRÊT (OPTION 3)
▸ Consigner tous les constats inédits numérotés (`C2-1`, `C2-2`…) dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4` + `§4.2`, statut du Lot `C-2` : `Audité (correctifs différés après C-6 — Option 3)`, avec gravité, localisation, preuves fichiers+lignes V1/V2 et correction proposée).
▸ Exécuter `timeout -k 3 35s npm run test:guard`.
▸ Présenter une synthèse claire (+ options numérotées **uniquement** sur d'éventuels points métier ambigus ou écarts `Volontaire V2` à arbitrer avant `C-6`) et **STOPPER sans modifier aucun fichier `src/`**.
````

---

## Prompt 5 : Audit Parité V1 & Répartition — Lot `C-3` (Éditeur, Brouillons, Dictée, Filtres/Tris/Recherche, Compteurs & Briques `#1`) [Neon]

````
Prompt 5 : Audit Parité V1 & Répartition — Lot `C-3` (Éditeur, Brouillons, Dictée, Filtres/Tris/Recherche, Compteurs & Briques `#1`) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` strictement intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
CADRE OPTION 3 ACTÉ : Correctifs consolidés après `C-6` (`0` codage intermédiaire). Ne pas rouvrir d'arbitrage sur le calendrier de codage ; ne soumettre des options numérotées que s'il existe un choix métier ambigu ou un écart `Volontaire V2` à trancher.

OBJECTIF
Auditer en lecture seule le Lot `C-3` (Éditeur d'élément 6 gabarits, Brouillons automatiques, Dictée vocale, Filtres/Tris/Recherche WBS, Compteurs et les 4 autres Briques du Carnet `#1` : `priorites`, `durees`, `categories`, `planification-capacite`) sur les 2 axes (*Parité V1 ➔ V2* + *Bonne répartition Socle / Briques Zéro Trace / Templates / Carnets*), consigner les constats inédits dans `SUIVI_ECARTS_V1_V2.md` (sans dupliquer `C-1`/`C-2`) et STOPPER sans toucher `src/`.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§4.1`, `§4.2`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (vérifier `§4.1`–`§4.2` pour éviter tout doublon).
▸ Référence V1 : `/reference_historique_v1/src/domain/{filtersSearchAndSort,modulesAndStates}.ts`, `/reference_historique_v1/src/ui/modals/` (éditeur d'élément, filtres, catégories), `/reference_historique_v1/src/__tests__/hierarchyAndFilters.test.ts`.
▸ Cibles V2 : `src/ui-kit/{carnetCategoriesManager,voiceQuickCreateModal,elementEditorDraftBanner}*`, modales d'éditeur & filtres (`grep -rn`), `src/renderer/{carnetEditorAndNotice,carnetEditorDraftHelpers,carnetEditorToolsHelpers,workspaceRecordsList,quickVoiceCreate}.ts`, `src/data-engine/{recordsQueryEngine,formDraftsStore}.ts`, `src/compute/{searchQueryMatcher,searchRegexMatcher,searchAncestorBranches,primaryDateMath}.ts`, `src/briques/{priorites,durees,categories,planification-capacite}/*`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : comparer champs, valeurs par défaut, validations, raccourcis, annulation/brouillons de l'éditeur, filtres/tris/recherche booléenne-regex + ancêtres WBS, compteurs d'en-tête (`#header-total-elements`, masquage Terminé/Archivable/Récurrences) et comportement des briques `priorites`, `durees`, `categories`, `planification-capacite` (renvoyer aux `C1-x`/`C2-x` déjà consignés sans les recréer).
▸ Axe 2 — Bonne répartition (Socle / Brique / Template / Carnet) :
  • Auditer la place de `carnetCategoriesManager` (dans `ui-kit/` vs `briques/categories/`), du tri `critique_dynamic` (dans `recordsQueryEngine.ts` / `workspaceRecordsList.ts` vs brique `priorites`), des filtres/tris propres aux briques optionnelles et des sections de l'éditeur.
  • Vérifier le strict « Zéro Trace » (`Option B`) et la multi-instanciation `Option M1` (`categories`) sur un Carnet n'activant aucune de ces briques.

LIVRABLE & PORTE D'ARRÊT (OPTION 3)
▸ Consigner tous les constats inédits numérotés (`C3-1`, `C3-2`…) dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4` + `§4.3`, statut du Lot `C-3` : `Audité (correctifs différés après C-6 — Option 3)`), lancer `timeout -k 3 35s npm run test:guard`.
▸ Présenter une synthèse claire (+ options numérotées **uniquement** sur d'éventuels points métier ambigus ou écarts `Volontaire V2` à arbitrer avant `C-6`) et **STOPPER sans modifier aucun fichier `src/`**.
````

---

## Prompt 6 : Audit Parité V1 & Répartition — Lot `C-4` (Paramétrages, Modales 1–4, Thèmes, Tailles/Polices, Clay 3D, Corbeille, Notifications & Progression) [Neon]

````
Prompt 6 : Audit Parité V1 & Répartition — Lot `C-4` (Paramétrages, Modales 1–4, Thèmes, Tailles/Polices, Clay 3D, Corbeille, Notifications & Progression) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` strictement intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
CADRE OPTION 3 ACTÉ : Correctifs consolidés après `C-6` (`0` codage intermédiaire). Ne pas rouvrir d'arbitrage sur le calendrier de codage ; ne soumettre des options numérotées que s'il existe un choix métier ambigu ou un écart `Volontaire V2` à trancher.

OBJECTIF
Auditer en lecture seule le Lot `C-4` (Paramétrages globaux & Carnet, Modales 1 à 4, Thèmes, Tailles/Polices/Zoom, Registre d'icônes Clay 3D, Corbeille, Notifications `4B`, Barre de progression et Template `#1` + Notice) sur les 2 axes (*Parité V1 ➔ V2* + *Bonne répartition Préférences globales / Carnet / Template / Brique*), consigner les constats inédits dans `SUIVI_ECARTS_V1_V2.md` (sans dupliquer `C-1`–`C-3`) et STOPPER sans toucher `src/`.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_UI_UX.md` (via Table des matières), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (vérifier `§4.1`–`§4.3` pour éviter tout doublon, ex. `C1-15`, `C1-18`).
▸ Référence V1 : `/reference_historique_v1/src/ui/core/clay3dIcons.ts`, `/reference_historique_v1/src/styles/*`, `/reference_historique_v1/src/domain/referenceTablesAndSchema.ts`, `/reference_historique_v1/src/ui/modals/` (paramètres, corbeille, affichage).
▸ Cibles V2 : `src/theme/*`, `src/ui-kit/{modal*,zoomPanelAndPinch,notifications,progressFeedback,bannersAndOpfsScreens,firstRunScreen,carnetsHubScreen}.ts`, `src/renderer/{shellCarnetSettingsMapper,shellModalsBridge,rendererPreferences,templateRegistry}.ts`, `src/templates/01-carnet-echeances.json`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : comparer les 4 thèmes, réglages de tailles/polices/hauteurs de cartes/icônes Clay 3D (respect exact des identifiants `1B`–`72B` et visuels), réglages de jours chômés & fériés, Corbeille (restauration, suppression définitive, détection parent absent), notifications et ergonomie des 4 modales (renvoyer aux `C1-x`–`C3-x` déjà consignés sans les recréer).
▸ Axe 2 — Bonne répartition (Socle / Brique / Template / Carnet) :
  • Vérifier la frontière exacte entre Préférences globales (`app_global_preferences` / `device_profiles`), Réglages du Carnet (`spaces.payload` : `primaryDateField`, `businessDaysConfig`, `enabledModules`), Déclaratif Template (`src/templates/01-carnet-echeances.json` + notice `#1`) et Briques optionnelles (`modalCarnetBusinessDaysSection` au niveau Carnet/Socle — compléter `C1-18` si d'autres couplages apparaissent ; `templateRegistry` ou `carnetEditorAndNotice` codent-ils des cas particuliers `#1` en dur ?).

LIVRABLE & PORTE D'ARRÊT (OPTION 3)
▸ Consigner tous les constats inédits numérotés (`C4-1`, `C4-2`…) dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4` + `§4.4`, statut du Lot `C-4` : `Audité (correctifs différés après C-6 — Option 3)`), lancer `timeout -k 3 35s npm run test:guard`.
▸ Présenter une synthèse claire (+ options numérotées **uniquement** sur d'éventuels points métier ambigus ou écarts `Volontaire V2` à arbitrer avant `C-6`) et **STOPPER sans modifier aucun fichier `src/`**.
````

---

## Prompt 7 : Audit Parité V1 & Répartition — Lot `C-5` (ZIP, Import/Export, Synchro Drive/SAF, Multi-postes, Impression HTML, Entités, Dédoublonnage & Mode d'emploi) [Neon]

````
Prompt 7 : Audit Parité V1 & Répartition — Lot `C-5` (ZIP, Import/Export, Synchro Drive/SAF, Multi-postes, Impression HTML, Entités, Dédoublonnage & Mode d'emploi) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` strictement intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
CADRE OPTION 3 ACTÉ : Correctifs consolidés après `C-6` (`0` codage intermédiaire). Ne pas rouvrir d'arbitrage sur le calendrier de codage ; ne soumettre des options numérotées que s'il existe un choix métier ambigu ou un écart `Volontaire V2` à trancher.

OBJECTIF
Auditer en lecture seule le Lot `C-5` (Sauvegarde/Restauration `.zip` + fusion intelligente, Import/Export CSV, Synchro Drive/Local/SAF, Réconciliation multi-postes, Partage, Briques socles `deduplication` & `interactive-entities`, Impression `@media print` & Mode d'emploi) sur les 2 axes (*Parité V1 ➔ V2* + *Bonne répartition Socle / Briques `alwaysActive` / Templates / Carnets*), consigner les constats inédits dans `SUIVI_ECARTS_V1_V2.md` (sans dupliquer `C-1`–`C-4`) et STOPPER sans toucher `src/`.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§3`, `§4.1`, `§5.1`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (vérifier `§4.1`–`§4.4` pour éviter tout doublon).
▸ Référence V1 : `/reference_historique_v1/src/{zipLocalSync,storageModeController,excelSync,userManualHtml,pwaManager}.ts`, `/reference_historique_v1/src/storage/` (fenêtres ciblées via `grep -rn`).
▸ Cibles V2 : `src/data-engine/{backupZip*,deltaSync*,safLocal*,googleDrive*,diagnosticReport}.ts`, `src/renderer/{shellSync*,shellBackupHelpers,googleDriveBrowserOAuth,carnetToolsAndShareBridge}.ts`, `src/kernel/{userContext,deviceProfileManager,pwaAndTabsController}.ts`, `src/briques/{deduplication,interactive-entities}/*`, `src/theme/print.css`, `public/docs/*`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : comparer contenu et ergonomie des sauvegardes `.zip` (fusion intelligente vs remplacement complet, CSV humains, conflits), flux Google Drive / SAF local (reconnexion douce, réconciliation multi-postes, profils d'appareil), impression A4 et complétude du mode d'emploi HTML.
▸ Axe 2 — Bonne répartition (Socle / Brique / Template / Carnet) :
  • Vérifier que les exports CSV/`.zip` et la synchro ne supposent jamais la présence des champs du Carnet `#1` et restent génériques pour tous les Templates et toutes les Briques (colonnes `DataDictionary`, `Unknown-Field Pass-Through`).
  • Vérifier que les briques socles `alwaysActive` (`deduplication`, `interactive-entities`) restent 100 % chargées en `import()` paresseux sans gonfler `kernel/` ni le bundle initial.

LIVRABLE & PORTE D'ARRÊT (OPTION 3)
▸ Consigner tous les constats inédits numérotés (`C5-1`, `C5-2`…) dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4` + `§4.5`, statut du Lot `C-5` : `Audité (correctifs différés après C-6 — Option 3)`), lancer `timeout -k 3 35s npm run test:guard`.
▸ Présenter une synthèse claire (+ options numérotées **uniquement** sur d'éventuels points métier ambigus ou écarts `Volontaire V2` à arbitrer avant `C-6`) et **STOPPER sans modifier aucun fichier `src/`**.
````

---

## Prompt 8 : Audit transversal de répartition sur tous les Lots `A`–`M` de `COLLECTE_CAPITALISATION.md` & Synthèse finale d'arbitrage — Lot `C-6` [Neon]

````
Prompt 8 : Audit transversal de répartition sur tous les Lots `A`–`M` de `COLLECTE_CAPITALISATION.md` & Synthèse finale d'arbitrage — Lot `C-6` [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit transversal lecture seule (`src/` et `COLLECTE_CAPITALISATION.md` strictement intacts — synthèse dans `SUIVI_ECARTS_V1_V2.md`)
VERSION : v2.0.0.0 (inchangée)
POINT DE CONVERGENCE OPTION 3 : Fin de la phase d'audit complet `C-1` à `C-6` — consolidation globale unique avant tout arbitrage final et toute génération des prompts correctifs.

OBJECTIF
Clôturer l'audit complet en pointant systématiquement chaque correctif et évolution consigné dans `COLLECTE_CAPITALISATION.md` (Lots `A` à `M`) face à son implantation réelle dans `src/`, consolider tous les constats des Lots `C-1` à `C-5` (en intégrant les arbitrages métier déjà actés en cours de route, dont **`C1-11`** : pré-sélection automatique modifiable par l'utilisateur + `"M:W"`) dans une **Matrice globale d'arbitrage** (*Parité V1* + *Répartition Socle / Briques / Templates / Carnets*) et STOPPER pour feu vert utilisateur avant toute génération de prompts de correction.

LECTURES PRÉALABLES (ciblées — économie de contexte)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§2`, `§4.1`–`§4.3`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (lire `§4` et toutes les sous-sections `§4.1`–`§4.5`).
▸ `/regles-evolutions/COLLECTE_CAPITALISATION.md` : lire uniquement le sommaire (l. 1–30) puis, par `grep -rn "^### .*Inventaire\|^### .*Détail\|^### .*Solutions" regles-evolutions/COLLECTE_CAPITALISATION.md`, inspecter par fenêtres ciblées les sections d'inventaire et de modifications des Lots `A` à `M`. **NE RIEN EXÉCUTER dans `COLLECTE_CAPITALISATION.md` et NE JAMAIS modifier ce fichier ni sa section 8.**

CONTRÔLES OBLIGATOIRES
▸ 1. Pointage Lot par Lot (`A` à `M`) : pour chaque famille de correctifs historique (drag-and-drop, récurrences, statuts/cases à cocher, éléments imbriqués WBS, barre d'actions, en-tête/icônes Clay 3D, dictée vocale, hub Carnets/fusion, multi-postes/SAF/Drive, barre de progression, recherche WBS, brouillons, éditeur, jours fériés/date principale, repliage virtuel), vérifier l'emplacement exact en code (`src/`) et statuer : **`Bien placé`**, **`Débordement mineur`** ou **`Débordement majeur à relocaliser`** (en précisant la strate attendue : `Socle`, `Brique Zéro Trace`, `Template JSON` ou `Carnet`).
▸ 2. Consolidation `C-1` à `C-6` (Plan correctif consolidé Option 3) : dédoublonner et regrouper tous les constats (`C1-x` à `C6-x`) en une **Matrice globale d'arbitrage** dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.6`), classée par priorité (`P0 Majeur / Débordement critique`, `P1 Moyen`, `P2 Cosmétique`, `Volontaire V2 acté`), en reprenant les arbitrages métier déjà validés (dont `C1-11`) et en proposant pour chaque tranche du plan correctif consolidé le niveau de risque et le découpage estimé en prompts courts (avec une architecture unifiée des points d'extension de briques couvrant tous les lots d'un seul coup).

LIVRABLE & PORTE D'ARRÊT
▸ Mettre à jour `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` avec la synthèse `C-6` et la Matrice globale d'arbitrage, puis lancer `timeout -k 3 35s npm run test:guard`.
▸ Présenter 4 options d'arbitrage numérotées pour lancer le plan correctif consolidé (**Option A** remise au propre complète, **Option B** P0 Parité V1 + Débordements critiques Socle/Briques, **Option C** sélection à la carte par IDs, **Option D** report documenté) et **STOPPER sans modifier aucun fichier `src/` ni générer de prompts de correction avant accord explicite**.
````
