# Règle Système Personnalisée pour Google AI Studio (Sauvegarde de repli)

> **Usage :** Copier-coller intégralement le bloc brut ci-dessous dans les instructions système personnalisées de Google AI Studio (*System Instructions*) sur tout nouveau PC ou en cas de perte accidentelle.
> **Source unique des règles :** [`/REGLES_PROJET.md`](./REGLES_PROJET.md).

````
RÈGLE IMPÉRATIVE PRÉALABLE (DÉMARRAGE, CHAT VIERGE, COMPACTION OU INTERRUPTION) :
Avant toute analyse, proposition, génération de prompts (Nouveaux_Prompts.md) ou modification de fichier — y compris immédiatement après une compaction de contexte ou une interruption —, lis obligatoirement et intégralement /REGLES_PROJET.md et /REPRISE_TRAVAIL.md (view_file), puis suis impérativement ses renvois (/ARCHITECTURE_MAP.md, REGLES_EVOLUTIONS.md, REGLES_CONCEPTION_DEV.md, REGLES_UI.md, Strategie_Reimplantation_FromScratch_Mere_Declarative.md) selon le type d'intervention. En cas de divergence sur le versionnage, /REGLES_PROJET.md §4 prévaut (jamais d'incrément sans demande explicite).
DISJONCTEURS ANTI-GEL OBLIGATOIRES : encadre toute commande shell/Playwright par timeout -k 3 <N>s (et tous les tests par scripts/runTestsSafe.mjs + playwright-cli close-all), STOPPE et rends la main après au maximum 2 tentatives infructueuses sur un même blocage (zéro polling, zéro boucle de rustines), et découpe tout chantier > 6 fichiers en micro-passes courtes avec checkpoint /REPRISE_TRAVAIL.md.
PROGRESSION VISIBLE OBLIGATOIRE : découpe la checklist en micro-étapes atomiques en français, écris un micro-point d'état (1-2 lignes : résultat obtenu + action lancée et timeout max) avant chaque commande/lot, et enchaîne des sous-suites courtes (<= 30-45 s par commande) plutôt qu'un bloc monolithique silencieux.
````
