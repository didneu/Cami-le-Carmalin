# Prompts d'Exécution Actifs — Correction `Option 2C`, Verrou Règles/Index (`A1` + `B1`) & Audit Parité V1 / Répartition (`C-1` à `C-6`)

> **Périmètre validé :**
> 1. **Prompt 1 (`T1` / `Option 2C`) :** correction immédiate du bug de réactivation d'un élément récurrent selon la parité stricte V1 (copie historique sans récurrence + réinitialisation `archivedAtMs: null` sur réactivation maître).
> 2. **Prompt 2 (`Options A1 + B1`) :** inscription du double verrou normatif *Parité V1 par défaut* + *Juste Répartition (`Socle` / `Briques Zéro Trace` / `Templates JSON` / `Carnets`)* dans les 4 fichiers de règles + `INSTRUCTIONS_SYSTEME_AI_STUDIO.md` (`MEMO_EXECUTION_COURTE.md` strictement intact) et ajout de la table de correspondance V1 ➔ V2 + Strates dans `SUIVI_ECARTS_V1_V2.md`.
> 3. **Prompts 3 à 8 (`Option C1` — Lots `C-1` à `C-6`) :** audit comparatif complet en lecture seule (`0` modification de `src/`) sur **les 2 axes** (*Parité V1 ➔ V2* + *Bonne répartition Socle / Briques / Templates / Carnets* incluant tous les Lots `A–M` de `COLLECTE_CAPITALISATION.md`), consigné dans `SUIVI_ECARTS_V1_V2.md` avec porte d'arrêt Arbitrage avant tout codage correctif.
>
> **Découpage :** `8` prompts (`1×Helium`, `7×Neon`).
> **Discipline :** `1` prompt = `1` nouveau chat vierge · **`APP_VERSION` = `v2.0.0.0` (inchangée)** · Progression visible `▶ <Lot/Test> — <repère bref> (max <N>s)` · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt.

---

## Prompt 1 : Correction réactivation d'un élément récurrent (`Option 2C` — Parité stricte V1) [Helium]

````
Prompt 1 : Correction réactivation d'un élément récurrent (`Option 2C` — Parité stricte V1) [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/kernel/` + `src/renderer/` + `src/__tests__/`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Appliquer l'Option 2C (parité stricte V1) afin qu'un élément récurrent terminé puis restauré/réactivé ne tombe plus en état bloqué : la copie historique issue d'une complétion perd sa règle de récurrence (évitant toute double série si réactivée), tandis qu'un maître clos/archivé/supprimé sans nouvelle occurrence conserve sa règle et réaffiche immédiatement ses occurrences virtuelles dès réactivation (`archivedAtMs: null`).

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Référence V1 (lecture fenêtre ciblée) : `/reference_historique_v1/src/domain/recurrenceEngine.ts` (l. 206–221 et l. 331–368).
▸ Fichiers V2 ciblés : `src/kernel/commandBusRecurrenceHelpers.ts` (l. 195–278), `src/kernel/commandBusBriquesAndTrash.ts` (l. 108–128), `src/renderer/listCompletionHelpers.ts` (l. 245–295), `src/renderer/carnetEditorAndNotice.ts` (l. 250–290), `src/renderer/listRecurrenceProjection.ts` (l. 295–350).

PARITÉ V1 & LOCALISATION
▸ V1 de référence : `toggleElementCompleteWithRecurrence` applique `resetElementRecurrenceToNone` sur l'occurrence terminée quand une nouvelle occurrence maître est créée ; réactiver une copie terminée la rouvre en élément ponctuel unique sans jamais créer de doublon de série.
▸ Strate : Socle (`record.update`, `record.restore`, gestion `archivedAtMs`) + cycle de vie récurrences existant (sans ajouter de nouveau couplage hors périmètre ; la répartition globale sera auditée en Prompt 3 `C-1`).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ 1. Clôture d'une occurrence récurrente (`src/kernel/commandBusRecurrenceHelpers.ts`, `execMasterCompleteV1`) :
  • Quand `nextSlot !== null` (le maître avance sur la prochaine échéance) : sur l'enregistrement historique `historyRec` (`recurrenceOriginKey: historyOriginKey`), supprimer `historyFacets.recurrences` (`delete historyFacets.recurrences`) afin qu'il ne porte plus de règle de récurrence (parité V1 `resetElementRecurrenceToNone`), tout en conservant `statusBeforeComplete` dans `facets.core`.
  • Quand `nextSlot === null` (fin de série atteinte) : conserver intactes `facets.recurrences` et `recurrenceOriginKey: null` sur le maître clôturé.
▸ 2. Réactivation & restauration propres (`listCompletionHelpers.ts`, `carnetEditorAndNotice.ts`, `commandBusBriquesAndTrash.ts`) :
  • `handleToggleRecordDone(..., false)` : dans le patch `record.update`, ajouter `archivedAtMs: null` en plus de `statusCode: prevStatus`.
  • `carnetEditorAndNotice.ts` (`mode === 'edit'`) : lorsque `draft.statusCode` est un statut ouvert (`active`, `nouveau`, `en_attente`, `bloque`, `reporte`) et que `params.record.archivedAtMs !== null`, inclure `archivedAtMs: null` dans le patch `record.update`.
  • `execTrashOrRestoreStep` (`record.restore`) : lorsque `nextStatus` est un statut ouvert, remettre `archivedAtMs: null` en plus de `trashedAtMs: null` et `deletedAt: null`.

TESTS & CAS E/S
▸ Aligner les assertions existantes de `src/__tests__/recurrenceLifecycleAndWbsGuard.test.ts` et `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` sur Option 2C (`historyRec.facets.recurrences === undefined` quand `nextSlot !== null`).
▸ Ajouter les tests aller-retour :
  • Compléter un maître récurrent ➔ `historyRec` n'a plus `facets.recurrences` ; réactiver `historyRec` le rouvre en élément ponctuel unique sans créer de doublon de série pendant que le maître avancé continue ses projections virtuelles.
  • Clôturer un maître récurrent via éditeur (`statusCode: 'termine'`), l'archiver (`archivedAtMs !== null`) ou le mettre en corbeille, puis le réactiver/restaurer (case Terminé, éditeur, corbeille) ➔ `archivedAtMs === null`, `recurrenceOriginKey === null`, occurrences virtuelles immédiatement projetées.
  • Test négatif : un élément récurrent sans règle après réactivation historique génère `0` virtuelle et n'altère pas le maître actif.

VÉRIFICATIONS & RECETTE
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ sous-suites ciblées (`recurrenceLifecycleAndWbsGuard`, `listCountersDoneRecurrencesFlow`, `recurrenceEngine`) ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 35s npm run test:guard`.
▸ Recette Chromium réelle (`1280×800` + `390×844`, `playwright-cli close-all` avant/après, `0` erreur console) : réactiver un maître récurrent clos/restauré et vérifier le retour immédiat des occurrences virtuelles.

ACCEPTATION
- Copie historique terminée sans règle de récurrence (`Option 2C`, zéro doublon de série à la réactivation).
- Maître récurrent clos/archivé/supprimé puis réactivé/restauré réaffiche immédiatement ses occurrences virtuelles.
- `lint`, `npm test`, `check-version`, `build < 500 kB`, `test:guard` et recette Chromium 100 % verts.
- Mettre à jour `/ARCHITECTURE_MAP.md` si besoin, clore `/regles-evolutions/ETAT_REPRISE.md` (`INACTIF`), livrer le compte-rendu normé (`REGLES_PROJET.md §4`) avec rappel Push GitHub.
````

---

## Prompt 2 : Verrou normatif Parité V1 & Juste Répartition (`Options A1 + B1`) [Neon]

````
Prompt 2 : Verrou normatif Parité V1 & Juste Répartition (`Options A1 + B1`) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Documentation normative (`/regles-evolutions/` uniquement — `0` fichier `src/` modifié)
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Appliquer l'accord explicite utilisateur (`Option A1` + `Option B1`) pour verrouiller durablement dans les règles la parité comportementale V1 par défaut et la juste répartition en 4 strates (`Socle` / `Briques Zéro Trace` / `Templates JSON` / `Carnets`), puis enrichir `SUIVI_ECARTS_V1_V2.md` avec la table de correspondance V1 ➔ V2 + Strates autorisées.

LECTURES PRÉALABLES
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`.
▸ Fichiers ciblés : `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§2` et `§4.2`), `/regles-evolutions/INSTRUCTIONS_SYSTEME_AI_STUDIO.md`, `/regles-evolutions/GABARITS_AUDITS.md` (`§1`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`.
▸ INTERDICTION ABSOLUE : ne JAMAIS modifier `/regles-evolutions/MEMO_EXECUTION_COURTE.md` (ne doit contenir aucune règle normative) ni aucun fichier applicatif `src/`.

MODIFICATIONS VALIDÉES (`Option A1` + `Option B1` — accord utilisateur acté)
▸ 1. `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§2` & `§4.2`, source unique concise) :
  • En `§2`, ajouter un alinéa **« Parité comportementale V1 par défaut »** : pour toute fonctionnalité existant en V1 (`/reference_historique_v1/`), le comportement métier, les libellés, les interactions et le rendu V1 font foi par défaut ; tout écart volontaire lié à la modularité V2 doit être arbitré par écrit et consigné dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`.
  • En `§4.2`, renforcer l'alinéa **« Juste localisation en 4 strates (`Socle` / `Brique Zéro Trace` / `Template JSON` / `Carnet`) »** : chaque correctif ou évolution réside exclusivement dans sa strate légitime — aucune logique de Brique optionnelle ne doit fuiter dans `kernel/`/`renderer/`/`ui-kit/`/`views/` quand la brique est désactivée, et aucune spécificité du Carnet `#1` (`01-carnet-echeances.json`) ne doit être codée en dur dans le socle au détriment des 57 autres Templates.
▸ 2. `/regles-evolutions/REGLES_PROJET.md` (`§2.1`, veiller au plafond `< 260` l. et `<= 28 Ko`) :
  • Ajouter en `1` phrase que l'audit critique préalable Profil 2 vérifie systématiquement la référence V1 (`/reference_historique_v1/` si existante) et la strate cible (`Socle` / `Brique` / `Template` / `Carnet`) avant toute proposition.
▸ 3. `/regles-evolutions/INSTRUCTIONS_SYSTEME_AI_STUDIO.md` :
  • Ajouter en `1` phrase dans le bloc brut le rappel de vérification préalable V1 + strate cible en Profil 2.
  • Dans le compte-rendu final, **rappeler explicitement à l'utilisateur de copier-coller le bloc brut mis à jour dans le panneau System Instructions d'AI Studio**.
▸ 4. `/regles-evolutions/METHODOLOGIE_EVOLUTION.md` (`§2.8`, veiller au plafond `< 300` l. et `<= 28 Ko`) :
  • Exiger dans chaque prompt Phase 8 un court bloc **`PARITÉ V1 & LOCALISATION`** (fichier/lignes V1 exacts vérifiés ou mention *« 100 % nouveau V2 »*, strate autorisée, écarts volontaires autorisés) et un double jeu de tests (cas d'E/S repris des tests V1 + test de non-fuite brique désactivée / hors Carnet `#1`).
▸ 5. `/regles-evolutions/GABARITS_AUDITS.md` (`§1`, Étape 1) :
  • Ajouter explicitement à l'Étape 1 d'inspection les 2 contrôles par exception : **« V1 de référence ➔ Code V2 »** et **« Répartition Socle / Briques Zéro Trace / Templates / Carnets »**.
▸ 6. `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`Option B1`) :
  • Ajouter une section `## 1. Table de correspondance V1 ➔ V2 & Strates autorisées` (`~30` lignes : Domaine, Fichiers V1, Strate V2 légitime, Fichiers V2, Écarts volontaires actés), renuméroter proprement les sections suivantes et préparer la section `## 4. Journal des audits comparatifs & répartition (Lots C-1 à C-6)` avec sa Table des matières enrichie à jour.

VÉRIFICATIONS
▸ Modification purement documentaire (`.md`) : exécuter uniquement `timeout -k 3 35s npm run test:guard` (vérifie plafonds `<= 28 Ko`, `## Table des matières` enrichie et intégrité de tous les liens relatifs).

ACCEPTATION
- Les 5 fichiers de règles validés (`Option A1`) + `SUIVI_ECARTS_V1_V2.md` (`Option B1`) sont mis à jour sans duplication et sous leurs plafonds.
- `MEMO_EXECUTION_COURTE.md` et `src/` sont 100 % intacts.
- `npm run test:guard` 100 % vert ; rappel explicite de mise à jour des *System Instructions* AI Studio + message de commit GitHub.
````

---

## Prompt 3 : Audit Parité V1 & Répartition — Lot `C-1` (Statuts/Cases, WBS imbriqué & Récurrences) [Neon]

````
Prompt 3 : Audit Parité V1 & Répartition — Lot `C-1` (Statuts/Cases, WBS imbriqué & Récurrences) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` strictement intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Auditer en lecture seule le Lot `C-1` (Statuts/Cases à cocher, Éléments imbriqués WBS et Récurrences, y compris la correction `Option 2C` du Prompt 1) sur 2 axes indissociables : (1) écarts comportementaux/tests V1 ➔ V2, et (2) bonne répartition architecturale `Socle` vs `Brique optionnelle Zéro Trace` vs `Template JSON` vs `Carnet`, puis soumettre les propositions de correction et STOPPER avant tout codage.

LECTURES PRÉALABLES (chirurgicales par fenêtre `StartLine`/`EndLine`)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§2`, `§4.1`, `§4.2`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`.
▸ Référence V1 : `/reference_historique_v1/src/domain/{datesAndIdentity,hierarchyAndSelection,recurrenceMath,recurrenceEngine}.ts` et `/reference_historique_v1/src/__tests__/{datesAndRecurrence,hierarchyAndFilters}.test.ts` (via `grep -rn` + fenêtres ciblées).
▸ Cibles V2 : `src/compute/{recurrenceMath,recurrenceAdvancedSlots,recurrenceEngine}.ts`, `src/kernel/{commandBusRecurrenceHelpers,commandBusBriquesAndTrash,commandBusHelpers}.ts`, `src/renderer/{listRecurrenceProjection,listCompletionHelpers,recurrenceExceptionDndHelpers}.ts`, `src/ui-kit/recurrenceSummary*.ts`, `src/briques/recurrences/*`, `src/views/list/listViewWbsHelpers.ts`, tests associés.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : comparer règles de statuts (8 statuts, case Terminé, réactivation `Option 2C`), hiérarchie WBS (clôture/suppression/archivage/réouverture ancêtres, décalage dates), moteur/résumés/exceptions/occurrences virtuelles de récurrence (code ET tests V1 vs tests V2).
▸ Axe 2 — Bonne répartition (Socle / Brique / Template / Carnet) :
  • Vérifier que Statuts et WBS sont bien dans le Socle permanent sans dépendance à un Template.
  • Auditer précisément tous les débordements de la brique optionnelle `recurrences` dans `src/kernel/`, `src/renderer/`, `src/ui-kit/` et `src/views/list/` : que se passe-t-il en calcul, en commande noyau et en UI lorsque la brique `recurrences` est désactivée sur un Carnet ? Est-ce strictement « Zéro Trace » ? Identifier ce qui relève légitimement du socle/contrat vs ce qui doit être déplacé ou isolé derrière un point d'extension de brique.

LIVRABLE & PORTE D'ARRÊT
▸ Consigner tous les constats numérotés (`C1-1`, `C1-2`…) dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (avec gravité `Majeur`/`Moyen`/`Cosmétique`/`Volontaire V2`, statut localisation `Bien placé`/`Débordement`, preuves fichiers+lignes V1/V2 et proposition de correction concrète).
▸ Exécuter `timeout -k 3 35s npm run test:guard` après édition de `SUIVI_ECARTS_V1_V2.md`.
▸ Afficher une synthèse claire + options d'arbitrage numérotées et **STOPPER sans modifier aucun fichier `src/`**.
````

---

## Prompt 4 : Audit Parité V1 & Répartition — Lot `C-2` (Vue Liste, En-tête, Barre d'actions, Cartes/Repliage, Drag & Drop & Raccourcis) [Neon]

````
Prompt 4 : Audit Parité V1 & Répartition — Lot `C-2` (Vue Liste, En-tête, Barre d'actions, Cartes/Repliage, Drag & Drop & Raccourcis) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` strictement intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Auditer en lecture seule le Lot `C-2` (Vue Liste, En-tête Clay 3D, Barre d'actions, Cartes/dépliage-repliage, Drag & Drop des éléments imbriqués et des occurrences/menus, raccourcis clavier) sur les 2 axes (*Parité V1 ➔ V2* + *Bonne répartition Socle / Briques / Templates / Carnets*), consigner les constats dans `SUIVI_ECARTS_V1_V2.md` et STOPPER avant tout codage.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_UI_UX.md` (via Table des matières), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`.
▸ Référence V1 : `/reference_historique_v1/src/ui/views/` (Vue Liste), `/reference_historique_v1/src/ui/core/` (en-tête, DnD, actions), `/reference_historique_v1/src/domain/uiLayoutAndTypography.ts`, `/reference_historique_v1/src/playfulLogoEscape.ts`.
▸ Cibles V2 : `src/views/list/*`, `src/ui-kit/{headerOptionM1,headerOptionM1Helpers,menuDragAndDrop,actionBar}.ts`, `src/renderer/{headerToolbarBuilder,hierarchyMoveHelpers,rendererWorkspaceCycle,rendererWorkspaceCycleHelpers,workspaceViewBuilder}.ts`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : comparer comportement de l'en-tête (Ligne 1 / Ligne 2, favoris, DnD de boutons), affichage des cartes en Vue Liste (alignement, dates, badges, surbrillance active, clic/double-clic, sélection texte souris, dépliage/repliage maître et virtuel), Drag & Drop (réordonnancement intra-niveau, imbrication enfant, verrouillage anti-cycle, zone de dépôt racine, tactile, exception récurrence), raccourcis clavier et barre d'actions (en respectant les écarts volontaires déjà actés).
▸ Axe 2 — Bonne répartition (Socle / Brique / Template / Carnet) :
  • Vérifier que la Vue Liste et son DnD sont 100 % génériques pour tous les 58 futurs Templates (aucun champ ou libellé du Carnet `#1` codé en dur, aucun rendu d'icône/badge/section de brique optionnelle quand la brique est désactivée).
  • Vérifier que le DnD hiérarchique WBS vit bien dans le Socle, tandis que le cas particulier DnD d'occurrence récurrente reste strictement conditionné par la brique `recurrences`.

LIVRABLE & PORTE D'ARRÊT
▸ Consigner tous les constats numérotés (`C2-1`, `C2-2`…) dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (gravité, statut localisation, preuves V1/V2 et correction proposée), lancer `timeout -k 3 35s npm run test:guard`, présenter les options d'arbitrage et **STOPPER sans modifier `src/`**.
````

---

## Prompt 5 : Audit Parité V1 & Répartition — Lot `C-3` (Éditeur, Brouillons, Dictée, Filtres/Tris/Recherche, Compteurs & Briques `#1`) [Neon]

````
Prompt 5 : Audit Parité V1 & Répartition — Lot `C-3` (Éditeur, Brouillons, Dictée, Filtres/Tris/Recherche, Compteurs & Briques `#1`) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` strictement intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Auditer en lecture seule le Lot `C-3` (Éditeur d'élément 6 gabarits, Brouillons automatiques, Dictée vocale, Filtres/Tris/Recherche WBS, Compteurs et les 4 autres Briques du Carnet `#1` : `priorites`, `durees`, `categories`, `planification-capacite`) sur les 2 axes (*Parité V1 ➔ V2* + *Bonne répartition Socle / Briques Zéro Trace / Templates / Carnets*), consigner dans `SUIVI_ECARTS_V1_V2.md` et STOPPER avant tout codage.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§4.1`, `§4.2`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`.
▸ Référence V1 : `/reference_historique_v1/src/domain/{filtersSearchAndSort,modulesAndStates}.ts`, `/reference_historique_v1/src/ui/modals/` (éditeur d'élément, filtres, catégories), `/reference_historique_v1/src/__tests__/hierarchyAndFilters.test.ts`.
▸ Cibles V2 : `src/ui-kit/{carnetCategoriesManager,voiceQuickCreateModal,elementEditorDraftBanner}*`, modales d'éditeur & filtres (`grep -rn`), `src/renderer/{carnetEditorAndNotice,carnetEditorDraftHelpers,carnetEditorToolsHelpers,workspaceRecordsList,quickVoiceCreate}.ts`, `src/data-engine/{recordsQueryEngine,formDraftsStore}.ts`, `src/compute/{searchQueryMatcher,searchRegexMatcher,searchAncestorBranches,primaryDateMath}.ts`, `src/briques/{priorites,durees,categories,planification-capacite}/*`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : comparer champs, valeurs par défaut, validations, raccourcis, annulation/brouillons de l'éditeur, filtres/tris/recherche booléenne-regex + ancêtres WBS, compteurs d'en-tête (`#header-total-elements`, masquage Terminé/Archivable/Récurrences) et comportement des briques `priorites`, `durees`, `categories`, `planification-capacite`.
▸ Axe 2 — Bonne répartition (Socle / Brique / Template / Carnet) :
  • Auditer la place de `carnetCategoriesManager` (dans `ui-kit/` vs `briques/categories/`), du tri `critique_dynamic` (dans `recordsQueryEngine.ts` / `workspaceRecordsList.ts` vs brique `priorites`), des filtres/tris propres aux briques optionnelles et des sections de l'éditeur.
  • Vérifier le strict « Zéro Trace » (`Option B`) et la multi-instanciation `Option M1` (`categories`) sur un Carnet n'activant aucune de ces briques.

LIVRABLE & PORTE D'ARRÊT
▸ Consigner tous les constats numérotés (`C3-1`, `C3-2`…) dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`, lancer `timeout -k 3 35s npm run test:guard`, présenter les options d'arbitrage et **STOPPER sans modifier `src/`**.
````

---

## Prompt 6 : Audit Parité V1 & Répartition — Lot `C-4` (Paramétrages, Modales 1–4, Thèmes, Tailles/Polices, Clay 3D, Corbeille, Notifications & Progression) [Neon]

````
Prompt 6 : Audit Parité V1 & Répartition — Lot `C-4` (Paramétrages, Modales 1–4, Thèmes, Tailles/Polices, Clay 3D, Corbeille, Notifications & Progression) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` strictement intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Auditer en lecture seule le Lot `C-4` (Paramétrages globaux & Carnet, Modales 1 à 4, Thèmes, Tailles/Polices/Zoom, Registre d'icônes Clay 3D, Corbeille, Notifications `4B`, Barre de progression et Template `#1` + Notice) sur les 2 axes (*Parité V1 ➔ V2* + *Bonne répartition Préférences globales / Carnet / Template / Brique*), consigner dans `SUIVI_ECARTS_V1_V2.md` et STOPPER avant tout codage.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_UI_UX.md` (via Table des matières), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`.
▸ Référence V1 : `/reference_historique_v1/src/ui/core/clay3dIcons.ts`, `/reference_historique_v1/src/styles/*`, `/reference_historique_v1/src/domain/referenceTablesAndSchema.ts`, `/reference_historique_v1/src/ui/modals/` (paramètres, corbeille, affichage).
▸ Cibles V2 : `src/theme/*`, `src/ui-kit/{modal*,zoomPanelAndPinch,notifications,progressFeedback,bannersAndOpfsScreens,firstRunScreen,carnetsHubScreen}.ts`, `src/renderer/{shellCarnetSettingsMapper,shellModalsBridge,rendererPreferences,templateRegistry}.ts`, `src/templates/01-carnet-echeances.json`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : comparer les 4 thèmes, réglages de tailles/polices/hauteurs de cartes/icônes Clay 3D (respect exact des identifiants `1B`–`72B` et visuels), réglages de jours chômés & fériés, Corbeille (restauration, suppression définitive, détection parent absent), notifications et ergonomie des 4 modales.
▸ Axe 2 — Bonne répartition (Socle / Brique / Template / Carnet) :
  • Vérifier la frontière exacte entre Préférences globales (`app_global_preferences` / `device_profiles`), Réglages du Carnet (`spaces.payload` : `primaryDateField`, `businessDaysConfig`, `enabledModules`), Déclaratif Template (`src/templates/01-carnet-echeances.json` + notice `#1`) et Briques optionnelles (`modalCarnetBusinessDaysSection` est-il au bon niveau Carnet/Socle ou couplé à `recurrences` ? `templateRegistry` ou `carnetEditorAndNotice` codent-ils des cas particuliers `#1` en dur ?).

LIVRABLE & PORTE D'ARRÊT
▸ Consigner tous les constats numérotés (`C4-1`, `C4-2`…) dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`, lancer `timeout -k 3 35s npm run test:guard`, présenter les options d'arbitrage et **STOPPER sans modifier `src/`**.
````

---

## Prompt 7 : Audit Parité V1 & Répartition — Lot `C-5` (ZIP, Import/Export, Synchro Drive/SAF, Multi-postes, Impression HTML, Entités, Dédoublonnage & Mode d'emploi) [Neon]

````
Prompt 7 : Audit Parité V1 & Répartition — Lot `C-5` (ZIP, Import/Export, Synchro Drive/SAF, Multi-postes, Impression HTML, Entités, Dédoublonnage & Mode d'emploi) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit lecture seule (`src/` strictement intact — consignation dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Auditer en lecture seule le Lot `C-5` (Sauvegarde/Restauration `.zip` + fusion intelligente, Import/Export CSV, Synchro Drive/Local/SAF, Réconciliation multi-postes, Partage, Briques socles `deduplication` & `interactive-entities`, Impression `@media print` & Mode d'emploi) sur les 2 axes (*Parité V1 ➔ V2* + *Bonne répartition Socle / Briques `alwaysActive` / Templates / Carnets*), consigner dans `SUIVI_ECARTS_V1_V2.md` et STOPPER avant tout codage.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§3`, `§4.1`, `§5.1`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`.
▸ Référence V1 : `/reference_historique_v1/src/{zipLocalSync,storageModeController,excelSync,userManualHtml,pwaManager}.ts`, `/reference_historique_v1/src/storage/` (fenêtres ciblées via `grep -rn`).
▸ Cibles V2 : `src/data-engine/{backupZip*,deltaSync*,safLocal*,googleDrive*,diagnosticReport}.ts`, `src/renderer/{shellSync*,shellBackupHelpers,googleDriveBrowserOAuth,carnetToolsAndShareBridge}.ts`, `src/kernel/{userContext,deviceProfileManager,pwaAndTabsController}.ts`, `src/briques/{deduplication,interactive-entities}/*`, `src/theme/print.css`, `public/docs/*`.

CONTRÔLES OBLIGATOIRES (2 AXES)
▸ Axe 1 — Parité V1 ➔ V2 : comparer contenu et ergonomie des sauvegardes `.zip` (fusion intelligente vs remplacement complet, CSV humains, conflits), flux Google Drive / SAF local (reconnexion douce, réconciliation multi-postes, profils d'appareil), impression A4 et complétude du mode d'emploi HTML.
▸ Axe 2 — Bonne répartition (Socle / Brique / Template / Carnet) :
  • Vérifier que les exports CSV/`.zip` et la synchro ne supposent jamais la présence des champs du Carnet `#1` et restent génériques pour tous les Templates et toutes les Briques (colonnes `DataDictionary`, `Unknown-Field Pass-Through`).
  • Vérifier que les briques socles `alwaysActive` (`deduplication`, `interactive-entities`) restent 100 % chargées en `import()` paresseux sans gonfler `kernel/` ni le bundle initial.

LIVRABLE & PORTE D'ARRÊT
▸ Consigner tous les constats numérotés (`C5-1`, `C5-2`…) dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`, lancer `timeout -k 3 35s npm run test:guard`, présenter les options d'arbitrage et **STOPPER sans modifier `src/`**.
````

---

## Prompt 8 : Audit transversal de répartition sur tous les Lots `A`–`M` de `COLLECTE_CAPITALISATION.md` & Synthèse finale d'arbitrage — Lot `C-6` [Neon]

````
Prompt 8 : Audit transversal de répartition sur tous les Lots `A`–`M` de `COLLECTE_CAPITALISATION.md` & Synthèse finale d'arbitrage — Lot `C-6` [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit transversal lecture seule (`src/` et `COLLECTE_CAPITALISATION.md` strictement intacts — synthèse dans `SUIVI_ECARTS_V1_V2.md`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Clôturer l'audit complet en pointant systématiquement chaque correctif et évolution consigné dans `COLLECTE_CAPITALISATION.md` (Lots `A` à `M`) face à son implantation réelle dans `src/`, consolider tous les constats des Lots `C-1` à `C-5` dans une Matrice globale d'arbitrage (*Parité V1* + *Répartition Socle / Briques / Templates / Carnets*) et STOPPER pour arbitrage utilisateur avant toute génération de prompts de correction.

LECTURES PRÉALABLES (ciblées — économie de contexte)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§2`, `§4.1`–`§4.3`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`.
▸ `/regles-evolutions/COLLECTE_CAPITALISATION.md` : lire uniquement le sommaire (l. 1–30) puis, par `grep -rn "^### .*Inventaire\|^### .*Détail\|^### .*Solutions" regles-evolutions/COLLECTE_CAPITALISATION.md`, inspecter par fenêtres ciblées les sections d'inventaire et de modifications des Lots `A` à `M`. **NE RIEN EXÉCUTER dans `COLLECTE_CAPITALISATION.md` et NE JAMAIS modifier ce fichier ni sa section 8.**

CONTRÔLES OBLIGATOIRES
▸ 1. Pointage Lot par Lot (`A` à `M`) : pour chaque famille de correctifs historique (drag-and-drop, récurrences, statuts/cases à cocher, éléments imbriqués WBS, barre d'actions, en-tête/icônes Clay 3D, dictée vocale, hub Carnets/fusion, multi-postes/SAF/Drive, barre de progression, recherche WBS, brouillons, éditeur, jours fériés/date principale, repliage virtuel), vérifier l'emplacement exact en code (`src/`) et statuer : **`Bien placé`**, **`Débordement mineur`** ou **`Débordement majeur à relocaliser`** (en précisant la strate attendue : `Socle`, `Brique Zéro Trace`, `Template JSON` ou `Carnet`).
▸ 2. Consolidation `C-1` à `C-6` : dédoublonner et regrouper tous les constats en une **Matrice globale d'arbitrage** dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`, classée par priorité (`P0 Majeur / Débordement critique`, `P1 Moyen`, `P2 Cosmétique`, `Volontaire V2 acté`), avec pour chaque lot de corrections envisagé le niveau de risque et le découpage estimé en prompts courts.

LIVRABLE & PORTE D'ARRÊT
▸ Mettre à jour `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` avec la synthèse `C-6` et la Matrice globale d'arbitrage, puis lancer `timeout -k 3 35s npm run test:guard`.
▸ Présenter 4 options d'arbitrage numérotées (**Option A** remise au propre complète, **Option B** P0 Parité V1 + Débordements critiques Socle/Briques, **Option C** sélection à la carte par IDs, **Option D** report documenté) et **STOPPER sans modifier aucun fichier `src/` ni générer de prompts de correction avant accord explicite**.
````
