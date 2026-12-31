/**
 * @file src/briques/recurrences/recurrenceAnchorUi.ts
 * @description Helpers DOM, construction du formulaire de règle, boutons d'occurrence
 *   et lecture seule de l'ancre pilotée par la Date principale du Carnet (extraits de
 *   `src/briques/recurrences/index.ts` pour garder chaque module `< 20 Ko`).
 */

import type { IsoDateOnly, RecurrenceDurationUnit } from '../../contracts/core.ts';
import type { CanonicalSpace } from '../../contracts/store.ts';
import type { BusinessDaysConfigV2, RecurrenceAnchorKey, RecurrenceFrequency } from '../../contracts/workerQueries.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import {
  parseCustomAnchorFieldKey,
  readCustomAnchorRawValue,
  toDateOnlyIso,
  type RecurrenceAnchorRecordLike,
} from '../../compute/recurrenceMath.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { mkEl } from '../../ui-kit/domUtils.ts';
import {
  DURATION_UNITS,
  FREQUENCIES,
  ISO_WEEKDAYS,
  MAX_RECURRENCE_COUNT,
  MAX_RECURRENCE_INTERVAL,
  ORDINALS,
  isPlainObj,
  type RecurrenceEditorRule,
  type RecurrenceEndMode,
  type RecurrenceMonthlyMode,
} from './recurrenceHelpers.ts';

export type RecurrenceAnchor = RecurrenceAnchorKey;

export interface AnchorDateFieldDef {
  readonly fieldId: string;
  readonly label: string;
}

export interface RecurrenceFormControls {
  readonly noAnchorEl: HTMLElement;
  readonly anchorInfoEl: HTMLElement;
  readonly gridEl: HTMLElement;
  readonly freqSel: HTMLSelectElement;
  readonly intWrap: HTMLElement;
  readonly intInput: HTMLInputElement;
  readonly weekdaysRow: HTMLElement;
  readonly dayBtns: HTMLButtonElement[];
  readonly monthlyRow: HTMLElement;
  readonly monthlyModeSel: HTMLSelectElement;
  readonly monthDayInput: HTMLInputElement;
  readonly nthOrdSel: HTMLSelectElement;
  readonly nthWdSel: HTMLSelectElement;
  readonly bizRow: HTMLElement;
  readonly bizCheck: HTMLInputElement;
  readonly endRow: HTMLElement;
  readonly endModeSel: HTMLSelectElement;
  readonly untilInput: HTMLInputElement;
  readonly countInput: HTMLInputElement;
  readonly durAmountInput: HTMLInputElement;
  readonly durUnitSel: HTMLSelectElement;
  readonly errorEl: HTMLElement;
  readonly actionsEl: HTMLElement;
  readonly saveBtn: HTMLElement;
  readonly cancelBtn: HTMLElement;
}

export function setElHidden(el: HTMLElement, hide: boolean): void {
  if (hide) el.setAttribute('hidden', '');
  else el.removeAttribute('hidden');
}

export function buildSelect(
  doc: Document,
  name: string,
  options: ReadonlyArray<readonly [string, string]>,
  value: string,
  ariaLabel: string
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

export function buildNumInput(
  doc: Document,
  name: string,
  min: number,
  max: number,
  value: number
): HTMLInputElement {
  const input = doc.createElement('input') as HTMLInputElement;
  input.type = 'number';
  input.className = 'cami-field-control';
  input.setAttribute('name', name);
  input.setAttribute('min', String(min));
  input.setAttribute('max', String(max));
  input.value = String(value);
  return input;
}

export function formatAnchorDateShortFr(isoDate: string): string {
  const normalized = toDateOnlyIso(isoDate);
  if (!normalized) return '';
  return `${normalized.slice(8, 10)}/${normalized.slice(5, 7)}/${normalized.slice(0, 4)}`;
}

export function getMonthDayFromDate(isoDate: string): number | null {
  const normalized = toDateOnlyIso(isoDate);
  if (!normalized) return null;
  const day = Number(normalized.slice(8, 10));
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : null;
}

export function getIsoWeekdayFromDate(isoDate: string): number | null {
  const normalized = toDateOnlyIso(isoDate);
  if (!normalized) return null;
  const y = Number(normalized.slice(0, 4));
  const m = Number(normalized.slice(5, 7));
  const d = Number(normalized.slice(8, 10));
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

/** Collecte les champs personnalisés `date` / `datetime` déclarés sur le Carnet. */
export function extractCustomDateFieldsFromSpace(
  space: Pick<CanonicalSpace, 'payload'> | null | undefined
): readonly AnchorDateFieldDef[] {
  const rawList = space?.payload?.customFields;
  if (!Array.isArray(rawList)) return [];
  const out: AnchorDateFieldDef[] = [];
  const seen = new Set<string>();
  for (const item of rawList) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const field = item as Record<string, unknown>;
    const fieldType = typeof field.type === 'string' ? field.type.trim() : '';
    if (fieldType !== 'date' && fieldType !== 'datetime') continue;
    const fieldId = typeof field.fieldId === 'string' ? field.fieldId.trim() : '';
    if (!fieldId || seen.has(fieldId)) continue;
    seen.add(fieldId);
    const customLabel = typeof field.customLabel === 'string' ? field.customLabel.trim() : '';
    const fallbackLabel = typeof field.label === 'string' ? field.label.trim() : '';
    out.push({ fieldId, label: customLabel || fallbackLabel || fieldId });
  }
  return out;
}

/** Lit strictement la date d'un champ donné SANS repli vers une autre date. */
export function readExactAnchorDateIso(
  record: RecurrenceAnchorRecordLike | null | undefined,
  anchor: RecurrenceAnchor
): string {
  if (!record) return '';
  const customKey = parseCustomAnchorFieldKey(anchor);
  if (customKey) {
    return toDateOnlyIso(readCustomAnchorRawValue(record, customKey)) ?? '';
  }
  if (anchor === 'start') return toDateOnlyIso(record.startLocal) ?? '';
  if (anchor === 'end') return toDateOnlyIso(record.endLocal) ?? '';
  return toDateOnlyIso(record.dueLocal) ?? '';
}

/** Résout le libellé lisible du champ date principal configuré sur le Carnet. */
export function resolvePrimaryDateFieldLabel(
  anchor: RecurrenceAnchor,
  customDateFields: readonly AnchorDateFieldDef[],
  i18nSvc: I18nContract = defaultI18n
): string {
  if (anchor === 'start') return i18nSvc.t('brique.recurrences.anchor_start');
  if (anchor === 'due') return i18nSvc.t('brique.recurrences.anchor_due');
  if (anchor === 'end') return i18nSvc.t('brique.recurrences.anchor_end');
  const customKey = parseCustomAnchorFieldKey(anchor);
  if (customKey) {
    const matched = customDateFields.find((f) => f.fieldId.trim() === customKey);
    if (matched && matched.label.trim().length > 0) return matched.label.trim();
    return customKey;
  }
  return i18nSvc.t('brique.recurrences.anchor_start');
}

/** Formate la mention lecture seule indiquant l'ancrage piloté par le Carnet. */
export function formatAnchorReadonlyText(
  label: string,
  dateIso: string,
  i18nSvc: I18nContract = defaultI18n
): string {
  const shortDate = formatAnchorDateShortFr(dateIso);
  const field = shortDate
    ? i18nSvc.t('brique.recurrences.anchor_with_date', { label, date: shortDate })
    : label;
  return i18nSvc.t('brique.recurrences.anchor_readonly_carnet', { field });
}

/** Formate l'alerte pédagogique `4B` lorsque la date principale du Carnet est vide. */
export function formatAnchorEmptyWarning(
  label: string,
  i18nSvc: I18nContract = defaultI18n
): string {
  return i18nSvc.t('brique.recurrences.anchor_empty_warning', { field: label });
}

/** Construit l'ensemble des champs de la brique Récurrences sans gestion d'état métier. */
export function buildRecurrenceFormControls(
  doc: Document,
  i18nSvc: I18nContract,
  seq: number,
  draftRule: RecurrenceEditorRule,
  anchorLabel: string,
  initialAnchorDateIso: string,
  draftEnabled = true
): RecurrenceFormControls {
  const noAnchorEl = mkEl(
    doc,
    'p',
    'cami-callout-explain cami-editor-callout-info cami-brique-recurrence-anchor-hint',
    formatAnchorEmptyWarning(anchorLabel, i18nSvc)
  );
  noAnchorEl.setAttribute('data-recurrence-warning', 'no-anchor');

  const gridEl = mkEl(doc, 'div', 'cami-brique-recurrence-grid');
  const errorEl = mkEl(doc, 'div', 'cami-field-error cami-brique-recurrence-error');
  errorEl.setAttribute('role', 'alert');
  errorEl.setAttribute('hidden', '');

  const freqWrap = mkEl(doc, 'div', 'cami-field cami-brique-recurrence-field');
  const freqOptions: Array<readonly [string, string]> = [
    ['none', i18nSvc.t('brique.recurrences.freq_none')],
    ...FREQUENCIES.map((f): readonly [string, string] => [f, i18nSvc.t(`brique.recurrences.freq_${f}`)]),
  ];
  const freqSel = buildSelect(
    doc,
    'frequency',
    freqOptions,
    draftEnabled ? draftRule.frequency : 'none',
    i18nSvc.t('brique.recurrences.frequency_label')
  );
  freqWrap.appendChild(mkEl(doc, 'label', 'cami-field-label', i18nSvc.t('brique.recurrences.frequency_label')));
  freqWrap.appendChild(freqSel);

  const intWrap = mkEl(doc, 'div', 'cami-field cami-brique-recurrence-field');
  const intInput = buildNumInput(doc, 'interval', 1, MAX_RECURRENCE_INTERVAL, draftRule.interval);
  intInput.id = `cami-rec-int-${seq}`;
  intWrap.appendChild(mkEl(doc, 'label', 'cami-field-label', i18nSvc.t('brique.recurrences.interval_label')));
  intWrap.appendChild(intInput);

  const anchorWrap = mkEl(doc, 'div', 'cami-field cami-brique-recurrence-field');
  const anchorInfoEl = mkEl(
    doc,
    'p',
    'cami-field-help',
    formatAnchorReadonlyText(anchorLabel, initialAnchorDateIso, i18nSvc)
  );
  anchorInfoEl.setAttribute('data-recurrence-anchor-info', 'true');
  anchorInfoEl.setAttribute('data-recurrence-anchor', draftRule.anchor);
  anchorWrap.appendChild(mkEl(doc, 'label', 'cami-field-label', i18nSvc.t('brique.recurrences.anchor_label')));
  anchorWrap.appendChild(anchorInfoEl);

  gridEl.appendChild(freqWrap);
  gridEl.appendChild(intWrap);
  gridEl.appendChild(anchorWrap);

  const weekdaysRow = mkEl(doc, 'div', 'cami-brique-recurrence-weekdays');
  weekdaysRow.setAttribute('role', 'group');
  weekdaysRow.setAttribute('aria-label', i18nSvc.t('brique.recurrences.weekdays_label'));
  const dayBtns: HTMLButtonElement[] = [];
  for (const wd of ISO_WEEKDAYS) {
    const btn = mkEl(
      doc, 'button', 'cami-btn cami-brique-recurrence-day-btn', i18nSvc.t(`brique.recurrences.wd_${wd}`)
    ) as HTMLButtonElement;
    btn.setAttribute('type', 'button');
    btn.setAttribute('data-weekday', String(wd));
    btn.setAttribute('aria-pressed', draftRule.byWeekdays.includes(wd) ? 'true' : 'false');
    dayBtns.push(btn);
    weekdaysRow.appendChild(btn);
  }

  const monthlyRow = mkEl(doc, 'div', 'cami-brique-recurrence-monthly');
  const monthlyModeSel = buildSelect(
    doc, 'monthlyMode',
    [
      ['month_day', i18nSvc.t('brique.recurrences.monthly_day')],
      ['nth_weekday', i18nSvc.t('brique.recurrences.monthly_nth')],
      ['multi_weeks', i18nSvc.t('brique.recurrences.monthly_multi_weeks')],
    ],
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
    doc, 'durationUnit', DURATION_UNITS.map((u) => [u, i18nSvc.t(`brique.recurrences.unit_${u}`)]),
    draftRule.durationUnit, i18nSvc.t('brique.recurrences.duration_unit_label')
  );
  endRow.appendChild(endModeSel);
  endRow.appendChild(untilInput);
  endRow.appendChild(countInput);
  endRow.appendChild(durAmountInput);
  endRow.appendChild(durUnitSel);

  const actionsEl = mkEl(doc, 'div', 'cami-brique-recurrence-actions');
  const saveBtn = mkEl(doc, 'button', 'cami-btn cami-btn--primary', i18nSvc.t('brique.recurrences.save_btn'));
  saveBtn.setAttribute('type', 'button');
  const cancelBtn = mkEl(doc, 'button', 'cami-btn cami-btn--ghost', i18nSvc.t('action.cancel'));
  cancelBtn.setAttribute('type', 'button');
  actionsEl.appendChild(saveBtn);
  actionsEl.appendChild(cancelBtn);

  return {
    noAnchorEl, anchorInfoEl, gridEl, freqSel, intWrap, intInput,
    weekdaysRow, dayBtns, monthlyRow, monthlyModeSel, monthDayInput, nthOrdSel, nthWdSel,
    bizRow, bizCheck, endRow, endModeSel, untilInput, countInput, durAmountInput, durUnitSel,
    errorEl, actionsEl, saveBtn, cancelBtn,
  };
}

/** Lit défensivement `space.payload.businessDaysConfig` pour l'aperçu en direct. */
export function readSpaceBizConfigForSummary(space: CanonicalSpace): BusinessDaysConfigV2 | undefined {
  const raw = space.payload?.businessDaysConfig;
  if (!isPlainObj(raw)) return undefined;
  const holidays = Array.isArray(raw.holidays)
    ? raw.holidays.filter((d): d is IsoDateOnly => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
    : undefined;
  const nonWorkingDays = Array.isArray(raw.nonWorkingDays)
    ? raw.nonWorkingDays.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 7)
    : undefined;
  return {
    ...(typeof raw.enabled === 'boolean' ? { enabled: raw.enabled } : {}),
    ...(nonWorkingDays ? { nonWorkingDays } : {}),
    ...(holidays ? { holidays } : {}),
  };
}

export function syncBaseDayButtons(ui: RecurrenceFormControls, byWeekdays: readonly number[]): void {
  for (const btn of ui.dayBtns) {
    const wd = Number(btn.getAttribute('data-weekday'));
    btn.setAttribute('aria-pressed', byWeekdays.includes(wd) ? 'true' : 'false');
  }
}

export function syncBaseFormVisibility(
  ui: RecurrenceFormControls,
  draft: RecurrenceEditorRule,
  active: boolean
): void {
  const isMonthly = active && draft.frequency === 'monthly';
  setElHidden(ui.intWrap, !active);
  setElHidden(ui.weekdaysRow, !active || draft.frequency !== 'weekly');
  setElHidden(ui.monthlyRow, !isMonthly);
  setElHidden(ui.monthDayInput, !isMonthly || draft.monthlyMode !== 'month_day');
  setElHidden(ui.nthOrdSel, !isMonthly || draft.monthlyMode !== 'nth_weekday');
  setElHidden(ui.nthWdSel, !isMonthly || draft.monthlyMode !== 'nth_weekday');
  setElHidden(ui.bizRow, !active);
  setElHidden(ui.endRow, !active);
  setElHidden(ui.untilInput, !active || draft.endMode !== 'until_date');
  setElHidden(ui.countInput, !active || draft.endMode !== 'max_count');
  setElHidden(ui.durAmountInput, !active || draft.endMode !== 'duration');
  setElHidden(ui.durUnitSel, !active || draft.endMode !== 'duration');
}

export function syncBaseFormInputs(
  ui: RecurrenceFormControls,
  draft: RecurrenceEditorRule,
  enabled: boolean
): void {
  ui.freqSel.value = enabled ? draft.frequency : 'none';
  ui.intInput.value = String(draft.interval);
  ui.bizCheck.checked = draft.businessDaysOnly;
  ui.monthlyModeSel.value = draft.monthlyMode;
  ui.monthDayInput.value = String(draft.byMonthDay);
  ui.nthOrdSel.value = String(draft.nthOrdinal);
  ui.nthWdSel.value = String(draft.nthWeekday);
  ui.endModeSel.value = draft.endMode;
  ui.untilInput.value = draft.untilDate;
  ui.countInput.value = String(draft.maxCount);
  ui.durAmountInput.value = String(draft.durationAmount);
  ui.durUnitSel.value = draft.durationUnit;
  syncBaseDayButtons(ui, draft.byWeekdays);
}

export function bindBaseFormListeners(params: {
  readonly ui: RecurrenceFormControls;
  readonly listen: (el: EventTarget, type: string, fn: (ev: Event) => void) => void;
  readonly getDraft: () => RecurrenceEditorRule;
  readonly setDraft: (next: RecurrenceEditorRule) => void;
  readonly setEnabled: (enabled: boolean) => void;
  readonly markTouchedWeekdays: () => void;
  readonly markTouchedMonthDay: () => void;
  readonly showErrors: (errs: readonly string[]) => void;
  readonly onSyncVisibility: () => void;
  readonly onSyncLive: () => void;
  readonly onMutated: () => void;
}): void {
  const { ui, listen, getDraft, setDraft, setEnabled, markTouchedWeekdays, markTouchedMonthDay, showErrors, onSyncVisibility, onSyncLive, onMutated } = params;
  for (const btn of ui.dayBtns) {
    const wd = Number(btn.getAttribute('data-weekday'));
    listen(btn, 'click', () => {
      setEnabled(true);
      markTouchedWeekdays();
      const cur = getDraft();
      const next = cur.byWeekdays.includes(wd)
        ? cur.byWeekdays.filter((d) => d !== wd)
        : [...cur.byWeekdays, wd].sort((a, b) => a - b);
      setDraft({ ...cur, byWeekdays: next });
      btn.setAttribute('aria-pressed', next.includes(wd) ? 'true' : 'false');
      onSyncLive();
    });
  }
  listen(ui.freqSel, 'change', () => {
    if (ui.freqSel.value === 'none') {
      setEnabled(false);
      showErrors([]);
      onSyncVisibility();
      onSyncLive();
      return;
    }
    setDraft({ ...getDraft(), frequency: ui.freqSel.value as RecurrenceFrequency });
    setEnabled(true);
    onSyncVisibility();
    onSyncLive();
  });
  for (const ev of ['input', 'change']) {
    listen(ui.intInput, ev, () => {
      setDraft({ ...getDraft(), interval: Number(ui.intInput.value) });
      onMutated();
    });
    listen(ui.monthDayInput, ev, () => {
      markTouchedMonthDay();
      setDraft({ ...getDraft(), byMonthDay: Number(ui.monthDayInput.value) });
      onMutated();
    });
    listen(ui.untilInput, ev, () => {
      setDraft({ ...getDraft(), untilDate: ui.untilInput.value });
      onMutated();
    });
    listen(ui.countInput, ev, () => {
      setDraft({ ...getDraft(), maxCount: Number(ui.countInput.value) });
      onMutated();
    });
    listen(ui.durAmountInput, ev, () => {
      setDraft({ ...getDraft(), durationAmount: Number(ui.durAmountInput.value) });
      onMutated();
    });
  }
  listen(ui.monthlyModeSel, 'change', () => {
    const val = ui.monthlyModeSel.value;
    const mode: RecurrenceMonthlyMode = val === 'nth_weekday' || val === 'multi_weeks' ? val : 'month_day';
    setDraft({ ...getDraft(), monthlyMode: mode });
    setEnabled(true);
    onSyncVisibility();
    onSyncLive();
  });
  listen(ui.nthOrdSel, 'change', () => {
    setDraft({ ...getDraft(), nthOrdinal: Number(ui.nthOrdSel.value) });
    onMutated();
  });
  listen(ui.nthWdSel, 'change', () => {
    setDraft({ ...getDraft(), nthWeekday: Number(ui.nthWdSel.value) });
    onMutated();
  });
  listen(ui.bizCheck, 'change', () => {
    setDraft({ ...getDraft(), businessDaysOnly: ui.bizCheck.checked });
    onMutated();
  });
  listen(ui.endModeSel, 'change', () => {
    setDraft({ ...getDraft(), endMode: ui.endModeSel.value as RecurrenceEndMode });
    setEnabled(true);
    onSyncVisibility();
    onSyncLive();
  });
  listen(ui.durUnitSel, 'change', () => {
    setDraft({ ...getDraft(), durationUnit: ui.durUnitSel.value as RecurrenceDurationUnit });
    onMutated();
  });
}
