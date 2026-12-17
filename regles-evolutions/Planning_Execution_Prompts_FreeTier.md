# Planning d'Exécution Prudent Free Tier & Anti-Compaction — Étape 3 · Tranche 3.1 *(✅ Exécutée & Archivée)*

> **Statut (`17/12/2026`) :** **`✅ EXÉCUTÉ EN 1 SEULE JOURNÉE RÉELLE`** *(clôture Étape 2 + `13` prompts + Audit complet `[Neon]` + Micro-lot d'assainissement `3.1.9`, contre `8` jours initialement prévus)*. Ce fichier sera **remplacé intégralement** lors de la Phase 8 de la **Tranche `3.2`** selon le **nouveau calibrage prudent** de [`/REGLES_PROJET.md §1.2 (points 5–6)`](../REGLES_PROJET.md).
> **Nouveau référentiel applicable dès `Tranche 3.2` :** [`/REGLES_PROJET.md §1.2`](../REGLES_PROJET.md) & [`/regles-evolutions/REGLES_EVOLUTIONS.md §1.6 & §3.1`](./REGLES_EVOLUTIONS.md) *(micro-prompts courts inchangés `1–3` fichiers / `<= 400` l. ; **`4–6` prompts/jour** en `Neon`/critique ou UI avec recette visuelle ; **`6–8` prompts/jour** en `Flash`/`Hydrogen` standard ; discipline par défaut **« `1` prompt = `1` nouveau chat vierge »** ; **`Prompt N+1` d'audit complet `[Neon]`** + bloc d'assainissement en clôture de série)*.
> **Source historique des prompts `3.1` :** [`/Nouveaux_Prompts.md`](../Nouveaux_Prompts.md) (`13` micro-prompts autonomes — **Tranche 3.1 Option 1** : Alignements initiaux, Contrats `0` octet & Socle de Données Sûr).
> **Règle d'hygiène systématique :** effectuer un **commit / push GitHub** après **chaque** prompt validé (jamais plusieurs prompts non poussés) et ne jamais demander d'incrément de `APP_VERSION` (`v2.0.0.0` conservée jusqu'à demande explicite).

---

## Table des matières

- **1. Calendrier journalier prudent (`Jours 1 à 8`)** — *Portée : ordre exact d'envoi des 13 prompts avec modèle IA recommandé en tête de ligne, ouvertures de chat vierge et points de Push GitHub*
- **2. Règles d'escalade et de reprise anti-compaction** — *Portée : protocole `Flash ➔ Neon` en cas d'erreur complexe et procédure de clôture de la Tranche 3.1*

---

## 1. Calendrier journalier prudent (`Jours 1 à 8`)

### Jour 1 — Alignements initiaux & Configuration TypeScript stricte *(2 prompts `Flash`)*
- *Ouvrir un **nouveau chat vierge*** *(repartir proprement après la Phase 8)* :
  - `[Flash]` **Prompt 1** : Lot `3.1.1 (1/2)` — Alignements `index.html` (`data-theme="dark"`) & `src/__tests__/architectureGuard.test.ts` *(exception sens unique `data-engine ➔ compute` utilitaires purs + auto-tests + exemption planning)* ➔ **Push GitHub**.
  - `[Flash]` **Prompt 2** : Lot `3.1.1 (2/2)` — Activation `"strict": true` (`tsconfig.json`), création `tsconfig.worker.json` & double contrôle `npm run lint` ➔ **Push GitHub**.

### Jour 2 — Contrats TypeScript purs `0` octet runtime *(2 prompts : `Neon` + `Hydrogen`)*
- *Ouvrir un **nouveau chat vierge*** *(démarrage du compartiment `src/contracts/`)* :
  - `[Neon]` **Prompt 3** : Lot `3.1.2` — Contrats purs partie 1/2 (`src/contracts/core.ts`, `store.ts`, `extensibility.ts` : 8 prises Jour 1 + micro-prises multitables + `ZipCodecContract`) ➔ **Push GitHub**.
  - `[Hydrogen]` **Prompt 4** : Lot `3.1.3 (1/2)` — Contrats purs partie 2a (`src/contracts/entitlements.ts`, `plugins.ts`, `commands.ts`) ➔ **Push GitHub**.

### Jour 3 — Clôture Contrats & Utilitaires purs d'identité/horloge/ordre *(2 prompts : `Flash` + `Neon`)*
- *Même chat ou nouveau chat vierge pour Prompt 5, puis **nouveau chat vierge** recommandé avant Prompt 6 (`src/compute/`)* :
  - `[Flash]` **Prompt 5** : Lot `3.1.3 (2/2)` — Contrats Workers (`src/contracts/workers.ts`), barrel `index.ts` & test `0` octet runtime (`contractsZeroRuntime.test.ts`) ➔ **Push GitHub**.
- *Ouvrir un **nouveau chat vierge*** *(changement de compartiment vers `src/compute/` + algorithmes critiques)* :
  - `[Neon]` **Prompt 6** : Lot `3.1.4` — Utilitaires purs sans DOM (`src/compute/uuidv7.ts`, `hlc.ts` anti-dérive `5 min`, `rankKey.ts` base-62 + tests `identityAndOrdering.test.ts`) ➔ **Push GitHub**.

### Jour 4 — DDL Canonique 5 structures & Tests natifs `node:sqlite` *(1 prompt critique `Neon`)*
- *Ouvrir un **nouveau chat vierge*** *(démarrage du compartiment `src/data-engine/` — schéma SQL fondateur)* :
  - `[Neon]` **Prompt 7** : Lot `3.1.5` — Interface `SqlStorageDriver`, DDL exact 5 structures (`ANNEXE_2 §12.1`) & pilote de test `node:sqlite` (`storageSchema.test.ts`) ➔ **Push GitHub**.

### Jour 5 — Pilote navigateur `SQLite-Wasm + OPFS` & Build Vite `.wasm` *(1 prompt critique `Neon`)*
- *Ouvrir un **nouveau chat vierge*** *(installation `@sqlite.org/sqlite-wasm` + Vite + OPFS)* :
  - `[Neon]` **Prompt 8** : Lot `3.1.6 (1/2)` — Installation `@sqlite.org/sqlite-wasm`, `vite.config.ts` (Workers ES, `.wasm`, `SW_PRECACHE_MANIFEST`), `opfsSahpoolDriver.ts` & `opfsGuards.ts` (`Web Locks`, 3 écrans OPFS, `QuotaExceededError`) ➔ **Push GitHub**.

### Jour 6 — `DataWorker` permanent, Client RPC & Dépôts CRUD paginés *(2 prompts `Neon`, ou 1/jour si quota entamé)*
- *Ouvrir un **nouveau chat vierge*** :
  - `[Neon]` **Prompt 9** : Lot `3.1.6 (2/2)` — `DataWorker` permanent (`data.worker.ts`), client RPC typé (`dataWorkerClient.ts`, watchdog `15 s`) & `formDraftsStore.ts` (interdit sur disque pour `vault_scope`) ➔ **Push GitHub**.
- *Ouvrir un **nouveau chat vierge*** *(logique dense : pagination, FTS5, liens, Pass-Through, fusion texte long Option B)* :
  - `[Neon]` **Prompt 10** : Lot `3.1.7` — Dépôts paginés `30–80` l. (`recordsRepository.ts`, `spacesRepository.ts`), `syncJournalWriter.ts` (`HLC` + `Option B` texte long) & `storageRepositories.test.ts` ➔ **Push GitHub**.

### Jour 7 — Moteur ZIP `DeflateRaw` & Archive ouverte `.zip` double couche *(2 prompts : `Hydrogen` + `Neon`)*
- *Ouvrir un **nouveau chat vierge*** :
  - `[Hydrogen]` **Prompt 11** : Lot `3.1.8 (1/3)` — Transplantation chirurgicale `src/compute/zipEngine.ts` (`DeflateRaw` + `CRC32` + `SHA-256` implémentant `ZipCodecContract`) & `zipEngine.test.ts` ➔ **Push GitHub**.
- *Ouvrir un **nouveau chat vierge*** *(changement de compartiment vers `src/data-engine/`)* :
  - `[Neon]` **Prompt 12** : Lot `3.1.8 (2/3)` — Export & Import `.zip` double couche (`backupZipExporter.ts`, `backupZipImporter.ts` : `JSONL + CSV humains + Dictionnaire`, Fusion intelligente défaut, exclusion PIN CSV) & `backupZip.test.ts` ➔ **Push GitHub**.

### Jour 8 — Diagnostic anonymisé, Service Worker PWA v2 & Clôture Tranche `3.1` *(1 prompt `Flash` + mini-clôture)*
- *Ouvrir un **nouveau chat vierge*** :
  - `[Flash]` **Prompt 13** : Lot `3.1.8 (3/3)` — `diagnosticReport.ts` (liste blanche anonymisée + seuil Corbeille `50 Mo / 200`), `public/sw.js` v2 (sans `skipWaiting()` auto dans `install`, `SW_PRECACHE_MANIFEST`) & validation globale (`npm run lint`, `npm test`, `npm run check-version`, `npm run build`) ➔ **Push GitHub**.
- **Fin de Tranche `3.1` :** mise à jour de `/ARCHITECTURE_MAP.md` et mini-clôture `✅ Stabilisé` de la Tranche `3.1`, puis ouverture d'un **nouveau chat vierge en `Neon`** pour préparer les Phases `6–8` de la **Tranche `3.2` (Habillage, 4 thèmes, `i18n`/`DataDictionary`, Primitives `ui-kit`, Menus `Option M1` & 4 Modales de portée)** selon l'Option permanente `10A`.

---

## 2. Règles d'escalade et de reprise anti-compaction

- **Escalade sur blocage (`REGLES_PROJET.md §2.2`) :** si un prompt prévu en `[Flash]` ou `[Hydrogen]` rencontre une erreur complexe après `1` tentative infructueuse, basculer sur **`Neon`** *(dans le même chat si le contexte est léger, sinon en nouveau chat vierge)* puis revenir à `[Flash]` dès que le problème est résolu et vérifié.
- **Anti-compaction (`REGLES_PROJET.md §1.2`, point `5`) :** appliquer par défaut **« `1` prompt = `1` nouveau chat vierge »** après Push GitHub *(seule tolérance facultative : `2` micro-prompts `[Flash]` frères très courts sur exactement les mêmes fichiers, ou retouche immédiate dans le chat en cours ; nouveau chat vierge **100 % obligatoire** pour tout prompt `[Neon]`, tout changement de compartiment DAG et le **`Prompt N+1` d'audit final obligatoire** en clôture de série)*.
