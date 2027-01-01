/**
 * @file src/compute/businessDaysHolidays.ts
 * @description Calcul 100 % hors-ligne des jours fériés nationaux (`Q16` / `C4-13`)
 *   via l'algorithme grégorien de Pâques (Meeus/Jones/Butcher) et helper pur
 *   `isBusinessDay(ymd, config)` intégrant `nonWorkingDays`, `holidays` et `leaveDates`.
 *   Module Socle pur (zéro DOM, zéro réseau, zéro dépendance externe, `<= 15 Ko`).
 */

import type {
  BusinessDaysConfig,
  HolidayPresetCountryCode,
  IsoDateOnly,
} from '../contracts/core.ts';
import { addCalendarDays, parseIsoDateParts } from './dateTimeMath.ts';

/** Jours non ouvrés hebdomadaires ISO par défaut (`6 = samedi`, `7 = dimanche`). */
export const DEFAULT_NON_WORKING_ISO_WEEKDAYS: readonly number[] = Object.freeze([6, 7]);

/** Pays supportés pour le calcul hors-ligne des jours fériés nationaux (`Q16`). */
export const SUPPORTED_HOLIDAY_PRESET_COUNTRIES: readonly HolidayPresetCountryCode[] =
  Object.freeze(['FR', 'BE', 'CH', 'LU', 'CA-QC']);

const SUPPORTED_COUNTRY_SET: ReadonlySet<string> = new Set<string>(
  SUPPORTED_HOLIDAY_PRESET_COUNTRIES
);

/** Plage maximale d'années calculée en un appel (`B1`). */
const MAX_HOLIDAY_YEAR_SPAN = 50;
const MIN_GREGORIAN_YEAR = 1583;
const MAX_GREGORIAN_YEAR = 9999;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function pad4(value: number): string {
  return String(value).padStart(4, '0');
}

function formatYmd(year: number, month1: number, day: number): IsoDateOnly {
  return `${pad4(year)}-${pad2(month1)}-${pad2(day)}`;
}

function getIsoWeekdayFromParts(year: number, month1: number, day: number): number {
  const utcDay = new Date(Date.UTC(year, month1 - 1, day)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

function nthWeekdayOfMonth(
  year: number,
  month1: number,
  ordinal: number,
  isoWeekday: number
): IsoDateOnly {
  const firstWd = getIsoWeekdayFromParts(year, month1, 1);
  const firstMatch = 1 + ((isoWeekday - firstWd + 7) % 7);
  return formatYmd(year, month1, firstMatch + (ordinal - 1) * 7);
}

/** Vérifie si une chaîne correspond à un code pays supporté (`FR`, `BE`, `CH`, `LU`, `CA-QC`). */
export function isSupportedHolidayPresetCountry(
  raw: unknown
): raw is HolidayPresetCountryCode {
  return typeof raw === 'string' && SUPPORTED_COUNTRY_SET.has(raw.trim().toUpperCase());
}

/** Normalise un code pays de préréglage de fériés, ou retourne `null`. */
export function normalizeHolidayPresetCountry(
  raw: unknown
): HolidayPresetCountryCode | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toUpperCase();
  return SUPPORTED_COUNTRY_SET.has(normalized)
    ? (normalized as HolidayPresetCountryCode)
    : null;
}

/** Normalise une date ISO civile brute en `YYYY-MM-DD`, ou `null` si invalide. */
export function normalizeBusinessDateIso(raw: unknown): IsoDateOnly | null {
  if (typeof raw !== 'string') return null;
  const parts = parseIsoDateParts(raw.trim());
  if (!parts) return null;
  return formatYmd(parts.year, parts.month, parts.day);
}

/** Déduplique et trie une liste de dates civiles `YYYY-MM-DD` valides. */
export function normalizeBusinessDateList(raw: unknown): readonly IsoDateOnly[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<IsoDateOnly>();
  for (const item of raw) {
    const iso = normalizeBusinessDateIso(item);
    if (iso) set.add(iso);
  }
  return Array.from(set).sort();
}

/**
 * Calcule la date du dimanche de Pâques grégorien (`YYYY-MM-DD`)
 * via l'algorithme de Meeus/Jones/Butcher (100 % hors-ligne, exact `1583..9999`).
 */
export function computeEasterSundayIso(year: number): IsoDateOnly | null {
  if (!Number.isInteger(year) || year < MIN_GREGORIAN_YEAR || year > MAX_GREGORIAN_YEAR) {
    return null;
  }
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return formatYmd(year, month, day);
}

function addDaysStrict(baseIso: IsoDateOnly, deltaDays: number, target: Set<IsoDateOnly>): void {
  const shifted = addCalendarDays(baseIso, deltaDays);
  if (shifted) target.add(shifted);
}

function computeQuebecPatriotesMonday(year: number): IsoDateOnly | null {
  const may24 = formatYmd(year, 5, 24);
  const wd24 = getIsoWeekdayFromParts(year, 5, 24);
  return addCalendarDays(may24, -(wd24 - 1));
}

/**
 * Calcule les jours fériés nationaux pour une année civile et un pays donnés (`Q16`).
 * Retourne un tableau `YYYY-MM-DD[]` dédupliqué et trié en ordre chronologique.
 */
export function computeNationalHolidaysForYear(
  country: HolidayPresetCountryCode,
  year: number
): readonly IsoDateOnly[] {
  const normalizedCountry = normalizeHolidayPresetCountry(country);
  if (!normalizedCountry) return [];
  const easterIso = computeEasterSundayIso(year);
  if (!easterIso) return [];

  const dates = new Set<IsoDateOnly>();
  dates.add(formatYmd(year, 1, 1));
  dates.add(formatYmd(year, 12, 25));

  if (normalizedCountry === 'FR') {
    addDaysStrict(easterIso, 1, dates); // Lundi de Pâques
    dates.add(formatYmd(year, 5, 1)); // Fête du Travail
    dates.add(formatYmd(year, 5, 8)); // Victoire 1945
    addDaysStrict(easterIso, 39, dates); // Ascension
    addDaysStrict(easterIso, 50, dates); // Lundi de Pentecôte
    dates.add(formatYmd(year, 7, 14)); // Fête nationale
    dates.add(formatYmd(year, 8, 15)); // Assomption
    dates.add(formatYmd(year, 11, 1)); // Toussaint
    dates.add(formatYmd(year, 11, 11)); // Armistice 1918
  } else if (normalizedCountry === 'BE') {
    addDaysStrict(easterIso, 1, dates); // Lundi de Pâques
    dates.add(formatYmd(year, 5, 1)); // Fête du Travail
    addDaysStrict(easterIso, 39, dates); // Ascension
    addDaysStrict(easterIso, 50, dates); // Lundi de Pentecôte
    dates.add(formatYmd(year, 7, 21)); // Fête nationale belge
    dates.add(formatYmd(year, 8, 15)); // Assomption
    dates.add(formatYmd(year, 11, 1)); // Toussaint
    dates.add(formatYmd(year, 11, 11)); // Armistice
  } else if (normalizedCountry === 'CH') {
    addDaysStrict(easterIso, -2, dates); // Vendredi saint
    addDaysStrict(easterIso, 1, dates); // Lundi de Pâques
    addDaysStrict(easterIso, 39, dates); // Ascension
    addDaysStrict(easterIso, 50, dates); // Lundi de Pentecôte
    dates.add(formatYmd(year, 8, 1)); // Fête nationale suisse
    dates.add(formatYmd(year, 12, 26)); // Saint-Étienne
  } else if (normalizedCountry === 'LU') {
    addDaysStrict(easterIso, 1, dates); // Lundi de Pâques
    dates.add(formatYmd(year, 5, 1)); // Fête du Travail
    dates.add(formatYmd(year, 5, 9)); // Journée de l'Europe
    addDaysStrict(easterIso, 39, dates); // Ascension
    addDaysStrict(easterIso, 50, dates); // Lundi de Pentecôte
    dates.add(formatYmd(year, 6, 23)); // Fête nationale
    dates.add(formatYmd(year, 8, 15)); // Assomption
    dates.add(formatYmd(year, 11, 1)); // Toussaint
    dates.add(formatYmd(year, 12, 26)); // Saint-Étienne
  } else if (normalizedCountry === 'CA-QC') {
    // Au Québec (CNESST), le lundi de Pâques est retenu dans le calendrier francophone standard.
    addDaysStrict(easterIso, 1, dates);
    const patriotes = computeQuebecPatriotesMonday(year);
    if (patriotes) dates.add(patriotes); // Journée nationale des patriotes
    dates.add(formatYmd(year, 6, 24)); // Fête nationale du Québec
    dates.add(formatYmd(year, 7, 1)); // Fête du Canada
    dates.add(nthWeekdayOfMonth(year, 9, 1, 1)); // Fête du Travail (1er lundi sept.)
    dates.add(nthWeekdayOfMonth(year, 10, 2, 1)); // Action de grâce (2e lundi oct.)
  }

  return Array.from(dates).sort();
}

/**
 * Calcule les jours fériés nationaux sur une plage d'années bornée (`<= 50` ans, `B1`).
 * Retourne un tableau `YYYY-MM-DD[]` dédupliqué et trié.
 */
export function computeNationalHolidaysForYears(
  country: HolidayPresetCountryCode,
  startYear: number,
  endYear: number
): readonly IsoDateOnly[] {
  if (!Number.isInteger(startYear) || !Number.isInteger(endYear) || endYear < startYear) {
    return [];
  }
  const cappedEnd = Math.min(endYear, startYear + MAX_HOLIDAY_YEAR_SPAN - 1);
  const dates = new Set<IsoDateOnly>();
  for (let year = startYear; year <= cappedEnd; year += 1) {
    for (const iso of computeNationalHolidaysForYear(country, year)) {
      dates.add(iso);
    }
  }
  return Array.from(dates).sort();
}

/**
 * Détermine si une date civile `YYYY-MM-DD` est un jour ouvré selon `BusinessDaysConfig`
 * en intégrant : `nonWorkingDays` (défaut `[6, 7]`), `holidays` ET `leaveDates` (`Q16` / `C4-13`).
 * Retourne `false` si `ymd` est invalide, `true` si la règle est absente ou désactivée.
 */
export function isBusinessDay(
  ymd: IsoDateOnly | string,
  config?: BusinessDaysConfig | null
): boolean {
  const parts = typeof ymd === 'string' ? parseIsoDateParts(ymd.trim()) : null;
  if (!parts) return false;
  if (!config || config.enabled === false) return true;

  const normalized = formatYmd(parts.year, parts.month, parts.day);
  const nonWorking =
    config.nonWorkingDays !== undefined
      ? config.nonWorkingDays
      : DEFAULT_NON_WORKING_ISO_WEEKDAYS;
  const isoWeekday = getIsoWeekdayFromParts(parts.year, parts.month, parts.day);
  if (nonWorking.includes(isoWeekday)) {
    return false;
  }

  if (Array.isArray(config.holidays)) {
    for (const h of config.holidays) {
      if (normalizeBusinessDateIso(h) === normalized) {
        return false;
      }
    }
  }

  if (Array.isArray(config.leaveDates)) {
    for (const l of config.leaveDates) {
      if (normalizeBusinessDateIso(l) === normalized) {
        return false;
      }
    }
  }

  return true;
}

/** Version optimisée sans réallocation pour boucles de calcul déjà résolues en `Set`. */
export function isBusinessDayFromSets(
  ymd: IsoDateOnly | string,
  enabled: boolean,
  nonWorkingWeekdays: ReadonlySet<number>,
  holidays: ReadonlySet<IsoDateOnly>,
  leaveDates: ReadonlySet<IsoDateOnly>
): boolean {
  const parts = typeof ymd === 'string' ? parseIsoDateParts(ymd.trim()) : null;
  if (!parts) return false;
  if (!enabled) return true;
  const normalized = formatYmd(parts.year, parts.month, parts.day);
  if (holidays.has(normalized) || leaveDates.has(normalized)) {
    return false;
  }
  const isoWeekday = getIsoWeekdayFromParts(parts.year, parts.month, parts.day);
  return !nonWorkingWeekdays.has(isoWeekday);
}
