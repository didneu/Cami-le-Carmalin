/**
 * @file src/renderer/workspaceViewBuilder.ts
 * @description Micro-module de construction DOM de l'espace de travail déclaratif (`src/renderer/`,
 *   Arbitrage 3A) : coquille persistante conservant le focus recherche (`P0.1`), création rapide
 *   anti-double-clic (`P1.4`), cartes ARIA sans bouton imbriqué (`P1.9`), actions opérationnelles
 *   `FixedContextActionBar` (`P0.6`/`2A`) et modale d'édition rapide du titre.
 */

import type { CarnetToneId, JsonObject, PriorityCode, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { QuerySchemaSummary } from '../contracts/aiPilot.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { FieldRegistryContract } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { ActionBarItem } from '../ui-kit/actionBar.ts';
import { createBadge, type BadgeController } from '../ui-kit/badge.ts';
import { createEmptyState, type EmptyStateController } from '../ui-kit/bannersAndOpfsScreens.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { createCard, type CardController } from '../ui-kit/card.ts';
import { mkEl } from '../ui-kit/domUtils.ts';
import { createField } from '../ui-kit/field.ts';
import { createModal, type ModalController } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const readStr = (v: unknown, fb: string): string => (typeof v === 'string' && v.trim().length > 0 ? v : fb);

function readFacetFieldValue(record: CanonicalRecord, field: FieldDefinition): JsonObject[string] | undefined {
  const facets = isObj(record.facets) ? record.facets : {};
  if (field.briqueId && isObj(facets[field.briqueId])) {
    const val = (facets[field.briqueId] as Record<string, unknown>)[field.fieldId];
    if (val !== undefined) return val as JsonObject[string];
  }
  const custom = isObj(facets.custom) ? facets.custom : facets;
  return custom[field.fieldId] as JsonObject[string] | undefined;
}

/** Actions opérationnelles exposées par `FixedContextActionBar` en Tranche 3.3 (Arbitrage `2A` : 0 bouton muet). */
export function createOperationalBarActions(i18nSvc: I18nContract): {
  readonly individualActions: readonly ActionBarItem[];
  readonly batchActions: readonly ActionBarItem[];
} {
  return {
    individualActions: [
      { id: 'edit', label: i18nSvc.t('action.edit'), variant: 'primary', requiresWrite: true },
      { id: 'duplicate', label: i18nSvc.t('action.duplicate'), variant: 'neutral', requiresWrite: true },
      { id: 'archive', label: i18nSvc.t('action.archive'), variant: 'ghost', requiresWrite: true },
      { id: 'delete', label: i18nSvc.t('action.remove'), trashIcon: true, variant: 'danger', requiresWrite: true },
    ],
    batchActions: [
      { id: 'archive', label: i18nSvc.t('action.archive'), variant: 'ghost', requiresWrite: true },
      { id: 'delete', label: i18nSvc.t('action.delete'), trashIcon: true, variant: 'danger', requiresWrite: true },
    ],
  };
}

export interface PersistentWorkspaceShellOptions {
  readonly doc: Document;
  readonly i18nSvc: I18nContract;
  readonly space: CanonicalSpace;
  readonly readOnly: boolean;
  readonly isPluginView: boolean;
  readonly initialSearchQuery: string;
  readonly initialHasFilters: boolean;
  readonly activeTableId: UUIDv7 | null;
  readonly getActorUserId: () => UUIDv7 | null;
  readonly nowFn: () => number;
  readonly onSearchChange: (nextQuery: string) => void;
  readonly onResetFilters: () => void;
  readonly onQuickCreate: (record: CanonicalRecord, idempotencyToken: string) => Promise<boolean>;
}

export interface PersistentWorkspaceShellHandle {
  readonly key: string;
  readonly element: HTMLElement;
  readonly bodyHostEl: HTMLElement;
  updateHeader(next: {
    readonly name: string;
    readonly toneId: CarnetToneId;
    readonly searchQuery: string;
    readonly hasFilters: boolean;
  }): void;
  focusSearch(): void;
  focusQuickCreate(): void;
  unmount(): void;
}

export function createPersistentWorkspaceShell(opts: PersistentWorkspaceShellOptions): PersistentWorkspaceShellHandle {
  const { doc, i18nSvc, space, readOnly, isPluginView } = opts;
  const toneId = readStr(space.payload?.toneId, '1') as CarnetToneId;
  const defaultPriority = readStr(space.payload?.defaultPriority, 'normale') as PriorityCode;
  const defaultStatus = readStr(space.payload?.defaultStatus, 'active') as SystemStatusCode;
  const key = `${space.id}|${opts.activeTableId ?? ''}|${readOnly ? '1' : '0'}|${isPluginView ? 'p' : 'd'}`;

  const workspaceEl = mkEl(doc, 'section', 'cami-workspace cami-data-zone');
  workspaceEl.setAttribute('data-carnet-id', space.id);
  workspaceEl.setAttribute('data-carnet-tone', toneId);
  workspaceEl.setAttribute('data-readonly', readOnly ? 'true' : 'false');

  const wsHeader = mkEl(doc, 'header', 'cami-workspace-header');
  const titleRow = mkEl(doc, 'div', 'cami-workspace-title-row');
  const titleEl = mkEl(doc, 'h1', 'cami-workspace-title', space.name);
  titleRow.appendChild(titleEl);
  if (readOnly) {
    const ro = mkEl(doc, 'span', 'cami-badge cami-workspace-readonly-badge', i18nSvc.t('security.readonly_badge'));
    ro.setAttribute('data-readonly-badge', 'true');
    titleRow.appendChild(ro);
  }
  wsHeader.appendChild(titleRow);

  const filtersBar = mkEl(doc, 'div', 'cami-workspace-filters');
  const searchInput = mkEl(doc, 'input', 'cami-field-control cami-workspace-search-input') as HTMLInputElement;
  searchInput.type = 'search';
  searchInput.value = opts.initialSearchQuery;
  searchInput.setAttribute('type', 'search');
  searchInput.setAttribute('data-workspace-search', 'true');
  searchInput.setAttribute('placeholder', i18nSvc.t('workspace.search_placeholder'));
  searchInput.setAttribute('aria-label', i18nSvc.t('workspace.search_placeholder'));

  const cleanups: Array<() => void> = [];
  const shellButtons: ButtonController[] = [];
  const onSearchInput = (): void => { opts.onSearchChange(searchInput.value); };
  searchInput.addEventListener('input', onSearchInput);
  searchInput.addEventListener('change', onSearchInput);
  cleanups.push(() => {
    searchInput.removeEventListener('input', onSearchInput);
    searchInput.removeEventListener('change', onSearchInput);
  });
  filtersBar.appendChild(searchInput);

  let resetBtn: ButtonController | null = null;
  const syncResetButton = (hasFilters: boolean): void => {
    if (hasFilters && !resetBtn) {
      resetBtn = createButton({ label: i18nSvc.t('empty.reset_filters'), variant: 'neutral', doc, onClick: opts.onResetFilters });
      resetBtn.element.setAttribute('data-action', 'reset-filters');
      resetBtn.mount(filtersBar);
    } else if (!hasFilters && resetBtn) {
      resetBtn.unmount();
      resetBtn = null;
    }
  };
  syncResetButton(opts.initialHasFilters);
  wsHeader.appendChild(filtersBar);
  workspaceEl.appendChild(wsHeader);

  let quickInputRef: HTMLInputElement | null = null;
  if (!readOnly && !isPluginView) {
    const quickCreate = mkEl(doc, 'div', 'cami-workspace-quick-create');
    const quickInput = mkEl(doc, 'input', 'cami-field-control cami-workspace-quick-create-input') as HTMLInputElement;
    quickInput.type = 'text';
    quickInput.setAttribute('type', 'text');
    quickInput.setAttribute('data-quick-create-input', 'true');
    quickInput.setAttribute('placeholder', i18nSvc.t('workspace.quick_create_placeholder'));
    quickInput.setAttribute('aria-label', i18nSvc.t('workspace.quick_create_placeholder'));
    quickInputRef = quickInput;
    const quickErr = mkEl(doc, 'p', 'cami-workspace-quick-create-error');
    quickErr.setAttribute('data-quick-create-error', 'true');

    let inFlight = false;
    let submitSeq = 0;
    const addBtn = createButton({ label: `+ ${i18nSvc.t('action.new_element')}`, variant: 'primary', doc, onClick: () => { void submitQuickCreate(); } });
    addBtn.element.setAttribute('data-action', 'quick-create-submit');

    const submitQuickCreate = async (): Promise<void> => {
      if (inFlight) return;
      const title = quickInput.value.trim();
      if (!title) {
        quickInput.setAttribute('aria-invalid', 'true');
        quickErr.textContent = i18nSvc.t('field.required_error');
        return;
      }
      quickInput.removeAttribute('aria-invalid');
      quickErr.textContent = '';
      inFlight = true;
      addBtn.setDisabled(true);
      try {
        const ts = opts.nowFn();
        const actorId = opts.getActorUserId();
        const record: CanonicalRecord = {
          id: generateUuidV7(ts),
          ownerCarnetId: space.id,
          parentId: null,
          kind: opts.activeTableId ? `tbl_${opts.activeTableId}` : 'element',
          rankKey: 'n',
          title,
          timeMode: 'none',
          startLocal: null,
          endLocal: null,
          startTz: null,
          endTz: null,
          startUtcMs: null,
          endUtcMs: null,
          dueLocal: null,
          dueUtcMs: null,
          reminders: [],
          statusCode: defaultStatus,
          priorityCode: defaultPriority,
          facets: {},
          fieldHlc: {},
          vaultScope: null,
          encryptedPayload: null,
          schemaVersion: 1,
          createdBy: actorId,
          updatedBy: actorId,
          createdAtMs: ts,
          updatedAtMs: ts,
          hlcUpdated: '',
          archivedAtMs: null,
          archivePackId: null,
          sealedHash: null,
          recurrenceOriginKey: null,
          trashedAtMs: null,
          deletedAt: null,
        };
        const token = `quick-create:${space.id}:${++submitSeq}:${ts}`;
        const ok = await opts.onQuickCreate(record, token);
        if (ok) {
          quickInput.value = '';
          quickInput.blur();
        }
      } finally {
        inFlight = false;
        addBtn.setDisabled(false);
      }
    };

    const onInputClear = (): void => {
      if (quickErr.textContent) {
        quickErr.textContent = '';
        quickInput.removeAttribute('aria-invalid');
      }
    };
    const onInputKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        void submitQuickCreate();
      }
    };
    quickInput.addEventListener('input', onInputClear);
    quickInput.addEventListener('keydown', onInputKey as EventListener);
    cleanups.push(() => {
      quickInput.removeEventListener('input', onInputClear);
      quickInput.removeEventListener('keydown', onInputKey as EventListener);
    });
    quickCreate.appendChild(quickInput);
    addBtn.mount(quickCreate);
    shellButtons.push(addBtn);
    quickCreate.appendChild(quickErr);
    workspaceEl.appendChild(quickCreate);
  }

  const bodyHostEl = mkEl(doc, 'div', 'cami-workspace-body-host');
  workspaceEl.appendChild(bodyHostEl);

  return {
    key,
    element: workspaceEl,
    bodyHostEl,
    updateHeader(next): void {
      titleEl.textContent = next.name;
      workspaceEl.setAttribute('data-carnet-tone', next.toneId);
      if (searchInput.value !== next.searchQuery) searchInput.value = next.searchQuery;
      syncResetButton(next.hasFilters);
    },
    focusSearch(): void { searchInput.focus(); },
    focusQuickCreate(): void { quickInputRef?.focus(); },
    unmount(): void {
      resetBtn?.unmount();
      resetBtn = null;
      for (const b of shellButtons) b.unmount();
      for (const fn of cleanups) fn();
      if (workspaceEl.parentNode) workspaceEl.parentNode.removeChild(workspaceEl);
    },
  };
}

export interface RecordsBodyRenderContext {
  readonly doc: Document;
  readonly hostEl: HTMLElement;
  readonly i18nSvc: I18nContract;
  readonly fieldRegistry: FieldRegistryContract<HTMLElement>;
  readonly items: readonly CanonicalRecord[];
  readonly totalCount: number;
  readonly offset: number;
  readonly pageLimit: number;
  readonly schemaSummary: QuerySchemaSummary;
  readonly carnetId: UUIDv7;
  readonly toneId: CarnetToneId;
  readonly readOnly: boolean;
  readonly hasFilters: boolean;
  readonly activeRecordId: string | null;
  readonly selectedIds: ReadonlySet<string>;
  readonly onSelectRecord: (record: CanonicalRecord) => void;
  readonly onToggleStatus: (record: CanonicalRecord, nextStatus: SystemStatusCode) => void;
  readonly onTrashRecord: (record: CanonicalRecord) => void;
  readonly onResetFilters: () => void;
  readonly onFocusQuickCreate: () => void;
  readonly onPageChange: (nextOffset: number) => void;
}

export interface RenderedRecordsBodyHandle {
  dispose(): void;
}

export function renderRecordsBody(ctx: RecordsBodyRenderContext): RenderedRecordsBodyHandle {
  const { doc, hostEl, i18nSvc, items, totalCount, offset, pageLimit, readOnly } = ctx;
  const cards: CardController[] = [];
  const buttons: ButtonController[] = [];
  const badges: BadgeController[] = [];
  let emptyState: EmptyStateController | null = null;
  hostEl.replaceChildren();

  const listWrap = mkEl(doc, 'div', 'cami-workspace-list');
  listWrap.setAttribute('data-workspace-list', 'true');

  if (items.length === 0) {
    emptyState = createEmptyState({
      title: ctx.hasFilters ? i18nSvc.t('empty.filtered_elements') : i18nSvc.t('empty.carnet_elements'),
      actionLabel: ctx.hasFilters ? i18nSvc.t('empty.reset_filters') : i18nSvc.t('empty.create_element'),
      readOnly: ctx.hasFilters ? false : readOnly,
      doc,
      onAction: () => {
        if (ctx.hasFilters) ctx.onResetFilters();
        else ctx.onFocusQuickCreate();
      },
    });
    emptyState.mount(listWrap);
  } else {
    const visibleFields = ctx.schemaSummary.fields.slice(0, 3);
    for (const record of items) {
      const card = createCard({
        title: record.title,
        toneId: ctx.toneId,
        interactive: true,
        hasChildActions: !readOnly,
        doc,
        selected: ctx.selectedIds.has(record.id),
        active: ctx.activeRecordId === record.id,
        onSelect: () => { ctx.onSelectRecord(record); },
      });
      card.element.setAttribute('data-record-id', record.id);
      card.element.setAttribute('data-status-code', record.statusCode);

      const metaRow = mkEl(doc, 'div', 'cami-workspace-card-meta');
      const statusBadge = createBadge({ kind: 'status', status: record.statusCode, doc });
      statusBadge.mount(metaRow);
      badges.push(statusBadge);
      if (record.priorityCode) {
        const prioBadge = createBadge({ kind: 'priority', priority: record.priorityCode, doc });
        prioBadge.mount(metaRow);
        badges.push(prioBadge);
      }
      card.body.appendChild(metaRow);

      if (visibleFields.length > 0) {
        const fieldsRow = mkEl(doc, 'div', 'cami-workspace-card-fields');
        for (const field of visibleFields) {
          const val = readFacetFieldValue(record, field);
          const desc = val !== undefined ? ctx.fieldRegistry.get(field.type) : undefined;
          if (!desc?.render) continue;
          const slot = mkEl(doc, 'div', 'cami-workspace-card-field-slot');
          desc.render(slot, field, val, 'badge');
          fieldsRow.appendChild(slot);
        }
        if (fieldsRow.childNodes.length > 0) card.body.appendChild(fieldsRow);
      }

      if (!readOnly) {
        const rowActions = mkEl(doc, 'div', 'cami-workspace-card-actions');
        const nextStatus: SystemStatusCode = record.statusCode === 'termine' ? 'active' : 'termine';
        const toggleBtn = createButton({
          label: i18nSvc.t(record.statusCode === 'termine' ? 'workspace.reopen_status' : 'workspace.mark_done'),
          variant: 'ghost',
          doc,
          onClick: (ev) => { ev.stopPropagation(); ctx.onToggleStatus(record, nextStatus); },
        });
        toggleBtn.element.setAttribute('data-record-action', 'toggle-status');
        toggleBtn.element.setAttribute('data-target-record-id', record.id);
        toggleBtn.mount(rowActions);

        const trashBtn = createButton({
          label: i18nSvc.t('action.delete'),
          trashIcon: true,
          variant: 'danger',
          doc,
          onClick: (ev) => { ev.stopPropagation(); ctx.onTrashRecord(record); },
        });
        trashBtn.element.setAttribute('data-record-action', 'trash');
        trashBtn.element.setAttribute('data-target-record-id', record.id);
        trashBtn.mount(rowActions);
        buttons.push(toggleBtn, trashBtn);
        card.body.appendChild(rowActions);
      }
      card.mount(listWrap);
      cards.push(card);
    }
  }
  hostEl.appendChild(listWrap);

  if (offset > 0 || offset + items.length < totalCount) {
    const pager = mkEl(doc, 'nav', 'cami-workspace-pagination');
    const prevBtn = createButton({
      label: i18nSvc.t('workspace.page_prev'), variant: 'neutral', disabled: offset <= 0, doc,
      onClick: () => { ctx.onPageChange(Math.max(0, offset - pageLimit)); },
    });
    prevBtn.mount(pager);
    buttons.push(prevBtn);
    pager.appendChild(mkEl(doc, 'span', 'cami-workspace-page-info', i18nSvc.t('workspace.page_info', {
      page: Math.floor(offset / pageLimit) + 1,
      total: Math.max(1, Math.ceil(totalCount / pageLimit)),
    })));
    const nextBtn = createButton({
      label: i18nSvc.t('workspace.page_next'), variant: 'neutral', disabled: offset + items.length >= totalCount, doc,
      onClick: () => { ctx.onPageChange(offset + pageLimit); },
    });
    nextBtn.mount(pager);
    buttons.push(nextBtn);
    hostEl.appendChild(pager);
  }

  return {
    dispose(): void {
      emptyState?.unmount();
      emptyState = null;
      for (const c of cards) c.unmount();
      for (const b of buttons) b.unmount();
      for (const bg of badges) bg.unmount();
      hostEl.replaceChildren();
    },
  };
}

/** Ouvre la modale d'édition rapide du titre d'un élément (action `edit` de `FixedContextActionBar`, `2A`). */
export function openQuickEditTitleModal(opts: {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly currentTitle: string;
  readonly onSave: (nextTitle: string) => Promise<boolean>;
}): ModalController {
  const { doc, stack, i18nSvc } = opts;
  const content = doc.createElement('div') as HTMLDivElement;
  content.className = 'cami-modal-form';
  const footer = doc.createElement('div') as HTMLDivElement;
  footer.className = 'cami-modal-actions';
  let dirty = false;
  const titleField = createField({
    name: 'edit_element_title',
    label: i18nSvc.t('dictionary.core.title.label'),
    value: opts.currentTitle,
    required: true,
    doc,
    onChange: () => { dirty = true; titleField.setError(null); },
  });
  titleField.mount(content);

  let submitting = false;
  const submit = async (): Promise<void> => {
    if (submitting) return;
    const trimmed = String(titleField.getValue()).trim();
    if (!trimmed) { titleField.setError(i18nSvc.t('field.required_error')); return; }
    submitting = true;
    try {
      const ok = await opts.onSave(trimmed);
      if (ok) { dirty = false; await modal.close('programmatic'); }
    } finally {
      submitting = false;
    }
  };

  const cancelBtn = createButton({ label: i18nSvc.t('action.cancel'), variant: 'neutral', doc, onClick: () => { void modal.close('close_button'); } });
  const saveBtn = createButton({ label: i18nSvc.t('action.save'), variant: 'primary', doc, onClick: () => { void submit(); } });
  saveBtn.element.setAttribute('data-action', 'save-quick-edit');
  cancelBtn.mount(footer);
  saveBtn.mount(footer);

  const modal = createModal({
    id: 'cami-modal-quick-edit-record',
    title: i18nSvc.t('action.edit'),
    content,
    footer,
    isFormModal: true,
    isDirty: () => dirty,
    onSaveShortcut: () => { void submit(); },
    doc,
    stack,
    onClose: () => { titleField.unmount(); cancelBtn.unmount(); saveBtn.unmount(); },
  });
  modal.open();
  return modal;
}
