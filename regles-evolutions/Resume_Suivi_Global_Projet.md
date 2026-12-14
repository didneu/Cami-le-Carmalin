# Résumé du Suivi Global du Projet — « Cami le Carmalin » (Pipeline en 10 Phases & État d'Avancement)

> **RÉFÉRENTIEL OFFICIEL :** Ce  document synthétise la feuille de route consolidée du projet « Cami le Carmalin » ordonnée selon le Pipeline officiel en 10 phases, retraçant précisément ce qui a déjà été accompli (**FAIT**) et ce qui reste à exécuter. *(Exempté de Table des matières au titre de [`REGLES_EVOLUTIONS.md §1.3`](./REGLES_EVOLUTIONS.md) en tant que sommaire global en 10 phases.)*

---

## 1. Phase 1 — Assainissement préalable du socle existant (« Socle sain »)
- **1.1. Jalon S.1 :** Audit et correction des cas limites de calculs dans le domaine pur *(🔒 clos et archivé sur v1.8.0.8, suites de non-régression transplantées depuis `/reference_historique_v1/src/__tests__/datesAndRecurrence.test.ts` reprises en Paliers 3A/3B)*.
- **1.2. Jalon S.2 :** Audit et renforcement du moteur de stockage et du coffre-fort chiffré *(🔒 clos et archivé sur v1.8.0.8, transplantation SAF et coffre du Palier 3A depuis `/reference_historique_v1/`)*.
- **1.3. FAIT (Jalon S.3) :** Factorisation SVG `<symbol>` accomplie en `v1.8.0.6` ; suppression de `jsPDF` et des 2 entrées PDF obsolètes accomplie en `v1.8.0.8` *(🔒 clos et archivé sur v1.8.0.8 : la coquille vierge `index.html < 150` l. de la Mère Déclarative élimine nativement tout HTML mort)*.
- **1.4. Jalon S.4 (Volet Développeur) :** Finitions utilisateur et retouches visuelles *(🔒 clos et archivé sur v1.8.0.8 suite à la bascule vers le nouveau dépôt Remix, Étape 0 verrouillée le 13/12/2026)*.
- **1.5. FAIT — Étape 0 (`🔒 VERROUILLÉE`) & Étape 1 complète (`Phases 1A à 1D` — `🔒 VERROUILLÉE le 14/12/2026`) :** Figeage officiel de la `v1.8.0.8` comme **Référentiel d'Or** ; duplication Remix et nouveau dépôt GitHub (`Phase 1A 🔒`) ; archivage de l'ancien `src/` (84 fichiers) et de l'ancien `index.html` dans `/reference_historique_v1/`, coquille neuve TypeScript pur DOM natif sans framework (`index.html < 150` l. + `src/appEntry.ts`), identité `v2.0.0.0` et `"name": "Cami le Carmalin"` (`Phase 1B 🔒`) ; bascule officielle de `/REGLES_PROJET.md`, `/ARCHITECTURE_MAP.md` et garde-fou mécanique `architectureGuard.test.ts` (`Phase 1C 🔒`) ; révision documentaire en 3 micro-sous-lots `1D.1`–`1D.3` avec Option B dossier externe `'Cami-le-Carmalin'` (`Phase 1D 🔒`) ; puis adoption du **Mode Incrémental Utilisable (`14/12/2026`, Arbitrage `n°20`)**. Prochaine étape opérationnelle (en attente d'ordre explicite) : **Étape 2 allégée** (`Atelier 2A : Charte Socle UI Niveau 1 & 4 Modales par portée` puis `Atelier 2B : DDL SQL & Contrats du Socle`).

## 2. Phase 2 — Cadrage stratégique et périmètre de l'évolution (`🔒 VERROUILLÉE`)
- **2.1. FAIT :** Cadrage de l'identité cible « Cami le Carmalin », du vocable « Carnet », des 56 archétypes (`28 + 28`) et des **10 blocs / 20 arbitrages** structurants (dont Mode Simple / futur Mode Expert `E.7` et **Mode Incrémental Utilisable**).
- **2.2. FAIT :** Abandon du monolithe HTML et adoption de la PWA 100 % hors-ligne + documentation HTML autonome (`v1.8.0.8`).
- **2.3. FAIT :** Arbitrage stratégique vers la **Mère Déclarative from scratch** via Remix AI Studio (`Voie B`), sanctuarisation de la `v1.8.0.8` dans `/reference_historique_v1/` et protocole officiel incrémental en **6 étapes (`Étapes 0 à 5`)** consignés dans [`Strategie_Reimplantation_FromScratch_Mere_Declarative.md`](./Strategie_Reimplantation_FromScratch_Mere_Declarative.md).

## 3. Phase 3 — Spécifications fonctionnelles détaillées (Annexe 1)
- **3.1. FAIT :** Formalisation des 56 archétypes de Carnets, des 7 regroupements documentés, de l'Écran d'Accueil au premier lancement, de la préparation modulaire lors des transferts inter-Carnets, ainsi que de la **création libre Mode Simple (12 champs utiles dont audio/vidéo/docs et capteurs) et du futur Mode Expert (`ANNEXE_1 §8`)**.
- **3.2. Approfondissement unitaire (*Just-in-Time*) :** Carnet `#1`, Brique E (`États`), Annuaire Email et Passerelle `.ics` prêts pour l'Étape 4 ; fiches unitaires des 55 autres archétypes et cas limites chiffrés conduits un morceau à la fois en **Étape 5**.

## 4. Phase 4 — Spécifications techniques & Contrats d'architecture (Annexe 2)
- **4.1. FAIT :** Consolidation du **Micro-Noyau Strict (< 15 %, `Option B` : `index.html < 150` l., `TypeScript DOM pur` sans framework, `src/contracts/` 0 octet + 6 prises extensibles Jour 1, 6 compartiments étanches sans import croisé, `CommandBus` avec `Undo/Redo`, CSS natif `src/theme/` sans Tailwind + `src/ui-kit/` + `FieldRegistry`, `src/i18n/fr.json`, `DataWorker` + `ComputeWorker` paresseux avec futur sandbox AST sans `eval()`, Vues/Briques en `import()`, 56 Templates JSON purs)**, du **Magasin Canonique Indépendant du Code (`Option 2` : `records` avec `facets.custom`/`facets.u_<id>`, `links`, `spaces` typé par `kind`, `derived_indexes` avec `derived_field_values`, `sync_journal + media_blobs` multi-médias dont audio hors SQLite, `UUIDv7` + `HLC` + fusion champ par champ + « Unknown-Field Pass-Through » + `PRAGMA quick_check` + micro-cache visuel anti-flash `<= 3` clés dans `SQLite-Wasm + OPFS` sans `COOP/COEP`)**, des **4 portées de paramètres/modales**, du pont capteurs `SensorAdapterContract` (PWA + `.apk` Capacitor), de `DeltaSync`, de `.apk` Capacitor, du `Triptyque Universel`, du contrat `BriquePlugin` (Zéro Trace, `Option B`, transfert inter-Carnets, audit pré-récupération), de `CarnetBlueprint`/`CarnetInstance` et de `carnet1LegacyMigrator.ts`.
- **4.2. Schéma & Contrats finaux :** DDL SQL des 5 structures fixes du Magasin Canonique et contrats du Socle finalisés en **Atelier `2B`** ; schémas avancés des Briques `A–D, F–J` et du Mode Expert (`E.7`) complétés *Just-in-Time* en **Étape 5**.

## 5. Phase 5 — Feuille de route globale incrémentale (`Étapes 2–5` / Paliers `3A–3C` & Jalons `E.1`–`E.7`)
- **5.1. FAIT :** Adaptation en **Mode Incrémental Utilisable (`14/12/2026`)** : `Étape 2 allégée` (`Ateliers 2A–2B`) ➔ `Étape 3` (`3.1–3.3` = Palier `3A` Socle + 6 prises Jour 1 + 6 filets de sécurité) ➔ `Étape 4` (`4.1–4.6` = Palier `3B` Parité complète v1 Carnet `#1` + Brique E `États` en `4.2` + Calendriers & Annuaire Email en `4.3` + Médias & HTML/A4/`.xlsx`/CSV en `4.4` + migration v1/`DeltaSync`/`Fixture d'Or` en `4.5` + **Passerelle `.ics` en `4.6`**) ➔ `Étape 5` (`Palier 3C` + `Jalon E.7` « 1 Morceau à la Fois ») articulés avec `E.1`–`E.7` (`ANNEXE_3_FEUILLE_DE_ROUTE_JALONS.md §2`).
- **5.2. FAIT :** Intégration du socle `E.2` (`REGLES_UI.md` en 2 niveaux : Charte Socle stabilisée en `2A` + Extensions UI vivantes en Étapes `4–5`, thème « Léger », exports HTML autonomes en `v1.8.0.8`).

## 6. Phase 6 — Découpage en lots du jalon actif
- **6.1. Séquencement :** Découpage séquentiel des paliers/jalons en lots et sous-modules équilibrés (`150` à `400–600` l.) respectant le DAG sans cycle (`ANNEXE_3 §3`).

## 7. Phase 7 — Préparation des ressources
- **7.1. Prérequis :** Identification et vérification préalable des prérequis (dépôt Remix AI Studio, SDK Android `.apk`, hébergement PHP/MySQL CORS optionnel).

## 8. Phase 8 — Préparation du contexte & Rédaction des Prompts
- **8.1. FAIT :** Rédaction des 11 prompts du module « États personnalisés » (`/reference_historique_v1/Module-Etats-personalisés-Nouveaux_Prompts.md`) et des 7 prompts du Lot Précurseur *Annuaire Email & Passerelle `.ics`* (`/reference_historique_v1/Invitations-agenda-ICS-Nouveaux_Prompts.md`, conservé en référence pour réadaptation au `Palier 3B`).

## 9. Phase 9 — Implémentation chirurgicale
- **9.1. FAIT :** Implémentation intégrale du module **« États personnalisés »** (`1–11/11 ✅` achevés les `11–12/12/2026`) et de son correctif **Option B & parité « Zéro Trace »** (`275/275` tests validés sur `v1.8.0.8`, `/REPRISE_TRAVAIL.md` `INACTIF`).
- **9.2. Lot Précurseur (`Annuaire Email` & `Passerelle .ics`) :** Intégré dans l'**Étape 4** de la Mère Déclarative — champ `email` de l'Annuaire partagé en **`Tranche 4.3`** et **Passerelle Universelle `.ics` RFC 5545 en `Tranche 4.6`** ([`Strategie_Reimplantation_FromScratch_Mere_Declarative.md §4.5`](./Strategie_Reimplantation_FromScratch_Mere_Declarative.md)).
- **9.3. Étapes Incrémentales `3` (`3.1–3.3`), `4` (`4.1–4.6`) & `5` (`1 morceau à la fois` + `Jalon E.7`) :** Implémentation progressive à lancer après validation de l'**Étape 2 allégée** (`Ateliers 2A & 2B`), avec boucle ouverte *Utilisation réelle ➔ retouches* dès la `Tranche 4.1`.

## 10. Phase 10 — Validation, Points de Stabilisation & Boucles de progression
- **10.1. Vérification :** Exécution systématique de la chaîne de vérification (`npm run lint`, tests unitaires ciblés, `npm test` + « Fixture d'Or » dès fin d'Étape 4, parité « Zéro Trace », build PWA et garde-fous `architectureGuard.test.ts`).
- **10.2. Recette, Stabilisation réouvrable & Publication :** Boucle ouverte *Utilisation réelle ➔ corrections, modifications & retouches*, mise à jour documentaire, commit et push GitHub, et marquage en **Point de Stabilisation (`✅ Stabilisé — réouvrable à tout moment`)** (`REGLES_EVOLUTIONS.md §1.2`).
