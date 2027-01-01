/**
 * @file src/__tests__/contractsZeroRuntime.test.ts
 * @description Test automatisé garantissant l'invariant strict « src/contracts/ = 0 octet runtime » :
 *   1. Présence exhaustive des 10 fichiers canoniques du compartiment (`ARCHITECTURE_TECHNIQUE §10 & §12.2`).
 *   2. Contrôle statique : zéro enum, class, function, const, let, var, et zéro import sans type.
 *   3. Compilation esbuild de src/contracts/index.ts et aiPilot.ts produisant un bundle vide (0 instruction exécutable).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const EXPECTED_CONTRACT_FILES = [
  'aiPilot.ts',
  'commands.ts',
  'computeWorkers.ts',
  'core.ts',
  'entitlements.ts',
  'extensibility.ts',
  'index.ts',
  'plugins.ts',
  'shareAndEntities.ts',
  'store.ts',
  'workerQueries.ts',
  'workers.ts',
] as const;

function stripCommentsAndStrings(content: string): string {
  // 1. Suppression des commentaires multilignes /* ... */
  let cleaned = content.replace(/\/\*[\s\S]*?\*\//g, '');
  // 2. Suppression des commentaires mono-ligne // ...
  cleaned = cleaned.replace(/(^|[^:])\/\/.*$/gm, '$1');
  // 3. Remplacement des littéraux de chaînes ('...', "...", `...`) par des espaces neutres
  // pour éviter les faux positifs sur les littéraux de types (ex. 'supprime', 'lettre')
  cleaned = cleaned.replace(/'(?:[^'\\]|\\.)*'/g, "''");
  cleaned = cleaned.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  cleaned = cleaned.replace(/`(?:[^`\\]|\\.)*`/g, '``');
  return cleaned;
}

test('src/contracts/ — Les 12 fichiers attendus existent et composent le compartiment', () => {
  const contractsDir = path.join(process.cwd(), 'src/contracts');
  assert.ok(fs.existsSync(contractsDir), 'Le dossier src/contracts doit exister');

  const actualFiles = fs
    .readdirSync(contractsDir)
    .filter((name) => name.endsWith('.ts'))
    .sort();

  assert.deepEqual(
    actualFiles,
    [...EXPECTED_CONTRACT_FILES].sort(),
    `src/contracts/ doit contenir exactement les 12 fichiers prévus (trouvé : ${actualFiles.join(', ')})`
  );
});

test('src/contracts/ — Invariant 0 octet runtime (aucun enum, class, function, const, let, var, import sans type)', () => {
  const contractsDir = path.join(process.cwd(), 'src/contracts');
  const violations: string[] = [];

  for (const file of EXPECTED_CONTRACT_FILES) {
    const fullPath = path.join(contractsDir, file);
    const rawContent = fs.readFileSync(fullPath, 'utf8');
    const cleaned = stripCommentsAndStrings(rawContent);

    // Contrôle 1 : Mots-clés runtime déclaratifs interdits
    const forbiddenKeywords = ['enum', 'class', 'function', 'const', 'let', 'var'];
    for (const kw of forbiddenKeywords) {
      const regex = new RegExp(`\\b${kw}\\b`, 'g');
      if (regex.test(cleaned)) {
        violations.push(`Mot-clé runtime interdit "${kw}" détecté dans src/contracts/${file}`);
      }
    }

    // Contrôle 2 : Tout import doit impérativement comporter le mot-clé type
    // Détecte `import { ... }` ou `import ...` sans `type`
    const untypedImportRegex = /(?:^|\s)import\s+(?!type\b)(?:[\w*\s{},]+from\s+)?['"][^'"]+['"]/g;
    let importMatch: RegExpExecArray | null;
    while ((importMatch = untypedImportRegex.exec(cleaned)) !== null) {
      violations.push(`Import sans mot-clé "type" dans src/contracts/${file} : "${importMatch[0].trim()}"`);
    }

    // Contrôle 3 : Tout export doit être soit "export type", "export interface" ou "export type *"
    const untypedExportRegex = /(?:^|\s)export\s+(?!type\b|interface\b)(?:[a-zA-Z0-9_*{}]+)/g;
    let exportMatch: RegExpExecArray | null;
    while ((exportMatch = untypedExportRegex.exec(cleaned)) !== null) {
      violations.push(`Export non-type dans src/contracts/${file} : "${exportMatch[0].trim()}"`);
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Violations de l'invariant "0 octet runtime" dans src/contracts/ :\n${violations.join('\n')}`
  );
});

test('src/contracts/ — Compilation esbuild de tous les fichiers src/contracts/*.ts produit un bundle vide (0 octet runtime)', () => {
  for (const file of EXPECTED_CONTRACT_FILES) {
    const relEntry = `src/contracts/${file}`;
    const entryPath = path.join(process.cwd(), relEntry);
    assert.ok(fs.existsSync(entryPath), `${relEntry} doit exister`);

    const buildResult = esbuild.buildSync({
      entryPoints: [entryPath],
      bundle: true,
      format: 'esm',
      target: 'es2022',
      write: false,
      logLevel: 'silent',
    });

    assert.equal(buildResult.errors.length, 0, `La compilation esbuild de ${relEntry} doit réussir sans erreur`);
    assert.ok(buildResult.outputFiles.length > 0, `esbuild doit retourner au moins 1 fichier de sortie pour ${relEntry}`);

    const bundledOutput = buildResult.outputFiles[0].text.trim();
    assert.equal(
      bundledOutput,
      '',
      `Le bundle produit par esbuild pour ${relEntry} doit être strictement vide (0 octet runtime), trouvé :\n${bundledOutput}`
    );
  }
});

test('src/contracts/ — Zéro référence à une brique optionnelle (étanchéité Q17 / C1-17 / C2-14 / C3-15 / C4-18)', () => {
  const contractsDir = path.join(process.cwd(), 'src/contracts');
  const optionalBriqueIds = [
    'priorites',
    'durees',
    'categories',
    'recurrences',
    'planification-capacite',
    'planification_capacite',
    'acteurs',
    'ressources',
    'finances',
    'etats_personnalises',
    'checklists',
    'etiquettes',
    'listes_choix',
    'champs_libres',
  ];
  const pattern = new RegExp(`(?<![a-z0-9_])(?:${optionalBriqueIds.join('|')})(?![a-z0-9_-])`, 'gi');
  const violations: string[] = [];

  for (const file of EXPECTED_CONTRACT_FILES) {
    const rawContent = fs.readFileSync(path.join(contractsDir, file), 'utf8');
    const lines = rawContent.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (line.includes('src/briques/')) {
        violations.push(`Référence interdite vers src/briques/ dans src/contracts/${file}:${i + 1}`);
      }
      const match = line.match(pattern);
      if (match) {
        violations.push(
          `Référence interdite à une brique optionnelle (${match.join(', ')}) dans src/contracts/${file}:${i + 1}`
        );
      }
    }
  }

  assert.deepEqual(
    violations,
    [],
    `src/contracts/ ne doit nommer aucune brique optionnelle :\n${violations.join('\n')}`
  );
});

test('src/compute/moduleKeyUtils.ts — Constante canonique hideRecurrencesByDefault (C6-3) & garde prefillPrimaryDateOnCreate (Q10)', async () => {
  const {
    DEFAULT_HIDE_RECURRENCES_BY_DEFAULT,
    resolveHideRecurrencesByDefault,
    resolvePrefillPrimaryDateOnCreate,
  } = await import('../compute/moduleKeyUtils.ts');

  assert.equal(DEFAULT_HIDE_RECURRENCES_BY_DEFAULT, true);
  assert.equal(resolveHideRecurrencesByDefault(undefined), true);
  assert.equal(resolveHideRecurrencesByDefault(null), true);
  assert.equal(resolveHideRecurrencesByDefault(false), false);
  assert.equal(resolveHideRecurrencesByDefault(true), true);

  // Test négatif Q10 : sans flag explicite, prefillPrimaryDateOnCreate vaut strictement false
  assert.equal(resolvePrefillPrimaryDateOnCreate(undefined), false);
  assert.equal(resolvePrefillPrimaryDateOnCreate(null), false);
  assert.equal(resolvePrefillPrimaryDateOnCreate({}), false);
  assert.equal(resolvePrefillPrimaryDateOnCreate({ prefillPrimaryDateOnCreate: false }), false);
  assert.equal(resolvePrefillPrimaryDateOnCreate({ prefillPrimaryDateOnCreate: true }), true);
});
