# Planning d'Exécution Prudent Free Tier & Anti-Compaction — Étape 3 · Tranche 3.2

> **Référentiel appliqué :** [`/REGLES_PROJET.md §1.2 (points 5–6)`](../REGLES_PROJET.md) & [`/regles-evolutions/REGLES_EVOLUTIONS.md §1.6 & §3.1`](./REGLES_EVOLUTIONS.md) *(calibrage prudent validé : **`4 à 6` prompts/jour** les jours comportant `Neon`, une logique critique ou une recette UI visuelle ; **`6 à 8` prompts/jour** les jours standards `Flash`/`Hydrogen` ; micro-prompts courts inchangés `1–3` fichiers / `<= 400` l. ; discipline par défaut **« `1` prompt = `1` nouveau chat vierge »** ; **`1` bloc final dédié** au `Prompt 12 (N+1)` Audit `[Neon]` + arbitrage + micro-lot d'assainissement éventuel)*.
> **Source des prompts :** [`/Nouveaux_Prompts.md`](../Nouveaux_Prompts.md) (`11` micro-prompts de code `3.2.1`–`3.2.10` + `Prompt 12 (N+1)` Audit complet `[Neon]` en 5 étapes — **Options `1A` & `2A` verrouillées**, `0` nouvelle dépendance npm).
> **Hygiène permanente :** effectuer un **Push GitHub** après **chaque** prompt validé, ne jamais incrémenter `APP_VERSION` (`v2.0.0.0` conservée jusqu'à demande explicite), et ouvrir un **nouveau chat vierge** par défaut entre deux prompts.

---

## Table des matières

- **1. Calendrier journalier prudent (`Jours 1 à 3` + Bloc final Audit/Assainissement)** — *Portée : séquence complète des 12 prompts avec modèle IA en tête de ligne, ouvertures de chat vierge, recette visuelle navigateur et points de Push GitHub*
- **2. Discipline anti-compaction, escalade & clôture de Tranche `3.2`** — *Portée : règle « 1 prompt = 1 nouveau chat vierge », escalade `Flash/Hydrogen ➔ Neon ➔ Flash` et transition propre vers la Tranche `3.3`*

---

## 1. Calendrier journalier prudent (`3` jours prudents — `11` prompts + `1` bloc final Audit)

### Jour 1 — Socle Thèmes WCAG AA, Micro-Harnais DOM `Option 1A`, Icônes Clay 3D, `i18n`/`DataDictionary` & Primitives de base *(5 prompts : `3` Hydrogen + `2` Flash) — ✅ TOUS EXÉCUTÉS (17/12/2026)*
*Rythme standard bien cadré (`5` prompts, 3 changements de compartiment DAG `src/theme/ ➔ src/i18n/ ➔ src/ui-kit/` ; validés et vérifiés).*

- [x] ✅ [Hydrogen] **Prompt 1** (`Lot 3.2.1`) : Design Tokens CSS natifs WCAG AA (`tokens.css` 4 thèmes, 8 statuts, 12 teintes, boutons 3D), socle/cadrage `Option 8A` (`base.css`) & impression A4 (`print.css`) ➔ **Exécuté & vérifié**.
- [x] ✅ [Flash] **Prompt 2** (`Lot 3.2.2`) : Micro-cache anti-flash (`visualBootCache.ts <= 3` clés), `themeController.ts` & micro-harnais DOM pur TypeScript (`domTestHarness.ts`, Option `1A`, `0` paquet npm) + tests `themeAndZoom.test.ts` ➔ **Exécuté & vérifié**.
- [x] ✅ [Hydrogen] **Prompt 3** (`Lot 3.2.3`) : Transplantation icônes Clay 3D `1B`–`72B` + `73B` (`clay3dSymbols.ts <= 600` l.), `.trash-icon-svg`, `#brand-logo` & `<symbol>` récurrence/exception (`icons.ts`) + tests `iconsAndSymbols.test.ts` ➔ **Exécuté & vérifié**.
- [x] ✅ [Hydrogen] **Prompt 4** (`Lot 3.2.4`) : Socle `i18n` paresseux 6 langues (`fr.json`, `i18n.ts`) & `DataDictionary` central 100 % traduisible et Zéro Trace (`dataDictionary.ts`) + tests `i18nAndDictionary.test.ts` ➔ **Exécuté & vérifié**.
- [x] ✅ [Flash] **Prompt 5** (`Lot 3.2.5`) : Primitives UI de base DOM pur 1/2 (`button.ts` 3D biseauté, `badge.ts`, `card.ts`) + tests `uiPrimitivesBase.test.ts` ➔ **Exécuté & vérifié**.

### Jour 2 — Primitives avancées, Pile Multi-Modales `5C`, Feedback `4B`/`progress-feedback` & Coquille de Navigation `Option M1` *(4 prompts dont `2` critiques `Neon` — EN COURS : Prompt 6 ✅, Prochain : Prompt 7)*
*Journée dense comportant `2` lots critiques `[Neon]` (pile modales/Retour Android `5C` + lisseur `60 fps`/notifications `4B`/écrans OPFS) : plafond prudent tenu à **`4` prompts**, nouveau chat vierge **100 % obligatoire** avant et après chaque `[Neon]`.*

- [x] ✅ [Hydrogen] **Prompt 6** (`Lot 3.2.6`) : Primitives UI de base 2/2 (`field.ts`, `fieldRegistry.ts` 15 types & `actionBar.ts` barre unique fixe préservant `selectedIds` avec `[ ← Sélection (N) ]`) + tests `fieldAndActionBar.test.ts` ➔ **Exécuté & vérifié (17/12/2026)**.
- [ ] ⏳ [Neon] **Prompt 7** (`Lot 3.2.7`) : `NavigationOverlayStack` (Retour Android `5C`, `FocusTrap`, `z-index 400+`, `Ctrl+S`/`Cmd+S`), primitive `Modal` (`dirty`) & `ConfirmDialog` (simple + double confirmation, zéro `window.alert`/`confirm`/`open`) + tests `modalAndConfirm.test.ts` ➔ **PROCHAIN PROMPT (Nouveau chat vierge obligatoire)**.
- [ ] ⏳ [Neon] **Prompt 8** (`Lot 3.2.8`) : `NotificationStack` (4 niveaux dont `4B` persistant + `.cami-callout-explain`), `progress-feedback` (`10ᵉ` brique `250 ms` / `rAF` monotone `60 fps` GPU / 2 modes / WCAG), 3 bandeaux permanents & 3 écrans pédagogiques OPFS + tests `feedbackAndBanners.test.ts` ➔ **Push GitHub** ➔ *Nouveau chat vierge obligatoire*.
- [ ] ⏳ [Hydrogen] **Prompt 9** (`Lot 3.2.9a`) : En-tête adaptatif `Option M1` (Cartouche `5A`, pastille `H1` 4 états, badge partage masqué en solo, `#btn-header-auth` / `#header-sync-badge`), Menu Principal `☰` (sans « Santé », `5` clics version ➔ Mode Dev) & Écran `First-Run` + tests `navigationShell.test.ts` ➔ **Push GitHub**.

### Jour 3 — Les 4 Modales de Portée, Assemblage Coquille Réelle (`Option 2A`), Recette UI Visuelle & Bloc Final Audit `[Neon]` *(2 prompts + Recette UI + Bloc Audit/Assainissement)*
*Journée orientée recette visuelle réelle dans l'aperçu navigateur + clôture qualitative par le `Prompt 12 (N+1)` Audit `[Neon]`.*

- [ ] ⏳ [Hydrogen] **Prompt 10** (`Lot 3.2.9b`) : Panneau unifié d'agrandissement dissocié + pincement `P1` (`zoomPanelAndPinch.ts`) & les 4 Modales de paramètres/référentiels par portée (`modalsGlobalAndDevice.ts`, `modalsCarnetAndShared.ts`) + tests `scopeModals.test.ts` ➔ **Push GitHub** ➔ *Nouveau chat vierge*.
- [ ] ⏳ [Flash] **Prompt 11** (`Lot 3.2.10`) : Câblage propre de `src/appEntry.ts` (`<= 120` l., Option `2A`), bascule CSS `index.html` (retrait `shell.css`), Guide de démarrage v2 (`public/docs/mode-d-emploi.html`), `appShell.test.ts`, mise à jour `/ARCHITECTURE_MAP.md` & validation complète (`lint`, `test`, `check-version`, `build`) ➔ **Recette visuelle rapide dans l'aperçu** (4 thèmes, zoom dissocié, Menu `☰`, 5 clics Mode Dev, 4 Modales, mobile `<= 640 px`) ➔ **Push GitHub** ➔ *Nouveau chat vierge obligatoire*.
- **Bloc final dédié — Audit Complet, Arbitrage & Assainissement de la Tranche `3.2` :**
  - [ ] ⏳ [Neon] **Prompt 12 (`N+1`)** : Audit complet en 5 étapes (lecture seule du code ➔ sauvegarde `/regles-evolutions/Audit_Etat_Situation_Tranche_3_2.md` + Push GitHub ➔ propositions priorisées `P0`/`P1`/`P2`/`D` ➔ **porte d'arrêt pour arbitrage développeur** ➔ implémentation directe du micro-lot d'assainissement éventuel `3.2.11` après accord + vérifications complètes `lint`, `test`, `check-version`, `build` + clôture `✅ APPLIQUÉ`) ➔ **Push GitHub**.

---

## 2. Discipline anti-compaction, escalade & clôture de Tranche `3.2`

- **Discipline anti-compaction (`REGLES_PROJET.md §1.2`, point `5`) :** appliquer par défaut **« `1` prompt = `1` nouveau chat vierge »** après chaque **Push GitHub**.
  - *Nouveau chat vierge **100 % obligatoire*** : avant et après tout prompt `[Neon]` (`Prompts 7, 8, 12`), à chaque changement de compartiment DAG (`3.2.1 ➔ 3.2.4 ➔ 3.2.5 ➔ 3.2.10`), et avant le `Prompt 12 (N+1)` d'audit final.
  - *Tolérance facultative uniquement* : retouche chirurgicale immédiate dans le chat en cours après une petite remarque visuelle.
- **Escalade dynamique sur blocage (`REGLES_PROJET.md §2.2`) :** si un prompt prévu en `[Flash]` ou `[Hydrogen]` bloque après **`1` tentative infructueuse**, basculer sur **`Neon`** (dans le même chat si le contexte est encore léger, sinon en nouveau chat vierge) puis revenir à `[Flash]` dès que le blocage est résolu et vérifié.
- **Clôture & suite (`Tranche 3.3`) :** une fois le `Prompt 12 (N+1)` (et son assainissement éventuel) passé à `✅ APPLIQUÉ` et poussé sur GitHub (`/REPRISE_TRAVAIL.md` à `INACTIF`), ouvrir un **nouveau chat vierge en `Neon`** pour lancer les Phases `6–8` de la **Tranche `3.3`** (Micro-Noyau `CommandBus` / `ProgressBus` / `EntitlementGate` / `Undo-Redo` / `crashGuard.ts`, `ComputeWorker` paresseux & `UniversalRenderer`).
