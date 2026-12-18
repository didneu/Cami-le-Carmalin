/**
 * @file src/ui-kit/fieldRegistry.ts
 * @description Registre déclaratif unique des 15 types de champs (`FieldType`)
 *   implémentant `FieldRegistryContract<HTMLElement>` (<= 340 lignes).
 */

import type { JsonValue } from '../contracts/core.ts';
import type { FieldDefinition, FieldOptionItem, FieldType } from '../contracts/extensibility.ts';
import type { FieldRegistryContract, FieldRenderMode, FieldRendererDescriptor } from '../contracts/plugins.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n } from '../i18n/i18n.ts';
import { createField, type FieldControlKind, type FieldSelectOption } from './field.ts';

export const ALL_FIELD_TYPES: readonly FieldType[] = [
  'text', 'long_text', 'number', 'money_cents', 'date', 'datetime', 'boolean',
  'select', 'multi_select', 'media', 'sensor_measure', 'relation', 'lookup', 'rollup', 'formula',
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
  if (typeof field.customDescription === 'string' && field.customDescription.trim().length > 0) return field.customDescription;
  if (typeof field.descriptionKey === 'string' && field.descriptionKey.trim().length > 0) return i18nSvc.t(field.descriptionKey);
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

export function createFieldRegistry(): FieldRegistryContract<HTMLElement> {
  const descriptors = new Map<FieldType, FieldRendererDescriptor<HTMLElement>>();
  return {
    register(descriptor: FieldRendererDescriptor<HTMLElement>): void {
      descriptors.set(descriptor.fieldType, descriptor);
    },
    get(fieldType: FieldType): FieldRendererDescriptor<HTMLElement> | undefined {
      return descriptors.get(fieldType);
    },
    listAll(): readonly FieldRendererDescriptor<HTMLElement>[] {
      return Array.from(descriptors.values());
    },
    has(fieldType: FieldType): boolean {
      return descriptors.has(fieldType);
    },
  };
}

function makeDescriptor(
  fieldType: FieldType,
  i18nSvc: I18nContract,
  formatFn: (value: JsonValue | undefined, field: FieldDefinition) => string,
  opts: {
    readonly supportsSorting?: boolean;
    readonly supportsFiltering?: boolean;
    readonly formControl?: FieldControlKind;
    readonly isComputedReadOnly?: boolean;
  }
): FieldRendererDescriptor<HTMLElement> {
  const formatDisplayValue = (value: JsonValue | undefined, field: FieldDefinition): string =>
    isEmptyVal(value) ? EMPTY_CELL : formatFn(value, field);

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

      const label = resolveFieldLabel(field, i18nSvc);
      const helpText = mode === 'form' ? resolveFieldHelp(field, i18nSvc) : undefined;
      const required = mode === 'form' ? Boolean(field.required) : false;

      if (fieldType === 'select') {
        const selectOptions: FieldSelectOption[] = (field.options ?? []).map((o) => ({
          value: o.id,
          label: resolveOptLabel(o, i18nSvc),
        }));
        createField({
          label, control: 'select', value: isEmptyVal(value) ? '' : String(value),
          options: selectOptions, helpText, required, doc,
        }).mount(container);
        return;
      }

      if (fieldType === 'boolean') {
        createField({
          label, control: mode === 'filter' ? 'checkbox' : 'switch', value: Boolean(value),
          helpText, required, doc,
        }).mount(container);
        return;
      }

      if (fieldType === 'money_cents') {
        const cents = toNum(value);
        const euros = cents === null ? '' : (Math.round(cents) / 100).toFixed(2);
        createField({
          label, control: 'number', step: '0.01', value: isEmptyVal(value) ? '' : euros,
          helpText, required, doc,
        }).mount(container);
        return;
      }

      const formValue = isEmptyVal(value)
        ? ''
        : typeof value === 'object' ? formatDisplayValue(value, field) : String(value);

      createField({
        label, control: opts.formControl ?? 'text', value: formValue, helpText, required, doc,
      }).mount(container);
    },
  };
}

export function createDefaultFieldRegistry(i18nSvc: I18nContract = i18n): FieldRegistryContract<HTMLElement> {
  const registry = createFieldRegistry();
  const list: FieldRendererDescriptor<HTMLElement>[] = [
    makeDescriptor('text', i18nSvc, (v, f) => withUnit(String(v), f.unit), { formControl: 'text' }),
    makeDescriptor('long_text', i18nSvc, (v) => String(v), { formControl: 'textarea', supportsSorting: false }),
    makeDescriptor('number', i18nSvc, (v, f) => {
      const n = toNum(v);
      return n === null ? String(v) : withUnit(i18nSvc.formatNumber(n) || String(n), f.unit);
    }, { formControl: 'number' }),
    makeDescriptor('money_cents', i18nSvc, (v) => {
      const c = toNum(v);
      return c === null ? String(v) : i18nSvc.formatCurrencyCents(Math.round(c)) || String(c);
    }, { formControl: 'number' }),
    makeDescriptor('date', i18nSvc, (v) =>
      typeof v === 'string' || typeof v === 'number' ? i18nSvc.formatDate(v) || String(v) : String(v),
    { formControl: 'date' }),
    makeDescriptor('datetime', i18nSvc, (v) =>
      typeof v === 'string' || typeof v === 'number'
        ? i18nSvc.formatDate(v, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) || String(v)
        : String(v),
    { formControl: 'text' }),
    makeDescriptor('boolean', i18nSvc, (v) => (Boolean(v) ? i18nSvc.t('field.yes') : i18nSvc.t('field.no')), { formControl: 'switch' }),
    makeDescriptor('select', i18nSvc, (v, f) => resolveOptById(String(v), f.options, i18nSvc), { formControl: 'select' }),
    makeDescriptor('multi_select', i18nSvc, (v, f) =>
      Array.isArray(v)
        ? v.map((item) => resolveOptById(String(item), f.options, i18nSvc)).join(', ')
        : resolveOptById(String(v), f.options, i18nSvc),
    { formControl: 'text', supportsSorting: false }),
    makeDescriptor('media', i18nSvc, (v) => {
      if (Array.isArray(v)) return `${v.length} ${i18nSvc.t('field.media_unit')}`;
      if (v && typeof v === 'object') {
        const o = v as Record<string, JsonValue>;
        return String(o.name ?? o.title ?? o.mediaKind ?? i18nSvc.t('field.media_single'));
      }
      return String(v);
    }, { formControl: 'text', supportsSorting: false, supportsFiltering: false }),
    makeDescriptor('sensor_measure', i18nSvc, (v, f) => {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const o = v as Record<string, JsonValue>;
        const n = toNum(o.value);
        const unit = typeof o.unit === 'string' ? o.unit : f.unit;
        const base = n !== null ? i18nSvc.formatNumber(n) || String(n) : String(o.value ?? '');
        return withUnit(base || EMPTY_CELL, unit);
      }
      const n = toNum(v);
      return withUnit(n !== null ? i18nSvc.formatNumber(n) || String(n) : String(v), f.unit);
    }, { formControl: 'number' }),
    makeDescriptor('relation', i18nSvc, (v) => {
      if (Array.isArray(v)) return `${v.length} ${i18nSvc.t('field.linked_unit')}`;
      if (v && typeof v === 'object') {
        const o = v as Record<string, JsonValue>;
        return String(o.title ?? o.label ?? o.id ?? EMPTY_CELL);
      }
      return String(v);
    }, { formControl: 'text', supportsSorting: false }),
    makeDescriptor('lookup', i18nSvc, (v, f) =>
      withUnit(typeof v === 'number' ? i18nSvc.formatNumber(v) || String(v) : String(v), f.unit),
    { isComputedReadOnly: true }),
    makeDescriptor('rollup', i18nSvc, (v, f) => {
      const n = toNum(v);
      if (n !== null && f.rollupConfig?.aggregation === 'sum_cents') {
        return i18nSvc.formatCurrencyCents(Math.round(n)) || String(n);
      }
      if (n !== null) return withUnit(i18nSvc.formatNumber(n) || String(n), f.unit);
      return withUnit(String(v), f.unit);
    }, { isComputedReadOnly: true }),
    makeDescriptor('formula', i18nSvc, (v, f) => {
      if (typeof v === 'boolean') return v ? i18nSvc.t('field.yes') : i18nSvc.t('field.no');
      if (typeof v === 'number') return withUnit(i18nSvc.formatNumber(v) || String(v), f.unit);
      return withUnit(String(v), f.unit);
    }, { isComputedReadOnly: true }),
  ];

  for (const descriptor of list) registry.register(descriptor);
  return registry;
}
