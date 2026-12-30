# Carnet de recette utilisateur — Cami le Carmalin (`v2.0.0.0`)

Ce fichier regroupe **tous les points à contrôler** sur l'état actuel de l'application (*Tranche 4.1 complète + correctifs multi-Carnets & Fusion intelligente*).

## Mode d'emploi

Pour chaque point :
1. Cochez **`[x] Contrôlé`** une fois le test effectué.
2. Cochez **`[x] OK`** si tout fonctionne comme attendu (ou **`[x] Pas OK`** en mode édition en cas d'anomalie).
3. Pour rédiger un commentaire (notamment si **Pas OK**), passez le fichier en mode **Code / Édition** et écrivez votre explication détaillée dans le bloc grisé **`> **Commentaire :**`** juste en dessous (sur autant de lignes que nécessaire : appareil utilisé, actions faites, résultat obtenu, résultat attendu).

Quand vous aurez terminé vos contrôles, prévenez-moi simplement : je lirai directement `/regles-evolutions/RECETTE_UTILISATEUR.md` pour traiter tous les problèmes relevés.

---

## Contexte général de vos tests

- **Date(s) de test :** 
- **URL testée :** *(ex. GitHub Pages / aperçu AI Studio)* 
- **Appareil(s) & OS :** *(ex. PC Windows 11, Android 14, iPhone…)* 
- **Navigateur(s) :** *(ex. Chrome, Edge, Firefox, Safari…)* 
- **Synchronisation active pendant les tests :** *(ex. Aucune / Google Drive / Dossier local SAF)* 

---

## Table des matières

- **1. Démarrage, PWA, Thèmes, Zoom & Navigation générale** (`T1.1` à `T1.10`)
- **2. Gestion multi-Carnets, Réglages du Carnet & Référentiels partagés** (`T2.1` à `T2.9`)
- **3. Vue Liste WBS & Cycle de vie des éléments** (`T3.1` à `T3.10`)
- **4. Recherche, Filtres & Tri (« Affichage & Filtres »)** (`T4.1` à `T4.6`)
- **5. Briques métier du Carnet d'échéances** (`T5.1` à `T5.7`)
- **6. Outils transverses, Doublons, Entités interactives & Partage** (`T6.1` à `T6.7`)
- **7. Sauvegarde, Restauration (.zip), Diagnostic & Guides** (`T7.1` à `T7.7`)
- **8. Synchronisation Google Drive, Dossier local (SAF) & Profils d'appareils** (`T8.1` à `T8.9`)
- **9. Remarques générales & anomalies hors liste**

---

## 1. Démarrage, PWA, Thèmes, Zoom & Navigation générale

### T1.1 — Écran de premier démarrage (application vierge, sans Carnet)
*À tester :* Ouvrir l'application sans Carnet existant ; vérifier l'affichage du titre, de la promesse hors-ligne, des champs facultatifs du profil local (Nom affiché, E-mail), de la mention de confidentialité et des boutons « Créer mon premier Carnet », « J'ai déjà mes données (Restaurer / Synchroniser) » et « Mode d'emploi rapide ».
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T1.2 — Notice de découverte du modèle « Carnet d'échéances »
*À tester :* À l'ouverture initiale d'un Carnet d'échéances, vérifier la fenêtre de découverte, le bouton « Ouvrir la notice complète » et la case « Ne plus afficher à l'ouverture de ce modèle » (vérifier qu'elle ne réapparaît plus ensuite si cochée).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T1.3 — En-tête et Menu principal (`☰`)
*À tester :* Ouvrir/fermer le menu `☰` (clic bouton, clic extérieur, touche `Échap`), vérifier toutes les entrées (*Mes Carnets*, *Préférences générales & Synchro*, *Réglages de cet appareil & Diagnostic*, *Référentiels partagés*, *Sauvegarder / Restaurer (.zip)*, *Guide de démarrage*) et la version affichée en pied de menu (`v2.0.0.0`).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T1.4 — Les 4 thèmes visuels (Sombre, Clair, Forêt, Léger)
*À tester :* Dans *Préférences générales & Synchro*, basculer successivement sur chacun des 4 thèmes ; vérifier la lisibilité, les contrastes, l'absence d'éléments illisibles et la persistance du thème choisi après rechargement complet de la page.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T1.5 — Agrandissement & Affichage (Zoom dissocié)
*À tester :* Ouvrir le panneau *Agrandissement & Affichage* ; tester séparément le zoom « Données métier (%) » et « Interface système (%) » (boutons `-5 %` / `+5 %` et saisie directe), le bouton « Réinitialiser 100 % », la bascule pincement à deux doigts sur mobile, et l'épinglage du raccourci zoom en en-tête.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T1.6 — Personnalisation des menus (en-tête)
*À tester :* Dans *Préférences générales & Synchro → Personnalisation des menus*, tester les préréglages *Épuré*, *Complet*, *Personnalisé*, l'épinglage/désépinglage des boutons et les flèches Monter/Descendre ; vérifier le rendu immédiat dans l'en-tête.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T1.7 — Densité d'affichage et libellés des boutons (propre à l'appareil)
*À tester :* Dans *Réglages de cet appareil & Diagnostic*, tester les 3 densités (*Compacte*, *Normale*, *Confort*), les 3 modes de libellés (*Icône + Texte*, *Icône seule*, *Texte seul*) et la case d'affichage de la pastille « Non sécurisé » dans l'en-tête.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T1.8 — Affichage responsive (PC, tablette, smartphone)
*À tester :* Tester sur écran large et écran étroit / mobile ; vérifier qu'aucun bouton ne déborde, que le menu « Plus d'actions » regroupe proprement les actions secondaires, et que toutes les modales restent utilisables et défilables.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T1.9 — PWA, fonctionnement hors-ligne & multi-onglets
*À tester :* Installer l'application sur l'écran d'accueil / bureau (si proposé), couper Internet et recharger la page (vérifier que l'app s'ouvre et fonctionne hors-ligne), puis ouvrir l'app simultanément dans 2 onglets du même navigateur pour vérifier le bandeau multi-onglets (« Basculer l'édition sur cet onglet »).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T1.10 — Impression (`Imprimer`)
*À tester :* Lancer l'impression du Carnet actif (aperçu avant impression du navigateur) ; vérifier que la mise en page imprimée est propre (en-tête/menus masqués, contenu lisible, respect du thème/contraste d'impression).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

---

## 2. Gestion multi-Carnets, Réglages du Carnet & Référentiels partagés

### T2.1 — Création de plusieurs Carnets (2ᵉ, 3ᵉ Carnet…)
*À tester :* Créer un 2ᵉ Carnet depuis le sélecteur en haut à gauche (`5A → Nouveau Carnet`) et un 3ᵉ depuis l'écran *Mes Carnets* ; vérifier que chaque Carnet conserve bien ses propres éléments de manière isolée.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T2.2 — Écran « Mes Carnets » (`☰ → Mes Carnets`)
*À tester :* Ouvrir *☰ → Mes Carnets* ; vérifier que tous vos Carnets apparaissent sous forme de cartes avec le compteur total, le badge « Ouvert » sur le Carnet actif, l'ouverture d'un autre Carnet au clic, le bouton Réglages (roue crantée) sur chaque carte, ainsi que les boutons « Nouveau Carnet » et « Sauvegarder / Restaurer (.zip) ».
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T2.3 — Sélecteur de Carnet en haut à gauche (`5A`)
*À tester :* Vérifier que le cartouche en haut à gauche affiche le nom du Carnet actif, le compteur `(N)` dès 2 Carnets et le chevron `▾` ; cliquer dessus pour basculer d'un Carnet à l'autre ; vérifier qu'il reste bien ouvert même si une synchronisation Drive tourne en arrière-plan.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T2.4 — Réglages du Carnet — Onglet « Identité & Accueil »
*À tester :* Ouvrir *Réglages du Carnet actif* ; modifier le nom du Carnet, sa catégorie, son icône Clay 3D, sa teinte d'identité, la vue par défaut et les cases « Masquer les éléments terminés / archivables / récurrences par défaut » ; enregistrer et vérifier l'effet immédiat.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T2.5 — Réglages du Carnet — Onglet « Saisie & Calendriers »
*À tester :* Configurer la priorité par défaut, le statut par défaut, la durée prévue par défaut, les plafonds médias, les horaires Début/Fin de journée, le pas de créneau et le « Rappel par défaut » ; créer un nouvel élément pour vérifier que les valeurs par défaut s'appliquent bien.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T2.6 — Réglages du Carnet — Onglet « Impression, Exports & Métier »
*À tester :* Modifier le format papier, l'orientation (Portrait/Paysage), les marges d'impression, le format tableur par défaut (`.xlsx` / `.csv`), la devise et sa position ; enregistrer et vérifier la persistance.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T2.7 — Réglages du Carnet — Onglet « Statuts & Modules »
*À tester :* Ajouter et retirer : (1) un statut personnalisé (vérifier refus si doublon/vide), (2) une priorité personnalisée rattachée à un niveau de base, (3) un champ libre personnalisé (type Texte, Nombre, Date, Liste, etc., obligatoire ou non), et consulter la sélection de modules.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T2.8 — Réglages du Carnet — Onglet « Actions du Carnet » & suppression d'un Carnet
*À tester :* Supprimer un Carnet de test depuis l'onglet *Actions du Carnet* ; vérifier la **double confirmation**, la disparition du Carnet, la bascule propre vers un Carnet restant (ou vers l'écran de premier démarrage si c'était le dernier).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T2.9 — Modale « Référentiels partagés » (`☰ → Référentiels partagés`)
*À tester :* Tester les 4 onglets : *Personnes physiques* (ajout/suppression + affiliation), *Personnes morales* (raison sociale, téléphone, site web, compteur d'affiliés), *Ressources partagées*, et *Listes & catégories partagées* (catégories de Carnets + destinataires `.ics`).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

---

## 3. Vue Liste WBS & Cycle de vie des éléments

### T3.1 — Ajout rapide d'un élément dans la Vue Liste
*À tester :* Saisir un titre dans le champ « Ajouter un élément… » et valider (bouton « Ajouter » ou touche `Entrée`) ; vérifier l'apparition immédiate dans la liste et le toast de confirmation.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T3.2 — Modale complète d'édition d'élément (Champs principaux & régimes temporels)
*À tester :* Ouvrir un élément pour le modifier (ou cliquer sur « Nouvel élément ») ; tester Titre, Description, Statut (les 8 statuts système + personnalisés), Priorité, et les 4 régimes temporels (*Sans date*, *Date seule*, *Heure locale (flottante)*, *Fuseau horaire IANA*) avec Début, Fin et Échéance.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T3.3 — Sections repliables : Notes privées, Champs libres & Liens
*À tester :* Dans la modale d'élément, renseigner des *Notes privées*, remplir des *Champs libres* configurés sur le Carnet et vérifier la section *Liens entre éléments* (ouverture d'un élément lié, affichage des badges Corbeille/Supprimé si applicable) ainsi que les horodatages « Créé le / Modifié le ».
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T3.4 — Contrôles de saisie & protection des modifications non enregistrées
*À tester :* Vérifier les messages d'erreur : titre vide, date de fin antérieure à la date de début, durée négative, délai de rappel négatif ; puis modifier un champ et tenter de fermer la fenêtre sans enregistrer pour vérifier l'alerte « Modifications non enregistrées ».
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T3.5 — Arborescence WBS (Éléments parents & sous-éléments)
*À tester :* Créer un ou plusieurs sous-éléments (`+ Sous-élément` ou via la section *Hiérarchie WBS* de la modale), déplier/replier la branche en Vue Liste, déplacer un sous-élément sous un autre parent ou le remettre à la racine, et vérifier la cohérence visuelle.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T3.6 — Actions rapides sur un élément (Terminer, Réactiver, Dupliquer, Archiver)
*À tester :* Sur un élément, tester : *Marquer terminé* (vérifier le masquage si l'option par défaut est active + message explicatif), *Réactiver*, *Dupliquer* (vérifier le suffixe « copie »), et *Archiver*.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T3.7 — Sélection multiple & actions groupées
*À tester :* Cocher plusieurs éléments dans la Vue Liste ; vérifier le compteur de sélection, les actions disponibles sur la sélection (dont partage / suppression groupée) et le bouton de sortie de sélection (`← Sélection (N)`).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T3.8 — Corbeille (mise à la corbeille, restauration, suppression définitive, vidage)
*À tester :* Mettre un élément (et un élément avec sous-éléments) à la corbeille ; ouvrir la *Corbeille* ; tester *Restaurer*, *Supprimer définitivement* (double confirmation), *Vider la corbeille* et le bouton « Retour au Carnet ».
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T3.9 — Annuler / Rétablir (`Undo` / `Redo`)
*À tester :* Enchaîner plusieurs actions (création, modification, changement de statut, mise à la corbeille) puis cliquer sur *Annuler* (ou via le bouton « Annuler » du toast) et *Rétablir* ; vérifier que chaque action est fidèlement annulée/rétablie.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T3.10 — États vides & pagination
*À tester :* Vérifier les différents écrans vides : Carnet vide (« Créer un élément »), recherche/filtres sans résultat (« Réinitialiser les filtres »), tous les éléments masqués (« Afficher les éléments terminés / archivables »), Corbeille vide ; et si vous avez beaucoup d'éléments, vérifier la pagination (`Précédent` / `Suivant`).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

---

## 4. Recherche, Filtres & Tri (« Affichage & Filtres »)

### T4.1 — Recherche en mode Simple
*À tester :* Saisir un mot-clé (avec ou sans accents, majuscules/minuscules) dans la recherche ; vérifier que les résultats se filtrent correctement sur les titres/descriptions/notes.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T4.2 — Recherche en mode Booléen
*À tester :* Passer le mode de recherche sur *Booléen* ; tester des requêtes avec opérateurs logiques, parenthèses et guillemets (ex. `"facture" AND urgent`), puis saisir une requête mal formée (guillemet non fermé) pour vérifier l'affichage d'un message d'erreur clair.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T4.3 — Recherche en mode Regex
*À tester :* Passer le mode de recherche sur *Regex* ; tester un motif valide (ex. `^RDV.*2026`), puis un motif invalide (ex. `[abc`) pour vérifier le message d'erreur sans plantage de l'application.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T4.4 — Filtres combinés (Affichage, Statuts, Priorités, Catégories, Dates)
*À tester :* Dans *Affichage & Filtres*, combiner : cases *Afficher terminés / archivables / récurrences*, sélection de statuts, priorités, catégories, et plage de dates (*Du* / *Au*) ; tester aussi une date *Du* postérieure à *Au* pour vérifier le blocage avec message d'erreur.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T4.5 — Tri des éléments
*À tester :* Tester tous les critères de tri (*Ordre manuel*, *Échéance*, *Date prévue*, *Priorité*, *Titre*, *Dernière modification*) en ordre *Croissant* et *Décroissant* ; vérifier la justesse du classement.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T4.6 — Indicateur de filtres actifs & Réinitialisation
*À tester :* Vérifier que le bouton *Affichage & Filtres* signale bien la présence/le nombre de filtres actifs, et que « Réinitialiser les filtres » remet instantanément la liste à son état normal.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

---

## 5. Briques métier du Carnet d'échéances

### T5.1 — Brique Priorités (verrouillées, personnalisées & Critique dynamique)
*À tester :* Affecter différentes priorités (de *Non prioritaire* à *Super Critique* + une priorité personnalisée) ; créer un élément avec une échéance déjà dépassée et vérifier l'indication « Critique automatique (échéance dépassée) ».
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T5.2 — Brique Durées (prévue, réelle & calcul d'écart)
*À tester :* Renseigner une durée prévue et une durée réelle (tester la saisie en minutes `90` et en heures `1 h 30`, ainsi qu'une saisie invalide) ; vérifier l'affichage de l'écart (*dans les temps*, *+X au-delà du prévu*, *-X sous le prévu*).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T5.3 — Brique Catégories (gestionnaire & multi-sélection)
*À tester :* Créer plusieurs catégories teintées dans le Carnet (vérifier refus si vide ou doublon), associer plusieurs catégories à un même élément, les retirer, et vérifier le rendu des pastilles en Vue Liste et dans les filtres.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T5.4 — Brique Récurrences — Création et configuration des règles
*À tester :* Configurer des récurrences *Quotidienne*, *Hebdomadaire* (choix des jours), *Mensuelle* (jour du mois ou position *1er/2e/Dernier*), *Annuelle*, avec intervalle, option *jours ouvrés uniquement*, ancre (*Échéance* / *Date de début*) et limites (*Aucune*, *Jusqu'à une date*, *Nombre d'occurrences*).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T5.5 — Brique Récurrences — Actions sur occurrences
*À tester :* Sur un élément récurrent, tester « Terminer l'occurrence » (vérifier le passage à l'occurrence suivante) et « Détacher l'occurrence » (vérifier le badge « occurrence modifiée » vs « élément récurrent »).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T5.6 — Brique Planification & Capacité (Brique A)
*À tester :* Dans *Réglages du Carnet*, configurer les jours ouvrés, un plafond d'éléments/jour et/ou de minutes/jour, et le report automatique ; planifier des éléments sur un jour non ouvré ou dépassant le plafond pour vérifier les encarts d'alerte, puis tester le bouton « Reporter les éléments échus » (et son annulation en 1 seul *Annuler*).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T5.7 — Rappels locaux sur un élément
*À tester :* Dans la modale d'élément → section *Rappels*, ajouter un rappel *Relatif* (ex. 5 minutes avant l'échéance) et un rappel à *Date et heure fixes* (ex. dans 1 ou 2 minutes) ; enregistrer, vérifier le résumé affiché, la suppression d'un rappel et le déclenchement de la notification locale dans le navigateur.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

---

## 6. Outils transverses, Doublons, Entités interactives & Partage

### T6.1 — Menu « Outils » du Carnet
*À tester :* Ouvrir le menu *Outils* en en-tête et vérifier l'accès rapide à *Vérifier les doublons*, *Partager la sélection* et *Réglages de cet appareil*.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T6.2 — Détection des doublons & alerte à la création
*À tester :* Créer deux éléments au titre et aux dates identiques ou très proches ; vérifier si une alerte de doublon proche s'affiche lors de la création, puis ouvrir *Outils → Vérifier les doublons* et vérifier le classement (*Vrais doublons*, *Faux doublons valides*, *Doublons suspects*).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T6.3 — Actions de l'assistant de dédoublonnage
*À tester :* Dans la comparaison côte à côte (Élément A / Élément B, Différences, Champs identiques), tester : *Tout conserver* (et vérifier la case *Ré-inclure les paires ignorées*), *Garder A* / *Garder B* (doublon mis à la corbeille), *Fusionner en A* (et son annulation en 1 *Annuler*), *Relier*, ainsi que l'application par lot sur plusieurs paires cochées.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T6.4 — Entités interactives (détection & puces d'actions rapides)
*À tester :* Saisir dans la description ou les champs d'un élément : une URL (`https://…`), un e-mail, un numéro de téléphone et une adresse postale ; en consultation / lecture, vérifier la détection et les puces d'action (*Ouvrir le lien*, *Envoyer un e-mail*, *Appeler*, *Envoyer un SMS*, *Ouvrir sur la carte*, *Copier*). Vérifier qu'aucune détection ne gêne la saisie dans les champs éditables.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T6.5 — Entités interactives : vCard (`.vcf`), Annuaire, Contact Picker & Cartes
*À tester :* Tester *Exporter contact (.vcf)*, *Ajouter à l'annuaire* (puis retenter pour vérifier la détection de doublon annuaire), *Importer depuis mes contacts* (sur Android Chrome ou vérifier le message informatif sur PC/iOS), ainsi que le réglage *Fournisseur de carte sur PC* (OpenStreetMap / Google Maps / Apple Plans) et la bascule *Détection automatique en lecture seule* dans *Réglages de cet appareil*.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T6.6 — Panneau « Partager » : options, aperçu & limite de longueur
*À tester :* Sélectionner un ou plusieurs éléments puis ouvrir *Partager* ; cocher/décocher *Titres*, *Dates*, *Descriptions*, *Notes privées* ; vérifier la mise à jour en temps réel de l'aperçu et du compteur de caractères ; tester avec un texte très long (> 1 500 caractères encodés) pour vérifier l'avertissement sans troncature silencieuse.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T6.7 — Canaux de partage directs
*À tester :* Tester les boutons de partage disponibles sur votre appareil : *Copier*, *Partage du système*, *E-mail*, *SMS*, *WhatsApp*, *Telegram*, *Signal*, *Messenger* ; vérifier que le texte transmis correspond exactement à l'aperçu.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

---

## 7. Sauvegarde, Restauration (.zip), Diagnostic & Guides

### T7.1 — Export d'une sauvegarde complète (`.zip`)
*À tester :* Ouvrir *☰ → Sauvegarder / Restaurer (.zip)*, cliquer sur *Exporter sauvegarde (.zip)* ; vérifier la barre de progression, le téléchargement du fichier `.zip` et son contenu (présence des données et CSV si vous l'ouvrez).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T7.2 — Restauration `.zip` en mode « Fusion intelligente » (cas normal)
*À tester :* Modifier/ajouter un élément ou un Carnet localement puis restaurer une archive contenant un autre Carnet ou d'autres éléments en mode *Fusion intelligente* ; vérifier : (1) l'aide contextuelle affichée dans la modale, (2) l'ajout des données manquantes sans écraser vos modifications plus récentes, (3) le message récapitulatif précis, (4) la sortie automatique de l'écran d'accueil si lancé depuis celui-ci.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T7.3 — Fusion intelligente : option « Restaurer aussi les éléments supprimés »
*À tester :* Supprimer un élément ou un Carnet présent dans une sauvegarde `.zip`, puis restaurer cette archive en *Fusion intelligente* : (a) **case décochée** ➔ vérifier qu'il reste supprimé et que le message signale les éléments ignorés ; (b) **case cochée** ➔ vérifier que l'élément/Carnet est bien ressuscité.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T7.4 — Restauration `.zip` en mode « Remplacement complet »
*À tester :* Sélectionner *Remplacement complet* ; vérifier le changement du texte d'aide, la **double confirmation**, le remplacement intégral par le contenu exact de l'archive et le message de résumé final.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T7.5 — Restauration d'un fichier invalide ou endommagé
*À tester :* Tenter de lancer la restauration sans fichier sélectionné, puis avec un fichier non-`.zip` (ou un `.zip` quelconque non issu de Cami) ; vérifier que le message d'erreur est clair et qu'aucune donnée existante n'est altérée.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T7.6 — Diagnostic local & maintenance (`☰ → Réglages de cet appareil & Diagnostic`)
*À tester :* Vérifier les indicateurs techniques (Version, OPFS, Intégrité SQLite, Service Worker, Espace utilisé, Journal technique), tester *Copier le rapport anonymisé*, *Exporter sauvegarde (.zip)*, *Nettoyer les médias orphelins* et (si présent) *Restaurer copie OPFS pré-migration*.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T7.7 — Guides HTML hors-ligne & Mode Développeur local
*À tester :* Ouvrir *☰ → Guide de démarrage* et la notice complète du Carnet d'échéances (vérifier lisibilité, adaptation aux thèmes, fonctionnement hors-ligne) ; tester l'activation/désactivation du *Mode Développeur local* dans *Réglages de cet appareil* (et vérifier l'inspecteur en lecture seule dans *Réglages du Carnet → Statuts & Modules*).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

---

## 8. Synchronisation Google Drive, Dossier local (SAF) & Profils d'appareils

### T8.1 — Réglages généraux & choix du support DeltaSync
*À tester :* Dans *Préférences générales & Synchro*, renseigner Nom affiché, E-mail principal, E-mail calendrier `.ics`, Nom du dossier racine, Intervalle DeltaSync, Nombre max de sauvegardes locales, et vérifier les choix du support (*Aucun*, *Dossier local*, *Google Drive*, *Android SAF*).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T8.2 — Connexion et déconnexion Google Drive (OAuth)
*À tester :* Cliquer sur *Connecter Google Drive*, valider l'autorisation Google ; vérifier le passage à « Connecté (votre compte) », l'indicateur dans l'en-tête, puis tester *Déconnecter* et une reconnexion.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T8.3 — Synchronisation Google Drive manuelle & automatique (multi-appareils / 2 navigateurs — droits d'édition)
*À tester :* Connecter le même compte Google Drive (même compte / adresse e-mail) sur 2 appareils (ou 2 profils/navigateurs différents) ; créer/modifier/supprimer un élément et un Carnet sur l'appareil A, cliquer sur *Synchroniser maintenant* (ou attendre l'intervalle auto), puis vérifier sur l'appareil B la réception fidèle **et que le Carnet créé sur A s'ouvre bien en édition complète** (absence de mention *Lecture seule*, création et modification possibles immédiatement, y compris si le profil local de B avait un e-mail vide avant connexion Google).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T8.4 — Synchronisation Google Drive après création d'un 2ᵉ Carnet et après Fusion intelligente `.zip`
*À tester :* Sur l'appareil A, créer un 2ᵉ Carnet et/ou importer une archive en mode *Fusion intelligente*, lancer la synchronisation, puis vérifier sur l'appareil B que le 2ᵉ Carnet et tous les éléments fusionnés arrivent bien sur Google Drive et sur l'appareil B.
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T8.5 — File d'attente hors connexion & reprise réseau / reconnexion Drive
*À tester :* Couper Internet, effectuer plusieurs modifications, vérifier l'indicateur « Hors connexion (N en attente) », rétablir Internet et vérifier que les modifications en attente partent correctement vers Drive. Si une session expire, vérifier le bouton « Reconnecter Drive ».
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T8.6 — Conflit de synchronisation sur un texte long
*À tester :* Modifier simultanément hors-ligne la description ou les notes longues d'un même élément sur 2 appareils, puis synchroniser les deux ; vérifier que les 2 versions sont conservées avec le séparateur de conflit et que la notification « Conflit détecté sur un texte long » propose « Ouvrir l'élément ».
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T8.7 — Synchronisation par Dossier local / Android SAF (déclenchement immédiat & retours pédagogiques)
*À tester :* Choisir le support *Dossier local* (ou *Android SAF*), cliquer sur « Choisir dossier local / SAF » : (1) sur navigateur compatible (Chrome/Edge/Brave desktop hors iframe), vérifier l'ouverture immédiate du sélecteur de dossier système, l'annulation silencieuse sans erreur si l'on ferme la boîte, la conservation du mode choisi (*Dossier local* ou *Android SAF*) après sélection, l'état « Dossier local prêt » et l'écriture des fichiers lors d'une synchro ; (2) sur navigateur non compatible (Firefox, Safari, Chrome Android) ou en fenêtre intégrée, vérifier l'affichage immédiat d'un message explicatif clair directement dans le panneau de synchronisation (sans toast flottant superposé par-dessus la modale).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T8.8 — Profils d'appareil (`Solution 2`) dans « Réglages de cet appareil »
*À tester :* Ouvrir *☰ → Réglages de cet appareil & Diagnostic* ; vérifier le nom de cet appareil (renommage + validation vide/trop long), le *Code court* à 4 caractères, la liste des *Autres profils disponibles* (si synchronisé avec d'autres appareils) et les actions *Reprendre*, *Copier pour cet appareil* et *Supprimer* (avec confirmation).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

### T8.9 — Récupération de profil sur un nouvel appareil (« Profils d'appareil détectés »)
*À tester :* Sur un nouvel appareil/navigateur vierge, passer par « J'ai déjà mes données (Restaurer / Synchroniser) » ➔ *Connecter une synchronisation* (Google Drive ou Dossier local) ; vérifier la fenêtre « Profils d'appareil détectés » et les 3 options (*Reprendre ce profil*, *Copier ces réglages pour ce nouvel appareil*, *Partir d'un profil neuf*).
- [ ] Contrôlé
- [ ] OK   |   [ ] Pas OK

> **Commentaire :**
> 

---

## 9. Remarques générales & anomalies hors liste

Notez ici tout problème transversal, lenteur, gêne ergonomique, texte peu clair ou anomalie qui ne rentre dans aucune des cases précédentes :

> **Remarques générales :**
> 
> 
