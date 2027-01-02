/**
 * @file src/__tests__/viewFiltersAndZoomPanel.test.ts
 * @description Tests unitaires de la Sous-tranche 4.1b.7 :
 *   - Panneau unifié « Affichage & Filtres » (`G.4` + `I.13`) : popover desktop / bottom-sheet
 *     mobile (`<= 640 px`), bloc `createZoomControlPanel` immédiatement visible dès l'ouverture,
 *     recherche 3 voies (`validateSearchQuery` injecté), filtres/tris, bouton d'épinglage raccourci,
 *     retour du focus sur le déclencheur (`Escape` et `×`), et Zéro Trace (`priorites`/`categories`).
 *   - Helpers purs Catégories de Carnets (`A1`/`B1`) : `resolveCarnetCategoryForUser`,
 *     `buildUserCategoryOverridePatch` (immuabilité), `normalizeCategoryName` (`<= 60` car.).
 *   - 3 catégories de tests négatifs obligatoires :
 *     (1) Annulation / Réinitialisation (`countActiveViewFilters === 0`, valeurs par défaut) ;
 *     (2) Saisies invalides / doublons (Regex `"[abc"`, dates inversées, catégorie vide/doublon) ;
 *     (3) Cycle ouvrir -> fermer -> rouvrir + `unmount()` (0 écouteur `Escape`, 0 nœud DOM).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { MockEvent, installDomHarness } from './helpers/domTestHarness.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  MAX_CARNET_CATEGORY_NAME_LENGTH,
  buildUserCategoryOverridePatch,
  normalizeCategoryName,
  resolveCarnetCategoryForUser,
} from '../ui-kit/carnetCategoriesManager.ts';
import {
  DEFAULT_VIEW_FILTERS,
  countActiveViewFilters,
  createDefaultViewFiltersState,
  createViewFiltersAndZoomPanel,
  type ViewFiltersState,
} from '../ui-kit/viewFiltersAndZoomPanel.ts';

function dispatchInputChange(el: HTMLElement, value: string): void {
  (el as unknown as HTMLInputElement).value = value;
  el.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
  el.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
}

test('viewFiltersAndZoomPanel — Desktop popover, zoom immédiat, filtres/tris, épinglage et focus', () => {
  const harness = installDomHarness();
  const win = harness.window as unknown as Window;
  win.matchMedia = (() => ({ matches: false })) as unknown as typeof win.matchMedia;
  const doc = harness.document as unknown as Document;
  const stack = createNavigationOverlayStack({ win, doc });

  try {
    const emittedFilters: ViewFiltersState[] = [];
    const emittedZooms: Array<{ dataScalePct: number; uiScalePct: number; pinchEnabled: boolean }> = [];
    const pinChanges: boolean[] = [];

    const ctrl = createViewFiltersAndZoomPanel({
      initialFilters: createDefaultViewFiltersState(),
      initialZoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true },
      enabledModules: ['wbs', 'statuts', 'filtres', 'priorites', 'categories:default'],
      categoryOptions: [
        { id: 'cat-1', label: 'Personnel', toneId: '1' },
        { id: 'cat-2', label: 'Travail', toneId: '2' },
      ],
      isZoomShortcutPinned: false,
      validateSearchQuery: (query, mode) => {
        if (mode === 'regex' && query === '[abc') {
          return { ok: false, errorMessage: 'Syntaxe Regex invalide' };
        }
        return { ok: true };
      },
      onChange: (next) => emittedFilters.push(next),
      onZoomChange: (prefs) => emittedZooms.push(prefs),
      onTogglePinnedShortcut: (pinned) => pinChanges.push(pinned),
      doc,
      win,
      stack,
    });
    ctrl.mount(doc.body);

    assert.equal(ctrl.triggerButton.getAttribute('aria-haspopup'), 'dialog');
    assert.equal(ctrl.triggerButton.getAttribute('aria-expanded'), 'false');
    assert.ok(Boolean(ctrl.triggerButton.getAttribute('aria-controls')));
    const badge = ctrl.triggerButton.querySelector('[data-filters-badge="true"]');
    assert.ok(badge);
    assert.equal(badge.hasAttribute('hidden'), true);

    ctrl.triggerButton.click();
    assert.equal(ctrl.isOpen(), true);
    assert.equal(ctrl.triggerButton.getAttribute('aria-expanded'), 'true');

    const panel = doc.querySelector('.cami-filters-panel');
    assert.ok(panel, 'Le popover desktop doit être monté');
    assert.equal(panel.getAttribute('data-layout'), 'popover');
    assert.equal(panel.classList.contains('cami-filters-sheet'), false);

    // Zoom immédiatement visible dès l'ouverture sans clic supplémentaire
    const zoomPanel = panel.querySelector('[data-zoom-panel="true"]');
    assert.ok(zoomPanel, 'createZoomControlPanel doit être visible dès l’ouverture');
    const dataPlusBtn = zoomPanel.querySelector('[data-zoom-step="data-plus"]') as HTMLElement;
    assert.ok(dataPlusBtn);
    dataPlusBtn.click();
    assert.equal(emittedZooms.length, 1);
    assert.equal(emittedZooms[0]?.dataScalePct, 105);
    assert.equal(ctrl.getZoomPrefs().dataScalePct, 105);

    // Bouton d'épinglage du raccourci zoom en Modale 1
    const pinBtn = panel.querySelector('[data-action="pin-zoom-shortcut"]') as HTMLElement;
    assert.ok(pinBtn);
    pinBtn.click();
    assert.deepEqual(pinChanges, [true]);
    assert.equal(pinBtn.getAttribute('aria-pressed'), 'true');

    // Filtre statut + priorité + catégorie + recherche valide + tri
    const statusChip = panel.querySelector('[data-filter-status="bloque"]') as HTMLElement;
    assert.ok(statusChip);
    statusChip.click();
    const prioChip = panel.querySelector('[data-filter-priority="urgent"]') as HTMLElement;
    assert.ok(prioChip);
    prioChip.click();
    const catChip = panel.querySelector('[data-filter-category="cat-2"]') as HTMLElement;
    assert.ok(catChip);
    catChip.click();

    const searchInput = panel.querySelector('[data-filters-search="true"]') as HTMLElement;
    dispatchInputChange(searchInput, 'facture');
    assert.equal(DEFAULT_VIEW_FILTERS.sortBy, 'primary_date');
    assert.equal(createDefaultViewFiltersState().sortBy, 'primary_date');
    const sortBySelect = panel.querySelector('[data-filters-sort-by="true"]') as HTMLElement;
    const firstSortOpt = sortBySelect.querySelectorAll('option')[0] as HTMLOptionElement;
    assert.equal(firstSortOpt.value, 'primary_date');
    assert.equal(firstSortOpt.textContent, 'Date principale');
    dispatchInputChange(sortBySelect, 'due');

    const latest = emittedFilters[emittedFilters.length - 1];
    assert.ok(latest);
    assert.deepEqual(latest.statusFilter, ['bloque']);
    assert.deepEqual(latest.priorityFilter, ['urgent']);
    assert.deepEqual(latest.categoryFilter, ['cat-2']);
    assert.equal(latest.searchQuery, 'facture');
    assert.equal(latest.sortBy, 'due');
    assert.equal(badge.textContent, '4');
    assert.equal(badge.hasAttribute('hidden'), false);

    // Retour du focus sur Escape
    doc.dispatchEvent(new MockEvent('keydown', { key: 'Escape', cancelable: true }) as unknown as Event);
    assert.equal(ctrl.isOpen(), false);
    assert.equal(ctrl.triggerButton.getAttribute('aria-expanded'), 'false');
    assert.ok(doc.activeElement === ctrl.triggerButton, 'Le focus doit revenir au bouton déclencheur sur Escape');

    // Rouvrir et fermer via le bouton croix × -> retour du focus garanti
    ctrl.open();
    assert.equal(ctrl.isOpen(), true);
    const closeBtn = doc.querySelector('.cami-filters-panel .btn-modal-close') as HTMLElement;
    assert.ok(closeBtn);
    closeBtn.click();
    assert.equal(ctrl.isOpen(), false);
    assert.ok(doc.activeElement === ctrl.triggerButton, 'Le focus doit revenir au bouton déclencheur sur ×');

    ctrl.unmount();
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('viewFiltersAndZoomPanel — Mobile bottom-sheet (<= 640 px) & Zéro Trace Priorités/Catégories', () => {
  const harness = installDomHarness();
  const win = harness.window as unknown as Window;
  win.matchMedia = ((q: string) => ({ matches: q.includes('640px') })) as unknown as typeof win.matchMedia;
  const doc = harness.document as unknown as Document;
  const stack = createNavigationOverlayStack({ win, doc });

  try {
    const ctrl = createViewFiltersAndZoomPanel({
      initialFilters: createDefaultViewFiltersState(),
      initialZoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true },
      enabledModules: ['wbs', 'statuts', 'filtres'],
      onChange: () => {},
      onZoomChange: () => {},
      doc,
      win,
      stack,
    });
    ctrl.mount(doc.body);
    ctrl.open();

    const panel = doc.querySelector('.cami-filters-panel');
    assert.ok(panel);
    assert.equal(panel.getAttribute('data-layout'), 'bottom-sheet');
    assert.equal(panel.classList.contains('cami-filters-sheet'), true);

    // Zéro Trace : aucune section Priorités ni Catégories, ni option de tri 'priority'
    assert.equal(panel.querySelector('[data-filters-section="priorities"]'), null);
    assert.equal(panel.querySelector('[data-filters-section="categories"]'), null);
    assert.equal(panel.querySelector('[data-filters-sort-by="true"] option[value="priority"]'), null);

    // 7 statuts système hors Corbeille ('supprime' jamais exposé ici)
    const statusPills = panel.querySelectorAll('[data-filter-status]');
    assert.equal(statusPills.length, 7);
    assert.equal(panel.querySelector('[data-filter-status="supprime"]'), null);

    ctrl.unmount();
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('carnetCategoriesManager — resolveCarnetCategoryForUser, patch immuable & normalizeCategoryName', () => {
  const initialOverrides = { 'carnet-1': 'Perso' } as const;
  const sharedCarnet = { id: 'carnet-1', defaultCategoryId: 'Pro' };

  assert.equal(resolveCarnetCategoryForUser('carnet-1', sharedCarnet.defaultCategoryId, null), 'Pro');
  assert.equal(
    resolveCarnetCategoryForUser('carnet-1', sharedCarnet.defaultCategoryId, {
      categoryOverrides: initialOverrides,
    }),
    'Perso'
  );
  assert.equal(resolveCarnetCategoryForUser('carnet-2', null, { categoryOverrides: initialOverrides }), null);

  // Reclassement personnel sans muter l'objet source ni le space partagé
  const patched = buildUserCategoryOverridePatch(initialOverrides, 'carnet-1', '  Santé  ');
  assert.equal(patched['carnet-1'], 'Santé');
  assert.equal(initialOverrides['carnet-1'], 'Perso');
  assert.equal(sharedCarnet.defaultCategoryId, 'Pro');

  const cleared = buildUserCategoryOverridePatch(patched, 'carnet-1', '   ');
  assert.equal('carnet-1' in cleared, false);
  assert.equal(patched['carnet-1'], 'Santé');

  // Normalisation avec trim et limite 60 caractères
  assert.equal(normalizeCategoryName('  Maison & Jardin  ', ['Travail']), 'Maison & Jardin');
  const longInput = 'A'.repeat(75);
  const normalizedLong = normalizeCategoryName(longInput, []);
  assert.equal(normalizedLong?.length, MAX_CARNET_CATEGORY_NAME_LENGTH);
});

test('Tests négatifs (1/3) — Annulation / Réinitialisation remet countActiveViewFilters à 0', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;
  const win = harness.window as unknown as Window;
  const stack = createNavigationOverlayStack({ win, doc });

  try {
    // countActiveViewFilters ignore toujours includeTrashed (G.3)
    const stateWithExtra = {
      ...createDefaultViewFiltersState(),
      includeTrashed: true,
    } as ViewFiltersState & { includeTrashed: boolean };
    assert.equal(countActiveViewFilters(stateWithExtra), 0);

    const changes: ViewFiltersState[] = [];
    const ctrl = createViewFiltersAndZoomPanel({
      initialFilters: createDefaultViewFiltersState(),
      initialZoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true },
      enabledModules: ['priorites', 'categories'],
      categoryOptions: [{ id: 'cat-a', label: 'A' }],
      onChange: (next) => changes.push(next),
      onZoomChange: () => {},
      doc,
      win,
      stack,
    });
    ctrl.mount(doc.body);
    ctrl.open();

    // Activer 3 filtres (recherche, statut, priorité)
    const searchInput = doc.querySelector('[data-filters-search="true"]') as HTMLElement;
    dispatchInputChange(searchInput, 'rapport');
    (doc.querySelector('[data-filter-status="active"]') as HTMLElement).click();
    (doc.querySelector('[data-filter-priority="important"]') as HTMLElement).click();

    assert.equal(countActiveViewFilters(ctrl.getFilters()), 3);
    assert.equal(doc.querySelector('[data-filters-badge="true"]')?.textContent, '3');

    // Cliquer sur Réinitialiser les filtres
    const resetBtn = doc.querySelector('[data-action="reset-filters"]') as HTMLElement;
    assert.ok(resetBtn);
    resetBtn.click();

    const resetState = ctrl.getFilters();
    assert.equal(countActiveViewFilters(resetState), 0);
    assert.deepEqual(resetState, createDefaultViewFiltersState());
    assert.equal(doc.querySelector('[data-filters-badge="true"]')?.hasAttribute('hidden'), true);
    assert.equal(countActiveViewFilters(changes[changes.length - 1]!), 0);

    ctrl.unmount();
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('Tests négatifs (2/3) — Regex invalide, plage de dates inversée & nom de catégorie invalide/doublon', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;
  const win = harness.window as unknown as Window;
  const stack = createNavigationOverlayStack({ win, doc });

  try {
    const emitted: ViewFiltersState[] = [];
    const ctrl = createViewFiltersAndZoomPanel({
      initialFilters: createDefaultViewFiltersState({ searchMode: 'regex' }),
      initialZoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true },
      enabledModules: [],
      validateSearchQuery: (query, mode) => {
        if (mode === 'regex' && query === '[abc') {
          return { ok: false, errorMessage: 'Expression régulière invalide' };
        }
        return { ok: true };
      },
      onChange: (next) => emitted.push(next),
      onZoomChange: () => {},
      doc,
      win,
      stack,
    });
    ctrl.mount(doc.body);
    ctrl.open();

    // 1. Regex invalide "[abc" -> .cami-callout-explain visible et onChange bloqué
    const searchInput = doc.querySelector('[data-filters-search="true"]') as HTMLElement;
    dispatchInputChange(searchInput, '[abc');
    const searchErr = doc.querySelector('[data-filters-search-error="true"]');
    assert.ok(searchErr);
    assert.equal(searchErr.classList.contains('cami-callout-explain'), true);
    assert.equal(searchErr.hasAttribute('hidden'), false);
    assert.equal(searchErr.textContent?.includes('invalide'), true);
    assert.equal(emitted.length, 0);

    // 2. Plage de dates inversée (fromIso > toIso) -> callout visible et onChange bloqué
    const fromInput = doc.querySelector('[data-filters-date="from"]') as HTMLElement;
    const toInput = doc.querySelector('[data-filters-date="to"]') as HTMLElement;
    dispatchInputChange(fromInput, '2026-06-20');
    assert.equal(emitted.length, 1);
    dispatchInputChange(toInput, '2026-06-10');
    const dateErr = doc.querySelector('[data-filters-date-error="true"]');
    assert.ok(dateErr);
    assert.equal(dateErr.classList.contains('cami-callout-explain'), true);
    assert.equal(dateErr.hasAttribute('hidden'), false);
    assert.equal(emitted.length, 1, 'La plage inversée ne doit pas émettre onChange');

    // 3. Nom de catégorie vide ou doublon insensible à la casse rejeté
    assert.equal(normalizeCategoryName('', ['Travail']), null);
    assert.equal(normalizeCategoryName('   ', ['Travail']), null);
    assert.equal(normalizeCategoryName('travail', ['Travail']), null);
    assert.equal(normalizeCategoryName('  TRAVAIL  ', ['Travail']), null);

    ctrl.unmount();
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('Tests négatifs (3/3) — Cycle ouvrir/fermer/rouvrir + unmount() sans fuite Escape ni nœud DOM', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;
  const win = harness.window as unknown as Window;
  const stack = createNavigationOverlayStack({ win, doc });

  try {
    let closeCount = 0;
    const ctrl = createViewFiltersAndZoomPanel({
      initialFilters: createDefaultViewFiltersState(),
      initialZoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true },
      enabledModules: ['priorites'],
      onChange: () => {},
      onZoomChange: () => {},
      onClose: () => { closeCount += 1; },
      doc,
      win,
      stack,
    });
    ctrl.mount(doc.body);

    // Cycle ouvrir -> fermer (Escape) -> rouvrir -> fermer (×) -> rouvrir -> unmount()
    ctrl.open();
    assert.equal(ctrl.triggerButton.getAttribute('aria-expanded'), 'true');
    assert.equal(stack.getDepth(), 1);

    doc.dispatchEvent(new MockEvent('keydown', { key: 'Escape', cancelable: true }) as unknown as Event);
    assert.equal(ctrl.isOpen(), false);
    assert.equal(ctrl.triggerButton.getAttribute('aria-expanded'), 'false');
    assert.equal(stack.getDepth(), 0);
    assert.ok(doc.activeElement === ctrl.triggerButton);

    ctrl.open();
    assert.equal(ctrl.isOpen(), true);
    assert.equal(ctrl.triggerButton.getAttribute('aria-expanded'), 'true');
    (doc.querySelector('.cami-filters-panel .btn-modal-close') as HTMLElement).click();
    assert.equal(ctrl.isOpen(), false);
    assert.equal(ctrl.triggerButton.getAttribute('aria-expanded'), 'false');
    assert.ok(doc.activeElement === ctrl.triggerButton);

    ctrl.open();
    assert.equal(ctrl.isOpen(), true);
    assert.equal(stack.getDepth(), 1);

    // Démontage complet pendant que le panneau est ouvert
    ctrl.unmount();
    assert.equal(ctrl.isOpen(), false);
    assert.equal(stack.getDepth(), 0);
    assert.equal(doc.querySelector('.cami-filters-trigger-wrap'), null);
    assert.equal(doc.querySelector('.cami-filters-backdrop'), null);
    assert.equal(doc.querySelector('.cami-filters-panel'), null);

    // Aucune réaction résiduelle après Escape ni après réouverture post-unmount
    const closeCountBeforeEscape = closeCount;
    const escapeEv = new MockEvent('keydown', { key: 'Escape', cancelable: true });
    doc.dispatchEvent(escapeEv as unknown as Event);
    assert.equal(escapeEv.defaultPrevented, false);
    assert.equal(closeCount, closeCountBeforeEscape);

    ctrl.open();
    assert.equal(ctrl.isOpen(), false);
    assert.equal(doc.querySelector('.cami-filters-panel'), null);
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('P1.1 & P1.7 — Zéro Trace case showRecurrences & focus clavier déplacé dans le panneau à l ouverture', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;
  const win = harness.window as unknown as Window;
  const stack = createNavigationOverlayStack({ win, doc });

  try {
    const ctrl = createViewFiltersAndZoomPanel({
      initialFilters: createDefaultViewFiltersState(),
      initialZoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true },
      enabledModules: [],
      onChange: () => {},
      onZoomChange: () => {},
      doc,
      win,
      stack,
    });
    ctrl.mount(doc.body);
    ctrl.open();

    // P1.1 : sans 'recurrences' dans enabledModules, la case showRecurrences est absente du DOM
    assert.equal(doc.querySelector('[data-filters-toggle="showRecurrences"]'), null);

    // P1.7 : le focus est bien déplacé à l'intérieur du panneau à l'ouverture
    const panel = doc.querySelector('.cami-filters-panel');
    assert.ok(panel !== null);
    let cur: Node | null = doc.activeElement as Node | null;
    let insidePanel = false;
    for (let depth = 0; depth < 12 && cur !== null; depth += 1) {
      if (cur === panel) {
        insidePanel = true;
        break;
      }
      cur = cur.parentNode;
    }
    assert.equal(insidePanel, true, 'Le focus doit entrer dans .cami-filters-panel à l ouverture');

    // Activation de 'recurrences' -> la case showRecurrences apparaît
    ctrl.setEnabledModules(['recurrences']);
    assert.ok(doc.querySelector('[data-filters-toggle="showRecurrences"]') !== null);

    ctrl.unmount();
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('Q12/Q13/C3-14/C3-15 — Tri multi-critères empilé, filtres rapides V1, Option M1, descripteurs briques & syntaxWarning', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;
  const win = harness.window as unknown as Window;
  const stack = createNavigationOverlayStack({ win, doc });

  try {
    const emitted: ViewFiltersState[] = [];
    const ctrl = createViewFiltersAndZoomPanel({
      initialFilters: createDefaultViewFiltersState(),
      initialZoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true },
      enabledModules: ['priorites', 'recurrences', 'durees', 'categories:g1', 'categories:g2'],
      customStatuses: [{ id: 'st-1', label: 'En cours client' }],
      customPriorities: [{ id: 'pr-1', label: 'VIP' }],
      categoryGroups: [
        {
          facetKey: 'categories:g1',
          label: 'Pôle',
          items: [{ id: 'cat-a', label: 'Alpha', toneId: '1' }],
          allowNoneOption: true,
        },
        {
          facetKey: 'categories:g2',
          label: 'Zone',
          items: [{ id: 'cat-b', label: 'Nord', toneId: '2' }],
          allowNoneOption: true,
        },
      ],
      briqueFilterDescriptors: [
        {
          id: 'prio_std',
          facetKey: 'priorites',
          labelKey: 'filters.section_priorities',
          kind: 'multi_select',
          options: [{ value: 'custom:pr-1', label: 'VIP' }],
        },
        {
          id: 'rec_units',
          facetKey: 'recurrences',
          labelKey: 'filters.quick_recurrence_units',
          kind: 'multi_select',
          options: [{ value: 'weekly', labelKey: 'brique.recurrences.freq_weekly' }],
        },
        {
          id: 'cat_g1',
          facetKey: 'categories:g1',
          labelKey: 'filters.section_categories',
          kind: 'multi_select',
          allowNoneOption: true,
          options: [{ value: 'cat-a', label: 'Alpha', toneId: '1' }],
        },
        {
          id: 'cat_g2',
          facetKey: 'categories:g2',
          labelKey: 'filters.section_categories',
          kind: 'multi_select',
          allowNoneOption: true,
          options: [{ value: 'cat-b', label: 'Nord', toneId: '2' }],
        },
      ],
      briqueSortDescriptors: [
        { id: 'sort_prio', sortField: 'priority', labelKey: 'filters.sort_priority', defaultDirection: 'desc', order: 10 },
        { id: 'sort_cat', sortField: 'categorie', labelKey: 'filters.sort_categorie', defaultDirection: 'asc', order: 20 },
      ],
      validateSearchQuery: (query, mode) => {
        if (mode === 'boolean' && /\bet\b/.test(query)) {
          return { ok: true, warningMessage: 'Utilisez ET en majuscules' };
        }
        return { ok: true };
      },
      onChange: (next) => emitted.push(next),
      onZoomChange: () => {},
      doc,
      win,
      stack,
    });
    ctrl.mount(doc.body);
    ctrl.open();

    // 1. Tri multi-critères empilé : ajouter 2e critère, réordonner, vérifier état émis
    const addSortBtn = doc.querySelector('[data-action="add-sort-criterion"]') as HTMLElement | null;
    assert.ok(addSortBtn);
    addSortBtn.click();
    const secondField = doc.querySelector('[data-sort-criterion-field="1"]') as HTMLSelectElement | null;
    assert.ok(secondField);
    dispatchInputChange(secondField, 'priority');
    const secondDir = doc.querySelector('[data-sort-criterion-dir="1"]') as HTMLSelectElement | null;
    assert.ok(secondDir);
    dispatchInputChange(secondDir, 'desc');
    let latest = emitted[emitted.length - 1]!;
    assert.equal(latest.sortCriteria?.length, 2);
    assert.equal(latest.sortCriteria?.[1]?.field, 'priority');
    assert.equal(latest.sortCriteria?.[1]?.dir, 'desc');

    (doc.querySelector('[data-sort-criterion-action="up"][data-sort-criterion-target="1"]') as HTMLElement).click();
    latest = emitted[emitted.length - 1]!;
    assert.equal(latest.sortCriteria?.[0]?.field, 'priority');
    assert.equal(latest.sortBy, 'priority');

    // 2. Filtres rapides V1 : En retard + Sans catégorie (__none__) + custom status/prio
    (doc.querySelector('[data-filter-quick-date="overdue"]') as HTMLElement).click();
    (doc.querySelector('[data-filter-quick-toggle="hasMedia"]') as HTMLElement).click();
    const g1None = doc.querySelector('[data-filter-category-facet="categories:g1"] [data-filter-category="__none__"]') as HTMLElement | null;
    assert.ok(g1None);
    g1None.click();
    (doc.querySelector('[data-filter-custom-status="st-1"]') as HTMLElement).click();
    (doc.querySelector('[data-filter-custom-priority="pr-1"]') as HTMLElement).click();
    (doc.querySelector('[data-filter-recurrence-unit="weekly"]') as HTMLElement).click();

    latest = emitted[emitted.length - 1]!;
    assert.equal(latest.quickDateFilter, 'overdue');
    assert.equal(latest.hasMedia, true);
    assert.deepEqual(latest.categoryFilterByFacet?.['categories:g1'], ['__none__']);
    assert.deepEqual(latest.customStatusFilter, ['st-1']);
    assert.deepEqual(latest.customPriorityFilter, ['pr-1']);
    assert.deepEqual(latest.recurrenceUnits, ['weekly']);
    assert.ok(countActiveViewFilters(latest) >= 6);

    // 3. Q12 : syntaxWarning non bloquant
    dispatchInputChange(doc.querySelector('[data-filters-search-mode="true"]') as HTMLElement, 'boolean');
    dispatchInputChange(doc.querySelector('[data-filters-search="true"]') as HTMLElement, 'a et b');
    const warnEl = doc.querySelector('[data-filters-search-warning="true"]');
    assert.ok(warnEl);
    assert.equal(warnEl.hasAttribute('hidden'), false);
    assert.equal(warnEl.textContent, 'Utilisez ET en majuscules');
    assert.equal(emitted[emitted.length - 1]?.searchQuery, 'a et b');

    // 4. Descripteurs désactivés masquent sections Priorités et Récurrences
    ctrl.setEnabledModules([], [], { briqueFilterDescriptors: [], briqueSortDescriptors: [] });
    assert.equal(doc.querySelector('[data-filters-section="priorities"]'), null);
    assert.equal(doc.querySelector('[data-filter-recurrence-unit]'), null);
    assert.equal(doc.querySelector('[data-filters-toggle="showRecurrences"]'), null);

    ctrl.unmount();
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});
