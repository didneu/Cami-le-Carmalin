/**
 * @file src/briques/recurrences/index.ts
 * @description Brique modulaire optionnelle « Récurrences » (`recurrences`, Carnet #1) :
 *   - éditeur structuré compatible `recurrenceEngine.ts` + 4 limites `RecurrenceEndRule`
 *     (`never`, `until_date`, `max_count`, `duration`) ;
 *   - résumé clair en français naturel mis à jour en direct (règle + dates de la fiche) ;
 *   - badge vectoriel et pont transactionnel `CommandBus`, cycle `mount()`/`unmount()` Zéro Trace.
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
  DURATION_UNITS,
  FREQUENCIES,
  ISO_WEEKDAYS,
  MAX_RECURRENCE_COUNT,
  MAX_RECURRENCE_INTERVAL,
  ORDINALS,
  createRecurrenceBadgeElement,
  getRecurrencesDictionaryEntries,
  hasActiveRecurrenceRule,
  isPlainObj,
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
  createRecurrenceBadgeElement,
  getRecurrencesDictionaryEntries,
  readRecurrenceEditorRule,
  toCanonicalRecurrenceFacet,
  triggerCompleteRecurrence,
  triggerDetachRecurrence,
  validateRecurrenceRuleDraft,
};
export type {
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
    'id' | 'startLocal' | 'dueLocal' | 'facets' | 'recurrenceOriginKey' | 'hlcUpdated'
  > | null;
  readonly occurrenceKey?: RecurrenceIdempotencyKey | null;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
  readonly syncDraftOnInput?: boolean;
  readonly getAnchorDateIso?: (anchor: RecurrenceAnchor) => string;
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
  for (const session of Array.from(activeSessions.values())) {
    destroySession(session);
  }
}

function buildSelect(
  doc: Document, name: string, options: ReadonlyArray<readonly [string, string]>, value: string, ariaLabel: string
): HTMLSelectElement {
  const sel = doc.createElement('select') as HTMLSelectElement;
  sel.className = 'cami-field-control';
  sel.setAttribute('name', name);
  sel.setAttribute('aria-label', ariaLabel);
  for (const [val, label] of options) {
    const opt = doc.createElement('option') as HTMLOptionElement;
    opt.value = val;
    opt.setAttribute('value', val);
    opt.textContent = label;
    sel.appendChild(opt);
  }
  sel.value = value;
  return sel;
}

function buildNumInput(doc: Document, name: string, min: number, max: number, value: number): HTMLInputElement {
  const input = doc.createElement('input') as HTMLInputElement;
  input.type = 'number';
  input.className = 'cami-field-control';
  input.setAttribute('name', name);
  input.setAttribute('min', String(min));
  input.setAttribute('max', String(max));
  input.value = String(value);
  return input;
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

  const resolveAnchorIso = (anchor: RecurrenceAnchor): string => (
    ctx.getAnchorDateIso ? ctx.getAnchorDateIso(anchor) : readStartDateIso(ctx.record, anchor)
  );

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

  const noAnchorEl = mkEl(
    doc,
    'p',
    'cami-callout-explain cami-editor-callout-info cami-brique-recurrence-anchor-hint',
    i18nSvc.t('brique.recurrences.no_anchor_warning')
  );
  noAnchorEl.setAttribute('data-recurrence-warning', 'no-anchor');

  const gridEl = mkEl(doc, 'div', 'cami-brique-recurrence-grid');
  const errorEl = mkEl(doc, 'div', 'cami-field-error cami-brique-recurrence-error');
  errorEl.setAttribute('role', 'alert');
  errorEl.setAttribute('hidden', '');

  const freqWrap = mkEl(doc, 'div', 'cami-field cami-brique-recurrence-field');
  const freqSel = buildSelect(
    doc, 'frequency', FREQUENCIES.map((f) => [f, i18nSvc.t(`brique.recurrences.freq_${f}`)]),
    draftRule.frequency, i18nSvc.t('brique.recurrences.frequency_label')
  );
  freqWrap.appendChild(mkEl(doc, 'label', 'cami-field-label', i18nSvc.t('brique.recurrences.frequency_label')));
  freqWrap.appendChild(freqSel);

  const intWrap = mkEl(doc, 'div', 'cami-field cami-brique-recurrence-field');
  const intInput = buildNumInput(doc, 'interval', 1, MAX_RECURRENCE_INTERVAL, draftRule.interval);
  intInput.id = `cami-rec-int-${recSeq}`;
  intWrap.appendChild(mkEl(doc, 'label', 'cami-field-label', i18nSvc.t('brique.recurrences.interval_label')));
  intWrap.appendChild(intInput);

  const anchorWrap = mkEl(doc, 'div', 'cami-field cami-brique-recurrence-field');
  const anchorSel = buildSelect(
    doc, 'anchor',
    [['due', i18nSvc.t('brique.recurrences.anchor_due')], ['start', i18nSvc.t('brique.recurrences.anchor_start')]],
    draftRule.anchor, i18nSvc.t('brique.recurrences.anchor_label')
  );
  anchorWrap.appendChild(mkEl(doc, 'label', 'cami-field-label', i18nSvc.t('brique.recurrences.anchor_label')));
  anchorWrap.appendChild(anchorSel);

  gridEl.appendChild(freqWrap);
  gridEl.appendChild(intWrap);
  gridEl.appendChild(anchorWrap);

  const weekdaysRow = mkEl(doc, 'div', 'cami-brique-recurrence-weekdays');
  weekdaysRow.setAttribute('role', 'group');
  weekdaysRow.setAttribute('aria-label', i18nSvc.t('brique.recurrences.weekdays_label'));
  const dayBtns: HTMLButtonElement[] = [];
  for (const wd of ISO_WEEKDAYS) {
    const label = i18nSvc.t(`brique.recurrences.wd_${wd}`);
    const btn = mkEl(doc, 'button', 'cami-btn cami-brique-recurrence-day-btn', label) as HTMLButtonElement;
    btn.setAttribute('type', 'button');
    btn.setAttribute('data-weekday', String(wd));
    btn.setAttribute('aria-pressed', draftRule.byWeekdays.includes(wd) ? 'true' : 'false');
    listen(btn, 'click', () => {
      draftEnabled = true;
      const next = draftRule.byWeekdays.includes(wd)
        ? draftRule.byWeekdays.filter((d) => d !== wd)
        : [...draftRule.byWeekdays, wd].sort((a, b) => a - b);
      draftRule = { ...draftRule, byWeekdays: next };
      btn.setAttribute('aria-pressed', next.includes(wd) ? 'true' : 'false');
      syncDraftLive();
    });
    dayBtns.push(btn);
    weekdaysRow.appendChild(btn);
  }

  const monthlyRow = mkEl(doc, 'div', 'cami-brique-recurrence-monthly');
  const monthlyModeSel = buildSelect(
    doc, 'monthlyMode',
    [['month_day', i18nSvc.t('brique.recurrences.monthly_day')], ['nth_weekday', i18nSvc.t('brique.recurrences.monthly_nth')]],
    draftRule.monthlyMode, i18nSvc.t('brique.recurrences.monthly_mode_label')
  );
  const monthDayInput = buildNumInput(doc, 'byMonthDay', 1, 31, draftRule.byMonthDay);
  const nthOrdSel = buildSelect(
    doc, 'nthOrdinal',
    ORDINALS.map((o) => [String(o), i18nSvc.t(o === -1 ? 'brique.recurrences.ord_last' : `brique.recurrences.ord_${o}`)]),
    String(draftRule.nthOrdinal), i18nSvc.t('brique.recurrences.monthly_nth')
  );
  const nthWdSel = buildSelect(
    doc, 'nthWeekday', ISO_WEEKDAYS.map((wd) => [String(wd), i18nSvc.t(`brique.recurrences.wd_${wd}`)]),
    String(draftRule.nthWeekday), i18nSvc.t('brique.recurrences.weekdays_label')
  );
  monthlyRow.appendChild(monthlyModeSel);
  monthlyRow.appendChild(monthDayInput);
  monthlyRow.appendChild(nthOrdSel);
  monthlyRow.appendChild(nthWdSel);

  const bizRow = mkEl(doc, 'label', 'cami-field-check-row');
  const bizCheck = doc.createElement('input') as HTMLInputElement;
  bizCheck.type = 'checkbox';
  bizCheck.className = 'cami-field-checkbox';
  bizCheck.setAttribute('name', 'businessDaysOnly');
  bizCheck.checked = draftRule.businessDaysOnly;
  bizRow.appendChild(bizCheck);
  bizRow.appendChild(mkEl(doc, 'span', undefined, i18nSvc.t('brique.recurrences.business_days_label')));

  const endRow = mkEl(doc, 'div', 'cami-brique-recurrence-end-row');
  const endModeSel = buildSelect(
    doc, 'endMode',
    [
      ['never', i18nSvc.t('brique.recurrences.end_never')],
      ['until_date', i18nSvc.t('brique.recurrences.end_until_date')],
      ['max_count', i18nSvc.t('brique.recurrences.end_max_count')],
      ['duration', i18nSvc.t('brique.recurrences.end_duration')],
    ],
    draftRule.endMode, i18nSvc.t('brique.recurrences.end_label')
  );
  const untilInput = doc.createElement('input') as HTMLInputElement;
  untilInput.type = 'date';
  untilInput.className = 'cami-field-control';
  untilInput.setAttribute('name', 'untilDate');
  untilInput.value = draftRule.untilDate;
  const countInput = buildNumInput(doc, 'maxCount', 1, MAX_RECURRENCE_COUNT, draftRule.maxCount);
  const durAmountInput = buildNumInput(doc, 'durationAmount', 1, MAX_RECURRENCE_COUNT, draftRule.durationAmount);
  durAmountInput.setAttribute('aria-label', i18nSvc.t('brique.recurrences.duration_amount_label'));
  const durUnitSel = buildSelect(
    doc, 'durationUnit',
    DURATION_UNITS.map((u) => [u, i18nSvc.t(`brique.recurrences.unit_${u}`)]),
    draftRule.durationUnit,
    i18nSvc.t('brique.recurrences.duration_unit_label')
  );
  endRow.appendChild(endModeSel);
  endRow.appendChild(untilInput);
  endRow.appendChild(countInput);
  endRow.appendChild(durAmountInput);
  endRow.appendChild(durUnitSel);

  const setHidden = (el: HTMLElement, hide: boolean): void => {
    if (hide) el.setAttribute('hidden', '');
    else el.removeAttribute('hidden');
  };
  const syncSummary = (): void => {
    const anchorIso = resolveAnchorIso(draftRule.anchor);
    summaryEl.textContent = summarizeRecurrenceRule(draftRule, i18nSvc, anchorIso, draftEnabled);
    setHidden(noAnchorEl, !draftEnabled || anchorIso.length > 0);
  };
  const syncVisibility = (): void => {
    setHidden(weekdaysRow, draftRule.frequency !== 'weekly');
    setHidden(monthlyRow, draftRule.frequency !== 'monthly');
    setHidden(monthDayInput, draftRule.monthlyMode !== 'month_day');
    setHidden(nthOrdSel, draftRule.monthlyMode !== 'nth_weekday');
    setHidden(nthWdSel, draftRule.monthlyMode !== 'nth_weekday');
    setHidden(untilInput, draftRule.endMode !== 'until_date');
    setHidden(countInput, draftRule.endMode !== 'max_count');
    setHidden(durAmountInput, draftRule.endMode !== 'duration');
    setHidden(durUnitSel, draftRule.endMode !== 'duration');
    syncSummary();
  };
  const showErrors = (errs: readonly string[]): void => {
    errorEl.textContent = errs.join(' ');
    setHidden(errorEl, errs.length === 0);
  };
  const syncInputsFromDraft = (): void => {
    freqSel.value = draftRule.frequency;
    intInput.value = String(draftRule.interval);
    anchorSel.value = draftRule.anchor;
    bizCheck.checked = draftRule.businessDaysOnly;
    monthlyModeSel.value = draftRule.monthlyMode;
    monthDayInput.value = String(draftRule.byMonthDay);
    nthOrdSel.value = String(draftRule.nthOrdinal);
    nthWdSel.value = String(draftRule.nthWeekday);
    endModeSel.value = draftRule.endMode;
    untilInput.value = draftRule.untilDate;
    countInput.value = String(draftRule.maxCount);
    durAmountInput.value = String(draftRule.durationAmount);
    durUnitSel.value = draftRule.durationUnit;
    for (const btn of dayBtns) {
      btn.setAttribute('aria-pressed', draftRule.byWeekdays.includes(Number(btn.getAttribute('data-weekday'))) ? 'true' : 'false');
    }
    syncVisibility();
  };

  const syncDraftLive = (): void => {
    syncSummary();
    if (!ctx.syncDraftOnInput || !ctx.onFacetChange) return;
    const anchorIso = resolveAnchorIso(draftRule.anchor);
    const check = validateRecurrenceRuleDraft(draftRule, anchorIso, i18nSvc);
    if (!check.ok) return;
    const nextFacet = toCanonicalRecurrenceFacet(draftRule, stateFacets.recurrences);
    void ctx.onFacetChange({
      briqueId: 'recurrences',
      facetKey: 'recurrences',
      value: nextFacet,
      rule: draftRule,
      facet: nextFacet,
    });
  };

  const markMutated = (): void => {
    draftEnabled = true;
    syncDraftLive();
  };

  listen(freqSel, 'change', () => {
    draftRule = { ...draftRule, frequency: freqSel.value as RecurrenceFrequency };
    draftEnabled = true;
    syncVisibility();
    syncDraftLive();
  });
  for (const ev of ['input', 'change']) {
    listen(intInput, ev, () => {
      draftRule = { ...draftRule, interval: Number(intInput.value) };
      markMutated();
    });
    listen(monthDayInput, ev, () => {
      draftRule = { ...draftRule, byMonthDay: Number(monthDayInput.value) };
      markMutated();
    });
    listen(untilInput, ev, () => {
      draftRule = { ...draftRule, untilDate: untilInput.value };
      markMutated();
    });
    listen(countInput, ev, () => {
      draftRule = { ...draftRule, maxCount: Number(countInput.value) };
      markMutated();
    });
    listen(durAmountInput, ev, () => {
      draftRule = { ...draftRule, durationAmount: Number(durAmountInput.value) };
      markMutated();
    });
  }
  listen(anchorSel, 'change', () => {
    draftRule = { ...draftRule, anchor: anchorSel.value === 'start' ? 'start' : 'due' };
    markMutated();
  });
  listen(monthlyModeSel, 'change', () => {
    draftRule = { ...draftRule, monthlyMode: monthlyModeSel.value === 'nth_weekday' ? 'nth_weekday' : 'month_day' };
    draftEnabled = true;
    syncVisibility();
    syncDraftLive();
  });
  listen(nthOrdSel, 'change', () => {
    draftRule = { ...draftRule, nthOrdinal: Number(nthOrdSel.value) };
    markMutated();
  });
  listen(nthWdSel, 'change', () => {
    draftRule = { ...draftRule, nthWeekday: Number(nthWdSel.value) };
    markMutated();
  });
  listen(bizCheck, 'change', () => {
    draftRule = { ...draftRule, businessDaysOnly: bizCheck.checked };
    markMutated();
  });
  listen(endModeSel, 'change', () => {
    draftRule = { ...draftRule, endMode: endModeSel.value as RecurrenceEndMode };
    draftEnabled = true;
    syncVisibility();
    syncDraftLive();
  });
  listen(durUnitSel, 'change', () => {
    draftRule = { ...draftRule, durationUnit: durUnitSel.value as RecurrenceDurationUnit };
    markMutated();
  });

  if (ctx.subscribeDatesChange) {
    disposers.push(ctx.subscribeDatesChange(() => syncSummary()));
  }

  const actionsEl = mkEl(doc, 'div', 'cami-brique-recurrence-actions');
  const saveBtn = mkEl(doc, 'button', 'cami-btn cami-btn--primary', i18nSvc.t('brique.recurrences.save_btn'));
  saveBtn.setAttribute('type', 'button');
  const cancelBtn = mkEl(doc, 'button', 'cami-btn cami-btn--ghost', i18nSvc.t('action.cancel'));
  cancelBtn.setAttribute('type', 'button');

  listen(saveBtn, 'click', () => {
    const anchorIso = resolveAnchorIso(draftRule.anchor);
    const check = validateRecurrenceRuleDraft(draftRule, anchorIso, i18nSvc);
    if (!check.ok) {
      showErrors(check.errors);
      return;
    }
    const nextFacet = toCanonicalRecurrenceFacet(draftRule, stateFacets.recurrences);
    const nextFacets: Record<string, JsonObject> = { ...stateFacets, recurrences: nextFacet };
    void (async () => {
      let ok = true;
      try {
        if (ctx.onFacetChange) {
          const res = await ctx.onFacetChange({
            briqueId: 'recurrences', facetKey: 'recurrences', value: nextFacet, rule: draftRule, facet: nextFacet,
          });
          if (res === false) ok = false;
        } else if (ctx.commandBus && ctx.record) {
          const out = await ctx.commandBus.dispatch({
            kind: 'record.update', recordId: ctx.record.id, targetCarnetId: ctx.carnetId, patch: { facets: nextFacets },
          });
          if (!out.ok) ok = false;
        }
      } catch {
        ok = false;
      }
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
  listen(cancelBtn, 'click', () => {
    draftEnabled = committedEnabled;
    draftRule = { ...committedRule, byWeekdays: [...committedRule.byWeekdays] };
    syncInputsFromDraft();
    showErrors([]);
    if (ctx.syncDraftOnInput && ctx.onFacetChange && isPlainObj(stateFacets.recurrences)) {
      void ctx.onFacetChange({
        briqueId: 'recurrences',
        facetKey: 'recurrences',
        value: stateFacets.recurrences,
        rule: committedRule,
        facet: stateFacets.recurrences,
      });
    }
  });

  actionsEl.appendChild(saveBtn);
  actionsEl.appendChild(cancelBtn);
  if (ctx.commandBus && ctx.record && ctx.occurrenceKey) {
    const bus = ctx.commandBus;
    const recId = ctx.record.id;
    const occKey = ctx.occurrenceKey;
    let occInFlight = false;
    const completeBtn = mkEl(doc, 'button', 'cami-btn cami-btn--success', i18nSvc.t('brique.recurrences.complete_occ_btn')) as HTMLButtonElement;
    completeBtn.setAttribute('type', 'button');
    completeBtn.setAttribute('data-action', 'complete-occurrence');
    const detachBtn = mkEl(doc, 'button', 'cami-btn', i18nSvc.t('brique.recurrences.detach_occ_btn')) as HTMLButtonElement;
    detachBtn.setAttribute('type', 'button');
    detachBtn.setAttribute('data-action', 'detach-occurrence');

    const runOccurrenceAction = (action: () => Promise<{ readonly ok: boolean }>): void => {
      if (occInFlight || abortController.signal.aborted) return;
      occInFlight = true;
      completeBtn.setAttribute('disabled', '');
      detachBtn.setAttribute('disabled', '');
      void (async () => {
        try {
          const res = await action();
          if (abortController.signal.aborted) return;
          if (!res.ok) showErrors([i18nSvc.t('brique.recurrences.error_action')]);
          else showErrors([]);
        } catch {
          if (!abortController.signal.aborted) showErrors([i18nSvc.t('brique.recurrences.error_action')]);
        } finally {
          occInFlight = false;
          if (!abortController.signal.aborted) {
            completeBtn.removeAttribute('disabled');
            detachBtn.removeAttribute('disabled');
          }
        }
      })();
    };

    listen(completeBtn, 'click', () => {
      runOccurrenceAction(() =>
        triggerCompleteRecurrence(bus, {
          seriesRecordId: recId, idempotencyKey: occKey, completedAtMs: Date.now(), targetCarnetId: ctx.carnetId,
        })
      );
    });
    listen(detachBtn, 'click', () => {
      runOccurrenceAction(() =>
        triggerDetachRecurrence(bus, {
          seriesRecordId: recId, idempotencyKey: occKey, overridePatch: {}, targetCarnetId: ctx.carnetId,
        })
      );
    });
    actionsEl.appendChild(completeBtn);
    actionsEl.appendChild(detachBtn);
  }

  abortController.signal.addEventListener('abort', () => { for (const d of disposers) d(); }, { once: true });
  rootEl.appendChild(noAnchorEl);
  rootEl.appendChild(gridEl);
  rootEl.appendChild(weekdaysRow);
  rootEl.appendChild(monthlyRow);
  rootEl.appendChild(bizRow);
  rootEl.appendChild(endRow);
  rootEl.appendChild(errorEl);
  rootEl.appendChild(actionsEl);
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
