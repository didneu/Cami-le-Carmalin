# Planning Free Tier & Suivi d'Exécution — Date principale du Carnet, Tri, Couleurs 1.A & Récurrences

> **Référence :** [`/regles-evolutions/PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md)
> **Volume :** `7` prompts au total (`6` prompts de code/tests courts + `1` seul court `Prompt 7 (N+1)` unique `[Neon]`) — `3×Neon`, `3×Helium`, `1×Flash`.
> **Arbitrages verrouillés :** Défaut `'start'` (*Date de début*) · `1.A` Couleurs priorités + **Rose/Magenta framboise** pour `En retard` (précédence `supprime > termine > archivable > virtual > overdue > priorité`, bordures gauches assorties) · `2.B1` Ordre de ligne Vue Liste · `3.C1` Priorité dynamique `Critique` sur `primaryDateField`.
> **Règles d'exécution :** **`1` prompt = `1` nouveau chat vierge** · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` inchangée** · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt validé.

---

## Calendrier Prudent Free Tier (`2` jours · `3–4` prompts/j)

### Jour 1 — Socle Domaine, SQL/RAM, CommandBus, Thème framboise & Modale 3 (`4` prompts : `1×Neon`, `2×Helium`, `1×Flash`)

- [ ] [Helium] **Prompt 1** : Contrats (`workerQueries.ts`, `plugins.ts`), helper pur `src/compute/primaryDateMath.ts` (défaut `'start'`, tons `1.A`, priorité dynamique `3.C1`) & `recurrenceEngine.ts` — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:domain` ➔ Push GitHub*
- [ ] [Neon] **Prompt 2** : Tri SQL/RAM (`end_local`, `critique_dynamic` `3.C1` y compris `custom:*`) dans `recordsQueryEngine.ts` / `recordsQueryRamHelpers.ts` & `CommandBus` (`execRecurrenceStep` multi-champs) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ `lint` + `test:guard` + `test:storage` + `test:kernel` ➔ Push GitHub*
- [ ] [Flash] **Prompt 3** : Thème `4` palettes (`tokens.css` `--cami-overdue-*` **Rose/Magenta framboise**, `base.css` bordures gauches `1.A` + cellule `.cami-list-primary-date` `2.B1`) & `i18n` (`fr.json`, `recurrenceSummary.ts`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:domain` ➔ Push GitHub*
- [ ] [Helium] **Prompt 4** : Modale 3 (`modalCarnetTypes.ts`, `modalCarnetBaseTabs.ts` préférence `primaryDateField`), Filtres (`viewFiltersTypes.ts`, `viewFiltersSections.ts` tri par défaut `'primary_date'`) & `shellCarnetSettingsMapper.ts` — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:ui` ➔ Push GitHub*

### Jour 2 — Brique Récurrences sans choix par élément, Vue Liste `2.B1`/`1.A` + Recette Chromium & Audit `N+1` (`3` prompts : `1×Helium`, `2×Neon`)

- [ ] [Helium] **Prompt 5** : Récurrences pilotées par le Carnet (`carnetEditorAndNotice.ts`, `listRecurrenceProjection.ts`, `listCompletionHelpers.ts`, `briques/recurrences/{index,recurrenceAnchorUi}.ts` — retrait du `<select>` par élément) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:ui` ➔ Push GitHub*
- [ ] [Neon] **Prompt 6** : Vue Liste `2.B1` & couleurs `1.A` (`workspaceViewBuilder.ts`, `rendererWorkspaceCycleHelpers.ts`, `views/list/{index,listViewRowRenderer}.ts` + scission préventive si `> 22 Ko`), batterie complète (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`) & **recette Chromium desktop `1280×800` + mobile `390×844`** — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*
- [ ] [Neon] **Prompt 7 (`N+1` unique)** : Audit complet en `6` étapes de la série Date principale du Carnet (`GABARITS_AUDITS.md` §1–§2) : inspection lecture seule + recette Chromium ➔ `/regles-evolutions/Audit_Etat_Situation_Date_Principale_Carnet.md` + **Porte d'arrêt Arbitrage (Étape 4)** ➔ après accord : assainissement arbitré, consolidation `HISTORIQUE_ETAPES_AUDITS.md`, suppression rapport temporaire, synchro doc & **Étape 6 Capitalisation** — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*
