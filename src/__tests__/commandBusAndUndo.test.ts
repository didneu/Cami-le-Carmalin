/**
 * @file src/__tests__/commandBusAndUndo.test.ts
 * @description Tests bout-en-bout du cœur transactionnel Micro-Noyau (Lot 3.3.6) :
 *   `UndoStack` (`30`/`60`, invalidation `DeltaSync`, purge `vault_scope`) et `CommandBus`
 *   adossés au vrai SQLite (`NodeSqliteTestDriver` + `createDataWorkerController` + `DataWorkerClient`) :
 *   - Invariant `Action -> Undo -> Redo` (exactitude `records` + `FTS5`) ;
 *   - `CommandBatch` atomique (1 transaction `Undo` + rollback compensatoire intégral sur échec partiel) ;
 *   - Sécurité : `READ_ONLY_CARNET` (ACL + `EntitlementGate` + `meta_carnet`), `LAST_ADMIN_PROTECTED`,
 *     rejet mécanique `AI_HUMAN_CONFIRMATION_REQUIRED` même avec `confirmedDoubleCheck: true` ;
 *   - Conflit HLC `CONFLICT`, verrou anti-double-soumission `idempotencyToken`, propagation WBS,
 *     transfert inter-Carnets, récurrences idempotentes et purge brique Option B.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import {
  createDataWorkerController,
  type DataWorkerDriverLike,
} from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import {
  createDefaultSoloAdminProfile,
  createUserContext,
  normalizeUserProfile,
} from '../kernel/userContext.ts';
import {
  MAX_UNDO_GLOBAL_RAM,
  MAX_UNDO_PER_CARNET,
  createUndoStack,
} from '../kernel/undoStack.ts';
import { createCommandBus, type CommandBusEvent } from '../kernel/commandBus.ts';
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

async function createTestEnv(options: { readonly delayMs?: number } = {}) {
  const baseDriver = createNodeSqliteTestDriver();
  let clock = 1_765_400_000_000;
  const nextNow = () => {
    clock += 10;
    return clock;
  };
  let portRef: WorkerPortLike | null = null;
  let terminated = false;

  const controller = createDataWorkerController({
    openDriver: async () => toWorkerDriver(baseDriver),
    postMessage: (msg) => {
      if (terminated) return;
      const cloned = structuredClone(msg);
      queueMicrotask(() => { if (!terminated) portRef?.onmessage?.({ data: cloned }); });
    },
    now: nextNow,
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
          queueMicrotask(() => {
            void (async () => {
              if (options.delayMs) await new Promise((r) => setTimeout(r, options.delayMs));
              if (terminated) return;
              const rawResp = await controller.handleRequest(clonedReq);
              if (terminated) return;
              portRef?.onmessage?.({ data: structuredClone(rawResp) });
            })();
          });
        },
        terminate() { terminated = true; },
      };
      return portRef;
    },
  });

  await client.init();
  const userContext = createUserContext();
  const entitlementGate = createEntitlementGate();
  const undoStack = createUndoStack();
  const bus = createCommandBus({
    dataPort: client,
    userContext,
    entitlementGate,
    undoStack,
    now: nextNow,
  });

  const cleanup = () => {
    client.terminate();
    baseDriver.close();
  };

  return { baseDriver, client, userContext, entitlementGate, undoStack, bus, nextNow, cleanup };
}

function makeSpace(overrides: Partial<CanonicalSpace> & Pick<CanonicalSpace, 'id' | 'kind' | 'name'>): CanonicalSpace {
  return {
    templateId: '1',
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
    createdAtMs: 1_765_400_000_000,
    updatedAtMs: 1_765_400_000_000,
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
  return { scopeCarnetId: null, meta: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null, ...overrides };
}

test('Invariant Action -> Undo -> Redo sur SQLite réel (exactitude records & FTS5)', async () => {
  const env = await createTestEnv();
  try {
    const events: CommandBusEvent[] = [];
    const unsub = env.bus.subscribe((ev) => events.push(ev));

    const carnetId = generateUuidV7(env.nextNow());
    await env.client.upsertSpace(makeSpace({ id: carnetId, kind: 'carnet', name: 'Carnet Principal' }));

    const recId = generateUuidV7(env.nextNow());
    const initialRec = makeRecord({
      id: recId,
      ownerCarnetId: carnetId,
      title: 'Facture Plombier Initiale',
      statusCode: 'nouveau',
      priorityCode: 'important',
      facets: { notes: { text: 'Devis chaudiere valide' } },
    });

    const createRes = await env.bus.dispatch({ kind: 'record.create', record: initialRec });
    assert.equal(createRes.ok, true);
    assert.equal(env.bus.getUndoSnapshot(carnetId).undoCount, 1);

    const updateRes = await env.bus.dispatch({
      kind: 'record.update',
      recordId: recId,
      patch: {
        title: 'Facture Plombier Reglee',
        statusCode: 'termine',
        facets: { notes: { text: 'Virement bancaire effectue' } },
      },
    });
    assert.equal(updateRes.ok, true);
    assert.equal(env.bus.getUndoSnapshot(carnetId).undoCount, 2);

    // Vérifie FTS5 après modification
    const ftsAfterUpdate = await env.client.queryRecords({ ownerCarnetId: carnetId, searchQuery: 'Virement', limit: 30, offset: 0 });
    assert.equal(ftsAfterUpdate.page.totalCount, 1);
    const ftsOldGone = await env.client.queryRecords({ ownerCarnetId: carnetId, searchQuery: 'chaudiere', limit: 30, offset: 0 });
    assert.equal(ftsOldGone.page.totalCount, 0);

    // 1er Undo : retour exact avant update dans records & FTS5
    const undo1 = await env.bus.undo(carnetId);
    assert.equal(undo1.ok, true);
    const afterUndo1 = (await env.client.getRecord(recId)).record;
    assert.ok(afterUndo1);
    assert.equal(afterUndo1.title, 'Facture Plombier Initiale');
    assert.equal(afterUndo1.statusCode, 'nouveau');
    assert.equal(afterUndo1.priorityCode, 'important');
    assert.deepEqual(afterUndo1.facets, { notes: { text: 'Devis chaudiere valide' } });

    const ftsAfterUndo1 = await env.client.queryRecords({ ownerCarnetId: carnetId, searchQuery: 'chaudiere', limit: 30, offset: 0 });
    assert.equal(ftsAfterUndo1.page.totalCount, 1);
    const ftsVirementGone = await env.client.queryRecords({ ownerCarnetId: carnetId, searchQuery: 'Virement', limit: 30, offset: 0 });
    assert.equal(ftsVirementGone.page.totalCount, 0);

    // 1er Redo : rétablissement exact dans records & FTS5
    const redo1 = await env.bus.redo(carnetId);
    assert.equal(redo1.ok, true);
    const afterRedo1 = (await env.client.getRecord(recId)).record;
    assert.ok(afterRedo1);
    assert.equal(afterRedo1.title, 'Facture Plombier Reglee');
    assert.equal(afterRedo1.statusCode, 'termine');
    assert.deepEqual(afterRedo1.facets, { notes: { text: 'Virement bancaire effectue' } });

    const ftsAfterRedo1 = await env.client.queryRecords({ ownerCarnetId: carnetId, searchQuery: 'Virement', limit: 30, offset: 0 });
    assert.equal(ftsAfterRedo1.page.totalCount, 1);

    // Double Undo jusqu'à annuler la création, puis double Redo
    assert.equal((await env.bus.undo(carnetId)).ok, true);
    assert.equal((await env.bus.undo(carnetId)).ok, true);
    assert.equal((await env.client.getRecord(recId)).record, null);
    assert.equal((await env.client.queryRecords({ ownerCarnetId: carnetId, searchQuery: 'Facture', limit: 30, offset: 0 })).page.totalCount, 0);

    assert.equal((await env.bus.redo(carnetId)).ok, true);
    assert.equal((await env.client.getRecord(recId)).record?.title, 'Facture Plombier Initiale');
    assert.equal((await env.bus.redo(carnetId)).ok, true);
    assert.equal((await env.client.getRecord(recId)).record?.title, 'Facture Plombier Reglee');

    unsub();
    const countBefore = events.length;
    await env.bus.undo(carnetId);
    assert.equal(events.length, countBefore);
  } finally {
    env.cleanup();
  }
});

test('CommandBatch atomique — 1 seul Undo/Redo sur 3 mutations et rollback compensatoire intégral sur échec partiel', async () => {
  const env = await createTestEnv();
  try {
    const carnetOk = generateUuidV7(env.nextNow());
    const carnetReadOnly = generateUuidV7(env.nextNow());
    const activeUser = env.userContext.getActiveUser()!;
    const otherUser = normalizeUserProfile({
      userId: generateUuidV7(env.nextNow()),
      displayName: 'Collaborateur',
      role: 'standard',
    });
    env.userContext.setUsers([activeUser, otherUser], otherUser.userId);

    await env.client.upsertSpace(makeSpace({
      id: carnetOk,
      kind: 'carnet',
      name: 'Carnet Collaborateur',
      payload: { access: { visibility: 'private', ownerUserId: otherUser.userId, acl: {} } },
    }));
    await env.client.upsertSpace(makeSpace({
      id: carnetReadOnly,
      kind: 'carnet',
      name: 'Carnet Lecture Seule',
      payload: { access: { visibility: 'shared', ownerUserId: activeUser.userId, acl: { [otherUser.userId]: 'read' } } },
    }));

    // Rejet lot vide
    const emptyRes = await env.bus.dispatchBatch({
      batchId: generateUuidV7(env.nextNow()),
      carnetId: carnetOk,
      labelKey: 'action.save',
      commands: [],
    });
    assert.equal(emptyRes.ok, false);
    if (!emptyRes.ok) assert.equal(emptyRes.code, 'VALIDATION_ERROR');

    // Lot valide de 3 commandes (2 créations + 1 mise à jour) -> 1 seule transaction Undo
    const r1 = generateUuidV7(env.nextNow());
    const r2 = generateUuidV7(env.nextNow());
    const batchOk = await env.bus.dispatchBatch({
      batchId: generateUuidV7(env.nextNow()),
      carnetId: carnetOk,
      labelKey: 'action.save',
      commands: [
        { kind: 'record.create', record: makeRecord({ id: r1, ownerCarnetId: carnetOk, title: 'Lot Alpha' }) },
        { kind: 'record.create', record: makeRecord({ id: r2, ownerCarnetId: carnetOk, title: 'Lot Beta' }) },
        { kind: 'record.update', recordId: r1, patch: { title: 'Lot Alpha Modifie', statusCode: 'termine' } },
      ],
    });
    assert.equal(batchOk.ok, true);
    assert.equal(env.bus.getUndoSnapshot(carnetOk).undoCount, 1);
    assert.equal((await env.client.getRecord(r1)).record?.title, 'Lot Alpha Modifie');
    assert.equal((await env.client.getRecord(r2)).record?.title, 'Lot Beta');

    // 1 seul Undo défait les 3 mutations
    const batchUndo = await env.bus.undo(carnetOk);
    assert.equal(batchUndo.ok, true);
    assert.equal((await env.client.getRecord(r1)).record, null);
    assert.equal((await env.client.getRecord(r2)).record, null);

    // 1 seul Redo rétablit les 3 mutations
    const batchRedo = await env.bus.redo(carnetOk);
    assert.equal(batchRedo.ok, true);
    assert.equal((await env.client.getRecord(r1)).record?.title, 'Lot Alpha Modifie');
    assert.equal((await env.client.getRecord(r1)).record?.statusCode, 'termine');
    assert.equal((await env.client.getRecord(r2)).record?.title, 'Lot Beta');

    // Lot dont la 3e commande échoue en READ_ONLY_CARNET -> rollback intégral des 2 premières commandes
    const rFail1 = generateUuidV7(env.nextNow());
    const rFail2 = generateUuidV7(env.nextNow());
    const rRo = generateUuidV7(env.nextNow());
    const undoCountBefore = env.bus.getUndoSnapshot(carnetOk).undoCount;

    const batchFailRo = await env.bus.dispatchBatch({
      batchId: generateUuidV7(env.nextNow()),
      carnetId: carnetOk,
      labelKey: 'action.save',
      commands: [
        { kind: 'record.create', record: makeRecord({ id: rFail1, ownerCarnetId: carnetOk, title: 'Doit Disparaître 1' }) },
        { kind: 'record.update', recordId: r1, patch: { title: 'Modification Temporaire Annulee' } },
        { kind: 'record.create', targetCarnetId: carnetReadOnly, record: makeRecord({ id: rRo, ownerCarnetId: carnetReadOnly, title: 'Refuse RO' }) },
      ],
    });
    assert.equal(batchFailRo.ok, false);
    if (!batchFailRo.ok) assert.equal(batchFailRo.code, 'READ_ONLY_CARNET');
    assert.equal((await env.client.getRecord(rFail1)).record, null);
    assert.equal((await env.client.getRecord(rRo)).record, null);
    assert.equal((await env.client.getRecord(r1)).record?.title, 'Lot Alpha Modifie');
    assert.equal(env.bus.getUndoSnapshot(carnetOk).undoCount, undoCountBefore);

    // Lot dont la 3e commande échoue en VALIDATION_ERROR -> rollback complet
    const batchFailVal = await env.bus.dispatchBatch({
      batchId: generateUuidV7(env.nextNow()),
      carnetId: carnetOk,
      labelKey: 'action.save',
      commands: [
        { kind: 'record.create', record: makeRecord({ id: rFail2, ownerCarnetId: carnetOk, title: 'Doit Disparaître 2' }) },
        { kind: 'record.update', recordId: rFail2, patch: { title: 'Maj Temporaire' } },
        { kind: 'record.update', recordId: generateUuidV7(env.nextNow()), patch: { title: 'Cible Inexistante' } },
      ],
    });
    assert.equal(batchFailVal.ok, false);
    if (!batchFailVal.ok) assert.equal(batchFailVal.code, 'VALIDATION_ERROR');
    assert.equal((await env.client.getRecord(rFail2)).record, null);
    assert.equal(env.bus.getUndoSnapshot(carnetOk).undoCount, undoCountBefore);
  } finally {
    env.cleanup();
  }
});

test('Sécurité & Permissions — READ_ONLY_CARNET (ACL, EntitlementGate, meta_carnet), LAST_ADMIN_PROTECTED & rejet mécanique IA Niveau 2', async () => {
  const env = await createTestEnv();
  try {
    const admin = env.userContext.getActiveUser()!;
    const standardUser = normalizeUserProfile({
      userId: generateUuidV7(env.nextNow()),
      displayName: 'Standard',
      role: 'standard',
    });
    env.userContext.setUsers([admin, standardUser], admin.userId);

    const adminProfileSpace = makeSpace({
      id: admin.userId,
      kind: 'user_profile',
      name: admin.displayName,
      payload: { userId: admin.userId, role: 'admin', displayName: admin.displayName },
    });
    await env.client.upsertSpace(adminProfileSpace);

    const carnetPrivateAdmin = generateUuidV7(env.nextNow());
    const carnetTemplate31 = generateUuidV7(env.nextNow());
    const metaCarnetId = generateUuidV7(env.nextNow());
    await env.client.upsertSpace(makeSpace({
      id: carnetPrivateAdmin,
      kind: 'carnet',
      name: 'Carnet Prive Admin',
      templateId: '1',
      payload: { access: { visibility: 'private', ownerUserId: admin.userId, acl: {} }, enabledModules: ['etats', 'priorites'] },
    }));
    await env.client.upsertSpace(makeSpace({
      id: carnetTemplate31,
      kind: 'carnet',
      name: 'Facturation Pro',
      templateId: '31',
      payload: { access: { visibility: 'private', ownerUserId: admin.userId, acl: {} } },
    }));
    await env.client.upsertSpace(makeSpace({
      id: metaCarnetId,
      kind: 'meta_carnet',
      name: 'Carnet Combine',
      payload: { sourceCarnetIds: [carnetPrivateAdmin] },
    }));

    const existingRecId = generateUuidV7(env.nextNow());
    await env.bus.dispatch({
      kind: 'record.create',
      record: makeRecord({
        id: existingRecId,
        ownerCarnetId: carnetPrivateAdmin,
        title: 'Element Protege',
        facets: { etats: { stateId: 'ok' }, priorites: { note: 'keep' } },
      }),
    });

    // 1. Carnet combiné sans routage -> READ_ONLY_CARNET + 0 ligne écrite
    const metaRecId = generateUuidV7(env.nextNow());
    const metaReject = await env.bus.dispatch({
      kind: 'record.create',
      targetCarnetId: metaCarnetId,
      record: makeRecord({ id: metaRecId, ownerCarnetId: metaCarnetId, title: 'Interdit Meta' }),
    });
    assert.equal(metaReject.ok, false);
    if (!metaReject.ok) assert.equal(metaReject.code, 'READ_ONLY_CARNET');
    assert.equal((await env.client.getRecord(metaRecId)).record, null);

    // 2. ACL Lecture seule (standardUser sur Carnet privé de admin) -> READ_ONLY_CARNET + 0 écriture
    env.userContext.setActiveUser(standardUser.userId);
    const aclRecId = generateUuidV7(env.nextNow());
    const aclReject = await env.bus.dispatch({
      kind: 'record.create',
      record: makeRecord({ id: aclRecId, ownerCarnetId: carnetPrivateAdmin, title: 'Refuse ACL' }),
    });
    assert.equal(aclReject.ok, false);
    if (!aclReject.ok) {
      assert.equal(aclReject.code, 'READ_ONLY_CARNET');
      assert.equal(aclReject.whyKey, 'notify.blocked_readonly_why');
      assert.equal(aclReject.howToUnblockKey, 'notify.blocked_readonly_how');
    }
    assert.equal((await env.client.getRecord(aclRecId)).record, null);

    // 3. EntitlementGate readOnly (simulateur 'gratuit' sur template 31) -> READ_ONLY_CARNET + 0 écriture
    env.userContext.setActiveUser(admin.userId);
    env.entitlementGate.setDevSimulatedTier('gratuit');
    const entRecId = generateUuidV7(env.nextNow());
    const entReject = await env.bus.dispatch({
      kind: 'record.create',
      record: makeRecord({ id: entRecId, ownerCarnetId: carnetTemplate31, title: 'Refuse Offre' }),
    });
    assert.equal(entReject.ok, false);
    if (!entReject.ok) assert.equal(entReject.code, 'READ_ONLY_CARNET');
    assert.equal((await env.client.getRecord(entRecId)).record, null);
    env.entitlementGate.setDevSimulatedTier(null);

    // 4. LAST_ADMIN_PROTECTED : rétrogradation et suppression du dernier admin actif
    const demoteRes = await env.bus.dispatch({
      kind: 'space.upsert',
      space: {
        ...adminProfileSpace,
        payload: { ...adminProfileSpace.payload, role: 'standard' },
      },
    });
    assert.equal(demoteRes.ok, false);
    if (!demoteRes.ok) {
      assert.equal(demoteRes.code, 'LAST_ADMIN_PROTECTED');
      assert.equal(demoteRes.whyKey, 'notify.blocked_last_admin_why');
      assert.equal(demoteRes.howToUnblockKey, 'notify.blocked_last_admin_how');
    }
    assert.equal((await env.client.getSpace(admin.userId)).space?.payload.role, 'admin');

    const delAdminRes = await env.bus.dispatch({
      kind: 'space.delete',
      spaceId: admin.userId,
      confirmedDoubleCheck: true,
    });
    assert.equal(delAdminRes.ok, false);
    if (!delAdminRes.ok) assert.equal(delAdminRes.code, 'LAST_ADMIN_PROTECTED');
    assert.ok((await env.client.getSpace(admin.userId)).space);

    // 5. Sécurité IA Niveau 2 (actorKind: 'ai') — rejet mécanique MÊME avec confirmedDoubleCheck: true
    const aiPurge = await env.bus.dispatch({
      kind: 'record.purge',
      recordIds: [existingRecId],
      confirmedDoubleCheck: true,
      actorKind: 'ai',
    });
    assert.equal(aiPurge.ok, false);
    if (!aiPurge.ok) {
      assert.equal(aiPurge.code, 'AI_HUMAN_CONFIRMATION_REQUIRED');
      assert.equal(aiPurge.whyKey, 'notify.ai_confirm_required_why');
      assert.equal(aiPurge.howToUnblockKey, 'notify.ai_confirm_required_how');
    }
    assert.ok((await env.client.getRecord(existingRecId)).record);

    const aiSpaceDel = await env.bus.dispatch({
      kind: 'space.delete',
      spaceId: carnetPrivateAdmin,
      confirmedDoubleCheck: true,
      actorKind: 'ai',
    });
    assert.equal(aiSpaceDel.ok, false);
    if (!aiSpaceDel.ok) assert.equal(aiSpaceDel.code, 'AI_HUMAN_CONFIRMATION_REQUIRED');
    assert.ok((await env.client.getSpace(carnetPrivateAdmin)).space);

    const aiBriquePurge = await env.bus.dispatch({
      kind: 'brique.purge_zero_trace',
      carnetId: carnetPrivateAdmin,
      briqueId: 'etats',
      confirmedDoubleCheck: true,
      actorKind: 'ai',
    });
    assert.equal(aiBriquePurge.ok, false);
    if (!aiBriquePurge.ok) assert.equal(aiBriquePurge.code, 'AI_HUMAN_CONFIRMATION_REQUIRED');
    assert.deepEqual((await env.client.getRecord(existingRecId)).record?.facets.etats, { stateId: 'ok' });

    // IA modifiant appLockConfig / role / pendingResetEnvelope d'un user_profile -> rejet mécanique
    const aiLockMod = await env.bus.dispatch({
      kind: 'space.upsert',
      actorKind: 'ai',
      space: {
        ...adminProfileSpace,
        payload: { ...adminProfileSpace.payload, appLockConfig: { enabled: false, mode: 'access_only', autoLockIdleMinutes: 5, backgroundGraceSeconds: 30, adminEscrowEnabled: false } },
      },
    });
    assert.equal(aiLockMod.ok, false);
    if (!aiLockMod.ok) assert.equal(aiLockMod.code, 'AI_HUMAN_CONFIRMATION_REQUIRED');

    // Lot IA contenant 1 action Niveau 1 + 1 action Niveau 2 -> rejet AVANT toute écriture (0 résidu)
    const aiBatchCreatedId = generateUuidV7(env.nextNow());
    const aiBatchRes = await env.bus.dispatchBatch({
      batchId: generateUuidV7(env.nextNow()),
      carnetId: carnetPrivateAdmin,
      labelKey: 'action.save',
      actorKind: 'ai',
      commands: [
        { kind: 'record.create', record: makeRecord({ id: aiBatchCreatedId, ownerCarnetId: carnetPrivateAdmin, title: 'Ne Doit Pas Exister' }) },
        { kind: 'record.purge', recordIds: [existingRecId], confirmedDoubleCheck: true, actorKind: 'human' },
      ],
    });
    assert.equal(aiBatchRes.ok, false);
    if (!aiBatchRes.ok) assert.equal(aiBatchRes.code, 'AI_HUMAN_CONFIRMATION_REQUIRED');
    assert.equal((await env.client.getRecord(aiBatchCreatedId)).record, null);

    // Humain sans confirmedDoubleCheck -> VALIDATION_ERROR ; avec confirmedDoubleCheck: true -> OK
    const humanNoConfirm = await env.bus.dispatch({
      kind: 'brique.purge_zero_trace',
      carnetId: carnetPrivateAdmin,
      briqueId: 'etats',
      confirmedDoubleCheck: false,
    });
    assert.equal(humanNoConfirm.ok, false);
    if (!humanNoConfirm.ok) assert.equal(humanNoConfirm.code, 'VALIDATION_ERROR');

    const humanConfirm = await env.bus.dispatch({
      kind: 'brique.purge_zero_trace',
      carnetId: carnetPrivateAdmin,
      briqueId: 'etats',
      confirmedDoubleCheck: true,
    });
    assert.equal(humanConfirm.ok, true);
    const afterBriquePurge = (await env.client.getRecord(existingRecId)).record;
    assert.equal(afterBriquePurge?.facets.etats, undefined);
    assert.deepEqual(afterBriquePurge?.facets.priorites, { note: 'keep' });
    const spaceAfterPurge = (await env.client.getSpace(carnetPrivateAdmin)).space;
    assert.deepEqual(spaceAfterPurge?.payload.enabledModules, ['priorites']);

    // Vérification finale : une fois qu'un 2e admin existe, rétrogradation du 1er admin autorisée
    const admin2 = createDefaultSoloAdminProfile({ userId: generateUuidV7(env.nextNow()), displayName: 'Co-Admin' });
    env.userContext.upsertUser(admin2);
    const demoteAllowed = await env.bus.dispatch({
      kind: 'space.upsert',
      space: { ...adminProfileSpace, payload: { ...adminProfileSpace.payload, role: 'standard' } },
    });
    assert.equal(demoteAllowed.ok, true);
  } finally {
    env.cleanup();
  }
});

test('Plafonds Undo (30/Carnet, 60 global RAM), invalidation DeltaSync, purge vault_scope, conflit HLC et idempotence concurrente', async () => {
  // 1. Plafonds purs sur UndoStack : 35 actions sur 1 Carnet -> 30 ; 3 Carnets × 25 actions -> 60 global
  const stack = createUndoStack();
  const c1 = generateUuidV7(1_765_401_000_000);
  const c2 = generateUuidV7(1_765_401_000_001);
  const c3 = generateUuidV7(1_765_401_000_002);

  for (let i = 0; i < 35; i += 1) {
    stack.push({
      transactionId: generateUuidV7(1_765_401_001_000 + i),
      carnetId: c1,
      labelKey: 'action.edit',
      createdAtMs: 1_000 + i,
      expectedEntityHlcs: [{ entityId: `rec-c1-${i}`, expectedHlc: `hlc-${i}` }],
      doOps: [],
      undoOps: [],
    });
  }
  assert.equal(stack.getSnapshot(c1).undoCount, MAX_UNDO_PER_CARNET);
  assert.equal(stack.getTotalStoredCount(), 30);

  stack.clear();
  for (const [idx, cid] of [c1, c2, c3].entries()) {
    for (let i = 0; i < 25; i += 1) {
      stack.push({
        transactionId: generateUuidV7(1_765_401_010_000 + idx * 100 + i),
        carnetId: cid,
        labelKey: 'action.edit',
        createdAtMs: 10_000 + idx * 100 + i,
        expectedEntityHlcs: [{ entityId: `rec-${idx}-${i}`, expectedHlc: `hlc-${idx}-${i}` }],
        doOps: [],
        undoOps: [],
      });
    }
  }
  assert.equal(stack.getTotalStoredCount(), MAX_UNDO_GLOBAL_RAM);
  assert.equal(stack.getSnapshot(c3).undoCount, 25);
  assert.equal(stack.getSnapshot(c2).undoCount, 25);
  assert.equal(stack.getSnapshot(c1).undoCount, 10);

  // Invalidation ciblée DeltaSync et purge vault_scope
  const invalidated = stack.invalidateForRemoteEntities(['rec-2-24', 'rec-1-10']);
  assert.equal(invalidated, 2);
  assert.equal(stack.getSnapshot(c3).undoCount, 24);
  assert.equal(stack.getSnapshot(c2).undoCount, 24);

  stack.purgeForVaultScope(c2);
  assert.equal(stack.getSnapshot(c2).undoCount, 0);
  assert.equal(stack.getSnapshot(c2).redoCount, 0);

  // 2. Conflit HLC et double-soumission concurrente sur SQLite réel
  const env = await createTestEnv({ delayMs: 15 });
  try {
    const carnetId = generateUuidV7(env.nextNow());
    await env.client.upsertSpace(makeSpace({ id: carnetId, kind: 'carnet', name: 'Carnet Concurrence' }));

    // Double-soumission concurrente avec même idempotencyToken -> 1 seule écriture SQLite
    const sharedRecId = generateUuidV7(env.nextNow());
    const token = 'idem-submit-001';
    const [resA, resB] = await Promise.all([
      env.bus.dispatch({
        kind: 'record.create',
        idempotencyToken: token,
        record: makeRecord({ id: sharedRecId, ownerCarnetId: carnetId, title: 'Element Unique' }),
      }),
      env.bus.dispatch({
        kind: 'record.create',
        idempotencyToken: token,
        record: makeRecord({ id: sharedRecId, ownerCarnetId: carnetId, title: 'Element Unique' }),
      }),
    ]);
    assert.equal(resA.ok, true);
    assert.equal(resB.ok, true);
    if (resA.ok && resB.ok) assert.equal(resA.transactionId, resB.transactionId);

    const resC = await env.bus.dispatch({
      kind: 'record.create',
      idempotencyToken: token,
      record: makeRecord({ id: sharedRecId, ownerCarnetId: carnetId, title: 'Element Unique' }),
    });
    assert.equal(resC.ok, true);
    const page = await env.client.queryRecords({ ownerCarnetId: carnetId, limit: 30, offset: 0 });
    assert.equal(page.page.totalCount, 1);
    assert.equal(env.bus.getUndoSnapshot(carnetId).undoCount, 1);

    // Simulation d'un delta distant modifiant l'élément directement dans DataWorker -> Undo renvoie CONFLICT
    const remoteCurrent = (await env.client.getRecord(sharedRecId)).record!;
    await env.client.upsertRecord({ ...remoteCurrent, title: 'Modifie Par Autre Appareil', hlcUpdated: '' });

    const conflictUndo = await env.bus.undo(carnetId);
    assert.equal(conflictUndo.ok, false);
    if (!conflictUndo.ok) {
      assert.equal(conflictUndo.code, 'CONFLICT');
      assert.equal(conflictUndo.whyKey, 'notify.undo_conflict_why');
      assert.equal(conflictUndo.howToUnblockKey, 'notify.undo_conflict_how');
    }
    assert.equal(env.bus.getUndoSnapshot(carnetId).canUndo, false);
    assert.equal((await env.client.getRecord(sharedRecId)).record?.title, 'Modifie Par Autre Appareil');

    // Invalidation & purge via façade CommandBus
    const rec2 = generateUuidV7(env.nextNow());
    await env.bus.dispatch({ kind: 'record.create', record: makeRecord({ id: rec2, ownerCarnetId: carnetId, title: 'Vault Test' }) });
    assert.equal(env.bus.invalidateForRemoteEntities([rec2]), 1);
    assert.equal(env.bus.getUndoSnapshot(carnetId).undoCount, 0);

    const rec3 = generateUuidV7(env.nextNow());
    await env.bus.dispatch({ kind: 'record.create', record: makeRecord({ id: rec3, ownerCarnetId: carnetId, title: 'Vault Lock' }) });
    assert.equal(env.bus.getUndoSnapshot(carnetId).undoCount, 1);
    env.bus.purgeForVaultScope(carnetId);
    assert.equal(env.bus.getUndoSnapshot(carnetId).undoCount, 0);
  } finally {
    env.cleanup();
  }
});

test('Commandes avancées — propagation WBS, transfert inter-Carnets + liens, corbeille cascade & récurrences idempotentes', async () => {
  const env = await createTestEnv();
  try {
    const carnetA = generateUuidV7(env.nextNow());
    const carnetB = generateUuidV7(env.nextNow());
    await env.client.upsertSpace(makeSpace({ id: carnetA, kind: 'carnet', name: 'Source A' }));
    await env.client.upsertSpace(makeSpace({ id: carnetB, kind: 'carnet', name: 'Destination B' }));

    const parentId = generateUuidV7(env.nextNow());
    const childId = generateUuidV7(env.nextNow());
    const contactId = generateUuidV7(env.nextNow());
    await env.bus.dispatch({
      kind: 'record.create',
      record: makeRecord({
        id: parentId, ownerCarnetId: carnetA, title: 'Projet Parent',
        timeMode: 'date_only', startLocal: '2026-06-01', startUtcMs: Date.UTC(2026, 5, 1),
      }),
    });
    await env.bus.dispatch({
      kind: 'record.create',
      record: makeRecord({
        id: childId, ownerCarnetId: carnetA, parentId, title: 'Sous-element 1',
        timeMode: 'date_only', startLocal: '2026-06-02', startUtcMs: Date.UTC(2026, 5, 2),
      }),
    });
    await env.client.upsertRecord(makeRecord({ id: contactId, ownerCarnetId: null, kind: 'person_physical', title: 'Contact' }));

    const linkId = generateUuidV7(env.nextNow());
    await env.bus.dispatch({
      kind: 'link.upsert',
      link: makeLink({ id: linkId, scopeCarnetId: carnetA, sourceId: parentId, targetId: contactId, relationType: 'actor' }),
    });

    // Propagation WBS dates_shift (+2 jours) en 1 seule transaction Undo
    const twoDaysMs = 2 * 86_400_000;
    const wbsShift = await env.bus.dispatch({
      kind: 'record.propagate_wbs',
      parentRecordId: parentId,
      scope: 'dates_shift',
      deltaMs: twoDaysMs,
    });
    assert.equal(wbsShift.ok, true);
    assert.equal((await env.client.getRecord(parentId)).record?.startLocal, '2026-06-03');
    assert.equal((await env.client.getRecord(childId)).record?.startLocal, '2026-06-04');
    assert.equal((await env.bus.undo(carnetA)).ok, true);
    assert.equal((await env.client.getRecord(parentId)).record?.startLocal, '2026-06-01');
    assert.equal((await env.client.getRecord(childId)).record?.startLocal, '2026-06-02');

    // Transfert inter-Carnets (move) mettant à jour branche WBS + scopeCarnetId des liens + brique activée
    const transferRes = await env.bus.dispatch({
      kind: 'record.transfer_carnet',
      rootRecordIds: [parentId],
      sourceCarnetId: carnetA,
      destinationCarnetId: carnetB,
      mode: 'move',
      enableBriqueIds: ['acteurs'],
    });
    assert.equal(transferRes.ok, true);
    assert.equal((await env.client.getRecord(parentId)).record?.ownerCarnetId, carnetB);
    assert.equal((await env.client.getRecord(childId)).record?.ownerCarnetId, carnetB);
    const movedLinks = await env.client.queryLinks({ recordId: parentId, direction: 'outgoing' });
    assert.equal(movedLinks.links[0]?.scopeCarnetId, carnetB);
    assert.deepEqual((await env.client.getSpace(carnetB)).space?.payload.enabledModules, ['acteurs']);

    // Corbeille cascade + restauration
    const trashRes = await env.bus.dispatch({
      kind: 'record.trash',
      recordIds: [parentId],
      cascadeActiveChildren: true,
    });
    assert.equal(trashRes.ok, true);
    assert.equal((await env.client.getRecord(parentId)).record?.statusCode, 'supprime');
    assert.equal((await env.client.getRecord(childId)).record?.statusCode, 'supprime');

    const restoreRes = await env.bus.dispatch({ kind: 'record.restore', recordIds: [parentId, childId] });
    assert.equal(restoreRes.ok, true);
    assert.equal((await env.client.getRecord(parentId)).record?.statusCode, 'active');
    assert.equal((await env.client.getRecord(childId)).record?.trashedAtMs, null);

    // Récurrence idempotente (2 appels avec même recurrenceOriginKey -> 1 seule occurrence matérialisée)
    const occKey = { seriesId: parentId, originDate: '2026-06-15', occIdx: 2 };
    const comp1 = await env.bus.dispatch({
      kind: 'record.complete_recurrence',
      seriesRecordId: parentId,
      idempotencyKey: occKey,
      completedAtMs: env.nextNow(),
    });
    const comp2 = await env.bus.dispatch({
      kind: 'record.complete_recurrence',
      seriesRecordId: parentId,
      idempotencyKey: occKey,
      completedAtMs: env.nextNow(),
    });
    assert.equal(comp1.ok, true);
    assert.equal(comp2.ok, true);
    if (comp1.ok && comp2.ok) assert.deepEqual(comp1.affectedIds, comp2.affectedIds);

    const detachRes = await env.bus.dispatch({
      kind: 'record.detach_recurrence',
      seriesRecordId: parentId,
      idempotencyKey: occKey,
      overridePatch: { title: 'Occurrence Detachee' },
    });
    assert.equal(detachRes.ok, true);
    if (detachRes.ok) {
      assert.equal((await env.client.getRecord(detachRes.affectedIds[0])).record?.title, 'Occurrence Detachee');
    }
  } finally {
    env.cleanup();
  }
});

test('Audit Tranche 3.3 (P0.2/1A & P0.3) — création Carnet irréversible dans Undo & link.delete durci à froid', async () => {
  const env = await createTestEnv();
  try {
    const admin = env.userContext.getActiveUser()!;
    const cid = generateUuidV7(env.nextNow());
    const createCarnetRes = await env.bus.dispatch({
      kind: 'space.upsert',
      space: makeSpace({
        id: cid,
        kind: 'carnet',
        name: 'Carnet Initial',
        templateId: '31',
        payload: { access: { visibility: 'private', ownerUserId: admin.userId, acl: {} } },
      }),
    });
    assert.equal(createCarnetRes.ok, true);
    // Arbitrage 1A : la création d'un nouveau Carnet ne s'empile pas dans Undo
    assert.equal(env.bus.getUndoSnapshot(cid).canUndo, false);
    const undoEmpty = await env.bus.undo(cid);
    assert.equal(undoEmpty.ok, false);
    assert.equal((await env.client.getSpace(cid)).space?.name, 'Carnet Initial');

    // La modification d'un Carnet existant reste annulable (Undo) sans jamais supprimer le Carnet
    const renameRes = await env.bus.dispatch({
      kind: 'space.upsert',
      space: makeSpace({
        id: cid,
        kind: 'carnet',
        name: 'Carnet Renommé',
        templateId: '31',
        payload: { access: { visibility: 'private', ownerUserId: admin.userId, acl: {} } },
      }),
    });
    assert.equal(renameRes.ok, true);
    assert.equal(env.bus.getUndoSnapshot(cid).canUndo, true);
    assert.equal((await env.bus.undo(cid)).ok, true);
    assert.equal((await env.client.getSpace(cid)).space?.name, 'Carnet Initial');
    assert.equal(env.bus.getUndoSnapshot(cid).canUndo, false);

    // P0.3 : créer 2 éléments + 1 lien, puis recréer un CommandBus à froid (linkCache vide)
    const r1 = generateUuidV7(env.nextNow());
    const r2 = generateUuidV7(env.nextNow());
    const linkId = generateUuidV7(env.nextNow());
    await env.bus.dispatch({ kind: 'record.create', record: makeRecord({ id: r1, ownerCarnetId: cid, title: 'Source' }) });
    await env.bus.dispatch({ kind: 'record.create', record: makeRecord({ id: r2, ownerCarnetId: cid, title: 'Cible' }) });
    await env.bus.dispatch({
      kind: 'link.upsert',
      link: makeLink({ id: linkId, scopeCarnetId: cid, sourceId: r1, targetId: r2, relationType: 'depends_on' }),
    });

    const coldBus = createCommandBus({
      dataPort: env.client,
      userContext: env.userContext,
      entitlementGate: env.entitlementGate,
      now: env.nextNow,
    });

    // 1. À froid sans targetCarnetId ni sourceRecordId -> VALIDATION_ERROR (jamais d'effacement aveugle)
    const blindDel = await coldBus.dispatch({ kind: 'link.delete', linkId });
    assert.equal(blindDel.ok, false);
    if (!blindDel.ok) assert.equal(blindDel.code, 'VALIDATION_ERROR');
    assert.equal((await env.client.queryLinks({ recordId: r1, direction: 'outgoing' })).links.length, 1);

    // 2. À froid avec sourceRecordId sur Carnet readOnly -> READ_ONLY_CARNET
    env.entitlementGate.setMode('downgraded_readonly');
    const roDel = await coldBus.dispatch({ kind: 'link.delete', linkId, sourceRecordId: r1 });
    assert.equal(roDel.ok, false);
    if (!roDel.ok) assert.equal(roDel.code, 'READ_ONLY_CARNET');
    assert.equal((await env.client.queryLinks({ recordId: r1, direction: 'outgoing' })).links.length, 1);
    env.entitlementGate.setMode('dev_unrestricted');

    // 3. À froid avec sourceRecordId sur Carnet inscriptible -> suppression + Undo/Redo exacts
    const okDel = await coldBus.dispatch({ kind: 'link.delete', linkId, sourceRecordId: r1 });
    assert.equal(okDel.ok, true);
    assert.equal((await env.client.queryLinks({ recordId: r1, direction: 'outgoing' })).links.length, 0);
    assert.equal((await coldBus.undo(cid)).ok, true);
    assert.equal((await env.client.queryLinks({ recordId: r1, direction: 'outgoing' })).links.length, 1);
    assert.equal((await coldBus.redo(cid)).ok, true);
    assert.equal((await env.client.queryLinks({ recordId: r1, direction: 'outgoing' })).links.length, 0);
  } finally {
    env.cleanup();
  }
});

test('Audit D1/3 — P0.4 pagination non monotone (nextOffset <= offset) interrompue immédiatement dans CommandBus', async () => {
  const env = await createTestEnv();
  try {
    const cid = generateUuidV7(env.nextNow());
    const rootId = generateUuidV7(env.nextNow());
    await env.client.upsertSpace(makeSpace({ id: cid, kind: 'carnet', name: 'Carnet Pagination' }));
    const rootRec = makeRecord({ id: rootId, ownerCarnetId: cid, title: 'Racine' });
    await env.client.upsertRecord(rootRec);

    let queryCalls = 0;
    const faultyPort = {
      getRecord: (id: string, inc?: boolean) => env.client.getRecord(id, inc),
      upsertRecord: (rec: CanonicalRecord) => env.client.upsertRecord(rec),
      getSpace: (id: string, inc?: boolean) => env.client.getSpace(id, inc),
      listSpaces: (kind?: CanonicalSpace['kind'], inc?: boolean) => env.client.listSpaces(kind, inc),
      upsertSpace: (sp: CanonicalSpace) => env.client.upsertSpace(sp),
      queryLinks: (params: Parameters<typeof env.client.queryLinks>[0]) => env.client.queryLinks(params),
      upsertLink: (lk: CanonicalLink) => env.client.upsertLink(lk),
      deleteTombstone: (t: Parameters<typeof env.client.deleteTombstone>[0], id: string, hlc?: string) =>
        env.client.deleteTombstone(t, id, hlc),
      purgeBriqueFacet: (carnetId: string, briqueId: string) => env.client.purgeBriqueFacet(carnetId, briqueId),
      deleteCarnetZeroTrace: (carnetId: string) => env.client.deleteCarnetZeroTrace(carnetId),
      async queryRecords() {
        queryCalls += 1;
        return {
          page: {
            items: [rootRec],
            totalCount: 999,
            hasMore: true,
            nextOffset: 0, // Non monotone : <= offset (0)
          },
        };
      },
    };

    const guardedBus = createCommandBus({
      dataPort: faultyPort,
      userContext: env.userContext,
      entitlementGate: env.entitlementGate,
      now: env.nextNow,
    });

    const trashRes = await guardedBus.dispatch({
      kind: 'record.trash',
      recordIds: [rootId],
      cascadeActiveChildren: true,
    });
    assert.equal(trashRes.ok, true);
    assert.equal(queryCalls, 1, 'queryAllRecords doit s’arrêter dès que nextOffset <= offset');
  } finally {
    env.cleanup();
  }
});

