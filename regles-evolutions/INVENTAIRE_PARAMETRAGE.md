# Inventaire et Plan de Découplage des Éléments Codés en Dur vers le Registre des Paramètres (Magasin Canonique `spaces`)

> **Cadre méthodologique :** Ce document consigne l'inventaire exhaustif et ordonné de tous les comportements, seuils, quotas, vues initiales et formats historiquement codés en dur ou confinés dans le stockage local du navigateur (`localStorage`), avec leur plan de migration progressive vers les structures déclaratives unifiées du Magasin Canonique `spaces` (configuration du Carnet & `app_global_preferences`, *ex-`AppState.parametres`*, **validé et verrouillé en Phase 2**).
> **Principe de non-régression & transplantation chirurgicale :** Chaque paramètre dispose d'une valeur de repli défensive garantissant 100 % de rétrocompatibilité descendante avec les anciens fichiers v1. Les colonnes d'origine référencent précisément les modules sources dans `/reference_historique_v1/`.

---

## Table des matières

- **1. Synthèse des Bénéfices Métier & Techniques** — *Portée : portabilité multi-appareils dans `spaces` (configuration du Carnet & `app_global_preferences`), spécialisation par archétype et intégrité de schéma*
- **2. Inventaire Exhaustif par Domaine Fonctionnel** — *Portée : les 31 réglages (32 clés) historiquement codés en dur ou en stockage navigateur local et leur clé cible*
  - 2.1. Création d'éléments & Valeurs par défaut — *Portée : priorité, statut, responsable, durée prévue et limites/résolution des médias*
  - 2.2. Vues, Navigation & Démarrage — *Portée : vue initiale, masquage terminés/récurrences, glisser-déposer et dépliage WBS*
  - 2.3. Gestion Temporelle & Calendriers — *Portée : plage horaire de journée, pas des créneaux et capacité journalière*
  - 2.4. Impression & Exports HTML autonomes / Tableurs — *Portée : format papier, orientation, marges, contenu imprimable et tableur par défaut*
  - 2.5. Stockage, Synchronisation & Sécurité — *Portée : dossier racine Drive/SAF, rotation `.zip`, fréquence synchro et itérations de chiffrement*
  - 2.6. Règles Métier & Généralisation aux Carnets Universels (`58` modèles / `E.1` à `E.8`) — *Portée : devise, calcul d'intérêts, barème kilométrique et report automatique des éléments échus*
- **3. Plan d'Intégration, Stockage Cible (4 Portées) & Respect des Plafonds** — *`[Transversal]` Portée : rattachement modale Paramètres, ventilation vers `spaces` (configuration du Carnet & `app_global_preferences`, `ARCHITECTURE_TECHNIQUE §2`) et normalisation défensive*

---

## 1. Synthèse des Bénéfices Métier & Techniques

1. **Portabilité intégrale multi-appareils :** Lors du partage, de l'export ou de la synchronisation d'un Carnet *(ex-agenda)* sur smartphone, tablette ou PC via Google Drive, OneDrive ou SAF Android, tous les réglages opérationnels (vue de démarrage, format d'impression, filtres d'ouverture) suivent désormais le Carnet dans `spaces` plutôt que d'être confinés au `localStorage` du navigateur d'origine.
2. **Spécialisation par archétype (`58` Carnets, [`SPECIFICATIONS_FONCTIONNELLES §1`](./SPECIFICATIONS_FONCTIONNELLES.md)) :** Un Carnet « Chantiers / Projets », « Vacances entre amis », « Livre des comptes » ou « RDV clientèle » adopte ses valeurs par défaut adaptées (durée de créneau, vue d'ouverture, devise, quotas de médias).
3. **Sécurité et intégrité :** Les paramètres font partie du schéma validé et normalisé (`/reference_historique_v1/src/domain/filtersSearchAndSort.ts` en `v1` et `spaces` — configuration du Carnet & `app_global_preferences` — en cible `v2`), évitant les pertes de préférences lors du vidage des caches navigateur.

---

## 2. Inventaire Exhaustif par Domaine Fonctionnel

> **Correspondance des noms de clés (`v1 snake_case` ➔ `v2 TypeScript camelCase`) :** les tableaux ci-dessous conservent les noms conceptuels historiques en `snake_case` pour faciliter la reprise `v1 ➔ v2` (`carnet1LegacyMigrator.ts`). Dans le code TypeScript `v2` (`src/renderer/shellCarnetSettingsMapper.ts` et `src/contracts/store.ts`), ces réglages sont persistés en `camelCase` dans `spaces.payload` (par exemple : `defaultPriority`, `defaultStatus`, `defaultDurationMinutes`, `maxMediaPerElement`, `maxMediaFileSizeMb`, `defaultViewId`, `hideCompletedByDefault`, `hideArchivableByDefault`, `hideRecurrencesByDefault`, `dayStartHour`, `dayEndHour`, `slotStepMinutes`, `printPaperFormat`, `printOrientation`, `printMarginsMm`, `defaultSpreadsheetFormat`, `rootFolderName`, `maxLocalBackups`, `syncHeartbeatSeconds`, `currencySymbol`, `currencyPosition`, `autoReportOverdueToToday`).

### 2.1. Création d'éléments & Valeurs par défaut

| Élément à découpler | Origine historique (`/reference_historique_v1/...`) | Valeur historique codée en dur | Clé cible conceptuelle (`v2` TypeScript) | Valeur par défaut & Bénéfice de paramétrage |
| :--- | :--- | :--- | :--- | :--- |
| **Priorité par défaut** | `src/ui/modals/elementEditorAndMediaModal.ts` (l. 2058) | `'Normale'` | `default_element_priorite` (`defaultPriority`) | En base SQLite (`records.priority_code`), la valeur par défaut neutre est `NULL` (*Non prioritaire*) ; le Template `#1` applique `'normale'` dès que la brique `priorites` est active. Permet aux Carnets d'urgences de créer directement en `Important` ou `Urgent`. |
| **Statut par défaut** | `src/ui/modals/elementEditorAndMediaModal.ts` (l. 2060) | `'Activé'` (`'Nouveau'` au micro) | `default_element_statut` (`defaultStatus`) | `'Activé'` (`'active'` en code, `'Nouveau'` en dictée vocale ; l'ancien libellé `'Active'` est migré sans perte). |
| **Responsable par défaut** | `src/ui/modals/elementEditorAndMediaModal.ts` (l. 2039) | `personnes[0].id` (`1`) | `default_responsable_id` (`UUIDv7 \| null`) | En `v2`, référence nullable par identifiant `UUIDv7` vers les `2` Annuaires partagés (`null` par défaut ; l'ancien entier `1` est converti lors de la migration `v1 ➔ v2`). |
| **Durée prévue par défaut** | `src/ui/modals/elementEditorAndMediaModal.ts` (l. 2065) | `0 min` | `default_duree_prevue_minutes` (`defaultDurationMinutes`) | `0` ou `30` min selon le gabarit de Carnet (configurable : 15, 30, 60 min pour les Carnets de rendez-vous ou consultations). |
| **Plafond maximal de médias** | `src/domain/referenceTablesAndSchema.ts` (l. 41) | `3` (`MAX_MEDIA_ITEMS`) | `max_medias_par_element` (`maxMediaPerElement`) | `3` à `10` selon l'archétype (extensible pour le suivi de chantiers, inventaires ou fiches techniques). |
| **Poids maximal de fichier média** | `src/ui/modals/elementEditorAndMediaModal.ts` (l. 1380 & 1396) | Audio `4.5 Mo`, Image/PDF `15 Mo` | `max_media_file_size_mo` (`maxMediaFileSizeMb`) | Plafond dur **`25 Mo`** en `v2` avec alerte douce au-delà de **`10 Mo`** (aligné avec `REGLES_CONCEPTION_DEV.md §3` et `ARCHITECTURE_TECHNIQUE.md §12.8`). Permet de brider plus bas pour économiser la mémoire mobile. |
| **Résolution des vignettes d'images** | `src/ui/modals/elementEditorAndMediaModal.ts` (l. 1302) | `320 px` max | `media_thumbnail_resolution` | `320` px. Permet d'arbitrer entre netteté visuelle et compacité de l'espace de stockage. |

---

### 2.2. Vues, Navigation & Démarrage

| Élément à découpler | Origine historique (`/reference_historique_v1/...`) | Valeur historique | Clé cible proposée dans `Parametres` (`spaces`) | Valeur par défaut & Bénéfice de paramétrage |
| :--- | :--- | :--- | :--- | :--- |
| **Vue par défaut à l'ouverture** | `localStorage` (`agenda_v162_active_view`) | Repli `'list_succinct'` | `vue_par_defaut` | `'list_succinct'`. Permet à un agenda de rendez-vous de s'ouvrir en vue mensuelle ou hebdomadaire, et un carnet de notes en vue liste. |
| **Masquage initial des terminés** | `src/ui/core/appStateStore.ts` (l. 773) | `true` en dur | `hide_completed_par_defaut` | `true`. Définit si le Carnet s'ouvre en masquant les éléments `Terminé` ou en les affichant. |
| **Masquage initial des archivables** | *Nouveau Socle `v2` (Arbitrage `n°22`)* | — | `hide_archivable_par_defaut` | `true`. Masquage par défaut des éléments `Archivable`, **indépendant** de `Terminé` (affichage, comptabilisation et sélection en lot pilotés séparément). |
| **Affichage initial des récurrences** | `localStorage` (`STORAGE_KEY_HIDE_OCCURRENCES`) | Stockage local navigateur | `hide_recurrences_par_defaut` | `false`. Permet de choisir si les occurrences futures récurrentes sont affichées d'office ou épurées au démarrage. |
| **Verrouillage du glisser-déposer hiérarchique** | `localStorage` (`STORAGE_KEY_DND_NESTING = 'locked'`) | Stockage local navigateur | `allow_dnd_nesting_par_defaut` | `false` (verrouillé). Sécurise ou autorise la réorganisation WBS parent/enfant selon la sensibilité de l'agenda. |
| **Niveau initial de dépliage WBS** | `src/ui/core/appStateStore.ts` | Tous repliés | `depliage_wbs_par_defaut` | `'replie'` (options : `'replie'`, `'niveau_1'`, `'tout_deplie'`) pour embrasser d'un coup d'œil l'ensemble d'un projet. |

---

### 2.3. Gestion Temporelle & Calendriers

| Élément à découpler | Origine historique (`/reference_historique_v1/...`) | Valeur historique codée en dur | Clé cible proposée dans `Parametres` (`spaces`) | Valeur par défaut & Bénéfice de paramétrage |
| :--- | :--- | :--- | :--- | :--- |
| **Heure de début de la journée** | `src/ui/views/calendarViews.ts` | `08:00` | `heure_debut_journee` | `'08:00'`. Adaptable aux horaires réels (ex. travail de nuit, restauration, commerces matinaux). |
| **Heure de fin de la journée** | `src/ui/views/calendarViews.ts` | `20:00` | `heure_fin_journee` | `'20:00'`. Évite d'afficher des plages horaires inutiles sur les vues de planning. |
| **Granularité / Pas horaire des créneaux** | `src/ui/views/calendarViews.ts` | Fixe (30 / 60 min) | `pas_creneau_minutes` | `30` min (options : 15, 30, 60 min selon la précision requise). |
| **Exclusion des terminés dans la capacité max** | `src/domain/filtersSearchAndSort.ts` | Éléments terminés toujours comptabilisés | `exclure_termines_capacite_jour` | `false`. Permet de ne pas déclencher d'alerte visuelle de surcharge si les éléments du jour sont déjà terminés. |

---

### 2.4. Impression & Exports HTML autonomes / Tableurs

| Élément à découpler | Origine historique (`/reference_historique_v1/...`) | Valeur historique codée en dur | Clé cible proposée dans `Parametres` (`spaces`) | Valeur par défaut & Bénéfice de paramétrage |
| :--- | :--- | :--- | :--- | :--- |
| **Format papier d'impression** | `src/ui/core/printAndSpreadsheetUi.ts` (l. 1332) | `A4` | `print_format_papier` | `'A4'`. Prise en charge des standards internationaux (`'A4'`, `'Letter'`, `'Legal'`). |
| **Orientation de l'impression** | `src/ui/core/printAndSpreadsheetUi.ts` (l. 1332) | `portrait` | `print_orientation` | `'portrait'`. Permet de basculer en mode paysage (`'landscape'`) pour imprimer lisiblement les plannings larges. |
| **Marges de page** | `src/ui/core/printAndSpreadsheetUi.ts` (l. 1332) | `10mm` | `print_marges_mm` | `10` mm (ajustable de 5 mm pour compacité à 15 mm pour reliure). |
| **Options de contenu imprimable** | `src/ui/core/printAndSpreadsheetUi.ts` | Gabarit fixe | `print_inclure_photos`, `print_inclure_notes_longues` | `true`. Permet d'imprimer des fiches allégées et économes en encre. |
| **Format d'export tableur par défaut** | `src/ui/core/printAndSpreadsheetUi.ts` (l. 1592) | `.xlsx` | `default_spreadsheet_format` | `'xlsx'` (options : `'xlsx'` ou `'csv'`). |

---

### 2.5. Stockage, Synchronisation & Sécurité

| Élément à découpler | Origine historique (`/reference_historique_v1/...`) | Valeur historique codée en dur | Clé cible proposée dans `Parametres` (`spaces`) | Valeur par défaut & Bénéfice de paramétrage |
| :--- | :--- | :--- | :--- | :--- |
| **Dossier racine virtuel Drive / SAF** | `src/storage/connection/storageTypesAndSession.ts` | `'Mes-agendas_autonomes'` (v1) | `root_folder_name` | `'Cami-le-Carmalin'` (par défaut v2, Option B validée, avec détection automatique en lecture seule de l'ancien dossier `'Mes-agendas_autonomes'` à la migration `v1` ; personnalisable par l'utilisateur). |
| **Rotation des sauvegardes locales `.zip`** | `src/ui/core/backupImportExportUi.ts` | Seuil fixe (10) | `max_local_backups` | `10` archives de secours en rotation sur le stockage interne. |
| **Fréquence du heartbeat distant** | `src/storage/ioAndSync/storageSyncEngine.ts` | Fixe (60 s) | `remote_sync_heartbeat_secondes` | `60` secondes. Espaçable pour ménager la batterie mobile et le forfait data hors Wi-Fi. |
| **Itérations PBKDF2 du coffre-fort** | `src/storage/vault/credentialVault.ts` | `100 000` (PIN) / `10 000` (rapide) | `vault_pbkdf2_iterations` | `100000`. Permet d'adapter l'effort cryptographique sur les appareils mobiles plus anciens. |

---

### 2.6. Règles Métier & Généralisation aux Carnets Universels (`58` modèles / `E.1` à `E.8`)

| Élément à découpler | Origine historique (`/reference_historique_v1/...`) | Valeur historique codée en dur | Clé cible proposée dans `Parametres` (`spaces`) | Valeur par défaut & Bénéfice de paramétrage |
| :--- | :--- | :--- | :--- | :--- |
| **Symbole de la devise monétaire** | Gabarits d'affichage & Livre des comptes v1 | `€` | `devise_symbole` | `'€'`. Indispensable pour gérer d'autres monnaies (`'$'`, `'CHF'`, `'£'`, `'CAD'`). |
| **Position du symbole monétaire** | Gabarits d'affichage v1 | `'après'` (12,50 €) | `devise_position` | `'apres'` (options : `'avant'` comme `$12.50` ou `'apres'`). |
| **Base de calcul des intérêts (prêts/dettes)** | Formules financières v1 | `365 jours` | `base_calcul_interets` | `'365_exact'` (options : `'365_exact'` ou `'360_commercial'`). |
| **Barème kilométrique (apports en nature)** | Comptes entre amis v1 | Valeur type | `bareme_km_apport_nature` | `0.45` €/km. Ajustable selon le barème officiel ou l'accord du groupe. |
| **Report automatique des éléments échus** | Logique de date v1 | Inexistant (reste en retard) | `auto_report_echus_a_aujourdhui` | `false`. Déplace automatiquement à la date du jour les éléments non réalisés lors de l'ouverture. |

---

## 3. Plan d'Intégration, Stockage Cible (4 Portées) & Respect des Plafonds

- **Séparation native en 4 Modales dédiées par portée *(fin de la « méga-modale Paramètres » unique de la v1)* :**
  En référence historique `v1`, ces contrôles étaient regroupés dans les 6 sections de l'unique modale `/reference_historique_v1/src/ui/modals/settingsAndRefTablesModal.ts`. Dès le Socle `v2` (`Atelier 2A` / `Tranche 3.1`), l'interface générée par `src/ui-kit/` et `UniversalRenderer` sépare strictement les paramètres selon **4 portées et 4 modales dédiées** :
  1. **Portée Application globale** *(synchronisée multi-appareils — `spaces`, `kind = 'app_global_preferences'`)* ➔ **Modale « Préférences générales & Synchronisation »** : thème actif, personnalisations `Lot E.2.2`, dossier racine Drive/SAF (`'Cami-le-Carmalin'`), heartbeat de synchro, rotation `.zip` (`cami_v2_backup_*.zip`) et itérations PBKDF2 (`§2.5`).
  2. **Portée Appareil courant** *(locale à cet appareil, jamais écrasée par un autre format d'écran lors d'une synchro)* ➔ **Modale « Réglages de cet appareil & Diagnostic »** : densité tactile/affichage (smartphone/tablette/PC), agrandissement dissocié, affichage des libellés, connexion dossier local/SAF propre à cet appareil, consentements capteurs par appareil et mini-écran *État technique & Diagnostic local*.
  3. **Portée Carnet actif** *(`spaces`, `kind = 'carnet'`)* ➔ **Modale « Réglages du Carnet »** : valeurs par défaut d'élément (`§2.1`), vues/démarrage (`§2.2`, dont `hide_completed_par_defaut` et `hide_archivable_par_defaut` indépendants), plages horaires (`§2.3`), mise en page d'impression/export (`§2.4`), options métier (`§2.6`), 8 Statuts système et `Sélection de modules`.
  4. **Portée Transversale partagée** *(`spaces`, `kind = 'shared_catalog'` + `records` `owner_carnet_id IS NULL`)* ➔ **Modale « Référentiels partagés »** : les **`2` Annuaires partagés** (*Personnes physiques* et *Personnes morales*, avec champ `email` en dur), le futur onglet *Ressources partagées* (`Étape 5`) ainsi que les listes, rôles et tables partagées inter-Carnets.
- **Normalisation défensive & Ventilation `v1 ➔ v2` :**
  Chaque paramètre dispose d'un parseur défensif (transplanté depuis `/reference_historique_v1/src/domain/filtersSearchAndSort.ts` vers `src/data-engine/`). Lors de la reprise d'une archive `v1` (`carnet1LegacyMigrator.ts`, `Tranche 4.5`), les anciens réglages `AppState.parametres` v1 sont automatiquement ventilés sans perte vers leur portée cible v2 (global, appareil ou Carnet `#1`).
