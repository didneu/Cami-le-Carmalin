# Annexe 1 — Spécifications Fonctionnelles & Métier Approfondies

> **RÔLE DE CE FICHIER (ANNEXE DU FICHIER MAÎTRE `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md`) :**
> Ce document consigne l'ensemble des règles métier détaillées, les 56 archétypes de Carnets universels (28 Grand public + 28 Petites entreprises), les 4 régimes temporels, les modèles mathématiques d'arbitrage (Voilier, Comptes entre amis, Livre des comptes) et les spécifications d'affichage et d'export.
> **Gouvernance :** sans plafond global de lignes (`REGLES_EVOLUTIONS.md §1.3`). Lire intégralement toute section marquée `[Transversal]` applicable au contexte ainsi que chaque section dont la `Portée` correspond au besoin.

---

## Table des matières

- **1. Les 56 Archétypes de Carnets Universels (28 Grand public + 28 Petites entreprises)** — *Portée : distinction Modèle d'usine vs Carnet utilisateur, catalogue complet des 56 modèles de Carnets en 2 volets et présentation par onglets*
  - 1.1. Volet « Particuliers & Famille » (modèles 1 à 28 : RDV, bibliothèque, notes, projets, comptes, amis, santé, petites annonces, locations, entretien, abonnements, fêtes, cuisine, courses, garanties, jardin, habitudes, valises, voyages, animaux, cadeaux, ménage, apprentissage, sport, cave, garde alternée, congés, bénévolat)
  - 1.2. Volet « Petites entreprises, Artisans & Indépendants » (modèles 29 à 56 : chantiers, stock atelier, devis/factures, flotte, éditorial, RDV clientèle, commandes sur-mesure, gîtes, SAV, marchés, prospects, fournisseurs, sous-traitants, équipe, forfaits d'heures, HACCP, EPI, formations, échéances TPE, notes de frais, dépôt-vente, lots prod., livrables photo, contrats entretien, conciergerie, livraisons, bons cadeaux, sinistres)
- **2. Les 4 Régimes Temporels Transversaux, Champs Temporels Socle & Rappels Multi-Mois** — *`[Transversal]` Portée : créneaux horaires stricts, journées entières, périodes multi-journées, fiches intemporelles, dates auto de création/modification, date d'échéance distincte de la date prévue, rappels multiples (jusqu'à plusieurs mois à l'avance) et limites de récurrence*
- **3. Interactions et Maillage Inter-Carnets** — *Portée : mécanismes transversaux partagés entre Carnets, liens croisés, intégrité 3 états, propagation WBS, règles statuts/états/briques obligatoires et regroupements de conception*
  - 3.1. Gestion native des Prêts & Emprunts — *Portée : suivi d'objets prêtés/empruntés lié à l'Annuaire et rappels de restitution*
  - 3.2. Maillage d'éléments et références croisées (« Liens transversaux ») — *`[Transversal]` Portée : fiches parent/enfant, ponts cliquables entre Carnets, `UUIDv7` jamais réutilisés et intégrité des liens rompus en 3 états*
  - 3.3. Détection préventive des chevauchements horaires — *`[Transversal]` Portée : alerte douce non bloquante en cas de conflit horaire inter-Carnets*
  - 3.4. Transformateur et transfert d'éléments inter-types / inter-Carnets — *Portée : conversion en 1 clic d'une note ou d'un objet vers un rendez-vous ou un projet, et copie/déplacement vers un autre Carnet avec préparation préalable des champs et briques*
  - 3.5. Scan de codes-barres 100 % hors-ligne — *Portée : lecture ISBN/EAN locale par caméra pour inventaires et stocks*
  - 3.6. Séparation « Statuts système » / Module « États personnalisés », Propagation WBS, Gouvernance Multi-Utilisateurs & Briques Transverses Obligatoires (`Archivage`, `Dédoublonnage`, `Progression fluide`) — *`[Transversal]` Portée : 8 statuts système verrouillés (`Activé`, `Nouveau`, `En attente`, `Bloqué`, `Reporté`, `Terminé`, `Archivable`, `Supprimé`), masquage indépendant de `Terminé`/`Archivable`, limites facultatives de fin de récurrences, propagation WBS parent ➔ sous-éléments, Carnets privés/Lecture seule multi-utilisateurs, 10 briques socles obligatoires (`progress-feedback` inclus) et états libres utilisateur*
  - 3.7. Boucle bidirectionnelle `Cuisine ⇄ Listes de Courses` & Connecteurs gratuits non figés — *Portée : passerelle frigo/recettes/courses et propositions web optionnelles*
  - 3.8. Notice explicative particulière de chaque template d'archétype — *`[Transversal]` Portée : fiche d'accueil à la première ouverture et notices HTML autonomes*
  - 3.9. Regroupement n°3 — Pivot Central de Convergence & 6 Bassins de Ponts Inter-Carnets — *Portée : socle d'agenda central et 6 groupes d'échanges fonctionnels entre Carnets*
  - 3.10. Regroupements Complémentaires de Conception (`n°4 à n°7`) — *Portée : gabarits d'écran, confidentialité/valeur probante, capteurs terrain et 4 vagues de priorité*
- **4. Modèles Fonctionnels Approfondis des Cas Complexes** — *Portée : règles métier et formules exactes des cas financiers, matériels et collectifs*
  - 4.1. Le cas du Voilier — Modèle des 4 facettes — *Portée : poste unique comptable, étiquettes/biens hérités sans double comptage et rendement locatif net*
  - 4.2. Livre des Comptes, Patrimoine & Simulateur « Et si ? » — *Portée : 4 poches, quote-part `%`, quantité × valeur et simulation pluriannuelle 1–10 ans non destructive*
  - 4.3. Comptes Vacances & Séjours entre Amis — *Portée : répartition équitable, dettes avec calcul d'intérêt journalier exact, remboursement anticipé et apports en nature*
- **5. Les 9 Vues d'Interface Cibles, « Carnet combiné », Écran d'Accueil & Gabarits d'Export** — *Portée : écran d'accueil au premier lancement, vues calendaires/listes/inventaires, Carnet combiné multi-carnets (`Sans date (N)`), impression en dialogue unique et exports HTML autonome, `.xlsx`, `.zip`, texte `.txt`/copier*
- **6. Personnalisation Guidée des Thèmes & Occurrences Récurrentes (`Lot E.2.2`)** — *Portée : couleurs par teinte d'accentuation, contraste automatique et mémorisation des occurrences par thème*
- **7. Spécification Fonctionnelle — Famille Unifiée de 3 Modules Transversaux (`Annuaires`, `Acteurs`, `Ressources partagées`), Profil Utilisateur & Passerelle Universelle `.ics` (`Lot B`)** — *Portée : 2 Annuaires obligatoires (Personnes physiques & morales), Acteurs & Types de rôles dynamiques (`Option A`), Ressources partagées (`R1`/`S1` biens, services, personnes, catégories éditables, générique ➔ nominatif multi-assignations), profil utilisateur `.ics` et passerelle `.ics` 100 % `VEVENT`*
  - 7.1. Volet A — 2 Annuaires Partagés (Personnes physiques & Personnes morales), Affiliations Multi-Rôles, Rôles vis-à-vis de l'Utilisateur & Profil Utilisateur
  - 7.2. Volet B — Passerelle Universelle `.ics` Obligatoire vers Calendriers (100 % `VEVENT`, sans `VTODO` ni Google Tasks)
  - 7.3. Volet C — Modules Transversaux Optionnels « Acteurs & Types de rôles » (`Option A`) et « Ressources partagées » (`Option R1` + `Option S1`)
- **8. Création Libre de Carnets, Champs Utiles (Médias & Capteurs) & Futur Mode « Expert »** — *Portée : séparation Mode Simple (version standard) vs Mode Expert (`Jalon E.7`), palette des 12 champs utiles, multi-médias dont audio, capteurs matériels PWA/APK et Studio de Modules & Formules déclaratifs*
  - 8.1. Mode « Simple » (version standard) : Carnets sur-mesure, Modèles personnels & 12 Champs utiles — *Portée : création guidée, 12 types de champs atomiques, choix simples d'affichages et sauvegarde en `UserBlueprint`*
  - 8.2. Mode « Expert » (`Jalon E.7`) : Studio de Carnet Avancé, Modules Déclaratifs & Formules sans code — *Portée : formulaires multi-sections/conditionnels, multi-vues nommées, compteurs KPI, `UserModuleDefinition`, formules/agrégations AST, règles bornées, gabarits HTML et partage JSON*
  - 8.3. Multi-Médias (dont Audio & Vidéo) & Capteurs Matériels de l'Appareil (PWA vs Emballages Natifs Multi-OS) — *Portée : formats médias supportés, cartographie des capteurs disponibles selon plateforme (PWA, Android, Apple iOS/iPadOS, Bureau), consentement explicite et repli manuel garanti*
- **9. Distribution par Étages, Essai Gratuit 30 Jours & Catalogue des Services (`Jalon E.8`)** — *Portée : 4 étages cumulatifs (Gratuit avec Carnet `#1` + 4–5 Carnets phares + présélection de briques principales, Plus Famille, Complet Pro/TPE, Expert Studio), modèle tarifaire hybride, essai local 30 jours sans carte bancaire, Services gratuits & payants orthogonaux, affichage Option A « Catalogue uniquement » et lecture/export garantis à vie*
- **10. Internationalisation Multilingue (`6` Langues), Agrandissement Dissocié & Verrouillage Complet au Démarrage (`Arbitrage n°27`)** — *Portée : `6` langues cibles (`fr, en, nl, de, es, it`), zoom dissocié Données/Interface + pincement tactile, verrouillage complet de l'application au démarrage (`V1`/`U1`, biométrie `E.6`), récupération Administrateur sur place et à distance, et pastille d'état de sécurisation en en-tête (`H1`)*

---

## 1. Les 56 Archétypes de Carnets Universels (28 Grand public + 28 Petites entreprises)

Conformément à la règle d'accessibilité universelle sans jargon ERP (`REGLES_EVOLUTIONS.md §1.5`), au cadre de non-redondance des briques ([`ANNEXE_2 §6`](./ANNEXE_2_ARCHITECTURE_TECHNIQUE.md)) et au sélecteur en **2 onglets + filtre rapide** ([`REGLES_UI.md §5.2`](./REGLES_UI.md)), chaque modèle d'usine (**Template d'archétype**, immuable dans le catalogue) instancie librement un ou plusieurs **Carnets utilisateur** (librement renommables et personnalisables en titre, icône, couleur et briques actives — par exemple plusieurs Carnets distincts issus du même modèle `#1`). Les 56 archétypes initiaux sont classés ci-dessous selon le **Regroupement n°1 (par public / UI)**, mappés techniquement selon le **Regroupement n°2 (catalogue ouvert de Briques modulaires à partir des 10 briques fondatrices, [`ANNEXE_2 §6.4`](./ANNEXE_2_ARCHITECTURE_TECHNIQUE.md))** et structurés transversalement selon les **Regroupements n°3 à n°7 (bassins de ponts, gabarits, confidentialité, capteurs et 4 vagues, `§3.9`–`§3.10`)**. *Statut de cadrage : base de travail complète à approfondir template par template en Phase 3–4 avant développement.*

### 1.1. Volet « Particuliers & Famille » (1 à 28)

1. **Carnet d'échéances (Réincarnation du modèle historique) :** suivi d'éléments structurés et datés (dates automatiques de création et de modification, **`Date d'échéance`** optionnelle distincte de la **`Date prévue`**, **rappels multiples simultanés** jusqu'à plusieurs mois à l'avance), arborescence hiérarchique WBS illimitée, priorités, 8 statuts verrouillés, récurrences bornables, adaptable à tout type de suivi d'actions personnelles ou professionnelles.
2. **Bibliothèque, Objets & Collections Familiales :** inventaire de livres, disques, outillage ou collections, scan de codes-barres ISBN/EAN sans réseau par la caméra, et module de Prêts & Emprunts rattaché à l'Annuaire.
3. **Idées, Notes & Pense-bête :** capture rapide de mémos texte, notes vocales et listes d'envies sans contrainte de date, convertible en 1 clic vers un rendez-vous ou une action.
4. **Projets Personnels, Bricolage & Chantiers de la Maison :** découpage simple en sous-éléments hiérarchiques (`parentId`), étapes clés, photos d'avancement et suivi pas à pas des travaux.
5. **Livre des Comptes du Foyer & Patrimoine Simple :** finances personnelles accessibles (trésorerie disponible, dépenses récurrentes, épargne, valeur estimée des biens du foyer).
6. **Vacances, Sorties & Comptes entre Amis :** répartition équitable des dépenses partagées, valorisation simple des apports en nature (voiture, hébergement, matériel) et règlement des dettes amicales.
7. **Santé & Suivi Médical Familial (Coffre Chiffré) :** prises médicamenteuses, renouvellement d'ordonnances, relevés de constantes (tension, poids) et stockage sécurisé des ordonnances.
8. **Achats & Ventes en Ligne / Petites Annonces (LeBonCoin, Vinted, Brocante, Neuf/Occasion) :** cycle complet de bout en bout pour particuliers (*1. Annonce/Recherche ➔ 2. Contact acheteur/vendeur ➔ 3. Accord & Paiement ➔ 4. Colis expédié avec n° de suivi ➔ 5. Réception & Transaction validée*), prix convenu, frais de port et photos de l'état de l'objet.
9. **Locations & Prêts de Biens entre Particuliers (Vacances, Véhicules, Matériel) :** suivi bi-directionnel immédiat (*« Je mets en location »* ou *« Je prends en location »*), option de gratuité totale (prêt gracieux entre proches), module d'**États** adapté (*Proposition ➔ Réservé ➔ En cours ➔ Restitué ➔ Clôturé*), dates de séjour multi-journées (`date_debut` ➔ `date_fin`), calcul automatique du solde restant dû (Loyer total − Acompte versé), suivi de la caution et photos de l'état des lieux d'entrée/sortie.
10. **Entretien de la Maison & des Véhicules :** rappels hybrides temps / compteur (vidange auto à X km ou 12 mois, contrôle technique, révision chaudière, ramonage, factures d'artisans).
11. **Abonnements & Contrats du Foyer :** suivi des charges fixes (téléphonie, streaming, assurances, énergie), coût annuel consolidé et alerte 1 mois avant la date limite de résiliation.
12. **Fêtes, Cérémonies & Événements Familiaux :** compte à rebours jusqu'au jour J (mariage, anniversaire, cousinade), déroulé minute par minute du jour J et liste des intervenants/convives.
13. **Cuisine, Repas de la Semaine & Anti-Gaspi (Garde-manger / Congélateur) :** créneaux Midi/Soir, alertes de péremption (`À finir vite`), stock frigo/congélateur, matching 100 % hors-ligne sur les recettes déjà enregistrées + bouton de proposition de **recettes sur Internet** avec les ingrédients disponibles.
14. **Listes de Courses — par Types de Courses & par Magasins :** double classement instantané par **Magasin / Enseigne** et par **Type de courses / Rayon**, quantité + unité, favoris habituels en 1 tap et mode Caddie au pouce synchronisable, relié en aller-retour à l'archétype Cuisine (§3.7).
15. **Garanties, Factures SAV & Démarches Administratives / Litiges :** tickets/factures datés, calcul automatique de fin de garantie, journal des échanges et compteur de jours sans réponse pour les relances.
16. **Potager, Jardin & Soin des Plantes d'Intérieur :** suivi biologique saisonnier (semis, arrosage, rempotage, taille, récolte, hivernage), luminosité + option de **pré-remplissage automatique d'une fiche plante sur Internet** à partir de sa dénomination ou d'une photo.
17. **Habitudes, Rythme de Vie & Petits Défis Personnels :** suivi de régularité hebdomadaire sans culpabilité, séries réussies et bouton *« Pause / Vacances »*.
18. **Valises, Trousses & Checklists Réutilisables :** listes par contenant/sac réinitialisables en 1 clic avant chaque départ et rappel de péremption des trousses d'urgence.
19. **Voyages, Road-trips & Itinéraires Multi-Étapes :** étapes chronologiques multi-fuseaux horaires, titres de transport/QR accessibles hors-ligne et budget prévisionnel *(ponts `#18` Valises, `#1` RDV, `#6` Amis)*.
20. **Animaux de Compagnie & Suivi Vétérinaire :** fiches multi-animaux (puce, poids, vaccins/vermifuges cycliques, rations et consignes pet-sitter) *(ponts `#1` RDV, `#14` Courses, `#5` Comptes)*.
21. **Cadeaux, Attentions & Mémoire Anti-Doublon :** matrice Personne × Occasion verrouillable par PIN, pipeline *Idée ➔ Acheté ➔ Emballé ➔ Offert* et historique anti-doublon inter-années *(ponts `Annuaire`, `#12` Fêtes)*.
22. **Ménage, Rangement & Corvées Tournantes (Foyer / Colocation) :** rotation automatique équitable entre personnes par pièce/zone et bilan hebdomadaire équilibré *(ponts `#14` Courses, `#36` Gîtes)*.
23. **Apprentissage, Langues & Révisions Espacées :** planification automatique par intervalles croissants (`J+1`, `J+3`, `J+7`, `J+21`, `J+60`), cartes recto-verso et niveau de maîtrise *(ponts `#2` Bibliothèque, `#1` RDV)*.
24. **Sport, Entraînements & Usure d'Équipement :** séries, répétitions, allures, records personnels, minuteur de repos local et compteur km d'usure matériel *(ponts `#7` Santé, `#10` Renouvellement)*.
25. **Cave à Vin, Bocaux & Stock Longue Durée (Maturité FIFO) :** fenêtres d'apogée (*À garder ➔ Apogée ➔ À finir*), emplacement casier/étagère et décrémentation en 1 tap *(ponts `#13` Cuisine, `#12` Fêtes)*.
26. **Garde Alternée, Vie Scolaire & Coordination Familiale / Aidants :** alternance asymétrique + vacances scolaires et fiches de transmission parent/aidant *(ponts `#1` Calendrier, `#18` Sacs, `#7` Santé, `#6` Partage frais)*.
27. **Congés, RTT, Heures Supplémentaires & Ponts Optimisés :** compteurs de soldes en jours/heures et suggestion automatique des ponts optimisés autour des jours fériés *(ponts `#1` Calendrier, `#19` Voyages)*.
28. **Bénévolat, Association & Planning de Permanences :** créneaux d'engagement avec jauge de places disponibles et suivi des adhésions/cotisations *(ponts `Annuaire`, `.ics`, `#5` Comptes)*.

### 1.2. Volet « Petites entreprises, Artisans & Indépendants » (29 à 56)
29. **Interventions, Dépannages & Fiches Chantier Clients :** heure début/fin réelle vs prévue, photos Avant/Après, pièces posées et récapitulatif client HTML imprimable *(ponts `Annuaire`, `.ics`, `#30` Stock, `#31` Devis)*.
30. **Stock d'Atelier, Camionnette & Réapprovisionnement sur Seuils :** quantité consommable, seuil d'alerte mini, emplacement bac/camionnette et scan EAN entrée/sortie *(ponts `#29` Chantiers, `#40` Fournisseurs)*.
31. **Devis, Factures & Relances Clients TPE (Simple, sans usine comptable) :** pipeline *Demande ➔ Devis ➔ Acompte ➔ Réalisé ➔ Facture ➔ Payée*, compteur de retard et document A4 HTML *(ponts `#29`, `#5` Comptes, `#56` Litiges)*.
32. **Flotte de Véhicules & Matériel Partagé d'Équipe :** réservation anti-double-affectation entre équipiers, relevé km/heures et signalement de panne *(ponts `#10` Entretien, `#1` Calendrier, `#48` Indemnités km)*.
33. **Calendrier Éditorial, Contenus & Communication Locale :** pipeline *Idée ➔ Rédaction ➔ Visuels ➔ Programmé ➔ Publié* multi-supports et recyclage saisonnier *(ponts `#3` Idées, `#29` Photos chantiers)*.
34. **Prises de RDV Clientèle & Fiches Habitudes (Salon, Cabinet, Bien-être) :** durée par prestation, temps tampon nettoyage/désinfection, préférences client et relance de retour à X semaines *(ponts `Annuaire`, `.ics`)*.
35. **Commandes Sur-Mesure & Fabrications Atelier :** cotes/personnalisation/allergènes, date butoir de retrait, acompte versé et suivi *Atelier ➔ Finitions ➔ Prêt à retirer ➔ Remis* *(pont `#31` Factures)*.
36. **Gîtes, Chambres d'Hôtes & Meublés :** calendrier multi-hébergements sans chevauchement, battement automatique de ménage (`#22`), calcul de taxe de séjour et arrivée autonome *(ponts `#22`, `#5` Comptes)*.
37. **SAV Comptoir, Réparations & Matériel de Courtoisie :** ticket de dépôt client, panne déclarée, attente pièce, prêt d'un appareil de remplacement et avis de mise à disposition *(ponts `#2` Prêts, `Annuaire`)*.
38. **Marchés, Foires, Salons & Ventes Éphémères :** calendrier d'emplacements avec n° de place, redevance, météo prévue, checklist chargement stand (`#18`) et rentabilité nette par marché *(ponts `#18`, `#5` Comptes)*.
39. **Prospects, Demandes Entrantes & Bouche-à-Oreille :** pipeline commercial doux avant devis (*Premier contact ➔ Visite calée ➔ Relance J+7 ➔ Converti / Sans suite*) et suivi d'apporteur d'affaires *(ponts `Annuaire`, `#31`)*.
40. **Fournisseurs, Commandes Réassort & Comparatif Délais/Prix :** franco de port, délais réels constatés, historique des prix unitaires et contrôle de réception partielle *(ponts `#30` Stock, `#5` Comptes)*.
41. **Sous-Traitants & Coordination Inter-Corps de Métier :** enchaînement et dépendance bloquante entre intervenants d'un même chantier, plus validité des attestations *(ponts `Annuaire`, `#29`)*.
42. **Planning d'Équipe, Astres & Remplacements :** répartition des plages d'ouverture, tours de garde/astreinte rémunérés et repos compensateurs pour petite équipe *(ponts `#1` Calendrier, `#27`)*.
43. **Pointage & Forfaits d'Heures Prépayés :** chronomètre local ou saisie par tranches sur enveloppes prépayées (`X h / forfait`), alerte à 80 % et justificatif vers facture *(pont `#31`)*.
44. **Traçabilité Hygiène, Chaîne du Froid & Nettoyage (HACCP simplifié) :** relevés horodatés de températures frigo/congélateur, DLC d'ouverture et fiches de désinfection signables pour contrôle sanitaire.
45. **Sécurité, Équipements de Protection (EPI) & Habilitations :** échéances CACES, SST, extincteurs, harnais et vérifications réglementaires avec alerte d'interdiction d'emploi si expiré.
46. **Formations, Ateliers & Suivi des Participants :** sessions datées avec jauge d'inscrits/liste d'attente, feuille d'émargement HTML imprimable et attestation de présence *(ponts `Annuaire`, `.ics`)*.
47. **Échéances Fiscales, Sociales, Assurances & Baux TPE :** calendrier TVA, URSSAF, CFE, RC Pro, décennale et loyers avec estimation de provision à mettre de côté *(pont `#5` Trésorerie)*.
48. **Notes de Frais, Indemnités Kilométriques & Export Comptable :** photo rapide du ticket terrain, ventilation HT/TVA simple, barème km véhicule (`#32`) et lot mensuel prêt pour le comptable *(ponts `#32`, `#5`)*.
49. **Dépôt-Vente, Consignation & Rétrocession Créateurs :** suivi des articles confiés, taux de commission, état vendu/invendu et bordereau de reversement périodique *(ponts `Annuaire`, `#5`)*.
50. **Lots de Production, Récoltes & Artisanat Alimentaire :** numéros de lots de production/récolte, rendement par parcelle/ruche/fournée et calibrage pour vente directe *(ponts `#38` Marchés, `#44` Traçabilité)*.
51. **Tournages, Séances Photo & Livraison de Livrables :** repérage, autorisation d'image, checklist matériel (`#18`), suivi *Tri ➔ Retouche ➔ Galerie envoyée ➔ Archivé* et échéance sauvegarde *(ponts `#18`, `#31`)*.
52. **Contrats d'Entretien & Maintenance Clientèle Récurrents :** portefeuille de contrats payés par les clients (visites trimestrielles/annuelles), génération automatique de la prochaine visite et reconduction *(ponts `#29`, `#31`)*.
53. **Tournées de Nettoyage & Conciergerie Multi-Sites :** tournée par adresse avec codes d'accès/boîte à clés en coffre chiffré, checklist du site et signalement incident avec photo *(ponts `#22`, `#36`)*.
54. **Livraisons Locales, Tournées & Emballages Consignés :** ordre de passage par secteur, créneau promis, preuve de dépôt (photo/nom) et suivi des bacs/emballages consignés *(pont `#35`)*.
55. **Bons Cadeaux, Avoirs & Fidélité Locale :** suivi des bons émis (n°, solde restant, date d'expiration) et opérations promotionnelles locales sans logiciel de caisse lourd *(pont `#5` Comptes)*.
56. **Réclamations Clients, Sinistres & Litiges Assurance Pro :** ouverture de dossier SAV/sinistre client, chronologie horodatée, photos constat, suivi expertise et avoir/geste accordé *(ponts `#31`, `Annuaire`)*.

---

## 2. Les 4 Régimes Temporels Transversaux, Champs Temporels Socle & Rappels Multi-Mois

Chaque élément peut adopter l'un des 4 régimes temporels ci-dessous, quel que soit le Carnet d'appartenance :

1. **Horaire strict :** date et créneau horaire définis (`YYYY-MM-DD HH:mm` ➔ `HH:mm`), avec calcul de durée en minutes et détection des chevauchements.
2. **Journée entière :** actif sur une date donnée du matin au soir, sans heure bloquante (ex. anniversaire, fête, jalon quotidien).
3. **Multi-journées :** élément s'étendant sur une plage de dates consécutives (`date_debut` ➔ `date_fin`), matérialisé par une barre continue sur les vues calendriers (ex. vacances, congrès, chantier).
4. **Intemporel (sans date) :** élément conservé en réserve ou en liste thématique, positionnable dans le temps par simple glisser-déposer sur le calendrier.
- **Champs temporels communs du Socle & Rappels multiples (`Arbitrage n°26`) :**
  - *`Date de création` (`created_at_ms`) & `Date de modification` (`updated_at_ms`) :* automatiques et en lecture seule sur 100 % des Carnets (`updated_at_ms` recalculée uniquement sur modification réelle d'un champ métier, jamais sur synchro ou réindexation technique) ; disponibles en fiche détaillée, tris, filtres et exports `DataDictionary` (masquées par défaut sur la ligne compacte de liste).
  - *`Date d'échéance` (`due_local` / `due_utc_ms`) :* champ optionnel **distinct de la `Date prévue` (`start_local` / `end_local`)** — un élément pourvu d'une échéance seule apparaît tout de même dans les Calendriers à sa date d'échéance et passe en retard une fois dépassée.
  - *`Rappel` (multi-occurrences jusqu'à plusieurs mois à l'avance) :* un élément peut porter **1 ou plusieurs rappels simultanés** avec libellé court optionnel *(ex. `-3 mois` « Prendre RDV entretien garagiste » + `-1 mois` « Prendre RDV contrôle technique » + `-2 jours` « Préparer documents »)*, relatifs à la date prévue ou à l'échéance en **minutes, heures, jours, semaines ET mois** *(saisie numérique libre permettant plusieurs mois d'avance)* **et/ou à date-heure fixe** ; restitution via alertes in-app, Vue Journée, notifications navigateur app ouverte et export **`VALARM`** en `.ics` dès l'`Étape 4`, puis alarmes natives fiables en arrière-plan au `Jalon E.6`. Activé nativement dans le Carnet `#1` et réutilisable par tout Carnet temporel.
- **Limites facultatives de fin de récurrence (`RecurrenceEndRule`) :** laissées **vides par défaut (`Sans fin`, rétrocompatibilité v1 à 100 %)**, ou configurables selon **1 seul critère actif** choisi par l'utilisateur pour borner proprement une série : **(a) Date de fin** *(inclusive)*, **(b) Durée maximale** *(nombre d'unités en jours, semaines, mois ou années à compter de la date de départ)*, ou **(c) Nombre maximal de répétitions** *(entier `>= 1`, **1ʳᵉ occurrence incluse**, compatible RFC 5545 `UNTIL`/`COUNT` pour la passerelle `.ics`)*. Une série récurrente active générant encore des occurrences futures ne peut pas être archivée ; elle devient éligible au statut **`Archivable`** dès la clôture de sa dernière occurrence.

---

## 3. Interactions et Maillage Inter-Carnets

### 3.1. Gestion native des Prêts & Emprunts
- Tout élément d'un Carnet *Bibliothèque / Objets* peut être marqué comme **Prêté** ou **Emprunté**.
- Liaison directe avec une fiche de la **Table des Ressources / Annuaire des Personnes** (*« Prêté à : Marc D. — Date limite de restitution : 15/12/2026 »*).
- L'échéance de restitution apparaît automatiquement dans la vue fusionnée de l'utilisateur à la date prévue avec un rappel visuel, sans double saisie.

### 3.2. Maillage d'éléments et références croisées (« Liens transversaux »)
- Possibilité d'associer un élément d'un Carnet donné à un ou plusieurs éléments d'autres Carnets (*ex. un Rendez-vous « RDV Notaire » lié à un élément de Idées « Questions succession » et à une Archive « Titre de propriété »*).
- Un clic sur la puce de référence croisée ouvre directement la fiche liée dans son Carnet respectif.
- **Intégrité des identifiants (`UUIDv7`) & liens rompus en 3 états (`Arbitrage n°26`) :** un identifiant supprimé n'est **jamais réutilisé** (`UUIDv7` 128 bits, `0 %` de risque de réattribution). **(1) Cible en Corbeille (`status_code = 'supprime'`) :** le lien est préservé avec une pastille discrète `(En corbeille)` et se rétablit automatiquement en cas de restauration ; **(2) Avant purge définitive :** le dialogue de double confirmation avertit explicitement du nombre de liens entrants pointant vers l'élément, le contact ou le Carnet ; **(3) Après purge définitive :** un instantané minimal `target_label_snapshot` *(strictement exclu pour les titres secrets d'un Carnet chiffré/verrouillé `vault_scope`)* affiche proprement **`[Nom d'origine] (Élément supprimé)`** sans erreur ni crash, avec les actions 1 clic **`[ Retirer ce lien ]`** ou **`[ Remplacer / Réassocier ]`**.

### 3.3. Détection préventive des chevauchements horaires
- Lors de la saisie d'un créneau horaire dans un Carnet actif, l'application vérifie en local les autres Carnets ouverts et affiche un avertissement discret non bloquant en cas de collision (*« Conflit détecté : Dentiste (14h00–14h45) dans Agenda Perso »*).

### 3.4. Transformateur et transfert d'éléments inter-types / inter-Carnets
- Commande *« Transférer / Convertir vers… »* permettant de transformer une note rapide en rendez-vous horaire ou en élément de projet sans perte de métadonnées, descriptions ou médias attachés.
- **Copie ou déplacement vers un autre Carnet (`Copier / Déplacer`) :** lorsque les éléments effectivement sélectionnés (descendance incluse) utilisent des données d'une brique absente du Carnet de destination, l'utilisateur en est informé avec choix pré-coché d'activer cette brique et de créer ses champs/tables manquants **avant** le transfert, afin que le Carnet de destination gère intégralement ces données à son ouverture suivante (contrat générique des briques détaillé dans l'Annexe 2 Architecture Technique [`ANNEXE_2_ARCHITECTURE_TECHNIQUE.md §6.1`](./ANNEXE_2_ARCHITECTURE_TECHNIQUE.md)).

### 3.5. Scan de codes-barres 100 % hors-ligne
- Intégration de l'API navigateur native `BarcodeDetector` (avec repli local Wasm léger) pour lire les codes ISBN / EAN via la caméra sans connexion internet et pré-remplir les fiches d'inventaire.

### 3.6. Séparation « Statuts système » / Module « États personnalisés », Propagation WBS, Gouvernance Multi-Utilisateurs & Briques Transverses Obligatoires (`Archivage`, `Dédoublonnage`, `Progression fluide`)
- **Socle permanent des 8 Statuts système (hors modules) :** présents en permanence dans tous les Carnets avec gestion complète dans les Paramètres du Carnet (en référence historique `v1` dans `/reference_historique_v1/src/ui/modals/settingsAndRefTablesModal.ts` et `#modal-parametres`, désormais gérée via `spaces` et `src/ui-kit/`) : **`Activé`** *(ex-`Active`)*, **`Nouveau`** *(création vocale micro)*, **`En attente`**, **`Bloqué`** *(ex-`Blocage`)*, **`Reporté`**, **`Terminé`**, **`Archivable`** *(teinte Sarcelle WCAG AA, placé entre `Terminé` et `Supprimé`)*, **`Supprimé`**.
  - *Masquage par défaut indépendant (`Terminé` vs `Archivable`) :* les éléments **`Archivable`** sont masqués par défaut au même titre que les **`Terminé`** (`hide_archivable_par_defaut = true`), mais leur affichage/masquage, leur comptabilisation dans les compteurs/totaux et leur sélection en lot se pilotent de manière **totalement indépendante** de `Terminé`.
  - *Règles métier d'`Archivable` :* exclu des alertes de retard, de la charge journalière et des conflits horaires ; aucun repli si un élément est créé directement à `Terminé`, `Archivable` ou `Supprimé` ; avertissement doux si un parent WBS passe à `Archivable` alors qu'il possède des sous-éléments actifs ; protégé contre toute purge automatique de la Corbeille ; lors d'une migration `v1 ➔ v2`, aucun écrasement ni collision avec un éventuel état personnalisé v1 nommé *« Archivable »*. Les occurrences récurrentes conservent toujours le statut présent de l'élément source (statut avant cochage lors de la complétion).
- **Propagation WBS lors d'une modification du parent (`Arbitrage n°26`, règles complètes dans [`REGLES_CONCEPTION_DEV.md §4.1`](./REGLES_CONCEPTION_DEV.md)) :**
  - *Dates / échéance :* sous-éléments inchangés par défaut, proposition contextuelle **`Décaler les sous-éléments datés du même écart`** en cas de déplacement temporel du parent, et alerte douce si la nouvelle échéance du parent précède un sous-élément actif.
  - *Statuts :* clôture/Corbeille du parent (`Terminé`, `Archivable`, `Supprimé`) avec sous-éléments actifs ➔ choix explicite (`Appliquer à toute la descendance active` ou `Annuler`, double confirmation sur purge) ; statuts intermédiaires (`En attente`, `Bloqué`, `Reporté`) ➔ inchangés par défaut avec case optionnelle pour la descendance active ; réouverture d'un sous-élément sous parent `Terminé` ➔ réouverture automatique du parent (`Undo` inclus).
  - *Champs organisationnels, récurrence & transferts :* titre/description/médias propres au parent ; priorité/catégories/acteurs/états jamais écrasés silencieusement (action explicite **`Appliquer aux sous-éléments actifs`**) ; récurrence du parent régissant la branche ; déplacement, copie, duplication, archivage et transfert inter-Carnets toujours atomiques sur toute la branche WBS (zéro orphelin, `1` transaction `Undo`).
- **Gouvernance Multi-Utilisateurs, Catégories de Carnets, Badge de partage & Lecture seule stricte (`Arbitrages n°26–27`, 100 % silencieuse en solo, UI multi-utilisateurs complète en `Étape 5`) :**
  - 1ᵉʳ utilisateur créé = **Administrateur des données** par défaut (multi-admins égaux, règle anti-blocage interdisant de rétrograder ou supprimer le dernier admin actif) ; mode applicatif (`Simple` [défaut] vs `Expert`) attribué par profil par un admin ; chaque nouveau Carnet est **Privé par défaut** (invisible aux autres, y compris admins) tant qu'il n'est pas passé **`Partagé`** ou **`Public`** ; accès automatique aux futurs nouveaux Carnets **`Public`** positionné sur **`Lecture seule` par défaut** ; `3` droits distincts de création/partage ; et en **`Lecture seule`**, disparition complète de toute possibilité de création, modification et suppression dans l'interface avec message discret en entête du Carnet (`REGLES_UI.md §1.3 & §5.1`).
  - *Catégories de Carnets (`Option A1` + `Option B1`) & Badge discret de partage :* les Carnets peuvent être rangés dans un **catalogue modifiable de catégories** (`spaces`, `kind = 'shared_catalog'`) ; le créateur choisit la catégorie par défaut et chaque utilisateur peut la reclasser personnellement dans son profil sans impacter les autres (`A1`). Le sélecteur reste une liste plate tant qu'aucune catégorie n'est utilisée (ou `<= 3` Carnets), puis affiche des **sections repliables par catégorie + « Sans catégorie »** (`B1`). En mode multi-utilisateurs/partagé uniquement (strictement masqué en solo), un **badge discret de mode de partage** (`Privé` / `Partagé` / `Public`) apparaît en en-tête de Carnet, combiné proprement avec `Lecture seule` si applicable (`REGLES_UI.md §5.1`).
- **Brique Transverse Paresseuse d'Archivage Hybride (`1C` + `2A`, implémentée en `Étape 5`, zéro bouton grisé avant) :**
  - *Statut architectural (`2A`) :* brique dédiée chargée paresseusement (`import()`, `0` octet au boot), **toujours active dans 100 % des Carnets, jamais désélectionnable et masquée de « Sélection de modules… »** (zéro risque de purge accidentelle « Zéro Trace » d'archives).
  - *Niveau 1 — Archivage logique interne :* sortie des vues quotidiennes avec estampille `archived_at_ms`, conservation dans SQLite, recherche en 1 clic via *« Inclure les archives »* et désarchivage 100 % réversible.
  - *Niveau 2 — Sortie physique externe (« Carton au grenier ») par lot à tout moment :* exécutable à n'importe quelle date (non limitée à l'année), soit à partir de **lots proposés** (période, ancienneté, branche WBS/projet clos, volume médias), soit depuis une **sélection multiple libre sur filtres multicritères**, produisant un fichier autonome `.cami-archive.zip` / `snapshots/archive_<lot>.pack` **obligatoirement vérifié en relecture `SHA-256` avant tout allègement local** (`storage_state = 'archived_cold'`), consultable en lecture seule dans Cami et compatible avec un chargement asymétrique par appareil (smartphone léger vs PC complet).
  - *Garde-fous transversaux :* scellement probant non modifiable (`sealed_hash` `SHA-256` + rectificatif lié via `links`) pour `#31` Factures, `#44` HACCP, `#45` EPI, `#48` Notes de frais, `#15` Garanties, `#56` Sinistres ; garde-fou financier (blocage si `solde_du > 0` ou bien détenu + solde d'ouverture reporté avant sortie physique) ; préservation des `links` avec pastille `(Archivé)` ; cohérence de branche WBS ; chiffrement `AES-GCM-256` conservé dans l'archive externe si `vault_scope` actif ; protection des médias archivés contre le GC de Corbeille.
- **Brique Transverse Paresseuse de Dédoublonnage (`9ᵉ` brique socle obligatoire `alwaysActive: true`, `Arbitrage n°25`) :**
  - *Statut & disponibilité permanente :* chargée paresseusement (`import()`, `0` octet au boot, calculs dans `ComputeWorker`), toujours active de façon transparente dans tous les Carnets et masquée de *Sélection de modules* standard *(inspectable en Mode Développeur)*. Déclenchée **automatiquement quand utile** *(restauration `.zip`, alerte douce non bloquante à la création/duplication intra-Carnet ou inter-Carnets, import CSV/`.xlsx`, migration `v1 ➔ v2`)* **ou à la demande** depuis `Outils` / Modale 3 (*Ce Carnet* ou *Tous mes Carnets accessibles*, en respectant l'isolation cryptographique absolue des Carnets chiffrés `vault_scope` verrouillés).
  - *Classification stricte en 3 catégories :* **(1) Vrais doublons** *(identiques à 100 % y compris dates/heures/statut/contenu)* pré-cochés pour fusion avec aperçu transparent et rattachement automatique des sous-éléments WBS, liens et médias ; **(2) Faux doublons valides** *(même titre à des dates/périodes différentes et cohérentes)* conservés à `100 %` sans bruit *(+ réparation silencieuse en `UUIDv7` distincts si anciens `uid` v1 clonés)* ; **(3) Faux doublons invalides / Doublons suspects** *(ex. 2 « Contrôle annuel » dans la même année, 2 complétions dans la même période, ou même titre + même date avec détails divergents)* jamais supprimés automatiquement, arbitrés côte à côte (*Garder A*, *Garder B*, *Fusionner A + compléments de B*, *Relier par `links`* en inter-Carnets, ou *Tout conserver* par défaut sécuritaire avec mémoire anti-répétition des paires validées).
- **Brique Transverse Paresseuse de Progression Fluide (`10ᵉ` brique socle obligatoire `alwaysActive: true`, `progress-feedback`, `Arbitrage n°26`) :**
  - *Statut & usage universel (câblée dès le Socle `Étape 3`) :* transparente sur 100 % des Carnets et opérations globales longues (auth/OAuth, `DeltaSync`, `.zip`, `.xlsx`/CSV/`.ics`, `deduplication`, migration `v1 ➔ v2`, chiffrement, archivage), masquée de *Sélection de modules* standard *(inspectable en Mode Développeur)*. Délai anti-clignotement `250 ms`, mouvement fluide `60 fps` sans saccade ni retour arrière, flux continu sans faux `%` lors d'une attente externe opaque puis transition fluide vers `%` réel lissé (`0 % ➔ 100 %`), barre fine sous l'en-tête (arrière-plan) ou panneau dédié avec étape claire et bouton `[ Annuler ]` si annulable (`REGLES_UI.md §5.4`).
- **1er Module indépendant sélectionnable « États personnalisés » (`Sélection de modules`) :**
  - *Usage universel et liberté totale :* étapes d'avancement ou états matériels (`cassé`, `réparable`, `disparu`, `neuf`, `emballé`, etc.) — **aucun état n'est verrouillé**.
  - *Modèles prêts à l'emploi + Modèle `Vierge` :* Standard, Achats & Ventes entre particuliers, Prêts & Locations, État matériel & Entretien, et un modèle **`Vierge`** enrichissable de zéro ; double confirmation avant modification/fusion/suppression si un modèle existait déjà.
  - *Affichage sobre :* badge d'état affiché **juste à gauche du badge de statut** (zéro encombrement de la ligne 1, zéro interaction rapide tactile/clic sur le badge).
  - *Cycle de vie par Carnet :* à l'ouverture ou l'import d'un ancien Carnet contenant des libellés ou données d'une brique non encore sélectionnée, l'utilisateur est averti avant récupération avec proposition pré-cochée de resélectionner la brique et choix individuel par brique ; toute brique laissée décochée entraîne une perte définitive de ses données (considérées comme obsolètes) après **double confirmation**. À la désélection volontaire, **double confirmation** puis purge totale remettant le Carnet sans aucune trace dans l'état exact où il n'aurait jamais reçu le module, sans toucher aux Statuts système ni aux autres briques actives (cadre technique général des briques dans l'Annexe 2 [`ANNEXE_2_ARCHITECTURE_TECHNIQUE.md §6.1`](./ANNEXE_2_ARCHITECTURE_TECHNIQUE.md)).
  - *Propriétés financières :* les notions de *solde restant dû* et de *gratuité totale* restent propres aux archétypes financiers et transactionnels (Comptes `#5`, Amis `#6`, Occasion `#8`, Locations `#9` et équivalents TPE `#31`, `#35`, `#36`, `#48`, `#49`, `#55`) et ne font pas partie de ce module.

### 3.7. Boucle bidirectionnelle `Cuisine ⇄ Listes de Courses` & Connecteurs gratuits non figés
- **Aller-retour `Cuisine ⇄ Courses` :** *Sens 1 (`Cuisine ➔ Courses`)* envoie les ingrédients manquants (quantité + unité) vers le Carnet Listes de Courses ; *Sens 2 (`Courses ➔ Cuisine`)* à la clôture du caddie réapprovisionne automatiquement l'inventaire Cuisine pour les rayons alimentaires configurés, y compris les nouveaux produits ajoutés librement en magasin.
- **Connecteurs Internet gratuits, optionnels et non figés (`Cuisine` & `Plantes`) :** matching 100 % hors-ligne sur les données locales ; en ligne, annuaire de sources ouvertes gratuites et connecteur photo optionnel (type *Pl@ntNet*) configurables, ordonnables et modifiables par l'utilisateur avec bascule automatique et mise en cache locale à vie.

### 3.8. Notice explicative particulière de chaque template d'archétype
- Tout archétype proposé sous forme de template embarque sa propre notice claire présentée automatiquement à la **1ʳᵉ ouverture** (avec option *« Ne plus afficher automatiquement »*).
- Dans le **Menu Principal ➔ section `Documentation`** (au même endroit que `Mode d'emploi complet (HTML)`, précaché hors-ligne et ouvert dans un nouvel onglet), l'utilisateur accède à l'**ensemble des notices HTML autonomes de tous les archétypes disponibles** (avec mise en avant de l'archétype actif) pour découvrir librement toutes les possibilités de l'application.

### 3.9. Regroupement n°3 — Pivot Central de Convergence & 6 Bassins de Ponts Inter-Carnets
S'appuyant sur le **Magasin Canonique Indépendant du Code** (`records`, `links`, `spaces` / `shared_catalogs`, `facets.<brique_id>`, sans silo entre Carnets — [`ANNEXE_2 §2`](./ANNEXE_2_ARCHITECTURE_TECHNIQUE.md)), les 56 archétypes échangent leurs données sans double saisie autour d'un **Pivot Central** et de **6 Bassins fonctionnels** :
- **Pivot Central de Convergence *(+ `Annuaire` & `.ics` transversaux)* :**
  - *Temps (`#1` Carnet d'échéances & Calendriers fusionnés) :* lecture directe de toutes les dates/échéances émises par les autres Carnets (`#2`, `#20`, `#23`, `#29`, `#34`, `#36`, `#46`, `#47`, `.ics`).
  - *Argent (`#5` Livre des Comptes & Trésorerie) :* consolidation sans double comptage de tous les flux financiers (`#8`, `#9`, `#11`, `#19`, `#28`, `#31`, `#38`, `#40`, `#48`, `#49`, `#55`).
  - *Sas d'entrée (`#3` Idées, Notes & Pense-bête) :* capture rapide convertible en 1 clic vers tout autre Carnet (`#4`, `#13`, `#21`, `#33`, `#39`).
- **Les 6 Bassins de Ponts Inter-Carnets :**
  1. *Flux Matières, Consommation, DLC & Réassort :* Foyer (`#16` Potager ➔ `#13` Cuisine ⇄ `#14` Courses ; `#25` Cave FIFO ⇄ `#13` / `#12` ; `#20` Animaux & `#22` Ménage ➔ `#14`) et TPE (`#50` Lots prod. ➔ `#44` HACCP / `#38` Marchés / `#54` Livraisons ; `#30` Stock Atelier ⇄ `#40` Fournisseurs ➔ `#29` / `#35` / `#37`).
  2. *Chaîne Commerciale & Prestation Clientèle :* `#39` Prospects ➔ `#31` Devis ➔ (`#29` Chantiers / `#35` Sur-Mesure / `#43` Heures / `#51` Photo) ➔ `#31` Factures ➔ `#5` Comptes *(repli `#37` SAV / `#56` Litiges Pro)* ; plus `#41` Sous-Traitants ⇄ `#29`, `#52` Contrats ➔ `#29`, `#33` Éditorial ⇄ `#29`/`#51`.
  3. *Biens Physiques, Flotte, Usure & Checklists :* `#2` Objets ⇄ `#9` Locations / `#37` Courtoisie / `#49` Dépôt-Vente ; `#10` Entretien ⇄ `#32` Flotte ➔ `#48` Indemnités Km *(+ `#24` Usure sport, `#45` EPI)* ; `#18` Valises/Checklists ➔ `#19` Voyages, `#26` Sacs garde, `#38` Stand marchés, `#51` Sac photo.
  4. *Foyer, Séjours, Famille & Coordination Humaine :* `#12` Fêtes ⇄ `#21` Cadeaux / `#13` Cuisine / `#25` Cave / `#6` Amis ; `#19` Voyages ⇄ `#27` Congés + `#6` Amis + `#20` Pet-sitting ; `#26` Garde alternée/Aidants ⇄ `#1` + `#7` Santé + `#6` ; `#22` Ménage tournant ➔ `#36` Gîtes *(battement)* & `#53` Conciergerie.
  5. *Temps Humain, Équipes, Droits & Contrats :* `#27` Congés/RTT ⇄ `#42` Planning d'Équipe ; `#28` Bénévolat ⇄ `#46` Formations *(jauges + `.ics`)* ; `#43` Heures ➔ `#31` ; `#47` Échéances TPE ➔ `#5` ; `#11` Abonnements Foyer ⇄ `#15` Garanties/Litiges Perso.
  6. *Connaissance, Habitudes & Fidélisation :* `#2` Bibliothèque ➔ `#23` Révisions Espacées ; `#17` Habitudes ⇄ `#24` Sport / `#7` Santé ; `#55` Bons Cadeaux/Avoirs ⇄ `#34` RDV Clientèle / `#35` Sur-Mesure.

### 3.10. Regroupements Complémentaires de Conception (`n°4 à n°7` — à intégrer à l'approfondissement)
1. **Regroupement n°4 — Par Gabarit d'Écran d'ouverture (`6` gabarits visuels) :**
   - *Grille horaire / Calendrier :* `#1`, `#19`, `#27`, `#28`, `#32`, `#34`, `#36`, `#42`, `#46`.
   - *Tableau / Colonnes d'avancement (`Étape 1 ➔ N`) :* `#4`, `#8`, `#15`, `#29`, `#33`, `#35`, `#39`, `#41`, `#51`, `#56`.
   - *Compteurs rapides `+1 / -1` au pouce (Stock & Seuils) :* `#13`, `#14`, `#25`, `#30`, `#40`, `#44`, `#50`.
   - *Checklist 1-clic & Tournées :* `#17`, `#18`, `#22`, `#38`, `#53`, `#54`.
   - *Galerie visuelle / Fiches illustrées :* `#2`, `#16`, `#20`, `#37`, `#49`.
   - *Tableau chiffré / Matrice :* `#5`, `#6`, `#9`, `#21`, `#31`, `#43`, `#47`, `#48`, `#55` *(+ saisie libre `#3`)*.
2. **Regroupement n°5 — Par Niveau de Confidentialité & Valeur Probante :**
   - *Partage facile (famille/équipe/public) :* `#13`, `#14`, `#18`, `#28`, `#33`, `#46`.
   - *Coffre chiffré / Code PIN recommandé par défaut :* `#7` Santé, `#21` Cadeaux *(anti-indiscrétion)*, `#53` Codes d'accès conciergerie, `#5`/`#47` Finances & Fisc, `#56` Sinistres.
   - *Archive horodatée non modifiable (valeur justificative) :* `#44` HACCP, `#45` Sécurité/EPI, `#31` Factures, `#48` Notes de frais.
3. **Regroupement n°6 — Par Capteurs Matériels & Terrain :**
   - *Photo / Scan Caméra (ISBN/EAN, Avant/Après, tickets) :* `#2`, `#8`, `#9`, `#16`, `#29`, `#30`, `#48`, `#51`, `#54`.
   - *Dictée vocale rapide mains prises :* `#3` Idées au vol, `#14` Courses, `#29` Compte-rendu chantier, `#39` Mémo prospect.
   - *Chronomètre / Minuteur local :* `#24` Sport, `#43` Pointage heures, `#13` Cuisine *(cuisson)*.
4. **Regroupement n°7 — Par Vagues de Priorité de Développement :**
   - *Vague 1 (Noyau Pivot) :* `#1` Carnet d'échéances, `#3` Idées, `#5` Comptes, `#2` Objets/Prêts, `#4` Projets.
   - *Vague 2 (Champions quotidien & artisans) :* `#13`/`#14` *(Cuisine ⇄ Courses)*, `#10`/`#11` *(Entretien/Abonnements)*, `#29`/`#30`/`#31` *(Chantiers + Stock + Devis/Factures)*.
   - *Vague 3 (Grappes rapides via briques V1–V2) :* `#8`, `#9`, `#19`, `#22`, `#34`, `#36`, `#48`, etc.
   - *Vague 4 (Spécialistes de niche) :* `#25` Cave FIFO, `#44` HACCP, `#49` Dépôt-vente, `#50` Lots production, etc.

---

## 4. Modèles Fonctionnels Approfondis des Cas Complexes

### 4.1. Le cas du Voilier — Modèle des 4 facettes (`Poste unique` + `Étiquettes / Biens hérités`)
Pour résoudre le rattachement multicritères sans jargon complexe ni double comptage :
1. **Poste principal / Nature économique (`1 choix unique obligatoire`) :** nature intrinsèque de l'opération (*Entretien, Assurance, Carburant, Amortissement, Achat d'actif, Taxe portuaire*). Sert **exclusivement** aux balances comptables exactes à 100 % (*« Où passe mon argent ? »*).
2. **Bien / Actif rattaché (`optionnel`) :** lien direct avec l'objet physique (*Voilier « Éole »*).
3. **Étiquettes / Domaines hérités (`choix multiples facultatifs`) :** héritage automatique des domaines portés par le bien (*Loisirs* + *Transports maritimes*) sans ressaisie à chaque opération. Les vues par projet/étiquette affichent ce périmètre dédié sans jamais additionner plusieurs étiquettes chevauchantes dans les totaux globaux réels.
4. **Régime / finalité & Rendement net :** marquage *Usage Privé pur* vs *Mise en location / Activité rémunératrice* avec calcul automatisé du rendement locatif net ($\text{Rendement Net} = \text{Recettes locatives perçues} - \text{Charges réelles directes}$) et indicateur du taux de couverture des charges annuelles ($\frac{\text{Recettes}}{\text{Charges}} \times 100$).

### 4.2. Livre des Comptes, Patrimoine & Simulateur « Et si ? »
- **Modèle en double prévisionnel & Simulateur pluriannuel non destructif :**
  - *Prévisionnel de Trésorerie :* suivi au centime près des flux d'encaissement et de décaissement réels (*« Ce que j'aurai sur mes comptes »*).
  - *Prévisionnel de Résultat & Patrimoine Net :* amortissements, décotes et intérêts d'emprunts (*« Ce que je vaudrai au total »*).
  - *Simulateur « Et si ? » (1 à 10 ans) :* comparaison de scénarios pluriannuels virtuels isolés des écritures réelles (avec curseur optionnel d'inflation à `0 %` par défaut).
- **Patrimoine en 4 poches, Quote-part & Placements unitaires :** Liquidités, Placements & Actifs financiers, Biens matériels & Immobiliers réévalués, Dettes & Emprunts résiduels. Chaque bien ou placement supporte une **quote-part de détention (`%`, `100 %` par défaut)** et, pour les placements, le choix entre **Solde global réévalué** ou **Suivi unitaire `Quantité × Valeur` hors-ligne** (quantités décimales autorisées, arrondi exact au centime et historique daté des valorisations).

### 4.3. Comptes Vacances & Séjours entre Amis
- **Solidarité et parts pondérées :** chaque participant dispose d'un coefficient ou d'une part personnalisée (adulte, enfant, présence partielle en jours).
- **Gestion des Dettes à postériori avec intérêts (multi-modalités) :**
  - *Calcul journalier exact au centime près :* formule $\text{Intérêts} = C \times t \times \frac{j}{365}$ ($C$ capital restant, $t$ taux annuel, $j$ jours réels écoulés) sans dérive flottante.
  - *Modalités d'amortissement flexibles :* mensualités fixes d'amortissement ou remboursement *in fine*.
  - *Supplément forfaitaire fixe :* montant forfaitaire convenu d'avance en substitution ou complément des intérêts.
  - *Avance multi-prêteurs :* dette unique ventilée solidairement entre plusieurs amis prêteurs avec montant/part nominative par prêteur.
  - *Remboursement anticipé partiel ou total :* recalcul instantané du capital restant dû et des intérêts futurs sans pénalité.
  - *Rappel doux d'échéance :* inscription automatique discrète de la date convenue dans l'agenda sans alerte agressive.
- **Valorisation des apports en nature réutilisables :**
  - *Crédit direct en euros :* valorisation brute injectée au pot commun comme une dépense avancée par l'apporteur.
  - *Barème unitaire paramétrable :* calcul automatique à l'unité (indemnité kilométrique pour trajet partagé, forfait par nuitée pour logement, forfait par jour pour matériel/véhicule).
  - *Abattement de coefficient de participation :* réduction ou exonération ciblée de la quote-part de l'hôte sur le poste concerné (ex. part hébergement = 0).
  - *Fiches modèles réutilisables (Annuaire des Ressources) :* mémorisation dans l'Annuaire d'équipements ou logements avec leur barème par défaut, réutilisables pour tout futur séjour.

---

## 5. Les 9 Vues d'Interface Cibles, « Carnet combiné », Écran d'Accueil & Gabarits d'Export

- **Écran d'Accueil au premier lancement (`First-Run`) :** lorsqu'aucun Carnet n'existe encore dans la base locale, l'application accueille l'utilisateur avec un message rassurant sur son fonctionnement libre, gratuit et 100 % hors-ligne sans compte obligatoire, et propose deux actions immédiates : **`[ + Créer mon premier Carnet ]`** (ouverture du catalogue des 56 modèles avec mise en avant du modèle `#1 Carnet d'échéances`) et **`[ 📥 Importer une sauvegarde v1 ou externe ]`** (reprise complète d'une ancienne archive *Mes Agendas Autonomes* ; présentation visuelle définie dans [`REGLES_UI.md §5.3`](./REGLES_UI.md)).
1. **Vue Liste Hiérarchique (WBS) :** arborescence dépliable, filtres par colonnes, glisser-déposer sans poignée visible.
2. **Vue Journée Détaillée :** fil conducteur horaire, éléments de la journée et rappels en un coup d'œil.
3. **Vue Semaine par Colonnes :** grille temporelle 7 jours avec affichage simultané des Carnets fusionnés et repérage couleur.
4. **Vue Planning Multi-Semaines :** vision synthétique des éléments multi-journées et des jalons.
5. **Vue Mois Calendrier :** cases journalières avec indicateurs visuels de densité, **3 modes de hauteur de lignes mémorisés par appareil** (`Adaptatif par semaine` [défaut] avec plafond configurable par case puis `+N autres` · `Mois entier pondéré` sans défilement vertical · `Hauteur fixe` uniforme), **zoom global** (`Ctrl+molette` / pincement / `- 100 % +`), **zoom ciblé sur 1 case** *(dès `4.3`)* et **comparaison multi-cases côte à côte** *(en `E.5`)*.
6. **Vue Année Thermique :** carte de chaleur et volume d'activité sur 12 mois.
7. **Vue Galerie & Collections :** affichage en cartes imagées pour les bibliothèques et inventaires d'objets.
8. **Vue Balance & Équité Financière :** matrice des soldes *« Qui doit quoi à qui »* et graphiques de dépenses.
9. **« Carnet combiné » multi-carnets (`spaces.kind = 'meta_carnet'`, livré en `Étape 5` / `Jalon E.5`, contrat posé en `Étape 3`) :** projection vivante **zéro copie** permettant une superposition temporaire à la volée et son enregistrement en 1 clic comme **Carnet combiné** permanent. Chaque élément conserve le repère couleur de son Carnet source (`data-carnet-tone`) ; les droits multi-utilisateurs et les Carnets chiffrés `vault_scope` verrouillés sont strictement respectés (éléments masqués sous un bandeau discret de déverrouillage). L'édition directe est routée atomiquement vers le Carnet source (en respectant son verrou Lecture seule) et la création directe `+` impose le choix du Carnet cible (restreint aux sources modifiables, ouvrant ensuite les champs et briques propres à ce Carnet source).
   - *Gestion universelle des champs essentiels absents dans un Carnet combiné :* résolution par rôle d'axe temporel (`Date prévue` ➔ repli `Date d'échéance` ➔ champ date du Carnet source) ; les éléments dépourvus de date ne sont jamais perdus mais regroupés dans un **volet latéral repliable `Sans date (N)`** sur PC (ou tiroir compact sur mobile), avec glisser-déposer vers le calendrier autorisé uniquement si le Carnet source supporte les dates *(sinon refus pédagogique clair `4B`)* ; en Kanban/Liste, groupe ou colonne repliable **`Sans [champ]`** ; en Tableau, cellule `—` ; tri systématique en fin de liste ; compteurs KPI numériques affichant de façon transparente le nombre d'éléments pris en compte (`sur N avec montant`) ; et encart pédagogique non bloquant (`.cami-callout-explain`) au paramétrage si un Carnet source ne porte pas l'axe principal de la vue choisie.
- **Rapports d'impression A4 en dialogue unique (`Tranche 4.4`) :** paginés, aérés, conformes aux styles épurés de [`REGLES_UI.md §6.2`](./REGLES_UI.md) ; les options de mise en page, l'aperçu d'impression et le bouton **`[ Imprimer ]`** résident impérativement dans **une seule et même modale** (interdiction formelle d'ouvrir deux modales ou fenêtres simultanément).
- **Exports universels & Exportation textuelle paramétrable :**
  - `.zip` (base locale + médias), `.xlsx` multi-onglets typé, `.csv`, `.ics` (iCalendar standard) et `.html` autonome 100 % hors-ligne (impression/PDF natif navigateur conservé) ;
  - **Exportation textuelle paramétrable d'une sélection (`.txt` + bouton `[ Copier ]`, reportée en `Étape 5`) :** format paragraphes propres respectant strictement l'ordre de tri courant de la vue, avec numérotation automatique simple ou hiérarchique, choix de puce/préfixe (`•`, `-`, `▸`…) et cases à cocher par champ où **`Titres` et `Dates` sont cochés par défaut** et **tous les autres champs sont décochés par défaut**.

---

## 6. Personnalisation Guidée des Thèmes & Occurrences Récurrentes (`Lot E.2.2` différé)

*Différé au Palier `3C` de la nouvelle implantation ([`ANNEXE_3 §2`](./ANNEXE_3_FEUILLE_DE_ROUTE_JALONS.md)) :*
- **Adaptation guidée des thèmes (*🎨 Thèmes de couleurs*, en référence historique `v1` via `#menu-themes`) :** choix d'une **teinte d'accentuation / dominante** par thème (`Sombre`, `Clair`, `Léger`) avec dérivation automatique des fonds/bordures et garantie stricte de lisibilité WCAG AA (`REGLES_UI.md §2.2`), plus bouton *« Couleurs d'origine »*.
- **Couleur des occurrences d'éléments récurrents :** personnalisation libre **mémorisée séparément pour chaque thème** (`--color-recurrence-text`, `-border`, `-bg`), avec adaptation du contraste et réinitialisation en un clic.
- **Portée & Persistance durable :** réglage global à l'application (homogène entre Carnets), conservé en table persistante et synchronisée (hors `localStorage` volatile) pour survivre aux mises à jour comme à la suppression/réinstallation de l'application.

---

## 7. Spécification Fonctionnelle — Famille Unifiée de 3 Modules Transversaux (`Annuaires`, `Acteurs`, `Ressources partagées`), Profil Utilisateur & Passerelle Universelle `.ics` (`Lot B`)

Conformément à la directive de simplicité, de solutions universelles et de fiabilité (`REGLES_EVOLUTIONS.md §1.5`), les données humaines et matérielles partagées inter-Carnets s'organisent autour d'une **famille unifiée de 3 modules transversaux** reliés à la **Modale 4 (*Référentiels partagés*)** — les **2 Annuaires partagés** (brique socle obligatoire `alwaysActive: true`), **Acteurs & Types de rôles** (brique transversale optionnelle « Zéro Trace » dès `Tranche 4.3`) et **Ressources partagées** (brique transversale optionnelle « Zéro Trace » en `Étape 5`) — accompagnés du profil utilisateur et de la passerelle universelle `.ics` obligatoire :

### 7.1. Volet A — 2 Annuaires Partagés (*Personnes physiques* & *Personnes morales*), Affiliations Multi-Rôles, Rôles vis-à-vis de l'Utilisateur & Profil Utilisateur
- **Scission en 2 annuaires dédiés (Modale 4 *Référentiels partagés*, divulgation progressive sans surcharge d'écran) :**
  1. **Annuaire des Personnes physiques (`person_physical`) :**
     - *Champs principaux visibles :* civilité, prénom, nom, surnom/nom d'usage, avatar, e-mail principal (validation douce non bloquante), téléphone mobile principal, étiquettes ;
     - *Blocs repliables détaillés :* e-mails secondaires, téléphones typés (fixe/pro/perso), adresse postale structurée, sites web & messageries, date de naissance, langue préférée, coordonnées bancaires facultatives (IBAN/BIC), notes, pièces jointes ;
     - *Bloc « Appartenances / Affiliations » :* rattachement à `0`, `1` ou `N` personnes morales avec **plusieurs rôles simultanés** par organisation (`roles[]`), service, e-mail pro, téléphone pro, indicateur principal/actif, dates début/fin et notes ;
     - *Fiche imprimable & brouillon :* persistance des brouillons dans `local_device_kv` et restitution lisible en impression A4 / export HTML.
  2. **Annuaire des Personnes morales (`person_legal`) :**
     - *Champs principaux visibles :* raison sociale / nom d'usage, type d'entité (entreprise, association, administration, club, copropriété…), logo, e-mail générique, téléphone standard, site web, secteur/étiquettes ;
     - *Blocs repliables détaillés :* adresse siège/facturation et adresses secondaires, forme juridique, identifiant légal/fiscal générique (ex. SIRET/SIREN), n° TVA, référence client/adhérent/contrat, IBAN/BIC, horaires d'ouverture, notes, pièces jointes ;
     - *Bloc miroir « Contacts affiliés » :* affiche automatiquement toutes les personnes physiques rattachées avec leurs rôles multiples.
- **Rôles vis-à-vis de l'utilisateur avec périmètre (sur Personnes physiques ET Personnes morales — `user_relations[]`) :**
  - Chaque fiche (physique ou morale) peut porter `0`, `1` ou `N` relations qualifiant son rôle *par rapport à l'utilisateur* et son domaine concret (« de ceci ou de cela ») : ex. *Fournisseur · Matériel électrique*, *Sous-traitant · Plomberie*, *Contrôleur · Chaudière gaz*, *Partenaire · Voilier*, *Invité VIP · Mariage*, avec lien facultatif vers un Carnet précis (purgé « Zéro Trace » si ce Carnet est supprimé) et note courte.
  - La liste des types de rôles est éditable par l'utilisateur et traduisible (`i18n`), et permet de filtrer les annuaires comme de pré-sélectionner rapidement des destinataires `.ics`.
- **Profil Utilisateur dès le lancement (Modale 1 — facultatif, jamais bloquant) :**
  - Permet de renseigner dès l'installation : Nom, E-mail principal, et **destination / e-mail pour son propre calendrier `.ics`** *(pré-rempli depuis l'e-mail principal par défaut, personnalisable, avec préférence d'ouverture locale vs envoi)* ; éditable également en ligne dans la modale `.ics` s'il n'est pas encore renseigné.
- **Migration sans perte `v1 ➔ v2` (`carnet1LegacyMigrator.ts`) :** tout ancien contact v1 possédant un champ `entreprise` renseigné est automatiquement scindé sans perte en 1 `person_physical` + 1 `person_legal` + 1 lien `affiliation`.

### 7.2. Volet B — Passerelle Universelle `.ics` Obligatoire vers Calendriers (100 % `VEVENT`, sans `VTODO` ni Google Tasks)
- **Solution 100 % universelle (abandon définitif des listes de tâches `VTODO` et de Google Tasks) :** génération 100 % locale et hors-ligne d'un fichier iCalendar (`.ics`, RFC 5545) contenant **exclusivement des événements `VEVENT`** *(avec blocs **`VALARM`** générés pour les rappels définis sur l'élément, y compris les rappels multiples posés plusieurs mois à l'avance)*, importable universellement dans Google Calendar, Apple Calendrier, Outlook, Thunderbird, Nextcloud, Proton Calendar, etc., **sans connexion API ni compte tiers requis**.
- **Brique socle obligatoire (`alwaysActive: true`) :** active dans 100 % des Carnets (y compris les Carnets intemporels) et masquée de la vue utilisateur de *Sélection de modules*.
- **Proposition groupée modifiable si des informations calendaires manquent (ex. Carnet sans date ou sans heure) :**
  - Si un ou plusieurs éléments sélectionnés n'ont pas de date ou d'horaire, le dialogue `.ics` affiche automatiquement une **proposition modifiable s'appliquant à tout le groupe sélectionné** : choix d'une date de repli proposée (ou exclusion des éléments sans date), choix **Journée entière** vs **Créneau horaire par défaut + durée**, avec dépliage optionnel pour ajuster individuellement un élément si besoin.
  - Par défaut, ces dates/heures proposées servent **uniquement à la génération du `.ics`** sans modifier le Carnet ; une case optionnelle **décochée par défaut** (*« Enregistrer aussi ces dates/heures dans le Carnet »*) permet de les reporter si l'utilisateur le souhaite.
- **Option « Inclure aussi mon propre calendrier » lors d'un envoi à des contacts :**
  - Case à cocher **`☑ Inclure aussi mon propre calendrier`** (**cochée par défaut**) :
    - *Cochée :* l'événement inclut la destination `.ics` du profil utilisateur (ajout en `ATTENDEE` si e-mail renseigné + ouverture/import ou copie vers son propre calendrier) ;
    - *Décochée :* l'utilisateur n'est pas ajouté comme participant et le `.ics` est préparé uniquement pour partage/envoi aux contacts sélectionnés (ex. délégation sans présence personnelle requise).
- **Points d'entrée & ergonomie du dialogue dédié (icône Clay 3D `73B`, `>= 44×44 px`) :**
  - Accessible depuis la barre d'action (sélection multiple ou élément actif), le panneau `Outils` et la fiche d'édition ;
  - *Options de texte séparées (**toutes deux décochées par défaut**) :* `[ ] Inclure la description` · `[ ] Inclure les notes de suivi` (concaténation avec séparateur `────────────────────` si les deux sont cochées) ;
  - *Destinataires & Listes enregistrées :* sélection filtrable dans les 2 Annuaires (physiques, morales, par rôle vis-à-vis de l'utilisateur), champ libre multi-adresses (espace/virgule/point-virgule), et listes enregistrées modifiables dans `spaces` (jamais écrasées sans validation) ;
  - *Strictement 2 actions de sortie fiables :* **Télécharger le fichier (.ics)** (toujours affiché, 100 % hors-ligne) et **Partager le fichier (.ics)** (affiché uniquement si `navigator.canShare({ files })` est supporté sur l'appareil).

### 7.3. Volet C — Modules Transversaux Optionnels « Acteurs & Types de rôles » (`Option A`) et « Ressources partagées » (`Option R1` + `Option S1`)
- **Module « Acteurs & Types de rôles » (`Option A`, brique transversale optionnelle « Zéro Trace » livrée dès `Tranche 4.3`) :**
  - Pré-coché par défaut sur le Carnet `#1` (*Carnet d'échéances*), librement activable ou désactivable sur tout autre Carnet ;
  - La **liste maîtresse des types de rôles** réside dans la **Modale 4** (*Référentiels partagés*, pré-remplie avec les `5` rôles classiques v1 et librement modifiable/extensible) ; chaque Carnet active dans la **Modale 3** les seuls rôles pertinents pour son usage, et la fiche d'édition propose la sélection multi-acteurs (reliée aux 2 Annuaires) par rôle actif.
- **Module « Ressources partagées » (`Option R1` + `Option S1`, brique transversale optionnelle « Zéro Trace » livrée en `Étape 5`) :**
  - Lorsqu'il est actif sur au moins `1` Carnet, ouvre un **3ᵉ onglet « Ressources partagées »** dans la **Modale 4** (*Référentiels partagés*) — articulé sans aucune duplication avec l'archétype `#32 Flotte de Véhicules & Matériel Partagé` ;
  - Couvre l'ensemble des **biens matériels, véhicules, lieux, services/prestations et personnes/compétences**, organisés grâce à une **table modifiable des catégories de ressources** *(Biens matériels, Véhicules, Lieux, Services / Prestations, Personnes / Compétences… — librement renommable et extensible par l'utilisateur)* ;
  - **Progression fluide générique ➔ nominative avec multi-assignations (`Option S1`, zéro duplication des Annuaires) :** une affectation sur un élément ou projet combine un besoin générique quantifié (`required_qty >= 1`) et une liste de `0` à `N` entités nominatives reliées aux 2 Annuaires ou aux ressources nommées via `links` *(sans jamais recopier nom, téléphone ou e-mail)*. Le besoin générique restant est recalculé automatiquement (`Math.max(0, required_qty - assigned_links.length)`), permettant par exemple de partir de **`3 Électriciens`** puis, au fil des accords passés, d'afficher automatiquement **`1 Électricien + Jean Noël + Marie du Courant`**.
- **Garde-fou « Zéro Trace » des référentiels partagés (`REGLES_CONCEPTION_DEV.md §4.2`) :** désactiver *Acteurs* ou *Ressources partagées* sur un Carnet ne purge que les affectations et facettes de **ce Carnet**, sans jamais effacer les fiches partagées ni les catalogues de types de rôles ou de catégories de ressources de la Modale 4.

---

## 8. Création Libre de Carnets, Champs Utiles (Médias & Capteurs) & Futur Mode « Expert »

Afin d'allier prise en main immédiate pour le grand public (`REGLES_CONCEPTION_DEV.md §1`) et ouverture créative maximale pour des usages encore non imaginés (`Reflexion §4.1.17`), la personnalisation structurelle s'organise en **deux niveaux progressifs** partageant un socle technique commun posé dès le Jour 1 ([`ANNEXE_2 §10`](./ANNEXE_2_ARCHITECTURE_TECHNIQUE.md)) :

### 8.1. Mode « Simple » *(version standard — `Palier 3C`)* : Carnets sur-mesure, Modèles personnels & 12 Champs utiles
- **Créer un Carnet sur-mesure en quelques clics :** partir d'un **Carnet vierge** *(socle commun : titre, arborescence WBS, 8 Statuts système, régime temporel choisi, pièces jointes, Annuaire)* ou **dupliquer/adapter** l'un des 56 modèles d'usine (ou un modèle personnel existant), régler son identité visuelle (nom, icône Clay 3D, liseré, régime temporel) et activer/désactiver les Briques natives utiles (`Sélection de modules`).
- **Enregistrer comme Modèle personnel (`UserBlueprint`) :** en 1 clic depuis les paramètres d'un Carnet, sauvegarder sa structure vide (champs, briques actives, affichages — **sans aucune donnée privée `records`**) dans `spaces` pour la réutiliser dans le sélecteur de création (section *« Mes modèles »*, synchronisée entre appareils).
- **Palette des 12 types de « Champs utiles » personnalisés *(ajoutables directement à un Carnet sans jargon)* :**
  1. *Texte court* (référence, lieu, numéro de série) ;
  2. *Texte long / Notes* ;
  3. *Nombre entier* (pages, répétitions, compteur) ;
  4. *Nombre décimal avec unité libre* (`kg`, `m²`, `°C`, `L`, `km`) ;
  5. *Montant monétaire* (stocké automatiquement en centimes `INTEGER` exacts) ;
  6. *Date* ou *Date + Heure* ;
  7. *Case à cocher Oui / Non* ;
  8. *Liste déroulante (choix unique)* avec couleurs de badges ;
  9. *Étiquettes multiples (choix multiples)* ;
  10. *Note visuelle* (1 à 5 étoiles ou jauge simple) ;
  11. *Lien / Coordonnée* (Contact de l'Annuaire, lien vers un autre élément/Carnet via `links`, URL, téléphone, email) ;
  12. **Média / Fichier typé** *(Photo/Image, **Note vocale / Audio**, Vidéo courte, Document/Fichier libre — voir `§8.3`)* **et** option **Mesure de capteur** *(nombre de pas, position GPS, etc., avec repli saisie manuelle systématique — voir `§8.3`)*.
  - *Réglages simples par champ :* libellé modifiable à volonté sans jamais casser les données (identifiant technique `field_id` immuable), unité/options, obligatoire ou facultatif, visibilité sur les cartes/lignes, filtrable/triable et ordre d'affichage.
- **Paramétrage simple des affichages du Carnet :** choisir les vues autorisées parmi les vues existantes (`Liste WBS`, `Galerie/Cartes`, `Kanban`, `Calendriers`), fixer la vue par défaut, sélectionner les colonnes/badges affichés (3 à 5 conseillés pour garder l'écran aéré), le champ de regroupement Kanban et la date pivot des Calendriers.

### 8.2. Mode « Expert » *(Studio Créatif ultérieur — `Jalon E.7`, totalement masqué tant que non livré)*
Activé volontairement dans les Paramètres lorsque le `Jalon E.7` est disponible, le Mode Expert débloque quatre capacités créatives avancées 100 % déclaratives et sécurisées (zéro code JavaScript libre) :
1. **Création & Édition Avancée de Carnets et Modèles Expert (`Studio de Carnet`) :** nettement plus riche que le Mode Simple :
   - *Formulaires multi-sections & conditionnels :* organiser les champs en onglets, accordéons ou grilles multi-colonnes (1–3 colonnes) et afficher/masquer dynamiquement un champ ou une section selon une condition (`SI([Type] == "Location", ...)`).
   - *Multi-vues nommées sauvegardées par Carnet (`SavedViewConfig`) :* définir plusieurs vues personnalisées préréglées sur un même Carnet (ex. *« Urgences de la semaine »*, *« Tableau financier »*, *« Kanban par client »*, *« Galerie audio/photo »*) avec filtres, tris, colonnes et regroupements propres, commutables en 1 clic.
   - *Compteurs & Synthèses d'en-tête (`KPI`) :* afficher 1 à 4 indicateurs calculés en haut du Carnet (ex. *Total des pas sur 7 jours*, *Budget restant*, *Taux d'avancement*) et des lignes de sous-totaux par groupe.
   - *Relations typées inter-Carnets :* déclarer des ponts nominaux vers d'autres Carnets via `links` pour agréger ou afficher des fiches liées sans duplication.
   - *Packaging complet de Modèle Expert :* associer une **Notice explicative personnalisée** (affichée à la 1ʳᵉ ouverture), des exemples de démarrage facultatifs et des Modules déclaratifs embarqués.
2. **Créateur de Modules Déclaratifs Utilisateur (`UserModuleDefinition`) :** regrouper dans un module autonome nommé des champs typés, listes de référence, champs calculés, règles de validation et options d'affichage/export, activable et désactivable sur plusieurs Carnets via *Sélection de modules* avec les mêmes garanties **« Zéro Trace » (`Option B`)** et transfert inter-Carnets que l'ensemble des Briques natives.
3. **Moteur de Formules, Calculs & Manipulations sans code *(assistant visuel cliquable)* :**
   - *Arithmétique exacte :* `+`, `-`, `*`, `/`, `ARRONDIR`, `MIN`, `MAX`, `ABS` (calcul exact aux centimes dès qu'un champ monétaire intervient) ;
   - *Logique & Conditions :* `SI`, `ET`, `OU`, `NON`, `VIDE` ;
   - *Dates & Textes :* `JOURS_ENTRE`, `AJOUTER_JOURS`, `AUJOURDHUI`, `CONCAT`, `MAJUSCULE`, `CONTIENT` ;
   - *Agrégations hiérarchiques WBS, périodiques & inter-Carnets :* `SOMME`, `MOYENNE`, `COMPTER`, `COMPTER_SI` sur `enfants.*`, sur une plage de dates (ex. *somme des pas sur les 7 derniers jours*) ou sur des fiches liées via `links`.
4. **Automatisations locales bornées, Gabarits HTML déclaratifs & Partage JSON :**
   - *Règles « Quand … Alors … » locales sans boucle :* validations multi-champs (ex. empêcher `[Date fin] < [Date début]`), mise en forme conditionnelle utilisant exclusivement les jetons sémantiques `src/theme/` (respect WCAG AA des 4 thèmes), et pré-remplissages locaux vérifiés sans cycle.
   - *Gabarits d'affichage/impression HTML A4 par blocs structurés* (En-tête, Grille de champs, Sous-éléments, Totaux, Notes — zéro HTML brut libre).
   - *Export / Import communautaire (`.cami-template.json` / `.cami-module.json`) :* garanti sans aucune donnée privée `records`, soumis à un **écran d'audit préalable** listant en français clair tous les champs, capteurs demandés, formules et règles avant installation.

### 8.3. Multi-Médias *(dont Audio & Vidéo)* & Capteurs Matériels de l'Appareil *(PWA vs Emballages Natifs Multi-OS)*
- **Médias enrichis utilisables dans tout Carnet :**
  - *Photo / Image :* capture caméra ou galerie, vignette légère `~10 Ko` ;
  - *Note vocale / Audio :* enregistrement microphone natif (`MediaRecorder` en codec léger `Opus/WebM` ou `AAC/M4A` avec repli, si disponible sur l'appareil) ou import de fichier audio, lecteur intégré affichant durée et titre, utile pour journaux vocaux, répétitions musicales, notes de chantier ou comptes rendus rapides ;
  - *Vidéo courte :* capture caméra ou import local, miniature première image générée à l'import, avertissement de taille/quota ;
  - *Document / Fichier libre :* PDF, texte, CSV, croquis, fiche technique.
  - Les binaires restent **100 % hors-ligne** dans `media_blobs` (OPFS / dossier SAF `medias/`) et sont chargés uniquement à la demande pour préserver la mémoire des petits appareils.
- **Acquisition depuis les capteurs disponibles sur l'appareil (ex. suivi du nombre de pas sur une période) :**
  - *Transparence selon plateforme :*
    - **Sur PWA Web (navigateur pur) :** accès aux capteurs exposés par le navigateur après permission explicite (*Caméra*, *Microphone*, *Géolocalisation GPS*, *Mouvement/Orientation en premier plan*, et selon OS/navigateur *NFC* ou *Bluetooth*). Les compteurs système continus en arrière-plan (comme un **podomètre sur la journée**) ne sont pas exposés de manière fiable par un navigateur web pur.
    - **Sur Emballages Mobiles Natifs (`Capacitor`, `Jalon E.6`+) :** accès aux capteurs matériels natifs sur **Android (`.apk`/`.aab`)** (*Podomètre matériel cumulatif / `Health Connect`*, GPS natif, Baromètre, NFC) et sur **Apple iOS / iPadOS (`.ipa` Xcode)** (*`CoreMotion` / `HealthKit`*, GPS natif, Baromètre, NFC, intégration app *Fichiers*), toujours 100 % hors-ligne.
    - **Sur Emballages Bureau Natifs (Windows `.exe`/`.msi`, macOS `.dmg`, Linux `.AppImage`/`.deb`) :** accès direct aux périphériques locaux (webcam, micro, dossiers système sans restriction navigateur, notifications natives) sur le même contrat unifié.
  - *Règles d'usage universelles :* consentement explicite par capteur et par Carnet (zéro collecte silencieuse, zéro envoi externe), **zéro bouton grisé** (le bouton d'acquisition automatique n'apparaît que si le capteur est réellement disponible sur l'appareil courant), et **repli manuel ou import CSV/JSON garanti à 100 %** sur tout appareil dépourvu du capteur (ex. consultation ou saisie sur PC).

---

## 9. Distribution par Étages, Essai Gratuit 30 Jours & Catalogue des Services (`Jalon E.8`)

L'application est livrée complète sur un tronc unique (« tout déjà inclus »), avec déblocage progressif par capacités déclaratives selon l'étage choisi par chaque utilisateur ([`REGLES_CONCEPTION_DEV.md §5.2`](./REGLES_CONCEPTION_DEV.md) ; [`ANNEXE_2 §11`](./ANNEXE_2_ARCHITECTURE_TECHNIQUE.md)) :

- **Modèle économique hybride validé (`Arbitrage n°21`) :**
  - *Étages logiciels locaux (`Plus`, `Complet`, `Expert`) :* achat unique (licence perpétuelle sur branche majeure `v2.x`) **ou** formule d'abonnement douce au choix, avec passage vers un étage supérieur (*Upgrade*) au prorata ;
  - *Services récurrents (coûts serveurs/support) :* abonnement mensuel ou annuel ;
  - *Services ponctuels (installation, migration, conception sur-mesure, formation) :* forfait à l'acte.
- **Grille fonctionnelle cumulative des 4 étages :**
  1. **Étage 1 — Gratuit (Essentiel, `0 €` à vie, sans publicité ni compte imposé) :** Socle permanent complet (arborescence WBS, 8 Statuts verrouillés dont `Archivable`, récurrences avec limites facultatives, 4 thèmes, filtres/tris/Regex, Corbeille, `Undo/Redo`, Annuaire partagé, impressions A4, Exports `.zip` & `.ics`, 100 % hors-ligne), **Carnet `#1` (*Carnet d'échéances*)**, **4 à 5 Carnets Grand Public phares** *(ex. `#2` Bibliothèque simple, `#3` Notes/Idées, `#14` Courses, `#18` Valises)* ainsi qu'une **présélection de Briques principales** *(dont `États personnalisés`, la Brique Transverse Paresseuse d'Archivage et les briques de base nécessaires aux Carnets gratuits)*, et synchronisation sur les supports personnels de l'utilisateur.
  2. **Étage 2 — Plus (Famille & Quotidien, Payant) :** tous les **28 Carnets *Particuliers & Famille***, Carnets illimités, l'ensemble des Briques Grand Public du catalogue ouvert, les vues calendaires avancées (`E.5`), le multi-médias complet (Audio/Vidéo/Photos), le Coffre PIN `AES-GCM`, les thèmes personnalisés (`Lot E.2.2`), la **Création Libre Mode Simple** (`UserBlueprint`, 12 champs utiles), les emballages natifs mobiles/bureau et la synchro `DeltaSync` multi-appareils illimitée sur ses propres supports.
  3. **Étage 3 — Complet (Particuliers & Pro / TPE, Payant) :** tout l'Étage 2 + les **28 Carnets *Petites entreprises, Artisans & Indépendants*** (total initial 56 Carnets + futurs ajouts), l'ensemble des Briques métiers du catalogue ouvert (jauges/forfaits d'heures, valeur probante, capteurs terrain), le maillage inter-Carnets complet, les exports tableurs/documents pro A4 et la licence d'usage commercial/professionnel.
  4. **Étage 4 — Expert (Studio & Créateurs, Payant) :** tout l'Étage 3 + **Mode « Expert » (`Jalon E.7`) complet** (Studio de Carnet avancé, créateur de Modules Déclaratifs Utilisateur `UserModuleDefinition`, moteur de formules AST sans code, automatisations locales bornées, gabarits HTML déclaratifs et partage/export `.cami-template.json` / `.cami-module.json`).
- **Volet Services *(strictement orthogonal aux étages — utilisable même en Étage Gratuit)* :**
  - *Gratuits / Inclus :* auto-hébergement (dossier local, Google Drive, OneDrive, SAF, serveur `PHP/MySQL` personnel), documentation HTML autonome et mises à jour correctives ;
  - *Payants à l'acte :* Pack Installation & Mise en route (PC + mobile, configuration synchro, reprise `v1`/Excel), conception sur-mesure de Carnets/Modules métier, accompagnement/formation ;
  - *Payants récurrents :* **Hébergement Cloud `DeltaSync` Clé en Main** (serveur managé chiffré avec sauvegardes automatiques, zéro configuration technique) et Support prioritaire Pro/TPE.
- **Essai gratuit `30` jours, Ergonomie Option A & Souveraineté des données :**
  - *Essai sans carte bancaire :* activation locale en 1 clic d'une période d'essai complète de **`30` jours** sur les étages supérieurs avant achat ;
  - *Ergonomie Option A (« Catalogue uniquement », [`REGLES_UI.md §1.3`](./REGLES_UI.md)) :* aucune icône verrouillée dans l'usage quotidien ; présentation sobre des offres supérieures uniquement dans le *Sélecteur de Carnets*, la *Sélection de modules* et la section *« Mon offre, Licence & Services »* (Modale 1 *Préférences générales*) ;
  - *Garantie « Zéro prise d'otage des données » :* après expiration de l'essai de 30 jours, fin d'abonnement ou descente d'étage, **toutes les données créées — y compris les archives logiques et externes `.cami-archive.zip` — restent intégralement consultables, recherchables, imprimables et exportables à vie** (mode Lecture seule sur les fonctions non renouvelées, sans jamais effacer ni bloquer l'accès aux fichiers).

---

## 10. Internationalisation Multilingue (`6` Langues), Agrandissement Dissocié & Verrouillage Complet au Démarrage (`Arbitrage n°27`)

- **Internationalisation multilingue (`6` langues cibles) :** l'interface, les modèles d'usine, le `DataDictionary` et les formats de dates/nombres/devises (`Intl`) ciblent officiellement **6 langues (`fr`, `en`, `nl`, `de`, `es`, `it`)** chargées dynamiquement à la demande. Le français (`fr.json`) est posé dès l'`Étape 3` sans sélecteur factice ; les `5` autres langues et le sélecteur automatique dans le **Profil Utilisateur (Modale 1)** arrivent en **`Étape 5`**. Les textes saisis par l'utilisateur ne sont jamais traduits.
- **Agrandissement dissocié (`Option A` + `G1` + `P1`) & Modale d'édition responsive (`6` gabarits) :** panneau d'agrandissement unifié dans la **Modale 2** (*Appareil courant*) avec accès rapide dans **`Affichage & Filtres`** (épinglable via `Option M1`), réglant indépendamment par appareil les **Données métier (`50 %–200 %`)** et l'**Interface système (`75 %–150 %`)**, au **pas de `5 %`** avec **saisie numérique directe en `%`**, réinitialisation `100 %` (`Ctrl+0` sur PC) et **pincement à deux doigts (`P1`)** sur écran tactile pilotant uniquement les Données métier (`REGLES_UI.md §2.5`). La modale d'édition d'élément s'adapte à `6` gabarits (PC / tablette / smartphone × portrait / paysage) dès la `Tranche 4.1` (`REGLES_UI.md §4.2`).
- **Verrouillage complet de l'application entière au démarrage (`Option V1` + `Option U1`, livré en `Étape 5`, biométrie native optionnelle en `Jalon E.6`) :**
  - *Activation facultative (désactivé par défaut) :* choix libre entre **code PIN numérique (`4–12` chiffres)** ou **mot de passe alphanumérique**, écran plein de déverrouillage avant tout rendu de donnée, temporisation progressive anti-force brute, verrouillage automatique configurable (inactivité / passage en arrière-plan) et bouton **`Verrouiller maintenant`**, Clé de Secours hors-ligne (`24` caractères / `.key.json`) + indice libre.
  - *Deux niveaux au choix (`Option V1`) :* **`V1(a)` Verrouillage d'accès à l'application** par défaut (`FTS5` reste rapide, cumulable avec le chiffrement ciblé `vault_scope` par Carnet) **+** case optionnelle **`V1(b)` Coffre Global `AES-GCM-256`** chiffrant l'ensemble des données avec **déchiffrement/chiffrement transparent à la volée en mémoire RAM** *(l'utilisateur travaille immédiatement de façon fluide sur ses données sans jamais lancer de déchiffrement intégral sur disque)*.
  - *Portée (`Option U1`) :* réglé par appareil en mode solo (Modale 2) et par profil utilisateur en mode multi-utilisateurs (avec choix d'identité à l'écran de déverrouillage).
  - *Récupération complète par Administrateur en cas d'oubli total (mot de passe + Clé de Secours + indice) :* réinitialisation par code unique en `V1(a)` ; **3ᵉ enveloppe de séquestre Administrateur (`R-A`, cochée par défaut)** en `V1(b)` et sur `vault_scope` *(récupération mutuelle s'il y a `>= 2` administrateurs, interdiction UI stricte pour l'administrateur de consulter les Carnets privés, journal d'audit horodaté persistant)* ; ou réinitialisation destructive ciblée du seul coffre perdu (`R-C`) en ultime recours si le séquestre avait été décoché. L'administrateur peut intervenir **directement sur l'appareil de l'utilisateur** *(session admin aussitôt refermée)* **OU à distance** via `DeltaSync` (code unique temporaire `24 h` révocable) **ou** 100 % hors-ligne via micro-fichier `.cami-reset` / QR code + code unique.
  - *Pastille d'état de sécurisation en en-tête de Carnet (`Option H1`, `REGLES_UI.md §5.1`) :* pastille cliquable indiquant en temps réel l'un des **4 états exacts** (`🔓 Non sécurisé` [discret, masquable en Modale 2] · `🛡️ Verrouillé · Non chiffré` · `🔒 Carnet chiffré` · `🔒 Tous chiffrés`) et ouvrant un mini-volet explicatif avec accès direct à `Verrouiller maintenant` et `Configurer la sécurité…`.

