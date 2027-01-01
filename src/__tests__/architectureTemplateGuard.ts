/**
 * @file src/__tests__/architectureTemplateGuard.ts
 * @description Validation structurelle des manifestes JSON de templates (`src/templates/`)
 *   alignée strictement sur le schéma unique `CarnetBlueprint` (`src/contracts/plugins.ts`, `F.1`).
 *   Extrait de `architectureGuard.test.ts` afin de maintenir le garde-fou principal < 1 440 lignes.
 */

import type {
  CarnetToneId,
  PriorityCode,
  SystemStatusCode,
  TimeMode,
} from '../contracts/core.ts';
import type { CarnetPublicGroup } from '../contracts/plugins.ts';

const VALID_PUBLIC_GROUPS: ReadonlySet<string> = new Set<CarnetPublicGroup>([
  'particuliers',
  'entreprises',
]);

const VALID_TONE_IDS: ReadonlySet<string> = new Set<CarnetToneId>([
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12',
]);

const VALID_TIME_MODES: ReadonlySet<string> = new Set<TimeMode>([
  'none',
  'date_only',
  'floating',
  'zoned',
]);

const VALID_STATUS_CODES: ReadonlySet<string> = new Set<SystemStatusCode>([
  'active',
  'nouveau',
  'en_attente',
  'bloque',
  'reporte',
  'termine',
  'archivable',
  'supprime',
]);

const VALID_PRIORITY_CODES: ReadonlySet<string> = new Set<PriorityCode>([
  'faible',
  'normale',
  'important',
  'urgent',
  'critique',
  'super',
]);

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => isNonEmptyString(item));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Valide un manifeste JSON brut contre le schéma unique `CarnetBlueprint` (`F.1`).
 * Retourne la liste des violations lisibles (tableau vide si conforme).
 */
export function validateTemplateManifestJson(relPosix: string, rawJson: unknown): string[] {
  if (!isPlainObject(rawJson)) {
    return [`Manifeste template invalide (objet JSON requis) : ${relPosix}`];
  }
  const obj = rawJson;
  const violations: string[] = [];

  if (!isNonEmptyString(obj.templateId)) {
    violations.push(`Manifeste template ${relPosix} : champ "templateId" chaîne non vide obligatoire`);
  }
  if (!isNonEmptyString(obj.titleKey)) {
    violations.push(`Manifeste template ${relPosix} : champ "titleKey" chaîne non vide obligatoire`);
  }
  if (!isNonEmptyString(obj.descriptionKey)) {
    violations.push(`Manifeste template ${relPosix} : champ "descriptionKey" chaîne non vide obligatoire`);
  }
  if (!isNonEmptyString(obj.noticeHtmlId)) {
    violations.push(`Manifeste template ${relPosix} : champ "noticeHtmlId" chaîne non vide obligatoire`);
  }
  if (typeof obj.publicGroup !== 'string' || !VALID_PUBLIC_GROUPS.has(obj.publicGroup)) {
    violations.push(`Manifeste template ${relPosix} : "publicGroup" doit être "particuliers" ou "entreprises"`);
  }
  if (!isNonEmptyString(obj.iconId)) {
    violations.push(`Manifeste template ${relPosix} : champ "iconId" chaîne non vide obligatoire`);
  }
  if (typeof obj.defaultToneId !== 'string' || !VALID_TONE_IDS.has(obj.defaultToneId)) {
    violations.push(`Manifeste template ${relPosix} : "defaultToneId" doit être un identifiant de teinte "1".."12"`);
  }
  if (typeof obj.defaultTimeMode !== 'string' || !VALID_TIME_MODES.has(obj.defaultTimeMode)) {
    violations.push(`Manifeste template ${relPosix} : "defaultTimeMode" doit être un TimeMode valide`);
  }
  if (!isNonEmptyString(obj.defaultViewId)) {
    violations.push(`Manifeste template ${relPosix} : champ "defaultViewId" chaîne non vide obligatoire`);
  }
  if (!isStringArray(obj.allowedViewIds) || obj.allowedViewIds.length === 0) {
    violations.push(`Manifeste template ${relPosix} : "allowedViewIds" doit être un tableau non vide de chaînes`);
  }
  if (!isStringArray(obj.defaultEnabledModules)) {
    violations.push(`Manifeste template ${relPosix} : "defaultEnabledModules" doit être un tableau de chaînes`);
  }
  if (typeof obj.schemaVersion !== 'number' || !Number.isInteger(obj.schemaVersion) || obj.schemaVersion < 1) {
    violations.push(`Manifeste template ${relPosix} : "schemaVersion" doit être un entier >= 1`);
  }

  if (obj.defaultCategoryId !== undefined && obj.defaultCategoryId !== null && typeof obj.defaultCategoryId !== 'string') {
    violations.push(`Manifeste template ${relPosix} : "defaultCategoryId" doit être une chaîne ou null`);
  }
  if (obj.defaultVisibleFieldIds !== undefined && !isStringArray(obj.defaultVisibleFieldIds)) {
    violations.push(`Manifeste template ${relPosix} : "defaultVisibleFieldIds" doit être un tableau de chaînes`);
  }
  if (obj.defaultFields !== undefined && !Array.isArray(obj.defaultFields)) {
    violations.push(`Manifeste template ${relPosix} : "defaultFields" doit être un tableau`);
  }
  if (
    obj.defaultStatus !== undefined &&
    (typeof obj.defaultStatus !== 'string' || !VALID_STATUS_CODES.has(obj.defaultStatus))
  ) {
    violations.push(`Manifeste template ${relPosix} : "defaultStatus" doit être un SystemStatusCode valide`);
  }
  if (
    obj.defaultPriority !== undefined &&
    obj.defaultPriority !== null &&
    (typeof obj.defaultPriority !== 'string' || !VALID_PRIORITY_CODES.has(obj.defaultPriority))
  ) {
    violations.push(`Manifeste template ${relPosix} : "defaultPriority" doit être un PriorityCode valide ou null`);
  }
  if (obj.prefillPrimaryDateOnCreate !== undefined && typeof obj.prefillPrimaryDateOnCreate !== 'boolean') {
    violations.push(`Manifeste template ${relPosix} : "prefillPrimaryDateOnCreate" doit être un booléen`);
  }
  if (obj.i18nPrefix !== undefined && !isNonEmptyString(obj.i18nPrefix)) {
    violations.push(`Manifeste template ${relPosix} : "i18nPrefix" doit être une chaîne non vide`);
  }
  if (obj.hideCompletedByDefault !== undefined && typeof obj.hideCompletedByDefault !== 'boolean') {
    violations.push(`Manifeste template ${relPosix} : "hideCompletedByDefault" doit être un booléen`);
  }
  if (obj.hideArchivableByDefault !== undefined && typeof obj.hideArchivableByDefault !== 'boolean') {
    violations.push(`Manifeste template ${relPosix} : "hideArchivableByDefault" doit être un booléen`);
  }
  if (obj.hideRecurrencesByDefault !== undefined && typeof obj.hideRecurrencesByDefault !== 'boolean') {
    violations.push(`Manifeste template ${relPosix} : "hideRecurrencesByDefault" doit être un booléen`);
  }
  if (obj.tables !== undefined && !Array.isArray(obj.tables)) {
    violations.push(`Manifeste template ${relPosix} : "tables" doit être un tableau`);
  }
  if (obj.requiredCapability !== undefined && !isNonEmptyString(obj.requiredCapability)) {
    violations.push(`Manifeste template ${relPosix} : "requiredCapability" doit être une chaîne non vide`);
  }
  if (obj.unknownFields !== undefined && !isPlainObject(obj.unknownFields)) {
    violations.push(`Manifeste template ${relPosix} : "unknownFields" doit être un objet JSON`);
  }

  return violations;
}
