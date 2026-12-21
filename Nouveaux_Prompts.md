# Nouveaux Prompts — Étape 4 · Sous-tranche 4.1b (Carnet `#1` Utilisable : Template, Notice HTML, `5` Briques `#1`, Vue Liste, Modale `6` Gabarits & `Affichage & Filtres`)

> **Périmètre verrouillé (Phase 8 de `4.1b`, 21/12/2026 — Option `10A`, `4.1b` uniquement) :** `13` micro-prompts de code strictement bornés (`1` compartiment DAG principal, `<= 3` fichiers applicatifs `+1` scission préventive autorisée, `<= 400` l. net/prompt, `0` nouvelle dépendance npm) couvrant l'intégralité des lots `4.1b.1` à `4.1b.11` (avec subdivisions propres `4.1b.1 ➔ 1A/1B` et `4.1b.10 ➔ 10A/10B`, scissions préventives des 3 fichiers legacy `modalsCarnetAndShared.ts`, `universalRenderer.ts` et `shellModalsBridge.ts` avec abaissement du cliquet anti-compaction, et alignement strict sur les garde-fous DAG réels) + **`Prompt 14 (N+1)`** d'audit complet, sauvegarde de l'état des lieux et assainissement de la sous-tranche `4.1b`.
> **Versionnage :** `APP_VERSION` reste figée à **`v2.0.0.0`** sur toute la série (aucun bump sans demande explicite).
> **Planning Free Tier :** voir `/regles-evolutions/Planning_Execution_Prompts_FreeTier.md` (discipline par défaut : **1 prompt = 1 nouveau chat vierge** après Push GitHub).

---

## Prompt 1 : Sous-tranche 4.1b.1A — Socle `i18n` (`E.2`/`F.3`/`G.3`), `DataDictionary` & Jetons CSS `Faible` / Échelles (`src/i18n/` + `src/theme/`)

````
Prompt 1 : Sous-tranche 4.1b.1A — Socle `i18n` (`E.2`/`F.3`/`G.3`), `DataDictionary` & Jetons CSS `Faible` / Échelles (`src/i18n/` + `src/theme/`)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/i18n/ + src/theme/ (couche transversale socle — zéro import vers ui-kit/renderer/views/briques)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Mettre à niveau le socle linguistique (`src/i18n/fr.json`, `src/i18n/dataDictionary.ts`) et les jetons CSS de base (`src/theme/tokens.css`, `src/theme/base.css`) pour la sous-tranche `4.1b` : textes verbatim `E.2` de l'écran d'accueil, priorité `Faible` WCAG AA sur les `4` thèmes (`dark`, `forest`, `light`, `leger`), libellés `fieldType` `15 ➔ 19`, `4` entrées système supplémentaires du `DataDictionary`, clés des `5` états vides (`G.3`), libellés du Carnet `#1` (`F.3`) et séparation stricte des échelles `--cami-scale-data` / `--cami-scale-ui`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§5.3 textes verbatim `firstRun`, §6.2 états vides `G.3`, §7 contrastes & zoom `--cami-scale-data`/`--cami-scale-ui`).
▸ Lire `/src/i18n/fr.json` (l. 220–457), `/src/i18n/dataDictionary.ts` (l. 1–100), `/src/theme/tokens.css` et `/src/theme/base.css` (sections badges priorité et échelles zoom).
▸ Lire `/src/__tests__/i18nAndDictionary.test.ts` et `/src/__tests__/themeAndZoom.test.ts`.

FICHIERS CIBLÉS (4 fichiers socle i18n/theme + 1 fichier test)
1. MODIFIER `src/i18n/fr.json`
2. MODIFIER `src/i18n/dataDictionary.ts` (cible <= 310 lignes)
3. MODIFIER `src/theme/tokens.css`
4. MODIFIER `src/theme/base.css`
5. METTRE À JOUR `src/__tests__/i18nAndDictionary.test.ts`

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/i18n/fr.json` (JSON valide UTF-8, zéro clé dupliquée, zéro emoji `🗑️`) :
   • Corriger les `2` clés `E.2` existantes (l. 236–237) avec les textes verbatim de `REGLES_UI.md §5.3` :
     - `firstRun.welcome_subtitle` : `"Organisez vos Carnets personnels et professionnels — Gratuit sans limite de durée, puis évolutif à la carte et sans abonnement imposé."`
     - `firstRun.free_promise` : `"100 % hors-ligne : vos données vous appartiennent, restent sur votre appareil et peuvent être synchronisées où vous le souhaitez (avec 30 jours d'essai gratuit de toutes les fonctionnalités avancées, sans carte bancaire)."`
   • Ajouter les priorités manquantes (`I.1`) :
     - `priority.faible` : `"Faible"`
     - `priority.none` : `"Non prioritaire"`
   • Ajouter les `4` nouveaux types de champs (`D.4`) :
     - `fieldType.url` : `"Lien web (URL)"`
     - `fieldType.email` : `"Adresse e-mail"`
     - `fieldType.phone` : `"Téléphone"`
     - `fieldType.address` : `"Adresse postale"`
   • Mettre à jour et compléter `dictionary.core.*` :
     - `dictionary.core.priority.description` : `"Niveau de priorité de l'élément (non prioritaire ou de Faible à Super)."`
     - `dictionary.core.description.label` / `.description` : `"Description"` / `"Résumé court et contexte directement visible dans l'élément."`
     - `dictionary.core.end_local.label` / `.description` : `"Fin"` / `"Date ou heure locale de fin planifiée."`
     - `dictionary.core.reminders.label` / `.description` : `"Rappels"` / `"Liste des rappels locaux configurés pour cet élément."`
     - `dictionary.core.parent_id.label` / `.description` : `"Élément parent"` / `"Identifiant de l'élément parent dans l'arborescence hiérarchique."`
   • Ajouter les libellés canoniques des briques `#1` et des `2` briques `alwaysActive` manquantes (`12` au total) :
     - `brique.priorites.label` (`"Priorités"`), `brique.durees.label` (`"Durées"`), `brique.categories.label` (`"Catégories"`), `brique.recurrences.label` (`"Récurrences"`), `brique.planification_capacite.label` (`"Planification & Capacité"`), `brique.etats_personnalises.label` (`"États personnalisés"`), `brique.tableur_impression_html.label` (`"Tableur, Impression & Export HTML"`), `brique.interactive_entities.label` (`"Entités interactives"`).
     - Corriger `modal3.dev_mandatory_heading` (`10` ➔ `12` briques socles obligatoires).
   • Ajouter les clés du Template `#1` (`F.3`) :
     - `template.01.title` : `"Carnet d'échéances"`
     - `template.01.description` : `"Suivez vos échéances, sous-éléments, priorités, récurrences et votre capacité journalière, 100 % hors-ligne."`
     - `template.01.notice_title` : `"Découvrir le Carnet d'échéances"`
     - `template.01.notice_open_full` : `"Ouvrir la notice complète"`
     - `template.01.notice_dont_show_again` : `"Ne plus afficher à l'ouverture de ce modèle"`
   • Ajouter les clés des `5` états vides distincts (`G.3`) :
     - `empty.trash_elements` : `"La corbeille est vide"`
     - `empty.trash_hint` : `"Les éléments supprimés restent récupérables ici avant purge définitive."`
     - `empty.hidden_by_defaults` : `"Tous les éléments actifs sont terminés ou archivés"`
     - `empty.show_hidden_defaults` : `"Afficher les éléments terminés / archivables"`
     - `empty.readonly_empty` : `"Aucun élément à consulter dans ce Carnet en lecture seule"`

▸ 2. `src/i18n/dataDictionary.ts` :
   • Ajouter dans `CORE_DICTIONARY_ENTRIES` les `4` entrées système `description` (`'long_text'`), `end_local` (`'datetime'`), `reminders` (`'text'`), `parent_id` (`'text'`) pointant vers `dictionary.core.{description,end_local,reminders,parent_id}.(label|description)`.
   • Mettre à jour le fallback de `priority` pour mentionner `(non prioritaire ou de Faible à Super)`.
   • Conserver strictement le comportement Zéro Trace et la préservation des `customLabel`.

▸ 3. `src/theme/tokens.css` & `src/theme/base.css` :
   • Dans `src/theme/tokens.css`, définir les jetons `--cami-prio-faible-bg`, `--cami-prio-faible-fg` et `--cami-prio-faible-border` sur chacun des `4` thèmes (`:root` / `[data-theme="dark"]`, `[data-theme="forest"]`, `[data-theme="light"]`, `[data-theme="leger"]`) en garantissant un contraste WCAG AA >= `4.5:1` et une lecture calme distincte de `Normale`.
   • Dans `src/theme/base.css`, ajouter le sélecteur `[data-priority="faible"]` utilisant ces jetons.
   • Vérifier / renforcer dans `src/theme/base.css` la séparation stricte `--cami-scale-data` (appliquée uniquement sur les zones de données `.cami-data-viewport` / `.cami-list-view`) et `--cami-scale-ui` (appliquée sur l'en-tête, les modales, les barres d'actions et les panneaux), **sans jamais utiliser `transform: scale()`**.
   • Règle anti-silo : ne pas ajouter ici de classes `.cami-*` non encore utilisées par des fichiers `.ts` existants (chaque lot UI ultérieur ajoutera ses propres classes CSS en même temps que son code TypeScript).

TESTS UNITAIRES & TESTS NÉGATIFS
▸ Étendre `src/__tests__/i18nAndDictionary.test.ts` :
   • Vérifier la présence et l'exactitude des clés `E.2` (`firstRun.welcome_subtitle`, `firstRun.free_promise`), `priority.faible`, `priority.none`, des `4` `fieldType.*`, des `4` nouvelles entrées `CORE_DICTIONARY_ENTRIES` et des clés `template.01.*` / `empty.*`.
   • Test négatif : vérifier que `resolveLabelMap` n'expose jamais une brique inactive (Zéro Trace) et qu'une clé inconnue renvoie la clé brute sans lever d'exception.
   • Vérifier que `src/theme/tokens.css` définit `--cami-prio-faible-bg`/`fg`/`border` sur les `4` thèmes sans aucune couleur codée en dur hors `src/theme/`.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ Zéro couleur hex/rgb/hsl hors `src/theme/*.css` ; zéro `🗑️` ; zéro `scale()` hors `#brand-logo`.
▸ Zéro ligne multi-instructions ni ligne > `180` car. dans `src/i18n/dataDictionary.ts`.
▸ Encadrer chaque commande shell par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG, `0` classe `.cami-*` orpheline, `0` clé `t()` manquante).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/i18nAndDictionary.test.ts src/__tests__/themeAndZoom.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer les ajouts `i18n`/`DataDictionary`/jetons CSS et les tests exécutés, puis fournir un message de commit GitHub prêt à copier (`feat(i18n,theme): ...`).
````

---

## Prompt 2 : Sous-tranche 4.1b.1B — `FieldRegistry` (`15 ➔ 19` Types), Badges Personnalisés & Garde Pincement sur Champ Actif `I.13` (`src/ui-kit/`)

````
Prompt 2 : Sous-tranche 4.1b.1B — `FieldRegistry` (`15 ➔ 19` Types), Badges Personnalisés & Garde Pincement sur Champ Actif `I.13` (`src/ui-kit/`)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/ui-kit/ (autorisé uniquement : contracts, theme, ui-kit, i18n — ZÉRO import compute/kernel)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Compléter les briques de base `src/ui-kit/` requises par les lots UI de `4.1b` : enregistrer les `4` nouveaux types de champs (`'url'`, `'email'`, `'phone'`, `'address'`) dans `fieldRegistry.ts` (`15 ➔ 19`), permettre un libellé personnalisé sûr (`customLabel?`) sur `createStatusBadge` / `createPriorityBadge` (`badge.ts`), et poser la garde tactile `I.13` dans `zoomPanelAndPinch.ts` qui ignore le pincement à 2 doigts lorsqu'un champ de saisie a le focus.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md` (`I.1`, `I.13`) et `/regles-evolutions/REGLES_UI.md` (§7 zoom & pincement).
▸ Lire `/src/ui-kit/fieldRegistry.ts`, `/src/ui-kit/badge.ts`, `/src/ui-kit/zoomPanelAndPinch.ts`, `/src/__tests__/fieldAndActionBar.test.ts`, `/src/__tests__/uiPrimitivesBase.test.ts` et `/src/__tests__/themeAndZoom.test.ts`.

FICHIERS CIBLÉS (3 fichiers UI-Kit + tests ciblés)
1. MODIFIER `src/ui-kit/fieldRegistry.ts` (cible <= 260 lignes, `0` ligne multi-instructions)
2. MODIFIER `src/ui-kit/badge.ts` (cible <= 180 lignes, `0` ligne multi-instructions)
3. MODIFIER `src/ui-kit/zoomPanelAndPinch.ts` (cible <= 280 lignes, respecter ou abaisser le cap `LEGACY_STAGE3_COMPACTION_CAPS`)
4. METTRE À JOUR `src/__tests__/fieldAndActionBar.test.ts`, `src/__tests__/uiPrimitivesBase.test.ts` et `src/__tests__/themeAndZoom.test.ts`

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/ui-kit/fieldRegistry.ts` (`15 ➔ 19` types) :
   • Ajouter `'url'`, `'email'`, `'phone'`, `'address'` à `ALL_FIELD_TYPES` et dans la fabrique `createDefaultFieldRegistry`.
   • En rendu **lecture seule (`renderRead`)** : afficher la valeur échappée via `textContent` (zéro `innerHTML`, zéro lien `javascript:`/`data:`), ou `'—'` si vide/null. Pour `'url'`, n'afficher un lien cliquable `<a>` (`rel="noopener noreferrer"`) que si le protocole commence strictement par `https://` ou `http://` (sinon simple `<span>` texte sûr).
   • En rendu **édition (`renderEdit`)** :
     - `'url'` : `<input type="url" inputmode="url">` avec validation douce de format (rejette `javascript:`, `data:`, `file:`) ;
     - `'email'` : `<input type="email" inputmode="email">` ;
     - `'phone'` : `<input type="tel" inputmode="tel">` ;
     - `'address'` : `<textarea rows="2">` multi-lignes.
   • Conserver `labelKey: 'fieldType.<type>'` aligné sur `src/i18n/fr.json` ajouté en `4.1b.1A`.

▸ 2. `src/ui-kit/badge.ts` :
   • Étendre `StatusBadgeProps` et `PriorityBadgeProps` avec `readonly customLabel?: string | null`.
   • Quand `customLabel` est une chaîne non vide après `.trim()`, afficher ce libellé via `textContent` tout en conservant l'attribut sémantique `data-status` ou `data-priority` du code sous-jacent (pour les couleurs de thème).
   • Dans `createPriorityBadge`, prendre pleinement en charge `'faible'` (libellé `t('priority.faible')`, attribut `data-priority="faible"`).

▸ 3. `src/ui-kit/zoomPanelAndPinch.ts` (`I.13` garde champ actif) :
   • Dans `attachPinchZoomToDataZone`, ajouter un prédicat `isEditableFocused(doc)` vérifiant `doc.activeElement` (`INPUT`, `TEXTAREA`, `SELECT`, ou `isContentEditable === true`).
   • Sur `touchstart` et `touchmove` à 2 doigts : si `isEditableFocused(doc)` est vrai, ne pas démarrer ni poursuivre de geste de pincement et ne pas appeler `preventDefault()` afin de préserver la sélection/édition native du clavier mobile.
   • Conserver impérativement `{ passive: false }` sur l'écouteur `touchmove` (règle vérifiée par `architectureGuard.test.ts`) et le nettoyage complet dans la fonction de démontage retournée.

TESTS UNITAIRES & 3 CATÉGORIES DE TESTS NÉGATIFS
▸ 1. `fieldAndActionBar.test.ts` : vérifier que `createDefaultFieldRegistry` couvre les **`19` types** (`url`, `email`, `phone`, `address` inclus), que `renderRead` et `renderEdit` fonctionnent en DOM pur, et test négatif : une URL malveillante (`javascript:alert(1)`, `data:text/html,...`) ne génère jamais de `<a href>` exécutable.
▸ 2. `uiPrimitivesBase.test.ts` : rétablir le typage strict `Record<PriorityCode, string>` incluant `faible: 'Faible'`, vérifier `customLabel` sur `createStatusBadge` et `createPriorityBadge`, et test négatif : un `customLabel` vide ou composé d'espaces retombe proprement sur la traduction i18n du code système.
▸ 3. `themeAndZoom.test.ts` : vérifier qu'un pincement à 2 doigts sur la zone de données ajuste `--cami-scale-data` (sans modifier `--cami-scale-ui`), puis **tests négatifs** : (a) lorsque un `<input>`/`<textarea>` a le focus, le pincement à 2 doigts est ignoré et `dataScalePct` reste inchangé ; (b) cycle `attach ➔ pinch ➔ detach ➔ re-attach` sans fuite d'écouteur.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ `src/ui-kit/` ne doit importer AUCUN fichier de `src/compute/`, `src/data-engine/`, `src/kernel/`, `src/renderer/`, `src/views/` ou `src/briques/`.
▸ Zéro `innerHTML`, zéro `eval()`, zéro compaction multi-instructions.
▸ Toujours encadrer les commandes de test par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG / compaction / `{ passive: false }`).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/fieldAndActionBar.test.ts src/__tests__/uiPrimitivesBase.test.ts src/__tests__/themeAndZoom.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer les évolutions `FieldRegistry` (`19` types), `badge.ts` et `zoomPanelAndPinch.ts`, les résultats de tests et le message de commit GitHub prêt à copier (`feat(ui-kit): ...`).
````

---

## Prompt 3 : Sous-tranche 4.1b.2 — Manifeste JSON `#1`, Notice HTML Autonome, Registre Blueprint (`src/renderer/templateRegistry.ts`) & Parité `EntitlementGate`

````
Prompt 3 : Sous-tranche 4.1b.2 — Manifeste JSON `#1`, Notice HTML Autonome, Registre Blueprint (`src/renderer/templateRegistry.ts`) & Parité `EntitlementGate`

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/templates/ (JSON pur uniquement!) + public/docs/notices/ + src/renderer/templateRegistry.ts (+ 2 lignes d'alignement dans src/kernel/entitlementGate.ts)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Livrer le premier modèle déclaratif officiel `#1 Carnet d'échéances` : son manifeste JSON pur (`src/templates/01-carnet-echeances.json`, conforme au schéma `CarnetBlueprint` `F.1`), sa notice HTML autonome hors-ligne (`public/docs/notices/01-carnet-echeances.html`, `< 10 Ko`, `F.4`), le registre/constructeur `src/renderer/templateRegistry.ts` (`createCarnetFromBlueprint()`, modale DOM pur de `1ʳᵉ` ouverture avec `user_profile.dismissedTemplateNotices?`) et l'alignement de `CARNET1_FREE_BRIQUE_CAPABILITIES` dans `src/kernel/entitlementGate.ts`.

POINT D'ARCHITECTURE CRITIQUE (GARDE-FOU DAG)
▸ `src/__tests__/architectureGuard.test.ts` (l. 813–821) INTERDIT formellement tout fichier `.ts` ou `.js` dans `src/templates/` : `src/templates/` ne doit contenir QUE des fichiers `.json` purs !
▸ En conséquence, `templateRegistry.ts` est placé dans **`src/renderer/templateRegistry.ts`** (couche `renderer`), sans aucun `import` statique vers `src/templates/` : les chargeurs paresseux `() => import('./templates/01-carnet-echeances.json')` sont enregistrés depuis `src/appEntry.ts` (couche `entry`) via `registerTemplateLoader()`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/src/contracts/plugins.ts` (`CarnetBlueprint`), `/src/__tests__/architectureTemplateGuard.ts`, `/src/__tests__/architectureCanonicalGuard.ts` et `/src/kernel/entitlementGate.ts` (l. 1–70).
▸ Lire `/src/compute/moduleKeyUtils.ts` (`isMultiInstanceBrique`, `buildBriqueInstanceKey`), `/src/ui-kit/modal.ts` et `/public/sw.js` (pour vérifier la gestion des assets `docs/`).

FICHIERS CIBLÉS (3 nouveaux fichiers + 1 alignement ciblé + 1 nouveau fichier test)
1. CRÉER `src/templates/01-carnet-echeances.json` (manifeste JSON pur)
2. CRÉER `public/docs/notices/01-carnet-echeances.html` (`< 10 Ko`, autonome, `0` CDN)
3. CRÉER `src/renderer/templateRegistry.ts` (cible <= 280 lignes, `0` ligne multi-instructions)
4. MODIFIER `src/kernel/entitlementGate.ts` (ajouter `'brique:planification-capacite'` et `'brique:acteurs'` dans `CARNET1_FREE_BRIQUE_CAPABILITIES` afin d'aligner le socle gratuit `#1` avec `validateCanonicalBriqueIds`)
5. CRÉER `src/__tests__/templateCarnet1.test.ts` (et l'enregistrer dans le script `test:ui` / `test` de `package.json` via `replace_file_content`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/templates/01-carnet-echeances.json` (schéma strict `CarnetBlueprint` `F.1`–`F.3`) :
   • Champs obligatoires exacts :
     - `"templateId": "01-carnet-echeances"`
     - `"titleKey": "template.01.title"`
     - `"descriptionKey": "template.01.description"`
     - `"noticeHtmlId": "01-carnet-echeances"`
     - `"publicGroup": "particuliers"`
     - `"defaultCategoryId": null`
     - `"iconId": "1B"`
     - `"defaultToneId": "1"`
     - `"defaultTimeMode": "floating"`
     - `"defaultViewId": "list"`
     - `"allowedViewIds": ["list", "calendar-day", "calendar-week", "calendar-month", "calendar-year"]`
     - `"defaultVisibleFieldIds": ["title", "status", "priority", "due_local", "categories"]`
     - `"defaultEnabledModules": ["priorites", "categories", "recurrences", "durees", "planification-capacite"]`
     - `"defaultFields": []`
     - `"defaultStatus": "active"`
     - `"defaultPriority": "normale"`
     - `"hideCompletedByDefault": true`
     - `"hideArchivableByDefault": true`
     - `"hideRecurrencesByDefault": false`
     - `"requiredCapability": "template:01-carnet-echeances"`
     - `"schemaVersion": 1`
   • Vérifier que tous les identifiants de `defaultEnabledModules` passent `validateCanonicalBriqueIds` et que le fichier passe `validateTemplateManifestJson`.

▸ 2. `public/docs/notices/01-carnet-echeances.html` (`F.4`, `< 10 Ko`) :
   • Document HTML5 complet autonome (`<!DOCTYPE html>`, `<html lang="fr" data-doc-theme="light">`), zéro dépendance externe / zéro CDN, CSS embarqué concis supportant `data-doc-theme="dark|forest|light|leger"` (lecture du paramètre d'URL `?theme=` sûr par allowlist stricte des `4` thèmes, sans `innerHTML`) et `@media print` optimisé A4.
   • Vocabulaire exclusif *« Carnet »*, *« élément / sous-élément »*, *« Calendriers »* (zéro *« tâche »* générique, zéro `🗑️`).
   • `5` rubriques claires et concises : (1) À quoi sert ce Carnet, (2) Premiers pas en 3 gestes, (3) Les 5 modules pré-activés (Priorités, Catégories, Récurrences, Durées, Planification & Capacité), (4) Vues & raccourcis utiles (Liste, Calendriers, Affichage & Filtres, Corbeille), (5) Confidentialité & sauvegarde hors-ligne.

▸ 3. `src/renderer/templateRegistry.ts` :
   • Registre extensible découplé de tout import statique `src/templates/` :
     - `registerTemplateLoader(templateId: string, loader: () => Promise<CarnetBlueprint>): void`
     - `registerTemplateBlueprint(blueprint: CarnetBlueprint): void`
     - `loadTemplateBlueprint(templateId: string): Promise<CarnetBlueprint | null>`
     - `listRegisteredTemplateIds(): string[]`
     - `clearTemplateRegistry(): void` (utile pour l'isolation des tests)
   • Fonction pure `createCarnetFromBlueprint(blueprint: CarnetBlueprint, opts: CreateCarnetFromBlueprintOptions): { readonly spaceId: UUIDv7; readonly payload: JsonObject; readonly name: string; readonly templateId: string; readonly instanceKeys: readonly string[] }` :
     - Valide le nom personnalisé (fallback `i18n.t(blueprint.titleKey)`), génère `spaceId` via `generateUuidV7()` injecté ou par défaut.
     - Convertit automatiquement toute brique multi-instance (`isMultiInstanceBrique(modId)` comme `'categories'`) présente dans `blueprint.defaultEnabledModules` en clé `Option M1` `buildBriqueInstanceKey(modId, generateUuidV7())` dès la création (si elle ne possède pas déjà un suffixe `:<uuid>`), tout en conservant telles quelles les briques mono-instance (`priorites`, `recurrences`, `durees`, `planification-capacite`).
     - Peuple `payload` (`iconId`, `toneId`, `categoryId`, `defaultViewId`, `allowedViewIds`, `defaultTimeMode`, `defaultVisibleFieldIds`, `enabledModules`, `defaultStatus`, `defaultPriority`, `hideCompletedByDefault`, `hideArchivableByDefault`, `hideRecurrencesByDefault`, `noticeHtmlId`, `schemaVersion`, `access`, `customFields: blueprint.defaultFields ?? []`).
   • Modale DOM pur de `1ʳᵉ` ouverture `openTemplateFirstOpenNoticeModal(opts)` :
     - Vérifie `userProfile.dismissedTemplateNotices?.includes(blueprint.templateId)` : si déjà masquée, renvoie `null` sans ouvrir de modale.
     - Sinon ouvre une `Modal` (`createModal` + `ModalStack`, croix `×` en haut à droite, zéro `window.open` : lien `<a href="./docs/notices/${safeId}.html?theme=${theme}" target="_blank" rel="noopener noreferrer">` construit après allowlist stricte `^[a-z0-9-]+$` sur `noticeHtmlId`).
     - Case à cocher *« Ne plus afficher à l'ouverture de ce modèle »* appelant `onDismissTemplateNotice(blueprint.templateId)` à la fermeture si cochée.

▸ 4. `src/kernel/entitlementGate.ts` :
   • Ajouter `'brique:planification-capacite'` et `'brique:acteurs'` dans `CARNET1_FREE_BRIQUE_CAPABILITIES` afin que le Carnet `#1` gratuit autorise bien ses `5` briques pré-cochées (`priorites`, `categories`, `recurrences`, `durees`, `planification-capacite`) + `rappels`, `etiquettes`, `etats_personnalises`, `acteurs`.

TESTS UNITAIRES, COUTURE RÉELLE & 3 CATÉGORIES DE TESTS NÉGATIFS (`src/__tests__/templateCarnet1.test.ts`)
▸ 1. Valider le vrai fichier `src/templates/01-carnet-echeances.json` avec `validateTemplateManifestJson` et `validateCanonicalBriqueIds`, et vérifier que `public/docs/notices/01-carnet-echeances.html` fait `< 10 240` octets, contient `@media print`, `data-doc-theme` et zéro CDN externe (`http://`/`https://` dans `<script>`/`<link>`).
▸ 2. Tester `createCarnetFromBlueprint()` : vérification des champs produits, conversion automatique `'categories' ➔ 'categories:<uuidv7>'` (`Option M1`), parité `EntitlementGate` en étage `'gratuit'` (`can('template:01-carnet-echeances') === true` et `can('brique:planification-capacite') === true`).
▸ 3. Tests négatifs obligatoires :
   - (1) Annulation / fermeture de la modale Notice sans cocher la case : `onDismissTemplateNotice` n'est PAS appelé et la modale se réouvre à l'appel suivant ;
   - (2) Entrées invalides : `loadTemplateBlueprint('inexistant')` retourne `null`, un `noticeHtmlId` suspect (`'../evil'`) est rejeté/nettoyé (aucun `href` dangereux) ;
   - (3) Cycle complet ouvrir ➔ fermer ➔ rouvrir (puis fermeture cochée ➔ ne se réouvre plus si présent dans `dismissedTemplateNotices`) sans nœud DOM résiduel.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ Zéro fichier `.ts`/`.js` dans `src/templates/`. Zéro `innerHTML` dans `src/renderer/templateRegistry.ts`.
▸ Respect strict des plafonds `<= 400` l. / `< 22 Ko` et `0` ligne multi-instructions.
▸ Encadrer toutes les commandes par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG, `validateTemplateManifestJson` et `validateCanonicalBriqueIds` verts).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/templateCarnet1.test.ts src/__tests__/kernelFoundation.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la création du manifeste `#1`, de la notice HTML, du `templateRegistry` et de l'alignement `entitlementGate`, les résultats des tests et le message de commit GitHub prêt à copier (`feat(templates): ...`).
````

---

## Prompt 4 : Sous-tranche 4.1b.3 — Briques Optionnelles `#1` : `priorites` & `durees` (`src/briques/`)

````
Prompt 4 : Sous-tranche 4.1b.3 — Briques Optionnelles `#1` : `priorites` & `durees` (`src/briques/`)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/briques/ (zéro import croisé entre briques ! Chaque brique dans son propre dossier `src/briques/<id>/`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter les deux premières briques optionnelles pré-activées du Carnet `#1` conformes au contrat `BriquePlugin<HTMLElement>` (`src/contracts/plugins.ts`) : `src/briques/priorites/index.ts` (`5` priorités système verrouillées incluant `Faible`, `Normale` défaut, `Critique` dynamique échu actif, priorité `NULL`, priorités personnalisées, `DataDictionary`, purge `Option B` ➔ `priority_code = null`) et `src/briques/durees/index.ts` (`Durée prévue` + `Durée réelle`, formatage humain, calcul d'écart lisible), chacune avec démontage `unmount()` à `0 ms` strictement Zéro Trace.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/src/contracts/plugins.ts` (`BriquePlugin`, `BriqueMountContext`), `/src/contracts/core.ts` (`PriorityCode`), `/src/contracts/store.ts` (`CanonicalRecord`), `/src/i18n/dataDictionary.ts` et `/src/ui-kit/badge.ts`.
▸ Lire `/src/kernel/commandBusBriquesAndTrash.ts` (purge `Option B` sur `'priorites'`) et `/src/__tests__/helpers/nodeSqliteTestDriver.ts`.

FICHIERS CIBLÉS (2 nouveaux modules brique + 1 style ciblé si besoin + 1 fichier test)
1. CRÉER `src/briques/priorites/index.ts` (cible <= 320 lignes, `0` ligne multi-instructions)
2. CRÉER `src/briques/durees/index.ts` (cible <= 260 lignes, `0` ligne multi-instructions)
3. MODIFIER `src/theme/base.css` (uniquement les classes `.cami-brique-priority-*` / `.cami-brique-duration-*` réellement utilisées) + `src/i18n/fr.json` (uniquement les clés manquantes utilisées par ces 2 briques)
4. CRÉER `src/__tests__/briquesPrioritesDurees.test.ts` (enregistré dans `package.json` `test:ui` / `test`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/briques/priorites/index.ts` :
   • Export nommé `prioritesBriquePlugin: BriquePlugin<HTMLElement>` et export par défaut (`export default prioritesBriquePlugin`) avec :
     - `briqueId: 'priorites'`, `labelKey: 'brique.priorites.label'`, `alwaysActive: false`, `allowMultipleInstances: false`, `requiredCapability: 'brique:priorites'`.
   • Constante exportée `LOCKED_PRIORITY_CODES: readonly PriorityCode[] = ['faible', 'normale', 'important', 'urgent', 'super']` (note : `'critique'` est calculée dynamiquement lorsqu'un élément actif a une échéance dépassée ; `'normale'` est la valeur par défaut ; `null` correspond à *Non prioritaire*).
   • Fonction pure `resolveEffectivePriority(record: Pick<CanonicalRecord, 'statusCode' | 'priorityCode' | 'dueUtcMs' | 'facets'>, nowMs: number, customPriorities?: readonly CustomPriorityDef[])` :
     - Si le statut est actif (`'active' | 'nouveau' | 'en_attente' | 'bloque' | 'reporte'`) ET `record.dueUtcMs !== null && record.dueUtcMs < nowMs` ET `record.priorityCode !== 'super'`, retourne `{ code: 'critique', isDynamicOverdue: true, customLabel: null }` ;
     - Sinon si `record.priorityCode === null`, retourne `{ code: null, isDynamicOverdue: false, customLabel: null }` ;
     - Sinon résout un éventuel `customPriorityId` dans `record.facets.priorites` contre `customPriorities` (priorité personnalisée rattachée à son `PriorityCode` sous-jacent).
   • `getDictionaryEntries(carnetId)` : déclare les métadonnées de la facette `priorites` dans `DataDictionary` (scopé `carnetId`, `sourceKind: 'brique'`, `briqueId: 'priorites'`).
   • `mount(container, ctx)` : monte un sélecteur accessible DOM pur (options `Non prioritaire`, `5` niveaux verrouillés, + priorités personnalisées du Carnet, badge aperçu via `createPriorityBadge`, lecture seule en `ctx.readOnly`), raccordé à `ctx.onFacetChange` / `ctx.commandBus`.
   • `unmount()` : débranche tous les écouteurs (`AbortController`), vide son sous-conteneur (`0` nœud DOM résiduel) en `0 ms` synchrone.

▸ 2. `src/briques/durees/index.ts` :
   • Export nommé `dureesBriquePlugin: BriquePlugin<HTMLElement>` et export par défaut (`export default dureesBriquePlugin`) avec :
     - `briqueId: 'durees'`, `labelKey: 'brique.durees.label'`, `alwaysActive: false`, `allowMultipleInstances: false`, `requiredCapability: 'brique:durees'`.
   • Fonctions pures exportées :
     - `formatDurationHuman(minutes: number | null | undefined): string` (ex. `0 ➔ "0 min"`, `45 ➔ "45 min"`, `90 ➔ "1 h 30"`, `120 ➔ "2 h"`, `null/NaN/<0 ➔ ""`) ;
     - `parseDurationMinutes(raw: string | number | null | undefined): number | null` (accepte entier minutes `'90'`, `'1h30'`, `'1 h 30'`, `'2h'` ; rejette négatif, `NaN`, valeurs aberrantes `> 525 600` min = 1 an) ;
     - `readDurationFacet(record: Pick<CanonicalRecord, 'facets'>): { plannedMinutes: number | null; actualMinutes: number | null }` (lecture défensive depuis `record.facets.durees` sans écraser d'éventuelles clés inconnues — Unknown-Field Pass-Through).
   • `getDictionaryEntries(carnetId)` : déclare `durees.planned_minutes` (*Durée prévue*, `unit: 'min'`) et `durees.actual_minutes` (*Durée réelle*, `unit: 'min'`).
   • `mount(container, ctx)` : monte les `2` champs `Durée prévue` et `Durée réelle` + affichage calme de l'écart si les deux sont renseignés, mode `readOnly` en texte seul sans `<input>`, et `unmount()` `0 ms` Zéro Trace.

TESTS UNITAIRES, COUTURE RÉELLE SANS MOCK & 3 CATÉGORIES DE TESTS NÉGATIFS (`src/__tests__/briquesPrioritesDurees.test.ts`)
▸ 1. **Test de couture réel sans mock (`CommandBus` + `NodeSqliteTestDriver` + `DataDictionary`)** :
   • Créer un Carnet `#1` + un élément avec `priorityCode: 'important'` et facette `durees: { plannedMinutes: 60, actualMinutes: 75 }`.
   • Exécuter `brique.purge_zero_trace` sur `'priorites'` via le vrai `CommandBus` : vérifier que `priority_code` repasse à `null` en SQLite, que `facets.priorites` est effacée, que **`facets.durees` reste strictement intacte**, et que `dataDictionary.purgeBriqueEntries(carnetId, 'priorites')` retire ses entrées Zéro Trace.
▸ 2. Vérifier `resolveEffectivePriority` : `Faible`, `Normale`, `Critique` dynamique si échu actif, jamais `Critique` si `statusCode === 'termine'` ou `'archivable'`, préservation `Super` même si échu, et priorité personnalisée.
▸ 3. **3 catégories de tests négatifs obligatoires** :
   - (1) Modification annulée dans le contrôle monté / valeur rejetée : aucune mutation silencieuse de la facette initiale ;
   - (2) Entrées invalides : `parseDurationMinutes('-15')`, `'abc'`, `'9999999'` ➔ `null` sans crash ; `readDurationFacet` sur facette corrompue ➔ `{ plannedMinutes: null, actualMinutes: null }` ;
   - (3) Cycle `mount ➔ interaction ➔ unmount ➔ re-mount ➔ unmount` : `container.children.length === 0` après chaque `unmount()`, `0` écouteur résiduel, et `readOnly: true` ne rend aucun `<input>`/`<select>`.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ **Zéro import croisé** entre `src/briques/priorites/` et `src/briques/durees/` (vérifié par `architectureGuard.test.ts`).
▸ Zéro `innerHTML`, zéro couleur en dur hors `src/theme/`, `0` ligne multi-instructions, `< 22 Ko` par fichier.
▸ Encadrer toutes les commandes par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG / isolation horizontale briques / CSS / i18n).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/briquesPrioritesDurees.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer l'implémentation des briques `priorites` et `durees`, les résultats des tests de couture et négatifs, puis fournir un message de commit GitHub prêt à copier (`feat(briques): ...`).
````

---

## Prompt 5 : Sous-tranche 4.1b.4 — Briques Optionnelles `#1` : `categories` (`Option M1`) & `recurrences` (`3` Limites `RecurrenceEndRule`) (`src/briques/`)

````
Prompt 5 : Sous-tranche 4.1b.4 — Briques Optionnelles `#1` : `categories` (`Option M1`) & `recurrences` (`3` Limites `RecurrenceEndRule`) (`src/briques/`)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/briques/ (strictement isolées l'une de l'autre — 1 dossier par brique)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter les deux briques optionnelles suivantes du Carnet `#1` : `src/briques/categories/index.ts` (`allowMultipleInstances: true`, multi-sélection, pastilles teintées `src/theme/`, compatible dès maintenant avec les clés d'instance `Option M1` `categories:<uuidv7>`) et `src/briques/recurrences/index.ts` (éditeur complet des règles `v1` + `3` limites `RecurrenceEndRule`, icônes vectorielles `#cami-ico-recurrence` et `#cami-ico-recurrence-exception`, pont transactionnel `CommandBus` `record.complete_recurrence` / `record.detach_recurrence`), avec `unmount()` `0 ms` Zéro Trace.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/src/contracts/plugins.ts` (`BriquePlugin`), `/src/contracts/commands.ts` (`RecurrenceEndRule`, `record.complete_recurrence`, `record.detach_recurrence`), `/src/compute/recurrenceEngine.ts` (format `RecurrenceRule` & validation) et `/src/compute/moduleKeyUtils.ts` (`parseBriqueModuleKey`).
▸ Lire `/src/theme/icons.ts` (`createRecurrenceIconSvg` / `#cami-ico-recurrence` / `#cami-ico-recurrence-exception`) et `/src/kernel/commandBus.ts` (exécution `execRecurrenceStep`).

FICHIERS CIBLÉS (2 nouveaux modules brique + styles/i18n ciblés + 1 fichier test)
1. CRÉER `src/briques/categories/index.ts` (cible <= 340 lignes, `0` ligne multi-instructions)
2. CRÉER `src/briques/recurrences/index.ts` (cible <= 390 lignes, `0` ligne multi-instructions)
3. MODIFIER `src/theme/base.css` (classes `.cami-brique-category-*` / `.cami-brique-recurrence-*` strictement utilisées) et `src/i18n/fr.json` (clés correspondantes)
4. CRÉER `src/__tests__/briquesCategoriesRecurrences.test.ts` (enregistré dans `package.json` `test:ui` / `test`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/briques/categories/index.ts` :
   • Export nommé `categoriesBriquePlugin: BriquePlugin<HTMLElement>` et export par défaut avec :
     - `briqueId: 'categories'`, `labelKey: 'brique.categories.label'`, `alwaysActive: false`, **`allowMultipleInstances: true`**, `requiredCapability: 'brique:categories'`.
   • Support natif `Option M1` :
     - Résout sa clé de facette à partir de `ctx.instanceId ?? 'categories'` (validation via `parseBriqueModuleKey`).
     - Gère un catalogue de catégories configuré au niveau du Carnet (`{ id, label, toneId: CarnetToneId }`), la multi-sélection d'identifiants sur un élément (`categoryIds: string[]`), et le rendu de pastilles teintées utilisant uniquement `data-carnet-tone="1..12"` (`src/theme/tokens.css`, zéro couleur codée en dur).
     - En mode édition (`!ctx.readOnly`) : bascule clavier/clic (`aria-pressed`) des pastilles + création rapide d'une catégorie validée (trim, refus doublon insensible à la casse, refus vide).
     - En mode lecture seule (`ctx.readOnly`) : pastilles statiques uniquement, aucun bouton d'ajout ou de bascule.
   • `getDictionaryEntries(carnetId, instanceId?)` + `unmount()` `0 ms` Zéro Trace.

▸ 2. `src/briques/recurrences/index.ts` :
   • Export nommé `recurrencesBriquePlugin: BriquePlugin<HTMLElement>` et export par défaut avec :
     - `briqueId: 'recurrences'`, `labelKey: 'brique.recurrences.label'`, `alwaysActive: false`, `allowMultipleInstances: false`, `requiredCapability: 'brique:recurrences'`.
   • Éditeur structuré des règles compatibles avec `src/compute/recurrenceEngine.ts` :
     - Fréquence (`daily`, `weekly`, `monthly`, `yearly`), intervalle entier borné `>= 1` et `<= 365`, jours de semaine pour `weekly` (`0..6`), jour du mois ou position pour `monthly`, ancre (`due` ou `start`), décalage jours ouvrés optionnel.
     - **`3` limites de fin facultatives `RecurrenceEndRule`** : `never` (aucune limite), `until_date` (date ISO locale `YYYY-MM-DD`), `max_count` (entier `>= 1` et `<= 999`).
     - Validation immédiate avant émission (rejette intervalle `<= 0` ou non entier, date de fin antérieure à la date de départ, `max_count <= 0`).
   • Rendu visuel & badges :
     - Fabrique exportée `createRecurrenceBadgeElement(record, opts)` utilisant **exclusivement** `src/theme/icons.ts` (`#cami-ico-recurrence` pour une série active, `#cami-ico-recurrence-exception` pour une occurrence détachée/exception) — zéro emoji.
   • Pont `CommandBus` :
     - Helpers `triggerCompleteRecurrence(commandBus, params)` (`kind: 'record.complete_recurrence'`) et `triggerDetachRecurrence(commandBus, params)` (`kind: 'record.detach_recurrence'`), masqués/inactifs en `readOnly`.
   • `getDictionaryEntries(carnetId)` + `unmount()` `0 ms` Zéro Trace.

TESTS UNITAIRES, COUTURE RÉELLE SANS MOCK & 3 CATÉGORIES DE TESTS NÉGATIFS (`src/__tests__/briquesCategoriesRecurrences.test.ts`)
▸ 1. **Couture réelle sans mock (`CommandBus` + `NodeSqliteTestDriver` + `recurrenceEngine`)** :
   • Créer un Carnet avec `categories:<uuidv7>` et `recurrences` activées ; enregistrer un élément récurrent (`max_count: 2`) portant 2 catégories.
   • Déclencher `triggerCompleteRecurrence` via le vrai `CommandBus` : vérifier la génération atomique `O(1)` de la 2ᵉ occurrence en SQLite, la conservation du `statusBeforeComplete`, l'icône `#cami-ico-recurrence`, puis `triggerDetachRecurrence` ➔ `#cami-ico-recurrence-exception`.
   • Exécuter `brique.purge_zero_trace` sur `categories:<uuidv7>` : vérifier que la facette d'instance est purgée sans toucher la règle `recurrences`.
▸ 2. **3 catégories de tests négatifs obligatoires** :
   - (1) Annulation / réinitialisation d'une édition de règle de récurrence en cours : la règle persistée reste identique ;
   - (2) Entrées invalides / doublons : catégorie vide ou doublon (`"Travail"` vs `" travail "`) rejeté avec message d'erreur clair ; récurrence `interval: 0`, `interval: -2`, `maxCount: 0`, date `until` antérieure au début rejetés ;
   - (3) Cycle `mount ➔ interaction ➔ unmount ➔ re-mount ➔ unmount` sur les 2 briques (`0` nœud DOM résiduel, `0` écouteur actif après `unmount()`, `readOnly: true` sans contrôle d'écriture).

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ Zéro import croisé entre `src/briques/categories/` et `src/briques/recurrences/`.
▸ Zéro couleur en dur hors `src/theme/`, zéro `innerHTML`, `0` ligne multi-instructions, `< 22 Ko` par fichier.
▸ Encadrer toutes les commandes par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG / CSS / i18n / compaction).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/briquesCategoriesRecurrences.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer les briques `categories` (`Option M1`) et `recurrences`, les tests de couture et négatifs, puis fournir un message de commit GitHub prêt à copier (`feat(briques): ...`).
````

---

## Prompt 6 : Sous-tranche 4.1b.5 — Brique Optionnelle `#1` (Brique A) : `planification-capacite` (`src/briques/planification-capacite/`)

````
Prompt 6 : Sous-tranche 4.1b.5 — Brique Optionnelle `#1` (Brique A) : `planification-capacite` (`src/briques/planification-capacite/`)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/briques/planification-capacite/ (autorisé : contracts, compute, kernel, theme, ui-kit, i18n — ZÉRO import croisé vers une autre brique ou vue)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter la 5ᵉ brique optionnelle pré-activée du Carnet `#1` — la Brique A **`planification-capacite`** (`C.3`) : gestion des jours ouvrés/non travaillés, capacité maximale par jour (en nombre d'éléments et/ou minutes) avec indicateur calme `.cami-callout-explain`, décalage au prochain jour ouvré, et **report automatique des éléments échus actifs à aujourd'hui avec choix configurable `auto_report_respecter_capacite_jour`**, borné par la règle `B1` (`max 365` jours de recherche) et exécuté en **`1` seule transaction `CommandBatch` `Undo` atomique**.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§2, §4.1, §6 règle `B1` bornage boucles et règle `A2` échecs atomiques) et `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md` (point `C.3` Brique A).
▸ Lire `/src/compute/dateTimeMath.ts` (`shiftLocalIso`, `localIsoToUtcMs`), `/src/contracts/commands.ts` (`CommandBatch`), `/src/kernel/commandBus.ts` (`dispatchBatch`) et `/src/__tests__/helpers/nodeSqliteTestDriver.ts`.

FICHIERS CIBLÉS (2 sous-modules cohérents dans `src/briques/planification-capacite/` + styles/i18n + 1 fichier test)
1. CRÉER `src/briques/planification-capacite/capacityPlannerMath.ts` (moteur pur sans DOM, cible <= 290 lignes, `0` ligne multi-instructions)
2. CRÉER `src/briques/planification-capacite/index.ts` (`BriquePlugin<HTMLElement>` + exécution `CommandBatch` + UI calme `.cami-callout-explain`, cible <= 280 lignes, `0` ligne multi-instructions)
3. MODIFIER `src/theme/base.css` (classes `.cami-capacity-*` strictement utilisées) et `src/i18n/fr.json` (clés `capacity.*`)
4. CRÉER `src/__tests__/briquePlanificationCapacite.test.ts` (enregistré dans `package.json` `test:ui` / `test`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/briques/planification-capacite/capacityPlannerMath.ts` (pur, déterministe, zéro DOM) :
   • Contrat de configuration `CapacityPlannerConfig` (stocké dans `space.payload.briqueConfigs['planification-capacite']` avec valeurs par défaut sûres) :
     - `workingDays: readonly number[]` (ISO `1..7` : `1 = lundi ... 7 = dimanche`, défaut `[1, 2, 3, 4, 5]`) ;
     - `nonWorkingDates: readonly string[]` (`YYYY-MM-DD`, jours fériés / congés ponctuels) ;
     - `maxItemsPerDay: number | null` (entier `>= 1`, défaut `5`, ou `null` = illimité) ;
     - `maxMinutesPerDay: number | null` (entier `>= 15`, défaut `null` = illimité) ;
     - `autoReportOverdueToToday: boolean` (défaut `false`) ;
     - `auto_report_respecter_capacite_jour: boolean` (défaut `true` — si `true`, décale vers le prochain jour ouvré disposant de capacité libre ; si `false`, reporte directement sur aujourd'hui même en dépassement).
   • Constante de bornage explicite (`B1`) : `export const MAX_CAPACITY_SEARCH_DAYS = 365;`.
   • Fonctions pures exportées :
     - `isWorkingDayIso(dateIso: string, config: CapacityPlannerConfig): boolean` ;
     - `findNextWorkingDayIso(startDateIso: string, config: CapacityPlannerConfig, maxDays?: number): string | null` (borné strictement à `Math.min(maxDays ?? 365, MAX_CAPACITY_SEARCH_DAYS)` — retourne `null` si tous les jours sont bloqués, jamais de boucle infinie) ;
     - `computeDayCapacityLoad(dateIso: string, records: readonly CanonicalRecord[], config: CapacityPlannerConfig, excludeRecordId?: string): DayCapacityStatus` (compte les éléments actifs planifiés/échus ce jour, somme les durées prévues si présentes, indique `isOverCapacity`, `isNonWorkingDay`, `remainingItems`, `remainingMinutes`) ;
     - `planAutoReportOverdueRecords(records: readonly CanonicalRecord[], todayIso: string, config: CapacityPlannerConfig): AutoReportPlan` :
       * Ne cible QUE les éléments actifs (`statusCode` hors `'termine' | 'archivable' | 'supprime'`) dont la date (`dueLocal` ou `startLocal`) est strictement antérieure à `todayIso`.
       * Préserve l'heure locale (`HH:mm`) lors du décalage via `shiftLocalIso` (`dateTimeMath.ts`, `DST`-safe) et recalcule les timestamps UTC.
       * Lorsque `auto_report_respecter_capacite_jour === true`, tient compte de la charge déjà présente ET des éléments précédemment alloués dans la même passe ; si aucun créneau n'est trouvé sous `365` jours, marque l'élément dans `unplacedIds` sans boucler ni échouer silencieusement.
       * Si `workingDays` est vide (configuration dégénérée), retourne immédiatement `{ moves: [], unplacedIds: overdueIds, warningCode: 'NO_WORKING_DAYS' }`.

▸ 2. `src/briques/planification-capacite/index.ts` :
   • Export nommé `planificationCapaciteBriquePlugin: BriquePlugin<HTMLElement>` et export par défaut (`briqueId: 'planification-capacite'`, `labelKey: 'brique.planification_capacite.label'`, `alwaysActive: false`, `allowMultipleInstances: false`, `requiredCapability: 'brique:planification-capacite'`).
   • Helper transactionnel `executeAutoReportOverdueBatch(commandBus, carnetId, plan, opts)` :
     - Si `plan.moves.length === 0`, retourne immédiatement sans émettre de commande vide.
     - Construit **un unique `CommandBatch`** (`record.update` pour chaque élément déplacé, en préservant l'ordre déterministe) afin que l'utilisateur puisse annuler tout le report automatique en **1 seul `Ctrl+Z` / `Undo`**.
   • Composant d'indicateur calme `renderCapacityCallout(container, dayStatus, i18n)` : utilise la classe `.cami-callout-explain` (non bloquant, jamais d'alerte modale agressive), affichant la charge du jour ou signalant calmement un jour non ouvré / dépassement de capacité.
   • `getDictionaryEntries(carnetId)` + `mount()` / `unmount()` `0 ms` Zéro Trace (`readOnly` strictement lecture seule).

TESTS UNITAIRES, COUTURE RÉELLE SANS MOCK & 3 CATÉGORIES DE TESTS NÉGATIFS (`src/__tests__/briquePlanificationCapacite.test.ts`)
▸ 1. **Couture réelle sans mock (`CommandBus` + `NodeSqliteTestDriver`)** :
   • Insérer `3` éléments échus actifs + `1` élément `termine` échu + `1` élément déjà planifié aujourd'hui dans SQLite (capacité `maxItemsPerDay: 2`, samedi/dimanche exclus).
   • Lancer `planAutoReportOverdueRecords` + `executeAutoReportOverdueBatch` avec `auto_report_respecter_capacite_jour: true` : vérifier que l'élément `termine` n'est PAS déplacé, que `1` élément va sur aujourd'hui (atteignant `2/2`) et les `2` autres sur le prochain jour ouvré (en sautant le week-end), puis exécuter **`commandBus.undo(carnetId)`** : vérifier que **les `3` éléments retrouvent exactement leurs dates d'origine en `1` seul `Undo`**, puis `redo()`.
   • Vérifier également le mode `auto_report_respecter_capacite_jour: false` (les `3` échus vont tous sur aujourd'hui).
▸ 2. **3 catégories de tests négatifs obligatoires** :
   - (1) Annulation : `executeAutoReportOverdueBatch` avec plan vide n'écrit rien dans l'historique `Undo` ; annuler via `Undo` restaure l'état exact `S0` ;
   - (2) Entrées invalides / bornage `B1` : `workingDays: []` ou tous les jours marqués `nonWorkingDates` sur > `365` j ➔ retour immédiat borné (`warningCode` / `unplacedIds`, temps `< 50 ms`, zéro boucle infinie) ; `maxItemsPerDay: 0` ou `-3` normalisé défensivement ;
   - (3) Cycle `mount ➔ update ➔ unmount ➔ re-mount ➔ unmount` (`0` nœud résiduel, `readOnly: true` sans bouton de report).

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ `capacityPlannerMath.ts` et `index.ts` partagent le même dossier `src/briques/planification-capacite/` (zéro import croisé vers une autre brique).
▸ Zéro `innerHTML`, `0` ligne multi-instructions, `< 22 Ko` par fichier.
▸ Encadrer toutes les commandes par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG / CSS / i18n / compaction).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/briquePlanificationCapacite.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer l'implémentation de la Brique A (`planification-capacite`), la validation `CommandBatch` `Undo` et bornage `365` j, puis fournir un message de commit GitHub prêt à copier (`feat(briques): ...`).
````

---

## Prompt 7 : Sous-tranche 4.1b.6 — Modale d'Édition d'Élément Responsive **`6` Gabarits** (`src/ui-kit/` + `src/theme/`)

````
Prompt 7 : Sous-tranche 4.1b.6 — Modale d'Édition d'Élément Responsive **`6` Gabarits** (`src/ui-kit/` + `src/theme/`)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/ui-kit/ + src/theme/ + src/i18n/ (STRICT : src/ui-kit/ ne doit JAMAIS importer src/compute/, src/kernel/, src/briques/ ni src/renderer/)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Construire la modale complète d'édition d'élément responsive à **`6` gabarits** (`G.1` + `Choix D1`) en deux sous-modules UI-Kit propres (`src/ui-kit/elementEditorModal.ts` et `src/ui-kit/elementEditorSections.ts`), accompagnés de leur grille CSS adaptative (`src/theme/base.css`, `src/theme/print.css`) et de leurs clés `src/i18n/fr.json` : bloc essentiel toujours visible en haut, sections avancées repliables accessibles, `Ctrl+S`/`Cmd+S`, garde *dirty*, mode Lecture seule sans contrôle d'écriture, et injection pure des callbacks métier pour respecter l'étanchéité DAG de `src/ui-kit/`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§5.1 modales, §6.1 modale d'édition `6` gabarits `G.1`, `.cami-callout-explain`).
▸ Lire `/src/ui-kit/modal.ts`, `/src/ui-kit/modalStack.ts`, `/src/ui-kit/field.ts`, `/src/ui-kit/fieldRegistry.ts`, `/src/ui-kit/confirmDialog.ts` et `/src/contracts/store.ts` (`CanonicalRecord`, `ReminderRule`).

FICHIERS CIBLÉS (2 nouveaux modules UI-Kit + styles/i18n + 1 fichier test)
1. CRÉER `src/ui-kit/elementEditorModal.ts` (cible <= 380 lignes, `< 22 Ko`, `0` ligne multi-instructions)
2. CRÉER `src/ui-kit/elementEditorSections.ts` (cible <= 380 lignes, `< 22 Ko`, `0` ligne multi-instructions)
3. MODIFIER `src/theme/base.css`, `src/theme/print.css` et `src/i18n/fr.json` (grille `6` gabarits + styles sections repliables + clés `editor.*`)
4. CRÉER `src/__tests__/elementEditorModal.test.ts` (enregistré dans `package.json` `test:ui` / `test`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. Contrat pur d'entrée `ElementEditorModalOptions` (`src/ui-kit/elementEditorModal.ts`) :
   • Reçoit : `mode: 'create' | 'edit'`, `record: ElementEditorDraft`, `carnetToneId`, `enabledModules: readonly string[]`, `readOnly?: boolean`, `statusOptions` (8 verrouillés + statuts personnalisés du Carnet), `priorityOptions` (`null` + 5 verrouillés + priorités personnalisées), `customFields?: readonly FieldDefinition[]`, `fieldRegistry?: FieldRegistryContract<HTMLElement>`, `parentCandidates?: readonly { id: string; title: string }[]`, `categoryOptions?: readonly { id: string; label: string; toneId: CarnetToneId }[]`, `links?: readonly ElementLinkSummary[]`.
   • Callbacks injectés (respect strict DAG `ui-kit` sans import `compute`/`kernel`) :
     - `onSave: (draft: ElementEditorDraft) => void | Promise<void>` ;
     - `onDelete?: () => void | Promise<void>` ;
     - `onEvaluateCapacity?: (dateLocal: string | null) => { readonly message: string; readonly level: 'info' | 'warn' } | null` ;
     - `onMountBriqueSection?: (briqueKey: string, host: HTMLElement, draft: ElementEditorDraft, onPatch: (patch: Partial<ElementEditorDraft>) => void) => (() => void) | void` ;
     - `onOpenLinkedRecord?: (recordId: string) => void` ;
     - `onClose?: (reason: OverlayCloseReason) => void`.

▸ 2. Bloc essentiel toujours visible en haut (`elementEditorModal.ts`, `G.1` + `Choix D1`) :
   • **Titre** (obligatoire, validation trim non vide, focus initial sur création) ;
   • **Description** (`Choix D1`, `<textarea>` compact visible d'emblée, persistée dans `facets.core.description`) ;
   • **Statut** (select `8` verrouillés + statuts personnalisés) et **Priorité** (affiché **uniquement** si brique `priorites` active — Zéro Trace ! — incluant `Non prioritaire` + `Faible`..`Super` + personnalisées) ;
   • **Régime temporel (`timeMode`)** : `'none' | 'date_only' | 'floating' | 'zoned'` ; affiche les sélecteurs `startTz` / `endTz` (fuseaux IANA) uniquement lorsque `timeMode === 'zoned'` ;
   • **Date prévue (`startLocal` / `endLocal`)** et **Date d'échéance (`dueLocal`)**, plus encart calme `.cami-callout-explain` mis à jour via `onEvaluateCapacity` si actif ;
   • **Durées** (`plannedMinutes` / `actualMinutes`) affichées **uniquement** si brique `durees` active (Zéro Trace) ;
   • Pied lecture seule permanent en édition : `Créé le <date> · Modifié le <date>` ;
   • Raccourci clavier **`Ctrl+S` / `Cmd+S`** (sauvegarde si `!readOnly`, bloqué en `readOnly`) ; garde *dirty* (`createModal` + `openConfirmDialog` sur fermeture si modifications non enregistrées) ; croix `×` en haut à droite.

▸ 3. Sections repliables accessibles (`src/ui-kit/elementEditorSections.ts`) :
   • Utiliser des boutons `<button type="button" class="cami-editor-accordion-btn" aria-expanded="true|false" aria-controls="...">` + panneaux `hidden` (compatibles 100 % clavier, ARIA et `domTestHarness.ts` sans dépendre de `HTMLDetailsElement.open`).
   • Sections montées de manière conditionnelle (Zéro Trace pour les briques inactives) :
     1. **Rappels** (multi-rappels, unité minutes/heures/jours/semaines/mois, ancre `due`/`start`, mention transparente `.cami-callout-explain` sur la compatibilité export `.ics` `VALARM`) ;
     2. **Hiérarchie WBS (Parent / Sous-éléments)** (sélecteur parent excluant l'élément lui-même et ses descendants + mention `.cami-callout-explain` sur la propagation parent/enfants) ;
     3. **Catégories** (uniquement si module `categories` ou `categories:*` actif — délégation `onMountBriqueSection` ou pastilles natives) ;
     4. **Récurrences** (uniquement si module `recurrences` actif — délégation `onMountBriqueSection`) ;
     5. **Liens entre éléments (`3` états)** : lien actif cliquable, cible en Corbeille (badge *Dans la corbeille*), cible purgée/introuvable (badge *Élément supprimé*) ;
     6. **Champs libres (`customFields`)** : rendus via `FieldRegistry` (`19` types incluant `date`, `datetime`, `url`, `email`, `phone`, `address`) ;
     7. **Notes privées** (`facets.core.notes`, `<textarea>` confortable).
   • Mode **`readOnly: true`** : aucun `<input>`, `<textarea>`, `<select>` ni bouton Enregistrer/Supprimer ; affichage pur en lecture seule.

▸ 4. CSS **`6` gabarits** (`src/theme/base.css` & `src/theme/print.css`) :
   • Définir dans `src/theme/base.css` les règles `.cami-editor-modal` et `.cami-editor-grid` couvrant les `6` gabarits responsive (`<= 480 px` smartphone étroit 1 col, `481–640 px` smartphone large 1 col compacte, `641–900 px` tablette portrait 2 cols, `901–1199 px` tablette paysage / petit laptop 2 cols élargies, `1200–1599 px` desktop 2 cols + panneau latéral, `>= 1600 px` grand écran centré avec largeur max confortable), respectant `--cami-scale-ui` et zéro `scale()`.
   • Dans `src/theme/print.css`, masquer les contrôles d'édition et boutons d'accordéon à l'impression.

TESTS UNITAIRES & 3 CATÉGORIES DE TESTS NÉGATIFS (`src/__tests__/elementEditorModal.test.ts`)
▸ 1. Création et édition complète : vérifier tous les champs du bloc essentiel (`Titre`, `Description`, `Statut`, `Priorité`, `timeMode === 'zoned'` affichant `startTz`/`endTz`), les sections repliables (`Rappels`, `WBS`, `Liens 3 états`, `customFields` `url`/`email`/`phone`/`address`, `Notes`), `Ctrl+S` qui déclenche `onSave` avec le brouillon exact, et l'absence totale dans le DOM des blocs `priorites`/`durees`/`categories`/`recurrences` lorsqu'ils ne sont pas dans `enabledModules` (Zéro Trace).
▸ 2. **3 catégories de tests négatifs obligatoires** :
   - (1) **Annulation / Rollback** : modifier Titre, Description, Statut, fermer sans enregistrer (ou annuler) ➔ `onSave` n'est PAS appelé et le brouillon original passé en entrée reste intact ;
   - (2) **Saisies invalides** : soumission avec Titre vide (`"   "`) ou `endLocal < startLocal` ou rappel négatif ➔ erreur inline claire, `onSave` bloqué ;
   - (3) **Cycle ouvrir ➔ fermer ➔ rouvrir + nettoyage** : vérifier qu'après `close()`, `0` nœud modal et `0` écouteur `keydown` (`Ctrl+S`) ne subsistent, que les callbacks de démontage `onMountBriqueSection` ont bien été invoqués, et que `readOnly: true` ne rend aucun bouton Enregistrer ni `<input>`.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ **Strict DAG `ui-kit`** : zéro import vers `compute`, `data-engine`, `kernel`, `renderer`, `views`, `briques`.
▸ Zéro `innerHTML`, zéro `window.alert`/`confirm`, `0` ligne multi-instructions, `< 22 Ko` par fichier.
▸ Encadrer toutes les commandes par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG / CSS orpheline / i18n / compaction).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/elementEditorModal.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la modale d'édition `6` gabarits (`elementEditorModal.ts` + `elementEditorSections.ts`), les vérifications Zéro Trace et tests négatifs, puis fournir un message de commit GitHub prêt à copier (`feat(ui-kit): ...`).
````

---

## Prompt 8 : Sous-tranche 4.1b.7 — Panneau **`Affichage & Filtres`** (`G.4` / `I.13`) & Reclassement Personnel Catégories de Carnets (`src/ui-kit/`)

````
Prompt 8 : Sous-tranche 4.1b.7 — Panneau **`Affichage & Filtres`** (`G.4` / `I.13`) & Reclassement Personnel Catégories de Carnets (`src/ui-kit/`)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/ui-kit/ + src/theme/ + src/i18n/ (STRICT : zéro import compute/kernel depuis ui-kit)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter le panneau unifié **`Affichage & Filtres`** (`src/ui-kit/viewFiltersAndZoomPanel.ts`, `G.4` + `I.13`) — popover accessible desktop (`aria-expanded`, `aria-controls`, `Escape`, retour du focus au déclencheur) et `bottom-sheet` mobile (`<= 640 px`) incluant **dès l'ouverture** le bloc `createZoomControlPanel` (`--cami-scale-data` / `--cami-scale-ui`, pincement), les filtres Statuts/Priorités/Catégories/Dates, la recherche `3` voies (simple, booléenne, Regex avec `.cami-callout-explain` sur syntaxe/regex invalide via validateur injecté), les tris, le bouton d'épinglage raccourci en Modale 1 — ainsi que le helper pur de gestion/reclassement personnel des Catégories de Carnets (`A1`/`B1`, `user_profile.categoryOverrides`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§6.3 panneau `Affichage & Filtres` `G.4`, §7 zoom `I.13`).
▸ Lire `/src/ui-kit/zoomPanelAndPinch.ts` (`createZoomControlPanel`), `/src/ui-kit/modalStack.ts`, `/src/theme/themeController.ts` (`ZoomPrefs`) et `/src/contracts/extensibility.ts` (`UserProfile`).

FICHIERS CIBLÉS (1 nouveau module UI-Kit + styles/i18n + 1 fichier test)
1. CRÉER `src/ui-kit/viewFiltersAndZoomPanel.ts` (cible <= 390 lignes, `< 22 Ko`, `0` ligne multi-instructions — scinder le helper `carnetCategoriesManager.ts` dans `src/ui-kit/` si le cumul dépasse `390` l.)
2. MODIFIER `src/theme/base.css`, `src/theme/print.css` et `src/i18n/fr.json` (styles `.cami-filters-panel`, `.cami-filters-sheet` `@media (max-width: 640px)`, `.cami-filters-badge`, masquage `@media print`, clés `filters.*`)
3. CRÉER `src/__tests__/viewFiltersAndZoomPanel.test.ts` (enregistré dans `package.json` `test:ui` / `test`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. Contrat d'état `ViewFiltersState` (`src/ui-kit/viewFiltersAndZoomPanel.ts`) :
   • `searchQuery: string` ;
   • `searchMode: 'simple' | 'boolean' | 'regex'` ;
   • `statusFilter: readonly SystemStatusCode[]` ;
   • `priorityFilter: readonly (PriorityCode | 'none')[]` ;
   • `categoryFilter: readonly string[]` ;
   • `dateRange: { readonly fromIso: string | null; readonly toIso: string | null }` ;
   • `sortBy: 'rank' | 'due' | 'start' | 'priority' | 'title' | 'updated'` ;
   • `sortDir: 'asc' | 'desc'` ;
   • `showCompleted: boolean` ; `showArchivable: boolean` ; `showRecurrences: boolean`.
   • Export du prédicat pur `countActiveViewFilters(state: ViewFiltersState): number` (ne compte jamais `includeTrashed`, dissocié selon `G.3`).

▸ 2. Contrôleur `createViewFiltersAndZoomPanel(options)` :
   • Bouton déclencheur avec `aria-haspopup="dialog"`, `aria-expanded="false|true"`, `aria-controls`, compteur discret des filtres actifs.
   • **Desktop (`> 640 px`) :** popover ancré ; **Mobile (`<= 640 px`, détecté via `isSmallScreen` ou `matchMedia('(max-width: 640px)')`) :** `bottom-sheet` (`data-layout="bottom-sheet"`).
   • **Zoom immédiatement visible (`G.4` + `I.13`) :** intègre directement `createZoomControlPanel` dans une section ouverte par défaut dès l'ouverture du panneau (aucun clic supplémentaire pour régler `--cami-scale-data`, `--cami-scale-ui` ou le pincement). Toute modification de zoom notifie `onZoomChange(nextPrefs)` immédiatement afin que le contrôleur parent maintienne `getActiveZoomPrefs()` synchronisé.
   • **Recherche `3` voies (`I.3`) :** champ de recherche + sélecteur de mode (`Simple`, `Booléen`, `Regex`). Callback injecté `validateSearchQuery?: (query: string, mode: SearchMode) => { readonly ok: boolean; readonly errorMessage?: string }` (zéro import `src/compute/` dans `src/ui-kit/`). Si invalide, affiche une note calme `.cami-callout-explain` et n'émet pas de requête cassée.
   • **Filtres & Tris :** cases/puces Statuts (`7` actifs/terminés hors Corbeille), Priorités (affiché uniquement si `'priorites'` dans `enabledModules` — Zéro Trace), Catégories (affiché uniquement si `'categories'`/`'categories:*'` actif — Zéro Trace), plage de dates `Du / Au` (validation `fromIso <= toIso`), tri + sens, bouton *Réinitialiser les filtres*, et case/bouton optionnel *Épingler un raccourci* (`onTogglePinnedShortcut`).
   • **Accessibilité & `ModalStack` :** fermeture sur `Escape` ou bouton `×`, retour systématique du focus sur le bouton déclencheur à la fermeture, démontage complet `unmount()` (`0` écouteur résiduel).

▸ 3. Reclassement personnel des Catégories de Carnets (`A1`/`B1`) :
   • Fonctions pures exportées (dans le même fichier ou dans `src/ui-kit/carnetCategoriesManager.ts` si > 390 l.) :
     - `resolveCarnetCategoryForUser(carnetId, defaultCategoryId, userProfile)` : retourne `userProfile.categoryOverrides?.[carnetId] ?? defaultCategoryId ?? null` ;
     - `buildUserCategoryOverridePatch(currentOverrides, carnetId, nextCategoryId)` : met à jour uniquement l'entrée du Carnet pour l'utilisateur courant sans jamais muter le `space` partagé (et retourne une nouvelle map immuable) ;
     - `normalizeCategoryName(raw, existingNames)` : trim, limite `60` car., refus chaîne vide ou doublon insensible à la casse.

TESTS UNITAIRES & 3 CATÉGORIES DE TESTS NÉGATIFS (`src/__tests__/viewFiltersAndZoomPanel.test.ts`)
▸ 1. Ouverture desktop (popover) et mobile (`<= 640 px`, `bottom-sheet`), présence immédiate du bloc `createZoomControlPanel` dès l'ouverture, modification des filtres/tris, retour du focus sur le bouton déclencheur sur `Escape` et `×`, et Zéro Trace (aucun filtre Priorités/Catégories si modules absents).
▸ 2. Vérifier `resolveCarnetCategoryForUser` et `buildUserCategoryOverridePatch` (`A1`/`B1` : reclassement local utilisateur sans muter la catégorie d'origine).
▸ 3. **3 catégories de tests négatifs obligatoires** :
   - (1) **Annulation / Réinitialisation** : activer 3 filtres puis cliquer *Réinitialiser* ➔ `countActiveViewFilters === 0` et l'état revient aux valeurs par défaut ;
   - (2) **Saisies invalides / doublons** : Regex invalide (`"[abc"`) ➔ `.cami-callout-explain` visible et `onChange` bloqué ; plage de dates inversée (`fromIso > toIso`) rejetée ; nom de catégorie vide ou doublon rejeté ;
   - (3) **Cycle ouvrir ➔ fermer ➔ rouvrir + `unmount()`** : vérifier que `aria-expanded` bascule proprement, que le focus revient au déclencheur, et qu'après `unmount()` aucun écouteur `keydown` (`Escape`) ni nœud DOM ne subsiste.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ Strict DAG `ui-kit` : zéro import vers `compute`, `kernel`, `data-engine`, `renderer`, `views`, `briques`.
▸ Zéro `innerHTML`, zéro couleur en dur hors `src/theme/`, `0` ligne multi-instructions, `< 22 Ko` par fichier.
▸ Encadrer toutes les commandes par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG / CSS / i18n / compaction).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/viewFiltersAndZoomPanel.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer le panneau `Affichage & Filtres` (`G.4`), le reclassement personnel des catégories de Carnets et les tests exécutés, puis fournir un message de commit GitHub prêt à copier (`feat(ui-kit): ...`).
````

---

## Prompt 9 : Sous-tranche 4.1b.8 — Vue Liste Autonome `ViewPlugin` WBS, `5` États Vides `G.3` & Corbeille (`src/views/list/`)

````
Prompt 9 : Sous-tranche 4.1b.8 — Vue Liste Autonome `ViewPlugin` WBS, `5` États Vides `G.3` & Corbeille (`src/views/list/`)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/views/list/ (sous-dossier DÉDIÉ obligatoire pour l'isolation horizontale DAG des vues !) + src/theme/ + src/i18n/
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter la Vue Liste autonome **`ViewPlugin`** du Carnet `#1` dans **`src/views/list/index.ts`** et son helper pur **`src/views/list/listViewWbsHelpers.ts`** : arborescence WBS pliable/dépliable préservant `expandedIds` sans casser `selectedIds`, réordonnancement glisser-déposer sans poignée visible (`rank_key`) + équivalent clavier (`Alt+ArrowUp`/`Alt+ArrowDown`), affichage des `5` champs visibles `#1` (+ champs dates libres si configurés), création rapide clavier + bouton micro (affiché uniquement si disponible, créant au statut `'nouveau'`), intégration `ActionBar` & édition en lot, **`5` états vides distincts `G.3`**, vue Corbeille `.trash-icon-svg`, cadrage `Option 8A` + `touch-action: pan-y` (`I.13`), mode `readOnly` sans aucun contrôle d'écriture, et démontage `unmount()` à `0 ms`.

POINT D'ARCHITECTURE CRITIQUE (GARDE-FOU DAG)
▸ `src/__tests__/architectureGuard.test.ts` (l. 106–111 & 197–203) isole les vues par le **premier segment de chemin** sous `src/views/`.
▸ Placer `listView.ts` et `listViewWbsHelpers.ts` directement à la racine `src/views/` déclencherait une violation horizontale `listView ➔ listViewWbsHelpers` !
▸ Il faut donc impérativement les créer dans **`src/views/list/index.ts`** et **`src/views/list/listViewWbsHelpers.ts`** (même groupe `'list'`, zéro import vers toute autre vue ou brique).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§3.2 sans poignée visible, §6.2 les `5` états vides `G.3`, §7 cadrage `Option 8A` & `touch-action: pan-y`).
▸ Lire `/src/contracts/plugins.ts` (`ViewPlugin`, `ViewMountContext`), `/src/contracts/store.ts` (`CanonicalRecord`), `/src/compute/rankKey.ts`, `/src/theme/icons.ts` (`createTrashIconSvg`, `createRecurrenceIconSvg`) et `/src/ui-kit/badge.ts`.

FICHIERS CIBLÉS (2 fichiers dans `src/views/list/` + styles/i18n + 1 fichier test)
1. CRÉER `src/views/list/listViewWbsHelpers.ts` (arbre WBS, garde anti-cycle `parentId`, calcul `rank_key` voisin, résolution des `5` états vides `G.3` — cible <= 280 lignes, `0` ligne multi-instructions)
2. CRÉER `src/views/list/index.ts` (`listViewPlugin: ViewPlugin<HTMLElement>` + export default — cible <= 390 lignes, `< 22 Ko`, `0` ligne multi-instructions)
3. MODIFIER `src/theme/base.css`, `src/theme/print.css` et `src/i18n/fr.json` (classes `.cami-list-*`, `touch-action: pan-y`, indentation WBS, cartes mobiles `Option 8A`, masquage actions `@media print`, clés `listView.*`)
4. CRÉER `src/__tests__/listView.test.ts` (enregistré dans `package.json` `test:ui` / `test`)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. `src/views/list/listViewWbsHelpers.ts` (pur, sans DOM) :
   • `buildVisibleWbsRows(records: readonly CanonicalRecord[], expandedIds: ReadonlySet<string>): WbsVisibleRow[]` :
     - Construit une arborescence déterministe triée par `rankKey`, profondeur `depth` bornée contre tout cycle corrompu (`visited` set — si un cycle existe en base, casse le cycle à la racine sans jamais boucler ni perdre l'élément).
     - Calcule `childCount`, `hasChildren`, `isExpanded`, `isOrphanParent` (parent absent de la page).
     - Masque les descendants d'un parent replié tout en exposant la liste complète afin que `selectedIds` ne soit pas effacé par un repli.
   • `computeReorderRankKey(siblings: readonly CanonicalRecord[], movingId: string, targetIndex: number): string | null` : utilise `src/compute/rankKey.ts` (`generateRankKeyBetween`) pour produire la nouvelle clé sans renuméroter toute la liste.
   • `resolveListEmptyStateKind(params: { totalInCarnet: number; visibleCount: number; includeTrashed: boolean; hasActiveFilters: boolean; hiddenByDefaultsCount: number; readOnly: boolean }): ListEmptyStateKind | null` :
     - Retourne les **`5` états vides strictement distincts `G.3`** :
       1. `'trash_empty'` (`includeTrashed === true` et `visibleCount === 0`) — **jamais confondu avec `filtered_empty`** ;
       2. `'filtered_empty'` (`hasActiveFilters === true` et `visibleCount === 0`) ;
       3. `'hidden_by_defaults'` (`totalInCarnet > 0` et `hiddenByDefaultsCount > 0` et `visibleCount === 0`) ;
       4. `'readonly_empty'` (`readOnly === true` et `visibleCount === 0`) ;
       5. `'carnet_empty'` (Carnet réellement vide en écriture).

▸ 2. `src/views/list/index.ts` (`ViewPlugin<HTMLElement>`) :
   • `viewId: 'list'`, `labelKey: 'view.list'`, `requiredCapability: 'view:list'`.
   • **Rendu des lignes (`5` champs visibles `#1`) :**
     - Case de sélection (ou masquée si `readOnly`), chevron WBS pliable/dépliable (`aria-expanded`, uniquement si `hasChildren`), Titre (cliquable pour ouvrir la modale d'édition), Badge Statut (`createStatusBadge` + `customLabel`), Badge Priorité (`createPriorityBadge` uniquement si `priorites` actif et `priorityCode !== null`), Date d'échéance (`dueLocal`), Pastilles Catégories (uniquement si `categories`/`categories:*` actif), Icône récurrence/exception (`#cami-ico-recurrence` / `#cami-ico-recurrence-exception` via `src/theme/icons.ts` si récurrent) et champs dates libres utilisateur si présents dans `visibleFieldIds`.
   • **Réordonnancement sans poignée visible + clavier :**
     - Attribut `draggable="true"` directement sur la ligne (uniquement si `!readOnly && !includeTrashed`, **aucune poignée de déplacement visible**).
     - Équivalent clavier accessible : `Alt+ArrowUp` / `Alt+ArrowDown` sur la ligne émet `onReorderRecord(recordId, nextRankKey)`.
   • **Création rapide clavier / voix :**
     - Barre de création rapide en tête (masquée si `readOnly || includeTrashed`) : `<input>` + bouton *Ajouter* (`statusCode: 'active'`) + bouton micro affiché **uniquement** si `supportsVoiceInput === true` (`statusCode: 'nouveau'`, jamais de faux bouton cassé si indisponible).
   • **Vue Corbeille (`includeTrashed === true`) :**
     - Affiche l'icône SVG `.trash-icon-svg` (`createTrashIconSvg`, zéro `🗑️`), actions *Restaurer* et *Supprimer définitivement* (masquées en `readOnly`), et aucun champ de création rapide.
   • **Cadrage & Tactile (`Option 8A` + `I.13`) :**
     - Conteneur racine `.cami-list-view.cami-data-viewport` doté de `touch-action: pan-y` en CSS et régi par `--cami-scale-data` (jamais `--cami-scale-ui`).
   • **Démontage `unmount()` à `0 ms` :** `AbortController.abort()`, nettoyage des références badges/boutons et `container.replaceChildren()`.

TESTS UNITAIRES & 3 CATÉGORIES DE TESTS NÉGATIFS (`src/__tests__/listView.test.ts`)
▸ 1. Rendu WBS multi-niveaux (plier/déplier un parent conserve `expandedIds` et ne perd pas `selectedIds`), réordonnancement clavier `Alt+ArrowDown` calculant un `rankKey` valide via `rankKey.ts`, création rapide clavier (`statusCode: 'active'`) vs micro (`statusCode: 'nouveau'`), et vérification de **chacun des `5` états vides `G.3`** (avec les boutons d'action attendus et aucun bouton de création en `readOnly`).
▸ 2. Vérifier le mode Corbeille (`.trash-icon-svg` présent, `0` emoji `🗑️`, boutons Restaurer / Purger, masquage création rapide) et Zéro Trace (aucun badge priorité/catégorie lorsque les briques correspondantes sont inactives).
▸ 3. **3 catégories de tests négatifs obligatoires** :
   - (1) Annulation / action ignorée : `Alt+ArrowUp` sur le 1er élément ou drag sur soi-même n'émet aucune commande `onReorderRecord` ;
   - (2) Données corrompues / invalides : cycle WBS (`A.parentId = B`, `B.parentId = A`) résolu sans boucle infinie et sans perte de lignes ; création rapide avec titre vide (`"   "`) ignorée ;
   - (3) Cycle `mount ➔ render ➔ unmount ➔ re-mount ➔ unmount` : `container.children.length === 0`, `0` écouteur résiduel, et `readOnly: true` ne rend aucun `<input>`, `draggable="true"` ni bouton d'écriture.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ Placer impérativement les 2 fichiers dans `src/views/list/` (`0` import croisé vers une autre vue ou une brique).
▸ Zéro `🗑️`, zéro `innerHTML`, zéro `scale()`, `0` ligne multi-instructions, `< 22 Ko` par fichier.
▸ Encadrer toutes les commandes par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG / isolation horizontale vues / CSS / i18n / compaction).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/listView.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la Vue Liste `src/views/list/` (WBS, `5` états vides `G.3`, Corbeille, clavier/drag), les tests exécutés et le message de commit GitHub prêt à copier (`feat(views): ...`).
````

---

## Prompt 10 : Sous-tranche 4.1b.9 — Scission Préventive Modale 3 (`modalsCarnetAndShared.ts ➔ modalCarnetConfigTabs.ts`), Statuts/Priorités Personnalisés, Brique A & `12` Briques `alwaysActive` (`src/ui-kit/`)

````
Prompt 10 : Sous-tranche 4.1b.9 — Scission Préventive Modale 3 (`modalsCarnetAndShared.ts ➔ modalCarnetConfigTabs.ts`), Statuts/Priorités Personnalisés, Brique A & `12` Briques `alwaysActive` (`src/ui-kit/`)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/ui-kit/ (+ abaissement cliquet dans src/__tests__/architectureCompactionGuard.ts)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Scinder préventivement `src/ui-kit/modalsCarnetAndShared.ts` (actuellement `493` l. / `33,5 Ko` en dette legacy Étape 3) en extrayant `src/ui-kit/modalCarnetConfigTabs.ts` afin de ramener **les deux fichiers** sous `< 400` lignes et `< 22 Ko` avec **`0` ligne multi-instructions** (puis retirer `src/ui-kit/modalsCarnetAndShared.ts` de `LEGACY_STAGE3_COMPACTION_CAPS` !), tout en livrant les fonctionnalités `4.1b.9` de la Modale 3 : statuts personnalisés (`facets.statuts`), priorités personnalisées (`facets.priorites`), masquage indépendant `Terminé`/`Archivable`, configuration Brique A (`planification-capacite`), rappels & champs libres du Carnet, alignement des **`12` briques socles obligatoires** (masquées hors `devMode`), harmonisation `'etats' ➔ 'etats_personnalises'` et vue par défaut canonique `'list'`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire intégralement `/src/ui-kit/modalsCarnetAndShared.ts`, `/src/__tests__/scopeModals.test.ts` et `/src/__tests__/architectureCompactionGuard.ts` (l. 30–60).
▸ Consulter `/src/compute/moduleKeyUtils.ts` (l. 10–65) pour les `12` identifiants exacts `ALWAYS_ACTIVE_BRIQUE_IDS` (NB : `src/ui-kit/` ne doit PAS importer `src/compute/`, recopier la table statique alignée des `12` descripteurs UI).

FICHIERS CIBLÉS (1 fichier scindé + 1 nouveau sous-module frère + 1 garde-fou abaissé + tests)
1. CRÉER `src/ui-kit/modalCarnetConfigTabs.ts` (cible <= 360 lignes, `< 20 Ko`, `0` ligne multi-instructions)
2. MODIFIER `src/ui-kit/modalsCarnetAndShared.ts` (ramener à <= 340 lignes, `< 20 Ko`, `0` ligne multi-instructions, `0` ligne > `180` car.)
3. MODIFIER `src/i18n/fr.json` & `src/theme/base.css` (uniquement les clés/classes utilisées par les nouveaux panneaux de configuration Modale 3)
4. MODIFIER `src/__tests__/architectureCompactionGuard.ts` (retirer l'entrée legacy `'src/ui-kit/modalsCarnetAndShared.ts'` de `LEGACY_STAGE3_COMPACTION_CAPS` une fois ramenée à `0/0/<26 Ko`)
5. METTRE À JOUR `src/__tests__/scopeModals.test.ts`

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. Alignement canonique & dette Étape 3 corrigée :
   • Remplacer `MANDATORY_CORE_BRIQUES` (`10` anciens IDs) par les **`12` briques socles canoniques** exactes :
     `'wbs'`, `'statuts'`, `'filtres'`, `'medias'`, `'corbeille'`, `'archivage'`, `'annuaires'`, `'ics'`, `'deduplication'`, `'progress-feedback'`, `'tableur-impression-html'`, `'interactive-entities'`.
   • Garantir qu'elles restent **strictement absentes du DOM** lorsque `options.devMode !== true`, et affichées en lecture seule verrouillée quand `options.devMode === true`.
   • Harmoniser les identifiants de modules optionnels par défaut : `'priorites'`, `'categories'`, `'recurrences'`, `'durees'`, `'planification-capacite'`, `'etats_personnalises'` (jamais `'etats'`), `'finance'` (jamais `'finances'`), `'acteurs'`.
   • Harmoniser `defaultViewId` : option canonique `'list'` (accepter en lecture l'alias historique `'liste'` en le normalisant vers `'list'`).
   • Rendre `CarnetSettingsData.defaultPriority` nullable (`PriorityCode | null`) et inclure `'faible'` + `'none'` (`Non prioritaire`).

▸ 2. Nouvelles sections dans `src/ui-kit/modalCarnetConfigTabs.ts` :
   • **Statuts personnalisés (`customStatuses` ➔ `facets.statuts`) :** liste des `8` statuts système verrouillés (non supprimables, non renommables) + ajout/suppression de statuts personnalisés complémentaires (`{ id, label, toneId }`, rattachés à `statusCode = 'active'`, refus chaîne vide et doublon).
   • **Priorités personnalisées (`customPriorities` ➔ `facets.priorites`) :** visible uniquement si `'priorites'` est activé dans le brouillon ; liste des `5` priorités verrouillées + ajout/suppression de priorités personnalisées (`{ id, label, baseCode, toneId }`).
   • **Masquage par défaut indépendant :** `hideCompletedByDefault` ET `hideArchivableByDefault` chacun avec sa propre case à cocher indépendante.
   • **Configuration Brique A (`planification-capacite`) :** visible uniquement si `'planification-capacite'` est actif dans le brouillon : sélection des jours ouvrés (`Lun..Dim`), `maxItemsPerDay`, `maxMinutesPerDay`, interrupteur `autoReportOverdueToToday` et choix `auto_report_respecter_capacite_jour`.
   • **Configuration Rappels & Champs libres du Carnet :** délai de rappel par défaut + liste des champs libres (`FieldDefinition` avec les `19` types de `FieldType`, ajout/retrait validé).
   • Conserver intégralement toutes les exports et signatures publiques existantes de `modalsCarnetAndShared.ts` (`openCarnetSettingsModal`, `openSharedCatalogsModal`, `MANDATORY_CORE_BRIQUES`, etc.) pour ne casser aucun consommateur.

TESTS UNITAIRES & 3 CATÉGORIES DE TESTS NÉGATIFS (`src/__tests__/scopeModals.test.ts`)
▸ 1. Vérifier que `MANDATORY_CORE_BRIQUES.length === 12` avec les `12` IDs canoniques exacts, que hors `devMode` aucune brique obligatoire n'apparaît dans le DOM, et qu'en `devMode: true` les `12` apparaissent.
▸ 2. Vérifier la création/suppression de statuts personnalisés et priorités personnalisées, le masquage indépendant `Terminé`/`Archivable`, la configuration Brique A (`auto_report_respecter_capacite_jour`) et la sauvegarde complète via `onSave`.
▸ 3. **3 catégories de tests négatifs obligatoires** :
   - (1) **Annulation / Rollback** : modifier le nom, décocher `hideArchivableByDefault`, ajouter un statut personnalisé, puis cliquer Annuler ➔ `onSave` non appelé et données originales intactes ;
   - (2) **Saisies invalides / doublons** : statut personnalisé vide ou homonyme d'un statut système (`"Terminé"`) rejeté ; nom de Carnet vide rejeté ;
   - (3) **Cycle ouvrir ➔ fermer ➔ rouvrir + `readOnly: true`** : aucune ouverture possible en `readOnly: true`, et fermeture complète sans nœud résiduel.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ `modalsCarnetAndShared.ts` ET `modalCarnetConfigTabs.ts` doivent tous deux être aérés (`0` ligne multi-instructions, `0` ligne > `180` car., `< 22 Ko`).
▸ Retirer `'src/ui-kit/modalsCarnetAndShared.ts'` de `LEGACY_STAGE3_COMPACTION_CAPS` dans `architectureCompactionGuard.ts` pour verrouiller définitivement la propreté.
▸ Zéro import vers `compute`/`kernel`/`renderer` dans `src/ui-kit/`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG / compaction / alerte volumétrie sur `modalsCarnetAndShared.ts`).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/scopeModals.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la scission `modalsCarnetAndShared.ts ➔ modalCarnetConfigTabs.ts`, le retrait du plafond legacy et les tests exécutés, puis fournir un message de commit GitHub prêt à copier (`refactor(ui-kit): ...`).
````

---

## Prompt 11 : Sous-tranche 4.1b.10A — Scission Préventive `UniversalRenderer ➔ carnetViewHost.ts` & Allègement `workspaceViewBuilder.ts` (`src/renderer/`)

````
Prompt 11 : Sous-tranche 4.1b.10A — Scission Préventive `UniversalRenderer ➔ carnetViewHost.ts` & Allègement `workspaceViewBuilder.ts` (`src/renderer/`)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/renderer/ (STRICT : ZÉRO import de src/views/, src/briques/ ou src/templates/ — tout passe par registres paresseux !)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Scinder préventivement `src/renderer/universalRenderer.ts` (`590` l. / `37,9 Ko` en dette legacy Étape 3) en extrayant **`src/renderer/carnetViewHost.ts`** et en allégeant `src/renderer/workspaceViewBuilder.ts` (`493` l.) afin de ramener les `3` fichiers sous `< 400` lignes / `< 22 Ko` avec **`0` ligne multi-instructions** (et retirer leurs entrées de `LEGACY_STAGE3_COMPACTION_CAPS`), tout en intégrant les câblages `4.1b` : registre paresseux de briques (`registerBriquePlugin`), montage/démontage `0 ms` `ViewPlugin`/`BriquePlugin`, panneau **`Affichage & Filtres`** (`viewFiltersAndZoomPanel`), Modale d'édition **`6` gabarits** (`elementEditorModal`), modale `1ʳᵉ` ouverture Notice `#1` (`templateRegistry`), dissociation stricte `includeTrashed` hors `hasFilters` (`G.3`), et alias rétrocompatible `'liste' ➔ 'list'`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/src/renderer/universalRenderer.ts`, `/src/renderer/workspaceViewBuilder.ts`, `/src/renderer/templateRegistry.ts` et `/src/__tests__/architectureCompactionGuard.ts` (l. 36–60).
▸ Lire `/src/ui-kit/elementEditorModal.ts`, `/src/ui-kit/viewFiltersAndZoomPanel.ts`, `/src/compute/searchQueryMatcher.ts` (`parseSearchQuery`) et `/src/__tests__/universalRenderer.test.ts`.

FICHIERS CIBLÉS (1 nouveau fichier + 2 fichiers allégés + cliquet abaissé + 1 fichier test)
1. CRÉER `src/renderer/carnetViewHost.ts` (cible <= 380 lignes, `< 22 Ko`, `0` ligne multi-instructions)
2. MODIFIER `src/renderer/universalRenderer.ts` (ramener <= 380 lignes, `< 22 Ko`, `0` ligne multi-instructions, `0` ligne > `180` car.)
3. MODIFIER `src/renderer/workspaceViewBuilder.ts` (ramener <= 360 lignes, `< 20 Ko`, `0` ligne multi-instructions)
4. MODIFIER `src/__tests__/architectureCompactionGuard.ts` (retirer `'src/renderer/universalRenderer.ts'` et `'src/renderer/workspaceViewBuilder.ts'` de `LEGACY_STAGE3_COMPACTION_CAPS`)
5. METTRE À JOUR `src/__tests__/universalRenderer.test.ts`

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. Registre paresseux de Briques & Vues (`src/renderer/carnetViewHost.ts`) :
   • Exporter `BriquePluginLoader = () => Promise<BriquePlugin<HTMLElement>>`, `registerBriquePlugin(briqueId, loader)`, `clearRegisteredBriquePlugins()`, `normalizeViewId(rawViewId)` (`'liste' ➔ 'list'`, défaut `'list'`).
   • Encapsuler dans `carnetViewHost.ts` le cycle de vie complet du contenu d'un Carnet ouvert :
     - Résolution paresseuse (`await loader()`) du `ViewPlugin` actif et des `BriquePlugin` activées pour ce Carnet (en extrayant le `briqueId` canonique depuis les clés `Option M1` via `parseBriqueModuleKey`, zéro chargement des briques inactives = Zéro Trace).
     - Montage du panneau **`Affichage & Filtres`** (`createViewFiltersAndZoomPanel`) avec validateur `searchQueryMatcher.ts` injecté et synchronisation temps réel des `ZoomPrefs` (`onZoomChange` ➔ `applyZoomPrefs` + persistance `local_device_kv`).
     - Ouverture de la **Modale d'édition `6` gabarits** (`openElementEditorModal`) sur création ou édition d'un élément (en remplacement du titre rapide basique), en passant `onSave ➔ commandBus.dispatch('record.create' | 'record.update')` et le montage des sections de briques actives.
     - Déclenchement non bloquant de `openTemplateFirstOpenNoticeModal` à la `1ʳᵉ` ouverture d'un Carnet issu d'un template si non présent dans `userProfile.dismissedTemplateNotices`.
     - Démontage garanti `unmount()` à `0 ms` (`AbortController.abort()`, `plugin.unmount()`, destruction panneau filtres et modales ouvertes) lors de tout changement de Carnet, de Vue ou d'`unmount()` global.

▸ 2. Dissociation stricte `includeTrashed` hors `hasFilters` (`G.3`) :
   • Dans `universalRenderer.ts` et `workspaceViewBuilder.ts`, `hasFilters` reflète **exclusivement** `searchQuery.trim().length > 0 || countActiveViewFilters(filtersState) > 0` — **jamais `includeTrashed`**.
   • Lorsque `includeTrashed === true`, interroger `queryBus` avec `onlyTrashed: true` et transmettre `includeTrashed: true` à la vue afin que l'état vide Corbeille (`'trash_empty'`) soit strictement distinct de `'filtered_empty'`.
   • Vue par défaut : `'list'` (avec normalisation transparente `'liste' ➔ 'list'` pour les anciens espaces Stage 3).

▸ 3. Préservation totale de la rétrocompatibilité API :
   • `universalRenderer.ts` continue d'exporter exactement les mêmes symboles publics (`createUniversalRenderer`, `registerViewPlugin`, `clearRegisteredViewPlugins`, `UniversalRendererOptions`, `UniversalRendererState`, `UniversalRendererController`) + ré-exporte `registerBriquePlugin` / `clearRegisteredBriquePlugins`.
   • Tous les tests existants de `universalRenderer.test.ts` doivent continuer à passer.

TESTS UNITAIRES, COUTURE RÉELLE & 3 CATÉGORIES DE TESTS NÉGATIFS (`src/__tests__/universalRenderer.test.ts`)
▸ 1. Vérifier le montage d'un `ViewPlugin` enregistré sur `'list'` (y compris quand `space.payload.defaultViewId === 'liste'`), le chargement paresseux d'une `BriquePlugin` uniquement si active, l'ouverture de la modale `6` gabarits, l'affichage du panneau `Affichage & Filtres`, et la séparation `includeTrashed` vs `hasFilters` (`G.3`).
▸ 2. **3 catégories de tests négatifs obligatoires** :
   - (1) Annulation : ouvrir la modale `6` gabarits, modifier et annuler ➔ zéro commande dispatchée sur `CommandBus` ;
   - (2) Requêtes obsolètes / erreurs : basculer rapidement entre 2 Carnets ou 2 filtres (`latestQuerySeq` + `AbortSignal`) ➔ une réponse tardive ne réécrit jamais le DOM courant ; une regex invalide dans `Affichage & Filtres` ne déclenche pas de requête en erreur ;
   - (3) Cycle `mount ➔ switch carnet ➔ unmount ➔ re-mount ➔ unmount` : chaque `ViewPlugin.unmount()` et `BriquePlugin.unmount()` est appelé exactement `1` fois (`0` nœud résiduel, `0` écouteur fantôme).

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ **Strict DAG `renderer`** : ZÉRO import direct de `src/views/`, `src/briques/` ou `src/templates/`.
▸ Les 3 fichiers `universalRenderer.ts`, `carnetViewHost.ts` et `workspaceViewBuilder.ts` doivent tous respecter `<= 400` l., `< 22 Ko`, `0` ligne multi-instructions et `0` ligne > `180` car.
▸ Encadrer toutes les commandes par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG / compaction / alerte volumétrie sur les 3 fichiers).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/universalRenderer.test.ts`.
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la scission `universalRenderer.ts ➔ carnetViewHost.ts`, l'allègement `workspaceViewBuilder.ts`, le retrait des plafonds legacy et les résultats de tests, puis fournir un message de commit GitHub prêt à copier (`refactor(renderer): ...`).
````

---

## Prompt 12 : Sous-tranche 4.1b.10B — Câblage `src/appEntry.ts` (Chargement Paresseux `#1` + `ReminderScheduler`) & Scission/Alignement `shellModalsBridge.ts` (`G.4` Zoom)

````
Prompt 12 : Sous-tranche 4.1b.10B — Câblage `src/appEntry.ts` (Chargement Paresseux `#1` + `ReminderScheduler`) & Scission/Alignement `shellModalsBridge.ts` (`G.4` Zoom)

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/renderer/ + src/appEntry.ts (couche `entry` autorisée à importer paresseusement `views/`, `briques/`, `templates/` via `() => import(...)`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Finaliser le câblage complet du Carnet `#1` :
1. Scinder préventivement `src/renderer/shellModalsBridge.ts` (`541` l. / `32,8 Ko`, à `67` octets de son plafond legacy !) en extrayant **`src/renderer/shellCarnetSettingsMapper.ts`** afin de ramener les deux fichiers sous `< 380` l. / `< 22 Ko` avec `0` ligne multi-instructions (et retirer `shellModalsBridge.ts` de `LEGACY_STAGE3_COMPACTION_CAPS`), en branchant `createCarnetFromBlueprint()` pour `#1`, la persistance des nouveaux réglages Modale 3 (`facets.statuts`, `facets.priorites`, Brique A, champs libres) et la **préservation du zoom `Pincement / Affichage & Filtres ➔ Modale 2 Annuler` (`G.4`)**.
2. Mettre à jour `src/appEntry.ts` (tout en restant `< 320` l. et en abaissant/retirant son cap legacy si possible) pour enregistrer en **chargement paresseux `() => import(...)`** la vue `list`, les `5` briques `#1`, le template `01-carnet-echeances.json`, et brancher le `ReminderScheduler` sur `NotificationStack`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/src/renderer/shellModalsBridge.ts`, `/src/appEntry.ts`, `/src/kernel/reminderScheduler.ts`, `/src/theme/themeController.ts` (`getActiveZoomPrefs`) et `/src/__tests__/appShell.test.ts`.
▸ Lire `/src/__tests__/architectureCompactionGuard.ts` (l. 36–60).

FICHIERS CIBLÉS (1 nouveau sous-module + 2 fichiers câblés + cliquet abaissé + 1 fichier test)
1. CRÉER `src/renderer/shellCarnetSettingsMapper.ts` (normalisation `GlobalAppPreferences` / `LocalDeviceSettings` / `CarnetSettingsData`, mapping `facets.statuts`, `facets.priorites`, Brique A, `defaultViewId: 'list'` — cible <= 260 lignes, `0` ligne multi-instructions)
2. MODIFIER `src/renderer/shellModalsBridge.ts` (ramener <= 380 lignes, `< 22 Ko`, `0` ligne multi-instructions, `0` ligne > `180` car.)
3. MODIFIER `src/appEntry.ts` (enregistrement paresseux `() => import(...)` de `views/list/index.ts`, des `5` briques `#1`, de `templates/01-carnet-echeances.json`, démarrage/nettoyage `createReminderScheduler`, alignement du port de repli Node sur `onlyTrashed`/`excludeStatuses`/`get_record_by_recurrence_origin`)
4. MODIFIER `src/__tests__/architectureCompactionGuard.ts` (retirer `'src/renderer/shellModalsBridge.ts'` de `LEGACY_STAGE3_COMPACTION_CAPS` et abaisser/retirer `'src/appEntry.ts'` si propre à `0/0`)
5. METTRE À JOUR `src/__tests__/appShell.test.ts`

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. Préservation du zoom **`Pincement / Affichage & Filtres ➔ Modale 2 Annuler` (`G.4`)** dans `shellModalsBridge.ts` :
   • Avant d'ouvrir la Modale 2 (`openDeviceModal`), lire les réglages persistés (`readDeviceSettings()`) ET les **réconcilier avec l'état visuel actif** retourné par `getActiveZoomPrefs(doc)` (`src/theme/themeController.ts`) afin que le snapshot de rollback de la Modale 2 reflète le zoom déjà appliqué par un pincement tactile ou par `Affichage & Filtres`.
   • Ainsi, si l'utilisateur pince (`dataScalePct: 120`), ouvre la Modale 2, prévisualise `140 %` puis clique **Annuler**, le zoom revient proprement à **`120 %`** (et non à l'ancien `100 %` !).

▸ 2. Création Carnet `#1` via Blueprint & persistance Modale 3 (`shellModalsBridge.ts` + `shellCarnetSettingsMapper.ts`) :
   • `createQuickCarnet()` charge le blueprint `'01-carnet-echeances'` via `loadTemplateBlueprint()` (avec repli défensif sûr si aucun template enregistré en test isolé) et appelle `createCarnetFromBlueprint()` pour initialiser `space.templateId = '01-carnet-echeances'`, `defaultViewId: 'list'`, et les `5` briques `#1` (dont `categories:<uuidv7>` `Option M1`).
   • `spaceToCarnetSettings()` et la sauvegarde Modale 3 préservent et persistent les statuts personnalisés (`payload.customStatuses`), priorités personnalisées (`payload.customPriorities`), réglages Brique A (`payload.briqueConfigs['planification-capacite']`), rappels par défaut et `customFields`, sans jamais écraser d'autres clés de `payload` (Unknown-Field Pass-Through).

▸ 3. Enregistrements paresseux & `ReminderScheduler` dans `src/appEntry.ts` :
   • Enregistrer exclusivement via fonctions fléchées **`() => import(...)`** (aucun `import` statique de vues/briques/templates en tête de fichier, afin que Vite produise des chunks séparés et que le bundle initial reste léger) :
     - `registerViewPlugin('list', () => import('./views/list/index.ts').then((m) => m.default))` ;
     - `registerBriquePlugin('priorites', () => import('./briques/priorites/index.ts').then((m) => m.default))` ;
     - `registerBriquePlugin('durees', () => import('./briques/durees/index.ts').then((m) => m.default))` ;
     - `registerBriquePlugin('categories', () => import('./briques/categories/index.ts').then((m) => m.default))` ;
     - `registerBriquePlugin('recurrences', () => import('./briques/recurrences/index.ts').then((m) => m.default))` ;
     - `registerBriquePlugin('planification-capacite', () => import('./briques/planification-capacite/index.ts').then((m) => m.default))` ;
     - `registerTemplateLoader('01-carnet-echeances', () => import('./templates/01-carnet-echeances.json').then((m) => m.default as CarnetBlueprint))`.
   • Instancier `createReminderScheduler(...)` raccordé au `NotificationStack` et l'arrêter systématiquement dans `handle.unmount()` (`dispose()` sans timer orphelin).

TESTS UNITAIRES, COUTURE RÉELLE & 3 CATÉGORIES DE TESTS NÉGATIFS (`src/__tests__/appShell.test.ts`)
▸ 1. Vérifier que `mountShell()` enregistre les loaders paresseux `#1`, crée un Carnet `#1` depuis le blueprint (`defaultViewId === 'list'`, `templateId === '01-carnet-echeances'`, `5` briques dont `categories:<uuidv7>`), démarre puis arrête proprement `ReminderScheduler` au `unmount()`.
▸ 2. **Test explicite `G.4` (Rollback Zoom)** : appliquer un zoom `125 %` (simulant pincement / `Affichage & Filtres`), ouvrir Modale 2, prévisualiser `150 %`, cliquer **Annuler** ➔ vérifier que `--cami-scale-data` / `getActiveZoomPrefs().dataScalePct` revient exactement à `125 %` (ni `150 %` ni `100 %`).
▸ 3. **3 catégories de tests négatifs obligatoires** :
   - (1) Annulation Modale 2 (zoom + thème) et annulation Modale 3 ➔ rollback complet sans écriture ;
   - (2) Création rapide Carnet avec nom vide rejetée proprement sans créer d'espace fantôme ;
   - (3) Cycle complet `mountShell ➔ créer Carnet #1 ➔ unmount ➔ re-mount ➔ unmount` sans timer actif (`ReminderScheduler`) ni nœud DOM résiduel.

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ `shellModalsBridge.ts` et `shellCarnetSettingsMapper.ts` : `<= 380` l., `< 22 Ko`, `0` ligne multi-instructions, `0` ligne > `180` car.
▸ Aucun `import` statique de `views/`, `briques/` ou `templates/` dans `appEntry.ts` (uniquement `() => import(...)`).
▸ Encadrer toutes les commandes par `timeout -k 3 <N>s`.

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 45s npm run test:guard` (`0` violation DAG / compaction / alerte volumétrie).
  3. `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 src/__tests__/appShell.test.ts src/__tests__/universalRenderer.test.ts`.
  4. `timeout -k 3 60s npm run build` (vérifier que Vite génère bien des chunks séparés pour `list`, les `5` briques `#1` et le template `#1`, et que `dist/` passe `npm run test:guard`).
▸ Vérifier qu'`APP_VERSION` reste `v2.0.0.0`.

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer la scission `shellModalsBridge.ts`, le câblage paresseux `appEntry.ts`, la vérification `G.4` et les résultats du build, puis fournir un message de commit GitHub prêt à copier (`feat(app): ...`).
````

---

## Prompt 13 : Sous-tranche 4.1b.11 — Intégration Bout-en-Bout Carnet `#1` Sans Mock, Synchronisation `/ARCHITECTURE_MAP.md` & Recette Navigateur Réel Playwright

````
Prompt 13 : Sous-tranche 4.1b.11 — Intégration Bout-en-Bout Carnet `#1` Sans Mock, Synchronisation `/ARCHITECTURE_MAP.md` & Recette Navigateur Réel Playwright

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/__tests__/ + /ARCHITECTURE_MAP.md + Recette Navigateur Réel (Playwright Chromium sur dist/ / localhost:3000)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Verrouiller l'intégralité de la sous-tranche `4.1b` par :
1. Une suite d'intégration bout-en-bout **sans aucun mock de stockage ni de noyau** (`src/__tests__/carnet1CoreFlow.test.ts`, adossée à `NodeSqliteTestDriver` + `CommandBus` + `QueryBus` + `UniversalRenderer` + Vue Liste + `5` Briques `#1` + Template `#1`) ;
2. La mise à jour rigoureuse de `/ARCHITECTURE_MAP.md` (en respectant strictement le plafond `35` à `180` lignes) ;
3. Une **recette réelle en navigateur Chromium (Playwright)** couvrant **desktop (`1280×800`) + mobile (`390×844`)**, avec **`0` erreur console**, avant de livrer la série à l'Audit `Prompt 14 [Neon]`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (§6 invariants tests & harnais) et `/skills/system_skills/computer_use/SKILL.md` (pour la recette Playwright `playwright-cli`).
▸ Consulter `/package.json` (scripts `test`, `test:ui`) et `/src/__tests__/helpers/nodeSqliteTestDriver.ts`.

FICHIERS CIBLÉS (1 nouvelle suite bout-en-bout + 2 mises à jour ciblées)
1. CRÉER `src/__tests__/carnet1CoreFlow.test.ts` (cible <= 650 lignes, strictly `< 1 500` l.)
2. MODIFIER `package.json` (via `replace_file_content` uniquement : ajouter `src/__tests__/carnet1CoreFlow.test.ts` aux scripts `test:ui` et `test`)
3. MODIFIER `/ARCHITECTURE_MAP.md` (référencer tous les nouveaux modules `4.1b` dans leurs compartiments exacts en conservant impérativement entre `35` et `180` lignes !)

SPÉCIFICATIONS DÉTAILLÉES
▸ 1. Parcours complets à couvrir dans `src/__tests__/carnet1CoreFlow.test.ts` (couture réelle `100 %` sans mock de DB/CommandBus) :
   • **Scénario A — Naissance Carnet `#1` & Notice `1ʳᵉ` ouverture :** créer un Carnet depuis `01-carnet-echeances.json` via `createCarnetFromBlueprint()`, vérifier `templateId`, `defaultViewId === 'list'`, `categories:<uuidv7>` (`Option M1`), ouverture de la modale Notice `1ʳᵉ` ouverture, puis masquage persistant via `dismissedTemplateNotices`.
   • **Scénario B — CRUD Modale `6` Gabarits & WBS :** créer un élément parent (avec `Description`, `Priorité: 'faible'`, `Durée prévue: 45`, `Catégorie`, `Rappel`) et `2` sous-éléments via la modale `6` gabarits ; vérifier la persistance SQLite (`records_v2`, `facets.core.description`, `priority_code = 'faible'`), le repli/dépli WBS conservant `selectedIds`, et la propagation parent ➔ enfants + `Undo` atomique.
   • **Scénario C — Récurrences `O(1)` & Brique A Report Auto :** compléter un élément récurrent (`record.complete_recurrence`) ➔ vérifier la création de la 2ᵉ occurrence et l'icône `#cami-ico-recurrence` ; exécuter le report automatique des échus Brique A (`auto_report_respecter_capacite_jour: true`) en `1` `CommandBatch` ➔ vérifier le décalage ouvré puis le retour exact en `1` seul `Undo`.
   • **Scénario D — `Affichage & Filtres`, Recherche `3` voies & `5` États Vides `G.3` :** tester recherche simple, booléenne (`AND`/`NOT`) et Regex (valide + invalide `.cami-callout-explain`), puis déclencher et asserter chacun des **`5` états vides** (`carnet_empty`, `filtered_empty`, `hidden_by_defaults`, `trash_empty` avec `.trash-icon-svg`, `readonly_empty` sans contrôle d'écriture).
   • **Scénario E — Zoom & Rollback `G.4` + Démontage `0 ms` :** vérifier que `--cami-scale-data` et `--cami-scale-ui` restent strictement séparés, que le cycle `Pincement / Affichage & Filtres (125 %) ➔ Modale 2 prévisualisation (145 %) ➔ Annuler` revient exactement à `125 %`, que le pincement est ignoré quand un `<input>` a le focus (`I.13`), et que `unmount()` nettoie `100 %` du DOM et des timers (`0` fuite).

▸ 2. **Recette Navigateur Réel (Playwright Chromium)** :
   • Appliquer strictement les disjoncteurs anti-gel :
     1. Exécuter `timeout -k 3 15s playwright-cli close-all` AVANT de démarrer ;
     2. Vérifier l'app sur le serveur déjà géré sur `http://localhost:3000` (NE JAMAIS lancer `npm run dev` ni laisser de serveur vivant en arrière-plan) ;
     3. Tester **Desktop (`1280×800`)** : écran d'accueil `E.2` verbatim, création Carnet `#1`, ouverture Notice `1ʳᵉ` ouverture, ouverture Modale d'édition `6` gabarits, création d'un élément, ouverture popover `Affichage & Filtres` (vérifier présence immédiate du bloc zoom), bascule vue Corbeille (`.trash-icon-svg`, zéro `🗑️`), vérifier **`0` erreur console** et `0` exception non gérée ;
     4. Tester **Mobile (`390×844`)** : vérifier absence de débordement horizontal, ouverture du `bottom-sheet` `Affichage & Filtres`, modale d'édition responsive 1 colonne, et **`0` erreur console** ;
     5. Exécuter `timeout -k 3 15s playwright-cli close-all` APRÈS la recette.
   • En cas de défaut réel détecté pendant la recette navigateur, le corriger chirurgicalement (dans le respect strict du DAG et des plafonds) puis re-vérifier (`max 3` cycles correction-relance).

RÈGLES DE QUALITÉ, ANTI-COMPACTION & ANTI-GEL
▸ Encadrer TOUTE commande shell et Playwright par `timeout -k 3 <N>s`.
▸ `/ARCHITECTURE_MAP.md` doit impérativement rester entre `35` et `180` lignes.
▸ Ne pas toucher à `APP_VERSION` (`v2.0.0.0`).

CHECKLIST D'ACCEPTATION & VÉRIFICATIONS (FIN DE LOT COMPLET `4.1b`)
▸ Exécuter dans cet ordre exact :
  1. `timeout -k 3 40s npm run lint` (`0` erreur).
  2. `timeout -k 3 90s npm test` (suite intégrale + `architectureGuard.test.ts` : `100 %` vert).
  3. `timeout -k 3 20s npm run check-version` (`v2.0.0.0`).
  4. `timeout -k 3 60s npm run build` (`0` erreur) + `timeout -k 3 45s npm run test:guard` sur `dist/`.
  5. Recette Playwright Chromium desktop (`1280×800`) + mobile (`390×844`) (`0` erreur console, `playwright-cli close-all` avant/après).

FIN DE PROMPT
Afficher `Version : v2.0.0.0 (inchangée)`, résumer les résultats de `carnet1CoreFlow.test.ts`, de la suite complète `npm test`, du build `dist/` et de la recette navigateur réel desktop/mobile, puis fournir un message de commit GitHub prêt à copier (`test(carnet1): ...`).
````

---

## Prompt 14 : Audit complet, Sauvegarde de l'état des lieux & Assainissement de la sous-tranche `4.1b` [Neon]

````
Prompt 14 : Audit complet, Sauvegarde de l'état des lieux & Assainissement de la sous-tranche `4.1b` [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : Audit transverse de toute la série Sous-tranche 4.1b (Prompts 1 à 13)
VERSIONNAGE : Ne pas incrémenter APP_VERSION sauf demande explicite (conserver v2.0.0.0)

OBJECTIF
Nous venons de terminer la série Sous-tranche 4.1b (Prompts 1 à 13 : Carnet `#1` utilisable, manifeste JSON, notice HTML, `5` briques `#1`, Vue Liste autonome WBS, Modale `6` gabarits, panneau `Affichage & Filtres`, scissions préventives Modale 3 / `UniversalRenderer` / `ShellModalsBridge`, intégration bout-en-bout et recette navigateur). Réalise un audit complet, rigoureux et sans complaisance de toute son implémentation, sauvegarde l'état des lieux de façon réutilisable dans un futur chat vierge, soumets tes propositions de corrections et d'améliorations à mon arbitrage, attends mon accord explicite, puis implémente directement le code correctif et amélioratif validé (ou ajuste le prompt Option D si Option D est retenue).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Consulter `/Nouveaux_Prompts.md` (périmètre et checklists des Prompts 1 à 13) ainsi que les sections de spécifications/règles concernées (`/regles-evolutions/Plan_Etape_4_DAG_Et_Tranches.md §2.2`, `/regles-evolutions/REGLES_UI.md §5.3 & §6–§7`, `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md §3` et `/regles-evolutions/REGLES_CONCEPTION_DEV.md §2, §4 & §6`).
▸ Inspecter l'ensemble des fichiers créés ou modifiés durant la Sous-tranche 4.1b : `src/i18n/{fr.json,dataDictionary.ts}`, `src/theme/{tokens,base,print}.css`, `src/templates/01-carnet-echeances.json`, `public/docs/notices/01-carnet-echeances.html`, `src/kernel/entitlementGate.ts`, `src/briques/{priorites,durees,categories,recurrences,planification-capacite}/*`, `src/ui-kit/{fieldRegistry,badge,zoomPanelAndPinch,elementEditorModal,elementEditorSections,viewFiltersAndZoomPanel,modalsCarnetAndShared,modalCarnetConfigTabs}.ts`, `src/views/list/*`, `src/renderer/{templateRegistry,carnetViewHost,universalRenderer,workspaceViewBuilder,shellModalsBridge,shellCarnetSettingsMapper}.ts`, `src/appEntry.ts` et les suites de tests associées (`templateCarnet1`, `briquesPrioritesDurees`, `briquesCategoriesRecurrences`, `briquePlanificationCapacite`, `elementEditorModal`, `viewFiltersAndZoomPanel`, `listView`, `scopeModals`, `universalRenderer`, `appShell`, `carnet1CoreFlow`, `architectureCompactionGuard`).

DÉROULEMENT STRICT EN 5 ÉTAPES OBLIGATOIRES
1. AUDIT COMPLET (LECTURE SEULE DU CODE APPLICATIF)
   • Exécuter dans cet ordre exact (chaque commande encadrée par `timeout -k 3 <N>s`) :
     - `timeout -k 3 40s npm run lint`
     - `timeout -k 3 90s npm test`
     - `timeout -k 3 20s npm run check-version`
     - `timeout -k 3 60s npm run build`
     - `timeout -k 3 45s npm run test:guard`
   • Vérifier l'implémentation intégrale de la Sous-tranche 4.1b : bogues, coutures multi-modules (`templateRegistry ⇄ shellModalsBridge ⇄ carnetViewHost ⇄ listView ⇄ 5 briques ⇄ CommandBus`), contrats/DAG (zéro `.ts` dans `src/templates/`, zéro import croisé entre briques ou vues, zéro import `compute`/`kernel` depuis `src/ui-kit/`, zéro import statique de vues/briques/templates dans `renderer`/`appEntry`), sécurité (zéro XSS/`innerHTML`, zéro `eval()`, allowlist URL `http/https` et `noticeHtmlId`, zéro `window.alert`/`confirm`/`open`), CSS/i18n (zéro `.cami-*` orpheline, clés `t()` + `{{var}}`, zéro texte UI français en dur hors `t()`, `{ passive: false }` sur `touchmove`, zéro `🗑️`, zéro `scale()`, contrastes WCAG AA `Faible` sur `4` thèmes, séparation `--cami-scale-data`/`--cami-scale-ui`, accessibilité clavier/ARIA/retour focus), vocabulaire générique (*Carnet*, *élément/sous-élément*, *Calendriers*), tests négatifs (annulation/rollback dont zoom `G.4`, saisies invalides/doublons/bornage `B1` `365` j, cycles ouvrir/fermer/rouvrir + `unmount()` `0 ms`/`URL.revokeObjectURL`/`AbortSignal`), invariants applicables de `REGLES_CONCEPTION_DEV.md §2 & §6` (`A1–A4`, `B1`, `G1–G9`, `structuredClone`/Pass-Through, courses/`latestQuerySeq`, `Undo/Redo` atomique `CommandBatch`, `DST`, poids des chunks `dist/`, hors-ligne `dist/`/`sw.js`, `readOnly`/`vault_scope`/Zéro Trace, plafonds `<= 600` l. / `< 26 Ko` et retrait des plafonds legacy scindés).
   • Contrôle supplémentaire par exception (Règles & Décisions documentaires) : via les Tables des matières (`REGLES_EVOLUTIONS.md §1.1`) et les arbitrages `Point 4.0` applicables à `4.1b` (`C.3`, `C.5`, `D.4`, `E.2`, `F.1–F.4`, `G.1–G.4`, `I.1`, `I.4`, `I.5`, `I.13`, `Option M1`), vérifier qu'aucune règle normative ni décision documentaire actée n'a été omise ou contredite dans le code ; ne consigner dans l'audit et ne proposer en correction (`P0`/`P1`/`D`, après accord) que les seuls écarts détectés (ou 1 ligne de périmètre `✅ 0 écart` si tout est conforme).
   • Exécuter une recette en navigateur réel Chromium Playwright (`playwright-cli close-all` avant et après, `timeout -k 3` sur chaque étape) couvrant **desktop (`1280×800`) + mobile (`390×844`)** sur l'application servie (`http://localhost:3000`) : vérifier écran d'accueil `E.2`, création Carnet `#1`, Notice `1ʳᵉ` ouverture, Modale `6` gabarits, Vue Liste WBS, `Affichage & Filtres` (popover desktop + bottom-sheet mobile + bloc zoom visible d'emblée), Corbeille `.trash-icon-svg`, et **`0` erreur console**.
   • INTERDICTION de modifier un fichier applicatif (`src/`, `index.html`, `public/`, tests, config) durant l'audit.
2. SAUVEGARDE RÉUTILISABLE EN CHAT VIERGE & SYNTHÈSE
   • Sauvegarder l'état des lieux complet dans `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1b.md` (en-tête daté + statut `EN ATTENTE D'ARBITRAGE`, `## Table des matières` enrichie obligatoire pour `architectureGuard.test.ts`, résultats des contrôles + recette navigateur réel + bilan par prompt `1..13`, constats classés `P0.x`/`P1.x`/`P2.x`/`D.x` avec risque et piste corrective, protocole + bloc de message prêt à copier pour reprise en chat vierge).
   • Afficher dans la réponse un résumé clair et structuré de cet état des lieux, plus un message de commit GitHub prêt à copier pour sécuriser le fichier d'audit.
3. PROPOSITIONS DE CORRECTIONS ET D'AMÉLIORATIONS
   • Lister par priorité (`P0`, `P1`, `P2`, `D`) les corrections/améliorations envisagées, regroupées en options claires : Option A (complète), Option B (critique `P0` + tests majeurs), Option C (à la carte par IDs), Option D (différé en chat vierge). Signaler tout choix technique à arbitrer et indiquer brièvement si une délégation à `Helium` serait envisageable si l'Option D était choisie (sans détailler ni modifier le bloc Option D standard avant arbitrage).
4. ARBITRAGE ET VALIDATION (PORTE D'ARRÊT OBLIGATOIRE)
   • Soumettre ces propositions à ma décision et STOPPER ICI : attendre mon accord explicite sur le périmètre retenu avant toute modification de code.
5. IMPLÉMENTATION DIRECTE OU DÉLÉGATION `OPTION D` APRÈS VALIDATION
   • Si Option D est retenue après mon arbitrage : si tu penses que `Helium` est capable de mener à bien les corrections sans erreur ni mauvaise interprétation, ajuste le prompt de l'Option D dans le fichier d'audit avec tous les détails et précisions nécessaires et utiles (fichiers, lignes/symboles, modifications chirurgicales exactes, micro-passes `<= 5–6` fichiers en chat vierge si large, cas limites, tests, commandes bornées et escalade vers `Neon` après 1 blocage) puis donne le message de commit GitHub ; s'il vaut vraiment mieux appliquer les corrections toi-même, ne change rien au plan `Option D` standard (reprise `Neon`) et précise-le.
   • Sinon (Option A/B/C), implémenter directement le code correctif et amélioratif validé (en passes chirurgicales courtes si `> 3` fichiers avec suivi `/REPRISE_TRAVAIL.md` si multi-passes, DAG et plafonds `<= 600` l. respectés) + tests unitaires `P0`/`P1`.
   • Exécuter dans l'ordre : `npm run lint`, `npm test`, `npm run check-version`, `npm run build` et recette navigateur réel desktop + mobile si UI/câblage touché.
   • Passer `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1b.md` à `✅ APPLIQUÉ`, resynchroniser `/ARCHITECTURE_MAP.md` et `/REPRISE_TRAVAIL.md` (`INACTIF`), et livrer le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub (sans incrémenter `APP_VERSION` sauf demande explicite).
````
