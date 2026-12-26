# Planning Free Tier & Suivi d'Exécution — Étape 4 · Sous-Tranche `4.1c`

> **Référence :** [`/regles-evolutions/PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md) · [`/regles-evolutions/PLAN_ETAPE_4_DAG_TRANCHES.md`](./PLAN_ETAPE_4_DAG_TRANCHES.md) (`§2.3`)
> **Volume :** `9` prompts au total (`8` prompts de code courts + `1` seul court `Prompt 9 (N+1)` unique `[Neon]`) — `2×Neon`, `4×Helium`, `3×Hydrogen`.
> **Règles d'exécution :** **`1` prompt = `1` nouveau chat vierge** · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` inchangée** · Push GitHub après chaque prompt validé.

---

## Calendrier Prudent Free Tier (`3` jours · `4–5` prompts/j)

### Jour 1 — Contrats, Moteurs Purs, `i18n`/CSS, `ShareChannelsPanel` & Scission Modale 2 (`AG-02`) (`4` prompts : `1×Neon`, `1×Helium`, `2×Hydrogen`)

- [ ] [Neon] **Prompt 1 (`4.1c.1`)** : Contrats `ComputeWorker` + Moteur `O(N)` `deduplicationEngine.ts` (`3` catégories, `v1SourceId`, `vault_scope` Fail-Closed, `3 000` fiches) & câblage `ComputeWorker` — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ `lint` + `test:guard` + `test:domain` ➔ Push GitHub*
- [ ] [Helium] **Prompt 2 (`4.1c.2`)** : Contrats `shareAndEntities.ts` (`0` o) + Détecteur `6` langues anti-faux-positifs + Allowlist URI + Générateur `vCard 3.0` (`75` octets UTF-8) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:domain` ➔ Push GitHub*
- [ ] [Hydrogen] **Prompt 3 (`4.1c.3`)** : Moteur partage `shareChannels.ts` (`sms:` iOS `&body=` vs Android/PC `?body=`, seuil `1 500` car. sans troncature) + Socle `i18n` (`fr.json`) & CSS (`base.css`/`print.css`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `test:domain` + `i18nAndDictionary` ➔ Push GitHub*
- [ ] [Hydrogen] **Prompt 4 (`4.1c.4`)** : `ShareChannelsPanel` (zéro import `compute`, garde `vault_scope`) & Scission préventive `modalsGlobalAndDevice.ts ➔ modalDeviceSettings.ts` (`AG-02`, retrait `LEGACY_STAGE3_COMPACTION_CAPS`, réglages carte PC & heuristique) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `shareChannelsPanel` + `scopeModals` ➔ Push GitHub*

### Jour 2 — `2` Briques Transverses `alwaysActive`, Câblage Complet & Recette Chromium (`4` prompts : `3×Helium`, `1×Hydrogen`)

- [ ] [Helium] **Prompt 5 (`4.1c.5`)** : `9ᵉ` Brique `alwaysActive` `src/briques/deduplication/{index,dedupComparePanel}.ts` (panneau `G.2`, `5` actions sans pré-cochage suspects, fusion `1` `Undo` WBS+`links`, `dismissedDuplicatePairs`, `vault_scope`, `readOnly`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `briqueDeduplication` ➔ Push GitHub*
- [ ] [Helium] **Prompt 6 (`4.1c.6`)** : `12ᵉ` Brique `alwaysActive` `src/briques/interactive-entities/{index,entityActionChips}.ts` (lecture seule heuristique, actions édition, `vCard 3.0` révoquée, Contact Picker, anti-doublon Annuaire sans import croisé, garde `vault_scope`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `briqueInteractiveEntities` ➔ Push GitHub*
- [ ] [Hydrogen] **Prompt 7 (`4.1c.7`)** : Pont `carnetToolsAndShareBridge.ts`, menu `Outils`, Modale 2/3 (`Vérifier les doublons`, normalisation `mapProvider`/heuristique) & action `Partager` en `ActionBar` (dont `readOnly`) — *Nouveau chat vierge ➔ `lint` + `test:guard` + `universalRenderer` + `navigationShell` ➔ Push GitHub*
- [ ] [Helium] **Prompt 8 (`4.1c.8`)** : Câblage Éditeur (`Partager`, pré-alerte doublon, `interactive-entities`), `appEntry.ts` (`() => import(...)`), suite intégration `carnet1ToolsAndShareFlow.test.ts`, batterie fin de lot (`lint`, `npm test`, `check-version`, `build`, `test:guard` sur `dist/`) & **recette Chromium desktop + mobile** — *Nouveau chat vierge ➔ Push GitHub*

### Jour 3 — Audit `N+1` Unique & Clôture `4.1c` (`1` prompt : `1×Neon`)

- [ ] [Neon] **Prompt 9 (`N+1` unique)** : Audit complet en `6` étapes de `4.1c` (`GABARITS_AUDITS.md` §1–§2) : inspection lecture seule + recette Chromium ➔ `/regles-evolutions/Audit_Etat_Situation_4_1c.md` + **Porte d'arrêt Arbitrage (Étape 4)** ➔ après accord : assainissement arbitré *(en micro-passes `<= 5–6` fichiers si nécessaire)*, consolidation `HISTORIQUE_ETAPES_AUDITS.md` (dont solde `AG-02`), suppression rapport temporaire, synchro doc & **Étape 6 Capitalisation** — *Nouveau chat vierge obligatoire (`Neon` Mode Max) ➔ Push GitHub*

---

## Rappel de Fin de Sous-Tranche `4.1c`

- **Après clôture du `Prompt 9 (N+1)` :** passer à la `Phase 8` de la sous-tranche **`4.1d`** (`DeltaSync` Dossier Local/SAF ➔ Google Drive + Profils `Solution 2`, cadence `Option 10A`).
