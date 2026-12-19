# Estimation des Délais Approximatifs Prévus — « Cami le Carmalin » (`v2.0.0.0+`)

> **Objet :** Estimation indicative de la durée de conception, réflexion, développement, implémentation, audits finaux (`Prompt N+1`) et stabilisation de l'ensemble de l'application **Cami le Carmalin** (58 Carnets dont bases relationnelles multitables `#57`/`#58`, catalogue ouvert de Briques à partir de la base `A–J`, emballages Multi-OS, Mode Expert `E.7` et Distribution par Étages `E.8`), recalibrée sur la **vélocité réelle constatée lors de la Tranche `3.1`**.
> **Date d'estimation :** `14/12/2026` · **Recalibrage Option B :** `17/12/2026` *(après clôture de l'Étape 2 et réalisation complète en `1` journée de la Tranche `3.1` + Audit `Neon` + Micro-lot `3.1.9` vs `8` jours initialement prévus)*.
> **Rappel méthodologique :** Document de pilotage indicatif (non normatif). Les fourchettes pourront être affinées à la fin de l'Étape 3 *(après retour d'expérience sur les tranches UI `3.2` et d'assemblage `3.3`)* puis de l'Étape 4.

---

## Table des matières

- **1. Hypothèses de calibrage recalibrées (`17/12/2026`)** — *Portée : retour d'expérience Tranche `3.1`, nouvelle cadence prudente Free Tier, règle « 1 prompt = 1 nouveau chat vierge » et intégration des audits finaux `Prompt N+1`*
- **2. Tableau détaillé des délais estimés (Acquis & Reste à faire par étape/bloc)** — *Portée : fourchettes recalibrées en jours effectifs distinguant construction et supplément audits/bugs/retouches/aléas OS*
- **3. Repères calendaires & Jalons intermédiaires exploitables** — *Portée : conversion en mois (`7 j/7` vs `5 j/7`), date d'usage quotidien (fin Étape 4) et V1 commercialisable anticipée*
- **4. Coût marginal du catalogue ouvert de Briques & Facteurs de variation** — *Portée : délai moyen par future Brique supplémentaire et principaux leviers d'accélération ou de dérive*

---

## 1. Hypothèses de calibrage recalibrées (`17/12/2026`)

- **Retour d'expérience réel (`Tranche 3.1`, `17/12/2026`) :** l'ensemble `Clôture Étape 2 + Préparation/Génération 13 prompts + Exécution des 13 prompts + Audit complet Neon + Arbitrage & Micro-lot d'assainissement 3.1.9` a été mené à bien en **`1` seule journée** (en Mode `Max` / `Neon`, zéro coupure quota), là où l'ancien calibrage (`1–2` / `2–3` prompts/jour) prévoyait **`8` jours** hors audit/assainissement.
- **Nouvelle cadence prudente retenue (`/REGLES_PROJET.md §1.2`, marge de sécurité ~50 % sous le pic observé) :**
  - **Journée critique / `Neon` ou UI avec recette visuelle :** **`4 à 6` prompts/jour** *(micro-prompts conservés courts : `1` compartiment DAG, `1–3` fichiers, `<= 400` l.)* ;
  - **Journée standard bien cadrée (`Flash` / `Hydrogen` / `Helium` : CSS, vues, briques cadrées, tests, manifestes JSON) :** **`6 à 8` prompts/jour** ;
  - **Hygiène anti-compaction par défaut :** **« 1 prompt = 1 nouveau chat vierge »** après Push GitHub *(seule tolérance facultative : `2` micro-prompts `[Flash]` frères ultra-légers sur les mêmes fichiers ou retouche immédiate dans le chat en cours ; chat vierge 100 % obligatoire pour tout prompt `[Neon]`, changement de compartiment DAG et `Prompt N+1` d'audit final)* ;
  - **Clôture systématique par série :** chaque tranche/série intègre désormais un **`Prompt N+1` (Audit complet 5 étapes `[Neon]`)** suivi, après arbitrage, de son **micro-lot d'assainissement**.
- **Prudence différenciée selon la nature des blocs :** les blocs purement logiciels ou déclaratifs (`3.x`, `5B`, `5C`, `5E`) bénéficient pleinement du nouveau rythme (`× 2,5` à `× 3`), tandis que les blocs impliquant une forte **recette humaine multi-appareils ou des aléas externes incompressibles** (`Étape 4` Drive/SAF/impressions, `Étape 5D` emballages Android/Apple/Tauri, `Étape 5F` paiement) conservent une compression plus prudente (`× 1,8` à `× 2,2`) et un supplément dédié d'environ **`+35 %` à `+45 %`**.

---

## 2. Tableau détaillé des délais estimés (Acquis & Reste à faire par étape/bloc)

| Bloc du projet | Conception, réflexion & implémentation | Supplément audits `N+1`, bugs, retouches & aléas OS | Sous-total (jours effectifs) |
| :--- | :---: | :---: | :---: |
| **Étape 2 allégée** (`Ateliers 2A–2B` : Charte UI, 4 modales, DDL & Contrats) | *Acquis (`✅ Clôturée 17/12/2026`)* | *Acquis* | **`✅ FAIT`** |
| **Étape 3 · Tranche `3.1` + `3.1.9`** (Alignements, Contrats `0` o, Socle `SQLite-Wasm + OPFS`, `.zip`, Diagnostic, SW v2 + Audit & Assainissement) | *Acquis (`✅ Clôturée 17/12/2026`)* | *Acquis* | **`✅ FAIT (1 j réel)`** |
| **Étape 3 restante (`Tranches 3.2–3.3`)** (Habillage CSS natif, 4 thèmes, UI-Kit, Modales, `i18n fr`, Micro-Noyau `< 15 %`, Accueil & build `.wasm`) | 4 à 6 j | + 2 à 3 j | **6 à 9 j** |
| **Étape 4 (`Tranches 4.1–4.6`)** (Parité complète v1 : `Carnet #1`, Brique E `États`, Calendriers, 2 Annuaires + `Acteurs`, Médias, Impressions A4/HTML/`.xlsx`, Migration v1, `DeltaSync`, `.ics`) | 11 à 17 j | + 4 à 7 j | **15 à 24 j** |
| **Étape 5A** (Finitions UI `E.2.2`, 10 Vues complètes dont Tableau & Arbre relationnel + « Carnet combiné » avec détection horaire, Création libre Mode Simple, Audio & Capteurs Web) | 7 à 12 j | + 3 à 5 j | **10 à 17 j** |
| **Étape 5B** (Base fondatrice des 9 autres Briques `A–D, F–J`, dont moteur Finances/Patrimoine/Simulateur 1–10 ans/Comptes Amis, Stocks FIFO, Scan caméra, Prêts & Documents A4) | 14 à 22 j | + 5 à 8 j | **19 à 30 j** |
| **Étape 5C** (Les 57 autres Templates `#2–#58` en manifestes JSON, moteur multitable `#57`/`#58`, approfondissements unitaires, ponts inter-Carnets & notices HTML) | 12 à 20 j | + 4 à 7 j | **16 à 27 j** |
| **Étape 5D** (Emballages Multi-OS 100 % hors-ligne & sans perte `E.6` : Android `.apk`/`.aab`, Apple iOS/iPadOS `.ipa`, Desktop `Tauri` Windows Pack Hors-Ligne/Portable USB, macOS `.dmg`, Linux `.AppImage` sans FUSE/`.deb`/`.rpm`/`.flatpak` + ponts natifs) | 8 à 13 j | + 4 à 8 j | **12 à 21 j** |
| **Étape 5E** (Mode Expert `E.7` : Studio avancé, formulaires conditionnels, Modules déclaratifs utilisateur `u_<id>`, moteur de formules AST sécurisé sans `eval()`) | 6 à 10 j | + 3 à 5 j | **9 à 15 j** |
| **Étape 5F** (Distribution par Étages `E.8` : licences signées `Ed25519`, essai gratuit local 30 j, mode lecture seule non-otage, UI *Mon offre & Services*, pont paiement/webhook) | 5 à 8 j | + 2 à 4 j | **7 à 12 j** |
| **TOTAL RESTANT (`Tranche 3.2` ➔ application 100 % complète)** | **67 à 108 j** | **+ 27 à 47 j** | **94 à 155 jours** |

*(Pour mémoire : l'estimation initiale avant retour d'expérience `3.1` était de `220 à 353` jours effectifs sur l'ensemble `Étape 2 ➔ 5F`.)*

---

## 3. Repères calendaires & Jalons intermédiaires exploitables *(à partir de la Tranche `3.2`)*

- **Conversion en durée calendaire (reste complet `3.2 ➔ 5F`) :**
  - À un rythme soutenu (**`7 j/7`**) : environ **`3` à `5` mois** *(contre `7,5` à `12` mois initialement)*.
  - À un rythme équilibré (**`5 j/7`**, hors congés et pauses) : environ **`4,5` à `7` mois** *(contre `10` à `16` mois initialement)*.
- **Jalon intermédiaire n°1 — Usage quotidien complet v2 (fin d'Étape 4) :**
  - Estimé entre **`21` et `33` jours effectifs** *(~`3` à `5` semaines à `7 j/7`, ou `1` à `1,5` mois à `5 j/7` — contre `55` à `85` j initialement)*.
  - À ce stade, l'application remplace intégralement la v1 au quotidien (`Carnet #1`, `États personnalisés`, Calendriers, Annuaires, Médias, Impressions A4, Migration v1, `DeltaSync` et passerelle `.ics`).
- **Jalon intermédiaire n°2 — Première version publique distribuable & monétisable (optionnelle) :**
  - Estimée entre **`46` et `73` jours effectifs** *(~`1,5` à `2,5` mois à `7 j/7`, ou `2` à `3,5` mois à `5 j/7` — contre `115` à `175` j initialement)* si le **Jalon `E.8`** (Distribution par Étages) et les **10 à 15 Carnets phares** sont priorisés en début d'Étape 5 avant les autres Carnets, le Mode Expert et les emballages secondaires. Les autres Carnets, Briques et systèmes peuvent ensuite être livrés par mises à jour progressives.

---

## 4. Coût marginal du catalogue ouvert de Briques & Facteurs de variation

- **Futures Briques supplémentaires (au-delà des `10` Briques fondatrices `A–J`) :** grâce au Micro-Noyau aveugle, au contrat `BriquePlugin` (`facets.<brique_id>`) et à la cadence recalibrée, chaque nouvelle Brique ajoutée ultérieurement représente en moyenne **`2 à 4` jours** de conception/développement + **`1` jour** d'audit `Prompt N+1`, parité « Zéro Trace » et assainissement *(soit **`3 à 5` jours** au lieu de `5 à 11` jours)*.
- **Facteurs qui allongent la fourchette haute :**
  - Contraintes externes d'emballage et de signature (compte développeur Apple/Xcode pour `.ipa`, certificats de signature Windows/macOS, tests sur appareils réels Android SAF / Google Drive virtuel, intégration du prestataire de paiement *Merchant of Record*).
  - Profondeur des finitions visuelles et des règles métier de certains archétypes complexes (finances mixtes Voilier, comptes amis, devis/factures TPE, chantiers), ainsi que d'éventuelles variations ponctuelles de quota Free Tier.
- **Facteurs qui rapprochent de la fourchette basse :**
  - Effet d'accélération mécanique en Étape 5C : une fois les Briques construites et stabilisées, les Templates JSON (`#2–#58`) s'assemblent très vite à `6–8` prompts/jour sans code JavaScript supplémentaire.
  - Discipline **« 1 prompt = 1 nouveau chat vierge »** + **Audit final `Prompt N+1` systématique** + garde-fous automatisés (`architectureGuard.test.ts`, tests unitaires ciblés et **« Fixture d'Or »**), qui préviennent les compactions et les régressions croisées d'une tranche à l'autre.
