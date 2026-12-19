# Point de Reprise Automatique (Anti-Interruption)

- **STATUT :** `EN_COURS`
- **PÉRIMÈTRE CODE AUTORISÉ :** Diagnostic sécurisé puis finalisation de l'Étape 5 de `/regles-evolutions/Audit_Etat_Situation_Tranche_3_3.md` (`v2.0.0.0` inchangée — ne pas incrémenter `APP_VERSION`).
- **CONTEXTE DISQUE (`19/12/2026`) :** La session précédente d'assainissement Tranche `3.3` a déjà créé `src/kernel/commandBusHelpers.ts` + `src/renderer/workspaceViewBuilder.ts` et modifié `25` fichiers avant interruption.
- **ÉTAPES :**
  - `[x]` Dispositif anti-gel en 7 couches installé & vérifié (`scripts/runTestsSafe.mjs`, `package.json`, gardes boucles/harnais, `architectureGuard.test.ts`, `REGLES_EVOLUTIONS.md §2.10.1`, `REGLES_CONCEPTION_DEV.md §6`, `ARCHITECTURE_MAP.md`, `REGLE_SYSTEME_AI_STUDIO.md`).
  - `[>]` **Passe 1 (Diagnostic sécurisé en nouveau chat vierge `Neon` — lecture seule d'abord) :** exécuter `timeout -k 3 45 npm run lint` puis `timeout -k 3 130 npm test` (supervisé par `scripts/runTestsSafe.mjs`) pour identifier immédiatement tout fichier en échec ou en timeout (`124`) parmi les modifications Tranche `3.3`.
  - `[ ]` **Passe 2 (Correctifs résiduels bornés si besoin) :** corriger par micro-passes `<= 6` fichiers (disjoncteur STOP `<= 2` tentatives sur un même blocage) puis revérifier `lint` + `npm test`.
  - `[ ]` **Passe 3 (Clôture Tranche `3.3`) :** `timeout -k 3 30 npm run check-version`, `timeout -k 3 60 npm run build`, recette Chromium bornée (`timeout -k 3 25 playwright-cli ...` + `playwright-cli close-all`, max 2 cycles), passage de `Audit_Etat_Situation_Tranche_3_3.md` à `✅ APPLIQUÉ`, synchro `D.1`–`D.4`, et remise de `/REPRISE_TRAVAIL.md` à `INACTIF`.
