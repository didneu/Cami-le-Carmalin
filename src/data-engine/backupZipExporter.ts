/**
 * @file src/data-engine/backupZipExporter.ts
 * @description Exportateur d'archives ouvertes `.zip` double couche (`ANNEXE_2 §12.8`) :
 *   `LISEZ-MOI.txt`, `data/*.jsonl` + `data/manifest.json` (`sha256_data` Web Crypto, zéro
 *   `local_device_kv`), `lecture_humaine/*.csv` (`UTF-8 BOM`, `;`, RFC 4180, anti-formules Excel,
 *   exclusion stricte par défaut des Carnets `vault_scope`) et `Dictionnaire_donnees.csv` dynamique.
 *   Inversion de dépendance stricte : reçoit `zipCodec: ZipCodecContract` en paramètre.
 */

import type { ProgressEvent } from '../contracts/commands.ts';
import type {
  HlcTimestamp, JsonObject, JsonValue, MediaKind, MediaStorageState, PriorityCode,
  ReminderRule, SystemStatusCode, TimeMode, UUIDv7,
} from '../contracts/core.ts';
import type {
  CanonicalLink, CanonicalRecord, CanonicalSpace, LinkMeta, MediaBlobMeta,
  RecordKind, SpaceKind, VaultEnvelope, ZipCodecContract, ZipInputEntry,
} from '../contracts/store.ts';
import type { DataDictionaryLabelMap } from '../contracts/workers.ts';
import { CURRENT_DB_SCHEMA_VERSION } from './schemaDdl.ts';
import type { SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import { UNKNOWN_FIELDS_STORAGE_KEY, isPlainJsonObject, safeParseJson, unpackBagWithUnknown } from './syncJournalWriter.ts';

export const BACKUP_FORMAT_VERSION = 2 as const;
export const DEFAULT_BACKUP_APP_VERSION = '2.0.0.0';
export const CSV_UTF8_BOM = '\uFEFF';
export const BACKUP_DATA_PATHS = ['data/spaces.jsonl', 'data/records.jsonl', 'data/links.jsonl', 'data/media_blobs.jsonl'] as const;

export interface BackupManifestCounts {
  readonly spaces: number; readonly carnets: number; readonly records: number;
  readonly active_records: number; readonly deleted_records: number; readonly links: number;
  readonly media_blobs: number; readonly vault_carnets: number; readonly vault_records: number;
}
export interface BackupManifest {
  readonly format_version: typeof BACKUP_FORMAT_VERSION; readonly app_version: string;
  readonly db_schema_version: number; readonly created_at_iso: string;
  readonly counts: BackupManifestCounts; readonly sha256_data: string;
}
export interface DecryptedRecordCsvOverlay { readonly title?: string; readonly facets?: Record<string, JsonObject>; }
export interface ExportBackupZipOptions {
  readonly includeHumanCsv?: boolean; readonly includeDictionaryCsv?: boolean;
  readonly includeVaultCarnetsInHumanCsv?: boolean;
  readonly decryptedRecordsMap?: ReadonlyMap<UUIDv7, DecryptedRecordCsvOverlay> | Readonly<Record<string, DecryptedRecordCsvOverlay>>;
  readonly dictionaryLabels?: DataDictionaryLabelMap; readonly appVersion?: string;
  readonly now?: Date | number; readonly operationId?: string;
  readonly onProgress?: (ev: ProgressEvent) => void; readonly signal?: AbortSignal;
}
export interface ExportBackupZipResult {
  readonly zipBytes: Uint8Array; readonly fileName: string; readonly manifest: BackupManifest;
  readonly excludedVaultCarnetsCount: number; readonly excludedVaultRecordsCount: number;
}

const enc = new TextEncoder();
const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;
const STATUS_FR: Readonly<Record<SystemStatusCode, string>> = {
  active: 'Activé', nouveau: 'Nouveau', en_attente: 'En attente', bloque: 'Bloqué',
  reporte: 'Reporté', termine: 'Terminé', archivable: 'Archivable', supprime: 'Supprimé',
};
const PRIORITY_FR: Readonly<Record<PriorityCode, string>> = {
  normale: 'Normale', important: 'Importante', urgent: 'Urgente', critique: 'Critique', super: 'Super',
};
const SPACE_KIND_FR: Readonly<Record<SpaceKind, string>> = {
  carnet: 'Carnet', meta_carnet: 'Carnet combiné', user_profile: 'Profil utilisateur',
  user_blueprint: 'Modèle personnel', user_module: 'Module personnel',
  shared_catalog: 'Référentiel partagé', app_global_preferences: 'Préférences globales',
};
const RECORD_KIND_FR: Readonly<Record<string, string>> = {
  element: 'Élément', person_physical: 'Personne physique', person_legal: 'Personne morale', shared_resource: 'Ressource partagée',
};
const asStr = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const asNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function toExactBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.buffer instanceof ArrayBuffer && bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) return bytes.buffer;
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
  for (const p of parts) { merged.set(p, off); off += p.byteLength; }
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

/** Convertit une ligne SQL `spaces` en `CanonicalSpace`. */
export function mapSqlRowToSpace(row: SqlRow): CanonicalSpace {
  const { bag, unknownFields } = unpackBagWithUnknown(row.payload_json, false);
  const fieldHlc = safeParseJson<Record<string, HlcTimestamp>>(row.field_hlc_json, {});
  return {
    id: String(row.id), kind: String(row.kind) as SpaceKind, name: String(row.name),
    templateId: asStr(row.template_id), payload: bag,
    fieldHlc: isPlainJsonObject(fieldHlc) ? (fieldHlc as Record<string, HlcTimestamp>) : {},
    schemaVersion: Number(row.schema_version), hlcUpdated: String(row.hlc_updated),
    deletedAt: asStr(row.deleted_at), ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Convertit une ligne SQL `records` en `CanonicalRecord`. */
export function mapSqlRowToRecord(row: SqlRow): CanonicalRecord {
  const { bag, unknownFields } = unpackBagWithUnknown(row.facets_json, true);
  const reminders = safeParseJson<ReminderRule[]>(row.reminders_json, []);
  const fieldHlc = safeParseJson<Record<string, HlcTimestamp>>(row.field_hlc_json, {});
  const encryptedPayload = row.encrypted_payload ? safeParseJson<VaultEnvelope | null>(row.encrypted_payload, null) : null;
  return {
    id: String(row.id), ownerCarnetId: asStr(row.owner_carnet_id), parentId: asStr(row.parent_id),
    kind: String(row.kind) as RecordKind, rankKey: String(row.rank_key), title: String(row.title),
    timeMode: String(row.time_mode) as TimeMode, startLocal: asStr(row.start_local), endLocal: asStr(row.end_local),
    startTz: asStr(row.start_tz), endTz: asStr(row.end_tz), startUtcMs: asNum(row.start_utc_ms),
    endUtcMs: asNum(row.end_utc_ms), dueLocal: asStr(row.due_local), dueUtcMs: asNum(row.due_utc_ms),
    reminders: Array.isArray(reminders) ? reminders : [], statusCode: String(row.status_code) as SystemStatusCode,
    priorityCode: String(row.priority_code) as PriorityCode, facets: bag as Record<string, JsonObject>,
    fieldHlc: isPlainJsonObject(fieldHlc) ? (fieldHlc as Record<string, HlcTimestamp>) : {},
    vaultScope: asStr(row.vault_scope), encryptedPayload, schemaVersion: Number(row.schema_version),
    createdBy: asStr(row.created_by), updatedBy: asStr(row.updated_by),
    createdAtMs: Number(row.created_at_ms), updatedAtMs: Number(row.updated_at_ms), hlcUpdated: String(row.hlc_updated),
    archivedAtMs: asNum(row.archived_at_ms), archivePackId: asStr(row.archive_pack_id),
    sealedHash: asStr(row.sealed_hash), recurrenceOriginKey: asStr(row.recurrence_origin_key),
    trashedAtMs: asNum(row.trashed_at_ms), deletedAt: asStr(row.deleted_at),
    ...(unknownFields ? { unknownFields } : {}),
  };
}

/** Détermine si un espace Carnet est protégé par coffre-fort (`vault_scope` / `vault_keys`). */
export function isSpaceVaultProtected(space: CanonicalSpace, vaultCarnetIds: ReadonlySet<string>): boolean {
  if (vaultCarnetIds.has(space.id)) return true;
  const p = space.payload;
  return Boolean(p.vault_keys || p.vaultKeys || p.vault_scope || p.vaultScope || p.isEncrypted === true || p.encrypted === true);
}

/** Extrait le texte indexable FTS5 d'une carte de facettes (hors `__unknown_fields__`). */
export function extractFtsBodyTextFromFacets(facets: Record<string, JsonObject>): string {
  const parts: string[] = [];
  const visit = (v: JsonValue): void => {
    if (typeof v === 'string') { const t = v.trim(); if (t) parts.push(t); }
    else if (Array.isArray(v)) for (const item of v) visit(item);
    else if (isPlainJsonObject(v)) for (const c of Object.values(v)) visit(c);
  };
  for (const [k, obj] of Object.entries(facets)) if (k !== UNKNOWN_FIELDS_STORAGE_KEY) visit(obj);
  return parts.join(' ');
}

const buildCsv = (headers: readonly string[], rows: ReadonlyArray<readonly string[]>): Uint8Array =>
  enc.encode(`${CSV_UTF8_BOM}${[headers.map(escapeCsvCell).join(';'), ...rows.map((r) => r.map(escapeCsvCell).join(';'))].join('\r\n')}\r\n`);

const toJsonl = (items: readonly unknown[]): Uint8Array =>
  items.length === 0 ? new Uint8Array(0) : enc.encode(`${items.map((x) => JSON.stringify(x)).join('\n')}\n`);

function resolveLabel(labels: DataDictionaryLabelMap | undefined, keys: readonly string[], fbLabel: string, fbDesc: string) {
  if (labels) {
    for (const k of keys) {
      const e = labels[k];
      if (e && e.shortLabel.trim().length > 0) return { label: e.shortLabel.trim(), description: e.description?.trim() || fbDesc };
    }
  }
  return { label: fbLabel, description: fbDesc };
}

const fmtTs = (ms: number | null): string => (ms === null || !Number.isFinite(ms) ? '' : new Date(ms).toISOString().replace('T', ' ').slice(0, 19));

function fmtFacet(v: JsonValue): string {
  if (v === null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (typeof v === 'number') return String(v);
  return Array.isArray(v) ? v.map(fmtFacet).filter(Boolean).join(', ') : JSON.stringify(v);
}

const lookupDecrypted = (map: ExportBackupZipOptions['decryptedRecordsMap'], id: UUIDv7): DecryptedRecordCsvOverlay | undefined =>
  !map ? undefined : map instanceof Map ? map.get(id) : (map as Readonly<Record<string, DecryptedRecordCsvOverlay>>)[id];

function readLinksAndMedia(driver: SqlStorageDriver): { links: CanonicalLink[]; mediaBlobs: MediaBlobMeta[] } {
  const links: CanonicalLink[] = driver.query<SqlRow>('SELECT * FROM links ORDER BY id ASC;').map((r) => {
    const { bag, unknownFields } = unpackBagWithUnknown(r.meta_json, false);
    return {
      id: String(r.id), scopeCarnetId: asStr(r.scope_carnet_id), sourceId: String(r.source_id),
      targetId: String(r.target_id), relationType: String(r.relation_type), meta: bag as LinkMeta,
      schemaVersion: Number(r.schema_version), hlcUpdated: String(r.hlc_updated), deletedAt: asStr(r.deleted_at),
      ...(unknownFields ? { unknownFields } : {}),
    };
  });
  const mediaBlobs: MediaBlobMeta[] = driver.query<SqlRow>('SELECT * FROM media_blobs ORDER BY id ASC;').map((r) => ({
    id: String(r.id), sha256: String(r.sha256), mediaKind: String(r.media_kind) as MediaKind,
    mimeType: String(r.mime_type), byteSize: Number(r.byte_size), durationMs: asNum(r.duration_ms),
    width: asNum(r.width), height: asNum(r.height), thumbnailBlobId: asStr(r.thumbnail_blob_id),
    vaultScope: asStr(r.vault_scope), ivB64: asStr(r.iv_b64), storageState: String(r.storage_state) as MediaStorageState,
    archiveRef: asStr(r.archive_ref), schemaVersion: Number(r.schema_version),
    hlcUpdated: String(r.hlc_updated), deletedAt: asStr(r.deleted_at),
  }));
  return { links, mediaBlobs };
}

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
    lines.push('', 'AVERTISSEMENT — CARNETS PROTÉGÉS PAR CODE PIN',
      `${exclCarnets} Carnet(s) protégé(s) par code PIN (${exclRecords} élément(s)) ont été exclus volontairement des fichiers CSV du dossier "lecture_humaine/".`,
      'Ils restent intégralement sauvegardés sous forme chiffrée dans le dossier "data/" et ne sont récupérables que dans Cami le Carmalin avec votre code PIN ou votre Clé de Secours.');
  } else if (hasUnlockedVaultCsv) {
    lines.push('', 'ATTENTION — CARNETS PROTÉGÉS INCLUS EN CLAIR',
      'Des éléments issus de Carnets protégés par code PIN ont été inclus en clair à votre demande dans "lecture_humaine/". Conservez cette archive en lieu sûr.');
  }
  return `${lines.join('\r\n')}\r\n`;
}

type CsvCol<T> = { key: string; lKeys: string[]; fbLabel: string; fbDesc: string; always?: boolean; val: (x: T) => string };
type ElItem = { record: CanonicalRecord; title: string; facets: Record<string, JsonObject> };

function checkAbort(signal: AbortSignal | undefined, emit: (p: number, key: string, done?: boolean, cancelled?: boolean) => void): void {
  if (!signal?.aborted) return;
  emit(100, 'progress.backup_export_cancelled', true, true);
  const err = new Error('Exportation de la sauvegarde annulée.');
  err.name = 'AbortError';
  throw err;
}

/** Exporte la base canonique en archive `.zip` double couche conforme à `ANNEXE_2 §12.8`. */
export async function exportCanonicalBackupZip(
  driver: SqlStorageDriver, zipCodec: ZipCodecContract, options: ExportBackupZipOptions = {}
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

  const spaces = driver.query<SqlRow>('SELECT * FROM spaces ORDER BY id ASC;').map(mapSqlRowToSpace);
  const records = driver.query<SqlRow>('SELECT * FROM records ORDER BY id ASC;').map(mapSqlRowToRecord);
  const { links, mediaBlobs } = readLinksAndMedia(driver);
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
    format_version: BACKUP_FORMAT_VERSION, app_version: options.appVersion ?? DEFAULT_BACKUP_APP_VERSION,
    db_schema_version: driver.getUserVersion() || CURRENT_DB_SCHEMA_VERSION, created_at_iso: createdAtIso,
    counts: {
      spaces: spaces.length, carnets: carnetSpaces.length, records: records.length,
      active_records: activeRecords.length, deleted_records: deletedRecords.length, links: links.length,
      media_blobs: mediaBlobs.length, vault_carnets: carnetSpaces.filter((s) => vaultCarnetIds.has(s.id)).length, vault_records: vaultRecords.length,
    },
    sha256_data: sha256Data,
  };

  let excludedVaultCarnetsCount = 0, excludedVaultRecordsCount = 0, includedUnlockedVaultCsv = false;
  const csvEntries: ZipInputEntry[] = [];
  const dictFields: Array<{ file: string; key: string; label: string; description: string }> = [];

  if (includeHumanCsv) {
    const carnetNameById = new Map<string, string>();
    const visibleCarnets: CanonicalSpace[] = [];
    const excludedCarnetIds = new Set<string>();
    for (const s of carnetSpaces) {
      if (vaultCarnetIds.has(s.id) && !canIncludeVaultCsv) { excludedCarnetIds.add(s.id); excludedVaultCarnetsCount += 1; continue; }
      carnetNameById.set(s.id, s.name);
      visibleCarnets.push(s);
    }

    const visibleRecords: ElItem[] = [];
    const excludedRecordIds = new Set<string>();
    const visibleTitleById = new Map<string, string>();
    for (const r of activeRecords) {
      const isVaultRec = r.vaultScope !== null || (r.ownerCarnetId !== null && vaultCarnetIds.has(r.ownerCarnetId));
      if (isVaultRec) {
        const unlocked = canIncludeVaultCsv ? lookupDecrypted(options.decryptedRecordsMap, r.id) : undefined;
        if (!unlocked) { excludedRecordIds.add(r.id); excludedVaultRecordsCount += 1; continue; }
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

    const hasTpl = visibleCarnets.some((s) => Boolean(s.templateId));
    pushCsv('carnets.csv', visibleCarnets, [
      { key: 'id', lKeys: ['space.id', 'id'], fbLabel: 'ID', fbDesc: 'Identifiant stable unique du Carnet.', val: (s) => s.id },
      { key: 'name', lKeys: ['space.name', 'carnet.name', 'name'], fbLabel: 'Nom du Carnet', fbDesc: 'Nom affiché du Carnet.', val: (s) => s.name },
      { key: 'kind', lKeys: ['space.kind', 'kind'], fbLabel: 'Type', fbDesc: 'Nature du Carnet (Carnet standard ou Carnet combiné).', val: (s) => SPACE_KIND_FR[s.kind] ?? s.kind },
      ...(hasTpl ? [{ key: 'template_id', lKeys: ['space.template_id', 'templateId'], fbLabel: 'Modèle', fbDesc: 'Modèle d’origine du Carnet.', val: (s: CanonicalSpace) => s.templateId ?? '' }] : []),
    ]);

    const presentFacets = new Set<string>();
    for (const it of visibleRecords) {
      for (const [bId, fObj] of Object.entries(it.facets)) {
        if (!isPlainJsonObject(fObj)) continue;
        for (const [prop, val] of Object.entries(fObj)) if (val !== null && val !== undefined && fmtFacet(val).length > 0) presentFacets.add(`${bId}.${prop}`);
      }
    }
    const elemCandidates: CsvCol<ElItem>[] = [
      { key: 'id', lKeys: ['record.id', 'id'], fbLabel: 'ID', fbDesc: 'Identifiant stable unique de l’élément ou du sous-élément.', always: true, val: ({ record }) => record.id },
      { key: 'owner_carnet_id', lKeys: ['record.owner_carnet_id', 'ownerCarnetId'], fbLabel: 'Carnet', fbDesc: 'Nom du Carnet contenant l’élément (ou Transversal).', always: true, val: ({ record }) => (record.ownerCarnetId ? (carnetNameById.get(record.ownerCarnetId) ?? record.ownerCarnetId) : 'Transversal') },
      { key: 'parent_id', lKeys: ['record.parent_id', 'parentId'], fbLabel: 'Élément parent', fbDesc: 'Titre de l’élément parent pour un sous-élément.', val: ({ record }) => (record.parentId ? (visibleTitleById.get(record.parentId) ?? record.parentId) : '') },
      { key: 'kind', lKeys: ['record.kind', 'kind'], fbLabel: 'Catégorie', fbDesc: 'Nature de l’élément.', val: ({ record }) => (record.kind === 'element' ? '' : (RECORD_KIND_FR[record.kind] ?? record.kind)) },
      { key: 'title', lKeys: ['record.title', 'title'], fbLabel: 'Titre', fbDesc: 'Intitulé principal de l’élément ou du sous-élément.', always: true, val: ({ title }) => title },
      { key: 'status_code', lKeys: ['record.status_code', 'statusCode'], fbLabel: 'Statut', fbDesc: 'Statut d’avancement de l’élément.', always: true, val: ({ record }) => STATUS_FR[record.statusCode] ?? record.statusCode },
      { key: 'priority_code', lKeys: ['record.priority_code', 'priorityCode'], fbLabel: 'Priorité', fbDesc: 'Niveau de priorité de l’élément.', always: true, val: ({ record }) => PRIORITY_FR[record.priorityCode] ?? record.priorityCode },
      { key: 'start_local', lKeys: ['record.start_local', 'startLocal'], fbLabel: 'Début', fbDesc: 'Date ou heure de début planifiée.', val: ({ record }) => record.startLocal ?? '' },
      { key: 'end_local', lKeys: ['record.end_local', 'endLocal'], fbLabel: 'Fin', fbDesc: 'Date ou heure de fin planifiée.', val: ({ record }) => record.endLocal ?? '' },
      { key: 'due_local', lKeys: ['record.due_local', 'dueLocal'], fbLabel: 'Échéance', fbDesc: 'Date limite attendue pour l’élément.', val: ({ record }) => record.dueLocal ?? '' },
      { key: 'archived_at_ms', lKeys: ['record.archived_at_ms', 'archivedAtMs'], fbLabel: 'Archivé le', fbDesc: 'Date d’archivage de l’élément.', val: ({ record }) => fmtTs(record.archivedAtMs) },
      { key: 'trashed_at_ms', lKeys: ['record.trashed_at_ms', 'trashedAtMs'], fbLabel: 'En corbeille le', fbDesc: 'Date de mise en corbeille de l’élément.', val: ({ record }) => fmtTs(record.trashedAtMs) },
      { key: 'created_at_ms', lKeys: ['record.created_at_ms', 'createdAtMs'], fbLabel: 'Créé le', fbDesc: 'Date de création de l’élément.', always: true, val: ({ record }) => fmtTs(record.createdAtMs) },
      { key: 'updated_at_ms', lKeys: ['record.updated_at_ms', 'updatedAtMs'], fbLabel: 'Modifié le', fbDesc: 'Date de dernière modification de l’élément.', always: true, val: ({ record }) => fmtTs(record.updatedAtMs) },
    ];
    const activeElemCols = elemCandidates.filter((c) => c.always || visibleRecords.some((it) => c.val(it).length > 0));
    for (const fp of [...presentFacets].sort()) {
      const i = fp.indexOf('.');
      const bId = fp.slice(0, i), prop = fp.slice(i + 1);
      activeElemCols.push({
        key: `facets.${fp}`, lKeys: [`facets.${fp}`, fp, prop], fbLabel: `${bId} — ${prop}`, fbDesc: `Information complémentaire (${bId} : ${prop}).`,
        val: ({ facets }) => (isPlainJsonObject(facets[bId]) && facets[bId][prop] !== undefined ? fmtFacet(facets[bId][prop]) : ''),
      });
    }
    pushCsv('elements.csv', visibleRecords, activeElemCols);

    const visibleLinks = links.filter((l) =>
      l.deletedAt === null && !(l.scopeCarnetId && excludedCarnetIds.has(l.scopeCarnetId)) && !excludedRecordIds.has(l.sourceId) && !excludedRecordIds.has(l.targetId)
    );
    pushCsv('liens.csv', visibleLinks, [
      { key: 'id', lKeys: ['link.id', 'id'], fbLabel: 'ID', fbDesc: 'Identifiant stable unique du lien.', val: (l) => l.id },
      { key: 'scope_carnet_id', lKeys: ['link.scope_carnet_id', 'scopeCarnetId'], fbLabel: 'Carnet', fbDesc: 'Carnet de portée du lien (ou Transversal).', val: (l) => (l.scopeCarnetId ? (carnetNameById.get(l.scopeCarnetId) ?? l.scopeCarnetId) : 'Transversal') },
      { key: 'source_id', lKeys: ['link.source_id', 'sourceId'], fbLabel: 'Élément source', fbDesc: 'Titre de l’élément d’origine du lien.', val: (l) => visibleTitleById.get(l.sourceId) ?? l.sourceId },
      { key: 'relation_type', lKeys: ['link.relation_type', 'relationType'], fbLabel: 'Type de lien', fbDesc: 'Nature de la relation entre les deux éléments.', val: (l) => resolveLabel(labels, [`relation.${l.relationType}`, l.relationType], l.relationType, '').label },
      { key: 'target_id', lKeys: ['link.target_id', 'targetId'], fbLabel: 'Élément cible', fbDesc: 'Titre de l’élément relié.', val: (l) => visibleTitleById.get(l.targetId) ?? (l.meta.targetLabelSnapshot ? `${l.meta.targetLabelSnapshot} (Élément supprimé)` : l.targetId) },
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
