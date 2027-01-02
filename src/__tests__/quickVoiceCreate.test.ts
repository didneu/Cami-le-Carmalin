/**
 * @file src/__tests__/quickVoiceCreate.test.ts
 * @description Tests unitaires de la sous-tranche 4.1e : Dictée vocale rapide « Nouveau »
 *   (`SpeechRecognition` paresseux, Option 1 + Choix A) :
 *   1. Détection supportée vs absente (`0` bouton micro factice, `readOnly` / Corbeille),
 *      icône Clay 3D `26B`, délégation `onVoiceInputRequest(signal)` sans création silencieuse.
 *   2. Session nominale avec transcription intermédiaire + finale -> 1 seule création
 *      `statusCode: 'nouveau'` (anti-doublon `sessionCommitted`) via `CommandBus` (`1` `Undo`).
 *   3. Modale de repli saisie rapide `Nouveau` sur `not-allowed`, `network`, `no-speech`,
 *      hors-ligne, exception `.start()` + validation clavier `Entrée` & annulation `Échap`.
 *   4. Timeout d'inactivité borné (`B1`), garde anti-sessions concurrentes et annulation
 *      `AbortSignal` (cycle ouvrir / annuler / rouvrir propre).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import {
  createDataWorkerController,
  type DataWorkerDriverLike,
} from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createUndoStack } from '../kernel/undoStack.ts';
import { createDefaultSoloAdminProfile, createUserContext } from '../kernel/userContext.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { openVoiceQuickCreateModal } from '../ui-kit/voiceQuickCreateModal.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';
import {
  cancelActiveQuickVoiceSession,
  isQuickVoiceSessionActive,
  isSpeechRecognitionSupported,
  mapSpeechErrorToReason,
  resolveSpeechRecognitionLang,
  startQuickVoiceCreate,
  type SpeechRecognitionEventLike,
  type SpeechRecognitionInstanceLike,
} from '../renderer/quickVoiceCreate.ts';
import { buildQuickCreateCanonicalRecord } from '../renderer/carnetEditorToolsHelpers.ts';
import { createBlankCanonicalRecord } from '../renderer/rendererHelpers.ts';
import { buildListViewDataPayload } from '../renderer/rendererWorkspaceCycleHelpers.ts';
import { createListViewController } from '../views/list/index.ts';
import { MockEvent, installDomHarness } from './helpers/domTestHarness.ts';

const CARNET_ID = '01950000-0000-7000-8000-000000000011';

function makeSpace(): CanonicalSpace {
  return {
    id: CARNET_ID,
    kind: 'carnet',
    name: 'Carnet Dictée',
    templateId: '01-carnet-echeances',
    payload: { toneId: '1', defaultPriority: 'normale' },
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '0000000000001-0001-dev1',
    deletedAt: null,
  };
}

class FakeSpeechRecognition implements SpeechRecognitionInstanceLike {
  static instances: FakeSpeechRecognition[] = [];
  static throwOnStart = false;

  lang = '';
  interimResults = false;
  maxAlternatives = 1;
  continuous = false;
  onaudiostart: (() => void) | null = null;
  onspeechstart: (() => void) | null = null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null = null;
  onerror: ((ev: { error?: string; message?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  stopped = false;
  aborted = false;

  constructor() {
    FakeSpeechRecognition.instances.push(this);
  }

  start(): void {
    if (FakeSpeechRecognition.throwOnStart) {
      throw new Error('Speech start refused');
    }
    this.started = true;
  }

  stop(): void {
    this.stopped = true;
  }

  abort(): void {
    this.aborted = true;
  }

  emitResult(text: string, isFinal: boolean): void {
    this.onresult?.({
      results: [{ isFinal, length: 1, 0: { transcript: text } }],
    });
  }

  emitError(error: string): void {
    this.onerror?.({ error });
  }

  emitEnd(): void {
    this.onend?.();
  }
}

async function flushAsync(turns = 6): Promise<void> {
  for (let i = 0; i < turns; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

test('quickVoiceCreate — détection supportée vs absente, icône Clay 3D 26B et masquage strict', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

  try {
    assert.equal(isSpeechRecognitionSupported({}), false);
    assert.equal(isSpeechRecognitionSupported({ SpeechRecognition: FakeSpeechRecognition }), true);
    assert.equal(isSpeechRecognitionSupported({ webkitSpeechRecognition: FakeSpeechRecognition }), true);
    assert.equal(resolveSpeechRecognitionLang('fr'), 'fr-FR');
    assert.equal(resolveSpeechRecognitionLang('en'), 'en-US');
    assert.equal(resolveSpeechRecognitionLang('nl'), 'nl-NL');
    assert.equal(resolveSpeechRecognitionLang('zz'), 'fr-FR');

    const host = doc.createElement('div');
    doc.body.appendChild(host);
    const createdQuick: Array<{ title: string; status: string }> = [];
    let voiceCalls = 0;

    // Sans support : zéro bouton micro factice
    const ctrl = createListViewController({
      carnetId: CARNET_ID,
      space: makeSpace(),
      container: host,
      readOnly: false,
      enabledModules: ['wbs', 'statuts'],
      records: [],
      supportsVoiceInput: false,
      doc,
      onQuickCreate: (title, status) => createdQuick.push({ title, status }),
    });
    assert.equal(host.querySelector('[data-list-voice-create="true"]'), null);

    // Avec support + onVoiceInputRequest : icône 26B affichée et clic délégué sans créer depuis input.value
    ctrl.update({
      supportsVoiceInput: true,
      onVoiceInputRequest: () => {
        voiceCalls += 1;
      },
    });
    const voiceBtn = host.querySelector('[data-list-voice-create="true"]') as HTMLElement;
    assert.ok(voiceBtn, 'Le bouton micro doit être présent quand supportsVoiceInput === true');
    const clayUse = voiceBtn.querySelector('svg[data-clay-icon="26B"]');
    assert.ok(clayUse, 'Le bouton micro doit afficher l’icône Clay 3D 26B');

    const input = host.querySelector('[data-list-quick-create-input="true"]') as HTMLInputElement;
    input.value = 'Texte non dicté';
    voiceBtn.click();
    assert.equal(voiceCalls, 1);
    assert.deepEqual(createdQuick, [], 'onVoiceInputRequest doit empêcher toute création silencieuse depuis input.value');

    // readOnly et includeTrashed : bouton micro retiré du DOM
    ctrl.update({ readOnly: true, supportsVoiceInput: true });
    assert.equal(host.querySelector('[data-list-voice-create="true"]'), null);
    ctrl.update({ readOnly: false, includeTrashed: true, supportsVoiceInput: true });
    assert.equal(host.querySelector('[data-list-voice-create="true"]'), null);

    // Vérification buildListViewDataPayload sans/avec webkitSpeechRecognition
    const commonParams = {
      doc,
      activeSpace: makeSpace(),
      activeTableId: null,
      readOnly: false,
      items: [] as readonly CanonicalRecord[],
      totalInCarnet: 0,
      includeTrashed: false,
      hasFilters: false,
      hiddenByDefaultsCount: 0,
      filters: {
        searchQuery: '',
        searchMode: 'simple' as const,
        statusFilter: [],
        priorityFilter: [],
        categoryFilter: [],
        dateRange: { fromIso: null, toIso: null },
        sortBy: 'rank' as const,
        sortDir: 'asc' as const,
        showCompleted: false,
        showArchivable: false,
        showRecurrences: false,
      },
      viewHost: {} as never,
      commandBus: {} as never,
      uiActionBus: {} as never,
      userContext: createUserContext(),
      i18nSvc: {
        getLocale: () => 'fr' as const,
        setLocale: async () => undefined,
        t: (k: string) => k,
        formatDate: () => '',
        formatNumber: () => '',
        formatCurrencyCents: () => '',
      },
      stack: createNavigationOverlayStack({ doc, win: harness.window as unknown as Window }),
      nowFn: () => 1_700_000_000_000,
      isDisposed: () => false,
      getActionBar: () => null,
      syncSnapshot: () => undefined,
      applyFiltersFromPanel: () => undefined,
      runInternalDispatch: <T>(fn: () => Promise<T>) => fn(),
      pushBlockedResult: () => undefined,
      pushUndoToast: () => undefined,
      onRequestRefresh: async () => undefined,
    };

    // Mic button remains always visible (like V1) and falls back to modal when SpeechRecognition is absent
    assert.equal(buildListViewDataPayload({ ...commonParams, win: {} as unknown as Window }).supportsVoiceInput, true);
    assert.equal(
      buildListViewDataPayload({
        ...commonParams,
        win: { webkitSpeechRecognition: FakeSpeechRecognition } as unknown as Window,
      }).supportsVoiceInput,
      true
    );
    assert.equal(
      buildListViewDataPayload({
        ...commonParams,
        readOnly: true,
        win: { SpeechRecognition: FakeSpeechRecognition } as unknown as Window,
      }).supportsVoiceInput,
      false
    );
    assert.equal(
      buildListViewDataPayload({
        ...commonParams,
        includeTrashed: true,
        win: { SpeechRecognition: FakeSpeechRecognition } as unknown as Window,
      }).supportsVoiceInput,
      false
    );

    ctrl.unmount();
  } finally {
    harness.cleanup();
  }
});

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

test('quickVoiceCreate — session nominale intermédiaire + finale, anti-doublon et Undo unique via CommandBus', async () => {
  FakeSpeechRecognition.instances = [];
  FakeSpeechRecognition.throwOnStart = false;
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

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
            void controller.handleRequest(clonedReq).then((rawResp) => {
              if (!terminated) portRef?.onmessage?.({ data: structuredClone(rawResp) });
            });
          });
        },
        terminate() { terminated = true; },
      };
      return portRef;
    },
  });
  await client.init();
  await client.upsertSpace(makeSpace());

  const userContext = createUserContext();
  const adminProfile = createDefaultSoloAdminProfile({ userId: 'u-1', displayName: 'Test' });
  userContext.setUsers([adminProfile], adminProfile.userId);
  const undoStack = createUndoStack();
  const commandBus = createCommandBus({
    dataPort: client,
    userContext,
    entitlementGate: createEntitlementGate(),
    undoStack,
    now: nextNow,
  });

  const triggerBtn = doc.createElement('button');
  doc.body.appendChild(triggerBtn);

  try {
    const createdTitles: string[] = [];
    const sessionPromise = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      triggerEl: triggerBtn,
      inactivityTimeoutMs: 5_000,
      onCreateNouveau: async (title) => {
        const rec = createBlankCanonicalRecord({
          ownerCarnetId: CARNET_ID,
          tableId: null,
          title,
          statusCode: 'nouveau',
          priorityCode: 'normale',
          actorId: 'u-1',
          timestampMs: nextNow(),
        });
        const out = await commandBus.dispatch({
          kind: 'record.create',
          targetCarnetId: CARNET_ID,
          record: rec,
        });
        assert.equal(out.ok, true);
        createdTitles.push(title);
        return true;
      },
    });

    assert.equal(isQuickVoiceSessionActive(), true);
    assert.equal(FakeSpeechRecognition.instances.length, 1);
    const recInst = FakeSpeechRecognition.instances[0]!;
    assert.equal(recInst.lang, 'fr-FR');
    assert.equal(recInst.interimResults, true);
    assert.ok(doc.querySelector('[data-voice-listening-bar="true"]'));
    assert.equal(triggerBtn.classList.contains('cami-voice-btn--listening'), true);

    // 2ᵉ clic micro pendant l'écoute -> bascule vers modale de repli pré-remplie (C3-5)
    assert.equal(isQuickVoiceSessionActive(), true);

    // Résultat intermédiaire visible dans le bandeau
    recInst.emitResult('Appeler le', false);
    assert.equal(
      doc.querySelector('[data-voice-interim="true"]')?.textContent,
      'Appeler le'
    );

    // Double résultat final + onend : verrou sessionCommitted => 1 seule création !
    recInst.emitResult('  Appeler   le plombier  ', true);
    recInst.emitResult('Doublon ignoré', true);
    recInst.emitEnd();

    const result = await sessionPromise;
    assert.equal(result.outcome, 'created');
    assert.equal(result.transcript, 'Appeler le plombier');
    assert.deepEqual(createdTitles, ['Appeler le plombier']);
    const afterCreate = await client.queryRecords({ ownerCarnetId: CARNET_ID, includeArchived: true, limit: 20, offset: 0 });
    assert.equal(afterCreate.page.items.length, 1);
    assert.equal(afterCreate.page.items[0]!.statusCode, 'nouveau');
    assert.equal(afterCreate.page.items[0]!.title, 'Appeler le plombier');

    // 1 seul Undo annule intégralement la création
    const undoOut = await commandBus.undo(CARNET_ID);
    assert.equal(undoOut.ok, true);
    const afterUndo = await client.queryRecords({ ownerCarnetId: CARNET_ID, includeArchived: true, limit: 20, offset: 0 });
    assert.equal(afterUndo.page.items.length, 0);

    // Nettoyage complet DOM et état
    assert.equal(doc.querySelector('[data-voice-listening-bar="true"]'), null);
    assert.equal(triggerBtn.classList.contains('cami-voice-btn--listening'), false);
    assert.equal(isQuickVoiceSessionActive(), false);
  } finally {
    cancelActiveQuickVoiceSession();
    terminated = true;
    client.terminate();
    baseDriver.close();
    harness.cleanup();
  }
});

test('quickVoiceCreate — repli modale sur not-allowed, network, no-speech, offline et validation clavier / Échap', async () => {
  FakeSpeechRecognition.instances = [];
  FakeSpeechRecognition.throwOnStart = false;
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;
  const stack = createNavigationOverlayStack({ doc, win: harness.window as unknown as Window });

  try {
    assert.equal(mapSpeechErrorToReason('not-allowed'), 'not-allowed');
    assert.equal(mapSpeechErrorToReason('service-not-allowed'), 'service-not-allowed');
    assert.equal(mapSpeechErrorToReason('network'), 'network');
    assert.equal(mapSpeechErrorToReason('no-speech'), 'no-speech');
    assert.equal(mapSpeechErrorToReason('audio-capture'), 'audio-capture');
    assert.equal(mapSpeechErrorToReason('aborted'), 'aborted');

    // 1. Refus micro (not-allowed) -> modale ouverte + validation par Entrée
    const saved1: string[] = [];
    const p1 = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      stack,
      onCreateNouveau: (title) => {
        saved1.push(title);
        return true;
      },
    });
    FakeSpeechRecognition.instances[0]!.emitError('not-allowed');
    await flushAsync();

    const modalEl1 = doc.querySelector('[data-voice-fallback-modal="true"]') as HTMLElement;
    assert.ok(modalEl1, 'La modale de repli doit s’ouvrir sur not-allowed');
    assert.equal(modalEl1.getAttribute('data-voice-fallback-reason'), 'not-allowed');

    const input1 = doc.querySelector('[data-voice-fallback-input="true"]') as HTMLInputElement;
    assert.ok(input1);
    // Soumission vide refusée proprement
    input1.value = '   ';
    (doc.querySelector('[data-voice-fallback-submit="true"]') as HTMLElement).click();
    await flushAsync(2);
    assert.equal(doc.querySelector('[data-voice-fallback-error="true"]')?.hasAttribute('hidden'), false);
    assert.deepEqual(saved1, []);

    input1.value = 'Rappel assurance';
    input1.dispatchEvent(new MockEvent('keydown', { key: 'Enter', cancelable: true }) as unknown as Event);
    const res1 = await p1;
    assert.equal(res1.outcome, 'fallback_created');
    assert.equal(res1.fallbackReason, 'not-allowed');
    assert.equal(res1.transcript, 'Rappel assurance');
    assert.deepEqual(saved1, ['Rappel assurance']);
    assert.equal(stack.getDepth(), 0);

    // 2. Coupure réseau (network) -> annulation via Échap + focus restauré
    const trigger = doc.createElement('button');
    doc.body.appendChild(trigger);
    trigger.focus();
    const p2 = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      stack,
      onCreateNouveau: () => true,
    });
    FakeSpeechRecognition.instances[1]!.emitError('network');
    await flushAsync();
    assert.equal(
      doc.querySelector('[data-voice-fallback-modal="true"]')?.getAttribute('data-voice-fallback-reason'),
      'network'
    );
    doc.dispatchEvent(new MockEvent('keydown', { key: 'Escape', cancelable: true }) as unknown as Event);
    const res2 = await p2;
    assert.equal(res2.outcome, 'cancelled');
    assert.equal(res2.fallbackReason, 'network');
    assert.equal(stack.getDepth(), 0);

    // 3. Silence (no-speech via onend vide) -> motif no-speech
    const p3 = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      stack,
      onCreateNouveau: () => true,
    });
    FakeSpeechRecognition.instances[2]!.emitEnd();
    await flushAsync();
    assert.equal(
      doc.querySelector('[data-voice-fallback-modal="true"]')?.getAttribute('data-voice-fallback-reason'),
      'no-speech'
    );
    (doc.querySelector('[data-voice-fallback-cancel="true"]') as HTMLElement).click();
    const res3 = await p3;
    assert.equal(res3.outcome, 'cancelled');
    assert.equal(res3.fallbackReason, 'no-speech');

    // 4. Hors-ligne -> modale immédiate sans instancier SpeechRecognition
    const countBeforeOffline = FakeSpeechRecognition.instances.length;
    const p4 = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: false } },
      doc,
      stack,
      onCreateNouveau: () => true,
    });
    await flushAsync();
    assert.equal(FakeSpeechRecognition.instances.length, countBeforeOffline);
    assert.equal(
      doc.querySelector('[data-voice-fallback-modal="true"]')?.getAttribute('data-voice-fallback-reason'),
      'offline'
    );
    (doc.querySelector('[data-voice-fallback-cancel="true"]') as HTMLElement).click();
    const res4 = await p4;
    assert.equal(res4.outcome, 'cancelled');
    assert.equal(res4.fallbackReason, 'offline');

    // 5. Exception .start() -> repli start-error
    FakeSpeechRecognition.throwOnStart = true;
    const p5 = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      stack,
      onCreateNouveau: () => true,
    });
    await flushAsync();
    assert.equal(
      doc.querySelector('[data-voice-fallback-modal="true"]')?.getAttribute('data-voice-fallback-reason'),
      'start-error'
    );
    (doc.querySelector('[data-voice-fallback-cancel="true"]') as HTMLElement).click();
    const res5 = await p5;
    assert.equal(res5.outcome, 'cancelled');
    assert.equal(res5.fallbackReason, 'start-error');

    // 6. openVoiceQuickCreateModal déjà avortée -> false sans monter de modale
    const preAborted = new AbortController();
    preAborted.abort();
    const resAborted = await openVoiceQuickCreateModal({
      reason: 'timeout',
      doc,
      stack,
      signal: preAborted.signal,
      onCreate: () => true,
    });
    assert.equal(resAborted, false);
    assert.equal(stack.getDepth(), 0);
  } finally {
    FakeSpeechRecognition.throwOnStart = false;
    cancelActiveQuickVoiceSession();
    stack.dispose();
    harness.cleanup();
  }
});

test('quickVoiceCreate — timeout d’inactivité borné (B1) et cycle ouvrir / annuler AbortSignal / rouvrir', async () => {
  FakeSpeechRecognition.instances = [];
  FakeSpeechRecognition.throwOnStart = false;
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

  try {
    // 1. Ouverture + annulation via AbortSignal -> nettoyage complet
    const ac1 = new AbortController();
    const p1 = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      signal: ac1.signal,
      inactivityTimeoutMs: 5_000,
      onCreateNouveau: () => true,
    });
    assert.equal(isQuickVoiceSessionActive(), true);
    assert.ok(doc.querySelector('[data-voice-listening-bar="true"]'));
    ac1.abort();
    const r1 = await p1;
    assert.equal(r1.outcome, 'cancelled');
    assert.equal(FakeSpeechRecognition.instances[0]!.aborted, true);
    assert.equal(doc.querySelector('[data-voice-listening-bar="true"]'), null);
    assert.equal(isQuickVoiceSessionActive(), false);

    // 2. Réouverture immédiate -> bouton « Arrêter » ouvre le repli pré-rempli du texte intermédiaire (C3-5)
    const p2 = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      inactivityTimeoutMs: 5_000,
      onCreateNouveau: () => true,
    });
    assert.equal(isQuickVoiceSessionActive(), true);
    FakeSpeechRecognition.instances[1]!.emitResult('Note intermédiaire', false);
    const stopBtn = doc.querySelector('[data-voice-stop="true"]') as HTMLElement;
    assert.ok(stopBtn);
    stopBtn.click();
    await flushAsync();
    const stoppedModal = doc.querySelector('[data-voice-fallback-modal="true"]');
    assert.equal(stoppedModal?.getAttribute('data-voice-fallback-reason'), 'stopped');
    assert.equal(
      (doc.querySelector('[data-voice-fallback-input="true"]') as HTMLInputElement)?.value,
      'Note intermédiaire'
    );
    (doc.querySelector('[data-voice-fallback-cancel="true"]') as HTMLElement).click();
    const r2 = await p2;
    assert.equal(r2.outcome, 'cancelled');
    assert.equal(r2.fallbackReason, 'stopped');
    assert.equal(isQuickVoiceSessionActive(), false);

    // 3. Réouverture -> timeout d’inactivité -> modale de repli motif 'timeout'
    let fallbackReasonSeen: string | null = null;
    const p3 = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      inactivityTimeoutMs: 30,
      onCreateNouveau: () => true,
      onOpenFallback: async (opts) => {
        fallbackReasonSeen = opts.reason;
        return false;
      },
    });
    const r3 = await p3;
    assert.equal(r3.outcome, 'cancelled');
    assert.equal(r3.fallbackReason, 'timeout');
    assert.equal(fallbackReasonSeen, 'timeout');
    assert.equal(isQuickVoiceSessionActive(), false);
    assert.equal(doc.querySelector('[data-voice-listening-bar="true"]'), null);
  } finally {
    cancelActiveQuickVoiceSession();
    harness.cleanup();
  }
});

test('quickVoiceCreate — Prompt 13 (Q6, C3-5, Q10) : repli manuel si SpeechRecognition absent, Relancer le micro, onNotifyError & pré-remplissage', async () => {
  FakeSpeechRecognition.instances = [];
  FakeSpeechRecognition.throwOnStart = false;
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;
  const stack = createNavigationOverlayStack({ doc, win: harness.window as unknown as Window });

  try {
    // 1. Q6 : SpeechRecognition absent -> ouvre la modale manuelle ('unsupported') et permet de créer
    const createdManual: string[] = [];
    const pUnsupported = startQuickVoiceCreate({
      win: { navigator: { onLine: true } },
      doc,
      stack,
      onCreateNouveau: (title) => {
        createdManual.push(title);
        return true;
      },
    });
    await flushAsync();
    const unsupModal = doc.querySelector('[data-voice-fallback-modal="true"]');
    assert.ok(unsupModal, 'Q6 : modale manuelle requise si SpeechRecognition absent');
    assert.equal(unsupModal.getAttribute('data-voice-fallback-reason'), 'unsupported');
    assert.equal(doc.querySelector('[data-voice-fallback-retry="true"]'), null, 'Pas de bouton Relancer si API absente');
    const unsupInp = doc.querySelector('[data-voice-fallback-input="true"]') as HTMLInputElement;
    unsupInp.value = 'Note manuelle sans micro';
    (doc.querySelector('[data-voice-fallback-submit="true"]') as HTMLElement).click();
    const resUnsup = await pUnsupported;
    assert.equal(resUnsup.outcome, 'fallback_created');
    assert.equal(resUnsup.fallbackReason, 'unsupported');
    assert.deepEqual(createdManual, ['Note manuelle sans micro']);

    // 2. Erreur micro -> onNotifyError notifié + clic « Relancer le micro » relance une capture -> création vocale
    const notifiedErrors: string[] = [];
    const createdAfterRetry: string[] = [];
    const pRetry = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      stack,
      onNotifyError: (key) => notifiedErrors.push(key),
      onCreateNouveau: (title) => {
        createdAfterRetry.push(title);
        return true;
      },
    });
    FakeSpeechRecognition.instances[0]!.emitError('no-speech');
    await flushAsync();
    assert.equal(notifiedErrors.length, 1);
    const retryBtn = doc.querySelector('[data-voice-fallback-retry="true"]') as HTMLElement | null;
    assert.ok(retryBtn, 'Bouton Relancer le micro requis dans la modale de repli');
    retryBtn.click();
    await flushAsync();
    assert.equal(FakeSpeechRecognition.instances.length, 2, 'Le micro doit redémarrer une 2e instance');
    FakeSpeechRecognition.instances[1]!.emitResult('Acheter du pain', true);
    const resRetry = await pRetry;
    assert.equal(resRetry.outcome, 'created');
    assert.deepEqual(createdAfterRetry, ['Acheter du pain']);

    // 3. 2ᵉ clic micro pendant l'écoute -> bascule vers repli pré-rempli ('stopped')
    const pSecondClick = startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      stack,
      onCreateNouveau: () => true,
    });
    FakeSpeechRecognition.instances[2]!.emitResult('Début dictée', false);
    const secondCallRes = await startQuickVoiceCreate({
      win: { SpeechRecognition: FakeSpeechRecognition, navigator: { onLine: true } },
      doc,
      stack,
      onCreateNouveau: () => true,
    });
    assert.equal(secondCallRes.outcome, 'busy');
    await flushAsync();
    assert.equal(
      doc.querySelector('[data-voice-fallback-modal="true"]')?.getAttribute('data-voice-fallback-reason'),
      'stopped'
    );
    assert.equal(
      (doc.querySelector('[data-voice-fallback-input="true"]') as HTMLInputElement)?.value,
      'Début dictée'
    );
    (doc.querySelector('[data-voice-fallback-cancel="true"]') as HTMLElement).click();
    await pSecondClick;

    // 4. Q10 + C3-5 + C3-11 : buildQuickCreateCanonicalRecord applique prefillPrimaryDateOnCreate + filtre catégorie + Zéro Trace
    const voiceSpace: CanonicalSpace = {
      ...makeSpace(),
      payload: {
        enabledModules: ['categories:01950000-0000-7000-8000-000000000099'],
        prefillPrimaryDateOnCreate: true,
        primaryDateField: 'due',
        defaultPriority: 'urgent',
      },
    };
    const voiceRec = buildQuickCreateCanonicalRecord({
      space: voiceSpace,
      activeTableId: null,
      title: 'Tâche vocale',
      statusCode: 'nouveau',
      actorId: null,
      timestampMs: Date.UTC(2026, 7, 20, 12, 0, 0),
      categoryFilter: 'cat-perso',
      applyPrefillAndFilter: true,
    });
    assert.equal(voiceRec.priorityCode, null, 'C3-11 : priorityCode null si priorites inactive');
    assert.equal(voiceRec.dueLocal, '2026-08-20', 'Q10 : date principale pré-remplie');
    assert.deepEqual(
      (voiceRec.facets['categories:01950000-0000-7000-8000-000000000099'] as { categoryIds?: string[] })?.categoryIds,
      ['cat-perso']
    );
  } finally {
    cancelActiveQuickVoiceSession();
    stack.dispose();
    harness.cleanup();
  }
});
