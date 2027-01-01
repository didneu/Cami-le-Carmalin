/**
 * @file src/compute/moduleKeyUtils.ts
 * @description Source unique runtime des identifiants multi-instances (`Option M1`),
 *   des 12 briques socles `alwaysActive`, des facettes protégées non purgeables et
 *   des garde-fous Fail-Closed partagés par `data-engine` et `kernel` (`I.4`, `I.5`).
 */

import type { HideRecurrencesByDefaultSetting } from '../contracts/core.ts';
import type { AlwaysActiveBriqueId } from '../contracts/entitlements.ts';
import type { CarnetBlueprint } from '../contracts/plugins.ts';

/**
 * Valeur canonique unique par défaut du masquage des récurrences (`C6-3`).
 * Préserve `src/contracts/` à `0` octet runtime tout en éliminant toute duplication.
 */
export const DEFAULT_HIDE_RECURRENCES_BY_DEFAULT: HideRecurrencesByDefaultSetting = true;

/** Résout la politique de masquage par défaut des récurrences avec repli canonique (`C6-3`). */
export function resolveHideRecurrencesByDefault(value: unknown): boolean {
  return typeof value === 'boolean' ? value : DEFAULT_HIDE_RECURRENCES_BY_DEFAULT;
}

/**
 * Résout le pré-remplissage de la Date principale à la création depuis un `CarnetBlueprint` (`Q10`).
 * Vaut strictement `false` par défaut afin d'éviter toute fuite hors Carnets datés (ex. Carnet `#1`).
 */
export function resolvePrefillPrimaryDateOnCreate(
  blueprint: Partial<CarnetBlueprint> | null | undefined
): boolean {
  return blueprint?.prefillPrimaryDateOnCreate === true;
}

/** Liste canonique gelée des 12 briques socles obligatoires (`alwaysActive: true`). */
export const ALWAYS_ACTIVE_BRIQUE_IDS: readonly AlwaysActiveBriqueId[] = Object.freeze([
  'wbs',
  'statuts',
  'filtres',
  'medias',
  'corbeille',
  'archivage',
  'annuaires',
  'ics',
  'deduplication',
  'progress-feedback',
  'tableur-impression-html',
  'interactive-entities',
]);

const ALWAYS_ACTIVE_BRIQUE_SET: ReadonlySet<string> = new Set(ALWAYS_ACTIVE_BRIQUE_IDS);

/**
 * Ensemble canonique des clés de facettes strictement protégées contre toute purge
 * `Option B` (`core`, `custom`, `__unknown_fields__` et les 12 briques `alwaysActive`).
 */
export const PROTECTED_NON_PURGEABLE_FACET_KEYS: ReadonlySet<string> = new Set([
  'core',
  'custom',
  '__unknown_fields__',
  ...ALWAYS_ACTIVE_BRIQUE_IDS,
]);

/** Ensemble des clés de facettes réservées aux briques natives du socle. */
export const RESERVED_NATIVE_FACET_KEYS: ReadonlySet<string> = new Set([
  'core',
  'statuts',
  'priorites',
  'categories',
  'recurrences',
  'durees',
  'etats_personnalises',
  'planification-capacite',
  'acteurs',
]);

/**
 * Ensemble extensible des briques éligibles à la multi-instanciation uniforme `Option M1`
 * (`instanceId = '<briqueId>:<uuidv7>'` dès la 1re instance).
 */
export const MULTI_INSTANCE_BRIQUE_IDS: ReadonlySet<string> = new Set([
  'etats_personnalises',
  'categories',
  'etiquettes',
  'listes_choix',
  'champs_libres',
  'finance',
  'checklists',
]);

/** Résultat structuré de l'analyse d'une clé de module ou d'instance `Option M1`. */
export interface ParsedBriqueModuleKey {
  readonly briqueId: string;
  readonly instanceId: string | null;
  readonly fullKey: string;
  readonly isValid: boolean;
}

/** Résultat du garde-fou Fail-Closed de purge ciblée d'une brique ou instance. */
export type PurgeableBriqueTargetResult =
  | {
      readonly ok: true;
      readonly briqueId: string;
      readonly instanceId: string | null;
      readonly facetKey: string;
    }
  | {
      readonly ok: false;
      readonly reason: string;
    };

const BRIQUE_ID_SEGMENT_REGEX = /^[a-z][a-z0-9_-]{0,63}$/;
const INSTANCE_UUID_SEGMENT_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const BRIQUE_CAPABILITY_PREFIX = 'brique:';

function makeInvalidParsedKey(): ParsedBriqueModuleKey {
  return {
    briqueId: '',
    instanceId: null,
    fullKey: '',
    isValid: false,
  };
}

/**
 * Analyse et valide une clé de module (`'priorites'`) ou d'instance multi-instance
 * (`'etats_personnalises:01950000-0000-7000-8000-000000000001'`).
 * Rejette chaîne vide, espaces et tout caractère non sûr (`;`, `%`, `'`, `..`, `/`).
 */
export function parseBriqueModuleKey(rawKey: string): ParsedBriqueModuleKey {
  if (typeof rawKey !== 'string' || rawKey.length === 0) {
    return makeInvalidParsedKey();
  }
  if (rawKey !== rawKey.trim() || rawKey.includes('..')) {
    return makeInvalidParsedKey();
  }

  const colonIdx = rawKey.indexOf(':');
  if (colonIdx === -1) {
    if (!BRIQUE_ID_SEGMENT_REGEX.test(rawKey)) {
      return makeInvalidParsedKey();
    }
    return {
      briqueId: rawKey,
      instanceId: null,
      fullKey: rawKey,
      isValid: true,
    };
  }

  if (rawKey.indexOf(':', colonIdx + 1) !== -1) {
    return makeInvalidParsedKey();
  }

  const briqueId = rawKey.slice(0, colonIdx);
  const instanceSuffix = rawKey.slice(colonIdx + 1);
  if (
    !BRIQUE_ID_SEGMENT_REGEX.test(briqueId) ||
    !INSTANCE_UUID_SEGMENT_REGEX.test(instanceSuffix)
  ) {
    return makeInvalidParsedKey();
  }

  return {
    briqueId,
    instanceId: rawKey,
    fullKey: rawKey,
    isValid: true,
  };
}

/**
 * Extrait le `briqueId` canonique depuis une capacité (`'brique:priorites'`,
 * `'brique:etats_personnalises:<uuid>'`) ou une clé de module directe.
 * Retourne `null` si l'identifiant est invalide ou sauvage (`'brique:*'`).
 */
export function extractBriqueIdFromCapability(cap: string): string | null {
  if (typeof cap !== 'string' || cap.length === 0) {
    return null;
  }
  const normalized = cap.startsWith(BRIQUE_CAPABILITY_PREFIX)
    ? cap.slice(BRIQUE_CAPABILITY_PREFIX.length)
    : cap;
  const parsed = parseBriqueModuleKey(normalized);
  return parsed.isValid ? parsed.briqueId : null;
}

/**
 * Construit une clé d'instance `Option M1` (`'<briqueId>:<instanceUuid>'`)
 * en validant strictement les deux segments. Lève une erreur explicite sinon.
 */
export function buildBriqueInstanceKey(briqueId: string, instanceUuid: string): string {
  if (typeof briqueId !== 'string' || !BRIQUE_ID_SEGMENT_REGEX.test(briqueId)) {
    throw new Error(`Identifiant de brique invalide : "${String(briqueId)}"`);
  }
  if (typeof instanceUuid !== 'string' || !INSTANCE_UUID_SEGMENT_REGEX.test(instanceUuid)) {
    throw new Error(`Identifiant d'instance invalide : "${String(instanceUuid)}"`);
  }
  return `${briqueId}:${instanceUuid}`;
}

/** Indique si la clé ou capacité correspond à l'une des 12 briques socles `alwaysActive`. */
export function isAlwaysActiveBrique(keyOrId: string): boolean {
  const briqueId = extractBriqueIdFromCapability(keyOrId);
  return briqueId !== null && ALWAYS_ACTIVE_BRIQUE_SET.has(briqueId);
}

/** Indique si la clé correspond à une facette protégée non purgeable (`Option B`). */
export function isProtectedFacetKey(keyOrId: string): boolean {
  if (typeof keyOrId !== 'string' || keyOrId.length === 0) {
    return false;
  }
  if (PROTECTED_NON_PURGEABLE_FACET_KEYS.has(keyOrId)) {
    return true;
  }
  const briqueId = extractBriqueIdFromCapability(keyOrId);
  return briqueId !== null && PROTECTED_NON_PURGEABLE_FACET_KEYS.has(briqueId);
}

/** Indique si la brique supporte la multi-instanciation uniforme `Option M1`. */
export function isMultiInstanceBrique(briqueId: string): boolean {
  const resolved = extractBriqueIdFromCapability(briqueId);
  return resolved !== null && MULTI_INSTANCE_BRIQUE_IDS.has(resolved);
}

/**
 * Indique si une liste `enabledModules` active la brique demandée
 * (clé nue `briqueId` ou instance `Option M1` `briqueId:<uuid>`).
 */
export function hasEnabledModulePrefix(
  enabledModules: readonly string[] | undefined,
  briqueId: string
): boolean {
  if (!Array.isArray(enabledModules) || !briqueId) {
    return false;
  }
  const prefix = `${briqueId}:`;
  return enabledModules.some((entry) => entry === briqueId || entry.startsWith(prefix));
}

/**
 * Indique si un espace (`CanonicalSpace`) active la brique demandée via `payload.enabledModules`.
 */
export function spaceHasEnabledModulePrefix(
  space: { readonly payload?: Record<string, unknown> } | null | undefined,
  briqueId: string
): boolean {
  const raw = space?.payload?.enabledModules;
  if (!Array.isArray(raw)) {
    return false;
  }
  const enabledModules = raw.filter((item): item is string => typeof item === 'string');
  return hasEnabledModulePrefix(enabledModules, briqueId);
}

/**
 * Garde Fail-Closed centralisée pour toute purge ciblée `Option B`
 * (réutilisée dans `recordsRepository.ts` ET `commandBusBriquesAndTrash.ts`) :
 * - rejette toute clé vide ou syntaxiquement invalide ;
 * - rejette toute facette protégée (`PROTECTED_NON_PURGEABLE_FACET_KEYS`) ;
 * - rejette les 12 briques `alwaysActive` ;
 * - rejette tout `briqueId` nu d'une brique multi-instance sans suffixe `:<uuid>`.
 */
export function assertPurgeableBriqueTarget(targetKey: string): PurgeableBriqueTargetResult {
  if (typeof targetKey !== 'string' || targetKey.length === 0) {
    return {
      ok: false,
      reason: 'VALIDATION_ERROR: clé de brique cible vide ou invalide.',
    };
  }

  if (PROTECTED_NON_PURGEABLE_FACET_KEYS.has(targetKey)) {
    return {
      ok: false,
      reason: `VALIDATION_ERROR: la facette protégée "${targetKey}" ne peut pas être purgée.`,
    };
  }

  const parsed = parseBriqueModuleKey(targetKey);
  if (!parsed.isValid) {
    return {
      ok: false,
      reason: `VALIDATION_ERROR: format de clé de brique invalide "${targetKey}".`,
    };
  }

  if (ALWAYS_ACTIVE_BRIQUE_SET.has(parsed.briqueId)) {
    return {
      ok: false,
      reason: `VALIDATION_ERROR: la brique socle obligatoire "${parsed.briqueId}" ne peut pas être purgée.`,
    };
  }

  if (PROTECTED_NON_PURGEABLE_FACET_KEYS.has(parsed.briqueId)) {
    return {
      ok: false,
      reason: `VALIDATION_ERROR: la facette protégée "${parsed.briqueId}" ne peut pas être purgée.`,
    };
  }

  if (MULTI_INSTANCE_BRIQUE_IDS.has(parsed.briqueId) && parsed.instanceId === null) {
    return {
      ok: false,
      reason: `VALIDATION_ERROR: la brique multi-instance "${parsed.briqueId}" exige un instanceId explicite (<briqueId>:<uuid>).`,
    };
  }

  return {
    ok: true,
    briqueId: parsed.briqueId,
    instanceId: parsed.instanceId,
    facetKey: parsed.fullKey,
  };
}
