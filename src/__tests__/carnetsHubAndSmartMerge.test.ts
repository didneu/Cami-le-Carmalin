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

import { createHlcClock } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { nativeZipCodec } from '../compute/zipEngine.ts';
import { exportCanonicalBackupZip } from '../data-engine/backupZipExporter.ts';
import { importCanonicalBackupZip } from '../data-engine/backupZipImporter.ts';
import { upsertRecord, getRecordById } from '../data-engine/recordsRepository.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import { deleteCarnetZeroTrace, getSpaceById, listSpacesByKind, upsertSpace } from '../data-engine/spacesRepository.ts';
import { buildBackupRestoreToast } from '../renderer/shellBackupHelpers.ts';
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
        { id: 'c2', name: 'Carnet Pro', iconId: '2B', toneId: '3', categoryLabel: 'Travail' },
      ],
      activeCarnetId: 'c1',
      doc,
      onOpenCarnet: (id) => opened.push(id),
      onOpenCarnetSettings: (id) => settingsOpened.push(id),
      onCreateCarnet: () => { createdCount += 1; },
      onOpenBackupModal: () => { backupCount += 1; },
    });
    hub.mount(doc.body);

    const cards = doc.querySelectorAll('[data-hub-carnet-id]');
    assert.equal(cards.length, 2, 'Les 2 Carnets doivent être listés');

    const openC2 = doc.querySelector('[data-hub-open-carnet="c2"]') as HTMLElement | null;
    assert.ok(openC2, 'Bouton ouverture du 2e Carnet présent');
    openC2.click();
    assert.deepEqual(opened, ['c2']);

    const settingsC2 = doc.querySelector('[data-hub-settings-carnet="c2"]') as HTMLElement | null;
    assert.ok(settingsC2, 'Bouton réglages du 2e Carnet présent');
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
