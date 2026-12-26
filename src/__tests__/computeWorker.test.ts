/**
 * @file src/__tests__/computeWorker.test.ts
 * @description Tests bout-en-bout du Worker paresseux `ComputeWorker` & `ComputeWorkerClient` (Lot 3.3.4) :
 *   - Preuve de `0 Mo` RAM au boot (`isRunning() === false`, `getSpawnCount() === 0`) ;
 *   - Spawn paresseux au 1er appel, réutilisation sur appel immédiat, arrêt auto après inactivité, respawn propre ;
 *   - Round-trip `structuredClone()` + transfert zéro-copie sur `zip_create` -> `zip_extract` + `ProgressEvent` ;
 *   - Évaluation `rollup_evaluate` sur les 7 agrégations dont `sum_cents` entier exact sans dérive flottante ;
 *   - 3 catégories de tests négatifs (`AbortSignal` + timeout `COMPUTE_WORKER_TIMEOUT`, `NOT_IMPLEMENTED` / entrées invalides,
 *     cycle `request -> terminate() en vol -> dispose()`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ProgressEvent } from '../contracts/commands.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type { ComputeWorkerRequest } from '../contracts/workers.ts';
import {
  createComputeWorkerController,
  evaluateRollupAggregation,
  type ComputeWorkerControllerOptions,
} from '../compute/compute.worker.ts';
import {
  COMPUTE_WORKER_ABORTED_CODE,
  COMPUTE_WORKER_CRASHED_CODE,
  COMPUTE_WORKER_TERMINATED_CODE,
  COMPUTE_WORKER_TIMEOUT_CODE,
  ComputeWorkerRpcError,
  DEFAULT_COMPUTE_IDLE_TERMINATE_MS,
  DEFAULT_COMPUTE_WORKER_TIMEOUT_MS,
  createComputeWorkerClient,
  type ComputeWorkerClientOptions,
  type ComputeWorkerErrorEvent,
  type WorkerPortLike,
} from '../compute/computeWorkerClient.ts';
import { bytesToUtf8, utf8ToBytes } from '../compute/zipEngine.ts';

interface BridgeOptions {
  readonly controllerOptions?: Omit<ComputeWorkerControllerOptions, 'postMessage'>;
  readonly clientOptions?: Omit<ComputeWorkerClientOptions, 'workerFactory'>;
  readonly responseDelayMs?: number;
  readonly suppressResponse?: boolean;
}

function createComputeStructuredCloneBridge(options: BridgeOptions = {}) {
  let activePort: WorkerPortLike | null = null;
  let activePortTerminated = false;
  let clonedRequestCount = 0;
  let clonedResponseCount = 0;
  let clonedProgressCount = 0;
  let terminatedPortCount = 0;
  const recordedTransfers: Transferable[][] = [];

  const controller = createComputeWorkerController({
    postMessage: (msg) => {
      if (activePortTerminated || !activePort) return;
      const cloned = structuredClone(msg);
      clonedProgressCount += 1;
      const targetPort = activePort;
      queueMicrotask(() => {
        if (!activePortTerminated && activePort === targetPort) {
          targetPort.onmessage?.({ data: cloned });
        }
      });
    },
    ...options.controllerOptions,
  });

  const client = createComputeWorkerClient({
    timeoutMs: 5_000,
    ...options.clientOptions,
    workerFactory: () => {
      let thisTerminated = false;
      activePortTerminated = false;
      const port: WorkerPortLike = {
        onmessage: null,
        onerror: null,
        onmessageerror: null,
        postMessage(rawReq, transfer) {
          if (thisTerminated) return;
          if (transfer && transfer.length > 0) recordedTransfers.push([...transfer]);
          const clonedReq = structuredClone(
            rawReq,
            transfer && transfer.length > 0 ? { transfer } : undefined
          ) as ComputeWorkerRequest;
          clonedRequestCount += 1;

          if (options.suppressResponse) return;
          const dispatch = async () => {
            if (options.responseDelayMs && options.responseDelayMs > 0) {
              await new Promise((r) => setTimeout(r, options.responseDelayMs));
            }
            if (thisTerminated) return;
            const rawResp = await controller.handleRequest(clonedReq);
            if (thisTerminated) return;
            const clonedResp = structuredClone(rawResp);
            clonedResponseCount += 1;
            port.onmessage?.({ data: clonedResp });
          };
          queueMicrotask(() => {
            void dispatch();
          });
        },
        terminate() {
          if (thisTerminated) return;
          thisTerminated = true;
          activePortTerminated = true;
          terminatedPortCount += 1;
        },
      };
      activePort = port;
      return port;
    },
  });

  return {
    client,
    controller,
    triggerRuntimeError: (message: string) => {
      activePort?.onerror?.({ message, error: new Error(message) });
    },
    getStats: () => ({
      clonedRequestCount,
      clonedResponseCount,
      clonedProgressCount,
      terminatedPortCount,
      recordedTransfers,
    }),
  };
}

test('ComputeWorkerClient — invariant paresseux strict (0 Mo au boot, reuse, idle-terminate, respawn)', async () => {
  assert.equal(DEFAULT_COMPUTE_WORKER_TIMEOUT_MS, 30_000);
  assert.equal(DEFAULT_COMPUTE_IDLE_TERMINATE_MS, 3_000);

  const bridge = createComputeStructuredCloneBridge({
    clientOptions: { idleTerminateMs: 30 },
  });

  try {
    // Preuve 0 Mo au boot : aucun spawn dans le constructeur
    assert.equal(bridge.client.isRunning(), false);
    assert.equal(bridge.client.getSpawnCount(), 0);
    assert.equal(bridge.client.getPendingCount(), 0);

    // 1er appel -> spawn paresseux
    const r1 = await bridge.client.evaluateRollup({
      targetFieldId: 'f_amount',
      aggregation: 'sum_cents',
      values: [10, 20],
    });
    assert.equal(r1.result, 30);
    assert.equal(bridge.client.isRunning(), true);
    assert.equal(bridge.client.getSpawnCount(), 1);

    // 2e appel immédiat -> réutilisation du même Worker (spawnCount === 1)
    const r2 = await bridge.client.evaluateRollup({
      targetFieldId: 'f_count',
      aggregation: 'count',
      values: ['a', 'b'],
    });
    assert.equal(r2.result, 2);
    assert.equal(bridge.client.isRunning(), true);
    assert.equal(bridge.client.getSpawnCount(), 1);

    // Attente au-delà de idleTerminateMs (30 ms) -> arrêt automatique et libération RAM
    await new Promise((r) => setTimeout(r, 65));
    assert.equal(bridge.client.isRunning(), false);
    assert.equal(bridge.getStats().terminatedPortCount, 1);
    assert.equal(bridge.client.getSpawnCount(), 1);

    // 3e appel après arrêt -> respawn propre (spawnCount === 2)
    const r3 = await bridge.client.evaluateRollup({
      targetFieldId: 'f_amount',
      aggregation: 'sum_cents',
      values: [40, 5],
    });
    assert.equal(r3.result, 45);
    assert.equal(bridge.client.isRunning(), true);
    assert.equal(bridge.client.getSpawnCount(), 2);
  } finally {
    bridge.client.dispose();
  }
});

test('ComputeWorker — round-trip structuredClone() sur zip_create -> zip_extract (texte + binaire) & ProgressEvent', async () => {
  const bridge = createComputeStructuredCloneBridge({
    clientOptions: { idleTerminateMs: 0 },
  });
  const progressEvents: ProgressEvent[] = [];
  const unsubscribe = bridge.client.onProgress((ev) => progressEvents.push(ev));

  try {
    const textPayload = utf8ToBytes('Bonjour Cami le Carmalin — archive UTF-8 éàù 🚀\n'.repeat(8));
    const binaryPayload = new Uint8Array([0x00, 0xff, 0x7f, 0x80, 0x13, 0x37, 0xca, 0xfe]);

    const created = await bridge.client.createZip([
      { path: 'docs/note.txt', data: textPayload, mtimeMs: 1_765_300_000_000 },
      { path: 'bin/sample.dat', data: binaryPayload, mtimeMs: 1_765_300_000_000 },
    ]);
    assert.equal(created.ok, true);
    assert.ok(created.zipBytes instanceof Uint8Array);
    assert.ok(created.zipBytes.byteLength > 30);

    // Extraction avec transfert zéro-copie d'une copie dédiée
    const transferCopy = new Uint8Array(created.zipBytes);
    const extracted = await bridge.client.extractZip(transferCopy, {
      transfer: [transferCopy.buffer],
    });
    assert.equal(extracted.entries.length, 2);
    assert.equal(extracted.entries[0].path, 'docs/note.txt');
    assert.equal(bytesToUtf8(extracted.entries[0].data), bytesToUtf8(textPayload));
    assert.equal(extracted.entries[1].path, 'bin/sample.dat');
    assert.deepEqual(extracted.entries[1].data, binaryPayload);

    assert.equal(bridge.getStats().recordedTransfers.length, 1);
    assert.equal(progressEvents.length, 4);
    assert.equal(progressEvents[0].source, 'compute_worker');
    assert.equal(progressEvents[0].presentation, 'panel');
    assert.equal(progressEvents[0].phaseMode, 'indeterminate');
    assert.equal(progressEvents[0].percent, undefined);
    assert.equal(progressEvents[0].cancellable, false);
    assert.equal(progressEvents[0].done, false);
    assert.equal(progressEvents[1].done, true);
    assert.equal(progressEvents[1].percent, undefined);
    assert.equal(progressEvents[1].cancellable, false);
    assert.equal(progressEvents[2].source, 'compute_worker');
    assert.equal(progressEvents[2].presentation, 'panel');
    assert.equal(progressEvents[2].phaseMode, 'indeterminate');
    assert.equal(progressEvents[2].percent, undefined);
    assert.equal(progressEvents[2].cancellable, false);
    assert.equal(progressEvents[3].done, true);
  } finally {
    unsubscribe();
    bridge.client.dispose();
  }
});

test('ComputeWorker — rollup_evaluate sur les 7 agrégations (exactitude centimes INTEGER sans dérive flottante)', async () => {
  const bridge = createComputeStructuredCloneBridge();

  try {
    // 1. count
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f1', aggregation: 'count', values: [1, 'x', null, 0] })).result,
      3
    );
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f1', aggregation: 'count', values: [] })).result,
      0
    );

    // 2. sum
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f2', aggregation: 'sum', values: [10, 20.5, -5, null] })).result,
      25.5
    );
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f2', aggregation: 'sum', values: [] })).result,
      0
    );

    // 3. sum_cents : arithmétique entière exacte aux centimes (zéro dérive 0.1 + 0.2)
    const centsOk = await bridge.client.evaluateRollup({
      targetFieldId: 'f_cents',
      aggregation: 'sum_cents',
      values: [10, 20, 30],
    });
    assert.equal(centsOk.result, 60);
    assert.equal(Number.isInteger(centsOk.result), true);

    assert.equal(
      (await bridge.client.evaluateRollup({
        targetFieldId: 'f_cents',
        aggregation: 'sum_cents',
        values: [150, -45, null, -5],
      })).result,
      100
    );
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f_cents', aggregation: 'sum_cents', values: [] })).result,
      0
    );
    assert.equal(
      evaluateRollupAggregation('sum_cents', [10.9, 20.1, null, Number.NaN]),
      30
    );

    // 4. avg
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f_avg', aggregation: 'avg', values: [10, 20, 30, null] })).result,
      20
    );
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f_avg', aggregation: 'avg', values: [] })).result,
      null
    );

    // 5 & 6. min / max (numérique et lexicographique)
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f_min', aggregation: 'min', values: [42, -3, 18, null] })).result,
      -3
    );
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f_max', aggregation: 'max', values: [42, -3, 18, null] })).result,
      42
    );
    assert.equal(
      (await bridge.client.evaluateRollup({
        targetFieldId: 'f_date',
        aggregation: 'min',
        values: ['2026-03-01', null, '2026-01-15', '2026-02-10'],
      })).result,
      '2026-01-15'
    );
    assert.equal(
      (await bridge.client.evaluateRollup({
        targetFieldId: 'f_date',
        aggregation: 'max',
        values: ['2026-03-01', null, '2026-01-15', '2026-02-10'],
      })).result,
      '2026-03-01'
    );
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f_empty', aggregation: 'min', values: [null, null] })).result,
      null
    );

    // 7. concat
    assert.equal(
      (await bridge.client.evaluateRollup({
        targetFieldId: 'f_concat',
        aggregation: 'concat',
        values: ['Alpha', '', '  ', null, 'Bêta', 42],
      })).result,
      'Alpha, Bêta, 42'
    );
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f_concat', aggregation: 'concat', values: [] })).result,
      ''
    );
  } finally {
    bridge.client.dispose();
  }
});

test('ComputeWorker — tests négatifs (1: AbortSignal & timeout, 2: NOT_IMPLEMENTED & entrées invalides, 3: terminate -> dispose)', async () => {
  // Catégorie 1 : AbortSignal pré-annulé (0 spawn) & en vol + timeout watchdog (COMPUTE_WORKER_TIMEOUT)
  const silentBridge = createComputeStructuredCloneBridge({
    suppressResponse: true,
    clientOptions: { timeoutMs: 35, idleTerminateMs: 0 },
  });
  const workerErrors: ComputeWorkerErrorEvent[] = [];
  const offError = silentBridge.client.onWorkerError((err) => workerErrors.push(err));

  try {
    const preAborted = new AbortController();
    preAborted.abort();
    await assert.rejects(
      () => silentBridge.client.evaluateRollup({ targetFieldId: 'f', aggregation: 'count', values: [1] }, { signal: preAborted.signal }),
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_ABORTED_CODE
    );
    assert.equal(silentBridge.client.getSpawnCount(), 0);
    assert.equal(silentBridge.client.isRunning(), false);

    const inFlightAbort = new AbortController();
    const abortedPromise = silentBridge.client.evaluateRollup(
      { targetFieldId: 'f', aggregation: 'count', values: [1] },
      { signal: inFlightAbort.signal, timeoutMs: 5_000 }
    );
    assert.equal(silentBridge.client.getPendingCount(), 1);
    inFlightAbort.abort();
    await assert.rejects(
      () => abortedPromise,
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_ABORTED_CODE
    );
    assert.equal(silentBridge.client.getPendingCount(), 0);

    // Timeout watchdog -> rejet COMPUTE_WORKER_TIMEOUT + notification onWorkerError(source: 'rpc_timeout')
    await assert.rejects(
      () => silentBridge.client.evaluateRollup({ targetFieldId: 'f', aggregation: 'sum', values: [1, 2] }),
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_TIMEOUT_CODE
    );
    assert.equal(silentBridge.client.getPendingCount(), 0);
    assert.equal(workerErrors.length, 1);
    assert.equal(workerErrors[0].source, 'rpc_timeout');
    assert.equal(workerErrors[0].code, COMPUTE_WORKER_TIMEOUT_CODE);

    // Erreur runtime du Worker -> onWorkerError(source: 'compute_worker')
    silentBridge.triggerRuntimeError('Crash synthétique ComputeWorker');
    assert.equal(workerErrors.length, 2);
    assert.equal(workerErrors[1].source, 'compute_worker');
  } finally {
    offError();
    silentBridge.client.dispose();
  }

  // Catégorie 2 : opération différée Étapes 4-5 (formula_evaluate -> NOT_IMPLEMENTED) & rollup vides/NaN/null/unsafe
  const bridge = createComputeStructuredCloneBridge({ responseDelayMs: 25 });
  try {
    await assert.rejects(
      () =>
        bridge.client.request({
          kind: 'formula_evaluate',
          ast: { kind: 'literal', value: 42 },
          context: {},
        }),
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === 'NOT_IMPLEMENTED'
    );

    // Hook registerHandler permet le branchement futur sans erreur
    bridge.controller.registerHandler('formula_evaluate', (req) => ({
      requestId: req.requestId,
      kind: 'formula_evaluate',
      ok: true,
      result: 42,
    }));
    const customRes = await bridge.client.request({
      kind: 'formula_evaluate',
      ast: { kind: 'literal', value: 42 },
      context: {},
    });
    assert.equal(customRes.result, 42);

    // Entrées rollup_evaluate vides / NaN / Infinity / null
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f', aggregation: 'sum', values: [null, Number.NaN, Infinity] })).result,
      0
    );
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f', aggregation: 'avg', values: [null, Number.NaN] })).result,
      null
    );
    assert.equal(
      (await bridge.client.evaluateRollup({ targetFieldId: 'f', aggregation: 'sum_cents', values: [null, Number.NaN] })).result,
      0
    );
    await assert.rejects(
      () =>
        bridge.client.evaluateRollup({
          targetFieldId: 'f',
          aggregation: 'sum_cents',
          values: [1e20],
        }),
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === 'ROLLUP_UNSAFE_INTEGER'
    );

    // Catégorie 3 : cycle complet request -> terminate() en vol -> dispose()
    const inFlight1 = bridge.client.evaluateRollup({ targetFieldId: 'f', aggregation: 'sum_cents', values: [5, 10] });
    const inFlight2 = bridge.client.evaluateRollup({ targetFieldId: 'f', aggregation: 'count', values: ['a'] });
    assert.equal(bridge.client.getPendingCount(), 2);
    assert.equal(bridge.client.isRunning(), true);

    bridge.client.terminate();
    assert.equal(bridge.client.getPendingCount(), 0);
    assert.equal(bridge.client.isRunning(), false);

    await assert.rejects(
      () => inFlight1,
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_TERMINATED_CODE
    );
    await assert.rejects(
      () => inFlight2,
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_TERMINATED_CODE
    );

    bridge.client.dispose();
    assert.equal(bridge.client.isDisposed(), true);
    assert.equal(bridge.client.isRunning(), false);

    const spawnsBeforeDisposedCall = bridge.client.getSpawnCount();
    await assert.rejects(
      () => bridge.client.evaluateRollup({ targetFieldId: 'f', aggregation: 'count', values: [1] }),
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_TERMINATED_CODE
    );
    assert.equal(bridge.client.getSpawnCount(), spawnsBeforeDisposedCall);
  } finally {
    bridge.client.dispose();
  }
});

test('Audit D1/3 — P1.4 ComputeWorkerClient rejette immédiatement les RPC en vol avec WORKER_CRASHED sur worker.onerror', async () => {
  const silentBridge = createComputeStructuredCloneBridge({
    suppressResponse: true,
    clientOptions: { timeoutMs: 10_000, idleTerminateMs: 0 },
  });
  const errors: ComputeWorkerErrorEvent[] = [];
  const off = silentBridge.client.onWorkerError((ev) => errors.push(ev));
  try {
    const startMs = Date.now();
    const p1 = silentBridge.client.evaluateRollup({ targetFieldId: 'f1', aggregation: 'count', values: [1] });
    const p2 = silentBridge.client.evaluateRollup({ targetFieldId: 'f2', aggregation: 'sum', values: [2, 3] });
    assert.equal(silentBridge.client.getPendingCount(), 2);

    silentBridge.triggerRuntimeError('Crash fatal simulé ComputeWorker');
    assert.equal(silentBridge.client.getPendingCount(), 0);

    await assert.rejects(
      () => p1,
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_CRASHED_CODE
    );
    await assert.rejects(
      () => p2,
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_CRASHED_CODE
    );
    assert.ok(Date.now() - startMs < 1_000, 'Le rejet doit être immédiat sans attendre le timeout');
    assert.equal(errors.length, 1);
    assert.equal(errors[0].source, 'compute_worker');
    assert.equal(silentBridge.client.isRunning(), false, 'Le Worker crashé doit être démonté via teardownWorker()');
    assert.equal(silentBridge.getStats().terminatedPortCount, 1);
  } finally {
    off();
    silentBridge.client.dispose();
  }

  // Respawn paresseux propre après un crash runtime (P1.6)
  const respawnBridge = createComputeStructuredCloneBridge({
    responseDelayMs: 15,
    clientOptions: { idleTerminateMs: 0 },
  });
  try {
    const crashedCall = respawnBridge.client.evaluateRollup({
      targetFieldId: 'f1',
      aggregation: 'count',
      values: [1],
    });
    respawnBridge.triggerRuntimeError('Crash transitoire');
    await assert.rejects(
      () => crashedCall,
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_CRASHED_CODE
    );
    assert.equal(respawnBridge.client.isRunning(), false);
    assert.equal(respawnBridge.client.getSpawnCount(), 1);

    const recovered = await respawnBridge.client.evaluateRollup({
      targetFieldId: 'f2',
      aggregation: 'sum_cents',
      values: [10, 25],
    });
    assert.equal(recovered.result, 35);
    assert.equal(respawnBridge.client.getSpawnCount(), 2);
  } finally {
    respawnBridge.client.dispose();
  }
});

test('ComputeWorker Option A — idlePolicy immediate vs interactive & expandRecurrences via structuredClone()', async () => {
  // Vérifie le chargement paresseux strict (zéro import statique de recurrenceEngine.ts en tête de compute.worker.ts)
  const workerSource = readFileSync(resolve(process.cwd(), 'src/compute/compute.worker.ts'), 'utf8');
  assert.equal(
    /^\s*import\s+.*recurrenceEngine/m.test(workerSource),
    false,
    'compute.worker.ts ne doit contenir aucun import statique de recurrenceEngine.ts'
  );
  assert.match(workerSource, /await\s+import\(\s*['"]\.\/recurrenceEngine\.ts['"]\s*\)/);

  const bridge = createComputeStructuredCloneBridge({
    clientOptions: { idleTerminateMs: 45 },
    responseDelayMs: 10,
  });

  const sampleSeries: CanonicalRecord = {
    id: '01950000-0000-7000-8000-000000000099',
    ownerCarnetId: '01950000-0000-7000-8000-0000000000aa',
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    title: 'Réunion hebdo',
    timeMode: 'floating',
    startLocal: '2026-06-01T10:00',
    endLocal: '2026-06-01T11:00',
    startTz: 'Europe/Paris',
    endTz: 'Europe/Paris',
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'active',
    priorityCode: 'normale',
    facets: {
      recurrences: {
        rule: { frequency: 'weekly', interval: 1, byWeekdays: [1, 4] },
      },
    },
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_780_272_000_000,
    updatedAtMs: 1_780_272_000_000,
    hlcUpdated: '1780272000000-0000-dev1',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
  };

  try {
    // 1. Appel ponctuel `immediate` -> arrêt instantané (0 ms) dès réponse
    const immResp = await bridge.client.expandRecurrences(
      {
        seriesRecords: [sampleSeries],
        windowStartIso: '2026-06-01',
        windowEndIso: '2026-06-14',
      },
      { idlePolicy: 'immediate' }
    );
    assert.equal(immResp.ok, true);
    assert.deepEqual(
      immResp.output.occurrences.map((o) => o.originDate),
      ['2026-06-01', '2026-06-04', '2026-06-08', '2026-06-11']
    );
    assert.equal(bridge.client.isRunning(), false);
    assert.equal(bridge.client.getSpawnCount(), 1);
    assert.equal(bridge.getStats().terminatedPortCount, 1);

    // 2. Rafale concurrente `immediate` -> reste actif tant qu'une requête est en vol, puis coupe immédiatement
    const [b1, b2] = await Promise.all([
      bridge.client.evaluateRollup(
        { targetFieldId: 'f1', aggregation: 'count', values: [1, 2] },
        { idlePolicy: 'immediate' }
      ),
      bridge.client.evaluateRollup(
        { targetFieldId: 'f2', aggregation: 'sum_cents', values: [10, 15] },
        { idlePolicy: 'immediate' }
      ),
    ]);
    assert.equal(b1.result, 2);
    assert.equal(b2.result, 25);
    assert.equal(bridge.client.getSpawnCount(), 2);
    assert.equal(bridge.client.isRunning(), false);
    assert.equal(bridge.getStats().terminatedPortCount, 2);

    // 3. Appel `interactive` (par défaut) -> reste chaud pendant idleTerminateMs, puis libère la RAM
    const interResp = await bridge.client.expandRecurrences({
      seriesRecords: [sampleSeries],
      windowStartIso: '2026-06-01',
      windowEndIso: '2026-06-07',
    });
    assert.equal(interResp.output.occurrences.length, 2);
    assert.equal(bridge.client.getSpawnCount(), 3);
    assert.equal(bridge.client.isRunning(), true);

    await new Promise((r) => setTimeout(r, 75));
    assert.equal(bridge.client.isRunning(), false);
    assert.equal(bridge.getStats().terminatedPortCount, 3);
  } finally {
    bridge.client.dispose();
  }
});

test('ComputeWorker — couture réelle analyzeDeduplication (import() paresseux, idlePolicy immediate, ProgressEvent, AbortSignal)', async () => {
  const workerSource = readFileSync(resolve(process.cwd(), 'src/compute/compute.worker.ts'), 'utf8');
  assert.equal(
    /^\s*import\s+.*deduplicationEngine/m.test(workerSource),
    false,
    'compute.worker.ts ne doit contenir aucun import statique de deduplicationEngine.ts'
  );
  assert.match(workerSource, /await\s+import\(\s*['"]\.\/deduplicationEngine\.ts['"]\s*\)/);

  const bridge = createComputeStructuredCloneBridge({
    clientOptions: { idleTerminateMs: 500 },
  });
  const progressEvents: ProgressEvent[] = [];
  const offProgress = bridge.client.onProgress((ev) => progressEvents.push(ev));

  const baseRecord = (idSuffix: string, overrides: Partial<CanonicalRecord>): CanonicalRecord => ({
    id: `01950000-0000-7000-8000-${idSuffix}`,
    ownerCarnetId: '01950000-0000-7000-8000-0000000000aa',
    parentId: null,
    kind: 'element',
    rankKey: `a${idSuffix}`,
    title: 'Titre',
    timeMode: 'floating',
    startLocal: null,
    endLocal: null,
    startTz: 'Europe/Paris',
    endTz: 'Europe/Paris',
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
    schemaVersion: 2,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_780_272_000_000,
    updatedAtMs: 1_780_272_000_000,
    hlcUpdated: '1780272000000-0000-dev1',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...overrides,
  });

  const rExactA = baseRecord('000000000301', { title: 'Facture eau', dueLocal: '2026-07-10' });
  const rExactB = baseRecord('000000000302', { title: 'Facture eau', dueLocal: '2026-07-10' });
  const rCloneA = baseRecord('000000000303', {
    title: 'Voyage train',
    dueLocal: '2026-08-01',
    facets: { core: { v1SourceId: 'v1-clone-77' } },
  });
  const rCloneB = baseRecord('000000000304', {
    title: 'Hôtel réservation',
    dueLocal: '2026-08-03',
    facets: { core: { v1SourceId: 'v1-clone-77' } },
  });
  const rVaultA = baseRecord('000000000305', {
    title: 'Facture eau',
    dueLocal: '2026-07-10',
    vaultScope: 'vault-secret',
  });
  const rVaultB = baseRecord('000000000306', {
    title: 'Facture eau',
    dueLocal: '2026-07-10',
    vaultScope: 'vault-secret',
  });

  try {
    // 1. Appel réel via structuredClone() : idlePolicy 'immediate' par défaut (arrêt instantané 0 ms)
    const resp = await bridge.client.analyzeDeduplication({
      records: [rExactA, rExactB, rCloneA, rCloneB, rVaultA, rVaultB],
      dismissedPairs: [{ recordIdA: rExactA.id, recordIdB: rExactB.id, dismissedAtMs: 1_780_272_100_000 }],
      includeDismissed: true,
      lockedVaultScopes: ['vault-secret'],
    });

    assert.equal(resp.ok, true);
    assert.equal(resp.kind, 'deduplicate_analyze');
    assert.equal(resp.duplicates.length, 2);

    const exactPair = resp.duplicates.find((d) => d.recordIdA === rExactA.id && d.recordIdB === rExactB.id);
    assert.ok(exactPair);
    assert.equal(exactPair.classification, 'exact');
    assert.equal(exactPair.dismissed, true);

    const clonePair = resp.duplicates.find((d) => d.recordIdA === rCloneA.id && d.recordIdB === rCloneB.id);
    assert.ok(clonePair);
    assert.equal(clonePair.classification, 'valid_distinct');
    assert.equal(clonePair.clonedV1Uid, true);

    // Preuve idlePolicy: 'immediate' appliquée par défaut + ProgressEvent final émis
    assert.equal(bridge.client.isRunning(), false);
    assert.equal(bridge.client.getSpawnCount(), 1);
    assert.equal(bridge.getStats().terminatedPortCount, 1);

    await new Promise((r) => setTimeout(r, 10));
    assert.ok(progressEvents.length >= 1);
    assert.equal(progressEvents[progressEvents.length - 1].source, 'compute_worker');
    assert.equal(progressEvents[progressEvents.length - 1].done, true);
    assert.equal(progressEvents[progressEvents.length - 1].percent, 100);

    // 2. AbortSignal pré-annulé : rejet propre sans spawn
    const aborted = new AbortController();
    aborted.abort();
    await assert.rejects(
      () => bridge.client.analyzeDeduplication({ records: [rExactA, rExactB] }, { signal: aborted.signal }),
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === COMPUTE_WORKER_ABORTED_CODE
    );
    assert.equal(bridge.client.getSpawnCount(), 1);

    // 3. Entrée invalide -> INVALID_DEDUPLICATION_INPUT
    await assert.rejects(
      () =>
        bridge.client.analyzeDeduplication({
          records: null as unknown as readonly CanonicalRecord[],
        }),
      (err: unknown) => err instanceof ComputeWorkerRpcError && err.code === 'INVALID_DEDUPLICATION_INPUT'
    );
    assert.equal(bridge.client.isRunning(), false);
  } finally {
    offProgress();
    bridge.client.dispose();
  }
});

