/**
 * @file src/kernel/reminderScheduler.ts
 * @description Ordonnanceur de rappels économe du Micro-Noyau (`I.8`, zéro DOM direct,
 *   zéro `setInterval`, zéro `window.alert`).
 *   - Unique `setTimeout` armé pour le prochain rappel futur (borné sous l'overflow 32-bit).
 *   - Pont déclaratif vers `NotificationStack` (`open`, `snooze`, `dismiss`).
 *   - Persistance `dismissedAtMs`/`snoozedUntilMs` via `CommandBus` (`preserveUpdatedAtMs: true`).
 *   - Déduplication et purge automatique `90` j dans `local_device_kv['reminder_virtual_ack_v1']`
 *     pour les occurrences virtuelles récurrentes.
 *   - Étanchéité stricte `vault_scope` sur Web `Notification` opt-in.
 */

import type { ReminderRule, UUIDv7 } from '../contracts/core.ts';
import type { CommandBusContract } from '../contracts/commands.ts';
import type { UiActionBusContract } from '../contracts/aiPilot.ts';
import {
  type ReminderComputeOptions,
  type ReminderRecordInput,
  buildReminderOccurrenceKey,
  collectDueAndUpcomingReminders,
} from '../compute/reminderMath.ts';

export const VIRTUAL_REMINDER_ACK_KV_KEY = 'reminder_virtual_ack_v1';
export const VIRTUAL_REMINDER_ACK_TTL_MS = 90 * 24 * 60 * 60 * 1_000;
export const MAX_TIMEOUT_CHUNK_MS = 3_600_000;
export const DEFAULT_PROTECTED_REMINDER_TITLE = 'Rappel protégé';
export const DEFAULT_PROTECTED_REMINDER_BODY = 'Un rappel chiffré est arrivé à échéance.';
export const DEFAULT_PUBLIC_REMINDER_BODY = 'Un rappel est arrivé à échéance.';

/** Candidat évalué par l'ordonnanceur (`CanonicalRecord` est directement assignable). */
export interface ReminderSchedulerRecord extends ReminderRecordInput {
  readonly vaultScope: string | null;
  readonly isVirtualOccurrence?: boolean;
  readonly originDate?: string | null;
}

/** Entrée d'acquittement ou de report stockée dans `local_device_kv` pour une occurrence virtuelle. */
export interface VirtualReminderAckEntry {
  readonly dismissedAtMs?: number | null;
  readonly snoozedUntilMs?: number | null;
  readonly updatedAtMs: number;
}

export type VirtualReminderAckStore = Record<string, VirtualReminderAckEntry>;

/** Charge utile Web `Notification` opt-in (strictement neutre pour `vault_scope !== null`). */
export interface WebNotificationPayload {
  readonly title: string;
  readonly body: string;
  readonly tag: string;
}

/** Alerte transmise à `onNotify` (`NotificationStack`) avec ses 3 actions métier. */
export interface ReminderAlertItem {
  readonly alertKey: string;
  readonly recordId: UUIDv7;
  readonly carnetId: UUIDv7 | null;
  readonly ruleId: UUIDv7;
  readonly triggerAtMs: number;
  readonly title: string;
  readonly label?: string;
  readonly isVaultProtected: boolean;
  readonly isVirtualOccurrence: boolean;
  readonly isSnoozed: boolean;
  open(): Promise<boolean>;
  snooze(snoozeUntilMs: number): Promise<void>;
  dismiss(): Promise<void>;
}

/** Dépendances injectables de l'ordonnanceur (compatibles horloge virtuelle et faux timers). */
export interface ReminderSchedulerOptions {
  readonly loadCandidateRecords: () =>
    | Promise<readonly ReminderSchedulerRecord[]>
    | readonly ReminderSchedulerRecord[];
  readonly commandBus: Pick<CommandBusContract, 'dispatch'> & {
    subscribe?(listener: () => void): () => void;
  };
  readonly uiActionBus: Pick<UiActionBusContract, 'dispatchUiAction'>;
  readonly getDeviceKv: (
    key: string
  ) =>
    | Promise<VirtualReminderAckStore | string | null | undefined>
    | VirtualReminderAckStore
    | string
    | null
    | undefined;
  readonly setDeviceKv: (key: string, value: VirtualReminderAckStore) => Promise<void> | void;
  readonly onNotify: (alert: ReminderAlertItem) => void;
  readonly sendWebNotification?: (payload: WebNotificationPayload) => void;
  readonly isWebNotificationsOptIn?: () => boolean;
  readonly protectedNotificationLabels?: {
    readonly title: string;
    readonly body: string;
  };
  readonly publicNotificationBody?: string;
  readonly computeOptions?: ReminderComputeOptions;
  readonly now?: () => number;
  readonly scheduleTimeout?: (callback: () => void, delayMs: number) => unknown;
  readonly clearScheduledTimeout?: (handle: unknown) => void;
}

export interface ReminderScheduler {
  start(): Promise<void>;
  refresh(): Promise<void>;
  dispose(): void;
  getScheduledDelayMs(): number | null;
  hasPendingTimer(): boolean;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseVirtualAckStore(raw: unknown): VirtualReminderAckStore {
  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.trim().length === 0) return {};
    try {
      candidate = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!isPlainRecord(candidate)) return {};
  const result: VirtualReminderAckStore = {};
  for (const [key, value] of Object.entries(candidate)) {
    if (!isPlainRecord(value)) continue;
    const updatedAtMs = value.updatedAtMs;
    if (typeof updatedAtMs !== 'number' || !Number.isFinite(updatedAtMs)) continue;
    const dismissedAtMs =
      typeof value.dismissedAtMs === 'number' && Number.isFinite(value.dismissedAtMs)
        ? value.dismissedAtMs
        : null;
    const snoozedUntilMs =
      typeof value.snoozedUntilMs === 'number' && Number.isFinite(value.snoozedUntilMs)
        ? value.snoozedUntilMs
        : null;
    result[key] = { dismissedAtMs, snoozedUntilMs, updatedAtMs };
  }
  return result;
}

function pruneVirtualAckStore(
  store: VirtualReminderAckStore,
  nowMs: number
): { readonly cleaned: VirtualReminderAckStore; readonly removedCount: number } {
  const cleaned: VirtualReminderAckStore = {};
  let removedCount = 0;
  for (const [key, entry] of Object.entries(store)) {
    if (!Number.isFinite(entry.updatedAtMs) || nowMs - entry.updatedAtMs > VIRTUAL_REMINDER_ACK_TTL_MS) {
      removedCount += 1;
      continue;
    }
    cleaned[key] = entry;
  }
  return { cleaned, removedCount };
}

function buildVirtualAckKey(record: ReminderSchedulerRecord, ruleId: UUIDv7): string {
  const originPart = record.originDate ?? record.startLocal ?? record.dueLocal ?? record.id;
  return `${record.id}|${ruleId}|${originPart}`;
}

function applyVirtualAcksToRecord(
  record: ReminderSchedulerRecord,
  ackStore: VirtualReminderAckStore
): ReminderSchedulerRecord {
  if (!record.isVirtualOccurrence || record.reminders.length === 0) return record;
  const nextRules: ReminderRule[] = record.reminders.map((rule) => {
    const ack = ackStore[buildVirtualAckKey(record, rule.id)];
    if (!ack) return rule;
    return {
      ...rule,
      ...(ack.dismissedAtMs !== null && ack.dismissedAtMs !== undefined
        ? { dismissedAtMs: ack.dismissedAtMs }
        : {}),
      ...(ack.snoozedUntilMs !== null && ack.snoozedUntilMs !== undefined
        ? { snoozedUntilMs: ack.snoozedUntilMs }
        : {}),
    };
  });
  return { ...record, reminders: nextRules };
}

/** Instancie l'ordonnanceur de rappels à unique `setTimeout` (`I.8`). */
export function createReminderScheduler(options: ReminderSchedulerOptions): ReminderScheduler {
  const {
    loadCandidateRecords,
    commandBus,
    uiActionBus,
    getDeviceKv,
    setDeviceKv,
    onNotify,
    sendWebNotification,
    isWebNotificationsOptIn,
    computeOptions,
  } = options;
  const nowFn = options.now ?? Date.now;
  const scheduleFn =
    options.scheduleTimeout ?? ((cb: () => void, ms: number) => setTimeout(cb, ms));
  const clearFn =
    options.clearScheduledTimeout ??
    ((handle: unknown) => {
      clearTimeout(handle as ReturnType<typeof setTimeout>);
    });
  const protectedTitle =
    options.protectedNotificationLabels?.title ?? DEFAULT_PROTECTED_REMINDER_TITLE;
  const protectedBody =
    options.protectedNotificationLabels?.body ?? DEFAULT_PROTECTED_REMINDER_BODY;
  const publicBody = options.publicNotificationBody ?? DEFAULT_PUBLIC_REMINDER_BODY;

  const emittedKeys = new Set<string>();
  let activeTimerHandle: unknown = null;
  let scheduledDelayMs: number | null = null;
  let unsubscribeCommandBus: (() => void) | null = null;
  let disposed = false;
  let inFlightRefresh = false;
  let pendingRefresh = false;

  const clearCurrentTimer = (): void => {
    if (activeTimerHandle !== null) {
      const handleToClear = activeTimerHandle;
      activeTimerHandle = null;
      scheduledDelayMs = null;
      clearFn(handleToClear);
    } else {
      scheduledDelayMs = null;
    }
  };

  const loadAndPruneAckStore = async (
    currentNowMs: number
  ): Promise<VirtualReminderAckStore> => {
    const raw = await getDeviceKv(VIRTUAL_REMINDER_ACK_KV_KEY);
    const parsed = parseVirtualAckStore(raw);
    const { cleaned, removedCount } = pruneVirtualAckStore(parsed, currentNowMs);
    if (removedCount > 0 && !disposed) {
      await setDeviceKv(VIRTUAL_REMINDER_ACK_KV_KEY, cleaned);
    }
    return cleaned;
  };

  const updateRealRule = async (
    record: ReminderSchedulerRecord,
    ruleId: UUIDv7,
    patch: Pick<ReminderRule, 'dismissedAtMs' | 'snoozedUntilMs'>
  ): Promise<void> => {
    const nextReminders: ReminderRule[] = record.reminders.map((rule) =>
      rule.id === ruleId ? { ...rule, ...patch } : rule
    );
    await commandBus.dispatch({
      kind: 'record.update',
      recordId: record.id,
      targetCarnetId: record.ownerCarnetId,
      patch: { reminders: nextReminders },
      preserveUpdatedAtMs: true,
    });
  };

  const updateVirtualRule = async (
    record: ReminderSchedulerRecord,
    ruleId: UUIDv7,
    entryPatch: Pick<VirtualReminderAckEntry, 'dismissedAtMs' | 'snoozedUntilMs'>
  ): Promise<void> => {
    const currentNowMs = nowFn();
    const cleaned = await loadAndPruneAckStore(currentNowMs);
    if (disposed) return;
    const key = buildVirtualAckKey(record, ruleId);
    const nextStore: VirtualReminderAckStore = {
      ...cleaned,
      [key]: {
        dismissedAtMs: entryPatch.dismissedAtMs ?? null,
        snoozedUntilMs: entryPatch.snoozedUntilMs ?? null,
        updatedAtMs: currentNowMs,
      },
    };
    await setDeviceKv(VIRTUAL_REMINDER_ACK_KV_KEY, nextStore);
  };

  const emitWebNotificationIfOptedIn = (
    record: ReminderSchedulerRecord,
    ruleId: UUIDv7,
    label?: string
  ): void => {
    if (!sendWebNotification || isWebNotificationsOptIn?.() !== true) return;
    const isProtected = record.vaultScope !== null;
    const payload: WebNotificationPayload = isProtected
      ? {
          title: protectedTitle,
          body: protectedBody,
          tag: `cami-reminder-protected-${ruleId}`,
        }
      : {
          title: record.title,
          body: label ?? publicBody,
          tag: `cami-reminder-${record.id}-${ruleId}`,
        };
    try {
      sendWebNotification(payload);
    } catch {
      // Isole toute erreur de la passerelle Web Notification.
    }
  };

  const buildAlertItem = (
    record: ReminderSchedulerRecord,
    candidate: {
      readonly recordId: UUIDv7;
      readonly ownerCarnetId: UUIDv7 | null;
      readonly ruleId: UUIDv7;
      readonly triggerAtMs: number;
      readonly title: string;
      readonly label?: string;
      readonly isSnoozed: boolean;
    },
    alertKey: string
  ): ReminderAlertItem => {
    const isVirtual = record.isVirtualOccurrence === true;
    const isProtected = record.vaultScope !== null;
    return {
      alertKey,
      recordId: candidate.recordId,
      carnetId: candidate.ownerCarnetId,
      ruleId: candidate.ruleId,
      triggerAtMs: candidate.triggerAtMs,
      title: candidate.title,
      ...(candidate.label !== undefined ? { label: candidate.label } : {}),
      isVaultProtected: isProtected,
      isVirtualOccurrence: isVirtual,
      isSnoozed: candidate.isSnoozed,
      open: () =>
        uiActionBus.dispatchUiAction({
          kind: 'open_record',
          recordId: candidate.recordId,
          carnetId: candidate.ownerCarnetId,
        }),
      snooze: async (snoozeUntilMs: number) => {
        if (disposed || !Number.isFinite(snoozeUntilMs)) return;
        if (isVirtual) {
          await updateVirtualRule(record, candidate.ruleId, {
            dismissedAtMs: null,
            snoozedUntilMs: snoozeUntilMs,
          });
        } else {
          await updateRealRule(record, candidate.ruleId, {
            dismissedAtMs: null,
            snoozedUntilMs: snoozeUntilMs,
          });
        }
        if (snoozeUntilMs > nowFn()) emittedKeys.delete(alertKey);
        if (!disposed) await refresh();
      },
      dismiss: async () => {
        if (disposed) return;
        const dismissedAtMs = nowFn();
        if (isVirtual) {
          await updateVirtualRule(record, candidate.ruleId, {
            dismissedAtMs,
            snoozedUntilMs: null,
          });
        } else {
          await updateRealRule(record, candidate.ruleId, {
            dismissedAtMs,
            snoozedUntilMs: null,
          });
        }
        if (!disposed) await refresh();
      },
    };
  };

  const runRefreshPass = async (): Promise<void> => {
    if (disposed) return;
    clearCurrentTimer();
    const currentNowMs = nowFn();
    const ackStore = await loadAndPruneAckStore(currentNowMs);
    if (disposed) return;
    const rawRecords = await loadCandidateRecords();
    if (disposed) return;

    const recordsByOccurrenceKey = new Map<string, ReminderSchedulerRecord>();
    const evaluatedRecords: ReminderSchedulerRecord[] = [];
    for (const record of rawRecords) {
      recordsByOccurrenceKey.set(buildReminderOccurrenceKey(record), record);
      evaluatedRecords.push(applyVirtualAcksToRecord(record, ackStore));
    }

    const { dueNow, nextTriggerAtMs } = collectDueAndUpcomingReminders(
      evaluatedRecords,
      currentNowMs,
      computeOptions
    );

    for (const candidate of dueNow) {
      if (disposed) return;
      const alertKey = `${candidate.occurrenceKey}|${candidate.ruleId}|${candidate.triggerAtMs}`;
      if (emittedKeys.has(alertKey)) continue;
      const sourceRecord = recordsByOccurrenceKey.get(candidate.occurrenceKey);
      if (!sourceRecord) continue;
      emittedKeys.add(alertKey);
      const alert = buildAlertItem(sourceRecord, candidate, alertKey);
      try {
        onNotify(alert);
      } catch {
        // Isole les erreurs d'abonnés afin de ne pas bloquer les autres rappels.
      }
      emitWebNotificationIfOptedIn(sourceRecord, candidate.ruleId, candidate.label);
    }

    if (disposed) return;
    if (nextTriggerAtMs !== null && Number.isFinite(nextTriggerAtMs)) {
      const rawDelay = Math.max(0, Math.ceil(nextTriggerAtMs - currentNowMs));
      const delayMs = Math.min(rawDelay, MAX_TIMEOUT_CHUNK_MS);
      scheduledDelayMs = delayMs;
      activeTimerHandle = scheduleFn(() => {
        activeTimerHandle = null;
        scheduledDelayMs = null;
        void refresh();
      }, delayMs);
    }
  };

  const refresh = async (): Promise<void> => {
    if (disposed) return;
    if (inFlightRefresh) {
      pendingRefresh = true;
      return;
    }
    inFlightRefresh = true;
    try {
      await runRefreshPass();
      let reruns = 0;
      while (pendingRefresh && !disposed && reruns < 4) {
        pendingRefresh = false;
        reruns += 1;
        await runRefreshPass();
      }
    } finally {
      pendingRefresh = false;
      inFlightRefresh = false;
    }
  };

  const start = async (): Promise<void> => {
    if (disposed) return;
    if (!unsubscribeCommandBus && typeof commandBus.subscribe === 'function') {
      unsubscribeCommandBus = commandBus.subscribe(() => {
        if (!disposed) void refresh();
      });
    }
    await refresh();
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    clearCurrentTimer();
    if (unsubscribeCommandBus) {
      const unsub = unsubscribeCommandBus;
      unsubscribeCommandBus = null;
      unsub();
    }
    emittedKeys.clear();
  };

  return {
    start,
    refresh,
    dispose,
    getScheduledDelayMs: () => scheduledDelayMs,
    hasPendingTimer: () => activeTimerHandle !== null,
  };
}
