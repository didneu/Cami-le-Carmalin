# Résumé Séquentiel et Exhaustif des Évolutions — « Cami le Carmalin » *(ex-« Mes Agendas Autonomes »)*

> **Demande initiale du développeur : (à respecter pour les mises à jour de ce document)** 
>  *« En te basant Sur les fichiers descriptifs d'évolution (Fichier principal des réflexions et ses annexes), Fais-moi un résumé (inclus et détaille individuellement chacune des phases prévues) séquentiel Simple court et exhaustifs De toutes les choses à faire Qui sont déjà prévues. Intercale En gras Les paragraphes (avec le même niveau de résumé) de tout ce qu'il manque pour arriver À finaliser l'évolution de l'application. »  
>  
> **Source documentaire :** Fichier Maître (`Reflexion_Generalisation_Agendas_Universels.md`), Stratégie de bascule (`Strategie_Reimplantation_FromScratch_Mere_Declarative.md`), Règles UI (`REGLES_UI.md`) et les 3 annexes spécialisées (`ANNEXE_1_SPECIFICATIONS_FONCTIONNELLES.md`, `ANNEXE_2_ARCHITECTURE_TECHNIQUE.md`, `ANNEXE_3_FEUILLE_DE_ROUTE_JALONS.md`).  
> **Méthodologie :** Pipeline officiel en 10 phases régi par `/regles-evolutions/REGLES_EVOLUTIONS.md`.  
> **Convention de lecture :** Les sections et actions prévues sont présentées en texte standard ; **les paragraphes en gras intercalés détaillent de manière concise tout ce qu'il manque pour parvenir à finaliser l'évolution**.

---

## Table des matières

- **1. Phase 1 — Assainissement préalable du socle existant (« Socle sain »)** — *Portée : Jalons `S.1` à `S.3`, retrait `jsPDF` (`v1.8.0.8`), `Jalon S.4` gelé pour l'UI et arbitrage de bascule*
  - Déjà prévu au plan d'action · Ce qu'il manque pour finaliser
- **2. Phase 2 — Cadrage stratégique et périmètre de l'évolution (`🔒 VERROUILLÉE`)** — *Portée : vision « Cami le Carmalin » (56 Carnets, catalogue ouvert de Briques) et synthèse des 10 blocs / 27 arbitrages validés*
  - Déjà prévu au plan d'action · Ce qu'il manque pour finaliser
- **3. Phase 3 — Spécifications fonctionnelles détaillées (Annexe 1)** — *Portée : 56 archétypes, 4 régimes, champs temporels/rappels multi-mois, propagation WBS, liens rompus 3 états, gouvernance multi-utilisateurs & Lecture seule, catégories de Carnets & Carnet combiné (`Sans date (N)`), 7 regroupements, 10 briques socle obligatoires + famille unifiée de `3` modules transversaux (`Annuaires`, `Acteurs`, `Ressources partagées`), impression dialogue unique & export texte `.txt`/copier, `6` langues `i18n`, verrouillage démarrage `V1`/`U1` + séquestre Administrateur, création libre Mode Simple / Expert, multi-médias audio, capteurs, Distribution par Étages et approfondissement Just-in-Time en Étape 5*
  - Déjà prévu au plan d'action · Ce qu'il manque pour finaliser
- **4. Phase 4 — Spécifications techniques & Contrats d'architecture (Annexe 2)** — *Portée : Micro-Noyau Strict (< 15 %), 6 compartiments étanches, 2 Workers (`DataWorker`/`ComputeWorker`), `ProgressBus`, 8 prises extensibles Jour 1 (dont `EntitlementGate`/`Ed25519` & `UserContextContract`), `'meta_carnet'` dans `spaces.kind`, `DataDictionary` & `i18n` `6` langues, 4 portées de paramètres/modales, Templates JSON purs, Magasin Canonique Indépendant, `4` mécanismes de robustesse Google Drive, verrouillage global `V1(b)` RAM + séquestre Admin, capteurs & emballages Multi-OS, `DeltaSync`, anti-doublons natifs & schémas SQL (Socle en Atelier 2B puis Just-in-Time)*
  - Déjà prévu au plan d'action · Ce qu'il manque pour finaliser
- **5. Phase 5 — Feuille de route globale incrémentale (`Étapes 2–5` / Paliers `3A–3C` & Jalons `E.1`–`E.8`)** — *Portée : module `États` achevé (`11/11`), Mode Incrémental Utilisable (`Étape 2 allégée 2A–2B/2C, Points 1–10, Série 2 & Série 3`, `Étape 3 [3.1–3.3]`, `Étape 4 [4.1–4.6]` incluant Google Drive résilient, modale responsive `6` gabarits, agrandissement dissocié, `Acteurs` `4.3` & impression dialogue unique `4.4`, `Étape 5` 1 morceau à la fois incluant `Carnet combiné` `E.5`, `Ressources partagées`, export texte, `5` langues `i18n`, verrouillage démarrage + biométrie `E.6`, `E.7`, `E.8` & futur UI Multi-Utilisateurs)*
  - Déjà prévu au plan d'action · Ce qu'il manque pour finaliser
- **6. Phase 6 — Découpage en lots du jalon actif** — *Portée : règles de découpage en paquets autonomes sans dépendance circulaire*
  - Déjà prévu au plan d'action · Ce qu'il manque pour finaliser
- **7. Phase 7 — Préparation des ressources** — *Portée : inventaire et vérification préalable des outils, hébergements ou SDK externes*
  - Déjà prévu au plan d'action · Ce qu'il manque pour finaliser
- **8. Phase 8 — Préparation du contexte & Rédaction des Prompts** — *Portée : inspection ciblée, découpage en étapes (`1/N`) et rédaction des prompts Obsidian*
  - Déjà prévu au plan d'action · Ce qu'il manque pour finaliser
- **9. Phase 9 — Implémentation chirurgicale** — *Portée : intégration du code étape par étape sans raccourci ni régression*
  - Déjà prévu au plan d'action · Ce qu'il manque pour finaliser
- **10. Phase 10 — Validation, Verrouillage & Boucles de progression** — *Portée : chaîne de tests, recette humaine, documentation, push GitHub et boucles de progression*
  - Déjà prévu au plan d'action · Ce qu'il manque pour finaliser

---

## 1. Phase 1 — Assainissement préalable du socle existant (« Socle sain »)

### Déjà prévu au plan d'action (Annexe 3 §1)
- **Jalon S.1 :** Audit et correction des cas limites de calculs dans le domaine pur (`src/domain/` : dates ISO/FR, calculs de fin de mois et années bissextiles, récurrences cycliques, compteurs et arborescence hiérarchique WBS) avec pose de tests automatisés de non-régression. *[🔒 Clos et archivé sur v1.8.0.8, suites de tests transplantées depuis `/reference_historique_v1/src/__tests__/`]*
- **Jalon S.2 :** Audit et renforcement du moteur de stockage et de synchronisation (`src/storage/`), contrôle de robustesse du coffre-fort chiffré (`PBKDF2 / AES-GCM`), vérification des écritures atomiques et des flux virtuels Android SAF / FSA. *[🔒 Clos et archivé sur v1.8.0.8, transplantation SAF/coffre depuis `/reference_historique_v1/`]*
- **Jalon S.3 :** *(Option 1 validée)* Élagage du code mort et retrait du DOM des boutons/onglets factices, masquage propre sans bouton grisé en préservant en coulisses le socle Serveur PHP et le Coffre PIN. *(Sous-lot `<symbol>` accompli en `v1.8.0.6` ; suppression de `jsPDF` et des 2 entrées PDF obsolètes accomplie en `v1.8.0.8` ; 🔒 clos et archivé sur v1.8.0.8).*
- **Jalon S.4 (Volet Développeur) :** Finitions utilisateur *(🔒 clos et archivé sur v1.8.0.8 — gelé pour toute retouche cosmétique sur l'ancienne UI suite à la stratégie de bascule `v1 ➔ Remix`, strictement réservé aux éventuels bogues bloquants)*.

### Ce qu'il manque pour finaliser cette étape
**L'Étape 0 (`v1.8.0.8 Référentiel d'Or`) et l'Étape 1 complète (`Phases 1A à 1D`) sont `🔒 VERROUILLÉES` (`13–14/12/2026`), les Ateliers `2A & 2B` de l'Étape 2 allégée sont `✅ Stabilisés` (`14/12/2026`) et la `Phase 2C` (`n°23`), les `Compléments Points 1–10` (`n°24–25`), la `Série 2` (`n°26`) ainsi que la `Série 3 (7 groupes A–G, 12 points)` (`n°27`) sont `✅ Arbitrés` (`16/12/2026`, réouvrables). Le projet est volontairement en pause avant le passage aux `Phases 6–8` de l'Étape 3 (`Tranches 3.1 à 3.3`) dans l'attente d'éventuels autres points à éclaircir par le développeur.**

---

## 2. Phase 2 — Cadrage stratégique et périmètre de l'évolution (`🔒 VERROUILLÉE`)

### Déjà prévu au plan d'action (Fichier Maître §1–§2)
- Cadrage de la vision de **« Cami le Carmalin »** (*Le Carnet Malin à votre Image*), plateforme de **56 Carnets Universels à parité** (28 Grand public + 28 Petites entreprises avec notices particulières, catalogue ouvert de Briques, 4 régimes temporels, distribution Multi-OS PWA + Android/Apple + Desktop Tauri, `SQLite-Wasm + OPFS`, `DeltaSync` et distribution par étages).
- Enregistrement des **10 blocs structurants** regroupant les **27 arbitrages** validés (`Reflexion §1`) :
  1. *Socle sain préalable :* audit, correction et élagage des boutons grisés en Phase 1 ;
  2. *Distribution Multi-OS autonome :* abandon définitif du monolithe HTML de l'application entière (documentations et exports en HTML autonome hors-ligne précaché dans `docs/`) et déploiement depuis un unique `dist/` vers PWA, mobile `Capacitor` (Android `.apk`/`.aab` + Apple iOS/iPadOS `.ipa`) et Desktop `Tauri` (Windows/macOS/Linux) ;
  3. *Architecture mobile Local-First :* Micro-Noyau Strict (< 15 %) + 6 compartiments étanches + 2 Workers mutualisés (`DataWorker`/`ComputeWorker`) + Templates JSON purs, base SQLite-Wasm OPFS (`opfs-sahpool` sans en-têtes COOP/COEP) et DeltaSync bi-transport (avancé dès Carnet `#1` pour Local/Google Drive résilient/SAF) ;
  4. *Invariants métier :* **8 Statuts système verrouillés** (`Activé`, `Nouveau`, `En attente`, `Bloqué`, `Reporté`, `Terminé`, `Archivable` sarcelle WCAG AA avec masquage indépendant de `Terminé`, `Supprimé`) + champs temporels auto (`created_at_ms`/`updated_at_ms`), `Date d'échéance` distincte et **rappels multiples jusqu'à plusieurs mois à l'avance** + limites facultatives de récurrence (`RecurrenceEndRule`) + clé d'idempotence `(series_id, origin_date, occ_idx)` + icônes `<symbol>` récurrence/exception + propagation WBS parent ➔ sous-éléments + `UUIDv7` jamais réutilisés & liens rompus 3 états + **10 briques socle obligatoires (`alwaysActive: true`)** dont Archivage Hybride, **2 Annuaires partagés (`person_physical`/`person_legal` + `affiliation` + `user_relations`)**, **Passerelle `.ics` 100 % `VEVENT` + `VALARM`** (sans `VTODO`/Google Tasks), **`deduplication` 3 catégories** et **`progress-feedback`** + **1er module indépendant « États personnalisés »** (`Sélection de modules`), famille unifiée de `3` modules transversaux (`Annuaires`, `Acteurs`, `Ressources partagées`), Thème « Léger » et poignées invisibles (`REGLES_UI.md`) ;
  5. *Ordonnancement séquentiel des jalons :* enchaînement logique validé de `E.1` à `E.6`, suivi des extensions `Jalon E.7` (Mode Expert), `Jalon E.8` (Distribution par Étages, Licences `Ed25519` & Services) et du futur jalon UI Multi-Utilisateurs ;
  6. *Biens mixtes (Voilier / Locatif) :* **Poste unique comptable** + **Étiquettes/Biens héritées** sans double comptage, rendement locatif net ($\text{Recettes} - \text{Charges}$) et couverture des charges ;
  7. *Patrimoine & Simulateur :* 4 poches, **quote-part `%`**, **suivi unitaire `Quantité × Valeur`** hors-ligne et **simulateur pluriannuel « Et si ? »** (1–10 ans) non destructif ;
  8. *Dettes & Apports entre amis :* calcul journalier exact ($C \times t \times \frac{j}{365}$), amortissement, supplément, multi-prêteurs, apports en nature (barèmes, abattements, Annuaire) ;
  9. *Découplage progressif en 4 portées :* migration validée des **26 paramètres** codés en dur/locaux vers **4 portées de paramètres & modales dédiées** (*Application globale / Profil Utilisateur `.ics`, `6` langues & Menus*, *Appareil courant / Agrandissement dissocié, Libellés, Calendrier & Mode Dev*, *Carnet actif*, *Référentiels partagés — 2 Annuaires, Acteurs & Ressources partagées*) avec rétrocompatibilité totale ;
  10. *Arbitrage stratégique vers la Mère Déclarative from scratch (`12/12/2026`), Magasin Canonique (`Option 2`), Micro-Noyau Strict (`Option B`), Création Libre (`13/12/2026`), Mode Incrémental Utilisable (`14/12/2026`), Distribution par Étages (`14/12/2026`), Finition `Phase 2C` / `Option permanente 10A`, Compléments Points `1–10` (`n°24–25`), Série 2 (`n°26`) & Série 3 (`n°27`, `16/12/2026`) :* bascule officielle via Remix AI Studio (`v1.8.0.8` dans `/reference_historique_v1/`) selon le protocole incrémental en 6 étapes (`Étapes 0 à 5`) détaillé dans [`Strategie_Reimplantation_FromScratch_Mere_Declarative.md`](./Strategie_Reimplantation_FromScratch_Mere_Declarative.md), complété par les `7` groupes `A–G` de la Série 3 (Catégories de Carnets `A1`/`B1` + badge partage + **« Carnet combiné »** `meta_carnet` + volet `Sans date (N)`, agrandissement dissocié `50–200 %`/`75–150 %` + pincement `P1` + modale responsive `6` gabarits, famille unifiée `Annuaires`/`Acteurs`/`Ressources partagées` `R1`/`S1`, impression dialogue unique + export texte `.txt`/copier, `4` mécanismes de robustesse Google Drive + OAuth Production `Phase 7`, `6` langues `i18n`, et verrouillage complet au démarrage `V1`/`U1` + biométrie `E.6` + séquestre Administrateur sur place/à distance + pastille en-tête `H1`).

### Ce qu'il manque pour finaliser cette étape
**Aucun point en attente : la Phase 2 est officiellement validée et verrouillée (`🔒 VERROUILLÉE`).**

---

## 3. Phase 3 — Spécifications fonctionnelles détaillées (Annexe 1)

### Déjà prévu au plan d'action (Annexe 1 §1–§9)
- Spécification des **56 archétypes de Carnets à parité** présentés en **2 onglets + filtre** (*Particuliers & Famille* `#1`–`#28` : RDV, Objets, Idées, Projets, Comptes, Amis, Santé, Occasion, Locations, Entretien, Abonnements, Fêtes, Cuisine/Anti-Gaspi, Courses, Garanties, Jardin/Plantes, Habitudes, Valises, Voyages, Animaux, Cadeaux, Corvées, Révisions, Sport, Cave FIFO, Garde alternée/Aidants, Congés/RTT, Bénévolat ; *Petites entreprises & Indépendants* `#29`–`#56` : Chantiers, Stock seuils, Devis/Factures, Flotte, Éditorial, RDV clientèle, Sur-mesure, Gîtes, SAV comptoir, Marchés, Prospects, Fournisseurs, Sous-traitants, Équipe, Forfaits d'heures, HACCP, EPI, Formations, Échéances TPE, Notes de frais, Dépôt-vente, Lots prod., Photo/Livrables, Contrats entretien, Conciergerie, Livraisons, Bons cadeaux, Sinistres).
- Définition des 4 régimes temporels transversaux : Horaire strict, Journée entière, Multi-journées, Intemporel sans date.
- Spécification des fonctionnalités transversales : **7 regroupements documentés** (public 2 onglets, cartographie du **catalogue ouvert de Briques** fondé sur les 10 briques initiales `A–J` `Annexe 2 §6.4`, **Pivot central + 6 bassins de ponts inter-Carnets** `Annexe 1 §3.9`, gabarits d'écran, confidentialité/valeur probante, capteurs/terrain et 4 vagues de priorité `Annexe 1 §3.10`), boucle `Cuisine ⇄ Courses`, connecteurs gratuits non figés, notices HTML (`Documentation`), Prêts & Emprunts, scan caméra hors-ligne, 9 vues, exports (`.zip`, `.xlsx`, `.ics`, `.html`), **Création Libre en 2 niveaux (`Annexe 1 §8`)** (Mode Simple 12 champs utiles dont médias audio/vidéo/docs et capteurs avec repli manuel vs futur Mode Expert `Jalon E.7`) et **Distribution par Étages, Essai 30 j & Services (`Annexe 1 §9`)** (4 étages déblocables avec base gratuite à vie incluant présélection de Briques principales, Option A Catalogue uniquement, Zéro prise d'otage, services gratuits/payants orthogonaux).

### Ce qu'il manque pour finaliser cette étape
**En Mode Incrémental Utilisable (`14/12/2026`), le Carnet `#1` (*Carnet d'échéances*), la Brique E (`États personnalisés`), l'Annuaire Email et la Passerelle `.ics` sont déjà spécifiés pour démarrer l'Étape 4 dès le Socle prêt. L'approfondissement unitaire des 55 autres fiches d'archétypes, des futures Briques du catalogue ouvert, de la grille finale des étages/services (`E.8`) et des cas limites chiffrés (balances d'équité entre amis au centime près, simulation patrimoniale, fiches santé) se conduit désormais *Just-in-Time* au fil de l'Étape 5 (« 1 Morceau à la Fois »), chaque morceau étant stabilisé par un Point de Stabilisation (`✅ Stabilisé — réouvrable à tout moment`).**

---

## 4. Phase 4 — Spécifications techniques & Contrats d'architecture (Annexe 2)

### Déjà prévu au plan d'action (Annexe 2 §1–§11)
- Architecture **Micro-Noyau Strict (< 15 %)** (`Option B` validée le `13/12/2026`, `index.html < 150` l., `TypeScript pur + DOM natif` sans framework UI, `src/contracts/` 0 octet runtime + **8 prises extensibles Jour 1** dont `EntitlementContract`/`EntitlementGate` neutre et `UserContextContract` Multi-Utilisateurs enrichi, `src/kernel/` avec `CommandBus` [rejet Lecture seule + propagation WBS atomique + verrou double-soumission] + `ProgressBus` [`250 ms`, `AbortController`] + **`Undo/Redo` 30 actions**, **CSS natif pur `src/theme/` (zéro Tailwind, cadrage `Option 8A` + tactile sans rail, animations GPU `60 fps` progression, `<symbol>` récurrence/exception) & `src/ui-kit/` (dont `ActionBar` barre unique fixe + indicateur `progress-feedback` 2 modes) + `FieldRegistry` + `DataDictionary`**, **`src/i18n/fr.json`**, `DataWorker` paginant 30–80 lignes + `ComputeWorker` paresseux avec moteur de dédoublonnage 3 catégories, vérification `Ed25519` hors-ligne et futur sandbox AST sans `eval()`, `UniversalRenderer` + Vues en `import()`, **catalogue ouvert de Briques** étanches dont **10 obligatoires `alwaysActive: true`** sans import croisé et 56 Templates en manifestes JSON purs) verrouillée mécaniquement par `architectureGuard.test.ts`.
- Modèle de stockage Local-First `SQLite-Wasm + OPFS` (`opfs-sahpool` sans `COOP/COEP`, micro-cache visuel anti-flash `<= 3` clés dans `localStorage` resynchronisé depuis `spaces`) structuré en **Magasin Canonique Indépendant du Code (`Option 2` validée le `13/12/2026`)** autour de **5 structures fixes** (`records` avec `created_by`/`updated_by`, `updated_at_ms`, `due_local`/`due_utc_ms`, `reminders_json` et `facets.custom`/`facets.u_<id>`, `links` dont `affiliation` et `meta_json.target_label_snapshot` hors `vault_scope`, `spaces` typé par `kind` incluant `user_blueprint`, `user_module`, `shared_catalog`, `app_global_preferences` & `user_profile` enrichi avec `license_token`, `ownership`/`acl` privé par défaut et `dismissed_duplicate_pairs`, `derived_indexes` locaux reconstructibles avec `derived_field_values` et `local_device_kv`, `sync_journal` avec `actor_user_id` + `media_blobs` multi-médias audio/vidéo/docs hors SQLite), doté des **5 invariants Jour 1** (**`UUIDv7` immuable jamais réutilisé**, **`HLC`** + tombstones + fusion champ par champ, `schema_version` + **« Unknown-Field Pass-Through »**, **`PRAGMA quick_check`** + sauvegarde OPFS pré-migration) et des **4 portées de paramètres/modales**.
- Contrats normalisés des briques (`BriquePlugin` : cycle `mount`/`unmount` « Zéro Trace », `alwaysActive`, `Option B` sur `facets.<brique_id>`, préparation aux transferts inter-Carnets, audit pré-récupération des anciens Carnets), des templates JSON (`CarnetBlueprint`/`CarnetInstance`), des droits (`EntitlementContract` par capacités `capabilities[]` + `min_tier`), des capteurs/OS (`SensorAdapterContract` : `WebSensorBridge` PWA + `NativeCapacitorSensorBridge` Android/Apple + `NativeDesktopBridge` Tauri) et du module isolé de migration historique v1 (`carnet1LegacyMigrator.ts`).
- Moteur différentiel `DeltaSync` bi-transport sur `sync_journal` avec fusion champ par champ par `HLC` (Drives virtuels/SAF avancé dès Carnet `#1` OU serveur PHP/MySQL avec CORS), **distribution Multi-OS 100 % installable & réinstallable hors réseau sans perte** depuis un unique `dist/` (**PWA** `sw.js` + `dist_pret_a_heberger/` + Mobile **`Capacitor`** Android `.apk`/`.aab` & Apple iOS/iPadOS `.ipa` avec *Fichiers*/Finder + Desktop **`Tauri`** Windows `.exe`/`.msi` + Pack Hors-Ligne WebView2 + Portable `.zip` USB sans admin, macOS `.dmg`/`.app` universel, Linux `.AppImage` sans FUSE/Portable + `.deb`/`.rpm` + `.flatpak` hors-ligne, reprise universelle via `Cami-le-Carmalin/`, `.zip` et `.cami-license`) et gouverneur d'énergie `powerGovernor.ts`.

### Ce qu'il manque pour finaliser cette étape
**En Mode Incrémental Utilisable, le DDL SQL exact des 5 structures fixes (incluant `'meta_carnet'` dans `spaces.kind`, les 8 statuts système, `due_local`/`due_utc_ms`/`reminders_json`/`updated_at_ms`, `links.meta_json.target_label_snapshot`, les prises d'Archivage Hybride et les prises Multi-Utilisateurs enrichies) + `local_device_kv` (Portée 2), l'architecture des 8 fichiers `src/contracts/` (dont les 8 prises Jour 1, `MetaCarnetConfig`, `ResourceAssignment`, `DeviceZoomPrefs`, `AppLockConfig`, `AdminRecoveryEnvelope`, `DataDictionaryEntry`, `ProgressBusContract` et `ArchiveBatchMeta`), les protocoles opérationnels du Socle (`DeltaSync` + `4` mécanismes Google Drive, garde-fous OPFS & refus propre 3 écrans, coffre `AES-GCM` + verrouillage global `V1`/`U1` + séquestre Administrateur sur place/à distance, Corbeille/Archivage/seuil/GC, PWA `sw.js` v2, fuseaux horaires/`DST`, diagnostic anonymisé, `i18n` `6` langues), la finition `Phase 2C` (`n°23`), les Compléments Points `1–10` (`n°24–25`), la Série 2 (`n°26`) et la Série 3 (`n°27`) sont désormais `✅ Stabilisés / Arbitrés` (`14–16/12/2026`, `ANNEXE_2 §12`) ; les contrats avancés des Briques (`A–D, F–J` et futures), du Mode Expert (`E.7`), des licences `Ed25519` (`E.8`) et de l'UI Multi-Utilisateurs seront complétés *Just-in-Time* lors de l'Étape 5.**

---

## 5. Phase 5 — Feuille de route globale incrémentale (`Étapes 2–5` / Paliers `3A–3C` & Jalons `E.1`–`E.8`)

### Déjà prévu au plan d'action (Annexe 3 §2 & Stratégie §4)
- Module `États personnalisés` entièrement achevé sur la base `v1.8.0.8` (**1–11/11 ✅** + correctif `Option B & Zéro Trace`, `275/275` tests) servant de référence comportementale aux futures briques.
- Trajectoire incrémentale utilisable de version en version pilotée par [`Strategie_Reimplantation_FromScratch_Mere_Declarative.md §4`](./Strategie_Reimplantation_FromScratch_Mere_Declarative.md) et alignée avec les jalons `E.1`–`E.8` :
  - *`Étape 2 allégée` (Ateliers `2A` & `2B` + `Phase 2C` + Compléments Points `1–10` + Série 2 + Série 3 `7` groupes `A–G`) :* **Charte Socle UI Niveau 1** (`REGLES_UI.md`) suivie du **DDL SQL exact, des contrats TypeScript du Socle et de l'ensemble des Arbitrages `n°23–27`** (`ANNEXE_2 §12`).
  - *`Étape 3` (`Tranches 3.1–3.3` = Palier `3A` — Socle Minimal utilisable) :* **`3.1`** `src/contracts/` (8 prises Jour 1 enrichies + contrats `MetaCarnetConfig`/`ResourceAssignment`/`AppLockConfig`/`DeviceZoomPrefs`/`DataDictionaryEntry`/`ProgressBusContract`), `src/theme/` + `clay3dSymbols.ts`/`icons.ts` (`--cami-scale-data`/`--cami-scale-ui`, `Option 8A`, `60 fps` progression, `<symbol>` récurrence/exception), `src/ui-kit/` (6 primitives dont `ActionBar` barre unique fixe + `progress-feedback` 2 modes + `4B` + `ModalStack`/`5C` + `FieldRegistry`), socle `i18n` `fr.json` prêt pour `6` langues + `DataDictionary`, menus `Option M1`, Menu `☰` + Mode Dev + Cartouche `5A`, 4 modales de portée et Guide v2 ; **`3.2`** `DataWorker` (`@sqlite.org/sqlite-wasm` + `opfs-sahpool` + `'meta_carnet'` dans `spaces.kind` [zéro UI factice] + refus propre 3 écrans + 5 structures + `UUIDv7`/`HLC`/`rank_key`/`FormDrafts`), copie OPFS pré-migration, Export/Import `.zip`, Diagnostic & PWA (`sw.js` v2) ; **`3.3`** Micro-Noyau (`CommandBus` + `ProgressBus` + `EntitlementGate` neutre + profil solo `admin` + `Undo/Redo` + `crashGuard.ts`), `ComputeWorker` paresseux, `UniversalRenderer` & Écran d'Accueil.
  - *`Étape 4` (`Tranches 4.1–4.6` = Palier `3B` — Parité complète `v1 ➔ v2` Carnet `#1` + `États` + `Acteurs` + `.ics`) :* **`4.1`** Carnet `#1` cœur (WBS + propagation parent ➔ sous-éléments, 8 Statuts dont `Archivable`, champs temporels auto/`Date d'échéance`/rappels multi-mois, liens rompus 3 états, récurrences bornables + clé d'idempotence, `9ᵉ` brique `deduplication` 3 catégories, **modale d'édition responsive `6` gabarits**, **agrandissement dissocié `50–200 %`/`75–150 %` + pincement `P1`**, **catégories de Carnets `A1`/`B1`**, vue Liste, Corbeille + **`DeltaSync` Local / Google Drive résilient [`4` mécanismes `AES-GCM`] / SAF**) ; **`4.2`** **Brique E `États personnalisés`** (`Zéro Trace`) ; **`4.3`** **Vues Calendriers enrichies** + **2 Annuaires partagés** + **Brique transversale optionnelle `Acteurs & Types de rôles` (`Option A`, pré-cochée Carnet `#1`)** ; **`4.4`** **Médias**, **Impressions A4 en dialogue unique** & HTML autonome, **Imports/Exports `.xlsx`/CSV** (`DataDictionary`/`Légende` + dédoublonnage import) ; **`4.5`** **Migration non destructive `v1 ➔ v2`** + compléments Synchro/Coffre + **« Fixture d'Or »** ; **`4.6`** **Passerelle Universelle `.ics` obligatoire 100 % `VEVENT` + `VALARM`** — avec boucle ouverte *Utilisation réelle ➔ retouches*.
  - *`Étape 5` (Croissance libre « 1 Morceau à la Fois » = Palier `3C` + Extensions `Jalon E.7`, `Jalon E.8` & futur UI Multi-Utilisateurs) :* **« Carnet combiné » multi-carnets `meta_carnet` (`E.5`, volet `Sans date (N)`)**, **Brique transversale optionnelle `Ressources partagées` (`R1`/`S1`)**, **Exportation textuelle paramétrable `.txt`/copier** (`Titres + Dates` par défaut), **`5` autres langues `i18n` (`en, nl, de, es, it` + sélecteur Modale 1)**, **Verrouillage complet au démarrage `V1`/`U1`** (`V1(a)` + `V1(b)` Coffre Global `AES-GCM-256` RAM, récupération Administrateur sur place & à distance, pastille en-tête `H1`, **biométrie native optionnelle `E.6`**), nouvelles Briques du catalogue ouvert (`A`–`J`, Archivage Hybride et futures), Vues `E.5`, Templates (`#2`–`#56`), `Lot E.2.2`, Mode Simple, alarmes natives & emballages Multi-OS (`E.6`), Mode Expert (`E.7`), **Distribution par Étages (`E.8`)** et **UI Multi-Utilisateurs** (incluant badge discret de partage).

### Ce qu'il manque pour finaliser cette étape
**La feuille de route incrémentale adaptée (incluant les Arbitrages `n°20` à `n°27` : Mode Incrémental, Distribution par Étages, `Archivable`/Archivage Hybride, Finition `Phase 2C` / `Option 10A`, Compléments Points `1–10`, Série 2 et Série 3 `7` groupes `A–G`) est intégralement intégrée, les Ateliers `2A & 2B` sont `✅ Stabilisés` (`14/12/2026`) et les arbitrages `n°23–27` sont actés (`16/12/2026`). Pause volontaire en cours avant d'ouvrir les `Phases 6–8` de l'Étape 3 (`Tranche 3.1`) au signal explicite du développeur.**

---

## 6. Phase 6 — Découpage en lots du jalon actif

### Déjà prévu au plan d'action (Pipeline §2.6)
- Découpage séquentiel du jalon actif (`Paliers 3A–3C` et jalons `E.1` à `E.8`) en petits lots autonomes, bornés et sans cycle (`Domaine ➔ Stockage ➔ Interface ➔ Impressions/Exports & Tests`).
- Respect des règles de calibrage légères et de la **règle permanente `Option 10A` (`REGLES_EVOLUTIONS.md §3.1`)** : 1 seule couche DAG, `1` à `3` fichiers cibles et max `350–400` lignes modifiées par étape, découpés par tranche.

### Ce qu'il manque pour finaliser cette étape
**Pour chaque jalon abordé (en commençant par l'Étape 3 uniquement lorsque le développeur donnera le signal de passage après avoir clarifié ses éventuels autres points), il manque la formalisation de la liste de ses lots unitaires selon l'Option permanente `10A`, la vérification de l'absence de cycle de dépendance, la validation par vos soins et le verrouillage officiel (`🔒 VERROUILLÉE`) de la Phase 6.**

---

## 7. Phase 7 — Préparation des ressources

### Déjà prévu au plan d'action (Pipeline §2.7)
- Identification et inventaire préalable de tous les prérequis externes pour le lot ou jalon actif : **passage de l'écran de consentement OAuth Google Cloud du mode *Test* (`7` jours) au mode *Production*** (stabilité Google Drive dès l'`Étape 4`), hébergement PHP/MySQL avec CORS autorisé (si synchro serveur ou service managé), keystore Android et SDK pour `.apk`/`.aab`, Mac/Xcode + compte Apple Developer pour `.ipa` iOS/iPadOS, chaîne Rust/`Tauri` pour exécutables Desktop Windows/macOS/Linux, prestataire de paiement (*Merchant of Record*) et clé privée `Ed25519` serveur pour `Jalon E.8`, ou acte formel d'absence de dépendance externe.

### Ce qu'il manque pour finaliser cette étape
**Pour chaque jalon ou lot requérant des ressources externes, il manque l'installation, la configuration, la documentation et la vérification opérationnelle des accès, suivies de votre confirmation formelle et du verrouillage officiel (`🔒 VERROUILLÉE`) de la Phase 7 avant toute rédaction de prompt.**

---

## 8. Phase 8 — Préparation du contexte & Rédaction des Prompts

### Déjà prévu au plan d'action (Pipeline §2.8)
- Inspection ciblée (`grep` + plage de lignes) des fichiers concernés et rédaction dans `Nouveaux_Prompts.md` au format Obsidian (blocs à quatre accents graves ````).
- Découpage systématique en micro-étapes autonomes (`Étape 1/N`, `<= 350–400 lignes`, max 1 module `⚠` par étape), **rédigées 1 tranche à la fois selon la règle permanente `Option 10A` (`REGLES_EVOLUTIONS.md §3.1`)**, avec ordre technique imposé : `npm run lint` (`tsc --noEmit`) en premier, puis test unitaire ciblé.

### Ce qu'il manque pour finaliser cette étape
**Pour chaque tranche active (`Option permanente 10A`), il manque la rédaction effective du prompt (ou de la séquence d'étapes `1/N`), la levée explicite de tous les cas limites d'entrée/sortie, votre relecture attentive, votre accord formel et le verrouillage officiel (`🔒 VERROUILLÉE`) de la Phase 8 avant toute injection de code.**

---

## 9. Phase 9 — Implémentation chirurgicale

### Déjà prévu au plan d'action (Pipeline §2.9)
- Intégration chirurgicale du code d'une seule étape à la fois dans le strict périmètre du prompt verrouillé, sans raccourci, en préservant l'autonomie PWA hors-ligne, les flux SAF/FSA et les plafonds modulaires.

### Ce qu'il manque pour finaliser cette étape
**Pour chaque étape ou prompt de lot, il manque l'exécution technique du code, la résolution des éventuelles erreurs de compilation immédiates et la livraison d'un code compilable sans erreur (`compile_applet`) pour entrée directe en Phase 10.**

---

## 10. Phase 10 — Validation, Verrouillage & Boucles de progression

### Déjà prévu au plan d'action (Pipeline §2.10)
- Contrôles automatisés gradués (`npm run lint` en premier, test unitaire ciblé par étape, puis `npm test` + build PWA + contrôle des plafonds `architectureGuard.test.ts` en fin de lot).
- Recette humaine, mise à jour documentaire (`/ARCHITECTURE_MAP.md`, Bloc Exécutif du Fichier Maître, Résumé séquentiel), commit/push GitHub systématique et application des 3 boucles (d'étapes, de lots, de jalons).

### Ce qu'il manque pour finaliser cette étape
**Pour chaque tranche ou morceau, il manque l'exécution complète de la chaîne de vérification technique (incluant la « Fixture d'Or » de non-régression dès la fin de l'Étape 4), votre boucle ouverte *Utilisation réelle ➔ corrections, modifications & retouches*, l'envoi du commit sur GitHub et le marquage en Point de Stabilisation (`✅ Stabilisé — réouvrable à tout moment`, jamais définitif avant la fin globale du projet) conformément à `REGLES_EVOLUTIONS.md §1.2`.**
