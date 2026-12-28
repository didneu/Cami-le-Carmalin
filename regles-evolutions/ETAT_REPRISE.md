# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Correctif UX/Synchro post-4.1 (7 points approuvés — icônes Clay 3D via `visibility: hidden`, case « Terminé » à droite, cases tactiles mobile `20×20px` avec zone de toucher `::before`, entités interactives inline paresseuses hors coffre-fort, réconciliation email après synchro contre la lecture seule, bouton micro `26B` toujours visible avec repli modale, `menuPrefs` + boutons V1 + sélecteur de vue compact + suppression doublon « Affichage & Filtres », et découpage paresseux `carnetEditorAndNotice` pour boot `< 500 kB`).
- **Tests & Build** : `npm run lint` OK · `npm run check-version` OK (`v2.0.0.0`) · `npm run build` OK (`dist/assets/index-BG_j7Jk2.js` `471.28 kB < 500 kB`) · `npm run test:guard` `15/15` · `npm test` `54/54` fichiers · `407/407` tests passés, `0` échec.
- **Recette Chromium** : Desktop `1280×800` & Mobile `390×844` validés (`0` erreur console, captures `.playwright-cli/post41-r2-desktop.png` et `.playwright-cli/post41-r2-mobile.png`).
