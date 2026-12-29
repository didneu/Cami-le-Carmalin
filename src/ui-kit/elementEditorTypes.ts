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
  readonly customFields: readonly FieldDefinition[];
  readonly fieldRegistry?: FieldRegistryContract<HTMLElement>;
  readonly links: readonly ElementLinkSummary[];
  readonly onMountBriqueSection?: ElementEditorBriqueMounter;
  readonly subscribeDatesChange?: (listener: () => void) => () => void;
  readonly onDatesChange?: () => void;
  readonly onOpenLinkedRecord?: (recordId: string) => void;
  readonly onPatch: (patch: Partial<ElementEditorDraft>) => void;
  readonly onMutate: () => void;
}

export interface BoundFieldOptions extends Omit<FieldProps, 'doc' | 'onInput' | 'onChange'> {
  readonly inputType?: string;
  readonly testField?: string;
  readonly onValue: (value: string) => void;
}

export function hasEditorModule(enabledModules: readonly string[], key: string): boolean {
  return enabledModules.some((mod) => mod === key || mod.startsWith(`${key}:`));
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
