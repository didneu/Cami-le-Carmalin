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

test('4.1a.7 — nouveaux RPC via structuredClone() (queryRecords I.3, getRecordByRecurrenceOriginKey, preserveUpdatedAtMs, purge instanceId)', async () => {
  const baseDriver = createNodeSqliteTestDriver();
  let currentNow = 1_765_400_000_000;
  const bridge = createStructuredCloneBridge({
    baseDriver,
    controllerOptions: { now: () => currentNow },
  });
  try {
    await bridge.client.init();

    const carnetId = generateUuidV7(1_765_400_000_001);
    const otherCarnetId = generateUuidV7(1_765_400_000_002);
    await bridge.client.upsertSpace(makeSpace({ id: carnetId, kind: 'carnet', name: 'Carnet 4.1a.7' }));
    await bridge.client.upsertSpace(makeSpace({ id: otherCarnetId, kind: 'carnet', name: 'Autre Carnet' }));

    const inst1 = `etats_personnalises:${generateUuidV7(1_765_400_000_010)}`;
    const inst2 = `etats_personnalises:${generateUuidV7(1_765_400_000_011)}`;
    const originKey = 'series-abc::2026-12-21::0';

    const recActiveId = generateUuidV7(1_765_400_000_020);
    const recDoneId = generateUuidV7(1_765_400_000_021);
    const recVaultId = generateUuidV7(1_765_400_000_022);
    const recOccId = generateUuidV7(1_765_400_000_023);

    await bridge.client.upsertRecord(
      makeRecord({
        id: recActiveId,
        ownerCarnetId: carnetId,
        title: 'Zeta Urgent',
        statusCode: 'active',
        priorityCode: 'urgent',
        dueLocal: '2026-12-22T10:00',
        dueUtcMs: 1_766_397_600_000,
        facets: { [inst1]: { state: 'a' }, [inst2]: { state: 'b' } },
      })
    );
    await bridge.client.upsertRecord(
      makeRecord({
        id: recDoneId,
        ownerCarnetId: carnetId,
        title: 'Alpha Terminé',
        statusCode: 'termine',
        priorityCode: 'urgent',
        dueLocal: '2026-12-21T10:00',
        dueUtcMs: 1_766_311_200_000,
      })
    );
    await bridge.client.upsertRecord(
      makeRecord({
        id: recVaultId,
        ownerCarnetId: carnetId,
        title: 'Secret Coffre Urgent',
        statusCode: 'active',
        priorityCode: 'urgent',
        vaultScope: 'vault_1',
        dueLocal: '2026-12-23T10:00',
        dueUtcMs: 1_766_484_000_000,
      })
    );
    await bridge.client.upsertRecord(
      makeRecord({
        id: recOccId,
        ownerCarnetId: carnetId,
        title: 'Occurrence Récurrente',
        statusCode: 'active',
        priorityCode: 'faible',
        recurrenceOriginKey: originKey,
        dueLocal: '2026-12-25T09:00',
        dueUtcMs: 1_766_653_200_000,
      })
    );

    // 1. queryRecords avec filtres I.3 (excludeStatuses, priorityFilter, dateRange, sortBy, vaultLocked)
    const lockedRes = await bridge.client.queryRecords({
      ownerCarnetId: carnetId,
      excludeStatuses: ['termine', 'archivable'],
      priorityFilter: ['urgent'],
      dateRange: {
        field: 'due',
        fromUtcMs: 1_766_300_000_000,
        toUtcMs: 1_766_500_000_000,
        includeUndated: false,
      },
      sortBy: 'title',
      sortDirection: 'asc',
      searchQuery: 'Urgent',
      vaultLocked: true,
      limit: 30,
      offset: 0,
    });
    assert.equal(lockedRes.page.vaultLocked, true);
    assert.deepEqual(
      lockedRes.page.items.map((r) => r.id),
      [recActiveId]
    );

    const unlockedRes = await bridge.client.queryRecords({
      ownerCarnetId: carnetId,
      excludeStatuses: ['termine'],
      priorityFilter: ['urgent'],
      sortBy: 'due_local',
      sortDirection: 'desc',
      searchQuery: 'Urgent',
      vaultLocked: false,
      limit: 30,
      offset: 0,
    });
    assert.equal(unlockedRes.page.vaultLocked, undefined);
    assert.deepEqual(
      unlockedRes.page.items.map((r) => r.id),
      [recVaultId, recActiveId]
    );

    // 2. getRecordByRecurrenceOriginKey (trouvé, null et includeDeleted)
    const foundOcc = await bridge.client.getRecordByRecurrenceOriginKey(carnetId, originKey);
    assert.equal(foundOcc.record?.id, recOccId);
    assert.equal((await bridge.client.getRecordByRecurrenceOriginKey(carnetId, 'absent::0')).record, null);
    assert.equal((await bridge.client.getRecordByRecurrenceOriginKey(otherCarnetId, originKey)).record, null);

    await bridge.client.deleteTombstone('records', recOccId);
    assert.equal((await bridge.client.getRecordByRecurrenceOriginKey(carnetId, originKey)).record, null);
    assert.equal(
      (await bridge.client.getRecordByRecurrenceOriginKey(carnetId, originKey, true)).record?.id,
      recOccId
    );

    // 3. upsertRecord avec preserveUpdatedAtMs: true (updatedAtMs strictement préservé)
    const initialRec = (await bridge.client.getRecord(recActiveId)).record;
    assert.ok(initialRec);
    const initialUpdatedAt = initialRec.updatedAtMs;
    currentNow = initialUpdatedAt + 60_000;
    const remId = generateUuidV7(1_765_400_000_099);
    await bridge.client.upsertRecord(
      {
        ...initialRec,
        reminders: [
          {
            id: remId,
            kind: 'relative',
            unit: 'minute',
            value: -15,
            anchor: 'due',
            dismissedAtMs: currentNow,
          },
        ],
      },
      { preserveUpdatedAtMs: true }
    );
    const preservedRec = (await bridge.client.getRecord(recActiveId)).record;
    assert.equal(preservedRec?.updatedAtMs, initialUpdatedAt);
    assert.equal(preservedRec?.reminders.length, 1);

    // Sans preserveUpdatedAtMs, updatedAtMs avance normalement
    currentNow = initialUpdatedAt + 120_000;
    await bridge.client.upsertRecord({ ...preservedRec!, title: 'Zeta Urgent Maj' });
    const updatedRec = (await bridge.client.getRecord(recActiveId)).record;
    assert.equal(updatedRec?.updatedAtMs, currentNow);

    // 4. purgeBriqueFacet avec instanceId ciblé (isole strictement la 2e instance)
    const purgeInst1 = await bridge.client.purgeBriqueFacet(carnetId, 'etats_personnalises', {
      instanceId: inst1,
    });
    assert.equal(purgeInst1.purgedCount, 1);
    const afterPurge = (await bridge.client.getRecord(recActiveId)).record;
    assert.equal(afterPurge?.facets[inst1], undefined);
    assert.deepEqual(afterPurge?.facets[inst2], { state: 'b' });

    const stats = bridge.getStats();
    assert.ok(stats.clonedRequestCount >= 12);
    assert.equal(stats.clonedResponseCount, stats.clonedRequestCount);
  } finally {
    bridge.client.terminate();
    baseDriver.close();
  }
});

test('4.1a.7 — 3 catégories de tests négatifs RPC (VALIDATION_ERROR sans crash, pré-init, AbortSignal/terminate)', async () => {
  const baseDriver = createNodeSqliteTestDriver();
  const bridge = createStructuredCloneBridge({ baseDriver, responseDelayMs: 25 });
  try {
    // Catégorie 2 : appel getRecordByRecurrenceOriginKey avant init -> DB_NOT_INITIALIZED
    await assert.rejects(
      () => bridge.client.getRecordByRecurrenceOriginKey(generateUuidV7(), 'series-x::2026-01-01::0'),
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === 'DB_NOT_INITIALIZED'
    );

    await bridge.client.init();
    const carnetId = generateUuidV7(1_765_410_000_001);
    await bridge.client.upsertSpace(makeSpace({ id: carnetId, kind: 'carnet', name: 'Carnet Négatif' }));

    // Catégorie 1 : purgeBriqueFacet sur alwaysActive ('wbs') et briqueId nu multi-instance -> VALIDATION_ERROR
    await assert.rejects(
      () => bridge.client.purgeBriqueFacet(carnetId, 'wbs'),
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === 'VALIDATION_ERROR'
    );
    await assert.rejects(
      () => bridge.client.purgeBriqueFacet(carnetId, 'etats_personnalises'),
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === 'VALIDATION_ERROR'
    );

    // Vérifier que le Worker reste pleinement opérationnel après ces rejets VALIDATION_ERROR
    const checkAfterError = await bridge.client.quickCheck();
    assert.equal(checkAfterError.status, 'ok');
    assert.equal((await bridge.client.getSpace(carnetId)).space?.name, 'Carnet Négatif');

    // Catégorie 3 : AbortSignal en vol et terminate() en vol -> pending.size === 0
    const abortController = new AbortController();
    const abortedCall = bridge.client.getRecordByRecurrenceOriginKey(
      carnetId,
      'series-abort::2026-01-01::0',
      false,
      { signal: abortController.signal }
    );
    assert.equal(bridge.client.getPendingCount(), 1);
    abortController.abort();
    await assert.rejects(
      () => abortedCall,
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_ABORTED_CODE
    );
    assert.equal(bridge.client.getPendingCount(), 0);

    const inFlight1 = bridge.client.getRecordByRecurrenceOriginKey(carnetId, 'series-term::1');
    const inFlight2 = bridge.client.quickCheck();
    assert.equal(bridge.client.getPendingCount(), 2);

    bridge.client.terminate();
    assert.equal(bridge.client.getPendingCount(), 0);
    await assert.rejects(
      () => inFlight1,
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_TERMINATED_CODE
    );
    await assert.rejects(
      () => inFlight2,
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_TERMINATED_CODE
    );
  } finally {
    bridge.client.terminate();
    baseDriver.close();
  }
});

test('Audit 4.1a — P2.2 rejet incohérence briqueId/instanceId et P0.2 removePayloadKeys via RPC', async () => {
  const baseDriver = createNodeSqliteTestDriver();
  const bridge = createStructuredCloneBridge({ baseDriver });
  try {
    await bridge.client.init();
    const carnetId = generateUuidV7(1_765_420_000_001);
    const foreignInstId = `etats_personnalises:${generateUuidV7(1_765_420_000_002)}`;
    await bridge.client.upsertSpace(
      makeSpace({
        id: carnetId,
        kind: 'carnet',
        name: 'Carnet RPC P0.2/P2.2',
        payload: {
          activeModules: ['budget'],
          budget: { currency: 'EUR' },
          keepNeighbor: true,
        },
        unknownFields: { futureV3Meta: 'intact' },
      })
    );

    // P2.2 : instanceId d'une autre brique que briqueId -> VALIDATION_ERROR
    await assert.rejects(
      () => bridge.client.purgeBriqueFacet(carnetId, 'categories', { instanceId: foreignInstId }),
      (err: unknown) => err instanceof DataWorkerRpcError && err.code === 'VALIDATION_ERROR'
    );

    // P0.2 : suppression explicite d'une clé de spaces.payload via removePayloadKeys sans altérer les clés voisines/unknown
    const loaded = (await bridge.client.getSpace(carnetId)).space;
    assert.ok(loaded);
    await bridge.client.upsertSpace(
      {
        ...loaded,
        payload: { activeModules: [], keepNeighbor: true },
      },
      { removePayloadKeys: ['budget'] }
    );
    const updated = (await bridge.client.getSpace(carnetId)).space;
    assert.ok(updated);
    assert.equal('budget' in updated.payload, false);
    assert.equal(updated.payload.keepNeighbor, true);
    assert.deepEqual(updated.unknownFields, { futureV3Meta: 'intact' });
  } finally {
    bridge.client.terminate();
    baseDriver.close();
  }
});

test('4.1d.5 — aller-retour RPC DataWorker réel des 6 commandes DeltaSync + invalidation A2 cachedDeviceId/hlcClock', async () => {
  const driverA = createNodeSqliteTestDriver();
  const driverB = createNodeSqliteTestDriver();
  let nowA = 1_766_100_000_000;
  let nowB = 1_766_100_050_000;
  const bridgeA = createStructuredCloneBridge({
    baseDriver: driverA,
    controllerOptions: { now: () => nowA },
  });
  const bridgeB = createStructuredCloneBridge({
    baseDriver: driverB,
    controllerOptions: { now: () => nowB },
  });

  try {
    await bridgeA.client.init();
    await bridgeB.client.init();

    const carnetId = generateUuidV7(nowA + 1);
    const rec1Id = generateUuidV7(nowA + 2);
    const rec2Id = generateUuidV7(nowA + 3);
    await bridgeA.client.upsertSpace(makeSpace({ id: carnetId, kind: 'carnet', name: 'Carnet RPC Sync' }));
    await bridgeA.client.upsertRecord(makeRecord({ id: rec1Id, ownerCarnetId: carnetId, title: 'Tâche Sync 1' }));
    await bridgeA.client.upsertRecord(makeRecord({ id: rec2Id, ownerCarnetId: carnetId, title: 'Tâche Sync 2' }));

    // 1. sync_get_state & sync_pull_pending_ops paginé (limit: 2 -> hasMore: true)
    const stateBeforePush = await bridgeA.client.getSyncState('google_drive:test');
    assert.equal(stateBeforePush.pendingOpsCount, 3);
    assert.ok(stateBeforePush.deviceId.length > 0);
    assert.ok(stateBeforePush.latestLocalHlc !== null);

    const page1 = await bridgeA.client.pullPendingSyncOps({ limit: 2 });
    assert.equal(page1.ops.length, 2);
    assert.equal(page1.hasMore, true);
    assert.equal(page1.deviceId, stateBeforePush.deviceId);

    const page2 = await bridgeA.client.pullPendingSyncOps({
      sinceHlc: page1.ops[page1.ops.length - 1].hlc,
      limit: 2,
    });
    assert.equal(page2.ops.length, 1);
    assert.equal(page2.hasMore, false);

    // 2. sync_apply_remote_ops sur DataWorker B (zéro écho dans sync_journal de B)
    const allOpsA = [...page1.ops, ...page2.ops];
    const applyRes = await bridgeB.client.applyRemoteSyncOps({ ops: allOpsA });
    assert.equal(applyRes.result.appliedCount, 3);
    assert.equal((await bridgeB.client.getRecord(rec1Id)).record?.title, 'Tâche Sync 1');
    assert.equal((await bridgeB.client.getRecord(rec2Id)).record?.title, 'Tâche Sync 2');
    assert.equal((await bridgeB.client.getSyncState('google_drive:test')).pendingOpsCount, 0);

    // 3. sync_mark_ops_pushed sur A -> pendingOpsCount retombe à 0
    const marked = await bridgeA.client.markSyncOpsPushed(allOpsA.map((op) => op.opId));
    assert.equal(marked.markedCount, 3);
    assert.equal((await bridgeA.client.getSyncState('google_drive:test')).pendingOpsCount, 0);

    // 4. sync_export_pack depuis A puis sync_import_pack sur B (avec rejeu local + invalidation A2)
    nowB += 10_000;
    const localOnlyRecId = generateUuidV7(nowB + 1);
    await bridgeB.client.upsertRecord(
      makeRecord({ id: localOnlyRecId, ownerCarnetId: carnetId, title: 'Modification locale B non poussée' })
    );

    const exportedPack = await bridgeA.client.exportDeltaPack({ appVersion: '2.0.0.0' });
    assert.ok(exportedPack.packBytes instanceof Uint8Array && exportedPack.packBytes.byteLength > 20);
    assert.equal(exportedPack.recordCount, 2);
    assert.equal(exportedPack.spaceCount, 1);
    assert.match(exportedPack.sha256, /^[0-9a-f]{64}$/);

    // Rejet SHA-256 invalide sans planter le Worker
    await assert.rejects(
      () =>
        bridgeB.client.importDeltaPack({
          packBytes: exportedPack.packBytes,
          expectedSha256: '0'.repeat(64),
        }),
      (err: unknown) => err instanceof DataWorkerRpcError
    );

    // Modifier device_id dans local_device_kv de B avant import_pack pour prouver l'invalidation A2
    const nextDeviceId = '0195bbbb-0000-7000-8000-00000000bbbb';
    driverB.exec(
      "UPDATE local_device_kv SET value_json = ? WHERE key = 'device_id';",
      [JSON.stringify(nextDeviceId)]
    );

    const importedPack = await bridgeB.client.importDeltaPack({
      packBytes: exportedPack.packBytes,
      expectedSha256: exportedPack.sha256,
      replayUnpushedLocalOps: true,
    });
    assert.equal(importedPack.snapshotHlc, exportedPack.snapshotHlc);
    assert.ok(importedPack.rebuiltFtsCount >= 2);
    assert.equal((await bridgeB.client.getRecord(rec1Id)).record?.title, 'Tâche Sync 1');

    // Invalidation A2 : la prochaine écriture sur B recharge cachedDeviceId & hlcClock depuis local_device_kv
    nowB += 10_000;
    const afterImportRecId = generateUuidV7(nowB + 5);
    const savedAfterImport = await bridgeB.client.upsertRecord(
      makeRecord({ id: afterImportRecId, ownerCarnetId: carnetId, title: 'Post Import Pack' })
    );
    assert.equal(savedAfterImport.hlc.endsWith(nextDeviceId), true);
  } finally {
    bridgeA.client.terminate();
    bridgeB.client.terminate();
    driverA.close();
    driverB.close();
  }
});

test('DataWorker RPC — Prompt 4 : query_space_status_counts, list_space_wbs_index, form_draft_*, inspect_backup_zip et sync_compact_journal', async () => {
  let fakeNow = 1_778_200_000_000;
  const driver = createNodeSqliteTestDriver();
  const bridge = createStructuredCloneBridge({
    baseDriver: driver,
    controllerOptions: { now: () => fakeNow },
  });

  try {
    await bridge.client.init('prompt4-rpc.db');
    const carnetId = generateUuidV7(fakeNow);
    await bridge.client.upsertSpace(
      makeSpace({ id: carnetId, kind: 'carnet', name: 'Carnet RPC P4' })
    );

    // 1. Agrégats SQL & index WBS sans plafond 80 (85 fiches)
    const parentId = generateUuidV7(fakeNow + 1);
    await bridge.client.upsertRecord(
      makeRecord({ id: parentId, ownerCarnetId: carnetId, title: 'Parent RPC', rankKey: 'a000' })
    );
    for (let i = 1; i <= 84; i += 1) {
      await bridge.client.upsertRecord(
        makeRecord({
          id: generateUuidV7(fakeNow + 10 + i),
          ownerCarnetId: carnetId,
          parentId,
          title: `Enfant RPC ${i}`,
          rankKey: `a${String(i).padStart(3, '0')}`,
          statusCode: i <= 80 ? 'active' : 'termine',
        })
      );
    }

    const countsRes = await bridge.client.querySpaceStatusCounts({ ownerCarnetId: carnetId });
    assert.equal(countsRes.counts.totalActive, 85);
    assert.equal(countsRes.counts.activeLeafCount, 80);
    assert.equal(countsRes.counts.byStatus.termine, 4);

    const wbsRes = await bridge.client.listSpaceWbsIndex({ ownerCarnetId: carnetId });
    assert.equal(wbsRes.items.length, 85);

    // 2. Source unique FormDrafts via RPC (persistance KV + isolation RAM coffre-fort)
    const savedNormal = await bridge.client.saveFormDraft({
      formType: 'element_editor',
      carnetId,
      recordId: null,
      isVaultScoped: false,
      payload: { title: 'Brouillon clair' },
    });
    assert.equal(savedNormal.draft.isVaultScoped, false);
    const loadedNormal = await bridge.client.loadFormDraft({
      formType: 'element_editor',
      carnetId,
      recordId: null,
      isVaultScoped: false,
    });
    assert.deepEqual(loadedNormal.draft?.payload, { title: 'Brouillon clair' });
    const clearedNormal = await bridge.client.clearFormDraft({
      formType: 'element_editor',
      carnetId,
      recordId: null,
      isVaultScoped: false,
    });
    assert.equal(clearedNormal.cleared, true);
    assert.equal(
      (await bridge.client.loadFormDraft({ formType: 'element_editor', carnetId, recordId: null })).draft,
      null
    );

    const vaultCarnetId = generateUuidV7(fakeNow + 500);
    await bridge.client.saveFormDraft({
      formType: 'element_editor',
      carnetId: vaultCarnetId,
      recordId: null,
      isVaultScoped: true,
      payload: { title: 'Secret coffre RAM' },
    });
    const kvRows = driver.query<{ key: string }>(
      "SELECT key FROM local_device_kv WHERE key LIKE 'draft:%';"
    );
    assert.equal(kvRows.length, 0, 'Un brouillon coffre-fort ne doit jamais être écrit dans local_device_kv');
    const loadedVault = await bridge.client.loadFormDraft({
      formType: 'element_editor',
      carnetId: vaultCarnetId,
      recordId: null,
      isVaultScoped: true,
    });
    assert.deepEqual(loadedVault.draft?.payload, { title: 'Secret coffre RAM' });
    const purgedVault = await bridge.client.purgeVaultDrafts(vaultCarnetId);
    assert.equal(purgedVault.purgedCount, 1);
    assert.equal(
      (
        await bridge.client.loadFormDraft({
          formType: 'element_editor',
          carnetId: vaultCarnetId,
          recordId: null,
          isVaultScoped: true,
        })
      ).draft,
      null
    );

    // 3. inspect_backup_zip sans mutation SQLite
    const exported = await bridge.client.exportBackupZip({ includeHumanCsv: true });
    const inspected = await bridge.client.inspectBackupZip(exported.zipBytes);
    assert.equal(inspected.report.valid, true);
    assert.equal(inspected.report.counts.carnets, 1);
    assert.equal(inspected.report.counts.activeRecords, 85);
    assert.equal(inspected.report.hasHumanCsv, true);

    // 4. sync_compact_journal (ne purge que les ops acquittées pushed_mask != 0)
    const pulled = await bridge.client.pullPendingSyncOps({ limit: 100 });
    assert.ok(pulled.ops.length >= 2);
    const horizonHlc = pulled.ops[1].hlc;
    const beforePushCompact = await bridge.client.compactSyncJournal(horizonHlc);
    assert.equal(beforePushCompact.compactedCount, 0);

    await bridge.client.markSyncOpsPushed([pulled.ops[0].opId, pulled.ops[1].opId]);
    fakeNow += 5_000;
    const afterPushCompact = await bridge.client.compactSyncJournal(horizonHlc);
    assert.equal(afterPushCompact.compactedCount, 2);
    assert.equal(afterPushCompact.compactedAtMs, fakeNow);
    const syncState = await bridge.client.getSyncState();
    assert.equal(syncState.lastCompactedAtMs, fakeNow);
  } finally {
    bridge.client.terminate();
    driver.close();
  }
});



