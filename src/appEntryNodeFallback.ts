/**
 * @file src/appEntryNodeFallback.ts
 * @description Repli `WorkerPortLike` en mémoire hors navigateur (Node/harnais de tests).
 *   Chargé dynamiquement par `src/appEntry.ts` uniquement quand `typeof Worker === 'undefined'`.
 */

import type { JsonValue } from './contracts/core.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace } from './contracts/store.ts';
import type { DataWorkerRequest, DataWorkerResponse } from './contracts/workers.ts';
import type { WorkerPortLike } from './data-engine/dataWorkerClient.ts';

export function createNodeFallbackWorkerPort(appVersion = '2.0.0.0'): WorkerPortLike {
  const spaces = new Map<string, CanonicalSpace>();
  const records = new Map<string, CanonicalRecord>();
  const links = new Map<string, CanonicalLink>();
  const kv = new Map<string, JsonValue>();
  let seq = 0;
  let closed = false;

  const hlc = (): string =>
    `${Date.now().toString(16).padStart(12, '0')}-${(++seq).toString(16).padStart(4, '0')}-node0000`;

  const alive = <T extends { readonly deletedAt: string | null }>(
    v: T | undefined,
    inc?: boolean
  ): T | null => (v && (!v.deletedAt || inc) ? structuredClone(v) : null);

  const put = <T extends { readonly id: string }>(m: Map<string, T>, item: T): string => {
    const h = hlc();
    m.set(item.id, structuredClone({ ...item, hlcUpdated: h }));
    return h;
  };

  const port: WorkerPortLike = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    terminate() {
      closed = true;
      port.onmessage = null;
    },
    postMessage(raw) {
      if (closed) return;
      const req = raw as DataWorkerRequest;
      const send = (res: DataWorkerResponse): void => {
        queueMicrotask(() => {
          if (!closed) {
            port.onmessage?.({ data: res });
          }
        });
      };
      const ok = (extra: Record<string, unknown> = {}): void => {
        send({ requestId: req.requestId, kind: req.kind, ok: true, ...extra } as DataWorkerResponse);
      };

      switch (req.kind) {
        case 'init':
          return ok({ schemaVersion: 1, quickCheckStatus: 'ok' });
        case 'quick_check':
          return ok({ status: 'ok' });
        case 'get_space':
          return ok({ space: alive(spaces.get(req.spaceId), req.includeDeleted) });
        case 'list_spaces':
          return ok({
            spaces: structuredClone(
              [...spaces.values()].filter(
                (s) => (!req.spaceKind || s.kind === req.spaceKind) && (req.includeDeleted || !s.deletedAt)
              )
            ),
          });
        case 'upsert_space':
          return ok({ spaceId: req.space.id, hlc: put(spaces, req.space) });
        case 'get_record':
          return ok({ record: alive(records.get(req.recordId), req.includeDeleted) });
        case 'get_record_by_recurrence_origin_key': {
          const hit = [...records.values()].find(
            (r) =>
              r.ownerCarnetId === req.ownerCarnetId &&
              r.recurrenceOriginKey === req.originKey &&
              (req.includeDeleted || !r.deletedAt)
          );
          return ok({ record: hit ? structuredClone(hit) : null });
        }
        case 'upsert_record':
          return ok({ recordId: req.record.id, hlc: put(records, req.record) });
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
          return ok({
            page: {
              items: structuredClone(items.slice(off, off + lim)),
              totalCount: items.length,
              hasMore,
              nextOffset: hasMore ? off + lim : null,
            },
          });
        }
        case 'query_links': {
          const out = [...links.values()].filter(
            (l) =>
              (l.sourceId === req.recordId || l.targetId === req.recordId) &&
              (req.includeDeleted || !l.deletedAt)
          );
          return ok({
            links: structuredClone(out),
            incomingCount: out.filter((l) => l.targetId === req.recordId).length,
          });
        }
        case 'upsert_link':
          return ok({ linkId: req.link.id, hlc: put(links, req.link) });
        case 'delete_tombstone': {
          const m = req.entityTable === 'spaces' ? spaces : req.entityTable === 'links' ? links : records;
          const cur = m.get(req.entityId);
          if (cur) {
            m.set(req.entityId, { ...cur, deletedAt: hlc(), hlcUpdated: hlc() } as never);
          }
          return ok({ entityId: req.entityId });
        }
        case 'delete_carnet_zero_trace':
          spaces.delete(req.carnetId);
          return ok({ carnetId: req.carnetId, deletedRecordsCount: 0, deletedLinksCount: 0 });
        case 'purge_brique_facet':
          return ok({ purgedCount: 0 });
        case 'get_device_kv':
          return ok({ value: kv.has(req.key) ? structuredClone(kv.get(req.key)) : undefined });
        case 'set_device_kv':
          kv.set(req.key, structuredClone(req.value));
          return ok();
        case 'sync_dictionary_labels':
        case 'shutdown_for_handoff':
        case 'restore_pre_migration_backup':
          return ok();
        case 'export_backup_zip':
          return ok({ zipBytes: new Uint8Array(0), fileName: 'cami-backup.zip' });
        case 'inspect_backup_zip':
          return ok({
            report: {
              valid: true,
              formatVersion: 2,
              appVersion: '2.0.0.0',
              dbSchemaVersion: 2,
              createdAtIso: new Date().toISOString(),
              sha256Data: '0'.repeat(64),
              counts: {
                spaces: spaces.size,
                carnets: 0,
                activeRecords: records.size,
                deletedRecords: 0,
                trashedRecords: 0,
                links: links.size,
                mediaBlobs: 0,
                vaultCarnets: 0,
                vaultRecords: 0,
              },
              hasHumanCsv: true,
              hasDictionaryCsv: true,
              hasDevicePreferences: true,
              mediaBinariesCount: 0,
            },
          });
        case 'import_backup_zip':
          return ok({ restoredCounts: { carnets: 0, records: 0, links: 0, mediaBlobs: 0 } });
        case 'sync_pull_pending_ops':
          return ok({ ops: [], hasMore: false, deviceId: 'node-fallback-device' });
        case 'sync_mark_ops_pushed':
          return ok({ markedCount: 0 });
        case 'sync_apply_remote_ops':
          return ok({
            result: {
              appliedCount: 0,
              longTextConflictRecordIds: [],
              deferredVaultCount: 0,
              latestHlc: null,
            },
          });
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
        case 'sync_import_pack':
          return ok({
            snapshotHlc: hlc(),
            tombstoneHorizonHlc: hlc(),
            replayedLocalOpsCount: 0,
            rebuiltFtsCount: 0,
          });
        case 'sync_get_state':
          return ok({
            deviceId: 'node-fallback-device',
            pendingOpsCount: 0,
            latestLocalHlc: null,
            lastSyncHlc: null,
            lastCompactedAtMs: null,
            cursors: {},
          });
        case 'get_diagnostic_report':
          return ok({
            report: {
              appVersion: req.runtimeInfo?.appVersion ?? appVersion,
              dbSchemaVersion: 1,
              platformOs: 'Node',
              browserEngine: 'Test',
              storageMode: 'opfs-sahpool',
              storagePersisted: req.runtimeInfo?.storagePersisted ?? true,
              quotaUsageBytes: { sqliteBytes: 0, mediaBytes: 0, trashAndOrphanBytes: 0, browserQuotaBytes: 0 },
              quickCheckStatus: 'ok',
              swState: req.runtimeInfo?.swState ?? 'unregistered',
              syncTransportType: 'none',
              counts: { carnets: spaces.size, records: records.size, links: links.size, mediaBlobs: 0 },
              recentErrors: [],
            },
          });
        default:
          return send({ requestId: req.requestId, ok: false, error: 'Unsupported RPC', code: 'UNSUPPORTED_RPC' });
      }
    },
  };

  return port;
}
