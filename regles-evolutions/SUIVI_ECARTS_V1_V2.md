# Suivi des écarts V1 ➔ V2 (espace de commentaires)

> **Date de création :** `30/12/2026`  
> **Objet :** Recensement des écarts significatifs entre les comportements/mécanismes de la **V1** (`/reference_historique_v1/`) et de la **V2** (`v2.0.0.0`), afin de recueillir vos commentaires et arbitrages.

## Table des matières

- **1. Écarts sur des fonctions déjà présentes en V2** — *Portée : parents WBS, récurrences avancées V1, sélection texte des titres, barre d'actions fixe vs inline, recherche arborescence et brouillons éditeur*
- **2. Fonctionnalités V1 planifiées dans les prochaines tranches V2 *(non traitées maintenant)*** — *Portée : tableau de suivi des tranches `4.2` à `Étape 5` avec colonne commentaires*
- **3. Autres remarques libres V1 ➔ V2** — *Portée : espace ouvert pour consigner les constats complémentaires sur données V2*

---

## 1. Écarts sur des fonctions déjà présentes en V2

### 1.1. Clôture, suppression et archivage d'un parent WBS ayant des sous-éléments actifs
- **V1 :** blocage strict tant qu'au moins un sous-élément est encore actif.
- **V2 actuelle :** ouvre une modale de choix (*« Terminer toute la branche »*, *« Terminer le parent seul »* ou *« Annuler »*).
- **Décision retenue (inclus dans le chantier immédiat) :** supprimer *« Terminer le parent seul »* — un parent ne peut jamais être `Terminé`, `Supprimé`, `Archivé` ou `Archivable` tant que tous ses enfants ne le sont pas (seuls *« Toute la branche »* ou *« Annuler »* sont autorisés).
- **Vos commentaires :**
  > *(À compléter si besoin)*

### 1.2. Règles de récurrence avancées (multi-occurrences par jour, multi-semaines, multi-mois, jours fériés)
- **V1 :** gère plusieurs occurrences sur une même journée (ex. *3 fois par jour*), la sélection multi-semaines du mois / multi-mois et une liste configurable de jours fériés.
- **V2 actuelle :** gère `quotidienne / hebdomadaire / mensuelle (jour fixe ou Nᵉ jour de semaine) / annuelle`, l'intervalle, les `jours ouvrés (lun-ven)` et 4 limites de fin.
- **Décision retenue (inclus dans le chantier immédiat) :** étendre le moteur et l'éditeur V2 pour intégrer toutes les possibilités de la V1.
- **Vos commentaires :**
  > *(À compléter si besoin)*

### 1.3. Sélection du texte d'un titre à la souris dans la Vue Liste
- **V1 :** le titre est un `<span>` / `<strong>`, permettant de surligner et copier librement un mot à la souris.
- **V2 actuelle :** le titre est un `<button>`, ce qui empêche la sélection glissée dans Chromium.
- **Décision retenue (inclus dans le chantier immédiat) :** revenir à un élément texte cliquable (`<span role="button">`) comme en V1.
- **Vos commentaires :**
  > *(À compléter si besoin)*

### 1.4. Boutons d'actions par ligne vs barre d'actions unique fixe
- **V1 :** chaque carte dépliée affiche sa propre rangée de boutons (*Monter, Descendre, + Sous-élément, Modifier, Transférer, Supprimer*).
- **V2 actuelle :** choix de conception d'une **barre d'actions unique fixe** en haut de vue (et réordonnancement par glisser-déposer ou `Alt+↑/↓`).
- **Statut :** *En attente de votre arbitrage (non traité dans le chantier immédiat).*
- **Vos commentaires :**
  > *(Ajoutez ici vos remarques ou souhaits d'ajustement)*

### 1.5. Recherche sur arborescence (ancêtres WBS) & brouillons automatiques de l'éditeur
- **V1 :** la recherche isole et déplie automatiquement les ancêtres WBS d'un sous-élément trouvé, et l'éditeur sauvegarde/reprend automatiquement un brouillon en cas de fermeture accidentelle.
- **V2 actuelle :** recherche booléenne/regex et magasin de brouillons présents côté moteur, mais câblage UI incomplet par rapport à la V1.
- **Décision retenue (inclus dans le chantier immédiat) :** aligner l'auto-dépliage d'ancêtres en recherche et la sauvegarde/reprise automatique de brouillon d'éditeur sur la V1.
- **Vos commentaires :**
  > *(À compléter si besoin)*

---

## 2. Fonctionnalités V1 planifiées dans les prochaines tranches V2 *(non traitées maintenant)*

| Fonctionnalité V1 | Tranche V2 prévue | Vos commentaires |
|---|---|---|
| États personnalisés | `4.2` | |
| 4 Vues Calendriers (*Jour, Semaine, Mois, Année*) | `4.3a` | |
| Migration automatique `V1 ➔ V2` | `4.5` | |
| Passerelle `.ics` (import / export) | `4.6` | |
| Vues *Kanban, Galerie, Tableau* | `4.7` | |
| Archivage hybride complet | `4.8` | |
| Couleurs personnalisées par thème des occurrences récurrentes | `Étape 5` | |

---

## 3. Autres remarques libres V1 ➔ V2

> *(Ajoutez ici tout autre écart constaté lors de vos tests sur vos données V2)*
