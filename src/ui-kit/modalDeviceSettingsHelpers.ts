/**
 * @file src/ui-kit/modalDeviceSettingsHelpers.ts
 * @description Helpers de la Modale 2 (`Q20`, `Q22`, `C4-7`, `C5-10`) : fusion profil appareil repris/copié
 *   et panneau Diagnostic avec boutons *Vérifier les mises à jour* / *Vider le cache applicatif*.
 */

import type { ButtonLabelMode, DensityId, ThemeId } from '../contracts/core.ts';
import type { MapProviderId } from '../contracts/shareAndEntities.ts';
import type { CalendarMonthDevicePrefs, DeviceZoomPrefs, LocalDeviceSettings } from '../contracts/store.ts';
import type { AnonymizedDiagnosticReport, I18nContract } from '../contracts/workers.ts';
import type { ButtonController } from './button.ts';
import { createButton } from './button.ts';
import { mkEl } from './domUtils.ts';

export type PwaUpdateCheckResult = boolean | 'up_to_date' | 'update_available' | 'offline' | void;

const isThemeId = (v: unknown): v is ThemeId => v === 'dark' || v === 'light' || v === 'forest' || v === 'leger';
const isDensityId = (v: unknown): v is DensityId => v === 'compact' || v === 'normal' || v === 'comfort';
const isLabelMode = (v: unknown): v is ButtonLabelMode => v === 'icon_text' || v === 'icon_only' || v === 'text_only';
const isMapProvider = (v: unknown): v is MapProviderId => v === 'openstreetmap' || v === 'google' || v === 'apple';
const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

export function formatBytesSize(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes >= 0 ? bytes : 0;
  return safe >= 1024 * 1024 ? `${(safe / (1024 * 1024)).toFixed(1)} Mo` : `${Math.round(safe / 1024)} Ko`;
}

export function mergeProfilePrefsIntoDraft(base: LocalDeviceSettings, raw: Record<string, unknown>): LocalDeviceSettings {
  const zRaw = isObj(raw.zoomPrefs) ? raw.zoomPrefs : null;
  const zoomPrefs: DeviceZoomPrefs = zRaw
    ? {
        dataScalePct: typeof zRaw.dataScalePct === 'number' && Number.isFinite(zRaw.dataScalePct)
          ? zRaw.dataScalePct
          : base.zoomPrefs.dataScalePct,
        uiScalePct: typeof zRaw.uiScalePct === 'number' && Number.isFinite(zRaw.uiScalePct)
          ? zRaw.uiScalePct
          : base.zoomPrefs.uiScalePct,
        pinchEnabled: typeof zRaw.pinchEnabled === 'boolean' ? zRaw.pinchEnabled : base.zoomPrefs.pinchEnabled,
      }
    : { ...base.zoomPrefs };
  const cRaw = isObj(raw.calendarMonthPrefs) ? raw.calendarMonthPrefs : null;
  const calendarMonthPrefs: CalendarMonthDevicePrefs = cRaw
    ? ({ ...base.calendarMonthPrefs, ...cRaw } as CalendarMonthDevicePrefs)
    : { ...base.calendarMonthPrefs };
  return {
    ...base,
    theme: isThemeId(raw.theme) ? raw.theme : base.theme,
    density: isDensityId(raw.density) ? raw.density : base.density,
    buttonLabelMode: isLabelMode(raw.buttonLabelMode) ? raw.buttonLabelMode : base.buttonLabelMode,
    mapProvider: isMapProvider(raw.mapProvider) ? raw.mapProvider : base.mapProvider,
    interactiveEntitiesHeuristicEnabled:
      typeof raw.interactiveEntitiesHeuristicEnabled === 'boolean'
        ? raw.interactiveEntitiesHeuristicEnabled
        : base.interactiveEntitiesHeuristicEnabled,
    zoomPrefs,
    calendarMonthPrefs,
  };
}

export function buildDeviceDiagnosticSection(params: {
  readonly doc: Document;
  readonly t: I18nContract;
  readonly report: AnonymizedDiagnosticReport;
  readonly btns: ButtonController[];
  readonly isClosed: () => boolean;
  readonly onCopyDiagnosticReport?: (report: AnonymizedDiagnosticReport) => void | Promise<void>;
  readonly onCheckPwaUpdate?: () => PwaUpdateCheckResult | Promise<PwaUpdateCheckResult>;
  readonly onClearAppCache?: () => void | boolean | Promise<void | boolean>;
  readonly onExportBackupZip?: () => void;
  readonly onRestoreOpfsBackup?: () => void;
}): HTMLElement {
  const { doc, t, report: rep, btns, isClosed } = params;
  let diagInFlight = false;

  const diagSec = mkEl(doc, 'section', 'cami-settings-section');
  diagSec.setAttribute('data-diagnostic-panel', 'true');
  diagSec.appendChild(mkEl(doc, 'h3', 'cami-settings-section-title', t.t('modal2.diagnostic_title')));

  const storageScopeKey = rep.storagePersisted ? 'modal2.storage_persistent' : 'modal2.storage_temporary';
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
  diagSec.appendChild(mkEl(doc, 'p', 'cami-diag-errors-title', t.t('modal2.diagnostic_errors', { count: rep.recentErrors.length })));
  const errList = mkEl(doc, 'ul', 'cami-diag-errors-list');
  for (const err of rep.recentErrors.slice(0, 20)) {
    errList.appendChild(mkEl(doc, 'li', undefined, `${err.source} · ${err.code}`));
  }
  diagSec.appendChild(errList);

  const diagStatusEl = mkEl(doc, 'p', 'cami-field-help') as HTMLParagraphElement;
  diagStatusEl.setAttribute('role', 'status');
  diagStatusEl.setAttribute('data-diagnostic-status', 'true');
  diagStatusEl.setAttribute('hidden', '');
  const setDiagStatus = (msg: string): void => {
    if (isClosed()) return;
    diagStatusEl.textContent = msg;
    diagStatusEl.removeAttribute('hidden');
  };

  const diagActions = mkEl(doc, 'div', 'cami-diag-actions');
  const addBtn = (label: string, action: string, onClick: () => void): ButtonController => {
    const b = createButton({ doc, label, variant: 'neutral', onClick });
    b.element.setAttribute('data-action', action);
    b.mount(diagActions);
    btns.push(b);
    return b;
  };

  addBtn(t.t('modal2.diagnostic_copy'), 'copy-diagnostic', () => {
    if (params.onCopyDiagnosticReport) {
      void Promise.resolve(params.onCopyDiagnosticReport(rep)).catch(() => undefined);
      return;
    }
    const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (clip && typeof clip.writeText === 'function') {
      void clip.writeText(JSON.stringify(rep, null, 2)).catch(() => undefined);
    }
  });
  addBtn(t.t('modal2.diagnostic_export_zip'), 'export-zip', () => params.onExportBackupZip?.());
  addBtn(t.t('modal2.diagnostic_restore_opfs'), 'restore-opfs', () => params.onRestoreOpfsBackup?.());

  const checkUpdateBtn = addBtn(t.t('modal2.diagnostic_check_updates'), 'check-pwa-updates', () => {
    if (diagInFlight) return;
    diagInFlight = true;
    checkUpdateBtn.setLoading(true);
    setDiagStatus(t.t('modal2.diagnostic_updates_checking'));
    void Promise.resolve()
      .then(() => params.onCheckPwaUpdate?.())
      .then((res) => {
        if (res === 'offline') setDiagStatus(t.t('modal2.diagnostic_updates_offline'));
        else if (res === true || res === 'update_available') setDiagStatus(t.t('modal2.diagnostic_updates_available'));
        else setDiagStatus(t.t('modal2.diagnostic_updates_up_to_date'));
      })
      .catch(() => setDiagStatus(t.t('modal2.diagnostic_updates_error')))
      .finally(() => {
        diagInFlight = false;
        if (!isClosed()) checkUpdateBtn.setLoading(false);
      });
  });

  const clearCacheBtn = addBtn(t.t('modal2.diagnostic_clear_cache'), 'clear-app-cache', () => {
    if (diagInFlight) return;
    diagInFlight = true;
    clearCacheBtn.setLoading(true);
    void Promise.resolve()
      .then(() => params.onClearAppCache?.())
      .then((res) => {
        setDiagStatus(
          res === false
            ? t.t('modal2.diagnostic_clear_cache_error')
            : t.t('modal2.diagnostic_clear_cache_done')
        );
      })
      .catch(() => setDiagStatus(t.t('modal2.diagnostic_clear_cache_error')))
      .finally(() => {
        diagInFlight = false;
        if (!isClosed()) clearCacheBtn.setLoading(false);
      });
  });

  diagSec.appendChild(diagActions);
  diagSec.appendChild(mkEl(doc, 'p', 'cami-field-help', t.t('modal2.diagnostic_clear_cache_hint')));
  diagSec.appendChild(diagStatusEl);
  return diagSec;
}
