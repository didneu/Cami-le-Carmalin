/**
 * @file src/compute/rankKey.ts
 * @description Indexation fractionnaire (`rank_key`) pure sans DOM en alphabet base-62 ASCII
 *   strictement triable en ordre binaire SQLite (`0-9A-Za-z`), avec détection et
 *   rééquilibrage local limité aux frères dès que `key.length > 64` (ARCHITECTURE_TECHNIQUE §12.3 & §12.8).
 */

import type { UUIDv7 } from '../contracts/core.ts';

/** Alphabet strict base-62 en ordre ASCII croissant (collation BINARY SQLite). */
export const RANK_KEY_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** Seuil de longueur au-delà duquel un rééquilibrage local des frères est déclenché. */
export const RANK_KEY_REBALANCE_THRESHOLD = 64;

const BASE = RANK_KEY_ALPHABET.length;
const FIRST_CHAR = RANK_KEY_ALPHABET[0];
const LAST_CHAR = RANK_KEY_ALPHABET[BASE - 1];
const DEFAULT_FIRST_KEY = 'a0';
const SMALLEST_INTEGER = `A${FIRST_CHAR.repeat(26)}`;

const DIGIT_INDEX = new Map<string, number>();
for (let i = 0; i < BASE; i++) {
  DIGIT_INDEX.set(RANK_KEY_ALPHABET[i], i);
}

function assertValidAlphabetString(value: string, label: string): void {
  if (typeof value !== 'string' || value.length === 0) {
    throw new RangeError(`Clé rank_key "${label}" vide ou invalide`);
  }
  for (let i = 0; i < value.length; i++) {
    if (!DIGIT_INDEX.has(value[i])) {
      throw new RangeError(
        `Caractère hors alphabet base-62 dans rank_key "${label}" : "${value[i]}"`
      );
    }
  }
}

function getIntegerPartLength(head: string): number {
  const code = head.charCodeAt(0);
  if (code >= 97 && code <= 122) return code - 97 + 2; // 'a' (2 car.) .. 'z' (27 car.)
  if (code >= 65 && code <= 90) return 90 - code + 2;  // 'Z' (2 car.) .. 'A' (27 car.)
  return -1;
}

function isStructuredRankKey(key: string): boolean {
  if (key.length < 2) return false;
  const intLen = getIntegerPartLength(key[0]);
  if (intLen < 2 || key.length < intLen) return false;
  return !(key.length > intLen && key[key.length - 1] === FIRST_CHAR);
}

function incrementInteger(intPart: string): string | null {
  const head = intPart[0];
  const digs = intPart.slice(1).split('');
  let carry = true;

  for (let i = digs.length - 1; carry && i >= 0; i--) {
    const nextDigit = (DIGIT_INDEX.get(digs[i]) ?? 0) + 1;
    if (nextDigit === BASE) {
      digs[i] = FIRST_CHAR;
    } else {
      digs[i] = RANK_KEY_ALPHABET[nextDigit];
      carry = false;
    }
  }

  if (!carry) return head + digs.join('');
  if (head === 'Z') return DEFAULT_FIRST_KEY;
  if (head === 'z') return null;

  const nextHead = String.fromCharCode(head.charCodeAt(0) + 1);
  if (nextHead > 'a') digs.push(FIRST_CHAR);
  else digs.pop();
  return nextHead + digs.join('');
}

function decrementInteger(intPart: string): string | null {
  const head = intPart[0];
  const digs = intPart.slice(1).split('');
  let borrow = true;

  for (let i = digs.length - 1; borrow && i >= 0; i--) {
    const prevDigit = (DIGIT_INDEX.get(digs[i]) ?? 0) - 1;
    if (prevDigit === -1) {
      digs[i] = LAST_CHAR;
    } else {
      digs[i] = RANK_KEY_ALPHABET[prevDigit];
      borrow = false;
    }
  }

  if (!borrow) return head + digs.join('');
  if (head === 'a') return 'Zz';
  if (head === 'A') return null;

  const prevHead = String.fromCharCode(head.charCodeAt(0) - 1);
  if (prevHead < 'Z') digs.push(LAST_CHAR);
  else digs.pop();
  return prevHead + digs.join('');
}

function midpointFraction(a: string, b: string | null): string {
  if (b !== null && a >= b) {
    throw new RangeError(`Bornes fractionnaires invalides : "${a}" >= "${b}"`);
  }
  if (a.endsWith(FIRST_CHAR) || (b !== null && b.endsWith(FIRST_CHAR))) {
    throw new RangeError('Une partie fractionnaire base-62 ne peut pas se terminer par "0"');
  }

  if (b !== null) {
    let prefixLen = 0;
    while ((a[prefixLen] ?? FIRST_CHAR) === b[prefixLen]) prefixLen++;
    if (prefixLen > 0) {
      return b.slice(0, prefixLen) + midpointFraction(a.slice(prefixLen), b.slice(prefixLen));
    }
  }

  const digitA = a.length > 0 ? (DIGIT_INDEX.get(a[0]) ?? 0) : 0;
  const digitB = b !== null ? (DIGIT_INDEX.get(b[0]) ?? BASE) : BASE;
  if (digitB - digitA > 1) {
    return RANK_KEY_ALPHABET[Math.round(0.5 * (digitA + digitB))];
  }
  if (b !== null && b.length > 1) return b.slice(0, 1);

  return RANK_KEY_ALPHABET[digitA] + midpointFraction(a.slice(1), null);
}

function generateStructuredBetween(prev: string | null, next: string | null): string {
  if (prev === null && next === null) return DEFAULT_FIRST_KEY;

  if (prev === null && next !== null) {
    const intLenB = getIntegerPartLength(next[0]);
    const ib = next.slice(0, intLenB);
    const fb = next.slice(intLenB);
    if (ib === SMALLEST_INTEGER) return ib + midpointFraction('', fb);
    if (ib < next) return ib;
    const dec = decrementInteger(ib);
    if (dec === null) {
      throw new RangeError(`Impossible d'insérer avant la borne minimale "${next}"`);
    }
    return dec;
  }

  if (prev !== null && next === null) {
    const intLenA = getIntegerPartLength(prev[0]);
    const ia = prev.slice(0, intLenA);
    const inc = incrementInteger(ia);
    return inc === null ? ia + midpointFraction(prev.slice(intLenA), null) : inc;
  }

  const a = prev as string;
  const b = next as string;
  const intLenA = getIntegerPartLength(a[0]);
  const ia = a.slice(0, intLenA);
  const fa = a.slice(intLenA);
  const intLenB = getIntegerPartLength(b[0]);
  const ib = b.slice(0, intLenB);
  const fb = b.slice(intLenB);

  if (ia === ib) return ia + midpointFraction(fa, fb);
  const inc = incrementInteger(ia);
  if (inc !== null && inc < b) return inc;
  return ia + midpointFraction(fa, null);
}

function generateRawBase62Between(prev: string | null, next: string | null): string {
  const a = prev ?? '';
  if (next !== null && a.length < next.length && next.startsWith(a) && next.slice(a.length) === FIRST_CHAR) {
    throw new RangeError(`Aucune clé base-62 n'existe strictement entre "${a}" et "${next}"`);
  }
  return midpointFraction(a, next);
}

function encodeBase62Fixed(value: number, width: number): string {
  const chars = new Array<string>(width);
  let remaining = value;
  for (let i = width - 1; i >= 0; i--) {
    chars[i] = RANK_KEY_ALPHABET[remaining % BASE];
    remaining = Math.floor(remaining / BASE);
  }
  return chars.join('');
}

/**
 * Génère une clé lexicographique base-62 strictement comprise entre `prev` et `next`.
 * - `prev === null && next === null` -> `'a0'`
 * - `prev === null` -> insertion en tête (`< next`)
 * - `next === null` -> insertion en queue (`> prev`)
 * - `prev !== null && next !== null` -> `prev < result < next`
 */
export function generateRankKeyBetween(prev: string | null, next: string | null): string {
  if (prev !== null) assertValidAlphabetString(prev, 'prev');
  if (next !== null) assertValidAlphabetString(next, 'next');
  if (prev !== null && next !== null && prev >= next) {
    throw new RangeError(`Ordre invalide des bornes rank_key : "${prev}" >= "${next}"`);
  }

  if ((prev === null || isStructuredRankKey(prev)) && (next === null || isStructuredRankKey(next))) {
    return generateStructuredBetween(prev, next);
  }
  return generateRawBase62Between(prev, next);
}

/** Indique si la clé dépasse le seuil de rééquilibrage local (`> 64` caractères). */
export function needsRankRebalance(key: string): boolean {
  return key.length > RANK_KEY_REBALANCE_THRESHOLD;
}

/**
 * Réattribue des clés courtes uniformément espacées (`<= 4` caractères jusqu'à 238 328 frères)
 * sur la seule liste de frères fournie, en préservant strictement leur ordre d'entrée.
 */
export function rebalanceSiblingRankKeys(
  orderedIds: readonly UUIDv7[]
): Array<{ id: UUIDv7; rankKey: string }> {
  const count = orderedIds.length;
  if (count === 0) return [];
  if (count === 1) return [{ id: orderedIds[0], rankKey: DEFAULT_FIRST_KEY }];

  const [prefix, digitWidth, capacity] =
    count <= 31
      ? (['a', 1, BASE] as const)
      : count <= 1922
        ? (['b', 2, BASE * BASE] as const)
        : count <= 238_328
          ? (['c', 3, BASE * BASE * BASE] as const)
          : (['d', 4, BASE * BASE * BASE * BASE] as const);

  const useDirectIndex = count === capacity;
  return orderedIds.map((id, index) => {
    const slot = useDirectIndex ? index : Math.floor(((index + 1) * capacity) / (count + 1));
    return { id, rankKey: prefix + encodeBase62Fixed(slot, digitWidth) };
  });
}
