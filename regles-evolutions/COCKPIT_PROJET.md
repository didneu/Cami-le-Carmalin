# Cockpit d'Évolution & Grille d'Arbitrage — « Cami le Carmalin »

> **RÔLE DE CE FICHIER (COCKPIT LÉGER DU DOSSIER `/regles-evolutions/`) :**
> Point de reprise rapide présentant l'état courant du développement (`§1`), la cartographie propre des documents actifs (`§2`) et la grille d'arbitrage vivante (`§4`).
> **Plafond mécanique (`architectureGuard.test.ts`) :** tête synthétique (`§1 Bloc Exécutif < 90` l., total avant `§2 < 120` l.). L'historique chronologique complet des étapes, des `30` arbitrages passés et de tous les audits appliqués réside dans **[`HISTORIQUE_ETAPES_AUDITS.md`](./HISTORIQUE_ETAPES_AUDITS.md)**.

---

## Table des matières

- **1. Bloc Exécutif de Reprise Rapide (Niveau 1 — Lecture Économique < 90 lignes)** — *`[Transversal]` Portée : état instantané du projet, jalons clôturés, étape active et prochaine action*
- **2. Vision Synthétique, Cartographie & Glossaire du Dossier `/regles-evolutions/`** — *Portée : 6 axes directeurs de « Cami le Carmalin », rôle unique des documents actifs (`2.2`) et glossaire humain des repères/options courants (`2.3`)*
- **3. Protocole d'Intégration des Demandes Additionnelles** — *`[Transversal]` Portée : audit critique préalable (`REGLES_PROJET.md §2.1`) et intégration sans doublon après accord*
- **4. Grille d'Arbitrage Vivante** — *Portée : nouvelles questions du développeur (`4.1`) et questions ouvertes de l'IA (`4.2`)*

---

## 1. Bloc Exécutif de Reprise Rapide (Niveau 1 — Lecture Économique < 90 lignes)

- **Version applicative courante :** `v2.0.0.0` *(inchangée — jamais incrémentée sans demande explicite)*.
- **Étapes clôturées et verrouillées / stabilisées :**
  - **Phase 1 & Étape 0 (`🔒 VERROUILLÉE`, `13/12/2026`) :** gel du Référentiel d'Or `v1.8.0.8` dans `/reference_historique_v1/` (abandon monolithe HTML/`jsPDF`, module `États` v1 achevé).
  - **Étape 1 (`Phases 1A–1D` — `🔒 VERROUILLÉE`, `14/12/2026`) :** bascule Remix `v2.0.0.0`, coquille neuve TypeScript pur DOM natif + CSS natif (`0` framework, `0` Tailwind), garde-fou DAG `architectureGuard.test.ts`, dossier externe `'Cami-le-Carmalin'`.
  - **Étape 2 allégée (`✅ CLÔTURÉE & STABILISÉE`, `17/12/2026`, réouvrable) :** Charte UI Niveau 1 (`REGLES_UI_UX.md`), DDL & contrats Socle (`ARCHITECTURE_TECHNIQUE §12`), `30` arbitrages fondateurs validés (`0` question en suspens).
  - **Étape 3 complète (`Tranches 3.1–3.3` + Audit Global `N+2` — `✅ CLÔTURÉE & STABILISÉE`, `19/12/2026`) :** socle `SQLite-Wasm + OPFS`, `DataWorker` + `ComputeWorker` paresseux, Micro-Noyau `< 15 %`, `9` prises Jour 1 (dont `EntitlementGate`, Multi-Utilisateurs, multitables et 9ᵉ prise « Parler à Cami » `0` o IA), `4` thèmes WCAG AA, `4` modales de portée, `25/25` suites · `176/176` tests, recette `dist/` `4` modes OK.
  - **Étape 4 — `Point 4.0` (`Sessions 4.0.1–4.0.8` — `🔒 CLÔTURÉ`, `20/12/2026`) :** plan DAG complet `4.1a–4.8` arrêté dans [`PLAN_ETAPE_4_DAG_TRANCHES.md`](./PLAN_ETAPE_4_DAG_TRANCHES.md) (`12` tranches/sous-tranches, `13` angles morts `I.1–I.13` tranchés).
  - **Étape 4 — Sous-tranche `4.1a` (`✅ CLÔTURÉE & ASSAINIE`, `21/12/2026`) :** fondation données, migration SQLite `1 ➔ 2`, CRDT différentiel Niveau 2, moteurs purs/récurrences, `EntitlementGate`, `CommandBus`, `ReminderScheduler` (`30/30` suites · `237/237` tests).
  - **Étape 4 — Sous-tranche `4.1b` (`✅ CLÔTURÉE & ASSAINIE`, `25/12/2026`) :** Carnet `#1` utilisable localement (template `01-carnet-echeances.json`, notice HTML précachée, `5` briques `#1`, Vue Liste WBS, Modale `6` gabarits, `Affichage & Filtres` + Zoom dissocié — `39/39` suites · `305/305` tests).
  - **Étape 4 — Sous-tranche `4.1c` (`✅ CLÔTURÉE & ASSAINIE`, `26/12/2026`) :** briques transverses `deduplication` (`9ᵉ` `G.2`, fusion `1` `Undo`) & `interactive-entities` (`12ᵉ`, `6` langues, `vCard 3.0`, couture `facets.annuaire`), partage direct unifié (`<= 1 500` car., `sms:` iOS/Android, `vault_scope` Fail-Closed), solde **`AG-02`**.
  - **Étape 4 — Sous-tranche `4.1d` & `Tranche 4.1` complète (`✅ STABILISÉE`, `27/12/2026`) :** `DeltaSync` Dossier local/SAF ➔ Google Drive Résilient (`OAuth2 PKCE` + `AES-GCM-256` `IndexedDB`, `6` règles SAF, `PowerGovernor`), profils d'appareil `Solution 2`, couture paresseuse complète (`shellSyncTransportsFactory.ts`, Modales en `import()`).
  - **Série « Date principale du Carnet » (`Prompts 1`–`7` — `✅ CLÔTURÉE & ASSAINIE`, `29/12/2026`) :** `primaryDateField` Carnet (`start`/`due`/`end`/`custom:*`), ordre `2.B1`, tons `1.A` framboise (`--cami-overdue-*` 4 thèmes WCAG AA), priorité `3.C1`, tri défaut `primary_date`, récurrences pilotées par le Carnet (`0` sélecteur par élément), scissions `<= 22 Ko` — **`57/57` suites · `442/442` tests**, `dist/assets/index-*.js` = **`484,17 Ko < 500 Ko`**, `test:guard` `15/15`, Chromium `1280×800` + `390×844` **`0` erreur**.
  - **Correctifs Multi-postes (Lecture seule) & Connexions Locales / Android SAF (`✅ CLÔTURÉS & DOCUMENTÉS`, `30/12/2026`) :** réconciliation d'identité multi-postes par e-mail normalisé & compte Google Drive (`UserContext`, hydratation shell, sauvegarde Modale 1) avec isolation stricte multi-utilisateurs / Carnets `shared` lecture seule ; appel synchrone `showDirectoryPicker` dans le tick du clic, conservation de `android_saf`, retour pédagogique inline `.cami-sync-feedback` sans toast superposé en Modale 1 et mise à jour des règles/docs — **`58/58` suites · `446/446` tests**, `dist/assets/index-*.js` = **`490,12 Ko < 500 Ko`**, `test:guard` `15/15`, Chromium **`0` erreur**.
  - **Gouvernance (`25–26/12/2026`) :** allègement en `2` profils de lecture à **économie de contexte prioritaire** (`/regles-evolutions/MEMO_EXECUTION_COURTE.md`), `3` micro-détecteurs mécaniques, prompts courts en nombre minimal équilibré, retour aux `3` courts prompts d'audit uniques (`GABARITS_AUDITS.md`), écriture bornée `<= 25 Ko` en Phase 8, registre [`HISTORIQUE_ETAPES_AUDITS.md`](./HISTORIQUE_ETAPES_AUDITS.md) et centralisation complète dans `/regles-evolutions/`.
- **Prochaine action opérationnelle :** régénérer à neuf avec **`Neon`** les prompts `Phase 8` de la tranche **`4.2`** (Multi-instanciation uniforme `Option M1-Multi-instance`, Brique E `États personnalisés` & Modèle canonique « Zéro Trace »).

---

## 2. Vision Synthétique & Cartographie du Dossier `/regles-evolutions/`

### 2.1. Les 6 axes directeurs de « Cami le Carmalin »
1. **Métier & Temps :** `58+` archétypes de Carnets à parité (`29` Particuliers + `29` TPE/Artisans, incluant bases relationnelles multitables `#57`/`#58`), catalogue ouvert de Briques, `8` statuts système verrouillés, `4` régimes temporels et `10` vues (`SPECIFICATIONS_FONCTIONNELLES`).
2. **Ergonomie & Design :** écrans aérés, divulgation progressive, `4` thèmes WCAG AA (dont *Léger*), zéro bouton grisé, poignées invisibles, modales standardisées (`×`), agrandissement dissocié (`REGLES_UI_UX.md`).
3. **Architecture logicielle :** Micro-Noyau Strict (`< 15 %`) + `6` compartiments DAG étanches (`src/contracts/` `0` o, `DataWorker`, `ComputeWorker` paresseux, Vues/Briques `import()` zéro import croisé, Templates JSON purs), `9` prises extensibles Jour 1 (`REGLES_CONCEPTION_DEV.md`, `ARCHITECTURE_TECHNIQUE`).
4. **Stockage Local-First :** Magasin Canonique `5` structures fixes dans `SQLite-Wasm + OPFS` (`opfs-sahpool`, zéro `COOP/COEP`), `UUIDv7` immuables, `HLC`, *Unknown-Field Pass-Through*, `PRAGMA quick_check` (`ARCHITECTURE_TECHNIQUE §2 & §12`).
5. **Synchronisation unifiée :** moteur différentiel `DeltaSync` (`sync_journal`) bi-transport (Dossier local / Android SAF / Google Drive sans serveur, ou `PHP/MySQL` optionnel) et profils d'appareil `Solution 2` (`ARCHITECTURE_TECHNIQUE §3`).
6. **Distribution Multi-OS & Étages :** un unique `dist/` hors-ligne pour PWA, Android/iOS (`Capacitor`) et Windows/macOS/Linux (`Tauri`), `4` étages + essai `30` j + licences `Ed25519` hors-ligne, *Zéro prise d'otage* (`SPECIFICATIONS_FONCTIONNELLES §9`, `ARCHITECTURE_TECHNIQUE §4 & §11`).

### 2.2. Carte des documents actifs de `/regles-evolutions/` (source unique sans doublon)
- **Règles, Audit & Pilotage opérationnel :** [`REGLES_PROJET.md`](./REGLES_PROJET.md) · [`METHODOLOGIE_EVOLUTION.md`](./METHODOLOGIE_EVOLUTION.md) · [`MEMO_EXECUTION_COURTE.md`](./MEMO_EXECUTION_COURTE.md) · [`INSTRUCTIONS_SYSTEME_AI_STUDIO.md`](./INSTRUCTIONS_SYSTEME_AI_STUDIO.md) · [`REGLES_CONCEPTION_DEV.md`](./REGLES_CONCEPTION_DEV.md) · [`REGLES_UI_UX.md`](./REGLES_UI_UX.md) · [`GABARITS_AUDITS.md`](./GABARITS_AUDITS.md) · [`ETAT_REPRISE.md`](./ETAT_REPRISE.md) · [`PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md) · [`PLANNING_PROMPTS_FREETIER.md`](./PLANNING_PROMPTS_FREETIER.md).
- **Spécifications & Planification active :** [`SPECIFICATIONS_FONCTIONNELLES.md`](./SPECIFICATIONS_FONCTIONNELLES.md) · [`ARCHITECTURE_TECHNIQUE.md`](./ARCHITECTURE_TECHNIQUE.md) · [`FEUILLE_DE_ROUTE_JALONS.md`](./FEUILLE_DE_ROUTE_JALONS.md) · [`PLAN_ETAPE_4_DAG_TRANCHES.md`](./PLAN_ETAPE_4_DAG_TRANCHES.md) · [`INVENTAIRE_PARAMETRAGE.md`](./INVENTAIRE_PARAMETRAGE.md).
- **Mémoire d'Audit Global (non chargée au quotidien) :** [`HISTORIQUE_ETAPES_AUDITS.md`](./HISTORIQUE_ETAPES_AUDITS.md) *(chronologie intégrale des étapes, des `30` arbitrages passés, de tous les audits appliqués et registre des points reportés `AG-01`+)*.

### 2.3. Glossaire rapide des repères et options courants (lecture humaine)
*Certains codes courts hérités des arbitrages reviennent dans plusieurs documents. Ce repère évite toute confusion, notamment sur les anciens codes homonymes :*
- **Anciens homonymes `Option M1` (désormais qualifiés explicitement) :**
  - **`Option M1-En-tête`** (`REGLES_UI_UX.md §3.1`) : barre d'en-tête sobre limitée aux `4` éléments permanents (`Menu ☰`, `Cartouche Carnet`, `Auth / Synchro`, `Pastille sécurité`).
  - **`Option M1-Multi-instance`** (`REGLES_CONCEPTION_DEV.md §4.2`) : format uniforme `<briqueId>:<uuidv7>` dès la 1ʳᵉ instance pour les briques répétables (`etats_personnalises`, `categories`, etc.).
  - **`Option M1-Modèle IA`** (`METHODOLOGIE_EVOLUTION.md §1.6`) : politique d'attribution du niveau de modèle IA adapté à la complexité de chaque lot (du plus rapide au raisonnement maximal).
- **Anciens homonymes `Option A` (désormais qualifiés explicitement) :**
  - **`Option A-Catalogue`** (`REGLES_UI_UX.md §1.3`) : organisation du catalogue de modèles par thèmes simples plutôt qu'en liste plate.
  - **`Option A-Zoom`** (`REGLES_UI_UX.md §2.5`) : agrandissement dissocié entre les données métier (`--cami-scale-data`) et l'interface (`--cami-scale-ui`).
  - **`Option A-Mémoire`** (`REGLES_CONCEPTION_DEV.md §5`) : déchargement mémoire immédiat (`unmount()` `0 ms` sur les vues/briques et veille rapide du `ComputeWorker`).
  - **`Option A-Acteurs`** (`ARCHITECTURE_TECHNIQUE.md §9`) : liste maîtresse partagée des rôles d'acteurs (Modale 4) avec activation sélective par Carnet (Modale 3).
- **Autres repères usuels cités dans les règles :**
  - **`Option B` (Purge « Zéro Trace »)** : suppression définitive et sans résidu des données d'une brique optionnelle désélectionnée sur un Carnet, après double confirmation.
  - **`Option 10A` (Cadence de rédaction)** : rédaction des prompts d'exécution une seule tranche ou sous-tranche à la fois, à partir du code réellement stabilisé.
  - **`4B` (Blocage pédagogique)** : comportement d'interface qui explique pourquoi une action est impossible au lieu de griser silencieusement un bouton.
  - **`5A` / `5C` / `8A` / `P1` / `H1`** : cartouche d'en-tête (`5A`), pile du bouton Retour Android/navigateur (`5C`), cadrage plein écran sans débordement horizontal (`8A`), pincement tactile sur les données métier uniquement (`P1`), pastille cliquable d'état de sécurité en en-tête (`H1`).
  - **`Solution 2` (Profils d'appareil)** : séparation entre l'identifiant technique unique d'installation (`sync_device_id`, toujours neuf) et le profil de confort réutilisable en un clic (`device_profile_id`).
  - **`V1` / `U1` (Verrouillage au démarrage)** : protection complète de l'application au lancement (`V1(a)` accès simple ou `V1(b)` coffre chiffré global, complétée par le séquestre Administrateur `U1`).

---

## 3. Protocole d'Intégration des Demandes Additionnelles

Conformément à [`/regles-evolutions/REGLES_PROJET.md §2.1`](./REGLES_PROJET.md), toute nouvelle demande du développeur fait l'objet d'un **audit critique préalable** :
1. Détection des redondances, incohérences et cas limites (hors-ligne, mobile, sécurité).
2. Proposition de `1` à `3` options argumentées et suspension de toute écriture jusqu'à accord explicite.
3. Intégration synthétique directement dans le document canonique compétent (et journalisation dans [`HISTORIQUE_ETAPES_AUDITS.md`](./HISTORIQUE_ETAPES_AUDITS.md) lors de la clôture de tranche).

---

## 4. Grille d'Arbitrage Vivante

### 4.1. Questions du développeur
*Les `30` arbitrages fondateurs historiques (entrées `4.1.1` à `4.1.29`, décisions `n°1` à `n°30`, `12/12/2026`–`18/12/2026`) et les `8` sessions du `Point 4.0` (`20/12/2026`) sont intégralement archivés et synthétisés dans [`HISTORIQUE_ETAPES_AUDITS.md §3 & §5.1`](./HISTORIQUE_ETAPES_AUDITS.md) et appliqués dans les règles/annexes. Toute nouvelle question du développeur est consignée ici à partir de `4.1.30`.*
- **`4.1.30` (`27/12/2026` — Dictée vocale rapide `Nouveau` dès l'Étape 4, `✅ Validé : Option 1 + Choix A`) :** intégration anticipée avant `4.2` sous forme de sous-tranche **`4.1e`** (`SpeechRecognition` `import()` paresseux au clic, création directe `statusCode: 'nouveau'`, bouton micro `26B` affiché uniquement si supporté par le navigateur courant et hors Lecture seule/Corbeille, repli saisie rapide uniquement en cas d'erreur/refus/hors-ligne/silence — [`REGLES_UI_UX.md §7`](./REGLES_UI_UX.md) & [`PLAN_ETAPE_4_DAG_TRANCHES.md §2.5`](./PLAN_ETAPE_4_DAG_TRANCHES.md)). Les prompts `4.2` devront être régénérés à partir de zéro avec `Neon` après `4.1e`.
- **`4.1.31` (`28/12/2026` — Connexion Google Drive `v2` 100 % sans Firebase ni champ technique UI, `✅ Validé : Option 2`) :** **`Temps 1 ✅`** appliqué sur `4.1d` (popup navigateur OAuth2 `googleDriveBrowserOAuth.ts` compatible iframe + renouvellement silencieux, lecture optionnelle `./cami-config.json` Network-First pour auto-hébergement sur URL privée prioritaire sur `VITE_GOOGLE_DRIVE_CLIENT_ID`, zéro champ technique dans l'interface, remplacement du toast en boucle par une notification pédagogique `4B`). **`Temps 2 ⏳` impératif en `Phase 7` (`AG-04`) :** créer l'unique `Client ID` public officiel de l'application dans Google Cloud Console (`VITE_GOOGLE_DRIVE_CLIENT_ID` intégré au build officiel PWA / Portable `Tauri` / Mobile `Capacitor`) + passer l'écran de consentement OAuth de *Test* (`7` j) ➔ **Production** + recette sur vrai compte Google Drive.

---

### 4.2. Questions de l'IA

*Aucune question ouverte en suspens (`0` point bloquant avant l'ouverture de la tranche `4.2`).*
