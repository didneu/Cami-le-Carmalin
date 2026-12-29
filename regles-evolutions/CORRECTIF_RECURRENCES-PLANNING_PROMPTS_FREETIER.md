# Planning Free Tier & Suivi d'Exécution — Correctif Récurrences Multi-Dates & Projection

> **Référence :** [`./CORRECTIF_RECURRENCES-PROMPTS_ACTIFS.md`](./CORRECTIF_RECURRENCES-PROMPTS_ACTIFS.md)
> **Volume :** `4` prompts au total (`3` prompts de code/tests courts + `1` seul court `Prompt 4 (N+1)` unique `[Neon]`) — `2×Neon`, `2×Helium`.
> **Règles d'exécution :** **`1` prompt = `1` nouveau chat vierge** · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` inchangée** · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt validé.
> **Note :** Planning dédié préservant intact [`./PLANNING_PROMPTS_FREETIER.md`](./PLANNING_PROMPTS_FREETIER.md) (`Tranche 4.2`).

---

## Calendrier Prudent Free Tier (`1` jour · `4` prompts)

### Jour 1 — Correctif complet Récurrences Multi-Dates & Projection + Audit `N+1` (`4` prompts : `2×Neon`, `2×Helium`)

- [ ] [Neon] **Prompt 1** : Ancrage multi-dates partagé (`resolveRecurrenceAnchorIso`, contrats `RecurrenceAnchorKey` `0` o) + projection depuis la date de l'élément (passé + à venir + récurrences annuelles/futures + garde-fou `400` préservant le futur) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ `lint` + `test:guard` + tests ciblés ➔ Push GitHub*
- [ ] [Helium] **Prompt 2** : Scission préventive `src/briques/recurrences/index.ts` ➔ `recurrenceAnchorUi.ts`, sélecteur dynamique des libellés de dates de l'élément/Carnet (présélection la plus probable), synchronisation `byMonthDay`/`byWeekdays`, blocage récurrence sans date & sauvegarde non destructive de `startLocal`/`endLocal` — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ `lint` + `test:guard` + tests ciblés ➔ Push GitHub*
- [ ] [Helium] **Prompt 3** : Finitions Vue Liste & barre d'outils (`listCompletionHelpers`, limite SQL `> 50`, état `pressed` dans le menu débordement `…`, cohérence WBS replié) + batterie complète (`lint`, `npm test`, `check-version`, `build`, `test:guard`) + **recette Chromium desktop `1280×800` & mobile `390×844`** — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*
- [ ] [Neon] **Prompt 4 (`N+1` unique)** : Audit de clôture en `6` étapes (`GABARITS_AUDITS.md §1`) sur le correctif Récurrences Multi-Dates & Projection + Porte d'arrêt Arbitrage + Capitalisation — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*

---

## Rappel de Clôture

- **Après clôture du `Prompt 4 (N+1)` :** le correctif Récurrences Multi-Dates & Projection est clos ; reprendre ensuite la suite **`Tranche 4.2`** dans [`./PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md) et [`./PLANNING_PROMPTS_FREETIER.md`](./PLANNING_PROMPTS_FREETIER.md).
