# Prompts d'Exécution Autonomes — Étape 3 · Tranche 3.2 (Habillage, 4 Thèmes WCAG AA, Icônes Clay 3D, `i18n`/`DataDictionary`, Primitives `ui-kit`, Menus `Option M1`, 4 Modales de Portée, Coquille Interactive & Guide v2)

> **Cadre verrouillé (`Phases 6 & 7 🔒 VERROUILLÉES`, `17/12/2026`) :**
> - **État d'avancement :** **Prompts 1 à 12 / 12 `✅ EXÉCUTÉS & ASSAINIS` le 18/12/2026** (`Lots 3.2.1 à 3.2.10` + `Prompt 12 Audit N+1 Option A + 1A + 2A`). **Tranche `3.2` clôturée et stabilisée**, prête pour le cadrage et l'exécution de la **Tranche `3.3` (Micro-Noyau, `CommandBus`, `ProgressBus`, `EntitlementGate` & Écran d'Accueil)**.
> - **Version courante :** **`v2.0.0.0`** — **ne jamais incrémenter `APP_VERSION`** durant la Tranche `3.2` (sauf demande explicite ultérieure du développeur).
> - **Options verrouillées :**
>   - **Option `1A`** : micro-harnais DOM pur TypeScript (`src/__tests__/helpers/domTestHarness.ts`, **`0` nouvelle dépendance npm**) pour tester `src/theme/` et `src/ui-kit/` sous Node (`tsx --test`).
>   - **Option `2A`** : câblage propre de `src/appEntry.ts` (`<= 120` lignes) dès le lot `3.2.10` pour monter la **coquille applicative réelle** (En-tête `Option M1` + Menu `☰` + Écran `First-Run` + aperçu interactif des 4 Modales, des 4 Thèmes WCAG AA, de l'agrandissement dissocié et du Mode Développeur `5` clics) avec **strictement zéro donnée métier factice et zéro bouton grisé/muet**.
> - **Découpage complet :** **`11` micro-prompts de code** (`3.2.1`, `3.2.2`, `3.2.3`, `3.2.4`, `3.2.5`, `3.2.6`, `3.2.7`, `3.2.8`, `3.2.9a`, `3.2.9b`, `3.2.10`) + **`1` Prompt final obligatoire `Prompt 12 (N+1)` d'Audit complet en 5 étapes `[Neon]`** (`/REGLES_PROJET.md §1.2`, point 6).
> - **Planning prudent Free Tier :** voir [`/regles-evolutions/Planning_Execution_Prompts_FreeTier.md`](./regles-evolutions/Planning_Execution_Prompts_FreeTier.md) (`3` jours prudents, discipline par défaut **« `1` prompt = `1` nouveau chat vierge »** après **Push GitHub**).
> - **Mode d'emploi Obsidian :** chaque prompt ci-dessous est encapsulé dans un bloc brut à 4 accents graves sans nom de langage pour copie en 1 clic. Copier **un seul prompt à la fois**, dans l'ordre exact `1 ➔ 12`, puis effectuer un **Push GitHub** après chaque validation.

---

## ⁠1 ⁠Prompt 1 : Lot 3.2.1 — Design Tokens CSS Natifs WCAG AA, Base/Cadrage `Option 8A` & Impression A4 (`src/theme/`) [Hydrogen] — ✅ Exécuté (17/12/2026)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge)
COMPARTIMENT DAG : src/theme/ (3 fichiers CSS natifs purs — zéro Tailwind, zéro paquet npm)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Poser les 3 feuilles CSS natives officielles de « Cami le Carmalin » dans `src/theme/` :
1. `src/theme/tokens.css` : catalogue intégral des Design Tokens `--cami-*` vérifiés WCAG 2.1 AA pour les 4 thèmes officiels (`dark`, `light`, `forest`, `leger`), 8 Statuts système verrouillés (dont `Archivable` sarcelle), 5 Priorités, Récurrence, WBS, 12 teintes de Carnet (`data-carnet-tone="1".."12"`), boutons 3D biseautés, typographie 100 % système, 3 densités, agrandissement dissocié (`--cami-scale-data` / `--cami-scale-ui`) et hiérarchie `z-index`.
2. `src/theme/base.css` : socle typographique, reset sobre, cadrage viewport exact `Option 8A` (ascenseurs fixes sur PC / masqués sur tactile), styles des boutons 3D biseautés sans `scale()`, plancher tactile `44×44 px`, animations GPU `60 fps` de `progress-feedback`, styles normalisés des primitives `ui-kit`, en-tête `Option M1`, Menu `☰`, barre fixe unique, 4 Modales, notifications `4B`/`.cami-callout-explain`, bandeaux permanents, écrans OPFS et `First-Run`.
3. `src/theme/print.css` : feuille `@media print` A4 sobre (fond `#ffffff`, encre `#000000`, suppression ombres/dégradés 3D, masquage de tout le chrome interactif).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§1.4, §1.5, §2.1 à §2.6, §3.1, §3.4, §4.1, §4.2, §5.1 à §5.4).
▸ Lire `/src/__tests__/architectureGuard.test.ts` (règles `detectHardcodedColors` et interdiction Tailwind).

FICHIERS À CRÉER / MODIFIER
1. CRÉER `src/theme/tokens.css` :
   • Déclarer les jetons exacts de `REGLES_UI.md §2.4` sur `:root, :root[data-theme="dark"]`, `:root[data-theme="light"]`, `:root[data-theme="forest"]` et `:root[data-theme="leger"]` avec `color-scheme: dark` (`dark`, `forest`) ou `color-scheme: light` (`light`, `leger`) :
     - Fonds & surfaces : `--cami-bg`, `--cami-surface`, `--cami-surface-alt`, `--cami-surface-active`, `--cami-backdrop`, `--cami-border`, `--cami-border-strong`.
     - Encres & accents : `--cami-ink`, `--cami-ink-muted`, `--cami-ink-subtle`, `--cami-accent`, `--cami-focus`, `--cami-accent-solid`, `--cami-accent-on-solid`, `--cami-success`, `--cami-success-solid`, `--cami-success-on-solid`, `--cami-warning`, `--cami-warning-bg`, `--cami-warning-ink`, `--cami-danger`, `--cami-danger-solid`, `--cami-danger-on-solid`, `--cami-info`.
     - Valeurs hexadécimales exactes de `REGLES_UI.md §2.4` (aucune approximation : ex. `dark` `#0b1120`/`#172033`/`#1e293b`/`#334155`/`#64748b`/`#f8fafc`/`#cbd5e1`/`#94a3b8`/`#38bdf8`/`#0369a1` ; `light` `#f8fafc`/`#ffffff`/`#f1f5f9`/`#cbd5e1`/`#64748b`/`#0f172a`/`#334155`/`#475569`/`#1d4ed8` ; `forest` `#0d1a16`/`#142620`/`#1c332b`/`#2b473c`/`#5b8273`/`#f0f7f4`/`#c6ddd3`/`#95b8a9`/`#34d399`/`#047857` ; `leger` `#dfe5ee`/`#edf1f7`/`#e2e8f0`/`#b9c4d4`/`#64748b`/`#0f172a`/`#1e293b`/`#334155`/`#1d4ed8`).
     - Jetons des 8 Statuts verrouillés (`--cami-status-{active,nouveau,en_attente,bloque,reporte,termine,archivable,supprime}-{bg,fg,border}` — polarité sombre `dark`/`forest` vs claire `light`/`leger`, incluant `Archivable` Sarcelle `#042f2e`/`#99f6e4`/`#14b8a6` sombre et `#ccfbf1`/`#115e59`/`#0f766e` clair).
     - Jetons des 5 Priorités (`--cami-prio-{normale,important,urgent,critique,super}-{bg,fg,border}`), Récurrence (`--cami-recurrence-{bg,fg,border}`), WBS (`--cami-tree-{branch,leaf}-{bg,border,fg}`).
     - 12 teintes nommées de Carnet (`--cami-carnet-tone-1` à `--cami-carnet-tone-12`, adaptées aux polarités sombre et claire) + sélecteurs `[data-carnet-tone="1"]` … `[data-carnet-tone="12"]` exposant `--cami-carnet-tone`.
     - Jetons des boutons 3D biseautés (`--cami-btn-{neutral,primary,success,danger}-{bg-top,bg-bottom,fg,border}`) conformes aux hex exacts de `REGLES_UI.md §2.4` + `--cami-btn-3d-shadow`, `--cami-btn-3d-shadow-hover`, `--cami-btn-3d-shadow-active`.
     - Typographie 100 % système (`--cami-font-sans`, `--cami-font-xs: 12px`, `sm: 13px`, `md: 14px`, `lg: 17px`, `xl: 22px`, `--cami-line-height: 1.45`), rayons (`sm: 5px`, `md: 8px`, `lg: 12px`, `full: 9999px`), ombres (`--cami-shadow-{sm,md,lg}`).
     - Agrandissement dissocié : `--cami-scale-data: 1`, `--cami-scale-ui: 1`, variables de layout `--cami-header-total-height: 0px`, `--cami-banner-height: 0px`, `--cami-active-bar-height: 0px`.
     - 3 profils de densité : `:root[data-density="compact"]`, `:root, :root[data-density="normal"]`, `:root[data-density="comfort"]` ajustant `--cami-space-1` à `--cami-space-6` et `--cami-control-height`.
     - Hiérarchie `z-index` exacte : `--cami-z-base: 0`, `header: 100`, `drawer: 200`, `banner: 250`, `selection-bar: 300`, `modal-base: 400`, `toast: 500`, `critical-alert: 600`.
2. CRÉER `src/theme/base.css` :
   • Consommer uniquement les jetons `var(--cami-*)` (aucune couleur codée en dur en dehors de `tokens.css` et `print.css`).
   • Mise en page racine `100dvh`, zones sûres `env(safe-area-inset-*)`, cadrage viewport fixe `Option 8A` (`.cami-viewport-main` à `height: calc(100dvh - var(--cami-header-total-height) - var(--cami-banner-height) - var(--cami-active-bar-height)); overflow: auto; overscroll-behavior: contain;`), en-têtes `position: sticky`, règles `@media (pointer: fine)` (ascenseurs visibles collés aux bords) vs `@media (pointer: coarse)` (`scrollbar-width: none`, `::-webkit-scrollbar { display: none; }`, `touch-action: pan-x pan-y`, plancher tactile `min-width: 44px; min-height: 44px;` même en `compact` ou `--cami-scale-ui: 0.75`).
   • Application de l'agrandissement dissocié SANS JAMAIS utiliser `transform: scale()` : `.cami-ui-zone` dimensionne ses tailles/espacements via `calc(... * var(--cami-scale-ui))` et `.cami-data-zone` via `calc(... * var(--cami-scale-data))`.
   • Boutons 3D biseautés `.cami-btn` (`neutral`, `primary`, `success`, `danger`, `ghost`, `icon-only`) : variation de teinte/ombre au survol, enfoncement `transform: translateY(1px)` + `--cami-btn-3d-shadow-active` au clic, **strictement zéro `scale()`** sur les contrôles interactifs.
   • Seule exception ludique : `#brand-logo` (léger rebond/animation douce au survol, immédiatement neutralisée sous `@media (prefers-reduced-motion: reduce)`).
   • Anneau de focus universel `:focus-visible { outline: 2px solid var(--cami-focus); outline-offset: 2px; }`.
   • Classes complètes pour toutes les primitives et écrans Tranche `3.2` : `.cami-badge`, `.cami-card`, `.cami-field`, `.cami-action-bar`, `.cami-modal-backdrop`, `.cami-modal`, `.btn-modal-close`, `.cami-drawer`, `.cami-header`, `.cami-header-cartouche`, `.cami-header-toolbar`, `.cami-security-pill`, `.cami-toast-stack`, `.cami-toast`, `.cami-callout-explain`, `.cami-banner-stack`, `.cami-banner`, `.cami-progress-thin`, `.cami-progress-panel` (animation GPU-only `transform: scaleX(...)` et `transform: translateX(...)` pour le flux continu indéterminé, sans clignotement sous `prefers-reduced-motion`), `.cami-opfs-screen`, `.cami-empty-state`, `.cami-first-run`, `.cami-zoom-pinch-pill`, `.cami-tabs`, `.cami-drag-handle-invisible` (`opacity: 0; pointer-events: none;` ou invisible conformément à `REGLES_UI.md §4.1`).
   • Règles responsive smartphone `<= 640px` : en-tête principal sur `2` lignes maximum, zéro débordement horizontal, cartes et modales respirantes.
3. CRÉER `src/theme/print.css` :
   • Bloc `@media print` forçant `background: #ffffff !important; color: #000000 !important; box-shadow: none !important; text-shadow: none !important;`, supprimant les dégradés 3D, bordures propres, et masquant `.cami-header`, `.cami-drawer`, `.cami-banner-stack`, `.cami-action-bar`, `.cami-toast-stack`, `.cami-progress-thin`, `.cami-progress-panel`, `.cami-no-print`, `.btn-modal-close` et les boutons d'action.
4. NE PAS modifier `index.html` ni supprimer `src/theme/shell.css` dans ce lot (la bascule propre se fait au lot `3.2.10` afin de ne jamais casser l'aperçu intermédiaire).

CAS LIMITES À VÉRIFIER
• Thème `leger` : aucun texte blanc ou délavé sur fond clair (`#dfe5ee`/`#edf1f7`), contraste `>= 8.4:1`.
• Thème `forest` : fond sapin sombre `#0d1a16`/`#142620`, bordure `--cami-border-strong: #5b8273`, focus `#34d399`, bouton plein `#047857` / `#ffffff`.
• Densité `compact` + `--cami-scale-ui: 0.75` sous `@media (pointer: coarse)` : chaque cible interactive conserve impérativement `min-width: 44px; min-height: 44px;`.
• `@media (prefers-reduced-motion: reduce)` : désactive transitions, animation `#brand-logo` et mouvement continu de la barre indéterminée (remplacé par état statique lisible).
• Zéro `scale(` sur `:hover` / `:active` hors `#brand-logo` ; zéro `@import` distant ni police externe.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] `src/theme/tokens.css`, `src/theme/base.css` et `src/theme/print.css` créés (CSS natif pur, zéro Tailwind, zéro police distante).
- [ ] Tous les hexadécimaux WCAG AA des 4 thèmes (`dark`, `light`, `forest`, `leger`), 8 Statuts (dont `Archivable` sarcelle), 5 Priorités, 12 teintes `data-carnet-tone` et boutons 3D biseautés correspondent exactement à `REGLES_UI.md §2.4`.
- [ ] Cadrage viewport `Option 8A`, agrandissement dissocié sans `transform: scale()`, plancher `44×44 px` tactile, animations GPU `scaleX`/`translateX` et `prefers-reduced-motion` présents dans `base.css`.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 % sans erreur ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠2 ⁠Prompt 2 : Lot 3.2.2 — Micro-Cache Anti-Flash, Contrôleur Thèmes/Zoom & Micro-Harnais DOM Pur (`Option 1A`) [Flash] — ✅ Exécuté (17/12/2026)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Nouveau chat vierge)
COMPARTIMENT DAG : src/theme/ + helper de test src/__tests__/helpers/ (Option 1A — 0 paquet npm)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter le contrôleur runtime des thèmes/densité/agrandissement dissocié et son micro-cache anti-flash strict (`<= 3` clés), puis créer le micro-harnais DOM pur TypeScript (`Option 1A`, zéro dépendance npm) qui servira à tester toute la Tranche `3.2` sous Node (`tsx --test`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/src/contracts/core.ts` (`ThemeId`, `DensityId`, `CarnetToneId`) et `/src/contracts/store.ts` (`DeviceZoomPrefs`).
▸ Lire `/src/__tests__/architectureGuard.test.ts` (en particulier `detectForbiddenLocalStorage` lignes 239–270 et `detectHardcodedColors` lignes 220–237).
▸ Lire `/package.json` (scripts `test` et `test:ui`).

FICHIERS À CRÉER / MODIFIER
1. CRÉER `src/theme/visualBootCache.ts` (`<= 200` lignes) :
   • Micro-cache visuel jetable strictement borné aux **3 seules clés** autorisées dans `localStorage` :
     - `'cami_v2_theme'` (`ThemeId`),
     - `'cami_v2_accent'` (identifiant symbolique de teinte `CarnetToneId` ou chaîne vide),
     - `'cami_v2_density'` (`DensityId`).
   • **Contrainte mécanique `architectureGuard.test.ts` :** appeler `localStorage.getItem` / `setItem` / `removeItem` uniquement avec ces 3 clés littérales (jamais de 4ᵉ clé, **interdiction absolue de `localStorage.clear()`**), encapsulé dans `try/catch` défensif (navigation privée / quota / Node sans `localStorage`).
   • Exporter `normalizeThemeId(raw: unknown): ThemeId` assurant la migration transparente v1 (`'sombre' ➔ 'dark'`, `'clair' ➔ 'light'`, `'leger' ➔ 'leger'`, `'forest' ➔ 'forest'`, repli défensif `'dark'`), `normalizeDensityId(raw: unknown): DensityId` (repli `'normal'`), `readVisualBootCache()`, `writeVisualBootCache(patch)`, `clearVisualBootCache()` (via 3 `removeItem` explicites, jamais `.clear()`).
2. CRÉER `src/theme/themeController.ts` (`<= 280` lignes) :
   • Table des 4 couleurs `<meta name="theme-color">` (`dark: '#0b1120'`, `light: '#f8fafc'`, `forest: '#0d1a16'`, `leger: '#dfe5ee'` — autorisé car dans `src/theme/`).
   • Constantes bornées exactes : `DATA_SCALE_MIN_PCT = 50`, `DATA_SCALE_MAX_PCT = 200`, `UI_SCALE_MIN_PCT = 75`, `UI_SCALE_MAX_PCT = 150`, `ZOOM_STEP_PCT = 5`, `DEFAULT_ZOOM_PREFS: DeviceZoomPrefs = { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true }`.
   • Fonctions pures et applicatives :
     - `clampDataScalePct(pct: number): number` et `clampUiScalePct(pct: number): number` (bornage strict + arrondi entier sûr contre `NaN`/`Infinity`).
     - `stepZoomPct(current: number, deltaSteps: number, kind: 'data' | 'ui'): number` (pas de `5 %`, borné).
     - `applyTheme(theme: ThemeId, doc?: DocumentLike): ThemeId` (pose `data-theme`, met à jour `meta[name="theme-color"]` et persiste dans `visualBootCache`).
     - `applyDensity(density: DensityId, doc?: DocumentLike): DensityId` (pose `data-density` et persiste dans `visualBootCache`).
     - `applyZoomPrefs(prefs: Partial<DeviceZoomPrefs>, doc?: DocumentLike): DeviceZoomPrefs` (pose `--cami-scale-data` et `--cami-scale-ui` sur `documentElement.style` en ratio décimal `pct / 100`, **sans jamais toucher `transform`**).
     - `resetZoomPrefs(doc?: DocumentLike): DeviceZoomPrefs` (remet `100 %` / `100 %` en conservant `pinchEnabled`).
     - `applyBootVisualCache(doc?: DocumentLike): { theme: ThemeId; density: DensityId; accent: string | null }` (lecture synchrone au démarrage avant premier rendu).
     - `syncThemeFromCanonicalStores(globalTheme: unknown, deviceDensity: unknown, deviceZoom?: Partial<DeviceZoomPrefs>, doc?: DocumentLike)` (resynchronisation depuis `spaces` + `local_device_kv` dès l'éveil de `DataWorker`).
3. CRÉER `src/__tests__/helpers/domTestHarness.ts` (`<= 420` lignes, **Option 1A — zéro paquet npm**) :
   • Micro-harnais DOM léger en TypeScript pur simulant un `document` / `window` minimal compatible avec `src/theme/` et `src/ui-kit/` sous Node (`tsx --test`) :
     - `MockElement` (avec `tagName`, `id`, `className`, `classList` complet `add/remove/toggle/contains`, `attributes`, `dataset`, `style` avec `setProperty`/`getPropertyValue`/`removeProperty`, `textContent`, `innerHTML` minimal, `children`, `childNodes`, `parentNode`, `appendChild`, `removeChild`, `insertBefore`, `replaceChildren`, `remove`, `setAttribute`, `getAttribute`, `removeAttribute`, `hasAttribute`, `querySelector`, `querySelectorAll` gérant `#id`, `.class`, `tag`, `[attr]`, `[attr="val"]` et sélecteurs combinés espace/virgule, `closest`, `addEventListener`, `removeEventListener`, `dispatchEvent`, `focus`, `blur`, `click`, propriétés formulaires `value`, `checked`, `disabled`, `type`, `name`, `tabIndex`, `nodeType: 1`, `isConnected`).
     - `MockDocument` (`documentElement`, `head`, `body`, `activeElement`, `createElement`, `createElementNS`, `createTextNode`, `createDocumentFragment`, `getElementById`, `querySelector`, `querySelectorAll`, `addEventListener`, `removeEventListener`, `dispatchEvent`).
     - `MockWindow` (`history` avec pile `pushState`/`back` déclenchant `popstate`, `matchMedia` configurable pour `prefers-reduced-motion`, `pointer: coarse`, `display-mode: standalone`, `localStorage` en mémoire isolée par test, `requestAnimationFrame` pilotable manuellement `flushRaf(ms)` pour tester `progressFeedback` sans latence réelle, `addEventListener`/`removeEventListener`/`dispatchEvent`).
     - Utilitaire `installDomHarness(options?)` qui installe et renvoie `{ document, window, flushRaf, cleanup }` en restaurant proprement `globalThis` dans `cleanup()` (zéro fuite d'état entre tests).
4. CRÉER `src/__tests__/themeAndZoom.test.ts` :
   • Tester la migration v1 des thèmes (`sombre`, `clair`, `leger`, inconnu ➔ `dark`), les 3 clés du micro-cache anti-flash (y compris résistance si `localStorage` lève une exception), l'application de `data-theme`, `data-density`, `meta[name="theme-color"]`, le bornage et les pas `5 %` de `--cami-scale-data` (`50–200 %`) et `--cami-scale-ui` (`75–150 %`), `resetZoomPrefs`, et l'absence totale de `transform: scale(...)`.
5. MODIFIER `package.json` **exclusivement via `replace_file_content`** (ne pas réécrire le fichier) :
   • Ajouter `src/__tests__/themeAndZoom.test.ts` aux scripts `"test:ui"` et `"test"`.

CAS LIMITES À VÉRIFIER
• `localStorage` indisponible ou bloqué (`SecurityError`) : aucune exception non capturée au boot.
• Valeurs de zoom hors bornes (`0`, `-20`, `999`, `NaN`) : clampées proprement dans `[50..200]` / `[75..150]`.
• `clearVisualBootCache()` n'appelle jamais `localStorage.clear()`.
• `domTestHarness.ts` nettoie intégralement `globalThis` via `cleanup()` pour ne pas polluer les autres fichiers de test.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] `src/theme/visualBootCache.ts` respecte `<= 3` clés littérales et zéro `localStorage.clear()`.
- [ ] `src/theme/themeController.ts` gère les 4 thèmes, les 3 densités et l'agrandissement dissocié sans `transform: scale()`.
- [ ] `src/__tests__/helpers/domTestHarness.ts` fournit un DOM pur zéro dépendance npm réutilisable par tous les lots `3.2.3`–`3.2.10`.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 % ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠3 ⁠Prompt 3 : Lot 3.2.3 — Transplantation Icônes Clay 3D (`1B`–`72B` + `73B`), `.trash-icon-svg`, `#brand-logo` & Récurrence/Exception (`src/theme/`) [Hydrogen] — ✅ Exécuté (17/12/2026)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge)
COMPARTIMENT DAG : src/theme/ (2 modules TS `<= 600` l. chacun + 1 fichier de tests)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Transplanter proprement dans `src/theme/` le catalogue complet des icônes vectorielles Clay 3D `1B` à `72B` (depuis `/reference_historique_v1/src/ui/core/clay3dIcons.ts`, sans jamais importer `/reference_historique_v1/` au runtime), ajouter la 73ᵉ icône dédiée `73B` (Passerelle `.ics` calendrier/enveloppe), et fournir les primitives vectorielles normatives : `.trash-icon-svg` (zéro emoji `🗑️`), `#brand-logo`, `<symbol id="cami-ico-recurrence">` et `<symbol id="cami-ico-recurrence-exception">`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md` (§3 Pointeurs d'extraction).
▸ Lire `/regles-evolutions/REGLES_UI.md` (§1.4 Invariants graphiques et vectoriels) et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` (§12.8 point 9).
▸ Inspecter `/reference_historique_v1/src/ui/core/clay3dIcons.ts` en lecture seule (par fenêtres `StartLine`/`EndLine` de 200 lignes max) pour extraire fidèlement les définitions `<symbol>` des icônes `1B` à `72B`.

FICHIERS À CRÉER / MODIFIER
1. CRÉER `src/theme/clay3dSymbols.ts` (strictement **`<= 600` lignes** — rester compact et propre, zéro commentaire superflu) :
   • Exporter `CLAY3D_ICON_IDS` (tableau typé en lecture seule contenant `'1B'` … `'72B'` + `'73B'`).
   • Exporter `Clay3dIconId` (type union dérivé de `CLAY3D_ICON_IDS`).
   • Exporter `CLAY3D_SYMBOL_MARKUP: Readonly<Record<Clay3dIconId, string>>` contenant les définitions `<symbol id="cami-ico-1B" viewBox="...">...</symbol>` jusqu'à `cami-ico-72B` transplantées de la v1 + `cami-ico-73B` (icône Clay 3D dédiée au transfert calendrier `.ics`).
   • Exporter `SYSTEM_SYMBOL_MARKUP` contenant les 4 symboles système permanents :
     - `<symbol id="cami-ico-trash" viewBox="0 0 24 24">...</symbol>` (corbeille vectorielle nette consommant `currentColor`, utilisée avec la classe `.trash-icon-svg`),
     - `<symbol id="cami-ico-recurrence" viewBox="0 0 24 24">...</symbol>` (double flèche circulaire WCAG AA),
     - `<symbol id="cami-ico-recurrence-exception" viewBox="0 0 24 24">...</symbol>` (double flèche circulaire avec marqueur d'exception / coupure distinctif),
     - `<symbol id="cami-ico-brand-logo" viewBox="0 0 64 64">...</symbol>` (logo officiel Cami le Carmalin).
   • **Zéro import vers `/reference_historique_v1/`** ; **zéro caractère emoji corbeille `🗑️`** dans le fichier.
2. CRÉER `src/theme/icons.ts` (`<= 280` lignes) :
   • `SPRITE_ELEMENT_ID = 'cami-svg-sprite'`.
   • `ensureIconSpriteMounted(doc?: Document): SVGSVGElement | null` : monte de façon **idempotente** le conteneur `<svg id="cami-svg-sprite" aria-hidden="true">` caché (`display: none` ou classe `.cami-sr-sprite`) dans `document.body` (ou `documentElement`) avec tous les `<symbol>` de `CLAY3D_SYMBOL_MARKUP` et `SYSTEM_SYMBOL_MARKUP`.
   • `isKnownClay3dIconId(id: string): id is Clay3dIconId` et `resolveIconSymbolId(iconId: string): string` (repli sûr vers `'cami-ico-1B'` si identifiant inconnu).
   • `createIconSvg(iconId: string, options?: { sizePx?: number; className?: string; ariaLabel?: string; title?: string }): SVGSVGElement` : crée un `<svg>` avec `<use href="#cami-ico-...">`, `aria-hidden="true"` par défaut si décoratif, ou `role="img"` + `aria-label` + `<title>` si signifiant.
   • `createTrashIconSvg(options?: { sizePx?: number; ariaLabel?: string }): SVGSVGElement` : pose obligatoirement la classe `.trash-icon-svg` référençant `#cami-ico-trash`.
   • `createRecurrenceIconSvg(isException: boolean, options?: { sizePx?: number; title?: string }): SVGSVGElement` : référence `#cami-ico-recurrence` ou `#cami-ico-recurrence-exception` avec classe `.cami-ico-recurrence` / `.cami-ico-recurrence-exception`.
   • `createBrandLogoSvg(options?: { sizePx?: number; title?: string }): SVGSVGElement` : pose `id="brand-logo"` (pour la seule animation ludique autorisée) et référence `#cami-ico-brand-logo`.
3. CRÉER `src/__tests__/iconsAndSymbols.test.ts` :
   • Vérifier que les `73` icônes (`1B`–`72B` + `73B`) et les `4` symboles système (`cami-ico-trash`, `cami-ico-recurrence`, `cami-ico-recurrence-exception`, `cami-ico-brand-logo`) sont présents sans doublon d'ID.
   • Vérifier l'idempotence de `ensureIconSpriteMounted()` (2 appels = 1 seul `#cami-svg-sprite` dans le DOM).
   • Vérifier que `createTrashIconSvg()` porte la classe `trash-icon-svg` et qu'aucun fichier `src/theme/*.ts` ne contient l'emoji `🗑️`.
   • Vérifier le repli défensif sur un `iconId` inconnu (`resolveIconSymbolId('unknown') ➔ 'cami-ico-1B'`).
   • Vérifier la distinction `#cami-ico-recurrence` vs `#cami-ico-recurrence-exception` et la présence de `id="brand-logo"`.
4. MODIFIER `package.json` via `replace_file_content` : ajouter `src/__tests__/iconsAndSymbols.test.ts` aux scripts `"test:ui"` et `"test"`.

CAS LIMITES À VÉRIFIER
• Taille du fichier `src/theme/clay3dSymbols.ts` : impérativement **`<= 600` lignes** (si le formatage multi-lignes approche 550 lignes, compacter chaque `<symbol>` sur 1 à 3 lignes propres sans jamais tronquer un tracé SVG).
• Appel côté Node (`domTestHarness`) avec `createElementNS('http://www.w3.org/2000/svg', ...)`.
• Zéro injection HTML dangereuse dans `createIconSvg` (`textContent` pour `<title>`, attributs normalisés).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] `src/theme/clay3dSymbols.ts` (`<= 600` l.) embarque `1B`–`72B` + `73B` + les 4 symboles système, sans import de `/reference_historique_v1/`.
- [ ] `src/theme/icons.ts` expose `ensureIconSpriteMounted`, `createIconSvg`, `createTrashIconSvg`, `createRecurrenceIconSvg`, `createBrandLogoSvg`.
- [ ] Zéro emoji `🗑️` ; `npm run lint`, `npm run test:guard` et `npm run test:ui` verts ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠4 ⁠Prompt 4 : Lot 3.2.4 — Socle `i18n` Paresseux (`fr.json`, `6` Langues Prêtes) & `DataDictionary` Central 100 % Traduisible et Zéro Trace (`src/i18n/`) [Hydrogen] — ✅ Exécuté (17/12/2026)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge)
COMPARTIMENT DAG : src/i18n/ (3 fichiers applicatifs + 1 fichier de tests)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Construire le compartiment `src/i18n/` complet :
1. Le dictionnaire français socle `src/i18n/fr.json` couvrant tous les libellés de la Tranche `3.2` (vocabulaire strict « élément / sous-élément », « Carnet », « Calendriers », zéro « tâche / sous-tâche », zéro « Santé » dans les réglages/diagnostic).
2. Le service `src/i18n/i18n.ts` implémentant `I18nContract` (`src/contracts/workers.ts`), prêt pour les `6` langues cibles (`fr, en, nl, de, es, it`) via chargement paresseux `import()`, avec interpolation `{{param}}`, pluriels `_zero`/`_one`/`_other`, et formatage natif `Intl` (dates, nombres, montants en centimes `INTEGER`).
3. Le registre central `src/i18n/dataDictionary.ts` scopé par `(carnetId, tableId?, fieldId)`, 100 % traduisible, strictement « Zéro Trace » pour toute brique inactive, préservant intacts les libellés libres utilisateur (`customLabel`), et produisant `DataDictionaryLabelMap` prêt à être injecté par RPC vers `DataWorker`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/src/contracts/core.ts` (`SupportedLocale`, `SystemStatusCode`, `PriorityCode`), `/src/contracts/extensibility.ts` (`DataDictionaryEntry`, `FieldDefinition`) et `/src/contracts/workers.ts` (`I18nContract`, `DataDictionaryLabelMap`).
▸ Lire `/regles-evolutions/REGLES_UI.md` (§1.1, §3.4, §5.1, §5.3, §5.4, §6.2) et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` (§12.7).

FICHIERS À CRÉER / MODIFIER
1. CRÉER `src/i18n/fr.json` (`<= 450` lignes, JSON plat ou hiérarchique par préfixes clairs ex. `app.*`, `status.*`, `priority.*`, `scope.*`, `nav.*`, `menu.*`, `action.*`, `modal.*`, `modal1.*`, `modal2.*`, `modal3.*`, `modal4.*`, `zoom.*`, `security.*`, `notify.*`, `progress.*`, `banner.*`, `opfs.*`, `firstRun.*`, `empty.*`, `dictionary.*`, `brique.*`) :
   • Inclure tous les libellés exacts des 8 Statuts verrouillés (`Activé`, `Nouveau`, `En attente`, `Bloqué`, `Reporté`, `Terminé`, `Archivable`, `Supprimé`), des 5 Priorités (`Normale`, `Importante`, `Urgente`, `Critique`, `Super`), des 4 badges de portée (`Synchronisé sur tous vos appareils`, `Propre à cet appareil uniquement`, `Propre au Carnet : {{name}}`, `Partagé entre tous vos Carnets`), des 4 états `Option H1` (`Non sécurisé`, `Verrouillé · Non chiffré`, `Carnet chiffré`, `Tous chiffrés`), du Menu `☰` sans jamais le mot « Santé » (`Réglages de cet appareil & Diagnostic`, `État technique & Diagnostic local`), des 3 écrans OPFS (`insecure_context`, `unsupported_browser`, `storage_refused` Bloc A + Bloc B), des 3 bandeaux permanents, de l'Écran `First-Run` + conseil d'installation navigateur, et des champs système du `DataDictionary` (`title`, `status`, `priority`, `due_local`, `start_local`, `created_at`, `updated_at`, `notes`).
   • **Zéro mot « tâche » / « sous-tâche »** ; **zéro mot « Santé »** ; **zéro emoji `🗑️`**.
2. CRÉER `src/i18n/i18n.ts` (`<= 280` lignes) :
   • Exporter `SUPPORTED_LOCALES: readonly SupportedLocale[] = ['fr', 'en', 'nl', 'de', 'es', 'it']` et `AVAILABLE_LOCALES: readonly SupportedLocale[] = ['fr']` (seul `fr` est livré en Étape 3, donc `isLanguageSelectorVisible()` renvoie `false` tant que `AVAILABLE_LOCALES.length <= 1` — règle `REGLES_UI.md §1.1 & §1.3`).
   • Exporter `createI18nService(options?: { initialLocale?: SupportedLocale; loader?: LocaleLoader }): I18nContract` + singleton `i18n` prêt à l'emploi :
     - Charge `fr.json` statiquement comme filet de repli garanti hors-ligne (`import frCatalog from './fr.json' with { type: 'json' }` — vérifier compatibilité `tsc --noEmit`, `tsx --test` et `vite build`).
     - `setLocale(locale)` : tente le chargement paresseux via `loader` injectable (ou `import()` futur pour `en, nl, de, es, it`) ; si le catalogue de la langue demandée n'existe pas encore, bascule proprement sur `fr` sans lever d'exception bloquante.
     - `t(key, params?)` : gère les pluriels (`count === 0` ➔ `key_zero`, `count === 1` ➔ `key_one`, sinon `key_other`, avec repli sur `key`), l'interpolation `{{nom}}`, et retourne `key` en dernier recours si introuvable (jamais `undefined`).
     - `formatDate(date, options?)`, `formatNumber(value, options?)`, `formatCurrencyCents(cents, currency = 'EUR')` : basés exclusivement sur `Intl.DateTimeFormat` et `Intl.NumberFormat`, avec division exacte `cents / 100` (sans dérive d'arrondi flottant grossier) et repli propre si date invalide (`''`).
3. CRÉER `src/i18n/dataDictionary.ts` (`<= 300` lignes) :
   • Exporter `CORE_DICTIONARY_ENTRIES: readonly DataDictionaryEntry[]` (champs système `core` communs à tout Carnet : `id`, `title`, `status`, `priority`, `start_local`, `due_local`, `created_at_ms`, `updated_at_ms`, `notes`).
   • Exporter `createDataDictionary(i18nService: I18nContract)` offrant :
     - `registerEntry(entry: DataDictionaryEntry): void` et `registerEntries(entries: readonly DataDictionaryEntry[]): void` (clé composite `${carnetId ?? '*'}::${tableId ?? '*'}::${fieldId}`).
     - `registerFieldsFromDefinitions(carnetId: UUIDv7, fields: readonly FieldDefinition[], tableId?: UUIDv7 | null): void` (préserve `customLabel` / `customDescription` tel quel sans jamais le traduire).
     - `purgeBriqueEntries(carnetId: UUIDv7, briqueId: string): number` (garantie **Zéro Trace** : supprime immédiatement toute entrée `sourceKind === 'brique'` de cette brique pour ce Carnet).
     - `listEntries(scope: { carnetId: UUIDv7 | null; tableId?: UUIDv7 | null; enabledBriqueIds?: readonly string[] }): DataDictionaryEntry[]` : filtre strictement les entrées de briques inactives (`sourceKind === 'brique'` hors `enabledBriqueIds` ➔ **0 entrée exposée**, Zéro Trace garanti).
     - `resolveLabelMap(scope: { carnetId: UUIDv7 | null; tableId?: UUIDv7 | null; enabledBriqueIds?: readonly string[] }): DataDictionaryLabelMap` : traduit chaque `shortLabelKey` / `descriptionKey` via `i18nService.t()`, conserve intact `shortLabelFallback` / `descriptionFallback` pour les champs libres utilisateur (`sourceKind === 'custom' | 'user_module'`), et retourne un objet pur sérialisable prêt pour le RPC `sync_dictionary_labels` vers `DataWorker`.
     - `exportLegendRows(scope)` : retourne les lignes triées `[code, libellé court, description, type, unité]` prêtes pour `Dictionnaire_donnees.csv` ou l'onglet `Légende`.
4. CRÉER `src/__tests__/i18nAndDictionary.test.ts` :
   • Tester `t()`, interpolation `{{name}}`, pluriels `0`/`1`/`N`, repli sur clé manquante, repli `setLocale('en')` sans crash tant que seul `fr` est livré, `isLanguageSelectorVisible() === false`.
   • Tester `formatDate`, `formatNumber`, `formatCurrencyCents` (`12345 ➔ 123,45 €`, valeurs négatives, date invalide).
   • Tester le vocabulaire strict sur l'intégralité des valeurs de `fr.json` (zéro « tâche », zéro « sous-tâche », zéro « Santé », zéro `🗑️`).
   • Tester `DataDictionary` : scoping `(carnetId, tableId?, fieldId)`, non-traduction des `customLabel` utilisateur, parité **Zéro Trace** (brique inactive absente de `listEntries` et `resolveLabelMap`, `purgeBriqueEntries` supprime sans toucher aux autres briques actives).
5. MODIFIER `package.json` via `replace_file_content` : ajouter `src/__tests__/i18nAndDictionary.test.ts` aux scripts `"test:ui"` et `"test"`.

CAS LIMITES À VÉRIFIER
• Clé i18n contenant `{{param}}` absent de `params` : laisse un texte propre ou chaîne vide sans afficher `undefined`.
• Montants `formatCurrencyCents(-50, 'EUR')` et `formatCurrencyCents(0, 'EUR')`.
• Deux tables internes d'un même Carnet ayant des `fieldId` distincts ou homonymes : isolées par `(carnetId, tableId, fieldId)`.
• Respect strict du DAG (`src/i18n/` n'importe que `src/contracts/` et `src/i18n/`).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] `src/i18n/fr.json` contient un vocabulaire 100 % conforme (« élément / sous-élément », « Carnet », « Calendriers », zéro « Santé », zéro `🗑️`).
- [ ] `src/i18n/i18n.ts` implémente `I18nContract` avec `Intl` et chargement paresseux prêt pour 6 langues.
- [ ] `src/i18n/dataDictionary.ts` garantit la parité Zéro Trace et produit `DataDictionaryLabelMap`.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 % ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠5 ⁠Prompt 5 : Lot 3.2.5 — Primitives UI de Base DOM Pur 1/2 : `Button`, `Badge` & `Card` (`src/ui-kit/`) [Flash] — ✅ Exécuté (17/12/2026)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Nouveau chat vierge)
COMPARTIMENT DAG : src/ui-kit/ (3 primitives TS DOM pur + 1 fichier de tests)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter les 3 premières primitives UI partagées en TypeScript pur + DOM natif (`0` framework UI, zéro couleur codée en dur hors `src/theme/`, cycle `mount()` / `unmount()` strict) : `Button` (style 3D biseauté WCAG AA), `Badge` (statuts, priorités, états, récurrence, compteur, portée, étage) et `Card` (surface, teinte Carnet, vignette `loading="lazy"`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§1.3, §1.4, §1.5, §2.6).
▸ Lire `/src/contracts/core.ts` (`ButtonLabelMode`, `CarnetToneId`, `PriorityCode`, `SettingsScopeId`, `SystemStatusCode`) et `/src/contracts/entitlements.ts` (`LicenseTier`).
▸ Lire `/src/theme/icons.ts` et `/src/i18n/i18n.ts`.

FICHIERS À CRÉER / MODIFIER
1. CRÉER `src/ui-kit/button.ts` (`<= 220` lignes) :
   • Variantes : `'neutral' | 'primary' | 'success' | 'danger' | 'ghost' | 'icon-only'`.
   • Interface `ButtonProps` : `label: string`, `variant?: ButtonVariant`, `iconId?: string`, `trashIcon?: boolean`, `labelMode?: ButtonLabelMode` (`'icon_text'` défaut, `'icon_only'`, `'text_only'`), `type?: 'button' | 'submit' | 'reset'`, `title?: string`, `ariaLabel?: string`, `disabled?: boolean`, `loading?: boolean`, `className?: string`, `id?: string`, `onClick?: (event: Event) => void`.
   • Invariants obligatoires :
     - Si `trashIcon: true`, injecte exclusivement `createTrashIconSvg()` (`.trash-icon-svg`, jamais d'emoji `🗑️`).
     - Si `variant === 'icon-only'` ou `labelMode === 'icon_only'`, pose obligatoirement `title` ET `aria-label` (repris depuis `ariaLabel ?? title ?? label`).
     - État `loading: true` : pose `aria-busy="true"` et `disabled = true`.
     - Expose un contrôleur `{ element: HTMLButtonElement; mount(container); unmount(); setLoading(v); setDisabled(v); setLabel(text); setLabelMode(mode) }` détachant proprement ses écouteurs sur `unmount()`.
     - **Zéro style en ligne de couleur**, **zéro `scale()`**, **zéro `innerHTML` non échappé**.
2. CRÉER `src/ui-kit/badge.ts` (`<= 220` lignes) :
   • Déclinaisons exactes de `REGLES_UI.md §2.6` :
     - `kind: 'status'` (`status: SystemStatusCode`, pose `data-status="..."`, libellé issu de `i18n.t('status.' + status)` — couvre les 8 Statuts verrouillés dont `archivable`),
     - `kind: 'priority'` (`priority: PriorityCode`, pose `data-priority="..."`),
     - `kind: 'state'` (Brique optionnelle `États personnalisés`, libellé libre utilisateur jamais traduit, `toneId?: CarnetToneId`),
     - `kind: 'recurrence'` (`isException?: boolean`, injecte `createRecurrenceIconSvg(Boolean(isException))` + infobulle employant exclusivement « élément récurrent » / « occurrence modifiée »),
     - `kind: 'counter'` (`count: number`, masquable si `hideWhenZero`),
     - `kind: 'scope'` (`scope: SettingsScopeId`, `carnetName?: string` pour `'carnet'`),
     - `kind: 'tier'` (`tier: LicenseTier`, strictement réservé aux futurs points catalogue `E.8`).
   • Expose `createBadge(props)` retournant `{ element: HTMLSpanElement; mount(container); unmount(); update(nextProps) }`.
3. CRÉER `src/ui-kit/card.ts` (`<= 200` lignes) :
   • Interface `CardProps` : `title?: string`, `subtitle?: string`, `toneId?: CarnetToneId`, `interactive?: boolean`, `selected?: boolean`, `active?: boolean`, `thumbnailSrc?: string`, `thumbnailAlt?: string`, `className?: string`, `onSelect?: (event: Event) => void`.
   • Pose `data-carnet-tone` si `toneId` fourni, `data-selected="true"` / `aria-selected`, `data-active-element="true"` / `aria-current="true"` si `active` ; vignette média avec `loading="lazy"` et `decoding="async"` obligatoire (`REGLES_UI.md §1.2`).
   • Expose `{ element: HTMLElement; body: HTMLElement; mount(container); unmount(); setSelected(v); setActive(v) }` avec nettoyage des écouteurs au `unmount()`.
4. CRÉER `src/__tests__/uiPrimitivesBase.test.ts` :
   • Utiliser `installDomHarness()` (`src/__tests__/helpers/domTestHarness.ts`).
   • Tester `Button` (variantes 3D, `icon-only` avec `title` + `aria-label`, `trashIcon` utilisant `.trash-icon-svg`, `loading` avec `aria-busy`, bascule `ButtonLabelMode`, détachement écouteur après `unmount()`).
   • Tester `Badge` (les 8 statuts dont `archivable`, 5 priorités, `recurrence` standard vs exception, `scope` des 4 portées, `counter` masqué à zéro).
   • Tester `Card` (`data-carnet-tone`, `loading="lazy"` sur vignette, `data-active-element="true"` + `aria-current="true"`, sélection sans perte ni erreur après `unmount()`).
5. MODIFIER `package.json` via `replace_file_content` : ajouter `src/__tests__/uiPrimitivesBase.test.ts` aux scripts `"test:ui"` et `"test"`.

CAS LIMITES À VÉRIFIER
• `Button` avec `labelMode = 'icon_only'` sans `iconId` : conserve le texte en repli ou un `aria-label` explicite pour ne jamais produire un bouton vide.
• `Card` avec `thumbnailSrc` vide ou absent : aucun élément `<img>` vide monté dans le DOM.
• `unmount()` appelé deux fois consécutives : strictement idempotent, aucune erreur.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] `src/ui-kit/button.ts`, `badge.ts` et `card.ts` respectent le DAG, zéro couleur en dur et cycle `mount()`/`unmount()`.
- [ ] Les 8 statuts (dont `archivable`), `.trash-icon-svg`, `loading="lazy"` et `aria-label` sont vérifiés par tests.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 % ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠6 ⁠Prompt 6 : Lot 3.2.6 — Primitives UI de Base 2/2 : `Field`, `FieldRegistry` (15 Types) & `ActionBar` Fixe Unique (`src/ui-kit/`) [Hydrogen] — ✅ Exécuté (17/12/2026)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge)
COMPARTIMENT DAG : src/ui-kit/ (3 modules TS DOM pur + 1 fichier de tests)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Compléter les primitives UI de base en implémentant :
1. `src/ui-kit/field.ts` : primitive `Field` normalisée accessible (`<label for>`, requis, erreur `aria-invalid`/`aria-describedby`, 8 contrôles natifs).
2. `src/ui-kit/fieldRegistry.ts` : registre déclaratif unique `FieldRegistry` implémentant `FieldRegistryContract` (`src/contracts/plugins.ts`) pour les `15` `FieldType` de `src/contracts/extensibility.ts` avec rendu et formatage unifiés (`form | badge | cell | filter`).
3. `src/ui-kit/actionBar.ts` : primitive `ActionBar` gérant à la fois les barres d'outils souples (`flex-wrap`) et la **barre unique fixe sous l'en-tête** (`activeRecordId` distinct de `expandedIds`, préservation totale de `selectedIds` avec bouton `[ ← Sélection (N) ]`, exposition dynamique `--cami-active-bar-height`, masquage strict des actions d'écriture en `readOnly`).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§1.3, §2.5, §2.6, §3.3, §5.1 « Barre d'action unique fixe sous l'en-tête »).
▸ Lire `/src/contracts/extensibility.ts` (`FieldType`, `FieldDefinition`, `FieldOptionItem`), `/src/contracts/plugins.ts` (`FieldRegistryContract`, `FieldRendererDescriptor`, `FieldRenderMode`) et `/src/contracts/core.ts` (`ButtonLabelMode`).
▸ Lire `/src/ui-kit/button.ts` et `/src/i18n/i18n.ts`.

FICHIERS À CRÉER / MODIFIER
1. CRÉER `src/ui-kit/field.ts` (`<= 280` lignes) :
   • Supporte les contrôles natifs : `'text' | 'textarea' | 'number' | 'date' | 'time' | 'select' | 'checkbox' | 'switch'`.
   • Génère un `id` déterministe/unique reliant `<label for="...">` au contrôle, marqueur requis discret (`aria-hidden="true"` + attribut `required`), texte d'aide (`helpText`), et zone d'erreur dynamique (`setError(message | null)` posant/retirant `aria-invalid="true"` et `aria-describedby`).
   • Pour `'switch'`, utilise un `<input type="checkbox" role="switch">` accessible clavier et tactile (`>= 44×44 px` via CSS).
   • Expose `{ element, control, getValue(), setValue(v), setError(msg), setDisabled(v), mount(container), unmount() }`.
2. CRÉER `src/ui-kit/fieldRegistry.ts` (`<= 340` lignes) :
   • Implémente `FieldRegistryContract<HTMLElement>` avec `createDefaultFieldRegistry(i18nService?: I18nContract)`.
   • Enregistre dès le Socle les descripteurs des **15 `FieldType`** : `'text'`, `'long_text'`, `'number'`, `'money_cents'`, `'date'`, `'datetime'`, `'boolean'`, `'select'`, `'multi_select'`, `'media'`, `'sensor_measure'`, `'relation'`, `'lookup'`, `'rollup'`, `'formula'`.
   • Formatage lisible sans erreur :
     - `'money_cents'` : utilise `i18nService.formatCurrencyCents(value)` (centimes entiers exacts) ;
     - `'date'` / `'datetime'` : `i18nService.formatDate(value)` ;
     - `'select'` / `'multi_select'` : résout les options par `customLabel` (jamais traduit) ou `labelKey` ;
     - `'lookup'`, `'rollup'`, `'formula'` : rendu lecture seule propre (`mode === 'form'` affiche une valeur calculée non éditable, jamais un champ trompeur) ;
     - Valeur `null` / `undefined` / `''` : retourne `'—'` en `'cell'`, chaîne vide en `'form'`.
3. CRÉER `src/ui-kit/actionBar.ts` (`<= 340` lignes) :
   • Gère les deux modes normalisés :
     - `createToolbarActionBar(props)` : barre horizontale souple (`flex-wrap`, zéro débordement mobile, respecte `ButtonLabelMode`, retire du DOM toute action marquée `requiresWrite: true` lorsque `readOnly: true`).
     - `createFixedContextActionBar(props)` : **barre unique fixe sous l'en-tête** (`class="cami-action-bar cami-action-bar--fixed"`, jamais deux barres empilées).
   • Machine d'état stricte (`FixedBarState`) conforme à `REGLES_UI.md §5.1` :
     - Distingue **`expandedIds: ReadonlySet<string>`** (pliage/dépliage libre), **`activeRecordId: string | null`** (0 ou 1 élément actif) et **`selectedIds: ReadonlySet<string>`** (multi-sélection **jamais réinitialisée** par un dépliage, une activation ou une fermeture `×`).
     - Si `activeRecordId !== null` : affiche la cible active, le bouton `×` (désactive uniquement `activeRecordId` sans replier ni vider `selectedIds`), les actions individuelles (masquées en `readOnly` sauf consultation/export), **et à gauche `[ ← Sélection (N) ]` dès que `selectedIds.size > 0`** (cliquer ce bouton libère `activeRecordId` pour revenir immédiatement à la barre multi-sélection).
     - Sinon si `selectedIds.size > 0` : affiche la barre multi-sélection (`N élément(s) sélectionné(s)`, actions de lot respectant `readOnly`, bouton vider sélection `×`).
     - Sinon : barre masquée (aucun nœud encombrant, `--cami-active-bar-height: 0px`).
     - Met à jour automatiquement la variable CSS `--cami-active-bar-height` sur `documentElement.style` (`'0px'` quand masquée, `'52px'` ou hauteur mesurée quand visible).
     - Bouton Corbeille exclusivement via `createTrashIconSvg()` (zéro `🗑️`).
4. CRÉER `src/__tests__/fieldAndActionBar.test.ts` :
   • Tester `Field` (association `label[for]`/`id`, `switch`, `select`, `setError` posant `aria-invalid="true"` et `aria-describedby`, nettoyage au `unmount()`).
   • Tester `FieldRegistry` (présence des 15 `FieldType`, formatage `money_cents`, `select` avec `customLabel` intact, `lookup`/`formula` lecture seule, valeurs nulles).
   • Tester `ActionBar` fixe :
     - Déplier un élément pendant une sélection de `3` éléments ➔ bascule sur actions individuelles + affiche `[ ← Sélection (3) ]` SANS perdre `selectedIds`.
     - Cliquer `[ ← Sélection (3) ]` ou `×` ➔ revient à la barre multi-sélection avec les `3` éléments intacts et sans replier `expandedIds`.
     - Mode `readOnly: true` ➔ zéro contrôle d'écriture (`Modifier`, `+ Sous-élément`, `Dupliquer`, `Supprimer`) présent dans le DOM.
     - Vérifier mise à jour de `--cami-active-bar-height` et absence d'emoji `🗑️`.
5. MODIFIER `package.json` via `replace_file_content` : ajouter `src/__tests__/fieldAndActionBar.test.ts` aux scripts `"test:ui"` et `"test"`.

CAS LIMITES À VÉRIFIER
• Ré-enregistrement d'un descripteur dans `FieldRegistry` : remplace proprement sans doublon dans `listAll()`.
• `selectedIds` contient l'élément actif lui-même : le compteur `[ ← Sélection (N) ]` reste exact.
• Touche `Échap` quand la barre d'élément actif est affichée (hors modale ouverte) : libère uniquement `activeRecordId`.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] `src/ui-kit/field.ts`, `fieldRegistry.ts` (15 types) et `actionBar.ts` (barre fixe unique) sont complets et typés strictement.
- [ ] La préservation de `selectedIds` avec `[ ← Sélection (N) ]` et le retrait DOM des contrôles d'écriture en `readOnly` sont couverts par tests.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 % ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠7 ⁠Prompt 7 : Lot 3.2.7 — Pile Multi-Modales `NavigationOverlayStack` (`5C`), `Modal` (`dirty` + `Ctrl+S`) & `ConfirmDialog` (`src/ui-kit/`) [Neon] — ⏳ Prochain prompt (Nouveau chat vierge obligatoire)

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/ui-kit/ (3 modules critiques TS DOM pur + 1 fichier de tests)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Construire le socle complet de gestion des superpositions interactives en TypeScript pur + DOM natif :
1. `src/ui-kit/modalStack.ts` : pile unique partagée `NavigationOverlayStack` reliant `ModalStack`, le Menu `☰` et les tiroirs au geste/bouton **Retour mobile/Android (`5C`)** via `history.pushState`/`popstate` (sans altérer l'URL visible, avec garde anti-boucle), empilement dynamique `z-index = 400 + index * 10`, `FocusTrap` clavier (`Tab` / `Shift+Tab`), restauration du focus déclencheur, `Échap` sur sommet uniquement, blocage du scroll arrière-plan et raccourci clavier `Ctrl+S` / `Cmd+S` sur modale formulaire active.
2. `src/ui-kit/modal.ts` : primitive `Modal` normalisée avec badge de portée ou tampon Carnet (`Nouvel élément ▸ [Nom]`), croix `×` (`.btn-modal-close`, `>= 44×44 px`), fermeture `backdrop`, et garde-fou anti-perte sur formulaire modifié (`dirty`).
3. `src/ui-kit/confirmDialog.ts` : primitive `ConfirmDialog` pour confirmations simples et **doubles confirmations obligatoires**, proscrivant totalement `window.alert()`, `window.confirm()` et `window.open()`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§2.5 couches `z-index`, §2.6 `Modal`, §3.1, §3.2, §3.3 `Ctrl+S`/`Cmd+S`, §5.1 Retour Android `5C`).
▸ Lire `/src/contracts/core.ts` (`SettingsScopeId`), `/src/ui-kit/button.ts`, `/src/ui-kit/badge.ts`, `/src/i18n/i18n.ts`.

FICHIERS À CRÉER / MODIFIER
1. CRÉER `src/ui-kit/modalStack.ts` (`<= 340` lignes) :
   • Interface `OverlayEntry` : `id: string`, `kind: 'modal' | 'drawer' | 'popover'`, `container: HTMLElement`, `isFormModal?: boolean`, `isDirty?: () => boolean`, `onSaveShortcut?: () => void`, `onRequestClose: (reason: OverlayCloseReason) => void | Promise<void>`, `restoreFocusTo?: HTMLElement | null`.
   • `OverlayCloseReason = 'escape' | 'backdrop' | 'close_button' | 'history_back' | 'programmatic'`.
   • `createNavigationOverlayStack(options?: { win?: Window; doc?: Document; baseZIndex?: number })` + instance partagée `navigationOverlayStack` :
     - `push(entry)` : empile `entry`, attribue `z-index = 400 + modalIndex * 10` (ou `200` pour `drawer` tant qu'aucune modale n'est au-dessus), appelle `history.pushState({ camiOverlayId: entry.id }, '')` sans modifier l'URL, verrouille le scroll du `body` (`data-overlay-open="true"`), place le focus sur le premier élément focalisable du conteneur, et notifie les abonnés (`subscribe(fn)` utile notamment pour différer le bandeau MAJ PWA tant qu'une modale de saisie est ouverte).
     - `pop(entryId, reason)` : retire la couche, déclenche un `history.back()` synchronisé protégé par un drapeau anti-boucle (`ignoringNextPopState`) uniquement si la fermeture ne provient pas déjà d'un `popstate`, restaure le focus déclencheur si la pile redevient vide (ou vers le nouveau sommet), et déverrouille le scroll arrière-plan.
     - Gestion `popstate` (Retour Android `5C`) : dépile **uniquement** le sommet de pile via `top.onRequestClose('history_back')` ; si le sommet refuse la fermeture (ex. formulaire `dirty` annulé par l'utilisateur dans `ConfirmDialog`), ré-empile l'état `history.pushState` pour ne pas quitter l'application.
     - Gestion clavier globale sur `document` :
       * `Escape` : appelle `top.onRequestClose('escape')` uniquement sur le sommet.
       * `Tab` / `Shift+Tab` : `FocusTrap` circulaire dans les éléments focalisables visibles du sommet de pile.
       * `Ctrl+S` / `Cmd+S` (`(e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's'`) : si le sommet possède `onSaveShortcut`, appelle `e.preventDefault()` et déclenche `onSaveShortcut()`.
     - Expose `hasOpenFormModal(): boolean`, `getDepth(): number`, `getTop(): OverlayEntry | null`, `dispose(): void`.
2. CRÉER `src/ui-kit/modal.ts` (`<= 300` lignes) :
   • `ModalProps` : `id?: string`, `title: string`, `scopeBadge?: { scope: SettingsScopeId; carnetName?: string }`, `contextStamp?: string` (ex. `Nouvel élément ▸ Mon Carnet`), `content: HTMLElement`, `footer?: HTMLElement`, `isFormModal?: boolean`, `isDirty?: () => boolean`, `closeOnBackdrop?: boolean` (défaut `true`), `onSaveShortcut?: () => void`, `onConfirmDiscard?: () => Promise<boolean>` (branché par défaut sur `openConfirmDialog` de `confirmDialog.ts`), `onClose?: (reason: OverlayCloseReason) => void`, `stack?: NavigationOverlayStack`.
   • Construit `<div class="cami-modal-backdrop"><div class="cami-modal" role="dialog" aria-modal="true" aria-labelledby="...">` contenant l'en-tête normalisé (badge `scope` ou tampon contexte + titre + bouton `.btn-modal-close` `×` avec `aria-label="Fermer"`), le corps scrollable et le pied optionnel.
   • **Garde-fou `dirty` :** sur toute tentative de fermeture (`close_button`, `escape`, `backdrop`, `history_back`), si `isDirty?.()` vaut `true`, ouvre la sous-modale interne `ConfirmDialog` (*« Des modifications ne sont pas enregistrées. Quitter quand même ? »*) **au-dessus** de la modale (`z-index = 410`). Si l'utilisateur annule, la modale formulaire reste ouverte intacte ; s'il confirme, la modale se ferme proprement.
   • Expose `{ open(), close(reason?), setDirty(v), setTitle(t), element, bodyElement }`.
3. CRÉER `src/ui-kit/confirmDialog.ts` (`<= 240` lignes) :
   • **Interdiction absolue** de `window.alert`, `window.confirm`, `window.open`.
   • `openConfirmDialog(options)` retournant `Promise<boolean>` :
     - Mode simple (`doubleConfirm?: false`) : titre, message pédagogique, bouton Annuler (`neutral`), bouton Confirmer (`primary` ou `danger` si `destructive: true`), croix `×` (= `false`), `Échap` (= `false`).
     - Mode **double confirmation obligatoire** (`doubleConfirm: true`) : étape 1 explique les conséquences irréversibles, puis active une case explicite (*« Je comprends que cette action est définitive »*) OU une étape 2 explicite avant que le bouton de confirmation destructive ne devienne cliquable (sans jamais recourir à un faux bouton grisé permanent : l'étape 1 affiche `[ Continuer… ]` qui révèle l'étape 2 `[ Confirmer définitivement ]`).
4. CRÉER `src/__tests__/modalAndConfirm.test.ts` :
   • Tester l'empilement de 2 modales (`z-index` `400` puis `410`), fermeture `Échap` dépile uniquement le sommet (`410`) en laissant la modale `400` intacte.
   • Tester le Retour Android `5C` (`popstate` simulé sur `window`) : ferme le sommet sans boucle infinie.
   • Tester le garde-fou `dirty` : tentative de fermeture par `×`, `Échap` ou `popstate` ouvre `ConfirmDialog` au-dessus ; annuler garde la modale ouverte (et ré-empile l'état historique si `popstate`) ; confirmer ferme proprement.
   • Tester `Ctrl+S` / `Cmd+S` : appelle `preventDefault()` et invoque `onSaveShortcut()` uniquement sur la modale formulaire active.
   • Tester `FocusTrap` (`Tab` / `Shift+Tab` cyclique) et restauration du focus au bouton déclencheur.
   • Tester `ConfirmDialog` en mode simple et en mode **double confirmation** (impossible de valider en 1 clic).
5. MODIFIER `package.json` via `replace_file_content` : ajouter `src/__tests__/modalAndConfirm.test.ts` aux scripts `"test:ui"` et `"test"`.

CAS LIMITES À VÉRIFIER
• Appel concurrent à `close()` pendant que la sous-modale `dirty` est déjà ouverte : garde anti-réentrance empêchant d'empiler 2 `ConfirmDialog` identiques.
• `hasOpenFormModal()` repasse immédiatement à `false` dès que la dernière modale formulaire se ferme.
• `dispose()` sur `NavigationOverlayStack` retire tous les écouteurs `keydown` et `popstate` (zéro fuite mémoire entre tests).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] `NavigationOverlayStack` gère `5C` (`pushState`/`popstate` anti-boucle), `z-index = 400 + index * 10`, `FocusTrap`, `Échap` et `Ctrl+S`/`Cmd+S`.
- [ ] `Modal` intègre croix `×`, badge portée/tampon Carnet et garde-fou `dirty` via `ConfirmDialog`.
- [ ] `ConfirmDialog` couvre confirmation simple et double confirmation sans aucun `window.alert`/`confirm`/`open`.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 % ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠8 ⁠Prompt 8 : Lot 3.2.8 — `NotificationStack` (4 Niveaux `4B`), `progress-feedback` (`10ᵉ` Brique `60 fps`), Bandeaux Permanents & 3 Écrans OPFS (`src/ui-kit/`) [Neon]

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : src/ui-kit/ (3 modules critiques TS DOM pur + 1 fichier de tests)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter l'ensemble des composants de retour utilisateur et de résilience système de la Tranche `3.2` :
1. `src/ui-kit/notifications.ts` : `NotificationStack` à **4 niveaux stricts** (`info` `4 s`, `undo` `6 s` avec pause au survol/focus, `blocked` `4B` persistant `×`/raccourci + déduplication + encart formulaire `.cami-callout-explain`, `critical` persistant `×`).
2. `src/ui-kit/progressFeedback.ts` : composant UI officiel de la **10ᵉ brique socle obligatoire `progress-feedback`** (seuil anti-clignotement **`250 ms`**, lisseur monotone `requestAnimationFrame` `60 fps` GPU-only `scaleX`/`translateX`, maintien bref ~`250 ms` à `100 %`, transition fluide `indeterminate ➔ determinate`, 2 présentations `thin_bar` et `panel` annulable, WCAG complet + `prefers-reduced-motion`).
3. `src/ui-kit/bannersAndOpfsScreens.ts` : les **3 bandeaux permanents hiérarchisés** (`1 > 2 > 3` avec report automatique MAJ PWA si modale formulaire ouverte), les **3 écrans pédagogiques de refus `OPFS`** (distinguant *Bloc A fenêtre privée* et *Bloc B historique/données de sites bloquées* par navigateur) et le composant `EmptyState`.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§3.4, §5.4) et `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md` (§12.4 écrans OPFS).
▸ Lire `/src/contracts/commands.ts` (`UiNotification`, `UiNotificationLevel`, `PermanentBannerState`, `PermanentBannerKind`, `ProgressEvent`, `ProgressBusContract`) et `/src/contracts/workers.ts` (`OpfsBlockedCause`).
▸ Lire `/src/ui-kit/button.ts` et `/src/i18n/i18n.ts`.

FICHIERS À CRÉER / MODIFIER
1. CRÉER `src/ui-kit/notifications.ts` (`<= 320` lignes) :
   • `createNotificationStack(options?: { i18n?: I18nContract; onAction?: (actionId: string, notif: UiNotification) => void })` :
     - Niveau `'info'` : `role="status"`, `aria-live="polite"`, auto-fermeture `4 000 ms` par défaut + croix `×`.
     - Niveau `'undo'` : `role="status"`, `aria-live="polite"`, auto-fermeture `6 000 ms` par défaut + bouton `[ Annuler ]` ; **minuterie mise en pause automatiquement** sur `mouseenter` / `focusin` et reprise sur `mouseleave` / `focusout`.
     - Niveau `'blocked'` (`Option 4B`) : `role="status"`, `aria-live="polite"`, bordure avertissement (classe CSS `.cami-toast--blocked`), affiche les 2 lignes courtes (**Pourquoi** via `whyKey` + **Comment débloquer** via `howToUnblockKey`) et bouton raccourci optionnel (`actionLabelKey` / `onActionId`) ; **strictement persistant** (`persistent: true`, zéro timer auto-fermant) jusqu'à clic sur `×` ou sur le bouton raccourci ; **dédupliqué** via `dedupeKey` (un reclic met à jour/focus l'entrée existante au lieu d'empiler des doublons).
     - Niveau `'critical'` : `role="alert"`, `aria-live="assertive"`, couche `--cami-z-critical-alert`, **strictement persistant** jusqu'à fermeture manuelle `×`.
     - Expose `{ element, mount(container), unmount(), push(notif), dismiss(id), clearAll(), getActive() }` (nettoie tous les timers au `unmount()`).
   • Exporter aussi `createExplainCallout(options: { whyText: string; howToUnblockText: string; actionLabel?: string; onAction?: () => void })` rendant l'encart calme `.cami-callout-explain` pour les formulaires et modales (`REGLES_UI.md §3.4`).
2. CRÉER `src/ui-kit/progressFeedback.ts` (`<= 360` lignes) :
   • Constantes normatives : `PROGRESS_ANTI_FLICKER_MS = 250`, `PROGRESS_DONE_HOLD_MS = 250`.
   • `createProgressFeedback(options?: { i18n?: I18nContract; onCancel?: (operationId: string) => void; win?: Window; now?: () => number })` :
     - Peut être piloté directement via `updateOperations(events: readonly ProgressEvent[])` ou raccordé à un `ProgressBusContract` via `attachBus(bus)`.
     - **Anti-clignotement `250 ms` :** une opération terminée en `< 250 ms` ne s'affiche jamais dans le DOM (aucun flash visuel).
     - **Lisseur monotone `rAF` `60 fps` :** pour toute opération `'determinate'`, interpole en douceur la valeur affichée vers `targetPercent` sans jamais régresser (`displayedPercent >= previousDisplayedPercent`), applique exclusivement `style.setProperty('--cami-progress-ratio', String(ratio))` (consommé par `transform: scaleX(var(--cami-progress-ratio))` dans `base.css`, **GPU-only**), puis maintient `100 %` pendant `~250 ms` à réception de `done: true` avant disparition propre.
     - **Phase `'indeterminate'` ➔ `'determinate'` :** en mode `'indeterminate'`, affiche la classe de flux continu fluide **sans pourcentage factice** (et sans `aria-valuenow`), puis bascule proprement en mode mesuré dès qu'un `percent` réel arrive.
     - **2 présentations :** `'thin_bar'` (barre fine non bloquante sous l'en-tête) et `'panel'` (panneau dédié avec libellé clair traduit, pourcentage entier arrondi et bouton `[ Annuler ]` affiché uniquement si `cancellable: true`).
     - **WCAG complet :** `role="progressbar"`, `aria-valuemin="0"`, `aria-valuemax="100"`, `aria-valuenow` (en mode `determinate`), `aria-live="polite"`, respect automatique de `prefers-reduced-motion`.
     - Expose `{ element, mount(container), unmount(), updateOperations(events), attachBus(bus) }` annulant tout timer/`rAF` au `unmount()`.
3. CRÉER `src/ui-kit/bannersAndOpfsScreens.ts` (`<= 340` lignes) :
   • `createPermanentBannerStack(options: { i18n?: I18nContract; isFormModalOpen?: () => boolean; onTakeoverTab?: () => void; onReloadPwa?: () => void; onViewOffer?: () => void })` :
     - Trie strictement par `priority` (`1` `multi_tab_standby` ➔ `2` `pwa_update_ready` ➔ `3` `entitlement_readonly`).
     - Diffère automatiquement l'affichage de `pwa_update_ready` tant que `deferredWhileModalOpen` est vrai ou `isFormModalOpen?.()` retourne `true` ; le réaffiche immédiatement lors d'un appel `refresh()`.
     - N'injecte **strictement aucun nœud DOM** pour `entitlement_readonly` tant que `visible !== true` (zéro bandeau factice avant `E.8`).
     - Met à jour `--cami-banner-height` sur `documentElement.style` (`'0px'` si aucun bandeau visible).
   • `detectBrowserFamily(userAgent: string): 'firefox' | 'safari' | 'chromium' | 'other'` (fonction pure testable).
   • `createOpfsBlockedScreen(options: { cause: OpfsBlockedCause; userAgent?: string; i18n?: I18nContract; onRetry: () => void })` :
     - Rend les 3 écrans pédagogiques exacts :
       1. `'insecure_context'` (`http://` non sécurisé ➔ ouvrir en `https://` ou `http://localhost`),
       2. `'unsupported_browser'` (navigateur trop ancien sans `OPFS` ➔ mettre à jour vers une version récente),
       3. `'storage_refused'` : affiche distinctement **Bloc A (Fenêtre de navigation privée)** ET **Bloc B (Historique désactivé / données de sites bloquées)** avec les étapes adaptées au navigateur détecté (`Firefox`, `Chrome / Edge / Brave`, `Safari`) + bouton **`[ Réessayer après réglage ]`**.
   • `createEmptyState(options: { title: string; description?: string; iconId?: string; actionLabel?: string; readOnly?: boolean; onAction?: () => void })` : masque strictement le bouton d'action d'écriture lorsque `readOnly: true` (`REGLES_UI.md §1.3 & §5.4`).
4. CRÉER `src/__tests__/feedbackAndBanners.test.ts` :
   • Tester les 4 niveaux de `NotificationStack` : auto-dismiss `info`/`undo`, pause minuterie `undo` au survol/focus, persistance + déduplication `blocked` (`4B`) et `critical`, encart `.cami-callout-explain`.
   • Tester `ProgressFeedback` : opération `< 250 ms` invisible (0 flash), opération `>= 250 ms` affichée, lisseur monotone ne régressant jamais (ex. `60 %` puis `45 %` reste `>= 60 %`), transition `indeterminate ➔ determinate`, maintien `~250 ms` à `100 %`, bouton `[ Annuler ]` appelant `onCancel` uniquement si `cancellable: true`, attributs ARIA `progressbar`.
   • Tester `PermanentBannerStack` : ordre `1 > 2 > 3`, report de `pwa_update_ready` quand `isFormModalOpen() === true`, absence totale de `entitlement_readonly` quand `visible: false`.
   • Tester les 3 écrans `OPFS` (dont Bloc A + Bloc B + instructions Firefox/Chromium/Safari + clic `[ Réessayer après réglage ]`) et `EmptyState` en `readOnly`.
5. MODIFIER `package.json` via `replace_file_content` : ajouter `src/__tests__/feedbackAndBanners.test.ts` aux scripts `"test:ui"` et `"test"`.

CAS LIMITES À VÉRIFIER
• Deux opérations simultanées sur `ProgressFeedback` (`thin_bar` + `panel`) : affichées proprement sans se masquer mutuellement.
• `NotificationStack` : `unmount()` annule tous les `setTimeout` en attente pour éviter toute fuite Node dans `tsx --test`.
• Aucune couleur codée en dur dans les 3 fichiers (`architectureGuard.test.ts`).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] `NotificationStack` (4 niveaux dont `4B` persistant + `.cami-callout-explain`), `ProgressFeedback` (250 ms, monotone `rAF`, 2 modes, WCAG) et `bannersAndOpfsScreens` (3 bandeaux + 3 écrans OPFS + `EmptyState`) implémentés et testés.
- [ ] Aucun timer pendant non nettoyé au `unmount()` ; zéro couleur codée en dur hors `src/theme/`.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 % ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠9 ⁠Prompt 9 : Lot 3.2.9a — Navigation Socle : En-Tête `Option M1`, Menu Principal `☰` (`5` Clics Mode Dev) & Écran `First-Run` (`src/ui-kit/`) [Hydrogen]

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge)
COMPARTIMENT DAG : src/ui-kit/ (3 composants de coquille TS DOM pur + 1 fichier de tests)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Construire les 3 composants de navigation et d'accueil de la coquille applicative réelle :
1. `src/ui-kit/headerOptionM1.ts` : En-tête adaptatif `Option M1` (`1` ligne PC / `<= 2` lignes smartphone, zéro 5 lignes pliables ni DnD v1), Cartouche sélecteur rapide `5A` (catégories pliables `A1`/`B1`), mention `Lecture seule`, badge partage masqué en solo, pastille sécurité `Option H1` 4 états, découplage strict `#btn-header-auth` / `#header-sync-badge`, barre d'outils repliable `3–5` actions + débordement intelligent `…` mobile + bouton Corbeille `.trash-icon-svg`.
2. `src/ui-kit/mainMenuDrawer.ts` : Tiroir latéral gauche Menu Principal `☰` raccordé à `NavigationOverlayStack` (`5C`), contenu exact à 6 entrées sans le mot « Santé », lien Guide `<a target="_blank" rel="noopener noreferrer">`, et raccourci discret **`5` clics rapides sur la version ➔ Mode Développeur**.
3. `src/ui-kit/firstRunScreen.ts` : Écran d'Accueil premier lancement (`First-Run`) avec logo `#brand-logo`, version, message gratuit à vie hors-ligne, 2 actions majeures, lien Guide v2 et conseil court d'installation masqué en mode `standalone`/natif.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§1.3, §1.4, §1.5, §5.1, §5.2, §5.3).
▸ Lire `/src/contracts/core.ts` (`ButtonLabelMode`, `CarnetToneId`, `CarnetVisibility`, `HeaderSecurityState`), `/src/contracts/extensibility.ts` (`UserMenuPreferences`), `/src/contracts/workers.ts` (`DeltaSyncStatus`).
▸ Lire `/src/theme/icons.ts`, `/src/ui-kit/button.ts`, `/src/ui-kit/badge.ts`, `/src/ui-kit/modalStack.ts`.

FICHIERS À CRÉER / MODIFIER
1. CRÉER `src/ui-kit/headerOptionM1.ts` (`<= 420` lignes) :
   • Structure exacte en max 2 barres propres (`--cami-z-header`) :
     - **Barre 1 (En-tête principal) :**
       * À gauche : logo `#brand-logo` (`createBrandLogoSvg()`), bouton Menu Principal `☰` (`onOpenMenu`), **Cartouche cliquable du Carnet actif (`Option 5A`)** portant `data-carnet-tone`, icône Clay 3D et nom du Carnet actif (ou libellé d'accueil sobre si aucun Carnet encore créé).
       * Dans/près du Cartouche :
         - Mention discrète `Lecture seule` si `activeCarnet.readOnly === true` ;
         - Badge de partage (`Privé`/`Partagé`/`Public`) **strictement absent du DOM en mode solo (`multiUserEnabled !== true`)** ;
         - **Pastille compacte cliquable `Option H1` (`HeaderSecurityState`)** : 4 états exacts (`unsecured`, `locked_unencrypted`, `carnet_encrypted`, `all_encrypted`). Si `securityState === 'unsecured'` et `showUnsecuredBadge === false`, retirer proprement la pastille du DOM. Au clic, ouvre un mini-panneau détaillé affichant l'explication de l'état + action directe `Verrouiller maintenant` / `Configurer la sécurité…` (selon capacités actives).
         - Au clic sur le Cartouche : ouvre un **sélecteur rapide léger (`5A`)** (raccordé à `NavigationOverlayStack`) affichant les Carnets en **liste plate** si `carnets.length <= 3` ou aucune catégorie définie, sinon en **sections pliables/dépliables par catégorie + *Sans catégorie*** (`Option A1`/`B1`), complété de `[ + Nouveau Carnet ]` (si `canCreateCarnet` et non `readOnly`) et `[ Réglages de ce Carnet ]` (masqué si `readOnly` ou aucun Carnet actif), doublé sur PC/tablette d'un bouton engrenage dédié.
       * À droite : **découplage strict** entre `#btn-header-auth` (avec bouton discret `Reconnecter Drive` lorsque `syncStatus.needsReconnectDrive === true`) et `#header-sync-badge` (état de synchronisation).
     - **Barre 2 (Barre d'outils de vue repliable, affichée uniquement lorsqu'un Carnet est ouvert ou si explicitement activée) :**
       * Respecte `UserMenuPreferences` (`actionOrder` / `pinnedActionIds`), tout en verrouillant toujours visibles les boutons système essentiels (`+ Nouvel élément` sauf `readOnly`, `Affichage & Filtres`, `Outils`, et bouton Corbeille `.trash-icon-svg` avec compteur sauf `readOnly`).
       * **Débordement intelligent petit écran (`maxVisibleToolbarActions` ex. `<= 4` sur `<= 640 px`) :** bascule les boutons excédentaires dans un menu de débordement `…` **sans jamais muter ni écraser `menuPrefs`**.
       * Respecte `buttonLabelMode` (`'icon_text'` défaut, `'icon_only'`, `'text_only'`).
       * Met à jour `--cami-header-total-height` sur `documentElement.style`.
2. CRÉER `src/ui-kit/mainMenuDrawer.ts` (`<= 240` lignes) :
   • Tiroir latéral gauche (`role="navigation"`, `aria-label="Menu principal"`, `--cami-z-drawer`), bouton fermeture croix `×` (`>= 44×44 px`), enregistré dans `NavigationOverlayStack` (`kind: 'drawer'`) pour supporter `Échap`, clic backdrop et **Retour Android `5C`**.
   • **Contenu exact (`REGLES_UI.md §5.1`, zéro bouton grisé, zéro mot « Santé ») :**
     1. *Mes Carnets* (`onOpenCarnets`),
     2. Section *Réglages* :
        - *Préférences générales & Synchro* (`onOpenModalGlobal`),
        - *Réglages de cet appareil & Diagnostic* (`onOpenModalDevice`),
        - *Référentiels partagés* (`onOpenModalShared`),
     3. Section *Sauvegarde & Aide* :
        - *Sauvegarder / Restaurer (`.zip`)* (`onOpenBackupZip`),
        - *Guide de démarrage ↗* : véritable balise **`<a href="./docs/mode-d-emploi.html" target="_blank" rel="noopener noreferrer">`** (strictement zéro `window.open()`).
     4. Pied de menu : bouton/zone discrète `Cami le Carmalin · v<appVersion>`. **Raccourci Mode Développeur :** `5` clics rapides (fenêtre `<= 2 500 ms`, compteur remis à zéro au-delà ou après déclenchement) invoquent `onToggleDevMode(!currentDevMode)`.
3. CRÉER `src/ui-kit/firstRunScreen.ts` (`<= 220` lignes) :
   • Carte centrale bienveillante et aérée (`class="cami-first-run"`) :
     - Logo `#brand-logo` (ou symbole marque), titre `Cami le Carmalin`, badge `v<appVersion>`, texte d'accueil rappelant la gratuité à vie (sans publicité, sans compte imposé) et le fonctionnement 100 % hors réseau.
     - **2 boutons d'action majeurs :** `[ + Créer mon premier Carnet ]` (`primary`) et `[ Importer une sauvegarde v1 ou externe ]` (`neutral`).
     - Lien discret vers le Guide de démarrage `<a href="./docs/mode-d-emploi.html" target="_blank" rel="noopener noreferrer">`.
     - **Conseil court d'installation navigateur :** affiché **uniquement** si l'application n'est PAS en mode installé (`!isStandaloneMode()` détecté via `matchMedia('(display-mode: standalone)')` / `navigator.standalone` / option injectable `isStandalone`). Si un événement `beforeinstallprompt` est fourni, affiche le petit bouton `[ Installer ]` ; si iOS détecté (`isIosSafari`), affiche la mention courte *« Partager ➔ Sur l'écran d'accueil »*.
4. CRÉER `src/__tests__/navigationShell.test.ts` :
   • Tester `headerOptionM1` : découplage `#btn-header-auth` (et apparition `Reconnecter Drive` quand `needsReconnectDrive: true`) vs `#header-sync-badge` ; badge partage absent en solo / présent en multi-utilisateurs ; pastille `Option H1` 4 états + masquage `unsecured` si `showUnsecuredBadge: false` ; sélecteur `5A` liste plate (`<= 3` Carnets) vs sections pliables (`> 3` Carnets avec catégories) ; retrait complet des boutons d'écriture en `readOnly` ; débordement `…` sans mutation de `menuPrefs` ; zéro emoji `🗑️`.
   • Tester `mainMenuDrawer` : présence des 6 entrées exactes, absence stricte du mot « Santé », `<a target="_blank" rel="noopener noreferrer">` pour le Guide, fermeture par Retour Android (`popstate`), et basculement Mode Développeur exactement au **5ᵉ clic rapide** (4 clics ne déclenchent rien ; 5 clics espacés de `> 2 500 ms` ne déclenchent rien).
   • Tester `firstRunScreen` : visibilité du conseil d'installation hors `standalone`, masquage strict quand `isStandalone: true`, présence du bouton `[ Installer ]` quand `canPromptInstall: true`, et lien `<a href="./docs/mode-d-emploi.html" target="_blank" rel="noopener noreferrer">`.
5. MODIFIER `package.json` via `replace_file_content` : ajouter `src/__tests__/navigationShell.test.ts` aux scripts `"test:ui"` et `"test"`.

CAS LIMITES À VÉRIFIER
• Aucun Carnet actif (premier lancement) : l'en-tête s'affiche proprement sans crash, sans engrenage Modale 3 ni barre d'outils métier factice.
• Deux `#brand-logo` ne doivent jamais coexister avec le même `id="brand-logo"` dans le même document : utiliser `id="brand-logo"` dans l'en-tête principal et `class="cami-first-run-logo"` (référençant `#cami-ico-brand-logo`) sur l'écran `First-Run`.
• Zéro `window.open()`, zéro couleur codée en dur hors `src/theme/`.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] `headerOptionM1.ts`, `mainMenuDrawer.ts` et `firstRunScreen.ts` respectent intégralement `REGLES_UI.md §5.1–§5.3`.
- [ ] Mode Développeur `5` clics rapides, pastille `H1`, sélecteur `5A`, absence du mot « Santé » et masquage du conseil d'installation en `standalone` sont validés par tests.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 % ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠10 ⁠Prompt 10 : Lot 3.2.9b — Panneau Agrandissement Dissocié/Pincement `P1` & Les 4 Modales de Paramètres et Référentiels par Portée (`src/ui-kit/`) [Hydrogen]

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Hydrogen (Nouveau chat vierge)
COMPARTIMENT DAG : src/ui-kit/ (3 modules TS DOM pur + 1 fichier de tests)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Implémenter le panneau unifié d'agrandissement dissocié + pincement tactile `P1` et les **4 Modales autonomes de paramètres et référentiels par portée** (`REGLES_UI.md §6.1–§6.2`), avec respect absolu de la règle anti-contrôles factices (aucun sélecteur de langue tant que seul `fr` est livré, aucun interrupteur Mode Expert, aucune section Offre/Licence, aucun 3ᵉ onglet Ressources partagées avant leurs jalons respectifs).

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/regles-evolutions/REGLES_UI.md` (§1.3, §2.5, §4.2, §6.1, §6.2 tableau complet des 4 Modales).
▸ Lire `/src/contracts/core.ts` (`ThemeId`, `DensityId`, `ButtonLabelMode`, `CalendarHeightMode`, `CarnetToneId`, `SystemStatusCode`, `SettingsScopeId`), `/src/contracts/store.ts` (`DeviceZoomPrefs`, `LocalDeviceSettings`, `PhysicalPersonFacet`, `LegalEntityFacet`), `/src/contracts/extensibility.ts` (`UserProfile`, `UserMenuPreferences`), `/src/contracts/workers.ts` (`AnonymizedDiagnosticReport`), `/src/contracts/entitlements.ts` (`LicenseTier`).
▸ Lire `/src/theme/themeController.ts`, `/src/ui-kit/modal.ts`, `/src/ui-kit/confirmDialog.ts`, `/src/ui-kit/field.ts`, `/src/ui-kit/badge.ts`, `/src/i18n/i18n.ts`.

FICHIERS À CRÉER / MODIFIER
1. CRÉER `src/ui-kit/zoomPanelAndPinch.ts` (`<= 280` lignes) :
   • `createZoomControlPanel(options: { initialPrefs: DeviceZoomPrefs; onChange: (prefs: DeviceZoomPrefs) => void; doc?: Document; i18n?: I18nContract })` :
     - Panneau unique réutilisable dans la Modale 2 ET dans le futur tiroir `Affichage & Filtres`.
     - Deux lignes dissociées : **Données métier (`50 %–200 %`)** et **Interface système (`75 %–150 %`)**, chacune dotée de boutons **`-` / `+` (pas de `5 %`)** ET d'un **champ de saisie directe en `%`** (clampé proprement à la validation).
     - Bouton **`[ Réinitialiser 100 % ]`** + case à cocher/switch **« Pincement à deux doigts sur les données »** (`pinchEnabled`).
     - Raccourci clavier PC **`Ctrl+0` / `Cmd+0`** (`attachZoomKeyboardShortcut(doc, onReset)` avec `cleanup()`).
   • `attachDataPinchZoom(options: { target: HTMLElement; getPrefs: () => DeviceZoomPrefs; onChange: (next: DeviceZoomPrefs) => void; doc?: Document })` :
     - Intercepte uniquement les gestes à **2 doigts** (`touches.length === 2`) lorsque `getPrefs().pinchEnabled === true`, ajuste **exclusivement `dataScalePct`** (jamais `uiScalePct`), affiche une **pastille `%` éphémère** (`.cami-zoom-pinch-pill`) pendant le geste, laisse intact le défilement à 1 doigt, et expose `detach()`.
2. CRÉER `src/ui-kit/modalsGlobalAndDevice.ts` (`<= 420` lignes) :
   • `openGlobalSettingsModal(options)` — **Modale 1 : Préférences générales & Synchronisation** (badge `scope: 'global'` = *Synchronisé sur tous vos appareils*, garde-fou `dirty` + `Ctrl+S`) :
     - Section *Mon profil utilisateur* (facultatif, jamais bloquant) : nom, e-mail principal, destination/e-mail calendrier `.ics` (pré-rempli depuis l'e-mail principal), préférence ouverture locale vs envoi.
     - Section *Apparence* : sélecteur des **4 thèmes officiels** (`dark`, `light`, `forest`, `leger`) avec **aperçu immédiat** (`applyTheme`) à la sélection.
     - Section *Personnalisation des menus (`Option M1`)* : pré-réglages (`Épuré`, `Complet`, `Personnalisé`), liste de réorganisation sécurisée par boutons **`↑` / `↓`**, marquage des boutons système verrouillés toujours visibles, et lien raccourci discret ouvrant le réglage des libellés de cet appareil (Modale 2).
     - Section *Dossier externe, Synchronisation & Sécurité* : `root_folder_name` (`'Cami-le-Carmalin'`), intervalle `DeltaSync`, rotation sauvegardes `.zip` (`max_local_backups`), délai verrouillage coffre, bouton `[ Sauvegarder / Restaurer (.zip) ]`.
     - **Invariants anti-éléments factices (`REGLES_UI.md §1.3 & §6.2`) :** strictement AUCUN sélecteur de langue (tant que `isLanguageSelectorVisible() === false`), AUCUN interrupteur « Mode Expert », AUCUNE section « Mon offre / Licence ».
   • `openDeviceSettingsModal(options)` — **Modale 2 : Réglages de cet appareil & Diagnostic** (badge `scope: 'device'` = *Propre à cet appareil uniquement*) :
     - Profil de densité (`compact` / `normal` / `comfort`, effet immédiat `applyDensity`).
     - Panneau unifié d'agrandissement dissocié (`createZoomControlPanel`).
     - Mode d'affichage des libellés de boutons (`Icône + Texte` défaut / `Icône seule` / `Texte seul`).
     - Option d'affichage de la pastille `🔓 Non sécurisé` (`showUnsecuredBadge`, `Option H1`).
     - Préférences locales Calendrier mensuel (`CalendarMonthDevicePrefs` : `adaptive_week` / `weighted_month` / `fixed`, plafond par case).
     - Interrupteur discret **Mode Développeur** (`devMode`, synchronisé avec les 5 clics du Menu `☰`) : lorsqu'actif, affiche le **simulateur d'étages** (`devTierSim`: `null | 'gratuit' | 'plus' | 'complet' | 'expert'`) et les métadonnées techniques (`schemaVersion`, `storageMode`).
     - **Mini-écran *État technique & Diagnostic local*** (strictement **sans le mot « Santé »**) : affiche `AnonymizedDiagnosticReport` (version, état OPFS, `PRAGMA quick_check`, jauge disque SQLite vs Médias, statut PWA `sw.js`, journal des `20` dernières erreurs anonymisées) + boutons `[ Copier le rapport anonymisé ]`, `[ Exporter sauvegarde (.zip) ]`, `[ Restaurer copie OPFS pré-migration ]`.
3. CRÉER `src/ui-kit/modalsCarnetAndShared.ts` (`<= 420` lignes) :
   • `MANDATORY_CORE_BRIQUES` (liste canonique des **10 briques socles obligatoires `alwaysActive: true`** : `wbs`, `statuts`, `filtres_recherche`, `medias`, `corbeille`, `archivage_hybride`, `annuaires_partages`, `passerelle_ics`, `deduplication`, `progress-feedback`).
   • `openCarnetSettingsModal(options)` — **Modale 3 : Réglages du Carnet actif** (badge `scope: 'carnet'` = *Propre au Carnet : [Nom]*), organisée en **5 sous-onglets courts accessibles (`role="tablist"`)** :
     1. *Identité & Accueil* : nom, catégorie, icône Clay 3D, sélecteur des 12 teintes `data-carnet-tone`, vue par défaut, **`hideCompletedByDefault`** et **`hideArchivableByDefault`** strictement **indépendants**, `hideRecurrencesByDefault`.
     2. *Saisie & Calendriers* : priorité/statut par défaut, durée prévue, plafonds médias, horaires début/fin de journée et pas de créneau.
     3. *Impression, Exports & Métier* : format papier/orientation/marges, format tableur par défaut, devise/position.
     4. *Statuts & Modules* : affiche les **8 Statuts système verrouillés** (dont `Archivable` sarcelle) + panneau **`Sélection de modules`** listant les briques optionnelles activables/désactivables « Zéro Trace » ; **les 10 briques obligatoires (`alwaysActive`) sont strictement masquées du DOM hors Mode Développeur**, et visibles uniquement en **lecture seule (inspecteur)** lorsque `devMode === true`.
     5. *Actions du Carnet* : accès Corbeille (`.trash-icon-svg`), *Vérifier les doublons*, export du Carnet, suppression du Carnet protégée par **double confirmation** (`openConfirmDialog({ doubleConfirm: true, destructive: true })`). *(Zéro bouton Archives avant Étape 5.)*
   • `openSharedCatalogsModal(options)` — **Modale 4 : Référentiels partagés** (badge `scope: 'shared'` = *Partagé entre tous vos Carnets*) :
     - 2 onglets d'Annuaires actifs (`role="tablist"`) : **Personnes physiques** (`PhysicalPersonFacet` : identité, email/mobile, `userRelations[]`, affiliations multi-rôles) et **Personnes morales** (`LegalEntityFacet` : raison sociale, email/standard/web, `userRelations[]`, vue miroir des affiliés), complétés d'un onglet **Listes partagées inter-Carnets** (catégories de Carnets, listes de destinataires `.ics`).
     - **Strictement absent du DOM :** le 3ᵉ onglet *Ressources partagées* (réservé à l'Étape 5 / brique optionnelle active).
4. CRÉER `src/__tests__/scopeModals.test.ts` :
   • Tester `zoomPanelAndPinch` : pas `5 %`, saisie directe clampée (`50–200 %` / `75–150 %`), `[ Réinitialiser 100 % ]`, `Ctrl+0`, pincement 2 doigts modifiant uniquement `dataScalePct` (et ignoré si `pinchEnabled === false`).
   • Tester Modale 1 : badge portée global, bascule immédiate des 4 thèmes, réordonnancement `↑`/`↓` des menus, absence stricte de sélecteur de langue / Mode Expert / Offre-Licence dans le DOM.
   • Tester Modale 2 : badge portée appareil, densité, libellés boutons, `showUnsecuredBadge`, Mode Développeur révélant le simulateur d'étages uniquement quand `devMode === true`, mini-écran diagnostic anonymisé sans jamais le mot « Santé ».
   • Tester Modale 3 : 5 sous-onglets, indépendance des 2 cases `hideCompletedByDefault` et `hideArchivableByDefault`, affichage des 8 Statuts, **10 briques obligatoires masquées hors Mode Dev / visibles lecture seule en Mode Dev**, suppression Carnet exigeant double confirmation.
   • Tester Modale 4 : badge portée partagée, 2 Annuaires (`person_physical`, `person_legal`) + listes partagées, absence stricte de *Ressources partagées* dans le DOM.
5. MODIFIER `package.json` via `replace_file_content` : ajouter `src/__tests__/scopeModals.test.ts` aux scripts `"test:ui"` et `"test"`.

CAS LIMITES À VÉRIFIER
• Fermeture d'une modale de paramètres avec modifications non enregistrées (`dirty`) : déclenche le garde-fou `ConfirmDialog`.
• Mode `readOnly` sur un Carnet : `openCarnetSettingsModal` ne doit jamais être ouverte sans droit (ou refuser les mutations).
• Zéro couleur codée en dur dans `src/ui-kit/`, respect du plafond `<= 600` lignes par fichier.

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT)
1. `npm run lint`
2. `npm run test:guard`
3. `npm run test:ui`

CHECKLIST D'ACCEPTATION
- [ ] Les 4 Modales de portée et le panneau d'agrandissement dissocié + pincement `P1` sont complets et conformes à `REGLES_UI.md §6.2`.
- [ ] Aucun contrôle factice (langue, Mode Expert, Offre/Licence, Ressources partagées, Archives) n'est injecté dans le DOM ; les 10 briques `alwaysActive` restent masquées hors Mode Dev.
- [ ] `npm run lint`, `npm run test:guard` et `npm run test:ui` passent à 100 % ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠11 ⁠Prompt 11 : Lot 3.2.10 — Assemblage Coquille Interactive Réelle (`Option 2A`, `appEntry.ts <= 120` l.), Bascule CSS & Guide de Démarrage v2 (`public/docs/mode-d-emploi.html`) [Flash]

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Flash (Nouveau chat vierge)
COMPARTIMENT DAG : Point d'entrée `src/appEntry.ts` + `index.html` + `public/docs/mode-d-emploi.html` (Option 2A)
VERSIONNAGE : Ne pas incrémenter APP_VERSION (conserver v2.0.0.0)

OBJECTIF
Raccorder proprement toute la Tranche `3.2` dans la coquille applicative réelle (**Option 2A verrouillée**) afin que l'aperçu navigateur affiche immédiatement le design final de « Cami le Carmalin » (En-tête `Option M1` + Menu `☰` + Écran `First-Run` + 4 Modales de portée interactives + 4 Thèmes WCAG AA commutables en direct + agrandissement dissocié + Mode Développeur `5` clics) **sans aucune donnée métier factice ni faux bouton**, tout en remplaçant l'ancien manuel v1.8.0.8 par le Guide de démarrage v2 autonome léger.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Lire `/index.html`, `/src/appEntry.ts`, `/src/__tests__/appShell.test.ts` et `/public/sw.js` (lignes 1–60 pour confirmer le précache de `./docs/mode-d-emploi.html`).
▸ Consulter les signatures exportées par `src/theme/themeController.ts`, `src/theme/icons.ts`, `src/i18n/i18n.ts`, `src/ui-kit/{headerOptionM1,mainMenuDrawer,firstRunScreen,notifications,progressFeedback,bannersAndOpfsScreens,modalsGlobalAndDevice,modalsCarnetAndShared}.ts`.

FICHIERS À CRÉER / MODIFIER
1. MODIFIER `index.html` (strictement **`< 150` lignes**, zéro `<script>` en ligne) :
   • Remplacer `<link rel="stylesheet" href="./src/theme/shell.css" />` par les 3 feuilles natives :
     - `<link rel="stylesheet" href="./src/theme/tokens.css" />`
     - `<link rel="stylesheet" href="./src/theme/base.css" />`
     - `<link rel="stylesheet" href="./src/theme/print.css" media="print" />`
   • Conserver `data-theme="dark"`, `<meta name="theme-color" content="#0b1120" />`, le titre `Cami le Carmalin - Version 2.0.0.0` et `<script type="module" src="./src/appEntry.ts"></script>`.
   • **Important :** charger les CSS uniquement depuis `index.html` (jamais `import './theme/*.css'` dans `src/appEntry.ts`) afin que `tsx --test src/__tests__/appShell.test.ts` fonctionne nativement sous Node sans loader CSS.
   • Supprimer l'ancien fichier obsolète `src/theme/shell.css` (désormais remplacé par `tokens.css` + `base.css` + `print.css`).
2. MODIFIER `src/appEntry.ts` (strictement **`<= 120` lignes**, conservant impérativement `export const APP_VERSION = '2.0.0.0'` et `export const APP_NAME = 'Cami le Carmalin'`) :
   • Exécuter `applyBootVisualCache()` puis `ensureIconSpriteMounted()` dès le montage.
   • Monter dans `#cami-root` la coquille réelle propre (`mountShell()` réutilisable en tests et au chargement DOM) :
     - `headerOptionM1` (sans Carnet factice pré-créé, `multiUserEnabled: false`, `securityState: 'unsecured'`, bouton `☰` ouvrant `mainMenuDrawer`, bouton sécurité ouvrant son mini-panneau),
     - `PermanentBannerStack` + `ProgressFeedback` + `NotificationStack`,
     - `mainMenuDrawer` (les 6 entrées réelles : *Mes Carnets*, Modale 1 *Préférences générales*, Modale 2 *Réglages de cet appareil & Diagnostic*, Modale 4 *Référentiels partagés*, Sauvegarde `.zip`, Guide `./docs/mode-d-emploi.html`, + raccourci Mode Développeur **`5` clics sur la version** synchronisé avec Modale 2 et notifié proprement),
     - `firstRunScreen` dans la zone `.cami-viewport-main` (`Option 8A`) avec l'accès rapide à la Modale 1 (4 thèmes en direct), Modale 2 (agrandissement dissocié, densité, diagnostic local anonymisé), Modale 3 (aperçu de structure des réglages d'un futur Carnet lorsqu'invoquée depuis le menu/diagnostic si besoin, ou message `info` clair sur les 2 actions *Créer premier Carnet* / *Importer sauvegarde* indiquant que le moteur de Carnets est raccordé à la Tranche `3.3`/`4.1` — **strictement zéro donnée métier factice, zéro Carnet inventé, zéro bouton grisé/muet**).
     - Attacher le raccourci `Ctrl+0` (`attachZoomKeyboardShortcut`) et le pincement 2 doigts `attachDataPinchZoom` sur la zone de contenu principale.
   • Retourner une poignée `{ unmount(): void }` depuis `mountShell()` pour permettre des tests propres sans fuite d'écouteurs.
3. REMPLACER `public/docs/mode-d-emploi.html` (fichier HTML autonome léger **`~8–15 Ko`**, zéro CDN, zéro police distante) :
   • Remplacer complètement l'ancien manuel v1.8.0.8 (« Mes Agendas Autonomes ») par le **Guide de démarrage v2 — Cami le Carmalin (`v2.0.0.0`)** :
     - Vocabulaire 100 % conforme (« élément / sous-élément », « Carnet », « Calendriers », zéro « tâche », zéro « Mes Agendas Autonomes », zéro « Santé » pour les réglages).
     - Sommaire court et clair : prise en main 100 % hors-ligne, fonctionnement des 4 portées de paramètres, 4 thèmes & agrandissement dissocié, sauvegardes ouvertes `.zip` (JSONL + CSV humains), installation sur téléphone/PC (PWA hors-ligne) et sécurité locale.
     - Bouton autonome de bascule Clair / Sombre en CSS/JS léger intégré (autorisé car `public/docs/*.html` est un document HTML autonome hors `src/`).
4. METTRE À JOUR `src/__tests__/appShell.test.ts` :
   • Conserver les assertions `APP_NAME === 'Cami le Carmalin'` et `APP_VERSION === '2.0.0.0'`.
   • Ajouter les tests de montage réel de `mountShell()` via `installDomHarness()` : présence de l'en-tête `Option M1`, du logo `#brand-logo`, du bouton Menu `☰`, de l'écran `First-Run`, du sprite `#cami-svg-sprite`, ouverture du Menu `☰` et bascule Mode Développeur sur `5` clics, absence d'erreur au `unmount()`.
   • Ajouter un test vérifiant que `public/docs/mode-d-emploi.html` existe, pèse `< 30 Ko`, contient `Cami le Carmalin`, et ne contient ni `Mes Agendas Autonomes` ni le mot `tâche` ni `🗑️`.
5. METTRE À JOUR `/ARCHITECTURE_MAP.md` (strictement entre `35` et `180` lignes) :
   • Passer la ligne `src/theme/`, `src/ui-kit/`, `src/i18n/` et `src/appEntry.ts` à **Actif (Tranche 3.2)** en listant les modules livrés.

CAS LIMITES À VÉRIFIER
• `src/appEntry.ts` reste impérativement **`<= 120` lignes** (si besoin d'un état par défaut de la coquille, rester très concis et déléguer aux contrôleurs `src/theme/` et `src/ui-kit/`).
• `vite build` empaquette bien `tokens.css`, `base.css`, `print.css` avec des chemins strictement relatifs (`./`), génère `dist/` et `dist_pret_a_heberger/`, et injecte `SW_PRECACHE_MANIFEST` dans `sw.js`.
• `npm run check-version` passe à 100 % sans modification de `APP_VERSION` (`v2.0.0.0`).

VÉRIFICATIONS OBLIGATOIRES (DANS CET ORDRE EXACT — FIN DE LOT COMPLET)
1. `npm run lint`
2. `npm test` (suite intégrale incluant `architectureGuard.test.ts` et tous les tests `3.1` + `3.2`)
3. `npm run check-version`
4. `npm run build`

CHECKLIST D'ACCEPTATION
- [ ] `src/appEntry.ts` (`<= 120` l.) monte la coquille interactive réelle sans donnée métier factice ni bouton grisé.
- [ ] `index.html` (`< 150` l.) charge `tokens.css`, `base.css`, `print.css` ; l'ancien `src/theme/shell.css` est supprimé proprement.
- [ ] `public/docs/mode-d-emploi.html` est un Guide de démarrage v2 léger (`< 30 Ko`) conforme au vocabulaire Cami le Carmalin.
- [ ] `/ARCHITECTURE_MAP.md` est synchronisé (`35–180` l.).
- [ ] `npm run lint`, `npm test`, `npm run check-version` et `npm run build` passent à 100 % ; `APP_VERSION` reste `v2.0.0.0`.
````

---

## ⁠12 ⁠Prompt 12 : Prompt Final Obligatoire (N+1) — Audit Complet, Sauvegarde de l'État des Lieux & Assainissement de la Tranche 3.2 [Neon]

````
MODÈLE IA RECOMMANDÉ POUR L'EXÉCUTION : Neon (Mode Max — Nouveau chat vierge obligatoire)
COMPARTIMENT DAG : Audit transverse de toute la série Tranche 3.2 (Prompts 1 à 11)
VERSIONNAGE : Ne pas incrémenter APP_VERSION sauf demande explicite (conserver v2.0.0.0)

OBJECTIF
Nous venons de terminer la série Tranche 3.2 (Habillage, 4 Thèmes WCAG AA, Icônes Clay 3D, i18n/DataDictionary, Primitives ui-kit, Menus Option M1, 4 Modales de portée, Coquille interactive & Guide v2 — Prompts 1 à 11). Réalise un audit complet, rigoureux et sans complaisance de toute son implémentation, sauvegarde l'état des lieux de façon réutilisable dans un futur chat vierge, soumets tes propositions de corrections et d'améliorations à mon arbitrage, attends mon accord explicite, puis implémente directement le code correctif et amélioratif validé.

LECTURES OBLIGATOIRES PRÉALABLES
▸ Lire intégralement `/REGLES_PROJET.md`, `/REPRISE_TRAVAIL.md` et `/ARCHITECTURE_MAP.md`.
▸ Consulter `/Nouveaux_Prompts.md` (périmètre et checklists des Prompts 1 à 11) ainsi que les sections de spécifications/règles concernées (`/regles-evolutions/REGLES_UI.md §1–§6`, `/regles-evolutions/REGLES_CONCEPTION_DEV.md §1–§2`, `/regles-evolutions/Strategie_Reimplantation_FromScratch_Mere_Declarative.md §4.4`, `/regles-evolutions/ANNEXE_2_ARCHITECTURE_TECHNIQUE.md §12.4 & §12.7–§12.8`).
▸ Inspecter l'ensemble des fichiers créés ou modifiés durant la Tranche 3.2 (`src/theme/{tokens.css,base.css,print.css,visualBootCache.ts,themeController.ts,clay3dSymbols.ts,icons.ts}`, `src/i18n/{fr.json,i18n.ts,dataDictionary.ts}`, `src/ui-kit/{button.ts,badge.ts,card.ts,field.ts,fieldRegistry.ts,actionBar.ts,modalStack.ts,modal.ts,confirmDialog.ts,notifications.ts,progressFeedback.ts,bannersAndOpfsScreens.ts,headerOptionM1.ts,mainMenuDrawer.ts,firstRunScreen.ts,zoomPanelAndPinch.ts,modalsGlobalAndDevice.ts,modalsCarnetAndShared.ts}`, `src/appEntry.ts`, `index.html`, `public/docs/mode-d-emploi.html`, `src/__tests__/helpers/domTestHarness.ts` et les tests `src/__tests__/{appShell,themeAndZoom,iconsAndSymbols,i18nAndDictionary,uiPrimitivesBase,fieldAndActionBar,modalAndConfirm,feedbackAndBanners,navigationShell,scopeModals}.test.ts`).

DÉROULEMENT STRICT EN 5 ÉTAPES OBLIGATOIRES
1. AUDIT COMPLET (LECTURE SEULE DU CODE APPLICATIF)
   • Exécuter dans cet ordre exact : `npm run lint`, `npm test`, `npm run check-version`, `npm run build`.
   • Vérifier l'implémentation intégrale de la Tranche 3.2 : erreurs/bogues, incohérences (contrats `src/contracts/`, DAG, sécurité/XSS sans `innerHTML` brut, zéro couleur hors `src/theme/`, zéro `localStorage` hors `visualBootCache.ts <= 3` clés, zéro `window.alert`/`confirm`/`open`, zéro emoji `🗑️`, zéro `scale()` hors `#brand-logo`, vocabulaire strict sans « tâche » ni « Santé », zéro bouton/option factice, parité Zéro Trace de `DataDictionary` et masquage des 10 briques obligatoires hors Mode Dev, WCAG AA & plancher tactile `44×44 px`, cadrage `Option 8A`, agrandissement dissocié sans `transform: scale()`, Retour Android `5C` anti-boucle, écarts specs/doc), faiblesses (performances, cas limites, fuites d'écouteurs/timers au `unmount()`, tests manquants), lourdeurs (duplications, plafonds `<= 600` l. par module et `appEntry.ts <= 120` l., dette évitable).
   • INTERDICTION de modifier un fichier applicatif (`src/`, `index.html`, `public/`, tests, config) durant l'audit.
2. SAUVEGARDE RÉUTILISABLE EN CHAT VIERGE & SYNTHÈSE
   • Sauvegarder l'état des lieux complet dans `/regles-evolutions/Audit_Etat_Situation_Tranche_3_2.md` (en-tête daté + statut `EN ATTENTE D'ARBITRAGE`, `## Table des matières` enrichie obligatoire pour `architectureGuard.test.ts`, résultats des contrôles et bilan par prompt `1..11`, constats classés `P0.x`/`P1.x`/`P2.x`/`D.x` avec risque et piste corrective, protocole + bloc de message prêt à copier pour reprise en chat vierge).
   • Afficher dans la réponse un résumé clair et structuré de cet état des lieux, plus un message de commit GitHub prêt à copier pour sécuriser le fichier d'audit.
3. PROPOSITIONS DE CORRECTIONS ET D'AMÉLIORATIONS
   • Lister par priorité (`P0`, `P1`, `P2`, `D`) les corrections/améliorations envisagées, regroupées en options claires : Option A (complète), Option B (critique `P0` + tests majeurs), Option C (à la carte par IDs), Option D (différé en chat vierge). Signaler tout choix technique à arbitrer.
4. ARBITRAGE ET VALIDATION (PORTE D'ARRÊT OBLIGATOIRE)
   • Soumettre ces propositions à ma décision et STOPPER ICI : attendre mon accord explicite sur le périmètre retenu avant toute modification de code.
5. IMPLÉMENTATION DIRECTE APRÈS VALIDATION
   • Dès mon accord explicite (dans ce chat ou lors de la reprise en chat vierge), implémenter directement le code correctif et amélioratif validé (en passes chirurgicales courtes si `> 3` fichiers avec suivi `/REPRISE_TRAVAIL.md` si multi-passes, DAG et plafonds `<= 600` l. / `appEntry.ts <= 120` l. respectés) + tests unitaires `P0`/`P1`.
   • Exécuter dans l'ordre : `npm run lint`, `npm test`, `npm run check-version`, `npm run build`.
   • Passer `/regles-evolutions/Audit_Etat_Situation_Tranche_3_2.md` à `✅ APPLIQUÉ`, resynchroniser `/ARCHITECTURE_MAP.md` et `/REPRISE_TRAVAIL.md` (`INACTIF`, prêt pour la Tranche `3.3`), et livrer le compte-rendu normé (`/REGLES_PROJET.md §4`) + message de commit GitHub (sans incrémenter `APP_VERSION` sauf demande explicite).
````
