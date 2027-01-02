/**
 * @file src/ui-kit/modalSharedCatalogsHelpers.ts
 * @description Helpers UI réutilisables pour la Modale 4 (`C4-3`, `C4-4`) :
 *   - Éditeur de `user_relations[]` ;
 *   - Listes partagées CRUD complètes (Ajouter, Modifier, Supprimer avec `ConfirmDialog`, rollback sur échec) ;
 *   - Garde `inFlight` + `setLoading` + `try/catch` strict (`A4`).
 */

import type { UserRelationItem } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { createButton, type ButtonController } from './button.ts';
import { openConfirmDialog } from './confirmDialog.ts';
import { mkEl } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';
import type { NavigationOverlayStack } from './modalStack.ts';

export interface CatalogTaskRunner {
  isBusy(): boolean;
  run<T>(
    btn: ButtonController | null,
    task: () => T | Promise<T>,
    onError?: (msg: string) => void
  ): Promise<{ ok: true; value: T } | { ok: false }>;
}

export function createCatalogTaskRunner(
  t: I18nContract,
  showError: (msg: string | null) => void,
  isClosed: () => boolean
): CatalogTaskRunner {
  let busy = false;
  return {
    isBusy: () => busy,
    async run<T>(btn: ButtonController | null, task: () => T | Promise<T>, onError?: (msg: string) => void) {
      if (busy || isClosed()) return { ok: false as const };
      busy = true;
      showError(null);
      btn?.setLoading(true);
      try {
        const value = await task();
        return { ok: true as const, value };
      } catch (err) {
        const msg = err instanceof Error && err.message.trim() ? err.message.trim() : t.t('modal4.save_error_inline');
        if (!isClosed()) {
          showError(msg);
          onError?.(msg);
        }
        return { ok: false as const };
      } finally {
        busy = false;
        if (!isClosed()) btn?.setLoading(false);
      }
    },
  };
}

export interface UserRelationsEditorController {
  readonly element: HTMLElement;
  getRelations(): UserRelationItem[];
  setRelations(next: readonly UserRelationItem[]): void;
  refreshRoleOptions(roleTypes: readonly string[], userRoles: readonly string[]): void;
  hasPendingInput(): boolean;
  isModified(): boolean;
  dispose(): void;
}

export function createUserRelationsEditor(params: {
  readonly doc: Document;
  readonly t: I18nContract;
  readonly getRoleOptions: () => readonly string[];
  readonly idPrefix: string;
  readonly onChange: () => void;
}): UserRelationsEditorController {
  const { doc, t, getRoleOptions, idPrefix, onChange } = params;
  let items: UserRelationItem[] = [];
  let baselineJson = '[]';

  const root = mkEl(doc, 'div', 'cami-catalog-relations');
  root.setAttribute('data-user-relations-editor', idPrefix);
  root.appendChild(mkEl(doc, 'h4', 'cami-settings-section-title', t.t('modal4.user_relations_label')));

  const listEl = mkEl(doc, 'ul', 'cami-catalog-relations-list');
  listEl.setAttribute('data-user-relations-list', idPrefix);
  root.appendChild(listEl);

  const controls = mkEl(doc, 'div', 'cami-catalog-relations-controls');
  const fields: FieldController[] = [];
  let rowBtns: ButtonController[] = [];

  const makeSelectOptions = (roleTypes: readonly string[]) => [
    { value: '', label: '—' },
    ...roleTypes.map((r) => ({ value: r, label: r })),
  ];

  const typeField = createField({
    name: `${idPrefix}_rel_type`,
    label: t.t('modal4.user_relations_role_type'),
    control: 'select',
    value: '',
    doc,
    options: makeSelectOptions(getRoleOptions()),
  });
  typeField.mount(controls);
  fields.push(typeField);

  const labelField = createField({
    name: `${idPrefix}_rel_label`,
    label: t.t('modal4.user_relations_role_custom'),
    doc,
    onInput: () => onChange(),
  });
  labelField.mount(controls);
  fields.push(labelField);

  const renderList = (): void => {
    for (const b of rowBtns) b.unmount();
    rowBtns = [];
    listEl.replaceChildren();
    items.forEach((rel, idx) => {
      const li = mkEl(doc, 'li', 'cami-catalog-relation-row');
      li.setAttribute('data-user-relation-index', String(idx));
      const text = rel.roleLabel || rel.roleTypeId;
      li.appendChild(mkEl(doc, 'span', undefined, text));
      const rmBtn = createButton({
        label: '×',
        variant: 'ghost',
        ariaLabel: t.t('modal4.user_relations_remove_aria', { label: text }),
        doc,
        onClick: () => {
          items = items.filter((_, i) => i !== idx);
          renderList();
          onChange();
        },
      });
      rmBtn.element.setAttribute('data-action', 'remove-user-relation');
      rmBtn.mount(li);
      rowBtns.push(rmBtn);
      listEl.appendChild(li);
    });
  };

  const addBtn = createButton({
    label: t.t('modal4.user_relations_add'),
    variant: 'neutral',
    doc,
    onClick: () => {
      const custom = String(labelField.getValue()).trim();
      const selected = String(typeField.getValue()).trim();
      const roleLabel = custom || selected;
      if (!roleLabel) return;
      items = [...items, { roleTypeId: selected || 'custom', roleLabel }];
      typeField.setValue('');
      labelField.setValue('');
      renderList();
      onChange();
    },
  });
  addBtn.element.setAttribute('data-action', 'add-user-relation');
  addBtn.mount(controls);
  root.appendChild(controls);
  renderList();

  return {
    element: root,
    getRelations: () => items.map((r) => ({ ...r })),
    setRelations(next) {
      items = next.map((r) => ({ ...r }));
      baselineJson = JSON.stringify(items);
      typeField.setValue('');
      labelField.setValue('');
      renderList();
    },
    refreshRoleOptions(roleTypes, userRoles) {
      const sel = typeField.control as HTMLSelectElement;
      const prev = sel.value;
      const merged = Array.from(new Set([...roleTypes, ...userRoles].map((x) => x.trim()).filter(Boolean)));
      sel.replaceChildren();
      for (const optDef of makeSelectOptions(merged)) {
        const opt = mkEl(doc, 'option', undefined, optDef.label) as HTMLOptionElement;
        opt.value = optDef.value;
        sel.appendChild(opt);
      }
      sel.value = prev;
    },
    hasPendingInput: () =>
      String(labelField.getValue()).trim().length > 0 || String(typeField.getValue()).trim().length > 0,
    isModified: () => JSON.stringify(items) !== baselineJson,
    dispose() {
      for (const b of rowBtns) b.unmount();
      rowBtns = [];
      addBtn.unmount();
      for (const f of fields) f.unmount();
      root.replaceChildren();
    },
  };
}

export interface CrudSharedListController {
  readonly element: HTMLElement;
  isDirty(): boolean;
  dispose(): void;
}

export function mountCrudSharedList(params: {
  readonly doc: Document;
  readonly t: I18nContract;
  readonly stack: NavigationOverlayStack;
  readonly runner: CatalogTaskRunner;
  readonly listAttr: string;
  readonly titleKey: string;
  readonly inputName: string;
  readonly labelKey: string;
  readonly addBtnKey: string;
  readonly addActionAttr: string;
  readonly items: string[];
  readonly persist: () => void | boolean | Promise<void | boolean>;
  readonly onListsMutated?: () => void;
  readonly showError: (msg: string | null) => void;
}): CrudSharedListController {
  const { doc, t, stack, runner, items, listAttr } = params;
  const wrap = mkEl(doc, 'section', 'cami-settings-section');
  wrap.appendChild(mkEl(doc, 'h3', 'cami-settings-section-title', t.t(params.titleKey)));

  const ul = mkEl(doc, 'ul', 'cami-catalog-list');
  ul.setAttribute('data-shared-list', listAttr);
  wrap.appendChild(ul);

  const inputField = createField({
    name: params.inputName,
    label: t.t(params.labelKey),
    doc,
    onChange: () => inputField.setError(null),
  });
  inputField.mount(wrap);

  const btnRow = mkEl(doc, 'div', 'cami-catalog-form-actions');
  let editingIndex: number | null = null;
  let rowButtons: ButtonController[] = [];

  let submitBtn!: ButtonController;
  let cancelEditBtn!: ButtonController;

  const syncEditControls = (): void => {
    submitBtn.setLabel(t.t(editingIndex !== null ? 'modal4.save_changes' : params.addBtnKey));
    if (editingIndex !== null) cancelEditBtn.element.removeAttribute('hidden');
    else cancelEditBtn.element.setAttribute('hidden', '');
  };

  const resetEdit = (): void => {
    editingIndex = null;
    inputField.setValue('');
    inputField.setError(null);
    syncEditControls();
  };

  const commitPersist = async (rollback: () => void, btn: ButtonController | null): Promise<boolean> => {
    const outcome = await runner.run(btn, () => params.persist());
    if (!outcome.ok || outcome.value === false) {
      rollback();
      if (outcome.ok && outcome.value === false) {
        params.showError(t.t('modal4.save_error_inline'));
      }
      render();
      return false;
    }
    params.onListsMutated?.();
    render();
    return true;
  };

  const render = (): void => {
    for (const b of rowButtons) b.unmount();
    rowButtons = [];
    ul.replaceChildren();
    if (items.length === 0) {
      ul.appendChild(mkEl(doc, 'li', 'cami-catalog-empty', t.t('modal4.empty_list')));
      return;
    }
    items.forEach((val, idx) => {
      const li = mkEl(doc, 'li', 'cami-catalog-row');
      li.setAttribute('data-shared-item-index', String(idx));
      li.appendChild(mkEl(doc, 'span', 'cami-catalog-row-label', val));
      const acts = mkEl(doc, 'div', 'cami-catalog-row-actions');
      const editBtn = createButton({
        label: t.t('modal4.edit_action'),
        variant: 'ghost',
        ariaLabel: t.t('modal4.edit_list_item_aria', { label: val }),
        doc,
        onClick: () => {
          editingIndex = idx;
          inputField.setValue(val);
          inputField.setError(null);
          syncEditControls();
        },
      });
      editBtn.element.setAttribute('data-action', 'edit-list-item');
      editBtn.mount(acts);
      rowButtons.push(editBtn);

      const delBtn = createButton({
        label: t.t('modal4.delete_action'),
        variant: 'danger',
        ariaLabel: t.t('modal4.delete_list_item_aria', { label: val }),
        doc,
        onClick: () => {
          if (runner.isBusy()) return;
          void (async () => {
            const ok = await openConfirmDialog({
              title: t.t('modal4.delete_list_confirm_title'),
              message: t.t('modal4.delete_list_confirm_msg', { label: val }),
              destructive: true,
              doc,
              stack,
            });
            if (!ok) return;
            const prev = [...items];
            items.splice(idx, 1);
            const persisted = await commitPersist(() => {
              items.splice(0, items.length, ...prev);
            }, delBtn);
            if (persisted && editingIndex === idx) resetEdit();
          })();
        },
      });
      delBtn.element.setAttribute('data-action', 'delete-list-item');
      delBtn.mount(acts);
      rowButtons.push(delBtn);

      li.appendChild(acts);
      ul.appendChild(li);
    });
  };

  submitBtn = createButton({
    label: t.t(params.addBtnKey),
    variant: 'neutral',
    doc,
    onClick: () => {
      if (runner.isBusy()) return;
      const v = String(inputField.getValue()).trim();
      if (!v) {
        inputField.setError(t.t('modal4.required_list_item_error'));
        return;
      }
      const dup = items.some((x, i) => i !== editingIndex && x.toLowerCase() === v.toLowerCase());
      if (dup) {
        inputField.setError(t.t('modal4.duplicate_list_item_error'));
        return;
      }
      inputField.setError(null);
      const prev = [...items];
      if (editingIndex !== null) items[editingIndex] = v;
      else items.push(v);
      void commitPersist(() => {
        items.splice(0, items.length, ...prev);
      }, submitBtn).then((ok) => {
        if (ok) resetEdit();
      });
    },
  });
  submitBtn.element.setAttribute('data-action', params.addActionAttr);
  submitBtn.mount(btnRow);

  cancelEditBtn = createButton({
    label: t.t('modal4.cancel_edit'),
    variant: 'ghost',
    doc,
    onClick: () => resetEdit(),
  });
  cancelEditBtn.element.setAttribute('data-action', 'cancel-list-edit');
  cancelEditBtn.element.setAttribute('hidden', '');
  cancelEditBtn.mount(btnRow);

  wrap.appendChild(btnRow);
  render();

  return {
    element: wrap,
    isDirty: () => editingIndex !== null || String(inputField.getValue()).trim().length > 0,
    dispose() {
      for (const b of rowButtons) b.unmount();
      rowButtons = [];
      submitBtn.unmount();
      cancelEditBtn.unmount();
      inputField.unmount();
      wrap.replaceChildren();
    },
  };
}

export function renderCatalogEntityRows(params: {
  readonly doc: Document;
  readonly t: I18nContract;
  readonly listEl: HTMLElement;
  readonly rowBtns: ButtonController[];
  readonly items: readonly { readonly id: string; readonly name: string; readonly summary: string }[];
  readonly editAction: string;
  readonly deleteAction: string;
  readonly editAriaKey: string;
  readonly deleteAriaKey: string;
  readonly onEdit: (id: string) => void;
  readonly onDelete: (id: string, name: string) => void;
}): void {
  const { doc, t, listEl, rowBtns, items } = params;
  for (const b of rowBtns) b.unmount();
  rowBtns.length = 0;
  listEl.replaceChildren();
  if (items.length === 0) {
    listEl.appendChild(mkEl(doc, 'li', 'cami-catalog-empty', t.t('modal4.empty_list')));
    return;
  }
  for (const item of items) {
    const li = mkEl(doc, 'li', 'cami-catalog-row');
    li.setAttribute('data-catalog-item-id', item.id);
    li.appendChild(mkEl(doc, 'span', 'cami-catalog-row-label', item.summary));
    const acts = mkEl(doc, 'div', 'cami-catalog-row-actions');
    const editBtn = createButton({
      label: t.t('modal4.edit_action'),
      variant: 'ghost',
      ariaLabel: t.t(params.editAriaKey, { name: item.name }),
      doc,
      onClick: () => params.onEdit(item.id),
    });
    editBtn.element.setAttribute('data-action', params.editAction);
    editBtn.mount(acts);
    rowBtns.push(editBtn);

    const delBtn = createButton({
      label: t.t('modal4.delete_action'),
      variant: 'danger',
      ariaLabel: t.t(params.deleteAriaKey, { name: item.name }),
      doc,
      onClick: () => params.onDelete(item.id, item.name),
    });
    delBtn.element.setAttribute('data-action', params.deleteAction);
    delBtn.mount(acts);
    rowBtns.push(delBtn);

    li.appendChild(acts);
    listEl.appendChild(li);
  }
}

export function renderAffiliationCheckboxes(params: {
  readonly doc: Document;
  readonly t: I18nContract;
  readonly host: HTMLElement;
  readonly entities: readonly { readonly id: string; readonly facet: { readonly legalName?: string } }[];
  readonly selectedIds: Set<string>;
}): void {
  const { doc, t, host, entities, selectedIds } = params;
  host.replaceChildren();
  if (entities.length === 0) {
    host.appendChild(mkEl(doc, 'p', 'cami-field-help', t.t('modal4.no_affiliation')));
    return;
  }
  for (const e of entities) {
    const label = mkEl(doc, 'label', 'cami-catalog-affiliation-option');
    const chk = doc.createElement('input') as HTMLInputElement;
    chk.type = 'checkbox';
    chk.setAttribute('type', 'checkbox');
    chk.value = e.id;
    chk.checked = selectedIds.has(e.id);
    chk.setAttribute('data-affiliation-checkbox', e.id);
    chk.addEventListener('change', () => {
      if (chk.checked) selectedIds.add(e.id);
      else selectedIds.delete(e.id);
    });
    label.appendChild(chk);
    label.appendChild(mkEl(doc, 'span', undefined, e.facet.legalName ?? t.t('modal4.default_entity')));
    host.appendChild(label);
  }
}
