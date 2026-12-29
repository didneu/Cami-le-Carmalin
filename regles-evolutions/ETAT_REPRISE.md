# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 2 — Tri SQL/RAM (`end_local`, `critique_dynamic` `3.C1`) & `CommandBus` Récurrences (`src/data-engine/recordsQueryEngine.ts` tri `'end_local'` nulls en fin + `critique_dynamic` SQL `start`/`due`/`end` & pré-filtre sur-approximatif `custom:*`, `src/data-engine/recordsQueryRamHelpers.ts` passe RAM exacte via `primaryDateMath.ts`, `src/kernel/commandBusHelpers.ts` `execRecurrenceStep` lisant `space.payload.primaryDateField` et décalant `start`/`due`/`end`/`facets.custom[fieldId]` avec heure et facettes préservées, découplage `primaryDateMath.ts` ➔ `recurrenceMath.ts` préservant le chunk paresseux `recurrenceEngine`, allowlist DAG `architectureGuard.test.ts`, extensions `storageRepositories.test.ts` & `commandBusAndUndo.test.ts`).
- **Tests & Build** : `npm run lint` OK · `npm run build` OK (`index-*.js` `477.88 kB` < `500 kB`) · `npm run test:guard` `15/15` OK · `npm run test:storage` `95/95` OK · `npm run test:kernel` `36/36` OK · `npm run test:domain` `74/74` OK.
- **Note** : Aucune incrémentation d'`APP_VERSION` (`v2.0.0.0`).
