/**
 * @file src/ui-kit/modalCarnetBusinessDaysSection.ts
 * @description Section unique « Jours ouvrés, fériés & congés » de la Modale 3 (`Q16`/`C4-13`/`C1-18`) :
 *   - clés Socle `date.wd_short_1..7` (zéro fuite brique `recurrences`) ;
 *   - import 1 clic hors-ligne des jours fériés nationaux (`computeNationalHolidaysForYear`) ;
 *   - ajout / suppression de jours fériés et de jours de congé personnels (`leaveDates`).
 */

import type { HolidayPresetCountryCode } from '../contracts/core.ts';
import type { ButtonController } from './button.ts';
import { clampInt, mkEl } from './domUtils.ts';
import type { FieldController } from './field.ts';
import {
  addKitButton,
  mountKitField,
  type CarnetBusinessDaysConfig,
  type CarnetDraftAccess,
} from './modalCarnetTypes.ts';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

export const DEFAULT_CARNET_NON_WORKING_DAYS: readonly number[] = [6, 7];

const SUPPORTED_HOLIDAY_PRESET_COUNTRIES: readonly HolidayPresetCountryCode[] = ['FR', 'BE', 'CH', 'LU', 'CA-QC'];

const PRESET_LABEL_KEY_BY_COUNTRY: Readonly<Record<HolidayPresetCountryCode, string>> = {
  FR: 'modal3.business_days_preset_fr',
  BE: 'modal3.business_days_preset_be',
  CH: 'modal3.business_days_preset_ch',
  LU: 'modal3.business_days_preset_lu',
  'CA-QC': 'modal3.business_days_preset_ca_qc',
};

function normalizeHolidayPresetCountry(raw: unknown): HolidayPresetCountryCode | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.trim().toUpperCase();
  return (SUPPORTED_HOLIDAY_PRESET_COUNTRIES as readonly string[]).includes(upper)
    ? (upper as HolidayPresetCountryCode)
    : null;
}

export function isValidHolidayIsoDate(raw: string): boolean {
  if (!ISO_DATE_RE.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function normalizeIsoList(raw?: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.map((s) => s.trim()).filter(isValidHolidayIsoDate))).sort();
}

export function normalizeCarnetBusinessDaysConfig(
  raw?: CarnetBusinessDaysConfig
): CarnetBusinessDaysConfig {
  const nonWorkingDays = raw?.nonWorkingDays
    ? Array.from(
        new Set(raw.nonWorkingDays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))
      ).sort((a, b) => a - b)
    : [...DEFAULT_CARNET_NON_WORKING_DAYS];
  const holidays = normalizeIsoList(raw?.holidays);
  const leaveDates = raw?.leaveDates !== undefined ? normalizeIsoList(raw.leaveDates) : undefined;
  const presetCountry =
    raw?.holidayPresetCountry !== undefined
      ? normalizeHolidayPresetCountry(raw.holidayPresetCountry)
      : undefined;
  return {
    ...(typeof raw?.enabled === 'boolean' ? { enabled: raw.enabled } : {}),
    nonWorkingDays,
    holidays,
    ...(leaveDates !== undefined ? { leaveDates } : {}),
    ...(presetCountry !== undefined ? { holidayPresetCountry: presetCountry } : {}),
  };
}

interface DateListController {
  render(): void;
  dispose(): void;
}

function mountIsoDateManager(params: {
  readonly doc: Document;
  readonly host: HTMLElement;
  readonly listAttr: string;
  readonly itemAttr: string;
  readonly removeAction: string;
  readonly removeAttr: string;
  readonly addAction: string;
  readonly fieldName: string;
  readonly labelText: string;
  readonly emptyText: string;
  readonly addLabel: string;
  readonly addPlaceholder: string;
  readonly addBtnLabel: string;
  readonly removeLabel: string;
  readonly errInvalid: string;
  readonly errDuplicate: string;
  readonly getList: () => readonly string[];
  readonly setList: (next: string[]) => void;
  readonly removeAria: (iso: string) => string;
}): DateListController {
  const { doc, host } = params;
  host.appendChild(mkEl(doc, 'span', 'cami-field-label', params.labelText));
  const listEl = mkEl(doc, 'ul', 'cami-config-items-list cami-config-holidays-list');
  listEl.setAttribute(params.listAttr, 'true');
  const listBtns: ButtonController[] = [];
  const formFields: FieldController[] = [];
  const formBtns: ButtonController[] = [];

  const render = (): void => {
    for (const b of listBtns.splice(0)) b.unmount();
    listEl.replaceChildren();
    const items = params.getList();
    if (items.length === 0) {
      listEl.appendChild(mkEl(doc, 'li', 'cami-config-hint', params.emptyText));
      return;
    }
    for (const iso of items) {
      const li = mkEl(doc, 'li', 'cami-config-item-row');
      li.setAttribute(params.itemAttr, iso);
      li.appendChild(mkEl(doc, 'span', 'cami-config-holiday-value', iso));
      addKitButton(
        doc,
        li,
        listBtns,
        {
          label: params.removeLabel,
          variant: 'neutral',
          ariaLabel: params.removeAria(iso),
          onClick: () => {
            params.setList(params.getList().filter((d) => d !== iso));
            render();
          },
        },
        [['data-action', params.removeAction], [params.removeAttr, iso]]
      );
      listEl.appendChild(li);
    }
  };
  render();
  host.appendChild(listEl);

  const form = mkEl(doc, 'div', 'cami-config-inline-form cami-config-holiday-form');
  const dateField = mountKitField(form, formFields, {
    name: params.fieldName,
    label: params.addLabel,
    placeholder: params.addPlaceholder,
    control: 'date',
    doc,
    onChange: () => dateField.setError(null),
    onInput: () => dateField.setError(null),
  });
  addKitButton(
    doc,
    form,
    formBtns,
    {
      label: params.addBtnLabel,
      variant: 'neutral',
      onClick: () => {
        const raw = String(dateField.getValue()).trim();
        if (!isValidHolidayIsoDate(raw)) {
          dateField.setError(params.errInvalid);
          return;
        }
        const cur = params.getList();
        if (cur.includes(raw)) {
          dateField.setError(params.errDuplicate);
          return;
        }
        params.setList([...cur, raw].sort());
        dateField.setValue('');
        dateField.setError(null);
        render();
      },
    },
    [['data-action', params.addAction]]
  );
  host.appendChild(form);

  return {
    render,
    dispose: () => {
      for (const b of listBtns.splice(0)) b.unmount();
      for (const b of formBtns.splice(0)) b.unmount();
      for (const f of formFields.splice(0)) f.unmount();
    },
  };
}

export function createCarnetBusinessDaysSection(params: CarnetDraftAccess): {
  readonly element: HTMLElement;
  dispose(): void;
} {
  const { doc, t, getDraft, updateDraft } = params;
  const initial = normalizeCarnetBusinessDaysConfig(getDraft().businessDaysConfig);

  const sec = mkEl(doc, 'section', 'cami-config-block');
  sec.setAttribute('data-carnet-business-days', 'true');
  sec.appendChild(mkEl(doc, 'h4', 'cami-config-block-title', t.t('modal3.business_days_title')));
  sec.appendChild(mkEl(doc, 'p', 'cami-config-hint', t.t('modal3.business_days_hint')));

  const patchBiz = (patch: Partial<CarnetBusinessDaysConfig>): void => {
    const cur = normalizeCarnetBusinessDaysConfig(getDraft().businessDaysConfig);
    updateDraft({
      businessDaysConfig: normalizeCarnetBusinessDaysConfig({ ...cur, ...patch }),
    });
  };

  // 1. Jours chômés hebdomadaires (clés Socle date.wd_short_1..7, C1-18)
  sec.appendChild(mkEl(doc, 'span', 'cami-field-label', t.t('modal3.business_days_non_working_label')));
  const daysRow = mkEl(doc, 'div', 'cami-config-weekdays');
  daysRow.setAttribute('data-carnet-non-working-days', 'true');
  const checkboxes: HTMLInputElement[] = [];
  const dayHandlers: Array<() => void> = [];
  for (const day of WEEKDAYS) {
    const lbl = mkEl(doc, 'label', 'cami-config-weekday-item');
    const cb = doc.createElement('input') as HTMLInputElement;
    cb.type = 'checkbox';
    cb.setAttribute('data-non-working-day', String(day));
    cb.checked = initial.nonWorkingDays.includes(day);
    const onDayChange = (): void => {
      const next = checkboxes
        .map((el, idx) => (el.checked ? WEEKDAYS[idx] : -1))
        .filter((d) => d > 0);
      patchBiz({ nonWorkingDays: next });
    };
    cb.addEventListener('change', onDayChange);
    checkboxes.push(cb);
    dayHandlers.push(() => cb.removeEventListener('change', onDayChange));
    lbl.appendChild(cb);
    lbl.appendChild(mkEl(doc, 'span', undefined, t.t(`date.wd_short_${day}`)));
    daysRow.appendChild(lbl);
  }
  sec.appendChild(daysRow);

  // 2. Préréglage hors-ligne jours fériés nationaux — import 1 clic (Q16 / C4-13)
  const presetFields: FieldController[] = [];
  const presetBtns: ButtonController[] = [];
  const currentYear = new Date().getFullYear();
  const presetRow = mkEl(doc, 'div', 'cami-config-inline-form cami-config-holiday-preset');
  presetRow.setAttribute('data-carnet-holiday-preset', 'true');
  const countryField = mountKitField(presetRow, presetFields, {
    name: 'holiday_preset_country',
    label: t.t('modal3.business_days_preset_label'),
    control: 'select',
    value: initial.holidayPresetCountry ?? '',
    doc,
    options: [
      { value: '', label: t.t('modal3.business_days_preset_none') },
      ...SUPPORTED_HOLIDAY_PRESET_COUNTRIES.map((code) => ({
        value: code,
        label: t.t(PRESET_LABEL_KEY_BY_COUNTRY[code]),
      })),
    ],
    onChange: (v) => {
      const normalized = normalizeHolidayPresetCountry(String(v));
      patchBiz({ holidayPresetCountry: normalized });
    },
  });
  const yearField = mountKitField(presetRow, presetFields, {
    name: 'holiday_preset_year',
    label: t.t('modal3.business_days_preset_year_label'),
    control: 'number',
    value: String(currentYear),
    min: 1583,
    max: 9999,
    doc,
  });
  const importPresetBtnList = presetBtns;
  sec.appendChild(presetRow);

  // 3. Liste des jours fériés personnalisés & importés
  const holidaysMgr = mountIsoDateManager({
    doc,
    host: sec,
    listAttr: 'data-carnet-holidays-list',
    itemAttr: 'data-holiday-date',
    removeAction: 'remove-holiday',
    removeAttr: 'data-remove-holiday',
    addAction: 'add-holiday',
    fieldName: 'new_holiday_date',
    labelText: t.t('modal3.business_days_holidays_label'),
    emptyText: t.t('modal3.business_days_holidays_empty'),
    addLabel: t.t('modal3.business_days_add_label'),
    addPlaceholder: t.t('modal3.business_days_add_placeholder'),
    addBtnLabel: t.t('modal3.business_days_add_btn'),
    removeLabel: t.t('action.remove'),
    errInvalid: t.t('modal3.business_days_error_invalid'),
    errDuplicate: t.t('modal3.business_days_error_duplicate'),
    getList: () => normalizeCarnetBusinessDaysConfig(getDraft().businessDaysConfig).holidays,
    setList: (next) => patchBiz({ holidays: next }),
    removeAria: (iso) => t.t('modal3.remove_item_aria', { label: iso }),
  });

  if (params.computeNationalHolidays) {
    const computeHolidays = params.computeNationalHolidays;
    addKitButton(
      doc,
      presetRow,
      importPresetBtnList,
      {
        label: t.t('modal3.business_days_preset_add_btn'),
        variant: 'neutral',
        onClick: () => {
          const country = normalizeHolidayPresetCountry(String(countryField.getValue()));
          if (!country) return;
          const year = clampInt(String(yearField.getValue()), 1583, 9999, currentYear);
          const generated = computeHolidays(country, year);
          const cur = normalizeCarnetBusinessDaysConfig(getDraft().businessDaysConfig);
          const merged = Array.from(new Set([...cur.holidays, ...generated])).sort();
          patchBiz({ holidays: merged, holidayPresetCountry: country });
          holidaysMgr.render();
        },
      },
      [['data-action', 'import-national-holidays']]
    );
  }

  // 4. Section explicite « Jours de congé » (Q16 / C4-13)
  const leavesWrap = mkEl(doc, 'div', 'cami-config-leaves-section');
  leavesWrap.setAttribute('data-carnet-leaves-section', 'true');
  const leavesMgr = mountIsoDateManager({
    doc,
    host: leavesWrap,
    listAttr: 'data-carnet-leaves-list',
    itemAttr: 'data-leave-date',
    removeAction: 'remove-leave',
    removeAttr: 'data-remove-leave',
    addAction: 'add-leave',
    fieldName: 'new_leave_date',
    labelText: t.t('modal3.business_days_leaves_label'),
    emptyText: t.t('modal3.business_days_leaves_empty'),
    addLabel: t.t('modal3.business_days_leave_add_label'),
    addPlaceholder: t.t('modal3.business_days_add_placeholder'),
    addBtnLabel: t.t('modal3.business_days_leave_add_btn'),
    removeLabel: t.t('action.remove'),
    errInvalid: t.t('modal3.business_days_leave_error_invalid'),
    errDuplicate: t.t('modal3.business_days_leave_error_duplicate'),
    getList: () => normalizeCarnetBusinessDaysConfig(getDraft().businessDaysConfig).leaveDates ?? [],
    setList: (next) => patchBiz({ leaveDates: next }),
    removeAria: (iso) => t.t('modal3.remove_item_aria', { label: iso }),
  });
  sec.appendChild(leavesWrap);

  return {
    element: sec,
    dispose: () => {
      for (const h of dayHandlers) h();
      for (const b of presetBtns.splice(0)) b.unmount();
      for (const f of presetFields.splice(0)) f.unmount();
      holidaysMgr.dispose();
      leavesMgr.dispose();
    },
  };
}
