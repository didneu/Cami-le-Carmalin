# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Prompt 2 — Scission préventive de la brique Récurrences (`src/briques/recurrences/recurrenceAnchorUi.ts` `19,8 Ko`, `index.ts` `20,2 Ko` / `19,7 KiB`, `recurrenceHelpers.ts` `17,4 Ko`), sélecteur dynamique multi-dates (natifs `due`/`start`/`end` + champs personnalisés `date`/`datetime` du Carnet avec repère `DD/MM/YYYY`, présélection de la seule date renseignée sinon priorité du Carnet), synchronisation live `byMonthDay`/`byWeekdays` sans écraser les choix manuels, blocage de récurrence sans date de base valide (erreur explicite dans la brique et l'éditeur), alignement pur de `src/i18n/recurrenceSummary.ts` avec `resolveRecurrenceAnchorIso` (parité testée, zéro import `compute` depuis `i18n`), clés `fr.json` ajoutées, initialisation `defaultTimeMode` dans `createEmptyEditorDraft` et bascule automatique `effectiveTimeMode` (`date_only` ou `floating`) pour ne jamais effacer silencieusement `startLocal`/`endLocal`.
- **Tests & Build** : `npm run lint` OK · `npm run test:guard` `15/15` · tests ciblés (`briquesCategoriesRecurrences` `7/7`, `recurrenceV2SummariesAndAnchor` `6/6`, `elementEditorModal` `10/10`) `23/23` passés.
- **Note** : Aucune incrémentation d'`APP_VERSION` (`v2.0.0.0`).
