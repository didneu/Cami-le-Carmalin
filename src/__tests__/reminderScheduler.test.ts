/**
 * @file src/__tests__/reminderScheduler.test.ts
 * @description Tests unitaires déterministes de `src/kernel/reminderScheduler.ts` (`I.8`)
 *   avec horloge virtuelle et faux timers (zéro vrai `setTimeout` long) :
 *   1. Rappel échu + unique timer armé pour le prochain rappel futur (zéro polling) ;
 *   2. Actions `open()` (`UiActionBus`), `snooze()` et `dismiss()` avec `preserveUpdatedAtMs: true` ;
 *   3. Occurrences virtuelles : acquittement/report dans `local_device_kv`, purge auto `> 90` j ;
 *   4. 3 catégories négatives : étanchéité `vault_scope` sur Web `Notification`,
 *      cycle `start -> refresh -> dispose -> refresh -> dispose`,
 *      délai `> 24` j borné anti-overflow 32-bit + isolation d'erreur dans `onNotify`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import type { AppCommand, CommandExecutionResult } from '../contracts/commands.ts';
import type { UiAction } from '../contracts/aiPilot.ts';
import {
  DEFAULT_PROTECTED_REMINDER_BODY,
  DEFAULT_PROTECTED_REMINDER_TITLE,
  MAX_TIMEOUT_CHUNK_MS,
  VIRTUAL_REMINDER_ACK_KV_KEY,
  VIRTUAL_REMINDER_ACK_TTL_MS,
  type ReminderAlertItem,
  type ReminderSchedulerRecord,
  type VirtualReminderAckStore,
  type WebNotificationPayload,
  createReminderScheduler,
} from '../kernel/reminderScheduler.ts';

interface FakeTimerEntry {
  readonly id: number;
  readonly delayMs: number;
  readonly callback: () => void;
  cleared: boolean;
}

function createFakeTimerRig() {
  let nextId = 1;
  const timers = new Map<number, FakeTimerEntry>();
  const allScheduled: FakeTimerEntry[] = [];

  return {
    timers,
    allScheduled,
    scheduleTimeout(callback: () => void, delayMs: number): number {
      const id = nextId;
      nextId += 1;
      const entry: FakeTimerEntry = { id, delayMs, callback, cleared: false };
      timers.set(id, entry);
      allScheduled.push(entry);
      return id;
    },
    clearScheduledTimeout(handle: unknown): void {
      const entry = timers.get(handle as number);
      if (entry) {
        entry.cleared = true;
        timers.delete(handle as number);
      }
    },
    activeCount(): number {
      return timers.size;
    },
    getOnlyActive(): FakeTimerEntry {
      assert.equal(timers.size, 1, `Attendu exactement 1 timer actif, reçu ${timers.size}`);
      return Array.from(timers.values())[0];
    },
  };
}

function createFakeCommandBus() {
  const dispatched: AppCommand[] = [];
  const listeners = new Set<() => void>();
  return {
    dispatched,
    listeners,
    async dispatch(cmd: AppCommand): Promise<CommandExecutionResult> {
      dispatched.push(cmd);
      for (const listener of Array.from(listeners)) listener();
      return { ok: true, affectedIds: [] };
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emitChange(): void {
      for (const listener of Array.from(listeners)) listener();
    },
  };
}

function createFakeUiActionBus() {
  const actions: UiAction[] = [];
  return {
    actions,
    async dispatchUiAction(action: UiAction): Promise<boolean> {
      actions.push(action);
      return true;
    },
  };
}

function createFakeDeviceKv(initial?: VirtualReminderAckStore) {
  const map = new Map<string, VirtualReminderAckStore>();
  if (initial) map.set(VIRTUAL_REMINDER_ACK_KV_KEY, structuredClone(initial));
  const writes: Array<{ readonly key: string; readonly value: VirtualReminderAckStore }> = [];
  return {
    map,
    writes,
    getDeviceKv(key: string): VirtualReminderAckStore | null {
      const found = map.get(key);
      return found ? structuredClone(found) : null;
    },
    setDeviceKv(key: string, value: VirtualReminderAckStore): void {
      const copy = structuredClone(value);
      map.set(key, copy);
      writes.push({ key, value: copy });
    },
  };
}

function makeCandidateRecord(
  overrides: Partial<ReminderSchedulerRecord> & Pick<ReminderSchedulerRecord, 'id' | 'title'>
): ReminderSchedulerRecord {
  return {
    ownerCarnetId: '01950000-0000-7000-8000-000000000010',
    timeMode: 'floating',
    startLocal: null,
    startTz: null,
    dueLocal: '2026-12-21T10:00:00',
    reminders: [],
    statusCode: 'active',
    deletedAt: null,
    trashedAtMs: null,
    archivedAtMs: null,
    vaultScope: null,
    ...overrides,
  };
}

test('reminderScheduler — déclenche le rappel échu et arme un unique timer pour le prochain futur', async () => {
  const nowMs = Date.UTC(2026, 11, 21, 10, 0, 0);
  const dueTriggerMs = nowMs - 60_000;
  const futureTriggerMs = nowMs + 15 * 60_000;
  const laterTriggerMs = nowMs + 60 * 60_000;

  const records: ReminderSchedulerRecord[] = [
    makeCandidateRecord({
      id: '01950000-0000-7000-8000-000000000101',
      title: 'Échéance immédiate',
      reminders: [{ id: 'rule-due', kind: 'relative', snoozedUntilMs: dueTriggerMs, label: 'À traiter' }],
    }),
    makeCandidateRecord({
      id: '01950000-0000-7000-8000-000000000102',
      title: 'Échéance proche',
      reminders: [{ id: 'rule-soon', kind: 'relative', snoozedUntilMs: futureTriggerMs }],
    }),
    makeCandidateRecord({
      id: '01950000-0000-7000-8000-000000000103',
      title: 'Échéance lointaine',
      reminders: [{ id: 'rule-later', kind: 'relative', snoozedUntilMs: laterTriggerMs }],
    }),
  ];

  const timers = createFakeTimerRig();
  const cmdBus = createFakeCommandBus();
  const uiBus = createFakeUiActionBus();
  const kv = createFakeDeviceKv();
  const alerts: ReminderAlertItem[] = [];

  const scheduler = createReminderScheduler({
    loadCandidateRecords: () => records,
    commandBus: cmdBus,
    uiActionBus: uiBus,
    getDeviceKv: kv.getDeviceKv,
    setDeviceKv: kv.setDeviceKv,
    onNotify: (alert) => alerts.push(alert),
    now: () => nowMs,
    scheduleTimeout: timers.scheduleTimeout,
    clearScheduledTimeout: timers.clearScheduledTimeout,
  });

  await scheduler.start();
  try {
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].recordId, '01950000-0000-7000-8000-000000000101');
    assert.equal(alerts[0].ruleId, 'rule-due');
    assert.equal(timers.activeCount(), 1);
    assert.equal(timers.allScheduled.length, 1);
    assert.equal(timers.getOnlyActive().delayMs, 15 * 60_000);
    assert.equal(scheduler.getScheduledDelayMs(), 15 * 60_000);

    // Un second refresh sans changement ne réémet pas la même alerte et garde 1 seul timer.
    await scheduler.refresh();
    assert.equal(alerts.length, 1);
    assert.equal(timers.activeCount(), 1);
  } finally {
    scheduler.dispose();
  }
});

test('reminderScheduler — actions open(), snooze() et dismiss() avec preserveUpdatedAtMs: true', async () => {
  let currentNowMs = Date.UTC(2026, 11, 21, 10, 0, 0);
  const carnetId = '01950000-0000-7000-8000-000000000020';
  const recId = '01950000-0000-7000-8000-000000000201';
  let records: ReminderSchedulerRecord[] = [
    makeCandidateRecord({
      id: recId,
      ownerCarnetId: carnetId,
      title: 'Réviser contrat',
      reminders: [
        { id: 'rule-1', kind: 'relative', snoozedUntilMs: currentNowMs - 1_000 },
        { id: 'rule-2', kind: 'relative', snoozedUntilMs: currentNowMs + 7_200_000 },
      ],
    }),
  ];

  const timers = createFakeTimerRig();
  const cmdBus = createFakeCommandBus();
  const uiBus = createFakeUiActionBus();
  const kv = createFakeDeviceKv();
  const alerts: ReminderAlertItem[] = [];

  const scheduler = createReminderScheduler({
    loadCandidateRecords: () => records,
    commandBus: cmdBus,
    uiActionBus: uiBus,
    getDeviceKv: kv.getDeviceKv,
    setDeviceKv: kv.setDeviceKv,
    onNotify: (alert) => alerts.push(alert),
    now: () => currentNowMs,
    scheduleTimeout: timers.scheduleTimeout,
    clearScheduledTimeout: timers.clearScheduledTimeout,
  });

  await scheduler.start();
  try {
    assert.equal(alerts.length, 1);
    assert.equal(await alerts[0].open(), true);
    assert.deepEqual(uiBus.actions, [{ kind: 'open_record', recordId: recId, carnetId }]);

    const snoozeTargetMs = currentNowMs + 900_000;
    await alerts[0].snooze(snoozeTargetMs);
    const snoozeCmd = cmdBus.dispatched[0];
    assert.equal(snoozeCmd.kind, 'record.update');
    if (snoozeCmd.kind === 'record.update') {
      assert.equal(snoozeCmd.preserveUpdatedAtMs, true);
      assert.equal(snoozeCmd.patch.reminders?.[0].snoozedUntilMs, snoozeTargetMs);
      assert.equal(snoozeCmd.patch.reminders?.[0].dismissedAtMs, null);
      assert.equal(snoozeCmd.patch.reminders?.[1].id, 'rule-2');
    }

    currentNowMs += 10_000;
    await alerts[0].dismiss();
    const dismissCmd = cmdBus.dispatched[1];
    assert.equal(dismissCmd.kind, 'record.update');
    if (dismissCmd.kind === 'record.update') {
      assert.equal(dismissCmd.preserveUpdatedAtMs, true);
      assert.equal(dismissCmd.patch.reminders?.[0].dismissedAtMs, currentNowMs);
      assert.equal(dismissCmd.patch.reminders?.[0].snoozedUntilMs, null);
    }
    records = [];
    await scheduler.refresh();
  } finally {
    scheduler.dispose();
  }
});

test('reminderScheduler — occurrences virtuelles : local_device_kv et purge automatique > 90 jours', async () => {
  const nowMs = Date.UTC(2026, 11, 21, 12, 0, 0);
  const staleKey = 'old-rec|old-rule|2026-01-01';
  const freshKey = 'fresh-rec|fresh-rule|2026-12-01';
  const kv = createFakeDeviceKv({
    [staleKey]: { dismissedAtMs: nowMs - VIRTUAL_REMINDER_ACK_TTL_MS - 5_000, updatedAtMs: nowMs - VIRTUAL_REMINDER_ACK_TTL_MS - 5_000 },
    [freshKey]: { dismissedAtMs: nowMs - 86_400_000, updatedAtMs: nowMs - 86_400_000 },
  });

  const virtualRec = makeCandidateRecord({
    id: '01950000-0000-7000-8000-000000000301',
    title: 'Occurrence récurrente',
    isVirtualOccurrence: true,
    originDate: '2026-12-21',
    reminders: [{ id: 'rule-virt', kind: 'relative', snoozedUntilMs: nowMs - 2_000 }],
  });

  const timers = createFakeTimerRig();
  const cmdBus = createFakeCommandBus();
  const uiBus = createFakeUiActionBus();
  const alerts: ReminderAlertItem[] = [];

  const scheduler = createReminderScheduler({
    loadCandidateRecords: () => [virtualRec],
    commandBus: cmdBus,
    uiActionBus: uiBus,
    getDeviceKv: kv.getDeviceKv,
    setDeviceKv: kv.setDeviceKv,
    onNotify: (alert) => alerts.push(alert),
    now: () => nowMs,
    scheduleTimeout: timers.scheduleTimeout,
    clearScheduledTimeout: timers.clearScheduledTimeout,
  });

  await scheduler.start();
  try {
    const afterPrune = kv.getDeviceKv(VIRTUAL_REMINDER_ACK_KV_KEY);
    assert.ok(afterPrune);
    assert.equal(staleKey in afterPrune, false, 'Les entrées > 90 j doivent être purgées automatiquement');
    assert.equal(freshKey in afterPrune, true, 'Les entrées <= 90 j doivent être conservées');
    assert.equal(alerts.length, 1);

    await alerts[0].dismiss();
    assert.equal(cmdBus.dispatched.length, 0, 'Une occurrence virtuelle ne doit pas muter SQL via CommandBus');

    const storedAfterDismiss = kv.getDeviceKv(VIRTUAL_REMINDER_ACK_KV_KEY);
    assert.ok(storedAfterDismiss);
    const ackKey = '01950000-0000-7000-8000-000000000301|rule-virt|2026-12-21';
    assert.equal(storedAfterDismiss[ackKey]?.dismissedAtMs, nowMs);

    // Nouvelle instance après rechargement : ne doit plus déclencher cette occurrence acquittée.
    const reloadedAlerts: ReminderAlertItem[] = [];
    const reloaded = createReminderScheduler({
      loadCandidateRecords: () => [virtualRec],
      commandBus: cmdBus,
      uiActionBus: uiBus,
      getDeviceKv: kv.getDeviceKv,
      setDeviceKv: kv.setDeviceKv,
      onNotify: (alert) => reloadedAlerts.push(alert),
      now: () => nowMs,
      scheduleTimeout: timers.scheduleTimeout,
      clearScheduledTimeout: timers.clearScheduledTimeout,
    });
    await reloaded.start();
    assert.equal(reloadedAlerts.length, 0);
    reloaded.dispose();
  } finally {
    scheduler.dispose();
  }
});

test('reminderScheduler (négatifs 1–3) — étanchéité vault_scope, cycle dispose() et délai > 24 j + erreur onNotify', async () => {
  const nowMs = Date.UTC(2026, 11, 21, 10, 0, 0);
  const secretTitle = 'Code coffre bancaire ULTRA SECRET';
  const thirtyDaysMs = 30 * 24 * 60 * 60_000;
  const records: ReminderSchedulerRecord[] = [
    makeCandidateRecord({
      id: '01950000-0000-7000-8000-000000000401',
      title: secretTitle,
      vaultScope: 'vault-main',
      reminders: [{ id: 'rule-vault', kind: 'relative', snoozedUntilMs: nowMs - 1_000, label: 'Secret' }],
    }),
    makeCandidateRecord({
      id: '01950000-0000-7000-8000-000000000402',
      title: 'Rappel public',
      vaultScope: null,
      reminders: [{ id: 'rule-public', kind: 'relative', snoozedUntilMs: nowMs - 500, label: 'RDV mairie' }],
    }),
    makeCandidateRecord({
      id: '01950000-0000-7000-8000-000000000403',
      title: 'Rappel dans 30 jours',
      vaultScope: null,
      reminders: [{ id: 'rule-far', kind: 'relative', snoozedUntilMs: nowMs + thirtyDaysMs }],
    }),
  ];

  const timers = createFakeTimerRig();
  const cmdBus = createFakeCommandBus();
  const uiBus = createFakeUiActionBus();
  const kv = createFakeDeviceKv();
  const webPayloads: WebNotificationPayload[] = [];
  const receivedTitles: string[] = [];

  const scheduler = createReminderScheduler({
    loadCandidateRecords: () => records,
    commandBus: cmdBus,
    uiActionBus: uiBus,
    getDeviceKv: kv.getDeviceKv,
    setDeviceKv: kv.setDeviceKv,
    onNotify: (alert) => {
      receivedTitles.push(alert.title);
      if (alert.ruleId === 'rule-vault') throw new Error('NOTIFY_BOOM');
    },
    isWebNotificationsOptIn: () => true,
    sendWebNotification: (payload) => webPayloads.push(payload),
    now: () => nowMs,
    scheduleTimeout: timers.scheduleTimeout,
    clearScheduledTimeout: timers.clearScheduledTimeout,
  });

  // 1. Négatif vault_scope + isolation erreur onNotify + délai > 24 j borné
  await scheduler.start();
  assert.deepEqual(receivedTitles, [secretTitle, 'Rappel public']);
  assert.equal(webPayloads.length, 2);
  assert.equal(webPayloads[0].title, DEFAULT_PROTECTED_REMINDER_TITLE);
  assert.ok(
    webPayloads[0].body === DEFAULT_PROTECTED_REMINDER_BODY,
    'Le corps de notification coffrée doit rester neutre'
  );
  assert.equal(JSON.stringify(webPayloads[0]).includes(secretTitle), false);
  assert.equal(JSON.stringify(webPayloads[0]).includes('Secret'), false);
  assert.equal(webPayloads[1].title, 'Rappel public');
  assert.ok(webPayloads[1].body === 'RDV mairie', 'Le corps public doit reprendre le libellé');
  assert.equal(timers.getOnlyActive().delayMs, MAX_TIMEOUT_CHUNK_MS);
  assert.equal(timers.getOnlyActive().delayMs < 2_147_483_647, true);

  // 2. Négatif cycle start -> refresh -> dispose -> refresh -> dispose
  await scheduler.refresh();
  assert.equal(cmdBus.listeners.size, 1);
  scheduler.dispose();
  assert.equal(timers.activeCount(), 0);
  assert.equal(cmdBus.listeners.size, 0);
  assert.equal(scheduler.hasPendingTimer(), false);

  const countBefore = receivedTitles.length;
  records.push(
    makeCandidateRecord({
      id: '01950000-0000-7000-8000-000000000404',
      title: 'Ne doit jamais apparaître',
      reminders: [{ id: 'rule-after-dispose', kind: 'relative', snoozedUntilMs: nowMs - 10 }],
    })
  );
  await scheduler.refresh();
  cmdBus.emitChange();
  scheduler.dispose();
  assert.equal(receivedTitles.length, countBefore);
  assert.equal(timers.activeCount(), 0);
});

test('Audit 4.1a (P1.1) — deux occurrences virtuelles échues de la même série ont un dismiss()/snooze() indépendant', async () => {
  const nowMs = Date.UTC(2026, 11, 22, 12, 0, 0);
  const seriesId = '01950000-0000-7000-8000-000000000777';
  const ruleId = '01950000-0000-7000-8000-000000000778';
  let kvStore: Record<string, VirtualReminderAckStore> = {};
  const timers = createFakeTimerRig();
  const cmdBus = createFakeCommandBus();
  const uiBus = createFakeUiActionBus();
  const alerts: ReminderAlertItem[] = [];

  const virtualOcc1 = makeCandidateRecord({
    id: seriesId,
    title: 'Réunion hebdo',
    isVirtualOccurrence: true,
    originDate: '2026-12-21',
    dueLocal: '2026-12-21T09:00',
    reminders: [{ id: ruleId, kind: 'relative', unit: 'minute', value: 0, anchor: 'due' }],
  });
  const virtualOcc2 = makeCandidateRecord({
    id: seriesId,
    title: 'Réunion hebdo',
    isVirtualOccurrence: true,
    originDate: '2026-12-22',
    dueLocal: '2026-12-22T09:00',
    reminders: [{ id: ruleId, kind: 'relative', unit: 'minute', value: 0, anchor: 'due' }],
  });

  const scheduler = createReminderScheduler({
    loadCandidateRecords: () => [virtualOcc1, virtualOcc2],
    commandBus: cmdBus,
    uiActionBus: uiBus,
    getDeviceKv: (k) => kvStore[k],
    setDeviceKv: (k, v) => { kvStore[k] = v; },
    onNotify: (alert) => { alerts.push(alert); },
    now: () => nowMs,
    scheduleTimeout: timers.scheduleTimeout,
    clearScheduledTimeout: timers.clearScheduledTimeout,
  });

  try {
    await scheduler.start();
    assert.equal(alerts.length, 2, 'Les 2 occurrences virtuelles échues doivent être émises distinctement');
    assert.notEqual(alerts[0].alertKey, alerts[1].alertKey);

    // Acquitter la 1re occurrence ne doit enregistrer que son originDate ('2026-12-21'), pas celle de la 2e
    await alerts[0].dismiss();
    const ackAfterFirst = kvStore[VIRTUAL_REMINDER_ACK_KV_KEY];
    assert.ok(ackAfterFirst?.[`${seriesId}|${ruleId}|2026-12-21`]?.dismissedAtMs === nowMs);
    assert.equal(ackAfterFirst?.[`${seriesId}|${ruleId}|2026-12-22`], undefined);

    // Reporter la 2e occurrence enregistre son snoozedUntilMs sous son propre originDate ('2026-12-22')
    const snoozeTarget = nowMs + 600_000;
    await alerts[1].snooze(snoozeTarget);
    const ackAfterSecond = kvStore[VIRTUAL_REMINDER_ACK_KV_KEY];
    assert.equal(ackAfterSecond?.[`${seriesId}|${ruleId}|2026-12-21`]?.dismissedAtMs, nowMs);
    assert.equal(ackAfterSecond?.[`${seriesId}|${ruleId}|2026-12-22`]?.snoozedUntilMs, snoozeTarget);
    assert.equal(cmdBus.dispatched.length, 0, 'Aucune mutation SQLite sur occurrences virtuelles');
  } finally {
    scheduler.dispose();
  }
});

