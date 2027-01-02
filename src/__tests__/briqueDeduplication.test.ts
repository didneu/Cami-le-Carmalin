/**
 * @file src/__tests__/briqueDeduplication.test.ts
 * @description Tests unitaires, de couture réelle SQLite (`NodeSqliteTestDriver` + `CommandBus`)
 *   et négatifs pour la 9ᵉ brique `alwaysActive` `deduplication` (`G.2`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { DuplicateAnalysisResult } from '../contracts/computeWorkers.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createProgressBus } from '../kernel/progressBus.ts';
import { createUndoStack } from '../kernel/undoStack.ts';
import { createUserContext } from '../kernel/userContext.ts';
import dedupDefault, {
  buildDuplicatePairKey,
  computeRecordComparisonRows,
  deduplicationBriquePlugin,
  findNearDuplicateCandidates,
  isPairDefaultSelected,
  keepBothDuplicatePair,
  keepOnlyOneDuplicate,
  linkDuplicatePair,
  mergeDuplicatePair,
  mergeDuplicatePairsBatch,
  renderDedupComparePanel,
  renderNearDuplicateCallout,
} from '../briques/deduplication/index.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function toWorkerDriver(base: NodeSqliteTestDriver): DataWorkerDriverLike {
  return {
    exec: (sql, params) => base.exec(sql, params),
    query: (sql, params) => base.query(sql, params),
    queryOne: (sql, params) => base.queryOne(sql, params),
    transaction: (fn) => base.transaction(fn),
    getUserVersion: () => base.getUserVersion(),
    setUserVersion: (v) => base.setUserVersion(v),
    quickCheck: () => base.quickCheck(),
    close: () => {},
    writePreMigrationSnapshot: async () => 'cami_pre_migration_v0.sqlite',
    restorePreMigrationSnapshot: async () => true,
  };
}

async function createRealEnv() {
  const base = createNodeSqliteTestDriver();
  let clock = 1_766_200_000_000;
  const nextNow = (): number => (clock += 10);
  let portRef: WorkerPortLike | null = null;
  let terminated = false;

  const controller = createDataWorkerController({
    openDriver: async () => toWorkerDriver(base),
    postMessage: (msg) => {
      if (terminated) return;
      const cloned = structuredClone(msg);
      queueMicrotask(() => {
        if (!terminated) portRef?.onmessage?.({ data: cloned });
      });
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
              if (terminated) return;
              const rawResp = await controller.handleRequest(clonedReq);
              if (terminated) return;
              portRef?.onmessage?.({ data: structuredClone(rawResp) });
            })();
          });
        },
        terminate() {
          terminated = true;
        },
      };
      return portRef;
    },
  });

  await client.init();
  const bus = createCommandBus({
    dataPort: client,
    userContext: createUserContext(),
    entitlementGate: createEntitlementGate(),
    undoStack: createUndoStack(),
    now: nextNow,
  });

  return {
    client,
    bus,
    cleanup() {
      client.terminate();
      base.close();
    },
  };
}

function makeSpace(overrides: Partial<CanonicalSpace> & Pick<CanonicalSpace, 'id' | 'name'>): CanonicalSpace {
  return {
    kind: 'carnet',
    templateId: '01-carnet-echeances',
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
    ownerCarnetId: 'carnet-dedup-1',
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    timeMode: 'date_only',
    startLocal: '2026-05-10',
    endLocal: null,
    startTz: 'Europe/Paris',
    endTz: null,
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'active',
    priorityCode: null,
    facets: {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_766_200_000_000,
    updatedAtMs: 1_766_200_000_000,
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

function makeLink(overrides: Partial<CanonicalLink> & Pick<CanonicalLink, 'id' | 'sourceId' | 'targetId'>): CanonicalLink {
  return {
    scopeCarnetId: 'carnet-dedup-1',
    relationType: 'related',
    meta: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
    ...overrides,
  };
}

async function flushMicrotasks(ticks = 6): Promise<void> {
  for (let i = 0; i < ticks; i += 1) await Promise.resolve();
}

test('deduplication : métadonnées alwaysActive et purgeZeroTrace no-op Fail-Closed', async () => {
  assert.equal(dedupDefault, deduplicationBriquePlugin);
  assert.equal(deduplicationBriquePlugin.id, 'deduplication');
  assert.equal(deduplicationBriquePlugin.alwaysActive, true);
  assert.equal(deduplicationBriquePlugin.allowMultipleInstances, false);
  await assert.doesNotReject(() => deduplicationBriquePlugin.purgeZeroTrace('carnet-dedup-1'));
  assert.equal(
    deduplicationBriquePlugin.detecterUsageDansDonnees([], makeSpace({ id: 'carnet-dedup-1', name: 'Test' })),
    null
  );
  const withDismissed = makeSpace({
    id: 'carnet-dedup-1',
    name: 'Test',
    payload: { dismissedDuplicatePairs: [{ recordIdA: 'a', recordIdB: 'b', dismissedAtMs: 1 }] },
  });
  const usage = deduplicationBriquePlugin.detecterUsageDansDonnees([], withDismissed);
  assert.equal(usage?.labelsCount, 1);
});

test('couture réelle CommandBus : fusion WBS + links + champs complémentaires en 1 CommandBatch / 1 Undo', async () => {
  const env = await createRealEnv();
  try {
    const cid = 'carnet-dedup-1';
    await env.client.upsertSpace(makeSpace({ id: cid, name: 'Carnet Test' }));

    const recA = makeRecord({
      id: 'rec-a',
      title: 'Facture EDF mai',
      startLocal: '2026-05-10',
      facets: { core: { description: 'Desc A' } },
    });
    const recB = makeRecord({
      id: 'rec-b',
      title: 'Facture EDF mai',
      startLocal: '2026-05-10',
      dueLocal: '2026-05-20',
      priorityCode: 'urgent',
      facets: { core: { description: 'Desc B', notes: 'Note B' }, priorites: { flag: true } },
    });
    const childOfB = makeRecord({ id: 'rec-child', title: 'Sous-tâche B', parentId: recB.id });
    const recX = makeRecord({ id: 'rec-x', title: 'Lien X' });
    const recY = makeRecord({ id: 'rec-y', title: 'Lien Y' });
    const recZ = makeRecord({ id: 'rec-z', title: 'Lien Z' });
    const allRecords = [recA, recB, childOfB, recX, recY, recZ];
    for (const r of allRecords) await env.client.upsertRecord(r);

    const links = [
      makeLink({ id: 'lnk-xa', sourceId: recX.id, targetId: recA.id }),
      makeLink({ id: 'lnk-xb', sourceId: recX.id, targetId: recB.id }), // deviendra doublon de lnk-xa
      makeLink({ id: 'lnk-yb', sourceId: recY.id, targetId: recB.id }), // entrant -> Y->A
      makeLink({ id: 'lnk-bz', sourceId: recB.id, targetId: recZ.id }), // sortant -> A->Z
      makeLink({ id: 'lnk-ab', sourceId: recA.id, targetId: recB.id }), // deviendra self-loop -> supprimé
    ];
    for (const l of links) await env.client.upsertLink(l);

    const mergeRes = await mergeDuplicatePair(env.bus, {
      carnetId: cid,
      survivor: recA,
      absorbed: recB,
      allRecords,
      allLinks: links,
    });
    assert.equal(mergeRes.ok, true);
    assert.equal(env.bus.getUndoSnapshot(cid).undoCount, 1);

    const afterA = (await env.client.getRecord(recA.id)).record!;
    const afterB = (await env.client.getRecord(recB.id, true)).record!;
    const afterChild = (await env.client.getRecord(childOfB.id)).record!;
    assert.equal(afterA.dueLocal, '2026-05-20');
    assert.equal(afterA.priorityCode, 'urgent');
    assert.equal(afterA.facets.core?.description, 'Desc A\n\nDesc B');
    assert.equal(afterA.facets.core?.notes, 'Note B');
    assert.equal((afterA.facets.priorites as { flag?: boolean })?.flag, true);
    assert.equal(afterChild.parentId, recA.id);
    assert.equal(afterB.statusCode, 'supprime');
    assert.ok(afterB.trashedAtMs !== null);

    const linksOnA = (await env.client.queryLinks({ recordId: recA.id, direction: 'both' })).links;
    assert.equal(linksOnA.some((l) => l.sourceId === recA.id && l.targetId === recA.id), false);
    assert.equal(linksOnA.filter((l) => l.sourceId === recX.id && l.targetId === recA.id).length, 1);
    assert.equal(linksOnA.some((l) => l.sourceId === recY.id && l.targetId === recA.id), true);
    assert.equal(linksOnA.some((l) => l.sourceId === recA.id && l.targetId === recZ.id), true);

    const linksOnB = (await env.client.queryLinks({ recordId: recB.id, direction: 'both' })).links;
    assert.equal(linksOnB.length, 0);

    // 1 seul Undo restaure tout !
    const undoRes = await env.bus.undo(cid);
    assert.equal(undoRes.ok, true);
    const restoredA = (await env.client.getRecord(recA.id)).record!;
    const restoredB = (await env.client.getRecord(recB.id)).record!;
    const restoredChild = (await env.client.getRecord(childOfB.id)).record!;
    assert.equal(restoredA.dueLocal, null);
    assert.equal(restoredA.priorityCode, null);
    assert.equal(restoredA.facets.core?.description, 'Desc A');
    assert.equal(restoredA.facets.core?.notes ?? null, null);
    assert.equal((restoredA.facets.priorites as { flag?: boolean | null } | undefined)?.flag ?? null, null);
    assert.equal(restoredB.statusCode, 'active');
    assert.equal(restoredB.trashedAtMs, null);
    assert.equal(restoredChild.parentId, recB.id);

    const restoredLinksB = (await env.client.queryLinks({ recordId: recB.id, direction: 'both' })).links;
    assert.equal(restoredLinksB.length, 4);
    const restoredLinksA = (await env.client.queryLinks({ recordId: recA.id, direction: 'both' })).links;
    assert.equal(restoredLinksA.length, 2);
  } finally {
    env.cleanup();
  }
});

test('couture réelle CommandBus : fusion anti-cycle WBS lorsque B est ancêtre de A', async () => {
  const env = await createRealEnv();
  try {
    const cid = 'carnet-cycle-1';
    await env.client.upsertSpace(makeSpace({ id: cid, name: 'Carnet Cycle' }));
    const recB = makeRecord({ id: 'rec-parent-b', ownerCarnetId: cid, title: 'Projet X' });
    const recA = makeRecord({ id: 'rec-child-a', ownerCarnetId: cid, title: 'Projet X', parentId: recB.id });
    await env.client.upsertRecord(recB);
    await env.client.upsertRecord(recA);

    const res = await mergeDuplicatePair(env.bus, {
      carnetId: cid,
      survivor: recA,
      absorbed: recB,
      allRecords: [recB, recA],
      allLinks: [],
    });
    assert.equal(res.ok, true);
    assert.equal((await env.client.getRecord(recA.id)).record!.parentId, null);

    await env.bus.undo(cid);
    assert.equal((await env.client.getRecord(recA.id)).record!.parentId, recB.id);
    assert.equal((await env.client.getRecord(recB.id)).record!.statusCode, 'active');
  } finally {
    env.cleanup();
  }
});

test('actions Tout conserver (dismissedDuplicatePairs), Garder A/B et Relier', async () => {
  const env = await createRealEnv();
  try {
    const cid = 'carnet-actions-1';
    const space = makeSpace({ id: cid, name: 'Actions' });
    await env.client.upsertSpace(space);
    const recA = makeRecord({ id: 'act-a', ownerCarnetId: cid, title: 'Dup A' });
    const recB = makeRecord({ id: 'act-b', ownerCarnetId: cid, title: 'Dup B' });
    await env.client.upsertRecord(recA);
    await env.client.upsertRecord(recB);

    // Tout conserver (map CRDT Niveau 2 idempotente)
    const keep1 = await keepBothDuplicatePair(env.bus, space, recB.id, recA.id, { nowMs: 1234 });
    assert.equal(keep1.ok, true);
    const updatedSpace = (await env.client.getSpace(cid)).space!;
    const pairsMap = updatedSpace.payload.dismissedDuplicatePairs as Record<
      string,
      { recordIdA: string; recordIdB: string }
    >;
    const pairs = Object.values(pairsMap);
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0].recordIdA, recA.id);
    assert.equal(pairs[0].recordIdB, recB.id);

    const keep2 = await keepBothDuplicatePair(env.bus, updatedSpace, recA.id, recB.id, { nowMs: 5678 });
    assert.equal(keep2.ok, true);
    assert.equal(
      Object.keys(
        (await env.client.getSpace(cid)).space!.payload.dismissedDuplicatePairs as Record<string, unknown>
      ).length,
      1
    );

    // Relier (idempotent) + garantie zéro targetLabelSnapshot sur lien vault_scope
    const linkRes = await linkDuplicatePair(env.bus, cid, recA.id, recB.id);
    assert.equal(linkRes.ok, true);
    const linksA = (await env.client.queryLinks({ recordId: recA.id, direction: 'both' })).links;
    assert.equal(linksA.length, 1);
    assert.equal(linksA[0].relationType, 'related');

    const vA = makeRecord({ id: 'act-va', ownerCarnetId: cid, title: 'Secret A', vaultScope: 'vault-x' });
    const vB = makeRecord({ id: 'act-vb', ownerCarnetId: cid, title: 'Secret B', vaultScope: 'vault-x' });
    await env.client.upsertRecord(vA);
    await env.client.upsertRecord(vB);
    assert.equal((await linkDuplicatePair(env.bus, cid, vA.id, vB.id)).ok, true);
    const linksVA = (await env.client.queryLinks({ recordId: vA.id, direction: 'both' })).links;
    assert.equal(linksVA.length, 1);
    assert.equal(linksVA[0].meta.targetLabelSnapshot, undefined);

    const linkRes2 = await linkDuplicatePair(env.bus, cid, recB.id, recA.id, linksA);
    assert.equal(linkRes2.ok, true);
    assert.equal((await env.client.queryLinks({ recordId: recA.id, direction: 'both' })).links.length, 1);

    // Garder A -> B à la Corbeille
    const dropRes = await keepOnlyOneDuplicate(env.bus, cid, recB.id);
    assert.equal(dropRes.ok, true);
    assert.equal((await env.client.getRecord(recB.id, true)).record!.statusCode, 'supprime');
  } finally {
    env.cleanup();
  }
});

test('panneau G.2 : pré-cochage exact/suspect/valid_distinct, switch ré-inclusion, accordéon & readOnly', () => {
  const harness = installDomHarness();
  try {
    const rec1 = makeRecord({ id: 'p-1', title: 'Rendez-vous dentiste', startLocal: '2026-06-01', priorityCode: 'normale' });
    const rec2 = makeRecord({ id: 'p-2', title: 'Rendez-vous dentiste', startLocal: '2026-06-01', priorityCode: 'normale' });
    const rec3 = makeRecord({ id: 'p-3', title: 'Rendez-vous dentiste', startLocal: '2026-06-02', priorityCode: 'urgent' });
    const recordsById = new Map<string, CanonicalRecord>([
      [rec1.id, rec1],
      [rec2.id, rec2],
      [rec3.id, rec3],
    ]);

    const exactPair: DuplicateAnalysisResult = {
      recordIdA: rec1.id,
      recordIdB: rec2.id,
      classification: 'exact',
      similarityScore: 1,
      reason: 'identical_title_and_dates',
    };
    const suspectPair: DuplicateAnalysisResult = {
      recordIdA: rec1.id,
      recordIdB: rec3.id,
      classification: 'suspect',
      similarityScore: 0.85,
      reason: 'same_title_nearby_dates',
    };
    const dismissedValidPair: DuplicateAnalysisResult = {
      recordIdA: rec2.id,
      recordIdB: rec3.id,
      classification: 'valid_distinct',
      similarityScore: 0.72,
      reason: 'distinct_occurrence_dates',
      dismissed: true,
    };

    assert.equal(isPairDefaultSelected(exactPair), true);
    assert.equal(isPairDefaultSelected(suspectPair), false);
    assert.equal(isPairDefaultSelected(dismissedValidPair), false);
    assert.equal(isPairDefaultSelected({ ...exactPair, dismissed: true }), false);

    const rows = computeRecordComparisonRows(rec1, rec3);
    assert.equal(rows.some((r) => r.key === 'startLocal' && r.isDifferent), true);
    assert.equal(rows.some((r) => r.key === 'title' && !r.isDifferent), true);

    const container = harness.document.createElement('div') as unknown as HTMLElement;
    let toggledTo: boolean | null = null;
    const dispose = renderDedupComparePanel(container, {
      duplicates: [exactPair, suspectPair, dismissedValidPair],
      recordsById,
      readOnly: false,
      isVaultScoped: true,
      includeDismissed: false,
      dismissedCount: 1,
      doc: harness.document as unknown as Document,
      callbacks: {
        onPairAction: async () => true,
        onBatchMerge: async () => true,
        onToggleIncludeDismissed: (v) => {
          toggledTo = v;
        },
      },
    });

    assert.ok(container.querySelector('[data-dedup-vault-notice="true"]'));
    assert.equal(container.querySelectorAll('[data-dedup-pair-key]').length, 2);
    assert.equal(container.querySelectorAll('[data-dedup-col="A"]').length, 2);
    assert.equal(container.querySelectorAll('[data-dedup-col="B"]').length, 2);
    assert.ok(container.querySelector('[data-dedup-identical-accordion="true"]'));

    const exactCb = container.querySelector(
      `[data-dedup-select-pair="${buildDuplicatePairKey(rec1.id, rec2.id)}"]`
    ) as unknown as HTMLInputElement;
    const suspectCb = container.querySelector(
      `[data-dedup-select-pair="${buildDuplicatePairKey(rec1.id, rec3.id)}"]`
    ) as unknown as HTMLInputElement;
    assert.equal(exactCb.checked, true);
    assert.equal(suspectCb.checked, false);

    const toggle = container.querySelector('[data-dedup-include-dismissed="true"]') as unknown as HTMLInputElement;
    toggle.checked = true;
    toggle.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(toggledTo, true);
    dispose();

    // Ré-inclusion + mode readOnly : zéro bouton/case d'écriture
    const disposeRo = renderDedupComparePanel(container, {
      duplicates: [exactPair, suspectPair, dismissedValidPair],
      recordsById,
      readOnly: true,
      isVaultScoped: false,
      includeDismissed: true,
      dismissedCount: 1,
      doc: harness.document as unknown as Document,
      callbacks: { onPairAction: async () => true, onBatchMerge: async () => true },
    });
    assert.ok(container.querySelector('[data-dedup-readonly-notice="true"]'));
    assert.equal(container.querySelectorAll('[data-dedup-pair-key]').length, 3);
    assert.equal(container.querySelectorAll('[data-dedup-action]').length, 0);
    assert.equal(container.querySelectorAll('[data-dedup-batch-apply]').length, 0);
    assert.equal(container.querySelectorAll('[data-dedup-select-pair]').length, 0);
    disposeRo();
  } finally {
    harness.cleanup();
  }
});

test('isolement vault_scope, pré-alerte douce, ComputeWorkerClient injecté, ProgressBus, AbortSignal & unmount 0 ms', async () => {
  const harness = installDomHarness();
  try {
    const clearRec = makeRecord({ id: 'vs-clear', title: 'Secret bancaire', vaultScope: null });
    const vaultRec = makeRecord({ id: 'vs-vault', title: 'Secret bancaire', vaultScope: 'vault-1' });
    const nearRec = makeRecord({ id: 'vs-near', title: 'Secret bancaire', vaultScope: null });

    assert.equal(findNearDuplicateCandidates(clearRec, [vaultRec]).length, 0);
    assert.equal(findNearDuplicateCandidates(vaultRec, [vaultRec], { lockedVaultScopes: ['vault-1'] }).length, 0);
    const near = findNearDuplicateCandidates(clearRec, [vaultRec, nearRec]);
    assert.equal(near.length, 1);
    assert.equal(near[0].record.id, nearRec.id);

    const calloutHost = harness.document.createElement('div') as unknown as HTMLElement;
    const callout = renderNearDuplicateCallout(calloutHost, near, undefined, harness.document as unknown as Document);
    assert.ok(callout?.className.includes('cami-callout-explain'));

    // Fusion cross-vault rejetée Fail-Closed
    const env = await createRealEnv();
    try {
      const rejectRes = await mergeDuplicatePair(env.bus, {
        carnetId: 'carnet-dedup-1',
        survivor: clearRec,
        absorbed: vaultRec,
        allRecords: [clearRec, vaultRec],
        allLinks: [],
      });
      assert.equal(rejectRes.ok, false);
    } finally {
      env.cleanup();
    }

    // ComputeWorkerClient injecté + ProgressBus + unmount 0 ms isolé par conteneur
    const progressBus = createProgressBus();
    const events: number[] = [];
    const unsub = progressBus.subscribe((ops) => {
      events.push(ops.length);
    });
    let workerCalled = 0;
    const fakeWorker = {
      async analyzeDeduplication(_params: unknown, opts?: { signal?: AbortSignal }) {
        workerCalled += 1;
        assert.ok(opts?.signal);
        return {
          requestId: 'req-1',
          kind: 'deduplicate_analyze' as const,
          ok: true as const,
          duplicates: [
            {
              recordIdA: clearRec.id,
              recordIdB: nearRec.id,
              classification: 'exact' as const,
              similarityScore: 1,
              reason: 'identical_title_and_dates',
            },
          ],
        };
      },
    };

    const c1 = harness.document.createElement('div') as unknown as HTMLElement;
    const c2 = harness.document.createElement('div') as unknown as HTMLElement;
    const space = makeSpace({ id: 'carnet-dedup-1', name: 'Principal' });
    await deduplicationBriquePlugin.mount({
      carnetId: space.id,
      space,
      container: c1,
      readOnly: false,
      enabledModules: [],
      records: [clearRec, nearRec],
      progressBus,
      computeWorkerClient: fakeWorker,
      doc: harness.document as unknown as Document,
    });
    await deduplicationBriquePlugin.mount({
      carnetId: space.id,
      space,
      container: c2,
      readOnly: true,
      enabledModules: [],
      records: [clearRec, nearRec],
      computeWorkerClient: fakeWorker,
      doc: harness.document as unknown as Document,
    });
    await flushMicrotasks();
    unsub();

    assert.equal(workerCalled, 2);
    assert.ok(events.length > 0);
    assert.ok(c1.querySelector('[data-dedup-panel="true"]'));
    assert.ok(c2.querySelector('[data-dedup-panel="true"]'));

    // unmount(c1) ne touche pas c2
    deduplicationBriquePlugin.unmount(c1);
    assert.equal(c1.childNodes.length, 0);
    assert.ok(c2.querySelector('[data-dedup-panel="true"]'));
    deduplicationBriquePlugin.unmount(c2);
    assert.equal(c2.childNodes.length, 0);

    // AbortSignal pré-annulé : rien n'est monté ni appelé
    const c3 = harness.document.createElement('div') as unknown as HTMLElement;
    const aborted = new AbortController();
    aborted.abort();
    await deduplicationBriquePlugin.mount({
      carnetId: space.id,
      space,
      container: c3,
      readOnly: false,
      enabledModules: [],
      records: [clearRec, nearRec],
      computeWorkerClient: fakeWorker,
      signal: aborted.signal,
      doc: harness.document as unknown as Document,
    });
    assert.equal(workerCalled, 2);
    assert.equal(c3.childNodes.length, 0);
  } finally {
    deduplicationBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('P1.2 — keep_both séquentiels sans écrasement, re-rendu UI et fusion par lot en 1 seul Undo', async () => {
  const harness = installDomHarness();
  const env = await createRealEnv();
  try {
    const space = makeSpace({ id: 'carnet-dedup-p12', name: 'P1.2' });
    await env.bus.dispatch({ kind: 'space.upsert', space });

    const r1 = makeRecord({ id: 'p12-a1', ownerCarnetId: space.id, title: 'Facture Eau', dueLocal: '2026-08-01' });
    const r2 = makeRecord({ id: 'p12-a2', ownerCarnetId: space.id, title: 'Facture Eau', dueLocal: '2026-08-01' });
    const r3 = makeRecord({ id: 'p12-b1', ownerCarnetId: space.id, title: 'Contrôle Technique Auto', dueLocal: '2026-11-15' });
    const r4 = makeRecord({ id: 'p12-b2', ownerCarnetId: space.id, title: 'Contrôle Technique Auto', dueLocal: '2026-11-15' });
    for (const r of [r1, r2, r3, r4]) {
      assert.equal((await env.bus.dispatch({ kind: 'record.create', targetCarnetId: space.id, record: r })).ok, true);
    }

    // 1. Deux clics séquentiels keep_both dans la même session doivent conserver LES 2 paires ignorées + rafraîchir l'UI
    const host = harness.document.createElement('div') as unknown as HTMLElement;
    await deduplicationBriquePlugin.mount({
      carnetId: space.id,
      space,
      container: host,
      readOnly: false,
      enabledModules: [],
      records: [r1, r2, r3, r4],
      links: [],
      commandBus: env.bus,
      doc: harness.document as unknown as Document,
    });
    await flushMicrotasks();
    assert.equal(host.querySelectorAll('.cami-dedup-pair').length, 2);

    (host.querySelector('[data-dedup-action="keep_both"]') as unknown as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(host.querySelectorAll('.cami-dedup-pair').length, 1, 'Paire 1 masquée immédiatement après keep_both');

    (host.querySelector('[data-dedup-action="keep_both"]') as unknown as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(host.querySelectorAll('.cami-dedup-pair').length, 0, 'Paire 2 masquée immédiatement après keep_both');

    const storedSpace = await env.client.getSpace(space.id);
    const dismissedObj = storedSpace.space?.payload?.dismissedDuplicatePairs as Record<string, unknown> | undefined;
    assert.equal(
      Object.keys(dismissedObj ?? {}).length,
      2,
      'Les 2 paires keep_both doivent être préservées dans dismissedDuplicatePairs'
    );
    deduplicationBriquePlugin.unmount(host);

    // 2. Fusion par lot de 2 paires -> 1 seul Undo restaure les 4 fiches intactes
    const batchRes = await mergeDuplicatePairsBatch(env.bus, {
      carnetId: space.id,
      pairs: [
        { recordIdA: r1.id, recordIdB: r2.id, classification: 'exact', similarityScore: 1, reason: 'identical_title_and_dates' },
        { recordIdA: r3.id, recordIdB: r4.id, classification: 'exact', similarityScore: 1, reason: 'identical_title_and_dates' },
      ],
      allRecords: [r1, r2, r3, r4],
      allLinks: [],
    });
    assert.equal(batchRes.result.ok, true);
    assert.equal(batchRes.absorbedIds.length, 2);
    const activeAfterBatch = await env.client.queryRecords({
      ownerCarnetId: space.id,
      includeArchived: false,
      includeTrashed: false,
      limit: 20,
      offset: 0,
    });
    assert.equal(activeAfterBatch.page.items.length, 2);

    assert.equal((await env.bus.undo(space.id)).ok, true);
    const activeAfterSingleUndo = await env.client.queryRecords({
      ownerCarnetId: space.id,
      includeArchived: false,
      includeTrashed: false,
      limit: 20,
      offset: 0,
    });
    assert.equal(activeAfterSingleUndo.page.items.length, 4, '1 seul Undo doit restaurer toutes les fiches du lot');
  } finally {
    deduplicationBriquePlugin.unmount();
    env.cleanup();
    harness.cleanup();
  }
});

test('C5-16 : computeRecordComparisonRows générique (sans priorites + facets.custom) et garde WBS anti-cascade sur keepOnlyOneDuplicate', async () => {
  const env = await createRealEnv();
  try {
    const cid = 'carnet-c516-generic';
    await env.client.upsertSpace(
      makeSpace({
        id: cid,
        name: 'Carnet Recettes',
        templateId: '12-recettes-cuisine',
        payload: { enabledModules: [] },
      })
    );

    const recA = makeRecord({
      id: 'c516-a',
      ownerCarnetId: cid,
      title: 'Tarte aux pommes',
      priorityCode: 'urgent',
      facets: { custom: { portions: 6, origine: 'Normandie', note_chef: 'Beurre demi-sel' } },
    });
    const recB = makeRecord({
      id: 'c516-b',
      ownerCarnetId: cid,
      title: 'Tarte aux pommes',
      priorityCode: 'faible',
      facets: { custom: { portions: 8, origine: 'Normandie' } },
    });
    const childB = makeRecord({
      id: 'c516-child',
      ownerCarnetId: cid,
      title: 'Pâte brisée',
      parentId: recB.id,
    });
    await env.client.upsertRecord(recA);
    await env.client.upsertRecord(recB);
    await env.client.upsertRecord(childB);

    // 1. Comparaison hors #1 sans brique priorites : priorityCode masqué, facets.custom comparés
    const rows = computeRecordComparisonRows(recA, recB, undefined, {
      prioritiesEnabled: false,
      fieldLabels: { portions: 'Portions' },
    });
    assert.equal(rows.some((r) => r.key === 'priorityCode'), false, 'priorityCode doit être masqué sans priorites');
    const portionsRow = rows.find((r) => r.key === 'custom:portions');
    assert.ok(portionsRow);
    assert.equal(portionsRow.label, 'Portions');
    assert.equal(portionsRow.valueA, '6');
    assert.equal(portionsRow.valueB, '8');
    assert.equal(portionsRow.isDifferent, true);
    const origineRow = rows.find((r) => r.key === 'custom:origine');
    assert.ok(origineRow && !origineRow.isDifferent && origineRow.valueA === 'Normandie');
    const noteRow = rows.find((r) => r.key === 'custom:note_chef');
    assert.ok(noteRow && noteRow.isDifferent && noteRow.valueB === '—');

    // 2. Garde WBS anti-cascade silencieuse dans keepOnlyOneDuplicate
    const blocked = await keepOnlyOneDuplicate(env.bus, cid, recB.id, {
      allRecords: [recA, recB, childB],
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.whyKey, 'dedup.keep_one_children_why');
    assert.equal((await env.client.getRecord(recB.id)).record!.statusCode, 'active');
    assert.equal((await env.client.getRecord(childB.id)).record!.statusCode, 'active');

    // 3. Confirmation explicite -> cascade autorisée vers la Corbeille
    const confirmed = await keepOnlyOneDuplicate(env.bus, cid, recB.id, {
      allRecords: [recA, recB, childB],
      confirmCascadeChildren: true,
    });
    assert.equal(confirmed.ok, true);
    assert.equal((await env.client.getRecord(recB.id, true)).record!.statusCode, 'supprime');
    assert.equal((await env.client.getRecord(childB.id, true)).record!.statusCode, 'supprime');
  } finally {
    env.cleanup();
  }
});
