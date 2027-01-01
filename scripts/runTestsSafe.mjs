#!/usr/bin/env node
/**
 * @file scripts/runTestsSafe.mjs
 * @description Superviseur OS anti-gel pour la suite de tests Node (`tsx --test`) :
 *   - Isolation stricte fichier par fichier dans un groupe de processus dédié (`detached: true`) ;
 *   - Double garde Node (`--test-timeout` + `--test-force-exit`) contre promesses pendantes & handles ouverts ;
 *   - Double watchdog OS (`fileTimeoutMs` par fichier + `totalTimeoutMs` global) envoyant
 *     `SIGTERM` puis `SIGKILL` à tout l'arbre de processus + destruction des flux `stdout`/`stderr` ;
 *   - Diagnostic immédiat du fichier/test fautif avec code de sortie `124` (fail-fast sur timeout).
 *   0 dépendance externe — portable Linux / macOS / Windows.
 */

import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';

const DEFAULT_TEST_TIMEOUT_MS = 10_000;
const DEFAULT_FILE_TIMEOUT_MS = 20_000;
const DEFAULT_TOTAL_TIMEOUT_MS = 120_000;
const DEFAULT_IDLE_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const DEFAULT_KILL_GRACE_MS = 2_000;
const DEFAULT_CONCURRENCY = 3;
const MAX_CONCURRENCY = 8;
const MAX_RING_LINES = 20;

const require = createRequire(import.meta.url);

function resolveTsxCli() {
  try {
    return require.resolve('tsx/cli');
  } catch {
    return path.resolve(process.cwd(), 'node_modules/tsx/dist/cli.mjs');
  }
}

function parsePositiveInt(raw, fallback, flagName) {
  const n = Number.parseInt(String(raw), 10);
  if (!Number.isFinite(n) || n <= 0) {
    console.error(`[runTestsSafe] Valeur invalide pour ${flagName}: "${raw}" (repli: ${fallback})`);
    return fallback;
  }
  return n;
}

function parseNonNegativeInt(raw, fallback, flagName) {
  const n = Number.parseInt(String(raw), 10);
  if (!Number.isFinite(n) || n < 0) {
    console.error(`[runTestsSafe] Valeur invalide pour ${flagName}: "${raw}" (repli: ${fallback})`);
    return fallback;
  }
  return n;
}

function parseArgs(argv) {
  let testTimeoutMs = DEFAULT_TEST_TIMEOUT_MS;
  let fileTimeoutMs = DEFAULT_FILE_TIMEOUT_MS;
  let totalTimeoutMs = DEFAULT_TOTAL_TIMEOUT_MS;
  let idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS;
  let maxOutputBytes = DEFAULT_MAX_OUTPUT_BYTES;
  let killGraceMs = DEFAULT_KILL_GRACE_MS;
  let concurrency = DEFAULT_CONCURRENCY;
  let bailOnTimeout = true;
  let quiet = false;
  let reporter = 'spec';
  const forwardedArgs = [];
  const files = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--test-timeout=')) {
      testTimeoutMs = parsePositiveInt(arg.slice('--test-timeout='.length), DEFAULT_TEST_TIMEOUT_MS, '--test-timeout');
    } else if (arg.startsWith('--file-timeout=')) {
      fileTimeoutMs = parsePositiveInt(arg.slice('--file-timeout='.length), DEFAULT_FILE_TIMEOUT_MS, '--file-timeout');
    } else if (arg.startsWith('--total-timeout=')) {
      totalTimeoutMs = parsePositiveInt(arg.slice('--total-timeout='.length), DEFAULT_TOTAL_TIMEOUT_MS, '--total-timeout');
    } else if (arg.startsWith('--idle-timeout=')) {
      idleTimeoutMs = parseNonNegativeInt(arg.slice('--idle-timeout='.length), DEFAULT_IDLE_TIMEOUT_MS, '--idle-timeout');
    } else if (arg.startsWith('--max-output-bytes=')) {
      maxOutputBytes = parsePositiveInt(arg.slice('--max-output-bytes='.length), DEFAULT_MAX_OUTPUT_BYTES, '--max-output-bytes');
    } else if (arg.startsWith('--kill-grace=')) {
      killGraceMs = parsePositiveInt(arg.slice('--kill-grace='.length), DEFAULT_KILL_GRACE_MS, '--kill-grace');
    } else if (arg.startsWith('--concurrency=')) {
      const parsed = parsePositiveInt(arg.slice('--concurrency='.length), DEFAULT_CONCURRENCY, '--concurrency');
      concurrency = Math.min(MAX_CONCURRENCY, Math.max(1, parsed));
    } else if (arg === '--quiet' || arg === '-q') {
      quiet = true;
    } else if (arg === '--no-bail') {
      bailOnTimeout = false;
    } else if (arg.startsWith('--reporter=')) {
      reporter = arg.slice('--reporter='.length) || 'spec';
    } else if (arg.startsWith('--test-name-pattern=')) {
      forwardedArgs.push(arg);
    } else if (arg === '--test-name-pattern' && i + 1 < argv.length) {
      forwardedArgs.push(arg, argv[++i]);
    } else if (arg.startsWith('--')) {
      forwardedArgs.push(arg);
    } else if (arg.trim().length > 0) {
      files.push(arg);
    }
  }

  return {
    testTimeoutMs,
    fileTimeoutMs,
    totalTimeoutMs,
    idleTimeoutMs,
    maxOutputBytes,
    killGraceMs,
    concurrency,
    bailOnTimeout,
    quiet,
    reporter,
    forwardedArgs,
    files,
  };
}

function killProcessTree(child, signal) {
  if (!child || typeof child.pid !== 'number') return;
  const pid = child.pid;
  if (process.platform === 'win32') {
    if (signal === 'SIGKILL') {
      try {
        spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
      } catch {
        /* ignore */
      }
    }
    try {
      child.kill(signal);
    } catch {
      /* ignore */
    }
    return;
  }
  try {
    process.kill(-pid, signal);
  } catch {
    /* groupe déjà terminé */
  }
  try {
    child.kill(signal);
  } catch {
    /* processus déjà terminé */
  }
}

function parseSpecCounts(output) {
  const read = (label) => {
    const matches = [...output.matchAll(new RegExp(`ℹ\\s+${label}\\s+(\\d+)`, 'g'))];
    if (matches.length === 0) return 0;
    return Number.parseInt(matches[matches.length - 1][1], 10) || 0;
  };
  return {
    tests: read('tests'),
    pass: read('pass'),
    fail: read('fail'),
    cancelled: read('cancelled'),
  };
}

const activeChildren = new Set();
let totalTimer = null;

function cleanupActiveChildren(signal = 'SIGKILL') {
  for (const child of activeChildren) {
    killProcessTree(child, signal);
    child.stdout?.destroy();
    child.stderr?.destroy();
  }
  activeChildren.clear();
}

process.on('SIGINT', () => {
  cleanupActiveChildren('SIGKILL');
  process.exit(130);
});
process.on('SIGTERM', () => {
  cleanupActiveChildren('SIGKILL');
  process.exit(143);
});
process.on('exit', () => {
  cleanupActiveChildren('SIGKILL');
});

function runSingleFile(tsxCli, file, opts) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const args = [
      tsxCli,
      '--test',
      `--test-timeout=${opts.testTimeoutMs}`,
      '--test-force-exit',
      `--test-reporter=${opts.reporter}`,
      ...opts.forwardedArgs,
      file,
    ];

    const child = spawn(process.execPath, args, {
      cwd: process.cwd(),
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: '0' },
    });
    activeChildren.add(child);

    let fullOutput = '';
    let outputBytes = 0;
    const ringLines = [];
    let lastTestLine = '';
    let settled = false;
    let timedOut = false;
    let floodKilled = false;
    let idleTimedOut = false;
    let fileTimer = null;
    let idleTimer = null;
    let killTimer = null;

    const triggerGracefulKill = () => {
      if (killTimer || settled) return;
      killProcessTree(child, 'SIGTERM');
      killTimer = setTimeout(() => {
        killProcessTree(child, 'SIGKILL');
        child.stdout?.destroy();
        child.stderr?.destroy();
        finish(124, 'SIGKILL');
      }, opts.killGraceMs);
    };

    const resetIdleTimer = () => {
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      if (settled || opts.idleTimeoutMs <= 0 || opts.idleTimeoutMs >= opts.fileTimeoutMs) return;
      idleTimer = setTimeout(() => {
        if (settled || timedOut) return;
        idleTimedOut = true;
        timedOut = true;
        triggerGracefulKill();
      }, opts.idleTimeoutMs);
    };

    const pushChunk = (chunk) => {
      if (settled || floodKilled) return;
      const chunkBytes = typeof chunk === 'string' ? Buffer.byteLength(chunk, 'utf8') : chunk.byteLength;
      outputBytes += chunkBytes;
      if (outputBytes > opts.maxOutputBytes) {
        floodKilled = true;
        timedOut = true;
        killProcessTree(child, 'SIGKILL');
        child.stdout?.destroy();
        child.stderr?.destroy();
        finish(124, 'SIGKILL');
        return;
      }
      resetIdleTimer();
      const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      fullOutput += text;
      const lines = text.split(/\r?\n/);
      for (const raw of lines) {
        const trimmed = raw.trim();
        if (!trimmed) continue;
        ringLines.push(trimmed);
        if (ringLines.length > MAX_RING_LINES) ringLines.shift();
        if (/^(?:▶|✔|✖|-#|# Subtest:|not ok |ok )/.test(trimmed)) {
          lastTestLine = trimmed;
        }
      }
    };

    child.stdout?.on('data', pushChunk);
    child.stderr?.on('data', pushChunk);

    const finish = (code, signal) => {
      if (settled) return;
      settled = true;
      if (fileTimer) { clearTimeout(fileTimer); fileTimer = null; }
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
      if (killTimer) { clearTimeout(killTimer); killTimer = null; }
      activeChildren.delete(child);
      const durationMs = Date.now() - startedAt;
      resolve({
        file,
        code: timedOut ? 124 : (code ?? (signal ? 1 : 0)),
        signal: signal ?? null,
        timedOut,
        floodKilled,
        idleTimedOut,
        outputBytes,
        durationMs,
        fullOutput,
        ringLines,
        lastTestLine,
        counts: parseSpecCounts(fullOutput),
      });
    };

    fileTimer = setTimeout(() => {
      if (settled || timedOut) return;
      timedOut = true;
      triggerGracefulKill();
    }, opts.fileTimeoutMs);
    resetIdleTimer();

    child.once('error', (err) => {
      pushChunk(`\n[spawn error] ${err instanceof Error ? err.message : String(err)}\n`);
      finish(1, null);
    });
    child.once('close', (code, signal) => finish(code, signal));
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.files.length === 0) {
    console.error('[runTestsSafe] Usage: node scripts/runTestsSafe.mjs [--file-timeout=20000] [--total-timeout=120000] [--concurrency=3] [--quiet] <file1.test.ts> [...]');
    process.exit(2);
  }

  const tsxCli = resolveTsxCli();
  const suiteStart = Date.now();
  let completedFiles = 0;

  totalTimer = setTimeout(() => {
    cleanupActiveChildren('SIGKILL');
    console.error(
      `\n[runTestsSafe] TIMEOUT GLOBAL (${opts.totalTimeoutMs} ms) — arrêt forcé SIGKILL après ${completedFiles}/${opts.files.length} fichier(s).`
    );
    process.exit(124);
  }, opts.totalTimeoutMs);

  let totalTests = 0;
  let totalPass = 0;
  let totalFail = 0;
  const failedFiles = [];
  const timedOutFiles = [];
  let nextIndex = 0;
  let bailed = false;

  const handleFileResult = (file, res) => {
    completedFiles += 1;
    totalTests += res.counts.tests;
    totalPass += res.counts.pass;
    totalFail += res.counts.fail;

    if (res.timedOut) {
      timedOutFiles.push(file);
      const reasonTag = res.floodKilled
        ? `OUTPUT_FLOOD > ${opts.maxOutputBytes}o -> SIGKILL`
        : res.idleTimedOut
          ? `IDLE_TIMEOUT ${opts.idleTimeoutMs}ms -> SIGKILL`
          : `TIMEOUT ${opts.fileTimeoutMs}ms -> SIGKILL`;
      console.error(`\n[${reasonTag}] ${file} (${res.durationMs} ms)`);
      if (res.lastTestLine) {
        console.error(`  Dernier test repéré : ${res.lastTestLine}`);
      }
      if (res.ringLines.length > 0) {
        console.error('  Dernières lignes avant interruption :');
        for (const line of res.ringLines.slice(-10)) {
          console.error(`    | ${line}`);
        }
      }
      console.error(`  Commande d'isolation : node scripts/runTestsSafe.mjs --concurrency=1 --file-timeout=15000 ${file}\n`);
      if (opts.bailOnTimeout) {
        bailed = true;
        cleanupActiveChildren('SIGKILL');
      }
    } else if (res.code !== 0) {
      const isNodeTestTimeout = /test timed out after \d+ms/i.test(res.fullOutput);
      if (isNodeTestTimeout) timedOutFiles.push(file);
      else failedFiles.push(file);
      console.error(`\n[${isNodeTestTimeout ? 'TEST_TIMEOUT' : 'FAIL'} code=${res.code} ${res.durationMs}ms] ${file}`);
      if (isNodeTestTimeout && res.lastTestLine) {
        console.error(`  Dernier test repéré avant blocage : ${res.lastTestLine}`);
      }
      if (res.fullOutput.trim().length > 0) {
        console.error(res.fullOutput.trimEnd());
      }
      if (isNodeTestTimeout) {
        console.error(`  Commande d'isolation : node scripts/runTestsSafe.mjs --concurrency=1 --test-timeout=8000 --file-timeout=12000 ${file}\n`);
        if (opts.bailOnTimeout) {
          bailed = true;
          cleanupActiveChildren('SIGKILL');
        }
      } else {
        console.error('');
      }
    } else if (!opts.quiet) {
      const detail = res.counts.tests > 0 ? ` (${res.counts.pass}/${res.counts.tests})` : '';
      console.log(`[PASS ${String(res.durationMs).padStart(4)}ms] ${file}${detail}`);
    }
  };

  const workerCount = Math.min(opts.concurrency, opts.files.length);
  const runWorker = async () => {
    for (let step = 0; step < opts.files.length; step += 1) {
      if (bailed || nextIndex >= opts.files.length) break;
      const file = opts.files[nextIndex];
      nextIndex += 1;
      const res = await runSingleFile(tsxCli, file, opts);
      if (bailed && res.code === 0) break;
      handleFileResult(file, res);
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));

  if (totalTimer) { clearTimeout(totalTimer); totalTimer = null; }
  const totalMs = Date.now() - suiteStart;

  if (timedOutFiles.length > 0) {
    console.error(
      `[runTestsSafe] ÉCHEC PAR TIMEOUT (code 124) — ${timedOutFiles.length} fichier(s) gelé(s) : ${timedOutFiles.join(', ')} (${totalMs} ms)`
    );
    process.exit(124);
  }
  if (failedFiles.length > 0) {
    console.error(
      `[runTestsSafe] ÉCHEC — ${failedFiles.length} fichier(s) en erreur : ${failedFiles.join(', ')} · ${totalPass}/${totalTests} passés, ${totalFail} échec(s) (${totalMs} ms)`
    );
    process.exit(1);
  }

  console.log(
    `[runTestsSafe] OK — ${completedFiles}/${opts.files.length} fichier(s) · ${totalPass}/${totalTests} tests passés, 0 échec (${totalMs} ms)`
  );
  process.exit(0);
}

void main();
