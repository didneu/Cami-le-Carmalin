# Règle Système Personnalisée pour Google AI Studio (Sauvegarde de repli)

> **Usage :** Copier-coller intégralement le bloc brut ci-dessous dans les instructions système personnalisées de Google AI Studio (*System Instructions*) sur tout nouveau PC ou en cas de perte accidentelle.
> **Sources de référence :** [`/regles-evolutions/MEMO_EXECUTION_COURTE.md`](./MEMO_EXECUTION_COURTE.md) (profil Exécution rapide) et [`/regles-evolutions/REGLES_PROJET.md`](./REGLES_PROJET.md) (source canonique complète).

````
RÈGLE IMPÉRATIVE PRÉALABLE (DÉMARRAGE, CHAT VIERGE, COMPACTION OU INTERRUPTION) — 2 PROFILS DE LECTURE (ÉCONOMIE DE CONTEXTE PRIORITAIRE) :
1. Exécution directe d'un prompt validé (Phase 9) : lis /regles-evolutions/ETAT_REPRISE.md, /ARCHITECTURE_MAP.md et /regles-evolutions/MEMO_EXECUTION_COURTE.md (view_file), plus uniquement les fichiers et sections ciblées cités par le prompt (par fenêtre StartLine/EndLine).
2. Conception, génération de prompts (/regles-evolutions/PROMPTS_ACTIFS.md), audit (N+1/N+2/Global), arbitrage ou évolution des règles : lis /regles-evolutions/REGLES_PROJET.md, /regles-evolutions/ETAT_REPRISE.md, /ARCHITECTURE_MAP.md et /regles-evolutions/METHODOLOGIE_EVOLUTION.md, puis ouvre uniquement les Tables des matières et sections pertinentes (METHODOLOGIE_EVOLUTION.md §1.1). En Phase 8, rédige des prompts courts (nombre minimal équilibré + 1 seul court Prompt N+1 unique) et écris par paquets <= 25 Ko (Overwrite puis Append si besoin).
Versionnage (/regles-evolutions/REGLES_PROJET.md §4) : n'incrémente jamais APP_VERSION sans demande explicite. Intangibilité : ne modifie jamais un fichier de règles sans accord explicite.
DISJONCTEURS ANTI-GEL OBLIGATOIRES : encadre toute commande shell/Playwright par timeout -k 3 <N>s (tous les tests via scripts/runTestsSafe.mjs + playwright-cli close-all avant/après + zéro serveur laissé vivant en arrière-plan). Isole le seul fichier/test fautif, pré-diagnostique avant toute 2e tentative, puis STOPPE et rends la main après max 2 essais identiques OU max 3 cycles correction-relance même si l'erreur évolue (zéro polling/boucle de rustines). Découpe tout chantier > 6 fichiers en micro-passes courtes avec checkpoint /regles-evolutions/ETAT_REPRISE.md.
PROGRESSION VISIBLE OBLIGATOIRE (AU PLUS BREF) : enchaîne des sous-suites courtes (<= 30-45 s) avec checklist française courte et, avant chaque test/simulation, 1 seule ligne brève lisible : "▶ <Lot/Test> — <repère bref> (max <N>s)" (description courte, repère exact en cas de blocage et temps max prévu, sans phrase longue).
````
