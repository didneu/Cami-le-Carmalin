/**
 * @file src/briques/recurrences/recurrenceAnchorUi.ts
 * @description Helpers DOM, construction du formulaire de règle, boutons d'occurrence
 *   et logique pure du sélecteur dynamique d'ancrage multi-dates (extraits de
 *   `src/briques/recurrences/index.ts` pour garder chaque module `< 20 Ko`).
 */

import type { CommandBusContract } from '../../contracts/commands.ts';
import type { RecurrenceIdempotencyKey, UUIDv7 } from '../../contracts/core.ts';
import type { CanonicalSpace } from '../../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../../contracts/workerQueries.ts';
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
  triggerCompleteRecurrence,
  triggerDetachRecurrence,
  type RecurrenceEditorRule,
} from './recurrenceHelpers.ts';

export type RecurrenceAnchor = RecurrenceAnchorKey;

export interface AnchorDateFieldDef {
  readonly fieldId: string;
  readonly label: string;
}

export interface RecurrenceAnchorOption {
  readonly key: RecurrenceAnchor;
  readonly label: string;
  readonly dateIso: string;
  readonly displayLabel: string;
}

export interface BuildAnchorOptionsParams {
  readonly record?: RecurrenceAnchorRecordLike | null;
  readonly space?: Pick<CanonicalSpace, 'payload'> | null;
  readonly customDateFields?: readonly AnchorDateFieldDef[];
  readonly currentAnchor?: RecurrenceAnchor;
  readonly getExactDateIso?: (anchor: RecurrenceAnchor) => string;
  readonly i18nSvc?: I18nContract;
}

export interface RecurrenceFormControls {
  readonly noAnchorEl: HTMLElement;
  readonly gridEl: HTMLElement;
  readonly freqSel: HTMLSelectElement;
  readonly intInput: HTMLInputElement;
  readonly anchorSel: HTMLSelectElement;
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

export function normalizeRecurrenceAnchorKey(raw: unknown): RecurrenceAnchor {
  if (typeof raw !== 'string') return 'due';
  const trimmed = raw.trim();
  if (trimmed === 'start' || trimmed === 'end' || trimmed === 'due') return trimmed;
  const customKey = parseCustomAnchorFieldKey(trimmed);
  if (customKey) return `custom:${customKey}`;
  return 'due';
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

function formatOptionDisplay(label: string, dateIso: string, i18nSvc: I18nContract): string {
  const shortDate = formatAnchorDateShortFr(dateIso);
  if (!shortDate) return label;
  return i18nSvc.t('brique.recurrences.anchor_with_date', { label, date: shortDate });
}

/** Construit la liste dynamique des ancres (natifs + champs date/datetime du Carnet). */
export function buildRecurrenceAnchorOptions(
  params: BuildAnchorOptionsParams
): readonly RecurrenceAnchorOption[] {
  const i18nSvc = params.i18nSvc ?? defaultI18n;
  const readExact = params.getExactDateIso
    ?? ((anchor: RecurrenceAnchor) => readExactAnchorDateIso(params.record, anchor));
  const options: RecurrenceAnchorOption[] = [];
  const seenKeys = new Set<string>();

  const pushOpt = (key: RecurrenceAnchor, label: string): void => {
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    const dateIso = toDateOnlyIso(readExact(key)) ?? '';
    options.push({
      key,
      label,
      dateIso,
      displayLabel: formatOptionDisplay(label, dateIso, i18nSvc),
    });
  };

  pushOpt('due', i18nSvc.t('brique.recurrences.anchor_due'));
  pushOpt('start', i18nSvc.t('brique.recurrences.anchor_start'));
  pushOpt('end', i18nSvc.t('brique.recurrences.anchor_end'));

  const customDefs = params.customDateFields ?? extractCustomDateFieldsFromSpace(params.space);
  for (const field of customDefs) {
    const id = field.fieldId.trim();
    if (!id) continue;
    pushOpt(`custom:${id}`, field.label.trim() || id);
  }

  // Pass-Through (A2) : conserve une ancre personnalisée déjà persistée même si le champ n'est plus listé.
  if (params.currentAnchor) {
    const customKey = parseCustomAnchorFieldKey(params.currentAnchor);
    if (customKey) {
      pushOpt(`custom:${customKey}`, customKey);
    }
  }
  return options;
}

/**
 * Sélection par défaut la plus probable :
 * (1) si exactement une date est renseignée sur l'élément -> celle-ci ;
 * (2) sinon priorité du Carnet (`due`, puis `start`, puis premier champ date disponible).
 */
export function pickDefaultRecurrenceAnchor(
  options: readonly RecurrenceAnchorOption[],
  priorityOrder?: readonly RecurrenceAnchor[]
): RecurrenceAnchor {
  const populated = options.filter((o) => o.dateIso.length > 0);
  if (populated.length === 1) {
    return populated[0].key;
  }
  const order: readonly RecurrenceAnchor[] = priorityOrder && priorityOrder.length > 0
    ? priorityOrder
    : ['due', 'start'];
  for (const key of order) {
    if (options.some((o) => o.key === key)) return key;
  }
  return options[0]?.key ?? 'due';
}

/** Met à jour les `<option>` en place sans recréer le `<select>` (stabilité DOM A4). */
export function syncAnchorSelectOptions(
  selectEl: HTMLSelectElement,
  options: readonly RecurrenceAnchorOption[],
  selectedKey: RecurrenceAnchor
): void {
  const doc = selectEl.ownerDocument;
  const existing = Array.from(selectEl.children).filter(
    (node): node is HTMLOptionElement => node.nodeType === 1 && node.tagName.toLowerCase() === 'option'
  );
  if (existing.length === options.length) {
    for (let i = 0; i < options.length; i += 1) {
      const optEl = existing[i];
      const next = options[i];
      if (optEl.value !== next.key) optEl.value = next.key;
      if (optEl.getAttribute('value') !== next.key) optEl.setAttribute('value', next.key);
      if (optEl.textContent !== next.displayLabel) optEl.textContent = next.displayLabel;
    }
  } else {
    const fragNodes: HTMLOptionElement[] = [];
    for (const next of options) {
      const optEl = doc.createElement('option') as HTMLOptionElement;
      optEl.value = next.key;
      optEl.setAttribute('value', next.key);
      optEl.textContent = next.displayLabel;
      fragNodes.push(optEl);
    }
    selectEl.replaceChildren(...fragNodes);
  }
  selectEl.value = selectedKey;
}

/** Construit l'ensemble des champs de la brique Récurrences sans gestion d'état métier. */
export function buildRecurrenceFormControls(
  doc: Document,
  i18nSvc: I18nContract,
  seq: number,
  draftRule: RecurrenceEditorRule,
  initialAnchorOpts: readonly RecurrenceAnchorOption[]
): RecurrenceFormControls {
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
  intInput.id = `cami-rec-int-${seq}`;
  intWrap.appendChild(mkEl(doc, 'label', 'cami-field-label', i18nSvc.t('brique.recurrences.interval_label')));
  intWrap.appendChild(intInput);

  const anchorWrap = mkEl(doc, 'div', 'cami-field cami-brique-recurrence-field');
  const anchorSel = buildSelect(
    doc, 'anchor', initialAnchorOpts.map((o) => [o.key, o.displayLabel] as const),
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
    noAnchorEl, gridEl, freqSel, intInput, anchorSel,
    weekdaysRow, dayBtns, monthlyRow, monthlyModeSel, monthDayInput, nthOrdSel, nthWdSel,
    bizRow, bizCheck, endRow, endModeSel, untilInput, countInput, durAmountInput, durUnitSel,
    errorEl, actionsEl, saveBtn, cancelBtn,
  };
}

/** Monte les boutons transactionnels Terminer / Détacher une occurrence avec garde anti-double clic. */
export function mountOccurrenceActionButtons(params: {
  readonly doc: Document;
  readonly actionsEl: HTMLElement;
  readonly bus: CommandBusContract;
  readonly carnetId: UUIDv7;
  readonly recordId: UUIDv7;
  readonly occurrenceKey: RecurrenceIdempotencyKey;
  readonly i18nSvc: I18nContract;
  readonly signal: AbortSignal;
  readonly listen: (el: EventTarget, type: string, fn: (ev: Event) => void) => void;
  readonly showErrors: (errs: readonly string[]) => void;
}): void {
  const { doc, actionsEl, bus, carnetId, recordId, occurrenceKey, i18nSvc, signal, listen, showErrors } = params;
  let occInFlight = false;
  const completeBtn = mkEl(doc, 'button', 'cami-btn cami-btn--success', i18nSvc.t('brique.recurrences.complete_occ_btn')) as HTMLButtonElement;
  completeBtn.setAttribute('type', 'button');
  completeBtn.setAttribute('data-action', 'complete-occurrence');
  const detachBtn = mkEl(doc, 'button', 'cami-btn', i18nSvc.t('brique.recurrences.detach_occ_btn')) as HTMLButtonElement;
  detachBtn.setAttribute('type', 'button');
  detachBtn.setAttribute('data-action', 'detach-occurrence');

  const runAction = (action: () => Promise<{ readonly ok: boolean }>): void => {
    if (occInFlight || signal.aborted) return;
    occInFlight = true;
    completeBtn.setAttribute('disabled', '');
    detachBtn.setAttribute('disabled', '');
    void (async () => {
      try {
        const res = await action();
        if (signal.aborted) return;
        showErrors(res.ok ? [] : [i18nSvc.t('brique.recurrences.error_action')]);
      } catch {
        if (!signal.aborted) showErrors([i18nSvc.t('brique.recurrences.error_action')]);
      } finally {
        occInFlight = false;
        if (!signal.aborted) {
          completeBtn.removeAttribute('disabled');
          detachBtn.removeAttribute('disabled');
        }
      }
    })();
  };

  listen(completeBtn, 'click', () => {
    runAction(() => triggerCompleteRecurrence(bus, {
      seriesRecordId: recordId, idempotencyKey: occurrenceKey, completedAtMs: Date.now(), targetCarnetId: carnetId,
    }));
  });
  listen(detachBtn, 'click', () => {
    runAction(() => triggerDetachRecurrence(bus, {
      seriesRecordId: recordId, idempotencyKey: occurrenceKey, overridePatch: {}, targetCarnetId: carnetId,
    }));
  });
  actionsEl.appendChild(completeBtn);
  actionsEl.appendChild(detachBtn);
}
