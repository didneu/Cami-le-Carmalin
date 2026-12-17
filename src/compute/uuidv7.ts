/**
 * @file src/compute/uuidv7.ts
 * @description Générateur UUIDv7 pur conforme RFC 9562 (zéro DOM, zéro dépendance externe).
 *   48 bits timestamp ms big-endian + 4 bits version 0111 + 12 bits compteur monotone
 *   intra-milliseconde (débordement propre sur nowMs + 1 si > 0xfff) + 2 bits variant 10
 *   + 62 bits aléatoires issus de globalThis.crypto.getRandomValues().
 */

import type { UUIDv7 } from '../contracts/core.ts';

/** Borne supérieure d'un horodatage UNIX sur 48 bits non signés (2^48 - 1). */
const MAX_UNIX_TS_MS = 0xffff_ffff_ffff;

/** Valeur maximale du compteur monotone intra-milliseconde sur 12 bits (4 095). */
const MAX_SEQUENCE_12BIT = 0x0fff;

/** Motif canonique RFC 9562 UUIDv7 (hexadécimal minuscule, version 7, variant 8/9/a/b). */
const UUID_V7_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Table de correspondance octet -> hexadécimal 2 caractères minuscules. */
const HEX_TABLE: readonly string[] = Array.from({ length: 256 }, (_, idx) =>
  idx.toString(16).padStart(2, '0')
);

let lastTimestampMs = -1;
let lastSequence = 0;

/**
 * Génère un identifiant UUIDv7 conforme RFC 9562 strictement monotone.
 * En rafale intra-milliseconde ou lors d'un léger recul d'horloge, le compteur
 * 12 bits s'incrémente ; au-delà de 0xfff (4 096 générations dans la même ms),
 * le timestamp logique avance proprement à lastTimestampMs + 1 avec compteur remis à 0.
 */
export function generateUuidV7(nowMs?: number): UUIDv7 {
  const rawMs = nowMs === undefined ? Date.now() : Math.trunc(nowMs);
  if (!Number.isFinite(rawMs) || rawMs < 0 || rawMs > MAX_UNIX_TS_MS) {
    throw new RangeError(
      `Horodatage UUIDv7 hors plage 48 bits [0..${MAX_UNIX_TS_MS}] : ${String(nowMs)}`
    );
  }

  let tsMs: number;
  let seq: number;

  if (rawMs > lastTimestampMs) {
    tsMs = rawMs;
    seq = 0;
  } else {
    tsMs = lastTimestampMs;
    seq = lastSequence + 1;
    if (seq > MAX_SEQUENCE_12BIT) {
      tsMs += 1;
      if (tsMs > MAX_UNIX_TS_MS) {
        throw new RangeError('Débordement du timestamp 48 bits lors de la génération UUIDv7');
      }
      seq = 0;
    }
  }

  lastTimestampMs = tsMs;
  lastSequence = seq;

  const bytes = new Uint8Array(16);

  // Octets 0..5 : timestamp UNIX en millisecondes (48 bits big-endian)
  const high32 = Math.floor(tsMs / 0x1_0000);
  const low16 = tsMs & 0xffff;
  bytes[0] = (high32 >>> 24) & 0xff;
  bytes[1] = (high32 >>> 16) & 0xff;
  bytes[2] = (high32 >>> 8) & 0xff;
  bytes[3] = high32 & 0xff;
  bytes[4] = (low16 >>> 8) & 0xff;
  bytes[5] = low16 & 0xff;

  // Octets 6..7 : version 0111 (4 bits) + compteur monotone 12 bits
  bytes[6] = 0x70 | ((seq >>> 8) & 0x0f);
  bytes[7] = seq & 0xff;

  // Octets 8..15 : variant 10 (2 bits) + 62 bits aléatoires cryptographiques
  const randomTail = new Uint8Array(8);
  globalThis.crypto.getRandomValues(randomTail);
  bytes[8] = (randomTail[0] & 0x3f) | 0x80;
  bytes[9] = randomTail[1];
  bytes[10] = randomTail[2];
  bytes[11] = randomTail[3];
  bytes[12] = randomTail[4];
  bytes[13] = randomTail[5];
  bytes[14] = randomTail[6];
  bytes[15] = randomTail[7];

  return (
    HEX_TABLE[bytes[0]] +
    HEX_TABLE[bytes[1]] +
    HEX_TABLE[bytes[2]] +
    HEX_TABLE[bytes[3]] +
    '-' +
    HEX_TABLE[bytes[4]] +
    HEX_TABLE[bytes[5]] +
    '-' +
    HEX_TABLE[bytes[6]] +
    HEX_TABLE[bytes[7]] +
    '-' +
    HEX_TABLE[bytes[8]] +
    HEX_TABLE[bytes[9]] +
    '-' +
    HEX_TABLE[bytes[10]] +
    HEX_TABLE[bytes[11]] +
    HEX_TABLE[bytes[12]] +
    HEX_TABLE[bytes[13]] +
    HEX_TABLE[bytes[14]] +
    HEX_TABLE[bytes[15]]
  );
}

/** Vérifie qu'une chaîne respecte exactement le format canonique RFC 9562 UUIDv7. */
export function isValidUuidV7(value: string): value is UUIDv7 {
  return typeof value === 'string' && UUID_V7_REGEX.test(value);
}

/** Extrait l'horodatage UNIX (en millisecondes) encodé dans les 48 bits de poids fort d'un UUIDv7. */
export function extractUuidV7TimestampMs(id: UUIDv7): number {
  if (!isValidUuidV7(id)) {
    throw new Error(`Identifiant UUIDv7 invalide : "${String(id)}"`);
  }
  const high32 = Number.parseInt(id.slice(0, 8), 16);
  const low16 = Number.parseInt(id.slice(9, 13), 16);
  return high32 * 0x1_0000 + low16;
}

/** Réinitialise l'état monotone interne du générateur (réservé aux tests déterministes). */
export function resetUuidV7StateForTest(): void {
  lastTimestampMs = -1;
  lastSequence = 0;
}
