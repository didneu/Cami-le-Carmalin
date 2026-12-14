# Cami le Carmalin — Version 2.0.0.0 *(Nouveau Socle Déclaratif)*

> **Historique :** L'ancien code de *Mes Agendas Autonomes (v1.8.0.8, Référentiel d'Or figé)* a été intégralement archivé dans `/reference_historique_v1/`.

Plateforme de Carnets universels multi-usages 100 % autonomes (**PWA installable hors-ligne**, zéro dépendance externe) :
- **Architecture :** Micro-Noyau Strict (< 15 %) + 6 compartiments étanches en TypeScript pur et DOM natif (0 framework UI, CSS natif sans Tailwind).
- **Stockage Local-First :** Magasin Canonique indépendant du code dans `SQLite-Wasm + OPFS` (`opfs-sahpool` sans `COOP/COEP`), synchronisation différentielle `DeltaSync`.
- **Catalogue & Modularité :** 56 archétypes de Carnets déclaratifs en manifestes JSON purs (`0` octet JS au démarrage) et 10 briques fonctionnelles étanches (parité « Zéro Trace »).

## Structure du Dépôt

- `src/` : Coquille et modules de l'application Cami le Carmalin v2.
- `public/` : Manifeste PWA, Service Worker (`sw.js`), icônes et documentation autonome (`docs/`).
- `regles-evolutions/` : Dossier d'étude, spécifications fonctionnelles/techniques, feuille de route et règles normatives.
- `reference_historique_v1/` : Archive intégrale du code et des tests de la v1.8.0.8.

## Développement & Vérification

1. Lancer le serveur de développement (port 3000) :
   `npm run dev`
2. Exécuter les tests unitaires :
   `npm test`
3. Vérifier le typage TypeScript :
   `npm run lint`
4. Générer le build PWA autonome prêt à héberger (`dist/` et `dist_pret_a_heberger/`) :
   `npm run build`
