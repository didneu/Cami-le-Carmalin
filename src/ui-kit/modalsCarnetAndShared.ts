/**
 * @file src/ui-kit/modalsCarnetAndShared.ts
 * @description Modale 3 (Réglages du Carnet actif, `'carnet'`, 5 onglets, Option B,
 *   multi-instances Option M1 `C3-14`, gardes A4 `C4-3`) et réexport Modale 4.
 */

import type {
  BriqueConfigTabDescriptor,
  BriqueMountContext,
  BriqueUsageReport,
} from '../contracts/plugins.ts';
import type { UUIDv7 } from '../contracts/core.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { ensureExtendedIconsMounted } from '../theme/icons.ts';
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
  nextConfigId,
  resolveAvailablePrimaryDateField,
  type CarnetBusinessDaysConfig,
  type CarnetCapacityConfig,
  type CarnetDefaultReminderConfig,
  type CarnetSettingsData,
  type ComputeNationalHolidaysFn,
  type CoreBriqueDescriptor,
  type CustomPriorityOption,
  type CustomStatusOption,
  type OptionalModuleOption,
  type ViewOptionDescriptor,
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
  CarnetBusinessDaysConfig, CarnetCapacityConfig, CarnetDefaultReminderConfig,
  CarnetSettingsData, CoreBriqueDescriptor, CustomPriorityOption, CustomStatusOption,
  LegalEntityRecord, OptionalModuleOption, PhysicalPersonRecord,
  SharedCatalogListsPayload, SharedCatalogsData, SharedCatalogsModalOptions,
  ViewOptionDescriptor,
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
  readonly availableViews?: readonly ViewOptionDescriptor[];
  readonly briqueConfigDescriptors?: readonly BriqueConfigTabDescriptor<HTMLElement>[];
  readonly createMountContext?: (container: HTMLElement) => BriqueMountContext<HTMLElement>;
  readonly hasTemplateNotice?: boolean;
  readonly onSave: (next: CarnetSettingsData) => void | boolean | Promise<void | boolean>;
  readonly onOpenTrash?: (carnetId: string) => void;
  readonly onCheckDuplicates?: (carnetId: string) => void;
  readonly onExportCarnet?: (carnetId: string) => void;
  readonly onReopenTemplateNotice?: (carnetId: string) => void | Promise<void>;
  readonly onInspectModuleUsage?: (
    carnetId: string,
    moduleKey: string
  ) => BriqueUsageReport | null | Promise<BriqueUsageReport | null>;
  readonly onPurgeModuleData?: (
    carnetId: string,
    moduleKey: string,
    confirmedDoubleCheck: boolean
  ) => void | boolean | Promise<void | boolean>;
  readonly generateId?: () => UUIDv7;
  readonly computeNationalHolidays?: ComputeNationalHolidaysFn;
  readonly onDeleteCarnet?: (carnetId: string) => void | boolean | Promise<void | boolean>;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

function normalizeDefaultViewId(raw: string): string {
  const trimmed = raw.trim();
  return !trimmed || trimmed === 'liste' ? 'list' : trimmed;
}

function extractBaseModuleId(rawKey: string): string {
  const idx = rawKey.indexOf(':');
  return idx >= 0 ? rawKey.slice(0, idx) : rawKey;
}

function defaultOptionalModules(enabledIds: readonly string[], t: I18nContract): OptionalModuleOption[] {
  const baseIds = new Set(enabledIds.map(extractBaseModuleId));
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
  return defs.map(([id, key]) => ({
    id,
    label: t.t(key),
    enabled: baseIds.has(id),
    allowMultipleInstances: id === 'categories',
  }));
}

function hasAnyKeyForModule(enabledIds: readonly string[], briqueId: string): boolean {
  const prefix = `${briqueId}:`;
  return enabledIds.some((k) => k === briqueId || k.startsWith(prefix));
}

function getKeysForModule(enabledIds: readonly string[], briqueId: string): string[] {
  const prefix = `${briqueId}:`;
  return enabledIds.filter((k) => k === briqueId || k.startsWith(prefix));
}

function shortInstanceSuffix(fullKey: string): string {
  const colon = fullKey.indexOf(':');
  const raw = colon >= 0 ? fullKey.slice(colon + 1) : fullKey;
  return raw.length > 8 ? raw.slice(-8) : raw;
}

/** Modale 3 — Réglages du Carnet actif (portée Carnet, 5 sous-onglets, Option B, Option M1, verrou Lecture seule). */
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
  void ensureExtendedIconsMounted(doc).catch(() => false);

  const useCallerModules = Boolean(options.optionalModules);
  const initMods = new Set(
    useCallerModules
      ? options.carnet.enabledModuleIds
      : options.carnet.enabledModuleIds.map((id) => MODULE_ALIAS_MAP[id] ?? id)
  );
  const optModules = options.optionalModules ?? defaultOptionalModules(Array.from(initMods), t);
  for (const m of optModules) {
    if (m.enabled && !hasAnyKeyForModule(Array.from(initMods), m.id)) initMods.add(m.id);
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
  let inFlight = false;
  let closed = false;
  let modalRef: ModalController | null = null;
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];
  const instanceBtns: ButtonController[] = [];
  const content = mkEl(doc, 'div', 'cami-modal-form') as HTMLDivElement;
  const footer = mkEl(doc, 'div', 'cami-modal-actions') as HTMLDivElement;
  const errorEl = mkEl(doc, 'p', 'cami-callout-explain') as HTMLParagraphElement;
  errorEl.setAttribute('role', 'alert');
  errorEl.setAttribute('data-carnet-modal-error', 'true');
  errorEl.setAttribute('hidden', '');

  const showError = (msg: string | null): void => {
    if (closed) return;
    errorEl.textContent = msg ?? '';
    if (msg) errorEl.removeAttribute('hidden');
    else errorEl.setAttribute('hidden', '');
  };
  const patchDraft = (patch: Partial<CarnetSettingsData>): void => {
    draft = { ...draft, ...patch };
    dirty = true;
    showError(null);
  };
  const baseTabs = buildCarnetBaseTabs({
    doc, t, categories: options.categories, availableViews: options.availableViews,
    getDraft: () => draft, updateDraft: patchDraft,
    generateId: options.generateId,
    computeNationalHolidays: options.computeNationalHolidays,
    onTonePreview: (tid) => modalRef?.element.querySelector('.cami-modal')?.setAttribute('data-carnet-tone', tid),
  });
  const statusAndCap = createStatusAndCapacityController({
    doc, t, briqueConfigDescriptors: options.briqueConfigDescriptors,
    createMountContext: options.createMountContext, getDraft: () => draft, updateDraft: patchDraft,
    generateId: options.generateId,
  });

  // Intercepte la désactivation / suppression de module ou d'instance selon Option B (C4-1)
  const confirmAndDisableKeys = async (
    label: string,
    keysToRemove: readonly string[],
    restoreUi: () => void
  ): Promise<void> => {
    if (keysToRemove.length === 0) return;
    if (inFlight) {
      restoreUi();
      return;
    }
    inFlight = true;
    showError(null);
    try {
      let totalCount = 0;
      const reportsToPurge: string[] = [];
      if (options.onInspectModuleUsage) {
        for (const key of keysToRemove) {
          const rep = await options.onInspectModuleUsage(draft.id, key);
          if (rep && (rep.affectedRecordsCount > 0 || rep.labelsCount > 0)) {
            totalCount += rep.affectedRecordsCount + rep.labelsCount;
            reportsToPurge.push(key);
          }
        }
      }
      if (totalCount > 0) {
        const wantPurge = await openConfirmDialog({
          id: `cami-option-b-choice-${draft.id}`,
          title: t.t('modal3.disable_module_title', { label }),
          message: t.t('modal3.disable_module_keep_or_purge', { count: totalCount, label }),
          confirmLabel: t.t('modal3.disable_module_purge_btn'),
          cancelLabel: t.t('modal3.disable_module_keep_dormant'),
          destructive: false,
          doc,
          stack,
        });
        if (wantPurge && options.onPurgeModuleData) {
          const confirmedPurge = await openConfirmDialog({
            id: `cami-option-b-purge-${draft.id}`,
            title: t.t('modal3.disable_module_purge_btn'),
            message: t.t('modal3.disable_module_keep_or_purge', { count: totalCount, label }),
            destructive: true,
            doubleConfirm: true,
            step2Message: t.t('modal3.disable_module_purge_step2', { label }),
            doc,
            stack,
          });
          if (confirmedPurge) {
            for (const key of reportsToPurge) {
              const res = await options.onPurgeModuleData(draft.id, key, confirmedPurge);
              if (res === false) {
                showError(t.t('modal3.purge_error'));
                restoreUi();
                return;
              }
            }
          }
        }
      }
      const removeSet = new Set(keysToRemove);
      patchDraft({ enabledModuleIds: draft.enabledModuleIds.filter((k) => !removeSet.has(k)) });
      statusAndCap.refreshConditionalSections();
      baseTabs.refreshConditionalFields();
      renderAllInstanceLists();
    } catch (err) {
      showError(err instanceof Error && err.message ? err.message : t.t('modal3.purge_error'));
      restoreUi();
    } finally {
      inFlight = false;
    }
  };

  // Onglet 4 : Statuts, Priorités, Capacité & Modules (avec multi-instances Option M1 C3-14)
  const p4 = mkEl(doc, 'div');
  const modSec = mkEl(doc, 'div', 'cami-module-selection');
  modSec.setAttribute('data-module-selection', 'true');
  modSec.appendChild(mkEl(doc, 'h4', undefined, t.t('modal3.module_selection')));
  const instanceListUpdaters: Array<() => void> = [];
  const renderAllInstanceLists = (): void => {
    for (const b of instanceBtns.splice(0)) b.unmount();
    for (const upd of instanceListUpdaters) upd();
  };
  const moduleSwitches = new Map<string, FieldController>();

  for (const optMod of optModules) {
    const isMulti = optMod.allowMultipleInstances === true;
    const mf = mountKitField(modSec, fields, {
      name: `mod_${optMod.id}`,
      label: optMod.label,
      control: 'switch',
      value: hasAnyKeyForModule(draft.enabledModuleIds, optMod.id),
      doc,
      onChange: (v) => {
        if (v) {
          const next = [...draft.enabledModuleIds];
          if (!hasAnyKeyForModule(next, optMod.id)) {
            next.push(isMulti ? `${optMod.id}:${nextConfigId('inst', options.generateId)}` : optMod.id);
          }
          patchDraft({ enabledModuleIds: next });
          statusAndCap.refreshConditionalSections();
          baseTabs.refreshConditionalFields();
          renderAllInstanceLists();
        } else {
          const keys = getKeysForModule(draft.enabledModuleIds, optMod.id);
          void confirmAndDisableKeys(optMod.label, keys, () => {
            moduleSwitches.get(optMod.id)?.setValue(true);
          });
        }
      },
    });
    mf.control.setAttribute('data-optional-module', optMod.id);
    moduleSwitches.set(optMod.id, mf);

    if (isMulti) {
      const instWrap = mkEl(doc, 'div', 'cami-module-instances');
      instWrap.setAttribute('data-module-instances', optMod.id);
      const instList = mkEl(doc, 'ul', 'cami-config-items-list');
      const addWrap = mkEl(doc, 'div', 'cami-module-instance-actions');
      const updateList = (): void => {
        instList.replaceChildren();
        const activeKeys = getKeysForModule(draft.enabledModuleIds, optMod.id);
        for (const fullKey of activeKeys) {
          const li = mkEl(doc, 'li', 'cami-config-item-row');
          li.setAttribute('data-module-instance-key', fullKey);
          const lbl = t.t('modal3.multi_instance_item_label', {
            label: optMod.label,
            suffix: shortInstanceSuffix(fullKey),
          });
          li.appendChild(mkEl(doc, 'span', undefined, lbl));
          addKitButton(doc, li, instanceBtns, {
            label: t.t('action.remove'),
            variant: 'neutral',
            ariaLabel: t.t('modal3.multi_instance_remove_aria', { id: fullKey }),
            onClick: () => {
              void confirmAndDisableKeys(lbl, [fullKey], () => {
                moduleSwitches.get(optMod.id)?.setValue(hasAnyKeyForModule(draft.enabledModuleIds, optMod.id));
              });
            },
          }, [['data-action', 'remove-module-instance'], ['data-remove-instance', fullKey]]);
          instList.appendChild(li);
        }
        moduleSwitches.get(optMod.id)?.setValue(activeKeys.length > 0);
      };
      addKitButton(doc, addWrap, btns, {
        label: t.t('modal3.multi_instance_add_btn', { label: optMod.label }),
        variant: 'neutral',
        onClick: () => {
          const newKey = `${optMod.id}:${nextConfigId('inst', options.generateId)}`;
          patchDraft({ enabledModuleIds: [...draft.enabledModuleIds, newKey] });
          statusAndCap.refreshConditionalSections();
          baseTabs.refreshConditionalFields();
          renderAllInstanceLists();
        },
      }, [['data-action', 'add-module-instance'], ['data-add-instance', optMod.id]]);
      instWrap.appendChild(instList);
      instWrap.appendChild(addWrap);
      modSec.appendChild(instWrap);
      instanceListUpdaters.push(updateList);
    }
  }
  renderAllInstanceLists();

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

  // Onglet 5 : Actions du Carnet (C4-1 / C4-3 : Corbeille, Doublons, Exporter, Notice, Supprimer)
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
  if (options.onReopenTemplateNotice && options.hasTemplateNotice !== false) {
    addKitButton(
      doc, p5, btns,
      { label: t.t('modal3.reopen_notice'), variant: 'neutral', onClick: () => void options.onReopenTemplateNotice?.(draft.id) },
      [['data-action', 'reopen-template-notice']]
    );
  }
  let deleteBtn!: ButtonController;
  deleteBtn = addKitButton(doc, p5, btns, {
    label: t.t('modal3.delete_carnet'),
    variant: 'danger',
    onClick: () => {
      if (inFlight) return;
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
        if (!ok || inFlight) return;
        inFlight = true;
        deleteBtn.setLoading(true);
        showError(null);
        try {
          const res = await options.onDeleteCarnet?.(draft.id);
          if (res === false) {
            showError(t.t('modal3.delete_error'));
            return;
          }
          dirty = false;
          await modal.close('programmatic');
        } catch (err) {
          showError(err instanceof Error && err.message ? err.message : t.t('modal3.delete_error'));
        } finally {
          inFlight = false;
          if (!closed) deleteBtn.setLoading(false);
        }
      })();
    },
  }, [['data-action', 'delete-carnet']]);

  content.appendChild(errorEl);
  buildTabInterface(doc, [
    { id: 'identity', label: t.t('modal3.tab_identity'), panel: baseTabs.p1 },
    { id: 'entry_calendars', label: t.t('modal3.tab_entry_calendars'), panel: baseTabs.p2 },
    { id: 'print_exports', label: t.t('modal3.tab_print_exports'), panel: baseTabs.p3 },
    { id: 'statuses_modules', label: t.t('modal3.tab_statuses_modules'), panel: p4 },
    { id: 'actions', label: t.t('modal3.tab_actions'), panel: p5 },
  ], content);

  let saveBtn!: ButtonController;
  const submitSave = async (): Promise<void> => {
    if (inFlight) return;
    const trimmedName = String(baseTabs.nameField.getValue()).trim();
    if (!trimmedName) {
      baseTabs.nameField.setError(t.t('field.required_error'));
      return;
    }
    inFlight = true;
    saveBtn.setLoading(true);
    showError(null);
    draft = { ...draft, name: trimmedName };
    try {
      const res = await options.onSave(draft);
      if (res === false) {
        showError(t.t('modal3.save_error'));
        return;
      }
      dirty = false;
      await modal.close('programmatic');
    } catch (err) {
      showError(err instanceof Error && err.message ? err.message : t.t('modal3.save_error'));
    } finally {
      inFlight = false;
      if (!closed) saveBtn.setLoading(false);
    }
  };
  addKitButton(doc, footer, btns, { label: t.t('action.cancel'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  saveBtn = addKitButton(doc, footer, btns, { label: t.t('action.save'), variant: 'primary', onClick: () => void submitSave() }, [['data-action', 'save-carnet-settings']]);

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
      closed = true;
      baseTabs.dispose();
      statusAndCap.dispose();
      for (const b of instanceBtns.splice(0)) b.unmount();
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
