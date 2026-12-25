/**
 * @file src/briques/priorites/prioritesHelpers.ts
 * @description Helpers purs, résolution dynamique `'critique'`, transfert inter-Carnets
 *   et entrées de dictionnaire i18n de la brique optionnelle « Priorités » (`priorites`).
 */

import type {
  JsonObject,
  JsonValue,
  PriorityCode,
  SystemStatusCode,
  UUIDv7,
} from '../../contracts/core.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type { BriqueTransferPreparationResult } from '../../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';

/** 5 niveaux de priorité verrouillés sélectionnables manuellement (`'critique'` est dynamique). */
export const LOCKED_PRIORITY_CODES: readonly PriorityCode[] = Object.freeze([
  'faible',
  'normale',
  'important',
  'urgent',
  'super',
]);

const LOCKED_PRIORITY_SET: ReadonlySet<PriorityCode> = new Set(LOCKED_PRIORITY_CODES);

const ACTIVE_STATUS_CODES: ReadonlySet<SystemStatusCode> = new Set([
  'active',
  'nouveau',
  'en_attente',
  'bloque',
  'reporte',
]);

const CUSTOM_PRIORITY_LIST_KEYS = ['customPriorities', 'items', 'list', 'definitions'] as const;

export interface CustomPriorityDef {
  readonly id: string;
  readonly label: string;
  readonly basePriorityCode?: PriorityCode;
  readonly priorityCode?: PriorityCode;
  readonly order?: number;
}

export interface EffectivePriorityResult {
  readonly code: PriorityCode | null;
  readonly isDynamicOverdue: boolean;
  readonly customLabel: string | null;
}

export interface PriorityFacetChange {
  readonly briqueId: 'priorites';
  readonly priorityCode: PriorityCode | null;
  readonly customPriorityId: string | null;
  readonly facet: JsonObject | null;
}

export function isPlainObj(value: unknown): value is Record<string, JsonValue> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isLockedPriority(code: unknown): code is PriorityCode {
  return typeof code === 'string' && LOCKED_PRIORITY_SET.has(code as PriorityCode);
}

export function extractCustomPriorityId(record: Pick<CanonicalRecord, 'facets'>): string | null {
  const facet = record.facets?.priorites;
  if (!isPlainObj(facet)) return null;
  const raw = facet.customPriorityId;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function resolveDefBaseCode(def: CustomPriorityDef, fallback: PriorityCode): PriorityCode {
  if (isLockedPriority(def.basePriorityCode)) return def.basePriorityCode;
  if (isLockedPriority(def.priorityCode)) return def.priorityCode;
  return fallback;
}

/** Extrait les priorités personnalisées définies dans `space.payload.priorites`. */
export function readCustomPrioritiesFromSpace(
  space: Pick<CanonicalSpace, 'payload'> | null | undefined
): CustomPriorityDef[] {
  const out: CustomPriorityDef[] = [];
  const seen = new Set<string>();
  const raw = space?.payload?.priorites;

  const pushCandidate = (id: string, item: Record<string, JsonValue>): void => {
    const trimmedId = id.trim();
    if (!trimmedId || seen.has(trimmedId)) return;
    const rawLabel = item.label ?? item.name ?? item.shortLabel;
    if (typeof rawLabel !== 'string' || rawLabel.trim().length === 0) return;
    const baseRaw = item.basePriorityCode ?? item.priorityCode;
    const baseCode: PriorityCode = isLockedPriority(baseRaw) ? baseRaw : 'normale';
    const order = typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : out.length;
    seen.add(trimmedId);
    out.push({ id: trimmedId, label: rawLabel.trim(), basePriorityCode: baseCode, order });
  };

  const scanValue = (val: unknown): void => {
    if (Array.isArray(val)) {
      for (const entry of val) {
        if (isPlainObj(entry) && typeof entry.id === 'string') {
          pushCandidate(entry.id, entry);
        }
      }
      return;
    }
    if (!isPlainObj(val)) return;
    for (const [key, child] of Object.entries(val)) {
      if ((CUSTOM_PRIORITY_LIST_KEYS as readonly string[]).includes(key)) {
        scanValue(child);
      } else if (typeof child === 'string' && child.trim().length > 0) {
        pushCandidate(key, { label: child.trim() });
      } else if (isPlainObj(child)) {
        const entryId = typeof child.id === 'string' && child.id.trim().length > 0 ? child.id : key;
        pushCandidate(entryId, child);
      }
    }
  };

  scanValue(raw);
  out.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return out;
}

/**
 * Calcule la priorité effective d'un élément :
 * - `'critique'` dynamique si statut actif + échéance dépassée + priorité !== `'super'` ;
 * - `null` si non prioritaire hors retard actif ;
 * - résolution d'une éventuelle priorité personnalisée sinon.
 */
export function resolveEffectivePriority(
  record: Pick<CanonicalRecord, 'statusCode' | 'priorityCode' | 'dueUtcMs' | 'facets'>,
  nowMs: number,
  customPriorities?: readonly CustomPriorityDef[]
): EffectivePriorityResult {
  const isActive = ACTIVE_STATUS_CODES.has(record.statusCode);
  const hasDue = typeof record.dueUtcMs === 'number' && Number.isFinite(record.dueUtcMs);
  const isOverdue = isActive && hasDue && Number.isFinite(nowMs) && (record.dueUtcMs as number) < nowMs;
  if (isOverdue && record.priorityCode !== 'super') {
    return { code: 'critique', isDynamicOverdue: true, customLabel: null };
  }
  if (record.priorityCode === null) {
    return { code: null, isDynamicOverdue: false, customLabel: null };
  }
  const customId = extractCustomPriorityId(record);
  if (customId && Array.isArray(customPriorities)) {
    const match = customPriorities.find((def) => def.id === customId);
    if (match && typeof match.label === 'string' && match.label.trim().length > 0) {
      return {
        code: resolveDefBaseCode(match, record.priorityCode),
        isDynamicOverdue: false,
        customLabel: match.label.trim(),
      };
    }
  }
  return { code: record.priorityCode, isDynamicOverdue: false, customLabel: null };
}

export function buildUpdatedPriorityFacet(
  existingFacet: JsonValue | undefined,
  customPriorityId: string | null
): JsonObject | null {
  const base: JsonObject = isPlainObj(existingFacet) ? { ...existingFacet } : {};
  if (customPriorityId !== null) {
    base.customPriorityId = customPriorityId;
    return base;
  }
  delete base.customPriorityId;
  return Object.keys(base).length > 0 ? base : null;
}

export function encodeSelectionValue(
  priorityCode: PriorityCode | null,
  customPriorityId: string | null,
  customPriorities: readonly CustomPriorityDef[]
): string {
  if (customPriorityId && customPriorities.some((def) => def.id === customPriorityId)) {
    return `custom:${customPriorityId}`;
  }
  if (priorityCode === null) return '';
  return isLockedPriority(priorityCode) ? priorityCode : 'normale';
}

export function getPriorityDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[] {
  return [
    {
      carnetId,
      tableId: null,
      fieldId: 'priorites.priority_level',
      sourceKind: 'brique',
      briqueId: 'priorites',
      shortLabelKey: 'dictionary.brique.priorites.priority_level.label',
      descriptionKey: 'dictionary.brique.priorites.priority_level.description',
      valueType: 'priority',
    },
    {
      carnetId,
      tableId: null,
      fieldId: 'priorites.custom_priority_id',
      sourceKind: 'brique',
      briqueId: 'priorites',
      shortLabelKey: 'dictionary.brique.priorites.custom_priority_id.label',
      descriptionKey: 'dictionary.brique.priorites.custom_priority_id.description',
      valueType: 'text',
    },
  ];
}

/**
 * Prépare le Carnet cible avant transfert inter-Carnets :
 * active `priorites` et duplique de manière idempotente les définitions personnalisées
 * référencées par les fiches déplacées lorsqu'elles manquent dans `targetSpace.payload`.
 */
export function preparePrioritesTransfer(
  records: readonly CanonicalRecord[],
  targetSpace: CanonicalSpace,
  sourceSpace?: Pick<CanonicalSpace, 'payload'> | null
): BriqueTransferPreparationResult {
  const existing = readCustomPrioritiesFromSpace(targetSpace);
  const sourceDefs = sourceSpace ? readCustomPrioritiesFromSpace(sourceSpace) : [];
  const sourceById = new Map(sourceDefs.map((def) => [def.id, def]));
  const existingIds = new Set(existing.map((item) => item.id));
  const merged: CustomPriorityDef[] = [...existing];
  let addedReferenceCount = 0;

  for (const rec of records) {
    const cid = extractCustomPriorityId(rec);
    if (!cid || existingIds.has(cid)) continue;
    existingIds.add(cid);
    const fromSource = sourceById.get(cid);
    const facetObj = isPlainObj(rec.facets?.priorites) ? rec.facets.priorites : null;
    const rawFacetLabel = facetObj && typeof facetObj.customPriorityLabel === 'string'
      ? facetObj.customPriorityLabel.trim()
      : '';
    const fallbackBase: PriorityCode = isLockedPriority(rec.priorityCode) ? rec.priorityCode : 'normale';
    merged.push({
      id: cid,
      label: fromSource?.label ?? (rawFacetLabel || cid),
      basePriorityCode: fromSource ? resolveDefBaseCode(fromSource, fallbackBase) : fallbackBase,
      order: merged.length,
    });
    addedReferenceCount += 1;
  }

  const curEnabled = Array.isArray(targetSpace.payload?.enabledModules)
    ? (targetSpace.payload.enabledModules as string[])
    : [];
  const nextEnabled = curEnabled.includes('priorites') ? curEnabled : [...curEnabled, 'priorites'];
  const nextSpacePatch: JsonObject = { enabledModules: nextEnabled };

  if (addedReferenceCount > 0) {
    const rawExistingSlot = isPlainObj(targetSpace.payload?.priorites)
      ? { ...targetSpace.payload.priorites }
      : {};
    rawExistingSlot.customPriorities = merged.map((item, idx) => ({
      id: item.id,
      label: item.label,
      basePriorityCode: resolveDefBaseCode(item, 'normale'),
      order: typeof item.order === 'number' ? item.order : idx,
    }));
    nextSpacePatch.priorites = rawExistingSlot;
  }

  return {
    nextSpacePatch,
    addedReferenceCount,
  };
}
