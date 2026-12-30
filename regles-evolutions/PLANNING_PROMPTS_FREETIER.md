# Planning Free Tier & Suivi d'Exécution — Parité V1 (Barre de progression, Récurrences/Exceptions, WBS strict, Titre, Recherche & Brouillons)

> **Référence :** [`/regles-evolutions/PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md)
> **Volume total :** `6` prompts (`1×Flash`, `3×Helium`, `2×Neon` dont `1` audit `N+1` unique en fin de lot).
> **Règles d'exécution :** **`1` prompt = `1` nouveau chat vierge** · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` inchangée** · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt validé.

---

## Calendrier Prudent Free Tier (`2` jours · `3` prompts/jour avec lots `[Neon]` & recette Chromium)

### Jour 1 — Socle UI minimaliste, Moteur récurrences V1 & Cycle de vie/WBS strict (`3` prompts)

- [ ] [Flash] **Prompt 1** : Barre de progression minimaliste fixe en bas d'écran pour tous les cas (fine ligne bleue + `%` en fin de barre, zéro cadre/bouton Annuler, zéro décalage) & titre Vue Liste en `<span role="button">` sélectionnable à la souris — *Nouveau chat vierge (`Flash` Mode Défaut) ➔ Push GitHub*
- [ ] [Helium] **Prompt 2** : Contrats, moteur pur et résumés français des récurrences avancées v1 (multi-occurrences/jour, multi-semaines + jours/semaine, multi-mois, jours chômés & fériés personnalisés) + interdiction stricte de calcul si maître inactif — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*
- [ ] [Neon] **Prompt 3** : Cycle de vie récurrences, occurrences virtuelles & exceptions (modèle v1 strict, rattrapage *taratata*, zéro occurrence sans maître affiché, occurrences sans cases renvoyant au maître, exceptions uniquement par DnD + rationalisation `J1→J2→J3` / `J1→J2→J1`) + protection WBS stricte des parents (`Terminé`/`Supprimé`/`Archivable`/`Archivé`) — *Nouveau chat vierge (`Neon` Mode Max) ➔ Push GitHub*

### Jour 2 — Éditeur avancé V1, Recherche WBS + Brouillons, Recette Chromium & Audit `N+1` (`3` prompts)

- [ ] [Helium] **Prompt 4** : Éditeur de la brique `recurrences` avec toutes les options v1 (scission `recurrenceAdvancedFieldsUi.ts`) & section *Jours ouvrés & fériés* dans Modale 3 (*Réglages du Carnet*) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*
- [ ] [Helium] **Prompt 5** : Recherche avec isolation/auto-dépliage des ancêtres WBS, sauvegarde/reprise automatique de brouillons dans la modale d'édition (RAM-only sur coffre chiffré), batterie complète & recette Chromium (`1280×800` + `390×844`) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*
- [ ] [Neon] **Prompt 6 (N+1)** : Audit unique de fin de lot (`6` étapes avec Porte d'arrêt Arbitrage & Capitalisation) — *Nouveau chat vierge (`Neon` Mode Max) ➔ Push GitHub*
