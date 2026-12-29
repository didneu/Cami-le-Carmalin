# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 5 — Récurrences pilotées par le Carnet & retrait du sélecteur par élément (`carnetPrimaryDateField` transmis par `carnetEditorAndNotice.ts`, `listRecurrenceProjection.ts` + `rendererWorkspaceCycleHelpers.ts`, `listCompletionHelpers.ts` ; retrait de `select[name="anchor"]` dans `recurrenceAnchorUi.ts` & `recurrences/index.ts`, remplacé par la mention lecture seule `brique.recurrences.anchor_readonly_carnet`, alerte pédagogique `4B` `brique.recurrences.anchor_empty_warning` et alignement de la règle enregistrée sur le Carnet ; tests mis à jour et étendus dans `briquesCategoriesRecurrences.test.ts`, `recurrenceV2SummariesAndAnchor.test.ts`, `elementEditorModal.test.ts` et `listCountersDoneRecurrencesFlow.test.ts` Flux 10).
- **Tests & Build** : `npm run lint` OK · `npm run test:guard` `15/15` OK · `npm run test:ui` `206/206` OK · ciblés `recurrence*`/`briquesCategoriesRecurrences` `24/24` OK · version inchangée (`v2.0.0.0`).
- **Note** : Aucune incrémentation d'`APP_VERSION` (`v2.0.0.0`).

