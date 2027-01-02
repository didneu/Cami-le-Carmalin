/**
 * @file src/ui-kit/elementEditorTypes.ts
 * @description Types partagés et helpers DOM purs de la modale d'édition d'élément
 *   (strict DAG `ui-kit`, scission préventive `<= 380` l. / `< 22 Ko`, 0 multi-instructions).
 */

import type {
  CarnetToneId,
  JsonObject,
  JsonValue,
  PriorityCode,
  ReminderRule,
  SystemStatusCode,
  TimeMode,
} from '../contracts/core.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { FieldRegistryContract } from '../contracts/plugins.ts';
import type { RecurrenceAnchorKey } from '../contracts/workerQueries.ts';
import { i18n } from '../i18n/i18n.ts';
import { createButton, type ButtonController } from './button.ts';
import { mkEl } from './domUtils.ts';
import { createField, type FieldController, type FieldProps } from './field.ts';

export interface ElementEditorStatusOption {
  readonly code: SystemStatusCode;
  readonly label: string;
  readonly customId?: string;
}

export interface ElementEditorPriorityOption {
  readonly code: PriorityCode | null;
  readonly label: string;
  readonly customId?: string;
}

export interface ElementParentCandidate {
  readonly id: string;
  readonly title: string;
  readonly isDescendant?: boolean;
}

export interface ElementCategoryOption {
  readonly id: string;
  readonly label: string;
  readonly toneId: CarnetToneId;
}

export type ElementLinkState = 'active' | 'trashed' | 'deleted';

export interface ElementLinkSummary {
  readonly linkId: string;
  readonly targetId: string;
  readonly label: string;
  readonly relationType?: string;
  readonly state: ElementLinkState;
}

export interface ElementEditorDraft {
  readonly id?: string;
  title: string;
  statusCode: SystemStatusCode;
  customStatusId?: string | null;
  priorityCode: PriorityCode | null;
  customPriorityId?: string | null;
  timeMode: TimeMode;
  startLocal: string | null;
  endLocal: string | null;
  startTz: string | null;
  endTz: string | null;
  dueLocal: string | null;
  reminders: ReminderRule[];
  parentId: string | null;
  plannedMinutes?: number | null;
  actualMinutes?: number | null;
  categoryIds?: string[];
  customFieldValues?: Record<string, JsonValue>;
  facets: Record<string, JsonObject>;
  readonly createdAtMs?: number;
  readonly updatedAtMs?: number;
}

export type ElementEditorBriqueMounter = (
  briqueKey: string,
  host: HTMLElement,
  draft: ElementEditorDraft,
  onPatch: (patch: Partial<ElementEditorDraft>) => void,
  subscribeDatesChange?: (listener: () => void) => () => void
) => (() => void) | void;

export interface EditorSectionsContext {
  readonly doc: Document;
  readonly idPrefix: string;
  readonly draft: ElementEditorDraft;
  readonly readOnly: boolean;
  readonly enabledModules: readonly string[];
  readonly carnetPrimaryDateField?: RecurrenceAnchorKey;
  readonly parentCandidates: readonly ElementParentCandidate[];
  readonly descendantIds: ReadonlySet<string>;
  readonly categoryOptions: readonly ElementCategoryOption[];
  readonly categoryInstanceLabels?: Readonly<Record<string, string>>;
  readonly customFields: readonly FieldDefinition[];
  readonly fieldRegistry?: FieldRegistryContract<HTMLElement>;
  readonly links: readonly ElementLinkSummary[];
  readonly onMountBriqueSection?: ElementEditorBriqueMounter;
  readonly onFormatRecurrenceSummary?: (draft: ElementEditorDraft) => string | null;
  readonly subscribeDatesChange?: (listener: () => void) => () => void;
  readonly onDatesChange?: () => void;
  readonly onOpenLinkedRecord?: (recordId: string) => void;
  readonly onPatch: (patch: Partial<ElementEditorDraft>) => void;
  readonly onMutate: () => void;
}

export const TERMINAL_LOCKED_STATUSES: ReadonlySet<SystemStatusCode> = new Set<SystemStatusCode>([
  'termine',
  'supprime',
  'archivable',
]);

export interface BoundFieldOptions extends Omit<FieldProps, 'doc' | 'onInput' | 'onChange'> {
  readonly inputType?: string;
  readonly testField?: string;
  readonly onValue: (value: string) => void;
}

export function hasEditorModule(enabledModules: readonly string[], key: string): boolean {
  return enabledModules.some((mod) => mod === key || mod.startsWith(`${key}:`));
}

export function listEditorModuleInstances(
  enabledModules: readonly string[],
  briqueId: string
): string[] {
  return enabledModules.filter((mod) => mod === briqueId || mod.startsWith(`${briqueId}:`));
}

export function hasDraftActiveRecurrence(draft: ElementEditorDraft): boolean {
  const raw = draft.facets?.recurrences;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  if (raw.enabled === false || raw.isException === true) return false;
  const unit = typeof raw.unit === 'string' ? raw.unit.trim().toLowerCase() : '';
  if (unit.length > 0 && unit !== 'aucune' && unit !== 'none') return true;
  const rule = raw.rule;
  if (rule && typeof rule === 'object' && !Array.isArray(rule)) {
    const rObj = rule as Record<string, unknown>;
    const freq = typeof rObj.frequency === 'string'
      ? rObj.frequency.trim().toLowerCase()
      : (typeof rObj.unit === 'string' ? rObj.unit.trim().toLowerCase() : '');
    return freq.length > 0 && freq !== 'aucune' && freq !== 'none';
  }
  return false;
}

export function resolveDraftPrimaryDateIso(
  draft: ElementEditorDraft,
  anchor: RecurrenceAnchorKey = 'start'
): string | null {
  if (anchor.startsWith('custom:')) {
    const fieldId = anchor.slice(7).trim();
    if (!fieldId) return null;
    const live = draft.customFieldValues?.[fieldId];
    if (typeof live === 'string' && live.trim().length > 0) return live.trim();
    const customObj = draft.facets?.custom;
    if (customObj && typeof customObj === 'object' && !Array.isArray(customObj)) {
      const val = customObj[fieldId];
      if (typeof val === 'string' && val.trim().length > 0) return val.trim();
    }
    return null;
  }
  if (anchor === 'due') return draft.dueLocal?.trim() || null;
  if (anchor === 'end') return draft.endLocal?.trim() || null;
  return draft.startLocal?.trim() || null;
}

export function readDraftCategoryIdsForKey(
  draft: ElementEditorDraft,
  facetKey: string,
  allowLegacyDraftFallback: boolean
): string[] {
  const entry = draft.facets?.[facetKey];
  if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
    const raw = Array.isArray(entry.categoryIds)
      ? entry.categoryIds
      : (Array.isArray(entry.ids) ? entry.ids : null);
    if (raw) {
      return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    }
  }
  if (allowLegacyDraftFallback && Array.isArray(draft.categoryIds)) {
    return draft.categoryIds.filter((v) => typeof v === 'string' && v.trim().length > 0);
  }
  return [];
}

export function cloneEditorDraft(source: ElementEditorDraft): ElementEditorDraft {
  try {
    return structuredClone(source);
  } catch {
    return JSON.parse(JSON.stringify(source)) as ElementEditorDraft;
  }
}

/** Fusionne `customFieldValues` dans `facets.custom` pour le calcul de l'ancre et des résumés. */
export function toDraftAnchorSummaryRecord(draft: ElementEditorDraft): ElementEditorDraft {
  if (!draft.customFieldValues || Object.keys(draft.customFieldValues).length === 0) {
    return draft;
  }
  const existingCustom =
    draft.facets.custom && typeof draft.facets.custom === 'object' ? draft.facets.custom : {};
  return {
    ...draft,
    facets: {
      ...draft.facets,
      custom: {
        ...existingCustom,
        ...draft.customFieldValues,
      } as JsonObject,
    },
  };
}

export function readCoreFacetString(
  draft: ElementEditorDraft,
  key: 'description' | 'notes'
): string {
  const core = draft.facets.core;
  if (!core || typeof core !== 'object') return '';
  const raw = core[key];
  return typeof raw === 'string' ? raw : '';
}

export function writeCoreFacetString(
  draft: ElementEditorDraft,
  key: 'description' | 'notes',
  value: string
): void {
  const core: JsonObject = draft.facets.core && typeof draft.facets.core === 'object'
    ? { ...draft.facets.core }
    : {};
  core[key] = value;
  draft.facets = {
    ...draft.facets,
    core,
  };
}

export function createReadOnlyRow(
  doc: Document,
  label: string,
  value: string,
  extraClass?: string
): HTMLDivElement {
  const wrap = mkEl(doc, 'div', 'cami-editor-readonly-field') as HTMLDivElement;
  if (extraClass) wrap.classList.add(extraClass);
  wrap.appendChild(mkEl(doc, 'span', 'cami-editor-readonly-label', label));
  const text = value.trim().length > 0 ? value : i18n.t('editor.readonly_none');
  const valEl = mkEl(doc, 'div', 'cami-editor-readonly-value', text);
  valEl.setAttribute('aria-readonly', 'true');
  wrap.appendChild(valEl);
  return wrap;
}

export function mountBoundField(
  doc: Document,
  parent: HTMLElement,
  cleanups: Array<() => void>,
  opts: BoundFieldOptions
): FieldController {
  const { inputType, testField, onValue, ...fieldProps } = opts;
  const isSelect = fieldProps.control === 'select';
  const ctrl = createField({
    ...fieldProps,
    doc,
    onInput: isSelect ? undefined : (val) => onValue(String(val)),
    onChange: (val) => onValue(String(val)),
  });
  if (inputType) {
    ctrl.control.setAttribute('type', inputType);
  }
  if (testField) {
    ctrl.control.setAttribute('data-editor-field', testField);
  }
  ctrl.mount(parent);
  cleanups.push(() => ctrl.unmount());
  return ctrl;
}

export function parseOptionalMinutes(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function decodeCompositeOption(raw: string): {
  readonly code: string;
  readonly customId: string | null;
} {
  const idx = raw.indexOf('::');
  if (idx === -1) return { code: raw, customId: null };
  return {
    code: raw.slice(0, idx),
    customId: raw.slice(idx + 2) || null,
  };
}

export interface EditorValidationResult {
  readonly ok: boolean;
  readonly titleError?: string;
  readonly endError?: string;
  readonly reminderError?: string;
  readonly globalError?: string;
}

const MAX_EDITOR_DURATION_MINUTES = 525_600;

export function validateElementEditorDraft(
  draft: ElementEditorDraft,
  enabledModules: readonly string[],
  primaryDateField: RecurrenceAnchorKey
): EditorValidationResult {
  let ok = true;
  let titleError: string | undefined;
  let endError: string | undefined;
  let reminderError: string | undefined;
  let globalError: string | undefined;

  if (draft.title.trim().length === 0) {
    titleError = i18n.t('editor.error_title_required');
    ok = false;
  }
  if (draft.timeMode !== 'none' && draft.startLocal && draft.endLocal && draft.endLocal < draft.startLocal) {
    endError = i18n.t('editor.error_end_before_start');
    ok = false;
  }
  const invalidRem = draft.reminders.some(
    (r) => r.kind === 'relative' && (typeof r.value !== 'number' || !Number.isFinite(r.value) || r.value < 0)
  );
  if (invalidRem) {
    reminderError = i18n.t('editor.error_reminder_negative');
    ok = false;
  }
  if (hasEditorModule(enabledModules, 'durees')) {
    for (const mins of [draft.plannedMinutes, draft.actualMinutes]) {
      if (mins == null) continue;
      if (!Number.isFinite(mins) || mins < 0) {
        globalError = i18n.t('editor.error_duration_negative');
        ok = false;
      } else if (mins > MAX_EDITOR_DURATION_MINUTES) {
        globalError = i18n.t('editor.error_duration_max', { max: MAX_EDITOR_DURATION_MINUTES });
        ok = false;
      }
    }
  }
  if (hasEditorModule(enabledModules, 'recurrences') && hasDraftActiveRecurrence(draft)) {
    const recObj = draft.facets?.recurrences;
    const anchorKey =
      recObj && typeof recObj.anchor === 'string' && recObj.anchor.trim().length > 0
        ? (recObj.anchor.trim() as RecurrenceAnchorKey)
        : primaryDateField;
    if (!resolveDraftPrimaryDateIso(draft, anchorKey)) {
      globalError = i18n.t('brique.recurrences.error_anchor_required');
      ok = false;
    }
  }
  return { ok, titleError, endError, reminderError, globalError };
}

export function buildElementEditorFooter(params: {
  readonly doc: Document;
  readonly readOnly: boolean;
  readonly mode: 'create' | 'edit';
  readonly activeDescendantCount: number;
  readonly allowCascadeDelete?: boolean;
  readonly mountedButtons: ButtonController[];
  readonly onDelete?: () => void;
  readonly onShare?: () => void;
  readonly onCancel: () => void;
  readonly onSave: () => void;
}): HTMLDivElement | undefined {
  const hasFooter = !params.readOnly || Boolean(params.onShare);
  if (!hasFooter) return undefined;
  const footer = mkEl(params.doc, 'div', 'cami-editor-footer-row') as HTMLDivElement;
  const left = mkEl(params.doc, 'div', 'cami-editor-footer-left');
  const right = mkEl(params.doc, 'div', 'cami-editor-footer-right');

  if (!params.readOnly && params.mode === 'edit' && params.onDelete) {
    const delBtn = createButton({
      label: i18n.t('editor.delete_button'),
      variant: 'danger',
      trashIcon: true,
      doc: params.doc,
      onClick: params.onDelete,
    });
    delBtn.element.setAttribute('data-editor-action', 'delete');
    if (params.activeDescendantCount > 0) {
      delBtn.element.setAttribute('data-hierarchy-locked', 'true');
      delBtn.element.setAttribute('aria-describedby', 'element-form-hierarchy-lock-hint');
      if (!params.allowCascadeDelete) {
        delBtn.setDisabled(true);
        delBtn.element.setAttribute('title', i18n.t('editor.hierarchy_delete_locked'));
      }
    }
    delBtn.mount(left);
    params.mountedButtons.push(delBtn);
  }
  if (params.onShare) {
    const shareBtn = createButton({
      label: i18n.t('action.share'),
      variant: 'neutral',
      doc: params.doc,
      onClick: params.onShare,
    });
    shareBtn.element.setAttribute('data-editor-action', 'share');
    shareBtn.mount(left);
    params.mountedButtons.push(shareBtn);
  }
  if (!params.readOnly) {
    const cancelBtn = createButton({
      label: i18n.t('action.cancel'),
      variant: 'neutral',
      doc: params.doc,
      onClick: params.onCancel,
    });
    cancelBtn.element.setAttribute('data-editor-action', 'cancel');
    cancelBtn.mount(right);
    params.mountedButtons.push(cancelBtn);

    const saveBtn = createButton({
      label: i18n.t('action.save'),
      variant: 'primary',
      doc: params.doc,
      onClick: params.onSave,
    });
    saveBtn.element.setAttribute('data-editor-action', 'save');
    saveBtn.mount(right);
    params.mountedButtons.push(saveBtn);
  }
  footer.appendChild(left);
  footer.appendChild(right);
  return footer;
}
