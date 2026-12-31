# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé (`31/12/2026`)** : Correctifs récurrences virtuelles (`1B`), repli fiche virtuelle au 2e clic (`2A`), icône crayon élément maître (`3A`) & gouvernance règles (`R2`) :
  - **Règles (`Option R2`)** : `/regles-evolutions/INSTRUCTIONS_SYSTEME_AI_STUDIO.md` et `/regles-evolutions/REGLES_PROJET.md` renforcés (Profil 2 par défaut sur demande libre, Devoir d'alerte + options numérotées + bandeau de contrôle 1 ligne + frontière Proposition ➔ Code ; `MEMO_EXECUTION_COURTE.md` intact).
  - **Récurrences virtuelles (`Option 1B`)** : statuts ouverts (`active`/`nouveau`/`en_attente`/`bloque`/`reporte`) éligibles (`recurrenceEngine.ts`, `listRecurrenceProjection.ts`, `commandBusRecurrenceHelpers.ts`), multi-occurrences `D_0` (`occIdx >= 1`) préservées, quota `maxOccurrences` corrigé en `daily + businessDaysOnly`, projection virtuelle sous `dateRange` explicite même si le maître est antérieur à `fromIso`.
  - **Repli virtuelle (`Option 2A`)** : suivi `activeDisplayRecordId` dans `rendererWorkspaceCycle.ts` (surlignage actif sur la virtuelle, barre d'action liée au maître, repli propre au 2e clic).
  - **Icône crayon maître (`Option 3A`)** : `listViewRowDetails.ts` utilise un bouton compact `icon-only` (`5B`, `36×36`, sans texte, infobulle `title`/`aria-label`).
- **Vérifications** : `npm run lint` OK · `npm run check-version` OK (`v2.0.0.0`) · `npm run build` OK (`dist/assets/index-CyYCP5h-.js` `463.57 kB`) · `npm run test:guard` OK (`15/15`) · `483/483` tests unitaires/intégration OK (`0` échec, dont les 2 anciens tests récurrences corrigés) · Recette Chromium réelle (`1280×800` + `390×844`, `0` erreur console, `0` débordement).
