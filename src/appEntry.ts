/**
 * @file src/appEntry.ts
 * @description Point d'entrée de la Mère Déclarative — Cami le Carmalin (`v2.0.0.0`) :
 *   enregistrement paresseux `#1` via `() => import(...)` et `ReminderScheduler`.
 */

export const APP_VERSION = '2.0.0.0';
export const APP_NAME = 'Cami le Carmalin';

import type { JsonObject, JsonValue } from './contracts/core.ts';
import type { CarnetBlueprint } from './contracts/plugins.ts';
import type { DeviceZoomPrefs } from './contracts/store.ts';
import { createComputeWorkerClient, type ComputeWorkerClient } from './compute/computeWorkerClient.ts';
import { createDataWorkerClient, type DataWorkerClient, type WorkerPortLike } from './data-engine/dataWorkerClient.ts';
import type { OpfsEnvironmentProbe } from './data-engine/opfsGuards.ts';
import { createDataDictionary } from './i18n/dataDictionary.ts';
import { i18n } from './i18n/i18n.ts';
import { createCommandBus } from './kernel/commandBus.ts';
import { createCrashGuard } from './kernel/crashGuard.ts';
import { createEntitlementGate } from './kernel/entitlementGate.ts';
import { bridgeWorkerProgress, createProgressBus } from './kernel/progressBus.ts';
import { createPwaAndTabsController, type PwaAndTabsController, type ServiceWorkerContainerLike } from './kernel/pwaAndTabsController.ts';
import { createQueryBus, createUiActionBus } from './kernel/queryAndUiBus.ts';
import { createReminderScheduler, type ReminderScheduler, type VirtualReminderAckStore } from './kernel/reminderScheduler.ts';
import { createUserContext } from './kernel/userContext.ts';
import { DEVICE_SETTINGS_KV_KEY, type ShellModalsDataPort } from './renderer/shellModalsBridge.ts';
import { createLazyShellSyncOptions } from './renderer/shellSyncTransportsFactory.ts';
import { registerTemplateLoader } from './renderer/templateRegistry.ts';
import { createUniversalRenderer, registerBriquePlugin, registerViewPlugin, type UniversalRendererController } from './renderer/universalRenderer.ts';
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
  readonly getReminderScheduler?: () => ReminderScheduler | null;
}

const NODE_READY_OPFS_PROBE: OpfsEnvironmentProbe = {
  isSecureContext: true,
  storage: {
    getDirectory: async () => ({
      getDirectoryHandle: async () => ({ getDirectoryHandle: async () => ({} as never), getFileHandle: async () => ({}), removeEntry: async () => {} }),
      getFileHandle: async () => ({}),
    }),
  },
};

/** Enregistre en chargement paresseux `() => import(...)` la vue, les 5 briques et le template `#1`. */
export function registerDefaultCarnet1Plugins(): void {
  registerViewPlugin('list', () => import('./views/list/index.ts').then((m) => m.default));
  registerBriquePlugin('priorites', () => import('./briques/priorites/index.ts').then((m) => m.default));
  registerBriquePlugin('durees', () => import('./briques/durees/index.ts').then((m) => m.default));
  registerBriquePlugin('categories', () => import('./briques/categories/index.ts').then((m) => m.default));
  registerBriquePlugin('recurrences', () => import('./briques/recurrences/index.ts').then((m) => m.default));
  registerBriquePlugin('planification-capacite', () => import('./briques/planification-capacite/index.ts').then((m) => m.default));
  registerBriquePlugin('deduplication', () => import('./briques/deduplication/index.ts').then((m) => m.default));
  registerBriquePlugin('interactive-entities', () => import('./briques/interactive-entities/index.ts').then((m) => m.default));
  registerTemplateLoader('01-carnet-echeances', () =>
    import('./templates/01-carnet-echeances.json', { with: { type: 'json' } }).then(
      (m) => m.default as unknown as CarnetBlueprint
    )
  );
}

function createLazyNodeFallbackWorkerPort(): WorkerPortLike {
  let realPort: WorkerPortLike | null = null;
  let closed = false;
  const queue: unknown[] = [];

  const proxy: WorkerPortLike = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    terminate() {
      closed = true;
      queue.length = 0;
      realPort?.terminate();
      realPort = null;
      proxy.onmessage = null;
    },
    postMessage(raw) {
      if (closed) return;
      if (realPort) {
        realPort.postMessage(raw);
        return;
      }
      queue.push(raw);
    },
  };

  void import('./appEntryNodeFallback.ts')
    .then(({ createNodeFallbackWorkerPort }) => {
      if (closed) return;
      realPort = createNodeFallbackWorkerPort(APP_VERSION);
      realPort.onmessage = (ev) => {
        if (!closed) proxy.onmessage?.(ev);
      };
      realPort.onerror = (ev) => {
        if (!closed) proxy.onerror?.(ev);
      };
      realPort.onmessageerror = (ev) => {
        if (!closed) proxy.onmessageerror?.(ev);
      };
      for (const msg of queue.splice(0)) {
        realPort.postMessage(msg);
      }
    })
    .catch((err) => {
      if (!closed) {
        proxy.onerror?.({ message: String(err) } as ErrorEvent);
      }
    });

  return proxy;
}

export function mountShell(targetDoc?: Document, options?: MountShellOptions): MountShellHandle {
  const doc = targetDoc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!doc) return { unmount(): void {}, ready: Promise.resolve() };
  registerDefaultCarnet1Plugins();
  const win = options?.win ?? (typeof window !== 'undefined' ? window : undefined);
  applyBootVisualCache(doc);
  ensureIconSpriteMounted(doc);
  const root = doc.getElementById('cami-root') ?? doc.body.appendChild(doc.createElement('div'));
  root.id = 'cami-root';
  root.replaceChildren();
  const isNodeHarness =
    typeof Worker === 'undefined' &&
    typeof process !== 'undefined' &&
    Boolean((process as { versions?: { node?: string } }).versions?.node);
  const dataWorkerClient =
    options?.dataWorkerClient ??
    createDataWorkerClient(
      typeof Worker === 'undefined' ? { workerFactory: createLazyNodeFallbackWorkerPort } : undefined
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
  let zoomCleanups: Array<() => void> = [];
  let pwaController: PwaAndTabsController | null = null;
  let renderer: UniversalRendererController | null = null;
  let reminderScheduler: ReminderScheduler | null = null;

  const persistZoomPrefs = async (next: DeviceZoomPrefs): Promise<void> => {
    try {
      const raw = await dataWorkerClient.getDeviceKv<JsonObject>(DEVICE_SETTINGS_KV_KEY);
      const base: JsonObject = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      await dataWorkerClient.setDeviceKv(DEVICE_SETTINGS_KV_KEY, { ...base, zoomPrefs: { ...next } });
    } catch { /* Worker indisponible lors d'un démontage */ }
  };
  const detachZoom = (): void => { zoomCleanups.splice(0).forEach((fn) => fn()); };
  const stopReminders = (): void => {
    reminderScheduler?.dispose();
    reminderScheduler = null;
  };
  const startReminders = async (): Promise<void> => {
    stopReminders();
    if (unmounted) return;
    const scheduler = createReminderScheduler({
      loadCandidateRecords: async () => {
        const carnets = await queryBus.listSpaces('carnet');
        const pages = await Promise.all(carnets.map((c) => queryBus.queryRecords({
          ownerCarnetId: c.id, hasReminders: true, includeArchived: false, includeTrashed: false, limit: 80, offset: 0,
        })));
        return pages.flatMap((res) => res.page.items);
      },
      commandBus, uiActionBus,
      getDeviceKv: (k) => dataWorkerClient.getDeviceKv(k) as Promise<VirtualReminderAckStore | undefined>,
      setDeviceKv: (k, v) => dataWorkerClient.setDeviceKv(k, v as unknown as JsonValue),
      onNotify: (alert) => renderer?.getNotifications()?.push({
        id: `reminder-${alert.alertKey}`, level: 'info', titleKey: 'editor.section_reminders', persistent: true, dedupeKey: alert.alertKey,
      }),
    });
    reminderScheduler = scheduler;
    await scheduler.start();
    if (unmounted) stopReminders();
  };
  const attachViewportZoom = (): void => {
    detachZoom();
    const viewport = root.querySelector('.cami-viewport-main') as HTMLElement | null;
    if (!viewport) return;
    viewport.classList.add('cami-data-zone');
    const applyAndSave = (next: DeviceZoomPrefs): void => {
      applyZoomPrefs(next, doc);
      void persistZoomPrefs(next);
    };
    zoomCleanups = [
      attachZoomKeyboardShortcut(doc, () => applyAndSave({ ...getActiveZoomPrefs(), dataScalePct: 100, uiScalePct: 100 })),
      attachDataPinchZoom({ target: viewport, getPrefs: getActiveZoomPrefs, doc, onChange: applyAndSave }).detach,
    ];
  };
  const crashGuard = createCrashGuard({
    doc, win, onReload: options?.onReload,
    onRestartDataWorker: async () => { await pwaController?.retry(); },
    onRestartComputeWorker: () => { computeWorkerClient.terminate(); },
    onExportEmergencyZip: async () => (await dataWorkerClient.exportBackupZip({ appVersion: APP_VERSION })).zipBytes,
  });
  crashGuard.installGlobalHandlers();
  const unsubDataErr = dataWorkerClient.onWorkerError((e) => { void crashGuard.handleWorkerFailure('data_worker', e.code); });
  const unsubCompErr = computeWorkerClient.onWorkerError((e) => { void crashGuard.handleWorkerFailure('compute_worker', e.code); });
  const rendererDataPort: ShellModalsDataPort = {
    getDeviceKv: (k) => dataWorkerClient.getDeviceKv(k),
    setDeviceKv: (k, v) => dataWorkerClient.setDeviceKv(k, v),
    saveFormDraft: (p) => dataWorkerClient.saveFormDraft(p),
    loadFormDraft: (p) => dataWorkerClient.loadFormDraft(p),
    clearFormDraft: (p) => dataWorkerClient.clearFormDraft(p),
    purgeVaultDrafts: (carnetId) => dataWorkerClient.purgeVaultDrafts(carnetId),
    exportBackupZip: (p) => dataWorkerClient.exportBackupZip(p),
    inspectBackupZip: (zipBytes) => dataWorkerClient.inspectBackupZip(zipBytes),
    importBackupZip: (p) => dataWorkerClient.importBackupZip(p),
    restorePreMigrationBackup: (v) => dataWorkerClient.restorePreMigrationBackup(v),
    pullPendingSyncOps: (p) => dataWorkerClient.pullPendingSyncOps(p),
    markSyncOpsPushed: (ids, bit) => dataWorkerClient.markSyncOpsPushed(ids, bit),
    applyRemoteSyncOps: (p) => dataWorkerClient.applyRemoteSyncOps(p),
    exportDeltaPack: (p) => dataWorkerClient.exportDeltaPack(p),
    importDeltaPack: (p) => dataWorkerClient.importDeltaPack(p),
    getSyncState: (tid) => dataWorkerClient.getSyncState(tid),
    getDiagnosticReport: (info) => dataWorkerClient.getDiagnosticReport({
      ...info, appVersion: info?.appVersion ?? APP_VERSION,
      swState: pwaController?.getSwState() ?? info?.swState,
      storagePersisted: pwaController?.getOpfsState().storagePersisted ?? info?.storagePersisted,
    }),
  };
  pwaController = createPwaAndTabsController({
    dataWorkerClient, dataDictionary, bannerContainer: root, blockedContainer: root,
    dbName: options?.dbName, appVersion: APP_VERSION, doc, userAgent: options?.userAgent, onReload: options?.onReload,
    opfsProbe: options?.opfsProbe ?? (isNodeHarness ? NODE_READY_OPFS_PROBE : undefined),
    skipSwRegistration: options?.skipSwRegistration ?? isNodeHarness,
    serviceWorker: options?.serviceWorker, isSecureContext: options?.isSecureContext,
    onViewOffer: () => void renderer?.getBridge()?.openDeviceModal(),
    onBeforeStandby: () => {
      stopReminders();
      detachZoom();
      renderer?.unmount();
    },
    onDatabaseReady: async () => {
      if (unmounted || !renderer) return;
      stopReminders();
      detachZoom();
      await renderer.mount(root);
      if (unmounted) return;
      attachViewportZoom();
      await startReminders();
    },
    onError: (err) => crashGuard.recordError('window', err instanceof Error ? err.name : 'PWA_BOOT_ERROR'),
  });
  renderer = createUniversalRenderer({
    dataPort: rendererDataPort, commandBus, queryBus, uiActionBus, progressBus, userContext, entitlementGate, crashGuard,
    computeWorkerClient,
    syncOptions: createLazyShellSyncOptions({ dataPort: rendererDataPort, win, doc }),
    pwaInstall: {
      canPromptInstall: () => Boolean(pwaController?.canPromptInstall()),
      promptInstall: () => pwaController?.promptInstall() ?? Promise.resolve('unavailable'),
      subscribe: (listener) => pwaController?.subscribeInstallAvailability(() => listener()) ?? (() => {}),
    },
    onBeforeExportBackup: () => pwaController?.refreshDictionaryLabels() ?? Promise.resolve(),
    banners: pwaController.banners, appVersion: APP_VERSION, doc, win, isSmallScreen: options?.isSmallScreen,
  });
  const cleanupAll = (): void => {
    if (unmounted) return;
    unmounted = true;
    stopReminders();
    detachZoom();
    [unsubDataProg, unsubCompProg, unsubDataErr, unsubCompErr].forEach((fn) => fn());
    crashGuard.dispose();
    pwaController?.dispose();
    renderer.unmount();
    progressBus.dispose();
    computeWorkerClient.dispose();
    dataWorkerClient.terminate();
    root.replaceChildren();
  };
  return { ready: pwaController.start().then(() => undefined), computeWorkerClient, pwaController, getReminderScheduler: () => reminderScheduler, unmount: cleanupAll };
}

if (typeof document !== 'undefined') {
  const bootIfNotOAuthRelay = async (): Promise<void> => {
    const loc = typeof window !== 'undefined' ? window.location : undefined;
    const rawParams = `${loc?.search ?? ''}${loc?.hash ?? ''}`;
    if (rawParams.includes('state=') && (window.opener !== null || window.parent !== window)) {
      const { relayBrowserGoogleDriveOAuthCallbackIfPresent } = await import('./renderer/googleDriveBrowserOAuth.ts');
      if (relayBrowserGoogleDriveOAuthCallbackIfPresent(window)) return;
    }
    void mountShell();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => void bootIfNotOAuthRelay());
  else void bootIfNotOAuthRelay();
}
