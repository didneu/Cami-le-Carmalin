# Planning Free Tier & Suivi d'Exécution — Correctifs #3–#5 & #6–#8

> **Référence :** [`/regles-evolutions/PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md)
> **Volume total :** `5` prompts (`2` déjà clôturés ✅ + **`3` restants** : `1×Helium` + `2×Neon`, avec `Prompt 3 (N+1)` et `Prompt 5 (N+1)` conservés séparés selon validation).
> **Règles d'exécution :** **`1` prompt = `1` nouveau chat vierge** (obligatoire pour `[Neon]` et changements de compartiment) · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` inchangée** · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt validé.

---

## Calendrier Prudent Free Tier (`1` jour · `3` prompts restants dont `2×Neon`)

### Série A — Récurrences ponctuelles, Case « Terminé » & Occurrences inactives (`#3–#5`)

- [x] [Helium] **Prompt 1** : Mode « sans récurrence » par défaut (`'none'`, `enabled: false`) & exclusion moteur des éléments inactifs — *Clôturé ✅*
- [x] [Helium] **Prompt 2** : Case « Terminé » fiable, zéro occurrence virtuelle inactive & Recette Chromium — *Clôturé ✅ (`30/12/2026`)*
- [ ] [Neon] **Prompt 3 (`N+1` unique #3–#5)** : Audit court de clôture des Prompts 1 et 2 (`GABARITS_AUDITS.md` §1–§2) + batterie complète + recette Chromium — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*

### Série B — Modales, Historique navigateur & Infobulle sélection (`#6–#8`)

- [ ] [Helium] **Prompt 4** : Fiabilisation `modalStack.ts` (sentinelle historique unique `5C`, zéro retour URL au Save `#7`), garde `pointerdown`/`mousedown` backdrop dans `modal.ts` / `confirmDialog.ts` (`#6`) & infobulle `title` + `aria-label` dynamique sur la case de sélection (`listViewRowRenderer.ts`, `fr.json`, `#8`) + batterie complète & recette Chromium — *Nouveau chat vierge (`Helium` Mode Défaut ; `Neon` uniquement si escalade) ➔ Push GitHub*
- [ ] [Neon] **Prompt 5 (`N+1` unique #6–#8)** : Audit court de clôture du Prompt 4 (`GABARITS_AUDITS.md` §1–§2) + batterie complète + recette Chromium — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*
