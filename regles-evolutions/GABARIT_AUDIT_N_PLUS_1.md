# Gabarits Canoniques d'Audit (`Prompt N+1` & `Prompt N+2`)

> **Source appelée depuis [`/REGLES_PROJET.md §1.2`](../REGLES_PROJET.md) et [`/regles-evolutions/REGLES_EVOLUTIONS.md §2.8`](./REGLES_EVOLUTIONS.md).**
> Ce document héberge en source unique les protocoles complets en **6 étapes obligatoires (100 % `Neon`)** et les modèles prêts à instancier des audits de fin de Tranche (`Prompt N+1`) et de fin d'Étape complète (`Prompt N+2`).

---

## Table des matières

- **1. Protocole d'Audit en 6 Étapes (100 % `Neon`)** — *`[Transversal]` Portée : déroulement obligatoire Lecture seule ➔ Sauvegarde ➔ Propositions (`Option A/B/C/D`) ➔ Porte d'arrêt Arbitrage ➔ Implémentation `Neon` (directe ou reprise `Option D` en chat vierge) ➔ Capitalisation généraliste vers les règles & garde-fous (porte d'arrêt obligatoire)*
- **2. Modèle canonique `Prompt N+1` (Audit complet de fin de Tranche `[Neon]`)** — *Portée : gabarit exact en 6 étapes prêt à instancier dans `/Nouveaux_Prompts.md` dès `N >= 2` prompts (ou prompt unique critique)*
- **3. Modèle canonique `Prompt N+2` (Audit Global Transversal de fin d'Étape complète `[Neon]`)** — *Portée : contrôles transversaux multi-tranches, recette `dist/` (desktop + mobile + hors-ligne + `@media print` A4) et instanciation en 6 étapes dans `/Nouveaux_Prompts.md`*

---

## 1. Protocole d'Audit en 6 Étapes (100 % `Neon`)

Dès que `Nouveaux_Prompts.md` comporte une **série de `N >= 2` prompts** *(ou un prompt unique touchant une logique critique)*, ajouter systématiquement en clôture un **`Prompt N+1`** (`[Neon]`, nouveau chat vierge obligatoire, intégré dans `/Planning_Execution_Prompts_FreeTier.md`). Lorsque la série clôt une grande Étape ou un grand Jalon multi-tranches, ajouter immédiatement après le **`Prompt N+2`**.

**Attribution modèle exclusive :** les audits (`Étapes 1–4`), les corrections d'assainissement (`Étape 5`, en exécution directe comme en reprise différée `Option D` en chat vierge) et la capitalisation vers les règles (`Étape 6`) sont **toujours exécutés par `Neon`**.

Chaque audit suit strictement **6 étapes obligatoires** :

1. **Étape 1 — Audit complet (lecture seule du code) :** exécuter `npm run lint`, `npm test`, `npm run check-version`, `npm run build` puis contrôler l'implémentation intégrale des prompts `1` à `N` : erreurs/bogues, coutures multi-modules, contrats/DAG, sécurité (XSS/`innerHTML`, `eval()`, zéro `window.alert`/`confirm`/`open`), hygiène UI/CSS/`i18n` (zéro `.cami-*` orpheline, zéro classe héritée `btn-action*`, clés `t('...')` + placeholders `{{var}}`, zéro texte UI français en dur hors `t()`, `{ passive: false }` sur `touchmove` avec `preventDefault()`, zéro `🗑️`/`scale()`, accessibilité clavier/ARIA), vocabulaire générique, tests négatifs obligatoires (annulation/rollback, saisies invalides, cycles ouvrir/fermer/rouvrir + `unmount()`/`URL.revokeObjectURL`/`AbortSignal`), invariants applicables de `REGLES_CONCEPTION_DEV.md §2 & §6` (`A1–A4` & `B1`, sérialisation `structuredClone`, courses/idempotence, `Undo/Redo`, dates/DST/centimes, charge/mémoire, hors-ligne `dist/`/`sw.js`, `readOnly`/`vault_scope`/Zéro Trace, templates/migrations), recette interactive en navigateur réel (desktop + mobile, `>= 1` parcours bout-en-bout réel, `0` erreur console) dès qu'un lot touche l'UI visible ou le câblage, plafonds `<= 600` l. / anti-compaction et dérives doc (**interdiction de modifier le code applicatif durant l'audit**).
   - *Contrôle supplémentaire par exception :* via les Tables des matières (`REGLES_EVOLUTIONS.md §1.1`), vérifier qu'aucune règle normative ni décision/arbitrage documentaire applicable n'est oublié ou contredit dans le code — en ne consignant et ne corrigeant (après accord) que les seuls écarts constatés (`P0`/`P1`/`D`), ou 1 ligne de périmètre `✅ 0 écart` si tout est conforme.
2. **Étape 2 — Sauvegarde réutilisable en chat vierge & synthèse :** enregistrer l'état des lieux dans `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` *(avec `## Table des matières` enrichie obligatoire pour `architectureGuard.test.ts`, statut `EN ATTENTE D'ARBITRAGE`, constats stables `P0.x`/`P1.x`/`P2.x`/`D.x` et bloc prêt à copier pour reprise ultérieure en chat vierge **`Neon`** incluant les Étapes 5 et 6)*, afficher un résumé clair et fournir un message de commit GitHub pour sécuriser l'audit.
3. **Étape 3 — Propositions :** lister par priorité (`P0`, `P1`, `P2`, `D`) les corrections/améliorations regroupées en options claires (*Option A complète*, *Option B `P0` uniquement*, *Option C à la carte*, *Option D report en chat vierge `Neon`*) et signaler tout arbitrage technique nécessaire.
4. **Étape 4 — Arbitrage et validation (porte d'arrêt obligatoire) :** soumettre ces propositions au développeur et **attendre impérativement son accord explicite sur le périmètre retenu avant de modifier la moindre ligne de code**.
5. **Étape 5 — Implémentation `Neon` après validation (directe ou reprise `Option D` en chat vierge) :**
   - *Si `Option D` est choisie :* confirmer que le bloc de reprise en chat vierge **`Neon`** dans le fichier d'audit est prêt (incluant les arbitrages retenus et l'Étape 6 en clôture) et fournir le message de commit GitHub.
   - *Sinon (`Option A/B/C`, ou lors de la reprise en chat vierge `Option D` sous `Neon`) :* appliquer le code correctif et amélioratif validé *(en micro-passes chirurgicales courtes `<= 5–6` fichiers avec suivi `/REPRISE_TRAVAIL.md` si multi-passes)*, compléter les tests unitaires `P0`/`P1`, ré-exécuter `npm run lint`, `npm test`, `npm run check-version`, `npm run build` et `npm run test:guard` sur `dist/` (plus recette interactive navigateur réel si UI/câblage modifié), **consolider la fiche de clôture** *(périmètre livré, arbitrages, `P0`–`P2` corrigés, points reportés / dettes à re-vérifier et métriques)* dans `/regles-evolutions/HISTORIQUE_ETAPES_ET_AUDITS.md`, **supprimer le fichier temporaire `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md`** *(dont l'original reste dans l'historique GitHub)*, resynchroniser `/ARCHITECTURE_MAP.md`, le Cockpit `Reflexion §1`, le plan actif et `/REPRISE_TRAVAIL.md` (`INACTIF`), puis livrer le compte-rendu normé + message de commit GitHub — **sans incrémenter `APP_VERSION` sauf demande explicite**.
6. **Étape 6 — Capitalisation généraliste des leçons vers les règles & garde-fous (porte d'arrêt obligatoire, 100 % `Neon`) :**
   - À l'issue de l'assainissement (`Option A/B/C` directe ou clôture du chat vierge `Option D`), analyser les causes racines réellement rencontrées pour déterminer s'il manque un principe général empêchant la réapparition de la même **classe d'erreur** sur les futures tranches/étapes *(jamais un détail ponctuel propre à un seul fichier ou composant)*.
   - Appliquer la **hiérarchie anti-gonflement** : **(1)** proposer en priorité un **détecteur mécanique + auto-test** dans `npm run test:guard` si la classe d'erreur est vérifiable automatiquement ; **(2)** sinon, formuler `1` à `3` phrases normatives généralistes ciblant le seul fichier canonique compétent (*Test des 3 OUI*, source unique, respect des plafonds Ko et synchro éventuelle de `/REGLE_EXECUTION_COURTE.md`).
   - Soumettre ces propositions motivées au développeur (ou confirmer explicitement `✅ 0 ajustement de règle nécessaire`) et **STOPPER sans modifier aucun fichier de règles avant son accord explicite (`/REGLES_PROJET.md §2.0`)**.

---

## 2. Modèle canonique `Prompt N+1` (Audit complet de fin de Tranche `[Neon]`)

À instancier dans `/Nouveaux_Prompts.md` encapsulé dans un **bloc de code brut à quatre accents graves (` ```` `) sans nom de langage**, marqueurs `<...>` remplis, titre repris à l'identique en 1ʳᵉ ligne :

````
Prompt <N+1> : Audit complet, Sauvegarde de l'état des lieux, Assainissement & Capitalisation de <NOM_SERIE> [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : Audit transverse de toute la série <NOM_SERIE> (Prompts 1 à <N>)
VERSIONNAGE : Ne pas incrémenter APP_VERSION sauf demande explicite (conserver v<VERSION_ACTUELLE>)

OBJECTIF
Nous venons de terminer la série <NOM_SERIE> (Prompts 1 à <N>). Réalise un audit complet, rigoureux et sans complaisance de toute son implémentation, sauvegarde l'état des lieux de façon réutilisable dans un futur chat vierge Neon, soumets tes propositions à mon arbitrage, attends mon accord explicite, implémente le code validé, puis clôture par une capitalisation généraliste des leçons vers les règles et garde-fous.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Consulter `/Nouveaux_Prompts.md` (périmètre et checklists des Prompts 1 à <N>) ainsi que les sections de spécifications/règles concernées (<REFERENCES_SPECS_SERIE> et `REGLES_CONCEPTION_DEV.md §2 & §6`).
▸ Inspecter l'ensemble des fichiers créés ou modifiés durant <NOM_SERIE> (<LISTE_MODULES_ET_TESTS_SERIE>).

DÉROULEMENT STRICT EN 6 ÉTAPES OBLIGATOIRES (100 % NEON)
1. AUDIT COMPLET (LECTURE SEULE DU CODE APPLICATIF)
   • Exécuter dans cet ordre exact (commandes bornées `timeout -k 3 <N>s`) : `npm run lint`, `npm test`, `npm run check-version`, `npm run build`.
   • Vérifier l'implémentation intégrale de <NOM_SERIE> : bogues, coutures multi-modules, contrats/DAG, sécurité (XSS/`innerHTML`, `eval()`, zéro `window.alert`/`confirm`/`open`), CSS/i18n (zéro `.cami-*` orpheline, zéro classe `btn-action*`, clés `t()` + `{{var}}`, zéro texte UI en dur hors `t()`, `{ passive: false }` sur `touchmove`, zéro `🗑️`/`scale()`, ARIA/clavier), vocabulaire générique, tests négatifs (rollback, saisies invalides, cycles ouvrir/fermer/rouvrir + `unmount()`/`URL.revokeObjectURL`/`AbortSignal`), invariants applicables de `REGLES_CONCEPTION_DEV.md §2 & §6` (`A1–A4` & `B1`, sérialisation `structuredClone`/Pass-Through, courses/`requestSeq`, `Undo/Redo`, dates/DST/centimes, charge/fuites/bundle, hors-ligne `dist/`/`sw.js`, `readOnly`/`vault_scope`/Zéro Trace, templates/migrations, anti-gel/anti-cycle/harnais & `--test-timeout`), plafonds `<= 600` l. et dérives specs/doc.
   • Contrôle supplémentaire par exception (Règles & Décisions documentaires) : via les Tables des matières (`REGLES_EVOLUTIONS.md §1.1`) et les arbitrages/annexes applicables à <NOM_SERIE>, vérifier qu'aucune règle normative ni décision documentaire actée n'a été omise ou contredite dans le code ; ne consigner dans l'audit et ne proposer en correction (`P0`/`P1`/`D`, après accord) que les seuls écarts détectés (ou 1 ligne de périmètre `✅ 0 écart` si tout est conforme).
   • Si <NOM_SERIE> modifie l'UI visible ou le câblage principal, exécuter une recette interactive en navigateur réel (desktop + mobile, `>= 1` parcours bout-en-bout réel, `0` erreur console).
   • INTERDICTION de modifier un fichier applicatif (`src/`, `index.html`, `public/`, tests, config) durant l'audit.
2. SAUVEGARDE RÉUTILISABLE EN CHAT VIERGE & SYNTHÈSE
   • Sauvegarder l'état des lieux complet dans `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` (en-tête daté + statut `EN ATTENTE D'ARBITRAGE`, `## Table des matières` enrichie obligatoire, résultats des contrôles et bilan par prompt `1..N`, constats classés `P0.x`/`P1.x`/`P2.x`/`D.x` avec risque et piste corrective, protocole + bloc de message prêt à copier pour reprise en chat vierge Neon incluant les Étapes 5 et 6).
   • Afficher dans la réponse un résumé clair et structuré de cet état des lieux, plus un message de commit GitHub prêt à copier pour sécuriser le fichier d'audit.
3. PROPOSITIONS DE CORRECTIONS ET D'AMÉLIORATIONS
   • Lister par priorité (`P0`, `P1`, `P2`, `D`) les corrections/améliorations envisagées, regroupées en options claires : Option A (complète), Option B (critique `P0` + tests majeurs), Option C (à la carte par IDs), Option D (report en chat vierge Neon). Signaler tout choix technique à arbitrer.
4. ARBITRAGE ET VALIDATION (PORTE D'ARRÊT OBLIGATOIRE)
   • Soumettre ces propositions à ma décision et STOPPER ICI : attendre mon accord explicite sur le périmètre retenu avant toute modification de code.
5. IMPLÉMENTATION NEON APRÈS VALIDATION (DIRECTE OU REPRISE OPTION D)
   • Si Option D est retenue après mon arbitrage : finaliser le bloc de reprise en chat vierge Neon dans le fichier d'audit (incluant les arbitrages retenus et l'Étape 6 en clôture) puis fournir le message de commit GitHub.
   • Sinon (Option A/B/C, ou lors de la reprise en chat vierge Neon), implémenter directement le code correctif et amélioratif validé (en micro-passes chirurgicales courtes <= 5–6 fichiers avec suivi `/REPRISE_TRAVAIL.md` si multi-passes, DAG et plafonds `<= 600` l. respectés) + tests unitaires `P0`/`P1`.
   • Exécuter dans l'ordre : `npm run lint`, `npm test`, `npm run check-version`, `npm run build`, `npm run test:guard` sur `dist/` (et recette interactive navigateur réel si UI/câblage touché).
   • Consolider la fiche de clôture de <NOM_SERIE> (périmètre livré, arbitrages, P0–P2 corrigés, points reportés/dettes à re-vérifier et métriques) dans `/regles-evolutions/HISTORIQUE_ETAPES_ET_AUDITS.md`, supprimer le fichier temporaire `/regles-evolutions/Audit_Etat_Situation_<ID_SERIE>.md` (déjà sauvegardé sur GitHub à l'Étape 2), resynchroniser `/ARCHITECTURE_MAP.md`, `Reflexion §1`, le plan actif et `/REPRISE_TRAVAIL.md` (`INACTIF`), puis livrer le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub (sans incrémenter `APP_VERSION` sauf demande explicite).
6. CAPITALISATION GÉNÉRALISTE VERS LES RÈGLES & GARDE-FOUS (PORTE D'ARRÊT OBLIGATOIRE)
   • À partir des causes racines réellement rencontrées durant l'audit et l'assainissement, analyser s'il manque un principe général permettant d'empêcher toute réapparition de la même classe d'erreur sur les futures tranches/étapes (jamais un détail ponctuel propre à un seul fichier ou composant).
   • Appliquer la hiérarchie anti-gonflement : (1) proposer en priorité un détecteur mécanique + auto-test dans `npm run test:guard` si la classe d'erreur est vérifiable automatiquement ; (2) sinon, formuler 1 à 3 phrases normatives généralistes ciblant le seul fichier canonique compétent (« Test des 3 OUI », source unique, respect des plafonds Ko et synchro éventuelle de `/REGLE_EXECUTION_COURTE.md`).
   • Soumettre ces propositions motivées à mon arbitrage (ou confirmer explicitement `✅ 0 ajustement de règle nécessaire`) et STOPPER sans modifier aucun fichier de règles avant mon accord explicite (`/REGLES_PROJET.md §2.0`).
````

---

## 3. Modèle canonique `Prompt N+2` (Audit Global Transversal de fin d'Étape complète `[Neon]`)

À ajouter **systématiquement après le `Prompt N+1`** dès que `Nouveaux_Prompts.md` porte sur la **dernière Tranche clôturant une grande Étape ou un grand Jalon multi-tranches** *(ex. fin d'Étape 4 ou fin d'Étape 5)*, dans un nouveau chat vierge **`Neon`** obligatoire et en dernier bloc de `/Planning_Execution_Prompts_FreeTier.md`.

- **Instanciation :** reprendre exactement le gabarit **6 étapes (100 % `Neon`)** du `Prompt N+1` (`§2`) en ciblant `<NOM_ETAPE_COMPLETE>` (toutes les tranches `<T1..Tk>`), le fichier de sauvegarde `/regles-evolutions/Audit_Etat_Situation_Etape_<ID_ETAPE>.md` (avec `## Table des matières` enrichie) et en ajoutant obligatoirement les **contrôles transversaux spécifiques** suivants :
  1. Coutures et parcours bout-en-bout **entre toutes les Tranches de l'Étape** ;
  2. Revue intégrale de tous les garde-fous et invariants de `REGLES_CONCEPTION_DEV.md §2 & §6` sur la base complète (sérialisation Worker, courses/`Undo/Redo`, DST/centimes, charge/fuites/poids du bundle principal `dist/`, conformité `dist/` + `dist/sw.js`, `readOnly`/`vault_scope`/Zéro Trace, templates JSON, migrations SQLite incrémentales & multi-onglets, `Blob URL`/`AbortSignal`, parité `i18n` et ARIA/clavier) ;
  3. **Recette en navigateur réel sur `dist/`** couvrant **desktop + mobile + mode hors-ligne simulé + émulation `@media print` A4** (`0` erreur console) ;
  4. **Contrôle supplémentaire par exception (`Règles & Décisions ➔ Code de l'Étape`)** via les Tables des matières (`REGLES_EVOLUTIONS.md §1.1`), le Bloc Exécutif `§1` et le **Registre des points reportés** (`HISTORIQUE_ETAPES_ET_AUDITS.md §7`), cohérence globale de toute la documentation avant ouverture de l'Étape suivante, consolidation finale dans `HISTORIQUE_ETAPES_ET_AUDITS.md` et **Étape 6 de capitalisation généraliste** sur l'ensemble des leçons de l'Étape complète.
