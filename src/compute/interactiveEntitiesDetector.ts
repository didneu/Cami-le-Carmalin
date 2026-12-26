/**
 * @file src/compute/interactiveEntitiesDetector.ts
 * @description Détecteur pur sans DOM (<= 18 Ko) d'entités interactives en 2 couches
 *   linéaires anti-ReDoS (<= 8 000 car.) pour les 6 langues (fr/en/nl/de/es/it) :
 *   - allowlist stricte d'URI (http/https/mailto/tel/sms/geo) ;
 *   - exclusions anti-faux-positifs (devises, %, dates, IBAN, SIRET/SIREN, TVA) ;
 *   - construction d'URI cartographiques et garde Fail-Closed `isVaultScoped`.
 */

import type { SupportedLocale } from '../contracts/core.ts';
import type {
  DetectedInteractiveEntity,
  InteractiveEntityKind,
  MapProviderId,
} from '../contracts/shareAndEntities.ts';

export const ALLOWED_ACTION_SCHEMES: ReadonlySet<string> = new Set([
  'http:',
  'https:',
  'mailto:',
  'tel:',
  'sms:',
  'geo:',
]);

export const MAX_ENTITY_SCAN_LENGTH = 8_000;
export const MAX_DETECTED_ENTITIES = 100;

export interface SafeUriOptions {
  readonly isVaultScoped?: boolean;
}

export interface DetectInteractiveEntitiesOptions {
  readonly isVaultScoped?: boolean;
  readonly enabled?: boolean;
  readonly mapProvider?: MapProviderId;
  readonly locale?: SupportedLocale;
  readonly maxLength?: number;
}

interface TextSpan {
  readonly start: number;
  readonly end: number;
}

interface CandidateEntity extends DetectedInteractiveEntity {
  readonly priority: number;
}

const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const SCHEME_PREFIX_RE = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const TRAILING_PUNCT_RE = /[.,;:!?)\]}>"']+$/;
const INVALID_PREFIX_KEYWORD_RE = /\b(?:IBAN|SIRET|SIREN|TVA|VAT|BTW|IVA|MWST|UST|BIC|SWIFT)\s*[:#]?\s*$/i;
const CURRENCY_BEFORE_RE = /(?:[€$£]|\bCHF|\bEUR|\bUSD|\bGBP)\s*$/i;
const CURRENCY_OR_PCT_AFTER_RE = /^\s*(?:[€$£%]|\bCHF|\bEUR|\bUSD|\bGBP)\b/i;

const PRIORITY_BY_KIND: Record<InteractiveEntityKind, number> = {
  url: 4,
  email: 3,
  address: 2,
  phone: 1,
};

const EXCLUSION_REGEXES: readonly RegExp[] = [
  // IBAN explicite ou standard (16 à 34 caractères, code pays majuscule)
  /\bIBAN\b[:\s]*[A-Z0-9][A-Z0-9 \-]{11,40}\b/gi,
  /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,4})?\b/g,
  // SIRET / SIREN explicite ou SIRET 14 chiffres nu/groupé
  /\b(?:SIRET|SIREN)\b[:\s]*\d[\d .\-]{7,20}\d/gi,
  /\b\d{3} \d{3} \d{3} \d{5}\b/g,
  /\b\d{14}\b/g,
  // TVA / VAT / BTW / MwSt / USt / IVA explicite
  /\b(?:TVA|VAT|BTW|MwSt|USt|IVA)\b[:\s]*[A-Z]{0,2}[0-9A-Z .\-]{6,18}/gi,
  // Montants monétaires (€, $, £, CHF, EUR, USD, GBP)
  /[€$£]\s?\d[\d \u00A0.,]{0,18}\d?/g,
  /\b(?:CHF|EUR|USD|GBP)\s?\d[\d \u00A0.,']{0,18}\d?/gi,
  /\d[\d \u00A0.,]{0,18}\s?(?:[€$£]|CHF\b|EUR\b|USD\b|GBP\b)/gi,
  // Pourcentages
  /\d[\d.,]{0,8}\s?%/g,
  // Dates ISO, numériques locales (anti-collision 01.42.68.53.00) et heures
  /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?\b/g,
  /(?<![\d./\-])(?:0?[1-9]|[12]\d|3[01])[/.\-](?:0?[1-9]|1[0-2])[/.\-]\d{2,4}(?![\d./\-])/g,
  /\b\d{1,2}[:hH]\d{2}(?::\d{2})?\b/g,
];

const EU_VAT_BARE_RE = new RegExp(
  '\\b(?:' +
    'FR[ ]?[0-9A-Z]{2}[ ]?\\d{3}[ ]?\\d{3}[ ]?\\d{3}|' +
    'BE[ ]?0\\d{3}[ .]?\\d{3}[ .]?\\d{3}|' +
    'NL[ ]?\\d{9}B\\d{2}|' +
    'DE[ ]?\\d{9}|' +
    'IT[ ]?\\d{11}|' +
    'ES[ ]?[0-9A-Z]\\d{7}[0-9A-Z]|' +
    'GB[ ]?(?:\\d{9}|\\d{12})|' +
    'LU[ ]?\\d{8}|' +
    'CHE[- ]?\\d{3}[ .]?\\d{3}[ .]?\\d{3}' +
    ')\\b',
  'g',
);

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]{3,300}/gi;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}\b/g;

interface AddressRule {
  readonly locale: SupportedLocale;
  readonly regex: RegExp;
}

interface PhoneRule {
  readonly locale?: SupportedLocale;
  readonly regex: RegExp;
  readonly minDigits: number;
  readonly maxDigits: number;
}

const FR_ADDR_TYPES =
  'rue|avenue|av\\.?|boulevard|bd\\.?|place|allée|allee|' +
  'impasse|chemin|route|cours|quai|square|passage|résidence|residence';

const EN_ADDR_TYPES =
  'street|st\\.?|avenue|ave\\.?|road|rd\\.?|boulevard|blvd\\.?|' +
  'lane|ln\\.?|drive|dr\\.?|parkway|pkwy\\.?|way|square|sq\\.?|place|pl\\.?|court|ct\\.?|close|gardens';

// Motifs d'adresses linéaires (zéro quantificateur imbriqué) pour les 6 langues.
const ADDRESS_RULES: readonly AddressRule[] = [
  {
    locale: 'fr',
    regex: new RegExp(
      "(?<![\\p{L}\\d])\\d{1,5}(?:[ ]?(?:bis|ter|quater))?[ ]+" +
        `(?:${FR_ADDR_TYPES})[ ]+[\\p{L}'’.\\- ]{2,45}` +
        "(?:,?[ ]+\\d{5}[ ]+[\\p{L}'’\\-]{2,25}(?:[ ][\\p{L}'’\\-]{2,20}){0,2})?",
      'giu',
    ),
  },
  {
    locale: 'en',
    regex: new RegExp(
      "(?<![\\p{L}\\d])\\d{1,5}[A-Za-z]?[ ]+[\\p{L}'’.\\- ]{2,35}[ ]+" +
        `(?:${EN_ADDR_TYPES})` +
        "(?:,[ ]+[\\p{L}'’\\-]{2,25}(?:[ ][\\p{L}'’\\-]{2,20}(?![\\p{L}\\d])){0,2}" +
        '(?:,?[ ]+(?:[A-Z]{2}[ ]+\\d{5}(?:-\\d{4})?|[A-Z]{1,2}\\d[A-Z\\d]?[ ]+\\d[A-Z]{2}))?)?',
      'giu',
    ),
  },
  {
    locale: 'nl',
    regex: new RegExp(
      "(?<![\\p{L}\\d])[\\p{L}'’\\-]{2,28}" +
        '(?:straat|laan|gracht|dreef|kade|singel|steeg|baan|plein)[ ]+\\d{1,5}[A-Za-z]?' +
        "(?:,?[ ]+\\d{4}(?:[ ]?[A-Z]{2})?[ ]+[\\p{L}'’\\-]{2,25})?",
      'giu',
    ),
  },
  {
    locale: 'de',
    regex: new RegExp(
      "(?<![\\p{L}\\d])[\\p{L}'’\\-]{2,28}" +
        '(?:straße|strasse|str\\.?|platz|allee|gasse|ring|damm|ufer|steig|chaussee|weg)[ ]+\\d{1,5}[A-Za-z]?' +
        "(?:,?[ ]+\\d{5}[ ]+[\\p{L}'’\\-]{2,25})?",
      'giu',
    ),
  },
  {
    locale: 'es',
    regex: new RegExp(
      '(?<![\\p{L}\\d])(?:calle|c\\/|avenida|avda\\.?|plaza|pza\\.?|paseo|ps\\.?|' +
        "ronda|camino|carretera|ctra\\.?|travesía|travesia|glorieta)[ ]+[\\p{L}'’.\\- ]{2,42}" +
        "[ ]+(?:n[º°o]\\.?[ ]?)?\\d{1,5}[A-Za-z]?(?:,?[ ]+\\d{5}[ ]+[\\p{L}'’\\-]{2,25})?",
      'giu',
    ),
  },
  {
    locale: 'it',
    regex: new RegExp(
      '(?<![\\p{L}\\d])(?:via|viale|v\\.le|piazza|p\\.zza|piazzale|corso|c\\.so|' +
        "largo|vicolo|strada|lungotevere|contrada)[ ]+[\\p{L}'’.\\- ]{2,42}" +
        "[ ]+(?:n\\.?[ ]?)?\\d{1,5}[A-Za-z]?(?:,?[ ]+\\d{5}[ ]+[\\p{L}'’\\-]{2,25})?",
      'giu',
    ),
  },
];

// Motifs de téléphones linéaires : E.164/international + nationaux des 6 langues.
const PHONE_RULES: readonly PhoneRule[] = [
  // E.164 / international (+33..., +1..., +32..., +49..., +34..., +39..., +44...)
  { regex: /\+[1-9][0-9 .\-()]{6,20}[0-9]/g, minDigits: 8, maxDigits: 15 },
  // FR : 06 12 34 56 78 / 01.42.68.53.00 / 0142685300
  { locale: 'fr', regex: /0[1-9](?:[ .\-]\d{2}){4}|0[1-9]\d{8}/g, minDigits: 10, maxDigits: 10 },
  // EN (US/CA) : (415) 555-0199 / 212-555-0143
  { locale: 'en', regex: /(?:\(\d{3}\)[ .\-]?|\d{3}[.\- ])\d{3}[.\- ]\d{4}/g, minDigits: 10, maxDigits: 10 },
  // EN (UK) : 020 7946 0958 / 07700 900123
  { locale: 'en', regex: /0(?:2\d|1\d{2,3}|7\d{3})[ .\-]\d{3,4}[ .\-]?\d{3,4}/g, minDigits: 10, maxDigits: 11 },
  // NL : 06 12345678 / 020 123 4567 / 030-2345678
  {
    locale: 'nl',
    regex: /0(?:6[ .\-]?\d{8}|[1-57-9]\d[ .\-]\d{3}[ .\-]\d{4}|[1-57-9]\d{2}[ .\-]\d{3}[ .\-]\d{3}|[1-57-9]\d[ .\-]\d{7})/g,
    minDigits: 10,
    maxDigits: 10,
  },
  // DE : 030 1234567 / 0171 1234567 / 089 / 12345678
  { locale: 'de', regex: /0[1-9]\d{1,4}[ /\-.]\d{3,8}(?:[ .\-]\d{1,4})?/g, minDigits: 8, maxDigits: 13 },
  // ES : 612 345 678 / 91 234 56 78 / 912345678
  {
    locale: 'es',
    regex: /[6789]\d{2}[ .\-]\d{3}[ .\-]\d{3}|[6789]\d[ .\-]\d{3}[ .\-]\d{2}[ .\-]\d{2}|[6789]\d{8}/g,
    minDigits: 9,
    maxDigits: 9,
  },
  // IT : 06 12345678 / 02 1234 5678 / 347 123 4567
  {
    locale: 'it',
    regex: /(?:0\d{1,3}[ .\-]\d{5,8}|3\d{2}[ .\-]\d{3}[ .\-]\d{4}|3\d{2}[ .\-]\d{6,7})/g,
    minDigits: 9,
    maxDigits: 11,
  },
];

const TRAILING_ADDRESS_STOP_RE = /[ ]+(?:et|ou|pour|avec|tél|tel|appel|mail|email|and|or|call|at|en|met|und|oder|y|con|di)\s*$/i;

function isAlnumChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return /[\p{L}\d]/u.test(ch);
}

function countDigits(value: string): number {
  let count = 0;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code >= 48 && code <= 57) count += 1;
  }
  return count;
}

function overlapsAny(span: TextSpan, ranges: readonly TextSpan[]): boolean {
  for (const r of ranges) {
    if (span.start < r.end && span.end > r.start) return true;
  }
  return false;
}

/** Valide strictement une URI d'action selon l'allowlist et la garde `isVaultScoped`. */
export function validateSafeActionUri(
  rawUri: string,
  options?: SafeUriOptions,
): string | null {
  if (options?.isVaultScoped === true) return null;
  if (typeof rawUri !== 'string') return null;

  const trimmed = rawUri.trim();
  if (!trimmed || trimmed.length > 2_048) return null;
  if (CONTROL_CHAR_RE.test(trimmed)) return null;

  const schemeMatch = SCHEME_PREFIX_RE.exec(trimmed);
  if (!schemeMatch) return null;

  const scheme = schemeMatch[0].toLowerCase();
  if (!ALLOWED_ACTION_SCHEMES.has(scheme)) return null;

  if (scheme === 'http:' || scheme === 'https:') {
    if (trimmed.includes('\\') || /\s/.test(trimmed)) return null;
    try {
      const parsed = new URL(trimmed);
      if (!ALLOWED_ACTION_SCHEMES.has(parsed.protocol.toLowerCase())) return null;
      if (!parsed.hostname) return null;
      return parsed.href;
    } catch {
      return null;
    }
  }

  const body = trimmed.slice(scheme.length).trim();
  if (!body) return null;
  return `${scheme}${body}`;
}

/** Construit une URI HTTPS de carte selon le fournisseur choisi (Fail-Closed si coffre). */
export function buildMapUri(
  address: string,
  provider: MapProviderId = 'openstreetmap',
  options?: SafeUriOptions,
): string | null {
  if (options?.isVaultScoped === true) return null;
  if (typeof address !== 'string') return null;

  const cleaned = address.trim().replace(/\s+/g, ' ');
  if (!cleaned) return null;

  const encoded = encodeURIComponent(cleaned);
  let candidate: string;
  switch (provider) {
    case 'google':
      candidate = `https://www.google.com/maps/search/?api=1&query=${encoded}`;
      break;
    case 'apple':
      candidate = `https://maps.apple.com/?q=${encoded}`;
      break;
    case 'openstreetmap':
    default:
      candidate = `https://www.openstreetmap.org/search?query=${encoded}`;
      break;
  }

  return validateSafeActionUri(candidate, options);
}

function collectExclusionRanges(text: string): TextSpan[] {
  const ranges: TextSpan[] = [];
  for (const baseRe of EXCLUSION_REGEXES) {
    const re = new RegExp(baseRe.source, baseRe.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) {
        re.lastIndex += 1;
        continue;
      }
      ranges.push({ start: m.index, end: m.index + m[0].length });
    }
  }

  const vatRe = new RegExp(EU_VAT_BARE_RE.source, EU_VAT_BARE_RE.flags);
  let vm: RegExpExecArray | null;
  while ((vm = vatRe.exec(text)) !== null) {
    if (countDigits(vm[0]) >= 8) {
      ranges.push({ start: vm.index, end: vm.index + vm[0].length });
    }
  }

  return ranges;
}

function normalizePhone(raw: string): string {
  const hasPlus = raw.trim().startsWith('+');
  let digits = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch >= '0' && ch <= '9') digits += ch;
  }
  return hasPlus ? `+${digits}` : digits;
}

function isAddressKeywordLikeNl(matchText: string, defaultLocale?: SupportedLocale): SupportedLocale {
  if (/\d{4}\s?[A-Z]{2}\b/.test(matchText)) return 'nl';
  if (/\b\d{5}\b/.test(matchText)) return 'de';
  return defaultLocale === 'nl' ? 'nl' : 'de';
}

function detectUrls(text: string): CandidateEntity[] {
  const out: CandidateEntity[] = [];
  const re = new RegExp(URL_RE.source, URL_RE.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0].replace(TRAILING_PUNCT_RE, '');
    if (!raw || raw.length < 4) continue;
    const end = m.index + raw.length;
    const normalized = raw.toLowerCase().startsWith('www.') ? `https://${raw}` : raw;
    const actionUri = validateSafeActionUri(normalized);
    if (!actionUri) continue;
    out.push({
      id: `url:${m.index}:${end}`,
      kind: 'url',
      raw,
      normalized: actionUri,
      actionUri,
      startIndex: m.index,
      endIndex: end,
      source: 'heuristic',
      priority: PRIORITY_BY_KIND.url,
    });
  }
  return out;
}

function detectEmails(text: string): CandidateEntity[] {
  const out: CandidateEntity[] = [];
  const re = new RegExp(EMAIL_RE.source, EMAIL_RE.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0];
    const start = m.index;
    const end = start + raw.length;
    const normalized = raw.toLowerCase();
    const actionUri = validateSafeActionUri(`mailto:${normalized}`);
    if (!actionUri) continue;
    out.push({
      id: `email:${start}:${end}`,
      kind: 'email',
      raw,
      normalized,
      actionUri,
      startIndex: start,
      endIndex: end,
      source: 'heuristic',
      priority: PRIORITY_BY_KIND.email,
    });
  }
  return out;
}

function detectAddresses(
  text: string,
  mapProvider: MapProviderId,
  defaultLocale?: SupportedLocale,
): CandidateEntity[] {
  const out: CandidateEntity[] = [];
  for (const rule of ADDRESS_RULES) {
    const re = new RegExp(rule.regex.source, rule.regex.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      let raw = m[0].trimEnd().replace(TRAILING_PUNCT_RE, '');
      while (TRAILING_ADDRESS_STOP_RE.test(raw)) {
        raw = raw.replace(TRAILING_ADDRESS_STOP_RE, '').trimEnd();
      }
      if (raw.length < 6) continue;
      const start = m.index;
      const end = start + raw.length;
      const normalized = raw.replace(/\s+/g, ' ').trim();
      const actionUri = buildMapUri(normalized, mapProvider);
      if (!actionUri) continue;

      let resolvedLocale = rule.locale;
      if (rule.locale === 'de' && /\bweg\b/i.test(raw)) {
        resolvedLocale = isAddressKeywordLikeNl(raw, defaultLocale);
      }

      out.push({
        id: `address:${start}:${end}`,
        kind: 'address',
        raw,
        normalized,
        actionUri,
        startIndex: start,
        endIndex: end,
        locale: resolvedLocale,
        source: 'heuristic',
        priority: PRIORITY_BY_KIND.address,
      });
    }
  }
  return out;
}

function detectPhones(
  text: string,
  exclusions: readonly TextSpan[],
  defaultLocale?: SupportedLocale,
): CandidateEntity[] {
  const out: CandidateEntity[] = [];
  for (const rule of PHONE_RULES) {
    const re = new RegExp(rule.regex.source, rule.regex.flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const raw = m[0].trim();
      const start = m.index + (m[0].length - m[0].trimStart().length);
      const end = start + raw.length;

      if (isAlnumChar(text[start - 1]) || isAlnumChar(text[end])) continue;
      if (text[start - 1] === '+' && !raw.startsWith('+')) continue;

      const beforeSlice = text.slice(Math.max(0, start - 20), start);
      const afterSlice = text.slice(end, Math.min(text.length, end + 10));
      if (INVALID_PREFIX_KEYWORD_RE.test(beforeSlice)) continue;
      if (CURRENCY_BEFORE_RE.test(beforeSlice)) continue;
      if (CURRENCY_OR_PCT_AFTER_RE.test(afterSlice)) continue;
      if (overlapsAny({ start, end }, exclusions)) continue;

      const digitsCount = countDigits(raw);
      if (digitsCount < rule.minDigits || digitsCount > rule.maxDigits) continue;

      const normalized = normalizePhone(raw);
      const actionUri = validateSafeActionUri(`tel:${normalized}`);
      if (!actionUri) continue;

      out.push({
        id: `phone:${start}:${end}`,
        kind: 'phone',
        raw,
        normalized,
        actionUri,
        startIndex: start,
        endIndex: end,
        locale: rule.locale ?? defaultLocale,
        source: 'heuristic',
        priority: PRIORITY_BY_KIND.phone,
      });
    }
  }
  return out;
}

/**
 * Détecte de façon linéaire et sans DOM les entités interactives d'un texte brut.
 * Fail-Closed : retourne `[]` si `isVaultScoped === true` ou `enabled === false`.
 */
export function detectInteractiveEntities(
  rawText: string,
  options?: DetectInteractiveEntitiesOptions,
): DetectedInteractiveEntity[] {
  if (options?.isVaultScoped === true || options?.enabled === false) return [];
  if (typeof rawText !== 'string' || !rawText) return [];

  const maxLen = Math.min(
    options?.maxLength ?? MAX_ENTITY_SCAN_LENGTH,
    MAX_ENTITY_SCAN_LENGTH,
  );
  if (maxLen <= 0) return [];

  const text = rawText.length > maxLen ? rawText.slice(0, maxLen) : rawText;
  const mapProvider = options?.mapProvider ?? 'openstreetmap';
  const exclusions = collectExclusionRanges(text);

  const candidates: CandidateEntity[] = [
    ...detectUrls(text),
    ...detectEmails(text),
    ...detectAddresses(text, mapProvider, options?.locale),
    ...detectPhones(text, exclusions, options?.locale),
  ];

  candidates.sort((a, b) => {
    if (a.priority !== b.priority) return b.priority - a.priority;
    if (a.startIndex !== b.startIndex) return a.startIndex - b.startIndex;
    return (b.endIndex - b.startIndex) - (a.endIndex - a.startIndex);
  });

  const acceptedRanges: TextSpan[] = [];
  const accepted: DetectedInteractiveEntity[] = [];

  for (const cand of candidates) {
    if (accepted.length >= MAX_DETECTED_ENTITIES) break;
    const span: TextSpan = { start: cand.startIndex, end: cand.endIndex };
    if (overlapsAny(span, acceptedRanges)) continue;
    acceptedRanges.push(span);
    const { priority: _priority, ...entity } = cand;
    accepted.push(entity);
  }

  accepted.sort((a, b) => a.startIndex - b.startIndex);
  return accepted;
}
