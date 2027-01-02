#!/usr/bin/env node
/**
 * @file scripts/cleanWorkspace.mjs
 * @description Nettoyage sûr du workspace par liste blanche stricte (`--dry-run` par défaut, `--apply` pour supprimer) :
 *   - Supprime uniquement les sorties de build, caches, traces Playwright, journaux/tsbuildinfo racine
 *     et captures PNG temporaires `.aistudio/**\/.tempmediaStorage/*.png`.
 *   - Ne touche jamais à `node_modules`, `reference_historique_v1`, `src`, `regles-evolutions`,
 *     `scripts`, `public` (hors alerte lecture seule sur `public/assets/`), `.env.local` ni aux fichiers racine protégés.
 *   - Signale sans suppression tout fichier `> 500 Ko` dans `public/assets/` ou à la racine.
 *   0 dépendance externe — portable Linux / macOS / Windows.
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export const LARGE_FILE_ALERT_BYTES = 500 * 1024;

export const WHITELIST_ROOT_DIRS = Object.freeze([
  'dist',
  'dist_pret_a_heberger',
  '.vite',
  '.cache',
  'coverage',
  '.playwright-cli',
]);

export const WHITELIST_ROOT_FILE_SUFFIXES = Object.freeze([
  '.tsbuildinfo',
  '.log',
]);

export const PROTECTED_ROOT_ENTRIES = Object.freeze(
  new Set([
    'node_modules',
    'reference_historique_v1',
    'src',
    'regles-evolutions',
    'scripts',
    'public',
    '.github',
    '.git',
    '.env.local',
    '.env',
    '.env.example',
    '.gitignore',
    'package.json',
    'package-lock.json',
    'bun.lock',
    'index.html',
    'metadata.json',
    'vite.config.ts',
    'tsconfig.json',
    'tsconfig.worker.json',
    'ARCHITECTURE_MAP.md',
    'README.md',
  ])
);

function toPosix(relPath) {
  return relPath.split(path.sep).join('/');
}

function isInsideRoot(rootAbs, targetAbs) {
  const rel = path.relative(rootAbs, targetAbs);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} Ko`;
  }
  return `${bytes} o`;
}

function measureEntry(absPath) {
  let stat;
  try {
    stat = fs.lstatSync(absPath);
  } catch {
    return { bytes: 0, files: 0 };
  }
  if (stat.isSymbolicLink()) {
    return { bytes: 0, files: 0 };
  }
  if (stat.isFile()) {
    return { bytes: stat.size, files: 1 };
  }
  if (!stat.isDirectory()) {
    return { bytes: 0, files: 0 };
  }
  let totalBytes = 0;
  let totalFiles = 0;
  const entries = fs.readdirSync(absPath, { withFileTypes: true });
  for (const entry of entries) {
    const childAbs = path.join(absPath, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      const sub = measureEntry(childAbs);
      totalBytes += sub.bytes;
      totalFiles += sub.files;
    } else if (entry.isFile()) {
      try {
        totalBytes += fs.lstatSync(childAbs).size;
        totalFiles += 1;
      } catch {
        // Ignorer un fichier disparu entre-temps
      }
    }
  }
  return { bytes: totalBytes, files: totalFiles };
}

function collectAistudioTempPngs(rootAbs, currentAbs, results) {
  let entries;
  try {
    entries = fs.readdirSync(currentAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const childAbs = path.join(currentAbs, entry.name);
    if (!isInsideRoot(rootAbs, childAbs)) continue;

    if (entry.isDirectory()) {
      if (entry.name === '.tempmediaStorage') {
        let mediaEntries = [];
        try {
          mediaEntries = fs.readdirSync(childAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
        } catch {
          continue;
        }
        for (const mediaEntry of mediaEntries) {
          if (mediaEntry.isSymbolicLink() || !mediaEntry.isFile()) continue;
          if (!mediaEntry.name.toLowerCase().endsWith('.png')) continue;
          const pngAbs = path.join(childAbs, mediaEntry.name);
          if (!isInsideRoot(rootAbs, pngAbs)) continue;
          const stat = fs.lstatSync(pngAbs);
          results.push({
            kind: 'file',
            category: 'aistudio-temp-png',
            absPath: pngAbs,
            relPath: toPosix(path.relative(rootAbs, pngAbs)),
            bytes: stat.size,
            files: 1,
          });
        }
      } else {
        collectAistudioTempPngs(rootAbs, childAbs, results);
      }
    }
  }
}

function collectLargeFilesRecursive(rootAbs, dirAbs, thresholdBytes, alerts) {
  let entries;
  try {
    entries = fs.readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const childAbs = path.join(dirAbs, entry.name);
    if (!isInsideRoot(rootAbs, childAbs)) continue;
    if (entry.isDirectory()) {
      collectLargeFilesRecursive(rootAbs, childAbs, thresholdBytes, alerts);
    } else if (entry.isFile()) {
      try {
        const stat = fs.lstatSync(childAbs);
        if (stat.size > thresholdBytes) {
          alerts.push({
            relPath: toPosix(path.relative(rootAbs, childAbs)),
            bytes: stat.size,
            scope: 'public/assets',
          });
        }
      } catch {
        // Ignorer un fichier inaccessible
      }
    }
  }
}

/**
 * Vérifie strictement qu'un chemin relatif appartient à la liste blanche autorisée
 * et jamais aux emplacements protégés.
 */
export function isSafeWhitelistTarget(relPosix) {
  const normalized = toPosix(relPosix).replace(/^\.\//, '');
  if (!normalized || normalized.includes('..') || path.isAbsolute(normalized)) {
    return false;
  }
  const topSegment = normalized.split('/')[0];
  if (PROTECTED_ROOT_ENTRIES.has(topSegment)) {
    return false;
  }
  if (WHITELIST_ROOT_DIRS.includes(normalized)) {
    return true;
  }
  if (!normalized.includes('/') && WHITELIST_ROOT_FILE_SUFFIXES.some((suffix) => normalized.endsWith(suffix))) {
    return true;
  }
  if (/^\.aistudio\/(?:.+\/)?\.tempmediaStorage\/[^/]+\.png$/i.test(normalized)) {
    return true;
  }
  return false;
}

/**
 * Analyse le workspace en lecture seule et retourne les cibles de la liste blanche
 * ainsi que les alertes (> 500 Ko dans public/assets/ ou à la racine).
 */
export function scanWorkspaceCleanup(rootDir = process.cwd(), thresholdBytes = LARGE_FILE_ALERT_BYTES) {
  const rootAbs = path.resolve(rootDir);
  const targets = [];
  const alerts = [];

  const rootEntries = fs.readdirSync(rootAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of rootEntries) {
    if (entry.isSymbolicLink()) continue;
    const name = entry.name;
    const entryAbs = path.join(rootAbs, name);
    if (!isInsideRoot(rootAbs, entryAbs)) continue;

    if (entry.isFile()) {
      const stat = fs.lstatSync(entryAbs);
      const isWhitelistedRootFile =
        !PROTECTED_ROOT_ENTRIES.has(name) &&
        WHITELIST_ROOT_FILE_SUFFIXES.some((suffix) => name.endsWith(suffix));

      if (isWhitelistedRootFile) {
        targets.push({
          kind: 'file',
          category: 'root-temp-file',
          absPath: entryAbs,
          relPath: name,
          bytes: stat.size,
          files: 1,
        });
      } else if (stat.size > thresholdBytes) {
        alerts.push({
          relPath: name,
          bytes: stat.size,
          scope: 'root',
        });
      }
      continue;
    }

    if (entry.isDirectory()) {
      if (PROTECTED_ROOT_ENTRIES.has(name)) {
        continue;
      }
      if (WHITELIST_ROOT_DIRS.includes(name)) {
        const stats = measureEntry(entryAbs);
        targets.push({
          kind: 'dir',
          category: 'whitelist-dir',
          absPath: entryAbs,
          relPath: name,
          bytes: stats.bytes,
          files: stats.files,
        });
      } else if (name === '.aistudio') {
        collectAistudioTempPngs(rootAbs, entryAbs, targets);
      }
    }
  }

  const publicAssetsAbs = path.join(rootAbs, 'public', 'assets');
  if (fs.existsSync(publicAssetsAbs)) {
    const stat = fs.lstatSync(publicAssetsAbs);
    if (!stat.isSymbolicLink() && stat.isDirectory()) {
      collectLargeFilesRecursive(rootAbs, publicAssetsAbs, thresholdBytes, alerts);
    }
  }

  const totalBytes = targets.reduce((sum, item) => sum + item.bytes, 0);
  const totalFiles = targets.reduce((sum, item) => sum + item.files, 0);

  return {
    rootAbs,
    targets,
    alerts,
    totalBytes,
    totalFiles,
  };
}

/**
 * Exécute l'analyse (`apply = false`) ou le nettoyage effectif (`apply = true`)
 * avec double vérification de la liste blanche avant chaque suppression.
 */
export function runWorkspaceCleanup({ rootDir = process.cwd(), apply = false } = {}) {
  const report = scanWorkspaceCleanup(rootDir);
  const removed = [];

  if (apply) {
    for (const target of report.targets) {
      if (!isSafeWhitelistTarget(target.relPath) || !isInsideRoot(report.rootAbs, target.absPath)) {
        throw new Error(`[cleanWorkspace] Cible refusée hors liste blanche : ${target.relPath}`);
      }
      if (target.kind === 'dir') {
        fs.rmSync(target.absPath, { recursive: true, force: true });
      } else {
        fs.rmSync(target.absPath, { force: true });
      }
      removed.push(target);
    }
  }

  return {
    mode: apply ? 'apply' : 'dry-run',
    ...report,
    removed,
  };
}

function parseCliArgs(argv) {
  let dryRunFlag = false;
  let applyFlag = false;
  let helpFlag = false;

  for (const arg of argv) {
    if (arg === '--dry-run') {
      dryRunFlag = true;
    } else if (arg === '--apply') {
      applyFlag = true;
    } else if (arg === '--help' || arg === '-h') {
      helpFlag = true;
    } else {
      throw new Error(`Option inconnue : "${arg}". Utilisez --dry-run (défaut) ou --apply.`);
    }
  }

  if (dryRunFlag && applyFlag) {
    throw new Error('Options incompatibles : ne pas combiner --dry-run et --apply.');
  }

  return { apply: applyFlag, help: helpFlag };
}

function printReport(result) {
  const header =
    result.mode === 'apply'
      ? '[cleanWorkspace] MODE APPLY — Suppression liste blanche exécutée'
      : '[cleanWorkspace] MODE DRY-RUN — Simulation (aucune suppression)';
  console.log(header);

  if (result.targets.length === 0) {
    console.log('  OK : aucun fichier ou dossier temporaire à nettoyer.');
  } else {
    const verb = result.mode === 'apply' ? 'Supprimé' : 'À supprimer';
    for (const item of result.targets) {
      const suffix = item.kind === 'dir' ? `/ (${item.files} fichiers, ${formatBytes(item.bytes)})` : ` (${formatBytes(item.bytes)})`;
      console.log(`  - [${verb}] ${item.relPath}${suffix}`);
    }
    const summaryLabel = result.mode === 'apply' ? 'Total libéré' : 'Total libérable';
    console.log(`  ${summaryLabel} : ${formatBytes(result.totalBytes)} (${result.totalFiles} fichiers, ${result.targets.length} cible(s)).`);
  }

  if (result.alerts.length === 0) {
    console.log('  Alertes (> 500 Ko dans public/assets/ ou racine) : aucune.');
  } else {
    console.log('  ALERTES (> 500 Ko — NON SUPPRIMÉES, vérification manuelle requise) :');
    for (const alert of result.alerts) {
      console.log(`  ! [${alert.scope}] ${alert.relPath} (${formatBytes(alert.bytes)})`);
    }
  }
}

function runCli() {
  let parsed;
  try {
    parsed = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[cleanWorkspace] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }

  if (parsed.help) {
    console.log('Usage : node scripts/cleanWorkspace.mjs [--dry-run | --apply]');
    console.log('  --dry-run  (défaut) Liste les cibles sûres et alertes > 500 Ko sans rien supprimer.');
    console.log('  --apply    Supprime uniquement les cibles de la liste blanche stricte.');
    process.exit(0);
  }

  const result = runWorkspaceCleanup({ rootDir: process.cwd(), apply: parsed.apply });
  printReport(result);
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  runCli();
}
