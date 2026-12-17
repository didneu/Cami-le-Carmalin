/**
 * @file src/__tests__/architectureGuard.test.ts
 * @description Garde-fou mécanique v2 de « Cami le Carmalin » (Phase 1C) :
 *   1. DAG étanche à 6 compartiments (contrôle dynamique sur les dossiers présents), zéro cycle,
 *      zéro import horizontal entre Briques ou Vues, zéro fuite vers /reference_historique_v1/.
 *   2. Plafonds de volumétrie v2 (code, tests et documentation cadre) et Tables des matières enrichies.
 *   3. Zéro couleur codée en dur hors src/theme/ (tolérance explicite <meta name="theme-color">).
 *   4. Zéro donnée métier dans localStorage (exceptions bornées : visualBootCache <= 3 clés, migration v1 lecture seule).
 *   5. Zéro eval()/new Function() et zéro dépendance bannie dans package.json.
 *   6. Cohérence SAF (source unique REGLES_CONCEPTION_DEV.md §5.1) et versionnage (syncVersion.ts).
 *   7. Auto-tests unitaires synthétiques prouvant le déclenchement effectif de chaque détecteur.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkWorkspaceVersionConsistency } from '../../scripts/syncVersion.ts';

type V2Layer =
  | 'contracts'
  | 'data-engine'
  | 'compute'
  | 'theme'
  | 'ui-kit'
  | 'i18n'
  | 'kernel'
  | 'renderer'
  | 'views'
  | 'briques'
  | 'templates'
  | 'entry'
  | 'other';

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

function collectFilesRecursive(
  dirAbs: string,
  extensions: string[],
  excludeDirs: Set<string> = new Set(['__tests__'])
): string[] {
  if (!fs.existsSync(dirAbs)) return [];
  const results: string[] = [];
  const entries = fs.readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const fullPath = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) {
      if (excludeDirs.has(entry.name)) continue;
      results.push(...collectFilesRecursive(fullPath, extensions, excludeDirs));
    } else if (entry.isFile()) {
      if (entry.name.endsWith('.test.ts')) continue;
      if (extensions.some((ext) => entry.name.endsWith(ext))) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

function stripComments(content: string, isHtml: boolean = false): string {
  if (isHtml) {
    return content.replace(/<!--[\s\S]*?-->/g, '');
  }
  return content
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

export function classifyV2Layer(relPosix: string): V2Layer {
  if (relPosix === 'src/appEntry.ts') return 'entry';
  if (relPosix.startsWith('src/contracts/')) return 'contracts';
  if (relPosix.startsWith('src/data-engine/')) return 'data-engine';
  if (relPosix.startsWith('src/compute/')) return 'compute';
  if (relPosix.startsWith('src/theme/')) return 'theme';
  if (relPosix.startsWith('src/ui-kit/')) return 'ui-kit';
  if (relPosix.startsWith('src/i18n/')) return 'i18n';
  if (relPosix.startsWith('src/kernel/')) return 'kernel';
  if (relPosix.startsWith('src/renderer/')) return 'renderer';
  if (relPosix.startsWith('src/views/')) return 'views';
  if (relPosix.startsWith('src/briques/')) return 'briques';
  if (relPosix.startsWith('src/templates/')) return 'templates';
  return 'other';
}

function extractScopedGroupId(relPosix: string, prefix: 'src/briques/' | 'src/views/'): string | null {
  if (!relPosix.startsWith(prefix)) return null;
  const rest = relPosix.slice(prefix.length);
  const firstSegment = rest.split('/')[0];
  return firstSegment ? firstSegment.replace(/\.ts$/, '') : null;
}

export function extractImportSpecifiers(content: string): string[] {
  const cleaned = stripComments(content, false);
  const specifiers: string[] = [];
  const patterns = [
    /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const re of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(cleaned)) !== null) {
      specifiers.push(match[1]);
    }
  }
  return specifiers;
}

function resolveVirtualTsImport(fromRel: string, specifier: string, moduleSet: Set<string>): string | null {
  if (!specifier.startsWith('.')) return null;
  const joined = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), specifier));
  const candidates = [joined, `${joined}.ts`, path.posix.join(joined, 'index.ts')];
  for (const cand of candidates) {
    if (moduleSet.has(cand)) return cand;
  }
  return null;
}

export function analyzeImportGraph(modules: Map<string, string>): string[] {
  const violations: string[] = [];
  const moduleSet = new Set(modules.keys());
  const adj = new Map<string, string[]>();

  for (const [fromRel, content] of modules.entries()) {
    const fromLayer = classifyV2Layer(fromRel);
    const deps: string[] = [];

    for (const spec of extractImportSpecifiers(content)) {
      if (spec.includes('reference_historique_v1')) {
        violations.push(`Fuite interdite vers l'archive v1 dans ${fromRel} : "${spec}"`);
        continue;
      }

      const toRel = resolveVirtualTsImport(fromRel, spec, moduleSet);
      if (!toRel) continue;
      deps.push(toRel);

      const toLayer = classifyV2Layer(toRel);

      if (toLayer === 'entry' && fromRel !== toRel) {
        violations.push(`Violation DAG : ${fromRel} ne doit pas importer le point d'entrée ${toRel}`);
      }
      if (fromLayer === 'contracts' && toLayer !== 'contracts') {
        violations.push(`Violation DAG : src/contracts/ (${fromRel}) ne peut importer que src/contracts/ (trouvé : ${toRel})`);
      }
      if (fromLayer === 'compute' && !['contracts', 'compute'].includes(toLayer)) {
        violations.push(`Violation DAG : src/compute/ (${fromRel}) ne doit pas importer ${toRel} (${toLayer})`);
      }
      if (fromLayer === 'data-engine') {
        const isAllowedCompute =
          toLayer === 'compute' &&
          ['src/compute/uuidv7.ts', 'src/compute/hlc.ts', 'src/compute/rankKey.ts'].includes(toRel);
        if (!['contracts', 'data-engine'].includes(toLayer) && !isAllowedCompute) {
          violations.push(`Violation DAG : src/data-engine/ (${fromRel}) ne doit pas importer ${toRel} (${toLayer})`);
        }
      }
      if (['theme', 'ui-kit', 'i18n'].includes(fromLayer) && !['contracts', 'theme', 'ui-kit', 'i18n'].includes(toLayer)) {
        violations.push(`Violation DAG : ${fromRel} (${fromLayer}) ne doit pas importer ${toRel} (${toLayer})`);
      }
      if (fromLayer === 'kernel' && ['renderer', 'views', 'briques', 'templates'].includes(toLayer)) {
        violations.push(`Violation DAG : le Micro-Noyau ${fromRel} doit rester aveugle à ${toRel} (${toLayer})`);
      }
      if (fromLayer === 'renderer' && ['briques', 'templates'].includes(toLayer)) {
        violations.push(`Violation DAG : src/renderer/ (${fromRel}) ne doit pas importer ${toRel} (${toLayer})`);
      }
      if (fromLayer === 'views') {
        if (toLayer === 'briques' || toLayer === 'templates') {
          violations.push(`Violation DAG : la Vue ${fromRel} ne doit pas importer ${toRel} (${toLayer})`);
        }
        if (toLayer === 'views') {
          const fromView = extractScopedGroupId(fromRel, 'src/views/');
          const toView = extractScopedGroupId(toRel, 'src/views/');
          if (fromView && toView && fromView !== toView) {
            violations.push(`Import horizontal interdit entre Vues : ${fromRel} (${fromView}) -> ${toRel} (${toView})`);
          }
        }
      }
      if (fromLayer === 'briques') {
        if (toLayer === 'templates') {
          violations.push(`Violation DAG : la Brique ${fromRel} ne doit pas importer un Template (${toRel})`);
        }
        if (toLayer === 'briques') {
          const fromBrique = extractScopedGroupId(fromRel, 'src/briques/');
          const toBrique = extractScopedGroupId(toRel, 'src/briques/');
          if (fromBrique && toBrique && fromBrique !== toBrique) {
            violations.push(`Import horizontal interdit entre Briques : ${fromRel} (${fromBrique}) -> ${toRel} (${toBrique})`);
          }
        }
      }
    }

    adj.set(fromRel, deps);
  }

  // Détection exhaustive de cycles (DFS 3 couleurs : 0 non visité, 1 en cours, 2 terminé)
  const state = new Map<string, number>();
  const dfs = (node: string, stack: string[]) => {
    state.set(node, 1);
    for (const next of adj.get(node) || []) {
      const st = state.get(next) || 0;
      if (st === 1) {
        violations.push(`Cycle d'imports détecté : ${[...stack, node, next].join(' -> ')}`);
      } else if (st === 0) {
        dfs(next, [...stack, node]);
      }
    }
    state.set(node, 2);
  };

  for (const mod of modules.keys()) {
    if ((state.get(mod) || 0) === 0) {
      dfs(mod, []);
    }
  }

  return violations;
}

export function detectHardcodedColors(relPosix: string, content: string): string[] {
  if (relPosix.startsWith('src/theme/')) return [];
  const isHtml = relPosix.endsWith('.html');
  let cleaned = stripComments(content, isHtml);
  if (isHtml) {
    // Tolérance explicite de la balise PWA standard <meta name="theme-color" content="..." />
    cleaned = cleaned.replace(/<meta\b[^>]*name=["']theme-color["'][^>]*>/gi, '');
  }

  const violations: string[] = [];
  const colorRe =
    /(?<![A-Za-z0-9_-])#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?![A-Za-z0-9_-])|\b(?:rgba?|hsla?|oklch|oklab)\s*\(/gi;
  let match: RegExpExecArray | null;
  while ((match = colorRe.exec(cleaned)) !== null) {
    violations.push(`Couleur codée en dur interdite hors src/theme/ dans ${relPosix} : "${match[0]}"`);
  }
  return violations;
}

export function detectForbiddenLocalStorage(relPosix: string, content: string): string[] {
  const cleaned = stripComments(content, false);
  if (!/\blocalStorage\b/.test(cleaned)) return [];

  const isVisualBootCache =
    relPosix === 'src/theme/visualBootCache.ts' || relPosix === 'src/kernel/visualBootCache.ts';
  if (isVisualBootCache) {
    const violations: string[] = [];
    if (/\blocalStorage\s*\.\s*clear\s*\(/.test(cleaned)) {
      violations.push(`localStorage.clear() interdit même dans ${relPosix}`);
    }
    const keys = new Set<string>();
    const keyRe = /\blocalStorage\s*\.\s*(?:getItem|setItem|removeItem)\s*\(\s*['"]([^'"]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = keyRe.exec(cleaned)) !== null) {
      keys.add(m[1]);
    }
    if (keys.size > 3) {
      violations.push(`Micro-cache visuel ${relPosix} limité à <= 3 clés (trouvé : ${keys.size})`);
    }
    return violations;
  }

  if (relPosix.endsWith('/carnet1LegacyMigrator.ts')) {
    if (/\blocalStorage\s*\.\s*(?:setItem|removeItem|clear)\s*\(/.test(cleaned)) {
      return [`${relPosix} ne peut utiliser localStorage qu'en lecture seule (migration v1)`];
    }
    return [];
  }

  return [`Usage de localStorage interdit hors micro-cache visuel (<= 3 clés) dans ${relPosix}`];
}

export function detectForbiddenDynamicEval(relPosix: string, content: string): string[] {
  const cleaned = stripComments(content, false);
  const violations: string[] = [];
  const rules: Array<{ re: RegExp; label: string }> = [
    { re: /\beval\s*\(/g, label: 'eval()' },
    { re: /\bnew\s+Function\s*\(/g, label: 'new Function()' },
    { re: /\b(?:setTimeout|setInterval)\s*\(\s*['"`]/g, label: 'setTimeout/setInterval avec chaîne exécutable' },
  ];
  for (const { re, label } of rules) {
    if (re.test(cleaned)) {
      violations.push(`Exécution dynamique interdite (${label}) dans ${relPosix}`);
    }
  }
  return violations;
}

export function detectForbiddenPackages(pkgJson: {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}): string[] {
  const banned = ['react', 'react-dom', 'preact', 'vue', 'svelte', 'tailwindcss', 'jspdf', 'firebase'];
  const allDeps = { ...(pkgJson.dependencies || {}), ...(pkgJson.devDependencies || {}) };
  return banned
    .filter((dep) => Object.prototype.hasOwnProperty.call(allDeps, dep))
    .map((dep) => `Dépendance bannie détectée dans package.json : "${dep}"`);
}

// ---------------------------------------------------------------------------
// 1. CONTRÔLES RÉELS SUR LE DÉPÔT COURANT
// ---------------------------------------------------------------------------

test('Garde-fou v2 — DAG dynamique 6 compartiments, zéro cycle, zéro import horizontal et zéro fuite v1', () => {
  const rootDir = process.cwd();
  const srcDir = path.join(rootDir, 'src');
  const tsFiles = collectFilesRecursive(srcDir, ['.ts']);
  assert.ok(tsFiles.length >= 1, 'src/ doit contenir au moins src/appEntry.ts');

  const modules = new Map<string, string>();
  for (const absPath of tsFiles) {
    const rel = toPosix(path.relative(rootDir, absPath));
    modules.set(rel, fs.readFileSync(absPath, 'utf8'));
  }

  const violations = analyzeImportGraph(modules);
  assert.deepEqual(violations, [], `Violations DAG détectées :\n${violations.join('\n')}`);

  const templatesDir = path.join(srcDir, 'templates');
  if (fs.existsSync(templatesDir)) {
    const codeInTemplates = collectFilesRecursive(templatesDir, ['.ts', '.js']);
    assert.deepEqual(
      codeInTemplates,
      [],
      `src/templates/ doit contenir exclusivement des manifestes JSON purs (trouvé : ${codeInTemplates.join(', ')})`
    );
  }
});

test('Garde-fou v2 — Plafonds de volumétrie (index.html < 150, modules <= 600, tests < 1 500, règles & carte)', () => {
  const rootDir = process.cwd();

  const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const indexLines = indexHtml.split('\n').length;
  assert.equal(indexLines < 150, true, `index.html doit rester < 150 lignes (actuel : ${indexLines})`);
  assert.equal(indexHtml.includes('id="cami-root"'), true, 'index.html doit exposer <div id="cami-root">');
  assert.equal(indexHtml.includes('./src/appEntry.ts'), true, 'index.html doit charger ./src/appEntry.ts');
  assert.equal(/<script\b(?![^>]*\bsrc=)/i.test(indexHtml), false, 'Aucun bloc <script> inline dans index.html');

  for (const absFile of collectFilesRecursive(path.join(rootDir, 'src'), ['.ts'])) {
    const rel = toPosix(path.relative(rootDir, absFile));
    const lines = fs.readFileSync(absFile, 'utf8').split('\n').length;
    assert.equal(lines <= 600, true, `Module ${rel} dépasse le plafond dur de 600 lignes (${lines} l.)`);
  }

  const testsDir = path.join(rootDir, 'src', '__tests__');
  if (fs.existsSync(testsDir)) {
    for (const entry of fs.readdirSync(testsDir)) {
      if (!entry.endsWith('.test.ts')) continue;
      const lines = fs.readFileSync(path.join(testsDir, entry), 'utf8').split('\n').length;
      assert.equal(lines < 1500, true, `src/__tests__/${entry} dépasse 1 500 lignes (${lines} l.)`);
    }
  }

  const docCeilings: Array<{ rel: string; min?: number; max: number }> = [
    { rel: 'REGLES_PROJET.md', max: 260 },
    { rel: 'regles-evolutions/REGLES_EVOLUTIONS.md', max: 300 },
    { rel: 'ARCHITECTURE_MAP.md', min: 35, max: 181 },
    { rel: 'REPRISE_TRAVAIL.md', max: 35 },
  ];
  for (const { rel, min, max } of docCeilings) {
    const abs = path.join(rootDir, rel);
    assert.equal(fs.existsSync(abs), true, `Fichier requis manquant : ${rel}`);
    const lines = fs.readFileSync(abs, 'utf8').split('\n').length;
    if (min !== undefined) {
      assert.equal(lines >= min, true, `${rel} doit compter au moins ${min} lignes (actuel : ${lines})`);
    }
    assert.equal(lines < max, true, `${rel} doit rester < ${max} lignes (actuel : ${lines})`);
  }

  const masterPath = path.join(rootDir, 'regles-evolutions/Reflexion_Generalisation_Agendas_Universels.md');
  const masterLines = fs.readFileSync(masterPath, 'utf8').split('\n');
  const idxSec1 = masterLines.findIndex((l) => l.startsWith('## 1. '));
  const idxSec2 = masterLines.findIndex((l) => l.startsWith('## 2. '));
  assert.equal(idxSec1 > 0 && idxSec2 > idxSec1, true, 'Reflexion_Generalisation_Agendas_Universels.md doit contenir ## 1. et ## 2.');
  assert.equal(idxSec2 < 120, true, `Tête avant ## 2. doit rester < 120 lignes (actuel : ${idxSec2})`);
  assert.equal(idxSec2 - idxSec1 < 90, true, `Bloc Exécutif §1 doit rester < 90 lignes (actuel : ${idxSec2 - idxSec1})`);
});

test('Garde-fou v2 — Zéro couleur codée en dur hors src/theme/, zéro localStorage métier, zéro eval() et zéro dépendance bannie', () => {
  const rootDir = process.cwd();
  const colorViolations: string[] = [];
  const lsViolations: string[] = [];
  const evalViolations: string[] = [];

  colorViolations.push(...detectHardcodedColors('index.html', fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8')));

  for (const absFile of collectFilesRecursive(path.join(rootDir, 'src'), ['.ts', '.css'])) {
    const rel = toPosix(path.relative(rootDir, absFile));
    const content = fs.readFileSync(absFile, 'utf8');
    colorViolations.push(...detectHardcodedColors(rel, content));
    if (rel.endsWith('.ts')) {
      lsViolations.push(...detectForbiddenLocalStorage(rel, content));
      evalViolations.push(...detectForbiddenDynamicEval(rel, content));
    }
  }

  assert.deepEqual(colorViolations, [], colorViolations.join('\n'));
  assert.deepEqual(lsViolations, [], lsViolations.join('\n'));
  assert.deepEqual(evalViolations, [], evalViolations.join('\n'));

  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const pkgViolations = detectForbiddenPackages(pkg);
  assert.deepEqual(pkgViolations, [], pkgViolations.join('\n'));
});

test('Garde-fou v2 — Tables des matières enrichies, source unique SAF (§5.1) et cohérence APP_VERSION', () => {
  const rootDir = process.cwd();
  const reglesDir = path.join(rootDir, 'regles-evolutions');
  const tocExempt = new Set([
    'REGLES_EVOLUTIONS.md',
    'Resume_Suivi_Global_Projet.md',
    'Nouveaux_Prompts.md',
    'Planning_Execution_Prompts_FreeTier.md',
  ]);

  const mdFiles = fs
    .readdirSync(reglesDir)
    .filter(
      (f) =>
        f.endsWith('.md') &&
        !tocExempt.has(f) &&
        !f.endsWith('-Nouveaux_Prompts.md') &&
        !f.endsWith('-Planning_Execution_Prompts_FreeTier.md')
    );
  assert.ok(mdFiles.includes('REGLES_CONCEPTION_DEV.md'), 'REGLES_CONCEPTION_DEV.md doit être contrôlé');
  assert.ok(mdFiles.includes('REGLES_UI.md'), 'REGLES_UI.md doit être contrôlé');

  for (const fileName of mdFiles) {
    const content = fs.readFileSync(path.join(reglesDir, fileName), 'utf8');
    assert.equal(
      content.includes('## Table des matières'),
      true,
      `regles-evolutions/${fileName} doit comporter une ## Table des matières enrichie`
    );
  }

  const conceptionDoc = fs.readFileSync(path.join(reglesDir, 'REGLES_CONCEPTION_DEV.md'), 'utf8');
  for (const symbol of [
    'readSafCompatibleBytes',
    'openSafCompatibleWritable',
    'isAndroidSafWriteBlockedError',
    'writable_file_v1',
  ]) {
    assert.equal(
      conceptionDoc.includes(symbol),
      true,
      `REGLES_CONCEPTION_DEV.md §5.1 doit contenir l'invariant SAF ${symbol}`
    );
  }

  const archMap = fs.readFileSync(path.join(rootDir, 'ARCHITECTURE_MAP.md'), 'utf8');
  assert.equal(archMap.includes('/REGLES_PROJET.md'), true, 'ARCHITECTURE_MAP.md doit renvoyer vers /REGLES_PROJET.md');
  assert.equal(archMap.includes('REGLES_CONCEPTION_DEV.md §5.1'), true, 'ARCHITECTURE_MAP.md doit renvoyer vers REGLES_CONCEPTION_DEV.md §5.1 pour SAF');
  assert.equal(archMap.includes('readSafCompatibleBytes'), false, 'ARCHITECTURE_MAP.md ne doit plus dupliquer les règles SAF');

  const versionCheck = checkWorkspaceVersionConsistency(rootDir);
  assert.deepEqual(versionCheck.errors, [], `Incohérence de version : ${versionCheck.errors.join(' | ')}`);
});

// ---------------------------------------------------------------------------
// 2. AUTO-TESTS UNITAIRES SYNTHÉTIQUES DES DÉTECTEURS
// ---------------------------------------------------------------------------

test('Auto-test détecteur DAG — détecte cycles (statique/dynamique), imports horizontaux, noyau non aveugle et fuite v1', () => {
  const cycleStatic = analyzeImportGraph(
    new Map([
      ['src/compute/a.ts', "import { b } from './b.ts';"],
      ['src/compute/b.ts', "import { a } from './a.ts';"],
    ])
  );
  assert.ok(cycleStatic.some((v) => v.includes("Cycle d'imports")), 'Doit détecter un cycle statique');

  const cycleDynamic = analyzeImportGraph(
    new Map([
      ['src/kernel/a.ts', "export const loadB = () => import('./b.ts');"],
      ['src/kernel/b.ts', "import { loadB } from './a.ts';"],
    ])
  );
  assert.ok(cycleDynamic.some((v) => v.includes("Cycle d'imports")), 'Doit détecter un cycle dynamique');

  const briqueCross = analyzeImportGraph(
    new Map([
      ['src/briques/etats/index.ts', "import { calc } from '../finances/calc.ts';"],
      ['src/briques/finances/calc.ts', 'export const calc = () => 0;'],
    ])
  );
  assert.ok(briqueCross.some((v) => v.includes('Import horizontal interdit entre Briques')), 'Doit bloquer un import entre 2 Briques');

  const viewCross = analyzeImportGraph(
    new Map([
      ['src/views/liste/listView.ts', "import { cal } from '../calendrier/calView.ts';"],
      ['src/views/calendrier/calView.ts', 'export const cal = () => {};'],
    ])
  );
  assert.ok(viewCross.some((v) => v.includes('Import horizontal interdit entre Vues')), 'Doit bloquer un import entre 2 Vues');

  const kernelLeak = analyzeImportGraph(
    new Map([
      ['src/kernel/bus.ts', "import { x } from '../briques/etats/index.ts';"],
      ['src/briques/etats/index.ts', 'export const x = 1;'],
    ])
  );
  assert.ok(kernelLeak.some((v) => v.includes('Micro-Noyau')), 'Doit bloquer kernel -> briques');

  const v1Leak = analyzeImportGraph(
    new Map([['src/compute/date.ts', "import { x } from '../../reference_historique_v1/src/logic.ts';"]])
  );
  assert.ok(v1Leak.some((v) => v.includes('archive v1')), 'Doit bloquer tout import de reference_historique_v1');

  // Assertions DAG data-engine <-> compute (sens strictement unidirectionnel, 3 utilitaires purs autorisés)
  const dataEngineAllowedCompute = analyzeImportGraph(
    new Map([
      [
        'src/data-engine/store.ts',
        "import { uuidv7 } from '../compute/uuidv7.ts';\nimport { hlc } from '../compute/hlc.ts';\nimport { rankKey } from '../compute/rankKey.ts';",
      ],
      ['src/compute/uuidv7.ts', 'export const uuidv7 = () => "";'],
      ['src/compute/hlc.ts', 'export const hlc = () => "";'],
      ['src/compute/rankKey.ts', 'export const rankKey = () => "";'],
    ])
  );
  assert.deepEqual(
    dataEngineAllowedCompute,
    [],
    'data-engine doit pouvoir importer uuidv7.ts, hlc.ts et rankKey.ts sans violation'
  );

  const dataEngineForbiddenCompute = analyzeImportGraph(
    new Map([
      ['src/data-engine/store.ts', "import { zip } from '../compute/zipEngine.ts';"],
      ['src/compute/zipEngine.ts', 'export const zip = () => {};'],
    ])
  );
  assert.ok(
    dataEngineForbiddenCompute.some((v) =>
      v.includes('src/data-engine/ (src/data-engine/store.ts) ne doit pas importer src/compute/zipEngine.ts')
    ),
    'data-engine ne doit pas pouvoir importer d’autres modules compute (ex. zipEngine.ts)'
  );

  const computeToDataEngineBlocked = analyzeImportGraph(
    new Map([
      ['src/compute/hlc.ts', "import { store } from '../data-engine/store.ts';"],
      ['src/data-engine/store.ts', 'export const store = {};'],
    ])
  );
  assert.ok(
    computeToDataEngineBlocked.some((v) =>
      v.includes('src/compute/ (src/compute/hlc.ts) ne doit pas importer src/data-engine/store.ts')
    ),
    'compute doit demeurer 100 % aveugle à data-engine (sens strictement unidirectionnel)'
  );
});

test('Auto-test détecteurs couleurs, localStorage, eval() et dépendances bannies', () => {
  assert.ok(
    detectHardcodedColors('src/views/liste/row.ts', "el.style.color = '#38bdf8';").length > 0,
    'Doit bloquer une couleur hex hors src/theme/'
  );
  assert.ok(
    detectHardcodedColors('src/briques/etats/badge.ts', "const c = 'rgba(10, 20, 30, 0.5)';").length > 0,
    'Doit bloquer rgba() hors src/theme/'
  );
  assert.deepEqual(
    detectHardcodedColors('src/theme/tokens.css', ':root { --bg: #0b1120; }'),
    [],
    'Doit autoriser les couleurs dans src/theme/'
  );
  assert.deepEqual(
    detectHardcodedColors('index.html', '<meta name="theme-color" content="#0b1120" /><!-- #fff --><div id="cami-root"></div>'),
    [],
    'Doit tolérer <meta name="theme-color"> et les commentaires HTML'
  );
  assert.ok(
    detectHardcodedColors('index.html', '<style>body { color: #f8fafc; }</style>').length > 0,
    'Doit bloquer une couleur dans un <style> de index.html'
  );

  assert.ok(
    detectForbiddenLocalStorage('src/data-engine/store.ts', "localStorage.setItem('items', '[]');").length > 0,
    'Doit bloquer localStorage dans un module métier'
  );
  assert.deepEqual(
    detectForbiddenLocalStorage(
      'src/theme/visualBootCache.ts',
      "localStorage.setItem('t', '1'); localStorage.setItem('a', '2'); localStorage.setItem('d', '3');"
    ),
    [],
    'Doit tolérer <= 3 clés dans visualBootCache.ts'
  );
  assert.ok(
    detectForbiddenLocalStorage(
      'src/theme/visualBootCache.ts',
      "localStorage.setItem('k1','1'); localStorage.setItem('k2','2'); localStorage.setItem('k3','3'); localStorage.setItem('k4','4');"
    ).length > 0,
    'Doit bloquer > 3 clés dans visualBootCache.ts'
  );
  assert.deepEqual(
    detectForbiddenLocalStorage('src/data-engine/carnet1LegacyMigrator.ts', "const raw = localStorage.getItem('old');"),
    [],
    'Doit tolérer la lecture seule dans carnet1LegacyMigrator.ts'
  );
  assert.ok(
    detectForbiddenLocalStorage('src/data-engine/carnet1LegacyMigrator.ts', "localStorage.setItem('old', 'x');").length > 0,
    'Doit bloquer toute écriture localStorage dans carnet1LegacyMigrator.ts'
  );

  assert.ok(detectForbiddenDynamicEval('src/compute/ast.ts', 'eval("1+1")').length > 0, 'Doit bloquer eval()');
  assert.ok(detectForbiddenDynamicEval('src/compute/ast.ts', 'new Function("return 1")').length > 0, 'Doit bloquer new Function()');
  assert.ok(
    detectForbiddenPackages({ dependencies: { react: '^19.0.0', tailwindcss: '^4.0.0' } }).length === 2,
    'Doit bloquer les dépendances bannies'
  );
});
