# Point de Reprise Automatique (Anti-Interruption)

- **STATUT :** `EN_COURS`
- **CHANTIER ACTIF (`19/12/2026`, `v2.0.0.0` inchangée) :** **Assainissement fin d'Étape 3 — Option D (`Option A + 1A + 2A`, `/regles-evolutions/Audit_Etat_Situation_Etape_3.md`)** :
  - `[x] Passe D1/3` — `DataEngine`, `Compute`, `Kernel` & garde-fou (`P0.1` repli Worker, `P0.4` bornes `queryAllRecords`/`collectSubtree`/WBS, `P1.4` rejet immédiat `WORKER_CRASHED`, `P1.5` reset `cachedDeviceId`/`hlcClock`, `P1.6` purge `sync_journal` sur `full_replace`, `P2.4` révocation différée `Blob URL` dans `crashGuard`, `P2.5` garde anti-`while (true)` + tests unitaires `lint`/`guard`/`storage`/`kernel`/`domain` verts).
  - `[>] Passe D2/3` — `Theme/Print`, `i18n`, `UI-Kit`, `Renderer`, `appEntry.ts`, `public/icon.svg` (`2A`) & `.gitignore` (nouveau chat vierge `Helium` après Push GitHub).
  - `[ ] Passe D3/3` — Recette navigateur réelle `dist/` (4 modes dont `@media print` A4), passage de `Audit_Etat_Situation_Etape_3.md` à `✅ APPLIQUÉ` et clôture documentaire `D.1`–`D.2`.
- **AUTORISATION CODE :** Exécution des micro-passes `D1/3` à `D3/3` validée par l'arbitrage `Option D (Option A + 1A + 2A)` (`APP_VERSION` inchangée à `v2.0.0.0`).
