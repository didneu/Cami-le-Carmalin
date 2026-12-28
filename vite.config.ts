import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { APP_VERSION } from './src/appEntry.ts';

const APP_REVISION_ID = `v${APP_VERSION}`;

let cachedRevisionStamp: {
  signature: string;
  stamp: { revisionId: string; buildHash: string; builtAtIso: string };
} | null = null;

function computeWorkspaceRevisionStamp(rootDir: string): {
  revisionId: string;
  buildHash: string;
  builtAtIso: string;
} {
  const trackedFiles: Array<{ absPath: string; relLabel: string; mtimeMs: number; size: number }> = [];
  let maxMtimeMs = 0;

  const collectFile = (absPath: string, relLabel: string) => {
    if (!fs.existsSync(absPath)) return;
    const stat = fs.statSync(absPath);
    if (!stat.isFile()) return;
    if (stat.mtimeMs > maxMtimeMs) {
      maxMtimeMs = stat.mtimeMs;
    }
    trackedFiles.push({ absPath, relLabel, mtimeMs: stat.mtimeMs, size: stat.size });
  };

  collectFile(path.resolve(rootDir, 'index.html'), 'index.html');
  const srcDir = path.resolve(rootDir, 'src');
  const walkSrcDir = (dirAbs: string, relPrefix: string) => {
    if (!fs.existsSync(dirAbs)) return;
    const entries = fs.readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(dirAbs, entry.name);
      const relLabel = `${relPrefix}/${entry.name}`;
      if (entry.isDirectory()) {
        walkSrcDir(fullPath, relLabel);
      } else if (
        entry.isFile() &&
        (entry.name.endsWith('.ts') ||
          entry.name.endsWith('.tsx') ||
          entry.name.endsWith('.css') ||
          entry.name.endsWith('.json')) &&
        !entry.name.endsWith('.test.ts')
      ) {
        collectFile(fullPath, relLabel);
      }
    }
  };
  walkSrcDir(srcDir, 'src');

  const publicDocsDir = path.resolve(rootDir, 'public', 'docs');
  const walkDocsDir = (dirAbs: string, relPrefix: string) => {
    if (!fs.existsSync(dirAbs)) return;
    const entries = fs.readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(dirAbs, entry.name);
      const relLabel = `${relPrefix}/${entry.name}`;
      if (entry.isDirectory()) {
        walkDocsDir(fullPath, relLabel);
      } else if (entry.isFile() && entry.name.endsWith('.html')) {
        collectFile(fullPath, relLabel);
      }
    }
  };
  walkDocsDir(publicDocsDir, 'public/docs');

  const publicIconAndManifestFiles = [
    'public/manifest.webmanifest',
    'public/icon.svg',
    'public/favicon.ico',
    'public/apple-touch-icon.png',
    'public/pwa-192x192.png',
    'public/pwa-512x512.png',
    'public/pwa-maskable-512x512.png',
  ];
  for (const relFile of publicIconAndManifestFiles) {
    collectFile(path.resolve(rootDir, relFile), relFile);
  }

  const signature = trackedFiles
    .map((f) => `${f.relLabel}:${Math.trunc(f.mtimeMs)}:${f.size}`)
    .join('|');
  if (cachedRevisionStamp && cachedRevisionStamp.signature === signature) {
    return cachedRevisionStamp.stamp;
  }

  const hash = crypto.createHash('sha256');
  for (const file of trackedFiles) {
    hash.update(file.relLabel);
    hash.update('\0');
    hash.update(fs.readFileSync(file.absPath));
    hash.update('\0');
  }

  const shortHex = hash.digest('hex').slice(0, 12);
  const builtAtIso = maxMtimeMs > 0 ? new Date(maxMtimeMs).toISOString() : new Date().toISOString();
  const stamp = {
    revisionId: APP_REVISION_ID,
    buildHash: shortHex,
    builtAtIso,
  };
  cachedRevisionStamp = { signature, stamp };
  return stamp;
}

function injectRevisionMetaTag(
  html: string,
  stamp: { revisionId: string; buildHash: string; builtAtIso: string }
): string {
  const metaTag = `<meta name="app-build-revision" content="${stamp.revisionId}" data-revision-hash="${stamp.buildHash}" data-built-at="${stamp.builtAtIso}" />`;
  const existingMetaRegex = /<meta[^>]*name=["']app-build-revision["'][^>]*>/i;
  if (existingMetaRegex.test(html)) {
    return html.replace(existingMetaRegex, metaTag);
  }
  return html.replace('<head>', `<head>\n  ${metaTag}`);
}

function injectIconCacheBusting(html: string, buildHash: string): string {
  const iconHrefs = ['./apple-touch-icon.png', './icon.svg', './favicon.ico'];
  let result = html;
  for (const href of iconHrefs) {
    const escaped = href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const attrRegex = new RegExp(`href=(["'])${escaped}(?:\\?v=[^"'\\s]*)?\\1`, 'gi');
    result = result.replace(attrRegex, `href=$1${href}?v=${buildHash}$1`);
  }
  return result;
}

/**
 * Plugin Vite autonome PWA hors-ligne : estampille la révision déterministe dans `index.html` et `sw.js`,
 * et produit `dist/` ainsi que `dist_pret_a_heberger/`.
 */
function pwaOfflineBuildPlugin(): Plugin {
  const rootDir = import.meta.dirname;
  return {
    name: 'cami-le-carmalin-pwa',
    enforce: 'post',
    transformIndexHtml(html) {
      const stamp = computeWorkspaceRevisionStamp(rootDir);
      return injectIconCacheBusting(injectRevisionMetaTag(html, stamp), stamp.buildHash);
    },
    configureServer(server) {
      let htmlProxyPrewarmPromise: Promise<void> | null = null;
      const ensureHtmlProxyWarmed = (): Promise<void> => {
        if (!htmlProxyPrewarmPromise) {
          htmlProxyPrewarmPromise = (async () => {
            try {
              const indexAbsPath = path.resolve(rootDir, 'index.html');
              if (fs.existsSync(indexAbsPath)) {
                const rawIndexHtml = fs.readFileSync(indexAbsPath, 'utf-8');
                await server.transformIndexHtml('/index.html', rawIndexHtml, '/index.html');
              }
            } catch {
              htmlProxyPrewarmPromise = null;
            }
          })();
        }
        return htmlProxyPrewarmPromise;
      };

      server.httpServer?.once('listening', () => {
        void ensureHtmlProxyWarmed();
      });

      server.middlewares.use((req, res, next) => {
        if (req.url && req.url.includes('&amp;')) {
          req.url = req.url.replace(/&amp;/gi, '&');
        }
        const rawUrl = req.url || '';
        const cleanUrl = rawUrl.split('?')[0];

        if (cleanUrl === '/sw.js') {
          const publicSwPath = path.resolve(rootDir, 'public', 'sw.js');
          if (fs.existsSync(publicSwPath)) {
            const stamp = computeWorkspaceRevisionStamp(rootDir);
            const rawSw = fs.readFileSync(publicSwPath, 'utf-8');
            const stampedSw = rawSw
              .replace(
                /const\s+SW_APP_VERSION\s*=\s*['"][^'"]+['"]\s*;/,
                `const SW_APP_VERSION = '${APP_VERSION}';`
              )
              .replace(
                /const\s+SW_BUILD_REVISION\s*=\s*['"][^'"]+['"]\s*;/,
                `const SW_BUILD_REVISION = '${stamp.buildHash}';`
              );
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.end(stampedSw);
            return;
          }
        }

        if (rawUrl.includes('html-proxy')) {
          void ensureHtmlProxyWarmed().then(
            () => next(),
            () => next()
          );
          return;
        }

        next();
      });
    },
    closeBundle() {
      const distDir = path.resolve(rootDir, 'dist');
      if (!fs.existsSync(distDir)) return;

      const allowedDistEntries = new Set([
        'index.html',
        'assets',
        'docs',
        'sw.js',
        'manifest.webmanifest',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-maskable-512x512.png',
        'apple-touch-icon.png',
        'favicon.ico',
        'icon.svg',
        'cami-config.json',
        'storage_bridge.php',
        '.htaccess',
      ]);

      const distLocalSourceArchive = path.join(distDir, 'assets', 'aistudio');
      if (fs.existsSync(distLocalSourceArchive)) {
        fs.rmSync(distLocalSourceArchive, { recursive: true, force: true });
      }

      for (const entry of fs.readdirSync(distDir)) {
        if (!allowedDistEntries.has(entry)) {
          fs.rmSync(path.join(distDir, entry), { recursive: true, force: true });
        }
      }

      const collectDistAssets = (dirAbs: string, relPrefix: string): string[] => {
        if (!fs.existsSync(dirAbs)) return [];
        const collected: string[] = [];
        const entries = fs.readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
        for (const entry of entries) {
          const fullPath = path.join(dirAbs, entry.name);
          const relPosix = `${relPrefix}/${entry.name}`;
          if (entry.isDirectory()) {
            collected.push(...collectDistAssets(fullPath, relPosix));
          } else if (entry.isFile()) {
            collected.push(relPosix);
          }
        }
        return collected;
      };

      const precacheDocs = collectDistAssets(path.join(distDir, 'docs'), './docs').filter((p) =>
        p.endsWith('.html')
      );
      const precacheAssets = Array.from(
        new Set([
          ...collectDistAssets(path.join(distDir, 'assets'), './assets'),
          ...precacheDocs,
        ])
      ).sort((a, b) => a.localeCompare(b));

      const distSwPath = path.join(distDir, 'sw.js');
      if (fs.existsSync(distSwPath)) {
        const stamp = computeWorkspaceRevisionStamp(rootDir);
        const rawSw = fs.readFileSync(distSwPath, 'utf-8');
        const serializedManifest = JSON.stringify(precacheAssets);
        const stampedSw = rawSw
          .replace(
            /const\s+SW_APP_VERSION\s*=\s*['"][^'"]+['"]\s*;/,
            () => `const SW_APP_VERSION = '${APP_VERSION}';`
          )
          .replace(
            /const\s+SW_BUILD_REVISION\s*=\s*['"][^'"]+['"]\s*;/,
            () => `const SW_BUILD_REVISION = '${stamp.buildHash}';`
          )
          .replace(
            /const\s+SW_PRECACHE_MANIFEST\s*=\s*\[\s*\]\s*;/,
            () => `const SW_PRECACHE_MANIFEST = ${serializedManifest};`
          );
        fs.writeFileSync(distSwPath, stampedSw, 'utf-8');
      }

      const htaccessContent = [
        '# Configuration Apache / LiteSpeed — Cami le Carmalin',
        'AddDefaultCharset UTF-8',
        'DirectoryIndex index.html',
        '',
        '<IfModule mod_mime.c>',
        '  AddType application/manifest+json .webmanifest',
        '  AddType application/javascript .js',
        '  AddType application/wasm .wasm',
        '  AddType text/css .css',
        '  AddType image/svg+xml .svg',
        '  AddType image/x-icon .ico',
        '</IfModule>',
        '',
        '<IfModule mod_deflate.c>',
        '  AddOutputFilterByType DEFLATE text/html text/plain text/css application/javascript application/json application/manifest+json application/wasm image/svg+xml',
        '</IfModule>',
        '',
      ].join('\n');
      fs.writeFileSync(path.join(distDir, '.htaccess'), htaccessContent, 'utf-8');

      // Miroir dans dist_pret_a_heberger/
      const hostReadyDir = path.resolve(rootDir, 'dist_pret_a_heberger');
      fs.rmSync(hostReadyDir, { recursive: true, force: true });
      fs.mkdirSync(hostReadyDir, { recursive: true });
      for (const entryName of allowedDistEntries) {
        const srcEntry = path.join(distDir, entryName);
        if (fs.existsSync(srcEntry)) {
          fs.cpSync(srcEntry, path.join(hostReadyDir, entryName), { recursive: true });
        }
      }
    },
  };
}

/**
 * En mode serveur de développement Vite (`apply: 'serve'`), Vite sert les fichiers `.json`
 * importés dynamiquement comme modules JS (`?import`, MIME `text/javascript`) sans retirer
 * l'attribut `{ with: { type: 'json' } }`, ce qui déclenche un rejet MIME strict côté Chromium.
 * Ce plugin retire uniquement cet attribut en `serve`, en le préservant intact pour `vite build` et Node `tsx`.
 */
function devJsonDynamicImportPlugin(): Plugin {
  return {
    name: 'cami-dev-json-dynamic-import',
    apply: 'serve',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('.ts') || !code.includes('.json') || !code.includes('with:')) {
        return null;
      }
      const next = code.replace(
        /import\(\s*(['"][^'"]+\.json['"])\s*,\s*\{\s*with\s*:\s*\{\s*type\s*:\s*['"]json['"]\s*\}\s*\}\s*\)/g,
        'import($1)'
      );
      return next === code ? null : { code: next, map: null };
    },
  };
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [devJsonDynamicImportPlugin(), pwaOfflineBuildPlugin()],
    worker: {
      format: 'es' as const,
    },
    optimizeDeps: {
      entries: [],
      exclude: ['reference_historique_v1', '@sqlite.org/sqlite-wasm'],
    },
    build: {
      target: 'es2022',
      minify: 'esbuild' as const,
      cssMinify: true,
      cssCodeSplit: true,
      modulePreload: false,
      rollupOptions: {
        external: [/reference_historique_v1/],
        output: {
          format: 'es' as const,
        },
      },
    },
    resolve: {
      alias: [
        { find: '@', replacement: path.resolve(import.meta.dirname, '.') },
      ],
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true as const,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: {
        ignored: ['**/reference_historique_v1/**', '**/dist/**', '**/dist_pret_a_heberger/**'],
      },
    },
    preview: {
      port: Number(process.env.PORT) || 3000,
      host: '0.0.0.0',
      allowedHosts: true as const,
    },
  };
});
