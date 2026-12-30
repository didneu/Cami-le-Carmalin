# Prompts d'Exécution Actifs — Allègement Démarrage (Option L1) & Drag & Drop Fidèle V1 (Éléments Imbriqués + Barre d'Outils Ligne 2 + Icônes V1)

> **Périmètre validé :**
> 1. **Allègement du bundle de démarrage (`Option L1`)** : passer `dist/assets/index-*.js` de `491,16 kB` à `< 400 kB` via chargement paresseux `import()` des 5 modules non indispensables au premier écran + chargement différé des icônes Clay 3D secondaires hors en-tête initial.
> 2. **Drag & Drop des éléments Vue Liste fidèle v1 (incluant éléments imbriqués)** : tie-breaker `rank_key ASC`, rééquilibrage automatique des clés `'n'` identiques, imbrication `before`/`inside`/`after`/`root` (vers et depuis les sous-éléments + zone de dépôt racine + garde anti-cycle + dépliage auto du parent + réouverture ancêtres fermés si déplacé actif), **adoption de la date cible** en Vue Liste avec décalage automatique `deltaDays` des descendants datés (pilotée par option par vue `adoptTargetDateOnDrop`), bascule d'autorisation via le bouton `dnd_nesting`, comportement mixte v1 préservant la sélection texte souris + appui long tactile `260 ms` sans poignée visible, autoscroll `rAF`, badge flottant et `1 Undo` atomique.
> 3. **En-tête Ligne 1/Ligne 2, icônes v1 & Drag & Drop paresseux (`Option 5A`) des boutons** : Ligne 1 figée (réservée au développeur), **retrait définitif du chevron `▴`/`▾`** de la Ligne 2, **clic sur le logo tout à gauche de la Ligne 1 (`#brand-logo`)** pour faire apparaître/disparaître totalement la Ligne 2, **rétablissement des 8 icônes Clay 3D v1 exactes** sur les boutons de menu, et réorganisation libre par glisser-déposer (chargé en `import()` paresseux `Option 5A`, `0 Ko` boot) sur **tous les boutons de la Ligne 2** et dans **Modale 1** (+ bouton *« Réinitialiser l'ordre par défaut »*).
>
> **Découpage :** `4` prompts `[Helium]` (zéro prompt d'audit `N+1` pour l'instant selon accord utilisateur).
> **Discipline :** `1` prompt = `1` nouveau chat vierge · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` (inchangée)** · Progression visible `▶ <Lot/Test> — <repère bref> (max <N>s)` · Budget boot `dist/assets/index-*.js < 500 kB` (cible `< 410 kB` après L1) · Push GitHub après chaque prompt.

---

## Prompt 1 : Allègement du démarrage — Chargement paresseux des écrans/panneaux secondaires et icônes Clay 3D étendues (Option L1) [Helium]

````
Prompt 1 : Allègement du démarrage — Chargement paresseux des écrans/panneaux secondaires et icônes Clay 3D étendues (Option L1) [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/appEntry.ts` + `src/renderer/` + `src/ui-kit/` + `src/theme/`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Alléger durablement le bundle initial `dist/assets/index-*.js` (de `491,16 kB` vers `< 400 kB`, marge `> 100 kB` sous le plafond `500 kB`) selon l'Option L1 validée, sans aucune régression visuelle ni fonctionnelle au premier écran.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/appEntry.ts` (l. 1–180), `src/renderer/carnetToolsAndShareBridge.ts`, `src/renderer/workspaceEntryScreens.ts`, `src/renderer/shellModalsBridge.ts` (l. 1–90), `src/renderer/shellSyncAndProfileBridge.ts` (l. 1–90), `src/ui-kit/viewFiltersAndZoomPanel.ts` (l. 1–90), `src/theme/icons.ts`, `src/theme/clay3dSymbols.ts`, `src/__tests__/iconsAndSymbols.test.ts`.

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ 1. Panneau Filtres & Zoom (`src/ui-kit/viewFiltersStateHelpers.ts` nouveau <= 3 Ko) :
  • Extraire `ViewFiltersState`, `DEFAULT_VIEW_FILTERS`, `createDefaultViewFiltersState` et `countActiveViewFilters` dans `src/ui-kit/viewFiltersStateHelpers.ts` (ré-exportés depuis `viewFiltersAndZoomPanel.ts` pour rétrocompatibilité).
  • Remplacer les imports statiques de `viewFiltersAndZoomPanel.ts` dans `src/renderer/{universalRenderer,rendererWorkspaceCycle,rendererChromeMount,carnetToolsAndShareBridge}.ts` par `viewFiltersStateHelpers.ts` (types + helpers purs) et charger `openViewFiltersAndZoomPanel` via `await import('../ui-kit/viewFiltersAndZoomPanel.ts')` uniquement à l'ouverture du panneau.
▸ 2. Panneau Partage (`src/renderer/carnetToolsAndShareBridge.ts`) :
  • Remplacer l'import statique de `../ui-kit/shareChannelsPanel.ts` par `await import('../ui-kit/shareChannelsPanel.ts')` uniquement à l'ouverture du partage/outils.
▸ 3. Écrans d'entrée (`src/renderer/workspaceEntryScreens.ts`) :
  • Charger `../ui-kit/firstRunScreen.ts` et `../ui-kit/carnetsHubScreen.ts` via `import()` dynamique uniquement lorsque ces écrans sont effectivement affichés.
▸ 4. Sauvegarde ZIP (`src/renderer/shellModalsBridge.ts` & `src/renderer/shellSyncAndProfileBridge.ts`) :
  • Charger `./shellBackupHelpers.ts` via `import()` dynamique uniquement lors d'une action sauvegarde/restauration/export ou synchronisation qui l'utilise.
▸ 5. Repli Node hors navigateur (`src/appEntryNodeFallback.ts` nouveau <= 8 Ko + `src/appEntry.ts`) :
  • Extraire `createNodeFallbackWorkerPort` et ses imports `data-engine` hors navigateur dans `src/appEntryNodeFallback.ts`, et le charger dans `src/appEntry.ts` via `await import('./appEntryNodeFallback.ts')` uniquement quand `typeof Worker === 'undefined'`.
▸ 6. Sprite icônes Clay 3D différé (`src/theme/clay3dCoreSymbols.ts` + `src/theme/clay3dExtendedSymbols.ts` + `src/theme/clay3dSymbols.ts` + `src/theme/icons.ts`) :
  • Isoler dans `src/theme/clay3dCoreSymbols.ts` : `CLAY3D_SHARED_DEFS_MARKUP`, `SYSTEM_SYMBOL_MARKUP` (les 4 symboles système) et les `19` icônes Clay 3D nécessaires dès le premier écran (`1B`, `2B`, `3B`, `4B`, `5B`, `6B`, `8B`, `9B`, `10B`, `11B`, `13B`, `17B`, `18B`, `25B`, `26B`, `29B`, `33B`, `57B`, `73B`).
  • Placer les `54` autres icônes dans `src/theme/clay3dExtendedSymbols.ts` ; garder dans `src/theme/clay3dSymbols.ts` tous les exports historiques complets (`CLAY3D_ICON_IDS`, `CLAY3D_SHARED_DEFS_MARKUP`, `CLAY3D_SYMBOL_MARKUP`, `SYSTEM_SYMBOL_MARKUP`) en assemblant noyau + extension.
  • Dans `src/theme/icons.ts` : ne plus importer `clay3dSymbols.ts` statiquement (importer uniquement `clay3dCoreSymbols.ts`), conserver `CLAY3D_ICON_IDS` léger (liste générée `'1B'..'73B'`) pour `isKnownClay3dIconId`/`resolveIconSymbolId`, monter immédiatement le noyau dans `ensureIconSpriteMounted(doc)` et exposer `ensureExtendedIconsMounted(doc): Promise<boolean>` (déclenchée en arrière-plan non bloquante dans `ensureIconSpriteMounted` et à la demande dans `createIconSvg` dès qu'une icône hors noyau est demandée) qui injecte les symboles étendus manquants dans `#cami-svg-sprite` sans doublon d'ID.

TESTS & CAS E/S
▸ `src/__tests__/iconsAndSymbols.test.ts` : conserver toutes les vérifications des `73` icônes + `4` symboles système sans doublon, vérifier le montage noyau synchrone de `ensureIconSpriteMounted(doc)` puis l'injection idempotente complète via `await ensureExtendedIconsMounted(doc)` atteignant exactement `77` symboles (`<= 280` l. pour `icons.ts`, zéro emoji corbeille).
▸ Vérifier les suites existantes : `viewFiltersAndZoomPanel.test.ts`, `shareChannelsPanel.test.ts`, `scopeModals.test.ts`, `universalRenderer.test.ts`, `appShell.test.ts`.

VÉRIFICATIONS (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 60s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=50000 src/__tests__/iconsAndSymbols.test.ts src/__tests__/viewFiltersAndZoomPanel.test.ts src/__tests__/shareChannelsPanel.test.ts src/__tests__/universalRenderer.test.ts src/__tests__/appShell.test.ts` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 45s npm run test:guard`

ACCEPTATION
- `dist/assets/index-*.js < 410 kB` (objectif `365–395 kB`, contre `491,16 kB` avant), zéro régression sur le premier écran et les panneaux paresseux.
- Tous tests verts, tous fichiers <= 26 Ko (cible <= 22 Ko), `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` mis à jour, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 2 : Tri SQL/RAM `rank_key`, contrats & calculs purs Drag & Drop WBS v1 (éléments imbriqués + adoption date cible) [Helium]

````
Prompt 2 : Tri SQL/RAM `rank_key`, contrats & calculs purs Drag & Drop WBS v1 (éléments imbriqués + adoption date cible) [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/contracts/` + `src/data-engine/` + `src/views/list/`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Corriger les causes racines moteur qui bloquaient le réordonnancement (tie-breaker SQL/RAM sans `rank_key` et clés `'n'` identiques), enrichir le contrat Vue Liste pour l'imbrication WBS et l'adoption de date par vue, et implémenter les fonctions pures complètes de planification Drag & Drop v1 (éléments racine et imbriqués, adoption date cible + décalage descendants, garde anti-cycle, verrou `dndNestingEnabled`, garde sélection texte souris).

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/contracts/plugins.ts` (l. 190–290), `src/data-engine/recordsQueryEngine.ts` (l. 170–230), `src/data-engine/recordsQueryRamHelpers.ts` (l. 195–250), `src/views/list/listViewWbsHelpers.ts`, `src/compute/rankKey.ts`, `reference_historique_v1/src/domain/hierarchyAndSelection.ts` (l. 2645–2810, lecture seule de référence métier v1).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ 1. Contrats (`src/contracts/plugins.ts`) :
  • Ajouter `ListRecordHierarchyDropPosition = 'before' | 'after' | 'inside' | 'root'`.
  • Ajouter `ListRecordHierarchyMove` : `{ readonly movedRecordId: UUIDv7; readonly targetRecordId: UUIDv7 | null; readonly position: ListRecordHierarchyDropPosition; readonly nextParentId: UUIDv7 | null; readonly rankUpdates: ReadonlyArray<{ readonly id: UUIDv7; readonly rankKey: string }>; readonly adoptedPrimaryDate: string | null; readonly descendantDateShiftDays: number; readonly blockedReason?: 'locked_noop' | 'forbidden'; }`.
  • Dans `ListViewProps` : ajouter `readonly adoptTargetDateOnDrop?: boolean;` (défaut `true` en Vue Liste ; conçu pour être `false` dans de futures vues mono-jour comme Vue Journée) et `readonly onMoveRecord?: (move: ListRecordHierarchyMove) => void;` (conserver `onReorderRecord` pour rétrocompatibilité).
▸ 2. Tie-breaker `rank_key ASC` (`src/data-engine/recordsQueryEngine.ts` & `src/data-engine/recordsQueryRamHelpers.ts`) :
  • Dans `recordsQueryEngine.ts` (construction `ORDER BY` pour `start_local`, `due_local`, `end_local`) : ajouter `r.rank_key ASC` avant `r.id ASC` (ex. `..., r.rank_key ASC, r.id ASC`).
  • Dans `recordsQueryRamHelpers.ts` (`compareRecordsByFacet`) : appliquer exactement le même tie-breaker `compareStr(a.rankKey, b.rankKey)` avant `compareStr(a.id, b.id)` afin que SQLite et RAM produisent un ordre strictement identique pour deux éléments partageant la même date.
▸ 3. Module pur de planification Drag & Drop WBS (`src/views/list/listViewDndPlan.ts` nouveau <= 14 Ko) :
  • `computeHierarchyHoverZone(clientY, rect, nestingEnabled)`: fidèle v1 (`<= 28 %` ➔ `'before'`, `>= 72 %` ➔ `'after'`, centre `28 %–72 %` ➔ `'inside'` si `nestingEnabled` vrai, sinon seuil `50 %` `'before'`/`'after'`).
  • `canAssignParentRecord(records, movedId, nextParentId)`: interdit `movedId === nextParentId` et tout cycle (un parent ne peut jamais devenir enfant de l'un de ses descendants à n'importe quelle profondeur).
  • `extractPrimaryDateYmd(record)` & `shiftYmdByDays(ymd, deltaDays)` & `diffYmdDays(fromYmd, toYmd)` : manipulent les dates calendaires `YYYY-MM-DD` (priorité `start_local`, sinon `due_local`, sinon `end_local`) sans dérive fuseau horaire (UTC pur).
  • `computeHierarchyMovePlan(params)` :
    - Détermine `nextParentId` selon `position` : `'inside'` ➔ `target.id`, `'root'` ➔ `null`, `'before'`/`'after'` ➔ `target.parentId ?? null`.
    - Vérifie le verrou `dndNestingEnabled === false` : si `position === 'inside'` ou `nextParentId !== (moved.parentId ?? null)`, retourne un statut `'locked_noop'` (zéro mutation silencieuse).
    - Vérifie `canAssignParentRecord` : si cycle, retourne un statut `'forbidden'`.
    - Calcule les nouvelles `rankUpdates` dans la fratrie cible (`siblings` filtrés sur `parentId === nextParentId`, hors `moved`) : essaie `generateRankKeyBetween(prevKey, nextKey)` ; **dès qu'il y a collision ou clés identiques (cas `'n'` / `'n'`), rééquilibre automatiquement la fratrie** via `rebalanceRankKeys` (ou retourne les `rankUpdates` pour toute la fratrie ordonnée) — zéro échec silencieux !
    - Calcule l'adoption de date cible si `adoptTargetDateOnDrop !== false` :
      * sur `'before'`/`'after'`/`'inside'` avec cible datée ➔ `adoptedPrimaryDate = extractPrimaryDateYmd(target)` et `descendantDateShiftDays = diffYmdDays(oldMovedDate, adoptedPrimaryDate)` (ou `0` si `moved` n'était pas daté) ;
      * sur `'root'` ou cible sans date ou `adoptTargetDateOnDrop === false` ➔ `adoptedPrimaryDate = null`, `descendantDateShiftDays = 0` (dates conservées).
  • `shouldSuppressElementDragForTextSelection(opts)` : fidèle v1 — autorise la sélection/copie de texte horizontale sur le titre à la souris, et bascule en drag dès que la souris sort verticalement de `>= 9 px` ou quitte le rectangle de la ligne.

TESTS & CAS E/S
▸ Nouveau `src/__tests__/listViewDndPlan.test.ts` couvrant :
  1. Réordonnancement entre deux éléments ayant tous deux `rankKey === 'n'` ➔ rééquilibrage propre sans exception, ordre final exact.
  2. Élément racine déposé `inside` un autre ➔ `nextParentId = target.id` + adoption date cible + `descendantDateShiftDays` exact.
  3. Élément déposé `before`/`after` un sous-élément ➔ adopte le même `nextParentId = target.parentId` + date cible.
  4. Sous-élément déplacé vers un autre parent (`inside` ou `before`/`after` enfant d'un autre parent) et sous-élément remonté à la racine (`'root'` ou `before`/`after` racine ➔ `nextParentId = null`, date conservée sur `'root'`).
  5. Garde anti-cycle (`parent` dans son propre petit-enfant ➔ `'forbidden'`) et verrou `dndNestingEnabled === false` (`'inside'` ou changement de parent ➔ `'locked_noop'`, réordonnancement même fratrie autorisé).
  6. Option `adoptTargetDateOnDrop: false` (prête pour future Vue Journée) ➔ `adoptedPrimaryDate === null` et `descendantDateShiftDays === 0`.
  7. Garde sélection texte souris (`< 9 px` dans le titre ➔ drag suspendu ; `>= 9 px` ou sortie du cadre ➔ drag autorisé).
▸ `src/__tests__/storageRepositories.test.ts` (ou test dédié) : vérifier que deux enregistrements à même `start_local` sont triés par `rank_key ASC` (en SQLite ET en RAM).

VÉRIFICATIONS (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 60s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=50000 src/__tests__/contractsZeroRuntime.test.ts src/__tests__/listViewDndPlan.test.ts src/__tests__/storageRepositories.test.ts` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 45s npm run test:guard`

ACCEPTATION
- Tie-breaker `rank_key ASC` aligné SQLite & RAM ; contrat `ListRecordHierarchyMove` + `adoptTargetDateOnDrop` propre (zéro runtime dans `src/contracts/`).
- Tous les cas de déplacement racine/imbriqué/sortie racine/anti-cycle/verrou/date cible/sélection texte prouvés par tests unitaires verts.
- Tous fichiers <= 26 Ko (cible <= 22 Ko), `dist/assets/index-*.js < 410 kB`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` mis à jour, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 3 : Drag & Drop complet des éléments Vue Liste (fidèle v1 : éléments imbriqués, adoption date cible, mixte sélection texte souris + appui long tactile `260 ms` & `1 Undo` atomique) [Helium]

````
Prompt 3 : Drag & Drop complet des éléments Vue Liste (fidèle v1 : éléments imbriqués, adoption date cible, mixte sélection texte souris + appui long tactile `260 ms` & `1 Undo` atomique) [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/views/list/` + `src/renderer/` + `src/theme/base.css` + `src/i18n/fr.json`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Brancher l'expérience complète de glisser-déposer des éléments en Vue Liste exactement comme en v1 : réordonnancement et imbrication vers/depuis les sous-éléments, zone de dépôt racine, adoption de la date cible + décalage des descendants datés, comportement mixte souris (sélection texte préservée sur le titre) + appui long tactile `260 ms` sans aucune poignée visible, badge flottant, autoscroll continu et annulation atomique en `1 Undo`.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/views/list/listViewDndPlan.ts`, `src/views/list/listViewRowRenderer.ts`, `src/views/list/index.ts`, `src/renderer/rendererWorkspaceCycle.ts` (l. 300–480), `src/renderer/rendererWorkspaceCycleHelpers.ts`, `src/theme/base.css` (l. 3200–3290), `src/i18n/fr.json` (l. 500–600), `reference_historique_v1/src/ui/views/listAndDailyViews.ts` (l. 1545–1740 et 2310–2540, référence visuelle/ergonomique lecture seule).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ 1. Contrôleur interactif DnD Vue Liste (`src/views/list/listViewDragAndDrop.ts` nouveau <= 18 Ko) :
  • Zéro poignée visible ; zéro interception sur `[data-list-toggle-done="true"]`, `[data-list-select="true"]`, boutons chevron/actions, liens ou champs de saisie.
  • **Mode Souris (mixte sélection texte v1)** :
    - Sur le titre texte, la sélection et copie texte à la souris restent libres ; dès un déplacement vertical franc (`>= 9 px`) ou sortie du cadre de la ligne (`shouldSuppressElementDragForTextSelection`), la sélection provisoire est nettoyée et le glisser-déposer démarre fluide.
    - Sur le reste de la ligne (hors cases/boutons), le drag démarre dès `>= 5 px` de mouvement.
  • **Mode Tactile (`260 ms` v1)** :
    - `touchstart` (1 doigt) arme un timer de `260 ms` ; tout mouvement `> 12 px` avant `260 ms` annule le drag pour laisser le scroll naturel intact.
    - Une fois le drag actif, `touchmove` avec `{ passive: false }` appelle `preventDefault()` et suit le doigt (`document.elementFromPoint`).
  • **Zones de dépôt & retours visuels v1** :
    - Détection live via `computeHierarchyHoverZone` (`before` / `inside` / `after`) + zone dédiée `.cami-hierarchy-root-dropzone` (affichée/activée dès qu'un sous-élément est glissé, permettant de le remonter à la racine `'root'`).
    - Classes live : `.is-dnd-dragging`, `.is-dnd-drop-before`, `.is-dnd-drop-after`, `.is-dnd-drop-inside`, `.is-dnd-drop-forbidden`, `.is-dnd-root-target`.
    - Badge flottant `#dnd-hierarchy-floating-badge` suivant le curseur/doigt (libellés i18n : *Déplacer avant*, *Déplacer après*, *Imbriquer dans*, *Remonter à la racine*, *Imbrication verrouillée*, *Déplacement impossible*).
    - Autoscroll continu `requestAnimationFrame` lorsque le pointeur approche des bords haut/bas du conteneur/viewport (`~64 px`) et suppression du `click` fantôme post-drag (`~300 ms`).
    - Nettoyage intégral dans `dispose()` (listeners `window`/`document`, timers, `rAF`, badge flottant).
▸ 2. Rendu Vue Liste (`src/views/list/listViewRowRenderer.ts` & `src/views/list/index.ts` — rester <= 22 Ko chacun) :
  • Poser `data-parent-id` et `data-primary-date` sur chaque ligne `[data-list-record-id]`.
  • Retirer l'ancien DnD partiel de `listViewRowRenderer.ts` et monter `createListViewDragAndDropController` dans `src/views/list/index.ts` avec la zone `.cami-hierarchy-root-dropzone` et `adoptTargetDateOnDrop: props.adoptTargetDateOnDrop ?? true`.
  • Respecter `dndNestingEnabled` lu dynamiquement depuis le conteneur/props (jamais de décalage d'état après clic sur le bouton `dnd_nesting`).
▸ 3. Mutation atomique `1 Undo` (`src/renderer/rendererWorkspaceCycleHelpers.ts` & `src/renderer/rendererWorkspaceCycle.ts`) :
  • Implémenter un helper pur (ex. `buildHierarchyMoveRecordPatches` dans `rendererWorkspaceCycleHelpers.ts` ou un mini helper dédié `src/renderer/hierarchyMoveHelpers.ts` <= 8 Ko si `rendererWorkspaceCycleHelpers.ts` > 20 Ko) qui prépare tous les `CanonicalRecord` modifiés en une seule passe :
    - applique `nextParentId` et toutes les `rankUpdates` de la fratrie ;
    - applique `adoptedPrimaryDate` sur l'élément déplacé (champ date principal + préservation de l'écart `end_local` si présent) ;
    - si `descendantDateShiftDays !== 0`, décale automatiquement tous les descendants datés de l'élément déplacé du même nombre de jours ;
    - si l'élément déplacé est actif (`statusCode !== 'termine'`), rouvre les ancêtres cibles éventuellement marqués `termine` (fidèle v1).
  • Câbler `onMoveRecord` dans `rendererWorkspaceCycle.ts` :
    - si `move.blockedReason === 'locked_noop'` ou `'forbidden'`, notifier discrètement l'utilisateur (sans mutation) ;
    - sinon exécuter une **seule commande atomique réversible (`1 Undo`)** via `commandBus` (mettant à jour le lot complet de records et restaurant exactement les états `before` au `Undo`), ajouter `move.nextParentId` dans `expandedWbsIds` pour déplier automatiquement le parent cible, puis rafraîchir la Vue Liste.
▸ 4. Styles & I18n (`src/theme/base.css` & `src/i18n/fr.json`) :
  • Ajouter les styles sobres et lisibles pour `.is-dnd-dragging`, `.is-dnd-drop-before`, `.is-dnd-drop-after`, `.is-dnd-drop-inside`, `.is-dnd-drop-forbidden`, `.cami-hierarchy-root-dropzone` et `#dnd-hierarchy-floating-badge` (respect thème clair/sombre).
  • Ajouter les clés i18n `listView.dnd_*` dans `src/i18n/fr.json`.

TESTS & CAS E/S (couture réelle)
▸ `src/__tests__/listView.test.ts` :
  • Vérifier le montage de `.cami-hierarchy-root-dropzone`, `data-parent-id`, `data-primary-date`, l'émission de `onMoveRecord` pour `before`, `inside`, `after` et `root`, la non-interception des cases `[data-list-toggle-done="true"]` et `[data-list-select="true"]`, et le nettoyage propre de `#dnd-hierarchy-floating-badge` sur `unmount()`.
▸ `src/__tests__/carnet1CoreFlow.test.ts` :
  • Scénario complet sur moteur SQLite + `CommandBus` :
    1. Déplacer élément A (`2026-06-01`, avec sous-élément A1 du `2026-06-03`) en `inside` d'un parent B (`2026-06-10`, initialement replié) ➔ `A.parentId === B.id`, `A` adopte `2026-06-10`, `A1` est décalé au `2026-06-12` (`+9 j`), `B` est déplié automatiquement.
    2. Déplacer `A1` vers `'root'` ➔ `A1.parentId === null` et date conservée (`2026-06-12`).
    3. Déclencher `Undo` ➔ tout revient exactement à l'état antérieur en **un seul Undo** (hiérarchie, `rankKey` et dates).

VÉRIFICATIONS (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 60s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=50000 src/__tests__/listViewDndPlan.test.ts src/__tests__/listView.test.ts src/__tests__/carnet1CoreFlow.test.ts` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 45s npm run test:guard`

ACCEPTATION
- Drag & Drop des éléments Vue Liste 100 % fonctionnel (racine, imbrication vers/depuis sous-éléments, remontée racine, adoption date cible + décalage descendants, verrou `dnd_nesting`, sélection texte souris préservée, tactile `260 ms`, `1 Undo` atomique).
- Tous tests verts, tous fichiers <= 26 Ko (cible <= 22 Ko), `dist/assets/index-*.js < 410 kB`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` mis à jour, `APP_VERSION` = `v2.0.0.0` inchangée.
````

---

## Prompt 4 : En-tête (icônes v1, clic logo ➔ Ligne 2 sans chevron `▴`/`▾`, bouton `dnd_nesting`), Drag & Drop paresseux (`Option 5A`) Ligne 2 + Modale 1 (+ Réinitialiser) & Recette Chromium complète [Helium]

````
Prompt 4 : En-tête (icônes v1, clic logo ➔ Ligne 2 sans chevron `▴`/`▾`, bouton `dnd_nesting`), Drag & Drop paresseux (`Option 5A`) Ligne 2 + Modale 1 (+ Réinitialiser) & Recette Chromium complète [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/` + `src/renderer/` + `src/theme/base.css` + `src/i18n/fr.json`
VERSION : v2.0.0.0 (inchangée — ne jamais incrémenter APP_VERSION)

OBJECTIF
Rétablir les icônes Clay 3D exactes de la v1 sur les boutons de menu, retirer définitivement le chevron `▴`/`▾` de la Ligne 2 afin que le clic sur l'icône tout à gauche de la Ligne 1 (`#brand-logo`) fasse disparaître ou apparaître totalement la Ligne 2 (Ligne 1 figée, réservée au développeur), activer le glisser-déposer paresseux (`Option 5A`, `0 Ko` boot) sur tous les boutons de la Ligne 2 et dans Modale 1 (+ « Réinitialiser l'ordre par défaut »), puis exécuter la recette Chromium complète desktop & mobile.

LECTURES PRÉALABLES
▸ Profil 1 : `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Fichiers ciblés : `src/renderer/headerToolbarBuilder.ts`, `src/ui-kit/headerOptionM1.ts`, `src/ui-kit/headerOptionM1Helpers.ts`, `src/ui-kit/modalsGlobalAndDevice.ts`, `src/renderer/rendererChromeMount.ts` (l. 220–430), `src/renderer/shellModalsBridge.ts` (l. 120–260), `src/theme/base.css` (autour `.cami-header`), `src/i18n/fr.json` (sections `nav.*` et `modal1.*`).

FICHIERS & SPÉCIFICATIONS (seuil préventif <= 22 Ko / plafond dur 26 Ko)
▸ 1. Rétablissement exact des 8 icônes Clay 3D v1 (`src/renderer/headerToolbarBuilder.ts` & `src/ui-kit/headerOptionM1Helpers.ts`) :
  • Corriger les icônes divergentes pour correspondre exactement à la v1 :
    - `new_element` : `'1B'` ➔ `'25B'` (cercle vert `+`)
    - `display_filters` : `'2B'` ➔ `'17B'` (entonnoir filtres)
    - `tools` : `'3B'` ➔ `'57B'` (engrenage outils)
    - `show_completed` : `'40B'` ➔ `'8B'` (œil + coche)
    - `show_recurrences` : `'42B'` ➔ `'9B'` (double flèche boucle)
    - `select_all` : `'41B'` ➔ `'10B'` (double case cochée)
    - `dnd_nesting` : `'12B'` ➔ `'11B'` (imbrication + cadenas, avec classe `.is-nesting-locked` quand `!ctx.dndNestingEnabled` et infobulle explicite activée/verrouillée)
    - `print` : `'14B'` ➔ `'29B'` (imprimante)
  • Conserver : `quick_voice: '26B'`, `rename_carnet: '5B'`, `save_now: '6B'`, `toggle_expand_all: '13B'`, `sort_order: '18B'`, `quick_zoom: '33B'`, `vault_lock: '3B'`, `trash: trashIcon: true` (`.trash-icon-svg`, zéro emoji).
  • Appliquer aussi `'25B'`, `'17B'`, `'57B'` dans `defaultToolbarActions` (`headerOptionM1Helpers.ts`).
▸ 2. En-tête Ligne 1 figée & bascule totale Ligne 2 par clic sur `#brand-logo` (`src/ui-kit/headerOptionM1.ts`, `src/ui-kit/headerOptionM1Helpers.ts`, `src/theme/base.css`) :
  • **Ligne 1 non modifiable par l'utilisateur** (aucun attribut draggable ni gestionnaire de réorganisation sur Ligne 1).
  • **Retirer définitivement le bouton chevron `.cami-toolbar-toggle` (`▴`/`▾`)** de la Ligne 2.
  • Envelopper le logo SVG `#brand-logo` (tout à gauche de la Ligne 1) dans un `<button type="button" class="cami-header-brand-btn" data-action="toggle-toolbar">` (conservant strictement `id="brand-logo"` sur le `<svg>` interne) avec `aria-expanded` et `title` dynamique (*Masquer / Afficher la barre d'outils*) :
    - Au clic, basculer `toolbarCollapsed`, appeler `props.onToggleToolbar?.(toolbarCollapsed)` et re-rendre.
    - Quand `toolbarCollapsed === true` (ou `!shouldShow`), **ne pas monter `.cami-header-toolbar` dans le DOM du tout** (disparition totale de la Ligne 2 à l'écran, pas seulement de son contenu), poser `data-toolbar-collapsed="true"` sur `<header>` et mettre à jour `--cami-header-total-height` (`56px` / hauteur réelle de Ligne 1 seule).
  • Corriger `orderToolbarActions` (`headerOptionM1Helpers.ts`) : lorsque `menuPrefs.actionOrder` contient des IDs, respecter **strictement l'ordre exact défini par l'utilisateur** pour TOUS les boutons de la Ligne 2 (sans regrouper de force `essential`/`pinned` devant les autres).
  • Ajouter `readonly onReorderToolbarActions?: (nextOrder: readonly string[]) => void;` dans `HeaderOptionM1Props`.
▸ 3. Moteur Drag & Drop paresseux des boutons (`Option 5A`, `src/ui-kit/menuDragAndDrop.ts` nouveau <= 12 Ko) :
  • Chargé **uniquement via `import('./menuDragAndDrop.ts')` au premier `pointerdown` ou `dragstart`** sur `.cami-header-toolbar-items` (Ligne 2) ou sur la liste des boutons dans Modale 1 (`0 Ko` ajouté au bundle initial `index-*.js`).
  • **Ligne 2 (horizontal)** : glisser-déposer libre sur tous les boutons `[data-action-id]` (souris dès `>= 5 px` + appui long tactile `260 ms` avec `touchmove { passive: false }`), indicateur visuel d'insertion avant/après (`.is-menu-drop-before`, `.is-menu-drop-after`, `.is-menu-dragging`), suppression du `click` fantôme post-drag et appel immédiat `onReorderToolbarActions(nextOrder)` (ne déplace jamais le sélecteur de vue ni le bouton `…`).
  • **Modale 1 (vertical)** : glisser-déposer vertical des lignes de boutons de la Ligne 2 (souris + tactile `260 ms`) synchronisé avec les boutons clavier `↑`/`↓`.
▸ 4. Modale 1 & persistance immédiate (`src/ui-kit/modalsGlobalAndDevice.ts`, `src/renderer/rendererChromeMount.ts`, `src/renderer/shellModalsBridge.ts`, `src/i18n/fr.json`) :
  • Aligner le catalogue de personnalisation Modale 1 sur les **16 boutons de la Ligne 2** (avec leurs icônes Clay 3D v1 et libellés i18n, sans les boutons figés de Ligne 1), tous déplaçables librement.
  • Ajouter le bouton **« Réinitialiser l'ordre par défaut »** (`data-action="reset-menu-order"`) dans la section *Menus & boutons* de Modale 1.
  • Câbler `onReorderToolbarActions` dans `rendererChromeMount.ts` pour persister immédiatement `user_profile.menuPrefs.actionOrder` via `shellModalsBridge` / `dataPort` et mettre à jour l'en-tête en direct.

TESTS & CAS E/S (couture réelle)
▸ `src/__tests__/navigationShell.test.ts` & `src/__tests__/appShell.test.ts` :
  • Vérifier l'absence totale de `.cami-toolbar-toggle` ; vérifier que cliquer sur `.cami-header-brand-btn` (contenant `#brand-logo`) fait disparaître totalement `.cami-header-toolbar` du DOM (`querySelector('.cami-header-toolbar') === null`) puis la fait réapparaître au second clic.
  • Vérifier les `8` icônes Clay 3D v1 rétablies (`25B`, `17B`, `57B`, `8B`, `9B`, `10B`, `11B`, `29B`) et que `orderToolbarActions` autorise le placement libre de n'importe quel bouton (y compris `new_element`, `trash`, `dnd_nesting`).
▸ `src/__tests__/scopeModals.test.ts` & nouveau `src/__tests__/menuDragAndDrop.test.ts` :
  • Vérifier le DnD horizontal Ligne 2 (réordonnancement + appel `onReorderToolbarActions` + non-déclenchement du clic après drop), le DnD vertical en Modale 1, le catalogue complet de Ligne 2 et le bouton « Réinitialiser l'ordre par défaut ».

VÉRIFICATIONS & RECETTE NAVIGATEUR RÉEL (disjoncteurs anti-gel obligatoires)
▸ Avant chaque commande, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 60s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=50000 src/__tests__/navigationShell.test.ts src/__tests__/scopeModals.test.ts src/__tests__/menuDragAndDrop.test.ts src/__tests__/appShell.test.ts` ➔ `timeout -k 3 130s npm test` ➔ `timeout -k 3 30s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 45s npm run test:guard`
▸ Recette interactive Chromium (`timeout -k 2 10s playwright-cli close-all` avant/après, `1280×800` + `390×844`, `0` erreur console) sur `http://localhost:3000` :
  1. Vérifier les icônes Clay 3D v1 des boutons de la Ligne 2 et l'absence du chevron `▴`/`▾`.
  2. Cliquer sur le logo tout à gauche de la Ligne 1 (`#brand-logo`) ➔ la Ligne 2 disparaît totalement de l'écran ; recliquer ➔ elle réapparaît intégralement.
  3. Glisser-déposer un bouton de la Ligne 2 à une nouvelle position, recharger la page ➔ l'ordre personnalisé est conservé ; ouvrir Modale 1 ➔ réordonner par glisser-déposer puis tester « Réinitialiser l'ordre par défaut ».
  4. En Vue Liste : (a) activer le bouton `dnd_nesting` (`11B`), glisser un élément daté `inside` un autre élément à une autre date ➔ imbrication + dépliage auto du parent + adoption de la date cible + décalage des sous-éléments ; (b) sortir un sous-élément vers la zone racine ➔ redevient racine ; (c) désactiver `dnd_nesting` ➔ imbrication bloquée, réordonnancement même niveau conservé ; (d) `1 Undo` annule proprement ; (e) sélection texte à la souris sur un titre préservée.

ACCEPTATION
- Icônes v1 rétablies, zéro chevron `▴`/`▾`, clic logo ➔ disparition/apparition totale de la Ligne 2, Ligne 1 figée, DnD paresseux (`Option 5A`) Ligne 2 + Modale 1 + Réinitialiser persisté, DnD éléments Vue Liste fidèle v1 vérifié en Chromium.
- Tous tests verts, tous fichiers <= 26 Ko (cible <= 22 Ko), `dist/assets/index-*.js < 420 kB` (largement `< 500 kB`), `0` erreur console desktop & mobile, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/ETAT_REPRISE.md` synchronisés, `APP_VERSION` = `v2.0.0.0` inchangée.
````
