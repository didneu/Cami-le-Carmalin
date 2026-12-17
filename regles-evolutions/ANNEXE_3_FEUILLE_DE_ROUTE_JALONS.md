# Annexe 3 — Feuille de Route Détaillée des Jalons & Découpage

> **RÔLE DE CE FICHIER (ANNEXE DU FICHIER MAÎTRE `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md`) :**
> Ce document définit la séquence logique stricte de réalisation des grands jalons cohérents (Phase 1 d'assainissement préalable et Jalons d'évolution E.1 à E.7 de la Phase 5), leurs livrables associés et les règles de calibrage des lots.
> **Gouvernance :** sans plafond global de lignes (`REGLES_EVOLUTIONS.md §1.3`). Lire intégralement toute section marquée `[Transversal]` applicable au contexte ainsi que chaque section dont la `Portée` correspond au besoin.

---

## Table des matières

- **1. Phase 1 — Jalons d'Assainissement Préalable (« Socle Sain »)** — *Portée : remise à niveau complète du code existant avant les grandes évolutions (`S.1`–`S.3`) et volet finitions du développeur (`S.4`)*
  - Jalon S.1 : Audit & Assainissement du Domaine Métier Pur — *Portée : dates, récurrences, arborescence WBS et tests de non-régression dans `src/domain/`*
  - Jalon S.2 : Audit Stockage, Synchronisation & Robustesse Virtual SAF — *Portée : écritures atomiques, conflits multi-appareils, Google Drive/Android SAF et coffre-fort chiffré*
  - Jalon S.3 : Élagage des Options Grisées & Factorisation Vectorielle — *Portée : retrait des entrées factices, préservation PHP/PIN et refactorisation SVG `<symbol>`*
  - Jalon S.4 : Finitions Utilisateur, Ajustements Visuels & Derniers Ajouts ou Retraits Ciblés (Volet Développeur) — *Portée : affinage fonctionnel, retouches d'interface visuelle et ajustements bornés exécutés de manière souple avant verrouillage de la Phase 1*
- **2. Phase 5 — Feuille de Route des Étapes, Tranches & Jalons d'Évolution (`Étapes 3 à 5` / `E.1`–`E.8`)** — *Portée : tableau de correspondance `Étapes incrémentales ⇄ Jalons`, Lot Précurseur (`.ics` en `Tranche 4.6`), détail des jalons `E.1`–`E.8` et modèle IA Free Tier recommandé*
  - Tableau de correspondance des Étapes Incrémentales (`3, 4 [4.1–4.6], 5`) et des Jalons — *Portée : Socle (`Étape 3`) ➔ Parité v1 + `États` + `.ics` (`Étape 4`) ➔ Croissance Libre `1 morceau à la fois` (`Étape 5`) ➔ Mode Expert (`E.7`) & Distribution par Étages (`E.8`)*
  - Lot Précurseur (`Étape 4` : 2 Annuaires partagés en `4.3` & Passerelle Universelle `.ics` obligatoire 100 % `VEVENT` en `4.6`) — *Portée : Personnes physiques/morales, affiliations multi-rôles, relations utilisateur, profil `.ics` et transfert `VEVENT` universel*
  - Jalon E.1 : Socle Technique, Application Mère Déclarative & Premier Module Satellite — *Portée : allègement du démarrage, chargement dynamique, 8 prises extensibles Jour 1 (dont Multi-Utilisateurs), DataDictionary `i18n` et calculs financiers exacts aux centimes*
  - Jalon E.2 : Ergonomie Générale, Thème « Léger » & Gabarits d'Édition — *Portée : thème Léger (accompli), personnalisation différée des couleurs/récurrences (`Lot E.2.2`) et exports HTML autonomes*
  - Jalon E.3 : Régimes Temporels, Tables Partagées, Paramètres & SQLite-Wasm — *Portée : 4 régimes, catalogues partagés (`shared_catalogs`), 26 paramètres, Magasin Canonique `SQLite-Wasm + OPFS` (`derived_field_values`, `media_blobs` multi-médias) et `DeltaSync`*
  - Jalon E.4 : Les 56+ Archétypes de Carnets, Catalogue Ouvert de Briques, Création Libre Mode Simple, Prêts, Scan & Fusions — *Portée : identité « Cami le Carmalin », déploiement en 4 vagues des 56 Carnets initiaux et briques modulaires extensibles, Mode Simple (Carnets/Modèles perso, 12 champs utiles dont audio & capteurs PWA), notices, connecteurs web, prêts et scan caméra*
  - Jalon E.5 : Nouvelles Vues Calendaires & Restructuration d'Affichage — *Portée : vue Semaine par colonnes, Planning multi-semaines, Année thermique et défilement fluide*
  - Jalon E.6 : Finances Personnelles, Amis, Alarmes, Capteurs Natifs & Emballages Multi-OS (Android, Apple iOS/iPadOS & Bureau) — *Portée : Livre des comptes/Patrimoine, Comptes entre amis, alarmes locales, ponts natifs multi-OS et emballages Android `.apk`/`.aab`, Apple iOS/iPadOS `.ipa` (`Capacitor`) et Bureau Windows/macOS/Linux (`Tauri`)*
  - Jalon E.7 : Mode « Expert » & Studio Créatif Déclaratif *(ultérieur)* — *Portée : interrupteur Mode Expert, Studio de Carnet avancé, Modules déclaratifs utilisateur (`UserModuleDefinition`), moteur de formules AST sécurisé dans `ComputeWorker`, règles bornées, gabarits HTML et partage JSON*
  - Jalon E.8 : Distribution par Étages, Licences Hors-Ligne (`Ed25519`) & Portail Services *(activable au lancement public)* — *Portée : 4 étages cumulatifs, modèle hybride, essai 30 jours, lecture/export garantis à vie, UI Option A Catalogue uniquement, infrastructure externe de paiement/licences et hébergement managé `DeltaSync`*
- **3. Règles de Calibrage Strict des Lots (Phase 6) et des Étapes (Phase 8)** — *`[Transversal]` Portée : renvoi en source unique vers `REGLES_EVOLUTIONS.md §3.1 & §2.10.1`*

---

## 1. Phase 1 — Jalons d'Assainissement Préalable (« Socle Sain »)

Avant de lancer le développement des nouveaux archétypes de Carnets, le socle existant a été audité et allégé :

### Jalon S.1 : Audit & Assainissement du Domaine Métier Pur (`src/domain/`)
- **Objectifs :** Détection et résolution des bogues résiduels sur les calculs de dates, récurrences et arborescences WBS.
- **Livrables :**
  - Correction des cas limites identifiés sur les fins de mois et années bissextiles.
  - Couverture systématique par tests automatisés de non-régression dans `src/__tests__/`.
- **Statut :** `🔒 Clos et archivé sur v1.8.0.8 (Étape 0 verrouillée le 13/12/2026 — suites de non-régression de dates et récurrences transplantées depuis /reference_historique_v1/src/__tests__/datesAndRecurrence.test.ts reprises en Paliers 3A/3B)`.

### Jalon S.2 : Audit Stockage, Synchronisation & Robustesse Virtual SAF
- **Objectifs :** Vérification des écritures atomiques, gestion des conflits multi-appareils et résilience en cas de coupure réseau.
- **Livrables :**
  - Validation des flux FSA / SAF avec le test d'intégration `storageConnection.test.ts`.
  - Contrôle de l'absence de régression sur le coffre-fort chiffré (`PBKDF2 / AES-GCM`).
- **Statut :** `🔒 Clos et archivé sur v1.8.0.8 (Étape 0 verrouillée le 13/12/2026 — repris par la transplantation SAF et coffre du Palier 3A depuis /reference_historique_v1/src/__tests__/storageConnection.test.ts et storageVault.test.ts)`.

### Jalon S.3 : Élagage des Options Grisées & Factorisation Vectorielle *(Option 1 validée)*
- **Objectifs :** Élimination du code mort ou factice (« Zéro bouton grisé pour développement ultérieur »).
- **Livrables :**
  - Retrait du code et du DOM des boutons/onglets grisés non actifs (*Statistiques & Vélocité*, *Multi-utilisateurs*, *Pomodoro*, *WBS réflexif*, *Verrouillage collaboratif*, *Local Universel*, *WebDAV* et boutons *Google Sheets · En validation*).
  - Masquage propre de l'UI (sans bouton grisé) avec préservation en coulisses du socle **Serveur PHP** et du **Coffre-fort chiffré PIN (`PBKDF2 / AES-GCM`)**.
  - Factorisation des symboles vectoriels SVG via `<symbol>` (`✅ fait en v1.8.0.6`) et suppression de `jsPDF` + des 2 entrées PDF obsolètes (`menu-doc-cdc`, `menu-doc-shots`, `✅ fait en v1.8.0.8`).
- **Statut :** `🔒 Clos et archivé sur v1.8.0.8 (la coquille vierge < 150 l. de la Mère Déclarative élimine nativement tout HTML mort)`.

### Jalon S.4 : Finitions Utilisateur, Ajustements Visuels & Derniers Ajouts ou Retraits Ciblés *(Volet Développeur)*
- **Objectifs :** Stabiliser une base agréable et exempte de bogue bloquant avant d'engager les grandes évolutions structurelles.
- **Périmètre & Exécution :** Les fignolages et retouches cosmétiques sur l'ancienne UI sont **officiellement gelés** en vue du passage vers la nouvelle architecture (bascule décrite dans [`Strategie_Reimplantation_FromScratch_Mere_Declarative.md`](./Strategie_Reimplantation_FromScratch_Mere_Declarative.md)). Le Jalon `S.4` est strictement circonscrit à la résolution des éventuels bogues bloquants résiduels signalés sur l'existant.
- **Statut :** `🔒 Clos et archivé sur v1.8.0.8 (Étape 0 verrouillée le 13/12/2026 ; les retouches d'interface sur l'ancienne UI sont closes suite à la bascule vers le nouveau dépôt Remix)`.

---

## 2. Phase 5 — Feuille de Route des Étapes, Tranches & Jalons d'Évolution (`Étapes 3 à 5` / `E.1`–`E.8`)

L'ordre logique de succession des étapes, tranches et jalons garantit une application **utilisable dès l'Étape 4 (`Tranche 4.1`)** avec boucle ouverte *« Utilisation réelle ➔ corrections/retouches ➔ `✅ Stabilisé` (réouvrable à tout moment) »*, pilotée en source unique par [`Strategie_Reimplantation_FromScratch_Mere_Declarative.md §4`](./Strategie_Reimplantation_FromScratch_Mere_Declarative.md) :

### Tableau de correspondance des Étapes Incrémentales (`3, 4, 5`) et des Jalons

| Étape & Tranches *(Mode Incrémental)* | Objectif opérationnel | Jalons & Lots couverts (détails ci-dessous) |
| :--- | :--- | :--- |
| **Étape `3` (`Tranches 3.1–3.3`)** *(Socle Minimal — ex-Palier `3A`)* | Disposer d'une base neuve compilable, 4 thèmes, menus allégés `Option M1`, barre d'action unique fixe, cadrage `Option 8A`, **`10ᵉ` brique obligatoire `progress-feedback` (`ProgressBus`)**, 4 modales par portée (dont Profil utilisateur `.ics` & Mode Développeur), OPFS sûr + `.zip` + PWA + Diagnostic, et Écran d'Accueil. | Socle `E.1` (coquille `< 150` l., Micro-Noyau + `Undo/Redo` + `ProgressBus` + `EntitlementGate` neutre + contexte `user_profile` [gouvernance multi-utilisateurs silencieuse en solo & contrôle Lecture seule `CommandBus`], `src/theme/` [dont `<symbol>` récurrence/exception & `Option 8A`] & `src/ui-kit/` [barre unique fixe & indicateur de progression fluide `60 fps` / `250 ms`] + `FieldRegistry` + `DataDictionary` traduisible Zéro Trace + 4 modales par portée, `src/i18n/fr.json`, **8 prises Jour 1** incluant Multi-Utilisateurs, Écran d'Accueil) + socle stockage `E.3` (Magasin Canonique `UUIDv7` jamais réutilisés/`HLC`/`Pass-Through`/`PRAGMA quick_check`, `due_local`/`reminders_json`/`updated_at_ms`, sauvegarde auto OPFS, `.zip` `JSONL + CSV humains + Dictionnaire` + noyau fusion anti-doublons, Diagnostic + Mode Développeur, bandeau MAJ PWA `sw.js`, `SQLite-Wasm + OPFS`). |
| **Étape `4` (`Tranches 4.1–4.6`)** *(Parité `v1 ➔ v2` Carnet `#1` + `États` + `.ics` — ex-Palier `3B`)* | Reprendre **100 % des usages quotidiens v1 à l'identique**, utilisable et **directement synchronisable (Dossier local / Google Drive / Android SAF)** dès le Carnet `#1` avec boucle d'affinage réel, champs temporels/rappels multi-mois, propagation WBS, intégrité liens rompus 3 états, `9ᵉ` brique `deduplication`, `États personnalisés`, Calendrier mensuel hauteur variable/zooms, 2 Annuaires partagés, migration v1 non destructive, `Fixture d'Or` et `.ics` obligatoire (`VEVENT` + `VALARM`). | Fin `E.1` (`4.1` Carnet `#1` Cœur/WBS & propagation parent ➔ sous-éléments/8 Statuts dont `Archivable`/`created_at_ms` & `updated_at_ms` auto, `Date d'échéance` distincte & **rappels multiples jusqu'à plusieurs mois d'avance**/Récurrences bornables + clé d'idempotence & `CommandBus` unique/intégrité liens croisés 3 états/Liste + barre unique fixe/Corbeille + **`9ᵉ` Brique obligatoire Dédoublonnage 3 catégories** + **synchro `DeltaSync` Dossier local / Google Drive / Android SAF avancée dès Carnet `#1`** · `4.2` Brique E `États` + test `Zéro Trace` · `4.3` Vues Calendriers `v1` [hauteur variable/mois pondéré/zoom global & 1 case] & **2 Annuaires partagés Personnes physiques / morales + affiliations multi-rôles + relations utilisateur** · `4.4` Médias, Impressions A4/HTML & `.xlsx`/CSV avec onglet `Légende` + identifiant stable & aperçu dédoublonnage · `4.5` `carnet1LegacyMigrator.ts` en lecture seule + ventilation 4 portées + assistant dédoublonnage 3 catégories & réparation `uid` v1 + OneDrive/PHP optionnels + Coffre PIN + `Fixture d'Or`) + **`4.6` Passerelle `.ics` obligatoire RFC 5545 (100 % `VEVENT` + `VALARM`, sans `VTODO`/Google Tasks, proposition groupée et option propre calendrier)**. |
| **Étape `5`** *(Croissance Libre « 1 Morceau à la Fois » — ex-Palier `3C`)* | Ajouter chaque nouveau morceau au rythme choisi par le développeur, avec boucle *« utilisation réelle ➔ retouches ➔ `✅ Stabilisé` réouvrable »* et test `Fixture d'Or`. | `Lot E.2.2` (teintes personnalisées) + fin `E.3` (4 régimes, 26 paramètres) + `E.4` (**catalogue ouvert de Briques modulaires** à partir des 10 fondatrices `A`–`J`, `55+` autres Templates en 4 vagues, **Mode Simple : Carnets/Modèles perso & 12 champs utiles dont audio & `WebSensorBridge`**, prêts, scan) + `E.5` (vues calendaires avancées) + `E.6` (finances, amis, **alarmes locales natives fiables en arrière-plan**, **emballages natifs multi-OS** Android `.apk`/`.aab`, Apple iOS/iPadOS `.ipa` & Bureau Windows/macOS/Linux + ponts natifs) + futur jalon **Multi-Utilisateurs UI** (bascule de profils, Administrateurs de données + anti-blocage dernier admin, attribution mode `Simple/Expert` par utilisateur, Carnets privés par défaut / `Partagé` / `Public`, accès auto futurs Carnets publics en `Lecture seule` par défaut, `3` droits de création/partage, et UI Lecture seule stricte). |
| **Étape `5` — Extension `Jalon E.7`** *(Mode Expert)* | Ouvrir la création avancée sécurisée sans aucune refonte du socle. | `E.7` : interrupteur *Mode Expert* *(soumis au droit `allowed_app_mode` par utilisateur en multi-utilisateurs)*, Studio de Carnet avancé (multi-sections, conditionnel, multi-vues, KPI), Modules déclaratifs (`UserModuleDefinition`), moteur de formules AST dans `ComputeWorker`, règles bornées, gabarits HTML et partage JSON audité. |
| **Étape `5` — Extension `Jalon E.8`** *(Distribution par Étages & Services)* | Activer la distribution commerciale par étages, les licences hors-ligne et les services au moment choisi par le développeur. | `E.8` : `E.8.1` moteur cryptographique `Ed25519` (`ComputeWorker`), essai `30` jours, période de grâce & garantie lecture/export sur downgrade ; `E.8.2` UI *Mon offre, Licence & Services* & badges Option A Catalogue uniquement ; `E.8.3` ressources externes (dépôt privé, Merchant of Record, webhook générateur de licences, liaison `api_sync.php` pour l'hébergement managé, CGV/mentions légales). |

### Lot Précurseur (`Étape 4` : 2 Annuaires Partagés en `4.3` & Passerelle Universelle `.ics` Obligatoire en `4.6`)
- **Positionnement :** intégré comme **briques socles obligatoires (`alwaysActive: true`)** dans l'**Étape 4** (2 Annuaires partagés en `Tranche 4.3` et Passerelle `.ics` 100 % `VEVENT` + `VALARM` en `Tranche 4.6`, avec profil utilisateur `.ics` posé dès `3.1`).
- **Contenu :**
  - *Lot A (`Tranche 4.3`, Modale 4 Référentiels partagés) :* **2 Annuaires distincts** (*Personnes physiques* `person_physical` + *Personnes morales* `person_legal`, divulgation progressive), **affiliations N-à-N multi-rôles** (`links` `relation_type = 'affiliation'`), **rôles vis-à-vis de l'utilisateur avec périmètre (`user_relations[]`)**, validation douce e-mail, brouillons et fiches imprimables.
  - *Lot B (`Tranche 4.6`, Passerelle `.ics` RFC 5545 obligatoire) :* module domaine `src/compute/calendarTransferGateway.ts` + dialogue `src/ui-kit/` + icône Clay 3D `73B`, **100 % `VEVENT` universel + blocs `VALARM` pour les rappels (abandon définitif de `VTODO` et de Google Tasks)**, **proposition groupée modifiable** si dates/heures manquantes, case **`☑ Inclure aussi mon propre calendrier`** (cochée par défaut, reliée au profil utilisateur), options description/notes décochées par défaut, destinataires multi-emails & listes enregistrées dans `spaces`, actions strictes Télécharger + Partager `.ics`.
- **Référence de prompts :** séquence initiale conservée dans `/reference_historique_v1/Invitations-agenda-ICS-Nouveaux_Prompts.md` *(à réadapter aux modules neufs lors des Tranches `4.3` et `4.6`)*.

### Jalon E.1 : Socle Technique, Application Mère Déclarative & Premier Module Satellite
- **Prérequis :** stabilisation de la Charte Socle UI (`REGLES_UI.md` Niveau 1) et des contrats/DDL du Socle à l'issue de l'**Étape 2 allégée** ([`Strategie_Reimplantation_FromScratch_Mere_Declarative.md §4.3`](./Strategie_Reimplantation_FromScratch_Mere_Declarative.md)).
- **Contenu (`Étape 3` et `Étape 4`) :**
  - Construction du **Micro-Noyau Strict** (`< 15 %` du code au boot, coquille `< 150` l., `src/contracts/` incluant les **8 prises extensibles Jour 1** `FieldDefinition`/`SavedViewConfig`/`UserBlueprint`/`UserModuleDefinition`/`FormulaAstNode`/`SensorAdapterContract`/`EntitlementContract`/`UserContextContract` + `DataDictionaryEntry`, `CommandBus` avec `Undo/Redo` 30 actions et `EntitlementGate` neutre, `src/theme/` Design Tokens + `src/ui-kit/` 6 primitives + `FieldRegistry`, `src/i18n/fr.json`, `DataWorker` + `ComputeWorker` paresseux, Écran d'Accueil, Moteur de Rendu Universel, Magasin Canonique Indépendant `records`/`links`/`spaces` typé par `kind` incluant `'user_profile'`/`derived_field_values`/`media_blobs` multi-médias en `UUIDv7`/`HLC`/`Unknown-Field Pass-Through`/`PRAGMA quick_check` et verrouillage anti-couplage `architectureGuard.test.ts` interdisant aussi `eval()`/`new Function()`) ;
  - Implantation du **Template `#1 Carnet d'échéances`** réincarnant fidèlement l'application historique, avec ses briques modulaires (`Brique E` États), le module isolé de migration v1 (`carnet1LegacyMigrator.ts`) et le magasin des médias OPFS/SAF multi-médias (images, audio, vidéo, documents) avec vignettes ;
  - Implémentation des capacités neuves avec prompts dédiés (moteur financier exact aux centimes sans dérive flottante, passerelle `.ics` RFC 5545) et des premières briques réutilisables (150–400/600 l.).
- **Modèle IA Free Tier conseillé :** **`Neon`** *(ou `Hydrogen`, criticité architecturale)*.

### Jalon E.2 : Ergonomie Générale, Thème « Léger » & Gabarits d'Édition
- **Contenu :**
  - *Lot E.2.1 Thème « Léger » (`data-theme="leger"`) :* `✅ Accompli par anticipation en v1.8.0.8 (6/6 étapes validées)`.
  - *Lot E.2.2 Personnalisation guidée des couleurs de thèmes & occurrences récurrentes (différé au `Palier 3C` de la nouvelle implantation) :* adaptation par teinte d'accentuation + nuances auto-contrastées WCAG AA, couleur des occurrences d'éléments récurrents mémorisée par thème et conservée dans `app_global_preferences` (résistante aux mises à jour et réinstallations).
  - Intégration et validation du recueil d'ergonomie [`/regles-evolutions/REGLES_UI.md`](./REGLES_UI.md) (poignées de déplacement invisibles, modales avec croix `×`, contrastes WCAG AA).
  - Nouveaux gabarits éditoriaux A4 aérés et remplacement intégral des documentations/exports PDF par du **HTML 100 % autonome hors-ligne** (`docs/mode-d-emploi.html` précaché par `sw.js` + nouvel onglet, `Export HTML autonome (.html)` — `✅ fait en v1.8.0.8`).
- **Modèle IA Free Tier conseillé :** **`Flash`**.

### Jalon E.3 : Régimes Temporels, Tables Partagées, Paramètres & Socle SQLite-Wasm
- **Contenu :**
  - Prise en charge universelle des 4 régimes temporels (horaire, journée, multi-jours, intemporel).
  - Tables de référence personnalisées partagées inter-Carnets (`shared_catalogs`), Annuaire des Acteurs et intégration progressive des 26 réglages dans `spaces` (configuration du Carnet & `app_global_preferences`, sans régression).
  - Intégration du moteur relationnel local `SQLite-Wasm + OPFS` (VFS `opfs-sahpool` sans `COOP/COEP`).
  - Première version du connecteur différentiel `DeltaSync`.
- **Modèle IA Free Tier conseillé :** **`Neon`** *(ou `Hydrogen`)*.

### Jalon E.4 : Les 56 Archétypes de Carnets (« Cami le Carmalin »), Création Libre Mode Simple, Prêts, Scan & Fusions
- **Contenu :**
  - Bascule du vocable applicatif vers **« Cami le Carmalin »** (terme générique **Carnet**, sélecteur en **2 onglets + recherche rapide** + section *« Mes modèles »*) et déploiement progressif par **4 vagues de priorité** (`ANNEXE_1 §3.10` *Regroupement n°7* : *Vague 1 Noyau Pivot* ➔ *Vague 2 Quotidien/Artisans* ➔ *Vague 3 Grappes rapides* ➔ *Vague 4 Spécialistes*) des **56 templates à parité stricte** (*Particuliers & Famille* `#1`–`#28` et *Petites entreprises & Indépendants* `#29`–`#56`).
  - **Création libre Mode Simple (`ANNEXE_1 §8.1 & §8.3`) :** création guidée d'un Carnet vierge ou adapté, enregistrement en **Modèle personnel (`UserBlueprint`)**, ajout des **12 types de champs utiles** (incluant **médias typés : Photo, Note vocale/Audio `MediaRecorder`, Vidéo courte, Document** et **mesures de capteurs** via `WebSensorBridge` avec repli saisie manuelle systématique) et paramétrage simple des vues/colonnes/groupements.
  - Notices explicatives particulières embarquées par template (affichage à la 1ʳᵉ ouverture + catalogue complet des notices HTML autonomes précachées dans `Menu Principal ➔ Documentation`).
  - Connecteurs Internet gratuits, optionnels et non figés (propositions de recettes depuis le stock frigo, pré-remplissage plante par nom ou photo) avec repli hors-ligne et cache local.
  - Module natif de Prêts & Emprunts connecté à l'Annuaire des Personnes, scan de codes-barres ISBN/EAN hors-ligne via la caméra et moteur de fusions virtuelles de Carnets.
- **Modèle IA Free Tier conseillé :** **`Flash`**.

### Jalon E.5 : Nouvelles Vues Calendaires & Restructuration d'Affichage
- **Contenu :**
  - Vue Semaine par Colonnes avec affichage superposé des Carnets fusionnés.
  - Vue Planning multi-semaines et Vue Année thermique.
  - Navigation temporelle réactive, zoom tactile, **comparaison multi-cases côte à côte** sur le Calendrier mensuel *(en complément du zoom global et du zoom 1 case livrés en `4.3`)* et défilement virtualisé sans saccade.
- **Modèle IA Free Tier conseillé :** **`Flash`**.

### Jalon E.6 : Finances Personnelles, Amis, Alarmes, Capteurs Natifs & Emballages Multi-OS *(Android, Apple iOS/iPadOS & Bureau)*
- **Statut de cadrage :** `🔒 Ordonnancement séquentiel E.1 ➔ E.6 validé et verrouillé par l'utilisateur (suivi des extensions Jalon E.7 Mode Expert et Jalon E.8 Distribution par Étages & Services)`.
- **Contenu :**
  - Archétype *Livre des Comptes & Patrimoine* (Poste principal unique + Étiquettes/Biens héritées sans double comptage, 4 poches, quote-part `%`, suivi unitaire `Quantité × Valeur`, double prévisionnel + simulateur pluriannuel 1–10 ans « Et si ? », rendement net et couverture des charges).
  - Archétype *Comptes Vacances entre Amis* (dettes avec calcul journalier exact $C \times t \times \frac{j}{365}$, amortissement, supplément forfaitaire, multi-prêteurs, recalcul immédiat sur remboursement anticipé, rappel doux d'échéance et apports en nature avec modèles d'équipements/véhicules/hébergements réutilisables dans l'Annuaire).
  - Alarmes locales natives fiables en arrière-plan (mobile & bureau, prolongeant les rappels multiples multi-mois / `VALARM` de l'Étape 4) et gestionnaire de réveils programmables.
  - **Emballages natifs multi-OS & Conformité Installation/Réinstallation 100 % Hors-Réseau sans perte depuis un seul build `dist/` (`ANNEXE_2 §4.2–§4.4`) :**
    - *Mobiles (`Capacitor`) :* **Android** (`.apk` hors-ligne autonome / `.aab`, `android:hasFragileUserData="true"`, `Documents/Cami-le-Carmalin/`, builds PC & CI, `NativeCapacitorSensorBridge` / `Health Connect`) et **Apple iOS / iPadOS** (`.ipa` Xcode autonome, app *Fichiers* / iCloud Drive / sauvegardes Finder, pont `HealthKit` / `CoreMotion`) ;
    - *Bureau (`Tauri` / WebView système léger) :* **Windows** (`.exe`/`.msi` léger + **Pack Hors-Ligne WebView2 Standalone** + **Portable `.zip` USB sans droits admin** + conservation des données NSIS/MSI par défaut), **macOS** (`.dmg`/`.app` universel 100 % hors réseau + conservation `Application Support`) et **Linux** (`.AppImage` base LTS compatible sans `libfuse2` + mode Portable, `.deb`/`.rpm`, `.flatpak` hors-ligne optionnel + conservation XDG `~/.local/share/`) avec `NativeDesktopBridge`.
- **Modèle IA Free Tier conseillé :** **`Neon`** *(ou `Hydrogen`)*.

### Jalon E.7 : Mode « Expert » & Studio Créatif Déclaratif *(ultérieur, branché sans refonte sur les prises `Étape 3`)*
- **Positionnement :** totalement invisible dans l'interface jusqu'à son développement effectif (`REGLES_UI.md §1.3`), puis activable volontairement via un interrupteur dédié dans les Paramètres (rattaché à l'Étage 4 *Expert* une fois le `Jalon E.8` actif).
- **Contenu (`ANNEXE_1 §8.2` ; `ANNEXE_2 §10`) :**
  - **Studio de Carnet Expert :** mise en page multi-sections/onglets/grilles, champs et sections conditionnels, multi-vues nommées sauvegardées par Carnet (`SavedViewConfig`), compteurs/totaux d'en-tête (`KPI`), relations typées inter-Carnets via `links`, sources de capteurs périodiques et packaging complet de Modèles Expert (notice + exemples).
  - **Studio de Modules Déclaratifs Utilisateur (`UserModuleDefinition`) :** création de modules nommés réutilisables sur plusieurs Carnets (`facets.u_<id>`), soumis aux mêmes garanties « Zéro Trace » (`Option B`) et transfert inter-Carnets que les Briques natives.
  - **Moteur de Formules & Calculs sans code (`src/compute/formulaEngine.ts`) :** évaluateur AST JSON pur dans `ComputeWorker` (zéro `eval()`/`new Function()`, DAG anti-cycle, quotas stricts, exactitude aux centimes `INTEGER`, agrégations WBS/périodiques/liens), assistant visuel cliquable de construction de formules.
  - **Automatisations locales bornées, Gabarits d'export HTML déclaratifs & Partage JSON audité** (`.cami-template.json` / `.cami-module.json` sans donnée privée).
- **Modèle IA Free Tier conseillé :** **`Neon`** *(criticité sécurité sandbox AST & DAG)*.

### Jalon E.8 : Distribution par Étages, Licences Hors-Ligne (`Ed25519`) & Portail Services *(activable au moment choisi pour l'ouverture publique)*
- **Positionnement :** branché sans refonte sur la **7ᵉ Prise Jour 1** (`EntitlementContract` + `EntitlementGate` neutre de l'`Étape 3`), activable à tout moment de l'Étape 5 dès que le développeur souhaite distribuer publiquement l'application.
- **Découpage initial en 3 lots (`ANNEXE_1 §9` ; `ANNEXE_2 §11` ; `REGLES_CONCEPTION_DEV.md §5.2`) :**
  - **Lot `E.8.1` *(Moteur cryptographique & Souveraineté des données)* :** vérification asymétrique hors-ligne **`Ed25519`** dans `src/compute/licenseCrypto.ts`, activation par lien / code court / QR / fichier `.cami-license`, essai local gratuit **`30` jours**, période de grâce hors-ligne en abonnement, bascule automatique en **Lecture + Export garantis à vie** lors d'une expiration ou descente d'étage, et tests automatisés sur la `Fixture d'Or`.
  - **Lot `E.8.2` *(Interface Catalogue Option A & Fiches Services)* :** section *« Mon offre, Licence & Services »* dans la Modale 1 (*Préférences générales*), badges discrets sur les 3 points de catalogue (*Sélecteur de Carnets*, *Sélection de modules*, comparateur d'offres — zéro cadenas dans les barres d'actions quotidiennes), bouton d'essai 30 jours sans carte bancaire et présentation claire des Services gratuits/payants.
  - **Lot `E.8.3` *(Infrastructure externe — Phase 7 Ressources, Licences & Hébergement managé)* :** passage en dépôt privé + hébergement statique adapté, mise en place du *Merchant of Record* (Lemon Squeezy / Paddle ou Stripe) + micro-webhook générateur de licences signé (clé privée côté serveur uniquement), compatibilité stores Apple/Google si distribution store, raccordement au serveur `api_sync.php` (`service:managed_sync`) pour l'hébergement `DeltaSync` clé en main, et rédaction CGV / mentions légales / vie privée.
- **Modèle IA Free Tier conseillé :** **`Neon`** *(Lot `E.8.1` cryptographie & intégrité)* puis **`Flash`** *(Lot `E.8.2` UI catalogue)*.

---

## 3. Règles de Calibrage Strict des Lots (Phase 6) et des Étapes (Phase 8)

- **Source unique de vérité :** les règles méthodologiques généralistes de calibrage des Lots et des Étapes (ciblage d'une seule couche DAG, plafond de `1` à `3` fichiers et `<= 350–400` lignes par étape, interdiction de modifier plusieurs modules `⚠` dans une même étape et ordre systématique `npm run lint` avant les tests ciblés) résident exclusivement dans **[`REGLES_EVOLUTIONS.md §3.1 & §2.10.1`](./REGLES_EVOLUTIONS.md)** ; les garde-fous et tests spécifiques à *Cami le Carmalin* résident dans **[`REGLES_CONCEPTION_DEV.md §6`](./REGLES_CONCEPTION_DEV.md)**.
