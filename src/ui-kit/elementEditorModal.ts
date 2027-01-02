/**
 * @file src/ui-kit/elementEditorModal.ts
 * @description Modale d'édition d'élément responsive 6 gabarits (`G.1` + `Choix D1`,
 *   strict DAG `ui-kit`, `0` import `recurrenceSummary*.ts` `C1-17`, verrou hiérarchique
 *   `C3-3`, soumission `Enter` `Q10`, capacité `carnetPrimaryDateField`).
 */

import type { CarnetToneId } from '../contracts/core.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { FieldRegistryContract } from '../contracts/plugins.ts';
import type { RecurrenceAnchorKey } from '../contracts/workerQueries.ts';
import { i18n } from '../i18n/i18n.ts';
import type { ButtonController } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import {
  createElementEditorDraftBanner,
  type ElementEditorDraftBannerHandle,
} from './elementEditorDraftBanner.ts';
import {
  renderEssentialEditable,
  renderEssentialReadOnly,
  type EssentialFieldRefs,
} from './elementEditorFields.ts';
import { buildEditorSections } from './elementEditorSections.ts';
import {
  buildElementEditorFooter,
  cloneEditorDraft,
  createReadOnlyRow,
  hasEditorModule,
  mountBoundField,
  resolveDraftPrimaryDateIso,
  validateElementEditorDraft,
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
  readonly carnetPrimaryDateField?: RecurrenceAnchorKey;
  readonly readOnly?: boolean;
  readonly statusOptions: readonly ElementEditorStatusOption[];
  readonly priorityOptions: readonly ElementEditorPriorityOption[];
  readonly customFields?: readonly FieldDefinition[];
  readonly fieldRegistry?: FieldRegistryContract<HTMLElement>;
  readonly parentCandidates?: readonly ElementParentCandidate[];
  readonly descendantIds?: readonly string[];
  readonly categoryOptions?: readonly ElementCategoryOption[];
  readonly categoryInstanceLabels?: Readonly<Record<string, string>>;
  readonly links?: readonly ElementLinkSummary[];
  readonly allowCascadeDelete?: boolean;
  readonly onSave: (draft: ElementEditorDraft) => void | Promise<void>;
  readonly onDelete?: () => void | Promise<void>;
  readonly onEvaluateCapacity?: (dateLocal: string | null) => ElementEditorCapacityNotice | null;
  readonly onMountBriqueSection?: ElementEditorBriqueMounter;
  readonly onFormatRecurrenceSummary?: (draft: ElementEditorDraft) => string | null;
  readonly onOpenLinkedRecord?: (recordId: string) => void;
  readonly onShare?: (draft: ElementEditorDraft) => void;
  readonly onCheckNearDuplicates?: (
    draft: ElementEditorDraft,
    container: HTMLElement
  ) => void | (() => void) | Promise<void | (() => void)>;
  readonly onMountInteractiveEntities?: (
    container: HTMLElement,
    draft: ElementEditorDraft,
    readOnly: boolean
  ) => void | (() => void) | Promise<void | (() => void)>;
  readonly restorableDraft?: ElementEditorDraft | null;
  readonly onDraftChange?: (draft: ElementEditorDraft) => void;
  readonly onDiscardDraft?: () => void | Promise<void>;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
}

export interface ElementEditorModalController {
  open(): void;
  close(reason?: OverlayCloseReason): Promise<boolean>;
  isOpen(): boolean;
  getDraft(): ElementEditorDraft;
  syncRecurrenceSummary(): void;
  readonly modal: ModalController;
}

let editorSeq = 0;

export function createElementEditorModal(
  options: ElementEditorModalOptions
): ElementEditorModalController {
  const activeDoc = resolveDoc(options.doc, 'createElementEditorModal');
  const readOnly = Boolean(options.readOnly);
  const idPrefix = `cami-editor-${++editorSeq}`;
  let draft = cloneEditorDraft(options.record);
  const initialSnapshot = JSON.stringify(draft);
  const hasPriorites = hasEditorModule(options.enabledModules, 'priorites');
  const hasDurees = hasEditorModule(options.enabledModules, 'durees');
  const primaryDateField: RecurrenceAnchorKey = options.carnetPrimaryDateField ?? 'start';
  const activeDescendantCount = options.mode === 'edit' ? (options.descendantIds?.length ?? 0) : 0;
  const cleanups: Array<() => void> = [];
  const tzCleanups: Array<() => void> = [];
  const mountedButtons: ButtonController[] = [];
  let savedFlag = false;
  let savingFlag = false;
  let disposed = false;
  let modalCtrl: ModalController | null = null;
  let nearDupTimer: ReturnType<typeof setTimeout> | null = null;
  let nearDupCleanup: (() => void) | null = null;
  let nearDupSeq = 0;
  let entitiesCleanup: (() => void) | null = null;
  let draftBanner: ElementEditorDraftBannerHandle | null = null;
  const dateListeners = new Set<() => void>();
  let sectionsHandle: ReturnType<typeof buildEditorSections> | null = null;

  const subscribeDatesChange = (listener: () => void): (() => void) => {
    dateListeners.add(listener);
    return () => {
      dateListeners.delete(listener);
    };
  };
  const notifyDatesChange = (): void => {
    sectionsHandle?.syncRecurrenceSummary();
    for (const listener of Array.from(dateListeners)) listener();
  };
  const notifyDraftChange = (): void => {
    if (!readOnly && !savedFlag && !disposed) {
      options.onDraftChange?.(cloneEditorDraft(draft));
    }
  };
  const applyDraftPatch = (patch: Partial<ElementEditorDraft>): void => {
    Object.assign(draft, patch);
    saveErrorEl.setAttribute('hidden', '');
    notifyDraftChange();
  };
  const isDirty = (): boolean => !readOnly && !savedFlag && JSON.stringify(draft) !== initialSnapshot;

  const formRoot = mkEl(activeDoc, 'div', 'cami-editor-form') as HTMLDivElement;
  const layout = mkEl(activeDoc, 'div', 'cami-editor-layout') as HTMLDivElement;
  const mainCol = mkEl(activeDoc, 'div', 'cami-editor-main') as HTMLDivElement;
  const essential = mkEl(activeDoc, 'div', 'cami-editor-essential') as HTMLDivElement;
  const grid = mkEl(activeDoc, 'div', 'cami-editor-grid') as HTMLDivElement;
  const tzRow = mkEl(activeDoc, 'div', 'cami-editor-tz-row') as HTMLDivElement;
  const saveErrorEl = mkEl(activeDoc, 'p', 'cami-callout-explain cami-editor-save-error') as HTMLParagraphElement;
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
          notifyDraftChange();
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
          notifyDraftChange();
        },
      });
    }
    grid.appendChild(tzRow);
  };

  const updateCapacity = (): void => {
    const primaryIso = resolveDraftPrimaryDateIso(draft, primaryDateField);
    const notice = options.onEvaluateCapacity?.(primaryIso) ?? null;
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

  let refs: EssentialFieldRefs = { titleField: null, endField: null };
  let sections!: ReturnType<typeof buildEditorSections>;
  let nearDupSlot: HTMLElement | null = null;
  let entitiesSlot: HTMLElement | null = null;

  const disposeBody = (): void => {
    nearDupSeq += 1;
    if (nearDupTimer !== null) {
      clearTimeout(nearDupTimer);
      nearDupTimer = null;
    }
    if (nearDupCleanup) {
      nearDupCleanup();
      nearDupCleanup = null;
    }
    nearDupSlot?.replaceChildren();
    nearDupSlot = null;
    if (entitiesCleanup) {
      entitiesCleanup();
      entitiesCleanup = null;
    }
    entitiesSlot?.replaceChildren();
    entitiesSlot = null;
    clearTzRow();
    sectionsHandle?.dispose();
    sectionsHandle = null;
    while (cleanups.length > 0) cleanups.pop()?.();
    grid.replaceChildren();
    essential.replaceChildren();
    mainCol.replaceChildren();
    layout.replaceChildren();
  };

  const mountFormBody = (): void => {
    if (!readOnly && activeDescendantCount > 0) {
      const hintEl = mkEl(
        activeDoc,
        'p',
        'cami-callout-explain cami-editor-callout-warn',
        i18n.t('editor.hierarchy_lock_hint', { count: activeDescendantCount })
      );
      hintEl.id = 'element-form-hierarchy-lock-hint';
      hintEl.setAttribute('role', 'note');
      hintEl.setAttribute('data-editor-hierarchy-lock-hint', 'true');
      essential.appendChild(hintEl);
    }

    const fieldsCtx = {
      doc: activeDoc,
      grid,
      draft,
      readOnly,
      hasPriorites,
      hasDurees,
      activeDescendantCount,
      statusOptions: options.statusOptions,
      priorityOptions: options.priorityOptions,
      cleanups,
      onMountBriqueSection: options.onMountBriqueSection,
      onPatch: applyDraftPatch,
      onTimeModeChange: () => {
        if (draft.timeMode === 'none') {
          refs.endField?.setError(null);
        }
        renderTzRow();
        notifyDatesChange();
      },
      onCapacityChange: () => {
        updateCapacity();
        notifyDatesChange();
      },
      onDatesChange: () => {
        updateCapacity();
        notifyDatesChange();
      },
      onSubmitTitle: () => {
        void handleSave();
      },
      onMutate: () => {
        saveErrorEl.setAttribute('hidden', '');
        notifyDraftChange();
      },
    };
    refs = { titleField: null, endField: null };
    if (readOnly) renderEssentialReadOnly(fieldsCtx);
    else refs = renderEssentialEditable(fieldsCtx);

    renderTzRow();
    updateCapacity();
    essential.appendChild(grid);
    essential.appendChild(capacityEl);

    if (options.mode === 'create' && !readOnly && options.onCheckNearDuplicates) {
      nearDupSlot = mkEl(activeDoc, 'div', 'cami-editor-brique-host');
      nearDupSlot.setAttribute('data-editor-callout', 'near-duplicates');
      essential.appendChild(nearDupSlot);
      const runNearDupCheck = (): void => {
        if (disposed || !nearDupSlot || !options.onCheckNearDuplicates) return;
        const seq = ++nearDupSeq;
        if (nearDupCleanup) {
          nearDupCleanup();
          nearDupCleanup = null;
        }
        const res = options.onCheckNearDuplicates(cloneEditorDraft(draft), nearDupSlot);
        if (typeof res === 'function') {
          if (disposed || seq !== nearDupSeq) res();
          else nearDupCleanup = res;
        } else if (res && typeof (res as Promise<void | (() => void)>).then === 'function') {
          void (res as Promise<void | (() => void)>).then((cleanup) => {
            if (typeof cleanup !== 'function') return;
            if (disposed || seq !== nearDupSeq) cleanup();
            else nearDupCleanup = cleanup;
          }).catch(() => undefined);
        }
      };
      const scheduleNearDupCheck = (): void => {
        if (disposed) return;
        if (nearDupTimer !== null) clearTimeout(nearDupTimer);
        nearDupTimer = setTimeout(() => {
          nearDupTimer = null;
          runNearDupCheck();
        }, 120);
      };
      grid.addEventListener('input', scheduleNearDupCheck);
      grid.addEventListener('change', scheduleNearDupCheck);
      cleanups.push(() => {
        grid.removeEventListener('input', scheduleNearDupCheck);
        grid.removeEventListener('change', scheduleNearDupCheck);
      });
      if (draft.title.trim().length > 0) runNearDupCheck();
    }

    mainCol.appendChild(essential);

    if (options.onMountInteractiveEntities) {
      entitiesSlot = mkEl(activeDoc, 'div', 'cami-editor-brique-host');
      entitiesSlot.setAttribute('data-editor-entities-host', 'true');
      mainCol.appendChild(entitiesSlot);
      const mountRes = options.onMountInteractiveEntities(
        entitiesSlot,
        cloneEditorDraft(draft),
        readOnly
      );
      if (typeof mountRes === 'function') {
        entitiesCleanup = mountRes;
      } else if (mountRes && typeof (mountRes as Promise<void | (() => void)>).then === 'function') {
        void (mountRes as Promise<void | (() => void)>).then((cleanup) => {
          if (typeof cleanup !== 'function') return;
          if (disposed) cleanup();
          else entitiesCleanup = cleanup;
        }).catch(() => undefined);
      }
    }

    mainCol.appendChild(saveErrorEl);
    sections = buildEditorSections({
      doc: activeDoc,
      idPrefix,
      draft,
      readOnly,
      enabledModules: options.enabledModules,
      carnetPrimaryDateField: primaryDateField,
      parentCandidates: options.parentCandidates ?? [],
      descendantIds: new Set(options.descendantIds ?? []),
      categoryOptions: options.categoryOptions ?? [],
      categoryInstanceLabels: options.categoryInstanceLabels,
      customFields: options.customFields ?? [],
      fieldRegistry: options.fieldRegistry,
      links: options.links ?? [],
      onMountBriqueSection: options.onMountBriqueSection,
      onFormatRecurrenceSummary: options.onFormatRecurrenceSummary,
      subscribeDatesChange,
      onDatesChange: () => {
        updateCapacity();
        notifyDatesChange();
      },
      onOpenLinkedRecord: options.onOpenLinkedRecord,
      onPatch: applyDraftPatch,
      onMutate: () => {
        saveErrorEl.setAttribute('hidden', '');
        notifyDraftChange();
      },
    });
    sectionsHandle = sections;
    layout.appendChild(mainCol);
    layout.appendChild(sections.element);
  };

  if (!readOnly && options.restorableDraft) {
    const restorable = options.restorableDraft;
    draftBanner = createElementEditorDraftBanner({
      doc: activeDoc,
      onRestore: () => {
        draftBanner?.dispose();
        draftBanner = null;
        disposeBody();
        draft = cloneEditorDraft(restorable);
        mountFormBody();
        notifyDraftChange();
      },
      onDiscard: () => {
        draftBanner?.dispose();
        draftBanner = null;
        void options.onDiscardDraft?.();
      },
    });
    formRoot.appendChild(draftBanner.element);
  }

  mountFormBody();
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

  const showSaveError = (msg: string): void => {
    saveErrorEl.textContent = msg;
    saveErrorEl.removeAttribute('hidden');
  };

  const validate = (): boolean => {
    saveErrorEl.setAttribute('hidden', '');
    sections.setReminderError(null);
    refs.titleField?.setError(null);
    refs.endField?.setError(null);
    const res = validateElementEditorDraft(draft, options.enabledModules, primaryDateField);
    if (res.titleError) refs.titleField?.setError(res.titleError);
    if (res.endError) refs.endField?.setError(res.endError);
    if (res.reminderError) sections.setReminderError(res.reminderError);
    if (res.globalError) showSaveError(res.globalError);
    return res.ok;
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
      showSaveError(i18n.t('editor.error_save_failed'));
    } finally {
      savingFlag = false;
    }
  };

  const footer = buildElementEditorFooter({
    doc: activeDoc,
    readOnly,
    mode: options.mode,
    activeDescendantCount,
    allowCascadeDelete: options.allowCascadeDelete,
    mountedButtons,
    onDelete: options.onDelete ? () => void options.onDelete?.() : undefined,
    onShare: options.onShare ? () => options.onShare?.(cloneEditorDraft(draft)) : undefined,
    onCancel: () => void modalCtrl?.close('close_button'),
    onSave: () => void handleSave(),
  });

  const cleanupAll = (): void => {
    if (disposed) return;
    disposed = true;
    draftBanner?.dispose();
    draftBanner = null;
    disposeBody();
    dateListeners.clear();
    while (mountedButtons.length > 0) mountedButtons.pop()?.unmount();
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
    footer,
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
    syncRecurrenceSummary: () => {
      sectionsHandle?.syncRecurrenceSummary();
    },
    get modal(): ModalController {
      return modalCtrl!;
    },
  };
}
