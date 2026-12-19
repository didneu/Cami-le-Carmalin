/**
 * @file src/ui-kit/modalsGlobalAndDevice.ts
 * @description Modale 1 (Préférences générales & Synchronisation, `'global'`) et
 *   Modale 2 (Réglages appareil & Diagnostic, `'device'`) en DOM pur (`<= 600` l.).
 */

import type { ButtonLabelMode, CalendarHeightMode, DensityId, ThemeId } from '../contracts/core.ts';
import type { LicenseTier } from '../contracts/entitlements.ts';
import type { UserMenuPreferences, UserMenuPreset, UserProfile } from '../contracts/extensibility.ts';
import type { LocalDeviceSettings } from '../contracts/store.ts';
import type { AnonymizedDiagnosticReport, DeltaSyncTransportKind, I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n, isLanguageSelectorVisible } from '../i18n/i18n.ts';
import { applyDensity, applyTheme, applyZoomPrefs } from '../theme/themeController.ts';
import { createButton, type ButtonController } from './button.ts';
import { clampInt, resolveDoc } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';
import { createModal, type ModalController } from './modal.ts';
import { navigationOverlayStack, type NavigationOverlayStack, type OverlayCloseReason } from './modalStack.ts';
import { createZoomControlPanel } from './zoomPanelAndPinch.ts';

type FieldOpts = Parameters<typeof createField>[0];
export interface GlobalAppPreferences {
  readonly theme: ThemeId; readonly rootFolderName: string; readonly syncTransport: DeltaSyncTransportKind;
  readonly syncHeartbeatSeconds: number; readonly maxLocalBackups: number; readonly vaultAutoLockMinutes: number;
}
export interface MenuActionDescriptor { readonly id: string; readonly label: string; readonly locked?: boolean; }
export interface GlobalSettingsModalOptions {
  readonly profile: UserProfile; readonly globalPrefs: GlobalAppPreferences;
  readonly availableMenuActions?: readonly MenuActionDescriptor[];
  readonly onSave: (next: { profile: UserProfile; globalPrefs: GlobalAppPreferences }) => void | Promise<void>;
  readonly onThemePreview?: (theme: ThemeId) => void; readonly onOpenDeviceLabelsSettings?: () => void;
  readonly onOpenBackupZip?: () => void; readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document; readonly stack?: NavigationOverlayStack; readonly i18n?: I18nContract;
}
export interface DeviceSettingsModalOptions {
  readonly settings: LocalDeviceSettings; readonly diagnosticReport: AnonymizedDiagnosticReport;
  readonly schemaVersion?: number;
  readonly onSave: (next: LocalDeviceSettings) => void | Promise<void>;
  readonly onToggleDevMode?: (enabled: boolean) => void;
  readonly onCopyDiagnosticReport?: (report: AnonymizedDiagnosticReport) => void | Promise<void>;
  readonly onExportBackupZip?: () => void; readonly onRestoreOpfsBackup?: () => void;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document; readonly stack?: NavigationOverlayStack; readonly i18n?: I18nContract;
}

function getDefaultMenuActions(t: I18nContract): readonly MenuActionDescriptor[] {
  return [
    { id: 'menu_main', label: t.t('modal1.menu_act_main'), locked: true },
    { id: 'carnet_selector', label: t.t('modal1.menu_act_selector'), locked: true },
    { id: 'new_element', label: t.t('modal1.menu_act_new'), locked: true },
    { id: 'display_filters', label: t.t('modal1.menu_act_filters'), locked: true },
    { id: 'tools', label: t.t('modal1.menu_act_tools'), locked: true },
    { id: 'quick_zoom', label: t.t('modal1.menu_act_zoom') },
    { id: 'print', label: t.t('modal1.menu_act_print') },
    { id: 'trash', label: t.t('modal1.menu_act_trash') },
  ];
}
const THEME_OPTIONS: readonly { id: ThemeId; key: string }[] = [
  { id: 'dark', key: 'modal1.theme_dark' }, { id: 'light', key: 'modal1.theme_light' },
  { id: 'forest', key: 'modal1.theme_forest' }, { id: 'leger', key: 'modal1.theme_leger' },
];

const mkSection = (doc: Document, title: string): HTMLElement => {
  const sec = doc.createElement('section');
  sec.className = 'cami-settings-section';
  const h3 = doc.createElement('h3');
  h3.className = 'cami-settings-section-title';
  h3.textContent = title;
  sec.appendChild(h3);
  return sec;
};
const formatBytesKb = (bytes: number): string => {
  const s = Number.isFinite(bytes) && bytes >= 0 ? bytes : 0;
  return s >= 1024 * 1024 ? `${(s / (1024 * 1024)).toFixed(1)} Mo` : `${Math.round(s / 1024)} Ko`;
};
const mountField = (host: HTMLElement, list: FieldController[], opts: FieldOpts): FieldController => {
  const f = createField(opts); list.push(f); f.mount(host); return f;
};
const addBtn = (doc: Document, host: HTMLElement, list: ButtonController[], opts: Parameters<typeof createButton>[0], attr?: [string, string]): ButtonController => {
  const b = createButton({ doc, ...opts });
  if (attr) b.element.setAttribute(attr[0], attr[1]);
  b.mount(host); list.push(b); return b;
};

/** Modale 1 — Préférences générales & Synchronisation (portée globale). */
export function openGlobalSettingsModal(options: GlobalSettingsModalOptions): ModalController {
  const doc = resolveDoc(options.doc, 'openGlobalSettingsModal');
  const t = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const initialTheme = options.globalPrefs.theme;
  const catalog = options.availableMenuActions ?? getDefaultMenuActions(t);

  let draftProfile: UserProfile = {
    ...options.profile,
    icsOwnCalendarTarget: options.profile.icsOwnCalendarTarget ?? options.profile.email ?? '',
    icsPreferLocalOpen: options.profile.icsPreferLocalOpen ?? true,
    menuPrefs: {
      preset: options.profile.menuPrefs.preset,
      pinnedActionIds: [...options.profile.menuPrefs.pinnedActionIds],
      actionOrder: [...options.profile.menuPrefs.actionOrder],
    },
  };
  let draftPrefs: GlobalAppPreferences = { ...options.globalPrefs, rootFolderName: options.globalPrefs.rootFolderName || 'Cami-le-Carmalin' };
  let icsTouched = Boolean(options.profile.icsOwnCalendarTarget && options.profile.icsOwnCalendarTarget !== options.profile.email);
  let dirty = false;
  let saved = false;
  const content = doc.createElement('div') as HTMLDivElement;
  content.className = 'cami-modal-form';
  const footer = doc.createElement('div') as HTMLDivElement;
  footer.className = 'cami-modal-actions';
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];

  // 1. Profil utilisateur (aucun sélecteur de langue tant que isLanguageSelectorVisible() === false)
  const profileSec = mkSection(doc, t.t('modal1.profile_section'));
  mountField(profileSec, fields, {
    name: 'display_name',
    label: t.t('modal1.display_name'),
    value: draftProfile.displayName,
    doc,
    onChange: (v) => { draftProfile = { ...draftProfile, displayName: String(v) }; dirty = true; },
  });
  const icsField = createField({
    name: 'ics_target',
    label: t.t('modal1.ics_target'),
    placeholder: t.t('modal1.ics_target_placeholder'),
    helpText: t.t('modal1.ics_target_help'),
    value: draftProfile.icsOwnCalendarTarget ?? '',
    doc,
    onChange: (v) => {
      icsTouched = true;
      draftProfile = { ...draftProfile, icsOwnCalendarTarget: String(v) };
      dirty = true;
    },
  });
  mountField(profileSec, fields, {
    name: 'email',
    label: t.t('modal1.email'),
    value: draftProfile.email ?? '',
    doc,
    onChange: (v) => {
      const emailVal = String(v);
      draftProfile = { ...draftProfile, email: emailVal };
      if (!icsTouched) {
        icsField.setValue(emailVal);
        draftProfile = { ...draftProfile, icsOwnCalendarTarget: emailVal };
      }
      dirty = true;
    },
  });
  const privacyNotice = doc.createElement('p');
  privacyNotice.className = 'cami-profile-privacy-notice';
  privacyNotice.setAttribute('data-privacy-notice', 'profile-local');
  privacyNotice.textContent = t.t('profile.local_privacy_notice');
  profileSec.appendChild(privacyNotice);

  fields.push(icsField);
  icsField.mount(profileSec);
  mountField(profileSec, fields, {
    name: 'ics_prefer_local',
    label: t.t('modal1.ics_prefer_local'),
    control: 'switch',
    value: Boolean(draftProfile.icsPreferLocalOpen),
    doc,
    onChange: (v) => { draftProfile = { ...draftProfile, icsPreferLocalOpen: Boolean(v) }; dirty = true; },
  });
  if (isLanguageSelectorVisible()) {
    mountField(profileSec, fields, {
      name: 'locale',
      label: t.t('modal1.language_label'),
      control: 'select',
      value: draftProfile.locale,
      options: [{ value: 'fr', label: 'Français' }],
      doc,
    });
  }
  content.appendChild(profileSec);

  // 2. Apparence : 4 thèmes officiels avec aperçu immédiat
  const themeSec = mkSection(doc, t.t('modal1.theme_section'));
  const themeGroup = doc.createElement('div');
  themeGroup.className = 'cami-theme-selector';
  themeGroup.setAttribute('role', 'radiogroup');
  const themeButtons = new Map<ThemeId, ButtonController>();
  const syncThemeBtns = (): void => {
    for (const [id, ctrl] of themeButtons.entries()) {
      const active = id === draftPrefs.theme;
      ctrl.element.setAttribute('aria-checked', active ? 'true' : 'false');
      ctrl.element.classList.toggle('cami-btn--primary', active);
    }
  };
  for (const opt of THEME_OPTIONS) {
    const b = addBtn(doc, themeGroup, btns, {
      label: t.t(opt.key), variant: opt.id === draftPrefs.theme ? 'primary' : 'neutral',
      onClick: () => { draftPrefs = { ...draftPrefs, theme: opt.id }; dirty = true; applyTheme(opt.id, doc, false); options.onThemePreview?.(opt.id); syncThemeBtns(); },
    }, ['data-theme-choice', opt.id]);
    b.element.setAttribute('role', 'radio');
    themeButtons.set(opt.id, b);
  }
  syncThemeBtns();
  themeSec.appendChild(themeGroup);
  content.appendChild(themeSec);

  // 3. Personnalisation des menus (Option M1)
  const menuSec = mkSection(doc, t.t('modal1.menu_custom_section'));
  const orderListHost = doc.createElement('div');
  orderListHost.className = 'cami-menu-order-list';
  let rowButtons: ButtonController[] = [];
  const getOrderedIds = (): string[] => {
    const known = catalog.map((a) => a.id);
    const merged = draftProfile.menuPrefs.actionOrder.filter((id) => known.includes(id));
    for (const id of known) if (!merged.includes(id)) merged.push(id);
    return merged;
  };
  const updateMenuPrefs = (patch: Partial<UserMenuPreferences>): void => {
    draftProfile = { ...draftProfile, menuPrefs: { ...draftProfile.menuPrefs, ...patch } };
    dirty = true;
  };
  const presetField = mountField(menuSec, fields, {
    name: 'menu_preset', label: t.t('modal1.menu_preset_label'), control: 'select', value: draftProfile.menuPrefs.preset, doc,
    options: [
      { value: 'epure', label: t.t('modal1.menu_preset_epure') },
      { value: 'complet', label: t.t('modal1.menu_preset_complet') },
      { value: 'personnalise', label: t.t('modal1.menu_preset_custom') },
    ],
    onChange: (v) => {
      const preset = String(v) as UserMenuPreset;
      const pinned = preset === 'complet' ? catalog.map((a) => a.id) : preset === 'epure' ? catalog.filter((a) => a.locked).map((a) => a.id) : draftProfile.menuPrefs.pinnedActionIds;
      updateMenuPrefs({ preset, pinnedActionIds: pinned });
      renderMenuOrderList();
    },
  });

  function renderMenuOrderList(): void {
    for (const rb of rowButtons) rb.unmount();
    rowButtons = [];
    orderListHost.replaceChildren();
    const orderedIds = getOrderedIds();
    orderedIds.forEach((id, idx) => {
      const desc = catalog.find((a) => a.id === id) ?? { id, label: id };
      const row = doc.createElement('div');
      row.className = 'cami-menu-order-row';
      row.setAttribute('data-menu-order-id', id);
      if (desc.locked) row.setAttribute('data-locked-action', 'true');
      const lbl = doc.createElement('span'); lbl.textContent = desc.label; row.appendChild(lbl);
      if (desc.locked) {
        const tag = doc.createElement('span'); tag.className = 'cami-badge'; tag.textContent = t.t('modal1.menu_locked_tag'); row.appendChild(tag);
      } else {
        const chk = doc.createElement('input') as HTMLInputElement;
        chk.type = 'checkbox'; chk.setAttribute('type', 'checkbox');
        chk.checked = draftProfile.menuPrefs.pinnedActionIds.includes(id);
        chk.setAttribute('data-menu-pin', id); chk.setAttribute('aria-label', t.t('modal1.menu_pin_aria', { label: desc.label }));
        chk.addEventListener('change', () => {
          const next = new Set(draftProfile.menuPrefs.pinnedActionIds);
          if (chk.checked) next.add(id); else next.delete(id);
          presetField.setValue('personnalise');
          updateMenuPrefs({ preset: 'personnalise', pinnedActionIds: Array.from(next) });
        });
        row.appendChild(chk);
      }
      const swap = (tIdx: number): void => {
        const next = [...orderedIds];
        [next[idx], next[tIdx]] = [next[tIdx], next[idx]];
        presetField.setValue('personnalise');
        updateMenuPrefs({ preset: 'personnalise', actionOrder: next });
        renderMenuOrderList();
      };
      addBtn(doc, row, rowButtons, { label: '↑', variant: 'ghost', ariaLabel: t.t('modal1.menu_move_up_aria', { label: desc.label }), disabled: idx === 0, onClick: () => swap(idx - 1) }, ['data-menu-move', 'up']);
      addBtn(doc, row, rowButtons, { label: '↓', variant: 'ghost', ariaLabel: t.t('modal1.menu_move_down_aria', { label: desc.label }), disabled: idx === orderedIds.length - 1, onClick: () => swap(idx + 1) }, ['data-menu-move', 'down']);
      orderListHost.appendChild(row);
    });
  }
  renderMenuOrderList();
  menuSec.appendChild(orderListHost);
  addBtn(doc, menuSec, btns, { label: t.t('modal1.menu_device_labels_link'), variant: 'ghost', onClick: () => options.onOpenDeviceLabelsSettings?.() }, ['data-action', 'open-device-labels']);
  content.appendChild(menuSec);

  // 4. Dossier externe, Synchronisation & Sécurité
  const syncSec = mkSection(doc, t.t('modal1.sync_section'));
  mountField(syncSec, fields, { name: 'root_folder_name', label: t.t('modal1.root_folder_name'), value: draftPrefs.rootFolderName, doc, onChange: (v) => { draftPrefs = { ...draftPrefs, rootFolderName: String(v).trim() || 'Cami-le-Carmalin' }; dirty = true; } });
  mountField(syncSec, fields, {
    name: 'sync_transport', label: t.t('modal1.sync_transport_label'), control: 'select', value: draftPrefs.syncTransport, doc,
    options: [
      { value: 'none', label: t.t('modal1.sync_transport_none') }, { value: 'local_folder', label: t.t('modal1.sync_transport_local_folder') },
      { value: 'google_drive', label: t.t('modal1.sync_transport_google_drive') }, { value: 'android_saf', label: t.t('modal1.sync_transport_android_saf') },
      { value: 'onedrive', label: t.t('modal1.sync_transport_onedrive') }, { value: 'php_server', label: t.t('modal1.sync_transport_php_server') },
    ],
    onChange: (v) => { draftPrefs = { ...draftPrefs, syncTransport: String(v) as DeltaSyncTransportKind }; dirty = true; },
  });
  mountField(syncSec, fields, { name: 'sync_heartbeat', label: t.t('modal1.sync_heartbeat_label'), control: 'number', value: draftPrefs.syncHeartbeatSeconds, min: 5, max: 3600, doc, onChange: (v) => { draftPrefs = { ...draftPrefs, syncHeartbeatSeconds: clampInt(String(v), 5, 3600, 30) }; dirty = true; } });
  mountField(syncSec, fields, { name: 'max_local_backups', label: t.t('modal1.max_backups'), control: 'number', value: draftPrefs.maxLocalBackups, min: 1, max: 50, doc, onChange: (v) => { draftPrefs = { ...draftPrefs, maxLocalBackups: clampInt(String(v), 1, 50, 10) }; dirty = true; } });
  mountField(syncSec, fields, { name: 'vault_autolock', label: t.t('modal1.vault_autolock_label'), control: 'number', value: draftPrefs.vaultAutoLockMinutes, min: 1, max: 240, doc, onChange: (v) => { draftPrefs = { ...draftPrefs, vaultAutoLockMinutes: clampInt(String(v), 1, 240, 15) }; dirty = true; } });
  addBtn(doc, syncSec, btns, { label: t.t('menu.backup_restore'), variant: 'neutral', onClick: () => options.onOpenBackupZip?.() }, ['data-action', 'open-backup-zip']);
  content.appendChild(syncSec);

  const submitSave = async (): Promise<void> => {
    await options.onSave({ profile: draftProfile, globalPrefs: draftPrefs });
    saved = true; dirty = false;
    await modal.close('programmatic');
  };
  addBtn(doc, footer, btns, { label: t.t('action.cancel'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  addBtn(doc, footer, btns, { label: t.t('action.save'), variant: 'primary', onClick: () => void submitSave() }, ['data-action', 'save-global-settings']);

  const modal = createModal({
    id: 'cami-modal-global-settings', title: t.t('modal1.title'), scopeBadge: { scope: 'global' },
    content, footer, isFormModal: true, isDirty: () => dirty, onSaveShortcut: () => void submitSave(),
    onClose: (reason) => {
      if (!saved) applyTheme(initialTheme, doc, false);
      for (const f of fields) f.unmount();
      for (const b of [...btns, ...rowButtons]) b.unmount();
      options.onClose?.(reason);
    },
    doc, stack,
  });
  modal.open();
  return modal;
}

/** Modale 2 — Réglages de cet appareil & Diagnostic (portée appareil, zéro mot « Santé »). */
export function openDeviceSettingsModal(options: DeviceSettingsModalOptions): ModalController {
  const doc = resolveDoc(options.doc, 'openDeviceSettingsModal');
  const t = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const initialDensity = options.settings.density;
  const initialZoomPrefs = { ...options.settings.zoomPrefs };
  const initialDevMode = options.settings.devMode;
  let draft: LocalDeviceSettings = {
    ...options.settings,
    zoomPrefs: { ...options.settings.zoomPrefs },
    calendarMonthPrefs: { ...options.settings.calendarMonthPrefs },
    sensorConsents: { ...options.settings.sensorConsents },
  };
  let dirty = false;
  let saved = false;
  const content = doc.createElement('div') as HTMLDivElement;
  content.className = 'cami-modal-form';
  const footer = doc.createElement('div') as HTMLDivElement;
  footer.className = 'cami-modal-actions';
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];

  const dispSec = mkSection(doc, t.t('modal2.density_section'));
  mountField(dispSec, fields, {
    name: 'density', label: t.t('modal2.density_section'), control: 'select', value: draft.density, doc,
    options: [{ value: 'compact', label: t.t('modal2.density_compact') }, { value: 'normal', label: t.t('modal2.density_normal') }, { value: 'comfort', label: t.t('modal2.density_comfort') }],
    onChange: (v) => { const d = String(v) as DensityId; draft = { ...draft, density: d }; dirty = true; applyDensity(d, doc); },
  });
  mountField(dispSec, fields, {
    name: 'button_label_mode', label: t.t('modal2.button_labels_section'), control: 'select', value: draft.buttonLabelMode, doc,
    options: [{ value: 'icon_text', label: t.t('modal2.button_labels_icon_text') }, { value: 'icon_only', label: t.t('modal2.button_labels_icon_only') }, { value: 'text_only', label: t.t('modal2.button_labels_text_only') }],
    onChange: (v) => { draft = { ...draft, buttonLabelMode: String(v) as ButtonLabelMode }; dirty = true; },
  });
  mountField(dispSec, fields, { name: 'show_unsecured_badge', label: t.t('modal2.security_badge_toggle'), control: 'switch', value: draft.showUnsecuredBadge, doc, onChange: (v) => { draft = { ...draft, showUnsecuredBadge: Boolean(v) }; dirty = true; } });
  content.appendChild(dispSec);

  const zoomPanel = createZoomControlPanel({ initialPrefs: draft.zoomPrefs, doc, i18n: t, onChange: (nextZoom) => { draft = { ...draft, zoomPrefs: nextZoom }; dirty = true; } });
  zoomPanel.mount(content);

  const calSec = mkSection(doc, t.t('modal2.calendar_prefs_section'));
  mountField(calSec, fields, {
    name: 'calendar_height_mode', label: t.t('modal2.cal_height_label'), control: 'select', value: draft.calendarMonthPrefs.heightMode, doc,
    options: [
      { value: 'adaptive_week', label: t.t('modal2.cal_height_adaptive') },
      { value: 'weighted_month', label: t.t('modal2.cal_height_weighted') },
      { value: 'fixed', label: t.t('modal2.cal_height_fixed') },
    ],
    onChange: (v) => { draft = { ...draft, calendarMonthPrefs: { ...draft.calendarMonthPrefs, heightMode: String(v) as CalendarHeightMode } }; dirty = true; },
  });
  mountField(calSec, fields, {
    name: 'calendar_max_items', label: t.t('modal2.cal_max_items'), control: 'number', value: draft.calendarMonthPrefs.maxItemsPerCell ?? 4, min: 1, max: 20, doc,
    onChange: (v) => { draft = { ...draft, calendarMonthPrefs: { ...draft.calendarMonthPrefs, maxItemsPerCell: clampInt(String(v), 1, 20, 4) } }; dirty = true; },
  });
  content.appendChild(calSec);

  const devSec = mkSection(doc, t.t('modal2.dev_mode_label'));
  const devInspectorHost = doc.createElement('div');
  let tierField: FieldController | null = null;
  const renderDevInspector = (): void => {
    tierField?.unmount(); tierField = null; devInspectorHost.replaceChildren();
    if (!draft.devMode) return;
    const box = doc.createElement('div');
    box.className = 'cami-dev-inspector';
    box.setAttribute('data-dev-inspector', 'true');
    tierField = createField({
      name: 'dev_tier_sim', label: t.t('modal2.dev_tier_sim_label'), control: 'select', value: draft.devTierSim ?? '', doc,
      options: [
        { value: '', label: t.t('modal2.dev_tier_real') },
        { value: 'gratuit', label: t.t('tier.gratuit') },
        { value: 'plus', label: t.t('tier.plus') },
        { value: 'complet', label: t.t('tier.complet') },
        { value: 'expert', label: t.t('tier.expert') },
      ],
      onChange: (v) => { const s = String(v); draft = { ...draft, devTierSim: s ? (s as LicenseTier) : null }; dirty = true; },
    });
    tierField.mount(box);
    const meta = doc.createElement('p'); meta.className = 'cami-field-help';
    meta.textContent = `schemaVersion: ${options.schemaVersion ?? options.diagnosticReport.dbSchemaVersion} · storageMode: ${options.diagnosticReport.storageMode}`;
    box.appendChild(meta);
    devInspectorHost.appendChild(box);
  };
  const devSwitch = mountField(devSec, fields, {
    name: 'dev_mode', label: t.t('modal2.dev_mode_label'), control: 'switch', value: draft.devMode, doc,
    onChange: (v) => {
      const enabled = Boolean(v);
      draft = { ...draft, devMode: enabled, devTierSim: enabled ? draft.devTierSim : null };
      dirty = true; options.onToggleDevMode?.(enabled); renderDevInspector();
    },
  });
  devSwitch.control.setAttribute('data-dev-mode-toggle', 'true');
  renderDevInspector();
  devSec.appendChild(devInspectorHost);
  content.appendChild(devSec);

  const diagSec = mkSection(doc, t.t('modal2.diagnostic_title'));
  diagSec.setAttribute('data-diagnostic-panel', 'true');
  const rep = options.diagnosticReport;
  const rows: Array<[string, string]> = [
    [t.t('modal2.diagnostic_version'), rep.appVersion],
    [t.t('modal2.diagnostic_opfs'), `${rep.storageMode} (${t.t(rep.storagePersisted ? 'modal2.storage_persistent' : 'modal2.storage_temporary')})`],
    [t.t('modal2.diagnostic_quick_check'), rep.quickCheckStatus],
    [t.t('modal2.diagnostic_quota'), t.t('modal2.quota_summary', { sqlite: formatBytesKb(rep.quotaUsageBytes.sqliteBytes), media: formatBytesKb(rep.quotaUsageBytes.mediaBytes) })],
    [t.t('modal2.diagnostic_sw'), rep.swState],
    [t.t('modal1.sync_transport_label'), rep.syncTransportType],
  ];
  for (const [k, v] of rows) {
    const p = doc.createElement('p'); p.className = 'cami-diag-row'; p.textContent = `${k} : ${v}`; diagSec.appendChild(p);
  }
  const errTitle = doc.createElement('p'); errTitle.className = 'cami-diag-errors-title';
  errTitle.textContent = t.t('modal2.diagnostic_errors', { count: rep.recentErrors.length });
  diagSec.appendChild(errTitle);
  const errList = doc.createElement('ul'); errList.className = 'cami-diag-errors-list';
  for (const err of rep.recentErrors.slice(0, 20)) {
    const li = doc.createElement('li'); li.textContent = `${err.source} · ${err.code}`; errList.appendChild(li);
  }
  diagSec.appendChild(errList);

  const diagActions = doc.createElement('div');
  diagActions.className = 'cami-diag-actions';
  addBtn(doc, diagActions, btns, {
    label: t.t('modal2.diagnostic_copy'), variant: 'neutral',
    onClick: () => {
      if (options.onCopyDiagnosticReport) { void options.onCopyDiagnosticReport(rep); return; }
      const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
      if (clip && typeof clip.writeText === 'function') void clip.writeText(JSON.stringify(rep, null, 2));
    },
  }, ['data-action', 'copy-diagnostic']);
  addBtn(doc, diagActions, btns, { label: t.t('modal2.diagnostic_export_zip'), variant: 'neutral', onClick: () => options.onExportBackupZip?.() }, ['data-action', 'export-zip']);
  addBtn(doc, diagActions, btns, { label: t.t('modal2.diagnostic_restore_opfs'), variant: 'neutral', onClick: () => options.onRestoreOpfsBackup?.() }, ['data-action', 'restore-opfs']);
  diagSec.appendChild(diagActions);
  content.appendChild(diagSec);

  const submitSave = async (): Promise<void> => {
    await options.onSave(draft);
    saved = true; dirty = false;
    await modal.close('programmatic');
  };
  addBtn(doc, footer, btns, { label: t.t('action.cancel'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  addBtn(doc, footer, btns, { label: t.t('action.save'), variant: 'primary', onClick: () => void submitSave() }, ['data-action', 'save-device-settings']);

  const modal = createModal({
    id: 'cami-modal-device-settings', title: t.t('modal2.title'), scopeBadge: { scope: 'device' },
    content, footer, isFormModal: true, isDirty: () => dirty, onSaveShortcut: () => void submitSave(),
    onClose: (reason) => {
      if (!saved) {
        applyDensity(initialDensity, doc);
        applyZoomPrefs(initialZoomPrefs, doc);
        if (draft.devMode !== initialDevMode) options.onToggleDevMode?.(initialDevMode);
      }
      zoomPanel.dispose(); tierField?.unmount();
      for (const f of fields) f.unmount();
      for (const b of btns) b.unmount();
      options.onClose?.(reason);
    },
    doc, stack,
  });
  modal.open();
  return modal;
}
