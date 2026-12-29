# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 1 — Contrats, Helper pur Date principale & Moteur Récurrences (`src/contracts/workerQueries.ts` `'end_local'` + `primaryDateField` + `carnetPrimaryDateField` `0` o runtime, `src/contracts/plugins.ts` `carnetPrimaryDateField` sur `BriqueMountContext` & `ViewMountContext` `0` o runtime, création `src/compute/primaryDateMath.ts` pur défaut `'start'`/`1.A`/`3.C1`, `src/compute/recurrenceEngine.ts` `carnetPrimaryDateField` prioritaire sur `rule.anchor` dans `expandRecurrenceWindow` & `computeNextOccurrenceAfter` avec Pass-Through rétrocompatibilité, nouveau `src/__tests__/primaryDateMath.test.ts` + extension `src/__tests__/recurrenceEngine.test.ts`, enregistrés dans `package.json`).
- **Tests & Build** : `npm run lint` OK · `npm run test:guard` `15/15` OK · `npm run test:domain` OK (`10/10` + `primaryDateMath.test.ts` `5/5`, `recurrenceEngine.test.ts` `9/9`).
- **Note** : Aucune incrémentation d'`APP_VERSION` (`v2.0.0.0`).
