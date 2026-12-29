# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 4 — Préférence Carnet en Modale 3 (`primaryDateField: RecurrenceAnchorKey` dans `modalCarnetTypes.ts`, `<select>` accessible dynamique `date`/`datetime` avec retrait `readOnly` et fallback `'start'` sur suppression dans `modalCarnetBaseTabs.ts` + normalisation à l'ouverture dans `modalsCarnetAndShared.ts`), option de tri `'primary_date'` par défaut dans `viewFiltersTypes.ts` (`DEFAULT_VIEW_FILTERS.sortBy === 'primary_date'`), `viewFiltersAndZoomPanel.ts`, `viewFiltersSections.ts`, `SORT_FIELD_MAP` (`rendererHelpers.ts`), et persistance `Pass-Through` via `normalizePrimaryDateField` dans `shellCarnetSettingsMapper.ts` (tests étendus dans `scopeModals.test.ts`, `viewFiltersAndZoomPanel.test.ts` et `universalRenderer.test.ts`).
- **Tests & Build** : `npm run lint` OK · `npm run build` OK (`index-*.js` `479.18 kB` < `500 kB`) · `npm run test:guard` `15/15` OK · `npm run test:ui` `205/205` OK · `npm run check-version` OK (`v2.0.0.0`).
- **Note** : Aucune incrémentation d'`APP_VERSION` (`v2.0.0.0`).

