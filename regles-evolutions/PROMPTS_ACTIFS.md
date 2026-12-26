# Prompts Actifs — Étape 4 · Sous-tranche 4.1c (Briques Transverses `deduplication` `9ᵉ` & `interactive-entities` `12ᵉ` + Partage Unifié Multi-Canaux)

> **Périmètre verrouillé (`Phase 8` de `4.1c`, `25/12/2026` — Option `10A`, `4.1c` uniquement, `100 % clé en main`) :** `12` micro-prompts de code strictement bornés (`1` compartiment DAG principal, `<= 3` fichiers applicatifs, `<= 400` l. net/prompt, `0` nouvelle dépendance npm, scission préventive de `modalsGlobalAndDevice.ts` `26 329` o soldant `AG-02` et respect absolu de l'étanchéité DAG `ui-kit`/`compute`/`briques`) + **`4` micro-prompts d'audit `N+1` découpés Free Tier (`Prompts 13A–13D`, `100 % Neon`)**, tous livrés **100 % clé en main** sans relecture d'annexes à l'exécution.
> **Versionnage :** `APP_VERSION` reste figée à **`v2.0.0.0`** pendant toute la série (aucun bump sans demande explicite).
> **Planning Free Tier :** voir `/regles-evolutions/PLANNING_PROMPTS_FREETIER.md` (discipline par défaut : **`1` prompt = `1` nouveau chat vierge** après Push GitHub).

---

## Prompt 1 : Sous-tranche 4.1c.1A — Contrats purs (`0` o runtime) Dédoublonnage, Entités Interactives, Partage Unifié & Réglages Appareil [Flash]

````
Prompt 1 : Sous-tranche 4.1c.1A — Contrats purs (`0` o runtime) Dédoublonnage, Entités Interactives, Partage Unifié & Réglages Appareil [Flash]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/contracts/ (types purs 0 octet runtime — zéro import hors src/contracts/)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Poser les contrats TypeScript purs (`0` octet runtime) nécessaires à toute la sous-tranche `4.1c` afin que `src/compute/`, `src/ui-kit/`, `src/briques/` et `src/renderer/` partagent des types canoniques uniques sans aucune violation DAG (notamment sans aucun import de `src/ui-kit/` vers `src/compute/`).

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/contracts/store.ts` (autour de `LocalDeviceSettings` et `DuplicateClassification`), `src/contracts/computeWorkers.ts` et `src/contracts/index.ts`.
▸ Inspecter `src/__tests__/contractsZeroRuntime.test.ts` et `src/__tests__/architectureCanonicalGuard.ts` (règles de parité RPC Worker).

FICHIERS CIBLÉS (`<= 3` fichiers applicatifs + re-export `index.ts`)
▸ Créer `src/contracts/shareAndEntities.ts` (`0` octet runtime) exportant :
  • `MapProviderId = 'osm' | 'google_maps' | 'apple_maps'` ;
  • `InteractiveEntityKind = 'url' | 'email' | 'phone' | 'address'` ;
  • `InteractiveEntitySource = 'typed_field' | 'heuristic'` ;
  • `DetectedInteractiveEntity` (`kind`, `rawValue`, `normalizedValue`, `safeUri`, `source`, `startIndex?`, `endIndex?`, `localeHint?`) ;
  • `InteractiveEntitiesDevicePrefs` (`mapProvider: MapProviderId`, `heuristicEnabled: boolean`) ;
  • `SharePlatformKind = 'ios' | 'android' | 'desktop'` ;
  • `ShareChannelId = 'native_share' | 'copy' | 'email' | 'sms' | 'whatsapp' | 'telegram' | 'signal' | 'messenger'` ;
  • `SharePayloadOptions` (`includeTitles: boolean`, `includeDates: boolean`, `includeDueDates?: boolean`, `includeStatuses?: boolean`, `includePriorities?: boolean`, `includeDescriptions?: boolean`, `includeSubItems?: boolean`, `includeCustomFields?: boolean`) ;
  • `ShareRecordInput` (projection minimale sérialisable d'un élément à partager) ;
  • `ShareChannelAction` (`channelId: ShareChannelId`, `uri: string | null`, `encodedLength: number`, `exceedsUriLimit: boolean`, `available: boolean`) ;
  • `ShareBuildOutput` (`plainText: string`, `subject: string`, `channels: readonly ShareChannelAction[]`, `hasUriLimitWarning: boolean`, `maxEncodedUriLength: number`) ;
  • `ShareChannelsBuilderContract` (interface pure injectée dans `src/ui-kit/shareChannelsPanel.ts` : `buildShareOutput(...)`, `canUseNativeShare(...)`, `canShareFiles(...)`).
▸ Modifier `src/contracts/store.ts` (`<= 485` l.) :
  • Importer `MapProviderId` en `import type` depuis `./shareAndEntities.ts` ;
  • Ajouter de manière 100 % rétrocompatible (champs optionnels) sur `LocalDeviceSettings` : `readonly mapProvider?: MapProviderId;` et `readonly interactiveEntitiesHeuristicEnabled?: boolean;`.
▸ Modifier `src/contracts/computeWorkers.ts` (`<= 190` l.) :
  • Enrichir de manière 100 % rétrocompatible (champs optionnels) `DuplicateAnalysisResult` : `readonly pairKey?: string;`, `readonly differingFields?: readonly string[];`, `readonly clonedLegacyUid?: boolean;`, `readonly recommendedAction?: 'keep_a' | 'keep_b' | 'merge' | 'link' | 'keep_both';` ;
  • Enrichir la requête `kind: 'deduplicate_analyze'` (sans dupliquer ni casser le `kind` unique vérifié par `architectureCanonicalGuard.ts`) avec des champs optionnels : `readonly dismissedPairs?: readonly string[];`, `readonly includeDismissed?: boolean;`, `readonly scope?: 'intra_carnet' | 'inter_carnets';`, `readonly vaultCarnetIds?: readonly UUIDv7[];`.
▸ Mettre à jour `src/contracts/index.ts` pour ré-exporter `./shareAndEntities.ts` (`export type * from './shareAndEntities.ts'`).

CAS E/S CONCRETS & EXIGENCES DE TESTS
▸ Étendre `src/__tests__/contractsZeroRuntime.test.ts` :
  • Vérifier que `src/contracts/shareAndEntities.ts` n'émet `0` octet runtime (uniquement `export type` / `export interface`, zéro `const` / `function` / `enum` / `class`).
  • Vérifier la rétrocompatibilité d'un `LocalDeviceSettings` sans `mapProvider` et d'une requête `deduplicate_analyze` minimale `{ requestId, kind: 'deduplicate_analyze', records }`.
  • Cas négatif : vérifier que `ShareChannelId` n'inclut aucun réseau social public (`facebook`, `twitter`, `x`, `instagram`, `linkedin`, `tiktok`).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 30s node scripts/runTestsSafe.mjs src/__tests__/contractsZeroRuntime.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `src/contracts/shareAndEntities.ts` créé et ré-exporté dans `src/contracts/index.ts` (`0` octet runtime).
- [ ] `LocalDeviceSettings` et `deduplicate_analyze` / `DuplicateAnalysisResult` enrichis rétrocompatibly.
- [ ] `npm run lint`, `npm run test:guard` et `contractsZeroRuntime.test.ts` 100 % verts.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 2 : Sous-tranche 4.1c.1B — Moteur pur de dédoublonnage `O(N)` & branchement paresseux `ComputeWorker` [Neon]

````
Prompt 2 : Sous-tranche 4.1c.1B — Moteur pur de dédoublonnage `O(N)` & branchement paresseux `ComputeWorker` [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/compute/ (logique pure sans DOM — zéro import ui-kit/renderer/views/briques)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter le moteur pur linéaire `O(N)` de dédoublonnage en 3 catégories (`exact`, `valid_distinct`, `suspect`), avec blocage anti-`O(N²)`, détection des `uid` clonés `v1`, mémoire anti-répétition `dismissedPairs`, isolation cryptographique absolue `vault_scope` Fail-Closed, `AbortSignal`, `ProgressEvent`, et le brancher paresseusement (`await import()`) dans `ComputeWorker` et `ComputeWorkerClient`.

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1 — CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/contracts/computeWorkers.ts`, `src/compute/compute.worker.ts` et `src/compute/computeWorkerClient.ts`.

FICHIERS CIBLÉS (`<= 3` fichiers applicatifs + `1` suite de tests)
▸ Créer `src/compute/deduplicationEngine.ts` (`<= 420` l., 100 % pur sans DOM, zéro `while (true)` `B1`) :
  • `buildDuplicatePairKey(idA: UUIDv7, idB: UUIDv7): string` : clé canonique triée lexicographiquement `idMin::idMax`.
  • `normalizeDedupText(raw: string): string` : normalisation NFD sans diacritiques, minuscules, ponctuation/espaces condensés.
  • `analyzeDuplicates(input: DeduplicationAnalyzeInput): readonly DuplicateAnalysisResult[]` :
    - Filtrage préalable strict : ignorer `deletedAt !== null` et fiches en Corbeille (`statusCode === 'supprime' || trashedAtMs !== null`).
    - **Isolation cryptographique absolue `vault_scope` (Fail-Closed `A3`)** : ignorer toute fiche dont `encryptedPayload !== null` (coffre verrouillé) ; ne JAMAIS apparier une fiche `vaultScope !== null` (ou appartenant à `vaultCarnetIds`) avec une fiche d'un autre Carnet (même en `scope: 'inter_carnets'`). Une fiche `vault_scope` déverrouillée n'est comparable qu'au sein du même `ownerCarnetId` et du même `vaultScope`.
    - **Blocage linéaire `O(N)` anti-`O(N²)`** : indexer les fiches dans des seaux (`Map<string, CanonicalRecord[]>`) par clés normalisées :
      (a) clé exacte `kind|normTitle|startLocal|dueLocal` ;
      (b) clé titre normalisé `kind|normTitle` ;
      (c) clé `v1SourceId` (`facets.core.v1SourceId`) pour repérer les anciens `uid` v1 clonés ;
      (d) clé signature courte (3 premiers tokens triés `>= 3` car. + date jour éventuelle) pour détecter les quasi-doublons sans comparaison cartésienne.
      Plafonner strictement chaque seau (`MAX_BUCKET_SCAN = 40`) et respecter `signal?.aborted` (`checkAbort`) dans chaque boucle (`A2`/`B1`).
    - **Classification stricte en `3` catégories (`DuplicateClassification`)** :
      1. `'exact'` (*Vrais doublons*) : même `ownerCarnetId` (ou même entité), même `kind`, même titre normalisé, mêmes dates (`startLocal`, `endLocal`, `dueLocal`), même `statusCode`, même `priorityCode`, même description/notes/facettes significatives (hors timestamps techniques `id`/`createdAtMs`/`updatedAtMs`/`hlcUpdated`/`rankKey`) ➔ `similarityScore = 1`, `recommendedAction = 'keep_a'`.
      2. `'valid_distinct'` (*Faux doublons valides*) : même titre normalisé mais dates distinctes légitimes (ex. occurrences récurrentes de même série `recurrenceOriginKey` distincte ou jours différents) **OU** deux fiches distinctes portant un même `facets.core.v1SourceId` cloné (`clonedLegacyUid: true`, dates/contenus légitimement différents) ➔ `recommendedAction = 'keep_both'`.
      3. `'suspect'` (*Faux doublons invalides/suspects*) : titre identique ou très proche (`score >= 0.72`) avec au moins un champ divergent significatif (`differingFields` non vide : `dueLocal`, `startLocal`, `description`, `priorityCode`, `statusCode`, `ownerCarnetId`, etc.) ➔ `recommendedAction: sameCarnet ? 'merge' : 'link'` (jamais pré-coché en UI).
    - **Mémoire anti-répétition** : filtrer toute paire présente dans `dismissedPairs` sauf si `includeDismissed === true`.
    - Émettre `onProgress` périodiquement (pas à chaque itération) pour les gros volumes.
  • `findPreCreateNearDuplicates(candidate: { title: string; startLocal?: string | null; dueLocal?: string | null; ownerCarnetId: UUIDv7 | null; vaultScope?: string | null }, existingRecords: readonly CanonicalRecord[]): readonly DuplicateAnalysisResult[]` : détection rapide pré-création (<= `5` résultats max, `vault_scope` isolé).
▸ Modifier `src/compute/compute.worker.ts` (`<= 440` l.) :
  • Implémenter `case 'deduplicate_analyze'` via `const { analyzeDuplicates } = await import('./deduplicationEngine.ts');` (chargement paresseux `0` o au repos), avec validation défensive de `request.records` et émission `ProgressEvent` début/fin (`progress.dedup_analyze_start` / `progress.dedup_analyze_done`).
▸ Modifier `src/compute/computeWorkerClient.ts` (`<= 515` l.) :
  • Ajouter la méthode typée `deduplicateAnalyze(params, options)` déléguant à `this.request({ kind: 'deduplicate_analyze', ...params }, { idlePolicy: 'immediate', ...options })`.

CAS E/S CONCRETS & EXIGENCES DE TESTS (`src/__tests__/deduplicationEngine.test.ts`)
▸ **Cas 1 (`exact`) :** 2 fiches dans le même Carnet, titre `"Révision chaudière"` vs `"  revision   chaudiere  "`, même `dueLocal: '2026-10-15'`, même description ➔ classée `'exact'`, `similarityScore === 1`, `differingFields` vide.
▸ **Cas 2 (`valid_distinct` + `v1` cloné) :** 2 fiches `"Loyer"` à `2026-09-01` et `2026-10-01` ➔ `'valid_distinct'` ; 2 fiches de contenu distinct partageant `facets.core.v1SourceId = 'v1-42'` ➔ `'valid_distinct'` avec `clonedLegacyUid: true`.
▸ **Cas 3 (`suspect`) :** 2 fiches `"Devis toiture"` avec `dueLocal` ou `description` différente ➔ `'suspect'` avec `differingFields` contenant les champs divergents (`['dueLocal']`), et `recommendedAction === 'link'` en `scope: 'inter_carnets'`.
▸ **Cas 4 (`vault_scope` Fail-Closed) :** 2 fiches identiques dont une dans un Carnet `vaultScope: 'vault-1'` et une dans un Carnet standard ➔ `0` paire retournée même en `inter_carnets` ; fiche chiffrée (`encryptedPayload !== null`) ➔ `0` paire.
▸ **Cas 5 (`dismissedPairs` & `includeDismissed`) :** paire présente dans `dismissedPairs` masquée par défaut, ré-incluse lorsque `includeDismissed: true`.
▸ **Cas 6 (Performance `O(N)`) :** `3 000` fiches synthétiques (dont `15` vrais doublons et `10` suspects) analysées en `< 500 ms` avec résultats complets et exacts.
▸ **Cas 7 (Couture réelle `ComputeWorker` + négatifs `AbortSignal` & crash respawn) :**
  • Appel réel via `ComputeWorkerClient` + `createComputeWorkerController` (`structuredClone`, `idlePolicy: 'immediate'` ➔ `isRunning() === false` après réponse, `ProgressEvent` reçus).
  • Annulation via `AbortController.abort()` avant/pendant l'analyse ➔ rejet propre `COMPUTE_WORKER_ABORTED` / `AbortError`.
  • Entrées invalides (`records` vide, fiches supprimées/corbeille) ➔ `[]` sans exception.
  • Nettoyage `client.dispose()` dans `try ... finally`.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 40s node scripts/runTestsSafe.mjs src/__tests__/deduplicationEngine.test.ts src/__tests__/computeWorker.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `src/compute/deduplicationEngine.ts` pur, linéaire `O(N)`, `<= 420` l., zéro `while (true)`.
- [ ] `ComputeWorker` charge `deduplicationEngine.ts` en `await import()` paresseux ; `ComputeWorkerClient.deduplicateAnalyze()` libère la RAM (`immediate`).
- [ ] `3` catégories, `v1SourceId`, `dismissedPairs`, `vault_scope` Fail-Closed, charge `3 000` fiches et couture `ComputeWorker` testés et verts.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 3 : Sous-tranche 4.1c.2 — Détecteur heuristique `6` langues, Allowlist URI & Générateur `vCard 3.0` [Helium]

````
Prompt 3 : Sous-tranche 4.1c.2 — Détecteur heuristique `6` langues, Allowlist URI & Générateur `vCard 3.0` [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/compute/ (logique pure sans DOM — zéro import ui-kit/renderer/views/briques)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter le moteur pur `src/compute/interactiveEntitiesDetector.ts` (avec sous-module frère `src/compute/vcard30Builder.ts` si dépassement préventif `> 380` l.) assurant la détection heuristique en `2` couches des entités interactives (`url`, `email`, `phone`, `address`) sur les **`6` langues** (`fr/en/nl/de/es/it`), la liste blanche URI stricte, les exclusions anti-faux-positifs, la construction d'URL de carte PC (`osm` défaut / `google_maps` / `apple_maps`) et la génération **vCard `3.0`** conforme RFC 2426 (échappement + pliage `<= 75` octets UTF-8).

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1 — CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/contracts/shareAndEntities.ts`.

FICHIERS CIBLÉS (`<= 2` fichiers applicatifs + `1` suite de tests)
▸ Créer `src/compute/interactiveEntitiesDetector.ts` (`<= 420` l., 100 % pur sans DOM, zéro regex à backtracking exponentiel ReDoS, plafond d'entrée défensif `MAX_SCAN_LENGTH = 20_000`) :
  • `sanitizeSafeUri(raw: string, allowedProtocols?: readonly string[]): string | null` :
    - Liste blanche stricte par défaut : `http:`, `https:`, `mailto:`, `tel:`, `sms:`, `geo:`.
    - Rejette systématiquement `javascript:`, `data:`, `file:`, `vbscript:`, `blob:`, caractères de contrôle `\r\n\0` et URLs malformées.
  • `buildMapUrl(address: string, provider: MapProviderId = 'osm'): string | null` :
    - `osm` (défaut) : `https://www.openstreetmap.org/search?query=<encodeURIComponent(address)>`
    - `google_maps` : `https://www.google.com/maps/search/?api=1&query=<encodeURIComponent(address)>`
    - `apple_maps` : `https://maps.apple.com/?q=<encodeURIComponent(address)>`
    - Retourne `null` si `address.trim().length === 0`.
  • `normalizeTypedEntity(kind: InteractiveEntityKind, rawValue: string, mapProvider?: MapProviderId): DetectedInteractiveEntity | null` :
    - Valide et construit `safeUri` (`https://` si `url` commence par `www.` uniquement, jamais de schéma interdit ; `mailto:` ; `tel:` nettoyé ; `buildMapUrl` pour `address`).
  • `detectInteractiveEntitiesInText(text: string, options?: { readonly mapProvider?: MapProviderId; readonly enabled?: boolean }): readonly DetectedInteractiveEntity[]` :
    - Si `options?.enabled === false` ou texte vide ➔ `[]`.
    - **Couche 1 (internationale)** : URLs `http(s)://...` / `www....`, adresses e-mail, téléphones internationaux `E.164` (`+33...`, `+32...`, `+41...`, `+49...`, `+44...`, `+31...`, `+34...`, `+39...`, `+1...` avec `8–15` chiffres utiles).
    - **Couche 2 (`6` langues `fr/en/nl/de/es/it`)** :
      - Téléphones nationaux (ex. FR `06 12 34 56 78`, BE/NL `0470 12 34 56` / `06-12345678`, DE `030 1234567`, ES `612 34 56 78`, IT `333 123 4567`, UK `07700 900123`) ;
      - Adresses postales multi-langues reposant sur mots-clés de voie (`rue`, `avenue`, `boulevard`, `impasse`, `allée`, `place`, `chemin`, `street`, `road`, `lane`, `avenue`, `straat`, `laan`, `plein`, `straße`, `strasse`, `weg`, `platz`, `calle`, `avenida`, `plaza`, `via`, `viale`, `piazza`, `corso`) + numéro et/ou code postal/ville.
    - **Exclusions strictes anti-faux-positifs** : ne JAMAIS détecter comme téléphone ou adresse : montants (`12 500 €`, `$1,200.50`, `£450`, `CHF 1200`), pourcentages (`12,5 %`), dates (`25/12/2026`, `2026-12-25`, `12.05.2026`), numéros `SIRET`/`SIREN` (`14` ou `9` chiffres précédés de `SIRET`/`SIREN`), `IBAN` (`FR76 ...`, `BE68 ...`, `DE89 ...`), numéros `TVA` (`FR12345678901`), ni un code postal isolé (`75001`) sans nom de voie.
    - Résultats dédoublonnés par plage sans chevauchement (`startIndex`/`endIndex` exacts, triés par `startIndex`).
▸ Créer `src/compute/vcard30Builder.ts` (ou exporter depuis `interactiveEntitiesDetector.ts` si le total reste `<= 380` l.) :
  • `foldVCardLineUtf8(line: string, maxBytes = 75): string` : plie par octets UTF-8 réels (`TextEncoder`) avec `\r\n ` (CRLF + espace) sans JAMAIS couper au milieu d'un caractère multi-octets (accents, emojis).
  • `escapeVCardValue(raw: string): string` : échappe `\`, `;`, `,` et sauts de ligne `\n` (`\r\n` ➔ `\\n`).
  • `buildVCard30(contact: VCard30Input): string` : produit une vCard `3.0` valide (`BEGIN:VCARD`, `VERSION:3.0`, `FN:`, `N:`, `TEL;TYPE=CELL:`, `EMAIL;TYPE=INTERNET:`, `ADR;TYPE=HOME:`, `URL:`, `NOTE:`, `END:VCARD`) en `CRLF` et `<= 75` octets/ligne.

CAS E/S CONCRETS & EXIGENCES DE TESTS (`src/__tests__/interactiveEntitiesDetector.test.ts`)
▸ **Téléphones `6` langues :** `+33 6 12 34 56 78`, `06 12 34 56 78` (FR), `07700 900123` (EN), `06-12345678` (NL), `030 12345678` (DE), `+34 612 34 56 78` (ES), `+39 333 123 4567` (IT) ➔ tous détectés avec `safeUri` `tel:...`.
▸ **Adresses `6` langues :** `"12 rue de la Paix, 75002 Paris"`, `"221B Baker Street, London"`, `"Damrak 10, 1012 LH Amsterdam"`, `"Friedrichstraße 43, 10117 Berlin"`, `"Calle Mayor 15, 28013 Madrid"`, `"Via Roma 24, 00184 Roma"` ➔ toutes détectées avec `safeUri` OpenStreetMap par défaut (et Google/Apple selon `mapProvider`).
▸ **Faux positifs strictement rejetés :** `"Total : 12 500 € (TVA FR12345678901, SIRET 73282932000074, IBAN FR7630006000011234567890189) le 25/12/2026 à 15,5 %, CP 75001"` ➔ `0` entité détectée !
▸ **Sécurité allowlist URI :** `"javascript:alert(1)"`, `"data:text/html,<script>"`, `"file:///etc/passwd"`, `"vbscript:msgbox(1)"` ➔ `sanitizeSafeUri` retourne `null` et `detectInteractiveEntitiesInText` retourne `0` entité dangereuse.
▸ **vCard `3.0` UTF-8 :** contact avec nom `"Éléonore Château-L'Évêque"`, note longue avec accents & `; , \` ➔ chaque ligne pliée a `new TextEncoder().encode(line).length <= 75`, zéro caractère UTF-8 corrompu (`\uFFFD`), échappements exacts, fins `\r\n`.
▸ **Anti-ReDoS & Désactivation :** chaîne adversariale de `10 000` chiffres/espaces/mots exécutée en `< 100 ms` ; `enabled: false` ➔ `[]`.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 30s node scripts/runTestsSafe.mjs src/__tests__/interactiveEntitiesDetector.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `src/compute/interactiveEntitiesDetector.ts` (+ `vcard30Builder.ts` si scindé) pur, `<= 420` l., sans DOM ni ReDoS.
- [ ] `6` langues, exclusions anti-faux-positifs, allowlist URI, `buildMapUrl` (`osm` défaut) et vCard `3.0` `75` octets UTF-8 validés par tests.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 4 : Sous-tranche 4.1c.3 — Moteur pur de partage multi-canaux `shareChannels.ts` (iOS/Android/PC & seuil `1 500` car.) [Hydrogen]

````
Prompt 4 : Sous-tranche 4.1c.3 — Moteur pur de partage multi-canaux `shareChannels.ts` (iOS/Android/PC & seuil `1 500` car.) [Hydrogen]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/compute/ (logique pure sans DOM — zéro import ui-kit/renderer/views/briques)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter le moteur pur réutilisable `src/compute/shareChannels.ts` (conforme à `ShareChannelsBuilderContract` de `src/contracts/shareAndEntities.ts`) gérant le formatage textuel (`Titres + Dates` par défaut), la feuille native `navigator.share` + `canShare({ files })`, la syntaxe `sms:` multi-OS (`&body=` iOS vs `?body=` Android/PC), les canaux directs (zéro réseau social public) et le garde-fou explicite `<= 1 500` caractères URI encodés sans troncature silencieuse.

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1 — CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/contracts/shareAndEntities.ts`.

FICHIERS CIBLÉS (`1` fichier applicatif + `1` suite de tests)
▸ Créer `src/compute/shareChannels.ts` (`<= 340` l., 100 % pur sans DOM) :
  • Constante `MAX_SHARE_ENCODED_URI_LENGTH = 1500`.
  • `DEFAULT_SHARE_PAYLOAD_OPTIONS: SharePayloadOptions = { includeTitles: true, includeDates: true, includeDueDates: true, includeStatuses: false, includePriorities: false, includeDescriptions: false, includeSubItems: false, includeCustomFields: false }`.
  • `detectSharePlatform(userAgent?: string, maxTouchPoints?: number): SharePlatformKind` : distingue `'ios'` (iPhone/iPad/iPod ou MacIntel + `maxTouchPoints > 1`), `'android'`, `'desktop'`.
  • `canUseNativeShare(nav?: { share?: unknown } | null): boolean` et `canShareFiles(nav?: { canShare?: unknown } | null, files?: readonly File[]): boolean` (défensif `try/catch`).
  • `buildSmsUri(phone: string | null | undefined, body: string, platform: SharePlatformKind): string` :
    - Nettoie le numéro (`+` initial et chiffres) ;
    - Utilise **`sms:<phone>&body=<encoded>` sur `'ios'`** et **`sms:<phone>?body=<encoded>` sur `'android'` / `'desktop'`** (ou `sms:&body=` / `sms:?body=` si téléphone vide).
  • `formatRecordsForShare(records: readonly ShareRecordInput[], options?: Partial<SharePayloadOptions>, labels?: { readonly carnetName?: string; readonly duePrefix?: string; readonly statusPrefix?: string; readonly priorityPrefix?: string }): { readonly subject: string; readonly plainText: string }` :
    - Par défaut : `Titres + Dates` (`startLocal`/`endLocal`/`dueLocal`), zéro note privée sauf opt-in explicite.
    - Si `records` contient des fiches chiffrées verrouillées (`isLockedVault === true`), les exclure systématiquement du texte (Fail-Closed `A3`).
  • `buildShareOutput(params): ShareBuildOutput` :
    - Construit les actions pour les seuls canaux directs autorisés : `'native_share'`, `'copy'`, `'email'` (`mailto:?subject=...&body=...`), `'sms'` (`buildSmsUri`), `'whatsapp'` (`https://wa.me/?text=...`), `'telegram'` (`https://t.me/share/url?text=...`), `'signal'` (repli copie explicite, `uri: null`), `'messenger'` (repli copie explicite, `uri: null`). **Interdiction absolue de tout réseau social public.**
    - Pour chaque canal URI (`email`, `sms`, `whatsapp`, `telegram`) : calcule `encodedLength = uri.length` ; si `encodedLength > MAX_SHARE_ENCODED_URI_LENGTH`, **NE TRONQUE JAMAIS silencieusement** : met `exceedsUriLimit: true`, `available: false`, `uri: null` et `hasUriLimitWarning: true` pour orienter l'utilisateur vers `[ Copier le texte ]` ou `[ Feuille native ]`.
  • Exporte `shareChannelsBuilder: ShareChannelsBuilderContract`.

CAS E/S CONCRETS & EXIGENCES DE TESTS (`src/__tests__/shareChannels.test.ts`)
▸ **Syntaxe `sms:` multi-OS :**
  • `buildSmsUri('+33 6 12 34 56 78', 'Bonjour été', 'ios')` ➔ `'sms:+33612345678&body=Bonjour%20%C3%A9t%C3%A9'`.
  • `buildSmsUri('+33 6 12 34 56 78', 'Bonjour été', 'android')` ➔ `'sms:+33612345678?body=Bonjour%20%C3%A9t%C3%A9'`.
  • `buildSmsUri('', 'Test', 'desktop')` ➔ `'sms:?body=Test'`.
▸ **Seuil exact `1 500` car. encodés :**
  • Texte court (`<= 1 500` car. encodés) ➔ `email`/`sms`/`whatsapp`/`telegram` ont `exceedsUriLimit: false`, `available: true`, `uri` non nul.
  • Texte long avec accents (URI encodée `> 1 500` car.) ➔ `hasUriLimitWarning === true`, `exceedsUriLimit === true`, `uri === null`, `plainText` complet NON tronqué, et `'copy'` reste `available: true`.
▸ **Options par défaut & `vault_scope` :** par défaut seuls Titres + Dates apparaissent (ni description ni priorité) ; une fiche `isLockedVault: true` n'apparaît jamais dans `plainText`.
▸ **`canShare({ files })` & négatifs :** `navigator` absent ou `canShare` qui lève une exception ➔ retourne `false` sans crash ; liste vide `records: []` ➔ `plainText === ''`, zéro crash.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 30s node scripts/runTestsSafe.mjs src/__tests__/shareChannels.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `src/compute/shareChannels.ts` pur (`<= 340` l.), implémente `ShareChannelsBuilderContract`.
- [ ] `sms:` iOS vs Android/PC, seuil `1 500` car. sans troncature, zéro réseau public et Fail-Closed `vault_scope` vérifiés.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 5 : Sous-tranche 4.1c.4 — Socle `i18n` (`dedup.*`, `entities.*`, `share.*`, `modal2.*`) & Styles CSS natifs (`base.css` & `print.css`) [Flash]

````
Prompt 5 : Sous-tranche 4.1c.4 — Socle `i18n` (`dedup.*`, `entities.*`, `share.*`, `modal2.*`) & Styles CSS natifs (`base.css` & `print.css`) [Flash]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/i18n/ + src/theme/ (socle transversal UI — zéro import hors contracts/theme/ui-kit/i18n)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Ajouter l'ensemble des clés `i18n` françaises (`dedup.*`, `entities.*`, `share.*`, réglages Modale 2 carte PC & heuristique, action `Partager`) dans `src/i18n/fr.json` ainsi que les styles CSS natifs correspondants dans `src/theme/base.css` et `src/theme/print.css` (via design tokens `--cami-*` uniquement, zéro couleur en dur, zéro `scale()`), afin que tous les prompts UI suivants (`Prompts 6 à 11`) passent `npm run test:guard` sans aucune clé `t()` manquante ni classe `.cami-*` orpheline.

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1 — CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter la fin de `src/i18n/fr.json`, la fin de `src/theme/base.css` et `src/theme/print.css`.

FICHIERS CIBLÉS (`3` fichiers applicatifs)
▸ Modifier `src/i18n/fr.json` (100 % vocabulaire générique **« élément / sous-élément »**, **« Carnet »**, jamais *« tâche »*) :
  • `action.share`, `tools.menu_title`, `tools.device_settings`, `tools.check_duplicates` ;
  • `modal2.interactive_entities_section`, `modal2.map_provider_label`, `modal2.map_provider_osm`, `modal2.map_provider_google`, `modal2.map_provider_apple`, `modal2.interactive_heuristic_label`, `modal2.interactive_heuristic_help` ;
  • `dedup.*` : titre modal, sous-titre périmètre (`intra` / `inter`), onglets/sections des `3` catégories (`exact`, `valid_distinct`, `suspect`), compteurs `{{count}}`, `5` actions (`keep_a`, `keep_b`, `merge`, `link`, `keep_both`), étiquette différences / accordéon champs identiques (`show_identical`), interrupteur `reinclude_dismissed`, alerte douce pré-création (`precreate_warning`, `precreate_review`), notice `vault_scope` isolé (`vault_isolated_notice`), état vide (`empty_none`), confirmation fusion (`merge_done`, `applied_count`), progression (`progress.dedup_analyze_start`, `progress.dedup_analyze_done`), `brique.deduplication.description` ;
  • `entities.*` : `brique.interactive_entities.label`, `brique.interactive_entities.description`, actions `open_url`, `send_email`, `call_phone`, `send_sms`, `open_map`, `copy_value`, `download_vcard`, `add_to_directory`, `pick_contact`, `pick_contact_unsupported_note`, `vault_confirm_title`, `vault_confirm_msg`, `vault_confirm_accept`, `clipboard_cleared_notice`, `duplicate_contact_warning`, `copied_feedback` ;
  • `share.*` : `title`, `options_heading`, `opt_titles`, `opt_dates`, `opt_due_dates`, `opt_statuses`, `opt_priorities`, `opt_descriptions`, `opt_sub_items`, `opt_custom_fields`, `preview_label`, `channels_heading`, `channel_native`, `channel_copy`, `channel_email`, `channel_sms`, `channel_whatsapp`, `channel_telegram`, `channel_signal`, `channel_messenger`, `uri_limit_warning` (mentionnant `{{max}}` car. et orientant vers Copier / Feuille native), `vault_warning_title`, `vault_warning_msg`, `vault_confirm_toggle`, `copied_done`, `native_failed_fallback`, `empty_selection`.
▸ Modifier `src/theme/base.css` (strictement tokens `var(--cami-*)`, zéro couleur hex/rgb/hsl en dur, zéro `scale()`, cibles tactiles `>= 44px` sur mobile) :
  • Panneau `dedup` : `.cami-dedup-panel`, `.cami-dedup-toolbar`, `.cami-dedup-group`, `.cami-dedup-pair`, `.cami-dedup-compare-grid` (`grid-template-columns: repeat(2, minmax(0, 1fr))` sur `>= 768px`, `1fr` vertical sur `< 768px`), `.cami-dedup-col`, `.cami-dedup-diff-row`, `.cami-dedup-identical-details`, `.cami-dedup-actions`, `.cami-dedup-precreate-callout` ;
  • `interactive-entities` : `.cami-entity-chips`, `.cami-entity-chip`, `.cami-entity-link`, `.cami-entity-action-bar`, `.cami-entity-readonly-text`, `.cami-entity-note` ;
  • `ShareChannelsPanel` : `.cami-share-panel`, `.cami-share-options`, `.cami-share-preview`, `.cami-share-channels`, `.cami-share-channel-btn`, `.cami-share-limit-callout`, `.cami-share-vault-guard` ;
  • Popover/menu `Outils` : `.cami-tools-menu`, `.cami-tools-menu-item`.
▸ Modifier `src/theme/print.css` :
  • Dans `@media print`, masquer proprement `.cami-entity-action-bar`, `.cami-entity-chips`, `.cami-share-panel`, `.cami-dedup-actions`, `.cami-dedup-precreate-callout` et `.cami-tools-menu` (`display: none !important;`).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 30s node scripts/runTestsSafe.mjs src/__tests__/i18nAndDictionary.test.ts src/__tests__/themeAndZoom.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] Toutes les clés `dedup.*`, `entities.*`, `share.*`, `modal2.*` et `tools.*` présentes dans `src/i18n/fr.json` (zéro mot « tâche »).
- [ ] Tous les styles CSS utilisent exclusivement `var(--cami-*)`, zéro couleur en dur, zéro `scale()`, responsive `768 px` et masquage `@media print`.
- [ ] `npm run lint`, `npm run test:guard` et tests `i18n`/`theme` 100 % verts.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 6 : Sous-tranche 4.1c.5 — Panneau unifié `ShareChannelsPanel` & Scission préventive Modale 2 (`modalsGlobalAndDevice` ➔ `modalDeviceSettings`) [Hydrogen]

````
Prompt 6 : Sous-tranche 4.1c.5 — Panneau unifié `ShareChannelsPanel` & Scission préventive Modale 2 (`modalsGlobalAndDevice` ➔ `modalDeviceSettings`) [Hydrogen]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/ui-kit/ (DOM pur natif — ZERO import vers src/compute/, src/kernel/, src/renderer/ ou src/briques/)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
1. Créer le composant UI réutilisable `src/ui-kit/shareChannelsPanel.ts` (panneau unifié de partage multi-canaux, injecté avec `ShareChannelsBuilderContract` de `src/contracts/` pour respecter l'étanchéité DAG stricte, avec `Titres + Dates` cochés par défaut, repli explicite `> 1 500` car. et garde unique `vault_scope`).
2. Scinder préventivement `src/ui-kit/modalsGlobalAndDevice.ts` (actuellement `478` l. / `26 329` o, à `295` o du plafond dur — solde **`AG-02`**) en créant `src/ui-kit/modalDeviceSettings.ts` (ré-exporté par `modalsGlobalAndDevice.ts` pour zéro régression d'imports), et y ajouter les 2 réglages appareil `local_device_kv` de `4.1c` : **Fournisseur de carte PC** (`OpenStreetMap` par défaut / Google Maps / Apple Plans) et **Détection heuristique des entités interactives** (`switch`).

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1 — CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/ui-kit/modalsGlobalAndDevice.ts`, `src/contracts/shareAndEntities.ts` et `src/__tests__/scopeModals.test.ts`.

FICHIERS CIBLÉS (`3` fichiers applicatifs + `1` suite de tests)
▸ Créer `src/ui-kit/shareChannelsPanel.ts` (`<= 340` l., DOM pur, zéro `window.open`, zéro import `src/compute/`) :
  • `createShareChannelsPanel(options: ShareChannelsPanelOptions): ShareChannelsPanelController` et `openShareChannelsModal(options): ModalController`.
  • Options : `records: readonly ShareRecordInput[]`, `carnetName?: string`, `isVaultScoped?: boolean`, `shareBuilder: ShareChannelsBuilderContract`, `platform?: SharePlatformKind`, `navigatorLike?`, `onCopied?`, `doc?`, `stack?`, `i18n?`.
  • Cases à cocher d'options (`Titres` + `Dates` + `Échéances` cochés par défaut ; `Statut`, `Priorité`, `Description`, `Sous-éléments`, `Champs libres` décochés par défaut).
  • Aperçu textuel en lecture seule mis à jour en temps réel (`<textarea readonly>` ou `<pre>`).
  • **Garde unique `vault_scope` (Fail-Closed)** : si `isVaultScoped === true`, afficher `.cami-share-vault-guard` avec case de consentement explicite non cochée par défaut ; tant que non cochée, les boutons d'envoi/copie externe restent désactivés (ou bloqués).
  • **Canaux directs uniquement** :
    - Bouton `[ Partager (appareil) ]` (`native_share`) affiché uniquement si `shareBuilder.canUseNativeShare(...) === true` ;
    - Bouton `[ Copier le texte ]` (`copy`) toujours disponible ;
    - Liens `<a class="cami-btn cami-share-channel-btn" target="_blank" rel="noopener noreferrer">` (zéro `window.open` !) pour `email`, `sms`, `whatsapp`, `telegram` lorsqu'ils sont sous la limite `1 500` car. ;
    - Lorsque `hasUriLimitWarning === true`, afficher `.cami-callout-explain.cami-share-limit-callout` expliquant la limite `1 500` car. et proposant le repli `[ Copier le texte ]` sans troncature ;
    - Pour `signal`/`messenger`, bouton qui copie le texte et affiche un retour clair.
  • `unmount()` nettoie intégralement tous les boutons, champs et écouteurs DOM (`0 ms`).
▸ Créer `src/ui-kit/modalDeviceSettings.ts` (`<= 280` l.) :
  • Extraire proprement `openDeviceSettingsModal` et `DeviceSettingsModalOptions` depuis `src/ui-kit/modalsGlobalAndDevice.ts` (sans aucune régression de comportement existant : densité, zoom `createZoomControlPanel`, rollback complet sur Annuler, calendrier mensuel, Mode Développeur, Diagnostic sans mot « Santé »).
  • Ajouter la section `modal2.interactive_entities_section` contenant :
    - Sélecteur `map_provider` (`osm` défaut / `google_maps` / `apple_maps`) alimentant `draft.mapProvider` ;
    - Interrupteur `interactive_heuristic` (`boolean`, défaut `true`) alimentant `draft.interactiveEntitiesHeuristicEnabled` ;
    - Restauration propre des valeurs initiales si Annuler (`A4`).
▸ Alléger `src/ui-kit/modalsGlobalAndDevice.ts` (`<= 310` l., `<= 16 Ko`) :
  • Conserver `openGlobalSettingsModal` et ré-exporter `openDeviceSettingsModal` et `type DeviceSettingsModalOptions` depuis `./modalDeviceSettings.ts`.

CAS E/S CONCRETS & EXIGENCES DE TESTS (`src/__tests__/shareChannelsPanelAndModal2.test.ts`)
▸ **Couture réelle sans mock intermédiaire :** passer le vrai `shareChannelsBuilder` (de `src/compute/shareChannels.ts`) dans le test vers `createShareChannelsPanel` :
  • Par défaut, `Titres + Dates` cochés ➔ aperçu contient titre + date, pas la description ; cocher `Description` met à jour l'aperçu et les liens `href`.
  • Texte `> 1 500` car. encodés ➔ `.cami-share-limit-callout` visible, zéro lien tronqué, bouton `[ Copier ]` fonctionnel.
  • Carnet `isVaultScoped: true` ➔ actions de partage bloquées tant que le consentement unique n'est pas coché, puis débloquées après cochage.
  • Zéro appel `window.open` ; liens externes portent `rel="noopener noreferrer"` et `target="_blank"`.
▸ **Modale 2 scindée (`AG-02`) :**
  • Changement de `mapProvider` (`osm ➔ google_maps`) + bascule `interactiveEntitiesHeuristicEnabled: false` ➔ `Enregistrer` transmet exactement ces valeurs à `onSave` ;
  • **Test négatif rollback (`A4`)** : modifier `mapProvider`, cliquer `Annuler` ➔ `onSave` non appelé ;
  • **Cycle ouvrir ➔ fermer ➔ rouvrir + `unmount()`** : zéro écouteur orphelin, nettoyage dans `try ... finally` ; proscrire `assert.*Equal` sur nœuds DOM.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 35s node scripts/runTestsSafe.mjs src/__tests__/shareChannelsPanelAndModal2.test.ts src/__tests__/scopeModals.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `modalsGlobalAndDevice.ts` (`<= 310` l.) et `modalDeviceSettings.ts` (`<= 280` l.) tous deux largement sous `450` l. / `22 Ko` (`AG-02` soldé).
- [ ] `src/ui-kit/shareChannelsPanel.ts` sans aucun import vers `src/compute/` (DAG strict).
- [ ] `npm run lint`, `npm run test:guard` et tests Modale 2 / `ShareChannelsPanel` 100 % verts.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 7 : Sous-tranche 4.1c.6 — Brique transverse `9ᵉ` `deduplication` (`alwaysActive`, panneau comparatif `G.2` & fusion `1` `Undo`) [Helium]

````
Prompt 7 : Sous-tranche 4.1c.6 — Brique transverse `9ᵉ` `deduplication` (`alwaysActive`, panneau comparatif `G.2` & fusion `1` `Undo`) [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/briques/deduplication/ (brique étanche import() — ZERO import croisé vers une autre brique ni vers src/templates/)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter la `9ᵉ` brique transverse obligatoire (`alwaysActive: true`, `allowMultipleInstances: false`) `src/briques/deduplication/` avec son panneau comparatif responsive `G.2` (`2` colonnes PC `>= 768 px` / vertical écarts + accordéon identiques smartphone `< 768 px`), ses `5` actions sans pré-cochage des suspects, sa fusion atomique en `1` `CommandBatch` `Undo` transférant les sous-éléments WBS et `links`, son alerte douce `.cami-callout-explain` pré-création, son interrupteur *Ré-inclure ignorées* (`dismissedDuplicatePairs`), son isolement `vault_scope` et son respect strict du mode Lecture seule.

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1 — CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/contracts/plugins.ts`, `src/compute/deduplicationEngine.ts` et un exemple de brique `4.1b` (ex. `src/briques/planification-capacite/index.ts`).

FICHIERS CIBLÉS (`2` fichiers applicatifs + `1` suite de tests)
▸ Créer `src/briques/deduplication/dedupComparePanel.ts` (`<= 380` l., DOM pur, anti-singleton par conteneur) :
  • `createDedupComparePanel(options): DedupComparePanelController` :
    - Regroupe les résultats en `3` sections distinctes :
      1. **Vrais doublons (`exact`)** : action par défaut sélectionnable *Garder A* (seule catégorie pré-sélectionnable par défaut, jamais les suspects) ;
      2. **Faux doublons valides (`valid_distinct`)** : informatifs conservés à 100 % (mention explicite si `clonedLegacyUid === true`) ;
      3. **Faux doublons suspects (`suspect`)** : **JAMAIS pré-cochés** ; défaut sécuritaire = *Tout conserver* (`keep_both`).
    - Affichage comparatif `G.2` : grille `.cami-dedup-compare-grid` (`2` colonnes PC `>= 768 px`, empilé mobile `< 768 px`), mise en évidence des seuls champs divergents (`differingFields`) + accordéon `<details class="cami-dedup-identical-details">` replié par défaut pour les champs identiques.
    - **`5` actions explicites** sur chaque paire suspecte/exacte (toutes actions d'écriture masquées/retirées du DOM si `readOnly === true` !) :
      1. *Garder A* (`keep_a` ➔ met B en Corbeille via `record.trash`) ;
      2. *Garder B* (`keep_b` ➔ met A en Corbeille via `record.trash`) ;
      3. *Fusionner* (`merge` ➔ exécute **1 seul `CommandBatch` `Undo` atomique** qui fusionne les champs/description/facettes manquants de B dans A, ré-attache tous les enfants WBS de B vers `parentId = A.id`, transfère les `links` de B vers A sans doublon ni auto-lien, et place B en Corbeille) ;
      4. *Relier* (`link` ➔ crée un lien canonique `link.upsert` entre A et B en inter-Carnets ou intra-Carnet et mémorise la paire dans `dismissedDuplicatePairs`) ;
      5. *Tout conserver* (`keep_both` ➔ enregistre la paire dans `space.payload.dismissedDuplicatePairs` via `space.upsert` pour ne plus alerter).
    - Interrupteur `[ Ré-inclure les paires ignorées ]` (`includeDismissed`) relançant l'analyse.
    - Bannière informative si Carnet `vault_scope` (rappel d'isolation stricte).
    - `unmount()` retire 100 % des nœuds DOM et écouteurs (`0 ms`).
▸ Créer `src/briques/deduplication/index.ts` (`<= 280` l.) :
  • Exporte `default` implémentant `BriquePlugin<HTMLElement>` :
    - `id: 'deduplication'`, `alwaysActive: true`, `allowMultipleInstances: false` ;
    - `labelKey: 'brique.deduplication.label'`, `descriptionKey: 'brique.deduplication.description'`, `iconId: '3B'` ;
    - `mount(ctx)` : monte `createDedupComparePanel` dans `ctx.container` (avec exécution via `computeWorkerClient.deduplicateAnalyze(...)` injecté ou repli pur `analyzeDuplicates(...)`, respectant `ctx.signal`, `ctx.readOnly`, `ctx.commandBus`, `ctx.queryBus`, et stockant l'instance par conteneur dans un `Map`, zéro singleton global) ;
    - `unmount()` : démonte proprement toutes les instances actives (`0 ms`) ;
    - `detecterUsageDansDonnees`, `preparerDestinationAvantTransfert`, `purgeZeroTrace` (no-op protégé puisque `alwaysActive: true`, jamais destructif) ;
  • Exporte aussi `createPreCreateDuplicateCallout(options)` rendant l'alerte douce `.cami-callout-explain.cami-dedup-precreate-callout` lors de la saisie d'un titre/date proche d'un élément existant (utilise `findPreCreateNearDuplicates`, zéro blocage de création).

CAS E/S CONCRETS & EXIGENCES DE TESTS (`src/__tests__/briqueDeduplication.test.ts`)
▸ **Couture réelle `CommandBus` + `node:sqlite` (zéro mock sur la fusion !)** :
  • Scénario *Fusionner* (`merge`) sur A (sans description) + B (avec description `"Notes importantes"`, `1` enfant WBS `C` et `1` lien sortant vers `D`) :
    - Vérifier après fusion : A contient `"Notes importantes"`, `C.parentId === A.id`, lien transféré vers `A -> D`, B en Corbeille ;
    - Exécuter **`commandBus.undo(carnetId)` (1 seul `Undo` !)** ➔ vérifier restauration atomique intégrale : A retrouve son état initial, `C.parentId === B.id`, B restauré hors Corbeille !
▸ **Défaut sécuritaire & *Tout conserver* :** aucune paire suspecte pré-cochée au montage ; clic *Tout conserver* persiste `dismissedDuplicatePairs` dans `space.payload` et masque la paire ; cocher *Ré-inclure ignorées* la réaffiche.
▸ **Tests négatifs obligatoires (`3` catégories) :**
  • `readOnly: true` ➔ zéro bouton d'écriture (`keep_a`, `keep_b`, `merge`, `link`, `keep_both`) dans le DOM ;
  • `vault_scope` ➔ notice d'isolation affichée, aucune fuite inter-Carnets ;
  • Cycle `mount() ➔ unmount() ➔ mount()` + `AbortSignal` annulé ➔ `0` nœud/écouteur résiduel ; pré-alerte création non bloquante.
  • Nettoyage dans `try ... finally` ; proscrire `assert.*Equal` sur nœuds DOM.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 40s node scripts/runTestsSafe.mjs src/__tests__/briqueDeduplication.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `src/briques/deduplication/{index,dedupComparePanel}.ts` créés (`<= 380` l. chacun), `alwaysActive: true`, zéro import croisé.
- [ ] Fusion atomique WBS + `links` réversible en `1` `Undo` prouvée sur vraie couture `CommandBus` + `node:sqlite`.
- [ ] `readOnly`, `vault_scope`, `dismissedDuplicatePairs`, pré-alerte création et `unmount()` `0 ms` vérifiés.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 8 : Sous-tranche 4.1c.7 — Brique transverse `12ᵉ` `interactive-entities` (`alwaysActive`, lecture seule heuristique, actions édition, vCard & Contact Picker) [Helium]

````
Prompt 8 : Sous-tranche 4.1c.7 — Brique transverse `12ᵉ` `interactive-entities` (`alwaysActive`, lecture seule heuristique, actions édition, vCard & Contact Picker) [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/briques/interactive-entities/ (brique étanche import() — ZERO import croisé vers src/briques/deduplication/ ni src/templates/)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter la `12ᵉ` brique transverse obligatoire (`alwaysActive: true`, `allowMultipleInstances: false`) `src/briques/interactive-entities/` offrant :
- en **rendu lecture seule uniquement** (jamais dans `<input>`/`<textarea>`), la mise en valeur heuristique désactivable (`interactiveEntitiesHeuristicEnabled`) des URLs, e-mails, téléphones et adresses (`6` langues) ;
- en **édition sur champs typés** (`url`, `email`, `phone`, `address`), des barres d'actions rapides sûres (`<a target="_blank" rel="noopener noreferrer">`, zéro `window.open`), carte PC (`osm`/`google_maps`/`apple_maps`), export **vCard `3.0`** (révocation différée `Blob URL` nettoyée au `unmount()`), *Ajouter à l'Annuaire* (avec anti-doublon préalable via `queryBus`/`CommandBus` **sans import croisé vers `deduplication`**) et *Contact Picker API* Android + note transparente iOS/PC ;
- garde unique `vault_scope` Fail-Closed + nettoyage best-effort du presse-papiers au verrouillage du coffre si la fenêtre a le focus.

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1 — CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/compute/interactiveEntitiesDetector.ts`, `src/compute/shareChannels.ts` (`buildSmsUri`) et `src/contracts/plugins.ts`.

FICHIERS CIBLÉS (`2` fichiers applicatifs + `1` suite de tests)
▸ Créer `src/briques/interactive-entities/entityActionChips.ts` (`<= 340` l., DOM pur, zéro `window.open`, zéro `innerHTML`) :
  • `renderReadOnlyInteractiveText(container, text, options)` :
    - Si `heuristicEnabled === false`, affiche simplement un nœud texte pur (`textContent`).
    - Sinon découpe linéairement le texte selon `detectInteractiveEntitiesInText(...)` en alternant `Text` natifs et `<span class="cami-entity-chip">` / `<a class="cami-entity-link" target="_blank" rel="noopener noreferrer">` (uniquement si `safeUri !== null`). Ne touche JAMAIS aucun `<input>`/`<textarea>`.
  • `createTypedFieldActionBar(options)` :
    - Produit `.cami-entity-action-bar` selon `kind` (`url` ➔ Ouvrir + Copier ; `email` ➔ Écrire `mailto:` + Copier ; `phone` ➔ Appeler `tel:` + SMS `buildSmsUri` multi-OS + vCard `3.0` + Copier ; `address` ➔ Carte `buildMapUrl(value, mapProvider)` + Copier) + bouton `[ Ajouter à l'Annuaire ]` (masqué si `readOnly === true` ; avant création `person_physical`, vérifie via `queryBus.queryRecords({ ownerCarnetId: null, kind: 'person_physical', ... })` l'existence d'un contact portant même e-mail/téléphone/nom et avertit sans import croisé vers `deduplication` !) + bouton `[ Importer un contact ]` uniquement si `navigator.contacts?.select` est disponible (sinon note discrète `.cami-entity-note` expliquant l'indisponibilité sur iOS/PC, jamais de bouton grisé factice !).
    - **Garde unique `vault_scope` (Fail-Closed)** : si `isVaultScoped === true`, toute sortie externe (ouvrir lien/carte/appel/SMS/copier/vCard) demande `openConfirmDialog` une seule fois par session de montage (consentement explicite), et si copie presse-papiers effectuée en `vault_scope`, enregistre un nettoyeur best-effort `clearVaultClipboardIfFocused()` qui efface le presse-papiers (`clipboard.writeText('')`) au verrouillage/démontage si `doc.hasFocus?.() === true`.
    - Export vCard `3.0` via `Blob` + `URL.createObjectURL` et révocation différée (`setTimeout(..., 1000)` + nettoyage immédiat dans `dispose()`/`unmount()` `A4`).
▸ Créer `src/briques/interactive-entities/index.ts` (`<= 240` l.) :
  • Exporte `default` implémentant `BriquePlugin<HTMLElement>` :
    - `id: 'interactive-entities'`, `alwaysActive: true`, `allowMultipleInstances: false` ;
    - `labelKey: 'brique.interactive_entities.label'`, `descriptionKey: 'brique.interactive_entities.description'`, `iconId: '2B'` ;
    - `mount(ctx)` : monte l'analyse lecture seule et/ou les barres d'actions des champs typés transmis dans `ctx` (anti-singleton `Map` par conteneur, respect `ctx.readOnly`, `ctx.signal`, `mapProvider`, `heuristicEnabled`) ;
    - `unmount()` : démonte tous les contrôleurs, révoque immédiatement les `Blob URL` en attente et libère tous les écouteurs (`0 ms`) ;
    - `detecterUsageDansDonnees`, `preparerDestinationAvantTransfert`, `purgeZeroTrace` (protégé `alwaysActive: true`).

CAS E/S CONCRETS & EXIGENCES DE TESTS (`src/__tests__/briqueInteractiveEntities.test.ts`)
▸ **Lecture seule vs Édition :**
  • Texte `"Appeler +33 6 12 34 56 78 ou voir https://example.org"` avec `heuristicEnabled: true` ➔ `2` liens sûrs `tel:` et `https:` (`rel="noopener noreferrer"`), zéro `<input>` altéré ; avec `heuristicEnabled: false` ➔ `0` lien, texte brut uniquement.
  • URL malveillante `"javascript:alert(1)"` ➔ aucun `<a>` généré.
▸ **Champs typés, vCard `3.0` & Contact Picker :**
  • Champ `address` + `mapProvider: 'osm'` ➔ lien OpenStreetMap ; `mapProvider: 'google_maps'` ➔ lien Google Maps.
  • Clic vCard ➔ génère un `Blob` `text/vcard` valide (`BEGIN:VCARD` / `VERSION:3.0`), déclenche `createObjectURL` puis `revokeObjectURL` au `unmount()`.
  • Sans `navigator.contacts` ➔ zéro bouton Contact Picker grisé, note transparente `.cami-entity-note` présente ; avec `navigator.contacts.select` simulé ➔ bouton actif remplissant le champ.
▸ **Anti-doublon Annuaire sans import croisé :** clic *Ajouter à l'Annuaire* avec contact existant portant le même téléphone ➔ avertissement sans création en double ; contact neuf ➔ `commandBus.dispatch({ kind: 'record.create', targetCarnetId: null, ... })`.
▸ **Tests négatifs (`vault_scope`, `readOnly`, `unmount()`) :**
  • `isVaultScoped: true` ➔ `openConfirmDialog` requis avant sortie externe ; refus ➔ aucune copie/ouverture ; acceptation puis `clearVaultClipboardIfFocused()` ➔ presse-papiers vidé si focus.
  • `readOnly: true` ➔ bouton *Ajouter à l'Annuaire* absent du DOM.
  • Cycle `mount() ➔ unmount() ➔ mount()` ➔ `0` nœud/écouteur/Blob URL orphelin ; nettoyage dans `try ... finally`.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 35s node scripts/runTestsSafe.mjs src/__tests__/briqueInteractiveEntities.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `src/briques/interactive-entities/{index,entityActionChips}.ts` créés (`<= 340` l. chacun), `alwaysActive: true`, zéro import croisé vers `deduplication`.
- [ ] Zéro `window.open`, zéro `innerHTML`, allowlist URI, garde `vault_scope` + nettoyage presse-papiers, vCard `3.0` révoqué au `unmount()` vérifiés.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 9 : Sous-tranche 4.1c.8A — Pont `carnetToolsAndShareBridge.ts`, normalisation Modale 2 & couture Modale 3 [Hydrogen]

````
Prompt 9 : Sous-tranche 4.1c.8A — Pont `carnetToolsAndShareBridge.ts`, normalisation Modale 2 & couture Modale 3 [Hydrogen]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/renderer/ (ZERO import vers src/briques/ ni src/templates/ — uniquement via registres paresseux getBriqueLoader)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Créer le pont dédié `src/renderer/carnetToolsAndShareBridge.ts` (évitant de surcharger `carnetViewHost.ts` `487` l. et `shellModalsBridge.ts` `22,1 Ko`), normaliser les 2 nouveaux réglages appareil `mapProvider` et `interactiveEntitiesHeuristicEnabled` dans `shellCarnetSettingsMapper.ts` (avec persistance `local_device_kv` dans Modale 2), et raccorder réellement le bouton `[ Vérifier les doublons ]` de la Modale 3 (`shellModalsBridge.ts`) vers la brique `deduplication` chargée paresseusement.

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/renderer/shellCarnetSettingsMapper.ts`, `src/renderer/shellModalsBridge.ts` (lignes 160–230) et `src/renderer/carnetViewHost.ts` (`globalBriqueLoaders` / `registerBriquePlugin`).
▸ Inspecter `src/compute/shareChannels.ts` et `src/ui-kit/shareChannelsPanel.ts`.

FICHIERS CIBLÉS (`3` fichiers applicatifs + mise à jour tests ciblés)
▸ Créer `src/renderer/carnetToolsAndShareBridge.ts` (`<= 340` l., zéro import `src/briques/`) :
  • `createCarnetToolsAndShareBridge(deps): CarnetToolsAndShareBridgeController` exposant :
    1. `openDeduplicationAssistant(params: { doc: Document; carnetId: UUIDv7 | null; scope?: 'intra_carnet' | 'inter_carnets' }): Promise<ModalController | null>` :
       - Charge paresseusement le plugin `'deduplication'` via `deps.getBriqueLoader('deduplication')` ;
       - Récupère les fiches actives via `queryBus.queryRecords` (tous les Carnets non chiffrés si `inter_carnets`, ou le seul Carnet courant si `intra_carnet` — respect strict `vault_scope`) ;
       - Ouvre une `Modal` standard (`×`, `ModalStack`, `unmount()` du plugin à la fermeture `0 ms`) hébergeant `plugin.mount(...)` avec `computeWorkerClient`, `commandBus`, `queryBus`, `progressBus`, `readOnly` et `onChanged ➔ onRequestRefresh`.
    2. `openShareModalForRecords(params: { doc: Document; space: CanonicalSpace; records: readonly CanonicalRecord[] }): ModalController` :
       - Convertit les `CanonicalRecord` en `ShareRecordInput` (détectant `isVaultScoped = Boolean(space.payload?.vaultKeyRing || records.some(r => r.vaultScope))` et `isLockedVault = records.some(r => r.encryptedPayload !== null)`) ;
       - Ouvre `openShareChannelsModal` en injectant le vrai `shareChannelsBuilder` de `src/compute/shareChannels.ts`.
    3. `evaluatePreCreateDuplicates(space: CanonicalSpace, draftTitle: string, startLocal: string | null, dueLocal: string | null, existingRecords: readonly CanonicalRecord[])` : délègue à `findPreCreateNearDuplicates` (`src/compute/deduplicationEngine.ts`).
    4. `mountInteractiveEntitiesForRecord(params)` : charge paresseusement `'interactive-entities'` via `deps.getBriqueLoader('interactive-entities')` en lui transmettant `mapProvider` et `heuristicEnabled` lus depuis `readDeviceSettings()` (`local_device_kv`), et retourne une fonction `dispose()` garantissant `plugin.unmount()` `0 ms`.
    5. `dispose()` : ferme proprement les modales ouvertes et démonte les plugins actifs.
▸ Modifier `src/renderer/shellCarnetSettingsMapper.ts` (`<= 285` l.) :
  • Dans `createDefaultDeviceSettings` et `normalizeDeviceSettings`, définir par défaut `mapProvider: 'osm'` (validé dans `['osm', 'google_maps', 'apple_maps']`) et `interactiveEntitiesHeuristicEnabled: true` (préservant la rétrocompatibilité sur anciens payloads `local_device_kv`).
▸ Modifier `src/renderer/shellModalsBridge.ts` (`<= 395` l., `<= 23,5 Ko`) :
  • Ajouter l'option `readonly onCheckDuplicates?: (carnetId: UUIDv7) => void | Promise<void>;` sur `ShellModalsBridgeOptions` et la relayer à `openCarnetSettingsModal({ ..., onCheckDuplicates: (id) => { void options.onCheckDuplicates?.(id); } })`.

CAS E/S CONCRETS & EXIGENCES DE TESTS
▸ Étendre `src/__tests__/scopeModals.test.ts` (ou créer `src/__tests__/carnetToolsAndShareBridge.test.ts`) :
  • Persistance Modale 2 (`local_device_kv`) : sauvegarde `mapProvider: 'apple_maps'` + `interactiveEntitiesHeuristicEnabled: false` ➔ relecture via `readDeviceSettings()` retourne exactement ces valeurs ; anciens réglages sans ces clés ➔ repli `'osm'` et `true`.
  • Clic `[ Vérifier les doublons ]` en Modale 3 ➔ déclenche `onCheckDuplicates(carnetId)` ➔ ouvre l'assistant `deduplication` via le loader paresseux et appelle `unmount()` à la fermeture de la modale.
  • `openShareModalForRecords` sur Carnet normal vs `vault_scope` ➔ injecte `shareChannelsBuilder`, affiche la garde `vault_scope` sur Carnet chiffré, et démonte proprement à la fermeture (`try ... finally`).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 35s node scripts/runTestsSafe.mjs src/__tests__/scopeModals.test.ts src/__tests__/carnetToolsAndShareBridge.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `src/renderer/carnetToolsAndShareBridge.ts` créé (`<= 340` l.), zéro import `src/briques/` (DAG 100 % conforme).
- [ ] `shellCarnetSettingsMapper.ts` normalise `mapProvider` (`'osm'` défaut) et `interactiveEntitiesHeuristicEnabled` (`true` défaut).
- [ ] Bouton `[ Vérifier les doublons ]` de Modale 3 réellement câblé, `shellModalsBridge.ts <= 23,5 Ko`.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 10 : Sous-tranche 4.1c.8B — Câblage `ActionBar` (`Partager`), Menu `Outils` (`Vérifier les doublons`) & `rendererChromeMount` [Hydrogen]

````
Prompt 10 : Sous-tranche 4.1c.8B — Câblage `ActionBar` (`Partager`), Menu `Outils` (`Vérifier les doublons`) & `rendererChromeMount` [Hydrogen]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/renderer/ (ZERO import vers src/briques/ ni src/templates/)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Raccorder dans la coquille applicative (`src/renderer/`) :
1. L'action **`Partager`** (`requiresWrite: false` — accessible aussi en Lecture seule) dans la barre d'action contextuelle fixe (`individualActions` et `batchActions`) vers `ShareChannelsPanel` ;
2. Le bouton **`Outils`** de l'en-tête Option M1 afin qu'il propose un menu contextuel accessible (cycle complet du focus clavier + `Échap` + clic extérieur) offrant **`Vérifier les doublons`** (Carnet actif ou inter-Carnets) et **`Réglages de cet appareil & Diagnostic`** (Modale 2), tout en câblant `onCheckDuplicates` de la Modale 3 sur `carnetToolsAndShareBridge`.

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1 — CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/renderer/workspaceViewBuilder.ts` (lignes 20–45), `src/renderer/rendererShellActions.ts` (lignes 20–175) et `src/renderer/rendererChromeMount.ts` (lignes 240–380).

FICHIERS CIBLÉS (`3` fichiers applicatifs + mise à jour test ciblé)
▸ Modifier `src/renderer/workspaceViewBuilder.ts` (`<= 270` l.) :
  • Dans `createOperationalBarActions(i18nSvc)`, ajouter `{ id: 'share', label: i18nSvc.t('action.share'), variant: 'neutral', requiresWrite: false }` dans `individualActions` ET `batchActions`.
▸ Modifier `src/renderer/rendererShellActions.ts` (`<= 380` l.) :
  • Ajouter `readonly onShareRecords?: (records: readonly CanonicalRecord[]) => void;` dans `ActionBarDispatchDeps` ;
  • Dans `executeActionBarCommand`, traiter `deps.actionId === 'share'` : charger les `CanonicalRecord` des `targetIds` via `queryBus.getRecord` (en filtrant les `null` et en respectant `deps.isDisposed()`), puis invoquer `deps.onShareRecords?.(records)`.
▸ Modifier `src/renderer/rendererChromeMount.ts` (`<= 450` l.) :
  • Instancier `carnetToolsAndShareBridge` (en lui passant `getBriqueLoader` depuis `carnetViewHost`, `computeWorkerClient` optionnel, `commandBus`, `queryBus`, `progressBus`, `readDeviceSettings`, `stack`, `i18nSvc`, `onRequestRefresh`) et nettoyer dans `cleanups`.
  • Passer `onCheckDuplicates` à `createShellModalsBridge` (Modale 3 ➔ `toolsBridge.openDeduplicationAssistant`).
  • Sur clic `actionId === 'tools'` dans l'en-tête M1, ouvrir un popover accessible `.cami-tools-menu` (`role="menu"`, `aria-expanded`, fermeture `Échap` + clic extérieur + retour du focus au déclencheur) contenant :
    - `[ Vérifier les doublons ]` (`tools.check_duplicates`) ➔ `toolsBridge.openDeduplicationAssistant` ;
    - `[ Réglages de cet appareil & Diagnostic ]` (`tools.device_settings`) ➔ `bridge.openDeviceModal()`.
  • Transmettre `onShareRecords` dans `executeActionBarCommand` ➔ `toolsBridge.openShareModalForRecords`.
  • Exposer `toolsBridge` dans `BuiltShellChrome` pour le prompt suivant (`carnetEditorAndNotice`).

CAS E/S CONCRETS & EXIGENCES DE TESTS
▸ Étendre `src/__tests__/universalRenderer.test.ts` (ou `src/__tests__/appShell.test.ts`) :
  • Sélectionner `1` élément (puis `2` éléments en lot) ➔ bouton `Partager` présent dans `FixedContextActionBar` (y compris lorsque `readOnly: true` !) ➔ clic ouvre `ShareChannelsPanel` avec le/les titres sélectionnés.
  • Clic sur `Outils` en en-tête ➔ menu `.cami-tools-menu` s'ouvre, `Échap` le ferme et rend le focus, clic sur *Vérifier les doublons* déclenche l'assistant `deduplication` ; clic sur *Réglages de cet appareil* ouvre Modale 2.
  • Vérifier zéro fuite d'écouteur après `unmount()` dans `try ... finally`.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 40s node scripts/runTestsSafe.mjs src/__tests__/universalRenderer.test.ts src/__tests__/appShell.test.ts`

CHECKLIST D'ACCEPTATION
- [ ] `Partager` actif en individuel et en lot (même en `readOnly`), zéro bouton mort (`AG-03`).
- [ ] Menu `Outils` accessible au clavier (`Échap`, retour focus) relié à `deduplication` et Modale 2.
- [ ] Tous les modules modifiés restent sous `<= 450` l. / `<= 22 Ko`, zéro import `src/briques/`.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 11 : Sous-tranche 4.1c.8C — Câblage Modale d'édition (`interactive-entities`, pré-alerte doublon, `Partager`) & Enregistrement paresseux `src/appEntry.ts` [Helium]

````
Prompt 11 : Sous-tranche 4.1c.8C — Câblage Modale d'édition (`interactive-entities`, pré-alerte doublon, `Partager`) & Enregistrement paresseux `src/appEntry.ts` [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : Exception bornée de câblage final — 3 fichiers sur src/ui-kit/ + src/renderer/ + src/appEntry.ts (enregistrement paresseux import() uniquement dans src/appEntry.ts ; zéro import vers src/briques/ depuis ui-kit ou renderer)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Achever le câblage bout-en-bout de la sous-tranche `4.1c` :
1. Exposer dans la Modale d'édition d'élément (`elementEditorModal.ts`) et son contrôleur (`carnetEditorAndNotice.ts`) :
   - le bouton **`[ Partager ]`** en mode édition (y compris en Lecture seule !) ;
   - la **pré-alerte douce `.cami-callout-explain`** en mode création dès qu'un titre/date correspond à un élément existant du Carnet ;
   - le montage paresseux d'**`interactive-entities`** sur le contenu lecture seule (en mode `readOnly`) et sur les champs typés (`url`/`email`/`phone`/`address`) avec démontage `0 ms` à la fermeture de la modale ;
2. Enregistrer paresseusement `deduplication` et `interactive-entities` dans `src/appEntry.ts` (`() => import(...)`, `0` octet au boot) et transmettre `computeWorkerClient` à `createUniversalRenderer`.

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/ui-kit/elementEditorModal.ts` (lignes 150–406), `src/ui-kit/elementEditorTypes.ts`, `src/renderer/carnetEditorAndNotice.ts` (lignes 40–100 & 200–378) et `src/appEntry.ts` (lignes 65–85 & 210–320).

FICHIERS CIBLÉS (exception bornée de câblage final : `3` fichiers applicatifs principaux sur 3 compartiments en cascade + relais léger `universalRenderer.ts`/`carnetViewHost.ts` si nécessaire, maintenir chaque fichier `<= 495` l. / `<= 22 Ko`)
▸ Modifier `src/ui-kit/elementEditorModal.ts` (`<= 445` l. — déplacer tout nouveau type d'option dans `elementEditorTypes.ts` si utile) :
  • Ajouter les callbacks optionnels (rétrocompatibles) :
    - `readonly onShare?: (draft: ElementEditorDraft) => void;` ➔ affiche un bouton `[ Partager ]` dans le pied de modale en mode `'edit'` (y compris lorsque `readOnly === true` : créer un pied léger contenant `[ Partager ]` si `readOnly && onShare`) ;
    - `readonly onEvaluateNearDuplicate?: (draft: ElementEditorDraft) => string | null;` ➔ met à jour une bannière douce `.cami-callout-explain.cami-dedup-precreate-callout` (masquée via `[hidden]` si `null`, jamais bloquante pour Enregistrer) ;
    - `readonly onMountInteractiveEntities?: (slot: HTMLElement, draft: ElementEditorDraft, readOnly: boolean) => (() => void) | void;` ➔ monte un conteneur `.cami-editor-entities-slot` nettoyé systématiquement dans `cleanupAll()` (`0 ms`).
▸ Modifier `src/renderer/carnetEditorAndNotice.ts` (`<= 420` l.) :
  • Relier `onShare`, `onEvaluateNearDuplicate` (en mode `'create'`, utilisant `existingRecords` du Carnet) et `onMountInteractiveEntities` vers `carnetToolsAndShareBridge` (transmis via `EditorAndNoticeDeps`).
  • Nettoyer systématiquement la fonction `dispose()` d'`interactive-entities` à la fermeture de la modale (`A4`).
▸ Modifier `src/appEntry.ts` (`<= 340` l.) :
  • Dans `registerDefaultCarnet1Plugins()`, enregistrer paresseusement les `2` nouvelles briques transverses `alwaysActive` :
    - `registerBriquePlugin('deduplication', () => import('./briques/deduplication/index.ts').then((m) => m.default));`
    - `registerBriquePlugin('interactive-entities', () => import('./briques/interactive-entities/index.ts').then((m) => m.default));`
  • Relayer `computeWorkerClient` dans `createUniversalRenderer(...)` (et `bridgeWorkerProgress` sur `computeWorkerClient.onProgress` vers `progressBus` si non encore ponté, avec nettoyage au `unmount()`).

CAS E/S CONCRETS & EXIGENCES DE TESTS
▸ Étendre `src/__tests__/elementEditorModal.test.ts` & `src/__tests__/appShell.test.ts` :
  • Modale d'édition en `mode: 'create'` avec titre identique à un élément existant ➔ callout `.cami-dedup-precreate-callout` visible mais bouton `[ Enregistrer ]` toujours actif (alerte douce non bloquante).
  • Modale d'édition en `mode: 'edit'` (y compris `readOnly: true`) ➔ bouton `[ Partager ]` présent et fonctionnel ; fermeture modale appelle le `dispose()` d'`interactive-entities` (`0` écouteur résiduel).
  • `mountShell()` + `npm run build` ➔ vérifier que `deduplication` et `interactive-entities` sont des chunks paresseux séparés dans `dist/` (`0` import statique au boot).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 45s npm run test:guard`
3. `timeout -k 3 40s node scripts/runTestsSafe.mjs src/__tests__/elementEditorModal.test.ts src/__tests__/appShell.test.ts`
4. `timeout -k 3 60s npm run build`

CHECKLIST D'ACCEPTATION
- [ ] `deduplication` et `interactive-entities` enregistrées paresseusement (`() => import(...)`) dans `src/appEntry.ts`.
- [ ] Pré-alerte douce doublon, `[ Partager ]` (même `readOnly`) et `interactive-entities` câblés dans la Modale d'édition avec `unmount()` `0 ms`.
- [ ] `npm run lint`, `npm run test:guard`, tests ciblés et `npm run build` 100 % verts.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 12 : Sous-tranche 4.1c.9 — Intégration bout-en-bout `4.1c`, `/ARCHITECTURE_MAP.md` & Recette Navigateur Réel Chromium [Helium]

````
Prompt 12 : Sous-tranche 4.1c.9 — Intégration bout-en-bout `4.1c`, `/ARCHITECTURE_MAP.md` & Recette Navigateur Réel Chromium [Helium]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Helium (Mode Défaut — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/__tests__/ + /ARCHITECTURE_MAP.md (validation bout-en-bout & recette réelle — zéro nouvelle dépendance)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Livrer la suite d'intégration bout-en-bout sans mock de la sous-tranche `4.1c` (`src/__tests__/carnet1DedupEntitiesShareFlow.test.ts`), resynchroniser `/ARCHITECTURE_MAP.md` (`35–180` l. et `<= 16 Ko`), vérifier la suite complète + build `dist/` + `test:guard` sur `dist/`, et exécuter une recette interactive en navigateur réel Chromium Playwright (desktop `1280×800` + mobile `390×844`, `0` erreur console).

LECTURES OBLIGATOIRES PRÉALABLES (PROFIL 1 — CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter `src/__tests__/carnet1CoreFlow.test.ts` (modèle de référence bout-en-bout sans mock).

FICHIERS CIBLÉS (`1` suite d'intégration + `/ARCHITECTURE_MAP.md`)
▸ Créer `src/__tests__/carnet1DedupEntitiesShareFlow.test.ts` (`<= 500` l., sans mock intermédiaire sur `SQLite`/`CommandBus`/`ComputeWorker`/`UniversalRenderer`) :
  • **Parcours 1 (Dédoublonnage bout-en-bout) :** créer un Carnet `#1`, insérer `2` vrais doublons + `2` suspects (dont B avec enfant WBS + lien) + `2` faux doublons valides ➔ ouvrir l'assistant depuis Modale 3 / `Outils` (`import()` paresseux) ➔ vérifier `3` catégories + `0` pré-cochage sur suspects ➔ exécuter *Fusionner* en `1` `Undo` ➔ vérifier transfert WBS + lien ➔ exécuter `Undo` ➔ vérifier rollback complet ➔ exécuter *Tout conserver* ➔ vérifier `dismissedDuplicatePairs` puis *Ré-inclure ignorées*.
  • **Parcours 2 (Charge `3 000` fiches & `vault_scope` Fail-Closed) :** exécuter `ComputeWorkerClient.deduplicateAnalyze` sur `3 000` fiches (`< 500 ms`), vérifier isolement complet `vault_scope` et libération RAM (`idlePolicy: 'immediate'`).
  • **Parcours 3 (`interactive-entities` + Modale 2 + vCard) :** modifier `mapProvider` (`osm ➔ google_maps`) et `interactiveEntitiesHeuristicEnabled` dans Modale 2 ➔ vérifier persistance `local_device_kv` ➔ vérifier détection `6` langues + rejet faux positifs + allowlist URI + vCard `3.0` (`<= 75` o UTF-8) + `unmount()` `0 ms`.
  • **Parcours 4 (`ShareChannelsPanel` bout-en-bout) :** ouvrir `Partager` depuis `FixedContextActionBar` (individuel + lot + `readOnly: true`) et depuis la Modale d'édition ➔ vérifier `Titres + Dates` défaut, `sms:` iOS vs Android/PC, seuil `1 500` car. sans troncature et garde unique `vault_scope`.
  • Nettoyage systématique dans `try ... finally` ; proscrire `assert.*Equal` sur nœuds DOM.
▸ Mettre à jour `/ARCHITECTURE_MAP.md` (`35–180` l., `<= 16 Ko`) :
  • Ajouter les nouveaux modules créés en `4.1c` dans le tableau `§2` (`shareAndEntities.ts`, `deduplicationEngine.ts`, `interactiveEntitiesDetector.ts`, `shareChannels.ts`, `shareChannelsPanel.ts`, `modalDeviceSettings.ts`, `carnetToolsAndShareBridge.ts`, `src/briques/deduplication/*`, `src/briques/interactive-entities/*` et les nouvelles suites `src/__tests__/*`), et actualiser l'en-tête métriques.

RECETTE INTERACTIVE NAVIGATEUR RÉEL CHROMIUM (`playwright-cli`, BORNÉE ANTI-GEL)
▸ Exécuter `timeout -k 2 10s playwright-cli close-all` avant ET après la session.
▸ Sur l'application servie localement (`http://localhost:3000`, jamais de `npm run dev` lancé à la main) :
  • **Desktop `1280×800` :** ouvrir Carnet `#1`, créer `2` éléments proches (vérifier pré-alerte douce), ouvrir `Outils` ➔ `Vérifier les doublons` (vérifier chargement paresseux et panneau `2` colonnes), ouvrir `Partager` depuis la barre d'action fixe (vérifier aperçu `Titres + Dates`), ouvrir Modale 2 (vérifier `Fournisseur carte PC` + `Détection heuristique`), contrôler `0` erreur console.
  • **Mobile `390×844` :** vérifier affichage empilé vertical du panneau `dedup`, panneau `Partager`, et `0` débordement horizontal / `0` erreur console.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `timeout -k 3 45s npm run lint`
2. `timeout -k 3 130s npm test`
3. `timeout -k 3 20s npm run check-version`
4. `timeout -k 3 60s npm run build`
5. `timeout -k 3 45s npm run test:guard` (vérifie aussi `dist/` et `dist/sw.js`)
6. Recette Chromium Playwright desktop + mobile (`playwright-cli close-all` avant/après)

CHECKLIST D'ACCEPTATION
- [ ] `carnet1DedupEntitiesShareFlow.test.ts` vert (sans mock, `3 000` fiches, `Undo`, `vault_scope`, `6` langues, `ShareChannels`).
- [ ] `/ARCHITECTURE_MAP.md` synchronisé (`35–180` l., `<= 16 Ko`).
- [ ] `npm run lint`, `npm test`, `npm run check-version`, `npm run build`, `npm run test:guard` sur `dist/` et recette Chromium desktop/mobile `0` erreur console.
- [ ] `APP_VERSION` inchangée (`v2.0.0.0`), compte-rendu normé `/regles-evolutions/REGLES_PROJET.md §4` + message de commit GitHub.
````

---

## Prompt 13A : Audit lecture seule (Lot 1/3 — Outillage, Contrats & Moteurs Compute) de la Sous-tranche 4.1c [Neon]

````
Prompt 13A : Audit lecture seule (Lot 1/3 — Outillage, Contrats & Moteurs Compute) de la Sous-tranche 4.1c [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit lecture seule borné (100 % clé en main) — Lot 1/3 de la Sous-tranche 4.1c (Outillage mécanique + Prompts 1 à 4 : Contrats `0` o & Moteurs purs `Compute`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Réaliser exclusivement le Lot 1/3 de l'audit en lecture seule de la Sous-tranche 4.1c à partir de la grille de contrôle clé en main ci-dessous, puis créer le rapport temporaire `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md` sans modifier le moindre fichier applicatif.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ — PROMPT CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md` et `/regles-evolutions/MEMO_EXECUTION_COURTE.md`.
▸ Inspecter uniquement les fichiers applicatifs et tests de ce lot : `src/contracts/{shareAndEntities,store,computeWorkers,index}.ts`, `src/compute/{deduplicationEngine,interactiveEntitiesDetector,vcard30Builder,shareChannels,compute.worker,computeWorkerClient}.ts` et les suites `src/__tests__/{contractsZeroRuntime,deduplicationEngine,computeWorker,interactiveEntitiesDetector,shareChannels}.test.ts`.
▸ Zéro relecture d'annexes ou de gros fichiers de règles requise (tous les invariants utiles du Lot 1/3 sont listés ci-dessous).

GRILLE DE CONTRÔLE CLÉ EN MAIN DU LOT 1/3
▸ Commandes mécaniques officielles (dans cet ordre exact, sous disjoncteurs anti-gel, préfixées par `▶ <Lot> — <action> (max <N>s)`) :
  1. `timeout -k 3 45s npm run lint`
  2. `timeout -k 3 130s npm test`
  3. `timeout -k 3 20s npm run check-version`
  4. `timeout -k 3 60s npm run build`
  5. `timeout -k 3 45s npm run test:guard` (vérifie aussi `dist/` et `dist/sw.js`)
▸ Points de contrôle précis du Lot 1/3 :
  • Contrats `0` o & DAG : `src/contracts/shareAndEntities.ts` émet `0` octet runtime (uniquement `export type`/`export interface`, zéro `const`/`function`/`enum`/`class`), `ShareChannelId` exclut tout réseau social public (`facebook`/`twitter`/`x`/`instagram`/`linkedin`/`tiktok`), `src/compute/` ne dépend ni du DOM ni de `ui-kit`/`renderer`/`views`/`briques` ; modules `<= 600` l. / `<= 26 Ko` (seuil préventif `450` l. / `22 Ko`), zéro compaction, zéro `while (true)` (`B1`), `checkAbort(signal)` dans chaque boucle longue (`A2`).
  • Dédoublonnage `O(N)` (`deduplicationEngine.ts` + `ComputeWorker`) : filtrage `deletedAt`/`trashedAtMs`/`supprime`, blocage linéaire `O(N)` plafonné (`MAX_BUCKET_SCAN = 40`, `3 000` fiches `< 500 ms`), `3` catégories (`exact`, `valid_distinct` + `clonedLegacyUid`, `suspect`), mémoire `dismissedPairs`/`includeDismissed`, isolation cryptographique absolue `vault_scope` Fail-Closed (`encryptedPayload !== null` ignoré, zéro appariement inter-Carnet sur `vaultScope`), chargement paresseux `await import()` dans `ComputeWorker` + `idlePolicy: 'immediate'` (`0 Mo` RAM au repos) + `teardownWorker()` sur crash.
  • Entités interactives & vCard `3.0` (`interactiveEntitiesDetector.ts` / `vcard30Builder.ts`) : détection `6` langues (`fr/en/nl/de/es/it`), allowlist URI stricte (`http:`, `https:`, `mailto:`, `tel:`, `sms:`, `geo:` ; rejet `javascript:`/`data:`/`file:`/`vbscript:`/`blob:` et `\r\n\0`), anti-ReDoS (`MAX_SCAN_LENGTH = 20_000`), rejet des faux positifs (montants, pourcentages, dates, `SIRET`/`SIREN`, `IBAN`, `TVA`, code postal isolé), `buildMapUrl` (`osm` par défaut / `google_maps` / `apple_maps`), vCard `3.0` RFC 2426 (`CRLF`, échappements `\ ; , \n`, pliage `<= 75` octets UTF-8 sans couper de caractère multi-octets).
  • Partage multi-canaux (`shareChannels.ts`) : défaut `Titres + Dates` (zéro note privée), exclusion Fail-Closed `isLockedVault`, syntaxe `sms:<tel>&body=` iOS vs `sms:<tel>?body=` Android/PC, seuil strict `1 500` car. URI encodés sans troncature silencieuse (`exceedsUriLimit: true`, `uri: null`, repli copie/feuille native), zéro réseau social public.
  • Qualité tests : coutures réelles sans mock (`ComputeWorker`, `AbortSignal`), `3` catégories de tests négatifs, nettoyage dans `try ... finally`, zéro `assert.*Equal` sur objets circulaires.

TRAVAIL DEMANDÉ (LECTURE SEULE STRICTEMENT)
1. CONTRÔLES MÉCANIQUES GLOBAUX (LOT 1) : exécuter les 5 commandes listées ci-dessus dans l'ordre exact et consigner toutes les métriques obtenues (suites/tests, durée build, poids des chunks `deduplication`/`interactive-entities`, modules proches des plafonds `450` l. / `22 Ko`).
2. INSPECTION DU LOT 1/3 : contrôler sans complaisance tous les fichiers listés contre la grille clé en main ci-dessus (bogues, coutures Contrats ➔ Compute/Worker, cas limites, tests négatifs et conformité aux Prompts 1 à 4).
3. INTERDICTION ABSOLUE : ne modifier aucun fichier applicatif (code source, interface, tests, ressources, configuration).
4. SAUVEGARDE INCRÉMENTALE : créer `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md` avec `## Table des matières` enrichie obligatoire, statut `EN_COURS_AUDIT — Lot 1/3`, métriques mécaniques, bilan des Prompts 1 à 4 et constats numérotés (`P0.x`/`P1.x`/`P2.x`/`D.x`).
5. CLÔTURE DU LOT : afficher une synthèse courte du Lot 1/3 et fournir un message de commit GitHub prêt à copier avant ouverture du chat vierge suivant (`Prompt 13B`).
````

---

## Prompt 13B : Audit lecture seule (Lot 2/3 — UI-Kit, CSS/i18n, Briques & Câblage Renderer) de la Sous-tranche 4.1c [Neon]

````
Prompt 13B : Audit lecture seule (Lot 2/3 — UI-Kit, CSS/i18n, Briques & Câblage Renderer) de la Sous-tranche 4.1c [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit lecture seule borné (100 % clé en main) — Lot 2/3 de la Sous-tranche 4.1c (Prompts 5 à 11 : Socle CSS/i18n, UI-Kit/Modale 2 `AG-02`, 2 Briques `alwaysActive` & Câblage `Renderer`/`appEntry`)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Réaliser exclusivement le Lot 2/3 de l'audit en lecture seule de la Sous-tranche 4.1c à partir de la grille de contrôle clé en main ci-dessous, puis compléter `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md` sans modifier le moindre fichier applicatif.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ — PROMPT CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` et `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md` (constats du Lot 1/3).
▸ Inspecter uniquement les fichiers applicatifs et tests de ce lot : `src/i18n/fr.json`, `src/theme/{base,print}.css`, `src/ui-kit/{shareChannelsPanel,modalsGlobalAndDevice,modalDeviceSettings,elementEditorModal}.ts`, `src/briques/deduplication/*`, `src/briques/interactive-entities/*`, `src/renderer/{carnetToolsAndShareBridge,shellCarnetSettingsMapper,shellModalsBridge,workspaceViewBuilder,rendererShellActions,rendererChromeMount,carnetEditorAndNotice}.ts`, `src/appEntry.ts` et les suites `src/__tests__/{shareChannelsPanelAndModal2,scopeModals,briqueDeduplication,briqueInteractiveEntities,carnetToolsAndShareBridge,elementEditorModal,universalRenderer,appShell}.test.ts`.
▸ Zéro relecture d'annexes ou de gros fichiers de règles requise (tous les invariants utiles du Lot 2/3 sont listés ci-dessous).

GRILLE DE CONTRÔLE CLÉ EN MAIN DU LOT 2/3
▸ Étanchéité DAG & Plafonds (dont solde `AG-02`) :
  • `src/ui-kit/` n'importe jamais `src/compute/`, `src/kernel/`, `src/renderer/` ni `src/briques/` ; `src/briques/deduplication/` et `src/briques/interactive-entities/` n'ont aucun import croisé entre briques ni vers `src/templates/` ; `src/renderer/` n'importe jamais `src/briques/` en direct ; `src/appEntry.ts` enregistre les `2` briques via `() => import(...)` (`0` o au boot).
  • Solde **`AG-02`** : vérifier que `modalsGlobalAndDevice.ts` (`<= 310` l.) et `modalDeviceSettings.ts` (`<= 280` l.) sont largement sous `450` l. / `22 Ko` ; vérifier que `shellModalsBridge.ts` (`<= 23,5 Ko`), `rendererChromeMount.ts` (`<= 450` l.), `elementEditorModal.ts` (`<= 445` l.) et chaque module `4.1c` respectent les plafonds (`<= 600` l. / `<= 26 Ko`) sans compaction.
▸ Socle CSS, `i18n`, Accessibilité & Sécurité UI :
  • `100 %` des textes dans `src/i18n/fr.json` via `t()` (vocabulaire exclusif « élément / sous-élément » / « Carnet », zéro « tâche »), `100 %` design tokens `var(--cami-*)` (zéro couleur en dur, zéro `scale()`, zéro `btn-action*`, zéro `🗑️`), cibles tactiles `>= 44 px`, panneau `dedup` `2` colonnes `>= 768 px` / empilé `< 768 px`, masquage `@media print` dans `print.css`, zéro `innerHTML`, zéro `window.open`/`alert`/`confirm`, liens externes avec `rel="noopener noreferrer"`.
▸ Invariants métier des 2 Briques `alwaysActive`, `ShareChannelsPanel`, Modale 2 & Câblage :
  • `deduplication` (`alwaysActive: true`) : `3` sections, suspects **jamais pré-cochés** (défaut `keep_both`), accordéon `<details>` replié pour les champs identiques, *Fusionner* en **1 seul `CommandBatch` `Undo`** transférant enfants WBS + `links` sans doublon ni auto-lien, `readOnly` retire du DOM tous contrôles d'écriture, `dismissedDuplicatePairs` + *Ré-inclure ignorées*, anti-singleton `Map` par conteneur, pré-alerte douce `.cami-callout-explain` non bloquante, `unmount()` `0 ms`.
  • `interactive-entities` (`alwaysActive: true`) : lecture seule uniquement (zéro altération `<input>`/`<textarea>`), respect `heuristicEnabled` et `mapProvider`, Contact Picker absent ➔ note transparente `.cami-entity-note` (zéro bouton grisé factice), anti-doublon Annuaire via `queryBus` sans import croisé vers `deduplication`, garde unique `vault_scope` + `clearVaultClipboardIfFocused()`, vCard `Blob URL` révoquée au `unmount()` (`A4`), `readOnly` retire `[ Ajouter à l'Annuaire ]`.
  • `ShareChannelsPanel`, Modale 2 & Câblage (`AG-03`) : rollback complet sur Annuler (`A4`), persistance `local_device_kv` (`mapProvider` `'osm'` défaut, `interactiveEntitiesHeuristicEnabled` `true` défaut), `[ Partager ]` actif en individuel, en lot et dans la Modale d'édition même en `readOnly`, menu `Outils` accessible clavier (`role="menu"`, `Échap`, retour focus), `[ Vérifier les doublons ]` de Modale 3 réellement câblé, zéro bouton mort, nettoyage `try ... finally` dans les tests.

TRAVAIL DEMANDÉ (LECTURE SEULE STRICTEMENT)
1. INSPECTION DU LOT 2/3 : contrôler sans complaisance tous les fichiers listés contre la grille clé en main ci-dessus (bogues, coutures multi-modules, conformité aux Prompts 5 à 11 et tests négatifs).
2. INTERDICTION ABSOLUE : ne modifier aucun fichier applicatif (code source, interface, tests, ressources, configuration).
3. SAUVEGARDE INCRÉMENTALE : compléter `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md` (passer le statut à `EN_COURS_AUDIT — Lot 2/3`, ajouter le bilan des Prompts 5 à 11 et poursuivre la numérotation stable des constats `P0.x`/`P1.x`/`P2.x`/`D.x`).
4. CLÔTURE DU LOT : afficher une synthèse courte du Lot 2/3 et fournir un message de commit GitHub prêt à copier avant ouverture du chat vierge suivant (`Prompt 13C`).
````

---

## Prompt 13C : Audit lecture seule (Lot 3/3 — Recette Navigateur, Filet Règles & Propositions) de la Sous-tranche 4.1c [Neon]

````
Prompt 13C : Audit lecture seule (Lot 3/3 — Recette Navigateur, Filet Règles & Propositions) de la Sous-tranche 4.1c [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Clôture d'inspection clé en main de la Sous-tranche 4.1c (Prompt 12, recette Chromium Playwright, filet Tables des matières, synthèse globale & Porte d'arrêt Arbitrage)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Clôturer l'inspection en lecture seule de la Sous-tranche 4.1c (audit de la suite bout-en-bout Prompt 12, recette interactive Chromium desktop/mobile, cohérence documentaire et filet de sécurité par exception), consolider tous les constats des Lots 1 à 3 dans le rapport temporaire, soumettre les options d'arbitrage et STOPPER avant toute écriture de code.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ + FILET TABLES DES MATIÈRES)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` et intégralement `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md` (Lots 1 et 2).
▸ Inspecter `src/__tests__/carnet1DedupEntitiesShareFlow.test.ts` (Prompt 12).
▸ Filet de sécurité anti-dérive (rapide, sans lecture intégrale) : parcourir uniquement les `## Table des matières` de `/regles-evolutions/REGLES_CONCEPTION_DEV.md`, `/regles-evolutions/REGLES_UI_UX.md` et `/regles-evolutions/PLAN_ETAPE_4_DAG_TRANCHES.md`, et n'ouvrir une section ciblée que si un point neuf/modifié après génération concerne la Sous-tranche `4.1c`.

GRILLE DE CONTRÔLE CLÉ EN MAIN DU LOT 3/3
▸ Suite d'intégration sans mock (`carnet1DedupEntitiesShareFlow.test.ts`) : vérifier les `4` parcours réels sans mock (dédoublonnage + fusion `1` `Undo` WBS/`links` + `dismissedDuplicatePairs`, charge `3 000` fiches `< 500 ms` + `vault_scope` Fail-Closed + `idlePolicy: 'immediate'`, `interactive-entities` `6` langues + Modale 2 + vCard `3.0` `<= 75` o UTF-8 + `unmount()`, `ShareChannelsPanel` individuel/lot/`readOnly` + `sms:` iOS/Android + `1 500` car. + garde `vault_scope`) et nettoyage `try ... finally`.
▸ Recette interactive Chromium Playwright bornée (sur `http://localhost:3000`, ne jamais lancer `npm run dev` à la main ; exécuter `timeout -k 2 10s playwright-cli close-all` AVANT et APRÈS ; encadrer chaque commande `playwright-cli` par `timeout -k 3 25s` ; utiliser `snapshot` avant clic) :
  • **Desktop `1280×800` :** ouvrir le Carnet `#1`, créer `2` éléments proches (vérifier pré-alerte douce non bloquante), ouvrir `Outils` ➔ `Vérifier les doublons` (vérifier chargement paresseux et panneau comparatif `2` colonnes), ouvrir `Partager` depuis la barre d'action fixe (aperçu `Titres + Dates`, zéro `window.open`), ouvrir Modale 2 (vérifier `Fournisseur carte PC` + `Détection heuristique`), vérifier **`0` erreur console**.
  • **Mobile `390×844` :** vérifier l'affichage empilé vertical du panneau `dedup`, le panneau `Partager`, **`0` débordement horizontal** et **`0` erreur console**.
▸ Cohérence documentaire à contrôler : `/ARCHITECTURE_MAP.md` (`35–180` l., `<= 16 Ko`, table `§2` + en-tête métriques alignés sur `4.1c`), `/regles-evolutions/ETAT_REPRISE.md` (`< 35` l., `<= 3 Ko`), `/regles-evolutions/PLAN_ETAPE_4_DAG_TRANCHES.md` (`§2.3`) et suivi des dettes `AG-02`/`AG-03` dans `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md`.

DÉROULEMENT (ÉTAPES 1 À 4 — LECTURE SEULE STRICTEMENT)
1. CONTRÔLES FINAUX D'INSPECTION :
   • Auditer `src/__tests__/carnet1DedupEntitiesShareFlow.test.ts` contre les 4 parcours ci-dessus.
   • Exécuter la recette Chromium Playwright desktop (`1280×800`) + mobile (`390×844`) décrite ci-dessus.
   • Contrôle par exception (`Règles & Décisions ➔ Code` via le filet Tables des matières) + cohérence des documents listés : consigner uniquement les écarts constatés ou `✅ 0 écart`.
   • INTERDICTION de modifier tout fichier applicatif durant l'audit.
2. CONSOLIDATION DU RAPPORT & SYNTHÈSE (ÉTAPE 2) :
   • Finaliser `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md` : statut `EN ATTENTE D'ARBITRAGE`, `## Table des matières` enrichie, synthèse complète `Prompts 1..12`, liste unifiée et dédoublonnée des constats (`P0.x`/`P1.x`/`P2.x`/`D.x` avec risque et piste corrective) et proposition de découpage de l'assainissement `Prompt 13D` en micro-passes courtes (`<= 5–6` fichiers par chat vierge `Neon`).
   • Afficher une synthèse claire + un message de commit GitHub prêt à copier pour sécuriser le rapport d'audit.
3. PROPOSITIONS D'ARBITRAGE (ÉTAPE 3) :
   • Regrouper les corrections/améliorations en options claires : Option A (complète), Option B (critique `P0` + tests majeurs), Option C (à la carte par IDs), Option D (report différé). Signaler tout choix technique à arbitrer.
4. PORTE D'ARRÊT OBLIGATOIRE (ÉTAPE 4) :
   • STOPPER ICI : attendre mon accord explicite sur l'option et le découpage retenus. L'implémentation aura lieu uniquement dans le(s) nouveau(x) chat(s) vierge(s) `Neon` du `Prompt 13D`.
````

---

## Prompt 13D : Assainissement validé, Consolidation Historique & Capitalisation de la Sous-tranche 4.1c [Neon]

````
Prompt 13D : Assainissement validé, Consolidation Historique & Capitalisation de la Sous-tranche 4.1c [Neon]

MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire après arbitrage de Prompt 13C)
PÉRIMÈTRE : Implémentation des corrections arbitrées (en micro-passes <= 5–6 fichiers), clôture de la Sous-tranche 4.1c et Étape 6 Capitalisation
VERSIONNAGE : Ne pas incrémenter APP_VERSION sauf demande explicite (conserver v2.0.0.0)

OBJECTIF
Appliquer les corrections validées suite à mon arbitrage sur `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md` (arbitrage retenu : <COLLER_ARBITRAGE_RETENU>), valider l'ensemble sur `dist/`, consolider la clôture dans l'historique puis exécuter l'Étape 6 de capitalisation généraliste.

LECTURES OBLIGATOIRES PRÉALABLES (CONTEXTE ALLÉGÉ — PROMPT CLÉ EN MAIN)
▸ Lire `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/MEMO_EXECUTION_COURTE.md` et `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md`.
▸ Ouvrir uniquement les fichiers applicatifs et tests ciblés par les IDs arbitrés.

COMMANDES & CLÔTURE CLÉ EN MAIN
▸ Commandes de validation finale (dans cet ordre exact, sous disjoncteurs anti-gel, préfixées par `▶ <Lot> — <action> (max <N>s)`) :
  1. `timeout -k 3 45s npm run lint`
  2. `timeout -k 3 130s npm test`
  3. `timeout -k 3 20s npm run check-version`
  4. `timeout -k 3 60s npm run build`
  5. `timeout -k 3 45s npm run test:guard` (vérifie aussi `dist/` et `dist/sw.js`)
  6. Si UI ou câblage modifié : recette Chromium Playwright (`timeout -k 2 10s playwright-cli close-all` avant/après, `1280×800` + `390×844`, `0` erreur console).
▸ Documents de clôture à synchroniser : `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md` (fiche `4.1c` + mise à jour `AG-02` & `AG-03`), `/ARCHITECTURE_MAP.md` (`35–180` l., `<= 16 Ko`), `/regles-evolutions/COCKPIT_PROJET.md` (`§1 < 90` l.), `/regles-evolutions/PLAN_ETAPE_4_DAG_TRANCHES.md` (`§2.3`), `/regles-evolutions/ETAT_REPRISE.md` (`INACTIF`, `< 35` l.) et suppression de `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md`.

DÉROULEMENT (ÉTAPES 5 ET 6 — 100 % NEON)
1. EXÉCUTION EN MICRO-PASSES FREE TIER (ÉTAPE 5) :
   • Si le périmètre arbitré dépasse 5–6 fichiers ou 2 compartiments, le découper explicitement en micro-passes courtes (`13D.1 .. 13D.M`, `<= 5–6` fichiers chacune), consigner l'avancement dans `/regles-evolutions/ETAT_REPRISE.md` (`STATUT: EN_COURS`), livrer un commit intermédiaire et me rendre la main pour lancer la passe suivante dans un nouveau chat vierge `Neon`.
   • Appliquer les correctifs et améliorations validés en respectant strictement le DAG, les plafonds (`<= 600` l. / `<= 26 Ko`) et les invariants du projet, et ajouter les tests `P0`/`P1` correspondants (`try ... finally`, zéro `assert.*Equal` sur nœuds DOM).
2. VALIDATION FINALE & CLÔTURE (SUR LA DERNIÈRE PASSE) :
   • Exécuter les commandes de validation finale listées ci-dessus.
   • Consolider la fiche de clôture de la Sous-tranche 4.1c (périmètre livré, arbitrages, `P0`–`P2` corrigés, mise à jour de `§7` dont `AG-02` & `AG-03`, et métriques finales) dans `/regles-evolutions/HISTORIQUE_ETAPES_AUDITS.md`.
   • Supprimer le fichier temporaire `/regles-evolutions/Audit_Etat_Situation_Sous_Tranche_4_1c.md` (déjà archivé dans GitHub à l'Étape 2).
   • Resynchroniser les documents de clôture listés ci-dessus et `/regles-evolutions/ETAT_REPRISE.md` (`INACTIF`), puis livrer le compte-rendu normé (`/regles-evolutions/REGLES_PROJET.md §4` : `Version : v2.0.0.0 (inchangée)` + rappel GitHub + message de commit prêt à copier).
3. CAPITALISATION GÉNÉRALISTE VERS LES RÈGLES & GARDE-FOUS (ÉTAPE 6 — PORTE D'ARRÊT OBLIGATOIRE) :
   • À partir des causes racines réellement rencontrées (ou proposer un mini-chat vierge `Neon` dédié si cette passe a été très chargée), analyser s'il manque un principe général permettant d'empêcher toute réapparition de la même classe d'erreur sur la suite du projet (jamais un détail ponctuel propre à un seul fichier).
   • Appliquer la hiérarchie anti-gonflement : (1) détecteur mécanique + auto-test dans `src/__tests__/architecture*Guard*.ts` en priorité ; (2) sinon 1 à 3 phrases normatives généralistes ciblant le seul fichier canonique compétent (« Test des 3 OUI », source unique, plafonds documentaires et synchro éventuelle de `/regles-evolutions/MEMO_EXECUTION_COURTE.md`).
   • Soumettre ces propositions motivées à mon arbitrage (ou confirmer `✅ 0 ajustement de règle nécessaire`) et STOPPER sans modifier aucun fichier de règles avant mon accord explicite (`/regles-evolutions/REGLES_PROJET.md §2.0`).
````
