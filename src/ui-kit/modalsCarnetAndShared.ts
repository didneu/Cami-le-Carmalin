/**
 * @file src/ui-kit/modalsCarnetAndShared.ts
 * @description Modale 3 (Réglages du Carnet actif, `'carnet'`, 5 onglets, 12 briques socles) et
 *   point de réexportation de la Modale 4 (Référentiels partagés, `'shared'`)
 *   (`<= 300` l., `< 15 Ko`, 0 multi-instructions).
 */

import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import type { ButtonController } from './button.ts';
import { openConfirmDialog } from './confirmDialog.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import type { FieldController } from './field.ts';
import { createModal, type ModalController } from './modal.ts';
import { navigationOverlayStack, type NavigationOverlayStack, type OverlayCloseReason } from './modalStack.ts';
import { buildCarnetBaseTabs } from './modalCarnetBaseTabs.ts';
import { createStatusAndCapacityController } from './modalCarnetConfigTabs.ts';
import {
  addKitButton,
  buildTabInterface,
  mountKitField,
  resolveAvailablePrimaryDateField,
  type CarnetBusinessDaysConfig,
  type CarnetCapacityConfig,
  type CarnetDefaultReminderConfig,
  type CarnetSettingsData,
  type CoreBriqueDescriptor,
  type CustomPriorityOption,
  type CustomStatusOption,
  type OptionalModuleOption,
} from './modalCarnetTypes.ts';
import {
  openSharedCatalogsModal,
  type LegalEntityRecord,
  type PhysicalPersonRecord,
  type SharedCatalogListsPayload,
  type SharedCatalogsData,
  type SharedCatalogsModalOptions,
} from './modalSharedCatalogs.ts';

export { openSharedCatalogsModal };
export type {
  CarnetBusinessDaysConfig,
  CarnetCapacityConfig,
  CarnetDefaultReminderConfig,
  CarnetSettingsData,
  CoreBriqueDescriptor,
  CustomPriorityOption,
  CustomStatusOption,
  LegalEntityRecord,
  OptionalModuleOption,
  PhysicalPersonRecord,
  SharedCatalogListsPayload,
  SharedCatalogsData,
  SharedCatalogsModalOptions,
};

/** Liste canonique des 12 briques socles obligatoires (`alwaysActive: true`). */
export const MANDATORY_CORE_BRIQUES: readonly CoreBriqueDescriptor[] = [
  { id: 'wbs', labelKey: 'brique.wbs.label', alwaysActive: true },
  { id: 'statuts', labelKey: 'brique.statuts.label', alwaysActive: true },
  { id: 'filtres', labelKey: 'brique.filtres.label', alwaysActive: true },
  { id: 'medias', labelKey: 'brique.medias.label', alwaysActive: true },
  { id: 'corbeille', labelKey: 'brique.corbeille.label', alwaysActive: true },
  { id: 'archivage', labelKey: 'brique.archivage.label', alwaysActive: true },
  { id: 'annuaires', labelKey: 'brique.annuaires.label', alwaysActive: true },
  { id: 'ics', labelKey: 'brique.ics.label', alwaysActive: true },
  { id: 'deduplication', labelKey: 'brique.deduplication.label', alwaysActive: true },
  { id: 'progress-feedback', labelKey: 'brique.progress_feedback.label', alwaysActive: true },
  { id: 'tableur-impression-html', labelKey: 'brique.tableur_impression_html.label', alwaysActive: true },
  { id: 'interactive-entities', labelKey: 'brique.interactive_entities.label', alwaysActive: true },
] as const;

const MODULE_ALIAS_MAP: Readonly<Record<string, string>> = {
  etats: 'etats_personnalises',
  finances: 'finance',
};

export interface CarnetSettingsModalOptions {
  readonly carnet: CarnetSettingsData;
  readonly readOnly?: boolean;
  readonly devMode?: boolean;
  readonly categories?: readonly { readonly id: string; readonly label: string }[];
  readonly optionalModules?: readonly OptionalModuleOption[];
  readonly onSave: (next: CarnetSettingsData) => void | Promise<void>;
  readonly onOpenTrash?: (carnetId: string) => void;
  readonly onCheckDuplicates?: (carnetId: string) => void;
  readonly onExportCarnet?: (carnetId: string) => void;
  readonly onDeleteCarnet?: (carnetId: string) => void | Promise<void>;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

function normalizeDefaultViewId(raw: string): string {
  const trimmed = raw.trim();
  return !trimmed || trimmed === 'liste' ? 'list' : trimmed;
}

function defaultOptionalModules(enabledSet: ReadonlySet<string>, t: I18nContract): OptionalModuleOption[] {
  const defs: readonly [string, string][] = [
    ['priorites', 'brique.priorites.label'],
    ['categories', 'brique.categories.label'],
    ['recurrences', 'brique.recurrences.label'],
    ['durees', 'brique.durees.label'],
    ['planification-capacite', 'brique.planification_capacite.label'],
    ['etats_personnalises', 'brique.etats_personnalises.label'],
    ['finance', 'brique.finances.label'],
    ['acteurs', 'brique.acteurs.label'],
  ];
  return defs.map(([id, key]) => ({ id, label: t.t(key), enabled: enabledSet.has(id) }));
}

/** Modale 3 — Réglages du Carnet actif (portée Carnet, 5 sous-onglets, verrou Lecture seule). */
export function openCarnetSettingsModal(options: CarnetSettingsModalOptions): ModalController {
  const doc = resolveDoc(options.doc, 'openCarnetSettingsModal');
  const t = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  if (options.readOnly === true || options.carnet.readOnly === true) {
    const blockedEl = mkEl(doc, 'div') as HTMLDivElement;
    blockedEl.setAttribute('data-readonly-blocked', 'true');
    return {
      open: () => {},
      close: () => Promise.resolve(true),
      setDirty: () => {},
      setTitle: () => {},
      isOpen: () => false,
      get element() { return blockedEl; },
      get bodyElement() { return blockedEl; },
    };
  }

  const useCallerModules = Boolean(options.optionalModules);
  const initMods = new Set(
    useCallerModules
      ? options.carnet.enabledModuleIds
      : options.carnet.enabledModuleIds.map((id) => MODULE_ALIAS_MAP[id] ?? id)
  );
  const optModules = options.optionalModules ?? defaultOptionalModules(initMods, t);
  for (const m of optModules) {
    if (m.enabled) initMods.add(m.id);
  }

  let draft: CarnetSettingsData = {
    ...options.carnet,
    defaultViewId: normalizeDefaultViewId(options.carnet.defaultViewId),
    primaryDateField: resolveAvailablePrimaryDateField(
      options.carnet.primaryDateField,
      options.carnet.customFields
    ),
    enabledModuleIds: Array.from(initMods),
  };
  let dirty = false;
  let modalRef: ModalController | null = null;
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];
  const content = mkEl(doc, 'div', 'cami-modal-form') as HTMLDivElement;
  const footer = mkEl(doc, 'div', 'cami-modal-actions') as HTMLDivElement;
  const patchDraft = (patch: Partial<CarnetSettingsData>): void => {
    draft = { ...draft, ...patch };
    dirty = true;
  };
  const baseTabs = buildCarnetBaseTabs({
    doc,
    t,
    categories: options.categories,
    getDraft: () => draft,
    updateDraft: patchDraft,
    onTonePreview: (tid) => modalRef?.element.querySelector('.cami-modal')?.setAttribute('data-carnet-tone', tid),
  });
  const statusAndCap = createStatusAndCapacityController({
    doc,
    t,
    getDraft: () => draft,
    updateDraft: patchDraft,
  });

  // Onglet 4 : Statuts, Priorités, Capacité & Modules (12 briques socles masquées hors devMode)
  const p4 = mkEl(doc, 'div');
  const modSec = mkEl(doc, 'div', 'cami-module-selection');
  modSec.setAttribute('data-module-selection', 'true');
  modSec.appendChild(mkEl(doc, 'h4', undefined, t.t('modal3.module_selection')));
  for (const optMod of optModules) {
    const mf = mountKitField(modSec, fields, {
      name: `mod_${optMod.id}`,
      label: optMod.label,
      control: 'switch',
      value: draft.enabledModuleIds.includes(optMod.id),
      doc,
      onChange: (v) => {
        const nextSet = new Set(draft.enabledModuleIds);
        if (v) nextSet.add(optMod.id);
        else nextSet.delete(optMod.id);
        patchDraft({ enabledModuleIds: Array.from(nextSet) });
        statusAndCap.refreshConditionalSections();
        baseTabs.refreshConditionalFields();
      },
    });
    mf.control.setAttribute('data-optional-module', optMod.id);
  }
  if (options.devMode === true) {
    const devBox = mkEl(doc, 'div', 'cami-dev-mandatory-briques');
    devBox.setAttribute('data-dev-mandatory-briques', 'true');
    devBox.appendChild(mkEl(doc, 'h5', undefined, t.t('modal3.dev_mandatory_heading')));
    for (const coreB of MANDATORY_CORE_BRIQUES) {
      const item = mkEl(doc, 'div', 'cami-dev-brique-row', t.t('modal3.dev_mandatory_readonly', { label: t.t(coreB.labelKey), id: coreB.id }));
      item.setAttribute('data-mandatory-brique', coreB.id);
      devBox.appendChild(item);
    }
    modSec.appendChild(devBox);
  }
  statusAndCap.mountTab4(p4, modSec);

  // Onglet 5 : Actions du Carnet (zéro bouton Archives avant Étape 5)
  const p5 = mkEl(doc, 'div', 'cami-carnet-actions-tab');
  addKitButton(
    doc,
    p5,
    btns,
    { label: t.t('nav.trash'), trashIcon: true, variant: 'neutral', onClick: () => options.onOpenTrash?.(draft.id) },
    [['data-action', 'carnet-trash']]
  );
  addKitButton(
    doc,
    p5,
    btns,
    { label: t.t('action.check_duplicates'), variant: 'neutral', onClick: () => options.onCheckDuplicates?.(draft.id) },
    [['data-action', 'check-duplicates']]
  );
  addKitButton(
    doc,
    p5,
    btns,
    { label: t.t('action.export'), variant: 'neutral', onClick: () => options.onExportCarnet?.(draft.id) },
    [['data-action', 'export-carnet']]
  );
  addKitButton(doc, p5, btns, {
    label: t.t('modal3.delete_carnet'),
    variant: 'danger',
    onClick: () => {
      void (async () => {
        const ok = await openConfirmDialog({
          title: t.t('modal3.delete_carnet'),
          message: t.t('modal3.delete_confirm_msg', { name: draft.name }),
          destructive: true,
          doubleConfirm: true,
          step2Message: t.t('modal3.delete_confirm_step2'),
          doc,
          stack,
        });
        if (ok) {
          await options.onDeleteCarnet?.(draft.id);
          dirty = false;
          await modal.close('programmatic');
        }
      })();
    },
  }, [['data-action', 'delete-carnet']]);

  buildTabInterface(doc, [
    { id: 'identity', label: t.t('modal3.tab_identity'), panel: baseTabs.p1 },
    { id: 'entry_calendars', label: t.t('modal3.tab_entry_calendars'), panel: baseTabs.p2 },
    { id: 'print_exports', label: t.t('modal3.tab_print_exports'), panel: baseTabs.p3 },
    { id: 'statuses_modules', label: t.t('modal3.tab_statuses_modules'), panel: p4 },
    { id: 'actions', label: t.t('modal3.tab_actions'), panel: p5 },
  ], content);

  const submitSave = async (): Promise<void> => {
    const trimmedName = String(baseTabs.nameField.getValue()).trim();
    if (!trimmedName) {
      baseTabs.nameField.setError(t.t('field.required_error'));
      return;
    }
    draft = { ...draft, name: trimmedName };
    await options.onSave(draft);
    dirty = false;
    await modal.close('programmatic');
  };
  addKitButton(doc, footer, btns, { label: t.t('action.cancel'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  addKitButton(doc, footer, btns, { label: t.t('action.save'), variant: 'primary', onClick: () => void submitSave() }, [['data-action', 'save-carnet-settings']]);

  const modal = createModal({
    id: 'cami-modal-carnet-settings',
    title: t.t('modal3.title'),
    scopeBadge: { scope: 'carnet', carnetName: options.carnet.name },
    toneId: draft.toneId,
    content,
    footer,
    isFormModal: true,
    isDirty: () => dirty,
    onSaveShortcut: () => void submitSave(),
    onClose: (reason) => {
      baseTabs.dispose();
      statusAndCap.dispose();
      for (const f of fields) f.unmount();
      for (const b of btns) b.unmount();
      options.onClose?.(reason);
    },
    doc,
    stack,
  });
  modalRef = modal;
  modal.open();
  return modal;
}
