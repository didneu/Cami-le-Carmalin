# Collecte cumulative de capitalisation généraliste — Corrections, évolutions, diagnostics et propositions

> **Date de dernière mise à jour :** `31/12/2026`  
> **Portée :** Recueil cumulatif et évolutif de tous les constats, audits, diagnostics, propositions validées, corrections, modifications et ajouts issus des sessions de travail successives de *Cami le Carmalin*.  
> **Modèles sources :** `Hydrogen`, `Helium` & `Neon` (diagnostics, cadrages, propositions et exécutions validées par l'utilisateur) — **Destination :** nouveau chat vierge `Neon` (Mode Max) pour **Étape 6 — Capitalisation généraliste** ([`GABARITS_AUDITS.md §1`](./GABARITS_AUDITS.md)).  
> **Version applicative :** `v2.0.0.0` (inchangée, aucune incrémentation de `APP_VERSION`).  
> **Statut des règles :** ce document est une collecte factuelle autonome cumulative *(lots A–G, I, J, K & L : `0` fichier de règles modifié ; lot H : mise à jour ciblée de `REGLES_CONCEPTION_DEV.md` et `REGLES_UI_UX.md` après accord explicite de l'utilisateur ; lot M : mise à jour ciblée de `INSTRUCTIONS_SYSTEME_AI_STUDIO.md` et `REGLES_PROJET.md` après accord explicite de l'utilisateur — `Option R2`, `MEMO_EXECUTION_COURTE.md` strictement intact — selon `REGLES_PROJET.md §2.0`)*.

---

## Sommaire des lots collectés

- **Lot A** *(sections 1 à 7 ci-dessous)* — **Récurrences V1+V2, résumés français, cyan & masquage par défaut**
- **Lot B** *(sections B.1 à B.7)* — **Correctif 4.1 (rappel), Correctifs UX/Synchro post-4.1 (7 points) & Barre d'outils d'en-tête en icônes seules**
- **Lot C** *(sections C.1 à C.6)* — **Diagnostic pré-Correctif 4.1 (`BILAN_ECARTS_COMPTEURS_TERMINE_RECURRENCES.md`) & spécifications additionnelles (`#header-total-elements`, élément actif unique, dépliage inline complet)**
- **Lot D** *(sections D.1 à D.4)* — **Audit comparatif V1 / Spécifications V2 / Code V2 (post-`4.1d`) & création de `BILAN_ECARTS_COMPTEURS_TERMINE_RECURRENCES.md`**
- **Lot E** *(sections E.1 à E.7)* — **Sous-tranche `4.1e` : Dictée vocale rapide « Nouveau » (`SpeechRecognition` paresseux, Option 1 + Choix A)**
- **Lot F** *(sections F.1 à F.7)* — **Hub « Mes Carnets » & sélecteur `5A`, Fusion intelligente (`smart_merge`) & synchro Drive, grille de recette `RECETTE_UTILISATEUR.md` & préparation du prompt `4.1e`**
- **Lot G** *(sections G.1 à G.7)* — **Diagnostic approfondi d'affichage des occurrences virtuelles, cadrage récurrences multi-dates & projection (passé + à venir + annuel), et création des 4 prompts dédiés (`CORRECTIF_RECURRENCES-PROMPTS_ACTIFS.md`)**
- **Lot H** *(sections H.1 à H.7)* — **Correctifs Multi-postes (Carnet bloqué en lecture seule sur un autre ordinateur), Connexions Locales / Android (SAF) inactives & Mise à jour validée des règles et de la documentation**
- **Lot I** *(sections I.1 à I.7)* — **Diagnostic causes racines #3 (absence de mode « sans récurrence » par défaut), #4 (case « Terminé » sans effet), #5 (occurrences virtuelles sur éléments inactifs) & rédaction de `PROMPTS_ACTIFS.md` (2 prompts `[Helium]` + 1 audit N+1 `[Neon]`)**
- **Lot J** *(sections J.1 à J.7)* — **Diagnostic causes racines #6 (confirmation de sortie intempestive), #7 (retour à l'URL précédente après Enregistrer), #8 (infobulle manquante sur la case de sélection), ajout des Prompts 4 `[Helium]` + 5 N+1 `[Neon]` dans `PROMPTS_ACTIFS.md` & mise à jour de `PLANNING_PROMPTS_FREETIER.md`**
- **Lot K** *(sections K.1 à K.7)* — **Diagnostic complet Point #6 (Drag & Drop éléments imbriqués + boutons Ligne 2/Modale 1), écart de 8 icônes Clay 3D vs V1, bascule totale Ligne 2 par clic `#brand-logo` sans chevron, allègement démarrage `Option L1` (`491 Ko` ➔ `< 400 Ko`) & remplacement de `PROMPTS_ACTIFS.md` + `PLANNING_PROMPTS_FREETIER.md` (4 prompts `[Helium]`, zéro audit)**
- **Lot L** *(sections L.1 à L.7)* — **Connexion Google Drive en preview AI Studio sans Firebase (`.env.local`), diagnostic *taratata* (maître invisible / 1ʳᵉ ligne occurrence), barre de progression minimaliste fixe en bas (tous cas), audit comparatif V1/V2 (`SUIVI_ECARTS_V1_V2.md`), arbitrages parité V1 (récurrences/exceptions DnD, maître inactif zéro calcul, WBS strict sans « parent seul », titre `<span role="button">`, recherche ancêtres & brouillons) & génération de `PROMPTS_ACTIFS.md` + `PLANNING_PROMPTS_FREETIER.md` (5 prompts + 1 audit N+1)**
- **Lot M** *(sections M.1 à M.7 en fin de document)* — **Correctifs récurrences virtuelles (`Option 1B`), repliage au 2ᵉ clic sur occurrence virtuelle (`Option 2A`), bouton icône crayon seule « Modifier l'élément maître » (`Option 3A`), verrouillage gouvernance Profil 2 & devoir d'alerte (`Option R2`), plus diagnostics ouverts (réactivation d'élément récurrent terminé, accès aux données de diagnostic, causes profondes des écarts V1/V2)**
- **Prompt clé en main (`§8`)** — *Prompt généraliste auto-adaptatif d'analyse des causes profondes, failles de barrières et capitalisation durable couvrant dynamiquement tous les lots présents dans `COLLECTE_CAPITALISATION.md`*

---

## Lot A — Récurrences V1+V2, résumés français, cyan & masquage par défaut

### Table des matières (Lot A)

- **1. Contexte, demandes initiales & décisions utilisateur validées** — *Portée exacte et contraintes respectées*
- **2. Inventaire complet des fichiers créés et modifiés** — *28 fichiers `src/` et `src/templates/` + référence `tokens.css` (tailles et lignes exactes)*
- **3. Détail des corrections, modifications et ajouts** — *6 volets fonctionnels et techniques*
- **4. Anomalies rencontrées, causes racines et correctifs appliqués** — *TS, tests négatifs, affichage CSS, divergence `compile_applet` vs `vite build`*
- **5. Vérifications exécutées et métriques observées** — *Tests, `lint`, `build`, `dist/`, `test:guard`, recette Chromium desktop & mobile*
- **6. Points de vigilance & écarts résiduels relevés** — *À statuer par `Neon` avant toute capitalisation*
- **7. Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`)** — *Détecteurs mécaniques prioritaires & règles normatives candidates (`Test des 3 OUI`)*
- **8. Prompt court clé en main pour chat vierge `Neon`** — *Optionnel, prêt à copier-coller (multi-lots)*

---

## 1. Contexte, demandes initiales & décisions utilisateur validées

### Demandes chronologiques de l'utilisateur
1. Comprendre pourquoi les occurrences des éléments récurrents ne s'affichaient pas.
2. Aligner le fonctionnement des récurrences sur la V1 tout en intégrant les ajouts V2 (dates de fin, nombre d'occurrences, **durées**).
3. Rendre les résumés en français simple aussi clairs que dans la V1 et les afficher dans la modale d'édition.
4. Exigences explicites complémentaires :
   - **Couleur cyan dédiée** aux occurrences virtuelles via les variables CSS prévues dans `src/theme/tokens.css`.
   - **Invisibilité par défaut** des occurrences virtuelles ; affichage/masquage piloté par le bouton **Récurrences** (`show_recurrences`) de la barre d'outils.

### Réponses validées avant implémentation
1. **Horizon par défaut = 12 mois glissants** (début du mois local courant → `+12 mois`, plafonné anti-saturation) : **OUI**.
2. **Bouton `show_recurrences` désactivé** = comportement V1 (la **fiche maître réelle reste visible**, seules les **occurrences virtuelles sont masquées**) : **OUI**.
3. **Affichage du résumé en français simple dans la modale d'édition** = **uniquement dans l'en-tête/haut de la section *Récurrences*** (rien à côté des dates dans le bloc essentiel) : **EXPLICITE**.

### Contraintes projet respectées
- `APP_VERSION` maintenue à `2.0.0.0`.
- Zéro modification des fichiers de règles existants dans `/regles-evolutions/`.
- Zéro import depuis `/reference_historique_v1/`.
- Zéro couleur hexadécimale en dur hors `src/theme/tokens.css`.
- Respect strict du DAG (`src/__tests__/architectureGuard.test.ts` : `theme`, `ui-kit`, `i18n` ne doivent pas importer `src/compute/`).
- Plafond dur des modules `src/**/*.ts` (`<= 26 Ko` / `<= 800` lignes) et budget bundle boot (`dist/assets/index-*.js < 500 kB`).

---

## 2. Inventaire complet des fichiers créés et modifiés

*(Tailles et nombres de lignes mesurés sur disque au `28/12/2026`.)*

### Fichiers créés (2)
| Fichier | Lignes | Octets | Rôle |
| :--- | ---: | ---: | :--- |
| `src/i18n/recurrenceSummary.ts` | 405 | 16 668 | Formateur canonique pur en français naturel (court & long), zéro DOM, zéro import `src/compute/` |
| `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` | 352 | 11 037 | Tests unitaires V1+V2 (`anchor`, `businessDaysOnly`, `duration`, résumés FR, horizon 12 mois, `Du`/`Au` post-projection, masquage par défaut) |

### Fichiers applicatifs modifiés (22)
| Fichier | Lignes | Octets | Nature de la modification |
| :--- | ---: | ---: | :--- |
| `src/i18n/fr.json` | 1 079 | 70 539 | Ajout des clés FR naturelles de récurrence (l. 633–706) |
| `src/contracts/workerQueries.ts` | 464 | 16 545 | Ajout de `anchor?: 'due' \| 'start'` et `businessDaysOnly?: boolean` sur `RecurrenceRuleSpec` |
| `src/compute/recurrenceMath.ts` | 300 | 10 588 | Extraction de `anchor` et `businessDaysOnly` dans `extractRecurrenceRule` |
| `src/compute/recurrenceEngine.ts` | 417 | 14 842 | `adjustToBusinessDay`, `isWeekendIso`, déduplication `emittedDates`, `skipWeekendDaily`, `isSeriesEligible(record, anchor)` + correction anti-fallback sur chaîne invalide |
| `src/kernel/commandBusHelpers.ts` | 438 | 21 182 | `execRecurrenceStep` calcule `deltaDays` selon `anchor` (`dueLocal ?? startLocal` vs `startLocal ?? dueLocal`) |
| `src/renderer/listRecurrenceProjection.ts` | 295 | 11 320 | Horizon 12 mois glissants (`MAX_EXPAND_PER_SERIES = 400`), support FR/EN + `enabled === false`/`isRecurring === false`, fiche maître toujours visible, masquage des seules virtuelles + `hiddenRecurrencesCount`, `dateRange` post-projection |
| `src/renderer/rendererWorkspaceCycleHelpers.ts` | 597 | 22 088 | Contournement du pré-filtre SQL `dateRange` quand la projection active est requise, limite `Math.max(pageLimit, 500)`, `visibleCount = projected.records.length` |
| `src/templates/01-carnet-echeances.json` | 41 | 961 | `"hideRecurrencesByDefault": true` |
| `src/renderer/templateRegistry.ts` | 279 | 9 830 | Valeur par défaut `hideRecurrencesByDefault: blueprint.hideRecurrencesByDefault ?? true` |
| `src/renderer/shellCarnetSettingsMapper.ts` | 288 | 18 444 | Les 2 valeurs par défaut passées à `true` (l. 231, 282) |
| `src/renderer/universalRenderer.ts` | 505 | 18 179 | `hideRec = ...hideRecurrencesByDefault !== false` (l. 288, 432) |
| `src/ui-kit/viewFiltersTypes.ts` | 223 | 7 297 | `showRecurrences: overrides?.showRecurrences ?? false` (l. 148) |
| `src/briques/recurrences/recurrenceHelpers.ts` | 411 | 15 618 | Ajout mode de fin `'duration'`, `DURATION_UNITS`, `durationAmount`/`durationUnit`, `hasActiveRecurrenceRule`, `readStartDateIso` ancre-dépendant, validation/sérialisation `'duration'`, délégation de `summarizeRecurrenceRule` à `formatRecurrenceHumanSummary` |
| `src/briques/recurrences/index.ts` | 638 | **25 258** | Contrôles UI `'duration'`, listeners live `input`+`change`, hooks `getAnchorDateIso` & `subscribeDatesChange`, alerte `no_anchor_warning`, résumé `summary_none` |
| `src/ui-kit/elementEditorReminders.ts` | 305 | 10 419 | `.cami-editor-accordion-title-wrap`, `.cami-editor-accordion-summary`, `AccordionHandle.setSummary(text)` |
| `src/ui-kit/elementEditorTypes.ts` | 208 | 6 239 | Ajout optionnel `subscribeDatesChange` dans `ElementEditorBriqueMounter` et `EditorSectionsContext` |
| `src/ui-kit/elementEditorSections.ts` | 344 | 11 551 | Résumé FR live affiché **uniquement** dans l'en-tête de l'accordéon *Récurrences* (visible replié/déplié), mise à jour sur `patchedOnPatch` et `syncRecurrenceSummary()`, ouverture initiale si règle active |
| `src/ui-kit/elementEditorModal.ts` | 543 | 19 164 | Câblage `dateListeners`, `subscribeDatesChange`, `notifyDatesChange()` sur `timeMode`/`dueLocal`/`startLocal`, nettoyage `dateListeners.clear()` |
| `src/renderer/carnetEditorAndNotice.ts` | 492 | 17 939 | Promotion `timeMode === 'none'` → `'date_only'` à la sauvegarde si règle active avec `startLocal`/`endLocal`, passage live `startLocal`/`dueLocal`/`getAnchorDateIso`/`subscribeDatesChange` à la brique |
| `src/views/list/listViewRowRenderer.ts` | 591 | 20 822 | Classe `.cami-list-row--virtual-occurrence` + `data-virtual-occurrence="true"`, tooltip enrichi avec `formatRecordRecurrenceHumanSummary`, affichage `dueLocal ?? startLocal` |
| `src/views/list/listViewRowDetails.ts` | 461 | 17 857 | Remplacement de l'ancien `formatRecurrenceSummary` dupliqué (qui affichait `"3 month"`) par `readRecurrenceSummaryInput` + `formatRecordRecurrenceHumanSummary` |
| `src/theme/base.css` | 4 580 | 124 358 | Styles `.cami-brique-recurrence-anchor-hint`, `.cami-editor-accordion-title-wrap`, `.cami-editor-accordion-summary` (cyan), `.cami-list-row--virtual-occurrence` (bordure pointillée/fond/titre/date cyan via tokens), et correctif `flex-wrap` sur `.cami-brique-recurrence-end-row` (l. 2306–2326) |

### Fichiers de tests existants modifiés (3)
| Fichier | Lignes | Octets | Nature de la modification |
| :--- | ---: | ---: | :--- |
| `src/__tests__/briquesCategoriesRecurrences.test.ts` | 729 | 27 870 | Ajout de `durationAmount: 3, durationUnit: 'month'` dans le helper `makeRule` |
| `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` | 767 | 34 669 | Mise à jour Flux 4 pour sémantique V1+V2 (maître visible quand masqué, virtuelles cachées par défaut, toggle cyan `.cami-list-row--virtual-occurrence`, en-tête modale `'Hebdomadaire'` sans résumé dans `.cami-editor-essential`, complétion occurrence) |
| `src/__tests__/templateCarnet1.test.ts` | 281 | 11 499 | Assertion l. 138 passée de `hideRecurrencesByDefault === false` à `true` |

### Références lues / non modifiées importantes
- `src/theme/tokens.css` (743 l., 23 412 octets) — définissait déjà les tokens cyan dans les 4 thèmes :
  - Thème 1 (l. 219–221) : `#082f49` / `#67e8f9` / `#06b6d4`
  - Thème 2 (l. 380–382) : `#042f2e` / `#5eead4` / `#14b8a6`
  - Thème 3 (l. 541–543) : `#ecfeff` / `#0e7490` / `#0891b2`
  - Thème 4 (l. 702–704) : `#cffafe` / `#155e75` / `#0e7490`
- `src/renderer/headerToolbarBuilder.ts` (l. 104–108) — bouton `show_recurrences` (`iconId: '42B'`, `pressed: ctx.showRecurrences`) existait déjà.
- `src/__tests__/recurrenceEngine.test.ts` (747 l., 22 382 octets) — non modifié, utilisé comme garde de non-régression (test négatif l. 616).

---

## 3. Détail des corrections, modifications et ajouts

1. **Formateur canonique en français naturel (`src/i18n/recurrenceSummary.ts` + `src/i18n/fr.json`) :**
   - Exports : `formatRecurrenceDateFr`, `formatRecurrenceDurationFr`, `readRecurrenceSummaryInput`, `formatRecurrenceHumanSummary`, `formatRecurrenceShortLabel`, `formatRecordRecurrenceHumanSummary`, `formatRecordRecurrenceShortLabel`.
   - Supprime définitivement l'affichage brut en anglais (`"3 month"`).
   - Clés ajoutées dans `fr.json` : `every_*`, `on_day`, `on_nth_weekday`, `weekday_full_*`, `month_*`, `day_first`, `list_and`, `short_*`, `summary_none`, `summary_business_days`, `summary_count_one/many`, `summary_duration`, `end_duration`, `duration_amount_label`, `duration_unit_label`, `dur_*`, `unit_*`, `no_anchor_warning`, `error_duration_amount`.
   - Placé dans `src/i18n/` pour respecter la règle DAG (`ui-kit`, `briques`, `views`, `renderer` autorisés, zéro import `src/compute/`).
2. **Moteur de calcul & noyau (`workerQueries.ts`, `recurrenceMath.ts`, `recurrenceEngine.ts`, `commandBusHelpers.ts`) :**
   - Support complet de `anchor` (`'due' | 'start'`) et `businessDaysOnly` (saut sam./dim. en quotidien intervalle 1 ; report sam./dim. → lundi sinon).
   - Déduplication des dates émises (`emittedDates`) après report sur jour ouvré.
   - `execRecurrenceStep` aligné sur `rule.anchor` pour `deltaDays`.
3. **Projection fenêtrée V1+V2 & masquage par défaut (`listRecurrenceProjection.ts`, `rendererWorkspaceCycleHelpers.ts`, 5 points de défaut) :**
   - Fenêtre glissante de **12 mois** (`monthStartIso` → `addCalendarMonths(todayIso, 12)`), plafond `MAX_EXPAND_PER_SERIES = 400`.
   - Pré-filtre SQL `dateRange` contourné lorsque la projection virtuelle est active, avec filtrage `matchesExplicitDateRange` appliqué **après** projection (inclut les séries démarrées avant `fromIso`).
   - `hideRecurrencesByDefault: true` / `showRecurrences: false` par défaut ; lorsqu'elles sont masquées, la fiche maître reste visible et `hiddenRecurrencesCount` remonte le nombre d'occurrences virtuelles masquées (sans dupliquer le slot `originDate === anchorIso` du maître).
4. **Brique `recurrences` & Modale d'édition :**
   - Mode de fin `'duration'` (`amount` + `unit`: `day`/`week`/`month`/`year`) complet : UI, validation stricte (`>= 1`), sérialisation canonique, round-trip.
   - Résumé live `input`+`change` même en erreur de validation ; alerte `no_anchor_warning` si règle active sans date ; libellé `summary_none` si aucune règle.
   - En-tête de l'accordéon *Récurrences* dans la modale : affiche `formatRecordRecurrenceShortLabel` en cyan (même replié), mis à jour dynamiquement à la modification des dates ou de la règle ; **aucun texte de récurrence à proximité des dates dans le bloc essentiel**.
5. **Vue Liste & style cyan (`listViewRowRenderer.ts`, `listViewRowDetails.ts`, `base.css`) :**
   - Lignes virtuelles marquées `.cami-list-row--virtual-occurrence` et `data-virtual-occurrence="true"`, bordure pointillée, fond, titre et date pilotés exclusivement par `--cami-recurrence-border/bg/fg`.
   - Tooltip de l'icône de récurrence enrichi avec la phrase française complète.
6. **Tests :**
   - Mise à jour de `briquesCategoriesRecurrences.test.ts`, `listCountersDoneRecurrencesFlow.test.ts`, `templateCarnet1.test.ts`.
   - Création de `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` (5 tests couvrant `anchor`, `businessDaysOnly`, `duration`, résumés FR, horizon 12 mois, `Du`/`Au` post-projection et masquage par défaut).

---

## 4. Anomalies rencontrées, causes racines et correctifs appliqués

| # | Symptôme / Erreur | Cause racine exacte | Correctif appliqué |
| :--- | :--- | :--- | :--- |
| 1 | `TS` dans `briquesCategoriesRecurrences.test.ts:195` | `makeRule` ne fournissait pas les nouveaux champs requis `durationAmount`/`durationUnit` de `RecurrenceEditorRule` | Ajout de `durationAmount: 3, durationUnit: 'month'` |
| 2 | `recurrenceEngine.test.ts:616` en échec (`computeNextOccurrenceAfter(badStart, ...)` retournait une date au lieu de `null`) | Dans `isSeriesEligible`, quand la date primaire était une chaîne explicitement invalide (`'2026-02-30'`), elle retombait silencieusement sur `fallback` (`dueLocal`) | N'utiliser `fallback` que si `primary === null \|\| primary === undefined` ; si `typeof primary === 'string'`, retourner `parseIsoDateParts(primary)` directement |
| 3 | `templateCarnet1.test.ts:138` en échec (`true !== false`) | Le test vérifiait l'ancien défaut `hideRecurrencesByDefault: false` | Aligné sur la décision produit `true` |
| 4 | Erreurs TS dans le nouveau test `recurrenceV2SummariesAndAnchor.test.ts` (détectées par `lint_applet`) | Fixture `makeRecord` non alignée sur `CanonicalRecord` (`recordKind`, `'a_faire'`, champs manquants) et `readRecurrenceEditorRule` appelé avec 2 args au lieu d'1 (et `startLocal` manquant) | Aligné strictement sur `CanonicalRecord` (`kind: 'element'`, `statusCode: 'active'`, tous champs requis) et appel à 1 argument avec `startLocal: null` |
| 5 | Libellé **`"Pendant une durée"` tronqué en `"Pendant une dur"`** dans la modale desktop (détecté en recette visuelle Chromium `r1-rec-modal-desktop.png`) | `.cami-brique-recurrence-end-row` utilisait une grille `repeat(auto-fit, minmax(140px, 1fr))` donnant la même largeur (~145 px) aux 3 contrôles | Remplacé par `display: flex; flex-wrap: wrap` avec `flex: 1 1 215px; min-width: 195px` sur `:first-child`, `flex: 0 1 88px` sur `input[type="number"]`, `flex: 1 1 120px` sur le second `select`/`input[type="date"]` (largeur mesurée post-fix : **`235,69 px`**) |
| 6 | Échec ponctuel d'`architectureGuardDist.test.ts` (`index-DD6c1oJc.js` à `778.41 kB > 500 kB`) | `compile_applet` exécuté en parallèle produit un bundle `dist/assets/index-*.js` non optimisé, écrasant celui de `vite build` | Exécuter `npm run build && npm run test:guard` séquentiellement (bundle prod vérifié : **`474.86 kB`**) |

---

## 5. Vérifications exécutées et métriques observées

- **`npm run lint` (`lint_applet`) :** ✅ `tsc --noEmit && tsc -p tsconfig.worker.json --noEmit` — `0` erreur.
- **Suite complète `npm test` :** ✅ `54/54` fichiers, `407/407` tests passés, `0` échec (`84 433 ms`) *(exécuté avant la création/finalisation du correctif TS du nouveau fichier ; le nouveau fichier a été relancé ensuite)*.
- **Nouveau test `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` :** ✅ `5/5` passés après correctif TS (`2 114 ms`).
- **`npm run check-version` :** ✅ `v2.0.0.0` cohérente.
- **`npm run build` (`vite build`) :** ✅ `1.36 s` :
  - `dist/assets/index-DZBrhW5p.js` : **`474.86 kB`** (`gzip: 140.47 kB`, `< 500 kB`).
  - `dist/assets/index-Qf1bCRBJ.css` : `119.12 kB` (`gzip: 14.74 kB`).
  - Chunks paresseux conservés hors boot : `recurrenceEngine-Cl9lONu1.js` (`13.98 kB`), `recurrenceEngine-f1m5rm5T.js` (`4.38 kB`), `recurrenceMath-ClVDA0qg.js` (`4.28 kB`), `recurrenceSummary-D38PFiQ0.js` (`7.75 kB`), `recurrences-DE0VfPCr.js` (`17.18 kB`).
- **`npm run test:guard` (sur `dist/`) :** ✅ `2/2` fichiers (`architectureGuard.test.ts` `11/11`, `architectureGuardDist.test.ts` `4/4`).
- **Recette navigateur réel Chromium (`playwright-cli`, `close-all` avant/après) :**
  - Desktop `1440×900` — création *Carnet d'échéances* → création *« Point hebdo équipe »* (`2026-12-28`, hebdo Lun+Mer, fin *Pendant une durée* `3 Mois`) :
    - Par défaut : `1 élément`, `25 récurrence(s) masquée(s)`, `hiddenCount: 0`, `aria-pressed="false"`.
    - Après clic **Récurrences** : `26 éléments`, `shownCount: 25`, `aria-pressed="true"`, styles calculés cyan (`borderColor: rgb(6, 182, 212)`, `backgroundColor: rgb(8, 47, 73)`), dates `2026-12-28` → `2027-03-24`.
    - Après re-clic **Récurrences** : `virtualsAfterHide: 0`, `rowsAfterHide: 1` (maître toujours visible), `pressed: "false"`.
    - Modale post-fix CSS : sélecteur *« Pendant une durée »* intégralement lisible (`235.69 px`), résumé présent uniquement en haut de la section *Récurrences*.
  - Mobile `390×844` : `scrollWidth: 390`, `clientWidth: 390` (**zéro débordement horizontal**), lignes cyan pointillées lisibles.
  - Console : **`0` erreur, `0` warning**.

---

## 6. Points de vigilance & écarts résiduels relevés

1. **Test orphelin de `package.json` :** `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` n'est **pas encore inscrit** dans le script `"test"` de `package.json` (qui exécute actuellement `54` fichiers). Il passe `5/5` en exécution directe mais ne sera pas rejoué automatiquement par `npm test` tant qu'il n'est pas ajouté.
2. **Veille préventive taille `> 22 Ko` (signalée par `architectureGuardDist.test.ts`) :**
   - `src/renderer/rendererWorkspaceCycle.ts` (`25.5 Ko`)
   - **`src/briques/recurrences/index.ts` (`24.7 Ko` / `25 258` octets)** — très proche du plafond dur `26 Ko` ; toute évolution future devra découper le DOM en sous-module.
   - `src/data-engine/recordsRepository.ts` (`24.1 Ko`)
   - `src/data-engine/backupZipImporter.ts` (`24.1 Ko`)
3. **Dispersion d'un même défaut booléen (`hideRecurrencesByDefault` / `showRecurrences`) :** le défaut est répété à 5 endroits (`01-carnet-echeances.json`, `templateRegistry.ts`, `shellCarnetSettingsMapper.ts` ×2, `universalRenderer.ts` ×2, `viewFiltersTypes.ts`), ce qui a exigé une mise à jour coordonnée multi-fichiers.
4. **Répétition visuelle mineure dans la modale dépliée :** quand la section *Récurrences* est dépliée, la phrase complète apparaît à la fois en cyan dans l'en-tête de l'accordéon et en blanc gras sur la première ligne du corps (pratique pour le direct mais signalé à titre d'information).
5. **Non vérifié explicitement en navigateur (couvert uniquement en tests unitaires) :** cas `anchor: 'start'`, case `businessDaysOnly`, filtrage `Du`/`Au` en UI sur une série antérieure à `fromIso`, thème clair (#3/#4) des occurrences cyan, et mode `duration` invalide (`0`/négatif) dans la modale.
6. **Note environnement `compile_applet` vs `npm run build` :** `compile_applet` écrase `dist/assets/index-*.js` par une version non optimisée (`778 kB`) incompatible avec le contrôle de budget `architectureGuardDist.test.ts` (`< 500 kB`) ; toujours terminer par `npm run build` avant `npm run test:guard`.

---

## 7. Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`)

*(À filtrer par `Neon` selon `GABARITS_AUDITS.md §1` : priorité aux détecteurs mécaniques + auto-tests synthétiques, puis `1–3` phrases normatives généralistes selon le `Test des 3 OUI`, sans surcharger les règles.)*

### A. Détecteurs mécaniques prioritaires (avec auto-tests synthétiques dans `architectureGuard*.test.ts`)
1. **Détection de fichiers `src/__tests__/*.test.ts` non référencés dans `package.json` `"test"` :** empêche qu'un nouveau fichier de test (comme `recurrenceV2SummariesAndAnchor.test.ts`) reste exécuté une seule fois puis ignoré par `npm test`.
2. **Contrôle de l'absence de formatage brut d'énumérations internes ou de duplication de formateurs métier entre `views/`, `briques/` et `ui-kit/` :** privilégier un formateur pur unique dans une couche basse compatible DAG (`src/i18n/`).
3. **Alerte / rappel sur les résultats `dist/` non optimisés :** vérifier explicitement dans `test:guard` (ou sa doc) la séparation stricte `npm run build` (prod) → `test:guard`, et ne jamais exécuter `compile_applet` en parallèle de `architectureGuardDist.test.ts`.

### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max dans le seul fichier canonique compétent)
1. **Repli interdit sur donnée explicite invalide (`REGLES_CONCEPTION_DEV.md`) :** lorsqu'un champ principal (date, identifiant, ancre) est explicitement renseigné sous forme invalide, la validation doit le rejeter (`null` / erreur) et ne jamais retomber silencieusement sur un champ secondaire (repli autorisé uniquement si `null | undefined`).
2. **Ordre de filtrage des projections virtuelles (`REGLES_CONCEPTION_DEV.md` / `ARCHITECTURE_TECHNIQUE.md`) :** tout filtre de plage temporelle (`dateRange`) doit être appliqué **après** expansion des entités virtuelles (en contournant tout pré-filtre SQL qui exclurait une série mère antérieure à `fromIso`).
3. **Source unique des formateurs affichables (`REGLES_CONCEPTION_DEV.md` / `REGLES_UI_UX.md`) :** tout résumé en langage naturel partagé entre plusieurs couches (`ui-kit`, `briques`, `views`, `renderer`) vit dans un module pur de `src/i18n/` (zéro dépendance `src/compute/`, zéro unité anglaise brute exposée à l'utilisateur).
4. **Lignes mixtes de formulaires `<select>` + saisie courte (`REGLES_UI_UX.md`) :** préférer `flex-wrap` avec `min-width` dimensionnée pour les libellés français les plus longs plutôt qu'une grille à colonnes `1fr` égales qui tronque silencieusement les options.
5. **Source unique des valeurs par défaut de filtrage (`REGLES_CONCEPTION_DEV.md`) :** lors d'un changement de défaut booléen (`hide*ByDefault` / `show*`), centraliser la constante ou vérifier systématiquement par `grep` tous les mappers, registres de templates et tests de contrat.

---

## 8. Prompt court clé en main pour chat vierge `Neon` (capitalisation généraliste multi-lots — causes profondes & failles de barrières)

````
Capitalisation généraliste (Étape 6) — Causes profondes & réduction durable des bugs résiduels [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Étape 6 — Capitalisation généraliste (`GABARITS_AUDITS.md §1`) sur l'intégralité des lots documentés dans `/regles-evolutions/COLLECTE_CAPITALISATION.md`
VERSION : Ne pas incrémenter APP_VERSION (conserver la version courante de `/regles-evolutions/ETAT_REPRISE.md`)

OBJECTIF
Identifier les **causes profondes systémiques** qui ont permis à de nombreux bugs et erreurs résiduels d'apparaître dans l'application **malgré** les tests, garde-fous, audits et correctifs déjà en place, puis capitaliser ces enseignements **de manière strictement généraliste** dans les règles, la méthodologie et les garde-fous afin de réduire durablement le taux d'erreurs résiduelles lors des conceptions et implémentations futures (zéro rustine ad hoc liée à un bug isolé, zéro duplication, zéro alourdissement inutile).

DÉROULEMENT
1. **Lecture ciblée** : lire `/regles-evolutions/COLLECTE_CAPITALISATION.md` (dynamiquement tous les lots listés dans `## Sommaire des lots collectés`), `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/GABARITS_AUDITS.md` (§1) et les seules sections pertinentes des fichiers canoniques candidats (`REGLES_CONCEPTION_DEV.md`, `REGLES_UI_UX.md`, `MEMO_EXECUTION_COURTE.md`).
2. **État factuel en lecture seule** : distinguer les correctifs/évolutions déjà livrés des prompts encore en attente, et vérifier sur le dépôt actuel quels points de vigilance structurels restent ouverts vs soldés (ex. couverture réelle des scripts de test, plafonds, cohérence des garde-fous, synchronisation documentaire).
3. **Analyse des causes profondes & failles de barrières (cœur de la mission)** : regrouper les anomalies récurrentes multi-lots en **familles transversales et généralistes de défaillances** (sans les limiter aux fonctionnalités propres au projet actuel). Pour chaque famille, répondre explicitement à la question **« Pourquoi ces défauts ont-ils traversé nos filets ? »** sur les 4 étages du cycle :
   • **Conception / Cadrage / Prompts** (`Phases 2–8`) : sources de vérité non centralisées, cas limites/temporels/négatifs ou exigences de parité/migration absents des spécifications ;
   • **Implémentation** (`Phase 9`) : corrections locales sur symptôme au lieu de la cause racine, duplications de défauts/règles, replis silencieux ou pertes de données ;
   • **Tests automatisés & Garde-fous** (`Phase 10`) : illusion de couverture (tests unitaires isolés/mockés masquant des coutures cassées en réel, parcours directs/responsive non exercés, tests orphelins, angles morts DOM/CSS/build) ;
   • **Audits & Recette visuelle** (`N+1`/`N+2`/navigateur) : contrôles centrés sur le chemin nominal ou insuffisamment outillés sur les états limites, interactions réelles et régressions visuelles.
4. **Plan de capitalisation généraliste priorisé par levier préventif le plus en amont** : mapper chaque famille de causes profondes à la barrière la plus efficace et durable, en 4 catégories sans doublon (en privilégiant le durcissement ou la fusion de règles existantes plutôt que l'empilement, et en respectant strictement les plafonds de taille des fichiers de règles) :
   • **(a) Détecteurs mécaniques + auto-tests synthétiques (`src/__tests__/architecture*Guard*.ts`)** — priorité absolue (coût cognitif nul pour les sessions futures, bloquent automatiquement des classes entières de défauts) ;
   • **(b) Renforcement des barrières de conception, tests & audits (`METHODOLOGIE_EVOLUTION.md`, `GABARITS_AUDITS.md`, `MEMO_EXECUTION_COURTE.md`)** — fermer les angles morts récurrents entre tests « verts » et bugs réels (conception des cas limites/négatifs, tests de couture réels vs mocks, parité de migration, critères de recette/audit) ;
   • **(c) Règles normatives généralistes concises (`REGLES_CONCEPTION_DEV.md` ou `REGLES_UI_UX.md`)** — strict « Test des 3 OUI », `1–3` phrases max par règle dans le seul fichier canonique compétent ;
   • **(d) Actions ponctuelles d'hygiène & synchronisation hors règles intangibles** (ex. reliquats ouverts dans le dépôt ou documents vivants).
5. **Arbitrage & STOP obligatoire** : pour chaque proposition, indiquer la famille de causes profondes neutralisée, l'étage du cycle sécurisé, le fichier cible et l'impact taille/plafond. Présenter des options numérotées (`Option A` complète / `Option B` garde-fous mécaniques + barrières de test/audit seuls / `Option C` à la carte / `✅ 0 ajustement`) et **STOPPER sans modifier aucun fichier de règles, de code ni de prompts avant mon accord explicite (`REGLES_PROJET.md §2.0`)**.
6. **Après accord — Découpage en prompts Free Tier & inscription dans les fichiers dédiés (zéro implémentation directe)** : une fois mon accord validé sur l'option retenue, ne pas implémenter les modifications dans ce chat ; découper le périmètre retenu (détecteurs mécaniques + auto-tests, mises à jour ciblées des règles/méthodologie/gabarits, hygiène) en **prompts courts et autonomes organisés en tranches selon le plan Free Tier prévu** (`REGLES_PROJET.md §1.2`, `METHODOLOGIE_EVOLUTION.md §2.8 & §3.1`, `Option 10A`, `1` prompt = `1` nouveau chat vierge, modèle IA conseillé `[Flash|Hydrogen|Helium|Neon]` par prompt + `1` court prompt d'audit `N+1` `[Neon]` si `N >= 2` ou lot critique). Inscrire directement les prompts au format Obsidian (blocs bruts 4 accents graves, par paquets `<= 25 Ko`) dans `/regles-evolutions/PROMPTS_ACTIFS.md` (sans les afficher dans le chat) et mettre à jour le calendrier prudent Free Tier dans `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md` (en livrant uniquement un bref résumé `3–5` lignes en réponse). Si un prompt prévoit d'ajuster `/regles-evolutions/INSTRUCTIONS_SYSTEME_AI_STUDIO.md`, y inclure le rappel explicite de copier-coller son bloc brut dans le panneau *System Instructions* d'AI Studio.
````

---

## Lot B — Correctif 4.1 (rappel), Correctifs UX/Synchro post-4.1 (7 points) & Barre d'outils en icônes seules

> **Modèles sources :** `Neon` (Prompt Correctif 4.1 initial en amont du chat) puis `Helium` (finalisation 4.1, 7 points post-4.1 & barre d'outils icônes seules).  
> **Version applicative :** `v2.0.0.0` (inchangée).

### B.1 Contexte, demandes chronologiques & décisions utilisateur validées

1. **Prompt Correctif 4.1 (en amont dans ce chat, clôturé)** : compteurs (`#header-total-elements`, `trashCount`, compteurs indépendants masqués `Terminé` / `Archivable` / `Récurrences`, en-tête de Vue Liste & Corbeille avec `.trash-icon-svg`), source unique de vérité `activeRecordId` (`useExternalActionBar: true`, fin de la double barre d'action), dépliage complet inline au clic (`Arbitrage n°25`, édition via « Modifier » / double-clic PC), propagation WBS / Undo des cases « Terminé », projection des occurrences et ancre `dueLocal` seule.
2. **Demandes post-4.1 approuvées (« oui » sur la liste des 7 corrections)** :
   - Déplacer la case ronde **« Terminé »** à l'extrême droite de chaque ligne (séparée de la case de sélection à gauche).
   - Réduire les **cases à cocher sur smartphone** (proportionnées au texte) tout en gardant une zone de toucher confortable.
   - Brancher **`menuPrefs`**, ajouter tous les **boutons V1 manquants** dans la barre d'outils d'en-tête + sélecteur de vue compact, et supprimer le doublon **« Affichage & Filtres »**.
   - Rendre le **bouton micro (`26B`)** toujours visible (desktop et smartphone, comme en V1) et corriger l'invisibilité des icônes Clay 3D.
   - Rendre cliquables les **entités interactives** inline dans le détail déplié (hors coffre-fort).
   - Corriger les **carnets synchronisés en lecture seule sur smartphone** lorsque les identifiants email utilisateur sont identiques.
3. **Demande finale UI** : **« Supprime tous les libellés des boutons, mais laisse leurs infobulles telles quelles. »** (boutons icônés de la barre d'outils d'en-tête affichés en icônes seules, infobulles `title`/`aria-label` conservées à l'identique ; boutons sans icône gardent leur texte pour rester lisibles).

### B.2 Inventaire des fichiers créés et modifiés (Lot B — mesures sur disque au `28/12/2026`)

#### Fichiers créés dans le Lot B (2 modules d'extraction post-4.1)
| Fichier | Lignes | Octets | Rôle |
| :--- | ---: | ---: | :--- |
| `src/renderer/headerToolbarBuilder.ts` | 258 | 8 046 | `collectWbsParentIds`, `buildV1HeaderToolbarActions` (16 boutons V1 + icônes vérifiées), `buildHeaderViewSelector`, `buildWorkspaceHeaderUpdate` |
| `src/renderer/workspaceEntryScreens.ts` | 121 | 4 444 | Extraction de `mountFirstRunEntry` et `mountCarnetsHubEntry` pour contenir `rendererWorkspaceCycle.ts` sous le plafond dur `26 624` o |

*(En amont du même chat, le Prompt Correctif 4.1 avait également introduit `src/ui-kit/headerOptionM1Helpers.ts`, `src/renderer/listRecurrenceProjection.ts`, `src/renderer/listCompletionHelpers.ts` et `src/views/list/listViewRowDetails.ts`.)*

#### Fichiers applicatifs modifiés (post-4.1 + barre d'outils icônes seules)
| Fichier | Lignes | Octets | Nature de la modification |
| :--- | ---: | ---: | :--- |
| `src/theme/icons.ts` | 258 | 7 636 | Sprite `#cami-svg-sprite` placé hors-écran `0×0` + `visibility: hidden` au lieu de `display: none` (gradients `<use>` rendus correctement) |
| `src/contracts/plugins.ts` | 313 | 12 630 | Ajout optionnel de `expandedIds`, `dndNestingEnabled`, `onToggleExpand` sur `ViewMountContext` (`0` octet runtime) |
| `src/ui-kit/headerOptionM1Helpers.ts` | 385 | 12 978 | Extension `HeaderToolbarAction` (`title`, `className`, `pressed`, `disabled`) + `HeaderViewSelector` (`viewSelector`) |
| `src/ui-kit/headerOptionM1.ts` | 547 | 19 514 | Rendu du `<select class="cami-header-view-select">`, `labelMode: 'icon_only'` forcé sur tout bouton icôné de la barre d'outils, `title`/`ariaLabel` identiques, badge compact `.cami-toolbar-trash-count` si `counter > 0` |
| `src/ui-kit/viewFiltersTypes.ts` | 223 | 7 297 | Ajout option `hideTrigger?: boolean` |
| `src/ui-kit/viewFiltersAndZoomPanel.ts` | 381 | 12 793 | Masque `.cami-filters-trigger-wrap` (`hidden = true`) quand `hideTrigger: true` tout en gardant `openFiltersPanel()` opérationnel |
| `src/renderer/rendererPreferences.ts` | 311 | 11 816 | Réconciliation après synchro des profils en doublon partageant le même email normalisé (`trim().toLowerCase()`), choix du profil propriétaire de carnets, écriture dans `active_user_id` **et** `device_settings` |
| `src/renderer/carnetViewHost.ts` | 523 | 19 384 | Transmission de `hideFiltersTrigger` + import **dynamique paresseux (`import()`)** de `carnetEditorAndNotice.ts` (garde `editorSeq` anti-course) pour ramener le chunk boot sous `500 kB` |
| `src/renderer/rendererWorkspaceCycleHelpers.ts` | 597 | 22 088 | Suppression du masquage `hasSpeechRecognition` (`supportsVoiceInput = !p.readOnly && !p.includeTrashed`) + forwarding `expandedIds`, `dndNestingEnabled`, `onToggleExpand` |
| `src/renderer/rendererWorkspaceCycle.ts` | 680 | **26 117** | Câblage `expandedWbsIds`, `dndNestingEnabled`, `lastTrashCount`, `hideFiltersTrigger: true`, `buildWorkspaceHeaderUpdate`, `toggleExpandAll`, `toggleDndNesting`, `selectAllVisible` |
| `src/renderer/rendererChromeMount.ts` | 605 | 21 158 | `onAfterSyncReload` + `onHeaderToolbarAction` ; actions `quick_voice` (via `createBlankCanonicalRecord` pour `UUIDv7` valide), `rename_carnet`, `save_now`, `sort_order`, `quick_zoom`, `print`, `vault_lock` |
| `src/renderer/universalRenderer.ts` | 505 | 18 179 | `notifyOnReconcile` (`nav.sync_profile_reconciled`) + relais `onAfterSyncReload` et bascules `show_completed`, `show_recurrences`, `select_all`, `dnd_nesting`, `toggle_expand_all` |
| `src/views/list/index.ts` | 559 | 19 642 | Forwarding `dndNestingEnabled` vers `renderListRows` |
| `src/views/list/listViewRowRenderer.ts` | 591 | 20 822 | Déplacement de `.cami-list-done-checkbox` dans `.cami-list-done-slot` en fin de `metaCell` + `data-dnd-nesting="true"` |
| `src/views/list/listViewRowDetails.ts` | 461 | 17 857 | Détection paresseuse `import('../../compute/interactiveEntitiesDetector.ts')`, Fail-Closed sur `vaultScope`, liens validés par `validateSafeActionUri` |
| `src/theme/base.css` | 4 580 | 124 358 | Cases `20×20px` + `::before { inset: -10px }` en `@media (pointer: coarse)`, `.cami-list-done-slot` à droite, `.cami-voice-btn` rouge vif, `.cami-list-entity-link`, `.cami-header-toolbar` (`flex-wrap: nowrap`), `.cami-header-view-select` compacte, `.cami-toolbar-trash-count` |
| `src/i18n/fr.json` | 1 079 | 70 539 | 20 clés FR ajoutées (`list.details_entities`, `nav.quick_voice*`, `nav.rename_carnet`, `nav.save_now*`, `nav.show_completed`, `nav.show_recurrences`, `nav.select_all`, `nav.dnd_nesting*`, `nav.expand_all`, `nav.collapse_all`, `nav.sort_order`, `nav.quick_zoom`, `nav.print`, `nav.vault_lock`, `nav.view_selector_future`, `nav.sync_profile_reconciled`) |
| `ARCHITECTURE_MAP.md` | 65 | 16 319 | Ajout de `headerToolbarBuilder` et `workspaceEntryScreens` |

#### Fichiers de tests modifiés (3)
| Fichier | Lignes | Octets | Nature de la modification |
| :--- | ---: | ---: | :--- |
| `src/__tests__/iconsAndSymbols.test.ts` | 196 | 9 372 | Vérifie `visibility === 'hidden'` et `display !== 'none'` sur `#cami-svg-sprite` |
| `src/__tests__/quickVoiceCreate.test.ts` | 625 | 23 847 | Attend `supportsVoiceInput === true` même sans `SpeechRecognition` (reste `false` en `readOnly` / `includeTrashed`) |
| `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` | 767 | 34 669 | Ajout `Flux 6` (réconciliation email sync, `.cami-list-done-slot` à droite, 16 boutons V1 icônes seules sans `.cami-btn-label` avec `title`/`aria-label`, sélecteur de vue, entités inline bloquées sur `vaultScope`, isolation email distinct) |

### B.3 Détail des corrections, modifications et ajouts

1. **Sprite SVG Clay 3D (`src/theme/icons.ts`)** : remplacement de `display: none` par un conteneur hors-écran `0×0` en `visibility: hidden`, restaurant le rendu des dégradés SVG dans `<use>` (notamment micro `26B`).
2. **Réconciliation profil après synchro (`src/renderer/rendererPreferences.ts`)** : déclenchée uniquement s'il existe des profils en doublon partageant un email non vide normalisé identique ; sélectionne le profil propriétaire de carnets et met à jour `active_user_id` **et** `device_settings.activeUserId` (toast `nav.sync_profile_reconciled`), isolation stricte conservée pour les emails distincts/vides.
3. **Ergonomie tactile mobile & case « Terminé » (`base.css`, `listViewRowRenderer.ts`)** : case ronde déplacée dans `.cami-list-done-slot` à l'extrême droite ; taille visuelle `20×20px` sur écrans tactiles avec cible élargie invisible `::before { inset: -10px }`.
4. **Bouton micro toujours visible (`rendererWorkspaceCycleHelpers.ts`, `rendererChromeMount.ts`)** : suppression de la détection `hasSpeechRecognition` masquant le micro ; ouverture de `quickVoiceCreate.ts` avec repli modale `voiceQuickCreateModal.ts` si la reconnaissance native est absente ; création via `createBlankCanonicalRecord` (`UUIDv7` valide).
5. **Barre d'outils V1 complète + `menuPrefs` + sélecteur de vue compact + suppression doublon Filtres** : 16 actions V1 câblées avec icônes vérifiées (`1B`, `26B`, `2B`, `3B`, `5B`, `6B`, `40B`, `42B`, `41B`, `12B`, `13B`, `18B`, `33B`, `14B`, `3B`, `trashIcon`), états `pressed`/`disabled` vivants, respect de `menuPrefs` et `multiUserEnabled`, `hideTrigger: true` sur le panneau Filtres.
6. **Entités interactives inline (`listViewRowDetails.ts`)** : chargement paresseux de `interactiveEntitiesDetector.ts`, validation `validateSafeActionUri`, blocage Fail-Closed si `vaultScope` présent.
7. **Budget bundle boot (`carnetViewHost.ts`)** : import dynamique de `carnetEditorAndNotice.ts` (`34.02 kB` hors boot), ramenant `dist/assets/index-*.js` de `504.37 kB` à `471.20 kB` (puis `471.45 kB` après passage icônes seules).
8. **Barre d'outils d'en-tête en icônes seules (`headerOptionM1.ts`, `base.css`)** : tout bouton icôné de la barre d'outils force `labelMode: 'icon_only'` (même si `device_settings.buttonLabelMode` est `'icon_text'`), conserve `title` et `aria-label` identiques, et affiche un badge compact `.cami-toolbar-trash-count` (`(N)`) uniquement lorsque `trashCount > 0`. Les éléments du menu de débordement `…` et les boutons sans icône (`Ajouter`, `Connexion`, actions barre active) conservent leurs libellés.

### B.4 Anomalies rencontrées, causes racines et correctifs appliqués

| # | Symptôme / Erreur | Cause racine exacte | Correctif appliqué |
| :--- | :--- | :--- | :--- |
| 1 | Icônes Clay 3D invisibles/plates (dont micro `26B`) | `display: none` sur `#cami-svg-sprite` empêche Chromium/Android/Safari d'évaluer les `<linearGradient>` référencés par `<use>` | Remplacé par `0×0` hors-écran + `visibility: hidden` |
| 2 | Carnets synchronisés sur smartphone ouverts en lecture seule | Doublon `user_profile` local vs distant avec même email ; `bridge.readDeviceSettings()` lit `device_settings` KV et pas seulement `active_user_id` | Réconciliation par email normalisé + persistance simultanée dans `active_user_id` et `device_settings` |
| 3 | Erreurs TS `onToggleExpand`, `e.href`/`e.label`/`e.rawText`, `check.ok` | Champs absents de `ViewMountContext` et mauvaise API `DetectedInteractiveEntity`/`validateSafeActionUri` | Ajouté à `plugins.ts` (`0` o runtime) et aligné sur `e.actionUri`, `e.raw`, retour `string \| null` |
| 4 | Faux ID `${p.nowFn()}` dans `quick_voice` (`rendererChromeMount.ts`) | Création manuelle d'un objet record sans `UUIDv7` canonique | Remplacé par `createBlankCanonicalRecord(...)` |
| 5 | `rendererWorkspaceCycle.ts` à `27 021` o (`> 26 624` o) & ligne multi-instructions `rendererChromeMount.ts:423` | Accumulation des helpers V1 dans le cycle workspace | Extraction vers `headerToolbarBuilder.ts` et `workspaceEntryScreens.ts` ; aération l. 423 |
| 6 | Bundle boot `dist/assets/index-5pOMkaFU.js` à `504.37 kB` (`> 500 kB`) | Import statique de `carnetEditorAndNotice.ts` (et de l'arbre `elementEditor*.ts`) | Import dynamique paresseux dans `carnetViewHost.ts` avec garde `editorSeq` → `471.20 kB` |
| 7 | `quickVoiceCreate.test.ts:223` en échec (`405/406`) | Ancienne assertion exigeant `supportsVoiceInput === false` sans `SpeechRecognition` | Aligné sur le besoin V1 (toujours visible avec repli modale) |
| 8 | Échec initial `Flux 6` (`commandBus` rejetait le seed) | Le seed créait `ownCarnet` avec `ownerUserId != soloAdmin` via `commandBus` au lieu de simuler un pull `DeltaSync` | Seed via `env.client.upsertSpace` / `upsertRecord` (miroir réel de `DeltaSync`) |
| 9 | Sélecteur `Vue Liste` à `100 %` de largeur & bouton `▴` seul sur sa ligne (Chromium Round 1) | `width` héritée de `.cami-field-control` et `flex-wrap` sur `.cami-header-toolbar` | `.cami-header-toolbar { flex-wrap: nowrap; align-items: flex-start }`, `.cami-header-toolbar-items { min-width: 0 }`, `.cami-header-view-select { width: auto; max-width: 210px; flex: 0 0 auto }` |
| 10 | Échec ponctuel `architectureGuardDist.test.ts` (`index-rNODFpM-.js` `774.21 kB > 500 kB`) | `compile_applet` régénère un bundle non minifié écrasant `dist/` | Toujours exécuter `npm run build && npm run test:guard` après `compile_applet` (prod : **`471.45 kB`**) |

### B.5 Vérifications exécutées et métriques observées

- **Post-4.1 (avant passage icônes seules) :**
  - `npm run check-version` ✅ `v2.0.0.0` · `npm run lint` ✅ `0` erreur · `compile_applet` ✅ · `npm run test:guard` ✅ `15/15` · `npm test` ✅ **`54/54` fichiers · `407/407` tests passés, `0` échec (`72 562 ms`)** · `dist/assets/index-BG_j7Jk2.js` `471.28 kB`.
  - Chromium Round 2 : Desktop `1280×800` & Mobile `390×844` validés (`0` erreur console, `0` warning — `.playwright-cli/post41-r2-desktop.png` et `.playwright-cli/post41-r2-mobile.png`).
- **Passage barre d'outils icônes seules :**
  - `npm run lint` (`lint_applet`) ✅ `0` erreur · `compile_applet` ✅ · `npm run build` ✅ `dist/assets/index-DQBGgHs4.js` **`471.45 kB`** (`gzip: 139.63 kB`, `< 500 kB`) · `npm run test:guard` ✅ `15/15`.
  - Tests ciblés (`navigationShell`, `listCountersDoneRecurrencesFlow`, `quickVoiceCreate`, `universalRenderer`) ✅ **`27/27`** passés.
  - Chromium Desktop `1280×800` (`.playwright-cli/icon-only-r2-desktop.png`) : **1 ligne unique** pour les 16 boutons icônés + sélecteur `Vue Liste`, zéro libellé, `0` erreur / `0` warning.
  - Chromium Mobile `390×844` (`.playwright-cli/icon-only-r2-mobile.png`) : 4 icônes + `…` sur 1 ligne nette, `Vue Liste` sur la ligne suivante sans débordement horizontal, `0` erreur / `0` warning.

### B.6 Points de vigilance & écarts résiduels relevés (Lot B)

1. **`src/renderer/rendererWorkspaceCycle.ts` frôle le plafond dur :** `26 117` octets sur `26 624` (marge de seulement **`507` octets**). Toute évolution future devra extraire un sous-module avant ajout.
2. **Test d'intégration volumineux :** `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` pèse `34 669` o (`767` l.) ; hors plafond `src/`, mais candidat à scission si de nouveaux flux y sont ajoutés.
3. **Surcharge globale `buttonLabelMode` vs barre d'outils forcée en `icon_only` :** le réglage `device_settings.buttonLabelMode` (`icon_text` / `icon_only` / `text_only`) reste actif dans `modalDeviceSettings.ts` et sur `actionBar.ts`, alors que la barre d'outils d'en-tête impose désormais `icon_only` pour tout bouton icôné (choix volontaire pour garantir l'effet immédiat sur les profils déjà persistés). À documenter/arbitrer dans `REGLES_UI_UX.md` si la préférence utilisateur doit ou non reprendre la main sur l'en-tête.
4. **Boutons d'action active (`actionBar.ts`) asymétriques en icônes :** seule l'action `delete` (`Supprimer` / `Retirer`) possède `trashIcon: true` ; les 5 autres actions (`Modifier`, `Terminé / Réactiver`, `Dupliquer`, `Partager`, `Archiver`) n'ont pas d'icône (d'où la conservation des libellés sur cette barre).
5. **Rendu mobile `390px` du sélecteur `Vue Liste` :** `max-width: 210px` renvoie le `<select>` sur une seconde ligne sous `[4 icônes + …]` (propre et lisible, mais perfectible si l'on souhaite une ligne unique mobile).
6. **Note `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` (Lot A) toujours confirmée :** le script `"test"` de `package.json` ne référence toujours pas ce fichier.
7. **Note `compile_applet` vs `npm run build` (confirmée à nouveau dans Lot B) :** `compile_applet` génère un `dist/assets/index-*.js` non minifié (`774.21 kB`) qui fait échouer `architectureGuardDist.test.ts` si l'on ne relance pas `npm run build` avant `npm run test:guard`.

### B.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot B)

#### A. Détecteurs mécaniques prioritaires (compléments au Lot A §7A)
1. **Détecteur `display: none` sur tout conteneur de sprite SVG (`#cami-svg-sprite` ou `<svg><defs>`)** dans `src/theme/` : impose `visibility: hidden` + taille `0×0` hors-écran pour éviter la disparition des gradients `<use>` sur Chromium/Safari/Android.
2. **Seuil d'alerte critique `> 25,5 Ko` dans `architectureGuardDist.test.ts`** (distinct de la veille `> 22 Ko`) ou blocage préventif des modules à moins de `1 Ko` du plafond dur (cible immédiate : `rendererWorkspaceCycle.ts` à `26 117` o).
3. **Vérification de non-régression `title` / `aria-label` sur tout bouton rendu en `icon_only`** (contrat déjà vérifié pour les 16 boutons en test de couture, généralisable).
4. **Détection de lecture/écriture dissociée de `active_user_id` vs `device_settings.activeUserId`** (pour empêcher les désynchronisations de profil actif après `DeltaSync`).

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Sprite SVG réutilisé par `<use>` (`REGLES_UI_UX.md` / `REGLES_CONCEPTION_DEV.md`) :** ne jamais masquer un conteneur de `<defs>`/`<symbol>` SVG par `display: none` ; utiliser un positionnement hors-écran `0×0` avec `visibility: hidden` pour préserver le rendu des gradients cross-browser.
2. **Source unique de vérité de l'utilisateur actif après synchro (`REGLES_CONCEPTION_DEV.md` / `ARCHITECTURE_TECHNIQUE.md`) :** toute réconciliation de profil (ex. email normalisé identique en doublon après `DeltaSync`) doit persister le même `activeUserId` dans **toutes** les clés KV consommées au boot (`active_user_id` et `device_settings`), sans jamais fusionner des emails distincts ou vides.
3. **Cibles tactiles compactes sur mobile (`REGLES_UI_UX.md`) :** sur `@media (pointer: coarse)`, conserver une taille visuelle proportionnée au texte (ex. `20×20px` pour les cases) et étendre la zone de toucher via un pseudo-élément invisible (`::before { inset: -10px }`) plutôt qu'en grossissant le contrôle.
4. **Chargement paresseux des modales lourdes pour le budget boot (`REGLES_CONCEPTION_DEV.md`) :** toute modale d'édition ou notice volumineuse doit être chargée par `import()` dynamique avec garde anti-course (`seq`) afin de maintenir `dist/assets/index-*.js < 500 kB`.
5. **Contrôle `buttonLabelMode` sur barre d'outils icônée (`REGLES_UI_UX.md`) :** documenter explicitement si l'affichage icônes seules de la barre d'outils d'en-tête prime sur `device_settings.buttonLabelMode`, et exiger systématiquement une infobulle `title` et un `aria-label` français sur chaque bouton sans texte (ainsi qu'un badge numérique compact si un compteur doit rester visible).

---

## Lot C — Diagnostic pré-Correctif 4.1 (`BILAN_ECARTS_COMPTEURS_TERMINE_RECURRENCES.md`) & spécifications additionnelles

> **Modèle source :** `Helium` (analyse en lecture seule & rédaction du *Prompt Correctif 4.1* — **zéro fichier applicatif modifié dans ce chat** ; l'implémentation exécutée ensuite dans un autre chat est documentée dans le **Lot B**).  
> **Version applicative :** `v2.0.0.0` (inchangée).  
> **Sources lues lors du diagnostic :** `/regles-evolutions/BILAN_ECARTS_COMPTEURS_TERMINE_RECURRENCES.md`, `REGLES_PROJET.md`, `ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `METHODOLOGIE_EVOLUTION.md`, `COCKPIT_PROJET.md`, `MEMO_EXECUTION_COURTE.md`, `REGLES_UI_UX.md`, `REGLES_CONCEPTION_DEV.md`, `reference_historique_v1/src/ui/views/headerController.ts` (l. 2825–2865) et état réel `src/` avant exécution du Correctif 4.1.

### C.1 Contexte, demandes chronologiques & décisions utilisateur

1. **Demande 1 :** à partir de `/regles-evolutions/BILAN_ECARTS_COMPTEURS_TERMINE_RECURRENCES.md`, rédiger un prompt prêt à lancer dans un nouveau chat vierge (avec modèle exécutant recommandé : `Neon`, Mode `Max`) pour corriger et compléter tout ce qui aurait déjà dû être implémenté et fonctionnel à l'issue de `4.1a–4.1d`, sans anticiper les tranches ultérieures (`4.2+` / Étape 5), suivi d'un résumé clair.
2. **Demande 2 (3 ajouts explicites intégrés au prompt) :**
   - **Compteur global d'éléments `#header-total-elements`** : demande explicite de réintroduire ce compteur dans la barre principale du haut (équivalent V1, distinct du `(N)` de Carnets dans le cartouche).
   - **Dépliage complet inline & édition via la barre d'action active** : cliquer ou toucher un élément doit le déplier entièrement pour lire toutes ses informations directement sous son titre ; l'édition passe par le bouton **« Modifier »** de la barre d'action active fixe pour la vue en cours (double-clic PC également supporté, `Arbitrage n°25`).
   - **Correction du marquage visuel de l'élément actif** : corriger le bug où cliquer/toucher un élément ne devenait pas visuellement actif (l'élément précédent restait marqué actif).

### C.2 Écarts et causes racines identifiés dans le code pré-Correctif 4.1

*(Relevé exact effectué sur l'état du code avant exécution du Lot B — `07:07`–`07:17` le `28/12/2026`.)*

| # | Domaine | Constat / Cause racine exacte observée dans `src/` | Action spécifiée dans le Prompt Correctif 4.1 |
| :--- | :--- | :--- | :--- |
| 1 | **Double barre d'action & élément actif figé (`A1`)** | `rendererChromeMount.ts` montait déjà une `FixedContextActionBar` au niveau du shell, tandis que `src/views/list/index.ts` en montait une **seconde** en interne avec un `activeRecordId` local jamais synchronisé par `buildListViewDataPayload` ; de plus, le clic titre appelait directement `onOpenRecord` (modale d'édition) sans activer/déplier la ligne | Source unique d'état (`useExternalActionBar: true`, transmission vivante de `activeRecordId`, `selectedIds`, `expandedDetailIds`, `onActivateRecord`, `onToggleDetails`) + désactivation immédiate de l'élément précédent à chaque clic et à la fermeture (`×` / `Échap` / `← Sélection (N)`) |
| 2 | **Dépliage complet inline absent (`Arbitrage n°25`)** | `src/views/list/listViewRowRenderer.ts` ouvrait la modale d'édition sur simple clic du bouton titre (`data-list-title`) sans panneau de lecture directe sous le titre | Création spécifiée de `src/views/list/listViewRowDetails.ts` (`.cami-list-row-details` affichant description/notes, statut, priorité effective, dates/fuseaux, rappels, durées, catégories, récurrence, parent/sous-éléments, champs perso, horodatages `Intl`) + édition uniquement via « Modifier » / double-clic PC |
| 3 | **Compteur `Corbeille (N)` non alimenté** | `src/ui-kit/headerOptionM1.ts` (l. 36, 66, 71, 276) gérait déjà `trashCount`, mais `rendererWorkspaceCycle.ts` ne lui passait jamais la valeur | Requête légère `onlyTrashed: true, limit: 1` (ou réutilisation de `res.page.totalCount` en mode Corbeille) + reset `trashCount: 0` hors Carnet |
| 4 | **Compteur d'en-tête de Vue Liste & Corbeille absent** | `totalInCarnet` était transmis à `listViewPlugin` et `action.elements_count_*` existait dans `fr.json:83–85`, mais rien n'était rendu dans `src/views/list/index.ts` | Ajout d'un en-tête `.cami-list-view-header` (mode Carnet + Corbeille `.trash-icon-svg`) avec compteurs masqués indépendants (`Terminé`, `Archivable`, `Récurrences`) |
| 5 | **Compteur global d'éléments `#header-total-elements` absent** | Non reconduit dans `Option M1-En-tête` (présent en V1 dans `reference_historique_v1/src/ui/views/headerController.ts:2835`) ; demandé explicitement par l'utilisateur | Props `totalElementsCount` / `totalElementsTitle` dans `headerOptionM1.ts` (dans `leftZone`, distinct de `(N)` Carnets dans le cartouche) |
| 6 | **Parité perdue entre fallback Étape 3 et `views/list`** | Les actions `workspace.mark_done` / `workspace.reopen_status` (`data-record-action="toggle-status"`) existaient encore dans `src/renderer/workspaceRecordsList.ts:155–167`, et la clé `workspace.element_marked_done_hidden` existait dans `fr.json:544`, mais **aucune** n'était câblée dans `src/views/list/` ni dans `createOperationalBarActions` (`workspaceViewBuilder.ts`) | Case dédiée « Terminé » (`data-list-toggle-done`) isolée, style `.cami-list-row--completed`, action `toggle_done` en barre fixe, modale de choix WBS atomique (`CommandBatch`, `1` `Undo`) et toast `Undo` sur masquage immédiat (`listCompletionHelpers.ts`) |
| 7 | **Options `hideRecurrencesByDefault` / `showRecurrences` mortes** | Stockées et mappées (`shellCarnetSettingsMapper.ts:231`, `viewFiltersSections.ts:305`, testées en isolation dans `viewFiltersAndZoomPanel.test.ts`), mais **jamais lues** par `resolveEffectiveStatusFilter` ni `rendererWorkspaceCycle.ts` | Filtrage réel + compteur `hiddenRecurrencesCount` indépendant + initialisation/reset alignés sur `space.payload?.hideRecurrencesByDefault` |
| 8 | **Moteur de récurrence & actions d'occurrence non câblés** | `isSeriesEligible` (`src/compute/recurrenceEngine.ts:61`) rejetait toute fiche avec `startLocal === null` (même avec `dueLocal` seul) ; `expandRecurrenceWindow` n'était jamais appelé depuis `renderer/` ni `views/` ; `src/briques/recurrences/index.ts:467` cachait `complete_occ_btn` / `detach_occ_btn` faute de `occurrenceKey` dans `extraCtx` (`carnetEditorAndNotice.ts:344`) | Extension `dueLocal` seul, module `listRecurrenceProjection.ts` (fenêtre bornée, dédoublonnage `recurrenceOriginKey`), clé composite `occurrenceKey` et câblage `record.complete_recurrence` / `record.detach_recurrence` + `extraCtx.occurrenceKey` |
| 9 | **Scission préventive & cliquet descendant anticipés** | Avant modifications, `src/ui-kit/headerOptionM1.ts` pesait déjà `24 857` o (`426` l., présent dans `LEGACY_STAGE3_COMPACTION_CAPS` : `maxMultiStmtLines: 32, maxOverlongLines: 2`), `src/briques/recurrences/index.ts` pesait `22 582` o (`568` l.) et `src/renderer/rendererWorkspaceCycle.ts` `19 606` o (`515` l.) | Découpage du prompt en **3 micro-passes** (`<= 6` fichiers) incluant scission préventive `headerOptionM1Helpers.ts` + abaissement du cliquet dans `architectureCompactionGuard.ts` |

### C.3 Inventaire de référence mesuré avant Correctif 4.1 (contexte d'audit)

*(Tailles relevées dans ce chat à `07:07`–`07:09` avant l'application du Lot B ; permet de comparer l'évolution avant/après avec le tableau B.2.)*
- `src/ui-kit/headerOptionM1.ts` : `24 857` o (`426` l.) · `src/renderer/rendererWorkspaceCycle.ts` : `19 606` o (`515` l.) · `src/renderer/rendererWorkspaceCycleHelpers.ts` : `11 195` o (`294` l.)
- `src/renderer/carnetViewHost.ts` : `18 685` o (`510` l.) · `src/renderer/carnetEditorAndNotice.ts` : `16 175` o (`446` l.) · `src/renderer/universalRenderer.ts` : `16 082` o (`455` l.)
- `src/renderer/rendererChromeMount.ts` : `17 698` o (`521` l.) · `src/renderer/rendererShellActions.ts` : `13 409` o (`353` l.) · `src/renderer/workspaceViewBuilder.ts` : `10 264` o (`261` l.) · `src/renderer/workspaceRecordsList.ts` : `15 156` o (`381` l.)
- `src/views/list/index.ts` : `14 326` o (`414` l.) · `src/views/list/listViewRowRenderer.ts` : `15 426` o (`454` l.) · `src/views/list/listViewWbsHelpers.ts` : `10 913` o (`329` l.)
- `src/briques/recurrences/index.ts` : `22 582` o (`568` l.) · `src/briques/recurrences/recurrenceHelpers.ts` : `13 110` o (`333` l.) · `src/compute/recurrenceEngine.ts` : `13 174` o (`374` l.)
- `src/contracts/plugins.ts` : `10 745` o (`269` l.) · `src/ui-kit/actionBar.ts` : `15 263` o (`337` l.) · `src/ui-kit/viewFiltersAndZoomPanel.ts` : `12 734` o (`379` l.) · `src/ui-kit/viewFiltersTypes.ts` : `7 262` o (`223` l.)
- `src/i18n/fr.json` : `64 179` o · `src/theme/base.css` : `116 101` o

### C.4 Périmètre volontairement exclu (conservé pour les tranches futures)

- **`4.2`** : *États personnalisés* (multi-instanciation, badges, filtres/tris/comptages par instance).
- **`4.3a`** : `4` Vues Calendriers autonomes (projection fenêtrée calendaire, `+N autres`, charge journalière).
- **`4.5`** : Migration `v1 ➔ v2` (récurrences historiques, états personnalisés, réglages de masquage).
- **`4.6`** : Passerelle `.ics` RFC 5545 (`RRULE`, `VEVENT`, `VALARM`).
- **`4.7`** : `3` vues génériques supplémentaires (*Kanban, Galerie, Tableau* et pagination *Tableau*).
- **`4.8`** : Archivage Hybride complet (blocage de l'archivage d'une série tant que des occurrences futures restent actives).
- **Étape 5** : `E.2.2` (couleurs des occurrences personnalisées par thème), `E.5` (volet `Sans date (N)`, KPI numériques), `E.6` (alarmes natives arrière-plan), `E.7` (Mode Expert, KPI configurables, rollups multitables).

### C.5 Points de vigilance & écarts documentaires relevés (Lot C)

1. **Divergence à officialiser entre `Option M1-En-tête` et `#header-total-elements` :** `REGLES_UI_UX.md §5.1` ne prévoit pas le compteur global d'éléments `#header-total-elements` dans la barre principale du haut (ajouté explicitement à la demande de l'utilisateur). À documenter dans `REGLES_UI_UX.md §5.1` (après accord) afin que les prochains audits par exception `Règles ➔ Code` ne le signalent pas comme écart.
2. **Code de secours résiduel (`src/renderer/workspaceRecordsList.ts`) :** cet ancien afficheur d'Étape 3 conservait des actions (`workspace.mark_done`, `workspace.reopen_status`) qui avaient disparu lors du passage au `ViewPlugin` `src/views/list/` — illustrant un risque classique de perte de parité fonctionnelle lors d'une migration de vue.
3. **Options UI / props / clés `i18n` « silencieusement mortes » :** avant le Correctif 4.1, **3 catégories** de câblage incomplet coexistaient malgré des tests unitaires verts en isolation :
   - Préférences/filtres jamais lus (`hideRecurrencesByDefault`, `showRecurrences`) ;
   - Props de composants implémentées mais jamais alimentées (`trashCount` dans `headerOptionM1.ts`, `occurrenceKey` dans `briques/recurrences/index.ts`, `totalInCarnet` dans `views/list/index.ts`) ;
   - Clés `i18n` déjà traduites mais jamais déclenchées (`workspace.element_marked_done_hidden`, `action.elements_count_*`).
4. **Dérive taille sur les gros orchestrateurs :** `rendererWorkspaceCycle.ts` est passé de `19 606` o (avant Lot C) à `26 117` o (après Lots A/B, marge `507` o), confirmant l'intérêt d'extraire systématiquement les nouveaux flux en sous-modules frères dès `20–22 Ko`.

### C.6 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot C)

*(Compléments sans doublon aux sections §7 et §B.7.)*

#### A. Détecteurs mécaniques prioritaires
1. **Détecteur de clés `ViewFiltersState` / réglages `hide*ByDefault` jamais consommés dans `src/renderer/` ou `src/data-engine/` :** repère les filtres/cases affichés et testés en isolation UI mais sans effet sur les requêtes ou projections.
2. **Détecteur de double instanciation de barre d'action contextuelle / singleton DOM :** alerte si `createFixedContextActionBar` (ou équivalent) est appelé dans `src/views/` sans garde explicite (`useExternalActionBar`) alors qu'un hôte parent (`rendererChromeMount.ts`) l'instancie déjà.
3. **Détecteur de clés `i18n` de feedback / props de compteur définies mais jamais référencées côté appelant** (ex. `trashCount`, `workspace.element_marked_done_hidden`) afin d'éviter les fonctionnalités livrées « à moitié câblées ».

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Grille de parité obligatoire lors de la bascule fallback ➔ `ViewPlugin` (`REGLES_CONCEPTION_DEV.md`) :** lorsqu'un afficheur de secours est remplacé par une vue modulaire autonome, vérifier par checklist et test de couture réel que toutes les actions et états existants (complétion, `Undo`, compteurs, sélection, activation) sont intégralement migrés avant clôture.
2. **Interdiction des options de filtrage / props « mortes » (`REGLES_CONCEPTION_DEV.md`) :** toute option ajoutée à un panneau de filtres, un contrat de vue ou un mapper de réglages doit être reliée de bout en bout à la requête/projection et couverte par au moins un test d'intégration sans mock prouvant son effet visible en DOM.
3. **Synchronisation stricte du propriétaire unique d'état actif (`REGLES_UI_UX.md` / `REGLES_CONCEPTION_DEV.md`) :** lorsqu'une coquille héberge la barre contextuelle d'action, la vue enfant ne doit jamais dupliquer `activeRecordId` ni `selectedIds` localement ; elle reçoit l'état vivant et émet des callbacks atomiques garantissant que la désignation d'un nouvel élément désactive instantanément le précédent.
4. **Actualisation de `REGLES_UI_UX.md §5.1` sur `#header-total-elements` (après accord) :** acter explicitement la présence du compteur global d'éléments `#header-total-elements` à côté du cartouche Carnet (`(N)` Carnets), afin d'aligner la règle écrite avec la décision produit validée.

---

## Lot D — Audit comparatif V1 / Spécifications V2 / Code V2 (post-`4.1d`) & création de `BILAN_ECARTS_COMPTEURS_TERMINE_RECURRENCES.md`

> **Modèle source :** `Hydrogen` (analyse comparative en lecture seule & rédaction du bilan markdown ; **zéro fichier applicatif `src/` modifié, corrigé ou ajouté** dans ce chat ; `APP_VERSION` maintenue à `v2.0.0.0`).  
> **Note chronologique :** ce chat est le chat d'audit initial qui a produit `/regles-evolutions/BILAN_ECARTS_COMPTEURS_TERMINE_RECURRENCES.md`, document ensuite consommé par le **Lot C** (rédaction du Prompt Correctif 4.1) puis exécuté dans le **Lot B**.

### D.1 Demandes chronologiques & livrable produit

1. Audit ciblé sur l'absence des **compteurs d'éléments** dans l'en-tête principal et l'en-tête de vue (comparé à la V1).
2. Audit ciblé sur l'absence d'affichage et de gestion dynamique des **cases à cocher « Terminé »** dans les listes d'éléments.
3. Audit ciblé sur l'absence d'affichage et de gestion dynamique des **récurrences et occurrences** dans les listes d'éléments.
4. Synthèse tripartite consolidant : (1) ce qui aurait déjà dû être implémenté et fonctionnel (`4.1a`–`4.1d`), (2) ce qui a été oublié ou laissé partiellement câblé, (3) ce qui est prévu plus tard et à quel jalon exact (`4.2`, `4.3a`, `4.5`, `4.6`, `4.7`, `4.8`, `E.2.2`, `E.5`, `E.6`, `E.7`).
5. **Seul fichier créé dans ce chat :**

| Fichier | Lignes | Octets | Rôle |
| :--- | ---: | ---: | :--- |
| `regles-evolutions/BILAN_ECARTS_COMPTEURS_TERMINE_RECURRENCES.md` | 81 | 8 935 | Transcription autonome du bilan tripartite (V1 vs Spécs V2 vs Code V2 post-`4.1d`) |

*(Aucun fichier de règles existant n'a été modifié ; aucun fichier `src/` n'a été modifié.)*

### D.2 Traçabilité V1 / Spécifications V2 / Code V2 vérifiée dans ce chat

*(Compléments de preuve sans doublon avec le tableau C.2.)*

- **Références V1 contrôlées :**
  - `reference_historique_v1/src/ui/views/headerController.ts` (l. 2821–2842) : `#header-total-elements` calculé via `countGlobalHeaderElements`.
  - `reference_historique_v1/src/ui/views/listAndDailyViews.ts` (l. 3425–3430) : `#list-view-title` et `.view-header-count` calculés via `countActiveLeafElementsInTreeLocal`.
  - `reference_historique_v1/src/domain/hierarchyAndSelection.ts` (l. 3150–3230) & `surgicalAndProgressiveView.ts` : case dédiée `.element-check-complete` et verrou hiérarchique parent (`isHierarchyLocked`).
- **Écarts précis relevés dans le code V2 (pré-Lot B) :**
  - `src/renderer/rendererHelpers.ts` (`resolveEffectiveStatusFilter`, l. 240–252) : gérait `hideCompletedByDefault`/`showCompleted` et `hideArchivableByDefault`/`showArchivable`, mais **ignorait totalement `hideRecurrencesByDefault`/`showRecurrences`**.
  - `src/ui-kit/headerOptionM1.ts` (l. 36, 268) : `trashCount` était testé uniquement avec des props simulées (`navigationShell.test.ts:175`), jamais alimenté depuis `rendererWorkspaceCycle.ts`.
  - `src/renderer/workspaceRecordsList.ts` (l. 349) : conservait `workspace.element_marked_done_hidden` et les actions `toggle-status`, devenus morts depuis la bascule vers `listViewPlugin` (`4.1b.8`).
  - `src/briques/recurrences/index.ts` (l. 467) : masquait les boutons `Terminer l'occurrence` / `Détacher l'occurrence` faute d'`occurrenceKey` fourni par `carnetEditorAndNotice.ts`.
  - `src/kernel/commandBus.ts` / `commandBusHelpers.ts` : `reopenClosedAncestors` réouvrait bien les parents `Terminé`/`Archivable`, mais la clôture d'un parent possédant encore des descendants actifs n'était pas contrôlée.
- **Vérification des jalons futurs (`PLAN_ETAPE_4_DAG_TRANCHES.md` l. 180–241, `SPECIFICATIONS_FONCTIONNELLES.md` l. 1–170, `REGLES_UI_UX.md` l. 155–215) :**
  - `4.2` : `etats_personnalises` (multi-instanciation, badges, filtres/tris/comptages par instance).
  - `4.3a` : `calendarProjection.ts` (`expandRecurrenceWindow` sur 4 calendriers), compteurs calendaires, `+N autres`, charge journalière.
  - `4.5` : migration `v1 ➔ v2` (récurrences historiques, états personnalisés, réglages de masquage).
  - `4.6` : passerelle `.ics` RFC 5545 (`VEVENT` + `VALARM`, `RRULE`, import entrant avec `icsUid`).
  - `4.7` : vues `kanban`, `gallery`, `table` (`TableViewPlugin`) + compteurs/pagination.
  - `4.8` : archivage hybride complet (blocage de l'archivage d'une série tant que des occurrences futures restent actives).
  - Étape 5 : `E.2.2` (couleurs d'occurrences récurrentes par thème), `E.5` (Carnet combiné `Sans date (N)` & KPI numériques), `E.6` (alarmes natives en arrière-plan), `E.7` (Mode Expert, KPI configurables & rollups multitables).

### D.3 Points de vigilance & écarts documentaires propres au Lot D

1. **Illusion de couverture par tests unitaires isolés à props simulées :** plusieurs fonctionnalités marquées « implémentées » (`trashCount` dans `headerOptionM1.ts`, `showRecurrences` dans `viewFiltersSections.ts`, `occurrenceKey` dans `briques/recurrences/index.ts`, clés `action.elements_count_*` / `workspace.element_marked_done_hidden` dans `fr.json`) passaient au vert en test unitaire isolé tout en étant absentes de l'interface réelle faute de câblage côté appelant.
2. **Décalage de statut documentaire dans `PLAN_ETAPE_4_DAG_TRANCHES.md` :** les lignes `221` et `240` indiquaient encore `4.1e` (Dictée vocale rapide) comme « Prochaine porte d'entrée (Phase 8) », alors que la synthèse de reprise (`ETAT_REPRISE.md` lors de l'audit) signalait `4.1e` comme déjà clôturée (`28/12/2026`). À resynchroniser lors d'un passage documentaire validé.
3. **Verrou hiérarchique WBS absent côté `CommandBus` (pré-Lot B) :** la règle métier de cohérence parent/enfants à la clôture d'un parent (`Terminé`/`Archivable` avec descendants actifs) doit être vérifiée comme **présente côté noyau/commande** (et non uniquement en UI).
4. **Articulation V1 (`#header-total-elements`) vs V2 (`Option M1-En-tête`) :** le renommage fonctionnel du `(N)` de l'en-tête (nombre d'éléments en V1 → nombre de Carnets en V2) n'était pas explicité comme changement intentionnel dans `RECETTE_UTILISATEUR.md` / `REGLES_UI_UX.md`, générant une ambiguïté légitime lors de la recette utilisateur *(voir aussi §C.5.1)*.

### D.4 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot D)

*(Compléments sans doublon aux sections §7, §B.7 et §C.6.)*

#### A. Détecteurs mécaniques prioritaires
1. **Contrôle de cohérence documentaire sur les jalons en cours** (ex. vérifier qu'un jalon marqué `✅` ou clôturé dans `ETAT_REPRISE.md` / `HISTORIQUE_ETAPES_AUDITS.md` n'est plus étiqueté « Prochaine porte d'entrée » dans `PLAN_ETAPE_4_DAG_TRANCHES.md`).
2. **Test d'intégration de parité V1 ➔ V2 sur les props de compteur/masquage** : refuser qu'une prop optionnelle de compteur ou un filtre booléen soit déclaré « couvert » uniquement par un test unitaire avec props injectées en dur sans au moins un test de couture depuis l'orchestrateur réel (`rendererWorkspaceCycle.ts` / `universalRenderer.ts`).

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Traçabilité explicite des suppressions ou changements de sens V1 ➔ V2 (`REGLES_UI_UX.md` / `SPECIFICATIONS_FONCTIONNELLES.md`) :** lorsqu'un indicateur visuel existant en V1 (tel que le compteur `(N)` de l'en-tête) est supprimé ou change de sémantique en V2, documenter explicitement ce changement dans la règle UI/UX et le scénario de recette afin d'éviter les faux oublis en audit.
2. **Distinction obligatoire entre « moteur/UI isolé testé » et « câblé bout-en-bout » (`METHODOLOGIE_EVOLUTION.md` / `GABARITS_AUDITS.md`) :** en audit ou bilan d'avancement, ne classer une capacité comme fonctionnelle que lorsqu'un chemin réel utilisateur (hôte → plugin → noyau/calcul → DOM) est actif et vérifié, jamais sur la seule présence d'un fichier de brique, d'une clé `i18n` ou d'un test unitaire mocké.

---

## Lot E — Sous-tranche `4.1e` : Dictée vocale rapide « Nouveau » (`SpeechRecognition` paresseux, Option 1 + Choix A)

> **Modèle source :** `Helium` (exécution du *Prompt 4.1e*, Mode Défaut — `28/12/2026`).  
> **Version applicative :** `v2.0.0.0` (inchangée, aucune incrémentation de `APP_VERSION`).  
> **Repère chronologique :** instantané factuel de la session d'implémentation initiale de **`4.1e`**. Certains comportements et métriques ont été ultérieurement étendus ou modifiés dans le **Lot B** (notamment la visibilité permanente du bouton micro avec repli modale et le correctif `visibility: hidden` + `0×0` sur `#cami-svg-sprite`, déjà observé comme anomalie préexistante lors de la recette visuelle du présent lot).

### E.1 Contexte, objectifs & décisions d'architecture

1. **Objectif (`Option 1 + Choix A`) :** implémenter la dictée vocale rapide « Nouveau » sur la Vue Liste via un bouton micro Clay 3D `26B`, affiché uniquement lorsque `SpeechRecognition` / `webkitSpeechRecognition` est supporté et `!readOnly && !includeTrashed`, chargé en `import()` paresseux au clic (`0` octet de logique vocale au boot).
2. **Création & repli :** transcription finale non vide → création directe d'un élément au statut `nouveau` via `CommandBus` (`1` `Undo`) + toast `Undo` + rafraîchissement ; modale de repli saisie rapide `Nouveau` uniquement sur refus micro, hors-ligne, erreur de reconnaissance, exception `.start()` ou silence prolongé.
3. **Contraintes respectées :** `APP_VERSION` maintenue à `v2.0.0.0` ; zéro modification des fichiers de règles ; zéro import depuis `/reference_historique_v1/` ; zéro `window.alert` ; `100 %` `i18n` (`fr.json`) ; plafonds `<= 12 Ko` (`voiceQuickCreateModal.ts`), `<= 14 Ko` (`quickVoiceCreate.ts`), `dist/assets/index-*.js < 500 kB`.
4. **Références lues (Profil 1) :** `ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`, `REGLES_UI_UX.md` (§7, l. 204–220), `PLAN_ETAPE_4_DAG_TRANCHES.md` (§2.5 `4.1e`, l. 133–139), `src/views/list/index.ts`, `src/ui-kit/button.ts`, `src/renderer/rendererWorkspaceCycleHelpers.ts`, `src/renderer/rendererWorkspaceCycle.ts`, et référence V1 (non importée) `reference_historique_v1/src/ui/modals/elementEditorAndMediaModal.ts` (l. 2209–2340).

### E.2 Inventaire complet des fichiers créés et modifiés (Lot E)

*(Tailles des 3 fichiers créés mesurées sur disque au `28/12/2026` ; tailles et métriques des autres fichiers reflètent l'instantané vérifié en fin de session `4.1e`.)*

#### Fichiers créés (3)
| Fichier | Lignes | Octets | Rôle |
| :--- | ---: | ---: | :--- |
| `src/ui-kit/voiceQuickCreateModal.ts` | 353 | 11 619 | Modale de repli saisie rapide `Nouveau` (`openVoiceQuickCreateModal`), `resolveVoiceFallbackReasonKey` et bandeau d'écoute actif non bloquant (`openVoiceListeningBanner`) |
| `src/renderer/quickVoiceCreate.ts` | 440 | 13 947 | Module paresseux (`await import('./quickVoiceCreate.ts')`) : `isSpeechRecognitionSupported`, garde anti-session concurrente, `cancelActiveQuickVoiceSession`, `resolveSpeechRecognitionLang`, `normalizeVoiceTranscript`, `mapSpeechErrorToReason`, `startQuickVoiceCreate` |
| `src/__tests__/quickVoiceCreate.test.ts` | 625 | 23 847 | Suite de 4 tests unitaires / couture réelle (SQLite réel + `CommandBus` + `1` `Undo`, détection support, replis d'erreur, timeout & `AbortSignal`) |

#### Fichiers modifiés (10)
| Fichier | Nature de la modification |
| :--- | :--- |
| `src/contracts/plugins.ts` | Ajout optionnel de `supportsVoiceInput?: boolean` et `onVoiceInputRequest?: (signal?: AbortSignal) => void` sur `ViewMountContext` (`0` octet runtime) |
| `src/renderer/rendererWorkspaceCycleHelpers.ts` | Ajout de `win?: Window` dans `BuildListViewDataParams`, détection légère `hasSpeechRecognition(win)` (2 lignes, sans importer `quickVoiceCreate.ts`), helper partagé `createQuickRecord(title, statusCode)`, exposition de `supportsVoiceInput` et `onVoiceInputRequest(signal)` paresseux (`import('./quickVoiceCreate.ts')`, `.catch(() => {})`) |
| `src/renderer/rendererWorkspaceCycle.ts` | Transmission de `win: d.win` vers `buildListViewDataPayload` |
| `src/views/list/index.ts` | Élargissement de `onVoiceInputRequest?: (signal?: AbortSignal) => void`, affichage conditionnel `[data-list-voice-create="true"]` uniquement si `ctx.supportsVoiceInput === true && !ctx.readOnly && !ctx.includeTrashed` avec icône Clay 3D `26B` (`variant: 'icon-only'`, `labelMode: 'icon_only'`, `.cami-voice-btn`), invocation directe de `ctx.onVoiceInputRequest(ctx.signal)` au clic (repli `handleQuickCreate(input.value, 'nouveau')` conservé uniquement si absent pour rétrocompatibilité `listView.test.ts`) |
| `src/i18n/fr.json` | Ajout des 20 clés `voice.*` (`listening_title`, `listening_hint`, `listening_stop`, `fallback_title`, `fallback_hint`, `fallback_input_label`, `fallback_input_placeholder`, `fallback_submit`, `fallback_cancel`, `fallback_error_empty`, `fallback_error_save`, `reason_not_allowed`, `reason_service_not_allowed`, `reason_network`, `reason_no_speech`, `reason_audio_capture`, `reason_offline`, `reason_timeout`, `reason_start_error`, `reason_unknown`) |
| `src/theme/base.css` | Ajout des classes `.cami-voice-*` (tokens uniquement, zéro `scale()`, `@keyframes cami-voice-pulse` sur `opacity` uniquement) et correctif responsive `@media (max-width: 640px)` pour garder `.cami-list-quick-create` sur une seule ligne (`flex-wrap: nowrap`, `.cami-list-quick-input` avec `flex: 1 1 auto; min-width: 0`) |
| `src/theme/print.css` | Masquage à l'impression (`display: none !important`) de `.cami-voice-btn` et `.cami-voice-listening-bar` |
| `package.json` | Enregistrement de `src/__tests__/quickVoiceCreate.test.ts` dans `"test"` et `"test:ui"` via `replace_file_content` |
| `ARCHITECTURE_MAP.md` | Mise à jour des métriques d'en-tête (`161` modules TS hors `__tests__`, `src/kernel/` = `8,58 %`, `dist/assets/index-*.js` = `463,10 Ko` / `474,21 kB`, chunk paresseux `8,80 kB`, `53/53` suites · `401/401` tests) et lignes §2 de `4.1e` |
| `regles-evolutions/ETAT_REPRISE.md` | Mise à jour de clôture `4.1e ✅` (`28/12/2026`), prochaine porte d'entrée = régénération `Phase 8` des prompts `4.2` avec `Neon` |

### E.3 Détail fonctionnel et technique (Lot E)

1. **Modale de repli & bandeau d'écoute (`src/ui-kit/voiceQuickCreateModal.ts`) :** basée sur `createModal` + `NavigationOverlayStack` (`Échap`, restauration du focus, verrou `inFlight`, garde `closingAfterSave`, support `AbortSignal`, zéro `window.alert`). Le bandeau `openVoiceListeningBanner` expose une région live `role="status"` / `aria-live="polite"`, l'icône Clay 3D `26B`, la transcription intermédiaire et un bouton « Arrêter » relié à l'`AbortSignal`.
2. **Orchestration vocale paresseuse (`src/renderer/quickVoiceCreate.ts`) :** garde anti-sessions concurrentes, langue issue d'`i18n`, `interimResults: true`, `maxAlternatives: 1`, `continuous: false`, verrou anti-doublon `sessionCommitted`, timeout d'inactivité borné `12 000 ms` systématiquement libéré via `clearTimeout` dans `finally` (invariant `B1`), et repli modale sur `not-allowed`, `service-not-allowed`, `network`, `no-speech`, `audio-capture`, `offline`, `timeout`, `start-error`, `unknown`.
3. **Couture zéro-poids au boot :** `ViewMountContext` déclare les props optionnelles sans code runtime ; `rendererWorkspaceCycleHelpers.ts` effectue une vérification 2 lignes `hasSpeechRecognition(p.win)` et ne charge `quickVoiceCreate.ts` qu'au clic utilisateur.
4. **Tests de couture sans mock de persistance (`src/__tests__/quickVoiceCreate.test.ts`) :**
   - (1) Détection supportée vs non supportée (zéro bouton micro factice, masqué en `readOnly` / `includeTrashed`, icône `26B`, absence de création silencieuse depuis `input.value` si `onVoiceInputRequest` est défini).
   - (2) Session nominale (intermédiaire + double finale + `onend`) → `1` seule création `statusCode: 'nouveau'` via SQLite réel (`NodeSqliteTestDriver` + `createDataWorkerController` + `createDataWorkerClient`) + `CommandBus` + `1` `Undo`.
   - (3) Repli modale (`not-allowed`, `network`, `no-speech`, `offline`, exception `.start()`), validation `Enter`, annulation `Escape`, rejet champ vide, signal déjà annulé.
   - (4) Timeout d'inactivité borné (`B1`), `AbortSignal`, bouton « Arrêter » et cycle ouvrir/annuler/rouvrir propre.

### E.4 Anomalies rencontrées, causes racines et correctifs appliqués (Lot E)

1. **Parsing option `grep` avec motif commençant par `--`** (`grep -rnIE '--cami-danger'`) → `grep: unrecognized option '--cami-danger'`. Corrigé avec `--` avant le motif.
2. **Narrowing TypeScript dans `src/renderer/quickVoiceCreate.ts` (`l. 433`)** → `Property 'dispose' does not exist on type 'never'` (variable `banner` assignée uniquement à l'intérieur de `new Promise`, réduite à `null` dans `finally`). Corrigé par un helper local `disposeBanner()`.
3. **Dépassement de taille sur `src/renderer/quickVoiceCreate.ts`** → `14 346` o (> `14 Ko = 14 336` o). Corrigé en allégeant l'en-tête documentaire → `13 947` o.
4. **Variable CSS inexistante `--cami-danger-bg`** introduite initialement dans `src/theme/base.css` (absente de `src/theme/tokens.css`, qui ne fournit que `--cami-danger`, `--cami-danger-solid` et `--cami-danger-on-solid`). Corrigé par `outline: 2px solid var(--cami-danger); outline-offset: 2px;`.
5. **Erreurs TypeScript sur mocks écrits à la main dans `src/__tests__/quickVoiceCreate.test.ts`** : `FakeSpeechRecognition.onresult` incompatible avec `SpeechRecognitionEventLike`, `filters` sans `showRecurrences: false` et `searchMode: 'contains'` au lieu de `'simple'`, `createCommandBus` appelé avec `persistence` / `nowFn` inexistants, `userContext.setActiveUser(profile)` au lieu de `setUsers([profile], id)`, `queryRecords` sans `limit`/`offset` ni `.page.items`, mock `runInternalDispatch` sans générique `<T>`. Corrigé en branchant le vrai moteur SQLite (`NodeSqliteTestDriver` + `createDataWorkerController` + `createDataWorkerClient` / `dataPort`) et les signatures exactes → `lint` `0` erreur.
6. **Bug logique critique de fermeture modale capté par `quickVoiceCreate.test.ts:459`** : `expected 'fallback_created', received 'cancelled'`. Cause racine : dans `openVoiceQuickCreateModal`, `await modal.close('programmatic')` déclenchait de façon synchrone `modal.onClose` → `finish(false)` **avant** l'appel `finish(true)` après sauvegarde réussie. Corrigé avec un verrou `let closingAfterSave = false;` positionné à `true` avant `modal.close('programmatic')` et gardé dans `onClose` (`if (!settled && !closingAfterSave)`).
7. **Défaut de mise en page mobile `390×844` (`r1-voice-mobile.png`)** : le bouton micro passait seul sur une seconde ligne sous le champ de saisie rapide (`flex-wrap: wrap` + `flex: 1 1 200px`). Corrigé dans `src/theme/base.css` sous `@media (max-width: 640px)` (`.cami-list-quick-create { flex-wrap: nowrap; }`, `.cami-list-quick-input { flex: 1 1 auto; min-width: 0; }`). Re-vérifié en `r2-voice-mobile.png` (`sameRow: true`, `overflowX: false`, `inpW: 173`, `micW: 36`).
8. **Divergence `compile_applet` vs `vite build` (répétition du pattern Lots A & B)** : après `compile_applet`, `dist/assets/index-D-GKrfJR.js` pesait `777.47 kB` (bundle non minifié > `500 kB`), faisant échouer `architectureGuardDist.test.ts`. Corrigé en relançant `npm run build` (`dist/assets/index-DRh7dXop.js` = `474.21 kB`) puis `architectureGuardDist.test.ts` (`4/4` PASS).
9. **Observation préexistante sur sprites SVG & captures d'écran** : dans les captures Chromium de `4.1e`, l'icône Clay 3D `26B` (et les icônes Clay 3D d'en-tête) apparaissaient sans dégradés radiaux à cause de `display: none` sur `#cami-svg-sprite` *(non modifié en `4.1e` ; corrigé ultérieurement dans le Lot B via `visibility: hidden` + `0×0`)*.

### E.5 Vérifications exécutées et métriques observées (Lot E)

- **`npm run lint` (`tsc --noEmit && tsc -p tsconfig.worker.json --noEmit`) :** PASS (`0` erreur).
- **`npm run check-version` :** PASS (`[OK] v2.0.0.0`).
- **`npm run test:guard` :** PASS (`15/15` — `architectureGuard.test.ts` `11/11`, `architectureGuardDist.test.ts` `4/4`). Alertes préventives `> 22 Ko` signalées par le garde : `src/ui-kit/headerOptionM1.ts` (`24.3 Ko`), `src/data-engine/recordsRepository.ts` (`24.1 Ko`), `src/data-engine/backupZipImporter.ts` (`24.1 Ko`), `src/briques/recurrences/index.ts` (`22.1 Ko`).
- **`npm run test:ui` :** PASS (`25/25` suites · `191/191` tests, `38 482 ms`).
- **`npm test` :** PASS (`53/53` suites · `401/401` tests, `73 352 ms` — exécuté avant le micro-ajustement CSS mobile de 9 lignes ; `npm run build`, `architectureGuardDist.test.ts` et Chromium mobile `r2` ont été relancés après ce correctif CSS).
- **`npm run build` (`vite build`, `1.28 s` final) :**
  - `dist/assets/index-DRh7dXop.js` : **`474.21 kB`** (`gzip: 140.23 kB`, `< 500 kB`).
  - `dist/assets/quickVoiceCreate-LdLRd5hk.js` : **`8.80 kB`** (`gzip: 3.06 kB`, chunk paresseux séparé).
  - `dist/assets/index-DRl1uFum.css` : `112.11 kB` (`gzip: 13.81 kB`).
- **`node scripts/runTestsSafe.mjs src/__tests__/architectureGuardDist.test.ts` (post-build final) :** PASS (`4/4`, `1 269 ms`).
- **Recette Chromium (`playwright-cli close-all` avant/après) :**
  - *Note environnement :* Chromium headless expose nativement `window.SpeechRecognition` et `window.webkitSpeechRecognition`.
  - Round 1 (`r1-voice-desktop.png`, `r1-voice-listening.png`, `r1-voice-fallback.png`, `r1-voice-mobile.png`) : `micVisible: true`, `has26B: 1`, `interimText: "Appeler le"`, `bodyHasDentiste: true`, `bodyHasPain: true`, `rowCount: 2`, `overflowX: false`, `mobileMicVisible: true`, `micCountWithoutApi: 0`, `errorCount: 0`.
  - Round 2 mobile `390×844` (`r2-voice-mobile.png`) : `overflowX: false`, `sameRow: true`, `inpW: 173`, `micW: 36`.

### E.6 Points de vigilance & écarts résiduels relevés (Lot E)

1. **Évolution ultérieure du masquage micro (`Lot E` → `Lot B`) :** en `4.1e`, `hasSpeechRecognition(win)` masquait le bouton micro si l'API était absente ; le Lot B a ensuite choisi de le garder toujours visible (repli modale direct sur navigateur sans `SpeechRecognition`). `Neon` devra confirmer quelle politique est désormais normative dans `REGLES_UI_UX.md §7`.
2. **Répétition du piège `compile_applet` vs `vite build` (3e occurrence : Lots A, B et E) :** l'exécution de `compile_applet` produit systématiquement un `dist/assets/index-*.js` non minifié (> `500 kB`) qui casse `architectureGuardDist.test.ts` tant que `npm run build` n'est pas relancé.
3. **Tokens CSS non vérifiés mécaniquement :** l'usage accidentel de `--cami-danger-bg` (absent de `tokens.css`) n'a été détecté que par `grep` manuel, pas par `lint` ni `test:guard`.
4. **Piège récurrent des modales transactionnelles avec `onClose` :** `modal.close('programmatic')` déclenchant `onClose` de façon synchrone avant le `resolve(true)` de l'appelant peut inverser silencieusement un succès en annulation si aucun verrou (`closingAfterSave` ou filtre sur `reason`) n'est en place.
5. **Re-vérification complète après retouche CSS mobile :** après le correctif `@media (max-width: 640px)` de 9 lignes, seuls `build`, `architectureGuardDist.test.ts` et Chromium mobile `r2` ont été relancés (pas `npm test` complet, car zéro JS/TS modifié).

### E.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot E)

*(Compléments sans doublon aux sections §7, §B.7, §C.6 et §D.4.)*

#### A. Détecteurs mécaniques prioritaires
1. **Détecteur de variables CSS `var(--cami-*)` non définies (`architectureGuard*.test.ts`) :** scanner `src/theme/base.css` et `src/theme/print.css` pour vérifier que chaque `var(--cami-*)` référencé existe bien dans `src/theme/tokens.css` (ou est déclaré localement), afin d'empêcher des styles cassés silencieux comme `--cami-danger-bg`.
2. **Audit / garde conventionnel sur `createModal({ onClose })` avec `close('programmatic')` :** vérifier ou tester systématiquement qu'une modale transactionnelle ne résout pas `cancelled` / `false` lorsque la fermeture est déclenchée après sauvegarde réussie (`reason === 'programmatic'` ou drapeau `closingAfterSave`).
3. **Renforcement du rappel/détecteur `compile_applet` vs `vite build` et `svg` sprite `display: none` :** confirme la priorité des détecteurs déjà proposés en §7A (`#2`) et §B.7A (`#3`/`#6`).

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Garde de fermeture programmatique post-sauvegarde (`REGLES_CONCEPTION_DEV.md` `A4`) :** dans toute modale asynchrone résolvant un booléen ou un résultat via `onClose`, protéger la résolution d'annulation contre une fermeture programmatique consécutive à une validation réussie (ex. drapeau `closingAfterSave` ou contrôle explicite de la raison de fermeture).
2. **Existence obligatoire des tokens CSS `var(--cami-*)` (`REGLES_UI_UX.md`) :** toute référence `var(--cami-*)` ajoutée dans les feuilles de style doit correspondre à un token défini dans `src/theme/tokens.css` pour garantir un rendu cohérent sur les 4 thèmes WCAG AA.
3. **Barre de saisie rapide sur une seule ligne sur mobile (`REGLES_UI_UX.md`) :** sous `@media (max-width: 640px)`, une barre combinant un champ de saisie rapide et un bouton d'action compact doit utiliser `flex-wrap: nowrap` avec `flex: 1 1 auto; min-width: 0` sur le champ afin d'éviter le passage orphelin du bouton à la ligne.
4. **Tests de couture réels plutôt que mocks de persistance fragiles (`REGLES_CONCEPTION_DEV.md §6`) :** pour toute nouvelle action utilisateur déclenchant `CommandBus` + `Undo`, privilégier un test d'intégration sur le vrai moteur SQLite de test (`NodeSqliteTestDriver` + `DataWorkerClient`) plutôt que des stubs manuels de persistance.

---

## Lot F — Hub « Mes Carnets » & sélecteur `5A`, Fusion intelligente (`smart_merge`) & synchro Drive, grille de recette utilisateur & préparation prompt `4.1e`

> **Modèle source :** `Helium` (diagnostic & correctifs validés par l'utilisateur, recette navigateur réel, rédaction de `RECETTE_UTILISATEUR.md`, point de situation pré-`4.2` et préparation du *Prompt `4.1e`* — `28/12/2026`).  
> **Version applicative :** `v2.0.0.0` (inchangée, aucune incrémentation de `APP_VERSION`).  
> **Statut des règles :** aucun fichier de règles existant n'a été modifié (`RECETTE_UTILISATEUR.md` est un document opérationnel de recette autonome).  
> **Repère chronologique :** les correctifs de code du Lot F ont été réalisés **avant** les évolutions ultérieures décrites dans les Lots A, B et E (les tailles et lignes du tableau F.2 reflètent la mesure réelle actuelle sur disque au `28/12/2026`).

### F.1 Contexte, demandes chronologiques & décisions utilisateur validées

1. **Suite du dépannage Google Drive OAuth (en amont de ce chat)** : connexion Google Drive confirmée fonctionnelle par l'utilisateur, mais **2 anomalies terrain** remontées :
   - **Problème 1 — 2 Carnets créés, impossible de voir ou sélectionner le second** : `☰ → Mes Carnets` ouvrait l'écran vide de premier démarrage au lieu de lister les Carnets existants ; le cartouche d'en-tête `5A` n'avait ni chevron `▾` ni compteur de Carnets indiquant qu'il s'agissait d'un sélecteur cliquable ; `header.update(...)` fermait inconditionnellement les popovers ouverts à chaque notification de synchronisation/authentification (refermant `5A` pendant les ticks Google Drive).
   - **Problème 2 — La « Fusion intelligente » (`smart_merge`) semblait ne pas fonctionner (alors que le « Remplacement complet » fonctionnait)** : `smart_merge` n'écrivait pas les Carnets, éléments, liens et médias ajoutés/fusionnés dans `sync_journal` (et la réactivation d'éléments supprimés émettait des patchs partiels), empêchant Google Drive de les propager ; `onAfterRestore` ne remettait pas `homeMode = false`, laissant l'utilisateur bloqué sur l'écran d'accueil après restauration ; les éléments supprimés localement et les modifications locales plus récentes étaient ignorés silencieusement avec un simple toast muet *« Restauration terminée. »* ; `counts.carnets` incluait à tort les Carnets ignorés (tombstones).
   - **Accord explicite (`« oui »`)** pour appliquer la solution complète proposée.
2. **Grille de recette exhaustive (`RECETTE_UTILISATEUR.md`)** :
   - Création d'un fichier Markdown unique couvrant `65` points à tester (`8` thèmes + section `9` remarques libres), avec demande d'explication préalable puis validation du format Markdown.
   - Déplacement demandé dans `/regles-evolutions/RECETTE_UTILISATEUR.md` (suppression de `/RECETTE_UTILISATEUR.md` à la racine).
   - Retour demandé sur le format à **2 lignes de cases à cocher** (`- [ ] Contrôlé` et `- [ ] OK   |   [ ] Pas OK`) + **bloc de commentaire grisé** (`> **Commentaire :**`).
3. **Cadrage pré-`4.2` & Prompt `4.1e`** : inventaire factuel des prérequis restants avant `4.2` (recette terrain, micro-tranche `4.1e`, régénération `Phase 8` des prompts `4.2`) et rédaction du *Prompt `4.1e`* prêt à copier (exécuté ultérieurement dans le Lot E).

### F.2 Inventaire complet des fichiers créés, supprimés et modifiés (Lot F)

*(Tailles et nombres de lignes mesurés sur disque au `28/12/2026` — incluent pour les fichiers partagés les évolutions ultérieures des Lots A, B et E ; la colonne « Nature » précise la contribution exacte du Lot F.)*

#### Fichiers créés (3)
| Fichier | Lignes | Octets | Rôle |
| :--- | ---: | ---: | :--- |
| `src/ui-kit/carnetsHubScreen.ts` | 164 | 6 260 | Écran dédié « Mes Carnets » (`data-carnets-hub="true"`, grille de cartes `data-hub-carnet-id`, ouverture au clic `data-hub-open-carnet`, réglages `data-hub-settings-carnet`, boutons `create-carnet` et `open-backup`) |
| `src/__tests__/carnetsHubAndSmartMerge.test.ts` | 229 | 10 342 | Suite de 3 tests (`createCarnetsHubScreen`, chevron/compteur `5A` + survie du popover pendant sync update, `smart_merge` + `sync_journal` + compteurs `unchanged`/`skipped`/`revived` + `buildBackupRestoreToast`) |
| `regles-evolutions/RECETTE_UTILISATEUR.md` | 598 | 30 393 | Carnet de recette utilisateur exhaustif (`65` points `T1.1`–`T8.9` + `§9` remarques générales), 2 lignes de cases à cocher + bloc `> **Commentaire :**` |

*(Fichier temporaire supprimé à la demande de l'utilisateur : `/RECETTE_UTILISATEUR.md` à la racine du projet.)*

#### Fichiers applicatifs modifiés (10)
| Fichier | Lignes | Octets | Nature de la modification (Lot F) |
| :--- | ---: | ---: | :--- |
| `src/ui-kit/headerOptionM1.ts` | 547 | 19 514 | Attribut `aria-haspopup="dialog"`, synchro `aria-expanded`, `title={t.t('nav.carnet_selector')}`, compteur `({count})` (`data-carnets-count`) dès `carnets.length > 1`, chevron visible `▾` (`.cami-header-cartouche-chevron`) dans `[data-selector-trigger="5A"]`, et non-fermeture des popovers ouverts lors de mises à jour limitées à `authState`/`syncStatus` |
| `src/renderer/rendererWorkspaceCycle.ts` | 680 | **26 117** | Ajout de `mountCarnetsHub(carnets, activeCarnetId)` et nettoyage associé |
| `src/renderer/universalRenderer.ts` | 505 | 18 179 | `FirstRunScreen` monté uniquement si `carnets.length === 0` ; `CarnetsHubScreen` monté si `carnets.length > 0 && homeMode` ; câblage `onCreateCarnet` / `onOpenCarnetSettings` ; remise à zéro **`homeMode = false`** dans `onAfterRestore` |
| `src/data-engine/backupZipImporter.ts` | 588 | **24 654** | Helpers `buildSpaceSyncPatch`, `buildRecordSyncPatch`, `isSpaceBusinessEqual`, `isRecordBusinessEqual` ; journalisation complète dans `sync_journal` en `smart_merge` (ajouts, modifications métier et réactivations) ; traitement uniforme `trashedAtMs !== null` comme supprimé ; compteurs `resurrectedCarnets`/`Records`, `skippedDeletedCarnets`/`Records`, `unchangedCarnets`/`Records` (sans compter les tombstones ignorés dans `counts.carnets`) |
| `src/data-engine/dataWorkerHandlers.ts` | 451 | 19 641 | Relais complet des nouveaux compteurs `restoredCounts` vers le client RPC |
| `src/contracts/workers.ts` | 413 | 12 978 | Extension du contrat de type `restoredCounts` (`0` octet runtime) |
| `src/renderer/shellBackupHelpers.ts` | 483 | 19 465 | Bloc d'aide dynamique `[data-backup-mode-help="true"]` dans `openBackupZipModal` (`smart_merge` vs `full_replace`) + helper pur `buildBackupRestoreToast(mode, counts)` (résumé net des ajouts/modifications, alerte sur éléments supprimés ignorés, explication explicite si aucune donnée plus récente) |
| `src/renderer/shellModalsBridge.ts` | 424 | 20 862 | Branchement de `buildBackupRestoreToast` dans `importBackupZip` |
| `src/i18n/fr.json` | 1 079 | 70 539 | Ajout des clés FR `hub.*` (`carnets_count`, `select_carnet_hint`, `active_carnet_badge`, `open_carnet_settings_aria`) et `workspace.backup_mode_*` / `workspace.backup_merge_*` / `workspace.backup_restore_done_counts` |
| `src/theme/base.css` | 4 580 | 124 358 | Styles `.cami-header-cartouche-count`, `.cami-header-cartouche-chevron`, `.cami-carnets-hub*`, `.cami-carnet-hub-*` et `.cami-backup-mode-help` |

### F.3 Détail des corrections, modifications et ajouts (Lot F)

1. **Multi-Carnets utilisable & robuste pendant la synchro Drive (`carnetsHubScreen.ts`, `headerOptionM1.ts`, `rendererWorkspaceCycle.ts`, `universalRenderer.ts`) :**
   - `☰ → Mes Carnets` affiche désormais un hub dédié avec tous les Carnets existants (badge « Ouvert », compteur, réglages par carte, création, accès sauvegarde `.zip`) ; l'écran de premier démarrage ne s'affiche plus que lorsque `carnets.length === 0`.
   - Le sélecteur `5A` signale explicitement la multiplicité (`(N)` + `▾`, accessibilité `aria-haspopup`/`aria-expanded`) et ne se referme plus lorsqu'une mise à jour d'en-tête ne touche que `authState` ou `syncStatus`.
2. **Fusion intelligente (`smart_merge`) fiable, synchronisable et lisible (`backupZipImporter.ts`, `dataWorkerHandlers.ts`, `workers.ts`, `shellBackupHelpers.ts`, `shellModalsBridge.ts`) :**
   - Émission de patchs complets dans `sync_journal` (`buildSpaceSyncPatch` / `buildRecordSyncPatch`) pour chaque Carnet/élément/lien/média ajouté, modifié sur le plan métier ou réactivé, assurant leur propagation vers Google Drive.
   - Comparaison métier pure (`isSpaceBusinessEqual` / `isRecordBusinessEqual`) évitant les faux positifs dus au backfill des métadonnées `fieldHlc` (ex. `templateId`).
   - Sortie automatique de l'écran d'accueil (`homeMode = false`) dans `onAfterRestore`.
   - Compteurs détaillés rétrocompatibles (`counts.carnets` préservé pour les tests existants, `unchanged*` et `skippedDeleted*` exposés séparément, calcul net dans `buildBackupRestoreToast`) + texte d'aide contextuel dynamique dans la modale de restauration.
3. **Outillage de recette & cadrage (`RECETTE_UTILISATEUR.md`, prompt `4.1e`) :**
   - Grille de recette exhaustive de `65` points couvrant l'intégralité de l'état `v2.0.0.0` (fin `4.1` + correctifs multi-Carnets / fusion intelligente), installée dans `/regles-evolutions/RECETTE_UTILISATEUR.md`.
   - Clarification auprès de l'utilisateur que le Markdown en mode *Aperçu* permet de cocher les cases mais pas d'éditer du texte libre (mode *Code/Édition* requis pour écrire dans les blocs `> **Commentaire :**`).

### F.4 Anomalies rencontrées, causes racines et correctifs appliqués (Lot F)

| # | Symptôme / Erreur | Cause racine exacte | Correctif appliqué |
| :--- | :--- | :--- | :--- |
| 1 | `carnetsHubAndSmartMerge.test.ts` ne compilait pas au premier lancement | Mauvais chemins relatifs vers les helpers (`domTestHarness.ts`, `nodeSqliteTestDriver.ts`) et nom d'export inexact (`initializeDatabaseSchema`) | Corrigé vers `./helpers/domTestHarness.ts` (`installDomHarness` + `cleanup()`), `./helpers/nodeSqliteTestDriver.ts` et `initializeCanonicalDatabase` |
| 2 | `mergeNoop.restoredCounts` signalait un changement lors d'un ré-import identique | `mergeActiveSpace` / `mergeActiveRecord` complétaient des clés `fieldHlc` manquantes (ex. `templateId`), produisant un faux positif si l'on comparait les objets complets | Ajout de `isSpaceBusinessEqual` / `isRecordBusinessEqual` comparant uniquement les champs métier |
| 3 | Régression `universalRenderer.test.ts:590` (`imp.carnets >= 1`) | Exclure les Carnets inchangés de `counts.carnets` cassait le contrat historique du compteur réconcilié | `unchangedCarnets`/`unchangedRecords` suivis séparément ; décompte net calculé dans `buildBackupRestoreToast` |
| 4 | Erreur `playwright-cli` : `SyntaxError: '[data-selector-trigger=5A]' is not a valid selector` | Valeur d'attribut CSS commençant par un chiffre (`5A`) non entourée de guillemets | Sélecteur corrigé en `[data-selector-trigger="5A"]` |
| 5 | Timeout clic `playwright-cli` (`30 000 ms`) sur un bouton sous-jacent | Sélecteur `.last()` ciblait le bouton de fond alors que la modale de notice modèle (`.cami-modal-backdrop`) interceptait les clics | Helper `dismissModals()` + ciblage explicite de la modale active (`.cami-modal-backdrop`) |
| 6 | Échec d'`architectureGuardDist.test.ts` (`dist/assets/index-Dc-xM5sB.js` à `774.49 kB > 500 kB`) | `compile_applet` exécuté en parallèle écrasait le bundle minifié de `vite build` par une sortie non optimisée | Exécution séquentielle `npm run build` (`471.86 kB`) puis `architectureGuardDist.test.ts` (`4/4` PASS) — **4e occurrence confirmée (Lots A, B, E & F)** |

### F.5 Vérifications exécutées et métriques observées (Lot F)

- **`compile_applet` :** ✅ compilation réussie.
- **`lint_applet` (`tsc --noEmit && tsc -p tsconfig.worker.json --noEmit`) :** ✅ `0` erreur.
- **Tests ciblés (`carnetsHubAndSmartMerge`, `backupZip`, `navigationShell`, `universalRenderer`, `architectureGuard`) :** ✅ `5/5` fichiers · `43/43` tests passés.
- **Suite complète `npm test` :** ✅ `396/397` passés sur le 1er passage (seul échec : `architectureGuardDist.test.ts` causé par le bundle `compile_applet` de `774.49 kB`), puis **`architectureGuardDist.test.ts` (`4/4`) + `carnetsHubAndSmartMerge.test.ts` (`3/3`) ✅ `7/7`** après `npm run build`.
- **`npm run check-version` :** ✅ `v2.0.0.0` cohérente.
- **`npm run build` (`vite build`, `1.37 s`) :** ✅ `dist/assets/index-zdoS-NLv.js` **`471.86 kB`** (`gzip: 139.42 kB`, `< 500 kB`).
- **Recette navigateur réel Chromium (`playwright-cli`, `1440×900`, `close-all` avant/après) :** ✅ parcours complet exécuté sans erreur (`0` erreur console, `0` warning) : création Carnet 1 → création `"Carnet Pro"` via `5A` → `☰ → Mes Carnets` (`[data-carnets-hub="true"]`, `2` cartes) → bascule vers Carnet 1 → ouverture modale sauvegarde & bascule de l'aide `[data-backup-mode-help="true"]` (`smart_merge` vs `full_replace`). *Note : les 2 captures `.png` générées n'ont pas pu être relues visuellement par l'outil image car la pièce jointe a été omise par le système de média.*
- **Contrôle garde-fou après création/déplacement/reformatage de `RECETTE_UTILISATEUR.md` :** ✅ `architectureGuard.test.ts` (`11/11`) à chaque passage.

### F.6 Points de vigilance & écarts résiduels relevés (Lot F)

1. **2ᵉ test orphelin de `package.json` `"test"` (même pattern que Lot A !) :** `src/__tests__/carnetsHubAndSmartMerge.test.ts` n'est **pas inscrit** dans le script `"test"` de `package.json` (ni dans `"test:ui"`). Il passe `3/3` en lancement direct mais ne sera pas rejoué automatiquement par `npm test` tant qu'il n'est pas ajouté.
2. **Proximité du plafond dur sur `src/data-engine/backupZipImporter.ts` :** désormais **`24 654` octets (`588` l.)** — au-dessus de la veille `22 Ko` et à `~1,9 Ko` du plafond dur `26 624` o (toute future extension devra extraire un sous-module vers `backupZipMergeHelpers.ts`).
3. **4ᵉ occurrence confirmée de la divergence `compile_applet` vs `vite build` (Lots A, B, E & F) :** `compile_applet` écrase `dist/assets/index-*.js` par un bundle non minifié (`~774–778 kB`) incompatible avec `architectureGuardDist.test.ts`.
4. **Non testé en bout-en-bout réel sur compte Google Drive actif dans ce chat :** la propagation Drive après `smart_merge` et création d'un 2ᵉ Carnet est vérifiée via `sync_journal` en tests automatisés, mais reste à valider sur le vrai compte utilisateur (`RECETTE_UTILISATEUR.md` `T8.4`).
5. **Relecture visuelle des captures `r1-hub-desktop.png` / `r1-backup-modal.png` non aboutie :** omises côté transport média lors de la session ; le rendu visuel du Hub et du bloc d'aide sauvegarde reste à confirmer lors de la recette utilisateur (`T2.2`, `T7.2`).
6. **Éléments de `RECETTE_UTILISATEUR.md` antérieurs aux Lots A, B & E :** plusieurs points (`T1.x`, `T3.x`, `T5.4–T5.5`, dictée vocale `4.1e`, barre d'outils icônes seules) devront être alignés si l'utilisateur souhaite une grille synchronisée avec les dernières évolutions UI.

### F.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot F)

*(Compléments sans doublon aux sections §7, §B.7, §C.6, §D.4 et §E.7.)*

#### A. Détecteurs mécaniques prioritaires
1. **Priorité maximale — Détecteur de fichiers `src/__tests__/*.test.ts` absents de `package.json` `"test"` :** **2 occurrences indépendantes déjà prouvées** (`recurrenceV2SummariesAndAnchor.test.ts` Lot A + `carnetsHubAndSmartMerge.test.ts` Lot F). Ajouter une vérification automatique dans `architectureGuard.test.ts` garantira zéro test orphelin silencieux.
2. **Détecteur/garde sur la fraîcheur de `dist/` optimisé (4 occurrences : Lots A, B, E & F) :** confirmer explicitement dans `MEMO_EXECUTION_COURTE.md` / `test:guard` qu'on ne lance jamais `compile_applet` en parallèle de `npm test` / `architectureGuardDist.test.ts`, ou toujours séquencer `npm run build && npm run test:guard`.
3. **Test de non-régression `sync_journal` pour tout chemin de fusion/restauration (`smart_merge`, import `.ics`, migration) :** vérifier qu'une écriture fusionnée ou réactivée émet bien une entrée complète dans `sync_journal` (et zéro entrée en cas d'égalité métier `no-op`, symétrie `A2`).

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Émission `sync_journal` symétrique et comparaison métier pure (`REGLES_CONCEPTION_DEV.md` `A2`) :** toute opération de fusion ou d'import différentiel (`smart_merge`) doit comparer uniquement les champs métier (hors métadonnées techniques telles que le backfill `fieldHlc`), ne rien écrire dans `sync_journal` en cas de `no-op`, et y journaliser un patch complet pour chaque entité ajoutée, modifiée ou réactivée afin qu'elle se propage en multi-appareils.
2. **Rétroaction explicite sur les opérations silencieuses ou partielles (`REGLES_UI_UX.md` `4B`) :** lors d'une fusion/importation susceptible d'ignorer des éléments (tombstones locaux ou versions locales plus récentes), afficher systématiquement un résumé chiffré net distinguant les ajouts appliqués, les éléments déjà à jour et les suppressions ignorées (avec l'option pour les récupérer).
3. **Persistance des popovers d'en-tête face aux rafraîchissements de fond (`REGLES_UI_UX.md` `A4`) :** une mise à jour d'état de fond (`authState`, `syncStatus`, horloge) dans l'en-tête ne doit jamais refermer un menu ou sélecteur actuellement ouvert par l'utilisateur (`5A`, `☰`, filtres).
4. **Sortie explicite des modes d'accueil après restauration de données (`REGLES_UI_UX.md`) :** dès qu'une restauration ou synchronisation peuple le magasin depuis un écran d'accueil ou *Mes Carnets*, réinitialiser le mode d'accueil (`homeMode = false`) pour ouvrir directement le Carnet actif restauré.

---

## Lot G — Diagnostic approfondi des occurrences virtuelles, cadrage récurrences multi-dates & projection (passé + à venir + annuel) et génération de 4 prompts dédiés

> **Date :** `29/12/2026`  
> **Modèles sources :** `Hydrogen` (tentative initiale jugée insuffisante par l'utilisateur) puis **`Neon`** (Mode Max — investigation approfondie code + Chromium, proposition d'architecture validée et rédaction de 4 prompts autonomes).  
> **Version applicative :** `v2.0.0.0` (inchangée, `0` fichier `src/` modifié — chantier cadré et prêt à exécuter en chats vierges).

### G.1 Contexte, demandes chronologiques & arbitrages utilisateur validés

1. **Problème signalé :** un élément possède bien une récurrence définie (icône et résumé affichés sur la fiche maître), mais ses occurrences virtuelles n'apparaissent **jamais** dans la Vue Liste — **même après clic sur le bouton `show_recurrences`** de la barre d'outils.
2. **Comportements intentionnels reconfirmés par l'utilisateur (à préserver impérativement) :**
   - Masquage par défaut des occurrences virtuelles à l'ouverture (`hideRecurrencesByDefault: true`) ;
   - Affichage de l'icône/résumé de récurrence sur la fiche maître même lorsque les occurrences virtuelles sont masquées ;
   - Bouton `show_recurrences` (`42B`) de la barre d'outils affiché en mode `icon_only`.
3. **Trois exigences produit structurantes validées avec `Neon` :**
   - **Multi-dates / multi-Carnets :** la brique Récurrences doit s'adapter à tout type de Carnet comportant une ou plusieurs dates en proposant une **liste déroulante dynamique des libellés des champs date de l'élément et du Carnet** (natifs *Échéance*, *Date de début*, *Date de fin* + champs personnalisés `date`/`datetime`), avec **présélection automatique de la date la plus probable** (seule date renseignée, sinon priorité du Carnet).
   - **Source unique de vérité :** centraliser la résolution de la date de base dans une fonction pure partagée (`resolveRecurrenceAnchorIso`) consommée à l'identique par éditeur, résumé, moteur, projection et complétion.
   - **Point de départ = date de base de l'élément (passé + à venir) :** le point de départ d'une récurrence n'est **jamais « aujourd'hui »**, mais la **date de départ choisie pour l'élément** ; un élément dont la date est passée doit donc afficher ses occurrences virtuelles **passées ET à venir** (sauf filtre explicite `Du … au …` saisi par l'utilisateur), et toute récurrence annuelle / intervalle long / date future doit projeter ses prochaines occurrences sans être coupée par un horizon rigide `aujourd'hui + 12 mois`.
4. **Décision d'exécution validée :** ne pas coder dans ce chat (déjà compacté), mais écrire **4 prompts autonomes (Prompts 1–3 + Prompt 4 `N+1`)** et leur planning Free Tier dans des fichiers dédiés préservant intacte la Tranche `4.2`.

### G.2 Inventaire des fichiers créés & fichiers applicatifs audités (mesures au `29/12/2026`)

#### Fichiers créés (2 fichiers opérationnels Markdown — `0` fichier `src/` modifié)
| Fichier | Rôle |
| :--- | :--- |
| `regles-evolutions/CORRECTIF_RECURRENCES-PROMPTS_ACTIFS.md` | 4 prompts autonomes : Prompt 1 `[Neon]` (contrats + `resolveRecurrenceAnchorIso` + moteur/projection passé+à venir+annuel), Prompt 2 `[Helium]` (scission `index.ts` ➔ `recurrenceAnchorUi.ts`, sélecteur dynamique multi-dates, fiabilisation éditeur), Prompt 3 `[Helium]` (complétion, limite SQL > 50, menu `…` mobile `pressed`, WBS replié, recette Chromium), Prompt 4 `N+1` `[Neon]` (audit 6 étapes) |
| `regles-evolutions/CORRECTIF_RECURRENCES-PLANNING_PROMPTS_FREETIER.md` | Calendrier Free Tier dédié (`1` jour · `4` chats vierges : `2×Neon`, `2×Helium`) préservant intact `./PLANNING_PROMPTS_FREETIER.md` (`Tranche 4.2`) |

#### Fichiers applicatifs audités en lecture seule (périmètre cible du chantier)
- `src/briques/recurrences/index.ts` (**`25 258` o** — scission préventive obligatoire vers `recurrenceAnchorUi.ts` planifiée en Prompt 2), `src/briques/recurrences/recurrenceHelpers.ts` (`15 618` o) ;
- `src/renderer/rendererWorkspaceCycleHelpers.ts` (**`22 088` o** — seuil préventif `22 Ko` atteint), `src/renderer/listRecurrenceProjection.ts` (`11 320` o), `src/renderer/listCompletionHelpers.ts` (`14 672` o), `src/renderer/carnetEditorAndNotice.ts` (`17 939` o) ;
- `src/compute/recurrenceEngine.ts` (`14 842` o), `src/compute/recurrenceMath.ts` (`10 588` o), `src/contracts/workerQueries.ts` (`16 545` o), `src/i18n/recurrenceSummary.ts` (`16 668` o), `src/ui-kit/elementEditorSections.ts` (`11 551` o), `src/ui-kit/headerOptionM1.ts` (`19 514` o), `src/views/list/listViewWbsHelpers.ts` (`10 913` o).

### G.3 Causes racines exactes identifiées & solution finale proposée (`Neon`)

| # | Défaut vérifié (code et/ou Chromium) | Effet concret pour l'utilisateur | Solution retenue (Prompts 1–3) |
| :--- | :--- | :--- | :--- |
| 1 | **Fenêtre figée `[1er du mois courant → aujourd'hui + 12 mois]`** (`listRecurrenceProjection.ts:109-130, 254`) | **Toute récurrence annuelle future** (même datée demain) a sa 1ʳᵉ occurrence virtuelle après `today + 12 mois` ➔ **`0` occurrence** ; toute occurrence antérieure au 1er du mois courant est coupée (passé invisible) | Point de départ par série = **`anchorIso`** (passé + à venir, sauf `dateRange` explicite) ; borne de fin = fin de règle si définie, sinon `max(today + 12 mois, >= 3 occurrences futures)` ; garde-fou `400` préservant le futur |
| 2 | **Perte silencieuse de `startLocal`/`endLocal` + récurrence sans date autorisée** (`carnetEditorAndNotice.ts:118,171-180`, `recurrenceHelpers.ts:217-278`) | `createEmptyEditorDraft` force `timeMode: 'none'` (ignore `defaultTimeMode`) ; enregistrer `startLocal` avant d'activer la récurrence l'efface à `null` ; la brique autorise une récurrence sans date ➔ icône affichée mais **`0` occurrence** | Initialiser `timeMode` depuis `space.payload.defaultTimeMode` ; auto-promouvoir `timeMode` dès que `startLocal \|\| endLocal` est saisi (même sans récurrence) ; bloquer avec erreur claire une récurrence sans date de base |
| 3 | **Divergence de date d'ancrage entre couches** (`recurrenceSummary.ts:205` / `recurrenceHelpers.ts:158` = `'due'` vs `recurrenceEngine.ts:64` / `listRecurrenceProjection.ts:243` = `'start'` ; `listCompletionHelpers.ts:258` codé en dur sur `startLocal ?? dueLocal`) | UI, moteur et complétion ne projettent pas la même date si `anchor` est absent ou si l'élément a plusieurs dates | Fonction pure partagée `resolveRecurrenceAnchorIso(record, anchor?)` + `RecurrenceAnchorKey = 'due' \| 'start' \| 'end' \| \`custom:${string}\`` + liste déroulante dynamique des champs date de l'élément/Carnet |
| 4 | **Jour du mois / jour de semaine figés à l'ouverture** (`recurrenceHelpers.ts:113-131` — reproduit en live Chromium) | Saisir `dueLocal = 2026-12-31` après ouverture de la modale laisse `byMonthDay = 1` (`"Chaque mois, le 1er"`) et `byWeekdays = [1]` (lundi) | Resynchronisation live automatique de `byMonthDay` et `byWeekdays` sur la date de base saisie/choisie tant que non modifiés manuellement |
| 5 | **Angles morts Vue Liste & barre d'outils** (`rendererWorkspaceCycleHelpers.ts:294`, `listViewWbsHelpers.ts:79-128`, `headerOptionM1.ts:293-307`) | Séries au-delà du rang SQL `50` ignorées ; sous-éléments récurrents sous parent WBS replié comptés mais masqués ; état `pressed` absent du bouton `show_recurrences` dans le menu mobile `…` ; clic direct `[data-action-id="show_recurrences"]` non testé | Limite `Math.max(pageLimit, 500)` avec projection active ; cohérence compteur/affichage WBS replié ; transmission `pressed` dans `addPopoverBtn` (`…`) ; tests de couture sur clic direct `[data-action-id="show_recurrences"]` |

### G.4 Anomalies d'outillage & gouvernance rencontrées et prévenues (Lot G)

| # | Constat | Cause racine | Mesure appliquée |
| :--- | :--- | :--- | :--- |
| 1 | Risque d'écraser les `8` prompts non exécutés de la `Tranche 4.2` dans `PROMPTS_ACTIFS.md` (`40 Ko`) | La génération d'un correctif parallèle aurait remplacé le fichier unique `PROMPTS_ACTIFS.md` | Écriture dans des fichiers dédiés `CORRECTIF_RECURRENCES-PROMPTS_ACTIFS.md` et `CORRECTIF_RECURRENCES-PLANNING_PROMPTS_FREETIER.md` |
| 2 | Exigence de tiret `-` dans `architectureGuard.test.ts:748-749` (`-PROMPTS_ACTIFS.md` / `-PLANNING_PROMPTS_FREETIER.md`) vs joker large `*PROMPTS_ACTIFS.md` dans `METHODOLOGIE_EVOLUTION.md §1.3` | Un préfixe suivi d'un underscore (`_PROMPTS_ACTIFS.md`) aurait échoué le garde-fou `## Table des matières` | Vérification préalable par `grep` et utilisation du tiret conforme (`CORRECTIF_RECURRENCES-PROMPTS_ACTIFS.md`) |
| 3 | Échec d'exécution des tests via `node --experimental-strip-types` sur `domTestHarness.ts` | Les parameter properties TypeScript exigent `tsx` via `scripts/runTestsSafe.mjs` | Exécution systématique via `scripts/runTestsSafe.mjs` (conforme `MEMO_EXECUTION_COURTE.md`) |

### G.5 Vérifications exécutées (Lot G)

- **Tests ciblés existants (`listCountersDoneRecurrencesFlow.test.ts` + `recurrenceV2SummariesAndAnchor.test.ts`) :** ✅ `10/10` passés (référence pré-correctif).
- **Recette exploratoire live Chromium (`playwright-cli`, `close-all` avant/après, `0` erreur console) :** ✅ prouve que le bouton `[data-action-id="show_recurrences"]` fonctionne sur le cas nominal (mensuel dans les 12 mois : `aria-pressed="true"`, 13 lignes) ET reproduit en direct le défaut `byMonthDay = 1` sur `dueLocal = "2026-12-31"`.
- **`npm run test:guard` après création des 2 fichiers de prompts/planning dédiés :** ✅ `15/15` passés (`architectureGuard.test.ts` `11/11`, `architectureGuardDist.test.ts` `4/4`).

### G.6 Points de vigilance & écarts résiduels (Lot G)

1. **Chantier cadré mais non encore implémenté dans `src/` :** les 4 prompts de `CORRECTIF_RECURRENCES-PROMPTS_ACTIFS.md` devront être exécutés dans des chats vierges avant que les correctifs ne soient en production (à ne pas confondre avec du code déjà livré lors de la capitalisation).
2. **Rustine antérieure incomplète repérée (`carnetEditorAndNotice.ts:171-174`) :** une correction précédente avait promu `timeMode` uniquement si `hasRecurrence` était déjà actif, laissant subsister l'effacement silencieux de `startLocal`/`endLocal` en dehors de ce cas précis.
3. **Angle mort de couverture sur les déclencheurs UI réels :** `listCountersDoneRecurrencesFlow.test.ts` testait uniquement le toggle dans le panneau Filtres et jamais le clic direct sur `[data-action-id="show_recurrences"]` ni son rendu dans le menu débordement mobile `…`.
4. **Écart mineur doc vs garde-fou sur les fichiers prompts secondaires :** `METHODOLOGIE_EVOLUTION.md §1.3` indique `*PROMPTS_ACTIFS.md` alors que `architectureGuard.test.ts:748-749` n'exempte que `*-PROMPTS_ACTIFS.md` (avec tiret).

### G.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot G)

*(Compléments sans doublon aux sections §7, §B.7, §C.6, §D.4, §E.7 et §F.7.)*

#### A. Détecteurs mécaniques prioritaires
1. **Alignement `architectureGuard.test.ts` sur `*PROMPTS_ACTIFS.md` / `*PLANNING_PROMPTS_FREETIER.md` (ou précision explicite du tiret dans la doc)** afin d'éliminer l'ambiguïté entre `-` et `_` pour les fichiers de prompts parallèles.
2. **Vérification mécanique / test de couture sur tout bouton d'en-tête à état (`pressed`) :** imposer que son clic direct (`[data-action-id="..."]`) et son état dans le menu débordement mobile `…` (`addPopoverBtn`) soient tous deux couverts en test.
3. **Contrôle des formulaires à `timeMode` / champs conditionnels :** empêcher toute logique de sauvegarde qui efface silencieusement un champ visible et saisissable lorsque le mode par défaut du Carnet (`defaultTimeMode`) n'est pas initialisé.

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Fonction pure unique pour toute résolution de champ d'ancrage (`REGLES_CONCEPTION_DEV.md`) :** toute règle déterminant un champ de référence avec repli par défaut (ex. date de base d'une récurrence parmi des dates natives ou personnalisées) doit résider dans une unique fonction pure partagée entre UI, résumé, moteur, projection et complétion — jamais dupliquée avec des valeurs par défaut divergentes.
2. **Projection temporelle ancrée sur la donnée et adaptative aux longues fréquences (`REGLES_CONCEPTION_DEV.md`) :** sans filtre de plage explicite, une projection périodique doit démarrer à la date de base de l'élément (incluant passé et à venir), couvrir les fréquences longues ou dates futures (au moins `N` occurrences futures) et préserver les occurrences récentes/à venir si le plafond anti-saturation est atteint.
3. **Non-destruction silencieuse des champs saisis en formulaire (`REGLES_UI_UX.md` / `REGLES_CONCEPTION_DEV.md`) :** un formulaire ne doit jamais laisser un champ visible et saisissable pour le réinitialiser silencieusement à `null` à l'enregistrement ; soit le champ est masqué/désactivé selon le mode actif, soit sa saisie promeut automatiquement le mode compatible (en respectant les défauts du modèle de Carnet).
4. **Découverte dynamique des champs compatibles dans les briques transversales (`REGLES_CONCEPTION_DEV.md`) :** toute brique opérant sur un type de champ générique (ex. dates pour les récurrences) doit lister dynamiquement les champs compatibles de l'élément et du Carnet (natifs + personnalisés) avec présélection intelligente, sans figer ses choix sur un seul modèle de Carnet.
5. **Protection d'un `PROMPTS_ACTIFS.md` contenant une tranche non exécutée (`METHODOLOGIE_EVOLUTION.md §2.8`) :** avant d'écraser `/regles-evolutions/PROMPTS_ACTIFS.md`, vérifier s'il contient des prompts non encore cochés ; pour un chantier parallèle, créer une paire dédiée `<PREFIXE>-PROMPTS_ACTIFS.md` / `<PREFIXE>-PLANNING_PROMPTS_FREETIER.md`.

---

## Lot H — Correctifs Multi-postes (Carnet bloqué en lecture seule sur un autre ordinateur), Connexions Locales / Android (SAF) inactives & Mise à jour validée des règles et de la documentation

> **Date :** `30/12/2026`  
> **Modèle source :** **`Neon`** (cadrage par plans validés, implémentation des 2 correctifs, création de la suite de tests dédiée, recette Chromium en 2 passes avec retouche UX, puis mise à jour validée des règles et de la documentation).  
> **Version applicative :** `v2.0.0.0` (inchangée, aucune incrémentation de `APP_VERSION`).

### H.1 Contexte, demandes chronologiques & décisions utilisateur validées

1. **Demande 1 (avec porte d'arrêt *« Attends mon accord avant de continuer »* ➔ validée par `Proceed`) :**
   - **Problème 1 — Carnet bloqué en lecture seule sur un autre ordinateur :** un Carnet créé sur un ordinateur A s'ouvrait en lecture seule sur un ordinateur B alors que la connexion se faisait avec le même compte Google, le même nom d'utilisateur et la même adresse e-mail.
   - **Problème 2 — Connexions locales et Android (SAF) inactives :** cliquer sur le bouton de connexion locale ou sur celui du stockage Android (SAF) ne déclenchait rien (ni ouverture du sélecteur de dossier système, ni message explicatif).
2. **Demande 2 (avec porte d'arrêt *« Attends mon accord avant de continuer »* ➔ validée par `Proceed`) :**
   - Mettre à jour les règles canoniques et l'ensemble de la documentation du projet (sans duplication ni modification de `APP_VERSION`) en fonction de toutes les corrections réalisées.

### H.2 Inventaire complet des fichiers créés et modifiés (Lot H — mesures sur disque au `30/12/2026`)

#### Fichier créé (1)
| Fichier | Lignes | Octets | Rôle |
| :--- | ---: | ---: | :--- |
| `src/__tests__/multiDeviceAndSafConnections.test.ts` | 609 | 22 967 | Suite dédiée (`4` tests bout-en-bout) : réconciliation multi-postes (`UserContext` + compte Google + Modale 1 + isolation stricte tiers/`shared`), appel synchrone `showDirectoryPicker` avant import paresseux, préservation `android_saf`, annulation silencieuse, classification d'erreurs & `suppressToast` Modale 1 vs `First-Run` |

#### Fichiers applicatifs et configuration modifiés (15)
| Fichier | Lignes | Octets | Nature de la modification |
| :--- | ---: | ---: | :--- |
| `src/kernel/userContext.ts` | 317 | 16 263 | Ajout de `normalizeIdentityEmail`, `ACL_LEVEL_RANK`, `isSingleIdentityWorkspace`, `isEquivalentOwner`, `resolveAclAccess` : équivalence propriétaire/ACL par e-mail normalisé non vide entre profils `UUIDv7` distincts, tolérance stricte `ownerUserId` orphelin **uniquement** sur Carnet `private` sans ACL en espace mono-identité `admin`, isolation multi-utilisateurs et `shared` lecture seule préservée |
| `src/renderer/rendererPreferences.ts` | 358 | 13 935 | Extension de `hydrateShellPreferences` (`googleAccountEmail`, `googleAccountDisplayName`), remplacement complet des profils via `setUsers(hydratedProfiles, uid)` (suppression du solo admin éphémère de boot), réconciliation par `activeEmail \|\| googleEmail` (et nom affiché non par défaut sans conflit), enrichissement mémoire d'un profil local d'e-mail vide |
| `src/renderer/shellModalsBridge.ts` | 425 | 20 987 | Ajout du callback `onAfterProfileSaved` appelé dans `openGlobalModal` `onSave` pour réconcilier immédiatement après enregistrement d'un e-mail en Modale 1 |
| `src/renderer/rendererChromeMount.ts` | 606 | 21 204 | Câblage de `onAfterProfileSaved: p.onAfterSyncReload` vers le cycle de réconciliation/rechargement |
| `src/renderer/universalRenderer.ts` | 511 | 18 469 | Transmission de `googleAccountEmail` (`accountLabel`) et `googleAccountDisplayName` à `hydrateShellPreferences` ; ré-hydratation après `syncBridge.hydrate()` dans `mount()` et ordre `syncBridge.hydrate()` avant `hydrateInitialPreferences(true)` dans `onAfterRestore` |
| `src/renderer/shellSyncAndProfileBridge.ts` | 611 | **22 992** | Exposition de `accountDisplayName` sur `HeaderAuthAndSyncSnapshot` ; appel synchrone à `pickLocalDirectoryNow()` en 1ʳᵉ ligne de `chooseLocalFolder` avant tout `await` ; `try/catch` borné au sélecteur + `setRootHandle` ; conservation `targetKind` (`android_saf` vs `local_folder`) ; `suppressToast: true` en Modale 1 vs toast dédupliqué en `First-Run` ; réconciliation immédiate après `connectGoogleDrive()` et synchro manuelle |
| `src/renderer/shellDeltaSyncRunner.ts` | 463 | 17 712 | Ajout de `pickLocalDirectoryNow`, `accountDisplayName`, `isWindowInIframe`, `classifyLocalFolderError` (`aborted`, `iframe_blocked`, `unsupported`, `permission_denied`, `generic`, `dedupeKey: 'sync-saf-picker-error'`) et signature `chooseLocalFolder(preferredKind?, options?)` |
| `src/renderer/shellSyncTransportsFactory.ts` | 448 | 17 708 | Ajout de `pickLocalDirectoryNow` synchrone (appel `window.showDirectoryPicker` dans le tick du clic avec repli `{ mode: 'readwrite' }` et code `SAF_UNSUPPORTED_BROWSER`) ; gardes `typeof win?.addEventListener === 'function'` sur les adaptateurs OAuth/Power |
| `src/renderer/shellBackupHelpers.ts` | 489 | 19 650 | Dans `openFirstRunChoiceModal`, invocation synchrone de `fn()` **avant** `modal.close('programmatic')` pour préserver l'activation utilisateur + `.catch(() => undefined)` anti-rejet non géré |
| `src/data-engine/safLocalTransport.ts` | 528 | 20 386 | Propriétés `kind` et `transportId` converties en getters + méthode `setKind('local_folder' \| 'android_saf')` ; remplacement de l'appel parasite `prepareFsaUserGestureIfActive` (`requestPermission`) avant `showDirectoryPicker` par `this.gestureState.manualGestureUntilMs = now + 15_000` |
| `src/ui-kit/modalGlobalSyncSection.ts` | 291 | 10 858 | Transmission de `preferredTransport` (`android_saf` vs `local_folder`) à `onChooseLocalFolder` ; ajout du retour inline `<p class="cami-sync-feedback" role="alert" data-sync-action-feedback="true">` directement sous `.cami-sync-actions` |
| `src/ui-kit/modalsGlobalAndDevice.ts` | 464 | 17 436 | Nettoyage de `saveErrorEl` lors du déclenchement d'une action sync pour éviter tout doublon avec `.cami-sync-feedback` |
| `src/theme/base.css` | 4 708 | 127 885 | Ajout des styles `.cami-sync-feedback` utilisant exclusivement les jetons `var(--cami-*)` existants |
| `src/i18n/fr.json` | 1 104 | 73 174 | Ajout de `10` clés FR pédagogiques (`sync.saf_unsupported_title`, `sync.saf_android_unsupported_title`, `sync.saf_unsupported_why/how`, `sync.saf_iframe_blocked_title/why/how`, `sync.saf_permission_denied_title/why/how`) |
| `package.json` | 39 | 6 634 | Raccordement de `src/__tests__/multiDeviceAndSafConnections.test.ts` dans les scripts `"test"` et `"test:ui"` (`58` suites) |

#### Fichiers de règles et documentation mis à jour après accord explicite (9)
| Fichier | Lignes | Octets | Nature de la modification |
| :--- | ---: | ---: | :--- |
| `regles-evolutions/REGLES_CONCEPTION_DEV.md` | 154 | 44 279 | `§4.1` (réconciliation d'identité multi-postes Fail-Closed) et `§5.1` point 3 (invocation synchrone `showDirectoryPicker` dans le tick du clic, conservation `android_saf`, classification des échecs) |
| `regles-evolutions/REGLES_UI_UX.md` | 214 | 36 056 | `§3.4` (règle de non-superposition entre retour pédagogique inline `.cami-sync-feedback` en modale ouverte et toast flottant en `First-Run`) |
| `regles-evolutions/ARCHITECTURE_TECHNIQUE.md` | 696 | 171 294 | `§3.1` (sélection synchrone SAF/local et classification) et `§10` point 8 (réconciliation multi-postes `UserContext`) |
| `public/docs/mode-d-emploi.html` | 406 | 15 984 | Enrichissement section `4` (`< 30 Ko`, `4` thèmes WCAG AA, `0` CDN, `0` style inline) : édition complète multi-ordinateurs et compatibilité navigateur dossier local / Android SAF |
| `ARCHITECTURE_MAP.md` | 65 | 14 917 | Compteurs `58/58` suites · `446/446` tests, mention `multiDeviceAndSafConnections` et `userContext.ts` multi-postes (`<= 16 Ko`) |
| `regles-evolutions/ETAT_REPRISE.md` | 7 | 1 851 | Clôture chantier multi-postes / SAF + documentation, métriques `58/58` · `446/446` · `490.12 kB` (`< 35` l. & `<= 3 Ko`) |
| `regles-evolutions/COCKPIT_PROJET.md` | 94 | 15 366 | Ajout puce synthétique dans `§1 Bloc Exécutif` (`< 90` l.) |
| `regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md` | 197 | 47 306 | Ajout de la sous-section `### 5.7` documentant causes, corrections, tests et recette |
| `regles-evolutions/RECETTE_UTILISATEUR.md` | 598 | 31 202 | Enrichissement `T8.3` (vérification écriture complète sur PC B) et `T8.7` (déclenchement immédiat, conservation `Android SAF`, retour inline sans toast superposé) |

### H.3 Détail des corrections, modifications et ajouts

1. **Accès en écriture multi-postes sans régression de sécurité (`UserContext` + chaîne d'hydratation/synchro) :**
   - Chaque ordinateur générant son propre profil local `UUIDv7` au premier lancement, un Carnet créé sur PC A portait `ownerUserId = uuidA` tandis que PC B ouvrait avec `activeUserId = uuidB` — déclenchant une lecture seule stricte même avec le même compte Google / e-mail.
   - `UserContext` résout désormais l'équivalence propriétaire et ACL entre profils `UUIDv7` partageant la même adresse e-mail normalisée non vide (`trim().toLowerCase()`), élimine le profil solo éphémère de boot dès réception des profils persistés (`setUsers`), enrichit un profil local sans e-mail à partir de la session Google Drive (`accountLabel` / `accountDisplayName`) et relance immédiatement la réconciliation après connexion Google Drive, synchro manuelle, restauration ou sauvegarde du profil en Modale 1.
   - Garde-fou Fail-Closed strict : un `ownerUserId` orphelin n'est accepté en écriture **que** sur un Carnet `visibility: 'private'` sans ACL explicite dans un espace mono-identité `admin`, préservant intégralement l'isolation multi-utilisateurs et tout Carnet `visibility: 'shared'` en lecture seule.
2. **Connexions locales & Android (SAF) actives et explicites :**
   - `window.showDirectoryPicker(...)` est invoqué **synchronement dans le premier tick du clic** via `pickLocalDirectoryNow()` — avant tout `await import()`, lecture IndexedDB, fermeture asynchrone de la modale `First-Run` ou appel préalable `requestPermission()` sur un ancien handle.
   - Le transport sélectionné (`'android_saf'` vs `'local_folder'`) est strictement préservé (`SafLocalSyncTransport.setKind`).
   - Chaque motif d'indisponibilité ou d'échec est classifié proprement (`AbortError` silencieux, blocage iframe, navigateur sans API File System Access — Firefox, Safari, Chrome Android —, permission refusée) avec messages pédagogiques français dédiés.
   - **Non-superposition UI :** en Modale 1 (qui reste ouverte), le retour s'affiche exclusivement en ligne dans `.cami-sync-feedback` (`role="alert"`) sous les boutons d'action (`suppressToast: true`), tandis que `First-Run` (qui ferme sa modale) conserve le toast dédupliqué `NotificationStack` (`dedupeKey: 'sync-saf-picker-error'`).
3. **Capitalisation immédiate dans les règles & la documentation (validée par l'utilisateur) :**
   - Répercussion sans duplication dans les seules sources canoniques (`REGLES_CONCEPTION_DEV.md`, `REGLES_UI_UX.md`), puis synchronisation de `ARCHITECTURE_TECHNIQUE.md`, `public/docs/mode-d-emploi.html`, des 4 documents de suivi vivant et de `RECETTE_UTILISATEUR.md`.

### H.4 Anomalies rencontrées, causes racines et correctifs appliqués (Lot H)

| # | Symptôme / Erreur | Cause racine exacte | Correctif appliqué |
| :--- | :--- | :--- | :--- |
| 1 | Régression dans `carnet1CoreFlow.test.ts:773` et `listCountersDoneRecurrencesFlow.test.ts:579` (Carnet partagé lecture seule déverrouillé à tort) | Ces tests créaient `{ visibility: 'shared', ownerUserId: 'other-owner-uuid', acl: { [ownerId]: 'read' } }` sans ajouter `'other-owner-uuid'` à `UserContext` ; la 1ʳᵉ version de la règle `ownerUserId` orphelin déverrouillait sans vérifier `visibility === 'private'` et `acl` vide | Restriction stricte de la tolérance orphelin dans `UserContext.isEquivalentOwner` à `rule.visibility === 'private' && Object.keys(rule.acl).length === 0 && isSingleIdentityWorkspace() && targetUser.role === 'admin'` ➔ `6/6` et `10/10` verts |
| 2 | Échec `architectureGuardDist.test.ts` (suite de test orpheline) | Nouveau fichier `multiDeviceAndSafConnections.test.ts` pas encore inscrit dans `"test"` de `package.json` (détecté immédiatement par le nouveau garde-fou du Lot G/Prompt 7 !) | Ajout dans `"test"` et `"test:ui"` de `package.json` (`58` suites) |
| 3 | `4` erreurs TS détectées par `lint_applet` | Champ `lastManualGestureAtMs` inexistant sur `SafGestureSessionState` (vrai champ : `manualGestureUntilMs`) + typage mock `'task'` ➔ `'element'` et retour `Promise<DeltaSyncStatus>` dans le nouveau test | Alignement strict sur les contrats réels ➔ `0` erreur `tsc` |
| 4 | Exception runtime sur mock `win` minimal sans `addEventListener` | `createBrowserPowerHostAdapter` / `createBrowserOAuthHostAdapter` appelaient `win.addEventListener` sans garde, et le `try/catch` du picker englobait trop largement l'initialisation post-sélection | Ajout de gardes `typeof win?.addEventListener === 'function'` et bornage strict du `try/catch` autour du sélecteur + `setRootHandle` |
| 5 | **Défaut visuel détecté en recette Chromium Round 1 (`.playwright-cli/r1-modal1-saf-fb.png`) :** toast flottant persistant superposé sur le bord gauche de Modale 1 et dupliquant `.cami-sync-feedback` | `chooseLocalFolder` poussait un toast flottant `NotificationStack` tout en relançant l'erreur affichée en ligne dans Modale 1 | Ajout de l'option `{ suppressToast?: boolean }` passée à `true` depuis `getGlobalSyncConnectionOptions` (Modale 1), toast conservé uniquement pour `First-Run`, et unification `dedupeKey: 'sync-saf-picker-error'` ➔ vérifié en Round 2 (`toastCount: 0`) |
| 6 | **Récurrence (5ᵉ occurrence inter-lots) :** `compile_applet` régénère un `dist/assets/index-*.js` non minifié (`~789 kB > 500 kB`) faisant échouer `architectureGuardDist.test.ts` s'il n'est pas précédé de `npm run build` | Divergence de mode de compilation entre `compile_applet` et `vite build` | Séquencement systématique `npm run build` (`490.12 kB`) ➔ `npm run test:guard` (`15/15`) |

### H.5 Vérifications exécutées et métriques observées (Lot H)

- **`npm run lint` (`lint_applet`) :** ✅ `tsc --noEmit && tsc -p tsconfig.worker.json --noEmit` — `0` erreur.
- **`compile_applet` :** ✅ compilation réussie.
- **`npm run check-version` :** ✅ `v2.0.0.0` cohérente sur l'ensemble des fichiers (y compris `public/docs/mode-d-emploi.html`).
- **`npm run build` (`vite build`) :** ✅ `1.40 s` — `dist/assets/index-Cy1coKf4.js` = **`490.12 kB`** (`gzip: 144.70 kB`, `< 500 kB`).
- **`npm run test:guard` (sur `dist/` après édition code + règles + docs) :** ✅ **`2/2` fichiers · `15/15` tests passés** (plafonds Ko/lignes, liens Markdown relatifs, synchronisation Tables des matières, `public/docs/mode-d-emploi.html` 4 thèmes/`@media print`/`< 30 Ko`, `dist/` `< 500 kB`, `0` suite orpheline).
- **Suite complète `npm test` :** ✅ **`58/58` fichiers · `446/446` tests passés, `0` échec (`86 105 ms`)** (incluant `multiDeviceAndSafConnections.test.ts` `4/4`).
- **Recette navigateur réel Chromium (`playwright-cli`, `1440×900`, `trap close EXIT`) :**
  - *Round 1* (`.playwright-cli/r1-firstrun-saf.png`, `r1-modal1-saf-fb.png`, `r1-modal1-saf-connected.png`) : `0` erreur console, détection du défaut visuel de chevauchement toast/Modale 1.
  - *Round 2 après correctif* (`.playwright-cli/r2-modal1-saf-clean-final.png`) : Modale 1 ➔ `Support DeltaSync = Android SAF` ➔ clic `Choisir dossier local / SAF` sans `showDirectoryPicker` ➔ retour inline `.cami-sync-feedback` net et lisible, **`toastCount: 0`** (zéro toast superposé), **`0` erreur / `0` warning console**.

### H.6 Points de vigilance & écarts résiduels relevés (Lot H)

1. **Veille préventive taille `> 22 Ko` :** `src/renderer/shellSyncAndProfileBridge.ts` atteint **`22 992` octets** (au-dessus du seuil préventif `22 Ko`, sous le plafond dur `26 624` o ; marge `3 632` o). Toute prochaine évolution devra le scinder préventivement.
2. **Marge du chunk boot `dist/assets/index-*.js` :** désormais à **`490.12 kB / 500 kB`** (marge restante **`~9.9 kB`**) — vigilance prioritaire avant l'ouverture de la Tranche `4.2` (détecter tout import statique évitable dans le chemin de boot).
3. **Tests sur matériel physique & vrai compte OAuth :** le comportement réel sur smartphone Android (Chrome Android SAF vs emballage natif Capacitor) et la synchro multi-PC sur vrai compte Google Drive en production restent couverts respectivement par les points ouverts **`AG-05`** et **`AG-04`** dans `HISTORIQUE_ETAPES_AUDITS.md §7`.
4. **Règles déjà partiellement actualisées dans ce lot :** contrairement aux lots A–G, les règles spécifiques à ces deux correctifs ont déjà été ajoutées dans `REGLES_CONCEPTION_DEV.md §4.1 & §5.1` et `REGLES_UI_UX.md §3.4` après accord utilisateur ; lors de l'Étape 6 globale, `Neon` devra donc se concentrer sur les **causes profondes systémiques transversales**, les **détecteurs mécaniques manquants** et la **déduplication/consolidation** éventuelle sans empiler de texte redondant.

### H.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot H)

*(Compléments sans doublon aux sections §7, §B.7, §C.6, §D.4, §E.7, §F.7 et §G.7.)*

#### A. Détecteurs mécaniques prioritaires (avec auto-tests synthétiques dans `architectureGuard*.test.ts`)
1. **Détecteur d'activation utilisateur brisée avant API système à geste obligatoire (`showDirectoryPicker`, `showSaveFilePicker`, `showOpenFilePicker`, `navigator.contacts.select`) :** signaler ou interdire dans les contrôleurs UI/renderer tout `await` (notamment `await import(...)` ou accès IndexedDB/OPFS) exécuté dans le même gestionnaire de clic **avant** l'appel à une API navigateur soumise à `userActivation` transitoire.
2. **Alerte préventive sur le budget bundle boot `dist/assets/index-*.js` (seuil jaune à `475–485 kB` avant le plafond dur `500 kB`) :** `490.12 kB` ne laisse plus que `~10 kB` de marge avant échec dur en Tranche `4.2` ; une alerte précoce éviterait de découvrir le dépassement en fin de tranche.
3. **Renforcement du garde-fou `architectureGuardDist.test.ts` sur la provenance du `dist/` (5ᵉ occurrence inter-lots A, B, E, F, H) :** détecter explicitement un bundle `dist/assets/index-*.js` manifestement non minifié (ex. présence de commentaires/formatage dev issu de `compile_applet`) pour émettre un message diagnostique immédiat (*« relancer `npm run build` avant `test:guard` »*) au lieu d'un faux positif de taille.

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max — à consolider sans doublon avec les ajouts déjà faits en Lot H)
1. **Invariante « Zéro `await` avant geste navigateur » (`REGLES_CONCEPTION_DEV.md` — généralisation au-delà du seul SAF) :** toute API navigateur exigeant une activation utilisateur transitoire (sélecteur de fichiers/dossiers, presse-papiers, contacts, plein écran, partage natif) doit être invoquée synchronement dans le tout premier tick du gestionnaire de clic — avant tout `await import()`, lecture de stockage, demande de permission antérieure ou fermeture asynchrone de modale.
2. **Règle de test négatif symétrique sur tout assouplissement d'autorisation (`METHODOLOGIE_EVOLUTION.md §2.8` / `REGLES_CONCEPTION_DEV.md §6`) :** chaque fois qu'une règle d'accès ou de réconciliation d'identité est élargie (multi-postes, OAuth, propriété), une double assertion de sécurité est obligatoire : (a) déblocage effectif du propriétaire légitime **et** (b) maintien strict du refus sur un Carnet `shared` en lecture seule et sur un tiers d'e-mail différent.
3. **Canal unique de retour d'erreur par contexte de surface (`REGLES_UI_UX.md` — déjà amorcé en `§3.4`, à vérifier pour homogénéité) :** lorsqu'une action échoue dans une modale qui demeure ouverte, le message d'erreur pédagogique s'affiche en un seul endroit intégré à la modale (zéro toast flottant superposé en doublon) ; un toast flottant dédupliqué n'est émis que si le déclencheur a fermé sa modale ou opère hors modale.
4. **Détection précoce par capture visuelle systématique des cas d'erreur UI (`GABARITS_AUDITS.md` / `MEMO_EXECUTION_COURTE.md`) :** les recettes visuelles Chromium ne doivent pas vérifier uniquement le chemin nominal réussi, mais aussi **au moins un état d'erreur déclenché depuis une modale ouverte** afin de détecter immédiatement les chevauchements (toasts, badges, scroll de modale) invisibles aux tests unitaires DOM.

---

## Lot I — Diagnostic causes racines (#3 mode « sans récurrence », #4 case « Terminé », #5 occurrences inactives) & rédaction de `PROMPTS_ACTIFS.md`

> **Date :** `30/12/2026`  
> **Modèles sources :** **`Neon`** (diagnostic en lecture seule des 3 problèmes & proposition des prompts copiables) puis **`Helium`** (vérifications finales ciblées en lecture seule & inscription validée dans `/regles-evolutions/PROMPTS_ACTIFS.md`).  
> **Statut d'exécution :** **diagnostic et prompts rédigés uniquement — `0` fichier de code, `0` test et `0` fichier de règles modifiés** (exécution prévue dans des chats vierges séparés).  
> **Version applicative :** `v2.0.0.0` (inchangée, aucune incrémentation de `APP_VERSION`).

### I.1 Contexte, demandes chronologiques & décisions utilisateur validées

1. **Demande 1 (lecture seule + porte d'arrêt *« Attends mon accord avant de continuer »*) :** proposer en bloc copiable les prompts nécessaires (avec recommandation de modèle IA) pour corriger 3 anomalies dans de nouveaux chats vierges :
   - **#3 — Absence de mode « sans récurrence » par défaut** : un élément doit par défaut être ponctuel (sans récurrence), mais ce comportement par défaut — et même l'option — semblent absents.
   - **#4 — Case « Terminé » sans effet** : cliquer sur la case à cocher « Terminé » ne coche ni ne décoche l'élément, ne modifie pas son affichage et ne change pas son statut.
   - **#5 — Occurrences virtuelles sur les éléments inactifs** : vérifier qu'aucun élément terminé, supprimé ou archivé ne continue d'afficher des occurrences virtuelles.
2. **Demande 2 (`« Oui, inscrivez dans les prompts actifs. »`) :** inscription des 3 prompts validés (`Prompt 1` & `Prompt 2` `[Helium]` + `Prompt 3 (N+1)` `[Neon]`) dans `/regles-evolutions/PROMPTS_ACTIFS.md`.

### I.2 Inventaire des fichiers modifiés et inspectés (Lot I — mesures sur disque au `30/12/2026`)

#### Fichier modifié (1)
| Fichier | Lignes | Octets | Nature de la modification |
| :--- | ---: | ---: | :--- |
| `regles-evolutions/PROMPTS_ACTIFS.md` | 146 | 17 044 | Réécriture pour la série #3/#4/#5 : `Prompt 1` (`[Helium]` mode « sans récurrence » par défaut + exclusion moteur inactifs), `Prompt 2` (`[Helium]` case « Terminé » fiable + projection occurrences inactives/occIdx 0 + recette Chromium) et `Prompt 3 (N+1)` (`[Neon]` audit de clôture court) |

#### Principaux fichiers inspectés en lecture seule (0 modification)
| Fichier | Lignes | Octets | Rôle dans le diagnostic |
| :--- | ---: | ---: | :--- |
| `src/briques/recurrences/index.ts` | 486 | 19 257 | `syncDraftLive()` sans garde `if (!draftEnabled)`, `subscribeDatesChange`, `detecterUsageDansDonnees` |
| `src/briques/recurrences/recurrenceAnchorUi.ts` | 412 | 16 729 | `freqSel` sans option `'none'` |
| `src/briques/recurrences/recurrenceHelpers.ts` | 466 | 17 423 | `defaultRule()` initialisé à `frequency: 'weekly'` avec `draftEnabled = false` |
| `src/compute/recurrenceEngine.ts` | 520 | 18 527 | `isSeriesEligible` (l. 77–88) n'excluant pas `termine` ni `archivable` |
| `src/renderer/listRecurrenceProjection.ts` | 423 | 16 162 | Maître poussé inconditionnellement même si `allMaterialized` contient `occIdx: 0` ; absence de filtre d'inactivité |
| `src/renderer/listCompletionHelpers.ts` | 435 | 15 066 | Branche `record.complete_recurrence` (l. 258–275) déclenchée sur tout maître daté devenu récurrent |
| `src/renderer/carnetEditorAndNotice.ts` | 566 | 20 881 | Relais `onFacetChange` (`delete nextFacets[key]` inopérant face à `mergeFacets` pass-through) |
| `src/kernel/commandBusHelpers.ts` | 340 | 16 746 | `mergeFacets` (l. 152–160) ignorant les clés absentes ou `null` |
| `src/views/list/listViewRowRenderer.ts` | 614 | **21 581** | Case `doneCheckbox` dans `<li draggable="true">` (proche du seuil préventif `22 Ko`) |
| `src/views/list/listViewWbsHelpers.ts` | 359 | 12 289 | `resolveRecordRecurrenceState` ignorant `enabled === false`, `resolveAccessibleHiddenRecurrencesCount` |
| `src/i18n/recurrenceSummary.ts` | 501 | 20 406 | Vérifié conforme : `readRecurrenceSummaryInput` (l. 279) et `formatRecurrenceHumanSummary` (l. 370) gèrent déjà `enabled === false` |
| `src/i18n/fr.json` | 1 105 | 73 174 | Clés existantes `summary_none` / `short_none` présentes, clé `freq_none` absente |
| `src/renderer/workspaceViewBuilder.ts` | 506 | 18 832 | Chargement `materializedOriginKeys` et passage à `projectListRecordsWithRecurrences` |
| `src/renderer/rendererWorkspaceCycleHelpers.ts` | 382 | 14 708 | Relais `onToggleDone` vers `handleToggleRecordDone` |

### I.3 Causes racines exactes identifiées (réaction en chaîne systémique)

1. **#3 — Activation silencieuse d'une récurrence hebdomadaire sur tout élément daté :**
   - `elementEditorSections.ts:288` monte immédiatement la brique `recurrences` à l'ouverture de l'éditeur (même accordéon replié).
   - `defaultRule()` (`recurrenceHelpers.ts:127–151`) initialise `frequency: 'weekly'` alors que `draftEnabled = false`.
   - Dès la saisie d'une date, `subscribeDatesChange` appelle `syncDatePartsFromAnchor()` puis `syncDraftLive()`, qui **ne teste jamais `if (!draftEnabled)`** et émet silencieusement `{ enabled: true, rule: { frequency: 'weekly', ... } }` à chaque élément daté !
   - De plus, `freqSel` ne propose aucune option `'none'` (« Aucune (élément ponctuel) »), les sous-champs restent visibles, et **désactiver une récurrence existante échoue si l'on supprime la clé** : `mergeFacets` (`commandBusHelpers.ts:152–160`) et `mergeFacetsPassThrough` (`recordsRepository.ts:83–100`) conservent les clés absentes ou ignorent `null` sur un objet existant — il faut persister explicitement `{ ...prev, enabled: false }`.
   - `resolveRecordRecurrenceState` (`listViewWbsHelpers.ts:304`) et `detecterUsageDansDonnees` (`briques/recurrences/index.ts:464`) ne vérifiaient pas `enabled === false` / `isRecurring === false` (contrairement à `readRecurrenceSummaryInput` et `hasRecurrenceRuleFacet`).
2. **#4 — Case « Terminé » sans effet (conséquence directe de #3 + défaut de projection `occIdx: 0`) :**
   - À cause de #3, tout élément daté déclenchait la branche récurrente (`listCompletionHelpers.ts:258–275`), appelant `record.complete_recurrence` pour `occIdx: 0` (`seriesId|anchorIso|0`).
   - `execRecurrenceStep` crée une **nouvelle fiche matérialisée** `statusCode: 'termine'` en laissant la **fiche maître intacte (`statusCode: 'active'`, même `anchorIso`)**.
   - `listRecurrenceProjection.ts:350–352` réinsère **inconditionnellement la fiche maître** même quand `allMaterialized` contient `${rec.id}|${anchorIso}|0`. Avec `hideCompletedByDefault: true` (défaut du Carnet #1), la copie terminée disparaît aussitôt : la case revient décochée, le statut reste `Activé`, et un 2ᵉ clic est un no-op idempotent ! Ce défaut touche aussi toute série *réellement* récurrente.
   - Risque annexe défensif : la case `doneCheckbox` est imbriquée dans un `<li draggable="true">` (`listViewRowRenderer.ts:239, 394–423`), sans blocage de `dragstart` sur `doneSlot`/`doneCheckbox`.
3. **#5 — Occurrences virtuelles générées/comptées pour les éléments inactifs :**
   - `isSeriesEligible` (`compute/recurrenceEngine.ts:77–88`) exclut `deletedAt`, `supprime`, `trashedAtMs` et `archivedAtMs`, mais **pas `statusCode === 'termine'` ni `statusCode === 'archivable'`**.
   - `listRecurrenceProjection.ts` (`hasCandidateSeries`, `hasAnyEligibleSeries`, boucle de projection) et `resolveAccessibleHiddenRecurrencesCount` (`listViewWbsHelpers.ts:190`) ne filtrent pas non plus les fiches inactives — ce qui fait apparaître des occurrences virtuelles héritant du statut `termine`/`archivable` et gonfle `hiddenRecurrencesCount` dès que `showCompleted` ou `showArchivable` est actif.

### I.4 Découpage des correctifs inscrits dans `PROMPTS_ACTIFS.md`

- **Prompt 1 (`[Helium]`)** : option `'none'` (`brique.recurrences.freq_none`), masquage des sous-champs en mode ponctuel, garde `if (!draftEnabled)` dans `syncDraftLive()`, helper `buildDisabledRecurrenceFacet` (`{ ...prev, enabled: false }`), correction `detecterUsageDansDonnees`, et exclusion `termine`/`archivable` dans `isSeriesEligible`.
- **Prompt 2 (`[Helium]`)** : prédicat `isSeriesActiveForProjection` appliqué en projection et dans `resolveAccessibleHiddenRecurrencesCount`, suppression du doublon maître quand `allMaterialized.has(masterOriginKey)` (avec promotion de `virtualSlots[0]` si `showRecurrences === false`), garde actif sur `handleToggleRecordDone`, filtrage `enabled === false` dans `resolveRecordRecurrenceState`, protection `draggable = false` / `dragstart` sur la case « Terminé », tests de couture réelle (`Flux 10` préservé) et recette Chromium `desktop` + `mobile`.
- **Prompt 3 / N+1 (`[Neon]`)** : audit court transversal de clôture après exécution des Prompts 1 et 2, batterie complète et mise à jour de `ETAT_REPRISE.md`.

### I.5 Vérifications effectuées (Lot I)

- Aucune modification de code ni d'exécution de tests/build requise (session de diagnostic et d'écriture de prompts uniquement).
- Contrôles en lecture seule exécutés : inspection ciblée (`view_file`, `grep`, `wc -lc`), vérification des scripts exacts dans `package.json` (`lint`, `test:guard`, `test`, `build`, `check-version`) et respect des tailles préventives (`listViewRowRenderer.ts` déjà `21 581` o signalé en vigilance dans le Prompt 2).

### I.6 Points de vigilance & écarts de processus relevés (Lot I)

1. **Écrasement de `/regles-evolutions/PROMPTS_ACTIFS.md` sans archivage préalable :** lors de l'inscription des Prompts 1–3 (#3/#4/#5), l'ancien contenu de `PROMPTS_ACTIFS.md` (tranche *Date principale du Carnet, Tri, Couleurs 1.A & Récurrences*, Prompts 1–7, dont le code était déjà présent dans le dépôt : `primaryDateMath.ts`, `carnetPrimaryDateField`, `normalizePrimaryDateField`) a été remplacé directement sans vérifier formellement si un `Prompt 7` d'audit ou une archive dédiée restait ouverte.
2. **Angle mort de simulation dans les tests UI existants :** `listCountersDoneRecurrencesFlow.test.ts` simulait la case « Terminé » par `cb.checked = true; dispatchEvent('change')` plutôt qu'un clic réel dans un `<li draggable="true">`, et ne testait pas l'interaction *création d'un élément daté via l'éditeur (brique repliée montée)* ➔ *clic « Terminé » en Vue Liste*.
3. **Asymétrie des lecteurs de facettes optionnelles :** `readRecurrenceSummaryInput` et `hasRecurrenceRuleFacet` vérifiaient `enabled === false || isRecurring === false`, tandis que `resolveRecordRecurrenceState` et `detecterUsageDansDonnees` vérifiaient uniquement la présence d'un objet `facets.recurrences` — source de désynchronisation dès l'introduction d'une désactivation `enabled: false`.
4. **Hétérogénéité du contrat `mergeFacets` vs suppression de facette :** `carnetEditorAndNotice.ts:471` faisait `delete nextFacets[key]` lorsqu'une brique émettait `null`, croyant supprimer la facette en base — or `mergeFacets` / `mergeFacetsPassThrough` conservent les clés absentes en SQLite (suppression silencieusement annulée à la sauvegarde !).
5. **Plafond préventif proche (`> 21 Ko`) :** `src/views/list/listViewRowRenderer.ts` (`21 581` o), `src/renderer/carnetEditorAndNotice.ts` (`20 881` o) et `src/i18n/recurrenceSummary.ts` (`20 406` o).
6. **Divergence de nommage des scripts dans les propositions de chat vs `package.json` :** la proposition initiale en chat citait `npm run typecheck` alors que le script canonique du dépôt est `npm run lint` — corrigé immédiatement lors de l'inscription dans `PROMPTS_ACTIFS.md`.

### I.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot I)

*(Compléments sans doublon aux sections §7, §B.7, §C.6, §D.4, §E.7, §F.7, §G.7 et §H.7.)*

#### A. Détecteurs mécaniques prioritaires (avec auto-tests synthétiques dans `architectureGuard*.test.ts`)
1. **Détecteur de script npm inexistant dans `PROMPTS_ACTIFS.md` / `MEMO_EXECUTION_COURTE.md` :** vérifier que toute commande `npm run <script>` citée dans les prompts actifs correspond à une clé réelle de `package.json` (ex. `lint` vs `typecheck`).
2. **Détecteur de suppression silencieuse de facette avant fusion pass-through :** repérer les patterns `delete nextFacets[key]` suivis d'un patch vers `mergeFacets` / `mergeFacetsPassThrough` (risque de réapparition de la facette en base après rechargement).
3. **Prédicat canonique unique par concept de statut/facette :** détecter les tests ad hoc dupliqués de `statusCode === 'supprime'` ou `facets.recurrences` qui omettent `termine`/`archivable` ou `enabled === false` hors des helpers canoniques.

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Garde d'activation explicite dans les briques montées repliées (`REGLES_CONCEPTION_DEV.md`) :** une brique optionnelle montée dans un éditeur (même en accordéon replié) ne doit jamais émettre de facette active ni basculer silencieusement `enabled = true` en réaction à la saisie d'un champ parent (date, titre, statut) tant que l'utilisateur n'a pas explicitement activé cette brique.
2. **Contrat symétrique de désactivation sur stockage *pass-through* (`REGLES_CONCEPTION_DEV.md`) :** lorsqu'un dépôt fusionne les objets JSON/facettes en mode *pass-through* (préservation des clés absentes), désactiver une fonctionnalité optionnelle déjà persistée impose un drapeau explicite (`enabled: false`) — jamais un simple `delete` — et **tous** les lecteurs (UI, icônes, compteurs d'usage, moteur) doivent réutiliser un unique prédicat canonique qui respecte ce drapeau.
3. **Unicité du prédicat d'activité pour toute projection ou génération dérivée (`REGLES_CONCEPTION_DEV.md`) :** tout moteur, projection, compteur ou action automatique opérant sur des éléments « vivants » (occurrences virtuelles, rappels, agrégats) doit filtrer via un prédicat canonique unique excluant tous les états terminaux/inactifs (`termine`, `archivable`, `supprime`, `deletedAt`, `trashedAtMs`, `archivedAtMs`).
4. **Tests parcours complet « création formulaire ➔ action liste » (`METHODOLOGIE_EVOLUTION.md §2.8` / `GABARITS_AUDITS.md`) :** pour tout bug d'interaction liste (case à cocher, bouton ligne), exiger au moins un test de couture partant d'un élément **créé via le flux réel d'édition** (montage des briques optionnelles inclus) et vérifiant l'état post-rafraîchissement avec les filtres par défaut actifs (`hideCompletedByDefault`, `showRecurrences: false`) ainsi qu'un vrai clic souris en navigateur lorsque le contrôle est imbriqué dans un conteneur `draggable="true"`.
5. **Contrôle avant écrasement de `PROMPTS_ACTIFS.md` (`METHODOLOGIE_EVOLUTION.md §2.8`) :** vérifier systématiquement l'en-tête et la clôture dans `ETAT_REPRISE.md` (ou archiver/créer une paire préfixée) avant de remplacer `PROMPTS_ACTIFS.md` — même si le code des prompts précédents semble déjà présent.

---

## Lot J — Diagnostic causes racines (#6 confirmation de sortie intempestive, #7 retour à l'URL précédente au Save, #8 infobulle sélection) & ajout Prompts 4–5 + Planning Free Tier

> **Date :** `30/12/2026`  
> **Modèle source :** **`Neon`** (diagnostic forensique en lecture seule des 3 problèmes, proposition des prompts copiables et de l'architecture cible, puis inscription validée dans `/regles-evolutions/PROMPTS_ACTIFS.md` et `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`).  
> **Statut d'exécution :** **diagnostic, prompts et planning rédigés uniquement — `0` fichier de code, `0` test et `0` fichier de règles modifiés** (exécution prévue dans de nouveaux chats vierges : `Prompt 4 [Helium]`, `Prompt 5 (N+1) [Neon]`).  
> **Version applicative :** `v2.0.0.0` (inchangée, aucune incrémentation de `APP_VERSION`).

### J.1 Contexte, demandes chronologiques & décisions utilisateur validées

1. **Demande 1 (lecture seule + porte d'arrêt *« Attends mon accord avant de continuer »*) :** proposer en bloc copiable le ou les prompts nécessaires (avec recommandation de modèle IA) pour corriger 3 anomalies dans de nouveaux chats vierges :
   - **#6 — Apparition intempestive de la confirmation de sortie :** pendant la modification d'un élément, la fenêtre demandant si l'on veut quitter l'édition s'ouvre parfois toute seule, sans avoir appuyé sur Échap ni cliqué à l'extérieur.
   - **#7 — Retour à la page précédente après l'enregistrement :** parfois, en cliquant sur le bouton d'enregistrement pour fermer la fenêtre d'édition, le navigateur revient tout seul à l'URL précédente, même si l'élément semble bien avoir été sauvegardé (à vérifier).
   - **#8 — Infobulle manquante sur la case de sélection :** la case à cocher permettant de sélectionner un élément ne possède pas d'infobulle au survol.
2. **Demande 2 (`« Tu as mon accord ? Je préfère garder les prompts 5 et 3 séparés. »`) :**
   - Validation des prompts proposés (`Prompt 4 [Helium]` couvrant `#6`, `#7` et `#8` + `Prompt 5 (N+1) [Neon]` dédié à `#6–#8`).
   - Décision explicite de **conserver `Prompt 3 (N+1)` (`#3–#5`) et `Prompt 5 (N+1)` (`#6–#8`) séparés** dans `/regles-evolutions/PROMPTS_ACTIFS.md` et `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`.

### J.2 Inventaire des fichiers modifiés et inspectés (Lot J — mesures sur disque au `30/12/2026`)

#### Fichiers modifiés (2 documents opérationnels uniquement)
| Fichier | Lignes | Octets | Nature de la modification |
| :--- | ---: | ---: | :--- |
| `regles-evolutions/PROMPTS_ACTIFS.md` | 241 | 29 563 | Mise à jour de l'en-tête (Série A `#3–#5` + Série B `#6–#8`) et ajout en fin de fichier (format Obsidian) du `Prompt 4 [Helium]` (`#6`, `#7`, `#8`) et du `Prompt 5 (N+1) [Neon]` sans modifier les Prompts 1 à 3 |
| `regles-evolutions/PLANNING_PROMPTS_FREETIER.md` | 20 | 2 218 | Remplacement de l'ancien planning obsolète (*Date principale du Carnet*, déjà clôturé le `29/12/2026`) par le suivi courant : Prompts 1–2 cochés `[x]`, `3` prompts restants sur `1` jour (`Prompt 3 (N+1) [Neon]`, `Prompt 4 [Helium]`, `Prompt 5 (N+1) [Neon]`) |

#### Principaux fichiers inspectés en lecture seule (0 modification)
| Fichier | Lignes | Octets | Rôle dans le diagnostic |
| :--- | ---: | ---: | :--- |
| `src/ui-kit/modalStack.ts` | 394 | 14 492 | Seul appelant de `history.back()` / `history.go(-count)` dans tout `src/` ; pile historique multi-entrées sans vérification de `win.history.state` ni `event.state` sur `popstate`, `Escape` non gardé contre `isComposing`/`defaultPrevented` |
| `src/ui-kit/modal.ts` | 261 | 7 790 | `onBackdropClick` (l. 167–171) testant uniquement `event.target === backdrop` sans vérifier l'origine `pointerdown`/`mousedown` |
| `src/ui-kit/confirmDialog.ts` | 218 | 7 417 | Même vulnérabilité `onBackdropClick` (l. 140–144) sans garde `pointerdown`/`mousedown` |
| `src/ui-kit/elementEditorModal.ts` | 563 | 20 005 | `handleSave` (l. 414–433) : vérifié conforme (`await options.onSave(payload)` puis `savedFlag = true` puis `await modalCtrl?.close('programmatic')`) |
| `src/renderer/carnetEditorAndNotice.ts` | 566 | 20 881 | `saveCarnetEditorDraft` (l. 225–307) : vérifié que SQLite (`commandBus.dispatch`) et `onRequestRefresh()` terminent avant le retour à `handleSave` |
| `src/renderer/carnetViewHost.ts` | 524 | 19 384 | `openEditorModal` (l. 489–502) : fermeture `activeEditorModal.close('programmatic')` suivie d'un `await import('./carnetEditorAndNotice.ts')` — vecteur concret de la course `history.back()` en vol vs `pushState` |
| `src/views/list/listViewRowRenderer.ts` | 624 | **21 855** | Case `[data-list-select="true"]` (l. 569–589) : pose `aria-label` mais omet `title`, le libellé dynamique *Désélectionner*, et `draggable="false"`/`dragstart` (seuil préventif `22 Ko` quasi atteint) |
| `src/i18n/fr.json` | 1 106 | 73 239 | Clé `listView.select_row_aria` présente (l. 863), absence de `listView.deselect_row_aria` |
| `src/__tests__/modalAndConfirm.test.ts` | 615 | 24 363 | Contrats tests `history.state` (`{ camiOverlayId }`), `pushUrls`, clics synthétiques `modal1.element.click()` sans `mousedown` préalable |
| `src/__tests__/helpers/domTestHarness.ts` | 748 | 24 264 | `MockHistory` (l. 579–610) simulant `history.go` par simple `queueMicrotask` (ne reproduisant pas les courses IPC macrotask / `await import` réelles de Chromium) |

### J.3 Causes racines exactes identifiées & vérification du point #7

1. **#6 — Apparition intempestive de la confirmation de sortie (*« Modifications non enregistrées »*) — 2 causes combinées :**
   - **Cause 6.1 (DOM navigateur — sélection texte débordante sur `backdrop`) :** `modal.ts:167–171` (`onBackdropClick`) ferme dès que `event.target === backdrop`. Or, dans tout navigateur, lorsque l'utilisateur presse le bouton souris (`mousedown`/`pointerdown`) **dans** un champ `<input>`/`<textarea>` pour sélectionner du texte et relâche la souris même `1 px` à l'extérieur de `.cami-modal` (sur `.cami-modal-backdrop`), le navigateur synthétise un événement `click` sur l'ancêtre commun **`backdrop`** avec `event.target === backdrop`. Sur un formulaire déjà modifié (`isDirty() === true`), `close('backdrop')` ouvre aussitôt `ConfirmDialog` sans clic extérieur ni touche Échap. Même défaut dans `confirmDialog.ts:140–144`.
   - **Cause 6.2 (Asynchronisme `popstate` + `Escape` IME dans `modalStack.ts`) :** `onPopState` ne vérifie ni `event.state` ni la cohérence de la sentinelle et appelle aveuglément `topRec.entry.onRequestClose('history_back')` sur tout `popstate` non absorbé par `pendingProgrammaticBacks`. Par ailleurs, `onKeyDown` intercepte `Escape` sans vérifier `event.defaultPrevented || event.isComposing`.
2. **#7 — Retour à l'URL précédente après clic sur « Enregistrer » (et vérification sauvegarde) :**
   - **Persistance confirmée :** l'élément **est bien sauvegardé en SQLite** avant la fermeture — `handleSave()` attend intégralement `saveCarnetEditorDraft` (`commandBus.dispatch` + `onRequestRefresh()`) avant d'appeler `modalCtrl.close('programmatic')`.
   - **Cause racine unique confirmée par `grep` exhaustif :** `src/ui-kit/modalStack.ts` est le **seul** fichier de toute la base de code appelant `history.back()` ou `history.go()`. Il empile `N` entrées `pushState` et recule aveuglément sur `pop()` **sans jamais vérifier si `window.history.state` porte encore `{ camiOverlayId }`**.
   - **Mécanismes réels de désynchronisation :**
     - *Course IPC `history.back()` en vol vs `pushState` :* lorsqu'un overlay précédent (tiroir, filtres, popover, modale précédente dans `carnetViewHost.ts:492–495`) se ferme (`pop()` ➔ microtask `history.back()`, `pendingProgrammaticBacks = 1`) puis qu'un éditeur s'ouvre après un `await` (`import()` ou handler async) avant la fin de l'IPC navigateur, le `history.back()` en vol ramène sur l'URL racine de l'app (`history.state === null`) et son `popstate` est avalé silencieusement par `pendingProgrammaticBacks -= 1` — laissant l'éditeur ouvert avec `hasHistoryState = true` alors que le navigateur est déjà revenu sur l'URL racine. Au clic **Enregistrer**, `pop(..., 'programmatic')` appelle `win.history.back()` et **renvoie le navigateur vers l'URL précédente** !
     - *Altération externe de `history.state`* (ex. `googleDriveBrowserOAuth.ts:195` appelant `history.replaceState(null, ...)` ou no-op `history.back()` à l'index 0 laissant un `pendingProgrammaticBacks` fantôme) produisant exactement le même dépassement vers l'URL précédente.
3. **#8 — Infobulle manquante sur la case de sélection :**
   - Dans `src/views/list/listViewRowRenderer.ts:569–589`, la case `[data-list-select="true"]` définit `aria-label` (`listView.select_row_aria`) mais omet `title` (contrairement à `doneCheckbox` aux lignes 416–421 qui définit à la fois `aria-label` et `title` dynamiquement selon l'état coché/décoché, plus `draggable="false"` et blocage `dragstart` sur `<li>` draggable).

### J.4 Architecture cible & découpage des prompts validés

- **Architecture proposée pour `modalStack.ts` (Sentinelle Historique Unique `5C`) :**
  - Maintenir **au maximum `1` seule entrée sentinelle** (`{ camiOverlayId: top.id }`) dans `window.history` au-dessus de l'app quel que soit le nombre d'overlays empilés (`replaceState` sur empilement/dépilement tant que `records.length > 0`, **zéro `history.back()`** quand une sous-modale/`ConfirmDialog` se ferme au-dessus d'une autre modale).
  - **Verrou absolu anti-retour page précédente :** n'appeler `win.history.back()` à `records.length === 0` **que si** `hasSentinelHistoryEntry === true && readCamiOverlayId(win.history.state) !== null && (typeof win.history.length !== 'number' || win.history.length > 1)`.
  - Si un `push()` survient pendant `pendingSentinelBack === true`, différer le `pushState` jusqu'à réception du `popstate` du `history.back()` en vol (éliminant toute course IPC).
  - Sur `onPopState(event)`, ignorer si `readCamiOverlayId(event?.state ?? win?.history?.state) !== null`.
- **Garde anti-sélection débordante (`modal.ts` & `confirmDialog.ts`) :** écouter `pointerdown` + `mousedown` sur `backdrop` pour ignorer `click` si l'appui a commencé à l'intérieur du dialogue (`pointerDownSeen && !pointerDownOnBackdrop`), tout en préservant les clics synthétiques `backdrop.click()` des tests unitaires.
- **Découpage validé (Prompts 3 et 5 conservés séparés) :**
  - **`Prompt 4` (`[Helium]`)** : regroupe `#6`, `#7` et `#8` (`4` TS + `1` JSON `fr.json`, `~4–5 Ko` nets) + tests unitaires ciblés + batterie complète + recette Chromium réelle (avec page précédente dans l'historique).
  - **`Prompt 5 (N+1)` (`[Neon]`)** : audit court de clôture dédié au `Prompt 4` (`#6–#8`), batterie complète, recette Chromium et clôture de `ETAT_REPRISE.md`.

### J.5 Vérifications effectuées (Lot J)

- Modification purement documentaire (`.md` opérationnels uniquement : `PROMPTS_ACTIFS.md` et `PLANNING_PROMPTS_FREETIER.md`) : aucun fichier applicatif, aucun test et aucun fichier de règles modifiés ; `APP_VERSION` = `v2.0.0.0` inchangée.
- Vérifications préalables en lecture seule : `grep` exhaustif sur tous les appels `history.*` et `location.*` de `src/`, mesure exacte `wc -c` de chaque module ciblé (`listViewRowRenderer.ts` = `21 855` o signalé en vigilance `<= 22 Ko` dans le Prompt 4), vérification de compatibilité avec les assertions existantes de `modalAndConfirm.test.ts` et `listView.test.ts`.

### J.6 Points de vigilance & écarts de processus relevés (Lot J)

1. **Dérive silencieuse de `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md` :** avant ce lot, `PLANNING_PROMPTS_FREETIER.md` affichait encore l'ancienne série *Date principale du Carnet* (`Prompts 1–7`, déjà clôturée le `29/12/2026`) alors que `PROMPTS_ACTIFS.md` avait déjà été remplacé au Lot I par la série `#3–#5` sans mise à jour synchronisée du planning.
2. **Illusion de couverture des tests unitaires sur les interactions navigateur réelles :**
   - `modalAndConfirm.test.ts` teste le backdrop via `modal1.element.click()` synthétique (sans séquence réelle `pointerdown`/`mousedown` ➔ `mouseup` ➔ `click`), masquant totalement le bug classique de drag-select qui déborde sur le backdrop.
   - `domTestHarness.ts` simule `history.go(-1)` via un simple `queueMicrotask` alors que Chromium exécute `history.back()` en IPC asynchrone (macrotask) pouvant s'entrelacer avec `await import(...)` et `pushState`.
3. **Correction partielle asymétrique en Vue Liste (dette du Lot I / Prompt 2) :** la protection `draggable="false"` / blocage `dragstart` et l'infobulle dynamique `title` + `aria-label` avaient été appliquées sur la case « Terminé » (`doneCheckbox`) mais oubliées sur la case voisine de sélection (`[data-list-select="true"]`) dans le même `<li>` draggable.
4. **Proximité immédiate du seuil préventif `22 Ko` :** `src/views/list/listViewRowRenderer.ts` est à **`21 855` octets** (à `673` octets du seuil `22 KiB` = `22 528` o) ; le Prompt 4 prévoit déjà une scission préventive de `renderListEmptyState` si le seuil est franchi.
5. **Taille cumulée de `PROMPTS_ACTIFS.md` :** atteint `29 563` octets (`> 25 Ko`) avec la conservation des 5 prompts (`1–5`) ; lors de sa prochaine réécriture complète, respecter impérativement l'écriture par paquets `<= 25 Ko` (`REGLES_PROJET.md §1.2`).

### J.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot J)

*(Compléments sans doublon aux sections §7, §B.7, §C.6, §D.4, §E.7, §F.7, §G.7, §H.7 et §I.7.)*

#### A. Détecteurs mécaniques prioritaires (avec auto-tests synthétiques dans `architectureGuard*.test.ts`)
1. **Détecteur d'appels `history.back()` / `history.go(` non gardés :** vérifier qu'aucun module hors pile de navigation n'appelle `history.back()` / `history.go()`, et que l'appel unique dans la pile de navigation est gardé par une vérification explicite de `history.state` (marqueur applicatif) afin d'interdire structurellement toute sortie involontaire vers l'URL précédente.
2. **Détecteur de cohérence `aria-label` ➔ `title` sur les contrôles icônes / cases d'action sans `<label>` visible :** signaler dans `src/views/` et `src/ui-kit/` tout `<input type="checkbox">` ou `<button>` sans texte visible qui définit `aria-label` sans définir également `title` (empêche la récurrence des infobulles oubliées au survol).
3. **Détecteur de gestionnaire `click` sur backdrop sans garde `pointerdown`/`mousedown` :** repérer tout écouteur `backdrop.addEventListener('click', ...)` comparant `target === backdrop` sans écoute préalable de `pointerdown`/`mousedown` sur le même backdrop.
4. **Détecteur de dérive `PROMPTS_ACTIFS.md` vs `PLANNING_PROMPTS_FREETIER.md` :** vérifier que les numéros de `Prompt X` présents dans `PROMPTS_ACTIFS.md` figurent bien dans `PLANNING_PROMPTS_FREETIER.md` (évite un planning figé sur une série clôturée antérieure).

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Sentinelle historique unique & verrou `history.state` (`REGLES_UI_UX.md §3.1` / `REGLES_CONCEPTION_DEV.md`) :** l'interception du bouton Retour (`5C`) par `window.history` ne doit empiler au plus qu'**une seule** entrée sentinelle au-dessus de l'URL de l'application (mise à jour par `replaceState` entre overlays superposés), et **ne jamais** invoquer `history.back()` sans vérifier que `window.history.state` porte encore le marqueur sentinelle actif (garantissant zéro retour vers l'URL précédente lors d'une fermeture ou d'une course asynchrone).
2. **Garde d'origine pointeur sur tout backdrop fermable (`REGLES_UI_UX.md §3.1`) :** la fermeture d'une modale ou d'un dialogue par clic sur l'arrière-plan (`backdrop`) n'est autorisée que si l'appui initial (`pointerdown`/`mousedown`) a également eu lieu sur le `backdrop` — tout glisser-relâcher démarré à l'intérieur du dialogue (sélection texte, barre de défilement) doit être ignoré, tout comme la touche `Escape` en cours de composition IME (`event.isComposing`) ou déjà consommée (`event.defaultPrevented`).
3. **Parité d'accessibilité visuelle et de protection drag sur les contrôles interactifs d'une ligne (`REGLES_UI_UX.md §2.6 / §4`) :** tout contrôle interactif sans libellé visible (case à cocher de ligne, bouton icône) doit exposer un attribut `title` synchronisé avec son `aria-label` (reflétant l'état courant) et, lorsqu'il réside dans un conteneur `draggable="true"`, bloquer `dragstart` avec `draggable="false"`.
4. **Tests de courses asynchrones d'historique et de gestes souris réels (`METHODOLOGIE_EVOLUTION.md §2.8` / `GABARITS_AUDITS.md`) :** pour tout composant pilotant `window.history` ou des modales `dirty`, inclure obligatoirement un test avec historique préalable `[PREV_URL, APP_URL]` vérifiant l'absence de retour à `PREV_URL` sous course asynchrone / `replaceState` externe, ainsi qu'un test de glisser-relâcher depuis un champ interne vers le backdrop.

---

## Lot K — Diagnostic complet Point #6 (Drag & Drop éléments imbriqués + boutons Ligne 2/Modale 1), écart de 8 icônes Clay 3D vs V1, bascule totale Ligne 2 par `#brand-logo` sans chevron & allègement démarrage `Option L1`

> **Date :** `30/12/2026`  
> **Modèle source :** **`Neon`** (audit comparatif V1 vs V2 en lecture seule, cadrage interactif par options et arbitrages avec l'utilisateur, diagnostic d'allègement du bundle boot `491,16 kB`, puis rédaction et remplacement de `/regles-evolutions/PROMPTS_ACTIFS.md` et `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`).  
> **Statut d'exécution :** **diagnostic, arbitrages, prompts copiables et planning rédigés uniquement — `0` fichier de code applicatif, `0` test et `0` fichier de règles modifiés** (exécution prévue dans `4` nouveaux chats vierges : `Prompts 1–4 [Helium]`, zéro audit `N+1` pour l'instant).  
> **Version applicative :** `v2.0.0.0` (inchangée, aucune incrémentation de `APP_VERSION`).

### K.1 Contexte, échanges chronologiques & décisions utilisateur validées

1. **Demande initiale (#6 — Dysfonctionnement des fonctions de drag and drop) :** vérifier pourquoi le glisser-déposer des éléments et des boutons du menu ne fonctionne pas exactement comme dans la V1, et proposer (dans des blocs copiables avec conseil de modèle IA) les prompts pour rétablir une parité exacte V1, attendre accord, puis remplacer `PROMPTS_ACTIFS.md` et vider/mettre à jour `PLANNING_PROMPTS_FREETIER.md`.
2. **Rappel méthodologique de l'utilisateur (Tour 2) :** l'utilisateur a signalé que le devoir d'avertissement, de suggestions, d'options et d'interrogations (`REGLES_PROJET.md §2.1 & §2.3`) n'avait pas été appliqué au Tour 1 (prompts proposés directement sans arbitrages préalables). Le modèle a reconnu l'écart et repris la phase complète d'arbitrages/options avant toute rédaction.
3. **Décisions explicites validées par l'utilisateur (Tours 3–5) :**
   - **Audits :** aucun audit `N+1` pour l'instant (ni anciens audits en attente ni audit en fin de cette série ; ils seront faits plus tard).
   - **Drag & Drop des éléments (Vue Liste WBS, fidèle V1) :**
     - Inclut obligatoirement le **glisser-déposer vers et depuis les éléments imbriqués** (racine ➔ `inside`, `before`/`after` sous-élément ➔ même parent, sous-élément ➔ autre parent, sous-élément ➔ racine via `.cami-hierarchy-root-dropzone` ou racine, garde anti-cycle `forbidden`, dépliage auto du parent cible, réouverture ancêtres fermés si déplacé actif).
     - **Bascule d'autorisation par bouton de menu (`dnd_nesting`, icône V1 `11B`)** obligatoire comme en V1 (`locked_noop` quand désactivé, réordonnancement même fratrie conservé).
     - **Adoption de la date cible en Vue Liste** (avec décalage automatique `deltaDays` des sous-éléments datés ; conservation sur zone racine ou cible sans date) pilotée par option par vue (`adoptTargetDateOnDrop`, `true` en Vue Liste, prête pour `false` dans de futures vues mono-jour comme la Vue Journée).
     - **Comportement mixte V1 Souris + Tactile :** sélection/copie texte préservée sur le titre à la souris (drag dès `>= 9 px` vertical ou sortie du cadre), appui long tactile `260 ms` (annulé si `> 12 px`, `touchmove { passive: false }`), zéro poignée visible, autoscroll `rAF`, badge flottant `#dnd-hierarchy-floating-badge`, suppression clic post-drag, cases *Terminé*/*Sélection* jamais interceptées, `1 Undo` atomique.
   - **En-tête Ligne 1 & Ligne 2, icônes V1 & Drag & Drop des boutons :**
     - **Ligne 1** (barre fixe du haut) **jamais modifiable par l'utilisateur** (réservée au développeur).
     - **Retrait définitif du petit chevron `▴`/`▾` (`.cami-toolbar-toggle`)** de la Ligne 2.
     - **Clic sur l'icône tout à fait à gauche de la Ligne 1 (`#brand-logo`)** : fait **disparaître ou apparaître totalement** la Ligne 2 de l'écran (`.cami-header-toolbar` retirée du DOM, pas seulement son contenu, et recalcul de `--cami-header-total-height`).
     - **Rétablissement des 8 icônes Clay 3D V1 divergentes** sur les boutons de la barre d'outils (`25B`, `17B`, `57B`, `8B`, `9B`, `10B`, `11B`, `29B`).
     - **Drag & Drop des boutons uniquement sur tous les boutons de la Ligne 2 et dans la liste de Modale 1** (+ bouton *« Réinitialiser l'ordre par défaut »*), chargé en **`Option 5A`** (`import()` paresseux au premier `pointerdown`/`dragstart`, `0 Ko` au démarrage).
   - **Allègement de la taille au démarrage (`491,16 kB` ➔ `< 400 kB`) : `Option L1` validée** (chargement paresseux `import()` de 5 modules hors premier écran + scission/chargement différé des icônes Clay 3D étendues hors noyau d'en-tête).

### K.2 Inventaire des fichiers modifiés et inspectés (Lot K — mesures sur disque au `30/12/2026`)

#### Fichiers modifiés (2 documents opérationnels uniquement)
| Fichier | Lignes | Octets | Nature de la modification |
| :--- | ---: | ---: | :--- |
| `regles-evolutions/PROMPTS_ACTIFS.md` | 256 | 34 583 | Remplacement complet par les `4` prompts `[Helium]` validés (`Option L1` allègement boot + Tri `rank_key`/calculs purs WBS + DnD complet Vue Liste `1 Undo` + Icônes V1, clic `#brand-logo` sans chevron, DnD paresseux `Option 5A` Ligne 2/Modale 1 & recette Chromium) |
| `regles-evolutions/PLANNING_PROMPTS_FREETIER.md` | 22 | 2 983 | Vidage et remplacement par le calendrier prudent Free Tier de la série (`1` jour · `4×Helium` · `0×Neon` · zéro audit) |

#### Principaux fichiers inspectés en lecture seule (0 modification)
| Fichier | Taille / Portée | Rôle dans le diagnostic |
| :--- | ---: | :--- |
| `src/renderer/rendererHelpers.ts` | l. 363 | `createBlankCanonicalRecord` initialise tous les nouveaux éléments avec `rankKey: 'n'` uniforme |
| `src/views/list/{index,listViewRowRenderer,listViewWbsHelpers}.ts` | 19,98 / 18,62 / 12,77 Ko | `computeReorderRankKey` avale `RangeError` de `generateRankKeyBetween('n','n')` (`return null`) ; zéro `inside`/`root`, zéro `parentId`, zéro tactile `260 ms`, zéro badge/autoscroll |
| `src/data-engine/{recordsQueryEngine,recordsQueryRamHelpers}.ts` | 19,36 / 8,45 Ko | Tris par date (`start_local`, `due_local`, `end_local`) terminés par `r.id ASC` sans tie-breaker `r.rank_key ASC` |
| `src/ui-kit/{headerOptionM1,headerOptionM1Helpers,modalsGlobalAndDevice}.ts` | 19,76 / 13,00 / 17,44 Ko | Zéro DnD boutons ; `orderToolbarActions` verrouille `essential`/`pinned` devant les autres ; `#brand-logo` non cliquable ; `.cami-toolbar-toggle` laisse `.cami-header-toolbar` dans le DOM ; `DEFAULT_MENU_DEFS` limité à `8` entrées (incluant `menu_main`/`carnet_selector` de Ligne 1) vs `16` en Ligne 2 |
| `src/renderer/headerToolbarBuilder.ts` | 8,05 Ko (259 l.) | **8 icônes Clay 3D sur 16 divergentes de la V1** (`1B`→`25B`, `2B`→`17B`, `3B`→`57B`, `40B`→`8B`, `42B`→`9B`, `41B`→`10B`, `12B`→`11B`, `14B`→`29B`) ; `defaultToolbarActions` (`headerOptionM1Helpers.ts`) également affecté (`1B`/`2B`/`3B`) |
| `src/renderer/{rendererChromeMount,shellModalsBridge,rendererWorkspaceCycle,rendererWorkspaceCycleHelpers}.ts` | 21,20 / 20,99 / 19,82 / 14,71 Ko | `dnd_nesting` purement cosmétique (`data-dnd-nesting="true"` inutilisé) ; aucun `onReorderToolbarActions` ; imports statiques alourdissant le boot |
| `src/appEntry.ts` & `src/theme/{icons,clay3dSymbols}.ts` & `src/__tests__/iconsAndSymbols.test.ts` | 7,6 / 32,6 / 9,4 Ko | Diagnostic exact des `491,16 kB` du bundle `index-*.js` (5 blocs UI/Node + `32,6 Ko` de sprite Clay 3D chargés statiquement au démarrage) |
| `reference_historique_v1/index.html` & `src/ui/views/{listAndDailyViews,headerController}.ts` & `src/domain/hierarchyAndSelection.ts` | Lecture seule | Référence exacte V1 : seuils `28%/72%`, tactile `260 ms`/`12 px`, mixte sélection texte `>= 9 px`, zone racine, adoption date + décalage descendants, réouverture ancêtres, et mapping exact des `16` icônes Clay 3D de l'en-tête |

### K.3 Causes racines exactes identifiées (4 familles distinctes)

1. **Échec silencieux 100 % du temps sur le réordonnancement V2 :**
   - `createBlankCanonicalRecord` (`rendererHelpers.ts:363`) attribue `rankKey: 'n'` à chaque élément créé.
   - `computeReorderRankKey` appelle `generateRankKeyBetween('n', 'n')` qui lève `RangeError`, aussitôt attrapée et masquée par `return null` ➔ aucun appel `onReorderRecord` n'est émis, sans erreur console ni message.
   - Même avec des `rankKey` valides, `recordsQueryEngine.ts` (SQL) et `recordsQueryRamHelpers.ts` (RAM) triaient les éléments de même date par `r.id ASC` en omettant `r.rank_key ASC`, annulant visuellement tout réordonnancement entre éléments d'une même date.
2. **Parité V1 incomplète et bascule cosmétique (`dnd_nesting`) :**
   - Le bouton `dnd_nesting` (ajouté au Lot B) posait un attribut DOM `data-dnd-nesting="true"` qui n'était **lu par aucune logique métier**.
   - Les fonctionnalités V1 d'imbrication (`before`/`inside`/`after`/`root`), de dépôt racine `.cami-hierarchy-root-dropzone`, d'anti-cycle, d'adoption de date cible + décalage des descendants, de réouverture des ancêtres fermés, de mixte sélection texte souris (`>= 9 px`) et d'appui long tactile `260 ms` n'avaient jamais été portées.
3. **Divergences d'en-tête, absence de DnD menu et 8 icônes Clay 3D erronées :**
   - Lors du Lot B (ajout des 16 boutons V1 dans `headerToolbarBuilder.ts`), **8 icônes sur 16** ont été choisies par approximation au lieu de lire `data-clay-icon` dans `reference_historique_v1/index.html` (ex. `tools` a reçu le cadenas Coffre-fort `3B`, `display_filters` le nuage `2B`, `print` la hauteur de cadres `14B`, `new_element` le calendrier `1B`, `dnd_nesting` l'arbre `12B` au lieu de `11B`, et `show_completed`/`show_recurrences`/`select_all` ont reçu les icônes d'actions de masse `40B`/`42B`/`41B` au lieu de `8B`/`9B`/`10B`).
   - `orderToolbarActions` regroupait de force `essential`/`pinned` devant les autres, empêchant tout réordonnancement libre ; `modalsGlobalAndDevice.ts` ne listait que `8` actions obsolètes (incluant `menu_main` et `carnet_selector` de Ligne 1) au lieu des `16` boutons de Ligne 2, sans aucun DnD ni bouton de réinitialisation.
4. **Saturation silencieuse du bundle de démarrage (`491,16 kB` sur `500 kB`) :**
   - 5 modules hors premier écran (`viewFiltersAndZoomPanel` + `viewFiltersSections`, `shareChannelsPanel`, `firstRunScreen` + `carnetsHubScreen`, `shellBackupHelpers`, `createNodeFallbackWorkerPort` dans `appEntry.ts`) et l'intégralité des `73` symboles de `clay3dSymbols.ts` (`32,6 Ko`) étaient importés statiquement dans `index-*.js`, laissant moins de `9 Ko` de marge avant échec de `architectureGuardDist.test.ts`.

### K.4 Architecture cible & découpage validé (`PROMPTS_ACTIFS.md`)

- **Prompt 1 `[Helium]` — Allègement démarrage (`Option L1`) :** `import()` paresseux des 5 blocs hors premier écran + extraction `viewFiltersStateHelpers.ts` et `appEntryNodeFallback.ts` + scission `clay3dSymbols.ts` en noyau boot `clay3dCoreSymbols.ts` (`19` icônes initiales + `4` symboles système) et extension différée `clay3dExtendedSymbols.ts` (`ensureExtendedIconsMounted`, compatible `iconsAndSymbols.test.ts`), cible `< 410 kB` (`~365–395 kB`).
- **Prompt 2 `[Helium]` — Tri `rank_key`, contrats & calculs purs WBS :** `ListRecordHierarchyMove` + `adoptTargetDateOnDrop` dans `contracts/plugins.ts`, tie-breaker `rank_key ASC` aligné SQL + RAM, nouveau `src/views/list/listViewDndPlan.ts` (rééquilibrage auto des clés `'n'`, zones `28%/72%`, imbrication complète vers/depuis sous-éléments + `'root'`, anti-cycle, verrou `dndNestingEnabled`, adoption date cible + `deltaDays` descendants, garde sélection texte souris `>= 9 px`).
- **Prompt 3 `[Helium]` — DnD interactif Vue Liste & `1 Undo` atomique :** nouveau `src/views/list/listViewDragAndDrop.ts` (mixte souris + tactile `260 ms`/`12 px`, `touchmove { passive: false }`, `.cami-hierarchy-root-dropzone`, badge `#dnd-hierarchy-floating-badge`, autoscroll `rAF`, anti-clic fantôme, zéro poignée), câblage `CommandBus` en `1` commande atomique réversible (parent, rangs, date adoptée, décalage descendants, dépliage auto parent, réouverture ancêtres fermés).
- **Prompt 4 `[Helium]` — En-tête (icônes V1, clic `#brand-logo` sans chevron), DnD paresseux `Option 5A` Ligne 2 + Modale 1 & Recette Chromium :** rétablissement des `8` icônes Clay 3D V1, retrait `.cami-toolbar-toggle`, `#brand-logo` dans `.cami-header-brand-btn` retirant/montant totalement `.cami-header-toolbar`, Ligne 1 figée, `orderToolbarActions` libre, nouveau `src/ui-kit/menuDragAndDrop.ts` chargé via `import()` paresseux au premier `pointerdown`/`dragstart` (`0 Ko` boot), catalogue complet `16` boutons + DnD vertical + *« Réinitialiser l'ordre par défaut »* en Modale 1, batterie complète et recette Chromium `1280×800` + `390×844`.

### K.5 Vérifications effectuées (Lot K)

- Session purement de diagnostic, cadrage et génération de prompts (`0` fichier applicatif, `0` test, `0` fichier de règles modifié ; `APP_VERSION` = `v2.0.0.0` inchangée).
- Contrôles en lecture seule exécutés : inspection 1-à-1 des `16` icônes V1 (`reference_historique_v1/index.html`) vs V2 (`headerToolbarBuilder.ts` + `headerOptionM1Helpers.ts` + `clay3dSymbols.ts`), vérification `iconsAndSymbols.test.ts` pour la scission `Option L1`, et contrôle de l'écriture complète de `PROMPTS_ACTIFS.md` (`256` l., `34 583` o) et `PLANNING_PROMPTS_FREETIER.md` (`22` l., `2 983` o).

### K.6 Points de vigilance & écarts de processus relevés (Lot K)

1. **Oubli initial du protocole d'avertissement, options & interrogations (Tour 1, corrigé au Tour 2) :** face à une demande formulée avec *« Propose-moi les prompts… Attends mon accord »*, l'assistant avait sauté le diagnostic critique préalable (`REGLES_PROJET.md §2.1 & §2.3`) et omis plusieurs points critiques (drag & drop vers/depuis éléments imbriqués, bouton bascule `dnd_nesting`, saturation du boot à `491 Ko`, icônes V1 divergentes) avant d'être recadré par l'utilisateur.
2. **Dérive silencieuse de parité d'icônes lors du portage V1 ➔ V2 :** l'attribution « de mémoire » d'identifiants numériques opaques (`1B`..`73B`) sans vérification 1-à-1 dans `reference_historique_v1/index.html` a introduit `8/16` icônes fausses en barre d'outils (certaines en contradiction sémantique directe : cadenas Coffre-fort `3B` sur *Outils*, nuage stockage `2B` sur *Filtres*).
3. **Attrape-tout silencieux masquant un bug total (`catch { return null }`) :** le `try { generateRankKeyBetween(...) } catch { return null }` dans `listViewWbsHelpers.ts` a rendu le réordonnancement 100 % inopérant sur les éléments créés avec `rankKey: 'n'` sans aucune trace en console ni échec de test unitaire (les tests utilisaient des `rankKey` pré-distinctes `'a'`, `'b'`, `'c'` !).
4. **Contrôle UI purement cosmétique (`dnd_nesting`) :** un bouton d'en-tête (`data-dnd-nesting="true"`) a pu être livré et testé en vérifiant uniquement son attribut DOM sans aucun test de comportement prouvant que son basculement modifie effectivement le résultat métier.
5. **Seuil préventif d'alerte boot manquant avant le plafond dur `500 kB` :** `dist/assets/index-*.js` a glissé progressivement de `471 kB` (Lot B) à `491,16 kB` sans déclencher d'alerte préventive (analogue au seuil `22 Ko` / `26 Ko` des fichiers `.ts`), ne laissant que `8,8 Ko` de marge avant blocage brutal.
6. **Écart de découpage d'écriture `<= 25 Ko` sur `PROMPTS_ACTIFS.md` :** l'écriture de `PROMPTS_ACTIFS.md` (`34 583` octets) a été faite en un seul appel `write_to_file` au lieu de deux paquets `<= 25 Ko` (`Overwrite` + `Append`), sans troncature constatée mais à rappeler comme discipline stricte.

### K.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot K)

*(Compléments sans doublon aux sections §7, §B.7, §C.6, §D.4, §E.7, §F.7, §G.7, §H.7, §I.7 et §J.7.)*

#### A. Détecteurs mécaniques prioritaires (avec auto-tests synthétiques dans `architectureGuard*.test.ts`)
1. **Seuil préventif d'alerte sur le bundle boot (`dist/assets/index-*.js`) :** ajouter dans `architectureGuardDist.test.ts` une alerte préventive explicite (ex. `> 440 kB` / `88 %` du plafond dur `500 kB`, analogue au seuil préventif `22 Ko / 26 Ko` sur les modules `.ts`) afin de déclencher un plan de découpage paresseux *avant* d'atteindre `491 kB`.
2. **Détecteur de clés de tri divergentes entre moteurs SQL et RAM (`rank_key` / tie-breakers) :** imposer un test de parité déterministe exécutant les mêmes jeux de données (y compris égalités de dates et clés identiques `'n'`) sur le moteur SQLite et le moteur RAM et vérifiant une séquence d'IDs strictement identique.
3. **Détecteur de référentiel centralisé des identifiants d'icônes (constantes nommées vs littéraux `'1B'`..`'73B'`) :** privilégier un dictionnaire typé nommé (`ICON_ID.NEW_ELEMENT = '25B'`, `ICON_ID.FILTERS = '17B'`, etc.) au lieu de chaînes opaques dispersées (`'1B'`, `'2B'`, `'3B'`) pour rendre toute inversion visuelle immédiatement détectable en revue de code.

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Interdiction d'avaler silencieusement une collision de clé de tri (`REGLES_CONCEPTION_DEV.md`) :** tout algorithme de calcul d'ordre (clés fractionnaires/lexicographiques) doit gérer nativement les clés égales ou saturées par rééquilibrage automatique de la fratrie — jamais par un `catch { return null }` silencieux — et tout test de réordonnancement doit inclure des fixtures créées via la fabrique réelle de production (avec sa valeur initiale par défaut, ex. `rankKey: 'n'`).
2. **Test d'effet métier obligatoire pour toute bascule/option d'interface (`METHODOLOGIE_EVOLUTION.md §2.8` / `GABARITS_AUDITS.md`) :** un bouton bascule ou réglage d'interface (mode, verrou, filtre, préférences) ne peut être considéré livré sur la seule présence d'un attribut `aria-pressed` ou `data-*` ; un test de couture doit prouver le changement effectif de comportement métier dans ses deux états (`activé` vs `désactivé`).
3. **Vérification 1-à-1 des actifs/icônes et des cas limites avant toute promesse de parité V1 (`METHODOLOGIE_EVOLUTION.md §2.2 / §2.8`) :** lorsqu'une évolution porte ou rétablit une fonctionnalité issue de la V1 (icônes, raccourcis, imbrication, persistance), vérifier systématiquement chaque identifiant d'actif et chaque sous-cas structurel (éléments imbriqués, actions verrouillées, dates/descendants) directement dans la référence V1 en lecture seule, et présenter les arbitrages/options avant toute rédaction de prompts.
4. **Séparation stricte des modules hors premier écran (`REGLES_CONCEPTION_DEV.md` / `ARCHITECTURE_TECHNIQUE.md`) :** tout écran secondaire, panneau de filtres/partage, moteur d'interaction déclenché à la demande (glisser-déposer de menus, dictée vocale, sauvegarde ZIP, repli Node) et jeu d'icônes secondaires non visibles au premier rendu doivent être isolés derrière un `import()` dynamique afin de préserver durablement une marge confortable (`>= 15 %`) sous le budget bundle de démarrage.

---

## Lot L — Connexion Drive Preview AI Studio sans Firebase, diagnostic *taratata* (parité V1 récurrences/occurrences/exceptions), barre de progression minimaliste en bas, audit V1/V2 & génération des prompts (`Prompts 1 à 6`)

> **Date :** `30/12/2026`  
> **Modèle source :** **`Neon`** (déblocage connexion Google Drive en preview AI Studio via `.env.local`, diagnostic sur données V2 réelles, audit comparatif V1 vs V2 en lecture seule, création de `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`, puis rédaction de `/regles-evolutions/PROMPTS_ACTIFS.md` et `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`).  
> **Statut d'exécution :** **1 configuration locale non versionnée exécutée (`.env.local` + `restart_dev_server`) ; `0` fichier de code applicatif (`src/`), `0` test et `0` fichier de règles modifiés** — implémentation complète planifiée dans `6` nouveaux chats vierges (`Prompts 1–5` + `Prompt 6 N+1`).  
> **Version applicative :** `v2.0.0.0` (inchangée, aucune incrémentation de `APP_VERSION`).

### L.1 Contexte, échanges chronologiques & décisions utilisateur validées

1. **Déblocage de la connexion Google Drive dans la fenêtre Preview d'AI Studio (exécuté après accord) :**
   - Impossible de se connecter en local, par Google Drive ou par Android SAF dans la preview pour reproduire les anomalies sur les données V2 réelles de test stockées sur Drive.
   - **Décision validée (`Option B`, zéro Firebase) :** réutilisation du Client ID OAuth 2.0 Web public déjà configuré par l'utilisateur (`VITE_GOOGLE_DRIVE_CLIENT_ID` écrit dans `/.env.local`, exclu par `.gitignore` via `.env*`, + redémarrage dev server + ajout de l'origine JS et URI de redirection de la preview dans Google Cloud Console) ➔ connexion Google Drive fonctionnelle et données V2 de test chargées.
2. **Anomalie *taratata* & barre de progression de synchronisation (diagnostics & recadrage V1 strict) :**
   - **Barre de progression :** l'utilisateur rejette la modale/carte volumineuse en haut d'écran (qui décale tout le contenu pendant plusieurs secondes) et le bouton « Annuler » jugé inutile ; il valide pour **tous les cas** de progression (synchro, sauvegardes, déduplication, calculs) un affichage minimaliste unique : **uniquement la fine ligne bleue de progression tout en bas de l'écran en surimpression fixe (`position: fixed; bottom: 0`, zéro décalage) avec son pourcentage affiché en fin de barre (à droite)**.
   - **Récurrences, occurrences virtuelles & exceptions (alignement strict sur la V1 + précision sur maîtres inactifs) :**
     - Les occurrences sont des **affichages purement virtuels** : **non modifiables**, **ni cochables** (pas de case « Terminé »), **ni sélectionnables** (pas de case de sélection multiple).
     - Les occurrences virtuelles ne doivent s'afficher **que si l'élément maître lui-même est affiché** (zéro promotion d'occurrence orpheline).
     - **Maître inactif (`Terminé`, `Supprimé`, `Archivable` ou `Archivé`) :** il **conserve sa définition de récurrence**, mais **interdiction absolue de calculer ni d'afficher** la moindre occurrence tant qu'il n'est pas actif.
     - Cliquer/sélectionner une occurrence virtuelle **renvoie systématiquement à l'élément maître** pour toute modification.
     - **Seul le drag-and-drop d'une occurrence virtuelle vers une autre date crée une exception** : un élément réel autonome (modifiable, cochable, sélectionnable) lié à l'élément maître précédent et à sa date source (zéro exception sur la même journée ; rationalisation `J1→J2→J3` sans exception fantôme ; réabsorption en virtuel sur `J1→J2→J1` si inchangée).
     - Cocher « Terminé » sur un maître récurrent archive l'échéance terminée (`Terminé`, gardant sa règle sans calcul d'occurrences) et fait avancer l'élément maître actif sur la prochaine échéance active (avec rattrapage propre pour les données existantes déjà affectées comme *taratata*).
3. **Audit comparatif des autres écarts V1 vs V2 & décisions immédiates :**
   - Création de `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` pour consigner les écarts V1/V2 et permettre les commentaires ultérieurs de l'utilisateur (les boutons inline par ligne vs barre d'actions fixe et les tranches ultérieures `4.2`–`Étape 5` restant hors chantier immédiat).
   - **4 écarts supplémentaires validés pour intégration immédiate dans les prompts :**
     1. **Protection stricte des parents WBS :** supprimer l'option *« Terminer le parent seul »* ; un parent ne peut jamais passer seul à `Terminé`, `Supprimé`, `Archivable` ou `Archivé` tant que tous ses enfants ne le sont pas (seuls *« Toute la branche »* ou *« Annuler »*).
     2. **Règles de récurrence avancées complètes (parité V1) :** occurrences multiples intra-journalières (`N fois/jour`), multi-semaines du mois + jours par semaine, multi-mois, jours chômés configurables et jours fériés personnalisés du Carnet.
     3. **Sélection texte des titres en Vue Liste :** remplacer `<button>` par `<span role="button" tabindex="0">` (parité V1) pour débloquer la sélection glissée souris dans Chromium.
     4. **Recherche arborescence & brouillons automatiques d'éditeur (parité V1) :** auto-isolation/dépliage des ancêtres WBS lors d'une recherche (avec restauration du pliage à l'effacement) et sauvegarde/reprise automatique de brouillon dans la modale d'édition (via `local_device_kv`, RAM-only sur coffre chiffré).
4. **Mode de livraison validé :** ne pas coder directement dans ce chat, mais générer les prompts prêts à exécuter dans des chats vierges (`PROMPTS_ACTIFS.md` + `PLANNING_PROMPTS_FREETIER.md`) sans les afficher dans le chat.

### L.2 Inventaire des fichiers créés, modifiés et inspectés (Lot L — mesures sur disque au `30/12/2026`)

#### Fichiers créés ou modifiés (4 fichiers hors code `src/`)
| Fichier | Lignes | Octets | Nature de l'opération |
| :--- | ---: | ---: | :--- |
| `.env.local` *(gitignored via `.env*`)* | 2 | 196 | Configuration locale `VITE_GOOGLE_DRIVE_CLIENT_ID` (OAuth 2.0 Web public existant, zéro secret, zéro Firebase) pour la preview AI Studio |
| `regles-evolutions/SUIVI_ECARTS_V1_V2.md` | 69 | 4 688 | Nouveau document de suivi des écarts V1 ➔ V2 avec Table des matières enrichie et zones de commentaires utilisateur |
| `regles-evolutions/PROMPTS_ACTIFS.md` | 301 | 39 535 | Remplacement complet par `5` prompts d'exécution (`1×Flash`, `3×Helium`, `1×Neon`) + `1` court `Prompt 6 (N+1) [Neon]` |
| `regles-evolutions/PLANNING_PROMPTS_FREETIER.md` | 21 | 2 843 | Remplacement complet par le calendrier prudent Free Tier (`2` jours · `3` prompts/jour · `6` chats vierges) |

#### Principaux fichiers inspectés en lecture seule (0 modification de `src/`)
| Fichier | Taille / Portée | Rôle dans le diagnostic |
| :--- | ---: | :--- |
| `src/renderer/listRecurrenceProjection.ts` & `listCompletionHelpers.ts` | 17,4 / 15,2 Ko | Cause racine *taratata* (`isMasterOccMaterialized` masque définitivement le maître et promeut `virtualSlots[0]` même avec `showRecurrences: false`) + option WBS `parent_only` dans la modale |
| `src/kernel/commandBusRecurrenceHelpers.ts`, `commandBus.ts`, `commandBusBriquesAndTrash.ts` | 7,3 / 19,6 / 19,3 Ko | Matérialisation d'occurrence `0` laissant le maître sur la vieille date ; absence de verrou noyau empêchant de passer un parent seul à `termine`/`archivable`/`supprime`/archivé avec enfants actifs |
| `src/views/list/{listViewRowRenderer,listViewRowDetails,listViewDragAndDrop,listViewWbsHelpers,index}.ts` & `src/renderer/rendererWorkspaceCycleHelpers.ts` | 17,8 / 18,1 / 17,5 / 12,8 / 21,2 / 17,0 Ko | Cases `doneCheckbox` et `checkbox` sélection rendues actives sur occurrences virtuelles ; boutons *Terminer/Détacher occurrence* présents ; DnD occurrence virtuelle bloqué (`listView.dnd_move_forbidden`) ; titre `<button>` bloquant la sélection glissée souris |
| `src/ui-kit/progressFeedback.ts`, `src/renderer/{rendererChromeMount,shellSyncAndProfileBridge}.ts`, `src/theme/base.css` | 14,4 / 21,2 / 23,1 Ko | `.cami-progress-feedback` monté en flux (`display: block`) sous `<header>` ➔ layout shift ; synchro lancée en `'panel'` avec bouton Annuler |
| `src/compute/recurrenceEngine.ts`, `src/briques/recurrences/{index,recurrenceHelpers}.ts`, `src/i18n/recurrenceSummary.ts` | 18,6 / 21,4 / 17,7 / 20,4 Ko | Écarts de capacité vs V1 (absence de multi-occurrences/jour, multi-semaines, multi-mois, jours fériés personnalisés) ; proximité du seuil `22 Ko` sur `briques/recurrences/index.ts` (`21,4 Ko`) |
| `src/data-engine/{formDraftsStore,dataWorkerHandlers,dataWorkerClient}.ts`, `src/ui-kit/elementEditorModal.ts`, `src/renderer/carnetEditorAndNotice.ts` | 13,7 / 20,0 / 20,9 Ko | Magasin `formDraftsStore.ts` + purge au démarrage déjà prêts, mais non câblés à `elementEditorModal.ts` / `carnetEditorAndNotice.ts` |
| `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` (Flux 12, l. 1445–1484) | 69,9 Ko | Le test Flux 12 validait et figeait l'ancien modèle V2 divergent (`occ 0` matérialisée + masquage maître + promotion `occ 1`) |
| `reference_historique_v1/src/domain/{recurrenceEngine,recurrenceMath,datesAndIdentity,hierarchyAndSelection}.ts` & `src/ui/views/{surgicalAndProgressiveView,listAndDailyViews}.ts` | Lecture seule | Source canonique V1 vérifiée : `!isVirtual` sans checkboxes ni actions destructives, accès au maître (`parent_element_id`), `dissociateVirtualOccurrence` + `reconcileMovedRecurringException` (`J1→J2→J3` / `J1→J2→J1`), `toggleElementCompleteWithRecurrence`, `validateParentHierarchyTransition` bloquant tout parent seul |

### L.3 Causes racines exactes identifiées (6 familles distinctes)

1. **Divergence silencieuse de paradigme métier V1 ➔ V2 sur les récurrences (bug *taratata*) :**
   - Lors du portage en V2, la complétion d'un maître récurrent a été conçue en créant une occurrence `0` matérialisée (`<seriesId>|<anchorIso>|0`) puis en masquant le maître (`isMasterOccMaterialized`) pour promouvoir une occurrence virtuelle à sa place — à l'opposé de la V1 où le maître avance sur la prochaine échéance active et reste toujours réel en 1ʳᵉ ligne.
   - Simultanément, la V2 a rendu les occurrences virtuelles cochables et sélectionnables, a exposé des boutons « Terminer/Détacher cette occurrence », a bloqué leur drag-and-drop (seul vecteur légitime de création d'exception en V1) et a validé ce modèle divergent dans `Flux 12`.
2. **Feedback asynchrone monté dans le flux documentaire (`CLS`) & surcharge UI :**
   - `.cami-progress-feedback` était monté en `display: block` entre `<header>` et `<main>` ; toute synchronisation dépassant `250 ms` ouvrait une carte `'panel'` haute avec bouton Annuler et décalait tout l'écran vers le bas puis vers le haut.
3. **Rupture d'invariant hiérarchique WBS (`parent_only` + noyau non verrouillé) :**
   - `listCompletionHelpers.ts` proposait une option *« Terminer le parent seul »* contraire à l'invariant V1 (un parent ne peut jamais être clos/supprimé/archivé avec des enfants actifs), et `CommandBus` ne bloquait pas au niveau noyau un `record.update` (`termine`/`archivable`/archivé) ou `record.trash` sans cascade sur un parent ayant des enfants actifs.
4. **Parité partielle des règles de récurrence V1 :**
   - Le moteur V2 couvrait `daily`/`weekly`/`monthly`/`yearly` simples + sam/dim, mais avait laissé de côté `occurrencesPerDay` (multi-occurrences intra-journalières), `byWeeksOfMonth` + `byWeekDaysMap`, `byMonths` et les jours fériés personnalisés présents dans `reference_historique_v1/src/domain/recurrenceMath.ts`.
5. **Limitation navigateur native `<button>` vs `user-select: text` :**
   - Un `<button>` dans Chromium ignore la sélection glissée souris malgré `user-select: text` en CSS (seul `<span role="button">` la permet nativement, comme en V1).
6. **Coutures inachevées entre moteur déjà présent et UI (brouillons & recherche WBS) :**
   - `formDraftsStore.ts` et `purgeExpiredFormDrafts` existaient déjà côté `data-engine` sans être branchés sur la modale d'édition d'élément ; et l'auto-isolation/dépliage des ancêtres WBS lors d'une recherche active n'était pas encore relié à l'état de pliage de la Vue Liste.

### L.4 Architecture cible & découpage validé (`PROMPTS_ACTIFS.md` — 5 prompts + 1 audit N+1)

- **Prompt 1 `[Flash]` :** barre de progression minimaliste unique en bas d'écran (`position: fixed; bottom: 0`, fine ligne bleue + `%` à droite, zéro cadre/bouton Annuler, zéro décalage) + titre Vue Liste `<span role="button" tabindex="0">` sélectionnable souris.
- **Prompt 2 `[Helium]` :** contrats + moteur pur + résumés FR des récurrences avancées V1 (`occurrencesPerDay`, `byWeeksOfMonth`, `byWeekDaysMap`, `byMonths`, `businessDaysConfig` avec jours chômés & fériés personnalisés) + `computeNextActiveOccurrenceIso` + garde stricte `isSeriesEligible` (zéro calcul si maître non actif, même avec `enabled: true`).
- **Prompt 3 `[Neon]` :** cycle de vie V1 strict récurrences/occurrences/exceptions (maître toujours réel en 1ʳᵉ ligne + historique `termine` gardant sa règle + rattrapage *taratata*, zéro occurrence sans maître affiché, occurrences sans checkboxes renvoyant vers le maître, exceptions uniquement par DnD avec rationalisation `J1→J2→J3` / réabsorption `J1→J2→J1`) + protection WBS stricte UI + `CommandBus` (suppression `parent_only`, blocage parent seul sur `Terminé`/`Supprimé`/`Archivable`/`Archivé`).
- **Prompt 4 `[Helium]` :** éditeur avancé V1 de la brique `recurrences` (scission préventive `recurrenceAdvancedFieldsUi.ts`, suppression des boutons d'occurrence virtuelle obsolètes) + section *Jours ouvrés & fériés* dans Modale 3 (*Réglages du Carnet*).
- **Prompt 5 `[Helium]` :** recherche WBS auto-isolante/auto-dépliante (restauration du pliage à l'effacement), brouillons automatiques de la modale d'édition (`carnetEditorDraftHelpers.ts` branché sur `local_device_kv`, RAM-only si `vaultScope`), batterie complète et recette Chromium (`1280×800` + `390×844`).
- **Prompt 6 `[Neon]` :** audit unique `N+1` de fin de lot (`GABARITS_AUDITS.md`, 6 étapes avec Porte d'arrêt Arbitrage & Capitalisation).

### L.5 Vérifications effectuées (Lot L)

- Connexion Drive Preview : vérifiée fonctionnelle en réel par l'utilisateur après création de `/.env.local` et `restart_dev_server` (`curl` ayant confirmé l'injection de `VITE_GOOGLE_DRIVE_CLIENT_ID` par Vite).
- `timeout -k 3 45s npm run test:guard` exécuté après écriture des fichiers `.md` :
  - A détecté immédiatement l'absence initiale de `## Table des matières` enrichie dans le nouveau `regles-evolutions/SUIVI_ECARTS_V1_V2.md` ➔ corrigé immédiatement, puis recontrôlé `2/2` verts via `architectureGuard.test.ts` (`Tables des matières enrichies|Liens Markdown relatifs`).
  - A mis au jour **2 anomalies préexistantes dans le dépôt** (antérieures à ce chat, non touchées conformément au Mode Génération de Prompts) : `ARCHITECTURE_MAP.md` à **`16,5 Ko`** (`> 16 Ko` plafond dur) et un ancien `dist/assets/index--fkQpQu4.js` non minifié à **`749,44 kB`** (`> 500 kB`) — resserrement de `ARCHITECTURE_MAP.md` explicitement inscrit dans l'acceptation du Prompt 1.

### L.6 Points de vigilance & écarts de processus relevés (Lot L)

1. **Première réponse biaisée par le code V2 existant au lieu de vérifier la V1 d'emblée :** face à l'anomalie *taratata*, le premier diagnostic a expliqué le code V2 et proposé des aménagements à l'intérieur du modèle V2 avant que l'utilisateur ne rappelle qu'il fallait reproduire exactement le modèle V1 ; seule la consultation directe de `/reference_historique_v1/` au tour suivant a révélé l'ampleur réelle des divergences (occurrences virtuelles sans checkboxes, zéro promotion orpheline, DnD créateur exclusif d'exceptions).
2. **Tests unitaires « verts » figeant une divergence fonctionnelle (`Flux 12`) :** `listCountersDoneRecurrencesFlow.test.ts` (Flux 12) testait et verrouillait explicitement la disparition du maître (`querySelector('[data-record-id="${series.id}"]') === null`) et la promotion de l'occurrence virtuelle `occ 1` — démontrant qu'un test écrit *à partir du code V2* plutôt qu'à partir du contrat métier V1 peut cimenter un bug fonctionnel.
3. **Dette documentaire préexistante sur `ARCHITECTURE_MAP.md` (`16,5 Ko > 16 Ko`) :** le chantier précédent (Prompt 4 du Lot K) a laissé `ARCHITECTURE_MAP.md` au-dessus de son plafond dur de `16 Ko`, faisant échouer `npm run test:guard`.
4. **Module moteur déjà codé mais jamais câblé à l'UI (`formDraftsStore.ts`) :** signe d'un découpage vertical incomplet (couche `data-engine` livrée et testée en isolation sans couture vers `elementEditorModal.ts`).
5. **Écriture de `PROMPTS_ACTIFS.md` (`39 535` octets) en un seul appel :** même écart que le Lot K (à scinder systématiquement en paquets `<= 25 Ko` `Overwrite` + `Append` selon `REGLES_PROJET.md §1.2`).
6. **Ajustement éventuel futur de `REGLES_UI_UX.md §5.4` (non touché sans accord) :** `REGLES_UI_UX.md §5.4` mentionne encore *« barre fine sous en-tête ou panneau dédié avec %, étape et [ Annuler ] »* alors que l'utilisateur a validé une unique barre fine bleue + `%` fixe en bas sans panneau ni bouton Annuler ; à arbitrer lors de l'Étape 6 Capitalisation `Neon`.

### L.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot L)

*(Compléments sans doublon aux sections §7 et §B.7–§K.7.)*

#### A. Détecteurs mécaniques prioritaires (avec auto-tests synthétiques dans `architectureGuard*.test.ts`)
1. **Détecteur de modules moteur « orphelins » (livrés dans `src/data-engine/` ou `src/compute/` mais jamais importés hors tests/purge) :** repère précocement une fonctionnalité codée côté backend/moteur (comme `formDraftsStore.ts`) mais jamais câblée à l'interface utilisateur.
2. **Détecteur CSS de composants de feedback transitoires dans le flux (`CLS`) :** vérifier que les conteneurs globaux de feedback transitoire (`.cami-progress-feedback`, `.cami-toast-stack`) déclarent `position: fixed` dans `src/theme/base.css` afin d'interdire structurellement tout décalage d'écran à leur apparition.
3. **Détecteur d'incompatibilité `<button>` + `user-select: text` :** signaler dans `src/views/` tout élément `<button>` dont la classe CSS associe `user-select: text` (ineffectif en sélection glissée sous Chromium), invitant à utiliser un `<span role="button" tabindex="0">`.
4. **Contrôle préventif de taille sur `ARCHITECTURE_MAP.md` (ex. alerte à `14,5 Ko` avant le plafond dur `16 Ko`) :** évite de dépasser silencieusement le plafond lors de la synthèse de clôture d'un lot.

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Vérification obligatoire de la référence métier existante avant diagnostic/proposition (`METHODOLOGIE_EVOLUTION.md §2.2 / §2.8`) :** lorsqu'une anomalie porte sur une mécanique héritée d'une version antérieure de référence (récurrences, hiérarchie, drag-and-drop, recherche), inspecter systématiquement l'implémentation de référence en lecture seule *avant* de proposer une correction afin de ne jamais entériner ni figer en test une dérive de modèle métier.
2. **Indicateurs de progression & feedbacks transitoires strictement hors-flux (`REGLES_UI_UX.md §5.4`) :** tout indicateur transitoire asynchrone (progression, synchronisation, toast) doit être positionné hors du flux documentaire (`position: fixed`) afin de garantir zéro décalage de mise en page (`CLS = 0`) à son apparition comme à sa disparition.
3. **Séparation stricte entre entités réelles et projections virtuelles (`REGLES_CONCEPTION_DEV.md`) :** une projection virtuelle (occurrence calculée à la volée) n'est jamais directement éditable, cochable ni sélectionnable, ne s'affiche jamais sans son entité maître visible, et n'est jamais calculée pour une entité maître inactive (qui conserve néanmoins sa règle en base) ; sa matérialisation en exception autonome n'intervient que sur geste métier dédié (ex. déplacement vers une autre date).
4. **Verrouillage noyau des invariants hiérarchiques (`REGLES_CONCEPTION_DEV.md`) :** un invariant structurel parent/enfant (interdiction de clore, supprimer ou archiver un parent seul ayant des enfants actifs) doit être appliqué **à la fois** dans l'interface (absence d'option illégale) et dans le bus de commandes du noyau (rejet garanti même en appel direct ou groupé).
5. **Contrôle systématique `test:guard` sur tout nouveau document `/regles-evolutions/*.md` (`REGLES_PROJET.md §4`) :** exécuter `npm run test:guard` après la création de tout nouveau fichier Markdown dans `/regles-evolutions/` afin de vérifier immédiatement la présence de la `## Table des matières` enrichie et l'intégrité des liens relatifs.

---

## Lot M — Correctifs récurrences virtuelles (`1B`), repliage au 2ᵉ clic (`2A`), icône crayon seule (`3A`), gouvernance Profil 2 (`R2`) & diagnostics ouverts (réactivation, accès données, écarts V1/V2)

### Table des matières (Lot M)

- **M.1 Contexte, demandes utilisateur & arbitrages validés** — *4 options exécutées (`1B`, `2A`, `3A`, `R2`) + 3 diagnostics/questions ouverts en fin de chat*
- **M.2 Inventaire des fichiers modifiés (code, tests, règles & documentation)** — *Périmètre exact et respect des plafonds (`ARCHITECTURE_MAP.md`, `ETAT_REPRISE.md`, `dist/`)*
- **M.3 Causes racines diagnostiquées (corrigées et ouvertes)** — *Projection virtuelle, état actif d'affichage, bouton maître, écarts de gouvernance, bug de réactivation et écarts structurels V1/V2*
- **M.4 Solutions appliquées & règles mises à jour** — *Détail précis des 4 chantiers exécutés (`1B`, `2A`, `3A`, `R2`) et des options proposées sur les sujets ouverts*
- **M.5 Vérifications exécutées & preuves factuelles** — *Lint, version, build prod `< 500 Ko`, `483/483` tests, E2E Chromium desktop + mobile*
- **M.6 Points de vigilance, écarts de processus observés & pistes d'amélioration** — *Faux pas de gouvernance pendant le chat, garde-fou build/test séquentiel, dette préexistante résorbée*
- **M.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot M)** — *Détecteurs mécaniques et règles candidates `Test des 3 OUI`*

### M.1 Contexte, demandes utilisateur & arbitrages validés

- **Session source :** chat interactif de diagnostic, cadrage, gouvernance et exécution (`31/12/2026`, `v2.0.0.0` inchangée).
- **Phase A — 4 décisions explicitement arbitrées et exécutées après feu vert utilisateur :**
  1. **Option `1B` (Occurrences virtuelles manquantes sur certains éléments récurrents) :** rendre éligibles tous les statuts ouverts (`active`, `nouveau`, `en_attente`, `bloque`, `reporte`), préserver les occurrences intra-journalières `occIdx >= 1` sur `D_0` (`occurrencesPerDay > 1`), corriger le décompte `count` en `daily + businessDaysOnly` pour que les jours non ouvrés sautés ne consomment plus le quota, et projeter les occurrences virtuelles dans une plage `dateRange` explicite même lorsque la date du maître précède `fromIso`.
  2. **Option `2A` (Fiche d'une occurrence virtuelle impossible à replier au 2ᵉ clic sur le titre) :** suivre distinctement l'identifiant d'affichage actif (`activeDisplayRecordId`) dans le cycle workspace afin que l'occurrence virtuelle cliquée porte seule `data-active-element="true"` (tout en gardant la barre d'actions liée au maître `M`), permettant un repliage et une désactivation propres au 2ᵉ clic.
  3. **Option `3A` (Bouton « Modifier l'élément maître » surdimensionné dans la fiche d'une occurrence virtuelle) :** remplacer le gros bouton libellé par un bouton Clay 3D icône seule `36×36` (icône crayon `5B`, aucun texte visible, `title` et `aria-label` explicites = `« Modifier l'élément maître »`).
  4. **Option `R2` (Fiabilisation de l'observance stricte des règles de cadrage et du devoir d'alerte) :** renforcer `INSTRUCTIONS_SYSTEME_AI_STUDIO.md` et `REGLES_PROJET.md` (Profil 2 par défaut pour toute demande libre, devoir d'alerte + 2–3 options numérotées argumentées + frontière stricte *Proposition ➔ Code* + bandeau de contrôle 1 ligne `[Profil 2 | Devoir d'alerte vérifié | Options numérotées | En attente de feu vert]`), en laissant **`MEMO_EXECUTION_COURTE.md` strictement intact** conformément au refus explicite de l'utilisateur d'y placer des règles.
- **Phase B — 4 demandes de fin de session (collecte exécutée + 3 sujets ouverts en attente d'accord) :**
  1. Enrichissement de `COLLECTE_CAPITALISATION.md` avec le présent **Lot M** (sans rien exécuter et **sans jamais modifier la section 8**).
  2. Diagnostic & propositions d'options pour un nouveau bug : un élément récurrent terminé puis restauré/réactivé conserve ses définitions de récurrence mais n'affiche plus ses occurrences virtuelles.
  3. Propositions d'options pour donner à l'IA un accès sûr et efficace aux données applicatives lors d'un diagnostic.
  4. Analyse factuelle des causes profondes des écarts comportementaux et d'interface entre la V1 et la V2.

### M.2 Inventaire des fichiers modifiés (code, tests, règles & documentation)

- **Code applicatif (`src/`, 5 fichiers) :**
  - `src/compute/recurrenceEngine.ts` — statuts ouverts éligibles, conservation des occurrences `D_0` (`occIdx >= 1`), quota `daily + businessDaysOnly + count`, harmonisation de la projection.
  - `src/renderer/listRecurrenceProjection.ts` — cohérence des statuts ouverts éligibles et projection des occurrences virtuelles sous filtre `dateRange` même quand la date du maître `< fromIso`.
  - `src/kernel/commandBusRecurrenceHelpers.ts` — alignement de l'éligibilité et des helpers de récurrence avec `Option 1B`.
  - `src/renderer/rendererWorkspaceCycle.ts` — suivi de `activeDisplayRecordId` (`Option 2A`) pour distinguer la ligne visuellement active (occurrence virtuelle ou maître) de la cible de la barre d'actions (`activeElementId`).
  - `src/views/list/listViewRowDetails.ts` — bouton compact `36×36` icône crayon `5B` sans libellé visible (`variant: 'icon-only'`, `labelMode: 'icon_only'`, infobulle `« Modifier l'élément maître »`, `Option 3A`).
- **Tests (`src/__tests__/`, 4 fichiers) :**
  - `src/__tests__/recurrenceEngine.test.ts` — nouveaux tests unitaires couvrant `en_attente`/`nouveau`/`bloque`/`reporte`, `occurrencesPerDay > 1` sur `D_0`, `daily + businessDaysOnly + count` et `dateRange`.
  - `src/__tests__/recurrenceLifecycleAndWbsGuard.test.ts` — couverture du cycle complet récurrences & statuts ouverts.
  - `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` — alignement de l'assertion `dateRange` (anciennement Prompt 3) sur `Option 1B`.
  - `src/__tests__/recurrenceV2SummariesAndAnchor.test.ts` — alignement de l'assertion `dateRange` sur `Option 1B`.
- **Règles (2 fichiers modifiés après accord explicite `Option R2`) :**
  - `regles-evolutions/INSTRUCTIONS_SYSTEME_AI_STUDIO.md` — Profil 2 par défaut sur demandes libres, obligation de devoir d'alerte + options numérotées + bandeau de contrôle 1 ligne.
  - `regles-evolutions/REGLES_PROJET.md` — consolidation correspondante de la gouvernance *Proposition ➔ Code* (`MEMO_EXECUTION_COURTE.md` non modifié).
- **Documentation opérationnelle & collecte (3 fichiers) :**
  - `ARCHITECTURE_MAP.md` — mise à jour et compactage sous le plafond dur `16 Ko`.
  - `regles-evolutions/ETAT_REPRISE.md` — clôture propre (`STATUT: INACTIF`, `< 2 Ko`).
  - `regles-evolutions/COLLECTE_CAPITALISATION.md` — ajout du présent **Lot M** (section 8 strictement inchangée).

### M.3 Causes racines diagnostiquées (corrigées et ouvertes)

#### A. Causes racines corrigées en Phase A (`1B`, `2A`, `3A`, `R2`)
1. **Occurrences virtuelles manquantes (`1B` — 4 facteurs cumulés) :**
   - `isSeriesEligible` / `isSeriesActiveForProjection` filtraient trop restrictivement sur `statusCode === 'active'`, excluant les éléments pourtant ouverts (`nouveau`, `en_attente`, `bloque`, `reporte`).
   - Sur `D_0`, le filtrage ignorait parfois les occurrences intra-journalières suivantes (`occIdx >= 1`) lorsque `occurrencesPerDay > 1`.
   - En récurrence quotidienne `businessDaysOnly` avec limite `count`, les week-ends/jours fériés sautés incrémentaient à tort le compteur d'occurrences, réduisant prématurément le nombre d'occurrences générées.
   - Sous un filtre explicite `dateRange`, si la date du maître précédait `fromIso`, aucune occurrence virtuelle dans `[fromIso, toIso]` n'était projetée.
2. **Non-repliage d'une occurrence virtuelle au 2ᵉ clic (`2A`) :**
   - Au 1ᵉʳ clic sur une occurrence virtuelle `V`, l'état d'expansion stockait l'identifiant d'affichage `V`, mais `activeElementId` était redirigé sur l'identifiant du maître `M`. Au 2ᵉ clic, la logique de bascule comparait `V` contre `activeElementId === M`, concluait que l'élément n'était pas actif, et re-dépliait la fiche au lieu de la replier.
3. **Bouton géant « Modifier l'élément maître » (`3A`) :**
   - `listViewRowDetails.ts` rendait un bouton d'action textuel complet au lieu d'un bouton icône seule Clay 3D `5B` avec infobulle.
4. **Non-observance initiale des règles de cadrage (`R2`) :**
   - Sur une demande libre non issue d'un prompt validé, le modèle a suivi des réflexes d'exécution rapide sans verrouiller le Profil 2 dès le 1ᵉʳ tour, omettant de présenter des options numérotées structurées et d'appliquer explicitement le devoir d'alerte.
   - Dans un second temps, le modèle a proposé à tort d'inscrire des règles normatives dans `MEMO_EXECUTION_COURTE.md`, qui n'est qu'un mémo d'exécution de prompts validés et ne doit jamais contenir de règles.

#### B. Causes racines diagnostiquées en Phase B (sujets ouverts en attente d'accord)
1. **Bug de l'élément récurrent terminé puis restauré/réactivé qui n'affiche plus ses occurrences virtuelles :**
   - **Cause principale (`recurrenceOriginKey` non nul conservé) :** en V2 (`src/kernel/commandBusRecurrenceHelpers.ts:229-276`, `execMasterCompleteV1`), la clôture d'un maître récurrent crée une copie historique terminée (`historyRec`) qui conserve intactes `facets.recurrences`, mais reçoit **`recurrenceOriginKey = "<seriesId>|<anchorDate>|0"`**, tandis que le maître d'origine (`series.id`) avance sur la date suivante (`recurrenceOriginKey: null`).
   - Lorsque l'utilisateur réactive/restaure ensuite cet élément terminé via la case « Terminé » (`src/renderer/listCompletionHelpers.ts:274-290`), la corbeille (`src/kernel/commandBusBriquesAndTrash.ts:118-126`) ou l'éditeur (`src/renderer/carnetEditorAndNotice.ts:258-280`), **`recurrenceOriginKey` n'est jamais remis à `null`**.
   - Or `src/renderer/listRecurrenceProjection.ts` (`lignes 318, 333, 390`) exige `!rec.recurrenceOriginKey` pour projeter une série active (`isActiveSeries`). L'élément réactivé est donc traité comme une copie/exception matérialisée et ne génère **aucune occurrence virtuelle**.
   - **Cause secondaire (`archivedAtMs` non réinitialisé) :** si l'élément avait été archivé (`archivedAtMs !== null`), la réactivation de `statusCode` ne remet pas `archivedAtMs` à `null`, ce qui bloque également `isSeriesActiveForProjection`.
   - **Risque métier critique (devoir d'alerte) :** si le maître avancé (`series.id`) existe toujours et est toujours actif dans le Carnet, effacer naïvement `recurrenceOriginKey` sur la copie historique réactivée créerait **deux séries récurrentes parallèles** (doublons d'occurrences virtuelles). En V1 (`reference_historique_v1/src/domain/recurrenceEngine.ts:331-360`), la copie terminée perdait sa récurrence (`resetElementRecurrenceToNone`), évitant ce doublon au prix de la perte des définitions sur l'historique.
2. **Absence d'accès direct de l'IA aux données réelles de la preview :**
   - La preview de l'utilisateur stocke sa base SQLite dans l'OPFS local de son propre navigateur ; le Chromium sans tête du conteneur (`playwright-cli`) démarre dans un profil isolé vide sans accès à l'OPFS ni à la session OAuth du navigateur utilisateur. `src/data-engine/diagnosticReport.ts` n'exporte aujourd'hui que des compteurs agrégés sans structure d'enregistrements.
3. **Causes profondes des nombreux écarts V1 / V2 malgré la demande de reprise quasi à l'identique :**
   - (a) Réécriture à partir de spécifications V2 en prose plutôt que par vérification systématique préalable du code V1 dans `/reference_historique_v1/` ;
   - (b) Inversion initiale du modèle métier récurrences lors du portage, figée ensuite par des tests écrits sur le comportement V2 (ex. `Flux 12`) ;
   - (c) Découpage horizontal par couches DAG exécuté sur de multiples chats vierges (modèles hétérogènes sans mémoire continue), laissant des coutures UI/moteur inachevées (`formDraftsStore.ts`, `menuPrefs`, `<button>` vs `<span role="button">`) ;
   - (d) Biais spontané des LLM à « optimiser / réinterpréter » ou à justifier le code V2 existant au lieu de le confronter à la V1 ;
   - (e) Absence initiale d'une grille de parité V1 contraignante distinguant ce qui devait changer pour la modularité (6 compartiments, SQLite-Wasm, HLC/CRDT, `CommandBus`, barre d'actions unique) de ce qui devait rester strictement identique côté comportement utilisateur.

### M.4 Solutions appliquées & règles mises à jour

- **Exécuté et validé en Phase A :**
  - `Option 1B` : éligibilité des 5 statuts ouverts, préservation `D_0` multi-occurrences, quota `count` respectant `businessDaysOnly`, projection virtuelle dans `dateRange`.
  - `Option 2A` : séparation propre `activeElementId` (cible métier/barre d'actions) vs `activeDisplayRecordId` (ligne visuellement active & repliable au 2ᵉ clic).
  - `Option 3A` : bouton compact `36×36` icône crayon `5B` uniquement + infobulle `« Modifier l'élément maître »`.
  - `Option R2` : renforcement de `INSTRUCTIONS_SYSTEME_AI_STUDIO.md` et `REGLES_PROJET.md` (Profil 2 par défaut, devoir d'alerte, 2–3 options numérotées, bandeau de contrôle 1 ligne, intangibilité stricte de `MEMO_EXECUTION_COURTE.md`).
- **Proposé en Phase B (en attente d'arbitrage utilisateur — zéro code modifié) :**
  - **Réactivation récurrente :** `Option 2A` (réactivation intelligente anti-doublon : purge `archivedAtMs`, répromotion automatique si maître absent/clos, sinon modale de choix 3 issues si le maître est encore actif), `Option 2B` (effacement systématique de `recurrenceOriginKey` + `archivedAtMs` avec risque assumé de double série si le maître existe), `Option 2C` (parité stricte V1 : copie historique sans récurrence vs maître clos conservant sa récurrence).
  - **Accès données diagnostic :** `Option 3A` (bouton intégré d'export JSON structurel 100 % anonymisé — zéro texte privé, 100 % métadonnées techniques), `Option 3B` (export `.zip` d'un Carnet de test dédié joint au chat, zéro code), `Option 3C` (copie presse-papiers JSON anonymisé en mode développeur).

### M.5 Vérifications exécutées & preuves factuelles

- **Phase A (clôturée, tout au vert) :**
  - `lint_applet` (`npm run lint`) : **PASS (`0` erreur)**.
  - `npm run check-version` : **PASS (`v2.0.0.0` intacte)**.
  - `npm run build` : **PASS (`dist/assets/index-CyYCP5h-.js` = `463,57 Ko < 500 Ko`, gzip `139,39 Ko`)**.
  - `npm run test:guard` : **PASS (`15/15`, 0 cycle DAG, 0 compaction, plafonds `ARCHITECTURE_MAP.md < 16 Ko` et `ETAT_REPRISE.md < 3 Ko` respectés)**.
  - Suites complètes : `test:domain` (`90/90`), `test:kernel` (`36/36`), `test:storage` (`96/96`), `test:ui` (`246/246`), `test:guard` (`15/15`) = **`483/483` PASS, `0` échec**.
  - E2E Chromium réel (`1280×800` desktop + `390×844` mobile, `playwright-cli close-all` vérifié) : élément `en_attente` générant 85 occurrences virtuelles (`1B`), 1ᵉʳ clic déplie et surligne uniquement l'occurrence virtuelle (`masterActive: null`) avec icône crayon `5B` `36×36` sans libellé (`btnText: ""`, `title`/`aria-label: "Modifier l'élément maître"`, `3A`), 2ᵉ clic replie et efface la surbrillance sur desktop et mobile (`2A`), `0` erreur console, `0` débordement horizontal.
- **Phase B :** contrôle `npm run test:guard` après enrichissement de `COLLECTE_CAPITALISATION.md` (zéro modification de `src/` ni des fichiers de règles).

### M.6 Points de vigilance, écarts de processus observés & pistes d'amélioration

1. **Écart de processus #1 (Tour 1) — Non-application spontanée du Profil 2 et des options numérotées :** l'IA a analysé la demande sans présenter clairement 2–3 options numérotées ni expliciter le devoir d'alerte, déclenchant le rappel utilisateur puis la mise à jour `Option R2`.
2. **Écart de processus #2 (Tour 4) — Proposition erronée de modifier `MEMO_EXECUTION_COURTE.md` :** confusion entre un mémo opérationnel d'exécution de prompts validés et les fichiers de règles normatifs ; corrigé immédiatement après refus utilisateur (seuls `INSTRUCTIONS_SYSTEME_AI_STUDIO.md` et `REGLES_PROJET.md` ont été renforcés).
3. **Interférence `compile_applet` / `test:guard` exécutés en parallèle :** `compile_applet` peut produire un bundle temporaire non minifié (`778 Ko`) qui fait échouer le contrôle `< 500 Ko` de `test:guard` s'ils tournent simultanément ; toujours lancer `npm run build` puis `npm run test:guard` séquentiellement.
4. **Incohérence de cycle de vie entre « conserver `facets.recurrences` sur l'historique terminé » et « bloquer la projection sur `recurrenceOriginKey !== null` » :** dès qu'un choix métier (Lot L) modifie les données conservées à la clôture, il faut auditer **tous les chemins inverses** (réactivation via case à cocher, restauration depuis la corbeille, changement de statut dans l'éditeur, désarchivage).
5. **Opacité des données utilisateur en preview locale :** sans export structurel anonymisé, chaque bug lié aux données réelles oblige à diagnostiquer par hypothèses sur le code au lieu d'observer directement les champs exacts en base.

### M.7 Pistes structurées pour l'Étape 6 — Capitalisation généraliste (`Neon`, Lot M)

*(Compléments sans doublon aux sections §7 et §B.7–§L.7.)*

#### A. Détecteurs mécaniques prioritaires (avec auto-tests synthétiques dans `architectureGuard*.test.ts`)
1. **Test contractuel de symétrie des transitions d'état (« aller-retour ») :** pour tout champ marqueur de cycle de vie posé lors d'une clôture/suppression/archivage (`recurrenceOriginKey`, `archivedAtMs`, `trashedAtMs`, `statusBeforeComplete`), exiger un test unitaire couvrant les 3 chemins inverses (case à cocher, restauration corbeille, édition de statut) afin d'interdire tout état « zombie » (élément redevenu actif mais muet en projection).
2. **Détecteur de parité d'identifiant d'affichage vs identifiant métier dans les bascules de sélection/repliage :** vérifier par test UI systématique que tout élément virtuel ou projeté déplié au 1ᵉʳ clic se replie symétriquement au 2ᵉ clic sur le même déclencheur (desktop et mobile).
3. **Vérification séquentielle de la taille du bundle prod (`dist/`) :** rappeler dans la garde/script que la mesure `< 500 Ko` doit toujours suivre un `npm run build` minifié isolé (jamais en parallèle d'un build de compilation non minifié).

#### B. Règles normatives généralistes candidates (`Test des 3 OUI`, `1–3` phrases max)
1. **Symétrie obligatoire des transitions de cycle de vie (`REGLES_CONCEPTION_DEV.md`) :** toute opération qui altère des marqueurs techniques lors d'une clôture, d'un archivage ou d'une mise à la corbeille (`recurrenceOriginKey`, `archivedAtMs`, `trashedAtMs`) doit définir explicitement le comportement de tous ses chemins inverses (réactivation rapide, restauration corbeille, changement de statut dans l'éditeur) et en vérifier l'absence de doublon métier.
2. **Séparation stricte entre règle normative et mémo opérationnel (`REGLES_PROJET.md`) :** les mémo-guides courts d'exécution (`MEMO_EXECUTION_COURTE.md`) ne portent jamais de règles normatives ; toute évolution de gouvernance s'inscrit uniquement dans les fichiers de règles dédiés après accord explicite de l'utilisateur.
3. **Observabilité anonymisée par conception pour les applications locales (`REGLES_CONCEPTION_DEV.md`) :** dans une application 100 % locale sans serveur central, prévoir un export diagnostique structurel anonymisé (métadonnées techniques intactes, zéro contenu privé) afin de permettre l'analyse exacte des anomalies liées aux données réelles sans compromettre la confidentialité.
