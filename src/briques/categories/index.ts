/**
 * @file src/briques/categories/index.ts
 * @description Brique modulaire optionnelle « Catégories » (`categories`, Carnet #1) :
 *   - `allowMultipleInstances: true` compatible `Option M1` (`categories:<uuidv7>`) ;
 *   - multi-sélection, pastilles teintées `data-carnet-tone="1..12"`, ajout rapide validé ;
 *   - cycle DOM pur `mount()` / `unmount()` à `0 ms` strictement Zéro Trace.
 */

import type { JsonObject, UUIDv7 } from '../../contracts/core.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type {
  BriqueMountContext, BriquePlugin, BriqueTransferPreparationResult, BriqueUsageReport,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { generateUuidV7 } from '../../compute/uuidv7.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';
import {
  VALID_TONE_IDS,
  buildCatalogSpacePatch,
  buildUpdatedCategoryFacet,
  getCategoriesDictionaryEntries,
  normalizeToneId,
  readCategoriesCatalogFromSpace,
  readSelectedCategoryIds,
  resolveCategoriesFacetKey,
  validateNewCategoryLabel,
  type CategoriesCatalogChange,
  type CategoriesFacetChange,
  type CategoryItemDef,
} from './categoriesHelpers.ts';

export {
  VALID_TONE_IDS,
  getCategoriesDictionaryEntries,
  readCategoriesCatalogFromSpace,
  readSelectedCategoryIds,
  resolveCategoriesFacetKey,
  validateNewCategoryLabel,
};
export type { CategoriesCatalogChange, CategoriesFacetChange, CategoryItemDef };

export interface CategoriesMountContext extends BriqueMountContext<HTMLElement> {
  readonly record?: Pick<CanonicalRecord, 'id' | 'facets' | 'hlcUpdated'> | null;
  readonly catalog?: readonly CategoryItemDef[];
  readonly doc?: Document;
  readonly i18n?: I18nContract;
  readonly onFacetChange?: (change: CategoriesFacetChange) => boolean | void | Promise<boolean | void>;
  readonly onCatalogChange?: (change: CategoriesCatalogChange) => boolean | void | Promise<boolean | void>;
}

export interface CategoriesBriquePlugin extends BriquePlugin<HTMLElement> {
  readonly briqueId: 'categories';
  mount(ctx: CategoriesMountContext): void;
  unmount(instanceId?: string): void;
  getDictionaryEntries(carnetId: UUIDv7, instanceId?: string): readonly DataDictionaryEntry[];
}

interface MountedCategoriesSession {
  readonly facetKey: string;
  readonly container: HTMLElement;
  readonly abortController: AbortController;
  readonly cleanupExternalSignal: () => void;
  cleanupDynamicListeners: () => void;
}

const activeSessions = new Set<MountedCategoriesSession>();
let fieldSeq = 0;

function destroySession(session: MountedCategoriesSession): void {
  activeSessions.delete(session);
  session.cleanupExternalSignal();
  session.cleanupDynamicListeners();
  session.abortController.abort();
  session.container.replaceChildren();
}

function unmountCategories(instanceId?: string): void {
  const targetKey = instanceId ? resolveCategoriesFacetKey(instanceId) : null;
  for (const session of Array.from(activeSessions)) {
    if (!targetKey || session.facetKey === targetKey) destroySession(session);
  }
}

function mountCategories(ctx: CategoriesMountContext): void {
  const facetKey = resolveCategoriesFacetKey(ctx.instanceId);
  const resolvedInstanceId = facetKey === 'categories' ? null : facetKey;
  for (const existing of Array.from(activeSessions)) {
    if (existing.container === ctx.container) destroySession(existing);
  }
  const container = ctx.container;
  const doc = resolveDoc(ctx.doc ?? container.ownerDocument ?? undefined, 'categoriesBriquePlugin');
  const i18nSvc = ctx.i18n ?? defaultI18n;
  const abortController = new AbortController();

  let catalog: CategoryItemDef[] = (ctx.catalog ?? readCategoriesCatalogFromSpace(ctx.space, facetKey)).map(
    (c) => ({ id: c.id, label: c.label, toneId: normalizeToneId(c.toneId) })
  );
  let stateFacets: Record<string, JsonObject> = { ...(ctx.record?.facets ?? {}) };
  let selectedIds: string[] = readSelectedCategoryIds({ facets: stateFacets }, facetKey);

  const onExternalAbort = (): void => {
    destroySession(session);
  };
  if (ctx.signal) {
    if (ctx.signal.aborted) return;
    ctx.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const session: MountedCategoriesSession = {
    facetKey,
    container,
    abortController,
    cleanupExternalSignal: () => ctx.signal?.removeEventListener('abort', onExternalAbort),
    cleanupDynamicListeners: () => {},
  };
  activeSessions.add(session);

  const rootEl = mkEl(doc, 'div', 'cami-brique-category-root');
  rootEl.setAttribute('data-brique-id', 'categories');
  rootEl.setAttribute('data-instance-id', facetKey);
  rootEl.appendChild(mkEl(doc, 'span', 'cami-brique-category-label', i18nSvc.t('brique.categories.label')));
  const listEl = mkEl(doc, 'div', 'cami-brique-category-list');
  listEl.setAttribute('role', 'group');
  listEl.setAttribute('aria-label', i18nSvc.t('brique.categories.label'));
  rootEl.appendChild(listEl);

  if (ctx.readOnly) {
    rootEl.classList.add('cami-brique-category-readonly');
    const chosen = catalog.filter((c) => selectedIds.includes(c.id));
    if (chosen.length === 0) {
      listEl.appendChild(mkEl(doc, 'span', 'cami-brique-category-empty', i18nSvc.t('brique.categories.empty_readonly')));
    } else {
      for (const item of chosen) {
        const pill = mkEl(doc, 'span', 'cami-brique-category-pill', item.label);
        pill.setAttribute('data-carnet-tone', item.toneId);
        pill.setAttribute('data-category-id', item.id);
        pill.setAttribute('data-selected', 'true');
        listEl.appendChild(pill);
      }
    }
    container.appendChild(rootEl);
    return;
  }

  fieldSeq += 1;
  const errorEl = mkEl(doc, 'span', 'cami-field-error cami-brique-category-error');
  errorEl.setAttribute('role', 'alert');
  errorEl.setAttribute('hidden', '');

  const showError = (msg: string | null): void => {
    if (msg) {
      errorEl.textContent = msg;
      errorEl.removeAttribute('hidden');
      inputEl.setAttribute('aria-invalid', 'true');
    } else {
      errorEl.textContent = '';
      errorEl.setAttribute('hidden', '');
      inputEl.removeAttribute('aria-invalid');
    }
  };

  const persistSelection = async (nextIds: string[]): Promise<boolean> => {
    const prevIds = [...selectedIds];
    const prevFacets = { ...stateFacets };
    const nextFacet = buildUpdatedCategoryFacet(stateFacets[facetKey], nextIds);
    const nextFacets: Record<string, JsonObject> = { ...stateFacets };
    if (nextFacet) nextFacets[facetKey] = nextFacet;
    else delete nextFacets[facetKey];
    let accepted = true;
    try {
      if (ctx.onFacetChange) {
        const res = await ctx.onFacetChange({
          briqueId: 'categories', facetKey, instanceId: resolvedInstanceId, categoryIds: nextIds, facet: nextFacet,
        });
        if (res === false) accepted = false;
      } else if (ctx.commandBus && ctx.record) {
        const out = await ctx.commandBus.dispatch({
          kind: 'record.update', recordId: ctx.record.id, targetCarnetId: ctx.carnetId, patch: { facets: nextFacets },
        });
        if (!out.ok) accepted = false;
      }
    } catch {
      accepted = false;
    }
    if (!accepted) {
      selectedIds = prevIds;
      stateFacets = prevFacets;
      showError(i18nSvc.t('brique.categories.error_save'));
      return false;
    }
    selectedIds = nextIds;
    stateFacets = nextFacets;
    showError(null);
    return true;
  };

  const renderInteractivePills = (): void => {
    session.cleanupDynamicListeners();
    listEl.replaceChildren();
    const disposers: Array<() => void> = [];
    if (catalog.length === 0) {
      listEl.appendChild(mkEl(doc, 'span', 'cami-brique-category-empty', i18nSvc.t('brique.categories.empty_catalog')));
    } else {
      for (const item of catalog) {
        const isSelected = selectedIds.includes(item.id);
        const btn = mkEl(doc, 'button', 'cami-brique-category-pill cami-brique-category-toggle', item.label);
        btn.setAttribute('type', 'button');
        btn.setAttribute('data-carnet-tone', item.toneId);
        btn.setAttribute('data-category-id', item.id);
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        const toggle = (): void => {
          const next = selectedIds.includes(item.id)
            ? selectedIds.filter((id) => id !== item.id)
            : [...selectedIds, item.id];
          void persistSelection(next).then(() => {
            if (!abortController.signal.aborted) renderInteractivePills();
          });
        };
        btn.addEventListener('click', toggle, { signal: abortController.signal });
        disposers.push(() => btn.removeEventListener('click', toggle));
        listEl.appendChild(btn);
      }
    }
    session.cleanupDynamicListeners = () => {
      for (const dispose of disposers) dispose();
    };
  };

  const addRow = mkEl(doc, 'div', 'cami-brique-category-add');
  const inputEl = doc.createElement('input') as HTMLInputElement;
  inputEl.id = `cami-brique-category-input-${fieldSeq}`;
  inputEl.type = 'text';
  inputEl.className = 'cami-field-control cami-brique-category-input';
  inputEl.setAttribute('placeholder', i18nSvc.t('brique.categories.add_placeholder'));
  inputEl.setAttribute('aria-label', i18nSvc.t('brique.categories.add_label'));

  const toneSelect = doc.createElement('select') as HTMLSelectElement;
  toneSelect.className = 'cami-field-control cami-brique-category-tone-select';
  toneSelect.setAttribute('aria-label', i18nSvc.t('brique.categories.tone_label'));
  for (const tid of VALID_TONE_IDS) {
    const opt = doc.createElement('option') as HTMLOptionElement;
    opt.value = tid;
    opt.setAttribute('value', tid);
    opt.textContent = i18nSvc.t('modal3.tone_option', { id: tid });
    toneSelect.appendChild(opt);
  }
  toneSelect.value = VALID_TONE_IDS[catalog.length % VALID_TONE_IDS.length];

  const addBtn = mkEl(doc, 'button', 'cami-btn cami-brique-category-add-btn', i18nSvc.t('brique.categories.add_button'));
  addBtn.setAttribute('type', 'button');

  const handleAdd = async (): Promise<void> => {
    const check = validateNewCategoryLabel(inputEl.value, catalog, i18nSvc);
    if (!check.ok) {
      showError(check.errorMessage);
      return;
    }
    const newItem: CategoryItemDef = {
      id: generateUuidV7(),
      label: check.label,
      toneId: normalizeToneId(toneSelect.value, '1'),
    };
    const nextCatalog = [...catalog, newItem];
    const patch = buildCatalogSpacePatch(ctx.space.payload?.[facetKey], facetKey, nextCatalog);
    let ok = true;
    try {
      if (ctx.onCatalogChange) {
        const res = await ctx.onCatalogChange({
          briqueId: 'categories', facetKey, instanceId: resolvedInstanceId, catalog: nextCatalog, spacePayloadPatch: patch,
        });
        if (res === false) ok = false;
      } else if (ctx.commandBus) {
        const out = await ctx.commandBus.dispatch({
          kind: 'space.upsert',
          space: { ...ctx.space, payload: { ...ctx.space.payload, ...patch } },
        });
        if (!out.ok) ok = false;
      }
    } catch {
      ok = false;
    }
    if (abortController.signal.aborted) return;
    if (!ok) {
      showError(i18nSvc.t('brique.categories.error_save'));
      return;
    }
    catalog = nextCatalog;
    inputEl.value = '';
    toneSelect.value = VALID_TONE_IDS[catalog.length % VALID_TONE_IDS.length];
    await persistSelection([...selectedIds, newItem.id]);
    if (!abortController.signal.aborted) renderInteractivePills();
  };

  const onAddClick = (): void => {
    void handleAdd();
  };
  const onInputKey = (ev: Event): void => {
    if ((ev as KeyboardEvent).key === 'Enter') {
      ev.preventDefault();
      void handleAdd();
    }
  };
  addBtn.addEventListener('click', onAddClick, { signal: abortController.signal });
  inputEl.addEventListener('keydown', onInputKey, { signal: abortController.signal });
  abortController.signal.addEventListener(
    'abort',
    () => {
      addBtn.removeEventListener('click', onAddClick);
      inputEl.removeEventListener('keydown', onInputKey);
    },
    { once: true }
  );

  addRow.appendChild(inputEl);
  addRow.appendChild(toneSelect);
  addRow.appendChild(addBtn);
  rootEl.appendChild(addRow);
  rootEl.appendChild(errorEl);
  renderInteractivePills();
  container.appendChild(rootEl);
}

/** Définition canonique du plugin de brique multi-instances `categories` (`Option M1`). */
export const categoriesBriquePlugin: CategoriesBriquePlugin = {
  id: 'categories',
  briqueId: 'categories',
  labelKey: 'brique.categories.label',
  descriptionKey: 'brique.categories.description',
  iconId: '28B',
  alwaysActive: false,
  allowMultipleInstances: true,
  requiredCapability: 'brique:categories',
  mount: mountCategories,
  unmount: unmountCategories,
  detecterUsageDansDonnees(records: readonly CanonicalRecord[], space: CanonicalSpace): BriqueUsageReport | null {
    const keys = new Set<string>();
    const enabled = Array.isArray(space.payload?.enabledModules) ? space.payload.enabledModules : [];
    for (const mod of enabled) {
      if (typeof mod === 'string' && (mod === 'categories' || mod.startsWith('categories:'))) keys.add(mod);
    }
    for (const k of Object.keys(space.payload ?? {})) {
      if (k === 'categories' || k.startsWith('categories:')) keys.add(k);
    }
    let affectedRecordsCount = 0;
    for (const rec of records) {
      if (rec.deletedAt !== null) continue;
      for (const fk of Object.keys(rec.facets ?? {})) {
        if (fk !== 'categories' && !fk.startsWith('categories:')) continue;
        keys.add(fk);
        if (readSelectedCategoryIds(rec, fk).length > 0) {
          affectedRecordsCount += 1;
          break;
        }
      }
    }
    let labelsCount = 0;
    for (const fk of keys) labelsCount += readCategoriesCatalogFromSpace(space, fk).length;
    if (affectedRecordsCount === 0 && labelsCount === 0) return null;
    return { briqueId: 'categories', affectedRecordsCount, labelsCount, summaryKey: 'brique.categories.usage_summary' };
  },
  preparerDestinationAvantTransfert(
    records: readonly CanonicalRecord[],
    targetSpace: CanonicalSpace
  ): BriqueTransferPreparationResult {
    const curEnabled = Array.isArray(targetSpace.payload?.enabledModules)
      ? [...(targetSpace.payload.enabledModules as string[])]
      : [];
    let addedReferenceCount = 0;
    for (const rec of records) {
      for (const fk of Object.keys(rec.facets ?? {})) {
        if (fk === 'categories' || fk.startsWith('categories:')) {
          if (!curEnabled.includes(fk)) curEnabled.push(fk);
          addedReferenceCount += readSelectedCategoryIds(rec, fk).length;
        }
      }
    }
    return { nextSpacePatch: { enabledModules: curEnabled }, addedReferenceCount };
  },
  async purgeZeroTrace(_carnetId: UUIDv7, instanceId?: string): Promise<void> {
    unmountCategories(instanceId);
  },
  getDataDictionaryEntries: getCategoriesDictionaryEntries,
  getDictionaryEntries: getCategoriesDictionaryEntries,
};

export default categoriesBriquePlugin;
