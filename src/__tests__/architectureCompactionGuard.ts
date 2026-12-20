/**
 * @file src/__tests__/architectureCompactionGuard.ts
 * @description Détecteur mécanique anti-compaction de code (Option 1A — cliquet progressif).
 *   Empêche toute minification manuelle (plusieurs instructions par ligne, lignes de code
 *   excessivement longues ou modules > 26 Ko) sur l'ensemble des nouveaux modules et des
 *   modules propres, tout en verrouillant en mode cliquet la dette connue héritée de l'Étape 3.
 */

export interface CompactionCap {
  readonly maxMultiStmtLines: number;
  readonly maxOverlongLines: number;
  readonly maxBytes: number;
}

export interface CompactionMetrics {
  readonly bytes: number;
  readonly multiStmtLines: readonly number[];
  readonly overlongLines: readonly number[];
}

export const DEFAULT_MODULE_MAX_BYTES = 26_624;
export const OVERLONG_CODE_LINE_LIMIT = 180;

/** Fichiers de données vectorielles SVG statiques exemptés du contrôle de longueur/volume. */
export const STATIC_DATA_COMPACTION_EXEMPT: ReadonlySet<string> = new Set([
  'src/theme/clay3dSymbols.ts',
  'src/theme/icons.ts',
]);

/**
 * Liste d'exception temporaire plafonnée (Option 1A — dette connue Étape 3).
 * Interdit toute aggravation ; chaque fichier aéré/scindé devra voir son plafond abaissé ou retiré.
 * Tout module absent de cette table est strictement soumis à :
 *   { maxMultiStmtLines: 0, maxOverlongLines: 0, maxBytes: 26_624 }.
 */
export const LEGACY_STAGE3_COMPACTION_CAPS: Readonly<Record<string, CompactionCap>> = {
  'src/appEntry.ts': { maxMultiStmtLines: 19, maxOverlongLines: 12, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/compute/zipEngine.ts': { maxMultiStmtLines: 4, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/contracts/extensibility.ts': { maxMultiStmtLines: 2, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/contracts/workers.ts': { maxMultiStmtLines: 12, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/data-engine/backupZipExporter.ts': { maxMultiStmtLines: 13, maxOverlongLines: 2, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/data-engine/backupZipImporter.ts': { maxMultiStmtLines: 29, maxOverlongLines: 4, maxBytes: 31_700 },
  'src/data-engine/opfsSahpoolDriver.ts': { maxMultiStmtLines: 1, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/kernel/commandBus.ts': { maxMultiStmtLines: 22, maxOverlongLines: 7, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/kernel/commandBusHelpers.ts': { maxMultiStmtLines: 1, maxOverlongLines: 1, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/kernel/crashGuard.ts': { maxMultiStmtLines: 1, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/kernel/pwaAndTabsController.ts': { maxMultiStmtLines: 17, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/kernel/queryAndUiBus.ts': { maxMultiStmtLines: 1, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/kernel/userContext.ts': { maxMultiStmtLines: 1, maxOverlongLines: 1, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/renderer/shellBackupHelpers.ts': { maxMultiStmtLines: 15, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/renderer/shellModalsBridge.ts': { maxMultiStmtLines: 14, maxOverlongLines: 8, maxBytes: 32_850 },
  'src/renderer/universalRenderer.ts': { maxMultiStmtLines: 68, maxOverlongLines: 11, maxBytes: 38_000 },
  'src/renderer/workspaceViewBuilder.ts': { maxMultiStmtLines: 6, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/ui-kit/actionBar.ts': { maxMultiStmtLines: 7, maxOverlongLines: 2, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/ui-kit/bannersAndOpfsScreens.ts': { maxMultiStmtLines: 5, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/ui-kit/field.ts': { maxMultiStmtLines: 15, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/ui-kit/headerOptionM1.ts': { maxMultiStmtLines: 32, maxOverlongLines: 2, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/ui-kit/modalStack.ts': { maxMultiStmtLines: 3, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/ui-kit/modalsCarnetAndShared.ts': { maxMultiStmtLines: 78, maxOverlongLines: 12, maxBytes: 33_600 },
  'src/ui-kit/modalsGlobalAndDevice.ts': { maxMultiStmtLines: 28, maxOverlongLines: 8, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/ui-kit/notifications.ts': { maxMultiStmtLines: 11, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/ui-kit/progressFeedback.ts': { maxMultiStmtLines: 12, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
  'src/ui-kit/zoomPanelAndPinch.ts': { maxMultiStmtLines: 3, maxOverlongLines: 0, maxBytes: DEFAULT_MODULE_MAX_BYTES },
};

/**
 * Remplace le contenu des commentaires et des chaînes/templates par des espaces
 * en préservant strictement les sauts de ligne (correspondance 1:1 des numéros de ligne).
 */
export function maskCommentsAndLiteralsPreserveLines(source: string): string {
  let out = '';
  let i = 0;
  const n = source.length;

  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];

    if (ch === '/' && next === '/') {
      while (i < n && source[i] !== '\n') {
        out += ' ';
        i += 1;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        out += source[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }

    if (ch === '\'' || ch === '"' || ch === '`') {
      const quote = ch;
      out += quote;
      i += 1;
      while (i < n) {
        if (source[i] === '\\') {
          out += '  ';
          i += 2;
          continue;
        }
        if (source[i] === quote) {
          out += quote;
          i += 1;
          break;
        }
        out += source[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

/**
 * Détermine si une ligne masquée tasse plusieurs instructions exécutables ou plusieurs
 * membres d'interface/type sur une même ligne, sans faux positif sur `for (...)` ni sur
 * les types objets inline courts (`as { a: string; b: number }`).
 */
export function isCompactedMultiStatementLine(maskedLine: string): boolean {
  const trimmed = maskedLine.trim();
  if (!trimmed) return false;

  const cleaned = trimmed.replace(/\bfor\s*\([^)]*\)/g, 'for ()');
  const totalSemis = (cleaned.match(/;/g) || []).length;
  if (totalSemis < 2) return false;

  let depth = 0;
  let topLevelSemis = 0;
  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth = Math.max(0, depth - 1);
    } else if (ch === ';' && depth === 0) {
      topLevelSemis += 1;
    }
  }
  if (topLevelSemis >= 2) return true;

  const insideBlocks = cleaned.match(/\{([^{}]+)\}/g) || [];
  for (const block of insideBlocks) {
    const inner = block.slice(1, -1);
    const innerSemis = (inner.match(/;/g) || []).length;
    if (innerSemis === 0) continue;

    const hasExec =
      /\b(?:return|throw|break|continue|const|let|var|if|for|while|delete|await)\b|\+=|-=|\*=|\+\+|--|[^=!<>]=[^=>]|\w\s*\(/.test(
        inner
      );
    const looksLikeTypeLiteral =
      /^\s*(?:readonly\s+)?[A-Za-z_$][\w$]*\??\s*:/.test(inner) &&
      !/\b(?:return|throw|const|let|var|if|for|while|await)\b/.test(inner);

    if (hasExec && !looksLikeTypeLiteral) {
      const statements = inner
        .split(';')
        .map((part) => part.trim())
        .filter((part) => part.length > 0);
      if (statements.length >= 2) return true;
    }

    if (looksLikeTypeLiteral && innerSemis >= 3) {
      return true;
    }
  }

  return false;
}

export function measureModuleCompaction(content: string): CompactionMetrics {
  const masked = maskCommentsAndLiteralsPreserveLines(content);
  const rawLines = content.split('\n');
  const maskedLines = masked.split('\n');
  const multiStmtLines: number[] = [];
  const overlongLines: number[] = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const raw = rawLines[i];
    const maskedLine = maskedLines[i] || '';
    const trimmedMasked = maskedLine.trim();
    if (!trimmedMasked) continue;

    if (isCompactedMultiStatementLine(maskedLine)) {
      multiStmtLines.push(i + 1);
    }

    const isImportOrExport = /^(?:import|export)\b.*\bfrom\s+['"]/.test(trimmedMasked);
    const literalSpan = raw.length - maskedLine.replace(/['"`]\s+['"`]/g, '""').length;
    if (raw.length > OVERLONG_CODE_LINE_LIMIT && !isImportOrExport && literalSpan < 60) {
      overlongLines.push(i + 1);
    }
  }

  return {
    bytes: Buffer.byteLength(content, 'utf8'),
    multiStmtLines,
    overlongLines,
  };
}

export function detectCodeCompaction(
  relPosix: string,
  content: string,
  legacyCaps: Readonly<Record<string, CompactionCap>> = LEGACY_STAGE3_COMPACTION_CAPS
): string[] {
  if (STATIC_DATA_COMPACTION_EXEMPT.has(relPosix)) return [];

  const cap: CompactionCap = legacyCaps[relPosix] ?? {
    maxMultiStmtLines: 0,
    maxOverlongLines: 0,
    maxBytes: DEFAULT_MODULE_MAX_BYTES,
  };
  const metrics = measureModuleCompaction(content);
  const violations: string[] = [];

  if (metrics.multiStmtLines.length > cap.maxMultiStmtLines) {
    const sample = metrics.multiStmtLines.slice(0, 6).join(', ');
    violations.push(
      `Compaction interdite dans ${relPosix} : ${metrics.multiStmtLines.length} ligne(s) multi-instructions/multi-champs (plafond ${cap.maxMultiStmtLines}, ex. l.${sample}) — aérer le code ou scinder en sous-module frère`
    );
  }

  if (metrics.overlongLines.length > cap.maxOverlongLines) {
    const sample = metrics.overlongLines.slice(0, 6).join(', ');
    violations.push(
      `Lignes de code surchargées (> ${OVERLONG_CODE_LINE_LIMIT} car.) dans ${relPosix} : ${metrics.overlongLines.length} (plafond ${cap.maxOverlongLines}, ex. l.${sample}) — aérer ou scinder en sous-module frère`
    );
  }

  if (metrics.bytes > cap.maxBytes) {
    violations.push(
      `Volume excessif dans ${relPosix} : ${metrics.bytes} octets (plafond ${cap.maxBytes} octets) — scinder en sous-module frère au lieu de compacter`
    );
  }

  return violations;
}
