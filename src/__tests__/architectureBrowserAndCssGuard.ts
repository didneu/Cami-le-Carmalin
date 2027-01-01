/**
 * @file src/__tests__/architectureBrowserAndCssGuard.ts
 * @description Garde-fou mécanique pur pour les règles `G-1` (CSS tokens, sprite SVG `#cami-svg-sprite`,
 *   conteneurs `position: fixed`), `G-3` (contrats navigateur critiques : `history.back()`/`go()`,
 *   backdrop `pointerdown`/`mousedown`, zéro `await` avant `show*Picker`, `<button>` + `user-select: text`)
 *   et les 4 micro-détecteurs déplacés depuis `architectureCanonicalGuard.ts` (scission préventive `<= 20 Ko`).
 */

/** Variables CSS `--cami-*` légalement injectées à l'exécution via `element.style.setProperty(...)`. */
export const DYNAMIC_JS_CSS_TOKENS: ReadonlySet<string> = new Set([
  '--cami-list-depth', // src/views/list/listViewRowRenderer.ts
  '--cami-scale-data', // src/theme/themeController.ts
  '--cami-scale-ui', // src/theme/themeController.ts
  '--cami-active-bar-height', // src/ui-kit/actionBar.ts
  '--cami-banner-height', // src/ui-kit/bannersAndOpfsScreens.ts
  '--cami-header-total-height', // src/ui-kit/headerOptionM1.ts
  '--cami-progress-ratio', // src/ui-kit/progressFeedback.ts
]);

const REQUIRED_FIXED_OVERLAY_SELECTORS: readonly string[] = [
  '.cami-progress-feedback',
  '.cami-toast-stack',
];

function stripTsCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/gm, '$1');
}

function stripCssCommentsPreserveLines(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

interface CssRuleBlock {
  readonly selector: string;
  readonly body: string;
  readonly line: number;
  readonly insidePrintMedia: boolean;
}

function extractCssRuleBlocks(cssContent: string): CssRuleBlock[] {
  const cleaned = stripCssCommentsPreserveLines(cssContent);
  const blocks: CssRuleBlock[] = [];
  let i = 0;
  let line = 1;
  let braceDepth = 0;
  let printMediaDepth = -1;
  let headerStart = 0;
  let headerLine = 1;
  const stack: Array<{ selector: string; bodyStart: number; line: number; isMediaPrint: boolean }> = [];

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (ch === '\n') line += 1;

    if (ch === '{') {
      const header = cleaned.slice(headerStart, i).trim().replace(/\s+/g, ' ');
      const isMediaPrint = /^@media\b[^{]*\bprint\b/i.test(header);
      if (isMediaPrint && printMediaDepth === -1) {
        printMediaDepth = braceDepth;
      }
      stack.push({ selector: header, bodyStart: i + 1, line: headerLine, isMediaPrint });
      braceDepth += 1;
      headerStart = i + 1;
      headerLine = line;
    } else if (ch === '}') {
      const open = stack.pop();
      braceDepth = Math.max(0, braceDepth - 1);
      if (open && !open.selector.startsWith('@')) {
        blocks.push({
          selector: open.selector,
          body: cleaned.slice(open.bodyStart, i),
          line: open.line,
          insidePrintMedia: printMediaDepth !== -1 && braceDepth >= printMediaDepth,
        });
      }
      if (printMediaDepth !== -1 && braceDepth <= printMediaDepth) {
        printMediaDepth = -1;
      }
      headerStart = i + 1;
      headerLine = line;
    } else if (ch === ';' && braceDepth === 0) {
      headerStart = i + 1;
      headerLine = line;
    }
    i += 1;
  }

  return blocks;
}

function selectorMatchesExactClass(selectorGroup: string, classWithDot: string): boolean {
  const escaped = classWithDot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactTokenRe = new RegExp(`^${escaped}(?![a-zA-Z0-9_-])$`);
  return selectorGroup
    .split(',')
    .map((s) => s.trim())
    .some((s) => exactTokenRe.test(s));
}

// ---------------------------------------------------------------------------
// G-1 : Tokens CSS `--cami-*`, `#cami-svg-sprite` visible & overlays `fixed`
// ---------------------------------------------------------------------------

/**
 * `G-1(a)` : vérifie que tout `var(--cami-*)` présent dans `src/theme/{base,print}.css`
 * est déclaré dans `src/theme/tokens.css` ou figure dans la liste blanche JS documentée.
 */
export function validateThemeCssTokens(
  tokensCss: string,
  cssFiles: ReadonlyMap<string, string>,
  jsAllowedTokens: ReadonlySet<string> = DYNAMIC_JS_CSS_TOKENS
): string[] {
  const cleanedTokens = stripCssCommentsPreserveLines(tokensCss);
  const definedTokens = new Set<string>();
  for (const match of cleanedTokens.matchAll(/(--cami-[a-z0-9_-]+)\s*:/gi)) {
    if (match[1]) definedTokens.add(match[1]);
  }

  const violations: string[] = [];
  for (const [relPath, css] of cssFiles.entries()) {
    const cleaned = stripCssCommentsPreserveLines(css);
    const lines = cleaned.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      for (const match of lines[i].matchAll(/var\(\s*(--cami-[a-z0-9_-]+)/gi)) {
        const token = match[1];
        if (!token) continue;
        if (!definedTokens.has(token) && !jsAllowedTokens.has(token)) {
          violations.push(
            `${relPath}:${i + 1} : token CSS "${token}" non déclaré dans tokens.css ni dans la liste blanche JS (G-1a)`
          );
        }
      }
    }
  }
  return violations;
}

/**
 * `G-1(b)` : interdit `display: none` sur `#cami-svg-sprite` (casserait les `<use href="#...">`).
 */
export function detectHiddenSvgSprite(relPath: string, cssContent: string): string[] {
  const violations: string[] = [];
  for (const block of extractCssRuleBlocks(cssContent)) {
    if (/#cami-svg-sprite\b/i.test(block.selector) && /\bdisplay\s*:\s*none\b/i.test(block.body)) {
      violations.push(
        `${relPath}:${block.line} : display: none interdit sur #cami-svg-sprite (G-1b)`
      );
    }
  }
  return violations;
}

/**
 * `G-1(c)` : exige `position: fixed` sur `.cami-progress-feedback` et `.cami-toast-stack` (zéro CLS).
 */
export function validateFixedOverlayContainers(baseCss: string): string[] {
  const blocks = extractCssRuleBlocks(baseCss).filter((b) => !b.insidePrintMedia);
  const violations: string[] = [];

  for (const cls of REQUIRED_FIXED_OVERLAY_SELECTORS) {
    const matching = blocks.filter((b) => selectorMatchesExactClass(b.selector, cls));
    if (matching.length === 0) {
      violations.push(
        `src/theme/base.css : sélecteur obligatoire "${cls}" introuvable (G-1c)`
      );
      continue;
    }
    const hasFixed = matching.some((b) => /\bposition\s*:\s*fixed\b/i.test(b.body));
    if (!hasFixed) {
      violations.push(
        `src/theme/base.css:${matching[0].line} : "${cls}" doit déclarer position: fixed pour éviter tout CLS (G-1c)`
      );
    }
  }
  return violations;
}

// ---------------------------------------------------------------------------
// G-3 : Contrats navigateur critiques (`history`, backdrop, file pickers, button select)
// ---------------------------------------------------------------------------

/**
 * `G-3(a)` : interdit `history.back()` / `history.go(` hors `src/ui-kit/modalStack.ts`,
 * et exige un garde `history.state` à proximité dans `modalStack.ts`.
 */
export function detectUnsafeHistoryNavigation(relPath: string, content: string): string[] {
  if (relPath.startsWith('src/__tests__/')) return [];
  const cleaned = stripTsCommentsPreserveLines(content);
  const lines = cleaned.split(/\r?\n/);
  const violations: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    if (!/\bhistory\s*\.\s*(?:back|go)\s*\(/.test(lines[i])) continue;
    if (relPath !== 'src/ui-kit/modalStack.ts') {
      violations.push(
        `${relPath}:${i + 1} : history.back()/history.go() interdit hors src/ui-kit/modalStack.ts (G-3a)`
      );
      continue;
    }
    const prevWindow = lines.slice(Math.max(0, i - 25), i + 1).join('\n');
    if (!/\bhistory\.state\b/.test(prevWindow)) {
      violations.push(
        `${relPath}:${i + 1} : history.back()/history.go() dans modalStack.ts doit être gardé par history.state (G-3a)`
      );
    }
  }
  return violations;
}

/**
 * `G-3(b)` : exige une écoute `pointerdown` ou `mousedown` dans tout module qui ferme un overlay
 * sur `click` avec `target === backdrop` (évite les fermetures accidentelles lors d'un glissé-relâché).
 */
export function detectUnsafeBackdropClick(relPath: string, content: string): string[] {
  if (relPath.startsWith('src/__tests__/')) return [];
  const cleaned = stripTsCommentsPreserveLines(content);
  const hasBackdropClickCheck = /\.target\s*===\s*\w*[Bb]ackdrop\b/.test(cleaned);
  const hasClickListener = /addEventListener\s*\(\s*['"]click['"]/.test(cleaned);
  if (!hasBackdropClickCheck || !hasClickListener) return [];

  const hasPointerDownGuard = /addEventListener\s*\(\s*['"](?:pointerdown|mousedown)['"]/.test(cleaned);
  if (!hasPointerDownGuard) {
    return [
      `${relPath} : fermeture sur click (target === backdrop) sans garde pointerdown/mousedown préalable (G-3b)`,
    ];
  }
  return [];
}

function findEnclosingAsyncStart(cleaned: string, callIndex: number): number {
  let depth = 0;
  for (let i = callIndex - 1; i >= 0; i -= 1) {
    const ch = cleaned[i];
    if (ch === '}') depth += 1;
    else if (ch === '{') {
      if (depth === 0) {
        const prefix = cleaned.slice(Math.max(0, i - 260), i + 1);
        if (/\basync\s+(?:function\b[^{]*|\([^)]*\)(?:\s*:\s*[^{=]+)?\s*=>|[A-Za-z0-9_]+\s*=>)\s*\{$/.test(prefix)) {
          return i + 1;
        }
        if (/\b(?:function\b[^{]*|\([^)]*\)(?:\s*:\s*[^{=]+)?\s*=>|[A-Za-z0-9_]+\s*=>)\s*\{$/.test(prefix)) {
          return -1;
        }
      } else {
        depth -= 1;
      }
    }
  }
  return -1;
}

/**
 * `G-3(c)` : interdit tout `await` avant `showDirectoryPicker`, `showOpenFilePicker` ou
 * `showSaveFilePicker` dans une même fonction `async` sous `src/ui-kit/` ou `src/renderer/`.
 */
export function detectAwaitBeforeFilePicker(relPath: string, content: string): string[] {
  if (!relPath.startsWith('src/ui-kit/') && !relPath.startsWith('src/renderer/')) return [];
  const cleaned = stripTsCommentsPreserveLines(content);
  const violations: string[] = [];
  const pickerCallRe = /\b(?:showDirectoryPicker|showOpenFilePicker|showSaveFilePicker)\s*(?:\.\s*call\s*)?\(/g;

  for (const match of cleaned.matchAll(pickerCallRe)) {
    const idx = match.index ?? -1;
    if (idx < 0) continue;
    const linePrefix = cleaned.slice(cleaned.lastIndexOf('\n', idx) + 1, idx);
    if (/\b(?:interface|type)\b/.test(linePrefix) || /\?\s*\($/.test(linePrefix)) continue;

    const asyncBodyStart = findEnclosingAsyncStart(cleaned, idx);
    if (asyncBodyStart === -1) continue;

    const bodyBeforeCall = cleaned.slice(asyncBodyStart, idx);
    const trimmedBeforeCall = bodyBeforeCall.replace(/\bawait\s+[A-Za-z0-9_?.[\]]*$/, '');
    if (/\bawait\b/.test(trimmedBeforeCall)) {
      const lineNum = cleaned.slice(0, idx).split(/\r?\n/).length;
      violations.push(
        `${relPath}:${lineNum} : await détecté avant ${match[0].trim()} dans un handler UI/renderer (perte de geste utilisateur, G-3c)`
      );
    }
  }
  return violations;
}

/**
 * Extrait toutes les classes `.cami-*` déclarant `user-select: text` depuis une feuille CSS.
 */
export function extractUserSelectTextClasses(cssContent: string): Set<string> {
  const classes = new Set<string>();
  for (const block of extractCssRuleBlocks(cssContent)) {
    if (!/(?:^|;|\s)user-select\s*:\s*text\b/i.test(block.body)) continue;
    for (const m of block.selector.matchAll(/\.(cami-[a-z0-9_-]+)/gi)) {
      if (m[1]) classes.add(m[1]);
    }
  }
  return classes;
}

/**
 * `G-3(d)` : signale tout `<button>` natif associé à une classe CSS `user-select: text`
 * dans `src/views/` (la sélection libre doit utiliser `<span role="button">`).
 */
export function detectButtonWithUserSelectText(
  relPath: string,
  content: string,
  userSelectTextClasses: ReadonlySet<string>
): string[] {
  if (!relPath.startsWith('src/views/') || userSelectTextClasses.size === 0) return [];
  const cleaned = stripTsCommentsPreserveLines(content);
  const violations: string[] = [];
  const classList = Array.from(userSelectTextClasses);

  const mkOrCreateRe =
    /\b(?:mkEl\s*\([^,]+,\s*['"]button['"]\s*,\s*['"`]([^'"`]+)['"`]|createButton\s*\(\s*\{[^}]*\bclassName\s*:\s*['"`]([^'"`]+)['"`])/g;
  for (const match of cleaned.matchAll(mkOrCreateRe)) {
    const classStr = match[1] ?? match[2] ?? '';
    const tokens = classStr.split(/\s+/);
    const bad = tokens.find((tok) => userSelectTextClasses.has(tok));
    if (bad) {
      const lineNum = cleaned.slice(0, match.index ?? 0).split(/\r?\n/).length;
      violations.push(
        `${relPath}:${lineNum} : <button> natif associé à la classe user-select: text "${bad}" (utiliser <span role="button">, G-3d)`
      );
    }
  }

  for (const match of cleaned.matchAll(/\bconst\s+([A-Za-z0-9_]+)\s*=\s*[^;]*createElement\s*\(\s*['"]button['"]\s*\)/g)) {
    const varName = match[1];
    if (!varName) continue;
    const assignRe = new RegExp(`\\b${varName}\\.(?:className\\s*=|classList\\.add\\()\\s*([^;\\n]+)`);
    const assignMatch = assignRe.exec(cleaned.slice(match.index ?? 0));
    if (assignMatch && assignMatch[1]) {
      const bad = classList.find((cls) => new RegExp(`\\b${cls}\\b`).test(assignMatch[1]));
      if (bad) {
        const lineNum = cleaned.slice(0, match.index ?? 0).split(/\r?\n/).length;
        violations.push(
          `${relPath}:${lineNum} : <button> natif "${varName}" associé à la classe user-select: text "${bad}" (G-3d)`
        );
      }
    }
  }

  for (const match of cleaned.matchAll(/<button\b[^>]*\bclass\s*=\s*["']([^"']+)["']/gi)) {
    const bad = (match[1] ?? '').split(/\s+/).find((tok) => userSelectTextClasses.has(tok));
    if (bad) {
      const lineNum = cleaned.slice(0, match.index ?? 0).split(/\r?\n/).length;
      violations.push(
        `${relPath}:${lineNum} : balise <button> associée à la classe user-select: text "${bad}" (G-3d)`
      );
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------
// Micro-détecteurs déplacés depuis `architectureCanonicalGuard.ts` (scission <= 20 Ko)
// ---------------------------------------------------------------------------

/**
 * Détecte tout `confirmedDoubleCheck: true` codé en dur sans confirmation `ConfirmDialog({ doubleConfirm: true })`
 * avérée dans le même bloc (ou callback validé de modale `onDeleteCarnet` / `onConfirm*` dans `src/renderer/`).
 */
export function detectUnsafeConfirmedDoubleCheck(relPath: string, content: string): string[] {
  const violations: string[] = [];
  const cleaned = stripTsCommentsPreserveLines(content);
  const lines = cleaned.split(/\r?\n/);
  const isRendererBridge = relPath.startsWith('src/renderer/');

  for (let i = 0; i < lines.length; i += 1) {
    if (!/\bconfirmedDoubleCheck\s*:\s*true\b/.test(lines[i])) continue;
    const windowStart = Math.max(0, i - 35);
    const prevBlock = lines.slice(windowStart, i + 1).join('\n');
    const hasInlineDoubleConfirm =
      /\bopenConfirmDialog\s*\(/.test(prevBlock) && /\bdoubleConfirm\s*:\s*true\b/.test(prevBlock);
    const hasValidatedRendererCallback =
      isRendererBridge &&
      /\b(?:onDeleteCarnet|onConfirm[A-Z]\w*)\s*:\s*(?:async\s*)?\(/.test(
        lines.slice(Math.max(0, i - 10), i + 1).join('\n')
      );

    if (!hasInlineDoubleConfirm && !hasValidatedRendererCallback) {
      violations.push(
        `${relPath}:${i + 1} : confirmedDoubleCheck: true interdit sans openConfirmDialog({ doubleConfirm: true }) avéré (A3)`
      );
    }
  }
  return violations;
}

/**
 * Détecte les classes CSS héritées v1 mortes (`btn-action`, `btn-action-primary`, etc.) dans `src/`.
 */
export function detectLegacyDeadButtonClasses(relPath: string, content: string): string[] {
  const violations: string[] = [];
  const cleaned = stripTsCommentsPreserveLines(content);
  const lines = cleaned.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(/['"`][^'"`]*\b(btn-action(?:-[a-z0-9-]+)?)\b[^'"`]*['"`]/i);
    if (m) {
      violations.push(
        `${relPath}:${i + 1} : classe héritée v1 morte "${m[1]}" interdite (utiliser src/ui-kit/button.ts et .cami-btn*)`
      );
    }
  }
  return violations;
}

/**
 * Détecte toute troncature UTC `toISOString().slice(0, 10)` (ou `substring`/`split('T')[0]`)
 * dans `src/briques/` ou `src/views/` (la date civile locale YYYY-MM-DD est obligatoire).
 */
export function detectUtcDateSliceInUiOrBriques(relPath: string, content: string): string[] {
  if (!relPath.startsWith('src/briques/') && !relPath.startsWith('src/views/')) return [];
  const violations: string[] = [];
  const cleaned = stripTsCommentsPreserveLines(content);
  const lines = cleaned.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    if (
      /\.toISOString\s*\(\s*\)\s*\.\s*(?:slice|substring)\s*\(\s*0\s*,\s*10\s*\)/.test(lines[i]) ||
      /\.toISOString\s*\(\s*\)\s*\.\s*split\s*\(\s*['"`]T['"`]\s*\)\s*\[\s*0\s*\]/.test(lines[i])
    ) {
      violations.push(
        `${relPath}:${i + 1} : troncature UTC toISOString() interdite dans briques/vues (utiliser une date civile locale YYYY-MM-DD)`
      );
    }
  }
  return violations;
}

/**
 * Détecte toute interpolation dynamique de nom de table SQL (`FROM ${...}`, `UPDATE ${...}`,
 * `DELETE FROM ${...}`, `INSERT ... INTO ${...}`, `REPLACE INTO ${...}`) dans `src/data-engine/`
 * afin d'imposer des requêtes statiques sélectionnées par liste blanche stricte (`P0.1`).
 */
export function detectSqlTableInterpolationInDataEngine(relPath: string, content: string): string[] {
  if (!relPath.startsWith('src/data-engine/')) return [];
  const violations: string[] = [];
  const cleaned = stripTsCommentsPreserveLines(content);
  const lines = cleaned.split(/\r?\n/);
  const sqlTableInterpRe =
    /\b(?:FROM|UPDATE|DELETE\s+FROM|INSERT\s+(?:OR\s+\w+\s+)?INTO|REPLACE\s+INTO)\s+\$\{[^}]+\}/i;

  for (let i = 0; i < lines.length; i += 1) {
    if (sqlTableInterpRe.test(lines[i])) {
      violations.push(
        `${relPath}:${i + 1} : interpolation SQL de nom de table interdite dans src/data-engine/ (utiliser une table de requêtes statiques par liste blanche)`
      );
    }
  }
  return violations;
}
