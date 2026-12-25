/**
 * @file src/compute/hlc.ts
 * @description Horloge Logique Hybride (HLC) pure sans DOM avec garde-fou anti-dérive
 *   MAX_DRIFT_MS = 300 000 ms (5 min), conforme à ARCHITECTURE_TECHNIQUE §12.3 & §12.8.
 *   Format lexicographique triable exact :
 *   `<epoch_ms_13digits_zero_padded>-<logical_counter_4hex_lowercase>-<device_id_short>`.
 */

import type { HlcTimestamp } from '../contracts/core.ts';

/** Écart maximal toléré pour une horloge distante dans le futur (5 minutes). */
export const MAX_DRIFT_MS = 300_000;

/** Code d'erreur technique anonymisé émis lors d'une dérive distante excessive. */
export const HLC_DRIFT_ERROR_CODE = 'HLC_DRIFT_DETECTED' as const;

/** Plafond physique sur 13 chiffres décimaux (jusqu'en l'an 2286). */
const MAX_HLC_PHYSICAL_MS = 9_999_999_999_999;

/** Plafond du compteur logique sur 4 chiffres hexadécimaux (16 bits). */
const MAX_HLC_COUNTER = 0xffff;

/** Motif de validation d'un identifiant court d'appareil. */
const DEVICE_ID_REGEX = /^[A-Za-z0-9_-]{1,64}$/;

/** Motif exact d'un horodatage HLC sérialisé. */
const HLC_REGEX = /^(\d{13})-([0-9a-f]{4})-([A-Za-z0-9_-]{1,64})$/;

/** Représentation structurée d'un horodatage HLC décodé. */
export interface ParsedHlc {
  readonly physicalMs: number;
  readonly counter: number;
  readonly deviceId: string;
}

/** Résultat d'une fusion HLC lors de la réception d'un horodatage distant. */
export interface HlcReceiveResult {
  readonly nextHlc: HlcTimestamp;
  readonly driftDetected: boolean;
  readonly driftMs: number;
  readonly errorCode?: typeof HLC_DRIFT_ERROR_CODE;
}

/** Instance d'horloge logique hybride locale strictement monotone. */
export interface HlcClock {
  tick(): HlcTimestamp;
  receive(remoteHlc: HlcTimestamp): HlcReceiveResult;
  current(): HlcTimestamp | null;
}

function validateDeviceId(deviceId: string): string {
  if (typeof deviceId !== 'string' || !DEVICE_ID_REGEX.test(deviceId)) {
    throw new Error(
      `Identifiant d'appareil HLC invalide (attendu 1..64 caractères [A-Za-z0-9_-]) : "${String(deviceId)}"`
    );
  }
  return deviceId;
}

function validatePhysicalMs(physicalMs: number): number {
  const truncated = Math.trunc(physicalMs);
  if (!Number.isFinite(truncated) || truncated < 0 || truncated > MAX_HLC_PHYSICAL_MS) {
    throw new RangeError(
      `Horodatage physique HLC hors plage [0..${MAX_HLC_PHYSICAL_MS}] : ${String(physicalMs)}`
    );
  }
  return truncated;
}

function validateCounter(counter: number): number {
  const truncated = Math.trunc(counter);
  if (!Number.isFinite(truncated) || truncated < 0 || truncated > MAX_HLC_COUNTER) {
    throw new RangeError(
      `Compteur logique HLC hors plage [0..${MAX_HLC_COUNTER}] : ${String(counter)}`
    );
  }
  return truncated;
}

function incrementLogicalCounter(
  physicalMs: number,
  counter: number
): { physicalMs: number; counter: number } {
  if (counter < MAX_HLC_COUNTER) {
    return { physicalMs, counter: counter + 1 };
  }
  if (physicalMs >= MAX_HLC_PHYSICAL_MS) {
    throw new RangeError('Débordement du compteur logique HLC sur le timestamp maximal');
  }
  return { physicalMs: physicalMs + 1, counter: 0 };
}

/** Analyse une chaîne HLC lexicographique ou retourne `null` si son format est invalide. */
export function parseHlc(raw: string): ParsedHlc | null {
  if (typeof raw !== 'string') return null;
  const match = HLC_REGEX.exec(raw);
  if (!match) return null;

  const physicalMs = Number(match[1]);
  const counter = Number.parseInt(match[2], 16);
  const deviceId = match[3];

  if (!Number.isSafeInteger(physicalMs) || physicalMs < 0 || physicalMs > MAX_HLC_PHYSICAL_MS) {
    return null;
  }
  return { physicalMs, counter, deviceId };
}

/** Formate un HLC structuré en chaîne lexicographique triable en ordre binaire SQLite. */
export function formatHlc(parsed: ParsedHlc): HlcTimestamp {
  const physicalMs = validatePhysicalMs(parsed.physicalMs);
  const counter = validateCounter(parsed.counter);
  const deviceId = validateDeviceId(parsed.deviceId);

  const msPart = String(physicalMs).padStart(13, '0');
  const counterPart = counter.toString(16).padStart(4, '0');
  return `${msPart}-${counterPart}-${deviceId}`;
}

/** Compare deux horodatages HLC dans l'ordre lexicographique strict (-1, 0 ou 1). */
export function compareHlc(a: HlcTimestamp, b: HlcTimestamp): -1 | 0 | 1 {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Crée une horloge logique hybride locale strictement monotone protégée contre
 * le recul de l'horloge système et l'empoisonnement par une horloge distante
 * avançant de plus de `MAX_DRIFT_MS` (5 minutes).
 */
export function createHlcClock(
  deviceId: string,
  nowProvider: () => number = () => Date.now()
): HlcClock {
  const safeDeviceId = validateDeviceId(deviceId);
  let statePhysicalMs = 0;
  let stateCounter = 0;
  let initialized = false;

  const readLocalNow = (): number => validatePhysicalMs(nowProvider());

  return {
    tick(): HlcTimestamp {
      const localNow = readLocalNow();

      if (!initialized) {
        statePhysicalMs = localNow;
        stateCounter = 0;
        initialized = true;
      } else if (localNow > statePhysicalMs) {
        statePhysicalMs = localNow;
        stateCounter = 0;
      } else {
        const next = incrementLogicalCounter(statePhysicalMs, stateCounter);
        statePhysicalMs = next.physicalMs;
        stateCounter = next.counter;
      }

      return formatHlc({
        physicalMs: statePhysicalMs,
        counter: stateCounter,
        deviceId: safeDeviceId,
      });
    },

    receive(remoteHlc: HlcTimestamp): HlcReceiveResult {
      const remote = parseHlc(remoteHlc);
      if (!remote) {
        throw new Error(`Horodatage HLC distant invalide : "${String(remoteHlc)}"`);
      }

      const localNow = readLocalNow();
      const driftMs = remote.physicalMs - localNow;
      const maxAllowedPhysicalMs = Math.min(MAX_HLC_PHYSICAL_MS, localNow + MAX_DRIFT_MS);

      // Garde-fou anti-dérive : plafonnement strict sans empoisonnement futur illimité
      if (remote.physicalMs > localNow + MAX_DRIFT_MS) {
        const cappedPhysicalMs = Math.max(
          initialized ? statePhysicalMs : 0,
          maxAllowedPhysicalMs
        );
        const baseCounter = initialized ? stateCounter : 0;
        const next = incrementLogicalCounter(cappedPhysicalMs, baseCounter);
        statePhysicalMs = next.physicalMs;
        stateCounter = next.counter;
        initialized = true;

        return {
          nextHlc: formatHlc({
            physicalMs: statePhysicalMs,
            counter: stateCounter,
            deviceId: safeDeviceId,
          }),
          driftDetected: true,
          driftMs,
          errorCode: HLC_DRIFT_ERROR_CODE,
        };
      }

      // Fusion HLC standard lorsque le delta distant reste dans la fenêtre tolérée
      const prevPhysical = initialized ? statePhysicalMs : -1;
      const prevCounter = initialized ? stateCounter : 0;
      const nextPhysical = Math.max(prevPhysical, remote.physicalMs, localNow);

      if (nextPhysical === prevPhysical && nextPhysical === remote.physicalMs) {
        const next = incrementLogicalCounter(nextPhysical, Math.max(prevCounter, remote.counter));
        statePhysicalMs = next.physicalMs;
        stateCounter = next.counter;
      } else if (nextPhysical === prevPhysical) {
        const next = incrementLogicalCounter(nextPhysical, prevCounter);
        statePhysicalMs = next.physicalMs;
        stateCounter = next.counter;
      } else if (nextPhysical === remote.physicalMs) {
        const next = incrementLogicalCounter(nextPhysical, remote.counter);
        statePhysicalMs = next.physicalMs;
        stateCounter = next.counter;
      } else {
        statePhysicalMs = localNow;
        stateCounter = 0;
      }

      initialized = true;
      return {
        nextHlc: formatHlc({
          physicalMs: statePhysicalMs,
          counter: stateCounter,
          deviceId: safeDeviceId,
        }),
        driftDetected: false,
        driftMs,
      };
    },

    current(): HlcTimestamp | null {
      if (!initialized) return null;
      return formatHlc({
        physicalMs: statePhysicalMs,
        counter: stateCounter,
        deviceId: safeDeviceId,
      });
    },
  };
}
