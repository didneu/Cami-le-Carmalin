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
- **2. Phase 5 — Feuille de Route des Étapes, Tranches & Jalons d'Évolution (`Étapes 3 à 5` / `E.1`–`E.7`)** — *Portée : tableau de correspondance `Étapes incrémentales ⇄ Jalons`, Lot Précurseur (`.ics` en `Tranche 4.6`), détail des jalons `E.1`–`E.7` et modèle IA Free Tier recommandé*
  - Tableau de correspondance des Étapes Incrémentales (`3, 4 [4.1–4.6], 5`) et des Jalons — *Portée : Socle (`Étape 3`) ➔ Parité v1 + `États` + `.ics` (`Étape 4`) ➔ Croissance Libre `1 morceau à la fois` (`Étape 5`) ➔ Mode Expert (`E.7`)*
  - Lot Précurseur (`Étape 4` : Annuaire Email en `4.3` & Passerelle Universelle `.ics` en `4.6`) — *Portée : champ email dans l'Annuaire, transfert `.ics` multi-destinataires et spécification verrouillée*
  - Jalon E.1 : Socle Technique, Application Mère Déclarative & Premier Module Satellite — *Portée : allègement du démarrage, chargement dynamique, 6 prises extensibles Jour 1 et calculs financiers exacts aux centimes*
  - Jalon E.2 : Ergonomie Générale, Thème « Léger » & Gabarits d'Édition — *Portée : thème Léger (accompli), personnalisation différée des couleurs/récurrences (`Lot E.2.2`) et exports HTML autonomes*
  - Jalon E.3 : Régimes Temporels, Tables Partagées, Paramètres & SQLite-Wasm — *Portée : 4 régimes, catalogues partagés (`shared_catalogs`), 26 paramètres, Magasin Canonique `SQLite-Wasm + OPFS` (`derived_field_values`, `media_blobs` multi-médias) et `DeltaSync`*
  - Jalon E.4 : Les 56 Archétypes de Carnets, Création Libre Mode Simple, Prêts, Scan & Fusions — *Portée : identité « Cami le Carmalin », déploiement en 4 vagues des 56 Carnets, Mode Simple (Carnets/Modèles perso, 12 champs utiles dont audio & capteurs PWA), notices, connecteurs web, prêts et scan caméra*
  - Jalon E.5 : Nouvelles Vues Calendaires & Restructuration d'Affichage — *Portée : vue Semaine par colonnes, Planning multi-semaines, Année thermique et défilement fluide*
  - Jalon E.6 : Finances Personnelles, Amis, Alarmes, Capteurs Natifs & APK Android — *Portée : Livre des comptes/Patrimoine, Comptes entre amis, alarmes locales, pont `NativeCapacitorSensorBridge` et empaquetage `.apk` Capacitor*
  - Jalon E.7 : Mode « Expert » & Studio Créatif Déclaratif *(ultérieur)* — *Portée : interrupteur Mode Expert, Studio de Carnet avancé, Modules déclaratifs utilisateur (`UserModuleDefinition`), moteur de formules AST sécurisé dans `ComputeWorker`, règles bornées, gabarits HTML et partage JSON*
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

## 2. Phase 5 — Feuille de Route des Étapes, Tranches & Jalons d'Évolution (`Étapes 3 à 5` / `E.1`–`E.7`)

L'ordre logique de succession des étapes, tranches et jalons garantit une application **utilisable dès l'Étape 4 (`Tranche 4.1`)** avec boucle ouverte *« Utilisation réelle ➔ corrections/retouches ➔ `✅ Stabilisé` (réouvrable à tout moment) »*, pilotée en source unique par [`Strategie_Reimplantation_FromScratch_Mere_Declarative.md §4`](./Strategie_Reimplantation_FromScratch_Mere_Declarative.md) :

### Tableau de correspondance des Étapes Incrémentales (`3, 4, 5`) et des Jalons

| Étape & Tranches *(Mode Incrémental)* | Objectif opérationnel | Jalons & Lots couverts (détails ci-dessous) |
| :--- | :--- | :--- |
| **Étape `3` (`Tranches 3.1–3.3`)** *(Socle Minimal — ex-Palier `3A`)* | Disposer d'une base neuve compilable, 4 thèmes, 4 modales de paramètres par portée, OPFS sûr + `.zip` + PWA + Diagnostic, et Écran d'Accueil. | Socle `E.1` (coquille `< 150` l., Micro-Noyau + `Undo/Redo`, `src/theme/` & `src/ui-kit/` + `FieldRegistry` + 4 modales par portée, `src/i18n/fr.json`, 6 prises Jour 1, Écran d'Accueil) + socle stockage `E.3` (Magasin Canonique `UUIDv7`/`HLC`/`Pass-Through`/`PRAGMA quick_check`, sauvegarde auto OPFS, `.zip` `cami_v2_backup_*.zip`, Santé/Diagnostic, bandeau MAJ PWA `sw.js`, `SQLite-Wasm + OPFS`). |
| **Étape `4` (`Tranches 4.1–4.6`)** *(Parité `v1 ➔ v2` Carnet `#1` + `États` + `.ics` — ex-Palier `3B`)* | Reprendre **100 % des usages quotidiens v1 à l'identique**, utilisable dès `4.1` avec boucle d'affinage réel, `États personnalisés`, migration v1 non destructive, `Fixture d'Or` et `.ics`. | Fin `E.1` (`4.1` Carnet `#1` Cœur/WBS/7 Statuts/Récurrences/Liste/Corbeille · `4.2` Brique E `États` + test `Zéro Trace` · `4.3` Vues Calendriers `v1` & Annuaire Email · `4.4` Médias, Impressions A4/HTML & `.xlsx`/CSV · `4.5` `carnet1LegacyMigrator.ts` en lecture seule + ventilation 4 portées + `DeltaSync` Drive/SAF/PIN + `Fixture d'Or`) + **`4.6` Passerelle `.ics` RFC 5545**. |
| **Étape `5`** *(Croissance Libre « 1 Morceau à la Fois » — ex-Palier `3C`)* | Ajouter chaque nouveau morceau au rythme choisi par le développeur, avec boucle *« utilisation réelle ➔ retouches ➔ `✅ Stabilisé` réouvrable »* et test `Fixture d'Or`. | `Lot E.2.2` (teintes personnalisées) + fin `E.3` (4 régimes, 26 paramètres) + `E.4` (9 autres Briques `A`–`J`, `55` autres Templates en 4 vagues, **Mode Simple : Carnets/Modèles perso & 12 champs utiles dont audio & `WebSensorBridge`**, prêts, scan) + `E.5` (vues calendaires avancées) + `E.6` (finances, amis, alarmes, `.apk` Capacitor + `NativeCapacitorSensorBridge`). |
| **Étape `5` — Extension `Jalon E.7`** *(Mode Expert)* | Ouvrir la création avancée sécurisée sans aucune refonte du socle. | `E.7` : interrupteur *Mode Expert*, Studio de Carnet avancé (multi-sections, conditionnel, multi-vues, KPI), Modules déclaratifs (`UserModuleDefinition`), moteur de formules AST dans `ComputeWorker`, règles bornées, gabarits HTML et partage JSON audité. |

### Lot Précurseur (`Étape 4` : Annuaire Email en `4.3` & Passerelle Universelle `.ics` en `4.6`)
- **Positionnement :** spécification verrouillée sans rupture de schéma, intégrée directement dans l'**Étape 4** (champ `email` de l'Annuaire dès la `Tranche 4.3` et passerelle `.ics` complète en `Tranche 4.6`).
- **Contenu :**
  - *Lot A (`Tranche 4.3`, en dur dans l'Annuaire partagé) :* saisie, validation douce, colonne tableau, persistance brouillon et fiche imprimable du champ `email` des contacts (modale *Référentiels partagés* via `src/ui-kit/` et `spaces`).
  - *Lot B (`Tranche 4.6`, Passerelle `.ics` RFC 5545) :* module domaine `src/compute/calendarTransferGateway.ts` + dialogue de transfert `src/ui-kit/` + icône vectorielle Clay 3D dédiée `73B`, options description/notes décochées par défaut, destinataires multi-emails & listes enregistrées dans `spaces` (`shared_catalog` / configuration du Carnet), actions strictes Télécharger `.ics` + Partager `.ics` (si supporté).
- **Référence de prompts :** séquence initiale conservée dans `/reference_historique_v1/Invitations-agenda-ICS-Nouveaux_Prompts.md` *(à réadapter aux modules neufs lors des Tranches `4.3` et `4.6`)*.

### Jalon E.1 : Socle Technique, Application Mère Déclarative & Premier Module Satellite
- **Prérequis :** stabilisation de la Charte Socle UI (`REGLES_UI.md` Niveau 1) et des contrats/DDL du Socle à l'issue de l'**Étape 2 allégée** ([`Strategie_Reimplantation_FromScratch_Mere_Declarative.md §4.3`](./Strategie_Reimplantation_FromScratch_Mere_Declarative.md)).
- **Contenu (`Étape 3` et `Étape 4`) :**
  - Construction du **Micro-Noyau Strict** (`< 15 %` du code au boot, coquille `< 150` l., `src/contracts/` incluant les **6 prises extensibles Jour 1** `FieldDefinition`/`SavedViewConfig`/`UserBlueprint`/`UserModuleDefinition`/`FormulaAstNode`/`SensorAdapterContract`, `CommandBus` avec `Undo/Redo` 30 actions, `src/theme/` Design Tokens + `src/ui-kit/` 6 primitives + `FieldRegistry`, `src/i18n/fr.json`, `DataWorker` + `ComputeWorker` paresseux, Écran d'Accueil, Moteur de Rendu Universel, Magasin Canonique Indépendant `records`/`links`/`spaces` typé par `kind`/`derived_field_values`/`media_blobs` multi-médias en `UUIDv7`/`HLC`/`Unknown-Field Pass-Through`/`PRAGMA quick_check` et verrouillage anti-couplage `architectureGuard.test.ts` interdisant aussi `eval()`/`new Function()`) ;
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
  - Navigation temporelle réactive, zoom tactile et défilement virtualisé sans saccade.
- **Modèle IA Free Tier conseillé :** **`Flash`**.

### Jalon E.6 : Finances Personnelles, Amis, Alarmes, Capteurs Natifs & Encapsulation Android .apk
- **Statut de cadrage :** `🔒 Ordonnancement séquentiel E.1 ➔ E.6 validé et verrouillé par l'utilisateur (suivi du Jalon E.7 Mode Expert)`.
- **Contenu :**
  - Archétype *Livre des Comptes & Patrimoine* (Poste principal unique + Étiquettes/Biens héritées sans double comptage, 4 poches, quote-part `%`, suivi unitaire `Quantité × Valeur`, double prévisionnel + simulateur pluriannuel 1–10 ans « Et si ? », rendement net et couverture des charges).
  - Archétype *Comptes Vacances entre Amis* (dettes avec calcul journalier exact $C \times t \times \frac{j}{365}$, amortissement, supplément forfaitaire, multi-prêteurs, recalcul immédiat sur remboursement anticipé, rappel doux d'échéance et apports en nature avec modèles d'équipements/véhicules/hébergements réutilisables dans l'Annuaire).
  - Alarmes locales natives et gestionnaire de réveils programmables.
  - Encapsulation Android `.apk` autonome (`Capacitor` + `android:hasFragileUserData="true"` + scripts de build PC et GitHub Actions) **+ branchement du pont `NativeCapacitorSensorBridge`** exposant les capteurs matériels natifs Android (podomètre cumulatif / `Health Connect` sur période, baromètre, NFC) sur le même `SensorAdapterContract`.
- **Modèle IA Free Tier conseillé :** **`Neon`** *(ou `Hydrogen`)*.

### Jalon E.7 : Mode « Expert » & Studio Créatif Déclaratif *(ultérieur, branché sans refonte sur les prises `Palier 3A`)*
- **Positionnement :** totalement invisible dans l'interface jusqu'à son développement effectif (`REGLES_UI.md §1.3`), puis activable volontairement via un interrupteur dédié dans les Paramètres.
- **Contenu (`ANNEXE_1 §8.2` ; `ANNEXE_2 §10`) :**
  - **Studio de Carnet Expert :** mise en page multi-sections/onglets/grilles, champs et sections conditionnels, multi-vues nommées sauvegardées par Carnet (`SavedViewConfig`), compteurs/totaux d'en-tête (`KPI`), relations typées inter-Carnets via `links`, sources de capteurs périodiques et packaging complet de Modèles Expert (notice + exemples).
  - **Studio de Modules Déclaratifs Utilisateur (`UserModuleDefinition`) :** création de modules nommés réutilisables sur plusieurs Carnets (`facets.u_<id>`), soumis aux mêmes garanties « Zéro Trace » (`Option B`) et transfert inter-Carnets que les Briques natives.
  - **Moteur de Formules & Calculs sans code (`src/compute/formulaEngine.ts`) :** évaluateur AST JSON pur dans `ComputeWorker` (zéro `eval()`/`new Function()`, DAG anti-cycle, quotas stricts, exactitude aux centimes `INTEGER`, agrégations WBS/périodiques/liens), assistant visuel cliquable de construction de formules.
  - **Automatisations locales bornées, Gabarits d'export HTML déclaratifs & Partage JSON audité** (`.cami-template.json` / `.cami-module.json` sans donnée privée).
- **Modèle IA Free Tier conseillé :** **`Neon`** *(criticité sécurité sandbox AST & DAG)*.

---

## 3. Règles de Calibrage Strict des Lots (Phase 6) et des Étapes (Phase 8)

- **Source unique de vérité :** les règles méthodologiques généralistes de calibrage des Lots et des Étapes (ciblage d'une seule couche DAG, plafond de `1` à `3` fichiers et `<= 350–400` lignes par étape, interdiction de modifier plusieurs modules `⚠` dans une même étape et ordre systématique `npm run lint` avant les tests ciblés) résident exclusivement dans **[`REGLES_EVOLUTIONS.md §3.1 & §2.10.1`](./REGLES_EVOLUTIONS.md)** ; les garde-fous et tests spécifiques à *Cami le Carmalin* résident dans **[`REGLES_CONCEPTION_DEV.md §6`](./REGLES_CONCEPTION_DEV.md)**.
