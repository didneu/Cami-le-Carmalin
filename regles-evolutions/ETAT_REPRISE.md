# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 1 — Ancrage multi-dates partagé (`RecurrenceAnchorKey`, `resolveRecurrenceAnchorIso` dans `recurrenceMath.ts` avec défaut unique `'due'`, support `'start'` / `'end'` / `'custom:<key>'`) & projection récurrences passé + à venir dans `recurrenceEngine.ts` et `listRecurrenceProjection.ts` (départ `anchorIso`, horizon `>= 3` occurrences futures pour annuelles/futures/intervalles longs, plafond `400` conservant les occurrences récentes et futures, report de date personnalisée décalée sur `virtualRecord.facets`, priorité stricte du filtre `dateRange`).
- **Tests & Build** : `npm run lint` OK · `npm run build` OK (`dist/assets/index-4sF2dfrQ.js` `475.75 kB < 500 kB`, `recurrenceMath` `5.30 kB` & `recurrenceEngine` `5.64 kB` paresseux) · `npm run check-version` OK (`v2.0.0.0`) · `npm run test:guard` `15/15` · tests ciblés (`contractsZeroRuntime`, `recurrenceEngine`, `listCountersDoneRecurrencesFlow`, `recurrenceV2SummariesAndAnchor`, `briquesCategoriesRecurrences`, `computeWorker`) `35/35` passés.
- **Note** : Modification purement logique (`contracts` / `compute` / `renderer` projection, sans changement UI/CSS).
