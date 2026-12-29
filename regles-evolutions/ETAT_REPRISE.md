# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 3 — Finitions Vue Liste, barre d'outils & recette Chromium (`src/renderer/listCompletionHelpers.ts` résolution paresseuse `resolveRecurrenceAnchorIso` à la complétion d'un élément récurrent, `src/renderer/rendererWorkspaceCycleHelpers.ts` limite SQL relevée à `Math.max(pageLimit, 500)` lorsque `recurrences` est actif, `src/ui-kit/headerOptionM1{,Helpers}.ts` transmission de `pressed` (`aria-pressed` + `.cami-toolbar-action--active`) dans le menu débordement mobile `…`, `src/views/list/{listViewWbsHelpers,listViewRowRenderer,index}.ts` cohérence `childCount` réel et masquage du compteur d'occurrences inaccessibles sous un parent WBS replié), extension `Flux 8` & `Flux 9` dans `src/__tests__/listCountersDoneRecurrencesFlow.test.ts` (`8/8`).
- **Tests & Build** : `npm run lint` OK · `npm test` `54/54` fichiers · `414/414` tests · `npm run check-version` `v2.0.0.0` OK · `npm run build` OK (`dist/assets/index-0iJfrK7b.js` `476,43 kB < 500 kB`) · `npm run test:guard` `15/15` · recette Chromium desktop `1280×800` + mobile `390×844` (`0` erreur console, persistance vérifiée).
- **Note** : Aucune incrémentation d'`APP_VERSION` (`v2.0.0.0`).
