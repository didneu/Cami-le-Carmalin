# Mémo d'Exécution Courte — Phase 9 (« Cami le Carmalin »)

> **Usage (Profil Exécution rapide `~24 Ko`) :** Ce mémo synthétise les invariants actifs à respecter lors de l'**exécution d'un prompt déjà cadré (`Phase 9`)**, en complément de `/regles-evolutions/ETAT_REPRISE.md` et `/ARCHITECTURE_MAP.md`. Il ne remplace pas les sources canoniques (`/regles-evolutions/REGLES_PROJET.md`, `METHODOLOGIE_EVOLUTION.md`, `REGLES_CONCEPTION_DEV.md`, `REGLES_UI_UX.md`) qui prévalent toujours et s'ouvrent sur sections ciblées uniquement selon le prompt.

---

## 1. Démarrage, Gouvernance & Versionnage
- **Lectures de démarrage (Profil Exécution — Économie de contexte prioritaire) :** lire `/regles-evolutions/ETAT_REPRISE.md` (si `STATUT: EN_COURS`, reprendre directement à l'étape `[>]`), `/ARCHITECTURE_MAP.md`, le présent mémo et les seuls fichiers ciblés ; si le prompt cite un pointeur `[voir FICHIER §X.Y]`, lire uniquement cette section par `grep` + fenêtre `StartLine`/`EndLine` (jamais un gros fichier de règles ou d'annexe en entier).
- **Intangibilité :** ne jamais modifier les fichiers de règles ni `metadata.json` `"name"` (`"Cami le Carmalin"`) sans accord explicite.
- **Versionnage (`/regles-evolutions/REGLES_PROJET.md §4`) :** **ne jamais incrémenter `APP_VERSION`** sauf demande explicite de l'utilisateur.
- **Devoir d'alerte :** en cas d'ambiguïté bloquante ou contradiction avec un invariant, stopper et exposer 1–3 options avant de coder.

---

## 2. Anti-Gel, Micro-Passes & Progression Visible
- **Commandes bornées :** encadrer toute commande shell/Playwright par `timeout -k 3 <N>s` (`lint` `45 s`, `build` `60 s`, sous-suite `<= 45 s`, `npm test` `130 s`, commande `playwright-cli` `20–25 s`).
- **Tests supervisés :** lancer tous les tests via `npm run test:*` (`scripts/runTestsSafe.mjs`, jamais `node --test` nu).
- **Simulations propres :** exécuter `timeout -k 2 10s playwright-cli close-all` avant et après (ou sur erreur), utiliser `snapshot` avant chaque clic, et ne laisser **aucun serveur vivant en arrière-plan** entre deux commandes.
- **Triple verrou anti-acharnement :** (1) isoler immédiatement le seul fichier/test fautif (`--test-name-pattern`) ; (2) pré-diagnostiquer la cause exacte avant toute 2ᵉ tentative ; (3) **STOP absolu après max `2` essais identiques OU max `3` cycles correction ➔ relance** (même si l'erreur évolue), puis mettre à jour `/regles-evolutions/ETAT_REPRISE.md` et livrer un diagnostic factuel avec `2` pistes claires.
- **Micro-passes & progression visible :** découper tout chantier de plus de `6` fichiers en micro-passes courtes avec point d'étape dans `/regles-evolutions/ETAT_REPRISE.md` ; avant chaque commande de test ou simulation, afficher **1 seule ligne brève** : `▶ <Lot/Test> — <repère bref> (max <N>s)`.

---

## 3. Chirurgie du Code, DAG & Plafonds
- **Stack verrouillée :** TypeScript pur strict (`tsconfig.json` + `tsconfig.worker.json`), DOM natif (`0` framework UI), CSS natif (`src/theme/`, zéro Tailwind), zéro dépendance superflue, zéro raccourci (`// le reste ici`).
- **DAG étanche (`6` compartiments) :** `contracts` (`0` o) ➔ `data-engine` / `compute` (unidirectionnel `data-engine ➔ compute` uniquement pour utilitaires purs autorisés) ➔ `kernel` (`< 15 %`, aveugle aux Briques/Templates) & `theme`/`ui-kit`/`i18n` ➔ `renderer` ➔ `views` (`import()`, zéro croisé) & `briques` (`import()`, zéro croisé) & `templates` (JSON pur) ➔ `appEntry.ts`. Zéro import `/reference_historique_v1/`.
- **Plafonds (Ko prioritaire) & anti-compaction :** modules applicatifs aérés **cible `<= 18–20 Ko`**, **scission préventive dès `22 Ko`** (dérogation `+1` sous-module frère cohérent sans cycle, avec mise à jour `/ARCHITECTURE_MAP.md`), plafond dur **`<= 26 Ko`** (filet anti-gonflement `<= 800` l. ; aucun objectif serré en lignes). **Jamais compacter** (1 instruction/ligne, 1 propriété/ligne, largeur cible `<= 120` car.).

---

## 4. Invariants Préventifs Actifs (`A1–A4` & `B1` — détail complet dans `REGLES_CONCEPTION_DEV.md §2`)
- **`A1` — Coutures réelles, Contrats uniques & Projections :**
  - Jamais d'identifiant factice local (`tmp-`, `pl-1`) : attendre l'`UUIDv7` réel du magasin avant de mettre à jour l'interface ; chaque singleton DOM/état a un propriétaire unique injecté.
  - Chaque contrat RPC est défini une seule fois dans `src/contracts/` et relayé intégralement par les façades (aucune option ni commande morte).
  - Identifier les projections virtuelles et multi-instances par clé composite (`instanceId`, `occurrenceKey`), transmettre les identifiants qualifiés de bout en bout, préserver le tri/filtre amont actif et écrire **au moins `1` test de couture réel sans mock** pour chaque jonction inter-compartiments.
- **`A2` — Schéma, Rétrocompatibilité (`Pass-Through`) & Symétrie :**
  - Centraliser les listes canoniques (`briqueId`, statuts, priorités, clés protégées) et préserver les champs futurs inconnus (primitives et objets) tout en utilisant un canal explicite d'effacement sur les clés connues.
  - Garantir la symétrie : ne rien écrire dans `sync_journal` en l'absence de changement métier (`records`, `spaces`, `links`), appeler `checkAbort(signal)` dans chaque boucle longue, et purger tables dérivées + caches RAM + `UndoStack` lors d'une restauration complète (`full_replace`).
- **`A3` — Sécurité stricte par défaut (`Fail-Closed`) & Actions destructives :**
  - Ne jamais autoriser par défaut sur un cache vide : une fonction garde unique vérifie tous les sélecteurs (`ownerCarnetId`, `carnetIds`, `sourceCarnetIds`, `CommandBatch`, `links`) avant exécution et filtre défensivement les résultats.
  - Toute action destructive majeure passe obligatoirement par une vraie double confirmation (`ConfirmDialog` avec `destructive: true` et `doubleConfirm: true`), hors `Undo` silencieux.
- **`A4` — Stabilité DOM, Transactions UI & Impression :**
  - Ne jamais détruire ni recréer un conteneur qui abrite un champ en cours de saisie pendant un rafraîchissement.
  - Toute modale/formulaire fonctionne comme une transaction : restauration complète sur Annuler (aperçus en direct inclus), verrou anti-double clic (`inFlight`), fermeture uniquement après succès de `await onSave()`, gestion d'erreur visible (`0` promesse rejetée non gérée), cohérence `base.css`/`print.css` et révocation des `Blob URL` au `dispose()`.
- **`B1` — Boucles bornées & Résilience des Workers :**
  - Interdiction de `while (true)` ; chaque boucle de pagination, graphe ou reprise est bornée (`visited`, `MAX_*`).
  - Chaque promesse liée à un événement externe possède un délai maximal ou un `AbortSignal` ; en cas d'erreur fatale d'un Worker, exécuter `teardownWorker()` pour repartir proprement au prochain appel, et protéger les observateurs contre la réentrance.

---

## 5. Invariants Métier, Données & UI les Plus Sensibles
- **Vocabulaire & traductions (`i18n`) :** employer « élément / sous-élément », « Carnet » et « Calendriers » ; **100 % des textes d'interface** résident dans `src/i18n/fr.json` via `t()` (aucun texte français figé dans le code).
- **Isolation « Zéro Trace » & Multi-instanciation (`Option M1-Multi-instance`) :** aucune trace DOM, CSS ou donnée d'une brique inactive ; `BriquePlugin` monté uniquement sur ses surfaces déclarées sans singleton global (`Map` par conteneur/`instanceId`) ; identifiant `'<briqueId>:<uuidv7>'` dès la 1ʳᵉ instance si `allowMultipleInstances: true` ; utiliser toujours la date civile locale `YYYY-MM-DD` (jamais `toISOString().slice(0, 10)`).
- **Interface & Accessibilité :** aucun bouton grisé factice ; en `Lecture seule`, retirer du DOM tous les contrôles d'écriture + rejet `CommandBus` ; tout blocage logique affiche une explication claire persistante (**patron pédagogique `4B`** : *Pourquoi + Comment débloquer*) ; cycle complet du focus clavier sur popovers, tiroirs et modales (`Échap` + retour du focus au déclencheur) ; `100 %` composants `src/ui-kit/` + classes `.cami-*` actives (zéro ancienne classe `btn-action*`).
- **Stockage & Android SAF :** filtrer `deleted_at IS NULL` sur toute lecture active ; tout pré-filtre SQL/`FTS5` est une sur-approximation stricte (`0` faux négatif) ; `ROLLBACK` SQLite en cas d'erreur ; `localStorage` interdit hors micro-cache visuel `<= 3` clés ; pour Google Drive et Android SAF, consulter impérativement les `6` règles de [`REGLES_CONCEPTION_DEV.md §5.1`](./REGLES_CONCEPTION_DEV.md).

---

## 6. Vérifications & Clôture
- **Contrôles automatiques (`npm run test:guard`) :** vérifie mécaniquement DAG, plafonds & compaction, couleurs, `localStorage`, `eval()`, XSS/`innerHTML`, `window.alert/confirm/open`, `🗑️`, `scale()`, `.cami-*` orphelines, `btn-action*`, `i18n`, vocabulaire, `touchmove { passive: false }`, `sw.js`, `while (true)`, `confirmedDoubleCheck`, `toISOString().slice(0, 10)` dans briques/vues, templates JSON, `dist/`, harnais anti-gel et `APP_VERSION`.
- **Ordre strict de validation (Pyramide 3 paliers — `REGLES_PROJET.md §4`) :**
  1. *Palier 1 (Défaut — prompt `1..N` avec `Prompt N+1`, ou retouche UI/CSS/icônes/`i18n`) :* `npm run lint` ➔ `npm run test:guard` ➔ **`npm run test:files -- <1–5 fichiers .test.ts exacts>`**. **Ne jamais lancer `npm test` complet ni `npm run test:ui` complet à ce palier.**
  2. *Palier 2 (Correctif cœur isolé sans `Prompt N+1`) :* `lint` ➔ `test:guard` ➔ `test:files` + seule sous-suite de compartiment (`test:domain`/`test:storage`/`test:kernel`). *Palier 3 (`Prompt N+1`/`N+2`/`Audit Global`/pré-release uniquement) :* `npm test` ➔ `check-version` ➔ `build` ➔ `test:guard` sur `dist/` (+ recette Chromium si UI/câblage modifié).
  3. Tests négatifs (`3` catégories : annulation/rollback, saisies invalides/doublons, cycle ouvrir/fermer/rouvrir + `unmount()`/`revokeObjectURL`/`AbortSignal`) ; jamais `assert.*Equal` sur nœuds DOM/objets circulaires ; nettoyage `try ... finally` ; **hygiène anti-empilement** : mettre à jour/fusionner un test existant plutôt qu'empiler, et scinder/dédoublonner si le fichier `.test.ts` dépasse `1 350` l.
  4. **Tests ancrés sur le code réel (`REGLES_CONCEPTION_DEV.md §6`) :** vérifier sélecteurs et variantes d'état (`readOnly`, fermeture, mobile) dans le code source avant d'écrire un test, privilégier fabriques réelles ou doublures `Pick<...>` (pas de `as never` incomplet), labelliser chaque `waitUntil`, lancer `npm run lint` avant la 1ʳᵉ exécution et auditer tous les sélecteurs restants avant toute relance après échec.
- **Clôture :** synchroniser `/ARCHITECTURE_MAP.md` (table à chaque lot ; métriques d'en-tête et `%` exact Micro-Noyau uniquement en fin de sous-tranche / `Prompt N+1`, `< 15 %` étant vérifié par `test:guard`) et `/regles-evolutions/ETAT_REPRISE.md`, puis livrer le compte-rendu normé (`Version : v<ACTUELLE> (inchangée)`, modifications, vérifications, **rappel GitHub + message de commit prêt à copier**).
