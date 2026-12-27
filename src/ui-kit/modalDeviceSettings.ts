/**
 * @file src/ui-kit/modalDeviceSettings.ts
 * @description Modale 2 — Réglages de cet appareil & Diagnostic (portée appareil, `<= 18 Ko`,
 *   aéré 0 multi-instructions, section Entités & Cartes et transaction `A4`).
 */

import type { ButtonLabelMode, CalendarHeightMode, DensityId, UUIDv7 } from '../contracts/core.ts';
import type { LicenseTier } from '../contracts/entitlements.ts';
import type { MapProviderId } from '../contracts/shareAndEntities.ts';
import type { DeviceProfileEntry, LocalDeviceSettings } from '../contracts/store.ts';
import type { AnonymizedDiagnosticReport, I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { applyDensity, applyZoomPrefs } from '../theme/themeController.ts';
import { createButton, type ButtonController } from './button.ts';
import { clampInt, mkEl, resolveDoc } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';
import { createModal, type ModalController } from './modal.ts';
import {
  createDeviceProfilesSection,
  type DeviceProfilesSectionController,
} from './modalDeviceProfilesSection.ts';
import {
  navigationOverlayStack,
  type NavigationOverlayStack,
  type OverlayCloseReason,
} from './modalStack.ts';
import { createZoomControlPanel } from './zoomPanelAndPinch.ts';

type FieldOpts = Parameters<typeof createField>[0];
type ButtonOpts = Parameters<typeof createButton>[0];

export interface DeviceProfilesModalOptions {
  readonly activeProfile: DeviceProfileEntry | null;
  readonly availableProfiles: readonly DeviceProfileEntry[];
  readonly onRenameProfile?: (nextName: string) => void | Promise<void>;
  readonly onResumeProfile?: (profileId: UUIDv7) => void | Promise<void>;
  readonly onCopyProfile?: (profileId: UUIDv7) => void | Promise<void>;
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
  readonly onSave: (next: LocalDeviceSettings) => void | Promise<void>;
  readonly onToggleDevMode?: (enabled: boolean) => void;
  readonly onCopyDiagnosticReport?: (report: AnonymizedDiagnosticReport) => void | Promise<void>;
  readonly onExportBackupZip?: () => void;
  readonly onRestoreOpfsBackup?: () => void;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

function makeDeviceSection(doc: Document, title: string): HTMLElement {
  const sec = mkEl(doc, 'section', 'cami-settings-section');
  sec.appendChild(mkEl(doc, 'h3', 'cami-settings-section-title', title));
  return sec;
}

function formatBytesSize(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes >= 0 ? bytes : 0;
  if (safe >= 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(1)} Mo`;
  }
  return `${Math.round(safe / 1024)} Ko`;
}

function mountDeviceField(
  host: HTMLElement,
  list: FieldController[],
  opts: FieldOpts
): FieldController {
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
  if (attr) {
    btn.element.setAttribute(attr[0], attr[1]);
  }
  btn.mount(host);
  list.push(btn);
  return btn;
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
    mapProvider: options.settings.mapProvider ?? 'openstreetmap',
    interactiveEntitiesHeuristicEnabled: options.settings.interactiveEntitiesHeuristicEnabled ?? true,
  };
  let dirty = false;
  let saved = false;
  let inFlight = false;

  const content = mkEl(doc, 'div', 'cami-modal-form') as HTMLDivElement;
  const footer = mkEl(doc, 'div', 'cami-modal-actions') as HTMLDivElement;
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];

  const saveErrorEl = mkEl(doc, 'p', 'cami-callout-explain') as HTMLParagraphElement;
  saveErrorEl.setAttribute('role', 'alert');
  saveErrorEl.setAttribute('data-save-error', 'true');
  saveErrorEl.setAttribute('hidden', '');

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
    });
    profilesSection.mount(content);
  }

  const dispSec = makeDeviceSection(doc, t.t('modal2.density_section'));
  mountDeviceField(dispSec, fields, {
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
      applyDensity(nextDensity, doc);
    },
  });
  mountDeviceField(dispSec, fields, {
    name: 'button_label_mode',
    label: t.t('modal2.button_labels_section'),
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
  mountDeviceField(dispSec, fields, {
    name: 'show_unsecured_badge',
    label: t.t('modal2.security_badge_toggle'),
    control: 'switch',
    value: draft.showUnsecuredBadge,
    doc,
    onChange: (v) => {
      draft = { ...draft, showUnsecuredBadge: Boolean(v) };
      dirty = true;
    },
  });
  content.appendChild(dispSec);

  const zoomPanel = createZoomControlPanel({
    initialPrefs: draft.zoomPrefs,
    doc,
    i18n: t,
    onChange: (nextZoom) => {
      draft = { ...draft, zoomPrefs: nextZoom };
      dirty = true;
    },
  });
  zoomPanel.mount(content);

  const calSec = makeDeviceSection(doc, t.t('modal2.calendar_prefs_section'));
  mountDeviceField(calSec, fields, {
    name: 'calendar_height_mode',
    label: t.t('modal2.cal_height_label'),
    control: 'select',
    value: draft.calendarMonthPrefs.heightMode,
    doc,
    options: [
      { value: 'adaptive_week', label: t.t('modal2.cal_height_adaptive') },
      { value: 'weighted_month', label: t.t('modal2.cal_height_weighted') },
      { value: 'fixed', label: t.t('modal2.cal_height_fixed') },
    ],
    onChange: (v) => {
      draft = {
        ...draft,
        calendarMonthPrefs: {
          ...draft.calendarMonthPrefs,
          heightMode: String(v) as CalendarHeightMode,
        },
      };
      dirty = true;
    },
  });
  mountDeviceField(calSec, fields, {
    name: 'calendar_max_items',
    label: t.t('modal2.cal_max_items'),
    control: 'number',
    value: draft.calendarMonthPrefs.maxItemsPerCell ?? 4,
    min: 1,
    max: 20,
    doc,
    onChange: (v) => {
      draft = {
        ...draft,
        calendarMonthPrefs: {
          ...draft.calendarMonthPrefs,
          maxItemsPerCell: clampInt(String(v), 1, 20, 4),
        },
      };
      dirty = true;
    },
  });
  content.appendChild(calSec);

  const entitiesSec = makeDeviceSection(doc, t.t('modal2.entities_section'));
  entitiesSec.setAttribute('data-entities-section', 'true');
  mountDeviceField(entitiesSec, fields, {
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
  mountDeviceField(entitiesSec, fields, {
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
    const metaText = `schemaVersion: ${schemaVer} · storageMode: ${options.diagnosticReport.storageMode}`;
    box.appendChild(mkEl(doc, 'p', 'cami-field-help', metaText));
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

  const diagSec = makeDeviceSection(doc, t.t('modal2.diagnostic_title'));
  diagSec.setAttribute('data-diagnostic-panel', 'true');
  const rep = options.diagnosticReport;
  const storageScopeKey = rep.storagePersisted
    ? 'modal2.storage_persistent'
    : 'modal2.storage_temporary';
  const rows: Array<[string, string]> = [
    [t.t('modal2.diagnostic_version'), rep.appVersion],
    [t.t('modal2.diagnostic_opfs'), `${rep.storageMode} (${t.t(storageScopeKey)})`],
    [t.t('modal2.diagnostic_quick_check'), rep.quickCheckStatus],
    [
      t.t('modal2.diagnostic_quota'),
      t.t('modal2.quota_summary', {
        sqlite: formatBytesSize(rep.quotaUsageBytes.sqliteBytes),
        media: formatBytesSize(rep.quotaUsageBytes.mediaBytes),
      }),
    ],
    [t.t('modal2.diagnostic_sw'), rep.swState],
    [t.t('modal1.sync_transport_label'), rep.syncTransportType],
  ];
  for (const [k, v] of rows) {
    diagSec.appendChild(mkEl(doc, 'p', 'cami-diag-row', `${k} : ${v}`));
  }
  const errTitleText = t.t('modal2.diagnostic_errors', { count: rep.recentErrors.length });
  diagSec.appendChild(mkEl(doc, 'p', 'cami-diag-errors-title', errTitleText));
  const errList = mkEl(doc, 'ul', 'cami-diag-errors-list');
  for (const err of rep.recentErrors.slice(0, 20)) {
    errList.appendChild(mkEl(doc, 'li', undefined, `${err.source} · ${err.code}`));
  }
  diagSec.appendChild(errList);

  const diagActions = mkEl(doc, 'div', 'cami-diag-actions');
  addDeviceButton(
    doc,
    diagActions,
    btns,
    {
      label: t.t('modal2.diagnostic_copy'),
      variant: 'neutral',
      onClick: () => {
        if (options.onCopyDiagnosticReport) {
          void Promise.resolve(options.onCopyDiagnosticReport(rep)).catch(() => undefined);
          return;
        }
        const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
        if (clip && typeof clip.writeText === 'function') {
          void clip.writeText(JSON.stringify(rep, null, 2)).catch(() => undefined);
        }
      },
    },
    ['data-action', 'copy-diagnostic']
  );
  addDeviceButton(
    doc,
    diagActions,
    btns,
    {
      label: t.t('modal2.diagnostic_export_zip'),
      variant: 'neutral',
      onClick: () => options.onExportBackupZip?.(),
    },
    ['data-action', 'export-zip']
  );
  addDeviceButton(
    doc,
    diagActions,
    btns,
    {
      label: t.t('modal2.diagnostic_restore_opfs'),
      variant: 'neutral',
      onClick: () => options.onRestoreOpfsBackup?.(),
    },
    ['data-action', 'restore-opfs']
  );
  diagSec.appendChild(diagActions);
  content.appendChild(diagSec);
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
      await options.onSave(draft);
      if (profilesSection && options.deviceProfiles?.activeProfile && profilesSection.isDirty()) {
        await options.deviceProfiles.onRenameProfile?.(profilesSection.getDraftName());
      }
      saved = true;
      dirty = false;
      await modal.close('programmatic');
    } catch (err) {
      const msg =
        err instanceof Error && err.message.trim().length > 0
          ? err.message.trim()
          : t.t('app.unknown_error');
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
      if (!saved) {
        applyDensity(initialDensity, doc);
        applyZoomPrefs(initialZoomPrefs, doc);
        if (draft.devMode !== initialDevMode) {
          options.onToggleDevMode?.(initialDevMode);
        }
      }
      profilesSection?.dispose();
      zoomPanel.dispose();
      tierField?.unmount();
      for (const f of fields) {
        f.unmount();
      }
      for (const b of btns) {
        b.unmount();
      }
      options.onClose?.(reason);
    },
    doc,
    stack,
  });
  modal.open();
  return modal;
}
