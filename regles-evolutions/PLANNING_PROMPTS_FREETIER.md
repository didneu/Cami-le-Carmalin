# Planning Free Tier & Suivi d'Exécution — Étape 4 · Tranche `4.2` (`Option 10A`)

> **Référence :** [`/regles-evolutions/PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md) · [`/regles-evolutions/PLAN_ETAPE_4_DAG_TRANCHES.md`](./PLAN_ETAPE_4_DAG_TRANCHES.md) (`§3.1`)
> **Volume :** `8` prompts au total (`7` prompts de code/tests courts + `1` seul court `Prompt 8 (N+1)` unique `[Neon]`) — `2×Neon`, `4×Helium`, `2×Hydrogen`.
> **Règles d'exécution :** **`1` prompt = `1` nouveau chat vierge** · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` inchangée** · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt validé.

---

## Calendrier Prudent Free Tier (`2` jours · `4` prompts/j)

### Jour 1 — Socle `Option M1` (`AG-09`), Migration `categories`, Brique E `etats_personnalises` & Modale 3 (`4` prompts : `1×Neon`, `2×Helium`, `1×Hydrogen`)

- [ ] [Helium] **Prompt 1 (`4.2.1`)** : Socle `Option M1` `100 %` uniforme (`<briqueId>:<uuidv7>` dès la 1ʳᵉ instance + `instanceLabel`), Contrats (`plugins.ts` `ViewEtatBadgeDescriptor`), `moduleKeyUtils` (**solde code `AG-09`**), `CommandBus`, `DataDictionary` isolé par instance & `createCarnetFromBlueprint()` — *Nouveau chat vierge ➔ `lint` + `test:guard` + tests ciblés ➔ Push GitHub*
- [ ] [Neon] **Prompt 2 (`4.2.2`)** : Scission préventive `recordsRepository.ts` (`<= 19,5 Ko`) ➔ `briqueFacetMaintenance.ts`, migration transparente idempotente `categories ➔ categories:<uuidv7>` (`4.1b ➔ 4.2`), renforcement purge Zéro Trace (`enabledModules` + `links` scopés), filtres tableau `matchesFacetFilters` & `briqueId: facetKey` dans `categoriesHelpers.ts` — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ `lint` + `test:guard` + tests ciblés ➔ Push GitHub*
- [ ] [Helium] **Prompt 3 (`4.2.3`)** : Brique E autonome `src/briques/etats-personnalises/` (`etatsHelpers.ts` + `index.ts` : `5` modèles dont `Vierge`, couleurs `toneId` `'1'..'12'` sans hex en dur, `showBadgeBeforeStatus`, double confirmation changement modèle, `unmount()` `0 ms`, `DataDictionary`), clés `fr.json`, CSS `base.css`/`print.css` & suite `briqueEtatsPersonnalises.test.ts` — *Nouveau chat vierge ➔ `lint` + `test:guard` + tests ciblés ➔ Push GitHub*
- [ ] [Hydrogen] **Prompt 4 (`4.2.4`)** : Modale 3 Multi-Instances (`modalCarnetTypes.ts`, `modalCarnetInstancesTab.ts` lazy, `modalsCarnetAndShared.ts`) + `shellCarnetSettingsMapper.ts` & `shellModalsBridge.ts` : `[ + Ajouter une instance ]` sur `etats_personnalises` et `categories`, renommage `instanceLabel`, config inline & purge chirurgicale `Option B` isolée par instance — *Nouveau chat vierge ➔ `lint` + `test:guard` + `scopeModals` + `universalRenderer` ➔ Push GitHub*

### Jour 2 — Filtres & Vue Liste, Câblage Paresseux, Modèle Canonique « Zéro Trace » (`5` surfaces) & Audit `N+1` (`4` prompts : `1×Hydrogen`, `2×Helium`, `1×Neon`)

- [ ] [Hydrogen] **Prompt 5 (`4.2.5`)** : `Affichage & Filtres` multi-sélection & tri par instance d'état (`viewFiltersTypes`, `viewFiltersSections`, `viewFiltersAndZoomPanel`) + Vue Liste badge `.cami-list-etat-badge` **juste à gauche du statut** (`listViewRowRenderer`, `list/index`, zéro import `briques`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `viewFiltersAndZoomPanel` + `listView` ➔ Push GitHub*
- [ ] [Helium] **Prompt 6 (`4.2.6`)** : Câblage strictement paresseux `appEntry.ts` (`import()` `etats_personnalises`, `0` o boot), éditeur multi-instances (`elementEditorSections`, `carnetEditorAndNotice`), routage filtres/badges (`rendererHelpers`, `rendererWorkspaceCycle*`) & contrôle budget `dist/assets/index-*.js < 500 kB` — *Nouveau chat vierge ➔ `lint` + `build` + `test:guard` + tests ciblés ➔ Push GitHub*
- [ ] [Helium] **Prompt 7 (`4.2.7`)** : Modèle canonique réutilisable « Zéro Trace » (`src/__tests__/helpers/zeroTraceAssertionHelper.ts`, preuve `S1 === S0` sur les **`5` surfaces**), suite E2E `zeroTraceAndEtatsFlow.test.ts`, batterie fin de tranche (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`, `< 500 kB`) & **recette Chromium desktop `1280×800` + mobile `390×844`** — *Nouveau chat vierge ➔ Push GitHub*
- [ ] [Neon] **Prompt 8 (`N+1` unique)** : Audit complet en `6` étapes de la Tranche `4.2` & Solde officiel **`AG-09`** (`GABARITS_AUDITS.md` §1–§2) : inspection lecture seule + recette Chromium ➔ `/regles-evolutions/Audit_Etat_Situation_4_2.md` + **Porte d'arrêt Arbitrage (Étape 4)** ➔ après accord : assainissement arbitré *(micro-passes `<= 5–6` fichiers si besoin)*, solde `AG-09` + clôture `Tranche 4.2` dans `HISTORIQUE_ETAPES_AUDITS.md`, suppression rapport temporaire, synchro doc & **Étape 6 Capitalisation** — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*

---

## Rappel de Fin de Tranche `4.2`

- **Après clôture du `Prompt 8 (N+1)` :** **`Tranche 4.2`** (*Multi-instanciation `Option M1`, Brique E `etats_personnalises`, Modèle Zéro Trace `5` surfaces & Solde `AG-09`*) est close ; passer à la `Phase 8` de la tranche suivante **`4.3`** (`PLAN_ETAPE_4_DAG_TRANCHES.md`).
