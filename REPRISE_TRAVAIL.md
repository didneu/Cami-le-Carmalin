# Point de Reprise Automatique (Anti-Interruption)

- **STATUT :** `INACTIF`
- **TÂCHE EN COURS :** Aucune (Phases 1A et 1B verrouillées, en attente du lancement de la Phase 1C).
- **ÉTAPES ACCOMPLIES [x] :**
  - [x] Déplacement de l'ancien `src/` (84 fichiers) et de l'ancien `index.html` vers `/reference_historique_v1/`.
  - [x] Archivage des anciens prompts et configuration (`Module-Etats-personalisés-Nouveaux_Prompts.md`, `Invitations-agenda-ICS-Nouveaux_Prompts.md`, `firebase-applet-config.json`).
  - [x] Exclusion de `/reference_historique_v1/` dans `tsconfig.json` et `vite.config.ts`.
  - [x] Coquille neutre compilable (`index.html < 150` l., `src/appEntry.ts`, `src/__tests__/appShell.test.ts`).
  - [x] Mise à jour de l'identité : `v2.0.0.0`, `metadata.json` ("Cami le Carmalin"), `manifest.webmanifest`, `package.json`, `README.md`, `scripts/syncVersion.ts`.
  - [x] Build PWA autonome vérifié et tests passés avec succès.
- **ÉTAPES RESTANTES À REPRENDRE [>] :**
  - [>] Étape 1 : Phase 1C (`Étape 1b`) — Protocole d'adaptation des règles (sous accord explicite du développeur).
