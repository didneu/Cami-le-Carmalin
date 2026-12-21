/**
 * @file src/compute/searchRegexMatcher.ts
 * @description Validateur statique anti-ReDoS et évaluateur borné pour le mode de
 *   recherche `searchMode: 'regex'` (`I.3` / `P1.2` / `Arbitrage 1A`).
 *   Rejette Fail-Closed tout motif > 200 car., toute référence arrière (`\1`, `\k<>`),
 *   tout lookaround (`(?=`, `(?!`, `(?<=`, `(?<!`), tout quantificateur imbriqué
 *   ou alternance quantifiée (`(a+)+`, `(a|a)+`), et borne les répétitions `{m,n}`.
 */

/** Longueur maximale d'un motif regex utilisateur (`REGLES_CONCEPTION_DEV.md §3`). */
export const MAX_REGEX_PATTERN_LENGTH = 200;

/** Profondeur maximale d'imbrication des groupes `(...)`. */
export const MAX_REGEX_GROUP_DEPTH = 10;

/** Nombre maximal de répétitions autorisé dans un quantificateur `{m,n}`. */
export const MAX_REGEX_QUANTIFIER_REPEAT = 100;

/** Nombre maximal total de quantificateurs dans un motif. */
export const MAX_REGEX_TOTAL_QUANTIFIERS = 16;

/** Longueur maximale de chaîne testée par fiche pour garantir une latence sub-ms. */
export const MAX_REGEX_HAYSTACK_LENGTH = 10_000;

export type SafeRegexErrorCode =
  | 'REGEX_TOO_LONG'
  | 'REGEX_UNSAFE_BACKREFERENCE'
  | 'REGEX_UNSAFE_LOOKAROUND'
  | 'REGEX_UNSAFE_NESTED_QUANTIFIER'
  | 'REGEX_UNSAFE_REPEAT_BOUND'
  | 'REGEX_TOO_COMPLEX'
  | 'REGEX_SYNTAX_ERROR';

export interface CompiledSafeRegexQuery {
  readonly ok: boolean;
  readonly raw: string;
  readonly isEmpty: boolean;
  readonly caseSensitive: boolean;
  readonly regex: RegExp | null;
  readonly errorCode?: SafeRegexErrorCode;
}

export interface SafeRegexValidationResult {
  readonly ok: boolean;
  readonly errorCode?: SafeRegexErrorCode;
}

interface GroupFrame {
  hasQuantifier: boolean;
  hasAlternation: boolean;
}

interface ParsedBraceQuantifier {
  readonly endIndex: number;
  readonly min: number;
  readonly max: number | null;
}

function parseBraceQuantifier(pattern: string, start: number): ParsedBraceQuantifier | null {
  if (pattern[start] !== '{') return null;
  let i = start + 1;
  let minStr = '';
  while (i < pattern.length && pattern[i] >= '0' && pattern[i] <= '9') {
    minStr += pattern[i];
    i += 1;
  }
  if (minStr.length === 0) return null;

  let max: number | null = Number.parseInt(minStr, 10);
  if (pattern[i] === ',') {
    i += 1;
    let maxStr = '';
    while (i < pattern.length && pattern[i] >= '0' && pattern[i] <= '9') {
      maxStr += pattern[i];
      i += 1;
    }
    max = maxStr.length === 0 ? null : Number.parseInt(maxStr, 10);
  }

  if (pattern[i] !== '}') return null;
  return {
    endIndex: i,
    min: Number.parseInt(minStr, 10),
    max,
  };
}

function isSimpleQuantifierChar(ch: string | undefined): boolean {
  return ch === '*' || ch === '+' || ch === '?';
}

function isRepeatingQuantifier(ch: string, brace: ParsedBraceQuantifier | null): boolean {
  if (ch === '*' || ch === '+') return true;
  if (brace !== null) {
    return brace.max === null || brace.max > 1;
  }
  return false;
}

/**
 * Valide statiquement un motif regex contre les familles ReDoS classiques
 * (catastrophic backtracking) en un seul passage linéaire `O(n)`.
 */
export function validateSafeRegexPattern(pattern: string): SafeRegexValidationResult {
  if (pattern.length > MAX_REGEX_PATTERN_LENGTH) {
    return { ok: false, errorCode: 'REGEX_TOO_LONG' };
  }

  const stack: GroupFrame[] = [{ hasQuantifier: false, hasAlternation: false }];
  let inCharClass = false;
  let totalQuantifiers = 0;
  let lastAtomWasQuantifier = false;
  let lastClosedGroup: GroupFrame | null = null;

  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];

    if (ch === '\\') {
      const next = pattern[i + 1];
      if (!inCharClass && next !== undefined) {
        if ((next >= '1' && next <= '9') || next === 'k') {
          return { ok: false, errorCode: 'REGEX_UNSAFE_BACKREFERENCE' };
        }
      }
      i += 1;
      lastAtomWasQuantifier = false;
      lastClosedGroup = null;
      continue;
    }

    if (inCharClass) {
      if (ch === ']') {
        inCharClass = false;
      }
      continue;
    }

    if (ch === '[') {
      inCharClass = true;
      lastAtomWasQuantifier = false;
      lastClosedGroup = null;
      continue;
    }

    if (ch === '(') {
      if (pattern[i + 1] === '?') {
        const marker = pattern[i + 2];
        const nextMarker = pattern[i + 3];
        if (
          marker === '=' ||
          marker === '!' ||
          (marker === '<' && (nextMarker === '=' || nextMarker === '!'))
        ) {
          return { ok: false, errorCode: 'REGEX_UNSAFE_LOOKAROUND' };
        }
      }
      if (stack.length > MAX_REGEX_GROUP_DEPTH) {
        return { ok: false, errorCode: 'REGEX_TOO_COMPLEX' };
      }
      stack.push({ hasQuantifier: false, hasAlternation: false });
      lastAtomWasQuantifier = false;
      lastClosedGroup = null;
      continue;
    }

    if (ch === ')') {
      if (stack.length <= 1) {
        return { ok: false, errorCode: 'REGEX_SYNTAX_ERROR' };
      }
      const closed = stack.pop() as GroupFrame;
      const parent = stack[stack.length - 1];
      if (closed.hasQuantifier) {
        parent.hasQuantifier = true;
      }
      lastClosedGroup = closed;
      lastAtomWasQuantifier = false;
      continue;
    }

    if (ch === '|') {
      stack[stack.length - 1].hasAlternation = true;
      lastAtomWasQuantifier = false;
      lastClosedGroup = null;
      continue;
    }

    const brace = ch === '{' ? parseBraceQuantifier(pattern, i) : null;
    if (isSimpleQuantifierChar(ch) || brace !== null) {
      if (lastAtomWasQuantifier) {
        return { ok: false, errorCode: 'REGEX_UNSAFE_NESTED_QUANTIFIER' };
      }
      totalQuantifiers += 1;
      if (totalQuantifiers > MAX_REGEX_TOTAL_QUANTIFIERS) {
        return { ok: false, errorCode: 'REGEX_TOO_COMPLEX' };
      }
      if (brace !== null) {
        if (
          brace.min > MAX_REGEX_QUANTIFIER_REPEAT ||
          (brace.max !== null && brace.max > MAX_REGEX_QUANTIFIER_REPEAT)
        ) {
          return { ok: false, errorCode: 'REGEX_UNSAFE_REPEAT_BOUND' };
        }
        i = brace.endIndex;
      }
      const repeating = isRepeatingQuantifier(ch, brace);
      if (
        repeating &&
        lastClosedGroup !== null &&
        (lastClosedGroup.hasQuantifier || lastClosedGroup.hasAlternation)
      ) {
        return { ok: false, errorCode: 'REGEX_UNSAFE_NESTED_QUANTIFIER' };
      }
      if (repeating) {
        stack[stack.length - 1].hasQuantifier = true;
      }
      if (pattern[i + 1] === '?') {
        i += 1;
      }
      lastAtomWasQuantifier = true;
      lastClosedGroup = null;
      continue;
    }

    lastAtomWasQuantifier = false;
    lastClosedGroup = null;
  }

  return { ok: true };
}

/**
 * Valide et compile un motif regex utilisateur en mode sûr anti-ReDoS (`1A`).
 * Ne lève jamais d'exception ; retourne `ok: false` + `errorCode` si invalide ou risqué.
 */
export function compileSafeRegexQuery(
  rawPattern: string,
  options: { readonly caseSensitive?: boolean } = {}
): CompiledSafeRegexQuery {
  const caseSensitive = options.caseSensitive === true;
  const safeRaw = typeof rawPattern === 'string' ? rawPattern : '';
  const trimmed = safeRaw.trim();
  if (trimmed.length === 0) {
    return Object.freeze({
      ok: true,
      raw: safeRaw,
      isEmpty: true,
      caseSensitive,
      regex: null,
    });
  }

  const validation = validateSafeRegexPattern(trimmed);
  if (!validation.ok) {
    return Object.freeze({
      ok: false,
      raw: safeRaw,
      isEmpty: false,
      caseSensitive,
      regex: null,
      errorCode: validation.errorCode,
    });
  }

  try {
    const flags = caseSensitive ? '' : 'i';
    const regex = new RegExp(trimmed, flags);
    return Object.freeze({
      ok: true,
      raw: safeRaw,
      isEmpty: false,
      caseSensitive,
      regex,
    });
  } catch {
    return Object.freeze({
      ok: false,
      raw: safeRaw,
      isEmpty: false,
      caseSensitive,
      regex: null,
      errorCode: 'REGEX_SYNTAX_ERROR',
    });
  }
}

/**
 * Évalue une regex sûre compilée contre un ou plusieurs champs textuels bornés.
 * Retourne `false` en Fail-Closed si la compilation a échoué.
 */
export function matchesSafeRegexQuery(
  compiled: CompiledSafeRegexQuery,
  haystack: string | readonly (string | null | undefined)[]
): boolean {
  if (!compiled || !compiled.ok) return false;
  if (compiled.isEmpty || compiled.regex === null) return true;

  if (typeof haystack === 'string') {
    const bounded =
      haystack.length > MAX_REGEX_HAYSTACK_LENGTH
        ? haystack.slice(0, MAX_REGEX_HAYSTACK_LENGTH)
        : haystack;
    return compiled.regex.test(bounded);
  }

  if (Array.isArray(haystack)) {
    for (let i = 0; i < haystack.length; i += 1) {
      const part = haystack[i];
      if (typeof part !== 'string' || part.length === 0) continue;
      const bounded =
        part.length > MAX_REGEX_HAYSTACK_LENGTH
          ? part.slice(0, MAX_REGEX_HAYSTACK_LENGTH)
          : part;
      if (compiled.regex.test(bounded)) {
        return true;
      }
    }
  }

  return false;
}
