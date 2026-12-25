# Mémo d'Exécution Courte — Phase 9 (« Cami le Carmalin »)

> **Usage (Profil Exécution rapide `~24 Ko`) :** Ce mémo synthétise les invariants actifs à respecter lors de l'**exécution d'un prompt déjà cadré (`Phase 9`)**, en complément de `/regles-evolutions/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`. Il ne remplace pas les sources canoniques (`/regles-evolutions/REGLES_PROJET.md`, `REGLES_EVOLUTIONS.md`, `REGLES_CONCEPTION_DEV.md`, `REGLES_UI.md`) qui prévalent toujours et s'ouvrent sur sections ciblées uniquement selon le prompt.

---

## 1. Démarrage, Gouvernance & Versionnage
- **Lectures de démarrage (Profil Exécution — Prompts `100 % clé en main`) :** lire `/regles-evolutions/REPRISE_TRAVAIL.md` (si `STATUT: EN_COURS`, reprendre directement à l'étape `[>]`), `/ARCHITECTURE_MAP.md`, le présent mémo et les seuls fichiers ciblés ; les prompts étant livrés `100 % clé en main`, ne relire aucune annexe ni gros fichier de règles sauf mention explicite ou doute réel.
- **Intangibilité :** ne jamais modifier les fichiers de règles ni `metadata.json` `"name"` (`"Cami le Carmalin"`) sans accord explicite.
- **Versionnage (`/regles-evolutions/REGLES_PROJET.md §4`) :** **ne jamais incrémenter `APP_VERSION`** sauf demande explicite de l'utilisateur.
- **Devoir d'alerte :** en cas d'ambiguïté bloquante ou contradiction avec un invariant, stopper et exposer 1–3 options avant de coder.

---

## 2. Anti-Gel, Micro-Passes & Progression Visible
- **Commandes bornées :** encadrer toute commande shell/Playwright par `timeout -k 3 <N>s` (`lint` `45 s`, `build` `60 s`, sous-suite `<= 45 s`, `npm test` `130 s`, commande `playwright-cli` `20–25 s`).
- **Tests supervisés :** lancer tous les tests via `npm run test:*` (`scripts/runTestsSafe.mjs`, jamais `node --test` nu).
- **Simulations propres :** exécuter `timeout -k 2 10 playwright-cli close-all` avant et après (ou sur erreur), utiliser `snapshot` avant clic, et **zéro serveur vivant en arrière-plan** entre commandes.
- **Triple verrou anti-acharnement :** (1) isoler immédiatement le seul fichier/test fautif (`--test-name-pattern`) ; (2) pré-diagnostiquer la cause exacte avant toute 2ᵉ tentative ; (3) **STOP absolu après max `2` essais identiques OU max `3` cycles correction ➔ relance** (même si l'erreur évolue) ➔ checkpoint `/regles-evolutions/REPRISE_TRAVAIL.md` + diagnostic factuel + 2 pistes.
- **Micro-passes & progression visible :** découper tout chantier `> 6` fichiers en micro-passes courtes avec checkpoint `/regles-evolutions/REPRISE_TRAVAIL.md` ; avant chaque commande de test/simulation, écrire **1 seule ligne brève** : `▶ <Lot/Test> — <repère bref> (max <N>s)`.

---

## 3. Chirurgie du Code, DAG & Plafonds
- **Stack verrouillée :** TypeScript pur strict (`tsconfig.json` + `tsconfig.worker.json`), DOM natif (`0` framework UI), CSS natif (`src/theme/`, zéro Tailwind), zéro dépendance superflue, zéro raccourci (`// le reste ici`).
- **DAG étanche (`6` compartiments) :** `contracts` (`0` o) ➔ `data-engine` / `compute` (unidirectionnel `data-engine ➔ compute` uniquement pour utilitaires purs autorisés) ➔ `kernel` (`< 15 %`, aveugle aux Briques/Templates) & `theme`/`ui-kit`/`i18n` ➔ `renderer` ➔ `views` (`import()`, zéro croisé) & `briques` (`import()`, zéro croisé) & `templates` (JSON pur) ➔ `appEntry.ts`. Zéro import `/reference_historique_v1/`.
- **Plafonds & anti-compaction :** modules applicatifs `150–400` l. aérées, **scission préventive dès `450` l. ou `22 Ko`** (dérogation `+1` sous-module frère cohérent sans cycle, avec mise à jour `/ARCHITECTURE_MAP.md`), plafond dur `<= 600` l. et `<= 26 Ko`. **Jamais compacter** (1 instruction/ligne, 1 propriété/ligne, largeur cible `<= 120` car.).

---

## 4. Invariants Préventifs Actifs (`A1–A4` & `B1`)
- **`A1` — Coutures, Contrats uniques & Projections :**
  - Zéro ID factice local (`tmp-`, `pl-1`) : retourner l'`UUIDv7` réel du magasin avant MAJ UI.
  - Propriétaire unique injecté pour tout singleton DOM/état (`NavigationOverlayStack`, bannières, thème, zoom, `devMode`).
  - Source unique exportée par contrat dans `src/contracts/` (zéro sous-type RPC inline divergent) ; relais exhaustif dans les façades/`buildSanitized*` (zéro option/commande morte).
  - Clé d'identité composite obligatoire pour projections virtuelles/multi-instances (`instanceId`, `occurrenceKey`, jamais le seul `record.id` ou `briqueId` nu).
  - Cohérence source ➔ dérivés (`date_only`/UTC, rollups, index) ; identifiants qualifiés (`instanceId`, `facetKey`, `tableId`) transmis de bout en bout ; ne jamais écraser un ordre/filtre amont actif par un re-tri défaut aval.
  - Toute nouvelle couture inter-compartiments exige **au moins `1` test d'intégration réel sans mock intermédiaire**.
- **`A2` — Schéma, Pass-Through vs Effacement & Symétrie :**
  - Centraliser les listes canoniques (`briqueId`, `statusCode`, `priorityCode`, clés protégées).
  - Fusion `{ ...existing, ...patch }` + canal explicite d'effacement sur les clés connues tout en préservant les clés futures inconnues (**primitives ET objets**).
  - Symétrie : garde différentielle no-op avant `sync_journal` sur `records`, `spaces` **et** `links` ; `checkAbort(signal)` dans **chaque** boucle longue ; sur tout `full_replace`/restauration, purger tables dérivées + `sync_journal`, invalider caches RAM (`cachedDeviceId`, `hlcClock`, `UndoStack`) et ré-hydrater l'UI.
- **`A3` — Fail-Closed & Actions Destructives :**
  - Jamais de *fail-open* sur cache vide ; garde unique vérifiant **tous** les sélecteurs (`ownerCarnetId`, `carnetIds`, `sourceCarnetIds`, `CommandBatch`, `links`) avant exécution + post-filtrage défensif des résultats.
  - Toute action destructive majeure passe par `ConfirmDialog({ destructive: true, doubleConfirm: true })` (jamais de `confirmedDoubleCheck: true` codé en dur hors confirmation validée) et exclut le `Undo` silencieux.
- **`A4` — Stabilité DOM, Transactions UI & Impression :**
  - Ne jamais détruire/recréer un conteneur contenant un champ actif (`<input>`, `<textarea>`, `<select>`) pendant un refresh.
  - Toute modale/formulaire est transactionnelle : capture/restauration intégrale sur Annuler (aperçus live inclus), verrou `inFlight`, `saved = true`/fermeture uniquement *après* `await onSave()`, `try/catch` avec retour utilisateur (`0` `unhandledrejection`).
  - Vérifier conjointement `base.css` et `print.css`, zéro `<button>` dans `role="button"`, révocation différée de `Blob URL` nettoyée au `dispose()`.
- **`B1` — Bornage & Résilience Worker :**
  - Zéro `while (true)` ; toute boucle de pagination/graphe/retry maintient `visited`, `MAX_*` et progression monotone.
  - Toute `Promise` sur événement externe a un timeout dur ou `AbortSignal` ; sur `onerror`/crash fatal, `DataWorkerClient`/`ComputeWorkerClient` exécute `teardownWorker()` pour garantir le respawn propre au prochain appel.
  - Gardes d'idempotence/réentrance (`inFlight`/`pendingRefresh`) sur abonnements et observateurs.

---

## 5. Invariants Métier, Données & UI les Plus Sensibles
- **Vocabulaire & `i18n` :** « élément / sous-élément », « Carnet », « Calendriers » ; **100 % des chaînes UI** dans `src/i18n/fr.json` via `t()` (zéro texte français UI en dur).
- **Zéro Trace & `Option M1` :** aucune trace DOM/CSS/donnée d'une brique inactive ; `BriquePlugin` monté uniquement sur ses surfaces hôtes déclarées, sans singleton global (`Map` par conteneur/`instanceId`) ; `instanceId = '<briqueId>:<uuidv7>'` dès la 1ʳᵉ instance si `allowMultipleInstances: true` ; date civile locale `YYYY-MM-DD` (jamais `toISOString().slice(0, 10)`).
- **UI & Accessibilité :** zéro option grisée factice ; en `Lecture seule`, retirer du DOM tous contrôles d'écriture + rejet `CommandBus` ; tout blocage logique affiche le patron **`4B`** persistant (*Pourquoi + Comment débloquer*, `NotificationStack` ou `.cami-callout-explain`, jamais muet) ; cycle focus clavier complet sur popovers/tiroirs/modales (focus intérieur, `Échap`, retour focus au déclencheur) ; `100 %` primitives `src/ui-kit/` + classes `.cami-*` actives (zéro classe héritée v1 `btn-action*`).
- **Stockage & SAF :** filtrer `deleted_at IS NULL` sur toute lecture active ; tout pré-filtre SQL/`FTS5` est une sur-approximation stricte (`0` faux négatif) ; `ROLLBACK` SQLite sur exception ; `localStorage` interdit hors micro-cache `<= 3` clés ; pour Google Drive/SAF, consulter obligatoirement [`REGLES_CONCEPTION_DEV.md §5.1`](./REGLES_CONCEPTION_DEV.md).

---

## 6. Vérifications & Clôture
- **Contrôles automatiques (`npm run test:guard`) :** vérifie mécaniquement DAG, plafonds & compaction, couleurs, `localStorage`, `eval()`, XSS/`innerHTML`, `window.alert/confirm/open`, `🗑️`, `scale()`, `.cami-*` orphelines, `btn-action*`, `i18n`, vocabulaire, `touchmove { passive: false }`, `sw.js`, `while (true)`, `confirmedDoubleCheck`, `toISOString().slice(0, 10)` dans briques/vues, templates JSON, `dist/`, harnais anti-gel et `APP_VERSION`.
- **Ordre strict de validation :**
  1. Étape intermédiaire : `npm run lint` ➔ `npm run test:guard` ➔ sous-suite ciblée (`test:domain` / `test:storage` / `test:kernel` / `test:ui`).
  2. Fin de lot : `npm run lint` ➔ `npm test` ➔ `npm run check-version` ➔ `npm run build` ➔ `npm run test:guard` sur `dist/` (+ recette interactive Chromium desktop + mobile avec `>= 1` parcours bout-en-bout réel et `0` erreur console si UI ou câblage modifié).
  3. Tests négatifs (`3` catégories : annulation/rollback, saisies invalides/doublons, cycle ouvrir/fermer/rouvrir + `unmount()`/`revokeObjectURL`/`AbortSignal`) ; jamais `assert.*Equal` sur nœuds DOM/objets circulaires ; nettoyage dans `try ... finally`.
- **Clôture :** synchroniser `/ARCHITECTURE_MAP.md` (table **et** en-tête métriques) et `/regles-evolutions/REPRISE_TRAVAIL.md`, puis livrer le compte-rendu normé (`Version : v<ACTUELLE> (inchangée)`, modifications, vérifications, **rappel GitHub + message de commit prêt à copier**).
