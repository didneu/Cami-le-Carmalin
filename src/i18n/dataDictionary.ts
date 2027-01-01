/**
 * @file src/i18n/dataDictionary.ts
 * @description Registre central du dictionnaire de données scopé par `(carnetId, tableId?, fieldId)`
 *   (`ARCHITECTURE_TECHNIQUE §12.7`).
 *   - 100 % traduisible pour les champs système, briques et calculs
 *   - Préserve intacts les libellés libres utilisateur (`customLabel` / `customDescription`)
 *   - Strictement « Zéro Trace » pour toute brique inactive ou purgée
 *   - Produit un `DataDictionaryLabelMap` pur sérialisable prêt pour RPC `sync_dictionary_labels`.
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type {
  DataDictionaryEntry,
  DataDictionaryValueType,
  FieldDefinition,
} from '../contracts/extensibility.ts';
import type { DataDictionaryLabelMap, I18nContract } from '../contracts/workers.ts';

/** Portée d'interrogation ou d'export du `DataDictionary`. */
export interface DataDictionaryScope {
  readonly carnetId: UUIDv7 | null;
  readonly tableId?: UUIDv7 | null;
  readonly enabledBriqueIds?: readonly string[];
}

/** Ligne normalisée et triée prête pour `Dictionnaire_donnees.csv` ou l'onglet `Légende`. */
export type DataDictionaryLegendRow = readonly [
  code: string,
  shortLabel: string,
  description: string,
  valueType: DataDictionaryValueType,
  unit: string,
];

/** Contrat du registre central `DataDictionary`. */
export interface DataDictionaryRegistry {
  registerEntry(entry: DataDictionaryEntry): void;
  registerEntries(entries: readonly DataDictionaryEntry[]): void;
  registerFieldsFromDefinitions(
    carnetId: UUIDv7,
    fields: readonly FieldDefinition[],
    tableId?: UUIDv7 | null
  ): void;
  purgeBriqueEntries(carnetId: UUIDv7, briqueId: string): number;
  purgeCarnetEntries(carnetId: UUIDv7): number;
  removeEntry(carnetId: UUIDv7 | null, fieldId: string, tableId?: UUIDv7 | null): boolean;
  listEntries(scope: DataDictionaryScope): DataDictionaryEntry[];
  resolveLabelMap(scope: DataDictionaryScope): DataDictionaryLabelMap;
  exportLegendRows(scope: DataDictionaryScope): DataDictionaryLegendRow[];
}

function coreEntry(
  fieldId: string,
  keySuffix: string,
  shortLabelFallback: string,
  descriptionFallback: string,
  valueType: DataDictionaryValueType
): DataDictionaryEntry {
  return {
    carnetId: null,
    tableId: null,
    fieldId,
    sourceKind: 'core',
    shortLabelKey: `dictionary.core.${keySuffix}.label`,
    shortLabelFallback,
    descriptionKey: `dictionary.core.${keySuffix}.description`,
    descriptionFallback,
    valueType,
  };
}

/** Champs système `core` communs à tout Carnet. */
export const CORE_DICTIONARY_ENTRIES: readonly DataDictionaryEntry[] = [
  coreEntry('id', 'id', 'ID', "Identifiant unique immuable de l'élément ou du sous-élément.", 'text'),
  coreEntry('title', 'title', 'Titre', "Intitulé principal de l'élément ou du sous-élément.", 'text'),
  coreEntry('description', 'description', 'Description', "Résumé court et contexte directement visible dans l'élément.", 'long_text'),
  coreEntry('status', 'status', 'Statut', "Statut système d'avancement parmi les 8 états verrouillés.", 'status'),
  coreEntry('priority', 'priority', 'Priorité', "Niveau de priorité de l'élément (non prioritaire ou de Faible à Super Critique).", 'priority'),
  coreEntry('start_local', 'start_local', 'Début', 'Date ou heure locale de début planifiée.', 'datetime'),
  coreEntry('end_local', 'end_local', 'Fin', 'Date ou heure locale de fin planifiée.', 'datetime'),
  coreEntry('due_local', 'due_local', 'Échéance', "Date ou heure locale d'échéance attendue.", 'datetime'),
  coreEntry('reminders', 'reminders', 'Rappels', 'Liste des rappels locaux configurés pour cet élément.', 'text'),
  coreEntry('parent_id', 'parent_id', 'Élément parent', "Identifiant de l'élément parent dans l'arborescence hiérarchique.", 'text'),
  coreEntry('created_at_ms', 'created_at', 'Créé le', "Date et heure de création de l'élément.", 'datetime'),
  coreEntry('updated_at_ms', 'updated_at', 'Modifié le', "Date et heure de dernière modification de l'élément.", 'datetime'),
  coreEntry('notes', 'notes', 'Notes', "Notes détaillées et observations libres de l'élément.", 'long_text'),
  coreEntry(
    'recurrence_origin_key',
    'recurrence_origin_key',
    'Clé de récurrence',
    "Clé canonique rattachant l'occurrence matérialisée à sa série récurrente d'origine.",
    'text'
  ),
];

function makeCompositeKey(carnetId: UUIDv7 | null, tableId: UUIDv7 | null | undefined, fieldId: string): string {
  return `${carnetId ?? '*'}::${tableId ?? '*'}::${fieldId}`;
}

function entryOutputKey(scope: DataDictionaryScope, entry: DataDictionaryEntry): string {
  return scope.tableId === undefined && entry.tableId !== null && entry.tableId !== undefined
    ? `${entry.tableId}::${entry.fieldId}`
    : entry.fieldId;
}

function resolveTranslatedText(
  i18nService: I18nContract,
  key: string | undefined,
  fallback: string | undefined,
  preserveUserLiteral: boolean,
  defaultLabel: string
): string {
  if (preserveUserLiteral) {
    if (typeof fallback === 'string' && fallback.length > 0) return fallback;
    if (typeof key === 'string' && key.length > 0) {
      const translated = i18nService.t(key);
      return translated !== key ? translated : defaultLabel;
    }
    return defaultLabel;
  }
  if (typeof key === 'string' && key.length > 0) {
    const translated = i18nService.t(key);
    if (translated !== key && translated.length > 0) return translated;
  }
  return typeof fallback === 'string' && fallback.length > 0 ? fallback : defaultLabel;
}

function normalizeBriqueBaseId(rawKey: string): string {
  const sepIndex = rawKey.indexOf(':');
  return sepIndex === -1 ? rawKey : rawKey.slice(0, sepIndex);
}

function isEntryVisibleInScope(
  entry: DataDictionaryEntry,
  scope: DataDictionaryScope,
  enabledBriques: ReadonlySet<string>
): boolean {
  if (entry.carnetId !== null && entry.carnetId !== scope.carnetId) return false;
  if (scope.tableId === null) {
    if (entry.tableId !== null && entry.tableId !== undefined) return false;
  } else if (scope.tableId !== undefined) {
    if (entry.tableId !== null && entry.tableId !== undefined && entry.tableId !== scope.tableId) return false;
  }
  if (entry.sourceKind === 'brique') {
    if (!entry.briqueId) return false;
    const baseId = normalizeBriqueBaseId(entry.briqueId);
    if (!enabledBriques.has(entry.briqueId) && !enabledBriques.has(baseId)) {
      return false;
    }
  }
  return true;
}

function scopeSpecificityScore(entry: DataDictionaryEntry): number {
  return (entry.carnetId !== null ? 2 : 0) + (entry.tableId !== null && entry.tableId !== undefined ? 1 : 0);
}

/** Instancie un registre central `DataDictionary` scopé et strictement Zéro Trace. */
export function createDataDictionary(i18nService: I18nContract): DataDictionaryRegistry {
  const entriesByKey = new Map<string, DataDictionaryEntry>();

  function registerEntry(entry: DataDictionaryEntry): void {
    const normalized: DataDictionaryEntry = { ...entry, tableId: entry.tableId ?? null };
    entriesByKey.set(makeCompositeKey(normalized.carnetId, normalized.tableId, normalized.fieldId), normalized);
  }

  function registerEntries(entries: readonly DataDictionaryEntry[]): void {
    for (const entry of entries) registerEntry(entry);
  }

  registerEntries(CORE_DICTIONARY_ENTRIES);

  function registerFieldsFromDefinitions(
    carnetId: UUIDv7,
    fields: readonly FieldDefinition[],
    tableId: UUIDv7 | null = null
  ): void {
    for (const field of fields) {
      const resolvedTableId = field.tableId ?? tableId ?? null;
      const hasCustomLabel = typeof field.customLabel === 'string' && field.customLabel.trim().length > 0;
      const hasCustomDesc =
        typeof field.customDescription === 'string' && field.customDescription.trim().length > 0;
      const sourceKind: DataDictionaryEntry['sourceKind'] = field.briqueId
        ? 'brique'
        : field.formulaAst || field.type === 'formula' || field.type === 'lookup' || field.type === 'rollup'
          ? 'computed'
          : 'custom';

      registerEntry({
        carnetId,
        tableId: resolvedTableId,
        fieldId: field.fieldId,
        sourceKind,
        ...(field.briqueId ? { briqueId: field.briqueId } : {}),
        ...(hasCustomLabel ? {} : field.labelKey ? { shortLabelKey: field.labelKey } : {}),
        ...(field.customLabel !== undefined ? { shortLabelFallback: field.customLabel } : {}),
        ...(hasCustomDesc ? {} : field.descriptionKey ? { descriptionKey: field.descriptionKey } : {}),
        ...(field.customDescription !== undefined ? { descriptionFallback: field.customDescription } : {}),
        valueType: field.type,
        ...(field.unit !== undefined ? { unit: field.unit } : {}),
      });
    }
  }

  function purgeBriqueEntries(carnetId: UUIDv7, briqueId: string): number {
    let purgedCount = 0;
    const targetBase = normalizeBriqueBaseId(briqueId);
    const isExactInstance = briqueId.includes(':');
    for (const [key, entry] of entriesByKey.entries()) {
      if (entry.sourceKind !== 'brique' || entry.carnetId !== carnetId || !entry.briqueId) continue;
      const matches = isExactInstance
        ? entry.briqueId === briqueId
        : entry.briqueId === briqueId || normalizeBriqueBaseId(entry.briqueId) === targetBase;
      if (matches) {
        entriesByKey.delete(key);
        purgedCount += 1;
      }
    }
    return purgedCount;
  }

  function purgeCarnetEntries(carnetId: UUIDv7): number {
    let purgedCount = 0;
    for (const [key, entry] of entriesByKey.entries()) {
      if (entry.carnetId === carnetId) {
        entriesByKey.delete(key);
        purgedCount += 1;
      }
    }
    return purgedCount;
  }

  function removeEntry(carnetId: UUIDv7 | null, fieldId: string, tableId: UUIDv7 | null = null): boolean {
    let removed = false;
    for (const [key, entry] of entriesByKey.entries()) {
      if (
        entry.carnetId === carnetId &&
        entry.fieldId === fieldId &&
        (entry.tableId ?? null) === (tableId ?? null)
      ) {
        entriesByKey.delete(key);
        removed = true;
      }
    }
    return removed;
  }

  function listEntries(scope: DataDictionaryScope): DataDictionaryEntry[] {
    const enabledBriques = new Set<string>();
    for (const rawKey of scope.enabledBriqueIds ?? []) {
      enabledBriques.add(rawKey);
      enabledBriques.add(normalizeBriqueBaseId(rawKey));
    }
    const matched: DataDictionaryEntry[] = [];
    for (const entry of entriesByKey.values()) {
      if (isEntryVisibleInScope(entry, scope, enabledBriques)) matched.push(entry);
    }
    matched.sort((a, b) => {
      const scoreDiff = scopeSpecificityScore(a) - scopeSpecificityScore(b);
      if (scoreDiff !== 0) return scoreDiff;
      const tableDiff = (a.tableId ?? '').localeCompare(b.tableId ?? '');
      return tableDiff !== 0 ? tableDiff : a.fieldId.localeCompare(b.fieldId);
    });
    return matched;
  }

  function resolveEntryText(entry: DataDictionaryEntry): { shortLabel: string; description: string } {
    const isUserCustom =
      entry.sourceKind === 'custom' ||
      entry.sourceKind === 'user_module' ||
      (entry.shortLabelKey === undefined && typeof entry.shortLabelFallback === 'string');
    const isCustomDesc =
      entry.sourceKind === 'custom' ||
      entry.sourceKind === 'user_module' ||
      (entry.descriptionKey === undefined && typeof entry.descriptionFallback === 'string');

    return {
      shortLabel: resolveTranslatedText(i18nService, entry.shortLabelKey, entry.shortLabelFallback, isUserCustom, entry.fieldId),
      description: resolveTranslatedText(i18nService, entry.descriptionKey, entry.descriptionFallback, isCustomDesc, ''),
    };
  }

  function resolveLabelMap(scope: DataDictionaryScope): DataDictionaryLabelMap {
    const labelMap: Record<string, { readonly shortLabel: string; readonly description: string }> = {};
    for (const entry of listEntries(scope)) {
      labelMap[entryOutputKey(scope, entry)] = resolveEntryText(entry);
    }
    return labelMap;
  }

  function exportLegendRows(scope: DataDictionaryScope): DataDictionaryLegendRow[] {
    const deduped = new Map<string, DataDictionaryEntry>();
    for (const entry of listEntries(scope)) deduped.set(entryOutputKey(scope, entry), entry);

    const rows: DataDictionaryLegendRow[] = [];
    for (const [outKey, entry] of deduped.entries()) {
      const resolved = resolveEntryText(entry);
      const code = scope.tableId === undefined && entry.tableId ? `${entry.tableId}.${entry.fieldId}` : outKey;
      rows.push([code, resolved.shortLabel, resolved.description, entry.valueType, entry.unit ?? '']);
    }
    rows.sort((a, b) => a[0].localeCompare(b[0], 'fr'));
    return rows;
  }

  return {
    registerEntry,
    registerEntries,
    registerFieldsFromDefinitions,
    purgeBriqueEntries,
    purgeCarnetEntries,
    removeEntry,
    listEntries,
    resolveLabelMap,
    exportLegendRows,
  };
}

const BACKUP_CSV_SIMPLE_KEYS: readonly string[] = [
  'status.active',
  'status.nouveau',
  'status.en_attente',
  'status.bloque',
  'status.reporte',
  'status.termine',
  'status.archivable',
  'status.supprime',
  'priority.faible',
  'priority.normale',
  'priority.important',
  'priority.urgent',
  'priority.critique',
  'priority.super',
  'export.csv.transversal',
  'export.csv.bool_yes',
  'export.csv.bool_no',
  'export.csv.deleted_target_suffix',
  'export.csv.dict_col_file',
  'export.csv.dict_col_column',
  'export.csv.dict_col_key',
  'export.csv.dict_col_desc',
  'export.csv.space_kind_carnet',
  'export.csv.space_kind_meta_carnet',
  'export.csv.space_kind_user_profile',
  'export.csv.space_kind_user_blueprint',
  'export.csv.space_kind_user_module',
  'export.csv.space_kind_shared_catalog',
  'export.csv.space_kind_app_global_preferences',
  'export.csv.record_kind_element',
  'export.csv.record_kind_person_physical',
  'export.csv.record_kind_person_legal',
  'export.csv.record_kind_shared_resource',
  'export.csv.readme_title',
  'export.csv.readme_created_at',
  'export.csv.readme_section_content',
  'export.csv.readme_item_data',
  'export.csv.readme_item_csv',
  'export.csv.readme_section_restore',
  'export.csv.readme_restore_step1',
  'export.csv.readme_restore_step2',
  'export.csv.readme_vault_excl_title',
  'export.csv.readme_vault_excl_line1',
  'export.csv.readme_vault_excl_line2',
  'export.csv.readme_vault_incl_title',
  'export.csv.readme_vault_incl_line1',
];

const BACKUP_CSV_COL_PAIRS: ReadonlyArray<readonly [string, string, string]> = [
  ['space.id', 'export.csv.col_space_id_label', 'export.csv.col_space_id_desc'],
  ['space.name', 'export.csv.col_space_name_label', 'export.csv.col_space_name_desc'],
  ['space.kind', 'export.csv.col_space_kind_label', 'export.csv.col_space_kind_desc'],
  ['space.template_id', 'export.csv.col_space_template_label', 'export.csv.col_space_template_desc'],
  ['record.owner_carnet_id', 'export.csv.col_record_owner_carnet_label', 'export.csv.col_record_owner_carnet_desc'],
  ['record.kind', 'export.csv.col_record_kind_label', 'export.csv.col_record_kind_desc'],
  ['record.archived_at_ms', 'export.csv.col_record_archived_at_label', 'export.csv.col_record_archived_at_desc'],
  ['record.trashed_at_ms', 'export.csv.col_record_trashed_at_label', 'export.csv.col_record_trashed_at_desc'],
  ['link.id', 'export.csv.col_link_id_label', 'export.csv.col_link_id_desc'],
  ['link.scope_carnet_id', 'export.csv.col_link_scope_label', 'export.csv.col_link_scope_desc'],
  ['link.source_id', 'export.csv.col_link_source_label', 'export.csv.col_link_source_desc'],
  ['link.relation_type', 'export.csv.col_link_type_label', 'export.csv.col_link_type_desc'],
  ['link.target_id', 'export.csv.col_link_target_label', 'export.csv.col_link_target_desc'],
];

/**
 * Construit la carte complète des libellés i18n destinés à la couche CSV humaine et `LISEZ-MOI.txt`
 * (permet `0` libellé FR en dur dans `src/data-engine/backupZipCsvHelpers.ts`, `C5-12`).
 */
export function buildBackupCsvI18nLabels(i18nService: I18nContract): DataDictionaryLabelMap {
  const out: Record<string, { readonly shortLabel: string; readonly description: string }> = {};
  for (const key of BACKUP_CSV_SIMPLE_KEYS) {
    out[key] = { shortLabel: i18nService.t(key), description: '' };
  }
  for (const [dictKey, labelKey, descKey] of BACKUP_CSV_COL_PAIRS) {
    out[dictKey] = {
      shortLabel: i18nService.t(labelKey),
      description: i18nService.t(descKey),
    };
  }
  return out;
}
