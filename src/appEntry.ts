/**
 * @file src/appEntry.ts
 * @description Point d'entrée final de la Mère Déclarative — Cami le Carmalin (v2.0.0.0, <= 180 l.).
 */
export const APP_VERSION = '2.0.0.0';
export const APP_NAME = 'Cami le Carmalin';

import type { JsonObject, JsonValue } from './contracts/core.ts';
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
import { createUserContext } from './kernel/userContext.ts';
import { DEVICE_SETTINGS_KV_KEY, type ShellModalsDataPort } from './renderer/shellModalsBridge.ts';
import { createUniversalRenderer, type UniversalRendererController } from './renderer/universalRenderer.ts';
import { ensureIconSpriteMounted } from './theme/icons.ts';
import { applyBootVisualCache, applyZoomPrefs, getActiveZoomPrefs } from './theme/themeController.ts';
import { attachDataPinchZoom, attachZoomKeyboardShortcut } from './ui-kit/zoomPanelAndPinch.ts';

export interface MountShellOptions {
  readonly dataWorkerClient?: DataWorkerClient; readonly computeWorkerClient?: ComputeWorkerClient;
  readonly opfsProbe?: OpfsEnvironmentProbe; readonly skipSwRegistration?: boolean;
  readonly serviceWorker?: ServiceWorkerContainerLike | null; readonly isSecureContext?: boolean;
  readonly userAgent?: string; readonly onReload?: () => void; readonly dbName?: string;
  readonly win?: Window; readonly isSmallScreen?: boolean;
}
export interface MountShellHandle {
  unmount(): void; readonly ready: Promise<void>;
  readonly computeWorkerClient?: ComputeWorkerClient; readonly pwaController?: PwaAndTabsController;
}

const NODE_READY_OPFS_PROBE: OpfsEnvironmentProbe = {
  isSecureContext: true,
  storage: { getDirectory: async () => ({ getDirectoryHandle: async () => ({ getDirectoryHandle: async () => ({} as never), getFileHandle: async () => ({}), removeEntry: async () => {} }), getFileHandle: async () => ({}) }) },
};

function createNodeFallbackWorkerPort(): WorkerPortLike {
  const spaces = new Map<string, CanonicalSpace>(), records = new Map<string, CanonicalRecord>();
  const links = new Map<string, CanonicalLink>(), kv = new Map<string, JsonValue>();
  let seq = 0, closed = false;
  const hlc = () => `${Date.now().toString(16).padStart(12, '0')}-${(++seq).toString(16).padStart(4, '0')}-node0000`;
  const port: WorkerPortLike = {
    onmessage: null, onerror: null, onmessageerror: null,
    terminate() { closed = true; port.onmessage = null; },
    postMessage(raw) {
      if (closed) return;
      const req = raw as DataWorkerRequest, id = req.requestId;
      const reply = (res: DataWorkerResponse) => { queueMicrotask(() => { if (!closed) port.onmessage?.({ data: res }); }); };
      if (req.kind === 'init') return reply({ requestId: id, kind: 'init', ok: true, schemaVersion: 1, quickCheckStatus: 'ok' });
      if (req.kind === 'quick_check') return reply({ requestId: id, kind: 'quick_check', ok: true, status: 'ok' });
      if (req.kind === 'get_space') { const s = spaces.get(req.spaceId) ?? null; return reply({ requestId: id, kind: 'get_space', ok: true, space: s && (!s.deletedAt || req.includeDeleted) ? structuredClone(s) : null }); }
      if (req.kind === 'list_spaces') return reply({ requestId: id, kind: 'list_spaces', ok: true, spaces: structuredClone(Array.from(spaces.values()).filter((s) => (!req.spaceKind || s.kind === req.spaceKind) && (req.includeDeleted || !s.deletedAt))) });
      if (req.kind === 'upsert_space') { const h = hlc(); spaces.set(req.space.id, structuredClone({ ...req.space, hlcUpdated: h })); return reply({ requestId: id, kind: 'upsert_space', ok: true, spaceId: req.space.id, hlc: h }); }
      if (req.kind === 'get_record') { const r = records.get(req.recordId) ?? null; return reply({ requestId: id, kind: 'get_record', ok: true, record: r && (!r.deletedAt || req.includeDeleted) ? structuredClone(r) : null }); }
      if (req.kind === 'upsert_record') { const h = hlc(); records.set(req.record.id, structuredClone({ ...req.record, hlcUpdated: h })); return reply({ requestId: id, kind: 'upsert_record', ok: true, recordId: req.record.id, hlc: h }); }
      if (req.kind === 'query_records') { const q = req.query, items = Array.from(records.values()).filter((r) => r.ownerCarnetId === q.ownerCarnetId && !r.deletedAt && (q.includeTrashed || r.statusCode !== 'supprime')), off = q.offset ?? 0, lim = q.limit ?? 50, hasMore = off + lim < items.length; return reply({ requestId: id, kind: 'query_records', ok: true, page: { items: structuredClone(items.slice(off, off + lim)), totalCount: items.length, hasMore, nextOffset: hasMore ? off + lim : null } }); }
      if (req.kind === 'query_links') { const out = Array.from(links.values()).filter((l) => (l.sourceId === req.recordId || l.targetId === req.recordId) && (req.includeDeleted || !l.deletedAt)); return reply({ requestId: id, kind: 'query_links', ok: true, links: structuredClone(out), incomingCount: out.filter((l) => l.targetId === req.recordId).length }); }
      if (req.kind === 'upsert_link') { const h = hlc(); links.set(req.link.id, structuredClone({ ...req.link, hlcUpdated: h })); return reply({ requestId: id, kind: 'upsert_link', ok: true, linkId: req.link.id, hlc: h }); }
      if (req.kind === 'delete_tombstone') { const h = hlc(), m = req.entityTable === 'spaces' ? spaces : req.entityTable === 'links' ? links : records, cur = m.get(req.entityId); if (cur) m.set(req.entityId, { ...cur, deletedAt: h, hlcUpdated: h } as never); return reply({ requestId: id, kind: 'delete_tombstone', ok: true, entityId: req.entityId }); }
      if (req.kind === 'delete_carnet_zero_trace') { spaces.delete(req.carnetId); return reply({ requestId: id, kind: 'delete_carnet_zero_trace', ok: true, carnetId: req.carnetId, deletedRecordsCount: 0, deletedLinksCount: 0 }); }
      if (req.kind === 'purge_brique_facet') return reply({ requestId: id, kind: 'purge_brique_facet', ok: true, purgedCount: 0 });
      if (req.kind === 'get_device_kv') return reply({ requestId: id, kind: 'get_device_kv', ok: true, value: kv.has(req.key) ? structuredClone(kv.get(req.key)) : undefined });
      if (req.kind === 'set_device_kv') { kv.set(req.key, structuredClone(req.value)); return reply({ requestId: id, kind: 'set_device_kv', ok: true }); }
      if (req.kind === 'sync_dictionary_labels' || req.kind === 'shutdown_for_handoff') return reply({ requestId: id, kind: req.kind, ok: true });
      if (req.kind === 'restore_pre_migration_backup') return reply({ requestId: id, kind: 'restore_pre_migration_backup', ok: true });
      if (req.kind === 'export_backup_zip') return reply({ requestId: id, kind: 'export_backup_zip', ok: true, zipBytes: new Uint8Array(0), fileName: 'cami-backup.zip' });
      if (req.kind === 'import_backup_zip') return reply({ requestId: id, kind: 'import_backup_zip', ok: true, restoredCounts: { carnets: 0, records: 0, links: 0, mediaBlobs: 0 } });
      if (req.kind === 'get_diagnostic_report') return reply({ requestId: id, kind: 'get_diagnostic_report', ok: true, report: { appVersion: req.runtimeInfo?.appVersion ?? APP_VERSION, dbSchemaVersion: 1, platformOs: 'Node', browserEngine: 'Test', storageMode: 'opfs-sahpool', storagePersisted: req.runtimeInfo?.storagePersisted ?? true, quotaUsageBytes: { sqliteBytes: 0, mediaBytes: 0, trashAndOrphanBytes: 0, browserQuotaBytes: 0 }, quickCheckStatus: 'ok', swState: req.runtimeInfo?.swState ?? 'unregistered', syncTransportType: 'none', counts: { carnets: spaces.size, records: records.size, links: links.size, mediaBlobs: 0 }, recentErrors: [] } });
      reply({ requestId: id, ok: false, error: 'Unsupported RPC', code: 'UNSUPPORTED_RPC' });
    },
  };
  return port;
}

export function mountShell(targetDoc?: Document, options?: MountShellOptions): MountShellHandle {
  const doc = targetDoc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!doc) return { unmount(): void {}, ready: Promise.resolve() };
  const win = options?.win ?? (typeof window !== 'undefined' ? window : undefined);
  applyBootVisualCache(doc); ensureIconSpriteMounted(doc);
  const root = doc.getElementById('cami-root') ?? doc.body.appendChild(doc.createElement('div'));
  root.id = 'cami-root'; root.replaceChildren();
  const isNodeHarness = typeof Worker !== 'function' && typeof process !== 'undefined' && Boolean((process as { versions?: { node?: string } }).versions?.node);
  const dataWorkerClient = options?.dataWorkerClient ?? createDataWorkerClient(isNodeHarness ? { workerFactory: createNodeFallbackWorkerPort } : undefined);
  const computeWorkerClient = options?.computeWorkerClient ?? createComputeWorkerClient();
  const progressBus = createProgressBus(), entitlementGate = createEntitlementGate(), userContext = createUserContext();
  const dataDictionary = createDataDictionary(i18n);
  const commandBus = createCommandBus({ dataPort: dataWorkerClient, userContext, entitlementGate });
  const queryBus = createQueryBus({ dataPort: dataWorkerClient, dataDictionary });
  const uiActionBus = createUiActionBus();
  const unsubDataProg = bridgeWorkerProgress(progressBus, (fn) => dataWorkerClient.onProgress(fn));
  const unsubCompProg = bridgeWorkerProgress(progressBus, (fn) => computeWorkerClient.onProgress(fn));
  let unmounted = false, detachShortcut: (() => void) | null = null, detachPinch: (() => void) | null = null;
  let pwaController: PwaAndTabsController | null = null;
  const persistZoomPrefs = async (next: DeviceZoomPrefs): Promise<void> => {
    try {
      const raw = await dataWorkerClient.getDeviceKv<JsonObject>(DEVICE_SETTINGS_KV_KEY);
      const base: JsonObject = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      await dataWorkerClient.setDeviceKv(DEVICE_SETTINGS_KV_KEY, { ...base, zoomPrefs: { ...next } });
    } catch { /* Worker indisponible lors d'un démontage */ }
  };
  const detachZoom = (): void => { detachShortcut?.(); detachShortcut = null; detachPinch?.(); detachPinch = null; };
  const attachViewportZoom = (): void => {
    detachZoom();
    const viewport = root.querySelector('.cami-viewport-main') as HTMLElement | null;
    if (!viewport) return;
    viewport.classList.add('cami-data-zone');
    detachShortcut = attachZoomKeyboardShortcut(doc, () => {
      const next: DeviceZoomPrefs = { ...getActiveZoomPrefs(), dataScalePct: 100, uiScalePct: 100 };
      applyZoomPrefs(next, doc); void persistZoomPrefs(next);
    });
    detachPinch = attachDataPinchZoom({
      target: viewport, getPrefs: getActiveZoomPrefs, doc,
      onChange: (next) => { applyZoomPrefs(next, doc); void persistZoomPrefs(next); },
    }).detach;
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
    getDiagnosticReport: (info) => dataWorkerClient.getDiagnosticReport({
      ...info, appVersion: info?.appVersion ?? APP_VERSION,
      swState: pwaController?.getSwState() ?? info?.swState,
      storagePersisted: pwaController?.getOpfsState().storagePersisted ?? info?.storagePersisted,
    }),
  };
  let renderer: UniversalRendererController | null = null;
  pwaController = createPwaAndTabsController({
    dataWorkerClient, dataDictionary, bannerContainer: root, blockedContainer: root,
    dbName: options?.dbName, appVersion: APP_VERSION, doc, userAgent: options?.userAgent, onReload: options?.onReload,
    opfsProbe: options?.opfsProbe ?? (isNodeHarness ? NODE_READY_OPFS_PROBE : undefined),
    skipSwRegistration: options?.skipSwRegistration ?? isNodeHarness,
    serviceWorker: options?.serviceWorker, isSecureContext: options?.isSecureContext,
    onViewOffer: () => { void renderer?.getBridge()?.openDeviceModal(); },
    onBeforeStandby: () => { detachZoom(); renderer?.unmount(); },
    onDatabaseReady: async () => { if (unmounted || !renderer) return; detachZoom(); await renderer.mount(root); if (!unmounted) attachViewportZoom(); },
    onError: (err) => { crashGuard.recordError('window', err instanceof Error ? err.name : 'PWA_BOOT_ERROR'); },
  });
  renderer = createUniversalRenderer({
    dataPort: rendererDataPort, commandBus, queryBus, uiActionBus, progressBus, userContext, entitlementGate, crashGuard,
    banners: pwaController.banners, appVersion: APP_VERSION, doc, win, isSmallScreen: options?.isSmallScreen,
  });
  const ready = pwaController.start().then(() => undefined);
  return {
    ready, computeWorkerClient, pwaController,
    unmount(): void {
      if (unmounted) return;
      unmounted = true;
      detachZoom(); unsubDataProg(); unsubCompProg(); unsubDataErr(); unsubCompErr();
      crashGuard.dispose(); pwaController?.dispose(); renderer.unmount();
      progressBus.dispose(); computeWorkerClient.dispose(); dataWorkerClient.terminate();
      root.replaceChildren();
    },
  };
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { void mountShell(); }); else void mountShell();
}
