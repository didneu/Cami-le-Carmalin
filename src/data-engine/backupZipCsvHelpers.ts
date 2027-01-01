/**
 * @file src/data-engine/backupZipCsvHelpers.ts
 * @description Helpers de génération de la couche humaine (`LISEZ-MOI.txt` et `lecture_humaine/*.csv`)
 *   extraits de `backupZipExporter.ts` (`C5-12`, `C6-1`) :
 *   - échappement RFC 4180 (`;`, UTF-8 BOM) et neutralisation des formules Excel/Calc ;
 *   - garde Zéro Trace sur `priority_code` (`spaceHasEnabledModulePrefix(space, 'priorites')`) ;
 *   - `includeNotes` (`false` par défaut), colonne `recurrenceOriginKey` (`Q9`) ;
 *   - 0 libellé français en dur : tous les libellés proviennent de `dictionaryLabels` (`i18n`/`DataDictionary`).
 */

import type { JsonObject, JsonValue, PriorityCode, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace, ZipInputEntry } from '../contracts/store.ts';
import type { DataDictionaryLabelMap } from '../contracts/workers.ts';
import { spaceHasEnabledModulePrefix } from '../compute/moduleKeyUtils.ts';
import { isPlainJsonObject } from './syncJournalWriter.ts';

export const CSV_UTF8_BOM = '\uFEFF';

export interface DecryptedRecordCsvOverlay {
  readonly title?: string;
  readonly facets?: Record<string, JsonObject>;
}

export type DecryptedRecordsLookup =
  | ReadonlyMap<UUIDv7, DecryptedRecordCsvOverlay>
  | Readonly<Record<string, DecryptedRecordCsvOverlay>>;

export interface BuildHumanCsvInput {
  readonly carnetSpaces: readonly CanonicalSpace[];
  readonly activeRecords: readonly CanonicalRecord[];
  readonly links: readonly CanonicalLink[];
  readonly vaultCarnetIds: ReadonlySet<string>;
  readonly canIncludeVaultCsv: boolean;
  readonly decryptedRecordsMap?: DecryptedRecordsLookup;
  readonly dictionaryLabels?: DataDictionaryLabelMap;
  readonly includeDictionaryCsv: boolean;
  readonly includeNotes?: boolean;
}

export interface BuildHumanCsvResult {
  readonly csvEntries: ZipInputEntry[];
  readonly excludedVaultCarnetsCount: number;
  readonly excludedVaultRecordsCount: number;
  readonly includedUnlockedVaultCsv: boolean;
}

const enc = new TextEncoder();
const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const DEDICATED_FACET_PATHS: ReadonlySet<string> = new Set(['core.description', 'core.notes']);
const PRIORITY_LIST_KEYS: ReadonlySet<string> = new Set([
  'customPriorities',
  'items',
  'list',
  'definitions',
]);

interface CsvCol<T> {
  readonly key: string;
  readonly lKeys: readonly string[];
  readonly always?: boolean;
  readonly val: (x: T) => string;
}

interface ElementCsvItem {
  readonly record: CanonicalRecord;
  readonly title: string;
  readonly facets: Record<string, JsonObject>;
}

interface CsvDictField {
  readonly file: string;
  readonly key: string;
  readonly label: string;
  readonly description: string;
}

/** Neutralise toute formule Excel/Calc et applique l'échappement RFC 4180 (`;`). */
export function escapeCsvCell(rawValue: unknown): string {
  if (rawValue === null || rawValue === undefined) {
    return '';
  }
  let text = typeof rawValue === 'string' ? rawValue : String(rawValue);
  if (FORMULA_TRIGGER_RE.test(text)) {
    text = `'${text}`;
  }
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function buildCsv(headers: readonly string[], rows: ReadonlyArray<readonly string[]>): Uint8Array {
  const headerLine = headers.map(escapeCsvCell).join(';');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(';'));
  return enc.encode(`${CSV_UTF8_BOM}${[headerLine, ...bodyLines].join('\r\n')}\r\n`);
}

function resolveLabel(
  labels: DataDictionaryLabelMap | undefined,
  keys: readonly string[],
  fallbackKey: string
): { label: string; description: string } {
  if (labels) {
    for (const k of keys) {
      const entry = labels[k];
      if (entry && entry.shortLabel.trim()) {
        return {
          label: entry.shortLabel.trim(),
          description: entry.description?.trim() ?? '',
        };
      }
    }
  }
  return { label: fallbackKey, description: '' };
}

function resolveText(
  labels: DataDictionaryLabelMap | undefined,
  key: string,
  fallback: string,
  params?: Readonly<Record<string, string | number>>
): string {
  const entry = labels?.[key];
  let out = entry && entry.shortLabel.trim() ? entry.shortLabel.trim() : fallback;
  if (params) {
    for (const [pKey, pVal] of Object.entries(params)) {
      out = out.replaceAll(`{{${pKey}}}`, String(pVal));
    }
  }
  return out;
}

function fmtTs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) {
    return '';
  }
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
}

function fmtFacet(v: JsonValue, yesLabel: string, noLabel: string): string {
  if (v === null) {
    return '';
  }
  if (typeof v === 'string') {
    return v;
  }
  if (typeof v === 'boolean') {
    return v ? yesLabel : noLabel;
  }
  if (typeof v === 'number') {
    return String(v);
  }
  if (Array.isArray(v)) {
    return v.map((item) => fmtFacet(item, yesLabel, noLabel)).filter(Boolean).join(', ');
  }
  return JSON.stringify(v);
}

function readCoreText(facets: Record<string, JsonObject>, field: 'description' | 'notes'): string {
  if (isPlainJsonObject(facets.core) && typeof facets.core[field] === 'string') {
    return facets.core[field];
  }
  return '';
}

function extractPrioLabel(obj: JsonObject): string | null {
  for (const k of ['label', 'name', 'shortLabel']) {
    if (typeof obj[k] === 'string' && obj[k].trim()) {
      return obj[k].trim();
    }
  }
  return null;
}

function collectCustomPriorities(raw: JsonValue | undefined, target: Map<string, string>): void {
  if (Array.isArray(raw)) {
    for (const it of raw) {
      if (!isPlainJsonObject(it) || typeof it.id !== 'string' || !it.id.trim()) {
        continue;
      }
      const label = extractPrioLabel(it);
      if (label) {
        target.set(it.id.trim(), label);
      }
    }
    return;
  }
  if (!isPlainJsonObject(raw)) {
    return;
  }
  for (const [k, v] of Object.entries(raw)) {
    if (PRIORITY_LIST_KEYS.has(k)) {
      collectCustomPriorities(v, target);
    } else if (typeof v === 'string' && v.trim()) {
      target.set(k, v.trim());
    } else if (isPlainJsonObject(v)) {
      const label = extractPrioLabel(v);
      const id = typeof v.id === 'string' && v.id.trim() ? v.id.trim() : k;
      if (label) {
        target.set(id, label);
      }
    }
  }
}

function resolvePriorityDisplay(
  ownerCarnetId: string | null,
  priorityCode: PriorityCode | null,
  facets: Record<string, JsonObject>,
  priorityEnabledCarnetIds: ReadonlySet<string>,
  customByCarnet: ReadonlyMap<string, ReadonlyMap<string, string>>,
  labels: DataDictionaryLabelMap | undefined
): string {
  if (ownerCarnetId !== null && !priorityEnabledCarnetIds.has(ownerCarnetId)) {
    return '';
  }
  const pf = facets.priorites;
  const customId =
    isPlainJsonObject(pf) && typeof pf.customPriorityId === 'string'
      ? pf.customPriorityId.trim()
      : '';
  if (customId && ownerCarnetId) {
    const label = customByCarnet.get(ownerCarnetId)?.get(customId);
    if (label) {
      return label;
    }
  }
  if (priorityCode === null) {
    return '';
  }
  return resolveText(labels, `priority.${priorityCode}`, priorityCode);
}

function lookupDecrypted(
  map: DecryptedRecordsLookup | undefined,
  id: UUIDv7
): DecryptedRecordCsvOverlay | undefined {
  if (!map) {
    return undefined;
  }
  if (map instanceof Map) {
    return map.get(id);
  }
  return (map as Readonly<Record<string, DecryptedRecordCsvOverlay>>)[id];
}

function makeCol<T>(
  key: string,
  lKeys: readonly string[],
  val: (x: T) => string,
  always = false
): CsvCol<T> {
  return { key, lKeys, always, val };
}

/** Construit le fichier `LISEZ-MOI.txt` externalisé via `dictionaryLabels` (`C5-12`). */
export function buildBackupReadme(
  createdAtIso: string,
  exclCarnets: number,
  exclRecords: number,
  hasCsv: boolean,
  hasUnlockedVaultCsv: boolean,
  dictionaryLabels?: DataDictionaryLabelMap
): string {
  const lines = [
    resolveText(dictionaryLabels, 'export.csv.readme_title', 'BACKUP_ARCHIVE'),
    resolveText(
      dictionaryLabels,
      'export.csv.readme_created_at',
      'created_at_iso: {{createdAtIso}}',
      { createdAtIso }
    ),
    '',
    resolveText(dictionaryLabels, 'export.csv.readme_section_content', 'ARCHIVE_CONTENT'),
    resolveText(dictionaryLabels, 'export.csv.readme_item_data', '1. data/'),
  ];
  if (hasCsv) {
    lines.push(resolveText(dictionaryLabels, 'export.csv.readme_item_csv', '2. lecture_humaine/'));
  }
  lines.push(
    '',
    resolveText(dictionaryLabels, 'export.csv.readme_section_restore', 'RESTORE_GUIDE'),
    resolveText(dictionaryLabels, 'export.csv.readme_restore_step1', 'backup.restore.step1'),
    resolveText(dictionaryLabels, 'export.csv.readme_restore_step2', 'backup.restore.step2')
  );
  if (exclCarnets > 0 || exclRecords > 0) {
    lines.push(
      '',
      resolveText(dictionaryLabels, 'export.csv.readme_vault_excl_title', 'VAULT_EXCLUDED'),
      resolveText(
        dictionaryLabels,
        'export.csv.readme_vault_excl_line1',
        'vault_excluded: {{exclCarnets}} / {{exclRecords}}',
        { exclCarnets, exclRecords }
      ),
      resolveText(dictionaryLabels, 'export.csv.readme_vault_excl_line2', 'data/')
    );
  } else if (hasUnlockedVaultCsv) {
    lines.push(
      '',
      resolveText(dictionaryLabels, 'export.csv.readme_vault_incl_title', 'VAULT_INCLUDED'),
      resolveText(dictionaryLabels, 'export.csv.readme_vault_incl_line1', 'lecture_humaine/')
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

/** Génère l'ensemble des entrées CSV lisibles (`lecture_humaine/*.csv`) et leurs compteurs coffre-fort. */
export function buildHumanCsvBundle(input: BuildHumanCsvInput): BuildHumanCsvResult {
  const labels = input.dictionaryLabels;
  const includeNotes = input.includeNotes === true;
  const yesLabel = resolveText(labels, 'export.csv.bool_yes', 'true');
  const noLabel = resolveText(labels, 'export.csv.bool_no', 'false');
  const transversalLabel = resolveText(labels, 'export.csv.transversal', 'transversal');
  const deletedSuffix = resolveText(labels, 'export.csv.deleted_target_suffix', '(deleted)');
  const csvEntries: ZipInputEntry[] = [];
  const dictFields: CsvDictField[] = [];

  let excludedVaultCarnetsCount = 0;
  let excludedVaultRecordsCount = 0;
  let includedUnlockedVaultCsv = false;

  const carnetNameById = new Map<string, string>();
  const priorityEnabledCarnetIds = new Set<string>();
  const customPriorityLabels = new Map<string, Map<string, string>>();
  const visibleCarnets: CanonicalSpace[] = [];
  const excludedCarnetIds = new Set<string>();

  for (const s of input.carnetSpaces) {
    if (input.vaultCarnetIds.has(s.id) && !input.canIncludeVaultCsv) {
      excludedCarnetIds.add(s.id);
      excludedVaultCarnetsCount += 1;
      continue;
    }
    carnetNameById.set(s.id, s.name);
    if (spaceHasEnabledModulePrefix(s, 'priorites')) {
      priorityEnabledCarnetIds.add(s.id);
      const prioMap = new Map<string, string>();
      collectCustomPriorities(s.payload.priorites, prioMap);
      collectCustomPriorities(s.payload.customPriorities, prioMap);
      if (prioMap.size > 0) {
        customPriorityLabels.set(s.id, prioMap);
      }
    }
    visibleCarnets.push(s);
  }

  const visibleRecords: ElementCsvItem[] = [];
  const excludedRecordIds = new Set<string>();
  const visibleTitleById = new Map<string, string>();

  for (const r of input.activeRecords) {
    const isVaultRec =
      r.vaultScope !== null ||
      (r.ownerCarnetId !== null && input.vaultCarnetIds.has(r.ownerCarnetId));
    if (isVaultRec) {
      const unlocked = input.canIncludeVaultCsv
        ? lookupDecrypted(input.decryptedRecordsMap, r.id)
        : undefined;
      if (!unlocked) {
        excludedRecordIds.add(r.id);
        excludedVaultRecordsCount += 1;
        continue;
      }
      includedUnlockedVaultCsv = true;
      const title = unlocked.title ?? r.title;
      visibleRecords.push({ record: r, title, facets: unlocked.facets ?? r.facets });
      visibleTitleById.set(r.id, title);
    } else {
      visibleRecords.push({ record: r, title: r.title, facets: r.facets });
      visibleTitleById.set(r.id, r.title);
    }
  }

  const pushCsv = <T>(file: string, items: readonly T[], cols: readonly CsvCol<T>[]): void => {
    const headers = cols.map((c) => {
      const res = resolveLabel(labels, c.lKeys, c.key);
      dictFields.push({ file, key: c.key, label: res.label, description: res.description });
      return res.label;
    });
    const rows = items.map((x) => cols.map((c) => c.val(x)));
    csvEntries.push({ path: `lecture_humaine/${file}`, data: buildCsv(headers, rows) });
  };

  const hasTpl = visibleCarnets.some((s) => Boolean(s.templateId));
  const carnetCols: CsvCol<CanonicalSpace>[] = [
    makeCol('id', ['space.id', 'id'], (s) => s.id),
    makeCol('name', ['space.name', 'carnet.name', 'name'], (s) => s.name),
    makeCol(
      'kind',
      ['space.kind', 'kind'],
      (s) => resolveText(labels, `export.csv.space_kind_${s.kind}`, s.kind)
    ),
  ];
  if (hasTpl) {
    carnetCols.push(
      makeCol('template_id', ['space.template_id', 'templateId'], (s) => s.templateId ?? '')
    );
  }
  pushCsv('carnets.csv', visibleCarnets, carnetCols);

  const presentFacets = new Set<string>();
  for (const it of visibleRecords) {
    for (const [bId, fObj] of Object.entries(it.facets)) {
      if (!isPlainJsonObject(fObj)) {
        continue;
      }
      if (
        bId === 'priorites' &&
        it.record.ownerCarnetId !== null &&
        !priorityEnabledCarnetIds.has(it.record.ownerCarnetId)
      ) {
        continue;
      }
      for (const [prop, val] of Object.entries(fObj)) {
        const path = `${bId}.${prop}`;
        if (
          !DEDICATED_FACET_PATHS.has(path) &&
          val !== null &&
          val !== undefined &&
          fmtFacet(val, yesLabel, noLabel).length > 0
        ) {
          presentFacets.add(path);
        }
      }
    }
  }

  const elemCandidates: CsvCol<ElementCsvItem>[] = [
    makeCol('id', ['record.id', 'id'], ({ record }) => record.id, true),
    makeCol(
      'owner_carnet_id',
      ['record.owner_carnet_id', 'ownerCarnetId'],
      ({ record }) =>
        record.ownerCarnetId
          ? (carnetNameById.get(record.ownerCarnetId) ?? record.ownerCarnetId)
          : transversalLabel,
      true
    ),
    makeCol(
      'parent_id',
      ['record.parent_id', 'parent_id', 'parentId'],
      ({ record }) =>
        record.parentId ? (visibleTitleById.get(record.parentId) ?? record.parentId) : ''
    ),
    makeCol(
      'kind',
      ['record.kind', 'kind'],
      ({ record }) =>
        record.kind === 'element'
          ? ''
          : resolveText(labels, `export.csv.record_kind_${record.kind}`, record.kind)
    ),
    makeCol('title', ['record.title', 'title'], ({ title }) => title, true),
    makeCol(
      'facets.core.description',
      ['facets.core.description', 'core.description', 'description'],
      ({ facets }) => readCoreText(facets, 'description')
    ),
  ];

  if (includeNotes) {
    elemCandidates.push(
      makeCol(
        'facets.core.notes',
        ['facets.core.notes', 'core.notes', 'notes'],
        ({ facets }) => readCoreText(facets, 'notes')
      )
    );
  }

  elemCandidates.push(
    makeCol(
      'status_code',
      ['record.status_code', 'status', 'statusCode'],
      ({ record }) => resolveText(labels, `status.${record.statusCode}`, record.statusCode),
      true
    )
  );

  if (priorityEnabledCarnetIds.size > 0) {
    elemCandidates.push(
      makeCol(
        'priority_code',
        ['record.priority_code', 'priority', 'priorityCode'],
        ({ record, facets }) =>
          resolvePriorityDisplay(
            record.ownerCarnetId,
            record.priorityCode,
            facets,
            priorityEnabledCarnetIds,
            customPriorityLabels,
            labels
          ),
        true
      )
    );
  }

  elemCandidates.push(
    makeCol(
      'start_local',
      ['record.start_local', 'start_local', 'startLocal'],
      ({ record }) => record.startLocal ?? ''
    ),
    makeCol(
      'end_local',
      ['record.end_local', 'end_local', 'endLocal'],
      ({ record }) => record.endLocal ?? ''
    ),
    makeCol(
      'due_local',
      ['record.due_local', 'due_local', 'dueLocal'],
      ({ record }) => record.dueLocal ?? ''
    ),
    makeCol(
      'recurrenceOriginKey',
      ['record.recurrence_origin_key', 'recurrence_origin_key', 'recurrenceOriginKey'],
      ({ record }) => record.recurrenceOriginKey ?? ''
    ),
    makeCol(
      'archived_at_ms',
      ['record.archived_at_ms', 'archived_at_ms', 'archivedAtMs'],
      ({ record }) => fmtTs(record.archivedAtMs)
    ),
    makeCol(
      'trashed_at_ms',
      ['record.trashed_at_ms', 'trashed_at_ms', 'trashedAtMs'],
      ({ record }) => fmtTs(record.trashedAtMs)
    ),
    makeCol(
      'created_at_ms',
      ['record.created_at_ms', 'created_at_ms', 'createdAtMs'],
      ({ record }) => fmtTs(record.createdAtMs),
      true
    ),
    makeCol(
      'updated_at_ms',
      ['record.updated_at_ms', 'updated_at_ms', 'updatedAtMs'],
      ({ record }) => fmtTs(record.updatedAtMs),
      true
    )
  );

  const activeElemCols = elemCandidates.filter(
    (c) => c.always || visibleRecords.some((it) => c.val(it).length > 0)
  );
  for (const fp of [...presentFacets].sort()) {
    const dotIdx = fp.indexOf('.');
    const bId = fp.slice(0, dotIdx);
    const prop = fp.slice(dotIdx + 1);
    activeElemCols.push(
      makeCol(
        `facets.${fp}`,
        [`facets.${fp}`, fp, prop],
        ({ facets }) =>
          isPlainJsonObject(facets[bId]) && facets[bId][prop] !== undefined
            ? fmtFacet(facets[bId][prop], yesLabel, noLabel)
            : ''
      )
    );
  }
  pushCsv('elements.csv', visibleRecords, activeElemCols);

  const visibleLinks = input.links.filter(
    (l) =>
      l.deletedAt === null &&
      !(l.scopeCarnetId && excludedCarnetIds.has(l.scopeCarnetId)) &&
      !excludedRecordIds.has(l.sourceId) &&
      !excludedRecordIds.has(l.targetId)
  );
  pushCsv('liens.csv', visibleLinks, [
    makeCol('id', ['link.id', 'id'], (l) => l.id),
    makeCol(
      'scope_carnet_id',
      ['link.scope_carnet_id', 'scopeCarnetId'],
      (l) =>
        l.scopeCarnetId ? (carnetNameById.get(l.scopeCarnetId) ?? l.scopeCarnetId) : transversalLabel
    ),
    makeCol(
      'source_id',
      ['link.source_id', 'sourceId'],
      (l) => visibleTitleById.get(l.sourceId) ?? l.sourceId
    ),
    makeCol(
      'relation_type',
      ['link.relation_type', 'relationType'],
      (l) => resolveLabel(labels, [`relation.${l.relationType}`, l.relationType], l.relationType).label
    ),
    makeCol(
      'target_id',
      ['link.target_id', 'targetId'],
      (l) =>
        visibleTitleById.get(l.targetId) ??
        (l.meta.targetLabelSnapshot ? `${l.meta.targetLabelSnapshot} ${deletedSuffix}` : l.targetId)
    ),
  ]);

  if (input.includeDictionaryCsv) {
    const dictHeaders = [
      resolveText(labels, 'export.csv.dict_col_file', 'file'),
      resolveText(labels, 'export.csv.dict_col_column', 'column'),
      resolveText(labels, 'export.csv.dict_col_key', 'technical_key'),
      resolveText(labels, 'export.csv.dict_col_desc', 'description'),
    ];
    const dictRows = dictFields.map((f) => [f.file, f.label, f.key, f.description]);
    csvEntries.push({
      path: 'lecture_humaine/Dictionnaire_donnees.csv',
      data: buildCsv(dictHeaders, dictRows),
    });
  }

  return {
    csvEntries,
    excludedVaultCarnetsCount,
    excludedVaultRecordsCount,
    includedUnlockedVaultCsv,
  };
}
