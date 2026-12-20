/**
 * @file src/compute/dateTimeMath.ts
 * @description Moteur pur et déterministe de calculs calendaires et fuseaux horaires
 *   résistants aux transitions DST (`I.6`, zéro DOM, zéro dépendance externe).
 *   S'appuie exclusivement sur l'arithmétique UTC et `Intl.DateTimeFormat` natif.
 */

import type {
  IanaTimeZone,
  IsoDateOnly,
  IsoLocalDateTime,
} from '../contracts/core.ts';

/** Décomposition stricte d'une date ou date-heure locale ISO. */
export interface ParsedIsoDateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly isDateOnly: boolean;
  readonly hasSeconds: boolean;
}

/** Décalage à appliquer sur une date ou date-heure murale locale. */
export interface ShiftLocalIsoDelta {
  readonly deltaDays?: number;
  readonly deltaMs?: number;
}

const ISO_LOCAL_REGEX = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/;
const TIME_OF_DAY_REGEX = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;
const MAX_CACHED_TZ_FORMATTERS = 64;
const DAYS_PER_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

const tzFormatterCache = new Map<string, Intl.DateTimeFormat | null>();

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function pad4(value: number): string {
  return String(value).padStart(4, '0');
}

/** Indique si `year` est une année bissextile du calendrier grégorien. */
export function isLeapYear(year: number): boolean {
  if (!Number.isInteger(year)) return false;
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Retourne le nombre de jours du mois `month1` (`1..12`) pour l'année `year`. */
export function daysInMonth(year: number, month1: number): number {
  if (!Number.isInteger(year) || !Number.isInteger(month1)) return 0;
  if (month1 < 1 || month1 > 12) return 0;
  if (month1 === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  return DAYS_PER_MONTH[month1];
}

/** Formate des composantes de date/heure locales en chaîne ISO exacte. */
export function formatIsoDateParts(parts: ParsedIsoDateParts): string {
  const datePart = `${pad4(parts.year)}-${pad2(parts.month)}-${pad2(parts.day)}`;
  if (parts.isDateOnly) {
    return datePart;
  }
  const hmPart = `${pad2(parts.hour)}:${pad2(parts.minute)}`;
  if (parts.hasSeconds) {
    return `${datePart}T${hmPart}:${pad2(parts.second)}`;
  }
  return `${datePart}T${hmPart}`;
}

/**
 * Analyse et valide strictement `YYYY-MM-DD`, `YYYY-MM-DDTHH:mm` ou `YYYY-MM-DDTHH:mm:ss`.
 * Rejette les dates impossibles (`2026-02-30`, `2026-13-01`, mois `00`, heures `>= 24`).
 */
export function parseIsoDateParts(iso: string): ParsedIsoDateParts | null {
  if (typeof iso !== 'string') return null;
  const match = ISO_LOCAL_REGEX.exec(iso);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const maxDay = daysInMonth(year, month);
  if (maxDay === 0 || day < 1 || day > maxDay) {
    return null;
  }

  const isDateOnly = match[4] === undefined;
  if (isDateOnly) {
    return {
      year,
      month,
      day,
      hour: 0,
      minute: 0,
      second: 0,
      isDateOnly: true,
      hasSeconds: false,
    };
  }

  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const hasSeconds = match[6] !== undefined;
  const second = hasSeconds ? Number(match[6]) : 0;

  if (hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    isDateOnly: false,
    hasSeconds,
  };
}

/**
 * Ajoute `deltaDays` jours calendaires en arithmétique UTC pure (sans dérive DST).
 * Préserve le format `YYYY-MM-DD` ou l'heure murale `HH:mm[:ss]` si présente.
 */
export function addCalendarDays(
  isoDate: IsoDateOnly | IsoLocalDateTime | string,
  deltaDays: number
): string | null {
  if (!Number.isFinite(deltaDays)) return null;
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return null;

  const shifted = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day + Math.trunc(deltaDays))
  );
  const nextYear = shifted.getUTCFullYear();
  if (!Number.isFinite(nextYear) || nextYear < 0 || nextYear > 9999) {
    return null;
  }

  return formatIsoDateParts({
    year: nextYear,
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
    isDateOnly: parts.isDateOnly,
    hasSeconds: parts.hasSeconds,
  });
}

/**
 * Ajoute `deltaMonths` mois calendaires avec bornage propre de fin de mois
 * (`2026-01-31 + 1 mois === '2026-02-28'`, `2028-01-31 + 1 mois === '2028-02-29'`).
 * Préserve le format `YYYY-MM-DD` ou l'heure murale `HH:mm[:ss]` si présente.
 */
export function addCalendarMonths(
  isoDate: IsoDateOnly | IsoLocalDateTime | string,
  deltaMonths: number
): string | null {
  if (!Number.isFinite(deltaMonths)) return null;
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return null;

  const totalMonths = parts.year * 12 + (parts.month - 1) + Math.trunc(deltaMonths);
  const targetYear = Math.floor(totalMonths / 12);
  if (targetYear < 0 || targetYear > 9999) {
    return null;
  }

  const targetMonth = totalMonths - targetYear * 12 + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const targetDay = Math.min(parts.day, maxDay);

  return formatIsoDateParts({
    year: targetYear,
    month: targetMonth,
    day: targetDay,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
    isDateOnly: parts.isDateOnly,
    hasSeconds: parts.hasSeconds,
  });
}

function shiftParsedByMs(parts: ParsedIsoDateParts, deltaMs: number): string | null {
  if (!Number.isFinite(deltaMs)) return null;
  const baseMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  const targetMs = baseMs + Math.trunc(deltaMs);
  if (!Number.isFinite(targetMs)) return null;

  const dt = new Date(targetMs);
  const year = dt.getUTCFullYear();
  if (!Number.isFinite(year) || year < 0 || year > 9999) {
    return null;
  }

  return formatIsoDateParts({
    year,
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
    hour: parts.isDateOnly ? 0 : dt.getUTCHours(),
    minute: parts.isDateOnly ? 0 : dt.getUTCMinutes(),
    second: parts.isDateOnly ? 0 : dt.getUTCSeconds(),
    isDateOnly: parts.isDateOnly,
    hasSeconds: parts.hasSeconds,
  });
}

/**
 * Décale une date/heure locale ISO :
 * - si `deltaDays` est fourni : décale la composante date via `addCalendarDays`
 *   en conservant exactement l'heure murale `HH:mm[:ss]` (insensible aux transitions DST) ;
 * - si seul `deltaMs` est fourni (rétrocompatibilité) : décale proprement sans `Invalid Date`.
 */
export function shiftLocalIso(
  iso: string | null,
  delta: ShiftLocalIsoDelta
): string | null {
  if (iso === null || typeof iso !== 'string') return null;
  const initialParts = parseIsoDateParts(iso);
  if (!initialParts) return null;

  let current: string = iso;
  if (delta.deltaDays !== undefined) {
    if (!Number.isFinite(delta.deltaDays)) return null;
    const shiftedDate = addCalendarDays(current, delta.deltaDays);
    if (shiftedDate === null) return null;
    current = shiftedDate;
  }

  if (delta.deltaMs !== undefined) {
    if (!Number.isFinite(delta.deltaMs)) return null;
    if (delta.deltaMs === 0) return current;
    const currentParts = parseIsoDateParts(current);
    if (!currentParts) return null;
    return shiftParsedByMs(currentParts, delta.deltaMs);
  }

  return current;
}

function getTzFormatter(timeZone: string): Intl.DateTimeFormat | null {
  if (tzFormatterCache.has(timeZone)) {
    return tzFormatterCache.get(timeZone) ?? null;
  }

  let formatter: Intl.DateTimeFormat | null = null;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    formatter = null;
  }

  if (tzFormatterCache.size >= MAX_CACHED_TZ_FORMATTERS) {
    const oldestKey = tzFormatterCache.keys().next();
    if (!oldestKey.done) {
      tzFormatterCache.delete(oldestKey.value);
    }
  }
  tzFormatterCache.set(timeZone, formatter);
  return formatter;
}

/** Vérifie si un identifiant de fuseau horaire IANA est reconnu par le moteur `Intl`. */
export function isValidIanaTimeZone(timeZone: string): boolean {
  if (typeof timeZone !== 'string' || timeZone.trim() === '') return false;
  return getTzFormatter(timeZone) !== null;
}

function formatUtcAsWallMs(utcMs: number, formatter: Intl.DateTimeFormat): number | null {
  const parts = formatter.formatToParts(new Date(utcMs));
  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const part of parts) {
    if (part.type === 'year') year = Number(part.value);
    else if (part.type === 'month') month = Number(part.value);
    else if (part.type === 'day') day = Number(part.value);
    else if (part.type === 'hour') hour = Number(part.value);
    else if (part.type === 'minute') minute = Number(part.value);
    else if (part.type === 'second') second = Number(part.value);
  }

  const normalizedHour = hour === 24 ? 0 : hour;
  const wallMs = Date.UTC(year, month - 1, day, normalizedHour, minute, second);
  return Number.isFinite(wallMs) ? wallMs : null;
}

function parseTimeOfDay(raw: string): {
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
} | null {
  const match = TIME_OF_DAY_REGEX.exec(raw);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = match[3] !== undefined ? Number(match[3]) : 0;
  if (hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  return { hour, minute, second };
}

/**
 * Résout l'horodatage UTC exact (en millisecondes) d'une date ou date-heure locale
 * dans le fuseau IANA indiqué (`'UTC'` si `timeZone` est omis/nul).
 * - Pour `date_only` (`YYYY-MM-DD`), applique `defaultTimeOfDay` (`'00:00:00'` par défaut).
 * - Convergence itérative en `2` passes max gérant les transitions DST printemps/automne.
 * - Retourne `null` proprement sans exception si la date, l'heure ou le fuseau est invalide.
 */
export function localIsoToUtcMs(
  localIso: string | null,
  timeZone?: IanaTimeZone | null,
  defaultTimeOfDay: string = '00:00:00'
): number | null {
  if (localIso === null || typeof localIso !== 'string') return null;
  const parsed = parseIsoDateParts(localIso);
  if (!parsed) return null;

  let hour = parsed.hour;
  let minute = parsed.minute;
  let second = parsed.second;
  if (parsed.isDateOnly) {
    const fallback = parseTimeOfDay(defaultTimeOfDay);
    if (!fallback) return null;
    hour = fallback.hour;
    minute = fallback.minute;
    second = fallback.second;
  }

  const wallUtcMs = Date.UTC(parsed.year, parsed.month - 1, parsed.day, hour, minute, second);
  if (!Number.isFinite(wallUtcMs)) return null;

  if (timeZone === undefined || timeZone === null || timeZone.trim() === '') {
    return wallUtcMs;
  }
  if (timeZone === 'UTC' || timeZone === 'Etc/UTC') {
    return wallUtcMs;
  }

  const formatter = getTzFormatter(timeZone);
  if (!formatter) return null;

  const obs0 = formatUtcAsWallMs(wallUtcMs, formatter);
  if (obs0 === null) return null;
  const guess1 = wallUtcMs - (obs0 - wallUtcMs);

  const obs1 = formatUtcAsWallMs(guess1, formatter);
  if (obs1 === null) return null;
  if (obs1 === wallUtcMs) {
    return guess1;
  }

  const guess2 = wallUtcMs - (obs1 - guess1);
  const obs2 = formatUtcAsWallMs(guess2, formatter);
  if (obs2 === null) return null;
  if (obs2 === wallUtcMs) {
    return guess2;
  }

  // Transition DST de printemps (heure murale inexistante) : décalage vers l'heure valide suivante.
  if (obs2 > wallUtcMs) {
    return guess2;
  }
  if (obs1 > wallUtcMs) {
    return guess1;
  }
  return guess2 + (wallUtcMs - obs2);
}
