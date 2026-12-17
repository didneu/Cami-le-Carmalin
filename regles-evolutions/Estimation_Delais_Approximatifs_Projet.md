# Estimation des Délais Approximatifs Prévus — « Cami le Carmalin » (`v2.0.0.0+`)

> **Objet :** Estimation indicative de la durée de conception, réflexion, développement, implémentation et stabilisation de l'ensemble de l'application **Cami le Carmalin** (58 Carnets dont bases relationnelles multitables `#57`/`#58`, catalogue ouvert de Briques à partir de la base `A–J`, emballages Multi-OS, Mode Expert `E.7` et Distribution par Étages `E.8`), calibrée sur un rythme de **1 h à 2 h par jour maximum**.
> **Date d'estimation :** `14/12/2026` *(actualisée le `16/12/2026` sur la terminologie consolidée des Arbitrages `n°20` à `n°28`)*.
> **Rappel méthodologique :** Document de pilotage indicatif (non normatif). Les fourchettes pourront être révisées à l'issue de l'Étape 3 et de l'Étape 4 selon la vélocité réelle constatée.

---

## Table des matières

- **1. Hypothèses de calibrage** — *Portée : rythme quotidien (1–2 h/j), paliers Free Tier IA, cycle Mode Incrémental et méthode de calcul des suppléments*
- **2. Tableau détaillé des délais estimés par étape et grand bloc** — *Portée : fourchettes en jours effectifs distinguant construction et supplément bugs/retouches/aléas OS*
- **3. Repères calendaires & Jalons intermédiaires exploitables** — *Portée : conversion en mois (7 j/7 vs 5 j/7), date d'usage quotidien (fin Étape 4) et V1 commercialisable anticipée*
- **4. Coût marginal du catalogue ouvert de Briques & Facteurs de variation** — *Portée : délai moyen par future Brique supplémentaire et principaux leviers d'accélération ou de dérive*

---

## 1. Hypothèses de calibrage

- **Disponibilité quotidienne :** **1 heure à 2 heures par jour maximum**, couvrant l'ensemble du cycle (réflexion, relecture des spécifications/prompts, exécution avec l'assistant IA, essais en conditions réelles, retouches et envois GitHub).
- **Cadence AI Studio Free Tier :** prise en compte des plafonds prudents de prompts quotidiens (`1 à 2` prompts/jour sur les couches critiques ou modèles lourds, `2 à 3` prompts/jour sur les étapes simples), conformément à `/REGLES_PROJET.md §1.2`.
- **Trajectoire suivie :** **Mode Incrémental Utilisable** (`Étapes 2 à 5`, incluant la boucle ouverte *Utilisation réelle ➔ corrections & retouches* et les Points de Stabilisation `✅ Stabilisé`).
- **Séparation transparente des aléas :** les temps de **correction de bugs probables, retouches visuelles, tests réels multi-appareils et aléas d'emballage OS** sont isolés dans une colonne dédiée *(environ `+28 %` à `+35 %` en supplément selon la complexité de chaque bloc)*.

---

## 2. Tableau détaillé des délais estimés par étape et grand bloc

| Bloc du projet | Conception, réflexion & implémentation | Supplément bugs, retouches & imprévus | Sous-total (jours effectifs) |
| :--- | :---: | :---: | :---: |
| **Étape 2 allégée** (`Ateliers 2A–2B` : Charte UI Socle Niveau 1, 4 modales par portée, DDL SQL & Contrats TypeScript dont `EntitlementContract`) | 4 à 7 j | + 1 à 2 j | **5 à 9 j** |
| **Étape 3** (`Tranches 3.1–3.3` : Socle `SQLite-Wasm + OPFS`, `DataWorker` + `ComputeWorker`, 8 prises Jour 1 + micro-prises multitables, UI-Kit, filets `.zip`/OPFS/Diagnostic/PWA) | 12 à 18 j | + 4 à 7 j | **16 à 25 j** |
| **Étape 4** (`Tranches 4.1–4.6` : Parité complète v1 — `Carnet #1`, Brique E `États`, Calendriers, 2 Annuaires + `Acteurs`, Médias, Impressions A4 dialogue unique/HTML/`.xlsx`, Migration v1, `DeltaSync`, `.ics`) | 26 à 37 j | + 8 à 14 j | **34 à 51 j** |
| **Étape 5A** (Finitions UI `E.2.2`, 10 Vues complètes dont Tableau & Arbre relationnel + « Carnet combiné » avec détection horaire, Création libre Mode Simple, Audio & Capteurs Web) | 18 à 28 j | + 5 à 9 j | **23 à 37 j** |
| **Étape 5B** (Base fondatrice des 9 autres Briques `A–D, F–J`, dont moteur Finances/Patrimoine/Simulateur 1–10 ans/Comptes Amis, Stocks FIFO, Scan caméra, Prêts & Documents A4) | 35 à 55 j | + 10 à 18 j | **45 à 73 j** |
| **Étape 5C** (Les 57 autres Templates `#2–#58` en manifestes JSON, moteur multitable `#57`/`#58`, approfondissements unitaires, ponts inter-Carnets & notices HTML) | 35 à 55 j | + 8 à 14 j | **43 à 69 j** |
| **Étape 5D** (Emballages Multi-OS 100 % hors-ligne & sans perte `E.6` : Android `.apk`/`.aab`, Apple iOS/iPadOS `.ipa`, Desktop `Tauri` Windows Pack Hors-Ligne/Portable USB, macOS `.dmg`, Linux `.AppImage` sans FUSE/`.deb`/`.rpm`/`.flatpak` + ponts natifs) | 14 à 22 j | + 6 à 12 j | **20 à 34 j** |
| **Étape 5E** (Mode Expert `E.7` : Studio avancé, formulaires conditionnels, Modules déclaratifs utilisateur `u_<id>`, moteur de formules AST sécurisé sans `eval()`) | 16 à 24 j | + 5 à 9 j | **21 à 33 j** |
| **Étape 5F** (Distribution par Étages `E.8` : licences signées `Ed25519`, essai gratuit local 30 j, mode lecture seule non-otage, UI *Mon offre & Services*, pont paiement/webhook) | 10 à 16 j | + 3 à 6 j | **13 à 22 j** |
| **TOTAL GLOBAL (application 100 % complète)** | **170 à 262 j** | **+ 50 à 91 j** | **220 à 353 jours** |

---

## 3. Repères calendaires & Jalons intermédiaires exploitables

- **Conversion en durée calendaire (total complet) :**
  - À un rythme soutenu (**7 j/7**, 1 h à 2 h/j) : environ **7,5 à 12 mois**.
  - À un rythme équilibré (**5 j/7**, hors congés et pauses) : environ **10 à 16 mois**.
- **Jalon intermédiaire n°1 — Usage quotidien complet v2 (fin d'Étape 4) :**
  - Estimé entre **55 et 85 jours effectifs** *(~2 à 3 mois)*.
  - À ce stade, l'application remplace intégralement la v1 au quotidien (`Carnet #1`, `États personnalisés`, Calendriers, Annuaire Email, Médias, Impressions A4, Migration v1, `DeltaSync` et passerelle `.ics`).
- **Jalon intermédiaire n°2 — Première version publique distribuable & monétisable (optionnelle) :**
  - Estimée entre **115 et 175 jours effectifs** *(~4 à 6 mois)* si le **Jalon E.8** (Distribution par Étages) et les **10 à 15 Carnets phares** sont priorisés en début d'Étape 5 avant les autres Carnets, le Mode Expert et les emballages secondaires. Les autres Carnets, Briques et systèmes peuvent ensuite être livrés par mises à jour progressives.

---

## 4. Coût marginal du catalogue ouvert de Briques & Facteurs de variation

- **Futures Briques supplémentaires (au-delà des 10 Briques fondatrices `A–J`) :** grâce au Micro-Noyau aveugle et au contrat `BriquePlugin` (`facets.<brique_id>`), chaque nouvelle Brique ajoutée ultérieurement au catalogue ouvert représente en moyenne **4 à 8 jours** de conception/développement + **1 à 3 jours** de tests, parité « Zéro Trace » et corrections.
- **Facteurs qui allongent la fourchette haute :**
  - Contraintes externes d'emballage et de signature (compte développeur Apple/Xcode pour `.ipa`, certificats de signature Windows/macOS, tests sur appareils réels Android SAF / Google Drive virtuel, intégration du prestataire de paiement *Merchant of Record*).
  - Profondeur des finitions visuelles et des règles métier de certains archétypes complexes (finances mixtes Voilier, comptes amis, devis/factures TPE, chantiers).
- **Facteurs qui rapprochent de la fourchette basse :**
  - Effet d'accélération mécanique en Étape 5C : une fois les Briques construites et stabilisées, les Templates JSON (`#2–#58`) s'assemblent beaucoup plus vite sans code JavaScript supplémentaire.
  - Garde-fous automatisés (`architectureGuard.test.ts`, tests unitaires ciblés et **« Fixture d'Or »**) limitant drastiquement les régressions croisées d'une tranche à l'autre.
