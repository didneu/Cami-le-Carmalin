# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 6 — Vue Liste `2.B1`, Couleurs `1.A`, Tri principal & Recette Chromium (résolution `sortBy === 'primary_date'` vers `start_local`/`due_local`/`end_local`/`facet:custom.*` et filtre `critique_dynamic` `3.C1` dans `rendererHelpers.ts`, `workspaceViewBuilder.ts`, `workspaceRecordsList.ts` et `listRecurrenceProjection.ts` ; scission préventive de `rendererWorkspaceCycleHelpers.ts` et transmission de `carnetPrimaryDateField` à la Vue Liste ; nouveau helper `src/views/list/listViewPrimaryDateHelpers.ts`, ordre `2.B1` et tons `1.A` `data-row-tone` avec framboise `overdue` et non-duplication dans `listViewRowRenderer.ts` + alignement mobile dans `src/theme/base.css` ; tests étendus dans `listView.test.ts` et `listCountersDoneRecurrencesFlow.test.ts` Flux 11).
- **Tests & Build** : `npm run lint` OK · `npm test` `55/55` suites · `428/428` tests OK · `npm run check-version` OK (`v2.0.0.0`) · `npm run build` OK (`dist/assets/index-*.js` = `482.49 kB < 500 kB`) · `npm run test:guard` `15/15` OK · recette Chromium `1280×800` & `390×844` (`0` erreur console, Modale 3 défaut `Date de début` ➔ bascule `Échéance` persistée après reload, ordre `2.B1`, tons `1.A` dont `overdue` framboise, `0` sélecteur d'ancrage dans l'éditeur de récurrence).
- **Note** : Aucune incrémentation d'`APP_VERSION` (`v2.0.0.0`).

