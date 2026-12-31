# Suivi des écarts V1 ➔ V2 & Répartition en 4 Strates

> **Date de création :** `30/12/2026` · **Dernière mise à jour :** `31/12/2026`  
> **Objet :** Cartographie de référence **V1 (`/reference_historique_v1/`) ➔ V2 (`v2.0.0.0+`)** par strate autorisée (`Socle` / `Brique Zéro Trace` / `Template JSON` / `Carnet`), recensement des écarts arbitrés ou ouverts et journal des audits comparatifs (`REGLES_CONCEPTION_DEV.md §2 & §4.2`).

## Table des matières

- **1. Table de correspondance V1 ➔ V2 & Strates autorisées** — *`[Transversal]` Portée : cartographie des domaines V1 ➔ V2, strate légitime (`Socle` / `Brique Zéro Trace` / `Template JSON` / `Carnet`), fichiers cibles et écarts volontaires actés*
- **2. Écarts sur des fonctions déjà présentes en V2** — *Portée : parents WBS, récurrences avancées V1, sélection texte des titres, barre d'actions fixe vs inline, recherche arborescence et brouillons éditeur*
- **3. Fonctionnalités V1 planifiées dans les prochaines tranches V2 *(non traitées maintenant)*** — *Portée : tableau de suivi des tranches `4.2` à `Étape 5` avec colonne commentaires*
- **4. Journal des audits comparatifs & répartition (Lots C-1 à C-6)** — *Portée : suivi des lots d'audit de parité V1 ➔ V2 et d'étanchéité des 4 strates (statut, écarts détectés, arbitrages et clôtures)*
- **5. Autres remarques libres V1 ➔ V2** — *Portée : espace ouvert pour consigner les constats complémentaires sur données V2*

---

## 1. Table de correspondance V1 ➔ V2 & Strates autorisées

*Règle canonique ([`REGLES_CONCEPTION_DEV.md §2 & §4.2`](./REGLES_CONCEPTION_DEV.md)) : la V1 fait foi par défaut ; chaque correctif/évolution réside dans sa strate légitime, sans fuite de Brique désactivée ni codage en dur du Carnet `#1` dans le Socle.*

| Domaine | Fichiers V1 (`/reference_historique_v1/src/`) | Strate V2 légitime | Fichiers V2 (`src/` / `public/`) | Écarts volontaires actés |
| :--- | :--- | :--- | :--- | :--- |
| **En-tête, logo & menu principal** | `ui/views/headerController.ts`, `ui/modals/mainMenuAndPrintModals.ts`, `playfulLogoEscape.ts` | `Socle` | `ui-kit/headerOptionM1*.ts`, `ui-kit/menuDragAndDrop.ts`, `ui-kit/mainMenuDrawer.ts`, `renderer/headerToolbarBuilder.ts` | Ligne 1 figée, clic `#brand-logo` ➔ Ligne 2 (`Option M1`), DnD paresseux (`Option 5A`) |
| **Thèmes, icônes Clay 3D & zoom** | `ui/core/themeAndTypographyUi.ts`, `ui/core/clay3dIcons.ts`, `ui/modals/displaySizesModal.ts`, `styles/01–06*.css` | `Socle` | `theme/{tokens,base,print}.css`, `theme/clay3d*Symbols.ts`, `theme/icons.ts`, `ui-kit/zoomPanelAndPinch.ts` | 4 thèmes CSS natifs, micro-cache `<= 3` clés (`0` `localStorage` métier), icônes scindées |
| **Vue Liste, WBS, tri & DnD** | `ui/views/listAndDailyViews.ts`, `ui/views/surgicalAndProgressiveView.ts`, `domain/hierarchyAndSelection.ts` | `Socle` | `views/list/{index,listView*}.ts`, `renderer/{workspaceRecordsList,hierarchyMoveHelpers}.ts`, `kernel/commandBus*.ts` | Barre d'actions fixe *(en arbitrage `§2.4`)* ; protection WBS stricte sans clôture parent seul (`§2.1`) |
| **Dates civiles, Date principale & jours ouvrés** | `domain/datesAndIdentity.ts`, `ui/modals/settingsAndRefTablesModal.ts` | `Socle` + `Carnet` | `compute/{dateTimeMath,primaryDateMath}.ts`, `ui-kit/modalCarnetBusinessDaysSection.ts` | Date principale configurable par Carnet (`'start'` par défaut), jours chômés/fériés par Carnet |
| **8 Statuts système & Corbeille** | `domain/modulesAndStates.ts`, `ui/modals/etatsManagerModal.ts` | `Socle` *(permanent)* | `kernel/commandBusBriquesAndTrash.ts`, `renderer/listCompletionHelpers.ts`, `data-engine/recordsRepository.ts` | 8 statuts verrouillés permanents hors modules + ajouts libres (`facets.statuts`), Corbeille `preTrashStatus` |
| **Recherche booléenne/Regex & filtres** | `domain/filtersSearchAndSort.ts`, `domain/incrementalViewCache.ts` | `Socle` | `compute/{searchQueryMatcher,searchRegexMatcher,searchAncestorBranches}.ts`, `data-engine/recordsQueryEngine*.ts` | Recherche 3 voies (`FTS5` + AST anti-ReDoS + RAM `vault_scope`), remontée ancêtres WBS (`§2.5`) |
| **Éditeur d'élément, gabarits & brouillons** | `ui/modals/elementEditorAndMediaModal.ts`, `ui/core/formDraftPersistenceUi.ts` | `Socle` *(hôte)* + `Brique Zéro Trace` *(champs)* | `ui-kit/elementEditor*.ts`, `renderer/carnetEditor*.ts`, `data-engine/formDraftsStore.ts` | 6 gabarits, `local_device_kv` (`400 ms` / `14 j`, RAM en `vault_scope`), champs briques injectés à la volée |
| **Rappels & notifications** | `domain/datesAndIdentity.ts`, `pwaManager.ts` | `Socle` | `compute/reminderMath.ts`, `kernel/reminderScheduler.ts`, `ui-kit/notifications.ts` | `setTimeout` unique sans polling, transparence pédagogique `4B` persistante |
| **Carnets, Templates & sélection de modules** | `ui/modals/agendasManagerModal.ts`, `ui/modals/modulesSelectionModal.ts` | `Socle` + `Template JSON` + `Carnet` | `ui-kit/{firstRunScreen,carnetsHubScreen}.ts`, `renderer/templateRegistry.ts`, `templates/01-carnet-echeances.json` | 58 Templates JSON purs (`0` o JS), `enabled_modules` par Carnet, purge `Option B` Zéro Trace |
| **Récurrences avancées & exceptions DnD** | `domain/recurrenceMath.ts`, `domain/recurrenceEngine.ts`, `ui/core/recurrenceBuilderUi.ts` | `Brique Zéro Trace` + moteur pur `Socle` (`compute/`) | `compute/recurrence*.ts`, `briques/recurrences/*.ts`, `kernel/commandBusRecurrenceHelpers.ts`, `renderer/{listRecurrenceProjection,recurrenceExceptionDndHelpers}.ts` | Clôture/réactivation parité V1 (`Option 2C`), réabsorption `J1→J2→J1` en `1 Undo`, zéro fuite si désactivée |
| **Priorités, Durées & Catégories** | `domain/referenceTablesAndSchema.ts`, `ui/modals/settingsAndRefTablesModal.ts` | `Brique Zéro Trace` | `briques/{priorites,durees,categories}/*.ts`, `ui-kit/carnetCategoriesManager.ts` | Multi-instanciation uniforme `<briqueId>:<uuidv7>` (`categories`), purge physique `Option B` |
| **Planification / Capacité (Brique A)** | *100 % nouveau V2* | `Brique Zéro Trace` | `briques/planification-capacite/*.ts` | Calcul sur date civile locale `YYYY-MM-DD`, isolation Zéro Trace |
| **Dédoublonnage & Entités interactives** | *100 % nouveau V2* | `Socle` (`alwaysActive` paresseux) | `compute/{deduplicationEngine,interactiveEntitiesDetector,vcard30Builder,shareChannels}.ts`, `briques/{deduplication,interactive-entities}/*.ts` | Chargement `import()` paresseux, `1 Undo`, liste blanche URI stricte, garde `vault_scope` |
| **Magasin, DeltaSync, SAF & Google Drive** | `storage/connection/*.ts`, `storage/ioAndSync/*.ts`, `domain/syncConflictArbitration.ts`, `ui/core/persistenceAndSyncUi.ts` | `Socle` (`data-engine/`) | `data-engine/{opfsSahpoolDriver,deltaSync*,hlcFieldMerger,safLocal*,googleDrive*,powerGovernor}.ts`, `kernel/deviceProfileManager.ts` | SQLite-Wasm `opfs-sahpool` + CRDT HLC + `.pack`/`deltas`, `Solution 2`, 6 règles SAF |
| **Sauvegardes `.zip`, CSV & exports** | `zipLocalSync.ts`, `autonomousEngines.ts`, `ui/core/backupImportExportUi.ts` | `Socle` (`compute/` + `data-engine/`) | `compute/zipEngine.ts`, `data-engine/backupZip*.ts`, `renderer/shellBackupHelpers.ts` | `.zip` double couche (`data/*.jsonl` + `lecture_humaine/*.csv` + `medias/` `SHA-256`), Fusion intelligente défaut |
| **États personnalisés** | `domain/modulesAndStates.ts`, `ui/modals/etatsManagerModal.ts` | `Brique Zéro Trace` *(Tranche `4.2`)* | *Prévu `src/briques/etats-personnalises/`* | Multi-instance (`Option M1`), distinct des 8 statuts système permanents |
| **Vues Calendriers (Jour/Semaine/Mois/Année)** | `ui/views/calendarViews.ts`, `ui/views/calendarZoomAndTouchTooltips.ts` | `Socle` (`ViewPlugin` paresseux — `4.3a`) | *Prévu `src/views/calendar/`* | Chargement `import()` à la demande, déchargement mémoire `0 ms` (`Option A-Mémoire`) |
| **Coffre-fort, Migration V1, `.ics`, Impression/Tableur & Archivage** | `storage/vault/credentialVault.ts`, `excelSync.ts`, `googleSheetsSync.ts`, `domain/spreadsheetAdvancedEngine.ts`, `ui/core/printAndSpreadsheetUi.ts` | `Socle` / `Brique Zéro Trace` / `Template #1` *(`4.4`–`5`)* | *Prévu `carnet1LegacyMigrator.ts`, `briques/tableur-impression-html/`, `compute/` (`AES-GCM`, `.ics`)* | Migration V1 isolée au Template `#1`, zéro `jsPDF` (HTML autonome), Code Maître `HKDF` |
| **PWA hors-ligne, Mode d'emploi & Notices** | `pwaManager.ts`, `userManualHtml.ts` | `Socle` + `Template JSON` *(notices)* | `public/sw.js`, `public/manifest.webmanifest`, `public/docs/*.html`, `vite.config.ts` | Zéro `COOP/COEP`, `base: './'`, précache récursif `docs/**/*.html`, 4 thèmes WCAG AA |

---

## 2. Écarts sur des fonctions déjà présentes en V2

### 2.1. Clôture, suppression et archivage d'un parent WBS ayant des sous-éléments actifs
- **V1 :** blocage strict tant qu'au moins un sous-élément est encore actif.
- **V2 initiale :** ouvrait une modale de choix (*« Terminer toute la branche »*, *« Terminer le parent seul »* ou *« Annuler »*).
- **Décision retenue (implémentée) :** supprimer *« Terminer le parent seul »* — un parent ne peut jamais être `Terminé`, `Supprimé`, `Archivé` ou `Archivable` tant que tous ses enfants ne le sont pas (seuls *« Toute la branche »* ou *« Annuler »* sont autorisés).
- **Vos commentaires :**
  > *(À compléter si besoin)*

### 2.2. Règles de récurrence avancées (multi-occurrences par jour, multi-semaines, multi-mois, jours fériés)
- **V1 :** gère plusieurs occurrences sur une même journée (ex. *3 fois par jour*), la sélection multi-semaines du mois / multi-mois et une liste configurable de jours fériés.
- **V2 initiale :** gérait `quotidienne / hebdomadaire / mensuelle (jour fixe ou Nᵉ jour de semaine) / annuelle`, l'intervalle, les `jours ouvrés (lun-ven)` et 4 limites de fin.
- **Décision retenue (implémentée) :** étendre le moteur et l'éditeur V2 pour intégrer toutes les possibilités de la V1 (+ parité V1 de clôture/réactivation `Option 2C`).
- **Vos commentaires :**
  > *(À compléter si besoin)*

### 2.3. Sélection du texte d'un titre à la souris dans la Vue Liste
- **V1 :** le titre est un `<span>` / `<strong>`, permettant de surligner et copier librement un mot à la souris.
- **V2 initiale :** le titre était un `<button>`, ce qui empêchait la sélection glissée dans Chromium.
- **Décision retenue (implémentée) :** revenir à un élément texte cliquable (`<span role="button">`) comme en V1.
- **Vos commentaires :**
  > *(À compléter si besoin)*

### 2.4. Boutons d'actions par ligne vs barre d'actions unique fixe
- **V1 :** chaque carte dépliée affiche sa propre rangée de boutons (*Monter, Descendre, + Sous-élément, Modifier, Transférer, Supprimer*).
- **V2 actuelle :** choix de conception d'une **barre d'actions unique fixe** en haut de vue (et réordonnancement par glisser-déposer ou `Alt+↑/↓`).
- **Statut :** *En attente de votre arbitrage (non traité dans le chantier immédiat).*
- **Vos commentaires :**
  > *(Ajoutez ici vos remarques ou souhaits d'ajustement)*

### 2.5. Recherche sur arborescence (ancêtres WBS) & brouillons automatiques de l'éditeur
- **V1 :** la recherche isole et déplie automatiquement les ancêtres WBS d'un sous-élément trouvé, et l'éditeur sauvegarde/reprend automatiquement un brouillon en cas de fermeture accidentelle.
- **V2 initiale :** recherche booléenne/regex et magasin de brouillons présents côté moteur, mais câblage UI incomplet par rapport à la V1.
- **Décision retenue (implémentée) :** aligner l'auto-dépliage d'ancêtres en recherche et la sauvegarde/reprise automatique de brouillon d'éditeur sur la V1.
- **Vos commentaires :**
  > *(À compléter si besoin)*

---

## 3. Fonctionnalités V1 planifiées dans les prochaines tranches V2 *(non traitées maintenant)*

| Fonctionnalité V1 | Tranche V2 prévue | Vos commentaires |
| :--- | :--- | :--- |
| États personnalisés | `4.2` | |
| 4 Vues Calendriers (*Jour, Semaine, Mois, Année*) | `4.3a` | |
| Migration automatique `V1 ➔ V2` | `4.5` | |
| Passerelle `.ics` (import / export) | `4.6` | |
| Vues *Kanban, Galerie, Tableau* | `4.7` | |
| Archivage hybride complet | `4.8` | |
| Couleurs personnalisées par thème des occurrences récurrentes | `Étape 5` | |

---

## 4. Journal des audits comparatifs & répartition (Lots C-1 à C-6)

*Suivi des contrôles par exception **`V1 de référence ➔ Code V2`** et **`Répartition Socle / Briques Zéro Trace / Templates / Carnets`** (`GABARITS_AUDITS.md §1`).*

| Lot | Périmètre audité (V1 ➔ V2 & 4 Strates) | Statut | Date | Écarts / fuites détectés | Arbitrage & Clôture |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`C-1`** | *En-tête, Menu, Thèmes, Clay 3D, Zoom & Préférences* | `Planifié` | — | — | — |
| **`C-2`** | *Vue Liste, WBS, Sélection, Tri, Recherche & DnD* | `Planifié` | — | — | — |
| **`C-3`** | *Éditeur d'élément, Gabarits, Brouillons & Statuts/Corbeille* | `Planifié` | — | — | — |
| **`C-4`** | *Récurrences avancées, Dates civiles, Jours ouvrés & Exceptions DnD* | `Planifié` | — | — | — |
| **`C-5`** | *Briques optionnelles `#1` (`priorites`, `durees`, `categories`, `planification-capacite`) & étanchéité Zéro Trace / hors Carnet `#1`* | `Planifié` | — | — | — |
| **`C-6`** | *Stockage OPFS/SQLite, DeltaSync, SAF, Google Drive, `.zip`/CSV & PWA* | `Planifié` | — | — | — |

---

## 5. Autres remarques libres V1 ➔ V2

> *(Ajoutez ici tout autre écart constaté lors de vos tests sur vos données V2)*
