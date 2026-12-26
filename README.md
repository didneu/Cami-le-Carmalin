# Cami le Carmalin — Version 2.0.0.0 *(Nouveau Socle Déclaratif)*

> **Historique :** L'ancien code de *Mes Agendas Autonomes (v1.8.0.8, Référentiel d'Or figé)* a été intégralement archivé dans `/reference_historique_v1/`.

Plateforme de Carnets universels multi-usages 100 % autonomes (**PWA installable hors-ligne**, zéro dépendance externe) :
- **Architecture :** Micro-Noyau Strict (< 15 %) + 6 compartiments étanches en TypeScript pur et DOM natif (0 framework UI, CSS natif sans Tailwind).
- **Stockage Local-First :** Magasin Canonique indépendant du code dans `SQLite-Wasm + OPFS` (`opfs-sahpool` sans `COOP/COEP`), synchronisation différentielle `DeltaSync`.
- **Catalogue & Modularité :** 58+ archétypes de Carnets déclaratifs en manifestes JSON purs (`0` octet JS au démarrage), 12 briques socles `alwaysActive` et un catalogue ouvert de briques optionnelles étanches (parité « Zéro Trace »).

## Structure du Dépôt

- `src/` : Coquille et modules de l'application Cami le Carmalin v2 (voir la carte complète dans [`ARCHITECTURE_MAP.md`](./ARCHITECTURE_MAP.md)).
- `public/` : Manifeste PWA, Service Worker (`sw.js`), icônes et documentation utilisateur HTML autonome (`docs/`).
- `regles-evolutions/` : Règles du projet, spécifications fonctionnelles/techniques, feuille de route et pilotage quotidien (point d'entrée : [`regles-evolutions/COCKPIT_PROJET.md`](./regles-evolutions/COCKPIT_PROJET.md)).
- `reference_historique_v1/` : Archive intégrale et figée du code et des tests de la v1.8.0.8.

## Développement & Vérification

1. Lancer le serveur de développement (port 3000) :
   `npm run dev`
2. Vérifier le typage TypeScript :
   `npm run lint`
3. Exécuter les garde-fous d'architecture, de taille et de documentation :
   `npm run test:guard`
4. Vérifier la synchronisation de la version applicative (`APP_VERSION`) :
   `npm run check-version`
5. Exécuter l'ensemble des tests unitaires (supervisés anti-gel) :
   `npm test`
6. Générer le build PWA autonome prêt à héberger (`dist/` et `dist_pret_a_heberger/`) :
   `npm run build`
