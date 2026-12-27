/**
 * @file src/__tests__/deltaSyncAndSaf.test.ts
 * @description Suite hors-ligne complète Option 1 (Lot `4.1d.3`) sur `node:sqlite` réel +
 *   `nativeZipCodec` : couture bi-appareils `DeltaSync` via `SafLocalSyncTransport(MockSafFs)`,
 *   6 familles Android SAF (`REGLES_CONCEPTION_DEV.md §5.1`), compaction `.pack` (`500` ops /
 *   `512 Ko`), garde `> 180` j, conflit texte long `Option B`, report `vault_scope` verrouillé,
 *   tests négatifs (`ETag` `412`/`409`, `AbortSignal`, `PowerAndSyncGovernor`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProgressEvent } from '../contracts/commands.ts';
import type { SyncJournalEntry } from '../contracts/store.ts';
import { createHlcClock, formatHlc } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { bytesToUtf8, nativeZipCodec, utf8ToBytes } from '../compute/zipEngine.ts';
import {
  COMPACTION_MIN_BYTES,
  COMPACTION_MIN_OPS,
  DELTA_SYNC_ACTIVE_PACK_PATH,
  DELTA_SYNC_MANIFEST_PATH,
  MAX_SYNC_ETAG_RETRIES,
  SYNC_DEFERRED_VAULT_OPS_KV_KEY,
  SyncTransportError,
  buildDeviceDeltaPath,
} from '../data-engine/deltaSyncTypes.ts';
import {
  applyRemoteSyncOps,
  parseDeltaJsonlOps,
  readDeltaSyncCursor,
  runDeltaSyncCycle,
  writeDeltaSyncCursor,
} from '../data-engine/deltaSyncEngine.ts';
import { handleSyncImportPack } from '../data-engine/deltaSyncRpcHandlers.ts';
import {
  DeltaPackIntegrityError,
  exportDeltaSnapshotPack,
  importDeltaSnapshotPack,
  needsFullPackReconciliation,
} from '../data-engine/deltaSyncSnapshotHelpers.ts';
import { DEFAULT_CONFLICT_SEPARATOR } from '../data-engine/hlcFieldMerger.ts';
import {
  ADAPTIVE_SYNC_BACKOFF_STEPS_MS,
  LOW_POWER_INTERVAL_MULTIPLIER,
  PowerAndSyncGovernor,
  type PowerBatteryManagerLike,
  type PowerGovernorHostAdapter,
} from '../data-engine/powerGovernor.ts';
import {
  deleteRecordTombstone,
  getRecordById,
  purgeBriqueFacetZeroTrace,
  upsertRecord,
} from '../data-engine/recordsRepository.ts';
import {
  buildWritableOverrideKey,
  readSafCompatibleBytes,
  readSafCompatibleText,
} from '../data-engine/safLocalHelpers.ts';
import { SafLocalSyncTransport } from '../data-engine/safLocalTransport.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import { getDeviceKv, getSpaceById, upsertSpace } from '../data-engine/spacesRepository.ts';
import { readSyncOpsSince, type SyncWriteContext } from '../data-engine/syncJournalWriter.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';
import { MockSafFs, installMockFileReader } from './helpers/mockSafFs.ts';
import { MockSyncTransport } from './helpers/mockSyncTransport.ts';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const BASE_MS = 1_766_000_000_000;

interface DeviceFixture {
  readonly driver: NodeSqliteTestDriver;
  readonly deviceId: string;
  readonly advance: (ms: number) => number;
  readonly nextCtx: (overrides?: Partial<SyncWriteContext>) => SyncWriteContext;
  readonly now: () => number;
}

function createDevice(deviceId: string, startMs: number = BASE_MS): DeviceFixture {
  let currentMs = startMs;
  const driver = createNodeSqliteTestDriver();
  const init = initializeCanonicalDatabase(driver, { now: () => currentMs });
  assert.equal(init.quickCheckStatus, 'ok');
  const clock = createHlcClock(deviceId, () => currentMs);
  return {
    driver,
    deviceId,
    now: () => currentMs,
    advance(ms: number): number {
      currentMs += ms;
      return currentMs;
    },
    nextCtx(overrides: Partial<SyncWriteContext> = {}): SyncWriteContext {
      return {
        deviceId,
        hlc: clock.tick(),
        actorUserId: `user-${deviceId}`,
        nowMs: currentMs,
        ...overrides,
      };
    },
  };
}

function countPendingOps(driver: NodeSqliteTestDriver): number {
  const row = driver.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM sync_journal WHERE pushed_mask = 0;'
  );
  return Number(row?.cnt ?? 0);
}

function countFtsRows(driver: NodeSqliteTestDriver, recordId: string): number {
  const row = driver.queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM derived_fts WHERE record_id = ?;',
    [recordId]
  );
  return Number(row?.cnt ?? 0);
}

function countTotalRecords(driver: NodeSqliteTestDriver): number {
  const row = driver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM records;');
  return Number(row?.cnt ?? 0);
}

// ---------------------------------------------------------------------------
// 1. COUTURE RÉELLE 2 BASES SQLITE + SafLocalSyncTransport(MockSafFs)
// ---------------------------------------------------------------------------

test('DeltaSync bi-appareils (Appareil A <-> Appareil B) sur node:sqlite + SafLocalSyncTransport : création, édition, suppression, purge brique, zéro duplication ni écho', async () => {
  const devA = createDevice(generateUuidV7(BASE_MS), BASE_MS);
  const devB = createDevice(generateUuidV7(BASE_MS + 1), BASE_MS);
  const safFs = new MockSafFs({ rootName: 'Cami-Pair-Sync', now: () => devA.now() });
  const transportA = new SafLocalSyncTransport({
    rootHandle: safFs.getRootHandle(),
    idbStore: safFs.idbStore,
    host: safFs.createHostAdapter(),
    transportId: 'saf:pair-shared',
    writeRetryDelayMs: 0,
  });
  const transportB = new SafLocalSyncTransport({
    rootHandle: safFs.getRootHandle(),
    idbStore: safFs.idbStore,
    host: safFs.createHostAdapter(),
    transportId: 'saf:pair-shared',
    writeRetryDelayMs: 0,
  });

  try {
    // 1) Création d'un Carnet et de 2 éléments sur A (+ Pass-Through unknownFields)
    const carnet = upsertSpace(
      devA.driver,
      {
        kind: 'carnet',
        name: 'Carnet Commun',
        templateId: '01-carnet-echeances',
        payload: { tone: '2' },
        unknownFields: { futureSpaceTag: 'keep-v3' },
      },
      devA.nextCtx()
    );

    const rec1 = upsertRecord(
      devA.driver,
      {
        ownerCarnetId: carnet.id,
        title: 'Préparer dossier initial',
        statusCode: 'active',
        priorityCode: 'important',
        facets: {
          durees: { minutes: 45 },
          core: { notes: 'Note initiale depuis A' },
        },
        unknownFields: { futureRecFlag: 7 },
      },
      devA.nextCtx()
    );

    const rec2 = upsertRecord(
      devA.driver,
      {
        ownerCarnetId: carnet.id,
        title: 'Élément temporaire à supprimer',
        statusCode: 'active',
      },
      devA.nextCtx()
    );

    const pushA1 = await runDeltaSyncCycle(devA.driver, transportA, nativeZipCodec, {
      deviceId: devA.deviceId,
      now: devA.now,
    });
    assert.equal(pushA1.pushedOpsCount, 3);
    assert.equal(countPendingOps(devA.driver), 0);

    // 2) B tire les 3 créations : zéro boucle d'écho dans sync_journal
    const pullB1 = await runDeltaSyncCycle(devB.driver, transportB, nativeZipCodec, {
      deviceId: devB.deviceId,
      now: devB.now,
    });
    assert.equal(pullB1.pulledOpsCount, 3);
    assert.equal(pullB1.appliedOpsCount, 3);
    assert.equal(pullB1.pushedOpsCount, 0);
    assert.equal(countPendingOps(devB.driver), 0);
    assert.equal(countTotalRecords(devB.driver), 2);
    assert.equal(getSpaceById(devB.driver, carnet.id)?.unknownFields?.futureSpaceTag, 'keep-v3');
    assert.equal(getRecordById(devB.driver, rec1.id)?.unknownFields?.futureRecFlag, 7);
    assert.equal(countFtsRows(devB.driver, rec1.id), 1);

    // 3) B édite rec1 et supprime rec2 (tombstone)
    devB.advance(1_000);
    upsertRecord(
      devB.driver,
      { id: rec1.id, title: 'Dossier mis à jour par B' },
      devB.nextCtx()
    );
    const deleted = deleteRecordTombstone(devB.driver, rec2.id, devB.nextCtx());
    assert.equal(deleted, true);

    const pushB2 = await runDeltaSyncCycle(devB.driver, transportB, nativeZipCodec, {
      deviceId: devB.deviceId,
      now: devB.now,
    });
    assert.equal(pushB2.pushedOpsCount, 2);
    assert.equal(countPendingOps(devB.driver), 0);

    // 4) A reçoit l'édition + le tombstone puis purge la brique 'durees'
    devA.advance(2_000);
    const pullA2 = await runDeltaSyncCycle(devA.driver, transportA, nativeZipCodec, {
      deviceId: devA.deviceId,
      now: devA.now,
    });
    assert.equal(pullA2.pulledOpsCount, 2);
    assert.equal(pullA2.pushedOpsCount, 0);
    assert.equal(countPendingOps(devA.driver), 0);
    assert.equal(getRecordById(devA.driver, rec1.id)?.title, 'Dossier mis à jour par B');
    assert.equal(getRecordById(devA.driver, rec2.id), null);
    assert.equal(countFtsRows(devA.driver, rec2.id), 0);

    const purgeRes = purgeBriqueFacetZeroTrace(devA.driver, carnet.id, 'durees', devA.nextCtx());
    assert.equal(purgeRes.purgedRecordsCount, 1);

    const pushA3 = await runDeltaSyncCycle(devA.driver, transportA, nativeZipCodec, {
      deviceId: devA.deviceId,
      now: devA.now,
    });
    assert.equal(pushA3.pushedOpsCount, 1);

    // 5) B reçoit la purge brique 'durees' et vérifie absence totale + 0 duplication
    devB.advance(3_000);
    const pullB3 = await runDeltaSyncCycle(devB.driver, transportB, nativeZipCodec, {
      deviceId: devB.deviceId,
      now: devB.now,
    });
    assert.equal(pullB3.pulledOpsCount, 1);
    assert.equal(pullB3.appliedOpsCount, 1);
    assert.equal(pullB3.pushedOpsCount, 0);
    assert.equal(countPendingOps(devB.driver), 0);
    assert.equal(getRecordById(devB.driver, rec1.id)?.facets.durees, undefined);
    assert.equal(countTotalRecords(devB.driver), 2); // rec1 actif + rec2 tombstone

    // 6) Cycle supplémentaire à vide : 0 op poussée, 0 op appliquée (zéro écho)
    const idleA = await runDeltaSyncCycle(devA.driver, transportA, nativeZipCodec, {
      deviceId: devA.deviceId,
      now: devA.now,
    });
    const idleB = await runDeltaSyncCycle(devB.driver, transportB, nativeZipCodec, {
      deviceId: devB.deviceId,
      now: devB.now,
    });
    assert.equal(idleA.appliedOpsCount, 0);
    assert.equal(idleA.pushedOpsCount, 0);
    assert.equal(idleB.appliedOpsCount, 0);
    assert.equal(idleB.pushedOpsCount, 0);

    assert.equal(devA.driver.quickCheck(), 'ok');
    assert.equal(devB.driver.quickCheck(), 'ok');
  } finally {
    devA.driver.close();
    devB.driver.close();
  }
});

// ---------------------------------------------------------------------------
// 2. LES 6 FAMILLES ANDROID SAF (REGLES_CONCEPTION_DEV.md §5.1)
// ---------------------------------------------------------------------------

test('SAF Famille 1 & 2 — Lecture pipe content:// (repli FileReader) + hydratation writable_file_v1:*', async () => {
  const readerGuard = installMockFileReader();
  const safFs = new MockSafFs({ rootName: 'Cami-Pipe-Root' });
  try {
    safFs.seedFile('manifest.json', '{"format_version":2}', { pipeReadOnly: true });
    const pipeHandle = await safFs.getRootHandle().getFileHandle('manifest.json', { create: false });
    const pipeFile = await pipeHandle.getFile();

    const bytes = await readSafCompatibleBytes(pipeFile);
    assert.equal(bytesToUtf8(bytes), '{"format_version":2}');
    assert.ok(readerGuard.readAsArrayBufferCount() >= 1);

    const text = await readSafCompatibleText(pipeFile);
    assert.equal(text, '{"format_version":2}');

    // Persistance d'un override writable_file_v1:* dans idbStore (invisible dans le listing natif)
    const externalHandle = safFs.createExternalFileHandle('dev_ext99.jsonl', '{"opId":"ext-1"}\n', {
      pipeReadOnly: true,
    });
    const overrideKey = buildWritableOverrideKey(safFs.getRootHandle(), 'deltas/dev_ext99.jsonl');
    await safFs.idbStore.putFsaFileHandle(overrideKey, externalHandle);

    const transport = new SafLocalSyncTransport({
      rootHandle: safFs.getRootHandle(),
      idbStore: safFs.idbStore,
      host: safFs.createHostAdapter(),
      writeRetryDelayMs: 0,
    });

    const readManifest = await transport.readFile('manifest.json');
    assert.equal(bytesToUtf8(readManifest!.bytes), '{"format_version":2}');

    const listed = await transport.listFiles('deltas/');
    assert.ok(listed.some((item) => item.path === 'deltas/dev_ext99.jsonl'));

    const extRead = await transport.readFile('deltas/dev_ext99.jsonl');
    assert.equal(bytesToUtf8(extRead!.bytes), '{"opId":"ext-1"}\n');
  } finally {
    readerGuard.restore();
  }
});

test('SAF Famille 3a — Capture geste utilisateur avant await & createWritable modes 1 -> 2 -> 3', async () => {
  const safFs = new MockSafFs({
    rootName: 'Cami-Gesture-Root',
    permissionState: 'prompt',
    grantPermissionOnRequest: true,
  });
  const transport = new SafLocalSyncTransport({
    rootHandle: safFs.getRootHandle(),
    idbStore: safFs.idbStore,
    host: safFs.createHostAdapter(),
    writeRetryDelayMs: 0,
  });

  // Mode 1 rejeté -> mode 2 ('siloed') rejeté -> mode 3 (default) accepté
  safFs.seedFile('deltas/dev_modes.jsonl', 'old\n', { writableRejectStep: 2 });
  // Fichier avec verrou transitoire récupéré après 1 retry
  safFs.seedFile('deltas/dev_lock.jsonl', 'init\n', { transientLockFailures: 1 });

  safFs.setUserActivation(true);
  const captured = await transport.prepareFsaUserGestureIfActive();
  assert.equal(captured, true);
  assert.deepEqual(safFs.permissionRequests, ['readwrite']);

  await transport.writeFile('deltas/dev_modes.jsonl', utf8ToBytes('new\n'));
  assert.deepEqual(safFs.getWriteAttempts('deltas/dev_modes.jsonl'), [
    'keepExisting_false',
    'siloed',
    'default',
  ]);
  assert.equal(bytesToUtf8((await transport.readFile('deltas/dev_modes.jsonl'))!.bytes), 'new\n');

  await transport.writeFile('deltas/dev_lock.jsonl', utf8ToBytes('unlocked\n'));
  assert.equal(bytesToUtf8((await transport.readFile('deltas/dev_lock.jsonl'))!.bytes), 'unlocked\n');

  // Reprise manuelle sur permission 'prompt'
  safFs.setPermissionState('prompt', true);
  const resumed = await transport.resumeFsaSessionOnUserGesture(true);
  assert.equal(resumed, true);
});

test('SAF Famille 3b — Blocage FLAG_SUPPORTS_WRITE : sauvegarde .bak, removeEntry et recréation', async () => {
  const safFs = new MockSafFs({ rootName: 'Cami-Bak-Root' });
  safFs.seedFile('deltas/dev_ro.jsonl', 'contenu-ancien\n', { writeBlocked: true });

  const transport = new SafLocalSyncTransport({
    rootHandle: safFs.getRootHandle(),
    idbStore: safFs.idbStore,
    host: safFs.createHostAdapter(),
    writeRetryDelayMs: 0,
  });

  await transport.writeFile('deltas/dev_ro.jsonl', utf8ToBytes('contenu-nouveau\n'));

  assert.equal(safFs.hasEntry('deltas/dev_ro.jsonl.bak'), true);
  assert.equal(bytesToUtf8(safFs.readRawFile('deltas/dev_ro.jsonl.bak')!), 'contenu-ancien\n');
  assert.equal(bytesToUtf8(safFs.readRawFile('deltas/dev_ro.jsonl')!), 'contenu-nouveau\n');

  // Le fichier temporaire .bak est exclu du scan Delta
  const listed = await transport.listFiles('deltas/');
  assert.deepEqual(
    listed.map((f) => f.path),
    ['deltas/dev_ro.jsonl']
  );
});

test('SAF Famille 3c — create: true bloqué : refus sans geste puis bascule showSaveFilePicker + persistance writable_file_v1:*', async () => {
  const safFs = new MockSafFs({
    rootName: 'Cami-CreateBlocked-Root',
    rootBlockCreateFile: true,
    rootOmitRemoveEntry: true,
  });
  const transport1 = new SafLocalSyncTransport({
    rootHandle: safFs.getRootHandle(),
    idbStore: safFs.idbStore,
    host: safFs.createHostAdapter(),
    writeRetryDelayMs: 0,
  });

  // Sans geste utilisateur actif : AUTH_EXPIRED
  safFs.setUserActivation(false);
  await assert.rejects(
    () => transport1.writeFile('manifest.json', utf8ToBytes('{"format_version":2}')),
    (err: unknown) => err instanceof SyncTransportError && err.code === 'AUTH_EXPIRED'
  );

  // Avec geste utilisateur actif : showSaveFilePicker({ startIn: root }) + persistance IDB
  safFs.setUserActivation(true);
  await transport1.prepareFsaUserGestureIfActive({ forceManual: true });
  await transport1.writeFile('manifest.json', utf8ToBytes('{"format_version":2,"ok":true}'));

  assert.equal(safFs.savePickerCalls.length, 1);
  assert.equal(safFs.savePickerCalls[0].suggestedName, 'manifest.json');
  assert.ok(safFs.savePickerCalls[0].startIn !== undefined);

  const expectedKey = buildWritableOverrideKey(safFs.getRootHandle(), 'manifest.json');
  assert.ok((await safFs.idbStore.listFileKeys()).includes(expectedKey));

  // Nouvelle instance de transport partageant le même idbStore : relit l'override persisté
  const transport2 = new SafLocalSyncTransport({
    rootHandle: safFs.getRootHandle(),
    idbStore: safFs.idbStore,
    host: safFs.createHostAdapter(),
    writeRetryDelayMs: 0,
  });
  const read = await transport2.readFile('manifest.json');
  assert.equal(bytesToUtf8(read!.bytes), '{"format_version":2,"ok":true}');
});

test('SAF Famille 4 — Sous-dossier medias/ bloqué : repli sans interruption de la synchro', async () => {
  const safFs = new MockSafFs({
    rootName: 'Cami-MediasBlocked-Root',
    blockedSubdirs: ['medias'],
  });
  const transport = new SafLocalSyncTransport({
    rootHandle: safFs.getRootHandle(),
    idbStore: safFs.idbStore,
    host: safFs.createHostAdapter(),
    writeRetryDelayMs: 0,
  });

  const mediaRes = await transport.writeMediaFile('photo_001.webp', new Uint8Array([1, 2, 3, 4]));
  assert.equal(mediaRes.writtenToSaf, false);
  assert.equal(mediaRes.fallbackRequired, true);
  assert.equal(transport.wasLastMediaWriteFallback(), true);

  // Via writeFile('medias/...') : ne lève pas d'erreur bloquante
  const writeRes = await transport.writeFile('medias/photo_002.webp', new Uint8Array([5, 6, 7]));
  assert.equal(writeRes.byteSize, 3);
  assert.equal(writeRes.etag, null);

  // Lecture renvoie null proprement
  assert.equal(await transport.readMediaFile('photo_001.webp'), null);
});

test('SAF Famille 5 — backups/ bloqué : repli racine backup_*.zip exclu du scan Delta + CSV UTF-8 BOM', async () => {
  const safFs = new MockSafFs({
    rootName: 'Cami-BackupsBlocked-Root',
    blockedSubdirs: ['backups', 'exports'],
  });
  const transport = new SafLocalSyncTransport({
    rootHandle: safFs.getRootHandle(),
    idbStore: safFs.idbStore,
    host: safFs.createHostAdapter(),
    writeRetryDelayMs: 0,
  });

  const zipPayload = utf8ToBytes('PK-MOCK-BACKUP-ZIP');
  const meta = await transport.writeBackupZip('backup_20261227.zip', zipPayload);
  assert.equal(meta.savedInRootFallback, true);
  assert.equal(safFs.hasEntry('backup_20261227.zip'), true);

  // Fichiers temporaires et sauvegarde exclus du scan Delta racine
  safFs.seedFile('manifest.json', '{"format_version":2}');
  safFs.seedFile('tmp_sync.tmp', 'ignore');
  safFs.seedFile('old.bak', 'ignore');
  safFs.seedFile('swap.crswap', 'ignore');
  safFs.seedFile('busy.lock', 'ignore');

  const rootScan = await transport.listFiles('');
  assert.deepEqual(
    rootScan.map((f) => f.path),
    ['manifest.json']
  );

  // list / read / delete backups fonctionnent sur le repli racine
  const backups = await transport.listBackups();
  assert.equal(backups.length, 1);
  assert.equal(backups[0].file, 'backup_20261227.zip');
  assert.equal(backups[0].savedInRootFallback, true);
  assert.equal(bytesToUtf8((await transport.readBackupZip('backup_20261227.zip'))!), 'PK-MOCK-BACKUP-ZIP');
  assert.equal(await transport.deleteBackupZip('backup_20261227.zip'), true);
  assert.equal(safFs.hasEntry('backup_20261227.zip'), false);

  // CSV UTF-8 BOM avec repli racine quand sous-dossier préféré bloqué
  const csvRes = await transport.writeCsvFile('export_carnet.csv', 'Titre;Statut\nTest;Actif\n', 'exports');
  assert.equal(csvRes.savedInRootFallback, true);
  const csvFile = await csvRes.handle.getFile();
  const csvBytes = await readSafCompatibleBytes(csvFile);
  assert.equal(csvBytes[0], 0xef);
  assert.equal(csvBytes[1], 0xbb);
  assert.equal(csvBytes[2], 0xbf);
  const csvText = await readSafCompatibleText(csvFile);
  assert.ok(csvText.includes('Titre;Statut'));
});

// ---------------------------------------------------------------------------
// 3. COMPACTION .pack (>= 500 OPS & >= 512 KO) + GARDE > 180 J
// ---------------------------------------------------------------------------

test('Compaction .pack automatique dès >= 500 ops et dès >= 512 Ko sur node:sqlite réel', async () => {
  const devOps = createDevice(generateUuidV7(BASE_MS), BASE_MS);
  const devBytes = createDevice(generateUuidV7(BASE_MS + 2), BASE_MS);
  const transportOps = new MockSyncTransport({ transportId: 'mock:compact-ops' });
  const transportBytes = new MockSyncTransport({ transportId: 'mock:compact-bytes' });

  try {
    // Cas A : >= 500 ops
    const carnetA = upsertSpace(
      devOps.driver,
      { kind: 'carnet', name: 'Volume 500', templateId: '01-carnet-echeances' },
      devOps.nextCtx()
    );
    devOps.driver.transaction(() => {
      for (let i = 0; i < COMPACTION_MIN_OPS; i += 1) {
        upsertRecord(
          devOps.driver,
          { ownerCarnetId: carnetA.id, title: `Fiche ${i + 1}`, rankKey: `a${String(i).padStart(4, '0')}` },
          devOps.nextCtx()
        );
      }
    });

    const resOps = await runDeltaSyncCycle(devOps.driver, transportOps, nativeZipCodec, {
      deviceId: devOps.deviceId,
      now: devOps.now,
    });
    assert.equal(resOps.compacted, true);
    assert.equal(resOps.pushedOpsCount, COMPACTION_MIN_OPS + 1);
    assert.ok(resOps.manifest.active_pack !== null);
    assert.equal(resOps.manifest.active_pack!.path, DELTA_SYNC_ACTIVE_PACK_PATH);
    assert.ok(transportOps.readRawBytes(DELTA_SYNC_ACTIVE_PACK_PATH) !== null);
    // Le delta dev_<id>.jsonl est nettoyé après compaction
    assert.equal(transportOps.readRawBytes(buildDeviceDeltaPath(devOps.deviceId)), null);

    // Cas B : >= 512 Ko avec seulement 3 ops
    const carnetB = upsertSpace(
      devBytes.driver,
      { kind: 'carnet', name: 'Volume 512Ko', templateId: '01-carnet-echeances' },
      devBytes.nextCtx()
    );
    const bigText = 'X'.repeat(Math.ceil(COMPACTION_MIN_BYTES / 2) + 2_048);
    upsertRecord(
      devBytes.driver,
      { ownerCarnetId: carnetB.id, title: 'Gros bloc 1', facets: { core: { notes: bigText } } },
      devBytes.nextCtx()
    );
    upsertRecord(
      devBytes.driver,
      { ownerCarnetId: carnetB.id, title: 'Gros bloc 2', facets: { core: { notes: bigText } } },
      devBytes.nextCtx()
    );

    const resBytes = await runDeltaSyncCycle(devBytes.driver, transportBytes, nativeZipCodec, {
      deviceId: devBytes.deviceId,
      now: devBytes.now,
    });
    assert.equal(resBytes.compacted, true);
    assert.equal(resBytes.pushedOpsCount, 3);
    assert.ok(transportBytes.readRawBytes(DELTA_SYNC_ACTIVE_PACK_PATH) !== null);
  } finally {
    devOps.driver.close();
    devBytes.driver.close();
  }
});

test('Reconnexion appareil > 180 j : réconciliation .pack sans résurrection de l’élément purgé + rejeu pushed_mask = 0 + test négatif SHA-256', async () => {
  const day0 = BASE_MS;
  const day200 = BASE_MS + 200 * MS_PER_DAY;
  const devA = createDevice(generateUuidV7(day0), day0);
  const devB = createDevice(generateUuidV7(day0 + 5), day0);
  const transport = new MockSyncTransport({ transportId: 'mock:horizon-180d' });

  try {
    const carnet = upsertSpace(
      devA.driver,
      { kind: 'carnet', name: 'Carnet Longue Veille', templateId: '01-carnet-echeances' },
      devA.nextCtx()
    );
    const recPurged = upsertRecord(
      devA.driver,
      { ownerCarnetId: carnet.id, title: 'Ancien élément à purger' },
      devA.nextCtx()
    );
    const recAlive = upsertRecord(
      devA.driver,
      { ownerCarnetId: carnet.id, title: 'Élément conservé' },
      devA.nextCtx()
    );

    // Synchro initiale A -> B au jour 0
    await runDeltaSyncCycle(devA.driver, transport, nativeZipCodec, {
      deviceId: devA.deviceId,
      now: devA.now,
    });
    await runDeltaSyncCycle(devB.driver, transport, nativeZipCodec, {
      deviceId: devB.deviceId,
      now: devB.now,
    });
    assert.ok(getRecordById(devB.driver, recPurged.id) !== null);

    // A supprime recPurged au jour 1, puis compacte au jour 200 (tombstone > 180 j -> élagué)
    devA.advance(1 * MS_PER_DAY);
    assert.equal(deleteRecordTombstone(devA.driver, recPurged.id, devA.nextCtx()), true);

    devA.advance(199 * MS_PER_DAY); // day200
    const compactPack = await exportDeltaSnapshotPack(devA.driver, nativeZipCodec, {
      deviceId: devA.deviceId,
      nowMs: day200,
    });
    assert.equal(compactPack.counts.tombstones_pruned, 1);
    await transport.writeFile(DELTA_SYNC_ACTIVE_PACK_PATH, compactPack.packBytes);
    await transport.writeFile(
      DELTA_SYNC_MANIFEST_PATH,
      utf8ToBytes(
        JSON.stringify({
          format_version: 2,
          snapshot_hlc: compactPack.snapshotHlc,
          tombstone_horizon_hlc: compactPack.tombstoneHorizonHlc,
          active_pack: {
            path: DELTA_SYNC_ACTIVE_PACK_PATH,
            sha256: compactPack.sha256,
            byte_size: compactPack.packBytes.byteLength,
            created_at_ms: day200,
            snapshot_hlc: compactPack.snapshotHlc,
          },
          archive_packs: [],
          last_compacted_at: day200,
          min_compatible_app_version: '2.0.0.0',
        })
      )
    );

    // B reste hors-ligne 200 j et édite recAlive localement (pushed_mask = 0)
    const cursorBefore = readDeltaSyncCursor(devB.driver, transport.transportId);
    assert.equal(
      needsFullPackReconciliation(
        cursorBefore.lastSyncHlc,
        cursorBefore.lastSnapshotHlc,
        compactPack.snapshotHlc,
        compactPack.tombstoneHorizonHlc,
        true
      ),
      true
    );

    devB.advance(200 * MS_PER_DAY);
    upsertRecord(
      devB.driver,
      { id: recAlive.id, title: 'Modifié hors-ligne par B après 200 j' },
      devB.nextCtx()
    );
    assert.equal(countPendingOps(devB.driver), 1);

    // Reconnexion de B : réconciliation .pack, ZÉRO résurrection de recPurged, rejeu de recAlive
    const syncB = await runDeltaSyncCycle(devB.driver, transport, nativeZipCodec, {
      deviceId: devB.deviceId,
      now: devB.now,
    });
    assert.equal(syncB.fullReconciledFromPack, true);
    assert.ok(syncB.replayedLocalOpsCount >= 1);
    assert.equal(syncB.pushedOpsCount, 1);
    assert.equal(getRecordById(devB.driver, recPurged.id), null);
    assert.equal(countFtsRows(devB.driver, recPurged.id), 0);
    assert.equal(
      getRecordById(devB.driver, recAlive.id)?.title,
      'Modifié hors-ligne par B après 200 j'
    );

    // A reçoit bien la modification locale rejouée par B
    const syncA = await runDeltaSyncCycle(devA.driver, transport, nativeZipCodec, {
      deviceId: devA.deviceId,
      now: devA.now,
    });
    assert.equal(syncA.appliedOpsCount, 1);
    assert.equal(
      getRecordById(devA.driver, recAlive.id)?.title,
      'Modifié hors-ligne par B après 200 j'
    );

    // Test négatif : empreinte SHA-256 altérée dans .pack -> DeltaPackIntegrityError
    const tampered = compactPack.packBytes.slice();
    tampered[tampered.byteLength - 1] ^= 0xff;
    await assert.rejects(
      () =>
        importDeltaSnapshotPack(devB.driver, tampered, nativeZipCodec, {
          expectedSha256: compactPack.sha256,
        }),
      (err: unknown) =>
        err instanceof DeltaPackIntegrityError && err.code === 'OUTER_SHA256_MISMATCH'
    );
  } finally {
    devA.driver.close();
    devB.driver.close();
  }
});

// ---------------------------------------------------------------------------
// 4. CONFLIT TEXTE LONG OPTION B & REPORT VAULT_SCOPE VERROUILLÉ
// ---------------------------------------------------------------------------

test('Conflit texte long concurrent Option B déterministe et idempotent', async () => {
  const devA = createDevice(generateUuidV7(BASE_MS), BASE_MS);
  const devB = createDevice(generateUuidV7(BASE_MS + 3), BASE_MS);
  try {
    const carnet = upsertSpace(
      devA.driver,
      { kind: 'carnet', name: 'Notes longues', templateId: '01-carnet-echeances' },
      devA.nextCtx()
    );
    const baseNote = 'Version de base commune.\nLigne deux.';
    const rec = upsertRecord(
      devA.driver,
      { ownerCarnetId: carnet.id, title: 'Compte-rendu', facets: { core: { notes: baseNote } } },
      devA.nextCtx()
    );

    // Propagation initiale vers B puis mémorisation des opIds déjà appliqués
    const initialOps = readSyncOpsSince(devA.driver, null);
    const initialOpIds = new Set(initialOps.map((op) => op.opId));
    applyRemoteSyncOps(devB.driver, initialOps, { now: devB.now });

    // Éditions concurrentes non synchronisées (multi-lignes > seuil Option B)
    devA.advance(1_000);
    const textA = 'Paragraphe rédigé sur Appareil A.\n' + 'A'.repeat(130);
    upsertRecord(devA.driver, { id: rec.id, facets: { core: { notes: textA } } }, devA.nextCtx());
    const opsFromA = readSyncOpsSince(devA.driver, null).filter(
      (op) => op.entityId === rec.id && !initialOpIds.has(op.opId)
    );

    devB.advance(1_500);
    const textB = 'Paragraphe rédigé sur Appareil B.\n' + 'B'.repeat(130);
    upsertRecord(devB.driver, { id: rec.id, facets: { core: { notes: textB } } }, devB.nextCtx());

    // B applique l'op concurrente de A (B a pushed_mask = 0 sur facets.core.notes)
    const firstMerge = applyRemoteSyncOps(devB.driver, opsFromA, { now: devB.now });
    assert.deepEqual(firstMerge.longTextConflictRecordIds, [rec.id]);

    const mergedAfterFirst = String(
      (getRecordById(devB.driver, rec.id)?.facets.core as { notes?: string } | undefined)?.notes ?? ''
    );
    assert.ok(mergedAfterFirst.includes(textA));
    assert.ok(mergedAfterFirst.includes(textB));
    assert.ok(mergedAfterFirst.includes(DEFAULT_CONFLICT_SEPARATOR));

    // Ordre déterministe : texte B (HLC plus récent) avant texte A
    assert.ok(mergedAfterFirst.indexOf(textB) < mergedAfterFirst.indexOf(textA));

    // Idempotence stricte : réappliquer exactement la même op distante ne duplique pas
    const secondMerge = applyRemoteSyncOps(devB.driver, opsFromA, { now: devB.now });
    assert.equal(secondMerge.longTextConflictRecordIds.length, 0);
    const mergedAfterSecond = String(
      (getRecordById(devB.driver, rec.id)?.facets.core as { notes?: string } | undefined)?.notes ?? ''
    );
    assert.equal(mergedAfterSecond, mergedAfterFirst);
    assert.equal(mergedAfterSecond.split(DEFAULT_CONFLICT_SEPARATOR).length - 1, 1);
  } finally {
    devA.driver.close();
    devB.driver.close();
  }
});

test('Report vault_scope verrouillé : op sensible différée, données intactes et absentes de FTS', () => {
  const devB = createDevice(generateUuidV7(BASE_MS), BASE_MS);
  try {
    const carnet = upsertSpace(
      devB.driver,
      { kind: 'carnet', name: 'Coffre', templateId: '01-carnet-echeances' },
      devB.nextCtx()
    );
    const secretRec = upsertRecord(
      devB.driver,
      {
        ownerCarnetId: carnet.id,
        title: 'Secret local chiffré',
        vaultScope: 'vault-main',
        encryptedPayload: {
          alg: 'AES-GCM-256',
          iv: 'aXYxMjM0NTY=',
          ct: 'Y2lwaGVyLWxvY2Fs',
          keyId: 'key-local-1',
        },
      },
      devB.nextCtx()
    );
    assert.equal(countFtsRows(devB.driver, secretRec.id), 0);

    const remoteVaultOp: SyncJournalEntry = {
      opId: generateUuidV7(BASE_MS + 5_000),
      hlc: formatHlc({ physicalMs: BASE_MS + 5_000, counter: 1, deviceId: 'dev-remote' }),
      deviceId: 'dev-remote',
      actorUserId: 'user-remote',
      entityTable: 'records',
      entityId: secretRec.id,
      opKind: 'upsert_fields',
      patch: {
        title: 'Tentative écrasement distant',
        vaultScope: 'vault-main',
        encryptedPayload: {
          alg: 'AES-GCM-256',
          iv: 'aXY5OTk5OTk=',
          ct: 'Y2lwaGVyLXJlbW90ZQ==',
          keyId: 'key-remote-1',
        },
      },
      schemaVersion: 1,
      pushedMask: 1,
    };

    const res = applyRemoteSyncOps(devB.driver, [remoteVaultOp], { vaultLocked: true, now: devB.now });
    assert.equal(res.deferredVaultCount, 1);

    const stillLocal = getRecordById(devB.driver, secretRec.id)!;
    assert.equal(stillLocal.title, 'Secret local chiffré');
    assert.equal(stillLocal.encryptedPayload?.ct, 'Y2lwaGVyLWxvY2Fs');
    assert.equal(countFtsRows(devB.driver, secretRec.id), 0);

    const deferred = getDeviceKv<SyncJournalEntry[]>(devB.driver, SYNC_DEFERRED_VAULT_OPS_KV_KEY);
    assert.ok(Array.isArray(deferred) && deferred.length === 1);
    assert.equal(deferred![0].opId, remoteVaultOp.opId);
  } finally {
    devB.driver.close();
  }
});

// ---------------------------------------------------------------------------
// 5. TESTS NÉGATIFS : ETag 412/409, AbortSignal, PowerAndSyncGovernor
// ---------------------------------------------------------------------------

test('Tests négatifs MockSyncTransport : ETag 412 retry/échec, 409 CONFLICT, hors-ligne et AbortSignal', async () => {
  const dev = createDevice(generateUuidV7(BASE_MS), BASE_MS);
  const transport = new MockSyncTransport({ transportId: 'mock:neg' });
  try {
    const carnet = upsertSpace(
      dev.driver,
      { kind: 'carnet', name: 'Résilience', templateId: '01-carnet-echeances' },
      dev.nextCtx()
    );
    upsertRecord(dev.driver, { ownerCarnetId: carnet.id, title: 'Op résiliente' }, dev.nextCtx());

    // 1) 412 transitoire (1 fois) puis succès via retry automatique
    transport.injectFault({
      code: 'PRECONDITION_FAILED',
      status: 412,
      onOp: 'write',
      pathMatch: 'deltas/',
      count: 1,
    });
    const okRes = await runDeltaSyncCycle(dev.driver, transport, nativeZipCodec, {
      deviceId: dev.deviceId,
      now: dev.now,
    });
    assert.equal(okRes.pushedOpsCount, 2);

    // 2) 412 persistant (>= MAX_SYNC_ETAG_RETRIES) -> rejet propagé & op reste pushed_mask = 0
    upsertRecord(dev.driver, { ownerCarnetId: carnet.id, title: 'Op bloquée 412' }, dev.nextCtx());
    transport.injectFault({
      code: 'PRECONDITION_FAILED',
      status: 412,
      onOp: 'write',
      pathMatch: 'deltas/',
      count: MAX_SYNC_ETAG_RETRIES + 1,
    });
    await assert.rejects(
      () =>
        runDeltaSyncCycle(dev.driver, transport, nativeZipCodec, {
          deviceId: dev.deviceId,
          now: dev.now,
        }),
      (err: unknown) => err instanceof SyncTransportError && err.code === 'PRECONDITION_FAILED' && err.status === 412
    );
    assert.equal(countPendingOps(dev.driver), 1);

    // 3) 409 CONFLICT direct sur writeFile
    transport.clearFaults();
    transport.injectFault({ code: 'CONFLICT', status: 409, onOp: 'write', pathMatch: 'test.json', count: 1 });
    await assert.rejects(
      () => transport.writeFile('test.json', utf8ToBytes('{}')),
      (err: unknown) => err instanceof SyncTransportError && err.code === 'CONFLICT' && err.status === 409
    );

    // 4) Coupure réseau hors-ligne -> NETWORK_ERROR
    transport.setOffline(true);
    await assert.rejects(
      () => transport.readFile(DELTA_SYNC_MANIFEST_PATH),
      (err: unknown) => err instanceof SyncTransportError && err.code === 'NETWORK_ERROR'
    );
    transport.setOffline(false);

    // 5) AbortSignal pré-annulé dans runDeltaSyncCycle -> AbortError + progress.cancelled
    const preAbort = new AbortController();
    preAbort.abort();
    const events: ProgressEvent[] = [];
    await assert.rejects(
      () =>
        runDeltaSyncCycle(dev.driver, transport, nativeZipCodec, {
          deviceId: dev.deviceId,
          now: dev.now,
          signal: preAbort.signal,
          onProgress: (ev) => events.push(ev),
        }),
      (err: unknown) => err instanceof Error && err.name === 'AbortError'
    );
    assert.ok(events.some((ev) => ev.cancelled === true && ev.done === true));

    // 6) AbortSignal interrompant une opération latente MockSyncTransport
    transport.setLatencyMs(250);
    const midAbort = new AbortController();
    const readPromise = transport.readFile(DELTA_SYNC_MANIFEST_PATH, midAbort.signal);
    midAbort.abort();
    await assert.rejects(
      () => readPromise,
      (err: unknown) => err instanceof Error && err.name === 'AbortError'
    );
    transport.setLatencyMs(0);

    // Préserver la cohérence d'un curseur explicite
    writeDeltaSyncCursor(
      dev.driver,
      transport.transportId,
      { lastSyncHlc: null, perDeviceHlc: {}, lastSnapshotHlc: null, lastSyncedAtMs: null, lastCompactedAtMs: null },
      dev.now()
    );
    assert.equal(readDeltaSyncCursor(dev.driver, transport.transportId).lastSyncHlc, null);
  } finally {
    dev.driver.close();
  }
});

test('PowerAndSyncGovernor : batterie < 20 % (×3), mise en veille, hors-ligne et dispose() sans fuite', async () => {
  let hidden = false;
  let online = true;
  let wakeCalls = 0;
  let lowPowerAttr = false;
  const visListeners = new Set<(h: boolean) => void>();
  const netListeners = new Set<(o: boolean) => void>();
  const lifeListeners = new Set<(ev: 'sleep' | 'wake') => void>();
  const batteryListeners = new Map<string, Set<() => void>>();

  const battery: PowerBatteryManagerLike & { charging: boolean; level: number } = {
    charging: false,
    level: 0.8,
    addEventListener(type, fn) {
      const set = batteryListeners.get(type) ?? new Set<() => void>();
      set.add(fn);
      batteryListeners.set(type, set);
    },
    removeEventListener(type, fn) {
      batteryListeners.get(type)?.delete(fn);
    },
  };

  const host: PowerGovernorHostAdapter = {
    isHidden: () => hidden,
    isOnline: () => online,
    getBattery: async () => battery,
    setLowPowerAttribute: (active) => {
      lowPowerAttr = active;
    },
    subscribeVisibility: (fn) => {
      visListeners.add(fn);
      return () => visListeners.delete(fn);
    },
    subscribeNetwork: (fn) => {
      netListeners.add(fn);
      return () => netListeners.delete(fn);
    },
    subscribeLifecycle: (fn) => {
      lifeListeners.add(fn);
      return () => lifeListeners.delete(fn);
    },
  };

  const governor = new PowerAndSyncGovernor({ now: () => BASE_MS, host });
  try {
    await governor.initBatteryMonitor();
    governor.configureTimers({
      baseAutosaveDelayMs: 60_000,
      transportKind: 'local_folder',
      onAdaptiveSyncCheck: async () => false,
      onSecondaryAutosaveTick: () => {},
      onWakeCheck: () => {
        wakeCalls += 1;
      },
    });

    // État nominal
    let snap = governor.getSnapshot();
    assert.equal(snap.lowPowerMode, false);
    assert.equal(snap.nextSyncDelayMs, ADAPTIVE_SYNC_BACKOFF_STEPS_MS[0]);
    assert.equal(governor.getSecondaryIntervalMultiplier(), 1);
    assert.equal(snap.activeTimerCount, 2);

    // Chute batterie < 20 % (15 %, non branchée) -> ×3
    battery.level = 0.15;
    for (const fn of batteryListeners.get('levelchange') ?? []) fn();
    snap = governor.getSnapshot();
    assert.equal(snap.lowPowerMode, true);
    assert.equal(lowPowerAttr, true);
    assert.equal(governor.getSecondaryIntervalMultiplier(), LOW_POWER_INTERVAL_MULTIPLIER);
    assert.equal(snap.nextSyncDelayMs, ADAPTIVE_SYNC_BACKOFF_STEPS_MS[0] * LOW_POWER_INTERVAL_MULTIPLIER);

    // Passage en veille (visibilité masquée) -> 0 timer actif
    hidden = true;
    for (const fn of visListeners) fn(true);
    snap = governor.getSnapshot();
    assert.equal(snap.sleeping, true);
    assert.equal(snap.activeTimerCount, 0);

    // Réveil -> reprise immédiate
    hidden = false;
    for (const fn of visListeners) fn(false);
    snap = governor.getSnapshot();
    assert.equal(snap.sleeping, false);
    assert.ok(snap.activeTimerCount >= 1);
    assert.equal(wakeCalls, 1);

    // Coupure hors-ligne -> timer synchro suspendu
    online = false;
    for (const fn of netListeners) fn(false);
    snap = governor.getSnapshot();
    assert.equal(snap.offlinePaused, true);
    assert.equal(snap.hasActiveSyncTimer, false);

    // Retour en ligne -> reprise + onWake
    online = true;
    for (const fn of netListeners) fn(true);
    snap = governor.getSnapshot();
    assert.equal(snap.offlinePaused, false);
    assert.equal(snap.hasActiveSyncTimer, true);
    assert.equal(wakeCalls, 2);
  } finally {
    governor.dispose();
  }

  // Zéro fuite d'écouteurs ni de timers après dispose()
  assert.equal(governor.getSnapshot().activeTimerCount, 0);
  assert.equal(visListeners.size, 0);
  assert.equal(netListeners.size, 0);
  assert.equal(lifeListeners.size, 0);
  assert.equal(batteryListeners.get('levelchange')?.size ?? 0, 0);
  assert.equal(batteryListeners.get('chargingchange')?.size ?? 0, 0);
});

// ---------------------------------------------------------------------------
// 6. TESTS NÉGATIFS SÉCURITÉ & INTÉGRITÉ (P0.1, P0.4, P1.2, P2.1)
// ---------------------------------------------------------------------------

test('P0.1 & P0.4 — Rejet injection SQL JSONL, anti-résurrection titre > 180 j et vaultLocked .pack', async () => {
  const dev = createDevice(generateUuidV7(BASE_MS), BASE_MS);
  try {
    const carnet = upsertSpace(
      dev.driver,
      { kind: 'carnet', name: 'Sécurité DeltaSync', templateId: '01-carnet-echeances' },
      dev.nextCtx()
    );
    const alive = upsertRecord(
      dev.driver,
      { ownerCarnetId: carnet.id, title: 'Élément intact' },
      dev.nextCtx()
    );

    // 1) parseDeltaJsonlOps filtre strictement entityTable et opKind
    const maliciousJsonl = [
      JSON.stringify({
        opId: generateUuidV7(BASE_MS + 1),
        hlc: formatHlc({ physicalMs: BASE_MS + 1, counter: 0, deviceId: 'dev-evil' }),
        deviceId: 'dev-evil',
        entityTable: 'records; DROP TABLE spaces; --',
        entityId: alive.id,
        opKind: 'delete_tombstone',
        patch: {},
      }),
      JSON.stringify({
        opId: generateUuidV7(BASE_MS + 2),
        hlc: formatHlc({ physicalMs: BASE_MS + 2, counter: 0, deviceId: 'dev-evil' }),
        deviceId: 'dev-evil',
        entityTable: 'local_device_kv',
        entityId: 'device_id',
        opKind: 'delete_tombstone',
        patch: {},
      }),
      JSON.stringify({
        opId: generateUuidV7(BASE_MS + 3),
        hlc: formatHlc({ physicalMs: BASE_MS + 3, counter: 0, deviceId: 'dev-evil' }),
        deviceId: 'dev-evil',
        entityTable: 'records',
        entityId: alive.id,
        opKind: 'arbitrary_sql',
        patch: {},
      }),
      JSON.stringify({
        opId: generateUuidV7(BASE_MS + 4),
        hlc: formatHlc({ physicalMs: BASE_MS + 4, counter: 0, deviceId: 'dev-ok' }),
        deviceId: 'dev-ok',
        entityTable: 'records',
        entityId: alive.id,
        opKind: 'upsert_fields',
        patch: { title: 'Titre valide' },
      }),
    ].join('\n');

    const parsedOps = parseDeltaJsonlOps(utf8ToBytes(maliciousJsonl));
    assert.equal(parsedOps.length, 1);
    assert.equal(parsedOps[0].entityTable, 'records');
    assert.equal(parsedOps[0].opKind, 'upsert_fields');

    // 2) Défense en profondeur : applyRemoteSyncOps ignore toute table non autorisée
    const forgedTombstone: SyncJournalEntry = {
      opId: generateUuidV7(BASE_MS + 10),
      hlc: formatHlc({ physicalMs: BASE_MS + 10, counter: 0, deviceId: 'dev-evil' }),
      deviceId: 'dev-evil',
      actorUserId: null,
      entityTable: 'records WHERE 1=1; DROP TABLE spaces; --' as unknown as SyncJournalEntry['entityTable'],
      entityId: alive.id,
      opKind: 'delete_tombstone',
      patch: {},
      schemaVersion: 1,
      pushedMask: 1,
    };
    const forgedRes = applyRemoteSyncOps(dev.driver, [forgedTombstone], { now: dev.now });
    assert.equal(forgedRes.appliedCount, 0);
    assert.ok(getSpaceById(dev.driver, carnet.id) !== null);
    assert.ok(getRecordById(dev.driver, alive.id) !== null);

    // 3) P0.4 : édition de titre partielle (sans kind) sur une fiche purgée > 180 j -> ZÉRO résurrection
    const purgedId = generateUuidV7(BASE_MS - 10_000);
    const partialTitlePatch: SyncJournalEntry = {
      opId: generateUuidV7(BASE_MS + 20),
      hlc: formatHlc({ physicalMs: BASE_MS + 20, counter: 0, deviceId: 'dev-offline' }),
      deviceId: 'dev-offline',
      actorUserId: null,
      entityTable: 'records',
      entityId: purgedId,
      opKind: 'upsert_fields',
      patch: { title: 'Titre édité hors-ligne après purge 180 j', updatedAtMs: BASE_MS + 20 },
      schemaVersion: 1,
      pushedMask: 1,
    };
    const ghostRes = applyRemoteSyncOps(dev.driver, [partialTitlePatch], {
      allowCreateFromPartialPatch: false,
      now: dev.now,
    });
    assert.equal(ghostRes.appliedCount, 0);
    assert.equal(getRecordById(dev.driver, purgedId), null);

    // 4) P0.4 : propagation de vaultLocked dans handleSyncImportPack lors du rejeu local
    const pack = await exportDeltaSnapshotPack(dev.driver, nativeZipCodec, {
      deviceId: dev.deviceId,
      nowMs: dev.now(),
    });
    dev.advance(1_000);
    const localVaultRec = upsertRecord(
      dev.driver,
      {
        ownerCarnetId: carnet.id,
        title: 'Secret local non poussé',
        vaultScope: 'vault-locked-test',
        encryptedPayload: { alg: 'AES-GCM-256', iv: 'aXY=', ct: 'Y3Q=', keyId: 'k1' },
      },
      dev.nextCtx()
    );
    const importRes = await handleSyncImportPack(
      {
        requestId: generateUuidV7(dev.now()),
        kind: 'sync_import_pack',
        packBytes: pack.packBytes,
        expectedSha256: pack.sha256,
        replayUnpushedLocalOps: true,
        vaultLocked: true,
      },
      {
        runtimeAppVersion: '2.0.0.0',
        hlcClock: null,
        cachedDeviceId: dev.deviceId,
        lastQuickCheck: { status: 'ok' },
      },
      {
        requireDriver: () => dev.driver,
        requireZipCodec: () => nativeZipCodec,
        now: dev.now,
      }
    );
    assert.equal(importRes.ok, true);
    assert.equal(getRecordById(dev.driver, localVaultRec.id), null);
    const deferred = getDeviceKv<SyncJournalEntry[]>(dev.driver, SYNC_DEFERRED_VAULT_OPS_KV_KEY);
    assert.ok(Array.isArray(deferred) && deferred.some((op) => op.entityId === localVaultRec.id));
  } finally {
    dev.driver.close();
  }
});

test('P1.2 & P2.1 — Clés progress.delta_sync_* dans fr.json et métadonnées freshFh sur recréation SAF', async () => {
  // 1) Vérification des 8 clés i18n progress.delta_sync_*
  const frJson = JSON.parse(
    readFileSync(resolve(process.cwd(), 'src/i18n/fr.json'), 'utf8')
  ) as Record<string, string>;
  const expectedKeys = [
    'progress.delta_sync_start',
    'progress.delta_sync_import_pack',
    'progress.delta_sync_pull',
    'progress.delta_sync_apply',
    'progress.delta_sync_push',
    'progress.delta_sync_compact',
    'progress.delta_sync_done',
    'progress.delta_sync_cancelled',
  ];
  for (const key of expectedKeys) {
    assert.equal(typeof frJson[key], 'string', `Clé i18n manquante : ${key}`);
    assert.ok(frJson[key].trim().length > 0, `Traduction vide : ${key}`);
  }

  // 2) Vérification P2.1 : après recréation SAF dans backups/, les métadonnées proviennent de freshFh
  const fs = new MockSafFs({ rootName: 'Cami-Fresh-Fh', now: () => BASE_MS + 5_000 });
  fs.seedFile('backups/backup_2026-12-27_fresh.zip', 'OLD', { writeBlocked: true });
  const transport = new SafLocalSyncTransport({
    rootHandle: fs.getRootHandle(),
    idbStore: fs.idbStore,
    host: fs.createHostAdapter(),
    transportId: 'saf:fresh-fh',
    writeRetryDelayMs: 0,
  });
  const payload = utf8ToBytes('PK\x03\x04ZIP-PAYLOAD-FRESH-FH-NEW-SIZE');
  const meta = await transport.writeBackupZip('backup_2026-12-27_fresh.zip', payload);
  assert.equal(meta.savedInRootFallback, false);
  assert.equal(meta.byteSize, payload.byteLength);
  const readBack = await transport.readBackupZip('backup_2026-12-27_fresh.zip');
  assert.ok(readBack !== null);
  assert.equal(bytesToUtf8(readBack!), 'PK\x03\x04ZIP-PAYLOAD-FRESH-FH-NEW-SIZE');
});
