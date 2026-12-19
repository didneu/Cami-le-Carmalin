/**
 * @file src/__tests__/dataWorkerRpc.test.ts
 * @description Tests bout-en-bout du protocole RPC `DataWorker` <-> `DataWorkerClient` (Lot 3.3.3) :
 *   - Pont `WorkerPortLike` passant chaque requête et chaque réponse par `structuredClone()` ;
 *   - 5 nouvelles RPC (`get_record`, `get_space`, `list_spaces`, `query_links`, `delete_carnet_zero_trace`)
 *     et façade typée complète `DataWorkerClient` ;
 *   - Option `Z1` (`nativeZipCodec` actif par défaut sans injecter `options.zipCodec`, et `zipCodec: null` -> `ZIP_CODEC_NOT_CONFIGURED`) ;
 *   - Suppression Zéro Trace `delete_carnet_zero_trace` préservant `owner_carnet_id IS NULL` et les autres Carnets ;
 *   - 3 catégories de tests négatifs (`AbortSignal` pré/en vol, requêtes invalides/pré-`init`, cycle `init -> shutdownForHandoff -> terminate()`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProgressEvent } from '../contracts/commands.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import {
  createDataWorkerController,
  type DataWorkerControllerOptions,
  type DataWorkerDriverLike,
} from '../data-engine/data.worker.ts';
import {
  DATA_WORKER_ABORTED_CODE,
  DATA_WORKER_CRASHED_CODE,
  DATA_WORKER_TERMINATED_CODE,
  DataWorkerRpcError,
  createDataWorkerClient,
  type DataWorkerErrorEvent,
  type WorkerPortLike,
} from '../data-engine/dataWorkerClient.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function toWorkerDriver(baseDriver: NodeSqliteTestDriver): DataWorkerDriverLike {
  return {
    exec: (sql, params) => baseDriver.exec(sql, params),
    query: (sql, params) => baseDriver.query(sql, params),
    queryOne: (sql, params) => baseDriver.queryOne(sql, params),
    transaction: (fn) => baseDriver.transaction(fn),
    getUserVersion: () => baseDriver.getUserVersion(),
    setUserVersion: (v) => baseDriver.setUserVersion(v),
    quickCheck: () => baseDriver.quickCheck(),
    close: () => {},
    writePreMigrationSnapshot: async () => 'cami_pre_migration_v0.sqlite',
    restorePreMigrationSnapshot: async () => true,
  };
}

function createStructuredCloneBridge(options: {
  readonly baseDriver: NodeSqliteTestDriver;
  readonly controllerOptions?: Omit<DataWorkerControllerOptions, 'openDriver' | 'postMessage'>;
  readonly responseDelayMs?: number;
}) {
  let portRef: WorkerPortLike | null = null;
  let terminated = false;
  let clonedRequestCount = 0;
  let clonedResponseCount = 0;
  let clonedProgressCount = 0;
  const workerDriver = toWorkerDriver(options.baseDriver);

  const controller = createDataWorkerController({
    openDriver: async () => workerDriver,
    postMessage: (msg) => {
      if (terminated) return;
      const cloned = structuredClone(msg);
      clonedProgressCount += 1;
      queueMicrotask(() => {
        if (!terminated) portRef?.onmessage?.({ data: cloned });
      });
    },
    ...options.controllerOptions,
  });

  const client = createDataWorkerClient({
    timeoutMs: 5_000,
    workerFactory: () => {
      portRef = {
        onmessage: null,
        onerror: null,
        onmessageerror: null,
        postMessage(rawReq) {
          if (terminated) return;
          const clonedReq = structuredClone(rawReq) as DataWorkerRequest;
          clonedRequestCount += 1;
          const dispatch = async () => {
            if (options.responseDelayMs && options.responseDelayMs > 0) {
              await new Promise((r) => setTimeout(r, options.responseDelayMs));
            }
            if (terminated) return;
            const rawResp = await controller.handleRequest(clonedReq);
            if (terminated) return;
            const clonedResp = structuredClone(rawResp);
            clonedResponseCount += 1;
            portRef?.onmessage?.({ data: clonedResp });
          };
          queueMicrotask(() => {
            void dispatch();
          });
        },
        terminate() {
          terminated = true;
        },
      };
      return portRef;
    },
  });

  return {
    client,
    controller,
    getStats: () => ({
      terminated,
      clonedRequestCount,
      clonedResponseCount,
      clonedProgressCount,
    }),
  };
}

function makeSpace(overrides: Partial<CanonicalSpace> & Pick<CanonicalSpace, 'id' | 'kind' | 'name'>): CanonicalSpace {
  return {
    templateId: null,
    payload: {},
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
    ...overrides,
  };
}

function makeRecord(overrides: Partial<CanonicalRecord> & Pick<CanonicalRecord, 'id' | 'title'>): CanonicalRecord {
  return {
    ownerCarnetId: null,
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    timeMode: 'none',
    startLocal: null,
    endLocal: null,
    startTz: null,
    endTz: null,
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'active',
    priorityCode: 'normale',
    facets: {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_765_300_000_000,
    updatedAtMs: 1_765_300_000_000,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...overrides,
  };
}

function makeLink(
  overrides: Partial<CanonicalLink> & Pick<CanonicalLink, 'id' | 'sourceId' | 'targetId' | 'relationType'>
): CanonicalLink {
  return {
    scopeCarnetId: null,
    meta: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
    ...overrides,
  };
}

test('DataWorkerClient + DataWorker — 5 nouvelles RPC + façade complète via structuredClone()', async () => {
  const baseDriver = createNodeSqliteTestDriver();
  const bridge = createStructuredCloneBridge({ baseDriver, controllerOptions: { now: () => 1_765_300_000_000 } });
  try {
    const initRes = await bridge.client.init();
    assert.equal(initRes.quickCheckStatus, 'ok');

    const carnetAId = generateUuidV7(1_765_300_000_001);
    const carnetBId = generateUuidV7(1_765_300_000_002);
    const deletedSpaceId = generateUuidV7(1_765_300_000_003);
    const profileId = generateUuidV7(1_765_300_000_004);

    await bridge.client.upsertSpace(makeSpace({ id: carnetBId, kind: 'carnet', name: 'Zéphyr' }));
    await bridge.client.upsertSpace(makeSpace({ id: carnetAId, kind: 'carnet', name: 'Alpha' }));
    await bridge.client.upsertSpace(makeSpace({ id: deletedSpaceId, kind: 'carnet', name: 'Archivé Supprimé' }));
    await bridge.client.upsertSpace(makeSpace({ id: profileId, kind: 'user_profile', name: 'Profil Local' }));
    await bridge.client.deleteTombstone('spaces', deletedSpaceId);

    const gotAlpha = await bridge.client.getSpace(carnetAId);
    assert.equal(gotAlpha.space?.name, 'Alpha');
    assert.equal((await bridge.client.getSpace(deletedSpaceId)).space, null);
    assert.equal((await bridge.client.getSpace(deletedSpaceId, true)).space?.id, deletedSpaceId);

    const activeCarnets = await bridge.client.listSpaces('carnet');
    assert.deepEqual(
      activeCarnets.spaces.map((s) => s.name),
      ['Alpha', 'Zéphyr']
    );
    const allCarnetsWithDeleted = await bridge.client.listSpaces('carnet', true);
    assert.equal(allCarnetsWithDeleted.spaces.length, 3);

    const allActiveSpaces = await bridge.client.listSpaces();
    assert.deepEqual(
      allActiveSpaces.spaces.map((s) => s.name),
      ['Alpha', 'Profil Local', 'Zéphyr']
    );

    const recAId = generateUuidV7(1_765_300_000_010);
    const recBId = generateUuidV7(1_765_300_000_011);
    const recDeletedId = generateUuidV7(1_765_300_000_012);
    const recTransversalId = generateUuidV7(1_765_300_000_013);

    await bridge.client.upsertRecord(
      makeRecord({
        id: recAId,
        ownerCarnetId: carnetAId,
        rankKey: 'a0',
        title: 'Fiche Alpha',
        facets: { etats: { stateId: 'todo' }, notes: { text: 'Conserver' } },
      })
    );
    await bridge.client.upsertRecord(makeRecord({ id: recBId, ownerCarnetId: carnetAId, rankKey: 'a1', title: 'Fiche Bêta' }));
    await bridge.client.upsertRecord(makeRecord({ id: recDeletedId, ownerCarnetId: carnetAId, rankKey: 'a2', title: 'Fiche Purgée' }));
    await bridge.client.upsertRecord(
      makeRecord({ id: recTransversalId, ownerCarnetId: null, kind: 'person_physical', title: 'Contact Transversal' })
    );
    await bridge.client.deleteTombstone('records', recDeletedId);

    const gotRecA = await bridge.client.getRecord(recAId);
    assert.equal(gotRecA.record?.title, 'Fiche Alpha');
    assert.equal((await bridge.client.getRecord(recDeletedId)).record, null);
    assert.equal((await bridge.client.getRecord(recDeletedId, true)).record?.id, recDeletedId);

    const pageA = await bridge.client.queryRecords({ ownerCarnetId: carnetAId, limit: 30, offset: 0 });
    assert.equal(pageA.page.totalCount, 2);

    const purgeRes = await bridge.client.purgeBriqueFacet(carnetAId, 'etats');
    assert.equal(purgeRes.purgedCount, 1);
    const afterPurge = await bridge.client.getRecord(recAId);
    assert.equal(afterPurge.record?.facets.etats, undefined);
    assert.deepEqual(afterPurge.record?.facets.notes, { text: 'Conserver' });

    const link1Id = generateUuidV7(1_765_300_000_020);
    const link2Id = generateUuidV7(1_765_300_000_021);
    const link3Id = generateUuidV7(1_765_300_000_022);
    const linkDelId = generateUuidV7(1_765_300_000_023);

    await bridge.client.upsertLink(makeLink({ id: link1Id, scopeCarnetId: carnetAId, sourceId: recAId, targetId: recBId, relationType: 'blocks' }));
    await bridge.client.upsertLink(
      makeLink({ id: link2Id, scopeCarnetId: carnetAId, sourceId: recTransversalId, targetId: recBId, relationType: 'assigned_to' })
    );
    await bridge.client.upsertLink(makeLink({ id: link3Id, scopeCarnetId: null, sourceId: recBId, targetId: recTransversalId, relationType: 'ref' }));
    await bridge.client.upsertLink(makeLink({ id: linkDelId, scopeCarnetId: carnetAId, sourceId: recBId, targetId: recAId, relationType: 'temp' }));
    await bridge.client.deleteTombstone('links', linkDelId);

    const linksB = await bridge.client.queryLinks({ recordId: recBId, direction: 'both' });
    assert.equal(linksB.links.length, 3);
    assert.equal(linksB.incomingCount, 2);

    const incomingAssigned = await bridge.client.queryLinks({
      recordId: recBId,
      direction: 'incoming',
      relationType: 'assigned_to',
      scopeCarnetId: carnetAId,
    });
    assert.deepEqual(incomingAssigned.links.map((l) => l.id), [link2Id]);
    assert.equal(incomingAssigned.incomingCount, 2);

    const withDeletedLinks = await bridge.client.queryLinks({ recordId: recBId, direction: 'outgoing', includeDeleted: true });
    assert.equal(withDeletedLinks.links.some((l) => l.id === linkDelId && l.deletedAt !== null), true);

    const stats = bridge.getStats();
    assert.ok(stats.clonedRequestCount >= 18);
    assert.equal(stats.clonedResponseCount, stats.clonedRequestCount);
  } finally {
    bridge.client.terminate();
    baseDriver.close();
  }
});

test('Option Z1 — createDataWorkerController() sans zipCodec exécute exportBackupZip & importBackupZip via nativeZipCodec', async () => {
  const sourceDriver = createNodeSqliteTestDriver();
  const targetDriver = createNodeSqliteTestDriver();
  const sourceBridge = createStructuredCloneBridge({ baseDriver: sourceDriver, controllerOptions: { now: () => 1_765_300_100_000 } });
  const targetBridge = createStructuredCloneBridge({ baseDriver: targetDriver, controllerOptions: { now: () => 1_765_300_200_000 } });
  try {
    await sourceBridge.client.init();
    await targetBridge.client.init();

    const progressList: ProgressEvent[] = [];
    sourceBridge.client.onProgress((ev) => progressList.push(ev));

    const carnetId = generateUuidV7(1_765_300_100_001);
    const recId = generateUuidV7(1_765_300_100_002);
    await sourceBridge.client.upsertSpace(makeSpace({ id: carnetId, kind: 'carnet', name: 'Carnet Option Z1' }));
    await sourceBridge.client.upsertRecord(makeRecord({ id: recId, ownerCarnetId: carnetId, title: 'Donnée ZIP Z1' }));

    const exported = await sourceBridge.client.exportBackupZip({ includeHumanCsv: true, includeDictionaryCsv: true });
    assert.ok(exported.zipBytes instanceof Uint8Array && exported.zipBytes.byteLength > 80);
    assert.match(exported.fileName, /\.zip$/);
    assert.ok(progressList.length > 0);

    const imported = await targetBridge.client.importBackupZip({ zipBytes: exported.zipBytes, mode: 'smart_merge' });
    assert.equal(imported.restoredCounts.carnets, 1);
    assert.equal(imported.restoredCounts.records, 1);

    const restoredRec = await targetBridge.client.getRecord(recId);
    assert.equal(restoredRec.record?.title, 'Donnée ZIP Z1');
  } finally {
    sourceBridge.client.terminate();
    targetBridge.client.terminate();
    sourceDriver.close();
    targetDriver.close();
  }
});

test('deleteCarnetZeroTrace — supprime records & links du Carnet en préservant les entités transversales et les autres Carnets', async () => {
  const baseDriver = createNodeSqliteTestDriver();
  const bridge = createStructuredCloneBridge({ baseDriver, controllerOptions: { now: () => 1_765_300_300_000 } });
  try {
    await bridge.client.init();

    const carnet1Id = generateUuidV7(1_765_300_300_001);
    const carnet2Id = generateUuidV7(1_765_300_300_002);
    const rec1Id = generateUuidV7(1_765_300_300_010);
    const rec2Id = generateUuidV7(1_765_300_300_011);
    const recOtherId = generateUuidV7(1_765_300_300_012);
    const transversalRecId = generateUuidV7(1_765_300_300_013);
    const scopedLinkId = generateUuidV7(1_765_300_300_020);
    const transversalLinkId = generateUuidV7(1_765_300_300_021);

    await bridge.client.upsertSpace(makeSpace({ id: carnet1Id, kind: 'carnet', name: 'Carnet À Supprimer' }));
    await bridge.client.upsertSpace(makeSpace({ id: carnet2Id, kind: 'carnet', name: 'Carnet Préservé' }));
    await bridge.client.upsertRecord(makeRecord({ id: rec1Id, ownerCarnetId: carnet1Id, title: 'C1-A' }));
    await bridge.client.upsertRecord(makeRecord({ id: rec2Id, ownerCarnetId: carnet1Id, title: 'C1-B' }));
    await bridge.client.upsertRecord(makeRecord({ id: recOtherId, ownerCarnetId: carnet2Id, title: 'C2-A' }));
    await bridge.client.upsertRecord(makeRecord({ id: transversalRecId, ownerCarnetId: null, kind: 'person_legal', title: 'Organisme Transversal' }));
    await bridge.client.upsertLink(
      makeLink({ id: scopedLinkId, scopeCarnetId: carnet1Id, sourceId: rec1Id, targetId: rec2Id, relationType: 'child' })
    );
    await bridge.client.upsertLink(
      makeLink({ id: transversalLinkId, scopeCarnetId: null, sourceId: recOtherId, targetId: transversalRecId, relationType: 'partner' })
    );

    const delRes = await bridge.client.deleteCarnetZeroTrace(carnet1Id);
    assert.equal(delRes.carnetId, carnet1Id);
    assert.equal(delRes.deletedRecordsCount, 2);
    assert.equal(delRes.deletedLinksCount, 1);

    assert.equal((await bridge.client.getSpace(carnet1Id)).space, null);
    assert.equal((await bridge.client.getRecord(rec1Id)).record, null);
    assert.equal((await bridge.client.getRecord(rec2Id)).record, null);
    assert.equal((await bridge.client.queryLinks({ recordId: rec1Id })).links.length, 0);

    // Entités transversales (owner_carnet_id IS NULL / scope_carnet_id IS NULL) et autre Carnet intacts
    assert.equal((await bridge.client.getSpace(carnet2Id)).space?.name, 'Carnet Préservé');
    assert.equal((await bridge.client.getRecord(recOtherId)).record?.title, 'C2-A');
    assert.equal((await bridge.client.getRecord(transversalRecId)).record?.title, 'Organisme Transversal');
    assert.deepEqual((await bridge.client.queryLinks({ recordId: transversalRecId })).links.map((l) => l.id), [transversalLinkId]);
  } finally {
    bridge.client.terminate();
    baseDriver.close();
  }
});

test('DataWorker RPC — tests négatifs (AbortSignal pré/en vol, invalides/pré-init, cycle init -> shutdownForHandoff -> terminate)', async () => {
  const baseDriver = createNodeSqliteTestDriver();
  const bridge = createStructuredCloneBridge({ baseDriver, responseDelayMs: 25 });
  try {
    // Catégorie 2a : appel avant init -> DB_NOT_INITIALIZED
    await assert.rejects(
      () => bridge.client.getRecord(generateUuidV7()),
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === 'DB_NOT_INITIALIZED'
    );
    await assert.rejects(
      () => bridge.client.deleteCarnetZeroTrace(generateUuidV7()),
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === 'DB_NOT_INITIALIZED'
    );

    // Catégorie 1 : AbortSignal pré-annulé et en vol sans fuite dans pending
    const preAborted = new AbortController();
    preAborted.abort();
    await assert.rejects(
      () => bridge.client.listSpaces(undefined, undefined, { signal: preAborted.signal }),
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_ABORTED_CODE
    );
    assert.equal(bridge.client.getPendingCount(), 0);

    await bridge.client.init();

    const inFlightAbort = new AbortController();
    const inFlightPromise = bridge.client.listSpaces('carnet', false, { signal: inFlightAbort.signal });
    assert.equal(bridge.client.getPendingCount(), 1);
    inFlightAbort.abort();
    await assert.rejects(
      () => inFlightPromise,
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_ABORTED_CODE
    );
    assert.equal(bridge.client.getPendingCount(), 0);

    // Catégorie 2b : IDs inexistants -> null / 0 supprimé sans erreur
    const missingId = generateUuidV7();
    assert.equal((await bridge.client.getRecord(missingId)).record, null);
    assert.equal((await bridge.client.getSpace(missingId)).space, null);
    const missingDel = await bridge.client.deleteCarnetZeroTrace(missingId);
    assert.equal(missingDel.deletedRecordsCount, 0);
    assert.equal(missingDel.deletedLinksCount, 0);

    // Catégorie 3 : cycle init -> requêtes -> shutdownForHandoff -> terminate()
    await bridge.client.shutdownForHandoff();
    assert.equal(bridge.controller.isInitialized(), false);
    await assert.rejects(
      () => bridge.client.getRecord(missingId),
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === 'DB_NOT_INITIALIZED'
    );

    await bridge.client.init();
    assert.equal(bridge.controller.isInitialized(), true);

    const p1 = bridge.client.listSpaces();
    const p2 = bridge.client.getRecord(missingId);
    assert.equal(bridge.client.getPendingCount(), 2);

    bridge.client.terminate();
    assert.equal(bridge.client.isTerminated(), true);
    assert.equal(bridge.client.getPendingCount(), 0);
    assert.equal(bridge.getStats().terminated, true);

    await assert.rejects(
      () => p1,
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_TERMINATED_CODE
    );
    await assert.rejects(
      () => p2,
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_TERMINATED_CODE
    );
    await assert.rejects(
      () => bridge.client.quickCheck(),
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_TERMINATED_CODE
    );
  } finally {
    bridge.client.terminate();
    baseDriver.close();
  }
});

test('Audit D1/3 — P0.1 (actor_user_id + repli device_settings) & P1.5 (reset cache device/HLC sur restore_pre_migration_backup)', async () => {
  const baseDriver = createNodeSqliteTestDriver();
  const bridge = createStructuredCloneBridge({ baseDriver, controllerOptions: { now: () => 1_765_310_000_000 } });
  try {
    await bridge.client.init();
    const carnetId = generateUuidV7(1_765_310_000_001);
    const userFallbackId = generateUuidV7(1_765_310_000_002);
    const userExplicitId = generateUuidV7(1_765_310_000_003);
    const rec1Id = generateUuidV7(1_765_310_000_010);
    const rec2Id = generateUuidV7(1_765_310_000_011);
    const rec3Id = generateUuidV7(1_765_310_000_012);

    // P0.1a : sans clé active_user_id, repli défensif sur device_settings.activeUserId
    await bridge.client.setDeviceKv('device_settings', { activeUserId: userFallbackId });
    await bridge.client.upsertSpace(makeSpace({ id: carnetId, kind: 'carnet', name: 'Carnet Audit D1' }));
    await bridge.client.upsertRecord(makeRecord({ id: rec1Id, ownerCarnetId: carnetId, title: 'Repli device_settings' }));
    const rowFallback = baseDriver.queryOne<{ actor_user_id: string | null }>(
      'SELECT actor_user_id FROM sync_journal WHERE entity_id = ?;',
      [rec1Id]
    );
    assert.equal(rowFallback?.actor_user_id, userFallbackId);

    // P0.1b : la clé active_user_id explicite prime sur device_settings.activeUserId
    await bridge.client.setDeviceKv('active_user_id', userExplicitId);
    await bridge.client.upsertRecord(makeRecord({ id: rec2Id, ownerCarnetId: carnetId, title: 'Clé explicite' }));
    const rowExplicit = baseDriver.queryOne<{ actor_user_id: string | null }>(
      'SELECT actor_user_id FROM sync_journal WHERE entity_id = ?;',
      [rec2Id]
    );
    assert.equal(rowExplicit?.actor_user_id, userExplicitId);

    // P1.5 : restore_pre_migration_backup réinitialise cachedDeviceId et hlcClock
    const restoredDeviceId = '0195aaaa-0000-7000-8000-00000000aaaa';
    const beforeDeviceId = baseDriver.queryOne<{ value_json: string }>(
      "SELECT value_json FROM local_device_kv WHERE key = 'device_id';"
    );
    assert.ok(beforeDeviceId);
    baseDriver.exec(
      "UPDATE local_device_kv SET value_json = ? WHERE key = 'device_id';",
      [JSON.stringify(restoredDeviceId)]
    );
    await bridge.client.restorePreMigrationBackup();
    const afterRestore = await bridge.client.upsertRecord(
      makeRecord({ id: rec3Id, ownerCarnetId: carnetId, title: 'Après restauration OPFS' })
    );
    const rowAfterRestore = baseDriver.queryOne<{ device_id: string; hlc: string }>(
      'SELECT device_id, hlc FROM sync_journal WHERE entity_id = ?;',
      [rec3Id]
    );
    assert.equal(rowAfterRestore?.device_id, restoredDeviceId);
    assert.equal(afterRestore.hlc.endsWith(restoredDeviceId), true);
  } finally {
    bridge.client.terminate();
    baseDriver.close();
  }
});

test('Audit D1/3 — P1.4 DataWorkerClient rejette immédiatement les RPC en vol avec WORKER_CRASHED sur worker.onerror', async () => {
  const portHolder: { current: WorkerPortLike | null } = { current: null };
  const errors: DataWorkerErrorEvent[] = [];
  const client = createDataWorkerClient({
    timeoutMs: 10_000,
    workerFactory: () => {
      const port: WorkerPortLike = {
        onmessage: null,
        onerror: null,
        onmessageerror: null,
        postMessage: () => { /* ne répond jamais afin de prouver le rejet immédiat avant timeout */ },
        terminate: () => {},
      };
      portHolder.current = port;
      return port;
    },
  });
  const off = client.onWorkerError((ev) => errors.push(ev));
  try {
    const startMs = Date.now();
    const p1 = client.listSpaces();
    const p2 = client.quickCheck();
    assert.equal(client.getPendingCount(), 2);

    portHolder.current?.onerror?.({ message: 'Crash fatal simulé DataWorker', error: new Error('boom') });
    assert.equal(client.getPendingCount(), 0);

    await assert.rejects(
      () => p1,
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_CRASHED_CODE
    );
    await assert.rejects(
      () => p2,
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_CRASHED_CODE
    );
    assert.ok(Date.now() - startMs < 1_000, 'Le rejet doit être immédiat sans attendre le timeout');
    assert.equal(errors.length, 1);
    assert.equal(errors[0].source, 'data_worker');
  } finally {
    off();
    client.terminate();
  }
});
