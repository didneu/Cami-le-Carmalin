# Prompts d'Exécution Actifs — Étape 4 · Sous-Tranche `4.1c`

> **Périmètre :** Sous-tranche **`4.1c`** (`PLAN_ETAPE_4_DAG_TRANCHES.md §2.3`) — `8` prompts de code courts (`~1,8–2,3 Ko` chacun) + `1` seul court `Prompt 9 (N+1)` unique `[Neon]` (`GABARITS_AUDITS.md`).
> **Discipline :** `1` prompt = `1` nouveau chat vierge · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` (inchangée)** · Push GitHub après chaque prompt.

---

## Prompt 1 : Contrats dédup + Moteur `O(N)` `deduplicationEngine` & `ComputeWorker` [Neon]

````
Prompt 1 : Contrats dédup + Moteur `O(N)` `deduplicationEngine` & `ComputeWorker` [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/contracts/` ➔ `src/compute/` (Lot `4.1c.1`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Livrer le moteur pur `O(N)` de dédoublonnage à `3` catégories (`deduplicationEngine.ts`) et le brancher en `await import()` paresseux dans `ComputeWorker` + `ComputeWorkerClient`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/computeWorkers.ts`, `src/contracts/store.ts` (l. 305–335), `src/compute/compute.worker.ts` (l. 280–400), `src/compute/computeWorkerClient.ts` (l. 320–488).
▸ `[voir PLAN_ETAPE_4_DAG_TRANCHES.md §2.3]` (`4.1c.1`) et `[voir ARCHITECTURE_TECHNIQUE.md §12.8]` (`I.9`, `H`).

FICHIERS & SPÉCIFICATIONS
▸ `src/contracts/computeWorkers.ts` (`0` o) : enrichir `deduplicate_analyze` (`dismissedPairs?: readonly DismissedDuplicatePair[]`, `includeDismissed?: boolean`, `lockedVaultScopes?: readonly string[]`) et `DuplicateAnalysisResult` (`matchedFields?: readonly string[]`, `clonedV1Uid?: boolean`, `dismissed?: boolean`).
▸ `src/compute/deduplicationEngine.ts` *(nouveau, `<= 18 Ko`, sans DOM)* :
  • Blocage linéaire `O(N)` par clés normalisées (titre + dates + `facets.core.v1SourceId`) sans `O(N²)`, bucket borné `B1`.
  • `3` catégories : `'exact'` (Vrais doublons), `'valid_distinct'` (récurrences distinctes ou `v1SourceId` cloné ➔ `clonedV1Uid: true`), `'suspect'` (proches/ambigus).
  • Filtre `deletedAt !== null`, exclusion `dismissedPairs` (sauf `includeDismissed: true` ➔ `dismissed: true`), isolement Fail-Closed `vaultScope` verrouillé ou croisé, `onProgress` + `AbortSignal`.
▸ `src/compute/compute.worker.ts` : `case 'deduplicate_analyze'` via `await import('./deduplicationEngine.ts')` + `emitProgress`.
▸ `src/compute/computeWorkerClient.ts` : méthode `analyzeDeduplication(...)` (`idlePolicy: 'immediate'`, `AbortSignal`, `<= 22 Ko`).

TESTS & CAS E/S
▸ `src/__tests__/deduplicationEngine.test.ts` *(nouveau)* + couture réelle `computeWorker.test.ts` + `package.json` (`test`, `test:domain`) : `3 000` fiches `O(N)`, `3` catégories + `clonedV1Uid`, `dismissedPairs`/`includeDismissed`, `vaultScope` isolé, `AbortSignal`, entrées vides.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 60s npm run test:domain`

ACCEPTATION
- `O(N)` sur `3 000` fiches, `3` catégories, `clonedV1Uid` et `vaultScope` Fail-Closed prouvés.
- Couture Worker `idlePolicy: 'immediate'` verte ; `/ARCHITECTURE_MAP.md` & `ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 2 : Contrats entités/partage (`0` o), Détecteur `6` langues & `vCard 3.0` [Helium]

````
Prompt 2 : Contrats entités/partage (`0` o), Détecteur `6` langues & `vCard 3.0` [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/contracts/` ➔ `src/compute/` (Lot `4.1c.2`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Définir les contrats purs (`0` o) d'entités/partage, livrer le détecteur `6` langues anti-faux-positifs (`interactiveEntitiesDetector.ts`) et le générateur `vCard 3.0` (`vcard30Builder.ts`).

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/store.ts` (l. 265–305), `src/contracts/index.ts`, `src/__tests__/contractsZeroRuntime.test.ts`.
▸ `[voir PLAN_ETAPE_4_DAG_TRANCHES.md §2.3]` (`4.1c.2`) et `[voir REGLES_UI_UX.md §7]`.

FICHIERS & SPÉCIFICATIONS
▸ `src/contracts/shareAndEntities.ts` *(nouveau, `0` o)* + re-export `src/contracts/index.ts` : types `MapProviderId`, `InteractiveEntityKind`, `DetectedInteractiveEntity`, `VCardContactInput`, `SharePlatform`, `ShareChannelId`, `ShareChannelPlan`, `ShareChannelAdapter`.
▸ `src/contracts/store.ts` : ajouter `readonly mapProvider?: MapProviderId` et `readonly interactiveEntitiesHeuristicEnabled?: boolean` dans `LocalDeviceSettings`.
▸ `src/compute/interactiveEntitiesDetector.ts` *(nouveau, `<= 18 Ko`, sans DOM)* :
  • Allowlist stricte `Set(['http:', 'https:', 'mailto:', 'tel:', 'sms:', 'geo:'])` — **piège `test:guard`** : ne jamais écrire de littéral `'javascript:'` dans le code source ; rejeter tout schéma hors allowlist (`validateSafeActionUri`).
  • Détection `2` couches linéaire anti-ReDoS (`<= 8 000` car.) : URL, e-mail, téléphones E.164 + nationaux et adresses des **`6` langues** (`fr/en/nl/de/es/it`) ; exclusions `€`/`$`/`£`/`CHF`/`%`/dates/`SIRET`/`IBAN`/`TVA`.
  • `buildMapUri(address, provider)` (`openstreetmap`/`google`/`apple`) + garde Fail-Closed `isVaultScoped`.
▸ `src/compute/vcard30Builder.ts` *(nouveau, `<= 10 Ko`)* : RFC 2426 `VERSION:3.0`, échappement `\\`/`\;`/`\,`/`\n`, fins `\r\n`, pliage `<= 75` octets UTF-8 (`TextEncoder`) sans couper de caractère multi-octets.

TESTS & CAS E/S
▸ `src/__tests__/interactiveEntitiesDetector.test.ts` *(nouveau)* + `package.json` (`test`, `test:domain`) : exemples `6` langues téléphones/adresses, faux positifs rejetés (`1 250 €`, `12/05/2026`, `IBAN`, `SIRET`, `45 %`), schémas interdits rejetés, pliage vCard UTF-8 `<= 75` o, garde `vault_scope`.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 60s npm run test:domain`

ACCEPTATION
- `shareAndEntities.ts` = `0` o runtime (`contractsZeroRuntime.test.ts` vert) ; `6` langues + vCard `75` o validés.
- `lint`, `test:guard` et `test:domain` verts ; `/ARCHITECTURE_MAP.md` (table) & `ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 3 : Moteur `shareChannels.ts` + Socle `i18n` & CSS `4.1c` [Hydrogen]

````
Prompt 3 : Moteur `shareChannels.ts` + Socle `i18n` & CSS `4.1c` [Hydrogen]

MODÈLE IA : Hydrogen (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/compute/` + `src/i18n/` + `src/theme/` (Lot `4.1c.3`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Livrer le moteur pur de partage multi-canaux (`shareChannels.ts`) et toutes les clés `fr.json` + classes CSS (`base.css`, `print.css`) nécessaires aux lots UI `4.1c`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/shareAndEntities.ts`, `src/contracts/store.ts` (l. 395–410), `src/i18n/fr.json` (fin), `src/theme/base.css` (fin), `src/theme/print.css`.
▸ `[voir PLAN_ETAPE_4_DAG_TRANCHES.md §2.3]` (`4.1c.3`, `4.1c.6`) et `[voir REGLES_UI_UX.md §7]`.

FICHIERS & SPÉCIFICATIONS
▸ `src/compute/shareChannels.ts` *(nouveau, `<= 14 Ko`, sans DOM)* :
  • `MAX_SHARE_URI_ENCODED_CHARS = 1_500` ; `detectShareCapabilities(nav)` (`navigator.share`, `canShare({ files })`) ; `detectSharePlatform(ua)`.
  • `formatRecordsForShare(records, config)` (`TextExportConfig` : `Titres + Dates` défaut, dates locales sans dérive UTC).
  • `buildSmsUri(phone, body, platform)` : `&body=` (`'ios'`) vs `?body=` (`'android'`/`'desktop'`).
  • `buildShareChannelPlan(input)` : canaux directs uniquement (`native_share`, `copy`, `email`, `sms`, `whatsapp`, `telegram`, `signal`, `messenger` — zéro réseau public) ; si `> 1 500` car. encodés, **zéro troncature silencieuse** (`exceedsUriLimit: true`, `uri: null`).
▸ `src/i18n/fr.json` : clés `action.share`, `tools.*`, `dedup.*`, `entities.*`, `share.*`, `modal2.map_provider_*`, `modal2.entities_heuristic_*` (vocabulaire exclusif « élément / Carnet »).
▸ `src/theme/base.css` & `src/theme/print.css` : classes `.cami-dedup-*` (`2` cols `>= 768 px` / pile `< 768 px`), `.cami-entity-*` (`>= 44×44 px`), `.cami-share-*` (`100 %` tokens `--cami-*`, zéro couleur en dur, zéro `scale()`) ; masquage `.cami-entity-actions`, `.cami-share-panel`, `.cami-dedup-actions` dans `print.css`.

TESTS & CAS E/S
▸ `src/__tests__/shareChannels.test.ts` *(nouveau)* + `package.json` (`test`, `test:domain`) : `sms:` iOS vs Android/PC, borne `1 500` vs `1 501` car. encodés sans troncature, `canShare({ files })`, zéro réseau public, défaut `Titres + Dates`, entrée vide.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 60s npm run test:domain` ➔ `timeout -k 3 45s node scripts/runTestsSafe.mjs src/__tests__/i18nAndDictionary.test.ts`

ACCEPTATION
- `buildSmsUri`, seuil `1 500` car. sans troncature et zéro réseau public validés.
- `fr.json` et CSS conformes (`test:guard` vert) ; `/ARCHITECTURE_MAP.md` (table) & `ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 4 : `ShareChannelsPanel` & Scission Modale 2 (`AG-02`) [Hydrogen]

````
Prompt 4 : `ShareChannelsPanel` & Scission Modale 2 (`AG-02`) [Hydrogen]

MODÈLE IA : Hydrogen (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/` (Lot `4.1c.4` — Solde `AG-02`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Créer `ShareChannelsPanel` (sans import `src/compute/`) et scinder `modalsGlobalAndDevice.ts ➔ modalDeviceSettings.ts` en ajoutant les réglages Modale 2 (`mapProvider`, heuristique) et en soldant la dette `AG-02`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/shareAndEntities.ts`, `src/ui-kit/modalsGlobalAndDevice.ts`, `src/__tests__/architectureCompactionGuard.ts` (l. 30–55), `src/__tests__/scopeModals.test.ts` (Modale 2).
▸ `[voir REGLES_CONCEPTION_DEV.md §2]` (cliquet descendant) et `[voir REGLES_UI_UX.md §6.2 & §7]`.

FICHIERS & SPÉCIFICATIONS
▸ `src/ui-kit/shareChannelsPanel.ts` *(nouveau, `<= 16 Ko`, **zéro import `src/compute/`**)* :
  • Reçoit `adapter: ShareChannelAdapter` injecté ; options `Titres + Dates` cochées par défaut ; aperçu texte ; avertissement bloquant `isVaultScoped` avant canal externe ; liens `<a target="_blank" rel="noopener noreferrer">` (zéro `window.open`), `[ Copier ]`, `navigator.share` si disponible ; blocage pédagogique `4B` (`.cami-callout-explain`) si `exceedsUriLimit` ; `ModalStack` + cycle focus.
▸ `src/ui-kit/modalDeviceSettings.ts` *(nouveau, `<= 18 Ko`, aéré `0` multi-instructions)* : extraction `openDeviceSettingsModal` + section *Entités & Cartes* (`mapProvider` `'openstreetmap'` défaut/`'google'`/`'apple'` + switch `interactiveEntitiesHeuristicEnabled`) + transaction `A4` (`inFlight`, `try/catch`, restauration Annuler).
▸ `src/ui-kit/modalsGlobalAndDevice.ts` *(allégé `<= 16 Ko`, aéré `0` multi-instructions, `0` ligne `> 180` car.)* : conserve `openGlobalSettingsModal` (`A4`) et ré-exporte `openDeviceSettingsModal` / `DeviceSettingsModalOptions`.
▸ `src/__tests__/architectureCompactionGuard.ts` : **retirer `'src/ui-kit/modalsGlobalAndDevice.ts'`** de `LEGACY_STAGE3_COMPACTION_CAPS` (cliquet `AG-02`).

TESTS & CAS E/S
▸ `src/__tests__/shareChannelsPanel.test.ts` *(nouveau)* + extension `scopeModals.test.ts` + `package.json` (`test`, `test:ui`) : `vault_scope` bloquant, `4B` `> 1 500` car., ouvrir/fermer/rouvrir, zéro `window.open` ; Modale 2 nouveaux champs + Annuler + erreur `onSave()`.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 45s node scripts/runTestsSafe.mjs src/__tests__/shareChannelsPanel.test.ts src/__tests__/scopeModals.test.ts`

ACCEPTATION
- `modalsGlobalAndDevice.ts` retiré de `LEGACY_STAGE3_COMPACTION_CAPS` (`test:guard` vert).
- `ShareChannelsPanel` sans import `compute`, `vault_scope` & `4B` testés ; `/ARCHITECTURE_MAP.md` (table) & `ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 5 : `9ᵉ` Brique `alwaysActive` — `src/briques/deduplication/` [Helium]

````
Prompt 5 : `9ᵉ` Brique `alwaysActive` — `src/briques/deduplication/` [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/briques/deduplication/` (Lot `4.1c.5`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Livrer la `9ᵉ` brique transverse `alwaysActive` (`deduplication`) : assistant comparatif `G.2`, fusion WBS + `links` en `1` `Undo` (`CommandBatch`), gestion `dismissedDuplicatePairs` et pré-alerte douce.

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/plugins.ts` (l. 55–130), `src/contracts/commands.ts` (l. 1–120), `src/compute/deduplicationEngine.ts` (exports), `src/briques/planification-capacite/index.ts` (l. 1–100).
▸ `[voir PLAN_ETAPE_4_DAG_TRANCHES.md §2.3]` (`4.1c.4`) et `[voir REGLES_UI_UX.md §7]`.

FICHIERS & SPÉCIFICATIONS
▸ `src/briques/deduplication/index.ts` *(nouveau, `<= 16 Ko`, `0` import croisé)* :
  • `BriquePlugin<HTMLElement>` (`id: 'deduplication'`, `alwaysActive: true`, `allowMultipleInstances: false`), `purgeZeroTrace()` no-op Fail-Closed, `unmount()` `0 ms` (`Map` par conteneur).
  • Analyse via `ComputeWorkerClient` injecté (+ `ProgressBus` + `AbortSignal`).
  • `5` actions `CommandBus` : *Tout conserver* (`space.payload.dismissedDuplicatePairs`), *Garder A/B* (`record.trash`), *Fusionner* (**`1` seul `CommandBatch` / `1` `Undo`** transférant enfants WBS + `links` + champs complémentaires sans cycle puis Corbeille absorbée), *Relier* (`links` `relationType: 'related'`).
  • Export `findNearDuplicateCandidates(...)` pour pré-alerte douce `.cami-callout-explain` avant création.
▸ `src/briques/deduplication/dedupComparePanel.ts` *(nouveau, `<= 18 Ko`)* : panneau `G.2` (`2` cols `>= 768 px` / différences + accordéon identiques `< 768 px`), *Vrais* pré-cochés, *Faux valides* ignorés, *Suspects* **jamais pré-cochés**, switch *Ré-inclure ignorées*, retrait écriture en `readOnly`, isolement `vault_scope`.

TESTS & CAS E/S
▸ `src/__tests__/briqueDeduplication.test.ts` *(nouveau)* + `package.json` (`test`, `test:ui`) : couture réelle `CommandBus` (fusion WBS+`links` + `1` `undo()` restaure tout), `dismissedDuplicatePairs` + ré-inclusion, suspects non pré-cochés, `readOnly`, `vault_scope`, `unmount()` `0 ms`, `AbortSignal`.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 45s node scripts/runTestsSafe.mjs src/__tests__/briqueDeduplication.test.ts`

ACCEPTATION
- Brique étanche (`0` import croisé), fusion WBS+`links` réversible en `1` `Undo` et panneau `G.2` validés.
- `lint`, `test:guard` et `briqueDeduplication` verts ; `/ARCHITECTURE_MAP.md` (table) & `ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 6 : `12ᵉ` Brique `alwaysActive` — `src/briques/interactive-entities/` [Helium]

````
Prompt 6 : `12ᵉ` Brique `alwaysActive` — `src/briques/interactive-entities/` [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/briques/interactive-entities/` (Lot `4.1c.6`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Livrer la `12ᵉ` brique transverse `alwaysActive` (`interactive-entities`) : actions `url`/`email`/`phone`/`address`, heuristique lecture seule uniquement, `vCard 3.0`, Contact Picker Android, garde `vault_scope` et anti-doublon Annuaire sans import croisé.

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/shareAndEntities.ts`, `src/contracts/plugins.ts` (l. 75–130), `src/compute/interactiveEntitiesDetector.ts`, `src/compute/vcard30Builder.ts`, `src/compute/shareChannels.ts`.
▸ `[voir PLAN_ETAPE_4_DAG_TRANCHES.md §2.3]` (`4.1c.5`) et `[voir REGLES_UI_UX.md §7]`.

FICHIERS & SPÉCIFICATIONS
▸ `src/briques/interactive-entities/entityActionChips.ts` *(nouveau, `<= 14 Ko`)* : puces/menus DOM (`<a target="_blank" rel="noopener noreferrer">`, `mailto:`, `tel:`, `sms:` via `buildSmsUri`, `buildMapUri` selon `mapProvider`, `[ Copier ]`, `[ vCard 3.0 ]`), zéro `window.open`, cibles `>= 44×44 px`, focus clavier (`Échap`), révocation `Blob URL` au `dispose()`.
▸ `src/briques/interactive-entities/index.ts` *(nouveau, `<= 16 Ko`, `0` import croisé vers `deduplication`)* :
  • `BriquePlugin<HTMLElement>` (`id: 'interactive-entities'`, `alwaysActive: true`, `allowMultipleInstances: false`), `unmount()` `0 ms` (`Map` par conteneur), `purgeZeroTrace()` no-op Fail-Closed.
  • Heuristique `6` langues **uniquement en lecture seule** si `heuristicEnabled !== false` (jamais sur `<input>`/`<textarea>`) ; en édition, actions sur champs typés (`url`/`email`/`phone`/`address`) uniquement.
  • Garde unique `vault_scope` Fail-Closed + nettoyage best-effort presse-papiers au verrouillage si `doc.hasFocus()`.
  • Anti-doublon Annuaire via `queryBus.queryRecords({ ownerCarnetId: null, ... })` + création via `commandBus` (`!readOnly`).
  • Contact Picker Android conditionnel (`'contacts' in navigator`), sinon note transparente iOS/PC (zéro bouton grisé).

TESTS & CAS E/S
▸ `src/__tests__/briqueInteractiveEntities.test.ts` *(nouveau)* + `package.json` (`test`, `test:ui`) : lecture vs `<input>`, `heuristicEnabled: false`, `vault_scope` + clear presse-papiers, `vCard 3.0` + `revokeObjectURL`, Contact Picker présent/absent, anti-doublon Annuaire via `QueryBus`, `unmount()` `0 ms`.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 45s node scripts/runTestsSafe.mjs src/__tests__/briqueInteractiveEntities.test.ts`

ACCEPTATION
- Zéro import croisé (`test:guard` vert), `vault_scope` Fail-Closed, `vCard 3.0` révoquée et frontière lecture/édition prouvés.
- `/ARCHITECTURE_MAP.md` (table) & `ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 7 : Pont `Outils`/Doublons/Partage, Modale 2/3 & `ActionBar` [Hydrogen]

````
Prompt 7 : Pont `Outils`/Doublons/Partage, Modale 2/3 & `ActionBar` [Hydrogen]

MODÈLE IA : Hydrogen (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/renderer/` (Lot `4.1c.7`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Créer `carnetToolsAndShareBridge.ts` pour orchestrer `Outils` (`Vérifier les doublons` en `import()` paresseux), `ShareChannelsPanel` et les préférences entités Modale 2, puis le câbler dans Modale 3, `rendererChromeMount.ts` et `ActionBar`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/renderer/shellCarnetSettingsMapper.ts` (l. 60–145), `src/renderer/shellModalsBridge.ts` (l. 60–115 & 220–275), `src/renderer/rendererChromeMount.ts` (l. 260–365), `src/renderer/workspaceViewBuilder.ts` (l. 20–45), `src/renderer/carnetViewHost.ts` (l. 50–80).

FICHIERS & SPÉCIFICATIONS
▸ `src/renderer/carnetToolsAndShareBridge.ts` *(nouveau, `<= 16 Ko`, `0` import statique `src/briques/`)* :
  • `openToolsMenu(anchorEl, ctx)` : popover clavier (`Échap` + retour focus) exposant `Vérifier les doublons` et `Réglages de cet appareil`.
  • `openDeduplicationAssistant(carnetId)` : charge `'deduplication'` via `getBriqueLoader('deduplication')`, ouvre modale `ModalStack`, transmet `ComputeWorkerClient`/`CommandBus`/`QueryBus`/`ProgressBus`/`readOnly`, appelle `unmount()` à la fermeture.
  • `openShareForRecords(records, space)` : injecte `ShareChannelAdapter` (`src/compute/shareChannels.ts`) dans `openShareChannelsPanel(...)` (`isVaultScoped` dérivé du Carnet/fiches).
  • Lecture `mapProvider` & `interactiveEntitiesHeuristicEnabled` depuis `LocalDeviceSettings`.
▸ `src/renderer/shellCarnetSettingsMapper.ts` *(retouche légère)* : défauts & normalisation `mapProvider` (`'openstreetmap'`) et `interactiveEntitiesHeuristicEnabled` (`true`).
▸ `src/renderer/shellModalsBridge.ts` *(retouche légère)* : relayer `onCheckDuplicates?: (carnetId: UUIDv7) => void` vers `openCarnetSettingsModal` (Modale 3).
▸ `src/renderer/workspaceViewBuilder.ts` *(retouche légère)* : action `share` (`requiresWrite: false`) dans `individualActions` & `batchActions` (active même en `readOnly`).
▸ `src/renderer/rendererChromeMount.ts` : câbler `actionId === 'tools'`, `onCheckDuplicates` et `actionId === 'share'` via `carnetToolsAndShareBridge` + nettoyage au `dispose()`.

TESTS & CAS E/S
▸ Étendre `universalRenderer.test.ts` & `navigationShell.test.ts` : couture réelle `Outils` & Modale 3 ➔ `deduplication` + `unmount()`, `ActionBar` `Partager` en normal et `readOnly`, persistance Modale 2 (`local_device_kv`).

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 45s node scripts/runTestsSafe.mjs src/__tests__/universalRenderer.test.ts src/__tests__/navigationShell.test.ts`

ACCEPTATION
- Zéro import statique `src/briques/` dans `src/renderer/` (`test:guard` vert).
- `Outils`, Modale 3, Modale 2 et `ActionBar` `Partager` validés ; `/ARCHITECTURE_MAP.md` (table) & `ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 8 : Câblage Éditeur/`appEntry.ts`, Intégration `4.1c` & Recette Chromium [Helium]

````
Prompt 8 : Câblage Éditeur/`appEntry.ts`, Intégration `4.1c` & Recette Chromium [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/ui-kit/` + `src/renderer/` + `src/appEntry.ts` + `src/__tests__/` (Lot `4.1c.8`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Finaliser le câblage `4.1c` (Modale d'édition : `[ Partager ]`, pré-alerte doublon, `interactive-entities` ; `appEntry.ts` : `import()` paresseux + `computeWorkerClient`), livrer la suite d'intégration et exécuter la recette Chromium desktop + mobile.

LECTURES PRÉALABLES
▸ Profil 1 + `src/ui-kit/elementEditorModal.ts` (l. 1–75 & 300–405), `src/renderer/carnetEditorAndNotice.ts` (l. 40–100 & 215–377), `src/renderer/rendererPreferences.ts` (l. 40–65), `src/renderer/universalRenderer.ts` (l. 75–125 & 210–270), `src/appEntry.ts` (l. 65–85 & 240–319).

FICHIERS & SPÉCIFICATIONS
▸ `src/ui-kit/elementEditorModal.ts` *(retouche ciblée, `<= 22 Ko`)* : options `onShare?`, `onCheckNearDuplicates?`, `onMountInteractiveEntities?` ; bouton `[ Partager ]` (édition + lecture seule), bandeau `.cami-callout-explain` si doublon proche à la création, démontage `0 ms` dans `cleanupAll()`.
▸ `src/renderer/carnetEditorAndNotice.ts` *(retouche ciblée, `<= 22 Ko`)* : brancher `onShare`, pré-alerte doublon et `getBriqueLoader('interactive-entities')` (`mapProvider`, `interactiveEntitiesHeuristicEnabled`) + `unmount()`.
▸ `src/renderer/rendererPreferences.ts` & `src/renderer/universalRenderer.ts` *(retouches légères)* : relayer `computeWorkerClient?` vers `rendererChromeMount.ts`.
▸ `src/appEntry.ts` : enregistrer paresseusement `'deduplication'` et `'interactive-entities'` via `() => import(...)` dans `registerDefaultCarnet1Plugins()` et passer `computeWorkerClient` à `createUniversalRenderer(...)`.

TESTS & RECETTE FINALE DE LOT
▸ `src/__tests__/carnet1ToolsAndShareFlow.test.ts` *(nouveau)* + `package.json` (`test`, `test:ui`) : parcours réel sans mock (chargement paresseux `0` o au boot, pré-alerte création, panneau `G.2` + fusion `1` `Undo`, entités `6` langues + `vCard 3.0`, partage `sms:`/`1 500` car./`vault_scope`, Modale 2).
▸ **Fin de lot :** `lint` (45s) ➔ `npm test` (130s) ➔ `check-version` (30s) ➔ `build` (60s) ➔ `test:guard` sur `dist/` (40s).
▸ **Recette Chromium réelle (`playwright-cli close-all` avant/après, zéro serveur résiduel) :** sur `dist/` (`1280×800` puis `390×844`, `0` erreur console) — créer Carnet `#1` + `2` fiches proches (tel/adresse/URL) ➔ ouvrir fiche (puces entités + `[ Partager ]`) ➔ `Outils` ➔ `Vérifier les doublons` (`G.2` desktop `2` cols & mobile empilé) ➔ Modale 2 (changer `mapProvider`, enregistrer, rouvrir).

ACCEPTATION
- `lint`, `npm test`, `check-version` (`v2.0.0.0`), `build` et `test:guard` sur `dist/` verts ; recette Chromium `0` erreur.
- `/ARCHITECTURE_MAP.md` (table + en-tête métriques) et `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 9 : Audit complet & Assainissement de la sous-tranche `4.1c` [Neon]

````
Prompt 9 : Audit complet & Assainissement de la sous-tranche `4.1c` [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit complet en 6 étapes de la sous-tranche `4.1c` (Prompts 1 à 8) — protocole `/regles-evolutions/GABARITS_AUDITS.md` (§1 & §2)
VERSION : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Auditer en lecture seule la sous-tranche `4.1c` (Prompts 1 à 8), consigner les constats dans `/regles-evolutions/Audit_Etat_Situation_4_1c.md`, soumettre les options d'arbitrage et STOPPER avant tout assainissement (Étapes 1–4), puis appliquer le périmètre arbitré, consolider dans `HISTORIQUE_ETAPES_AUDITS.md` (dont solde `AG-02`) et capitaliser (Étapes 5–6).

LECTURES & CIBLES
▸ Profil 2 ciblé : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/GABARITS_AUDITS.md` (§1–§2) et les seuls fichiers créés/modifiés en `4.1c` (`src/contracts/{shareAndEntities,computeWorkers,store}.ts`, `src/compute/{deduplicationEngine,interactiveEntitiesDetector,vcard30Builder,shareChannels,compute.worker,computeWorkerClient}.ts`, `src/ui-kit/{shareChannelsPanel,modalDeviceSettings,modalsGlobalAndDevice,elementEditorModal}.ts`, `src/briques/{deduplication,interactive-entities}/*`, `src/renderer/{carnetToolsAndShareBridge,carnetEditorAndNotice,rendererChromeMount,shellCarnetSettingsMapper,shellModalsBridge,workspaceViewBuilder}.ts`, `src/appEntry.ts`).
▸ Vigilances `4.1c` : (1) zéro import croisé entre briques et zéro import `compute` dans `ui-kit` ; (2) allowlist URI sans `window.open`, anti-ReDoS `6` langues, vCard `75` o UTF-8 ; (3) `vault_scope` Fail-Closed & `readOnly` strict ; (4) fusion `1` `Undo` & seuil `1 500` car. sans troncature ; (5) solde `AG-02` (retrait `modalsGlobalAndDevice.ts` de `LEGACY_STAGE3_COMPACTION_CAPS`).

DÉROULEMENT (6 ÉTAPES — `/regles-evolutions/GABARITS_AUDITS.md §1`)
1. Batterie mécanique bornée (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`) + inspection lecture seule + recette Chromium (`1280×800` + `390×844`, `playwright-cli close-all` avant/après, `0` erreur console) + contrôle par exception `Règles ➔ Code`.
2. Sauvegarder `/regles-evolutions/Audit_Etat_Situation_4_1c.md` (`EN ATTENTE D'ARBITRAGE`), afficher synthèse + options A/B/C/D + message de commit, et STOPPER à l'Étape 4.
3. Après accord explicite : exécuter Étapes 5–6 (micro-passes `<= 5–6` fichiers si nécessaire, consolidation `HISTORIQUE_ETAPES_AUDITS.md` dont solde `AG-02`, suppression rapport temporaire, synchro doc, puis Porte d'arrêt Étape 6 Capitalisation).
````
