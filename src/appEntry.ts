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
import { navigationOverlayStack } from './ui-kit/modalStack.ts';
import { attachDataPinchZoom, attachZoomKeyboardShortcut } from './ui-kit/zoomPanelAndPinch.ts';
import { openGlobalSettingsModal, openDeviceSettingsModal, type GlobalAppPreferences } from './ui-kit/modalsGlobalAndDevice.ts';
import { openSharedCatalogsModal, type SharedCatalogsData } from './ui-kit/modalsCarnetAndShared.ts';

const SAMPLE_DIAG: AnonymizedDiagnosticReport = {
  appVersion: APP_VERSION, dbSchemaVersion: 1, platformOs: 'Web', browserEngine: 'Native', storageMode: 'opfs-sahpool',
  storagePersisted: true, quotaUsageBytes: { sqliteBytes: 0, mediaBytes: 0, trashAndOrphanBytes: 0, browserQuotaBytes: 1e8 },
  quickCheckStatus: 'ok', swState: 'active', syncTransportType: 'none', counts: { carnets: 0, records: 0, links: 0, mediaBlobs: 0 }, recentErrors: [],
};

export function mountShell(targetDoc?: Document): { unmount(): void } {
  const doc = targetDoc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!doc) return { unmount(): void {} };
  const boot = applyBootVisualCache(doc as any);
  ensureIconSpriteMounted(doc);
  const root = doc.getElementById('cami-root') ?? doc.body.appendChild(doc.createElement('div'));
  root.id = 'cami-root';
  root.replaceChildren();
  let devMode = false;
  let notifSeq = 0;
  const notifs = createNotificationStack({ doc });
  const banners = createPermanentBannerStack({ doc, isFormModalOpen: () => navigationOverlayStack.hasOpenFormModal() });
  const unsubOverlay = navigationOverlayStack.subscribe(() => banners.refresh());
  const progress = createProgressFeedback({ doc });
  const viewport = doc.createElement('main');
  viewport.className = 'cami-viewport-main cami-data-zone';
  const pushInfo = (titleKey: string): void => { notifs.push({ id: `info-${++notifSeq}`, level: 'info', titleKey, persistent: false }); };
  let profile: UserProfile = {
    userId: '01950000-0000-7000-8000-000000000001', displayName: 'Utilisateur', email: '', role: 'admin', locale: 'fr', allowedAppMode: 'simple',
    defaultPublicCarnetAccess: 'read', canCreatePrivateCarnet: true, canShareOwnCarnet: true, canCreatePublicCarnet: true,
    menuPrefs: { preset: 'epure', pinnedActionIds: ['menu_main', 'carnet_selector', 'new_element', 'display_filters', 'tools'], actionOrder: ['menu_main', 'carnet_selector', 'new_element', 'display_filters', 'tools', 'quick_zoom', 'print', 'trash'] },
  };
  let globalPrefs: GlobalAppPreferences = { theme: boot.theme, rootFolderName: 'Cami-le-Carmalin', syncTransport: 'none', syncHeartbeatSeconds: 30, maxLocalBackups: 10, vaultAutoLockMinutes: 15 };
  let deviceSettings: LocalDeviceSettings = {
    deviceId: '01950000-0000-7000-8000-000000000099', activeUserId: null, density: boot.density,
    zoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true }, buttonLabelMode: 'icon_text', showUnsecuredBadge: true,
    calendarMonthPrefs: { heightMode: 'adaptive_week', maxItemsPerCell: 4 }, devMode: false, devTierSim: null, trashSnoozeUntilMs: null, sensorConsents: {},
  };
  let sharedCatalogs: SharedCatalogsData = { physicalPersons: [], legalEntities: [], carnetCategories: [], icsRecipients: [] };
  const notifyDevMode = (on: boolean): void => {
    if (on === devMode) return;
    devMode = on; deviceSettings = { ...deviceSettings, devMode: on }; drawer.setDevMode(on);
    pushInfo(on ? 'menu.dev_mode_enabled' : 'menu.dev_mode_disabled');
  };
  const openDeviceModal = (): void => {
    openDeviceSettingsModal({
      settings: { ...deviceSettings, devMode, zoomPrefs: getActiveZoomPrefs() }, doc, diagnosticReport: SAMPLE_DIAG, onToggleDevMode: notifyDevMode,
      onSave: (s) => {
        deviceSettings = s; header.update({ showUnsecuredBadge: s.showUnsecuredBadge, buttonLabelMode: s.buttonLabelMode });
        if (s.devMode !== devMode) notifyDevMode(s.devMode);
        pushInfo('notify.saved');
      },
    });
  };
  const drawer = createMainMenuDrawer({
    appVersion: APP_VERSION, doc, currentDevMode: devMode,
    onOpenCarnets: () => pushInfo('shell.carnets_ready_33'),
    onOpenModalGlobal: () => openGlobalSettingsModal({
      profile, globalPrefs, doc, onOpenDeviceLabelsSettings: openDeviceModal, onOpenBackupZip: () => pushInfo('shell.backup_ready_33'),
      onSave: (next) => { profile = next.profile; globalPrefs = next.globalPrefs; pushInfo('notify.saved'); },
    }),
    onOpenModalDevice: openDeviceModal,
    onOpenModalShared: () => openSharedCatalogsModal({
      catalogs: sharedCatalogs, doc,
      onAddPhysicalPerson: (facet, affiliatedEntityIds) => { sharedCatalogs = { ...sharedCatalogs, physicalPersons: [...sharedCatalogs.physicalPersons, { id: `pp-${sharedCatalogs.physicalPersons.length + 1}`, facet, affiliatedEntityIds }] }; },
      onAddLegalEntity: (facet) => { sharedCatalogs = { ...sharedCatalogs, legalEntities: [...sharedCatalogs.legalEntities, { id: `pl-${sharedCatalogs.legalEntities.length + 1}`, facet }] }; },
      onUpdateSharedLists: (next) => { sharedCatalogs = { ...sharedCatalogs, ...next }; },
    }),
    onOpenBackupZip: () => pushInfo('shell.backup_ready_33'), onToggleDevMode: notifyDevMode,
  });
  const header = createHeaderOptionM1({
    activeCarnet: null, carnets: [], multiUserEnabled: false, securityState: 'unsecured', showUnsecuredBadge: deviceSettings.showUnsecuredBadge, doc,
    onOpenMenu: () => drawer.open(), onCreateCarnet: () => pushInfo('shell.create_carnet_ready'),
    onAuthClick: () => pushInfo('shell.auth_ready'), onSyncBadgeClick: () => pushInfo('shell.sync_ready'), onConfigureSecurity: () => pushInfo('shell.security_ready'),
  });
  const firstRun = createFirstRunScreen({
    appVersion: APP_VERSION, doc, onCreateFirstCarnet: () => pushInfo('shell.create_carnet_ready'), onImportBackup: () => pushInfo('shell.import_ready'),
  });
  header.mount(root); banners.mount(root); progress.mount(root); notifs.mount(root); firstRun.mount(viewport); root.appendChild(viewport);
  const detachShortcut = attachZoomKeyboardShortcut(doc, () => { deviceSettings = { ...deviceSettings, zoomPrefs: applyZoomPrefs({ dataScalePct: 100, uiScalePct: 100 }, doc) }; });
  const pinchHandle = attachDataPinchZoom({ target: viewport, getPrefs: getActiveZoomPrefs, onChange: (next) => { deviceSettings = { ...deviceSettings, zoomPrefs: applyZoomPrefs(next, doc) }; }, doc });
  return {
    unmount(): void {
      unsubOverlay(); detachShortcut(); pinchHandle.detach(); firstRun.unmount(); notifs.unmount(); progress.unmount(); banners.unmount(); header.unmount(); drawer.dispose(); root.replaceChildren();
    },
  };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mountShell());
  else mountShell();
}
