# Planning d'Exécution Prudent Free Tier & Anti-Compaction — Étape 3 · Tranche 3.3 (Clôture Étape 3)

> **Référentiel appliqué :** [`/REGLES_PROJET.md §1.2 (points 5–7)`](../REGLES_PROJET.md) & [`/regles-evolutions/REGLES_EVOLUTIONS.md §1.6 & §3.1`](./REGLES_EVOLUTIONS.md) *(calibrage prudent validé : **`4 à 6` prompts/jour** les jours comportant `Neon`, une logique critique ou une recette UI visuelle ; **`6 à 8` prompts/jour** les jours standards `Flash`/`Hydrogen` ; micro-prompts courts `1–3` fichiers / `<= 400` l. ; discipline par défaut **« `1` prompt = `1` nouveau chat vierge »** ; **`1` bloc dédié** au `Prompt 12 (N+1)` Audit `[Neon]` de Tranche + arbitrage + assainissement, et **`1` bloc dédié supplémentaire** au `Prompt 13 (N+2)` Audit Global `[Neon]` clôturant toute l'Étape 3)*.
> **Source des prompts :** [`/Nouveaux_Prompts.md`](../Nouveaux_Prompts.md) (`11` micro-prompts de code `3.3.1`–`3.3.11` avec **Option `Z1`** validée + `Prompt 12 (N+1)` Audit Tranche `3.3` + `Prompt 13 (N+2)` Audit Global Fin d'Étape `3`, `0` nouvelle dépendance npm).
> **Hygiène permanente :** effectuer un **Push GitHub** après **chaque** prompt validé, ne jamais incrémenter `APP_VERSION` (`v2.0.0.0` conservée jusqu'à demande explicite), et ouvrir un **nouveau chat vierge** par défaut entre deux prompts.

---

## Table des matières

- **1. Calendrier journalier prudent (`Jours 1 à 3` + 2 Blocs dédiés Audit `N+1` & Audit Global `N+2`)** — *Portée : séquence complète des 13 prompts avec modèle IA en tête de ligne, changements de compartiments DAG, recette navigateur et points de Push GitHub*
- **2. Discipline anti-compaction, escalade & clôture de l'Étape 3** — *Portée : règle « 1 prompt = 1 nouveau chat vierge », escalade `Flash/Hydrogen ➔ Neon ➔ Flash` et ouverture propre de l'Étape 4*

---

## 1. Calendrier journalier prudent (`3` jours de code + `2` blocs dédiés d'Audits `[Neon]`)

### Jour 1 — Contrats 9ᵉ Prise Jour 1, 5 RPC `DataWorker` (`Option Z1`), `ComputeWorker` Paresseux & Socle Micro-Noyau *(5 prompts standards : `4` Hydrogen + `1` Flash)*
*Journée standard sans `Neon` ni recette visuelle lourde (`5` prompts, 4 compartiments DAG successifs `src/contracts/ ➔ src/data-engine/ ➔ src/compute/ ➔ src/kernel/`) : **nouveau chat vierge obligatoire** à chaque changement de compartiment.*

- [ ] ⏳ [Hydrogen] **Prompt 1** (`Lot 3.3.1`) : Contrats purs 9ᵉ Prise Jour 1 « Parler à Cami » (`aiPilot.ts`), `CommandBatch` / `AI_HUMAN_CONFIRMATION_REQUIRED` (`commands.ts`), capacités IA (`entitlements.ts`) & `contractsZeroRuntime.test.ts` (9 fichiers, `0` o) ➔ **Push GitHub**.
- [ ] ⏳ [Flash] **Prompt 2** (`Lot 3.3.2`) : Extension contrats plugins (`queryBus?`, `uiActionBus?`), définitions des 5 couples RPC `DataWorker` (`workers.ts`) & export barrel `aiPilot.ts` (`index.ts`) ➔ **Push GitHub**.
- [ ] ⏳ [Hydrogen] **Prompt 3** (`Lot 3.3.3`) : 5 RPC `DataWorker` (`get_record`, `get_space`, `list_spaces`, `query_links`, `delete_carnet_zero_trace`), **Option `Z1`** (`nativeZipCodec` par défaut + liste blanche `architectureGuard.test.ts`), façade `DataWorkerClient` & tests `structuredClone()` ➔ **Push GitHub**.
- [ ] ⏳ [Hydrogen] **Prompt 4** (`Lot 3.3.4`) : `ComputeWorker` paresseux (`0 Mo` RAM au repos, arrêt idle, `zip_create`/`zip_extract`, `rollup_evaluate` exact aux centimes `sum_cents`, watchdog `30 s`, `AbortSignal`) & `computeWorker.test.ts` ➔ **Push GitHub**.
- [ ] ⏳ [Hydrogen] **Prompt 5** (`Lot 3.3.5`) : Socle Micro-Noyau (`progressBus.ts`, `entitlementGate.ts` neutre + simulateur Dev + Zéro prise d'otage, `userContext.ts` solo admin silencieux + isolation `private` + `isLastActiveAdmin`) & `kernelFoundation.test.ts` ➔ **Push GitHub**.

### Jour 2 — Cœur Transactionnel `CommandBus`/`Undo-Redo` (`Neon`), Bus Lecture/UI, `crashGuard.ts` & Retouches UI Option 1 / Modale 1 *(4 prompts dont `1` critique `[Neon]`)*
*Journée comportant le cœur critique `[Neon]` (`CommandBus` + `CommandBatch` + `Undo/Redo` + sécurité IA Niveau 2) et 2 lots UI co-livrés : plafond prudent tenu à **`4` prompts**, nouveau chat vierge **100 % obligatoire** avant et après le Prompt 6.*

- [ ] ⏳ [Neon] **Prompt 6** (`Lot 3.3.6`) : Pile `Undo/Redo` scopée par Carnet (`30`/Carnet, plafond global `60`), `CommandBus` + `CommandBatch` atomique avec rollback compensatoire, verrou `READ_ONLY_CARNET`, `LAST_ADMIN_PROTECTED`, rejet mécanique `AI_HUMAN_CONFIRMATION_REQUIRED` & tests SQLite bout-en-bout (`commandBusAndUndo.test.ts`) ➔ **Push GitHub**.
- [ ] ⏳ [Hydrogen] **Prompt 7** (`Lot 3.3.7`) : `QueryBus` anti-course `requestSeq` + filtrage `vault_scope` Cloud IA, `UiActionBus` / `AppContextSnapshot` (`queryAndUiBus.ts`) & filet anti-crash global (`crashGuard.ts` : ring buffer `20` erreurs anonymisées, `1` auto-restart max/Worker, écran de secours DOM pur + `URL.revokeObjectURL`) ➔ **Push GitHub**.
- [ ] ⏳ [Flash] **Prompt 8** (`Lot 3.3.8`) : Micro-retouche Modale 1 (`modal1.ics_target` = *Adresse e-mail de votre calendrier (.ics)* + placeholder + aide + mention de confidentialité locale `.cami-profile-privacy-notice` sous Nom/E-mail, co-livraison `fr.json`/`base.css`/`modalsGlobalAndDevice.ts`) ➔ **Push GitHub**.
- [ ] ⏳ [Hydrogen] **Prompt 9** (`Lot 3.3.9`) : Écran d'Accueil **`Option 1`** (profil local rapide facultatif Nom + E-mail, mention de confidentialité locale, zéro mot de passe imposé, bouton `[ J'ai déjà mes données (Restaurer / Synchroniser) ]`, masquage install en `standalone`, co-livraison `fr.json`/`base.css`/`firstRunScreen.ts`) ➔ **Push GitHub**.

### Jour 3 — `UniversalRenderer`, Assemblage Final `src/appEntry.ts` (`Neon`) & Recette Navigateur *(2 prompts + Recette UI visuelle)*
*Journée d'assemblage final comportant le rendu déclaratif complet, la coordination OPFS/multi-onglets/SW (`Neon`) et la recette navigateur desktop + mobile.*

- [ ] ⏳ [Hydrogen] **Prompt 10** (`Lot 3.3.10`) : `UniversalRenderer` déclaratif (`spaces` + `FieldRegistry` + `DataDictionary`, First-Run Option 1 ⇄ Carnet actif, retrait DOM total en `readOnly`, `Ctrl+Z`/`Ctrl+Y`, `ViewPlugin` injectable, `UiActionBus` sync) & `shellModalsBridge.ts` (4 Modales réelles + ZIP) ➔ **Push GitHub**.
- [ ] ⏳ [Neon] **Prompt 11** (`Lot 3.3.11`) : `pwaAndTabsController.ts` (3 écrans OPFS sans RAM volatil, multi-onglets `shutdown_for_handoff`, SW `./sw.js` différé si modale ouverte, resync micro-cache & `syncDictionaryLabels`), assemblage `src/appEntry.ts` (`<= 160` l.), `package.json`, `appShell.test.ts`, `/ARCHITECTURE_MAP.md`, build `dist/` & recette navigateur desktop + mobile (`0` erreur console) ➔ **Push GitHub**.

### Bloc dédié 1 (Jour 4) — Audit Complet, Arbitrage & Assainissement de la Tranche `3.3` (`Prompt 12 · N+1`)
*Nouveau chat vierge **100 % obligatoire** en `Neon` (Mode Max).*

- [ ] ⏳ [Neon] **Prompt 12 (`N+1`)** : Audit complet en 5 étapes de la Tranche `3.3` (lecture seule du code + recette navigateur desktop/mobile ➔ sauvegarde `/regles-evolutions/Audit_Etat_Situation_Tranche_3_3.md` + Push GitHub ➔ propositions priorisées `P0`/`P1`/`P2`/`D` ➔ **porte d'arrêt arbitrage développeur** ➔ implémentation directe des corrections validées + `lint`, `test`, `check-version`, `build` + clôture `✅ APPLIQUÉ`) ➔ **Push GitHub**.

### Bloc dédié 2 (Jour 5) — Audit Global Transversal & Clôture Complète de l'Étape 3 (`Prompt 13 · N+2`)
*Nouveau chat vierge **100 % obligatoire** en `Neon` (Mode Max), exécuté uniquement après Push GitHub du `Prompt 12`.*

- [ ] ⏳ [Neon] **Prompt 13 (`N+2`)** : Audit Global Transversal en 5 étapes clôturant toute l'**Étape 3 (`Tranches 3.1 + 3.2 + 3.3`)** (revue des 8 familles d'invariants `REGLES_CONCEPTION_DEV.md §6`, poids boot `dist/` & `0` octet IA, conformité `dist/sw.js`, **recette navigateur réelle sur `dist/` : desktop + mobile + hors-ligne simulé + `@media print` A4** ➔ sauvegarde `/regles-evolutions/Audit_Etat_Situation_Etape_3.md` + Push GitHub ➔ propositions `Option A/B/C/D` ➔ **porte d'arrêt arbitrage développeur** ➔ implémentation directe + clôture documentaire complète de l'Étape 3) ➔ **Push GitHub**.

---

## 2. Discipline anti-compaction, escalade & clôture de l'Étape 3

- **Discipline anti-compaction (`REGLES_PROJET.md §1.2`, point `5`) :** appliquer par défaut **« `1` prompt = `1` nouveau chat vierge »** après chaque **Push GitHub**.
  - *Nouveau chat vierge **100 % obligatoire*** : avant et après chaque prompt `[Neon]` (`Prompts 6, 11, 12, 13`), à chaque changement de compartiment DAG (`3.3.2 ➔ 3.3.3 ➔ 3.3.4 ➔ 3.3.5`, `3.3.7 ➔ 3.3.8`, `3.3.9 ➔ 3.3.10`, `3.3.10 ➔ 3.3.11`), et avant chacun des deux audits (`Prompt 12` et `Prompt 13`).
  - *Tolérance facultative uniquement* : retouche chirurgicale immédiate dans le chat en cours après une remarque rapide, ou poursuite dans le même chat entre l'Étape 4 (arbitrage) et l'Étape 5 (application) d'un même audit tant que le contexte reste léger.
- **Escalade dynamique sur blocage (`REGLES_PROJET.md §2.2`) :** si un prompt prévu en `[Flash]` ou `[Hydrogen]` bloque après **`1` tentative infructueuse**, basculer sur **`Neon`** (dans le même chat si le contexte est encore léger, sinon en nouveau chat vierge) puis revenir au modèle standard dès que le blocage est résolu et vérifié.
- **Clôture de l'Étape 3 & Ouverture de l'Étape 4 :** une fois le `Prompt 13 (N+2)` (et son assainissement éventuel) passé à `✅ APPLIQUÉ` et poussé sur GitHub (`/REPRISE_TRAVAIL.md` à `INACTIF`), l'Étape 3 (Mère Déclarative) sera officiellement clôturée et prête pour l'ouverture en nouveau chat vierge (`Neon`) des Phases `6–8` de l'**Étape 4 · Tranche `4.1`** (Template `#1`, `DeltaSync` Dossier local / Google Drive / Android SAF & Migration v1 `carnet1LegacyMigrator.ts`).
