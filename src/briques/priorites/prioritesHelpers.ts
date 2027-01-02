/**
 * @file src/briques/priorites/prioritesHelpers.ts
 * @description Helpers purs, résolution dynamique `'critique'`, transfert inter-Carnets
 *   et entrées de dictionnaire i18n de la brique optionnelle « Priorités » (`priorites`).
 */

import type {
  IsoDateOnly,
  JsonObject,
  JsonValue,
  PriorityCode,
  SystemStatusCode,
  UUIDv7,
} from '../../contracts/core.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type {
  BriqueConfigTabDescriptor,
  BriqueEffectivePriorityContext,
  BriqueEffectivePriorityResult,
  BriqueFilterDescriptor,
  BriqueSortDescriptor,
  BriqueTransferPreparationResult,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../../contracts/workerQueries.ts';
import {
  DEFAULT_PRIMARY_DATE_FIELD,
  isRecordOverdue,
  normalizePrimaryDateField,
  readRecordPrimaryDateIso,
  type PrimaryDateRecordLike,
} from '../../compute/primaryDateMath.ts';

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

/**
 * Extrait les priorités personnalisées de `space.payload.priorites` (canonique)
 * avec repli Pass-Through vers `space.payload.customPriorities` (`C3-9` / `C3-13`).
 */
export function readCustomPrioritiesFromSpace(
  space: Pick<CanonicalSpace, 'payload'> | null | undefined
): CustomPriorityDef[] {
  const out: CustomPriorityDef[] = [];
  const seen = new Set<string>();

  const pushCandidate = (id: string, item: Record<string, JsonValue>): void => {
    const trimmedId = id.trim();
    if (!trimmedId || seen.has(trimmedId)) return;
    const rawLabel = item.label ?? item.name ?? item.shortLabel;
    if (typeof rawLabel !== 'string' || rawLabel.trim().length === 0) return;
    const baseRaw = item.basePriorityCode ?? item.priorityCode ?? item.baseCode;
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

  scanValue(space?.payload?.priorites);
  scanValue(space?.payload?.customPriorities);
  out.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return out;
}

/** Construit un patch unifié écrivant sous `space.payload.priorites.customPriorities` (Pass-Through). */
export function buildUnifiedCustomPrioritiesSpacePatch(
  spacePayload: JsonObject | undefined,
  defs: readonly CustomPriorityDef[]
): JsonObject {
  const prevSlot = isPlainObj(spacePayload?.priorites) ? { ...spacePayload.priorites } : {};
  prevSlot.customPriorities = defs.map((item, idx) => ({
    id: item.id,
    label: item.label,
    basePriorityCode: resolveDefBaseCode(item, 'normale'),
    order: typeof item.order === 'number' ? item.order : idx,
  }));
  return { priorites: prevSlot };
}

function isActiveForDynamicCritique(record: PrimaryDateRecordLike): boolean {
  if (!record.statusCode || !ACTIVE_STATUS_CODES.has(record.statusCode)) return false;
  if (record.archivedAtMs !== null && record.archivedAtMs !== undefined) return false;
  if (record.deletedAt !== null && record.deletedAt !== undefined) return false;
  if (record.trashedAtMs !== null && record.trashedAtMs !== undefined) return false;
  return true;
}

function readUtcFallbackForField(
  record: PrimaryDateRecordLike,
  field: RecurrenceAnchorKey
): number | null {
  if (field === 'start') return typeof record.startUtcMs === 'number' && Number.isFinite(record.startUtcMs) ? record.startUtcMs : null;
  if (field === 'due') return typeof record.dueUtcMs === 'number' && Number.isFinite(record.dueUtcMs) ? record.dueUtcMs : null;
  if (field === 'end') return typeof record.endUtcMs === 'number' && Number.isFinite(record.endUtcMs) ? record.endUtcMs : null;
  return null;
}

function checkOverdueOnPrimaryDate(
  record: PrimaryDateRecordLike,
  primaryDateField: RecurrenceAnchorKey,
  nowMs: number,
  todayIso?: IsoDateOnly
): boolean {
  if (!isActiveForDynamicCritique(record)) return false;
  if (readRecordPrimaryDateIso(record, primaryDateField) !== null) {
    return isRecordOverdue(record, primaryDateField, nowMs, todayIso);
  }
  const utcMs = readUtcFallbackForField(record, primaryDateField);
  return utcMs !== null && Number.isFinite(nowMs) && utcMs < nowMs;
}

/**
 * Calcule la priorité effective selon la règle V1 unifiée (`Q14` / `C3-9`) :
 * - `'critique'` dynamique UNIQUEMENT si élément actif + `priorityCode === 'urgent'`
 *   ET en retard sur `primaryDateField` civil (défaut `'start'`) ;
 * - `faible`, `normale`, `important`, `super`, `null` ne passent JAMAIS en `'critique'` ;
 * - résolution d'une éventuelle priorité personnalisée sinon.
 */
export function resolveEffectivePriority(
  record: PrimaryDateRecordLike & Pick<CanonicalRecord, 'facets'>,
  nowMs: number,
  customPriorities?: readonly CustomPriorityDef[],
  primaryDateField: RecurrenceAnchorKey = DEFAULT_PRIMARY_DATE_FIELD,
  todayIso?: IsoDateOnly
): EffectivePriorityResult {
  const anchor = normalizePrimaryDateField(primaryDateField);
  const rawPriority = record.priorityCode ?? null;
  const isOverdue = checkOverdueOnPrimaryDate(record, anchor, nowMs, todayIso);
  if (isOverdue && rawPriority === 'urgent') {
    return { code: 'critique', isDynamicOverdue: true, customLabel: null };
  }
  if (rawPriority === null) {
    return { code: null, isDynamicOverdue: false, customLabel: null };
  }
  const customId = extractCustomPriorityId(record);
  if (customId && Array.isArray(customPriorities)) {
    const match = customPriorities.find((def) => def.id === customId);
    if (match && typeof match.label === 'string' && match.label.trim().length > 0) {
      return {
        code: resolveDefBaseCode(match, rawPriority),
        isDynamicOverdue: false,
        customLabel: match.label.trim(),
      };
    }
  }
  return { code: rawPriority, isDynamicOverdue: false, customLabel: null };
}

/** Adaptateur `BriquePlugin.resolveEffectivePriority` (`Q17` / `C3-15`). */
export function evaluatePriorityEffective(
  ctx: BriqueEffectivePriorityContext
): BriqueEffectivePriorityResult {
  const anchor = normalizePrimaryDateField(
    ctx.carnetPrimaryDateField ?? ctx.space.payload?.primaryDateField
  );
  const customDefs = readCustomPrioritiesFromSpace(ctx.space);
  const res = resolveEffectivePriority(ctx.record, ctx.nowMs, customDefs, anchor);
  return {
    effectivePriority: res.code,
    isDynamicPromotion: res.isDynamicOverdue,
    ...(res.customLabel ? { customLabel: res.customLabel } : {}),
  };
}

/** Descripteur de filtre déclaré par la brique `priorites` (`Q17` / `C3-15`). */
export function getPriorityFilterDescriptors(
  space: CanonicalSpace
): readonly BriqueFilterDescriptor[] {
  const customOptions = readCustomPrioritiesFromSpace(space).map((def) => ({
    value: `custom:${def.id}`,
    label: def.label,
  }));
  return [
    {
      id: 'priorities',
      facetKey: 'priorites',
      labelKey: 'filters.section_priorities',
      kind: 'multi_select',
      allowNoneOption: true,
      options: [
        ...LOCKED_PRIORITY_CODES.map((code) => ({ value: code, labelKey: `priority.${code}` })),
        { value: 'critique', labelKey: 'priority.critique' },
        ...customOptions,
      ],
      order: 30,
    },
  ];
}

/** Descripteur de tri déclaré par la brique `priorites` (`Q17` / `C3-15`). */
export function getPrioritySortDescriptors(): readonly BriqueSortDescriptor[] {
  return [
    {
      id: 'priority',
      sortField: 'priority',
      labelKey: 'filters.sort_priority',
      defaultDirection: 'desc',
      order: 40,
    },
  ];
}

/** Descripteur de section Modale 3 déclaré par la brique `priorites` (`Q17` / `C3-15`). */
export function getPriorityConfigTabDescriptor(): BriqueConfigTabDescriptor<HTMLElement> {
  return {
    id: 'priorites_config',
    targetTabId: 'statuses_modules',
    labelKey: 'brique.priorites.label',
    order: 30,
  };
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
    Object.assign(nextSpacePatch, buildUnifiedCustomPrioritiesSpacePatch(targetSpace.payload, merged));
  }

  return {
    nextSpacePatch,
    addedReferenceCount,
  };
}
