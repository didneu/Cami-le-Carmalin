/**
 * @file src/__tests__/appShell.test.ts
 * @description Test unitaire de validation du socle Cami le Carmalin (v2.0.0.0) :
 *   - Identité et version
 *   - Montage réel de la coquille Option 2A (mountShell)
 *   - Validation du Guide de démarrage v2 (public/docs/mode-d-emploi.html)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP_VERSION, APP_NAME, mountShell } from '../appEntry.ts';
import { installDomHarness } from './helpers/domTestHarness.ts';

test('l identité de l application est Cami le Carmalin', () => {
  assert.equal(APP_NAME, 'Cami le Carmalin');
});

test('la version initiale du nouveau socle est v2.0.0.0', () => {
  assert.equal(APP_VERSION, '2.0.0.0');
});

test('mountShell() monte la coquille réelle Option 2A et ses composants interactifs', () => {
  const harness = installDomHarness();
  try {
    const root = harness.document.createElement('div');
    root.id = 'cami-root';
    harness.document.body.appendChild(root);

    const handle = mountShell(harness.document as unknown as Document);
    assert.ok(handle, 'mountShell retourne une poignée');

    // 1. Présence du sprite SVG #cami-svg-sprite
    const sprite = harness.document.getElementById('cami-svg-sprite');
    assert.ok(sprite, 'Le sprite SVG #cami-svg-sprite est monté');

    // 2. Présence de l en-tête Option M1
    const header = harness.document.querySelector('header.cami-header');
    assert.ok(header, 'L en-tête Option M1 est présent');

    // 3. Présence du logo #brand-logo
    const logo = harness.document.getElementById('brand-logo');
    assert.ok(logo, 'Le logo officiel #brand-logo est présent');

    // 4. Présence du bouton Menu ☰
    const menuBtn = (harness.document.querySelector('.cami-header-menu-btn') ??
      harness.document.querySelector('[data-action="open-menu"]')) as any;
    assert.ok(menuBtn, 'Le bouton Menu ☰ est présent');

    // 5. Présence de l écran First-Run dans la zone .cami-viewport-main
    const viewport = harness.document.querySelector('.cami-viewport-main');
    assert.ok(viewport, 'La zone de contenu .cami-viewport-main est présente');
    const firstRun = viewport.querySelector('.cami-first-run');
    assert.ok(firstRun, 'L écran First-Run est monté dans le viewport');

    // 6. Test ouverture Menu ☰ et bascule Mode Développeur sur 5 clics rapides
    menuBtn.click();
    const drawer = harness.document.querySelector('.cami-drawer');
    assert.ok(drawer, 'Le tiroir de navigation Menu ☰ est ouvert');

    const versionBtn = harness.document.querySelector('.cami-drawer-version-trigger') as any;
    assert.ok(versionBtn, 'Le bouton de version du tiroir est présent');

    for (let i = 0; i < 5; i++) {
      versionBtn.click();
    }
    assert.equal(versionBtn.getAttribute('data-dev-mode'), 'true', 'Le Mode Développeur est activé après 5 clics');

    // 7. Absence d erreur au démontage
    handle.unmount();
    assert.equal(root.childNodes.length, 0, 'Le contenu de root est nettoyé après unmount');
  } finally {
    harness.cleanup();
  }
});

test('Guide de démarrage v2 public/docs/mode-d-emploi.html est conforme', () => {
  const guidePath = path.resolve(process.cwd(), 'public/docs/mode-d-emploi.html');
  assert.ok(fs.existsSync(guidePath), 'Le fichier public/docs/mode-d-emploi.html existe');

  const stats = fs.statSync(guidePath);
  assert.ok(stats.size > 0 && stats.size < 30 * 1024, `Le fichier pèse < 30 Ko (actuel : ${stats.size} octets)`);

  const content = fs.readFileSync(guidePath, 'utf8');
  assert.ok(content.includes('Cami le Carmalin'), 'Le guide mentionne Cami le Carmalin');
  assert.ok(content.includes('v2.0.0.0'), 'Le guide mentionne v2.0.0.0');
  assert.ok(!content.includes('Mes Agendas Autonomes'), 'Le guide ne contient pas Mes Agendas Autonomes');
  assert.ok(!/tâche/i.test(content), 'Le guide ne contient pas le mot tâche');
  assert.ok(!content.includes('🗑️'), 'Le guide ne contient pas l emoji corbeille 🗑️');
});
