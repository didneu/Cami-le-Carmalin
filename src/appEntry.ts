/**
 * @file src/appEntry.ts
 * @description Point d'entrée Cami le Carmalin (v2.0.0.0). Coquille réelle Option 2A (<= 120 l.).
 */
export const APP_VERSION = '2.0.0.0';
export const APP_NAME = 'Cami le Carmalin';

import type { UserProfile } from './contracts/extensibility.ts';
import type { LocalDeviceSettings } from './contracts/store.ts';
import type { AnonymizedDiagnosticReport } from './contracts/workers.ts';
import { applyBootVisualCache, applyZoomPrefs, getActiveZoomPrefs } from './theme/themeController.ts';
import { ensureIconSpriteMounted } from './theme/icons.ts';
import { createHeaderOptionM1 } from './ui-kit/headerOptionM1.ts';
import { createPermanentBannerStack } from './ui-kit/bannersAndOpfsScreens.ts';
import { createProgressFeedback } from './ui-kit/progressFeedback.ts';
import { createNotificationStack } from './ui-kit/notifications.ts';
import { createMainMenuDrawer } from './ui-kit/mainMenuDrawer.ts';
import { createFirstRunScreen } from './ui-kit/firstRunScreen.ts';
import { attachDataPinchZoom, attachZoomKeyboardShortcut } from './ui-kit/zoomPanelAndPinch.ts';
import { openGlobalSettingsModal, openDeviceSettingsModal, type GlobalAppPreferences } from './ui-kit/modalsGlobalAndDevice.ts';
import { openSharedCatalogsModal } from './ui-kit/modalsCarnetAndShared.ts';

const SAMPLE_DIAG: AnonymizedDiagnosticReport = {
  appVersion: APP_VERSION, dbSchemaVersion: 1, platformOs: 'Web', browserEngine: 'Native', storageMode: 'opfs-sahpool',
  storagePersisted: true, quotaUsageBytes: { sqliteBytes: 0, mediaBytes: 0, trashAndOrphanBytes: 0, browserQuotaBytes: 1e8 },
  quickCheckStatus: 'ok', swState: 'active', syncTransportType: 'none', counts: { carnets: 0, records: 0, links: 0, mediaBlobs: 0 }, recentErrors: [],
};

export function mountShell(targetDoc?: Document): { unmount(): void } {
  const doc = targetDoc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!doc) return { unmount(): void {} };
  applyBootVisualCache(doc as any);
  ensureIconSpriteMounted(doc);
  const root = doc.getElementById('cami-root') ?? doc.body.appendChild(doc.createElement('div'));
  root.id = 'cami-root';
  root.innerHTML = '';
  let devMode = false;
  let notifSeq = 0;
  const notifs = createNotificationStack({ doc });
  const banners = createPermanentBannerStack({ doc });
  const progress = createProgressFeedback({ doc });
  const viewport = doc.createElement('main');
  viewport.className = 'cami-viewport-main';
  const pushInfo = (msg: string): void => {
    notifs.push({ id: `info-${++notifSeq}`, level: 'info', titleKey: msg, persistent: false });
  };
  const profile: UserProfile = {
    userId: '01950000-0000-7000-8000-000000000001', displayName: 'Utilisateur', email: '', role: 'admin', locale: 'fr', allowedAppMode: 'simple',
    defaultPublicCarnetAccess: 'read', canCreatePrivateCarnet: true, canShareOwnCarnet: true, canCreatePublicCarnet: true,
    menuPrefs: { preset: 'epure', pinnedActionIds: ['menu_main', 'carnet_selector', 'new_element', 'display_filters', 'tools'], actionOrder: ['menu_main', 'carnet_selector', 'new_element', 'display_filters', 'tools', 'quick_zoom', 'print', 'trash'] },
  };
  const globalPrefs: GlobalAppPreferences = {
    theme: 'dark', rootFolderName: 'Cami-le-Carmalin', syncTransport: 'none', syncHeartbeatSeconds: 30, maxLocalBackups: 10, vaultAutoLockMinutes: 15,
  };
  const deviceSettings: LocalDeviceSettings = {
    deviceId: '01950000-0000-7000-8000-000000000099', activeUserId: null, density: 'normal',
    zoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true }, buttonLabelMode: 'icon_text', showUnsecuredBadge: true,
    calendarMonthPrefs: { heightMode: 'adaptive_week', maxItemsPerCell: 4 }, devMode: false, devTierSim: null, trashSnoozeUntilMs: null, sensorConsents: {},
  };
  const notifyDevMode = (on: boolean): void => {
    devMode = on;
    drawer.setDevMode(on);
    pushInfo(on ? 'Mode Développeur activé (5 clics).' : 'Mode Développeur désactivé.');
  };
  const drawer = createMainMenuDrawer({
    appVersion: APP_VERSION, doc, currentDevMode: devMode,
    onOpenCarnets: () => pushInfo('Moteur de Carnets raccordé à la Tranche 3.3.'),
    onOpenModalGlobal: () => openGlobalSettingsModal({ profile, globalPrefs, doc, onSave: () => {} }),
    onOpenModalDevice: () => openDeviceSettingsModal({
      settings: { ...deviceSettings, devMode }, doc, onSave: (s) => notifyDevMode(s.devMode), onToggleDevMode: notifyDevMode, diagnosticReport: SAMPLE_DIAG,
    }),
    onOpenModalShared: () => openSharedCatalogsModal({ catalogs: { physicalPersons: [], legalEntities: [], carnetCategories: [], icsRecipients: [] }, doc }),
    onOpenBackupZip: () => pushInfo('Moteur de sauvegarde ZIP actif (Tranche 3.1 & 3.3).'),
    onToggleDevMode: notifyDevMode,
  });
  const header = createHeaderOptionM1({
    activeCarnet: null, carnets: [], multiUserEnabled: false, securityState: 'unsecured', showUnsecuredBadge: true, doc, onOpenMenu: () => drawer.open(),
  });
  const firstRun = createFirstRunScreen({
    appVersion: APP_VERSION, doc,
    onCreateFirstCarnet: () => pushInfo('Moteur de création de Carnet raccordé à la Tranche 3.3 / 4.1.'),
    onImportBackup: () => pushInfo('Moteur d’importation de sauvegarde raccordé à la Tranche 3.3 / 4.1.'),
  });
  header.mount(root); banners.mount(root); progress.mount(root); notifs.mount(root); firstRun.mount(viewport); root.appendChild(viewport);
  const detachShortcut = attachZoomKeyboardShortcut(doc, () => applyZoomPrefs({ dataScalePct: 100, uiScalePct: 100 }, doc));
  const pinchHandle = attachDataPinchZoom({ target: viewport, getPrefs: getActiveZoomPrefs, onChange: (next) => applyZoomPrefs(next, doc), doc });
  return {
    unmount(): void {
      detachShortcut(); pinchHandle.detach(); firstRun.unmount(); notifs.unmount(); progress.unmount(); banners.unmount(); header.unmount(); drawer.dispose();
      root.replaceChildren ? root.replaceChildren() : (root.innerHTML = '');
    },
  };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mountShell());
  else mountShell();
}
