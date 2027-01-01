/**
 * @file src/__tests__/backupZip.test.ts
 * @description Tests d'intégration de la sauvegarde & restauration `.zip` double couche
 *   (`src/data-engine/backupZipExporter.ts` & `backupZipImporter.ts`) sur `node:sqlite`,
 *   avec injection de `nativeZipCodec` (`src/compute/zipEngine.ts`) par inversion de dépendance.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProgressEvent } from '../contracts/commands.ts';
import type { DataDictionaryLabelMap } from '../contracts/workers.ts';
import { compareHlc, createHlcClock } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { bytesToUtf8, nativeZipCodec, utf8ToBytes } from '../compute/zipEngine.ts';
import {
  CSV_UTF8_BOM,
  computeBackupDataSha256,
  escapeCsvCell,
  exportCanonicalBackupZip,
} from '../data-engine/backupZipExporter.ts';
import {
  BackupIntegrityError,
  importCanonicalBackupZip,
  inspectBackupZip,
} from '../data-engine/backupZipImporter.ts';
import { computeBytesSha256 } from '../data-engine/backupZipImportRestoreHelpers.ts';
import { parseMedia } from '../data-engine/backupZipMergeHelpers.ts';
import {
  deleteRecordTombstone,
  getLinksForRecord,
  getRecordById,
  queryRecordsPage,
  upsertLink,
  upsertRecord,
} from '../data-engine/recordsRepository.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import {
  getDeviceKv,
  getSpaceById,
  setDeviceKv,
  upsertSpace,
} from '../data-engine/spacesRepository.ts';
import { buildBackupCsvI18nLabels, createDataDictionary } from '../i18n/dataDictionary.ts';
import { createI18nService } from '../i18n/i18n.ts';
import { createNodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function createInitializedDb() {
  const driver = createNodeSqliteTestDriver();
  const init = initializeCanonicalDatabase(driver, { now: () => 1_765_000_000_000 });
  assert.equal(init.quickCheckStatus, 'ok');
  return driver;
}

function createFrenchDictionaryLabels(): DataDictionaryLabelMap {
  const i18n = createI18nService();
  return {
    ...createDataDictionary(i18n).resolveLabelMap({ carnetId: null }),
    ...buildBackupCsvI18nLabels(i18n),
  };
}

test('Backup ZIP — Export -> Inspection -> Réimport vierge : parité stricte, Unknown-Field Pass-Through, zéro local_device_kv et FTS hors vault', async () => {
  const srcDb = createInitializedDb();
  const dstDb = createInitializedDb();
  try {
    const devId = generateUuidV7(1_765_000_000_000);
    const clock = createHlcClock(devId, () => 1_765_000_100_000);
    const ctx = () => ({ deviceId: devId, hlc: clock.tick(), nowMs: 1_765_000_100_000 });

    setDeviceKv(srcDb, 'device_id', devId, 1_765_000_100_000);
    setDeviceKv(srcDb, 'secret_local_only_pref', { zoom: 125 }, 1_765_000_100_000);

    const carnet = upsertSpace(srcDb, {
      kind: 'carnet',
      name: 'Carnet Projet Jardin',
      templateId: 'tpl_jardin',
      payload: { tone: '3' },
      unknownFields: { futureSpaceProp: 'v3-keep' },
    }, ctx());

    const parent = upsertRecord(srcDb, {
      ownerCarnetId: carnet.id,
      title: 'Préparer la serre',
      statusCode: 'active',
      priorityCode: 'important',
      startLocal: '2026-12-20',
      facets: { notes: { texte: 'Installer les étagères en bois' } },
      unknownFields: { futureRecordFlag: 42 },
    }, ctx());

    const child = upsertRecord(srcDb, {
      ownerCarnetId: carnet.id,
      parentId: parent.id,
      title: 'Acheter les graines bio',
      statusCode: 'termine',
      priorityCode: 'normale',
    }, ctx());

    const link = upsertLink(srcDb, {
      scopeCarnetId: carnet.id,
      sourceId: parent.id,
      targetId: child.id,
      relationType: 'depends_on',
      meta: { roles: ['bloqueur'] },
      unknownFields: { futureLinkMeta: 'ok' },
    }, ctx());

    srcDb.exec(
      `INSERT INTO media_blobs (id, sha256, media_kind, mime_type, byte_size, storage_state, schema_version, hlc_updated)
       VALUES (?, ?, 'image', 'image/webp', 2048, 'local_only', 1, ?);`,
      [generateUuidV7(1_765_000_100_000), 'a'.repeat(64), clock.tick()]
    );

    const exportProgress: ProgressEvent[] = [];
    const exported = await exportCanonicalBackupZip(srcDb, nativeZipCodec, {
      dictionaryLabels: createFrenchDictionaryLabels(),
      now: new Date('2026-12-17T10:30:00.000Z'),
      onProgress: (ev) => exportProgress.push(ev),
    });

    assert.equal(exported.fileName, 'cami_v2_backup_2026-12-17.zip');
    assert.equal(exported.manifest.format_version, 2);
    assert.equal(exported.manifest.app_version, '2.0.0.0');
    assert.match(exported.manifest.sha256_data, /^[0-9a-f]{64}$/);
    assert.equal(exportProgress[0]?.percent, 0);
    assert.equal(exportProgress.at(-1)?.percent, 100);
    assert.equal(exportProgress.at(-1)?.done, true);

    // Vérifier absence totale de local_device_kv dans les fichiers data/ et vocabulaire propre dans LISEZ-MOI.txt
    const rawEntries = await nativeZipCodec.extractZip(exported.zipBytes);
    const byPath = new Map(rawEntries.map((e) => [e.path, bytesToUtf8(e.data)]));
    assert.ok(byPath.has('LISEZ-MOI.txt'));
    assert.ok(byPath.has('data/manifest.json'));
    assert.ok(byPath.has('data/spaces.jsonl'));
    assert.ok(byPath.has('data/records.jsonl'));
    assert.ok(byPath.has('data/links.jsonl'));
    assert.ok(byPath.has('data/media_blobs.jsonl'));
    assert.equal(byPath.get('data/spaces.jsonl')?.includes('secret_local_only_pref'), false);
    assert.equal(byPath.get('LISEZ-MOI.txt')?.toLowerCase().includes('tâche'), false);
    assert.equal(byPath.get('LISEZ-MOI.txt')?.includes('Carnet'), true);

    // Inspection préalable sans altérer dstDb
    const report = await inspectBackupZip(exported.zipBytes, nativeZipCodec);
    assert.equal(report.valid, true);
    assert.equal(report.counts.carnets, 1);
    assert.equal(report.counts.activeRecords, 2);
    assert.equal(report.counts.deletedRecords, 0);
    assert.equal(report.counts.links, 1);
    assert.equal(report.counts.mediaBlobs, 1);
    assert.equal(report.hasHumanCsv, true);
    assert.equal(report.hasDictionaryCsv, true);
    assert.equal(getSpaceById(dstDb, carnet.id), null);

    // Import sur base vierge
    const importProgress: ProgressEvent[] = [];
    const imported = await importCanonicalBackupZip(dstDb, exported.zipBytes, nativeZipCodec, {
      onProgress: (ev) => importProgress.push(ev),
    });
    assert.equal(imported.mode, 'smart_merge');
    assert.equal(imported.rebuiltFtsCount, 2);
    assert.equal(importProgress[0]?.percent, 0);
    assert.equal(importProgress.at(-1)?.percent, 100);

    const restoredCarnet = getSpaceById(dstDb, carnet.id);
    assert.ok(restoredCarnet);
    assert.equal(restoredCarnet.name, 'Carnet Projet Jardin');
    assert.deepEqual(restoredCarnet.unknownFields, { futureSpaceProp: 'v3-keep' });

    const restoredParent = getRecordById(dstDb, parent.id);
    assert.ok(restoredParent);
    assert.equal(restoredParent.title, 'Préparer la serre');
    assert.deepEqual(restoredParent.unknownFields, { futureRecordFlag: 42 });

    const restoredLinks = getLinksForRecord(dstDb, parent.id);
    assert.equal(restoredLinks.length, 1);
    assert.equal(restoredLinks[0].id, link.id);
    assert.deepEqual(restoredLinks[0].unknownFields, { futureLinkMeta: 'ok' });

    // FTS5 reconstruit et interrogeable
    const ftsPage = queryRecordsPage(dstDb, {
      ownerCarnetId: carnet.id,
      searchQuery: 'étagères',
      limit: 30,
      offset: 0,
    });
    assert.equal(ftsPage.totalCount, 1);
    assert.equal(ftsPage.items[0].id, parent.id);

    // Zéro fuite local_device_kv importée depuis srcDb
    assert.equal(getDeviceKv(dstDb, 'secret_local_only_pref'), undefined);
  } finally {
    srcDb.close();
    dstDb.close();
  }
});

test('Backup ZIP — Exclusion stricte des Carnets vault_scope des CSV par défaut (et déverrouillage RAM explicite)', async () => {
  const db = createInitializedDb();
  const dstDb = createInitializedDb();
  try {
    const devId = generateUuidV7(1_765_000_200_000);
    const clock = createHlcClock(devId, () => 1_765_000_200_000);
    const ctx = () => ({ deviceId: devId, hlc: clock.tick(), nowMs: 1_765_000_200_000 });

    const publicCarnet = upsertSpace(db, { kind: 'carnet', name: 'Courses' }, ctx());
    const vaultCarnet = upsertSpace(db, {
      kind: 'carnet',
      name: 'Coffre Médical',
      payload: { vault_keys: { keyId: 'k-vault-1' } },
    }, ctx());

    const publicRec = upsertRecord(db, { ownerCarnetId: publicCarnet.id, title: 'Acheter du pain' }, ctx());
    const vaultRec = upsertRecord(db, {
      ownerCarnetId: vaultCarnet.id,
      title: '[CHIFFRÉ]',
      vaultScope: vaultCarnet.id,
      encryptedPayload: { alg: 'AES-GCM-256', iv: 'aXYxMjM0NTY3ODkw', ct: 'Y2lwaGVydGV4dA==', keyId: 'k-vault-1' },
    }, ctx());

    upsertLink(db, {
      scopeCarnetId: vaultCarnet.id,
      sourceId: publicRec.id,
      targetId: vaultRec.id,
      relationType: 'references',
    }, { ...ctx(), targetIsVaultScoped: true });

    // Export par défaut : vault_scope présent chiffré dans data/records.jsonl, mais ABSENT des CSV humains
    const defaultExport = await exportCanonicalBackupZip(db, nativeZipCodec, {
      dictionaryLabels: createFrenchDictionaryLabels(),
    });
    assert.equal(defaultExport.excludedVaultCarnetsCount, 1);
    assert.equal(defaultExport.excludedVaultRecordsCount, 1);
    assert.equal(defaultExport.manifest.counts.vault_carnets, 1);
    assert.equal(defaultExport.manifest.counts.vault_records, 1);

    const extracted = await nativeZipCodec.extractZip(defaultExport.zipBytes);
    const files = new Map(extracted.map((e) => [e.path, bytesToUtf8(e.data)]));

    assert.equal(files.get('data/records.jsonl')?.includes(vaultRec.id), true);
    assert.equal(files.get('data/records.jsonl')?.includes('Y2lwaGVydGV4dA=='), true);
    assert.equal(files.get('lecture_humaine/elements.csv')?.includes(vaultRec.id), false);
    assert.equal(files.get('lecture_humaine/elements.csv')?.includes('Y2lwaGVydGV4dA=='), false);
    assert.equal(files.get('lecture_humaine/carnets.csv')?.includes('Coffre Médical'), false);
    assert.equal(files.get('lecture_humaine/liens.csv')?.includes(vaultRec.id), false);
    assert.equal(files.get('LISEZ-MOI.txt')?.includes('PROTÉGÉS PAR CODE PIN'), true);

    // Même si includeVaultCarnetsInHumanCsv=true SANS decryptedRecordsMap, aucun vault n'est mis en clair
    const blockedExport = await exportCanonicalBackupZip(db, nativeZipCodec, {
      includeVaultCarnetsInHumanCsv: true,
    });
    assert.equal(blockedExport.excludedVaultRecordsCount, 1);

    // Avec déverrouillage RAM explicite (decryptedRecordsMap) : inclus en clair dans elements.csv, chiffré dans data/
    const unlockedExport = await exportCanonicalBackupZip(db, nativeZipCodec, {
      includeVaultCarnetsInHumanCsv: true,
      decryptedRecordsMap: new Map([[vaultRec.id, { title: 'Ordonnance ophtalmo', facets: { sante: { praticien: 'Dr Martin' } } }]]),
    });
    const unlockedFiles = new Map((await nativeZipCodec.extractZip(unlockedExport.zipBytes)).map((e) => [e.path, bytesToUtf8(e.data)]));
    assert.equal(unlockedFiles.get('lecture_humaine/elements.csv')?.includes('Ordonnance ophtalmo'), true);
    assert.equal(unlockedFiles.get('lecture_humaine/elements.csv')?.includes('Dr Martin'), true);
    assert.equal(unlockedFiles.get('data/records.jsonl')?.includes('Ordonnance ophtalmo'), false);

    // À la réimportation, derived_fts n'indexe PAS le record vault_scope
    const res = await importCanonicalBackupZip(dstDb, defaultExport.zipBytes, nativeZipCodec);
    assert.equal(res.rebuiltFtsCount, 1);
    const ftsRows = dstDb.query<{ record_id: string }>('SELECT record_id FROM derived_fts;');
    assert.deepEqual(ftsRows.map((r) => r.record_id), [publicRec.id]);
  } finally {
    db.close();
    dstDb.close();
  }
});

test('Backup ZIP — CSV UTF-8 BOM, anti-formule Excel (=SUM(A1)), libellés DataDictionary et Dictionnaire sans champ orphelin', async () => {
  const db = createInitializedDb();
  try {
    const devId = generateUuidV7(1_765_000_300_000);
    const clock = createHlcClock(devId, () => 1_765_000_300_000);
    const ctx = () => ({ deviceId: devId, hlc: clock.tick(), nowMs: 1_765_000_300_000 });

    const carnet = upsertSpace(db, {
      kind: 'carnet',
      name: 'Budget Maison',
      payload: { enabledModules: ['priorites'] },
    }, ctx());
    upsertRecord(db, {
      ownerCarnetId: carnet.id,
      title: '=SUM(A1)',
      statusCode: 'termine',
      priorityCode: 'urgent',
      facets: {
        finances: { note: '+CMD|"calc"!A0', montant_texte: '120;50 €' },
      },
    }, ctx());

    const dictionaryLabels: DataDictionaryLabelMap = {
      ...createFrenchDictionaryLabels(),
      'record.title': { shortLabel: 'Intitulé', description: 'Nom libre de l’élément.' },
      'facets.finances.note': { shortLabel: 'Remarque budget', description: 'Observation financière libre.' },
      'facets.orphelin.inexistant': { shortLabel: 'Champ orphelin', description: 'Ne doit jamais apparaître.' },
    };

    const exported = await exportCanonicalBackupZip(db, nativeZipCodec, { dictionaryLabels });
    const extracted = await nativeZipCodec.extractZip(exported.zipBytes);
    const rawMap = new Map(extracted.map((e) => [e.path, e.data]));

    // Vérifier BOM UTF-8 (0xEF 0xBB 0xBF) sur chaque CSV
    for (const csvPath of ['lecture_humaine/carnets.csv', 'lecture_humaine/elements.csv', 'lecture_humaine/liens.csv', 'lecture_humaine/Dictionnaire_donnees.csv']) {
      const bytes = rawMap.get(csvPath);
      assert.ok(bytes, `${csvPath} doit exister`);
      assert.equal(bytes[0], 0xef);
      assert.equal(bytes[1], 0xbb);
      assert.equal(bytes[2], 0xbf);
      assert.equal(bytesToUtf8(bytes).startsWith(CSV_UTF8_BOM), true);
    }

    const elementsCsv = bytesToUtf8(rawMap.get('lecture_humaine/elements.csv')!);
    assert.equal(elementsCsv.includes("'=SUM(A1)"), true, 'La formule =SUM(A1) doit être neutralisée');
    assert.equal(elementsCsv.includes('"\'+CMD|""calc""!A0"'), true, 'La formule +CMD avec guillemets doit être neutralisée et échappée RFC 4180');
    assert.equal(elementsCsv.includes('"120;50 €"'), true, 'Le séparateur ; dans une cellule doit être protégé');
    assert.equal(elementsCsv.includes('Intitulé'), true, 'Titre de colonne injecté depuis DataDictionary');
    assert.equal(elementsCsv.includes('Remarque budget'), true);
    assert.equal(elementsCsv.includes('Budget Maison'), true, 'Nom humain du Carnet résolu');
    assert.equal(elementsCsv.includes('Terminé'), true, 'Libellé humain du statut résolu');
    assert.equal(elementsCsv.includes('Urgent'), true, 'Libellé humain de priorité résolu');
    assert.equal(escapeCsvCell('-1+2'), "'-1+2");
    assert.equal(escapeCsvCell('@HYPERLINK("x")'), "'@HYPERLINK(\"\"x\"\")".length > 0 ? `"'@HYPERLINK(""x"")"` : '');

    // Dictionnaire_donnees.csv : contient uniquement les champs réellement présents (zéro champ orphelin/absent)
    const dictCsv = bytesToUtf8(rawMap.get('lecture_humaine/Dictionnaire_donnees.csv')!);
    assert.equal(dictCsv.includes('Remarque budget'), true);
    assert.equal(dictCsv.includes('Champ orphelin'), false, 'Aucun champ orphelin du DataDictionary');
    assert.equal(dictCsv.includes('due_local'), false, 'Aucune colonne optionnelle absente (due_local)');
    assert.equal(dictCsv.includes('archived_at_ms'), false, 'Aucune colonne optionnelle absente (archived_at_ms)');
  } finally {
    db.close();
  }
});

test('Backup ZIP — smart_merge : ne ressuscite pas un élément supprimé par défaut, le ressuscite à HLC frais si restoreDeletedItems: true', async () => {
  const db = createInitializedDb();
  try {
    let now = 1_765_001_000_000;
    const devId = generateUuidV7(now);
    const clock = createHlcClock(devId, () => now);
    const ctx = () => ({ deviceId: devId, hlc: clock.tick(), nowMs: now });

    const carnet = upsertSpace(db, { kind: 'carnet', name: 'Personnel' }, ctx());
    const recKeep = upsertRecord(db, { ownerCarnetId: carnet.id, title: 'Version ancienne', facets: { notes: { a: 'v1' } } }, ctx());
    const recToDelete = upsertRecord(db, { ownerCarnetId: carnet.id, title: 'Élément à supprimer', statusCode: 'active' }, ctx());

    // Sauvegarde T1 alors que recToDelete est actif
    const backupT1 = await exportCanonicalBackupZip(db, nativeZipCodec);

    // À T2 : recKeep est modifié localement + recToDelete est supprimé (tombstone)
    now += 10_000;
    upsertRecord(db, { id: recKeep.id, title: 'Version locale récente', facets: { notes: { b: 'local-only' } } }, ctx());
    const deleteCtx = ctx();
    assert.equal(deleteRecordTombstone(db, recToDelete.id, deleteCtx), true);
    const tombstoneHlc = deleteCtx.hlc;

    // 1. smart_merge par défaut (restoreDeletedItems: false) : ne ressuscite PAS recToDelete et préserve recKeep plus récent
    const mergeDefault = await importCanonicalBackupZip(db, backupT1.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      now: () => now + 20_000,
    });
    assert.equal(mergeDefault.restoredCounts.resurrectedRecords, 0);
    assert.equal(mergeDefault.restoredCounts.skippedDeletedRecords, 1);
    assert.equal(getRecordById(db, recToDelete.id), null, 'L’élément supprimé ne doit pas être ressuscité par défaut');
    assert.equal(getRecordById(db, recKeep.id)?.title, 'Version locale récente', 'Le champ local plus récent est préservé');

    // 2. smart_merge avec restoreDeletedItems: true : ressuscite recToDelete à un HLC frais > tombstoneHlc et écrit sync_journal
    const mergeRevive = await importCanonicalBackupZip(db, backupT1.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      restoreDeletedItems: true,
      deviceId: devId,
      now: () => now + 30_000,
    });
    assert.equal(mergeRevive.restoredCounts.resurrectedRecords, 1);

    const revived = getRecordById(db, recToDelete.id);
    assert.ok(revived, 'L’élément supprimé doit être ressuscité lorsque restoreDeletedItems=true');
    assert.equal(revived.deletedAt, null);
    assert.equal(revived.trashedAtMs, null);
    assert.equal(revived.statusCode, 'active');
    assert.equal(compareHlc(revived.hlcUpdated, tombstoneHlc), 1, 'Le HLC ressuscité doit être strictement supérieur au tombstone');

    const syncRows = db.query<{ hlc: string; op_kind: string }>(
      'SELECT hlc, op_kind FROM sync_journal WHERE entity_id = ? ORDER BY hlc DESC;',
      [recToDelete.id]
    );
    assert.equal(syncRows[0]?.op_kind, 'upsert_fields');
    assert.equal(syncRows[0]?.hlc, revived.hlcUpdated, 'DeltaSync doit disposer de l’opération upsert_fields au HLC frais');
  } finally {
    db.close();
  }
});

test('Backup ZIP — full_replace : appelle onBeforeDestructiveReplace, restaure tout et préserve 100 % de local_device_kv', async () => {
  const srcDb = createInitializedDb();
  const dstDb = createInitializedDb();
  try {
    const devA = generateUuidV7(1_765_002_000_000);
    const clockA = createHlcClock(devA, () => 1_765_002_000_000);
    const ctxA = () => ({ deviceId: devA, hlc: clockA.tick(), nowMs: 1_765_002_000_000 });

    const carnetA = upsertSpace(srcDb, { kind: 'carnet', name: 'Sauvegarde Propre' }, ctxA());
    const recA = upsertRecord(srcDb, { ownerCarnetId: carnetA.id, title: 'Élément restauré' }, ctxA());
    const backup = await exportCanonicalBackupZip(srcDb, nativeZipCodec);

    // Préparer dstDb avec d'anciennes données + réglages locaux d'appareil précieux
    const devB = generateUuidV7(1_765_002_100_000);
    const clockB = createHlcClock(devB, () => 1_765_002_100_000);
    const ctxB = () => ({ deviceId: devB, hlc: clockB.tick(), nowMs: 1_765_002_100_000 });
    const oldCarnet = upsertSpace(dstDb, { kind: 'carnet', name: 'Ancien Carnet à écraser' }, ctxB());
    const oldRec = upsertRecord(dstDb, { ownerCarnetId: oldCarnet.id, title: 'Ancien élément' }, ctxB());
    setDeviceKv(dstDb, 'device_id', devB, 1_765_002_100_000);
    setDeviceKv(dstDb, 'zoom_prefs', { dataScalePct: 130, uiScalePct: 110, pinchEnabled: true }, 1_765_002_100_000);

    // Pré-vérifier qu'une opération obsolète existait dans sync_journal avant full_replace
    const staleSyncCountBefore = dstDb.queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM sync_journal;')?.c ?? 0;
    assert.ok(staleSyncCountBefore > 0, 'sync_journal doit contenir des entrées avant full_replace');

    let hookCalledBeforeClear = false;
    const res = await importCanonicalBackupZip(dstDb, backup.zipBytes, nativeZipCodec, {
      mode: 'full_replace',
      onBeforeDestructiveReplace: async () => {
        // La base destination doit encore contenir les anciennes données au moment du hook pré-restauration
        hookCalledBeforeClear = getRecordById(dstDb, oldRec.id) !== null;
      },
    });

    assert.equal(hookCalledBeforeClear, true, 'onBeforeDestructiveReplace doit être exécuté avant vidage');
    assert.equal(res.mode, 'full_replace');
    assert.equal(getRecordById(dstDb, oldRec.id), null, 'L’ancien élément doit être remplacé');
    assert.equal(getRecordById(dstDb, recA.id)?.title, 'Élément restauré');

    // P1.6 : sync_journal purgé pour empêcher tout rejeu d'opérations locales obsolètes dans DeltaSync
    const staleSyncCountAfter = dstDb.queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM sync_journal;')?.c ?? -1;
    assert.equal(staleSyncCountAfter, 0, 'sync_journal doit être vidé lors d’un full_replace');

    // Préservation intégrale de local_device_kv
    assert.equal(getDeviceKv(dstDb, 'device_id'), devB);
    assert.deepEqual(getDeviceKv(dstDb, 'zoom_prefs'), { dataScalePct: 130, uiScalePct: 110, pinchEnabled: true });
  } finally {
    srcDb.close();
    dstDb.close();
  }
});

test('Backup ZIP — Rejet propre sur sha256_data altéré et support AbortSignal', async () => {
  const db = createInitializedDb();
  const dstDb = createInitializedDb();
  try {
    const devId = generateUuidV7(1_765_003_000_000);
    const clock = createHlcClock(devId, () => 1_765_003_000_000);
    const ctx = () => ({ deviceId: devId, hlc: clock.tick(), nowMs: 1_765_003_000_000 });
    const carnet = upsertSpace(db, { kind: 'carnet', name: 'Test Intégrité' }, ctx());
    upsertRecord(db, { ownerCarnetId: carnet.id, title: 'Donnée sensible' }, ctx());

    const exported = await exportCanonicalBackupZip(db, nativeZipCodec);
    const entries = await nativeZipCodec.extractZip(exported.zipBytes);

    // Altérer sha256_data dans data/manifest.json
    const tamperedEntries = entries.map((e) => {
      if (e.path !== 'data/manifest.json') return { path: e.path, data: e.data };
      const parsed = JSON.parse(bytesToUtf8(e.data)) as Record<string, unknown>;
      parsed.sha256_data = '0'.repeat(64);
      return { path: e.path, data: utf8ToBytes(JSON.stringify(parsed)) };
    });
    const tamperedZip = await nativeZipCodec.createZip(tamperedEntries);

    await assert.rejects(
      () => inspectBackupZip(tamperedZip, nativeZipCodec),
      (err: unknown) => err instanceof BackupIntegrityError && err.code === 'CHECKSUM_MISMATCH'
    );

    let hookCalled = false;
    await assert.rejects(
      () => importCanonicalBackupZip(dstDb, tamperedZip, nativeZipCodec, {
        mode: 'full_replace',
        onBeforeDestructiveReplace: () => { hookCalled = true; },
      }),
      (err: unknown) => err instanceof BackupIntegrityError && err.code === 'CHECKSUM_MISMATCH'
    );
    assert.equal(hookCalled, false, 'Aucun hook destructif ne doit tourner si sha256_data échoue');

    // Vérifier support AbortSignal
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      () => importCanonicalBackupZip(dstDb, exported.zipBytes, nativeZipCodec, { signal: controller.signal }),
      (err: unknown) => err instanceof Error && err.name === 'AbortError'
    );
  } finally {
    db.close();
    dstDb.close();
  }
});

test('Backup ZIP P1.5 — transition clair->vault nettoie le clair, tombstone purge derived_field_values et résurrection link journalise sync_journal', async () => {
  const srcDb = createInitializedDb();
  const dstDb = createInitializedDb();
  try {
    const devA = generateUuidV7(1_765_004_000_000);
    const devB = generateUuidV7(1_765_004_000_500);
    const clockA = createHlcClock(devA, () => 1_765_004_000_000);
    const clockB = createHlcClock(devB, () => 1_765_004_100_000);
    const ctxA = () => ({ deviceId: devA, hlc: clockA.tick(), nowMs: 1_765_004_000_000 });
    const ctxB = () => ({ deviceId: devB, hlc: clockB.tick(), nowMs: 1_765_004_100_000 });

    const carnet = upsertSpace(srcDb, { kind: 'carnet', name: 'Carnet P1.5' }, ctxA());
    const recToVault = upsertRecord(
      srcDb,
      { ownerCarnetId: carnet.id, title: 'Titre en clair initial', startLocal: '2026-12-20', facets: { notes: { body: 'secret' } } },
      ctxA()
    );
    const recToDelete = upsertRecord(srcDb, { ownerCarnetId: carnet.id, title: 'À supprimer' }, ctxA());
    const link = upsertLink(
      srcDb,
      { scopeCarnetId: carnet.id, sourceId: recToVault.id, targetId: recToDelete.id, relationType: 'ref', meta: {} },
      ctxA()
    );

    // Répliquer l'état initial dans dstDb + insérer une valeur dérivée sur recToDelete + supprimer link sur dstDb
    const initialZip = await exportCanonicalBackupZip(srcDb, nativeZipCodec);
    await importCanonicalBackupZip(dstDb, initialZip.zipBytes, nativeZipCodec, { mode: 'full_replace' });
    dstDb.exec(
      `INSERT INTO derived_field_values (owner_carnet_id, field_key, record_id, val_text)
       VALUES (?, 'rollup:count', ?, '42');`,
      [carnet.id, recToDelete.id]
    );
    dstDb.exec(`UPDATE links SET deleted_at = ?, hlc_updated = ? WHERE id = ?;`, [
      clockB.tick(),
      clockB.tick(),
      link.id,
    ]);

    // Dans srcDb (HLC plus récent) : passer recToVault en vault_scope et supprimer recToDelete en tombstone
    upsertRecord(
      srcDb,
      {
        id: recToVault.id,
        ownerCarnetId: carnet.id,
        title: '',
        vaultScope: carnet.id,
        encryptedPayload: { alg: 'AES-GCM-256', iv: 'iv-v', ct: 'ct-v', keyId: 'k-v' },
      },
      ctxB()
    );
    deleteRecordTombstone(srcDb, recToDelete.id, ctxB());

    const updatedZip = await exportCanonicalBackupZip(srcDb, nativeZipCodec);

    // Passe 1 : smart_merge par défaut (restoreDeletedItems: false) -> clair->vault + tombstone purge derived_field_values
    const mergeDefault = await importCanonicalBackupZip(dstDb, updatedZip.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      deviceId: devB,
      now: () => 1_765_004_200_000,
    });
    assert.equal(mergeDefault.mode, 'smart_merge');

    // 1. Transition clair -> vault : zéro fuite en clair résiduelle
    const mergedVault = getRecordById(dstDb, recToVault.id);
    assert.equal(mergedVault?.vaultScope, carnet.id);
    assert.equal(mergedVault?.title, '');
    assert.equal(mergedVault?.startLocal, null);
    assert.deepEqual(mergedVault?.facets, {});

    // 2. Tombstone gagnant purge derived_field_values
    const dfvLeft = dstDb.query<{ field_key: string }>(
      'SELECT field_key FROM derived_field_values WHERE record_id = ?;',
      [recToDelete.id]
    );
    assert.equal(dfvLeft.length, 0, 'derived_field_values doit être purgé lors d’un tombstone entrant');

    // Passe 2 : smart_merge avec restoreDeletedItems: true -> résurrection du link supprimé localement + sync_journal
    await importCanonicalBackupZip(dstDb, updatedZip.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      restoreDeletedItems: true,
      deviceId: devB,
      now: () => 1_765_004_300_000,
    });
    const restoredLinks = getLinksForRecord(dstDb, recToVault.id);
    assert.equal(restoredLinks.some((l) => l.id === link.id && l.deletedAt === null), true);
    const linkJournal = dstDb.query<{ op_kind: string }>(
      `SELECT op_kind FROM sync_journal WHERE entity_table = 'links' AND entity_id = ?;`,
      [link.id]
    );
    assert.equal(linkJournal.some((row) => row.op_kind === 'upsert_fields'), true);
  } finally {
    srcDb.close();
    dstDb.close();
  }
});

test('Backup ZIP P1.7 — export sélectif filtré par carnetIds (isole uniquement les Carnets demandés)', async () => {
  const db = createInitializedDb();
  try {
    const devId = generateUuidV7(1_765_005_000_000);
    const clock = createHlcClock(devId, () => 1_765_005_000_000);
    const ctx = () => ({ deviceId: devId, hlc: clock.tick(), nowMs: 1_765_005_000_000 });

    const c1 = upsertSpace(db, { kind: 'carnet', name: 'Carnet Retenu' }, ctx());
    const c2 = upsertSpace(db, { kind: 'carnet', name: 'Carnet Exclu' }, ctx());
    const r1 = upsertRecord(db, { ownerCarnetId: c1.id, title: 'Élément Retenu' }, ctx());
    const r2 = upsertRecord(db, { ownerCarnetId: c2.id, title: 'Élément Exclu' }, ctx());
    upsertLink(db, { scopeCarnetId: c1.id, sourceId: r1.id, targetId: r1.id, relationType: 'self' }, ctx());
    upsertLink(db, { scopeCarnetId: c2.id, sourceId: r2.id, targetId: r2.id, relationType: 'self' }, ctx());

    const partial = await exportCanonicalBackupZip(db, nativeZipCodec, { carnetIds: [c1.id] });
    const report = await inspectBackupZip(partial.zipBytes, nativeZipCodec);
    assert.equal(report.valid, true);
    assert.equal(report.counts.carnets, 1);
    assert.equal(report.counts.activeRecords, 1);
    assert.equal(report.counts.links, 1);

    const files = new Map((await nativeZipCodec.extractZip(partial.zipBytes)).map((e) => [e.path, bytesToUtf8(e.data)]));
    assert.equal(files.get('data/spaces.jsonl')?.includes('Carnet Retenu'), true);
    assert.equal(files.get('data/spaces.jsonl')?.includes('Carnet Exclu'), false);
    assert.equal(files.get('data/records.jsonl')?.includes('Élément Retenu'), true);
    assert.equal(files.get('data/records.jsonl')?.includes('Élément Exclu'), false);
  } finally {
    db.close();
  }
});

test('Backup ZIP I.1/I.2 — round-trip priorityCode (null, faible, super, personnalisée) et colonnes CSV dédiées facets.core.{description,notes}', async () => {
  const srcDb = createInitializedDb();
  const dstDb = createInitializedDb();
  try {
    const devId = generateUuidV7(1_765_006_000_000);
    const clock = createHlcClock(devId, () => 1_765_006_000_000);
    const ctx = () => ({ deviceId: devId, hlc: clock.tick(), nowMs: 1_765_006_000_000 });

    const carnet = upsertSpace(srcDb, {
      kind: 'carnet',
      name: 'Carnet Priorités',
      payload: {
        enabledModules: ['priorites'],
        priorites: {
          customPriorities: [{ id: 'prio-vip', label: 'VIP Direction' }],
        },
      },
    }, ctx());

    const rNull = upsertRecord(srcDb, {
      ownerCarnetId: carnet.id,
      title: 'Sans priorité',
      priorityCode: null,
      facets: { core: { description: 'Résumé court', notes: 'Note interne' } },
    }, ctx());
    const rFaible = upsertRecord(srcDb, {
      ownerCarnetId: carnet.id,
      title: 'Basse priorité',
      priorityCode: 'faible',
    }, ctx());
    const rSuper = upsertRecord(srcDb, {
      ownerCarnetId: carnet.id,
      title: 'Alerte majeure',
      priorityCode: 'super',
    }, ctx());
    const rCustom = upsertRecord(srcDb, {
      ownerCarnetId: carnet.id,
      title: 'Demande VIP',
      priorityCode: null,
      facets: { priorites: { customPriorityId: 'prio-vip' } },
    }, ctx());

    const labels: DataDictionaryLabelMap = {
      ...createFrenchDictionaryLabels(),
      'facets.core.description': { shortLabel: 'Résumé', description: 'Description principale de la fiche.' },
    };

    // Par défaut (includeNotes: false) : la colonne Notes est omise des CSV humains
    const exportedDefault = await exportCanonicalBackupZip(srcDb, nativeZipCodec, { dictionaryLabels: labels });
    const defaultFiles = new Map(
      (await nativeZipCodec.extractZip(exportedDefault.zipBytes)).map((e) => [e.path, bytesToUtf8(e.data)])
    );
    assert.equal(defaultFiles.get('lecture_humaine/elements.csv')?.includes('Note interne'), false);
    assert.equal(defaultFiles.get('lecture_humaine/Dictionnaire_donnees.csv')?.includes('facets.core.notes'), false);

    // Avec includeNotes: true : la colonne Notes et son contenu apparaissent dans elements.csv et Dictionnaire
    const exported = await exportCanonicalBackupZip(srcDb, nativeZipCodec, {
      includeNotes: true,
      dictionaryLabels: labels,
    });
    const files = new Map((await nativeZipCodec.extractZip(exported.zipBytes)).map((e) => [e.path, bytesToUtf8(e.data)]));
    const elementsCsv = files.get('lecture_humaine/elements.csv') ?? '';
    const dictCsv = files.get('lecture_humaine/Dictionnaire_donnees.csv') ?? '';

    assert.equal(elementsCsv.includes('Faible'), true);
    assert.equal(elementsCsv.includes('Super Critique'), true);
    assert.equal(elementsCsv.includes('VIP Direction'), true);
    assert.equal(elementsCsv.includes('Résumé'), true);
    assert.equal(elementsCsv.includes('Notes'), true);
    assert.equal(elementsCsv.includes('Résumé court'), true);
    assert.equal(elementsCsv.includes('Note interne'), true);
    assert.equal(elementsCsv.includes('core — description'), false);
    assert.equal(elementsCsv.includes('core — notes'), false);
    assert.equal(dictCsv.includes('facets.core.description'), true);
    assert.equal(dictCsv.includes('facets.core.notes'), true);
    assert.equal(dictCsv.includes('Description principale de la fiche.'), true);

    const report = await inspectBackupZip(exported.zipBytes, nativeZipCodec);
    assert.equal(report.valid, true);
    assert.equal(report.counts.activeRecords, 4);

    await importCanonicalBackupZip(dstDb, exported.zipBytes, nativeZipCodec);
    assert.equal(getRecordById(dstDb, rNull.id)?.priorityCode, null);
    assert.equal(
      (getRecordById(dstDb, rNull.id)?.facets.core as Record<string, unknown> | undefined)?.description,
      'Résumé court'
    );
    assert.equal(
      (getRecordById(dstDb, rNull.id)?.facets.core as Record<string, unknown> | undefined)?.notes,
      'Note interne'
    );
    assert.equal(getRecordById(dstDb, rFaible.id)?.priorityCode, 'faible');
    assert.equal(getRecordById(dstDb, rSuper.id)?.priorityCode, 'super');
    assert.equal(getRecordById(dstDb, rCustom.id)?.priorityCode, null);
    assert.equal(
      (getRecordById(dstDb, rCustom.id)?.facets.priorites as Record<string, unknown> | undefined)?.customPriorityId,
      'prio-vip'
    );
  } finally {
    srcDb.close();
    dstDb.close();
  }
});

test('Backup ZIP I.9 — smart_merge Niveau 2 sur spaces.payload (device_profiles et acl fusionnés sans perte croisée)', async () => {
  const dbA = createInitializedDb();
  const dbB = createInitializedDb();
  try {
    const devA = generateUuidV7(1_765_007_000_000);
    const devB = generateUuidV7(1_765_007_001_000);
    const clockA = createHlcClock(devA, () => 1_765_007_000_000);
    const clockB = createHlcClock(devB, () => 1_765_007_002_000);
    const hlcA = clockA.tick();
    const hlcB = clockB.tick();
    const prefId = generateUuidV7(1_765_007_000_500);

    upsertSpace(dbA, {
      id: prefId,
      kind: 'app_global_preferences',
      name: 'Préférences globales',
      payload: {
        device_profiles: { devA: { label: 'PC Bureau', theme: 'dark' } },
        acl: { userA: { role: 'owner' } },
      },
    }, { deviceId: devA, hlc: hlcA, nowMs: 1_765_007_000_000 });

    upsertSpace(dbB, {
      id: prefId,
      kind: 'app_global_preferences',
      name: 'Préférences globales',
      payload: {
        device_profiles: { devB: { label: 'Téléphone', theme: 'light' } },
        acl: { userB: { role: 'editor' } },
      },
    }, { deviceId: devB, hlc: hlcB, nowMs: 1_765_007_002_000 });

    const zipFromA = await exportCanonicalBackupZip(dbA, nativeZipCodec);
    await importCanonicalBackupZip(dbB, zipFromA.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      deviceId: devB,
      now: () => 1_765_007_010_000,
    });

    const merged = getSpaceById(dbB, prefId);
    assert.ok(merged);
    assert.deepEqual(merged.payload.device_profiles, {
      devA: { label: 'PC Bureau', theme: 'dark' },
      devB: { label: 'Téléphone', theme: 'light' },
    });
    assert.deepEqual(merged.payload.acl, {
      userA: { role: 'owner' },
      userB: { role: 'editor' },
    });
  } finally {
    dbA.close();
    dbB.close();
  }
});

test('Backup ZIP négatifs — priorityCode invalide/null normalisé, rollback intact sur corruption/Abort et notes coffrées exclues des CSV', async () => {
  const srcDb = createInitializedDb();
  const dstDb = createInitializedDb();
  try {
    const devA = generateUuidV7(1_765_008_000_000);
    const devB = generateUuidV7(1_765_008_001_000);
    const clockA = createHlcClock(devA, () => 1_765_008_000_000);
    const clockB = createHlcClock(devB, () => 1_765_008_010_000);
    const ctxA = () => ({ deviceId: devA, hlc: clockA.tick(), nowMs: 1_765_008_000_000 });
    const ctxB = () => ({ deviceId: devB, hlc: clockB.tick(), nowMs: 1_765_008_010_000 });

    const pubCarnet = upsertSpace(srcDb, { kind: 'carnet', name: 'Public' }, ctxA());
    const vaultCarnet = upsertSpace(srcDb, {
      kind: 'carnet',
      name: 'Coffre Privé',
      payload: { vault_keys: { keyId: 'k-priv' } },
    }, ctxA());

    const recPrio = upsertRecord(srcDb, {
      ownerCarnetId: pubCarnet.id,
      title: 'Test priorité défensive',
      priorityCode: 'important',
    }, ctxA());
    const recVault = upsertRecord(srcDb, {
      ownerCarnetId: vaultCarnet.id,
      title: '[CHIFFRÉ]',
      vaultScope: vaultCarnet.id,
      encryptedPayload: { alg: 'AES-GCM-256', iv: 'iv', ct: 'ct', keyId: 'k-priv' },
      facets: { core: { notes: 'SECRET_NOTE_COFFREE' } },
    }, ctxA());

    // 1. Négatif : priorityCode invalide ("invalide_v99") normalisé en null sans crash SQLite
    const baseZip = await exportCanonicalBackupZip(srcDb, nativeZipCodec);
    const entries = await nativeZipCodec.extractZip(baseZip.zipBytes);
    const byPath = new Map(entries.map((e) => [e.path, e.data]));
    const recLines = bytesToUtf8(byPath.get('data/records.jsonl')!)
      .trim()
      .split('\n')
      .map((line) => {
        const obj = JSON.parse(line) as Record<string, unknown>;
        if (obj.id === recPrio.id) obj.priorityCode = 'invalide_v99';
        return JSON.stringify(obj);
      });
    const nextRecordsBytes = utf8ToBytes(`${recLines.join('\n')}\n`);
    const manifestObj = JSON.parse(bytesToUtf8(byPath.get('data/manifest.json')!)) as Record<string, unknown>;
    manifestObj.sha256_data = await computeBackupDataSha256({
      'data/spaces.jsonl': byPath.get('data/spaces.jsonl')!,
      'data/records.jsonl': nextRecordsBytes,
      'data/links.jsonl': byPath.get('data/links.jsonl')!,
      'data/media_blobs.jsonl': byPath.get('data/media_blobs.jsonl')!,
    });
    const invalidPrioZip = await nativeZipCodec.createZip([
      { path: 'data/manifest.json', data: utf8ToBytes(JSON.stringify(manifestObj)) },
      { path: 'data/spaces.jsonl', data: byPath.get('data/spaces.jsonl')! },
      { path: 'data/records.jsonl', data: nextRecordsBytes },
      { path: 'data/links.jsonl', data: byPath.get('data/links.jsonl')! },
      { path: 'data/media_blobs.jsonl', data: byPath.get('data/media_blobs.jsonl')! },
    ]);
    await importCanonicalBackupZip(dstDb, invalidPrioZip, nativeZipCodec);
    assert.equal(getRecordById(dstDb, recPrio.id)?.priorityCode, null);

    // Vérifier aussi que priorityCode: null plus récent écrase 'important' en smart_merge
    upsertRecord(dstDb, { id: recPrio.id, priorityCode: 'important' }, ctxA());
    upsertRecord(srcDb, { id: recPrio.id, priorityCode: null }, ctxB());
    const nullWinsZip = await exportCanonicalBackupZip(srcDb, nativeZipCodec);
    await importCanonicalBackupZip(dstDb, nullWinsZip.zipBytes, nativeZipCodec, { mode: 'smart_merge' });
    assert.equal(getRecordById(dstDb, recPrio.id)?.priorityCode, null);

    // 2. Négatif : archive corrompue (CHECKSUM_MISMATCH) ou AbortSignal -> dstDb inchangée
    const countBefore = dstDb.queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM records;')?.c ?? -1;
    const corruptZip = await nativeZipCodec.createZip(
      entries.map((e) =>
        e.path === 'data/records.jsonl' ? { path: e.path, data: utf8ToBytes('{"corrupt":true}\n') } : e
      )
    );
    await assert.rejects(
      () => importCanonicalBackupZip(dstDb, corruptZip, nativeZipCodec, { mode: 'full_replace' }),
      (err: unknown) => err instanceof BackupIntegrityError && err.code === 'CHECKSUM_MISMATCH'
    );
    const ac = new AbortController();
    ac.abort();
    await assert.rejects(
      () => importCanonicalBackupZip(dstDb, baseZip.zipBytes, nativeZipCodec, { signal: ac.signal }),
      (err: unknown) => err instanceof Error && err.name === 'AbortError'
    );
    assert.equal(dstDb.queryOne<{ c: number }>('SELECT COUNT(*) AS c FROM records;')?.c, countBefore);

    // 3. Négatif : élément coffré avec facets.core.notes jamais exposé dans elements.csv verrouillé
    const elementsCsv = bytesToUtf8(byPath.get('lecture_humaine/elements.csv')!);
    assert.equal(elementsCsv.includes(recVault.id), false);
    assert.equal(elementsCsv.includes('SECRET_NOTE_COFFREE'), false);
    assert.equal(elementsCsv.includes('Notes'), false);
  } finally {
    srcDb.close();
    dstDb.close();
  }
});

test('Backup ZIP C5-1 — device_preferences.json (sans fuite OAuth), binaires medias/ vérifiés SHA-256 et parseMedia unknownFields', async () => {
  const srcDb = createInitializedDb();
  const dstDb = createInitializedDb();
  try {
    const devId = generateUuidV7(1_765_009_000_000);
    const clock = createHlcClock(devId, () => 1_765_009_000_000);
    const ctx = () => ({ deviceId: devId, hlc: clock.tick(), nowMs: 1_765_009_000_000 });

    setDeviceKv(srcDb, 'device_settings', {
      theme: 'dark',
      density: 'compact',
      zoomPrefs: { dataScalePct: 115, uiScalePct: 105, pinchEnabled: true },
      oauthToken: 'SECRET_OAUTH_TOKEN',
      accessToken: 'ya29.forbidden-token',
      refresh_token: '1//forbidden-refresh',
    }, 1_765_009_000_000);
    setDeviceKv(srcDb, 'google_drive_oauth', { accessToken: 'SECRET_DRIVE_TOKEN' }, 1_765_009_000_000);

    const carnet = upsertSpace(srcDb, { kind: 'carnet', name: 'Carnet Médias' }, ctx());
    upsertRecord(srcDb, { ownerCarnetId: carnet.id, title: 'Photo plante' }, ctx());

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 42, 99]);
    const mediaSha = await computeBytesSha256(pngBytes);
    const mediaId = generateUuidV7(1_765_009_000_010);
    const mediaHlc = clock.tick();
    srcDb.exec(
      `INSERT INTO media_blobs (id, sha256, media_kind, mime_type, byte_size, storage_state, schema_version, hlc_updated)
       VALUES (?, ?, 'image', 'image/png', ?, 'local_only', 1, ?);`,
      [mediaId, mediaSha, pngBytes.byteLength, mediaHlc]
    );

    const exported = await exportCanonicalBackupZip(srcDb, nativeZipCodec, {
      mediaBinaries: new Map([[mediaSha, pngBytes]]),
      dictionaryLabels: createFrenchDictionaryLabels(),
    });

    const entries = await nativeZipCodec.extractZip(exported.zipBytes);
    const byPath = new Map(entries.map((e) => [e.path, e.data]));
    const prefsText = bytesToUtf8(byPath.get('data/device_preferences.json')!);
    const prefsParsed = JSON.parse(prefsText) as { comfort_prefs?: Record<string, unknown> };
    assert.equal(prefsParsed.comfort_prefs?.theme, 'dark');
    assert.equal(prefsParsed.comfort_prefs?.density, 'compact');
    assert.equal(prefsText.includes('SECRET_OAUTH_TOKEN'), false, 'Aucun token OAuth ne doit fuiter');
    assert.equal(prefsText.includes('ya29.forbidden-token'), false);
    assert.equal(prefsText.includes('forbidden-refresh'), false);
    assert.equal(prefsText.includes('SECRET_DRIVE_TOKEN'), false);

    const mediaPath = `medias/${mediaSha}.png`;
    assert.ok(byPath.has(mediaPath), 'Le binaire média doit être inclus sous medias/<sha256>.<ext>');

    const report = await inspectBackupZip(exported.zipBytes, nativeZipCodec);
    assert.equal(report.hasDevicePreferences, true);
    assert.equal(report.mediaBinariesCount, 1);

    // Import avec mediaStore injectable + vérification restauration device_settings sans secret
    const writtenMedias = new Map<string, Uint8Array>();
    await importCanonicalBackupZip(dstDb, exported.zipBytes, nativeZipCodec, {
      mode: 'full_replace',
      mediaStore: {
        writeMedia: async (archivePath, bytes) => {
          writtenMedias.set(archivePath, bytes);
        },
      },
    });
    assert.deepEqual(writtenMedias.get(mediaPath), pngBytes);
    const restoredPrefs = getDeviceKv(dstDb, 'device_settings') as Record<string, unknown>;
    assert.equal(restoredPrefs.theme, 'dark');
    assert.equal(restoredPrefs.density, 'compact');
    assert.equal(restoredPrefs.oauthToken, undefined);
    assert.equal(getDeviceKv(dstDb, 'google_drive_oauth'), undefined);

    // Rejet strict sur SHA-256 binaire corrompu (inspect & import, zéro mutation)
    const tamperedBytes = new Uint8Array(pngBytes);
    tamperedBytes[tamperedBytes.length - 1] ^= 0xff;
    const tamperedZip = await nativeZipCodec.createZip(
      entries.map((e) => (e.path === mediaPath ? { path: e.path, data: tamperedBytes } : { path: e.path, data: e.data }))
    );
    await assert.rejects(
      () => inspectBackupZip(tamperedZip, nativeZipCodec),
      (err: unknown) => err instanceof BackupIntegrityError && err.code === 'CHECKSUM_MISMATCH'
    );
    const writtenOnTamper = new Map<string, Uint8Array>();
    await assert.rejects(
      () => importCanonicalBackupZip(dstDb, tamperedZip, nativeZipCodec, {
        mode: 'smart_merge',
        mediaStore: { writeMedia: async (p, b) => { writtenOnTamper.set(p, b); } },
      }),
      (err: unknown) => err instanceof BackupIntegrityError && err.code === 'CHECKSUM_MISMATCH'
    );
    assert.equal(writtenOnTamper.size, 0, 'Aucun binaire ne doit être écrit si le SHA-256 échoue');

    // Pass-Through unknownFields sur parseMedia
    const parsedMedia = parseMedia({
      id: mediaId,
      sha256: mediaSha,
      mediaKind: 'image',
      mimeType: 'image/png',
      byteSize: pngBytes.byteLength,
      storageState: 'local_only',
      schemaVersion: 1,
      hlcUpdated: mediaHlc,
      futureExifTag: 'CamiLens-v3',
      nestedExtra: { iso: 200 },
    });
    assert.deepEqual(parsedMedia.unknownFields, {
      futureExifTag: 'CamiLens-v3',
      nestedExtra: { iso: 200 },
    });
  } finally {
    srcDb.close();
    dstDb.close();
  }
});

test('Backup ZIP C5-12 & C6-1 — Priorité gardée par brique, recurrenceOriginKey exporté, notes off par défaut et zéro libellé FR en dur', async () => {
  const db = createInitializedDb();
  try {
    const devId = generateUuidV7(1_765_010_000_000);
    const clock = createHlcClock(devId, () => 1_765_010_000_000);
    const ctx = () => ({ deviceId: devId, hlc: clock.tick(), nowMs: 1_765_010_000_000 });

    // Carnet SANS brique priorites activée
    const carnet = upsertSpace(db, {
      kind: 'carnet',
      name: 'Journal Quotidien',
      payload: { enabledModules: ['notes'] },
    }, ctx());
    upsertRecord(db, {
      ownerCarnetId: carnet.id,
      title: 'Relevé compteur',
      statusCode: 'active',
      priorityCode: 'urgent',
      recurrenceOriginKey: 'rec-origin-compteur-01',
      facets: {
        core: {
          notes: 'Note privée par défaut absente',
        },
      },
    }, ctx());

    const englishLabels: DataDictionaryLabelMap = {
      'record.owner_carnet_id': { shortLabel: 'Notebook', description: 'Parent notebook.' },
      'record.title': { shortLabel: 'Title', description: 'Record title.' },
      'record.status_code': { shortLabel: 'Status', description: 'Record status.' },
      'record.priority_code': { shortLabel: 'Priority', description: 'Priority level.' },
      'record.recurrence_origin_key': {
        shortLabel: 'Recurrence key',
        description: 'Stable recurrence origin key.',
      },
      'export.csv.readme_title': { shortLabel: 'CAMI OPEN ARCHIVE (V2)', description: '' },
      'status.active': { shortLabel: 'Active', description: '' },
    };

    const exported = await exportCanonicalBackupZip(db, nativeZipCodec, {
      dictionaryLabels: englishLabels,
    });
    const files = new Map((await nativeZipCodec.extractZip(exported.zipBytes)).map((e) => [e.path, bytesToUtf8(e.data)]));
    const elementsCsv = files.get('lecture_humaine/elements.csv') ?? '';
    const dictCsv = files.get('lecture_humaine/Dictionnaire_donnees.csv') ?? '';
    const readme = files.get('LISEZ-MOI.txt') ?? '';

    // 1. Priorité strictement absente quand brique priorites désactivée
    assert.equal(elementsCsv.includes('Priority'), false);
    assert.equal(elementsCsv.includes('Priorité'), false);
    assert.equal(dictCsv.includes('priority_code'), false);

    // 2. recurrenceOriginKey présent dans elements.csv et Dictionnaire_donnees.csv
    assert.equal(elementsCsv.includes('Recurrence key'), true);
    assert.equal(elementsCsv.includes('rec-origin-compteur-01'), true);
    assert.equal(dictCsv.includes('recurrenceOriginKey'), true);

    // 3. Notes absentes par défaut
    assert.equal(elementsCsv.includes('Note privée par défaut absente'), false);
    assert.equal(dictCsv.includes('facets.core.notes'), false);

    // 4. Zéro libellé FR en dur lorsque dictionaryLabels est non-FR
    assert.equal(readme.includes('CAMI OPEN ARCHIVE (V2)'), true);
    assert.equal(readme.includes('SAUVEGARDE'), false);
    assert.equal(elementsCsv.includes('Notebook'), true);
    assert.equal(elementsCsv.includes('Statut'), false);
  } finally {
    db.close();
  }
});
