/**
 * @file scripts/syncVersion.ts
 * @description Outil interne autonome (zéro dépendance externe) de synchronisation et de contrôle
 * du numéro de version applicatif `APP_VERSION` de Cami le Carmalin (v2.0.0.0+).
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();

function getIdentityPath(rootDir: string = ROOT_DIR): string {
  const canonicalPath = 'src/appEntry.ts';
  if (!fs.existsSync(path.resolve(rootDir, canonicalPath))) {
    throw new Error(`Source canonique de version introuvable : ${canonicalPath}`);
  }
  return canonicalPath;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractCurrentAppVersion(rootDir: string = ROOT_DIR): string {
  const relPath = getIdentityPath(rootDir);
  const src = fs.readFileSync(path.resolve(rootDir, relPath), 'utf8');
  const match = src.match(/export\s+const\s+APP_VERSION\s*=\s*['"](\d+(?:\.\d+)+)['"]/);
  if (!match) {
    throw new Error(`Impossible d'extraire APP_VERSION depuis ${relPath}`);
  }
  return match[1];
}

export function computeIncrementedVersion(version: string): string {
  const parts = version.trim().split('.');
  if (parts.length < 2 || parts.some((p) => !/^\d+$/.test(p))) {
    throw new Error(`Format de version invalide pour incrémentation (+1) : "${version}"`);
  }
  const lastIdx = parts.length - 1;
  parts[lastIdx] = String(Number(parts[lastIdx]) + 1);
  return parts.join('.');
}

export function bumpWorkspaceVersion(
  rootDir: string = ROOT_DIR,
  explicitTargetVersion?: string
): {
  oldVersion: string;
  newVersion: string;
  updatedFiles: string[];
} {
  const oldVersion = extractCurrentAppVersion(rootDir);
  const cleanedTarget = explicitTargetVersion?.trim().replace(/^v/i, '');
  if (cleanedTarget !== undefined && !/^\d+(?:\.\d+)+$/.test(cleanedTarget)) {
    throw new Error(`Format de version cible invalide : "${explicitTargetVersion}"`);
  }
  const newVersion = cleanedTarget ?? computeIncrementedVersion(oldVersion);

  const oldLiteralRe = new RegExp(escapeRegExp(oldVersion), 'g');
  const updatedFiles: string[] = [];

  const recordIfUpdated = (relPath: string, next: string) => {
    const absPath = path.resolve(rootDir, relPath);
    if (!fs.existsSync(absPath)) return;
    const prev = fs.readFileSync(absPath, 'utf8');
    if (prev !== next) {
      fs.writeFileSync(absPath, next, 'utf8');
      updatedFiles.push(relPath);
    }
  };

  // 1. Source unique
  const idPath = getIdentityPath(rootDir);
  {
    const prev = fs.readFileSync(path.resolve(rootDir, idPath), 'utf8');
    const next = prev.replace(
      /export\s+const\s+APP_VERSION\s*=\s*['"]\d+(?:\.\d+)+['"]/,
      `export const APP_VERSION = '${newVersion}'`
    ).replace(oldLiteralRe, newVersion);
    recordIfUpdated(idPath, next);
  }

  // 2. index.html
  if (fs.existsSync(path.resolve(rootDir, 'index.html'))) {
    const prev = fs.readFileSync(path.resolve(rootDir, 'index.html'), 'utf8');
    const next = prev.replace(oldLiteralRe, newVersion);
    recordIfUpdated('index.html', next);
  }

  // 3. package.json
  if (fs.existsSync(path.resolve(rootDir, 'package.json'))) {
    const prev = fs.readFileSync(path.resolve(rootDir, 'package.json'), 'utf8');
    const next = prev.replace(
      /^(\s*"version"\s*:\s*")[^"]+(")/m,
      `$1${newVersion}$2`
    );
    recordIfUpdated('package.json', next);
  }

  // 4. metadata.json
  if (fs.existsSync(path.resolve(rootDir, 'metadata.json'))) {
    const prev = fs.readFileSync(path.resolve(rootDir, 'metadata.json'), 'utf8');
    const next = prev.replace(oldLiteralRe, newVersion);
    recordIfUpdated('metadata.json', next);
  }

  // 5. public/manifest.webmanifest
  if (fs.existsSync(path.resolve(rootDir, 'public/manifest.webmanifest'))) {
    const prev = fs.readFileSync(path.resolve(rootDir, 'public/manifest.webmanifest'), 'utf8');
    const next = prev.replace(oldLiteralRe, newVersion);
    recordIfUpdated('public/manifest.webmanifest', next);
  }

  // 6. src/data-engine/recordMappers.ts (constante de repli data-engine)
  if (fs.existsSync(path.resolve(rootDir, 'src/data-engine/recordMappers.ts'))) {
    const prev = fs.readFileSync(path.resolve(rootDir, 'src/data-engine/recordMappers.ts'), 'utf8');
    const next = prev.replace(
      /export\s+const\s+DEFAULT_FALLBACK_APP_VERSION\s*=\s*['"]\d+(?:\.\d+)+['"]/,
      `export const DEFAULT_FALLBACK_APP_VERSION = '${newVersion}'`
    );
    recordIfUpdated('src/data-engine/recordMappers.ts', next);
  }

  // 7. public/docs/mode-d-emploi.html (Guide de démarrage v2 autonome)
  if (fs.existsSync(path.resolve(rootDir, 'public/docs/mode-d-emploi.html'))) {
    const prev = fs.readFileSync(path.resolve(rootDir, 'public/docs/mode-d-emploi.html'), 'utf8');
    const next = prev.replace(oldLiteralRe, newVersion);
    recordIfUpdated('public/docs/mode-d-emploi.html', next);
  }

  return { oldVersion, newVersion, updatedFiles };
}

export function checkWorkspaceVersionConsistency(rootDir: string = ROOT_DIR): {
  version: string;
  errors: string[];
} {
  const errors: string[] = [];
  let version = '';
  try {
    version = extractCurrentAppVersion(rootDir);
  } catch (err) {
    return { version: '', errors: [(err as Error).message] };
  }

  // 1. Point d'entrée
  const idPath = getIdentityPath(rootDir);
  const idSrc = fs.readFileSync(path.resolve(rootDir, idPath), 'utf8');
  if (!idSrc.includes(`APP_VERSION = '${version}'`)) {
    errors.push(`${idPath} n'expose pas APP_VERSION = '${version}'.`);
  }

  // 2. vite.config.ts
  const viteSrc = fs.readFileSync(path.resolve(rootDir, 'vite.config.ts'), 'utf8');
  if (!viteSrc.includes('APP_VERSION')) {
    errors.push('vite.config.ts doit consommer APP_VERSION.');
  }

  // 3. package.json
  const pkg = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'package.json'), 'utf8')) as { version?: string };
  if (pkg.version !== version) {
    errors.push(`package.json version="${pkg.version}" != APP_VERSION="${version}"`);
  }

  // 4. metadata.json
  const meta = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'metadata.json'), 'utf8')) as {
    name?: string;
    description?: string;
  };
  if (meta.name !== 'Cami le Carmalin') {
    errors.push(`metadata.json "name" doit être strictement "Cami le Carmalin" (actuel : "${meta.name}").`);
  }
  if (!(meta.description || '').includes(`v${version}`)) {
    errors.push(`metadata.json "description" ne mentionne pas v${version}.`);
  }

  // 5. public/manifest.webmanifest
  const manifest = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'public/manifest.webmanifest'), 'utf8')) as {
    description?: string;
  };
  if (!(manifest.description || '').includes(`v${version}`)) {
    errors.push(`public/manifest.webmanifest "description" ne mentionne pas v${version}.`);
  }

  // 6. index.html
  const indexHtml = fs.readFileSync(path.resolve(rootDir, 'index.html'), 'utf8');
  if (!indexHtml.includes(`Version ${version}`) && !indexHtml.includes(`v${version}`)) {
    errors.push(`index.html n'affiche pas la version ${version}.`);
  }

  // 7. src/data-engine/recordMappers.ts (si présent)
  const mappersPath = path.resolve(rootDir, 'src/data-engine/recordMappers.ts');
  if (fs.existsSync(mappersPath)) {
    const mappersSrc = fs.readFileSync(mappersPath, 'utf8');
    if (!mappersSrc.includes(`DEFAULT_FALLBACK_APP_VERSION = '${version}'`)) {
      errors.push(`src/data-engine/recordMappers.ts n'expose pas DEFAULT_FALLBACK_APP_VERSION = '${version}'.`);
    }
  }

  // 8. public/docs/mode-d-emploi.html (si présent)
  const guidePath = path.resolve(rootDir, 'public/docs/mode-d-emploi.html');
  if (fs.existsSync(guidePath)) {
    const guideSrc = fs.readFileSync(guidePath, 'utf8');
    if (!guideSrc.includes(`v${version}`) || !guideSrc.includes(`Version ${version}`)) {
      errors.push(`public/docs/mode-d-emploi.html n'affiche pas la version ${version}.`);
    }
  }

  return { version, errors };
}

function main() {
  const rawArgs = process.argv.slice(2);
  const setIdx = rawArgs.indexOf('--set');
  const explicitTarget = setIdx !== -1 ? rawArgs[setIdx + 1] : undefined;
  if (setIdx !== -1 && !explicitTarget) {
    console.error('[ERREUR] Veuillez préciser une version après --set (ex. --set 2.0.0.0).');
    process.exit(1);
  }
  const args = new Set(rawArgs);
  const isBump = args.has('--bump') || Boolean(explicitTarget);
  const isCheck = args.has('--check') || !isBump;

  if (isBump) {
    const { oldVersion, newVersion, updatedFiles } = bumpWorkspaceVersion(
      ROOT_DIR,
      explicitTarget
    );
    console.log(`Version : v${oldVersion} -> v${newVersion} (${updatedFiles.length} fichiers synchronisés)`);
    for (const f of updatedFiles) {
      console.log(`  - ${f}`);
    }
  }

  if (isCheck || isBump) {
    const { version, errors } = checkWorkspaceVersionConsistency(ROOT_DIR);
    if (errors.length > 0) {
      console.error(`[ERREUR] Échec du contrôle de cohérence de version (v${version}) :`);
      for (const err of errors) {
        console.error(`  - ${err}`);
      }
      process.exit(1);
    }
    console.log(`[OK] Cohérence de version vérifiée avec succès : v${version}`);
  }
}

const isDirectCliExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(ROOT_DIR, 'scripts/syncVersion.ts');

if (isDirectCliExecution) {
  main();
}
