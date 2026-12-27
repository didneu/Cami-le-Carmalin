# Prompts d'Exécution Actifs — Étape 4 · Sous-Tranche `4.1d`

> **Périmètre :** Sous-tranche **`4.1d`** (`PLAN_ETAPE_4_DAG_TRANCHES.md §2.4`) — `DeltaSync` (Dossier local / Android SAF ➔ Google Drive résilient) & Profils d'appareil `Solution 2` : `9` prompts de code/tests courts (`~1,8–2,3 Ko` chacun) + `1` seul court `Prompt 10 (N+1)` unique `[Neon]` (`GABARITS_AUDITS.md`).
> **Discipline :** `1` prompt = `1` nouveau chat vierge · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` (inchangée)** · Push GitHub après chaque prompt.

---

## Prompt 1 : Contrats RPC `DeltaSync` + Moteur Cœur (`deltaSyncTypes`, `deltaSyncEngine`, `.pack`) [Neon]

````
Prompt 1 : Contrats RPC `DeltaSync` + Moteur Cœur (`deltaSyncTypes`, `deltaSyncEngine`, `.pack`) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/contracts/` ➔ `src/data-engine/` (Lot `4.1d.1`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Livrer les contrats RPC `DeltaSync` (`0` o) et le moteur cœur différentiel (`deltaSyncTypes.ts`, `deltaSyncEngine.ts`, `deltaSyncSnapshotHelpers.ts`) gérant `manifest.json`, `.pack` (`DeflateRaw` + `SHA-256`), `deltas/dev_<sync_device_id>.jsonl`, compaction `>= 500` ops / `512 Ko`, fenêtre tombstones `180` j et garde `tombstone_horizon_hlc`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/workerQueries.ts`, `src/contracts/workers.ts` (l. 35–70, 240–390), `src/data-engine/syncJournalWriter.ts`, `src/data-engine/hlcFieldMerger.ts` (l. 1–105, 480–523), `src/data-engine/spacesRepository.ts` (l. 1–60, 330–364).
▸ `[voir ARCHITECTURE_TECHNIQUE.md §12.3]` et `[voir PLAN_ETAPE_4_DAG_TRANCHES.md §2.4]` (`4.1d.1`).

FICHIERS & SPÉCIFICATIONS
▸ `src/contracts/workerQueries.ts` (`0` o) : ajouter les types RPC `DeltaSync` (`sync_pull_pending_ops`, `sync_mark_ops_pushed`, `sync_apply_remote_ops`, `sync_export_pack`, `sync_import_pack`, `sync_get_state`) et `DeltaSyncApplyResult` (`appliedCount`, `longTextConflictRecordIds`, `deferredVaultCount`, `latestHlc`) dans `DataWorkerExtendedRequest` / `DataWorkerExtendedSuccessResponse` (ré-exportés par `workers.ts`).
▸ `src/data-engine/deltaSyncTypes.ts` *(nouveau, `<= 10 Ko`, compatible `tsconfig.worker.json` sans `window`/`document`)* : `SyncTransportAdapter` (arborescence `manifest.json`, `snapshots/base_active.pack`, `deltas/dev_<sync_device_id>.jsonl`, `ETag`/`If-Match`, `AbortSignal`), `DeltaSyncManifest` (`format_version: 2`, `snapshot_hlc`, `tombstone_horizon_hlc`, `active_pack`, `archive_packs`, `last_compacted_at`, `min_compatible_app_version`), constantes (`COMPACTION_MIN_OPS = 500`, `COMPACTION_MIN_BYTES = 512 * 1024`, `TOMBSTONE_RETENTION_DAYS = 180`).
▸ `src/data-engine/deltaSyncSnapshotHelpers.ts` *(nouveau, `<= 16 Ko`)* : `exportDeltaSnapshotPack` & `importDeltaSnapshotPack` (`ZipCodecContract` `DeflateRaw` + empreinte `SHA-256` Web Crypto, conservation tombstones `>= 180` j, réconciliation complète depuis `.pack` si `localLastSyncHlc < manifest.tombstone_horizon_hlc` suivie du rejeu `pushed_mask = 0`, purge index dérivés `FTS5` et ré-indexation).
▸ `src/data-engine/deltaSyncEngine.ts` *(nouveau, `<= 20 Ko`)* :
  • `applyRemoteSyncOps(driver, ops, opts)` : fusion `HLC` N1/N2 via `hlcFieldMerger.ts`, concaténation texte long `Option B` déterministe/idempotente, `purge_brique_facet`, `delete_tombstone`, `skipSyncJournal: true` (zéro boucle d'écho `sync_journal`), report `vault_scope` verrouillé (`deferredVaultCount`).
  • `runDeltaSyncCycle(driver, transport, zipCodec, opts)` : pull distant ➔ contrôle `tombstone_horizon_hlc` ➔ application atomique ➔ push opérations locales non poussées (`pushed_mask = 0`) vers `deltas/dev_<sync_device_id>.jsonl` ➔ marquage `pushed_mask = 1` ➔ compaction `.pack` si seuils atteints ➔ mise à jour curseur `sync_cursors` en `local_device_kv`. Boucles strictement bornées `B1` (`MAX_*`, `checkAbort(signal)`), `onProgress`.

TESTS & CAS E/S
▸ Vérifier la compilation stricte `tsc -p tsconfig.worker.json` et l'absence de runtime dans `src/contracts/`. Tests dédiés complets couverts en `Prompt 3` (+ 1 test fumée `contractsZeroRuntime` & `test:guard`).

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 60s npm run test:domain`

ACCEPTATION
- `DeltaSync` cœur + `.pack` + garde `tombstone_horizon_hlc` + anti-écho compilent sous `tsconfig.worker.json`, chaque module `<= 22 Ko`, zéro `while (true)`.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 2 : Transport Local / Android SAF (`6` règles) & Gouverneur Énergie (`powerGovernor`) [Neon]

````
Prompt 2 : Transport Local / Android SAF (`6` règles) & Gouverneur Énergie (`powerGovernor`) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/data-engine/` (Lot `4.1d.2`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Transplanter chirurgicalement le transport Dossier local / Android SAF conforme aux `6` règles permanentes SAF (`safLocalTransport.ts`) et le gouverneur d'énergie (`powerGovernor.ts`) sans dépendance directe à `window`/`document` pour `tsconfig.worker.json`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/data-engine/deltaSyncTypes.ts`, `[voir REGLES_CONCEPTION_DEV.md §5.1]` (`6` règles SAF intégrales).
▸ Pointeurs `/reference_historique_v1/` (`grep` + fenêtre `150–250` l. uniquement) : `src/storage/connection/idbAndConnectionHelpers.ts`, `src/storage/ioAndSync/localAdapters.ts`, `src/storage/connection/powerGovernor.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/data-engine/safLocalHelpers.ts` *(nouveau, `<= 16 Ko`, compatible `tsconfig.worker.json`)* :
  • Interfaces duck-typées injectables (`SafFileHandleLike`, `SafDirectoryHandleLike`, `SafIdbHandleStore`, `SafHostAdapter` pour `showDirectoryPicker` / `showSaveFilePicker` / geste utilisateur).
  • `readSafCompatibleBytes()` & `readSafCompatibleText()` avec repli `FileReader` pour flux pipe `content://`.
  • `openSafCompatibleWritable()` en `3` tentatives (`{ keepExistingData: false }` ➔ `{ keepExistingData: false, mode: 'siloed' }` ➔ `createWritable()`), détection `isAndroidSafWriteBlockedError()`, capture geste utilisateur `prepareFsaUserGestureIfActive` avant tout `await`.
  • Clés IndexedDB rétrocompatibles `writable_file_v1:<folderKey>:<filename>` (`ensureWritableOverridesLoaded`, `listFsaFileHandlesByPrefix`) + dossier racine par défaut `'Cami-le-Carmalin'` (zéro chemin absolu supposé).
▸ `src/data-engine/safLocalTransport.ts` *(nouveau, `<= 20 Ko`)* :
  • Classe `SafLocalSyncTransport` implémentant `SyncTransportAdapter` sur un `SafDirectoryHandleLike` (racine `'Cami-le-Carmalin'`, `manifest.json`, `snapshots/base_active.pack`, `deltas/dev_<id>.jsonl`, `medias/`).
  • Règle 3 : sur erreur d'écriture SAF (`FLAG_SUPPORTS_WRITE` absent), sauvegarde `.bak`, test `typeof dir.removeEntry === 'function'`, suppression puis recréation ; si `create: true` bloqué ➔ bascule `showSaveFilePicker({ startIn: root })` + persistance `writable_file_v1:*`.
  • Règles 4 & 5 : gestion `medias/` protégée contre `isAndroidSafWriteBlockedError` sans interrompre la synchro ; repli racine `writeBackupZipToVirtualRoot` si `backups/` bloqué en excluant `VALID_BACKUP_FILENAME_REGEX` du scan JSON/Delta.
▸ `src/data-engine/powerGovernor.ts` *(nouveau, `<= 12 Ko`)* :
  • Transplantation `PowerAndSyncGovernor` (`ADAPTIVE_SYNC_BACKOFF_STEPS_MS`, `ADAPTIVE_SYNC_MAX_IDLE_MS = 300_000`, seuil batterie `< 20 %` ➔ multiplicateur `×3`, pause visibilité masquée / hors-ligne, reprise immédiate sur réveil, hôte injectable sans `window`/`document` direct, zéro fuite d'écouteurs `dispose()`).

TESTS & CAS E/S
▸ Vérification compilation Worker + garde-fous ; suite complète des `6` familles SAF et bi-appareils livrée au `Prompt 3` suivant.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard`

ACCEPTATION
- Les `6` règles permanentes SAF (`REGLES_CONCEPTION_DEV.md §5.1`) et `PowerAndSyncGovernor` sont implantés proprement (`<= 20 Ko`/fichier, zéro `localStorage`, zéro `window.open`, `tsconfig.worker.json` vert).
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 3 : Doublures Hors-Ligne `MockSafFs`/`MockSyncTransport` & Suite `deltaSyncAndSaf.test.ts` (Option 1) [Helium]

````
Prompt 3 : Doublures Hors-Ligne `MockSafFs`/`MockSyncTransport` & Suite `deltaSyncAndSaf.test.ts` (Option 1) [Helium]

MODÈLE IA : Helium (Mode Défaut — Nouveau chat vierge)
COMPARTIMENT : `src/__tests__/` (Lot `4.1d.3` — Validation Option 1 `100 %` hors-ligne avant Google Drive)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Construire les doublures déterministes hors-ligne (`mockSafFs.ts`, `mockSyncTransport.ts`) et prouver de bout en bout sur `node:sqlite` réel la conformité des `6` familles SAF, la synchronisation `DeltaSync` bi-appareils, la compaction `.pack`, la garde `> 180` j et les conflits `Option B`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/data-engine/deltaSyncTypes.ts`, `src/data-engine/deltaSyncEngine.ts`, `src/data-engine/deltaSyncSnapshotHelpers.ts`, `src/data-engine/safLocalTransport.ts`, `src/data-engine/powerGovernor.ts`, `src/__tests__/helpers/nodeSqliteTestDriver.ts`, `package.json`.
▸ `[voir REGLES_CONCEPTION_DEV.md §5.1 & §6]` (règles anti-gel harnais + `6` familles SAF).

FICHIERS & SPÉCIFICATIONS
▸ `src/__tests__/helpers/mockSafFs.ts` *(nouveau, `<= 16 Ko`, conforme anti-gel `inspect.custom`)* : système de fichiers virtuel SAF injectable simulant : lecture normale & flux pipe `FileReader` (`content://`), `createWritable` modes `1/2/3`, blocage `FLAG_SUPPORTS_WRITE` (`isAndroidSafWriteBlockedError`), blocage `create: true` + `showSaveFilePicker`, sous-dossier `backups/` ou `medias/` bloqué, et store mémoire `writable_file_v1:*`.
▸ `src/__tests__/helpers/mockSyncTransport.ts` *(nouveau, `<= 12 Ko`)* : implémentation déterministe de `SyncTransportAdapter` avec simulation `ETag`/`If-Match`, erreurs `409`/`412`, coupures réseau, latence contrôlée et vérification `AbortSignal`.
▸ `src/__tests__/deltaSyncAndSaf.test.ts` *(nouveau, `< 1 500` l., `try ... finally`)* + inscription dans `package.json` (`test` et `test:storage`) :
  • Couture réelle `2` bases SQLite (`Appareil A` & `Appareil B` sur `node:sqlite` + `nativeZipCodec`) reliées par `SafLocalSyncTransport(mockSafFs)` : création/édition/suppression/purge brique propagées sans duplication ni boucle d'écho `sync_journal`.
  • `6` familles SAF vérifiées une par une (`content://` `FileReader`, `writable_file_v1:*`, `.bak` + `removeEntry` + `showSaveFilePicker`, repli `medias/` bloqué, repli racine `backup_*.zip` exclu du scan Delta, capture geste utilisateur).
  • Compaction `.pack` dès `>= 500` ops ou `>= 512 Ko` + reconnexion d'un appareil `> 180` j (`localLastSyncHlc < tombstone_horizon_hlc` ➔ réconciliation `.pack` sans ressusciter l'élément purgé + rejeu local `pushed_mask = 0`).
  • Conflit texte long concurrent `Option B` déterministe et idempotent + report `vault_scope` verrouillé + tests négatifs (`ETag` `412`, `AbortSignal`, `PowerAndSyncGovernor` batterie `< 20 %` & veille).

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 90s npm run test:storage`

ACCEPTATION
- Option 1 validée `100 %` hors-ligne : `6` familles SAF + synchro bi-appareils + `.pack` + `> 180` j + `Option B` + négatifs passent sans mock de SQLite.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 4 : Session Google Drive OAuth2 PKCE Résiliente (`4` mécanismes & `AES-GCM-256`) [Neon]

````
Prompt 4 : Session Google Drive OAuth2 PKCE Résiliente (`4` mécanismes & `AES-GCM-256`) [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/data-engine/` (Lot `4.1d.4`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Transplanter l'authentification OAuth2 PKCE Google Drive sans secret client avec ses `4` mécanismes de robustesse (`CryptoKey` `AES-GCM-256` non-extractable en `IndexedDB`, renouvellement silencieux `~50ᵉ min`, contrôle au réveil, interception douce `401`/`403` + `Reconnecter Drive`).

LECTURES PRÉALABLES
▸ Profil 1 + `src/data-engine/spacesRepository.ts` (`getDeviceKv`/`setDeviceKv`/`deleteDeviceKv`), `src/contracts/workers.ts` (`DeltaSyncStatus`).
▸ `[voir ARCHITECTURE_TECHNIQUE.md §12.3]` (`4` mécanismes Google Drive) et pointeurs `/reference_historique_v1/` (`grep` + fenêtre `150–250` l.) : `src/storage/connection/googleDriveAccountSession.ts` & `googleWorkspaceAuth.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/data-engine/googleDriveKeyStore.ts` *(nouveau, `<= 12 Ko`, compatible `tsconfig.worker.json`, zéro `localStorage`, zéro `window.open`)* :
  • Gestion de la `CryptoKey` locale `AES-GCM-256` générée avec `extractable: false` et stockée dans `IndexedDB` (`store` dédié, injectable pour tests Node sans navigateur).
  • `encryptGdriveSessionPayload` / `decryptGdriveSessionPayload` (IV aléatoire `96` bits unique par écriture, format versionné `v2` stocké sous la clé `gdrive_session_enc` dans `local_device_kv`, jamais exporté dans `spaces` ni `.zip`).
▸ `src/data-engine/googleDriveAuthSession.ts` *(nouveau, `<= 20 Ko`, compatible `tsconfig.worker.json`, zéro `localStorage`, zéro `window.open`)* :
  • PKCE `S256` (`createOAuthPkcePair`, `buildGoogleDriveAuthUrl`, `consumeOAuthCallback` via `OAuthHostAdapter` injectable — navigation/redirect ou GIS token client sans jamais appeler `window.open(`).
  • Mécanisme 1 : persistance chiffrée `gdrive_session_enc` dans `local_device_kv` (zéro secret/clé en dur, zéro `localStorage`).
  • Mécanisme 2 : renouvellement silencieux proactif avant expiration (`~50ᵉ min` ou `< 5 min` restantes) via timer borné nettoyé au `dispose()`, avec anti-réentrance `inFlight` (`B1`).
  • Mécanisme 3 : `handleWakeUpCheck()` déclenché sur `visibilitychange`/`focus`/`online` (via hôte injectable) vérifiant la validité et rafraîchissant silencieusement.
  • Mécanisme 4 : `notifyHttpAuthFailure(401 | 403)` basculant doucement en état `'auth_expired'` (`needsReconnectDrive: true`) sans perte locale + `signOutAndRevokeBestEffort()`.

TESTS & CAS E/S
▸ `src/__tests__/googleDriveAuthSession.test.ts` *(nouveau)* + `package.json` (`test`, `test:storage`) : cycle chiffrement/déchiffrement `CryptoKey` non-extractable (`exportKey` échoue), zéro écriture `localStorage`, renouvellement proactif `< 5 min`, réveil `online`/`focus`, `401`/`403` ➔ `needsReconnectDrive: true`, corruption `gdrive_session_enc` gérée proprement, `dispose()` propre.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 90s npm run test:storage`

ACCEPTATION
- `4` mécanismes Google Drive prouvés par tests ; zéro `localStorage`, zéro `window.open(`, `CryptoKey` non-extractable vérifiée ; `<= 20 Ko`/module.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 5 : Transport REST Google Drive (`googleDriveTransport`) & Câblage RPC `DataWorker` [Neon]

````
Prompt 5 : Transport REST Google Drive (`googleDriveTransport`) & Câblage RPC `DataWorker` [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/data-engine/` (Lot `4.1d.5`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Livrer l'adaptateur REST Google Drive (`googleDriveTransport.ts`) conforme à `SyncTransportAdapter` et exposer les commandes RPC `DeltaSync` dans `DataWorker` (`deltaSyncRpcHandlers.ts`, `dataWorkerHandlers.ts`, `dataWorkerClient.ts`).

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/workerQueries.ts`, `src/data-engine/deltaSyncTypes.ts`, `src/data-engine/deltaSyncEngine.ts`, `src/data-engine/googleDriveAuthSession.ts`, `src/data-engine/dataWorkerHandlers.ts` (l. 270–436), `src/data-engine/dataWorkerClient.ts` (l. 390–460).
▸ Pointeur `/reference_historique_v1/` (`grep` + fenêtre `150–250` l.) : `src/storage/ioAndSync/cloudRestAdapter.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/data-engine/googleDriveTransport.ts` *(nouveau, `<= 20 Ko`, compatible `tsconfig.worker.json`)* :
  • Implémente `SyncTransportAdapter` sur Google Drive REST v3 via `fetch` injectable + `GoogleDriveAuthSession` (en-tête `Authorization: Bearer`).
  • Résolution/création paresseuse du dossier racine (`rootFolderName` défaut `'Cami-le-Carmalin'`) et sous-dossiers `snapshots/`, `deltas/`, `medias/`.
  • Support `ETag`/`If-Match` (conflit `412` remonté proprement), pagination `nextPageToken` bornée `B1` (`visitedTokens` + `MAX_PAGES`), retry backoff borné `B1` sur `429`/`503` respectant `Retry-After` et `AbortSignal`.
  • Interception `401`/`403` ➔ `authSession.notifyHttpAuthFailure(status)` + erreur typée `'AUTH_EXPIRED'` sans jamais altérer la base locale.
▸ `src/data-engine/deltaSyncRpcHandlers.ts` *(nouveau, `<= 14 Ko`)* : implémente les `6` handlers RPC `DeltaSync` (`sync_pull_pending_ops`, `sync_mark_ops_pushed`, `sync_apply_remote_ops`, `sync_export_pack`, `sync_import_pack`, `sync_get_state`) en invalidant `state.cachedDeviceId`/`state.hlcClock` après import `.pack` (`A2`).
▸ `src/data-engine/dataWorkerHandlers.ts` *(garder `<= 22 Ko`)* : déléguer les `6` nouveaux `case` à `deltaSyncRpcHandlers.ts`.
▸ `src/data-engine/dataWorkerClient.ts` *(garder `<= 22 Ko`)* : ajouter les méthodes typées correspondantes (`pullPendingSyncOps`, `markSyncOpsPushed`, `applyRemoteSyncOps`, `exportDeltaPack`, `importDeltaPack`, `getSyncState`).

TESTS & CAS E/S
▸ `src/__tests__/googleDriveTransport.test.ts` *(nouveau)* + couture réelle dans `src/__tests__/dataWorkerRpc.test.ts` + `package.json` (`test`, `test:storage`) : pagination multi-pages + anti-cycle `nextPageToken`, backoff `429`, conflit `412`, `401`/`403` ➔ `auth_expired`, `AbortSignal`, et aller-retour RPC `DataWorker` réel (`sync_pull_pending_ops` ➔ `sync_apply_remote_ops` ➔ `sync_export_pack`/`sync_import_pack`).

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 90s npm run test:storage`

ACCEPTATION
- `GoogleDriveSyncTransport` + `6` RPC `DataWorker` testés en couture réelle ; tous les modules `data-engine` `<= 22 Ko` et `tsconfig.worker.json` vert.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 6 : Gestionnaire Profils d'Appareil `Solution 2` (`deviceProfileManager`) [Helium]

````
Prompt 6 : Gestionnaire Profils d'Appareil `Solution 2` (`deviceProfileManager`) [Helium]

MODÈLE IA : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/kernel/` (Lot `4.1d.6`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Implémenter le gestionnaire de profils d'appareil `Solution 2` (`src/kernel/deviceProfileManager.ts`) dans le noyau (`src/kernel/ < 15 %`), en séparant strictement `sync_device_id` (technique, jamais restauré) de `device_profile_id` (confort, synchronisable via HLC Niveau 2).

LECTURES PRÉALABLES
▸ Profil 1 + `src/contracts/store.ts` (`DeviceProfileEntry`, `DeviceProfileMap`), `src/data-engine/hlcFieldMerger.ts` (`device_profiles`), `src/data-engine/spacesRepository.ts` (tombstone `null` Niveau 2), `src/kernel/commandBus.ts`, `src/kernel/queryBus.ts`.
▸ `/regles-evolutions/PLAN_ETAPE_4_DAG_TRANCHES.md` (`§2.4` — `Solution 2`).

FICHIERS & SPÉCIFICATIONS
▸ `src/kernel/deviceProfileManager.ts` *(nouveau, `<= 14 Ko`, zéro import `renderer`/`views`/`briques`/`templates`)* :
  • Séparation absolue : `sync_device_id` (`local_device_kv.device_id`, `UUIDv7` toujours généré neuf sur OPFS vierge, jamais copié ni synchronisé) ≠ `device_profile_id` (`UUIDv7` + `shortCode` `4` car. tiré dans l'alphabet non ambigu `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` excluant `0/O/1/I` + `deviceName` éditable).
  • Liste blanche stricte de préférences de confort : `density`, `zoomPrefs`, `buttonLabelMode`, `showUnsecuredBadge`, `calendarMonthPrefs`, `mapProvider`, `interactiveEntitiesHeuristicEnabled`. Filtrage négatif garanti : interdit explicitement `deviceId`, `sync_device_id`, `activeUserId`, jetons OAuth, `gdrive_session_enc`, clés API, `sync_cursors`, `devMode`, `devTierSim`, `sensorConsents`, permissions OS.
  • Stockage synchronisable dans `app_global_preferences.payload.device_profiles[deviceProfileId]` via `CommandBus`/`QueryBus` (fusion HLC Niveau 2) + suppression d'un profil obsolète par tombstone `null` Niveau 2.
  • Actions : `ensureActiveDeviceProfile()`, `saveActiveProfilePrefs(prefs)`, `renameActiveDeviceProfile(name)`, `listRemoteDeviceProfiles()`, `detectAvailableProfilesForRecovery()` (OPFS vierge après 1re synchro), `resumeDeviceProfile(profileId)` (*Reprendre ce profil* : adopte `deviceProfileId` + confort en gardant `sync_device_id` neuf), `copyDeviceProfileForNewDevice(sourceProfileId, newName?)` (*Copier ces réglages* : crée nouveau `deviceProfileId` + nouveau `shortCode` en gardant `sync_device_id` neuf), `deleteDeviceProfile(profileId)`.

TESTS & CAS E/S
▸ `src/__tests__/deviceProfileManager.test.ts` *(nouveau)* + `package.json` (`test`, `test:kernel`) : unicité `shortCode` sans `0/O/1/I`, allowlist anti-fuite de secrets/jetons/`sync_device_id`, reprise vs copie prouvant que `sync_device_id` reste distinct, suppression par tombstone `null` Niveau 2, détection OPFS vierge.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 60s npm run test:kernel`

ACCEPTATION
- `DeviceProfileManager` livré (`<= 14 Ko`), ratio `src/kernel/ < 15 %` vérifié par `test:guard`, zéro fuite de secret ou `sync_device_id`.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 7 : UI Profils `Solution 2` (Modale 2), Connexion Synchro (Modale 1), `i18n` & CSS [Hydrogen]

````
Prompt 7 : UI Profils `Solution 2` (Modale 2), Connexion Synchro (Modale 1), `i18n` & CSS [Hydrogen]

MODÈLE IA : Hydrogen (Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/ui-kit/`, `src/i18n/`, `src/theme/` (Lot `4.1d.7`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Construire les composants UI de gestion des profils d'appareil `Solution 2` (section Modale 2 + modale de reprise OPFS vierge), enrichir Modale 1 pour la connexion Local/SAF et Google Drive (`REGLES_UI_UX.md §1.3`), et ajouter les clés `i18n` et styles CSS.

LECTURES PRÉALABLES
▸ Profil 1 + `src/ui-kit/modalDeviceSettings.ts`, `src/ui-kit/modalsGlobalAndDevice.ts`, `src/ui-kit/confirmDialog.ts`, `src/i18n/fr.json`, `src/theme/base.css`, `src/theme/print.css`.
▸ `/regles-evolutions/REGLES_UI_UX.md` (`§1.3`, `§2`, `§5`, `§6`).

FICHIERS & SPÉCIFICATIONS
▸ `src/ui-kit/modalDeviceProfilesSection.ts` *(nouveau, `<= 14 Ko`, zéro import `data-engine`/`kernel`/`compute`)* :
  • Section intégrable dans Modale 2 : profil actif (`deviceName` éditable + badge `shortCode` `4` car.), liste des autres profils disponibles avec boutons `[ Reprendre ]`, `[ Copier pour cet appareil ]`, `[ Supprimer ]` (obligatoirement via `openConfirmDialog` `REGLES_UI_UX.md §2`).
  • Modale `openDeviceProfileRecoveryModal(...)` (`1` clic après 1re synchro sur OPFS vierge) : présente les profils trouvés (*Reprendre ce profil* vs *Copier ces réglages pour ce nouvel appareil* vs *Partir d'un profil neuf*) avec focus trap et `Escape`.
▸ `src/ui-kit/modalDeviceSettings.ts` *(garder `<= 20 Ko`)* : monter `modalDeviceProfilesSection` dans Modale 2 en préservant l'annulation transactionnelle `A4` (`Annuler` ne persiste ni renommage ni changement local non validé).
▸ `src/ui-kit/modalsGlobalAndDevice.ts` *(garder `<= 21 Ko`)* :
  • Masquer les transports non implémentés (`onedrive`, `php_server`) conformément à `REGLES_UI_UX.md §1.3` (en conservant un champ déjà enregistré en Pass-Through sans écrasement silencieux).
  • Afficher distinctement l'état Authentification vs Synchronisation, avec actions explicites : `[ Choisir dossier local / SAF ]`, `[ Connecter Google Drive ]`, `[ Reconnecter Drive ]` (si `needsReconnectDrive`), `[ Synchroniser maintenant ]`, `[ Déconnecter ]`.
▸ `src/i18n/fr.json` : clés `sync.*`, `profileDevice.*`, `modal1.sync_*`, `modal2.profile_*` (français naturel, zéro jargon interne).
▸ `src/theme/base.css` & `src/theme/print.css` : classes `.cami-sync-*` et `.cami-device-profile-*` (contrastes `>= 4,5:1`, cibles `>= 44×44 px` mobile, masquage impression).

TESTS & CAS E/S
▸ Enrichir `src/__tests__/scopeModals.test.ts` : annulation `A4` Modale 2, `3` catégories négatives (liste vide, nom vide/trop long, `needsReconnectDrive` actif), `ConfirmDialog` obligatoire avant suppression profil, `unmount()` sans fuite DOM/listeners, masquage `onedrive`/`php_server` sans perte Pass-Through.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 60s node scripts/runTestsSafe.mjs src/__tests__/scopeModals.test.ts src/__tests__/i18nAndDictionary.test.ts`

ACCEPTATION
- Modale 1, Modale 2 (`Solution 2`) et `openDeviceProfileRecoveryModal` propres (`<= 21 Ko`/fichier), `0` fuite DAG `ui-kit`, `i18n` & `print.css` conformes.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 8 : Scission `shellModalsBridge ➔ shellSyncAndProfileBridge`, En-Tête, First-Run & `appEntry.ts` [Helium]

````
Prompt 8 : Scission `shellModalsBridge ➔ shellSyncAndProfileBridge`, En-Tête, First-Run & `appEntry.ts` [Helium]

MODÈLE IA : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/renderer/` & `src/appEntry.ts` (Lot `4.1d.8`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Scinder préventivement `src/renderer/shellModalsBridge.ts` (`> 22 Ko`) vers `src/renderer/shellSyncAndProfileBridge.ts` et raccorder de bout en bout `DeltaSync` (Local/SAF & Google Drive), `PowerAndSyncGovernor`, `DeviceProfileManager`, l'en-tête (`headerOptionM1`), l'écran First-Run et `appEntry.ts`.

LECTURES PRÉALABLES
▸ Profil 1 + `src/renderer/shellModalsBridge.ts`, `src/renderer/rendererChromeMount.ts`, `src/renderer/rendererWorkspaceCycle.ts`, `src/renderer/universalRenderer.ts`, `src/appEntry.ts`, `src/ui-kit/headerOptionM1.ts` (props existantes — ne pas alourdir), `src/ui-kit/firstRunScreen.ts`.

FICHIERS & SPÉCIFICATIONS
▸ `src/renderer/shellSyncAndProfileBridge.ts` *(nouveau, `<= 20 Ko`)* :
  • Orchestre `SafLocalSyncTransport`, `GoogleDriveAuthSession`, `GoogleDriveSyncTransport`, `PowerAndSyncGovernor` et `DeviceProfileManager` face aux `6` RPC `DataWorker`.
  • Pilote `ProgressBus` (opérations synchro manuelles/initiales) et `NotificationStack` : toast succès/erreur douce, avis de conflit texte long `Option B` avec bouton `[ Ouvrir l'élément ]`, et invalidation de la pile `Undo` après application distante (`4B`).
  • Maintient l'état découplé `{ authState, needsReconnectDrive, syncState, syncTransport }` transmis à `headerOptionM1` (sans modifier `headerOptionM1.ts` qui expose déjà `#btn-header-auth`, `needsReconnectDrive` et `#header-sync-badge`).
▸ `src/renderer/shellModalsBridge.ts` *(ramener `<= 20 Ko`)* : déléguer la partie synchro & profils `Solution 2` à `shellSyncAndProfileBridge.ts`.
▸ `src/renderer/rendererChromeMount.ts` *(garder `<= 21 Ko`)* : brancher `onAuthClick`, `onReconnectDrive`, `onSyncBadgeClick` (découplés : Auth vs Synchro) et les callbacks Modale 1 / Modale 2.
▸ `src/renderer/rendererWorkspaceCycle.ts` & `src/renderer/universalRenderer.ts` *(garder `<= 21 Ko` chacun)* :
  • First-Run `[ J'ai déjà mes données (Restaurer / Synchroniser) ]` (`onRestoreOrSync`) propose le choix clair entre **Restaurer une archive `.zip`** et **Connecter une synchronisation (`Dossier local / SAF` ou `Google Drive`)**.
  • Après 1re synchro réussie sur OPFS vierge, ouvrir `openDeviceProfileRecoveryModal` si des profils `Solution 2` distants existent.
▸ `src/appEntry.ts` *(garder `<= 21 Ko`)* : exposer les `6` méthodes RPC `DeltaSync` sur `rendererDataPort` et `createNodeFallbackWorkerPort()`, et gérer `dispose()` complet du pont synchro.

TESTS & CAS E/S
▸ Enrichir `src/__tests__/universalRenderer.test.ts` & `src/__tests__/navigationShell.test.ts` : câblage découplé Auth vs Synchro, choix First-Run (`.zip` vs Synchro), invalidation `Undo` (`4B`) post-synchro distante, `dispose()` propre.

VÉRIFICATIONS
▸ `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 40s npm run test:guard` ➔ `timeout -k 3 90s node scripts/runTestsSafe.mjs src/__tests__/universalRenderer.test.ts src/__tests__/navigationShell.test.ts`

ACCEPTATION
- `shellModalsBridge.ts <= 20 Ko`, `shellSyncAndProfileBridge.ts <= 20 Ko`, zéro ajout dans `headerOptionM1.ts`, câblage First-Run + en-tête + `appEntry.ts` complet et testé.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 9 : Tests E2E `googleDriveAndProfiles.test.ts`, Batterie Fin de Lot & Recette Chromium [Helium]

````
Prompt 9 : Tests E2E `googleDriveAndProfiles.test.ts`, Batterie Fin de Lot & Recette Chromium [Helium]

MODÈLE IA : Helium (Nouveau chat vierge obligatoire)
COMPARTIMENT : `src/__tests__/` & Recette Navigateur Réel (Lot `4.1d.9`)
VERSION : v2.0.0.0 (inchangée)

OBJECTIF
Valider la couture complète de `4.1d` (Google Drive résilient, `DeltaSync`, Profils `Solution 2`, anti-fuite de secrets) via `src/__tests__/googleDriveAndProfiles.test.ts`, exécuter la batterie mécanique de fin de lot et mener la recette navigateur réel Chromium desktop + mobile.

LECTURES PRÉALABLES
▸ Profil 1 + `src/renderer/shellSyncAndProfileBridge.ts`, `src/data-engine/googleDriveAuthSession.ts`, `src/data-engine/googleDriveTransport.ts`, `src/kernel/deviceProfileManager.ts`, `src/__tests__/deltaSyncAndSaf.test.ts`, `package.json`.

FICHIERS & SPÉCIFICATIONS
▸ `src/__tests__/googleDriveAndProfiles.test.ts` *(nouveau)* + `package.json` (`test`, `test:ui`) :
  • Couture réelle (`node:sqlite` + `DataWorker` RPC + `GoogleDriveAuthSession` `AES-GCM` `IndexedDB` + `GoogleDriveSyncTransport` HTTP mocké + `DeviceProfileManager` + `UniversalRenderer`) :
    1. Chiffrement/déchiffrement session `gdrive_session_enc` avec `CryptoKey` non-extractable et zéro `localStorage`.
    2. Dégradation douce sur `401`/`403` : bascule locale sans perte, affichage `Reconnecter Drive`, reprise propre après reconnexion.
    3. Scénario OPFS vierge ➔ 1re synchro ➔ `openDeviceProfileRecoveryModal` : *Reprendre* vs *Copier* en prouvant que `sync_device_id` reste neuf et distinct sur les deux appareils.
    4. Anti-fuite absolue : aucun jeton OAuth ni `gdrive_session_enc` ni `sync_device_id` dans `spaces.payload`, export `.zip`, ou rapport de diagnostic.
    5. Notification de conflit texte long `Option B` (`[ Ouvrir l'élément ]`) + invalidation `Undo` (`4B`).

VÉRIFICATIONS & RECETTE CHROMIUM OBLIGATOIRE
▸ Batterie fin de lot (commandes bornées) :
  `timeout -k 3 45s npm run lint` ➔ `timeout -k 3 180s npm test` ➔ `timeout -k 3 20s npm run check-version` ➔ `timeout -k 3 60s npm run build` ➔ `timeout -k 3 40s npm run test:guard`
▸ Recette navigateur réel Chromium (`playwright-cli close-all` avant et après, `dist/` ou serveur local `127.0.0.1` fermé proprement, `0` erreur console) :
  • Desktop `1280×800` + Mobile `390×844` : écran First-Run (`[ J'ai déjà mes données ]` ➔ choix `.zip` / Synchro), Modale 1 Synchro (Local/SAF & Google Drive, `onedrive`/`php_server` masqués), Modale 2 Profil `Solution 2` (nom éditable + badge `shortCode` `4` car.), en-tête badges Auth & Synchro découplés.

ACCEPTATION
- Batterie complète verte (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`) et recette Chromium desktop + mobile **`0` erreur console**.
- `/ARCHITECTURE_MAP.md` & `/regles-evolutions/ETAT_REPRISE.md` synchronisés.
````

---

## Prompt 10 : Audit complet & Assainissement de `4.1d` + Clôture `Tranche 4.1` [Neon]

````
Prompt 10 : Audit complet & Assainissement de `4.1d` + Clôture `Tranche 4.1` [Neon]

MODÈLE IA : Neon (Mode Max — Nouveau chat vierge obligatoire)
PÉRIMÈTRE : Audit complet en 6 étapes de `4.1d` (Prompts 1 à 9) et clôture de `Tranche 4.1` — protocole `/regles-evolutions/GABARITS_AUDITS.md` (§1 & §2)
VERSION : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Auditer en lecture seule `4.1d` (Prompts 1 à 9), consigner les constats dans `/regles-evolutions/Audit_Etat_Situation_4_1d.md`, soumettre les options d'arbitrage et STOPPER avant tout assainissement (Étapes 1–4), puis appliquer le périmètre arbitré, consolider la clôture de `4.1d` et de `Tranche 4.1` dans `HISTORIQUE_ETAPES_AUDITS.md` et capitaliser (Étapes 5–6).

LECTURES & CIBLES
▸ Profil 2 ciblé : `/regles-evolutions/REGLES_PROJET.md`, `/regles-evolutions/ETAT_REPRISE.md`, `/ARCHITECTURE_MAP.md`, `/regles-evolutions/METHODOLOGIE_EVOLUTION.md`, `/regles-evolutions/GABARITS_AUDITS.md` (§1–§2) et les seuls fichiers créés/modifiés en `4.1d` : `src/contracts/{workers,workerQueries}.ts`, `src/data-engine/{deltaSync*,safLocal*,powerGovernor,googleDrive*,dataWorkerHandlers,dataWorkerClient}.ts`, `src/kernel/deviceProfileManager.ts`, `src/ui-kit/{modalDeviceProfilesSection,modalDeviceSettings,modalsGlobalAndDevice}.ts`, `src/renderer/{shellSyncAndProfileBridge,shellModalsBridge,rendererChromeMount,rendererWorkspaceCycle,universalRenderer}.ts`, `src/appEntry.ts`, `src/i18n/fr.json`, `src/theme/{base,print}.css`, tests `4.1d`.
▸ Points de vigilance spécifiques de `4.1d` : (1) `6` règles SAF & validation `Option 1` sans dépendance cloud, (2) `4` mécanismes Google Drive (`CryptoKey` non-extractable, zéro `localStorage`/`window.open`, dégradation douce `401`/`403`), (3) séparation stricte `sync_device_id` ≠ `device_profile_id` + liste blanche `Solution 2` sans fuite dans `spaces`/`.zip`/diagnostic, (4) scission `shellModalsBridge <= 20 Ko`, plafonds `<= 22 Ko` et `src/kernel/ < 15 %`, (5) cohérence finale `Tranche 4.1` (`4.1a`–`4.1d`) et prêt pour `4.2`.

DÉROULEMENT (6 ÉTAPES — `/regles-evolutions/GABARITS_AUDITS.md §1`)
1. Batterie mécanique bornée (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`) + inspection lecture seule des fichiers ciblés + recette navigateur réel Chromium (`1280×800` + `390×844`, `playwright-cli close-all` avant/après, `0` erreur console) + contrôle par exception `Règles ➔ Code`.
2. Sauvegarder `/regles-evolutions/Audit_Etat_Situation_4_1d.md` (`EN ATTENTE D'ARBITRAGE`), afficher synthèse + options A/B/C/D + message de commit, et STOPPER à l'Étape 4.
3. Après accord explicite : exécuter Étapes 5–6 (micro-passes `<= 5–6` fichiers si nécessaire, consolidation `HISTORIQUE_ETAPES_AUDITS.md` + clôture `Tranche 4.1`, suppression rapport temporaire, synchro doc, puis Porte d'arrêt Étape 6 Capitalisation).
````
