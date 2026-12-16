# Règles Officielles d'Ergonomie et d'Interface Utilisateur (UI / UX) — « Cami le Carmalin »

> **RÔLE DE CE FICHIER (APPELÉ DEPUIS `/REGLES_PROJET.md §2.0` ET `/regles-evolutions/REGLES_EVOLUTIONS.md §1.3`) :**
> Ce document rassemble et formalise en source unique l'ensemble des règles d'ergonomie, de design visuel, de chartes graphiques, de gestion des modales, des menus, des poignées invisibles et des interactions tactiles/souris du projet *Cami le Carmalin* *(ex-Mes Agendas Autonomes)*.
> **Structure en 2 niveaux (Mode Incrémental Utilisable) :**
> - **Niveau 1 — Charte Socle UI (`Sections 1 à 6`) :** **`✅ Stabilisé — Atelier 2A (14/12/2026)`** *(Point de Stabilisation réouvrable à tout moment jusqu'au verrouillage final global ; socle normatif complet prêt pour l'Étape 3)*.
> - **Niveau 2 — Extensions UI Vivantes (`Section 7`) :** enrichi et ajusté à l'usage durant les Étapes 4 et 5 (composants multi-médias riches, raccourcis avancés, gabarits des 6 familles d'écrans et sorties A4 / HTML spécialisées) après accord ponctuel du développeur.
> **Gouvernance :** sans plafond global de lignes (`REGLES_EVOLUTIONS.md §1.3`). Lors de toute tâche touchant à un élément visuel, consulter cette table puis lire intégralement toute section marquée `[Transversal]` ainsi que chaque section dont la `Portée` correspond au composant modifié.

---

## Table des matières

- **1. Principes Cardinaux d'Ergonomie & Sobriété Visuelle (Niveau 1 `✅ Stabilisé`)** — *`[Transversal]` Portée : vocabulaire « élément / sous-élément » et « Carnet », écrans aérés, vignettes légères, zéro bouton grisé factice & affichage catalogue des étages tarifaires (Option A), zéro emoji corbeille `🗑️`, zéro zoom `scale()`, empreinte visuelle par Carnet (`data-carnet-tone`) et inspirations ergonomiques*
  - 1.1. Règle absolue de vocabulaire métier
  - 1.2. Aération visuelle, divulgation progressive et médias légers
  - 1.3. Interdiction des options grisées factices & Affichage « Catalogue uniquement » des Étages supérieurs (Option A)
  - 1.4. Invariants graphiques et vectoriels
  - 1.5. Empreinte visuelle par Carnet (`VisualSignature` & 12 teintes nommées)
  - 1.6. Inspirations ergonomiques de référence (Étape 2)
- **2. Thèmes Graphiques, Design Tokens CSS Natifs, Densité, Couches & Primitives UI (Niveau 1 `✅ Stabilisé`)** — *`[Transversal]` Portée : 4 thèmes officiels (`dark`, `light`, `forest`, `leger`) avec ratios WCAG AA vérifiés, correspondance migration v1, boutons 3D biseautés WCAG AA, jetons des 8 Statuts verrouillés (dont `Archivable` sarcelle) & 5 Priorités, typographie système hors-ligne, 3 profils de densité, hiérarchie `z-index`, micro-cache anti-flash `<= 3` clés, accessibilité socle, `@media print` A4 et 6 Primitives UI (`src/ui-kit/`)*
  - 2.1. Thèmes officiels supportés & correspondance de migration `v1 ➔ v2`
  - 2.2. Spécifications du Thème « Léger » & du Thème « Forêt »
  - 2.3. Accès unifié aux thèmes
  - 2.4. Catalogue officiel des Design Tokens CSS natifs (`src/theme/tokens.css`, WCAG AA vérifié)
  - 2.5. Typographie, 3 profils de densité, couches `z-index`, micro-cache anti-flash, accessibilité socle & `@media print`
  - 2.6. Spécification détaillée des 6 Primitives UI (`src/ui-kit/`) + Style 3D biseauté validé
- **3. Modales, Formulaires, Confirmations & Notifications (Niveau 1 `✅ Stabilisé`)** — *`[Transversal]` Portée : pile multi-modales `ModalStack` + Retour Android (`5C`), bouton `×`, touche `Échap`, `FocusTrap`, garde-fou formulaire modifié (`dirty`), interdiction `window.alert`/`confirm`/`open`, dialogues `ConfirmDialog` (simple & double confirmation), ergonomie des formulaires et `NotificationStack` 4 niveaux (Info, Toast `Annuler` `6 s`, Blocage logique expliqué `4B` persistant `×` + encart formulaire, Erreurs critiques persistantes `×`)*
  - 3.1. Structure standardisée des modales, pile `ModalStack` & protection anti-perte
  - 3.2. Proscription des boîtes système bloquantes & `ConfirmDialog`
  - 3.3. Ergonomie des formulaires
  - 3.4. Système unifié `NotificationStack` (4 niveaux dont `4B`) & retour « Annuler / Rétablir » (`Undo / Redo`)
- **4. Interactions Tactiles, Souris & Déplacement d'Éléments (Niveau 1 `✅ Stabilisé`)** — *Portée : poignées de déplacement invisibles, glisser-déposer naturel, cibles tactiles mobiles `>= 44 × 44 px`, zones sûres `safe-area-inset` et prévention des clics pendant le scroll*
  - 4.1. Poignées de déplacement invisibles
  - 4.2. Cibles tactiles, zones sûres et usage mobile
- **5. En-Tête Adaptatif, Menus Allégés & Personnalisables, Écran d'Accueil, Bandeaux Permanents & États Vides (Niveau 1 `✅ Stabilisé`)** — *Portée : en-tête `1` ligne PC / `2` lignes smartphone (`Option M1` sans 5 lignes pliables ni DnD direct), menus allégés (`3–5` actions + `2` boutons généraux `Affichage & Filtres` / `Outils`), personnalisation synchronisée par profil utilisateur (Modale 1) vs libellés par appareil (Modale 2), cartouche sélecteur rapide `5A`, Menu Principal `☰` exact sans « Santé » + raccourci Mode Développeur (`5` clics version), Retour Android `5C`, découplage `#btn-header-auth` / `#header-sync-badge`, tiroirs repliables, sélecteur d'archétypes en 2 onglets, Écran d'Accueil + conseil d'installation navigateur, 3 bandeaux permanents + 3 écrans OPFS bloqué, accès Corbeille, états vides et chargement discret*
  - 5.1. En-tête respirant (`Option M1`), Menus allégés & regroupés, Personnalisation (Utilisateur vs Appareil), Cartouche (`5A`) & Menu Principal `☰`
  - 5.2. Tiroirs, panneaux repliables & sélecteur d'archétypes en 2 onglets
  - 5.3. Écran d'Accueil au Premier Lancement (`First-Run`) & Conseil d'installation navigateur
  - 5.4. Les 3 Bandeaux permanents hiérarchisés, Écrans de blocage `OPFS`, États vides & Chargement discret
- **6. Architecture des 4 Modales de Paramètres & Référentiels par Portée (Niveau 1 `✅ Stabilisé`)** — *`[Transversal]` Portée : fin de la « méga-modale » v1, badges explicites de portée, ventilation exhaustive des 26 paramètres + Profil utilisateur `.ics` & Menus (Modale 1), Libellés & Mode Développeur (Modale 2), Statuts/Modules obligatoires vs optionnels (Modale 3), 2 Annuaires partagés Personnes physiques / Personnes morales + relations utilisateur (Modale 4) et double accès Corbeille*
  - 6.1. Principe des 4 portées et badges visuels obligatoires
  - 6.2. Découpage exact des 4 Modales & Ventilation des paramètres
- **7. Extensions UI Vivantes (Niveau 2 — Enrichi à l'usage aux Étapes 4 et 5)** — *Portée : composants riches multi-médias audio/vidéo/documents, raccourcis clavier avancés, gabarits visuels des 6 familles d'écrans et sorties A4 / HTML spécialisées (ouvert jusqu'au verrouillage final)*

---

## 1. Principes Cardinaux d'Ergonomie & Sobriété Visuelle (Niveau 1 `✅ Stabilisé`)

### 1.1. Règle absolue de vocabulaire métier
- Emploie exclusivement les termes **« élément / sous-élément »** (jamais *« tâche / sous-tâche »*) dans l'intégralité des textes visibles de l'interface : libellés, boutons, titres de modales, infobulles, messages de confirmation, impressions et exports.
- En évolution cible (`Cami le Carmalin`), chaque modèle porte le nom générique **« Carnet »** *(ex. « Créer un Carnet »)* ; les vues temporelles s'appellent des **« Calendriers »**, et le mot **« Agenda »** n'est plus réservé par le système (nom d'usage éventuel pour de futurs carnets à grille horaire précise).
- **Centralisation des libellés (`src/i18n/fr.json`) :** tous les textes visibles de la v2 sont appelés via le micro-dictionnaire `t('cle')` (`ANNEXE_2 §1`) pour garantir mécaniquement la cohérence du vocabulaire et préparer le multi-langues, sans afficher aucun sélecteur de langue tant que seul le français est actif (`§1.3`).

### 1.2. Aération visuelle, divulgation progressive et médias légers
- Les écrans doivent être aérés, épurés et respirants, sans surcharge d'informations ou de commandes secondaires, en évitant de multiplier les boutons redondants ou points d'entrée en double pour une même action.
- **Divulgation progressive (`Mode Simple` par défaut vs futur `Mode Expert`) :** les vues et formulaires présentent en premier plan les champs et actions essentiels (3 à 5 champs principaux adaptés au type de Carnet) ; la création simple de Carnets, Modèles personnels et champs utiles reste guidée en quelques clics sans jargon, tandis que les capacités créatives avancées (Studio de Carnet Expert, Modules déclaratifs, formules, règles) restent totalement masquées derrière l'activation volontaire du **Mode Expert** (uniquement une fois son jalon livré, `§1.3`).
- **Affichage allégé des médias (Images, Audio, Vidéo, Documents) :** les listes, tableaux et galeries chargent et affichent exclusivement des vignettes optimisées (`loading="lazy"`) ou des badges compacts de durée/type (audio/document) ; le média original pleine résolution ou le flux audio/vidéo n'est chargé en mémoire qu'à la demande explicite lors de l'ouverture/lecture, avec libération immédiate à la fermeture [`ANNEXE_2_ARCHITECTURE_TECHNIQUE.md §5 & §10`](./ANNEXE_2_ARCHITECTURE_TECHNIQUE.md).

### 1.3. Interdiction des options grisées factices & Affichage « Catalogue uniquement » des Étages supérieurs (Option A)
- **Règle stricte anti-éléments factices :** interdiction absolue de livrer à l'utilisateur des boutons, icônes, options ou entrées de menu grisées avec mention « réservé pour développement ultérieur » (y compris tout interrupteur « Mode Expert » ou section « Offre & Licence » avant l'implémentation réelle de son jalon).
- Toute commande affichée à l'écran doit être pleinement implémentée, testée et fonctionnelle sur l'appareil courant. En particulier, les boutons de capture micro/caméra ou d'acquisition automatique par capteur matériel (podomètre, GPS, NFC…) ne s'affichent **que si la capacité est détectée et supportée sur l'appareil courant**, avec repli transparent en saisie manuelle ou import local. Une fonctionnalité en cours de conception ou non finalisée ne doit pas apparaître dans le DOM.
- **Distinction pour les étages tarifaires disponibles (`Jalon E.8`, Option A « Catalogue uniquement » validée) :** une fonctionnalité **déjà développée, testée et livrée** appartenant à un étage supérieur non encore débloqué reste **totalement absente des barres d'actions quotidiennes** (zéro cadenas intrusif, zéro harcèlement publicitaire). Elle est présentée proprement et uniquement aux **3 points de catalogue dédiés** — le *Sélecteur de Carnets*, la modale *Sélection de modules* et la section *« Mon offre, Licence & Services »* (Modale 1 *Préférences générales*) — accompagnée d'un badge discret d'étage (`Plus`, `Complet`, `Expert`) et d'une action claire *Découvrir / Essayer 30 jours / Débloquer*. En cas d'expiration ou de descente d'étage, un bandeau non bloquant rappelle que le Carnet concerné reste pleinement consultable et exportable en lecture seule.

### 1.4. Invariants graphiques et vectoriels
- **Zéro caractère ou emoji corbeille `🗑️` :** utilise exclusivement l'icône vectorielle SVG `.trash-icon-svg` colorée via `--cami-danger`.
- **Aucun effet de grossissement `scale()` :** interdiction de tout effet d'agrandissement `scale()` au survol (`:hover`) ou au toucher sur les boutons, cartes ou éléments interactifs (à la seule exception ludique du logo `#brand-logo`, automatiquement neutralisée sous `prefers-reduced-motion: reduce`).
- Les retours visuels d'interaction s'effectuent par de légères variations de teinte d'arrière-plan, de bordure ou d'ombre biseautée/douce (`--cami-btn-3d-shadow-hover`, `--cami-btn-3d-shadow-active`).
- **Icônes dédiées et distinctes :** chaque nouvelle commande ou brique reçoit une icône vectorielle Clay 3D visuellement distincte (jamais réutilisée à contre-emploi) avec infobulle explicite (`title` / `aria-label`) ; sur une barre déjà dense, un bouton icône seule (`§4.2`) peut être utilisé dès lors que le pictogramme et son infobulle restent immédiatement compréhensibles.

### 1.5. Empreinte visuelle par Carnet (`VisualSignature` & 12 teintes nommées)
- Chaque Carnet affirme son identité propre par un **liseré supérieur d'accentuation**, un **cartouche d'en-tête cliquable** `[ Icône Clay 3D + Nom ]` et un **tampon de contexte** rappelé dans chaque modale métier (`Nouvel élément ▸ [ Nom du Carnet ]`).
- **Compatibilité stricte avec le garde-fou anti-couleurs en dur (`architectureGuard.test.ts`) :** aucune vue ni aucun contrôleur ne doit coder de couleur hexadécimale en dur ; la couleur d'identité d'un Carnet est stockée sous forme d'un identifiant symbolique de palette **`data-carnet-tone="1"` à `"12"`** résolu exclusivement par les variables `--cami-carnet-tone-1` à `--cami-carnet-tone-12` dans `src/theme/tokens.css` (adaptées automatiquement aux polarités sombres et claires).
- Les vues temporelles associées s'intitulent **« Calendriers »** (le mot *Agenda* n'étant plus réservé par le système).

### 1.6. Inspirations ergonomiques de référence (Étape 2)
Pour la consolidation visuelle de la nouvelle interface, les références suivantes guident les choix ergonomiques sans alourdir l'écran :
- **Notion & Craft (Modularité et Vues) :** blocs fluides, divulgation progressive et bascule naturelle entre vue Liste, Cartes/Galerie et Calendriers.
- **Apple Reminders & Things 3 (Clarté et Tactile) :** listes aérées, typographie hiérarchisée, pastilles nettes et manipulation immédiate au doigt sur smartphone.
- **Google Calendar & TimeTree (Lisibilité calendaire) :** grilles temporelles claires sans troncature de texte, séparateurs de journées distincts et badges colorés lisibles.
- **Tricount & Splitwise (Simplicité d'équité) :** matrices de soldes limpides indiquant en un coup d'œil *« qui doit combien à qui »* sans jargon comptable.
- **Obsidian & Bear (Sobriété et Liens) :** fiches de notes épurées avec séparateurs fins et liens croisés cliquables entre un bien, une personne et un Carnet.

---

## 2. Thèmes Graphiques, Design Tokens CSS Natifs, Densité, Couches & Primitives UI (Niveau 1 `✅ Stabilisé`)

### 2.1. Thèmes officiels supportés & correspondance de migration `v1 ➔ v2`
L'application supporte **4 thèmes officiels** commutables via l'attribut racine `data-theme` sur `<html>` :
1. **Sombre (`data-theme="dark"`) :** fond nocturne profond, textes très lisibles, contrastes reposants pour faible luminosité (`color-scheme: dark`).
2. **Clair (`data-theme="light"`) :** fond clair classique haute lisibilité, textes ardoise foncée (`color-scheme: light`).
3. **Forêt (`data-theme="forest"`) :** palette **sombre végétale profonde** aux accents émeraude reposants (`color-scheme: dark`, validé en Atelier `2A`).
4. **Léger (`data-theme="leger"`) :** thème intermédiaire tempéré (« ni trop sombre, ni trop clair », `color-scheme: light`).
- **Migration transparente depuis la `v1` (`carnet1LegacyMigrator.ts`) :** les anciens identifiants `v1` sont automatiquement convertis sans perte : `sombre ➔ dark`, `clair ➔ light`, `leger ➔ leger` (tout identifiant inconnu retombe défensivement sur `dark`).

### 2.2. Spécifications du Thème « Léger » & du Thème « Forêt »
- **Thème « Léger » (`data-theme="leger"`) :**
  - *Fonds tempérés :* palette pierre douce, lin et ardoise claire (`#dfe5ee` / `#edf1f7`) évitant l'éblouissement d'un fond blanc pur `#ffffff`.
  - *Contrastes renforcés :* interdiction stricte des textes en blanc, jaune clair ou teintes délavées sur les fonds clairs ; tous les textes, libellés, compteurs et icônes textuelles s'assombrissent automatiquement (`#0f172a`, `#1e293b`, `#334155`) pour assurer des ratios `>= 8.4:1`.
- **Thème « Forêt » (`data-theme="forest"`) :**
  - *Fonds végétaux profonds :* surfaces sapin sombre (`#0d1a16` / `#142620` / `#1c332b`) sans saturation fatigante, bordures de contrôle lisibles (`#5b8273`, `>= 3.14:1`) et accent émeraude lumineux (`#34d399` en texte/focus, `#047857` en fond de bouton plein avec texte `#ffffff`).
- **Conformité WCAG 2.1 AA universelle (les 4 thèmes) :** ratio minimal garanti **`>= 4.5:1`** pour tout texte courant et libellé de bouton (y compris aux **deux extrémités** de chaque dégradé 3D biseauté) et **`>= 3.0:1`** pour les bordures de champs interactifs (`--cami-border-strong`), anneaux de focus (`--cami-focus`) et grands titres.

### 2.3. Accès unifié aux thèmes
- Les 4 thèmes officiels (`Sombre`, `Clair`, `Forêt`, `Léger`) sont accessibles de manière homogène dans la **Modale 1 (*Préférences générales & Synchronisation*)**, avec aperçu immédiat à la sélection et synchronisation dans `spaces` (`app_global_preferences`) + micro-cache anti-flash.

### 2.4. Catalogue officiel des Design Tokens CSS natifs (`src/theme/tokens.css`, WCAG AA vérifié)
- **CSS natif pur (`src/theme/*.css`, zéro Tailwind) & Zéro couleur codée en dur :** toutes les Vues (`src/views/`), Briques (`src/briques/`) et Primitives (`src/ui-kit/`) consomment exclusivement les variables CSS sémantiques préfixées **`--cami-*`** définies dans `src/theme/tokens.css` (verrouillé mécaniquement par `architectureGuard.test.ts`).
- **Séparation structurelle WCAG AA :** les jetons distinguent systématiquement la couleur d'accentuation sur surface (`--cami-accent`) du couple fond/texte des boutons pleins (`--cami-accent-solid` / `--cami-accent-on-solid`), ainsi que les séparateurs subtils (`--cami-border`) des bordures de contrôles interactifs (`--cami-border-strong >= 3.0:1`).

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

- **Jetons des 8 Statuts système verrouillés (`--cami-status-<id>-bg` / `-fg` / `-border`, vérifiés `6.38:1` à `12.52:1`) :**
  - *Polarité sombre (`dark`, `forest`) :* `Activé` (`#0c4a6e` / `#bae6fd`), `Nouveau` (`#422006` / `#fef08a`), `En attente` (`#3b0764` / `#e9d5ff`), `Bloqué` (`#450a0a` / `#fecaca`), `Reporté` (`#431407` / `#fed7aa`), `Terminé` (`#052e16` / `#bbf7d0`), **`Archivable` *(Sarcelle)* (`#042f2e` / `#99f6e4`, `11.48:1`, bordure `#14b8a6`)**, `Supprimé` (`#1e293b` / `#cbd5e1`).
  - *Polarité claire (`light`, `leger`) :* `Activé` (`#e0f2fe` / `#075985`), `Nouveau` (`#fef3c7` / `#78350f`), `En attente` (`#f3e8ff` / `#581c87`), `Bloqué` (`#fee2e2` / `#991b1b`), `Reporté` (`#ffedd5` / `#9a3412`), `Terminé` (`#dcfce7` / `#14532d`), **`Archivable` *(Sarcelle)* (`#ccfbf1` / `#115e59`, `6.73:1`, bordure `#0f766e`)**, `Supprimé` (`#e2e8f0` / `#334155`).
- **Jetons des 5 Priorités, Récurrence, WBS & 12 teintes de Carnet :**
  - Jetons dédiés `--cami-prio-{normale,important,urgent,critique,super}-{bg,fg,border}`, `--cami-recurrence-{bg,fg,border}`, `--cami-tree-{branch,leaf}-{bg,border,fg}` et `--cami-carnet-tone-1` à `--cami-carnet-tone-12` (`VisualSignature`, `§1.5`).
- **Jetons des boutons 3D biseautés validés (WCAG AA garanti en haut ET en bas de chaque dégradé, ratios vérifiés `5.02:1` à `17.85:1`) :**
  - *`dark` :* `neutral` (`#3b4d68` ➔ `#253449`, texte `#f8fafc`), `primary` (`#0369a1` ➔ `#075985`, `#ffffff`), `success` (`#047857` ➔ `#065f46`, `#ffffff`), `danger` (`#c24124` ➔ `#991b1b`, `#ffffff`).
  - *`light` :* `neutral` (`#ffffff` ➔ `#dfe7f2`, texte `#0f172a`), `primary` (`#1d4ed8` ➔ `#1e40af`, `#ffffff`), `success` (`#15803d` ➔ `#166534`, `#ffffff`), `danger` (`#b91c1c` ➔ `#991b1b`, `#ffffff`).
  - *`forest` :* `neutral` (`#27473b` ➔ `#183028`, texte `#f0f7f4`), `primary` (`#047857` ➔ `#065f46`, `#ffffff`), `success` (`#15803d` ➔ `#14532d`, `#ffffff`), `danger` (`#b91c1c` ➔ `#991b1b`, `#ffffff`).
  - *`leger` :* `neutral` (`#f1f5f9` ➔ `#cfd9e7`, texte `#0f172a`), `primary` (`#1d4ed8` ➔ `#1e3a8a`, `#ffffff`), `success` (`#047857` ➔ `#064e3b`, `#ffffff`), `danger` (`#b91c1c` ➔ `#7f1d1d`, `#ffffff`).
  - Ombres biseautées dédiées : `--cami-btn-3d-shadow`, `--cami-btn-3d-shadow-hover`, `--cami-btn-3d-shadow-active` (enfoncement visuel au clic via `translateY(1px)` + ombre interne, **zéro `scale()`**).

### 2.5. Typographie, 3 profils de densité, couches `z-index`, micro-cache anti-flash, accessibilité socle & `@media print`
- **Typographie 100 % système hors-ligne (`0 Ko` de police distante) :** `--cami-font-sans: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`, échelle `--cami-font-xs: 12px`, `--cami-font-sm: 13px`, `--cami-font-md: 14px`, `--cami-font-lg: 17px`, `--cami-font-xl: 22px`, `--cami-line-height: 1.45`.
- **3 profils de densité par appareil (`data-density="compact" | "normal" | "comfort"`) :** stockés en **Portée Appareil courant** (jamais écrasés par la synchro d'un autre format d'écran), modifiant `--cami-space-1` à `--cami-space-6`, les marges internes des cartes/lignes et la hauteur des champs, tout en imposant un **plancher tactile absolu `>= 44 × 44 px`** sous `@media (pointer: coarse)`.
- **Rayons & ombres de surfaces :** `--cami-radius-sm: 5px`, `--cami-radius-md: 8px`, `--cami-radius-lg: 12px`, `--cami-radius-full: 9999px` ; `--cami-shadow-sm`, `--cami-shadow-md`, `--cami-shadow-lg`.
- **Hiérarchie stricte des couches `z-index` :**
  - `--cami-z-base: 0` · `--cami-z-header: 100` · `--cami-z-drawer: 200` · `--cami-z-banner: 250` · `--cami-z-selection-bar: 300` · `--cami-z-modal-base: 400` *(pile dynamique `400 + index * 10`)* · `--cami-z-toast: 500` · `--cami-z-critical-alert: 600`.
- **Micro-cache visuel anti-flash (`src/theme/visualBootCache.ts`, `<= 3` clés jetables dans `localStorage`) :** seules **`cami_v2_theme`**, **`cami_v2_accent`** (`Lot E.2.2`) et **`cami_v2_density`** sont lues de manière synchrone avant le premier affichage pour poser `data-theme` et `data-density` sans flash visuel, puis immédiatement resynchronisées depuis `spaces` (`app_global_preferences`) et le stockage appareil dès l'éveil de `DataWorker`.
- **Accessibilité socle Niveau 1 :** anneau de focus clavier universel `:focus-visible { outline: 2px solid var(--cami-focus); outline-offset: 2px; }`, respect de `@media (prefers-reduced-motion: reduce)` dès le Socle (coupure des transitions et de l'animation `#brand-logo`), support du zoom texte `200 %` sans débordement horizontal, et respect des zones sûres `env(safe-area-inset-*)`.
- **Socle d'impression A4 (`@media print`) :** dès `src/theme/print.css`, force fond `#ffffff`, encre `#000000`, bordures nettes, supprime les ombres 3D/dégradés coûteux en encre et masque automatiquement l'en-tête applicatif, les bandeaux permanents, les toasts, la barre de sélection et les boutons d'action.

### 2.6. Spécification détaillée des 6 Primitives UI (`src/ui-kit/`) + Style 3D biseauté validé
Toutes les primitives sont écrites en **TypeScript pur + DOM natif (`0` framework UI)** avec cycle `mount()` / `unmount()` strict et zéro duplication locale dans les Vues ou Briques :
1. **`Modal` (`src/ui-kit/modal.ts`) :** conteneur standardisé raccordé à la pile `ModalStack` (`§3.1`), intégrant **badge de portée**, **tampon de contexte Carnet**, croix `×` (`.btn-modal-close`, `>= 44×44 px`), fermeture `Échap` / `backdrop`, `FocusTrap` et protection anti-perte sur formulaire modifié.
2. **`Button` (`src/ui-kit/button.ts`) :** conserve officiellement le **style 3D biseauté** hérité de la `v1` (`--cami-btn-*-bg`, `--cami-btn-3d-shadow*`, dégradés WCAG AA vérifiés `§2.4`) dans les variantes `neutral`, `primary`, `success`, `danger`, `ghost` (pour actions secondaires de barre) et `icon-only` (`title` + `aria-label` obligatoires). États complets : repos, survol (variation teinte/ombre uniquement, **zéro `scale()`**), `:focus-visible`, actif (enfoncement biseauté), désactivé (`disabled`) et chargement (`aria-busy="true"`).
3. **`Field` (`src/ui-kit/field.ts`) :** groupe de champ normalisé comprenant `<label for="...">`, marqueur discret si requis, contrôle natif (`text`, `textarea`, `number`, `date`, `time`, `select`, `checkbox`, `switch`) avec icône de sélecteur de date lisible sur les 4 thèmes, texte d'aide et zone d'erreur accessible (`aria-invalid="true"`, `aria-describedby`).
4. **`Card` (`src/ui-kit/card.ts`) :** carte de surface (`--cami-surface`, `--cami-border`), variante interactive/sélectionnable (survol par teinte/bordure sans `scale()`), support du liseré `data-carnet-tone` et chargement différé des vignettes (`loading="lazy"`).
5. **`Badge` (`src/ui-kit/badge.ts`) :** pastille sémantique déclinée en `status` (8 statuts système, dont `Archivable`), `priority`, `state` (Brique `États personnalisés`, affiché **juste à gauche du badge de statut**), `recurrence`, `counter`, `scope` (badge de portée des 4 modales) et `tier` (`Plus`/`Complet`/`Expert`, strictement réservé aux 3 points catalogue en `Jalon E.8`).
6. **`ActionBar` (`src/ui-kit/actionBar.ts`) :** barre horizontale souple (`flex-wrap`, zéro débordement horizontal sur mobile) dédiée aux barres d'outils de vue et à la barre flottante de sélection multiple (`--cami-z-selection-bar`, dégageant toujours la dernière ligne visible), avec boutons `>= 44×44 px` et icône corbeille SVG `.trash-icon-svg`.

---

## 3. Modales, Formulaires, Confirmations & Notifications (Niveau 1 `✅ Stabilisé`)

### 3.1. Structure standardisée des modales, pile `ModalStack` & protection anti-perte
- Toute modale comporte un bandeau d'en-tête clair regroupant un **badge de portée** ou **tampon de contexte** (`Nouvel élément ▸ [ Nom du Carnet ]`), un titre explicite et un bouton de fermeture croix `×` (`.btn-modal-close`, `>= 44×44 px`) positionné en haut à droite.
- **Pile multi-modales (`ModalStack`), Retour mobile/Android (`5C`) & Accessibilité clavier :** plusieurs modales peuvent s'empiler proprement (ex. modale d'édition + sous-modale de confirmation ou sélection de contact), chaque niveau recevant `z-index = 400 + index * 10`. L'appui sur **`Échap`**, le clic sur le `backdrop` ou le **geste/bouton « Retour » mobile/Android** (via `NavigationOverlayStack` partagé entre `ModalStack`, le Menu `☰` et les tiroirs : `history.pushState({ camiOverlayId })` sans modifier l'URL visible, `popstate` dépile uniquement le sommet de pile avec garde anti-boucle) ne ferme que le sommet de la pile. Un **`FocusTrap`** maintient la navigation `Tab` / `Shift+Tab` dans la modale active, le défilement de l'arrière-plan est bloqué et le focus revient automatiquement au bouton déclencheur à la fermeture.
- **Protection contre les modifications non enregistrées (*dirty state*) :** si un formulaire a été modifié, toute tentative de fermeture (y compris par geste Retour Android) déclenche la sous-modale interne `ConfirmDialog` (*« Des modifications ne sont pas enregistrées. Quitter quand même ? »*) sans jamais recourir à `window.confirm()`.

### 3.2. Proscription des boîtes système bloquantes & `ConfirmDialog`
- **Interdiction formelle** de `window.alert()`, `window.confirm()` et `window.open()`.
- **`ConfirmDialog` (`src/ui-kit/confirmDialog.ts`) :** primitive interne dédiée aux confirmations simples et aux **doubles confirmations obligatoires** (suppression définitive, remplacement complet d'une sauvegarde `.zip`, sortie physique d'un lot d'archive externe ou scellement probant non modifiable en `Étape 5`, changement de modèle d'États personnalisés, désactivation/purge chirurgicale `Option B` d'une brique, suppression d'un Carnet).

### 3.3. Ergonomie des formulaires
- Les libellés sont positionnés de manière claire au-dessus ou à côté des champs, associés programmatiquement via `for` / `id`.
- Les états de focus (`--cami-focus`), d'erreur (`--cami-danger` + message explicatif sous le champ) et de validation sont immédiatement lisibles sans reposer sur la seule couleur.

### 3.4. Système unifié `NotificationStack` (4 niveaux dont `4B`) & retour « Annuler / Rétablir » (`Undo / Redo`)
Le composant `NotificationStack` (`src/ui-kit/notifications.ts`) gère **4 niveaux stricts** :
1. **Information / Succès (`role="status"`, `aria-live="polite"`) :** toast sobre auto-fermant après `4 s` (avec croix `×`).
2. **Action réversible `Undo / Redo` (`role="status"`) :** toute action destructrice ou de réorganisation (suppression, déplacement hiérarchique WBS, édition en lot, conversion) affiche un toast sobre avec bouton **`Annuler`** pendant **`6 s`** (minuterie mise en pause automatiquement au survol ou au focus clavier), en complément des raccourcis `Ctrl+Z` / `Ctrl+Y` branchés sur la pile transactionnelle scopée par Carnet du `CommandBus` (`ANNEXE_2 §1 & §12.8`, 30 actions par Carnet, cap `60` en RAM).
3. **Blocage logique expliqué (`blocked` — Option `4B` validée, `role="status"`, `aria-live="polite"`) :** bordure gauche `--cami-warning`, icône dédiée, 2 lignes courtes issues de `src/i18n/fr.json` (**Pourquoi** + **Comment débloquer**) et bouton raccourci optionnel *(ex. `[ Voir les sous-éléments ]`, `[ Déverrouiller ]`)*. **Reste affiché en permanence jusqu'à fermeture manuelle `×` ou clic sur le bouton raccourci** *(zéro disparition automatique afin que l'utilisateur ne rate jamais l'explication, tout en laissant l'écran utilisable ; dédupliqué si l'utilisateur reclique)*. À l'intérieur d'un formulaire ou d'une modale, le même couple *Pourquoi + Comment débloquer* est rendu en encart contextuel calme `.cami-callout-explain` juste au-dessus du contrôle concerné (`aria-disabled="true"`, jamais muet).
4. **Erreur critique / Alerte de stockage ou de synchro (`role="alert"`, `aria-live="assertive"`, `--cami-z-critical-alert`) :** **reste affiché en permanence jusqu'à fermeture manuelle explicite `×`** par l'utilisateur.

---

## 4. Interactions Tactiles, Souris & Déplacement d'Éléments (Niveau 1 `✅ Stabilisé`)

### 4.1. Poignées de déplacement invisibles
- **Invisibilité des poignées à l'écran :** afin de préserver une interface propre, sobre et non encombrée, toutes les poignées visuelles de déplacement (drag handle, picots, icônes de drag) des éléments et objets doivent être rendues **invisibles**.
- Le déplacement (glisser-déposer / réordonnancement) reste pleinement opérationnel et fluide, déclenché directement par la zone de l'élément au clic/toucher prolongé ou au glissement naturel, sans encombrer l'œil d'artefacts visuels permanents.

### 4.2. Cibles tactiles, zones sûres et usage mobile
- Tous les boutons, cases, fermetures de modales et contrôles interactifs offrent une zone cliquable minimale de **`44 × 44 px`** sur écran tactile (`@media (pointer: coarse)`), y compris lorsque le profil de densité `compact` est actif.
- L'en-tête, les tiroirs, les modales et la barre de sélection respectent les zones sûres mobiles (`env(safe-area-inset-top/bottom/left/right)`).
- Prévention des déclenchements intempestifs lors du défilement tactile : gestion propre des seuils de mouvement (`touchmove` vs `tap`).

---

## 5. En-Tête Adaptatif, Menus Allégés & Personnalisables, Écran d'Accueil, Bandeaux Permanents & États Vides (Niveau 1 `✅ Stabilisé`)

### 5.1. En-tête respirant (`Option M1`), Menus allégés & regroupés, Personnalisation (Utilisateur vs Appareil), Cartouche (`5A`) & Menu Principal `☰`
- **En-tête sobre & suppression des 5 lignes pliables v1 (`Option M1`) :** le mécanisme historique v1 des `5` lignes de menu pliables/dépliables et du glisser-déposer direct des boutons dans l'en-tête est **définitivement supprimé** (suppression des déplacements accidentels sur tactile et du gaspillage vertical). L'interface conserve au maximum **2 barres propres** :
  1. **En-tête principal (`--cami-z-header`) :** **1 seule ligne sur PC/tablette large** et **2 lignes maximum sur smartphone (`<= 640 px`)**, regroupant à gauche `#brand-logo` *(seule exception ludique `scale()` désactivée sous `prefers-reduced-motion`)* + bouton **Menu Principal `☰`** + **Cartouche cliquable du Carnet actif (`Option 5A`)** (`VisualSignature` : liseré `data-carnet-tone`, icône Clay 3D, nom du Carnet — ouvre un **sélecteur rapide léger** listant les Carnets + `[ + Nouveau Carnet ]` + bouton `[ Réglages de ce Carnet ]` ouvrant la Modale 3, doublé sur PC/tablette d'une icône engrenage dédiée ouvrant directement la Modale 3), et à droite (ou ligne 2 sur petit écran) le **découplage technique et visuel strict** entre authentification (`#btn-header-auth`) et indicateur de synchronisation (`#header-sync-badge`).
  2. **Barre d'outils de vue repliable (`3` à `5` actions essentielles directement visibles) :** affiche uniquement les actions les plus fréquentes (ex. `+ Nouvel élément`, sélecteur de vue, bouton général **`Affichage & Filtres`**, bouton général **`Outils`**, accès discret Corbeille) en mode **`Icône + Libellé court` par défaut** afin d'éviter la dépendance aux infobulles masquées par le doigt sur écran tactile. Les commandes secondaires (filtres avancés, tris, coloration, imports/exports, impression, `.ics`, actions de vue) ouvrent des panneaux/modales aérés où **chaque entrée présente systématiquement `Icône + Libellé texte complet`**.
- **Personnalisation des menus (séparation stricte Utilisateur vs Appareil & filet mobile) :**
  - *Composition, ordre & pré-réglages (`Épuré`, `Complet`, `Personnalisé`) :* stockés au **niveau Profil Utilisateur (`spaces`, `kind = 'user_profile'`)** et réglés dans la **Modale 1** (*Préférences générales & Synchronisation*) via une liste de réorganisation sécurisée (`↑ / ↓` ou réordonnancement dédié), afin que l'utilisateur retrouve exactement la même disposition de boutons sur tous ses appareils. Les boutons système indispensables (`Menu ☰`, `Cartouche Carnet`, `+ Nouvel élément`, boutons généraux `Affichage & Filtres` / `Outils`, `Connexion / Synchro` si configuré) restent verrouillés toujours visibles.
  - *Affichage des libellés des boutons (`Icône + Texte` [défaut] / `Icône seule` / `Texte seul`) :* stocké au **niveau Appareil courant (`local_device_kv`)** dans la **Modale 2** (*Réglages de cet appareil & Diagnostic*), juste à côté du profil de densité, avec un lien raccourci discret depuis la section menus de la Modale 1.
  - *Débordement intelligent sur petit écran (`<= 640 px`) :* l'ordre synchronisé de l'utilisateur est toujours respecté ; si un grand nombre de boutons épinglés sur PC dépasse la largeur utile d'un smartphone, les boutons excédentaires basculent automatiquement dans un bouton de débordement `…` (ou dans le panneau `Outils`) **sans jamais modifier ni écraser la configuration synchronisée**.
- **Contenu exact du Menu Principal `☰` dès l'Étape 3 (tiroir latéral gauche avec croix `×`, zéro bouton grisé, retrait du mot « Santé ») :**
  1. *Mes Carnets* (`Afficher tous mes Carnets / Créer`) ;
  2. Section *Réglages* : **Préférences générales & Synchro** *(Synchronisé sur tous vos appareils)* · **Réglages de cet appareil & Diagnostic** *(Propre à cet appareil uniquement — jamais le mot « Santé » pour éviter toute confusion avec le Carnet `#7 Santé`)* · **Référentiels partagés** *(Partagé entre tous vos Carnets)* ;
  3. Section *Sauvegarde & Aide* : **Sauvegarder / Restaurer (`.zip`)** · **Guide de démarrage ↗** *(lien `<a target="_blank" rel="noopener noreferrer">`, sans `window.open()`)* ;
  4. Pied de menu discret : `Cami le Carmalin · v<APP_VERSION>` *(raccourci discret Mode Développeur : **`5` clics rapides** sur ce numéro de version basculent le Mode Développeur local, synchronisé avec l'interrupteur de la Modale 2)*.
- **Double accès discret à la Corbeille (validé en Atelier `2A`) :** la Corbeille du Carnet actif est accessible à la fois depuis la **Modale 3 (*Réglages du Carnet actif ➔ Actions du Carnet*)** et via un **bouton discret dans la barre d'outils du Carnet** (icône `.trash-icon-svg` + compteur si non vide), sans encombrer l'en-tête principal.

### 5.2. Tiroirs, panneaux repliables & sélecteur d'archétypes en 2 onglets
- Les filtres avancés, les critères de tri secondaires et les panneaux d'outils contextuels se logent dans des tiroirs repliables (`--cami-z-drawer`, fermables via le geste Retour Android `5C`) qui ne s'ouvrent que sur sollicitation explicite de l'utilisateur, libérant ainsi l'espace central pour la vue principale.
- **Sélecteur d'archétypes en 2 onglets (`56` modèles) :** lors de la création d'un Carnet, les archétypes sont obligatoirement séparés en **2 onglets distincts** (*« Particuliers & Famille »* | *« Petites entreprises & Indépendants »*) accompagnés d'un champ de filtre rapide, évitant tout défilement excessif sur smartphone.

### 5.3. Écran d'Accueil au Premier Lancement (`First-Run`) & Conseil d'installation navigateur
- Lors du tout premier démarrage de l'application neuve (quand aucun Carnet n'existe encore), l'interface présente une carte centrale bienveillante et aérée : logo vectoriel officiel avec animation ludique douce (désactivée si `prefers-reduced-motion`), numéro de version (`APP_VERSION`), texte d'accueil chaleureux rappelant la base gratuite à vie (sans publicité, sans compte imposé) et la confidentialité 100 % hors réseau, **deux boutons d'action majeurs** (`[ + Créer mon premier Carnet ]` et `[ 📥 Importer une sauvegarde v1 ou externe ]`) et un lien discret vers la Documentation HTML autonome (`docs/mode-d-emploi.html`, nouvel onglet).
- **Remarque courte d'installation au bas de l'Écran d'Accueil *(affichée uniquement dans un navigateur non installé, masquée dès que l'app est en mode `standalone` ou emballage natif)* :**
  > *« Conseil : Installez Cami le Carmalin sur votre écran d'accueil (ou votre bureau) pour un accès immédiat même hors connexion et une meilleure protection de vos données locales. »*
  *(Accompagnée, si le navigateur expose `beforeinstallprompt`, du petit bouton `[ Installer ]`, ou sur iOS de la mention courte « Partager ➔ Sur l'écran d'accueil ».)*

### 5.4. Les 3 Bandeaux permanents hiérarchisés, Écrans de blocage `OPFS`, États vides & Chargement discret
- **Bandeaux permanents (`--cami-z-banner`) :** affichés sobrement juste sous l'en-tête et ordonnés par priorité si plusieurs conditions coexistent :
  1. **Reprise multi-onglets** *(priorité 1 — verrou OPFS tenu par un autre onglet)* : indique que l'édition est active dans un autre onglet + bouton `[ Basculer l'édition sur cet onglet ]` ;
  2. **Mise à jour PWA prête (`sw.js`)** *(priorité 2 — différé automatiquement tant qu'une modale de saisie est ouverte)* : *« Nouvelle version prête »* + bouton `[ Actualiser ]` + fermeture `×` ;
  3. **Lecture seule post-expiration / rétrogradation (`Jalon E.8`, strictement absent du DOM tant que non livré)** *(priorité 3)* : rappelle que toutes les données restent consultables et exportables à vie + bouton `[ Voir mon offre ]`.
- **Écrans de blocage propre si `OPFS` est indisponible ou refusé (abandon du mode dégradé RAM `12 Mo`) :** en amont de l'interface principale, si le stockage local sécurisé ne peut être ouvert, l'application affiche l'un des **3 écrans pédagogiques dédiés** (`http://` non sécurisé · navigateur trop ancien sans `OPFS` · stockage local bloqué par le navigateur — distinguant *Bloc A : fenêtre de navigation privée* et *Bloc B : historique désactivé / données de sites bloquées* avec étapes adaptées au navigateur détecté Firefox / Chrome-Edge-Brave / Safari + bouton `[ Réessayer après réglage ]`, [`ANNEXE_2 §12.4`](./ANNEXE_2_ARCHITECTURE_TECHNIQUE.md)).
- **États vides socle :** toute vue ou liste sans élément affiche une icône sobre, une phrase courte en français clair (*« Aucun élément dans ce Carnet pour l'instant »* ou *« Aucun élément ne correspond aux filtres actifs »*) et **1 bouton d'action principal** (*Créer un élément* ou *Réinitialiser les filtres*).
- **Chargement discret :** pendant l'éveil initial de `DataWorker` ou une opération longue, un indicateur sobre (`role="progressbar"` ou squelette neutre respectant `prefers-reduced-motion`) évite tout saut de mise en page.

---

## 6. Architecture des 4 Modales de Paramètres & Référentiels par Portée (Niveau 1 `✅ Stabilisé`)

### 6.1. Principe des 4 portées et badges visuels obligatoires
En rupture avec la « méga-modale Paramètres » unique de la `v1`, l'ensemble des réglages et référentiels est séparé dès le Socle (`Étape 3`) en **4 modales autonomes selon leur portée réelle de stockage et de synchronisation**. Chaque modale affiche dans son en-tête un **badge `scope`** explicite indiquant immédiatement à l'utilisateur ce qui se synchronise entre ses appareils et ce qui reste local.

### 6.2. Découpage exact des 4 Modales & Ventilation des paramètres

| Modale & Portée de stockage | Badge `scope` en en-tête | Point d'accès | Contenu ventilé (26 paramètres [`Inventaire`](./Inventaire_Elements_Codes_En_Dur_Et_Parametrage.md) + réglages v2) |
| :--- | :--- | :--- | :--- |
| **Modale 1 — Préférences générales & Synchronisation**<br>*Portée Profil utilisateur (`spaces`, `kind = 'user_profile'`) & Application globale (`kind = 'app_global_preferences'`)* | *Synchronisé sur tous vos appareils* | **Menu Principal `☰`** | **Mon profil utilisateur** *(facultatif dès le lancement, jamais bloquant)* : Nom, e-mail principal, **destination / e-mail de mon propre calendrier `.ics`** *(pré-rempli depuis l'e-mail principal par défaut, personnalisable, + préférence ouverture locale vs envoi)* · **Sélecteur des 4 thèmes** (`dark`, `light`, `forest`, `leger`) · **Personnalisation des menus** *(choix des boutons épinglés, ordre sécurisé `↑ / ↓`, pré-réglages `Épuré` / `Complet` / `Personnalisé`, boutons système verrouillés, lien discret vers réglage libellés de cet appareil)* · Nom du dossier racine externe (`root_folder_name = 'Cami-le-Carmalin'`) · Paramètres `DeltaSync` (Dossier local, Google Drive, Android SAF dès Carnet `#1` ; OneDrive & serveur PHP CORS ensuite ; `remote_sync_heartbeat_secondes`) · Rotation des sauvegardes `.zip` (`max_local_backups`) · Sécurité & coffre (`vault_pbkdf2_iterations`, délai verrouillage auto) · Bouton sauvegarde/restauration `.zip` complète *(JSONL + CSV humains + dictionnaire de données, Fusion intelligente par défaut)*.<br>*(Emplacements réservés mais strictement absents du DOM avant leur jalon : sélecteur multi-profils, teintes `E.2.2`, interrupteur Mode Expert `E.7`, section « Mon offre, Licence & Services » `E.8`.)* |
| **Modale 2 — Réglages de cet appareil & Diagnostic**<br>*Portée Appareil courant (`local_device_kv`, jamais écrasé par la synchro)* | *Propre à cet appareil uniquement* | **Menu Principal `☰`** | Profil de densité (`compact` / `normal` / `comfort`) · **Affichage des libellés des boutons** (`Icône + Texte` [défaut] / `Icône seule` / `Texte seul`) · Connexion dossier local / Android SAF propre à cet appareil · Consentements capteurs de cet appareil *(affichés uniquement si disponibles et actifs)* · **Interrupteur discret « Mode Développeur »** *(également basculable par `5` clics rapides sur la version en pied de Menu `☰` : active l'inspecteur en lecture seule des briques socles obligatoires dans `Sélection de modules`, le simulateur d'étages et les diagnostics avancés `HLC`/`OPFS`/`schema_version`)* · **Mini-écran État technique & Diagnostic local** *(sans le mot « Santé »)* : version applicative, état OPFS, résultat `PRAGMA quick_check`, jauge espace disque (SQLite vs Médias), statut PWA `sw.js`, journal des `20` dernières erreurs anonymisées, boutons `[ Copier le rapport anonymisé ]`, `[ Exporter sauvegarde (.zip) ]`, `[ Restaurer copie OPFS pré-migration ]`. |
| **Modale 3 — Réglages du Carnet actif**<br>*Portée Carnet courant (`spaces`, `kind = 'carnet'`)* | *Propre au Carnet : `[Nom]`* | **Cartouche du Carnet actif** *(sélecteur rapide `5A` + engrenage sur grand écran)* | Organisée en **5 sous-onglets courts** :<br>1. *Identité & Accueil* : nom, icône Clay 3D, teinte `data-carnet-tone`, régime temporel, `vue_par_defaut`, `hide_completed_par_defaut`, **`hide_archivable_par_defaut`** *(indépendant de `Terminé`, masqué par défaut)*, `hide_recurrences_par_defaut`, `allow_dnd_nesting_par_defaut`, `depliage_wbs_par_defaut` ;<br>2. *Saisie & Calendriers* : `default_element_priorite`, `default_element_statut`, `default_responsable_id`, `default_duree_prevue_minutes`, `max_medias_par_element`, `max_media_file_size_mo`, `media_thumbnail_resolution`, `heure_debut_journee`, `heure_fin_journee`, `pas_creneau_minutes`, `exclure_termines_capacite_jour` ;<br>3. *Impression, Exports & Métier* : `print_format_papier`, `print_orientation`, `print_marges_mm`, `print_inclure_photos`, `print_inclure_notes_longues`, `default_spreadsheet_format`, `devise_symbole`, `devise_position`, `base_calcul_interets`, `bareme_km_apport_nature`, `auto_report_echus_a_aujourdhui` ;<br>4. *Statuts & Modules* : gestion des **8 Statuts système verrouillés** *(dont `Archivable`)* + accès à **Sélection de modules…** *(présente uniquement les briques optionnelles activables/désactivables « Zéro Trace » ; les briques socles obligatoires `alwaysActive` — WBS, 8 Statuts, Filtres/Tris/Recherche, Médias, Corbeille, Archivage Hybride, Annuaires partagés et Passerelle `.ics` — restent masquées à l'utilisateur standard et visibles uniquement en lecture seule lorsque le Mode Développeur est actif)* ;<br>5. *Actions du Carnet* : accès à la **Corbeille** du Carnet *(puis accès aux **Archives** uniquement une fois la brique d'archivage livrée en Étape 5, `§1.3`)*, réaffichage de la notice particulière, export du Carnet, suppression du Carnet (double confirmation). |
| **Modale 4 — Référentiels partagés**<br>*Portée Transversale (`spaces`, `kind = 'shared_catalog'` + `records` `owner_carnet_id IS NULL` + `links`)* | *Partagé entre tous vos Carnets* | **Menu Principal `☰`** | **2 Annuaires distincts à divulgation progressive :**<br>1. **Annuaire des Personnes physiques** (`kind = 'person_physical'` : identité, email/mobile principaux, **rôles vis-à-vis de l'utilisateur avec périmètre** [`user_relations[]`], blocs repliables coordonnées/adresses/bancaire/notes/pièces jointes, et **affiliations multi-rôles** vers 0, 1 ou N personnes morales via `links`) ;<br>2. **Annuaire des Personnes morales** (`kind = 'person_legal'` : raison sociale, type d'entité, logo, email/standard/web, **rôles vis-à-vis de l'utilisateur avec périmètre** [`user_relations[]`], blocs repliables adresses/SIRET/TVA/bancaire/horaires/notes/pièces jointes, et vue miroir des personnes physiques affiliées).<br>· **Listes et tables partagées inter-Carnets** (types de rôles vis-à-vis de l'utilisateur éditables/traduisibles, catégories, lieux, et listes de destinataires `.ics`). |

---

## 7. Extensions UI Vivantes (Niveau 2 — Enrichi à l'usage aux Étapes 4 et 5)

*Cette section n'est pas bloquante pour l'Étape 3 ; elle s'enrichit au fil de la boucle « Utilisation réelle ➔ retouches ➔ Mini-clôture `✅ Stabilisé` » durant les Étapes 4 et 5 (après accord ponctuel du développeur) :*
- **Composants riches & accessibilité avancée :** ergonomie du lecteur/enregistreur de notes vocales audio, prévisualisation vidéos/documents, carte des raccourcis clavier bureau et annonces `aria-live` détaillées.
- **Gabarits visuels des 6 familles d'écrans & sorties A4 / HTML spécialisées :** précisés juste avant chaque famille ajoutée (Liste/Calendriers `v1` dès l'Étape 4 ; Kanban, Compteurs `+1/-1`, Galeries, Matrices financières, sélecteur *Mes modèles*, personnalisation `Lot E.2.2`, Studio Mode Expert `E.7` et écrans Catalogue/Offre `E.8` en Étape 5).
