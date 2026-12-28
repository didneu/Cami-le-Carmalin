# Bilan des écarts — Compteurs, cases « Terminé » et récurrences/occurrences

> **Date :** `28/12/2026`  
> **Contexte :** Comparaison entre la V1 (`/reference_historique_v1/`), les spécifications V2 (`/regles-evolutions/`) et l'état réel du code V2 à l'issue de la sous-tranche `4.1d` (`v2.0.0.0`).  
> **Périmètre analysé :** (1) compteurs d'éléments dans l'en-tête principal et les en-têtes de vue, (2) affichage et gestion dynamique des cases à cocher « Terminé » dans les listes, (3) affichage et gestion dynamique des récurrences et occurrences dans les listes.

---

## 1. Ce qui devrait déjà être implémenté et fonctionnel à ce stade (`4.1a`–`4.1d`)

### A. Compteurs dans les en-têtes
- **En-tête principal (`Option M1`) :**
  - Compteur de **Carnets `(N)`** dans le cartouche de sélection dès qu'il existe au moins 2 Carnets *(déjà fonctionnel)*.
  - Compteur total de Carnets sur l'écran *Mes Carnets* *(déjà fonctionnel)*.
  - Compteur de sélection dans la barre d'actions fixe (`← Sélection (N)`) *(déjà fonctionnel)*.
  - **Compteur de Corbeille** sur le bouton Corbeille de la barre d'outils *(prévu dès `4.1b`, mais non alimenté — voir section 2)*.
  - *Précision V1 ➔ V2 :* l'ancien compteur global d'éléments dans la barre tout en haut (`#header-total-elements`) n'a pas été reconduit dans la maquette allégée `Option M1-En-tête`, où `(N)` dans le cartouche représente désormais le nombre de Carnets.
- **En-tête de vue :**
  - Affichage du nombre d'éléments visibles dans la Vue Liste (et en Corbeille), avec décompte indépendant entre les statuts `Terminé` et `Archivable` *(prévu pour `4.1b`, non affiché — voir section 2)*.

### B. Cases à cocher « Terminé » et gestion dynamique dans les listes
- **Case à cocher « Terminer » dédiée sur chaque ligne** de la Vue Liste, strictement isolée du clic de pliage/dépliage WBS et de la case de sélection multiple *(prévue dès `4.1b`, absente)*.
- **Masquage par défaut indépendant** entre `Terminé` et `Archivable` (dans *Réglages du Carnet* et *Affichage & Filtres*) *(le filtrage backend/panneau fonctionne déjà)*.
- **Masquage immédiat au cochage avec message explicatif + bouton « Annuler » (`Undo`)** lorsque l'option de masquage des éléments terminés est active *(prévu dès `4.1b`, absent de la Vue Liste)*.
- **Réouverture automatique d'un parent `Terminé`** lorsqu'on réactive l'un de ses sous-éléments *(déjà fonctionnel dans le noyau `CommandBus`)*.
- **Cohérence WBS à la clôture d'un parent** ayant des sous-éléments actifs (avertissement / choix d'appliquer à la descendance ou blocage selon le cas) et **style visuel « terminé »** lorsque les éléments terminés sont affichés *(prévus dès `4.1b`, absents)*.
- **Complétion adaptée aux récurrences** : cocher « Terminé » sur une occurrence/fiche récurrente doit clore l'occurrence et passer à la suivante plutôt que de fermer toute la série *(prévu dès `4.1b`, non câblé)*.

### C. Récurrences et occurrences dans les listes
- **Éditeur complet de règles de récurrence** dans la modale d'édition (quotidienne, hebdomadaire, mensuelle, annuelle, intervalle, jours ouvrés, ancre, 3 limites de fin) et moteur de calcul/expansion *(déjà implémentés et testés)*.
- **Icônes visuelles dédiées** (*élément récurrent* vs *occurrence modifiée/détachée*) sur les lignes de la Vue Liste *(déjà affichées uniquement sur les fiches enregistrées en base)*.
- **Réglage « Masquer les récurrences par défaut »** (Modale 3) et case **« Afficher les récurrences »** (*Affichage & Filtres*) *(UI et sauvegarde déjà présentes, mais sans effet sur la liste)*.
- **Projection des occurrences et actions sur occurrences** (*« Terminer l'occurrence »*, *« Détacher l'occurrence »*) exploitables depuis la Vue Liste et l'éditeur *(prévues dès `4.1b`, non câblées)*.

---

## 2. Ce qui a été oublié (ou laissé partiellement câblé)

### A. Compteurs
1. **Compteur de Corbeille non transmis :** le composant d'en-tête gère bien `Corbeille (N)`, mais le contrôleur du Carnet ne lui passe jamais le nombre d'éléments en corbeille.
2. **Compteur d'éléments absent de l'en-tête de la Vue Liste (et de l'en-tête Corbeille) :** la quantité d'éléments (pourtant déjà transmise au plugin de vue et traduite dans le dictionnaire de langues) n'est rendue nulle part dans l'en-tête de la vue.
3. *(À trancher si souhaité)* **Compteur global d'éléments en en-tête principal :** non spécifié dans `Option M1`, donc absent ; à ajouter explicitement si l'on souhaite retrouver l'équivalent exact du `(N)` de la V1 en plus du compteur de vue.

### B. Cases à cocher « Terminé » et gestion dynamique
1. **Aucune case à cocher « Terminé » sur les lignes** de la Vue Liste active (seule la case de sélection multiple est rendue).
2. **Aucun bouton d'action rapide « Marquer terminé / Réactiver »** sur les lignes ni dans la barre d'actions fixe (cette logique n'était restée présente que dans l'ancien afficheur de secours d'Étape 3, qui n'est plus utilisé).
3. **Absence de message explicatif + `Undo`** lorsqu'un élément terminé disparaît immédiatement à cause du masquage par défaut.
4. **Absence de contrôle/propagation WBS à la fermeture d'un parent** ayant des sous-éléments actifs (seule la réouverture automatique du parent est active).
5. **Absence de style visuel « terminé »** (ligne atténuée / titre barré) dans la Vue Liste lorsque les terminés sont visibles.
6. **Absence de lien entre action « Terminer » et commande de récurrence** (`record.complete_recurrence`).

### C. Récurrences et occurrences dans les listes
1. **Option `Masquer / Afficher les récurrences` inopérante :** les cases existent dans Modale 3 et dans *Affichage & Filtres*, mais ne sont lues nulle part lors de l'interrogation ou du filtrage de la Vue Liste.
2. **Aucune projection d'occurrences dans la Vue Liste :** le moteur `expandRecurrenceWindow` n'est jamais appelé par la Vue Liste ni par le cycle d'affichage du Carnet (seule la fiche parent enregistrée en base apparaît).
3. **Boutons « Terminer l'occurrence » et « Détacher l'occurrence » inaccessibles dans l'interface :** la brique Récurrences contient bien ces deux actions, mais elles restent cachées car aucune vue ni l'éditeur ne transmet d'identifiant d'occurrence (`occurrenceKey`).

---

## 3. Ce qui est prévu pour plus tard (et à quel moment exact)

- **Tranche `4.2` — Multi-instanciation & Brique `États personnalisés` :**
  - Badge d'état personnalisé à gauche du statut dans les lignes et l'éditeur, plus filtres, tris et comptages dédiés par instance d'état.
- **Tranche `4.3a` — `4` Vues Calendriers autonomes (*Jour, Semaine, Mois, Année*) :**
  - **Projection fenêtrée complète des occurrences récurrentes** (`calendarProjection.ts` basé sur `expandRecurrenceWindow`) sur les 4 calendriers, avec distinction visuelle série / occurrence / exception et prise en charge de la *Date d'échéance* et des champs dates libres.
  - **Compteurs par vue calendaire**, indicateurs `+N autres` en vue Mois et compteurs de charge journalière.
- **Tranche `4.5` — Migration `v1 ➔ v2` :**
  - Reprise fidèle des récurrences historiques V1, des états personnalisés et des réglages de masquage par défaut (`Terminé`, `Archivable`, récurrences).
- **Tranche `4.6` — Passerelle `.ics` (RFC 5545) :**
  - Export et import entrant des règles de récurrence (`RRULE`), occurrences et rappels (`VEVENT` + `VALARM`).
- **Tranche `4.7` — `3` Vues génériques supplémentaires (*Kanban, Galerie, Tableau*) :**
  - Déclinaison des cases/statuts `Terminé`, compteurs par colonne/groupe et compteur de pagination sur la *10ᵉ Vue Tableau*.
- **Tranche `4.8` — Brique d'Archivage Hybride complet & clôture Étape 4 :**
  - Règle d'éligibilité des séries récurrentes : blocage de l'archivage tant que des occurrences futures restent actives, puis passage possible en `Archivable` / archive une fois la dernière occurrence clôturée.
- **Étape 5 — Jalon `E.2.2` (*Personnalisation des thèmes*) :**
  - Personnalisation libre des **couleurs des occurrences d'éléments récurrents**, mémorisée indépendamment par thème.
- **Étape 5 — Jalon `E.5` (*Vues avancées & Carnet combiné*) :**
  - Volet latéral repliable **`Sans date (N)`**, groupes **`Sans [champ]`** et **compteurs KPI numériques** (ex. `sur N avec montant`).
- **Étape 5 — Jalon `E.6` (*Sécurité démarrage & natif*) :**
  - Alarmes natives fiables en arrière-plan pour les rappels et occurrences récurrentes.
- **Étape 5 — Jalon `E.7` (*Mode « Expert » & Carnets multitables*) :**
  - **Compteurs KPI** configurables dans les en-têtes / vues nommées et **compteurs rollup** automatiques entre tables liées.
