# Planning Free Tier & Suivi d'Exécution — Étape 4 · Sous-Tranche `4.1d`

> **Référence :** [`/regles-evolutions/PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md) · [`/regles-evolutions/PLAN_ETAPE_4_DAG_TRANCHES.md`](./PLAN_ETAPE_4_DAG_TRANCHES.md) (`§2.4`)
> **Volume :** `10` prompts au total (`9` prompts de code/tests courts + `1` seul court `Prompt 10 (N+1)` unique `[Neon]`) — `5×Neon`, `4×Helium`, `1×Hydrogen`.
> **Règles d'exécution :** **`1` prompt = `1` nouveau chat vierge** · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` inchangée** · Push GitHub après chaque prompt validé.

---

## Calendrier Prudent Free Tier (`3` jours · `3–4` prompts/j)

### Jour 1 — Socle `DeltaSync`, Transport Local/SAF (`6` règles) & Validation `Option 1` (`3` prompts : `2×Neon`, `1×Helium`)

- [ ] [Neon] **Prompt 1 (`4.1d.1`)** : Contrats RPC `DeltaSync` (`workers.ts`, `workerQueries.ts`) + Moteur Cœur (`deltaSyncTypes`, `deltaSyncEngine`, `deltaSyncSnapshotHelpers` : `DeltaPack` `.pack`, compression `100 %` binaire, anti-écho `sync_device_id`, `Option B` conflits textes longs, `A2` cursors) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ `lint` + `test:guard` + `test:storage` ➔ Push GitHub*
- [ ] [Neon] **Prompt 2 (`4.1d.2`)** : Transport Local / Android SAF (`safLocalHelpers`, `safLocalTransport` : `6` règles SAF, écriture atomique `.tmp` ➔ rename, réconciliation sans `listFiles()` récursif, relance `requestPermission()`) & Gouverneur Énergie (`powerGovernor` : `Option 10A`, backoff, `navigator.locks`, `AbortController`) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ `lint` + `test:guard` + `test:storage` ➔ Push GitHub*
- [ ] [Helium] **Prompt 3 (`4.1d.3`)** : Doublures hors-ligne `MockSafFs` / `MockSyncTransport` & Suite `deltaSyncAndSaf.test.ts` (**Validation `Option 1` complète** : `2` appareils `node:sqlite`, reprise sans doublon, `6` règles SAF, `Option B`, `PowerAndSyncGovernor`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:storage` ➔ Push GitHub*

### Jour 2 — Google Drive Résilient (`4` mécanismes), RPC `DataWorker`, Profils `Solution 2` & UI (`4` prompts : `2×Neon`, `1×Helium`, `1×Hydrogen`)

- [ ] [Neon] **Prompt 4 (`4.1d.4`)** : Session Google Drive OAuth2 PKCE Résiliente (`googleDriveKeyStore`, `googleDriveAuthSession` : `CryptoKey` non-extractable `IndexedDB` + `AES-GCM-256` dans `local_device_kv`, renouvellement proactif `< 5 min`, réveil `online`/`focus`, `401`/`403` ➔ `Reconnecter Drive`, zéro `localStorage`/`window.open`) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ `lint` + `test:guard` + `test:storage` ➔ Push GitHub*
- [ ] [Neon] **Prompt 5 (`4.1d.5`)** : Transport REST Google Drive (`googleDriveTransport` : `ETag`/`If-Match`, pagination bornée `B1`, backoff `429`/`503`, `401`/`403` doux) & Câblage `6` RPC `DeltaSync` dans `DataWorker` (`deltaSyncRpcHandlers`, `dataWorkerHandlers`, `dataWorkerClient`) — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ `lint` + `test:guard` + `test:storage` ➔ Push GitHub*
- [ ] [Helium] **Prompt 6 (`4.1d.6`)** : Gestionnaire Profils d'Appareil `Solution 2` (`src/kernel/deviceProfileManager.ts`, `src/kernel/ < 15 %` : séparation stricte `sync_device_id` ≠ `device_profile_id`, `shortCode` `4` car. sans `0/O/1/I`, allowlist confort sans secrets, HLC Niveau 2 + tombstone `null`, *Reprendre* vs *Copier*) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:kernel` ➔ Push GitHub*
- [ ] [Hydrogen] **Prompt 7 (`4.1d.7`)** : UI Profils `Solution 2` (`modalDeviceProfilesSection` + `openDeviceProfileRecoveryModal` + `modalDeviceSettings` `A4`), Connexion Synchro Modale 1 (`modalsGlobalAndDevice` : Local/SAF & Drive, masquage `onedrive`/`php_server` Pass-Through), `fr.json` & CSS (`base.css`/`print.css`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `scopeModals` + `i18nAndDictionary` ➔ Push GitHub*

### Jour 3 — Scission & Câblage Complet, E2E + Recette Chromium & Audit `N+1` Clôture `Tranche 4.1` (`3` prompts : `2×Helium`, `1×Neon`)

- [ ] [Helium] **Prompt 8 (`4.1d.8`)** : Scission préventive `shellModalsBridge <= 20 Ko ➔ shellSyncAndProfileBridge <= 20 Ko`, câblage en-tête (`headerOptionM1` inchangé : Auth vs Synchro découplés), First-Run (`[ J'ai déjà mes données ]` ➔ `.zip` ou Synchro + reprise `Solution 2`), `appEntry.ts` (`6` RPC + `dispose()`) & invalidation `Undo` (`4B`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `universalRenderer` + `navigationShell` ➔ Push GitHub*
- [ ] [Helium] **Prompt 9 (`4.1d.9`)** : Suite E2E `googleDriveAndProfiles.test.ts` (chiffrement `AES-GCM`, `401`/`403` doux, OPFS vierge *Reprendre* vs *Copier*, anti-fuite absolue secrets, `Option B`), batterie fin de lot (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`) & **recette Chromium desktop `1280×800` + mobile `390×844`** — *Nouveau chat vierge ➔ Push GitHub*
- [ ] [Neon] **Prompt 10 (`N+1` unique)** : Audit complet en `6` étapes de `4.1d` & Clôture `Tranche 4.1` (`GABARITS_AUDITS.md` §1–§2) : inspection lecture seule + recette Chromium ➔ `/regles-evolutions/Audit_Etat_Situation_4_1d.md` + **Porte d'arrêt Arbitrage (Étape 4)** ➔ après accord : assainissement arbitré *(micro-passes `<= 5–6` fichiers si besoin)*, consolidation `HISTORIQUE_ETAPES_AUDITS.md` + clôture `Tranche 4.1`, suppression rapport temporaire, synchro doc & **Étape 6 Capitalisation** — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*

---

## Rappel de Fin de Sous-Tranche `4.1d` & Clôture `Tranche 4.1`

- **Après clôture du `Prompt 10 (N+1)` :** **`Tranche 4.1` (`4.1a`–`4.1d` — Socle transversal & Carnet 1)** est close ; passer à la `Phase 8` de la tranche suivante **`4.2`** (`PLAN_ETAPE_4_DAG_TRANCHES.md`).
