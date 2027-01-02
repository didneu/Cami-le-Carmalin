# État de reprise — « Cami le Carmalin »

- **STATUT** : `INACTIF`
- **Version courante** : `v2.0.0.0` (inchangée)
- **Dernier chantier clôturé (`02/01/2027`)** : **`Prompt 7`** — Synchro Google Drive, Dossier local / SAF & Profils Appareil (`C5-4`, `C5-5`, `C5-6`, `C5-7`, `C6-3`) :
  - **Pré-scission (`C6-3`)** : extraction de `src/renderer/shellSafReauthHelpers.ts` (`15,4 Ko`) depuis `src/renderer/shellSyncAndProfileBridge.ts` (`19,8 Ko`, tous deux `<= 20 Ko`).
  - **Compaction `sync_journal` RPC (`C5-4`)** : câblage `compactJournal(snapshotHlc)` ➔ `dataPort.compactSyncJournal` (`sync_compact_journal`) dans `rpcStore` de `src/renderer/shellDeltaSyncRunner.ts`.
  - **Résilience Google Drive (`C5-5`)** : réessai silencieux `401` unique (`refreshSilently({ reason: 'on_demand', force: true })`) avant `AUTH_EXPIRED` (`googleDriveTransportHelpers.ts`), envoi de `If-Match` uniquement sur vrai ETag HTTP (rejet `v:`/`md5:`/`m:` dans `googleDriveTransportHelpers.ts` & `googleDriveTransport.ts`), file KV acquittée (`flushPendingWrites()`) dans `createKvBridgedSqlDriver` (`shellSyncTransportsFactory.ts`) attendue par `GoogleDriveAuthSession`.
  - **Reprise & déconnexion SAF (`C5-6`)** : `hydrateRootHandleFromIdb()` + `clearRootHandle()` (purge IDB + `writable_file_v1:*`) + `AUTH_EXPIRED` sur `prompt` sans geste + propagation `fallbackRequired` médias (`safLocalTransport.ts`) ; détection `queryPermission({ mode: 'readwrite' })` à l'hydratation, libellés SAF dédiés (jamais « Google Drive ») en en-tête et Modale 1 (`modalGlobalSyncSection.ts`), ré-autorisation synchrone `G-3` au clic et purge IDB dans `disconnectSync`.
  - **Profils appareil (`C5-7`)** : `applyAndPersistComfortDevicePrefs` (`rendererPreferences.ts`, câblé dans `rendererChromeMount.ts`) persiste tous les champs `ComfortDevicePrefs` dans `local_device_kv.device_settings` et `visualBootCache` avant `onReloadView()`.
  - **Tests dédiés** : `src/__tests__/syncResilienceAndSafReauth.test.ts` (`6/6` tests réels), enregistré dans `package.json` (`test` & `test:ui`).
- **Prochaine étape** : **`Prompt 8`** *(suivant dans `/regles-evolutions/PROMPTS_ACTIFS.md`)*.
- **Vérifications (`Palier 1` + adjacentes)** : `npm run lint` OK · `npm run build` OK · `npm run check-version` OK (`v2.0.0.0`) · `npm run test:guard` OK (`3/3`, `23/23`) · `npm run test:files` (`googleDriveTransport`, `deltaSyncAndSaf`, `multiDeviceAndSafConnections`, `syncResilienceAndSafReauth` : `4/4`, `30/30` ; adjacentes : `3/3`, `26/26`).
