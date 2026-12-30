/**
 * @file src/briques/recurrences/index.ts
 * @description Brique modulaire optionnelle « Récurrences » (`recurrences`, Carnet #1) :
 *   - éditeur structuré compatible `recurrenceEngine.ts` + 4 limites `RecurrenceEndRule` ;
 *   - ancrage en lecture seule piloté par la Date principale du Carnet (`4B`) via `recurrenceAnchorUi.ts` ;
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
import { normalizePrimaryDateField } from '../../compute/primaryDateMath.ts';
import { extractRecurrenceRule } from '../../compute/recurrenceEngine.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';
import {
  buildRecurrenceFormControls,
  extractCustomDateFieldsFromSpace,
  formatAnchorReadonlyText,
  getIsoWeekdayFromDate,
  getMonthDayFromDate,
  mountOccurrenceActionButtons,
  readExactAnchorDateIso,
  resolvePrimaryDateFieldLabel,
  setElHidden,
  type AnchorDateFieldDef,
} from './recurrenceAnchorUi.ts';
import {
  DURATION_UNITS,
  MAX_RECURRENCE_COUNT,
  MAX_RECURRENCE_INTERVAL,
  buildDisabledRecurrenceFacet,
  createRecurrenceBadgeElement,
  getRecurrencesDictionaryEntries,
  hasActiveRecurrenceRule,
  isPlainObj,
  persistRecurrenceFacet,
  readRecurrenceEditorRule,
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

  const effectiveCarnetAnchor: RecurrenceAnchor = normalizePrimaryDateField(
    ctx.carnetPrimaryDateField ?? ctx.space.payload?.primaryDateField
  );
  const customDateFields = ctx.customDateFields ?? extractCustomDateFieldsFromSpace(ctx.space);
  const anchorFieldLabel = resolvePrimaryDateFieldLabel(
    effectiveCarnetAnchor,
    customDateFields,
    i18nSvc
  );

  let committedEnabled = hasActiveRecurrenceRule(ctx.record);
  let draftEnabled = committedEnabled;
  let draftDirtyActive = false;
  let committedRule = readRecurrenceEditorRule(ctx.record);
  let draftRule: RecurrenceEditorRule = {
    ...committedRule,
    byWeekdays: [...committedRule.byWeekdays],
    anchor: effectiveCarnetAnchor,
  };
  let stateFacets: Record<string, JsonObject> = { ...(ctx.record?.facets ?? {}) };

  const parsedSaved = ctx.record ? extractRecurrenceRule(ctx.record as CanonicalRecord) : null;
  let userTouchedMonthDay = committedEnabled && parsedSaved?.byMonthDay != null;
  let userTouchedWeekdays = committedEnabled && Boolean(parsedSaved?.byWeekdays?.length);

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
    summarizeRecurrenceRule(committedRule, i18nSvc, initBaseIso, committedEnabled)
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
    const roAnchorInfo = mkEl(
      doc,
      'p',
      'cami-field-help',
      formatAnchorReadonlyText(anchorFieldLabel, initBaseIso, i18nSvc)
    );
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
  const ui = buildRecurrenceFormControls(
    doc,
    i18nSvc,
    recSeq,
    draftRule,
    anchorFieldLabel,
    initBaseIso,
    draftEnabled
  );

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
    const anchorIso = resolveExactAnchorIso();
    summaryEl.textContent = summarizeRecurrenceRule(draftRule, i18nSvc, anchorIso, draftEnabled);
    ui.anchorInfoEl.textContent = formatAnchorReadonlyText(anchorFieldLabel, anchorIso, i18nSvc);
    setElHidden(ui.noAnchorEl, !draftEnabled || anchorIso.length > 0);
  };
  const syncVisibility = (): void => {
    const active = draftEnabled;
    setElHidden(ui.intWrap, !active);
    setElHidden(ui.weekdaysRow, !active || draftRule.frequency !== 'weekly');
    setElHidden(ui.monthlyRow, !active || draftRule.frequency !== 'monthly');
    setElHidden(ui.monthDayInput, !active || draftRule.monthlyMode !== 'month_day');
    setElHidden(ui.nthOrdSel, !active || draftRule.monthlyMode !== 'nth_weekday');
    setElHidden(ui.nthWdSel, !active || draftRule.monthlyMode !== 'nth_weekday');
    setElHidden(ui.bizRow, !active);
    setElHidden(ui.endRow, !active);
    setElHidden(ui.untilInput, !active || draftRule.endMode !== 'until_date');
    setElHidden(ui.countInput, !active || draftRule.endMode !== 'max_count');
    setElHidden(ui.durAmountInput, !active || draftRule.endMode !== 'duration');
    setElHidden(ui.durUnitSel, !active || draftRule.endMode !== 'duration');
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
    ui.freqSel.value = draftEnabled ? draftRule.frequency : 'none';
    ui.intInput.value = String(draftRule.interval);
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
  const emitDraftChange = (val: JsonObject | null): void => {
    if (!ctx.onFacetChange) return;
    void ctx.onFacetChange({
      briqueId: 'recurrences', facetKey: 'recurrences', value: val, rule: draftRule, facet: val,
    });
  };
  const syncDraftLive = (): void => {
    const anchorIso = resolveExactAnchorIso();
    const anchorErr = i18nSvc.t('brique.recurrences.error_anchor_required');
    syncSummary();
    if (!draftEnabled) {
      if (ui.errorEl.textContent === anchorErr) showErrors([]);
      if (!ctx.syncDraftOnInput || !ctx.onFacetChange) return;
      if (committedEnabled) {
        emitDraftChange(buildDisabledRecurrenceFacet(stateFacets.recurrences));
      } else if (draftDirtyActive) {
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
    if (ui.freqSel.value === 'none') {
      draftEnabled = false;
      showErrors([]);
      syncVisibility();
      syncDraftLive();
      return;
    }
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
      syncDatePartsFromAnchor(resolveExactAnchorIso());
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
      draftDirtyActive = false;
      committedRule = { ...draftRule, byWeekdays: [...draftRule.byWeekdays] };
      stateFacets = nextFacets;
      showErrors([]);
      syncSummary();
      renderBadge();
    })();
  });
  listen(ui.cancelBtn, 'click', () => {
    draftEnabled = committedEnabled;
    draftRule = { ...committedRule, byWeekdays: [...committedRule.byWeekdays] };
    syncInputsFromDraft();
    showErrors([]);
    if (ctx.syncDraftOnInput && ctx.onFacetChange) {
      if (isPlainObj(stateFacets.recurrences)) {
        emitDraftChange(stateFacets.recurrences);
      } else if (draftDirtyActive) {
        draftDirtyActive = false;
        emitDraftChange(null);
      }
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
};

export default recurrencesBriquePlugin;
