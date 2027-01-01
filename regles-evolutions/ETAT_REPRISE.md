# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé (`01/01/2027`)** : Gouvernance & outillage de tests **`Option 1A`** (Pyramide à 3 paliers + anti-empilement) avant `Prompt 11` :
  - **Superviseur OS (`scripts/runTestsSafe.mjs`) & `package.json`** : ajout de `--quiet` (sortie compacte 1 ligne sur succès, diagnostic intégral conservé sur échec/timeout), parallélisme borné `--concurrency=3` avec `Set` d'enfants actifs et `SIGKILL` complet de chaque groupe, et alias `npm run test:files -- <1–5 fichiers>`.
  - **Règles & `Prompt 11`** : Pyramide 3 paliers (Palier 1 `lint ➔ test:guard ➔ test:files` sur prompts `1..N`, interdiction de `npm test`/`test:ui` complet avant `Prompt N+1` ; Palier 2 correctif cœur isolé ; Palier 3 batterie complète réservée au `Prompt N+1`/`N+2`/`Audit Global`) + hygiène anti-empilement (`> 1 350` l.) dans `REGLES_PROJET.md`, `METHODOLOGIE_EVOLUTION.md`, `MEMO_EXECUTION_COURTE.md`, `REGLES_CONCEPTION_DEV.md`, `PROMPTS_ACTIFS.md` (`Prompt 11`) et `ARCHITECTURE_MAP.md`.
- **Chantier applicatif précédent (`31/12/2026`)** : Correctif réactivation récurrente `Option 2C` validé (`484/484` tests, `dist/` `463,64 kB < 500 kB`, Chromium `0` erreur).
- **Vérifications** : `npm run lint` OK · `npm run check-version` OK (`v2.0.0.0`) · `npm run test:guard` OK (`15/15`) · `npm run test:files` OK · `npm test` (`--concurrency=3 --quiet`) OK (`61/61` fichiers, `484/484` tests, `0` échec).
