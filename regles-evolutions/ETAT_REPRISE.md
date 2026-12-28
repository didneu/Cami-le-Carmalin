# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé** : Barre d'outils d'en-tête en icônes seules (`labelMode: 'icon_only'` forcé sur tout bouton icôné dans `headerOptionM1.ts`), infobulles `title` et `aria-label` conservées à l'identique, badge numérique compact `(.cami-toolbar-trash-count)` quand la Corbeille est non vide.
- **Tests & Build** : `npm run lint` OK · `npm run build` OK (`dist/assets/index-DQBGgHs4.js` `471.45 kB < 500 kB`) · `npm run test:guard` `15/15` · tests ciblés (`navigationShell`, `listCountersDoneRecurrencesFlow`, `quickVoiceCreate`, `universalRenderer`) `27/27` passés.
- **Recette Chromium** : Desktop `1280×800` (1 ligne unique pour les 16 icônes + sélecteur `Vue Liste`) & Mobile `390×844` validés (`0` erreur console, captures `.playwright-cli/icon-only-r2-desktop.png` et `.playwright-cli/icon-only-r2-mobile.png`).
