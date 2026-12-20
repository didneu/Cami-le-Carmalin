/**
 * @file src/__tests__/diagnosticAndSw.test.ts
 * @description Tests unitaires et d'intégration du rapport de diagnostic anonymisé
 *   (`src/data-engine/diagnosticReport.ts`), du tampon circulaire 20 erreurs, de l'évaluation
 *   du seuil Corbeille et de l'analyse statique du Service Worker PWA v2 (`public/sw.js`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CURRENT_DB_SCHEMA_VERSION, initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import {
  buildAnonymizedDiagnosticReport,
  computeTrashThresholdWarning,
  DIAG_ERRORS_KV_KEY,
  recordAnonymizedError,
} from '../data-engine/diagnosticReport.ts';
import { createDataWorkerController } from '../data-engine/data.worker.ts';
import { getDeviceKv, setDeviceKv } from '../data-engine/spacesRepository.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';
import type { AnonymizedErrorLogEntry } from '../contracts/workers.ts';

function createInitializedDriver(): NodeSqliteTestDriver {
  const driver = createNodeSqliteTestDriver(':memory:');
  initializeCanonicalDatabase(driver);
  return driver;
}

test('buildAnonymizedDiagnosticReport — 100 % anonymisé, zéro donnée personnelle et compteurs exacts', () => {
  const driver = createInitializedDriver();

  // 1. Peuplement avec des données sensibles fictives
  const secretTitle = 'Secret Medical Confidentiel';
  const secretEmail = 'alice.dupont@hopital-secret.fr';
  const secretCarnetName = 'Mon Carnet Privé Ultra Secret';
  const secretDiskPath = '/Users/alice/Documents/carmalin_vault/db.sqlite';

  // Insertion d'un carnet avec nom et métadonnées sensibles
  driver.exec(
    `INSERT INTO spaces (id, kind, name, template_id, payload_json, field_hlc_json, schema_version, hlc_updated, deleted_at)
     VALUES (?, 'carnet', ?, 'base', ?, '{}', 1, '2026-12-17T00:00:00.000Z-0000', NULL);`,
    ['0193cf3b-0000-7000-8000-000000000001', secretCarnetName, JSON.stringify({ email: secretEmail, path: secretDiskPath })]
  );

  // Insertion d'un record avec titre sensible
  driver.exec(
    `INSERT INTO records (id, owner_carnet_id, kind, rank_key, title, status_code, facets_json, created_at_ms, updated_at_ms, hlc_updated)
     VALUES (?, ?, 'element', 'a0', ?, 'active', '{}', 1700000000000, 1700000000000, '2026-12-17T00:00:00.000Z-0000');`,
    ['0193cf3b-0001-7000-8000-000000000002', '0193cf3b-0000-7000-8000-000000000001', secretTitle]
  );

  // Insertion d'un lien
  driver.exec(
    `INSERT INTO links (id, scope_carnet_id, source_id, target_id, relation_type, meta_json, schema_version, hlc_updated)
     VALUES (?, ?, ?, ?, 'reference', '{}', 1, '2026-12-17T00:00:00.000Z-0000');`,
    [
      '0193cf3b-0002-7000-8000-000000000003',
      '0193cf3b-0000-7000-8000-000000000001',
      '0193cf3b-0001-7000-8000-000000000002',
      '0193cf3b-0003-7000-8000-000000000004',
    ]
  );

  // Insertion d'un blob média
  driver.exec(
    `INSERT INTO media_blobs (id, sha256, media_kind, mime_type, byte_size, storage_state, hlc_updated)
     VALUES (?, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'image', 'image/jpeg', 2048, 'local_only', '2026-12-17T00:00:00.000Z-0000');`,
    ['0193cf3b-0004-7000-8000-000000000005']
  );

  // 2. Génération du rapport de diagnostic
  const report = buildAnonymizedDiagnosticReport(driver, {
    platformOs: 'Linux x86_64',
    browserEngine: 'Blink/Chrome',
    storageMode: 'opfs-sahpool',
    storagePersisted: true,
  });

  // 3. Sérialisation JSON et vérification d'étanchéité absolue (zéro donnée personnelle)
  const jsonReport = JSON.stringify(report);

  assert.equal(jsonReport.includes(secretTitle), false, 'Le titre sensible ne doit jamais apparaître');
  assert.equal(jsonReport.includes(secretEmail), false, "L'email ne doit jamais apparaître");
  assert.equal(jsonReport.includes(secretCarnetName), false, 'Le nom du Carnet ne doit jamais apparaître');
  assert.equal(jsonReport.includes(secretDiskPath), false, 'Le chemin disque ne doit jamais apparaître');
  assert.equal(jsonReport.includes('0193cf3b-0000-7000-8000-000000000001'), false, 'Les ID de Carnet ne doivent pas apparaître');

  // 4. Vérification des compteurs et métadonnées techniques
  assert.equal(report.appVersion, '2.0.0.0');
  assert.equal(report.dbSchemaVersion, CURRENT_DB_SCHEMA_VERSION);
  assert.equal(report.platformOs, 'Linux x86_64');
  assert.equal(report.browserEngine, 'Blink/Chrome');
  assert.equal(report.storageMode, 'opfs-sahpool');
  assert.equal(report.storagePersisted, true);
  assert.equal(report.quickCheckStatus, 'ok');
  assert.equal(report.counts.carnets, 1);
  assert.equal(report.counts.records, 1);
  assert.equal(report.counts.links, 1);
  assert.equal(report.counts.mediaBlobs, 1);
  assert.equal(report.quotaUsageBytes.mediaBytes, 2048);
  assert.ok(report.quotaUsageBytes.sqliteBytes >= 0);

  driver.close();
});

test('recordAnonymizedError — tampon circulaire strict de 20 erreurs et assainissement whitelist', () => {
  const driver = createInitializedDriver();

  // Insertion de 25 erreurs techniques consécutives
  for (let i = 1; i <= 25; i++) {
    recordAnonymizedError(
      driver,
      {
        code: `ERR_CODE_${String(i).padStart(2, '0')}`,
        source: 'data_worker',
        atMs: 1700000000000 + i * 1000,
      },
      1700000000000 + i * 1000
    );
  }

  const stored = getDeviceKv<AnonymizedErrorLogEntry[]>(driver, DIAG_ERRORS_KV_KEY);
  assert.ok(Array.isArray(stored));
  assert.equal(stored.length, 20, 'Le tampon circulaire doit contenir exactement 20 erreurs');

  // Les 5 premières doivent avoir été purgées (ERR_01 à ERR_05)
  assert.equal(stored[0].code, 'ERR_CODE_06');
  assert.equal(stored[19].code, 'ERR_CODE_25');

  // Test du filtrage sur code avec caractères invalides et troncature à 64 car.
  recordAnonymizedError(driver, {
    code: 'VERY_LONG_ERROR_CODE_WITH_FORBIDDEN_CHARS!@#$%^&*()_+EXCESSIVE_PADDING_CHARACTERS_TO_TRIGGER_TRUNCATION_AT_SIXTY_FOUR',
    source: 'window',
  });

  const afterLong = getDeviceKv<AnonymizedErrorLogEntry[]>(driver, DIAG_ERRORS_KV_KEY);
  assert.ok(Array.isArray(afterLong));
  assert.equal(afterLong.length, 20);

  const lastEntry = afterLong[afterLong.length - 1];
  assert.ok(lastEntry.code.length <= 64, `Le code d'erreur doit être tronqué à 64 car. (longueur : ${lastEntry.code.length})`);
  assert.equal(/^[A-Za-z0-9_]+$/.test(lastEntry.code), true, 'Le code d\'erreur assaini ne doit contenir que des lettres, chiffres et underscores');
  assert.equal(lastEntry.source, 'window');

  // Test source invalide -> repli sur data_worker
  recordAnonymizedError(driver, {
    code: 'TEST_FALLBACK_SOURCE',
    // @ts-expect-error test d'une valeur hors union
    source: 'untrusted_hack_source',
  });
  const afterFallback = getDeviceKv<AnonymizedErrorLogEntry[]>(driver, DIAG_ERRORS_KV_KEY);
  assert.ok(Array.isArray(afterFallback));
  assert.equal(afterFallback[afterFallback.length - 1].source, 'data_worker');

  driver.close();
});

test('computeTrashThresholdWarning — évaluation SQL < 1 ms sous et au-dessus des seuils (200 éléments / 50 Mo)', () => {
  const driver = createInitializedDriver();

  // État initial vide
  const emptyEval = computeTrashThresholdWarning(driver);
  assert.equal(emptyEval.warning, false);
  assert.equal(emptyEval.exceedsThreshold, false);
  assert.equal(emptyEval.totalItemsCount, 0);
  assert.equal(emptyEval.totalBytes, 0);

  // Cas 1 : 10 éléments en corbeille et 100 Ko de médias -> sous les seuils
  for (let i = 0; i < 10; i++) {
    driver.exec(
      `INSERT INTO records (id, kind, rank_key, title, status_code, facets_json, created_at_ms, updated_at_ms, hlc_updated)
       VALUES (?, 'element', 'a0', 'Trash item', 'supprime', '{}', 1700000000000, 1700000000000, '2026-12-17T00:00:00.000Z-0000');`,
      [`0193cf3b-0010-7000-8000-${String(i).padStart(12, '0')}`]
    );
  }
  driver.exec(
    `INSERT INTO media_blobs (id, sha256, media_kind, mime_type, byte_size, storage_state, hlc_updated)
     VALUES (?, 'sha-orphan-small', 'image', 'image/jpeg', 102400, 'orphan_pending_gc', '2026-12-17T00:00:00.000Z-0000');`,
    ['0193cf3b-0020-7000-8000-000000000001']
  );

  const underEval = computeTrashThresholdWarning(driver);
  assert.equal(underEval.warning, false, 'Doit rester sous les seuils');
  assert.equal(underEval.totalItemsCount, 11); // 10 records + 1 orphan media
  assert.equal(underEval.totalBytes, 102400);

  // Cas 2 : Dépassement du seuil en nombre d'éléments (>= 200)
  driver.transaction(() => {
    for (let i = 11; i <= 205; i++) {
      driver.exec(
        `INSERT INTO records (id, kind, rank_key, title, status_code, facets_json, created_at_ms, updated_at_ms, hlc_updated)
         VALUES (?, 'element', 'a0', 'Trash item bulk', 'supprime', '{}', 1700000000000, 1700000000000, '2026-12-17T00:00:00.000Z-0000');`,
        [`0193cf3b-0030-7000-8000-${String(i).padStart(12, '0')}`]
      );
    }
  });

  const countExceededEval = computeTrashThresholdWarning(driver);
  assert.equal(countExceededEval.warning, true, 'Doit déclencher warning quand >= 200 éléments en corbeille');
  assert.ok(countExceededEval.totalItemsCount >= 200);

  // Réinitialisation de la table records
  driver.exec("DELETE FROM records WHERE status_code = 'supprime';");
  const resetEval = computeTrashThresholdWarning(driver);
  assert.equal(resetEval.warning, false);

  // Cas 3 : Dépassement du seuil en volume binaire (>= 50 Mo via un média orphelin)
  const heavyMediaBytes = 55 * 1024 * 1024; // 55 Mo
  driver.exec(
    `INSERT INTO media_blobs (id, sha256, media_kind, mime_type, byte_size, storage_state, hlc_updated)
     VALUES (?, 'sha-orphan-heavy', 'video', 'video/mp4', ?, 'orphan_pending_gc', '2026-12-17T00:00:00.000Z-0000');`,
    ['0193cf3b-0040-7000-8000-000000000002', heavyMediaBytes]
  );

  const bytesExceededEval = computeTrashThresholdWarning(driver);
  assert.equal(bytesExceededEval.warning, true, 'Doit déclencher warning quand >= 50 Mo de médias orphelins');
  assert.ok(bytesExceededEval.totalBytes >= 50 * 1024 * 1024);

  driver.close();
});

test('public/sw.js — validation statique PWA v2 (cami-le-carmalin-v2-, zéro skipWaiting dans install, SW_PRECACHE_MANIFEST, zéro firebase)', () => {
  const rootDir = process.cwd();
  const swPath = path.join(rootDir, 'public', 'sw.js');
  assert.equal(fs.existsSync(swPath), true, 'public/sw.js doit exister');

  const swContent = fs.readFileSync(swPath, 'utf8');

  // 1. En-tête et préfixe de cache v2
  assert.equal(swContent.includes("CACHE_PREFIX = 'cami-le-carmalin-v2-'"), true, 'Doit utiliser CACHE_PREFIX cami-le-carmalin-v2-');
  assert.equal(swContent.includes("SW_APP_VERSION = '2.0.0.0'"), true, 'Doit être estampillé en v2.0.0.0');

  // 2. Déclaration du manifeste de précache
  assert.equal(
    /const\s+SW_PRECACHE_MANIFEST\s*=\s*\[\s*\]\s*;/.test(swContent),
    true,
    'Doit déclarer const SW_PRECACHE_MANIFEST = []; pour injection Vite'
  );

  // 3. Précache de SW_PRECACHE_MANIFEST dans install
  assert.equal(
    swContent.includes('SW_PRECACHE_MANIFEST.map'),
    true,
    'L\'événement install doit parcourir et précacher SW_PRECACHE_MANIFEST'
  );

  // 4. RETRAIT impératif de skipWaiting dans install
  const installBlockMatch = swContent.match(/self\.addEventListener\('install'[\s\S]*?\n\}\);/);
  assert.ok(installBlockMatch, "L'événement install doit être présent");
  assert.equal(
    installBlockMatch[0].includes('skipWaiting'),
    false,
    "self.skipWaiting() DOIT être strictement absent de l'événement install pour permettre l'état waiting"
  );

  // 5. Présence de SKIP_WAITING dans le message handler
  const messageBlockMatch = swContent.match(/self\.addEventListener\('message'[\s\S]*?\n\}\);/);
  assert.ok(messageBlockMatch, "L'événement message doit être présent");
  assert.equal(
    messageBlockMatch[0].includes("data.type === 'SKIP_WAITING'"),
    true,
    'L\'événement message doit traiter SKIP_WAITING pour activation contrôlée'
  );

  // 6. Nettoyage des anciens caches dans activate (y compris mes-agendas-autonomes-pwa-)
  assert.equal(
    swContent.includes('mes-agendas-autonomes-pwa-'),
    true,
    'activate doit nettoyer les anciens caches mes-agendas-autonomes-pwa-'
  );

  // 7. Absence totale de toute référence firebase
  assert.equal(
    /firebase/i.test(swContent),
    false,
    'public/sw.js ne doit comporter aucune référence à firebase'
  );

  // 8. P0.5 : warmUrlGraphIntoCache résout les URLs relatives par rapport à self.location.href (sous-dossier GitHub Pages)
  assert.equal(
    swContent.includes('warmUrlGraphIntoCache(cache, seedUrls, baseUrl,'),
    true,
    'warmUrlGraphIntoCache doit accepter un paramètre baseUrl explicite'
  );
  assert.equal(
    swContent.includes('self.location.href'),
    true,
    'public/sw.js doit passer self.location.href à warmUrlGraphIntoCache pour compatibilité sous-dossier'
  );
});

test('DataWorker — prise en charge RPC de get_diagnostic_report avec runtimeInfo (P1.1) et comptage meta_carnet (P1.8)', async () => {
  const driver = createInitializedDriver();

  // Insérer un carnet classique et un Carnet combiné (meta_carnet)
  driver.exec(
    `INSERT INTO spaces (id, kind, name, template_id, payload_json, field_hlc_json, schema_version, hlc_updated, deleted_at)
     VALUES ('0193cf3b-0050-7000-8000-000000000001', 'carnet', 'Carnet 1', NULL, '{}', '{}', 1, '1700000000000-0000-d', NULL),
            ('0193cf3b-0050-7000-8000-000000000002', 'meta_carnet', 'Combiné 1', NULL, '{}', '{}', 1, '1700000000001-0000-d', NULL);`
  );

  const controller = createDataWorkerController({
    openDriver: async () => driver as unknown as import('../data-engine/data.worker.ts').DataWorkerDriverLike,
    now: () => 1700000000000,
  });

  const initRes = await controller.handleRequest({ requestId: 'r_init', kind: 'init' });
  assert.equal(initRes.ok, true);

  const diagRes = await controller.handleRequest({
    requestId: 'r_diag',
    kind: 'get_diagnostic_report',
    runtimeInfo: { platformOs: 'Android', swState: 'active', storagePersisted: true },
  });
  assert.equal(diagRes.ok, true);
  if (diagRes.ok && diagRes.kind === 'get_diagnostic_report') {
    assert.equal(diagRes.report.appVersion, '2.0.0.0');
    assert.equal(diagRes.report.dbSchemaVersion, CURRENT_DB_SCHEMA_VERSION);
    assert.equal(diagRes.report.quickCheckStatus, 'ok');
    assert.equal(diagRes.report.platformOs, 'Android');
    assert.equal(diagRes.report.swState, 'active');
    assert.equal(diagRes.report.storagePersisted, true);
    assert.equal(diagRes.report.counts.carnets, 2, 'counts.carnets doit inclure carnet et meta_carnet (P1.8)');
    assert.ok(Array.isArray(diagRes.report.recentErrors));
  } else {
    assert.fail('La réponse RPC get_diagnostic_report doit être un succès');
  }

  driver.close();
});

