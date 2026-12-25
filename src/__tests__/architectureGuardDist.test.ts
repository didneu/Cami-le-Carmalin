/**
 * @file src/__tests__/architectureGuardDist.test.ts
 * @description Suite garde-fou dédiée aux contrôles `dist/` + `sw.js` (`P0.4`), anti-gel des tests,
 *   cohérence canonique (`G1`/`G5`/`G9`) et auto-tests associés (scission préventive `2A`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  collectPreventiveSizeWarnings,
  detectLegacyDeadButtonClasses,
  detectUnsafeConfirmedDoubleCheck,
  detectUtcDateSliceInUiOrBriques,
  runCanonicalGuardSelfTests,
  validateCanonicalBriqueIds,
  validateWorkerRpcContracts,
} from './architectureCanonicalGuard.ts';
import {
  detectSwInstallSkipWaiting,
  detectUnboundedRuntimeWhileTrue,
  detectUnboundedTestLoops,
  detectUnsafeDomAssertions,
  validateDistOfflineBundle,
  validatePackageTestTimeouts,
  validateSafeTestRunnerScript,
  validateTestHarnessesAntiFreeze,
} from './architectureDistAndAntiFreezeGuard.ts';

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

function collectFilesRecursive(
  dirAbs: string,
  extensions: string[],
  ignoreDirNames = new Set(['node_modules', 'dist', '.git', '__tests__'])
): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dirAbs)) return results;
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (ignoreDirNames.has(entry.name)) continue;
      results.push(...collectFilesRecursive(path.join(dirAbs, entry.name), extensions, ignoreDirNames));
    } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(path.join(dirAbs, entry.name));
    }
  }
  return results.sort();
}

test('Garde-fou v2 — Conformité prod hors-ligne dist/ & précache récursif docs/**/*.html (P0.4)', () => {
  const rootDir = process.cwd();
  const distDir = path.join(rootDir, 'dist');
  const distViolations = validateDistOfflineBundle(distDir);
  assert.deepEqual(distViolations, [], `Violations bundle prod hors-ligne :\n${distViolations.join('\n')}`);

  if (fs.existsSync(distDir)) {
    const swContent = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf8');
    assert.equal(
      swContent.includes('./docs/notices/01-carnet-echeances.html'),
      true,
      'dist/sw.js doit précacher ./docs/notices/01-carnet-echeances.html (P0.4)'
    );
  }
});

test('Garde-fou v2 — Anti-gel des tests (harnais inspect.custom & Proxy, runTestsSafe.mjs, assertions DOM sûres, boucles bornées)', () => {
  const rootDir = process.cwd();
  const helpersDir = path.join(rootDir, 'src', '__tests__', 'helpers');
  const helpers = new Map<string, string>();
  if (fs.existsSync(helpersDir)) {
    for (const absFile of collectFilesRecursive(helpersDir, ['.ts'], new Set())) {
      const rel = toPosix(path.relative(rootDir, absFile));
      helpers.set(rel, fs.readFileSync(absFile, 'utf8'));
    }
  }
  const helperIssues = validateTestHarnessesAntiFreeze(helpers);
  assert.deepEqual(helperIssues, [], helperIssues.join('\n'));

  const runnerPath = path.join(rootDir, 'scripts', 'runTestsSafe.mjs');
  const runnerIssues = validateSafeTestRunnerScript(fs.existsSync(runnerPath) ? fs.readFileSync(runnerPath, 'utf8') : null);
  assert.deepEqual(runnerIssues, [], runnerIssues.join('\n'));

  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };
  const timeoutIssues = validatePackageTestTimeouts(pkg);
  assert.deepEqual(timeoutIssues, [], timeoutIssues.join('\n'));

  const testsDir = path.join(rootDir, 'src', '__tests__');
  const domAssertIssues: string[] = [];
  const loopIssues: string[] = [];
  if (fs.existsSync(testsDir)) {
    for (const entry of fs.readdirSync(testsDir).sort()) {
      if (!entry.endsWith('.test.ts') || entry.startsWith('architectureGuard')) continue;
      const rel = `src/__tests__/${entry}`;
      const content = fs.readFileSync(path.join(testsDir, entry), 'utf8');
      domAssertIssues.push(...detectUnsafeDomAssertions(rel, content));
      loopIssues.push(...detectUnboundedTestLoops(rel, content));
    }
  }
  assert.deepEqual(domAssertIssues, [], domAssertIssues.join('\n'));
  assert.deepEqual(loopIssues, [], loopIssues.join('\n'));

  const runtimeLoopIssues: string[] = [];
  for (const absFile of collectFilesRecursive(path.join(rootDir, 'src'), ['.ts'])) {
    const rel = toPosix(path.relative(rootDir, absFile));
    runtimeLoopIssues.push(...detectUnboundedRuntimeWhileTrue(rel, fs.readFileSync(absFile, 'utf8')));
  }
  assert.deepEqual(runtimeLoopIssues, [], runtimeLoopIssues.join('\n'));
});

test('Garde-fou v2 — Cohérence canonique briqueId (G5), intégrité contrats RPC (G1) & veille préventive > 450 l. / > 22 Ko (G9)', (t) => {
  const rootDir = process.cwd();
  const srcDir = path.join(rootDir, 'src');
  const entitlementPath = path.join(srcDir, 'kernel', 'entitlementGate.ts');
  const templatesDir = path.join(srcDir, 'templates');
  const templates: { readonly relPath: string; readonly defaultEnabledModules: readonly string[] }[] = [];
  if (fs.existsSync(templatesDir)) {
    for (const jsonFile of collectFilesRecursive(templatesDir, ['.json'])) {
      const parsed = JSON.parse(fs.readFileSync(jsonFile, 'utf8')) as { defaultEnabledModules?: unknown };
      if (Array.isArray(parsed.defaultEnabledModules)) {
        templates.push({
          relPath: toPosix(path.relative(rootDir, jsonFile)),
          defaultEnabledModules: parsed.defaultEnabledModules.filter((v): v is string => typeof v === 'string'),
        });
      }
    }
  }
  const briqueIssues = validateCanonicalBriqueIds(fs.readFileSync(entitlementPath, 'utf8'), templates);
  assert.deepEqual(briqueIssues, [], `Dérive d'identifiants briqueId :\n${briqueIssues.join('\n')}`);

  const rpcIssues = validateWorkerRpcContracts(
    fs.readFileSync(path.join(srcDir, 'contracts', 'workers.ts'), 'utf8'),
    fs.readFileSync(path.join(srcDir, 'contracts', 'computeWorkers.ts'), 'utf8'),
    fs.readFileSync(path.join(srcDir, 'contracts', 'workerQueries.ts'), 'utf8')
  );
  assert.deepEqual(rpcIssues, [], `Dérive contrats RPC Worker :\n${rpcIssues.join('\n')}`);

  const runtimeModules = collectFilesRecursive(srcDir, ['.ts']).map((abs) => ({
    relPath: toPosix(path.relative(rootDir, abs)),
    content: fs.readFileSync(abs, 'utf8'),
  }));
  const warnings = collectPreventiveSizeWarnings(runtimeModules);
  if (warnings.length > 0) {
    const summary = warnings.map((w) => `${w.relPath} (${w.lines} l. / ${(w.bytes / 1024).toFixed(1)} Ko)`).join(', ');
    t.diagnostic(`Veille préventive (> 450 l. ou > 22 Ko) : ${summary}`);
  }

  const microGuardIssues: string[] = [];
  for (const mod of runtimeModules) {
    microGuardIssues.push(...detectUnsafeConfirmedDoubleCheck(mod.relPath, mod.content));
    microGuardIssues.push(...detectLegacyDeadButtonClasses(mod.relPath, mod.content));
    microGuardIssues.push(...detectUtcDateSliceInUiOrBriques(mod.relPath, mod.content));
  }
  assert.deepEqual(microGuardIssues, [], `Violations micro-détecteurs mécaniques :\n${microGuardIssues.join('\n')}`);

  runCanonicalGuardSelfTests();
});

test('Auto-test détecteurs anti-gel & dist/ — harnais, superviseur, assertions DOM, boucles et notices dist/sw.js', () => {
  const helperBad = validateTestHarnessesAntiFreeze(
    new Map([['src/__tests__/helpers/domTestHarness.ts', 'export class X { constructor() { new Proxy({}, {}); } }']])
  );
  assert.equal(helperBad.length, 4, 'Doit signaler absence inspect.custom, gardes Proxy symbol/then et purge _rafQueue');

  const runnerBad = validateSafeTestRunnerScript('spawn("node", ["--test"]);');
  assert.equal(runnerBad.length, 8, 'Doit vérifier les 8 garanties du superviseur OS runTestsSafe.mjs');
  assert.equal(validateSafeTestRunnerScript(null).length, 1, 'Doit signaler un superviseur manquant');

  const timeoutBad = validatePackageTestTimeouts({
    scripts: {
      test: 'tsx --test src/__tests__/a.test.ts',
      'test:ui': 'node scripts/runTestsSafe.mjs --test-timeout=15000 --file-timeout=25000 --total-timeout=60000 src/__tests__/b.test.ts',
      build: 'vite build',
    },
  });
  assert.equal(timeoutBad.length, 3, 'Doit exiger runTestsSafe.mjs, --test-timeout, --file-timeout et --total-timeout');
  assert.ok(timeoutBad.every((e) => e.includes('"test"')));

  const badDomAsserts = detectUnsafeDomAssertions(
    'src/__tests__/fake.test.ts',
    [
      'assert.equal(a.nextElementSibling, b);',
      'assert.equal(btn.element.parentNode, container);',
      'assert.equal(harness.document.activeElement, closeBtn as unknown as any);',
      'assert.equal(btn.element.textContent, "OK");',
      'assert.ok(a.nextElementSibling === b);',
    ].join('\n')
  );
  assert.equal(badDomAsserts.length, 3, 'Doit bloquer uniquement les comparaisons de références DOM/harnais');

  const badLoops = detectUnboundedTestLoops(
    'src/__tests__/fake.test.ts',
    'while (navigationOverlayStack.getTop()) { pop(); }\nwhile (true) { break; }'
  );
  assert.equal(badLoops.length, 2, 'Doit bloquer while(...getTop()) et while(true) dans les tests');

  assert.equal(detectUnboundedRuntimeWhileTrue('src/kernel/bus.ts', 'while ( true ) { step(); }').length, 1);
  assert.equal(detectUnboundedRuntimeWhileTrue('src/renderer/view.ts', 'while(true){break;}').length, 1);
  assert.equal(detectUnboundedRuntimeWhileTrue('src/kernel/bus.ts', '// while (true)\nfor (let i = 0; i < 10; i++) {}').length, 0);

  assert.equal(
    detectSwInstallSkipWaiting("self.addEventListener('install', () => { self.skipWaiting(); });").length,
    1
  );

  // Auto-test P0.4 : vérifie la détection d'une notice HTML absente de dist/sw.js
  const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'cami-dist-guard-'));
  try {
    fs.mkdirSync(path.join(tmpDist, 'docs', 'notices'), { recursive: true });
    fs.writeFileSync(path.join(tmpDist, 'index.html'), '<script src="./assets/app.js"></script>');
    fs.writeFileSync(path.join(tmpDist, 'docs', 'notices', '01-carnet-echeances.html'), '<html></html>');
    fs.writeFileSync(path.join(tmpDist, 'sw.js'), "const SW_PRECACHE_MANIFEST = ['./index.html'];");
    const missingNoticeErrs = validateDistOfflineBundle(tmpDist);
    assert.ok(
      missingNoticeErrs.some((e) => e.includes('./docs/notices/01-carnet-echeances.html')),
      'Doit signaler toute notice HTML sous dist/docs/ absente du précache dist/sw.js'
    );
  } finally {
    fs.rmSync(tmpDist, { recursive: true, force: true });
  }
});
