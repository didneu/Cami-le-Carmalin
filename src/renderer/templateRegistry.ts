/**
 * @file src/renderer/templateRegistry.ts
 * @description Registre déclaratif et fabrique générique de Carnets à partir de blueprints JSON :
 *   - `listRegisteredTemplates()` (`C4-14`, zéro référence `#1` en dur) ;
 *   - isolation Zéro Trace `defaultPriority` (`C4-15`), `access` objet `CarnetAccessRule` valide,
 *     `trashPolicy`/`archivePolicy` alignés (`C4-2`/`C4-15`), `DEFAULT_HIDE_RECURRENCES_BY_DEFAULT` (`C6-3`) ;
 *   - modale de notice utilisant `blueprint.i18nPrefix` (`C4-14`) et `createButton()` avec démontage (`C4-12`).
 */

import type {
  CarnetToneId, JsonObject, JsonValue, TimeMode, UUIDv7,
} from '../contracts/core.ts';
import type { CarnetBlueprint } from '../contracts/plugins.ts';
import type { CarnetAccessRule, FieldDefinition } from '../contracts/extensibility.ts';
import {
  buildBriqueInstanceKey,
  DEFAULT_HIDE_RECURRENCES_BY_DEFAULT,
  hasEnabledModulePrefix,
  isMultiInstanceBrique,
} from '../compute/moduleKeyUtils.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { i18n } from '../i18n/i18n.ts';

export type TemplateBlueprintLoader = () => Promise<CarnetBlueprint>;

export interface RegisteredTemplateDescriptor {
  readonly templateId: string;
  readonly titleKey?: string;
  readonly descriptionKey?: string;
  readonly iconId?: string;
  readonly defaultToneId?: CarnetToneId;
  readonly i18nPrefix?: string;
  readonly loaded: boolean;
}

export interface CreateCarnetFromBlueprintOptions {
  readonly name?: string;
  readonly generateUuid?: () => UUIDv7;
  readonly customFields?: readonly FieldDefinition[];
  readonly categoryId?: string | null;
  readonly iconId?: string;
  readonly toneId?: CarnetToneId;
  readonly timeMode?: TimeMode;
  readonly defaultViewId?: string;
  readonly access?: CarnetAccessRule;
}

export interface CreatedCarnetFromBlueprint {
  readonly spaceId: UUIDv7;
  readonly payload: JsonObject;
  readonly name: string;
  readonly templateId: string;
  readonly instanceKeys: readonly string[];
}

const templateLoaders = new Map<string, TemplateBlueprintLoader>();
const cachedBlueprints = new Map<string, CarnetBlueprint>();

/** Enregistre un chargeur paresseux pour un manifeste de template donné. */
export function registerTemplateLoader(
  templateId: string,
  loader: TemplateBlueprintLoader
): void {
  templateLoaders.set(templateId, loader);
}

/** Enregistre directement un blueprint en mémoire (synchrone / préchargé). */
export function registerTemplateBlueprint(blueprint: CarnetBlueprint): void {
  cachedBlueprints.set(blueprint.templateId, blueprint);
}

/** Charge un blueprint par son identifiant (cache mémoire ou chargeur paresseux). */
export async function loadTemplateBlueprint(
  templateId: string
): Promise<CarnetBlueprint | null> {
  const cached = cachedBlueprints.get(templateId);
  if (cached) return cached;
  const loader = templateLoaders.get(templateId);
  if (!loader) return null;
  try {
    const raw = await loader();
    const hasDefault = raw && typeof raw === 'object' && 'default' in raw;
    const resolved = (hasDefault ? (raw as { default: CarnetBlueprint }).default : raw) as CarnetBlueprint;
    cachedBlueprints.set(templateId, resolved);
    return resolved;
  } catch {
    return null;
  }
}

/** Liste l'ensemble des identifiants de modèles enregistrés (statiques et paresseux). */
export function listRegisteredTemplateIds(): string[] {
  const allIds = new Set<string>([
    ...cachedBlueprints.keys(),
    ...templateLoaders.keys(),
  ]);
  return Array.from(allIds).sort();
}

/** Liste les descripteurs de tous les modèles enregistrés sans précharger leurs JSON (`C4-14`). */
export function listRegisteredTemplates(): RegisteredTemplateDescriptor[] {
  return listRegisteredTemplateIds().map((templateId) => {
    const bp = cachedBlueprints.get(templateId);
    if (!bp) {
      return { templateId, loaded: false };
    }
    return {
      templateId,
      titleKey: bp.titleKey,
      descriptionKey: bp.descriptionKey,
      iconId: bp.iconId,
      defaultToneId: bp.defaultToneId,
      ...(bp.i18nPrefix ? { i18nPrefix: bp.i18nPrefix } : {}),
      loaded: true,
    };
  });
}

/** Réinitialise le registre des templates (utile pour l'isolation des tests unitaires). */
export function clearTemplateRegistry(): void {
  templateLoaders.clear();
  cachedBlueprints.clear();
}

/**
 * Instancie un Carnet prêt pour `spaces` à partir d'un blueprint (`Option M1`, `C4-2`, `C4-15`).
 * - N'écrit `defaultPriority` que si `'priorites'` est actif (Zéro Trace `C4-15`).
 * - Initialise `access` en objet `CarnetAccessRule` valide (`visibility: 'private'`).
 * - Aligne `trashPolicy` et `archivePolicy` sur les contrats canoniques (`C4-2`, `C4-15`).
 */
export function createCarnetFromBlueprint(
  blueprint: CarnetBlueprint,
  opts: CreateCarnetFromBlueprintOptions = {}
): CreatedCarnetFromBlueprint {
  const uuidGen = opts.generateUuid ?? generateUuidV7;
  const spaceId = uuidGen();

  const rawName = opts.name?.trim();
  const fallbackName = i18n.t(blueprint.titleKey);
  const name = rawName && rawName.length > 0 ? rawName : fallbackName;

  const instanceKeys: string[] = [];
  for (const moduleKey of blueprint.defaultEnabledModules) {
    if (isMultiInstanceBrique(moduleKey) && !moduleKey.includes(':')) {
      instanceKeys.push(buildBriqueInstanceKey(moduleKey, uuidGen()));
    } else {
      instanceKeys.push(moduleKey);
    }
  }

  const customFields = opts.customFields ?? blueprint.defaultFields ?? [];
  const hasPriorites = hasEnabledModulePrefix(instanceKeys, 'priorites');
  const accessRule: CarnetAccessRule = opts.access ?? {
    visibility: 'private',
    ownerUserId: null,
    acl: {},
  };

  const payload: JsonObject = {
    templateId: blueprint.templateId,
    iconId: opts.iconId ?? blueprint.iconId,
    toneId: opts.toneId ?? blueprint.defaultToneId,
    categoryId: opts.categoryId !== undefined ? opts.categoryId : (blueprint.defaultCategoryId ?? null),
    defaultViewId: opts.defaultViewId ?? blueprint.defaultViewId,
    allowedViewIds: Array.from(blueprint.allowedViewIds),
    defaultTimeMode: opts.timeMode ?? blueprint.defaultTimeMode,
    defaultVisibleFieldIds: blueprint.defaultVisibleFieldIds ? Array.from(blueprint.defaultVisibleFieldIds) : [],
    enabledModules: Array.from(instanceKeys),
    defaultStatus: blueprint.defaultStatus ?? 'active',
    ...(hasPriorites ? { defaultPriority: blueprint.defaultPriority ?? 'normale' } : {}),
    hideCompletedByDefault: blueprint.hideCompletedByDefault ?? true,
    hideArchivableByDefault: blueprint.hideArchivableByDefault ?? true,
    hideRecurrencesByDefault: blueprint.hideRecurrencesByDefault ?? DEFAULT_HIDE_RECURRENCES_BY_DEFAULT,
    noticeHtmlId: blueprint.noticeHtmlId,
    schemaVersion: blueprint.schemaVersion ?? 1,
    access: accessRule as unknown as JsonObject,
    customFields: customFields as unknown as JsonValue[],
    tables: blueprint.tables ? Array.from(blueprint.tables) as unknown as JsonValue[] : [],
    savedViews: [],
    trashPolicy: {
      autoPurgeDays: null,
      warnMediaThresholdMb: 50,
      warnItemsThreshold: 200,
    },
    archivePolicy: {
      includeArchivesInSearchByDefault: false,
      autoSuggestAfterDays: null,
      coldMediaOffloadEnabled: false,
      requireSealForProbativeRecords: false,
    },
    settings: {},
  };

  return {
    spaceId,
    payload,
    name,
    templateId: blueprint.templateId,
    instanceKeys,
  };
}

/**
 * Alias explicite aligné sur la terminologie d'audit (`C4-15`).
 */
export const instantiateSpaceFromBlueprint = createCarnetFromBlueprint;
