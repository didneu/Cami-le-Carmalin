# Suivi Anti-Interruption — Session `4.0.7` (`I` seul : Angles morts multi-domaines)

> **STATUT DE LA SESSION :** `EN_COURS` *(démarrée le `20/12/2026`, `v2.0.0.0` inchangée, 100 % documentation / architecture, **0 modification de `src/`**)*
> **RÈGLE ANTI-INTERRUPTION :** Ce journal est mis à jour **immédiatement après chaque point validé** (`[x]`) avec la décision exacte retenue par le développeur. En cas d'interruption brutale ou de compaction, ouvrir un **chat vierge (`Neon`)** et copier-coller le bloc de reprise en `§4` : l'IA reprend exactement au point `[>]` sans rien perdre ni répéter.
> **CLÔTURE PRÉVUE :** Une fois `I.1`–`I.N` arbitrés, le résumé consolidé validé et toutes les décisions reportées dans les documents canoniques (`REGLES_CONCEPTION_DEV.md`, `REGLES_UI.md`, `ANNEXE_2_ARCHITECTURE_TECHNIQUE.md`, `Strategie`, `Inventaire`, `Reflexion`), ce fichier temporaire sera marqué `✅ CLÔTURÉ & INTÉGRÉ` (ou supprimé selon choix) et `/REPRISE_TRAVAIL.md` repassera à `INACTIF`.

---

## Table des matières

- **1. État d'avancement de la Session `4.0.7` (`I.1`–`I.13`)** — *Statut instantané de l'étape courante et checklist complète des angles morts détectés*
- **2. Liste des angles morts détectés par domaine (Audit réel `src/` + contre-vérification `4.0.1–4.0.6`)** — *Détail factuel de chaque point avant arbitrage « Un à la fois »*
- **3. Journal des arbitrages validés (Source de vérité de reprise)** — *Décisions figées point par point avec options retenues et cibles documentaires/code (`4.1–4.6`)*
- **4. Protocole de reprise instantanée en chat vierge** — *Message prêt à copier-coller en cas d'interruption ou de saturation de contexte*

---

## 1. État d'avancement de la Session `4.0.7` (`I.1`–`I.13`)

- **Étape courante :** `[>]` **Validation de la liste complète des angles morts (`I.1`–`I.13`) par le développeur** *(avant démarrage du cycle « Un à la fois »)*.
- **Checklist de progression :**
  - `[ ]` **Validation de la liste `I.1`–`I.13`** *(ajouts, retraits ou fusions éventuels)*
  - `[ ]` **`I.1`** — `priority_code` (`Faible`, `NULL`, `Critique` dynamique, personnalisées) & migration SQLite `user_version 1 ➔ 2`
  - `[ ]` **`I.2`** — Espace canonique de `description` (`Choix D1`), `notes` et facettes cœur protégées (`facets.core`, `facets.statuts`, `facets.priorites`)
  - `[ ]` **`I.3`** — Extension `PaginatedRecordsQuery` (tris, plages de dates, filtres) & recherche Booléenne/Regex + `vault_scope` en RAM
  - `[ ]` **`I.4`** — Contrat `BriquePlugin` & `CommandBus` pour multi-instanciation `Option M1` (`instanceId`), `canArchiveRecords()` & anti-purge `alwaysActive`
  - `[ ]` **`I.5`** — Harmonisation des identifiants `EntitlementGate` (`template:01-carnet-echeances`, vues anglaises, briques & gratuité `#1`)
  - `[ ]` **`I.6`** — `record.trash` / `record.restore` (statut pré-corbeille & parent en corbeille), `propagate_wbs` (`Archivable`) & `shiftIsoLocal` DST
  - `[ ]` **`I.7`** — Moteur `execRecurrenceStep` (lookup indexé, stripping règle sur occurrence détachée, `statusBeforeComplete`, WBS)
  - `[ ]` **`I.8`** — Comportement réel des rappels multiples (`reminders_json`) en PWA Web `Étape 4` (notification session, acquittement/snooze, ancrage)
  - `[ ]` **`I.9`** — Correctifs CRDT/`HLC` `DeltaSync` avant `4.1` (patch différentiel, fusion Niveau 2 `device_profiles`/`acl`, appareil hors-ligne `> 180` j)
  - `[ ]` **`I.10`** — Contrat complet `.zip` intégral (`device_preferences.json`, `medias/`/`sha256_medias`, `corbeille.csv`, `remote_stub`) & Archivage Hybride (`C.7` liens/désarchivage)
  - `[ ]` **`I.11`** — Contre-vérification `4.0.3` (`interactive-entities` anti-faux-positifs, `vault_scope` presse-papiers, `sms:` iOS/Android) & `ics_uid` `4.6`
  - `[ ]` **`I.12`** — Migration `v1 ➔ v2` (`carnet1LegacyMigrator.ts`) : agendas PIN `v1`, correspondance statuts/priorités, médias `IndexedDB` & idempotence anti-duplication
  - `[ ]` **`I.13`** — Scissions préventives (`> 400–450` l. Étape 3), accessibilité/tactile `4.1` & stratégie de tests `Étape 4` (`NodeSqlite`, SAF/Drive simulé, `Fixture d'Or`)
  - `[ ]` **Synthèse consolidée `4.0.7` ➔ Accord final ➔ Mise à jour docs canoniques + `npm run test:guard` ➔ Clôture `4.0.7`**

---

## 2. Liste des angles morts détectés par domaine (Audit réel `src/` + contre-vérification `4.0.1–4.0.6`)

### Domaine 1 — Données, Schéma SQLite, Requêtes & Recherche (`src/data-engine/`, `src/contracts/`)
- **`I.1` — `priority_code` & migration SQLite `user_version 1 ➔ 2` :** dans `src/data-engine/schemaDdl.ts:44–45`, `priority_code` est `TEXT NOT NULL DEFAULT 'normale' CHECK (priority_code IN ('normale','important','urgent','critique','super'))` ; `'faible'` manque, `NULL` est interdit, `recordMappers.ts:125` cast en `String(...)` (`"null"`), `KNOWN_NULLABLE_SCHEMA_KEYS` (`recordsRepository.ts:210`, `syncJournalWriter.ts:62`) ignore `'priorityCode'`, et `backupZipExporter/Importer` ne gèrent ni `'faible'` ni `null` ni les priorités personnalisées. De plus, SQLite exige une recréation de table pour assouplir un `CHECK`.
- **`I.2` — Emplacement canonique de `description` (`Choix D1`), `notes` & facettes protégées :** la table `records` n'a pas de colonne SQL `description` ni `notes`, tandis que `syncJournalWriter.ts:41` traite `['notes', 'description']` comme champs texte long dans `facets.*`. Il faut verrouiller les espaces réservés canoniques (`facets.core.{description,notes}`, `facets.statuts`, `facets.priorites`) et interdire leur suppression par `purgeBriqueFacetZeroTrace`.
- **`I.3` — Requêtes `PaginatedRecordsQuery` & recherche Booléenne/Regex / `vault_scope` :** `src/contracts/workers.ts:42–52` ne propose ni `sortBy`/`sortDir`, ni plage de dates (`dateFrom`/`dateTo`), ni filtre priorité/catégorie/facette, ni `excludeStatuses` (indispensable pour masquer `termine`/`archivable` sans exclure des statuts personnalisés). `recordsRepository.ts:300–307` ne fait qu'un `FTS5 MATCH` simple et saute `vault_scope IS NOT NULL` : il faut cadrer l'exécution de la recherche Booléenne/Regex (anti-ReDoS) et la recherche en RAM dans les Carnets chiffrés déverrouillés.

### Domaine 2 — Architecture Briques, Multi-Instanciation `Option M1` & `EntitlementGate` (`src/contracts/`, `src/kernel/`)
- **`I.4` — Contrat `BriquePlugin` & `CommandBus` pour `Option M1` (`instanceId`) :** `src/contracts/plugins.ts:89–109` et `src/kernel/commandBus.ts:328–343` manipulent uniquement `briqueId`, sans `allowMultipleInstances?`, sans `canArchiveRecords?()`, et sans `instanceId = '<briqueId>:<uuidv7>'` dans `mount`/`purgeZeroTrace`. Dans `recordsRepository.ts:426`, `field_key LIKE '${briqueId}:%'` effacerait toutes les instances d'une même brique si appelé sans `instanceId` ; en outre, `brique.purge_zero_trace` ne bloque pas encore la purge d'une brique `alwaysActive` ou d'une facette réservée.
- **`I.5` — Désalignement silencieux des identifiants `EntitlementGate` :** `src/kernel/entitlementGate.ts:26–41` vérifie `'template:1'` (alors que `normalizeTemplateCapability('01-carnet-echeances')` produit `'template:01-carnet-echeances'`, verrouillant à tort `#1` en *Lecture seule* hors mode dev !), utilise des vues en français (`'view:liste'`, `'view:journee'`) contre les IDs anglais validés en `4.0.5` (`'list'`, `'calendar-day'`, `'kanban'`, `'gallery'`, `'table'`), et nomme `'brique:etats'` en omettant les 6 briques pré-cochées gratuites de `#1`.

### Domaine 3 — Logique Métier, WBS, Récurrences, Rappels & Corbeille (`src/kernel/`)
- **`I.6` — Corbeille (`trash`/`restore`), `propagate_wbs` & décalage de dates `DST` :** `record.restore` (`commandBus.ts:276`) remet sans distinction `'active'` en perdant le statut pré-corbeille (`en_attente`, `bloque`, `termine`, `archivable`, `nouveau`) et ne précise pas le sort d'un enfant restauré dont le parent reste en corbeille/purgé ; `propagate_wbs` ne couvre pas le parent `archivable` ni la réouverture directe via `record.update` ; `shiftIsoLocal` (`commandBusHelpers.ts:160–165`) ajoute `deltaMs` en UTC pur, ce qui décale de ±1 h au passage `DST` sur les horaires locaux `zoned`/`floating`.
- **`I.7` — Moteur de récurrences `execRecurrenceStep` :** `commandBusHelpers.ts:305–336` charge tous les enregistrements du Carnet (`queryAllRecords`) au lieu d'un lookup direct sur l'index unique `idx_records_recurrence_origin`, copie le clone entier de la série (risque de recopier la règle de récurrence sur une occurrence matérialisée), n'applique pas encore la règle `v1` de conservation du statut pré-cochage (`statusBeforeComplete`) et ne précise pas le clonage/détachement des sous-éléments WBS d'une série.
- **`I.8` — Rappels multiples (`reminders_json`) en PWA Web `Étape 4` :** avant les alarmes natives OS (`Jalon E.6`), définir le comportement exact des rappels dans la PWA (bandeau/cloche in-app au lancement et en session + `Notification` Web optionnelle, ancrage sur `start` vs `due`, et stockage de l'acquittement *« Vu »* / report *« Snooze »* pour éviter les alertes répétées à chaque rechargement).

### Domaine 4 — Synchronisation `DeltaSync`, `.zip` Intégral, Médias & Archivage (`src/data-engine/`)
- **`I.9` — Correctif critique CRDT/`HLC` avant `DeltaSync` `4.1` :** (a) `recordsRepository.ts:138–175` émet tous les champs de l'enregistrement sous un seul `hlc` op dans `sync_journal` — un champ inchangé réémis avec un `hlc` plus récent écraserait une modification concurrente d'un autre appareil sur ce champ ! (b) `mergeFieldMapsWithHlc` / `backupZipImporter.ts:248–267` ne fusionnent pas Niveau 2 les maps `spaces.payload.device_profiles[id]`, `acl[userId]` et `categoryOverrides[carnetId]`. (c) Reconnexion d'un appareil resté hors-ligne `> 180` jours après purge des tombstones (`snapshot_hlc`).
- **`I.10` — Sauvegarde Globale `.zip`, médias `4.4` & Archivage Hybride `C.7` :** intégration dans le manifeste `.zip` de `data/device_preferences.json` (sans écraser `sync_device_id`), `medias/<sha256>.bin` + `sha256_medias`, `lecture_humaine/corbeille.csv`, politique de taille max média / comportement `remote_stub` hors-ligne, et règles d'Archivage Hybride sur les liens entrants (`(Archivé)` lecture seule vs `(Élément supprimé)`), les parents WBS avec enfants actifs, et le désarchivage éventuel.

### Domaine 5 — Contre-vérification `4.0.3` (`D.1`/`D.2`), Migration `v1 ➔ v2` (`4.5`) & `.ics` (`4.6`)
- **`I.11` — Contre-vérification `4.0.3` (`interactive-entities`, `shareChannels`) & `ics_uid` `4.6` :** règles anti-faux-positifs de détection heuristique dans le texte libre (dates, montants, SIRET, codes postaux, désactivation pendant l'édition), garde `vault_scope` sur le presse-papiers et les handoffs externes, compatibilité `sms:` iOS (`&body=`) vs Android (`?body=`), et identifiant RFC 5545 stable `ics_uid` dès `4.6` pour préparer un futur import `.ics` sans doublon.
- **`I.12` — Migration `v1 ➔ v2` (`carnet1LegacyMigrator.ts`, `4.5`) :** reprise des agendas `v1` protégés par code PIN (`PBKDF2/AES-GCM` : saisie PIN en RAM puis rechiffrement `v2` ou report), table de correspondance statuts/priorités `v1 ➔ v2`, récupération des pièces jointes `IndexedDB`/dossier, et **idempotence stricte** en cas de relance multiple de la migration (anti-duplication via `v1_source_id`).

### Domaine 6 — Maintenabilité Code, Accessibilité/Tactile `4.1` & Stratégie de Tests (`Étape 4`)
- **`I.13` — Scissions préventives Étape 3, accessibilité/tactile & harnais de tests `Étape 4` :** `universalRenderer.ts` (`590` l. / `37,8 Ko`), `backupZipImporter.ts` (`523` l. / `31,6 Ko`), `commandBus.ts` (`450` l.) et `recordsRepository.ts` (`450` l.) atteignent déjà le seuil de scission préventive (`REGLES_EVOLUTIONS.md §2.8`) avant `4.1` ; cadrer aussi la gestion focus/clavier/tactile des nouveaux panneaux `4.1` (`ModalStack`, `Affichage & Filtres`, pincement `P1` vs scroll) et la stratégie de tests simulés (SAF/Google Drive mock déterministe, `NodeSqliteTestDriver`, `Fixture d'Or`).

---

## 3. Journal des arbitrages validés (Source de vérité de reprise)

*(Aucun point encore arbitré — en attente de la validation de la liste `I.1`–`I.13` par le développeur.)*

---

## 4. Protocole de reprise instantanée en chat vierge

Si la session est interrompue ou saturée à tout moment, ouvre un **nouveau chat vierge (`Neon`)** et envoie simplement :

```text
Lis `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/regles-evolutions/Suivi_Session_4_0_7_Angles_Morts.md`. Reprends exactement la Session 4.0.7 au point [>] en cours sans répéter les points [x] déjà arbitrés, en maintenant le cycle strict « Un à la fois » et la mise à jour immédiate du fichier de suivi après chaque validation.
```
