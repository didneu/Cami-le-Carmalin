# Règles Officielles Générales du Mode d'Évolution (Méthodologie Universelle en 10 Phases)

> **RÔLE DE CE FICHIER (APPELÉ DEPUIS `/REGLES_PROJET.md §5`) :**
> Source unique des règles méthodologiques généralistes d'évolution (applicables à toute application) et des **profils de lecture anti-oubli (`§1.1`)**.
> **Plafond strict :** `< 300` lignes et `<= 28 Ko` (`REGLES_PROJET.md §2.2`).

---

## 1. Gouvernance, Profils de Lecture & Hygiène Documentaire

### 1.1. Protocole de lecture ciblée en 2 profils (Économie de contexte & Anti-oubli)
Afin d'éviter la saturation de contexte sans jamais omettre une règle ni une décision lors d'un démarrage, chat vierge, compaction ou interruption :
- **Profil 1 — Exécution directe d'un prompt validé (`Phase 9`) :**
  1. Lire `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md` et `/REGLE_EXECUTION_COURTE.md` (`~24 Ko` au total) ;
  2. Ouvrir **uniquement** les sections précises des règles/annexes citées dans le prompt actif (`grep` sur les titres `#` + fenêtre `StartLine`/`EndLine`).
- **Profil 2 — Conception, Génération de prompts (`Phases 2–8`), Audit (`N+1`/`N+2`), Arbitrage ou Règles :**
  1. Lire `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md` et le présent fichier (`/regles-evolutions/REGLES_EVOLUTIONS.md`) ;
  2. Lire la **tête de pilotage du Fichier Maître** (`Table des matières` + `§1 Bloc Exécutif < 90 l.` de `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md`) ;
  3. **Sélection dynamique par les Tables des matières (`Niveau 2`) :** une table des matières sert de carte d'aiguillage et **ne remplace jamais la lecture du contenu ciblé**. Consulter les Tables des matières de [`REGLES_CONCEPTION_DEV.md`](./REGLES_CONCEPTION_DEV.md), [`REGLES_UI.md`](./REGLES_UI.md), [`Plan_Etape_4_DAG_Et_Tranches.md`](./Plan_Etape_4_DAG_Et_Tranches.md) et des annexes de `/regles-evolutions/`, puis localiser en temps réel (`grep` sur `#`) et **lire intégralement (`StartLine`/`EndLine`)** les seules sections `[Transversal]` applicables et celles dont la `Portée` recoupe le besoin en cours *(ne pas charger `HISTORIQUE_ETAPES_ET_AUDITS.md` hors audit global)*.
- **Audit critique préalable universel :** appliquer systématiquement [`/REGLES_PROJET.md §2.1`](../REGLES_PROJET.md).

### 1.2. Porte de Validation & Verrouillage obligatoire à chaque Phase
- **Intangibilité :** régie par [`/REGLES_PROJET.md §2.0`](../REGLES_PROJET.md).
- **Aucune transition de phase** sans validation explicite de l'utilisateur et verrouillage formel (`🔒 VERROUILLÉE`) de la phase achevée (zéro anticipation de code ni de `Nouveaux_Prompts.md` avant accord).
- **Mode incrémental par Tranche ou Morceau utilisable (sur accord) :** les Phases 3–4 et `REGLES_UI.md` peuvent être stabilisées incrémentalement (**`✅ Stabilisé — réouvrable à tout moment`**) après mini-clôture (tests, doc, Push GitHub) jusqu'au verrouillage final global.
- **Porte après accord sur une proposition :** tout accord enclenche uniquement la mise à jour documentaire (`§3.2–§3.3`), suivie de la question explicite : *« Souhaitez-vous en rester à la documentation / aux prompts, ou lancer l'implémentation du code ? »* (`REGLES_PROJET.md §5`).
- Tout retour sur une phase verrouillée exige une autorisation explicite de déverrouillage ciblé.

### 1.3. Source unique de vérité, « Test des 3 OUI », Tables des matières & Juste Verbalisation
- **Répartition canonique sans duplication :** régie par [`/REGLES_PROJET.md §2.0`](../REGLES_PROJET.md).
- **Critère d'aiguillage vers `REGLES_CONCEPTION_DEV.md` (« Test des 3 OUI ») :** une règle n'y entre **que si** elle répond **OUI** aux 3 critères :
  1. **Normative (« Doit / Ne doit jamais »)** : invariant, contrat ou interdiction vérifiable *(pas une description fonctionnelle, un exemple ni une tâche de planning)* ;
  2. **Transversale** : applicable à toute l'application ou à une famille récurrente de composants ;
  3. **Spécifique à l'application & hors pure UI** : liée aux choix techniques/métier propres à l'application.
  - *Sinon :* méthode universelle ➔ `REGLES_EVOLUTIONS.md` ; visuel/ergonomie ➔ `REGLES_UI.md` ; détail fonctionnel/exemples ➔ `ANNEXE_1` ; schémas/DDL/contrats détaillés ➔ `ANNEXE_2` (ou `Inventaire_Elements`) ; ordonnancement/jalons ➔ `ANNEXE_3` / `Plan_Etape_4` ; historique clôturé & audits ➔ `HISTORIQUE_ETAPES_ET_AUDITS.md` ; suivi instantané ➔ `Reflexion §1`. Sur un cas mixte, inscrire la seule injonction normative concise dans `REGLES_CONCEPTION_DEV.md` + lien direct vers l'annexe (après accord).
- **Unicité du dossier d'étude :** exclusivement dans `/regles-evolutions/`, sans doublon à la racine ni copie miroir dans les artefacts système.
- **Table des matières enrichie obligatoire :** tous les documents de `/regles-evolutions/` (hors `REGLES_EVOLUTIONS.md` et `*Nouveaux_Prompts.md`) n'ont pas de plafond global et débutent par une `## Table des matières` sans numéro de ligne figé : titre exact, repère `Portée : ...` et marqueur `[Transversal]` sur les sections transverses.
- **Juste Verbalisation & Zéro référence nue :** interdiction d'écrire une référence numérotée seule (`§3.10`, `E.4`) ou un sigle sans explication — toujours nommer le sujet en français courant avant la référence entre parenthèses. Proscrire la prose de remplissage et les redites : `1` à `3` phrases naturelles complètes par point (quoi, pourquoi, cas limite).

### 1.4. Hiérarchie terminologique invariante (`Phases ➔ Jalons ➔ Lots ➔ Étapes`)
- **Phase (`Phase 1`–`10`)** : temps méthodologique du Pipeline (`§2`) · **Jalon** : grande unité de la Feuille de route (`Phase 5`) · **Lot** : paquet autonome du jalon (`Phase 6`) · **Étape (`Étape 1/N`)** : subdivision d'un lot trop volumineux (`Phase 8`).

### 1.5. Principes généralistes de sobriété (« Rester léger, simple et efficace »)
- **Ergonomie :** écrans aérés, divulgation progressive, **zéro bouton/menu grisé « pour développement ultérieur »**, uniquement des actions 100 % fiables et supportées sur l'appareil courant.
- **Accessibilité universelle :** compréhensible sans compétence informatique avancée, zéro jargon inutile.
- **Performance petits appareils :** zéro code mort/dépendance superflue, modules courts sans cycle, virtualisation des grandes listes, économie CPU/RAM/Batterie.
- **Fiabilité des données :** zéro `localStorage` métier, formats ouverts, rétrocompatibilité descendante, séparation données/code.

### 1.6. Pilotage des modes IA, Économie Free Tier & GitHub
- **Correspondance Free Tier en 2 temps (`Flash Lite`, `Flash`, `Hydrogen`, `Helium`, `Neon`) :**
  1. *Génération de prompts (`Phase 8`) & Conception (`Phases 2–6` — `Plan`/`Max`) :* **`Neon`** en priorité *(ou **`Helium`** sur conception structurée / prompts bien cadrés si quota `Neon` entamé ; **`Hydrogen`** sur sujet moyen ; **`Flash`** sur micro-prompt 1 fichier ; éviter `Flash Lite`)*. **Option `M1` :** annoncer le modèle recommandé avant rédaction et suspendre **uniquement** si le modèle actif lui est inférieur.
  2. *Exécution vers le code (`Phases 9–10`) :* **`Flash`** (`Défaut`, lots mécaniques isolés : petits composants UI, CSS/tokens, templates JSON, petits modules purs) ➔ **`Hydrogen`** (logique intermédiaire, cycle DOM/historique, câblage léger) ➔ **`Helium`** (complexité moyenne à soutenue à specs claires : briques/vues complètes, câblage cadré, calculs métier détaillés) ➔ **`Neon`** (`Max`, cœur critique stockage/sync/crypto/finances exactes, architecture ouverte, **100 % des audits `N+1`/`N+2`, corrections d'assainissement et capitalisation vers les règles**, ou escalade après 1 échec). **`Flash Lite`** : questions courtes sans écriture de code.
  3. *Escalade dynamique & arbitrage chat :* `[voir /REGLES_PROJET.md §2.2]`.
- **Économie de jetons & GitHub :** protocole Q/R `[voir /REGLES_PROJET.md §2.3]`, lectures ciblées (`grep` + fenêtre), tests ciblés sur étapes intermédiaires, et **commit/push GitHub après chaque Étape/Lot validé** (plafonds `< 500` fichiers, `< 10 Mo`, rappel Push + commit prêt à copier `[voir /REGLES_PROJET.md §3.7 & §4]`).

---

## 2. Le Pipeline Officiel d'Ingénierie Logicielle Pilotée par l'IA (10 Phases)

- **2.1. Phase 1 — Socle sain :** audit, correction bogues, purge code mort/options grisées, allègement et tests de non-régression ➔ 🔒 *Verrouillage Phase 1*.
- **2.2. Phase 2 — Cadrage :** vision globale, objectifs, sobriété et périmètre ➔ 🔒 *Verrouillage Phase 2*.
- **2.3. Phase 3 — Spécifications fonctionnelles (« Quoi ») :** règles métier exhaustives, formules avec **exemples chiffrés d'entrée/sortie**, cas limites, ergonomie, impressions/exports ➔ 🔒 *Verrouillage Phase 3*.
- **2.4. Phase 4 — Spécifications techniques (« Comment ») :** architecture conforme à [`REGLES_CONCEPTION_DEV.md`](./REGLES_CONCEPTION_DEV.md) (contrats, schéma, sync, sous-modules, garde-fous, budget RAM/batterie, distribution) ➔ 🔒 *Verrouillage Phase 4*.
- **2.5. Phase 5 — Feuille de route :** grands jalons ordonnés par priorité (sans dates sauf demande) ➔ 🔒 *Verrouillage Phase 5*.
- **2.6. Phase 6 — Découpage en lots :** lots autonomes ordonnés sans cycle (`Domaine/Contrats ➔ Stockage ➔ Interface ➔ Exports & Tests`) ➔ 🔒 *Verrouillage Phase 6*.
- **2.7. Phase 7 — Préparation des ressources :** vérifier/documenter toute ressource externe (API, clés, hébergement, outils, appareils) ou acter `100 % interne` ➔ 🔒 *Verrouillage Phase 7*.

### 2.8. Phase 8 — Préparation du contexte & Rédaction des Prompts
- Appliquer **Option `M1` (`§1.6`)**, lire via le **Profil 2 (`§1.1`)**, inspecter par `grep` + fenêtre les fichiers touchés, puis rédiger `/Nouveaux_Prompts.md` selon [`/REGLES_PROJET.md §1.2`](../REGLES_PROJET.md) :
  - **1 prompt unique** si `<= 3` fichiers, `1` couche DAG et `<= 400` l. sans logique critique ; sinon subdivision en **`N` étapes autonomes** compilables (sans bump `APP_VERSION`).
  - **Anticipation de scission :** si un module ciblé dépasse déjà **`400` l. ou `22 Ko`**, planifier sa scission en sous-module frère dès le prompt (`REGLES_CONCEPTION_DEV.md §2`).
  - **Anti-silo CSS / `i18n` / câblage :** chaque lot UI livre et vérifie simultanément ses classes CSS, ses clés `t()` et son câblage.
  - **Coutures réelles sans mock & zéro option morte :** tout prompt reliant 2 compartiments ou ajoutant une option de contrat exige **>= 1 test de couture réel sans mock intermédiaire** (incluant cas négatifs, suppression/`Undo` et `Pass-Through`) et aucune option/commande morte.
  - **3 catégories de tests négatifs obligatoires :** (1) annulation/rollback après aperçu live, (2) entrées vides/invalides/doublons, (3) cycle ouvrir ➔ fermer ➔ rouvrir + `unmount()` / révocation `Blob URL` / `AbortSignal`.
  - **Prévention gels & Invariants (`A1–A4`, `B1`) :** vérifier l'existence réelle des APIs dans les harnais (`src/__tests__/helpers/`) ou prévoir leur extension ; proscrire `assert.*Equal` sur objets circulaires/DOM, exiger `try ... finally` et rappeler les invariants applicables (`REGLES_CONCEPTION_DEV.md §2 & §6`).
- Ajouter systématiquement **`Prompt N+1`** (dès `N >= 2` ou critique) et **`Prompt N+2`** (fin d'Étape complète) selon [`/regles-evolutions/GABARIT_AUDIT_N_PLUS_1.md`](./GABARIT_AUDIT_N_PLUS_1.md), et remplacer intégralement `/Planning_Execution_Prompts_FreeTier.md` (`REGLES_PROJET.md §1.2`).
- 🔒 *Porte de sortie Phase 8 : Validation des prompts et verrouillage avant Phase 9.*

### 2.9. Phase 9 — Implémentation
- Intégration chirurgicale d'**une seule étape** à la fois selon le **Profil 1 (`§1.1`)**, le périmètre verrouillé en Phase 8 et les règles applicables ➔ 🔒 *Verrouillage du livrable de code pour Phase 10*.

### 2.10. Phase 10 — Validation, Verrouillage & Boucles de progression
- **2.10.1. Contrôles techniques, Anti-Gel & Progression visible :**
  - *Gradation :* appliquer [`/REGLES_PROJET.md §4`](../REGLES_PROJET.md) (`npm run lint` en premier, tests ciblés sur étape intermédiaire, `npm test` + `check-version` + `build` + `test:guard` sur `dist/` en fin de lot ; aucun test/build sur édition purement `.md` hors `test:guard` si règles/ToC modifiées).
  - *Recette interactive navigateur réel :* dès qu'un lot modifie l'UI visible ou le câblage principal, exécuter **>= 1 parcours interactif complet bout-en-bout** *(action déclenchant les `import()` paresseux ➔ modification/enregistrement ➔ réouverture confirmant la persistance, desktop + mobile, `0` erreur console)* ; en `Prompt N+2`, ajouter hors-ligne simulé + `@media print` A4 sur `dist/`.
  - *Coupe-circuits OS & Triple verrou anti-acharnement :* tous les `.test.ts` passent par `scripts/runTestsSafe.mjs` (`--test-timeout`, `--test-force-exit`, `--max-output-bytes=2097152`, `--idle-timeout`, `SIGKILL` groupe de processus, code `124`) ; toute commande shell/Playwright est bornée par `timeout -k 3 <N>s` (`lint` `45 s`, `build` `60 s`, `npm test` `130 s`, `playwright-cli` `20–25 s`). Exécuter `timeout -k 2 10 playwright-cli close-all` avant et après toute recette, vérifier par `snapshot` avant clic, et **zéro serveur vivant en arrière-plan** (`trap 'kill -9 $PID 2>/dev/null' EXIT` dans la même commande bornée). En cas d'échec/timeout `124` : **(1) isoler** immédiatement le seul fichier/test fautif (`--test-name-pattern`) ; **(2) pré-diagnostiquer** la trace avant toute 2ᵉ tentative ; **(3) STOP absolu après max `2` essais identiques OU max `3` cycles correction ➔ relance même si l'erreur évolue** (checkpoint `/REPRISE_TRAVAIL.md`, diagnostic factuel + 2 pistes, rendre la main) ; tours `<= 6` fichiers, max `2` cycles Playwright/tour, `1` seul `restart_dev_server`, zéro `sleep`/polling.
  - *Progression visible (1 ligne ultra-brève) :* micro-étapes françaises (`update_steps`), sous-suites `<= 30–45 s`, et avant chaque test/simulation strictement 1 ligne : **`▶ <Lot/Phase> — <repère bref> · <action courte> (max <N> s)`**.
  - *Reprise après crash/interruption :* inspecter d'abord en lecture seule (`lint` ➔ sous-suites ciblées `<= 45 s`) avant d'éditer.
- **2.10.2. Recette humaine, documentation & sauvegarde :** validation utilisateur, synchronisation atomique (`/ARCHITECTURE_MAP.md` table **et** en-tête métriques, `/REPRISE_TRAVAIL.md`, Bloc Exécutif `Reflexion §1`, plan de l'étape active et consolidation de clôture dans `HISTORIQUE_ETAPES_ET_AUDITS.md`), Push GitHub et verrouillage officiel.
- **2.10.3. Trois boucles strictes :** (1) *Intra-lot* ➔ retour `Phase 9` ; (2) *Intra-jalon* ➔ retour `Phase 8` (ou `Phase 7` si ressource externe) ; (3) *Fin de jalon* ➔ recette globale, verrouillage définitif et retour `Phase 6`.

---

## 3. Continuité Inter-Sessions & Calibrage

### 3.1. Calibrage Free Tier (`Option 10A`)
- **1 seule couche DAG**, `1–3` fichiers (`1–2` fichiers / `<= 350–400` l. par Étape `1/N`) ; **cadence permanente `Option 10A` :** rédiger les prompts `Phase 8` **une seule tranche à la fois** (sans jamais redemander cet arbitrage).
- Interdiction de modifier deux modules `⚠` (> `1 500` l.) dans la même étape ; préférer des sous-modules courts (`< 400` l.) compilables à chaque étape ; planning/chats vierges/audits `N+1`/`N+2` selon [`/REGLES_PROJET.md §1.2`](../REGLES_PROJET.md).

### 3.2. Continuité documentaire anti-interruption
- Maintenir synchronisés : **Bloc Exécutif (`§1`, `< 90` l.)** de `Reflexion_Generalisation_Agendas_Universels.md`, le **plan de l'étape active** (`Plan_Etape_4_DAG_Et_Tranches.md` / `ANNEXE_3`), **`/REPRISE_TRAVAIL.md`** (`< 35` l., `<= 3 Ko`, `STATUT: EN_COURS` ➔ `INACTIF`), et le registre **`/regles-evolutions/HISTORIQUE_ETAPES_ET_AUDITS.md`** (consolidé à chaque clôture de tranche ou d'étape pour le futur audit global).
- **Questions du développeur (`### 4.1`) :** consigner chaque nouvelle question sous un nouveau numéro chronologique `4.1.x` dans `Reflexion_Generalisation_Agendas_Universels.md`, analyser uniquement sous cette entrée sans modifier les entrées actées, et mettre à jour le Bloc Exécutif `§1`.

### 3.3. Cycle de vie des questions de l'IA (`### 4.2 Questions de l'IA`, 7 temps)
Sur réponse du développeur à une question consignée dans `### 4.2` : **(1)** analyse critique (faisabilité, DAG, hors-ligne, petits appareils, métier) ➔ **(2)** remarques et suggestions ➔ **(3)** **porte d'accord obligatoire** ➔ **(4)** intégration transversale après accord (Cockpit, plan actif, règles après accord, annexes) ➔ **(5)** coche dans Feuille de route / Bloc Exécutif ➔ **(6)** purge définitive de la question résolue de `### 4.2` ➔ **(7)** consignation éventuelle des nouvelles questions émergentes.
