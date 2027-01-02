/**
 * @file src/__tests__/carnetsHubAndSmartMerge.test.ts
 * @description Tests de non-régression pour :
 *   1. La vue « Mes Carnets » (`carnetsHubScreen`), le chevron/compteur du sélecteur
 *      d'en-tête `5A` et le maintien du popover ouvert lors d'une mise à jour synchro.
 *   2. La « Fusion intelligente » (`smart_merge`) : journalisation complète dans
 *      `sync_journal`, compteurs exacts (ajoutés / ignorés / inchangés / ressuscités),
 *      bilan utilisateur `buildBackupRestoreToast` et sortie de `homeMode` après import.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import type { BackupZipInspectionSummary } from '../contracts/store.ts';
import { createHlcClock } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { nativeZipCodec } from '../compute/zipEngine.ts';
import { exportCanonicalBackupZip } from '../data-engine/backupZipExporter.ts';
import { importCanonicalBackupZip } from '../data-engine/backupZipImporter.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { deleteRecordTombstone, upsertRecord, getRecordById } from '../data-engine/recordsRepository.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import {
  deleteCarnetZeroTrace,
  getDeviceKv,
  getSpaceById,
  listSpacesByKind,
  setDeviceKv,
  upsertSpace,
} from '../data-engine/spacesRepository.ts';
import { createI18nService } from '../i18n/i18n.ts';
import {
  buildBackupRestoreToast,
  openBackupZipModal,
  type BackupExportRequestParams,
} from '../renderer/shellBackupHelpers.ts';
import { createCarnetsHubScreen } from '../ui-kit/carnetsHubScreen.ts';
import { createHeaderOptionM1 } from '../ui-kit/headerOptionM1.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { installDomHarness } from './helpers/domTestHarness.ts';
import { createNodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function createDb() {
  const driver = createNodeSqliteTestDriver();
  initializeCanonicalDatabase(driver);
  return driver;
}

test('Vue Mes Carnets — liste tous les Carnets, ouvre le Carnet choisi et expose réglages/création', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const opened: string[] = [];
    const settingsOpened: string[] = [];
    let createdCount = 0;
    let backupCount = 0;

    const hub = createCarnetsHubScreen({
      carnets: [
        { id: 'c1', name: 'Carnet Perso', iconId: '1B', toneId: '1' },
        { id: 'c2', name: 'Carnet Pro', iconId: '2B', toneId: '3', categoryId: 'Travail', categoryLabel: 'Travail' },
        { id: 'c3', name: 'Carnet Maison', iconId: '4B', toneId: '2', categoryId: 'Pro' },
      ],
      activeCarnetId: 'c1',
      userProfile: { categoryOverrides: { c3: 'Maison' } },
      categoryLabels: { Travail: 'Travail', Maison: 'Maison' },
      doc,
      onOpenCarnet: (id) => opened.push(id),
      onOpenCarnetSettings: (id) => settingsOpened.push(id),
      onCreateCarnet: () => { createdCount += 1; },
      onOpenBackupModal: () => { backupCount += 1; },
    });
    hub.mount(doc.body);

    const cards = doc.querySelectorAll('[data-hub-carnet-id]');
    assert.equal(cards.length, 3, 'Les 3 Carnets doivent être listés');

    // Groupes par catégorie : Maison, Travail, puis Sans catégorie (__none__) en dernier
    const groups = Array.from(doc.querySelectorAll('[data-hub-category-group]'));
    assert.deepEqual(
      groups.map((g) => g.getAttribute('data-hub-category-group')),
      ['Maison', 'Travail', '__none__']
    );
    assert.ok(doc.querySelector('[data-hub-category-group="Maison"] [data-hub-carnet-id="c3"]'));

    // Repli / dépli du groupe Travail
    const travailToggle = doc.querySelector('[data-hub-category-group="Travail"] .cami-carnets-hub-group-toggle') as HTMLElement | null;
    const travailList = doc.querySelector('[data-hub-category-group="Travail"] .cami-carnets-hub-group-list') as HTMLElement | null;
    assert.ok(travailToggle && travailList);
    assert.equal(travailToggle.getAttribute('aria-expanded'), 'true');
    assert.equal(Boolean(travailList.hidden), false);
    assert.equal(travailList.hasAttribute('hidden'), false);
    travailToggle.click();
    assert.equal(travailToggle.getAttribute('aria-expanded'), 'false');
    assert.equal(travailList.hidden, true);
    assert.equal(travailList.hasAttribute('hidden'), true);
    travailToggle.click();
    assert.equal(travailToggle.getAttribute('aria-expanded'), 'true');
    assert.equal(travailList.hidden, false);
    assert.equal(travailList.hasAttribute('hidden'), false);

    const openC2 = doc.querySelector('[data-hub-open-carnet="c2"]') as HTMLElement | null;
    assert.ok(openC2, 'Bouton ouverture du 2e Carnet présent');
    openC2.click();
    assert.deepEqual(opened, ['c2']);

    const settingsC2 = doc.querySelector('[data-hub-settings-carnet="c2"]') as HTMLElement | null;
    assert.ok(settingsC2, 'Bouton réglages du 2e Carnet présent');
    assert.ok(settingsC2.querySelector('svg'), 'Le bouton réglages doit rendre une icône SVG Clay 3D');
    assert.equal((hub.element.textContent ?? '').includes('⚙'), false, 'Zéro caractère texte ⚙ dans le Hub');
    settingsC2.click();
    assert.deepEqual(settingsOpened, ['c2']);

    (doc.querySelector('[data-hub-action="create-carnet"]') as HTMLElement).click();
    (doc.querySelector('[data-hub-action="open-backup"]') as HTMLElement).click();
    assert.equal(createdCount, 1);
    assert.equal(backupCount, 1);
    hub.unmount();
  } finally {
    harness.cleanup();
  }
});

test('En-tête 5A — affiche le compteur + chevron ▾ et ne ferme pas le sélecteur sur mise à jour synchro', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc,
    });
    const selected: string[] = [];
    const header = createHeaderOptionM1({
      activeCarnet: { id: 'c1', name: 'Carnet 1', iconId: '1B', toneId: '1' },
      carnets: [
        { id: 'c1', name: 'Carnet 1', iconId: '1B', toneId: '1' },
        { id: 'c2', name: 'Carnet 2', iconId: '2B', toneId: '2' },
      ],
      securityState: 'unsecured',
      stack,
      doc,
      onSelectCarnet: (id) => selected.push(id),
    });
    header.mount(doc.body);

    const trigger = doc.querySelector('[data-selector-trigger="5A"]') as HTMLElement | null;
    assert.ok(trigger, 'Cartouche 5A présent');
    assert.equal(trigger.querySelector('[data-carnets-count="2"]')?.textContent, '(2)');
    assert.equal(trigger.querySelector('.cami-header-cartouche-chevron')?.textContent, '▾');

    // Ouvrir le sélecteur 5A
    trigger.click();
    assert.ok(doc.querySelector('[data-selector-5a="true"]'), 'Le sélecteur 5A est ouvert');

    // Simuler une mise à jour d'état de synchronisation Google Drive pendant que le popover est ouvert
    header.update({
      authState: { isAuthenticated: true, label: 'user@example.com' },
      syncStatus: {
        transport: 'google_drive',
        state: 'syncing',
        lastSuccessAtMs: null,
        pendingOpsCount: 3,
      },
    });
    assert.ok(
      doc.querySelector('[data-selector-5a="true"]'),
      'Le sélecteur 5A doit rester ouvert pendant une mise à jour auth/sync'
    );

    const opt2 = doc.querySelector('[data-selector-5a="true"] [data-carnet-id="c2"]') as HTMLElement | null;
    assert.ok(opt2, 'Le 2e Carnet est sélectionnable');
    opt2.click();
    assert.deepEqual(selected, ['c2']);

    header.unmount();
  } finally {
    harness.cleanup();
  }
});

test('Fusion intelligente (smart_merge) — journalise les nouveaux Carnets/éléments et gère suppressions + bilans', async () => {
  const srcDb = createDb();
  const dstDb = createDb();
  try {
    let now = 1_766_000_000_000;
    const devA = generateUuidV7(now);
    const clockA = createHlcClock(devA, () => now);
    const ctxA = () => ({ deviceId: devA, hlc: clockA.tick(), nowMs: now });

    const carnet1 = upsertSpace(srcDb, { kind: 'carnet', name: 'Carnet Principal' }, ctxA());
    const carnet2 = upsertSpace(srcDb, { kind: 'carnet', name: 'Carnet Secondaire' }, ctxA());
    const rec1 = upsertRecord(srcDb, { ownerCarnetId: carnet1.id, title: 'Tâche 1' }, ctxA());
    const rec2 = upsertRecord(srcDb, { ownerCarnetId: carnet2.id, title: 'Tâche 2' }, ctxA());

    const backup = await exportCanonicalBackupZip(srcDb, nativeZipCodec);

    // 1. Import smart_merge dans une base vierge -> journalise les 2 Carnets + 2 éléments pour DeltaSync/Drive
    const mergeFresh = await importCanonicalBackupZip(dstDb, backup.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      now: () => now + 5_000,
    });
    assert.equal(mergeFresh.restoredCounts.carnets, 2);
    assert.equal(mergeFresh.restoredCounts.records, 2);
    assert.equal(listSpacesByKind(dstDb, 'carnet').length, 2);
    assert.equal(getRecordById(dstDb, rec2.id)?.title, 'Tâche 2');

    const pushedOps = dstDb.query<{ entity_table: string; entity_id: string }>(
      'SELECT entity_table, entity_id FROM sync_journal WHERE pushed_mask = 0;'
    );
    assert.ok(
      pushedOps.some((op) => op.entity_table === 'spaces' && op.entity_id === carnet2.id),
      'Le nouveau Carnet fusionné doit être journalisé pour Google Drive'
    );
    assert.ok(
      pushedOps.some((op) => op.entity_table === 'records' && op.entity_id === rec2.id),
      'Le nouvel élément fusionné doit être journalisé pour Google Drive'
    );

    // 2. Ré-import identique -> 0 changement net, unchanged === reconciled, bilan explicite
    const mergeNoop = await importCanonicalBackupZip(dstDb, backup.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      now: () => now + 10_000,
    });
    assert.equal(mergeNoop.restoredCounts.carnets, 2);
    assert.equal(mergeNoop.restoredCounts.unchangedCarnets, 2);
    assert.equal(mergeNoop.restoredCounts.records, 2);
    assert.equal(mergeNoop.restoredCounts.unchangedRecords, 2);
    const noopToast = buildBackupRestoreToast('smart_merge', mergeNoop.restoredCounts);
    assert.equal(noopToast.titleKey, 'workspace.backup_merge_noop_title');
    assert.equal(noopToast.params.carnets, 0);
    assert.equal(noopToast.params.records, 0);

    // 3. Suppression du Carnet 2 localement puis smart_merge par défaut -> ignoré et signalé explicitement
    now += 20_000;
    const devB = generateUuidV7(now);
    const clockB = createHlcClock(devB, () => now);
    deleteCarnetZeroTrace(dstDb, carnet2.id, { deviceId: devB, hlc: clockB.tick(), nowMs: now });
    assert.equal(getSpaceById(dstDb, carnet2.id), null);

    const mergeSkipped = await importCanonicalBackupZip(dstDb, backup.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      restoreDeletedItems: false,
      now: () => now + 5_000,
    });
    assert.equal(mergeSkipped.restoredCounts.carnets, 1, 'Seul le Carnet actif existant est réconcilié, pas le Carnet ignoré');
    assert.equal(mergeSkipped.restoredCounts.unchangedCarnets, 1);
    assert.equal(mergeSkipped.restoredCounts.skippedDeletedCarnets, 1);
    assert.equal(mergeSkipped.restoredCounts.skippedDeletedRecords, 1);
    assert.equal(getSpaceById(dstDb, carnet2.id), null);
    const skippedToast = buildBackupRestoreToast('smart_merge', mergeSkipped.restoredCounts);
    assert.equal(skippedToast.whyKey, 'workspace.backup_merge_skipped_deleted_why');
    assert.equal(skippedToast.params.carnets, 0);
    assert.equal(skippedToast.params.records, 0);
    assert.equal(skippedToast.params.skipped, 2);

    // 4. smart_merge avec restoreDeletedItems: true -> ressuscite Carnet 2 + Tâche 2 avec patch complet
    const mergeRevive = await importCanonicalBackupZip(dstDb, backup.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      restoreDeletedItems: true,
      deviceId: devB,
      now: () => now + 15_000,
    });
    assert.equal(mergeRevive.restoredCounts.resurrectedCarnets, 1);
    assert.equal(mergeRevive.restoredCounts.resurrectedRecords, 1);
    assert.equal(getSpaceById(dstDb, carnet2.id)?.name, 'Carnet Secondaire');
    assert.equal(getRecordById(dstDb, rec2.id)?.title, 'Tâche 2');
    assert.equal(getRecordById(dstDb, rec1.id)?.title, 'Tâche 1');
  } finally {
    srcDb.close();
    dstDb.close();
  }
});

test('Backup ZIP C5-2 — smart_merge journalise delete_tombstone sur suppression gagnante et restaure preTrashStatus à la résurrection', async () => {
  const srcDb = createDb();
  const dstDb = createDb();
  try {
    let now = 1_766_100_000_000;
    const devA = generateUuidV7(now);
    const devB = generateUuidV7(now + 100);
    const clockA = createHlcClock(devA, () => now);
    const clockB = createHlcClock(devB, () => now + 500);
    const ctxA = () => ({ deviceId: devA, hlc: clockA.tick(), nowMs: now });
    const ctxB = () => ({ deviceId: devB, hlc: clockB.tick(), nowMs: now });

    const carnet = upsertSpace(srcDb, { kind: 'carnet', name: 'Suivi Chantier' }, ctxA());
    const recPreTrash = upsertRecord(srcDb, {
      ownerCarnetId: carnet.id,
      title: 'Commande matériaux',
      statusCode: 'en_attente',
      facets: { core: { preTrashStatus: 'en_attente' } },
    }, ctxA());
    const recFallback = upsertRecord(srcDb, {
      ownerCarnetId: carnet.id,
      title: 'Relance artisan',
      statusCode: 'active',
    }, ctxA());
    const recIncomingDelete = upsertRecord(srcDb, {
      ownerCarnetId: carnet.id,
      title: 'Brouillon obsolète',
      statusCode: 'active',
    }, ctxA());

    // État initial répliqué sur dstDb
    const initialZip = await exportCanonicalBackupZip(srcDb, nativeZipCodec);
    await importCanonicalBackupZip(dstDb, initialZip.zipBytes, nativeZipCodec, { mode: 'full_replace' });

    // 1. Suppression gagnante entrante : srcDb supprime recIncomingDelete à HLC plus récent
    now += 15_000;
    assert.equal(deleteRecordTombstone(srcDb, recIncomingDelete.id, ctxA()), true);
    const withDeletionZip = await exportCanonicalBackupZip(srcDb, nativeZipCodec);

    await importCanonicalBackupZip(dstDb, withDeletionZip.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      deviceId: devB,
      now: () => now + 1_000,
    });
    assert.equal(getRecordById(dstDb, recIncomingDelete.id), null);
    const tombstones = dstDb.query<{ op_kind: string; entity_id: string }>(
      `SELECT op_kind, entity_id FROM sync_journal WHERE entity_table = 'records' AND entity_id = ?;`,
      [recIncomingDelete.id]
    );
    assert.equal(
      tombstones.some((row) => row.op_kind === 'delete_tombstone'),
      true,
      'Une suppression gagnante en smart_merge doit journaliser delete_tombstone dans sync_journal'
    );

    // 2. Suppression locale de recPreTrash (avec preTrashStatus) et recFallback (sans) -> résurrection
    now += 20_000;
    assert.equal(deleteRecordTombstone(dstDb, recPreTrash.id, ctxB()), true);
    assert.equal(deleteRecordTombstone(dstDb, recFallback.id, ctxB()), true);

    await importCanonicalBackupZip(dstDb, initialZip.zipBytes, nativeZipCodec, {
      mode: 'smart_merge',
      restoreDeletedItems: true,
      deviceId: devB,
      now: () => now + 5_000,
    });
    const revivedPreTrash = getRecordById(dstDb, recPreTrash.id);
    const revivedFallback = getRecordById(dstDb, recFallback.id);
    assert.equal(revivedPreTrash?.statusCode, 'en_attente', 'preTrashStatus doit être restauré');
    assert.equal(revivedFallback?.statusCode, 'active', 'Repli active si preTrashStatus absent');
  } finally {
    srcDb.close();
    dstDb.close();
  }
});

test('Backup ZIP C5-2 — DataWorker full_replace déclenche writePreMigrationSnapshot, purge sync_cursors et réinitialise le contexte HLC', async () => {
  const srcDb = createDb();
  const dstDb = createDb();
  try {
    const devA = generateUuidV7(1_766_200_000_000);
    const clockA = createHlcClock(devA, () => 1_766_200_000_000);
    const ctxA = () => ({ deviceId: devA, hlc: clockA.tick(), nowMs: 1_766_200_000_000 });
    const carnetA = upsertSpace(srcDb, { kind: 'carnet', name: 'Archive Propre' }, ctxA());
    const recA = upsertRecord(srcDb, { ownerCarnetId: carnetA.id, title: 'Élément archivé' }, ctxA());
    const archive = await exportCanonicalBackupZip(srcDb, nativeZipCodec);

    setDeviceKv(dstDb, 'sync_cursors', { google_drive: 'cursor-obsolete-99' }, 1_766_200_000_000);
    let snapshotCalls = 0;
    const workerDriver: DataWorkerDriverLike = {
      exec: (sql, params) => dstDb.exec(sql, params),
      query: (sql, params) => dstDb.query(sql, params),
      queryOne: (sql, params) => dstDb.queryOne(sql, params),
      transaction: (fn) => dstDb.transaction(fn),
      getUserVersion: () => dstDb.getUserVersion(),
      setUserVersion: (v) => dstDb.setUserVersion(v),
      quickCheck: () => dstDb.quickCheck(),
      close: () => {},
      writePreMigrationSnapshot: async () => {
        snapshotCalls += 1;
        return 'cami_pre_migration_v1.sqlite';
      },
      restorePreMigrationSnapshot: async () => true,
    };

    const controller = createDataWorkerController({
      openDriver: async () => workerDriver,
      postMessage: () => {},
      now: () => 1_766_200_100_000,
    });

    const initResp = await controller.handleRequest({
      requestId: 'req-init',
      kind: 'init',
    });
    assert.equal(initResp.ok, true);

    const replaceResp = await controller.handleRequest({
      requestId: 'req-replace',
      kind: 'import_backup_zip',
      zipBytes: archive.zipBytes,
      mode: 'full_replace',
    });
    assert.equal(replaceResp.ok, true);
    assert.equal(snapshotCalls, 1, 'writePreMigrationSnapshot doit être appelé avant full_replace');
    assert.equal(getDeviceKv(dstDb, 'sync_cursors'), undefined, 'sync_cursors doit être purgé après full_replace');

    // Vérifier que le worker régénère proprement deviceId/hlcClock après reset
    const postRecId = generateUuidV7(1_766_200_100_000);
    const upsertResp = await controller.handleRequest({
      requestId: 'req-upsert-after',
      kind: 'upsert_record',
      record: {
        ...recA,
        id: postRecId,
        title: 'Nouvel élément post-restauration',
      },
    });
    assert.equal(upsertResp.ok, true);
  } finally {
    srcDb.close();
    dstDb.close();
  }
});

test('Backup ZIP C5-3 — openBackupZipModal : SAF FileReader fallback, aperçu inspect_backup_zip, portée mono-Carnet, includeNotes et garde A4', async () => {
  const harness = installDomHarness();
  const originalFileReader = globalThis.FileReader;
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc,
    });
    const i18n = createI18nService();
    const activeCarnetId = generateUuidV7(1_766_300_000_000);
    const exportedCalls: Array<BackupExportRequestParams | undefined> = [];
    const inspectedLengths: number[] = [];
    const importedCalls: Array<{ len: number; mode: string; restoreDeleted: boolean }> = [];
    const criticalErrors: string[] = [];
    let shouldFailExport = false;

    const fakeZipBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4]);
    class MockSafFileReader {
      public result: ArrayBuffer | null = null;
      public onload: (() => void) | null = null;
      public onerror: (() => void) | null = null;
      public readAsArrayBuffer(): void {
        const copy = new Uint8Array(fakeZipBytes.byteLength);
        copy.set(fakeZipBytes);
        this.result = copy.buffer;
        queueMicrotask(() => this.onload?.());
      }
    }
    (globalThis as unknown as { FileReader: unknown }).FileReader = MockSafFileReader;

    const modal = openBackupZipModal({
      doc,
      stack,
      i18n,
      activeCarnetId,
      onExportZip: async (params) => {
        if (shouldFailExport) {
          throw new Error('export boom');
        }
        exportedCalls.push(params);
      },
      onInspectZip: async (bytes): Promise<BackupZipInspectionSummary> => {
        inspectedLengths.push(bytes.byteLength);
        return {
          valid: true,
          formatVersion: 2,
          appVersion: '2.0.0.0',
          dbSchemaVersion: 2,
          createdAtIso: '2026-12-17T10:30:00.000Z',
          sha256Data: '0'.repeat(64),
          counts: {
            spaces: 2,
            carnets: 2,
            activeRecords: 14,
            deletedRecords: 1,
            trashedRecords: 2,
            links: 3,
            mediaBlobs: 1,
            vaultCarnets: 0,
            vaultRecords: 0,
          },
          hasHumanCsv: true,
          hasDictionaryCsv: true,
          hasDevicePreferences: true,
          mediaBinariesCount: 1,
        };
      },
      onImportZip: async (bytes, mode, restoreDeleted) => {
        await new Promise((resolve) => setTimeout(resolve, 15));
        importedCalls.push({ len: bytes.byteLength, mode, restoreDeleted });
      },
      pushInfo: () => {},
      pushCriticalError: (titleKey) => {
        criticalErrors.push(titleKey);
      },
    });

    const scopeSelect = doc.querySelector('[data-backup-export-scope="true"]') as HTMLSelectElement;
    const includeNotesCb = doc.querySelector('[data-backup-include-notes="true"]') as HTMLInputElement;
    const exportBtn = doc.querySelector('[data-action="backup-export-zip"]') as HTMLButtonElement;
    const importBtn = doc.querySelector('[data-action="backup-import-zip"]') as HTMLButtonElement;
    const fileInput = doc.querySelector('[data-backup-file-input="true"]') as HTMLInputElement;
    const previewEl = doc.querySelector('[data-backup-preview="true"]') as HTMLElement;
    const errorEl = doc.querySelector('[data-backup-error="true"]') as HTMLElement;

    assert.equal(includeNotesCb.checked, false, 'Inclure les notes doit être décoché par défaut');

    // 1. Export mono-Carnet (carnetIds) avec includeNotes: false
    scopeSelect.value = 'active';
    scopeSelect.dispatchEvent(new Event('change'));
    exportBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual(exportedCalls[0], { carnetIds: [activeCarnetId], includeNotes: false });

    // 2. Export tous les Carnets avec includeNotes: true
    scopeSelect.value = 'all';
    scopeSelect.dispatchEvent(new Event('change'));
    includeNotesCb.checked = true;
    includeNotesCb.dispatchEvent(new Event('change'));
    exportBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.deepEqual(exportedCalls[1], { includeNotes: true });

    // 3. Garde A4 : erreur inline visible si export échoue
    shouldFailExport = true;
    exportBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(errorEl.hasAttribute('hidden'), false, 'Le bandeau d’erreur inline doit apparaître');
    assert.equal(errorEl.getAttribute('role'), 'alert');
    assert.equal(criticalErrors.includes('rescue.export_error'), true);

    // 4. SAF fallback (file.arrayBuffer() rejette -> FileReader utilisé) + aperçu pré-restauration + inFlight
    const safMockFile = {
      name: 'sauvegarde_saf.zip',
      arrayBuffer: async () => {
        throw new Error('SAF direct arrayBuffer unavailable');
      },
    };
    Object.defineProperty(fileInput, 'files', { value: [safMockFile], configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    await new Promise((resolve) => setTimeout(resolve, 15));

    assert.deepEqual(inspectedLengths, [fakeZipBytes.byteLength]);
    assert.equal(previewEl.hasAttribute('hidden'), false, 'L’aperçu pré-restauration doit être visible');
    assert.equal(previewEl.textContent?.includes('2'), true);
    assert.equal(previewEl.textContent?.includes('14'), true);

    // Double clic rapide sur Importer -> 1 seule exécution grâce à inFlight
    importBtn.click();
    importBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(importedCalls.length, 1);
    assert.deepEqual(importedCalls[0], {
      len: fakeZipBytes.byteLength,
      mode: 'smart_merge',
      restoreDeleted: false,
    });

    await modal.close('programmatic');
  } finally {
    (globalThis as unknown as { FileReader: unknown }).FileReader = originalFileReader;
    harness.cleanup();
  }
});
