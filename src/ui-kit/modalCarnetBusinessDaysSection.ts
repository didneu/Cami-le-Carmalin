/**
 * @file src/ui-kit/modalCarnetBusinessDaysSection.ts
 * @description Section compacte « Jours ouvrés & fériés » de la Modale 3 (Réglages du Carnet) :
 *   - sélection des jours chômés (défaut samedi/dimanche ISO `[6, 7]`) ;
 *   - ajout / suppression de jours fériés personnalisés `YYYY-MM-DD` avec validation stricte ;
 *   - nettoyage complet des écouteurs et composants via `dispose()`.
 */

import type { ButtonController } from './button.ts';
import { mkEl } from './domUtils.ts';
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

export function isValidHolidayIsoDate(raw: string): boolean {
  if (!ISO_DATE_RE.test(raw)) return false;
  const [y, m, d] = raw.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function normalizeCarnetBusinessDaysConfig(
  raw?: CarnetBusinessDaysConfig
): CarnetBusinessDaysConfig {
  const nonWorkingDays = raw?.nonWorkingDays
    ? Array.from(
        new Set(raw.nonWorkingDays.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))
      ).sort((a, b) => a - b)
    : [...DEFAULT_CARNET_NON_WORKING_DAYS];
  const holidays = raw?.holidays
    ? Array.from(
        new Set(raw.holidays.map((s) => s.trim()).filter(isValidHolidayIsoDate))
      ).sort()
    : [];
  return {
    ...(typeof raw?.enabled === 'boolean' ? { enabled: raw.enabled } : {}),
    nonWorkingDays,
    holidays,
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
    lbl.appendChild(mkEl(doc, 'span', undefined, t.t(`brique.recurrences.wd_${day}`)));
    daysRow.appendChild(lbl);
  }
  sec.appendChild(daysRow);

  sec.appendChild(mkEl(doc, 'span', 'cami-field-label', t.t('modal3.business_days_holidays_label')));
  const holidaysList = mkEl(doc, 'ul', 'cami-config-items-list cami-config-holidays-list');
  holidaysList.setAttribute('data-carnet-holidays-list', 'true');
  const listBtns: ButtonController[] = [];
  const formFields: FieldController[] = [];
  const formBtns: ButtonController[] = [];

  const renderHolidays = (): void => {
    for (const b of listBtns.splice(0)) b.unmount();
    holidaysList.replaceChildren();
    const cur = normalizeCarnetBusinessDaysConfig(getDraft().businessDaysConfig);
    if (cur.holidays.length === 0) {
      holidaysList.appendChild(mkEl(doc, 'li', 'cami-config-hint', t.t('modal3.business_days_holidays_empty')));
      return;
    }
    for (const iso of cur.holidays) {
      const li = mkEl(doc, 'li', 'cami-config-item-row');
      li.setAttribute('data-holiday-date', iso);
      li.appendChild(mkEl(doc, 'span', 'cami-config-holiday-value', iso));
      addKitButton(
        doc,
        li,
        listBtns,
        {
          label: t.t('action.remove'),
          variant: 'neutral',
          ariaLabel: t.t('modal3.remove_item_aria', { label: iso }),
          onClick: () => {
            const latest = normalizeCarnetBusinessDaysConfig(getDraft().businessDaysConfig);
            patchBiz({ holidays: latest.holidays.filter((d) => d !== iso) });
            renderHolidays();
          },
        },
        [['data-action', 'remove-holiday'], ['data-remove-holiday', iso]]
      );
      holidaysList.appendChild(li);
    }
  };
  renderHolidays();
  sec.appendChild(holidaysList);

  const form = mkEl(doc, 'div', 'cami-config-inline-form cami-config-holiday-form');
  const dateField = mountKitField(form, formFields, {
    name: 'new_holiday_date',
    label: t.t('modal3.business_days_add_label'),
    placeholder: t.t('modal3.business_days_add_placeholder'),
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
      label: t.t('modal3.business_days_add_btn'),
      variant: 'neutral',
      onClick: () => {
        const raw = String(dateField.getValue()).trim();
        if (!isValidHolidayIsoDate(raw)) {
          dateField.setError(t.t('modal3.business_days_error_invalid'));
          return;
        }
        const cur = normalizeCarnetBusinessDaysConfig(getDraft().businessDaysConfig);
        if (cur.holidays.includes(raw)) {
          dateField.setError(t.t('modal3.business_days_error_duplicate'));
          return;
        }
        patchBiz({ holidays: [...cur.holidays, raw].sort() });
        dateField.setValue('');
        dateField.setError(null);
        renderHolidays();
      },
    },
    [['data-action', 'add-holiday']]
  );
  sec.appendChild(form);

  return {
    element: sec,
    dispose: () => {
      for (const h of dayHandlers) h();
      for (const b of listBtns.splice(0)) b.unmount();
      for (const b of formBtns.splice(0)) b.unmount();
      for (const f of formFields.splice(0)) f.unmount();
    },
  };
}
