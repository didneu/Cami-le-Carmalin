/**
 * @file src/__tests__/themeAndZoom.test.ts
 * @description Tests unitaires de la Tranche 3.2 (Lot 3.2.2) :
 *   - Micro-cache anti-flash (<= 3 clés, zéro localStorage.clear(), tolérance aux pannes)
 *   - Normalisation et migration v1 des thèmes / densité / teintes
 *   - Contrôleur runtime : data-theme, data-density, meta theme-color, zoom dissocié
 *   - Bornage strict [50..200]% / [75..150]%, pas de 5 % et zéro transform: scale()
 *   - Micro-harnais DOM pur TypeScript (Option 1A) et nettoyage globalThis.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearVisualBootCache,
  normalizeAccent,
  normalizeDensityId,
  normalizeThemeId,
  readVisualBootCache,
  writeVisualBootCache,
} from '../theme/visualBootCache.ts';
import {
  DATA_SCALE_MAX_PCT,
  DATA_SCALE_MIN_PCT,
  DEFAULT_ZOOM_PREFS,
  THEME_COLOR_META_MAP,
  UI_SCALE_MAX_PCT,
  UI_SCALE_MIN_PCT,
  ZOOM_STEP_PCT,
  applyBootVisualCache,
  applyDensity,
  applyTheme,
  applyZoomPrefs,
  clampDataScalePct,
  clampUiScalePct,
  getActiveTheme,
  getActiveZoomPrefs,
  resetZoomPrefs,
  stepZoomPct,
  syncThemeFromCanonicalStores,
} from '../theme/themeController.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import { attachDataPinchZoom, attachPinchZoomToDataZone } from '../ui-kit/zoomPanelAndPinch.ts';

test('Theme & Zoom — Normalisation des identifiants et migration v1 transparente', () => {
  // Thèmes historiques v1
  assert.equal(normalizeThemeId('sombre'), 'dark');
  assert.equal(normalizeThemeId('SOMBRE'), 'dark');
  assert.equal(normalizeThemeId('clair'), 'light');
  assert.equal(normalizeThemeId('CLAIR'), 'light');
  assert.equal(normalizeThemeId('forest'), 'forest');
  assert.equal(normalizeThemeId('leger'), 'leger');

  // Thèmes v2 natifs
  assert.equal(normalizeThemeId('dark'), 'dark');
  assert.equal(normalizeThemeId('light'), 'light');

  // Replis défensifs sur thèmes invalides ou null/undefined
  assert.equal(normalizeThemeId('inconnu'), 'dark');
  assert.equal(normalizeThemeId(''), 'dark');
  assert.equal(normalizeThemeId(null), 'dark');
  assert.equal(normalizeThemeId(undefined), 'dark');
  assert.equal(normalizeThemeId(42), 'dark');

  // Densités
  assert.equal(normalizeDensityId('compact'), 'compact');
  assert.equal(normalizeDensityId('normal'), 'normal');
  assert.equal(normalizeDensityId('comfort'), 'comfort');
  assert.equal(normalizeDensityId('NORMAL'), 'normal');
  assert.equal(normalizeDensityId('inconnu'), 'normal');
  assert.equal(normalizeDensityId(null), 'normal');

  // Teintes d'accentuation
  assert.equal(normalizeAccent('1'), '1');
  assert.equal(normalizeAccent('12'), '12');
  assert.equal(normalizeAccent('13'), '');
  assert.equal(normalizeAccent('bleu'), '');
  assert.equal(normalizeAccent(null), '');
});

test('Theme & Zoom — Micro-cache anti-flash (3 clés strictes, zéro localStorage.clear())', () => {
  const harness = installDomHarness();
  try {
    // 1. Initialement vide
    clearVisualBootCache();
    const initial = readVisualBootCache();
    assert.deepEqual(initial, { theme: 'dark', density: 'normal', accent: '' });

    // 2. Écriture partielle puis totale
    writeVisualBootCache({ theme: 'forest' });
    assert.equal(harness.window.localStorage.getItem('cami_v2_theme'), 'forest');
    assert.equal(harness.window.localStorage.getItem('cami_v2_density'), null);

    writeVisualBootCache({ density: 'compact', accent: '7' });
    const cached = readVisualBootCache();
    assert.deepEqual(cached, { theme: 'forest', density: 'compact', accent: '7' });

    // 3. Migration v1 via cache
    harness.window.localStorage.setItem('cami_v2_theme', 'sombre');
    const migrated = readVisualBootCache();
    assert.equal(migrated.theme, 'dark');

    // 4. Nettoyage ciblé via 3 removeItem sans jamais appeler localStorage.clear()
    let clearCalled = false;
    const originalClear = harness.window.localStorage.clear.bind(harness.window.localStorage);
    harness.window.localStorage.clear = () => {
      clearCalled = true;
      originalClear();
    };

    // On ajoute une autre clé quelconque dans localStorage pour vérifier qu'elle n'est pas purgée
    harness.window.localStorage.setItem('autre_cle_non_visuelle', 'preservee');
    clearVisualBootCache();

    assert.equal(clearCalled, false, 'clearVisualBootCache ne doit JAMAIS appeler localStorage.clear()');
    assert.equal(harness.window.localStorage.getItem('cami_v2_theme'), null);
    assert.equal(harness.window.localStorage.getItem('cami_v2_accent'), null);
    assert.equal(harness.window.localStorage.getItem('cami_v2_density'), null);
    assert.equal(harness.window.localStorage.getItem('autre_cle_non_visuelle'), 'preservee');
  } finally {
    harness.cleanup();
  }
});

test('Theme & Zoom — Résilience du micro-cache si localStorage indisponible ou lève une exception', () => {
  const harness = installDomHarness();
  try {
    // Simulation d'une exception SecurityError (navigation privée stricte)
    harness.window.localStorage.getItem = () => {
      throw new Error('SecurityError: Access is denied for this document');
    };
    harness.window.localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    harness.window.localStorage.removeItem = () => {
      throw new Error('Blocked');
    };

    // Aucune exception ne doit fuiter au boot
    assert.doesNotThrow(() => {
      const fallback = readVisualBootCache();
      assert.deepEqual(fallback, { theme: 'dark', density: 'normal', accent: '' });
      writeVisualBootCache({ theme: 'light' });
      clearVisualBootCache();
    });
  } finally {
    harness.cleanup();
  }
});

test('Theme & Zoom — Application du thème, de la densité et de meta[name="theme-color"]', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document;

    // Test des 4 thèmes WCAG AA
    for (const [themeId, expectedColor] of Object.entries(THEME_COLOR_META_MAP)) {
      const applied = applyTheme(themeId as any, doc);
      assert.equal(applied, themeId);
      assert.equal(doc.documentElement.getAttribute('data-theme'), themeId);

      const meta = doc.querySelector('meta[name="theme-color"]');
      assert.ok(meta, `La balise <meta name="theme-color"> doit exister pour ${themeId}`);
      assert.equal(meta.getAttribute('content'), expectedColor);

      // Persistance dans le micro-cache
      assert.equal(harness.window.localStorage.getItem('cami_v2_theme'), themeId);
    }

    // Application de la densité
    const d1 = applyDensity('compact', doc);
    assert.equal(d1, 'compact');
    assert.equal(doc.documentElement.getAttribute('data-density'), 'compact');
    assert.equal(harness.window.localStorage.getItem('cami_v2_density'), 'compact');

    const d2 = applyDensity('comfort', doc);
    assert.equal(d2, 'comfort');
    assert.equal(doc.documentElement.getAttribute('data-density'), 'comfort');

    // Boot cache automatique (P2.3a : ne réécrit pas localStorage si vierge)
    clearVisualBootCache();
    assert.equal(harness.window.localStorage.length, 0);
    const cleanBoot = applyBootVisualCache(doc);
    assert.deepEqual(cleanBoot, { theme: 'dark', density: 'normal', accent: null });
    assert.equal(harness.window.localStorage.length, 0, 'P2.3a : applyBootVisualCache ne doit rien écrire dans localStorage');

    writeVisualBootCache({ theme: 'forest', density: 'normal', accent: '3' });
    const bootResult = applyBootVisualCache(doc);
    assert.deepEqual(bootResult, { theme: 'forest', density: 'normal', accent: '3' });
    assert.equal(doc.documentElement.getAttribute('data-theme'), 'forest');
    assert.equal(doc.documentElement.getAttribute('data-density'), 'normal');
  } finally {
    harness.cleanup();
  }
});

test('Theme & Zoom — Bornage strict du zoom et pas fixes de 5 %', () => {
  // Bornes de données [50..200]
  assert.equal(clampDataScalePct(100), 100);
  assert.equal(clampDataScalePct(49), DATA_SCALE_MIN_PCT);
  assert.equal(clampDataScalePct(0), DATA_SCALE_MIN_PCT);
  assert.equal(clampDataScalePct(-50), DATA_SCALE_MIN_PCT);
  assert.equal(clampDataScalePct(201), DATA_SCALE_MAX_PCT);
  assert.equal(clampDataScalePct(999), DATA_SCALE_MAX_PCT);
  assert.equal(clampDataScalePct(NaN), 100);
  assert.equal(clampDataScalePct(Infinity), 100);
  assert.equal(clampDataScalePct(104.4), 104);
  assert.equal(clampDataScalePct(104.6), 105);

  // Bornes UI [75..150]
  assert.equal(clampUiScalePct(100), 100);
  assert.equal(clampUiScalePct(74), UI_SCALE_MIN_PCT);
  assert.equal(clampUiScalePct(0), UI_SCALE_MIN_PCT);
  assert.equal(clampUiScalePct(-20), UI_SCALE_MIN_PCT);
  assert.equal(clampUiScalePct(151), UI_SCALE_MAX_PCT);
  assert.equal(clampUiScalePct(300), UI_SCALE_MAX_PCT);
  assert.equal(clampUiScalePct(NaN), 100);
  assert.equal(clampUiScalePct(-Infinity), 100);

  // Pas de zoom de 5 %
  assert.equal(stepZoomPct(100, 1, 'data'), 105);
  assert.equal(stepZoomPct(100, -1, 'data'), 95);
  assert.equal(stepZoomPct(195, 2, 'data'), 200); // Plafond 200
  assert.equal(stepZoomPct(55, -2, 'data'), 50); // Plancher 50

  assert.equal(stepZoomPct(100, 1, 'ui'), 105);
  assert.equal(stepZoomPct(100, -1, 'ui'), 95);
  assert.equal(stepZoomPct(145, 2, 'ui'), 150); // Plafond 150
  assert.equal(stepZoomPct(80, -2, 'ui'), 75); // Plancher 75
});

test('Theme & Zoom — Application du zoom dissocié et absence totale de transform: scale()', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document;

    // Reset initial
    const reset = resetZoomPrefs(doc);
    assert.deepEqual(reset, DEFAULT_ZOOM_PREFS);
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-data'), '1');
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-ui'), '1');
    assert.equal(doc.documentElement.style.getPropertyValue('transform'), '');

    // Application zoom personnalisé : données à 125 %, UI à 90 %
    const prefs = applyZoomPrefs({ dataScalePct: 125, uiScalePct: 90, pinchEnabled: false }, doc);
    assert.deepEqual(prefs, { dataScalePct: 125, uiScalePct: 90, pinchEnabled: false });

    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-data'), '1.25');
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-ui'), '0.9');

    // Invariant d'architecture strict : transform ne doit JAMAIS être touché
    assert.equal(doc.documentElement.style.getPropertyValue('transform'), '');
    assert.equal(doc.documentElement.style.transform, '');

    // Reset préservant pinchEnabled (false)
    const resetPreserved = resetZoomPrefs(doc);
    assert.deepEqual(resetPreserved, { dataScalePct: 100, uiScalePct: 100, pinchEnabled: false });
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-data'), '1');
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-ui'), '1');
    assert.equal(doc.documentElement.style.getPropertyValue('transform'), '');
  } finally {
    harness.cleanup();
  }
});

test('Theme & Zoom — Resynchronisation depuis les magasins canoniques (spaces + local_device_kv)', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document;

    const res = syncThemeFromCanonicalStores(
      'leger',
      'compact',
      { dataScalePct: 140, uiScalePct: 110, pinchEnabled: true },
      doc
    );

    assert.equal(res.theme, 'leger');
    assert.equal(res.density, 'compact');
    assert.deepEqual(res.zoomPrefs, { dataScalePct: 140, uiScalePct: 110, pinchEnabled: true });

    assert.equal(doc.documentElement.getAttribute('data-theme'), 'leger');
    assert.equal(doc.documentElement.getAttribute('data-density'), 'compact');
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-data'), '1.4');
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-ui'), '1.1');
    assert.equal(harness.window.localStorage.getItem('cami_v2_theme'), 'leger');
    assert.equal(harness.window.localStorage.getItem('cami_v2_density'), 'compact');
  } finally {
    harness.cleanup();
  }
});

test('Theme & Zoom — Pincement tactile P1 sur zone de données et garde I.13 sur champ actif', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document;
    const dataZone = doc.createElement('div') as unknown as HTMLElement;
    doc.body.appendChild(dataZone as unknown as any);

    let currentPrefs = { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true };
    const pinchHandle = attachPinchZoomToDataZone({
      target: dataZone,
      getPrefs: () => currentPrefs,
      onChange: (next) => {
        currentPrefs = next;
      },
      doc: doc as unknown as Document,
    });

    // 1. Pincement 2 doigts valide : ajuste --cami-scale-data sans toucher --cami-scale-ui
    dataZone.dispatchEvent(new MockEvent('touchstart', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 100, clientY: 0 }],
    }) as unknown as Event);

    const moveEv = new MockEvent('touchmove', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 140, clientY: 0 }],
    });
    dataZone.dispatchEvent(moveEv as unknown as Event);

    assert.equal(moveEv.defaultPrevented, true);
    assert.equal(currentPrefs.dataScalePct, 140);
    assert.equal(currentPrefs.uiScalePct, 100, '--cami-scale-ui ne doit jamais être modifié par le pincement');
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-data'), '1.4');
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-scale-ui'), '1');

    dataZone.dispatchEvent(new MockEvent('touchend', { touches: [] }) as unknown as Event);

    // 2. Test NÉGATIF (a) : lorsqu'un <input> a le focus, le pincement à 2 doigts est ignoré
    const inputEl = doc.createElement('input') as unknown as HTMLElement;
    doc.body.appendChild(inputEl as unknown as any);
    (inputEl as any).focus();
    assert.ok((doc.activeElement as unknown) === (inputEl as unknown), 'inputEl doit avoir le focus');

    const moveWhileInputFocused = new MockEvent('touchmove', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 180, clientY: 0 }],
    });
    dataZone.dispatchEvent(new MockEvent('touchstart', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 100, clientY: 0 }],
    }) as unknown as Event);
    dataZone.dispatchEvent(moveWhileInputFocused as unknown as Event);

    assert.equal(moveWhileInputFocused.defaultPrevented, false, 'preventDefault ne doit pas être appelé en saisie');
    assert.equal(currentPrefs.dataScalePct, 140, 'dataScalePct ne doit pas bouger quand input a le focus');

    // Idem avec <textarea>
    const textareaEl = doc.createElement('textarea') as unknown as HTMLElement;
    doc.body.appendChild(textareaEl as unknown as any);
    (textareaEl as any).focus();
    assert.ok((doc.activeElement as unknown) === (textareaEl as unknown), 'textareaEl doit avoir le focus');

    dataZone.dispatchEvent(new MockEvent('touchstart', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 100, clientY: 0 }],
    }) as unknown as Event);
    dataZone.dispatchEvent(moveWhileInputFocused as unknown as Event);
    assert.equal(currentPrefs.dataScalePct, 140);

    // 3. Test NÉGATIF (b) : cycle attach -> pinch -> detach -> re-attach sans fuite d'écouteur
    pinchHandle.detach();

    // Après detach : aucun effet sur dataScalePct même hors focus
    (inputEl as any).blur();
    (textareaEl as any).blur();
    assert.ok(doc.activeElement === null, 'activeElement doit être nul après blur');
    dataZone.dispatchEvent(new MockEvent('touchstart', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 100, clientY: 0 }],
    }) as unknown as Event);
    const moveAfterDetach = new MockEvent('touchmove', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 200, clientY: 0 }],
    });
    dataZone.dispatchEvent(moveAfterDetach as unknown as Event);
    assert.equal(moveAfterDetach.defaultPrevented, false);
    assert.equal(currentPrefs.dataScalePct, 140, 'Aucun zoom après detach');

    // Ré-attachement propre (re-attach)
    const rePinchHandle = attachDataPinchZoom({
      target: dataZone,
      getPrefs: () => currentPrefs,
      onChange: (next) => {
        currentPrefs = next;
      },
      doc: doc as unknown as Document,
    });

    dataZone.dispatchEvent(new MockEvent('touchstart', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 100, clientY: 0 }],
    }) as unknown as Event);
    const moveReattach = new MockEvent('touchmove', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 80, clientY: 0 }],
    });
    dataZone.dispatchEvent(moveReattach as unknown as Event);
    assert.equal(moveReattach.defaultPrevented, true);
    assert.equal(currentPrefs.dataScalePct, 112); // 140 * 0.8 = 112

    rePinchHandle.detach();
  } finally {
    harness.cleanup();
  }
});

test('DOM Harness — Simulation complète du DOM, des événements, de history et nettoyage', async () => {
  const g = globalThis as any;
  const initialWin = g.window;

  const harness = installDomHarness({
    url: 'http://localhost/app',
    mediaMatches: { '(prefers-reduced-motion: reduce)': true },
  });

  try {
    const { document, window, flushRaf } = harness;
    assert.ok(document.documentElement);
    assert.ok(document.head);
    assert.ok(document.body);

    // Éléments, attributs, classList, dataset
    const div = document.createElement('div');
    div.id = 'test-id';
    div.classList.add('c1', 'c2');
    div.dataset.myCustomVal = 'bonjour';
    div.setAttribute('aria-label', 'Étiquette');
    document.body.appendChild(div);

    assert.equal(div.className, 'c1 c2');
    assert.equal(div.getAttribute('data-my-custom-val'), 'bonjour');
    assert.ok(div.closest('#test-id') === div);
    assert.ok(document.querySelector('.c1.c2') === div);
    assert.equal(document.querySelectorAll('body div').length, 1);

    // Événements
    let clicked = false;
    div.addEventListener('click', () => {
      clicked = true;
    });
    div.click();
    assert.equal(clicked, true);

    // History et popstate
    let popstateFired = false;
    window.addEventListener('popstate', (e: any) => {
      popstateFired = true;
      assert.equal(e.state?.step, 1);
    });
    window.history.pushState({ step: 1 }, 'Step 1', '/step1');
    window.history.pushState({ step: 2 }, 'Step 2', '/step2');
    assert.equal(window.history.length, 3);
    window.history.back();
    assert.equal(popstateFired, false, 'popstate doit être asynchrone par défaut (fidèle navigateur)');
    await Promise.resolve();
    assert.equal(popstateFired, true);

    // matchMedia
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    assert.equal(mq.matches, true);
    const mq2 = window.matchMedia('(display-mode: standalone)');
    assert.equal(mq2.matches, false);

    // requestAnimationFrame
    let rafTicks = 0;
    window.requestAnimationFrame(() => {
      rafTicks++;
    });
    assert.equal(rafTicks, 0);
    flushRaf(16);
    assert.equal(rafTicks, 1);
  } finally {
    harness.cleanup();
  }

  // Vérifier la restauration propre de globalThis
  assert.ok(g.window === initialWin);
  assert.ok(g.document === undefined);
  assert.ok(g.localStorage === undefined);
});

test('Theme — Tokens Rose/Magenta framboise --cami-overdue-* dans les 4 thèmes et styles 1.A', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  const tokensCss = fs.readFileSync(path.join(process.cwd(), 'src/theme/tokens.css'), 'utf8');
  const baseCss = fs.readFileSync(path.join(process.cwd(), 'src/theme/base.css'), 'utf8');

  // 1. Présence des tokens Rose/Magenta framboise dans les 4 thèmes
  // dark (#f472b6) & forest (#f9a8d4 pour contraste WCAG AA sur surface active)
  assert.ok(tokensCss.includes('--cami-overdue-fg: #f472b6;'), 'dark doit définir --cami-overdue-fg #f472b6');
  assert.ok(tokensCss.includes('--cami-overdue-fg: #f9a8d4;'), 'forest doit définir --cami-overdue-fg #f9a8d4');
  assert.ok(tokensCss.includes('--cami-overdue-border: #ec4899;'), 'dark/forest doit définir --cami-overdue-border #ec4899');
  assert.ok(tokensCss.includes('--cami-overdue-bg: rgba(236, 72, 153, 0.14);'), 'dark/forest doit définir --cami-overdue-bg');

  // light & leger
  assert.ok(tokensCss.includes('--cami-overdue-fg: #9d174d;'), 'light/leger doit définir --cami-overdue-fg #9d174d');
  assert.ok(tokensCss.includes('--cami-overdue-border: #db2777;'), 'light/leger doit définir --cami-overdue-border #db2777');
  assert.ok(tokensCss.includes('--cami-overdue-bg: rgba(219, 39, 119, 0.10);'), 'light/leger doit définir --cami-overdue-bg');

  // 2. Présence de .cami-list-primary-date avec tabular-nums
  assert.ok(baseCss.includes('.cami-list-primary-date'), 'base.css doit définir .cami-list-primary-date');
  assert.ok(baseCss.includes('font-variant-numeric: tabular-nums'), '.cami-list-primary-date doit utiliser tabular-nums');

  // 3. Présence des 12 tons sémantiques 1.A sur .cami-list-row[data-row-tone]
  const expectedTones = [
    'supprime',
    'termine',
    'archivable',
    'virtual',
    'overdue',
    'prio:faible',
    'prio:normale',
    'prio:important',
    'prio:urgent',
    'prio:critique',
    'prio:super',
    'default',
  ];
  for (const tone of expectedTones) {
    assert.ok(
      baseCss.includes(`[data-row-tone="${tone}"]`),
      `base.css doit styler [data-row-tone="${tone}"]`
    );
  }
});

test('Couture C4-8 — Résolution des 5 tokens CSS manquants et rafraîchissement getActiveTheme / ?theme=', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const tokensCss = fs.readFileSync(path.join(process.cwd(), 'src/theme/tokens.css'), 'utf8');
  const baseCss = fs.readFileSync(path.join(process.cwd(), 'src/theme/base.css'), 'utf8');

  const expectedTokens: ReadonlyArray<[string, string]> = [
    ['--cami-surface-elevated', 'var(--cami-surface-alt)'],
    ['--cami-focus-ring', 'var(--cami-focus)'],
    ['--cami-on-accent', 'var(--cami-accent-on-solid)'],
    ['--cami-radius-pill', 'var(--cami-radius-full)'],
    ['--cami-font-2xl', '28px'],
  ];
  for (const [token, expectedValue] of expectedTokens) {
    assert.ok(
      tokensCss.includes(`${token}: ${expectedValue};`),
      `tokens.css doit définir ${token}: ${expectedValue}; (C4-8)`
    );
  }

  // Vérifie que les boutons actifs de récurrence utilisent --cami-accent-solid / --cami-accent-on-solid (WCAG AA)
  assert.ok(
    baseCss.includes('.cami-brique-recurrence-day-btn[aria-pressed="true"]') &&
      baseCss.includes('background-color: var(--cami-accent-solid);') &&
      baseCss.includes('color: var(--cami-accent-on-solid);'),
    'Les boutons actifs de récurrence doivent garantir le contraste WCAG AA avec --cami-accent-solid / --cami-accent-on-solid'
  );

  // Vérifie le rafraîchissement dynamique de getActiveTheme() et de ?theme= après changement de thème
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const win = harness.window as unknown as Window;
    const { openTemplateFirstOpenNoticeModal } = await import('../renderer/templateNoticeModal.ts');
    const { createNavigationOverlayStack } = await import('../ui-kit/modalStack.ts');
    const stack = createNavigationOverlayStack({ doc, win });
    const blueprint = {
      templateId: '01-carnet-echeances',
      publicGroup: 'particuliers' as const,
      titleKey: 'template.01.title',
      descriptionKey: 'template.01.description',
      noticeHtmlId: '01-carnet-echeances',
      iconId: '1B',
      defaultToneId: '1' as const,
      defaultTimeMode: 'date_only' as const,
      defaultViewId: 'list',
      allowedViewIds: ['list'],
      defaultEnabledModules: ['priorites'],
      defaultCategoryId: null,
      defaultVisibleFieldIds: ['title'],
      defaultFields: [],
      defaultStatus: 'active' as const,
      defaultPriority: 'normale' as const,
      hideCompletedByDefault: true,
      hideArchivableByDefault: true,
      hideRecurrencesByDefault: false,
      schemaVersion: 1,
    };

    applyTheme('dark', harness.document, false);
    assert.equal(getActiveTheme(harness.document), 'dark');
    applyTheme('forest', harness.document, false);
    assert.equal(getActiveTheme(harness.document), 'forest');

    const modal = openTemplateFirstOpenNoticeModal({
      blueprint,
      userProfile: { dismissedTemplateNotices: [] },
      onDismissTemplateNotice: async () => undefined,
      doc,
      stack,
      currentTheme: getActiveTheme(harness.document),
    });
    assert.ok(modal, 'La modale de notice doit être ouverte');
    const link = modal.element.querySelector('a.cami-template-notice-link') as HTMLAnchorElement | null;
    assert.ok(link, 'Le lien vers la notice HTML doit exister');
    assert.ok(
      (link.href || link.getAttribute('href') || '').includes('?theme=forest'),
      'Le lien Notice HTML doit refléter le thème actif courant (?theme=forest)'
    );
    await modal.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Impression C5-8 — print.css imprimable (.cami-editor-modal valeurs, .cami-list-row, .cami-print-page-break) & @page dynamique', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const printCss = fs.readFileSync(path.join(process.cwd(), 'src/theme/print.css'), 'utf8');

  assert.ok(printCss.includes('.cami-list-row'), 'print.css doit appliquer break-inside: avoid sur .cami-list-row');
  assert.ok(printCss.includes('.cami-print-page-break'), 'print.css doit exposer .cami-print-page-break');
  assert.ok(printCss.includes('break-before: page'), 'print.css doit forcer break-before: page sur .cami-print-page-break');
  assert.ok(
    printCss.includes('.cami-editor-modal input:not([type="checkbox"])') &&
      printCss.includes('display: block !important;'),
    'Les champs saisis dans .cami-editor-modal doivent rester imprimables en style texte plat'
  );
  assert.equal(
    /\.cami-editor-modal input,\s*\.cami-editor-modal textarea,\s*\.cami-editor-modal select\s*\{\s*display:\s*none/i.test(printCss),
    false
  );

  const {
    PRINT_PAGE_STYLE_ELEMENT_ID,
    buildCarnetPrintPageCss,
    clearCarnetPrintPageStyle,
    syncCarnetPrintPageStyle,
  } = await import('../theme/printSettingsStyle.ts');
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const space = {
      id: 'c-print',
      kind: 'carnet' as const,
      name: 'Impression',
      templateId: null,
      payload: {
        printPaperFormat: 'Letter',
        printOrientation: 'landscape',
        printMarginsMm: 18,
      },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '1',
      deletedAt: null,
    };
    assert.equal(
      buildCarnetPrintPageCss(space),
      '@media print { @page { size: letter landscape; margin: 18mm; } }'
    );
    syncCarnetPrintPageStyle(doc, space);
    const styleEl = doc.getElementById(PRINT_PAGE_STYLE_ELEMENT_ID);
    assert.ok(styleEl);
    assert.equal(styleEl.textContent, '@media print { @page { size: letter landscape; margin: 18mm; } }');

    clearCarnetPrintPageStyle(doc);
    assert.equal(doc.getElementById(PRINT_PAGE_STYLE_ELEMENT_ID), null);
  } finally {
    harness.cleanup();
  }
});
