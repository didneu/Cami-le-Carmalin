/**
 * @file src/briques/recurrences/recurrenceAdvancedFieldsUi.ts
 * @description Contrôles progressifs avancés v1 de la brique Récurrences (`<= 14 Ko`) :
 *   - occurrences par jour (`1..12`) ;
 *   - multi-semaines du mois (`1re..4e, Dernière`) + jours ISO par semaine sélectionnée ;
 *   - multi-mois annuels (`Janv..Déc`) combinables avec jour fixe ou multi-semaines.
 */

import type { I18nContract } from '../../contracts/workers.ts';
import {
  computeAutoPreselectedSlots,
  type AutoPreselectUnit,
} from '../../compute/recurrenceAdvancedSlots.ts';
import { mkEl } from '../../ui-kit/domUtils.ts';
import {
  buildNumInput,
  buildSelect,
  formatAnchorDateShortFr,
  setElHidden,
} from './recurrenceAnchorUi.ts';
import {
  ISO_WEEKDAYS,
  MAX_OCCURRENCES_PER_DAY,
  MIN_OCCURRENCES_PER_DAY,
  MONTHS_OF_YEAR,
  WEEKS_OF_MONTH,
  type RecurrenceEditorRule,
  type RecurrenceYearlyMode,
  type WeekOfMonthNumber,
} from './recurrenceHelpers.ts';

const MONTH_WEEK_KEY_RE = /^([1-9]|1[0-2]):([1-5])$/;

export interface WeekRowControls {
  readonly week: WeekOfMonthNumber;
  readonly rowEl: HTMLElement;
  readonly weekBtn: HTMLButtonElement;
  readonly daysWrap: HTMLElement;
  readonly dayBtns: readonly HTMLButtonElement[];
}

export interface RecurrenceAdvancedControls {
  readonly perDayWrap: HTMLElement;
  readonly perDayInput: HTMLInputElement;
  readonly autoPreselectPanel: HTMLElement;
  readonly autoPreselectInput: HTMLInputElement;
  readonly autoPreselectApplyBtn: HTMLButtonElement;
  readonly autoPreselectHintEl: HTMLElement;
  readonly autoPreselectPreviewEl: HTMLElement;
  readonly yearlyPanel: HTMLElement;
  readonly monthBtns: readonly HTMLButtonElement[];
  readonly yearlyModeSel: HTMLSelectElement;
  readonly yearlyDayInput: HTMLInputElement;
  readonly multiWeeksPanel: HTMLElement;
  readonly weekRows: readonly WeekRowControls[];
  readonly monthWeekPanel: HTMLElement;
  readonly monthWeekListEl: HTMLElement;
}

function weekLabelKey(week: WeekOfMonthNumber): string {
  return week === 5 ? 'brique.recurrences.week_short_5' : `brique.recurrences.week_short_${week}`;
}

function resolveAutoPreselectUnit(freq: RecurrenceEditorRule['frequency']): AutoPreselectUnit | null {
  if (freq === 'weekly') return 'week';
  if (freq === 'monthly') return 'month';
  if (freq === 'yearly') return 'year';
  return null;
}

/** Construit les contrôles avancés v1 avec divulgation progressive pilotée par la fréquence. */
export function buildRecurrenceAdvancedControls(
  doc: Document,
  i18nSvc: I18nContract,
  seq: number,
  draftRule: RecurrenceEditorRule
): RecurrenceAdvancedControls {
  // 1. Occurrences par jour (1..12) — distinct de la pré-sélection N fois/période
  const perDayWrap = mkEl(doc, 'div', 'cami-field cami-brique-recurrence-field');
  const perDayInput = buildNumInput(
    doc,
    'occurrencesPerDay',
    MIN_OCCURRENCES_PER_DAY,
    MAX_OCCURRENCES_PER_DAY,
    draftRule.occurrencesPerDay
  );
  perDayInput.id = `cami-rec-per-day-${seq}`;
  perDayInput.setAttribute('aria-label', i18nSvc.t('brique.recurrences.occurrences_per_day_label'));
  perDayWrap.appendChild(mkEl(doc, 'label', 'cami-field-label', i18nSvc.t('brique.recurrences.occurrences_per_day_label')));
  perDayWrap.appendChild(perDayInput);

  // 1b. Pré-sélection automatique modifiable (N fois / semaine, mois ou an — C1-11)
  const autoPreselectPanel = mkEl(doc, 'div', 'cami-field cami-brique-recurrence-field');
  autoPreselectPanel.setAttribute('data-auto-preselect-panel', 'true');
  const autoLabel = mkEl(doc, 'label', 'cami-field-label', i18nSvc.t('brique.recurrences.auto_preselect_label'));
  const autoInputId = `cami-rec-auto-preselect-${seq}`;
  autoLabel.setAttribute('for', autoInputId);
  const autoRow = mkEl(doc, 'div', 'cami-brique-recurrence-auto-row');
  const autoPreselectInput = buildNumInput(doc, 'autoPreselectCount', 1, 365, 1);
  autoPreselectInput.id = autoInputId;
  autoPreselectInput.setAttribute('aria-label', i18nSvc.t('brique.recurrences.auto_preselect_label'));
  const autoPreselectApplyBtn = mkEl(
    doc,
    'button',
    'cami-btn cami-btn--ghost',
    i18nSvc.t('brique.recurrences.auto_preselect_apply')
  ) as HTMLButtonElement;
  autoPreselectApplyBtn.setAttribute('type', 'button');
  autoPreselectApplyBtn.setAttribute('data-action', 'apply-auto-preselect');
  autoRow.appendChild(autoPreselectInput);
  autoRow.appendChild(autoPreselectApplyBtn);
  const autoPreselectHintEl = mkEl(
    doc,
    'p',
    'cami-field-help',
    i18nSvc.t('brique.recurrences.auto_preselect_hint_week')
  );
  autoPreselectHintEl.setAttribute('data-auto-preselect-hint', 'true');
  const autoPreselectPreviewEl = mkEl(doc, 'p', 'cami-field-help');
  autoPreselectPreviewEl.setAttribute('data-auto-preselect-preview', 'true');
  setElHidden(autoPreselectPreviewEl, true);
  autoPreselectPanel.appendChild(autoLabel);
  autoPreselectPanel.appendChild(autoRow);
  autoPreselectPanel.appendChild(autoPreselectHintEl);
  autoPreselectPanel.appendChild(autoPreselectPreviewEl);

  // 2. Panneau annuel multi-mois (Janv..Déc) + sous-mode (jour fixe ou multi-semaines)
  const yearlyPanel = mkEl(doc, 'div', 'cami-brique-recurrence-yearly');
  yearlyPanel.setAttribute('data-recurrence-yearly-panel', 'true');
  yearlyPanel.appendChild(mkEl(doc, 'span', 'cami-field-label', i18nSvc.t('brique.recurrences.months_label')));
  const monthsGrid = mkEl(doc, 'div', 'cami-brique-recurrence-months-grid');
  monthsGrid.setAttribute('role', 'group');
  monthsGrid.setAttribute('aria-label', i18nSvc.t('brique.recurrences.months_label'));
  const monthBtns: HTMLButtonElement[] = [];
  for (const m of MONTHS_OF_YEAR) {
    const btn = mkEl(
      doc,
      'button',
      'cami-btn cami-brique-recurrence-month-btn',
      i18nSvc.t(`brique.recurrences.month_short_${m}`)
    ) as HTMLButtonElement;
    btn.setAttribute('type', 'button');
    btn.setAttribute('data-month', String(m));
    btn.setAttribute('aria-pressed', draftRule.byMonths.includes(m) ? 'true' : 'false');
    monthBtns.push(btn);
    monthsGrid.appendChild(btn);
  }
  yearlyPanel.appendChild(monthsGrid);

  const yearlySubRow = mkEl(doc, 'div', 'cami-brique-recurrence-monthly');
  const yearlyModeSel = buildSelect(
    doc,
    'yearlyMode',
    [
      ['month_day', i18nSvc.t('brique.recurrences.yearly_mode_day')],
      ['multi_weeks', i18nSvc.t('brique.recurrences.yearly_mode_weeks')],
    ],
    draftRule.yearlyMode,
    i18nSvc.t('brique.recurrences.yearly_mode_label')
  );
  const yearlyDayInput = buildNumInput(doc, 'yearlyMonthDay', 1, 31, draftRule.byMonthDay);
  yearlyDayInput.setAttribute('aria-label', i18nSvc.t('brique.recurrences.monthly_day'));
  yearlySubRow.appendChild(yearlyModeSel);
  yearlySubRow.appendChild(yearlyDayInput);
  yearlyPanel.appendChild(yearlySubRow);

  // 3. Panneau multi-semaines du mois + jours par semaine sélectionnée (`date.wd_short_1..7`)
  const multiWeeksPanel = mkEl(doc, 'div', 'cami-brique-recurrence-multi-weeks');
  multiWeeksPanel.setAttribute('data-recurrence-multi-weeks', 'true');
  multiWeeksPanel.appendChild(mkEl(doc, 'span', 'cami-field-label', i18nSvc.t('brique.recurrences.weeks_of_month_label')));
  const weekRows: WeekRowControls[] = [];
  for (const week of WEEKS_OF_MONTH) {
    const rowEl = mkEl(doc, 'div', 'cami-brique-recurrence-week-row');
    rowEl.setAttribute('data-week-row', String(week));
    const weekBtn = mkEl(
      doc,
      'button',
      'cami-btn cami-brique-recurrence-week-btn',
      i18nSvc.t(weekLabelKey(week))
    ) as HTMLButtonElement;
    weekBtn.setAttribute('type', 'button');
    weekBtn.setAttribute('data-week-of-month', String(week));
    const selected = draftRule.byWeeksOfMonth.includes(week);
    weekBtn.setAttribute('aria-pressed', selected ? 'true' : 'false');

    const daysWrap = mkEl(doc, 'div', 'cami-brique-recurrence-week-days');
    daysWrap.setAttribute('role', 'group');
    daysWrap.setAttribute('aria-label', i18nSvc.t(weekLabelKey(week)));
    const activeDays = draftRule.byWeekDaysMap[String(week)] ?? [];
    const dayBtns: HTMLButtonElement[] = [];
    for (const wd of ISO_WEEKDAYS) {
      const dBtn = mkEl(
        doc,
        'button',
        'cami-btn cami-brique-recurrence-day-btn',
        i18nSvc.t(`date.wd_short_${wd}`)
      ) as HTMLButtonElement;
      dBtn.setAttribute('type', 'button');
      dBtn.setAttribute('data-week-day', `${week}:${wd}`);
      dBtn.setAttribute('aria-pressed', activeDays.includes(wd) ? 'true' : 'false');
      dayBtns.push(dBtn);
      daysWrap.appendChild(dBtn);
    }
    setElHidden(daysWrap, !selected);
    rowEl.appendChild(weekBtn);
    rowEl.appendChild(daysWrap);
    multiWeeksPanel.appendChild(rowEl);
    weekRows.push({ week, rowEl, weekBtn, daysWrap, dayBtns });
  }

  // 4. Panneau d'édition fine `"M:W"` (annuelle multi-semaines)
  const monthWeekPanel = mkEl(doc, 'div', 'cami-brique-recurrence-multi-weeks');
  monthWeekPanel.setAttribute('data-month-week-overrides', 'true');
  monthWeekPanel.appendChild(mkEl(doc, 'span', 'cami-field-label', i18nSvc.t('brique.recurrences.month_week_overrides_label')));
  const monthWeekListEl = mkEl(doc, 'div');
  monthWeekPanel.appendChild(monthWeekListEl);

  return {
    perDayWrap,
    perDayInput,
    autoPreselectPanel,
    autoPreselectInput,
    autoPreselectApplyBtn,
    autoPreselectHintEl,
    autoPreselectPreviewEl,
    yearlyPanel,
    monthBtns,
    yearlyModeSel,
    yearlyDayInput,
    multiWeeksPanel,
    weekRows,
    monthWeekPanel,
    monthWeekListEl,
  };
}

/** Synchronise l'état visuel des boutons avancés à partir du brouillon courant. */
export function syncAdvancedControlsState(
  adv: RecurrenceAdvancedControls,
  draft: RecurrenceEditorRule
): void {
  adv.perDayInput.value = String(draft.occurrencesPerDay);
  adv.yearlyModeSel.value = draft.yearlyMode;
  adv.yearlyDayInput.value = String(draft.byMonthDay);
  for (const btn of adv.monthBtns) {
    const m = Number(btn.getAttribute('data-month'));
    btn.setAttribute('aria-pressed', draft.byMonths.includes(m) ? 'true' : 'false');
  }
  for (const wr of adv.weekRows) {
    const selected = draft.byWeeksOfMonth.includes(wr.week);
    wr.weekBtn.setAttribute('aria-pressed', selected ? 'true' : 'false');
    setElHidden(wr.daysWrap, !selected);
    const activeDays = draft.byWeekDaysMap[String(wr.week)] ?? [];
    for (const dBtn of wr.dayBtns) {
      const wd = Number((dBtn.getAttribute('data-week-day') ?? '').split(':')[1]);
      dBtn.setAttribute('aria-pressed', activeDays.includes(wd) ? 'true' : 'false');
    }
  }
}

/** Applique la divulgation progressive selon la fréquence et le mode actifs. */
export function syncAdvancedControlsVisibility(
  adv: RecurrenceAdvancedControls,
  draft: RecurrenceEditorRule,
  enabled: boolean
): void {
  const showMultiWeeks =
    enabled &&
    ((draft.frequency === 'monthly' && draft.monthlyMode === 'multi_weeks') ||
      (draft.frequency === 'yearly' && draft.yearlyMode === 'multi_weeks'));
  const showYearly = enabled && draft.frequency === 'yearly';
  const showAutoPreselect = enabled && resolveAutoPreselectUnit(draft.frequency) !== null;
  const hasMwKeys = Object.keys(draft.byWeekDaysMap).some((k) => MONTH_WEEK_KEY_RE.test(k));
  const showMonthWeeks = showYearly && draft.yearlyMode === 'multi_weeks' && draft.byMonths.length > 0 && hasMwKeys;
  setElHidden(adv.perDayWrap, !enabled);
  setElHidden(adv.autoPreselectPanel, !showAutoPreselect);
  setElHidden(adv.yearlyPanel, !showYearly);
  setElHidden(adv.yearlyDayInput, !showYearly || draft.yearlyMode !== 'month_day' || draft.byMonths.length === 0);
  setElHidden(adv.multiWeeksPanel, !showMultiWeeks);
  setElHidden(adv.monthWeekPanel, !showMonthWeeks);
}

/** Branche les écouteurs avancés via `listen()` (tous liés au `AbortSignal` de `unmount()`). */
export function bindAdvancedControlsListeners(params: {
  readonly doc: Document;
  readonly i18nSvc: I18nContract;
  readonly adv: RecurrenceAdvancedControls;
  readonly signal: AbortSignal;
  readonly listen: (el: EventTarget, type: string, fn: (ev: Event) => void) => void;
  readonly getDraft: () => RecurrenceEditorRule;
  readonly setDraft: (next: RecurrenceEditorRule) => void;
  readonly getAnchorIso: () => string;
  readonly getDefaultWeekday: () => number;
  readonly markTouchedWeekdays: () => void;
  readonly markTouchedMonthDay: () => void;
  readonly isManualOverride: () => boolean;
  readonly setManualOverride: (manual: boolean) => void;
  readonly onSyncBaseWeekdays: (days: readonly number[]) => void;
  readonly onSyncVisibility: () => void;
  readonly onMutated: () => void;
}): void {
  const {
    doc, i18nSvc, adv, signal, listen, getDraft, setDraft, getAnchorIso, getDefaultWeekday,
    markTouchedWeekdays, markTouchedMonthDay, isManualOverride, setManualOverride,
    onSyncBaseWeekdays, onSyncVisibility, onMutated,
  } = params;

  let mwDisposers: Array<() => void> = [];
  const clearMwListeners = (): void => {
    for (const d of mwDisposers) d();
    mwDisposers = [];
  };
  signal.addEventListener('abort', clearMwListeners, { once: true });

  const renderMonthWeekOverrides = (): void => {
    clearMwListeners();
    adv.monthWeekListEl.replaceChildren();
    const cur = getDraft();
    const mwKeys = Object.keys(cur.byWeekDaysMap).filter((k) => MONTH_WEEK_KEY_RE.test(k)).sort();
    for (const key of mwKeys) {
      const [mStr, wStr] = key.split(':');
      const m = Number(mStr);
      const w = Number(wStr) as WeekOfMonthNumber;
      const row = mkEl(doc, 'div', 'cami-brique-recurrence-week-row');
      row.setAttribute('data-month-week-row', key);
      const lbl = `${i18nSvc.t(`brique.recurrences.month_short_${m}`)} · ${i18nSvc.t(weekLabelKey(w))}`;
      row.appendChild(mkEl(doc, 'span', 'cami-field-label', lbl));
      const daysWrap = mkEl(doc, 'div', 'cami-brique-recurrence-week-days');
      const activeDays = cur.byWeekDaysMap[key] ?? [];
      for (const wd of ISO_WEEKDAYS) {
        const btn = mkEl(
          doc, 'button', 'cami-btn cami-brique-recurrence-day-btn', i18nSvc.t(`date.wd_short_${wd}`)
        ) as HTMLButtonElement;
        btn.setAttribute('type', 'button');
        btn.setAttribute('data-month-week-day', `${key}:${wd}`);
        btn.setAttribute('aria-pressed', activeDays.includes(wd) ? 'true' : 'false');
        const onClick = (): void => {
          setManualOverride(true);
          const draft = getDraft();
          const prev = draft.byWeekDaysMap[key] ?? [];
          const nextDays = prev.includes(wd)
            ? prev.filter((d) => d !== wd)
            : [...prev, wd].sort((a, b) => a - b);
          const nextMap: Record<string, readonly number[]> = { ...draft.byWeekDaysMap };
          if (nextDays.length > 0) nextMap[key] = nextDays;
          else delete nextMap[key];
          setDraft({ ...draft, byWeekDaysMap: nextMap });
          btn.setAttribute('aria-pressed', nextDays.includes(wd) ? 'true' : 'false');
          adv.autoPreselectHintEl.textContent = i18nSvc.t('brique.recurrences.auto_preselect_manual');
          onMutated();
        };
        btn.addEventListener('click', onClick, { signal });
        mwDisposers.push(() => btn.removeEventListener('click', onClick));
        daysWrap.appendChild(btn);
      }
      row.appendChild(daysWrap);
      adv.monthWeekListEl.appendChild(row);
    }
  };

  const updateAutoHint = (): void => {
    const unit = resolveAutoPreselectUnit(getDraft().frequency);
    if (isManualOverride()) {
      adv.autoPreselectHintEl.textContent = i18nSvc.t('brique.recurrences.auto_preselect_manual');
      return;
    }
    const hintKey = unit === 'month'
      ? 'brique.recurrences.auto_preselect_hint_month'
      : (unit === 'year' ? 'brique.recurrences.auto_preselect_hint_year' : 'brique.recurrences.auto_preselect_hint_week');
    adv.autoPreselectHintEl.textContent = i18nSvc.t(hintKey);
  };

  const applyAutoPreselect = (force: boolean): void => {
    if (!force && isManualOverride()) return;
    const cur = getDraft();
    const unit = resolveAutoPreselectUnit(cur.frequency);
    const count = Math.trunc(Number(adv.autoPreselectInput.value));
    const anchorIso = getAnchorIso();
    if (!unit || !Number.isFinite(count) || count < 1 || !anchorIso) return;
    const computed = computeAutoPreselectedSlots(unit, count, anchorIso);
    if (!computed) return;
    if (force) setManualOverride(false);
    let nextDraft: RecurrenceEditorRule = cur;
    if (unit === 'week' && computed.byWeekdays) {
      nextDraft = { ...cur, byWeekdays: computed.byWeekdays };
      onSyncBaseWeekdays(computed.byWeekdays);
    } else if (unit === 'month' && computed.byWeeksOfMonth && computed.byWeekDaysMap) {
      nextDraft = {
        ...cur,
        monthlyMode: 'multi_weeks',
        byWeeksOfMonth: computed.byWeeksOfMonth,
        byWeekDaysMap: computed.byWeekDaysMap,
      };
    } else if (unit === 'year' && computed.byMonths && computed.byWeeksOfMonth && computed.byWeekDaysMap) {
      nextDraft = {
        ...cur,
        yearlyMode: 'multi_weeks',
        byMonths: computed.byMonths,
        byWeeksOfMonth: computed.byWeeksOfMonth,
        byWeekDaysMap: computed.byWeekDaysMap,
      };
    }
    setDraft(nextDraft);
    syncAdvancedControlsState(adv, nextDraft);
    renderMonthWeekOverrides();
    const datesStr = computed.previewDates.slice(0, 6).map(formatAnchorDateShortFr).join(', ');
    adv.autoPreselectPreviewEl.textContent = i18nSvc.t('brique.recurrences.auto_preselect_preview', { dates: datesStr });
    setElHidden(adv.autoPreselectPreviewEl, datesStr.length === 0);
    updateAutoHint();
    onSyncVisibility();
    onMutated();
  };

  renderMonthWeekOverrides();
  updateAutoHint();

  listen(adv.autoPreselectApplyBtn, 'click', () => applyAutoPreselect(true));
  for (const ev of ['input', 'change']) {
    listen(adv.autoPreselectInput, ev, () => applyAutoPreselect(false));
    listen(adv.perDayInput, ev, () => {
      const raw = Number(adv.perDayInput.value);
      setDraft({ ...getDraft(), occurrencesPerDay: raw });
      onMutated();
    });
    listen(adv.yearlyDayInput, ev, () => {
      markTouchedMonthDay();
      setDraft({ ...getDraft(), byMonthDay: Number(adv.yearlyDayInput.value) });
      onMutated();
    });
  }

  listen(adv.yearlyModeSel, 'change', () => {
    const nextMode: RecurrenceYearlyMode = adv.yearlyModeSel.value === 'multi_weeks' ? 'multi_weeks' : 'month_day';
    setDraft({ ...getDraft(), yearlyMode: nextMode });
    renderMonthWeekOverrides();
    onSyncVisibility();
    onMutated();
  });

  for (const btn of adv.monthBtns) {
    const m = Number(btn.getAttribute('data-month'));
    listen(btn, 'click', () => {
      setManualOverride(true);
      const cur = getDraft();
      const nextMonths = cur.byMonths.includes(m)
        ? cur.byMonths.filter((x) => x !== m)
        : [...cur.byMonths, m].sort((a, b) => a - b);
      setDraft({ ...cur, byMonths: nextMonths });
      btn.setAttribute('aria-pressed', nextMonths.includes(m) ? 'true' : 'false');
      updateAutoHint();
      renderMonthWeekOverrides();
      onSyncVisibility();
      onMutated();
    });
  }

  for (const wr of adv.weekRows) {
    listen(wr.weekBtn, 'click', () => {
      setManualOverride(true);
      const cur = getDraft();
      const already = cur.byWeeksOfMonth.includes(wr.week);
      const nextMap: Record<string, readonly number[]> = { ...cur.byWeekDaysMap };
      let nextWeeks: WeekOfMonthNumber[];
      if (already) {
        nextWeeks = cur.byWeeksOfMonth.filter((w) => w !== wr.week);
        delete nextMap[String(wr.week)];
      } else {
        nextWeeks = [...cur.byWeeksOfMonth, wr.week].sort((a, b) => a - b);
        if (!nextMap[String(wr.week)] || nextMap[String(wr.week)].length === 0) {
          nextMap[String(wr.week)] = [getDefaultWeekday()];
        }
      }
      const nextDraft = { ...cur, byWeeksOfMonth: nextWeeks, byWeekDaysMap: nextMap };
      setDraft(nextDraft);
      syncAdvancedControlsState(adv, nextDraft);
      updateAutoHint();
      renderMonthWeekOverrides();
      onMutated();
    });

    for (const dBtn of wr.dayBtns) {
      const wd = Number((dBtn.getAttribute('data-week-day') ?? '').split(':')[1]);
      listen(dBtn, 'click', () => {
        setManualOverride(true);
        markTouchedWeekdays();
        const cur = getDraft();
        const key = String(wr.week);
        const curDays = cur.byWeekDaysMap[key] ?? [];
        const nextDays = curDays.includes(wd)
          ? curDays.filter((d) => d !== wd)
          : [...curDays, wd].sort((a, b) => a - b);
        const nextMap: Record<string, readonly number[]> = { ...cur.byWeekDaysMap, [key]: nextDays };
        const nextWeeks = cur.byWeeksOfMonth.includes(wr.week)
          ? cur.byWeeksOfMonth
          : [...cur.byWeeksOfMonth, wr.week].sort((a, b) => a - b);
        setDraft({ ...cur, byWeeksOfMonth: nextWeeks, byWeekDaysMap: nextMap });
        dBtn.setAttribute('aria-pressed', nextDays.includes(wd) ? 'true' : 'false');
        wr.weekBtn.setAttribute('aria-pressed', 'true');
        updateAutoHint();
        onMutated();
      });
    }
  }
}
