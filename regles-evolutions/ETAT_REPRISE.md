# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé (`02/01/2027`)** : **`Prompt 9`** (`planification-capacite`, `deduplication`, `interactive-entities`) + alignement `Q9 Option 2` du Scénario C (`carnet1CoreFlow.test.ts`) :
  - **`planification-capacite` (`Q15`, `Q16`, `C3-10`, `C4-13`)** : source unique `briqueConfigs['planification-capacite']` + `businessDaysConfig` (`nonWorkingDays`, `holidays`, `leaveDates`) ; ancrage `primaryDateField` (`custom:*` inclus) ; report **100 % manuel** 2 modes (`spread_business_days` / `all_today`) via `dispatchBatch` (`1 Undo`) + `onAutoReportApplied`.
  - **`deduplication` (`C5-16`)** : `computeRecordComparisonRows` générique 58 Templates (`facets.custom`, `priorityCode` masqué hors `priorites`) + garde WBS `countActiveDescendants` dans `keepOnlyOneDuplicate` (zéro cascade silencieuse).
  - **`interactive-entities` (`C5-16`, `C5-17`)** : `addContactToDirectory` aligné sur `primaryEmail`/`primaryMobile` (`person_physical`) et `genericEmail`/`switchboardPhone` (`person_legal`), `hlcUpdated: ''`, `fieldHlc: {}`, `schemaVersion: 1`, hook `clearClipboardOnVaultLock` exposé (`E.6`).
  - **Tests** : `briquePlanificationCapacite.test.ts`, `briqueDeduplication.test.ts`, `briqueInteractiveEntities.test.ts` enrichis ; `carnet1CoreFlow.test.ts` Scénario C aligné sur `Q9 Option 2` (`occIdx: 0`, clone historique + avance maître, `detach_recurrence` O(1) + bloc capacité).
- **Prochaine étape** : **`Prompt 10`** *(suivant dans `/regles-evolutions/PROMPTS_ACTIFS.md`)*.
- **Vérifications (`Palier 1`)** : `npm run lint` OK · `npm run test:guard` OK (`3/3`, `23/23`) · `npm run test:files` (`carnet1CoreFlow` + 3 suites briques) OK · `0` import croisé · `0` `entities-dir`/`workingDays`/`nonWorkingDates`.
