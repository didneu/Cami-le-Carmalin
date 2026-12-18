/**
 * @file src/__tests__/opfsAndDrafts.test.ts
 * @description Tests unitaires et d'intégration pour les 4 modules du socle data-engine
 *   auparavant non couverts (`Audit P1.2` + `P1.6` + `P1.1` client RPC) :
 *   - `opfsGuards.ts` : détection 3 causes refus propre, persist(), élection leader & handoff multi-onglets, `onError` ;
 *   - `formDraftsStore.ts` : clés canoniques, isolation RAM stricte `vault_scope` (0 écriture SQLite/sync_journal),
 *     persistance `local_device_kv`, TTL 14 j et debouncer sans timer zombie ;
 *   - `dataWorkerClient.ts` : corrélation RPC, `ProgressEvent`, `AbortSignal`, watchdog timeout, `terminate()` et aides ;
 *   - `opfsSahpoolDriver.ts` : détection `isQuotaExceededError` (DOM 22/1014, `SQLITE_FULL` 13, cause imbriquée).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProgressEvent } from '../contracts/commands.ts';
import type { OpfsGuardState } from '../contracts/workers.ts';
import {
  createOpfsTabCoordinator,
  detectOpfsAvailability,
  requestPersistentStorageSafe,
  type OpfsEnvironmentProbe,
} from '../data-engine/opfsGuards.ts';
import {
  FORM_DRAFT_TTL_MS,
  buildFormDraftKey,
  clearFormDraft,
  createDebouncedDraftSaver,
  loadFormDraft,
  parseFormDraftKey,
  purgeExpiredFormDrafts,
  purgeVaultDrafts,
  saveFormDraft,
} from '../data-engine/formDraftsStore.ts';
import {
  DATA_WORKER_ABORTED_CODE,
  DATA_WORKER_TERMINATED_CODE,
  DATA_WORKER_TIMEOUT_CODE,
  DataWorkerRpcError,
  createDataWorkerClient,
  type WorkerPortLike,
} from '../data-engine/dataWorkerClient.ts';
import { isQuotaExceededError } from '../data-engine/opfsSahpoolDriver.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import { createNodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function createMockLockAndBus() {
  let held = false;
  const waiters: Array<{
    resolveGrant: () => void;
    rejectWait: (err: Error) => void;
    signal?: AbortSignal;
  }> = [];

  const locks = {
    async request<T>(
      name: string,
      options: { mode?: 'exclusive' | 'shared'; ifAvailable?: boolean; signal?: AbortSignal },
      callback: (lock: { readonly name: string } | null) => Promise<T> | T
    ): Promise<T> {
      if (held) {
        if (options.ifAvailable) return callback(null);
        await new Promise<void>((resolve, reject) => {
          const waiter = { resolveGrant: resolve, rejectWait: reject, signal: options.signal };
          if (options.signal) {
            if (options.signal.aborted) {
              reject(new Error('Aborted'));
              return;
            }
            options.signal.addEventListener(
              'abort',
              () => {
                const idx = waiters.indexOf(waiter);
                if (idx >= 0) waiters.splice(idx, 1);
                reject(new Error('Aborted'));
              },
              { once: true }
            );
          }
          waiters.push(waiter);
        });
      }
      held = true;
      try {
        return await callback({ name });
      } finally {
        held = false;
        const next = waiters.shift();
        next?.resolveGrant();
      }
    },
  };

  const peers = new Set<{ onmessage: ((ev: { readonly data: unknown }) => void) | null }>();
  const createBroadcastChannel = () => {
    const port = {
      onmessage: null as ((ev: { readonly data: unknown }) => void) | null,
      postMessage(message: unknown) {
        for (const peer of peers) {
          if (peer !== port) {
            queueMicrotask(() => peer.onmessage?.({ data: message }));
          }
        }
      },
      close() {
        peers.delete(port);
      },
    };
    peers.add(port);
    return port;
  };

  const workingStorage = {
    persisted: async () => false,
    persist: async () => true,
    getDirectory: async () => ({
      getDirectoryHandle: async () => ({
        getDirectoryHandle: async () => {
          throw new Error('unexpected');
        },
        getFileHandle: async () => ({}),
        removeEntry: async () => {},
      }),
      getFileHandle: async () => ({}),
    }),
  };

  return {
    createProbe: (): OpfsEnvironmentProbe => ({
      isSecureContext: true,
      storage: workingStorage,
      locks,
      createBroadcastChannel,
      handoffTimeoutMs: 250,
    }),
  };
}

test('opfsGuards — détection des 3 causes de refus propre + ready + persist() défensif', async () => {
  assert.equal(await detectOpfsAvailability({ isSecureContext: false }), 'insecure_context');
  assert.equal(await detectOpfsAvailability({ isSecureContext: true, storage: {} }), 'unsupported_browser');
  assert.equal(
    await detectOpfsAvailability({
      isSecureContext: true,
      storage: {
        getDirectory: async () => {
          throw new Error('SecurityError');
        },
      },
    }),
    'storage_refused'
  );

  const env = createMockLockAndBus();
  assert.equal(await detectOpfsAvailability(env.createProbe()), 'ready');
  assert.equal(await requestPersistentStorageSafe(env.createProbe()), true);
  assert.equal(
    await requestPersistentStorageSafe({
      storage: {
        persist: async () => {
          throw new Error('denied');
        },
      },
    }),
    false
  );
});

test('opfsGuards — élection leader, 2e onglet en standby_other_tab, handoff BroadcastChannel et capture onError', async () => {
  const env = createMockLockAndBus();
  const statesA: OpfsGuardState[] = [];
  const statesB: OpfsGuardState[] = [];
  let standbyCountA = 0;
  let leaderCountB = 0;

  const tabA = createOpfsTabCoordinator(
    {
      onBecameLeader: async () => {},
      onStandbyRequested: async () => {
        standbyCountA += 1;
      },
      onStateChange: (s) => statesA.push(s),
    },
    { autoStart: false, probe: env.createProbe() }
  );

  const tabB = createOpfsTabCoordinator(
    {
      onBecameLeader: async () => {
        leaderCountB += 1;
      },
      onStandbyRequested: async () => {},
      onStateChange: (s) => statesB.push(s),
    },
    { autoStart: false, probe: env.createProbe() }
  );

  try {
    const stA = await tabA.start();
    assert.equal(stA.status, 'ready');
    assert.equal(stA.isLeader, true);
    assert.equal(stA.storagePersisted, true);

    const stB = await tabB.start();
    assert.equal(stB.status, 'standby_other_tab');
    assert.equal(stB.isLeader, false);

    // Reprise propre demandée par l'onglet B
    await tabB.requestTakeover();
    assert.equal(standbyCountA, 1);
    assert.equal(leaderCountB, 1);
    assert.equal(tabA.getState().status, 'standby_other_tab');
    assert.equal(tabA.getState().isLeader, false);
    assert.equal(tabB.getState().status, 'ready');
    assert.equal(tabB.getState().isLeader, true);
  } finally {
    tabA.dispose();
    tabB.dispose();
  }

  // P1.6 : autoStart capture toute erreur asynchrone via onError sans unhandledRejection
  let capturedError: unknown = null;
  const tabFail = createOpfsTabCoordinator(
    {
      onBecameLeader: async () => {
        throw new Error('OPFS_INIT_BOOM');
      },
      onStandbyRequested: async () => {},
      onStateChange: () => {},
      onError: (err) => {
        capturedError = err;
      },
    },
    { autoStart: true, probe: env.createProbe() }
  );
  await new Promise((r) => setTimeout(r, 25));
  tabFail.dispose();
  assert.ok(capturedError instanceof Error && capturedError.message === 'OPFS_INIT_BOOM');
});

test('formDraftsStore — clés canoniques, isolation RAM stricte vault_scope, local_device_kv, TTL 14 j et debouncer', async () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    purgeVaultDrafts();

    const key = buildFormDraftKey({ formType: 'record_edit', carnetId: 'c1', recordId: null });
    assert.equal(key, 'draft:record_edit:c1:new');
    assert.deepEqual(parseFormDraftKey(key), { formType: 'record_edit', carnetId: 'c1', recordId: null });
    assert.equal(parseFormDraftKey('not_a_draft'), null);
    assert.throws(() => buildFormDraftKey({ formType: 'bad:type' }), /interdit/i);

    const baseNow = 1_765_000_000_000;

    // 1. Brouillon clair -> persisté dans local_device_kv (0 écriture sync_journal)
    saveFormDraft(
      driver,
      { formType: 'record_edit', carnetId: 'c-clear', recordId: 'r1', isVaultScoped: false, payload: { title: 'Brouillon clair' } },
      baseNow
    );
    const loadedClear = loadFormDraft<{ title: string }>(
      driver,
      { formType: 'record_edit', carnetId: 'c-clear', recordId: 'r1' },
      baseNow + 1000
    );
    assert.equal(loadedClear?.payload.title, 'Brouillon clair');
    assert.equal(loadedClear?.isVaultScoped, false);

    // 2. Brouillon vault_scope -> RAM uniquement (0 ligne SQLite, 0 ligne sync_journal)
    saveFormDraft(
      driver,
      { formType: 'record_edit', carnetId: 'c-vault', recordId: 'r2', isVaultScoped: true, payload: { secret: 'PIN-9999' } },
      baseNow
    );
    const kvRows = driver.query<{ key: string }>('SELECT key FROM local_device_kv WHERE key LIKE ?;', ['draft:%']);
    assert.equal(kvRows.length, 1);
    assert.equal(kvRows[0].key, 'draft:record_edit:c-clear:r1');

    const syncCount = driver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM sync_journal;');
    assert.equal(syncCount?.cnt, 0);

    const loadedVault = loadFormDraft<{ secret: string }>(
      driver,
      { formType: 'record_edit', carnetId: 'c-vault', recordId: 'r2', isVaultScoped: true },
      baseNow + 1000
    );
    assert.equal(loadedVault?.payload.secret, 'PIN-9999');

    // Purge ciblée par Carnet en RAM
    assert.equal(purgeVaultDrafts('c-vault'), 1);
    assert.equal(
      loadFormDraft(driver, { formType: 'record_edit', carnetId: 'c-vault', recordId: 'r2', isVaultScoped: true }, baseNow + 1000),
      null
    );

    // 3. TTL 14 jours -> auto-purge sur loadFormDraft et purgeExpiredFormDrafts
    saveFormDraft(
      driver,
      { formType: 'carnet_settings', carnetId: 'c-clear', isVaultScoped: false, payload: { step: 2 } },
      baseNow
    );
    assert.equal(
      loadFormDraft(driver, { formType: 'record_edit', carnetId: 'c-clear', recordId: 'r1' }, baseNow + FORM_DRAFT_TTL_MS + 1),
      null
    );
    const purged = purgeExpiredFormDrafts(driver, baseNow + FORM_DRAFT_TTL_MS + 1);
    assert.equal(purged, 1);

    // 4. clearFormDraft
    saveFormDraft(
      driver,
      { formType: 'note', carnetId: 'c-clear', recordId: 'r3', isVaultScoped: false, payload: { body: 'x' } },
      baseNow
    );
    assert.equal(clearFormDraft(driver, { formType: 'note', carnetId: 'c-clear', recordId: 'r3' }), true);
    assert.equal(clearFormDraft(driver, { formType: 'note', carnetId: 'c-clear', recordId: 'r3' }), false);

    // 5. Debouncer : coalescence, flush, cancelVaultDrafts & dispose sans timer zombie
    const savedPayloads: unknown[] = [];
    const saver = createDebouncedDraftSaver({
      driver,
      debounceMs: 25,
      now: () => baseNow,
      onSave: (entry) => {
        savedPayloads.push(entry.payload);
      },
    });
    saver.schedule({ formType: 'edit', carnetId: 'c1', recordId: 'r1', isVaultScoped: false, payload: { v: 1 } });
    saver.schedule({ formType: 'edit', carnetId: 'c1', recordId: 'r1', isVaultScoped: false, payload: { v: 2 } });
    saver.schedule({ formType: 'edit', carnetId: 'c-vault', recordId: 'r9', isVaultScoped: true, payload: { secret: 1 } });
    assert.equal(saver.hasPending(), true);
    saver.cancelVaultDrafts('c-vault');
    saver.flush();
    assert.deepEqual(savedPayloads, [{ v: 2 }]);
    assert.equal(saver.hasPending(), false);
    saver.schedule({ formType: 'edit', carnetId: 'c1', recordId: 'r5', isVaultScoped: false, payload: { v: 3 } });
    saver.dispose();
    await new Promise((r) => setTimeout(r, 40));
    assert.deepEqual(savedPayloads, [{ v: 2 }]);
  } finally {
    purgeVaultDrafts();
    driver.close();
  }
});

test('dataWorkerClient — corrélation RPC, ProgressEvent, AbortSignal, watchdog timeout, helpers et terminate()', async () => {
  const sent: unknown[] = [];
  let terminated = false;
  let portRef: WorkerPortLike | null = null;

  const client = createDataWorkerClient({
    timeoutMs: 40,
    workerFactory: () => {
      portRef = {
        onmessage: null,
        onerror: null,
        onmessageerror: null,
        postMessage(msg) {
          // Vérification réelle de sérialisation inter-thread (structuredClone) sur toute requête Worker
          const clonedReq = structuredClone(msg);
          sent.push(clonedReq);
          const req = clonedReq as { requestId: string; kind: string; entityId?: string };
          if (req.kind === 'quick_check') {
            queueMicrotask(() => {
              portRef?.onmessage?.({
                data: structuredClone({
                  kind: 'progress_event',
                  event: {
                    operationId: req.requestId,
                    source: 'data_worker',
                    presentation: 'thin_bar',
                    phaseMode: 'determinate',
                    labelKey: 'progress.quick_check',
                    percent: 50,
                    cancellable: false,
                  } satisfies ProgressEvent,
                }),
              });
              portRef?.onmessage?.({
                data: structuredClone({ requestId: req.requestId, kind: 'quick_check', ok: true, status: 'ok' }),
              });
            });
          } else if (req.kind === 'delete_tombstone') {
            queueMicrotask(() => {
              portRef?.onmessage?.({
                data: structuredClone({ requestId: req.requestId, kind: 'delete_tombstone', ok: true, entityId: req.entityId ?? '' }),
              });
            });
          } else if (req.kind === 'get_diagnostic_report') {
            queueMicrotask(() => {
              portRef?.onmessage?.({
                data: structuredClone({
                  requestId: req.requestId,
                  kind: 'get_diagnostic_report',
                  ok: true,
                  report: {
                    appVersion: '2.0.0.0',
                    dbSchemaVersion: 1,
                    platformOs: 'Linux',
                    browserEngine: 'Chromium',
                    storageMode: 'opfs-sahpool',
                    storagePersisted: true,
                    quotaUsageBytes: {
                      sqliteBytes: 4096,
                      mediaBytes: 0,
                      trashAndOrphanBytes: 0,
                      browserQuotaBytes: null,
                    },
                    quickCheckStatus: 'ok',
                    swState: 'active',
                    syncTransportType: 'none',
                    counts: { carnets: 1, records: 2, links: 0, mediaBlobs: 0 },
                    recentErrors: [],
                  },
                }),
              });
            });
          }
          // 'init' volontairement sans réponse pour tester timeout / abort / terminate
        },
        terminate() {
          terminated = true;
        },
      };
      return portRef;
    },
  });

  const progressEvents: ProgressEvent[] = [];
  const workerErrors: Array<{ code: string; source: string }> = [];
  const unsubProgress = client.onProgress((ev) => progressEvents.push(ev));
  const unsubErr = client.onWorkerError((ev) => workerErrors.push({ code: ev.code, source: ev.source }));

  const qc = await client.quickCheck();
  assert.equal(qc.status, 'ok');
  assert.equal(progressEvents.length, 1);
  assert.equal(progressEvents[0].percent, 50);

  const targetId = '0193cf3b-0000-7000-8000-000000000001';
  const del = await client.deleteTombstone('records', targetId);
  assert.equal(del.entityId, targetId);

  const diag = await client.getDiagnosticReport({ platformOs: 'Linux', swState: 'active' });
  assert.equal(diag.report.platformOs, 'Linux');

  // AbortSignal avant réponse
  const abortController = new AbortController();
  const abortedPromise = client.init('test.sqlite', { signal: abortController.signal, timeoutMs: 200 });
  abortController.abort();
  await assert.rejects(
    () => abortedPromise,
    (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_ABORTED_CODE
  );

  // Watchdog timeout
  await assert.rejects(
    () => client.init('slow.sqlite', { timeoutMs: 25 }),
    (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_TIMEOUT_CODE
  );
  assert.equal(workerErrors.some((e) => e.code === DATA_WORKER_TIMEOUT_CODE && e.source === 'rpc_timeout'), true);

  // terminate() rejette proprement toute requête en vol
  const pendingPromise = client.init('inflight.sqlite', { timeoutMs: 500 });
  assert.equal(client.getPendingCount(), 1);
  unsubProgress();
  unsubErr();
  client.terminate();
  await assert.rejects(
    () => pendingPromise,
    (err: unknown) => err instanceof DataWorkerRpcError && err.code === DATA_WORKER_TERMINATED_CODE
  );
  assert.equal(terminated, true);
  assert.equal(client.isTerminated(), true);
  assert.equal(client.getPendingCount(), 0);
  assert.ok(sent.length >= 5);
});

test('opfsSahpoolDriver — isQuotaExceededError reconnaît DOM 22/1014, SQLITE_FULL 13 et cause imbriquée', () => {
  assert.equal(isQuotaExceededError({ name: 'QuotaExceededError' }), true);
  assert.equal(isQuotaExceededError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' }), true);
  assert.equal(isQuotaExceededError({ code: 22 }), true);
  assert.equal(isQuotaExceededError({ code: 1014 }), true);
  assert.equal(isQuotaExceededError({ resultCode: 13 }), true);
  assert.equal(isQuotaExceededError({ resultCode: (2 << 8) | 13 }), true);
  assert.equal(isQuotaExceededError(new Error('SQLITE_FULL: database or disk is full')), true);
  assert.equal(isQuotaExceededError({ cause: { name: 'QuotaExceededError' } }), true);
  assert.equal(isQuotaExceededError(new Error('Syntax error')), false);
  assert.equal(isQuotaExceededError(null), false);
});
