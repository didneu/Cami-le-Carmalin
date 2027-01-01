/**
 * @file src/__tests__/architectureDocGuard.ts
 * @description Garde-fous mécaniques complémentaires pour la documentation, le ratio du Micro-Noyau
 * et les guides HTML autonomes (public/docs/) de « Cami le Carmalin » :
 *   1. Liens Markdown relatifs valides (sans faux positifs sur les blocs/extraits de code).
 *   2. Synchronisation bidirectionnelle entre les sections ## N. et la ## Table des matières.
 *   3. Ratio de taille de src/kernel/ strictement < 15 % du volume total des modules runtime src/.
 *   4. Conformité des guides HTML autonomes sous public/docs/ (4 thèmes WCAG AA alignés,
 *      @media print, zéro CDN externe, zéro style inline, zéro emoji 🗑️, plafonds Ko).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_KERNEL_MAX_RATIO = 0.15;
export const MAX_NOTICE_HTML_BYTES = 10 * 1024;
export const MAX_MANUAL_HTML_BYTES = 30 * 1024;
const REQUIRED_DOC_THEMES = ['dark', 'light', 'forest', 'leger'] as const;

/**
 * Supprime les blocs de code clôturés (``` ou ~~~) afin d'éviter les faux positifs
 * sur les exemples de code Markdown tout en conservant les lignes de structure.
 */
function stripFencedCodeBlocks(markdown: string): string {
  const lines = markdown.split('\n');
  const out: string[] = [];
  let activeFence: string | null = null;

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (activeFence === null) {
        activeFence = marker;
      } else if (activeFence === marker) {
        activeFence = null;
      }
      out.push('');
      continue;
    }
    out.push(activeFence === null ? line : '');
  }

  return out.join('\n');
}

/**
 * Supprime blocs de code clôturés et extraits de code inline (`...`).
 */
function stripMarkdownCode(markdown: string): string {
  const withoutFences = stripFencedCodeBlocks(markdown);
  return withoutFences.replace(/`[^`\n]+`/g, '');
}

/**
 * Valide tous les liens Markdown relatifs d'un contenu donné à l'aide d'un prédicat d'existence.
 */
export function validateMarkdownRelativeLinksContent(
  mdRelPath: string,
  content: string,
  fileExists: (resolvedPosixPath: string) => boolean
): string[] {
  const cleaned = stripMarkdownCode(content);
  const violations: string[] = [];
  const linkRe = /(?<!!)\[[^\]\n]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  const baseDir = path.posix.dirname(mdRelPath);

  let match: RegExpExecArray | null;
  while ((match = linkRe.exec(cleaned)) !== null) {
    const rawTarget = match[1].trim();
    if (
      rawTarget.length === 0 ||
      rawTarget.startsWith('#') ||
      /^(?:https?:|mailto:|tel:|data:)/i.test(rawTarget)
    ) {
      continue;
    }

    const withoutAnchor = rawTarget.split('#')[0].split('?')[0];
    if (withoutAnchor.length === 0) continue;

    const resolvedPosix = withoutAnchor.startsWith('/')
      ? path.posix.normalize(withoutAnchor.slice(1))
      : path.posix.normalize(path.posix.join(baseDir, withoutAnchor));

    if (!fileExists(resolvedPosix)) {
      violations.push(
        `Lien Markdown cassé dans ${mdRelPath} : "${rawTarget}" (cible introuvable : "${resolvedPosix}")`
      );
    }
  }

  return violations;
}

/**
 * Valide tous les liens Markdown relatifs sur un ensemble de fichiers du dépôt.
 */
export function validateMarkdownRelativeLinks(
  rootDir: string,
  mdRelPaths: readonly string[]
): string[] {
  const violations: string[] = [];
  const fileExists = (resolvedPosixPath: string): boolean => {
    const absTarget = path.resolve(rootDir, resolvedPosixPath);
    return fs.existsSync(absTarget);
  };

  for (const relPath of mdRelPaths) {
    const absPath = path.resolve(rootDir, relPath);
    if (!fs.existsSync(absPath)) {
      violations.push(`Fichier Markdown manquant pour le contrôle des liens : ${relPath}`);
      continue;
    }
    const content = fs.readFileSync(absPath, 'utf8');
    violations.push(...validateMarkdownRelativeLinksContent(relPath, content, fileExists));
  }

  return violations;
}

/**
 * Vérifie la synchronisation bidirectionnelle entre les sections `## N.` d'un document
 * et sa section `## Table des matières`.
 */
export function validateMarkdownTocSync(mdRelPath: string, content: string): string[] {
  const cleaned = stripFencedCodeBlocks(content);
  const lines = cleaned.split('\n');
  const tocStartIdx = lines.findIndex((line) => /^##\s+Table des matières\b/.test(line.trim()));
  if (tocStartIdx === -1) {
    return [];
  }

  // Fin de la Table des matières : prochain séparateur `---` ou prochaine section `## `
  let tocEndIdx = lines.length;
  for (let i = tocStartIdx + 1; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (/^---+$/.test(trimmed) || /^##\s+/.test(trimmed)) {
      tocEndIdx = i;
      break;
    }
  }

  const tocLines = lines.slice(tocStartIdx + 1, tocEndIdx);
  const bodyLines = lines.slice(tocEndIdx);

  const tocSectionNums = new Set<string>();
  const tocEntryRe = /^\s*(?:[-*]\s+|\|\s*)?(?:\*\*|\[)?(?:§\s*)?(\d+)\.(?=\s|\*|\]|$)/;
  for (const line of tocLines) {
    const m = line.match(tocEntryRe);
    if (m) {
      tocSectionNums.add(m[1]);
    }
  }

  const bodySectionNums = new Set<string>();
  const headingRe = /^##\s+(\d+)\.\s+/;
  for (const line of bodyLines) {
    const m = line.match(headingRe);
    if (m) {
      bodySectionNums.add(m[1]);
    }
  }

  const violations: string[] = [];
  for (const num of bodySectionNums) {
    if (!tocSectionNums.has(num)) {
      violations.push(
        `Table des matières désynchronisée dans ${mdRelPath} : section "## ${num}." présente dans le corps mais absente du sommaire`
      );
    }
  }
  for (const num of tocSectionNums) {
    if (!bodySectionNums.has(num)) {
      violations.push(
        `Table des matières désynchronisée dans ${mdRelPath} : entrée "${num}." dans le sommaire sans section "## ${num}." correspondante`
      );
    }
  }

  return violations;
}

/**
 * Vérifie que la taille cumulée des modules TypeScript de `src/kernel/` reste strictement
 * inférieure à `maxRatio` (15 % par défaut) du volume total des modules runtime `src/`.
 */
export function validateKernelSizeRatio(
  runtimeModules: ReadonlyMap<string, string>,
  maxRatio: number = DEFAULT_KERNEL_MAX_RATIO
): {
  kernelBytes: number;
  totalBytes: number;
  ratio: number;
  violations: string[];
} {
  let kernelBytes = 0;
  let totalBytes = 0;

  for (const [relPosix, content] of runtimeModules.entries()) {
    const bytes = Buffer.byteLength(content, 'utf8');
    totalBytes += bytes;
    if (relPosix.startsWith('src/kernel/')) {
      kernelBytes += bytes;
    }
  }

  if (totalBytes === 0) {
    return {
      kernelBytes: 0,
      totalBytes: 0,
      ratio: 0,
      violations: ['Aucun module runtime src/**/*.ts détecté pour le calcul du ratio Micro-Noyau'],
    };
  }

  const ratio = kernelBytes / totalBytes;
  const violations: string[] = [];
  if (ratio >= maxRatio) {
    violations.push(
      `Plafond Micro-Noyau dépassé : src/kernel/ pèse ${(ratio * 100).toFixed(2)} % (${kernelBytes} o / ${totalBytes} o), plafond strict < ${(maxRatio * 100).toFixed(0)} %`
    );
  }

  return { kernelBytes, totalBytes, ratio, violations };
}

/**
 * Contrôle la conformité des guides et notices HTML autonomes (dossier `public/docs/`) :
 *   - `<!DOCTYPE html>` présent
 *   - 4 thèmes WCAG AA (`dark`, `light`, `forest`, `leger`) déclarés via `data-doc-theme`
 *   - bloc `@media print` présent
 *   - zéro ressource CDN externe (`http://` ou `https://` dans `<script src>` ou `<link href>`)
 *   - zéro attribut `style="..."` inline sur les balises HTML
 *   - zéro emoji corbeille `🗑️`
 *   - plafonds de poids (`< 10 Ko` pour les notices, `< 30 Ko` pour le mode d'emploi)
 */
export function validateStandaloneDocsHtml(docsHtmlMap: ReadonlyMap<string, string>): string[] {
  const violations: string[] = [];

  for (const [relPosix, content] of docsHtmlMap.entries()) {
    const withoutComments = content.replace(/<!--[\s\S]*?-->/g, '');
    const bytes = Buffer.byteLength(content, 'utf8');

    if (!/<!doctype\s+html>/i.test(withoutComments)) {
      violations.push(`Guide HTML autonome ${relPosix} sans déclaration <!DOCTYPE html>`);
    }

    for (const theme of REQUIRED_DOC_THEMES) {
      const themeRe = new RegExp(`data-doc-theme\\s*=\\s*["']${theme}["']`);
      if (!themeRe.test(withoutComments)) {
        violations.push(`Guide HTML autonome ${relPosix} : thème manquant data-doc-theme="${theme}"`);
      }
    }

    if (!/@media\s+print\b/i.test(withoutComments)) {
      violations.push(`Guide HTML autonome ${relPosix} : bloc @media print manquant`);
    }

    if (
      /<script\b[^>]*\bsrc\s*=\s*["']https?:\/\//i.test(withoutComments) ||
      /<link\b[^>]*\bhref\s*=\s*["']https?:\/\//i.test(withoutComments)
    ) {
      violations.push(`Guide HTML autonome ${relPosix} : dépendance CDN externe interdite`);
    }

    if (/<[a-zA-Z][^>]*\sstyle\s*=\s*["']/i.test(withoutComments)) {
      violations.push(`Guide HTML autonome ${relPosix} : attribut inline style="..." interdit`);
    }

    if (/\u{1F5D1}/u.test(content)) {
      violations.push(`Guide HTML autonome ${relPosix} : emoji corbeille 🗑️ interdit`);
    }

    if (relPosix.startsWith('public/docs/notices/') && bytes >= MAX_NOTICE_HTML_BYTES) {
      violations.push(
        `Notice HTML ${relPosix} dépasse 10 Ko (${bytes} o >= ${MAX_NOTICE_HTML_BYTES} o)`
      );
    }

    if (relPosix === 'public/docs/mode-d-emploi.html' && bytes >= MAX_MANUAL_HTML_BYTES) {
      violations.push(
        `Mode d'emploi HTML ${relPosix} dépasse 30 Ko (${bytes} o >= ${MAX_MANUAL_HTML_BYTES} o)`
      );
    }
  }

  return violations;
}

/**
 * `G-4` (volet doc) : vérifie la correspondance bidirectionnelle des numéros `Prompt X`
 * entre `PROMPTS_ACTIFS.md` (`## Prompt X`) et `PLANNING_PROMPTS_FREETIER.md` (`**Prompt X**` ou `## Prompt X`).
 */
export function validatePromptsPlanningSync(
  promptsContent: string,
  planningContent: string
): string[] {
  const promptsCleaned = stripFencedCodeBlocks(promptsContent);
  const planningCleaned = stripFencedCodeBlocks(planningContent);

  const activePrompts = new Set<string>();
  for (const m of promptsCleaned.matchAll(/^##\s+Prompt\s+(\d+)\b/gm)) {
    if (m[1]) activePrompts.add(m[1]);
  }

  const planningPrompts = new Set<string>();
  for (const m of planningCleaned.matchAll(/(?:^##\s+Prompt\s+|\*\*Prompt\s+)(\d+)\b/gm)) {
    if (m[1]) planningPrompts.add(m[1]);
  }

  const violations: string[] = [];
  for (const num of Array.from(activePrompts).sort((a, b) => Number(a) - Number(b))) {
    if (!planningPrompts.has(num)) {
      violations.push(
        `Désynchronisation PROMPTS_ACTIFS.md ↔ PLANNING_PROMPTS_FREETIER.md : "## Prompt ${num}" absent du planning (G-4)`
      );
    }
  }
  for (const num of Array.from(planningPrompts).sort((a, b) => Number(a) - Number(b))) {
    if (!activePrompts.has(num)) {
      violations.push(
        `Désynchronisation PLANNING_PROMPTS_FREETIER.md ↔ PROMPTS_ACTIFS.md : "Prompt ${num}" absent de PROMPTS_ACTIFS.md (G-4)`
      );
    }
  }
  return violations;
}

/**
 * `G-4` (volet scripts) : vérifie que tout `npm run <script>` cité dans `PROMPTS_ACTIFS.md`
 * existe dans `package.json`.
 */
export function validatePromptsNpmScripts(
  promptsContent: string,
  pkgJson: { scripts?: Record<string, string> }
): string[] {
  const knownScripts = new Set(Object.keys(pkgJson.scripts ?? {}));
  const citedScripts = new Set<string>();

  for (const m of promptsContent.matchAll(/\bnpm\s+run\s+([a-zA-Z0-9:_-]+)/g)) {
    const scriptName = m[1];
    if (scriptName) citedScripts.add(scriptName);
  }

  const violations: string[] = [];
  for (const scriptName of Array.from(citedScripts).sort()) {
    if (!knownScripts.has(scriptName)) {
      violations.push(
        `PROMPTS_ACTIFS.md référence un script absent de package.json : "npm run ${scriptName}" (G-4)`
      );
    }
  }
  return violations;
}

/**
 * Auto-tests synthétiques prouvant que chacun des 4 garde-fous détecte bien les violations réelles
 * et accepte les documents conformes.
 */
export function runDocGuardSelfTests(): void {
  // 1. Liens Markdown relatifs
  const existingFiles = new Set(['README.md', 'ARCHITECTURE_MAP.md', 'regles-evolutions/COCKPIT_PROJET.md']);
  const existsMock = (p: string) => existingFiles.has(p);

  const okLinks = validateMarkdownRelativeLinksContent(
    'regles-evolutions/TEST.md',
    [
      'Voir [la carte](../ARCHITECTURE_MAP.md#section) et [le cockpit](./COCKPIT_PROJET.md).',
      'Lien externe [site](https://example.com) et ancre locale [ici](#haut).',
      'Exemple ignoré dans code inline : `[cassé](./inexistant.md)`',
      '```md',
      '[exemple bloc](./fantome.md)',
      '```',
    ].join('\n'),
    existsMock
  );
  assert.deepEqual(okLinks, [], 'Doit accepter les liens relatifs valides, liens externes et exemples en bloc de code');

  const badLinks = validateMarkdownRelativeLinksContent(
    'regles-evolutions/TEST.md',
    'Voir [introuvable](./fichier-absent.md#sec) et [racine](/inconnu.md).',
    existsMock
  );
  assert.equal(badLinks.length, 2, 'Doit détecter les liens relatifs et racine-relatifs cassés');

  // 2. Synchronisation Table des matières <-> sections ## N.
  const okToc = validateMarkdownTocSync(
    'regles-evolutions/OK.md',
    [
      '# Titre',
      '## Table des matières',
      '- **1. Premier bloc** — description',
      '- **2. Second bloc** — description',
      '---',
      '## 1. Premier bloc',
      'Contenu 1.',
      '## 2. Second bloc',
      'Contenu 2.',
    ].join('\n')
  );
  assert.deepEqual(okToc, [], 'Doit valider une Table des matières parfaitement synchronisée');

  const badToc = validateMarkdownTocSync(
    'regles-evolutions/BAD.md',
    [
      '# Titre',
      '## Table des matières',
      '- **1. Premier bloc**',
      '- **3. Entrée fantôme**',
      '---',
      '## 1. Premier bloc',
      '## 2. Section oubliée',
    ].join('\n')
  );
  assert.equal(badToc.length, 2, 'Doit détecter une section oubliée et une entrée fantôme dans la Table des matières');

  // 3. Ratio Micro-Noyau < 15 %
  const okRatio = validateKernelSizeRatio(
    new Map([
      ['src/kernel/bus.ts', 'a'.repeat(100)],
      ['src/renderer/ui.ts', 'b'.repeat(900)],
    ]),
    0.15
  );
  assert.deepEqual(okRatio.violations, [], 'Doit valider un Micro-Noyau à 10 % (< 15 %)');

  const badRatio = validateKernelSizeRatio(
    new Map([
      ['src/kernel/bus.ts', 'a'.repeat(200)],
      ['src/renderer/ui.ts', 'b'.repeat(800)],
    ]),
    0.15
  );
  assert.equal(badRatio.violations.length, 1, 'Doit bloquer un Micro-Noyau >= 15 %');

  // 4. Guides HTML autonomes
  const validHtml = [
    '<!DOCTYPE html>',
    '<html lang="fr" data-doc-theme="dark">',
    '<head><style>',
    'html[data-doc-theme="dark"] {}',
    'html[data-doc-theme="light"] {}',
    'html[data-doc-theme="forest"] {}',
    'html[data-doc-theme="leger"] {}',
    '@media print { body { color: #000; } }',
    '</style></head>',
    '<body><p>Guide autonome conforme.</p></body></html>',
  ].join('\n');

  assert.deepEqual(
    validateStandaloneDocsHtml(new Map([['public/docs/notices/demo.html', validHtml]])),
    [],
    'Doit valider un guide HTML autonome respectant les 4 thèmes, @media print et zéro CDN/inline style'
  );

  const invalidHtml = [
    '<html lang="fr" data-doc-theme="dark">',
    '<head><link rel="stylesheet" href="https://cdn.example.com/a.css" /></head>',
    '<body><p style="color:red">Bad 🗑️</p></body></html>',
  ].join('\n');
  const htmlViolations = validateStandaloneDocsHtml(
    new Map([['public/docs/notices/bad.html', invalidHtml]])
  );
  assert.ok(
    htmlViolations.length >= 6,
    `Doit signaler DOCTYPE, 3 thèmes manquants, @media print, CDN, style inline et 🗑️ (reçu : ${htmlViolations.length})`
  );
}
