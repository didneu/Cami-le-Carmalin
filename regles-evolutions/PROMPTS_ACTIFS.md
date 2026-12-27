# Prompts d'Exécution Actifs — Étape 4 · Tranche `4.2` (`Option 10A`)

> **Périmètre :** Tranche **`4.2`** (`PLAN_ETAPE_4_DAG_TRANCHES.md §3.1`) — Multi-instanciation `100 %` uniforme (`Option M1`), solde dette **`AG-09`**, Brique E `etats_personnalises` (paresseuse `import()`), Modale 3 multi-instances, `Affichage & Filtres` + Vue Liste par instance, et modèle canonique réutilisable « Zéro Trace » (`5` surfaces) : `7` prompts de code/tests courts + `1` seul court `Prompt 8 (N+1)` unique `[Neon]` (`GABARITS_AUDITS.md §1–§2`).
> **Discipline :** `1` prompt = `1` nouveau chat vierge · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` (inchangée)** · Progression visible `▶ <Lot/Test> — <repère bref> (max <N>s)` · Budget boot `dist/assets/index-*.js < 500 kB` · Push GitHub après chaque prompt.

---

## Prompt 1 : Socle `Option M1` 100 % uniforme, Contrats, `CommandBus`, `DataDictionary` & Solde `AG-09` [Helium]

````
Prompt 1 : Socle `Option M1` 100 % uniforme, Contrats, `CommandBus`, `DataDictionary` & Solde `AG-09` [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/contracts/` ➔ `src/compute/` ➔ `src/kernel/` ➔ `src/i18n/` + `templateRegistry.ts` (Lot `4.2.1`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Rendre la multi-instanciation `100 %` uniforme dès la 1ʳᵉ instance (`<briqueId>:<uuidv7>` + `instanceLabel` libre éditable) sur les contrats, `moduleKeyUtils` (solde `AG-09`), `CommandBus`, `DataDictionary` et `createCarnetFromBlueprint()`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/plugins.ts` (l. 1–165), `src/compute/moduleKeyUtils.ts`, `src/kernel/commandBusBriquesAndTrash.ts` (l. 1–230), `src/i18n/dataDictionary.ts` (l. 120–260), `src/renderer/templateRegistry.ts` (l. 1–145), `src/__tests__/architectureCanonicalGuard.ts` (l. 220–290).
▸ `[voir REGLES_CONCEPTION_DEV.md §4.2]` et `[voir PLAN_ETAPE_4_DAG_TRANCHES.md §3.1]` (`4.2` + `AG-09`).

FICHIERS & SPÉCIFICATIONS
▸ `src/contracts/plugins.ts` (`0` o runtime) :
  • Ajouter `ViewEtatBadgeItem` (`id`, `label`, `toneId: CarnetToneId`, `order: number`) et `ViewEtatBadgeDescriptor` (`instanceId`, `instanceLabel`, `showBadgeBeforeStatus: boolean`, `items: readonly ViewEtatBadgeItem[]`), puis exposer `readonly etatInstances?: readonly ViewEtatBadgeDescriptor[]` sur `ViewMountContext` (zéro import `views ➔ briques`).
  • Exposer `readonly instanceLabel?: string` optionnel sur le contexte de montage de brique (`BriqueMountContext`) pour afficher l'intitulé libre de l'instance.
▸ `src/compute/moduleKeyUtils.ts` *(solde `AG-09`)* :
  • Aligner `MULTI_INSTANCE_BRIQUE_IDS` et sa JSDoc sur `REGLES_CONCEPTION_DEV.md §4.2` (conserver les IDs canoniques vérifiés par `architectureCanonicalGuard.ts` et `kernelFoundation.test.ts`), ajouter `ACTIVE_MULTI_INSTANCE_BRIQUE_IDS_V2 = ['etats_personnalises', 'categories'] as const`.
  • Ajouter les helpers purs : `ensureCanonicalModuleKey(briqueIdOrKey, uuidFactory?)` (force `<briqueId>:<uuidv7>` dès la 1ʳᵉ instance pour toute brique multi-instance), `listInstanceKeysForBrique(enabledModules, briqueId)` et `normalizeInstanceLabel(raw, fallback, maxLen = 48)`.
▸ `src/kernel/commandBusBriquesAndTrash.ts` :
  • Dans `execBriqueEnableStep`, si `isMultiInstanceBrique(parsed.briqueId)` et `parsed.instanceId === null`, générer automatiquement `buildBriqueInstanceKey(parsed.briqueId, generateUuidV7())` pour garantir `Option M1` `100 %` uniforme dès la 1ʳᵉ instance ; initialiser `space.payload[moduleKey].instanceLabel` si absent.
  • Garantir que `brique.purge_zero_trace` retire strictement la seule `moduleKey` ciblée de `enabledModules` et `space.payload` sans affecter les autres instances de la même brique.
▸ `src/i18n/dataDictionary.ts` :
  • Dans `isEntryVisibleInScope`, lorsque `entry.briqueId.includes(':')`, exiger la présence exacte `enabledBriques.has(entry.briqueId)` (sans repli sur le `briqueId` nu qui fuiterait une instance purgée).
  • Dans `purgeBriqueEntries(carnetId, target)`, supprimer toutes les entrées dont `entry.briqueId === target || entry.fieldId.startsWith(`${target}.`)` en préservant toute autre instance (`categories:<uuid2>`, `etats_personnalises:<uuid2>`).
▸ `src/renderer/templateRegistry.ts` :
  • Dans `createCarnetFromBlueprint()`, convertir automatiquement toute brique multi-instance en `<briqueId>:<uuidv7>` avec `instanceLabel` par défaut dans `payload[instanceKey]` ; vérifier que le modèle `#1` (`01-carnet-echeances.json`) ne pré-coche PAS `etats_personnalises`.

TESTS & CAS E/S
▸ Étendre `src/__tests__/computeTimeAndModules.test.ts`, `src/__tests__/commandBusAndUndo.test.ts`, `src/__tests__/i18nAndDictionary.test.ts` et `src/__tests__/templateCarnet1.test.ts` :
  • Activation de `etats_personnalises` ou `categories` sans `instanceId` produit toujours `<briqueId>:<uuidv7>` ; création de `2` instances puis purge `inst1` laisse `inst2` intacte dans `enabledModules` et `DataDictionary` ; `createCarnetFromBlueprint()` sur `#1` qualifie `categories:<uuidv7>` et laisse `etats_personnalises` absente.

VÉRIFICATIONS
▸ Avant chaque exécution, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=40000 src/__tests__/contractsZeroRuntime.test.ts src/__tests__/computeTimeAndModules.test.ts src/__tests__/commandBusAndUndo.test.ts src/__tests__/i18nAndDictionary.test.ts src/__tests__/templateCarnet1.test.ts`

ACCEPTATION
- `Option M1` `100 %` uniforme actif dès la 1ʳᵉ instance, `AG-09` aligné côté code, `contractsZeroRuntime` & `test:guard` verts, chaque fichier `<= 22 Ko`, `APP_VERSION` inchangée `v2.0.0.0`.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 2 : Scission préventive `recordsRepository ➔ briqueFacetMaintenance`, Migration `categories ➔ categories:<uuidv7>` & Filtres Facettes [Neon]

````
Prompt 2 : Scission préventive `recordsRepository ➔ briqueFacetMaintenance`, Migration `categories ➔ categories:<uuidv7>` & Filtres Facettes [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/data-engine/` + `src/briques/categories/categoriesHelpers.ts` (Lot `4.2.2`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Scinder préventivement `recordsRepository.ts` (`24,7 Ko ➔ <= 19,5 Ko`) vers `briqueFacetMaintenance.ts`, livrer la migration transparente et idempotente des modules `categories` nus (`4.1b`) vers `categories:<uuidv7>`, renforcer la purge « Zéro Trace » (`enabledModules` + `links` scopés) et activer le filtrage multi-valeurs sur facettes dans `DataWorker`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/data-engine/recordsRepository.ts` (l. 390–498), `src/data-engine/dataWorkerHandlers.ts` (l. 130–185, 340–410), `src/data-engine/recordsQueryRamHelpers.ts`, `src/briques/categories/categoriesHelpers.ts` (l. 130–239).
▸ `[voir REGLES_CONCEPTION_DEV.md §3.3 & §4.2]` (zéro interpolation SQL de nom de table, compatible `tsconfig.worker.json`).

FICHIERS & SPÉCIFICATIONS
▸ `src/data-engine/briqueFacetMaintenance.ts` *(nouveau, `<= 18 Ko`, compatible `tsconfig.worker.json`, zéro interpolation SQL de nom de table)* :
  • Reprendre `purgeBriqueFacetZeroTrace(driver, carnetId, briqueIdOrInstanceId, ctx)` depuis `recordsRepository.ts` et l'enrichir sur deux points Zéro Trace :
    1) Retirer aussi `facetKey` de `space.payload.enabledModules` (et `field_hlc_json` correspondant) afin qu'un rejeu `DeltaSync` distant soit `100 %` Zéro Trace ;
    2) Poser un tombstone (`deleted_at = ctx.hlc`) sur tout lien scopé (`scope_carnet_id = carnetId AND deleted_at IS NULL`) dont `relation_type = facetKey` ou `relation_type LIKE '<escaped>:%'` (en plus des branches `acteurs`/`ressources`).
  • Ajouter `migrateLegacyBareMultiInstanceModules(driver, carnetId, ctx)` et `migrateAllLegacyBareMultiInstanceModules(driver, resolveCtx)` :
    - Détecte tout module multi-instance nu (ex. `'categories'`) dans `spaces.payload.enabledModules`, `spaces.payload['categories']` ou `records.facets_json['categories']`.
    - Convertit atomiquement dans une transaction SQLite vers `'categories:<uuidv7>'` : `spaces.payload.enabledModules`, `spaces.payload[newKey]` (avec `instanceLabel` par défaut si absent), `spaces.field_hlc_json`, `records.facets_json`, `records.field_hlc_json` et `derived_field_values` (`field_key`), puis ré-indexe `records_fts`.
    - Strictement idempotent : `0` écriture SQL et `0` op `sync_journal` si aucun module nu n'existe.
▸ `src/data-engine/recordsRepository.ts` *(réduit à `<= 19,5 Ko`)* :
  • Retirer l'implémentation déplacée et ré-exporter `purgeBriqueFacetZeroTrace` (et `PurgeBriqueFacetResult`) depuis `./briqueFacetMaintenance.ts` pour rétrocompatibilité totale.
▸ `src/data-engine/dataWorkerHandlers.ts` *(+4 l., rester `<= 20 Ko`)* :
  • Appeler `migrateAllLegacyBareMultiInstanceModules(driver, () => deps.resolveSyncContext(driver))` dans `handleInit` (si `isHealthy`, juste après `purgeExpiredFormDrafts`) et après `importCanonicalBackupZip`.
▸ `src/data-engine/recordsQueryRamHelpers.ts` :
  • Dans `matchesFacetFilters`, accepter un tableau non vide de valeurs attendues (sémantique OU, ex. `facetFilters: { 'etats_personnalises:<uuid>.etatId': ['en_cours', 'bloque'] }`) quand la valeur de la facette est scalaire (ou intersection si tableau), en conservant le comportement exact existant pour les scalaires.
▸ `src/briques/categories/categoriesHelpers.ts` :
  • Enregistrer `briqueId: facetKey` (au lieu de `'categories'` nu) dans `registerCategoriesDataDictionaryEntries` afin que la purge `DataDictionary` d'une instance `categories:<uuid1>` n'efface ni ne laisse aucune trace vis-à-vis de `categories:<uuid2>`.
  • Lire/préserver `instanceLabel` dans la configuration de l'instance `categories:<uuid>`.

TESTS & CAS E/S
▸ Étendre `src/__tests__/storageRepositories.test.ts` et `src/__tests__/briquesCategoriesRecurrences.test.ts` :
  • Carnet `4.1b` avec `'categories'` nu (`spaces.payload`, `records.facets`, `derived_field_values`) migré vers `'categories:<uuidv7>'` à l'init `DataWorker`, `0` écriture au 2ᵉ appel (idempotence), données intactes ;
  • `purgeBriqueFacetZeroTrace` sur `inst1` nettoie `records.facets`, `spaces.payload`, `enabledModules`, `derived_field_values` et `links` scopés de `inst1` en laissant `inst2` intacte ;
  • `queryRecordsPage` filtre correctement sur tableau multi-valeurs `facetFilters` et trie par `sortBy: 'facet'` sur `sortFacetKey: '<instanceId>.order'`.

VÉRIFICATIONS
▸ Avant chaque exécution, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 50s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=45000 src/__tests__/storageRepositories.test.ts src/__tests__/dataWorkerRpc.test.ts src/__tests__/briquesCategoriesRecurrences.test.ts`

ACCEPTATION
- `recordsRepository.ts <= 20 Ko`, `briqueFacetMaintenance.ts <= 18 Ko`, `tsconfig.worker.json` vert, zéro interpolation SQL de nom de table, migration `4.1b ➔ 4.2` idempotente prouvée sur `node:sqlite`, `APP_VERSION` inchangée `v2.0.0.0`.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 3 : Brique E `src/briques/etats-personnalises/` (Paresseuse `import()`), Clés `fr.json` & Styles `src/theme/` [Helium]

````
Prompt 3 : Brique E `src/briques/etats-personnalises/` (Paresseuse `import()`), Clés `fr.json` & Styles `src/theme/` [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/briques/etats-personnalises/` + `src/i18n/fr.json` + `src/theme/` (Lot `4.2.3`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Implémenter la Brique E autonome `etats_personnalises` (`allowMultipleInstances: true`, chargement paresseux, `5` modèles prédéfinis + `Vierge`, couleurs via tokens `src/theme/` `toneId: '1'..'12'` sans hex en dur, badge configurable avant le statut, double confirmation changement modèle, `unmount()` `0 ms`, `DataDictionary`), ses clés `fr.json` et son habillage CSS.

LECTURES PRÉALABLES
▸ Profil 1 + `src/briques/categories/index.ts` (l. 1–160), `src/briques/categories/categoriesHelpers.ts` (l. 1–120), `src/theme/tokens.css` (l. 1–95), `src/theme/base.css` (fin 80 l.), `src/i18n/fr.json` (fin 80 l.).
▸ Pointeur métier optionnel : `/reference_historique_v1/src/domain/modulesAndStates.ts` (l. 1–110 uniquement, pour les `5` modèles métier — convertir impérativement toute couleur hex en `toneId: '1'..'12'`).

FICHIERS & SPÉCIFICATIONS
▸ `src/briques/etats-personnalises/etatsHelpers.ts` *(nouveau, `<= 16 Ko`, zéro hex en dur)* :
  • Types `EtatTemplateId = 'vierge' | 'standard' | 'achats_ventes' | 'locations_prets' | 'etat_materiel'`, `EtatItem` (`id`, `label`, `toneId: CarnetToneId`, `order`), `EtatInstanceConfig` (`instanceLabel`, `templateId`, `showBadgeBeforeStatus: boolean`, `items: EtatItem[]`), `EtatRecordFacet` (`etatId`, `label`, `toneId: CarnetToneId`, `order`).
  • Catalogue `ETAT_TEMPLATES` (`vierge` vide + `4` modèles prédéfinis complets avec `toneId` `'1'..'12'` uniquement).
  • Helpers purs : `normalizeEtatInstanceConfig(raw, fallbackLabel)`, `applyEtatTemplate(config, templateId)`, `upsertEtatItem` / `removeEtatItem` / `reorderEtatItem`, `extractRecordEtatFacet(record, facetKey)`, `registerEtatsDataDictionaryEntries(dict, carnetId, facetKey, config)` (`briqueId: facetKey`, champs `<facetKey>.etatId`, `<facetKey>.label`, `<facetKey>.order`), `detecterUsageDansDonnees`, `preparerDestinationAvantTransfert` (clonage config/états si absent sur destination).
▸ `src/briques/etats-personnalises/index.ts` *(nouveau, `<= 18 Ko`, export `default` + nommé, zéro singleton global)* :
  • `BriquePlugin` avec `id: 'etats_personnalises'`, `allowMultipleInstances: true`, `defaultEnabledOnBlankCarnet: false`.
  • Stockage des montages actifs dans une `Map<string, { container: HTMLElement; abort: AbortController }>` indexée par `instanceKey` (permettant `N` instances simultanées indépendantes).
  • Mode sélecteur d'élément : libellé de l'instance (`instanceLabel`), boutons/puces d'états accessibles (`aria-pressed`, `data-carnet-tone`), bouton *Aucun*, respect strict `ctx.readOnly` (zéro écriture si vrai).
  • Mode configuration (`ctx.mode === 'settings'`) : édition `instanceLabel`, sélecteur de modèle avec **double confirmation** (`openConfirmModal` injecté ou callback `onConfirmTemplateChange`) avant écrasement si `items.length > 0`, case *Afficher en badge juste à gauche du statut*, ajout/renommage/couleur (`1..12`)/réordonnancement/suppression d'état.
  • `unmount(instanceId?)` : `abort()`, `container.replaceChildren()`, retrait de la `Map` (`0` nœud, `0` écouteur, `0 ms`).
▸ `src/i18n/fr.json` : ajouter les clés `brique.etats_personnalises.*`, `modal3.add_instance`, `modal3.instance_label`, `modal3.purge_instance_*`, `modal3.confirm_template_change_*`, `filters.etat_*` (zéro texte métier en dur en TS).
▸ `src/theme/base.css` (+ `src/theme/print.css` `4` l.) : styles `.cami-brique-etat-*`, `.cami-list-etat-badge` (badge compact à gauche du statut coloré via `[data-carnet-tone="1..12"]`), `.cami-module-instance-*` (contraste `>= 4,5:1`, cible `>= 44×44 px` mobile, impression propre).

TESTS & CAS E/S
▸ Créer `src/__tests__/briqueEtatsPersonnalises.test.ts` et l'ajouter à `package.json` (`test`, `test:ui`) :
  • `5` modèles (dont `vierge`), zéro couleur hex dans les configs/facets, `2` instances simultanées isolées (`inst1` et `inst2`), double confirmation refusée ➔ modèle inchangé / acceptée ➔ modèle appliqué, `readOnly: true` bloque toute mutation, `unmount(inst1)` libère `inst1` (`0` nœud / `0` écouteur) sans toucher `inst2`, `DataDictionary` scopé par `facetKey`, `preparerDestinationAvantTransfert`.

VÉRIFICATIONS
▸ Avant chaque exécution, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 45s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=40000 src/__tests__/briqueEtatsPersonnalises.test.ts src/__tests__/i18nAndDictionary.test.ts src/__tests__/themeAndZoom.test.ts`

ACCEPTATION
- Brique E `100 %` autonome (`<= 18 Ko`/fichier), `0` import inter-briques, `0` couleur hex en TS, `unmount()` `0 ms`, `test:guard` vert, `APP_VERSION` inchangée `v2.0.0.0`.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 4 : Modale 3 Multi-Instances (`[ + Ajouter une instance ]`, Renommage, Purge `Option B` Isolée) & Pont Carnet [Hydrogen]

````
Prompt 4 : Modale 3 Multi-Instances (`[ + Ajouter une instance ]`, Renommage, Purge `Option B` Isolée) & Pont Carnet [Hydrogen]

MODÈLE IA : Hydrogen (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/` + `src/renderer/shellCarnetSettingsMapper.ts` & `shellModalsBridge.ts` (Lot `4.2.4`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Doter Modale 3 (*Sélection de modules*) de la gestion multi-instances complète (`[ + Ajouter une instance ]` sur `etats_personnalises` et `categories`, renommage `instanceLabel`, configuration d'états avec double confirmation avant changement de modèle, purge chirurgicale `Option B` strictement isolée par instance) tout en préservant le chargement paresseux de Modale 3 (`0` o dans le bundle boot).

LECTURES PRÉALABLES
▸ Profil 1 + `src/ui-kit/modalCarnetTypes.ts`, `src/ui-kit/modalCarnetConfigTabs.ts` (l. 1–120), `src/ui-kit/modalsCarnetAndShared.ts`, `src/renderer/shellCarnetSettingsMapper.ts`, `src/renderer/shellModalsBridge.ts` (l. 220–415).
▸ `[voir REGLES_UI_UX.md §1–§2.4]` (double confirmation purge `Option B`, `.trash-icon-svg`, cibles tactiles `>= 44×44 px`, zéro texte en dur).

FICHIERS & SPÉCIFICATIONS
▸ `src/ui-kit/modalCarnetTypes.ts` :
  • Ajouter `CarnetModuleInstanceDraft` (`instanceId: string`, `briqueId: 'etats_personnalises' | 'categories'`, `instanceLabel: string`, `config: JsonObject`) et `readonly moduleInstances?: readonly CarnetModuleInstanceDraft[]` dans `CarnetSettingsData`.
  • Ajouter les callbacks optionnels `onPurgeModuleInstance?: (instanceId: string) => Promise<void> | void` et `createInstanceId?: (briqueId: 'etats_personnalises' | 'categories') => string`.
▸ `src/ui-kit/modalCarnetInstancesTab.ts` *(nouveau, `<= 18 Ko`, chargé uniquement en paresseux via `modalsCarnetAndShared.ts`, zéro import `src/briques/`)* :
  • Pour chaque brique multi-instance active v2 (`etats_personnalises` et `categories`), afficher un bouton `[ + Ajouter une instance ]` et la liste de ses instances indépendantes :
    - Champ texte éditable `instanceLabel` ;
    - Panneau de configuration inline : pour `etats_personnalises`, sélecteur de modèle (`vierge`, `standard`, `achats_ventes`, `locations_prets`, `etat_materiel`) avec **double confirmation** (`openConfirmModal`) avant écrasement d'états existants, case *Afficher en badge juste à gauche du statut* (`showBadgeBeforeStatus`), ajout/édition libellé + palette `toneId` `'1'..'12'` + suppression d'un état ; pour `categories`, gestion des catégories de cette instance ;
    - Bouton de purge chirurgicale `Option B` par instance utilisant `createTrashIconSvg()` (`.trash-icon-svg`) + **double confirmation** explicite « Zéro Trace » (`openConfirmModal`) appelant `onPurgeModuleInstance(instanceId)` et retirant uniquement cette instance du brouillon.
▸ `src/ui-kit/modalsCarnetAndShared.ts` :
  • Intégrer `renderMultiInstanceModulesSection(...)` de `modalCarnetInstancesTab.ts` dans l'onglet *Modules* de Modale 3 sans régression sur les modules mono-instance existants.
▸ `src/renderer/shellCarnetSettingsMapper.ts` *(veiller `<= 21,5 Ko`)* :
  • Mettre à jour `mapSpaceToCarnetSettingsData` et `buildSpaceUpdateFromCarnetSettings` pour conserver intégralement toutes les `moduleInstances` (`etats_personnalises:<uuid>` et `categories:<uuid>`) dans `enabledModules` et `space.payload[instanceId]` (ne plus dédupliquer en `briqueId` nu), en préservant `instanceLabel`, `showBadgeBeforeStatus`, `templateId` et `items`.
▸ `src/renderer/shellModalsBridge.ts` *(veiller `<= 21,5 Ko` ; si proche de `21,5 Ko`, placer le helper d'orchestration dans `shellCarnetSettingsMapper.ts`)* :
  • Brancher `onPurgeModuleInstance(instanceId)` vers `commandBus.dispatch({ kind: 'brique.purge_zero_trace', carnetId, briqueId, instanceId, confirmedDoubleCheck: true })` + `dataDictionary.purgeBriqueEntries(carnetId, instanceId)` + rafraîchissement du carnet ouvert.

TESTS & CAS E/S
▸ Étendre `src/__tests__/scopeModals.test.ts` (et `universalRenderer.test.ts` si utile) :
  • Ajout de `2` instances `etats_personnalises` + `2` instances `categories` dans Modale 3, renommage indépendant, changement de modèle refusé puis confirmé à la double confirmation, purge `Option B` de `inst1` (double confirmation requise) ne supprime que `inst1` et préserve `inst2` ; round-trip `mapSpaceToCarnetSettingsData ⇄ buildSpaceUpdateFromCarnetSettings` sans perte.

VÉRIFICATIONS
▸ Avant chaque exécution, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 50s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=45000 src/__tests__/scopeModals.test.ts src/__tests__/universalRenderer.test.ts`

ACCEPTATION
- Modale 3 gère `[ + Ajouter une instance ]`, renommage, config états et purge `Option B` isolée ; zéro import `ui-kit ➔ briques` ; chaque fichier `<= 22 Ko` ; `APP_VERSION` inchangée `v2.0.0.0`.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````


---

## Prompt 5 : `Affichage & Filtres` par Instance d'État & Vue Liste (Badge juste à gauche du Statut) [Hydrogen]

````
Prompt 5 : `Affichage & Filtres` par Instance d'État & Vue Liste (Badge juste à gauche du Statut) [Hydrogen]

MODÈLE IA : Hydrogen (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/` + `src/views/list/` (Lot `4.2.5` — zéro import vers `src/briques/`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Ajouter les filtres multi-sélection et options de tri par instance d'`etats_personnalises` dans `Affichage & Filtres`, et afficher dans la Vue Liste les badges d'états configurés **juste à gauche du statut**, sans aucun import croisé entre `views`/`ui-kit` et `briques`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/plugins.ts` (`ViewEtatBadgeDescriptor`), `src/ui-kit/viewFiltersTypes.ts`, `src/ui-kit/viewFiltersSections.ts`, `src/ui-kit/viewFiltersAndZoomPanel.ts`, `src/views/list/listViewRowRenderer.ts` (l. 240–454), `src/views/list/index.ts` (l. 1–160).
▸ `[voir REGLES_UI_UX.md §1–§2]` et `[voir PLAN_ETAPE_4_DAG_TRANCHES.md §3.1]` (badge juste à gauche du statut, zéro import croisé).

FICHIERS & SPÉCIFICATIONS
▸ `src/ui-kit/viewFiltersTypes.ts` :
  • Ajouter `EtatFilterItemOption` (`id`, `label`, `toneId: CarnetToneId`), `EtatFilterGroupOption` (`instanceId`, `instanceLabel`, `items: readonly EtatFilterItemOption[]`), `readonly etatFilterGroups?: readonly EtatFilterGroupOption[]` sur `ViewFiltersPanelOptions`.
  • Étendre `ViewFiltersState` avec `readonly etatFilters: Readonly<Record<string, readonly string[]>>` et `readonly sortEtatInstanceId?: string | null` (défaut `{}` / `null` pour rétrocompatibilité totale).
▸ `src/ui-kit/viewFiltersSections.ts` :
  • Pour chaque groupe de `etatFilterGroups`, afficher un sous-bloc intitulé par `group.instanceLabel` listant ses états sous forme de puces cliquables (`aria-pressed`, `data-carnet-tone`, zéro hex en dur) permettant la multi-sélection indépendante par instance.
  • Ajouter dans le sélecteur de tri une option par instance d'état active (*État : `<instanceLabel>`*) mettant à jour `sortEtatInstanceId`.
▸ `src/ui-kit/viewFiltersAndZoomPanel.ts` :
  • Propager `etatFilters` et `sortEtatInstanceId` dans le state et les callbacks, inclure `etatFilters` dans le compteur de filtres actifs et dans la réinitialisation *Effacer les filtres*.
▸ `src/views/list/listViewRowRenderer.ts` *(zéro import `src/briques/`)* :
  • Lire `ctx.etatInstances` (issu de `ViewMountContext`) ; pour chaque descripteur où `showBadgeBeforeStatus === true`, résoudre la facette `record.facets[desc.instanceId]` (libellé + `toneId`) et insérer un `<span class="cami-list-etat-badge" data-carnet-tone="...">` **immédiatement à gauche de `createStatusBadge(...)`** dans la cellule méta (avant le statut aussi sur mobile compact).
  • Si `showBadgeBeforeStatus === false` ou aucun état affecté sur l'élément, ne rendre aucun badge pour cette instance.
▸ `src/views/list/index.ts` :
  • Transmettre `ctx.etatInstances` à `renderListViewRow` et maintenir la propreté intégrale au `unmount()`.

TESTS & CAS E/S
▸ Étendre `src/__tests__/viewFiltersAndZoomPanel.test.ts` et `src/__tests__/listView.test.ts` :
  • Multi-sélection sur `2` instances d'états distinctes, tri par `sortEtatInstanceId`, *Effacer les filtres* remet `etatFilters` à `{}` ;
  • Dans `listView.test.ts`, prouver que le nœud `.cami-list-etat-badge` précède immédiatement le badge de statut dans le DOM (`compareDocumentPosition` / ordre `children`) quand `showBadgeBeforeStatus: true`, disparaît quand `false`, et affiche `2` badges ordonnés quand `2` instances actives l'activent.

VÉRIFICATIONS
▸ Avant chaque exécution, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 50s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=45000 src/__tests__/viewFiltersAndZoomPanel.test.ts src/__tests__/listView.test.ts`

ACCEPTATION
- Zéro import `views ➔ briques` ni `ui-kit ➔ briques` (`test:guard` vert), badge exactement à gauche du statut, filtres & tris indépendants par instance, chaque fichier `<= 22 Ko`, `APP_VERSION` inchangée `v2.0.0.0`.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 6 : Câblage Paresseux `appEntry`, Éditeur Multi-Instances & Routage `WorkspaceCycle` [Helium]

````
Prompt 6 : Câblage Paresseux `appEntry`, Éditeur Multi-Instances & Routage `WorkspaceCycle` [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/elementEditorSections.ts` + `src/renderer/` + `src/appEntry.ts` (Lot `4.2.6`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Brancher la Brique E `etats_personnalises` en chargement strictement paresseux (`import()`) dans `appEntry.ts`, rendre l'éditeur d'élément multi-instances (`categories:*` et `etats_personnalises:*` indépendants par `instanceId`) et relier `Affichage & Filtres` / `ViewMountContext.etatInstances` dans le cycle de rendu tout en maintenant le bundle boot `dist/assets/index-*.js < 500 kB`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/appEntry.ts` (l. 1–120), `src/ui-kit/elementEditorSections.ts` (l. 1–140), `src/renderer/carnetEditorAndNotice.ts` (l. 260–446), `src/renderer/rendererHelpers.ts` (l. 360–478), `src/renderer/rendererWorkspaceCycle.ts` (l. 180–420), `src/renderer/rendererWorkspaceCycleHelpers.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/appEntry.ts` *(+2 l., chargement strictement paresseux)* :
  • Enregistrer `registerBriquePlugin('etats_personnalises', () => import('./briques/etats-personnalises/index.ts').then((m) => m.default))` — **jamais d'import statique** afin de conserver `0` o de Brique E dans le chunk boot.
▸ `src/ui-kit/elementEditorSections.ts` :
  • Remplacer le montage unique `'categories'` par une boucle sur toutes les instances actives `categories:<uuid>` et `etats_personnalises:<uuid>` du carnet, affichant pour chacune son `instanceLabel` et appelant `onMountBriqueSection(instanceId, host, draft, onPatch)` avec la clé exacte `<briqueId>:<uuidv7>`.
▸ `src/renderer/carnetEditorAndNotice.ts` :
  • Dans `onMountBriqueSection(instanceIdOrBriqueId, ...)`, résoudre `parseBriqueModuleKey(instanceIdOrBriqueId)` pour charger paresseusement le plugin correspondant (`categories` ou `etats_personnalises`), passer la configuration exacte `space.payload[instanceKey]` et son `instanceLabel`, et enregistrer ses clés dans `DataDictionary` ; garantir le `unmount(instanceKey)` de chaque section montée à la fermeture de la modale éditeur.
▸ `src/renderer/rendererHelpers.ts` *(veiller `<= 21,5 Ko`)* :
  • Ajouter les helpers purs (sans import `src/briques/`) : `extractEtatBadgeDescriptors(space)` ➔ `readonly ViewEtatBadgeDescriptor[]` et `extractEtatFilterGroups(space)` ➔ `readonly EtatFilterGroupOption[]`.
  • Dans `draftToFacets(...)`, préserver indépendamment chaque clé `categories:<uuid>` et `etats_personnalises:<uuid>` présente dans `draft.facets` (ne plus supprimer toutes les instances `categories:*` quand un champ hérité est vide).
▸ `src/renderer/rendererWorkspaceCycle.ts` & `src/renderer/rendererWorkspaceCycleHelpers.ts` :
  • Passer `etatFilterGroups` au panneau `Affichage & Filtres`, convertir `etatFilters` en `facetFilters: { '<instanceId>.etatId': [...] }` et `sortEtatInstanceId` en `sortBy: 'facet'` + `sortFacetKey: '<instanceId>.order'` dans `PaginatedRecordsQuery`, et transmettre `etatInstances` dans `ViewMountContext` de la vue active.

TESTS & CAS E/S
▸ Étendre `src/__tests__/elementEditorModal.test.ts` et `src/__tests__/carnet1CoreFlow.test.ts` :
  • Édition d'un élément sur un carnet ayant `2` instances `etats_personnalises` + `2` instances `categories` : chaque instance écrit dans sa propre clé `facets[instanceId]` sans écraser l'autre, filtrage + tri par instance dans `WorkspaceCycle`, et fermeture éditeur démonte proprement toutes les sections (`0` fuite).

VÉRIFICATIONS
▸ Avant chaque exécution, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 35s npm run test:guard` ➔ `timeout -k 3 50s node scripts/runTestsSafe.mjs --test-timeout=10000 --file-timeout=20000 --total-timeout=45000 src/__tests__/elementEditorModal.test.ts src/__tests__/carnet1CoreFlow.test.ts src/__tests__/appShell.test.ts`
▸ Vérifier explicitement la taille du chunk boot `dist/assets/index-*.js` (`< 500 kB`) et la présence d'un chunk séparé pour `etats-personnalises`.

ACCEPTATION
- Chunk boot `dist/assets/index-*.js < 500 kB`, Brique E isolée en chunk paresseux `import()`, multi-instances `100 %` opérationnelles de Modale 3 à la Vue Liste et l'Éditeur, `test:guard` vert, `APP_VERSION` inchangée `v2.0.0.0`.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 7 : Modèle Canonique Réutilisable « Zéro Trace » (`5` surfaces), E2E `4.2` & Recette Chromium [Helium]

````
Prompt 7 : Modèle Canonique Réutilisable « Zéro Trace » (`5` surfaces), E2E `4.2` & Recette Chromium [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/__tests__/helpers/` & `src/__tests__/` + Recette Navigateur Réel (Lot `4.2.7`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Livrer le modèle canonique réutilisable de test automatisé « Zéro Trace » (`src/__tests__/helpers/zeroTraceAssertionHelper.ts`) prouvant `S1 === S0` sur les **`5` surfaces**, exécuter la suite E2E `zeroTraceAndEtatsFlow.test.ts` (couvrant `etats_personnalises`, `categories` et la migration `4.1b ➔ 4.2`), la batterie complète et la recette Chromium desktop + mobile.

LECTURES PRÉALABLES
▸ Profil 1 + `src/__tests__/helpers/nodeSqliteTestDriver.ts`, `src/data-engine/briqueFacetMaintenance.ts`, `src/data-engine/backupZipExporter.ts`, `src/data-engine/deltaSyncEngine.ts`, `src/i18n/dataDictionary.ts`, `src/briques/etats-personnalises/index.ts`, `package.json`.
▸ `[voir PLAN_ETAPE_4_DAG_TRANCHES.md §3.1]` (exigence des `5` surfaces Zéro Trace).

FICHIERS & SPÉCIFICATIONS
▸ `src/__tests__/helpers/zeroTraceAssertionHelper.ts` *(nouveau, réutilisable par toutes les futures briques des Tranches `4.3`–`4.8`, `<= 18 Ko`)* :
  • Capturer un instantané canonique `captureFiveSurfaceSnapshot(ctx)` couvrant strictement les **`5` surfaces** :
    1) **SQLite** : `records.facets_json`, `spaces.payload_json` (hors clés techniques horodatées), `derived_field_values`, `links` actifs scopés (`scope_carnet_id = carnetId AND deleted_at IS NULL`) ;
    2) **`sync_journal` / `DeltaSync`** : vérifier que la purge émet une opération `purge_brique_facet` ciblée et qu'après rejeu `applyRemoteSyncOps` sur un 2ᵉ appareil SQLite répliqué, ce 2ᵉ appareil converge lui aussi vers `0` trace de l'instance purgée ;
    3) **Archive `.zip` (`JSONL` + `CSV`)** : exporter une archive canonique via `exportCanonicalBackupZip`, décompresser et prouver `0` occurrence de la `facetKey` purgée ni de ses libellés exclusifs dans `spaces.jsonl`, `records.jsonl` et tous les fichiers `.csv` ;
    4) **`DataDictionary`** : `0` entrée résiduelle pour `instanceId` dans `getEntriesForCarnet` / `resolveFieldLabel` ;
    5) **DOM** : `unmount(instanceId)` laisse `0` nœud enfant dans le conteneur et `0` écouteur actif (preuve via dispatch d'événement synthétique).
  • Exposer `runCanonicalZeroTraceCycle(scenario)` orchestrant automatiquement : `Capture S0` ➔ `Installation 2 instances (inst1, inst2)` + `brique témoin` ➔ `Usage intensif` (`records.facets`, `derived_field_values`, `links` scopés, `DataDictionary`, montage DOM) ➔ `Purge Option B inst1` (prouver `0` trace `inst1` ET intégrité `100 %` de `inst2` + brique témoin sur les `5` surfaces) ➔ `Purge Option B inst2` ➔ **Assertion stricte `S1 === S0`** sur les `5` surfaces.
▸ `src/__tests__/zeroTraceAndEtatsFlow.test.ts` *(nouveau)* + `package.json` (`test`, `test:ui`) :
  • Exécuter `runCanonicalZeroTraceCycle` sur `etats_personnalises` (avec `categories` comme témoin) ET sur `categories` (avec `etats_personnalises` comme témoin) ;
  • Prouver la migration transparente d'un carnet `4.1b` avec `'categories'` nu vers `'categories:<uuidv7>'` (idempotente) + non-pré-cochage d'`etats_personnalises` sur un carnet `#1` vierge ;
  • Prouver le flux E2E complet : Modale 3 (`[ + Ajouter une instance ]` ×2, renommage, double confirmation changement modèle, badge avant statut) ➔ Éditeur ➔ `Affichage & Filtres` (filtre multi-valeurs + tri par instance) ➔ Vue Liste (badge juste à gauche du statut).

VÉRIFICATIONS & RECETTE CHROMIUM OBLIGATOIRE
▸ Avant chaque exécution, afficher `▶ <Lot/Test> — <repère bref> (max <N>s)` :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 180s npm test` ➔ `timeout -k 3 20s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 40s npm run test:guard`
▸ Vérifier budget boot `dist/assets/index-*.js < 500 kB`.
▸ Recette navigateur réel Chromium (`timeout -k 3 20s playwright-cli close-all` avant et après, serveur local `127.0.0.1` fermé proprement, `0` erreur console) :
  • Desktop `1280×800` + Mobile `390×844` : carnet `#1` vierge (`etats_personnalises` non pré-cochée) ➔ Modale 3 ➔ `[ + Ajouter une instance ]` sur `etats_personnalises` (×2 avec modèles/libellés distincts, `showBadgeBeforeStatus` actif sur la 1ʳᵉ) et `categories` ➔ affectation dans l'éditeur ➔ badge visible **juste à gauche du statut** dans la Vue Liste ➔ filtrage & tri dans `Affichage & Filtres` ➔ purge `Option B` de l'instance 1 avec double confirmation (vérifier que l'instance 2 reste intacte).

ACCEPTATION
- Modèle canonique `zeroTraceAssertionHelper.ts` réutilisable validé sur les `5` surfaces (`S1 === S0`), batterie complète verte, `dist/assets/index-*.js < 500 kB`, recette Chromium desktop + mobile `0` erreur console, `APP_VERSION` inchangée `v2.0.0.0`.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 8 : Audit complet & Assainissement de la Tranche `4.2` + Solde `AG-09` [Neon]

````
Prompt 8 : Audit complet & Assainissement de la Tranche `4.2` + Solde `AG-09` [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit complet en 6 étapes de la Tranche `4.2` (Prompts 1 à 7) + Solde officiel `AG-09` — protocole `/regles-evolutions/GABARITS_AUDITS.md` (§1 & §2)
VERSION : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Auditer en lecture seule la Tranche `4.2` (Prompts 1 à 7), consigner les constats dans `/regles-evolutions/Audit_Etat_Situation_4_2.md`, soumettre les options d'arbitrage et STOPPER avant tout assainissement (Étapes 1–4), puis après accord appliquer le périmètre arbitré, solder officiellement la dette **`AG-09`** et clore la Tranche `4.2` dans `HISTORIQUE_ETAPES_AUDITS.md` et capitaliser (Étapes 5–6).

LECTURES & CIBLES
▸ Profil 2 ciblé : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/GABARITS_AUDITS.md` (§1–§2) et les seuls fichiers créés/modifiés en `4.2` : `src/contracts/plugins.ts`, `src/compute/moduleKeyUtils.ts`, `src/kernel/commandBusBriquesAndTrash.ts`, `src/i18n/{dataDictionary.ts,fr.json}`, `src/data-engine/{recordsRepository,briqueFacetMaintenance,dataWorkerHandlers,recordsQueryRamHelpers}.ts`, `src/briques/{categories/categoriesHelpers,etats-personnalises/*}.ts`, `src/ui-kit/{modalCarnetTypes,modalCarnetInstancesTab,modalsCarnetAndShared,elementEditorSections,viewFilters*}.ts`, `src/views/list/{listViewRowRenderer,index}.ts`, `src/renderer/{templateRegistry,shellCarnetSettingsMapper,shellModalsBridge,carnetEditorAndNotice,rendererHelpers,rendererWorkspaceCycle*}.ts`, `src/appEntry.ts`, `src/theme/{base,print}.css`, `src/__tests__/helpers/zeroTraceAssertionHelper.ts`, tests `4.2`.
▸ Points de vigilance spécifiques de `4.2` : (1) `Option M1` `100 %` uniforme `<briqueId>:<uuidv7>` + migration transparente `categories` + solde complet **`AG-09`**, (2) Brique E `etats_personnalises` `100 %` paresseuse (`dist/assets/index-*.js < 500 kB`), `0` couleur hex en TS, `0` import croisé `views/ui-kit/briques`, (3) `0` interpolation SQL de nom de table & plafonds `<= 22 Ko` (`recordsRepository.ts`, `shellModalsBridge.ts`, `src/kernel/ < 15 %`), (4) preuve `S1 === S0` sur les `5` surfaces via `zeroTraceAssertionHelper.ts`, (5) double confirmation changement modèle & purge `Option B` + badge juste à gauche du statut.

DÉROULEMENT (6 ÉTAPES — `/regles-evolutions/GABARITS_AUDITS.md §1`)
1. Batterie mécanique bornée (`▶ <Lot/Test> — <repère bref> (max <N>s)` avant chaque lot : `lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`, taille `dist/assets/index-*.js < 500 kB`) + inspection lecture seule des fichiers ciblés + recette navigateur réel Chromium (`1280×800` + `390×844`, `playwright-cli close-all` avant/après, `0` erreur console) + contrôle par exception `Règles ➔ Code`.
2. Sauvegarder `/regles-evolutions/Audit_Etat_Situation_4_2.md` (`EN ATTENTE D'ARBITRAGE`), afficher synthèse + options A/B/C/D + message de commit, et STOPPER à l'Étape 4.
3. Après accord explicite : exécuter Étapes 5–6 (micro-passes `<= 5–6` fichiers si nécessaire, solde officiel **`AG-09`** & clôture `Tranche 4.2` dans `HISTORIQUE_ETAPES_AUDITS.md`, suppression rapport temporaire, synchro doc, puis Porte d'arrêt Étape 6 Capitalisation).
````
