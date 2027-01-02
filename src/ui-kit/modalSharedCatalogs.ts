/**
 * @file src/ui-kit/modalSharedCatalogs.ts
 * @description Modale 4 — Référentiels partagés (`'shared'`, `C4-3`, `C4-4`) :
 *   4 onglets (Personnes physiques, Personnes morales, Catégories de Carnets, Destinataires .ics),
 *   CRUD complet avec ConfirmDialog, multi-affiliations N-à-N, `user_relations[]`,
 *   listes partagées (*types de rôles d'acteurs*, *rôles utilisateur*, *lieux*), garde `isDirty`,
 *   zéro ID factice `pp-*`/`pl-*`.
 */

import type { LegalEntityFacet, PhysicalPersonFacet } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import type { ButtonController } from './button.ts';
import { openConfirmDialog } from './confirmDialog.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import type { FieldController } from './field.ts';
import { createModal, type ModalController } from './modal.ts';
import { addKitButton, buildTabInterface, mountKitField } from './modalCarnetTypes.ts';
import {
  createCatalogTaskRunner,
  createUserRelationsEditor,
  mountCrudSharedList,
  renderAffiliationCheckboxes,
  renderCatalogEntityRows,
  type CrudSharedListController,
} from './modalSharedCatalogsHelpers.ts';
import { navigationOverlayStack, type NavigationOverlayStack, type OverlayCloseReason } from './modalStack.ts';

export interface PhysicalPersonRecord {
  readonly id: string;
  readonly facet: PhysicalPersonFacet;
  readonly affiliatedEntityIds?: readonly string[];
}

export interface LegalEntityRecord {
  readonly id: string;
  readonly facet: LegalEntityFacet;
}

export interface SharedCatalogListsPayload {
  carnetCategories: string[];
  icsRecipients: string[];
  actorRoleTypes: string[];
  userRoles: string[];
  places: string[];
}

export interface SharedCatalogsData {
  readonly physicalPersons: readonly PhysicalPersonRecord[];
  readonly legalEntities: readonly LegalEntityRecord[];
  readonly carnetCategories: readonly string[];
  readonly icsRecipients: readonly string[];
  readonly actorRoleTypes?: readonly string[];
  readonly userRoles?: readonly string[];
  readonly places?: readonly string[];
}

export interface SharedCatalogsModalOptions {
  readonly catalogs: SharedCatalogsData;
  readonly onAddPhysicalPerson?: (
    facet: PhysicalPersonFacet,
    affiliatedEntityIds: string[]
  ) => void | string | false | Promise<void | string | false>;
  readonly onUpdatePhysicalPerson?: (
    id: string,
    facet: PhysicalPersonFacet,
    affiliatedEntityIds: string[]
  ) => void | boolean | Promise<void | boolean>;
  readonly onDeletePhysicalPerson?: (id: string) => void | boolean | Promise<void | boolean>;
  readonly onAddLegalEntity?: (
    facet: LegalEntityFacet
  ) => void | string | false | Promise<void | string | false>;
  readonly onUpdateLegalEntity?: (
    id: string,
    facet: LegalEntityFacet
  ) => void | boolean | Promise<void | boolean>;
  readonly onDeleteLegalEntity?: (id: string) => void | boolean | Promise<void | boolean>;
  readonly onUpdateSharedLists?: (
    next: SharedCatalogListsPayload
  ) => void | boolean | Promise<void | boolean>;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

/** Modale 4 — Référentiels partagés (portée partagée, CRUD complet, zéro Ressources partagées). */
export function openSharedCatalogsModal(options: SharedCatalogsModalOptions): ModalController {
  const doc = resolveDoc(options.doc, 'openSharedCatalogsModal');
  const t = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;

  const persons: PhysicalPersonRecord[] = options.catalogs.physicalPersons.map((p) => ({
    ...p,
    affiliatedEntityIds: [...(p.affiliatedEntityIds ?? [])],
  }));
  const entities: LegalEntityRecord[] = [...options.catalogs.legalEntities];
  const carnetCategories = [...options.catalogs.carnetCategories];
  const icsRecipients = [...options.catalogs.icsRecipients];
  const actorRoleTypes = [...(options.catalogs.actorRoleTypes ?? [])];
  const userRoles = [...(options.catalogs.userRoles ?? [])];
  const places = [...(options.catalogs.places ?? [])];

  const content = mkEl(doc, 'div', 'cami-modal-form') as HTMLDivElement;
  const footer = mkEl(doc, 'div', 'cami-modal-actions') as HTMLDivElement;
  const errorEl = mkEl(doc, 'p', 'cami-callout-explain') as HTMLParagraphElement;
  errorEl.setAttribute('role', 'alert');
  errorEl.setAttribute('data-catalog-error', 'true');
  errorEl.setAttribute('hidden', '');

  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];
  let rowBtns: ButtonController[] = [];
  const listControllers: CrudSharedListController[] = [];
  let closed = false;

  const showError = (msg: string | null): void => {
    if (closed) return;
    errorEl.textContent = msg ?? '';
    if (msg) errorEl.removeAttribute('hidden');
    else errorEl.setAttribute('hidden', '');
  };

  const runner = createCatalogTaskRunner(t, showError, () => closed);
  const allRoleOptions = (): string[] => Array.from(new Set([...actorRoleTypes, ...userRoles].map((s) => s.trim()).filter(Boolean)));
  const buildListsSnapshot = (): SharedCatalogListsPayload => ({
    carnetCategories: [...carnetCategories],
    icsRecipients: [...icsRecipients],
    actorRoleTypes: [...actorRoleTypes],
    userRoles: [...userRoles],
    places: [...places],
  });

  // --- Onglet 1 : Personnes physiques (CRUD + multi-affiliations N-à-N + user_relations[]) ---
  const physPanel = mkEl(doc, 'div');
  const physList = mkEl(doc, 'ul', 'cami-catalog-list');
  physList.setAttribute('data-catalog-list', 'person_physical');
  physPanel.appendChild(physList);

  const pFirst = mountKitField(physPanel, fields, { name: 'phys_first', label: t.t('modal4.first_name'), doc, onChange: () => pFirst.setError(null) });
  const pLast = mountKitField(physPanel, fields, { name: 'phys_last', label: t.t('modal4.last_name'), doc, onChange: () => pFirst.setError(null) });
  const pEmail = mountKitField(physPanel, fields, { name: 'phys_email', label: t.t('modal4.email'), doc });
  const pMobile = mountKitField(physPanel, fields, { name: 'phys_mobile', label: t.t('modal4.mobile'), doc });

  const affilSection = mkEl(doc, 'div', 'cami-catalog-affiliations');
  affilSection.setAttribute('data-affiliations-group', 'true');
  affilSection.appendChild(mkEl(doc, 'h4', 'cami-settings-section-title', t.t('modal4.affiliated_entities_label')));
  const affilListHost = mkEl(doc, 'div', 'cami-catalog-affiliations-list');
  affilSection.appendChild(affilListHost);
  physPanel.appendChild(affilSection);

  let selectedAffilIds = new Set<string>();
  let affilBaseline = '';
  let editingPersonId: string | null = null;

  const physRelations = createUserRelationsEditor({
    doc, t, getRoleOptions: allRoleOptions, idPrefix: 'phys', onChange: () => undefined,
  });
  physPanel.appendChild(physRelations.element);

  const renderAffiliations = (): void => {
    renderAffiliationCheckboxes({ doc, t, host: affilListHost, entities, selectedIds: selectedAffilIds });
  };

  let savePersonBtn!: ButtonController;
  let cancelPersonEditBtn!: ButtonController;
  const resetPersonForm = (): void => {
    editingPersonId = null;
    for (const f of [pFirst, pLast, pEmail, pMobile]) f.setValue('');
    pFirst.setError(null);
    selectedAffilIds = new Set<string>();
    affilBaseline = '';
    physRelations.setRelations([]);
    renderAffiliations();
    savePersonBtn.setLabel(t.t('modal4.add_physical_person'));
    cancelPersonEditBtn.element.setAttribute('hidden', '');
  };

  const loadPersonForEdit = (p: PhysicalPersonRecord): void => {
    editingPersonId = p.id;
    pFirst.setValue(p.facet.firstName ?? '');
    pLast.setValue(p.facet.lastName ?? '');
    pEmail.setValue(p.facet.email ?? '');
    pMobile.setValue(p.facet.mobile ?? '');
    pFirst.setError(null);
    selectedAffilIds = new Set(p.affiliatedEntityIds ?? []);
    affilBaseline = Array.from(selectedAffilIds).sort().join('|');
    physRelations.setRelations(p.facet.userRelations ?? []);
    renderAffiliations();
    savePersonBtn.setLabel(t.t('modal4.save_changes'));
    cancelPersonEditBtn.element.removeAttribute('hidden');
  };

  const physActions = mkEl(doc, 'div', 'cami-catalog-form-actions');
  savePersonBtn = addKitButton(doc, physActions, btns, {
    label: t.t('modal4.add_physical_person'),
    variant: 'primary',
    onClick: () => {
      if (runner.isBusy()) return;
      const firstName = String(pFirst.getValue()).trim();
      const lastName = String(pLast.getValue()).trim();
      if (!firstName && !lastName) {
        pFirst.setError(t.t('modal4.required_person_error'));
        return;
      }
      pFirst.setError(null);
      const affIds = Array.from(selectedAffilIds);
      const facet: PhysicalPersonFacet = {
        firstName,
        lastName,
        email: String(pEmail.getValue()).trim() || undefined,
        mobile: String(pMobile.getValue()).trim() || undefined,
        userRelations: physRelations.getRelations(),
      };
      if (editingPersonId !== null) {
        const targetId = editingPersonId;
        void runner.run(savePersonBtn, () => options.onUpdatePhysicalPerson?.(targetId, facet, affIds)).then((res) => {
          if (!res.ok) return;
          if (res.value === false) {
            showError(t.t('modal4.save_error_inline'));
            return;
          }
          const idx = persons.findIndex((x) => x.id === targetId);
          if (idx >= 0) persons[idx] = { id: targetId, facet, affiliatedEntityIds: affIds };
          resetPersonForm();
          renderPersons();
          renderEntities();
        });
        return;
      }
      void runner.run(savePersonBtn, () => options.onAddPhysicalPerson?.(facet, affIds)).then((res) => {
        if (!res.ok) return;
        const persistedId = typeof res.value === 'string' ? res.value.trim() : '';
        if (!persistedId) {
          showError(t.t('modal4.save_error_no_id'));
          return;
        }
        persons.push({ id: persistedId, facet, affiliatedEntityIds: affIds });
        resetPersonForm();
        renderPersons();
        renderEntities();
      });
    },
  }, [['data-action', 'add-physical-person']]);
  cancelPersonEditBtn = addKitButton(doc, physActions, btns, {
    label: t.t('modal4.cancel_edit'),
    variant: 'ghost',
    onClick: () => resetPersonForm(),
  }, [['data-action', 'cancel-physical-edit']]);
  cancelPersonEditBtn.element.setAttribute('hidden', '');
  physPanel.appendChild(physActions);

  // --- Onglet 2 : Personnes morales (CRUD + user_relations[] + compteur affiliés) ---
  const legalPanel = mkEl(doc, 'div');
  const legalList = mkEl(doc, 'ul', 'cami-catalog-list');
  legalList.setAttribute('data-catalog-list', 'person_legal');
  legalPanel.appendChild(legalList);

  const lName = mountKitField(legalPanel, fields, { name: 'legal_name', label: t.t('modal4.legal_name'), required: true, doc, onChange: () => lName.setError(null) });
  const lEmail = mountKitField(legalPanel, fields, { name: 'legal_email', label: t.t('modal4.email'), doc });
  const lPhone = mountKitField(legalPanel, fields, { name: 'legal_phone', label: t.t('modal4.phone'), doc });
  const lWeb = mountKitField(legalPanel, fields, { name: 'legal_web', label: t.t('modal4.website'), doc });

  const legalRelations = createUserRelationsEditor({
    doc, t, getRoleOptions: allRoleOptions, idPrefix: 'legal', onChange: () => undefined,
  });
  legalPanel.appendChild(legalRelations.element);

  let editingLegalId: string | null = null;
  let saveLegalBtn!: ButtonController;
  let cancelLegalEditBtn!: ButtonController;
  const resetLegalForm = (): void => {
    editingLegalId = null;
    for (const f of [lName, lEmail, lPhone, lWeb]) f.setValue('');
    lName.setError(null);
    legalRelations.setRelations([]);
    saveLegalBtn.setLabel(t.t('modal4.add_legal_entity'));
    cancelLegalEditBtn.element.setAttribute('hidden', '');
  };
  const loadLegalForEdit = (e: LegalEntityRecord): void => {
    editingLegalId = e.id;
    lName.setValue(e.facet.legalName ?? '');
    lEmail.setValue(e.facet.email ?? '');
    lPhone.setValue(e.facet.phone ?? '');
    lWeb.setValue(e.facet.website ?? '');
    lName.setError(null);
    legalRelations.setRelations(e.facet.userRelations ?? []);
    saveLegalBtn.setLabel(t.t('modal4.save_changes'));
    cancelLegalEditBtn.element.removeAttribute('hidden');
  };

  const legalActions = mkEl(doc, 'div', 'cami-catalog-form-actions');
  saveLegalBtn = addKitButton(doc, legalActions, btns, {
    label: t.t('modal4.add_legal_entity'),
    variant: 'primary',
    onClick: () => {
      if (runner.isBusy()) return;
      const legalName = String(lName.getValue()).trim();
      if (!legalName) {
        lName.setError(t.t('modal4.required_legal_error'));
        return;
      }
      lName.setError(null);
      const facet: LegalEntityFacet = {
        legalName,
        email: String(lEmail.getValue()).trim() || undefined,
        phone: String(lPhone.getValue()).trim() || undefined,
        website: String(lWeb.getValue()).trim() || undefined,
        userRelations: legalRelations.getRelations(),
      };
      if (editingLegalId !== null) {
        const targetId = editingLegalId;
        void runner.run(saveLegalBtn, () => options.onUpdateLegalEntity?.(targetId, facet)).then((res) => {
          if (!res.ok) return;
          if (res.value === false) {
            showError(t.t('modal4.save_error_inline'));
            return;
          }
          const idx = entities.findIndex((x) => x.id === targetId);
          if (idx >= 0) entities[idx] = { id: targetId, facet };
          resetLegalForm();
          renderEntities();
          renderAffiliations();
        });
        return;
      }
      void runner.run(saveLegalBtn, () => options.onAddLegalEntity?.(facet)).then((res) => {
        if (!res.ok) return;
        const persistedId = typeof res.value === 'string' ? res.value.trim() : '';
        if (!persistedId) {
          showError(t.t('modal4.save_error_no_id'));
          return;
        }
        entities.push({ id: persistedId, facet });
        resetLegalForm();
        renderEntities();
        renderAffiliations();
      });
    },
  }, [['data-action', 'add-legal-entity']]);
  cancelLegalEditBtn = addKitButton(doc, legalActions, btns, {
    label: t.t('modal4.cancel_edit'),
    variant: 'ghost',
    onClick: () => resetLegalForm(),
  }, [['data-action', 'cancel-legal-edit']]);
  cancelLegalEditBtn.element.setAttribute('hidden', '');
  legalPanel.appendChild(legalActions);

  let personRowBtns: ButtonController[] = [];
  let legalRowBtns: ButtonController[] = [];
  const syncRowBtns = (): void => { rowBtns = [...personRowBtns, ...legalRowBtns]; };

  function renderPersons(): void {
    const items = persons.map((p) => {
      const name = `${p.facet.firstName ?? ''} ${p.facet.lastName ?? ''}`.trim() || t.t('modal4.unnamed');
      const rels = (p.facet.userRelations ?? []).map((r) => r.roleLabel || r.roleTypeId).filter(Boolean).join(', ');
      return { id: p.id, name, summary: [name, p.facet.email, p.facet.mobile, rels].filter(Boolean).join(' · ') };
    });
    renderCatalogEntityRows({
      doc, t, listEl: physList, rowBtns: personRowBtns, items,
      editAction: 'edit-physical-person', deleteAction: 'delete-physical-person',
      editAriaKey: 'modal4.edit_person_aria', deleteAriaKey: 'modal4.delete_person_aria',
      onEdit: (id) => {
        const target = persons.find((x) => x.id === id);
        if (target) loadPersonForEdit(target);
      },
      onDelete: (id, name) => {
        if (runner.isBusy()) return;
        void (async () => {
          const ok = await openConfirmDialog({
            title: t.t('modal4.delete_person_confirm_title'),
            message: t.t('modal4.delete_person_confirm_msg', { name }),
            destructive: true, doc, stack,
          });
          if (!ok) return;
          const res = await runner.run(null, () => options.onDeletePhysicalPerson?.(id));
          if (!res.ok) return;
          if (res.value === false) {
            showError(t.t('modal4.save_error_inline'));
            return;
          }
          const idx = persons.findIndex((x) => x.id === id);
          if (idx >= 0) persons.splice(idx, 1);
          if (editingPersonId === id) resetPersonForm();
          renderPersons();
          renderEntities();
        })();
      },
    });
    syncRowBtns();
  }

  function renderEntities(): void {
    const items = entities.map((e) => {
      const count = persons.filter((p) => p.affiliatedEntityIds?.includes(e.id)).length;
      const name = e.facet.legalName ?? t.t('modal4.default_entity');
      const head = [name, e.facet.email].filter(Boolean).join(' · ');
      return { id: e.id, name, summary: `${head} (${t.t('modal4.affiliates_count', { count })})` };
    });
    renderCatalogEntityRows({
      doc, t, listEl: legalList, rowBtns: legalRowBtns, items,
      editAction: 'edit-legal-entity', deleteAction: 'delete-legal-entity',
      editAriaKey: 'modal4.edit_legal_aria', deleteAriaKey: 'modal4.delete_legal_aria',
      onEdit: (id) => {
        const target = entities.find((x) => x.id === id);
        if (target) loadLegalForEdit(target);
      },
      onDelete: (id, name) => {
        if (runner.isBusy()) return;
        void (async () => {
          const ok = await openConfirmDialog({
            title: t.t('modal4.delete_legal_confirm_title'),
            message: t.t('modal4.delete_legal_confirm_msg', { name }),
            destructive: true, doc, stack,
          });
          if (!ok) return;
          const res = await runner.run(null, () => options.onDeleteLegalEntity?.(id));
          if (!res.ok) return;
          if (res.value === false) {
            showError(t.t('modal4.save_error_inline'));
            return;
          }
          const idx = entities.findIndex((x) => x.id === id);
          if (idx >= 0) entities.splice(idx, 1);
          for (let i = 0; i < persons.length; i += 1) {
            const cur = persons[i];
            if (cur.affiliatedEntityIds?.includes(id)) {
              persons[i] = { ...cur, affiliatedEntityIds: cur.affiliatedEntityIds.filter((aid) => aid !== id) };
            }
          }
          selectedAffilIds.delete(id);
          if (editingLegalId === id) resetLegalForm();
          renderEntities();
          renderAffiliations();
        })();
      },
    });
    syncRowBtns();
  }

  renderPersons();
  renderEntities();
  renderAffiliations();

  // --- Onglets 3 & 4 : Catégories de Carnets (+ listes partagées) & Destinataires .ics ---
  const catsPanel = mkEl(doc, 'div');
  const icsPanel = mkEl(doc, 'div');
  const persistLists = () => options.onUpdateSharedLists?.(buildListsSnapshot());
  const refreshRoles = (): void => {
    physRelations.refreshRoleOptions(actorRoleTypes, userRoles);
    legalRelations.refreshRoleOptions(actorRoleTypes, userRoles);
  };
  const addCrudList = (host: HTMLElement, cfg: {
    listAttr: string;
    titleKey: string;
    inputName: string;
    labelKey: string;
    addBtnKey: string;
    addActionAttr: string;
    items: string[];
    onMutated?: () => void;
  }): void => {
    const ctrl = mountCrudSharedList({ doc, t, stack, runner, ...cfg, persist: persistLists, onListsMutated: cfg.onMutated, showError });
    listControllers.push(ctrl);
    host.appendChild(ctrl.element);
  };

  addCrudList(catsPanel, { listAttr: 'categories', titleKey: 'modal4.list_carnet_categories_title', inputName: 'new_carnet_cat', labelKey: 'modal4.new_category', addBtnKey: 'modal4.add_category', addActionAttr: 'add-category', items: carnetCategories });
  addCrudList(catsPanel, { listAttr: 'actor_role_types', titleKey: 'modal4.list_actor_role_types_title', inputName: 'new_actor_role_type', labelKey: 'modal4.new_actor_role_type', addBtnKey: 'modal4.add_actor_role_type', addActionAttr: 'add-actor-role-type', items: actorRoleTypes, onMutated: refreshRoles });
  addCrudList(catsPanel, { listAttr: 'user_roles', titleKey: 'modal4.list_user_roles_title', inputName: 'new_user_role', labelKey: 'modal4.new_user_role', addBtnKey: 'modal4.add_user_role', addActionAttr: 'add-user-role', items: userRoles, onMutated: refreshRoles });
  addCrudList(catsPanel, { listAttr: 'places', titleKey: 'modal4.list_places_title', inputName: 'new_place', labelKey: 'modal4.new_place', addBtnKey: 'modal4.add_place', addActionAttr: 'add-place', items: places });
  addCrudList(icsPanel, { listAttr: 'ics_recipients', titleKey: 'modal4.list_ics_recipients_title', inputName: 'new_ics_recipient', labelKey: 'modal4.new_ics_recipient', addBtnKey: 'modal4.add_ics_recipient', addActionAttr: 'add-ics-recipient', items: icsRecipients });

  buildTabInterface(doc, [
    { id: 'person_physical', label: t.t('modal4.tab_persons_physical'), panel: physPanel },
    { id: 'person_legal', label: t.t('modal4.tab_persons_legal'), panel: legalPanel },
    { id: 'carnet_categories', label: t.t('modal4.tab_carnet_categories'), panel: catsPanel },
    { id: 'ics_recipients', label: t.t('modal4.tab_ics_recipients'), panel: icsPanel },
  ], content);
  content.appendChild(errorEl);

  const isDirty = (): boolean => {
    if (editingPersonId !== null || editingLegalId !== null) return true;
    if ([pFirst, pLast, pEmail, pMobile, lName, lEmail, lPhone, lWeb].some((f) => String(f.getValue()).trim().length > 0)) return true;
    if (Array.from(selectedAffilIds).sort().join('|') !== affilBaseline) return true;
    if (physRelations.hasPendingInput() || physRelations.isModified()) return true;
    if (legalRelations.hasPendingInput() || legalRelations.isModified()) return true;
    return listControllers.some((c) => c.isDirty());
  };

  addKitButton(doc, footer, btns, { label: t.t('action.close'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  const modal = createModal({
    id: 'cami-modal-shared-catalogs',
    title: t.t('modal4.title'),
    scopeBadge: { scope: 'shared' },
    content,
    footer,
    isFormModal: true,
    isDirty,
    onClose: (reason) => {
      closed = true;
      physRelations.dispose();
      legalRelations.dispose();
      for (const c of listControllers) c.dispose();
      for (const f of fields) f.unmount();
      for (const b of [...btns, ...rowBtns]) b.unmount();
      options.onClose?.(reason);
    },
    doc,
    stack,
  });
  modal.open();
  return modal;
}
