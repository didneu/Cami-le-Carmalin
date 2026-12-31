# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 4 — Éditeur de récurrences avancées V1 (brique `recurrences` & réglages jours ouvrés/fériés du Carnet) (`31/12/2026`) :
  - Scission sans cycle de la brique `recurrences` (`index.ts` `18,1 Ko`, `recurrenceAdvancedFieldsUi.ts` `11,8 Ko`, `recurrenceActions.ts` `3,8 Ko`, `recurrenceAnchorUi.ts` `20,9 Ko`, `recurrenceHelpers.ts` `21,0 Ko`) et retrait des boutons obsolètes d'occurrence virtuelle (*« Terminer l'occurrence »* / *« Détacher l'occurrence »*).
  - Champs avancés v1 éditables, validés défensivement et persistés dans `facets.recurrences.rule` : `occurrencesPerDay` (`1..12`), mode mensuel `multi_weeks` (`1ʳᵉ`, `2ᵉ`, `3ᵉ`, `4ᵉ`, `Dernière` + jours/semaine), sélecteur annuel `byMonths` (`Janv.`..`Déc.`) combinable avec jour fixe ou multi-semaines, et aperçu live via `formatRecurrenceHumanSummary` tenant compte de `businessDaysConfig`.
  - Modale 3 (*Réglages du Carnet*) enrichie de `modalCarnetBusinessDaysSection.ts` (`7,0 Ko`) : choix des jours chômés (défaut sam/dim) et ajout/retrait de jours fériés `YYYY-MM-DD` avec validation stricte des dates réelles et anti-doublon ; persistance dans `space.payload.businessDaysConfig` (`shellCarnetSettingsMapper.ts`) et propagation dans `listRecurrenceProjection.ts` et `commandBusRecurrenceHelpers.ts`.
  - Styles responsives (`src/theme/base.css`, tokens `--cami-*`) et clés `i18n` françaises (`src/i18n/fr.json`).
- **Tests & Build** : `npm run lint` OK · `npm run build` OK (`index-MS8233d6.js` `461.07 kB` `< 500 kB`, gzip `138.67 kB`) · `npm run check-version` OK (`v2.0.0.0`) · `npm run test:guard` OK (`15/15`, 0 cycle DAG, 0 compaction) · suites ciblées Prompt 4 (`recurrenceV2SummariesAndAnchor` `11/11`, `scopeModals` `14/14`, `carnet1CoreFlow` `7/7`) = `32/32` OK.
- **Note hors périmètre** : `briquesCategoriesRecurrences.test.ts:322` (pré-existant Prompt 2/3, non inclus dans la liste Prompt 4) échoue car le maître de test a `statusCode: 'en_attente'` alors que le moteur v1 exige `'active'`.
- **Volumétrie & version** : `src/briques/recurrences/index.ts` `18 091` o (`<= 18 Ko`), tous fichiers modifiés/créés `<= 21,5 Ko` (cible `<= 22 Ko`, plafond `26 Ko`), `APP_VERSION` = `v2.0.0.0` inchangée.
