# Planning Free Tier & Suivi d'Exécution — Plan Correctif Consolidé `C-1`–`C-6` (`Option A` : `84` IDs + `5` Détecteurs `§4.8` + `Prompt N+1`)

> **Référence :** [`/regles-evolutions/PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md) · **Source arbitrages :** [`/regles-evolutions/SUIVI_ECARTS_V1_V2.md`](./SUIVI_ECARTS_V1_V2.md) (`§4.7` & `§4.8`).
> **Volume total :** `18` prompts (`17` correctifs DAG + `1` seul court `Prompt 18` `N+1` unique · **`2×Hydrogen`, `7×Helium`, `9×Neon`**).
> **Règles d'exécution :** **`1` prompt = `1` nouveau chat vierge** (obligatoire pour tous les prompts `[Neon]`, changements de compartiment et `Prompt 18`) · **`APP_VERSION` = `v2.0.0.0` inchangée** · **Pyramide Palier 1 stricte sur `Prompts 1`–`17`** (`lint` ➔ `test:guard` ➔ `test:files -- <1–5 fichiers>` ; zéro `npm test` ni `test:ui` complet avant `Prompt 18`) · Push GitHub après chaque prompt validé.

---

## Calendrier Prudent Free Tier (`5` jours · `3–4` prompts/jour)

### Jour 1 — Garde-fous `§4.8`, Contrats `Q17`, Moteurs `compute/` & Magasin `data-engine/` (`4` prompts)

- [ ] [Helium] **Prompt 1** : Garde-fous mécaniques `G-1`–`G-4` (`§4.8`), Tokens CSS (`C4-8`) & Garde `*PROMPTS_ACTIFS.md` (`C6-5`) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*
- [ ] [Neon] **Prompt 2** : Extension générique des Contrats `0` o (`Q17`, `C1-17`, `C2-14`, `C3-15`, `C4-18`), RPC, Configs & `i18n` Socle — *Nouveau chat vierge (`Neon` Mode Max) ➔ Push GitHub*
- [ ] [Helium] **Prompt 3** : Moteurs purs `src/compute/` — Fériés/Congés (`Q16`), Recherche (`Q12`), `Critique` V1 (`Q14`) & Récurrences (`C1-11`, `C1-10`) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*
- [ ] [Neon] **Prompt 4** : Magasin `src/data-engine/` — Pré-scission `recordsRepository.ts`, Agrégats sans plafond `80`, Parité SQL/RAM, Multi-tri & Brouillons uniques — *Nouveau chat vierge (`Neon` Mode Max) ➔ Push GitHub*

### Jour 2 — Micro-Noyau `kernel/`, Sauvegarde `.zip`, Synchro Drive/SAF & Briques `#1` (`4` prompts)

- [ ] [Neon] **Prompt 5** : Micro-Noyau `src/kernel/` — WBS strict (`C1-2`–`C1-5`), Récurrences `Q9`/`§5.1` (`C6-1`, `C1-10`), Zéro Trace (`C1-16`, `C1-17`) & PWA (`C5-10`) — *Nouveau chat vierge (`Neon` Mode Max) ➔ Push GitHub*
- [ ] [Neon] **Prompt 6** : Sauvegarde `.zip` complète, Restauration sécurisée & Couche CSV humaine (`C5-1`, `C5-2`, `C5-3`, `C5-12`, `C6-1` CSV) — *Nouveau chat vierge (`Neon` Mode Max) ➔ Push GitHub*
- [ ] [Neon] **Prompt 7** : Synchro Google Drive, Dossier local / SAF & Profils Appareil (`C5-4`, `C5-5`, `C5-6`, `C5-7`) — *Nouveau chat vierge (`Neon` Mode Max) ➔ Push GitHub*
- [ ] [Helium] **Prompt 8** : Briques `#1` — `recurrences` (`C1-11`, `C1-17` résumés paresseux), `priorites` (`Q14`, `C3-9`, `C3-13`), `durees` (`C3-11`, `C3-13`) & `categories` `Option M1` (`C3-14`) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*

### Jour 3 — Briques `capacite`/`dedup`/`entities`, En-tête `Option M1` & Modales 1–4 (`4` prompts)

- [ ] [Helium] **Prompt 9** : Briques `planification-capacite` (`Q15`, `Q16`, `C3-10`, `C4-13`), `deduplication` & `interactive-entities` (`C5-16`, `C5-17`) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*
- [ ] [Hydrogen] **Prompt 10** : En-tête `Option M1` (`C2-1`–`C2-3`, `C2-7`, `C2-8`, `C1-15`), Barre fixe (`C2-4`, `C2-9`), Progression (`Q7`/`C4-9`) & Clay 3D (`C4-6`, `C2-11`) — *Nouveau chat vierge (`Hydrogen` Mode Défaut) ➔ Push GitHub*
- [ ] [Helium] **Prompt 11** : Modales 1, 2 & 4 — Frontière Global/Appareil (`Q20`), Masquage non livré (`Q19`), Profils (`C4-7`), Diagnostic PWA (`Q22`) & CRUD Catalogues (`C4-3`, `C4-4`) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*
- [ ] [Helium] **Prompt 12** : Modale 3, Jours fériés/congés (`Q16`), Ponts `shellModalsBridge` & `templateRegistry` (`C4-1`, `C4-3`, `C4-5`, `C4-6`, `C4-12`–`C4-15`, `C4-18`) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*

### Jour 4 — Éditeur, Filtres/Hub/Print & Vue Liste 58 Templates (`3` prompts)

- [ ] [Neon] **Prompt 13** : Éditeur 6 gabarits, Montage réel Briques `#1`, Brouillons uniques & Dictée vocale (`C3-3`–`C3-6`, `C3-11`, `C3-13`, `C3-14`, `C3-16`, `C1-6`, `C1-7`, `C5-14`, `C6-1`) — *Nouveau chat vierge (`Neon` Mode Max) ➔ Push GitHub*
- [ ] [Hydrogen] **Prompt 14** : Panneau Filtres & Tris V1 (`Q12`, `Q13`), 1er lancement/Hub (`C3-17`, `C4-10`), `@media print` (`C5-8`) & Mode d'emploi (`Q21`/`C5-9`) — *Nouveau chat vierge (`Hydrogen` Mode Défaut) ➔ Push GitHub*
- [ ] [Helium] **Prompt 15** : Vue Liste générique 58 Templates, Repliage, DnD, Corbeille & Entités (`C1-8`, `C2-6`, `C2-7`, `C2-9`–`C2-14`, `Q14`/`C3-9`, `C4-2`, `C5-13`) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*

### Jour 5 — Coutures `UniversalRenderer`, Verrouillage `G-5` & Audit `Prompt N+1` unique (`3` prompts)

- [ ] [Neon] **Prompt 16** : Couture Actions, WBS, Compteur V1 `#header-total-elements` (`Q5`), Barre fixe (`Q1`) & Lazy `shareChannels` (`C1-1`–`C1-9`, `C1-16`, `C3-1`, `C3-2`, `C5-15`) — *Nouveau chat vierge (`Neon` Mode Max) ➔ Push GitHub*
- [ ] [Neon] **Prompt 17** : Couture Cycle/Hôte, `toggle_expand_all` (`Q4`), Capacité (`Q15`), Verrouillage `G-5` + `G-4` & `RECETTE_UTILISATEUR.md` (`C6-3`, `C6-5`) — *Nouveau chat vierge (`Neon` Mode Max) ➔ Push GitHub*
- [ ] [Neon] **Prompt 18** : Audit complet & Assainissement du Plan Correctif Consolidé `C-1`–`C-6` (`Prompt N+1` unique — Batterie Palier 3, `dist/`, Recette Chromium `1280×800` & `390×844` & Clôture) — *Nouveau chat vierge (`Neon` Mode Max) ➔ Arbitrage & Push GitHub*
