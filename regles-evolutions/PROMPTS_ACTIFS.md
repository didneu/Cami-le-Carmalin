# Prompts d'Exécution Actifs — Correctifs Récurrences/Terminé (#3–#5) & Modales/Historique/Infobulle (#6–#8)

> **Périmètre :**
> - **Série A (#3–#5 — Prompts 1–2 ✅ clôturés, Prompt 3 N+1 prêt) :**
>   1. **#3 — Mode « sans récurrence » par défaut** : tout élément daté reste ponctuel par défaut (`enabled: false` en SQLite).
>   2. **#4 — Case « Terminé » fiable** : cochage/décochage effectif sur éléments ponctuels et séries récurrentes (sans interception drag&drop).
>   3. **#5 — Zéro occurrence virtuelle sur éléments inactifs** : aucune occurrence virtuelle générée/affichée/comptée pour `termine`, `archivable`, `supprime`, archivé ou en corbeille.
> - **Série B (#6–#8 — Prompts 4–5 prêts) :**
>   4. **#6 — Zéro confirmation de sortie intempestive** : garde `pointerdown`/`mousedown` sur le backdrop (`modal.ts`, `confirmDialog.ts`), garde `isComposing`/`defaultPrevented` sur `Escape` et garde `event.state` sur `popstate`.
>   5. **#7 — Zéro retour vers l'URL précédente après Enregistrer** : sentinelle historique unique `5C` (`modalStack.ts`) interdisant tout `history.back()` hors état `{ camiOverlayId }` (sauvegarde SQLite vérifiée avant fermeture).
>   6. **#8 — Infobulle sur la case de sélection** : attribut `title` + `aria-label` dynamique *Sélectionner / Désélectionner* et blocage `dragstart` sur `[data-list-select="true"]`.
>
> **Découpage :** `2` prompts code (`#3–#5`, `[Helium]`, ✅ clôturés) + `Prompt 3 (N+1)` (`[Neon]`) · `Prompt 4` (`#6–#8`, `[Helium]`) + `Prompt 5 (N+1)` (`[Neon]`).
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

---

## Prompt 4 : Fiabilisation modales/historique (zéro sortie intempestive ni retour URL au Save) & Infobulle case de sélection [Helium]

````
Prompt 4 : Fiabilisation modales/historique (zéro sortie intempestive ni retour URL au Save) & Infobulle case de sélection [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge ; Neon uniquement si escalade)
COMPARTIMENT : `src/ui-kit/` (`modalStack`, `modal`, `confirmDialog`) + `src/views/list/` + `src/i18n/`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Corriger 3 anomalies : (#6) empêcher l'apparition spontanée de la confirmation de sortie pendant l'édition (sélection texte débordant sur le backdrop ou `popstate`/`Escape` parasite), (#7) empêcher définitivement tout retour du navigateur vers l'URL précédente après clic sur « Enregistrer » (après vérification que la sauvegarde SQLite est bien finalisée avant fermeture), et (#8) ajouter l'infobulle au survol sur la case de sélection d'élément.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/ui-kit/modalStack.ts`, `src/ui-kit/modal.ts`, `src/ui-kit/confirmDialog.ts`, `src/views/list/listViewRowRenderer.ts` (l. 565–595), `src/i18n/fr.json` (l. 860–870), `src/__tests__/modalAndConfirm.test.ts`, `src/__tests__/listView.test.ts`.

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ `src/ui-kit/modalStack.ts` (Sentinelle historique unique `5C` + verrou anti-retour page précédente) :
  • Ajouter un helper pur `readCamiOverlayId(state: unknown): string | null` lisant `state.camiOverlayId` si chaîne non vide (conserver la forme exacte `{ camiOverlayId: id }` attendue par les tests).
  • Remplacer la pile de `N` entrées `history.pushState` / `history.go(-count)` par **1 seule entrée sentinelle maximum** au-dessus de l'URL courante tant que `records.length > 0` (`hasSentinelHistoryEntry`, `deferredSentinelBack`, `pendingSentinelBack`) :
    - `push(entry)` : si `deferredSentinelBack` est actif et `readCamiOverlayId(win.history.state) !== null`, annuler `deferredSentinelBack` et faire `replaceState({ camiOverlayId: entry.id }, '')` ; sinon si `pendingSentinelBack` est vrai, ne pas pousser tout de suite (l'arrivée du `popstate` ré-armera la sentinelle pour le sommet courant) ; sinon si `hasSentinelHistoryEntry && readCamiOverlayId(win.history.state) !== null`, faire `replaceState({ camiOverlayId: entry.id }, '')` ; sinon faire `pushState({ camiOverlayId: entry.id }, '')` et marquer `hasSentinelHistoryEntry = true`.
    - `pop(entryId, reason)` :
      * Si `records.length > 0` : **ne JAMAIS appeler `history.back()`** ; mettre simplement à jour la sentinelle existante par `replaceState({ camiOverlayId: top.id }, '')` si `hasSentinelHistoryEntry && readCamiOverlayId(win.history.state) !== null`.
      * Si `records.length === 0` et `reason !== 'history_back'` : planifier `deferredSentinelBack = true` (microtask).
    - `flushDeferredSentinelBack()` : ne rien faire si `disposed || pendingPopstateGuardCount > 0 || !deferredSentinelBack || records.length > 0`. **VERROU ABSOLU #7 :** n'appeler `win.history.back()` QUE si `hasSentinelHistoryEntry === true` **ET** `readCamiOverlayId(win.history.state) !== null` **ET** `(typeof win.history.length !== 'number' || win.history.length > 1)` ; sinon remettre `hasSentinelHistoryEntry = false` sans jamais reculer dans l'historique.
    - `onPopState(event)` :
      * Si `pendingSentinelBack` est vrai : passer `pendingSentinelBack = false` ; si `records.length > 0` et `readCamiOverlayId(win?.history?.state) === null`, ré-armer immédiatement la sentinelle (`pushState({ camiOverlayId: top.id }, '')`, `hasSentinelHistoryEntry = true`) ; puis `return`.
      * **VERROU #6 :** si `readCamiOverlayId((event as PopStateEvent)?.state ?? win?.history?.state) !== null`, ignorer (on n'a pas quitté la sentinelle).
      * Passer `hasSentinelHistoryEntry = false`, appeler `topRec.entry.onRequestClose('history_back')` ; à l'issue (`finish`), si `records.length > 0` et `!hasSentinelHistoryEntry`, ré-armer `pushState({ camiOverlayId: top.id }, '')` (`hasSentinelHistoryEntry = true`) ; si `records.length === 0 && hasSentinelHistoryEntry && readCamiOverlayId(win?.history?.state) !== null`, planifier `deferredSentinelBack = true` pour retirer la sentinelle posée par un `ConfirmDialog`.
  • Dans `onKeyDown` : ignorer `Escape` si `event.defaultPrevented || event.isComposing`.
▸ `src/ui-kit/modal.ts` & `src/ui-kit/confirmDialog.ts` (Garde anti-sélection débordante #6) :
  • Écouter `pointerdown` et `mousedown` sur `backdrop` (nettoyés dans `finalizeClose`/`cleanup`) pour mémoriser `pointerDownSeen = true` et `pointerDownOnBackdrop = (event.target === backdrop)`.
  • Dans `onBackdropClick`, calculer `startedInside = pointerDownSeen && !pointerDownOnBackdrop`, réinitialiser les 2 drapeaux, et n'appeler `close('backdrop')` / `settle(false, 'backdrop')` que si `closeOnBackdrop && event.target === backdrop && !startedInside` (préserve les clics synthétiques `backdrop.click()` des tests).
▸ `src/i18n/fr.json` & `src/views/list/listViewRowRenderer.ts` (Infobulle sélection #8 — rester <= 22 Ko, scinder `renderListEmptyState` uniquement si > 22 Ko) :
  • Ajouter `"listView.deselect_row_aria": "Désélectionner {{title}}"` dans `src/i18n/fr.json`.
  • Sur la case `[data-list-select="true"]` : calculer `selectAria = i18nSvc.t(isSelected ? 'listView.deselect_row_aria' : 'listView.select_row_aria', { title: rec.title })`, poser `aria-label` **et** `title` à `selectAria`, ajouter `draggable = false` (`setAttribute('draggable', 'false')`) + blocage `dragstart` (`preventDefault` + `stopPropagation`).

TESTS & CAS E/S (couture réelle)
▸ `src/__tests__/modalAndConfirm.test.ts` :
  • Adapter la vérification de `pushUrls` à la sentinelle unique (vérifier `pushState` ET `replaceState` : `url === undefined`, `history.state` = `{ camiOverlayId: 'm5c-2' }`).
  • **Test #6 (drag-select hors modale)** : `mousedown` sur un `<input>` à l'intérieur d'une modale `dirty` suivi d'un `click` avec `target === backdrop` ➔ la modale reste ouverte et `0` `ConfirmDialog` ne s'ouvre ; puis vrai `mousedown` + `click` sur `backdrop` ➔ ouvre bien `ConfirmDialog`.
  • **Test #6 (`Escape` IME / `defaultPrevented`)** : `Escape` avec `isComposing: true` ou `defaultPrevented` ➔ ne ferme pas la modale.
  • **Test #7 (anti-retour URL précédente)** : démarrer un historique `[PREV_URL, APP_URL]` ; tester (a) ouverture éditeur ➔ `replaceState(null, '')` externe ➔ `close('programmatic')` : **ne recule JAMAIS vers `PREV_URL`** ; (b) `pop(A)` suivi d'un `push(B)` asynchrone pendant `history.back()` en vol puis `close('programmatic')` de `B` : reste sur `APP_URL`, zéro `popstate` parasite ouvrant `ConfirmDialog`, zéro recul vers `PREV_URL` ; (c) `ConfirmDialog` annulé puis Enregistrer sur modale éditée : reste exactement sur `APP_URL`.
▸ `src/__tests__/listView.test.ts` :
  • Vérifier sur `[data-list-select="true"]` la présence de `title` === `Sélectionner <titre>` quand décochée, `title` === `Désélectionner <titre>` quand cochée, et `draggable="false"` + blocage `dragstart`.

VÉRIFICATIONS & RECETTE NAVIGATEUR RÉEL (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 60s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=50000 src/__tests__/modalAndConfirm.test.ts src/__tests__/elementEditorModal.test.ts src/__tests__/listView.test.ts` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 45s npm run test:guard`
▸ Recette interactive Chromium (`timeout -k 2 10s playwright-cli close-all` avant/après, `1280×800` + `390×844`, `0` erreur console) sur `http://localhost:3000` (avec une page précédente simulée dans l'historique avant l'app) :
  1. Ouvrir un élément en édition, modifier le titre, glisser la souris depuis le champ Titre jusque sur le backdrop et relâcher ➔ vérifier que la confirmation de sortie ne s'ouvre PAS.
  2. Enchaîner ouverture/fermeture tiroir/filtres + édition + clic « Enregistrer » (et après annulation d'un `ConfirmDialog`) ➔ vérifier que l'URL reste sur l'application (jamais de retour à la page précédente) et que la modification est bien persistée en Vue Liste.
  3. Vérifier l'attribut `title` de la case `[data-list-select="true"]` avant et après cochage.

ACCEPTATION
- Zéro confirmation de sortie intempestive en sélection/édition ; zéro retour vers l'URL précédente au clic « Enregistrer » (élément sauvegardé vérifié) ; infobulle présente et dynamique sur la case de sélection.
- Tous tests verts, tous fichiers <= 26 Ko (cible <= 22 Ko), `dist/assets/index-*.js < 500 kB`, `0` erreur console desktop & mobile, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` synchronisés, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 5 (N+1) : Audit de clôture (Modales, Historique navigateur & Infobulle sélection #6–#8) [Neon]

````
Prompt 5 (N+1) : Audit de clôture (Modales, Historique navigateur & Infobulle sélection #6–#8) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit court de clôture du Prompt 4 (#6, #7, #8) — protocole `/regles-evolutions/GABARITS_AUDITS.md` (§1 & §2)
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Auditer de bout en bout les corrections du Prompt 4 (#6 zéro confirmation de sortie intempestive, #7 zéro retour vers l'URL précédente après enregistrement avec persistance SQLite vérifiée, #8 infobulle sur la case de sélection), vérifier l'absence de régression sur la pile `5C` Retour Android/navigateur, corriger tout écart mineur (<= 3 fichiers) et clôturer `/regles-evolutions/ETAT_REPRISE.md`. Aucune évolution fonctionnelle hors périmètre.

LECTURES & CIBLES
▸ Profil 2 ciblé : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/GABARITS_AUDITS.md` (§1–§2).
▸ Fichiers audités : `src/ui-kit/{modalStack,modal,confirmDialog}.ts`, `src/views/list/listViewRowRenderer.ts`, `src/i18n/fr.json`, `src/__tests__/{modalAndConfirm,listView}.test.ts`.

CONTRÔLES OBLIGATOIRES (disjoncteurs anti-gel `timeout -k 3 <N>s` + ligne `▶ <Lot/Test> — <repère bref> (max <N>s)`)
1. Audit code & plafonds (`wc -c`) : zéro fichier > 26 Ko (alerte > 22 Ko), sentinelle historique unique sans aucun `history.back()` non gardé par `readCamiOverlayId(history.state)`, garde `pointerdown`/`mousedown` sur backdrop dans `modal.ts` et `confirmDialog.ts`, `title` + `aria-label` dynamique sur `[data-list-select="true"]`.
2. Batterie mécanique complète :
   `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 45s npm run test:guard`
3. Vérification navigateur réel Chromium (`timeout -k 2 10s playwright-cli close-all` avant/après, `1280×800` + `390×844`, `0` erreur console) sur les 3 scénarios #6, #7 et #8 (incluant historique navigateur avec page précédente).
4. Clôture : mettre à jour `/regles-evolutions/ETAT_REPRISE.md` (sans modifier aucun fichier de règles ni `APP_VERSION`).

ACCEPTATION
Verdict clair (GO / réserves) fondé sur les exécutions réelles, `0` erreur console desktop & mobile, `dist/assets/index-*.js < 500 kB`, tous tests + lint + build + guard verts, `ETAT_REPRISE.md` à jour.
````
