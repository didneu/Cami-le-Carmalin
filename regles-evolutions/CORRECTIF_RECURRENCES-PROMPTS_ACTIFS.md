# Prompts d'Exécution Actifs — Correctif Récurrences Multi-Dates & Projection (Passé + À venir)

> **Périmètre :** Correction complète de l'affichage des occurrences virtuelles (ancrage multi-dates partagé + liste déroulante dynamique des champs date de l'élément/Carnet, projection depuis la date de l'élément couvrant passé + à venir + récurrences annuelles/futures, fiabilisation éditeur, finitions Vue Liste/barre d'outils) : `3` prompts de code/tests courts + `1` seul court `Prompt 4 (N+1)` unique `[Neon]` (`GABARITS_AUDITS.md §1–§2`).
> **Discipline :** `1` prompt = `1` nouveau chat vierge · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` (inchangée)** · Progression visible `▶ <Lot/Test> — <repère bref> (max <N>s)` · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt.
> **Note :** Fichier dédié `*-PROMPTS_ACTIFS.md` créé pour préserver intacte la suite `Tranche 4.2` en attente dans [`./PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md).

---

## Prompt 1 : Ancrage multi-dates partagé & projection récurrences (passé + à venir) [Neon]

````
Prompt 1 : Ancrage multi-dates partagé & projection récurrences (passé + à venir) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENTS : `src/contracts/` (0 o) ➔ `src/compute/` ➔ `src/renderer/` (projection pure)
VERSION : v2.0.0.0 (inchangée — ne pas incrémenter APP_VERSION)

OBJECTIF
Unifier la résolution de la date de base des récurrences (dates natives + champs date personnalisés) via une fonction pure partagée, et corriger la projection pour démarrer à la date de base de l'élément (occurrences passées + à venir) avec un horizon couvrant aussi les récurrences annuelles, futures et à intervalle long.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/contracts/workerQueries.ts` (l. 140–185), `src/compute/recurrenceMath.ts`, `src/compute/recurrenceEngine.ts`, `src/renderer/listRecurrenceProjection.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/contracts/workerQueries.ts` (`0` o runtime) :
  • Exporter `RecurrenceAnchorKey = 'due' | 'start' | 'end' | \`custom:${string}\`` et l'utiliser sur `RecurrenceRuleSpec.anchor` (`100 %` rétro-compatible avec `'due' | 'start'`).
  • Ajouter optionnellement sur `VirtualOccurrenceSlot` le décalage d'une date personnalisée ancrée (`anchorCustomFieldKey?: string`, `anchorCustomLocal?: string | null`).
▸ `src/compute/recurrenceMath.ts` :
  • Exporter la fonction pure partagée `resolveRecurrenceAnchorIso(record, anchor?)` : défaut unique `'due'` (`dueLocal ?? startLocal ?? endLocal`), `'start'` (`startLocal ?? dueLocal`), `'end'` (`endLocal ?? dueLocal ?? startLocal`), `'custom:<key>'` (lecture défensive dans `record.facets.custom[key]` / `record.facets[key]`).
  • Étendre `extractRecurrenceRule` pour parser défensivement `anchor` (`'due' | 'start' | 'end' | 'custom:<key>'`).
▸ `src/compute/recurrenceEngine.ts` :
  • S'appuyer exclusivement sur `resolveRecurrenceAnchorIso(record, rule.anchor)` dans `isSeriesEligible` (zéro divergence `'due'`/`'start'`).
  • Décaler proportionnellement (`deltaDays`) les dates natives ET, si l'ancre est `custom:<key>`, exposer la date personnalisée décalée sur le créneau.
  • Préserver le plafond anti-saturation `MAX_OCCURRENCES_PER_SERIES` (`400`) : si une série sans fin démarrée loin dans le passé dépasse `400` occurrences jusqu'à `windowEndIso`, conserver les occurrences les plus récentes et à venir (sans jamais couper avant aujourd'hui).
▸ `src/renderer/listRecurrenceProjection.ts` :
  • Utiliser `resolveRecurrenceAnchorIso(rec, rule.anchor)` partout (y compris `hasAnyEligibleSeries`).
  • Point de départ par série : **toujours `anchorIso`** (qu'elle soit passée, présente ou future) afin d'afficher les occurrences virtuelles **passées ET à venir** ; ne couper par `fromIso` que si l'utilisateur a posé un filtre `filters.dateRange.fromIso` explicite.
  • Borne de fin par série (hors `dateRange.toIso` explicite) :
    - si `endRule` borne la série (date, nombre, durée) : couvrir de `anchorIso` jusqu'à cette fin ;
    - sinon (sans fin) : `max(today + 12 mois, borne couvrant au moins 3 occurrences futures après max(today, anchorIso))`, pour que les séries `yearly`, à intervalle `>= 12` mois ou datées dans le futur projettent toujours leurs prochaines occurrences.
  • Conserver intact le masquage par défaut (`hideVirtuals = !filters.showRecurrences`) et reporter la date personnalisée décalée dans `virtualRecord.facets` si ancre `custom:<key>`.

TESTS & CAS E/S
▸ Étendre `src/__tests__/recurrenceEngine.test.ts` et `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` :
  • Élément daté il y a `4` mois (mensuel, sans fin) ➔ occurrences virtuelles passées + à venir projetées depuis `anchorIso`.
  • Élément annuel avec échéance `today + 1 j` ➔ au moins `3` occurrences virtuelles projetées.
  • Élément ancré sur `start`, sur `end` et sur `custom:date_controle` ➔ cohérence `100 %` moteur + projection.
  • Cas négatifs : règle sans aucune date (`0` occurrence, `0` crash), série quotidienne démarrée il y a `5` ans (plafonnée à `400` en conservant le futur), filtre `dateRange` explicite prioritaire.

VÉRIFICATIONS
▸ Avant chaque exécution, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=40000 src/__tests__/contractsZeroRuntime.test.ts src/__tests__/recurrenceEngine.test.ts src/__tests__/listCountersDoneRecurrencesFlow.test.ts`

ACCEPTATION
- Zéro divergence de date de base entre moteur et projection ; occurrences passées + à venir + annuelles futures projetées proprement.
- Tous les modules touchés restent `<= 26 Ko` (cible `<= 20 Ko`), `lint`, `test:guard` et tests ciblés `100 %` verts, `APP_VERSION` inchangée `v2.0.0.0`.
- `/regles-evolutions/ETAT_REPRISE.md` synchronisé.
````

---

## Prompt 2 : Sélecteur dynamique des dates dans la brique Récurrences & fiabilisation de l'éditeur [Helium]

````
Prompt 2 : Sélecteur dynamique des dates dans la brique Récurrences & fiabilisation de l'éditeur [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENTS : `src/i18n/` ➔ `src/ui-kit/` ➔ `src/briques/recurrences/` & `src/renderer/` (éditeur)
VERSION : v2.0.0.0 (inchangée — ne pas incrémenter APP_VERSION)

OBJECTIF
Remplacer le sélecteur d'ancrage figé par une liste déroulante dynamique des libellés de dates de l'élément/Carnet (avec la date la plus probable par défaut), empêcher tout effacement silencieux de dates ou sauvegarde de récurrence sans date, et synchroniser automatiquement jour du mois / jour de semaine sur la date choisie.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/briques/recurrences/index.ts`, `src/briques/recurrences/recurrenceHelpers.ts`, `src/i18n/recurrenceSummary.ts`, `src/i18n/fr.json` (grep `brique.recurrences`), `src/ui-kit/elementEditorSections.ts` (l. 230–345), `src/renderer/carnetEditorAndNotice.ts` (l. 105–240).

FICHIERS & SPÉCIFICATIONS
▸ Scission préventive obligatoire (`src/briques/recurrences/index.ts` pèse `25,2 Ko`, plafond dur `26 Ko`) :
  • Extraire la construction/mise à jour du sélecteur d'ancrage dynamique et helpers DOM associés dans `src/briques/recurrences/recurrenceAnchorUi.ts`, afin de ramener `src/briques/recurrences/index.ts` sous `20 Ko` (mettre à jour la table de `/ARCHITECTURE_MAP.md`).
▸ Liste déroulante dynamique des dates (`recurrenceAnchorUi.ts` + `recurrenceHelpers.ts` + `elementEditorSections.ts`) :
  • Collecter dynamiquement tous les champs date de l'élément et du Carnet : champs natifs avec libellés i18n (*Échéance*, *Date de début*, *Date de fin*) + champs personnalisés `type: 'date' | 'datetime'` du Carnet avec leur vrai libellé.
  • Afficher un repère de date renseignée à côté du libellé lorsqu'elle existe (ex. `Échéance (15/03/2026)`).
  • Sélection par défaut la plus probable : (1) si une seule date est renseignée sur l'élément ➔ celle-ci ; (2) sinon priorité du Carnet (`due`, puis `start`, puis premier champ date disponible).
  • Synchronisation live : tant que l'utilisateur n'a pas modifié manuellement `byMonthDay` ou `byWeekdays`, recaler ces valeurs sur la date de base saisie/choisie.
  • Validation : si la récurrence est activée alors que la date de base choisie est vide, afficher une erreur explicite dans la brique et empêcher d'enregistrer une récurrence « fantôme » sans date.
▸ `src/i18n/recurrenceSummary.ts` & `src/i18n/fr.json` :
  • S'appuyer sur `resolveRecurrenceAnchorIso` pour le résumé texte (zéro divergence avec le moteur).
  • Ajouter les clés i18n manquantes (ancrage *Date de fin*, erreur date de base requise, vocabulaire exclusif « élément / sous-élément »).
▸ `src/renderer/carnetEditorAndNotice.ts` :
  • Initialiser `createEmptyEditorDraft` avec `space.payload.defaultTimeMode` (repli `'floating'` si présent, sinon `'none'`).
  • Ne plus jamais effacer silencieusement `startLocal`/`endLocal` saisis : basculer automatiquement `effectiveTimeMode` vers `'date_only'` (ou `'floating'` si heure présente) dès que `startLocal || endLocal` est non vide, même sans récurrence.

TESTS & CAS E/S
▸ Étendre `src/__tests__/briquesCategoriesRecurrences.test.ts`, `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` et `src/__tests__/elementEditorModal.test.ts` :
  • Couture réelle modale éditeur ➔ brique Récurrences sans mock : saisie d'une date après ouverture ➔ `byMonthDay` / `byWeekdays` recalés ; liste déroulante contenant natifs + champ date personnalisé du Carnet ; présélection automatique de la seule date renseignée.
  • Création d'un élément avec `startLocal` seul (sans récurrence) ➔ `startLocal` conservé après sauvegarde.
  • Tests négatifs (`3` catégories) : activation récurrence sans date (erreur claire + blocage), modification puis annulation, cycle ouvrir/fermer + `unmount()`/`AbortSignal`.

VÉRIFICATIONS
▸ Avant chaque exécution, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=40000 src/__tests__/briquesCategoriesRecurrences.test.ts src/__tests__/recurrenceV2SummariesAndAnchor.test.ts src/__tests__/elementEditorModal.test.ts`

ACCEPTATION
- `src/briques/recurrences/index.ts` et `recurrenceAnchorUi.ts` chacun `<= 22 Ko`, zéro régression DAG/i18n.
- Aucune perte silencieuse de date ; aucune récurrence enregistrable sans date de base exploitable.
- `/ARCHITECTURE_MAP.md` (table) & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 3 : Finitions Vue Liste, barre d'outils & recette navigateur Chromium [Helium]

````
Prompt 3 : Finitions Vue Liste, barre d'outils & recette Chromium [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENTS : `src/ui-kit/` ➔ `src/renderer/` ➔ `src/views/list/` + Recette navigateur
VERSION : v2.0.0.0 (inchangée — ne pas incrémenter APP_VERSION)

OBJECTIF
Supprimer les derniers angles morts d'affichage des occurrences virtuelles en Vue Liste et barre d'outils (complétion, limite SQL 50, sous-éléments WBS repliés, menu débordement mobile) et valider le parcours complet bout-en-bout dans Chromium desktop et mobile.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/renderer/listCompletionHelpers.ts` (l. 220–310), `src/renderer/rendererWorkspaceCycleHelpers.ts` (l. 250–345 — déjà `22,08 Ko`, édition chirurgicale stricte), `src/ui-kit/headerOptionM1.ts` (l. 260–340), `src/views/list/listViewWbsHelpers.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/renderer/listCompletionHelpers.ts` :
  • Remplacer `(record.startLocal ?? record.dueLocal)` par `resolveRecurrenceAnchorIso(record, rule.anchor)` lors du passage à *Terminé* d'un élément récurrent.
▸ `src/renderer/rendererWorkspaceCycleHelpers.ts` :
  • Lorsque le module `recurrences` est actif et que `filters.showRecurrences === true` (ou pour calculer `hiddenRecurrencesCount` sans angle mort), relever la limite SQL avant projection (`Math.max(pageLimit, 500)`) afin qu'aucun élément récurrent au-delà du rang `50` ne soit ignoré.
▸ `src/ui-kit/headerOptionM1.ts` :
  • Dans `addPopoverBtn` du menu débordement `…`, transmettre l'état `pressed` (`aria-pressed` + classe `.cami-toolbar-action--active`) afin que l'état actif de `show_recurrences` soit visible sur mobile.
▸ `src/views/list/listViewWbsHelpers.ts` :
  • Garantir la cohérence entre le compteur d'occurrences masquées et les sous-éléments récurrents sous un parent WBS replié (ne pas annoncer des occurrences masquées inaccessibles, ou exposer proprement les occurrences virtuelles lorsque `showRecurrences === true` et le parent maître est visible).
  • Préserver strictement les comportements voulus : masquage par défaut à l'ouverture (`hideRecurrencesByDefault: true`), icône/résumé sur la fiche maître, et barre d'outils en icônes seules.

TESTS & RECETTE NAVIGATEUR
▸ Étendre `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` :
  • Couture réelle clic direct sur `[data-action-id="show_recurrences"]` : vérification `aria-pressed`, apparition des occurrences passées + à venir, puis remasquage au `2e` clic.
  • Cas récurrence annuelle future, élément avec `startLocal` seul, et état `pressed` dans le menu `…`.
▸ Batterie complète fin de lot (afficher `▶ ... (max <N>s)` avant chaque commande) :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 15s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 30s npm run test:guard`
▸ Recette Chromium (`timeout -k 2 10s playwright-cli close-all` avant et après, commandes bornées `timeout -k 3 25s`, `0` erreur console) sur `http://localhost:3000` (desktop `1280×800` + mobile `390×844`) :
  • Créer un élément mensuel daté dans le passé + un élément annuel futur ➔ vérifier masquage par défaut ➔ cliquer `[data-action-id="show_recurrences"]` ➔ vérifier l'apparition des occurrences passées + futures + annuelles ➔ recharger la page et confirmer la persistance.

ACCEPTATION
- Clic direct sur `[data-action-id="show_recurrences"]` fonctionnel sur desktop et dans `…` sur mobile (état actif visible).
- `lint`, `npm test`, `check-version`, `build` (`dist/assets/index-*.js < 500 kB`) et `test:guard` `100 %` verts ; recette Chromium desktop + mobile à `0` erreur console.
- `/regles-evolutions/ETAT_REPRISE.md` & `/ARCHITECTURE_MAP.md` (table) synchronisés.
````

---

## Prompt 4 (N+1) : Audit de clôture Correctif Récurrences Multi-Dates & Projection [Neon]

````
Prompt 4 (N+1) : Audit de clôture Correctif Récurrences Multi-Dates & Projection [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit transversal fin de tranche (Protocole en 6 étapes — lecture seule puis arbitrage)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Exécuter le protocole d'audit `Prompt N+1` unique en `6` étapes (`[voir /regles-evolutions/GABARITS_AUDITS.md §1]`) sur le chantier « Correctif Récurrences Multi-Dates & Projection (Passé + À venir) » livré par les Prompts `1` à `3`.

LECTURES PRÉALABLES
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md` et la section `§1` de `/regles-evolutions/GABARITS_AUDITS.md`.
▸ Fichiers modifiés par les Prompts `1` à `3` (lecture ciblée par fenêtre).

POINTS DE CONTRÔLE SPÉCIFIQUES
▸ Cohérence unique de `resolveRecurrenceAnchorIso` sur toute la chaîne (éditeur, résumé, moteur, projection, complétion) et rétrocompatibilité `100 %` des anciennes fiches (`anchor` absent, `'due'`, `'start'`).
▸ Zéro effacement silencieux de dates, plafond anti-saturation `400` sans sacrifice des occurrences à venir, respect strict des plafonds `<= 26 Ko` (`index.ts`, `recurrenceAnchorUi.ts`, `rendererWorkspaceCycleHelpers.ts`) et du DAG `6` compartiments.
▸ Respect des comportements validés (`hideRecurrencesByDefault: true`, icône seule barre d'outils, résumé sur la fiche maître) et vocabulaire exclusif « élément / sous-élément ».

PORTE D'ARRÊT OBLIGATOIRE
Respecter strictement la Porte d'arrêt Arbitrage (`Étape 4` de `GABARITS_AUDITS.md §1`) avant toute correction d'assainissement ou capitalisation documentaire (`Étape 6`).
````
