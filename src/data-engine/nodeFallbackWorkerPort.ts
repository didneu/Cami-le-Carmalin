/**
 * @file src/data-engine/nodeFallbackWorkerPort.ts
 * @description Port de repli en mémoire pour le harnais Node sans Web Worker natif
 *   (utilisé exclusivement par `src/appEntry.ts` lorsque `typeof Worker !== 'function'`).
 *   Aligné sur `onlyTrashed`, `excludeStatuses`, `hasReminders` et
 *   `get_record_by_recurrence_origin_key`.
 */

import type { JsonValue } from '../contracts/core.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest, DataWorkerResponse } from '../contracts/workers.ts';
import type { WorkerPortLike } from './dataWorkerClient.ts';
import type { OpfsEnvironmentProbe } from './opfsGuards.ts';

export const NODE_READY_OPFS_PROBE: OpfsEnvironmentProbe = {
  isSecureContext: true,
  storage: {
    getDirectory: async () => ({
      getDirectoryHandle: async () => ({
        getDirectoryHandle: async () => ({} as never),
        getFileHandle: async () => ({}),
        removeEntry: async () => {},
      }),
      getFileHandle: async () => ({}),
    }),
  },
};

export function createNodeFallbackWorkerPort(appVersion: string): WorkerPortLike {
  const spaces = new Map<string, CanonicalSpace>();
  const records = new Map<string, CanonicalRecord>();
  const links = new Map<string, CanonicalLink>();
  const kv = new Map<string, JsonValue>();
  let seq = 0;
  let closed = false;
  const hlc = () =>
    `${Date.now().toString(16).padStart(12, '0')}-${(++seq).toString(16).padStart(4, '0')}-node0000`;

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
      const id = req.requestId;
      const reply = (res: DataWorkerResponse) => {
        queueMicrotask(() => {
          if (!closed) port.onmessage?.({ data: res });
        });
      };

      if (req.kind === 'init') {
        return reply({
          requestId: id,
          kind: 'init',
          ok: true,
          schemaVersion: 1,
          quickCheckStatus: 'ok',
        });
      }
      if (req.kind === 'quick_check') {
        return reply({ requestId: id, kind: 'quick_check', ok: true, status: 'ok' });
      }
      if (req.kind === 'get_space') {
        const s = spaces.get(req.spaceId) ?? null;
        const visible = s && (!s.deletedAt || req.includeDeleted) ? structuredClone(s) : null;
        return reply({ requestId: id, kind: 'get_space', ok: true, space: visible });
      }
      if (req.kind === 'list_spaces') {
        const filtered = Array.from(spaces.values()).filter(
          (s) => (!req.spaceKind || s.kind === req.spaceKind) && (req.includeDeleted || !s.deletedAt)
        );
        return reply({
          requestId: id,
          kind: 'list_spaces',
          ok: true,
          spaces: structuredClone(filtered),
        });
      }
      if (req.kind === 'upsert_space') {
        const h = hlc();
        spaces.set(req.space.id, structuredClone({ ...req.space, hlcUpdated: h }));
        return reply({
          requestId: id,
          kind: 'upsert_space',
          ok: true,
          spaceId: req.space.id,
          hlc: h,
        });
      }
      if (req.kind === 'get_record') {
        const r = records.get(req.recordId) ?? null;
        const visible = r && (!r.deletedAt || req.includeDeleted) ? structuredClone(r) : null;
        return reply({ requestId: id, kind: 'get_record', ok: true, record: visible });
      }
      if (req.kind === 'get_record_by_recurrence_origin_key') {
        const found =
          Array.from(records.values()).find(
            (r) =>
              r.ownerCarnetId === req.ownerCarnetId &&
              r.recurrenceOriginKey === req.originKey &&
              (req.includeDeleted || !r.deletedAt)
          ) ?? null;
        return reply({
          requestId: id,
          kind: 'get_record_by_recurrence_origin_key',
          ok: true,
          record: found ? structuredClone(found) : null,
        });
      }
      if (req.kind === 'upsert_record') {
        const h = hlc();
        records.set(req.record.id, structuredClone({ ...req.record, hlcUpdated: h }));
        return reply({
          requestId: id,
          kind: 'upsert_record',
          ok: true,
          recordId: req.record.id,
          hlc: h,
        });
      }
      if (req.kind === 'query_records') {
        const q = req.query;
        const items = Array.from(records.values()).filter((r) => {
          if (r.ownerCarnetId !== q.ownerCarnetId || r.deletedAt) return false;
          const isTrashed = r.trashedAtMs !== null || r.statusCode === 'supprime';
          if (q.onlyTrashed === true) {
            if (!isTrashed) return false;
          } else if (!q.includeTrashed && isTrashed) {
            return false;
          }
          if (q.excludeStatuses?.includes(r.statusCode)) return false;
          if (q.hasReminders === true && r.reminders.length === 0) return false;
          return true;
        });
        const off = q.offset ?? 0;
        const lim = q.limit ?? 50;
        const hasMore = off + lim < items.length;
        return reply({
          requestId: id,
          kind: 'query_records',
          ok: true,
          page: {
            items: structuredClone(items.slice(off, off + lim)),
            totalCount: items.length,
            hasMore,
            nextOffset: hasMore ? off + lim : null,
          },
        });
      }
      if (req.kind === 'query_links') {
        const out = Array.from(links.values()).filter(
          (l) =>
            (l.sourceId === req.recordId || l.targetId === req.recordId) &&
            (req.includeDeleted || !l.deletedAt)
        );
        const incomingCount = out.filter((l) => l.targetId === req.recordId).length;
        return reply({
          requestId: id,
          kind: 'query_links',
          ok: true,
          links: structuredClone(out),
          incomingCount,
        });
      }
      if (req.kind === 'upsert_link') {
        const h = hlc();
        links.set(req.link.id, structuredClone({ ...req.link, hlcUpdated: h }));
        return reply({
          requestId: id,
          kind: 'upsert_link',
          ok: true,
          linkId: req.link.id,
          hlc: h,
        });
      }
      if (req.kind === 'delete_tombstone') {
        const h = hlc();
        const m =
          req.entityTable === 'spaces' ? spaces : req.entityTable === 'links' ? links : records;
        const cur = m.get(req.entityId);
        if (cur) m.set(req.entityId, { ...cur, deletedAt: h, hlcUpdated: h } as never);
        return reply({ requestId: id, kind: 'delete_tombstone', ok: true, entityId: req.entityId });
      }
      if (req.kind === 'delete_carnet_zero_trace') {
        spaces.delete(req.carnetId);
        return reply({
          requestId: id,
          kind: 'delete_carnet_zero_trace',
          ok: true,
          carnetId: req.carnetId,
          deletedRecordsCount: 0,
          deletedLinksCount: 0,
        });
      }
      if (req.kind === 'purge_brique_facet') {
        return reply({ requestId: id, kind: 'purge_brique_facet', ok: true, purgedCount: 0 });
      }
      if (req.kind === 'get_device_kv') {
        const val = kv.has(req.key) ? structuredClone(kv.get(req.key)) : undefined;
        return reply({ requestId: id, kind: 'get_device_kv', ok: true, value: val });
      }
      if (req.kind === 'set_device_kv') {
        kv.set(req.key, structuredClone(req.value));
        return reply({ requestId: id, kind: 'set_device_kv', ok: true });
      }
      if (req.kind === 'sync_dictionary_labels' || req.kind === 'shutdown_for_handoff') {
        return reply({ requestId: id, kind: req.kind, ok: true });
      }
      if (req.kind === 'restore_pre_migration_backup') {
        return reply({ requestId: id, kind: 'restore_pre_migration_backup', ok: true });
      }
      if (req.kind === 'export_backup_zip') {
        return reply({
          requestId: id,
          kind: 'export_backup_zip',
          ok: true,
          zipBytes: new Uint8Array(0),
          fileName: 'cami-backup.zip',
        });
      }
      if (req.kind === 'import_backup_zip') {
        return reply({
          requestId: id,
          kind: 'import_backup_zip',
          ok: true,
          restoredCounts: { carnets: 0, records: 0, links: 0, mediaBlobs: 0 },
        });
      }
      if (req.kind === 'get_diagnostic_report') {
        return reply({
          requestId: id,
          kind: 'get_diagnostic_report',
          ok: true,
          report: {
            appVersion: req.runtimeInfo?.appVersion ?? appVersion,
            dbSchemaVersion: 1,
            platformOs: 'Node',
            browserEngine: 'Test',
            storageMode: 'opfs-sahpool',
            storagePersisted: req.runtimeInfo?.storagePersisted ?? true,
            quotaUsageBytes: {
              sqliteBytes: 0,
              mediaBytes: 0,
              trashAndOrphanBytes: 0,
              browserQuotaBytes: 0,
            },
            quickCheckStatus: 'ok',
            swState: req.runtimeInfo?.swState ?? 'unregistered',
            syncTransportType: 'none',
            counts: { carnets: spaces.size, records: records.size, links: links.size, mediaBlobs: 0 },
            recentErrors: [],
          },
        });
      }
      reply({ requestId: id, ok: false, error: 'Unsupported RPC', code: 'UNSUPPORTED_RPC' });
    },
  };
  return port;
}
