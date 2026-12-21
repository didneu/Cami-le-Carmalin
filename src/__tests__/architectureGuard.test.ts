/**
 * @file src/__tests__/architectureGuard.test.ts
 * @description Garde-fou mécanique v2 de « Cami le Carmalin » (Phase 1C) :
 *   1. DAG étanche à 6 compartiments (contrôle dynamique sur les dossiers présents), zéro cycle,
 *      zéro import horizontal entre Briques ou Vues, zéro fuite vers /reference_historique_v1/.
 *   2. Plafonds de volumétrie v2 (code, tests et documentation cadre) et Tables des matières enrichies.
 *   3. Zéro couleur codée en dur hors src/theme/ (tolérance explicite <meta name="theme-color">).
 *   4. Zéro donnée métier dans localStorage (exceptions bornées : visualBootCache <= 3 clés, migration v1 lecture seule).
 *   5. Zéro eval()/new Function(), zéro injection XSS (innerHTML/outerHTML/insertAdjacentHTML/document.write/javascript:),
 *      zéro window.alert/confirm/open, zéro emoji 🗑️, zéro scale() hors #brand-logo & .cami-progress-*-fill, zéro dépendance bannie.
 *   6. Zéro classe CSS .cami-* orpheline (modules TS vs src/theme/*.css), clés littérales t('...') + placeholders {{var}} + parité
 *      multi-langues src/i18n, vocabulaire générique (hors clés template. et archetype.), { passive: false } sur touchmove+preventDefault.
 *   7. Service Worker public/sw.js (zéro skipWaiting() dans install), validation JSON automatique de src/templates,
 *      contrôle prod hors-ligne dist/ & dist/sw.js (chemins ./ et précache complet dès présence de dist/), SAF §5.1 et APP_VERSION.
 *   8. Anti-gel des tests : inspect.custom & gardes Proxy/cleanup sur helpers, --test-timeout dans package.json, et assertions DOM sûres.
 *   9. Auto-tests unitaires synthétiques prouvant le déclenchement effectif de chaque détecteur.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkWorkspaceVersionConsistency } from '../../scripts/syncVersion.ts';
import {
  DEFAULT_MODULE_MAX_BYTES,
  detectCodeCompaction,
  LEGACY_STAGE3_COMPACTION_CAPS,
} from './architectureCompactionGuard.ts';
import { validateTemplateManifestJson } from './architectureTemplateGuard.ts';
import {
  collectPreventiveSizeWarnings,
  runCanonicalGuardSelfTests,
  validateCanonicalBriqueIds,
  validateWorkerRpcContracts,
} from './architectureCanonicalGuard.ts';

export { validateTemplateManifestJson };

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
          [
            'src/compute/uuidv7.ts',
            'src/compute/hlc.ts',
            'src/compute/rankKey.ts',
            'src/compute/zipEngine.ts',
            'src/compute/moduleKeyUtils.ts',
            'src/compute/searchQueryMatcher.ts',
          ].includes(toRel);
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

export function detectOrphanCamiClasses(tsModules: Map<string, string>, cssContent: string): string[] {
  const cleanedCss = stripComments(cssContent, false);
  const definedClasses = new Set<string>();
  const cssRe = /\.(cami-[a-z0-9_-]+)/g;
  let cm: RegExpExecArray | null;
  while ((cm = cssRe.exec(cleanedCss)) !== null) {
    definedClasses.add(cm[1]);
  }

  const violations: string[] = [];
  const uiLayers = new Set<V2Layer>(['theme', 'ui-kit', 'renderer', 'views', 'briques', 'entry']);
  const assignPatterns = [
    /\.className\s*=\s*['"`]([^'"`${}]+)['"`]/g,
    /\.classList\.(?:add|remove|toggle)\s*\(([^)]+)\)/g,
    /\b(?:el|createEl)\s*\(\s*[^,]+,\s*['"`]([^'"`${}]+)['"`]/g,
    /\.setAttribute\s*\(\s*['"]class['"]\s*,\s*['"`]([^'"`${}]+)['"`]\s*\)/g,
  ];

  for (const [rel, content] of tsModules.entries()) {
    if (!uiLayers.has(classifyV2Layer(rel))) continue;
    const cleaned = stripComments(content, false);
    const seenInFile = new Set<string>();
    for (const pattern of assignPatterns) {
      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(cleaned)) !== null) {
        const rawBlock = match[1];
        const tokenRe = /\b(cami-[a-z0-9_-]+)\b/g;
        let tm: RegExpExecArray | null;
        while ((tm = tokenRe.exec(rawBlock)) !== null) {
          const cls = tm[1];
          if (cls.startsWith('cami-ico-') || cls.endsWith('-')) continue;
          if (!definedClasses.has(cls) && !seenInFile.has(cls)) {
            seenInFile.add(cls);
            violations.push(`Classe CSS .${cls} utilisée dans ${rel} mais absente de src/theme/*.css`);
          }
        }
      }
    }
  }
  return violations;
}

export function flattenI18nCatalog(source: Record<string, unknown>, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v] of Object.entries(source)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') {
      out[full] = v;
    } else if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      flattenI18nCatalog(v as Record<string, unknown>, full, out);
    }
  }
  return out;
}

function extractPlaceholders(template: string): string[] {
  const vars = new Set<string>();
  const re = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(template)) !== null) vars.add(m[1]);
  return Array.from(vars).sort();
}

export function detectI18nIssues(
  tsModules: Map<string, string>,
  locales: Map<string, Record<string, string>>
): string[] {
  const violations: string[] = [];
  const fr = locales.get('fr');
  if (!fr) {
    return ['Catalogue de référence src/i18n/fr.json introuvable'];
  }

  // 1. Contrôle des clés littérales t('...') et placeholders {{var}} dans le code TS
  const callRe = /\b(?:i18n\.)?t\(\s*['"]([a-zA-Z0-9_.-]+)['"](?:\s*,\s*\{([^}]*)\})?/g;
  for (const [rel, content] of tsModules.entries()) {
    const cleaned = stripComments(content, false);
    callRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = callRe.exec(cleaned)) !== null) {
      const key = m[1];
      const tpl = fr[key] ?? fr[`${key}_one`] ?? fr[`${key}_other`] ?? fr[`${key}_zero`];
      if (typeof tpl !== 'string') {
        violations.push(`Clé i18n manquante dans fr.json : "${key}" (appelée dans ${rel})`);
        continue;
      }
      const reqVars = extractPlaceholders(tpl);
      if (reqVars.length > 0 && m[2] !== undefined) {
        for (const v of reqVars) {
          if (!new RegExp(`\\b${v}\\b`).test(m[2])) {
            violations.push(`Placeholder {{${v}}} manquant dans l'appel t('${key}', ...) dans ${rel}`);
          }
        }
      }
    }
  }

  // 2. Parité multi-langues (clés + valeurs non vides + placeholders identiques) dès présence d'autres <lang>.json
  const frKeys = Object.keys(fr).sort();
  for (const [lang, catalog] of locales.entries()) {
    if (lang === 'fr') continue;
    for (const key of frKeys) {
      const val = catalog[key];
      if (typeof val !== 'string' || val.trim().length === 0) {
        violations.push(`Clé i18n manquante ou vide dans ${lang}.json : "${key}"`);
        continue;
      }
      const frVars = extractPlaceholders(fr[key]);
      const langVars = extractPlaceholders(val);
      if (frVars.join(',') !== langVars.join(',')) {
        violations.push(
          `Placeholders divergents pour "${key}" dans ${lang}.json (attendu: ${frVars.join(',') || 'aucun'}, trouvé: ${langVars.join(',') || 'aucun'})`
        );
      }
    }
  }

  return violations;
}

export function detectGenericVocabularyViolations(locales: Map<string, Record<string, string>>): string[] {
  const violations: string[] = [];
  const taskWordRe = /(?<![\p{L}\p{N}_])(?:sous-)?t[aâ]ches?(?![\p{L}\p{N}_])/iu;
  const healthWordRe = /(?<![\p{L}\p{N}_])sant[eé](?![\p{L}\p{N}_])/iu;
  for (const [lang, catalog] of locales.entries()) {
    for (const [key, value] of Object.entries(catalog)) {
      // Exception explicite : les libellés propres à un Carnet/Template dédié à la gestion de tâches sont autorisés
      if (key.startsWith('template.') || key.startsWith('archetype.')) continue;
      if (taskWordRe.test(value)) {
        violations.push(`Vocabulaire générique interdit ("tâche/sous-tâche") dans ${lang}.json["${key}"] : "${value}"`);
      }
      if (key.startsWith('menu.') && healthWordRe.test(value)) {
        violations.push(`Entrée de menu "Santé" interdite dans ${lang}.json["${key}"] : "${value}"`);
      }
    }
  }
  return violations;
}

export function detectUnsafeTouchMovePassive(relPosix: string, content: string): string[] {
  const cleaned = stripComments(content, false);
  if (!/preventDefault\s*\(/.test(cleaned)) return [];
  const violations: string[] = [];
  const startRe = /addEventListener\s*\(\s*['"]touchmove['"]/g;
  let m: RegExpExecArray | null;
  while ((m = startRe.exec(cleaned)) !== null) {
    const openIdx = cleaned.indexOf('(', m.index);
    let depth = 0;
    let endIdx = -1;
    for (let i = openIdx; i < cleaned.length; i += 1) {
      const ch = cleaned[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') {
        depth -= 1;
        if (depth === 0) {
          endIdx = i;
          break;
        }
      }
    }
    const callArgs = endIdx > openIdx ? cleaned.slice(openIdx + 1, endIdx) : '';
    if (!/\bpassive\s*:\s*false\b/.test(callArgs)) {
      violations.push(
        `Écouteur touchmove avec preventDefault() sans { passive: false } dans ${relPosix}`
      );
    }
  }
  return violations;
}

export function detectForbiddenDomAndSecurityPatterns(relPosix: string, content: string): string[] {
  const violations: string[] = [];
  const isCss = relPosix.endsWith('.css');
  const cleaned = stripComments(content, false);

  if (/\u{1F5D1}/u.test(content)) {
    violations.push(`Emoji corbeille 🗑️ interdit dans ${relPosix} (utiliser .trash-icon-svg)`);
  }

  if (isCss) {
    // Vérifie qu'aucune règle CSS n'utilise scale() hors #brand-logo et .cami-progress-*-fill (barre 60 fps GPU)
    const ruleRe = /([^{}]+)\{([^{}]+)\}/g;
    let m: RegExpExecArray | null;
    while ((m = ruleRe.exec(cleaned)) !== null) {
      const selector = m[1].trim();
      const body = m[2];
      if (/\bscale(?:X|Y|3d)?\s*\(/i.test(body)) {
        const allowed =
          selector.includes('#brand-logo') ||
          selector.includes('.cami-progress-thin-fill') ||
          selector.includes('.cami-progress-panel-fill');
        if (!allowed) {
          violations.push(`Effet CSS scale() interdit hors #brand-logo dans ${relPosix} (sélecteur : ${selector})`);
        }
      }
    }
    return violations;
  }

  // Fichiers TypeScript applicatifs
  if (/\bwindow\s*\.\s*(?:alert|confirm|open)\s*\(/.test(cleaned)) {
    violations.push(`Boîte système bloquante interdite (window.alert/confirm/open) dans ${relPosix}`);
  }
  if (relPosix !== 'src/theme/icons.ts') {
    const innerRe = /\.innerHTML\s*=\s*([^\n;]+)/g;
    let im: RegExpExecArray | null;
    while ((im = innerRe.exec(cleaned)) !== null) {
      const rhs = im[1].trim();
      if (!/^(['"`])\s*\1$/.test(rhs)) {
        violations.push(`Injection innerHTML non vide interdite dans ${relPosix} (utiliser DOM natif / textContent)`);
      }
    }
  }
  if (/\.outerHTML\s*=/.test(cleaned) || /\.insertAdjacentHTML\s*\(/.test(cleaned) || /\bdocument\s*\.\s*write\s*\(/.test(cleaned)) {
    violations.push(`Injection HTML brute (outerHTML/insertAdjacentHTML/document.write) interdite dans ${relPosix}`);
  }
  if (relPosix !== 'src/ui-kit/domUtils.ts' && /['"`]\s*javascript\s*:/i.test(cleaned)) {
    violations.push(`URL javascript: interdite dans ${relPosix}`);
  }
  if (/transform\s*[:=][^;\n]*\bscale(?:X|Y|3d)?\s*\(/i.test(cleaned)) {
    violations.push(`Effet transform: scale() interdit en TypeScript dans ${relPosix}`);
  }

  return violations;
}

export function detectSwInstallSkipWaiting(swContent: string): string[] {
  const cleaned = stripComments(swContent, false);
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

  const guidePath = path.join(distDirAbs, 'docs', 'mode-d-emploi.html');
  if (fs.existsSync(guidePath) && !swContent.includes('./docs/mode-d-emploi.html')) {
    violations.push('Guide autonome ./docs/mode-d-emploi.html non référencé dans dist/sw.js');
  }

  return violations;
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
  const cleaned = stripComments(content, false);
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
  const cleaned = stripComments(content, false);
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
  const cleaned = stripComments(content, false);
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

  const compactionViolations: string[] = [];
  for (const absFile of collectFilesRecursive(path.join(rootDir, 'src'), ['.ts'])) {
    const rel = toPosix(path.relative(rootDir, absFile));
    const content = fs.readFileSync(absFile, 'utf8');
    const lines = content.split('\n').length;
    assert.equal(lines <= 600, true, `Module ${rel} dépasse le plafond dur de 600 lignes (${lines} l.)`);
    compactionViolations.push(...detectCodeCompaction(rel, content, LEGACY_STAGE3_COMPACTION_CAPS));
  }
  assert.deepEqual(
    compactionViolations,
    [],
    `Compaction de code interdite détectée :\n${compactionViolations.join('\n')}`
  );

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

test('Garde-fou v2 — Classes CSS .cami-*, i18n (clés, placeholders, parité, vocabulaire), touchmove passive, anti-XSS/scale/sw.js, templates & dist/', () => {
  const rootDir = process.cwd();
  const srcDir = path.join(rootDir, 'src');

  const tsModules = new Map<string, string>();
  for (const absFile of collectFilesRecursive(srcDir, ['.ts'])) {
    const rel = toPosix(path.relative(rootDir, absFile));
    tsModules.set(rel, fs.readFileSync(absFile, 'utf8'));
  }

  const cssFiles = collectFilesRecursive(path.join(srcDir, 'theme'), ['.css']);
  const combinedCss = cssFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');

  // 1. Zéro classe .cami-* orpheline
  const orphanCss = detectOrphanCamiClasses(tsModules, combinedCss);
  assert.deepEqual(orphanCss, [], `Classes CSS orphelines détectées :\n${orphanCss.join('\n')}`);

  // 2. Clés i18n, placeholders {{var}}, parité multi-langues et vocabulaire générique
  const i18nDir = path.join(srcDir, 'i18n');
  const locales = new Map<string, Record<string, string>>();
  if (fs.existsSync(i18nDir)) {
    for (const file of fs.readdirSync(i18nDir)) {
      if (!file.endsWith('.json')) continue;
      const lang = file.replace(/\.json$/, '');
      const parsed = JSON.parse(fs.readFileSync(path.join(i18nDir, file), 'utf8')) as Record<string, unknown>;
      locales.set(lang, flattenI18nCatalog(parsed));
    }
  }
  const i18nIssues = detectI18nIssues(tsModules, locales);
  assert.deepEqual(i18nIssues, [], `Incohérences i18n détectées :\n${i18nIssues.join('\n')}`);

  const vocabIssues = detectGenericVocabularyViolations(locales);
  assert.deepEqual(vocabIssues, [], `Écarts de vocabulaire générique :\n${vocabIssues.join('\n')}`);

  // 3. touchmove { passive: false }, anti-XSS (innerHTML/outerHTML/javascript:), window.alert/confirm/open, 🗑️, scale()
  const securityAndUiViolations: string[] = [];
  for (const [rel, content] of tsModules.entries()) {
    securityAndUiViolations.push(...detectUnsafeTouchMovePassive(rel, content));
    securityAndUiViolations.push(...detectForbiddenDomAndSecurityPatterns(rel, content));
  }
  for (const cssFile of cssFiles) {
    const rel = toPosix(path.relative(rootDir, cssFile));
    securityAndUiViolations.push(...detectForbiddenDomAndSecurityPatterns(rel, fs.readFileSync(cssFile, 'utf8')));
  }
  for (const [lang, catalog] of locales.entries()) {
    for (const [k, v] of Object.entries(catalog)) {
      if (/\u{1F5D1}/u.test(v)) {
        securityAndUiViolations.push(`Emoji corbeille 🗑️ interdit dans src/i18n/${lang}.json["${k}"]`);
      }
    }
  }
  assert.deepEqual(securityAndUiViolations, [], `Violations sécurité/UI :\n${securityAndUiViolations.join('\n')}`);

  // 4. Service Worker public/sw.js : zéro skipWaiting() dans install
  const swPath = path.join(rootDir, 'public', 'sw.js');
  assert.equal(fs.existsSync(swPath), true, 'public/sw.js doit exister');
  const swViolations = detectSwInstallSkipWaiting(fs.readFileSync(swPath, 'utf8'));
  assert.deepEqual(swViolations, [], swViolations.join('\n'));

  // 5. Validation structurelle automatique des manifestes JSON dès que src/templates/ est peuplé
  const templatesDir = path.join(srcDir, 'templates');
  if (fs.existsSync(templatesDir)) {
    const templateViolations: string[] = [];
    for (const jsonFile of collectFilesRecursive(templatesDir, ['.json'])) {
      const rel = toPosix(path.relative(rootDir, jsonFile));
      const parsed = JSON.parse(fs.readFileSync(jsonFile, 'utf8')) as unknown;
      templateViolations.push(...validateTemplateManifestJson(rel, parsed));
    }
    assert.deepEqual(templateViolations, [], templateViolations.join('\n'));
  }

  // 6. Conformité bundle hors-ligne dist/ & dist/sw.js (contrôlé automatiquement dès que dist/ existe)
  const distViolations = validateDistOfflineBundle(path.join(rootDir, 'dist'));
  assert.deepEqual(distViolations, [], `Violations bundle prod hors-ligne :\n${distViolations.join('\n')}`);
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
      if (!entry.endsWith('.test.ts') || entry === 'architectureGuard.test.ts') continue;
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

  // Assertions DAG data-engine <-> compute (sens strictement unidirectionnel, utilitaires purs autorisés)
  const dataEngineAllowedCompute = analyzeImportGraph(
    new Map([
      [
        'src/data-engine/store.ts',
        "import { uuidv7 } from '../compute/uuidv7.ts';\nimport { hlc } from '../compute/hlc.ts';\nimport { rankKey } from '../compute/rankKey.ts';\nimport { zip } from '../compute/zipEngine.ts';\nimport { parseKey } from '../compute/moduleKeyUtils.ts';",
      ],
      ['src/compute/uuidv7.ts', 'export const uuidv7 = () => "";'],
      ['src/compute/hlc.ts', 'export const hlc = () => "";'],
      ['src/compute/rankKey.ts', 'export const rankKey = () => "";'],
      ['src/compute/zipEngine.ts', 'export const zip = () => {};'],
      ['src/compute/moduleKeyUtils.ts', 'export const parseKey = () => ({});'],
    ])
  );
  assert.deepEqual(
    dataEngineAllowedCompute,
    [],
    'data-engine doit pouvoir importer uuidv7.ts, hlc.ts, rankKey.ts, zipEngine.ts et moduleKeyUtils.ts sans violation'
  );

  const dataEngineForbiddenCompute = analyzeImportGraph(
    new Map([
      ['src/data-engine/store.ts', "import { expand } from '../compute/recurrenceEngine.ts';"],
      ['src/compute/recurrenceEngine.ts', 'export const expand = () => [];'],
    ])
  );
  assert.ok(
    dataEngineForbiddenCompute.some((v) =>
      v.includes('src/data-engine/ (src/data-engine/store.ts) ne doit pas importer src/compute/recurrenceEngine.ts')
    ),
    'data-engine ne doit pas pouvoir importer d’autres modules compute (ex. recurrenceEngine.ts)'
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

test('Auto-test nouveaux garde-fous — CSS orphelines, i18n/parité/vocabulaire, touchmove passive, XSS/scale, sw.js & templates', () => {
  // 1. Classes CSS .cami-* orphelines
  const cssCheck = detectOrphanCamiClasses(
    new Map([['src/ui-kit/demo.ts', "el.className = 'cami-btn cami-fantome';"]]),
    '.cami-btn { display: inline-flex; }'
  );
  assert.equal(cssCheck.length, 1);
  assert.ok(cssCheck[0].includes('.cami-fantome'));

  // 2. i18n : clé manquante, placeholder manquant, parité multi-langues
  const frCat = { 'action.save': 'Enregistrer', 'scope.carnet': 'Carnet {{name}}' };
  const enCat = { 'action.save': 'Save', 'scope.carnet': 'Notebook {{wrong}}' };
  const i18nErrs = detectI18nIssues(
    new Map([
      ['src/ui-kit/a.ts', "const a = i18n.t('cle.inexistante'); const b = t('scope.carnet', { id: 1 });"],
    ]),
    new Map([
      ['fr', frCat],
      ['en', enCat],
    ])
  );
  assert.ok(i18nErrs.some((e) => e.includes('cle.inexistante')), 'Doit détecter une clé t() absente de fr.json');
  assert.ok(i18nErrs.some((e) => e.includes('{{name}}')), 'Doit détecter un placeholder {{var}} manquant');
  assert.ok(i18nErrs.some((e) => e.includes('Placeholders divergents')), 'Doit détecter la divergence multi-langues');

  // 3. Vocabulaire générique : bloque "tâche" sur clé générique, mais AUTORISE template.* / archetype.*
  const vocabErrs = detectGenericVocabularyViolations(
    new Map([
      [
        'fr',
        {
          'action.new': 'Nouvelle tâche',
          'menu.health': 'Santé',
          'template.tasks.item_label': 'Tâche / sous-tâche du Carnet',
          'archetype.todo.title': 'Gestion des tâches quotidiennes',
        },
      ],
    ])
  );
  assert.equal(vocabErrs.length, 2, 'Doit bloquer uniquement les clés génériques et autoriser template.*/archetype.*');
  assert.ok(vocabErrs.some((e) => e.includes('action.new')));
  assert.ok(vocabErrs.some((e) => e.includes('menu.health')));

  // 4. touchmove avec preventDefault() sans { passive: false }
  assert.equal(
    detectUnsafeTouchMovePassive('src/ui-kit/pinch.ts', "el.addEventListener('touchmove', (e) => { e.preventDefault(); });").length,
    1
  );
  assert.equal(
    detectUnsafeTouchMovePassive('src/ui-kit/pinch.ts', "el.addEventListener('touchmove', (e) => { e.preventDefault(); }, { passive: false });").length,
    0
  );

  // 5. Sécurité XSS, boîtes système, emoji 🗑️ et scale()
  assert.ok(detectForbiddenDomAndSecurityPatterns('src/views/x.ts', 'el.innerHTML = userInput;').length > 0);
  assert.equal(detectForbiddenDomAndSecurityPatterns('src/views/x.ts', "el.innerHTML = '';").length, 0);
  assert.equal(detectForbiddenDomAndSecurityPatterns('src/theme/icons.ts', 'sprite.innerHTML = allSymbols;').length, 0);
  assert.ok(detectForbiddenDomAndSecurityPatterns('src/views/x.ts', "el.insertAdjacentHTML('beforeend', s);").length > 0);
  assert.ok(detectForbiddenDomAndSecurityPatterns('src/views/x.ts', "const u = 'javascript:alert(1)';").length > 0);
  assert.equal(detectForbiddenDomAndSecurityPatterns('src/ui-kit/domUtils.ts', "if (lower.startsWith('javascript:')) return null;").length, 0);
  assert.ok(detectForbiddenDomAndSecurityPatterns('src/views/x.ts', "window.confirm('ok?');").length > 0);
  assert.ok(detectForbiddenDomAndSecurityPatterns('src/views/x.ts', "const icon = '🗑️';").length > 0);
  assert.ok(detectForbiddenDomAndSecurityPatterns('src/theme/base.css', '.cami-btn:hover { transform: scale(1.05); }').length > 0);
  assert.equal(detectForbiddenDomAndSecurityPatterns('src/theme/base.css', '#brand-logo:hover { transform: scale(1.06); }').length, 0);
  assert.equal(detectForbiddenDomAndSecurityPatterns('src/theme/base.css', '.cami-progress-thin-fill { transform: scaleX(var(--r)); }').length, 0);

  // 6. Service Worker install skipWaiting()
  assert.equal(
    detectSwInstallSkipWaiting("self.addEventListener('install', () => { self.skipWaiting(); });").length,
    1
  );
  assert.equal(
    detectSwInstallSkipWaiting(
      "self.addEventListener('install', () => {}); self.addEventListener('message', (e) => { if (e.data.type === 'SKIP_WAITING') self.skipWaiting(); });"
    ).length,
    0
  );

  // 7. Validation manifeste JSON template (schéma unique CarnetBlueprint F.1)
  assert.ok(validateTemplateManifestJson('src/templates/bad.json', { templateId: '' }).length >= 10);
  const validBlueprint = {
    templateId: '01-carnet-echeances', publicGroup: 'particuliers', titleKey: 'template.01.title',
    descriptionKey: 'template.01.description', noticeHtmlId: '01-carnet-echeances', iconId: '1B',
    defaultToneId: '1', defaultTimeMode: 'date_only', defaultViewId: 'list',
    allowedViewIds: ['list', 'calendar-month'], defaultEnabledModules: ['priorites', 'categories'],
    defaultCategoryId: null, defaultVisibleFieldIds: ['title', 'status', 'priority', 'start_local', 'due_local'],
    defaultFields: [], defaultStatus: 'active', defaultPriority: 'normale',
    hideCompletedByDefault: true, hideArchivableByDefault: true, hideRecurrencesByDefault: false,
    schemaVersion: 1,
  };
  assert.deepEqual(validateTemplateManifestJson('src/templates/ok.json', validBlueprint), []);
  assert.equal(validateTemplateManifestJson('src/templates/bad-opt.json', { ...validBlueprint, publicGroup: 'inconnu', defaultPriority: 'invalid', hideCompletedByDefault: 'yes' }).length, 3);
});

test('Auto-test détecteurs anti-gel — harnais, superviseur runTestsSafe.mjs, scripts, assertions DOM et boucles non bornées', () => {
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
  assert.equal(detectUnboundedRuntimeWhileTrue('src/data-engine/worker.ts', 'while (true) {}').length, 1);
  assert.equal(detectUnboundedRuntimeWhileTrue('src/compute/zip.ts', 'while (true) {}').length, 1);
});

test('Auto-test détecteur anti-compaction — bloque compaction/lignes surchargées/volume et tolère le code aéré', () => {
  const emptyCaps = {};

  assert.equal(
    detectCodeCompaction('src/compute/sample.ts', 'const a = 1; const b = 2;\n', emptyCaps).length,
    1,
    'Doit bloquer deux instructions séparées par ; sur une même ligne'
  );
  assert.equal(
    detectCodeCompaction(
      'src/contracts/sample.ts',
      'export interface Demo {\n  readonly a: string; readonly b: number;\n}\n',
      emptyCaps
    ).length,
    1,
    'Doit bloquer plusieurs propriétés d’interface tassées sur une ligne'
  );
  assert.equal(
    detectCodeCompaction('src/kernel/sample.ts', 'if (ok) { runA(); runB(); }\n', emptyCaps).length,
    1,
    'Doit bloquer un bloc if multi-instructions sur une seule ligne'
  );
  assert.equal(
    detectCodeCompaction(
      'src/renderer/sample.ts',
      `const result = computeValue(${Array.from({ length: 30 }, (_, i) => `arg${i}`).join(', ')});\n`,
      emptyCaps
    ).length,
    1,
    'Doit bloquer une ligne de code > 180 caractères'
  );
  assert.equal(
    detectCodeCompaction('src/renderer/huge.ts', `${'const x = 1;\n'.repeat(2200)}`, emptyCaps).length,
    1,
    `Doit bloquer un module dépassant ${DEFAULT_MODULE_MAX_BYTES} octets`
  );

  const cleanCode = [
    "import { alpha, beta, gamma } from './very/long/path/that/is/allowed/for/imports/without/flagging/anything/moduleName.ts';",
    'export function cleanDemo(items: readonly string[]): number {',
    '  const mime = "text/csv; charset=utf-8; header=present";',
    '  if (items.length === 0) return 0;',
    '  const parsed = items as unknown as { readonly id: string; readonly count: number };',
    '  let total = parsed.count;',
    '  for (let i = 0; i < items.length; i += 1) {',
    '    total += items[i].length + mime.length;',
    '  }',
    '  return total;',
    '}',
  ].join('\n');
  assert.deepEqual(
    detectCodeCompaction('src/compute/clean.ts', cleanCode, emptyCaps),
    [],
    'Doit tolérer les boucles for, early returns courts, types inline courts, ; dans chaînes et imports longs'
  );
  assert.deepEqual(
    detectCodeCompaction('src/theme/icons.ts', 'const a = 1; const b = 2;\n', emptyCaps),
    [],
    'Doit exempter les fichiers de données SVG statiques src/theme/icons.ts'
  );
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
  runCanonicalGuardSelfTests();
});
