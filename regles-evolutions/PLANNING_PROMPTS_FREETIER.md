# Planning Free Tier & Suivi d'Exécution — Option L1 & Drag & Drop Fidèle V1

> **Référence :** [`/regles-evolutions/PROMPTS_ACTIFS.md`](./PROMPTS_ACTIFS.md)
> **Volume total :** `4` prompts (`4×Helium`, `0×Neon` — aucun audit `N+1` dans cette série selon décision utilisateur ; les audits seront réalisés plus tard).
> **Règles d'exécution :** **`1` prompt = `1` nouveau chat vierge** · Profil 1 (`ETAT_REPRISE.md`, `ARCHITECTURE_MAP.md`, `MEMO_EXECUTION_COURTE.md`) · **`APP_VERSION` = `v2.0.0.0` inchangée** · Budget boot `dist/assets/index-*.js < 500 kB` (cible `< 410 kB` dès le Prompt 1) · Push GitHub après chaque prompt validé.

---

## Calendrier Prudent Free Tier (`1` jour · `4` prompts `[Helium]`)

### Lot A — Allègement du démarrage (`Option L1`)

- [ ] [Helium] **Prompt 1** : Allègement du démarrage (`Option L1`) — chargement paresseux `import()` des 5 modules non indispensables au premier écran (`viewFiltersAndZoomPanel`, `shareChannelsPanel`, `firstRunScreen` + `carnetsHubScreen`, `shellBackupHelpers`, repli Node `appEntryNodeFallback`) + chargement différé des icônes Clay 3D étendues (`491 Ko` ➔ `< 410 Ko`) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*

### Lot B — Drag & Drop des éléments Vue Liste (fidèle v1, incluant éléments imbriqués & adoption date cible)

- [ ] [Helium] **Prompt 2** : Tri SQL/RAM `rank_key ASC`, contrats (`ListRecordHierarchyMove`, `adoptTargetDateOnDrop`) & module pur de planification Drag & Drop WBS v1 (`listViewDndPlan.ts` : rééquilibrage clés `'n'`, imbrication `before`/`inside`/`after`/`root`, anti-cycle, verrou `dndNestingEnabled`, adoption date cible + décalage descendants, garde sélection texte souris) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*
- [ ] [Helium] **Prompt 3** : Drag & Drop interactif complet des éléments Vue Liste (`listViewDragAndDrop.ts`, zone racine `.cami-hierarchy-root-dropzone`, mixte sélection texte souris + appui long tactile `260 ms` sans poignée, badge flottant, autoscroll `rAF`) & câblage `CommandBus` en `1 Undo` atomique (adoption date cible, décalage descendants, dépliage auto parent, réouverture ancêtres fermés) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*

### Lot C — En-tête (icônes v1, clic logo sans chevron `▴`/`▾`), Drag & Drop paresseux (`Option 5A`) Ligne 2 + Modale 1 & Recette Chromium

- [ ] [Helium] **Prompt 4** : Rétablissement des `8` icônes Clay 3D v1 divergentes (`25B`, `17B`, `57B`, `8B`, `9B`, `10B`, `11B`, `29B`), retrait définitif du chevron `▴`/`▾` + clic sur `#brand-logo` faisant disparaître/apparaître totalement la Ligne 2 (Ligne 1 figée), Drag & Drop paresseux (`Option 5A`, `0 Ko` boot) sur tous les boutons Ligne 2 + Modale 1 (+ « Réinitialiser l'ordre par défaut »), batterie complète & recette Chromium (`1280×800` + `390×844`) — *Nouveau chat vierge (`Helium` Mode Défaut) ➔ Push GitHub*
