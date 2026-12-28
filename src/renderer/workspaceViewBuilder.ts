/**
 * @file src/renderer/workspaceViewBuilder.ts
 * @description Coquille DOM persistante de l'espace de travail déclaratif (`src/renderer/`) :
 *   en-tête Carnet, recherche sans perte de focus, slot `Affichage & Filtres`, création rapide
 *   anti-double-clic et actions opérationnelles `FixedContextActionBar`.
 */

import type { CarnetToneId, PriorityCode, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { ActionBarItem } from '../ui-kit/actionBar.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { mkEl } from '../ui-kit/domUtils.ts';
import { createBlankCanonicalRecord, readNonEmptyStr } from './rendererHelpers.ts';

export { createBlankCanonicalRecord, type BlankRecordInit } from './rendererHelpers.ts';
export {
  renderRecordsBody,
  type RecordsBodyRenderContext,
  type RenderedRecordsBodyHandle,
} from './workspaceRecordsList.ts';

/** Actions opérationnelles exposées par `FixedContextActionBar`. */
export function createOperationalBarActions(i18nSvc: I18nContract): {
  readonly individualActions: readonly ActionBarItem[];
  readonly batchActions: readonly ActionBarItem[];
} {
  return {
    individualActions: [
      { id: 'edit', label: i18nSvc.t('action.edit'), variant: 'primary', requiresWrite: true },
      { id: 'toggle_done', label: i18nSvc.t('workspace.toggle_done'), variant: 'neutral', requiresWrite: true },
      { id: 'duplicate', label: i18nSvc.t('action.duplicate'), variant: 'neutral', requiresWrite: true },
      { id: 'share', label: i18nSvc.t('action.share'), variant: 'ghost', requiresWrite: false },
      { id: 'archive', label: i18nSvc.t('action.archive'), variant: 'ghost', requiresWrite: true },
      { id: 'delete', label: i18nSvc.t('action.remove'), trashIcon: true, variant: 'danger', requiresWrite: true },
    ],
    batchActions: [
      { id: 'toggle_done', label: i18nSvc.t('workspace.toggle_done'), variant: 'primary', requiresWrite: true },
      { id: 'share', label: i18nSvc.t('action.share'), variant: 'neutral', requiresWrite: false },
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
  readonly filtersSlotEl: HTMLElement;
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

export function createPersistentWorkspaceShell(
  opts: PersistentWorkspaceShellOptions
): PersistentWorkspaceShellHandle {
  const { doc, i18nSvc, space, readOnly, isPluginView } = opts;
  const toneId = readNonEmptyStr(space.payload?.toneId, '1') as CarnetToneId;
  const defaultPriority = readNonEmptyStr(space.payload?.defaultPriority, 'normale') as PriorityCode;
  const defaultStatus = readNonEmptyStr(space.payload?.defaultStatus, 'active') as SystemStatusCode;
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
  const onSearchInput = (): void => {
    opts.onSearchChange(searchInput.value);
  };
  searchInput.addEventListener('input', onSearchInput);
  searchInput.addEventListener('change', onSearchInput);
  cleanups.push(() => {
    searchInput.removeEventListener('input', onSearchInput);
    searchInput.removeEventListener('change', onSearchInput);
  });
  filtersBar.appendChild(searchInput);

  const filtersSlotEl = mkEl(doc, 'div', 'cami-workspace-filters-slot');
  filtersSlotEl.setAttribute('data-filters-panel-slot', 'true');
  filtersBar.appendChild(filtersSlotEl);

  let resetBtn: ButtonController | null = null;
  const syncResetButton = (hasFilters: boolean): void => {
    if (hasFilters && !resetBtn) {
      resetBtn = createButton({
        label: i18nSvc.t('empty.reset_filters'),
        variant: 'neutral',
        doc,
        onClick: opts.onResetFilters,
      });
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
    const addBtn = createButton({
      label: `+ ${i18nSvc.t('action.new_element')}`,
      variant: 'primary',
      doc,
      onClick: () => {
        void submitQuickCreate();
      },
    });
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
        const record = createBlankCanonicalRecord({
          ownerCarnetId: space.id,
          tableId: opts.activeTableId,
          title,
          statusCode: defaultStatus,
          priorityCode: defaultPriority,
          actorId: opts.getActorUserId(),
          timestampMs: ts,
        });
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
    filtersSlotEl,
    bodyHostEl,
    updateHeader(next): void {
      titleEl.textContent = next.name;
      workspaceEl.setAttribute('data-carnet-tone', next.toneId);
      if (searchInput.value !== next.searchQuery) searchInput.value = next.searchQuery;
      syncResetButton(next.hasFilters);
    },
    focusSearch(): void {
      searchInput.focus();
    },
    focusQuickCreate(): void {
      quickInputRef?.focus();
    },
    unmount(): void {
      resetBtn?.unmount();
      resetBtn = null;
      for (const b of shellButtons) b.unmount();
      for (const fn of cleanups) fn();
      if (workspaceEl.parentNode) workspaceEl.parentNode.removeChild(workspaceEl);
    },
  };
}
