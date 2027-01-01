/**
 * @file src/__tests__/architectureGuardCapitalisation.test.ts
 * @description Suite garde-fou sœur de `architectureGuard.test.ts` (garde ce dernier `< 1 350` l.) :
 *   - Vérifications réelles dépôt pour `G-1` (CSS tokens, `#cami-svg-sprite`, `position: fixed`),
 *     `G-2` (bundle `dist/assets/index-*.js` minifié + alerte préventive `>= 440 kB`),
 *     `G-3` (contrats navigateur critiques : `history`, backdrop, file pickers, `<button>` `user-select: text`),
 *     `G-4` (volet doc/scripts : `PROMPTS_ACTIFS.md` ↔ `PLANNING_PROMPTS_FREETIER.md` & `npm run <script>`),
 *     plafonds de modules garde-fous (`<= 20 Ko`, `< 1 350` l.) et exemption `C6-5` `*PROMPTS_ACTIFS.md`.
 *   - Auto-tests synthétiques positifs ET négatifs pour chaque règle `G-1` à `G-4` et les 4 micro-détecteurs déplacés.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  detectAwaitBeforeFilePicker,
  detectButtonWithUserSelectText,
  detectHiddenSvgSprite,
  detectLegacyDeadButtonClasses,
  detectSqlTableInterpolationInDataEngine,
  detectUnsafeBackdropClick,
  detectUnsafeConfirmedDoubleCheck,
  detectUnsafeHistoryNavigation,
  detectUtcDateSliceInUiOrBriques,
  extractUserSelectTextClasses,
  validateFixedOverlayContainers,
  validateThemeCssTokens,
} from './architectureBrowserAndCssGuard.ts';
import {
  DIST_BOOT_CHUNK_MAX_BYTES,
  DIST_BOOT_CHUNK_WARNING_BYTES,
  detectUnminifiedBootBundle,
  validateDistBootBundleBudgetWithWarning,
} from './architectureDistAndAntiFreezeGuard.ts';
import {
  validatePromptsNpmScripts,
  validatePromptsPlanningSync,
} from './architectureDocGuard.ts';

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

function collectTsFiles(dirAbs: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dirAbs)) return out;
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules' || entry.name === 'dist') continue;
      out.push(...collectTsFiles(path.join(dirAbs, entry.name)));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      out.push(path.join(dirAbs, entry.name));
    }
  }
  return out.sort();
}

test('Garde-fou capitalisation — G-1 : tokens CSS --cami-*, #cami-svg-sprite et conteneurs fixed', () => {
  const rootDir = process.cwd();
  const tokensCss = fs.readFileSync(path.join(rootDir, 'src/theme/tokens.css'), 'utf8');
  const baseCss = fs.readFileSync(path.join(rootDir, 'src/theme/base.css'), 'utf8');
  const printCss = fs.readFileSync(path.join(rootDir, 'src/theme/print.css'), 'utf8');

  const cssMap = new Map<string, string>([
    ['src/theme/base.css', baseCss],
    ['src/theme/print.css', printCss],
  ]);

  const tokenIssues = validateThemeCssTokens(tokensCss, cssMap);
  assert.deepEqual(tokenIssues, [], tokenIssues.join('\n'));

  const spriteIssues = [
    ...detectHiddenSvgSprite('src/theme/tokens.css', tokensCss),
    ...detectHiddenSvgSprite('src/theme/base.css', baseCss),
    ...detectHiddenSvgSprite('src/theme/print.css', printCss),
  ];
  assert.deepEqual(spriteIssues, [], spriteIssues.join('\n'));

  const fixedIssues = validateFixedOverlayContainers(baseCss);
  assert.deepEqual(fixedIssues, [], fixedIssues.join('\n'));
});

test('Garde-fou capitalisation — G-2 : minification dist/assets/index-*.js & alerte préventive 440 kB', (t) => {
  const rootDir = process.cwd();
  const report = validateDistBootBundleBudgetWithWarning(path.join(rootDir, 'dist'));
  for (const warning of report.warnings) {
    t.diagnostic(warning);
  }
  assert.deepEqual(report.violations, [], report.violations.join('\n'));
});

test('Garde-fou capitalisation — G-3 : contrats navigateur critiques sur src/', () => {
  const rootDir = process.cwd();
  const baseCss = fs.readFileSync(path.join(rootDir, 'src/theme/base.css'), 'utf8');
  const userSelectTextClasses = extractUserSelectTextClasses(baseCss);
  const violations: string[] = [];

  for (const absFile of collectTsFiles(path.join(rootDir, 'src'))) {
    const rel = toPosix(path.relative(rootDir, absFile));
    const content = fs.readFileSync(absFile, 'utf8');
    violations.push(...detectUnsafeHistoryNavigation(rel, content));
    violations.push(...detectUnsafeBackdropClick(rel, content));
    violations.push(...detectAwaitBeforeFilePicker(rel, content));
    violations.push(...detectButtonWithUserSelectText(rel, content, userSelectTextClasses));
  }

  assert.deepEqual(violations, [], violations.join('\n'));
});

test('Garde-fou capitalisation — G-4 (doc/scripts) & plafonds des helpers garde-fous', () => {
  const rootDir = process.cwd();
  const promptsPath = path.join(rootDir, 'regles-evolutions/PROMPTS_ACTIFS.md');
  const planningPath = path.join(rootDir, 'regles-evolutions/PLANNING_PROMPTS_FREETIER.md');

  if (fs.existsSync(promptsPath) && fs.existsSync(planningPath)) {
    const promptsContent = fs.readFileSync(promptsPath, 'utf8');
    const planningContent = fs.readFileSync(planningPath, 'utf8');
    const pkgJson = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };

    const syncIssues = validatePromptsPlanningSync(promptsContent, planningContent);
    assert.deepEqual(syncIssues, [], syncIssues.join('\n'));

    const scriptIssues = validatePromptsNpmScripts(promptsContent, pkgJson);
    assert.deepEqual(scriptIssues, [], scriptIssues.join('\n'));
  }

  const canonicalBytes = fs.statSync(path.join(rootDir, 'src/__tests__/architectureCanonicalGuard.ts')).size;
  const browserCssBytes = fs.statSync(path.join(rootDir, 'src/__tests__/architectureBrowserAndCssGuard.ts')).size;
  const mainGuardLines = fs
    .readFileSync(path.join(rootDir, 'src/__tests__/architectureGuard.test.ts'), 'utf8')
    .split(/\r?\n/).length;

  assert.ok(canonicalBytes <= 20 * 1024, `architectureCanonicalGuard.ts dépasse 20 Ko (${canonicalBytes} o)`);
  assert.ok(browserCssBytes <= 20 * 1024, `architectureBrowserAndCssGuard.ts dépasse 20 Ko (${browserCssBytes} o)`);
  assert.ok(mainGuardLines < 1350, `architectureGuard.test.ts atteint ${mainGuardLines} l. (>= 1 350 l.)`);
});

test('Auto-tests synthétiques — G-1 (positif & négatif)', () => {
  const tokens = ':root { --cami-ink: #fff; --cami-status-en_attente-bg: #111; }';
  const okCss = new Map([
    ['src/theme/base.css', '.a { color: var(--cami-ink); background: var(--cami-status-en_attente-bg); padding: var(--cami-list-depth); }'],
  ]);
  assert.deepEqual(validateThemeCssTokens(tokens, okCss), [], 'Tokens déclarés + JS whitelist + underscore doivent passer');

  const badCss = new Map([
    ['src/theme/base.css', '.a { color: var(--cami-fantome); }'],
    ['src/theme/print.css', '.b { border-color: var(--cami-absent); }'],
  ]);
  const tokenErrs = validateThemeCssTokens(tokens, badCss);
  assert.equal(tokenErrs.length, 2, 'Doit détecter les tokens manquants dans base.css et print.css');

  assert.equal(
    detectHiddenSvgSprite('src/theme/base.css', '#cami-svg-sprite { position: absolute; width: 0; height: 0; }').length,
    0,
    'Sprite SVG hors-écran accessible sans display: none doit passer'
  );
  assert.equal(
    detectHiddenSvgSprite('src/theme/base.css', '#cami-svg-sprite { display: none; }').length,
    1,
    'Doit bloquer display: none sur #cami-svg-sprite'
  );

  assert.equal(
    validateFixedOverlayContainers('.cami-progress-feedback { position: fixed; bottom: 0; } .cami-toast-stack { position: fixed; left: 0; }').length,
    0,
    'Conteneurs fixed doivent passer'
  );
  const clsErrs = validateFixedOverlayContainers(
    '.cami-progress-feedback { position: fixed; } .cami-toast-stack { position: relative; }'
  );
  assert.equal(clsErrs.length, 1, 'Doit bloquer .cami-toast-stack sans position: fixed');
  assert.ok(clsErrs[0].includes('.cami-toast-stack'));
});

test('Auto-tests synthétiques — G-2 (minification & seuil préventif 440 kB)', () => {
  const unminifiedSample = Array.from({ length: 30 }, (_, i) => `export const value_${i} = ${i};`).join('\n');
  assert.equal(detectUnminifiedBootBundle(unminifiedSample), true, 'Doit détecter un bundle non minifié');
  assert.equal(detectUnminifiedBootBundle('var a=1;'.repeat(1000)), false, 'Doit accepter un bundle minifié');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cami-g2-guard-'));
  try {
    const assetsDir = path.join(tmpDir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    const bootFile = path.join(assetsDir, 'index-ABC123.js');

    // Cas positif sous le seuil d'alerte (400 kB minifié)
    fs.writeFileSync(bootFile, 'x'.repeat(400_000));
    const okReport = validateDistBootBundleBudgetWithWarning(tmpDir, DIST_BOOT_CHUNK_MAX_BYTES, DIST_BOOT_CHUNK_WARNING_BYTES);
    assert.deepEqual(okReport.violations, []);
    assert.deepEqual(okReport.warnings, []);

    // Cas alerte préventive non bloquante (445 kB minifié)
    fs.writeFileSync(bootFile, 'x'.repeat(445_000));
    const warnReport = validateDistBootBundleBudgetWithWarning(tmpDir, DIST_BOOT_CHUNK_MAX_BYTES, DIST_BOOT_CHUNK_WARNING_BYTES);
    assert.deepEqual(warnReport.violations, [], '445 kB ne doit pas bloquer');
    assert.equal(warnReport.warnings.length, 1, '445 kB doit déclencher une alerte préventive');

    // Cas négatif non minifié
    fs.writeFileSync(bootFile, unminifiedSample);
    const unminReport = validateDistBootBundleBudgetWithWarning(tmpDir, DIST_BOOT_CHUNK_MAX_BYTES, DIST_BOOT_CHUNK_WARNING_BYTES);
    assert.equal(unminReport.violations.length, 1, 'Doit bloquer un bundle non minifié');
    assert.ok(unminReport.violations[0].includes('compile_applet'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Auto-tests synthétiques — G-3 (positif & négatif)', () => {
  // G-3a : history.back() / history.go()
  assert.equal(
    detectUnsafeHistoryNavigation('src/renderer/x.ts', 'window.history.back();').length,
    1,
    'Doit bloquer history.back() hors modalStack.ts'
  );
  assert.equal(
    detectUnsafeHistoryNavigation('src/ui-kit/modalStack.ts', 'win.history.back();').length,
    1,
    'Doit bloquer history.back() sans garde history.state dans modalStack.ts'
  );
  assert.equal(
    detectUnsafeHistoryNavigation(
      'src/ui-kit/modalStack.ts',
      'if (readId(win.history.state) !== null) { win.history.back(); }'
    ).length,
    0,
    'Doit autoriser history.back() gardé par history.state dans modalStack.ts'
  );

  // G-3b : click backdrop sans pointerdown/mousedown
  assert.equal(
    detectUnsafeBackdropClick(
      'src/ui-kit/badPanel.ts',
      "backdrop.addEventListener('click', (ev) => { if (ev.target === backdrop) close(); });"
    ).length,
    1,
    'Doit bloquer click target === backdrop sans pointerdown/mousedown'
  );
  assert.equal(
    detectUnsafeBackdropClick(
      'src/ui-kit/goodPanel.ts',
      "backdrop.addEventListener('pointerdown', (ev) => { down = ev.target === backdrop; }); backdrop.addEventListener('click', (ev) => { if (ev.target === backdrop && down) close(); });"
    ).length,
    0,
    'Doit autoriser click target === backdrop gardé par pointerdown'
  );

  // G-3c : await avant showDirectoryPicker / showOpenFilePicker / showSaveFilePicker
  assert.equal(
    detectAwaitBeforeFilePicker(
      'src/renderer/badPicker.ts',
      'async function pick() {\n  const mod = await import("./x.ts");\n  await window.showDirectoryPicker();\n}'
    ).length,
    1,
    'Doit bloquer await avant showDirectoryPicker dans src/renderer/'
  );
  assert.equal(
    detectAwaitBeforeFilePicker(
      'src/renderer/goodPicker.ts',
      'async function pick() {\n  const handle = await window.showDirectoryPicker();\n  return handle;\n}'
    ).length,
    0,
    'Doit autoriser await directement sur showDirectoryPicker sans await préalable'
  );
  assert.equal(
    detectAwaitBeforeFilePicker(
      'src/ui-kit/syncPicker.ts',
      'function pick() { return window.showOpenFilePicker(); }'
    ).length,
    0,
    'Doit autoriser un appel synchrone direct'
  );

  // G-3d : <button> associé à une classe user-select: text dans src/views/
  const classes = extractUserSelectTextClasses('.cami-title { user-select: text; } .cami-btn { user-select: none; }');
  assert.equal(classes.has('cami-title'), true);
  assert.equal(classes.has('cami-btn'), false);
  assert.equal(
    detectButtonWithUserSelectText(
      'src/views/list/row.ts',
      "const el = mkEl(doc, 'button', 'cami-title');",
      classes
    ).length,
    1,
    'Doit signaler <button> avec classe user-select: text'
  );
  assert.equal(
    detectButtonWithUserSelectText(
      'src/views/list/row.ts',
      "const el = mkEl(doc, 'span', 'cami-title'); el.setAttribute('role', 'button');",
      classes
    ).length,
    0,
    'Doit autoriser <span role="button"> avec classe user-select: text'
  );
});

test('Auto-tests synthétiques — G-4 (doc/scripts) & 4 micro-détecteurs déplacés', () => {
  // G-4 synchro PROMPTS ↔ PLANNING
  const promptsOk = '## Prompt 1 : A\n## Prompt 2 : B\nLancer `npm run lint` et `npm run test:guard`.';
  const planningOk = '- [ ] [Helium] **Prompt 1** : A\n- [ ] [Neon] **Prompt 2** : B';
  assert.deepEqual(validatePromptsPlanningSync(promptsOk, planningOk), []);
  assert.deepEqual(validatePromptsNpmScripts(promptsOk, { scripts: { lint: 'tsc', 'test:guard': 'node' } }), []);

  const planningMissing = '- [ ] [Helium] **Prompt 1** : A\n- [ ] [Neon] **Prompt 3** : C';
  const syncBad = validatePromptsPlanningSync(promptsOk, planningMissing);
  assert.equal(syncBad.length, 2, 'Doit détecter Prompt 2 absent du planning et Prompt 3 absent de PROMPTS_ACTIFS');

  const scriptBad = validatePromptsNpmScripts(
    'Exécuter `npm run test:inexistant`.',
    { scripts: { lint: 'tsc' } }
  );
  assert.equal(scriptBad.length, 1, 'Doit bloquer tout npm run <script> absent de package.json');

  // 4 micro-détecteurs déplacés depuis architectureCanonicalGuard.ts
  assert.equal(
    detectUnsafeConfirmedDoubleCheck(
      'src/views/list/index.ts',
      "await bus.dispatch({ kind: 'record.purge', confirmedDoubleCheck: true });"
    ).length,
    1
  );
  assert.equal(
    detectUnsafeConfirmedDoubleCheck(
      'src/renderer/x.ts',
      "const ok = await openConfirmDialog({ title: 'X', message: 'Y' });\nif (ok) bus.dispatch({ kind: 'record.purge', confirmedDoubleCheck: true });"
    ).length,
    1
  );
  assert.equal(
    detectUnsafeConfirmedDoubleCheck(
      'src/renderer/x.ts',
      "const ok = await openConfirmDialog({ title: 'X', doubleConfirm: true });\nif (ok) bus.dispatch({ kind: 'record.purge', confirmedDoubleCheck: true });"
    ).length,
    0
  );

  assert.equal(
    detectLegacyDeadButtonClasses('src/ui-kit/demo.ts', "btn.className = 'btn-action btn-action-primary';").length,
    1
  );
  assert.equal(
    detectLegacyDeadButtonClasses('src/ui-kit/demo.ts', "btn.className = 'cami-btn cami-btn-primary';").length,
    0
  );

  assert.equal(
    detectUtcDateSliceInUiOrBriques('src/briques/planification-capacite/index.ts', 'const d = new Date().toISOString().slice(0, 10);').length,
    1
  );
  assert.equal(
    detectUtcDateSliceInUiOrBriques('src/views/list/index.ts', "const d = now.toISOString().split('T')[0];").length,
    1
  );
  assert.equal(
    detectUtcDateSliceInUiOrBriques('src/compute/hlc.ts', 'const d = new Date().toISOString().slice(0, 10);').length,
    0
  );

  assert.equal(
    detectSqlTableInterpolationInDataEngine(
      'src/data-engine/deltaSyncApplyHelpers.ts',
      'driver.exec(`UPDATE ${op.entityTable} SET deleted_at = ? WHERE id = ?;`, [now, id]);'
    ).length,
    1
  );
  assert.equal(
    detectSqlTableInterpolationInDataEngine(
      'src/data-engine/recordsRepository.ts',
      'driver.query(`SELECT id FROM records WHERE id IN (${placeholders});`, ids);'
    ).length,
    0
  );
});
