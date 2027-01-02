/**
 * @file src/ui-kit/modalDeviceSettings.ts
 * @description Modale 2 — Réglages de cet appareil & Diagnostic (`Q2`, `Q8`, `Q19`, `Q20`, `Q22`, `C4-3`, `C4-7`, `C5-10`).
 */

import type { ButtonLabelMode, DensityId, ThemeId, UUIDv7 } from '../contracts/core.ts';
import type { LicenseTier } from '../contracts/entitlements.ts';
import type { MapProviderId } from '../contracts/shareAndEntities.ts';
import type { DeviceProfileEntry, LocalDeviceSettings } from '../contracts/store.ts';
import type { AnonymizedDiagnosticReport, I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { applyDensity, applyTheme, applyZoomPrefs, getActiveTheme } from '../theme/themeController.ts';
import { createButton, type ButtonController } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';
import { createModal, type ModalController } from './modal.ts';
import { createDeviceProfilesSection, type DeviceProfilesSectionController } from './modalDeviceProfilesSection.ts';
import {
  buildDeviceDiagnosticSection,
  mergeProfilePrefsIntoDraft,
  type PwaUpdateCheckResult,
} from './modalDeviceSettingsHelpers.ts';
import { navigationOverlayStack, type NavigationOverlayStack, type OverlayCloseReason } from './modalStack.ts';
import { createZoomControlPanel } from './zoomPanelAndPinch.ts';

export type { PwaUpdateCheckResult };

type FieldOpts = Parameters<typeof createField>[0];
type ButtonOpts = Parameters<typeof createButton>[0];

export interface DeviceProfilesModalOptions {
  readonly activeProfile: DeviceProfileEntry | null;
  readonly availableProfiles: readonly DeviceProfileEntry[];
  readonly onRenameProfile?: (nextName: string) => void | Promise<void>;
  readonly onResumeProfile?: (profileId: UUIDv7) => void | DeviceProfileEntry | Promise<void | DeviceProfileEntry>;
  readonly onCopyProfile?: (profileId: UUIDv7) => void | DeviceProfileEntry | Promise<void | DeviceProfileEntry>;
  readonly onDeleteProfile?: (profileId: UUIDv7) => void | Promise<void>;
  readonly onReloadProfiles?: () => Promise<{
    readonly activeProfile: DeviceProfileEntry | null;
    readonly availableProfiles: readonly DeviceProfileEntry[];
  }>;
}

export interface DeviceSettingsModalOptions {
  readonly settings: LocalDeviceSettings;
  readonly diagnosticReport: AnonymizedDiagnosticReport;
  readonly schemaVersion?: number;
  readonly deviceProfiles?: DeviceProfilesModalOptions;
  readonly onSave: (next: LocalDeviceSettings) => void | boolean | Promise<void | boolean>;
  readonly onThemePreview?: (theme: ThemeId) => void;
  readonly onToggleDevMode?: (enabled: boolean) => void;
  readonly onCopyDiagnosticReport?: (report: AnonymizedDiagnosticReport) => void | Promise<void>;
  readonly onCheckPwaUpdate?: () => PwaUpdateCheckResult | Promise<PwaUpdateCheckResult>;
  readonly onClearAppCache?: () => void | boolean | Promise<void | boolean>;
  readonly onExportBackupZip?: () => void;
  readonly onRestoreOpfsBackup?: () => void;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

const THEME_DEFS: ReadonlyArray<readonly [ThemeId, string]> = [
  ['dark', 'modal1.theme_dark'],
  ['light', 'modal1.theme_light'],
  ['forest', 'modal1.theme_forest'],
  ['leger', 'modal1.theme_leger'],
];

function makeDeviceSection(doc: Document, title: string): HTMLElement {
  const sec = mkEl(doc, 'section', 'cami-settings-section');
  sec.appendChild(mkEl(doc, 'h3', 'cami-settings-section-title', title));
  return sec;
}

function mountDeviceField(host: HTMLElement, list: FieldController[], opts: FieldOpts): FieldController {
  const field = createField(opts);
  list.push(field);
  field.mount(host);
  return field;
}

function addDeviceButton(
  doc: Document,
  host: HTMLElement,
  list: ButtonController[],
  opts: ButtonOpts,
  attr?: [string, string]
): ButtonController {
  const btn = createButton({ doc, ...opts });
  if (attr) btn.element.setAttribute(attr[0], attr[1]);
  btn.mount(host);
  list.push(btn);
  return btn;
}

/** Modale 2 — Réglages de cet appareil & Diagnostic (portée appareil, zéro mot « Santé »). */
export function openDeviceSettingsModal(options: DeviceSettingsModalOptions): ModalController {
  const doc = resolveDoc(options.doc, 'openDeviceSettingsModal');
  const t = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;

  let initialTheme: ThemeId = options.settings.theme ?? getActiveTheme(doc);
  let initialDensity = options.settings.density;
  let initialZoomPrefs = { ...options.settings.zoomPrefs };
  const initialDevMode = options.settings.devMode;

  // Pass-Through strict : showUnsecuredBadge (déplacé Modale 1 Q20) & calendarMonthPrefs (masqué Q19)
  let draft: LocalDeviceSettings = {
    ...options.settings,
    theme: initialTheme,
    zoomPrefs: { ...options.settings.zoomPrefs },
    calendarMonthPrefs: { ...options.settings.calendarMonthPrefs },
    sensorConsents: { ...options.settings.sensorConsents },
    mapProvider: options.settings.mapProvider ?? 'openstreetmap',
    interactiveEntitiesHeuristicEnabled: options.settings.interactiveEntitiesHeuristicEnabled ?? true,
  };
  let dirty = false;
  let saved = false;
  let inFlight = false;
  let closed = false;

  const content = mkEl(doc, 'div', 'cami-modal-form') as HTMLDivElement;
  const footer = mkEl(doc, 'div', 'cami-modal-actions') as HTMLDivElement;
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];

  const saveErrorEl = mkEl(doc, 'p', 'cami-callout-explain') as HTMLParagraphElement;
  saveErrorEl.setAttribute('role', 'alert');
  saveErrorEl.setAttribute('data-save-error', 'true');
  saveErrorEl.setAttribute('hidden', '');

  let densityField!: FieldController;
  let labelModeField!: FieldController;
  let mapProviderField!: FieldController;
  let entitiesHeuristicField!: FieldController;
  const themeButtons = new Map<ThemeId, ButtonController>();

  const syncThemeBtns = (): void => {
    for (const [id, ctrl] of themeButtons.entries()) {
      const active = id === draft.theme;
      ctrl.element.setAttribute('aria-checked', active ? 'true' : 'false');
      ctrl.element.classList.toggle('cami-btn--primary', active);
    }
  };

  let zoomPanel!: ReturnType<typeof createZoomControlPanel>;
  const resyncFromProfile = (profile: DeviceProfileEntry): void => {
    draft = mergeProfilePrefsIntoDraft(draft, profile.prefs);
    initialTheme = draft.theme ?? initialTheme;
    initialDensity = draft.density;
    initialZoomPrefs = { ...draft.zoomPrefs };
    dirty = false;
    densityField.setValue(draft.density);
    labelModeField.setValue(draft.buttonLabelMode);
    mapProviderField.setValue(draft.mapProvider ?? 'openstreetmap');
    entitiesHeuristicField.setValue(Boolean(draft.interactiveEntitiesHeuristicEnabled));
    zoomPanel.setPrefs(draft.zoomPrefs);
    syncThemeBtns();
    applyTheme(initialTheme, doc, false);
    applyDensity(draft.density, doc, false);
    applyZoomPrefs(draft.zoomPrefs, doc);
  };

  let profilesSection: DeviceProfilesSectionController | null = null;
  if (options.deviceProfiles) {
    profilesSection = createDeviceProfilesSection({
      activeProfile: options.deviceProfiles.activeProfile,
      availableProfiles: options.deviceProfiles.availableProfiles,
      doc,
      stack,
      i18n: t,
      onRenameDraftChange: () => {
        dirty = true;
      },
      onResumeProfile: options.deviceProfiles.onResumeProfile,
      onCopyProfile: options.deviceProfiles.onCopyProfile,
      onDeleteProfile: options.deviceProfiles.onDeleteProfile,
      onReloadProfiles: options.deviceProfiles.onReloadProfiles,
      onProfileApplied: (profile) => resyncFromProfile(profile),
    });
    profilesSection.mount(content);
  }

  // 1. Thème de couleurs indépendant par appareil (Q20 / Q8 — aperçu sans persist localStorage)
  const themeSec = makeDeviceSection(doc, t.t('modal2.theme_section'));
  const themeGroup = mkEl(doc, 'div', 'cami-theme-selector');
  themeGroup.setAttribute('role', 'radiogroup');
  for (const [id, key] of THEME_DEFS) {
    const b = addDeviceButton(
      doc,
      themeGroup,
      btns,
      {
        label: t.t(key),
        variant: id === draft.theme ? 'primary' : 'neutral',
        onClick: () => {
          draft = { ...draft, theme: id };
          dirty = true;
          applyTheme(id, doc, false);
          options.onThemePreview?.(id);
          syncThemeBtns();
        },
      },
      ['data-theme-choice', id]
    );
    b.element.setAttribute('role', 'radio');
    themeButtons.set(id, b);
  }
  syncThemeBtns();
  themeSec.appendChild(themeGroup);
  content.appendChild(themeSec);

  // 2. Densité & Libellés (persist = false en aperçu C4-7, précision Q2 sur Ligne 2)
  const dispSec = makeDeviceSection(doc, t.t('modal2.density_section'));
  densityField = mountDeviceField(dispSec, fields, {
    name: 'density',
    label: t.t('modal2.density_section'),
    control: 'select',
    value: draft.density,
    doc,
    options: [
      { value: 'compact', label: t.t('modal2.density_compact') },
      { value: 'normal', label: t.t('modal2.density_normal') },
      { value: 'comfort', label: t.t('modal2.density_comfort') },
    ],
    onChange: (v) => {
      const nextDensity = String(v) as DensityId;
      draft = { ...draft, density: nextDensity };
      dirty = true;
      applyDensity(nextDensity, doc, false);
    },
  });
  labelModeField = mountDeviceField(dispSec, fields, {
    name: 'button_label_mode',
    label: t.t('modal2.button_labels_section'),
    helpText: t.t('modal2.button_labels_help'),
    control: 'select',
    value: draft.buttonLabelMode,
    doc,
    options: [
      { value: 'icon_text', label: t.t('modal2.button_labels_icon_text') },
      { value: 'icon_only', label: t.t('modal2.button_labels_icon_only') },
      { value: 'text_only', label: t.t('modal2.button_labels_text_only') },
    ],
    onChange: (v) => {
      draft = { ...draft, buttonLabelMode: String(v) as ButtonLabelMode };
      dirty = true;
    },
  });
  content.appendChild(dispSec);

  // 3. Agrandissement dissocié (2 zooms conservés Q8)
  zoomPanel = createZoomControlPanel({
    initialPrefs: draft.zoomPrefs,
    doc,
    i18n: t,
    onChange: (nextZoom) => {
      draft = { ...draft, zoomPrefs: nextZoom };
      dirty = true;
    },
  });
  zoomPanel.mount(content);

  // 4. Entités interactives & Cartes (Calendrier Mensuel masqué Q19 en Pass-Through)
  const entitiesSec = makeDeviceSection(doc, t.t('modal2.entities_section'));
  entitiesSec.setAttribute('data-entities-section', 'true');
  mapProviderField = mountDeviceField(entitiesSec, fields, {
    name: 'map_provider',
    label: t.t('modal2.map_provider_label'),
    control: 'select',
    value: draft.mapProvider ?? 'openstreetmap',
    doc,
    options: [
      { value: 'openstreetmap', label: t.t('modal2.map_provider_openstreetmap') },
      { value: 'google', label: t.t('modal2.map_provider_google') },
      { value: 'apple', label: t.t('modal2.map_provider_apple') },
    ],
    onChange: (v) => {
      draft = { ...draft, mapProvider: String(v) as MapProviderId };
      dirty = true;
    },
  });
  entitiesHeuristicField = mountDeviceField(entitiesSec, fields, {
    name: 'interactive_entities_heuristic',
    label: t.t('modal2.entities_heuristic_label'),
    helpText: t.t('modal2.entities_heuristic_help'),
    control: 'switch',
    value: Boolean(draft.interactiveEntitiesHeuristicEnabled),
    doc,
    onChange: (v) => {
      draft = { ...draft, interactiveEntitiesHeuristicEnabled: Boolean(v) };
      dirty = true;
    },
  });
  content.appendChild(entitiesSec);

  // 5. Mode Développeur local
  const devSec = makeDeviceSection(doc, t.t('modal2.dev_mode_label'));
  const devInspectorHost = doc.createElement('div');
  let tierField: FieldController | null = null;
  const renderDevInspector = (): void => {
    tierField?.unmount();
    tierField = null;
    devInspectorHost.replaceChildren();
    if (!draft.devMode) return;
    const box = mkEl(doc, 'div', 'cami-dev-inspector');
    box.setAttribute('data-dev-inspector', 'true');
    tierField = createField({
      name: 'dev_tier_sim',
      label: t.t('modal2.dev_tier_sim_label'),
      control: 'select',
      value: draft.devTierSim ?? '',
      doc,
      options: [
        { value: '', label: t.t('modal2.dev_tier_real') },
        { value: 'gratuit', label: t.t('tier.gratuit') },
        { value: 'plus', label: t.t('tier.plus') },
        { value: 'complet', label: t.t('tier.complet') },
        { value: 'expert', label: t.t('tier.expert') },
      ],
      onChange: (v) => {
        const s = String(v);
        draft = { ...draft, devTierSim: s ? (s as LicenseTier) : null };
        dirty = true;
      },
    });
    tierField.mount(box);
    const schemaVer = options.schemaVersion ?? options.diagnosticReport.dbSchemaVersion;
    box.appendChild(mkEl(doc, 'p', 'cami-field-help', `schemaVersion: ${schemaVer} · storageMode: ${options.diagnosticReport.storageMode}`));
    devInspectorHost.appendChild(box);
  };
  const devSwitch = mountDeviceField(devSec, fields, {
    name: 'dev_mode',
    label: t.t('modal2.dev_mode_label'),
    control: 'switch',
    value: draft.devMode,
    doc,
    onChange: (v) => {
      const enabled = Boolean(v);
      draft = { ...draft, devMode: enabled, devTierSim: enabled ? draft.devTierSim : null };
      dirty = true;
      options.onToggleDevMode?.(enabled);
      renderDevInspector();
    },
  });
  devSwitch.control.setAttribute('data-dev-mode-toggle', 'true');
  renderDevInspector();
  devSec.appendChild(devInspectorHost);
  content.appendChild(devSec);

  // 6. Diagnostic & Maintenance PWA/Cache (Q22 / C5-10)
  content.appendChild(
    buildDeviceDiagnosticSection({
      doc,
      t,
      report: options.diagnosticReport,
      btns,
      isClosed: () => closed,
      onCopyDiagnosticReport: options.onCopyDiagnosticReport,
      onCheckPwaUpdate: options.onCheckPwaUpdate,
      onClearAppCache: options.onClearAppCache,
      onExportBackupZip: options.onExportBackupZip,
      onRestoreOpfsBackup: options.onRestoreOpfsBackup,
    })
  );
  content.appendChild(saveErrorEl);

  let saveBtn!: ButtonController;
  const submitSave = async (): Promise<void> => {
    if (inFlight) return;
    if (profilesSection) {
      const check = profilesSection.validate();
      if (!check.valid) {
        saveErrorEl.textContent = check.error ?? t.t('profileDevice.error_name_empty');
        saveErrorEl.removeAttribute('hidden');
        return;
      }
    }
    inFlight = true;
    saveBtn.setLoading(true);
    saveErrorEl.setAttribute('hidden', '');
    saveErrorEl.textContent = '';
    try {
      const result = await options.onSave(draft);
      if (result === false) {
        saveErrorEl.textContent = t.t('modal2.save_error_inline');
        saveErrorEl.removeAttribute('hidden');
        return;
      }
      if (profilesSection && options.deviceProfiles?.activeProfile && profilesSection.isDirty()) {
        await options.deviceProfiles.onRenameProfile?.(profilesSection.getDraftName());
      }
      saved = true;
      dirty = false;
      await modal.close('programmatic');
    } catch (err) {
      const msg = err instanceof Error && err.message.trim().length > 0 ? err.message.trim() : t.t('modal2.save_error_inline');
      saveErrorEl.textContent = msg;
      saveErrorEl.removeAttribute('hidden');
    } finally {
      inFlight = false;
      saveBtn.setLoading(false);
    }
  };

  addDeviceButton(doc, footer, btns, {
    label: t.t('action.cancel'),
    variant: 'neutral',
    onClick: () => void modal.close('close_button'),
  });
  saveBtn = addDeviceButton(
    doc,
    footer,
    btns,
    {
      label: t.t('action.save'),
      variant: 'primary',
      onClick: () => void submitSave(),
    },
    ['data-action', 'save-device-settings']
  );

  const modal = createModal({
    id: 'cami-modal-device-settings',
    title: t.t('modal2.title'),
    scopeBadge: { scope: 'device' },
    content,
    footer,
    isFormModal: true,
    isDirty: () => dirty,
    onSaveShortcut: () => void submitSave(),
    onClose: (reason) => {
      closed = true;
      if (!saved) {
        applyTheme(initialTheme, doc, false);
        applyDensity(initialDensity, doc, false);
        applyZoomPrefs(initialZoomPrefs, doc);
        if (draft.devMode !== initialDevMode) options.onToggleDevMode?.(initialDevMode);
      }
      profilesSection?.dispose();
      zoomPanel.dispose();
      tierField?.unmount();
      for (const f of fields) f.unmount();
      for (const b of btns) b.unmount();
      options.onClose?.(reason);
    },
    doc,
    stack,
  });
  modal.open();
  return modal;
}
