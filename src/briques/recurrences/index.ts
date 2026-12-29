/**
 * @file src/briques/recurrences/index.ts
 * @description Brique modulaire optionnelle « Récurrences » (`recurrences`, Carnet #1) :
 *   - éditeur structuré compatible `recurrenceEngine.ts` + 4 limites `RecurrenceEndRule` ;
 *   - sélecteur dynamique d'ancrage multi-dates via `recurrenceAnchorUi.ts` ;
 *   - résumé en français naturel mis à jour en direct, validation anti-récurrence fantôme
 *     et pont transactionnel `CommandBus`, cycle `mount()`/`unmount()` Zéro Trace.
 */

import type { JsonObject, RecurrenceDurationUnit, RecurrenceIdempotencyKey, UUIDv7 } from '../../contracts/core.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type {
  BriqueMountContext, BriquePlugin, BriqueTransferPreparationResult, BriqueUsageReport,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { RecurrenceFrequency } from '../../contracts/workerQueries.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { extractRecurrenceRule } from '../../compute/recurrenceEngine.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';
import {
  buildRecurrenceAnchorOptions,
  buildRecurrenceFormControls,
  getIsoWeekdayFromDate,
  getMonthDayFromDate,
  mountOccurrenceActionButtons,
  normalizeRecurrenceAnchorKey,
  pickDefaultRecurrenceAnchor,
  readExactAnchorDateIso,
  setElHidden,
  syncAnchorSelectOptions,
  type AnchorDateFieldDef,
  type RecurrenceAnchorOption,
} from './recurrenceAnchorUi.ts';
import {
  DURATION_UNITS,
  MAX_RECURRENCE_COUNT,
  MAX_RECURRENCE_INTERVAL,
  createRecurrenceBadgeElement,
  getRecurrencesDictionaryEntries,
  hasActiveRecurrenceRule,
  isPlainObj,
  persistRecurrenceFacet,
  readRecurrenceEditorRule,
  readStartDateIso,
  summarizeRecurrenceRule,
  toCanonicalRecurrenceFacet,
  triggerCompleteRecurrence,
  triggerDetachRecurrence,
  validateRecurrenceRuleDraft,
  type CompleteRecurrenceParams,
  type DetachRecurrenceParams,
  type RecurrenceAnchor,
  type RecurrenceBadgeOptions,
  type RecurrenceEditorRule,
  type RecurrenceEndMode,
  type RecurrenceFacetChange,
  type RecurrenceMonthlyMode,
  type RecurrenceValidationResult,
} from './recurrenceHelpers.ts';

export {
  DURATION_UNITS,
  MAX_RECURRENCE_COUNT,
  MAX_RECURRENCE_INTERVAL,
  buildRecurrenceAnchorOptions,
  createRecurrenceBadgeElement,
  getRecurrencesDictionaryEntries,
  pickDefaultRecurrenceAnchor,
  readExactAnchorDateIso,
  readRecurrenceEditorRule,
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
  RecurrenceAnchorOption,
  RecurrenceBadgeOptions,
  RecurrenceEditorRule,
  RecurrenceEndMode,
  RecurrenceFacetChange,
  RecurrenceMonthlyMode,
  RecurrenceValidationResult,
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

  let committedEnabled = hasActiveRecurrenceRule(ctx.record);
  let draftEnabled = committedEnabled;
  let committedRule = readRecurrenceEditorRule(ctx.record);
  let draftRule: RecurrenceEditorRule = { ...committedRule, byWeekdays: [...committedRule.byWeekdays] };
  let stateFacets: Record<string, JsonObject> = { ...(ctx.record?.facets ?? {}) };

  const parsedSaved = ctx.record ? extractRecurrenceRule(ctx.record as CanonicalRecord) : null;
  let userTouchedAnchor = committedEnabled && Boolean(parsedSaved?.anchor);
  let userTouchedMonthDay = committedEnabled && parsedSaved?.byMonthDay != null;
  let userTouchedWeekdays = committedEnabled && Boolean(parsedSaved?.byWeekdays?.length);
  let userPickedAnchorExplicitly = false;

  const resolveExactAnchorIso = (anchor: RecurrenceAnchor): string => {
    if (ctx.getExactAnchorDateIso) return ctx.getExactAnchorDateIso(anchor);
    if (ctx.getAnchorDateIso) return ctx.getAnchorDateIso(anchor);
    return readExactAnchorDateIso(ctx.record, anchor);
  };
  const resolveAnchorIso = (anchor: RecurrenceAnchor): string => (
    ctx.getAnchorDateIso ? ctx.getAnchorDateIso(anchor) : readStartDateIso(ctx.record, anchor)
  );
  const resolveValidationAnchorIso = (anchor: RecurrenceAnchor): string => (
    userPickedAnchorExplicitly ? resolveExactAnchorIso(anchor) : resolveAnchorIso(anchor)
  );
  const getAnchorOptions = (): readonly RecurrenceAnchorOption[] => buildRecurrenceAnchorOptions({
    record: ctx.record,
    space: ctx.space,
    customDateFields: ctx.customDateFields,
    currentAnchor: draftRule.anchor,
    getExactDateIso: resolveExactAnchorIso,
    i18nSvc,
  });

  const initialAnchorOpts = getAnchorOptions();
  if (!userTouchedAnchor) {
    draftRule = { ...draftRule, anchor: pickDefaultRecurrenceAnchor(initialAnchorOpts, ctx.anchorPriority) };
  }
  const initBaseIso = resolveValidationAnchorIso(draftRule.anchor);
  const initDom = getMonthDayFromDate(initBaseIso);
  const initWd = getIsoWeekdayFromDate(initBaseIso);
  if (initDom !== null && !userTouchedMonthDay) draftRule = { ...draftRule, byMonthDay: initDom };
  if (initWd !== null && !userTouchedWeekdays) draftRule = { ...draftRule, byWeekdays: [initWd], nthWeekday: initWd };
  committedRule = { ...draftRule, byWeekdays: [...draftRule.byWeekdays] };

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
    summarizeRecurrenceRule(committedRule, i18nSvc, resolveAnchorIso(committedRule.anchor), committedEnabled)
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
    container.appendChild(rootEl);
    return;
  }

  recSeq += 1;
  const disposers: Array<() => void> = [];
  const listen = (el: EventTarget, type: string, fn: (ev: Event) => void): void => {
    el.addEventListener(type, fn, { signal: abortController.signal });
    disposers.push(() => el.removeEventListener(type, fn));
  };
  const ui = buildRecurrenceFormControls(doc, i18nSvc, recSeq, draftRule, initialAnchorOpts);

  const showErrors = (errs: readonly string[]): void => {
    ui.errorEl.textContent = errs.join(' ');
    setElHidden(ui.errorEl, errs.length === 0);
  };
  const syncDayButtons = (): void => {
    for (const btn of ui.dayBtns) {
      const wd = Number(btn.getAttribute('data-weekday'));
      btn.setAttribute('aria-pressed', draftRule.byWeekdays.includes(wd) ? 'true' : 'false');
    }
  };
  const syncSummary = (): void => {
    const anchorIso = resolveValidationAnchorIso(draftRule.anchor);
    summaryEl.textContent = summarizeRecurrenceRule(draftRule, i18nSvc, anchorIso, draftEnabled);
    setElHidden(ui.noAnchorEl, !draftEnabled || anchorIso.length > 0);
  };
  const syncVisibility = (): void => {
    setElHidden(ui.weekdaysRow, draftRule.frequency !== 'weekly');
    setElHidden(ui.monthlyRow, draftRule.frequency !== 'monthly');
    setElHidden(ui.monthDayInput, draftRule.monthlyMode !== 'month_day');
    setElHidden(ui.nthOrdSel, draftRule.monthlyMode !== 'nth_weekday');
    setElHidden(ui.nthWdSel, draftRule.monthlyMode !== 'nth_weekday');
    setElHidden(ui.untilInput, draftRule.endMode !== 'until_date');
    setElHidden(ui.countInput, draftRule.endMode !== 'max_count');
    setElHidden(ui.durAmountInput, draftRule.endMode !== 'duration');
    setElHidden(ui.durUnitSel, draftRule.endMode !== 'duration');
    syncSummary();
  };
  const syncDatePartsFromAnchor = (anchorIso: string): void => {
    if (!anchorIso) return;
    const dom = getMonthDayFromDate(anchorIso);
    const wd = getIsoWeekdayFromDate(anchorIso);
    if (dom !== null && !userTouchedMonthDay) {
      draftRule = { ...draftRule, byMonthDay: dom };
      ui.monthDayInput.value = String(dom);
    }
    if (wd !== null && !userTouchedWeekdays) {
      draftRule = { ...draftRule, byWeekdays: [wd] };
      syncDayButtons();
    }
  };
  const syncInputsFromDraft = (): void => {
    ui.freqSel.value = draftRule.frequency;
    ui.intInput.value = String(draftRule.interval);
    syncAnchorSelectOptions(ui.anchorSel, getAnchorOptions(), draftRule.anchor);
    ui.bizCheck.checked = draftRule.businessDaysOnly;
    ui.monthlyModeSel.value = draftRule.monthlyMode;
    ui.monthDayInput.value = String(draftRule.byMonthDay);
    ui.nthOrdSel.value = String(draftRule.nthOrdinal);
    ui.nthWdSel.value = String(draftRule.nthWeekday);
    ui.endModeSel.value = draftRule.endMode;
    ui.untilInput.value = draftRule.untilDate;
    ui.countInput.value = String(draftRule.maxCount);
    ui.durAmountInput.value = String(draftRule.durationAmount);
    ui.durUnitSel.value = draftRule.durationUnit;
    syncDayButtons();
    syncVisibility();
  };
  const syncDraftLive = (): void => {
    const anchorIso = resolveValidationAnchorIso(draftRule.anchor);
    syncSummary();
    if (draftEnabled && !anchorIso) {
      showErrors([i18nSvc.t('brique.recurrences.error_anchor_required')]);
      return;
    }
    if (ui.errorEl.textContent === i18nSvc.t('brique.recurrences.error_anchor_required')) {
      showErrors([]);
    }
    if (!ctx.syncDraftOnInput || !ctx.onFacetChange) return;
    if (!validateRecurrenceRuleDraft(draftRule, anchorIso, i18nSvc).ok) return;
    const nextFacet = toCanonicalRecurrenceFacet(draftRule, stateFacets.recurrences);
    void ctx.onFacetChange({
      briqueId: 'recurrences', facetKey: 'recurrences', value: nextFacet, rule: draftRule, facet: nextFacet,
    });
  };
  const markMutated = (): void => {
    draftEnabled = true;
    syncDraftLive();
  };

  for (const btn of ui.dayBtns) {
    const wd = Number(btn.getAttribute('data-weekday'));
    listen(btn, 'click', () => {
      draftEnabled = true;
      userTouchedWeekdays = true;
      const next = draftRule.byWeekdays.includes(wd)
        ? draftRule.byWeekdays.filter((d) => d !== wd)
        : [...draftRule.byWeekdays, wd].sort((a, b) => a - b);
      draftRule = { ...draftRule, byWeekdays: next };
      btn.setAttribute('aria-pressed', next.includes(wd) ? 'true' : 'false');
      syncDraftLive();
    });
  }
  listen(ui.freqSel, 'change', () => {
    draftRule = { ...draftRule, frequency: ui.freqSel.value as RecurrenceFrequency };
    draftEnabled = true;
    syncVisibility();
    syncDraftLive();
  });
  for (const ev of ['input', 'change']) {
    listen(ui.intInput, ev, () => { draftRule = { ...draftRule, interval: Number(ui.intInput.value) }; markMutated(); });
    listen(ui.monthDayInput, ev, () => {
      userTouchedMonthDay = true;
      draftRule = { ...draftRule, byMonthDay: Number(ui.monthDayInput.value) };
      markMutated();
    });
    listen(ui.untilInput, ev, () => { draftRule = { ...draftRule, untilDate: ui.untilInput.value }; markMutated(); });
    listen(ui.countInput, ev, () => { draftRule = { ...draftRule, maxCount: Number(ui.countInput.value) }; markMutated(); });
    listen(ui.durAmountInput, ev, () => {
      draftRule = { ...draftRule, durationAmount: Number(ui.durAmountInput.value) };
      markMutated();
    });
  }
  listen(ui.anchorSel, 'change', () => {
    userTouchedAnchor = true;
    userPickedAnchorExplicitly = true;
    draftRule = { ...draftRule, anchor: normalizeRecurrenceAnchorKey(ui.anchorSel.value) };
    syncDatePartsFromAnchor(resolveValidationAnchorIso(draftRule.anchor));
    markMutated();
  });
  listen(ui.monthlyModeSel, 'change', () => {
    draftRule = { ...draftRule, monthlyMode: ui.monthlyModeSel.value === 'nth_weekday' ? 'nth_weekday' : 'month_day' };
    draftEnabled = true;
    syncVisibility();
    syncDraftLive();
  });
  listen(ui.nthOrdSel, 'change', () => { draftRule = { ...draftRule, nthOrdinal: Number(ui.nthOrdSel.value) }; markMutated(); });
  listen(ui.nthWdSel, 'change', () => { draftRule = { ...draftRule, nthWeekday: Number(ui.nthWdSel.value) }; markMutated(); });
  listen(ui.bizCheck, 'change', () => { draftRule = { ...draftRule, businessDaysOnly: ui.bizCheck.checked }; markMutated(); });
  listen(ui.endModeSel, 'change', () => {
    draftRule = { ...draftRule, endMode: ui.endModeSel.value as RecurrenceEndMode };
    draftEnabled = true;
    syncVisibility();
    syncDraftLive();
  });
  listen(ui.durUnitSel, 'change', () => {
    draftRule = { ...draftRule, durationUnit: ui.durUnitSel.value as RecurrenceDurationUnit };
    markMutated();
  });

  if (ctx.subscribeDatesChange) {
    disposers.push(ctx.subscribeDatesChange(() => {
      const opts = getAnchorOptions();
      if (!userTouchedAnchor) {
        const nextAnchor = pickDefaultRecurrenceAnchor(opts, ctx.anchorPriority);
        if (nextAnchor !== draftRule.anchor) draftRule = { ...draftRule, anchor: nextAnchor };
      }
      syncAnchorSelectOptions(ui.anchorSel, opts, draftRule.anchor);
      syncDatePartsFromAnchor(resolveValidationAnchorIso(draftRule.anchor));
      syncDraftLive();
    }));
  }

  listen(ui.saveBtn, 'click', () => {
    const check = validateRecurrenceRuleDraft(draftRule, resolveValidationAnchorIso(draftRule.anchor), i18nSvc);
    if (!check.ok) {
      showErrors(check.errors);
      return;
    }
    const nextFacet = toCanonicalRecurrenceFacet(draftRule, stateFacets.recurrences);
    const nextFacets: Record<string, JsonObject> = { ...stateFacets, recurrences: nextFacet };
    void (async () => {
      const ok = await persistRecurrenceFacet({
        onFacetChange: ctx.onFacetChange,
        commandBus: ctx.commandBus,
        recordId: ctx.record?.id,
        carnetId: ctx.carnetId,
        draftRule,
        nextFacet,
        nextFacets,
      });
      if (abortController.signal.aborted) return;
      if (!ok) {
        showErrors([i18nSvc.t('brique.recurrences.error_save')]);
        return;
      }
      committedEnabled = true;
      draftEnabled = true;
      committedRule = { ...draftRule, byWeekdays: [...draftRule.byWeekdays] };
      stateFacets = nextFacets;
      showErrors([]);
      syncSummary();
      renderBadge();
    })();
  });
  listen(ui.cancelBtn, 'click', () => {
    draftEnabled = committedEnabled;
    userPickedAnchorExplicitly = false;
    draftRule = { ...committedRule, byWeekdays: [...committedRule.byWeekdays] };
    syncInputsFromDraft();
    showErrors([]);
    if (ctx.syncDraftOnInput && ctx.onFacetChange && isPlainObj(stateFacets.recurrences)) {
      void ctx.onFacetChange({
        briqueId: 'recurrences', facetKey: 'recurrences', value: stateFacets.recurrences, rule: committedRule, facet: stateFacets.recurrences,
      });
    }
  });

  if (ctx.commandBus && ctx.record && ctx.occurrenceKey) {
    mountOccurrenceActionButtons({
      doc, actionsEl: ui.actionsEl, bus: ctx.commandBus, carnetId: ctx.carnetId,
      recordId: ctx.record.id, occurrenceKey: ctx.occurrenceKey, i18nSvc,
      signal: abortController.signal, listen, showErrors,
    });
  }

  abortController.signal.addEventListener('abort', () => { for (const d of disposers) d(); }, { once: true });
  rootEl.appendChild(ui.noAnchorEl);
  rootEl.appendChild(ui.gridEl);
  rootEl.appendChild(ui.weekdaysRow);
  rootEl.appendChild(ui.monthlyRow);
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
      if (extractRecurrenceRule(rec) !== null || (isPlainObj(rec.facets?.recurrences) && Object.keys(rec.facets.recurrences).length > 0)) {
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
};

export default recurrencesBriquePlugin;
