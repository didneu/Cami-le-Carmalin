/**
 * @file src/compute/primaryDateMath.ts
 * @description Source unique de vérité pure pour la « Date principale du Carnet »
 *   (`primaryDateField`, défaut `'start'`, zéro dépendance DOM, `<= 12 Ko`).
 *   Centralise normalisation, lecture, retard (`3.C1`), priorité effective,
 *   formatage d'affichage et ton sémantique (`1.A`).
 */

import type { IsoDateOnly, PriorityCode } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../contracts/workerQueries.ts';
import { localIsoToUtcMs, parseIsoDateParts } from './dateTimeMath.ts';

/** Champ date principal par défaut d'un Carnet. */
export const DEFAULT_PRIMARY_DATE_FIELD: RecurrenceAnchorKey = 'start';

/** Vue minimale d'une fiche compatible avec les calculs de Date principale. */
export type PrimaryDateRecordLike = Partial<
  Pick<
    CanonicalRecord,
    | 'startLocal'
    | 'startUtcMs'
    | 'startTz'
    | 'dueLocal'
    | 'dueUtcMs'
    | 'endLocal'
    | 'endUtcMs'
    | 'endTz'
    | 'timeMode'
    | 'facets'
    | 'statusCode'
    | 'priorityCode'
    | 'archivedAtMs'
    | 'trashedAtMs'
    | 'deletedAt'
  >
>;

/** Ton sémantique résolu pour le rendu de la Date principale (`1.A`). */
export type PrimaryDateTone =
  | 'supprime'
  | 'termine'
  | 'archivable'
  | 'virtual'
  | 'overdue'
  | 'prio:faible'
  | 'prio:normale'
  | 'prio:important'
  | 'prio:urgent'
  | 'prio:critique'
  | 'prio:super'
  | 'default';

/** Options de résolution du ton sémantique de Date principale. */
export interface ResolvePrimaryDateToneOptions {
  readonly nowMs: number;
  readonly todayIso?: IsoDateOnly;
  readonly isVirtual?: boolean;
  readonly prioritiesEnabled?: boolean;
}

/** Options d'évaluation de la promotion dynamique `Critique` (`Q14` / `C3-15`). */
export interface EffectivePriorityOptions {
  /** Si `false`, la promotion `Critique` est inopérante (brique `priorites` inactive). */
  readonly prioritiesEnabled?: boolean;
}

const VALID_PRIORITIES: ReadonlySet<string> = new Set<PriorityCode>([
  'faible',
  'normale',
  'important',
  'urgent',
  'critique',
  'super',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function pad4(value: number): string {
  return String(value).padStart(4, '0');
}

function formatDateOnly(year: number, month: number, day: number): IsoDateOnly {
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}`;
}

function trimNonEmpty(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractRawCustomDateString(raw: unknown): string | null {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (isPlainObject(raw)) {
    const candidate = raw.value ?? raw.date ?? raw.local;
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      return trimmed.length > 0 ? trimmed : null;
    }
  }
  return null;
}

/** Extrait la clé `<key>` d'une ancre personnalisée `'custom:<key>'`, ou `null`. */
export function parseCustomAnchorFieldKey(
  anchor?: RecurrenceAnchorKey | string | null
): string | null {
  if (typeof anchor !== 'string') return null;
  const trimmed = anchor.trim();
  if (!trimmed.startsWith('custom:')) return null;
  const key = trimmed.slice('custom:'.length).trim();
  return key.length > 0 ? key : null;
}

/** Lit défensivement la valeur date brute d'un champ personnalisé dans `record.facets`. */
export function readCustomAnchorRawValue(
  record: Pick<PrimaryDateRecordLike, 'facets'> | null | undefined,
  fieldKey: string
): string | null {
  if (!isPlainObject(record) || !isPlainObject(record.facets)) return null;
  const key = fieldKey.trim();
  if (!key) return null;
  const facets = record.facets as Record<string, unknown>;
  if (isPlainObject(facets.custom)) {
    const fromCustom = extractRawCustomDateString(facets.custom[key]);
    if (fromCustom) return fromCustom;
  }
  if (isPlainObject(facets.customFields)) {
    const fromCustomFields = extractRawCustomDateString(facets.customFields[key]);
    if (fromCustomFields) return fromCustomFields;
  }
  return extractRawCustomDateString(facets[key]);
}

/**
 * Retourne la date civile locale `YYYY-MM-DD` correspondant à `nowMs`
 * (source unique sans `toISOString().slice(0, 10)`).
 */
export function resolveLocalTodayIso(nowMs: number): IsoDateOnly {
  const date = new Date(Number.isFinite(nowMs) ? nowMs : Date.now());
  return formatDateOnly(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

function normalizeTodayIso(todayIso: IsoDateOnly | string | null | undefined, nowMs: number): IsoDateOnly {
  if (typeof todayIso === 'string') {
    const parts = parseIsoDateParts(todayIso.trim());
    if (parts) {
      return formatDateOnly(parts.year, parts.month, parts.day);
    }
  }
  return resolveLocalTodayIso(nowMs);
}

/**
 * Normalise une valeur brute vers un `RecurrenceAnchorKey` canonique
 * (`'start' | 'due' | 'end' | 'custom:<id>'`), avec fallback strict sur `'start'`.
 */
export function normalizePrimaryDateField(raw: unknown): RecurrenceAnchorKey {
  if (typeof raw !== 'string') {
    return DEFAULT_PRIMARY_DATE_FIELD;
  }
  const trimmed = raw.trim();
  if (trimmed === 'start' || trimmed === 'due' || trimmed === 'end') {
    return trimmed;
  }
  const customKey = parseCustomAnchorFieldKey(trimmed);
  if (customKey) {
    return `custom:${customKey}`;
  }
  return DEFAULT_PRIMARY_DATE_FIELD;
}

/**
 * Lit la chaîne date/heure ISO brute associée au champ `field` du Carnet,
 * sans repli silencieux vers un autre champ temporel.
 */
export function readRecordPrimaryDateIso(
  record: PrimaryDateRecordLike | null | undefined,
  field?: RecurrenceAnchorKey | string | null
): string | null {
  if (!isPlainObject(record)) return null;
  const normalized = normalizePrimaryDateField(field);
  const customKey = parseCustomAnchorFieldKey(normalized);
  if (customKey) {
    return readCustomAnchorRawValue(record, customKey);
  }
  if (normalized === 'due') {
    return trimNonEmpty(record.dueLocal);
  }
  if (normalized === 'end') {
    return trimNonEmpty(record.endLocal);
  }
  return trimNonEmpty(record.startLocal);
}

function readStoredUtcMs(
  record: PrimaryDateRecordLike,
  normalized: RecurrenceAnchorKey
): number | null {
  if (normalized === 'start') {
    return typeof record.startUtcMs === 'number' && Number.isFinite(record.startUtcMs)
      ? record.startUtcMs
      : null;
  }
  if (normalized === 'due') {
    return typeof record.dueUtcMs === 'number' && Number.isFinite(record.dueUtcMs)
      ? record.dueUtcMs
      : null;
  }
  if (normalized === 'end') {
    return typeof record.endUtcMs === 'number' && Number.isFinite(record.endUtcMs)
      ? record.endUtcMs
      : null;
  }
  return null;
}

function readFieldTimeZone(
  record: PrimaryDateRecordLike,
  normalized: RecurrenceAnchorKey
): string | null {
  if (normalized === 'end') {
    return trimNonEmpty(record.endTz) ?? trimNonEmpty(record.startTz);
  }
  return trimNonEmpty(record.startTz);
}

/**
 * Lit l'horodatage UTC en millisecondes du champ `field` du Carnet.
 * Utilise `*UtcMs` persisté s'il est disponible, puis `localIsoToUtcMs` en mode `'zoned'`,
 * sinon interprète les composantes murales locales sans décalage UTC implicite.
 */
export function readRecordPrimaryDateUtcMs(
  record: PrimaryDateRecordLike | null | undefined,
  field?: RecurrenceAnchorKey | string | null
): number | null {
  if (!isPlainObject(record)) return null;
  const normalized = normalizePrimaryDateField(field);
  const storedUtcMs = readStoredUtcMs(record, normalized);
  if (storedUtcMs !== null) {
    return storedUtcMs;
  }
  const iso = readRecordPrimaryDateIso(record, normalized);
  if (!iso) return null;
  const parts = parseIsoDateParts(iso);
  if (!parts) return null;

  if (record.timeMode === 'zoned') {
    const tz = readFieldTimeZone(record, normalized);
    if (tz) {
      return localIsoToUtcMs(iso, tz, '00:00:00');
    }
  }
  return new Date(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  ).getTime();
}

function isRecordActiveForOverdue(record: PrimaryDateRecordLike): boolean {
  if (
    record.statusCode === 'termine' ||
    record.statusCode === 'archivable' ||
    record.statusCode === 'supprime'
  ) {
    return false;
  }
  if (record.archivedAtMs !== null && record.archivedAtMs !== undefined) {
    return false;
  }
  if (record.deletedAt !== null && record.deletedAt !== undefined) {
    return false;
  }
  if (record.trashedAtMs !== null && record.trashedAtMs !== undefined) {
    return false;
  }
  return true;
}

/**
 * Détermine si la fiche est en retard sur la Date principale du Carnet (Socle pur, `Q14`).
 * Sert à colorer la Date principale pour tous les retards, indépendamment de la brique `priorites` :
 * - Ignore les fiches terminées, archivables, archivées ou supprimées/corbeille ;
 * - Date seule : comparaison civile locale `< todayIso` (résolue depuis `nowMs` si omise) ;
 * - Date horodatée : comparaison temporelle `< nowMs` (zéro `toISOString().slice(0, 10)`).
 */
export function isRecordOverdue(
  record: PrimaryDateRecordLike | null | undefined,
  field: RecurrenceAnchorKey | string | null | undefined,
  nowMs: number,
  todayIso?: IsoDateOnly
): boolean {
  if (!isPlainObject(record) || !isRecordActiveForOverdue(record)) {
    return false;
  }
  const normalized = normalizePrimaryDateField(field);
  const iso = readRecordPrimaryDateIso(record, normalized);
  if (!iso) return false;
  const parts = parseIsoDateParts(iso);
  if (!parts) return false;

  if (parts.isDateOnly) {
    const recordDateIso = formatDateOnly(parts.year, parts.month, parts.day);
    return recordDateIso < normalizeTodayIso(todayIso, nowMs);
  }

  if (!Number.isFinite(nowMs)) return false;
  const targetMs = readRecordPrimaryDateUtcMs(record, normalized);
  return targetMs !== null && targetMs < nowMs;
}

/** Alias rétrocompatible de `isRecordOverdue`. */
export function isRecordPrimaryDateOverdue(
  record: PrimaryDateRecordLike | null | undefined,
  field: RecurrenceAnchorKey | string | null | undefined,
  nowMs: number,
  todayIso?: IsoDateOnly
): boolean {
  return isRecordOverdue(record, field, nowMs, todayIso);
}

/**
 * Évalue la règle `Critique` dynamique alignée sur V1 (`Q14` / `C3-9`) :
 * - vrai uniquement si la fiche active a `priorityCode === 'urgent'` ET est en retard ;
 * - inopérant (`false`) lorsque `options.prioritiesEnabled === false` (`C3-15`).
 */
export function isRecordDynamicCritique(
  record: PrimaryDateRecordLike | null | undefined,
  field: RecurrenceAnchorKey | string | null | undefined,
  nowMs: number,
  todayIso?: IsoDateOnly,
  options?: EffectivePriorityOptions
): boolean {
  if (!isPlainObject(record)) return false;
  if (options?.prioritiesEnabled === false) return false;
  if (record.priorityCode !== 'urgent') return false;
  return isRecordOverdue(record, field, nowMs, todayIso);
}

/**
 * Priorité effective pour le badge du Carnet (`Q14` / `C3-9` / `C3-15`) :
 * - seul un élément actif `urgent` ET en retard est promu en `'critique'` ;
 * - les autres priorités (`faible`, `normale`, `important`, `super`, `critique`) restent inchangées ;
 * - si `options.prioritiesEnabled === false`, aucune promotion `Critique` n'est appliquée.
 */
export function resolveEffectivePriorityForCarnet(
  record: PrimaryDateRecordLike | null | undefined,
  field: RecurrenceAnchorKey | string | null | undefined,
  nowMs: number,
  todayIso?: IsoDateOnly,
  options?: EffectivePriorityOptions
): PriorityCode | null {
  if (!isPlainObject(record)) return null;
  const rawPriority = record.priorityCode ?? null;
  if (rawPriority === 'super' || rawPriority === 'critique') {
    return rawPriority;
  }
  if (isRecordDynamicCritique(record, field, nowMs, todayIso, options)) {
    return 'critique';
  }
  return rawPriority;
}

/**
 * Formate une date ISO locale en français : `JJ/MM/AAAA` ou `JJ/MM/AAAA HH:mm`.
 * Retourne `''` pour toute entrée absente ou invalide.
 */
export function formatPrimaryDateDisplay(iso: string | null | undefined): string {
  const trimmed = trimNonEmpty(iso);
  if (!trimmed) return '';
  const parts = parseIsoDateParts(trimmed);
  if (!parts) return '';
  const datePart = `${pad2(parts.day)}/${pad2(parts.month)}/${pad4(parts.year)}`;
  if (parts.isDateOnly) {
    return datePart;
  }
  return `${datePart} ${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

/**
 * Résout le ton sémantique de la Date principale selon la précédence validée (`1.A`) :
 * `supprime` > `termine` > `archivable`/archivé > `virtual` > `overdue` > priorité effective > `default`.
 */
export function resolvePrimaryDateTone(
  record: PrimaryDateRecordLike | null | undefined,
  field: RecurrenceAnchorKey | string | null | undefined,
  opts: ResolvePrimaryDateToneOptions
): PrimaryDateTone {
  if (!isPlainObject(record)) return 'default';

  if (
    record.statusCode === 'supprime' ||
    (record.deletedAt !== null && record.deletedAt !== undefined) ||
    (record.trashedAtMs !== null && record.trashedAtMs !== undefined)
  ) {
    return 'supprime';
  }
  if (record.statusCode === 'termine') {
    return 'termine';
  }
  if (
    record.statusCode === 'archivable' ||
    (record.archivedAtMs !== null && record.archivedAtMs !== undefined)
  ) {
    return 'archivable';
  }
  if (opts.isVirtual === true) {
    return 'virtual';
  }

  const normalized = normalizePrimaryDateField(field);
  if (isRecordOverdue(record, normalized, opts.nowMs, opts.todayIso)) {
    return 'overdue';
  }

  const effectivePriority = resolveEffectivePriorityForCarnet(
    record,
    normalized,
    opts.nowMs,
    opts.todayIso,
    { prioritiesEnabled: opts.prioritiesEnabled }
  );
  if (effectivePriority && VALID_PRIORITIES.has(effectivePriority)) {
    return `prio:${effectivePriority}`;
  }
  return 'default';
}
