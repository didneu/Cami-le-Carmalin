/**
 * @file src/renderer/shellDevicePrefsMapper.ts
 * @description Normalisation des préférences globales (`GlobalAppPreferences`),
 *   des réglages d'appareil (`LocalDeviceSettings`) et réconciliation du zoom actif (`G.4`).
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { DeviceZoomPrefs, LocalDeviceSettings } from '../contracts/store.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import {
  clampDataScalePct,
  clampUiScalePct,
  DEFAULT_ZOOM_PREFS,
  getActiveZoomPrefs,
} from '../theme/themeController.ts';
import type { GlobalAppPreferences } from '../ui-kit/modalsGlobalAndDevice.ts';

export const DEVICE_SETTINGS_KV_KEY = 'device_settings';
export const SHARED_CATALOG_LISTS_ID = 'shared_catalog_lists';

export const DEFAULT_GLOBAL_PREFS: GlobalAppPreferences = {
  theme: 'dark',
  rootFolderName: 'Cami-le-Carmalin',
  syncTransport: 'none',
  syncHeartbeatSeconds: 30,
  maxLocalBackups: 10,
  vaultAutoLockMinutes: 15,
};

const VALID_THEMES = new Set<string>(['dark', 'light', 'forest', 'leger']);
const VALID_TRANSPORTS = new Set<string>([
  'none',
  'local_folder',
  'google_drive',
  'android_saf',
  'onedrive',
  'php_server',
]);

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

export function readNonEmptyString(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.trim().length > 0 ? v : fallback;
}

export function readFiniteNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function readBooleanFlag(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export function createDefaultDeviceSettings(
  activeUserId: UUIDv7 | null = null
): LocalDeviceSettings {
  return {
    deviceId: generateUuidV7(),
    activeUserId,
    density: 'normal',
    zoomPrefs: { ...DEFAULT_ZOOM_PREFS },
    buttonLabelMode: 'icon_text',
    showUnsecuredBadge: true,
    calendarMonthPrefs: { heightMode: 'adaptive_week', maxItemsPerCell: 4 },
    devMode: false,
    devTierSim: null,
    trashSnoozeUntilMs: null,
    sensorConsents: {},
  };
}

export function normalizeGlobalPrefs(raw: unknown): GlobalAppPreferences {
  if (!isPlainObject(raw)) return { ...DEFAULT_GLOBAL_PREFS };
  const rawTheme = typeof raw.theme === 'string' ? raw.theme : 'dark';
  const theme = (VALID_THEMES.has(rawTheme) ? rawTheme : 'dark') as GlobalAppPreferences['theme'];
  const rawTransport = typeof raw.syncTransport === 'string' ? raw.syncTransport : 'none';
  const syncTransport = (
    VALID_TRANSPORTS.has(rawTransport) ? rawTransport : 'none'
  ) as GlobalAppPreferences['syncTransport'];
  return {
    theme,
    rootFolderName: readNonEmptyString(raw.rootFolderName, DEFAULT_GLOBAL_PREFS.rootFolderName),
    syncTransport,
    syncHeartbeatSeconds: readFiniteNumber(
      raw.syncHeartbeatSeconds,
      DEFAULT_GLOBAL_PREFS.syncHeartbeatSeconds
    ),
    maxLocalBackups: readFiniteNumber(raw.maxLocalBackups, DEFAULT_GLOBAL_PREFS.maxLocalBackups),
    vaultAutoLockMinutes: readFiniteNumber(
      raw.vaultAutoLockMinutes,
      DEFAULT_GLOBAL_PREFS.vaultAutoLockMinutes
    ),
  };
}

export function normalizeDeviceSettings(
  raw: unknown,
  activeUserId: UUIDv7 | null
): LocalDeviceSettings {
  const base = createDefaultDeviceSettings(activeUserId);
  if (!isPlainObject(raw)) return base;
  const density =
    raw.density === 'compact' || raw.density === 'comfort' || raw.density === 'normal'
      ? raw.density
      : base.density;
  const buttonLabelMode =
    raw.buttonLabelMode === 'icon_only' ||
    raw.buttonLabelMode === 'text_only' ||
    raw.buttonLabelMode === 'icon_text'
      ? raw.buttonLabelMode
      : base.buttonLabelMode;
  const rawZoom = isPlainObject(raw.zoomPrefs) ? raw.zoomPrefs : {};
  const rawCal = isPlainObject(raw.calendarMonthPrefs) ? raw.calendarMonthPrefs : {};
  const heightMode =
    rawCal.heightMode === 'weighted_month' ||
    rawCal.heightMode === 'fixed' ||
    rawCal.heightMode === 'adaptive_week'
      ? rawCal.heightMode
      : base.calendarMonthPrefs.heightMode;
  const devTierSim =
    raw.devTierSim === 'gratuit' ||
    raw.devTierSim === 'plus' ||
    raw.devTierSim === 'complet' ||
    raw.devTierSim === 'expert'
      ? raw.devTierSim
      : null;
  const sensorConsents: Record<string, boolean> = {};
  if (isPlainObject(raw.sensorConsents)) {
    for (const [k, v] of Object.entries(raw.sensorConsents)) {
      if (typeof v === 'boolean') sensorConsents[k] = v;
    }
  }
  return {
    deviceId: readNonEmptyString(raw.deviceId, base.deviceId),
    activeUserId: typeof raw.activeUserId === 'string' ? raw.activeUserId : activeUserId,
    density,
    zoomPrefs: {
      dataScalePct: readFiniteNumber(rawZoom.dataScalePct, DEFAULT_ZOOM_PREFS.dataScalePct),
      uiScalePct: readFiniteNumber(rawZoom.uiScalePct, DEFAULT_ZOOM_PREFS.uiScalePct),
      pinchEnabled: readBooleanFlag(rawZoom.pinchEnabled, DEFAULT_ZOOM_PREFS.pinchEnabled),
    },
    buttonLabelMode,
    showUnsecuredBadge: readBooleanFlag(raw.showUnsecuredBadge, true),
    calendarMonthPrefs: {
      heightMode,
      maxItemsPerCell: readFiniteNumber(rawCal.maxItemsPerCell, 4),
    },
    devMode: readBooleanFlag(raw.devMode, false),
    devTierSim,
    trashSnoozeUntilMs:
      typeof raw.trashSnoozeUntilMs === 'number' && Number.isFinite(raw.trashSnoozeUntilMs)
        ? raw.trashSnoozeUntilMs
        : null,
    sensorConsents,
  };
}

/**
 * Réconcilie le zoom persisté avec l'état visuel actif (`G.4`) :
 * lit `--cami-scale-data` / `--cami-scale-ui` sur `doc`, puis `getActiveZoomPrefs()`
 * afin qu'un Annuler de Modale 2 restaure un zoom appliqué par pincement ou par
 * le panneau `Affichage & Filtres`.
 */
export function reconcileZoomPrefsWithActive(
  persisted: DeviceZoomPrefs,
  doc: Document
): DeviceZoomPrefs {
  const active = getActiveZoomPrefs();
  const style = doc.documentElement?.style;
  const rawData = style?.getPropertyValue('--cami-scale-data')?.trim() ?? '';
  const rawUi = style?.getPropertyValue('--cami-scale-ui')?.trim() ?? '';
  const parsedData = rawData.length > 0 ? Number(rawData) * 100 : Number.NaN;
  const parsedUi = rawUi.length > 0 ? Number(rawUi) * 100 : Number.NaN;
  const dataScalePct =
    Number.isFinite(parsedData) && parsedData > 0
      ? clampDataScalePct(parsedData)
      : Number.isFinite(active.dataScalePct)
        ? clampDataScalePct(active.dataScalePct)
        : clampDataScalePct(persisted.dataScalePct);
  const uiScalePct =
    Number.isFinite(parsedUi) && parsedUi > 0
      ? clampUiScalePct(parsedUi)
      : Number.isFinite(active.uiScalePct)
        ? clampUiScalePct(active.uiScalePct)
        : clampUiScalePct(persisted.uiScalePct);
  return {
    dataScalePct,
    uiScalePct,
    pinchEnabled:
      typeof persisted.pinchEnabled === 'boolean'
        ? persisted.pinchEnabled
        : active.pinchEnabled,
  };
}
