/**
 * @file src/ui-kit/modalCarnetBaseTabs.ts
 * @description Onglets 1 à 3 de la Modale 3 (Identité & Accueil, Saisie/Calendriers/Rappels/Champs libres,
 *   Impression/Exports/Devise) (`<= 300` l., `< 16 Ko`, 0 multi-instructions).
 */

import type {
  CarnetToneId,
  PriorityCode,
  ReminderAnchor,
  ReminderRelativeUnit,
  SystemStatusCode,
} from '../contracts/core.ts';
import type { FieldDefinition, FieldType } from '../contracts/extensibility.ts';
import { CLAY3D_ICON_IDS } from '../theme/clay3dSymbols.ts';
import { createIconSvg } from '../theme/icons.ts';
import type { ButtonController } from './button.ts';
import { clampInt, mkEl } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';
import { ALL_FIELD_TYPES } from './fieldRegistry.ts';
import { createCarnetBusinessDaysSection } from './modalCarnetBusinessDaysSection.ts';
import {
  addKitButton,
  LOCKED_PRIORITIES,
  mountKitField,
  nextConfigId,
  resolveAvailablePrimaryDateField,
  SYSTEM_STATUSES,
  TONE_IDS,
  type CarnetDefaultReminderConfig,
  type CarnetDraftAccess,
} from './modalCarnetTypes.ts';

const PRIORITY_SELECT_CODES: readonly ('none' | PriorityCode)[] = ['none', ...LOCKED_PRIORITIES];
const REMINDER_UNITS: readonly ReminderRelativeUnit[] = ['minute', 'hour', 'day', 'week', 'month'];
const REMINDER_ANCHORS: readonly ReminderAnchor[] = ['due', 'start'];

function hasEnabledMod(enabledIds: readonly string[], briqueId: string): boolean {
  const prefix = `${briqueId}:`;
  return enabledIds.some((id) => id === briqueId || id.startsWith(prefix));
}

function mountBeforeAnchor(
  host: HTMLElement,
  field: FieldController,
  anchor: HTMLElement | null
): void {
  field.mount(host);
  if (anchor && anchor.parentNode === host && typeof host.insertBefore === 'function') {
    host.insertBefore(field.element, anchor);
  }
}

export interface CarnetBaseTabsParams extends CarnetDraftAccess {
  readonly categories?: readonly { readonly id: string; readonly label: string }[];
  readonly onTonePreview: (toneId: CarnetToneId) => void;
}

export interface CarnetBaseTabsHandle {
  readonly p1: HTMLElement;
  readonly p2: HTMLElement;
  readonly p3: HTMLElement;
  readonly nameField: FieldController;
  refreshConditionalFields(): void;
  dispose(): void;
}

function defaultReminder(raw?: CarnetDefaultReminderConfig): CarnetDefaultReminderConfig {
  return {
    enabled: raw?.enabled ?? false,
    value: raw?.value ?? 15,
    unit: raw?.unit ?? 'minute',
    anchor: raw?.anchor ?? 'due',
  };
}

export function buildCarnetBaseTabs(params: CarnetBaseTabsParams): CarnetBaseTabsHandle {
  const { doc, t, getDraft, updateDraft } = params;
  const draft = getDraft();
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];
  const cfBtns: ButtonController[] = [];

  // Onglet 1 : Identité & Accueil
  const p1 = mkEl(doc, 'div');
  const nameField = mountKitField(p1, fields, {
    name: 'carnet_name',
    label: t.t('modal3.carnet_name'),
    value: draft.name,
    required: true,
    doc,
    onChange: (v) => {
      updateDraft({ name: String(v) });
      nameField.setError(null);
    },
  });
  mountKitField(p1, fields, {
    name: 'carnet_category',
    label: t.t('modal3.carnet_category'),
    control: 'select',
    value: draft.categoryId ?? '',
    doc,
    options: [
      { value: '', label: t.t('modal3.uncategorized') },
      ...(params.categories ?? []).map((c) => ({ value: c.id, label: c.label })),
    ],
    onChange: (v) => updateDraft({ categoryId: String(v) || null }),
  });
  const iconPreview = mkEl(doc, 'div', 'cami-carnet-icon-preview');
  iconPreview.appendChild(createIconSvg(draft.iconId, { sizePx: 28, doc }));
  mountKitField(p1, fields, {
    name: 'carnet_icon',
    label: t.t('modal3.carnet_icon'),
    control: 'select',
    value: draft.iconId,
    doc,
    options: CLAY3D_ICON_IDS.map((id) => ({ value: id, label: t.t('modal3.icon_option', { id }) })),
    onChange: (v) => {
      const iconId = String(v);
      updateDraft({ iconId });
      iconPreview.replaceChildren(createIconSvg(iconId, { sizePx: 28, doc }));
    },
  });
  p1.appendChild(iconPreview);

  const toneWrap = mkEl(doc, 'div', 'cami-tone-picker');
  toneWrap.setAttribute('role', 'radiogroup');
  toneWrap.setAttribute('aria-label', t.t('modal3.carnet_tone'));
  const toneBtns = new Map<CarnetToneId, HTMLButtonElement>();
  const syncTones = (): void => {
    const activeTone = getDraft().toneId;
    for (const [tid, b] of toneBtns.entries()) {
      b.setAttribute('aria-checked', tid === activeTone ? 'true' : 'false');
    }
  };
  for (const tid of TONE_IDS) {
    const tb = mkEl(doc, 'button', 'cami-tone-swatch', t.t('modal3.tone_option', { id: tid })) as HTMLButtonElement;
    tb.type = 'button';
    tb.setAttribute('role', 'radio');
    tb.setAttribute('data-carnet-tone', tid);
    tb.addEventListener('click', () => {
      updateDraft({ toneId: tid });
      syncTones();
      params.onTonePreview(tid);
    });
    toneWrap.appendChild(tb);
    toneBtns.set(tid, tb);
  }
  syncTones();
  p1.appendChild(toneWrap);
  mountKitField(p1, fields, {
    name: 'default_view',
    label: t.t('modal3.default_view'),
    control: 'select',
    value: draft.defaultViewId,
    doc,
    options: [
      { value: 'list', label: t.t('nav.list') },
      { value: 'calendrier', label: t.t('nav.calendars') },
      { value: 'kanban', label: t.t('modal3.view_kanban') },
      { value: 'tableau', label: t.t('nav.table') },
    ],
    onChange: (v) => updateDraft({ defaultViewId: String(v) }),
  });
  const buildPrimaryDateOpts = (customFields?: readonly FieldDefinition[]): Array<{ value: string; label: string }> => {
    const opts = [
      { value: 'start', label: t.t('modal3.primary_date_option_start') },
      { value: 'due', label: t.t('modal3.primary_date_option_due') },
      { value: 'end', label: t.t('modal3.primary_date_option_end') },
    ];
    for (const fd of customFields ?? []) {
      if (fd.type !== 'date' && fd.type !== 'datetime') continue;
      opts.push({
        value: `custom:${fd.fieldId}`,
        label: fd.customLabel || (fd.labelKey ? t.t(fd.labelKey) : fd.fieldId),
      });
    }
    return opts;
  };
  let primaryDateField: FieldController | null = null;
  if (draft.readOnly !== true) {
    const initialPrimaryDate = resolveAvailablePrimaryDateField(draft.primaryDateField, draft.customFields);
    primaryDateField = mountKitField(p1, fields, {
      name: 'primary_date_field',
      label: t.t('modal3.primary_date_field'),
      helpText: t.t('modal3.primary_date_field_help'),
      control: 'select',
      value: initialPrimaryDate,
      doc,
      options: buildPrimaryDateOpts(draft.customFields),
      onChange: (v) => updateDraft({
        primaryDateField: resolveAvailablePrimaryDateField(v, getDraft().customFields),
      }),
    });
    primaryDateField.control.setAttribute('data-primary-date-field', 'true');
  }
  const syncPrimaryDateField = (notifyDraft: boolean): void => {
    if (!primaryDateField) return;
    const cur = getDraft();
    const sel = primaryDateField.control as HTMLSelectElement;
    const opts = buildPrimaryDateOpts(cur.customFields);
    sel.replaceChildren();
    for (const opt of opts) {
      const optEl = doc.createElement('option') as HTMLOptionElement;
      optEl.value = opt.value;
      optEl.setAttribute('value', opt.value);
      optEl.textContent = opt.label;
      sel.appendChild(optEl);
    }
    const resolved = resolveAvailablePrimaryDateField(cur.primaryDateField, cur.customFields);
    if (notifyDraft && resolved !== cur.primaryDateField) {
      updateDraft({ primaryDateField: resolved });
    }
    primaryDateField.setValue(resolved);
  };
  const hideComp = mountKitField(p1, fields, {
    name: 'hide_completed',
    label: t.t('modal3.hide_completed'),
    control: 'switch',
    value: draft.hideCompletedByDefault,
    doc,
    onChange: (v) => updateDraft({ hideCompletedByDefault: Boolean(v) }),
  });
  hideComp.control.setAttribute('data-toggle-hide-completed', 'true');
  const hideArch = mountKitField(p1, fields, {
    name: 'hide_archivable',
    label: t.t('modal3.hide_archivable'),
    control: 'switch',
    value: draft.hideArchivableByDefault,
    doc,
    onChange: (v) => updateDraft({ hideArchivableByDefault: Boolean(v) }),
  });
  hideArch.control.setAttribute('data-toggle-hide-archivable', 'true');

  // Onglet 2 : Saisie, Calendriers, Rappels & Champs libres
  const p2 = mkEl(doc, 'div');
  const defaultStatusField = mountKitField(p2, fields, {
    name: 'default_status',
    label: t.t('modal3.default_status'),
    control: 'select',
    value: draft.defaultStatus,
    doc,
    options: SYSTEM_STATUSES.filter((s) => s !== 'supprime').map((s) => ({ value: s, label: t.t(`status.${s}`) })),
    onChange: (v) => updateDraft({ defaultStatus: String(v) as SystemStatusCode }),
  });
  const maxMediaField = mountKitField(p2, fields, {
    name: 'max_media_count', label: t.t('modal3.max_media_count'), control: 'number', value: draft.maxMediaPerElement,
    min: 0, max: 100, doc, onChange: (v) => updateDraft({ maxMediaPerElement: clampInt(String(v), 0, 100, 10) }),
  });

  let hideRecField: FieldController | null = null;
  let defaultPrioField: FieldController | null = null;
  let defaultDurField: FieldController | null = null;

  const refreshConditionalFields = (): void => {
    const cur = getDraft();
    const mods = cur.enabledModuleIds;
    if (hasEnabledMod(mods, 'recurrences') && !hideRecField) {
      hideRecField = createField({
        name: 'hide_recurrences',
        label: t.t('modal3.hide_recurrences'),
        control: 'switch',
        value: cur.hideRecurrencesByDefault,
        doc,
        onChange: (v) => updateDraft({ hideRecurrencesByDefault: Boolean(v) }),
      });
      hideRecField.mount(p1);
    } else if (!hasEnabledMod(mods, 'recurrences') && hideRecField) {
      hideRecField.unmount();
      hideRecField = null;
    }

    if (hasEnabledMod(mods, 'priorites') && !defaultPrioField) {
      const currentPrio = cur.defaultPriority === 'critique' ? null : cur.defaultPriority;
      defaultPrioField = createField({
        name: 'default_priority',
        label: t.t('modal3.default_priority'),
        control: 'select',
        value: currentPrio ?? 'none',
        doc,
        options: PRIORITY_SELECT_CODES.map((p) => ({ value: p, label: t.t(`priority.${p}`) })),
        onChange: (v) => updateDraft({
          defaultPriority: String(v) === 'none' ? null : (String(v) as PriorityCode),
        }),
      });
      mountBeforeAnchor(p2, defaultPrioField, defaultStatusField.element);
    } else if (!hasEnabledMod(mods, 'priorites') && defaultPrioField) {
      defaultPrioField.unmount();
      defaultPrioField = null;
    }

    if (hasEnabledMod(mods, 'durees') && !defaultDurField) {
      defaultDurField = createField({
        name: 'default_duration',
        label: t.t('modal3.default_duration'),
        control: 'number',
        value: cur.defaultDurationMinutes,
        min: 5,
        max: 1440,
        doc,
        onChange: (v) => updateDraft({ defaultDurationMinutes: clampInt(String(v), 5, 1440, 30) }),
      });
      mountBeforeAnchor(p2, defaultDurField, maxMediaField.element);
    } else if (!hasEnabledMod(mods, 'durees') && defaultDurField) {
      defaultDurField.unmount();
      defaultDurField = null;
    }
  };
  refreshConditionalFields();
  mountKitField(p2, fields, {
    name: 'max_media_mb', label: t.t('modal3.max_media_mb'), control: 'number', value: draft.maxMediaFileSizeMb,
    min: 1, max: 200, doc, onChange: (v) => updateDraft({ maxMediaFileSizeMb: clampInt(String(v), 1, 200, 10) }),
  });
  mountKitField(p2, fields, {
    name: 'day_start', label: t.t('modal3.day_start'), control: 'time', value: draft.dayStartHour,
    doc, onChange: (v) => updateDraft({ dayStartHour: String(v) || '08:00' }),
  });
  mountKitField(p2, fields, {
    name: 'day_end', label: t.t('modal3.day_end'), control: 'time', value: draft.dayEndHour,
    doc, onChange: (v) => updateDraft({ dayEndHour: String(v) || '20:00' }),
  });
  mountKitField(p2, fields, {
    name: 'slot_step', label: t.t('modal3.slot_step'), control: 'select', value: String(draft.slotStepMinutes), doc,
    options: [{ value: '15', label: '15 min' }, { value: '30', label: '30 min' }, { value: '60', label: '60 min' }],
    onChange: (v) => updateDraft({ slotStepMinutes: clampInt(String(v), 15, 60, 30) }),
  });

  const rem = defaultReminder(draft.defaultReminder);
  const remSec = mkEl(doc, 'section', 'cami-config-block');
  remSec.setAttribute('data-carnet-default-reminder', 'true');
  remSec.appendChild(mkEl(doc, 'h4', 'cami-config-block-title', t.t('modal3.default_reminder_title')));
  const patchRem = (next: Partial<CarnetDefaultReminderConfig>): void => {
    updateDraft({ defaultReminder: { ...defaultReminder(getDraft().defaultReminder), ...next } });
  };
  mountKitField(remSec, fields, {
    name: 'default_reminder_enabled', label: t.t('modal3.default_reminder_enable'), control: 'switch',
    value: rem.enabled, doc, onChange: (v) => patchRem({ enabled: Boolean(v) }),
  });
  const remRow = mkEl(doc, 'div', 'cami-config-inline-form');
  mountKitField(remRow, fields, {
    name: 'default_reminder_value', label: t.t('modal3.default_reminder_value'), control: 'number',
    value: rem.value, min: 0, max: 999, doc, onChange: (v) => patchRem({ value: clampInt(String(v), 0, 999, 15) }),
  });
  mountKitField(remRow, fields, {
    name: 'default_reminder_unit', label: t.t('modal3.default_reminder_unit'), control: 'select',
    value: rem.unit, doc, options: REMINDER_UNITS.map((u) => ({ value: u, label: t.t(`editor.reminder_unit_${u}`) })),
    onChange: (v) => patchRem({ unit: String(v) as ReminderRelativeUnit }),
  });
  mountKitField(remRow, fields, {
    name: 'default_reminder_anchor', label: t.t('modal3.default_reminder_anchor'), control: 'select',
    value: rem.anchor, doc, options: REMINDER_ANCHORS.map((a) => ({ value: a, label: t.t(`editor.reminder_anchor_${a}`) })),
    onChange: (v) => patchRem({ anchor: String(v) as ReminderAnchor }),
  });
  remSec.appendChild(remRow);
  p2.appendChild(remSec);

  const bizSec = createCarnetBusinessDaysSection({ doc, t, getDraft, updateDraft });
  p2.appendChild(bizSec.element);

  const cfSec = mkEl(doc, 'section', 'cami-config-block');
  cfSec.setAttribute('data-carnet-custom-fields', 'true');
  cfSec.appendChild(mkEl(doc, 'h4', 'cami-config-block-title', t.t('modal3.custom_fields_title')));
  const cfList = mkEl(doc, 'ul', 'cami-config-items-list');
  cfList.setAttribute('data-custom-fields-list', 'true');
  const renderFields = (): void => {
    for (const b of cfBtns.splice(0)) b.unmount();
    cfList.replaceChildren();
    const items = getDraft().customFields ?? [];
    if (items.length === 0) {
      cfList.appendChild(mkEl(doc, 'li', 'cami-config-hint', t.t('modal3.custom_fields_empty')));
      return;
    }
    for (const fd of items) {
      const li = mkEl(doc, 'li', 'cami-config-item-row');
      li.setAttribute('data-custom-field-id', fd.fieldId);
      const label = fd.customLabel || (fd.labelKey ? t.t(fd.labelKey) : fd.fieldId);
      const typeTxt = t.t(`fieldType.${fd.type}`);
      li.appendChild(mkEl(doc, 'span', undefined, label));
      li.appendChild(mkEl(doc, 'span', 'cami-config-item-meta', fd.required ? `${typeTxt} · *` : typeTxt));
      addKitButton(doc, li, cfBtns, {
        label: t.t('action.remove'), variant: 'neutral', ariaLabel: t.t('modal3.remove_item_aria', { label }),
        onClick: () => {
          updateDraft({ customFields: (getDraft().customFields ?? []).filter((x) => x.fieldId !== fd.fieldId) });
          renderFields();
          syncPrimaryDateField(true);
        },
      }, [['data-action', 'remove-custom-field'], ['data-remove-custom-field', fd.fieldId]]);
      cfList.appendChild(li);
    }
  };
  renderFields();
  cfSec.appendChild(cfList);

  const cfForm = mkEl(doc, 'div', 'cami-config-inline-form');
  const cfLbl = mountKitField(cfForm, fields, {
    name: 'new_custom_field_label', label: t.t('modal3.custom_field_label'),
    placeholder: t.t('modal3.custom_field_placeholder'), doc,
    onChange: () => cfLbl.setError(null), onInput: () => cfLbl.setError(null),
  });
  const cfType = mountKitField(cfForm, fields, {
    name: 'new_custom_field_type', label: t.t('modal3.custom_field_type'), control: 'select', value: 'text', doc,
    options: ALL_FIELD_TYPES.map((ft) => ({ value: ft, label: t.t(`fieldType.${ft}`) })),
  });
  const cfReq = mountKitField(cfForm, fields, {
    name: 'new_custom_field_required', label: t.t('modal3.custom_field_required'), control: 'checkbox', value: false, doc,
  });
  addKitButton(doc, cfForm, btns, {
    label: t.t('modal3.custom_field_add'), variant: 'neutral',
    onClick: () => {
      const raw = String(cfLbl.getValue()).trim();
      if (!raw) {
        cfLbl.setError(t.t('modal3.custom_field_error_empty'));
        return;
      }
      const existing = getDraft().customFields ?? [];
      if (existing.some((x) => (x.customLabel ?? '').trim().toLowerCase() === raw.toLowerCase())) {
        cfLbl.setError(t.t('modal3.custom_field_error_duplicate'));
        return;
      }
      const added: FieldDefinition = {
        fieldId: nextConfigId('cf'), type: String(cfType.getValue()) as FieldType, customLabel: raw,
        required: Boolean(cfReq.getValue()), showInList: true, filterable: true, sortable: true, order: existing.length,
      };
      updateDraft({ customFields: [...existing, added] });
      cfLbl.setValue('');
      cfReq.setValue(false);
      cfLbl.setError(null);
      renderFields();
      syncPrimaryDateField(true);
    },
  }, [['data-action', 'add-custom-field']]);
  cfSec.appendChild(cfForm);
  p2.appendChild(cfSec);

  // Onglet 3 : Impression, Exports & Métier
  const p3 = mkEl(doc, 'div');
  mountKitField(p3, fields, {
    name: 'print_paper', label: t.t('modal3.print_paper'), control: 'select', value: draft.printPaperFormat, doc,
    options: [{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }],
    onChange: (v) => updateDraft({ printPaperFormat: String(v) as 'A4' | 'Letter' }),
  });
  mountKitField(p3, fields, {
    name: 'print_orientation', label: t.t('modal3.print_orientation'), control: 'select', value: draft.printOrientation, doc,
    options: [{ value: 'portrait', label: t.t('modal3.print_portrait') }, { value: 'landscape', label: t.t('modal3.print_landscape') }],
    onChange: (v) => updateDraft({ printOrientation: String(v) as 'portrait' | 'landscape' }),
  });
  mountKitField(p3, fields, {
    name: 'print_margins', label: t.t('modal3.print_margins'), control: 'number', value: draft.printMarginsMm,
    min: 5, max: 40, doc, onChange: (v) => updateDraft({ printMarginsMm: clampInt(String(v), 5, 40, 12) }),
  });
  mountKitField(p3, fields, {
    name: 'spreadsheet_fmt', label: t.t('modal3.spreadsheet_format'), control: 'select', value: draft.defaultSpreadsheetFormat, doc,
    options: [{ value: 'xlsx', label: t.t('modal3.spreadsheet_xlsx') }, { value: 'csv', label: t.t('modal3.spreadsheet_csv') }],
    onChange: (v) => updateDraft({ defaultSpreadsheetFormat: String(v) as 'xlsx' | 'csv' }),
  });
  mountKitField(p3, fields, {
    name: 'currency_symbol', label: t.t('modal3.currency_symbol'), value: draft.currencySymbol,
    doc, onChange: (v) => updateDraft({ currencySymbol: String(v).trim() || '€' }),
  });
  mountKitField(p3, fields, {
    name: 'currency_pos', label: t.t('modal3.currency_position'), control: 'select', value: draft.currencyPosition, doc,
    options: [{ value: 'after', label: t.t('modal3.currency_after') }, { value: 'before', label: t.t('modal3.currency_before') }],
    onChange: (v) => updateDraft({ currencyPosition: String(v) as 'after' | 'before' }),
  });

  return {
    p1,
    p2,
    p3,
    nameField,
    refreshConditionalFields,
    dispose: () => {
      hideRecField?.unmount();
      hideRecField = null;
      defaultPrioField?.unmount();
      defaultPrioField = null;
      defaultDurField?.unmount();
      defaultDurField = null;
      for (const b of cfBtns.splice(0)) b.unmount();
      for (const b of btns.splice(0)) b.unmount();
      for (const f of fields.splice(0)) f.unmount();
      bizSec.dispose();
    },
  };
}
