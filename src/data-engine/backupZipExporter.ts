/**
 * @file src/data-engine/backupZipExporter.ts
 * @description Exportateur d'archives ouvertes `.zip` double couche (`ANNEXE_2 §12.8`) :
 *   `LISEZ-MOI.txt`, `data/*.jsonl` + `data/manifest.json` (`sha256_data` Web Crypto, zéro
 *   `local_device_kv`), `lecture_humaine/*.csv` (`UTF-8 BOM`, `;`, RFC 4180, anti-formules Excel,
 *   exclusion `vault_scope`, priorités personnalisées `I.1`, `facets.core.{description,notes}` `I.2`).
 */

import type { ProgressEvent } from '../contracts/commands.ts';
import type { JsonObject, JsonValue, PriorityCode, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalSpace, SpaceKind, ZipCodecContract, ZipInputEntry } from '../contracts/store.ts';
import type { DataDictionaryLabelMap } from '../contracts/workers.ts';
import {
  DEFAULT_FALLBACK_APP_VERSION, extractFtsBodyText, rowToCanonicalLink,
  rowToCanonicalRecord, rowToCanonicalSpace, rowToMediaBlobMeta,
} from './recordMappers.ts';
import { CURRENT_DB_SCHEMA_VERSION } from './schemaDdl.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import { isPlainJsonObject } from './syncJournalWriter.ts';

export const BACKUP_FORMAT_VERSION = 2 as const;
export const DEFAULT_BACKUP_APP_VERSION = DEFAULT_FALLBACK_APP_VERSION;
export const CSV_UTF8_BOM = '\uFEFF';
export const BACKUP_DATA_PATHS = [
  'data/spaces.jsonl', 'data/records.jsonl', 'data/links.jsonl', 'data/media_blobs.jsonl',
] as const;

export {
  rowToCanonicalSpace as mapSqlRowToSpace,
  rowToCanonicalRecord as mapSqlRowToRecord,
  extractFtsBodyText as extractFtsBodyTextFromFacets,
};

export interface BackupManifestCounts {
  readonly spaces: number;
  readonly carnets: number;
  readonly records: number;
  readonly active_records: number;
  readonly deleted_records: number;
  readonly links: number;
  readonly media_blobs: number;
  readonly vault_carnets: number;
  readonly vault_records: number;
}
export interface BackupManifest {
  readonly format_version: typeof BACKUP_FORMAT_VERSION;
  readonly app_version: string;
  readonly db_schema_version: number;
  readonly created_at_iso: string;
  readonly counts: BackupManifestCounts;
  readonly sha256_data: string;
}
export interface DecryptedRecordCsvOverlay {
  readonly title?: string;
  readonly facets?: Record<string, JsonObject>;
}
export interface ExportBackupZipOptions {
  readonly carnetIds?: readonly UUIDv7[];
  readonly includeHumanCsv?: boolean;
  readonly includeDictionaryCsv?: boolean;
  readonly includeVaultCarnetsInHumanCsv?: boolean;
  readonly decryptedRecordsMap?: ReadonlyMap<UUIDv7, DecryptedRecordCsvOverlay> | Readonly<Record<string, DecryptedRecordCsvOverlay>>;
  readonly dictionaryLabels?: DataDictionaryLabelMap;
  readonly appVersion?: string;
  readonly now?: Date | number;
  readonly operationId?: string;
  readonly onProgress?: (ev: ProgressEvent) => void;
  readonly signal?: AbortSignal;
}
export interface ExportBackupZipResult {
  readonly zipBytes: Uint8Array;
  readonly fileName: string;
  readonly manifest: BackupManifest;
  readonly excludedVaultCarnetsCount: number;
  readonly excludedVaultRecordsCount: number;
}

const enc = new TextEncoder();
const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const STATUS_FR: Readonly<Record<SystemStatusCode, string>> = {
  active: 'Activé', nouveau: 'Nouveau', en_attente: 'En attente', bloque: 'Bloqué',
  reporte: 'Reporté', termine: 'Terminé', archivable: 'Archivable', supprime: 'Supprimé',
};
const PRIORITY_FR: Readonly<Record<PriorityCode, string>> = {
  faible: 'Faible', normale: 'Normale', important: 'Important',
  urgent: 'Urgent', critique: 'Critique', super: 'Super Critique',
};
const SPACE_KIND_FR: Readonly<Record<SpaceKind, string>> = {
  carnet: 'Carnet', meta_carnet: 'Carnet combiné', user_profile: 'Profil utilisateur',
  user_blueprint: 'Modèle personnel', user_module: 'Module personnel',
  shared_catalog: 'Référentiel partagé', app_global_preferences: 'Préférences globales',
};
const RECORD_KIND_FR: Readonly<Record<string, string>> = {
  element: 'Élément', person_physical: 'Personne physique',
  person_legal: 'Personne morale', shared_resource: 'Ressource partagée',
};
const DEDICATED_FACET_PATHS: ReadonlySet<string> = new Set(['core.description', 'core.notes']);
const PRIORITY_LIST_KEYS: ReadonlySet<string> = new Set(['customPriorities', 'items', 'list', 'definitions']);

function toExactBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.buffer instanceof ArrayBuffer && bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/** Calcule le SHA-256 hexadécimal déterministe sur les 4 flux `data/*.jsonl` via Web Crypto. */
export async function computeBackupDataSha256(
  dataFiles: Readonly<Record<(typeof BACKUP_DATA_PATHS)[number], Uint8Array>>
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== 'function') {
    throw new Error('Web Crypto API (crypto.subtle.digest) indisponible pour sha256_data.');
  }
  const parts: Uint8Array[] = [];
  let total = 0;
  for (const path of BACKUP_DATA_PATHS) {
    const body = dataFiles[path];
    const head = enc.encode(`${path}:${body.byteLength}\n`);
    const foot = enc.encode('\n');
    parts.push(head, body, foot);
    total += head.byteLength + body.byteLength + foot.byteLength;
  }
  const merged = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    merged.set(p, off);
    off += p.byteLength;
  }
  const out = new Uint8Array(await subtle.digest('SHA-256', toExactBuffer(merged)));
  return Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Neutralise toute formule Excel/Calc et applique l'échappement RFC 4180 (`;`). */
export function escapeCsvCell(rawValue: unknown): string {
  if (rawValue === null || rawValue === undefined) return '';
  let text = typeof rawValue === 'string' ? rawValue : String(rawValue);
  if (FORMULA_TRIGGER_RE.test(text)) text = `'${text}`;
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Détermine si un espace Carnet est protégé par coffre-fort (`vault_scope` / `vault_keys`). */
export function isSpaceVaultProtected(space: CanonicalSpace, vaultCarnetIds: ReadonlySet<string>): boolean {
  if (vaultCarnetIds.has(space.id)) return true;
  const p = space.payload;
  return Boolean(p.vault_keys || p.vaultKeys || p.vault_scope || p.vaultScope || p.isEncrypted === true || p.encrypted === true);
}

const buildCsv = (headers: readonly string[], rows: ReadonlyArray<readonly string[]>): Uint8Array =>
  enc.encode(`${CSV_UTF8_BOM}${[headers.map(escapeCsvCell).join(';'), ...rows.map((r) => r.map(escapeCsvCell).join(';'))].join('\r\n')}\r\n`);

const toJsonl = (items: readonly unknown[]): Uint8Array =>
  items.length === 0 ? new Uint8Array(0) : enc.encode(`${items.map((x) => JSON.stringify(x)).join('\n')}\n`);

function resolveLabel(labels: DataDictionaryLabelMap | undefined, keys: readonly string[], fbLabel: string, fbDesc: string) {
  if (labels) {
    for (const k of keys) {
      const e = labels[k];
      if (e && e.shortLabel.trim()) return { label: e.shortLabel.trim(), description: e.description?.trim() || fbDesc };
    }
  }
  return { label: fbLabel, description: fbDesc };
}

const fmtTs = (ms: number | null): string =>
  ms === null || !Number.isFinite(ms) ? '' : new Date(ms).toISOString().replace('T', ' ').slice(0, 19);

function fmtFacet(v: JsonValue): string {
  if (v === null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (typeof v === 'number') return String(v);
  return Array.isArray(v) ? v.map(fmtFacet).filter(Boolean).join(', ') : JSON.stringify(v);
}

const readCoreText = (facets: Record<string, JsonObject>, field: 'description' | 'notes'): string =>
  isPlainJsonObject(facets.core) && typeof facets.core[field] === 'string' ? facets.core[field] : '';

function extractPrioLabel(obj: JsonObject): string | null {
  for (const k of ['label', 'name', 'shortLabel']) {
    if (typeof obj[k] === 'string' && obj[k].trim()) return obj[k].trim();
  }
  return null;
}

function collectCustomPriorities(raw: JsonValue | undefined, target: Map<string, string>): void {
  if (Array.isArray(raw)) {
    for (const it of raw) {
      if (!isPlainJsonObject(it) || typeof it.id !== 'string' || !it.id.trim()) continue;
      const label = extractPrioLabel(it);
      if (label) target.set(it.id.trim(), label);
    }
    return;
  }
  if (!isPlainJsonObject(raw)) return;
  for (const [k, v] of Object.entries(raw)) {
    if (PRIORITY_LIST_KEYS.has(k)) {
      collectCustomPriorities(v, target);
    } else if (typeof v === 'string' && v.trim()) {
      target.set(k, v.trim());
    } else if (isPlainJsonObject(v)) {
      const label = extractPrioLabel(v);
      const id = typeof v.id === 'string' && v.id.trim() ? v.id.trim() : k;
      if (label) target.set(id, label);
    }
  }
}

function resolvePriorityDisplay(
  ownerCarnetId: string | null,
  priorityCode: PriorityCode | null,
  facets: Record<string, JsonObject>,
  customByCarnet: ReadonlyMap<string, ReadonlyMap<string, string>>
): string {
  const pf = facets.priorites;
  const customId = isPlainJsonObject(pf) && typeof pf.customPriorityId === 'string' ? pf.customPriorityId.trim() : '';
  if (customId && ownerCarnetId) {
    const label = customByCarnet.get(ownerCarnetId)?.get(customId);
    if (label) return label;
  }
  return priorityCode !== null ? (PRIORITY_FR[priorityCode] ?? priorityCode) : '';
}

const lookupDecrypted = (map: ExportBackupZipOptions['decryptedRecordsMap'], id: UUIDv7): DecryptedRecordCsvOverlay | undefined =>
  !map ? undefined : map instanceof Map ? map.get(id) : (map as Readonly<Record<string, DecryptedRecordCsvOverlay>>)[id];

function buildReadme(createdAtIso: string, exclCarnets: number, exclRecords: number, hasCsv: boolean, hasUnlockedVaultCsv: boolean): string {
  const lines = [
    'SAUVEGARDE CAMI LE CARMALIN', `Créée le : ${createdAtIso}`, '', 'CONTENU DE CETTE ARCHIVE',
    '1. Dossier "data/" : sauvegarde complète et fidèle utilisée par Cami le Carmalin pour restaurer vos Carnets, éléments, sous-éléments et liens sans perte.',
    ...(hasCsv ? ['2. Dossier "lecture_humaine/" : tableaux lisibles dans Excel ou LibreOffice Calc (UTF-8, séparateur ";") et dictionnaire des colonnes présentes.'] : []),
    '', 'COMMENT RESTAURER CETTE SAUVEGARDE ?',
    'Ouvrez Cami le Carmalin, ouvrez les réglages de sauvegarde puis sélectionnez ce fichier .zip.',
    'La restauration propose par défaut une fusion intelligente qui préserve vos modifications récentes et les réglages de cet appareil.',
  ];
  if (exclCarnets > 0 || exclRecords > 0) {
    lines.push(
      '', 'AVERTISSEMENT — CARNETS PROTÉGÉS PAR CODE PIN',
      `${exclCarnets} Carnet(s) protégé(s) par code PIN (${exclRecords} élément(s)) ont été exclus volontairement des fichiers CSV du dossier "lecture_humaine/".`,
      'Ils restent intégralement sauvegardés sous forme chiffrée dans le dossier "data/" et ne sont récupérables que dans Cami le Carmalin avec votre code PIN ou votre Clé de Secours.'
    );
  } else if (hasUnlockedVaultCsv) {
    lines.push(
      '', 'ATTENTION — CARNETS PROTÉGÉS INCLUS EN CLAIR',
      'Des éléments issus de Carnets protégés par code PIN ont été inclus en clair à votre demande dans "lecture_humaine/". Conservez cette archive en lieu sûr.'
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

type CsvCol<T> = {
  key: string; lKeys: string[]; fbLabel: string; fbDesc: string; always?: boolean; val: (x: T) => string;
};
type ElItem = {
  record: ReturnType<typeof rowToCanonicalRecord>; title: string; facets: Record<string, JsonObject>;
};

function checkAbort(signal: AbortSignal | undefined, emit: (p: number, key: string, done?: boolean, cancelled?: boolean) => void): void {
  if (!signal?.aborted) return;
  emit(100, 'progress.backup_export_cancelled', true, true);
  const err = new Error('Exportation de la sauvegarde annulée.');
  err.name = 'AbortError';
  throw err;
}

/** Exporte la base canonique en archive `.zip` double couche conforme à `ANNEXE_2 §12.8`. */
export async function exportCanonicalBackupZip(
  driver: SqlStorageDriver,
  zipCodec: ZipCodecContract,
  options: ExportBackupZipOptions = {}
): Promise<ExportBackupZipResult> {
  const opId = options.operationId ?? 'backup_export_zip';
  const emit = (percent: number, labelKey: string, done = false, cancelled = false): void => {
    options.onProgress?.({
      operationId: opId, source: 'data_worker', presentation: 'panel', phaseMode: 'determinate',
      labelKey, percent, cancellable: Boolean(options.signal), done, ...(cancelled ? { cancelled: true } : {}),
    });
  };
  emit(0, 'progress.backup_export_start');
  checkAbort(options.signal, emit);

  const includeHumanCsv = options.includeHumanCsv ?? true;
  const includeDictionaryCsv = options.includeDictionaryCsv ?? true;
  const canIncludeVaultCsv = options.includeVaultCarnetsInHumanCsv === true && Boolean(options.decryptedRecordsMap);
  const labels = options.dictionaryLabels;
  const nowDate = options.now instanceof Date ? options.now : new Date(options.now ?? Date.now());
  const createdAtIso = nowDate.toISOString();
  const fileName = `cami_v2_backup_${createdAtIso.slice(0, 10)}.zip`;

  const allSpaces = driver.query<SqlRow>('SELECT * FROM spaces ORDER BY id ASC;').map(rowToCanonicalSpace);
  const allRecords = driver.query<SqlRow>('SELECT * FROM records ORDER BY id ASC;').map(rowToCanonicalRecord);
  const allLinks = driver.query<SqlRow>('SELECT * FROM links ORDER BY id ASC;').map(rowToCanonicalLink);
  const mediaBlobs = driver.query<SqlRow>('SELECT * FROM media_blobs ORDER BY id ASC;').map(rowToMediaBlobMeta);
  const carnetFilter = options.carnetIds && options.carnetIds.length > 0 ? new Set<string>(options.carnetIds) : null;
  let spaces = allSpaces;
  let records = allRecords;
  let links = allLinks;
  if (carnetFilter) {
    spaces = allSpaces.filter((s) => (s.kind === 'carnet' || s.kind === 'meta_carnet' ? carnetFilter.has(s.id) : true));
    const scopedRecordIds = new Set(allRecords.filter((r) => r.ownerCarnetId !== null && carnetFilter.has(r.ownerCarnetId)).map((r) => r.id));
    links = allLinks.filter((l) =>
      (l.scopeCarnetId !== null && carnetFilter.has(l.scopeCarnetId)) || scopedRecordIds.has(l.sourceId) || scopedRecordIds.has(l.targetId)
    );
    const linkedIds = new Set<string>();
    for (const l of links) {
      linkedIds.add(l.sourceId);
      linkedIds.add(l.targetId);
    }
    records = allRecords.filter((r) => scopedRecordIds.has(r.id) || (r.ownerCarnetId === null && linkedIds.has(r.id)));
  }
  emit(25, 'progress.backup_export_serialize_data');
  checkAbort(options.signal, emit);

  const vaultCarnetIds = new Set<string>();
  for (const r of records) if (r.vaultScope !== null && r.ownerCarnetId) vaultCarnetIds.add(r.ownerCarnetId);
  for (const s of spaces) if (isSpaceVaultProtected(s, vaultCarnetIds)) vaultCarnetIds.add(s.id);

  const dataFiles = {
    'data/spaces.jsonl': toJsonl(spaces), 'data/records.jsonl': toJsonl(records),
    'data/links.jsonl': toJsonl(links), 'data/media_blobs.jsonl': toJsonl(mediaBlobs),
  } as const;
  const sha256Data = await computeBackupDataSha256(dataFiles);
  emit(45, 'progress.backup_export_checksum');
  checkAbort(options.signal, emit);

  const carnetSpaces = spaces.filter((s) => s.deletedAt === null && (s.kind === 'carnet' || s.kind === 'meta_carnet'));
  const activeRecords = records.filter((r) => r.deletedAt === null && r.statusCode !== 'supprime');
  const deletedRecords = records.filter((r) => r.deletedAt !== null || r.statusCode === 'supprime');
  const vaultRecords = records.filter((r) => r.vaultScope !== null || (r.ownerCarnetId !== null && vaultCarnetIds.has(r.ownerCarnetId)));
  const manifest: BackupManifest = {
    format_version: BACKUP_FORMAT_VERSION,
    app_version: options.appVersion ?? DEFAULT_BACKUP_APP_VERSION,
    db_schema_version: driver.getUserVersion() || CURRENT_DB_SCHEMA_VERSION,
    created_at_iso: createdAtIso,
    counts: {
      spaces: spaces.length, carnets: carnetSpaces.length, records: records.length,
      active_records: activeRecords.length, deleted_records: deletedRecords.length, links: links.length,
      media_blobs: mediaBlobs.length, vault_carnets: carnetSpaces.filter((s) => vaultCarnetIds.has(s.id)).length, vault_records: vaultRecords.length,
    },
    sha256_data: sha256Data,
  };

  let excludedVaultCarnetsCount = 0;
  let excludedVaultRecordsCount = 0;
  let includedUnlockedVaultCsv = false;
  const csvEntries: ZipInputEntry[] = [];
  const dictFields: Array<{ file: string; key: string; label: string; description: string }> = [];

  if (includeHumanCsv) {
    const carnetNameById = new Map<string, string>();
    const customPriorityLabels = new Map<string, Map<string, string>>();
    const visibleCarnets: CanonicalSpace[] = [];
    const excludedCarnetIds = new Set<string>();
    for (const s of carnetSpaces) {
      if (vaultCarnetIds.has(s.id) && !canIncludeVaultCsv) {
        excludedCarnetIds.add(s.id);
        excludedVaultCarnetsCount += 1;
        continue;
      }
      carnetNameById.set(s.id, s.name);
      const prioMap = new Map<string, string>();
      collectCustomPriorities(s.payload.priorites, prioMap);
      collectCustomPriorities(s.payload.customPriorities, prioMap);
      if (prioMap.size > 0) customPriorityLabels.set(s.id, prioMap);
      visibleCarnets.push(s);
    }

    const visibleRecords: ElItem[] = [];
    const excludedRecordIds = new Set<string>();
    const visibleTitleById = new Map<string, string>();
    for (const r of activeRecords) {
      const isVaultRec = r.vaultScope !== null || (r.ownerCarnetId !== null && vaultCarnetIds.has(r.ownerCarnetId));
      if (isVaultRec) {
        const unlocked = canIncludeVaultCsv ? lookupDecrypted(options.decryptedRecordsMap, r.id) : undefined;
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
        const res = resolveLabel(labels, c.lKeys, c.fbLabel, c.fbDesc);
        dictFields.push({ file, key: c.key, label: res.label, description: res.description });
        return res.label;
      });
      csvEntries.push({ path: `lecture_humaine/${file}`, data: buildCsv(headers, items.map((x) => cols.map((c) => c.val(x)))) });
    };

    const col = <T>(
      key: string, lKeys: string[], fbLabel: string, fbDesc: string, val: (x: T) => string, always = false
    ): CsvCol<T> => ({ key, lKeys, fbLabel, fbDesc, always, val });

    const hasTpl = visibleCarnets.some((s) => Boolean(s.templateId));
    pushCsv('carnets.csv', visibleCarnets, [
      col('id', ['space.id', 'id'], 'ID', 'Identifiant du Carnet.', (s) => s.id),
      col('name', ['space.name', 'carnet.name', 'name'], 'Nom du Carnet', 'Nom affiché.', (s) => s.name),
      col('kind', ['space.kind', 'kind'], 'Type', 'Nature du Carnet.', (s) => SPACE_KIND_FR[s.kind] ?? s.kind),
      ...(hasTpl ? [col<CanonicalSpace>('template_id', ['space.template_id', 'templateId'], 'Modèle', 'Modèle d’origine.', (s) => s.templateId ?? '')] : []),
    ]);

    const presentFacets = new Set<string>();
    for (const it of visibleRecords) {
      for (const [bId, fObj] of Object.entries(it.facets)) {
        if (!isPlainJsonObject(fObj)) continue;
        for (const [prop, val] of Object.entries(fObj)) {
          const path = `${bId}.${prop}`;
          if (!DEDICATED_FACET_PATHS.has(path) && val !== null && val !== undefined && fmtFacet(val).length > 0) {
            presentFacets.add(path);
          }
        }
      }
    }
    const elemCandidates: CsvCol<ElItem>[] = [
      col('id', ['record.id', 'id'], 'ID', 'Identifiant stable.', ({ record }) => record.id, true),
      col('owner_carnet_id', ['record.owner_carnet_id', 'ownerCarnetId'], 'Carnet', 'Carnet contenant l’élément.',
        ({ record }) => (record.ownerCarnetId ? (carnetNameById.get(record.ownerCarnetId) ?? record.ownerCarnetId) : 'Transversal'), true),
      col('parent_id', ['record.parent_id', 'parentId'], 'Élément parent', 'Titre du parent.',
        ({ record }) => (record.parentId ? (visibleTitleById.get(record.parentId) ?? record.parentId) : '')),
      col('kind', ['record.kind', 'kind'], 'Catégorie', 'Nature de l’élément.',
        ({ record }) => (record.kind === 'element' ? '' : (RECORD_KIND_FR[record.kind] ?? record.kind))),
      col('title', ['record.title', 'title'], 'Titre', 'Intitulé principal.', ({ title }) => title, true),
      col('facets.core.description', ['facets.core.description', 'core.description', 'description'],
        'Description', 'Description détaillée.', ({ facets }) => readCoreText(facets, 'description')),
      col('facets.core.notes', ['facets.core.notes', 'core.notes', 'notes'],
        'Notes', 'Notes libres.', ({ facets }) => readCoreText(facets, 'notes')),
      col('status_code', ['record.status_code', 'statusCode'], 'Statut', 'Statut d’avancement.',
        ({ record }) => STATUS_FR[record.statusCode] ?? record.statusCode, true),
      col('priority_code', ['record.priority_code', 'priorityCode'], 'Priorité', 'Niveau de priorité.',
        ({ record, facets }) => resolvePriorityDisplay(record.ownerCarnetId, record.priorityCode, facets, customPriorityLabels), true),
      col('start_local', ['record.start_local', 'startLocal'], 'Début', 'Date/heure de début.', ({ record }) => record.startLocal ?? ''),
      col('end_local', ['record.end_local', 'endLocal'], 'Fin', 'Date/heure de fin.', ({ record }) => record.endLocal ?? ''),
      col('due_local', ['record.due_local', 'dueLocal'], 'Échéance', 'Date limite attendue.', ({ record }) => record.dueLocal ?? ''),
      col('archived_at_ms', ['record.archived_at_ms', 'archivedAtMs'], 'Archivé le', 'Date d’archivage.', ({ record }) => fmtTs(record.archivedAtMs)),
      col('trashed_at_ms', ['record.trashed_at_ms', 'trashedAtMs'], 'En corbeille le', 'Date de mise en corbeille.', ({ record }) => fmtTs(record.trashedAtMs)),
      col('created_at_ms', ['record.created_at_ms', 'createdAtMs'], 'Créé le', 'Date de création.', ({ record }) => fmtTs(record.createdAtMs), true),
      col('updated_at_ms', ['record.updated_at_ms', 'updatedAtMs'], 'Modifié le', 'Dernière modification.', ({ record }) => fmtTs(record.updatedAtMs), true),
    ];
    const activeElemCols = elemCandidates.filter((c) => c.always || visibleRecords.some((it) => c.val(it).length > 0));
    for (const fp of [...presentFacets].sort()) {
      const i = fp.indexOf('.');
      const bId = fp.slice(0, i);
      const prop = fp.slice(i + 1);
      activeElemCols.push(col(
        `facets.${fp}`, [`facets.${fp}`, fp, prop], `${bId} — ${prop}`, `Facette (${bId} : ${prop}).`,
        ({ facets }) => (isPlainJsonObject(facets[bId]) && facets[bId][prop] !== undefined ? fmtFacet(facets[bId][prop]) : '')
      ));
    }
    pushCsv('elements.csv', visibleRecords, activeElemCols);

    const visibleLinks = links.filter((l) =>
      l.deletedAt === null && !(l.scopeCarnetId && excludedCarnetIds.has(l.scopeCarnetId)) && !excludedRecordIds.has(l.sourceId) && !excludedRecordIds.has(l.targetId)
    );
    pushCsv('liens.csv', visibleLinks, [
      col('id', ['link.id', 'id'], 'ID', 'Identifiant du lien.', (l) => l.id),
      col('scope_carnet_id', ['link.scope_carnet_id', 'scopeCarnetId'], 'Carnet', 'Carnet de portée.',
        (l) => (l.scopeCarnetId ? (carnetNameById.get(l.scopeCarnetId) ?? l.scopeCarnetId) : 'Transversal')),
      col('source_id', ['link.source_id', 'sourceId'], 'Élément source', 'Titre source.',
        (l) => visibleTitleById.get(l.sourceId) ?? l.sourceId),
      col('relation_type', ['link.relation_type', 'relationType'], 'Type de lien', 'Nature du lien.',
        (l) => resolveLabel(labels, [`relation.${l.relationType}`, l.relationType], l.relationType, '').label),
      col('target_id', ['link.target_id', 'targetId'], 'Élément cible', 'Titre cible.',
        (l) => visibleTitleById.get(l.targetId) ?? (
          l.meta.targetLabelSnapshot ? `${l.meta.targetLabelSnapshot} (Élément supprimé)` : l.targetId
        )),
    ]);

    if (includeDictionaryCsv) {
      csvEntries.push({
        path: 'lecture_humaine/Dictionnaire_donnees.csv',
        data: buildCsv(['Fichier', 'Colonne', 'Clé technique', 'Description'], dictFields.map((f) => [f.file, f.label, f.key, f.description])),
      });
    }
  }

  emit(75, 'progress.backup_export_package_zip');
  checkAbort(options.signal, emit);

  const mtimeMs = nowDate.getTime();
  const finalEntries: ZipInputEntry[] = [
    { path: 'LISEZ-MOI.txt', data: enc.encode(buildReadme(createdAtIso, excludedVaultCarnetsCount, excludedVaultRecordsCount, includeHumanCsv, includedUnlockedVaultCsv)), mtimeMs },
    { path: 'data/manifest.json', data: enc.encode(`${JSON.stringify(manifest, null, 2)}\n`), mtimeMs },
    ...BACKUP_DATA_PATHS.map((path) => ({ path, data: dataFiles[path], mtimeMs })),
    ...csvEntries.map((e) => ({ ...e, mtimeMs })),
  ];

  const zipBytes = await zipCodec.createZip(finalEntries);
  emit(100, 'progress.backup_export_done', true);
  return { zipBytes, fileName, manifest, excludedVaultCarnetsCount, excludedVaultRecordsCount };
}
