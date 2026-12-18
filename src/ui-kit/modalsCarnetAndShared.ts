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
  readonly onAddPhysicalPerson?: (facet: PhysicalPersonFacet, affiliatedEntityIds: string[]) => void | Promise<void>;
  readonly onAddLegalEntity?: (facet: LegalEntityFacet) => void | Promise<void>;
  readonly onUpdateSharedLists?: (next: { carnetCategories: string[]; icsRecipients: string[] }) => void | Promise<void>;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document; readonly stack?: NavigationOverlayStack; readonly i18n?: I18nContract;
}

const resolveDoc = (doc?: Document): Document => {
  const active = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!active) throw new Error('modalsCarnetAndShared requiert un Document actif.');
  return active;
};
const clampInt = (raw: string, min: number, max: number, fallback: number): number => {
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const mountField = (host: HTMLElement, list: FieldController[], opts: FieldOpts): FieldController => {
  const f = createField(opts); list.push(f); f.mount(host); return f;
};
const addBtn = (host: HTMLElement, list: ButtonController[], opts: Parameters<typeof createButton>[0], attr?: [string, string]): ButtonController => {
  const b = createButton(opts);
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
  const doc = resolveDoc(options.doc);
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

  let draft: CarnetSettingsData = { ...options.carnet, enabledModuleIds: [...options.carnet.enabledModuleIds] };
  let dirty = false;
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];
  const badges: BadgeController[] = [];
  const content = doc.createElement('div') as HTMLDivElement; content.className = 'cami-modal-form';
  const footer = doc.createElement('div') as HTMLDivElement; footer.className = 'cami-modal-actions';

  // Onglet 1 : Identité & Accueil
  const p1 = doc.createElement('div');
  mountField(p1, fields, { name: 'carnet_name', label: t.t('modal3.carnet_name'), value: draft.name, required: true, doc, onChange: (v) => { draft = { ...draft, name: String(v).trim() || draft.name }; dirty = true; } });
  mountField(p1, fields, {
    name: 'carnet_category', label: t.t('modal3.carnet_category'), control: 'select', value: draft.categoryId ?? '', doc,
    options: [{ value: '', label: t.t('modal3.uncategorized') }, ...(options.categories ?? []).map((c) => ({ value: c.id, label: c.label }))],
    onChange: (v) => { draft = { ...draft, categoryId: String(v) || null }; dirty = true; },
  });
  const iconPreview = doc.createElement('div'); iconPreview.className = 'cami-carnet-icon-preview';
  iconPreview.appendChild(createIconSvg(draft.iconId, { sizePx: 28, doc }));
  mountField(p1, fields, {
    name: 'carnet_icon', label: 'Icône Clay 3D', control: 'select', value: draft.iconId, doc,
    options: CLAY3D_ICON_IDS.map((id) => ({ value: id, label: `Icône ${id}` })),
    onChange: (v) => { draft = { ...draft, iconId: String(v) }; dirty = true; iconPreview.replaceChildren(createIconSvg(draft.iconId, { sizePx: 28, doc })); },
  });
  p1.appendChild(iconPreview);

  const toneWrap = doc.createElement('div');
  toneWrap.className = 'cami-tone-picker'; toneWrap.setAttribute('role', 'radiogroup'); toneWrap.setAttribute('aria-label', t.t('modal3.carnet_tone'));
  const toneBtns = new Map<CarnetToneId, HTMLButtonElement>();
  const syncTones = (): void => { for (const [tid, b] of toneBtns.entries()) b.setAttribute('aria-checked', tid === draft.toneId ? 'true' : 'false'); };
  for (const tid of TONE_IDS) {
    const tb = doc.createElement('button') as HTMLButtonElement;
    tb.type = 'button'; tb.className = 'cami-tone-swatch'; tb.textContent = `Teinte ${tid}`;
    tb.setAttribute('role', 'radio'); tb.setAttribute('data-carnet-tone', tid);
    tb.addEventListener('click', () => { draft = { ...draft, toneId: tid }; dirty = true; syncTones(); });
    toneWrap.appendChild(tb); toneBtns.set(tid, tb);
  }
  syncTones(); p1.appendChild(toneWrap);
  mountField(p1, fields, {
    name: 'default_view', label: 'Vue par défaut', control: 'select', value: draft.defaultViewId, doc,
    options: [{ value: 'liste', label: t.t('nav.list') }, { value: 'calendrier', label: t.t('nav.calendars') }, { value: 'kanban', label: 'Kanban' }, { value: 'tableau', label: t.t('nav.table') }],
    onChange: (v) => { draft = { ...draft, defaultViewId: String(v) }; dirty = true; },
  });
  const hideComp = mountField(p1, fields, { name: 'hide_completed', label: t.t('modal3.hide_completed'), control: 'switch', value: draft.hideCompletedByDefault, doc, onChange: (v) => { draft = { ...draft, hideCompletedByDefault: Boolean(v) }; dirty = true; } });
  hideComp.control.setAttribute('data-toggle-hide-completed', 'true');
  const hideArch = mountField(p1, fields, { name: 'hide_archivable', label: t.t('modal3.hide_archivable'), control: 'switch', value: draft.hideArchivableByDefault, doc, onChange: (v) => { draft = { ...draft, hideArchivableByDefault: Boolean(v) }; dirty = true; } });
  hideArch.control.setAttribute('data-toggle-hide-archivable', 'true');
  mountField(p1, fields, { name: 'hide_recurrences', label: 'Masquer les récurrences par défaut', control: 'switch', value: draft.hideRecurrencesByDefault, doc, onChange: (v) => { draft = { ...draft, hideRecurrencesByDefault: Boolean(v) }; dirty = true; } });

  // Onglet 2 : Saisie & Calendriers
  const p2 = doc.createElement('div');
  mountField(p2, fields, {
    name: 'default_priority', label: 'Priorité par défaut', control: 'select', value: draft.defaultPriority, doc,
    options: (['normale', 'important', 'urgent', 'critique', 'super'] as const).map((p) => ({ value: p, label: t.t(`priority.${p}`) })),
    onChange: (v) => { draft = { ...draft, defaultPriority: String(v) as PriorityCode }; dirty = true; },
  });
  mountField(p2, fields, {
    name: 'default_status', label: 'Statut par défaut', control: 'select', value: draft.defaultStatus, doc,
    options: SYSTEM_STATUSES.filter((s) => s !== 'supprime').map((s) => ({ value: s, label: t.t(`status.${s}`) })),
    onChange: (v) => { draft = { ...draft, defaultStatus: String(v) as SystemStatusCode }; dirty = true; },
  });
  mountField(p2, fields, { name: 'default_duration', label: 'Durée prévue par défaut (min)', control: 'number', value: draft.defaultDurationMinutes, min: 5, max: 1440, doc, onChange: (v) => { draft = { ...draft, defaultDurationMinutes: clampInt(String(v), 5, 1440, 30) }; dirty = true; } });
  mountField(p2, fields, { name: 'max_media_count', label: 'Plafond médias par élément', control: 'number', value: draft.maxMediaPerElement, min: 0, max: 100, doc, onChange: (v) => { draft = { ...draft, maxMediaPerElement: clampInt(String(v), 0, 100, 10) }; dirty = true; } });
  mountField(p2, fields, { name: 'max_media_mb', label: 'Taille max par média (Mo)', control: 'number', value: draft.maxMediaFileSizeMb, min: 1, max: 200, doc, onChange: (v) => { draft = { ...draft, maxMediaFileSizeMb: clampInt(String(v), 1, 200, 10) }; dirty = true; } });
  mountField(p2, fields, { name: 'day_start', label: 'Début de journée', control: 'time', value: draft.dayStartHour, doc, onChange: (v) => { draft = { ...draft, dayStartHour: String(v) || '08:00' }; dirty = true; } });
  mountField(p2, fields, { name: 'day_end', label: 'Fin de journée', control: 'time', value: draft.dayEndHour, doc, onChange: (v) => { draft = { ...draft, dayEndHour: String(v) || '20:00' }; dirty = true; } });
  mountField(p2, fields, { name: 'slot_step', label: 'Pas de créneau (minutes)', control: 'select', value: String(draft.slotStepMinutes), doc, options: [{ value: '15', label: '15 min' }, { value: '30', label: '30 min' }, { value: '60', label: '60 min' }], onChange: (v) => { draft = { ...draft, slotStepMinutes: clampInt(String(v), 15, 60, 30) }; dirty = true; } });

  // Onglet 3 : Impression, Exports & Métier
  const p3 = doc.createElement('div');
  mountField(p3, fields, { name: 'print_paper', label: 'Format papier', control: 'select', value: draft.printPaperFormat, doc, options: [{ value: 'A4', label: 'A4' }, { value: 'Letter', label: 'Letter' }], onChange: (v) => { draft = { ...draft, printPaperFormat: String(v) as 'A4' | 'Letter' }; dirty = true; } });
  mountField(p3, fields, { name: 'print_orientation', label: 'Orientation', control: 'select', value: draft.printOrientation, doc, options: [{ value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Paysage' }], onChange: (v) => { draft = { ...draft, printOrientation: String(v) as 'portrait' | 'landscape' }; dirty = true; } });
  mountField(p3, fields, { name: 'print_margins', label: 'Marges impression (mm)', control: 'number', value: draft.printMarginsMm, min: 5, max: 40, doc, onChange: (v) => { draft = { ...draft, printMarginsMm: clampInt(String(v), 5, 40, 12) }; dirty = true; } });
  mountField(p3, fields, { name: 'spreadsheet_fmt', label: 'Format tableur par défaut', control: 'select', value: draft.defaultSpreadsheetFormat, doc, options: [{ value: 'xlsx', label: 'Excel (.xlsx)' }, { value: 'csv', label: 'CSV (.csv)' }], onChange: (v) => { draft = { ...draft, defaultSpreadsheetFormat: String(v) as 'xlsx' | 'csv' }; dirty = true; } });
  mountField(p3, fields, { name: 'currency_symbol', label: 'Devise', value: draft.currencySymbol, doc, onChange: (v) => { draft = { ...draft, currencySymbol: String(v).trim() || '€' }; dirty = true; } });
  mountField(p3, fields, { name: 'currency_pos', label: 'Position de la devise', control: 'select', value: draft.currencyPosition, doc, options: [{ value: 'after', label: 'Après le montant (10 €)' }, { value: 'before', label: 'Avant le montant (€ 10)' }], onChange: (v) => { draft = { ...draft, currencyPosition: String(v) as 'after' | 'before' }; dirty = true; } });

  // Onglet 4 : Statuts & Modules (10 briques socles strictement masquées hors devMode)
  const p4 = doc.createElement('div');
  const statusList = doc.createElement('div');
  statusList.className = 'cami-status-locked-list'; statusList.setAttribute('data-system-statuses', 'true');
  for (const st of SYSTEM_STATUSES) { const b = createBadge({ kind: 'status', status: st }); b.mount(statusList); badges.push(b); }
  p4.appendChild(statusList);
  const modSec = doc.createElement('div');
  modSec.className = 'cami-module-selection'; modSec.setAttribute('data-module-selection', 'true');
  const modTitle = doc.createElement('h4'); modTitle.textContent = t.t('modal3.module_selection'); modSec.appendChild(modTitle);
  for (const optMod of options.optionalModules ?? [
    { id: 'etats', label: t.t('brique.etats.label'), enabled: draft.enabledModuleIds.includes('etats') },
    { id: 'finances', label: t.t('brique.finances.label'), enabled: draft.enabledModuleIds.includes('finances') },
    { id: 'acteurs', label: t.t('brique.acteurs.label'), enabled: draft.enabledModuleIds.includes('acteurs') },
  ]) {
    const mf = mountField(modSec, fields, {
      name: `mod_${optMod.id}`, label: optMod.label, control: 'switch',
      value: draft.enabledModuleIds.includes(optMod.id) || optMod.enabled, doc,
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
    const devHead = doc.createElement('h5'); devHead.textContent = 'Inspecteur Mode Développeur — 10 briques socles obligatoires (lecture seule)';
    devBox.appendChild(devHead);
    for (const coreB of MANDATORY_CORE_BRIQUES) {
      const item = doc.createElement('div'); item.className = 'cami-dev-brique-row'; item.setAttribute('data-mandatory-brique', coreB.id);
      item.textContent = `${t.t(coreB.labelKey)} (${coreB.id}) · alwaysActive (lecture seule)`;
      devBox.appendChild(item);
    }
    modSec.appendChild(devBox);
  }
  p4.appendChild(modSec);

  // Onglet 5 : Actions du Carnet (zéro bouton Archives avant Étape 5)
  const p5 = doc.createElement('div'); p5.className = 'cami-carnet-actions-tab';
  addBtn(p5, btns, { label: t.t('nav.trash'), trashIcon: true, variant: 'neutral', onClick: () => options.onOpenTrash?.(draft.id) }, ['data-action', 'carnet-trash']);
  addBtn(p5, btns, { label: t.t('action.check_duplicates'), variant: 'neutral', onClick: () => options.onCheckDuplicates?.(draft.id) }, ['data-action', 'check-duplicates']);
  addBtn(p5, btns, { label: t.t('action.export'), variant: 'neutral', onClick: () => options.onExportCarnet?.(draft.id) }, ['data-action', 'export-carnet']);
  addBtn(p5, btns, {
    label: t.t('modal3.delete_carnet'), variant: 'danger',
    onClick: () => {
      void (async () => {
        const ok = await openConfirmDialog({
          title: t.t('modal3.delete_carnet'), message: `Supprimer le Carnet « ${draft.name} » et tous ses éléments ?`,
          destructive: true, doubleConfirm: true, step2Message: 'Confirmation finale requise : la suppression du Carnet est irréversible.', doc, stack,
        });
        if (ok) { dirty = false; await options.onDeleteCarnet?.(draft.id); await modal.close('programmatic'); }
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

  const submitSave = async (): Promise<void> => { dirty = false; await options.onSave(draft); await modal.close('programmatic'); };
  addBtn(footer, btns, { label: t.t('action.cancel'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  addBtn(footer, btns, { label: t.t('action.save'), variant: 'primary', onClick: () => void submitSave() }, ['data-action', 'save-carnet-settings']);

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
  modal.open();
  return modal;
}

/** Modale 4 — Référentiels partagés (portée partagée, 2 Annuaires + Listes, zéro Ressources partagées). */
export function openSharedCatalogsModal(options: SharedCatalogsModalOptions): ModalController {
  const doc = resolveDoc(options.doc);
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
      const fullName = `${p.facet.firstName ?? ''} ${p.facet.lastName ?? ''}`.trim() || 'Sans nom';
      const rel = p.facet.userRelations?.[0]?.roleLabel ?? '';
      li.textContent = [fullName, p.facet.email, p.facet.mobile, rel].filter(Boolean).join(' · ');
      physList.appendChild(li);
    }
  };
  renderPersons(); physPanel.appendChild(physList);
  const pFirst = mountField(physPanel, fields, { name: 'phys_first', label: 'Prénom', doc });
  const pLast = mountField(physPanel, fields, { name: 'phys_last', label: 'Nom', doc });
  const pEmail = mountField(physPanel, fields, { name: 'phys_email', label: 'E-mail', doc });
  const pMobile = mountField(physPanel, fields, { name: 'phys_mobile', label: 'Mobile', doc });
  const pRel = mountField(physPanel, fields, { name: 'phys_rel', label: 'Rôle vis-à-vis de vous', doc });
  addBtn(physPanel, btns, {
    label: 'Ajouter une personne physique', variant: 'primary',
    onClick: () => {
      const relVal = String(pRel.getValue()).trim();
      const facet: PhysicalPersonFacet = {
        firstName: String(pFirst.getValue()).trim(), lastName: String(pLast.getValue()).trim(),
        email: String(pEmail.getValue()).trim() || undefined, mobile: String(pMobile.getValue()).trim() || undefined,
        userRelations: relVal ? [{ roleTypeId: 'custom', roleLabel: relVal }] : [],
      };
      persons.push({ id: `pp-${persons.length + 1}`, facet }); renderPersons();
      void options.onAddPhysicalPerson?.(facet, []);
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
      li.textContent = `${e.facet.legalName ?? 'Entité'} · ${e.facet.email ?? ''} (${affiliates.length} affilié(s))`;
      legalList.appendChild(li);
    }
  };
  renderEntities(); legalPanel.appendChild(legalList);
  const lName = mountField(legalPanel, fields, { name: 'legal_name', label: 'Raison sociale', doc });
  const lEmail = mountField(legalPanel, fields, { name: 'legal_email', label: 'E-mail', doc });
  const lPhone = mountField(legalPanel, fields, { name: 'legal_phone', label: 'Téléphone standard', doc });
  const lWeb = mountField(legalPanel, fields, { name: 'legal_web', label: 'Site web', doc });
  addBtn(legalPanel, btns, {
    label: 'Ajouter une personne morale', variant: 'primary',
    onClick: () => {
      const facet: LegalEntityFacet = {
        legalName: String(lName.getValue()).trim(), email: String(lEmail.getValue()).trim() || undefined,
        phone: String(lPhone.getValue()).trim() || undefined, website: String(lWeb.getValue()).trim() || undefined,
      };
      entities.push({ id: `pl-${entities.length + 1}`, facet }); renderEntities();
      void options.onAddLegalEntity?.(facet);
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
  const newCatField = mountField(listsPanel, fields, { name: 'new_carnet_cat', label: 'Nouvelle catégorie de Carnet', doc });
  addBtn(listsPanel, btns, {
    label: 'Ajouter catégorie', variant: 'neutral',
    onClick: () => {
      const v = String(newCatField.getValue()).trim(); if (!v) return;
      categories.push(v); newCatField.setValue(''); renderSharedLists();
      void options.onUpdateSharedLists?.({ carnetCategories: [...categories], icsRecipients: [...recipients] });
    },
  });
  listsPanel.appendChild(icsListEl);
  const newIcsField = mountField(listsPanel, fields, { name: 'new_ics_recipient', label: 'Nouveau destinataire .ics', doc });
  addBtn(listsPanel, btns, {
    label: 'Ajouter destinataire .ics', variant: 'neutral',
    onClick: () => {
      const v = String(newIcsField.getValue()).trim(); if (!v) return;
      recipients.push(v); newIcsField.setValue(''); renderSharedLists();
      void options.onUpdateSharedLists?.({ carnetCategories: [...categories], icsRecipients: [...recipients] });
    },
  });

  // Strictement 2 Annuaires + Listes partagées (zéro 3e onglet Ressources partagées avant Étape 5)
  buildTabInterface(doc, [
    { id: 'person_physical', label: t.t('modal4.tab_persons_physical'), panel: physPanel },
    { id: 'person_legal', label: t.t('modal4.tab_persons_legal'), panel: legalPanel },
    { id: 'shared_lists', label: t.t('modal4.tab_shared_lists'), panel: listsPanel },
  ], content);

  addBtn(footer, btns, { label: t.t('action.close'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  const modal = createModal({
    id: 'cami-modal-shared-catalogs', title: t.t('modal4.title'), scopeBadge: { scope: 'shared' }, content, footer,
    onClose: (reason) => { for (const f of fields) f.unmount(); for (const b of btns) b.unmount(); options.onClose?.(reason); },
    doc, stack,
  });
  modal.open();
  return modal;
}
