/**
 * @file src/data-engine/backupZipCsvHelpers.ts
 * @description Helpers de génération de la couche humaine (`LISEZ-MOI.txt` et `lecture_humaine/*.csv`)
 *   extraits de `backupZipExporter.ts` (scission préventive 4.1a — Arbitrage 4A) :
 *   - échappement RFC 4180 (`;`, UTF-8 BOM) et neutralisation des formules Excel/Calc ;
 *   - résolution des priorités personnalisées (`I.1`), colonnes dédiées `facets.core.{description,notes}` (`I.2`)
 *     et dictionnaire de données filtré par colonnes présentes.
 */

import type { JsonObject, JsonValue, PriorityCode, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace, SpaceKind, ZipInputEntry } from '../contracts/store.ts';
import type { DataDictionaryLabelMap } from '../contracts/workers.ts';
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
}

export interface BuildHumanCsvResult {
  readonly csvEntries: ZipInputEntry[];
  readonly excludedVaultCarnetsCount: number;
  readonly excludedVaultRecordsCount: number;
  readonly includedUnlockedVaultCsv: boolean;
}

const enc = new TextEncoder();
const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

const STATUS_FR: Readonly<Record<SystemStatusCode, string>> = {
  active: 'Activé',
  nouveau: 'Nouveau',
  en_attente: 'En attente',
  bloque: 'Bloqué',
  reporte: 'Reporté',
  termine: 'Terminé',
  archivable: 'Archivable',
  supprime: 'Supprimé',
};

const PRIORITY_FR: Readonly<Record<PriorityCode, string>> = {
  faible: 'Faible',
  normale: 'Normale',
  important: 'Important',
  urgent: 'Urgent',
  critique: 'Critique',
  super: 'Super Critique',
};

const SPACE_KIND_FR: Readonly<Record<SpaceKind, string>> = {
  carnet: 'Carnet',
  meta_carnet: 'Carnet combiné',
  user_profile: 'Profil utilisateur',
  user_blueprint: 'Modèle personnel',
  user_module: 'Module personnel',
  shared_catalog: 'Référentiel partagé',
  app_global_preferences: 'Préférences globales',
};

const RECORD_KIND_FR: Readonly<Record<string, string>> = {
  element: 'Élément',
  person_physical: 'Personne physique',
  person_legal: 'Personne morale',
  shared_resource: 'Ressource partagée',
};

const DEDICATED_FACET_PATHS: ReadonlySet<string> = new Set(['core.description', 'core.notes']);
const PRIORITY_LIST_KEYS: ReadonlySet<string> = new Set(['customPriorities', 'items', 'list', 'definitions']);

interface CsvCol<T> {
  readonly key: string;
  readonly lKeys: string[];
  readonly fbLabel: string;
  readonly fbDesc: string;
  readonly always?: boolean;
  readonly val: (x: T) => string;
}

interface ElementCsvItem {
  readonly record: CanonicalRecord;
  readonly title: string;
  readonly facets: Record<string, JsonObject>;
}

/** Neutralise toute formule Excel/Calc et applique l'échappement RFC 4180 (`;`). */
export function escapeCsvCell(rawValue: unknown): string {
  if (rawValue === null || rawValue === undefined) return '';
  let text = typeof rawValue === 'string' ? rawValue : String(rawValue);
  if (FORMULA_TRIGGER_RE.test(text)) text = `'${text}`;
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
  fbLabel: string,
  fbDesc: string
): { label: string; description: string } {
  if (labels) {
    for (const k of keys) {
      const entry = labels[k];
      if (entry && entry.shortLabel.trim()) {
        return { label: entry.shortLabel.trim(), description: entry.description?.trim() || fbDesc };
      }
    }
  }
  return { label: fbLabel, description: fbDesc };
}

function fmtTs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '';
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
}

function fmtFacet(v: JsonValue): string {
  if (v === null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'Oui' : 'Non';
  if (typeof v === 'number') return String(v);
  return Array.isArray(v) ? v.map(fmtFacet).filter(Boolean).join(', ') : JSON.stringify(v);
}

function readCoreText(facets: Record<string, JsonObject>, field: 'description' | 'notes'): string {
  return isPlainJsonObject(facets.core) && typeof facets.core[field] === 'string' ? facets.core[field] : '';
}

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

function lookupDecrypted(
  map: DecryptedRecordsLookup | undefined,
  id: UUIDv7
): DecryptedRecordCsvOverlay | undefined {
  if (!map) return undefined;
  return map instanceof Map ? map.get(id) : (map as Readonly<Record<string, DecryptedRecordCsvOverlay>>)[id];
}

function makeCol<T>(
  key: string,
  lKeys: string[],
  fbLabel: string,
  fbDesc: string,
  val: (x: T) => string,
  always = false
): CsvCol<T> {
  return { key, lKeys, fbLabel, fbDesc, always, val };
}

/** Construit le fichier `LISEZ-MOI.txt` inclus à la racine de l'archive `.zip`. */
export function buildBackupReadme(
  createdAtIso: string,
  exclCarnets: number,
  exclRecords: number,
  hasCsv: boolean,
  hasUnlockedVaultCsv: boolean
): string {
  const lines = [
    'SAUVEGARDE CAMI LE CARMALIN',
    `Créée le : ${createdAtIso}`,
    '',
    'CONTENU DE CETTE ARCHIVE',
    '1. Dossier "data/" : sauvegarde complète et fidèle utilisée par Cami le Carmalin pour restaurer vos Carnets, éléments, sous-éléments et liens sans perte.',
  ];
  if (hasCsv) {
    lines.push(
      '2. Dossier "lecture_humaine/" : tableaux lisibles dans Excel ou LibreOffice Calc (UTF-8, séparateur ";") et dictionnaire des colonnes présentes.'
    );
  }
  lines.push(
    '',
    'COMMENT RESTAURER CETTE SAUVEGARDE ?',
    'Ouvrez Cami le Carmalin, ouvrez les réglages de sauvegarde puis sélectionnez ce fichier .zip.',
    'La restauration propose par défaut une fusion intelligente qui préserve vos modifications récentes et les réglages de cet appareil.'
  );
  if (exclCarnets > 0 || exclRecords > 0) {
    lines.push(
      '',
      'AVERTISSEMENT — CARNETS PROTÉGÉS PAR CODE PIN',
      `${exclCarnets} Carnet(s) protégé(s) par code PIN (${exclRecords} élément(s)) ont été exclus volontairement des fichiers CSV du dossier "lecture_humaine/".`,
      'Ils restent intégralement sauvegardés sous forme chiffrée dans le dossier "data/" et ne sont récupérables que dans Cami le Carmalin avec votre code PIN ou votre Clé de Secours.'
    );
  } else if (hasUnlockedVaultCsv) {
    lines.push(
      '',
      'ATTENTION — CARNETS PROTÉGÉS INCLUS EN CLAIR',
      'Des éléments issus de Carnets protégés par code PIN ont été inclus en clair à votre demande dans "lecture_humaine/". Conservez cette archive en lieu sûr.'
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

interface CsvDictField {
  readonly file: string;
  readonly key: string;
  readonly label: string;
  readonly description: string;
}

/** Génère l'ensemble des entrées CSV lisibles (`lecture_humaine/*.csv`) et leurs compteurs coffre-fort. */
export function buildHumanCsvBundle(input: BuildHumanCsvInput): BuildHumanCsvResult {
  const labels = input.dictionaryLabels;
  const csvEntries: ZipInputEntry[] = [];
  const dictFields: CsvDictField[] = [];

  let excludedVaultCarnetsCount = 0;
  let excludedVaultRecordsCount = 0;
  let includedUnlockedVaultCsv = false;

  const carnetNameById = new Map<string, string>();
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
    const prioMap = new Map<string, string>();
    collectCustomPriorities(s.payload.priorites, prioMap);
    collectCustomPriorities(s.payload.customPriorities, prioMap);
    if (prioMap.size > 0) customPriorityLabels.set(s.id, prioMap);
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
      const unlocked = input.canIncludeVaultCsv ? lookupDecrypted(input.decryptedRecordsMap, r.id) : undefined;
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
    const rows = items.map((x) => cols.map((c) => c.val(x)));
    csvEntries.push({ path: `lecture_humaine/${file}`, data: buildCsv(headers, rows) });
  };

  const hasTpl = visibleCarnets.some((s) => Boolean(s.templateId));
  const carnetCols: CsvCol<CanonicalSpace>[] = [
    makeCol('id', ['space.id', 'id'], 'ID', 'Identifiant du Carnet.', (s) => s.id),
    makeCol('name', ['space.name', 'carnet.name', 'name'], 'Nom du Carnet', 'Nom affiché.', (s) => s.name),
    makeCol('kind', ['space.kind', 'kind'], 'Type', 'Nature du Carnet.', (s) => SPACE_KIND_FR[s.kind] ?? s.kind),
  ];
  if (hasTpl) {
    carnetCols.push(
      makeCol('template_id', ['space.template_id', 'templateId'], 'Modèle', 'Modèle d’origine.', (s) => s.templateId ?? '')
    );
  }
  pushCsv('carnets.csv', visibleCarnets, carnetCols);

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

  const elemCandidates: CsvCol<ElementCsvItem>[] = [
    makeCol('id', ['record.id', 'id'], 'ID', 'Identifiant stable.', ({ record }) => record.id, true),
    makeCol(
      'owner_carnet_id', ['record.owner_carnet_id', 'ownerCarnetId'], 'Carnet', 'Carnet contenant l’élément.',
      ({ record }) => (record.ownerCarnetId ? (carnetNameById.get(record.ownerCarnetId) ?? record.ownerCarnetId) : 'Transversal'),
      true
    ),
    makeCol(
      'parent_id', ['record.parent_id', 'parentId'], 'Élément parent', 'Titre du parent.',
      ({ record }) => (record.parentId ? (visibleTitleById.get(record.parentId) ?? record.parentId) : '')
    ),
    makeCol(
      'kind', ['record.kind', 'kind'], 'Catégorie', 'Nature de l’élément.',
      ({ record }) => (record.kind === 'element' ? '' : (RECORD_KIND_FR[record.kind] ?? record.kind))
    ),
    makeCol('title', ['record.title', 'title'], 'Titre', 'Intitulé principal.', ({ title }) => title, true),
    makeCol(
      'facets.core.description', ['facets.core.description', 'core.description', 'description'],
      'Description', 'Description détaillée.', ({ facets }) => readCoreText(facets, 'description')
    ),
    makeCol(
      'facets.core.notes', ['facets.core.notes', 'core.notes', 'notes'],
      'Notes', 'Notes libres.', ({ facets }) => readCoreText(facets, 'notes')
    ),
    makeCol(
      'status_code', ['record.status_code', 'statusCode'], 'Statut', 'Statut d’avancement.',
      ({ record }) => STATUS_FR[record.statusCode] ?? record.statusCode, true
    ),
    makeCol(
      'priority_code', ['record.priority_code', 'priorityCode'], 'Priorité', 'Niveau de priorité.',
      ({ record, facets }) => resolvePriorityDisplay(record.ownerCarnetId, record.priorityCode, facets, customPriorityLabels),
      true
    ),
    makeCol('start_local', ['record.start_local', 'startLocal'], 'Début', 'Date/heure de début.', ({ record }) => record.startLocal ?? ''),
    makeCol('end_local', ['record.end_local', 'endLocal'], 'Fin', 'Date/heure de fin.', ({ record }) => record.endLocal ?? ''),
    makeCol('due_local', ['record.due_local', 'dueLocal'], 'Échéance', 'Date limite attendue.', ({ record }) => record.dueLocal ?? ''),
    makeCol('archived_at_ms', ['record.archived_at_ms', 'archivedAtMs'], 'Archivé le', 'Date d’archivage.', ({ record }) => fmtTs(record.archivedAtMs)),
    makeCol('trashed_at_ms', ['record.trashed_at_ms', 'trashedAtMs'], 'En corbeille le', 'Date de mise en corbeille.', ({ record }) => fmtTs(record.trashedAtMs)),
    makeCol('created_at_ms', ['record.created_at_ms', 'createdAtMs'], 'Créé le', 'Date de création.', ({ record }) => fmtTs(record.createdAtMs), true),
    makeCol('updated_at_ms', ['record.updated_at_ms', 'updatedAtMs'], 'Modifié le', 'Dernière modification.', ({ record }) => fmtTs(record.updatedAtMs), true),
  ];

  const activeElemCols = elemCandidates.filter((c) => c.always || visibleRecords.some((it) => c.val(it).length > 0));
  for (const fp of [...presentFacets].sort()) {
    const dotIdx = fp.indexOf('.');
    const bId = fp.slice(0, dotIdx);
    const prop = fp.slice(dotIdx + 1);
    activeElemCols.push(
      makeCol(
        `facets.${fp}`, [`facets.${fp}`, fp, prop], `${bId} — ${prop}`, `Facette (${bId} : ${prop}).`,
        ({ facets }) => (isPlainJsonObject(facets[bId]) && facets[bId][prop] !== undefined ? fmtFacet(facets[bId][prop]) : '')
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
    makeCol('id', ['link.id', 'id'], 'ID', 'Identifiant du lien.', (l) => l.id),
    makeCol(
      'scope_carnet_id', ['link.scope_carnet_id', 'scopeCarnetId'], 'Carnet', 'Carnet de portée.',
      (l) => (l.scopeCarnetId ? (carnetNameById.get(l.scopeCarnetId) ?? l.scopeCarnetId) : 'Transversal')
    ),
    makeCol(
      'source_id', ['link.source_id', 'sourceId'], 'Élément source', 'Titre source.',
      (l) => visibleTitleById.get(l.sourceId) ?? l.sourceId
    ),
    makeCol(
      'relation_type', ['link.relation_type', 'relationType'], 'Type de lien', 'Nature du lien.',
      (l) => resolveLabel(labels, [`relation.${l.relationType}`, l.relationType], l.relationType, '').label
    ),
    makeCol(
      'target_id', ['link.target_id', 'targetId'], 'Élément cible', 'Titre cible.',
      (l) => visibleTitleById.get(l.targetId) ?? (l.meta.targetLabelSnapshot ? `${l.meta.targetLabelSnapshot} (Élément supprimé)` : l.targetId)
    ),
  ]);

  if (input.includeDictionaryCsv) {
    const dictRows = dictFields.map((f) => [f.file, f.label, f.key, f.description]);
    csvEntries.push({
      path: 'lecture_humaine/Dictionnaire_donnees.csv',
      data: buildCsv(['Fichier', 'Colonne', 'Clé technique', 'Description'], dictRows),
    });
  }

  return { csvEntries, excludedVaultCarnetsCount, excludedVaultRecordsCount, includedUnlockedVaultCsv };
}
