# Gabarits Canoniques Universels d'Audit — Prompts Courts Uniques (`N+1`, `N+2` & Audit Global)

> **Source appelée depuis [`/regles-evolutions/REGLES_PROJET.md §1.2`](./REGLES_PROJET.md) et [`/regles-evolutions/METHODOLOGIE_EVOLUTION.md §2.8 & §3.1`](./METHODOLOGIE_EVOLUTION.md).**
> Protocole généraliste en **6 étapes (`100 % Neon`, nouveau chat vierge obligatoire)** à **économie de contexte prioritaire** : chaque audit est déclenché par **1 seul court prompt unique** (`~15–20` l.) renvoyant à ce document, sans pré-générer plusieurs gros prompts d'audit dans `/regles-evolutions/PROMPTS_ACTIFS.md`.

---

## Table des matières

- **1. Protocole Commun en 6 Étapes (`100 % Neon`) & Économie de Contexte** — *`[Transversal]` Portée : matrice des 3 types d'audit, déroulement en 6 étapes, Porte d'arrêt Arbitrage, micro-passes uniquement si nécessaire à l'exécution et Étape 6 Capitalisation*
- **2. Modèle court `Prompt N+1` unique (Fin de Tranche `[Neon]`)** — *Portée : gabarit court unique à insérer en fin de `/regles-evolutions/PROMPTS_ACTIFS.md` dès `N >= 2` prompts ou prompt critique*
- **3. Modèle court `Prompt N+2` unique (Transversal Fin d'Étape `[Neon]`)** — *Portée : gabarit court unique de clôture d'Étape complète à insérer après `Prompt N+1`*
- **4. Modèle court `Audit Global de l'Application` unique (Origine ➔ Stade actuel `[Neon]`)** — *Portée : gabarit autonome lancé à la demande (hors `/regles-evolutions/PROMPTS_ACTIFS.md`), couvrant les `7` axes cumulatifs*

---

## 1. Protocole Commun en 6 Étapes (`100 % Neon`) & Économie de Contexte

| Type d'audit | Déclencheur & Emplacement | Rapport temporaire *(supprimé après consolidation `HISTORIQUE`)* |
| :--- | :--- | :--- |
| **`Prompt N+1` unique** | Fin de Tranche (`N >= 2` prompts ou prompt critique) — dans `/regles-evolutions/PROMPTS_ACTIFS.md` | `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` |
| **`Prompt N+2` unique** | Dernière Tranche clôturant une Étape entière — dans `/regles-evolutions/PROMPTS_ACTIFS.md` | `/regles-evolutions/Audit_Etat_Situation_Etape_<ID_ETAPE>.md` |
| **`Audit Global` unique** | À la demande (Origine ➔ Stade actuel) — hors `/regles-evolutions/PROMPTS_ACTIFS.md` | `/regles-evolutions/Audit_Global_Application_<STADE>.md` |

**Règles transversales (`100 % Neon`, nouveau chat vierge obligatoire) :**
- **Économie de contexte :** lire en Profil 2 ciblé (Tables des matières + seules sections et fichiers concernés par `grep` + fenêtre `StartLine`/`EndLine`). Ne jamais lancer d'audit monolithique saturant : si le périmètre à inspecter ou à corriger dépasse **`6` fichiers** ou risque la compaction, découper **à l'exécution** en micro-passes courtes avec checkpoint `/regles-evolutions/ETAT_REPRISE.md` et commit intermédiaire.
- **6 étapes obligatoires :**
  1. **Étape 1 — Inspection lecture seule :** exécuter la batterie mécanique officielle du projet (commandes bornées `timeout -k 3 <N>s` dans l'ordre strict : contrôle statique `lint` ➔ tests supervisés `scripts/runTestsSafe.mjs` ➔ version ➔ `npm run build` puis **`npm run test:guard` séquentiellement** sur `dist/`, jamais en parallèle d'un build non minifié `compile_applet`), contrôler les fichiers du périmètre contre les invariants actifs (architecture/DAG, plafonds/cliquet descendant, données/sécurité/permissions, UI/accessibilité/i18n, tests négatifs/coutures sans mock), **ne jamais classer une capacité livrée sur la seule présence d'un fichier, d'une clé `i18n` ou d'un test mocké** (vérifier le chemin complet hôte ➔ plugin ➔ moteur ➔ DOM, y compris brique désactivée / hors Carnet `#1`), réaliser la recette navigateur réel si UI/câblage touché (`playwright-cli close-all` avant/après, `0` erreur console, en exerçant outre le cas nominal **au moins `1` état d'erreur en modale ouverte, `1` cycle aller-retour d'état, `1` vrai clic souris dans un conteneur `draggable` et, si `ModalStack` touché, un historique préalable `[PREV_URL, APP_URL]`**) et faire les contrôles par exception : **`Règles & Décisions ➔ Code`**, **`V1 de référence ➔ Code V2`** (avec mise à jour ou référence à [`SUIVI_ECARTS_V1_V2.md`](./SUIVI_ECARTS_V1_V2.md)) et **`Répartition Socle / Briques Zéro Trace / Templates / Carnets`** (`REGLES_CONCEPTION_DEV.md §2 & §4.2`). **Zéro modification applicative durant l'inspection.**
  2. **Étape 2 — Rapport temporaire réutilisable :** créer le rapport temporaire unique (avec `## Table des matières`, statut `EN ATTENTE D'ARBITRAGE`, métriques, constats numérotés `P0.x`/`P1.x`/`P2.x`/`D.x`), afficher une synthèse claire + message de commit prêt à copier.
  3. **Étape 3 — Propositions d'arbitrage :** regrouper les constats en options claires (**Option A** complète, **Option B** critique `P0` / sécurité-données, **Option C** à la carte par IDs, **Option D** report différé) et signaler tout arbitrage technique + découpage éventuel en micro-passes `<= 5–6` fichiers.
  4. **Étape 4 — Porte d'arrêt obligatoire :** **STOPPER** et attendre l'accord explicite avant toute écriture de code applicatif.
  5. **Étape 5 — Assainissement validé & Clôture :** implémenter le périmètre arbitré *(en nouveau chat vierge `Neon` si le chat d'inspection est chargé, et en micro-passes `<= 5–6` fichiers si besoin)* + tests `P0`/`P1` ; ré-exécuter la validation complète (`lint`, tests, version, `build`, garde-fous sur `dist/`, recette navigateur si UI modifiée) ; **exécuter `npm run clean:safe` après la recette navigateur et la vérification `dist/`** ; **consolider la fiche de clôture** et mettre à jour le registre des points reportés dans `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md` ; **supprimer le rapport temporaire** ; resynchroniser `/ARCHITECTURE_MAP.md`, `/regles-evolutions/COCKPIT_PROJET.md` (`§1`), le plan actif et `/regles-evolutions/ETAT_REPRISE.md` (`INACTIF`) ; livrer le compte-rendu normé (`REGLES_PROJET.md §4`) sans incrémenter `APP_VERSION` sauf demande explicite.
  6. **Étape 6 — Capitalisation généraliste (porte d'arrêt obligatoire) :** à partir des causes racines réelles, proposer en priorité un détecteur mécanique + auto-test dans la suite de garde-fous, sinon `1–3` phrases normatives généralistes dans le seul fichier canonique compétent (`Test des 3 OUI`, ou confirmer `✅ 0 ajustement nécessaire`), et **STOPPER sans modifier aucun fichier de règles avant accord explicite (`REGLES_PROJET.md §2.0`)**.

---

## 2. Modèle court `Prompt N+1` unique (Fin de Tranche `[Neon]`)

À insérer en fin de `/regles-evolutions/PROMPTS_ACTIFS.md` (bloc brut ` ```` `, `~15–20` lignes) :

````
Prompt <N+1> : Audit complet & Assainissement de <NOM_SERIE> [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit complet en 6 étapes de <NOM_SERIE> (Prompts 1 à <N>) — protocole `/regles-evolutions/GABARITS_AUDITS.md` (§1 & §2)
VERSION : Ne pas incrémenter APP_VERSION (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Auditer en lecture seule <NOM_SERIE> (Prompts 1 à <N>), consigner les constats dans `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md`, soumettre les options d'arbitrage et STOPPER avant tout assainissement (Étapes 1–4), puis appliquer le périmètre arbitré, consolider dans `HISTORIQUE_ETAPES_AUDITS.md` et capitaliser (Étapes 5–6).

LECTURES & CIBLES
▸ Profil 2 ciblé : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/GABARITS_AUDITS.md` (§1–§2) et les seuls fichiers créés/modifiés en <NOM_SERIE> : <LISTE_FICHIERS_COURTE>.
▸ Points de vigilance spécifiques de <NOM_SERIE> : <3_A_5_POINTS_CLES_PROPRES_A_LA_TRANCHE>.

DÉROULEMENT (6 ÉTAPES — `/regles-evolutions/GABARITS_AUDITS.md §1`)
1. Batterie mécanique bornée (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`) + inspection lecture seule des fichiers ciblés + recette navigateur réel Chromium (`1280×800` + `390×844`, `playwright-cli close-all` avant/après, `0` erreur console) si UI/câblage touché + contrôle par exception `Règles ➔ Code`.
2. Sauvegarder `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` (`EN ATTENTE D'ARBITRAGE`), afficher synthèse + options A/B/C/D + message de commit, et STOPPER à l'Étape 4.
3. Après accord explicite : exécuter Étapes 5–6 (micro-passes `<= 5–6` fichiers si nécessaire, consolidation `HISTORIQUE_ETAPES_AUDITS.md`, suppression rapport temporaire, synchro doc, puis Porte d'arrêt Étape 6 Capitalisation).
````

---

## 3. Modèle court `Prompt N+2` unique (Transversal Fin d'Étape `[Neon]`)

À ajouter après `Prompt N+1` uniquement si `/regles-evolutions/PROMPTS_ACTIFS.md` clôt une **Étape complète** :

````
Prompt <N+2> : Audit Transversal de Fin d'Étape <ID_ETAPE> [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit transversal de toute l'Étape <ID_ETAPE> (Tranches <T1..Tk>) — protocole `/regles-evolutions/GABARITS_AUDITS.md` (§1 & §3)
VERSION : Ne pas incrémenter APP_VERSION (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Contrôler la cohérence inter-tranches de l'Étape <ID_ETAPE>, le registre des dettes de `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md` (`§7`) et la recette production tous modes sur `dist/`, puis exécuter les 6 étapes jusqu'à clôture d'Étape et capitalisation.

DÉROULEMENT (6 ÉTAPES — `/regles-evolutions/GABARITS_AUDITS.md §1`)
1. Lire en Profil 2 ciblé + `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md` (`§5–§7`). Exécuter la batterie mécanique complète (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`).
2. Auditer les coutures inter-tranches `<T1..Tk>`, les plafonds/cliquet descendant, la cohérence documentaire globale et exécuter la recette production sur `dist/` (desktop + mobile + hors-ligne SW + `@media print` A4, `0` erreur console).
3. Enregistrer `/regles-evolutions/Audit_Etat_Situation_Etape_<ID_ETAPE>.md` (`EN ATTENTE D'ARBITRAGE`), proposer Options A/B/C/D et STOPPER (Étape 4).
4. Après accord explicite : appliquer Étapes 5–6 (micro-passes `<= 5–6` fichiers si besoin, consolidation finale d'Étape dans `HISTORIQUE_ETAPES_AUDITS.md`, suppression rapport temporaire, synchro doc, Porte d'arrêt Capitalisation).
````

---

## 4. Modèle court `Audit Global de l'Application` unique (Origine ➔ Stade actuel `[Neon]`)

Lancé **à la demande** dans un nouveau chat vierge `Neon` (ne touche jamais `/regles-evolutions/PROMPTS_ACTIFS.md` ni `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`) :

````
Audit Global de l'Application (Origine ➔ <STADE_ACTUEL>) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit global cumulatif sur 7 axes (hors `/regles-evolutions/PROMPTS_ACTIFS.md`) — protocole `/regles-evolutions/GABARITS_AUDITS.md` (§1 & §4)
VERSION : Ne pas incrémenter APP_VERSION (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Auditer cumulativement toute l'application de l'origine à <STADE_ACTUEL> sur les 7 axes (A Traçabilité & registre `§7`, B Architecture/dette/code mort/dépendances, C Données/migrations/rétrocompatibilité, D Sécurité/vie privée/résilience, E Cohérence UX & recette production `dist/` depuis état vierge tous modes, F Cohérence documentaire/gouvernance, G Matrice Automatisé vs Recette terrain), produire `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md` et STOPPER à l'Étape 4 avant assainissement.

DÉROULEMENT (6 ÉTAPES — ÉCONOMIE DE CONTEXTE)
1. Lire en Profil 2 ciblé + `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md`. Si la base est volumineuse, découper l'inspection en micro-passes courtes par groupe d'axes (`A–B`, `C–D`, `E–G`) avec checkpoint `/regles-evolutions/ETAT_REPRISE.md` et sauvegarde incrémentale du rapport.
2. Exécuter la batterie mécanique (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`), statuer ligne par ligne sur `§7` de `HISTORIQUE_ETAPES_AUDITS.md`, réaliser la recette `dist/` depuis état vierge (desktop + mobile + hors-ligne + print) et produire la matrice Automatisé vs Terrain.
3. Finaliser `/regles-evolutions/Audit_Global_Application_<STADE_ACTUEL>.md` (`EN ATTENTE D'ARBITRAGE`), soumettre Options A/B/C/D et STOPPER (Étape 4).
4. Après accord explicite : appliquer Étapes 5–6 (micro-passes `<= 5–6` fichiers si nécessaire, consolidation dans `HISTORIQUE_ETAPES_AUDITS.md`, suppression rapport temporaire, synchro doc, Porte d'arrêt Capitalisation).
````
