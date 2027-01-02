/**
 * @file src/renderer/shellQuickModalHelpers.ts
 * @description Helpers de modales rapides du shell extraits de `shellBackupHelpers.ts` (`C6-3`) :
 *   nomination rapide Carnet `#1`, choix First-Run et chargement des référentiels partagés.
 */

import type { I18nContract } from '../contracts/workers.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { createField, type FieldController } from '../ui-kit/field.ts';
import { createModal, type ModalController } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { listRegisteredTemplates } from './templateRegistry.ts';

export interface OpenQuickCarnetPromptOptions<T> {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18n: I18nContract;
  readonly onSubmit: (name: string, templateId?: string | null) => Promise<T | null>;
  readonly onTrack: (modal: ModalController) => void;
  readonly onUntrack: (modal: ModalController) => void;
}

/** Ouvre la modale rapide de nomination et choix du modèle d'un nouveau Carnet (`C4-14`). */
export function openQuickCarnetPrompt<T>(opts: OpenQuickCarnetPromptOptions<T>): Promise<T | null> {
  const { doc, stack, i18n: i18nSvc } = opts;
  return new Promise<T | null>((resolve) => {
    let resolved = false;
    const done = (val: T | null): void => {
      if (resolved) {
        return;
      }
      resolved = true;
      resolve(val);
    };
    const content = doc.createElement('div') as HTMLDivElement;
    content.className = 'cami-modal-form';
    const footer = doc.createElement('div') as HTMLDivElement;
    footer.className = 'cami-modal-actions';
    const nameField = createField({
      name: 'quick_carnet_name',
      label: i18nSvc.t('modal3.carnet_name'),
      value: i18nSvc.t('workspace.default_carnet_name'),
      required: true,
      doc,
      onChange: () => nameField.setError(null),
    });
    nameField.mount(content);
    const templates = listRegisteredTemplates();
    let templateField: FieldController | null = null;
    if (templates.length > 0) {
      templateField = createField({
        name: 'quick_carnet_template',
        label: i18nSvc.t('modal3.template_selector_label'),
        control: 'select',
        value: templates[0].templateId,
        doc,
        options: [
          ...templates.map((tpl) => ({
            value: tpl.templateId,
            label: tpl.titleKey ? i18nSvc.t(tpl.titleKey) : tpl.templateId,
          })),
          { value: '', label: i18nSvc.t('modal3.template_blank_option') },
        ],
      });
      templateField.mount(content);
    }
    const submit = async (): Promise<void> => {
      const val = String(nameField.getValue()).trim();
      if (!val) {
        nameField.setError(i18nSvc.t('field.required_error'));
        return;
      }
      const chosenTpl = templateField ? (String(templateField.getValue()).trim() || null) : undefined;
      const created = await opts.onSubmit(val, chosenTpl);
      await modal.close('programmatic');
      done(created);
    };
    const cancelBtn = createButton({
      label: i18nSvc.t('action.cancel'),
      variant: 'neutral',
      doc,
      onClick: () => void modal.close('close_button'),
    });
    const saveBtn = createButton({
      label: i18nSvc.t('action.save'),
      variant: 'primary',
      doc,
      onClick: () => void submit(),
    });
    saveBtn.element.setAttribute('data-action', 'create-quick-carnet-save');
    cancelBtn.mount(footer);
    saveBtn.mount(footer);
    const modal = createModal({
      id: 'cami-modal-quick-carnet',
      title: i18nSvc.t('workspace.quick_carnet_title'),
      content,
      footer,
      isFormModal: true,
      isDirty: () => false,
      onSaveShortcut: () => void submit(),
      doc,
      stack,
      onClose: () => {
        opts.onUntrack(modal);
        nameField.unmount();
        templateField?.unmount();
        cancelBtn.unmount();
        saveBtn.unmount();
        done(null);
      },
    });
    modal.open();
    opts.onTrack(modal);
  });
}

export interface OpenFirstRunChoiceModalOptions {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18n: I18nContract;
  readonly onChooseZip: () => void | Promise<void>;
  readonly onChooseLocalSync: () => void | Promise<void>;
  readonly onChooseDriveSync: () => void | Promise<void>;
  readonly onTrack: (modal: ModalController) => void;
  readonly onUntrack: (modal: ModalController) => void;
}

/** Modale de choix First-Run : archive `.zip` ou synchronisation (`Dossier local / SAF` / `Google Drive`). */
export function openFirstRunChoiceModal(opts: OpenFirstRunChoiceModalOptions): ModalController {
  const { doc, stack, i18n: i18nSvc } = opts;
  const content = doc.createElement('div') as HTMLDivElement;
  content.className = 'cami-modal-form';
  const desc = doc.createElement('p');
  desc.textContent = i18nSvc.t('sync.first_run_choice_desc');
  content.appendChild(desc);
  const footer = doc.createElement('div') as HTMLDivElement;
  footer.className = 'cami-modal-actions';
  const btns: ButtonController[] = [];
  let modal!: ModalController;
  const addChoice = (
    id: string,
    key: string,
    variant: 'primary' | 'neutral',
    fn: () => void | Promise<void>
  ): void => {
    const btn = createButton({
      label: i18nSvc.t(key),
      variant,
      doc,
      onClick: () => {
        let pending: void | Promise<void>;
        try {
          pending = fn();
        } catch {
          pending = undefined;
        }
        void modal.close('programmatic');
        void Promise.resolve(pending).catch(() => undefined);
      },
    });
    btn.element.setAttribute('data-first-run-choice', id);
    btn.mount(content);
    btns.push(btn);
  };
  addChoice('zip', 'sync.first_run_choice_zip', 'primary', opts.onChooseZip);
  addChoice('local-sync', 'sync.first_run_choice_local', 'neutral', opts.onChooseLocalSync);
  addChoice('drive-sync', 'sync.first_run_choice_drive', 'neutral', opts.onChooseDriveSync);
  const cancelBtn = createButton({
    label: i18nSvc.t('action.cancel'),
    variant: 'neutral',
    doc,
    onClick: () => void modal.close('close_button'),
  });
  cancelBtn.mount(footer);
  btns.push(cancelBtn);
  modal = createModal({
    id: 'cami-modal-first-run-restore-sync',
    title: i18nSvc.t('sync.first_run_choice_title'),
    content,
    footer,
    isFormModal: false,
    doc,
    stack,
    onClose: () => {
      opts.onUntrack(modal);
      for (const b of btns) {
        b.unmount();
      }
    },
  });
  modal.open();
  opts.onTrack(modal);
  return modal;
}

export interface SharedCatalogLinkLike {
  readonly targetId: string;
}

export interface SharedCatalogRecordLike {
  readonly id: string;
  readonly title: string;
  readonly facets?: Record<string, unknown>;
}

export function extractNonEmptyStrList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.length > 0) : [];
}

export async function loadSharedCatalogsSnapshot(params: {
  readonly listRecords: (kind: 'person_physical' | 'person_legal') => Promise<readonly SharedCatalogRecordLike[]>;
  readonly queryAffiliations: (recordId: string) => Promise<readonly SharedCatalogLinkLike[]>;
  readonly getListsPayload: () => Promise<Record<string, unknown> | undefined>;
}) {
  const [ppItems, plItems, listsPayload] = await Promise.all([
    params.listRecords('person_physical'),
    params.listRecords('person_legal'),
    params.getListsPayload(),
  ]);
  const isObj = (x: unknown): x is Record<string, unknown> =>
    x !== null && typeof x === 'object' && !Array.isArray(x);
  const physicalPersons = await Promise.all(
    ppItems.map(async (r) => ({
      id: r.id,
      facet: isObj(r.facets?.annuaire) ? r.facets.annuaire : { firstName: r.title },
      affiliatedEntityIds: (await params.queryAffiliations(r.id)).map((l) => l.targetId),
    }))
  );
  const legalEntities = plItems.map((r) => ({
    id: r.id,
    facet: isObj(r.facets?.annuaire) ? r.facets.annuaire : { legalName: r.title },
  }));
  return {
    physicalPersons,
    legalEntities,
    carnetCategories: extractNonEmptyStrList(listsPayload?.carnetCategories),
    icsRecipients: extractNonEmptyStrList(listsPayload?.icsRecipients),
  };
}
