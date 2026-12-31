/**
 * @file src/briques/recurrences/recurrenceAdvancedFieldsUi.ts
 * @description Contrôles progressifs avancés v1 de la brique Récurrences (`<= 14 Ko`) :
 *   - occurrences par jour (`1..12`) ;
 *   - multi-semaines du mois (`1re..4e, Dernière`) + jours ISO par semaine sélectionnée ;
 *   - multi-mois annuels (`Janv..Déc`) combinables avec jour fixe ou multi-semaines.
 */

import type { I18nContract } from '../../contracts/workers.ts';
import { mkEl } from '../../ui-kit/domUtils.ts';
import { buildNumInput, buildSelect, setElHidden } from './recurrenceAnchorUi.ts';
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
  readonly yearlyPanel: HTMLElement;
  readonly monthBtns: readonly HTMLButtonElement[];
  readonly yearlyModeSel: HTMLSelectElement;
  readonly yearlyDayInput: HTMLInputElement;
  readonly multiWeeksPanel: HTMLElement;
  readonly weekRows: readonly WeekRowControls[];
}

function weekLabelKey(week: WeekOfMonthNumber): string {
  return week === 5 ? 'brique.recurrences.week_short_5' : `brique.recurrences.week_short_${week}`;
}

/** Construit les contrôles avancés v1 avec divulgation progressive pilotée par la fréquence. */
export function buildRecurrenceAdvancedControls(
  doc: Document,
  i18nSvc: I18nContract,
  seq: number,
  draftRule: RecurrenceEditorRule
): RecurrenceAdvancedControls {
  // 1. Occurrences par jour (1..12)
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

  // 3. Panneau multi-semaines du mois + jours par semaine sélectionnée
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
        i18nSvc.t(`brique.recurrences.wd_${wd}`)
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

  return {
    perDayWrap,
    perDayInput,
    yearlyPanel,
    monthBtns,
    yearlyModeSel,
    yearlyDayInput,
    multiWeeksPanel,
    weekRows,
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
  setElHidden(adv.perDayWrap, !enabled);
  setElHidden(adv.yearlyPanel, !showYearly);
  setElHidden(adv.yearlyDayInput, !showYearly || draft.yearlyMode !== 'month_day' || draft.byMonths.length === 0);
  setElHidden(adv.multiWeeksPanel, !showMultiWeeks);
}

/** Branche les écouteurs avancés via `listen()` (tous liés au `AbortSignal` de `unmount()`). */
export function bindAdvancedControlsListeners(params: {
  readonly adv: RecurrenceAdvancedControls;
  readonly listen: (el: EventTarget, type: string, fn: (ev: Event) => void) => void;
  readonly getDraft: () => RecurrenceEditorRule;
  readonly setDraft: (next: RecurrenceEditorRule) => void;
  readonly getDefaultWeekday: () => number;
  readonly markTouchedMonthDay: () => void;
  readonly onSyncVisibility: () => void;
  readonly onMutated: () => void;
}): void {
  const { adv, listen, getDraft, setDraft, getDefaultWeekday, markTouchedMonthDay, onSyncVisibility, onMutated } = params;

  for (const ev of ['input', 'change']) {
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
    onSyncVisibility();
    onMutated();
  });

  for (const btn of adv.monthBtns) {
    const m = Number(btn.getAttribute('data-month'));
    listen(btn, 'click', () => {
      const cur = getDraft();
      const nextMonths = cur.byMonths.includes(m)
        ? cur.byMonths.filter((x) => x !== m)
        : [...cur.byMonths, m].sort((a, b) => a - b);
      setDraft({ ...cur, byMonths: nextMonths });
      btn.setAttribute('aria-pressed', nextMonths.includes(m) ? 'true' : 'false');
      onSyncVisibility();
      onMutated();
    });
  }

  for (const wr of adv.weekRows) {
    listen(wr.weekBtn, 'click', () => {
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
      onMutated();
    });

    for (const dBtn of wr.dayBtns) {
      const wd = Number((dBtn.getAttribute('data-week-day') ?? '').split(':')[1]);
      listen(dBtn, 'click', () => {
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
        onMutated();
      });
    }
  }
}
