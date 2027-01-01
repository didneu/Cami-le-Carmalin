# Règles Officielles d'Ergonomie et d'Interface Utilisateur (UI / UX) — « Cami le Carmalin »

> **RÔLE DE CE FICHIER :** Source unique des règles d'ergonomie, design visuel, tokens CSS natifs, primitives UI, modales, menus, poignées invisibles et interactions tactiles/souris de *Cami le Carmalin*.
> **Structure en 2 niveaux :** **Niveau 1 (`§1–§6`)** `✅ Stabilisé — Atelier 2A` *(réouvrable jusqu'au verrouillage global)* · **Niveau 2 (`§7`)** enrichi à l'usage durant les Étapes 4 et 5 après accord.

---

## Table des matières

- **1. Principes Cardinaux d'Ergonomie & Sobriété Visuelle (Niveau 1 `✅ Stabilisé`)** — *`[Transversal]` Portée : vocabulaire, `i18n` 6 langues, aération/médias légers, zéro bouton grisé factice, `Lecture seule` strict, affichage catalogue des offres (`Option A-Catalogue`), encart pub calme (`E.8`), invariants vectoriels (`🗑️`/`scale()`/récurrence), empreinte visuelle par Carnet (`VisualSignature`) et inspirations*
  - 1.1. Règle absolue de vocabulaire métier
  - 1.2. Aération visuelle, divulgation progressive et médias légers
  - 1.3. Interdiction des options grisées factices, Mode Lecture seule strict, Affichage « Catalogue uniquement » (`Option A-Catalogue`) & Encart Publicitaire Calme (`Jalon E.8`)
  - 1.4. Invariants graphiques et vectoriels
  - 1.5. Empreinte visuelle par Carnet (`VisualSignature` & 12 teintes nommées)
  - 1.6. Inspirations ergonomiques de référence (Étape 2)
- **2. Thèmes Graphiques, Design Tokens CSS Natifs, Densité, Couches & Primitives UI (Niveau 1 `✅ Stabilisé`)** — *`[Transversal]` Portée : 4 thèmes WCAG AA (`dark`, `light`, `forest`, `leger`), boutons 3D biseautés, table des tokens `--cami-*`, typographie, 3 densités, agrandissement dissocié (`Option A-Zoom` / `G1`), `z-index`, cadrage fixe (`Option 8A`), micro-cache anti-flash, `[hidden]`, impression A4 dialogue unique et `6` primitives de base `src/ui-kit/`*
  - 2.1. Thèmes officiels supportés & correspondance de migration `v1 ➔ v2`
  - 2.2. Spécifications du Thème « Léger » & du Thème « Forêt »
  - 2.3. Accès unifié aux thèmes
  - 2.4. Catalogue officiel des Design Tokens CSS natifs (`src/theme/tokens.css`, WCAG AA vérifié)
  - 2.5. Typographie, 3 profils de densité, agrandissement dissocié, couches `z-index`, micro-cache anti-flash, accessibilité socle & impression A4 en dialogue unique
  - 2.6. Spécification détaillée des 6 Primitives UI (`src/ui-kit/`) + Style 3D biseauté validé
- **3. Modales, Formulaires, Confirmations & Notifications (Niveau 1 `✅ Stabilisé`)** — *`[Transversal]` Portée : `ModalStack` + Retour Android `5C`, `×`/`Échap`/`FocusTrap`/garde *dirty*, `ConfirmDialog` (zéro `window.alert/confirm/open`), `Ctrl+S`, `NotificationStack` 4 niveaux (dont `4B` persistant) & `Undo/Redo`*
  - 3.1. Structure standardisée des modales, pile `ModalStack` & protection anti-perte
  - 3.2. Proscription des boîtes système bloquantes & `ConfirmDialog`
  - 3.3. Ergonomie des formulaires
  - 3.4. Système unifié `NotificationStack` (4 niveaux dont `4B`) & retour « Annuler / Rétablir » (`Undo / Redo`)
- **4. Interactions Tactiles, Souris & Déplacement d'Éléments (Niveau 1 `✅ Stabilisé`)** — *Portée : poignées invisibles, cibles `>= 44×44 px`, pincement tactile `P1` (`{ passive: false }`), `safe-area-inset` et prévention clics pendant scroll*
  - 4.1. Poignées de déplacement invisibles
  - 4.2. Cibles tactiles, pincement tactile (`P1`), zones sûres et usage mobile
- **5. En-Tête Adaptatif, Menus Allégés & Personnalisables, Barre d'Action Unique Fixe, Écran d'Accueil, Bandeaux Permanents, Progression Fluide & États Vides (Niveau 1 `✅ Stabilisé`)** — *Portée : en-tête allégé (`Option M1-En-tête` : `1` ligne PC / `2` lignes mobile), cartouche Carnet (`5A`), pastille sécurité (`H1`), barre d'action unique fixe (`activeRecordId`/`selectedIds`), personnalisation Utilisateur vs Appareil, Menu `☰` sans « Santé », double accès Corbeille, tiroirs & 2 onglets archétypes, accueil `First-Run`, 3 bandeaux permanents, 3 écrans OPFS et progression fluide (`progress-feedback`)*
  - 5.1. En-tête respirant (`Option M1-En-tête`), Menus allégés & regroupés, Barre d'action unique fixe, Personnalisation (Utilisateur vs Appareil), Cartouche (`5A`) & Menu Principal `☰`
  - 5.2. Tiroirs, panneaux repliables & sélecteur d'archétypes en 2 onglets
  - 5.3. Écran d'Accueil au Premier Lancement (`First-Run`) & Conseil d'installation navigateur
  - 5.4. Les 3 Bandeaux permanents hiérarchisés, Écrans de blocage `OPFS`, États vides & Indicateur de Progression Fluide (`10ᵉ` brique obligatoire `progress-feedback`)
- **6. Architecture des 4 Modales de Paramètres & Référentiels par Portée (Niveau 1 `✅ Stabilisé`)** — *`[Transversal]` Portée : 4 portées avec badges `scope`, ventilation des 31 réglages (`Modales 1–4`), `device_profile_id` (`Solution 2`), 12 briques `alwaysActive` en Mode Développeur et 3 modules transversaux*
  - 6.1. Principe des 4 portées et badges visuels obligatoires
  - 6.2. Découpage exact des 4 Modales & Ventilation des paramètres
- **7. Extensions UI Vivantes (Niveau 2 — Enrichi à l'usage aux Étapes 4 et 5)** — *Portée : modale d'édition `6` gabarits (`4.1`), `5` états vides Carnet `#1`/Corbeille, `Affichage & Filtres` + zoom `P1.1`, dédoublonnage 3 catégories, `interactive-entities` & `ShareChannelsPanel`, rappels PWA & `remote_stub`, cycle focus clavier `4.1`, dictée vocale rapide `Nouveau` (`4.1e`, Choix A), et extensions Étape 5 (Carnet combiné `E.5`, multitables `E.7`, calendrier mensuel, export `.txt`, verrouillage `E.6`, éditeur formules)*

---

## 1. Principes Cardinaux d'Ergonomie & Sobriété Visuelle (Niveau 1 `✅ Stabilisé`)

### 1.1. Règle absolue de vocabulaire métier
- Employer exclusivement **« élément / sous-élément »** dans toute l'interface générique (hors templates dédiés tâches et saisies utilisateur), **« Carnet »** (et **« Carnet combiné »**) et **« Calendriers »** (`Agenda` non réservé).
- Tous les libellés visibles et valeurs d'usine passent par `src/i18n/<lang>.json` (`t()`) + `Intl`, préparé pour **`fr, en, nl, de, es, it`** (`import()` paresseux ; sélecteur de langue Modale 1 uniquement dès `> 1` langue livrée en Étape 5, saisies utilisateur jamais traduites).

### 1.2. Aération visuelle, divulgation progressive et médias légers
- Écrans respirants, zéro duplication de commandes ; **Mode Simple par défaut** (`3–5` champs essentiels au premier plan) vs futur **Mode Expert** (totalement masqué jusqu'à sa livraison).
- Listes/tableaux/galeries chargent uniquement des vignettes `~10 Ko` (`loading="lazy"`) ou badges compacts ; l'original/flux audio-vidéo ne charge qu'à l'ouverture et est libéré à la fermeture (`URL.revokeObjectURL`).

### 1.3. Interdiction des options grisées factices, Mode Lecture seule strict, Affichage « Catalogue uniquement » (`Option A-Catalogue`) & Encart Publicitaire Calme (`Jalon E.8`)
- **Zéro élément factice :** aucun bouton, onglet ni menu grisé « pour développement ultérieur » ; toute commande visible est implémentée et supportée sur l'appareil courant (capteurs masqués si indisponibles, repli manuel garanti).
- **Mode `Lecture seule` strict (`Arbitrage n°26`) :** retirer **intégralement du DOM** tous contrôles de création, modification et suppression (zéro bouton grisé ; double verrou `CommandBus`), conserver consultation/recherche/filtres/vues/impression/export + **mention discrète « Lecture seule »** en en-tête.
- **Étages tarifaires (`E.8`, Affichage « Catalogue uniquement » `Option A-Catalogue`) :** fonctions supérieures livrées absentes des barres quotidiennes, présentées uniquement aux 3 points catalogue (*Sélecteur de Carnets*, *Sélection de modules*, *Mon offre* en Modale 1) avec badge `Plus`/`Complet`/`Expert` ; bandeau non bloquant en cas de rétrogradation.
- **Encart publicitaire calme (`E.8`, `[voir REGLES_CONCEPTION_DEV.md §5.2]`) :** absent du DOM avant `E.8` et `Zéro Trace` dès `can('feature:no_ads') === true`. Lorsque actif (`Gratuit` / `Essai 30 j`) : `1` seul emplacement borné `<= 56 px`, rotation calme `>= 60 s` (`1` propre / `5–6` externes sans superposition), lien discret *« Retirer la publicité »*, zéro interstitiel/pop-up/autoplay/CLS et respect des `3` sanctuaires absolus (modales incluant Code Maître, `@media print`/exports, écrans système/sécurité).

### 1.4. Invariants graphiques et vectoriels
- **Zéro emoji corbeille `🗑️` :** utiliser exclusivement `.trash-icon-svg` (`--cami-danger`).
- **Zéro `scale()`** au survol/toucher (seule exception ludique : `#brand-logo`, désactivée sous `prefers-reduced-motion: reduce`). Retours par variation de teinte, bordure ou ombre biseautée.
- Chaque commande/brique possède une icône Clay 3D distincte + `title`/`aria-label`. Les éléments récurrents affichent **`#cami-ico-recurrence`** (et **`#cami-ico-recurrence-exception`** pour toute occurrence modifiée/détachée, zéro emoji). **Un conteneur de sprite SVG réutilisé par `<use>` (`#cami-svg-sprite`) ne doit jamais utiliser `display: none`** (positionnement hors-écran `0×0` + `visibility: hidden` obligatoire pour préserver les dégradés cross-browser).

### 1.5. Empreinte visuelle par Carnet (`VisualSignature` & 12 teintes nommées)
- Liseré supérieur d'accentuation, cartouche d'en-tête `[ Icône Clay 3D + Nom ]` et tampon de contexte dans chaque modale (`Nouvel élément ▸ [ Nom du Carnet ]`).
- Teinte stockée en identifiant symbolique **`data-carnet-tone="1"` à `"12"`** résolu exclusivement via `--cami-carnet-tone-1..12` dans `src/theme/tokens.css` (zéro couleur en dur hors `src/theme/`).

### 1.6. Inspirations ergonomiques de référence (Étape 2)
- *Notion & Craft* (divulgation progressive, bascule de vues), *Apple Reminders & Things 3* (listes aérées, tactile mobile), *Google Calendar & TimeTree* (grilles temporelles lisibles), *Tricount & Splitwise* (matrices d'équité sans jargon), *Obsidian & Bear* (fiches sobres, liens croisés).

---

## 2. Thèmes Graphiques, Design Tokens CSS Natifs, Densité, Couches & Primitives UI (Niveau 1 `✅ Stabilisé`)

### 2.1. Thèmes officiels supportés & correspondance de migration `v1 ➔ v2`
- **4 thèmes** via `data-theme` sur `<html>` : **`dark`** (Sombre), **`light`** (Clair), **`forest`** (Forêt sombre végétal), **`leger`** (Léger intermédiaire clair). Migration v1 : `sombre ➔ dark`, `clair ➔ light`, `leger ➔ leger`, inconnu ➔ `dark`.

### 2.2. Spécifications du Thème « Léger » & du Thème « Forêt »
- **Léger (`leger`) :** fonds pierre/lin tempérés (`#dfe5ee` / `#edf1f7`, zéro blanc pur éblouissant), textes sombres `#0f172a`–`#334155` (`>= 8.4:1`).
- **Forêt (`forest`) :** surfaces sapin sombre (`#0d1a16` / `#142620` / `#1c332b`), bordures `#5b8273` (`>= 3.14:1`), accent émeraude `#34d399` / bouton plein `#047857` sur `#ffffff`.
- **WCAG 2.1 AA universel (4 thèmes & toutes surfaces : app, modales, `docs/**/*.html`, exports HTML) :** `>= 4.5:1` sur tous textes et aux **deux extrémités** des dégradés 3D ; `>= 3.0:1` sur bordures interactives (`--cami-border-strong`), focus et grands titres.

### 2.3. Accès unifié aux thèmes
- Sélecteur homogène des 4 thèmes en **Modale 2** (*100 % indépendant par appareil, jamais synchronisé entre appareils*, `Q20`), aperçu immédiat, persistance locale dans `local_device_kv` (`device_profiles`) + micro-cache anti-flash.

### 2.4. Catalogue officiel des Design Tokens CSS natifs (`src/theme/tokens.css`, WCAG AA vérifié)
- CSS natif pur (`--cami-*`, zéro Tailwind, zéro couleur en dur hors `src/theme/` ; **tout `var(--cami-*)` référencé dans `base.css`/`print.css` doit exister dans `tokens.css`** ou relever d'une variable pilotée JS documentée). Distinction structurelle `--cami-accent` vs `--cami-accent-solid`/`on-solid` et `--cami-border` vs `--cami-border-strong`.

| Jeton sémantique (`src/theme/tokens.css`) | `dark` (Sombre) | `light` (Clair) | `forest` (Forêt) | `leger` (Léger) | Contraste vérifié |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `--cami-bg` *(fond de page)* | `#0b1120` | `#f8fafc` | `#0d1a16` | `#dfe5ee` | — |
| `--cami-surface` *(cartes, modales)* | `#172033` | `#ffffff` | `#142620` | `#edf1f7` | — |
| `--cami-surface-alt` *(survol, en-têtes)* | `#1e293b` | `#f1f5f9` | `#1c332b` | `#e2e8f0` | — |
| `--cami-border` *(séparateur fin)* | `#334155` | `#cbd5e1` | `#2b473c` | `#b9c4d4` | décoratif |
| `--cami-border-strong` *(champs/contrôles)* | `#64748b` | `#64748b` | `#5b8273` | `#64748b` | `3.07–4.76:1` ✅ |
| `--cami-ink` *(texte principal)* | `#f8fafc` | `#0f172a` | `#f0f7f4` | `#0f172a` | `14.09–18.0:1` ✅ |
| `--cami-ink-muted` *(texte secondaire)* | `#cbd5e1` | `#334155` | `#c6ddd3` | `#1e293b` | `10.35–12.91:1` ✅ |
| `--cami-ink-subtle` *(aides, métadonnées)* | `#94a3b8` | `#475569` | `#95b8a9` | `#334155` | `5.71–9.13:1` ✅ |
| `--cami-accent` *(liens, icônes actives)* | `#38bdf8` | `#1d4ed8` | `#34d399` | `#1d4ed8` | `5.91–8.23:1` ✅ |
| `--cami-focus` *(anneau `:focus-visible`)* | `#38bdf8` | `#1d4ed8` | `#34d399` | `#1d4ed8` | `5.91–8.23:1` ✅ |
| `--cami-accent-solid` / `on-solid` | `#0369a1` / `#ffffff` | `#1d4ed8` / `#ffffff` | `#047857` / `#ffffff` | `#1d4ed8` / `#ffffff` | `5.48–6.70:1` ✅ |
| `--cami-success` / `solid` (`#fff`) | `#34d399` / `#047857` | `#15803d` / `#15803d` | `#4ade80` / `#15803d` | `#14532d` / `#065f46` | `5.02–9.08:1` ✅ |
| `--cami-warning-bg` / `warning-ink` | `#451a03` / `#fde68a` | `#fef3c7` / `#78350f` | `#3d2305` / `#fde68a` | `#fef3c7` / `#78350f` | `8.15–12.03:1` ✅ |
| `--cami-danger` / `solid` (`#fff`) | `#f87171` / `#b91c1c` | `#b91c1c` / `#b91c1c` | `#fca5a5` / `#b91c1c` | `#991b1b` / `#991b1b` | `5.88–8.33:1` ✅ |
| `--cami-info` *(récurrence, bandeau info)* | `#60a5fa` | `#0369a1` | `#5eead4` | `#0e7490` | `4.73–10.69:1` ✅ |

- **8 Statuts système (`--cami-status-<id>-{bg,fg,border}`, `6.38–12.52:1`) :** sombres (`Activé` `#0c4a6e/#bae6fd`, `Nouveau` `#422006/#fef08a`, `En attente` `#3b0764/#e9d5ff`, `Bloqué` `#450a0a/#fecaca`, `Reporté` `#431407/#fed7aa`, `Terminé` `#052e16/#bbf7d0`, `Archivable` `#042f2e/#99f6e4` bordure `#14b8a6`, `Supprimé` `#1e293b/#cbd5e1`) ; clairs (`Activé` `#e0f2fe/#075985`, `Nouveau` `#fef3c7/#78350f`, `En attente` `#f3e8ff/#581c87`, `Bloqué` `#fee2e2/#991b1b`, `Reporté` `#ffedd5/#9a3412`, `Terminé` `#dcfce7/#14532d`, `Archivable` `#ccfbf1/#115e59` bordure `#0f766e`, `Supprimé` `#e2e8f0/#334155`).
- **Priorités, Récurrence, WBS & 12 teintes :** `--cami-prio-{normale,important,urgent,critique,super}-{bg,fg,border}`, `--cami-recurrence-*`, `--cami-tree-{branch,leaf}-*`, `--cami-carnet-tone-1..12`. **Règle visuelle `Critique` / retard (`Q14`) :** seul un élément actif **`Urgent` ET en retard** passe en priorité dynamique `Critique` ; pour les **autres éléments en retard**, la bordure et le badge conservent la couleur de leur priorité mais leur **Date principale** prend la couleur `Critique`.
- **Boutons 3D biseautés WCAG AA (`5.02–17.85:1`, `translateY(1px)` au clic, zéro `scale()`) :** dégradés `neutral`/`primary`/`success`/`danger` par thème (`dark`, `light`, `forest`, `leger`) + `--cami-btn-3d-shadow{,-hover,-active}` définis en source unique dans `src/theme/tokens.css`.

### 2.5. Typographie, 3 profils de densité, agrandissement dissocié, couches `z-index`, micro-cache anti-flash, accessibilité socle & impression A4 en dialogue unique
- **Typographie système hors-ligne (`0 Ko`) :** `system-ui`, échelle `12/13/14/17/22 px`, `line-height: 1.45`.
- **3 densités appareil (`compact` | `normal` | `comfort`) :** Portée 2 (`local_device_kv`), plancher `>= 44×44 px` sous `@media (pointer: coarse)`.
- **Agrandissement dissocié (`Option A-Zoom` + `G1` + pincement `P1`) :** `--cami-scale-data` (`50–200 %`) et `--cami-scale-ui` (`75–150 %`, zéro `transform: scale()`), pas `5 %` + saisie `%`, `[ Réinitialiser 100 % ]`, `Ctrl+0`, panneau unique en Modale 2 + accès rapide dans `Affichage & Filtres` (épinglable en en-tête).
- **Couches `z-index` & Cadrage fixe (`Option 8A`) :** `--cami-z-base: 0` · `header: 100` · `drawer: 200` · `banner: 250` · `selection-bar: 300` · `modal-base: 400` (`+10/niveau`) · `toast: 500` · `critical-alert: 600`. En-tête, bandeaux et barre fixe d'élément actif (`--cami-active-bar-height`) restent hors scroll ; conteneur de vue principal verrouillé à `calc(100dvh - var(--cami-header-total-height) - var(--cami-banner-height) - var(--cami-active-bar-height))` avec `overflow: auto; overscroll-behavior: contain` et en-têtes `sticky` (ascenseurs visibles sous `pointer: fine`, masqués sous `pointer: coarse`).
- **Micro-cache anti-flash (`<= 3` clés `localStorage`) :** `cami_v2_theme`, `cami_v2_accent`, `cami_v2_density`, resynchronisées dès l'éveil de `DataWorker`.
- **Accessibilité & Impression A4 :** `:focus-visible` (`2px solid var(--cami-focus)`), règle globale **`[hidden] { display: none !important; }`** dans `base.css`, `prefers-reduced-motion: reduce`, zoom texte `200 %`, `safe-area-inset-*` ; `print.css` force `#ffffff`/`#000000` sans chrome ; **flux d'impression obligatoirement en une seule modale unifiée** (options + aperçu + `[ Imprimer ]`).

### 2.6. Spécification détaillée des 6 Primitives UI (`src/ui-kit/`) + Style 3D biseauté validé
`100 %` des contrôles interactifs (y compris les composants composites `src/ui-kit/`, modales secondaires, notices et écrans système) s'appuient exclusivement sur ces **`6` primitives UI de base** en TypeScript/DOM natif et sur les classes `.cami-*` actives (zéro classe héritée v1 `btn-action*`) :
1. **`Modal`** (`modal.ts`) : raccordée à `ModalStack`, badge de portée/tampon Carnet, croix `×` (`>= 44×44 px`), `Échap`/`backdrop`, `FocusTrap`, garde *dirty*.
2. **`Button`** (`button.ts`) : style 3D biseauté (`neutral`, `primary`, `success`, `danger`, `ghost`, `icon-only` avec `title` + `aria-label`), états complets (`disabled`, `aria-busy`), zéro `scale()`.
3. **`Field`** (`field.ts`) : `<label for>`, marqueur requis, contrôles natifs, aide, erreur (`aria-invalid`/`aria-describedby`).
4. **`Card`** (`card.ts`) : surface `--cami-surface`, `data-carnet-tone`, `loading="lazy"`, zéro `scale()`.
5. **`Badge`** (`badge.ts`) : `status`, `priority`, `state` (affiché **juste à gauche du badge de statut**), `recurrence`, `counter`, `scope`, `tier` (uniquement aux 3 points catalogue en `E.8`).
6. **`ActionBar`** (`actionBar.ts`) : barre horizontale souple (`flex-wrap`, boutons `>= 44×44 px`, `.trash-icon-svg`), dédiée aux barres de vue et à la barre unique fixe sous l'en-tête.

---

## 3. Modales, Formulaires, Confirmations & Notifications (Niveau 1 `✅ Stabilisé`)

### 3.1. Structure standardisée des modales, pile `ModalStack` & protection anti-perte
- En-tête normé : badge de portée ou tampon de contexte (`Nouvel élément ▸ [ Nom du Carnet ]`), titre clair et croix `×` (`.btn-modal-close`, `>= 44×44 px`) en haut à droite.
- `ModalStack` (`z-index = 400 + index * 10`) raccordé à `NavigationOverlayStack` (`Échap` ignoré si `event.isComposing || event.defaultPrevented`, `backdrop`, Retour Android `5C` via **`1` seule sentinelle** `window.history` mise à jour par `replaceState` entre overlays sans jamais appeler `history.back()` tant que `window.history.state` ne porte pas le marqueur sentinelle actif), `FocusTrap`, blocage scroll arrière-plan, retour focus au déclencheur et garde-fou *dirty* via `ConfirmDialog` interne. **La fermeture par clic sur `backdrop` exige un `pointerdown`/`mousedown` initial sur le `backdrop` lui-même** (tout glisser-relâcher démarré dans le dialogue est ignoré).

### 3.2. Proscription des boîtes système bloquantes & `ConfirmDialog`
- Interdiction formelle de `window.alert()`, `window.confirm()`, `window.open()`.
- `ConfirmDialog` (`confirmDialog.ts`) gère confirmations simples et **doubles confirmations obligatoires** (purge définitive, remplacement `.zip`, archivage externe/scellement, changement modèle d'états, purge `Option B` d'une brique, suppression de Carnet).

### 3.3. Ergonomie des formulaires
- `<label for>` systématique, focus/erreur lisibles hors couleur seule ; interception **`Ctrl+S` / `Cmd+S`** (`preventDefault()`) pour enregistrer la modale au sommet de `ModalStack`.

### 3.4. Système unifié `NotificationStack` (4 niveaux dont `4B`) & retour « Annuler / Rétablir » (`Undo / Redo`)
- Ancré dans un quadrant non concurrent des panneaux contextuels (bas-gauche sur desktop face aux panneaux ancrés à droite) :
  1. **Info / Succès** (`role="status"`, auto-fermant `4 s` + `×`) ;
  2. **Action réversible `Undo / Redo`** (`Annuler` pendant `6 s`, pause au survol/focus + `Ctrl+Z`/`Ctrl+Y`) ;
  3. **Blocage logique expliqué (`blocked`, `4B`)** : bordure `--cami-warning`, 2 lignes `i18n` (**Pourquoi + Comment débloquer**) + bouton raccourci optionnel, **persistant jusqu'à `×` ou clic raccourci** (dédupliqué), et `.cami-callout-explain` en formulaire (`aria-disabled="true"`). **Non-superposition en modale ouverte :** lorsqu'une action échoue dans une modale qui reste ouverte (ex. sélection de dossier local/SAF dans Modale 1 via `.cami-sync-feedback` `role="alert"` placé directement sous les boutons d'action), afficher le retour pédagogique `4B` **exclusivement en ligne dans la modale** sans empiler de toast flottant redondant par-dessus ; sur un flux qui ferme immédiatement la modale avant retour (ex. écran `First-Run`), relayer par `NotificationStack` dédupliqué ;
  4. **Erreur critique** (`role="alert"`, `--cami-z-critical-alert`) : **persistant jusqu'à `×`** (incluant `QuotaExceededError` relié à la jauge disque Modale 2).

---

## 4. Interactions Tactiles, Souris & Déplacement d'Éléments (Niveau 1 `✅ Stabilisé`)

### 4.1. Poignées de déplacement invisibles
- Toutes les poignées visuelles de drag (picots, icônes) sont invisibles ; le glisser-déposer s'active directement depuis la zone de l'élément (clic/toucher prolongé).

### 4.2. Cibles tactiles, pincement tactile (`P1`), zones sûres et usage mobile
- Cibles tactiles `>= 44×44 px` sous `@media (pointer: coarse)` (y compris en densité `compact` ou interface `75 %`), zones sûres `env(safe-area-inset-*)`, distinction propre `touchmove` vs `tap`, masquage des rails d'ascenseur sous `pointer: coarse`. **Tout contrôle interactif sans libellé visible (case de ligne, bouton icône) synchronise `title` avec son `aria-label` (reflétant l'état courant) et, dans un conteneur `draggable="true"`, bloque `dragstart` avec `draggable="false"`.**
- **Pincement à deux doigts (`P1`) :** ajuste uniquement `--cami-scale-data` (`50–200 %`), `touchmove` enregistré avec **`{ passive: false }`**, `preventDefault()` appelé uniquement si `e.touches.length === 2`, désactivé sur champ texte focalisé, pastille `%` éphémère, désactivable en Modale 2.

---

## 5. En-Tête Adaptatif, Menus Allégés & Personnalisables, Barre d'Action Unique Fixe, Écran d'Accueil, Bandeaux Permanents, Progression Fluide & États Vides (Niveau 1 `✅ Stabilisé`)

### 5.1. En-tête respirant (`Option M1-En-tête`), Menus allégés & regroupés, Barre d'action unique fixe, Personnalisation (Utilisateur vs Appareil), Cartouche (`5A`) & Menu Principal `☰`
- **2 barres maximum (`Option M1-En-tête`, suppression définitive des 5 lignes pliables v1) :**
  1. *En-tête principal (`1` ligne PC / `<= 2` lignes mobile `<= 640 px`) :* `#brand-logo` (bascule Ligne 2), Menu `☰`, **Cartouche cliquable `5A`** (teinte `data-carnet-tone`, icône Clay 3D, nom, mention *Lecture seule* si applicable, badge partage masqué en solo, pastille cliquable de sécurité **`H1`** à 4 états `🔓 Non sécurisé` / `🛡️ Verrouillé · Non chiffré` / `🔒 Carnet chiffré` / `🔒 Tous chiffrés` ; sélecteur rapide en liste plate `<= 3` Carnets ou sans catégorie, puis sections pliables par catégorie `A1`/`B1` + `[ + Nouveau Carnet ]` + `[ Réglages de ce Carnet ]`), **compteur global `#header-total-elements`** (`Q5`, parité V1 : feuilles actives globales du Carnet, hors parents WBS et hors occurrences virtuelles, indépendant des filtres/recherches et réagissant uniquement à *Afficher terminées*), et à droite découplage strict `#btn-header-auth` (+ `Reconnecter Drive` sur `401`/`403`) / `#header-sync-badge`. **Les rafraîchissements d'état de fond (`authState`, `syncStatus`) ne referment jamais un popover ouvert par l'utilisateur (`5A`, `☰`, filtres).**
  2. *Barre d'outils de vue repliable (Ligne 2 — **toujours en `icon_only`**, `Q2`) :* aucun libellé texte sur la Ligne 2 (explications affichées **uniquement dans les infobulles `title`/`aria-label`** ; libellés complets réservés aux modales et menus), incluant `+ Nouvel élément` (masqué en lecture seule), sélecteur de vue, **`Affichage & Filtres`** (incluant l'accès rapide au zoom dissocié `Option A-Zoom`), **`Outils`** (incluant `Vérifier les doublons`), Corbeille (`.trash-icon-svg` + badge compteur, masqué en lecture seule) et le bouton micro `quick_voice` (`26B`) **exclusivement à son extrême droite** (`Q6`).
- **Barre d'action unique fixe sous l'en-tête & Plier/Déplier conservé (`Arbitrage n°25`) :** clic titre/chevron plie/déplie (`expandedIds`, cases *Terminer* et *Sélection* isolées) ; déplier désigne `activeRecordId` (`data-active-element="true"`, `aria-current="true"`, encadré `2px solid var(--cami-accent)`, zéro `scale()`) ; une seule barre figée hors scroll (élément actif **ou** multi-sélection) ; `selectedIds` jamais réinitialisé par un dépliage (bouton **`[ ← Sélection (N) ]`** pour revenir ; double-clic PC ouvre *Modifier*).
- **Personnalisation Menus :** composition/ordre/pré-réglages (`Épuré`/`Complet`/`Personnalisé`, boutons système verrouillés) en **Modale 1** (`user_profile`, synchronisé) ; libellés (`Icône + Texte` / `Icône seule` / `Texte seul`, hors Ligne 2 toujours `icon_only`) en **Modale 2** (appareil) ; débordement automatique dans `…` sur mobile sans écraser la config synchronisée.
- **Menu Principal `☰` exact (tiroir gauche, zéro « Santé », zéro bouton grisé) :** (1) *Mes Carnets*, (2) *Réglages* (`Préférences générales & Synchro` · `Réglages de cet appareil & Diagnostic` · `Référentiels partagés`), (3) *Sauvegarde & Aide* (`Sauvegarder / Restaurer (.zip)` · `Guide de démarrage ↗` `<a target="_blank" rel="noopener noreferrer">`), (4) pied discret `Cami le Carmalin · v<APP_VERSION>` (**`5` clics rapides** basculent le Mode Développeur local). Double accès Corbeille (Modale 3 + barre d'outils).

### 5.2. Tiroirs, panneaux repliables & sélecteur d'archétypes en 2 onglets
- Filtres/outils secondaires en tiroirs repliables (`--cami-z-drawer`, fermables via Retour Android `5C`). Sélecteur de création d'archétypes en **2 onglets** (*Particuliers & Famille* | *Petites entreprises & Indépendants*) + filtre rapide.

### 5.3. Écran d'Accueil au Premier Lancement (`First-Run`) & Conseil d'installation navigateur
- Carte centrale bienveillante (zéro login ni mot de passe imposé) : logo, version, `firstRun.welcome_subtitle` (*« Organisez tous vos Carnets personnels et professionnels : gratuit à vie sur la base essentielle (sans compte imposé), utilisable hors ligne ou synchronisé, et évolutif selon vos besoins. »*), `firstRun.free_promise` (*« Autonome même sans Internet : vos données restent sous votre contrôle, sur cet appareil et sur vos supports de synchronisation. »*), champs facultatifs **Nom affiché** + **Adresse e-mail principale** suivis de la mention obligatoire de confidentialité locale, actions `[ + Créer mon premier Carnet ]`, `[ J'ai déjà mes données (Restaurer / Synchroniser) ]`, `[ Importer une sauvegarde v1 ou externe ]`, lien Documentation HTML et conseil discret d'installation PWA (masqué en `standalone`/natif).

### 5.4. Les 3 Bandeaux permanents hiérarchisés, Écrans de blocage `OPFS`, États vides & Indicateur de Progression Fluide (`10ᵉ` brique obligatoire `progress-feedback`)
- **3 Bandeaux permanents (`--cami-z-banner`) par priorité :** (1) Reprise multi-onglets OPFS, (2) Mise à jour PWA prête (différé si modale de saisie ouverte), (3) Lecture seule post-expiration (`E.8`, absent du DOM avant livraison).
- **3 Écrans de blocage OPFS (`ARCHITECTURE_TECHNIQUE §12.4`) :** `http://`, navigateur trop ancien, ou stockage local bloqué (navigation privée vs historique/cookies par navigateur + `[ Réessayer après réglage ]`).
- **États vides socle :** icône sobre, phrase claire et `1` action principale (masquée si lecture seule).
- **Progression fluide (`progress-feedback`, `Q7`) :** délai `250 ms`, lisseur monotone `rAF` 60 fps GPU (`scaleX`/`translateX`), flux continu sans faux `%` sur attentes opaques, **présentation unique minimaliste hors-flux (`position: fixed; bottom: 0`, `CLS = 0`)** affichant la fine ligne bleue + `%`, enrichie d'un discret bouton **`[ Annuler ]`** (`AbortController`) **placé tout à fait à droite sur la même ligne uniquement quand `cancellable === true`** (zéro panneau carte), ARIA `role="progressbar"` + `prefers-reduced-motion`.

---

## 6. Architecture des 4 Modales de Paramètres & Référentiels par Portée (Niveau 1 `✅ Stabilisé`)

### 6.1. Principe des 4 portées et badges visuels obligatoires
- Fin de la méga-modale v1 : séparation en **4 modales autonomes** selon la portée réelle de stockage/synchronisation, chacune arborant un badge `scope` explicite en en-tête.

### 6.2. Découpage exact des 4 Modales & Ventilation des paramètres

| Modale & Portée | Badge `scope` | Accès | Contenu ventilé (31 réglages [`Inventaire`](./INVENTAIRE_PARAMETRAGE.md) + extensions Étape 5) |
| :--- | :--- | :--- | :--- |
| **Modale 1 — Préférences générales & Synchro**<br>*`user_profile` & `app_global_preferences`* | *Synchronisé sur tous vos appareils* | **Menu `☰`** | Profil facultatif (Nom, E-mail principal + mention de confidentialité, **`Adresse e-mail de votre calendrier (.ics)`**), **pastille « Stockage non sécurisé » (`showUnsecuredBadge` / `H1`, `Q20`)**, personnalisation des menus (`Épuré`/`Complet`/`Personnalisé`, `↑/↓`), `root_folder_name`, `DeltaSync` (Dossier local/Drive/SAF dès `#1`, OneDrive/PHP ensuite), rotation `.zip`, Sécurité/Code Maître unique (+ phrase aide-mémoire, Clé Secours `24` car., `adminRecoveryEnvelope`), Sauvegarde/Restauration `.zip`. *(Différés Étape 5, absents du DOM avant livraison : sélecteur `6` langues, multi-utilisateurs/verrouillage profil `U1`, « Parler à Cami », `E.2.2`, Mode Expert `E.7`, *Mon offre* `E.8`.)* |
| **Modale 2 — Réglages de cet appareil & Diagnostic**<br>*`local_device_kv` + `device_profiles[id]`* | *Propre à cet appareil uniquement* | **Menu `☰`** | **Profil d'appareil `Solution 2`** (nom éditable, code court `4` car. hors `0/O/1/I`, reprise 1 clic *Reprendre ce profil* vs *Copier ces réglages*, suppression profils obsolètes), **4 thèmes de couleurs (`100 %` propres à cet appareil, jamais synchronisés, `Q20`)**, densité (`compact`/`normal`/`comfort`), **panneau agrandissement dissocié (`Option A`/`G1`/`P1`)**, libellés boutons *(hors Ligne 2 toujours `icon_only`)*, réglages Calendrier mensuel, fournisseur carte PC (`OpenStreetMap` défaut) + heuristique adresses, dossier local/SAF & consentements capteurs *(verrou solo `U1`/biométrie en Étape 5)*, **Mode Développeur** (`5` clics version), **Diagnostic local** (sans « Santé » : version, OPFS, `PRAGMA quick_check`, jauge disque, `sw.js`, 20 erreurs anonymisées, Copier rapport, `.zip`, Restaurer copie OPFS). |
| **Modale 3 — Réglages du Carnet actif**<br>*`spaces` (`kind = 'carnet'`)* | *Propre au Carnet : `[Nom]`* | **Cartouche `5A`** *(masqué en Lecture seule)* | **5 sous-onglets courts :** (1) *Identité & Accueil* (nom, catégorie + reclassement `A1`, icône Clay 3D, teinte `data-carnet-tone`, régime temporel, vue défaut, masquages indépendants `Terminé`/`Archivable`/Récurrences, DnD/WBS ; visibilité multi-utilisateurs en Étape 5) ; (2) *Saisie & Calendriers* (défauts priorité/statut/responsable/durée, limites médias, horaires/capacité) ; (3) *Impression, Exports & Métier* (format/orientation/marges/photos/notes, tableur, devise, intérêts, barème km, report auto) ; (4) *Statuts & Modules* (8 statuts verrouillés + ajouts libres, rôles acteurs `4.3`, *Sélection de modules* — briques optionnelles uniquement ; `12` briques `alwaysActive` visibles en lecture seule uniquement en Mode Développeur) ; (5) *Actions du Carnet* (Corbeille, `Vérifier les doublons`, notice particulière, export, suppression double confirmation ; Archives dès livraison). |
| **Modale 4 — Référentiels partagés**<br>*`shared_catalog` + `owner_carnet_id IS NULL`* | *Partagé entre tous vos Carnets* | **Menu `☰`** | **3 Modules Transversaux :** (1) **Personnes physiques** (`person_physical`, `user_relations[]`, affiliations N-à-N), (2) **Personnes morales** (`person_legal`, `user_relations[]`, vue miroir affiliés), (3) *(Étape 5 si brique active)* **Ressources partagées** (`shared_resource` + catégories). Plus listes partagées : catégories de Carnets, types de rôles d'acteurs (`4.3`), rôles vis-à-vis de l'utilisateur, lieux, destinataires `.ics`. |

---

## 7. Extensions UI Vivantes (Niveau 2 — Enrichi à l'usage aux Étapes 4 et 5)

Spécifications détaillées Étape 5 : [`SPECIFICATIONS_FONCTIONNELLES §5, §8, §10–§11`](./SPECIFICATIONS_FONCTIONNELLES.md).
- **Modale d'édition d'élément responsive (`6` gabarits dès `4.1`, `Option G1-A`) :** `1` col. Smartphone/Tablette portrait (`<= 768 px`), `2` cols PC/Tablette paysage/Smartphone paysage (`max-height: 500px`, en-tête/pied non figés), `Ctrl+S`, garde *dirty*, `[ Supprimer ]` à gauche (`!readOnly`) / `[ Annuler ]` + `[ Enregistrer ]` à droite. Bloc haut visible sans clic : `Titre`, `Description` (`textarea` 2 l. auto-extensible), `Statut` + `Priorité` (+ futur `État` à gauche du statut), **Temps & Durées** (`time_mode`, `start_local`/`end_local`, `due_local`, `Durée prévue`/`réelle`, alerte capacité). Sections `<details>` (fermées si vides, ouvertes si renseignées) : Rappels multiples, WBS (+ proposition guidée), Catégories, Récurrence, Liens (`3` états), Champs libres, Notes privées + ligne lecture seule `Créé le … · Modifié le …`.
- **États vides Carnet `#1` & Corbeille (`4.1`, `G.3`) :** dissociation stricte d'`includeTrashed` hors `hasFilters`, **5 états vides** distincts : (1) vide `!readOnly` (`[ Créer un élément ]`), (2) vide `readOnly` (zéro bouton écriture), (3) masqués par défaut `Terminé`/`Archivable` (`[ Afficher les éléments masqués ]` + `[ Créer ]`), (4) filtres actifs sans résultat (`[ Réinitialiser les filtres ]`), (5) Corbeille vide (`.trash-icon-svg`, `[ Retour au Carnet ]`, jamais *Créer*).
- **`Affichage & Filtres`, Zoom `P1.1` & Accessibilité / Tactile (`4.1`, `G.4` & `I.13`) :** panneau `Affichage & Filtres` en popover desktop (`aria-expanded`/`aria-controls`) et feuille basse `bottom-sheet` mobile (`<= 640 px`) incluant le bloc `createZoomControlPanel` visible dès l'ouverture (épinglable en en-tête) ; **cycle complet du focus clavier** sur tout popover/tiroir/modale (focus intérieur à l'ouverture, fermeture `Échap`/clic extérieur avec retour du focus au déclencheur) ; pincement `P1` (`touch-action: pan-y`, `preventDefault()` uniquement si `touches.length === 2`).
- **Dédoublonnage (`4.1/4.4`, `G.2`) :** alerte douce `.cami-callout-explain` à la création si doublon proche ; assistant 3 catégories (*Vrais* pré-cochés, *Faux* ignorés, *Suspects* jamais pré-cochés, 2 cols PC / écarts empilés mobile, défaut sécuritaire *Tout conserver* [`dismissed_duplicate_pairs`], *Garder A/B*, *Fusionner* en `1` `Undo`, *Relier*, isolation `vault_scope` et `Lecture seule`).
- **`interactive-entities` & `ShareChannelsPanel` (`4.x`, `I.11`) :** menu contextuel sur `url`/`email`/`phone`/`address` sans `window.open` (`<a target="_blank" rel="noopener noreferrer">`), heuristique `6` langues strictement en rendu lecture (jamais dans `<input>`/`<textarea>`), garde `vault_scope` Fail-Closed ; `ShareChannelsPanel` unifié (feuille OS prioritaire, `sms:` iOS `&body=` vs Android/PC `?body=`, repli si `> 1 500` car., `Titres + Dates` cochés par défaut).
- **Rappels PWA, `remote_stub` & Liens `(Archivé)` (`4.1+`, `I.8`, `I.10`) :** bannière persistante `NotificationStack` (`[ Ouvrir ]`, `[ Reporter ]`, `[ Marquer vu ]`), `Notification` Web opt-in (zéro titre `vault_scope`) ; `remote_stub` affiche vignette locale ou icône MIME sans image cassée ; liens distinguent `(Archivé)` de `(Élément supprimé)`.
- **Dictée vocale rapide `Nouveau` (`4.1e`, `Q6`) :** exception validée au masquage `§1.3` — le bouton micro (icône Clay 3D `26B`) reste **toujours visible** (hors Lecture seule et Corbeille) **à son unique emplacement strict : sur la Ligne 2 (barre d'outils d'en-tête), à son extrême droite, et nulle part ailleurs**, chargé en `import()` paresseux au clic (`0` o au boot) ; crée directement un élément au statut **`Nouveau`** (`statusCode: 'nouveau'`) via `CommandBus` (`1` `Undo`), avec anti-doublon, timeout d'inactivité et `AbortSignal`, et bascule proprement vers la modale de saisie manuelle rapide (`voiceQuickCreateModal`) lorsque `SpeechRecognition` est absent, refusé, hors-ligne ou sans parole (zéro `window.alert`).
- **Extensions différées Étape 5 (absentes du DOM avant livraison) :** *Carnet combiné* (`E.5` : superposition 0 copie, teinte/pastille source, volet `Sans date (N)`), *Calendrier mensuel* (`4.3`/`E.5` : 3 modes hauteur par appareil + zooms), *Export `.txt`/Copier*, *Verrouillage démarrage & Dépannage Admin* (`E.6`), *Carnets multitables* (`E.7` : onglets tables absents sur mono-table, Maître ➔ Détail, `10ᵉ` Vue Tableau, Vue Arbre, aperçu Schéma), *Éditeur `computed-fields`* (infobulle Excel, `2` notices HTML, audit `6` points, sélecteur `3` onglets) et composants riches audio/vidéo/gabarits spécialisés (`SPECIFICATIONS_FONCTIONNELLES §5, §8, §10`).
