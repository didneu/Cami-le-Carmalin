/**
 * @file src/appEntry.ts
 * @description Point d'entrée de la Mère Déclarative — Cami le Carmalin (`v2.0.0.0`) :
 *   enregistrement paresseux `#1` via `() => import(...)` et `ReminderScheduler`.
 */

export const APP_VERSION = '2.0.0.0';
export const APP_NAME = 'Cami le Carmalin';

import type { JsonObject, JsonValue } from './contracts/core.ts';
import type { CarnetBlueprint } from './contracts/plugins.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace, DeviceZoomPrefs } from './contracts/store.ts';
import type { DataWorkerRequest, DataWorkerResponse } from './contracts/workers.ts';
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

function createNodeFallbackWorkerPort(): WorkerPortLike {
  const spaces = new Map<string, CanonicalSpace>();
  const records = new Map<string, CanonicalRecord>();
  const links = new Map<string, CanonicalLink>();
  const kv = new Map<string, JsonValue>();
  let seq = 0;
  let closed = false;
  const hlc = () => `${Date.now().toString(16).padStart(12, '0')}-${(++seq).toString(16).padStart(4, '0')}-node0000`;
  const alive = <T extends { readonly deletedAt: string | null }>(v: T | undefined, inc?: boolean): T | null =>
    v && (!v.deletedAt || inc) ? structuredClone(v) : null;
  const put = <T extends { readonly id: string }>(m: Map<string, T>, item: T): string => {
    const h = hlc();
    m.set(item.id, structuredClone({ ...item, hlcUpdated: h }));
    return h;
  };
  const port: WorkerPortLike = {
    onmessage: null, onerror: null, onmessageerror: null,
    terminate() {
      closed = true;
      port.onmessage = null;
    },
    postMessage(raw) {
      if (closed) return;
      const req = raw as DataWorkerRequest;
      const send = (res: DataWorkerResponse) => queueMicrotask(() => { if (!closed) port.onmessage?.({ data: res }); });
      const ok = (extra: Record<string, unknown> = {}) => send({ requestId: req.requestId, kind: req.kind, ok: true, ...extra } as DataWorkerResponse);
      switch (req.kind) {
        case 'init': return ok({ schemaVersion: 1, quickCheckStatus: 'ok' });
        case 'quick_check': return ok({ status: 'ok' });
        case 'get_space': return ok({ space: alive(spaces.get(req.spaceId), req.includeDeleted) });
        case 'list_spaces':
          return ok({ spaces: structuredClone([...spaces.values()].filter((s) => (!req.spaceKind || s.kind === req.spaceKind) && (req.includeDeleted || !s.deletedAt))) });
        case 'upsert_space': return ok({ spaceId: req.space.id, hlc: put(spaces, req.space) });
        case 'get_record': return ok({ record: alive(records.get(req.recordId), req.includeDeleted) });
        case 'get_record_by_recurrence_origin_key': {
          const hit = [...records.values()].find(
            (r) => r.ownerCarnetId === req.ownerCarnetId && r.recurrenceOriginKey === req.originKey && (req.includeDeleted || !r.deletedAt)
          );
          return ok({ record: hit ? structuredClone(hit) : null });
        }
        case 'upsert_record': return ok({ recordId: req.record.id, hlc: put(records, req.record) });
        case 'query_records': {
          const q = req.query;
          const items = [...records.values()].filter((r) => {
            if (r.ownerCarnetId !== q.ownerCarnetId || r.deletedAt) return false;
            const trashed = r.statusCode === 'supprime' || r.trashedAtMs !== null;
            if (q.onlyTrashed ? !trashed : (!q.includeTrashed && trashed)) return false;
            if (!q.includeArchived && r.statusCode === 'archivable') return false;
            if (q.excludeStatuses?.length && q.excludeStatuses.includes(r.statusCode)) return false;
            if (q.statusFilter?.length && !q.statusFilter.includes(r.statusCode)) return false;
            return (!q.kind || r.kind === q.kind) && (!q.hasReminders || r.reminders.length > 0);
          });
          const off = q.offset ?? 0;
          const lim = q.limit ?? 50;
          const hasMore = off + lim < items.length;
          return ok({ page: { items: structuredClone(items.slice(off, off + lim)), totalCount: items.length, hasMore, nextOffset: hasMore ? off + lim : null } });
        }
        case 'query_links': {
          const out = [...links.values()].filter((l) => (l.sourceId === req.recordId || l.targetId === req.recordId) && (req.includeDeleted || !l.deletedAt));
          return ok({ links: structuredClone(out), incomingCount: out.filter((l) => l.targetId === req.recordId).length });
        }
        case 'upsert_link': return ok({ linkId: req.link.id, hlc: put(links, req.link) });
        case 'delete_tombstone': {
          const m = req.entityTable === 'spaces' ? spaces : req.entityTable === 'links' ? links : records;
          const cur = m.get(req.entityId);
          if (cur) m.set(req.entityId, { ...cur, deletedAt: hlc(), hlcUpdated: hlc() } as never);
          return ok({ entityId: req.entityId });
        }
        case 'delete_carnet_zero_trace':
          return ok({ carnetId: (spaces.delete(req.carnetId), req.carnetId), deletedRecordsCount: 0, deletedLinksCount: 0 });
        case 'purge_brique_facet': return ok({ purgedCount: 0 });
        case 'get_device_kv': return ok({ value: kv.has(req.key) ? structuredClone(kv.get(req.key)) : undefined });
        case 'set_device_kv':
          return ok((kv.set(req.key, structuredClone(req.value)), {}));
        case 'sync_dictionary_labels':
        case 'shutdown_for_handoff':
        case 'restore_pre_migration_backup': return ok();
        case 'export_backup_zip': return ok({ zipBytes: new Uint8Array(0), fileName: 'cami-backup.zip' });
        case 'import_backup_zip': return ok({ restoredCounts: { carnets: 0, records: 0, links: 0, mediaBlobs: 0 } });
        case 'sync_pull_pending_ops': return ok({ ops: [], hasMore: false, deviceId: 'node-fallback-device' });
        case 'sync_mark_ops_pushed': return ok({ markedCount: 0 });
        case 'sync_apply_remote_ops': return ok({ result: { appliedCount: 0, longTextConflictRecordIds: [], deferredVaultCount: 0, latestHlc: null } });
        case 'sync_export_pack':
          return ok({
            packBytes: new Uint8Array(0),
            sha256: '',
            snapshotHlc: hlc(),
            tombstoneHorizonHlc: hlc(),
            recordCount: records.size,
            spaceCount: spaces.size,
            linkCount: links.size,
            mediaBlobCount: 0,
          });
        case 'sync_import_pack': return ok({ snapshotHlc: hlc(), tombstoneHorizonHlc: hlc(), replayedLocalOpsCount: 0, rebuiltFtsCount: 0 });
        case 'sync_get_state': return ok({ deviceId: 'node-fallback-device', pendingOpsCount: 0, latestLocalHlc: null, lastSyncHlc: null, lastCompactedAtMs: null, cursors: {} });
        case 'get_diagnostic_report':
          return ok({
            report: {
              appVersion: req.runtimeInfo?.appVersion ?? APP_VERSION, dbSchemaVersion: 1, platformOs: 'Node', browserEngine: 'Test',
              storageMode: 'opfs-sahpool', storagePersisted: req.runtimeInfo?.storagePersisted ?? true,
              quotaUsageBytes: { sqliteBytes: 0, mediaBytes: 0, trashAndOrphanBytes: 0, browserQuotaBytes: 0 },
              quickCheckStatus: 'ok', swState: req.runtimeInfo?.swState ?? 'unregistered', syncTransportType: 'none',
              counts: { carnets: spaces.size, records: records.size, links: links.size, mediaBlobs: 0 }, recentErrors: [],
            },
          });
        default: return send({ requestId: req.requestId, ok: false, error: 'Unsupported RPC', code: 'UNSUPPORTED_RPC' });
      }
    },
  };
  return port;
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
  const isNodeHarness = typeof Worker !== 'function' && typeof process !== 'undefined' && Boolean((process as { versions?: { node?: string } }).versions?.node);
  const dataWorkerClient = options?.dataWorkerClient ?? createDataWorkerClient(isNodeHarness ? { workerFactory: createNodeFallbackWorkerPort } : undefined);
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
    getDeviceKv: (k) => dataWorkerClient.getDeviceKv(k), setDeviceKv: (k, v) => dataWorkerClient.setDeviceKv(k, v),
    exportBackupZip: (p) => dataWorkerClient.exportBackupZip(p), importBackupZip: (p) => dataWorkerClient.importBackupZip(p),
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
