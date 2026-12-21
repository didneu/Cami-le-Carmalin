/**
 * @file src/compute/reminderMath.ts
 * @description Moteur pur et déterministe d'évaluation des rappels multiples (`I.8`,
 *   zéro DOM, zéro timer). Calcule l'horodatage UTC exact de déclenchement avec
 *   ancrage par défaut `09:00:00` sur `date_only`, arithmétique DST-safe via
 *   `dateTimeMath.ts`, exclusions de statuts, `dismissedAtMs` et `snoozedUntilMs`.
 */

import type {
  IanaTimeZone,
  IsoDateOnly,
  IsoLocalDateTime,
  ReminderRule,
  SystemStatusCode,
  UUIDv7,
} from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import {
  addCalendarDays,
  addCalendarMonths,
  localIsoToUtcMs,
  parseIsoDateParts,
} from './dateTimeMath.ts';

/** Heure locale murale par défaut appliquée aux rappels ancrés sur une date `date_only`. */
export const DEFAULT_DATE_ONLY_REMINDER_TIME = '09:00:00';

/** Statuts système exclus de tout déclenchement de rappel (`I.8`). */
export const REMINDER_EXCLUDED_STATUSES: ReadonlySet<SystemStatusCode> = new Set([
  'termine',
  'archivable',
  'supprime',
]);

/** Sous-ensemble minimal de `CanonicalRecord` requis pour évaluer les rappels. */
export type ReminderRecordInput = Pick<
  CanonicalRecord,
  | 'id'
  | 'ownerCarnetId'
  | 'title'
  | 'timeMode'
  | 'startLocal'
  | 'startTz'
  | 'dueLocal'
  | 'reminders'
  | 'statusCode'
  | 'deletedAt'
  | 'trashedAtMs'
  | 'archivedAtMs'
> & {
  readonly originDate?: IsoDateOnly | null;
};

/** Options d'évaluation pure des rappels. */
export interface ReminderComputeOptions {
  readonly fallbackTimeZone?: IanaTimeZone | null;
  readonly defaultDateOnlyTime?: string;
}

/** Candidat de rappel échu prêt à être notifié par `reminderScheduler.ts`. */
export interface ReminderTriggerCandidate {
  readonly recordId: UUIDv7;
  readonly occurrenceKey: string;
  readonly originDate?: IsoDateOnly | null;
  readonly ownerCarnetId: UUIDv7 | null;
  readonly ruleId: UUIDv7;
  readonly triggerAtMs: number;
  readonly anchorIso: IsoLocalDateTime | IsoDateOnly | null;
  readonly title: string;
  readonly label?: string;
  readonly isSnoozed: boolean;
}

/** Construit la clé composite d'instance distinguant les occurrences virtuelles d'une même série (`P1.1`). */
export function buildReminderOccurrenceKey(
  record: Pick<ReminderRecordInput, 'id' | 'originDate' | 'startLocal' | 'dueLocal'>
): string {
  const discriminator = record.originDate ?? record.startLocal ?? record.dueLocal ?? '';
  return `${record.id}|${discriminator}`;
}

/** Résultat déterministe de collecte des rappels échus et du prochain réveil unique. */
export interface CollectedRemindersResult {
  readonly dueNow: ReminderTriggerCandidate[];
  readonly nextTriggerAtMs: number | null;
}

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;

/** Vérifie si un enregistrement est éligible au déclenchement de rappels. */
export function isRecordEligibleForReminders(record: ReminderRecordInput): boolean {
  if (REMINDER_EXCLUDED_STATUSES.has(record.statusCode)) {
    return false;
  }
  if (record.deletedAt !== null) {
    return false;
  }
  if (record.trashedAtMs !== null) {
    return false;
  }
  if (record.archivedAtMs !== null) {
    return false;
  }
  return true;
}

/**
 * Résout la date/heure d'ancrage ISO d'un rappel :
 * - si `rule.kind === 'fixed'` : retourne `rule.fixedAtLocal ?? null` ;
 * - si `rule.anchor === 'due'` : retourne `record.dueLocal ?? null` ;
 * - si `rule.anchor === 'start'` : retourne `record.startLocal ?? null` ;
 * - par défaut (`rule.anchor` omis) : préfère `record.dueLocal`, sinon `record.startLocal`.
 */
export function resolveReminderAnchorIso(
  record: Pick<CanonicalRecord, 'startLocal' | 'dueLocal'>,
  rule: ReminderRule
): IsoLocalDateTime | IsoDateOnly | null {
  if (rule.kind === 'fixed') {
    return rule.fixedAtLocal ?? null;
  }
  if (rule.anchor === 'due') {
    return record.dueLocal ?? null;
  }
  if (rule.anchor === 'start') {
    return record.startLocal ?? null;
  }
  return record.dueLocal ?? record.startLocal ?? null;
}

function resolveRecordTimeZone(
  record: Pick<CanonicalRecord, 'startTz'>,
  options?: ReminderComputeOptions
): IanaTimeZone | null {
  if (record.startTz !== null && record.startTz.trim() !== '') {
    return record.startTz;
  }
  const fallback = options?.fallbackTimeZone;
  if (fallback !== undefined && fallback !== null && fallback.trim() !== '') {
    return fallback;
  }
  return null;
}

function applyRelativeOffsetUtcMs(
  anchorIso: IsoLocalDateTime | IsoDateOnly,
  rule: ReminderRule,
  timeZone: IanaTimeZone | null,
  defaultDateOnlyTime: string
): number | null {
  const rawValue = rule.value ?? 0;
  if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) {
    return null;
  }
  const offset = Math.trunc(rawValue);
  const unit = rule.unit ?? 'minute';

  if (unit === 'minute' || unit === 'hour') {
    const anchorUtcMs = localIsoToUtcMs(anchorIso, timeZone, defaultDateOnlyTime);
    if (anchorUtcMs === null) return null;
    const stepMs = unit === 'minute' ? MS_PER_MINUTE : MS_PER_HOUR;
    const triggerMs = anchorUtcMs + offset * stepMs;
    return Number.isFinite(triggerMs) ? triggerMs : null;
  }

  if (unit === 'day' || unit === 'week') {
    const deltaDays = unit === 'week' ? offset * 7 : offset;
    const shiftedIso = addCalendarDays(anchorIso, deltaDays);
    if (shiftedIso === null) return null;
    return localIsoToUtcMs(shiftedIso, timeZone, defaultDateOnlyTime);
  }

  if (unit === 'month') {
    const shiftedIso = addCalendarMonths(anchorIso, offset);
    if (shiftedIso === null) return null;
    return localIsoToUtcMs(shiftedIso, timeZone, defaultDateOnlyTime);
  }

  return null;
}

/**
 * Calcule l'horodatage UTC exact (ms) de déclenchement d'une règle de rappel.
 * Retourne `null` si l'enregistrement est exclu, si la règle est acquittée (`dismissedAtMs`),
 * si l'ancre est absente ou si les paramètres temporels sont invalides.
 */
export function computeReminderTriggerUtcMs(
  record: ReminderRecordInput,
  rule: ReminderRule,
  options?: ReminderComputeOptions
): number | null {
  if (!isRecordEligibleForReminders(record)) {
    return null;
  }

  if (rule.dismissedAtMs !== null && rule.dismissedAtMs !== undefined) {
    return null;
  }

  if (typeof rule.snoozedUntilMs === 'number' && Number.isFinite(rule.snoozedUntilMs)) {
    return rule.snoozedUntilMs;
  }

  const timeZone = resolveRecordTimeZone(record, options);
  const defaultDateOnlyTime =
    options?.defaultDateOnlyTime ?? DEFAULT_DATE_ONLY_REMINDER_TIME;

  if (rule.kind === 'fixed') {
    if (!rule.fixedAtLocal) return null;
    return localIsoToUtcMs(rule.fixedAtLocal, timeZone, defaultDateOnlyTime);
  }

  if (rule.kind === 'relative') {
    const anchorIso = resolveReminderAnchorIso(record, rule);
    if (anchorIso === null) return null;
    if (parseIsoDateParts(anchorIso) === null) return null;
    return applyRelativeOffsetUtcMs(anchorIso, rule, timeZone, defaultDateOnlyTime);
  }

  return null;
}

function compareTriggerCandidates(
  left: ReminderTriggerCandidate,
  right: ReminderTriggerCandidate
): number {
  if (left.triggerAtMs !== right.triggerAtMs) {
    return left.triggerAtMs - right.triggerAtMs;
  }
  if (left.recordId !== right.recordId) {
    return left.recordId < right.recordId ? -1 : 1;
  }
  if (left.occurrenceKey !== right.occurrenceKey) {
    return left.occurrenceKey < right.occurrenceKey ? -1 : 1;
  }
  if (left.ruleId !== right.ruleId) {
    return left.ruleId < right.ruleId ? -1 : 1;
  }
  return 0;
}

/**
 * Collecte tous les rappels échus (`triggerAtMs <= nowMs`) triés de manière déterministe
 * par `(triggerAtMs, recordId, ruleId)` ainsi que le prochain horodatage futur unique
 * (`nextTriggerAtMs`) destiné au `setTimeout` unique de `reminderScheduler.ts`.
 */
export function collectDueAndUpcomingReminders(
  records: readonly ReminderRecordInput[],
  nowMs: number,
  options?: ReminderComputeOptions
): CollectedRemindersResult {
  if (!Number.isFinite(nowMs) || records.length === 0) {
    return {
      dueNow: [],
      nextTriggerAtMs: null,
    };
  }

  const dueNow: ReminderTriggerCandidate[] = [];
  let nextTriggerAtMs: number | null = null;

  for (const record of records) {
    if (!isRecordEligibleForReminders(record)) continue;
    if (!Array.isArray(record.reminders) || record.reminders.length === 0) continue;

    for (const rule of record.reminders) {
      const triggerAtMs = computeReminderTriggerUtcMs(record, rule, options);
      if (triggerAtMs === null) continue;

      if (triggerAtMs <= nowMs) {
        const isSnoozed =
          typeof rule.snoozedUntilMs === 'number' && Number.isFinite(rule.snoozedUntilMs);
        const anchorIso = resolveReminderAnchorIso(record, rule);
        dueNow.push({
          recordId: record.id,
          occurrenceKey: buildReminderOccurrenceKey(record),
          ...(record.originDate !== undefined ? { originDate: record.originDate } : {}),
          ownerCarnetId: record.ownerCarnetId,
          ruleId: rule.id,
          triggerAtMs,
          anchorIso,
          title: record.title,
          ...(rule.label !== undefined ? { label: rule.label } : {}),
          isSnoozed,
        });
      } else if (nextTriggerAtMs === null || triggerAtMs < nextTriggerAtMs) {
        nextTriggerAtMs = triggerAtMs;
      }
    }
  }

  dueNow.sort(compareTriggerCandidates);
  return {
    dueNow,
    nextTriggerAtMs,
  };
}
