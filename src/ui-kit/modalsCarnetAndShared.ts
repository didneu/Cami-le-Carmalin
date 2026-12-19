/**
 * @file src/ui-kit/modalsCarnetAndShared.ts
 * @description Modale 3 (Réglages du Carnet actif, `'carnet'`, 5 onglets) et
 *   Modale 4 (Référentiels partagés, `'shared'`, 2 Annuaires + Listes partagées) (`<= 420` l.).
 */

import type { CarnetToneId, PriorityCode, SystemStatusCode } from '../contracts/core.ts';
import type { LegalEntityFacet, PhysicalPersonFacet } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { CLAY3D_ICON_IDS } from '../theme/clay3dSymbols.ts';
import { createIconSvg } from '../theme/icons.ts';
import { createBadge, type BadgeController } from './badge.ts';
import { createButton, type ButtonController } from './button.ts';
import { openConfirmDialog } from './confirmDialog.ts';
import { clampInt, resolveDoc } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';
import { createModal, type ModalController } from './modal.ts';
import { navigationOverlayStack, type NavigationOverlayStack, type OverlayCloseReason } from './modalStack.ts';

type FieldOpts = Parameters<typeof createField>[0];
export interface CoreBriqueDescriptor { readonly id: string; readonly labelKey: string; readonly alwaysActive: true; }

/** Liste canonique des 10 briques socles obligatoires (`alwaysActive: true`). */
export const MANDATORY_CORE_BRIQUES: readonly CoreBriqueDescriptor[] = [
  { id: 'wbs', labelKey: 'brique.wbs.label', alwaysActive: true }, { id: 'statuts', labelKey: 'brique.statuts.label', alwaysActive: true },
  { id: 'filtres_recherche', labelKey: 'brique.filtres.label', alwaysActive: true }, { id: 'medias', labelKey: 'brique.medias.label', alwaysActive: true },
  { id: 'corbeille', labelKey: 'brique.corbeille.label', alwaysActive: true }, { id: 'archivage_hybride', labelKey: 'brique.archivage.label', alwaysActive: true },
  { id: 'annuaires_partages', labelKey: 'brique.annuaires.label', alwaysActive: true }, { id: 'passerelle_ics', labelKey: 'brique.ics.label', alwaysActive: true },
  { id: 'deduplication', labelKey: 'brique.deduplication.label', alwaysActive: true }, { id: 'progress-feedback', labelKey: 'brique.progress_feedback.label', alwaysActive: true },
] as const;

const SYSTEM_STATUSES: readonly SystemStatusCode[] = ['active', 'nouveau', 'en_attente', 'bloque', 'reporte', 'termine', 'archivable', 'supprime'];
const TONE_IDS: readonly CarnetToneId[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

export interface OptionalModuleOption { readonly id: string; readonly label: string; readonly enabled: boolean; }
export interface CarnetSettingsData {
  readonly id: string; readonly name: string; readonly categoryId: string | null; readonly iconId: string;
  readonly toneId: CarnetToneId; readonly defaultViewId: string;
  readonly hideCompletedByDefault: boolean; readonly hideArchivableByDefault: boolean; readonly hideRecurrencesByDefault: boolean;
  readonly defaultPriority: PriorityCode; readonly defaultStatus: SystemStatusCode; readonly defaultDurationMinutes: number;
  readonly maxMediaPerElement: number; readonly maxMediaFileSizeMb: number;
  readonly dayStartHour: string; readonly dayEndHour: string; readonly slotStepMinutes: number;
  readonly printPaperFormat: 'A4' | 'Letter'; readonly printOrientation: 'portrait' | 'landscape'; readonly printMarginsMm: number;
  readonly defaultSpreadsheetFormat: 'xlsx' | 'csv'; readonly currencySymbol: string; readonly currencyPosition: 'after' | 'before';
  readonly enabledModuleIds: readonly string[]; readonly readOnly?: boolean;
}
export interface CarnetSettingsModalOptions {
  readonly carnet: CarnetSettingsData; readonly readOnly?: boolean; readonly devMode?: boolean;
  readonly categories?: readonly { id: string; label: string }[]; readonly optionalModules?: readonly OptionalModuleOption[];
  readonly onSave: (next: CarnetSettingsData) => void | Promise<void>;
  readonly onOpenTrash?: (carnetId: string) => void; readonly onCheckDuplicates?: (carnetId: string) => void;
  readonly onExportCarnet?: (carnetId: string) => void; readonly onDeleteCarnet?: (carnetId: string) => void | Promise<void>;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document; readonly stack?: NavigationOverlayStack; readonly i18n?: I18nContract;
}
export interface PhysicalPersonRecord { readonly id: string; readonly facet: PhysicalPersonFacet; readonly affiliatedEntityIds?: readonly string[]; }
export interface LegalEntityRecord { readonly id: string; readonly facet: LegalEntityFacet; }
export interface SharedCatalogsData {
  readonly physicalPersons: readonly PhysicalPersonRecord[]; readonly legalEntities: readonly LegalEntityRecord[];
  readonly carnetCategories: readonly string[]; readonly icsRecipients: readonly string[];
}
export interface SharedCatalogsModalOptions {
  readonly catalogs: SharedCatalogsData;
  readonly onAddPhysicalPerson?: (facet: PhysicalPersonFacet, affiliatedEntityIds: string[]) => void | string | Promise<void | string>;
  readonly onAddLegalEntity?: (facet: LegalEntityFacet) => void | string | Promise<void | string>;
  readonly onUpdateSharedLists?: (next: { carnetCategories: string[]; icsRecipients: string[] }) => void | Promise<void>;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document; readonly stack?: NavigationOverlayStack; readonly i18n?: I18nContract;
}

const mountField = (host: HTMLElement, list: FieldController[], opts: FieldOpts): FieldController => {
  const f = createField(opts); list.push(f); f.mount(host); return f;
};
const addBtn = (doc: Document, host: HTMLElement, list: ButtonController[], opts: Parameters<typeof createButton>[0], attr?: [string, string]): ButtonController => {
  const b = createButton({ doc, ...opts });
  if (attr) b.element.setAttribute(attr[0], attr[1]);
  b.mount(host); list.push(b); return b;
};

function buildTabInterface(doc: Document, tabs: readonly { id: string; label: string; panel: HTMLElement }[], host: HTMLElement): void {
  const tabList = doc.createElement('div');
  tabList.className = 'cami-tabs';
  tabList.setAttribute('role', 'tablist');
  const tabBtns: HTMLButtonElement[] = [];
  const activate = (index: number): void => {
    tabs.forEach((tDef, i) => {
      const selected = i === index;
      tabBtns[i].setAttribute('aria-selected', selected ? 'true' : 'false');
      tabBtns[i].tabIndex = selected ? 0 : -1;
      if (selected) tDef.panel.removeAttribute('hidden'); else tDef.panel.setAttribute('hidden', '');
    });
  };
  tabs.forEach((tDef, idx) => {
    const btn = doc.createElement('button') as HTMLButtonElement;
    btn.type = 'button'; btn.className = 'cami-tab-btn'; btn.id = `cami-tab-${tDef.id}`;
    btn.setAttribute('role', 'tab'); btn.setAttribute('data-tab-id', tDef.id);
    btn.setAttribute('aria-controls', `cami-tabpanel-${tDef.id}`); btn.textContent = tDef.label;
    tDef.panel.id = `cami-tabpanel-${tDef.id}`; tDef.panel.setAttribute('role', 'tabpanel');
    tDef.panel.setAttribute('aria-labelledby', btn.id); tDef.panel.setAttribute('data-tabpanel-id', tDef.id);
    btn.addEventListener('click', () => activate(idx));
    btn.addEventListener('keydown', (ev: Event) => {
      const key = (ev as KeyboardEvent).key;
      if (key === 'ArrowRight' || key === 'ArrowLeft') {
        const nextIdx = (idx + (key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        activate(nextIdx); tabBtns[nextIdx].focus();
      }
    });
    tabList.appendChild(btn); tabBtns.push(btn);
  });
  host.appendChild(tabList);
  for (const tDef of tabs) host.appendChild(tDef.panel);
  activate(0);
}

/** Modale 3 — Réglages du Carnet actif (portée Carnet, 5 sous-onglets, verrou Lecture seule). */
export function openCarnetSettingsModal(options: CarnetSettingsModalOptions): ModalController {
  const doc = resolveDoc(options.doc, 'openCarnetSettingsModal');
  const t = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  if (options.readOnly === true || options.carnet.readOnly === true) {
    const blockedEl = doc.createElement('div') as HTMLDivElement;
    blockedEl.setAttribute('data-readonly-blocked', 'true');
    return {
      open: () => {}, close: () => Promise.resolve(true), setDirty: () => {}, setTitle: () => {},
      isOpen: () => false, get element() { return blockedEl; }, get bodyElement() { return blockedEl; },
    };
  }

  const optModules = options.optionalModules ?? [
    { id: 'etats', label: t.t('brique.etats.label'), enabled: options.carnet.enabledModuleIds.includes('etats') },
    { id: 'finances', label: t.t('brique.finances.label'), enabled: options.carnet.enabledModuleIds.includes('finances') },
    { id: 'acteurs', label: t.t('brique.acteurs.label'), enabled: options.carnet.enabledModuleIds.includes('acteurs') },
  ];
  const initMods = new Set(options.carnet.enabledModuleIds);
  for (const m of optModules) if (m.enabled) initMods.add(m.id);

  let draft: CarnetSettingsData = { ...options.carnet, enabledModuleIds: Array.from(initMods) };
  let dirty = false;
  let modalRef: ModalController | null = null;
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];
  const badges: BadgeController[] = [];
  const content = doc.createElement('div') as HTMLDivElement; content.className = 'cami-modal-form';
  const footer = doc.createElement('div') as HTMLDivElement; footer.className = 'cami-modal-actions';

  // Onglet 1 : Identité & Accueil
  const p1 = doc.createElement('div');
  const nameField = mountField(p1, fields, {
    name: 'carnet_name', label: t.t('modal3.carnet_name'), value: draft.name, required: true, doc,
    onChange: (v) => { draft = { ...draft, name: String(v) }; nameField.setError(null); dirty = true; },
  });
  mountField(p1, fields, {
    name: 'carnet_category', label: t.t('modal3.carnet_category'), control: 'select', value: draft.categoryId ?? '', doc,
    options: [{ value: '', label: t.t('modal3.uncategorized') }, ...(options.categories ?? []).map((c) => ({ value: c.id, label: c.label }))],
    onChange: (v) => { draft = { ...draft, categoryId: String(v) || null }; dirty = true; },
  });
  const iconPreview = doc.createElement('div'); iconPreview.className = 'cami-carnet-icon-preview';
  iconPreview.appendChild(createIconSvg(draft.iconId, { sizePx: 28, doc }));
  mountField(p1, fields, {
    name: 'carnet_icon', label: t.t('modal3.carnet_icon'), control: 'select', value: draft.iconId, doc,
    options: CLAY3D_ICON_IDS.map((id) => ({ value: id, label: t.t('modal3.icon_option', { id }) })),
    onChange: (v) => { draft = { ...draft, iconId: String(v) }; dirty = true; iconPreview.replaceChildren(createIconSvg(draft.iconId, { sizePx: 28, doc })); },
  });
  p1.appendChild(iconPreview);

  const toneWrap = doc.createElement('div');
  toneWrap.className = 'cami-tone-picker'; toneWrap.setAttribute('role', 'radiogroup'); toneWrap.setAttribute('aria-label', t.t('modal3.carnet_tone'));
  const toneBtns = new Map<CarnetToneId, HTMLButtonElement>();
  const syncTones = (): void => { for (const [tid, b] of toneBtns.entries()) b.setAttribute('aria-checked', tid === draft.toneId ? 'true' : 'false'); };
  for (const tid of TONE_IDS) {
    const tb = doc.createElement('button') as HTMLButtonElement;
    tb.type = 'button'; tb.className = 'cami-tone-swatch'; tb.textContent = t.t('modal3.tone_option', { id: tid });
    tb.setAttribute('role', 'radio'); tb.setAttribute('data-carnet-tone', tid);
    tb.addEventListener('click', () => {
      draft = { ...draft, toneId: tid }; dirty = true; syncTones();
      modalRef?.element.querySelector('.cami-modal')?.setAttribute('data-carnet-tone', tid);
    });
    toneWrap.appendChild(tb); toneBtns.set(tid, tb);
  }
  syncTones(); p1.appendChild(toneWrap);
  mountField(p1, fields, {
    name: 'default_view', label: t.t('modal3.default_view'), control: 'select', value: draft.defaultViewId, doc,
    options: [{ value: 'liste', label: t.t('nav.list') }, { value: 'calendrier', label: t.t('nav.calendars') }, { value: 'kanban', label: t.t('modal3.view_kanban') }, { value: 'tableau', label: t.t('nav.table') }],
    onChange: (v) => { draft = { ...draft, defaultViewId: String(v) }; dirty = true; },
  });
  const hideComp = mountField(p1, fields, { name: 'hide_completed', label: t.t('modal3.hide_completed'), control: 'switch', value: draft.hideCompletedByDefault, doc, onChange: (v) => { draft = { ...draft, hideCompletedByDefault: Boolean(v) }; dirty = true; } });
  hideComp.control.setAttribute('data-toggle-hide-completed', 'true');
  const hideArch = mountField(p1, fields, { name: 'hide_archivable', label: t.t('modal3.hide_archivable'), control: 'switch', value: draft.hideArchivableByDefault, doc, onChange: (v) => { draft = { ...draft, hideArchivableByDefault: Boolean(v) }; dirty = true; } });
  hideArch.control.setAttribute('data-toggle-hide-archivable', 'true');
  mountField(p1, fields, { name: 'hide_recurrences', label: t.t('modal3.hide_recurrences'), control: 'switch', value: draft.hideRecurrencesByDefault, doc, onChange: (v) => { draft = { ...draft, hideRecurrencesByDefault: Boolean(v) }; dirty = true; } });

  // Onglet 2 : Saisie & Calendriers
  const p2 = doc.createElement('div');
  mountField(p2, fields, {
    name: 'default_priority', label: t.t('modal3.default_priority'), control: 'select', value: draft.defaultPriority, doc,
    options: (['normale', 'important', 'urgent', 'critique', 'super'] as const).map((p) => ({ value: p, label: t.t(`priority.${p}`) })),
    onChange: (v) => { draft = { ...draft, defaultPriority: String(v) as PriorityCode }; dirty = true; },
  });
  mountField(p2, fields, {
    name: 'default_status', label: t.t('modal3.default_status'), control: 'select', value: draft.defaultStatus, doc,
    options: SYSTEM_STATUSES.filter((s) => s !== 'supprime').map((s) => ({ value: s, label: t.t(`status.${s}`) })),
    onChange: (v) => { draft = { ...draft, defaultStatus: String(v) as SystemStatusCode }; dirty = true; },
  });
  mountField(p2, fields, { name: 'default_duration', label: t.t('modal3.default_duration'), control: 'number', value: draft.defaultDurationMinutes, min: 5, max: 1440, doc, onChange: (v) => { draft = { ...draft, defaultDurationMinutes: clampInt(String(v), 5, 1440, 30) }; dirty = true; } });
  mountField(p2, fields, { name: 'max_media_count', label: t.t('modal3.max_media_count'), control: 'number', value: draft.maxMediaPerElement, min: 0, max: 100, doc, onChange: (v) => { draft = { ...draft, maxMediaPerElement: clampInt(String(v), 0, 100, 10) }; dirty = true; } });
  mountField(p2, fields, { name: 'max_media_mb', label: t.t('modal3.max_media_mb'), control: 'number', value: draft.maxMediaFileSizeMb, min: 1, max: 200, doc, onChange: (v) => { draft = { ...draft, maxMediaFileSizeMb: clampInt(String(v), 1, 200, 10) }; dirty = true; } });
  mountField(p2, fields, { name: 'day_start', label: t.t('modal3.day_start'), control: 'time', value: draft.dayStartHour, doc, onChange: (v) => { draft = { ...draft, dayStartHour: String(v) || '08:00' }; dirty = true; } });
  mountField(p2, fields, { name: 'day_end', label: t.t('modal3.day_end'), control: 'time', value: draft.dayEndHour, doc, onChange: (v) => { draft = { ...draft, dayEndHour: String(v) || '20:00' }; dirty = true; } });
  mountField(p2, fields, { name: 'slot_step', label: t.t('modal3.slot_step'), control: 'select', value: String(draft.slotStepMinutes), doc, options: [{ value: '15', label: '15 min' }, { value: '30', label: '30 min' }, { value: '60', label: '60 min' }], onChange: (v) => { draft = { ...draft, slotStepMinutes: clampInt(String(v), 15, 60, 30) }; dirty = true; } });

  // Onglet 3 : Impression, Exports & Métier
  const p3 = doc.createElement('div');
  mountField(p3, fields, { name: 'print_paper', label: t.t('modal3.print_paper'), control: 'select', value: draft.printPaperFormat, doc, options: [{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }], onChange: (v) => { draft = { ...draft, printPaperFormat: String(v) as 'A4' | 'Letter' }; dirty = true; } });
  mountField(p3, fields, { name: 'print_orientation', label: t.t('modal3.print_orientation'), control: 'select', value: draft.printOrientation, doc, options: [{ value: 'portrait', label: t.t('modal3.print_portrait') }, { value: 'landscape', label: t.t('modal3.print_landscape') }], onChange: (v) => { draft = { ...draft, printOrientation: String(v) as 'portrait' | 'landscape' }; dirty = true; } });
  mountField(p3, fields, { name: 'print_margins', label: t.t('modal3.print_margins'), control: 'number', value: draft.printMarginsMm, min: 5, max: 40, doc, onChange: (v) => { draft = { ...draft, printMarginsMm: clampInt(String(v), 5, 40, 12) }; dirty = true; } });
  mountField(p3, fields, { name: 'spreadsheet_fmt', label: t.t('modal3.spreadsheet_format'), control: 'select', value: draft.defaultSpreadsheetFormat, doc, options: [{ value: 'xlsx', label: t.t('modal3.spreadsheet_xlsx') }, { value: 'csv', label: t.t('modal3.spreadsheet_csv') }], onChange: (v) => { draft = { ...draft, defaultSpreadsheetFormat: String(v) as 'xlsx' | 'csv' }; dirty = true; } });
  mountField(p3, fields, { name: 'currency_symbol', label: t.t('modal3.currency_symbol'), value: draft.currencySymbol, doc, onChange: (v) => { draft = { ...draft, currencySymbol: String(v).trim() || '€' }; dirty = true; } });
  mountField(p3, fields, { name: 'currency_pos', label: t.t('modal3.currency_position'), control: 'select', value: draft.currencyPosition, doc, options: [{ value: 'after', label: t.t('modal3.currency_after') }, { value: 'before', label: t.t('modal3.currency_before') }], onChange: (v) => { draft = { ...draft, currencyPosition: String(v) as 'after' | 'before' }; dirty = true; } });

  // Onglet 4 : Statuts & Modules (10 briques socles strictement masquées hors devMode)
  const p4 = doc.createElement('div');
  const statusList = doc.createElement('div');
  statusList.className = 'cami-status-locked-list'; statusList.setAttribute('data-system-statuses', 'true');
  for (const st of SYSTEM_STATUSES) { const b = createBadge({ kind: 'status', status: st, doc }); b.mount(statusList); badges.push(b); }
  p4.appendChild(statusList);
  const modSec = doc.createElement('div');
  modSec.className = 'cami-module-selection'; modSec.setAttribute('data-module-selection', 'true');
  const modTitle = doc.createElement('h4'); modTitle.textContent = t.t('modal3.module_selection'); modSec.appendChild(modTitle);
  for (const optMod of optModules) {
    const mf = mountField(modSec, fields, {
      name: `mod_${optMod.id}`, label: optMod.label, control: 'switch',
      value: draft.enabledModuleIds.includes(optMod.id), doc,
      onChange: (v) => {
        const nextSet = new Set(draft.enabledModuleIds);
        if (v) nextSet.add(optMod.id); else nextSet.delete(optMod.id);
        draft = { ...draft, enabledModuleIds: Array.from(nextSet) }; dirty = true;
      },
    });
    mf.control.setAttribute('data-optional-module', optMod.id);
  }
  if (options.devMode === true) {
    const devBox = doc.createElement('div');
    devBox.className = 'cami-dev-mandatory-briques'; devBox.setAttribute('data-dev-mandatory-briques', 'true');
    const devHead = doc.createElement('h5'); devHead.textContent = t.t('modal3.dev_mandatory_heading');
    devBox.appendChild(devHead);
    for (const coreB of MANDATORY_CORE_BRIQUES) {
      const item = doc.createElement('div'); item.className = 'cami-dev-brique-row'; item.setAttribute('data-mandatory-brique', coreB.id);
      item.textContent = t.t('modal3.dev_mandatory_readonly', { label: t.t(coreB.labelKey), id: coreB.id });
      devBox.appendChild(item);
    }
    modSec.appendChild(devBox);
  }
  p4.appendChild(modSec);

  // Onglet 5 : Actions du Carnet (zéro bouton Archives avant Étape 5)
  const p5 = doc.createElement('div'); p5.className = 'cami-carnet-actions-tab';
  addBtn(doc, p5, btns, { label: t.t('nav.trash'), trashIcon: true, variant: 'neutral', onClick: () => options.onOpenTrash?.(draft.id) }, ['data-action', 'carnet-trash']);
  addBtn(doc, p5, btns, { label: t.t('action.check_duplicates'), variant: 'neutral', onClick: () => options.onCheckDuplicates?.(draft.id) }, ['data-action', 'check-duplicates']);
  addBtn(doc, p5, btns, { label: t.t('action.export'), variant: 'neutral', onClick: () => options.onExportCarnet?.(draft.id) }, ['data-action', 'export-carnet']);
  addBtn(doc, p5, btns, {
    label: t.t('modal3.delete_carnet'), variant: 'danger',
    onClick: () => {
      void (async () => {
        const ok = await openConfirmDialog({
          title: t.t('modal3.delete_carnet'), message: t.t('modal3.delete_confirm_msg', { name: draft.name }),
          destructive: true, doubleConfirm: true, step2Message: t.t('modal3.delete_confirm_step2'), doc, stack,
        });
        if (ok) { await options.onDeleteCarnet?.(draft.id); dirty = false; await modal.close('programmatic'); }
      })();
    },
  }, ['data-action', 'delete-carnet']);

  buildTabInterface(doc, [
    { id: 'identity', label: t.t('modal3.tab_identity'), panel: p1 },
    { id: 'entry_calendars', label: t.t('modal3.tab_entry_calendars'), panel: p2 },
    { id: 'print_exports', label: t.t('modal3.tab_print_exports'), panel: p3 },
    { id: 'statuses_modules', label: t.t('modal3.tab_statuses_modules'), panel: p4 },
    { id: 'actions', label: t.t('modal3.tab_actions'), panel: p5 },
  ], content);

  const submitSave = async (): Promise<void> => {
    const trimmedName = String(nameField.getValue()).trim();
    if (!trimmedName) { nameField.setError(t.t('field.required_error')); return; }
    draft = { ...draft, name: trimmedName };
    await options.onSave(draft);
    dirty = false;
    await modal.close('programmatic');
  };
  addBtn(doc, footer, btns, { label: t.t('action.cancel'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  addBtn(doc, footer, btns, { label: t.t('action.save'), variant: 'primary', onClick: () => void submitSave() }, ['data-action', 'save-carnet-settings']);

  const modal = createModal({
    id: 'cami-modal-carnet-settings', title: t.t('modal3.title'), scopeBadge: { scope: 'carnet', carnetName: options.carnet.name },
    toneId: draft.toneId, content, footer, isFormModal: true, isDirty: () => dirty, onSaveShortcut: () => void submitSave(),
    onClose: (reason) => {
      for (const f of fields) f.unmount();
      for (const b of btns) b.unmount();
      for (const bg of badges) bg.unmount();
      options.onClose?.(reason);
    },
    doc, stack,
  });
  modalRef = modal;
  modal.open();
  return modal;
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

  const content = doc.createElement('div') as HTMLDivElement; content.className = 'cami-modal-form';
  const footer = doc.createElement('div') as HTMLDivElement; footer.className = 'cami-modal-actions';
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];

  // Onglet 1 : Personnes physiques
  const physPanel = doc.createElement('div');
  const physList = doc.createElement('ul'); physList.setAttribute('data-catalog-list', 'person_physical');
  const renderPersons = (): void => {
    physList.replaceChildren();
    for (const p of persons) {
      const li = doc.createElement('li');
      const fullName = `${p.facet.firstName ?? ''} ${p.facet.lastName ?? ''}`.trim() || t.t('modal4.unnamed');
      const rel = p.facet.userRelations?.[0]?.roleLabel ?? '';
      li.textContent = [fullName, p.facet.email, p.facet.mobile, rel].filter(Boolean).join(' · ');
      physList.appendChild(li);
    }
  };
  renderPersons(); physPanel.appendChild(physList);
  const pFirst = mountField(physPanel, fields, { name: 'phys_first', label: t.t('modal4.first_name'), doc, onChange: () => pFirst.setError(null) });
  const pLast = mountField(physPanel, fields, { name: 'phys_last', label: t.t('modal4.last_name'), doc, onChange: () => pFirst.setError(null) });
  const pEmail = mountField(physPanel, fields, { name: 'phys_email', label: t.t('modal4.email'), doc });
  const pMobile = mountField(physPanel, fields, { name: 'phys_mobile', label: t.t('modal4.mobile'), doc });
  const pRel = mountField(physPanel, fields, { name: 'phys_rel', label: t.t('modal4.user_relation'), doc });
  const pAffil = mountField(physPanel, fields, {
    name: 'phys_affiliated_entity', label: t.t('modal4.affiliated_entity'), control: 'select', value: '', doc,
    options: [{ value: '', label: t.t('modal4.no_affiliation') }, ...entities.map((e) => ({ value: e.id, label: e.facet.legalName ?? t.t('modal4.default_entity') }))],
  });
  const refreshAffiliationOptions = (): void => {
    const sel = pAffil.control as HTMLSelectElement;
    const prev = sel.value;
    sel.replaceChildren();
    const emptyOpt = doc.createElement('option') as HTMLOptionElement;
    emptyOpt.value = ''; emptyOpt.textContent = t.t('modal4.no_affiliation');
    sel.appendChild(emptyOpt);
    for (const e of entities) {
      const opt = doc.createElement('option') as HTMLOptionElement;
      opt.value = e.id; opt.textContent = e.facet.legalName ?? t.t('modal4.default_entity');
      sel.appendChild(opt);
    }
    sel.value = prev;
  };
  let addingPerson = false;
  const addPersonBtn = addBtn(doc, physPanel, btns, {
    label: t.t('modal4.add_physical_person'), variant: 'primary',
    onClick: () => {
      if (addingPerson) return;
      const firstName = String(pFirst.getValue()).trim();
      const lastName = String(pLast.getValue()).trim();
      if (!firstName && !lastName) { pFirst.setError(t.t('modal4.required_person_error')); return; }
      pFirst.setError(null);
      const relVal = String(pRel.getValue()).trim();
      const affId = String(pAffil.getValue()).trim();
      const affiliatedIds = affId ? [affId] : [];
      const facet: PhysicalPersonFacet = {
        firstName, lastName,
        email: String(pEmail.getValue()).trim() || undefined, mobile: String(pMobile.getValue()).trim() || undefined,
        userRelations: relVal ? [{ roleTypeId: 'custom', roleLabel: relVal }] : [],
      };
      const finalizePerson = (returnedId: void | string): void => {
        const persistedId = typeof returnedId === 'string' && returnedId.trim().length > 0
          ? returnedId.trim() : `pp-${persons.length + 1}`;
        persons.push({ id: persistedId, facet, affiliatedEntityIds: affiliatedIds });
        pFirst.setValue(''); pLast.setValue(''); pEmail.setValue(''); pMobile.setValue(''); pRel.setValue(''); pAffil.setValue('');
        renderPersons(); renderEntities();
      };
      const maybePromise = options.onAddPhysicalPerson?.(facet, affiliatedIds);
      if (maybePromise && typeof (maybePromise as Promise<void | string>).then === 'function') {
        addingPerson = true; addPersonBtn.setDisabled(true);
        void (maybePromise as Promise<void | string>)
          .then((returnedId) => { finalizePerson(returnedId); })
          .finally(() => { addingPerson = false; addPersonBtn.setDisabled(false); });
      } else {
        finalizePerson(maybePromise as void | string);
      }
    },
  }, ['data-action', 'add-physical-person']);

  // Onglet 2 : Personnes morales + vue miroir affiliés
  const legalPanel = doc.createElement('div');
  const legalList = doc.createElement('ul'); legalList.setAttribute('data-catalog-list', 'person_legal');
  const renderEntities = (): void => {
    legalList.replaceChildren();
    for (const e of entities) {
      const affiliates = persons.filter((p) => p.affiliatedEntityIds?.includes(e.id));
      const li = doc.createElement('li');
      const head = [e.facet.legalName ?? t.t('modal4.default_entity'), e.facet.email].filter(Boolean).join(' · ');
      li.textContent = `${head} (${t.t('modal4.affiliates_count', { count: affiliates.length })})`;
      legalList.appendChild(li);
    }
  };
  renderEntities(); legalPanel.appendChild(legalList);
  const lName = mountField(legalPanel, fields, { name: 'legal_name', label: t.t('modal4.legal_name'), required: true, doc, onChange: () => lName.setError(null) });
  const lEmail = mountField(legalPanel, fields, { name: 'legal_email', label: t.t('modal4.email'), doc });
  const lPhone = mountField(legalPanel, fields, { name: 'legal_phone', label: t.t('modal4.phone'), doc });
  const lWeb = mountField(legalPanel, fields, { name: 'legal_web', label: t.t('modal4.website'), doc });
  let addingEntity = false;
  const addLegalBtn = addBtn(doc, legalPanel, btns, {
    label: t.t('modal4.add_legal_entity'), variant: 'primary',
    onClick: () => {
      if (addingEntity) return;
      const legalName = String(lName.getValue()).trim();
      if (!legalName) { lName.setError(t.t('modal4.required_legal_error')); return; }
      lName.setError(null);
      const facet: LegalEntityFacet = {
        legalName, email: String(lEmail.getValue()).trim() || undefined,
        phone: String(lPhone.getValue()).trim() || undefined, website: String(lWeb.getValue()).trim() || undefined,
      };
      const finalizeEntity = (returnedId: void | string): void => {
        const persistedId = typeof returnedId === 'string' && returnedId.trim().length > 0
          ? returnedId.trim() : `pl-${entities.length + 1}`;
        entities.push({ id: persistedId, facet });
        lName.setValue(''); lEmail.setValue(''); lPhone.setValue(''); lWeb.setValue('');
        renderEntities(); refreshAffiliationOptions();
      };
      const maybePromise = options.onAddLegalEntity?.(facet);
      if (maybePromise && typeof (maybePromise as Promise<void | string>).then === 'function') {
        addingEntity = true; addLegalBtn.setDisabled(true);
        void (maybePromise as Promise<void | string>)
          .then((returnedId) => { finalizeEntity(returnedId); })
          .finally(() => { addingEntity = false; addLegalBtn.setDisabled(false); });
      } else {
        finalizeEntity(maybePromise as void | string);
      }
    },
  }, ['data-action', 'add-legal-entity']);

  // Onglet 3 : Listes partagées inter-Carnets
  const listsPanel = doc.createElement('div');
  const catListEl = doc.createElement('ul'); catListEl.setAttribute('data-shared-list', 'categories');
  const icsListEl = doc.createElement('ul'); icsListEl.setAttribute('data-shared-list', 'ics_recipients');
  const renderSharedLists = (): void => {
    catListEl.replaceChildren(); for (const c of categories) { const li = doc.createElement('li'); li.textContent = c; catListEl.appendChild(li); }
    icsListEl.replaceChildren(); for (const r of recipients) { const li = doc.createElement('li'); li.textContent = r; icsListEl.appendChild(li); }
  };
  renderSharedLists(); listsPanel.appendChild(catListEl);
  const newCatField = mountField(listsPanel, fields, { name: 'new_carnet_cat', label: t.t('modal4.new_category'), doc });
  addBtn(doc, listsPanel, btns, {
    label: t.t('modal4.add_category'), variant: 'neutral',
    onClick: () => {
      const v = String(newCatField.getValue()).trim();
      if (!v || categories.some((c) => c.toLowerCase() === v.toLowerCase())) { newCatField.setValue(''); return; }
      categories.push(v); newCatField.setValue(''); renderSharedLists();
      void options.onUpdateSharedLists?.({ carnetCategories: [...categories], icsRecipients: [...recipients] });
    },
  }, ['data-action', 'add-category']);
  listsPanel.appendChild(icsListEl);
  const newIcsField = mountField(listsPanel, fields, { name: 'new_ics_recipient', label: t.t('modal4.new_ics_recipient'), doc });
  addBtn(doc, listsPanel, btns, {
    label: t.t('modal4.add_ics_recipient'), variant: 'neutral',
    onClick: () => {
      const v = String(newIcsField.getValue()).trim();
      if (!v || recipients.some((r) => r.toLowerCase() === v.toLowerCase())) { newIcsField.setValue(''); return; }
      recipients.push(v); newIcsField.setValue(''); renderSharedLists();
      void options.onUpdateSharedLists?.({ carnetCategories: [...categories], icsRecipients: [...recipients] });
    },
  }, ['data-action', 'add-ics-recipient']);

  // Strictement 2 Annuaires + Listes partagées (zéro 3e onglet Ressources partagées avant Étape 5)
  buildTabInterface(doc, [
    { id: 'person_physical', label: t.t('modal4.tab_persons_physical'), panel: physPanel },
    { id: 'person_legal', label: t.t('modal4.tab_persons_legal'), panel: legalPanel },
    { id: 'shared_lists', label: t.t('modal4.tab_shared_lists'), panel: listsPanel },
  ], content);

  addBtn(doc, footer, btns, { label: t.t('action.close'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  const modal = createModal({
    id: 'cami-modal-shared-catalogs', title: t.t('modal4.title'), scopeBadge: { scope: 'shared' }, content, footer,
    onClose: (reason) => { for (const f of fields) f.unmount(); for (const b of btns) b.unmount(); options.onClose?.(reason); },
    doc, stack,
  });
  modal.open();
  return modal;
}
