/**
 * @file src/__tests__/iconsAndSymbols.test.ts
 * @description Tests unitaires de la Tranche 3.2 (Lot 3.2.3) :
 *   - 73 icônes Clay 3D (1B–72B + 73B) et 4 symboles système sans doublon d'ID
 *   - Idempotence de ensureIconSpriteMounted() et masquage du sprite
 *   - Primitives .trash-icon-svg (zéro emoji corbeille), récurrence/exception et #brand-logo
 *   - Repli défensif sur iconId inconnu et immunité contre l'injection HTML dans <title>.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_CLAY3D_ICON_IDS,
  CLAY3D_ICON_IDS,
  CLAY3D_SYMBOL_MARKUP,
  CLAY3D_VARIANT_ICON_IDS,
  SYSTEM_SYMBOL_MARKUP,
} from '../theme/clay3dSymbols.ts';
import {
  ALL_CLAY3D_ICON_IDS as ICONS_ALL_CLAY3D_IDS,
  FALLBACK_ICON_SYMBOL_ID,
  SPRITE_ELEMENT_ID,
  createBrandLogoSvg,
  createIconSvg,
  createRecurrenceIconSvg,
  createTrashIconSvg,
  ensureExtendedIconsMounted,
  ensureIconSpriteMounted,
  isKnownClay3dIconId,
  resolveIconSymbolId,
} from '../theme/icons.ts';
import { installDomHarness } from './helpers/domTestHarness.ts';

test('Clay 3D & Symboles système — 73 icônes (1B–72B + 73B), 3 variantes V1 et 4 symboles système sans doublon', () => {
  assert.equal(CLAY3D_ICON_IDS.length, 73);
  assert.deepEqual(CLAY3D_VARIANT_ICON_IDS, ['11B_unlocked', '13B_collapse', '39B_collapse']);
  assert.equal(ALL_CLAY3D_ICON_IDS.length, 76);
  assert.deepEqual(ICONS_ALL_CLAY3D_IDS, ALL_CLAY3D_ICON_IDS);

  for (let i = 1; i <= 73; i++) {
    const expectedId = `${i}B`;
    assert.equal(CLAY3D_ICON_IDS[i - 1], expectedId, `Identifiant attendu à l'index ${i - 1} : ${expectedId}`);
    assert.equal(isKnownClay3dIconId(expectedId), true);
    const markup = CLAY3D_SYMBOL_MARKUP[expectedId as keyof typeof CLAY3D_SYMBOL_MARKUP];
    assert.ok(markup.startsWith(`<symbol id="cami-ico-${expectedId}"`), `Symbole manquant pour ${expectedId}`);
    assert.ok(markup.endsWith('</symbol>'));
  }

  for (const variantId of ['11B_unlocked', '13B_collapse', '39B_collapse'] as const) {
    assert.equal(isKnownClay3dIconId(variantId), true, `Variante ${variantId} doit être reconnue`);
    assert.equal(resolveIconSymbolId(variantId), `cami-ico-${variantId}`);
    const markup = CLAY3D_SYMBOL_MARKUP[variantId];
    assert.ok(markup.startsWith(`<symbol id="cami-ico-${variantId}"`), `Symbole manquant pour ${variantId}`);
    assert.ok(markup.endsWith('</symbol>'));
  }
  assert.notEqual(CLAY3D_SYMBOL_MARKUP['11B_unlocked'], CLAY3D_SYMBOL_MARKUP['11B']);
  assert.notEqual(CLAY3D_SYMBOL_MARKUP['13B_collapse'], CLAY3D_SYMBOL_MARKUP['13B']);
  assert.notEqual(CLAY3D_SYMBOL_MARKUP['39B_collapse'], CLAY3D_SYMBOL_MARKUP['39B']);

  // Distinction visuelle 73B vs 38B / 42B
  assert.notEqual(CLAY3D_SYMBOL_MARKUP['73B'], CLAY3D_SYMBOL_MARKUP['38B']);
  assert.notEqual(CLAY3D_SYMBOL_MARKUP['73B'], CLAY3D_SYMBOL_MARKUP['42B']);

  // 4 symboles système permanents
  const systemIds = [
    'cami-ico-trash',
    'cami-ico-recurrence',
    'cami-ico-recurrence-exception',
    'cami-ico-brand-logo',
  ] as const;
  assert.deepEqual(Object.keys(SYSTEM_SYMBOL_MARKUP), systemIds);
  for (const sysId of systemIds) {
    const markup = SYSTEM_SYMBOL_MARKUP[sysId];
    assert.ok(markup.startsWith(`<symbol id="${sysId}"`), `Symbole système manquant : ${sysId}`);
    assert.ok(markup.endsWith('</symbol>'));
  }
  assert.ok(SYSTEM_SYMBOL_MARKUP['cami-ico-trash'].includes('currentColor'));

  // Aucun doublon d'ID parmi les 80 symboles
  const allSymbolMarkups = [
    ...Object.values(CLAY3D_SYMBOL_MARKUP),
    ...Object.values(SYSTEM_SYMBOL_MARKUP),
  ];
  const extractedIds = allSymbolMarkups.map((m) => {
    const match = /<symbol\s+id="([^"]+)"/.exec(m);
    assert.ok(match, `Attribut id manquant dans ${m}`);
    return match[1];
  });
  assert.equal(extractedIds.length, 80);
  assert.equal(new Set(extractedIds).size, 80, 'Tous les IDs de <symbol> doivent être uniques');
});

test('Icônes — Conformité volumétrie, zéro import v1 et zéro emoji corbeille dans src/theme/*.ts', () => {
  const themeDir = path.join(process.cwd(), 'src', 'theme');
  const tsFiles = fs.readdirSync(themeDir).filter((f) => f.endsWith('.ts'));
  assert.ok(tsFiles.includes('clay3dSymbols.ts'));
  assert.ok(tsFiles.includes('clay3dCoreSymbols.ts'));
  assert.ok(tsFiles.includes('clay3dExtendedSymbols.ts'));
  assert.ok(tsFiles.includes('icons.ts'));

  const trashEmoji = String.fromCodePoint(0x1f5d1, 0xfe0f);
  const trashBase = String.fromCodePoint(0x1f5d1);

  for (const file of tsFiles) {
    const content = fs.readFileSync(path.join(themeDir, file), 'utf8');
    assert.equal(content.includes(trashEmoji), false, `${file} ne doit jamais contenir l'emoji corbeille`);
    assert.equal(content.includes(trashBase), false, `${file} ne doit jamais contenir le pictogramme corbeille Unicode`);
    assert.equal(content.includes('reference_historique_v1'), false, `${file} ne doit jamais référencer l'archive v1`);
  }

  const symbolsLines = fs.readFileSync(path.join(themeDir, 'clay3dSymbols.ts'), 'utf8').split('\n').length;
  const iconsLines = fs.readFileSync(path.join(themeDir, 'icons.ts'), 'utf8').split('\n').length;
  assert.equal(symbolsLines <= 600, true, `clay3dSymbols.ts doit être <= 600 l. (actuel : ${symbolsLines})`);
  assert.equal(iconsLines <= 280, true, `icons.ts doit être <= 280 l. (actuel : ${iconsLines})`);
});

test('Sprite SVG — Montage noyau idempotent puis injection différée des 80 symboles', async () => {
  assert.equal(ensureIconSpriteMounted(undefined), null);
  assert.equal(await ensureExtendedIconsMounted(undefined), false);

  const harness = installDomHarness();
  try {
    const { document } = harness;
    const first = ensureIconSpriteMounted(document as unknown as Document);
    assert.ok(first);
    assert.equal(first.getAttribute('id'), SPRITE_ELEMENT_ID);
    assert.equal(first.getAttribute('aria-hidden'), 'true');
    assert.equal(first.classList.contains('cami-sr-sprite'), true);
    assert.equal(first.style.visibility, 'hidden');
    assert.notEqual(first.style.display, 'none');

    // Deuxième appel idempotent : même nœud, un seul #cami-svg-sprite dans le DOM
    const second = ensureIconSpriteMounted(document as unknown as Document);
    assert.equal(second, first);
    assert.equal(document.querySelectorAll(`#${SPRITE_ELEMENT_ID}`).length, 1);

    // Noyau synchrone monté immédiatement : 21 icônes (dont 11B_unlocked, 13B_collapse) + 4 symboles système = 25 symboles
    const coreSymbols = first.querySelectorAll('symbol');
    assert.equal(coreSymbols.length, 25);
    assert.ok(first.querySelector('defs'));
    assert.ok(document.getElementById('cami-ico-1B'));
    assert.ok(document.getElementById('cami-ico-11B_unlocked'));
    assert.ok(document.getElementById('cami-ico-13B_collapse'));
    assert.ok(document.getElementById('cami-ico-73B'));
    assert.ok(document.getElementById('cami-ico-trash'));
    assert.ok(document.getElementById('cami-ico-recurrence'));
    assert.ok(document.getElementById('cami-ico-recurrence-exception'));
    assert.ok(document.getElementById('cami-ico-brand-logo'));
    assert.equal(document.getElementById('cami-ico-48B'), null);
    assert.equal(document.getElementById('cami-ico-39B_collapse'), null);

    // Injection différée idempotente : atteint exactement 80 symboles sans doublon
    assert.equal(await ensureExtendedIconsMounted(document as unknown as Document), true);
    assert.equal(await ensureExtendedIconsMounted(document as unknown as Document), true);
    const mountedSymbols = first.querySelectorAll('symbol');
    assert.equal(mountedSymbols.length, 80);
    const mountedIds = Array.from(mountedSymbols).map((el) => el.getAttribute('id'));
    assert.equal(new Set(mountedIds).size, 80);
    assert.ok(document.getElementById('cami-ico-48B'));
    assert.ok(document.getElementById('cami-ico-39B_collapse'));
  } finally {
    harness.cleanup();
  }
});

test('Fabriques SVG — Repli défensif, .trash-icon-svg, récurrence/exception, #brand-logo et sécurité', () => {
  assert.equal(isKnownClay3dIconId('1B'), true);
  assert.equal(isKnownClay3dIconId('73B'), true);
  assert.equal(isKnownClay3dIconId('11B_unlocked'), true);
  assert.equal(isKnownClay3dIconId('13B_collapse'), true);
  assert.equal(isKnownClay3dIconId('39B_collapse'), true);
  assert.equal(isKnownClay3dIconId('unknown'), false);
  assert.equal(isKnownClay3dIconId(''), false);

  assert.equal(resolveIconSymbolId('73B'), 'cami-ico-73B');
  assert.equal(resolveIconSymbolId('unknown'), FALLBACK_ICON_SYMBOL_ID);
  assert.equal(resolveIconSymbolId('unknown'), 'cami-ico-1B');
  assert.equal(resolveIconSymbolId(''), 'cami-ico-1B');

  const harness = installDomHarness();
  try {
    // 1. Icône décorative + repli inconnu
    const fallbackSvg = createIconSvg('unknown', { sizePx: 32, className: 'custom-ico' });
    assert.equal(fallbackSvg.getAttribute('aria-hidden'), 'true');
    assert.equal(fallbackSvg.getAttribute('role'), null);
    assert.equal(fallbackSvg.getAttribute('width'), '32');
    assert.equal(fallbackSvg.getAttribute('height'), '32');
    assert.equal(fallbackSvg.classList.contains('custom-ico'), true);
    assert.equal(fallbackSvg.querySelector('use')?.getAttribute('href'), '#cami-ico-1B');

    // 2. Icône signifiante + immunité injection dans <title>
    const xssPayload = '<img src=x onerror=alert(1)>';
    const labeledSvg = createIconSvg('73B', {
      sizePx: 44,
      ariaLabel: 'Transfert calendrier .ics',
      title: xssPayload,
    });
    assert.equal(labeledSvg.getAttribute('role'), 'img');
    assert.equal(labeledSvg.getAttribute('aria-label'), 'Transfert calendrier .ics');
    assert.equal(labeledSvg.getAttribute('aria-hidden'), null);
    assert.equal(labeledSvg.getAttribute('data-clay-icon'), '73B');
    assert.equal(labeledSvg.querySelector('img'), null, 'Le titre ne doit jamais être interprété comme HTML');
    assert.equal(labeledSvg.querySelector('title')?.textContent, xssPayload);
    assert.equal(labeledSvg.querySelector('use')?.getAttribute('href'), '#cami-ico-73B');

    // 3. Corbeille .trash-icon-svg
    const trashSvg = createTrashIconSvg({ ariaLabel: 'Mettre à la corbeille' });
    assert.equal(trashSvg.classList.contains('trash-icon-svg'), true);
    assert.equal(trashSvg.getAttribute('role'), 'img');
    assert.equal(trashSvg.getAttribute('aria-label'), 'Mettre à la corbeille');
    assert.equal(trashSvg.querySelector('use')?.getAttribute('href'), '#cami-ico-trash');

    // 4. Récurrence vs Exception
    const recSvg = createRecurrenceIconSvg(false, { title: 'Élément récurrent' });
    assert.equal(recSvg.classList.contains('cami-ico-recurrence'), true);
    assert.equal(recSvg.classList.contains('cami-ico-recurrence-exception'), false);
    assert.equal(recSvg.querySelector('use')?.getAttribute('href'), '#cami-ico-recurrence');

    const excSvg = createRecurrenceIconSvg(true, { title: 'Occurrence modifiée de cet élément récurrent' });
    assert.equal(excSvg.classList.contains('cami-ico-recurrence-exception'), true);
    assert.equal(excSvg.classList.contains('cami-ico-recurrence'), false);
    assert.equal(excSvg.querySelector('use')?.getAttribute('href'), '#cami-ico-recurrence-exception');

    // 5. Logo officiel #brand-logo
    const logoSvg = createBrandLogoSvg({ sizePx: 40, title: 'Cami le Carmalin' });
    assert.equal(logoSvg.getAttribute('id'), 'brand-logo');
    assert.equal(logoSvg.getAttribute('width'), '40');
    assert.equal(logoSvg.getAttribute('height'), '40');
    assert.equal(logoSvg.querySelector('use')?.getAttribute('href'), '#cami-ico-brand-logo');
  } finally {
    harness.cleanup();
  }
});
