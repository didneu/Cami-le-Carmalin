/**
 * @file src/ui-kit/elementEditorModal.ts
 * @description Modale d'édition d'élément responsive 6 gabarits (`G.1` + `Choix D1`,
 *   strict DAG `ui-kit`, `Ctrl+S`/`Cmd+S`, garde dirty, Lecture seule strict).
 */

import type { CarnetToneId } from '../contracts/core.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { FieldRegistryContract } from '../contracts/plugins.ts';
import { i18n } from '../i18n/i18n.ts';
import { createButton, type ButtonController } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import {
  renderEssentialEditable,
  renderEssentialReadOnly,
  type EssentialFieldRefs,
} from './elementEditorFields.ts';
import { buildEditorSections } from './elementEditorSections.ts';
import {
  cloneEditorDraft,
  createReadOnlyRow,
  hasEditorModule,
  mountBoundField,
  type ElementCategoryOption,
  type ElementEditorBriqueMounter,
  type ElementEditorDraft,
  type ElementEditorPriorityOption,
  type ElementEditorStatusOption,
  type ElementLinkSummary,
  type ElementParentCandidate,
} from './elementEditorTypes.ts';
import { createModal, type ModalController } from './modal.ts';
import type { NavigationOverlayStack, OverlayCloseReason } from './modalStack.ts';

export type {
  ElementCategoryOption,
  ElementEditorBriqueMounter,
  ElementEditorDraft,
  ElementEditorPriorityOption,
  ElementEditorStatusOption,
  ElementLinkState,
  ElementLinkSummary,
  ElementParentCandidate,
} from './elementEditorTypes.ts';

export interface ElementEditorCapacityNotice {
  readonly message: string;
  readonly level: 'info' | 'warn';
}

export interface ElementEditorModalOptions {
  readonly mode: 'create' | 'edit';
  readonly record: ElementEditorDraft;
  readonly carnetToneId: CarnetToneId;
  readonly carnetName?: string;
  readonly enabledModules: readonly string[];
  readonly readOnly?: boolean;
  readonly statusOptions: readonly ElementEditorStatusOption[];
  readonly priorityOptions: readonly ElementEditorPriorityOption[];
  readonly customFields?: readonly FieldDefinition[];
  readonly fieldRegistry?: FieldRegistryContract<HTMLElement>;
  readonly parentCandidates?: readonly ElementParentCandidate[];
  readonly descendantIds?: readonly string[];
  readonly categoryOptions?: readonly ElementCategoryOption[];
  readonly links?: readonly ElementLinkSummary[];
  readonly onSave: (draft: ElementEditorDraft) => void | Promise<void>;
  readonly onDelete?: () => void | Promise<void>;
  readonly onEvaluateCapacity?: (dateLocal: string | null) => ElementEditorCapacityNotice | null;
  readonly onMountBriqueSection?: ElementEditorBriqueMounter;
  readonly onOpenLinkedRecord?: (recordId: string) => void;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
}

export interface ElementEditorModalController {
  open(): void;
  close(reason?: OverlayCloseReason): Promise<boolean>;
  isOpen(): boolean;
  getDraft(): ElementEditorDraft;
  readonly modal: ModalController;
}

const MAX_DURATION_MINUTES = 525_600;
let editorSeq = 0;

export function createElementEditorModal(
  options: ElementEditorModalOptions
): ElementEditorModalController {
  const activeDoc = resolveDoc(options.doc, 'createElementEditorModal');
  const readOnly = Boolean(options.readOnly);
  const idPrefix = `cami-editor-${++editorSeq}`;
  const draft = cloneEditorDraft(options.record);
  const initialSnapshot = JSON.stringify(draft);
  const hasPriorites = hasEditorModule(options.enabledModules, 'priorites');
  const hasDurees = hasEditorModule(options.enabledModules, 'durees');
  const cleanups: Array<() => void> = [];
  const tzCleanups: Array<() => void> = [];
  const mountedButtons: ButtonController[] = [];
  let savedFlag = false;
  let savingFlag = false;
  let modalCtrl: ModalController | null = null;

  const isDirty = (): boolean => !readOnly && !savedFlag && JSON.stringify(draft) !== initialSnapshot;

  const formRoot = mkEl(activeDoc, 'div', 'cami-editor-form') as HTMLDivElement;
  const layout = mkEl(activeDoc, 'div', 'cami-editor-layout') as HTMLDivElement;
  const mainCol = mkEl(activeDoc, 'div', 'cami-editor-main') as HTMLDivElement;
  const essential = mkEl(activeDoc, 'div', 'cami-editor-essential') as HTMLDivElement;
  const grid = mkEl(activeDoc, 'div', 'cami-editor-grid') as HTMLDivElement;
  const tzRow = mkEl(activeDoc, 'div', 'cami-editor-tz-row') as HTMLDivElement;
  const saveErrorEl = mkEl(
    activeDoc,
    'p',
    'cami-callout-explain cami-editor-save-error'
  ) as HTMLParagraphElement;
  saveErrorEl.setAttribute('role', 'alert');
  saveErrorEl.setAttribute('hidden', '');

  const capacityEl = mkEl(activeDoc, 'div', 'cami-callout-explain cami-editor-capacity-callout');
  capacityEl.setAttribute('data-editor-callout', 'capacity');
  capacityEl.setAttribute('hidden', '');

  const clearTzRow = (): void => {
    while (tzCleanups.length > 0) tzCleanups.pop()?.();
    tzRow.replaceChildren();
    if (tzRow.parentNode) tzRow.parentNode.removeChild(tzRow);
  };

  const renderTzRow = (): void => {
    clearTzRow();
    if (draft.timeMode !== 'zoned') return;
    if (readOnly) {
      tzRow.appendChild(createReadOnlyRow(activeDoc, i18n.t('editor.field_start_tz'), draft.startTz ?? ''));
      tzRow.appendChild(createReadOnlyRow(activeDoc, i18n.t('editor.field_end_tz'), draft.endTz ?? ''));
    } else {
      mountBoundField(activeDoc, tzRow, tzCleanups, {
        label: i18n.t('editor.field_start_tz'),
        control: 'text',
        value: draft.startTz ?? '',
        placeholder: i18n.t('editor.field_tz_placeholder'),
        testField: 'startTz',
        className: 'cami-editor-field-compact',
        onValue: (val) => {
          draft.startTz = val.trim() || null;
        },
      });
      mountBoundField(activeDoc, tzRow, tzCleanups, {
        label: i18n.t('editor.field_end_tz'),
        control: 'text',
        value: draft.endTz ?? '',
        placeholder: i18n.t('editor.field_tz_placeholder'),
        testField: 'endTz',
        className: 'cami-editor-field-compact',
        onValue: (val) => {
          draft.endTz = val.trim() || null;
        },
      });
    }
    grid.appendChild(tzRow);
  };

  const updateCapacity = (): void => {
    const notice = options.onEvaluateCapacity?.(draft.startLocal || draft.dueLocal || null) ?? null;
    if (!notice) {
      capacityEl.setAttribute('hidden', '');
      capacityEl.textContent = '';
      return;
    }
    capacityEl.classList.toggle('cami-editor-callout-info', notice.level === 'info');
    capacityEl.classList.toggle('cami-editor-callout-warn', notice.level === 'warn');
    capacityEl.setAttribute('data-capacity-level', notice.level);
    capacityEl.textContent = notice.message;
    capacityEl.removeAttribute('hidden');
  };

  const fieldsCtx = {
    doc: activeDoc,
    grid,
    draft,
    readOnly,
    hasPriorites,
    hasDurees,
    statusOptions: options.statusOptions,
    priorityOptions: options.priorityOptions,
    cleanups,
    onTimeModeChange: renderTzRow,
    onCapacityChange: updateCapacity,
  };
  let refs: EssentialFieldRefs = {
    titleField: null,
    endField: null,
    plannedField: null,
    actualField: null,
  };
  if (readOnly) {
    renderEssentialReadOnly(fieldsCtx);
  } else {
    refs = renderEssentialEditable(fieldsCtx);
  }

  renderTzRow();
  updateCapacity();
  essential.appendChild(grid);
  essential.appendChild(capacityEl);
  mainCol.appendChild(essential);
  mainCol.appendChild(saveErrorEl);

  const sections = buildEditorSections({
    doc: activeDoc,
    idPrefix,
    draft,
    readOnly,
    enabledModules: options.enabledModules,
    parentCandidates: options.parentCandidates ?? [],
    descendantIds: new Set(options.descendantIds ?? []),
    categoryOptions: options.categoryOptions ?? [],
    customFields: options.customFields ?? [],
    fieldRegistry: options.fieldRegistry,
    links: options.links ?? [],
    onMountBriqueSection: options.onMountBriqueSection,
    onOpenLinkedRecord: options.onOpenLinkedRecord,
    onPatch: (patch) => Object.assign(draft, patch),
    onMutate: () => saveErrorEl.setAttribute('hidden', ''),
  });
  layout.appendChild(mainCol);
  layout.appendChild(sections.element);
  formRoot.appendChild(layout);

  if (options.mode === 'edit' && (draft.createdAtMs !== undefined || draft.updatedAtMs !== undefined)) {
    const created = draft.createdAtMs !== undefined
      ? i18n.formatDate(draft.createdAtMs)
      : i18n.t('editor.timestamps_empty');
    const updated = draft.updatedAtMs !== undefined
      ? i18n.formatDate(draft.updatedAtMs)
      : i18n.t('editor.timestamps_empty');
    formRoot.appendChild(
      mkEl(activeDoc, 'p', 'cami-editor-timestamps', i18n.t('editor.timestamps', { created, updated }))
    );
  }

  const validate = (): boolean => {
    let ok = true;
    saveErrorEl.setAttribute('hidden', '');
    sections.setReminderError(null);
    refs.titleField?.setError(null);
    refs.endField?.setError(null);
    refs.plannedField?.setError(null);
    refs.actualField?.setError(null);
    if (draft.title.trim().length === 0) {
      refs.titleField?.setError(i18n.t('editor.error_title_required'));
      ok = false;
    }
    if (draft.startLocal && draft.endLocal && draft.endLocal < draft.startLocal) {
      refs.endField?.setError(i18n.t('editor.error_end_before_start'));
      ok = false;
    }
    const invalidRem = draft.reminders.some(
      (r) => r.kind === 'relative' && (typeof r.value !== 'number' || !Number.isFinite(r.value) || r.value < 0)
    );
    if (invalidRem) {
      sections.setReminderError(i18n.t('editor.error_reminder_negative'));
      ok = false;
    }
    if (hasDurees && draft.plannedMinutes != null) {
      if (!Number.isFinite(draft.plannedMinutes) || draft.plannedMinutes < 0) {
        refs.plannedField?.setError(i18n.t('editor.error_duration_negative'));
        ok = false;
      } else if (draft.plannedMinutes > MAX_DURATION_MINUTES) {
        refs.plannedField?.setError(i18n.t('editor.error_duration_max', { max: MAX_DURATION_MINUTES }));
        ok = false;
      }
    }
    if (hasDurees && draft.actualMinutes != null) {
      if (!Number.isFinite(draft.actualMinutes) || draft.actualMinutes < 0) {
        refs.actualField?.setError(i18n.t('editor.error_duration_negative'));
        ok = false;
      } else if (draft.actualMinutes > MAX_DURATION_MINUTES) {
        refs.actualField?.setError(i18n.t('editor.error_duration_max', { max: MAX_DURATION_MINUTES }));
        ok = false;
      }
    }
    return ok;
  };

  const handleSave = async (): Promise<void> => {
    if (readOnly || savingFlag || !validate()) return;
    savingFlag = true;
    try {
      const payload = cloneEditorDraft(draft);
      payload.title = payload.title.trim();
      if (payload.timeMode === 'date_only') {
        if (payload.startLocal && payload.startLocal.length > 10) payload.startLocal = payload.startLocal.slice(0, 10);
        if (payload.endLocal && payload.endLocal.length > 10) payload.endLocal = payload.endLocal.slice(0, 10);
      }
      await options.onSave(payload);
      savedFlag = true;
      await modalCtrl?.close('programmatic');
    } catch {
      saveErrorEl.textContent = i18n.t('editor.error_save_failed');
      saveErrorEl.removeAttribute('hidden');
    } finally {
      savingFlag = false;
    }
  };

  const footer = mkEl(activeDoc, 'div', 'cami-editor-footer-row') as HTMLDivElement;
  if (!readOnly) {
    const left = mkEl(activeDoc, 'div', 'cami-editor-footer-left');
    const right = mkEl(activeDoc, 'div', 'cami-editor-footer-right');
    if (options.mode === 'edit' && options.onDelete) {
      const delBtn = createButton({
        label: i18n.t('editor.delete_button'),
        variant: 'danger',
        trashIcon: true,
        doc: activeDoc,
        onClick: () => void options.onDelete?.(),
      });
      delBtn.element.setAttribute('data-editor-action', 'delete');
      delBtn.mount(left);
      mountedButtons.push(delBtn);
    }
    const cancelBtn = createButton({
      label: i18n.t('action.cancel'),
      variant: 'neutral',
      doc: activeDoc,
      onClick: () => void modalCtrl?.close('close_button'),
    });
    cancelBtn.element.setAttribute('data-editor-action', 'cancel');
    cancelBtn.mount(right);
    mountedButtons.push(cancelBtn);
    const saveBtn = createButton({
      label: i18n.t('action.save'),
      variant: 'primary',
      doc: activeDoc,
      onClick: () => void handleSave(),
    });
    saveBtn.element.setAttribute('data-editor-action', 'save');
    saveBtn.mount(right);
    mountedButtons.push(saveBtn);
    footer.appendChild(left);
    footer.appendChild(right);
  }

  let disposed = false;
  const cleanupAll = (): void => {
    if (disposed) return;
    disposed = true;
    clearTzRow();
    sections.dispose();
    while (mountedButtons.length > 0) mountedButtons.pop()?.unmount();
    while (cleanups.length > 0) cleanups.pop()?.();
  };

  const titleKey = readOnly
    ? 'editor.title_readonly'
    : options.mode === 'create'
      ? 'editor.title_create'
      : 'editor.title_edit';
  const contextStamp = options.carnetName
    ? i18n.t(options.mode === 'create' ? 'editor.stamp_create' : 'editor.stamp_edit', {
      carnet: options.carnetName,
    })
    : undefined;

  modalCtrl = createModal({
    id: idPrefix,
    title: i18n.t(titleKey),
    contextStamp,
    content: formRoot,
    footer: readOnly ? undefined : footer,
    className: 'cami-editor-modal',
    toneId: options.carnetToneId,
    isFormModal: !readOnly,
    isDirty,
    onSaveShortcut: readOnly ? undefined : () => void handleSave(),
    onClose: (reason) => {
      cleanupAll();
      options.onClose?.(reason);
    },
    doc: activeDoc,
    stack: options.stack,
  });

  return {
    open(): void {
      modalCtrl?.open();
      if (!readOnly && options.mode === 'create' && refs.titleField) {
        try {
          refs.titleField.control.focus();
        } catch {
          /* ignore focus error */
        }
      }
    },
    close: (reason: OverlayCloseReason = 'programmatic') => (
      modalCtrl ? modalCtrl.close(reason) : Promise.resolve(true)
    ),
    isOpen: () => Boolean(modalCtrl?.isOpen()),
    getDraft: () => cloneEditorDraft(draft),
    get modal(): ModalController {
      return modalCtrl!;
    },
  };
}
