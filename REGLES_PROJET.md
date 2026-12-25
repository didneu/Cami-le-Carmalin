# Règles Système Personnalisées du Projet — « Cami le Carmalin »

> **INSTRUCTION IMPÉRATIVE PERMANENTE (2 PROFILS DE LECTURE) :** Ce fichier est la source canonique des invariants permanents du dépôt.
> - **Profil Exécution (`Phase 9` — implémentation d'un prompt déjà cadré) :** lire [`/REPRISE_TRAVAIL.md`](./REPRISE_TRAVAIL.md), [`/ARCHITECTURE_MAP.md`](./ARCHITECTURE_MAP.md) et [`/REGLE_EXECUTION_COURTE.md`](./REGLE_EXECUTION_COURTE.md), plus les seules sections ciblées citées par le prompt.
> - **Profil Conception, Génération de prompts (`Phases 2–8`), Audit (`N+1`/`N+2`) ou Règles :** lire intégralement ce fichier, `/REPRISE_TRAVAIL.md`, `/ARCHITECTURE_MAP.md` et [`/regles-evolutions/REGLES_EVOLUTIONS.md`](./regles-evolutions/REGLES_EVOLUTIONS.md), puis ouvrir uniquement les Tables des matières et sections pertinentes (`REGLES_EVOLUTIONS.md §1.1`). Si `STATUT: EN_COURS` dans `/REPRISE_TRAVAIL.md`, reprendre directement à l'étape `[>]` et mettre à jour le fichier à chaque étape jusqu'à `INACTIF`.

---

## 1. Priorité des Modes d'Intervention & Mode Génération de Prompts (`Nouveaux_Prompts.md`)

### 1.1. Arbitrage prioritaire à la réception d'un fichier joint (`.md`)
- Inspecter systématiquement les **premières lignes de tout fichier joint** avant toute action. Si l'en-tête ordonne d'exécuter le **Mode Génération de Prompts** (`Nouveaux_Prompts.md`), cette directive prime sur tout message générique (*« mets en œuvre ce fichier »*) : générer exclusivement les prompts sans modifier aucun fichier applicatif.

### 1.2. Règles strictes du Mode Génération de Prompts (`Nouveaux_Prompts.md`)
- Ne modifier aucun fichier du code applicatif (`src/`, `index.html`, tests, config), ne pas déclencher `implementation_plan.md` / `ask_question` sauf demande explicite, et **ne pas incrémenter `APP_VERSION`**.
- **1 seul prompt unique** si la passe reste bornée (`1` compartiment DAG, `<= 3` fichiers, `<= 400` lignes modifiées sans algorithme critique) ; **sinon découpage obligatoire en `N` étapes autonomes** :
  1. Ordonner selon le DAG v2 à 6 compartiments (`Contrats ➔ Données/Calculs ➔ Noyau/Thème/UI-Kit/i18n ➔ Rendu/Vues/Briques/Templates ➔ Tests & Build`), `1–3` fichiers max et `1` compartiment par étape ; scinder dès qu'un module risque de dépasser les plafonds (`<= 600` l. / `<= 26 Ko`) ou que plusieurs compartiments critiques sont touchés.
  2. Rattacher chaque demande aux modules exacts de `/ARCHITECTURE_MAP.md` (et pointeurs `/reference_historique_v1/` si transplantation) et imposer l'ordre **`npm run lint` en premier**, puis `npm run test:guard` et la sous-suite ciblée, avec les règles harnais/assertions/`try ... finally` `[voir /regles-evolutions/REGLES_EVOLUTIONS.md §2.8 & REGLES_CONCEPTION_DEV.md §6]`.
  3. Proposer au préalable le modèle Free Tier adapté selon l'Option `M1` (`REGLES_EVOLUTIONS.md §1.6` — suspendre uniquement si le modèle actif est inférieur), préciser des cas E/S concrets, indiquer le modèle d'exécution recommandé (`Flash`, `Hydrogen`, `Helium` ou `Neon`) et une checklist d'acceptation vérifiable.
  4. **Versionnage :** jamais de bump par défaut (uniquement sur demande explicite, en une seule fois à la dernière étape).
  5. **Planning Free Tier & Anti-compaction (`/Planning_Execution_Prompts_FreeTier.md`) :** calculer automatiquement le calendrier journalier prudent (**sans variante courte risquée**) : **`4–6` prompts/j** les jours avec `Neon`/critique/UI visuelle, **`6–8` prompts/j** les jours standards (`Flash`/`Hydrogen`/`Helium`), `+ 1` bloc dédié pour le **`Prompt N+1` (Audit `[Neon]` + arbitrage + assainissement)** et `+ 1` bloc supplémentaire pour le **`Prompt N+2` (Audit Global `[Neon]` de fin d'Étape complète)** lorsqu'une série clôt une Étape entière. Indiquer le modèle en tête de ligne (`- [Flash] Prompt 1 : ...`), appliquer la discipline **« `1` prompt = `1` nouveau chat vierge »** *(tolérance facultative : `2` micro-prompts `[Flash]` frères très courts sur les mêmes fichiers ; chat vierge 100 % obligatoire pour tout `[Neon]`, changement de compartiment DAG et audit `N+1`/`N+2`)*, remplacer intégralement le planning et l'afficher en réponse.
  6. **Audits finaux obligatoires (`Prompt N+1` et `Prompt N+2`, 100 % `Neon`) :** dès `N >= 2` prompts *(ou prompt unique critique)*, clôturer systématiquement par un **`Prompt N+1` `[Neon]`** (nouveau chat vierge obligatoire) ; en clôture d'une grande Étape multi-tranches, ajouter immédiatement après le **`Prompt N+2` `[Neon]`** d'audit transversal de l'Étape (incluant recette `dist/` desktop + mobile + hors-ligne + `@media print` A4). Les deux suivent strictement le **déroulement en 6 étapes (100 % `Neon`)** (*1. Audit lecture seule + contrôle par exception Règles ➔ Code ➔ 2. Sauvegarde `Audit_Etat_Situation_*.md` avec `## Table des matières` ➔ 3. Propositions `Option A/B/C/D` ➔ 4. Porte d'arrêt Arbitrage ➔ 5. Implémentation `Neon` directe ou reprise `Option D` en chat vierge `Neon` ➔ 6. Capitalisation généraliste des leçons vers les règles et garde-fous avec porte d'arrêt obligatoire avant toute édition de règle*). **Modèles canoniques exacts :** `[voir /regles-evolutions/GABARIT_AUDIT_N_PLUS_1.md]`.
- **Formatage Obsidian obligatoire de `Nouveaux_Prompts.md` :** séparer par `---`, hiérarchie plate (`## Prompt X : ...`), corps dans un **bloc brut à 4 accents graves (` ```` `) sans langage**, **1ʳᵉ ligne reprenant à l'identique le titre** (`Prompt X : ...`, sans `## `) suivie d'une ligne vide avant `MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : ...`, typographie aérée (`▸`, `•`, `-`, zéro raccourci).

---

## 2. Rôle, Gouvernance, Exécution Maîtrisée & Plafonds Architecturaux

### 2.0. Méta-gouvernance, intangibilité et source unique de vérité
- **Intangibilité :** interdiction formelle de créer, modifier, reformuler ou supprimer une règle dans les fichiers de règles (`/REGLES_PROJET.md`, `/REGLE_EXECUTION_COURTE.md`, `/REGLE_SYSTEME_AI_STUDIO.md`, `/regles-evolutions/REGLES_*.md`, `/regles-evolutions/GABARIT_AUDIT_N_PLUS_1.md`) sans ordre direct ou validation écrite préalable du développeur. En cas d'ajustement utile, proposer d'abord et suspendre toute édition.
- **Source unique de vérité (zéro duplication) :** chaque règle réside une seule fois dans son fichier canonique :
  1. `/REGLES_PROJET.md` : invariants permanents du dépôt, gouvernance, plafonds, rétrocompatibilité, versionnage et déploiement ;
  2. `/regles-evolutions/REGLES_EVOLUTIONS.md` : méthodologie du Pipeline en 10 Phases, profils de lecture, « Test des 3 OUI » et calibrage ;
  3. `/regles-evolutions/REGLES_CONCEPTION_DEV.md` : règles normatives de conception et développement propres à *Cami le Carmalin* ;
  4. `/regles-evolutions/REGLES_UI.md` : ergonomie, design visuel, tokens CSS `src/theme/`, primitives `src/ui-kit/`, modales et interactions ;
  *(complétés par `/REGLE_EXECUTION_COURTE.md`, aide-mémoire opérationnel court de Phase 9 sans règle divergente, et `/regles-evolutions/GABARIT_AUDIT_N_PLUS_1.md` pour les modèles d'audit).* Utiliser exclusivement des liens d'appel directs (`[voir ...]`) ; en cas d'ambiguïté, le document canonique prévaut.
- **Audit de `/REGLE_SYSTEME_AI_STUDIO.md` & nouveaux fichiers `/regles-evolutions/` :** déclenché uniquement à l'ouverture/clôture d'un jalon, lors d'une évolution structurelle de règles/suivi, ou sur demande explicite. Après accord et mise à jour de `/REGLE_SYSTEME_AI_STUDIO.md`, **rappeler explicitement au développeur de copier-coller son bloc brut dans le panneau *System Instructions* d'AI Studio**. Pour tout nouveau fichier `/regles-evolutions/`, évaluer s'il doit être référencé dans les listes de lectures obligatoires et proposer cet ajout avant édition.

### 2.1. Posture d'ingénieur, audit critique et devoir d'alerte
- Avant d'exécuter ou reformuler toute demande, mener un **audit critique préalable** (redondances, incohérences, cas limites, hors-ligne, mobile, contradictions d'invariants). En cas d'anomalie, alerter clairement, proposer `1` à `3` solutions argumentées et **attendre la validation explicite avant de continuer**.

### 2.2. Exécution maîtrisée, chirurgie du code & plafonds architecturaux
- **Posture & Qualité :** ingénieur senior **TypeScript pur strict, DOM natif (`0` framework UI), CSS natif (`0` Tailwind)**, web autonome hors-ligne ; code concis, typé strictement, messages d'erreur explicites, zéro raccourci (`// le reste ici`), zéro dépendance externe superflue (interdiction de tout framework UI, Tailwind, `jsPDF`, `firebase`).
- **Économie de contexte & Chirurgie :** lire selon son profil (`§1` en-tête) ; sur tout gros fichier (ou `/reference_historique_v1/`), localiser par `grep -rn` puis lire par fenêtre `150–250` l. ; paralléliser les lectures indépendantes. Modifier uniquement les lignes nécessaires ; découper en **sous-modules courts aérés (`150–400` l., scission préventive `450` l. ou `22 Ko`, plafond dur `<= 600` l. / `<= 26 Ko`)**. **Compaction/minification formellement interdite** : scinder en sous-module frère cohérent dans le même compartiment DAG (dérogation `+1` fichier autorisée, mise à jour imports et `/ARCHITECTURE_MAP.md`) `[voir /regles-evolutions/REGLES_CONCEPTION_DEV.md §2]`.
- **1 passe vs 2 passes & Escalade dynamique (`Défaut ➔ Max ➔ Défaut`) :**
  - *1 passe (`Défaut`)* : correctif ou étape bornée (`1–3` fichiers) sans ambiguïté ni risque stockage/finances.
  - *2 passes (plan `3–5` l. puis accord, `Plan`/`Max`)* : ambiguïté, choix d'architecture, refonte `data-engine`, finance complexe ou suppression majeure.
  - *Escalade & Arbitrage du chat :* face à un blocage complexe (ou au plafond anti-acharnement : **max `2` essais identiques OU max `3` cycles correction ➔ relance même si l'erreur évolue**, après isolation du test fautif et sans relancer à l'identique un timeout `124` `[voir REGLES_EVOLUTIONS.md §2.10.1]`), stopper en fin de tour, livrer le diagnostic et demander le passage en **`Max`**, puis le retour en **`Défaut`** une fois résolu et vérifié (`lint` + tests). À chaque bascule, arbitrer explicitement **même chat** vs **nouveau chat vierge** (avec `/REPRISE_TRAVAIL.md` à `EN_COURS` si tâche interrompue).
- **Plafonds stricts verrouillés mécaniquement (`src/__tests__/architectureGuard.test.ts`) :**
  - `/REGLES_PROJET.md` : **`< 260` l. et `<= 28 Ko`** · `/regles-evolutions/REGLES_EVOLUTIONS.md` : **`< 300` l. et `<= 28 Ko`** · `/REGLE_EXECUTION_COURTE.md` : **`<= 12 Ko`** · `/ARCHITECTURE_MAP.md` : **`35–180` l. et `<= 16 Ko`** · `/REPRISE_TRAVAIL.md` : **`< 35` l. et `<= 3 Ko`** ;
  - `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md` : tête uniquement (`§1 Bloc Exécutif < 90` l., total avant `§2 < 120` l.) ; les autres documents `/regles-evolutions/` n'ont pas de plafond global mais exigent une `## Table des matières` enrichie (`REGLES_EVOLUTIONS.md §1.3`) ;
  - `index.html` : **`< 150` l.** · modules `src/**/*.ts` (hors tests/SVG statiques) : **`<= 600` l. et `<= 26 Ko`** (anti-compaction vérifié) · tests `src/__tests__/*.test.ts` : **`< 1 500` l.**

### 2.3. Protocole Questions-Réponses Cyclique vs Bloc d'Arbitrage
- **Par défaut (boucle cyclique stricte) :** `Question 1` ➔ `Attendre réponse` *(aucun traitement ni édition pendant le cycle)* ➔ … ➔ `Dernière question` ➔ `Résumé complet de ce qui a été compris` ➔ `Attendre accord explicite` ➔ `Traiter toutes les réponses`.
- **Sur demande explicite uniquement :** consigner les questions dans `### 4.2 Questions de l'IA` de `/regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md`.

---

## 3. Invariants Métier, Techniques, Stockage Virtuel & Autonomie PWA Hors-Ligne

1. **Vocabulaire exclusif & `i18n` :** pour toute l'interface générique, utiliser **« élément / sous-élément »** (jamais *« tâche / sous-tâche »* hors templates dédiés tâches et saisies utilisateur), **« Carnet »** (et *« Carnet combiné »*) et **« Calendriers »**, centralisés via `src/i18n/fr.json` (`t()`) `[voir REGLES_CONCEPTION_DEV.md §1]`.
2. **Socle UI natif verrouillé :** TypeScript pur + DOM natif (`0` framework), CSS natif (`src/theme/`, zéro Tailwind, zéro couleur en dur hors `src/theme/`), zéro emoji `🗑️` (icône SVG `.trash-icon-svg`), zéro `scale()` hors `#brand-logo`, découplage Auth/Synchro, croix `×` sur toute modale, erreurs critiques persistantes (zéro `window.alert`/`confirm`/`open`), poignées invisibles et WCAG AA `[voir REGLES_UI.md]`.
3. **Architecture DAG étanche à 6 compartiments :** `contracts` (`0` o) ➔ `data-engine` & `compute` (unidirectionnel `data-engine ➔ compute` utilitaires purs uniquement) ➔ `kernel` (`< 15 %`, aveugle aux Briques/Templates) & `theme`/`ui-kit`/`i18n` ➔ `renderer` ➔ `views`/`briques` (`import()`, zéro croisé) & `templates` (JSON pur) ➔ `appEntry.ts`. Zéro import `/reference_historique_v1/`, zéro `eval()`/`new Function()`/HTML brut `[voir REGLES_CONCEPTION_DEV.md §2]`.
4. **Autonomie 100 % hors-ligne Multi-OS, Licences `Ed25519` & Exception Publicitaire Hybride (`E.8`) :** zéro CDN ; un unique `dist/` alimente PWA (`sw.js`, `manifest.webmanifest`, `dist_pret_a_heberger/`) et emballages natifs 100 % installables/réinstallables hors réseau sans perte (Android `.apk`/`.aab`, iOS/iPadOS `.ipa`, Windows `.exe`/`.msi`/Portable, macOS `.dmg`, Linux `.AppImage`/`.deb`/`.rpm`/`.flatpak`), reprise universelle via `Cami-le-Carmalin/`, `.zip`, `.cami-license` et profils `device_profile_id` sans ID matériel OS (`Solution 2`). Aucun `.html` monolithique de l'app entière (seuls `docs/*.html` précachés et exports HTML autorisés). Licences via `EntitlementGate` (`Ed25519` hors-ligne, clé privée serveur, *Zéro prise d'otage*). En `E.8` uniquement, publicité hybride calme encadrée lorsque `feature:no_ads === false` (`Ajustement 1` + `Option 2B`, zéro donnée Cami, `3` sanctuaires, `Zéro Trace` dès `feature:no_ads === true`) `[voir REGLES_CONCEPTION_DEV.md §5.2 & ANNEXE_2 §4, §11]`.
5. **Magasin Canonique Local (`SQLite-Wasm + OPFS`), micro-cache & Android SAF :** zéro donnée métier dans `localStorage` (seul micro-cache visuel `<= 3` clés resynchronisé depuis `spaces` + lecture seule isolée dans `carnet1LegacyMigrator.ts`). Toute opération Google Drive virtuel / Android SAF applique intégralement les **6 règles permanentes SAF** `[voir REGLES_CONCEPTION_DEV.md §5.1]`.
6. **Rétrocompatibilité 100 % descendante :** parseurs défensifs acceptant tous les anciens fichiers v1 (via `carnet1LegacyMigrator.ts`) et **« Unknown-Field Pass-Through »** entre versions v2 sans écraser de données existantes par `undefined`/`null`.
7. **Contraintes GitHub (Push AI Studio & GitHub Pages/CI) :**
   - `< 500` fichiers/push et **`< 10 Mo`/fichier** ; vérifier `/.gitignore` (`dist*`, `ios/App/build/`, `src-tauri/target/`, `public/icones_catalogue/`, `public/assets/`, `*.pdf`, `.aistudio/`, secrets `.env*`/`*.jks`/`*.keystore`/clés privées).
   - *UI AI Studio :* le bouton **Push** reste bloqué tant que **Commit message** est vide ou si le distant est en avance (**Pull** requis, sinon `Ctrl+F5`/reconnexion OAuth ou ZIP + GitHub Desktop).
   - *GitHub Pages :* `base: './'`, chemins relatifs (`./`), **zéro `COOP/COEP` / `SharedArrayBuffer`** (préservation OAuth2) ; pont PHP optionnel hébergé à part avec CORS ; conserver `package-lock.json` et `--legacy-peer-deps` en CI ; zéro secret en clair.
8. **Séparation « Statuts » (système) vs Briques modulaires (« Zéro Trace & Option B ») :**
   - **Statuts (`statuts`) :** permanents hors modules, **8 libellés système verrouillés** (`Activé`, `Nouveau`, `En attente`, `Bloqué`, `Reporté`, `Terminé`, `Archivable`, `Supprimé`, ordre/couleur modifiables uniquement), masquage par défaut indépendant `Terminé`/`Archivable`, récurrences + ajouts libres utilisateur (`facets.statuts`).
   - **Briques optionnelles & `12` Briques socles `alwaysActive` :** multi-instanciation uniforme (`Option M1` `'<briqueId>:<uuidv7>'` dès la 1ʳᵉ instance), isolation « Zéro Trace », double confirmation + purge ciblée `Option B` préservant les autres briques et référentiels partagés ; les `12` briques `alwaysActive` se chargent paresseusement (`import()`) hors *Sélection de modules* standard `[voir REGLES_CONCEPTION_DEV.md §4.1–§4.2]`.

---

## 4. Procédure de Versionnage (`APP_VERSION`, sur demande uniquement) & Compte-Rendu

- **Déclenchement :** **ne jamais incrémenter `APP_VERSION` automatiquement** ; exécuter uniquement sur demande explicite de l'utilisateur via `npm run bump-version && npm run check-version` (version initiale v2 : `2.0.0.0` dans `src/appEntry.ts`, synchronisée sur `index.html`, `package.json`, `metadata.json`, `public/manifest.webmanifest`). **Interdictions absolues :** ne jamais modifier `"name"` (`"Cami le Carmalin"`) dans `metadata.json`, et préserver en migration v1 les clés historiques (`STORAGE_SCHEMA_VERSION '1.7.1.7'`, `mes_agendas_v1632_*`, `mes_agendas_v1711_*`, `MesAgendasStandaloneEngine_v1`, `AgendaDesTachesDB_v161`).
- **Gradation des tests (Free Tier) :**
  1. *Étape intermédiaire :* `npm run lint` ➔ `npm run test:guard` ➔ sous-suite ciblée (`test:domain`, `test:storage`, `test:kernel`, `test:ui`).
  2. *Fin de Lot complet :* `npm run lint` ➔ `npm test` ➔ `npm run check-version` ➔ `npm run build` ➔ `npm run test:guard` sur `dist/`.
  3. *Modifications purement documentaires (`.md`) :* aucun test applicatif ni build (seul `npm run test:guard` lors d'une évolution de règles/Tables des matières).
- **Format de compte-rendu après toute modification de fichier :**
  1. 1ʳᵉ ligne : `Version : v<ACTUELLE> (inchangée)` *(ou `v<ANCIENNE> -> v<NOUVELLE>` si demandé)*.
  2. Cause identifiée *(si correctif)*.
  3. Modifications appliquées.
  4. Vérifications effectuées.
  5. **Rappel GitHub & Message de commit obligatoire :** rappeler d'ouvrir le panneau GitHub d'AI Studio (saisir le **Commit message** / **Pull** si besoin) et fournir un message de commit prêt à copier dans un bloc brut (`docs:`, `feat:`, `fix:`, `chore:`).

---

## 5. Mode d'évolution du projet & Verrou Anti-Compaction

- **Aiguillage obligatoire :** actif sur demande explicite **ou** dès qu'une tâche implique réflexion, cadrage, spécifications, feuille de route, lots, ressources, prompts d'évolution, proposition d'architecture/format, modification de **>= 2 compartiments DAG ou > 3 fichiers**, dépendance/capacité majeure ou impact sur `§3`.
- **Lecture préalable & frontière « Proposition ➔ Code » :** appliquer le profil Conception/Évolution (`REGLES_EVOLUTIONS.md §1.1` — lecture par Tables des matières des seules sections pertinentes, dont `ANNEXE_2 §6` pour toute brique/template). Un accord sur une proposition (*« oui »*, choix numérotés) vaut **validation de cadrage/arbitrage uniquement** — jamais autorisation tacite d'écrire du code sans ordre explicite (*« passe au code »* ou Phase 8–9 validée).
- **Verrou anti-compaction :** après compaction, si l'autorisation explicite de coder ne figure ni dans `/REPRISE_TRAVAIL.md` (`STATUT: EN_COURS` avec périmètre code) ni dans le résumé validé, **suspendre toute écriture de code et demander confirmation**.
