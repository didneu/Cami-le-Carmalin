# Planning d'Exécution Free Tier — Étape 4 · Sous-tranche 4.1a

> **Source :** généré le `20/12/2026` à partir de `/Nouveaux_Prompts.md` (`13` micro-prompts de code `4.1a.1a` à `4.1a.9` + `Prompt 14` Audit `N+1` `[Neon]`).
> **Versionnage :** `APP_VERSION` reste figée à **`v2.0.0.0`** pendant toute la série (aucun bump sans demande explicite).
> **Discipline anti-compaction par défaut :** **« 1 prompt = 1 nouveau chat vierge »** après **Push GitHub** du prompt précédent. Nouveau chat vierge **100 % obligatoire** pour tout prompt `[Neon]`, tout changement de compartiment DAG et le `Prompt 14` d'audit.

## Table des matières

- **1. Synthèse de charge & répartition des modèles IA** — *Portée : volume exact des `14` prompts (`6×Neon`, `7×Helium` + `1×Neon` Audit `N+1`), durée prudente `4` jours Free Tier sans variante courte risquée*
- **2. Calendrier prudent jour par jour (Sous-tranche `4.1a`)** — *Portée : découpage opérationnel `Jour 1` à `Jour 4` (bloc dédié `Prompt 14` Audit `N+1`), modèle IA en tête de ligne, compartiment DAG et routine Push GitHub*
- **3. Protocole de transition entre prompts & prévention des blocages** — *Portée : vérifications obligatoires entre chaque chat vierge, bascule `Défaut ➔ Max` en cas d'incident et ouverture de la `Phase 8` de `4.1b`*

---

## 1. Synthèse de charge & répartition des modèles IA

| Indicateur | Valeur retenue (`4.1a`) |
| --- | --- |
| **Micro-prompts de code** | **`13`** (`Prompts 1 à 13` : `4.1a.1a–1c`, `4.1a.2a–2b`, `4.1a.3`, `4.1a.4`, `4.1a.5`, `4.1a.6a–6b`, `4.1a.7`, `4.1a.8`, `4.1a.9`) |
| **Audit de clôture** | **`1`** (`Prompt 14` — Audit `N+1` `[Neon]` Mode Max ; pas de `N+2` car `4.1a` ne clôt pas l'Étape 4 entière) |
| **Répartition modèles** | **`6` prompts `[Neon]`** (`Prompts 4, 6, 7, 8, 9, 12`) + **`7` prompts `[Helium]`** (`Prompts 1, 2, 3, 5, 10, 11, 13`) + **`1` bloc `[Neon]` Audit `N+1`** (`Prompt 14`) |
| **Cadence Free Tier retenue** | **`4` jours prudents** (`4–5` prompts/jour sur journées avec `Neon`/logique critique + `1` bloc dédié final pour l'audit & l'assainissement) |
| **Règle d'hygiène contextuelle** | **`1` prompt = `1` nouveau chat vierge** après Push GitHub (`0` tolérance d'enchaînement sur `[Neon]`, changement de compartiment DAG ou Audit) |

---

## 2. Calendrier prudent jour par jour (Sous-tranche `4.1a`)

### Jour 1 — Contrats purs (`src/contracts/`) & Premiers Moteurs Purs (`src/compute/`) (`5` prompts : `4×Helium`, `1×Neon`)

- [Helium] **Prompt 1 (`4.1a.1a`)** : Contrats socle données, priorité nullable `'faible'` & `FieldType` `15 ➔ 19` (`src/contracts/{core,store,extensibility}.ts` + micro-garde `tsc`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `contractsZeroRuntime` ➔ Push GitHub*
- [Helium] **Prompt 2 (`4.1a.1b`)** : Contrats capacités `E.2`, `BriquePlugin` (`Option M1`, `canArchiveRecords`), `CarnetBlueprint` (`F.1`) & `AppCommand` (`src/contracts/{entitlements,plugins,commands}.ts`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `contractsZeroRuntime` ➔ Push GitHub*
- [Helium] **Prompt 3 (`4.1a.1c`)** : Scission `workers.ts ➔ workerQueries.ts`, `PaginatedRecordsQuery` (`I.3`), `ComputeIdlePolicy` (`Option A`) & `index.ts` (`src/contracts/`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `contractsZeroRuntime` ➔ Push GitHub*
- [Neon] **Prompt 4 (`4.1a.2a`)** : Moteurs purs `dateTimeMath.ts` (`DST`), `reminderMath.ts` (`I.8`) & `moduleKeyUtils.ts` (`I.4`/`I.5`) (`src/compute/`) — *Nouveau chat vierge obligatoire ➔ `lint` + `test:guard` + `test:domain` ➔ Push GitHub*
- [Helium] **Prompt 5 (`4.1a.2b`)** : Moteur pur de recherche booléenne `searchQueryMatcher.ts` (AST linéaire, zéro `eval()`, anti-ReDoS `I.3`) (`src/compute/`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:domain` ➔ Push GitHub*

### Jour 2 — Récurrences, Migration SQLite v2, CRDT Niveau 2 & Moteur de Requêtes `I.3` (`4` prompts critiques : `4×Neon`)

- [Neon] **Prompt 6 (`4.1a.3`)** : Moteur de récurrences `recurrenceEngine.ts` (3 limites `RecurrenceEndRule`) & `ComputeWorker` `Option A` (`0 ms` / `3 000 ms`, `await import()` paresseux) (`src/compute/`) — *Nouveau chat vierge obligatoire ➔ `lint` + `test:guard` + `test:domain` ➔ Push GitHub*
- [Neon] **Prompt 7 (`4.1a.4`)** : Migration SQLite `user_version 1 ➔ 2` (`priority_code` nullable + `'faible'` + `records_v2` 34 cols + 9 index + FTS5 + `facets.core`) (`src/data-engine/{schemaDdl,recordMappers}.ts`) — *Nouveau chat vierge obligatoire ➔ `lint` + `test:guard` + `test:storage` ➔ Push GitHub*
- [Neon] **Prompt 8 (`4.1a.5`)** : Scission `syncJournalWriter.ts ➔ hlcFieldMerger.ts` (CRDT Niveau 2 sur 4 maps `spaces.payload`) & patch différentiel strict `spacesRepository.ts` (`src/data-engine/`) — *Nouveau chat vierge obligatoire ➔ `lint` + `test:guard` + `test:storage` ➔ Push GitHub*
- [Neon] **Prompt 9 (`4.1a.6a`)** : Scission `recordsRepository.ts ➔ recordsQueryEngine.ts` (3 voies `I.3`, `O(1)` récurrences `I.7`, différentiel `preserveUpdatedAtMs`, purge Fail-Closed `I.4`) (`src/data-engine/`) — *Nouveau chat vierge obligatoire ➔ `lint` + `test:guard` + `test:storage` ➔ Push GitHub*

### Jour 3 — Backup `.zip`, Pont `DataWorker`, Micro-Noyau & Clôture `4.1a` (`4` prompts : `3×Helium`, `1×Neon`)

- [Helium] **Prompt 10 (`4.1a.6b`)** : Scission `backupZipImporter.ts ➔ backupZipMergeHelpers.ts` & alignement `backupZipExporter.ts` (`I.1`, `I.2`, `facets.core`, abaissement cliquet anti-compaction) (`src/data-engine/`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:storage` ➔ Push GitHub*
- [Helium] **Prompt 11 (`4.1a.7`)** : Scission `data.worker.ts ➔ dataWorkerHandlers.ts` & mise à jour `dataWorkerClient.ts` (nouveaux RPC `4.1a` + `structuredClone()`) (`src/data-engine/`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:storage` ➔ Push GitHub*
- [Neon] **Prompt 12 (`4.1a.8`)** : `EntitlementGate` (`I.5`/`E.2` parité `#1` + `feature:no_ads`) & scission `commandBus.ts ➔ commandBusBriquesAndTrash.ts` + `commandBusHelpers.ts` (`I.4`, `I.6`, `I.7`) (`src/kernel/`) — *Nouveau chat vierge obligatoire ➔ `lint` + `test:guard` + `test:kernel` ➔ Push GitHub*
- [Helium] **Prompt 13 (`4.1a.9`)** : `ReminderScheduler` (`I.8`, unique `setTimeout`), relais `QueryBus` (`15 ➔ 19` + `I.3`), extraction `architectureTemplateGuard.ts` (`F.1`), `/ARCHITECTURE_MAP.md` & clôture `4.1a` (`src/kernel/` + `src/__tests__/`) — *Nouveau chat vierge ➔ `lint` + `npm test` + `check-version` + `build` + `test:guard` ➔ Push GitHub*

### Jour 4 — Bloc Dédié Final : Audit Complet `N+1`, Arbitrage & Assainissement de `4.1a` (`1` bloc dédié `[Neon]` Mode Max)

- [Neon] **Prompt 14 (`N+1`)** : Audit complet (lecture seule), sauvegarde réutilisable dans `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1a.md`, porte d'arrêt arbitrage (`Option A/B/C/D`), puis assainissement validé (ou ajustement `Option D` calibré `Helium`/`Neon`) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub après Étape 2 puis après Étape 5*

---

## 3. Protocole de transition entre prompts & prévention des blocages

1. **Routine obligatoire après chaque prompt :**
   - Vérifier que `Version : v2.0.0.0 (inchangée)` figure en tête du compte-rendu et que `npm run lint` + `npm run test:guard` + test ciblé sont verts.
   - Copier le message de commit fourni dans le panneau GitHub d'AI Studio, puis cliquer **Push** (ou **Pull** préalable si besoin) avant d'ouvrir le chat vierge suivant.
2. **Gestion d'incident sans acharnement :**
   - Si un prompt `[Helium]` bloque sur une erreur non triviale (max `2` essais identiques ou `3` cycles correction-relance), interrompre, basculer sur **`Neon` (Mode Max)** si le diagnostic est complexe, puis revenir au modèle conseillé dès le prompt suivant.
3. **Suite après clôture du `Prompt 14` (`4.1a` assainie et poussée) :**
   - Ouvrir un **nouveau chat vierge (`Neon` ou `Helium`)** pour lancer la **`Phase 8` de la sous-tranche `4.1b`** (UI-Kit socle, `#1 Carnet d'échéances` manifeste + notice HTML, `7` briques natives `#1`, `3` vues `list` / `calendar-day` / `calendar-month`, `UniversalRenderer` & `i18n`).
