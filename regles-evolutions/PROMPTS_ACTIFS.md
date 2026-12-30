# Prompts d'Exécution Actifs — Récurrence ponctuelle par défaut, Case « Terminé » & Occurrences inactives

> **Périmètre :** Corriger 3 anomalies liées aux récurrences et à la clôture en Vue Liste :
> 1. **#3 — Mode « sans récurrence » par défaut** : tout élément daté doit rester ponctuel par défaut, avec une option explicite « Aucune (élément ponctuel) » et une désactivation persistante propre (`enabled: false` en SQLite).
> 2. **#4 — Case « Terminé » fiable** : cochage/décochage effectif (statut + affichage + masquage/réouverture) sur les éléments ponctuels comme sur les séries récurrentes (y compris l'occurrence 0 du maître) sans interception par le drag&drop.
> 3. **#5 — Zéro occurrence virtuelle sur éléments inactifs** : aucun élément `termine`, `archivable`, `supprime`, archivé ou en corbeille ne doit générer, afficher ni compter d'occurrences virtuelles.
>
> **Découpage :** `2` prompts de correctifs/tests courts (`[Helium]`) + `1` seul court `Prompt 3 (N+1)` unique d'audit de clôture (`[Neon]`).
> **Discipline :** `1` prompt = `1` nouveau chat vierge · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` (inchangée)** · Progression visible `▶ <Lot/Test> — <repère bref> (max <N>s)` · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt.

---

## Prompt 1 : Mode « sans récurrence » par défaut & exclusion moteur des éléments inactifs [Helium]

````
Prompt 1 : Mode « sans récurrence » par défaut & exclusion moteur des éléments inactifs [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/briques/recurrences/` + `src/compute/` + `src/i18n/`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Rendre tout élément ponctuel (sans récurrence) par défaut, ajouter l'option « Aucune (élément ponctuel) » dans la brique Récurrences (avec désactivation persistante propre sur une fiche déjà récurrente) et empêcher le moteur de récurrence de générer des occurrences pour les éléments terminés, archivables, archivés ou supprimés.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/i18n/fr.json` (l. 610–710), `src/briques/recurrences/recurrenceAnchorUi.ts`, `src/briques/recurrences/recurrenceHelpers.ts`, `src/briques/recurrences/index.ts`, `src/compute/recurrenceEngine.ts` (l. 60–120).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ `src/i18n/fr.json` :
  • Ajouter la clé `"brique.recurrences.freq_none": "Aucune (élément ponctuel)"` (réutiliser `brique.recurrences.summary_none` et `brique.recurrences.short_none` existantes).
▸ `src/briques/recurrences/recurrenceAnchorUi.ts` :
  • Ajouter l'option `'none'` (`brique.recurrences.freq_none`) en 1ʳᵉ position de `freqSel`.
  • Exposer le conteneur de la ligne `interval` (ou les blocs de paramètres dépendants) afin de masquer tous les réglages de récurrence quand la fréquence vaut `'none'`.
▸ `src/briques/recurrences/recurrenceHelpers.ts` :
  • Ajouter un helper pur `buildDisabledRecurrenceFacet(prevFacet?: unknown): JsonObject` retournant `{ ...(prevObj), enabled: false }` (indispensable car `mergeFacets` / `mergeFacetsPassThrough` conservent les clés absentes en SQLite).
  • Vérifier que `summarizeRecurrenceRule` retourne `brique.recurrences.summary_none` dès que `enabled === false`.
▸ `src/briques/recurrences/index.ts` *(veiller à rester <= 22 Ko)* :
  • À l'ouverture d'un élément sans récurrence active (`!draftEnabled`), sélectionner `ui.freqSel.value = 'none'` et masquer tous les sous-champs de récurrence (`interval`, `weekdaysRow`, `monthlyRow`, `bizRow`, `endRow`, `noAnchorEl`).
  • Corriger `syncDraftLive()` : si `!draftEnabled`, ne JAMAIS activer ni émettre de règle `weekly` lors d'un `subscribeDatesChange` ; si `committedEnabled === false`, ne rien émettre (ou émettre `value: null` si le brouillon avait été activé puis remis à `'none'`) ; si `committedEnabled === true`, émettre `value: buildDisabledRecurrenceFacet(stateFacets.recurrences)` pour persister `enabled: false`.
  • Sur `change` de `ui.freqSel` : si valeur === `'none'`, passer `draftEnabled = false`, effacer les erreurs, mettre à jour visibilité/résumé et appeler `syncDraftLive()` ; sinon passer `draftEnabled = true`, mettre à jour `draftRule.frequency`, visibilité et `syncDraftLive()`.
  • Sur clic `ui.saveBtn` : si `!draftEnabled && committedEnabled`, persister `{ enabled: false }` via `persistRecurrenceFacet` et repasser `committedEnabled = false`.
  • Corriger `detecterUsageDansDonnees` : ignorer tout enregistrement dont `facets.recurrences.enabled === false` ou `isRecurring === false`.
▸ `src/compute/recurrenceEngine.ts` :
  • Dans `isSeriesEligible` (l. 77–88), exclure explicitement `record.statusCode === 'termine' || record.statusCode === 'archivable'` en plus de `deletedAt`, `statusCode === 'supprime'`, `trashedAtMs` et `archivedAtMs`.

TESTS & CAS E/S
▸ `src/__tests__/recurrenceEngine.test.ts` : vérifier `0` occurrence générée pour une série `termine`, `archivable`, `supprime`, `archivedAtMs !== null`, `trashedAtMs !== null` et `enabled: false`.
▸ `src/__tests__/briquesCategoriesRecurrences.test.ts` et `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` :
  • Nouvel élément + saisie d'une date ➔ reste en mode `'none'`, `facets.recurrences` absent (aucune récurrence hebdomadaire silencieuse) ;
  • Sélection d'une fréquence (`weekly`) ➔ sous-champs visibles + facette active ; retour sur `'none'` avant sauvegarde ➔ facette retirée (`null`) ;
  • Élément déjà récurrent ➔ passage à `'none'` ➔ persiste `{ enabled: false }` et `detecterUsageDansDonnees` ne le compte plus.

VÉRIFICATIONS (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=40000 src/__tests__/recurrenceEngine.test.ts src/__tests__/recurrenceV2SummariesAndAnchor.test.ts src/__tests__/briquesCategoriesRecurrences.test.ts`

ACCEPTATION
- Tout élément créé/édité avec une date reste ponctuel par défaut ; l'option « Aucune (élément ponctuel) » existe et persiste la désactivation ; le moteur ne génère aucune occurrence sur les éléments inactifs.
- Tous les fichiers modifiés <= 22 Ko (zéro fichier > 26 Ko), `APP_VERSION` = `v2.0.0.0` inchangée, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 2 : Case « Terminé » fiable, zéro occurrence virtuelle inactive & Recette Chromium [Helium]

````
Prompt 2 : Case « Terminé » fiable, zéro occurrence virtuelle inactive & Recette Chromium [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge ; Neon optionnel si besoin de marge sur la recette Chromium)
COMPARTIMENT : `src/renderer/` (Projection & Complétion) + `src/views/list/` + Recette Chromium
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Rendre la case à cocher « Terminé » 100 % fonctionnelle en Vue Liste (éléments ponctuels ET séries récurrentes, cochage ET décochage), empêcher l'affichage et le comptage d'occurrences virtuelles pour tout élément inactif ou à récurrence désactivée (`enabled: false`), puis valider par batterie complète et recette navigateur réel Chromium.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/renderer/listRecurrenceProjection.ts`, `src/renderer/listCompletionHelpers.ts`, `src/views/list/listViewWbsHelpers.ts`, `src/views/list/listViewRowRenderer.ts` (l. 230–280 et 390–465).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ `src/renderer/listRecurrenceProjection.ts` :
  • Ajouter un prédicat pur `isSeriesActiveForProjection(rec: CanonicalRecord): boolean` retournant `false` si `rec.deletedAt !== null || rec.trashedAtMs !== null || rec.archivedAtMs !== null || rec.statusCode === 'termine' || rec.statusCode === 'archivable' || rec.statusCode === 'supprime'`.
  • Appliquer `isSeriesActiveForProjection(rec)` dans `hasCandidateSeries`, `hasAnyEligibleSeries` et la boucle principale : un élément inactif ne génère AUCUNE occurrence virtuelle et n'incrémente JAMAIS `hiddenRecurrencesCount` (tout en restant affiché lui-même si les filtres l'autorisent, ex. `showCompleted` ou `showArchivable`).
  • Corriger l'occurrence 0 matérialisée (cause du « clic Terminé sans effet » sur maître récurrent) :
    - Calculer `masterOriginKey = formatRecurrenceOriginKey(rec.id, anchorIso, 0)`.
    - Si `allMaterialized.has(masterOriginKey)` est `true` : NE PAS pousser la fiche maître `rec` brute dans `projectedList` (l'occurrence 0 est déjà représentée par sa fiche matérialisée — masquée si terminée avec `hideCompletedByDefault`, ou affichée cochée et décochable si `showCompleted` est actif).
    - Quand le maître `rec` est encore actif (`isSeriesActiveForProjection(rec)`) et que `masterOriginKey` est matérialisé : si `hideVirtuals` (`!filters.showRecurrences`) est `true`, promouvoir `virtualSlots[0]` (première occurrence virtuelle non matérialisée, si existante et dans `dateRange`) comme ligne active visible de la série, et n'ajouter que `Math.max(0, virtualSlots.length - 1)` à `hiddenRecurrencesCount`.
▸ `src/renderer/listCompletionHelpers.ts` :
  • Dans `handleToggleRecordDone` (l. 258), n'entrer dans la branche `record.complete_recurrence` pour le maître que si `targetDone && !record.recurrenceOriginKey && hasRecurrenceRuleFacet(record)` ET que le record est actif (non `termine`/`archivable`/`supprime`).
  • Vérifier que pour un élément ponctuel ou une occurrence matérialisée, cocher passe `statusCode` à `'termine'` (en mémorisant `statusBeforeComplete`), et décocher (`!targetDone`) restaure `statusBeforeComplete` et rafraîchit immédiatement l'affichage.
▸ `src/views/list/listViewWbsHelpers.ts` :
  • Dans `resolveRecordRecurrenceState` (l. 293–309), retourner `{ isRecurring: false, isException: false }` si `recFacet.enabled === false || recFacet.isRecurring === false`.
  • Dans `resolveAccessibleHiddenRecurrencesCount` (l. 190), ignorer les enregistrements inactifs (`termine`, `archivable`, `supprime`, `deletedAt`, `trashedAtMs`, `archivedAtMs`).
▸ `src/views/list/listViewRowRenderer.ts` *(ATTENTION : déjà à 21,58 Ko — rester <= 22 Ko, ajout minimaliste ou micro-extraction vers un helper frère si nécessaire)* :
  • Sur `doneCheckbox` / `doneSlot`, empêcher le `draggable="true"` du `<li>` parent d'intercepter le clic (`doneCheckbox.draggable = false` + bloquer `dragstart` sur `doneSlot` via `preventDefault()` + `stopPropagation()`).

TESTS & CAS E/S (couture réelle)
▸ `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` *(conserver `Flux 10` vert !)* :
  • Élément ponctuel daté : clic case « Terminé » ➔ statut `termine`, masqué si `hideCompletedByDefault` (toast Undo) ; avec `showCompleted`, case cochée + classe `--done` + statut `Terminé` ; 2ᵉ clic ➔ décoché + retour statut précédent.
  • Série récurrente active : clic case « Terminé » sur le maître (`occIdx: 0`) ➔ occurrence 0 matérialisée `termine`, le maître non terminé n'apparaît plus sur `anchorIso` (avec `showRecurrences: false`, la prochaine occurrence active est promue ; avec `showCompleted: true`, l'occurrence 0 matérialisée s'affiche cochée et son décochage la rouvre sans doublon).
  • Élément récurrent `termine`, `archivable`, `supprime` ou `archivedAtMs !== null` ➔ `0` occurrence virtuelle projetée même avec `showRecurrences: true` + `showCompleted: true` + `showArchivable: true`, et `hiddenRecurrencesCount === 0`.
  • Élément avec `facets.recurrences.enabled === false` ➔ pas d'icône récurrence en Vue Liste.
▸ `src/__tests__/listView.test.ts` : non-déclenchement du drag sur la case « Terminé » et absence d'icône récurrence si `enabled: false`.

VÉRIFICATIONS & RECETTE NAVIGATEUR RÉEL (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 60s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=50000 src/__tests__/listCountersDoneRecurrencesFlow.test.ts src/__tests__/listView.test.ts` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 45s npm run test:guard`
▸ Recette interactive Chromium (`timeout -k 2 10s playwright-cli close-all` avant/après, `1280×800` + `390×844`, `0` erreur console) sur `http://localhost:3000` :
  1. Créer un élément avec une date ➔ vérifier qu'il reste ponctuel (`Aucune (élément ponctuel)` dans l'éditeur, aucune icône récurrence).
  2. Cliquer réellement sur la case « Terminé » en Vue Liste ➔ vérifier masquage immédiat (ou coche + barré + statut `Terminé` avec « Afficher terminés »), puis re-cliquer pour décocher ➔ retour actif.
  3. Activer une récurrence, terminer l'occurrence 0 ➔ vérifier qu'elle ne reste pas dupliquée en actif ; passer la fiche en `Terminé`, puis `Archivable`, puis `Supprimé` ➔ vérifier `0` occurrence virtuelle affichée.

ACCEPTATION
- La case « Terminé » coche/décoche et met à jour statut + affichage de façon fiable sur éléments ponctuels comme récurrents ; `0` occurrence virtuelle sur éléments inactifs.
- Tous tests verts, `dist/assets/index-*.js < 500 kB`, `0` erreur console desktop & mobile, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` synchronisés, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 3 (N+1) : Audit de clôture (Récurrence ponctuelle par défaut, Case « Terminé » & Occurrences inactives) [Neon]

````
Prompt 3 (N+1) : Audit de clôture (Récurrence ponctuelle par défaut, Case « Terminé » & Occurrences inactives) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit court de clôture des Prompts 1 et 2 (#3, #4, #5) — protocole `/regles-evolutions/GABARITS_AUDITS.md` (§1 & §2)
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Vérifier de bout en bout les corrections des Prompts 1 et 2 (#3 mode sans récurrence par défaut, #4 case « Terminé » fonctionnelle, #5 zéro occurrence virtuelle sur éléments inactifs), confirmer l'absence de régression, corriger tout écart mineur éventuel (<= 3 fichiers) et clôturer `/regles-evolutions/ETAT_REPRISE.md`. Aucune évolution fonctionnelle hors périmètre.

LECTURES & CIBLES
▸ Profil 2 ciblé : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/GABARITS_AUDITS.md` (§1–§2).
▸ Fichiers audités : `src/i18n/fr.json`, `src/briques/recurrences/{index,recurrenceAnchorUi,recurrenceHelpers}.ts`, `src/compute/recurrenceEngine.ts`, `src/renderer/{listRecurrenceProjection,listCompletionHelpers}.ts`, `src/views/list/{listViewWbsHelpers,listViewRowRenderer}.ts` (+ éventuel sous-module extrait).

CONTRÔLES OBLIGATOIRES (disjoncteurs anti-gel `timeout -k 3 <N>s` + ligne `▶ <Lot/Test> — <repère bref> (max <N>s)`)
1. Audit code & plafonds (`wc -c`) : zéro fichier > 26 Ko (alerte > 22 Ko), zéro récurrence silencieuse à la création/édition datée, désactivation persistante propre (`enabled: false`), zéro fuite d'icône ou de compteur sur `enabled: false`, zéro occurrence virtuelle pour `termine`/`archivable`/`supprime`/archivé/corbeille.
2. Batterie mécanique complète :
   `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 45s npm run test:guard`
3. Vérification navigateur réel Chromium (`timeout -k 2 10s playwright-cli close-all` avant/après, `1280×800` + `390×844`, `0` erreur console) sur les 3 scénarios #3, #4 et #5.
4. Clôture : mettre à jour `/regles-evolutions/ETAT_REPRISE.md` (sans modifier aucun fichier de règles ni `APP_VERSION`).

ACCEPTATION
Verdict clair (GO / réserves) fondé sur les exécutions réelles, `0` erreur console desktop & mobile, `dist/assets/index-*.js < 500 kB`, tous tests + lint + build + guard verts, `ETAT_REPRISE.md` à jour.
````
