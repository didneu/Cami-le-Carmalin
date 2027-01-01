/**
 * @file src/kernel/pwaAndTabsController.ts
 * @description Contrôleur transversal navigateur/PWA (`src/kernel/`) :
 *   1. Garde-fou OPFS & multi-onglets (`createOpfsTabCoordinator`, zéro mode dégradé RAM) ;
 *   2. Service Worker PWA (`./sw.js`, chemins relatifs, report modale, anti-boucle `controllerchange`,
 *      `reg.update()` borné par cooldown au retour visibilité en ligne `Q22`/`C5-10`) ;
 *   3. Capture `beforeinstallprompt` / `appinstalled` (`C4-10`) ;
 *   4. Resynchronisation micro-cache anti-flash (`<= 3` clés) & `syncDictionaryLabels`
 *      sur l'ensemble des Carnets actifs (`C5-12`) ;
 *   5. Nettoyage intégral `dispose()`.
 */

import type { JsonValue } from '../contracts/core.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { CanonicalSpace, DeviceZoomPrefs, SpaceKind } from '../contracts/store.ts';
import type {
  DataDictionaryLabelMap,
  DiagnosticRuntimeInfo,
  I18nContract,
  OpfsGuardState,
} from '../contracts/workers.ts';
import {
  createOpfsTabCoordinator,
  type OpfsEnvironmentProbe,
  type OpfsTabCoordinator,
} from '../data-engine/opfsGuards.ts';
import {
  buildBackupCsvI18nLabels,
  type DataDictionaryRegistry,
} from '../i18n/dataDictionary.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { syncThemeFromCanonicalStores } from '../theme/themeController.ts';
import { normalizeAccent, readVisualBootCache, writeVisualBootCache } from '../theme/visualBootCache.ts';
import {
  createOpfsBlockedScreen,
  createPermanentBannerStack,
  type OpfsBlockedScreenController,
  type PermanentBannerStackController,
} from '../ui-kit/bannersAndOpfsScreens.ts';
import { navigationOverlayStack, type NavigationOverlayStack } from '../ui-kit/modalStack.ts';

export type SwLifecycleState = NonNullable<DiagnosticRuntimeInfo['swState']>;

export interface BeforeInstallPromptEventLike extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ readonly outcome: 'accepted' | 'dismissed' }>;
}

export interface PwaInstallAvailability {
  readonly canPromptInstall: boolean;
  readonly isInstalled: boolean;
}

export interface ServiceWorkerLike {
  readonly state?: string;
  postMessage(message: unknown): void;
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
}

export interface ServiceWorkerRegistrationLike {
  readonly active?: ServiceWorkerLike | null;
  readonly waiting?: ServiceWorkerLike | null;
  readonly installing?: ServiceWorkerLike | null;
  update?(): Promise<unknown> | void;
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
}

export interface ServiceWorkerContainerLike {
  readonly controller?: ServiceWorkerLike | null;
  register(scriptUrl: string, options?: { readonly scope?: string }): Promise<ServiceWorkerRegistrationLike>;
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
}

export interface PwaDataWorkerPort {
  init(dbName?: string, options?: { readonly appVersion?: string }): Promise<unknown>;
  request?(payload: { readonly kind: 'init'; readonly dbName?: string; readonly appVersion?: string }): Promise<unknown>;
  shutdownForHandoff(): Promise<void>;
  getSpace(spaceId: 'app_global_preferences'): Promise<{ readonly space: CanonicalSpace | null }>;
  listSpaces?(spaceKind?: SpaceKind, includeDeleted?: boolean): Promise<{ readonly spaces: readonly CanonicalSpace[] }>;
  getDeviceKv<T extends JsonValue = JsonValue>(key: string): Promise<T | undefined>;
  syncDictionaryLabels(labels: DataDictionaryLabelMap): Promise<void>;
}

export interface PwaEventTargetLike {
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
}

export interface PwaAndTabsControllerOptions {
  readonly dataWorkerClient: PwaDataWorkerPort;
  readonly dataDictionary: Pick<DataDictionaryRegistry, 'resolveLabelMap'> &
    Partial<Pick<DataDictionaryRegistry, 'registerFieldsFromDefinitions'>>;
  readonly bannerContainer: HTMLElement;
  readonly blockedContainer: HTMLElement;
  readonly onDatabaseReady: () => void | Promise<void>;
  readonly onBeforeStandby?: () => void | Promise<void>;
  readonly onError?: (error: unknown) => void;
  readonly onReload?: () => void;
  readonly onInstallAvailabilityChange?: (state: PwaInstallAvailability) => void;
  readonly dbName?: string;
  readonly appVersion?: string;
  readonly opfsProbe?: OpfsEnvironmentProbe;
  readonly skipSwRegistration?: boolean;
  readonly serviceWorker?: ServiceWorkerContainerLike | null;
  readonly isSecureContext?: boolean;
  readonly userAgent?: string;
  readonly doc?: Document;
  readonly win?: PwaEventTargetLike | null;
  readonly now?: () => number;
  readonly swUpdateCooldownMs?: number;
  readonly isOnline?: () => boolean;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
  readonly banners?: PermanentBannerStackController;
  readonly onViewOffer?: () => void;
}

export interface PwaAndTabsController {
  readonly banners: PermanentBannerStackController;
  start(): Promise<OpfsGuardState>;
  retry(): Promise<OpfsGuardState>;
  requestTakeover(): Promise<void>;
  triggerPwaUpdate(): void;
  checkForPwaUpdate(opts?: { readonly force?: boolean }): Promise<boolean>;
  canPromptInstall(): boolean;
  isAppInstalled(): boolean;
  promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'>;
  subscribeInstallAvailability(listener: (state: PwaInstallAvailability) => void): () => void;
  refreshDictionaryLabels(): Promise<void>;
  getOpfsState(): OpfsGuardState;
  getSwState(): SwLifecycleState;
  dispose(): void;
}

const DEVICE_SETTINGS_KV_KEY = 'device_settings';
export const DEFAULT_SW_UPDATE_COOLDOWN_MS = 5 * 60_000;

const isPlainObj = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

function resolveDefaultSw(): ServiceWorkerContainerLike | null {
  const nav = (globalThis as { navigator?: { serviceWorker?: ServiceWorkerContainerLike } }).navigator;
  return nav?.serviceWorker && typeof nav.serviceWorker.register === 'function' ? nav.serviceWorker : null;
}

function resolveDefaultWin(): PwaEventTargetLike | null {
  const w = (globalThis as { window?: PwaEventTargetLike }).window;
  return w && typeof w.addEventListener === 'function' ? w : null;
}

function resolveDefaultOnline(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  return typeof nav?.onLine === 'boolean' ? nav.onLine : true;
}

function extractValidCustomFields(raw: unknown): FieldDefinition[] {
  if (!Array.isArray(raw)) return [];
  const out: FieldDefinition[] = [];
  for (const item of raw) {
    if (
      isPlainObj(item) &&
      typeof item.fieldId === 'string' &&
      item.fieldId.trim().length > 0 &&
      typeof item.type === 'string'
    ) {
      out.push(item as unknown as FieldDefinition);
    }
  }
  return out;
}

/** Instancie le contrôleur OPFS multi-onglets, Service Worker PWA et resync boot cache. */
export function createPwaAndTabsController(options: PwaAndTabsControllerOptions): PwaAndTabsController {
  const doc = options.doc ?? (typeof document !== 'undefined' ? document : undefined);
  const win = options.win !== undefined ? options.win : resolveDefaultWin();
  const stack = options.stack ?? navigationOverlayStack;
  const i18nSvc = options.i18n ?? defaultI18n;
  const nowFn = options.now ?? Date.now;
  const isOnlineFn = options.isOnline ?? resolveDefaultOnline;
  const updateCooldownMs = Math.max(0, options.swUpdateCooldownMs ?? DEFAULT_SW_UPDATE_COOLDOWN_MS);
  const swContainer = options.serviceWorker !== undefined ? options.serviceWorker : resolveDefaultSw();
  const secureCtx = typeof options.isSecureContext === 'boolean'
    ? options.isSecureContext
    : Boolean((globalThis as { isSecureContext?: boolean }).isSecureContext);

  let disposed = false;
  let retrying = false;
  let swStarted = false;
  let standbyActive = false;
  let pwaUpdateReady = false;
  let reloadRequestedByUser = false;
  let hasReloaded = false;
  let appInstalled = false;
  let updateCheckInFlight = false;
  let lastUpdateCheckAtMs = 0;
  let waitingWorker: ServiceWorkerLike | null = null;
  let activeRegistration: ServiceWorkerRegistrationLike | null = null;
  let deferredInstallPrompt: BeforeInstallPromptEventLike | null = null;
  let swState: SwLifecycleState = !swContainer || !secureCtx ? 'unsupported' : 'unregistered';
  let opfsState: OpfsGuardState = { status: 'standby_other_tab', isLeader: false, storagePersisted: false };
  let coordinator: OpfsTabCoordinator | null = null;
  let blockedScreen: OpfsBlockedScreenController | null = null;
  const swCleanups: Array<() => void> = [];
  const installListeners = new Set<(state: PwaInstallAvailability) => void>();

  const ownsBanners = !options.banners;
  const banners: PermanentBannerStackController = options.banners ?? createPermanentBannerStack({
    doc,
    i18n: i18nSvc,
    isFormModalOpen: () => stack.hasOpenFormModal(),
    onTakeoverTab: () => {
      void requestTakeover();
    },
    onReloadPwa: () => {
      triggerPwaUpdate();
    },
    onViewOffer: () => {
      options.onViewOffer?.();
    },
  });
  if (ownsBanners) banners.mount(options.bannerContainer);
  const unsubOverlay = stack.subscribe(() => {
    if (!disposed) banners.refresh();
  });

  const getInstallAvailability = (): PwaInstallAvailability => ({
    canPromptInstall: deferredInstallPrompt !== null && !appInstalled,
    isInstalled: appInstalled,
  });

  const notifyInstallAvailability = (): void => {
    if (disposed) return;
    const state = getInstallAvailability();
    options.onInstallAvailabilityChange?.(state);
    for (const listener of Array.from(installListeners)) {
      try {
        listener(state);
      } catch {
        // Isole les erreurs des abonnés d'installation PWA.
      }
    }
  };

  if (win) {
    const onBeforeInstallPrompt = (ev: Event): void => {
      if (disposed) return;
      ev.preventDefault();
      deferredInstallPrompt = ev as BeforeInstallPromptEventLike;
      notifyInstallAvailability();
    };
    const onAppInstalled = (): void => {
      if (disposed) return;
      appInstalled = true;
      deferredInstallPrompt = null;
      notifyInstallAvailability();
    };
    win.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    win.addEventListener('appinstalled', onAppInstalled);
    swCleanups.push(() => {
      win.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      win.removeEventListener('appinstalled', onAppInstalled);
    });
  }

  const renderBanners = (): void => {
    if (disposed) return;
    if (standbyActive) {
      banners.upsertBanner({
        kind: 'multi_tab_standby',
        priority: 1,
        visible: true,
        deferredWhileModalOpen: false,
      });
    } else {
      banners.removeBanner('multi_tab_standby');
    }
    if (pwaUpdateReady) {
      banners.upsertBanner({
        kind: 'pwa_update_ready',
        priority: 2,
        visible: true,
        deferredWhileModalOpen: true,
      });
    } else {
      banners.removeBanner('pwa_update_ready');
    }
  };

  const unmountBlockedScreen = (): void => {
    if (!blockedScreen) return;
    blockedScreen.unmount();
    blockedScreen = null;
  };

  const showBlockedScreen = (state: OpfsGuardState): void => {
    if (disposed || state.status !== 'blocked' || !state.blockedCause) return;
    standbyActive = false;
    renderBanners();
    unmountBlockedScreen();
    blockedScreen = createOpfsBlockedScreen({
      cause: state.blockedCause,
      userAgent: options.userAgent,
      i18n: i18nSvc,
      doc,
      onRetry: () => {
        void retry();
      },
    });
    blockedScreen.mount(options.blockedContainer);
  };

  async function initDataWorker(): Promise<void> {
    const { dataWorkerClient, dbName, appVersion } = options;
    await dataWorkerClient.init(dbName, appVersion ? { appVersion } : undefined);
  }

  async function refreshDictionaryLabels(): Promise<void> {
    if (disposed) return;
    const mergedLabels: Record<string, { readonly shortLabel: string; readonly description: string }> = {
      ...buildBackupCsvI18nLabels(i18nSvc),
      ...options.dataDictionary.resolveLabelMap({ carnetId: null }),
    };
    const carnetsRes = options.dataWorkerClient.listSpaces
      ? await options.dataWorkerClient.listSpaces('carnet', false)
      : null;
    if (disposed) return;
    for (const carnet of carnetsRes?.spaces ?? []) {
      if (carnet.deletedAt !== null) continue;
      const payload = isPlainObj(carnet.payload) ? carnet.payload : null;
      const enabledBriqueIds =
        payload && Array.isArray(payload.enabledModules)
          ? payload.enabledModules.filter((m): m is string => typeof m === 'string')
          : [];
      const customFields = extractValidCustomFields(payload?.customFields);
      if (customFields.length > 0 && options.dataDictionary.registerFieldsFromDefinitions) {
        options.dataDictionary.registerFieldsFromDefinitions(carnet.id, customFields);
      }
      const scopedLabels = options.dataDictionary.resolveLabelMap({
        carnetId: carnet.id,
        enabledBriqueIds,
      });
      for (const [key, entry] of Object.entries(scopedLabels)) {
        mergedLabels[key] = entry;
      }
    }
    if (disposed) return;
    await options.dataWorkerClient.syncDictionaryLabels(mergedLabels);
  }

  async function resyncBootCacheAndDictionary(): Promise<void> {
    const [prefsRes, rawDevice] = await Promise.all([
      options.dataWorkerClient.getSpace('app_global_preferences'),
      options.dataWorkerClient.getDeviceKv<JsonValue>(DEVICE_SETTINGS_KV_KEY),
    ]);
    if (disposed) return;
    const cached = readVisualBootCache();
    const prefsPayload = isPlainObj(prefsRes.space?.payload) ? prefsRes.space.payload : null;
    const deviceObj = isPlainObj(rawDevice) ? rawDevice : null;
    const nextTheme = prefsPayload && typeof prefsPayload.theme === 'string' ? prefsPayload.theme : cached.theme;
    const nextDensity = deviceObj && typeof deviceObj.density === 'string' ? deviceObj.density : cached.density;
    const nextZoom =
      deviceObj && isPlainObj(deviceObj.zoomPrefs)
        ? (deviceObj.zoomPrefs as Partial<DeviceZoomPrefs>)
        : undefined;
    syncThemeFromCanonicalStores(nextTheme, nextDensity, nextZoom, doc);
    const nextAccent = prefsPayload ? normalizeAccent(prefsPayload.accent) : '';
    if (nextAccent.length > 0) writeVisualBootCache({ accent: nextAccent });
    await refreshDictionaryLabels();
  }

  const handleOpfsStateChange = (next: OpfsGuardState): void => {
    opfsState = next;
    if (disposed) return;
    if (next.status === 'blocked') {
      void options.onBeforeStandby?.();
      showBlockedScreen(next);
    } else if (next.status === 'standby_other_tab') {
      unmountBlockedScreen();
      standbyActive = true;
      renderBanners();
    } else {
      unmountBlockedScreen();
      standbyActive = false;
      renderBanners();
    }
  };

  function createCoordinator(): OpfsTabCoordinator {
    return createOpfsTabCoordinator(
      {
        onBecameLeader: async () => {
          if (disposed) return;
          unmountBlockedScreen();
          standbyActive = false;
          renderBanners();
          await initDataWorker();
          if (disposed) return;
          await resyncBootCacheAndDictionary();
          if (disposed) return;
          await options.onDatabaseReady();
          if (!disposed) banners.refresh();
        },
        onStandbyRequested: async () => {
          if (disposed) return;
          await options.onBeforeStandby?.();
          await options.dataWorkerClient.shutdownForHandoff();
        },
        onStateChange: handleOpfsStateChange,
        onError: (err) => {
          options.onError?.(err);
        },
      },
      { autoStart: false, probe: options.opfsProbe }
    );
  }

  const markWaitingWorker = (worker: ServiceWorkerLike): void => {
    if (disposed) return;
    waitingWorker = worker;
    swState = 'waiting';
    pwaUpdateReady = true;
    renderBanners();
  };

  const performReloadOnce = (): void => {
    if (disposed || !reloadRequestedByUser || hasReloaded) return;
    hasReloaded = true;
    if (options.onReload) {
      options.onReload();
      return;
    }
    (globalThis as { location?: { reload?: () => void } }).location?.reload?.();
  };

  async function checkForPwaUpdate(opts?: { readonly force?: boolean }): Promise<boolean> {
    if (disposed || updateCheckInFlight || !activeRegistration || typeof activeRegistration.update !== 'function') {
      return false;
    }
    if (!isOnlineFn()) return false;
    const nowMs = nowFn();
    if (!opts?.force && lastUpdateCheckAtMs > 0 && nowMs - lastUpdateCheckAtMs < updateCooldownMs) {
      return false;
    }
    lastUpdateCheckAtMs = nowMs;
    updateCheckInFlight = true;
    try {
      await activeRegistration.update();
      return true;
    } catch {
      return false;
    } finally {
      updateCheckInFlight = false;
    }
  }

  async function registerServiceWorker(): Promise<void> {
    if (disposed || swStarted) return;
    swStarted = true;
    if (options.skipSwRegistration || !swContainer || !secureCtx) {
      swState = !swContainer || !secureCtx ? 'unsupported' : 'unregistered';
      return;
    }
    const onControllerChange = (): void => {
      performReloadOnce();
    };
    swContainer.addEventListener?.('controllerchange', onControllerChange);
    swCleanups.push(() => swContainer.removeEventListener?.('controllerchange', onControllerChange));
    try {
      const reg = await swContainer.register('./sw.js', { scope: './' });
      if (disposed) return;
      activeRegistration = reg;
      if (reg.waiting) markWaitingWorker(reg.waiting);
      else swState = reg.active ? 'active' : 'unregistered';
      const onUpdateFound = (): void => {
        const installing = reg.installing;
        if (!installing || disposed) return;
        const onStateChange = (): void => {
          if (disposed || installing.state !== 'installed') return;
          if (swContainer.controller) markWaitingWorker(reg.waiting ?? installing);
          else swState = 'active';
        };
        installing.addEventListener?.('statechange', onStateChange);
        swCleanups.push(() => installing.removeEventListener?.('statechange', onStateChange));
      };
      reg.addEventListener?.('updatefound', onUpdateFound);
      swCleanups.push(() => reg.removeEventListener?.('updatefound', onUpdateFound));
      if (doc && typeof doc.addEventListener === 'function') {
        const onVisibilityChange = (): void => {
          if (disposed || doc.visibilityState !== 'visible') return;
          void checkForPwaUpdate();
        };
        doc.addEventListener('visibilitychange', onVisibilityChange);
        swCleanups.push(() => doc.removeEventListener('visibilitychange', onVisibilityChange));
      }
    } catch {
      if (!disposed) swState = 'unregistered';
    }
  }

  function triggerPwaUpdate(): void {
    if (disposed || !waitingWorker) return;
    reloadRequestedByUser = true;
    try {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      reloadRequestedByUser = false;
    }
  }

  async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (disposed || !deferredInstallPrompt || appInstalled) return 'unavailable';
    const ev = deferredInstallPrompt;
    deferredInstallPrompt = null;
    notifyInstallAvailability();
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice?.outcome === 'accepted') {
        appInstalled = true;
        notifyInstallAvailability();
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'dismissed';
    }
  }

  function subscribeInstallAvailability(listener: (state: PwaInstallAvailability) => void): () => void {
    if (typeof listener !== 'function') return () => {};
    installListeners.add(listener);
    return () => {
      installListeners.delete(listener);
    };
  }

  async function start(): Promise<OpfsGuardState> {
    if (disposed) return opfsState;
    if (!coordinator) coordinator = createCoordinator();
    void registerServiceWorker();
    opfsState = await coordinator.start();
    return opfsState;
  }

  async function retry(): Promise<OpfsGuardState> {
    if (disposed || retrying) return opfsState;
    retrying = true;
    try {
      coordinator?.dispose();
      coordinator = null;
      unmountBlockedScreen();
      coordinator = createCoordinator();
      opfsState = await coordinator.start();
      return opfsState;
    } finally {
      retrying = false;
    }
  }

  async function requestTakeover(): Promise<void> {
    if (!disposed && coordinator) await coordinator.requestTakeover();
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    unsubOverlay();
    installListeners.clear();
    for (const cleanup of swCleanups.splice(0)) cleanup();
    waitingWorker = null;
    activeRegistration = null;
    deferredInstallPrompt = null;
    coordinator?.dispose();
    coordinator = null;
    unmountBlockedScreen();
    if (ownsBanners) banners.unmount();
  }

  return {
    banners,
    start,
    retry,
    requestTakeover,
    triggerPwaUpdate,
    checkForPwaUpdate,
    canPromptInstall: () => deferredInstallPrompt !== null && !appInstalled,
    isAppInstalled: () => appInstalled,
    promptInstall,
    subscribeInstallAvailability,
    refreshDictionaryLabels,
    getOpfsState: () => opfsState,
    getSwState: () => swState,
    dispose,
  };
}
