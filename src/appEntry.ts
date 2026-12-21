/**
 * @file src/appEntry.ts
 * @description Point d'entrée final de la Mère Déclarative — Cami le Carmalin (v2.0.0.0).
 *   Enregistrement exclusivement paresseux (`() => import(...)`) de la vue `list`, des
 *   5 briques `#1` et du template `01-carnet-echeances.json`, plus câblage `ReminderScheduler`.
 */
export const APP_VERSION = '2.0.0.0';
export const APP_NAME = 'Cami le Carmalin';

import type { JsonObject } from './contracts/core.ts';
import type { CarnetBlueprint } from './contracts/plugins.ts';
import type { CanonicalRecord, DeviceZoomPrefs } from './contracts/store.ts';
import { createComputeWorkerClient, type ComputeWorkerClient } from './compute/computeWorkerClient.ts';
import { createDataWorkerClient, type DataWorkerClient } from './data-engine/dataWorkerClient.ts';
import { createNodeFallbackWorkerPort, NODE_READY_OPFS_PROBE } from './data-engine/nodeFallbackWorkerPort.ts';
import type { OpfsEnvironmentProbe } from './data-engine/opfsGuards.ts';
import { createDataDictionary } from './i18n/dataDictionary.ts';
import { i18n } from './i18n/i18n.ts';
import { createCommandBus } from './kernel/commandBus.ts';
import { createCrashGuard } from './kernel/crashGuard.ts';
import { createEntitlementGate } from './kernel/entitlementGate.ts';
import { bridgeWorkerProgress, createProgressBus } from './kernel/progressBus.ts';
import {
  createPwaAndTabsController,
  type PwaAndTabsController,
  type ServiceWorkerContainerLike,
} from './kernel/pwaAndTabsController.ts';
import { createQueryBus, createUiActionBus } from './kernel/queryAndUiBus.ts';
import {
  createReminderScheduler,
  type ReminderScheduler,
  type VirtualReminderAckStore,
} from './kernel/reminderScheduler.ts';
import { createUserContext } from './kernel/userContext.ts';
import { DEVICE_SETTINGS_KV_KEY, type ShellModalsDataPort } from './renderer/shellModalsBridge.ts';
import { registerTemplateLoader } from './renderer/templateRegistry.ts';
import {
  createUniversalRenderer,
  registerBriquePlugin,
  registerViewPlugin,
  type UniversalRendererController,
} from './renderer/universalRenderer.ts';
import { ensureIconSpriteMounted } from './theme/icons.ts';
import { applyBootVisualCache, applyZoomPrefs, getActiveZoomPrefs } from './theme/themeController.ts';
import { attachDataPinchZoom, attachZoomKeyboardShortcut } from './ui-kit/zoomPanelAndPinch.ts';

export interface MountShellOptions {
  readonly dataWorkerClient?: DataWorkerClient;
  readonly computeWorkerClient?: ComputeWorkerClient;
  readonly opfsProbe?: OpfsEnvironmentProbe;
  readonly skipSwRegistration?: boolean;
  readonly serviceWorker?: ServiceWorkerContainerLike | null;
  readonly isSecureContext?: boolean;
  readonly userAgent?: string;
  readonly onReload?: () => void;
  readonly dbName?: string;
  readonly win?: Window;
  readonly isSmallScreen?: boolean;
}

export interface MountShellHandle {
  unmount(): void;
  readonly ready: Promise<void>;
  readonly computeWorkerClient?: ComputeWorkerClient;
  readonly pwaController?: PwaAndTabsController;
  readonly reminderScheduler?: ReminderScheduler;
}

function registerCarnet1LazyPlugins(): void {
  registerViewPlugin('list', () => import('./views/list/index.ts').then((m) => m.default));
  registerBriquePlugin('priorites', () => import('./briques/priorites/index.ts').then((m) => m.default));
  registerBriquePlugin('durees', () => import('./briques/durees/index.ts').then((m) => m.default));
  registerBriquePlugin('categories', () => import('./briques/categories/index.ts').then((m) => m.default));
  registerBriquePlugin('recurrences', () => import('./briques/recurrences/index.ts').then((m) => m.default));
  registerBriquePlugin('planification-capacite', () => import('./briques/planification-capacite/index.ts').then((m) => m.default));
  registerTemplateLoader('01-carnet-echeances', () =>
    import('./templates/01-carnet-echeances.json').then((m) => m.default as CarnetBlueprint)
  );
}

export function mountShell(targetDoc?: Document, options?: MountShellOptions): MountShellHandle {
  const doc = targetDoc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!doc) return { unmount(): void {}, ready: Promise.resolve() };
  const win = options?.win ?? (typeof window !== 'undefined' ? window : undefined);
  registerCarnet1LazyPlugins();
  applyBootVisualCache(doc);
  ensureIconSpriteMounted(doc);
  const root = doc.getElementById('cami-root') ?? doc.body.appendChild(doc.createElement('div'));
  root.id = 'cami-root';
  root.replaceChildren();
  const nodeEnv = typeof Worker !== 'function' && typeof process !== 'undefined';
  const isNodeHarness =
    nodeEnv && Boolean((process as { versions?: { node?: string } }).versions?.node);
  const dataWorkerClient =
    options?.dataWorkerClient ??
    createDataWorkerClient(
      isNodeHarness ? { workerFactory: () => createNodeFallbackWorkerPort(APP_VERSION) } : undefined
    );
  const computeWorkerClient = options?.computeWorkerClient ?? createComputeWorkerClient();
  const progressBus = createProgressBus();
  const entitlementGate = createEntitlementGate();
  const userContext = createUserContext();
  const dataDictionary = createDataDictionary(i18n);
  const commandBus = createCommandBus({ dataPort: dataWorkerClient, userContext, entitlementGate });
  const queryBus = createQueryBus({ dataPort: dataWorkerClient, dataDictionary });
  const uiActionBus = createUiActionBus();
  const unsubDataProg = bridgeWorkerProgress(progressBus, (fn) => dataWorkerClient.onProgress(fn));
  const unsubCompProg = bridgeWorkerProgress(progressBus, (fn) => computeWorkerClient.onProgress(fn));
  let unmounted = false;
  let detachShortcut: (() => void) | null = null;
  let detachPinch: (() => void) | null = null;
  let pwaController: PwaAndTabsController | null = null;
  let renderer: UniversalRendererController | null = null;
  const persistZoomPrefs = async (next: DeviceZoomPrefs): Promise<void> => {
    try {
      const raw = await dataWorkerClient.getDeviceKv<JsonObject>(DEVICE_SETTINGS_KV_KEY);
      const base: JsonObject = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      await dataWorkerClient.setDeviceKv(DEVICE_SETTINGS_KV_KEY, { ...base, zoomPrefs: { ...next } });
    } catch {
      /* Worker indisponible lors d'un démontage */
    }
  };
  const detachZoom = (): void => {
    detachShortcut?.();
    detachShortcut = null;
    detachPinch?.();
    detachPinch = null;
  };
  const attachViewportZoom = (): void => {
    detachZoom();
    const viewport = root.querySelector('.cami-viewport-main') as HTMLElement | null;
    if (!viewport) return;
    viewport.classList.add('cami-data-zone');
    detachShortcut = attachZoomKeyboardShortcut(doc, () => {
      const next: DeviceZoomPrefs = { ...getActiveZoomPrefs(), dataScalePct: 100, uiScalePct: 100 };
      applyZoomPrefs(next, doc);
      void persistZoomPrefs(next);
    });
    detachPinch = attachDataPinchZoom({
      target: viewport,
      getPrefs: getActiveZoomPrefs,
      doc,
      onChange: (next) => {
        applyZoomPrefs(next, doc);
        void persistZoomPrefs(next);
      },
    }).detach;
  };
  let activeScheduler: ReminderScheduler | null = null;
  const startScheduler = (): void => {
    activeScheduler?.dispose();
    activeScheduler = createReminderScheduler({
      commandBus,
      uiActionBus,
      getDeviceKv: async (key) =>
        (await dataWorkerClient.getDeviceKv<JsonObject>(key)) as unknown as VirtualReminderAckStore | undefined,
      setDeviceKv: (key, val) => dataWorkerClient.setDeviceKv(key, val as unknown as JsonObject),
      loadCandidateRecords: async () => {
        if (unmounted) return [];
        const carnets = await queryBus.listSpaces('carnet');
        const collected: CanonicalRecord[] = [];
        for (const carnet of carnets) {
          if (unmounted) return [];
          const res = await queryBus.queryRecords({ ownerCarnetId: carnet.id, hasReminders: true, limit: 80, offset: 0 });
          collected.push(...res.page.items);
        }
        return collected;
      },
      onNotify: (alert) => {
        renderer?.getNotifications()?.push({
          id: `reminder-${alert.alertKey}`,
          level: 'info',
          titleKey: 'editor.section_reminders',
          actionLabelKey: 'action.edit',
          onActionId: alert.alertKey,
          persistent: true,
          dedupeKey: alert.alertKey,
        });
      },
    });
    void activeScheduler.start();
  };
  const stopScheduler = (): void => {
    activeScheduler?.dispose();
    activeScheduler = null;
  };
  const reminderScheduler: ReminderScheduler = {
    start: async () => {
      startScheduler();
    },
    refresh: async () => {
      await activeScheduler?.refresh();
    },
    dispose: stopScheduler,
    getScheduledDelayMs: () => activeScheduler?.getScheduledDelayMs() ?? null,
    hasPendingTimer: () => activeScheduler?.hasPendingTimer() ?? false,
  };
  const crashGuard = createCrashGuard({
    doc,
    win,
    onReload: options?.onReload,
    onRestartDataWorker: async () => {
      await pwaController?.retry();
    },
    onRestartComputeWorker: () => {
      computeWorkerClient.terminate();
    },
    onExportEmergencyZip: async () =>
      (await dataWorkerClient.exportBackupZip({ appVersion: APP_VERSION })).zipBytes,
  });
  crashGuard.installGlobalHandlers();
  const unsubDataErr = dataWorkerClient.onWorkerError((e) => {
    void crashGuard.handleWorkerFailure('data_worker', e.code);
  });
  const unsubCompErr = computeWorkerClient.onWorkerError((e) => {
    void crashGuard.handleWorkerFailure('compute_worker', e.code);
  });
  const rendererDataPort: ShellModalsDataPort = {
    getDeviceKv: (k) => dataWorkerClient.getDeviceKv(k),
    setDeviceKv: (k, v) => dataWorkerClient.setDeviceKv(k, v),
    exportBackupZip: (p) => dataWorkerClient.exportBackupZip(p),
    importBackupZip: (p) => dataWorkerClient.importBackupZip(p),
    restorePreMigrationBackup: (v) => dataWorkerClient.restorePreMigrationBackup(v),
    getDiagnosticReport: (info) =>
      dataWorkerClient.getDiagnosticReport({
        ...info,
        appVersion: info?.appVersion ?? APP_VERSION,
        swState: pwaController?.getSwState() ?? info?.swState,
        storagePersisted: pwaController?.getOpfsState().storagePersisted ?? info?.storagePersisted,
      }),
  };
  pwaController = createPwaAndTabsController({
    dataWorkerClient,
    dataDictionary,
    bannerContainer: root,
    blockedContainer: root,
    dbName: options?.dbName,
    appVersion: APP_VERSION,
    doc,
    userAgent: options?.userAgent,
    onReload: options?.onReload,
    opfsProbe: options?.opfsProbe ?? (isNodeHarness ? NODE_READY_OPFS_PROBE : undefined),
    skipSwRegistration: options?.skipSwRegistration ?? isNodeHarness,
    serviceWorker: options?.serviceWorker,
    isSecureContext: options?.isSecureContext,
    onViewOffer: () => {
      void renderer?.getBridge()?.openDeviceModal();
    },
    onBeforeStandby: () => {
      detachZoom();
      stopScheduler();
      renderer?.unmount();
    },
    onDatabaseReady: async () => {
      if (unmounted || !renderer) return;
      detachZoom();
      await renderer.mount(root);
      if (!unmounted) {
        attachViewportZoom();
        startScheduler();
      }
    },
    onError: (err) => {
      crashGuard.recordError('window', err instanceof Error ? err.name : 'PWA_BOOT_ERROR');
    },
  });
  renderer = createUniversalRenderer({
    dataPort: rendererDataPort,
    commandBus,
    queryBus,
    uiActionBus,
    progressBus,
    userContext,
    entitlementGate,
    crashGuard,
    banners: pwaController.banners,
    appVersion: APP_VERSION,
    doc,
    win,
    isSmallScreen: options?.isSmallScreen,
  });
  const ready = pwaController.start().then(() => undefined);
  return {
    ready,
    computeWorkerClient,
    pwaController,
    reminderScheduler,
    unmount(): void {
      if (unmounted) return;
      unmounted = true;
      reminderScheduler.dispose();
      detachZoom();
      unsubDataProg();
      unsubCompProg();
      unsubDataErr();
      unsubCompErr();
      crashGuard.dispose();
      pwaController?.dispose();
      renderer.unmount();
      progressBus.dispose();
      computeWorkerClient.dispose();
      dataWorkerClient.terminate();
      root.replaceChildren();
    },
  };
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      void mountShell();
    });
  } else {
    void mountShell();
  }
}
