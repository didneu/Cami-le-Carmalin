# Prompts d'Exécution Actifs — Date principale du Carnet, Tri, Couleurs 1.A & Récurrences

> **Périmètre :** Déplacement du choix de la date d'ancrage des récurrences vers une préférence unique par Carnet (`space.payload.primaryDateField`, défaut `'start'` = *Date de début*), utilisation comme date principale de tri par défaut, d'évaluation du retard pour la priorité dynamique `Critique` (`3.C1`) et d'affichage en tout début de ligne en Vue Liste (`2.B1`) avec couleurs prioritaires + teinte dédiée **Rose/Magenta framboise** pour `En retard` (`1.A`, bordures gauches assorties) : `6` prompts de code/tests courts + `1` seul court `Prompt 7 (N+1)` unique `[Neon]` (`GABARITS_AUDITS.md §1–§2`).
> **Discipline :** `1` prompt = `1` nouveau chat vierge · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` (inchangée)** · Progression visible `▶ <Lot/Test> — <repère bref> (max <N>s)` · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt.

---

## Prompt 1 : Contrats, Helper pur Date principale & Moteur Récurrences [Helium]

````
Prompt 1 : Contrats, Helper pur Date principale & Moteur Récurrences [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/contracts/` + `src/compute/`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Créer la source unique de vérité pure pour la « Date principale du Carnet » (`primaryDateField`, défaut `'start'`), étendre les contrats de requêtes/plugins et faire lire ce champ Carnet par le moteur de récurrences.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/contracts/workerQueries.ts`, `src/contracts/plugins.ts`, `src/compute/recurrenceMath.ts`, `src/compute/recurrenceEngine.ts`, `src/__tests__/recurrenceEngine.test.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/contracts/workerQueries.ts` (`0` o runtime) : ajouter `'end_local'` à `PaginatedSortField` et `readonly primaryDateField?: RecurrenceAnchorKey` à `PaginatedRecordsQuery`.
▸ `src/contracts/plugins.ts` (`0` o runtime) : ajouter `readonly carnetPrimaryDateField?: RecurrenceAnchorKey` sur `ViewMountContext` (Vue Liste) et `BriqueMountContext`.
▸ `src/compute/primaryDateMath.ts` *(nouveau, `<= 12 Ko`, pur, zéro dépendance DOM)* :
  • `DEFAULT_PRIMARY_DATE_FIELD: RecurrenceAnchorKey = 'start'` ;
  • `normalizePrimaryDateField(raw: unknown): RecurrenceAnchorKey` (accepte `'start' | 'due' | 'end' | 'custom:<id>'`, fallback `'start'`) ;
  • `readRecordPrimaryDateIso(record, field)` & `readRecordPrimaryDateUtcMs(record, field)` (lit `startLocal`/`startUtcMs`, `dueLocal`/`dueUtcMs`, `endLocal`/`endUtcMs` ou `facets.custom[id]`) ;
  • `isRecordPrimaryDateOverdue(record, field, nowMs, todayIso)` (statut actif hors `termine`/`archivable`/`supprime`, `archivedAtMs === null`, `deletedAt === null`, date civile locale `< todayIso` si date seule ou `< nowMs` si horodatée ; jamais `toISOString().slice(0, 10)`) ;
  • `resolveEffectivePriorityForCarnet(record, field, nowMs, todayIso)` (`3.C1` : si en retard et `priorityCode !== 'super'` ➔ `'critique'`, sinon `priorityCode`) ;
  • `formatPrimaryDateDisplay(iso: string | null): string` (`JJ/MM/AAAA` ou `JJ/MM/AAAA HH:mm`) ;
  • `resolvePrimaryDateTone(record, field, opts)` retournant `'supprime' | 'termine' | 'archivable' | 'virtual' | 'overdue' | 'prio:faible' | 'prio:normale' | 'prio:important' | 'prio:urgent' | 'prio:critique' | 'prio:super' | 'default'` selon la précédence validée (`1.A`) : `supprime` > `termine` > `archivable`/archivé > `virtual` > `overdue` > priorité effective > `default`.
▸ `src/compute/recurrenceEngine.ts` : accepter `carnetPrimaryDateField?: RecurrenceAnchorKey` dans `projectRecurrencesForWindow` et `computeNextRecurrenceDate` (prioritaire sur `rule.anchor`, défaut `'start'`, tout en conservant `rule.anchor` en Pass-Through rétrocompatibilité).

TESTS & CAS E/S
▸ Créer `src/__tests__/primaryDateMath.test.ts` et étendre `src/__tests__/recurrenceEngine.test.ts` :
  • Défaut `'start'`, entrée invalide ➔ `'start'`, lecture `start`/`due`/`end`/`custom:date_visite` ;
  • Retard `3.C1` sur `start`/`end`/`custom:*`, non-retard si `termine`/`archivable`/`supprime`, priorité `super` préservée en badge mais ton `'overdue'` en couleur ;
  • Projection récurrence pilotée par `carnetPrimaryDateField` même si `rule.anchor` diffère.

VÉRIFICATIONS
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 45s npm run test:domain`

ACCEPTATION
- Contrats `0` o runtime, `primaryDateMath.ts` couvre 100 % des règles défaut `'start'`, `1.A` et `3.C1`, zéro régression `recurrenceEngine`.
- `/ARCHITECTURE_MAP.md` (table) et `/regles-evolutions/ETAT_REPRISE.md` synchronisés, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 2 : Tri SQL/RAM (`end_local`, `critique_dynamic` C1) & CommandBus Récurrences [Neon]

````
Prompt 2 : Tri SQL/RAM (`end_local`, `critique_dynamic` C1) & CommandBus Récurrences [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/data-engine/` + `src/kernel/`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Rendre le requêteur SQLite/RAM compatible avec le tri `end_local` et le filtre `critique_dynamic` évalué sur `primaryDateField` (`3.C1`), et faire décaler le bon champ de date (y compris `custom:<id>`) par `CommandBus` lors de la complétion/détachement d'une récurrence.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/compute/primaryDateMath.ts`, `src/data-engine/recordsQueryEngine.ts`, `src/data-engine/recordsQueryRamHelpers.ts`, `src/kernel/commandBusHelpers.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/data-engine/recordsQueryEngine.ts` *(compatible `tsconfig.worker.json`)* :
  • `buildOrderBySql` : ajouter le cas `'end_local'` (`r.end_local IS NULL, r.end_local <DIR>, r.updated_at_ms DESC`) ;
  • filtre `priorityFilter` contenant `'critique_dynamic'` : résoudre la colonne selon `normalizePrimaryDateField(query.primaryDateField)` (`start_utc_ms`, `due_utc_ms`, `end_utc_ms`) ; si `primaryDateField` commence par `'custom:'`, appliquer un pré-filtre SQL sur-approximatif (`0` faux négatif : actifs non archivés) et déléguer le filtrage exact à la passe RAM.
▸ `src/data-engine/recordsQueryRamHelpers.ts` : lorsque `priorityFilter` inclut `'critique_dynamic'` avec `primaryDateField` custom (`'custom:*'`), évaluer exactement via `resolveEffectivePriorityForCarnet` / `isRecordPrimaryDateOverdue` de `primaryDateMath.ts`.
▸ `src/kernel/commandBusHelpers.ts` (`execRecurrenceStep`) :
  • lire le Carnet cible via `await dp.getSpace(cid)` et résoudre `normalizePrimaryDateField(space?.payload?.primaryDateField)` (défaut `'start'`) ;
  • décaler la date suivante sur le champ exact (`startLocal`/`startUtcMs`, `dueLocal`/`dueUtcMs`, `endLocal`/`endUtcMs` ou `facets.custom[fieldId]` en préservant l'heure éventuelle et les autres clés `facets`).

TESTS & CAS E/S (coutures réelles sans mock)
▸ Étendre `src/__tests__/storageRepositories.test.ts` : tri `'end_local'` ASC/DESC (nulls en fin), filtre `critique_dynamic` sur `start`, `end` et `custom:date_controle` (`0` faux négatif, élément `termine` exclu).
▸ Étendre `src/__tests__/commandBusAndUndo.test.ts` : `record.complete_recurrence` et `record.detach_recurrence` sur un Carnet configuré en `primaryDateField: 'start'` puis `'custom:date_suivi'`, vérifiant décalage réel + `Undo` + cas négatif (champ date vide).

VÉRIFICATIONS
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 45s npm run test:storage` ➔ `timeout -k 3 45s npm run test:kernel`

ACCEPTATION
- Zéro faux négatif SQL/RAM sur `critique_dynamic` quel que soit `primaryDateField`.
- Décalage récurrence symétrique + `Undo` intact pour `start`, `due`, `end` et `custom:*`.
- Tous les modules `<= 22–26 Ko`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 3 : Thème 4 palettes (`--cami-overdue-*` framboise, 1.A, B1) & `i18n` [Flash]

````
Prompt 3 : Thème 4 palettes (`--cami-overdue-*` framboise, 1.A, B1) & `i18n` [Flash]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/theme/` + `src/i18n/`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Définir les tokens CSS **Rose/Magenta framboise** dédiés « En retard » dans les 4 thèmes, les styles de bordure gauche + cellule Date principale en tout début de ligne (`2.B1`, couleurs `1.A`) et toutes les clés `i18n` associées.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/theme/tokens.css`, `src/theme/base.css` (section `.cami-list-row`), `src/i18n/fr.json`, `src/i18n/recurrenceSummary.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/theme/tokens.css` : ajouter dans les 4 thèmes (`dark`, `forest`, `light`, `leger`) les tokens **Rose/Magenta framboise** (teinte inutilisée par toutes les priorités, statuts et occurrences virtuelles, contraste WCAG AA) :
  • `dark` & `forest` : `--cami-overdue-fg: #f472b6; --cami-overdue-border: #ec4899; --cami-overdue-bg: rgba(236, 72, 153, 0.14);`
  • `light` & `leger` : `--cami-overdue-fg: #9d174d; --cami-overdue-border: #db2777; --cami-overdue-bg: rgba(219, 39, 119, 0.10);`
▸ `src/theme/base.css` *(zéro couleur en dur hors `tokens.css`)* :
  • ajouter `.cami-list-primary-date` placée en 1ʳᵉ position à gauche dans `.cami-list-row` (`font-variant-numeric: tabular-nums`, largeur alignée lisible desktop + compacte sur mobile `<= 640px`, compatible `@media print`) ;
  • styler la bordure gauche de `.cami-list-row` (`border-left: 4px solid ...`) et la couleur de `.cami-list-primary-date` via `[data-row-tone="..."]` pour tous les tons validés (`1.A`) : `supprime`, `termine`, `archivable`, `virtual`, `overdue` (`--cami-overdue-*`), `prio:faible`, `prio:normale`, `prio:important`, `prio:urgent`, `prio:critique`, `prio:super`, `default` — exclusivement via variables `--cami-*`.
▸ `src/i18n/fr.json` *(vocabulaire « élément / Carnet »)* :
  • Modale 3 : champ « Date principale du Carnet (affichage, tri & récurrences) », aide courte, options (`Date de début`, `Échéance`, `Date de fin`) ;
  • Filtres : option de tri « Date principale » ;
  • Brique Récurrences : mention lecture seule (« Ancrée sur la date principale du Carnet : {field} — modifiable dans Réglages du Carnet ») et alerte pédagogique si date vide ;
  • Vue Liste : libellés `aria-label` pour la date principale et l'état « En retard ».
▸ `src/i18n/recurrenceSummary.ts` : accepter `carnetPrimaryDateField` (défaut `'start'`, sans importer `compute/`).

TESTS & VÉRIFICATIONS
▸ Mettre à jour `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` (défaut `'start'` + `carnetPrimaryDateField` transmis) et `src/__tests__/themeAndZoom.test.ts` / `src/__tests__/i18nAndDictionary.test.ts` si nécessaire.
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 45s npm run test:domain`

ACCEPTATION
- Zéro couleur en dur hors `src/theme/tokens.css`, zéro classe `.cami-*` orpheline (`test:guard` vert).
- Tokens framboise `--cami-overdue-*` présents dans les 4 thèmes, `APP_VERSION` inchangée `v2.0.0.0`.
````

---

## Prompt 4 : Préférence Carnet en Modale 3, Option de tri Filtres & Mapper [Helium]

````
Prompt 4 : Préférence Carnet en Modale 3, Option de tri Filtres & Mapper [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/` + `src/renderer/shellCarnetSettingsMapper.ts`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Exposer le réglage « Date principale du Carnet » dans Modale 3 (*Réglages du Carnet actif*), ajouter l'option de tri `'primary_date'` par défaut dans *Affichage & Filtres*, et persister `space.payload.primaryDateField` (défaut `'start'`) via le mapper.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/ui-kit/modalCarnetTypes.ts`, `src/ui-kit/modalCarnetBaseTabs.ts`, `src/ui-kit/viewFiltersTypes.ts`, `src/ui-kit/viewFiltersSections.ts`, `src/renderer/shellCarnetSettingsMapper.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/ui-kit/modalCarnetTypes.ts` : ajouter `primaryDateField: RecurrenceAnchorKey` dans `CarnetSettingsData`.
▸ `src/ui-kit/modalCarnetBaseTabs.ts` : dans l'onglet Général/Options de Modale 3, ajouter un `<select>` accessible (libellés `t()`, non modifiable/retiré en `readOnly`) proposant : `Date de début` (`'start'`), `Échéance` (`'due'`), `Date de fin` (`'end'`), puis dynamiquement les champs personnalisés de `draft.customFields` de type `'date'` ou `'datetime'` (`'custom:<fieldId>'`). Si le champ custom sélectionné est supprimé, retomber proprement sur `'start'`.
▸ `src/ui-kit/viewFiltersTypes.ts` & `src/ui-kit/viewFiltersSections.ts` : ajouter `'primary_date'` en 1ʳᵉ option de `ViewSortBy` (libellé `t(...)` « Date principale ») et en faire la valeur par défaut de `DEFAULT_VIEW_FILTERS.sortBy`.
▸ `src/renderer/shellCarnetSettingsMapper.ts` :
  • `spaceToCarnetSettings` : lire `normalizePrimaryDateField(p.primaryDateField)` (défaut `'start'`) ;
  • `buildUpdatedCarnetPayload` : persister `primaryDateField: normalizePrimaryDateField(next.primaryDateField)` en préservant le Pass-Through ;
  • `buildQuickCarnetSpace` (fallback) : inclure `primaryDateField: 'start'`.

TESTS & CAS E/S (positifs + négatifs)
▸ Étendre `src/__tests__/scopeModals.test.ts`, `src/__tests__/viewFiltersAndZoomPanel.test.ts` et `src/__tests__/universalRenderer.test.ts` :
  • Modale 3 : défaut `'start'`, liste dynamique incluant les champs custom `date`/`datetime` (exclusion `text`/`number`), Enregistrer persiste `primaryDateField`, Annuler restaure la valeur initiale ;
  • Mode `readOnly` : champ non éditable ; suppression d'un champ custom sélectionné ➔ fallback `'start'` ;
  • `DEFAULT_VIEW_FILTERS.sortBy === 'primary_date'`.

VÉRIFICATIONS
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 45s npm run test:ui`

ACCEPTATION
- Modale 3 persiste/restaure `primaryDateField` sans perte Pass-Through ; `DEFAULT_VIEW_FILTERS.sortBy === 'primary_date'`.
- Tous les fichiers `<= 22 Ko`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 5 : Récurrences pilotées par le Carnet & Retrait du sélecteur par élément [Helium]

````
Prompt 5 : Récurrences pilotées par le Carnet & Retrait du sélecteur par élément [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/renderer/` (récurrences) + `src/briques/recurrences/`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Supprimer le choix du champ de date d'ancrage au niveau de chaque élément dans la Brique Récurrences et raccorder l'éditeur, la projection de liste et la complétion d'occurrence sur `space.payload.primaryDateField` (défaut `'start'`).

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/renderer/carnetEditorAndNotice.ts`, `src/renderer/listRecurrenceProjection.ts`, `src/renderer/listCompletionHelpers.ts`, `src/briques/recurrences/index.ts`, `src/briques/recurrences/recurrenceAnchorUi.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/renderer/carnetEditorAndNotice.ts` : transmettre `carnetPrimaryDateField: normalizePrimaryDateField(params.space.payload?.primaryDateField)` dans `extraCtx` au montage de `recurrences`, et résoudre `getAnchorDateIso` / `getExactAnchorDateIso` avec ce champ Carnet.
▸ `src/renderer/listRecurrenceProjection.ts` : lire `normalizePrimaryDateField(space.payload?.primaryDateField)` et le transmettre à `projectRecurrencesForWindow` et au résumé de récurrence.
▸ `src/renderer/listCompletionHelpers.ts` (l. 257–273) : utiliser `normalizePrimaryDateField(ctx.activeSpace.payload?.primaryDateField)` au lieu de `rule.anchor` pour calculer `anchorIso` lors de la complétion de la 1ʳᵉ occurrence d'une série.
▸ `src/briques/recurrences/recurrenceAnchorUi.ts` & `src/briques/recurrences/index.ts` :
  • supprimer le `<select>` de choix de champ d'ancrage par élément ;
  • afficher à la place une mention lecture seule (`t(...)`) indiquant le champ principal configuré sur le Carnet (résolvant son libellé via `Date de début`/`Échéance`/`Date de fin` ou `customDateFields`) ;
  • si la date correspondante est vide sur l'élément édité, afficher l'alerte pédagogique (`4B`) indiquant quel champ renseigner ;
  • aligner l'enregistrement de la règle sur `carnetPrimaryDateField` tout en restant rétrocompatible avec les anciennes règles existantes.

TESTS & CAS E/S (couture réelle + négatifs)
▸ Étendre `src/__tests__/briquesCategoriesRecurrences.test.ts`, `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` et `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` :
  • absence du `<select>` d'ancrage par élément dans le DOM de la brique ;
  • mention lecture seule reflétant `carnetPrimaryDateField` (`'start'`, `'due'`, `'custom:...'`) + alerte pédagogique si date vide ;
  • couture réelle projection + complétion pilotées par `space.payload.primaryDateField`, cycle ouvrir/fermer/`unmount()` propre.

VÉRIFICATIONS
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 45s npm run test:ui`

ACCEPTATION
- Zéro sélecteur de champ d'ancrage dans l'éditeur d'élément ; récurrences 100 % pilotées par Modale 3.
- Tous les fichiers `<= 22 Ko`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 6 : Vue Liste B1, Couleurs 1.A, Tri principal & Recette Chromium [Neon]

````
Prompt 6 : Vue Liste B1, Couleurs 1.A, Tri principal & Recette Chromium [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/renderer/` (liste) + `src/views/list/`
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Raccorder le tri par défaut sur la date principale, afficher la date principale colorée + bordure gauche assortie en tout début de ligne (`2.B1`, couleurs `1.A` avec framboise `En retard`, priorité dynamique `3.C1`) en Vue Liste, puis valider par batterie complète et recette Chromium réelle.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/renderer/workspaceViewBuilder.ts`, `src/renderer/rendererWorkspaceCycleHelpers.ts`, `src/views/list/index.ts`, `src/views/list/listViewRowRenderer.ts`.
▸ Plafonds : ne PAS grossir `src/renderer/rendererWorkspaceCycle.ts` (`26,1 Ko`) ; scinder préventivement dès `22 Ko` (`rendererWorkspaceCycleHelpers.ts` à `22,1 Ko`, `listViewRowRenderer.ts` à `20,8 Ko` ➔ ex. `src/views/list/listViewPrimaryDateHelpers.ts`).

FICHIERS & SPÉCIFICATIONS
▸ `src/renderer/workspaceViewBuilder.ts` :
  • résoudre `filters.sortBy === 'primary_date'` selon `primaryDateField = normalizePrimaryDateField(space.payload?.primaryDateField)` : `'start'` ➔ `'start_local'`, `'due'` ➔ `'due_local'`, `'end'` ➔ `'end_local'`, `'custom:<id>'` ➔ `sortBy: 'facet'` + `sortFacetKey: 'custom.<id>'` ;
  • transmettre `primaryDateField` dans `PaginatedRecordsQuery` (filtre `critique_dynamic` `3.C1`).
▸ `src/renderer/rendererWorkspaceCycleHelpers.ts` *(scission préventive si `> 22 Ko`)* : transmettre `carnetPrimaryDateField` dans le contexte de montage de la Vue Liste.
▸ `src/views/list/index.ts` & `src/views/list/listViewRowRenderer.ts` *(+ helper frère si `> 22 Ko`)* :
  • ordre exact `2.B1` dans `.cami-list-row` : `[Date principale .cami-list-primary-date]` ➔ `[Chevron WBS si parent]` ➔ `[Case Terminé]` ➔ `[Titre]` ➔ `[Icône récurrence]` ➔ métadonnées (Statut, Priorité effective `3.C1`, Catégories, champs secondaires) ➔ `[Case de sélection]` à droite ;
  • appliquer `data-row-tone` via `resolvePrimaryDateTone` (`1.A` : `supprime` > `termine` > `archivable`/archivé > `virtual` > `overdue` framboise > priorité effective > `default`) ;
  • afficher `formatPrimaryDateDisplay(iso)` (ou marqueur discret aligné `—` si vide) ; ne pas dupliquer le badge de cette même date dans les métadonnées secondaires.

TESTS & RECETTE CHROMIUM
▸ Étendre `src/__tests__/listView.test.ts` et `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` : ordre DOM `2.B1`, tons `1.A` (`overdue` framboise vs `critique` rouge vs `super` vs `termine` vs `virtual`), tri `primary_date` sur `start`/`due`/`end`/`custom:*`, priorité dynamique `3.C1`.
▸ Batterie fin de lot (avec ligne `▶ <Lot/Test> — <repère bref> (max <N>s)` avant chaque commande) :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 45s npm run test:guard`
▸ Recette interactive Chromium (`timeout -k 2 10s playwright-cli close-all` avant/après, `1280×800` + `390×844`, `0` erreur console) : ouvrir Modale 3 ➔ vérifier défaut `Date de début` ➔ basculer sur `Échéance` ➔ enregistrer ➔ vérifier ordre `2.B1`, couleurs/bordures `1.A` (dont élément en retard en framboise) et absence du sélecteur d'ancrage dans l'éditeur de récurrence ➔ recharger pour confirmer la persistance.

ACCEPTATION
- Tous tests verts, `dist/assets/index-*.js < 500 kB`, `0` erreur console desktop & mobile.
- `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` synchronisés, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 7 : Audit complet & Assainissement de la série Date principale du Carnet [Neon]

````
Prompt 7 : Audit complet & Assainissement de la série Date principale du Carnet [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit complet en 6 étapes de la série Date principale du Carnet (Prompts 1 à 6) — protocole `/regles-evolutions/GABARITS_AUDITS.md` (§1 & §2)
VERSION : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Auditer en lecture seule la série Date principale du Carnet (Prompts 1 à 6), consigner les constats dans `/regles-evolutions/Audit_Etat_Situation_Date_Principale_Carnet.md`, soumettre les options d'arbitrage et STOPPER avant tout assainissement (Étapes 1–4), puis appliquer le périmètre arbitré, consolider dans `HISTORIQUE_ETAPES_AUDITS.md` et capitaliser (Étapes 5–6).

LECTURES & CIBLES
▸ Profil 2 ciblé : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/GABARITS_AUDITS.md` (§1–§2) et les seuls fichiers créés/modifiés en Prompts 1 à 6 : `contracts/{workerQueries,plugins}.ts`, `compute/{primaryDateMath,recurrenceEngine}.ts`, `data-engine/{recordsQueryEngine,recordsQueryRamHelpers}.ts`, `kernel/commandBusHelpers.ts`, `theme/{tokens,base}.css`, `i18n/{fr.json,recurrenceSummary.ts}`, `ui-kit/{modalCarnetTypes,modalCarnetBaseTabs,viewFiltersTypes,viewFiltersSections}.ts`, `renderer/{shellCarnetSettingsMapper,carnetEditorAndNotice,listRecurrenceProjection,listCompletionHelpers,workspaceViewBuilder,rendererWorkspaceCycleHelpers}.ts`, `briques/recurrences/{index,recurrenceAnchorUi}.ts`, `views/list/{index,listViewRowRenderer}.ts` (+ éventuels sous-modules scindés).
▸ Points de vigilance spécifiques : cohérence `1.A` (`--cami-overdue-*` Rose/Magenta framboise distinct sur les 4 thèmes, précédence `supprime > termine > archivable > virtual > overdue > priorité`), `3.C1` sans faux négatif SQL/RAM sur champs custom, ordre `2.B1` desktop/mobile, plafonds `<= 22–26 Ko` (`rendererWorkspaceCycle*`, `listViewRowRenderer`), absence totale du sélecteur par élément dans Récurrences, rétrocompatibilité Pass-Through des anciens Carnets sans `primaryDateField`.

DÉROULEMENT (6 ÉTAPES — `/regles-evolutions/GABARITS_AUDITS.md §1`)
1. Batterie mécanique bornée (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`) + inspection lecture seule des fichiers ciblés + recette navigateur réel Chromium (`1280×800` + `390×844`, `playwright-cli close-all` avant/après, `0` erreur console) + contrôle par exception `Règles ➔ Code`.
2. Sauvegarder `/regles-evolutions/Audit_Etat_Situation_Date_Principale_Carnet.md` (`EN ATTENTE D'ARBITRAGE`), afficher synthèse + options A/B/C/D + message de commit, et STOPPER à l'Étape 4.
3. Après accord explicite : exécuter Étapes 5–6 (micro-passes `<= 5–6` fichiers si nécessaire, consolidation `HISTORIQUE_ETAPES_AUDITS.md`, suppression rapport temporaire, synchro doc, puis Porte d'arrêt Étape 6 Capitalisation).
````
