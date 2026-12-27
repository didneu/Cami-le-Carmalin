/**
 * @file src/__tests__/helpers/mockSyncTransport.ts
 * @description Doublure déterministe hors-ligne de `SyncTransportAdapter` (`REGLES_CONCEPTION_DEV.md §6`) :
 *   contrôle optimiste `ETag`/`If-Match`, erreurs injectables `409`/`412`, coupures réseau,
 *   latence contrôlée et vérification stricte `AbortSignal`. Conforme anti-gel `inspect.custom`.
 */

import {
  SyncTransportError,
  checkSyncAbort,
  type SyncTransportAdapter,
  type SyncTransportErrorCode,
  type SyncTransportFileInfo,
  type SyncTransportReadResult,
  type SyncTransportWriteOptions,
  type SyncTransportWriteResult,
} from '../../data-engine/deltaSyncTypes.ts';
import type { DeltaSyncTransportKind } from '../../contracts/workers.ts';

export type MockSyncOpType = 'read' | 'write' | 'list' | 'delete';

export interface MockSyncOperationLogEntry {
  readonly op: MockSyncOpType;
  readonly path: string;
  readonly etag?: string | null;
  readonly byteSize?: number;
  readonly errorCode?: SyncTransportErrorCode;
}

export interface MockSyncFault {
  readonly code: SyncTransportErrorCode;
  readonly status?: number;
  readonly message?: string;
  readonly pathMatch?: string;
  remaining: number;
  readonly onOp?: MockSyncOpType;
}

export interface MockSyncTransportOptions {
  readonly kind?: DeltaSyncTransportKind;
  readonly transportId?: string;
  readonly latencyMs?: number;
  readonly offline?: boolean;
  readonly now?: () => number;
}

interface StoredMockFile {
  bytes: Uint8Array;
  etag: string;
  updatedAtMs: number;
}

function normalizePath(raw: string): string {
  return raw.trim().replace(/\\/g, '/').replace(/^\/+/, '');
}

async function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    checkSyncAbort(signal, 'MockSyncTransport operation aborted.');
    return;
  }
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('MockSyncTransport operation aborted.');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      cleanup();
      const err = new Error('MockSyncTransport operation aborted.');
      err.name = 'AbortError';
      reject(err);
    };
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Implémentation déterministe en mémoire de `SyncTransportAdapter`. */
export class MockSyncTransport implements SyncTransportAdapter {
  readonly kind: DeltaSyncTransportKind;
  readonly transportId: string;

  private readonly files = new Map<string, StoredMockFile>();
  private readonly faults: MockSyncFault[] = [];
  private readonly opLog: MockSyncOperationLogEntry[] = [];
  private readonly nowFn: () => number;
  private latencyMs: number;
  private offline: boolean;
  private etagCounter = 0;

  constructor(options: MockSyncTransportOptions = {}) {
    this.kind = options.kind ?? 'google_drive';
    this.transportId = options.transportId ?? `${this.kind}:mock`;
    this.latencyMs = Math.max(0, Math.trunc(options.latencyMs ?? 0));
    this.offline = options.offline ?? false;
    this.nowFn = options.now ?? (() => 1_766_000_000_000 + this.etagCounter * 100);
  }

  private nextEtag(): string {
    this.etagCounter += 1;
    return `etag-v${this.etagCounter}`;
  }

  setOffline(offline: boolean): void {
    this.offline = offline;
  }

  setLatencyMs(latencyMs: number): void {
    this.latencyMs = Math.max(0, Math.trunc(latencyMs));
  }

  /** Injecte une panne déterministe consommée sur `count` appel(s) concordants. */
  injectFault(opts: {
    readonly code: SyncTransportErrorCode;
    readonly status?: number;
    readonly message?: string;
    readonly pathMatch?: string;
    readonly count?: number;
    readonly onOp?: MockSyncOpType;
  }): void {
    this.faults.push({
      code: opts.code,
      status: opts.status,
      message: opts.message,
      pathMatch: opts.pathMatch ? normalizePath(opts.pathMatch) : undefined,
      remaining: Math.max(1, Math.trunc(opts.count ?? 1)),
      onOp: opts.onOp,
    });
  }

  clearFaults(): void {
    this.faults.length = 0;
  }

  seedFile(path: string, content: Uint8Array | string, explicitEtag?: string): string {
    const key = normalizePath(path);
    const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content.slice();
    const etag = explicitEtag ?? this.nextEtag();
    this.files.set(key, { bytes, etag, updatedAtMs: this.nowFn() });
    return etag;
  }

  corruptFile(path: string, mutator?: (bytes: Uint8Array) => Uint8Array): void {
    const key = normalizePath(path);
    const existing = this.files.get(key);
    if (!existing) throw new Error(`MockSyncTransport.corruptFile: missing "${key}"`);
    const next = mutator ? mutator(existing.bytes.slice()) : existing.bytes.slice();
    if (!mutator && next.byteLength > 0) next[next.byteLength - 1] ^= 0xff;
    this.files.set(key, { bytes: next, etag: this.nextEtag(), updatedAtMs: this.nowFn() });
  }

  readRawBytes(path: string): Uint8Array | null {
    const entry = this.files.get(normalizePath(path));
    return entry ? entry.bytes.slice() : null;
  }

  getEtag(path: string): string | null {
    return this.files.get(normalizePath(path))?.etag ?? null;
  }

  getFilePaths(): string[] {
    return Array.from(this.files.keys()).sort();
  }

  getOperationLog(): readonly MockSyncOperationLogEntry[] {
    return [...this.opLog];
  }

  clearOperationLog(): void {
    this.opLog.length = 0;
  }

  private consumeFault(op: MockSyncOpType, path: string): SyncTransportError | null {
    if (this.offline) {
      return new SyncTransportError('NETWORK_ERROR', `MockSyncTransport offline during ${op} "${path}".`, 0);
    }
    for (let i = 0; i < this.faults.length; i += 1) {
      const f = this.faults[i];
      if (f.remaining <= 0) continue;
      if (f.onOp && f.onOp !== op) continue;
      if (f.pathMatch && f.pathMatch !== path && !path.startsWith(f.pathMatch)) continue;
      f.remaining -= 1;
      const status =
        f.status ??
        (f.code === 'PRECONDITION_FAILED' ? 412 : f.code === 'CONFLICT' ? 409 : undefined);
      return new SyncTransportError(
        f.code,
        f.message ?? `Injected ${f.code} (${status ?? 'n/a'}) on ${op} "${path}".`,
        status
      );
    }
    return null;
  }

  async readFile(path: string, signal?: AbortSignal): Promise<SyncTransportReadResult | null> {
    const key = normalizePath(path);
    await waitWithAbort(this.latencyMs, signal);
    const fault = this.consumeFault('read', key);
    if (fault) {
      this.opLog.push({ op: 'read', path: key, errorCode: fault.code });
      throw fault;
    }
    const entry = this.files.get(key);
    this.opLog.push({
      op: 'read',
      path: key,
      etag: entry?.etag ?? null,
      byteSize: entry?.bytes.byteLength ?? 0,
    });
    return entry ? { bytes: entry.bytes.slice(), etag: entry.etag } : null;
  }

  async writeFile(
    path: string,
    bytes: Uint8Array,
    options?: SyncTransportWriteOptions
  ): Promise<SyncTransportWriteResult> {
    const key = normalizePath(path);
    await waitWithAbort(this.latencyMs, options?.signal);
    const fault = this.consumeFault('write', key);
    if (fault) {
      this.opLog.push({ op: 'write', path: key, errorCode: fault.code });
      throw fault;
    }
    const current = this.files.get(key);
    if (options?.ifMatchEtag) {
      if (!current || current.etag !== options.ifMatchEtag) {
        this.opLog.push({
          op: 'write',
          path: key,
          etag: options.ifMatchEtag,
          errorCode: 'PRECONDITION_FAILED',
        });
        throw new SyncTransportError(
          'PRECONDITION_FAILED',
          `ETag mismatch on "${key}": expected "${options.ifMatchEtag}", actual "${current?.etag ?? 'none'}".`,
          412
        );
      }
    }
    const nextEtag = this.nextEtag();
    const copy = bytes.slice();
    this.files.set(key, { bytes: copy, etag: nextEtag, updatedAtMs: this.nowFn() });
    this.opLog.push({ op: 'write', path: key, etag: nextEtag, byteSize: copy.byteLength });
    return { etag: nextEtag, byteSize: copy.byteLength };
  }

  async listFiles(prefix: string, signal?: AbortSignal): Promise<readonly SyncTransportFileInfo[]> {
    const cleanPrefix = normalizePath(prefix);
    await waitWithAbort(this.latencyMs, signal);
    const fault = this.consumeFault('list', cleanPrefix);
    if (fault) {
      this.opLog.push({ op: 'list', path: cleanPrefix, errorCode: fault.code });
      throw fault;
    }
    const out: SyncTransportFileInfo[] = [];
    for (const [key, entry] of this.files.entries()) {
      if (!cleanPrefix || key === cleanPrefix || key.startsWith(cleanPrefix)) {
        out.push({
          path: key,
          byteSize: entry.bytes.byteLength,
          etag: entry.etag,
          updatedAtMs: entry.updatedAtMs,
        });
      }
    }
    this.opLog.push({ op: 'list', path: cleanPrefix });
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }

  async deleteFile(path: string, signal?: AbortSignal): Promise<void> {
    const key = normalizePath(path);
    await waitWithAbort(this.latencyMs, signal);
    const fault = this.consumeFault('delete', key);
    if (fault) {
      this.opLog.push({ op: 'delete', path: key, errorCode: fault.code });
      throw fault;
    }
    this.files.delete(key);
    this.opLog.push({ op: 'delete', path: key });
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `MockSyncTransport(id=${this.transportId}, files=${this.files.size}, offline=${this.offline})`;
  }
}
