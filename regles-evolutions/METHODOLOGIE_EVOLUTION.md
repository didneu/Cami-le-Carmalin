# Règles Officielles Générales du Mode d'Évolution (Méthodologie Universelle en 10 Phases)

> **RÔLE DE CE FICHIER (APPELÉ DEPUIS `/regles-evolutions/REGLES_PROJET.md §5`) :**
> Source unique des règles méthodologiques généralistes d'évolution (applicables à toute application) et des **profils de lecture anti-oubli (`§1.1`)**.
> **Plafond strict :** `< 300` lignes et `<= 28 Ko` (`REGLES_PROJET.md §2.2`).

---

## 1. Gouvernance, Profils de Lecture & Hygiène Documentaire

### 1.1. Protocole de lecture ciblée en 2 profils (Économie de contexte & Anti-oubli)
Afin d'éviter la saturation de contexte sans jamais omettre une règle ni une décision lors d'un démarrage, chat vierge, compaction ou interruption :
- **Profil 1 — Exécution directe d'un prompt validé (`Phase 9`, prompt 100 % clé en main) :**
  1. Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md` (`~24 Ko` au total) ;
  2. Les prompts étant livrés **100 % clé en main dès leur génération (`§2.8`)**, ouvrir uniquement les fichiers applicatifs/tests ciblés par le prompt *(ne consulter une section de règle/annexe qu'en cas de mention explicite exceptionnelle ou de doute réel, par `grep` + fenêtre `StartLine`/`EndLine`)*.
- **Profil 2 — Conception, Génération de prompts (`Phases 2–8`), Audit (`N+1`/`N+2`/Global), Arbitrage ou Règles :**
  1. Lire `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et le présent fichier (`/regles-evolutions/METHODOLOGIE_EVOLUTION.md`) ;
  2. Lire la **tête de pilotage du Fichier Maître** (`Table des matières` + `§1 Bloc Exécutif < 90 l.` de `/regles-evolutions/COCKPIT_PROJET.md`) ;
  3. **Sélection dynamique par les Tables des matières (`Niveau 2`) :** une table des matières sert de carte d'aiguillage et **ne remplace jamais la lecture du contenu ciblé**. Consulter les Tables des matières de [`REGLES_CONCEPTION_DEV.md`](./REGLES_CONCEPTION_DEV.md), [`REGLES_UI_UX.md`](./REGLES_UI_UX.md), [`PLAN_ETAPE_4_DAG_TRANCHES.md`](./PLAN_ETAPE_4_DAG_TRANCHES.md) et des annexes de `/regles-evolutions/`, puis localiser en temps réel (`grep` sur `#`) et **lire intégralement (`StartLine`/`EndLine`)** les seules sections `[Transversal]` applicables et celles dont la `Portée` recoupe le besoin en cours *(ne charger `HISTORIQUE_ETAPES_AUDITS.md` intégralement que lors d'un `Prompt N+2` de fin d'Étape ou d'un `Audit Global de l'Application`)*.
- **Audit critique préalable universel :** appliquer systématiquement [`/regles-evolutions/REGLES_PROJET.md §2.1`](./REGLES_PROJET.md).

### 1.2. Porte de Validation & Verrouillage obligatoire à chaque Phase
- **Intangibilité :** régie par [`/regles-evolutions/REGLES_PROJET.md §2.0`](./REGLES_PROJET.md).
- **Aucune transition de phase** sans validation explicite de l'utilisateur et verrouillage formel (`🔒 VERROUILLÉE`) de la phase achevée (aucune anticipation de code ni de `/regles-evolutions/PROMPTS_ACTIFS.md` avant accord).
- **Mode incrémental par Tranche ou Morceau utilisable (sur accord) :** les Phases 3–4 et `REGLES_UI_UX.md` peuvent être stabilisées incrémentalement (**`✅ Stabilisé — réouvrable à tout moment`**) après mini-clôture (tests, doc, Push GitHub) jusqu'au verrouillage final global.
- **Porte après accord sur une proposition :** tout accord enclenche uniquement la mise à jour documentaire (`§3.2–§3.3`), suivie de la question explicite : *« Souhaitez-vous en rester à la documentation / aux prompts, ou lancer l'implémentation du code ? »* (`REGLES_PROJET.md §5`).
- Tout retour sur une phase verrouillée exige une autorisation explicite de déverrouillage ciblé.

### 1.3. Source unique de vérité, « Test des 3 OUI », Tables des matières & Juste Verbalisation
- **Répartition canonique sans duplication :** régie par [`/regles-evolutions/REGLES_PROJET.md §2.0`](./REGLES_PROJET.md).
- **Critère d'aiguillage vers `REGLES_CONCEPTION_DEV.md` (« Test des 3 OUI ») :** une règle n'y entre **que si** elle répond **OUI** aux 3 critères :
  1. **Normative (« Doit / Ne doit jamais »)** : invariant, contrat ou interdiction vérifiable *(pas une description fonctionnelle, un exemple ni une tâche de planning)* ;
  2. **Transversale** : applicable à toute l'application ou à une famille récurrente de composants ;
  3. **Spécifique à l'application & hors pure UI** : liée aux choix techniques/métier propres à l'application.
  - *Sinon :* méthode universelle ➔ `METHODOLOGIE_EVOLUTION.md` ; visuel/ergonomie ➔ `REGLES_UI_UX.md` ; détail fonctionnel/exemples ➔ `SPECIFICATIONS_FONCTIONNELLES` ; schémas/DDL/contrats détaillés ➔ `ARCHITECTURE_TECHNIQUE` (ou `INVENTAIRE_PARAMETRAGE`) ; ordonnancement/jalons ➔ `FEUILLE_DE_ROUTE_JALONS` / `PLAN_ETAPE_4_DAG_TRANCHES` ; historique clôturé & audits ➔ `HISTORIQUE_ETAPES_AUDITS.md` ; suivi instantané ➔ `COCKPIT_PROJET §1`. Sur un cas mixte, inscrire la seule injonction normative concise dans `REGLES_CONCEPTION_DEV.md` + lien direct vers l'annexe (après accord).
- **Unicité du dossier d'étude :** exclusivement dans `/regles-evolutions/`, sans doublon à la racine ni copie miroir dans les artefacts système.
- **Table des matières enrichie obligatoire (documents longs de référence uniquement) :** les documents longs/non plafonnés de `/regles-evolutions/` (`REGLES_CONCEPTION_DEV.md`, `REGLES_UI_UX.md`, `GABARITS_AUDITS.md`, `HISTORIQUE_ETAPES_AUDITS.md`, `COCKPIT_PROJET.md`, `SPECIFICATIONS_FONCTIONNELLES.md`, `ARCHITECTURE_TECHNIQUE.md`, `FEUILLE_DE_ROUTE_JALONS.md`, `INVENTAIRE_PARAMETRAGE.md`, `PLAN_*`, rapports `Audit_*`) débutent par une `## Table des matières` sans numéro de ligne figé (titre exact, repère `Portée : ...` et marqueur `[Transversal]` sur les sections transverses). En sont exemptés les `4` fichiers courts de gouvernance lus intégralement (`REGLES_PROJET.md`, `METHODOLOGIE_EVOLUTION.md`, `MEMO_EXECUTION_COURTE.md`, `INSTRUCTIONS_SYSTEME_AI_STUDIO.md`) et les fichiers opérationnels (`ETAT_REPRISE.md`, `*PROMPTS_ACTIFS.md`, `Audit_Global_Prompts.md`, `*PLANNING_PROMPTS_FREETIER.md`).
- **Lisibilité humaine prioritaire, Juste Verbalisation & Zéro référence nue :** tous les fichiers de règles et de documentation doivent rester **faciles et agréables à lire pour un être humain** : ne jamais sacrifier la clarté en compactant excessivement le texte, ne jamais rédiger de phrases télégraphiques pensées uniquement pour l'IA, et ne jamais citer une référence numérotée ou un code court seuls (`§3.10`, `E.4`, `4B`, `Option M1`) sans nommer le sujet en français simple juste avant la référence entre parenthèses. Éviter en parallèle la prose de remplissage et les redites : `1` à `3` phrases naturelles complètes par point (quoi, pourquoi, cas limite).

### 1.4. Hiérarchie terminologique invariante (`Phases ➔ Jalons ➔ Lots ➔ Étapes`)
- **Phase (`Phase 1`–`10`)** : temps méthodologique du Pipeline (`§2`) · **Jalon** : grande unité de la Feuille de route (`Phase 5`) · **Lot** : paquet autonome du jalon (`Phase 6`) · **Étape (`Étape 1/N`)** : subdivision d'un lot trop volumineux (`Phase 8`).

### 1.5. Principes généralistes de sobriété (« Rester léger, simple et efficace »)
- **Ergonomie :** écrans aérés, divulgation progressive, **zéro bouton/menu grisé « pour développement ultérieur »**, uniquement des actions 100 % fiables et supportées sur l'appareil courant.
- **Accessibilité universelle :** compréhensible sans compétence informatique avancée, zéro jargon inutile.
- **Performance petits appareils :** zéro code mort/dépendance superflue, modules courts sans cycle, virtualisation des grandes listes, économie CPU/RAM/Batterie.
- **Fiabilité des données :** zéro `localStorage` métier, formats ouverts, rétrocompatibilité descendante, séparation données/code.

### 1.6. Pilotage des modes IA, Économie Free Tier & GitHub
- **Correspondance Free Tier en 2 temps (avec paliers génériques durables si les noms commerciaux évoluent) :**
  - *Paliers de capacité :* **Ultra-léger** (`Flash Lite`, questions courtes sans code) · **Rapide** (`Flash`) · **Intermédiaire** (`Hydrogen`) · **Avancé** (`Helium`) · **Raisonnement max** (`Neon`).
  1. *Génération de prompts (`Phase 8`) & Conception (`Phases 2–6` — mode `Plan` ou `Max`) :* palier **Raisonnement max** (`Neon`) en priorité *(ou palier **Avancé** `Helium` sur une conception déjà structurée si le quota `Neon` est entamé ; **Intermédiaire** `Hydrogen` sur un sujet moyen ; **Rapide** `Flash` sur un micro-prompt d'1 seul fichier ; éviter `Flash Lite`)*. **Règle d'annonce du modèle (`Option M1-Modèle IA`) :** annoncer le modèle recommandé avant de rédiger et suspendre **uniquement** si le modèle actif est inférieur.
  2. *Exécution vers le code (`Phases 9–10`) :* **Rapide** (`Flash`, mode `Défaut`, lots mécaniques isolés : petits composants UI, CSS/tokens, templates JSON, petits modules purs) ➔ **Intermédiaire** (`Hydrogen`, logique intermédiaire, cycle DOM/historique, câblage léger) ➔ **Avancé** (`Helium`, complexité moyenne à soutenue avec spécifications claires : briques/vues complètes, câblage cadré, calculs métier détaillés) ➔ **Raisonnement max** (`Neon`, mode `Max`, cœur critique stockage/synchro/cryptographie/finances exactes, architecture ouverte, **100 % des audits `N+1`/`N+2`/Global, corrections d'assainissement et capitalisation vers les règles**, ou escalade après un premier échec).
  3. *Escalade dynamique & arbitrage du chat :* `[voir /regles-evolutions/REGLES_PROJET.md §2.2]`.
- **Économie de jetons & GitHub :** protocole Q/R `[voir /regles-evolutions/REGLES_PROJET.md §2.3]`, lectures ciblées (`grep` + fenêtre), tests ciblés sur étapes intermédiaires, et **commit/push GitHub après chaque Étape/Lot validé** (plafonds `< 500` fichiers, `< 10 Mo`, rappel Push + commit prêt à copier `[voir /regles-evolutions/REGLES_PROJET.md §3, point 7 & §4]`).

---

## 2. Le Pipeline Officiel d'Ingénierie Logicielle Pilotée par l'IA (10 Phases)

- **2.1. Phase 1 — Socle sain :** audit, correction bogues, purge code mort/options grisées, allègement et tests de non-régression ➔ 🔒 *Verrouillage Phase 1*.
- **2.2. Phase 2 — Cadrage :** vision globale, objectifs, sobriété et périmètre ➔ 🔒 *Verrouillage Phase 2*.
- **2.3. Phase 3 — Spécifications fonctionnelles (« Quoi ») :** règles métier exhaustives, formules avec **exemples chiffrés d'entrée/sortie**, cas limites, ergonomie, impressions/exports ➔ 🔒 *Verrouillage Phase 3*.
- **2.4. Phase 4 — Spécifications techniques (« Comment ») :** architecture conforme à [`REGLES_CONCEPTION_DEV.md`](./REGLES_CONCEPTION_DEV.md) (contrats, schéma, sync, sous-modules, garde-fous, budget RAM/batterie, distribution) ➔ 🔒 *Verrouillage Phase 4*.
- **2.5. Phase 5 — Feuille de route :** grands jalons ordonnés par priorité (sans dates sauf demande) ➔ 🔒 *Verrouillage Phase 5*.
- **2.6. Phase 6 — Découpage en lots :** lots autonomes ordonnés sans cycle (`Domaine/Contrats ➔ Stockage ➔ Interface ➔ Exports & Tests`) ➔ 🔒 *Verrouillage Phase 6*.
- **2.7. Phase 7 — Préparation des ressources :** vérifier/documenter toute ressource externe (API, clés, hébergement, outils, appareils) ou acter `100 % interne` ➔ 🔒 *Verrouillage Phase 7*.

### 2.8. Phase 8 — Préparation du contexte & Rédaction des Prompts (`100 % Clé en main`)
- Appliquer la règle d'annonce du modèle (`Option M1-Modèle IA`, `§1.6`), lire via le **Profil 2 (`§1.1`)**, inspecter par `grep` + fenêtre les fichiers touchés, puis rédiger `/regles-evolutions/PROMPTS_ACTIFS.md` selon [`/regles-evolutions/REGLES_PROJET.md §1.2`](./REGLES_PROJET.md) :
  - **Règle absolue « Gabarits généralistes ➔ Prompts 100 % Clé en main » (Zéro renvoi paresseux) :** extraire **une seule fois lors de la génération** toutes les règles métier, invariants techniques/UI, plafonds, commandes bornées, cas limites et cas E/S chiffrés applicables, et les **inscrire directement en clair** dans chaque micro-prompt (développement **et** audit). Interdiction d'ordonner au chat d'exécution de relire les gros fichiers de règles ou d'annexes : il ne lit que `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` et ses fichiers cibles *(seule exception : filet de sécurité rapide par Tables des matières au dernier lot d'inspection d'un audit)*.
  - **1 prompt unique** si `<= 3` fichiers, `1` couche DAG et `<= 400` l. sans logique critique ; sinon subdivision en **`N` étapes autonomes** compilables (sans bump `APP_VERSION`).
  - **Anticipation de scission :** si un module ciblé dépasse déjà **`400` l. ou `22 Ko`**, planifier sa scission en sous-module frère dès le prompt (`REGLES_CONCEPTION_DEV.md §2`).
  - **Anti-silo CSS / `i18n` / câblage :** chaque lot UI livre et vérifie simultanément ses classes CSS, ses clés `t()` et son câblage.
  - **Coutures réelles sans mock & zéro option morte :** tout prompt reliant 2 compartiments ou ajoutant une option de contrat exige **>= 1 test de couture réel sans mock intermédiaire** (incluant cas négatifs, suppression/`Undo` et `Pass-Through`) et aucune option/commande morte.
  - **3 catégories de tests négatifs obligatoires :** (1) annulation/rollback après aperçu live, (2) entrées vides/invalides/doublons, (3) cycle ouvrir ➔ fermer ➔ rouvrir + `unmount()` / révocation `Blob URL` / `AbortSignal`.
  - **Prévention gels & Invariants (`A1–A4`, `B1`) :** vérifier l'existence réelle des APIs dans les harnais (`src/__tests__/helpers/`) ou prévoir leur extension ; proscrire `assert.*Equal` sur objets circulaires/DOM, exiger `try ... finally` et inscrire directement les invariants applicables.
- **Gabarit canonique généraliste d'un micro-prompt de développement (`Option 1A` — emplacements `<...>` tous remplis à la génération, bloc brut 4 accents graves) :**
  - `Prompt <X> : <TITRE_AUTONOME> [<MODELE>]` *(repris à l'identique en 1ʳᵉ ligne)* + ligne vide + `MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : <MODELE> (Mode <Défaut|Max> — Nouveau chat vierge obligatoire)` · `COMPARTIMENT / PÉRIMÈTRE : <COUCHE_UNIQUE_ET_REGLES_DAG>` · `VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v<VERSION_ACTUELLE>)`.
  - **`OBJECTIF`** (`1–3` phrases autonomes) ➔ **`LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1 — CLÉ EN MAIN)`** (`/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` + seuls fichiers applicatifs/tests ciblés, zéro annexe) ➔ **`FICHIERS CIBLÉS & SPÉCIFICATIONS EXACTES`** (chemins, plafonds de taille, signatures/types, règles métier/UI/sécurité et invariants déjà extraits en clair) ➔ **`CAS E/S CONCRETS & EXIGENCES DE TESTS`** (exemples chiffrés, couture réelle sans mock, `3` catégories de tests négatifs, nettoyage `try ... finally`) ➔ **`VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)`** (commandes bornées exactes avec timeouts) ➔ **`CHECKLIST D'ACCEPTATION`** (critères vérifiables + compte-rendu normé & message de commit).
- Ajouter systématiquement les **micro-prompts d'audit découpés Free Tier et 100 % clé en main** (**`Prompt N+1A..K` + `N+1Z`** en fin de Tranche dès `N >= 2` ou critique, et **`Prompt N+2A..D`** en fin d'Étape complète — zéro audit monolithique, séparation Inspection vs Assainissement) selon [`/regles-evolutions/GABARITS_AUDITS.md`](./GABARITS_AUDITS.md) *(le 3ᵉ type, **`Audit Global de l'Application`**, est instancié à la demande en `AG-1..AG-4` clé en main dans `/regles-evolutions/Audit_Global_Prompts.md`, hors `/regles-evolutions/PROMPTS_ACTIFS.md`)*, et remplacer intégralement `/regles-evolutions/PROMPTS_ACTIFS.md` (`REGLES_PROJET.md §1.2`).
- 🔒 *Porte de sortie Phase 8 : Validation des prompts et verrouillage avant Phase 9.*

### 2.9. Phase 9 — Implémentation
- Intégration chirurgicale d'**une seule étape** à la fois selon le **Profil 1 (`§1.1`)**, le périmètre verrouillé en Phase 8 et les règles applicables ➔ 🔒 *Verrouillage du livrable de code pour Phase 10*.

### 2.10. Phase 10 — Validation, Verrouillage & Boucles de progression

#### 2.10.1. Contrôles techniques, Anti-Gel & Progression visible
- *Gradation :* appliquer [`/regles-evolutions/REGLES_PROJET.md §4`](./REGLES_PROJET.md) (`npm run lint` en premier, tests ciblés sur étape intermédiaire, `npm test` + `check-version` + `build` + `test:guard` sur `dist/` en fin de lot ; aucun test applicatif ni build sur édition purement `.md` hors `test:guard` si règles/Tables des matières modifiées).
- *Recette interactive navigateur réel :* dès qu'un lot modifie l'UI visible ou le câblage principal, exécuter **au moins `1` parcours interactif complet bout-en-bout** *(action déclenchant les `import()` paresseux ➔ modification/enregistrement ➔ réouverture confirmant la persistance, desktop + mobile, `0` erreur console)* ; en `Prompt N+2` et en `Audit Global de l'Application`, ajouter hors-ligne simulé + `@media print` A4 sur `dist/` *(depuis l'écran d'accueil *First Run* en Audit Global)*.
- *Coupe-circuits OS & Triple verrou anti-acharnement :* tous les fichiers `.test.ts` passent par `scripts/runTestsSafe.mjs` (`--test-timeout`, `--test-force-exit`, `--max-output-bytes=2097152`, `--idle-timeout`, `SIGKILL` groupe de processus, code `124`) ; toute commande shell ou Playwright est bornée par `timeout -k 3 <N>s` (`lint` `45 s`, `build` `60 s`, `npm test` `130 s`, `playwright-cli` `20–25 s`). Exécuter `timeout -k 2 10s playwright-cli close-all` avant et après toute recette, vérifier par `snapshot` avant clic, et ne laisser **aucun serveur vivant en arrière-plan** (`trap 'kill -9 $PID 2>/dev/null' EXIT` dans la même commande bornée). En cas d'échec ou de timeout `124` : **(1) isoler** immédiatement le seul fichier/test fautif (`--test-name-pattern`) ; **(2) pré-diagnostiquer** la trace avant toute 2ᵉ tentative ; **(3) STOP absolu après max `2` essais identiques OU max `3` cycles correction ➔ relance même si l'erreur évolue** (checkpoint `/regles-evolutions/ETAT_REPRISE.md`, diagnostic factuel + `2` pistes claires, rendre la main) ; tours `<= 6` fichiers, max `2` cycles Playwright/tour, `1` seul `restart_dev_server`, zéro `sleep`/polling.
- *Progression visible (1 ligne ultra-brève) :* micro-étapes françaises (`update_steps`), sous-suites `<= 30–45 s`, et avant chaque test/simulation strictement 1 ligne lisible : **`▶ <Lot/Phase> — <repère bref> · <action courte> (max <N> s)`**.
- *Reprise après crash ou interruption :* inspecter d'abord en lecture seule (`lint` ➔ sous-suites ciblées `<= 45 s`) avant d'éditer.

#### 2.10.2. Recette humaine, documentation & sauvegarde
- Validation utilisateur, synchronisation atomique (`/ARCHITECTURE_MAP.md` table **et** en-tête métriques, `/regles-evolutions/ETAT_REPRISE.md`, Bloc Exécutif `COCKPIT_PROJET §1`, plan de l'étape active et consolidation de clôture dans `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md`), Push GitHub et verrouillage officiel.

#### 2.10.3. Trois boucles strictes
- **(1)** *Intra-lot* ➔ retour `Phase 9` ; **(2)** *Intra-jalon* ➔ retour `Phase 8` (ou `Phase 7` si ressource externe) ; **(3)** *Fin de jalon* ➔ recette globale, verrouillage définitif et retour `Phase 6`.

---

## 3. Continuité Inter-Sessions & Calibrage

### 3.1. Calibrage Free Tier (`Option 10A` — Code & Audits 100 % Clé en main)
- **Prompts de code :** **1 seule couche DAG**, `1–3` fichiers (`1–2` fichiers / `<= 350–400` l. par Étape `1/N`), livrés **100 % clé en main** (`§2.8`) ; **cadence permanente `Option 10A` :** rédiger les prompts `Phase 8` **une seule tranche à la fois** (sans jamais redemander cet arbitrage).
- **Prompts d'audit (`N+1`, `N+2`, `Audit Global`) :** même exigence de découpage Free Tier et de livraison **100 % clé en main à la génération** (zéro audit monolithique, zéro relecture d'annexes à l'exécution hors filet de sécurité Tables des matières au dernier lot d'inspection) — découper l'inspection lecture seule en lots bornés (`<= 8–10` fichiers ou `1–2` compartiments/axes par chat vierge `Neon`), isoler systématiquement l'assainissement en micro-passes distinctes (`<= 5–6` fichiers/chat) et planifier **`2–3` micro-prompts d'audit `[Neon]`/j max** (`GABARITS_AUDITS.md §1.1`).
- Respecter les plafonds modulaires v2 (cible `150–400` l., scission préventive `450` l. / `22 Ko`, plafond dur `<= 600` l. / `<= 26 Ko` sans compaction) afin de livrer des sous-modules courts compilables à chaque étape ; planning/chats vierges/audits selon [`/regles-evolutions/REGLES_PROJET.md §1.2`](./REGLES_PROJET.md).

### 3.2. Continuité documentaire anti-interruption
- Maintenir synchronisés : **Bloc Exécutif (`§1`, `< 90` l.)** de `COCKPIT_PROJET.md`, le **plan de l'étape active** (`PLAN_ETAPE_4_DAG_TRANCHES.md` / `FEUILLE_DE_ROUTE_JALONS`), **`/regles-evolutions/ETAT_REPRISE.md`** (`< 35` l., `<= 3 Ko`, `STATUT: EN_COURS` ➔ `INACTIF`), et le registre **`/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md`** (consolidé à chaque clôture de tranche ou d'étape pour le futur audit global).
- **Questions du développeur (`### 4.1`) :** consigner chaque nouvelle question sous un nouveau numéro chronologique `4.1.x` dans `COCKPIT_PROJET.md`, analyser uniquement sous cette entrée sans modifier les entrées actées, et mettre à jour le Bloc Exécutif `§1`.

### 3.3. Cycle de vie des questions de l'IA (`### 4.2 Questions de l'IA`, 7 temps)
Sur réponse du développeur à une question consignée dans `### 4.2` : **(1)** analyse critique (faisabilité, DAG, hors-ligne, petits appareils, métier) ➔ **(2)** remarques et suggestions ➔ **(3)** **porte d'accord obligatoire** ➔ **(4)** intégration transversale après accord (Cockpit, plan actif, règles après accord, annexes) ➔ **(5)** coche dans Feuille de route / Bloc Exécutif ➔ **(6)** purge définitive de la question résolue de `### 4.2` ➔ **(7)** consignation éventuelle des nouvelles questions émergentes.
