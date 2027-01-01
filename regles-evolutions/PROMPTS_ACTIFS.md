# Prompts Actifs — Audit `C-6` (`Prompt 8`), Arbitrage Global (`Prompt 9`), Capitalisation Unifiée (`Prompt 10`) & Phase 8 (`Prompt 11`)

> **Prompts clôturés (`v2.0.0.0`) :**
> - **Prompt 1 (`Option 2C`) :** réactivation récurrente alignée V1 — *Validé*.
> - **Prompt 2 (`A1 + B1`) :** verrou Parité V1 & 4 Strates + `SUIVI_ECARTS_V1_V2.md` — *Validé*.
> - **Prompt 3 (`C-1` — Statuts/WBS/Récurrences) :** `18` constats (`C1-1`–`C1-18`, `§4.1`) · **`C1-11` acté** *(pré-sélection auto modifiable + `"M:W"`)*.
> - **Prompt 4 (`C-2` — Vue Liste, En-tête, Barre d'actions, DnD & Raccourcis) :** `16` constats (`C2-1`–`C2-16`, `§4.2`) · **`C2-5`** *(portée `13B`)* et **`C2-16`** *(`#brand-logo`)* **reportés au Prompt 9**.
> - **Prompt 5 (`C-3` — Éditeur, Brouillons, Dictée, Filtres/Tris/Recherche, Compteurs & Briques `#1`) :** `18` constats (`C3-1`–`C3-18`, `§4.3`) · `C3-2`, `C3-3`, `C3-5`–`C3-10` **reportés au Prompt 9**.
> - **Prompt 6 (`C-4` — Paramétrages, Modales 1–4, Thèmes, Tailles/Polices, Clay 3D, Corbeille, Notifications, Progression & Template `#1`) :** `19` constats (`C4-1`–`C4-19`, `§4.4`) · `C4-5`, `C4-9`, `C4-11`, `C4-13`, `C4-16`, `C4-17` **reportés au Prompt 9**.
> - **Prompt 7 (`C-5` — ZIP, CSV, Synchro Drive/SAF, Multi-postes, Impression HTML, Entités, Dédoublonnage & Mode d'emploi) :** `18` constats (`C5-1`–`C5-18`, `§4.5`) · `C5-9`, `C5-10`, `C5-11` **reportés au Prompt 9**.
>
> **Cadre acté (`Option 3` + Séparation `8 / 9 / 10 / 11`, Option 1 validée) :** `0` modification `src/` sur `Prompts 8`, `9` et `11` *(et sur `Prompt 10` Temps 1 ; en Temps 2, édition directe bornée uniquement sur accord explicite si `<= 5` fichiers, sinon injection dans `Prompt 11` Phase 8)* · **Aucun arbitrage dans `Prompt 8`** : tous les points ouverts (`§2.4`, `§5`, `Prompts 4`–`8`) sont reportés au **Prompt 9** ; **Capitalisation généraliste unifiée** au **Prompt 10** (`SUIVI_ECARTS_V1_V2.md` + `COLLECTE_CAPITALISATION.md`) avant la **Phase 8** au **Prompt 11**.
> **Restant :** `4×Neon` (`1` prompt = `1` nouveau chat vierge · `APP_VERSION` = `v2.0.0.0` · Push GitHub après chaque prompt).

---

## Prompt 8 : Audit transversal `COLLECTE_CAPITALISATION.md` (`Lots A`–`M`) & Consolidation brute `C-1`–`C-6` — Lot `C-6` (SANS arbitrage) [Neon]

````
Prompt 8 : Audit transversal `COLLECTE_CAPITALISATION.md` (`Lots A`–`M`) & Consolidation brute `C-1`–`C-6` — Lot `C-6` (SANS arbitrage) [Neon]

MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Audit transversal lecture seule & consolidation brute (`src/` et `COLLECTE_CAPITALISATION.md` intacts — `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
SÉPARATION STRICTE `8 / 9 / 10 / 11` : **AUCUN arbitrage** et **AUCUNE génération de prompts** ici. Tous les arbitrages (y compris ceux de `C-6`, `§2.4`, `§5` et `Prompts 4`–`7`) sont **reportés au Prompt 9**.

OBJECTIF
Pointer chaque correctif/évolution de `COLLECTE_CAPITALISATION.md` (`Lots A`–`M`) face à `src/`, dédoublonner et consolider tous les constats `C1-x`–`C6-x` dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.6` : Matrice brute + Inventaire exhaustif des points ouverts pour le Prompt 9) et STOPPER sans arbitrage ni édition de `src/`.

LECTURES PRÉALABLES (ciblées)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md` (`§2`, `§4.1`–`§4.3`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§2`, `§4`, `§4.1`–`§4.5`, `§5`).
▸ `/regles-evolutions/COLLECTE_CAPITALISATION.md` : lire l. 1–30 puis cibler `Lots A`–`M` via `grep -rn "^### .*Inventaire\|^### .*Détail\|^### .*Solutions" regles-evolutions/COLLECTE_CAPITALISATION.md`. **NE RIEN EXÉCUTER ni modifier dans ce fichier.**

CONTRÔLES OBLIGATOIRES
▸ 1. Pointage `Lots A`–`M` : pour chaque famille historique (DnD, récurrences, statuts/cases, WBS, barre d'actions, en-tête/Clay 3D, dictée, hub/fusion, multi-postes/SAF/Drive, progression, recherche WBS, brouillons, éditeur, jours fériés/date principale, repliage virtuel), statuer `Bien placé`, `Débordement mineur` ou `Débordement majeur à relocaliser` (strate attendue) et numéroter uniquement les constats inédits `C6-1`, `C6-2`…
▸ 2. Consolidation brute `C-1`–`C-6` (`SUIVI_ECARTS_V1_V2.md §4.6`) :
  • Matrice consolidée `C1-x`–`C6-x` dédoublonnée par priorité (`P0 Majeur / Débordement critique`, `P1 Moyen`, `P2 Cosmétique`, `Volontaire V2`), rappelant les arbitrages déjà actés (dont `C1-11`).
  • Inventaire exhaustif de **tous** les points en suspens à arbitrer au Prompt 9 sans exception (`§2.4`, `§5`, Prompt 4 `C2-5` & `C2-16`, Prompts 5–7 `C-3`–`C-5` et tout point inédit de `C-6`) avec leurs IDs exacts.

LIVRABLE & PORTE D'ARRÊT
▸ Mettre à jour `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4` statut `C-6` : `Audité & consolidé (reporté au Prompt 9)` + `§4.6`) et lancer `timeout -k 3 35s npm run test:guard`.
▸ Présenter la synthèse factuelle (compteurs + liste des points renvoyés au Prompt 9) **sans soumettre d'options d'arbitrage**, et **STOPPER sans toucher `src/` ni `PROMPTS_ACTIFS.md`**.
````

---

## Prompt 9 : Session d'Arbitrage Global Consolidé — Tous Lots `C-1`–`C-6` (Zéro redondance, Zéro code, Zéro génération de prompts) [Neon]

````
Prompt 9 : Session d'Arbitrage Global Consolidé — Tous Lots `C-1`–`C-6` (Zéro redondance, Zéro code, Zéro génération de prompts) [Neon]

MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Arbitrage décisionnel uniquement (`src/` et `PROMPTS_ACTIFS.md` intacts — consignation finale dans `SUIVI_ECARTS_V1_V2.md` uniquement)
VERSION : v2.0.0.0 (inchangée)
SÉPARATION STRICTE `8 / 9 / 10 / 11` : Ce Prompt 9 gère **exclusivement l'arbitrage global** (`0` édition `src/`, `0` capitalisation, `0` génération de prompts — réservée au Prompt 11).

OBJECTIF
Soumettre de manière claire, synthétique et **sans aucune redondance** l'ensemble des questions à arbitrer issues de tous les lots (`§2.4`, `§5`, Prompt 4 `C2-5` & `C2-16`, Prompts 5–7 `C-3`–`C-5` et Prompt 8 `C-6`) ainsi que le périmètre du plan correctif consolidé, puis consigner officiellement les décisions validées dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.7`) pour préparer le Prompt 10 (Capitalisation) et le Prompt 11 (Phase 8).

LECTURES PRÉALABLES (ultra-légères)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§2`, `§4`, `§4.6` et `§5` — n'ouvrir `§4.1`–`§4.5` que sur un ID précis si nécessaire ; **ne pas relire `COLLECTE_CAPITALISATION.md` ni `src/`**).

DISCIPLINE IMPÉRATIVE D'ARBITRAGE
▸ 1. **Zéro redondance absolue :** fusionner toute question qui se recouvre ou qui dépend d'une même décision (ex. `§2.4` barre fixe vs inline lié à `C2-4`, ou choix d'extension brique couvrant plusieurs IDs) — jamais 2 questions distinctes pour un même sujet.
▸ 2. **Regroupement intelligent orienté arbitrage :** organiser les questions par **thèmes décisionnels cohérents** (ex. *Bloc 1 : En-tête, Logo & Barre d'actions*, *Bloc 2 : Vue Liste, Éditeur & Comportements métier*, *Bloc 3 : Architecture 4 Strates & Extension Briques*, *Bloc 4 : Périmètre global `A`/`B`/`C`/`D`*), en affichant pour chaque question les IDs exacts concernés, `2`–`3` options numérotées courtes + recommandation, et en rappelant brièvement les arbitrages déjà actés (dont `C1-11`) sans les rouvrir.
▸ 3. **Déroulement en 2 temps dans ce chat :**
  • **Temps 1 (`0` fichier modifié) :** ouvrir par le bandeau Profil 2, présenter les blocs décisionnels dédoublonnés + les 4 options de périmètre (**Option A** remise au propre complète, **Option B** P0 Parité V1 + Débordements critiques, **Option C** sélection à la carte par IDs, **Option D** report documenté) et **STOPPER en attente des décisions**.
  • **Temps 2 (après réponses & feu vert explicite) :** consigner officiellement chaque décision dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§2.4` si tranché, tableau `§4`, et `§4.7 — Arbitrages globaux actés au Prompt 9` avec liste exacte des IDs retenus / reportés / `Volontaire V2`), lancer `timeout -k 3 35s npm run test:guard`, rappeler le push GitHub et **STOPPER sans toucher `src/` ni `PROMPTS_ACTIFS.md`**.
````

---

## Prompt 10 : Capitalisation généraliste unifiée (`Étape 6`) — `SUIVI_ECARTS_V1_V2.md` + `COLLECTE_CAPITALISATION.md` (avant Phase 8) [Neon]

````
Prompt 10 : Capitalisation généraliste unifiée (`Étape 6`) — `SUIVI_ECARTS_V1_V2.md` + `COLLECTE_CAPITALISATION.md` (avant Phase 8) [Neon]

MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Étape 6 — Capitalisation généraliste unifiée (propositions & porte d'arrêt obligatoire ; `src/`, `PROMPTS_ACTIFS.md`, `COLLECTE_CAPITALISATION.md` et fichiers de règles strictement intacts avant accord explicite)
VERSION : v2.0.0.0 (inchangée)
RÈGLES D'INTANGIBILITÉ (`REGLES_PROJET.md §2.0` & `Option R2` Lot M) :
• **ZÉRO modification** d'un fichier de règles, de `src/` ou de la suite de garde-fous avant accord explicite de l'utilisateur.
• **`/regles-evolutions/MEMO_EXECUTION_COURTE.md` :** aucune règle normative ne doit jamais y être ajoutée (mémo opérationnel Phase 9 uniquement).
• **`/regles-evolutions/COLLECTE_CAPITALISATION.md` :** lecture seule absolue — ne rien exécuter ni modifier dans ce fichier (en particulier `§8` strictement intact).

OBJECTIF
Réaliser en une seule passe **la Capitalisation généraliste unifiée (`Étape 6` de `/regles-evolutions/GABARITS_AUDITS.md §1`)** à partir des deux sources complémentaires (`/regles-evolutions/SUIVI_ECARTS_V1_V2.md` et `/regles-evolutions/COLLECTE_CAPITALISATION.md`) **avant le Prompt 11 (Phase 8)**, afin d'identifier les **causes profondes systémiques** ayant laissé passer les bugs et écarts malgré nos filets, proposer en priorité des **détecteurs mécaniques + auto-tests** sinon des durcissements/fusions généralistes dans les seuls fichiers canoniques compétents (sous leurs plafonds), puis **STOPPER** en attente de validation.

LECTURES PRÉALABLES (chirurgicales — anti-saturation de contexte obligatoire)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md` (`§1.3` « Test des 3 OUI », plafonds), `/regles-evolutions/GABARITS_AUDITS.md` (`§1`, Étape 6).
▸ Source 1 — `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` : lire uniquement `§2`, `§4` (tableau), **`§4.6`** (matrice consolidée), **`§4.7`** (arbitrages actés au Prompt 9) et **`§5`** (cas terrain dont `5.1 Taratata`) ; n'ouvrir `§4.1`–`§4.5` par fenêtre que sur un ID précis si nécessaire.
▸ Source 2 — `/regles-evolutions/COLLECTE_CAPITALISATION.md` : lire l. 1–30 et `§8` (l. 220–247), puis localiser via `timeout -k 3 15s grep -rn "^## [0-9]\.\|^### [A-M]\.\(3\|6\|7\)" regles-evolutions/COLLECTE_CAPITALISATION.md` et lire par fenêtres ciblées uniquement les causes racines, points de vigilance et pistes Étape 6 (`§4`, `§6`, `§7`, `B.6–B.7` … `M.3`, `M.6`, `M.7`). **Ne jamais charger tout le fichier en une fois.**
▸ Vérification anti-doublon & plafonds (`grep` + fenêtre uniquement) : `/regles-evolutions/REGLES_CONCEPTION_DEV.md`, `/regles-evolutions/REGLES_UI_UX.md`, `/regles-evolutions/INSTRUCTIONS_SYSTEME_AI_STUDIO.md` et `src/__tests__/architecture*Guard*.ts`.

DÉROULEMENT (PROTOCOLE ÉTAPE 6 UNIFIÉ — `GABARITS_AUDITS.md §1` + `COLLECTE_CAPITALISATION.md §8`)
▸ 1. **Analyse des causes profondes & failles de barrières sur les 4 étages (strictement généraliste, zéro rustine ad hoc) :** regrouper les motifs récurrents multi-lots (`C1-x`–`C6-x`, `§5`, `Lots A`–`M`) en familles transversales et répondre pour chaque famille à *« Pourquoi ces défauts ont-ils traversé nos filets ? »* sur :
  • *Étage 1 — Conception / Cadrage / Prompts (`Phases 2–8`)* : sources de vérité dupliquées, parité V1/migration ou cas limites absents ;
  • *Étage 2 — Implémentation (`Phase 9`)* : correctifs sur symptôme, fuites 4 Strates / Zéro Trace, asymétrie des chemins inverses, replis silencieux ;
  • *Étage 3 — Tests automatisés & Garde-fous (`Phase 10`)* : illusion de couverture via mocks, coutures réelles non testées, angles morts DOM/CSS/CSV/RPC/bundle ;
  • *Étage 4 — Audits, Recette visuelle & Gouvernance* : contrôles nominaux, opacité données locales, discipline Profil 2 / build séquentiel.
▸ 2. **Propositions priorisées par levier préventif le plus en amont (anti-doublon & respect strict des plafonds) :**
  • *Priorité 1 — Détecteurs mécaniques + auto-tests synthétiques (`src/__tests__/architecture*Guard*.ts`)* : description, contrôle AST/regex ou vérification visée, faux positifs possibles, auto-test positif/négatif.
  • *Priorité 2 — Renforcement / fusion de barrières de conception, tests & audits (`METHODOLOGIE_EVOLUTION.md`, `GABARITS_AUDITS.md`)* : privilégier le durcissement ou la fusion de points existants plutôt que l'empilement, en vérifiant les plafonds (`REGLES_PROJET <= 260 l. / 28 Ko`, `METHODOLOGIE_EVOLUTION <= 300 l. / 28 Ko`).
  • *Priorité 3 — Règles normatives généralistes concises (`REGLES_CONCEPTION_DEV.md` ou `REGLES_UI_UX.md`, strict `Test des 3 OUI`)* : `1–3` phrases max dans **le seul fichier canonique compétent** (ou `✅ 0 ajustement nécessaire` si déjà couvert). **Jamais de règle normative dans `MEMO_EXECUTION_COURTE.md`.**
  • *Priorité 4 — Outillage & suivi :* signaler tout ajustement éventuel de `INSTRUCTIONS_SYSTEME_AI_STUDIO.md` (`REGLES_PROJET.md §2.0`) et le statut final proposé pour `COLLECTE_CAPITALISATION.md` (conserver archivé vs marquer capitalisé).
▸ 3. **Temps 1 — Porte d'arrêt obligatoire (`REGLES_PROJET.md §2.0` & `§2.1`) :** ouvrir par le bandeau `[Profil 2 | Devoir d'alerte vérifié | Options numérotées | En attente de feu vert]`, présenter pour chaque proposition *(famille neutralisée, étage sécurisé, fichier cible, impact taille/plafond)* et des options numérotées (**Option A** complète, **Option B** détecteurs mécaniques + barrières de test/audit seuls, **Option C** à la carte par IDs, **Option D** `0` ajout), puis **STOPPER sans modifier aucun fichier**.
▸ 4. **Temps 2 (uniquement après accord explicite) — Exécution bornée ou relais vers le Prompt 11 (Phase 8) :**
  • *Si le périmètre validé est borné (`<= 5` fichiers touchés au total, règles et/ou garde-fous courts) :* appliquer directement les seuls ajouts validés (détecteurs + auto-tests + règles canoniques), vérifier par `timeout -k 3 45s npm run lint` (si `src/__tests__/` modifié) puis `timeout -k 3 35s npm run test:guard`, consigner un bref encart `§4.8 — Capitalisation validée au Prompt 10` dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md`, rappeler la copie manuelle dans *System Instructions* si `INSTRUCTIONS_SYSTEME_AI_STUDIO.md` est touché, et livrer le compte-rendu normé (`REGLES_PROJET.md §4`) sans incrémenter `APP_VERSION`.
  • *Si le périmètre validé dépasse `5` fichiers ou comporte un gros chantier de détecteurs :* appliquer uniquement les mises à jour documentaires validées (ou aucune édition `src/`) et consigner la liste exacte des détecteurs mécaniques validés dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.8`) pour qu'ils soient planifiés en **tout premier lot** par le **Prompt 11 (Phase 8)** dans `/regles-evolutions/PROMPTS_ACTIFS.md`.
````

---

## Prompt 11 : Phase 8 — Génération des Prompts de Correction Consolidés (après Arbitrage `Prompt 9` & Capitalisation `Prompt 10`) [Neon]

````
Prompt 11 : Phase 8 — Génération des Prompts de Correction Consolidés (après Arbitrage `Prompt 9` & Capitalisation `Prompt 10`) [Neon]

MODÈLE IA RECOMMANDÉ : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : Phase 8 uniquement — Rédaction de `/regles-evolutions/PROMPTS_ACTIFS.md` & `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md` (`src/` intact)
VERSION : v2.0.0.0 (inchangée)
SÉPARATION STRICTE `8 / 9 / 10 / 11` : `0` modification `src/`, `0` réouverture d'arbitrage figé au Prompt 9, `0` réouverture des choix de capitalisation figés au Prompt 10.

OBJECTIF
À partir des arbitrages officiellement actés dans `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4.6` & `§4.7`, Prompt 9) et des éventuels détecteurs mécaniques / tâches de capitalisation différés par le Prompt 10 (`§4.8`), regrouper intelligemment les corrections, arbitrages et garde-fous pour l'exécution, puis générer les prompts courts (+ `1` seul court **Prompt N+1 unique**) dans `/regles-evolutions/PROMPTS_ACTIFS.md` et synchroniser `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`.

LECTURES PRÉALABLES (chirurgicales)
▸ Profil 2 : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md` (`§1.1`, `§1.5`, `§1.6`, `§2.8`), `/regles-evolutions/GABARITS_AUDITS.md` (gabarit court `Prompt N+1 unique`), `/regles-evolutions/SUIVI_ECARTS_V1_V2.md` (`§4`, `§4.6`, `§4.7`, `§4.8` si présent, `§5` — ouvrir `§4.1`–`§4.5` uniquement sur les IDs retenus pour les chemins/lignes exacts).

DISCIPLINE IMPÉRATIVE DE REGROUPEMENT POUR LES CORRECTIONS
▸ 1. **Regroupement intelligent orienté codage / architecture (et non par simple numéro de lot d'audit) :**
  • Si `§4.8` comporte des détecteurs mécaniques / auto-tests différés du Prompt 10, les placer en **Prompt 1** (ou en couplage cohérent) pour sécuriser immédiatement la suite.
  • Rassembler dans un même prompt correctif tous les constats retenus (`C1-x`…`C6-x`, `§5`) et tous les arbitrages actés (`§4.7`, `C1-11`, etc.) touchant **les mêmes strates, contrats ou familles de fichiers** pour éliminer toute double passe, conflit de signature ou régression croisée (ex. *Socle contrats & points d'extension briques* avant les correctifs briques ; *Noyau `CommandBus`/WBS/`recurrences`* ; *En-tête `Option M1`/Barre d'actions/Modales* ; *Vue Liste générique 58 Templates/Repliage/DnD/Raccourcis* ; *Éditeur/Filtres/Briques `#1`/Sync/ZIP/Tests*).
▸ 2. **Invariants Phase 8 (`METHODOLOGIE_EVOLUTION.md §1.5, §1.6 & §2.8` + `REGLES_PROJET.md §4`) :**
  • Appliquer toutes les règles fraîchement capitalisées au Prompt 10 (y compris bloc `PARITÉ V1 & LOCALISATION`, tests de couture réels sans mock, tests négatifs et non-fuite Zéro Trace).
  • **Pyramide de tests à 3 paliers & anti-empilement :** prescrire dans chaque prompt `1..N` uniquement `npm run lint` ➔ `npm run test:guard` ➔ **`npm run test:files -- <1–5 fichiers .test.ts exacts>`** (interdire `npm test` complet et `npm run test:ui` complet avant `Prompt N+1`) ; demander de mettre à jour/fusionner les tests existants et de scinder/dédoublonner tout fichier `.test.ts` approchant `1 350` l. avant ajout.
  • Nombre minimal équilibré de prompts courts (`<= 4–6` fichiers/prompt ou micro-passes bornées avec checkpoint `ETAT_REPRISE.md`), choix adapté `Flash`/`Hydrogen`/`Helium`/`Neon`, ordre DAG strict sans cycle, table de traçabilité 100 % `ID ➔ Prompt` en en-tête et `0` ID hors périmètre arbitré.
  • Ajouter **un seul court `Prompt N+1 unique`** en fin de série (`GABARITS_AUDITS.md` : audit technique + `npm test` complet + `build` + `test:guard` sur `dist/` + recette Chromium `1280×800` & `390×844` + clôture).
  • Écriture par paquets `<= 25 Ko` (`Overwrite` puis `Append` si besoin).

LIVRABLE & PORTE D'ARRÊT
▸ Vérifier la présence effective de `SUIVI_ECARTS_V1_V2.md §4.7` (et `§4.8` si applicable — sinon STOPPER et alerter).
▸ Réécrire `/regles-evolutions/PROMPTS_ACTIFS.md` et `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md`, puis lancer `timeout -k 3 35s npm run test:guard`.
▸ Présenter le récapitulatif du plan (nombre de prompts, modèles, traçabilité 100 % des IDs arbitrés) et **STOPPER sans modifier `src/`**.
````
