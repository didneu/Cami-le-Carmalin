# Prompts d'Exécution Actifs — Parité V1 (Barre de progression minimaliste, Récurrences/Exceptions, WBS strict, Titre sélectionnable, Recherche & Brouillons)

> **Périmètre validé :**
> 1. **Barre de progression minimaliste fixe en bas d'écran (tous les cas)** : fine ligne bleue pleine largeur en surimpression fixe (`bottom: 0`, zéro décalage) + pourcentage discret à droite en fin de barre, sans cadre/modale ni bouton « Annuler ».
> 2. **Récurrences, occurrences virtuelles & exceptions (modèle V1 strict)** : maître toujours réel en 1ʳᵉ ligne (complétion archive l'échéance terminée en **conservant sa définition de récurrence** et avance le maître actif sur la prochaine échéance + rattrapage des séries existantes comme *taratata*), **interdiction absolue de calculer/afficher des occurrences si le maître n'est pas actif** (`Terminé`, `Supprimé`, `Archivable`, `Archivé`), occurrences affichées uniquement si le maître est affiché, non modifiables / sans case « Terminé » ni sélection multiple, clic/sélection ➔ renvoi au maître, création d'exception **uniquement par drag-and-drop d'occurrence vers une autre date** (rationalisation `J1→J2→J3` et réabsorption `J1→J2→J1`).
> 3. **Règles de récurrence avancées (parité V1)** : occurrences multiples intra-journalières (`N fois/jour`), multi-semaines du mois + jours par semaine, multi-mois, jours chômés configurables et jours fériés personnalisés.
> 4. **Protection stricte des parents WBS** : suppression de « Terminer le parent seul » ; un parent ne peut jamais passer seul à `Terminé`, `Supprimé`, `Archivable` ou `Archivé` tant que tous ses enfants ne le sont pas (seuls *« Toute la branche »* ou *« Annuler »*).
> 5. **Titre sélectionnable en Vue Liste** : `<span role="button">` (parité V1) pour la sélection glissée souris dans Chromium.
> 6. **Recherche arborescence & brouillons automatiques d'éditeur (parité V1)** : auto-isolation/dépliage des ancêtres WBS en recherche et sauvegarde/reprise auto de brouillon dans la modale d'édition.
>
> **Découpage :** `5` prompts de développement (`1×Flash`, `3×Helium`, `1×Neon`) + `1` court `Prompt 6 (N+1)` unique `[Neon]`.
> **Discipline :** `1` prompt = `1` nouveau chat vierge · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` (inchangée)** · Progression visible `▶ <Lot/Test> — <repère bref> (max <N>s)` · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt.

---

## Prompt 1 : Barre de progression minimaliste fixe en bas d'écran (tous les cas) & Titre sélectionnable en Vue Liste (`<span role="button">`) [Flash]

````
Prompt 1 : Barre de progression minimaliste fixe en bas d'écran (tous les cas) & Titre sélectionnable en Vue Liste (`<span role="button">`) [Flash]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/` + `src/theme/base.css` + `src/views/list/` + `src/renderer/`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Remplacer partout le panneau volumineux et le bouton « Annuler » de progression par une unique fine ligne bleue fixe en bas d'écran avec pourcentage en fin de barre (zéro décalage du contenu), et passer le titre des lignes Vue Liste en `<span role="button">` (parité v1) pour autoriser la sélection glissée souris dans Chromium.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/ui-kit/progressFeedback.ts`, `src/renderer/shellSyncAndProfileBridge.ts` (l. 285–320), `src/theme/base.css` (l. 750–805, 845–915, 1495–1550, 1795–1830 et `.cami-list-title-btn`), `src/views/list/listViewRowRenderer.ts` (l. 255–295), `src/views/list/listViewDragAndDrop.ts` (l. 1–120), `src/__tests__/feedbackAndBanners.test.ts` (l. 330–490).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ 1. Barre de progression minimaliste unique (`src/ui-kit/progressFeedback.ts` + `src/renderer/shellSyncAndProfileBridge.ts`) :
  • Unifier le rendu des présentations `thin_bar` et `panel` en une unique bande minimale collée en bas : piste fine bleue (`role="progressbar"`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-live="polite"`, remplissage GPU `--cami-progress-ratio` / `scaleX`) + libellé pourcentage discret `.cami-progress-percent` aligné à droite en fin de barre (vide si indéterminé, `<N> %` si déterminé).
  • Ne plus rendre de carte/modale, ni d'en-tête textuel volumineux, ni de bouton « Annuler » (`.cami-progress-cancel-btn` supprimé du rendu). Conserver le seuil anti-clignotement `250 ms`, le lisseur monotone `rAF` 60 fps, le maintien `~250 ms` à `100 %` et `prefers-reduced-motion`.
  • Dans `src/renderer/shellSyncAndProfileBridge.ts` : démarrer et mettre à jour la synchro avec `presentation: 'thin_bar', cancellable: false` (allège le fichier sous `23 Ko`).
▸ 2. Ancrage fixe tout en bas sans layout shift (`src/theme/base.css`) :
  • Fixer `.cami-progress-feedback` en `position: fixed; left: 0; right: 0; bottom: 0; z-index: var(--cami-z-toast); pointer-events: none; padding-bottom: env(safe-area-inset-bottom, 0px);` (zéro impact sur le flux documentaire, rien ne bouge à l'écran).
  • Disposer la piste bleue (`flex: 1 1 auto`, hauteur fine `4px`) et `.cami-progress-percent` (police discrète tabular-nums à droite, `flex: 0 0 auto`) sur une seule ligne horizontale compacte. Vérifier que `.cami-toast-stack` reste dégagé au-dessus sans chevauchement.
▸ 3. Titre sélectionnable en Vue Liste (`src/views/list/listViewRowRenderer.ts` + `src/theme/base.css`) :
  • Remplacer `<button class="cami-list-title-btn cami-card-trigger">` par `<span role="button" tabindex="0" class="cami-list-title-btn cami-card-trigger">` avec écouteur `keydown` (`Enter` / `Space` ➔ `onToggleRowActivation`), en conservant `data-list-title="true"`, `aria-expanded`, `click` et `dblclick`.
  • Vérifier dans `src/theme/base.css` que `.cami-list-title-btn` garde l'apparence exacte et `user-select: text` (désactivé uniquement sous `body.is-dnd-dragging`), et dans `listViewDragAndDrop.ts` que la sélection glissée souris reste libre avant seuil `9 px`.

TESTS & CAS E/S
▸ `src/__tests__/feedbackAndBanners.test.ts` : adapter les assertions `ProgressFeedback` au rendu minimaliste unifié (zéro `.cami-progress-cancel-btn`, piste + `.cami-progress-percent` vide en indéterminé et `72 %` en déterminé, seuil `250 ms`, GPU-only `--cami-progress-ratio`, maintien `100 %`, cycle `unmount()`).
▸ `src/__tests__/listView.test.ts` : vérifier que `[data-list-title="true"]` est un `SPAN` avec `role="button"` et `tabindex="0"`, réagissant au clic, double-clic et `Enter`/`Space`.

VÉRIFICATIONS (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 45s npm run test:guard` ➔ `timeout -k 3 60s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=50000 src/__tests__/feedbackAndBanners.test.ts src/__tests__/listView.test.ts`

ACCEPTATION
- Toute barre de progression s'affiche uniquement en fine ligne bleue fixe tout en bas + `%` en fin de barre, sans cadre ni bouton Annuler, avec zéro décalage d'écran.
- Le titre des lignes Vue Liste est un `<span role="button">` sélectionnable à la souris et accessible au clavier.
- Tous tests ciblés + `lint` + `test:guard` verts, tous fichiers `<= 26 Ko` (cible `<= 22 Ko`), `/ARCHITECTURE_MAP.md` (resserré `<= 16 Ko`) et `/regles-evolutions/ETAT_REPRISE.md` mis à jour, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 2 : Moteur & Contrats de récurrences avancées (parité V1 : multi-occurrences/jour, multi-semaines, multi-mois, jours fériés) & garde stricte maître inactif [Helium]

````
Prompt 2 : Moteur & Contrats de récurrences avancées (parité V1 : multi-occurrences/jour, multi-semaines, multi-mois, jours fériés) & garde stricte maître inactif [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/contracts/` + `src/compute/` + `src/i18n/`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Étendre les contrats, le moteur pur de récurrences et les résumés humains français à toutes les possibilités de la v1 (occurrences multiples intra-journalières, multi-semaines du mois + jours par semaine, multi-mois, jours chômés configurables et jours fériés personnalisés), tout en verrouillant l'interdiction stricte de calculer la moindre occurrence dès qu'un maître n'est plus actif (même s'il conserve sa définition de récurrence).

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/contracts/workerQueries.ts` (sections `Recurrence*`), `src/contracts/store.ts` (payload Carnet), `src/compute/recurrenceMath.ts`, `src/compute/recurrenceEngine.ts`, `src/i18n/recurrenceSummary.ts`, `src/i18n/fr.json` (clés `recurrence.*`), `reference_historique_v1/src/domain/recurrenceMath.ts` (l. 30–170, 595–860, lecture seule de référence v1), `reference_historique_v1/src/domain/datesAndIdentity.ts` (l. 80–95, 395–495, lecture seule).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ 1. Contrats (`src/contracts/workerQueries.ts`, `0` octet runtime) :
  • Ajouter `BusinessDaysConfigV2` : `{ readonly enabled?: boolean; readonly nonWorkingDays?: readonly number[]; readonly holidays?: readonly IsoDateOnly[]; }`.
  • Étendre `RecurrenceRuleSpec` (champs optionnels rétrocompatibles) :
    - `readonly occurrencesPerDay?: number;` (`1..12`, multi-occurrences intra-journalières v1),
    - `readonly byWeeksOfMonth?: readonly (1 | 2 | 3 | 4 | 5)[];`,
    - `readonly byWeekDaysMap?: Readonly<Record<string, readonly number[]>>;` (jours ISO `1..7` par semaine du mois),
    - `readonly byMonths?: readonly number[];` (`1..12`),
    - `readonly businessDaysConfig?: BusinessDaysConfigV2;`.
  • Étendre `VirtualOccurrenceSlot` avec `readonly occurrenceTotal?: number;` (nombre total d'occurrences sur la journée lorsque `> 1`) et `ComputeRecurrenceExpandInput` avec `readonly businessDaysConfig?: BusinessDaysConfigV2;`.
▸ 2. Garde stricte maître inactif & moteur v1 complet (`src/compute/recurrenceMath.ts`, `src/compute/recurrenceEngine.ts`, créer `src/compute/recurrenceAdvancedSlots.ts` `<= 16 Ko` pour garder chaque module `<= 20 Ko`) :
  • **Interdiction absolue de calcul si maître inactif :** dans `isSeriesEligible`, retourner `null` immédiatement dès que `record.statusCode !== 'active'` (`termine`, `archivable`, `supprime`, etc.), `deletedAt != null`, `trashedAtMs != null` ou `archivedAtMs != null` — **sans** exiger que `facets.recurrences.enabled` soit mis à `false`.
  • Transplanter fidèlement les algorithmes v1 (`reference_historique_v1/src/domain/recurrenceMath.ts`) :
    - **Multi-occurrences/jour (`occurrencesPerDay` = `m > 1`)** : sur `D_0`, le créneau `occIdx = 0` (1ʳᵉ occurrence) est porté par le maître et les créneaux intra-journaliers `1..m-1` sont générés sur `D_0` ; sur chaque date suivante, génération de `m` slots (`occurrenceTotal = m`).
    - **Mensuel multi-semaines + `byWeekDaysMap`** : génération ordonnée pour chaque semaine sélectionnée (`1..4` et `5` = dernière semaine) et ses jours ISO associés.
    - **Annuel multi-mois (`byMonths`)** : génération sur chaque mois sélectionné (combinable avec multi-semaines ou jour fixe borné au dernier jour du mois / bissextile).
    - **Jours ouvrés & fériés personnalisés** : fusionner `rule.businessDaysConfig` et `input.businessDaysConfig` (défaut non-ouvrés `[6, 7]` + liste `holidays` `YYYY-MM-DD`). Sur quotidienne `interval === 1`, sauter les jours non ouvrés/fériés ; sur autres périodicités avec `businessDaysOnly: true`, décaler au prochain jour ouvré non férié.
  • Exposer un helper pur `computeNextActiveOccurrenceIso(record, afterIso, options)` qui renvoie la prochaine date `IsoDateOnly` strictement postérieure à `afterIso` en sautant les dates présentes dans `suppressedDates` (exceptions existantes), ou `null` si la limite de fin (`untilDate` / `maxCount`) est atteinte.
▸ 3. Résumés humains français (`src/i18n/recurrenceSummary.ts` + `src/i18n/fr.json` — scinder un helper si `recurrenceSummary.ts` approche `22 Ko`) :
  • Formater lisiblement `occurrencesPerDay > 1` (*« 3 fois par jour »*), `byWeeksOfMonth` / `byWeekDaysMap`, `byMonths` (*« en janv., juin »*) et jours ouvrés hors fériés.

TESTS & CAS E/S
▸ `src/__tests__/recurrenceEngine.test.ts` :
  1. Maître avec `enabled: true` mais `statusCode: 'termine'`, `'archivable'`, `'supprime'`, ou `archivedAtMs != null` ➔ `0` occurrence calculée.
  2. Quotidienne `occurrencesPerDay: 3` ➔ sur `D_0` génère 2 occurrences intra-journalières (`occIdx` 1, 2 ; `occurrenceTotal = 3`), puis 3 par jour suivant.
  3. Mensuelle `byWeeksOfMonth: [1, 3]` + `byWeekDaysMap: { '1': [1], '3': [5] }` ➔ 1ᵉʳ lundi et 3ᵉ vendredi exacts.
  4. Annuelle `byMonths: [1, 7]` + jour `31` ➔ 31 janv. et 31 juil. ; bissextile 29 fév. borné 28 fév.
  5. `businessDaysOnly: true` avec `holidays: ['2026-05-01']` (vendredi férié) ➔ décalé au lundi `2026-05-04` (saut férié + week-end).
  6. `computeNextActiveOccurrenceIso` saute une date couverte par exception et respecte `untilDate` / `maxCount`.
  7. Entrées invalides (`occurrencesPerDay: 0 / 99`, `byMonths: [0, 13]`, `holidays` malformé) ➔ normalisation défensive sans exception.
▸ `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` : résumés français des règles avancées v1.

VÉRIFICATIONS (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 45s npm run test:guard` ➔ `timeout -k 3 60s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=50000 src/__tests__/contractsZeroRuntime.test.ts src/__tests__/recurrenceEngine.test.ts src/__tests__/recurrenceV2SummariesAndAnchor.test.ts`

ACCEPTATION
- Toutes les règles avancées v1 + jours fériés personnalisés + `computeNextActiveOccurrenceIso` fonctionnent de manière déterministe et 100 % rétrocompatible.
- Zéro calcul d'occurrence dès qu'un maître n'est plus actif, tout en conservant sa définition de récurrence.
- Tous tests verts, tous fichiers `<= 26 Ko` (cible `<= 22 Ko`), `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` mis à jour, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 3 : Cycle de vie récurrences, occurrences virtuelles & exceptions (modèle V1 strict) + Protection WBS stricte des parents [Neon]

````
Prompt 3 : Cycle de vie récurrences, occurrences virtuelles & exceptions (modèle V1 strict) + Protection WBS stricte des parents [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT : `src/kernel/` + `src/renderer/` + `src/views/list/` + `src/i18n/fr.json`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Rétablir intégralement le modèle v1 des récurrences, occurrences virtuelles et exceptions (maître toujours réel en 1ʳᵉ ligne, rattrapage du cas *taratata*, zéro occurrence orpheline si maître non affiché, occurrences non modifiables/non cochables/non sélectionnables renvoyant vers le maître, création d'exception uniquement par drag-and-drop d'occurrence vers une autre date avec rationalisation `J1→J2→J3` / réabsorption `J1→J2→J1`), et verrouiller strictement la hiérarchie WBS (un parent ne peut jamais passer seul à `Terminé`, `Supprimé`, `Archivable` ou `Archivé` tant que ses enfants sont actifs).

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/kernel/commandBusRecurrenceHelpers.ts`, `src/kernel/commandBusBriquesAndTrash.ts`, `src/kernel/commandBus.ts` (l. 375–430), `src/renderer/listRecurrenceProjection.ts`, `src/renderer/listCompletionHelpers.ts`, `src/renderer/rendererWorkspaceCycleHelpers.ts`, `src/views/list/listViewRowRenderer.ts`, `src/views/list/listViewRowDetails.ts`, `src/views/list/listViewDragAndDrop.ts`, `src/views/list/index.ts`, `reference_historique_v1/src/domain/recurrenceEngine.ts` (l. 174–368, 563–900, lecture seule de référence v1).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ 1. Complétion d'un maître récurrent & rattrapage données v2 existantes (`src/kernel/commandBusRecurrenceHelpers.ts` + `src/renderer/listCompletionHelpers.ts`) :
  • Lorsqu'on coche « Terminé » sur un élément maître récurrent actif :
    1. Créer en base l'enregistrement historique de l'échéance terminée (`statusCode: 'termine'`, date courante, **conservant intacte sa définition `facets.recurrences`** — zéro calcul/affichage car inactif).
    2. Avancer automatiquement la date d'ancrage (et décaler `startLocal`/`endLocal`/`dueLocal` du même `deltaDays`) de **l'élément maître actif** sur la prochaine échéance active (`computeNextActiveOccurrenceIso`, en sautant les dates déjà couvertes par des exceptions et en préservant le lien de toutes les exceptions futures sur `seriesId`) — le tout dans **1 seule transaction `Undo` atomique**. Si aucune échéance suivante n'existe (limite atteinte), le maître passe simplement à `Terminé` (en gardant sa règle).
  • **Rattrapage des données v2 existantes (cas *taratata*)** : lorsqu'un maître actif a déjà une occurrence `0` matérialisée `termine` issue de l'ancien comportement v2 (`<seriesId>|<anchorIso>|0`), ne pas masquer le maître derrière une occurrence virtuelle ; recaler proprement la projection (et lors de la prochaine complétion/réparation, aligner sa date d'ancrage sur la prochaine échéance active) afin que la 1ʳᵉ ligne visible soit toujours l'élément maître réel.
▸ 2. Projection des occurrences conditionnée au maître (`src/renderer/listRecurrenceProjection.ts`) :
  • Zéro calcul et zéro affichage pour tout maître non actif (`statusCode !== 'active'`, `deletedAt != null`, `trashedAtMs != null`, `archivedAtMs != null`).
  • **Supprimer la promotion d'occurrence virtuelle orpheline** (`isMasterOccMaterialized` + `virtualSlots[0]`) : si l'élément maître n'est pas affiché dans la liste filtrée courante (masqué, filtré hors plage, terminé ou récurrences masquées), **n'afficher aucune occurrence virtuelle** de sa série.
▸ 3. Occurrences virtuelles non modifiables / non cochables / non sélectionnables & renvoi vers le maître (`src/views/list/listViewRowRenderer.ts`, `listViewRowDetails.ts`, `src/views/list/index.ts`, `src/renderer/rendererWorkspaceCycleHelpers.ts`) :
  • Lorsque `occMeta?.isVirtualOccurrence === true` :
    - **Ne pas rendre** la case à cocher « Terminé » (`doneCheckbox`) ni la case de sélection multiple (`checkbox`), exactement comme en v1 (`!isVirtual`).
    - Dans `listViewRowDetails.ts` : supprimer les boutons *« Terminer cette occurrence »* et *« Détacher cette occurrence »* ; afficher à la place un bouton **« Modifier l'élément maître »** appelant `onOpenRecord(occMeta.seriesRecordId, null)`.
    - Lorsqu'une occurrence virtuelle est cliquée/activée ou ouverte (barre d'actions fixe, double-clic, bouton Modifier), **renvoyer systématiquement sur l'élément maître** (`occMeta.seriesRecordId`, `occurrenceKey: null`) pour toute modification ; interdire la sélection multiple sur une occurrence virtuelle.
▸ 4. Création d'exception UNIQUEMENT par drag-and-drop d'occurrence (`src/views/list/listViewDragAndDrop.ts`, `src/renderer/rendererWorkspaceCycleHelpers.ts`, `src/kernel/commandBusRecurrenceHelpers.ts` — créer un sous-module frère `src/renderer/recurrenceExceptionDndHelpers.ts` `<= 12 Ko` si besoin) :
  • Autoriser le drag-and-drop d'une ligne `isVirtualOccurrence === true` en Vue Liste (hors imbrication `inside` / changement de parent WBS) :
    - Même date (`targetDate === occurrenceDate`) : simple réordonnancement visuel, **zéro exception créée**.
    - Autre date (`targetDate !== occurrenceDate`) : déclencher `record.detach_recurrence` en `1 Undo` atomique pour créer une **exception** — un nouvel élément réel autonome (modifiable, cochable, sélectionnable, `facets.recurrences.enabled = false` par défaut) lié à l'élément maître précédent et à sa date source (`recurrenceOriginKey`), masquant uniquement le créneau virtuel remplacé.
  • Rationalisation fidèle v1 sur le déplacement d'une exception déjà existante (`recurrenceOriginKey != null`) :
    - `J1 -> J2 -> J3` : conserver strictement `originDate = J1` (zéro exception fantôme sur `J2`).
    - `J1 -> J2 -> J1` : si l'exception n'a pas été modifiée par ailleurs (titre, notes, statut, catégories, priorité, sous-éléments) et que le maître génère toujours `J1`, supprimer l'exception redondante en `1 Undo` pour la réabsorber proprement en occurrence virtuelle (zéro doublon).
▸ 5. Protection stricte WBS des parents (`src/renderer/listCompletionHelpers.ts`, `src/kernel/commandBus.ts`, `src/kernel/commandBusBriquesAndTrash.ts`, `src/i18n/fr.json`) :
  • Dans `listCompletionHelpers.ts` : supprimer définitivement le bouton/choix **« Terminer le parent seul »** (`parent_only`) ; la modale ne propose plus que **« Terminer toute la branche »** ou **« Annuler »**.
  • Dans le noyau (`commandBus.ts` pour `record.update` passant à `termine`/`archivable`/`archivedAtMs != null`, et `commandBusBriquesAndTrash.ts` pour `record.trash` sans `cascadeActiveChildren: true`) : vérifier s'il existe au moins un descendant non clos/non supprimé ; si oui, **bloquer strictement** (`fail('VALIDATION_ERROR', ...)` / message explicite) toute clôture/suppression/archivage du parent seul (seule l'opération sur toute la branche en `1 Undo` ou l'annulation est autorisée).

TESTS & CAS E/S (couture réelle SQLite + CommandBus + DOM)
▸ `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` (mettre à jour Flux 12 et ajouter cas ciblés) :
  1. Cocher « Terminé » sur maître récurrent ➔ historique créé `termine` (gardant `facets.recurrences.enabled === true`, `0` occurrence générée pour lui) + maître actif avancé à la prochaine échéance + toujours visible en 1ʳᵉ ligne + `1 Undo` restaure exactement l'état initial.
  2. Série existante avec `occ 0` matérialisée (cas *taratata*) ➔ le maître réapparaît en 1ʳᵉ ligne (jamais caché derrière une occurrence virtuelle).
  3. Maître filtré/masqué/terminé/supprimé/archivé ➔ `0` occurrence virtuelle calculée ni affichée.
  4. Occurrence virtuelle affichée ➔ zéro `[data-list-toggle-done]` et zéro `[data-list-select]` dans sa ligne ; clic Modifier / double-clic ouvre le maître (`seriesRecordId`).
  5. Drag-and-drop d'occurrence virtuelle vers autre date ➔ crée une exception autonome cochable/sélectionnable liée au maître ; même date ➔ zéro exception ; `J1->J2->J3` garde `J1` ; `J1->J2->J1` non modifiée ➔ réabsorbée en virtuel.
  6. Parent WBS avec enfant actif : modale sans option `parent_only` (uniquement branche ou annuler) ; tentative `record.update` (`termine`/`archivable`/archivé) ou `record.trash` seul ➔ bloquée par `CommandBus`.

VÉRIFICATIONS (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 45s npm run test:guard` ➔ `timeout -k 3 90s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=80000 src/__tests__/commandBus.test.ts src/__tests__/listCountersDoneRecurrencesFlow.test.ts src/__tests__/listView.test.ts src/__tests__/carnet1CoreFlow.test.ts`

ACCEPTATION
- Modèle v1 complet et sans faille sur les récurrences, occurrences virtuelles, exceptions DnD et rattrapage *taratata*.
- Protection WBS stricte verrouillée UI + `CommandBus` (zéro clôture/suppression/archivage d'un parent seul ayant des enfants actifs).
- Tous tests verts, tous fichiers `<= 26 Ko` (cible `<= 22 Ko`), `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` mis à jour, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 4 : Éditeur de récurrences avancées V1 (brique `recurrences` & réglages jours ouvrés/fériés du Carnet) [Helium]

````
Prompt 4 : Éditeur de récurrences avancées V1 (brique `recurrences` & réglages jours ouvrés/fériés du Carnet) [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/briques/recurrences/` + `src/ui-kit/` + `src/renderer/` + `src/theme/base.css` + `src/i18n/fr.json`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Rendre intégralement configurables dans l'interface utilisateur toutes les possibilités de récurrence v1 exposées au Prompt 2 (occurrences par jour, multi-semaines du mois + jours par semaine, multi-mois, jours chômés et jours fériés personnalisés du Carnet), en scindant `src/briques/recurrences/index.ts` pour rester largement sous `22 Ko` et en nettoyant les anciens boutons d'action d'occurrence virtuelle.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/briques/recurrences/index.ts` (`21,4 Ko` — scission obligatoire), `src/briques/recurrences/recurrenceHelpers.ts`, `src/briques/recurrences/recurrenceAnchorUi.ts`, `src/renderer/shellCarnetSettingsMapper.ts`, `src/ui-kit/modalsCarnetAndShared.ts` (ou sous-module `modalCarnet*` par `grep`), `src/renderer/listRecurrenceProjection.ts` (passage `businessDaysConfig` du Carnet), `src/i18n/fr.json` (section `brique.recurrences.*`).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ 1. Scission & champs avancés v1 de la brique Récurrences (`src/briques/recurrences/recurrenceAdvancedFieldsUi.ts` nouveau `<= 14 Ko` + `recurrenceHelpers.ts` + `index.ts`) :
  • Étendre `RecurrenceDraft` (`recurrenceHelpers.ts`) avec : `occurrencesPerDay` (`1..12`), `byWeeksOfMonth`, `byWeekDaysMap`, `byMonths`, validation défensive et sérialisation/désérialisation fidèle vers `facets.recurrences.rule`.
  • Extraire dans `recurrenceAdvancedFieldsUi.ts` les contrôles ergonomiques progressifs (divulgation selon périodicité active) :
    - Quotidienne / autres : champ numérique **Occurrences par jour** (`1..12`) ;
    - Mensuelle : mode multi-semaines (`1ʳᵉ`, `2ᵉ`, `3ᵉ`, `4ᵉ`, `Dernière`) + cases jours de semaine par semaine sélectionnée ;
    - Annuelle : sélecteur multi-mois (`Janv.` .. `Déc.`) combinable avec jour fixe ou semaines/jours ;
    - Aperçu live mis à jour à chaque changement via `formatRecurrenceHumanSummary`.
  • Dans `src/briques/recurrences/index.ts` : retirer les boutons obsolètes *« Terminer l'occurrence »* / *« Détacher l'occurrence »* (modèle v1) afin de garder `index.ts` `<= 18 Ko`.
▸ 2. Jours non ouvrés & Jours fériés personnalisés dans les Réglages du Carnet (`src/ui-kit/modalCarnet*.ts`, `src/renderer/shellCarnetSettingsMapper.ts`, `src/renderer/listRecurrenceProjection.ts`) :
  • Ajouter dans Modale 3 (*Réglages du Carnet*) une section compacte *Jours ouvrés & fériés* permettant de choisir les jours chômés (défaut sam/dim) et d'ajouter/retirer des dates fériées `YYYY-MM-DD` (persistance dans `space.payload.businessDaysConfig`).
  • Transmettre `space.payload.businessDaysConfig` lors de la projection (`listRecurrenceProjection.ts`) et de la complétion (`listCompletionHelpers.ts`).
▸ 3. Styles & I18n (`src/theme/base.css` + `src/i18n/fr.json`) :
  • Styles sobres et responsives (desktop + `390 px` mobile, zéro débordement horizontal) pour les grilles compactes semaines/mois/fériés et toutes les nouvelles clés `i18n` françaises.

TESTS & CAS E/S (couture réelle)
▸ `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` & `src/__tests__/scopeModals.test.ts` :
  • Couture éditeur brique `recurrences` ➔ sérialisation `facets.recurrences.rule` ➔ réouverture ➔ moteur `expandRecurrenceWindow` (multi/jour, multi-semaines, multi-mois).
  • Couture Modale 3 *Réglages du Carnet* ➔ ajout/suppression d'un jour férié personnalisé ➔ sauvegarde Carnet ➔ report effectif au jour ouvré suivant dans la projection.
  • Tests négatifs : date fériée invalide rejetée proprement, `occurrencesPerDay` hors bornes borné/bloqué, `unmount()` sans fuite d'écouteurs.

VÉRIFICATIONS (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 45s npm run test:guard` ➔ `timeout -k 3 75s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=65000 src/__tests__/recurrenceV2SummariesAndAnchor.test.ts src/__tests__/scopeModals.test.ts src/__tests__/carnet1CoreFlow.test.ts`

ACCEPTATION
- Toutes les options de récurrence v1 + jours chômés/fériés du Carnet sont éditables, persistées et effectives de bout en bout.
- `src/briques/recurrences/index.ts` scindé (`<= 18 Ko`), tous fichiers `<= 26 Ko` (cible `<= 22 Ko`), zéro débordement mobile, tests verts, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` mis à jour, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 5 : Recherche avec auto-dépliage d'ancêtres WBS, Brouillons automatiques de l'éditeur (parité V1) & Recette Chromium complète [Helium]

````
Prompt 5 : Recherche avec auto-dépliage d'ancêtres WBS, Brouillons automatiques de l'éditeur (parité V1) & Recette Chromium complète [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/views/list/` + `src/ui-kit/` + `src/renderer/` + `src/theme/base.css` + `src/i18n/fr.json`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Aligner sur la v1 l'isolation/auto-dépliage des ancêtres WBS lors d'une recherche active et la sauvegarde/reprise automatique des brouillons dans la modale d'édition d'élément (via `local_device_kv` avec isolation RAM stricte en coffre chiffré), puis exécuter la batterie complète et la recette interactive Chromium desktop & mobile couvrant les 6 volets du lot.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/views/list/listViewWbsHelpers.ts`, `src/renderer/rendererWorkspaceCycle.ts`, `src/renderer/workspaceViewBuilder.ts`, `src/data-engine/formDraftsStore.ts` (format clé `draft:*`, TTL `14 j`, debounce `400 ms`, `isVaultScoped` RAM-only), `src/ui-kit/elementEditorModal.ts`, `src/renderer/carnetEditorAndNotice.ts` (`20,9 Ko` — créer helper frère), `reference_historique_v1/src/ui/views/listAndDailyViews.ts` (l. 944–1000, lecture seule) et `reference_historique_v1/src/ui/core/formDraftPersistenceUi.ts` (lecture seule).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ 1. Recherche sur arborescence — isolation & auto-dépliage des ancêtres WBS (`src/views/list/listViewWbsHelpers.ts` + `src/renderer/workspaceViewBuilder.ts` + `src/renderer/rendererWorkspaceCycle.ts`) :
  • Ajouter un helper pur `expandSearchAncestorBranches(matchedRecords, allCarnetRecords)` qui retourne `{ recordsWithAncestors, directMatchIds, ancestorIds }` : pour chaque sous-élément trouvé par la recherche (texte, booléenne ou regex), remonter sa chaîne de `parentId` (avec garde anti-cycle) afin d'inclure ses ancêtres dans l'arborescence affichée sans polluer avec les branches sœurs non concernées.
  • Dès qu'une recherche est active : mémoriser un instantané de `expandedWbsIds` si ce n'est pas déjà fait, ajouter tous les `ancestorIds` dans les nœuds dépliés pour révéler automatiquement les sous-éléments trouvés, et poser `data-search-match="direct"` / `data-search-match="ancestor"` sur les lignes (style subtil distinguant correspondance directe et ancêtre de contexte).
  • Dès que la recherche est effacée : restaurer exactement l'état `expandedWbsIds` d'avant recherche.
▸ 2. Brouillons automatiques dans la modale d'édition (`src/renderer/carnetEditorDraftHelpers.ts` nouveau `<= 10 Ko` + `src/ui-kit/elementEditorModal.ts` + `src/renderer/carnetEditorAndNotice.ts`) :
  • Dans `carnetEditorDraftHelpers.ts` : gérer lecture/écriture/suppression des brouillons (`draft:element_editor:<carnetId>:<recordId|new>`, debounce `400 ms`, TTL `14 j`) via `dataPort.getDeviceKv` / `setDeviceKv` pour un Carnet standard, et **exclusivement en Map RAM de session** (jamais sur disque/SQLite) lorsque le Carnet est chiffré (`isVaultScoped === true`), conformément à `formDraftsStore.ts`.
  • Dans `elementEditorModal.ts` : ajouter un callback optionnel `onDraftChange?: (draft: ElementEditorDraft) => void` déclenché à toute modification utilisateur, et un bandeau discret optionnel en haut de formulaire lorsque `restorableDraft` est fourni (*« Un brouillon non enregistré a été retrouvé »* + boutons **« Restaurer le brouillon »** et **« Ignorer »**).
  • Dans `carnetEditorAndNotice.ts` : sauvegarder automatiquement pendant la saisie, proposer la reprise à la réouverture si un brouillon existe et diffère de l'enregistrement courant, et **purger immédiatement le brouillon** après enregistrement réussi ou clic « Ignorer » / annulation confirmée.

TESTS & CAS E/S (couture réelle)
▸ `src/__tests__/listView.test.ts` & `src/__tests__/carnet1CoreFlow.test.ts` :
  • Recherche correspondant uniquement à un sous-élément de niveau 2 (parent et grand-parent repliés) ➔ ancêtres automatiquement inclus (`data-search-match="ancestor"`), branche dépliée, sous-élément visible (`data-search-match="direct"`), branches non concernées absentes ; effacement recherche ➔ pliage restauré.
▸ `src/__tests__/elementEditorModal.test.ts` & `src/__tests__/carnet1CoreFlow.test.ts` :
  • Saisie partielle + fermeture sans enregistrer (ou réouverture simulée) ➔ bandeau brouillon affiché ; « Restaurer » rétablit les champs ; « Enregistrer » purge le brouillon ; sur Carnet `vaultScope != null`, zéro écriture dans `local_device_kv` (RAM uniquement).

VÉRIFICATIONS & RECETTE NAVIGATEUR RÉEL (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 75s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=65000 src/__tests__/elementEditorModal.test.ts src/__tests__/listView.test.ts src/__tests__/carnet1CoreFlow.test.ts` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 45s npm run test:guard`
▸ Recette interactive Chromium (`timeout -k 2 10s playwright-cli close-all` avant/après, `1280×800` + `390×844`, `0` erreur console) sur `http://localhost:3000` :
  1. Vérifier la barre bleue minimaliste fixe tout en bas + `%` (zéro décalage du contenu, zéro bouton Annuler) et la sélection glissée souris sur un titre en Vue Liste.
  2. Créer un élément récurrent (tester une règle avancée v1 + férié), vérifier maître en 1ʳᵉ ligne, occurrences virtuelles sans cases à cocher, clic occurrence ➔ éditeur du maître, DnD occurrence vers autre date ➔ exception autonome, cocher « Terminé » sur maître ➔ maître avance sur l'échéance suivante et élément terminé conserve sa règle avec 0 occurrence.
  3. Tester un parent WBS avec enfant actif : vérifier l'absence de « Terminer le parent seul » (uniquement branche ou annuler).
  4. Tester une recherche ciblant un sous-élément replié (auto-dépliage ancêtre + restauration à l'effacement) et la reprise d'un brouillon d'éditeur.

ACCEPTATION
- Recherche WBS auto-dépliante et brouillons automatiques d'éditeur (standard + coffre RAM-only) opérationnels et prouvés par tests + recette Chromium (`0` erreur console desktop & mobile).
- Batterie complète verte (`npm test`, `build`, `test:guard`, `dist/assets/index-*.js < 500 kB`), tous fichiers `<= 26 Ko` (cible `<= 22 Ko`), `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` synchronisés, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 6 : Audit de fin de lot (N+1) — Parité V1 (Barre de progression, Récurrences/Exceptions, WBS strict, Titre, Recherche & Brouillons) [Neon]

````
Prompt 6 : Audit de fin de lot (N+1) — Parité V1 (Barre de progression, Récurrences/Exceptions, WBS strict, Titre, Recherche & Brouillons) [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge)
COMPARTIMENT : Audit transversal fin de lot (`Prompts 1 à 5`)
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Exécuter l'audit unique `N+1` de fin de lot couvrant les `5` prompts de parité v1 (barre de progression minimaliste en bas, récurrences avancées & exceptions DnD, protection stricte parents WBS, titre sélectionnable, recherche arborescente et brouillons automatiques) selon le protocole canonique en `6` étapes avec Porte d'arrêt Arbitrage et Étape 6 Capitalisation.

LECTURES PRÉALABLES
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, et la section `Audit N+1` de `/regles-evolutions/GABARITS_AUDITS.md` (par `grep` + fenêtre).

VÉRIFICATIONS & POINTS D'AUDIT CIBLÉS
▸ Contrôler dans l'ordre (`timeout -k 3 <N>s`, progression `▶ <Lot/Test> — <repère bref> (max <N>s)`) : `npm run lint` ➔ `npm test` ➔ `npm run check-version` ➔ `npm run build` ➔ `npm run test:guard`.
▸ Auditer spécifiquement :
  1. Étanchéité DAG, tailles réelles (`<= 22–26 Ko`, zéro compaction), budget boot `dist/assets/index-*.js < 500 kB`, ratio Micro-Noyau `< 15 %`.
  2. Zéro régression sur les invariants v1 : zéro calcul/affichage d'occurrences sur maître inactif, zéro case/sélection sur occurrence virtuelle, rationalisation exceptions `J1→J2→J3` / `J1→J2→J1`, rattrapage *taratata*, verrou parent WBS sur tous les statuts clos/supprimé/archivé, isolation RAM des brouillons de coffre chiffré.
  3. Recette visuelle rapide sur `dist/` ou `http://localhost:3000` si un doute subsiste (`playwright-cli close-all` avant/après, `0` erreur console).
▸ Respecter strictement la **Porte d'arrêt Arbitrage** avant toute correction d'assainissement, puis conclure par l'Étape 6 (synchronisation `/ARCHITECTURE_MAP.md`, `/regles-evolutions/ETAT_REPRISE.md`, `COCKPIT_PROJET §1` et capitalisation).
````
