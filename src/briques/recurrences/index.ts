/**
 * @file src/briques/recurrences/index.ts
 * @description Brique modulaire optionnelle « Récurrences » (`recurrences`, Carnet #1) :
 *   - éditeur structuré compatible `recurrenceEngine.ts` + champs avancés v1 (`recurrenceAdvancedFieldsUi.ts`) ;
 *   - ancrage en lecture seule piloté par la Date principale du Carnet (`4B`) via `recurrenceAnchorUi.ts` ;
 *   - résumé en français naturel mis à jour en direct, validation défensive et cycle `mount()`/`unmount()` Zéro Trace.
 */

import type { JsonObject, RecurrenceIdempotencyKey, UUIDv7 } from '../../contracts/core.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type {
  BriqueMountContext, BriquePlugin, BriqueTransferPreparationResult, BriqueUsageReport,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { normalizePrimaryDateField } from '../../compute/primaryDateMath.ts';
import { extractRecurrenceRule } from '../../compute/recurrenceEngine.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';
import {
  bindAdvancedControlsListeners,
  buildRecurrenceAdvancedControls,
  syncAdvancedControlsState,
  syncAdvancedControlsVisibility,
} from './recurrenceAdvancedFieldsUi.ts';
import {
  bindBaseFormListeners,
  buildRecurrenceFormControls,
  extractCustomDateFieldsFromSpace,
  formatAnchorReadonlyText,
  getIsoWeekdayFromDate,
  getMonthDayFromDate,
  readExactAnchorDateIso,
  readSpaceBizConfigForSummary,
  resolvePrimaryDateFieldLabel,
  setElHidden,
  syncBaseDayButtons,
  syncBaseFormInputs,
  syncBaseFormVisibility,
  type AnchorDateFieldDef,
} from './recurrenceAnchorUi.ts';
import {
  formatRecurrenceRecordSummary,
  getRecurrenceFilterDescriptors,
  getRecurrenceHeaderMenuActions,
  getRecurrencesDictionaryEntries,
  persistRecurrenceFacet,
  triggerCompleteRecurrence,
  triggerDetachRecurrence,
  type CompleteRecurrenceParams,
  type DetachRecurrenceParams,
} from './recurrenceActions.ts';
import {
  DURATION_UNITS,
  MAX_OCCURRENCES_PER_DAY,
  MAX_RECURRENCE_COUNT,
  MAX_RECURRENCE_INTERVAL,
  buildDisabledRecurrenceFacet,
  cloneRecurrenceRule,
  createRecurrenceBadgeElement,
  hasActiveRecurrenceRule,
  isPlainObj,
  readRecurrenceEditorRule,
  summarizeRecurrenceRule,
  toCanonicalRecurrenceFacet,
  validateRecurrenceRuleDraft,
  type RecurrenceAnchor,
  type RecurrenceBadgeOptions,
  type RecurrenceDraft,
  type RecurrenceEditorRule,
  type RecurrenceEndMode,
  type RecurrenceFacetChange,
  type RecurrenceMonthlyMode,
  type RecurrenceValidationResult,
  type RecurrenceYearlyMode,
  type WeekOfMonthNumber,
} from './recurrenceHelpers.ts';

export {
  DURATION_UNITS,
  MAX_OCCURRENCES_PER_DAY,
  MAX_RECURRENCE_COUNT,
  MAX_RECURRENCE_INTERVAL,
  buildDisabledRecurrenceFacet,
  createRecurrenceBadgeElement,
  getRecurrencesDictionaryEntries,
  readExactAnchorDateIso,
  readRecurrenceEditorRule,
  resolvePrimaryDateFieldLabel,
  toCanonicalRecurrenceFacet,
  triggerCompleteRecurrence,
  triggerDetachRecurrence,
  validateRecurrenceRuleDraft,
};
export type {
  AnchorDateFieldDef,
  CompleteRecurrenceParams,
  DetachRecurrenceParams,
  RecurrenceAnchor,
  RecurrenceBadgeOptions,
  RecurrenceDraft,
  RecurrenceEditorRule,
  RecurrenceEndMode,
  RecurrenceFacetChange,
  RecurrenceMonthlyMode,
  RecurrenceValidationResult,
  RecurrenceYearlyMode,
  WeekOfMonthNumber,
};

export interface RecurrencesMountContext extends BriqueMountContext<HTMLElement> {
  readonly record?: Pick<
    CanonicalRecord,
    'id' | 'startLocal' | 'endLocal' | 'dueLocal' | 'facets' | 'recurrenceOriginKey' | 'hlcUpdated'
  > | null;
  readonly occurrenceKey?: RecurrenceIdempotencyKey | null;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
  readonly syncDraftOnInput?: boolean;
  readonly customDateFields?: readonly AnchorDateFieldDef[];
  readonly anchorPriority?: readonly RecurrenceAnchor[];
  readonly getAnchorDateIso?: (anchor: RecurrenceAnchor) => string;
  readonly getExactAnchorDateIso?: (anchor: RecurrenceAnchor) => string;
  readonly subscribeDatesChange?: (listener: () => void) => () => void;
  readonly onFacetChange?: (change: RecurrenceFacetChange) => boolean | void | Promise<boolean | void>;
}

export interface RecurrencesBriquePlugin extends BriquePlugin<HTMLElement> {
  readonly briqueId: 'recurrences';
  mount(ctx: RecurrencesMountContext): void;
  unmount(container?: HTMLElement): void;
  getDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[];
}

interface MountedRecurrenceSession {
  readonly container: HTMLElement;
  readonly abortController: AbortController;
  readonly cleanupExternalSignal: () => void;
}

const activeSessions = new Map<HTMLElement, MountedRecurrenceSession>();
let recSeq = 0;

function destroySession(session: MountedRecurrenceSession): void {
  activeSessions.delete(session.container);
  session.cleanupExternalSignal();
  session.abortController.abort();
  session.container.replaceChildren();
}

function unmountRecurrences(container?: HTMLElement): void {
  if (container) {
    const target = activeSessions.get(container);
    if (target) destroySession(target);
    return;
  }
  for (const session of Array.from(activeSessions.values())) destroySession(session);
}

function mountRecurrences(ctx: RecurrencesMountContext): void {
  const container = ctx.container;
  unmountRecurrences(container);
  const doc = resolveDoc(ctx.doc ?? container.ownerDocument ?? undefined, 'recurrencesBriquePlugin');
  const i18nSvc = ctx.i18n ?? defaultI18n;
  const abortController = new AbortController();

  const effectiveCarnetAnchor: RecurrenceAnchor = normalizePrimaryDateField(
    ctx.carnetPrimaryDateField ?? ctx.space.payload?.primaryDateField
  );
  const customDateFields = ctx.customDateFields ?? extractCustomDateFieldsFromSpace(ctx.space);
  const anchorFieldLabel = resolvePrimaryDateFieldLabel(effectiveCarnetAnchor, customDateFields, i18nSvc);
  const spaceBizConfig = readSpaceBizConfigForSummary(ctx.space);

  let committedEnabled = hasActiveRecurrenceRule(ctx.record);
  let draftEnabled = committedEnabled;
  let draftDirtyActive = false;
  let committedRule = readRecurrenceEditorRule(ctx.record);
  let draftRule: RecurrenceEditorRule = { ...cloneRecurrenceRule(committedRule), anchor: effectiveCarnetAnchor };
  let stateFacets: Record<string, JsonObject> = { ...(ctx.record?.facets ?? {}) };

  const parsedSaved = ctx.record ? extractRecurrenceRule(ctx.record as CanonicalRecord) : null;
  let userTouchedMonthDay = committedEnabled && parsedSaved?.byMonthDay != null;
  let userTouchedWeekdays = committedEnabled && Boolean(parsedSaved?.byWeekdays?.length);
  let manualSlotOverride = false;

  const resolveExactAnchorIso = (): string => {
    if (ctx.getExactAnchorDateIso) return ctx.getExactAnchorDateIso(effectiveCarnetAnchor);
    if (ctx.getAnchorDateIso) return ctx.getAnchorDateIso(effectiveCarnetAnchor);
    return readExactAnchorDateIso(ctx.record, effectiveCarnetAnchor);
  };
  const initBaseIso = resolveExactAnchorIso();
  const initDom = getMonthDayFromDate(initBaseIso);
  const initWd = getIsoWeekdayFromDate(initBaseIso);
  if (initDom !== null && !userTouchedMonthDay) draftRule = { ...draftRule, byMonthDay: initDom };
  if (initWd !== null && !userTouchedWeekdays) draftRule = { ...draftRule, byWeekdays: [initWd], nthWeekday: initWd };
  committedRule = cloneRecurrenceRule(draftRule);

  const onExternalAbort = (): void => destroySession(session);
  if (ctx.signal) {
    if (ctx.signal.aborted) return;
    ctx.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const session: MountedRecurrenceSession = {
    container,
    abortController,
    cleanupExternalSignal: () => ctx.signal?.removeEventListener('abort', onExternalAbort),
  };
  activeSessions.set(container, session);

  const rootEl = mkEl(doc, 'div', 'cami-brique-recurrence-root');
  rootEl.setAttribute('data-brique-id', 'recurrences');
  const headerEl = mkEl(doc, 'div', 'cami-brique-recurrence-header');
  const badgeWrap = mkEl(doc, 'div');
  const summaryEl = mkEl(
    doc,
    'span',
    'cami-brique-recurrence-summary',
    summarizeRecurrenceRule(committedRule, i18nSvc, initBaseIso, committedEnabled, spaceBizConfig)
  );
  const renderBadge = (): void => {
    badgeWrap.replaceChildren();
    const b = createRecurrenceBadgeElement(
      { facets: stateFacets, recurrenceOriginKey: ctx.record?.recurrenceOriginKey ?? null },
      { doc, i18n: i18nSvc }
    );
    if (b) badgeWrap.appendChild(b);
  };
  headerEl.appendChild(badgeWrap);
  headerEl.appendChild(summaryEl);
  rootEl.appendChild(headerEl);
  renderBadge();

  if (ctx.readOnly) {
    rootEl.classList.add('cami-brique-recurrence-readonly');
    const roAnchorInfo = mkEl(doc, 'p', 'cami-field-help', formatAnchorReadonlyText(anchorFieldLabel, initBaseIso, i18nSvc));
    roAnchorInfo.setAttribute('data-recurrence-anchor-info', 'true');
    roAnchorInfo.setAttribute('data-recurrence-anchor', effectiveCarnetAnchor);
    rootEl.appendChild(roAnchorInfo);
    container.appendChild(rootEl);
    return;
  }

  recSeq += 1;
  const disposers: Array<() => void> = [];
  const listen = (el: EventTarget, type: string, fn: (ev: Event) => void): void => {
    el.addEventListener(type, fn, { signal: abortController.signal });
    disposers.push(() => el.removeEventListener(type, fn));
  };
  const ui = buildRecurrenceFormControls(doc, i18nSvc, recSeq, draftRule, anchorFieldLabel, initBaseIso, draftEnabled);
  const adv = buildRecurrenceAdvancedControls(doc, i18nSvc, recSeq, draftRule);
  ui.gridEl.appendChild(adv.perDayWrap);

  const showErrors = (errs: readonly string[]): void => {
    ui.errorEl.textContent = errs.join(' ');
    setElHidden(ui.errorEl, errs.length === 0);
  };
  const syncSummary = (): void => {
    const anchorIso = resolveExactAnchorIso();
    summaryEl.textContent = summarizeRecurrenceRule(draftRule, i18nSvc, anchorIso, draftEnabled, spaceBizConfig);
    ui.anchorInfoEl.textContent = formatAnchorReadonlyText(anchorFieldLabel, anchorIso, i18nSvc);
    setElHidden(ui.noAnchorEl, !draftEnabled || anchorIso.length > 0);
  };
  const syncVisibility = (): void => {
    syncBaseFormVisibility(ui, draftRule, draftEnabled);
    syncAdvancedControlsVisibility(adv, draftRule, draftEnabled);
    syncSummary();
  };
  const emitDraftChange = (val: JsonObject | null): void => {
    if (!ctx.onFacetChange) return;
    void ctx.onFacetChange({ briqueId: 'recurrences', facetKey: 'recurrences', value: val, rule: draftRule, facet: val });
  };
  const syncDraftLive = (): void => {
    const anchorIso = resolveExactAnchorIso();
    const anchorErr = i18nSvc.t('brique.recurrences.error_anchor_required');
    syncSummary();
    if (!draftEnabled) {
      if (ui.errorEl.textContent === anchorErr) showErrors([]);
      if (!ctx.syncDraftOnInput || !ctx.onFacetChange) return;
      if (committedEnabled) emitDraftChange(buildDisabledRecurrenceFacet(stateFacets.recurrences));
      else if (draftDirtyActive) {
        draftDirtyActive = false;
        emitDraftChange(null);
      }
      return;
    }
    if (!anchorIso) {
      showErrors([anchorErr]);
      return;
    }
    if (ui.errorEl.textContent === anchorErr) showErrors([]);
    if (!ctx.syncDraftOnInput || !ctx.onFacetChange) return;
    if (!validateRecurrenceRuleDraft(draftRule, anchorIso, i18nSvc).ok) return;
    draftDirtyActive = true;
    emitDraftChange(toCanonicalRecurrenceFacet(draftRule, stateFacets.recurrences));
  };
  const markMutated = (): void => {
    draftEnabled = true;
    syncDraftLive();
  };

  bindBaseFormListeners({
    ui,
    listen,
    getDraft: () => draftRule,
    setDraft: (next) => { draftRule = next; },
    setEnabled: (enabled) => { draftEnabled = enabled; },
    markTouchedWeekdays: () => {
      userTouchedWeekdays = true;
      manualSlotOverride = true;
    },
    markTouchedMonthDay: () => { userTouchedMonthDay = true; },
    showErrors,
    onSyncVisibility: syncVisibility,
    onSyncLive: syncDraftLive,
    onMutated: markMutated,
  });
  bindAdvancedControlsListeners({
    doc,
    i18nSvc,
    adv,
    signal: abortController.signal,
    listen,
    getDraft: () => draftRule,
    setDraft: (next) => { draftRule = next; },
    getAnchorIso: resolveExactAnchorIso,
    getDefaultWeekday: () => getIsoWeekdayFromDate(resolveExactAnchorIso()) ?? draftRule.nthWeekday ?? 1,
    markTouchedWeekdays: () => { userTouchedWeekdays = true; },
    markTouchedMonthDay: () => { userTouchedMonthDay = true; },
    isManualOverride: () => manualSlotOverride,
    setManualOverride: (manual) => { manualSlotOverride = manual; },
    onSyncBaseWeekdays: (days) => syncBaseDayButtons(ui, days),
    onSyncVisibility: syncVisibility,
    onMutated: markMutated,
  });

  if (ctx.subscribeDatesChange) {
    disposers.push(ctx.subscribeDatesChange(() => {
      const anchorIso = resolveExactAnchorIso();
      if (anchorIso) {
        const dom = getMonthDayFromDate(anchorIso);
        const wd = getIsoWeekdayFromDate(anchorIso);
        if (dom !== null && !userTouchedMonthDay) {
          draftRule = { ...draftRule, byMonthDay: dom };
          ui.monthDayInput.value = String(dom);
          adv.yearlyDayInput.value = String(dom);
        }
        if (wd !== null && !userTouchedWeekdays) {
          draftRule = { ...draftRule, byWeekdays: [wd], nthWeekday: wd };
          syncBaseDayButtons(ui, draftRule.byWeekdays);
        }
      }
      syncDraftLive();
    }));
  }

  listen(ui.saveBtn, 'click', () => {
    if (!draftEnabled) {
      if (!committedEnabled) {
        showErrors([]);
        return;
      }
      const nextFacet = buildDisabledRecurrenceFacet(stateFacets.recurrences);
      const nextFacets: Record<string, JsonObject> = { ...stateFacets, recurrences: nextFacet };
      void (async () => {
        const ok = await persistRecurrenceFacet({
          onFacetChange: ctx.onFacetChange, commandBus: ctx.commandBus, recordId: ctx.record?.id,
          carnetId: ctx.carnetId, draftRule, nextFacet, nextFacets,
        });
        if (abortController.signal.aborted) return;
        if (!ok) {
          showErrors([i18nSvc.t('brique.recurrences.error_save')]);
          return;
        }
        committedEnabled = false;
        draftEnabled = false;
        draftDirtyActive = false;
        stateFacets = nextFacets;
        showErrors([]);
        syncVisibility();
        renderBadge();
      })();
      return;
    }
    const check = validateRecurrenceRuleDraft(draftRule, resolveExactAnchorIso(), i18nSvc);
    if (!check.ok) {
      showErrors(check.errors);
      return;
    }
    const nextFacet = toCanonicalRecurrenceFacet(draftRule, stateFacets.recurrences);
    const nextFacets: Record<string, JsonObject> = { ...stateFacets, recurrences: nextFacet };
    void (async () => {
      const ok = await persistRecurrenceFacet({
        onFacetChange: ctx.onFacetChange, commandBus: ctx.commandBus, recordId: ctx.record?.id,
        carnetId: ctx.carnetId, draftRule, nextFacet, nextFacets,
      });
      if (abortController.signal.aborted) return;
      if (!ok) {
        showErrors([i18nSvc.t('brique.recurrences.error_save')]);
        return;
      }
      committedEnabled = true;
      draftEnabled = true;
      draftDirtyActive = false;
      committedRule = cloneRecurrenceRule(draftRule);
      stateFacets = nextFacets;
      showErrors([]);
      syncSummary();
      renderBadge();
    })();
  });
  listen(ui.cancelBtn, 'click', () => {
    draftEnabled = committedEnabled;
    draftRule = cloneRecurrenceRule(committedRule);
    syncBaseFormInputs(ui, draftRule, draftEnabled);
    syncAdvancedControlsState(adv, draftRule);
    syncVisibility();
    showErrors([]);
    if (ctx.syncDraftOnInput && ctx.onFacetChange) {
      if (isPlainObj(stateFacets.recurrences)) emitDraftChange(stateFacets.recurrences);
      else if (draftDirtyActive) {
        draftDirtyActive = false;
        emitDraftChange(null);
      }
    }
  });

  abortController.signal.addEventListener('abort', () => { for (const d of disposers) d(); }, { once: true });
  rootEl.appendChild(ui.noAnchorEl);
  rootEl.appendChild(ui.gridEl);
  rootEl.appendChild(adv.autoPreselectPanel);
  rootEl.appendChild(ui.weekdaysRow);
  rootEl.appendChild(ui.monthlyRow);
  rootEl.appendChild(adv.yearlyPanel);
  rootEl.appendChild(adv.multiWeeksPanel);
  rootEl.appendChild(adv.monthWeekPanel);
  rootEl.appendChild(ui.bizRow);
  rootEl.appendChild(ui.endRow);
  rootEl.appendChild(ui.errorEl);
  rootEl.appendChild(ui.actionsEl);
  syncVisibility();
  container.appendChild(rootEl);
}

/** Définition canonique du plugin de brique `recurrences`. */
export const recurrencesBriquePlugin: RecurrencesBriquePlugin = {
  id: 'recurrences',
  briqueId: 'recurrences',
  labelKey: 'brique.recurrences.label',
  descriptionKey: 'brique.recurrences.description',
  iconId: 'cami-ico-recurrence',
  alwaysActive: false,
  allowMultipleInstances: false,
  requiredCapability: 'brique:recurrences',
  mount: mountRecurrences,
  unmount: unmountRecurrences,
  detecterUsageDansDonnees(records: readonly CanonicalRecord[]): BriqueUsageReport | null {
    let affectedRecordsCount = 0;
    for (const rec of records) {
      if (rec.deletedAt !== null) continue;
      const recFacet = rec.facets?.recurrences;
      if (isPlainObj(recFacet) && (recFacet.enabled === false || recFacet.isRecurring === false)) continue;
      if (extractRecurrenceRule(rec) !== null || (isPlainObj(recFacet) && Object.keys(recFacet).length > 0)) {
        affectedRecordsCount += 1;
      }
    }
    if (affectedRecordsCount === 0) return null;
    return { briqueId: 'recurrences', affectedRecordsCount, labelsCount: 1, summaryKey: 'brique.recurrences.usage_summary' };
  },
  preparerDestinationAvantTransfert(
    _records: readonly CanonicalRecord[], targetSpace: CanonicalSpace
  ): BriqueTransferPreparationResult {
    const curEnabled = Array.isArray(targetSpace.payload?.enabledModules) ? (targetSpace.payload.enabledModules as string[]) : [];
    const nextEnabled = curEnabled.includes('recurrences') ? curEnabled : [...curEnabled, 'recurrences'];
    return { nextSpacePatch: { enabledModules: nextEnabled }, addedReferenceCount: 0 };
  },
  async purgeZeroTrace(_carnetId: UUIDv7): Promise<void> {
    unmountRecurrences();
  },
  getDataDictionaryEntries: getRecurrencesDictionaryEntries,
  getDictionaryEntries: getRecurrencesDictionaryEntries,
  formatRecordSummary: formatRecurrenceRecordSummary,
  getHeaderMenuActions: getRecurrenceHeaderMenuActions,
  getFilterDescriptors: getRecurrenceFilterDescriptors,
};

export default recurrencesBriquePlugin;
