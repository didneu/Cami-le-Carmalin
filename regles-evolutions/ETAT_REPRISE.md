# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 3 — Cycle de vie récurrences, occurrences virtuelles & exceptions (modèle v1 strict) + Protection WBS stricte des parents (`31/12/2026`) :
  - Complétion d'un maître récurrent actif en `1 Undo` (`commandBusRecurrenceHelpers.ts`) : création de l'historique `termine` conservant `facets.recurrences`, avance du maître sur la prochaine échéance active (saut des exceptions existantes, liens préservés, ou clôture si limite atteinte) et rattrapage *taratata* (`occ 0` legacy sans doublon, maître toujours en 1ʳᵉ ligne).
  - Projection virtuelle strictement conditionnée au maître actif affiché (`listRecurrenceProjection.ts`) : zéro occurrence si maître inactif, masqué ou filtré.
  - Occurrences virtuelles non cochables, non sélectionnables et renvoyant vers le maître (`listViewRowRenderer.ts`, `listViewRowDetails.ts`, `views/list/index.ts`, `rendererWorkspaceCycle*.ts`, `rendererShellActions.ts`).
  - Exceptions créées uniquement par DnD d'occurrence virtuelle vers une autre date (`listViewDragAndDrop.ts`, `recurrenceExceptionDndHelpers.ts`, `commands.ts`) : même date ➔ 0 exception ; autre date ➔ exception autonome (`enabled: false`, `isException: true`) en `1 Undo` ; rationalisation `J1→J2→J3` (`originDate = J1`) et réabsorption `J1→J2→J1` non modifiée (`reabsorbRecordId`, `1 Undo`, 0 Corbeille).
  - Protection WBS stricte (`listCompletionHelpers.ts`, `commandBus*.ts`, `fr.json`) : suppression de `parent_only` dans la modale et blocage `CommandBus` (`VALIDATION_ERROR` + `4B`) sur clôture/archivage/corbeille d'un parent seul ayant des descendants actifs.
- **Tests & Build** : `npm run lint` OK · `npm run build` OK (`index-*.js` `457.54 kB` `< 500 kB`) · `npm run check-version` OK (`v2.0.0.0`) · `npm run test:guard` OK (`15/15`) · suites ciblées (`commandBusAndUndo`, `listCountersDoneRecurrencesFlow`, `recurrenceLifecycleAndWbsGuard`, `listView`, `carnet1CoreFlow`, `i18nAndDictionary`) = `56/56` OK · recette Chromium (`0` erreur console).
- **Recette & notes** : Tous les modules modifiés/créés `<= 21 Ko` (cible `<= 22 Ko`, plafond `26 Ko`), `APP_VERSION` = `v2.0.0.0` inchangée.
