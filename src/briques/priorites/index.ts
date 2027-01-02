/**
 * @file src/briques/priorites/index.ts
 * @description Brique modulaire optionnelle « Priorités » (`priorites`, Carnet #1) :
 *   - 5 niveaux système verrouillés (`faible`, `normale` défaut, `important`, `urgent`, `super`) ;
 *   - niveau `'critique'` calculé dynamiquement sur élément actif échu (sauf `'super'`) ;
 *   - champ `NULL` (« Non prioritaire ») et priorités personnalisées scopées par Carnet ;
 *   - cycle DOM pur `mount()` / `unmount()` multi-instances sûr (`Map<HTMLElement, Session>`).
 */

import type { JsonObject, PriorityCode, UUIDv7 } from '../../contracts/core.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type {
  BriqueMountContext,
  BriquePlugin,
  BriqueTransferPreparationResult,
  BriqueUsageReport,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { normalizePrimaryDateField } from '../../compute/primaryDateMath.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { createPriorityBadge, type BadgeController } from '../../ui-kit/badge.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';
import {
  LOCKED_PRIORITY_CODES,
  buildUnifiedCustomPrioritiesSpacePatch,
  buildUpdatedPriorityFacet,
  encodeSelectionValue,
  evaluatePriorityEffective,
  extractCustomPriorityId,
  getPriorityConfigTabDescriptor,
  getPriorityDictionaryEntries,
  getPriorityFilterDescriptors,
  getPrioritySortDescriptors,
  isLockedPriority,
  isPlainObj,
  preparePrioritesTransfer,
  readCustomPrioritiesFromSpace,
  resolveDefBaseCode,
  resolveEffectivePriority,
  type CustomPriorityDef,
  type EffectivePriorityResult,
  type PriorityFacetChange,
} from './prioritesHelpers.ts';

export {
  LOCKED_PRIORITY_CODES,
  buildUnifiedCustomPrioritiesSpacePatch,
  readCustomPrioritiesFromSpace,
  resolveEffectivePriority,
};
export type { CustomPriorityDef, EffectivePriorityResult, PriorityFacetChange };

export interface PrioritesMountContext extends BriqueMountContext<HTMLElement> {
  readonly record?: (Pick<CanonicalRecord, 'id' | 'statusCode' | 'priorityCode' | 'facets' | 'hlcUpdated'> &
    Partial<Pick<
      CanonicalRecord,
      'startLocal' | 'startUtcMs' | 'startTz' | 'dueLocal' | 'dueUtcMs' | 'endLocal' | 'endUtcMs' | 'endTz' | 'timeMode' | 'archivedAtMs' | 'trashedAtMs' | 'deletedAt'
    >>) | null;
  readonly customPriorities?: readonly CustomPriorityDef[];
  readonly nowMs?: number;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
  readonly onFacetChange?: (change: PriorityFacetChange) => boolean | void | Promise<boolean | void>;
}

export interface PrioritesBriquePlugin extends BriquePlugin<HTMLElement> {
  readonly briqueId: 'priorites';
  mount(ctx: PrioritesMountContext): void;
  unmount(container?: HTMLElement): void;
  preparerDestinationAvantTransfert(
    records: readonly CanonicalRecord[],
    targetSpace: CanonicalSpace,
    sourceSpace?: Pick<CanonicalSpace, 'payload'> | null
  ): BriqueTransferPreparationResult;
  getDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[];
}

interface MountedPrioritesSession {
  readonly container: HTMLElement;
  readonly abortController: AbortController;
  readonly cleanupExternalSignal: () => void;
  badgeCtrl: BadgeController | null;
}

const activeSessions = new Map<HTMLElement, MountedPrioritesSession>();
let selectSeq = 0;

function destroySession(session: MountedPrioritesSession): void {
  activeSessions.delete(session.container);
  session.cleanupExternalSignal();
  session.abortController.abort();
  if (session.badgeCtrl) {
    session.badgeCtrl.unmount();
    session.badgeCtrl = null;
  }
  session.container.replaceChildren();
}

function unmountPriorites(container?: HTMLElement): void {
  if (container) {
    const target = activeSessions.get(container);
    if (target) destroySession(target);
    return;
  }
  for (const session of Array.from(activeSessions.values())) {
    destroySession(session);
  }
}

function mountPriorites(ctx: PrioritesMountContext): void {
  const container = ctx.container;
  unmountPriorites(container);
  const doc = resolveDoc(ctx.doc ?? container.ownerDocument ?? undefined, 'prioritesBriquePlugin');
  const i18nSvc = ctx.i18n ?? defaultI18n;
  const abortController = new AbortController();
  const customList = ctx.customPriorities ?? readCustomPrioritiesFromSpace(ctx.space);
  const nowMs = typeof ctx.nowMs === 'number' && Number.isFinite(ctx.nowMs) ? ctx.nowMs : Date.now();
  const defaultPrio = isLockedPriority(ctx.space.payload?.defaultPriority)
    ? ctx.space.payload.defaultPriority
    : 'normale';

  const primaryDateField = normalizePrimaryDateField(
    ctx.carnetPrimaryDateField ?? ctx.space.payload?.primaryDateField
  );
  const currentRecord: NonNullable<PrioritesMountContext['record']> = ctx.record ?? {
    id: ctx.carnetId,
    statusCode: 'active',
    priorityCode: defaultPrio,
    dueUtcMs: null,
    facets: {},
    hlcUpdated: '',
  };

  let stateRecord = { ...currentRecord, facets: { ...(currentRecord.facets ?? {}) } };
  let committedValue = encodeSelectionValue(
    stateRecord.priorityCode,
    extractCustomPriorityId(stateRecord),
    customList
  );

  const onExternalAbort = (): void => {
    destroySession(session);
  };
  if (ctx.signal) {
    if (ctx.signal.aborted) return;
    ctx.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const session: MountedPrioritesSession = {
    container,
    abortController,
    cleanupExternalSignal: () => {
      ctx.signal?.removeEventListener('abort', onExternalAbort);
    },
    badgeCtrl: null,
  };
  activeSessions.set(container, session);

  const rootEl = mkEl(doc, 'div', 'cami-brique-priority-root');
  rootEl.setAttribute('data-brique-id', 'priorites');
  const previewSlot = mkEl(doc, 'div', 'cami-brique-priority-preview');

  const renderPreview = (): void => {
    if (session.badgeCtrl) {
      session.badgeCtrl.unmount();
      session.badgeCtrl = null;
    }
    previewSlot.replaceChildren();
    const effective = resolveEffectivePriority(stateRecord, nowMs, customList, primaryDateField);
    if (effective.code !== null) {
      const badge = createPriorityBadge(effective.code, {
        customLabel: effective.customLabel,
        className: 'cami-brique-priority-badge',
        doc,
      });
      badge.mount(previewSlot);
      session.badgeCtrl = badge;
    } else {
      const noneBadge = mkEl(
        doc,
        'span',
        'cami-badge cami-brique-priority-badge cami-brique-priority-none',
        i18nSvc.t('priority.none')
      );
      noneBadge.setAttribute('data-priority', 'none');
      previewSlot.appendChild(noneBadge);
    }
    if (effective.isDynamicOverdue) {
      const hintEl = mkEl(
        doc,
        'span',
        'cami-brique-priority-overdue-hint',
        i18nSvc.t('brique.priorites.dynamic_overdue_hint')
      );
      previewSlot.appendChild(hintEl);
    }
  };

  if (ctx.readOnly) {
    rootEl.classList.add('cami-brique-priority-readonly');
    const lbl = mkEl(doc, 'span', 'cami-brique-priority-label', i18nSvc.t('dictionary.core.priority.label'));
    const row = mkEl(doc, 'div', 'cami-brique-priority-row');
    row.appendChild(lbl);
    row.appendChild(previewSlot);
    rootEl.appendChild(row);
    renderPreview();
    container.appendChild(rootEl);
    return;
  }

  selectSeq += 1;
  const selectId = `cami-brique-priority-select-${selectSeq}`;
  const errorEl = mkEl(doc, 'span', 'cami-field-error cami-brique-priority-error');
  errorEl.setAttribute('role', 'alert');
  errorEl.setAttribute('hidden', '');

  const labelEl = mkEl(
    doc,
    'label',
    'cami-field-label cami-brique-priority-label',
    i18nSvc.t('dictionary.core.priority.label')
  );
  labelEl.setAttribute('for', selectId);

  const selectEl = doc.createElement('select') as HTMLSelectElement;
  selectEl.id = selectId;
  selectEl.className = 'cami-field-control cami-brique-priority-select';
  selectEl.setAttribute('aria-label', i18nSvc.t('dictionary.core.priority.label'));

  const addOption = (value: string, label: string): void => {
    const opt = doc.createElement('option') as HTMLOptionElement;
    opt.value = value;
    opt.setAttribute('value', value);
    opt.textContent = label;
    selectEl.appendChild(opt);
  };

  addOption('', i18nSvc.t('priority.none'));
  for (const code of LOCKED_PRIORITY_CODES) {
    addOption(code, i18nSvc.t(`priority.${code}`));
  }
  for (const def of customList) {
    const baseCode = resolveDefBaseCode(def, 'normale');
    addOption(
      `custom:${def.id}`,
      i18nSvc.t('brique.priorites.custom_group_option', {
        label: def.label,
        base: i18nSvc.t(`priority.${baseCode}`),
      })
    );
  }
  selectEl.value = committedValue;

  const showError = (msg: string | null): void => {
    if (msg) {
      errorEl.textContent = msg;
      errorEl.removeAttribute('hidden');
      selectEl.setAttribute('aria-invalid', 'true');
    } else {
      errorEl.textContent = '';
      errorEl.setAttribute('hidden', '');
      selectEl.removeAttribute('aria-invalid');
    }
  };

  const onSelectChange = (): void => {
    void (async () => {
      const rawVal = selectEl.value;
      let nextCode: PriorityCode | null = null;
      let nextCustomId: string | null = null;
      let isValid = false;

      if (rawVal === '') {
        nextCode = null;
        isValid = true;
      } else if (isLockedPriority(rawVal)) {
        nextCode = rawVal;
        isValid = true;
      } else if (rawVal.startsWith('custom:')) {
        const cid = rawVal.slice('custom:'.length);
        const def = customList.find((item) => item.id === cid);
        if (def) {
          nextCode = resolveDefBaseCode(def, 'normale');
          nextCustomId = def.id;
          isValid = true;
        }
      }

      if (!isValid) {
        selectEl.value = committedValue;
        showError(i18nSvc.t('brique.priorites.invalid_selection'));
        return;
      }

      const prevSnapshot = { ...stateRecord, facets: { ...stateRecord.facets } };
      const nextFacet = buildUpdatedPriorityFacet(stateRecord.facets?.priorites, nextCustomId);
      const prevSlot = isPlainObj(stateRecord.facets?.priorites) ? { ...stateRecord.facets.priorites } : {};
      const nextFacets: Record<string, JsonObject> = {
        ...(stateRecord.facets ?? {}),
        priorites: nextFacet ?? { ...prevSlot, customPriorityId: null },
      };

      let accepted = true;
      try {
        if (ctx.onFacetChange) {
          const res = await ctx.onFacetChange({
            briqueId: 'priorites',
            priorityCode: nextCode,
            customPriorityId: nextCustomId,
            facet: nextFacet,
          });
          if (res === false) accepted = false;
        } else if (ctx.commandBus && ctx.record) {
          const out = await ctx.commandBus.dispatch({
            kind: 'record.update',
            recordId: ctx.record.id,
            targetCarnetId: ctx.carnetId,
            patch: { priorityCode: nextCode, facets: nextFacets },
          });
          if (!out.ok) accepted = false;
        }
      } catch {
        accepted = false;
      }

      if (abortController.signal.aborted) return;
      if (!accepted) {
        stateRecord = prevSnapshot;
        selectEl.value = committedValue;
        showError(i18nSvc.t('brique.priorites.invalid_selection'));
        renderPreview();
        return;
      }

      stateRecord = { ...stateRecord, priorityCode: nextCode, facets: nextFacets };
      committedValue = rawVal;
      showError(null);
      renderPreview();
    })();
  };

  selectEl.addEventListener('change', onSelectChange, { signal: abortController.signal });
  abortController.signal.addEventListener(
    'abort',
    () => {
      selectEl.removeEventListener('change', onSelectChange);
    },
    { once: true }
  );

  const row = mkEl(doc, 'div', 'cami-brique-priority-row');
  row.appendChild(selectEl);
  row.appendChild(previewSlot);
  rootEl.appendChild(labelEl);
  rootEl.appendChild(row);
  rootEl.appendChild(errorEl);
  renderPreview();
  container.appendChild(rootEl);
}

/** Définition canonique du plugin de brique `priorites`. */
export const prioritesBriquePlugin: PrioritesBriquePlugin = {
  id: 'priorites',
  briqueId: 'priorites',
  labelKey: 'brique.priorites.label',
  descriptionKey: 'brique.priorites.description',
  iconId: '15B',
  alwaysActive: false,
  allowMultipleInstances: false,
  requiredCapability: 'brique:priorites',
  editorSlot: 'primary',
  mount: mountPriorites,
  unmount: unmountPriorites,
  detecterUsageDansDonnees(records: readonly CanonicalRecord[], space: CanonicalSpace): BriqueUsageReport | null {
    let affectedRecordsCount = 0;
    for (const rec of records) {
      if (rec.deletedAt !== null) continue;
      const facet = rec.facets?.priorites;
      const hasFacet = isPlainObj(facet) && Object.entries(facet).some(([k, v]) => {
        if (k === 'customPriorityId') return typeof v === 'string' && v.trim().length > 0;
        return v !== null && v !== undefined;
      });
      if (rec.priorityCode !== null || hasFacet) {
        affectedRecordsCount += 1;
      }
    }
    const labelsCount = readCustomPrioritiesFromSpace(space).length;
    if (affectedRecordsCount === 0 && labelsCount === 0) return null;
    return {
      briqueId: 'priorites',
      affectedRecordsCount,
      labelsCount,
      summaryKey: 'brique.priorites.usage_summary',
    };
  },
  preparerDestinationAvantTransfert: preparePrioritesTransfer,
  async purgeZeroTrace(_carnetId: UUIDv7): Promise<void> {
    unmountPriorites();
  },
  getDataDictionaryEntries: getPriorityDictionaryEntries,
  getDictionaryEntries: getPriorityDictionaryEntries,
  resolveEffectivePriority: evaluatePriorityEffective,
  getFilterDescriptors: getPriorityFilterDescriptors,
  getSortDescriptors: getPrioritySortDescriptors,
  getConfigTabDescriptor: getPriorityConfigTabDescriptor,
};

export default prioritesBriquePlugin;
