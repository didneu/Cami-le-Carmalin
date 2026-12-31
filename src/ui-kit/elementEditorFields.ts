/**
 * @file src/ui-kit/elementEditorFields.ts
 * @description Construction du bloc essentiel de la modale d'édition d'élément
 *   (mode édition et mode Lecture seule strict, Zéro Trace briques inactives).
 */

import type { PriorityCode, SystemStatusCode, TimeMode } from '../contracts/core.ts';
import { i18n } from '../i18n/i18n.ts';
import { mkEl } from './domUtils.ts';
import {
  createReadOnlyRow,
  decodeCompositeOption,
  mountBoundField,
  parseOptionalMinutes,
  readCoreFacetString,
  writeCoreFacetString,
  type ElementEditorDraft,
  type ElementEditorPriorityOption,
  type ElementEditorStatusOption,
} from './elementEditorTypes.ts';
import type { FieldController } from './field.ts';

export interface EssentialFieldsContext {
  readonly doc: Document;
  readonly grid: HTMLDivElement;
  readonly draft: ElementEditorDraft;
  readonly readOnly: boolean;
  readonly hasPriorites: boolean;
  readonly hasDurees: boolean;
  readonly statusOptions: readonly ElementEditorStatusOption[];
  readonly priorityOptions: readonly ElementEditorPriorityOption[];
  readonly cleanups: Array<() => void>;
  readonly onTimeModeChange: () => void;
  readonly onCapacityChange: () => void;
  readonly onDatesChange?: () => void;
  readonly onMutate?: () => void;
}

export interface EssentialFieldRefs {
  readonly titleField: FieldController | null;
  readonly endField: FieldController | null;
  readonly plannedField: FieldController | null;
  readonly actualField: FieldController | null;
}

function encodeOpt(code: string | null, customId?: string): string {
  const base = code ?? '';
  return customId ? `${base}::${customId}` : base;
}

export function renderEssentialReadOnly(ctx: EssentialFieldsContext): void {
  const { doc, grid, draft, hasPriorites, hasDurees } = ctx;
  const statusLabel = ctx.statusOptions.find(
    (o) => o.code === draft.statusCode && (o.customId ?? null) === (draft.customStatusId ?? null)
  )?.label ?? i18n.t(`status.${draft.statusCode}`);
  const prioLabel = ctx.priorityOptions.find(
    (o) => (o.code ?? null) === (draft.priorityCode ?? null) && (o.customId ?? null) === (draft.customPriorityId ?? null)
  )?.label ?? (draft.priorityCode ? i18n.t(`priority.${draft.priorityCode}`) : i18n.t('editor.priority_none'));

  const rows: Array<[string, string, string?]> = [
    [i18n.t('editor.field_title'), draft.title, 'cami-editor-span-full'],
    [i18n.t('editor.field_description'), readCoreFacetString(draft, 'description'), 'cami-editor-span-full'],
    [i18n.t('editor.field_status'), statusLabel],
  ];
  if (hasPriorites) {
    rows.push([i18n.t('editor.field_priority'), prioLabel]);
  }
  rows.push(
    [i18n.t('editor.field_time_mode'), i18n.t(`editor.time_mode_${draft.timeMode}`)],
    [i18n.t('editor.field_due_local'), draft.dueLocal ?? ''],
    [i18n.t('editor.field_start_local'), draft.startLocal ?? ''],
    [i18n.t('editor.field_end_local'), draft.endLocal ?? '']
  );
  for (const [label, val, cls] of rows) {
    grid.appendChild(createReadOnlyRow(doc, label, val, cls));
  }
  if (hasDurees) {
    const durRow = mkEl(doc, 'div', 'cami-editor-duration-row');
    durRow.appendChild(
      createReadOnlyRow(
        doc,
        i18n.t('editor.field_planned_minutes'),
        draft.plannedMinutes != null ? String(draft.plannedMinutes) : ''
      )
    );
    durRow.appendChild(
      createReadOnlyRow(
        doc,
        i18n.t('editor.field_actual_minutes'),
        draft.actualMinutes != null ? String(draft.actualMinutes) : ''
      )
    );
    grid.appendChild(durRow);
  }
}

export function renderEssentialEditable(ctx: EssentialFieldsContext): EssentialFieldRefs {
  const { doc, grid, draft, hasPriorites, hasDurees, cleanups } = ctx;
  const dateInputType = (): string => (draft.timeMode === 'date_only' ? 'date' : 'datetime-local');
  let startCtrl: FieldController | null = null;
  let endField: FieldController | null = null;
  let plannedField: FieldController | null = null;
  let actualField: FieldController | null = null;

  const titleField = mountBoundField(doc, grid, cleanups, {
    label: i18n.t('editor.field_title'),
    control: 'text',
    value: draft.title,
    required: true,
    placeholder: i18n.t('editor.field_title_placeholder'),
    testField: 'title',
    className: 'cami-editor-span-full cami-editor-field-compact',
    onValue: (val) => {
      draft.title = val;
      titleField.setError(null);
      ctx.onMutate?.();
    },
  });
  mountBoundField(doc, grid, cleanups, {
    label: i18n.t('editor.field_description'),
    control: 'textarea',
    rows: 2,
    value: readCoreFacetString(draft, 'description'),
    placeholder: i18n.t('editor.field_description_placeholder'),
    testField: 'description',
    className: 'cami-editor-span-full cami-editor-field-compact',
    onValue: (val) => {
      writeCoreFacetString(draft, 'description', val);
      ctx.onMutate?.();
    },
  });
  mountBoundField(doc, grid, cleanups, {
    label: i18n.t('editor.field_status'),
    control: 'select',
    value: encodeOpt(draft.statusCode, draft.customStatusId ?? undefined),
    testField: 'statusCode',
    className: 'cami-editor-field-compact',
    options: ctx.statusOptions.map((o) => ({ value: encodeOpt(o.code, o.customId), label: o.label })),
    onValue: (val) => {
      const parsed = decodeCompositeOption(val);
      draft.statusCode = parsed.code as SystemStatusCode;
      draft.customStatusId = parsed.customId;
      ctx.onMutate?.();
    },
  });
  if (hasPriorites) {
    mountBoundField(doc, grid, cleanups, {
      label: i18n.t('editor.field_priority'),
      control: 'select',
      value: encodeOpt(draft.priorityCode, draft.customPriorityId ?? undefined),
      testField: 'priorityCode',
      className: 'cami-editor-field-compact',
      options: ctx.priorityOptions.map((o) => ({
        value: encodeOpt(o.code, o.customId),
        label: o.label,
      })),
      onValue: (val) => {
        const parsed = decodeCompositeOption(val);
        draft.priorityCode = parsed.code ? (parsed.code as PriorityCode) : null;
        draft.customPriorityId = parsed.customId;
        ctx.onMutate?.();
      },
    });
  }
  mountBoundField(doc, grid, cleanups, {
    label: i18n.t('editor.field_time_mode'),
    control: 'select',
    value: draft.timeMode,
    testField: 'timeMode',
    className: 'cami-editor-field-compact',
    options: (['none', 'date_only', 'floating', 'zoned'] as const).map((m) => ({
      value: m,
      label: i18n.t(`editor.time_mode_${m}`),
    })),
    onValue: (val) => {
      draft.timeMode = val as TimeMode;
      const nextType = dateInputType();
      if (draft.timeMode === 'date_only') {
        if (draft.startLocal && draft.startLocal.length > 10) {
          draft.startLocal = draft.startLocal.slice(0, 10);
        }
        if (draft.endLocal && draft.endLocal.length > 10) {
          draft.endLocal = draft.endLocal.slice(0, 10);
        }
      }
      startCtrl?.control.setAttribute('type', nextType);
      endField?.control.setAttribute('type', nextType);
      if (draft.timeMode === 'date_only') {
        startCtrl?.setValue(draft.startLocal ?? '');
        endField?.setValue(draft.endLocal ?? '');
      }
      ctx.onTimeModeChange();
      ctx.onCapacityChange();
      ctx.onMutate?.();
    },
  });
  mountBoundField(doc, grid, cleanups, {
    label: i18n.t('editor.field_due_local'),
    control: 'text',
    inputType: 'date',
    value: draft.dueLocal ?? '',
    testField: 'dueLocal',
    className: 'cami-editor-field-compact',
    onValue: (val) => {
      draft.dueLocal = val.trim() || null;
      ctx.onCapacityChange();
      ctx.onMutate?.();
    },
  });
  startCtrl = mountBoundField(doc, grid, cleanups, {
    label: i18n.t('editor.field_start_local'),
    control: 'text',
    inputType: dateInputType(),
    value: draft.startLocal ?? '',
    testField: 'startLocal',
    className: 'cami-editor-field-compact',
    onValue: (val) => {
      draft.startLocal = val.trim() || null;
      endField?.setError(null);
      ctx.onCapacityChange();
      ctx.onMutate?.();
    },
  });
  endField = mountBoundField(doc, grid, cleanups, {
    label: i18n.t('editor.field_end_local'),
    control: 'text',
    inputType: dateInputType(),
    value: draft.endLocal ?? '',
    testField: 'endLocal',
    className: 'cami-editor-field-compact',
    onValue: (val) => {
      draft.endLocal = val.trim() || null;
      endField?.setError(null);
      ctx.onDatesChange?.();
      ctx.onMutate?.();
    },
  });
  if (hasDurees) {
    const durRow = mkEl(doc, 'div', 'cami-editor-duration-row');
    plannedField = mountBoundField(doc, durRow, cleanups, {
      label: i18n.t('editor.field_planned_minutes'),
      control: 'number',
      value: draft.plannedMinutes ?? '',
      testField: 'plannedMinutes',
      className: 'cami-editor-field-compact',
      onValue: (val) => {
        draft.plannedMinutes = parseOptionalMinutes(val);
        plannedField?.setError(null);
        ctx.onMutate?.();
      },
    });
    actualField = mountBoundField(doc, durRow, cleanups, {
      label: i18n.t('editor.field_actual_minutes'),
      control: 'number',
      value: draft.actualMinutes ?? '',
      testField: 'actualMinutes',
      className: 'cami-editor-field-compact',
      onValue: (val) => {
        draft.actualMinutes = parseOptionalMinutes(val);
        actualField?.setError(null);
        ctx.onMutate?.();
      },
    });
    grid.appendChild(durRow);
  }
  return { titleField, endField, plannedField, actualField };
}
