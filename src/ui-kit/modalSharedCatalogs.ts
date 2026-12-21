/**
 * @file src/ui-kit/modalSharedCatalogs.ts
 * @description Modale 4 — Référentiels partagés (`'shared'`, 2 Annuaires Personnes physiques
 *   & Personnes morales + Listes partagées inter-Carnets, zéro Ressources partagées)
 *   (`<= 220` l., 0 multi-instructions).
 */

import type { LegalEntityFacet, PhysicalPersonFacet } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import type { ButtonController } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import type { FieldController } from './field.ts';
import { createModal, type ModalController } from './modal.ts';
import { navigationOverlayStack, type NavigationOverlayStack, type OverlayCloseReason } from './modalStack.ts';
import { addKitButton, buildTabInterface, mountKitField } from './modalCarnetTypes.ts';

export interface PhysicalPersonRecord {
  readonly id: string;
  readonly facet: PhysicalPersonFacet;
  readonly affiliatedEntityIds?: readonly string[];
}

export interface LegalEntityRecord {
  readonly id: string;
  readonly facet: LegalEntityFacet;
}

export interface SharedCatalogsData {
  readonly physicalPersons: readonly PhysicalPersonRecord[];
  readonly legalEntities: readonly LegalEntityRecord[];
  readonly carnetCategories: readonly string[];
  readonly icsRecipients: readonly string[];
}

export interface SharedCatalogsModalOptions {
  readonly catalogs: SharedCatalogsData;
  readonly onAddPhysicalPerson?: (facet: PhysicalPersonFacet, affiliatedEntityIds: string[]) => void | string | Promise<void | string>;
  readonly onAddLegalEntity?: (facet: LegalEntityFacet) => void | string | Promise<void | string>;
  readonly onUpdateSharedLists?: (next: { carnetCategories: string[]; icsRecipients: string[] }) => void | Promise<void>;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

function runAsyncCatalogAdd(
  btn: ButtonController,
  action: (() => void | string | Promise<void | string>) | undefined,
  onDone: (returnedId: void | string) => void
): void {
  const res = action?.();
  if (res && typeof (res as Promise<void | string>).then === 'function') {
    btn.setDisabled(true);
    void (res as Promise<void | string>)
      .then((id) => onDone(id))
      .finally(() => btn.setDisabled(false));
  } else {
    onDone(res as void | string);
  }
}

/** Modale 4 — Référentiels partagés (portée partagée, 2 Annuaires + Listes, zéro Ressources partagées). */
export function openSharedCatalogsModal(options: SharedCatalogsModalOptions): ModalController {
  const doc = resolveDoc(options.doc, 'openSharedCatalogsModal');
  const t = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const persons = [...options.catalogs.physicalPersons];
  const entities = [...options.catalogs.legalEntities];
  const categories = [...options.catalogs.carnetCategories];
  const recipients = [...options.catalogs.icsRecipients];
  const content = mkEl(doc, 'div', 'cami-modal-form') as HTMLDivElement;
  const footer = mkEl(doc, 'div', 'cami-modal-actions') as HTMLDivElement;
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];

  const physPanel = mkEl(doc, 'div');
  const physList = mkEl(doc, 'ul');
  physList.setAttribute('data-catalog-list', 'person_physical');
  const renderPersons = (): void => {
    physList.replaceChildren();
    for (const p of persons) {
      const fullName = `${p.facet.firstName ?? ''} ${p.facet.lastName ?? ''}`.trim() || t.t('modal4.unnamed');
      const rel = p.facet.userRelations?.[0]?.roleLabel ?? '';
      physList.appendChild(mkEl(doc, 'li', undefined, [fullName, p.facet.email, p.facet.mobile, rel].filter(Boolean).join(' · ')));
    }
  };
  renderPersons();
  physPanel.appendChild(physList);
  const pFirst = mountKitField(physPanel, fields, { name: 'phys_first', label: t.t('modal4.first_name'), doc, onChange: () => pFirst.setError(null) });
  const pLast = mountKitField(physPanel, fields, { name: 'phys_last', label: t.t('modal4.last_name'), doc, onChange: () => pFirst.setError(null) });
  const pEmail = mountKitField(physPanel, fields, { name: 'phys_email', label: t.t('modal4.email'), doc });
  const pMobile = mountKitField(physPanel, fields, { name: 'phys_mobile', label: t.t('modal4.mobile'), doc });
  const pRel = mountKitField(physPanel, fields, { name: 'phys_rel', label: t.t('modal4.user_relation'), doc });
  const pAffil = mountKitField(physPanel, fields, {
    name: 'phys_affiliated_entity', label: t.t('modal4.affiliated_entity'), control: 'select', value: '', doc,
    options: [{ value: '', label: t.t('modal4.no_affiliation') }, ...entities.map((e) => ({ value: e.id, label: e.facet.legalName ?? t.t('modal4.default_entity') }))],
  });
  const legalPanel = mkEl(doc, 'div');
  const legalList = mkEl(doc, 'ul');
  legalList.setAttribute('data-catalog-list', 'person_legal');
  const renderEntities = (): void => {
    legalList.replaceChildren();
    for (const e of entities) {
      const count = persons.filter((p) => p.affiliatedEntityIds?.includes(e.id)).length;
      const head = [e.facet.legalName ?? t.t('modal4.default_entity'), e.facet.email].filter(Boolean).join(' · ');
      legalList.appendChild(mkEl(doc, 'li', undefined, `${head} (${t.t('modal4.affiliates_count', { count })})`));
    }
  };
  const refreshAffiliationOptions = (): void => {
    const sel = pAffil.control as HTMLSelectElement;
    const prev = sel.value;
    const emptyOpt = mkEl(doc, 'option', undefined, t.t('modal4.no_affiliation')) as HTMLOptionElement;
    emptyOpt.value = '';
    sel.replaceChildren(emptyOpt);
    for (const e of entities) {
      const opt = mkEl(doc, 'option', undefined, e.facet.legalName ?? t.t('modal4.default_entity')) as HTMLOptionElement;
      opt.value = e.id;
      sel.appendChild(opt);
    }
    sel.value = prev;
  };
  const addPersonBtn = addKitButton(doc, physPanel, btns, {
    label: t.t('modal4.add_physical_person'), variant: 'primary',
    onClick: () => {
      if ((addPersonBtn.element as HTMLButtonElement).disabled) return;
      const firstName = String(pFirst.getValue()).trim();
      const lastName = String(pLast.getValue()).trim();
      if (!firstName && !lastName) {
        pFirst.setError(t.t('modal4.required_person_error'));
        return;
      }
      pFirst.setError(null);
      const relVal = String(pRel.getValue()).trim();
      const affId = String(pAffil.getValue()).trim();
      const affIds = affId ? [affId] : [];
      const facet: PhysicalPersonFacet = {
        firstName, lastName, email: String(pEmail.getValue()).trim() || undefined,
        mobile: String(pMobile.getValue()).trim() || undefined,
        userRelations: relVal ? [{ roleTypeId: 'custom', roleLabel: relVal }] : [],
      };
      runAsyncCatalogAdd(addPersonBtn, () => options.onAddPhysicalPerson?.(facet, affIds), (returnedId) => {
        const persistedId = typeof returnedId === 'string' && returnedId.trim().length > 0 ? returnedId.trim() : `pp-${persons.length + 1}`;
        persons.push({ id: persistedId, facet, affiliatedEntityIds: affIds });
        for (const f of [pFirst, pLast, pEmail, pMobile, pRel, pAffil]) f.setValue('');
        renderPersons();
        renderEntities();
      });
    },
  }, [['data-action', 'add-physical-person']]);

  renderEntities();
  legalPanel.appendChild(legalList);
  const lName = mountKitField(legalPanel, fields, { name: 'legal_name', label: t.t('modal4.legal_name'), required: true, doc, onChange: () => lName.setError(null) });
  const lEmail = mountKitField(legalPanel, fields, { name: 'legal_email', label: t.t('modal4.email'), doc });
  const lPhone = mountKitField(legalPanel, fields, { name: 'legal_phone', label: t.t('modal4.phone'), doc });
  const lWeb = mountKitField(legalPanel, fields, { name: 'legal_web', label: t.t('modal4.website'), doc });
  const addLegalBtn = addKitButton(doc, legalPanel, btns, {
    label: t.t('modal4.add_legal_entity'), variant: 'primary',
    onClick: () => {
      if ((addLegalBtn.element as HTMLButtonElement).disabled) return;
      const legalName = String(lName.getValue()).trim();
      if (!legalName) {
        lName.setError(t.t('modal4.required_legal_error'));
        return;
      }
      lName.setError(null);
      const facet: LegalEntityFacet = {
        legalName, email: String(lEmail.getValue()).trim() || undefined,
        phone: String(lPhone.getValue()).trim() || undefined, website: String(lWeb.getValue()).trim() || undefined,
      };
      runAsyncCatalogAdd(addLegalBtn, () => options.onAddLegalEntity?.(facet), (returnedId) => {
        const persistedId = typeof returnedId === 'string' && returnedId.trim().length > 0 ? returnedId.trim() : `pl-${entities.length + 1}`;
        entities.push({ id: persistedId, facet });
        for (const f of [lName, lEmail, lPhone, lWeb]) f.setValue('');
        renderEntities();
        refreshAffiliationOptions();
      });
    },
  }, [['data-action', 'add-legal-entity']]);

  const listsPanel = mkEl(doc, 'div');
  const mountSharedList = (listAttr: string, items: string[], name: string, labelKey: string, btnKey: string, actionAttr: string): void => {
    const ul = mkEl(doc, 'ul');
    ul.setAttribute('data-shared-list', listAttr);
    const renderList = (): void => ul.replaceChildren(...items.map((val) => mkEl(doc, 'li', undefined, val)));
    renderList();
    listsPanel.appendChild(ul);
    const inputField = mountKitField(listsPanel, fields, { name, label: t.t(labelKey), doc });
    addKitButton(doc, listsPanel, btns, {
      label: t.t(btnKey), variant: 'neutral',
      onClick: () => {
        const v = String(inputField.getValue()).trim();
        if (!v || items.some((x) => x.toLowerCase() === v.toLowerCase())) {
          inputField.setValue('');
          return;
        }
        items.push(v);
        inputField.setValue('');
        renderList();
        void options.onUpdateSharedLists?.({ carnetCategories: [...categories], icsRecipients: [...recipients] });
      },
    }, [['data-action', actionAttr]]);
  };
  mountSharedList('categories', categories, 'new_carnet_cat', 'modal4.new_category', 'modal4.add_category', 'add-category');
  mountSharedList('ics_recipients', recipients, 'new_ics_recipient', 'modal4.new_ics_recipient', 'modal4.add_ics_recipient', 'add-ics-recipient');

  buildTabInterface(doc, [
    { id: 'person_physical', label: t.t('modal4.tab_persons_physical'), panel: physPanel },
    { id: 'person_legal', label: t.t('modal4.tab_persons_legal'), panel: legalPanel },
    { id: 'shared_lists', label: t.t('modal4.tab_shared_lists'), panel: listsPanel },
  ], content);

  addKitButton(doc, footer, btns, { label: t.t('action.close'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  const modal = createModal({
    id: 'cami-modal-shared-catalogs', title: t.t('modal4.title'), scopeBadge: { scope: 'shared' }, content, footer,
    onClose: (reason) => {
      for (const f of fields) f.unmount();
      for (const b of btns) b.unmount();
      options.onClose?.(reason);
    },
    doc, stack,
  });
  modal.open();
  return modal;
}
