/**
 * @file src/briques/categories/categoriesHelpers.ts
 * @description Helpers purs de la brique « Catégories » (`Option M1`, zéro DOM) :
 *   validation de clé d'instance `categories:<uuidv7>`, lecture/normalisation du catalogue,
 *   validation des libellés (trim, refus vide/doublon), patchs facette/espace et dictionnaire.
 */

import type { CarnetToneId, JsonObject, JsonValue, UUIDv7 } from '../../contracts/core.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type { BriqueFilterDescriptor, BriqueSortDescriptor } from '../../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { parseBriqueModuleKey } from '../../compute/moduleKeyUtils.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';

export const VALID_TONE_IDS: readonly CarnetToneId[] = [
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12',
];
const VALID_TONE_SET: ReadonlySet<string> = new Set(VALID_TONE_IDS);
export const MAX_CATEGORY_LABEL_LEN = 80;

export interface CategoryItemDef {
  readonly id: string;
  readonly label: string;
  readonly toneId: CarnetToneId;
}

export interface CategoriesFacetChange {
  readonly briqueId: 'categories';
  readonly facetKey: string;
  readonly instanceId: string | null;
  readonly categoryIds: readonly string[];
  readonly facet: JsonObject | null;
}

export interface CategoriesCatalogChange {
  readonly briqueId: 'categories';
  readonly facetKey: string;
  readonly instanceId: string | null;
  readonly catalog: readonly CategoryItemDef[];
  readonly spacePayloadPatch: JsonObject;
}

export function isPlainObj(value: unknown): value is Record<string, JsonValue> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function normalizeToneId(raw: unknown, fallback: CarnetToneId = '1'): CarnetToneId {
  const s = typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw.trim() : '';
  return VALID_TONE_SET.has(s) ? (s as CarnetToneId) : fallback;
}

/** Résout et valide la clé de facette (`'categories'` ou `'categories:<uuidv7>'` `Option M1`). */
export function resolveCategoriesFacetKey(instanceId?: string): string {
  if (typeof instanceId !== 'string' || instanceId.trim().length === 0) return 'categories';
  const parsed = parseBriqueModuleKey(instanceId.trim());
  if (!parsed.isValid || parsed.briqueId !== 'categories') {
    throw new Error(`Clé d'instance categories invalide : "${instanceId}".`);
  }
  return parsed.fullKey;
}

/** Extrait défensivement le catalogue de catégories d'une instance dans `space.payload`. */
export function readCategoriesCatalogFromSpace(
  space: Pick<CanonicalSpace, 'payload'> | null | undefined,
  instanceId?: string
): CategoryItemDef[] {
  const facetKey = resolveCategoriesFacetKey(instanceId);
  const rawSlot = space?.payload?.[facetKey];
  const rawItems = Array.isArray(rawSlot)
    ? rawSlot
    : isPlainObj(rawSlot)
      ? (rawSlot.items ?? rawSlot.categories ?? rawSlot.catalog ?? rawSlot.list)
      : null;
  if (!Array.isArray(rawItems)) return [];
  const out: CategoryItemDef[] = [];
  const seenIds = new Set<string>();
  for (const entry of rawItems) {
    if (!isPlainObj(entry)) continue;
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const label = typeof entry.label === 'string' ? entry.label.trim() : '';
    if (!id || !label || seenIds.has(id)) continue;
    seenIds.add(id);
    const fallbackTone = VALID_TONE_IDS[out.length % VALID_TONE_IDS.length];
    out.push({ id, label, toneId: normalizeToneId(entry.toneId, fallbackTone) });
  }
  return out;
}

/** Extrait les identifiants de catégories sélectionnés sur `record.facets[facetKey]`. */
export function readSelectedCategoryIds(
  record: Pick<CanonicalRecord, 'facets'> | null | undefined,
  instanceId?: string
): string[] {
  const facetKey = resolveCategoriesFacetKey(instanceId);
  const facet = record?.facets?.[facetKey];
  if (!isPlainObj(facet)) return [];
  const out = new Set<string>();
  const rawArr = facet.categoryIds ?? facet.ids ?? facet.values;
  if (Array.isArray(rawArr)) {
    for (const item of rawArr) {
      if (typeof item === 'string' && item.trim().length > 0) out.add(item.trim());
    }
  }
  if (typeof facet.categoryId === 'string' && facet.categoryId.trim().length > 0) {
    out.add(facet.categoryId.trim());
  }
  return Array.from(out);
}

/** Valide le libellé d'une nouvelle catégorie (trim, refus vide, doublon insensible à la casse). */
export function validateNewCategoryLabel(
  rawLabel: string,
  existingCatalog: readonly CategoryItemDef[],
  i18nSvc: I18nContract = defaultI18n
): { readonly ok: true; readonly label: string } | { readonly ok: false; readonly errorMessage: string } {
  const trimmed = typeof rawLabel === 'string' ? rawLabel.trim() : '';
  if (trimmed.length === 0) {
    return { ok: false, errorMessage: i18nSvc.t('brique.categories.error_empty') };
  }
  if (trimmed.length > MAX_CATEGORY_LABEL_LEN) {
    return {
      ok: false,
      errorMessage: i18nSvc.t('brique.categories.error_too_long', { max: MAX_CATEGORY_LABEL_LEN }),
    };
  }
  const needle = trimmed.toLocaleLowerCase('fr');
  const hasDup = existingCatalog.some((c) => c.label.trim().toLocaleLowerCase('fr') === needle);
  if (hasDup) {
    return { ok: false, errorMessage: i18nSvc.t('brique.categories.error_duplicate') };
  }
  return { ok: true, label: trimmed };
}

export function buildUpdatedCategoryFacet(
  existing: JsonValue | undefined,
  categoryIds: readonly string[]
): JsonObject | null {
  const base: JsonObject = isPlainObj(existing) ? { ...existing } : {};
  if (categoryIds.length > 0) {
    base.categoryIds = [...categoryIds];
    return base;
  }
  delete base.categoryIds;
  return Object.keys(base).length > 0 ? base : null;
}

/**
 * Mise à jour Pass-Through sûre (`Option M1` / `C3-14`) : écrit toujours
 * `{ ...existing, categoryIds: [...] }` sans jamais exécuter `delete nextFacets[facetKey]`,
 * préservant les clés inconnues et les instances sœurs `categories:<uuidv7>`.
 */
export function buildPassThroughCategoryFacetUpdate(
  existingFacets: Readonly<Record<string, JsonObject>>,
  facetKey: string,
  categoryIds: readonly string[]
): { readonly nextFacets: Record<string, JsonObject>; readonly nextFacet: JsonObject } {
  const prevSlot = existingFacets[facetKey];
  const base: JsonObject = isPlainObj(prevSlot) ? { ...prevSlot } : {};
  const nextFacet: JsonObject = { ...base, categoryIds: [...categoryIds] };
  return {
    nextFacets: { ...existingFacets, [facetKey]: nextFacet },
    nextFacet,
  };
}

export function buildCatalogSpacePatch(
  existingSlot: JsonValue | undefined,
  facetKey: string,
  catalog: readonly CategoryItemDef[]
): JsonObject {
  const base: JsonObject = isPlainObj(existingSlot) ? { ...existingSlot } : {};
  const serialized: JsonValue[] = catalog.map((c) => ({ id: c.id, label: c.label, toneId: c.toneId }));
  return { [facetKey]: { ...base, items: serialized } };
}

export function getCategoriesDictionaryEntries(
  carnetId: UUIDv7,
  instanceId?: string
): readonly DataDictionaryEntry[] {
  const facetKey = resolveCategoriesFacetKey(instanceId);
  return [
    {
      carnetId,
      tableId: null,
      fieldId: `${facetKey}.category_ids`,
      sourceKind: 'brique',
      briqueId: 'categories',
      shortLabelKey: 'dictionary.brique.categories.category_ids.label',
      descriptionKey: 'dictionary.brique.categories.category_ids.description',
      valueType: 'multi_select',
    },
  ];
}

/** Descripteur de filtre déclaré par la brique `categories` (`Option M1` / `C3-14` / `C3-15`). */
export function getCategoriesFilterDescriptors(
  space: CanonicalSpace,
  instanceId?: string
): readonly BriqueFilterDescriptor[] {
  const facetKey = resolveCategoriesFacetKey(instanceId);
  const catalog = readCategoriesCatalogFromSpace(space, facetKey);
  return [
    {
      id: facetKey,
      facetKey,
      labelKey: 'filters.section_categories',
      kind: 'multi_select',
      allowNoneOption: true,
      options: catalog.map((item) => ({
        value: item.id,
        label: item.label,
        toneId: item.toneId,
      })),
      order: 35,
    },
  ];
}

/** Descripteur de tri déclaré par la brique `categories` (`Option M1` / `C3-15`). */
export function getCategoriesSortDescriptors(
  _space: CanonicalSpace,
  instanceId?: string
): readonly BriqueSortDescriptor[] {
  const facetKey = resolveCategoriesFacetKey(instanceId);
  return [
    {
      id: facetKey === 'categories' ? 'categorie' : `categorie:${facetKey}`,
      sortField: 'categorie',
      ...(facetKey === 'categories' ? {} : { sortFacetKey: facetKey }),
      labelKey: 'filters.sort_categorie',
      defaultDirection: 'asc',
      order: 50,
    },
  ];
}

/**
 * Prépare le Carnet cible avant transfert inter-Carnets :
 * active les instances `categories` utilisées et duplique de manière idempotente
 * les entrées du catalogue référencées par les fiches déplacées lorsqu'elles manquent.
 */
export function prepareCategoriesTransfer(
  records: readonly CanonicalRecord[],
  targetSpace: CanonicalSpace,
  sourceSpace?: Pick<CanonicalSpace, 'payload'> | null
): { readonly nextSpacePatch: JsonObject; readonly addedReferenceCount: number } {
  const curEnabled = Array.isArray(targetSpace.payload?.enabledModules)
    ? [...(targetSpace.payload.enabledModules as string[])]
    : [];
  const nextSpacePatch: JsonObject = {};
  const referencedByKey = new Map<string, Set<string>>();

  for (const rec of records) {
    for (const fk of Object.keys(rec.facets ?? {})) {
      if (fk !== 'categories' && !fk.startsWith('categories:')) continue;
      if (!curEnabled.includes(fk)) curEnabled.push(fk);
      const ids = readSelectedCategoryIds(rec, fk);
      if (ids.length === 0) continue;
      let bucket = referencedByKey.get(fk);
      if (!bucket) {
        bucket = new Set<string>();
        referencedByKey.set(fk, bucket);
      }
      for (const id of ids) bucket.add(id);
    }
  }

  let addedReferenceCount = 0;
  for (const [fk, idSet] of referencedByKey.entries()) {
    const existing = readCategoriesCatalogFromSpace(targetSpace, fk);
    const existingIds = new Set(existing.map((c) => c.id));
    const sourceCatalog = sourceSpace ? readCategoriesCatalogFromSpace(sourceSpace, fk) : [];
    const sourceById = new Map(sourceCatalog.map((c) => [c.id, c]));
    const merged: CategoryItemDef[] = [...existing];
    let addedForKey = 0;

    for (const catId of idSet) {
      if (existingIds.has(catId)) continue;
      existingIds.add(catId);
      const fromSource = sourceById.get(catId);
      const fallbackTone = VALID_TONE_IDS[merged.length % VALID_TONE_IDS.length];
      merged.push(
        fromSource
          ? { id: fromSource.id, label: fromSource.label, toneId: normalizeToneId(fromSource.toneId, fallbackTone) }
          : { id: catId, label: catId, toneId: fallbackTone }
      );
      addedForKey += 1;
    }

    if (addedForKey > 0) {
      addedReferenceCount += addedForKey;
      const patch = buildCatalogSpacePatch(targetSpace.payload?.[fk], fk, merged);
      Object.assign(nextSpacePatch, patch);
    }
  }

  nextSpacePatch.enabledModules = curEnabled;
  return { nextSpacePatch, addedReferenceCount };
}
