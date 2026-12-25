/**
 * @file src/ui-kit/fieldRegistry.ts
 * @description Registre déclaratif unique des 19 types de champs (`FieldType`)
 *   implémentant `FieldRegistryContract<HTMLElement>` (<= 260 lignes, 0 multi-instructions).
 */

import type { JsonValue } from '../contracts/core.ts';
import type { FieldDefinition, FieldOptionItem, FieldType } from '../contracts/extensibility.ts';
import type { FieldRegistryContract, FieldRenderMode, FieldRendererDescriptor } from '../contracts/plugins.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n } from '../i18n/i18n.ts';
import { createField, type FieldController, type FieldSelectOption } from './field.ts';

export const ALL_FIELD_TYPES: readonly FieldType[] = [
  'text', 'long_text', 'number', 'money_cents', 'date', 'datetime', 'boolean',
  'select', 'multi_select', 'url', 'email', 'phone', 'address',
  'media', 'sensor_measure', 'relation', 'lookup', 'rollup', 'formula',
];

const EMPTY_CELL = '—';

function isEmptyVal(value: JsonValue | undefined): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

function resolveFieldLabel(field: FieldDefinition, i18nSvc: I18nContract): string {
  if (typeof field.customLabel === 'string' && field.customLabel.trim().length > 0) return field.customLabel;
  if (typeof field.labelKey === 'string' && field.labelKey.trim().length > 0) return i18nSvc.t(field.labelKey);
  return field.fieldId;
}

function resolveFieldHelp(field: FieldDefinition, i18nSvc: I18nContract): string | undefined {
  if (typeof field.customDescription === 'string' && field.customDescription.trim().length > 0) {
    return field.customDescription;
  }
  if (typeof field.descriptionKey === 'string' && field.descriptionKey.trim().length > 0) {
    return i18nSvc.t(field.descriptionKey);
  }
  return undefined;
}

function resolveOptLabel(opt: FieldOptionItem, i18nSvc: I18nContract): string {
  if (typeof opt.customLabel === 'string' && opt.customLabel.length > 0) return opt.customLabel;
  if (typeof opt.labelKey === 'string' && opt.labelKey.length > 0) return i18nSvc.t(opt.labelKey);
  return opt.id;
}

function resolveOptById(id: string, opts: readonly FieldOptionItem[] | undefined, i18nSvc: I18nContract): string {
  const hit = opts?.find((o) => o.id === id);
  return hit ? resolveOptLabel(hit, i18nSvc) : id;
}

function toNum(value: JsonValue | undefined): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function withUnit(text: string, unit?: string): string {
  if (text === EMPTY_CELL || text === '') return text;
  return unit && unit.trim().length > 0 ? `${text} ${unit.trim()}` : text;
}

function isAllowedHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function validateUrl(raw: string, ctrl: FieldController, i18nSvc: I18nContract): void {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    ctrl.setError(null);
    return;
  }
  if (!isAllowedHttpUrl(trimmed)) {
    ctrl.setError(i18nSvc.t('field.invalid_url'));
    return;
  }
  ctrl.setError(null);
}

function renderReadOnly(container: HTMLElement, field: FieldDefinition, text: string, i18nSvc: I18nContract): void {
  const doc = container.ownerDocument ?? document;
  const wrap = doc.createElement('div');
  wrap.className = 'cami-field cami-field--readonly';
  wrap.setAttribute('data-field-type', field.type);
  const labelEl = doc.createElement('span');
  labelEl.className = 'cami-field-label';
  labelEl.textContent = resolveFieldLabel(field, i18nSvc);
  const valEl = doc.createElement('div');
  valEl.className = 'cami-field-readonly-value';
  valEl.setAttribute('aria-readonly', 'true');
  valEl.setAttribute('data-readonly', 'true');
  valEl.textContent = text;
  wrap.appendChild(labelEl);
  wrap.appendChild(valEl);
  container.appendChild(wrap);
}

export function renderRead(
  container: HTMLElement,
  field: FieldDefinition,
  value: JsonValue | undefined,
  i18nSvc: I18nContract = i18n
): void {
  container.replaceChildren();
  const doc = container.ownerDocument ?? (typeof document !== 'undefined' ? document : undefined);
  if (!doc) return;
  if (isEmptyVal(value)) {
    const span = doc.createElement('span');
    span.className = 'cami-field-cell';
    span.setAttribute('data-field-type', field.type);
    span.textContent = EMPTY_CELL;
    container.appendChild(span);
    return;
  }
  if (field.type === 'url') {
    const raw = String(value).trim();
    if (isAllowedHttpUrl(raw)) {
      const a = doc.createElement('a');
      a.className = 'cami-field-cell';
      a.setAttribute('data-field-type', 'url');
      a.setAttribute('href', raw);
      a.setAttribute('rel', 'noopener noreferrer');
      a.setAttribute('target', '_blank');
      a.textContent = raw;
      container.appendChild(a);
      return;
    }
  }
  const span = doc.createElement('span');
  span.className = 'cami-field-cell';
  span.setAttribute('data-field-type', field.type);
  span.textContent = formatFieldValue(value, field, i18nSvc);
  container.appendChild(span);
}

export function renderEdit(
  container: HTMLElement,
  field: FieldDefinition,
  value: JsonValue | undefined,
  i18nSvc: I18nContract = i18n
): FieldController {
  container.replaceChildren();
  const doc = container.ownerDocument ?? (typeof document !== 'undefined' ? document : undefined);
  const label = resolveFieldLabel(field, i18nSvc);
  const helpText = resolveFieldHelp(field, i18nSvc);
  const required = Boolean(field.required);

  if (field.type === 'address') {
    const ctrl = createField({
      label,
      control: 'textarea',
      rows: 2,
      value: isEmptyVal(value) ? '' : String(value),
      helpText,
      required,
      doc,
    });
    ctrl.mount(container);
    return ctrl;
  }
  if (field.type === 'url' || field.type === 'email' || field.type === 'phone') {
    const isUrl = field.type === 'url';
    const formVal = isEmptyVal(value) ? '' : String(value);
    const ctrl = createField({
      label,
      control: 'text',
      value: formVal,
      helpText,
      required,
      doc,
      onInput: isUrl ? (v) => validateUrl(String(v), ctrl, i18nSvc) : undefined,
      onChange: isUrl ? (v) => validateUrl(String(v), ctrl, i18nSvc) : undefined,
    });
    const inputType = isUrl ? 'url' : field.type === 'email' ? 'email' : 'tel';
    ctrl.control.setAttribute('type', inputType);
    ctrl.control.setAttribute('inputmode', inputType);
    if (isUrl) validateUrl(formVal, ctrl, i18nSvc);
    ctrl.mount(container);
    return ctrl;
  }
  if (field.type === 'select' || field.type === 'multi_select') {
    const selectOptions: FieldSelectOption[] = (field.options ?? []).map((o) => ({
      value: o.id,
      label: resolveOptLabel(o, i18nSvc),
    }));
    const selectedValues = Array.isArray(value)
      ? value.map((item) => String(item))
      : isEmptyVal(value)
        ? []
        : [String(value)];
    const ctrl = createField({
      label,
      control: 'select',
      value: selectedValues[0] ?? '',
      options: selectOptions,
      helpText,
      required,
      doc,
    });
    if (field.type === 'multi_select') {
      const sel = ctrl.control as HTMLSelectElement;
      sel.multiple = true;
      sel.setAttribute('multiple', '');
      const selectedSet = new Set<string>(selectedValues);
      for (const child of Array.from(sel.childNodes)) {
        if (child.nodeType === 1) {
          const opt = child as HTMLOptionElement;
          const optVal = opt.getAttribute('value') ?? opt.value;
          const isMatch = selectedSet.has(optVal);
          opt.selected = isMatch;
          if (isMatch) opt.setAttribute('selected', '');
          else opt.removeAttribute('selected');
        }
      }
    }
    ctrl.mount(container);
    return ctrl;
  }
  if (field.type === 'boolean') {
    const ctrl = createField({ label, control: 'switch', value: Boolean(value), helpText, required, doc });
    ctrl.mount(container);
    return ctrl;
  }
  if (field.type === 'number') {
    const num = toNum(value);
    const ctrl = createField({
      label,
      control: 'number',
      value: num === null ? '' : String(num),
      helpText,
      required,
      doc,
    });
    ctrl.mount(container);
    return ctrl;
  }
  if (field.type === 'date') {
    const str = isEmptyVal(value) ? '' : String(value).slice(0, 10);
    const ctrl = createField({ label, control: 'date', value: str, helpText, required, doc });
    ctrl.mount(container);
    return ctrl;
  }
  if (field.type === 'datetime') {
    const str = isEmptyVal(value) ? '' : String(value);
    const ctrl = createField({ label, control: 'text', value: str, helpText, required, doc });
    (ctrl.control as HTMLInputElement).type = 'datetime-local';
    ctrl.control.setAttribute('type', 'datetime-local');
    ctrl.mount(container);
    return ctrl;
  }
  if (field.type === 'money_cents') {
    const cents = toNum(value);
    const euros = cents === null ? '' : (Math.round(cents) / 100).toFixed(2);
    const ctrl = createField({
      label,
      control: 'number',
      step: '0.01',
      value: isEmptyVal(value) ? '' : euros,
      helpText,
      required,
      doc,
    });
    ctrl.mount(container);
    return ctrl;
  }
  const formValue = isEmptyVal(value)
    ? ''
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);
  const ctrl = createField({
    label,
    control: field.type === 'long_text' ? 'textarea' : 'text',
    value: formValue,
    helpText,
    required,
    doc,
  });
  ctrl.mount(container);
  return ctrl;
}

export function createFieldRegistry(): FieldRegistryContract<HTMLElement> {
  const descriptors = new Map<FieldType, FieldRendererDescriptor<HTMLElement>>();
  return {
    register: (desc) => descriptors.set(desc.fieldType, desc),
    get: (ft) => descriptors.get(ft),
    listAll: () => Array.from(descriptors.values()),
    has: (ft) => descriptors.has(ft),
  };
}

function formatFieldValue(v: JsonValue | undefined, f: FieldDefinition, i18nSvc: I18nContract): string {
  const t = f.type;
  if (t === 'boolean') return v ? i18nSvc.t('field.yes') : i18nSvc.t('field.no');
  if (t === 'number') {
    const n = toNum(v);
    return withUnit(n !== null ? i18nSvc.formatNumber(n) || String(n) : String(v ?? ''), f.unit);
  }
  if (t === 'money_cents') {
    const c = toNum(v);
    return c !== null ? i18nSvc.formatCurrencyCents(Math.round(c)) || String(c) : String(v ?? '');
  }
  if (t === 'date' || t === 'datetime') {
    if (typeof v !== 'string' && typeof v !== 'number') return String(v ?? '');
    return t === 'date'
      ? i18nSvc.formatDate(v) || String(v)
      : i18nSvc.formatDate(v, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) || String(v);
  }
  if (t === 'select') return resolveOptById(String(v ?? ''), f.options, i18nSvc);
  if (t === 'multi_select') {
    return Array.isArray(v) ? v.map((item) => resolveOptById(String(item), f.options, i18nSvc)).join(', ') : resolveOptById(String(v ?? ''), f.options, i18nSvc);
  }
  if (t === 'media') {
    if (Array.isArray(v)) return `${v.length} ${i18nSvc.t('field.media_unit')}`;
    const o = v && typeof v === 'object' ? (v as Record<string, JsonValue>) : null;
    return String(o?.name ?? o?.title ?? o?.mediaKind ?? v ?? i18nSvc.t('field.media_single'));
  }
  if (t === 'sensor_measure') {
    const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, JsonValue>) : null;
    const n = toNum(o ? o.value : v);
    const u = o && typeof o.unit === 'string' ? o.unit : f.unit;
    return withUnit(n !== null ? i18nSvc.formatNumber(n) || String(n) : String(o?.value ?? v ?? ''), u);
  }
  if (t === 'relation') {
    if (Array.isArray(v)) return `${v.length} ${i18nSvc.t('field.linked_unit')}`;
    const o = v && typeof v === 'object' ? (v as Record<string, JsonValue>) : null;
    return String(o?.title ?? o?.label ?? o?.id ?? v ?? EMPTY_CELL);
  }
  if (t === 'lookup' || t === 'formula') {
    if (typeof v === 'boolean') return v ? i18nSvc.t('field.yes') : i18nSvc.t('field.no');
    return withUnit(typeof v === 'number' ? i18nSvc.formatNumber(v) || String(v) : String(v ?? ''), f.unit);
  }
  if (t === 'rollup') {
    const n = toNum(v);
    if (n !== null && f.rollupConfig?.aggregation === 'sum_cents') {
      return i18nSvc.formatCurrencyCents(Math.round(n)) || String(n);
    }
    return withUnit(n !== null ? i18nSvc.formatNumber(n) || String(n) : String(v ?? ''), f.unit);
  }
  return withUnit(String(v ?? ''), f.unit);
}

function makeDescriptor(
  fieldType: FieldType,
  i18nSvc: I18nContract,
  opts: {
    readonly supportsSorting?: boolean;
    readonly supportsFiltering?: boolean;
    readonly isComputedReadOnly?: boolean;
  }
): FieldRendererDescriptor<HTMLElement> {
  const formatDisplayValue = (value: JsonValue | undefined, field: FieldDefinition): string =>
    isEmptyVal(value) ? EMPTY_CELL : formatFieldValue(value, field, i18nSvc);

  return {
    fieldType,
    labelKey: `fieldType.${fieldType}`,
    supportsSorting: opts.supportsSorting ?? true,
    supportsFiltering: opts.supportsFiltering ?? true,
    formatDisplayValue,
    render(container: HTMLElement, field: FieldDefinition, value: JsonValue | undefined, mode: FieldRenderMode): void {
      container.replaceChildren();
      const doc = container.ownerDocument ?? (typeof document !== 'undefined' ? document : undefined);
      if (mode === 'cell' || mode === 'badge') {
        if (mode === 'cell' && field.type === 'url' && !isEmptyVal(value)) {
          renderRead(container, field, value, i18nSvc);
          return;
        }
        const span = (doc ?? document).createElement('span');
        span.className = mode === 'badge' ? 'cami-badge cami-badge--field' : 'cami-field-cell';
        span.setAttribute('data-field-type', field.type);
        span.textContent = formatDisplayValue(value, field);
        container.appendChild(span);
        return;
      }
      if (opts.isComputedReadOnly && mode === 'form') {
        renderReadOnly(container, field, isEmptyVal(value) ? '' : formatDisplayValue(value, field), i18nSvc);
        return;
      }
      renderEdit(container, field, value, i18nSvc);
    },
  };
}

export function createDefaultFieldRegistry(i18nSvc: I18nContract = i18n): FieldRegistryContract<HTMLElement> {
  const registry = createFieldRegistry();
  const configs: Array<[FieldType, { readonly sort?: boolean; readonly filter?: boolean; readonly ro?: boolean }]> = [
    ['text', {}],
    ['long_text', { sort: false }],
    ['number', {}],
    ['money_cents', {}],
    ['date', {}],
    ['datetime', {}],
    ['boolean', {}],
    ['select', {}],
    ['multi_select', { sort: false }],
    ['url', {}],
    ['email', {}],
    ['phone', {}],
    ['address', { sort: false }],
    ['media', { sort: false, filter: false }],
    ['sensor_measure', {}],
    ['relation', { sort: false }],
    ['lookup', { ro: true }],
    ['rollup', { ro: true }],
    ['formula', { ro: true }],
  ];

  for (const [ft, cfg] of configs) {
    registry.register(makeDescriptor(ft, i18nSvc, {
      supportsSorting: cfg.sort ?? true,
      supportsFiltering: cfg.filter ?? true,
      isComputedReadOnly: cfg.ro,
    }));
  }
  return registry;
}
