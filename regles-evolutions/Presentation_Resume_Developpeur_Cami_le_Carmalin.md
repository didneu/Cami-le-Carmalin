# Présentation & Résumé Développeur — « Cami le Carmalin » (`v2.0.0.0+`)

> **Objet :** Présentation synthétique et résumé architectural orientés développeur de la future application **Cami le Carmalin**, rédigés en français simple et alignés sur l'ensemble des 22 arbitrages consolidés (`v1.8.0.8 ➔ v2.0.0.0`, dont le Mode Incrémental Utilisable, la Distribution par Étages, les Emballages Multi-OS, le Catalogue Ouvert de Briques, le 8ᵉ statut `Archivable` et l'Archivage Hybride).

---

## Table des matières

- **1. Présentation courte du projet (Vision & Architecture cible)** — *Portée : identité produit, bascule `v1 ➔ Remix` et philosophie d'indépendance données/code*
- **2. Résumé de l'architecture et de toutes les capacités techniques** — *Portée : code modulaire, magasin de données, étendue fonctionnelle, extensibilité Simple/Expert, médias/capteurs, sync/distribution Multi-OS & Étages et qualité*
  - 2.1. Architecture du code : Micro-Noyau Strict et 6 compartiments étanches (`Option B`)
  - 2.2. Architecture des données : Magasin Canonique Indépendant (`Option 2`)
  - 2.3. Périmètre fonctionnel natif : Socle commun, Catalogue ouvert de Briques et 56 Templates JSON
  - 2.4. Création libre Mode Simple, Multi-Médias (audio), Capteurs & futur Mode Expert (`Jalon E.7`)
  - 2.5. Synchronisation, distribution Multi-OS hors-ligne, Distribution par Étages (`Jalon E.8`) et budget petits appareils
  - 2.6. Garde-fous qualité, gouvernance des règles et trajectoire de réalisation

---

## 1. Présentation courte du projet *(Vision & Architecture cible)*

**Cami le Carmalin** (`v2.0.0.0+`) est la réimplantation propre, à partir d'une base neuve (*Remix AI Studio* depuis la `v1.8.0.8` sanctuarisée dans `/reference_historique_v1/`), d'une **plateforme modulaire 100 % hors-ligne de Carnets universels** destinée autant aux particuliers qu'aux artisans et petites entreprises.

Son principe directeur est la **séparation radicale entre les données, le moteur applicatif et les métiers** :
- côté données, un **Magasin Canonique fixe à 5 structures** stocké en local (`SQLite-Wasm + OPFS`), totalement indépendant du code ;
- côté code, un **Micro-Noyau Strict** en TypeScript pur et CSS natif (sans framework UI lourd), qui assemble à la volée des vues, un **catalogue ouvert de Briques fonctionnelles étanches** (fondé sur 10 briques initiales `A–J`, extensible sans plafond) et 56 Templates en données JSON pures ;
- côté évolution et distribution, **7 prises architecturales posées dès le Jour 1** permettant la création simple de Carnets/Modèles/Champs en version standard, le branchement sans refonte d'un futur Mode Expert déclaratif et sécurisé (`E.7`) et le **déblocage par étages 100 % hors-ligne (`EntitlementGate` + `Ed25519`, `E.8`)** sur un unique build `dist/` décliné en PWA, Mobile natif (`Capacitor` Android/Apple) et Desktop natif (`Tauri` Windows/macOS/Linux).

---

## 2. Résumé de l'architecture et de toutes les capacités techniques

### 2.1. Architecture du code : Micro-Noyau Strict et 6 compartiments étanches (`Option B`)
- **Socle ultra-léger sans framework :** coquille vierge `index.html < 150` lignes, rendu en **TypeScript pur + DOM natif** (`0` framework UI — ni React, ni Preact), styles en **CSS natif + Design Tokens (`src/theme/*.css`, zéro Tailwind)**, 6 primitives UI partagées (`src/ui-kit/`), un **`FieldRegistry` déclaratif unique** et un micro-dictionnaire `src/i18n/fr.json` (`t()`, sans sélecteur de langue factice).
- **6 compartiments en graphe dirigé acyclique (DAG) strict :**
  1. `src/contracts/` : types et interfaces TypeScript pures (`0 octet` en production) ;
  2. `src/kernel/` (`< 15 %` au démarrage) : totalement aveugle aux Briques et Templates ; gère le `CommandBus` typé, l'**`Undo / Redo` transactionnel sur 30 actions** (avec toast *Annuler*), le garde-barrière neutre **`EntitlementGate`** (7e prise Jour 1), les slots UI et le cycle `mount()`/`unmount()` ;
  3. `src/data-engine/` (**`DataWorker`**, Worker n°1 permanent) : pilote SQLite, filtre/trie/pagine et ne renvoie à l'UI que la tranche visible (`30` à `80` lignes) ;
  4. `src/compute/` (**`ComputeWorker`**, Worker n°2 paresseux dormant à `0 Mo` au repos — plafond strict de 2 Workers) : calculs lourds sans DOM (récurrences, finances exactes, `PBKDF2 / AES-GCM`, vérification de licences signées **`Ed25519`**, ZIP `DeflateRaw`, vignettes `OffscreenCanvas`, scan ISBN/EAN, et futur moteur de formules AST) ;
  5. `src/renderer/` + `src/views/` : `UniversalRenderer` piloté par `spaces` et vues autonomes (`ViewPlugin`) chargées à la demande (`import()`) ;
  6. `src/briques/` + `src/templates/` : **catalogue ouvert de Briques** (base fondatrice `A–J`, sans plafond fixe) chargées dynamiquement avec **zéro import croisé** et 56 Templates en manifestes JSON purs (`0 octet` JS au boot).

### 2.2. Architecture des données : Magasin Canonique Indépendant (`Option 2`)
- **Base locale `SQLite-Wasm + OPFS` (`opfs-sahpool`, identique sur PC Windows/macOS/Linux et Mobile) :** fonctionne sans `SharedArrayBuffer` ni en-têtes `COOP/COEP` (compatible GitHub Pages et popups OAuth2), protégée par trois garde-fous : coordination multi-onglets (`navigator.locks` + `BroadcastChannel`), mode privé/Incognito borné (`~10–15 Mo` sans chargement massif de médias + avertissement permanent/`beforeunload`), et `storage.persist()` couplé aux sauvegardes externes.
- **5 structures fixes et pérennes (zéro table SQL créée par Carnet ou par Brique) :**
  1. `records` : entités et éléments identifiés en **`UUIDv7`**, colonnes cœur indexées (`owner_carnet_id`, `parent_id`, `status_code`, `vault_scope`, `hlc_updated`, `deleted_at`) et colonne JSON cloisonnée `facets` (`facets.<brique_id>`, `facets.custom` indexé par `field_id` UUIDv7 immuable, `facets.u_<id>` pour les futurs modules utilisateur) ;
  2. `links` : graphe relationnel natif inter-éléments et inter-Carnets sans duplication de données ;
  3. `spaces` : registre déclaratif typé par `kind` (`'carnet'`, `'user_blueprint'`, `'user_module'`, `'shared_catalog'`, `'app_global_preferences'`), ventilant les 26 paramètres découplés en **4 portées & modales dédiées** (*Application globale*, *Appareil courant* local non écrasé par synchro, *Carnet actif*, *Référentiels partagés*) ;
  4. `derived_indexes` : index **100 % locaux, jetables, reconstructibles et jamais synchronisés** (`FTS5`, projections financières/calendaires et table générique `derived_field_values` pour trier/filtrer en `< 5 ms` sur tout champ personnalisé ou calculé) ;
  5. `sync_journal` & `media_blobs` : journal canonique d'opérations estampillées par **Horloges Logiques Hybrides (`HLC`)** et magasin binaire multi-médias hors SQLite (`OPFS` / dossier SAF `medias/`).
- **Résilience & exactitude dès le Jour 1 :** montants financiers stockés en **centimes entiers (`INTEGER`)**, tolérance inter-versions (**« Unknown-Field Pass-Through »**), contrôle silencieux **`PRAGMA quick_check`** + sauvegarde OPFS avant migration, chiffrement ciblé `AES-GCM` (`vault_scope`), et interdiction de toute donnée métier dans `localStorage` (seule exception : un micro-cache visuel jetable `<= 3` clés anti-flash resynchronisé depuis `spaces`).

### 2.3. Périmètre fonctionnel natif : Socle commun, Catalogue ouvert de Briques et 56 Templates JSON
- **Socle permanent intangible :** arborescence hiérarchique WBS illimitée, **8 Statuts système verrouillés** *(dont `Archivable` sarcelle WCAG AA masqué par défaut indépendamment de `Terminé`)*, récurrences avec 3 limites facultatives de fin (`RecurrenceEndRule`), 4 régimes temporels (horaire, journée, multi-jours, intemporel), Annuaire universel (avec `email` en dur), passerelle universelle `.ics` RFC 5545, médias OPFS/SAF, filtres/tris/Regex, coffre PIN, exports HTML 100 % autonomes (zéro `jsPDF`) et **Brique Transverse Paresseuse d'Archivage Hybride** (`alwaysActive: true`, `0` octet au boot, masquée de `Sélection de modules`, archivage logique interne + sortie physique `.cami-archive.zip` par lot à tout moment vérifiée `SHA-256` et scellement probant `sealed_hash`).
- **Catalogue ouvert de Briques réutilisables (base fondatrice `A` à `J`, sans plafond fixe) & 56 Templates (`28 + 28`) :** la base fondatrice couvre temps/tampons, cycles date/compteur, stocks FIFO/DLC, catalogues/scan/prêts, pipelines d'états personnalisés, moteur financier exact (Voilier poste unique + étiquettes héritées, patrimoine 4 poches, simulateur 1–10 ans, comptes amis $C \times t \times \frac{j}{365}$), rotations/tournées, jauges/chrono, capture/coffre et documents HTML A4 — avec capacité d'ajouter de nouvelles Briques indépendantes au fil de la vie du projet sans toucher au Micro-Noyau.
- **Contrat strict « Zéro Trace » (`Option B`) & reprise v1 :** toute Brique possède un cycle `mount()`/`unmount()` propre, une purge atomique ne laissant strictement aucune trace dans le Carnet tout en préservant les autres briques actives, une détection automatique lors des transferts inter-Carnets et à l'import ; la lecture complète du format historique `v1` est isolée dans `carnet1LegacyMigrator.ts`.

### 2.4. Création libre Mode Simple, Multi-Médias *(audio)*, Capteurs & futur Mode Expert (`Jalon E.7`)
- **Mode Simple (`Palier 3C` — interface standard) :** création de Carnet vierge ou adapté, sauvegarde en Modèle personnel (`UserBlueprint`), palette des **12 champs utiles** (incluant **Médias typés** : photo, **note vocale/audio `MediaRecorder`**, vidéo courte, document dans `media_blobs` avec lecture paresseuse et révocation des `Blob URL` au `unmount()` ; et **Mesures de capteurs**), et réglages simples des vues/colonnes/groupements.
- **Capteurs & systèmes multi-plateformes (`SensorAdapterContract`) :** interface unifiée implémentée selon la cible sans bouton grisé : **`WebSensorBridge`** en PWA (caméra, micro, GPS, mouvement, NFC/BT selon navigateur), **`NativeCapacitorSensorBridge`** sur mobile natif (`Jalon E.6` : Android `Health Connect`/baromètre/NFC et Apple iOS/iPadOS `HealthKit`/`CoreMotion`/NFC) et **`NativeDesktopBridge`** sur ordinateur (`Tauri` : système de fichiers natif, notifications, caméra/micro), avec consentement explicite, zéro polling continu énergivore et **repli saisie manuelle garanti sur 100 % des appareils**.
- **Futur Mode Expert (`Jalon E.7` — totalement masqué tant que non livré, rattaché à l'Étage 4 « Expert ») :**
  - *Studio de Carnet avancé :* formulaires multi-sections/conditionnels, multi-vues nommées sauvegardées (`SavedViewConfig`), compteurs d'en-tête (`KPI`), relations typées inter-Carnets via `links`, capteurs périodiques et packaging complet de Modèles ;
  - *Modules Déclaratifs Utilisateur (`UserModuleDefinition` sur `facets.u_<id>`) :* même garantie « Zéro Trace » que les Briques natives ;
  - *Sécurité absolue :* moteur de formules et agrégations en **AST JSON pur** dans `ComputeWorker` (**interdiction absolue d'`eval()`, de `new Function()` et d'HTML brut non échappé**), vérification DAG sans cycle, quotas stricts, exactitude aux centimes `INTEGER`, isolation des Carnets chiffrés `vault_scope` et audit préalable à l'import de `.cami-template.json` / `.cami-module.json`.

### 2.5. Synchronisation, distribution Multi-OS hors-ligne, Distribution par Étages (`Jalon E.8`) et budget petits appareils
- **Synchronisation différentielle `DeltaSync` :** fusion champ par champ par `HLC` et tombstones datés, bi-transport symétrique — soit **sans serveur** sur Google Drive / OneDrive / iCloud Drive / Android SAF (Snapshots + Deltas par appareil + primitives défensives SAF transplantées de la v1), soit sur **serveur externe optionnel PHP/MySQL** avec CORS (auto-hébergé ou en service managé).
- **Distribution Multi-OS 100 % installable & réinstallable hors réseau sans perte depuis un unique `dist/` :**
  - **PWA installable** (`base: './'`, `sw.js` précachant l'app et les notices `docs/*.html`, archive statique `dist_pret_a_heberger/` exploitable en local, `storage.persist()` et mise à jour non destructive) ;
  - **Mobile natif (`Capacitor`) :** **Android `.apk` autonome / `.aab`** (`android:hasFragileUserData="true"`, sauvegardes visibles `Documents/Cami-le-Carmalin/`) et **Apple iOS / iPadOS `.ipa`** (Xcode, `WKWebView` natif, app *Fichiers* / iCloud Drive / sauvegardes Finder) ;
  - **Desktop natif (`Tauri`, WebView système léger, ~5–12 Mo) :** **Windows** (`.exe`/`.msi` léger + **Pack Hors-Ligne WebView2 Standalone** + **Portable `.zip` USB sans droits admin** via `portable.flag`/`./data/`, conservation `%APPDATA%`/`Documents` par défaut), **macOS** (`.dmg`/`.app` universel 100 % hors réseau) et **Linux** (`.AppImage` base LTS sans `libfuse2`/Portable + `.deb`/`.rpm` + `.flatpak` hors-ligne, conservation XDG `~/.local/share/`), avec reprise croisée universelle hors réseau (`Cami-le-Carmalin/`, `.zip`, `.cami-license`).
- **Distribution par Étages & Licences hors-ligne (`Jalon E.8`) :**
  - **4 étages + Services orthogonaux :** *Étage 1 Gratuit (Essentiel)* gratuit à vie (socle complet + Carnet `#1` + 4–5 Carnets phares + **présélection de Briques principales**), *Étage 2 Plus*, *Étage 3 Complet* (tous Carnets & Briques), *Étage 4 Expert* (`Jalon E.7`) ; **tarification hybride** (achat unique logiciel + services optionnels gratuits/payants : hébergement `DeltaSync`, installation, Carnets/Modules sur-mesure, formation).
  - **Garde-barrière `EntitlementGate` & `Ed25519` :** 7e prise Jour 1 par **capacités** (`capabilities[]`, jamais de `if (tier === ...)` dispersé), jeton signé vérifié 100 % hors-ligne dans `ComputeWorker` (clé publique seule dans le client, stocké dans `spaces` `app_global_preferences`, jamais dans `localStorage`), **essai gratuit local 30 jours** sans carte bancaire, **Option A « Catalogue uniquement »** (zéro cadenas dans les barres du quotidien) et garantie **« Zéro prise d'otage »** (lecture, recherche, impression A4 et exports ouverts à vie en cas de rétrogradation).
- **Performance mobile :** budget RAM borné à **`15–25 Mo`** même au-delà de `1 000 000` d'éléments, virtualisation DOM (`30–80` lignes), registre SVG `<symbol>` unique et gouverneur d'énergie `powerGovernor.ts`.

### 2.6. Garde-fous qualité, gouvernance des règles et trajectoire de réalisation
- **Triptyque de règles sans duplication (« Test des 3 OUI ») :** `REGLES_EVOLUTIONS.md` (méthodologie universelle en 10 phases), `REGLES_CONCEPTION_DEV.md` (invariants techniques/métier propres à Cami), `REGLES_UI.md` (ergonomie, thèmes, contrastes WCAG AA), complétés par les Annexes `1`, `2`, `3` et la Stratégie de bascule.
- **Verrouillage mécanique (`architectureGuard.test.ts` + `node:test`) :** contrôle automatique des plafonds modulaires (`150–400/600` l.), du DAG sans cycle ni import horizontal, de zéro couleur codée en dur hors `src/theme/`, de zéro donnée métier dans `localStorage`, de zéro `eval()`/`new Function()`, des suites de non-régression transplantées (récurrences, SAF, coffre) et d'un **test de parité « Zéro Trace » obligatoire par Brique**.
- **Séquence officielle d'exécution (*Mode Incrémental Utilisable*) :** `Étape 0 🔒` (Gel `v1.8.0.8`) ➔ `Étape 1 🔒` (`Phases 1A–1D` : Remix, archivage `/reference_historique_v1/`, bascule règles `1C`, révision documentaire `1D`) ➔ `Étape 2 allégée` (**Ateliers `2A–2B`** : Charte Socle UI Niveau 1 + 4 modales par portée, puis DDL SQL & Contrats du Socle dont `EntitlementContract` ; `REGLES_UI.md` vivant en 2 niveaux) ➔ `Étape 3` (**Socle Minimal `3.1–3.3`** + **7 prises Jour 1** + filets `.zip`/OPFS/Santé/PWA) ➔ `Étape 4` (**Parité complète `v1 ➔ v2` Carnet `#1` + Brique E `États` + Passerelle `.ics` : `4.1–4.6`** + **« Fixture d'Or »**) ➔ `Étape 5` (**Croissance libre « 1 Morceau à la Fois »** + boucle ouverte *Utilisation réelle ➔ retouches* ➔ **Points de Stabilisation `✅ Stabilisé` réouvrables à tout moment**, jusqu'aux 56 Carnets, catalogue ouvert de Briques, Mode Simple, emballages Multi-OS `E.6`, Mode Expert `E.7` et Distribution par Étages `E.8`).
