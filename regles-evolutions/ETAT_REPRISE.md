# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 3 — Thème 4 palettes (`--cami-overdue-*` framboise, 1.A, B1) & `i18n` (`src/theme/tokens.css` tokens Rose/Magenta framboise `--cami-overdue-fg`, `--cami-overdue-border`, `--cami-overdue-bg` sur les 4 thèmes `dark`, `forest`, `light`, `leger`, `src/theme/base.css` bordure gauche 4px solid `.cami-list-row` + cellule `.cami-list-primary-date` tabular-nums et sélecteurs `[data-row-tone="..."]` pour les 12 tons `1.A` avec responsive `<= 640px` et `@media print`, `src/i18n/fr.json` clés Modale 3 champ/options/aide, filtre de tri, mention lecture seule + alerte date vide Récurrences et aria-labels Vue Liste, `src/i18n/recurrenceSummary.ts` acceptant `carnetPrimaryDateField` défaut `'start'` sans import `compute/`, extensions de tests `recurrenceV2SummariesAndAnchor.test.ts`, `themeAndZoom.test.ts` et `i18nAndDictionary.test.ts`).
- **Tests & Build** : `npm run lint` OK · `npm run build` OK (`index-*.js` `478.96 kB` < `500 kB`) · `npm run test:guard` `15/15` OK · `npm run test:domain` `74/74` OK · `npm run test:ui` `204/204` OK · `npm run check-version` OK (`v2.0.0.0`).
- **Note** : Aucune incrémentation d'`APP_VERSION` (`v2.0.0.0`).

