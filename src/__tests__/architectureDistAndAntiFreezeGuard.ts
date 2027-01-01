/**
 * @file src/__tests__/architectureDistAndAntiFreezeGuard.ts
 * @description Détecteurs purs de conformité bundle hors-ligne `dist/` + `sw.js` (`P0.4` récursif
 *   `docs/` `.html`) et anti-gel des tests (`inspect.custom`, `Proxy`, `runTestsSafe.mjs`,
 *   assertions DOM sûres, boucles bornées). Scission préventive `2A` d'`architectureGuard.test.ts`.
 */

import fs from 'node:fs';
import path from 'node:path';

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

function collectFilesByExt(dirAbs: string, ext: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dirAbs)) return out;
  for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const full = path.join(dirAbs, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFilesByExt(full, ext));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(ext)) {
      out.push(full);
    }
  }
  return out.sort();
}

function stripJsComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');
}

export function detectSwInstallSkipWaiting(swContent: string): string[] {
  const cleaned = stripJsComments(swContent);
  const installIdx = cleaned.search(/addEventListener\s*\(\s*['"]install['"]/);
  if (installIdx === -1) return [];
  const nextListenerIdx = cleaned.slice(installIdx + 1).search(/self\s*\.\s*addEventListener\s*\(/);
  const installSection =
    nextListenerIdx === -1 ? cleaned.slice(installIdx) : cleaned.slice(installIdx, installIdx + 1 + nextListenerIdx);
  if (/\bskipWaiting\s*\(/.test(installSection)) {
    return ['public/sw.js ne doit jamais appeler skipWaiting() automatiquement dans install (uniquement sur message SKIP_WAITING)'];
  }
  return [];
}

export function validateDistOfflineBundle(distDirAbs: string): string[] {
  if (!fs.existsSync(distDirAbs)) return [];
  const violations: string[] = [];

  const indexPath = path.join(distDirAbs, 'index.html');
  if (!fs.existsSync(indexPath)) {
    violations.push('dist/index.html manquant dans le build de production');
  } else {
    const html = fs.readFileSync(indexPath, 'utf8');
    if (/\b(?:src|href)\s*=\s*["']\/(?!\/)/i.test(html)) {
      violations.push('dist/index.html contient un chemin absolu commençant par "/" (base "./" obligatoire pour GitHub Pages / hors-ligne)');
    }
  }

  const swPath = path.join(distDirAbs, 'sw.js');
  if (!fs.existsSync(swPath)) {
    violations.push('dist/sw.js manquant dans le build de production');
    return violations;
  }
  const swContent = fs.readFileSync(swPath, 'utf8');
  if (/const\s+SW_PRECACHE_MANIFEST\s*=\s*\[\s*\]/.test(swContent)) {
    violations.push('dist/sw.js conserve un SW_PRECACHE_MANIFEST vide après build');
  }
  violations.push(...detectSwInstallSkipWaiting(swContent));

  const assetsDir = path.join(distDirAbs, 'assets');
  if (fs.existsSync(assetsDir)) {
    for (const entry of fs.readdirSync(assetsDir)) {
      if (!/\.(?:js|css|wasm)$/i.test(entry)) continue;
      if (!swContent.includes(`./assets/${entry}`)) {
        violations.push(`Asset buildé non précaché dans dist/sw.js : ./assets/${entry}`);
      }
    }
  }

  const docsDir = path.join(distDirAbs, 'docs');
  for (const absDocHtml of collectFilesByExt(docsDir, '.html')) {
    const relUrl = `./${toPosix(path.relative(distDirAbs, absDocHtml))}`;
    if (!swContent.includes(relUrl)) {
      violations.push(`Document/notice autonome non précaché dans dist/sw.js : ${relUrl}`);
    }
  }

  return violations;
}

const LAZY_COMPUTE_ENGINES: ReadonlyArray<{
  readonly name: string;
  readonly chunkRe: RegExp;
  readonly staticImportRe: RegExp;
  readonly inlinedMarkers: readonly string[];
}> = [
  {
    name: 'deduplicationEngine',
    chunkRe: /^deduplicationEngine-[A-Za-z0-9_-]+\.js$/,
    staticImportRe: /\b(?:from|import)\s*["']\.\/deduplicationEngine-[^"']+\.js["']/,
    inlinedMarkers: ['identical_title_and_dates'],
  },
  {
    name: 'recurrenceEngine',
    chunkRe: /^recurrenceEngine-[A-Za-z0-9_-]+\.js$/,
    staticImportRe: /\b(?:from|import)\s*["']\.\/recurrenceEngine-[^"']+\.js["']/,
    inlinedMarkers: ['max_occurrences', 'after_duration'],
  },
];

export function validateDistLazyComputeEngines(distDirAbs: string): string[] {
  if (!fs.existsSync(distDirAbs)) return [];
  const assetsDir = path.join(distDirAbs, 'assets');
  if (!fs.existsSync(assetsDir)) return [];

  const entries = fs.readdirSync(assetsDir);
  const bootEntry = entries.find((entry) => /^index-[A-Za-z0-9_-]+\.js$/.test(entry));
  if (!bootEntry) return [];

  const bootContent = fs.readFileSync(path.join(assetsDir, bootEntry), 'utf8');
  const violations: string[] = [];

  for (const engine of LAZY_COMPUTE_ENGINES) {
    if (!entries.some((entry) => engine.chunkRe.test(entry))) {
      violations.push(
        `Moteur paresseux ${engine.name} absent des chunks dédiés dist/assets/ (risque de fusion statique dans le bundle boot)`
      );
    }
    if (engine.staticImportRe.test(bootContent)) {
      violations.push(
        `Le chunk boot dist/assets/${bootEntry} importe statiquement le moteur paresseux ${engine.name} (import() dynamique obligatoire)`
      );
    }
    if (engine.inlinedMarkers.every((marker) => bootContent.includes(marker))) {
      violations.push(
        `Le chunk boot dist/assets/${bootEntry} embarque (inlined) le moteur paresseux ${engine.name} (import() dynamique obligatoire)`
      );
    }
  }

  return violations;
}

/** Plafond mécanique du chunk principal boot (`< 500 kB`, zéro warning Vite). */
export const DIST_BOOT_CHUNK_MAX_BYTES = 500_000;

/** Seuil d'alerte préventive non bloquante (`440 kB`, `88 %` de `500 kB` — `G-2`). */
export const DIST_BOOT_CHUNK_WARNING_BYTES = 440_000;

/** Résultat enrichi du contrôle bundle boot (`G-2`). */
export interface DistBootBudgetReport {
  readonly violations: string[];
  readonly warnings: string[];
  readonly bootFile: string | null;
  readonly byteSize: number | null;
}

/**
 * Détecte un bundle `dist/assets/index-*.js` non minifié (build dev accidentel / diagnostic `compile_applet`).
 */
export function detectUnminifiedBootBundle(bootContent: string): boolean {
  const nonEmptyLines = bootContent.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (nonEmptyLines.length === 0) return false;
  const avgLineLen = bootContent.length / nonEmptyLines.length;
  return nonEmptyLines.length >= 20 && avgLineLen < 120;
}

/**
 * Contrôle `G-2` complet : vérifie la minification prod de `dist/assets/index-*.js`,
 * bloque si `>= 500 kB` et émet une alerte préventive non bloquante si `>= 440 kB`.
 */
export function validateDistBootBundleBudgetWithWarning(
  distDirAbs: string,
  maxBytes: number = DIST_BOOT_CHUNK_MAX_BYTES,
  warningBytes: number = DIST_BOOT_CHUNK_WARNING_BYTES
): DistBootBudgetReport {
  if (!fs.existsSync(distDirAbs)) {
    return { violations: [], warnings: [], bootFile: null, byteSize: null };
  }
  const assetsDir = path.join(distDirAbs, 'assets');
  if (!fs.existsSync(assetsDir)) {
    return { violations: [], warnings: [], bootFile: null, byteSize: null };
  }

  const entries = fs.readdirSync(assetsDir);
  const bootEntry = entries.find((entry) => /^index-[A-Za-z0-9_-]+\.js$/.test(entry));
  if (!bootEntry) {
    return { violations: [], warnings: [], bootFile: null, byteSize: null };
  }

  const bootPath = path.join(assetsDir, bootEntry);
  const byteSize = fs.statSync(bootPath).size;
  const bootContent = fs.readFileSync(bootPath, 'utf8');
  const violations: string[] = [];
  const warnings: string[] = [];

  if (detectUnminifiedBootBundle(bootContent)) {
    violations.push(
      `Bundle prod non minifié détecté : dist/assets/${bootEntry} (exécuter compile_applet / npm run build pour générer un build Vite minifié, G-2)`
    );
  }

  if (byteSize >= maxBytes) {
    violations.push(
      `Budget bundle boot dépassé : dist/assets/${bootEntry} pèse ${(byteSize / 1000).toFixed(2)} kB (plafond strict < ${(maxBytes / 1000).toFixed(0)} kB — charger les modules lourds via import() dynamique)`
    );
  } else if (byteSize >= warningBytes) {
    const pct = ((byteSize / maxBytes) * 100).toFixed(1);
    warnings.push(
      `Alerte préventive bundle boot (G-2) : dist/assets/${bootEntry} pèse ${(byteSize / 1000).toFixed(2)} kB (${pct} % du plafond ${(maxBytes / 1000).toFixed(0)} kB, seuil d'alerte ${(warningBytes / 1000).toFixed(0)} kB)`
    );
  }

  return { violations, warnings, bootFile: bootEntry, byteSize };
}

export function validateDistBootBundleBudget(
  distDirAbs: string,
  maxBytes: number = DIST_BOOT_CHUNK_MAX_BYTES
): string[] {
  return validateDistBootBundleBudgetWithWarning(distDirAbs, maxBytes).violations;
}

export function validateTestHarnessesAntiFreeze(helpers: Map<string, string>): string[] {
  const violations: string[] = [];
  for (const [rel, content] of helpers.entries()) {
    if (!content.includes("Symbol.for('nodejs.util.inspect.custom')") && !content.includes('Symbol.for("nodejs.util.inspect.custom")')) {
      violations.push(
        `Helper de test ${rel} doit implémenter [Symbol.for('nodejs.util.inspect.custom')]() pour prévenir tout gel util.inspect()`
      );
    }
    if (rel.endsWith('/domTestHarness.ts')) {
      if (/\bnew\s+Proxy\s*\(/.test(content)) {
        if (!/typeof\s+prop\s*!==\s*['"]string['"]|typeof\s+prop\s*===\s*['"]string['"]/.test(content)) {
          violations.push(`${rel} doit garder chaque piège Proxy contre les clés symbol`);
        }
        if (!/prop\s*===\s*['"]then['"]/.test(content)) {
          violations.push(`${rel} doit garder chaque Proxy contre la résolution Promise ("then")`);
        }
      }
      if (!/_rafQueue\.clear\s*\(\)/.test(content)) {
        violations.push(`${rel} doit purger _rafQueue.clear() lors du cleanup()/dispose()`);
      }
    }
  }
  return violations;
}

export function validatePackageTestTimeouts(pkgJson: { scripts?: Record<string, string> }): string[] {
  const violations: string[] = [];
  const scripts = pkgJson.scripts || {};
  for (const [name, cmd] of Object.entries(scripts)) {
    if (name === 'test' || name.startsWith('test:')) {
      if (!cmd.includes('scripts/runTestsSafe.mjs')) {
        violations.push(`Script "${name}" dans package.json doit passer par node scripts/runTestsSafe.mjs (coupe-circuit OS)`);
      }
      if (!/--test-timeout=\d+/.test(cmd)) {
        violations.push(`Script "${name}" dans package.json doit définir --test-timeout=<ms> (anti-gel)`);
      }
      if (!/--file-timeout=\d+/.test(cmd) || !/--total-timeout=\d+/.test(cmd)) {
        violations.push(`Script "${name}" dans package.json doit définir --file-timeout=<ms> et --total-timeout=<ms>`);
      }
    }
  }
  return violations;
}

/**
 * Vérifie que chaque fichier `src/__tests__/*.test.ts` présent sur disque est bien référencé
 * (jeton exact séparé par espaces) dans le script `"test"` de `package.json`, afin d'éviter
 * toute suite orpheline silencieusement ignorée par `npm test` et les audits.
 */
export function validateAllTestFilesRegisteredInPackageTest(
  testRelPaths: readonly string[],
  pkgJson: { scripts?: Record<string, string> }
): string[] {
  const testScript = pkgJson.scripts?.test ?? '';
  if (!testScript.trim()) {
    return ['Script "test" absent ou vide dans package.json'];
  }
  const registeredTokens = new Set(testScript.trim().split(/\s+/));
  const violations: string[] = [];
  for (const relPath of testRelPaths) {
    const normalized = relPath.split(path.sep).join('/');
    if (!registeredTokens.has(normalized)) {
      violations.push(
        `Suite de tests orpheline non raccordée au script "test" de package.json : ${normalized}`
      );
    }
  }
  return violations;
}

export function validateSafeTestRunnerScript(content: string | null): string[] {
  if (!content) return ['scripts/runTestsSafe.mjs est manquant (coupe-circuit OS anti-gel obligatoire)'];
  const violations: string[] = [];
  const requiredTokens: Array<{ token: string; reason: string }> = [
    { token: 'detached:', reason: 'isolation groupe de processus (detached: true)' },
    { token: 'SIGKILL', reason: 'escalade noyau SIGKILL sur groupe de processus' },
    { token: '--test-force-exit', reason: 'sortie forcée Node contre handles ouverts' },
    { token: '--test-timeout=', reason: 'timeout interne Node par test' },
    { token: 'fileTimeoutMs', reason: 'plafond dur par fichier' },
    { token: 'totalTimeoutMs', reason: 'plafond dur global' },
    { token: 'maxOutputBytes', reason: 'plafond anti-flood sortie mémoire' },
    { token: 'idleTimeoutMs', reason: 'watchdog d’inactivité' },
  ];
  for (const { token, reason } of requiredTokens) {
    if (!content.includes(token)) {
      violations.push(`scripts/runTestsSafe.mjs doit implémenter ${reason} (jeton attendu : ${token})`);
    }
  }
  return violations;
}

export function detectUnboundedTestLoops(relPosix: string, content: string): string[] {
  const cleaned = stripJsComments(content);
  const violations: string[] = [];
  if (/\bwhile\s*\(\s*[^)]*\.getTop\s*\(\s*\)\s*\)/.test(cleaned)) {
    violations.push(`Boucle while(...getTop()) non bornée interdite dans ${relPosix} (utiliser une boucle for bornée)`);
  }
  if (/\bwhile\s*\(\s*true\s*\)/.test(cleaned)) {
    violations.push(`Boucle while(true) non bornée interdite dans ${relPosix}`);
  }
  return violations;
}

export function detectUnboundedRuntimeWhileTrue(relPosix: string, content: string): string[] {
  if (!relPosix.startsWith('src/') || relPosix.startsWith('src/__tests__/')) return [];
  const cleaned = stripJsComments(content);
  if (/\bwhile\s*\(\s*true\s*\)/.test(cleaned)) {
    return [`Boucle while (true) interdite dans ${relPosix} (utiliser une boucle bornée)`];
  }
  return [];
}

function splitTopLevelArgs(argList: string): string[] {
  const args: string[] = [];
  let cur = '';
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < argList.length; i += 1) {
    const ch = argList[i];
    if (quote) {
      cur += ch;
      if (ch === '\\') {
        if (i + 1 < argList.length) {
          cur += argList[i + 1];
          i += 1;
        }
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') {
      depth += 1;
      cur += ch;
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      depth = Math.max(0, depth - 1);
      cur += ch;
      continue;
    }
    if (ch === ',' && depth === 0) {
      args.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim().length > 0) args.push(cur.trim());
  return args;
}

function normalizeAssertArgExpr(rawArg: string): string {
  let expr = rawArg.trim();
  while (/\s+as\s+[A-Za-z0-9_<>\[\]|&\s.]+$/.test(expr)) {
    expr = expr.replace(/\s+as\s+[A-Za-z0-9_<>\[\]|&\s.]+$/, '').trim();
  }
  return expr.replace(/!+$/, '').trim();
}

export function detectUnsafeDomAssertions(relPosix: string, content: string): string[] {
  const cleaned = stripJsComments(content);
  const violations: string[] = [];
  const callStartRe = /\bassert\s*\.\s*(equal|notEqual|strictEqual|deepEqual|notDeepEqual)\s*\(/g;
  const domRefExprRe =
    /(?:^|\.)(?:parentNode|parentElement|nextElementSibling|previousElementSibling|firstElementChild|lastElementChild|activeElement|documentElement|body|document|element)$|^(?:harness|driver|doc|container)$/;

  let m: RegExpExecArray | null;
  while ((m = callStartRe.exec(cleaned)) !== null) {
    const openIdx = cleaned.indexOf('(', m.index);
    let depth = 0;
    let quote: string | null = null;
    let endIdx = -1;
    for (let i = openIdx; i < cleaned.length; i += 1) {
      const ch = cleaned[i];
      if (quote) {
        if (ch === '\\') {
          i += 1;
        } else if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') {
        quote = ch;
        continue;
      }
      if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }
    if (endIdx <= openIdx) continue;
    const args = splitTopLevelArgs(cleaned.slice(openIdx + 1, endIdx));
    const compared = args.slice(0, 2).map(normalizeAssertArgExpr);
    if (compared.some((expr) => domRefExprRe.test(expr))) {
      violations.push(
        `Assertion assert.${m[1]}() sur référence DOM/harnais interdite dans ${relPosix} (utiliser assert.ok(a === b, '...'))`
      );
    }
  }
  return violations;
}
