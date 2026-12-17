# Annexe 2 — Spécifications Techniques, Stockage Local-First & Distribution

> **RÔLE DE CE FICHIER (ANNEXE DU FICHIER MAÎTRE `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md`) :**
> Ce document formalise l'architecture technique modulaire, le moteur de stockage local décentralisé `SQLite-Wasm + OPFS`, le protocole différentiel `DeltaSync`, la distribution Multi-OS 100 % hors-ligne (PWA, Android, Apple iOS/iPadOS, Windows, macOS, Linux) et l'optimisation CPU/RAM/Batterie pour petits appareils.
> **Gouvernance :** sans plafond global de lignes (`REGLES_EVOLUTIONS.md §1.3`). Lire intégralement toute section marquée `[Transversal]` applicable au contexte ainsi que chaque section dont la `Portée` correspond au besoin.

---

## Table des matières

- **1. Architecture Modulaire du Code : Micro-Noyau Strict, 6 Compartiments Étanches, 2 Workers & Templates JSON** — *`[Transversal]` Portée : coquille `< 150 l.`, `src/contracts/` (0 octet runtime, dont 7 prises extensibles), `src/kernel/` (< 15 %, `CommandBus`, `EntitlementGate` + `Undo/Redo`), `src/theme/` & `src/ui-kit/` + `FieldRegistry`, `src/i18n/`, `DataWorker` + `ComputeWorker` paresseux, vues/briques en `import()` (catalogue ouvert), 56+ templates JSON purs et verrouillage anti-couplage (`architectureGuard.test.ts`)*
- **2. Socle Relationnel Local-First (`SQLite-Wasm + OPFS`) : Magasin Canonique Indépendant du Code & Projections par Carnets** — *`[Transversal]` Portée : `DataWorker` (`opfs-sahpool` sans `COOP/COEP`), 5 briques fixes (`records`, `links`, `spaces` typé par `kind`, `derived_indexes` incluant `derived_field_values`, `sync_journal + media_blobs` multi-médias dont audio/vidéo), `UUIDv7`, `schema_version`, « Unknown-Field Pass-Through », `PRAGMA quick_check`, isolation `owner_carnet_id` / `facets.custom` / `facets.u_<id>`, chiffrement `vault_scope` et adaptation multi-OS*
- **3. Protocole Unifié de Synchronisation Différentielle : `DeltaSync`** — *Portée : journal canonique `sync_journal`, horloges logiques hybrides `HLC`, tombstones datés, fusion champ par champ, exclusion des index dérivés locaux et synchronisation multi-appareils*
  - 3.1. Transport 1 : Sans serveur (Drives virtuels / Android SAF) — *Portée : snapshots périodiques et fichiers de deltas séparés par appareil sur stockage virtuel*
  - 3.2. Transport 2 : Serveur externe optionnel (`PHP / MySQL`) — *Portée : API externe hébergée avec autorisation CORS pour GitHub Pages et mode hébergement managé*
- **4. Distribution Multi-Plateformes 100 % Autonome Hors Réseau *(Un Seul `dist/` — Installation & Réinstallation Sans Perte sur Tous les OS)*** — *`[Transversal]` Portée : exécution et installation/réinstallation sans réseau, préservation des données sur chaque OS, chemins relatifs `./`, absence de `COOP/COEP`, PWA, mobiles et bureau*
  - 4.1. Progressive Web App (PWA universelle) — *Portée : Service Worker `sw.js`, précache intégral (`dist/` + `docs/*.html`), déploiement statique/local hors réseau et non-destruction lors des mises à jour*
  - 4.2. Emballages Mobiles Natifs : Android (`.apk` / `.aab`) & Apple iOS / iPadOS (`.ipa`) via `Capacitor` — *Portée : installation/réinstallation hors-ligne sans perte (`hasFragileUserData`, `Documents/`, app *Fichiers* / iCloud Drive / Finder), ponts capteurs natifs Android/HealthKit et chaînes de build*
  - 4.3. Emballages Bureau Natifs : Windows, macOS & Linux (`Tauri` + Variantes Hors-Ligne Intégrales & Mode Portable USB) — *Portée : installeurs légers + packs 100 % hors réseau (WebView2 Standalone, Portable `.zip` sans droits admin, `.dmg` universel, `.AppImage` sans FUSE, `.deb`/`.rpm`, `.flatpak` hors-ligne) et préservation des données à la réinstallation*
  - 4.4. Matrice Universelle de Conformité « Installation / Réinstallation Hors-Réseau & Zéro Perte » — *Portée : garantie croisée de reprise à 100 % sur appareil vierge hors réseau (dossier `Cami-le-Carmalin/`, archive `.zip` + `.cami-license`) quel que soit l'OS*
- **5. Stratégie d'Économie CPU, RAM & Batterie sur Petits Appareils** — *`[Transversal]` Portée : rendu virtualisé, gouverneur d'énergie `powerGovernor.ts`, allègement des médias audio/vidéo en OPFS et sobriété énergétique des capteurs*
- **6. Cadre Standard des Modules Indépendants (« Briques ») & Templates d'Archétypes** — *`[Transversal]` Portée : Triptyque universel, renvoi vers les règles normatives (`REGLES_CONCEPTION_DEV.md §4`), application de référence États et catalogue ouvert des Briques modulaires*
  - 6.1. Règles générales de création de tout futur Module indépendant (`BriquePlugin`) — *Portée : renvoi en source unique vers `REGLES_CONCEPTION_DEV.md §4.2`*
  - 6.2. Règles générales de création de tout futur Template d'Archétype (`CarnetBlueprint`) & Migration v1 — *Portée : renvoi en source unique vers `REGLES_CONCEPTION_DEV.md §4.3`*
  - 6.3. Application au 1er Module Indépendant (« États personnalisés ») — *Portée : implémentation de référence du module États et de sa sélection*
  - 6.4. Regroupement n°2 — Socle Initial des 10 Briques Fondatrices (`A`–`J`) d'un Catalogue Ouvert Extensible — *Portée : cartographie de départ `56 templates ⇄ briques fondatrices`, extensible sans plafond à `N` briques natives*
- **7. Persistance Durable des Préférences de Thèmes & Couleurs (`Lot E.2.2`)** — *Portée : table dédiée synchronisée résistant aux mises à jour pour teintes et couleurs de récurrences*
- **8. Connecteurs Web Gratuits Non Figés & Notices HTML Autonomes par Archétype** — *Portée : requêtes optionnelles externes (recettes, plantes) avec repli hors-ligne et documentation HTML autonome*
- **9. Architecture Technique — Famille Unifiée des 3 Modules Transversaux (`Annuaires`, `Acteurs`, `Ressources partagées`) & Passerelle Universelle `.ics` (100 % `VEVENT`)** — *Portée : modèle 0 table SQL supplémentaire (`records` `person_physical`/`person_legal`/`shared_resource` + `links` + catalogues `spaces`), multi-assignations générique ➔ nominatif (`Option S1`), garde-fou Zéro Trace des références partagées, `calendarTransferGateway.ts`, proposition groupée sans-date et option propre calendrier*
- **10. Socle Extensible Jour 1 — 8 Prises Architecturales *(Création Libre, Multi-Médias Audio, Capteurs Multi-OS, Mode « Expert », Droits d'Étages & Multi-Utilisateurs)*** — *`[Transversal]` Portée : 8 prises architecturales (`Étape 3` / `Palier 3A`), contrats `FieldDefinition`/`SavedViewConfig`/`UserBlueprint`/`UserModuleDefinition`/`FormulaAstNode`/`SensorAdapterContract`/`EntitlementContract`/`UserContextContract`, `DataDictionaryEntry`, `derived_field_values`, `media_blobs` multi-médias, ponts natifs multi-OS et sandbox AST sans `eval()` dans `ComputeWorker`*
- **11. Architecture de Distribution par Étages, Licences Hors-Ligne (`Ed25519`) & Services Managés (`Jalon E.8`)** — *`[Transversal]` Portée : contrôle par capacités atomiques `EntitlementGate`, vérification cryptographique asymétrique `Ed25519` hors-ligne, jeton dans `spaces`, essai `30` jours, période de grâce, mode Lecture seule garanti sur downgrade, simulateur développeur et découplage facturation/stores/hébergement managé*
- **12. Spécification Détaillée du Socle — Atelier `2B`, Phase `2C` & Compléments `n°24–27` (`✅ Stabilisé — 14–16/12/2026`, réouvrable)** — *`[Transversal]` Portée : DDL SQL exact des 5 structures canoniques (`'meta_carnet'` dans `spaces.kind`, `due_local`/`reminders_json`/`updated_at_ms`, `user_profile` gouvernance multi-utilisateurs, `links.meta_json.target_label_snapshot`) + `local_device_kv` (Portée 2 : `zoom_prefs`, `gdrive_session_enc`, `app_lock_device_config`, `active_user_id`, Mode Développeur) + prises Jour 1 d'archivage, 8 fichiers `src/contracts/` (`0` octet runtime, `MetaCarnetConfig`, `ResourceAssignment`, `AppLockConfig`, `AdminRecoveryEnvelope`, `DataDictionaryEntry`, `ProgressBusContract`, **10 briques socles obligatoires `alwaysActive`**), protocole `DeltaSync` + `4` mécanismes de robustesse Google Drive, garde-fous OPFS, coffre `vault_scope` + verrouillage global `V1`/`U1` + séquestre Administrateur (sur place & à distance), Corbeille/Archivage/GC/jauge, PWA `sw.js`, fuseaux IANA/`DST`, diagnostic anonymisé, `i18n` `6` langues et Arbitrages `n°24–27`*
  - 12.1. Schéma SQL complet (DDL exact `SQLite-Wasm + OPFS` & politique de migrations)
  - 12.2. Architecture et contrats TypeScript purs (`src/contracts/`, `0` octet runtime)
  - 12.3. Protocole détaillé `DeltaSync`, robustesse des sessions Google Drive, fusion `HLC`, compaction & contrat `api_sync.php`
  - 12.4. Scénarios exacts des garde-fous `SQLite-Wasm + OPFS` (multi-onglets, refus propre `OPFS` bloqué, `PRAGMA quick_check`)
  - 12.5. Périmètre cryptographique (`vault_scope` & Coffre Global `V1` `AES-GCM-256`), verrouillage démarrage `U1`, récupération Option 2 & séquestre Administrateur (sur place / à distance)
  - 12.6. Cycle de vie Corbeille (`Supprimé`), Prises d'Archivage Hybride (`Archivable`), avertissement de seuil, GC médias orphelins & jauge disque
  - 12.7. Mise à jour PWA (`sw.js`), Fuseaux horaires IANA / `DST`, Diagnostic local anonymisé & `i18n` (`6` langues cibles)
  - 12.8. Spécifications de Finition Technique & UX — Phase `2C` & Arbitrages `n°24–27` (`✅ Arbitré le 16/12/2026`)

---

## 1. Architecture Modulaire du Code : Micro-Noyau Strict, 6 Compartiments Étanches, 2 Workers & Templates JSON

En symétrie directe avec le Magasin Canonique Indépendant côté données (`§2`), l'application adopte côté code le patron **« Micro-Noyau Strict (< 15 %) + Contrats Zéro-Couplage + 2 Workers Mutualisés + Vues/Briques Étanches (`import()`) + Templates JSON Purs »** (arbitrage `Option B` validé le `13/12/2026`, [`Reflexion §4.1.14`](./Reflexion_Generalisation_Agendas_Universels.md)) :

- **Les 6 compartiments étanches du dépôt Vite unique (zéro dépendance circulaire, zéro import horizontal) :**
  1. **`src/contracts/` *(0 octet en production)* :** exclusivement des types et interfaces TypeScript pures (`Record`, `Link`, `Space`, `BriquePlugin`, `ViewPlugin`, `CarnetBlueprint`, `CommandBus`, ainsi que les **7 contrats extensibles Jour 1** `FieldDefinition`, `SavedViewConfig`, `UserBlueprint`, `UserModuleDefinition`, `FormulaAstNode`, `SensorAdapterContract` et `EntitlementContract`, `§10–§11`). Tous les compartiments lisent `src/contracts/` ; **aucun n'importe l'implémentation d'un voisin**.
  2. **`src/kernel/` *(Micro-Noyau ultra-léger < 15 % du bundle de démarrage)* :**
     - *Coquille épurée (`index.html` < 150 lignes) :* strictement limitée au `<head>` (métadonnées, manifeste PWA, polices locales), au conteneur racine vide (`<div id="cami-root"></div>`) et au script d'amorçage (`src/appEntry.ts`). Aucune modale ni menu n'est écrit en dur dans le HTML.
     - *Orchestration aveugle au métier, `EntitlementGate` & `Undo / Redo` universel :* gère l'amorçage, le `CommandBus` typé, le contrôleur centralisé de capacités `EntitlementGate` (`§11`), le registre des slots d'interface, le cycle `mount()`/`unmount()` et le chargement dynamique `import()`. Toute mutation utilisateur passant par une commande atomique enregistre automatiquement son inverse dans une pile locale d'annulation (**`Undo / Redo` natif sur 30 actions de session**, `Ctrl+Z` / `Ctrl+Y` et bouton discret *Annuler* dans la notification — [`REGLES_UI.md §3.4`](./REGLES_UI.md)). **Le noyau ignore totalement l'existence et le code des Templates et des Briques.**
  3. **`src/data-engine/` *(exécuté dans `DataWorker` — Worker n°1 permanent)* :** propriétaire exclusif de `SQLite-Wasm + OPFS`, du Magasin Canonique (`records`, `links`, `spaces`, `derived_indexes`), de `DeltaSync` (`sync_journal`) et des médias OPFS/SAF. Filtre, trie et pagine directement dans SQLite et **ne renvoie au fil d'affichage UI que la tranche virtualisée visible (`30` à `80` lignes max)** afin de proscrire toute latence de sérialisation.
  4. **`src/compute/` *(exécuté à la demande dans `ComputeWorker` — Worker n°2 paresseux)* :** rassemble les moteurs de calcul purs et sans DOM déportés hors du fil d'affichage uniquement lorsqu'ils sont sollicités (récurrences hiérarchiques sur plusieurs années, moteur financier exact aux centimes, simulateur patrimonial, chiffrement `PBKDF2 / AES-GCM`, vérification cryptographique hors-ligne de licences `Ed25519` `licenseCrypto.ts`, compression ZIP `DeflateRaw`, vignettes image/vidéo `OffscreenCanvas`, scan caméra ISBN/EAN, et futur évaluateur déclaratif AST `formulaEngine.ts` du Mode Expert). **Dort à `0 Mo` de RAM tant qu'il n'est pas appelé.** *(Maximum strict de 2 Workers mutualisés : interdiction d'instancier un Worker ou une iframe par Brique afin de préserver la RAM et la batterie mobile.)*
  5. **`src/renderer/`, `src/views/`, `src/theme/`, `src/ui-kit/` & `src/i18n/` *(Rendu Universel TS DOM pur, Vues, CSS natif & Dictionnaire i18n)* :**
     - *Socle UI sans framework (`TypeScript pur + DOM natif`, `0` framework — ni React, ni Preact) :* `UniversalRenderer` lit le registre déclaratif `spaces` pour monter le sélecteur, le cartouche `[ Icône Clay 3D + Nom ]` (ou l'Écran d'Accueil s'il n'existe aucun Carnet) et générer les formulaires/filtres via un **`FieldRegistry` unique** (partagé entre les Templates d'usine, les champs personnalisés du Mode Simple et les futurs Modules Expert) ; chaque vue (`Liste WBS`, `Journée`, `Semaine`, `Mois`, `Année`, `Kanban`, `Galerie`, `Finances`) est un chunk autonome `ViewPlugin` chargé à la volée via `import()`, garantissant `0 Ko` de runtime ajouté et un contrôle chirurgical « Zéro Trace » (`mount()`/`unmount()`).
     - *Couche unique Design Tokens en CSS natif pur & 6 Primitives UI (`src/theme/*.css` + `src/ui-kit/`, zéro Tailwind — [`REGLES_UI.md §2.4`](./REGLES_UI.md)) :* toutes les Vues et Briques consomment exclusivement les variables CSS sémantiques (`--cami-surface`, `--cami-ink`, `--cami-accent`, etc.) et les 6 primitives UI partagées (Modale `×`/`Échap`, Bouton, Champ, Carte, Badge, Barre d'actions), garantissant la cohérence des 4 thèmes (`Léger`, `Sombre`, `Lot E.2.2`), des contrastes WCAG AA, de l'impression A4 et des exports HTML autonomes sur tous les Carnets.
     - *Préparation multi-langues légère (`src/i18n/fr.json` + helper `t()` ~30 lignes, zéro librairie externe) :* tous les libellés d'interface passent par `t('cle')` dès la ligne 1, verrouillant mécaniquement le vocabulaire métier (« élément / sous-élément / Carnet ») sans exposer aucun sélecteur de langue tant que seul le français est actif (`REGLES_UI.md §1.3`).
  6. **`src/briques/` *(catalogue ouvert de Briques étanches)* & `src/templates/` *(56+ Manifestes déclaratifs JSON purs)* :**
     - *Frontière Socle Commun vs Briques Modulaires :* le socle permanent couvre l'arborescence WBS, les **8 Statuts système verrouillés** (`Activé` … `Terminé`, `Archivable`, `Supprimé`), les récurrences (incluant les limites facultatives *date de fin / durée max / nb de répétitions*), médias OPFS/SAF + vignettes, filtres/tris/Regex, Annuaire universel (avec Email), coffre chiffré, passerelle `.ics` et la **Brique Transverse Paresseuse d'archivage** (chargée à la demande via `import()`, `0` octet au démarrage, toujours active dans 100 % des Carnets et absente de *Sélection de modules*) ; les **Briques Satellites optionnelles** (catalogue ouvert extensible sans plafond fixe, démarrant sur les `10` briques fondatrices `A` à `J`, `§6.4`) se chargent à la demande (`import()`) avec **interdiction mécanique absolue d'import croisé entre deux Briques** (elles coopèrent exclusivement via `records`, `links` et le `CommandBus`).
     - *Templates en données JSON pures (`0` octet JS au démarrage) :* chaque archétype (`CarnetBlueprint`, 56 initiaux extensibles) est un manifeste JSON déclaratif chargé uniquement à l'ouverture du sélecteur de création ou de sa notice ; un **Carnet** ne possède aucun code propre (simple configuration dans `spaces` assemblant 1 manifeste + N briques actives + 1 vue active).
- **Arborescence DAG stricte & Garde-fous automatisés (`architectureGuard.test.ts`) :**
  - *Orientation stricte :* `src/contracts/` ➔ (`src/i18n/` | `src/theme/` | `src/ui-kit/` | `src/data-engine/` | `src/compute/` | `src/kernel/` | `src/renderer/` | `src/views/` | `src/briques/` | `src/templates/*.json`) ➔ `src/appEntry.ts` *(avec verrouillage mécanique : zéro cycle, zéro import horizontal entre Briques ou entre Vues, zéro import des Briques/Templates depuis `src/kernel/` ou `src/renderer/`)*.
  - *Plafonds directeurs équilibrés (sans micro-fragmentation artificielle) :* `150` à `400` lignes par module (`450–600` l. si cohérence logique).
  - *Garde-fous automatisés dès le démarrage :* contrôle DAG anti-cycles, anti-imports horizontaux et plafonds de taille, **interdiction mécanique de toute couleur codée en dur hors `src/theme/` et de toute donnée métier dans `localStorage` (hors micro-cache visuel `<= 3` clés)**, tests unitaires rapides en `node:test` de chaque moteur pur (`src/compute/`, `src/data-engine/`, `src/briques/`), suites de non-régression historiques (dates, récurrences, SAF, fusion 3-voies, coffre) et **test automatisé de parité « Zéro Trace » obligatoire par brique**.

---

## 2. Socle Relationnel Local-First (`SQLite-Wasm + OPFS`) : Magasin Canonique Indépendant du Code & Projections par Carnets

L'application abandonne à la fois le stockage brut en `localStorage`/JSON monolithique **et** le couplage DDL de tables physiques créées par Carnet ou par Brique, au profit d'un **Magasin Canonique de Données 100 % indépendant du code applicatif** (arbitrage `Option 2` validé le `13/12/2026`, [`Reflexion §4.1.13`](./Reflexion_Generalisation_Agendas_Universels.md)), répliqué intégralement sur chaque appareil dans un moteur relationnel local standardisé :

- **Exécution hors fil d'affichage & Duplication locale hors-ligne :** SQLite compilé en WebAssembly s'exécute dans le Worker permanent dédié (**`DataWorker`**, `src/data-engine/`) et maintient sur l'appareil la **réplique complète matérialisée** du magasin canonique, garantissant une exécution à **0 ms de latence**, une pagination stricte vers l'UI (`30`–`80` lignes), une interface fluide à 60 fps et une autonomie totale en mode avion.
- **Système de fichiers OPFS (`opfs-sahpool`) — Identique sur PC *(Windows, macOS, Linux)* & Mobile *(Android, iOS)* :**
  - Utilisation du pilote `opfs-sahpool` (SyncAccessHandle Pool) qui ne nécessite ni `SharedArrayBuffer` ni en-têtes serveurs `COOP/COEP`, compatible nativement sur Chrome/Edge/Brave, Firefox (`111+`) et Safari (`15.2+` macOS & iOS).
  - **Indispensable pour GitHub Pages :** ce choix permet à l'application de fonctionner sur un sous-dossier statique GitHub Pages tout en maintenant pleinement opérationnelles les popups OAuth2 (Google Drive, OneDrive).
- **Verrouillage multi-onglets, Mode Privé/Incognito borné, Pérennité & Performance multi-Carnets :**
  - *Multi-onglets simultanés (fréquent sur PC) :* coordination stricte par **`navigator.locks` (Web Locks)** + **`BroadcastChannel`** garantissant qu'un seul onglet leader écrit dans `opfs-sahpool` à la fois (zéro corruption SQLite ; un second onglet détecte l'onglet actif et propose *« Basculer l'édition sur cet onglet »*).
  - *OPFS indisponible ou bloqué (Navigation privée, historique désactivé, données de sites bloquées, `http://` non sécurisé ou navigateur trop ancien) :* abandon du mode dégradé RAM `12 Mo` (risque de perte silencieuse) au profit d'un **refus propre au lancement** affichant l'un des **3 écrans pédagogiques dédiés** (`§12.4`) guidant concrètement l'utilisateur selon la cause et le navigateur détecté, avec bouton `[ Réessayer après réglage ]`.
  - *Pérennité hors purge navigateur :* activation de `navigator.storage.persist()` contre l'éviction automatique, complétée par la synchronisation `DeltaSync` (dossier local PC, Drives virtuels, serveur PHP) et les exports `.zip` ouverts (l'OPFS restant effacé si l'utilisateur vide manuellement toutes les données de sites).
  - *Performance :* indexation SQL B-Tree globale unique (`(owner_carnet_id, start_at)`, `(start_at)`, `(parent_id)`, `(status_code)`) + recherche plein texte `FTS5` : les vues fusionnées multi-Carnets, la recherche globale et les liens croisés s'exécutent en **1 seule requête SQL (`< 5 ms`)** au lieu de `UNION ALL` dynamiques, avec une consommation RAM bornée entre **15 et 25 Mo** même avec **1 000 000 d'éléments archivés à vie**.
- **Contrat du Magasin Canonique Indépendant (`CanonicalDataStoreContract`) — 5 briques de stockage fixes et pérennes :**
  Même si l'application passe de `56` à `200` archétypes de Carnets, le schéma physique SQL ne change jamais ; les Carnets et les Briques ne possèdent **aucune table SQLite dédiée** et opèrent comme des **projections déclaratives** sur ces 5 structures universelles (garantissant une **restauration intégrale à 100 % après suppression et réinstallation** et une lisibilité pérenne des données sans le code de l'application) :
  1. **`records` *(table canonique unique des entités et éléments)* :** regroupe toutes les fiches métier et entités transversales identifiées par **`UUIDv7`** *(128 bits préfixé par le temps : zéro collision multi-appareils hors-ligne et écritures B-Tree séquentielles rapides)*, dotées d'un `schema_version` et de **colonnes cœur strictement typées et indexées** (`id`, `owner_carnet_id` — `NULL` pour les entités transversales partagées comme l'Annuaire `shared_catalogs`, les devises, les catégories communes ou les presets `.ics` —, `parent_id` pour l'arborescence WBS, `kind`, `title`, `start_at`, `end_at`, `status_code` parmi les 8 statuts système verrouillés, `archived_at_ms`/`archive_pack_id`/`sealed_hash` pour les prises d'archivage hybride et probant, `vault_scope`, `hlc_updated`, `deleted_at` pour les suppressions douces *tombstones*) + une colonne JSONB/JSON auto-descriptive et versionnée **`facets`** strictement cloisonnée par `brique_id` *(ex. `facets.etats`, `facets.finance` avec montants entiers exacts aux centimes, `facets.stock`, ainsi que **`facets.custom`** indexé par `field_id` UUIDv7 pour les champs personnalisés d'un Carnet et **`facets.u_<module_uuid>`** pour les futurs Modules déclaratifs utilisateur, `§10`)*.
  2. **`links` *(graphe relationnel natif inter-entités et inter-Carnets)* :** table unique de liens typés identifiés en **`UUIDv7`** (`id`, `source_id`, `target_id`, `relation_type`, `meta`, `hlc_updated`, `deleted_at`) matérialisant sans aucune duplication de donnée les liens entre un élément, un Contact de l'Annuaire, un Bien physique (ex. *Voilier*), une Recette et un article de *Courses*, ou deux Carnets distincts ; convertir une *Idée* (`#3`) en *Projet* (`#4`) ou *Échéance* (`#1`) devient une simple mise à jour atomique sans copie destructive.
  3. **`spaces` *(registre déclaratif typé par `kind` : Carnets, Carnets combinés, Profils utilisateurs, Modèles personnels, Modules utilisateur, catalogues & préférences)* :** conserve en documents de configuration déclaratifs (`UUIDv7` + `schema_version` + colonne `kind` parmi `'carnet'`, `'meta_carnet'`, `'user_profile'`, `'user_blueprint'`, `'user_module'`, `'shared_catalog'`, `'app_global_preferences'`) indépendants du code :
     - la définition de chaque Carnet (`kind = 'carnet'`, ex-`carnet_registry` & `carnet_<id>_meta` : titre libre, Template d'origine, icône Clay 3D, liseré, régime temporel, `enabled_modules`, champs personnalisés `custom_fields`, vues sauvegardées `saved_views` et paramètres propres issus du découplage des **26 réglages historiques**, [`Inventaire_Elements_Codes_En_Dur_Et_Parametrage.md`](./Inventaire_Elements_Codes_En_Dur_Et_Parametrage.md)) ;
     - les **Modèles personnels (`kind = 'user_blueprint'`)** créés en Mode Simple ou Expert, et les **Modules déclaratifs utilisateur (`kind = 'user_module'`)** créés en Mode Expert (`§10`) ;
     - les **catalogues transversaux partagés (`kind = 'shared_catalog'`)** *(référentiels de rôles, catégories communes, devises, presets `.ics`, barèmes d'apports en nature)* ;
     - les **préférences globales d'application et d'appareils (`kind = 'app_global_preferences'`)** *(thème actif, personnalisations de teintes et couleurs de récurrences par thème `Lot E.2.2`, profils d'affichage par format d'appareil sur Apple iOS/macOS, Windows, Linux et Android, options de synchro, consentements capteurs par appareil et métadonnées du coffre chiffré `PBKDF2 / AES-GCM`)*. **Exception micro-cache anti-flash (`localStorage`) :** au maximum `3` clés purement visuelles et jetables (`theme`, teinte d'accentuation `Lot E.2.2`, densité d'affichage) sont autorisées en miroir synchrone au démarrage pour éviter tout flash avant l'éveil de `DataWorker`, et sont **systématiquement resynchronisées depuis `app_global_preferences`** dès que SQLite répond ; zéro donnée métier ni identifiant dans `localStorage`.
  4. **`derived_indexes` & état local non synchronisé *(index matériels, vues de performance et réglages locaux Portée 2 — 100 % locaux, jamais synchronisés)* :** index SQL spécialisés (`FTS5` plein texte strictement hors `vault_scope`, projections financières en centimes `INTEGER`, calendriers multi-Carnets, filtres de briques actives, table générique **`derived_field_values`** indexant les champs personnalisés et futurs champs calculés) recalculés automatiquement en local depuis `records` et `links`, accompagnés de la table locale dédiée **`local_device_kv`** (Portée 2 *Appareil courant* : `device_id`, densité, curseurs `DeltaSync`, consentements capteurs, rappels corbeille, erreurs anonymisées et simulateur dev — laissant `spaces` 100 % synchronisable sans exception, voir `§12.1`), garantissant vitesse maximale (`< 5 ms`) et zéro dérive entre appareils.
  5. **`sync_journal` & `media_blobs` *(journal canonique d'opérations & magasin binaire multi-médias hors-ligne)* :**
     - **`sync_journal` :** journal immuable d'opérations atomiques estampillées par **Horloge Logique Hybride (`HLC`)** et agnostique du code applicatif, servant de source unique au moteur `DeltaSync` pour la réplication multi-appareils ;
     - **`media_blobs` :** métadonnées universelles (`id` UUIDv7, `sha256`, `media_kind` `'image' | 'audio' | 'video' | 'document'`, `mime_type`, `byte_size`, `duration_ms`, `thumbnail_blob_id`, `vault_scope`) pointant vers les binaires bruts complets et vignettes légères (`~10 Ko`) conservés **strictement hors SQLite** dans l'OPFS / dossier virtuel SAF `medias/`, répliqués en tant que fichiers binaires indépendants.
- **Règles d'isolation « Zéro Trace », tolérance de version croisée, intégrité & chiffrement sélectif :**
  - *Suppression volontaire d'un Carnet :* purge exclusivement les lignes de `records` portant `owner_carnet_id = <id>`, leurs liens rattachés dans `links`, leurs médias orphelins et l'entrée correspondante dans `spaces`, **en sanctuarisant les entités transversales (`owner_carnet_id IS NULL` / `shared_catalogs`), `app_global_preferences` et tous les autres Carnets**.
  - *Désinstallation d'une Brique (`Option B`) :* supprime en une transaction atomique la clé `facets.<brique_id>` sur les enregistrements du Carnet concerné et détruit sa projection locale dans `derived_indexes`, ne laissant **strictement aucune trace** tout en préservant intactes les autres briques actives.
  - *Tolérance de version croisée (« Unknown-Field Pass-Through ») & Auto-vérification d'intégrité :* un appareil exécutant une version antérieure préserve intégralement et réémet sans jamais les effacer les champs ou facettes inconnus créés par une version plus récente (`schema_version`) ; au démarrage et avant toute migration de schéma, `DataWorker` exécute un contrôle silencieux **`PRAGMA quick_check`** et crée automatiquement une copie de sécurité locale dans l'OPFS avant migration.
  - *Chiffrement ciblé par Carnet sensible (`#7 Santé`, `#21 Cadeaux` sous PIN) :* chaque enregistrement et média sensible peut être encapsulé dans une enveloppe `AES-GCM` identifiée par son `vault_scope` / `owner_carnet_id`, isolant cryptographiquement les données privées sans casser le magasin unifié.

---

## 3. Protocole Unifié de Synchronisation Différentielle : `DeltaSync`

Le moteur de synchronisation s'appuie exclusivement sur le journal canonique local d'opérations atomiques indépendant du code (**`sync_journal`**, remplaçant l'ancien terme `sync_outbox` ; les `derived_indexes` locaux ne sont jamais transmis). Chaque opération est identifiée par **`UUIDv7`** et ordonnée par une **Horloge Logique Hybride (`HLC`, ~20 lignes)** immunisée contre les décalages d'horloge système : la **fusion champ par champ** réconcilie automatiquement deux modifications distinctes effectuées hors-ligne sur deux appareils sans faux conflit, tandis que les **tombstones datés (`deleted_at`, purgés seulement après compaction de snapshot)** empêchent toute résurrection fantôme d'éléments supprimés. Un protocole unique bi-transport garantit la continuité absolue du travail hors réseau et en ligne :

```
[ Opérations canoniques (records/links/spaces) ] ➔ [ sync_journal local ] ➔ [ Réplique SQLite-Wasm OPFS + derived_indexes ]
                                                            │
                                          ┌─────────────────┴─────────────────┐
            ▼                                     ▼
   Transport 1 : Sans Serveur            Transport 2 : Serveur Externe
   (Drives virtuels / Android SAF)       (Serveur PHP / MySQL optionnel)
   - Snapshots consolidés (.pack)        - Script unifié api_sync.php
   - Fichiers de Deltas par appareil     - Authentification sécurisée
     (deltas/dev_<id>.jsonl)             - En-têtes CORS autorisant Pages
```

### 3.1. Transport 1 : Sans serveur (Drives virtuels / Android SAF)
- Adapté aux utilisateurs sans hébergement web (Google Drive, OneDrive, dossier partagé local, carte SD).
- **Zéro conflit multi-appareils :** chaque appareil écrit exclusivement dans son propre fichier de deltas incrémental (`deltas/dev_<id_appareil>.jsonl` en mode append-only).
- **Snapshots consolidés :** création périodique d'archives compactes (`base_active.pack` et `archive_YYYY.pack`) permettant de restaurer l'intégralité d'un Carnet sur un nouvel appareil sans rejouer des millions de deltas.
- **Compatibilité Android SAF :** utilisation exclusive des primitives défensives SAF (transplantées depuis `/reference_historique_v1/src/storage/connection/idbAndConnectionHelpers.ts` et `.../ioAndSync/localAdapters.ts` vers `src/data-engine/`, régies en source unique par [`REGLES_CONCEPTION_DEV.md §5.1`](./REGLES_CONCEPTION_DEV.md)) surmontant les limitations du framework SAF d'Android.

### 3.2. Transport 2 : Serveur externe optionnel (`PHP / MySQL`)
- Pour les utilisateurs disposant d'un hébergement mutualisé ou dédié.
- Script d'API unifié `api_sync.php` branché sur la même table de deltas avec schéma MySQL symétrique.
- En-têtes CORS stricts autorisant le domaine GitHub Pages de l'utilisateur.

---

## 4. Distribution Multi-Plateformes 100 % Autonome Hors Réseau *(Un Seul `dist/` — Installation & Réinstallation Sans Perte sur Tous les OS)*

L'application garantit une **installation, une exécution et une réinstallation complètes sans connexion Internet et sans perte de données** sur **l'ensemble des systèmes et appareils cibles**, sans jamais dupliquer le code métier : chaque emballage encapsule `100 %` du même build `dist/` et branche uniquement ses ponts système derrière `src/contracts/`.

### 4.1. Progressive Web App (PWA universelle)
- **Autonomie & précache intégral :** Service Worker (`public/sw.js`) pré-mettant en cache `100 %` des assets compilés de `dist/` ainsi que les documentations HTML autonomes (`docs/mode-d-emploi.html` et futures notices), téléchargées et mises à jour uniquement lors des nouvelles versions.
- **Installation multi-OS sans store & mode intranet hors réseau :** manifeste `manifest.webmanifest` permettant l'installation sur Android, Apple iOS/iPadOS Safari (*« Sur l'écran d'accueil »*), macOS Safari (*« Ajouter au Dock »*), Windows & Linux Chrome/Edge/Brave ; l'archive statique `dist_pret_a_heberger/` peut également être servie en **réseau local / NAS / poste isolé sans Internet** grâce aux chemins strictement relatifs (`base: './'`, zéro CDN, zéro `COOP/COEP`, fichiers `< 10 Mo`). *(En phase commerciale, hébergement statique dédié sur dépôt privé.)*
- **Réinstallation / mise à jour sans perte :** `navigator.storage.persist()` contre l'éviction automatique, mise à jour `sw.js` strictement non destructive (aucune purge OPFS au renouvellement de version), complétée par la reprise en un clic depuis le dossier externe `Cami-le-Carmalin/` (`DeltaSync`) ou une archive `cami_v2_backup_*.zip` si l'utilisateur vide manuellement les données de son navigateur.

### 4.2. Emballages Mobiles Natifs : Android (`.apk` / `.aab`) & Apple iOS / iPadOS (`.ipa`) via `Capacitor`
- **Android (`.apk` hors-ligne direct & `.aab` Play Store) :**
  - *Installation 100 % hors réseau :* le fichier **`.apk` autonome** (installable directement par câble USB, carte SD ou transfert local sans Play Store ni connexion) embarque `100 %` de `dist/` ; le **`.aab`** assure la diffusion Play Store.
  - *Réinstallation sans perte :* drapeau `android:hasFragileUserData="true"` dans le manifeste Android (proposition explicite de conserver les données internes en cas de désinstallation) **+** copies de sauvegarde externes automatiques hors bac à sable dans `Documents/Cami-le-Carmalin/` (Option B validée, avec détection en lecture seule de l'ancien dossier `Documents/Mes-agendas_autonomes` à la migration).
  - *Double chaîne de compilation :* clé de signature unique (`keystore.jks`) partagée entre GitHub Actions (`.github/workflows/build-android-apk.yml`) et script local `npm run build:apk` (`scripts/buildAndroidApk.ts`) dans `dist_apk/`.
- **Apple iOS / iPadOS (`.ipa` via projet Xcode `Capacitor`) :**
  - *Autonomie hors réseau & installation :* le bundle **`.ipa`** embarque `100 %` de `dist/` et s'appuie sur `WKWebView` natif d'iOS/iPadOS (zéro ressource distante requise au lancement ni à l'usage). Compte tenu des règles de signature Apple, l'installation ou réinstallation initiale passe par **App Store**, **TestFlight**, **distribution alternative UE** ou **installation locale signée depuis un Mac via Xcode / Apple Configurator** (hors réseau Internet sur le téléphone), tandis que la PWA Safari reste toujours disponible sans store.
  - *Réinstallation sans perte :* activation des clés `UIFileSharingEnabled` et `LSSupportsOpeningDocumentsInPlace` pour exposer les sauvegardes externes dans l'app système **Fichiers** et/ou **iCloud Drive** (`Cami-le-Carmalin/`), compatible en plus avec les **sauvegardes locales chiffrées Mac/PC (Finder / iTunes)** ; une suppression puis réinstallation de l'`.ipa` permet ainsi de restaurer `100 %` des Carnets, médias et licence hors réseau.
  - *Capteurs & facturation Apple :* pont capteurs natifs (**`HealthKit` / `CoreMotion`**, GPS, baromètre, NFC) sur le même `SensorAdapterContract`, et compatibilité facturation in-app Apple (`StoreKit`) garantie par le découplage d'`EntitlementGate` (`§11`).

### 4.3. Emballages Bureau Natifs : Windows, macOS & Linux (`Tauri` + Variantes Hors-Ligne Intégrales & Mode Portable USB)
Pour les utilisateurs sur ordinateur souhaitant un véritable logiciel natif installable, réinstallable et transportable **sans Internet** (accès direct aux dossiers du disque sans restrictions FSA navigateur, sauvegardes silencieuses, notifications système), le même `dist/` est emballé via **`Tauri`** (WebView système natif léger, contre `~120 Mo` avec Electron), complété par des **variantes hors-ligne intégrales et portables** couvrant tous les cas de postes isolés :
- **Windows (`.exe` NSIS / `.msi` + Pack Hors-Ligne Intégral + Mode Portable `.zip`) :**
  1. *Installeur standard léger (`~8 Mo`, `.exe` / `.msi`) :* adapté à Windows 11 (où Edge WebView2 est préinstallé) et aux postes Windows 10 déjà à jour ;
  2. *Pack « Installation Hors-Ligne Intégrale » (`~130 Mo`, `.exe` / `.msi` avec **WebView2 Standalone / Fixed Version** embarqué) :* garantit une installation et une réinstallation **100 % sans Internet** même sur un PC Windows 10 vierge ou d'entreprise coupé du réseau ;
  3. *Version « Portable » (`.zip` sur clé USB, zéro droit administrateur) :* exécutable sans installation système ; la présence d'un fichier marqueur `portable.flag` stocke automatiquement base SQLite, médias et configuration dans un sous-dossier `./data/` à côté de l'exécutable ;
  4. *Réinstallation sans perte (corollaire Windows de `hasFragileUserData`) :* le script NSIS/MSI **conserve toujours par défaut** `%APPDATA%\Cami-le-Carmalin\` et le dossier externe `Documents\Cami-le-Carmalin\` lors d'une mise à jour par-dessus ou d'une désinstallation (case *« Conserver mes Carnets et sauvegardes »* cochée par défaut) ; en mode Portable, remplacer l'exécutable laisse `./data/` intact.
- **macOS (`.dmg` / `.app` universel `Apple Silicon` + `Intel`) :**
  1. *Installation 100 % hors réseau native :* l'image disque **`.dmg`** universelle (glisser-déposer dans `/Applications`) ne nécessite aucun téléchargement à l'installation (`WKWebView` natif macOS, `~8–12 Mo`) ;
  2. *Réinstallation sans perte :* remplacer ou supprimer `/Applications/Cami le Carmalin.app` ne touche jamais les données stockées dans `~/Library/Application Support/Cami-le-Carmalin/` ni le dossier externe `~/Documents/Cami-le-Carmalin/`.
- **Linux (`.AppImage`, `.deb`, `.rpm` + Bundle `.flatpak` hors-ligne) :**
  1. *`.AppImage` autonome (clé USB, zéro droit administrateur) :* compilée sur une base LTS ancienne pour compatibilité `glibc` large, avec support explicite de l'exécution **sans `libfuse2`** (`--appimage-extract-and-run` pour Ubuntu 22.04/24.04+ hors réseau) et mode Portable optionnel via `portable.flag` (`./data/`) ;
  2. *Paquets système `.deb` (Debian/Ubuntu/Mint) et `.rpm` (Fedora/SUSE)* pour intégration bureau classique ;
  3. *Bundle **`.flatpak` hors-ligne** (optionnel) :* embarque son runtime `WebKitGTK` pour garantir une installation zéro dépendance même sur une machine Linux totalement déconnectée d'Internet ;
  4. *Réinstallation sans perte :* séparation stricte entre les binaires et les données utilisateur dans `~/.local/share/cami-le-carmalin/` (standard XDG) et `~/Documents/Cami-le-Carmalin/`, jamais supprimées lors d'une mise à jour (`apt remove`, `dnf remove` ou remplacement de l'`.AppImage`).
- **Pont unifié (`NativeDesktopBridge`) :** expose les accès fichiers locaux, notifications bureau, impression et périphériques derrière les mêmes contrats de `src/contracts/` que la PWA et `Capacitor`.

### 4.4. Matrice Universelle de Conformité « Installation / Réinstallation Hors-Réseau & Zéro Perte »
Chaque plateforme supportée doit satisfaire les **3 invariants communs** résumés ci-dessous :

| Plateforme | Formats d'installation 100 % hors réseau | Préservation des données à la désinstallation / réinstallation | Reprise universelle sur appareil vierge hors réseau |
| :--- | :--- | :--- | :--- |
| **PWA (Web tous OS)** | `sw.js` précache complet + archive statique `dist_pret_a_heberger/` (serveur local possible) | `storage.persist()`, mise à jour `sw.js` non destructive + dossier externe `DeltaSync` | Reconnexion dossier `Cami-le-Carmalin/` ou import `cami_v2_backup_*.zip` + `.cami-license` |
| **Android (`Capacitor`)** | **`.apk` autonome** (USB/SD sans store) + `.aab` Play Store | `android:hasFragileUserData="true"` + `Documents/Cami-le-Carmalin/` | Détection auto `Documents/Cami-le-Carmalin/` ou import `.zip` + `.cami-license` |
| **Apple iOS / iPadOS (`Capacitor`)** | **`.ipa` autonome** (`WKWebView` natif ; App Store / TestFlight / Mac Xcode ou Configurator) | App *Fichiers* (`UIFileSharingEnabled`) / iCloud Drive `Cami-le-Carmalin/` + sauvegarde Finder/iTunes | Reconnexion dossier *Fichiers* / iCloud Drive ou import `.zip` + `.cami-license` |
| **Windows (`Tauri`)** | `.exe`/`.msi` léger + **Pack Hors-Ligne WebView2 Standalone** + **Portable `.zip`** (USB sans admin) | NSIS/MSI conserve `%APPDATA%\Cami-le-Carmalin\` & `Documents\Cami-le-Carmalin\` (coché par défaut) ; `./data/` intact en Portable | Détection auto dossier local ou import `.zip` + `.cami-license` |
| **macOS (`Tauri`)** | **`.dmg` / `.app` universel** (`Apple Silicon` + `Intel`, `WKWebView` natif) | `~/Library/Application Support/Cami-le-Carmalin/` & `~/Documents/Cami-le-Carmalin/` jamais effacés par remplacement `.app` | Détection auto dossier local ou import `.zip` + `.cami-license` |
| **Linux (`Tauri`)** | **`.AppImage`** (base LTS + `--appimage-extract-and-run` sans FUSE) + `.deb`/`.rpm` + **`.flatpak` hors-ligne** | `~/.local/share/cami-le-carmalin/` (XDG) & `~/Documents/Cami-le-Carmalin/` préservés ; `./data/` intact en Portable | Détection auto dossier local ou import `.zip` + `.cami-license` |

**Invariant de portabilité totale de la licence et des données :** toute réinstallation ou migration d'un système vers un autre *(ex. Windows Portable ➔ Linux AppImage ➔ Android `.apk` ➔ iPad `.ipa`)* reste 100 % opérationnelle **sans aucune connexion Internet** grâce au format canonique universel (`DeltaSync` / `cami_v2_backup_*.zip`) et au fichier de licence signé hors-ligne `.cami-license` (`Ed25519`, `§11`).

---

## 5. Stratégie d'Économie CPU, RAM & Batterie sur Petits Appareils

1. **Virtualisation DOM :** seules les lignes ou cartes visibles dans le viewport de l'utilisateur sont injectées dans le DOM ; les listes de milliers d'éléments ne surchargent jamais le moteur de rendu.
2. **Gouverneur d'énergie (`powerGovernor.ts`) & Sobriété capteurs :** détection du niveau de batterie et du profil de l'appareil (`navigator.getBattery()`, mémoire matérielle) pour réduire automatiquement les animations, espacer les cycles de vérification de synchro et proscrire tout polling capteur continu énergivore (lecture à la demande ou compteurs cumulatifs OS/Health Connect uniquement).
3. **Magasin des médias complets *(Images, Audio, Vidéo, Documents)* & Vignettes légères dans l'OPFS :** les photos, notes vocales/audio (`Opus/WebM` ou `AAC/M4A`), vidéos courtes et documents attachés sont stockés sous forme binaire brute hors SQLite dans l'OPFS (ou sous-dossier virtuel SAF `medias/`), garantissant une **disponibilité totale 100 % hors-ligne** et une réplication fiable par fichier binaire indépendant via `DeltaSync`. Les vignettes optimisées (`~10 Ko`) sont générées à l'import dans `ComputeWorker` ; les flux audio/vidéo et originaux pleine résolution ne sont chargés qu'à la lecture avec **révocation systématique des `Blob URL` au `unmount()`** afin de maintenir la RAM dans `15–25 Mo`.
4. **Registre unique vectoriel :** factorisation de tous les symboles d'icônes SVG dans un registre `<symbol>` unique, évitant la duplication de nœuds DOM.

---

## 6. Cadre Standard des Modules Indépendants (« Briques ») & Templates d'Archétypes

Afin de préserver la légèreté du code, l'indépendance totale des données et la liberté pour chaque utilisateur d'activer uniquement les outils utiles à son Carnet, chaque Template et chaque Carnet repose sur un **Triptyque Universel** indissociable — **1. Schéma déclaratif** *(modèle d'origine + surcharges utilisateur stockés dans `spaces`)*, **2. Briques Modulaires actives** *(`enabled_modules` sélectionnables dans la modale de sélection de modules, en référence `v1` `#modal-modules-selection`, gérée par `src/ui-kit/`)*, **3. Projections canoniques cloisonnées** *(enregistrements `records` rattachés par `owner_carnet_id`, liens typés `links`, facettes isolées `facets.<brique_id>` et index locaux `derived_indexes`)* — complété par les contrats ci-dessous.

### 6.1. Règles générales de création de tout futur Module indépendant (`BriquePlugin`)
- **Source unique de vérité :** l'ensemble des règles normatives impératives de création, de cycle `mount()`/`unmount()` « Zéro Trace », de purge chirurgicale `Option B`, de transfert inter-Carnets (`detecterUsageDansDonnees` & `preparerDestinationAvantTransfert`), d'audit pré-récupération des anciens Carnets, de confidentialité par défaut et de gestion des presets est consigné dans **[`REGLES_CONCEPTION_DEV.md §4.2`](./REGLES_CONCEPTION_DEV.md)**.

### 6.2. Règles générales de création de tout futur Template d'Archétype (`CarnetBlueprint`) & Migration v1
- **Source unique de vérité :** l'ensemble des règles normatives d'unicité métier, d'assemblage déclaratif JSON (`CarnetBlueprint`/`CarnetInstance`), de notice particulière obligatoire et d'isolation du module de migration historique `carnet1LegacyMigrator.ts` est consigné dans **[`REGLES_CONCEPTION_DEV.md §4.3`](./REGLES_CONCEPTION_DEV.md)**.

### 6.3. Application au 1er Module Indépendant (« États personnalisés »)
- **Séparation socle / module (en référence comportementale `v1` `/reference_historique_v1/src/domain/modulesAndStates.ts` & `.../etatsManagerModal.ts`) :**
  - **Socle permanent (hors modules) :** les **8 Statuts système verrouillés** (`Activé`, `Nouveau`, `En attente`, `Bloqué`, `Reporté`, `Terminé`, `Archivable`, `Supprimé`), leur gestion dans les paramètres du Carnet (en référence historique `v1` `refTables.statuts` et `#modal-parametres`), le critère de couleur, le masquage par défaut indépendant de `Terminé` et `Archivable` et les statuts de départ/récurrence demeurent toujours actifs.
  - **1er Module indépendant (`etats_personnalises`, Brique E dans `src/briques/etats/`) :** gère exclusivement la table libre d'états dans `spaces` et `facets.etats` (modèles prêts à l'emploi + modèle `Vierge`), les champs d'états personnalisés, les réglages `enabled_modules`, la modale autonome (en référence `v1` `#modal-etats`, générée par `src/ui-kit/`), le sélecteur dans l'éditeur et le badge affiché juste à gauche du badge de statut système.
- **Cycle de vie et rétrocompatibilité :**
  - *Agendas existants :* migration douce vers `Activé`/`Bloqué` sans doublon et injection du 8ᵉ statut système `Archivable` (sans collision avec un éventuel État personnalisé `v1` nommé « Archivable », conservé dans `facets.etats`) ; module activé si des libellés non système existaient déjà (migrés vers `facets.etats`), désactivé sinon.
  - *Désactivation / Changement de modèle :* **double confirmation** obligatoire avant purge complète « Zéro Trace » (`Option B`) des données d'états dans `facets.etats` ou fusion/écrasement d'un modèle existant.
  - *Propriétés financières :* `solde_du`, `gratuit`, acomptes et intérêts restent portés par les briques financières des archétypes concernés, totalement découplés de ce module.

### 6.4. Regroupement n°2 — Socle Initial des 10 Briques Fondatrices (`A`–`J`) d'un Catalogue Ouvert Extensible
Afin d'éviter des développements redondants, chaque archétype de l'`ANNEXE_1 §1` résulte de l'assemblage déclaratif d'un socle commun (`WBS`, `8 Statuts`, `Médias OPFS`, `Annuaire`, `.ics`, `Brique Transverse Paresseuse d'archivage`) et de **Briques optionnelles réutilisables appartenant à un catalogue ouvert sans plafond fixe** (grâce au Micro-Noyau aveugle et aux `facets.<brique_id>` du Magasin Canonique). Les **10 briques fondatrices (`A` à `J`)** ci-dessous constituent uniquement la **base initiale** appelée à être complétée par de nombreuses autres briques natives au fil de l'Étape 5 *(en plus des Modules déclaratifs utilisateur `facets.u_<id>` du Mode Expert)* :
1. **Brique A — Temps, Collisions & Tampons (`9` templates) :** `#1` Carnet d'échéances, `#12` Fêtes, `#19` Voyages *(fuseaux)*, `#27` Congés/RTT, `#28` Bénévolat, `#32` Flotte partagée, `#34` RDV Clientèle *(temps tampon)*, `#36` Gîtes *(anti-collision + battement)*, `#42` Planning d'équipe/Astres.
2. **Brique B — Cycles Hybrides Date / Compteur & Alertes (`10` templates) :** `#10` Entretien Maison/Auto, `#11` Abonnements Foyer, `#16` Jardin/Plantes, `#17` Habitudes, `#20` Animaux/Vétérinaire, `#23` Révisions Espacées *(J+1…J+60)*, `#24` Sport & Usure matériel, `#45` Sécurité/EPI/Habilitations, `#47` Échéances Fiscales/Assurances TPE, `#52` Contrats Entretien Clientèle.
3. **Brique C — Stock Quantifié, Seuils Mini, FIFO/DLC & Réassort (`7` templates) :** `#13` Cuisine/Anti-Gaspi, `#14` Courses, `#25` Cave/Bocaux *(FIFO)*, `#30` Stock Atelier/Camionnette, `#40` Fournisseurs, `#44` Traçabilité Hygiène/HACCP, `#50` Lots de Production/Récoltes.
4. **Brique D — Catalogue, Scan Caméra (ISBN/EAN) & Prêts / Consignation (`4` templates) :** `#2` Bibliothèque/Objets, `#18` Valises/Checklists *(reset 1 clic)*, `#37` SAV Comptoir & Courtoisie, `#49` Dépôt-Vente & Consignation.
5. **Brique E — Pipelines d'Avancement / Module « États personnalisés » (`10` templates) :** `#4` Projets/Chantiers (`WBS`), `#8` Achats/Ventes occasion, `#15` Garanties/Litiges perso, `#29` Interventions/Chantiers pro, `#33` Éditorial, `#35` Commandes Sur-Mesure, `#39` Prospects, `#41` Sous-Traitants *(dépendances)*, `#51` Photo/Livrables, `#56` Réclamations/Sinistres pro.
6. **Brique F — Moteur Financier Exact (Centimes, Acompte, Km, Patrimoine) (`6` templates) :** `#5` Comptes & Patrimoine, `#6` Comptes entre Amis, `#9` Locations Particuliers, `#31` Devis/Factures/Relances TPE, `#48` Notes de Frais & Km, `#55` Bons Cadeaux & Avoirs.
7. **Brique G — Rotation Équitable, Alternance & Tournées Multi-Sites (`5` templates) :** `#22` Ménage/Corvées tournantes, `#26` Garde alternée/Aidants, `#38` Marchés/Foires, `#53` Conciergerie Multi-Sites, `#54` Livraisons locales/Consignes.
8. **Brique H — Jauge d'Inscrits & Chrono / Forfaits d'Heures (`2` templates) :** `#43` Pointage & Forfaits d'heures prépayés, `#46` Formations & Émargement *(mutualise la jauge de `#28` et le chrono de `#24`)*.
9. **Brique I — Capture Libre, Matrice Relationnelle & Coffre Chiffré (`3` templates) :** `#3` Idées & Notes *(convertisseur inter-types)*, `#7` Santé *(Coffre AES-GCM)*, `#21` Cadeaux Anti-Doublon *(Matrice Personne × Occasion + PIN)*.
10. **Brique transverse J — Exports & Documents HTML A4 Autonomes :** devis/factures (`#31`), fiches chantier (`#29`), émargement (`#46`), bordereaux (`#49`), fiches transmission (`#26`), états de lieux (`#9`), notices templates.

---

## 7. Persistance Durable des Préférences de Thèmes & Couleurs (`Lot E.2.2`)

- **Existant & Migration :** en référence historique `v1`, le thème actif (`AppState.parametres.theme`) était sauvegardé dans la table `parametres` de chaque agenda (repris sans perte par `carnet1LegacyMigrator.ts`) ; sur le socle `v2`, il réside dans `spaces` (`app_global_preferences`) avec micro-cache visuel anti-flash `<= 3` clés dans `localStorage`.
- **Évolution prévue (`Lot E.2.2`, différé au `Palier 3C`) :** les réglages globaux de teinte d'accentuation et de couleur des occurrences d'éléments récurrents (stockés **par thème**) sont enregistrés dans la section globale synchronisée **`app_global_preferences`** de `spaces` (`ANNEXE_2 §2`, archives `.zip` et dossier Drive/SAF `'Cami-le-Carmalin'`), garantissant leur conservation après mise à jour comme après suppression/réinstallation de l'application.

---

## 8. Connecteurs Web Gratuits Non Figés & Notices HTML Autonomes par Archétype

- **Annuaire de connecteurs configurables (zéro dépendance figée) :** les sources en ligne pour les propositions de recettes (`Cuisine`) et l'identification/pré-remplissage botanique par nom ou photo (`Plantes`) sont décrites dans un registre éditable par l'utilisateur (ordre de priorité, bascule automatique sur source suivante si une API change ou disparaît, cache local SQLite/OPFS des fiches importées).
- **Flux inter-Carnets `Cuisine ⇄ Courses` :** échanges atomiques par lot (détection par rayon alimentaire configurable) via `links` sans duplication de code entre templates.
- **Notices particulières de templates :** contenus embarqués hors-ligne pour la modale de 1ʳᵉ ouverture et générés en fichiers HTML 100 % autonomes (`docs/*.html`, à l'image de `docs/mode-d-emploi.html`), mis à jour uniquement si modifié au build, précachés par `sw.js` et ouverts dans un nouvel onglet depuis `Menu Principal ➔ Documentation`.

---

## 9. Architecture Technique — Famille Unifiée des 3 Modules Transversaux (`Annuaires`, `Acteurs`, `Ressources partagées`) & Passerelle Universelle `.ics` (100 % `VEVENT`)

Conformément au cadre modulaire (`§6`) et à la règle de légèreté du DAG `v2` (`src/contracts/ ➔ src/compute/ ➔ src/ui-kit/` & `spaces`), la **famille unifiée de 3 modules transversaux** (Modale 4 *Référentiels partagés*) et la **Passerelle `.ics` obligatoire (`alwaysActive: true`)** reposent sur le Magasin Canonique sans aucune table SQL supplémentaire :

- **Modèle de données unifié des 3 Modules Transversaux (`0` nouvelle table SQL) :**
  - **1. Module `annuaires` (`alwaysActive: true`, `records` `owner_carnet_id IS NULL`) :**
    - `kind = 'person_physical'` : identité (civilité, prénom, nom, surnom, avatar), e-mail principal, mobile principal, coordonnées secondaires, adresse structurée, web/messageries, naissance, langue préférée, IBAN/BIC facultatif, notes, pièces jointes et `user_relations[]` ;
    - `kind = 'person_legal'` : raison sociale, type d'entité, logo, e-mail générique, standard, site web, secteur, adresses siège/facturation/secondaires, forme juridique, identifiant légal/fiscal générique (SIRET/SIREN), n° TVA, réf. client/contrat, IBAN/BIC, horaires, notes, pièces jointes et `user_relations[]` ;
    - **Affiliations N-à-N multi-rôles (`links`, `relation_type = 'affiliation'`) :** relie `source_id` (`person_physical`) à `target_id` (`person_legal`) avec `meta_json = { roles: string[], service?, email_pro?, tel_pro?, est_principal?, est_actif?, date_debut?, date_fin?, notes? }` ;
    - **Rôles vis-à-vis de l'utilisateur (`user_relations[]`) :** tableau `{ id: UUIDv7, roleTypeId, scopeLabel, carnetId?, notes? }`, types de rôles éditables & traduisibles (`i18n`) dans `spaces (kind = 'shared_catalog')`, indexés dans `derived_field_values` et purgés « Zéro Trace » si le `carnetId` référencé est supprimé ;
    - **Migration `v1 ➔ v2` (`carnet1LegacyMigrator.ts`) :** scinde automatiquement tout ancien contact v1 ayant un champ `entreprise` en 1 `person_physical` + 1 `person_legal` + 1 lien `affiliation`.
  - **2. Module optionnel `acteurs` (`Option A`, `src/briques/acteurs/`, livré dès `Tranche 4.3`, pré-coché sur Carnet `#1`) :** liste maîtresse modifiable des types de rôles dans `spaces (kind = 'shared_catalog')` (`5` rôles classiques v1 pré-remplis), activation sélective par Carnet dans `spaces.payload_json.enabled_actor_roles`, affectations multi-acteurs sur les fiches via `facets.acteurs` + `links (relation_type = 'actor_role')`.
  - **3. Module optionnel `ressources` (`Option R1` + `Option S1`, `src/briques/ressources/`, livré en `Étape 5`) :** ouvre le 3ᵉ onglet *« Ressources partagées »* dans la Modale 4 dès qu'actif sur `>= 1` Carnet. Stocke les ressources transversales (biens matériels, véhicules, lieux, services/prestations, personnes/compétences) dans `records` (`owner_carnet_id IS NULL`, `kind = 'shared_resource'`), classées selon un **catalogue modifiable des catégories de ressources** dans `spaces (kind = 'shared_catalog')`, articulé sans duplication avec `#32 Flotte`. **Progression générique ➔ nominative (`Option S1`) :** chaque affectation `ResourceAssignment` stocke `{ resource_id, required_qty >= 1, assigned_links[] }` pointant via `links` vers les 2 Annuaires ou des ressources nommées (zéro duplication de coordonnées), le besoin générique restant étant calculé dynamiquement par `Math.max(0, required_qty - assigned_links.length)`.
  - **Garde-fou « Zéro Trace » des références partagées (`REGLES_CONCEPTION_DEV.md §4.2`) :** désactiver `acteurs` ou `ressources` sur un Carnet purge exclusivement `facets.<brique_id>` et les `links` de ce Carnet, sans jamais altérer les fiches `owner_carnet_id IS NULL` ni les catalogues `shared_catalog` de la Modale 4.
- **Domaine pur de la Passerelle `.ics` (`src/compute/calendarTransferGateway.ts`, `< 400 l.`, 100 % `VEVENT`) :**
  - *Contrats TypeScript extensibles :* `CalendarTransferRecipientPreset` (`{ id, name, personIds, legalEntityIds, relationRoleIds?, freeEmails }`), `CalendarTransferGroupFallback` (`{ mode: 'exclude' | 'fallback_date', dateIso?, allDay: boolean, startTime?, durationMinutes?, persistBackToCarnet: boolean, perRecordOverrides? }`), `CalendarTransferConfig` (`{ defaultIncludeDescription, defaultIncludeNotes, defaultIncludeOwnCalendar: true, savedRecipientPresets }`) stockés dans `spaces`. **Abandon définitif de `VTODO` et de Google Tasks** : seul le standard universel **`VEVENT`** est généré.
  - *Conformité stricte RFC 5545 :* fins de ligne `\r\n`, pliage à **75 octets UTF-8** (sûr sur accents et emojis), échappement `\\` / `\,` / `\;` / `\n`, `UID` déterministe (`${carnetId}-el-${recordId}` ou suffixe occurrence virtuelle pour éviter les doublons à la réimportation), `DTEND;VALUE=DATE` exclusif (`date + 1 jour`), `ATTENDEE;CN=...;RSVP=TRUE:mailto:...`, `RRULE` avec `UNTIL`/`COUNT` si récurrence bornée.
  - *Option propre calendrier (`☑ Inclure aussi mon propre calendrier`, cochée par défaut) :* lit la destination `.ics` du profil courant (`spaces`, `kind = 'user_profile'`) ; cochée ➔ inclut l'utilisateur dans le `.ics` / envoi vers son propre calendrier ; décochée ➔ retire l'utilisateur des `ATTENDEE` et prépare le `.ics` uniquement pour les contacts.
  - *Helpers purs testables :* parsing multi-emails (séparateur espace, tolérance virgule/point-virgule) avec validation et dédoublonnage insensible à la casse, concaténation avec séparateur `────────────────────`, application de la proposition groupée sur les éléments sans date/heure, CRUD immuable des presets et parseur défensif 100 % rétrocompatible.
- **Interface & Câblage UI (`src/ui-kit/` & modale dédiée, `< 400 l.`) :**
  - *Composant vectoriel dédié :* icône Clay 3D satinée `'73B'` (`src/theme/clay3dSymbols.ts`, distincte de `'38B'`/`'42B'`, `>= 44×44 px`, `title` + `aria-label`, zéro `scale()`) accessible depuis la barre d'action, le panneau `Outils` et la fiche d'édition ; édition directe de la destination `.ics` utilisateur possible dans la modale si non encore renseignée.
  - *Persistance synchronisée :* listes de destinataires conservées dans `spaces` (`shared_catalog` / configuration du Carnet), jamais en `localStorage`.

---

## 10. Socle Extensible Jour 1 — 8 Prises Architecturales *(Création Libre, Multi-Médias Audio, Capteurs Multi-OS, Mode « Expert », Droits d'Étages & Multi-Utilisateurs)*

Pour permettre l'implantation naturelle du **Mode Simple** (`Étape 5` / `Palier 3C`), le branchement sans refonte du **Mode Expert** (`Jalon E.7`), de la **Distribution par Étages** (`Jalon E.8`) et du futur **Mode Multi-Utilisateurs** (sur un même appareil ou collaboratif entre appareils) spécifiés dans [`ANNEXE_1 §8–§9`](./ANNEXE_1_SPECIFICATIONS_FONCTIONNELLES.md) et encadrés par [`REGLES_CONCEPTION_DEV.md §2–§5`](./REGLES_CONCEPTION_DEV.md), **8 prises architecturales légères** sont intégrées dès l'**`Étape 3` (`Palier 3A`)** :

1. **Contrats déclaratifs unifiés dans `src/contracts/` (`0 octet` runtime) :**
   - `FieldDefinition` : `{ field_id: UUIDv7, kind: 'text' | 'multiline' | 'integer' | 'decimal' | 'money_cents' | 'date' | 'datetime' | 'boolean' | 'select' | 'multiselect' | 'rating' | 'contact_ref' | 'record_ref' | 'url_email_tel' | 'media_ref' | 'sensor_reading' | 'computed', label, description?, unit?, options?, media_subtypes?, sensor_binding?, formula_ast?, validation?, visible_if?, required?, show_in_list?, filterable?, sortable? }`. L'identifiant `field_id` est **immuable** et distinct de `label`.
   - `DataDictionaryEntry` : `{ key, shortLabelKey, descriptionKey, origin: 'stored' | 'computed', valueType, unit?, scope: 'core' | 'brique' | 'custom', ownerId? }` — registre central 100 % traduisible (`src/i18n/<lang>.json`) et **Zéro Trace** (disparaît dès que le champ, la brique ou le Carnet n'existe plus).
   - `SavedViewConfig` : `{ view_id, name, view_plugin_id, visible_fields, group_by_field?, calendar_date_field?, filters?, sort?, header_kpis? }` (utilisé en mono-vue simple en Mode Simple et en multi-vues nommées en Mode Expert).
   - `UserBlueprint` & `UserModuleDefinition` : structures JSON versionnées (`schema_version`) stockées dans `spaces` (`kind = 'user_blueprint' | 'user_module'`), exportables sans donnée privée (`.cami-template.json` / `.cami-module.json`).
   - `FormulaAstNode` : contrat réservé d'arbre syntaxique pur (opérateurs typés, références par `field_id`, agrégations `children`/`links`/`period`) sans aucune exposition UI avant `Jalon E.7`.
   - `EntitlementContract` *(7ᵉ prise)* : types `LicenseTier`, `CapabilityId`, `LicensePayload`, `EntitlementSnapshot` + champ déclaratif optionnel `required_capability?: CapabilityId` sur chaque `CarnetBlueprint` et `BriquePlugin`.
   - `UserContextContract` *(8ᵉ prise — Multi-Utilisateurs)* : types `UserProfile`, `UserMenuPreferences`, `CarnetAccessRule` (`'owner' | 'editor' | 'viewer'`) et `UserContextContract`.
2. **Un seul `FieldRegistry` déclaratif (`src/ui-kit/` + `src/renderer/`) :**
   - `UniversalRenderer` délègue le rendu de tout champ (formulaire, badge, colonne, filtre, tri) à ce registre unique de types atomiques, éliminant toute duplication entre les Templates d'usine, les champs du Mode Simple et les futurs Modules Expert.
3. **Espace canonique unifié (`spaces.kind` + `facets.custom` / `facets.u_<id>`) :**
   - Champs personnalisés d'un Carnet stockés dans `records.facets.custom[field_id]` ; données d'un futur Module utilisateur dans `records.facets['u_' + module_uuid]` (identifiant `u_<module_uuid>` inscrit dans `enabled_modules`).
   - Garantit dès le Jour 1 la compatibilité native avec `DeltaSync` (`HLC` + fusion champ par champ), `Unknown-Field Pass-Through`, purge chirurgicale **« Zéro Trace » (`Option B`)** et transferts inter-Carnets.
4. **Index local générique `derived_field_values` dans `derived_indexes` (`DataWorker`) :**
   - Table SQLite locale reconstruite automatiquement et **jamais synchronisée** : `(owner_carnet_id, field_key, record_id, val_num, val_int, val_text, val_date)` indexée sur `(owner_carnet_id, field_key, val_num)` et `(owner_carnet_id, field_key, val_date)`.
   - Permet de filtrer, trier et paginer (`30–80` lignes en `< 5 ms`) sur tout champ personnalisé (Mode Simple), sur les relations utilisateur (`user_relations[]`) comme sur les résultats pré-calculés des futures formules (Mode Expert), sans recalcul au défilement.
5. **Stockage multi-médias (`media_blobs`) & Interface universelle capteurs/système (`SensorAdapterContract`) :**
   - *Médias enrichis :* `media_blobs` gère dès le Jour 1 les sous-types `'image' | 'audio' | 'video' | 'document'` avec `mime_type`, `byte_size`, `duration_ms`, `sha256`, `thumbnail_blob_id` et chiffrement `vault_scope` si Carnet sensible ; capture audio via `MediaRecorder` (`Opus/WebM` ou `AAC/M4A`) si supporté, lecture paresseuse et révocation immédiate des `Blob URL` au `unmount()`.
   - *Ponts multi-plateformes sur le même contrat (`SensorAdapterContract`) :* contrat léger dans `src/contracts/` décrivant `sensor_kind` (`'steps' | 'geolocation' | 'audio_level' | 'orientation' | 'barometer' | 'nfc' | 'bluetooth_generic' | 'custom_import'`), `acquisition_mode` (`'instant_capture' | 'periodic_delta'`), `unit`, `isAvailableOnCurrentDevice()`, `requestConsent()` et `readMeasurement(period?)` :
     - **`WebSensorBridge`** (PWA navigateur tous OS) expose uniquement les APIs présentes sur l'appareil courant ;
     - **`NativeCapacitorSensorBridge`** (Android `.apk`/`.aab` `TYPE_STEP_COUNTER`/`Health Connect` + Apple iOS/iPadOS `.ipa` `CoreMotion`/`HealthKit` en `Jalon E.6`+) implémente le même contrat pour les capteurs matériels natifs ;
     - **`NativeDesktopBridge`** (emballages bureau Windows/macOS/Linux via `Tauri`) expose l'accès direct au système de fichiers local et aux périphériques sans restriction navigateur ;
     - *Repli universel :* si `isAvailableOnCurrentDevice() === false`, aucun bouton capteur n'est affiché et la valeur reste pleinement saisissable à la main ou importable.
6. **Sandbox de calcul déclaratif AST pur (`src/compute/formulaEngine.ts` — `Jalon E.7`) :**
   - Exécuté exclusivement dans le `ComputeWorker` paresseux existant (zéro Worker additionnel, zéro accès DOM/réseau, zéro accès aux Carnets chiffrés `vault_scope` verrouillés).
   - **Interdiction mécanique d'`eval()` et de `new Function()`** (vérifiée par `architectureGuard.test.ts`), validation d'un graphe **DAG sans cycle** à la sauvegarde de chaque formule/règle, quotas stricts de profondeur (max `32`) et d'opérations par évaluation, calcul monétaire exact en centimes `INTEGER` et génération d'exports HTML A4 par blocs déclaratifs échappés (zéro XSS).
7. **Prise Droits d'Étages neutre (`EntitlementGate` + `license_token` dans `spaces` — activée en `Jalon E.8`) :**
   - `src/kernel/entitlementGate.ts` branché dans `CommandBus` et `UniversalRenderer` dès l'`Étape 3` en mode passe-plat (*tout débloqué* en développement, zéro écran commercial visible tant que `E.8` n'est pas livré) + **simulateur d'étages** réservé au Mode Développeur dans *Réglages de cet appareil & Diagnostic* ;
   - Emplacement optionnel `license_token` dans `spaces` (`kind = 'app_global_preferences'`, jamais dans `localStorage`), prêt à recevoir la licence signée `Ed25519` sans aucune migration SQL ultérieure.
8. **Prise Multi-Utilisateurs prête dès le Jour 1 (`spaces.kind = 'user_profile'`, traçabilité auteur & ACL — `0` table SQL supplémentaire) :**
   - Profil utilisateur canonique dans `spaces (kind = 'user_profile', id = UUIDv7)` séparant les préférences personnelles synchronisées (identité, e-mail, destination `.ics`, lien `person_physical`, thème, personnalisation & ordre des menus, future langue) du singleton technique `app_global_preferences` (dossier externe, `DeltaSync`, rotation `.zip`, coffre) ; création silencieuse d'un profil par défaut au 1ᵉʳ lancement en usage solo (**zéro écran de login et zéro bouton grisé factice** tant que le jalon multi-utilisateurs n'est pas livré, `REGLES_UI.md §1.3`).
   - Profil actif stocké dans `local_device_kv` (`active_user_id`), colonnes légères `created_by TEXT` et `updated_by TEXT` dans `records`, `actor_user_id TEXT` dans `sync_journal`, et bloc extensible optionnel `ownership / acl` (`{ owner_user_id, visibility, members?: [{ user_id, role: 'owner' | 'editor' | 'viewer' }] }`) dans `spaces.payload_json` des Carnets. Couvre sans refonte le futur multi-profils local hors-ligne comme la collaboration multi-appareils (droits stricts côté serveur via `api_sync.php`).

---

## 11. Architecture de Distribution par Étages, Licences Hors-Ligne (`Ed25519`) & Services Managés (`Jalon E.8`)

Conformément aux règles normatives de [`REGLES_CONCEPTION_DEV.md §5.2`](./REGLES_CONCEPTION_DEV.md) et aux spécifications fonctionnelles de [`ANNEXE_1 §9`](./ANNEXE_1_SPECIFICATIONS_FONCTIONNELLES.md), le mécanisme d'étages tarifaires et de services s'articule en 4 couches étanches :

1. **Résolution déclarative par capacités (`src/kernel/entitlementGate.ts`) :**
   - Table déclarative unique reliant chaque étage (`'free' | 'plus' | 'complete' | 'expert'`) et chaque option/service additionnel à un ensemble de `CapabilityId` (`template:*`, `brique:*`, `view:*`, `feature:*`, `service:*`) et de quotas (`max_carnets`).
   - **Double verrouillage :**
     - *Logique (`CommandBus`) :* autorise **toujours** lecture, recherche, impression A4 et exports ouverts (`.zip`, `.xlsx`, `.ics`, HTML) même après expiration/downgrade ; bloque uniquement création/modification sur les capacités non autorisées ;
     - *Catalogue (`UniversalRenderer`) :* n'effectue l'`import()` dynamique d'une Brique ou du Mode Expert que si la capacité est active ; affiche les offres supérieures uniquement aux 3 points de catalogue prévus (`REGLES_UI.md §1.3`, Option A).
2. **Vérification cryptographique 100 % hors-ligne (`src/compute/licenseCrypto.ts`) :**
   - Jeton signé en **`Ed25519`** (clé publique unique embarquée dans le client ; clé privée strictement isolée côté serveur de facturation/génération) transportable en code court, QR code (transfert PC ➔ mobile), lien d'activation ou fichier `.cami-license`.
   - Contient : `{ schema_version, license_id, tier, addons[], issued_at, expires_at | null, grace_days, max_devices, sig }`.
   - *Modes de validité :*
     - **Licence perpétuelle (`expires_at: null`) :** valide indéfiniment hors-ligne (0 appel réseau après activation) ;
     - **Essai gratuit `30` jours :** jeton d'essai local horodaté sans carte bancaire ;
     - **Abonnement :** rafraîchissement silencieux optionnel (`GET /api/license/refresh`) quand le réseau passe, protégé par une **période de grâce hors-ligne** (ex. `+14 jours`) avant passage en mode Lecture seule.
3. **Persistance multi-appareils dans le Magasin Canonique :**
   - Le jeton signé réside dans `spaces` (`kind = 'app_global_preferences'`, clé `license_token`) et se synchronise automatiquement entre les appareils personnels de l'utilisateur via `DeltaSync`, tandis que l'état local d'appareil (simulation dev, cache de vérification) reste en Portée 2 (*Appareil courant*, `local_device_kv`, `§12.1`).
4. **Infrastructure externe découplée (déployée en 3 temps lors de la Phase 7 du `Jalon E.8`) :**
   - *Temps 1 (Vente directe légère) :* prestataire *Merchant of Record* (Lemon Squeezy / Paddle — gestion automatique TVA & factures UE/monde) ou Stripe + micro-webhook sécurisé (Cloudflare Worker ou script PHP) signant et envoyant la licence `Ed25519` ;
   - *Temps 2 (Stores mobiles optionnels) :* adaptateur de reçu Apple `StoreKit` / Google Play Billing émettant le même format de droits vers `EntitlementGate` sans toucher au code métier ;
   - *Temps 3 (Hébergement Cloud `DeltaSync` managé) :* le script `api_sync.php` (`§3.2` & `§12.3`) vérifie directement le droit `service:managed_sync` porté par la licence signée pour ouvrir le stockage managé chiffré.

---

## 12. Spécification Détaillée du Socle — Atelier `2B` (`✅ Stabilisé — 14/12/2026`, réouvrable)

> **STATUT :** Point de Stabilisation **`✅ Stabilisé (14/12/2026)`** clôturant l'**Étape 2 allégée** *(Phase 4 Socle — réouvrable à tout moment)* et couvrant intégralement les `10` points du Groupe 3 de l'[`Inventaire chronologique`](./Inventaire_Chronologique_Points_A_Definir_Ou_Modifier.md). Les règles normatives transversales restent en source unique dans [`REGLES_CONCEPTION_DEV.md`](./REGLES_CONCEPTION_DEV.md) et [`REGLES_UI.md`](./REGLES_UI.md).

### 12.1. Schéma SQL complet (DDL exact `SQLite-Wasm + OPFS` & politique de migrations)

Toutes les tables sont initialisées dans `DataWorker` (`opfs-sahpool`, `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = OFF` afin de tolérer l'arrivée hors ordre des deltas multi-appareils tout en vérifiant la cohérence applicative). Les poignées de dossiers externes (`FileSystemDirectoryHandle` / `writable_file_v1:*`) demeurent dans `IndexedDB` (`STORE_FSA_HANDLES`, conforme [`REGLES_CONCEPTION_DEV.md §5.1`](./REGLES_CONCEPTION_DEV.md)).

```sql
-- Structure 1 : Entités métier, arborescence WBS et entités transversales (owner_carnet_id IS NULL)
CREATE TABLE IF NOT EXISTS records (
  id                TEXT PRIMARY KEY,              -- UUIDv7
  owner_carnet_id   TEXT,                          -- NULL = entité transversale partagée (Annuaire, référentiels)
  parent_id         TEXT,                          -- Arborescence WBS illimitée
  kind              TEXT NOT NULL DEFAULT 'element',
  rank_key          TEXT NOT NULL DEFAULT 'a0',    -- Index fractionnaire lexicographique (drag & drop sans conflit)
  title             TEXT NOT NULL DEFAULT '',      -- '' si vault_scope IS NOT NULL
  time_mode         TEXT NOT NULL DEFAULT 'none'
                    CHECK (time_mode IN ('none','date_only','floating','zoned')),
  start_local       TEXT,                          -- YYYY-MM-DD ou YYYY-MM-DDTHH:mm:ss
  end_local         TEXT,
  start_tz          TEXT,                          -- Fuseau IANA (ex. 'Europe/Paris') si time_mode = 'zoned'
  end_tz            TEXT,
  start_utc_ms      INTEGER,                       -- Clé B-Tree UTC pour tri/collisions (< 5 ms)
  end_utc_ms        INTEGER,
  due_local         TEXT,                          -- Date/heure d'échéance optionnelle distincte de start_local (NULL si absente ; '' si vault_scope)
  due_utc_ms        INTEGER,                       -- Clé B-Tree UTC d'échéance (calendriers & alertes retard)
  reminders_json    TEXT NOT NULL DEFAULT '[]',    -- Liste JSON de ReminderRule[] (relatifs min/h/j/sem/mois ou date fixe + libellé court ; '[]' si vault_scope)
  status_code       TEXT NOT NULL DEFAULT 'active'
                    CHECK (status_code IN ('active','nouveau','en_attente','bloque','reporte','termine','archivable','supprime')),
  priority_code     TEXT NOT NULL DEFAULT 'normale'
                    CHECK (priority_code IN ('normale','important','urgent','critique','super')),
  facets_json       TEXT NOT NULL DEFAULT '{}',    -- Cloisonné : facets.<brique_id>, facets.custom, facets.u_<uuid>
  field_hlc_json    TEXT NOT NULL DEFAULT '{}',    -- Horloges HLC par champ / sous-clé de facette
  vault_scope       TEXT,                          -- NULL si en clair ; sinon ID du coffre AES-GCM-256
  encrypted_payload TEXT,                          -- Enveloppe AES-GCM { alg, iv, ct, key_id } si chiffré
  schema_version    INTEGER NOT NULL DEFAULT 1,
  created_by        TEXT,                          -- UUIDv7 du user_profile auteur (NULL sur migration v1)
  updated_by        TEXT,                          -- UUIDv7 du dernier user_profile modificateur
  created_at_ms     INTEGER NOT NULL,              -- Date automatique de création (lecture seule, immuable)
  updated_at_ms     INTEGER NOT NULL,              -- Date automatique de dernière modification métier (jamais altérée par synchro/réindex)
  hlc_updated       TEXT NOT NULL,
  archived_at_ms    INTEGER,                       -- Horodatage d'archivage logique interne (NULL si actif ; 100 % réversible)
  archive_pack_id   TEXT,                          -- Référence de lot externe si archive froide/externe (.cami-archive.zip / .pack)
  sealed_hash       TEXT,                          -- Empreinte SHA-256 si archive scellée probante non modifiable (Étape 5)
  trashed_at_ms     INTEGER,                       -- Horodatage entrée Corbeille (statut 'supprime', restaurable)
  deleted_at        TEXT                           -- Tombstone HLC de purge définitive (DeltaSync ; UUIDv7 jamais réutilisé)
);
CREATE INDEX IF NOT EXISTS idx_records_carnet_start   ON records(owner_carnet_id, deleted_at, start_utc_ms);
CREATE INDEX IF NOT EXISTS idx_records_carnet_due     ON records(owner_carnet_id, deleted_at, due_utc_ms);
CREATE INDEX IF NOT EXISTS idx_records_carnet_parent  ON records(owner_carnet_id, parent_id, rank_key);
CREATE INDEX IF NOT EXISTS idx_records_carnet_status  ON records(owner_carnet_id, status_code, trashed_at_ms);
CREATE INDEX IF NOT EXISTS idx_records_carnet_archive ON records(owner_carnet_id, archived_at_ms) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_records_global_start   ON records(start_utc_ms) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_records_hlc            ON records(hlc_updated);

-- Structure 2 : Graphe relationnel inter-entités, affiliations N-à-N multi-rôles et liens inter-Carnets sans duplication
CREATE TABLE IF NOT EXISTS links (
  id              TEXT PRIMARY KEY,                -- UUIDv7 (jamais réutilisé après purge)
  source_id       TEXT NOT NULL,
  target_id       TEXT NOT NULL,
  relation_type   TEXT NOT NULL,                   -- ex. 'affiliation', 'cross_ref', 'loan_borrower', 'rectification'
  meta_json       TEXT NOT NULL DEFAULT '{}',      -- ex. affiliation : { roles[], ... } ; lien rompu : { target_label_snapshot? } (strictement exclu si cible vault_scope)
  schema_version  INTEGER NOT NULL DEFAULT 1,
  hlc_updated     TEXT NOT NULL,
  deleted_at      TEXT
);
CREATE INDEX IF NOT EXISTS idx_links_source ON links(source_id, relation_type) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_links_target ON links(target_id, relation_type) WHERE deleted_at IS NULL;

-- Structure 3 : Registre déclaratif 100 % synchronisable (Portées 1, 3 et 4 + Profils Utilisateurs + Carnets combinés)
CREATE TABLE IF NOT EXISTS spaces (
  id              TEXT PRIMARY KEY,                -- UUIDv7 (ou singleton 'app_global_preferences')
  kind            TEXT NOT NULL
                  CHECK (kind IN ('carnet','meta_carnet','user_profile','user_blueprint','user_module','shared_catalog','app_global_preferences')),
  name            TEXT NOT NULL,
  template_id     TEXT,
  payload_json    TEXT NOT NULL DEFAULT '{}',      -- Config déclarative, category_id, MetaCarnetConfig, enabled_modules, ownership/acl ({ visibility: 'private'|'shared'|'public', owner_user_id, acl }), user_profile (role, locale, category_overrides, app_lock_config, pending_reset_envelope, allowed_app_mode, default_public_carnet_access, 3 droits création/partage, menus/thème/.ics), custom_fields, license_token, vault_keys (+ admin_recovery_envelope)
  field_hlc_json  TEXT NOT NULL DEFAULT '{}',
  schema_version  INTEGER NOT NULL DEFAULT 1,
  hlc_updated     TEXT NOT NULL,
  deleted_at      TEXT
);
CREATE INDEX IF NOT EXISTS idx_spaces_kind ON spaces(kind) WHERE deleted_at IS NULL;

-- Structure 4 : Index locaux reconstructibles & état local Portée 2 (100 % locaux, jamais dans sync_journal)
CREATE TABLE IF NOT EXISTS local_device_kv (
  key            TEXT PRIMARY KEY,                 -- device_id, active_user_id, density, zoom_prefs, button_label_mode, show_unsecured_badge, gdrive_session_enc, app_lock_device_config, dev_mode, sync_cursors, sensor_consents, trash_snooze, dev_tier_sim, diag_errors
  value_json     TEXT NOT NULL,
  updated_at_ms  INTEGER NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS derived_fts USING fts5(
  record_id UNINDEXED,
  owner_carnet_id UNINDEXED,
  title,
  body_text,
  tokenize = 'unicode61 remove_diacritics 2'
); -- Strictement alimenté pour vault_scope IS NULL AND deleted_at IS NULL

CREATE TABLE IF NOT EXISTS derived_field_values (
  owner_carnet_id  TEXT NOT NULL,
  field_key        TEXT NOT NULL,                  -- field_id UUIDv7, brique:prop ou user_relation:roleTypeId
  record_id        TEXT NOT NULL,
  val_num          REAL,                           -- Décimaux / mesures capteurs
  val_int          INTEGER,                        -- Montants exacts en centimes (money_cents) & entiers
  val_text         TEXT,
  val_date         TEXT,
  PRIMARY KEY (owner_carnet_id, field_key, record_id)
);
CREATE INDEX IF NOT EXISTS idx_dfv_num  ON derived_field_values(owner_carnet_id, field_key, val_num);
CREATE INDEX IF NOT EXISTS idx_dfv_int  ON derived_field_values(owner_carnet_id, field_key, val_int);
CREATE INDEX IF NOT EXISTS idx_dfv_date ON derived_field_values(owner_carnet_id, field_key, val_date);

-- Structure 5 : Journal canonique DeltaSync & métadonnées multi-médias hors SQLite
CREATE TABLE IF NOT EXISTS sync_journal (
  op_id           TEXT PRIMARY KEY,                -- UUIDv7
  hlc             TEXT NOT NULL,
  device_id       TEXT NOT NULL,
  actor_user_id   TEXT,                            -- UUIDv7 du user_profile auteur de l'opération (prêt collaboratif)
  entity_table    TEXT NOT NULL CHECK (entity_table IN ('records','links','spaces','media_blobs')),
  entity_id       TEXT NOT NULL,
  op_kind         TEXT NOT NULL CHECK (op_kind IN ('upsert_fields','delete_tombstone','purge_brique_facet')),
  patch_json      TEXT NOT NULL,                   -- Patch champ par champ + Unknown-Field Pass-Through
  schema_version  INTEGER NOT NULL DEFAULT 1,
  pushed_mask     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sync_journal_hlc    ON sync_journal(hlc);
CREATE INDEX IF NOT EXISTS idx_sync_journal_pushed ON sync_journal(pushed_mask, hlc);

CREATE TABLE IF NOT EXISTS media_blobs (
  id                 TEXT PRIMARY KEY,             -- UUIDv7
  sha256             TEXT NOT NULL,
  media_kind         TEXT NOT NULL CHECK (media_kind IN ('image','audio','video','document')),
  mime_type          TEXT NOT NULL,
  byte_size          INTEGER NOT NULL,
  duration_ms        INTEGER,                      -- Audio / Vidéo
  width              INTEGER,
  height             INTEGER,
  thumbnail_blob_id  TEXT,                         -- Vignette ~10 Ko (chiffrée aussi si vault_scope != NULL)
  vault_scope        TEXT,
  iv_b64             TEXT,                         -- IV AES-GCM propre au binaire si chiffré
  storage_state      TEXT NOT NULL DEFAULT 'local_only'
                     CHECK (storage_state IN ('local_only','synced','remote_stub','archived_cold','orphan_pending_gc')),
  archive_ref        TEXT,                         -- Nom/ID du fichier d'archive externe (.cami-archive.zip) si 'archived_cold'
  schema_version     INTEGER NOT NULL DEFAULT 1,
  hlc_updated        TEXT NOT NULL,
  deleted_at         TEXT
);
CREATE INDEX IF NOT EXISTS idx_media_sha   ON media_blobs(sha256);
CREATE INDEX IF NOT EXISTS idx_media_state ON media_blobs(storage_state, deleted_at);
```

- **Tables de projections locales additionnelles (Structure 4, alimentées paresseusement aux Étapes 4–5) :** `derived_calendar_occurrences` (occurrences développées de récurrences) et `derived_finance_rollup` (soldes en centimes `INTEGER`), toutes deux jetables, reconstruites localement et jamais synchronisées.
- **Politique de versionnage interne (`schema_version` / migrations) :** `PRAGMA user_version` suit le numéro de schéma SQLite (démarrant à `1`). Avant toute migration de schéma `N ➔ N+1`, `DataWorker` exécute `PRAGMA quick_check`, écrit une copie de sécurité OPFS `cami_pre_migration_v<N>.sqlite` *(accessible via bouton `[ Restaurer copie OPFS pré-migration ]` de la Modale 2)*, applique la migration dans une transaction unique, puis journalise l'horodatage dans `local_device_kv`.

### 12.2. Architecture et contrats TypeScript purs (`src/contracts/`, `0` octet runtime)

Le compartiment `src/contracts/` est découpé en **7 sous-modules courts (`120–250` l. chacun) + 1 barrel `index.ts`** contenant **exclusivement `export type` et `export interface`** *(interdiction stricte des `enum` runtime et des constantes exécutables afin de garantir `0` octet dans le bundle produit)* :

| Fichier | Contrats exportés (`export type` / `export interface`) |
| :--- | :--- |
| `src/contracts/core.ts` | `UUIDv7`, `HlcTimestamp`, `SchemaVersion`, `IsoLocalDateTime`, `TimeMode`, `SystemStatusCode` *(8 valeurs incluant `'archivable'`)*, `RecurrenceEndRule` *(`'none' \| 'date' \| 'duration' \| 'count'`)*, `RecurrenceIdempotencyKey` *(`seriesId`, `originDate`, `occIdx`)*, `ReminderRule` *(`kind: 'relative' \| 'fixed'`, `unit: 'minute' \| 'hour' \| 'day' \| 'week' \| 'month'`, `value`, `anchor: 'start' \| 'due'`, `label?`)*, `PriorityCode`, `ThemeId`, `DensityId`, `SupportedLocale` *(`'fr' \| 'en' \| 'nl' \| 'de' \| 'es' \| 'it'`)*, `ButtonLabelMode` *(`'icon_text' \| 'icon_only' \| 'text_only'`)*, `CalendarHeightMode` *(`'adaptive_week' \| 'weighted_month' \| 'fixed'`)*, `CarnetToneId`, `MediaKind`, `SettingsScopeId`, `UserRole` *(`'admin' \| 'standard'`)*, `AppMode` *(`'simple' \| 'expert'`)*, `CarnetVisibility` *(`'private' \| 'shared' \| 'public'`)*, `CarnetAccessLevel` *(`'none' \| 'read' \| 'write'`)*, `HeaderSecurityState` *(`'unsecured' \| 'locked_unencrypted' \| 'carnet_encrypted' \| 'all_encrypted'`)*, `ProgressPresentationMode` *(`'thin_bar' \| 'panel'`)* . |
| `src/contracts/store.ts` | `CanonicalRecord` *(incluant `createdBy?`, `updatedBy?`, `updatedAtMs`, `dueLocal?`, `dueUtcMs?`, `reminders?`, `archivedAtMs?`, `archivePackId?`, `sealedHash?`, `recurrenceOriginKey?`)*, `CanonicalLink` *(incluant `meta.targetLabelSnapshot?`, hors `vault_scope`)*, `CanonicalSpace`, `SpaceKind` *(incluant `'meta_carnet'` et `'user_profile'`)*, `MetaCarnetConfig`, `ResourceAssignment` *(`resourceId`, `requiredQty`, `assignedLinks[]`)*, `SyncJournalEntry` *(incluant `actorUserId?`)*, `MediaBlobMeta` *(incluant `'archived_cold'` & `archiveRef?`)*, `DerivedFieldValue`, `DeviceZoomPrefs` *(`dataScalePct`, `uiScalePct`, `pinchEnabled`)*, `LocalDeviceSettings` *(incluant `activeUserId`, `zoomPrefs`, `buttonLabelMode`, `showUnsecuredBadge`, `calendarMonthPrefs`, `devMode`)*, `DismissedDuplicatePair`, `DuplicateClassification` *(`'exact' \| 'valid_distinct' \| 'suspect'`)*, `PhysicalPersonFacet`, `LegalEntityFacet`, `SharedResourceFacet`, `AffiliationMeta`, `UserRelationItem`, `VaultKeyRing` *(incluant `adminRecoveryEnvelope?`)*, `VaultEnvelope`, `AppLockConfig` *(`mode: 'access_only' \| 'global_vault'`, `biometricsEnabled?`, `adminEscrowEnabled`)*, `AdminRecoveryEnvelope`, `PendingResetEnvelope` *(TTL `24 h`, révocable)*, `TextExportConfig`, `TrashPolicyConfig`, `ArchiveBatchMeta`, `ArchivePolicyConfig`. |
| `src/contracts/extensibility.ts` | **Prises Jour 1 (1 à 6 + 8 + Dictionnaire) :** `FieldDefinition`, `DataDictionaryEntry`, `SavedViewConfig`, `UserBlueprint`, `UserModuleDefinition`, `FormulaAstNode`, `SensorAdapterContract`, `UserProfile` *(incluant `role`, `locale`, `categoryOverrides`, `appLockConfig?`, `allowedAppMode`, `defaultPublicCarnetAccess`, `canCreatePrivateCarnet`, `canShareOwnCarnet`, `canCreatePublicCarnet`)*, `UserMenuPreferences`, `CarnetAccessRule` *(incluant `visibility`, `ownerUserId`, `acl`)*, `UserContextContract`. |
| `src/contracts/entitlements.ts` | **7ᵉ prise Jour 1 :** `LicenseTier`, `CapabilityId`, `QuotaId`, `LicensePayload`, `EntitlementSnapshot`, `EntitlementGateContract`. |
| `src/contracts/plugins.ts` | `BriquePlugin` (`required_capability?`, `alwaysActive?: boolean` *(pour les **10 briques socles obligatoires** hors *Sélection de modules* : WBS, 8 Statuts, Filtres/Tris/Recherche, Médias, Corbeille, Archivage Hybride, 2 Annuaires partagés, Passerelle `.ics`, Dédoublonnage et **`progress-feedback`**)*, `mount()`, `unmount()`, `detecterUsageDansDonnees()`, `preparerDestinationAvantTransfert()`, `purgeZeroTrace()`), `ViewPlugin`, `CarnetBlueprint` (`required_capability?`), `CarnetInstanceConfig`, `FieldRegistryContract`. |
| `src/contracts/commands.ts` | `CommandBusContract` *(rejet dur des mutations sur Carnet en Lecture seule, routage d'édition/création depuis Carnet combiné vers le Carnet source & propagation WBS atomique en `1` transaction `Undo`)*, `AppCommand` *(incluant verrou anti-double-soumission & chemin unique de complétion récurrente)*, `UndoableTransaction` (opérations inversibles `do` / `undo`, pile `30` actions de session), `UndoHistorySnapshot`, `UiNotification`, `PermanentBannerState`, `ProgressEvent`, `ProgressBusContract` *(seuil `250 ms`, phases pondérées/opaques, annulation `AbortController`)*. |
| `src/contracts/workers.ts` | Enveloppes RPC typées `DataWorkerRequest`/`Response` (requêtes paginées `30–80` lignes), `ComputeWorkerRequest`/`Response` *(incluant analyse 3 catégories de la brique `deduplication`)*, flux `ProgressEvent` *(Workers ➔ UI vers `ProgressBus`)*, `DeltaSyncStatus`, `OpfsGuardState`, `AnonymizedDiagnosticReport`, `I18nContract`. |
| `src/contracts/index.ts` | Ré-exports `export type *` uniquement. |

### 12.3. Protocole détaillé `DeltaSync`, robustesse des sessions Google Drive, fusion `HLC`, compaction & contrat `api_sync.php`

- **Robustesse des sessions Google Drive (`4` mécanismes v2 dès `Tranche 4.1`, `Arbitrage n°27`) :**
  1. *Persistance locale chiffrée (`local_device_kv`) :* la session Google Drive (`gdrive_session_enc`) est stockée chiffrée en **`AES-GCM`** dans `local_device_kv` (jamais en clair dans `localStorage`) pour survivre aux rechargements sans redemander de reconnexion inutile ;
  2. *Renouvellement silencieux proactif :* anticipation automatique avant expiration du jeton d'accès (~`50ᵉ` minute ou `< 5 min` restantes) sans interrompre la saisie ;
  3. *Vérification automatique au réveil :* contrôle léger de validité et reprise silencieuse sur `visibilitychange`, `focus` et `online` après mise en veille ou coupure réseau ;
  4. *Interception douce `401 / 403` & repli hors-ligne :* bascule transparente vers le travail local OPFS sans perte de modification, accompagnée d'un bouton discret **`Reconnecter Drive`** dans la barre de synchronisation *(+ ressource externe `Phase 7` : passage de l'écran de consentement OAuth Google Cloud du mode Test [expiration `7` jours] au mode **Production**)*.
- **Arborescence canonique du dossier externe (`Cami-le-Carmalin/`, Drives virtuels / Android SAF / dossier local) :**
  - `manifest.json` : `{ format_version: 2, snapshot_hlc, active_pack, archive_packs[], last_compacted_at, min_compatible_app_version }` ;
  - `snapshots/base_active.pack` et `snapshots/archive_YYYY.pack` : archives JSON compactées en `DeflateRaw` + empreinte `sha256` ;
  - `deltas/dev_<device_id>.jsonl` : 1 opération `sync_journal` JSON par ligne, écrite en mode append-only exclusivement par l'appareil propriétaire (`device_id` UUIDv7 conservé dans `local_device_kv`) ;
  - `medias/<sha256>.bin` & `medias/thumbs/<sha256>.bin` : fichiers binaires immuables dédupliqués par `sha256`, répliqués incrémentalement (uniquement les hashes absents du support distant, via les primitives SAF [`REGLES_CONCEPTION_DEV.md §5.1`](./REGLES_CONCEPTION_DEV.md)).
- **Règles exactes de fusion champ par champ par `HLC` :**
  - Format `HLC` lexicographique triable : `<epoch_ms_13digits_zero_padded>-<logical_counter_4hex>-<device_id_short>` ;
  - *Niveau 1 (colonnes cœur)* : chaque colonne de `records` et `spaces` possède son horloge dans `field_hlc_json` ; un champ distant remplace le champ local si et seulement si `remote_hlc > local_hlc` ;
  - *Niveau 2 (objets imbriqués `facets_json`)* : granularité par clé `facets.<brique_id>.<prop>` et `facets.custom.<field_id>` (une édition du titre sur PC et d'un État personnalisé sur smartphone fusionnent sans conflit) ; toute clé ou facette inconnue est conservée intacte (*« Unknown-Field Pass-Through »*) ;
  - *Listes ordonnées* : positionnement par `rank_key` (Fractional Indexing) évitant les réécritures en cascade et les collisions multi-appareils lors d'un glisser-déposer ;
  - *Opération `purge_brique_facet`* : estampillée `HLC`, supprime physiquement `facets.<brique_id>` sur tous les appareils lors d'une désinstallation confirmée `Option B` sans toucher aux autres facettes.
- **Compaction `.pack` & fenêtre des tombstones :** compaction proposée/exécutée dès `>= 500` opérations cumulées ou `>= 512 Ko` de deltas ; les tombstones `deleted_at` sont conservés au moins **`180` jours** avant purge de compaction ; si un appareil reconnecté possède un curseur local plus ancien que `manifest.snapshot_hlc`, il recharge proprement `base_active.pack` puis ne rejoue que ses deltas postérieurs sans jamais ressusciter un élément purgé.
- **Contrat HTTP/JSON du serveur optionnel `api_sync.php` (`PHP / MySQL`, CORS strict GitHub Pages) :**
  - Authentification par en-tête `Authorization: Bearer <token>` ; en mode hébergement managé (`Jalon E.8`), vérification complémentaire de l'en-tête `X-Cami-License` pour la capacité `service:managed_sync` ;
  - `GET /api_sync.php?action=status` ➔ `{ ok, server_time_ms, latest_hlc, snapshot_hlc, quota_used_bytes, quota_max_bytes }` ;
  - `GET /api_sync.php?action=pull&since_hlc=<hlc>&limit=500` ➔ `{ ok, ops: SyncJournalEntry[], has_more, next_hlc, require_snapshot_reset }` ;
  - `POST /api_sync.php?action=push` *(corps `{ device_id, ops[] }`, idempotent sur `op_id`)* ➔ `{ ok, accepted_op_ids[], latest_hlc }` ;
  - `HEAD / GET / PUT /api_sync.php?action=media&sha256=<hash>` pour la réplication incrémentale des binaires `media_blobs`.

### 12.4. Scénarios exacts des garde-fous `SQLite-Wasm + OPFS` (multi-onglets, refus propre `OPFS` bloqué, `PRAGMA quick_check`)

1. **Coordination multi-onglets (`navigator.locks` + `BroadcastChannel('cami_v2_opfs_bus')`) :** le pilote `opfs-sahpool` détenant un verrou exclusif `SyncAccessHandle` par origine, seul l'onglet leader ayant acquis le verrou `cami_v2_opfs_leader` ouvre SQLite. Tout second onglet bascule automatiquement en **mise en veille douce** *(zéro accès OPFS concurrent)* avec le **bandeau priorité 1** ([`REGLES_UI.md §5.4`](./REGLES_UI.md)) et le bouton `[ Basculer l'édition sur cet onglet ]` : au clic, envoi de `HANDOFF_REQUEST` ➔ le leader flush et ferme SQLite puis libère le lock et émet `HANDOFF_READY` ➔ le nouvel onglet acquiert le lock et ouvre la base en `< 150 ms` *(l'ancien leader passe proprement en veille)*.
2. **OPFS indisponible ou refusé — Abandon du mode temporaire RAM `12 Mo` & Refus propre en 3 écrans dédiés *(arbitré le 16/12/2026)* :** aucun lancement en mode RAM volatil afin de garantir zéro risque de perte de saisie. Avant de monter l'interface principale, le socle teste l'accès OPFS et, en cas d'échec, affiche l'écran pédagogique exact correspondant à la cause détectable :
   - **Cas 1 (`!window.isSecureContext`) :** *Connexion sécurisée requise* (`http://` non chiffré hors usage local ➔ ouvrir en `https://` ou installer l'application) ;
   - **Cas 2 (`typeof navigator.storage?.getDirectory !== 'function'`) :** *Mise à jour du navigateur nécessaire* (Chrome/Edge récent, Firefox `111+` ou Safari `15.2+`) ;
   - **Cas 3 (`OPFS` présent mais refusé à l'ouverture — `SecurityError` / `NotAllowedError` / `QuotaExceededError`) :** *Enregistrement sur votre appareil bloqué par le navigateur* *(les navigateurs fusionnant volontairement ces refus par mesure anti-pistage)*, présentant **2 blocs distincts** + bouton **`[ Réessayer après réglage ]`** :
     - *Bloc A (Fenêtre de navigation privée) :* ouvrir Cami le Carmalin dans une fenêtre normale ou l'installer sur l'écran d'accueil ;
     - *Bloc B (Fenêtre normale mais historique désactivé ou données de sites bloquées) :* afficher en priorité la marche à suivre exacte du navigateur détecté (*Firefox* `Paramètres ➔ Vie privée et sécurité ➔ Historique ➔ Conserver l'historique` / décocher *Toujours utiliser le mode de navigation privée* ; *Chrome / Edge / Brave* `Confidentialité et sécurité ➔ Paramètres des sites ➔ Données des sites sur l'appareil` ; *Safari* `Réglages ➔ Safari ➔ Avancé ➔ décocher Bloquer tous les cookies`), avec lien discret *« Voir pour un autre navigateur »*.
3. **Auto-contrôle d'intégrité (`PRAGMA quick_check`) & Reprise guidée :** exécuté silencieusement à chaque ouverture de `DataWorker`. Si le résultat diffère de `'ok'`, blocage immédiat de toute écriture et de tout envoi `DeltaSync` *(protection absolue de la copie distante)*, puis affichage d'une alerte critique persistante guidant l'utilisateur entre : (a) restauration de la copie OPFS pré-migration la plus récente, (b) reconstruction propre depuis le dossier externe `DeltaSync` (`base_active.pack` + deltas), ou (c) import d'une archive `cami_v2_backup_*.zip`.

### 12.5. Périmètre cryptographique (`vault_scope` & Coffre Global `V1` `AES-GCM-256`), verrouillage démarrage `U1`, récupération Option 2 & séquestre Administrateur (sur place / à distance)

- **Partitionnement clair / chiffré :**
  - *Conservés en clair pour le routage, l'ordre et `DeltaSync` :* `id`, `owner_carnet_id`, `parent_id`, `kind`, `rank_key`, `status_code`, `archived_at_ms`, `archive_pack_id`, `sealed_hash`, `vault_scope`, `schema_version`, `created_at_ms`, `updated_at_ms`, `hlc_updated`, `trashed_at_ms`, `deleted_at` ;
  - *Chiffrés dans `encrypted_payload` (`AES-GCM-256`, IV aléatoire 96 bits unique par écriture) :* `title`, dates/heures/échéances/rappels sensibles (`start_local`, `end_local`, `start_tz`, `end_tz`, `start_utc_ms`, `end_utc_ms`, `due_local`, `due_utc_ms`, `reminders_json`) et `facets_json` ; **interdiction stricte** de recopier en clair un titre issu d'un Carnet chiffré/verrouillé `vault_scope` dans `links.meta_json.target_label_snapshot` ;
  - *Médias chiffrés :* tout fichier `media_blobs` **et sa vignette** rattachés à un Carnet chiffré sont chiffrés individuellement en `AES-GCM-256` (`iv_b64` dédié) avant écriture OPFS / SAF / Drive *(et conservés strictement chiffrés dans tout fichier d'archive externe `.cami-archive.zip`, lisibles même après changement de PIN grâce au double enveloppement `DEK`)*.
- **Enveloppement multi-clés (`Key Wrapping`), Récupération Option 2 & Séquestre Administrateur (`Arbitrage n°27`) :**
  - Aucun compte ni PIN n'est imposé au premier démarrage *(profil facultatif Nom/E-mail modifiable dans l'Annuaire « Utilisateur »)* ;
  - À l'activation d'un chiffrement (`vault_scope` ou Coffre Global `V1(b)`), une clé symétrique aléatoire interne (`DEK` 256 bits) est générée dans `ComputeWorker` et stockée dans `spaces.payload_json.vault_keys` sous **trois enveloppes indépendantes** :
    1. `pinEnvelope` : `DEK` chiffrée par une clé dérivée du **PIN ou mot de passe** (`PBKDF2-SHA256`, itérations paramétrables `100 000` par défaut) ;
    2. `recoveryEnvelope` : `DEK` chiffrée par une **Clé de Secours aléatoire lisible de `24` caractères** *(ex. `CAMI-XXXX-XXXX-XXXX-XXXX-XXXX`)*, accompagnée d'un assistant de sauvegarde 100 % hors-ligne proposant : **Fiche de Secours HTML A4 imprimable**, export du fichier **`.key.json`** (Drive / USB / gestionnaire de mots de passe) et/ou ouverture pré-remplie du client mail (`mailto:` vers l'e-mail du profil) ;
    3. `adminRecoveryEnvelope` (**3ᵉ enveloppe de séquestre Administrateur `R-A`, cochée par défaut** en mode multi-utilisateurs, librement décochable) : `DEK` enveloppée par la clé du cercle d'administrateurs *(permettant aussi la récupération mutuelle dès `>= 2` administrateurs)*. En cas de perte simultanée du mot de passe, de la Clé de Secours et de l'indice, l'administrateur déverrouille temporairement la `DEK` pour réinitialiser l'accès sans jamais exposer le contenu des Carnets privés dans l'interface *(interdiction UI stricte + journal d'audit horodaté persistant)*. Si le séquestre avait été décoché, seule une réinitialisation destructive ciblée du coffre perdu (`R-C`, préservant tous les autres Carnets) reste possible ;
    4. `pinHint` *(facultatif)* : **indice personnel libre** *(jamais le PIN/mot de passe lui-même)* affiché en cas d'erreur de saisie.
  - En cas d'oubli du PIN/mot de passe, la Clé de Secours (ou `.key.json`) déverrouille la `DEK` **100 % hors-ligne** et permet de ré-envelopper instantanément un nouveau secret sans re-chiffrer les fiches ni perdre de données.
- **Verrouillage complet de l'application entière au démarrage (`Option V1` + `Option U1`, livré en `Étape 5`, biométrie native optionnelle en `Jalon E.6`) :**
  - *Option `V1` (facultatif, désactivé par défaut) :* choix libre entre code PIN (`4–12` chiffres) ou mot de passe alphanumérique, écran plein bloquant avant tout montage de données, temporisation progressive anti-force brute, verrouillage auto configurable (`15 min` d'inactivité / `60 s` sur `visibilitychange` par défaut, modifiables + bouton *« Verrouiller maintenant »*). Mode **`V1(a)`** *(verrouillage d'accès par défaut, `FTS5` rapide, cumulable avec `vault_scope`)* **+** case optionnelle **`V1(b)` Coffre Global `AES-GCM-256`** opérant un **déchiffrement et chiffrement transparent à la volée en mémoire RAM** *(la `DEK` reste exclusivement en RAM de session, jamais de déchiffrement intégral sur disque ; purge immédiate au verrouillage)* ;
  - *Portée `U1` :* par appareil dans `local_device_kv` en mode solo (Modale 2), et par profil dans `spaces (kind = 'user_profile')` en mode multi-utilisateurs ;
  - *Deux canaux d'intervention Administrateur (sur place OU à distance) :*
    1. **Sur l'appareil de l'utilisateur :** l'administrateur s'authentifie sur place ➔ déverrouillage transitoire de la `DEK` en RAM ➔ fermeture immédiate de la session admin ➔ l'utilisateur définit aussitôt son nouveau PIN/mot de passe ;
    2. **À distance :** soit automatiquement via **`DeltaSync`** (`pendingResetEnvelope` écrite sur le profil utilisateur, chiffrée `AES-GCM-256` par un code unique temporaire révocable valable **`24 h`** transmis par un autre canal, permettant à l'appareil utilisateur de ré-envelopper sa `DEK` à réception), soit **100 % hors-ligne** via un micro-fichier **`.cami-reset` (`< 2 Ko`)** ou un **QR code** accompagné du même code unique (en `V1(a)`, un simple code unique temporaire suffit).
  - *Recherche & Pastille en-tête (`Option H1`) :* aucune ligne `vault_scope IS NOT NULL` (ou sous `V1(b)`) n'est jamais indexée en clair dans `derived_fts` sur disque OPFS (recherche en RAM `DataWorker` purgée au verrouillage) ; l'en-tête de Carnet affiche la pastille cliquable à `4` états (`HeaderSecurityState`, [`REGLES_UI.md §5.1`](./REGLES_UI.md)).

### 12.6. Cycle de vie Corbeille (`Supprimé`), Prises d'Archivage Hybride (`Archivable`), avertissement de seuil, GC médias orphelins & jauge disque

- **Corbeille & Rétention (Option A enrichie) :** un élément supprimé passe à `status_code = 'supprime'` avec horodatage `trashed_at_ms` et reste restaurable en 1 clic depuis le double accès Corbeille ([`REGLES_UI.md §5.1 & §6.2`](./REGLES_UI.md)). Par défaut, la **conservation en Corbeille est illimitée** *(zéro purge silencieuse sur les Carnets rarement ouverts)*, avec délai automatique **optionnel** réglable par Carnet dans la Modale 3 (`Désactivé` par défaut, ou `30` / `60` / `90` jours). La purge définitive exige une **double confirmation** (`ConfirmDialog`) et écrit le tombstone `deleted_at`. Les éléments au statut `Archivable` ou déjà archivés ne sont **jamais** touchés par une purge de Corbeille.
- **Prises Jour 1 d'Archivage Hybride & Brique Transverse Paresseuse (implémentation UI complète en `Étape 5`, zéro contrôle factice avant) :**
  - *Brique Transverse Paresseuse (`alwaysActive: true`, `import()` à la demande, `0` octet au boot) :* toujours active dans 100 % des Carnets et **absente de *Sélection de modules*** (impossible à désinstaller, zéro risque de purge « Zéro Trace » d'archives).
  - *Deux modes complémentaires au choix (`1C`) :* (a) **Archivage logique interne** (`archived_at_ms` non nul dans SQLite, hors vues quotidiennes, consultable/recherchable via *« Inclure les archives »*, 100 % réversible) ; (b) **Sortie physique externe par lot à la demande** (non limitée au rythme annuel : lots suggérés par période/ancienneté/projet/poids **ou** sélection multiple libre sur filtres multicritères) vers un fichier autonome `.cami-archive.zip` / `snapshots/archive_<lot>.pack`, avec **relecture et vérification `SHA-256` obligatoires** avant retrait de la base active (ou délestage sélectif `storage_state = 'archived_cold'` + `archive_ref`), consultation en lecture seule dans Cami et chargement asymétrique par appareil (`local_device_kv` : smartphone léger vs PC complet).
  - *Invariants de sécurité métier :* blocage si dette/facture non soldée (`solde_du > 0`), bien détenu ou sous-élément WBS encore actif ; génération d'un **report à nouveau comptable** avant sortie physique d'un exercice financier ; liens `links` préservés sans erreur avec badge `(Archivé)` / référence du pack externe ; **scellement probant non modifiable (`sealed_hash` `SHA-256` + avenant lié via `links`)** pour Factures `#31`, HACCP `#44`, EPI `#45`, Notes de frais `#48` ; chiffrement `vault_scope` intégralement maintenu ; **consultation/recherche/export garantis à vie** même en cas de rétrogradation d'étage (`Jalon E.8`, Zéro prise d'otage).
- **Avertissement discret de seuil à l'ouverture d'un Carnet :** à l'ouverture d'un Carnet, `DataWorker` évalue en `< 1 ms` par simple agrégation SQL (`SUM(byte_size)` / `COUNT(*)`) le poids cumulé des médias rattachés à la Corbeille et des médias orphelins éligibles au nettoyage. Si ce volume dépasse le seuil paramétrable *(par défaut **`>= 50 Mo`** ou **`>= 200` éléments en Corbeille**)*, une notification non bloquante informe l'utilisateur avec accès direct vers la Corbeille / le Nettoyage et une action *« Me le rappeler dans 30 jours »* mémorisée dans `local_device_kv`.
- **Nettoyage des médias orphelins (Garbage Collector) :** un fichier binaire `media_blobs` n'est jamais supprimé lors de la mise en Corbeille *(protection de `Undo` et de la restauration)* ni s'il est référencé par un élément `Archivable` ou en archive logique (`archived_at_ms IS NOT NULL`) ; lors d'un délestage froid (`storage_state = 'archived_cold'`), le binaire local n'est libéré qu'après **vérification `SHA-256` du fichier externe**. Un média devient éligible (`storage_state = 'orphan_pending_gc'`) puis est effacé physiquement d'OPFS et de la cible externe uniquement lorsqu'il n'est plus référencé par aucun `records` actif, archivé ou en Corbeille, absent de la pile `Undo` active et au-delà de la marge de sécurité post-tombstone *(ou sur déclenchement manuel confirmé depuis la Modale 2)*.
- **Jauge d'espace disque (Modale 2 — État technique & Diagnostic local) :** affiche la répartition claire `Base SQLite & index` · `Photos / Audios / Vidéos / Documents` · `Corbeille & médias orphelins récupérables`, complétée par `navigator.storage.estimate()` et le bouton `[ Nettoyer les médias orphelins ]`.

### 12.7. Mise à jour PWA (`sw.js`), Fuseaux horaires IANA / `DST`, Diagnostic local anonymisé & `i18n` (`6` langues cibles)

- **Stratégie de mise à jour PWA (`sw.js`) sans interruption :** `public/sw.js` bascule sur `CACHE_PREFIX = 'cami-le-carmalin-v2-'`, **retire tout `self.skipWaiting()` inconditionnel de `install`** (afin que l'état `waiting` fonctionne réellement), purge toute référence morte `firebase` et précache les chunks JS/CSS, Workers et `.wasm` dès l'installation via le manifeste `SW_PRECACHE_MANIFEST` injecté par `vite.config.ts`. Lorsqu'un nouveau Service Worker passe en état `waiting`, le noyau interroge `ModalStack` : tant qu'une modale de saisie ou un formulaire modifié (*dirty*) est ouvert, l'annonce est **différée** ; dès la fermeture, le **bandeau priorité 2** *« Nouvelle version prête »* + `[ Actualiser ]` ([`REGLES_UI.md §5.4`](./REGLES_UI.md)) déclenche le message `SKIP_WAITING` puis un rechargement propre sur `controllerchange` sans toucher aux données OPFS. Sur un appareil reconnecté après plusieurs mois hors-ligne, le précache versionné se met à jour atomiquement puis enchaîne `PRAGMA quick_check` ➔ copie OPFS pré-migration ➔ migrations SQL ➔ `DeltaSync`.
- **Gestion des fuseaux horaires IANA & changements d'heure (`DST`) :**
  - Les `4` valeurs de `records.time_mode` distinguent explicitement `'none'` *(intemporel)*, `'date_only'` *(journée / multi-jours `YYYY-MM-DD`)*, `'floating'` *(heure murale locale invariante en voyage, ex. routine ou médicament à `08:00`)* et `'zoned'` *(instant ancré à un fuseau IANA tel que `Europe/Paris` ou `America/New_York`, ex. vol ou visio internationale)* ;
  - *Récurrences & passage heure d'été/hiver (`DST`, conforme RFC 5545) :* l'heure murale locale est toujours préservée ; une occurrence tombant dans l'heure inexistante du printemps *(ex. `02:30` en Europe)* est décalée de façon déterministe vers l'heure valide immédiatement suivante (`03:00` / `+1 h`), et une occurrence tombant dans l'heure doublée d'automne retient systématiquement la **première occurrence** *(avant recul d'horloge)*.
- **Rapport de diagnostic technique local anonymisé (Modale 2 — *État technique & Diagnostic local*) :** construit localement à la demande via une **liste blanche stricte** garantissant zéro donnée personnelle *(aucun titre, nom, e-mail, identifiant de Carnet ni chemin disque)* et zéro appel réseau : `app_version`, `db_schema_version`, `platform_os`, `browser_engine`, `storage_mode` (`opfs-sahpool` | `opfs_blocked`), `storage_persisted`, `quota_usage_bytes` *(SQLite / Médias / Corbeille)*, `quick_check_status`, `sw_state`, `sync_transport_type` *(sans URL ni identifiant de compte)*, `counts` *(nb Carnets, éléments, liens, médias)* et les `20` derniers codes d'erreur techniques anonymisés — copiable en 1 clic ou téléchargeable en `.json`.
- **Architecture `i18n` multilingue (`6` langues cibles : `fr, en, nl, de, es, it`, `Arbitrage n°27`) :**
  - Structure JSON plate par langue (`src/i18n/<lang>.json`) à clés hiérarchiques en `snake_case` préfixées par domaine (`common.*`, `header.*`, `modal_global.*`, `modal_device.*`, `modal_carnet.*`, `modal_shared.*`, `status.*`, `banner.*`, `blocked.*`, `opfs_blocked.*`, `vault.*`, `trash.*`, `diagnostic.*`, `first_run.*`) garantissant mécaniquement le vocabulaire exclusif *« élément / sous-élément / Carnet / Calendriers »* ;
  - Chargement dynamique paresseux via **`import()`** (seule la langue active pèse dans le bundle chargé) + formatage localisé via l'API standard **`Intl`** (dates, nombres, devises) ; helper pur `t(key, params?)` (~30 lignes, zéro librairie externe) prenant en charge l'interpolation `{nom}`, les pluriels `_zero` / `_one` / `_other` et un repli sûr sur `fr` puis la clé brute. Le socle `i18n` + `fr.json` sont livrés dès l'`Étape 3` (zéro sélecteur factice), puis les `5` autres dictionnaires et le sélecteur automatique dans le Profil Utilisateur (Modale 1) en **`Étape 5`**.

### 12.8. Spécifications de Finition Technique & UX — Phase `2C` & Arbitrages `n°24–27` (`✅ Arbitré le 16/12/2026`)

1. **Moteur `SQLite-Wasm`, build Vite, `tsconfig` strict & documentation Socle :**
   - Paquet officiel **`@sqlite.org/sqlite-wasm`** (`.wasm` ~`0,8–1 Mo`, `opfs-sahpool` et `FTS5` intégrés, zéro `COOP/COEP`) ;
   - `vite.config.ts` : `worker: { format: 'es' }`, `optimizeDeps.exclude: ['reference_historique_v1', '@sqlite.org/sqlite-wasm']`, réactivation de `minify: 'esbuild'`, `cssMinify: true` et `cssCodeSplit: true` (Micro-Noyau `< 15 %`), ajout `AddType application/wasm .wasm` (+ `DEFLATE`) dans `.htaccess`, et injection `SW_PRECACHE_MANIFEST` dans `dist/sw.js` ;
   - `tsconfig.json` en **`"strict": true`** (excluant `src/**/*.worker.ts`) + **`tsconfig.worker.json`** (`"lib": ["ES2022", "WebWorker"]`) vérifiés conjointement par `npm run lint` ;
   - `public/docs/mode-d-emploi.html` remplacé dès le Socle par un **Guide de démarrage v2 autonome léger** (`~10 Ko`, thèmes clair/sombre, 4 portées, sauvegardes `.zip`).
2. **Abstraction testable `SqlStorageDriver` & Tests SQLite sous Node :** interface interne `SqlStorageDriver` (`src/data-engine/sqlDriver.ts`) implémentée par `OpfsSahpoolDriver` côté navigateur et par `NodeSqliteTestDriver` (`src/__tests__/helpers/`, adossé à **`node:sqlite` `DatabaseSync(':memory:')`** natif de Node `22+`, zéro dépendance supplémentaire) pour tester réellement DDL, migrations, pagination `30–80` l., `FTS5` hors `vault_scope`, `HLC` et `PRAGMA quick_check` sous `npm run test:storage`.
3. **Format complet de l'archive `.zip` (`cami_v2_backup_AAAA-MM-JJ.zip`) & Modes de restauration :**
   - *Contenu :* `LISEZ-MOI.txt` à la racine + **`data/`** (`manifest.json` avec `sha256_data` + `spaces.jsonl`, `records.jsonl`, `links.jsonl`, `media_blobs.jsonl` — source technique fidèle utilisée par l'application à l'import) + **`lecture_humaine/`** (`carnets.csv`, `elements.csv`, `liens.csv` en `UTF-8 BOM` / séparateur `;`, protection anti-formules Excel, **titres de colonnes en français simple issus du `DataDictionary`**, **vraies valeurs humaines résolues** au lieu d'IDs bruts, et **`Dictionnaire_donnees.csv` / onglet `Légende`** généré dynamiquement uniquement pour les champs réellement présents [coché par défaut avec option de décochage]) + **`medias/`** (option cochée par défaut) ;
   - *Carnets protégés par PIN (`vault_scope`) à l'export :* case **décochée par défaut** pour inclure ces Carnets en clair dans `lecture_humaine/*.csv` ; si décochée, explication claire qu'ils restent chiffrés (absents des CSV, récupérables uniquement avec l'application + PIN/Clé de Secours) ; si cochée, déverrouillage PIN/Clé de Secours requis + avertissement explicite de mise en clair *(déchiffrement en RAM uniquement)* ;
   - *Import / Restauration :* aperçu préalable des volumes + **(1) Fusion intelligente par défaut** avec sous-case décochée par défaut **`☐ Restaurer aussi les éléments supprimés depuis cette sauvegarde`** *(réinjectant les éléments supprimés avec un nouvel horodatage `HLC` frais afin que `DeltaSync` propage la récupération)* ; **(2) Remplacement complet** *(copie OPFS pré-restauration automatique + double confirmation `ConfirmDialog`, tout en préservant `local_device_kv`)*.
4. **`UUIDv7`, `HLC` anti-dérive & `Fractional Indexing` (`rank_key`) :**
   - `UUIDv7` pur (RFC 9562, compteur monotone 12 bits intra-milliseconde + 62 bits `crypto.getRandomValues()`, zéro dépendance) ;
   - `HLC` protégé par **`MAX_DRIFT_MS = 300 000 ms` (`5 min`)** : un delta distant dépassant `now + MAX_DRIFT_MS` n'avance pas l'horloge locale au-delà du plafond, déclenche une alerte claire et journalise `HLC_DRIFT_DETECTED` dans les `20` erreurs de la Modale 2 ;
   - `rank_key` pur en alphabet base-62 ASCII (`0-9A-Za-z`, triable `BINARY` SQLite) avec rééquilibrage atomique local limité aux frères du même `(owner_carnet_id, parent_id)` dès qu'une clé dépasse **`64` caractères**.
5. **Pile `Undo / Redo` scopée par Carnet & Brouillons `FormDrafts` :**
   - Pile `Undo / Redo` en RAM dans `src/kernel/undoStack.ts` **scopée par Carnet** (`30` actions/Carnet, plafond global `60` en RAM) ; chaque entrée mémorise `(entityId, expectedHlc)` pour une invalidation ciblée sur mise à jour distante `DeltaSync` (expliquée via le niveau `4B` de `NotificationStack`) ; purgée immédiatement au verrouillage d'un Carnet `vault_scope` ;
   - `FormDrafts` persistés dans `local_device_kv` (`draft:<formType>:<carnetId|global>:<recordId|new>`, debounce `400 ms`, expiration `14` jours, bandeau discret *Reprendre / Ignorer*), **strictement interdits sur disque pour tout Carnet chiffré `vault_scope`** (RAM de session uniquement).
6. **Filet anti-crash global (`src/kernel/crashGuard.ts`) & Icônes Clay 3D (`src/theme/`) :**
   - `crashGuard.ts` : écoute `error`, `unhandledrejection`, `worker.onerror`, `onmessageerror` + watchdog RPC (`15 s` `DataWorker`, `30 s` `ComputeWorker`), tampon circulaire `20` erreurs anonymisées (`local_device_kv` + miroir RAM), 1 relance auto `ComputeWorker` / 1 redémarrage contrôlé `DataWorker`, sinon **Écran de Secours Minimal en DOM pur** (`[ Recharger ]`, `[ Télécharger le diagnostic anonymisé (.json) ]`, `[ Ouvrir en mode sans échec ]`) ;
   - Icônes Clay 3D transplantées dès `3.1` dans **`src/theme/clay3dSymbols.ts`** (`1B`–`72B` + emplacement `73B`, `.trash-icon-svg`, `#brand-logo`) et **`src/theme/icons.ts`** (sprite `<svg hidden>` unique + fabriques DOM pur).
7. **Compléments `Points 1 à 5 ter` arbitrés le `16/12/2026` :**
   - *Synchro avancée dès Carnet `#1` :* le connecteur `DeltaSync` pour **Dossier local, Google Drive et Android SAF** est avancé pour être directement opérationnel avec le Carnet `#1` (OneDrive, `api_sync.php` et migration v1 complétés ensuite) ;
   - *Dictionnaire central `DataDictionary` (`src/contracts/` + `src/i18n/`, posé en `3.1`) :* 100 % traduisible dans les futures langues et « Zéro Trace » dès qu'un champ/brique/Carnet disparaît ;
   - *Mode Développeur local (`3.1`) :* interrupteur Modale 2 + `5` clics rapides sur la version du Menu `☰` (inspecteur lecture seule des **10 briques socles obligatoires** `alwaysActive`, simulateur d'étages, diagnostics avancés) ;
   - *Menus allégés `Option M1` & 8ᵉ Prise Jour 1 Multi-Utilisateurs :* suppression des 5 lignes pliables et du DnD en-tête v1, composition/ordre synchronisés dans `spaces (kind = 'user_profile')`, libellés par appareil dans `local_device_kv`, débordement mobile non destructif, et socle multi-utilisateurs (`user_profile`, `active_user_id`, `created_by`/`updated_by`, `actor_user_id`, `ownership/acl`) sans écran de login ni bouton factice en solo.
8. **Compléments `Points 6 à 10` arbitrés le `16/12/2026` (`Arbitrage n°25`) :**
   - *Barre d'action unique fixe sous l'en-tête (`3.1` / `4.1`) :* séparation `activeRecordId` (`0` ou `1`) / `expandedIds` (multiple libre), plier/déplier au clic/toucher 100 % conservé, `selectedIds` jamais réinitialisé lors d'un dépliage ou d'une édition (bascule réversible avec `[ ← Sélection (N) ]`), ancrage fixe hors scroll (`--cami-active-bar-height`, zéro double barre empilée) ;
   - *Calendrier mensuel & Cadrage viewport `Option 8A` (`3.1` / `4.3` / `E.5`) :* 3 modes de hauteur (`adaptive_week` défaut + plafond configurable, `weighted_month`, `fixed`) + zoom global + zoom 1 case (`4.3`) + multi-cases (`E.5`) stockés dans `local_device_kv` ; conteneur `100dvh` (`overflow: auto`, `overscroll-behavior: contain`, en-têtes/colonnes `sticky`) sur toutes les vues principales, avec ascenseurs visibles collés aux bords sous `@media (pointer: fine)` et barres d'ascenseur masquées au profit du glisser tactile (`touch-action: pan-x pan-y`) sous `@media (pointer: coarse)` ;
   - *Symboles vectoriels de récurrence (`3.1`, `src/theme/icons.ts`) :* `<symbol id="cami-ico-recurrence">` + variante `<symbol id="cami-ico-recurrence-exception">` pour les occurrences isolées modifiées/détachées (toutes vues + détail + `@media print`) ;
   - *`9ᵉ` Brique Transverse Paresseuse obligatoire (`alwaysActive: true`) de Dédoublonnage (`deduplication`) & Plan anti-doublons V2 (`3.2`, `4.1`, `4.4`, `4.5`) :* `UUIDv7` immuable dès création, chemin unique `CommandBus` de complétion récurrente + **clé d'idempotence déterministe `(series_id, origin_date, occ_idx)`** + verrou anti-double-soumission + identifiant stable dans exports CSV/`.xlsx` ; moteur `ComputeWorker` en **3 catégories** (*Vrais doublons* pré-cochés + rattachement WBS/`links`/`media_blobs` · *Faux doublons valides* conservés à 100 % + réparation silencieuse en `UUIDv7` distincts des anciens `uid` v1 clonés · *Faux doublons invalides/suspects* arbitrés côte à côte avec *Garder A/B*, *Fusionner*, *Relier par `links`* en inter-Carnets ou *Tout conserver* par défaut), déclenché automatiquement quand utile (`.zip`, alerte douce création/duplication, import tableur, migration `v1 ➔ v2`) ou manuellement (`Outils` / Modale 3, intra-Carnet ou inter-Carnets), avec mémoire anti-répétition (`dismissed_duplicate_pairs`) et **isolation cryptographique absolue des Carnets chiffrés (`vault_scope`)**.
9. **Compléments Série 2 (`6` points) arbitrés le `16/12/2026` (`Arbitrage n°26`) :**
   - *Gouvernance Multi-Utilisateurs enrichie (`8ᵉ` Prise Jour 1, UI complète en `Étape 5`, 100 % silencieuse en solo) :* 1ᵉʳ profil créé = `admin` par défaut, multi-admins égaux, règle anti-blocage interdisant la rétrogradation ou suppression du dernier admin actif (`4B`), `allowed_app_mode: 'simple' | 'expert'` défini par utilisateur (`'simple'` par défaut pour un nouvel utilisateur standard), Carnets `visibility: 'private'` par défaut (invisibles à tous sauf leur créateur jusqu'à partage `'shared'` ou `'public'`), `default_public_carnet_access` à **`'read'` (`Lecture seule`) par défaut**, `3` droits distincts (`can_create_private_carnet`, `can_share_own_carnet`, `can_create_public_carnet`), et sur Carnet en Lecture seule **retrait complet du DOM de toute création, modification et suppression + rejet dur `CommandBus`** + message discret en entête ;
   - *Champs temporels socle & Carnet `#1` (`4.1` & `4.6`, alarmes natives `E.6`) :* `created_at_ms` & `updated_at_ms` automatiques en lecture seule (`updated_at_ms` uniquement sur modification métier), `due_local`/`due_utc_ms` distinct de `start_local`/`end_local`, `reminders_json` supportant plusieurs rappels simultanés relatifs (`minute`, `hour`, `day`, `week`, **`month`** — y compris plusieurs mois d'avance) et/ou date fixe avec libellé court, exportés en `VALARM` dans `.ics` dès l'`Étape 4` ;
   - *`UUIDv7` jamais réutilisés & Liens croisés en 3 états (`3.2` & `4.1`) :* `(En corbeille)` si cible en Corbeille, avertissement du nombre de liens entrants avant purge définitive, et `[Nom d'origine] (Élément supprimé)` via `links.meta_json.target_label_snapshot` *(exclu pour `vault_scope`)* + `[ Retirer ce lien ]` / `[ Remplacer / Réassocier ]` ;
   - *Propagation WBS parent ➔ sous-éléments (`4.1`) :* décalage de dates proposé à la demande + alerte douce d'échéance parent, choix explicite sur clôture/Corbeille avec enfants actifs, case optionnelle sur statuts intermédiaires, réouverture auto du parent si sous-élément rouvert sous `Terminé`, action explicite sur champs organisationnels, déplacement/copie/archivage/transfert atomique sur toute la branche en `1` transaction `Undo` ;
   - *`10ᵉ` Brique Transverse Paresseuse obligatoire (`alwaysActive: true`) de Progression fluide (`progress-feedback`, Socle `Étape 3`) :* `ProgressBus` unique (`DataWorker`/`ComputeWorker` ➔ UI), délai anti-clignotement `250 ms`, rendu GPU `60 fps` lissé monotone (`rAF`, sans retour arrière, maintien `100 %` ~`250 ms`), flux continu fluide sans faux `%` en phase externe opaque puis transition douce vers `%` réel lissé, 2 modes UI (barre fine non bloquante sous l'en-tête / panneau dédié avec étape claire + `[ Annuler ]` `AbortController`) et conformité WCAG (`role="progressbar"`, `aria-live="polite"`, `prefers-reduced-motion`).
10. **Compléments Série 3 (`7` groupes `A–G`, `12` points) arbitrés le `16/12/2026` (`Arbitrage n°27`) :**
    - *Groupe A — Catégories de Carnets (`A1`/`B1`), Badge de partage & « Carnet combiné » (`spaces.kind = 'meta_carnet'`) :* catalogue éditable de catégories + reclassement personnel `user_profile` (`A1`), liste plate puis sections repliables + *Sans catégorie* (`B1`) ; badge partage masqué en solo ; contrat `MetaCarnetConfig` et `'meta_carnet'` posés dès `Étape 3` (zéro UI factice), projection vivante 0-copie livrée en `Étape 5` (`E.5`) avec routage `CommandBus`, gestion universelle des champs essentiels absents et volet `Sans date (N)` ;
    - *Groupe B — Agrandissement dissocié (`Option A` + `G1` + `P1`) & Modale d'édition responsive (`6` gabarits) :* deux variables CSS par appareil dans `local_device_kv` (`--cami-scale-data` `50–200 %` et `--cami-scale-ui` `75–150 %`, pas `5 %`, saisie `%`, zéro `transform: scale()`, plancher `44×44 px`, pincement `P1` sur Données métier uniquement) + `6` gabarits d'édition responsive dès `Tranche 4.1` ([`REGLES_UI.md §2.5 & §4.2`](./REGLES_UI.md)) ;
    - *Groupe C — Famille unifiée des 3 Modules Transversaux (`Annuaires`, `Acteurs` `Option A` dès `4.3` & `Ressources partagées` `R1`/`S1` en `Étape 5`) :* `0` table SQL supplémentaire, catégories de ressources modifiables (`biens, véhicules, lieux, services, personnes`), progression générique ➔ nominative multi-assignations (`ResourceAssignment`) sans duplication des Annuaires et garde-fou « Zéro Trace » des référentiels partagés ([`REGLES_CONCEPTION_DEV.md §4.2`](./REGLES_CONCEPTION_DEV.md)) ;
    - *Groupe D — Impression en dialogue unique (`4.4`) & Exportation textuelle paramétrable (`Étape 5`) :* règle normative de modale unique d'impression ([`REGLES_UI.md §6.2`](./REGLES_UI.md)) ; export `.txt` + `[ Copier ]` en paragraphes ordonnés avec `Titres + Dates` cochés par défaut et le reste décoché ;
    - *Groupe E — Robustesse Google Drive (`4` mécanismes dès `4.1` + OAuth Production `Phase 7`) :* session chiffrée `AES-GCM` dans `local_device_kv`, renouvellement proactif `~50 min`, vérification au réveil et repli doux `401/403` + `Reconnecter Drive` ;
    - *Groupe F — Internationalisation `6` langues (`fr, en, nl, de, es, it`) :* `import()` paresseux + `Intl`, `fr.json` en `Étape 3`, `5` autres langues + sélecteur automatique Modale 1 en `Étape 5` ;
    - *Groupe G — Verrouillage complet au démarrage (`V1`/`U1`, `Étape 5`, biométrie `E.6`), Séquestre Administrateur (sur place & à distance) & Pastille en-tête (`H1`) :* `V1(a)` accès + `V1(b)` Coffre Global `AES-GCM-256` déchiffré/chiffré à la volée en RAM, 3ᵉ enveloppe Admin cochée par défaut, récupération sur place ou à distance (`DeltaSync` `24 h` révocable ou `.cami-reset`/QR hors-ligne), et pastille cliquable `4` états en en-tête.



