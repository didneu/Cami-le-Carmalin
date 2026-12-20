# Cahier des Charges Complet — « Cami le Carmalin » (`v2.0.0.0+`)

> **Objet de ce document :** Présentation intégrale et autonome de l'application **Cami le Carmalin** telle qu'elle est prévue et attendue à terme, structurée en **trois parties complémentaires** :
> 1. **Description fonctionnelle (pour un humain)** — en français simple, sans nom de variable ni processus technique ;
> 2. **Cahier des charges général** — exhaustif, structuré par domaines fonctionnels, règles, parcours et exigences, en français accessible ;
> 3. **Spécifications de reconstruction (pour une IA)** — spécification d'ingénierie complète, exacte et auto-suffisante permettant de reconstruire l'application à l'identique.
>
> **Statut :** Document de référence descriptif consolidé au `18/12/2026` (synthétisant l'ensemble des 30 arbitrages validés du projet, de `v2.0.0.0` jusqu'aux paliers complets `E.1`–`E.8`, sans modifier aucun fichier de règles canoniques ni `APP_VERSION`).

---

## Table des matières

- **Partie 1 — Description fonctionnelle (pour un humain)** — *Portée : compréhension complète en langage courant, zéro nom de variable ni terme technique, permettant à toute personne d'imaginer et de recréer le concept de zéro*
  - 1.1. Qu'est-ce que Cami le Carmalin et à qui s'adresse-t-il ?
  - 1.2. La philosophie : des carnets modulaires, libres et privés
  - 1.3. Un premier lancement doux, sans compte ni mot de passe imposé
  - 1.4. La vie quotidienne dans un Carnet : s'organiser simplement
  - 1.5. Les 58 carnets prêts à l'emploi (vie personnelle et petites entreprises)
  - 1.6. Créer ses propres carnets, ajouter des médias et utiliser son téléphone
  - 1.7. Voir ses informations autrement : listes, calendriers, tableaux et carnets combinés
  - 1.8. Relier ses idées, ses contacts, ses biens et ses comptes sans tout recopier
  - 1.9. Travailler ensemble, protéger sa vie privée et ne jamais rien perdre
  - 1.10. L'assistant facultatif « Parler à Cami »
  - 1.11. Utiliser Cami partout, même sans Internet, et choisir ses options librement
- **Partie 2 — Cahier des charges général** — *Portée : inventaire complet des fonctionnalités, règles métier, parcours utilisateurs, écrans, réglages, offres et exigences qualité en français accessible*
  - 2.1. Vision produit, public cible, vocabulaire et langues
  - 2.2. Catalogue exhaustif des 58 archétypes de Carnets (`29 + 29`, dont 2 bases relationnelles multitables)
  - 2.3. Socle commun permanent et gestion du temps, des statuts et de la hiérarchie
  - 2.4. Briques modulaires, Carnets multitables, Création libre (Mode Simple vs Mode Expert) et Modèles personnels
  - 2.5. Les 10 vues, la navigation, les 4 modales de réglages et l'ergonomie sur tout écran
  - 2.6. Annuaires partagés, Acteurs, Ressources partagées et passerelle calendrier universelle
  - 2.7. Médias, capteurs de l'appareil, recherche, dédoublonnage, archivage et corbeille
  - 2.8. Règles métier approfondies : finances, patrimoine, comptes entre amis, cuisine/courses, prêts et scan
  - 2.9. Synchronisation multi-appareils, sauvegardes ouvertes, impression et exports
  - 2.10. Multi-utilisateurs, confidentialité, verrouillage et récupération en cas d'oubli
  - 2.11. Pilotage IA optionnel « Parler à Cami »
  - 2.12. Distribution par étages, essai gratuit, services et souveraineté des données
  - 2.13. Exigences transversales : hors-ligne, multi-systèmes, performance petits appareils, accessibilité et fiabilité
  - 2.14. Parcours utilisateurs de référence et critères globaux d'acceptation
- **Partie 3 — Spécifications de reconstruction (pour une IA)** — *`[Transversal]` Portée : contrat complet d'ingénierie logicielle permettant à une IA de reconstruire Cami le Carmalin à l'identique sans ambiguïté*
  - 3.1. Identité, pile technologique imposée, interdictions strictes et plafonds modulaires
  - 3.2. Architecture DAG étanche à 6 compartiments, 2 Workers et 9 prises Jour 1
  - 3.3. Magasin Canonique Local-First (`SQLite-Wasm + OPFS`) : DDL SQL exact et migrations
  - 3.4. Contrats TypeScript purs (`src/contracts/`, `0` octet runtime) et utilitaires cœur (`UUIDv7`, `HLC`, `rank_key`, `ZIP`)
  - 3.5. Protocole `DeltaSync` (Drives/SAF + `api_sync.php`), robustesse OAuth Google Drive et 6 règles Android SAF
  - 3.6. Format d'archive `.zip` double couche, passerelle `.ics` RFC 5545 et exports multi-formats
  - 3.7. Sécurité cryptographique, Code Maître unique, `vault_scope`, `V1(a)/V1(b)` et séquestre Administrateur
  - 3.8. Design System, 4 thèmes WCAG AA, tokens CSS natifs, `src/ui-kit/`, `Option M1`, `Option 8A` et 4 modales
  - 3.9. `i18n` (`6` langues), `DataDictionary` Zéro Trace, `FieldRegistry` et cycle `mount()`/`unmount()`
  - 3.10. Catalogue des 10 briques socles obligatoires, des 10 briques fondatrices (`A`–`J`) et des 58 templates JSON (dont `#57`/`#58`)
  - 3.11. Moteur relationnel multitable, `Carnet combiné`, `CommandBus`/`Undo-Redo`, `ProgressBus` et `crashGuard.ts`
  - 3.12. Module satellite optionnel « Parler à Cami » (`AiPilotContract`, sécurité 3 niveaux, BYOK chiffré)
  - 3.13. Licences hors-ligne (`EntitlementGate` + `Ed25519`) et distribution Multi-OS (`PWA`, `Capacitor`, `Tauri`)
  - 3.14. Stratégie CPU/RAM/batterie sur petits appareils (8 points normatifs dont Arbitrage n°30)
  - 3.15. Stratégie de tests (`node:test`, harnais DOM, 8 familles d'invariants) et garde-fous `architectureGuard.test.ts`
  - 3.16. Plan de reconstruction séquentiel recommandé (`Tranches 3.1–3.3`, `Étapes 4–5`, `Jalons E.1–E.8`)

---

# Partie 1 — Description fonctionnelle (pour un humain)

## 1.1. Qu'est-ce que Cami le Carmalin et à qui s'adresse-t-il ?

**Cami le Carmalin** — le *Carnet Malin à votre Image* — est un compagnon numérique d'organisation universel conçu pour rassembler dans un seul outil léger, clair et respectueux de votre vie privée tout ce qui rythme votre vie personnelle et professionnelle.

Au lieu d'installer une application pour vos rendez-vous, une autre pour vos listes de courses, une troisième pour vos notes, une quatrième pour vos comptes entre amis, une cinquième pour vos factures d'artisan et une sixième pour vos inventaires de maison, vous créez des **Carnets** adaptés à chacun de vos besoins au sein d'une même application cohérente.

Elle s'adresse à deux publics sur un pied d'égalité :
- **Les particuliers et les familles**, pour la vie de tous les jours : échéances, projets, bricolage, idées, budget, vacances entre amis, santé, entretien de la maison et des véhicules, repas, courses, garanties, jardin, habitudes, voyages, animaux, cadeaux, garde alternée, et même passions structurées comme l'astronomie.
- **Les artisans, indépendants, associations et petites entreprises**, sans aucun vocabulaire comptable lourd : interventions et chantiers, stock d'atelier ou de camionnette, devis et factures simples, flotte de véhicules, rendez-vous clientèle, commandes sur mesure, gîtes, service après-vente, marchés, fournisseurs, sous-traitants, équipes, heures facturables, hygiène alimentaire, sécurité, formations, notes de frais, livraisons et catalogue produits avec calcul du coût de revient.

## 1.2. La philosophie : des carnets modulaires, libres et privés

Quatre grandes idées guident tout le fonctionnement de l'application :
1. **Un langage simple et universel :** partout dans l'application, un Carnet contient des **éléments** (et des **sous-éléments** si vous découpez un sujet en plusieurs étapes). On parle de **Carnets** pour vos espaces d'organisation, de **Calendriers** pour les vues dans le temps, et de **Carnets combinés** quand vous superposez plusieurs Carnets pour tout voir d'un seul coup d'œil. Aucun jargon d'informaticien ou de comptable ne vient compliquer la compréhension.
2. **Des outils à la carte, sans encombrer l'écran :** chaque Carnet n'affiche que les fonctions dont il a réellement besoin. Si vous désactivez une option sur un Carnet (par exemple les *États personnalisés*), elle disparaît complètement de ce Carnet, sans bouton grisé, sans colonne vide et sans laisser de trace gênante.
3. **Vos données vous appartiennent vraiment :** tout fonctionne directement sur votre téléphone, votre tablette ou votre ordinateur, **sans Internet obligatoire** et sans compte imposé sur un serveur inconnu. Vos contenus restent privés (aucune donnée métier transmise) et vous pouvez les synchroniser, les imprimer ou les sauvegarder quand vous voulez dans des formats lisibles même sans l'application.
4. **Une application qui reste légère et rapide :** même sur un petit téléphone ou après des années d'utilisation avec des milliers de fiches, Cami n'affiche que ce qui est utile à l'écran à l'instant donné, garde les photos et enregistrements vocaux à part et ne charge les outils lourds que lorsque vous les ouvrez réellement.

## 1.3. Un premier lancement doux, sans compte ni mot de passe imposé

À la toute première ouverture, aucune barrière technique ne vous bloque. Un écran d'accueil chaleureux vous présente l'application : **gratuite à vie sur la base essentielle (sans compte imposé), utilisable hors ligne ou synchronisée, et évolutive selon vos besoins**.

Vous pouvez, **si vous le souhaitez**, indiquer simplement votre nom affiché et votre adresse e-mail principale (accompagnés d'une mention claire précisant que ces informations restent strictement dans votre application pour votre profil local et vos invitations calendrier). Aucun mot de passe ni code secret ne vous est réclamé tant que vous n'avez pas choisi de verrouiller ou de chiffrer un Carnet.

Trois choix immédiats vous sont proposés :
- **Créer votre premier Carnet** (à partir d'un modèle prêt à l'emploi ou d'un Carnet vierge) ;
- **Retrouver vos données existantes** si vous changez d'appareil ou réinstallez l'application (restauration d'une sauvegarde ou reconnexion à votre espace de synchronisation) ;
- **Importer une ancienne sauvegarde** issue de la version précédente (*Mes Agendas Autonomes*).

Un petit conseil discret apparaît uniquement dans un navigateur Web non encore installé pour vous inviter à ajouter Cami sur votre écran d'accueil ou votre bureau, afin de mieux protéger vos données et d'y accéder d'un clic même hors réseau.

## 1.4. La vie quotidienne dans un Carnet : s'organiser simplement

Chaque Carnet a sa propre personnalité visuelle : un nom libre, une jolie icône en relief, une couleur d'accentuation parmi douze teintes harmonieuses et un bandeau de repère en haut de l'écran qui rappelle toujours dans quel Carnet vous travaillez.

À l'intérieur de chaque Carnet, vous disposez d'outils permanents simples et cohérents :
- **Découper sans limite :** un élément peut contenir des sous-éléments, qui peuvent eux-mêmes contenir d'autres sous-éléments. Déplacer un parent emporte proprement toute sa branche. Si vous changez la date ou le statut d'un parent ayant des sous-éléments encore actifs, Cami ne fait rien dans votre dos : il vous propose clairement de décaler ou d'appliquer ce changement à la descendance, ou d'annuler.
- **Huit statuts clairs et invariables :** *Activé*, *Nouveau* (pour ce que vous capturez à la volée à la voix), *En attente*, *Bloqué*, *Reporté*, *Terminé*, *Archivable* (distinct de *Terminé*, masqué par défaut séparément pour distinguer ce qui est fini de ce qui est prêt à être rangé) et *Supprimé* (en corbeille).
- **Une gestion souple du temps :** une fiche peut avoir une heure précise, durer toute la journée, s'étaler sur plusieurs jours ou rester volontairement sans date. Cami retient automatiquement la date de création et la date de dernière modification réelle, permet de distinguer une **date prévue** d'une **date d'échéance** et accepte **plusieurs rappels simultanés** sur un même élément (quelques minutes avant comme plusieurs mois à l'avance, par exemple pour penser à réserver un contrôle technique).
- **Des répétitions maîtrisées :** toute fiche peut se répéter (tous les jours, semaines, mois, années…), sans fin ou avec une limite au choix : une date de fin, une durée maximale ou un nombre maximal de répétitions. Une occurrence isolée modifiée ou déplacée porte un petit symbole visuel distinct pour ne pas la confondre avec la série normale.
- **Une ergonomie apaisée :** l'en-tête reste court et lisible (une ligne sur ordinateur, deux maximum sur petit smartphone). Cliquer sur un élément le déplie sans faire disparaître ce que vous aviez déjà ouvert ni perdre votre sélection multiple ; une **barre d'actions unique** reste toujours accessible sous l'en-tête sans jamais cacher le contenu. Les poignées de déplacement restent invisibles pour ne pas charger la vue, mais il suffit de saisir et glisser un élément pour le réorganiser. En cas d'erreur, un bouton **Annuler** (et les raccourcis clavier habituels) permet de revenir en arrière immédiatement.
- **Des explications claires dès qu'une action est empêchée :** si une règle bloque une action (par exemple archiver une série qui a encore des rendez-vous à venir, ou archiver une facture non payée), Cami ne vous laisse jamais devant un silence ou un bouton muet : un encart persistant vous explique en français simple *pourquoi* c'est bloqué et *comment* le débloquer.
- **Des barres de progression rassurantes :** pour les actions un peu longues (sauvegarde, synchronisation, import, recherche de doublons…), un indicateur fluide et discret apparaît uniquement si l'opération dure plus d'un quart de seconde, affiche clairement l'étape en cours et propose un bouton *Annuler* dès que possible.

## 1.5. Les 58 carnets prêts à l'emploi (vie personnelle et petites entreprises)

Dès l'ouverture du catalogue de création, deux onglets très clairs séparent **29 Carnets « Particuliers & Famille »** et **29 Carnets « Petites entreprises, Artisans & Indépendants »**, avec une barre de recherche rapide. Chaque modèle s'ouvre avec une courte fiche explicative que vous pouvez choisir de ne plus réafficher, et vous pouvez créer autant de Carnets que vous voulez à partir d'un même modèle (par exemple un Carnet par chantier ou par enfant).

- **Côté Particuliers & Famille (29 modèles) :** suivi d'échéances et de rendez-vous, bibliothèque et objets prêtés, idées et notes vocales, projets et travaux de maison, livre des comptes et patrimoine, vacances et comptes entre amis, suivi santé familial (protégeable par code), achats et ventes d'occasion, locations et prêts entre particuliers, entretien maison et véhicules (temps et kilométrage), abonnements et contrats, fêtes et anniversaires, cuisine anti-gaspi et repas, listes de courses (par magasin et par rayon), garanties et litiges, potager et plantes d'intérieur, habitudes et défis, valises et listes de contrôle réutilisables, voyages et itinéraires, animaux et suivi vétérinaire, cadeaux sans doublon (verrouillable), ménage et corvées tournantes, apprentissage et révisions espacées, sport et usure d'équipement, cave à vin et bocaux, garde alternée et aidants, congés et ponts optimisés, bénévolat et permanences, et enfin un carnet **Astronomie, systèmes stellaires et observations** organisé en plusieurs tableaux reliés (constellations, étoiles, planètes, lunes et soirées d'observation).
- **Côté Petites entreprises, Artisans & Indépendants (29 modèles) :** interventions et chantiers clients, stock d'atelier ou camionnette avec seuils d'alerte, devis/factures et relances simples, flotte de véhicules et matériel partagé, calendrier éditorial, rendez-vous clientèle avec temps tampon de préparation, commandes sur mesure, gîtes et chambres d'hôtes, service après-vente et matériel de courtoisie, marchés/foires et rentabilité, suivi des prospects, fournisseurs et réassort, sous-traitants et enchaînements, planning d'équipe et astreintes, pointage et forfaits d'heures prépayés, hygiène alimentaire et chaîne du froid, sécurité et équipements de protection, formations et émargement, échéances fiscales/sociales et assurances, notes de frais et indemnités kilométriques, dépôt-vente et consignation, lots de production et récoltes, séances photo et livrables, contrats d'entretien récurrents, conciergerie et ménage multi-sites, livraisons locales et emballages consignés, bons cadeaux et avoirs, réclamations et sinistres, et enfin un carnet **Catalogue produits, prestations, variantes et coûts de revient** reliant gammes, produits, variantes, matières/temps et fiches de coût avec calcul automatique de la marge.

## 1.6. Créer ses propres carnets, ajouter des médias et utiliser son téléphone

Vous n'êtes jamais enfermé dans les 58 modèles fournis.

- **En mode simple (accessible à tous) :** vous pouvez partir d'un Carnet vierge ou adapter un modèle existant, choisir vos options, ajouter librement des champs utiles (texte court, notes longues, nombre entier, nombre avec unité comme *kg* ou *km*, montant exact, date/heure, case à cocher, liste de choix colorée, étiquettes multiples, note en étoiles, lien vers un contact ou un autre Carnet, média ou mesure de capteur), puis sauvegarder cette structure vide comme **Modèle personnel** réutilisable autant de fois que vous le souhaitez. Les deux grands Carnets à plusieurs tableaux reliés (Astronomie et Catalogue produits) s'utilisent directement en mode simple, sans aucun réglage compliqué.
- **Médias riches hors-ligne :** chaque élément peut recevoir des photos (avec petites vignettes légères pour ne pas ralentir l'écran), des **notes vocales enregistrées au micro**, de courtes vidéos et des documents (fiches, modes d'emploi, factures numérisées). Les fichiers lourds ne s'ouvrent que lorsque vous cliquez dessus.
- **Capteurs de votre appareil :** selon ce que votre téléphone, tablette ou ordinateur est capable de fournir (appareil photo pour scanner un code-barres de livre ou de produit sans Internet, micro, position GPS, mouvement, ou podomètre natif sur l'application mobile installée), Cami peut proposer de remplir une mesure automatiquement après votre accord explicite. Si un appareil ne possède pas le capteur, le bouton correspondant n'apparaît tout simplement pas et vous pouvez toujours saisir la valeur à la main.
- **Plus tard, en mode avancé (« Mode Expert ») :** pour les utilisateurs qui souhaitent aller encore plus loin, un atelier dédié permettra de concevoir leurs propres formulaires à plusieurs onglets et sections conditionnelles, leurs propres **Carnets à plusieurs tableaux reliés** avec schéma visuel des relations, plusieurs vues enregistrées par Carnet, des compteurs de synthèse en haut d'écran, leurs propres modules réutilisables, des formules de calcul automatiques cliquables (sans écriture de code risquée), et de partager leurs modèles vides sans jamais inclure leurs données privées.

## 1.7. Voir ses informations autrement : listes, calendriers, tableaux et carnets combinés

Selon votre humeur et le type de Carnet, vous pouvez afficher exactement les mêmes données sous plusieurs angles :
- **Liste hiérarchique** dépliable ;
- **Vue Journée** heure par heure ;
- **Vue Semaine** en colonnes ;
- **Planning multi-semaines** pour les périodes longues ;
- **Calendrier mensuel** très lisible : chaque semaine peut s'ajuster automatiquement à son jour le plus chargé, ou afficher le mois entier sans défilement, avec possibilité de zoomer sur tout le calendrier, sur une seule case chargée ou même de comparer plusieurs journées côte à côte ;
- **Vue Année** montrant la densité d'activité sur douze mois ;
- **Galerie de cartes illustrées** pour les objets, plantes, livres ou réalisations ;
- **Balance et équité financière** (« qui doit combien à qui ») ;
- **Tableau / Grille de données** en colonnes configurables, triables et filtrables, pour parcourir n'importe quel Carnet comme un tableur propre ;
- **Arbre relationnel** sur les Carnets à plusieurs tableaux reliés (par exemple *Constellation → Étoile → Planète → Lune*), complété d'une barre d'onglets pour passer d'un tableau à l'autre et d'une fiche détaillée montrant automatiquement les éléments enfants reliés.

À tout moment, vous pouvez aussi regrouper plusieurs Carnets dans un **Carnet combiné** (temporaire ou enregistré) : tout s'affiche ensemble sans rien dupliquer, chaque fiche garde la couleur de son Carnet d'origine, les éléments sans date restent accessibles dans un petit panneau repliable sur le côté pour ne jamais disparaître, et vous modifiez directement chaque fiche dans son Carnet source.

## 1.8. Relier ses idées, ses contacts, ses biens et ses comptes sans tout recopier

Les Carnets communiquent naturellement entre eux :
- **Deux annuaires partagés** (les *Personnes physiques* et les *Personnes morales* comme les entreprises, associations ou administrations) évitent de ressaisir vos contacts partout. Une personne peut être rattachée à plusieurs organisations avec plusieurs rôles, et chaque fiche peut porter un rôle vis-à-vis de vous (par exemple *Fournisseur matériel électrique* ou *Contrôleur chaudière*).
- **Acteurs et Ressources partagées (en option) :** un Carnet peut activer des acteurs par rôle (responsable, participant, intervenant…) et puiser dans un catalogue commun de véhicules, lieux, matériels, services ou compétences. Vous pouvez même noter un besoin général (« 3 électriciens ») puis remplacer progressivement chaque place par une personne réelle tirée de l'annuaire (« 1 électricien + Jean + Marie »).
- **Envoi universel vers n'importe quel calendrier :** depuis n'importe quel Carnet, sélectionnez des éléments pour créer un fichier de calendrier standard importable dans Google Calendar, Apple Calendrier, Outlook ou Thunderbird, **avec vos rappels inclus**. Si des éléments n'ont pas encore de date ou d'heure, Cami vous propose une date provisoire modifiable pour le groupe. Une case cochée par défaut vous permet aussi d'ajouter l'événement à votre propre calendrier.
- **Liens entre Carnets et protection contre les liens cassés :** reliez une idée à un rendez-vous, un livre prêté à un ami, une dépense à un bateau, ou envoyez en aller-retour les ingrédients manquants de votre Carnet *Cuisine* vers votre Carnet *Courses* (et inversement quand vous terminez le caddie). Si une fiche reliée va à la corbeille, le lien affiche discrètement qu'elle est en corbeille ; si elle est supprimée définitivement, Cami conserve proprement son ancien nom (sauf s'il vient d'un Carnet chiffré secret) avec deux boutons en un clic pour retirer ou remplacer le lien.
- **Calculs honnêtes et exacts :** les comptes financiers évitent tout double comptage (une dépense a une seule nature comptable principale, complétée par des étiquettes libres ou le bien rattaché). Le patrimoine se répartit en quatre grandes poches, un simulateur « Et si ? » sur un à dix ans permet de tester des choix sans toucher à vos vrais comptes, et les comptes de vacances entre amis calculent au centime près les parts pondérées, les apports en nature (voiture, logement, matériel) et les intérêts journaliers exacts d'un prêt amical.

## 1.9. Travailler ensemble, protéger sa vie privée et ne jamais rien perdre

- **Tout reste sous votre contrôle, même en cas de fausse manœuvre :** une suppression place d'abord l'élément dans la **Corbeille** (conservation illimitée par défaut, ou purge automatique optionnelle après 30, 60 ou 90 jours). L'archivage existe en deux niveaux : un rangement discret à l'intérieur de l'application (toujours retrouvable en un clic) et une sortie externe en « carton de stockage » vérifié pour alléger un téléphone. Un outil intégré de **dédoublonnage** repère et classe proprement les vrais doublons, les faux doublons légitimes (même nom à deux dates différentes) et les cas ambigus à trancher côte à côte.
- **Sauvegardes lisibles par un humain :** à tout moment, vous pouvez créer une sauvegarde complète en un seul fichier compressé qui contient à la fois la copie fidèle pour Cami, **un dossier lisible directement par vous** (fichiers tableurs en français avec de vrais noms au lieu de codes techniques, et une légende claire), et vos médias. Par défaut, la restauration propose une fusion intelligente sans écraser ce que vous avez ajouté depuis.
- **Chiffrement simple avec un seul Code Maître :** tant que vous n'en avez pas besoin, aucun code n'est imposé. Dès que vous souhaitez verrouiller l'application au démarrage, chiffrer un Carnet sensible (santé, cadeaux, codes d'accès, finances) ou synchroniser de façon protégée votre clé d'assistant IA, vous choisissez **un seul Code Maître** (code numérique ou mot de passe), accompagné d'une **phrase personnelle aide-mémoire** et d'une **Clé de Secours** hors-ligne à imprimer ou sauvegarder. Une petite pastille en haut du Carnet indique discrètement votre niveau réel de protection (non sécurisé, verrouillé, Carnet chiffré ou tout chiffré).
- **Conçu pour le travail en famille ou en petite équipe :** la première personne créée est administrateur des données (sans jamais pouvoir bloquer tout le monde en supprimant le dernier administrateur). Par défaut, tout nouveau Carnet est **privé** — invisible aux autres, même aux administrateurs — tant que son propriétaire ne décide pas de le partager ou de le rendre public (en lecture seule par défaut). En lecture seule, tous les boutons de création, modification et suppression disparaissent complètement. Si quelqu'un oublie à la fois son code, son indice et sa clé de secours, un administrateur peut l'aider à récupérer son accès (sur place ou à distance), sans jamais pouvoir lire le contenu des Carnets privés de la personne.
- **Quatre thèmes visuels confortables et zooms séparés :** choisissez entre *Sombre*, *Clair*, *Forêt* (sombre végétal apaisant) et *Léger* (ni trop sombre, ni trop clair). Sur chaque appareil indépendamment, vous pouvez régler la taille des **données métier** (de 50 % à 200 %, y compris par pincement à deux doigts sur écran tactile) sans changer la taille des menus et boutons (de 75 % à 150 %).

## 1.10. L'assistant facultatif « Parler à Cami »

Si vous le souhaitez, une option entièrement facultative — **« Parler à Cami »** — vous permet de piloter l'application en discutant par écrit ou en dictant vos phrases grâce au micro gratuit de votre appareil, tout en continuant à cliquer à la main quand vous voulez.

Elle n'est jamais imposée et ne laisse aucune trace si vous ne l'activez pas. Elle peut rechercher des informations, créer ou modifier des fiches, réorganiser des éléments, changer de vue ou préparer un export en s'appuyant sur ce que vous avez sous les yeux. Mais **vous gardez toujours le dernier mot** :
- un bouton **Stop** arrête l'assistant instantanément ;
- un bouton **Annuler ces actions** défait en un clic ce qu'il vient de faire dans votre dernier message ;
- un interrupteur **Mode Lecture seule** le limite au simple conseil ;
- toute action risquée ou définitive (suppression définitive, retrait d'un module, export vers l'extérieur, changement de sécurité) ouvre obligatoirement une vraie fenêtre de confirmation humaine ;
- vos Carnets chiffrés restent exclus par défaut des échanges en ligne, votre historique de discussion reste uniquement sur votre appareil (et s'efface au verrouillage), et vos photos ne sont jamais envoyées automatiquement (seulement si vous en joignez une explicitement à un message).

Vous restez libre de choisir votre propre fournisseur d'assistant en ligne (ou un moteur local sur un ordinateur puissant) et votre clé d'accès personnelle est protégée par votre Code Maître unique.

## 1.11. Utiliser Cami partout, même sans Internet, et choisir ses options librement

Cami le Carmalin est conçu pour fonctionner **sans connexion Internet** sur tous les appareils du quotidien : directement dans un navigateur moderne (et installable sur l'écran d'accueil), ou en véritable application installée sur **Android**, **iPhone et iPad**, **Windows** (y compris version complète hors-ligne et version portable sur clé USB sans droit administrateur), **macOS** et **Linux**. Une mise à jour ou une réinstallation préserve vos données, et vous pouvez retrouver en un clic vos Carnets, vos achats (*Restaurer mes achats*, e-mail d'achat ou fichier de licence) ainsi que les réglages de confort de votre appareil (ou les copier sur un nouvel appareil), sans aucun identifiant matériel intrusif.

Pour synchroniser vos appareils entre eux, vous choisissez votre support privé : un dossier local, votre propre espace Google Drive (ou OneDrive / iCloud Drive), ou un serveur personnel optionnel. Si deux appareils modifient en même temps la même longue note hors ligne, Cami évite de perdre du texte en affichant proprement les deux versions l'une sous l'autre avec un avertissement clair.

Côté tarifs, la base est **gratuite à vie et sans compte imposé** (tout le cœur de Cami, le Carnet d'échéances, quelques Carnets phares et les outils principaux), financée en version gratuite et pendant l'essai de **30 jours sans carte bancaire** par une **publicité courte et non intrusive** (sans aucune transmission de vos données Cami, absente des fenêtres de saisie, de l'impression et des exports). Les étages payants (*Plus*, *Complet*, *Expert*) — ainsi qu'une petite option dédiée **« Sans publicité »** accessible même en étage Gratuit — suppriment totalement la publicité sans laisser de trace, ouvrent davantage de Carnets, les outils métiers et le futur Mode Expert, et n'ajoutent jamais de cadenas agaçants dans vos barres quotidiennes. L'option *« Parler à Cami »* fonctionne à part avec votre propre clé d'accès. Des services humains (installation clé en main, hébergement privé géré, création de Carnet sur mesure, accompagnement) restent totalement facultatifs. Et surtout, **vos données ne sont jamais prises en otage** : même si un essai ou une formule se termine, tout reste consultable, recherchable, imprimable et exportable à vie.

---

# Partie 2 — Cahier des charges général

## 2.1. Vision produit, public cible, vocabulaire et langues

- **Nom officiel :** **Cami le Carmalin** (*« Le Carnet Malin à votre Image — L'ami de vos journées, projets et activités »*). Version de référence de la réimplantation : **`v2.0.0.0`**.
- **Publics cibles :** parité fonctionnelle stricte entre **Particuliers & Famille** et **Petites entreprises, Artisans, Indépendants & Associations**, sans jargon comptable ni ERP lourd.
- **Vocabulaire normatif exclusif de l'interface générique :**
  - **« élément » / « sous-élément »** (jamais « tâche / sous-tâche », sauf à l'intérieur d'un Carnet explicitement dédié aux tâches ou dans le texte saisi par l'utilisateur) ;
  - **« Carnet »** (et **« Carnet combiné »** pour une superposition virtuelle multi-carnets) ;
  - **« Calendriers »** pour les vues temporelles (« Agenda » n'est plus un mot système réservé).
- **Langues cibles (`6` langues officielles) :** français (livré dès le socle), puis anglais, néerlandais, allemand, espagnol et italien. Tous les textes d'interface, messages d'erreur, valeurs d'usine et définitions du dictionnaire de données sont traduisibles sans traduire les contenus saisis par l'utilisateur. Aucun sélecteur de langue ne doit être affiché tant qu'une seule langue est disponible.

## 2.2. Catalogue exhaustif des 58 archétypes de Carnets (`29 + 29`)

Chaque modèle d'usine est immuable et peut instancier un nombre illimité de Carnets personnalisés. Le sélecteur de création les présente en **2 onglets** avec filtre rapide et courte notice explicative affichée à la première ouverture (désactivable via « Ne plus afficher ») et regroupée dans la documentation hors-ligne.

### Volet « Particuliers & Famille » (29 modèles : `#1` à `#28` + `#57`)
1. **#1 Carnet d'échéances** *(modèle historique de référence)* — éléments datés, date de création/modification auto, date d'échéance distincte de la date prévue, rappels multiples multi-mois, hiérarchie, 8 statuts, priorités, récurrences bornables, acteurs.
2. **#2 Bibliothèque, Objets & Collections Familiales** — inventaire, scan code-barres ISBN/EAN hors-ligne, prêts & emprunts liés à l'annuaire.
3. **#3 Idées, Notes & Pense-bête** — capture texte ou vocale sans date obligatoire, conversion en 1 clic vers un projet ou rendez-vous.
4. **#4 Projets Personnels, Bricolage & Chantiers de la Maison** — découpage hiérarchique, étapes, photos avant/après.
5. **#5 Livre des Comptes du Foyer & Patrimoine Simple** — trésorerie, patrimoine 4 poches, quote-part, simulateur 1–10 ans.
6. **#6 Vacances, Sorties & Comptes entre Amis** — parts pondérées, apports en nature, dettes avec intérêts journaliers exacts.
7. **#7 Santé & Suivi Médical Familial** — coffre chiffré recommandé, prises, ordonnances, constantes.
8. **#8 Achats & Ventes en Ligne / Petites Annonces** — cycle *Annonce ➔ Contact ➔ Accord & Paiement ➔ Colis suivi ➔ Réception*.
9. **#9 Locations & Prêts de Biens entre Particuliers** — mise/prise en location, gratuité totale, multi-journées, acompte/solde dû, caution, états des lieux photo.
10. **#10 Entretien de la Maison & des Véhicules** — rappels hybrides temps ou compteur (km/heures).
11. **#11 Abonnements & Contrats du Foyer** — coût annuel consolidé, alerte 1 mois avant échéance de résiliation.
12. **#12 Fêtes, Cérémonies & Événements Familiaux** — compte à rebours, déroulé minute par minute, convives.
13. **#13 Cuisine, Repas de la Semaine & Anti-Gaspi** — Midi/Soir, alertes péremption, matching recettes hors-ligne + connecteurs web optionnels, boucle avec `#14`.
14. **#14 Listes de Courses** — double classement magasin / rayon, favoris 1 tap, mode Caddie au pouce, boucle avec `#13`.
15. **#15 Garanties, Factures SAV & Litiges** — fin de garantie calculée, journal des échanges, compteur de jours sans réponse.
16. **#16 Potager, Jardin & Soin des Plantes** — suivi saisonnier, luminosité, pré-remplissage botanique web optionnel.
17. **#17 Habitudes, Rythme de Vie & Défis** — régularité, séries réussies, bouton Pause/Vacances.
18. **#18 Valises, Trousses & Checklists Réutilisables** — par sac/contenant, réinitialisation en 1 clic, péremption trousses.
19. **#19 Voyages, Road-trips & Itinéraires** — étapes multi-fuseaux, billets/QR hors-ligne, budget.
20. **#20 Animaux de Compagnie & Vétérinaire** — fiches multi-animaux, vaccins cycliques, rations, consignes pet-sitter.
21. **#21 Cadeaux, Attentions & Anti-Doublon** — matrice Personne × Occasion verrouillable par code, historique inter-années.
22. **#22 Ménage, Rangement & Corvées Tournantes** — rotation équitable automatique entre personnes par zone.
23. **#23 Apprentissage, Langues & Révisions Espacées** — intervalles `J+1, J+3, J+7, J+21, J+60`, cartes recto-verso.
24. **#24 Sport, Entraînements & Usure d'Équipement** — séries/allures/records, chronomètre repos, compteur km matériel.
25. **#25 Cave à Vin, Bocaux & Stock Longue Durée** — fenêtres de maturité FIFO, emplacement, décrémentation 1 tap.
26. **#26 Garde Alternée, Vie Scolaire & Aidants** — alternance asymétrique, vacances, fiches de transmission.
27. **#27 Congés, RTT, Heures Supp. & Ponts Optimisés** — soldes jours/heures, suggestion de ponts.
28. **#28 Bénévolat, Association & Permanences** — jauge de places disponibles, suivi cotisations.
29. **#57 Astronomie, Systèmes Stellaires & Observations** *(base relationnelle multitable à 5 tables)* — Constellations/Galaxies ➔ Étoiles ➔ Planètes/Exoplanètes ➔ Lunes/Satellites + Observations & Missions (`N-à-N` vers tout astre, GPS, instrument, photos/croquis/notes vocales).

### Volet « Petites entreprises, Artisans & Indépendants » (29 modèles : `#29` à `#56` + `#58`)
30. **#29 Interventions, Dépannages & Fiches Chantier** — prévu vs réel, photos Avant/Après, pièces posées, récapitulatif A4.
31. **#30 Stock d'Atelier, Camionnette & Réapprovisionnement** — seuil mini, emplacement, scan EAN entrée/sortie.
32. **#31 Devis, Factures & Relances Clients TPE** — pipeline *Demande ➔ Devis ➔ Acompte ➔ Réalisé ➔ Facture ➔ Payée*, retard, A4, scellement probant.
33. **#32 Flotte de Véhicules & Matériel Partagé** — anti-double-affectation, relevé km/heures, pannes.
34. **#33 Calendrier Éditorial & Communication Locale** — pipeline *Idée ➔ Rédaction ➔ Visuels ➔ Programmé ➔ Publié*.
35. **#34 Prises de RDV Clientèle & Fiches Habitudes** — durée par prestation, temps tampon nettoyage, relance retour.
36. **#35 Commandes Sur-Mesure & Fabrications Atelier** — cotes, allergènes, date butoir, acompte, suivi atelier.
37. **#36 Gîtes, Chambres d'Hôtes & Meublés** — anti-chevauchement, battement ménage auto, taxe de séjour.
38. **#37 SAV Comptoir, Réparations & Courtoisie** — ticket dépôt, panne, attente pièce, prêt de courtoisie.
39. **#38 Marchés, Foires, Salons & Ventes Éphémères** — emplacements, redevance, météo, checklist stand, rentabilité nette.
40. **#39 Prospects, Demandes Entrantes & Bouche-à-Oreille** — pipeline doux avant devis, relance J+7.
41. **#40 Fournisseurs, Réassort & Comparatif Délais/Prix** — franco de port, délais constatés, historique prix, réception partielle.
42. **#41 Sous-Traitants & Coordination Inter-Corps de Métier** — dépendances bloquantes, validité attestations.
43. **#42 Planning d'Équipe, Astreintes & Remplacements** — plages d'ouverture, tours de garde, repos compensateurs.
44. **#43 Pointage & Forfaits d'Heures Prépayés** — chronomètre ou saisie par tranches, alerte à 80 %, vers facture.
45. **#44 Traçabilité Hygiène & Chaîne du Froid (HACCP simplifié)** — températures horodatées, DLC d'ouverture, archive scellée.
46. **#45 Sécurité, EPI & Habilitations** — CACES, SST, extincteurs, alerte interdiction d'emploi si expiré, archive scellée.
47. **#46 Formations, Ateliers & Suivi des Participants** — jauge/liste d'attente, émargement A4, attestation.
48. **#47 Échéances Fiscales, Sociales, Assurances & Baux TPE** — TVA, cotisations, assurances, provision recommandée.
49. **#48 Notes de Frais, Indemnités Km & Export Comptable** — photo ticket, HT/TVA, barème km, lot mensuel, archive scellée.
50. **#49 Dépôt-Vente, Consignation & Rétrocession** — commission, vendu/invendu, bordereau de reversement.
51. **#50 Lots de Production, Récoltes & Artisanat Alimentaire** — numéros de lots, rendement, calibrage.
52. **#51 Tournages, Séances Photo & Livrables** — repérage, autorisation image, checklist matériel, tri/retouche/galerie.
53. **#52 Contrats d'Entretien & Maintenance Récurrents** — visites périodiques générées auto, reconduction.
54. **#53 Tournées de Nettoyage & Conciergerie Multi-Sites** — codes d'accès chiffrés, checklist site, incident photo.
55. **#54 Livraisons Locales, Tournées & Consignes** — ordre de passage, preuve de dépôt, suivi emballages consignés.
56. **#55 Bons Cadeaux, Avoirs & Fidélité Locale** — numéro, solde restant, expiration.
57. **#56 Réclamations Clients, Sinistres & Litiges Pro** — chronologie horodatée, photos constat, expertise, geste accordé.
58. **#58 Catalogue Produits, Prestations, Variantes & Coûts de Revient** *(base relationnelle multitable à 5 tables)* — Gammes ➔ Produits/Prestations (prix HT/TTC, coût de revient et marge calculés automatiquement) ➔ Variantes (dépendance forte) + Matières/Composants/Temps unitaires + Nomenclatures (`N-à-N` avec quantité et `%` perte).

## 2.3. Socle commun permanent et gestion du temps, des statuts et de la hiérarchie

- **10 Briques socles obligatoires (toujours actives dans 100 % des Carnets, invisibles de la sélection standard de modules, inspectables en lecture seule en Mode Développeur) :**
  1. Arborescence hiérarchique illimitée (parent / sous-éléments) ;
  2. Les **8 Statuts système verrouillés** (`Activé`, `Nouveau` [dictée vocale], `En attente`, `Bloqué`, `Reporté`, `Terminé`, `Archivable` [sarcelle, masqué et comptabilisé indépendamment de `Terminé`], `Supprimé`) ;
  3. Filtres, tris multicritères et recherche avancée (booléenne / expressions régulières) ;
  4. Médias et pièces jointes hors-ligne (photos, audio, vidéo, documents) avec vignettes légères ;
  5. Corbeille récupérable ;
  6. **Archivage hybride** (logique interne réversible + sortie externe vérifiée en lot) ;
  7. **2 Annuaires partagés** (Personnes physiques + Personnes morales) ;
  8. **Passerelle calendrier universelle `.ics`** (100 % événements + rappels) ;
  9. **Dédoublonnage** (3 catégories, intra-Carnet et inter-Carnets, mémoire des paires ignorées) ;
  10. **Progression fluide** (délai anti-clignotement 250 ms, mouvement continu sans faux pourcentage, bouton *Annuler* quand possible).
- **4 régimes temporels universels :** (1) *Horaire strict*, (2) *Journée entière*, (3) *Multi-journées*, (4) *Intemporel (sans date)*.
- **Champs temporels communs :** dates de création et de modification automatiques en lecture seule (modification mise à jour uniquement lors d'une vraie édition métier), **date d'échéance** distincte de la **date prévue**, et **rappels multiples simultanés** (en minutes, heures, jours, semaines ou mois — y compris plusieurs mois avant — et/ou à date/heure fixe, avec libellé court optionnel).
- **Fuseaux horaires et changements d'heure :** distinction entre date seule, heure murale locale invariante (voyages, routines) et heure liée à un fuseau précis (visio, vols) ; traitement déterministe des heures inexistantes ou doublées lors des passages été/hiver.
- **Limites facultatives de fin de récurrence :** vide par défaut (*Sans fin*), ou au choix *Date de fin*, *Durée maximale* ou *Nombre maximal de répétitions* (1ʳᵉ occurrence incluse). Conservation du statut présent avant cochage sur les séries récurrentes (sans repli si créé à `Terminé`, `Archivable` ou `Supprimé`). Une série active générant encore des occurrences futures ne peut pas être archivée.
- **Propagation hiérarchique parent ➔ sous-éléments (jamais destructrice en silence) :**
  - *Dates / échéance :* enfants inchangés par défaut ; proposition contextuelle de décaler les sous-éléments datés du même écart ; alerte douce si la nouvelle échéance parent précède un sous-élément actif.
  - *Statuts :* passage du parent à *Terminé*, *Archivable* ou *Supprimé* avec enfants actifs ➔ choix explicite (*Appliquer à toute la descendance active* ou *Annuler*, double confirmation en purge) ; statuts intermédiaires (*En attente*, *Bloqué*, *Reporté*) ➔ inchangés par défaut avec case optionnelle ; réouverture d'un sous-élément sous parent *Terminé* ➔ réouverture automatique du parent.
  - *Attributs & opérations structurelles :* titre/description/médias propres au parent ; priorité/catégories/acteurs/états jamais écrasés sans action explicite ; la récurrence du parent gouverne la branche ; déplacement, copie, duplication, archivage et transfert sont toujours atomiques sur toute la branche (1 seule annulation *Annuler*).
- **Intégrité des liens croisés en 3 états :** (1) cible en Corbeille ➔ lien préservé avec pastille *(En corbeille)*, rétabli à la restauration ; (2) avant purge définitive ➔ avertissement du nombre de liens entrants dans la confirmation ; (3) après purge définitive ➔ affichage propre *[Nom d'origine] (Élément supprimé)* (hors titres issus d'un Carnet chiffré secret) avec actions 1 clic *Retirer* / *Remplacer*.
- **Détection préventive des chevauchements horaires :** alerte discrète non bloquante lorsqu'un créneau empiète sur un autre Carnet ouvert.
- **Transparence pédagogique sur tout blocage logique :** tout refus ou différé métier affiche de façon persistante (fermeture manuelle `×`, jamais d'échec muet) **(1) pourquoi** l'action est bloquée et **(2) comment** la débloquer.

## 2.4. Briques modulaires, Carnets multitables, Création libre (Mode Simple vs Mode Expert) et Modèles personnels

- **Catalogue ouvert de Briques optionnelles (base fondatrice `A`–`J` extensible) :**
  - Temps, collisions & tampons (`A`) ; Cycles hybrides date/compteur & alertes (`B`) ; Stock quantifié, seuils mini, FIFO/DLC & réassort (`C`) ; Catalogue, scan caméra & prêts/consignation (`D`) ; Pipelines d'avancement / **États personnalisés** (`E`, aucun libellé verrouillé, modèles prêts à l'emploi + modèle `Vierge`, badge affiché juste à gauche du statut) ; Moteur financier exact (`F`) ; Rotation équitable, alternance & tournées (`G`) ; Jauge d'inscrits & chrono/forfaits (`H`) ; Capture libre, matrice relationnelle & coffre chiffré (`I`) ; Documents HTML A4 autonomes (`J`) ; plus les modules transversaux optionnels **Acteurs & Types de rôles** et **Ressources partagées**.
- **Règle « Zéro Trace » absolue :** toute brique désactivée disparaît physiquement de l'écran, des filtres, des tris, des recherches, des impressions et des exports, et sa purge confirmée (double confirmation) efface ses données **exclusivement** dans ce Carnet tout en préservant toutes les autres briques actives et les référentiels transversaux partagés. Lors d'un transfert d'éléments vers un autre Carnet ne possédant pas une brique utilisée, un encart pré-coché propose de l'activer et de créer ses champs avant le transfert. Lors de l'ouverture/import d'un ancien Carnet contenant des données d'une brique non sélectionnée, une fenêtre de récupération pré-cochée propose de la réactiver (double confirmation avant toute perte).
- **Mode Simple (standard) :** création de Carnet vierge ou adapté, sauvegarde de la structure vide en **Modèle personnel** (synchronisé entre appareils), **usage direct des Carnets multitables prêts à l'emploi** (`#57`, `#58` ou modèle partagé, sans aucun outil de conception technique visible), palette des **12 types de champs utiles** (texte court, texte long, entier, décimal avec unité, montant exact, date/heure, oui/non, choix unique coloré, choix multiples, note étoiles/jauge, lien/contact/URL/téléphone/e-mail, média typé & capteur) et paramétrage simple des vues/colonnes.
- **Carnets bases relationnelles multitables :** zéro trace sur les Carnets mono-table ; sur multitable, barre d'onglets horizontale des tables internes, fiche *Maître ➔ Détail* avec listes inverses et bouton *+ Ajouter…* pré-relié (masqué en lecture seule), champs miroirs (*Lookups*) et totaux/compteurs automatiques (*Rollups*), et suppression sans cascade silencieuse (sur relation à dépendance forte, choix explicite *Détacher* ou *Mettre aussi en Corbeille les N fiches dépendantes* en 1 transaction *Annuler*).
- **Mode Expert (futur atelier avancé, masqué tant que non livré) :** Studio de Carnet avancé (formulaires multi-sections/conditionnels, multi-vues nommées sauvegardées, compteurs KPI en en-tête, **conception libre de schémas multitables** avec aperçu *Schéma des relations* replié en liste sur mobile), créateur de Modules déclaratifs utilisateur (*Zéro Trace* identique aux briques natives), moteur de formules et agrégations sans code (arithmétique exacte, logique, dates, textes, agrégations enfants/liens/période, zéro code exécutable libre), automatisations locales bornées sans boucle, gabarits HTML A4 par blocs structurés, et partage communautaire de modèles vides (avec écran d'audit préalable obligatoire avant import).

## 2.5. Les 10 vues, la navigation, les 4 modales de réglages et l'ergonomie sur tout écran

- **Les 10 vues cibles :** (1) Liste hiérarchique, (2) Journée détaillée, (3) Semaine en colonnes, (4) Planning multi-semaines, (5) Mois calendrier (3 modes de hauteur : *Adaptatif par semaine* [défaut], *Mois entier pondéré*, *Hauteur fixe* + zoom global + zoom 1 case + comparaison multi-cases), (6) Année thermique, (7) Galerie & Collections, (8) Balance & Équité financière, (9) **Carnet combiné** multi-carnets (zéro copie, teinte d'origine par élément, édition routée vers la source, création `+` demandant le Carnet cible, volet repliable **`Sans date (N)`** / groupe `Sans [champ]` / mention `sur N avec montant` pour les champs absents), (10) **Tableau / Grille de données** (paginé, colonnes configurables incluant lookups/rollups, utilisable sur tous les Carnets) — plus **Vue Arbre relationnel** sur les Carnets multitables.
- **Navigation épurée (`1` ligne PC / `2` max smartphone) :** logo ludique, Menu principal `☰` (Mes Carnets, Préférences générales, Réglages de cet appareil & Diagnostic [jamais le mot « Santé »], Référentiels partagés, Sauvegarder/Restaurer, Guide de démarrage, version avec 5 clics rapides pour Mode Développeur), Cartouche cliquable du Carnet actif (sélecteur en liste plate jusqu'à 3 Carnets / sans catégorie, puis sections pliables par catégorie + *Sans catégorie* selon reclassement personnel ; badge de partage masqué en solo ; mention *Lecture seule* ; pastille cliquable d'état de sécurisation à 4 états), et boutons découplés *Connexion* (avec bouton discret *Reconnecter Drive* si expiré) / *Synchronisation*.
- **Barre d'actions unique fixe sous l'en-tête :** distingue l'élément actif (déplié) de la sélection multiple sans jamais effacer la sélection multiple (`[ ← Sélection (N) ]`), et conserve le plier/déplier au clic sur l'en-tête ou le chevron. Personnalisation de la composition/ordre des menus synchronisée par utilisateur ; affichage des libellés (*Icône + Texte*, *Icône seule*, *Texte seul*) propre à chaque appareil ; débordement automatique dans `…` sur petit écran sans écraser la config synchronisée. Double accès Corbeille (barre d'outils Carnet + Modale 3).
- **Séparation des réglages en 4 modales par portée (badge explicite en en-tête) :**
  1. **Modale 1 — Préférences générales & Synchronisation** (*Synchronisé sur tous vos appareils*) : profil utilisateur (nom, e-mail, e-mail calendrier `.ics`, mention de confidentialité), future langue, 4 thèmes, personnalisation des menus, dossier racine externe, réglages de synchronisation, rotation des sauvegardes, sécurité/Code Maître/séquestre Admin, sauvegarde/restauration `.zip`, futurs réglages *Parler à Cami*, *Mode Expert* et *Mon offre/Licence*.
  2. **Modale 2 — Réglages de cet appareil & Diagnostic** (*Propre à cet appareil uniquement*) : densité (*Compact*, *Normal*, *Confort*), **panneau unique d'agrandissement dissocié** (Données `50–200 %`, Interface `75–150 %`, pas `5 %`, saisie `%`, reset `100 %`, pincement 2 doigts activable/désactivable), libellés de boutons, affichage de la pastille *Non sécurisé*, réglages locaux de vue Calendrier mensuel, dossier local/SAF de l'appareil, consentements capteurs, futur verrouillage solo, Mode Développeur, et mini-écran *État technique & Diagnostic* (jauge disque, nettoyage orphelins, intégrité, rapport anonymisé copiable, restauration copie pré-migration).
  3. **Modale 3 — Réglages du Carnet actif** (*Propre au Carnet : [Nom]*) — 5 sous-onglets : *Identité & Accueil* (nom, catégorie, icône, teinte `1–12`, régime temporel, vue par défaut, masquage indépendant *Terminé* / *Archivable*, récurrences, glisser-déposer, dépliage initial, future visibilité/droits), *Saisie & Calendriers* (valeurs par défaut, plafonds médias, horaires, pas, capacité), *Impression, Exports & Métier* (format papier, orientation, marges, contenu imprimable, tableur défaut, devise, intérêts, barème km, report auto des échus), *Statuts & Modules* (8 statuts, types de rôles d'acteurs actifs, *Sélection de modules*), *Actions du Carnet* (Corbeille, *Vérifier les doublons*, futures *Archives*, notice, export, suppression).
  4. **Modale 4 — Référentiels partagés** (*Partagé entre tous vos Carnets*) : *Annuaire des Personnes physiques*, *Annuaire des Personnes morales*, futur 3ᵉ onglet *Ressources partagées* (si actif sur >= 1 Carnet), et listes maîtresses partagées (catégories de Carnets, types de rôles d'acteurs, types de rôles vis-à-vis de l'utilisateur, catégories de ressources, lieux, listes `.ics`).
- **4 thèmes très lisibles :** *Sombre*, *Clair*, *Forêt* (sombre végétal émeraude), *Léger* (tempéré pierre douce/ardoise), avec boutons en léger relief tactile, zéro grossissement au survol (sauf logo ludique), zéro emoji corbeille (icône vectorielle dédiée), icônes vectorielles dédiées de récurrence et d'occurrence modifiée/détachée, contraste élevé partout, cibles tactiles >= 44×44 px, cadrage plein écran sans double ascenseur (ascenseurs visibles sur PC, masqués au doigt sur tactile), et raccourcis clavier (`Échap`, `Ctrl+S`, `Ctrl+Z`/`Ctrl+Y`, `Ctrl+0`, bouton Retour Android).

## 2.6. Annuaires partagés, Acteurs, Ressources partagées et passerelle calendrier universelle

- **2 Annuaires partagés obligatoires :** Personnes physiques (identité, coordonnées, blocs repliables, affiliations multiples vers 0..N personnes morales avec rôles multiples, rôles vis-à-vis de l'utilisateur) et Personnes morales (raison sociale, type, coordonnées, identifiants légaux/bancaires/horaires, vue miroir des personnes affiliées, rôles vis-à-vis de l'utilisateur). Migration auto des contacts v1 ayant un champ entreprise.
- **Acteurs & Types de rôles (optionnel, pré-coché sur `#1`) :** liste maîtresse de rôles modifiable en Modale 4 (5 rôles v1 par défaut), activation sélective par Carnet en Modale 3.
- **Ressources partagées (optionnel) :** biens matériels, véhicules, lieux, services/prestations et personnes/compétences avec catalogue de catégories modifiable, progression fluide d'un besoin générique quantifié vers des affectations nominatives (ex. `3 Électriciens` ➔ `1 Électricien + Jean + Marie`) sans dupliquer l'annuaire.
- **Passerelle `.ics` universelle obligatoire (100 % événements + rappels, sans liste de tâches externe ni Google Tasks) :** accessible depuis tous les Carnets, proposition groupée modifiable en cas de date/heure manquante (non enregistrée dans le Carnet sauf case cochée), case *Inclure aussi mon propre calendrier* cochée par défaut, description et notes de suivi séparées et décochées par défaut, destinataires issus des 2 annuaires / rôles / listes enregistrées / saisie libre, et 2 sorties fiables (*Télécharger* toujours disponible, *Partager* si supporté par l'appareil).

## 2.7. Médias, capteurs de l'appareil, recherche, dédoublonnage, archivage et corbeille

- **Médias multi-formats hors-ligne :** images (vignettes légères), audio/notes vocales (enregistrées au micro ou importées), courtes vidéos (miniature première image) et documents libres ; chargement différé à la demande uniquement.
- **Capteurs matériels :** caméra/scan codes-barres, micro, GPS, mouvement, NFC/Bluetooth/baromètre/podomètre natif selon l'appareil (navigateur vs applications installées Android/Apple/bureau), consentement explicite par capteur et par Carnet, zéro collecte silencieuse, zéro bouton affiché si indisponible, repli manuel garanti partout.
- **Dédoublonnage (9ᵉ brique obligatoire) :** automatique quand utile (restauration, alerte douce création/duplication, import tableur, migration v1) ou à la demande (intra/inter-Carnets, respectant l'isolation des Carnets chiffrés verrouillés). Classe en 3 catégories : (1) *Vrais doublons* (identiques à 100 %, pré-cochés pour fusion avec rattachement enfants/liens/médias), (2) *Faux doublons valides* (même titre à dates cohérentes différentes, conservés intact sans bruit), (3) *Doublons suspects* (arbitrés côte à côte : *Garder A*, *Garder B*, *Fusionner*, *Relier* en inter-Carnets, ou *Tout conserver* par défaut avec mémoire anti-répétition).
- **Archivage hybride (brique obligatoire paresseuse) :** Niveau 1 logique interne réversible (hors vues quotidiennes, recherchable via *Inclure les archives*) et Niveau 2 sortie physique externe par lot à toute date (lots suggérés ou sélection libre) dans un fichier archive vérifié avant allègement local (consultable en lecture seule, chargement asymétrique PC vs smartphone). Garde-fous : blocage si dette/solde non soldé, bien détenu ou enfants actifs ; report à nouveau comptable ; scellement non modifiable (avec avenant lié) pour Factures, HACCP, EPI, Notes de frais, Garanties et Sinistres.
- **Corbeille & espace disque :** conservation illimitée par défaut (délai auto optionnel `30/60/90` j par Carnet), double confirmation avant purge définitive, éléments `Archivable`/archivés jamais purgés, alerte discrète à l'ouverture si médias Corbeille/orphelins dépassent `50 Mo` ou `200` éléments (reportable 30 j), jauge disque et nettoyage manuel sécurisé en Modale 2.

## 2.8. Règles métier approfondies : finances, patrimoine, comptes entre amis, cuisine/courses, prêts et scan

- **Modèle Voilier (zéro double comptage) :** 1 poste comptable principal unique obligatoire (pour les balances exactes à 100 %) + lien optionnel vers le bien physique + étiquettes/domaines hérités automatiquement + régime *Privé* vs *Location* avec rendement locatif net ($\text{Recettes} - \text{Charges directes}$) et taux de couverture ($\frac{\text{Recettes}}{\text{Charges}} \times 100$).
- **Livre des comptes, Patrimoine & Simulateur « Et si ? » :** double vision *Trésorerie* et *Résultat/Patrimoine net*, 4 poches (*Liquidités, Placements, Biens/Immobilier, Dettes/Emprunts*), quote-part `%` (100 % par défaut), suivi unitaire `Quantité × Valeur` hors-ligne, et simulation pluriannuelle `1–10 ans` (inflation 0 % par défaut) totalement isolée des écritures réelles.
- **Comptes entre amis :** parts pondérées, intérêts journaliers exacts au centime ($C \times t \times \frac{j}{365}$, base paramétrable 365/360), mensualités ou remboursement *in fine*, supplément forfaitaire, multi-prêteurs, remboursement anticipé sans pénalité, rappel doux, et apports en nature (crédit direct, barème unitaire km/nuitée/jour, abattement de part, fiches modèles dans l'annuaire).
- **Cuisine ⇄ Courses :** envoi bidirectionnel ingrédients manquants ➔ courses, puis clôture caddie ➔ réapprovisionnement cuisine (rayons configurables). Connecteurs web gratuits optionnels (recettes, plantes) modifiables et non figés, avec repli hors-ligne et cache local.
- **Prêts/Emprunts & Scan :** lien direct vers l'annuaire avec échéance de restitution visible dans les calendriers ; lecture locale de codes-barres ISBN/EAN par caméra.

## 2.9. Synchronisation multi-appareils, sauvegardes ouvertes, impression et exports

- **Synchronisation différentielle multi-appareils :** fonctionne sans serveur via un dossier local, Google Drive, OneDrive, iCloud Drive ou stockage mobile virtuel Android (un fichier incrémental par appareil + instantanés consolidés), **ou** via un serveur personnel optionnel. Fusion champ par champ sans faux conflit ; en cas de modification hors-ligne simultanée d'une note longue (>= 120 car. ou multi-lignes), concaténation visible et déterministe des deux versions avec avertissement (différée si le Carnet est chiffré et verrouillé). Sessions Google Drive robustes (mémorisation protégée, renouvellement proactif avant expiration, contrôle au réveil, bascule hors-ligne douce sans perte avec bouton *Reconnecter Drive*).
- **Sauvegardes `.zip` ouvertes double couche :** fichier `LISEZ-MOI.txt`, couche technique fidèle pour réimport exact, couche lisible par un humain (tableurs en français avec vraies valeurs résolues, 1 fichier par table interne sur un Carnet multitable, fichier de dictionnaire généré dynamiquement, carnets chiffrés exclus des CSV par défaut sauf option explicite de mise en clair) et dossier médias. Restauration en *Fusion intelligente* par défaut (option décochée pour ressusciter les éléments supprimés depuis la sauvegarde) ou *Remplacement complet* après copie de sécurité et double confirmation.
- **Impression A4 & autres exports :** **dialogue unique d'impression** (options + aperçu + bouton *Imprimer* dans une seule modale) ; exports HTML autonomes hors-ligne (notices, fiches, devis/factures, émargements — zéro PDF lourd généré côté client), `.xlsx` typé multi-onglets (1 onglet par table sur multitable), `.csv`, `.ics`, partage de modèle vide multitable, et **exportation textuelle paramétrable** (`.txt` téléchargeable + *Copier*, paragraphes ordonnés, numérotation simple ou hiérarchique, puces au choix, *Titres + Dates* cochés par défaut et tout le reste décoché).

## 2.10. Multi-utilisateurs, confidentialité, verrouillage et récupération en cas d'oubli

- **Multi-utilisateurs (silencieux en solo, sans écran de connexion imposé) :** 1ᵉʳ utilisateur = Administrateur des données ; multi-administrateurs de rang égal avec protection interdisant de rétrograder ou supprimer le dernier admin actif ; mode applicatif attribué par utilisateur (*Simple* par défaut vs *Expert*) ; **Carnets privés par défaut** (invisibles même aux admins tant que non partagés) ; partage en *Partagé* (droits individuels) ou *Public* (*Lecture seule* par défaut) ; 3 droits distincts de création/partage ; application stricte du mode *Lecture seule* (retrait complet des boutons d'écriture + rejet logique).
- **Code Maître unique & Verrouillage au démarrage :** défini au **1ᵉʳ besoin de sécurité** (verrouillage app, 1ᵉʳ Carnet chiffré, export chiffré ou synchro chiffrée clé IA), avec **phrase personnelle aide-mémoire (indice)** obligatoire et **Clé de Secours `24` caractères / fichier imprimable**. Deux niveaux au choix : verrou d'accès à l'application (`V1(a)`) + option *Coffre global chiffré* transparent en mémoire (`V1(b)`). Portée par appareil en solo, par profil en multi-utilisateurs. Pastille d'état en en-tête à 4 états (*Non sécurisé* [masquable], *Verrouillé · Non chiffré*, *Carnet chiffré*, *Tous chiffrés*). Biométrie native optionnelle sur applications mobiles installées.
- **Récupération complète par Administrateur :** 3ᵉ enveloppe de séquestre cochée par défaut (zéro accès visuel aux Carnets privés, journal horodaté persistant), utilisable **sur place** ou **à distance** (code temporaire `24 h` révocable via synchro, ou micro-fichier/QR hors-ligne), avec ultime recours de réinitialisation destructive du seul coffre perdu si le séquestre avait été décoché.

## 2.11. Pilotage IA optionnel « Parler à Cami »

- Option strictement facultative, absente de l'écran et de la mémoire tant que non activée/acquise.
- Coexistence transparente dialogue ⇄ utilisation manuelle (mise à jour immédiate de l'écran et conscience du contexte ouvert).
- Panneau rétractable avec saisie écrite, dictée vocale native gratuite vers texte, photo ponctuelle jointe volontairement (compressée, jamais automatique), bouton **Stop**, mini-carte cliquable des fiches créées/modifiées avec **Annuler ces N actions** en 1 clic, interrupteur **Mode Lecture seule IA**, et estimateur local de consommation / seuil d'alerte mensuel.
- Auto-découverte de tous les Carnets, tables, champs et briques (avec respect intégral des droits, du mode Lecture seule et des étages).
- **Sûreté 3 niveaux :** (0) Lecture/Navigation directe ; (1) Mutations réversibles groupées en 1 transaction *Annuler* (direct ou mode *Prévisualiser*) ; (2) Actions destructives ou sensibles soumises obligatoirement à une vraie confirmation humaine. Isolation contre les instructions cachées dans les fiches.
- **Vie privée & Modèle BYOK :** Carnets chiffrés exclus par défaut des envois Cloud ; historique conversationnel éphémère ou local non synchronisé (purgé au verrouillage) ; l'utilisateur branche son propre fournisseur Cloud ou moteur local PC (compatibilité navigateur indiquée clairement) ; clé API personnelle synchronisée chiffrée par défaut via le Code Maître unique (option de repli strictement local ou surcharge par appareil). Ouverture prévue aux futures IA natives intégrées aux systèmes d'exploitation.

## 2.12. Distribution par étages, essai gratuit, services et souveraineté des données

- **Modèle hybride :** achat unique (licence perpétuelle sur la branche majeure) ou abonnement doux pour les étages logiciels ; services récurrents en abonnement ; services ponctuels au forfait.
- **4 étages cumulatifs :**
  1. **Gratuit (0 € à vie, sans compte imposé) :** socle complet, Carnet `#1`, 4–5 Carnets phares (`#2`, `#3`, `#14`, `#18`…), présélection de briques principales (dont *États personnalisés* et *Archivage*), synchro sur ses propres supports ; publicité hybride courte et non intrusive active (à partir du `Jalon E.8`, `<= 56 px`, zéro donnée Cami transmise, `3` sanctuaires absolus : modales, impression/exports, écrans système/sécurité).
  2. **Plus (Famille & Quotidien — suppression totale de la publicité « Zéro Trace ») :** tous les **29 Carnets Particuliers** (dont `#57` utilisable en Mode Simple), Carnets illimités, briques Grand Public, vues avancées & Vue Tableau, multi-médias complets, coffre chiffré, thèmes personnalisés, Création libre Mode Simple, applications installées.
  3. **Complet (Particuliers & Pro / TPE — suppression totale de la publicité « Zéro Trace ») :** tout *Plus* + les **29 Carnets Entreprises** (`58` modèles dont `#58`), toutes briques métiers, maillage complet, exports pro, usage commercial.
  4. **Expert (Studio & Créateurs — suppression totale de la publicité « Zéro Trace ») :** tout *Complet* + **Mode Expert** (conception multitables, schémas, modules utilisateur, formules, règles, gabarits HTML, partage de modèles).
- **Options logicielles orthogonales (accessibles même depuis l'étage *Gratuit*) :**
  - petite option payante dédiée **« Sans publicité »** (`feature:no_ads`, suppression *Zéro Trace* pour rester en étage *Gratuit*, y compris si l'utilisateur achète uniquement *« Parler à Cami »* ou un service) ;
  - **« Parler à Cami » (BYOK, achat unique) :** l'utilisateur garde ses clés et coûts fournisseur.
- **Services optionnels orthogonaux :** gratuits (auto-hébergement, guides HTML illustrés, correctifs), ponctuels (installation, reprise v1/Excel, conception sur mesure, formation), récurrents (hébergement managé chiffré, support prioritaire, et porte ouverte vers un service IA managé clé en main).
- **Essai 30 jours sans carte bancaire, Affichage « Catalogue uniquement », Restauration `Solution 2` & Garantie « Zéro prise d'otage » :** publicité hybride calme active pendant l'essai `30` jours et réactivée automatiquement en cas de retour gratuit ; aucun cadenas dans les barres du quotidien (présentation uniquement dans le sélecteur de Carnets, la sélection de modules et *Mon offre, Licence & Services*) ; récupération des achats après réinstallation sans identifiant OS (*Restaurer mes achats* App Store / Google Play, e-mail d'achat en vente directe, `.cami-license` / QR, rappel de sauvegarde post-achat) + reprise 1 clic des profils d'appareil (*Reprendre ce profil* vs *Copier pour nouvel appareil*) ; lecture, recherche, impression et exports ouverts garantis à vie après expiration ou descente d'étage.

## 2.13. Exigences transversales : hors-ligne, multi-systèmes, performance petits appareils, accessibilité et fiabilité

- **100 % hors-ligne & Multi-OS sans perte à la réinstallation :** même cœur compilé pour navigateur installable (PWA + archive statique exploitable sur réseau local), **Android** (`.apk` autonome hors-ligne / `.aab` Play Store), **Apple iOS/iPadOS** (`.ipa` visible dans l'app *Fichiers* / iCloud Drive / Finder), **Windows** (`.exe`/`.msi`, pack complet hors-ligne, version portable clé USB sans admin), **macOS** (`.dmg` universel Intel + Apple Silicon) et **Linux** (`.AppImage` sans FUSE/portable, `.deb`/`.rpm`, `.flatpak` hors-ligne). Reprise croisée universelle entre OS via dossier externe, archive `.zip` et fichier de licence hors-ligne.
- **Légèreté et performance sur petits appareils :**
  - affichage uniquement de la tranche visible (30–80 lignes), vignettes légères, médias chargés à la lecture ;
  - dépendances lourdes (exports tableurs, calculs de récurrences complexes) chargées uniquement à la demande, jamais au démarrage ;
  - affichage instantané de l'écran et du thème pendant l'initialisation en arrière-plan du stockage local ;
  - résultats calculés/agrégés des Carnets multitables mis en cache incrémental (jamais recalculés en cascade au défilement) ;
  - cache hors-ligne maintenu compact (quelques mégaoctets).
- **Fiabilité :** gestion propre du multi-onglets simultané (un seul onglet écrit à la fois avec bascule en 1 clic), refus propre en 3 écrans pédagogiques si le navigateur bloque le stockage local (aucun mode temporaire volatil risquant de perdre des saisies), auto-vérification d'intégrité au démarrage, copie de sécurité avant mise à jour de base, gestion propre de la saturation disque, protection anti-crash avec écran de secours minimal (export sauvegarde + diagnostic anonymisé + rechargement), compatibilité totale avec les anciennes sauvegardes v1 et tolérance inter-versions (les champs inconnus d'une version plus récente ne sont jamais effacés).

## 2.14. Parcours utilisateurs de référence et critères globaux d'acceptation

1. **Parcours « Premier pas » :** premier lancement sans mot de passe ➔ création du Carnet `#1` ➔ création d'un élément avec échéance, rappel à `-2 mois` et sous-élément ➔ fermeture/réouverture ➔ tout est conservé à l'identique.
2. **Parcours « Évolution sans trace » :** activation d'*États personnalisés* sur un Carnet ➔ création de libellés ➔ filtrage ➔ désactivation avec double confirmation ➔ aucune trace visuelle ni de données ne subsiste, tandis que les autres briques et les 8 statuts restent intacts.
3. **Parcours « Mobilité & Hors-ligne » :** coupure totale d'Internet ➔ création et édition de fiches, photo et note vocale ➔ recherche instantanée ➔ reconnexion ➔ synchronisation propre vers un second appareil sans doublon ni perte de texte long.
4. **Parcours « Carnet multitable » :** ouverture de `#58 Catalogue & Coûts` en Mode Simple ➔ ajout d'une matière première et d'une ligne de nomenclature ➔ mise à jour automatique du coût de revient et de la marge ➔ export tableur multi-onglets et suppression d'une variante avec choix explicite.
5. **Parcours « Sécurité & Souveraineté » :** activation d'un Code Maître unique avec indice et Clé de Secours ➔ chiffrement d'un Carnet sensible ➔ exclusion des recherches sur disque, des CSV en clair et des envois IA Cloud ➔ récupération par Clé de Secours ou séquestre Administrateur ➔ export ouvert complet à tout moment.
6. **Parcours « Reprise v1 & Réinstallation » :** import d'une sauvegarde historique v1 avec détection des briques utilisées et réparation sans bruit des anciens doublons techniques ➔ réinstallation sur appareil vierge hors réseau ➔ restauration à 100 % des Carnets, médias et licence.

---

# Partie 3 — Spécifications de reconstruction (pour une IA)

Cette partie fournit un cahier des charges d'ingénierie auto-suffisant, normatif et déterministe pour reconstruire intégralement **Cami le Carmalin (`v2.0.0.0+`)** à l'identique.

## 3.1. Identité, pile technologique imposée, interdictions strictes et plafonds modulaires

- **Identité :** `APP_NAME = "Cami le Carmalin"`, `APP_VERSION = "2.0.0.0"` (source unique dans `src/appEntry.ts`, synchronisée par `scripts/syncVersion.ts` vers `package.json`, `metadata.json`, `index.html`, `public/manifest.webmanifest` et `public/docs/mode-d-emploi.html`). Ne jamais modifier `"name"` dans `metadata.json`.
- **Pile technique imposée :**
  - **TypeScript strict** (`tsconfig.json` `"strict": true` excluant `src/**/*.worker.ts`, + `tsconfig.worker.json` `"lib": ["ES2022", "WebWorker"]` — `npm run lint` vérifie les deux) ;
  - **DOM natif pur (`0` framework UI — ni React, ni Preact, ni Vue, ni Svelte)** ;
  - **CSS natif pur + Design Tokens (`src/theme/*.css`, zéro Tailwind)** ;
  - **Vite** (`base: './'`, `worker: { format: 'es' }`, `minify: 'esbuild'`, `cssMinify: true`, `cssCodeSplit: true`) ;
  - **Stockage local :** `@sqlite.org/sqlite-wasm` (VFS `opfs-sahpool` sans `COOP/COEP` ni `SharedArrayBuffer`) + `IndexedDB` uniquement pour `STORE_FSA_HANDLES` (`writable_file_v1:*`) et `CryptoKey` locale non-extractable Google Drive ;
  - **Dépendances lourdes strictement dynamiques (`import()`) :** `xlsx`, `papaparse`, `rrule` — jamais importées dans le bundle initial ;
  - **Tests :** `node:test` + `tsx --test --test-timeout=15000` + `node:sqlite` (`DatabaseSync(':memory:')`, Node `22+`).
- **Interdictions absolues :**
  - `React`/`Preact`/frameworks UI, `Tailwind`, `jsPDF`, `firebase`, CDN externes, `COOP/COEP`, `SharedArrayBuffer` ;
  - `eval()`, `new Function()`, injection HTML brute non échappée (`innerHTML` interdit sauf `= ''` et sprite SVG compile-time dans `src/theme/icons.ts`), `outerHTML`, `insertAdjacentHTML`, `document.write`, URLs `javascript:` ;
  - `window.alert()`, `window.confirm()`, `window.open()` ;
  - Emoji corbeille `🗑️` dans le DOM ou les chaînes UI (utiliser exclusivement SVG `.trash-icon-svg`) ;
  - `transform: scale()` au survol/toucher (seule exception : `#brand-logo:hover`, désactivé sous `prefers-reduced-motion: reduce`) ;
  - Couleurs hex/rgb/hsl/oklch codées en dur hors `src/theme/` ;
  - Données métier ou tokens OAuth/API dans `localStorage` (seul micro-cache visuel jetable `<= 3` clés autorisé : `cami_v2_theme`, `cami_v2_accent`, `cami_v2_density` + lecture seule historique dans `carnet1LegacyMigrator.ts`) ;
  - Boutons/menus grisés factices (« bientôt disponible »), classe `.cami-*` orpheline, mot interdit « tâche / sous-tâche » hors clés `template.*`/`archetype.*` dédiées ou « Santé » dans le menu système ;
  - `self.skipWaiting()` inconditionnel dans `install` de `public/sw.js` ;
  - Raccourcis de code (`// le reste ici`).
- **Plafonds modulaires (`architectureGuard.test.ts`) :** `index.html < 150` l. ; tout module `src/**/*.ts` cible `150–400` l., plafond dur **`<= 600` l.** ; `src/appEntry.ts` court (coquille orchestratrice) ; tout test `src/__tests__/*.test.ts < 1 500` l. ; contraintes GitHub (`< 500` fichiers/push, `< 10 Mo`/fichier, chemins relatifs `./`).

## 3.2. Architecture DAG étanche à 6 compartiments, 2 Workers et 9 prises Jour 1

```
src/contracts/ (0 octet runtime — export type / export interface uniquement)
  ➔ src/data-engine/ (DataWorker permanent) & src/compute/ (ComputeWorker paresseux)
  ➔ src/kernel/ (< 15 % du bundle boot, aveugle aux Briques/Templates) & src/theme/ + src/ui-kit/ + src/i18n/
  ➔ src/renderer/ (UniversalRenderer + FieldRegistry)
  ➔ src/views/ (import(), zéro import croisé) & src/briques/ (import(), zéro import croisé) & src/templates/ (58+ JSON purs)
  ➔ src/appEntry.ts
```

- **Règles d'orientation strictes :**
  - Zéro cycle statique ou dynamique.
  - Zéro import horizontal entre deux `src/briques/<idA>` et `<idB>`, ou entre deux `src/views/<vA>` et `<vB>`.
  - Zéro import depuis `src/kernel/` ou `src/renderer/` vers `src/briques/` ou `src/templates/`.
  - Seule exception unidirectionnelle autorisée : `src/data-engine/` peut importer les primitives pures sans DOM (`uuidv7.ts`, `hlc.ts`, `rankKey.ts`, `zipEngine.ts`) depuis `src/compute/` ; `src/compute/` reste strictement aveugle à `src/data-engine/`.
  - `DataWorker` reçoit les libellés traduits `DataDictionary` par RPC depuis `src/kernel/` (zéro import `src/i18n/` dans `src/data-engine/`).
  - **Plafond strict de `2` Web Workers mutualisés** (`DataWorker` permanent + `ComputeWorker` paresseux dormant à `0 Mo` RAM au repos, arrêt idle). Aucun Worker ni iframe par brique.
- **Les 9 prises extensibles posées dès le Jour 1 (`Étape 3`) :**
  1. `FieldDefinition` + `CarnetTableDefinition` + `RelationFieldConfig` + `LookupFieldConfig` + `RollupFieldConfig` ;
  2. `SavedViewConfig` (`tableId?`) + `FieldRegistry` unique + `DataDictionaryEntry` scopé `(carnet_id, table_id?, field_id)` ;
  3. `UserBlueprint` (`tables?`) & `UserModuleDefinition` (`facets.u_<uuid>`) ;
  4. `FormulaAstNode` (sandbox AST pur sans `eval()` dans `ComputeWorker`, max profondeur `32`) ;
  5. `SensorAdapterContract` (`WebSensorBridge`, `NativeCapacitorSensorBridge`, `NativeDesktopBridge`) & `media_blobs` multi-médias ;
  6. `MetaCarnetConfig` (`spaces.kind = 'meta_carnet'`, projection 0 copie) + `ResourceAssignment` + `AppLockConfig` + `ProgressBusContract` ;
  7. `EntitlementContract` & `EntitlementGate` neutre (`required_capability?`, jeton `Ed25519` dans `spaces`, simulateur Dev) ;
  8. `UserContextContract` (`spaces.kind = 'user_profile'`, `role`, `allowedAppMode`, `defaultPublicCarnetAccess`, 3 droits création/partage, `active_user_id`, `created_by`/`updated_by`, `actor_user_id`, `ownership/acl`) ;
  9. `AiPilotContract` (`UiActionBusContract`, `AppContextSnapshot`, `CommandBatch`, `QueryBusContract`, `AiProviderAdapter`, `AiSafetyTier`, `AiUserConfig`, `EncryptedApiKeyEnvelope` — **`0` octet d'IA au boot**).

## 3.3. Magasin Canonique Local-First (`SQLite-Wasm + OPFS`) : DDL SQL exact et migrations

Driver injectable `SqlStorageDriver` (`src/data-engine/sqlDriver.ts`) implémenté par `OpfsSahpoolDriver` (navigateur) et `NodeSqliteTestDriver` (`node:sqlite` en tests). Exécuter sans `PRAGMA journal_mode = WAL` et avec `PRAGMA foreign_keys = OFF` (cohérence gérée applicativement pour tolérer les deltas hors ordre).

```sql
-- 1. records (entités métier, WBS, tables internes multitables, entités transversales owner_carnet_id IS NULL)
CREATE TABLE IF NOT EXISTS records (
  id                    TEXT PRIMARY KEY,              -- UUIDv7 (jamais réutilisé)
  owner_carnet_id       TEXT,                          -- NULL = transversal (person_physical, person_legal, shared_resource)
  parent_id             TEXT,                          -- WBS illimité
  kind                  TEXT NOT NULL DEFAULT 'element', -- 'element' | 'tbl_<table_id>' | 'person_physical' | 'person_legal' | 'shared_resource'
  rank_key              TEXT NOT NULL DEFAULT 'a0',    -- base-62 ASCII (rééquilibrage > 64 car.)
  title                 TEXT NOT NULL DEFAULT '',      -- '' si vault_scope IS NOT NULL
  time_mode             TEXT NOT NULL DEFAULT 'none' CHECK (time_mode IN ('none','date_only','floating','zoned')),
  start_local           TEXT,
  end_local             TEXT,
  start_tz              TEXT,
  end_tz                TEXT,
  start_utc_ms          INTEGER,
  end_utc_ms            INTEGER,
  due_local             TEXT,
  due_utc_ms            INTEGER,
  reminders_json        TEXT NOT NULL DEFAULT '[]',    -- ReminderRule[] ('[]' si vault_scope)
  status_code           TEXT NOT NULL DEFAULT 'active' CHECK (status_code IN ('active','nouveau','en_attente','bloque','reporte','termine','archivable','supprime')),
  priority_code         TEXT NOT NULL DEFAULT 'normale' CHECK (priority_code IN ('normale','important','urgent','critique','super')),
  facets_json           TEXT NOT NULL DEFAULT '{}',    -- facets.<brique_id>, facets.custom, facets.u_<uuid>
  field_hlc_json        TEXT NOT NULL DEFAULT '{}',
  vault_scope           TEXT,
  encrypted_payload     TEXT,                          -- { alg, iv, ct, key_id } AES-GCM-256
  schema_version        INTEGER NOT NULL DEFAULT 1,
  created_by            TEXT,
  updated_by            TEXT,
  created_at_ms         INTEGER NOT NULL,
  updated_at_ms         INTEGER NOT NULL,              -- mis à jour uniquement sur mutation métier réelle
  hlc_updated           TEXT NOT NULL,
  archived_at_ms        INTEGER,
  archive_pack_id       TEXT,
  sealed_hash           TEXT,                          -- SHA-256 probant non modifiable
  recurrence_origin_key TEXT,                          -- '<series_id>|<origin_date>|<occ_idx>'
  trashed_at_ms         INTEGER,
  deleted_at            TEXT                           -- tombstone HLC
);
CREATE INDEX IF NOT EXISTS idx_records_carnet_kind    ON records(owner_carnet_id, kind, deleted_at);
CREATE INDEX IF NOT EXISTS idx_records_carnet_start   ON records(owner_carnet_id, deleted_at, start_utc_ms);
CREATE INDEX IF NOT EXISTS idx_records_carnet_due     ON records(owner_carnet_id, deleted_at, due_utc_ms);
CREATE INDEX IF NOT EXISTS idx_records_carnet_parent  ON records(owner_carnet_id, parent_id, rank_key);
CREATE INDEX IF NOT EXISTS idx_records_carnet_status  ON records(owner_carnet_id, status_code, trashed_at_ms);
CREATE INDEX IF NOT EXISTS idx_records_carnet_archive ON records(owner_carnet_id, archived_at_ms) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_records_recurrence_origin ON records(owner_carnet_id, recurrence_origin_key) WHERE recurrence_origin_key IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_records_global_start   ON records(start_utc_ms) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_records_hlc            ON records(hlc_updated);

-- 2. links (orientation invariante : source_id = fiche propriétaire, target_id = cible / transversale)
CREATE TABLE IF NOT EXISTS links (
  id              TEXT PRIMARY KEY,
  scope_carnet_id TEXT,                                -- NULL si transversal pur ; mis à jour en 1 Undo lors transfert WBS
  source_id       TEXT NOT NULL,
  target_id       TEXT NOT NULL,
  relation_type   TEXT NOT NULL,                       -- 'rel_<field_id>' | 'affiliation' | 'actor_role' | 'cross_ref' | 'loan_borrower' | 'rectification'
  meta_json       TEXT NOT NULL DEFAULT '{}',          -- attributs lien N-N, roles[], target_label_snapshot? (jamais si vault_scope)
  schema_version  INTEGER NOT NULL DEFAULT 1,
  hlc_updated     TEXT NOT NULL,
  deleted_at      TEXT
);
CREATE INDEX IF NOT EXISTS idx_links_source       ON links(source_id, relation_type) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_links_target       ON links(target_id, relation_type) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_links_scope_carnet ON links(scope_carnet_id, relation_type) WHERE deleted_at IS NULL;

-- 3. spaces (100 % synchronisable)
CREATE TABLE IF NOT EXISTS spaces (
  id              TEXT PRIMARY KEY,                    -- UUIDv7 ou singleton 'app_global_preferences'
  kind            TEXT NOT NULL CHECK (kind IN ('carnet','meta_carnet','user_profile','user_blueprint','user_module','shared_catalog','app_global_preferences')),
  name            TEXT NOT NULL,
  template_id     TEXT,
  payload_json    TEXT NOT NULL DEFAULT '{}',
  field_hlc_json  TEXT NOT NULL DEFAULT '{}',
  schema_version  INTEGER NOT NULL DEFAULT 1,
  hlc_updated     TEXT NOT NULL,
  deleted_at      TEXT
);
CREATE INDEX IF NOT EXISTS idx_spaces_kind ON spaces(kind) WHERE deleted_at IS NULL;

-- 4. Index locaux reconstructibles & état local Portée 2 (jamais synchronisés)
CREATE TABLE IF NOT EXISTS local_device_kv (
  key           TEXT PRIMARY KEY, -- device_id, active_user_id, density, zoom_prefs, button_label_mode, show_unsecured_badge, gdrive_session_enc, app_lock_device_config, ai_local_history, ai_local_override, dev_mode, sync_cursors, sensor_consents, trash_snooze, dev_tier_sim, diag_errors, draft:*
  value_json    TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS derived_fts USING fts5(
  record_id UNINDEXED,
  owner_carnet_id UNINDEXED,
  kind UNINDEXED,
  title,
  body_text,
  tokenize = 'unicode61 remove_diacritics 2'
); -- Exclusivement vault_scope IS NULL AND deleted_at IS NULL

CREATE TABLE IF NOT EXISTS derived_field_values (
  owner_carnet_id TEXT NOT NULL,
  field_key       TEXT NOT NULL,
  record_id       TEXT NOT NULL,
  val_num         REAL,
  val_int         INTEGER,                             -- money_cents exacts
  val_text        TEXT,
  val_date        TEXT,
  PRIMARY KEY (owner_carnet_id, field_key, record_id)
);
CREATE INDEX IF NOT EXISTS idx_dfv_num  ON derived_field_values(owner_carnet_id, field_key, val_num);
CREATE INDEX IF NOT EXISTS idx_dfv_int  ON derived_field_values(owner_carnet_id, field_key, val_int);
CREATE INDEX IF NOT EXISTS idx_dfv_date ON derived_field_values(owner_carnet_id, field_key, val_date);

-- 5. Journal canonique DeltaSync & métadonnées binaires hors SQLite
CREATE TABLE IF NOT EXISTS sync_journal (
  op_id          TEXT PRIMARY KEY,
  hlc            TEXT NOT NULL,
  device_id      TEXT NOT NULL,
  actor_user_id  TEXT,
  entity_table   TEXT NOT NULL CHECK (entity_table IN ('records','links','spaces','media_blobs')),
  entity_id      TEXT NOT NULL,
  op_kind        TEXT NOT NULL CHECK (op_kind IN ('upsert_fields','delete_tombstone','purge_brique_facet')),
  patch_json     TEXT NOT NULL,
  schema_version INTEGER NOT NULL DEFAULT 1,
  pushed_mask    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sync_journal_hlc    ON sync_journal(hlc);
CREATE INDEX IF NOT EXISTS idx_sync_journal_pushed ON sync_journal(pushed_mask, hlc);

CREATE TABLE IF NOT EXISTS media_blobs (
  id                TEXT PRIMARY KEY,
  sha256            TEXT NOT NULL,
  media_kind        TEXT NOT NULL CHECK (media_kind IN ('image','audio','video','document')),
  mime_type         TEXT NOT NULL,
  byte_size         INTEGER NOT NULL,
  duration_ms       INTEGER,
  width             INTEGER,
  height            INTEGER,
  thumbnail_blob_id TEXT,
  vault_scope       TEXT,
  iv_b64            TEXT,
  storage_state     TEXT NOT NULL DEFAULT 'local_only' CHECK (storage_state IN ('local_only','synced','remote_stub','archived_cold','orphan_pending_gc')),
  archive_ref       TEXT,
  schema_version    INTEGER NOT NULL DEFAULT 1,
  hlc_updated       TEXT NOT NULL,
  deleted_at        TEXT
);
CREATE INDEX IF NOT EXISTS idx_media_sha   ON media_blobs(sha256);
CREATE INDEX IF NOT EXISTS idx_media_state ON media_blobs(storage_state, deleted_at);
```

- **Tables locales additionnelles prévues aux Étapes 4–5 :** `derived_calendar_occurrences`, `derived_finance_rollup` (jetables, non synchronisées).
- **Garde-fous OPFS obligatoires :**
  1. Coordination multi-onglets via `navigator.locks` (`cami_v2_opfs_leader`) + `BroadcastChannel('cami_v2_opfs_bus')` (`HANDOFF_REQUEST` / `HANDOFF_READY` < 150 ms) ;
  2. **Zéro mode dégradé RAM** : 3 écrans pédagogiques de refus propre (`!isSecureContext`, absence `getDirectory`, ou `SecurityError`/`NotAllowedError`/`QuotaExceededError` distinguant navigation privée vs historique/données de sites par navigateur Firefox/Chrome-Edge-Brave/Safari + bouton *Réessayer*) ;
  3. `navigator.storage.persist()` + `PRAGMA quick_check` à chaque ouverture (blocage écriture + `DeltaSync` si différent de `'ok'`) + copie pré-migration `cami_pre_migration_v<N>.sqlite` + gestion transactionnelle de `QuotaExceededError` à chaud (`ROLLBACK` + alerte critique niveau 4).
- **Brouillons `FormDrafts` :** `local_device_kv` (`draft:<formType>:<carnetId|global>:<recordId|new>`, debounce `400 ms`, expiration `14 j`), strictement **RAM uniquement** si `vault_scope IS NOT NULL`.

## 3.4. Contrats TypeScript purs (`src/contracts/`, `0` octet runtime) et utilitaires cœur

Découpage en **8 sous-modules + `index.ts`** (`export type` / `export interface` exclusifs, zéro `enum` runtime) :
- `core.ts` : `UUIDv7`, `HlcTimestamp`, `SchemaVersion`, `IsoLocalDateTime`, `TimeMode`, `SystemStatusCode` (8 valeurs), `RecurrenceEndRule`, `RecurrenceIdempotencyKey`, `ReminderRule` (`unit: 'minute' | 'hour' | 'day' | 'week' | 'month'`, `anchor: 'start' | 'due'`), `PriorityCode` (`normale`..`super`), `ThemeId` (`dark|light|forest|leger`), `DensityId`, `SupportedLocale` (`fr|en|nl|de|es|it`), `ButtonLabelMode`, `CalendarHeightMode`, `CarnetToneId` (`1..12`), `MediaKind`, `SettingsScopeId`, `UserRole`, `AppMode`, `CarnetVisibility`, `CarnetAccessLevel`, `HeaderSecurityState`, `ProgressPresentationMode`.
- `store.ts` : `CanonicalRecord`, `CanonicalLink`, `CanonicalSpace`, `SpaceKind`, `MetaCarnetConfig`, `ResourceAssignment`, `SyncJournalEntry`, `MediaBlobMeta`, `DerivedFieldValue`, `DeviceZoomPrefs`, `LocalDeviceSettings`, `DismissedDuplicatePair`, `DuplicateClassification`, `PhysicalPersonFacet`, `LegalEntityFacet`, `SharedResourceFacet`, `AffiliationMeta`, `UserRelationItem`, `VaultKeyRing`, `VaultEnvelope`, `AppLockConfig`, `AdminRecoveryEnvelope`, `PendingResetEnvelope`, `TextExportConfig`, `TrashPolicyConfig`, `ArchiveBatchMeta`, `ArchivePolicyConfig`.
- `extensibility.ts` : `CarnetTableDefinition`, `RelationFieldConfig` (`strongDependency?`), `LookupFieldConfig`, `RollupFieldConfig`, `FieldDefinition`, `DataDictionaryEntry` (`tableId?`), `SavedViewConfig` (`tableId?`), `UserBlueprint` (`tables?`), `UserModuleDefinition`, `FormulaAstNode`, `SensorAdapterContract`, `UserProfile`, `UserMenuPreferences`, `CarnetAccessRule`, `UserContextContract`.
- `entitlements.ts` : `LicenseTier`, `CapabilityId` (incluant `feature:ai_assistant`, `service:managed_sync`, `service:ai_assistant`), `QuotaId`, `LicensePayload`, `EntitlementSnapshot`, `EntitlementGateContract`.
- `plugins.ts` : `BriquePlugin` (`alwaysActive?`, `required_capability?`, `mount`, `unmount`, `detecterUsageDansDonnees`, `preparerDestinationAvantTransfert`, `purgeZeroTrace`), `ViewPlugin`, `CarnetBlueprint`, `CarnetInstanceConfig`, `FieldRegistryContract`.
- `commands.ts` : `CommandBusContract`, `AppCommand`, `UndoableTransaction`, `UndoHistorySnapshot`, `UiNotification`, `PermanentBannerState`, `ProgressEvent`, `ProgressBusContract`.
- `aiPilot.ts` *(9ᵉ prise, `Tranche 3.3`)* : `UiAction`, `UiActionBusContract`, `AppContextSnapshot`, `CommandBatch`, `QueryBusContract`, `AiSafetyTier` (`0|1|2`), `AiToolDescriptor`, `AiProviderAdapter`, `AiUserConfig`, `EncryptedApiKeyEnvelope`.
- `workers.ts` : enveloppes RPC `DataWorkerRequest`/`Response` (pagination `30–80` l., `get_record`, `get_space`, `list_spaces`, `query_links`, `delete_carnet_zero_trace`…), `ComputeWorkerRequest`/`Response`, `DeltaSyncStatus`, `OpfsGuardState`, `AnonymizedDiagnosticReport`, `I18nContract`.
- `index.ts` : `export type *` uniquement.

**Utilitaires purs (`src/compute/`) :**
- `uuidv7.ts` : RFC 9562 (horodatage + compteur monotone 12 bits + 62 bits `crypto.getRandomValues()`), jamais réutilisé.
- `hlc.ts` : `<epoch_ms_13digits>-<counter_4hex>-<device_id_short>`, garde-fou `MAX_DRIFT_MS = 300_000` (`5 min`, journalise `HLC_DRIFT_DETECTED`).
- `rankKey.ts` : base-62 ASCII (`0-9A-Za-z`), tri `BINARY`, rééquilibrage local limité aux frères si longueur `> 64`.
- `zipEngine.ts` : moteur ZIP pur `DeflateRaw` + CRC32 + SHA-256 + protection Zip Slip (`..`, chemins absolus, octets nuls) et anti-bombe ZIP.
- **Montants financiers :** toujours stockés en entiers `INTEGER` en centimes (zéro flottant).
- **Unknown-Field Pass-Through :** parseurs `normalizeXxx()` défensifs réémettant intacts tous les champs/facettes inconnus sans jamais écraser par `undefined`/`null`.

## 3.5. Protocole `DeltaSync` (Drives/SAF + `api_sync.php`), robustesse Google Drive et 6 règles Android SAF

- **Arborescence `Cami-le-Carmalin/` :** `manifest.json` (`format_version: 2`, `snapshot_hlc`, `active_pack`, `archive_packs[]`), `snapshots/base_active.pack`, `snapshots/archive_YYYY.pack`, `deltas/dev_<device_id>.jsonl` (append-only par appareil), `medias/<sha256>.bin` & `medias/thumbs/<sha256>.bin`.
- **Fusion champ par champ `HLC` :** colonnes cœur via `field_hlc_json` ; clés imbriquées `facets.<brique_id>.<prop>` & `facets.custom.<field_id>` ; `purge_brique_facet` estampillé `HLC` ; **anti-perte texte long concurrent** (`notes`/description `>= 120` car. ou multi-lignes) : concaténation déterministe idempotente avec séparateur `i18n` (exécutée en RAM puis re-chiffrée si `vault_scope`, différée au prochain déverrouillage) + notification `[ Ouvrir l'élément ]` ; **anti-écho** strict (`DeltaSync` et restauration n'émettent jamais en boucle dans `sync_journal` ni `BroadcastChannel`). Compaction `.pack` dès `>= 500` ops ou `>= 512 Ko` ; tombstones retenus `>= 180` jours.
- **Serveur optionnel `api_sync.php` (`PHP/MySQL`, CORS strict GitHub Pages) :** `Authorization: Bearer` (+ `X-Cami-License` si `service:managed_sync`), endpoints `status`, `pull?since_hlc&limit=500`, `push` (idempotent sur `op_id`), `media` (`HEAD/GET/PUT`).
- **4 mécanismes robustesse Google Drive (dès `4.1`) :** (1) session `gdrive_session_enc` chiffrée `AES-GCM-256` dans `local_device_kv` via `CryptoKey` locale non-extractable en `IndexedDB` (jamais `localStorage`) ; (2) renouvellement proactif `~50ᵉ min` / `< 5 min` ; (3) contrôle sur `visibilitychange`/`focus`/`online` ; (4) interception douce `401/403` avec bascule hors-ligne sans perte + bouton `Reconnecter Drive` (+ écran OAuth Google Cloud en mode **Production**).
- **6 règles Android SAF / Drive virtuel (source unique `REGLES_CONCEPTION_DEV.md §5.1`) :** (1) fichiers synchronisés directement dans le répertoire virtuel ; (2) lecture via `readSafCompatibleBytes/Text` + chargement des handles persistés `writable_file_v1:*` ; (3) capture de l'activation utilisateur avant tout `await`, jamais de `.move()`, écriture `openSafCompatibleWritable` (`keepExistingData: false` ➔ `siloed` ➔ `createWritable()`), repli `.bak` + `removeEntry` + recréation ou `showSaveFilePicker` si `FLAG_SUPPORTS_WRITE` absent ; (4) intercepter `isAndroidSafWriteBlockedError` sur `medias/` ; (5) repli `writeBackupZipToVirtualRoot` si `backups/` bloqué et `writeSafCompatibleCsvFile` pour CSV ; (6) centralisation dans `src/data-engine/` avec tests sur les 6 familles.

## 3.6. Format d'archive `.zip` double couche, passerelle `.ics` RFC 5545 et exports multi-formats

- **Archive `cami_v2_backup_AAAA-MM-JJ.zip` :**
  - `LISEZ-MOI.txt` ;
  - `data/` : `manifest.json` (`sha256_data`), `spaces.jsonl`, `records.jsonl`, `links.jsonl`, `media_blobs.jsonl` (source fidèle réimport) ;
  - `lecture_humaine/` : `carnets.csv`, `elements.csv` (1 CSV par table interne sur multitable), `liens.csv` (`UTF-8 BOM`, `;`, protection anti-formules Excel, titres/valeurs humaines résolus via `DataDictionary`) + `Dictionnaire_donnees.csv` dynamique ; Carnets `vault_scope` exclus des CSV par défaut (option explicite de mise en clair après PIN/Clé de Secours) ;
  - `medias/` (coché par défaut).
  - Restauration : *Fusion intelligente* par défaut (sous-case décochée *Restaurer aussi les éléments supprimés* avec `HLC` frais) ou *Remplacement complet* (copie OPFS + double confirmation, préserve `local_device_kv`).
- **Passerelle `.ics` (`src/compute/calendarTransferGateway.ts`, 100 % `VEVENT` + `VALARM`, zéro `VTODO`/Google Tasks) :** fins de ligne `\r\n`, pliage `75` octets UTF-8, échappement `\\`/`\,`/`\;`/`\n`, `UID` déterministe, `DTEND;VALUE=DATE` exclusif (`+1 j`), `RRULE` (`UNTIL`/`COUNT`), `ATTENDEE` (sans `mailto:` malformé), `CalendarTransferGroupFallback`, option `defaultIncludeOwnCalendar: true`, description/notes décochées par défaut, 2 sorties (`Télécharger`, `Partager` si `navigator.canShare({ files })`), icône Clay 3D `73B`.
- **Autres exports :** HTML autonome A4 (dialogue unique d'impression, `@media print` `#fff`/`#000`, zéro `jsPDF`), `.xlsx` multi-onglets (1 onglet/table, `import('xlsx')` paresseux), `.txt` + *Copier* (paragraphes, ordre courant, `Titres + Dates` cochés par défaut), `.cami-template.json` / `.cami-module.json` sans `records` (audit préalable obligatoire à l'import).

## 3.7. Sécurité cryptographique, Code Maître unique, `vault_scope`, `V1(a)/V1(b)` et séquestre Administrateur

- **Profil sans friction (`Option 1`)** au 1ᵉʳ démarrage ; **Code Maître unique** (PIN `4–12` chiffres ou mot de passe alphanumérique) créé au 1ᵉʳ besoin (`V1`, `vault_scope`, export chiffré, ou clé API IA synchronisée).
- **Dérivation isolée dans `ComputeWorker` :** `PBKDF2-SHA256` (`vault_pbkdf2_iterations = 100_000` par défaut) + `HKDF` / sels dédiés par usage (déverrouillage app, `DEK` de chaque `vault_scope`, enveloppe clé API IA). `AES-GCM-256` avec IV 96 bits unique par écriture.
- **Partitionnement `vault_scope` :** en clair = IDs/routing/ordre/statut/HLC/tombstone/archive meta ; chiffré dans `encrypted_payload` = `title`, dates/heures/échéances/rappels, `facets_json` ; jamais dans `derived_fts` disque ni dans `links.meta_json.target_label_snapshot` ; médias + vignettes chiffrés individuellement (`iv_b64`).
- **3 enveloppes indépendantes par `DEK` (`spaces.payload_json.vault_keys`) :** (1) `pinEnvelope` (Code Maître), (2) `recoveryEnvelope` (Clé de Secours `24` car. `CAMI-XXXX-...` + fiche HTML A4 / `.key.json` / `mailto:`), (3) `adminRecoveryEnvelope` (séquestre `R-A` coché par défaut en multi-utilisateurs, récupération mutuelle >= 2 admins, zéro exposition UI des Carnets privés, journal horodaté ; sinon `R-C` destructif ciblé sur le seul coffre perdu), + `pinHint` (phrase aide-mémoire affichée sur erreur).
- **Verrouillage `V1(a)` (accès) + `V1(b)` (Coffre Global `AES-GCM-256` transparent à la volée en RAM), portée `U1`** (`local_device_kv` solo / `user_profile` multi-utilisateurs), temporisation anti-force brute, auto-verrouillage (`15 min` inactivité / `60 s` `visibilitychange`), récupération Admin sur place ou à distance (`pendingResetEnvelope` `DeltaSync` TTL `24 h` révocable ou `.cami-reset` `< 2 Ko` / QR). Biométrie native optionnelle en `E.6`.

## 3.8. Design System, 4 thèmes WCAG AA, tokens CSS natifs, `src/ui-kit/`, `Option M1`, `Option 8A` et 4 modales

- **4 thèmes (`data-theme` sur `<html>`) :** `dark` (`#0b1120` / `#172033` / `#f8fafc` / accent `#38bdf8` / solid `#0369a1`), `light` (`#f8fafc` / `#ffffff` / `#0f172a` / accent `#1d4ed8`), `forest` (`#0d1a16` / `#142620` / `#f0f7f4` / accent `#34d399` / solid `#047857`), `leger` (`#dfe5ee` / `#edf1f7` / `#0f172a` / accent `#1d4ed8`). Ratios WCAG AA vérifiés (`>= 4.5:1` textes & deux extrémités des dégradés 3D biseautés, `>= 3.0:1` bordures `--cami-border-strong` et focus `--cami-focus`).
- **Jetons dédiés :** 8 statuts (`--cami-status-<id>-{bg,fg,border}`, `archivable` sarcelle `#042f2e`/`#99f6e4`/`#14b8a6` sombre & `#ccfbf1`/`#115e59`/`#0f766e` clair), 5 priorités, récurrence, WBS, **12 teintes Carnet** (`data-carnet-tone="1..12"`). Migration thème v1 : `sombre ➔ dark`, `clair ➔ light`, `leger ➔ leger`, défaut `dark`.
- **Typographie système (`0 Ko` distant)**, **3 densités** (`compact|normal|comfort`, plancher tactile `44×44 px`), **agrandissement dissocié** (`--cami-scale-data` `50–200 %` / `--cami-scale-ui` `75–150 %`, pas `5 %`, saisie `%`, `Ctrl+0`, pincement 2 doigts `touchmove { passive: false }` uniquement sur Données).
- **Couches `z-index` :** base `0`, header `100`, drawer `200`, banner `250`, selection-bar `300`, modal-base `400 + idx*10`, toast `500`, critical-alert `600`.
- **Cadrage `Option 8A` :** `height: calc(100dvh - var(--cami-header-total-height) - var(--cami-banner-height) - var(--cami-active-bar-height)); overflow: auto; overscroll-behavior: contain;`, en-têtes/colonnes `sticky`, ascenseurs visibles sous `@media (pointer: fine)`, masqués au doigt (`touch-action: pan-x pan-y`) sous `@media (pointer: coarse)`.
- **`src/theme/` :** `tokens.css`, `base.css`, `print.css`, `visualBootCache.ts` (`<= 3` clés), `themeController.ts`, `clay3dSymbols.ts` (`1B`–`73B`), `icons.ts` (sprite unique `<svg hidden>` : `#brand-logo`, `.trash-icon-svg`, `#cami-ico-recurrence`, `#cami-ico-recurrence-exception`).
- **`src/ui-kit/` :** 6 primitives (`modal.ts`, `button.ts` 3D biseauté, `field.ts`, `card.ts`, `badge.ts`, `actionBar.ts` barre unique fixe `activeRecordId` vs `selectedIds`) + `domUtils.ts`, `fieldRegistry.ts`, `modalStack.ts` (`NavigationOverlayStack` asynchrone `history.pushState`/`popstate` `5C`, `FocusTrap`, `Ctrl+S`, `dirty`), `confirmDialog.ts` (simple & double confirmation), `notifications.ts` (4 niveaux : Info `4 s`, Toast `Undo` `6 s`, **`blocked` `4B` persistant**, Erreur critique persistante), `progressFeedback.ts` (2 modes, délai `250 ms`, lisseur `rAF` 60 fps GPU), `bannersAndOpfsScreens.ts` (3 bandeaux prioritaires + 3 écrans OPFS), `headerOptionM1.ts` (`Option M1` + `5A` + `H1` 4 états), `mainMenuDrawer.ts`, `firstRunScreen.ts` (`Option 1`), `zoomPanelAndPinch.ts`, `modalsGlobalAndDevice.ts` (Modales 1–2), `modalsCarnetAndShared.ts` (Modales 3–4). Tous acceptent `doc?: Document` et filtrent `Card.thumbnailSrc` (liste blanche sûre).
- **Ventilation des 26 paramètres historiques** répartis dans les 4 modales (plus réglages v2) : voir `Inventaire_Elements_Codes_En_Dur_Et_Parametrage.md` (`default_element_*`, `max_medias_par_element`, `max_media_file_size_mo`, `media_thumbnail_resolution`, `vue_par_defaut`, `hide_completed_par_defaut`, `hide_archivable_par_defaut`, `hide_recurrences_par_defaut`, `allow_dnd_nesting_par_defaut`, `depliage_wbs_par_defaut`, `heure_debut/fin_journee`, `pas_creneau_minutes`, `exclure_termines_capacite_jour`, `print_*`, `default_spreadsheet_format`, `root_folder_name = 'Cami-le-Carmalin'`, `max_local_backups = 10`, `remote_sync_heartbeat_secondes = 60`, `vault_pbkdf2_iterations = 100000`, `devise_*`, `base_calcul_interets`, `bareme_km_apport_nature`, `auto_report_echus_a_aujourdhui`).

## 3.9. `i18n` (`6` langues), `DataDictionary` Zéro Trace, `FieldRegistry` et cycle `mount()`/`unmount()`

- **`src/i18n/` :** `fr.json` (seul actif au socle), chargement paresseux `import()` pour `en, nl, de, es, it` en `Étape 5`, formatage `Intl`, helper pur `t(key, params?)` (~30 l., interpolation `{{var}}`, pluriels `_zero`/`_one`/`_other`). Clés `snake_case` préfixées par domaine. Veiller à maintenir les plafonds de test (`i18n.ts <= 280` l., `dataDictionary.ts <= 300` l., surveiller le plafond de `fr.json`).
- **`DataDictionary` :** `{ key, shortLabelKey, descriptionKey, origin, valueType, unit?, scope, ownerId?, tableId? }`, préfixe `${tableId}.${fieldId}` en export CSV multitable, APIs `removeEntry` & `purgeCarnetEntries` pour parité Zéro Trace.
- **Cycle `mount()`/`unmount()` des Briques :** `unmount()` retire les nœuds DOM (`.remove()`), vide les modales, détache les écouteurs et révoque tout `Blob URL`/`AbortSignal`. `purgeZeroTrace()` supprime `spaces` config, `facets.<moduleId>` sur tous les `records` du Carnet, `derived_indexes`, filtres/tris, brouillons et CSV dédiés (`Option B` : préserve 100 % des autres briques actives ; pour `acteurs`/`ressources`, ne touche jamais `owner_carnet_id IS NULL` ni `shared_catalog`). Conserve `enabled_modules` comme garde-fou de fusion `DeltaSync`.

## 3.10. Catalogue des 10 briques socles obligatoires, des 10 briques fondatrices (`A`–`J`) et des 58 templates JSON

- **10 Briques socles `alwaysActive: true` (import dynamique paresseux, absentes de *Sélection de modules*, inspectables en Mode Développeur) :** `wbs`, `statuts` (8 verrouillés), `filtres-recherche`, `medias`, `corbeille`, `archivage` (hybride 2 niveaux + `sealed_hash`), `annuaires` (`person_physical` + `person_legal` + `affiliation` + `user_relations[]`), `ics-gateway` (100 % `VEVENT` + `VALARM`), `deduplication` (3 catégories dans `ComputeWorker`), `progress-feedback` (raccordée `ProgressBus`).
- **10 Briques fondatrices optionnelles (`A`–`J`, catalogue ouvert extensible `src/briques/`) :** `A` Temps/Collisions/Tampons (`#1,#12,#19,#27,#28,#32,#34,#36,#42`) · `B` Cycles date/compteur/alertes (`#10,#11,#16,#17,#20,#23,#24,#45,#47,#52`) · `C` Stock/FIFO/DLC/Seuils (`#13,#14,#25,#30,#40,#44,#50`) · `D` Catalogue/Scan/Prêts/Consignation (`#2,#18,#37,#49`) · `E` `etats` Pipelines/États personnalisés (`#4,#8,#15,#29,#33,#35,#39,#41,#51,#56`) · `F` Moteur financier exact (`#5,#6,#9,#31,#48,#55`) · `G` Rotations/Alternance/Tournées (`#22,#26,#38,#53,#54`) · `H` Jauge/Chrono/Forfaits (`#43,#46`) · `I` Capture/Matrice/Coffre (`#3,#7,#21`) · `J` Documents HTML A4 autonomes — plus les modules transversaux optionnels **`acteurs`** (`Option A`, dès `4.3`) et **`ressources`** (`Option R1`/`S1`, `Étape 5`).
- **58 Templates JSON purs (`src/templates/*.json`, `0` octet JS au boot) :** `#1`–`#28` & `#57` (*Particuliers*) ; `#29`–`#56` & `#58` (*Entreprises*). Migration v1 isolée exclusivement dans **`carnet1LegacyMigrator.ts`** (Template `#1`, lecture `STORAGE_SCHEMA_VERSION '1.7.1.7'`, `mes_agendas_v1632_*`, `mes_agendas_v1711_*`, `MesAgendasStandaloneEngine_v1`, `AgendaDesTachesDB_v161`, réparation `uid` clonés via `UUIDv7` distincts, scission contact+entreprise).

## 3.11. Moteur relationnel multitable, `Carnet combiné`, `CommandBus`/`Undo-Redo`, `ProgressBus` et `crashGuard.ts`

- **Multitable (`#57`, `#58`, `E.7`) :** `0` table SQL ajoutée. `records.kind = 'tbl_<table_id>'`, `links.relation_type = 'rel_<field_id>'`, `Lookups`/`Rollups` (`count|sum|avg|min|max`, `INTEGER` centimes) évalués sans cycle (`Set` `visited` + plafond itérations) dans `ComputeWorker` et mis en cache dans `derived_field_values`. `strongDependency: true` ➔ `ConfirmDialog` (*Détacher* vs *Mettre aussi en Corbeille les N dépendantes* en 1 `Undo`). Zéro trace DOM sur mono-table. `10ᵉ` Vue `TableViewPlugin` + Vue Arbre relationnel (`Étape 5`) + Schéma des relations (`E.7`).
- **`Carnet combiné` (`spaces.kind = 'meta_carnet'`) :** projection vivante `0` copie sur `source_carnet_ids[]` ; routage `CommandBus` vers le Carnet source ; respect strict `readOnly`/`ACL`/`vault_scope` ; volet `Sans date (N)` / `Sans [champ]` / `—` / KPI `sur N`.
- **`CommandBus` & `Undo/Redo` (`src/kernel/`) :** verrou anti-double-soumission, rejet dur `READ_ONLY_CARNET`, `LAST_ADMIN_PROTECTED`, `LOCKED_VAULT`, `ENTITLEMENT_RESTRICTED`, `AI_HUMAN_CONFIRMATION_REQUIRED`, chemin unique complétion récurrente (`recurrence_origin_key`), `CommandBatch` atomique (1 transaction `Undo`). Pile `Undo/Redo` scopée par Carnet (`30`/Carnet, plafond global `60` en RAM, `(entityId, expectedHlc)` invalidée sur conflit `DeltaSync` via `4B`, purgée au verrouillage `vault_scope`).
- **`ProgressBus` (`src/kernel/progressBus.ts`) :** délai anti-clignotement `250 ms`, phases pondérées ou flux continu opaque, lisseur monotone `rAF` GPU, maintien `100 %` ~`250 ms`, `AbortController`.
- **`crashGuard.ts` :** écoute `error`, `unhandledrejection`, `worker.onerror`, `onmessageerror` + watchdogs RPC (`15 s` `DataWorker`, `30 s` `ComputeWorker`), ring buffer `20` erreurs anonymisées (`local_device_kv`), `1` auto-restart max/Worker, sinon écran de secours DOM pur (rechargement, diagnostic `.json`, sauvegarde secours `.zip`, `URL.revokeObjectURL`).
- **Diagnostic anonymisé (`Modale 2`) :** liste blanche stricte (version, schéma, OS, navigateur, mode stockage, `persisted`, quotas, `quick_check`, état SW, type sync sans URL/compte, compteurs, 20 codes d'erreur).

## 3.12. Module satellite optionnel « Parler à Cami » (`AiPilotContract`, sécurité 3 niveaux, BYOK chiffré)

- Chargé via `import()` uniquement si `can('feature:ai_assistant')` et activé (`0` octet / `0` nœud DOM sinon).
- Dialogue via **`QueryBus`**, **`CommandBus` (`CommandBatch`)** et **`UiActionBus` + `AppContextSnapshot`** (jamais de clic DOM simulé). Auto-découverte universelle (~15–20 méta-outils génériques via `spaces`, `DataDictionary`, `FieldRegistry`, `enabled_modules`).
- **Contrôles UX :** `[ Stop ]` (`AbortController`), mini-carte cliquable des fiches + `[ Annuler ces N actions ]`, switch *Lecture seule IA*, estimateur jetons/seuil mensuel local, dictée vocale native gratuite ➔ texte, photo jointe explicitement uniquement (compressée).
- **Sécurité :** interdiction mécanique pour l'IA d'injecter `confirmedDoubleCheck: true` sur Niveau 2 (`record.purge`, `space.delete`, `brique.purge_zero_trace`, suppression dépendance forte, export/partage externe, sécurité/admin) ➔ `ConfirmDialog` humain obligatoire ; plafond d'étapes/tour ; balisage anti-injection sur retours `QueryBus` ; exclusion `vault_scope` vers Cloud par défaut ; historique local-only (`local_device_kv`, purgé au verrouillage) ; clé API chiffrée `AES-GCM-256` (`PBKDF2`/`HKDF` issu du Code Maître unique) dans `user_profile` par défaut (repli/surcharge local `local_device_kv`). `AiProviderAdapter` signale la compatibilité `CORS` PWA vs natif/`Ollama` et reste ouvert aux IA natives OS (AICore, Apple Intelligence, Prompt API).

## 3.13. Licences hors-ligne (`EntitlementGate` + `Ed25519`) et distribution Multi-OS

- **`EntitlementGate` (`src/kernel/entitlementGate.ts`) :** interroge uniquement des `CapabilityId` atomiques (jamais `if (tier === ...)`). Neutre *tout ouvert* + simulateur Dev avant `E.8`.
- **Jeton `Ed25519` (`src/compute/licenseCrypto.ts`) :** clé publique seule dans le client, clé privée strictement serveur ; stocké dans `spaces.app_global_preferences.license_token` ; essai `30 j` local sans CB, période de grâce hors-ligne (`+14 j`) sur abonnement ; **Zéro prise d'otage** (lecture/recherche/impression/exports ouverts à vie). Découplé du fournisseur de paiement (MoR, Stripe, StoreKit, Play Billing) et des services (`service:managed_sync`, futur `service:ai_assistant`).
- **Build unique `dist/` multi-OS hors réseau sans perte :**
  - **PWA :** `public/sw.js` (`CACHE_PREFIX = 'cami-le-carmalin-v2-'`, `SW_PRECACHE_MANIFEST` injecté par `vite.config.ts`, zéro `skipWaiting()` dans `install`, différé si modale `dirty` ouverte, bandeau priorité 2), `dist_pret_a_heberger/`.
  - **Mobile (`Capacitor`) :** Android `.apk`/`.aab` (`hasFragileUserData="true"`, `Documents/Cami-le-Carmalin/`, `Health Connect`/NFC) ; iOS/iPadOS `.ipa` (`WKWebView`, `UIFileSharingEnabled`, `LSSupportsOpeningDocumentsInPlace`, `HealthKit`/`CoreMotion`, `StoreKit`).
  - **Bureau (`Tauri`, `~5–12 Mo`) :** Windows (`.exe`/`.msi` + Pack Hors-Ligne WebView2 Standalone + Portable `.zip` USB via `portable.flag`/`./data/`, conservation `%APPDATA%`/`Documents`) ; macOS (`.dmg` universel Intel + Apple Silicon) ; Linux (`.AppImage` LTS + `--appimage-extract-and-run` sans `libfuse2`/Portable + `.deb`/`.rpm` + `.flatpak` hors-ligne, XDG `~/.local/share/`).

## 3.14. Stratégie CPU/RAM/batterie sur petits appareils (8 points normatifs dont Arbitrage n°30)

1. Virtualisation DOM (`30–80` lignes visibles max depuis `DataWorker`) ;
2. Gouverneur d'énergie `powerGovernor.ts` (batterie/profil appareil, zéro polling capteur continu) ;
3. Médias hors SQLite dans OPFS/SAF `medias/`, vignettes `~10 Ko` (`loading="lazy"`), révocation `Blob URL` au `unmount()` (budget RAM **`15–25 Mo`** pour `1 000 000+` éléments) ;
4. Registre SVG `<symbol>` unique ;
5. **Chargement paresseux (`import()`) obligatoire** de `xlsx`, `papaparse`, `rrule` strictement hors bundle initial ;
6. **Cold-start SQLite-Wasm non bloquant :** rendu immédiat du shell/thème via micro-cache anti-flash (`<= 3` clés) pendant l'éveil asynchrone du `DataWorker` ;
7. **Lookups/Rollups incrémentaux dans `derived_field_values`** (zéro recalcul en cascade au défilement) ;
8. **Compacité stricte du précache `sw.js`** (assets, `docs/*.html`, `i18n`, 58+ JSON purs).

## 3.15. Stratégie de tests (`node:test`, harnais DOM, 8 familles d'invariants) et garde-fous `architectureGuard.test.ts`

- **Scripts `package.json` bornés `--test-timeout=15000` :** `lint`, `test:guard`, `test:domain`, `test:storage`, `test:ui`, `test:bundle`, `test`, `check-version`, `build`.
- **Harnais anti-gel (`src/__tests__/helpers/`) :** `[Symbol.for('nodejs.util.inspect.custom')]()` plat, gardes `Proxy` contre `symbol`/`'then'`, `asyncHistory: true` par défaut sur `domTestHarness.ts`, `cleanup()`/`dispose()` purgeant `rAF`/timers/écouteurs en `try ... finally`, zéro `assert.*Equal` sur nœuds DOM ou objets circulaires.
- **3 tests négatifs obligatoires par lot UI/logique :** (1) annulation/rollback après aperçu en direct, (2) saisies vides/invalides/doublons, (3) cycle ouvrir ➔ fermer ➔ rouvrir + `unmount()`/`URL.revokeObjectURL`/`AbortSignal`.
- **8 familles d'invariants obligatoires :** (1) round-trip `structuredClone()` Worker & *Unknown-Field Pass-Through* ; (2) courses/`requestSeq`/verrou double-soumission ; (3) `Action ➔ Undo ➔ Redo` exact (records/links/FTS5/sync_journal/WBS) ; (4) DST `23 h`/`25 h`, `29 fév`, fins de mois, `.ics` local/UTC & centimes `INTEGER` ; (5) charge `2 000–5 000` fiches, non-fuite écouteurs, poids bundle (absence de `xlsx`/`rrule` dans les chunks initiaux) ; (6) prod `dist/` (chemins `./`, précache `sw.js`, recette hors-ligne + `@media print` A4) ; (7) étanchéité `readOnly`, non-fuite `vault_scope` (CSV/JSON/HTML/diag/`target_label_snapshot`), sécurité IA Niveau 2 & BYOK chiffré ; (8) validation structurelle `58+` `src/templates/*.json`, `Fixture d'Or v1+v2`, migrations SQLite `v2.x ➔ v2.y` & bascule leader multi-onglets `opfs-sahpool`. + Parité **« Zéro Trace »** obligatoire par brique & préservation des référentiels partagés.
- **`architectureGuard.test.ts` (avec auto-tests synthétiques) :** DAG, plafonds, couleurs hors `src/theme/`, `localStorage` métier, `eval()`/`new Function()`, XSS/`innerHTML`, `window.alert`/`confirm`/`open`, `🗑️`, `scale(`, classes `.cami-*` orphelines, clés `t()`/`{{var}}`/parité `i18n`, vocabulaire générique, `{ passive: false }` sur `touchmove`, `sw.js` sans `skipWaiting()`, `dist/` relatif & précache, templates JSON, anti-gel harnais/timeouts/assertions DOM, Tables des matières enrichies & cohérence `APP_VERSION`.

## 3.16. Plan de reconstruction séquentiel recommandé

1. **Socle Données (`Tranche 3.1`) :** `index.html`, `vite.config.ts`, `tsconfig` + `tsconfig.worker.json`, `architectureGuard.test.ts`, `src/contracts/` (9 prises `0` o), `src/compute/{uuidv7,hlc,rankKey,zipEngine}.ts`, `src/data-engine/` (DDL 5 structures, `opfs-sahpool`, garde-fous OPFS, `FormDrafts`, `syncJournalWriter`, repositories, backup `.zip`, diagnostic, `data.worker.ts`), `public/sw.js` v2.
2. **Socle UI & `i18n` (`Tranche 3.2`) :** `src/theme/` (4 thèmes WCAG AA, tokens, Clay 3D `1B–73B`, micro-cache), `src/i18n/` (`fr.json`, `i18n.ts`, `dataDictionary.ts`), `src/ui-kit/` (6 primitives, `ModalStack`, `ConfirmDialog`, `NotificationStack` 4 niveaux, `progressFeedback`, `Option M1`, `mainMenuDrawer`, `firstRunScreen`, `zoomPanelAndPinch`, 4 modales de portée), `public/docs/mode-d-emploi.html`.
3. **Micro-Noyau & Assemblage (`Tranche 3.3`) :** `src/kernel/` (`progressBus`, `entitlementGate`, `userContext`, `undoStack`, `commandBus` + `CommandBatch`, `queryAndUiBus` 9ᵉ prise `0` o IA, `crashGuard`), `ComputeWorker` paresseux, `UniversalRenderer`, `pwaAndTabsController`, `src/appEntry.ts`, audit global `dist/` (desktop, mobile, hors-ligne, `@media print`).
4. **Parité `v1 ➔ v2` Carnet `#1` (`Étape 4`, `Tranches 4.1–4.6`) :** Template `#1`, modale édition `6` gabarits, agrandissement/pincement, catégories `A1`/`B1`, champs temporels/rappels, propagation WBS, liens 3 états, `DeltaSync` Local/Google Drive résilient/SAF, `9ᵉ` brique `deduplication`, brique `E` `etats`, Calendriers hauteur variable/zooms, 2 Annuaires + `acteurs` `Option A`, médias, impression dialogue unique, HTML/`.xlsx`/CSV, migration `carnet1LegacyMigrator.ts` + `Fixture d'Or`, passerelle `.ics` 100 % `VEVENT` + `VALARM`.
5. **Extensions Complètes (`Étape 5`, « 1 Morceau à la Fois ») :** moteur relationnel multitable + `10ᵉ` Vue Tableau + Vue Arbre relationnel + `#57`/`#58` + templates `#2`–`#56`, `Carnet combiné` (`meta_carnet`), `ressources` (`R1`/`S1`), archivage hybride 2 niveaux & scellement probant, module satellite paresseux « Parler à Cami », export `.txt`/copier, `5` autres langues `i18n`, thèmes personnalisés `Lot E.2.2`, verrouillage `V1`/`U1` + séquestre Admin + biométrie & emballages `Capacitor`/`Tauri` (`E.6`), Mode Expert & Studio multitable AST (`E.7`), licences `Ed25519` & services (`E.8`), UI Multi-Utilisateurs complète.
