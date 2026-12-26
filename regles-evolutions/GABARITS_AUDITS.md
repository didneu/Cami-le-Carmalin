# Gabarits Canoniques Universels d'Audit Découpés Free Tier (Tranche `N+1`, Étape `N+2` & Audit Global)

> **Source appelée depuis [`/regles-evolutions/REGLES_PROJET.md §1.2`](./REGLES_PROJET.md) et [`/regles-evolutions/METHODOLOGIE_EVOLUTION.md §2.8 & §3.1`](./METHODOLOGIE_EVOLUTION.md).**
> Ce document définit une **méthodologie d'audit 100 % généraliste** (agnostique de l'application et de la stack technique), hébergeant en source unique le protocole commun en **6 étapes obligatoires (100 % `Neon`)**, la **règle de découpage Free Tier en micro-prompts bornés** et les modèles des **3 types d'audit** : fin de Tranche (`Prompt N+1`), fin d'Étape complète (`Prompt N+2`) et **Audit Global de l'Application** (cumulatif depuis l'origine jusqu'au stade actuel).
> **Principe cardinal — Gabarits généralistes ➔ Prompts d'exécution `100 % clé en main` (Extraction à la génération) :** aucune règle métier, commande technique, norme UI ni détail de stack n'est codé en dur dans ce gabarit. Toutes les spécificités applicables sont **extraites une seule fois lors de la génération (ou de la passe courte d'instanciation `4.0`)** depuis les règles, la carte d'architecture, l'historique et les spécifications actives du projet, puis **inscrites directement en clair** dans chaque micro-prompt d'exécution (emplacements `<...>`). Les chats d'exécution `Neon` démarrent ainsi à contexte minimal (`/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`, rapport temporaire et fichiers cibles — sans relire les gros fichiers de règles ni d'annexes), avec un **filet de sécurité rapide par Tables des matières uniquement sur le dernier lot d'inspection (`K` / `N+2C` / `AG-3`)** afin de détecter toute règle ajoutée après génération.

---

## Table des matières

- **1. Protocole Commun en 6 Étapes (`100 % Neon`), Découpage Free Tier & Extraction à la Génération** — *`[Transversal]` Portée : matrice des 3 types d'audit, règles de découpage Free Tier (`1` micro-prompt = `1` chat vierge `Neon`, séparation Inspection vs Assainissement, cadence `2–3` micro-prompts/jour), grille d'extraction unique à la génération (`1.0`), filet de sécurité Tables des matières et déroulement en 6 étapes*
- **2. Modèle canonique `Prompt N+1` (Audit découpé clé en main de fin de Tranche `[Neon]`)** — *Portée : micro-prompts d'inspection `N+1A..N+1K` et d'assainissement/capitalisation `N+1Z` à instancier 100 % clé en main dans `/regles-evolutions/PROMPTS_ACTIFS.md` dès `N >= 2` prompts (ou prompt unique critique)*
- **3. Modèle canonique `Prompt N+2` (Audit Transversal découpé clé en main de fin d'Étape `[Neon]`)** — *Portée : découpage transversal `N+2A..N+2C` (inspection + recette production tous modes + doc/dettes) et `N+2D` (assainissement/capitalisation) à instancier 100 % clé en main dans `/regles-evolutions/PROMPTS_ACTIFS.md`*
- **4. Modèle canonique `Audit Global de l'Application` (Cumulatif Origine ➔ Stade actuel `[Neon]`)** — *Portée : courte passe d'instanciation `4.0` générant les `4` micro-prompts `100 % clé en main` (`AG-1`, `AG-2`, `AG-3`, `AG-4`) dans `/regles-evolutions/Audit_Global_Prompts.md` (sans toucher `/regles-evolutions/PROMPTS_ACTIFS.md`), couvrant les `7` axes cumulatifs*

---

## 1. Protocole Commun en 6 Étapes (`100 % Neon`), Découpage Free Tier & Extraction à la Génération

### 1.1. Règles obligatoires de découpage Free Tier & Livraison `100 % clé en main`
Tout audit applique la **même discipline Free Tier** que les prompts de développement (`METHODOLOGIE_EVOLUTION.md §2.8 & §3.1`) afin d'éviter la saturation de contexte, la compaction et l'épuisement du quota quotidien :
- **Extraction unique à la génération (`0` renvoi paresseux à l'exécution) :** le rédacteur de prompts lit les documents de gouvernance une seule fois (Profil 2) et remplit **intégralement** chaque emplacement `<...>` (commandes exactes bornées avec timeouts, plafonds chiffrés, règles d'architecture/sécurité/données/UI/tests négatifs exactes, scénarios concrets de recette interactive et liste précise des fichiers du lot). Chaque micro-prompt produit est **autonome et 100 % clé en main**.
- **Filet de sécurité léger anti-dérive :** seul le **dernier lot d'inspection (`K`, `N+2C`, `AG-3`)** parcourt rapidement les `## Table des matières` des fichiers de règles afin de repérer une règle éventuellement ajoutée ou modifiée entre la génération et l'exécution *(sans relecture intégrale hors exception constatée)*.
- **Séparation systématique Inspection vs Assainissement :** les phases d'**Inspection lecture seule + Synthèse + Porte d'arrêt (`Étapes 1–4`)** et d'**Assainissement + Consolidation + Capitalisation (`Étapes 5–6`)** s'exécutent **toujours dans des chats vierges `Neon` distincts** (jamais dans un chat d'inspection déjà chargé).
- **Découpage de l'Inspection lecture seule par lots bornés (`A..K`) :** chaque micro-prompt d'inspection couvre un sous-périmètre restreint (`<= 8–10` fichiers ou `1–2` compartiments/axes) et alimente **incrémentalement le même fichier de rapport temporaire** (`STATUT: EN_COURS_AUDIT — Lot X/K` ➔ sauvegarde/commit entre chaque chat). Seul le dernier lot (`K`) réalise la synthèse globale, les propositions (`Option A/B/C/D`, incluant une proposition de découpage d'assainissement si `> 5–6` fichiers), bascule le rapport à **`STATUT: EN ATTENTE D'ARBITRAGE`** et **STOPPE à la Porte d'arrêt Arbitrage**.
- **Découpage de l'Assainissement (`Z` en `1..M` micro-passes) & Étape 6 Capitalisation :** après arbitrage explicite, l'assainissement est exécuté en **micro-passes courtes (`<= 5–6` fichiers / `1–2` compartiments par chat vierge `Neon`)**. L'**Étape 6 (Capitalisation généraliste)** clôture le dernier micro-prompt d'assainissement *(bascule facultative en mini-chat vierge `Neon` uniquement si l'assainissement a été très lourd)*.
- **Cadence Free Tier prudente :** planifier au maximum **`2` à `3` micro-prompts d'audit `[Neon]` par jour** dans `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md` (`1` micro-prompt = `1` nouveau chat vierge `Neon` après sauvegarde).

| Type d'audit | Découpage Free Tier clé en main *(1 micro-prompt = 1 chat vierge `Neon`)* | Support des prompts générés | Rapport temporaire unique *(supprimé après consolidation `HISTORIQUE`)* |
| :--- | :--- | :--- | :--- |
| **Type 1 — `Prompt N+1`** *(fin de Tranche)* | *Tranche légère (`<= 6` fichiers, `1` compartiment, sans recette UI lourde) :* `N+1A` (Inspection + Arbitrage) + `N+1B` (Assainissement).<br>*Tranche standard (`> 6` fichiers ou multi-compartiments / UI) :* `2` à `3` lots Inspection (`N+1A..N+1C`) + `1..M` Assainissement (`N+1D`). | `/regles-evolutions/PROMPTS_ACTIFS.md` *(instanciés en `Phase 8`)* | `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` |
| **Type 2 — `Prompt N+2`** *(Transversal de fin d'Étape)* | `3` lots Inspection transversale (`N+2A`, `N+2B`, `N+2C` + Arbitrage) + `1..M` Assainissement (`N+2D`). | `/regles-evolutions/PROMPTS_ACTIFS.md` *(instanciés en `Phase 8` finale d'Étape)* | `/regles-evolutions/Audit_Etat_Situation_Etape_<ID_ETAPE>.md` |
| **Type 3 — `Audit Global`** *(Origine ➔ Stade actuel)* | Passe courte d'instanciation `4.0` ➔ `3` lots Inspection cumulative (`AG-1`, `AG-2`, `AG-3` + Arbitrage ; extensible à `5–6` lots d'1 axe si base très grande) + `1..M` Assainissement (`AG-4`). | `/regles-evolutions/Audit_Global_Prompts.md` *(hors `/regles-evolutions/PROMPTS_ACTIFS.md`, supprimé en clôture Étape 5)* | `/regles-evolutions/Audit_Global_Application_<STADE>.md` |

**Attribution modèle exclusive :** pour les `3` types, l'instanciation et tous les micro-prompts d'inspection (`Étapes 1–4`), d'assainissement (`Étape 5`) et de capitalisation (`Étape 6`) sont **toujours exécutés par `Neon`** *(nouveau chat vierge obligatoire)*.

### 1.2. Checklist d'extraction unique à la génération (`Sous-étape 1.0`)
Avant d'écrire les micro-prompts d'audit (`Phase 8` ou passe `4.0`), le générateur extrait depuis les règles et documentations actives du projet (`/regles-evolutions/REGLES_PROJET.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, règles de conception, règles UI, plans/annexes actifs et, pour `N+2` / `Audit Global`, `HISTORIQUE_ETAPES_AUDITS.md`) les `6` blocs concrets à injecter en clair dans les micro-prompts :
1. **`<COMMANDES_OFFICIELLES_ET_DISJONCTEURS>` :** suite exacte et ordonnée des commandes de contrôle statique, tests, versionnage, build et garde-fous, encadrées par les disjoncteurs anti-gel et durées maximales du projet ;
2. **`<REGLES_ARCHITECTURE_ET_PLAFONDS>` :** couches/compartiments autorisés, interdictions d'import, plafonds chiffrés (lignes/octets/complexité des modules, marge restante sur les documents plafonnés), diminution progressive des éventuelles exceptions de dette technique (cliquet descendant), budgets de poids/mémoire et dettes ciblées à solder ;
3. **`<INVARIANTS_DONNEES_SECURITE>` :** persistance, schéma/migrations, rétrocompatibilité, contrôle d'accès, permissions, modes restreints, chiffrement/isolation et confidentialité ;
4. **`<INVARIANTS_UI_ACCESSIBILITE_I18N>` :** design tokens, vocabulaire, internationalisation, accessibilité clavier/écran, impression, hors-ligne et cycle de vie DOM/ressources ;
5. **`<EXIGENCES_TESTS_ET_RECETTE>` :** tests négatifs obligatoires, coutures réelles sans mock, et scénarios exacts de recette interactive (formats d'écran, modes cibles, contrôles console/réseau) ;
6. **`<DOCUMENTS_CLOTURE_A_SYNCHRONISER>` :** liste exacte des fichiers de pilotage, carte d'architecture, plan actif et registre historique à mettre à jour à l'Étape 5.

### 1.3. Déroulement strict en 6 étapes obligatoires (réparti sur les micro-prompts)

1. **Étape 1 — Audit complet en lecture seule (micro-prompts clé en main `A..K`) :** le Lot `1` exécute la batterie mécanique exacte inscrite dans le prompt et inspecte son sous-périmètre contre la grille clé en main fournie ; les lots intermédiaires inspectent chacun leur sous-périmètre strict ; le dernier lot (`K`) réalise la recette interactive/production, le **contrôle par exception (`Règles & Décisions ➔ Code` avec filet de sécurité rapide par Tables des matières)** et la consolidation de tous les constats (`P0`/`P1`/`P2`/`D` ou `✅ 0 écart`). **Interdiction absolue de modifier tout fichier applicatif durant les lots d'inspection.**
2. **Étape 2 — Sauvegarde incrémentale & réutilisable en chat vierge :** chaque lot crée ou complète le rapport temporaire unique *(avec `## Table des matières` enrichie obligatoire, statut `EN_COURS_AUDIT — Lot X/K` puis `EN ATTENTE D'ARBITRAGE` au dernier lot, constats stables `P0.x`/`P1.x`/`P2.x`/`D.x`)*, affiche une synthèse brève du lot et fournit un message de commit prêt à copier avant le chat suivant.
3. **Étape 3 — Propositions (en clôture du dernier lot d'inspection `K`) :** regrouper l'ensemble des constats des lots `1..K` par priorité (`P0`, `P1`, `P2`, `D`) en options claires (*Option A complète*, *Option B critique `P0` / sécurité-données*, *Option C à la carte par IDs*, *Option D report différé*), en précisant le **découpage recommandé en micro-passes d'assainissement (`<= 5–6` fichiers par chat vierge `Neon`)** et tout arbitrage technique nécessaire.
4. **Étape 4 — Arbitrage et validation (porte d'arrêt obligatoire en fin de lot `K`) :** soumettre ces propositions au développeur et **STOPPER sans modifier la moindre ligne de code applicatif avant son accord explicite**.
5. **Étape 5 — Implémentation `Neon` en micro-passes dédiées (`Z`, nouveau(x) chat(s) vierge(s) après arbitrage) :**
   - Appliquer le périmètre arbitré en **`1` à `M` micro-passes chirurgicales courtes (`<= 5–6` fichiers / `1–2` compartiments chacune, avec suivi `/regles-evolutions/ETAT_REPRISE.md` si `M > 1` et commit entre chaque passe)** + tests `P0`/`P1`.
   - Sur la dernière micro-passe : ré-exécuter les commandes exactes de validation, build et garde-fous sur le livrable de production *(plus recette interactive si UI/câblage modifié)*, **consolider la fiche de clôture** *(périmètre, arbitrages, `P0`–`P2` corrigés, mise à jour du registre des points reportés et métriques)* dans `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md`, **supprimer le rapport temporaire d'audit** *(et `/regles-evolutions/Audit_Global_Prompts.md` pour un Audit Global — tous deux restant archivés dans l'historique du dépôt)*, resynchroniser les documents de clôture listés dans le prompt et `/regles-evolutions/ETAT_REPRISE.md` (`INACTIF`), puis livrer le compte-rendu normé (`/regles-evolutions/REGLES_PROJET.md §4`) + message de commit — **sans incrémenter `APP_VERSION` sauf demande explicite**.
6. **Étape 6 — Capitalisation généraliste des leçons vers les règles & garde-fous (porte d'arrêt obligatoire, 100 % `Neon`) :**
   - En clôture du dernier micro-prompt d'assainissement *(ou en mini-chat vierge `Neon` dédié si l'assainissement a été très lourd)*, analyser les causes racines réellement rencontrées pour déterminer s'il manque un principe général empêchant la réapparition de la même **classe d'erreur** sur la suite du projet *(jamais un détail ponctuel propre à un seul fichier ou composant)*.
   - Appliquer la **hiérarchie anti-gonflement** : **(1)** proposer en priorité un **détecteur mécanique + auto-test** dans la suite de garde-fous automatisés du projet si la classe d'erreur est vérifiable mécaniquement ; **(2)** sinon, formuler `1` à `3` phrases normatives généralistes ciblant le seul fichier canonique compétent (*Test des 3 OUI*, source unique, respect des plafonds documentaires et synchro éventuelle de `/regles-evolutions/MEMO_EXECUTION_COURTE.md`).
   - Soumettre ces propositions motivées au développeur (ou confirmer explicitement `✅ 0 ajustement de règle nécessaire`) et **STOPPER sans modifier aucun fichier de règles avant son accord explicite (`/regles-evolutions/REGLES_PROJET.md §2.0`)**.

---

## 2. Modèle canonique `Prompt N+1` (Audit découpé clé en main de fin de Tranche `[Neon]`)

À instancier **100 % clé en main** dans `/regles-evolutions/PROMPTS_ACTIFS.md` en respectant le **seuillage Free Tier (`§1.1`)** et l'extraction unique (`§1.2`) :
- *Tranche légère (`<= 6` fichiers, `1` compartiment, sans recette UI lourde) :* fusionner `N+1A` et `N+1K` en un seul micro-prompt d'inspection (`N+1A`), suivi de `N+1B` (Assainissement & Capitalisation).
- *Tranche standard (`> 6` fichiers ou multi-compartiments / UI) :* instancier `K = 2` ou `3` micro-prompts d'inspection (`N+1A` … `N+1K`) + `1` micro-prompt d'assainissement/capitalisation (`N+1Z`).

Chaque micro-prompt est encapsulé dans un **bloc brut à quatre accents graves (` ```` `) sans nom de langage**, séparé par `---`, **tous les marqueurs `<...>` remplis concrètement** (zéro renvoi paresseux aux annexes), titre repris à l'identique en 1ʳᵉ ligne.

### 2.1. Lots d'inspection intermédiaires (`Prompt <N+1>A` … `<N+1><K-1>`)

````
Prompt <N+1><LETTRE_LOT> : Audit lecture seule (Lot <X>/<K> — <DOMAINE_LOT>) de <NOM_SERIE> [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit lecture seule borné (100 % clé en main) — Lot <X>/<K> de <NOM_SERIE> (<PERIMETRE_LOT>)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Réaliser exclusivement le Lot <X>/<K> de l'audit en lecture seule de <NOM_SERIE> à partir de la grille de contrôle clé en main ci-dessous, puis enregistrer (ou compléter) le rapport temporaire `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` sans modifier le moindre fichier applicatif.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ — PROMPT CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Si `<X> > 1`, lire `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` (constats des lots précédents).
▸ Inspecter uniquement les fichiers applicatifs et tests de ce lot : <LISTE_FICHIERS_LOT>.
▸ Zéro relecture d'annexes ou de gros fichiers de règles requise (tous les invariants utiles du lot sont listés ci-dessous).

GRILLE DE CONTRÔLE CLÉ EN MAIN DU LOT <X>/<K>
▸ Commandes mécaniques officielles (SI LOT 1 UNIQUEMENT, dans cet ordre exact, sous disjoncteurs anti-gel) :
  <COMMANDES_OFFICIELLES_ET_DISJONCTEURS>
▸ Points de contrôle précis du lot (architecture, plafonds chiffrés, invariants métier/données/sécurité/UI, coutures et tests négatifs) :
  <GRILLE_INVARIANTS_LOT>

TRAVAIL DEMANDÉ (LECTURE SEULE STRICTEMENT)
1. CONTRÔLES MÉCANIQUES (SI LOT 1 UNIQUEMENT) : exécuter les commandes listées ci-dessus dans l'ordre exact et consigner toutes les métriques obtenues (dont la liste des modules proches des plafonds).
2. INSPECTION DU LOT <X>/<K> : contrôler sans complaisance tous les fichiers listés contre la grille clé en main ci-dessus (bogues, coutures, cas limites, tests négatifs et écarts).
3. INTERDICTION ABSOLUE : ne modifier aucun fichier applicatif (code source, interface, tests, ressources, configuration).
4. SAUVEGARDE INCRÉMENTALE : créer (si Lot 1) ou compléter (si Lot > 1) `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` avec `## Table des matières` enrichie, statut `EN_COURS_AUDIT — Lot <X>/<K>`, bilan des éléments audités du lot et constats numérotés (`P0.x`/`P1.x`/`P2.x`/`D.x`).
5. CLÔTURE DU LOT : afficher une synthèse courte du Lot <X>/<K> et fournir un message de commit prêt à copier avant ouverture du chat vierge suivant (`Prompt <N+1><LETTRE_SUIVANTE>`).
````

### 2.2. Dernier lot d'inspection (`Prompt <N+1><K>` — Recette, Filet Règles, Synthèse & Porte d'arrêt)

````
Prompt <N+1><K> : Audit lecture seule (Lot <K>/<K> — Recette, Contrôle Règles & Propositions) de <NOM_SERIE> [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Clôture d'inspection clé en main de <NOM_SERIE> (recette interactive si UI/câblage, filet Tables des matières, synthèse globale & Porte d'arrêt Arbitrage)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Clôturer l'inspection en lecture seule de <NOM_SERIE> (recette interactive concrète, contrôle documentaire et filet de sécurité par exception), consolider tous les constats des lots 1 à <K> dans le rapport temporaire, soumettre les options d'arbitrage et STOPPER avant toute écriture de code.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ + FILET TABLES DES MATIÈRES)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` et intégralement `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` (si `<K> > 1`).
▸ Inspecter les seuls fichiers finaux ciblés par ce lot : <LISTE_FICHIERS_FINAUX_LOT>.
▸ Filet de sécurité anti-dérive (rapide, sans lecture intégrale) : parcourir uniquement les `## Table des matières` des fichiers de règles du projet et n'ouvrir une section ciblée que si un sujet neuf/modifié après génération semble concerner <NOM_SERIE>.

GRILLE DE CONTRÔLE CLÉ EN MAIN DU LOT <K>/<K>
▸ Si `<K> = 1`, commandes mécaniques officielles : <COMMANDES_OFFICIELLES_ET_DISJONCTEURS>
▸ Recette interactive & contrôles finaux attendus : <SCENARIO_RECETTE_INTERACTIVE_ET_CONTROLES_FINAUX>
▸ Documents à contrôler en cohérence : <LISTE_DOCUMENTS_COHERENCE>

DÉROULEMENT (ÉTAPES 1 À 4 — LECTURE SEULE STRICTEMENT)
1. CONTRÔLES FINAUX D'INSPECTION :
   • Si `<K> = 1`, exécuter les commandes mécaniques et inspecter `<LISTE_FICHIERS_FINAUX_LOT>`.
   • Exécuter la recette interactive concrète décrite ci-dessus (sous disjoncteurs anti-gel, nettoyage avant/après, `0` erreur console/runtime).
   • Contrôle par exception (`Règles & Décisions ➔ Code` via le filet Tables des matières) + cohérence des documents listés : consigner uniquement les écarts constatés ou `✅ 0 écart`.
   • INTERDICTION de modifier tout fichier applicatif durant l'audit.
2. CONSOLIDATION DU RAPPORT & SYNTHÈSE (ÉTAPE 2) :
   • Finaliser `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` : statut `EN ATTENTE D'ARBITRAGE`, `## Table des matières` enrichie, synthèse complète `Prompts 1..N`, liste unifiée et dédoublonnée des constats (`P0.x`/`P1.x`/`P2.x`/`D.x` avec risque et piste corrective) et proposition de découpage de l'assainissement en micro-passes courtes (`<= 5–6` fichiers par chat vierge `Neon`).
   • Afficher une synthèse claire + un message de commit prêt à copier pour sécuriser le rapport d'audit.
3. PROPOSITIONS D'ARBITRAGE (ÉTAPE 3) :
   • Regrouper les corrections/améliorations en options claires : Option A (complète), Option B (critique `P0` + tests majeurs), Option C (à la carte par IDs), Option D (report différé). Signaler tout arbitrage technique nécessaire.
4. PORTE D'ARRÊT OBLIGATOIRE (ÉTAPE 4) :
   • STOPPER ICI : attendre mon accord explicite sur l'option et le découpage retenus. L'implémentation aura lieu uniquement dans le(s) nouveau(x) chat(s) vierge(s) `Neon` du `Prompt <N+1><Z>`.
````

### 2.3. Assainissement validé, Consolidation & Capitalisation (`Prompt <N+1><Z>`, en `1..M` micro-passes)

````
Prompt <N+1><Z> : Assainissement validé, Consolidation Historique & Capitalisation de <NOM_SERIE> [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire après arbitrage de Prompt <N+1><K>)
PÉRIMÈTRE : Implémentation des corrections arbitrées (en micro-passes <= 5–6 fichiers), clôture de <NOM_SERIE> et Étape 6 Capitalisation
VERSIONNAGE : Ne pas incrémenter APP_VERSION sauf demande explicite (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Appliquer les corrections validées suite à mon arbitrage sur `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` (arbitrage retenu : <COLLER_ARBITRAGE_RETENU>), valider l'ensemble sur le livrable de production, consolider la clôture dans l'historique puis exécuter l'Étape 6 de capitalisation généraliste.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ — PROMPT CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` et `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md`.
▸ Ouvrir uniquement les fichiers applicatifs et tests ciblés par les IDs arbitrés.

COMMANDES & CLÔTURE CLÉ EN MAIN
▸ Commandes de validation finale (dans cet ordre exact, sous disjoncteurs anti-gel) :
  <COMMANDES_OFFICIELLES_ET_DISJONCTEURS>
▸ Documents à synchroniser en clôture : <DOCUMENTS_CLOTURE_A_SYNCHRONISER>

DÉROULEMENT (ÉTAPES 5 ET 6 — 100 % NEON)
1. EXÉCUTION EN MICRO-PASSES FREE TIER (ÉTAPE 5) :
   • Si le périmètre arbitré dépasse 5–6 fichiers ou 2 compartiments, le découper explicitement en micro-passes courtes (`Passe 1/M .. M/M`, `<= 5–6` fichiers chacune), consigner l'avancement dans `/regles-evolutions/ETAT_REPRISE.md` (`STATUT: EN_COURS`), livrer un commit intermédiaire et me rendre la main pour lancer la passe suivante dans un nouveau chat vierge `Neon`.
   • Appliquer les correctifs et améliorations validés en respectant strictement l'architecture, les plafonds et les invariants du projet, et ajouter les tests `P0`/`P1` correspondants.
2. VALIDATION FINALE & CLÔTURE (SUR LA DERNIÈRE PASSE) :
   • Exécuter les commandes de validation finale listées ci-dessus (+ recette interactive si UI/câblage modifié).
   • Consolider la fiche de clôture de <NOM_SERIE> (périmètre livré, arbitrages, `P0`–`P2` corrigés, mise à jour du registre des points reportés/dettes et métriques) dans `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md`.
   • Supprimer le fichier temporaire `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` (déjà archivé dans le dépôt à l'Étape 2).
   • Resynchroniser tous les documents de clôture listés ci-dessus et `/regles-evolutions/ETAT_REPRISE.md` (`INACTIF`), puis livrer le compte-rendu normé (`/regles-evolutions/REGLES_PROJET.md §4`) + message de commit (sans incrémenter `APP_VERSION` sauf demande explicite).
3. CAPITALISATION GÉNÉRALISTE VERS LES RÈGLES & GARDE-FOUS (ÉTAPE 6 — PORTE D'ARRÊT OBLIGATOIRE) :
   • À partir des causes racines réellement rencontrées (ou proposer un mini-chat vierge `Neon` dédié si cette passe a été très chargée), analyser s'il manque un principe général empêchant la réapparition de la même classe d'erreur (jamais un détail ponctuel propre à un seul fichier).
   • Appliquer la hiérarchie anti-gonflement : (1) détecteur mécanique + auto-test dans la suite de garde-fous automatisés du projet en priorité ; (2) sinon 1 à 3 phrases normatives généralistes ciblant le seul fichier canonique compétent (« Test des 3 OUI », source unique, plafonds documentaires et synchro éventuelle de `/regles-evolutions/MEMO_EXECUTION_COURTE.md`).
   • Soumettre ces propositions motivées à mon arbitrage (ou confirmer `✅ 0 ajustement de règle nécessaire`) et STOPPER sans modifier aucun fichier de règles avant mon accord explicite (`/regles-evolutions/REGLES_PROJET.md §2.0`).
````

---

## 3. Modèle canonique `Prompt N+2` (Audit Transversal découpé clé en main de fin d'Étape `[Neon]`)

À ajouter **systématiquement après le `Prompt N+1`** dès que `/regles-evolutions/PROMPTS_ACTIFS.md` porte sur la **dernière Tranche clôturant une grande Étape ou un grand Jalon multi-tranches**, sous forme de **`4` micro-prompts Free Tier `100 % clé en main`** (`1` micro-prompt = `1` nouveau chat vierge `Neon`, planifiés à raison de `2–3` micro-prompts/jour max dans `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`), utilisant le rapport temporaire unique `/regles-evolutions/Audit_Etat_Situation_Etape_<ID_ETAPE>.md` :

- **`Prompt N+2A` `[Neon]` (Inspection Transversale — Lot 1/3 : Outillage, Architecture & Données) :** instancier `§2.1` en y inscrivant en clair les commandes complètes, les plafonds/budgets de l'Étape et tous les invariants données/persistance/migrations/rétrocompatibilité à contrôler sur les tranches `T1..Tk` (`EN_COURS_AUDIT — Lot 1/3`).
- **`Prompt N+2B` `[Neon]` (Inspection Transversale — Lot 2/3 : Sécurité, UI/Accessibilité/i18n & Coutures inter-tranches) :** instancier `§2.1` en y inscrivant en clair la liste des coutures inter-tranches `T1..Tk`, les invariants sécurité/permissions/confidentialité et la grille UI/accessibilité/i18n exacte (`EN_COURS_AUDIT — Lot 2/3`).
- **`Prompt N+2C` `[Neon]` (Inspection Transversale — Lot 3/3 : Recette production tous modes, Doc/Dettes, Synthèse & Porte d'arrêt) :** instancier `§2.2` en y inscrivant en clair les scénarios de **recette interactive sur le livrable de production couvrant tous les modes cibles**, la revue du registre des points reportés de `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md`, le filet de sécurité Tables des matières `Règles & Décisions ➔ Code`, la cohérence documentaire globale avant l'Étape suivante, la synthèse consolidée + options `A/B/C/D` et la **Porte d'arrêt Arbitrage** (`EN ATTENTE D'ARBITRAGE`).
- **`Prompt N+2D` `[Neon]` (Assainissement validé en `1..M` micro-passes, Consolidation d'Étape & Étape 6 Capitalisation) :** instancier `§2.3` en y inscrivant en clair les commandes de validation finale et la liste des documents de clôture d'Étape (nouveau(x) chat(s) vierge(s) `Neon`, `<= 5–6` fichiers par passe, consolidation finale de l'Étape dans `HISTORIQUE_ETAPES_AUDITS.md`, suppression du rapport temporaire et capitalisation généraliste sur l'ensemble des leçons de l'Étape).

---

## 4. Modèle canonique `Audit Global de l'Application` (Cumulatif Origine ➔ Stade actuel `[Neon]`)

Ce **3ᵉ type d'audit** est **autonome et ne modifie jamais `/regles-evolutions/PROMPTS_ACTIFS.md` ni `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`**. Pour conserver ce gabarit 100 % généraliste tout en garantissant des micro-prompts d'exécution **100 % clé en main**, son lancement suit `2` temps :
1. **Passe courte d'instanciation `4.0` (`1` chat vierge `Neon` en lecture seule ➔ crée `/regles-evolutions/Audit_Global_Prompts.md`)** : extrait une seule fois les règles, commandes, plafonds, invariants et points ouverts du projet, puis génère dans `/regles-evolutions/Audit_Global_Prompts.md` les `4` micro-prompts **100 % clé en main** (`AG-1`, `AG-2`, `AG-3`, `AG-4`, ou `5–6` lots d'inspection si base très volumineuse) basés sur les modèles `§4.1`–`§4.4` ci-dessous.
2. **Exécution Free Tier (`AG-1` ➔ `AG-2` ➔ `AG-3` ➔ Arbitrage ➔ `AG-4` en `1..M` passes)** : chaque micro-prompt est copié-collé depuis `/regles-evolutions/Audit_Global_Prompts.md` dans un **nouveau chat vierge `Neon`** (cadence conseillée : `2–3` micro-prompts/jour max, commit entre chaque lot). À la clôture de `AG-4`, `/regles-evolutions/Audit_Global_Prompts.md` et le rapport temporaire sont supprimés *(tous deux archivés dans l'historique du dépôt)*.

### 4.0. Prompt d'amorçage — Génération clé en main de `/regles-evolutions/Audit_Global_Prompts.md` `[Neon]`

````
Audit Global de l'Application (AG-0 — Préparation clé en main) : Origine ➔ <STADE_ACTUEL> [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Génération des 4 micro-prompts clé en main (AG-1 à AG-4) dans `/regles-evolutions/Audit_Global_Prompts.md` — zéro modification applicative, zéro touche à `/regles-evolutions/PROMPTS_ACTIFS.md`
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Extraire en une seule passe toutes les spécificités actives du projet (commandes bornées, plafonds, architecture, données/sécurité, UI/accessibilité/i18n, recette production état vierge et registre des dettes) afin de générer dans `/regles-evolutions/Audit_Global_Prompts.md` les 4 micro-prompts 100 % clé en main (`AG-1`, `AG-2`, `AG-3`, `AG-4`) prêts à copier-coller.

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 2)
▸ Lire `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md` et `/regles-evolutions/GABARITS_AUDITS.md` (§1.2 et §4).
▸ Lire `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md` (notamment le registre des points reportés) et les Tables des matières / sections clés des règles de conception, des règles UI et du plan actif.
▸ Ne modifier aucun fichier applicatif, ni `/regles-evolutions/PROMPTS_ACTIFS.md`, ni `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`.

TRAVAIL DEMANDÉ
1. Appliquer la checklist d'extraction `§1.2` de `GABARITS_AUDITS.md`.
2. Créer `/regles-evolutions/Audit_Global_Prompts.md` (formatage Obsidian à 4 accents graves, séparés par `---`, 1ʳᵉ ligne reprenant le titre à l'identique) en instanciant `§4.1` (`AG-1`), `§4.2` (`AG-2`), `§4.3` (`AG-3`) et `§4.4` (`AG-4`) avec 100 % des emplacements `<...>` remplis concrètement (aucun renvoi paresseux aux annexes dans les prompts générés). Si la base est très volumineuse, proposer de scinder `AG-1..AG-3` à raison d'1 axe par chat.
3. Livrer une synthèse courte + le calendrier Free Tier conseillé (`2–3` micro-prompts `[Neon]`/j max) + un message de commit prêt à copier, puis STOPPER.
````

### 4.1. Modèle `AG-1` — Lot `1/3` : Outillage, Traçabilité, Dettes & Architecture

````
Audit Global de l'Application (AG-1 — Lot 1/3 : Outillage, Traçabilité, Dettes & Architecture) : Origine ➔ <STADE_ACTUEL> [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit global cumulatif clé en main (Origine ➔ <STADE_ACTUEL>) — Lot 1/3 (Vague 0 + Axes A & B) — hors `/regles-evolutions/PROMPTS_ACTIFS.md`
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Lancer l'Audit Global en lecture seule sur la Vague 0 (batterie mécanique & métriques globales), l'Axe A (Traçabilité depuis l'origine & registre des dettes) et l'Axe B (Intégrité architecturale, code mort & dépendances), puis créer le rapport temporaire `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md`.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ — PROMPT CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` et `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md`.
▸ Inspecter les fichiers racine de configuration, dépendances, build et déploiement listés ci-dessous : <LISTE_FICHIERS_CONFIG_ET_BUILD>.
▸ Ne modifier aucun fichier applicatif, ni `/regles-evolutions/PROMPTS_ACTIFS.md`, ni `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`.

GRILLE DE CONTRÔLE CLÉ EN MAIN (LOT 1/3)
▸ Commandes mécaniques officielles (dans cet ordre exact, sous disjoncteurs anti-gel) :
  <COMMANDES_OFFICIELLES_ET_DISJONCTEURS>
▸ Règles d'architecture, plafonds chiffrés, budgets & points du registre des dettes à vérifier :
  <REGLES_ARCHITECTURE_PLAFONDS_ET_DETTES>

TRAVAIL DEMANDÉ (LECTURE SEULE STRICTEMENT)
1. VAGUE 0 — OUTILLAGE MÉCANIQUE & MÉTRIQUES GLOBALES : exécuter les commandes listées ci-dessus et relever toutes les métriques attendues (volumétrie, ratios architecturaux, liste des modules proches des plafonds préventifs/durs, marge restante des documents de gouvernance plafonnés, état des exceptions de dette technique restantes, poids et découpage du livrable).
2. AXE A (TRAÇABILITÉ & REGISTRE DES DETTES) : vérifier la non-régression des étapes/tranches clôturées dans `HISTORIQUE_ETAPES_AUDITS.md` et statuer ligne par ligne sur chaque point ouvert du registre (`Soldé ✅`, `À traiter maintenant P0/P1`, `Différé assumé justifié` ou `Recette terrain requise`).
3. AXE B (INTÉGRITÉ ARCHITECTURALE, DETTE & CODE MORT) : contrôler l'étanchéité des couches et interdictions d'import listées ci-dessus, détecter les fichiers/exports/types/styles/clés de traduction morts ou orphelins, et auditer toutes les dépendances déclarées (paquets dormants, superflus ou chargés trop tôt).
4. SAUVEGARDE INCRÉMENTALE : créer `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md` (`## Table des matières` enrichie obligatoire, statut `EN_COURS_AUDIT — Lot 1/3`, périmètre `Origine ➔ <STADE_ACTUEL>`, métriques Vague 0, bilan Axe A + tableau complet du registre des dettes, bilan Axe B et constats `P0.x`/`P1.x`/`P2.x`/`D.x`).
5. CLÔTURE DU LOT : afficher une synthèse brève du Lot 1/3 + un message de commit prêt à copier avant lancement de `AG-2` dans un nouveau chat vierge `Neon`.
````

### 4.2. Modèle `AG-2` — Lot `2/3` : Axes C & D (Données, Sécurité & Résilience)

````
Audit Global de l'Application (AG-2 — Lot 2/3 : Données, Migrations, Sécurité & Résilience) : Origine ➔ <STADE_ACTUEL> [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit global cumulatif clé en main (Origine ➔ <STADE_ACTUEL>) — Lot 2/3 (Axes C & D) — hors `/regles-evolutions/PROMPTS_ACTIFS.md`
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Poursuivre l'Audit Global en lecture seule sur les Axes C (Données, persistance, migrations & rétrocompatibilité cumulée) et D (Sécurité, vie privée & résilience transverse) à partir de la grille clé en main ci-dessous, puis compléter `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md`.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ — PROMPT CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` et `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md`.
▸ Inspecter les modules de données, stockage, migrations, autorisations, calculs critiques et résilience listés ci-dessous : <LISTE_FICHIERS_AXES_C_D>.
▸ Ne modifier aucun fichier applicatif, ni `/regles-evolutions/PROMPTS_ACTIFS.md`, ni `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`.

GRILLE DE CONTRÔLE CLÉ EN MAIN (AXES C & D)
▸ Invariants données, stockage, migrations, synchronisation & rétrocompatibilité :
  <INVARIANTS_AXE_C>
▸ Invariants sécurité, permissions, modes restreints, vie privée & résilience :
  <INVARIANTS_AXE_D>

TRAVAIL DEMANDÉ (LECTURE SEULE STRICTEMENT)
1. AXE C (DONNÉES, PERSISTANCE, MIGRATIONS & RÉTROCOMPATIBILITÉ CUMULÉE) : vérifier de bout en bout chaque invariant de stockage, migration, rétrocompatibilité, intégrité/synchronisation et étanchéité listé ci-dessus.
2. AXE D (SÉCURITÉ, VIE PRIVÉE & RÉSILIENCE TRANSVERSE) : auditer la surface d'attaque globale, le contrôle exhaustif des autorisations/permissions/modes restreints, la protection des actions destructives, la résilience asynchrone/concurrence et les engagements de confidentialité listés ci-dessus.
3. SAUVEGARDE INCRÉMENTALE : compléter `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md` (statut `EN_COURS_AUDIT — Lot 2/3`, bilans Axes C & D et suite de la numérotation stable `P0.x`/`P1.x`/`P2.x`/`D.x`).
4. CLÔTURE DU LOT : afficher une synthèse brève du Lot 2/3 + un message de commit prêt à copier avant lancement de `AG-3` dans un nouveau chat vierge `Neon`.
````

### 4.3. Modèle `AG-3` — Lot `3/3` : Axes E–G, Recette production état vierge, Synthèse & Porte d'arrêt

````
Audit Global de l'Application (AG-3 — Lot 3/3 : UX, Recette Production, Doc, Synthèse & Arbitrage) : Origine ➔ <STADE_ACTUEL> [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit global cumulatif clé en main (Origine ➔ <STADE_ACTUEL>) — Lot 3/3 (Axes E, F, G + Synthèse consolidée & Porte d'arrêt Arbitrage)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Clôturer l'inspection lecture seule de l'Audit Global (Cohérence UX/accessibilité/i18n + Recette production depuis un état vierge + Cohérence documentaire/gouvernance + Matrice Automatisé vs Terrain), consolider tous les constats `AG-1..AG-3`, soumettre les options d'arbitrage et STOPPER avant toute écriture de code.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ + FILET TABLES DES MATIÈRES)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` et intégralement `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md`.
▸ Filet de sécurité anti-dérive (rapide, sans lecture intégrale) : parcourir uniquement les `## Table des matières` des fichiers de règles du projet et contrôler les documents de suivi listés ci-dessous.
▸ Ne modifier aucun fichier applicatif, ni `/regles-evolutions/PROMPTS_ACTIFS.md`, ni `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`.

GRILLE DE CONTRÔLE CLÉ EN MAIN (AXES E, F & G)
▸ Grille UX, accessibilité, vocabulaire, internationalisation & scénario exact de recette production état vierge (tous modes cibles) :
  <GRILLE_AXE_E_ET_SCENARIO_RECETTE_PRODUCTION>
▸ Documents de gouvernance/suivi/déploiement à contrôler en cohérence (Axe F) :
  <LISTE_DOCUMENTS_AXE_F>
▸ Catégories de contrôles terrain / matériel réel à séparer (Axe G) :
  <CATEGORIES_TERRAIN_AXE_G>

DÉROULEMENT (ÉTAPES 1 À 4 — LECTURE SEULE STRICTEMENT)
1. CONTRÔLES FINAUX (AXES E, F & G) :
   • Axe E : vérifier la cohérence visuelle, ergonomique, terminologique, d'accessibilité et de traduction entre les premiers écrans implémentés et les plus récents. Exécuter la recette interactive bout-en-bout sur le livrable de production décrite ci-dessus (sous disjoncteurs anti-gel, depuis un état vierge jusqu'aux fonctionnalités les plus récentes, `0` erreur console/runtime).
   • Axe F : vérifier l'alignement exact code ⇄ tous les documents de suivi/déploiement/versionnage listés ci-dessus. Contrôle par exception `Règles & Décisions ➔ Code` via le filet Tables des matières (consigner uniquement les écarts constatés ou `✅ 0 écart`).
   • Axe G : produire la matrice explicite « Vérifié automatiquement vs Recette terrain / environnement réel ».
2. CONSOLIDATION DU RAPPORT & SYNTHÈSE (ÉTAPE 2) :
   • Finaliser `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md` : statut `EN ATTENTE D'ARBITRAGE`, `## Table des matières` enrichie, bilans complets Axes A à G, tableau unifié du registre des dettes, matrice Automatisé vs Terrain, liste consolidée et dédoublonnée de tous les constats (`P0.x`/`P1.x`/`P2.x`/`D.x`) et proposition de découpage de `AG-4` en micro-passes courtes (`<= 5–6` fichiers par chat vierge `Neon`).
   • Afficher une synthèse structurée et actionnable + un message de commit prêt à copier pour sécuriser le rapport complet.
3. PROPOSITIONS D'ARBITRAGE (ÉTAPE 3) :
   • Regrouper les corrections/améliorations en options claires : Option A (complète), Option B (critique `P0` + sécurité/données/migrations), Option C (à la carte par IDs), Option D (report différé). Signaler tout choix technique ou nettoyage de dette à arbitrer.
4. PORTE D'ARRÊT OBLIGATOIRE (ÉTAPE 4) :
   • STOPPER ICI : attendre mon accord explicite sur l'option et le découpage retenus. L'implémentation aura lieu uniquement dans le(s) nouveau(x) chat(s) vierge(s) `Neon` de `AG-4`.
````

### 4.4. Modèle `AG-4` — Assainissement validé (`1..M` micro-passes), Consolidation & Capitalisation

````
Audit Global de l'Application (AG-4 — Assainissement validé, Consolidation Historique & Capitalisation) : Origine ➔ <STADE_ACTUEL> [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire après arbitrage de AG-3)
PÉRIMÈTRE : Assainissement arbitré de l'Audit Global (en micro-passes <= 5–6 fichiers), clôture et Étape 6 Capitalisation — hors `/regles-evolutions/PROMPTS_ACTIFS.md`
VERSIONNAGE : Ne pas incrémenter APP_VERSION sauf demande explicite (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Implémenter le périmètre validé suite à mon arbitrage sur `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md` (arbitrage retenu : <COLLER_ARBITRAGE_RETENU>), valider l'ensemble sur le livrable de production, consolider la fiche d'Audit Global dans l'historique puis exécuter l'Étape 6 de capitalisation généraliste.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ — PROMPT CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` et `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md`.
▸ Ouvrir uniquement les fichiers applicatifs et tests ciblés par la micro-passe courante.
▸ Ne pas modifier `/regles-evolutions/PROMPTS_ACTIFS.md` ni `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`.

COMMANDES & CLÔTURE CLÉ EN MAIN
▸ Commandes de validation finale (dans cet ordre exact, sous disjoncteurs anti-gel) :
  <COMMANDES_OFFICIELLES_ET_DISJONCTEURS>
▸ Documents à synchroniser en clôture : <DOCUMENTS_CLOTURE_A_SYNCHRONISER>

DÉROULEMENT (ÉTAPES 5 ET 6 — 100 % NEON)
1. EXÉCUTION EN MICRO-PASSES FREE TIER (ÉTAPE 5) :
   • Si le périmètre arbitré dépasse 5–6 fichiers ou 2 compartiments, le découper explicitement en micro-passes courtes (`AG-4.1 .. AG-4.M`, `<= 5–6` fichiers chacune), consigner l'avancement dans `/regles-evolutions/ETAT_REPRISE.md` (`STATUT: EN_COURS`), livrer un commit intermédiaire et me rendre la main pour lancer la passe suivante dans un nouveau chat vierge `Neon`.
   • Appliquer les correctifs et nettoyages validés en respectant strictement l'architecture, les plafonds et les invariants du projet, et ajouter les tests `P0`/`P1` correspondants.
2. VALIDATION FINALE & CLÔTURE (SUR LA DERNIÈRE PASSE) :
   • Exécuter les commandes de validation finale listées ci-dessus (+ recette interactive production si UI/câblage modifié).
   • Consolider la fiche complète de cet Audit Global (périmètre `Origine ➔ <STADE_ACTUEL>`, arbitrages, `P0`–`P2` corrigés, métriques globales et mise à jour de tous les statuts du registre des points reportés) dans `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md`.
   • Supprimer les fichiers temporaires `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md` et `/regles-evolutions/Audit_Global_Prompts.md` (tous deux archivés dans l'historique du dépôt).
   • Resynchroniser les documents de clôture listés ci-dessus et `/regles-evolutions/ETAT_REPRISE.md` (`INACTIF`), puis livrer le compte-rendu normé (`/regles-evolutions/REGLES_PROJET.md §4`) + message de commit (sans incrémenter `APP_VERSION` sauf demande explicite).
3. CAPITALISATION GÉNÉRALISTE VERS LES RÈGLES & GARDE-FOUS (ÉTAPE 6 — PORTE D'ARRÊT OBLIGATOIRE) :
   • À partir des causes racines réellement rencontrées (ou proposer un mini-chat vierge `Neon` dédié si cette passe a été très chargée), analyser s'il manque un principe général empêchant la réapparition de la même classe d'erreur ou dérive lente sur la suite du développement (jamais un détail ponctuel propre à un seul fichier).
   • Appliquer la hiérarchie anti-gonflement : (1) détecteur mécanique + auto-test dans la suite de garde-fous automatisés du projet en priorité ; (2) sinon 1 à 3 phrases normatives généralistes ciblant le seul fichier canonique compétent (« Test des 3 OUI », source unique, plafonds documentaires et synchro éventuelle de `/regles-evolutions/MEMO_EXECUTION_COURTE.md`).
   • Soumettre ces propositions motivées à mon arbitrage (ou confirmer `✅ 0 ajustement de règle nécessaire`) et STOPPER sans modifier aucun fichier de règles avant mon accord explicite (`/regles-evolutions/REGLES_PROJET.md §2.0`).
````
