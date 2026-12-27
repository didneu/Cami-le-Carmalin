/**
 * @file src/__tests__/helpers/mockSafFs.ts
 * @description Système de fichiers virtuel SAF/FSA déterministe hors-ligne
 *   (`REGLES_CONCEPTION_DEV.md §5.1` & `§6`, anti-gel `nodejs.util.inspect.custom`).
 */

import {
  createInMemorySafHandleStore,
  type SafDirectoryEntryLike,
  type SafDirectoryHandleLike,
  type SafFileHandleLike,
  type SafFileLike,
  type SafHostAdapter,
  type SafIdbHandleStore,
  type SafPermissionMode,
  type SafPermissionState,
  type SafSaveFilePickerOptions,
  type SafWritableFileStreamLike,
} from '../../data-engine/safLocalHelpers.ts';

export type SafWriteModeAttempt = 'keepExisting_false' | 'siloed' | 'default';

export function createSafDomError(name: string, message: string, code?: string): Error {
  const err = new Error(message) as Error & { code?: string };
  err.name = name;
  if (code) err.code = code;
  return err;
}

export function createSafWriteBlockedError(message = 'SAF write blocked (FLAG_SUPPORTS_WRITE=0)'): Error {
  return createSafDomError('NoModificationAllowedError', message, 'FSA_WRITE_NOT_SUPPORTED');
}

interface MockFileNode {
  kind: 'file';
  name: string;
  bytes: Uint8Array;
  lastModified: number;
  writeBlocked: boolean;
  pipeReadOnly: boolean;
  writableRejectStep: number;
  transientLockFailuresLeft: number;
  readonly writeAttempts: SafWriteModeAttempt[];
}

interface MockDirNode {
  kind: 'directory';
  name: string;
  readonly children: Map<string, MockFileNode | MockDirNode>;
  blockCreateFile: boolean;
  omitRemoveEntry: boolean;
}

export interface MockSafFsConfig {
  readonly rootName?: string;
  readonly now?: () => number;
  readonly permissionState?: SafPermissionState;
  readonly grantPermissionOnRequest?: boolean;
  readonly rootOmitRemoveEntry?: boolean;
  readonly rootBlockCreateFile?: boolean;
  readonly blockedSubdirs?: readonly string[];
}

export interface MockSafSeedOptions {
  readonly writeBlocked?: boolean;
  readonly pipeReadOnly?: boolean;
  readonly writableRejectStep?: number;
  readonly transientLockFailures?: number;
}

function toBytes(data: Uint8Array | ArrayBuffer | string): Uint8Array {
  if (typeof data === 'string') return new TextEncoder().encode(data);
  if (data instanceof Uint8Array) return data.slice();
  return new Uint8Array(data.slice(0));
}

function normRel(raw: string): string {
  return raw.trim().replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
}

/** Installe un `FileReader` minimal déterministe pour les flux pipe `content://` sous Node.js. */
export function installMockFileReader(): {
  readonly readAsArrayBufferCount: () => number;
  readonly readAsTextCount: () => number;
  readonly restore: () => void;
} {
  const host = globalThis as { FileReader?: unknown };
  const prev = host.FileReader;
  let bufCount = 0;
  let txtCount = 0;

  class MockFileReader {
    result: ArrayBuffer | string | null = null;
    error: Error | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    readAsArrayBuffer(blob: { __mockSafBytes?: Uint8Array }): void {
      bufCount += 1;
      queueMicrotask(() => {
        if (blob?.__mockSafBytes instanceof Uint8Array) {
          this.result = blob.__mockSafBytes.slice().buffer;
          this.onload?.();
        } else {
          this.error = new Error('MockFileReader: missing __mockSafBytes');
          this.onerror?.();
        }
      });
    }

    readAsText(blob: { __mockSafBytes?: Uint8Array }): void {
      txtCount += 1;
      queueMicrotask(() => {
        if (blob?.__mockSafBytes instanceof Uint8Array) {
          this.result = new TextDecoder('utf-8').decode(blob.__mockSafBytes);
          this.onload?.();
        } else {
          this.error = new Error('MockFileReader: missing __mockSafBytes');
          this.onerror?.();
        }
      });
    }

    [Symbol.for('nodejs.util.inspect.custom')](): string {
      return `MockFileReader(buf=${bufCount}, txt=${txtCount})`;
    }
  }

  host.FileReader = MockFileReader;
  return {
    readAsArrayBufferCount: () => bufCount,
    readAsTextCount: () => txtCount,
    restore: () => {
      if (prev === undefined) delete host.FileReader;
      else host.FileReader = prev;
    },
  };
}

export interface MockSafIdbStore extends SafIdbHandleStore {
  listFileKeys(): Promise<string[]>;
  [key: symbol]: unknown;
}

/** Store mémoire `writable_file_v1:*` réutilisant `createInMemorySafHandleStore` (anti-gel). */
export function createMockSafIdbStore(): MockSafIdbStore {
  const base = createInMemorySafHandleStore();
  return {
    ...base,
    async listFileKeys(): Promise<string[]> {
      const items = await base.listFsaFileHandlesByPrefix('');
      return items.map((entry) => entry.key).sort();
    },
    [Symbol.for('nodejs.util.inspect.custom')](): string {
      return 'MockSafIdbStore';
    },
  };
}

/** Système de fichiers virtuel SAF injectable couvrant les 6 familles Android SAF. */
export class MockSafFs {
  private readonly rootNode: MockDirNode;
  private readonly nowFn: () => number;
  private clockSeq = 0;
  private permissionState: SafPermissionState;
  private grantPermissionOnRequest: boolean;
  private userActivationActive = false;
  private readonly blockedSubdirs: Set<string>;
  readonly idbStore = createMockSafIdbStore();
  readonly savePickerCalls: SafSaveFilePickerOptions[] = [];
  readonly permissionRequests: SafPermissionMode[] = [];
  readonly pickedSaveNodes = new Map<string, MockFileNode>();

  constructor(config: MockSafFsConfig = {}) {
    this.nowFn = config.now ?? (() => 1_766_000_000_000 + this.clockSeq * 10);
    this.permissionState = config.permissionState ?? 'granted';
    this.grantPermissionOnRequest = config.grantPermissionOnRequest ?? true;
    this.blockedSubdirs = new Set((config.blockedSubdirs ?? []).map((s) => normRel(s)));
    this.rootNode = {
      kind: 'directory',
      name: config.rootName ?? 'Cami-Mock-SAF',
      children: new Map(),
      blockCreateFile: config.rootBlockCreateFile ?? false,
      omitRemoveEntry: config.rootOmitRemoveEntry ?? false,
    };
  }

  private nextTs(): number {
    this.clockSeq += 1;
    return this.nowFn();
  }

  setPermissionState(state: SafPermissionState, grantOnRequest?: boolean): void {
    this.permissionState = state;
    if (grantOnRequest !== undefined) this.grantPermissionOnRequest = grantOnRequest;
  }

  setUserActivation(active: boolean): void {
    this.userActivationActive = active;
  }

  getRootHandle(): SafDirectoryHandleLike {
    return this.wrapDir(this.rootNode, '');
  }

  createHostAdapter(): SafHostAdapter {
    return {
      isUserActivationActive: () => this.userActivationActive,
      now: () => this.nowFn(),
      showDirectoryPicker: async () => this.getRootHandle(),
      showSaveFilePicker: async (opts) => {
        if (opts) this.savePickerCalls.push(opts);
        const name = opts?.suggestedName ?? `picked_${this.savePickerCalls.length}.dat`;
        const node = this.makeFile(name, new Uint8Array(0));
        this.pickedSaveNodes.set(name, node);
        return this.wrapFile(node);
      },
    };
  }

  createExternalFileHandle(name: string, bytes: Uint8Array | string, opts?: MockSafSeedOptions): SafFileHandleLike {
    const node = this.makeFile(name, toBytes(bytes), opts);
    this.pickedSaveNodes.set(name, node);
    return this.wrapFile(node);
  }

  seedFile(relativePath: string, data: Uint8Array | string, opts?: MockSafSeedOptions): void {
    const parts = normRel(relativePath).split('/');
    const filename = parts.pop()!;
    let dir = this.rootNode;
    for (const seg of parts) {
      let next = dir.children.get(seg);
      if (!next || next.kind !== 'directory') {
        next = { kind: 'directory', name: seg, children: new Map(), blockCreateFile: false, omitRemoveEntry: false };
        dir.children.set(seg, next);
      }
      dir = next;
    }
    dir.children.set(filename, this.makeFile(filename, toBytes(data), opts));
  }

  readRawFile(relativePath: string): Uint8Array | null {
    const node = this.findFile(relativePath);
    return node ? node.bytes.slice() : null;
  }

  hasEntry(relativePath: string): boolean {
    let cur: MockDirNode | MockFileNode | undefined = this.rootNode;
    for (const seg of normRel(relativePath).split('/')) {
      if (!cur || cur.kind !== 'directory') return false;
      cur = cur.children.get(seg);
    }
    return cur !== undefined;
  }

  getWriteAttempts(relativePath: string): readonly SafWriteModeAttempt[] {
    const node = this.findFile(relativePath);
    return node ? [...node.writeAttempts] : [];
  }

  listAllPaths(): string[] {
    const out: string[] = [];
    const walk = (dir: MockDirNode, prefix: string): void => {
      for (const [name, child] of dir.children.entries()) {
        const rel = prefix ? `${prefix}/${name}` : name;
        if (child.kind === 'file') out.push(rel);
        else walk(child, rel);
      }
    };
    walk(this.rootNode, '');
    return out.sort();
  }

  private makeFile(name: string, bytes: Uint8Array, opts?: MockSafSeedOptions): MockFileNode {
    return {
      kind: 'file',
      name,
      bytes,
      lastModified: this.nextTs(),
      writeBlocked: opts?.writeBlocked ?? false,
      pipeReadOnly: opts?.pipeReadOnly ?? false,
      writableRejectStep: opts?.writableRejectStep ?? 0,
      transientLockFailuresLeft: opts?.transientLockFailures ?? 0,
      writeAttempts: [],
    };
  }

  private findFile(relativePath: string): MockFileNode | null {
    const parts = normRel(relativePath).split('/');
    const filename = parts.pop();
    if (!filename) return null;
    let dir: MockDirNode = this.rootNode;
    for (const seg of parts) {
      const next = dir.children.get(seg);
      if (!next || next.kind !== 'directory') return null;
      dir = next;
    }
    const target = dir.children.get(filename);
    return target && target.kind === 'file' ? target : null;
  }

  private wrapFile(node: MockFileNode): SafFileHandleLike {
    const nextTs = () => this.nextTs();
    return {
      kind: 'file',
      name: node.name,
      async getFile(): Promise<SafFileLike> {
        const snap = node.bytes.slice();
        const file: SafFileLike & { __mockSafBytes: Uint8Array } = {
          name: node.name,
          size: snap.byteLength,
          lastModified: node.lastModified,
          __mockSafBytes: snap,
          async arrayBuffer(): Promise<ArrayBuffer> {
            if (node.pipeReadOnly) {
              throw createSafDomError('NotReadableError', `Pipe content:// arrayBuffer blocked: ${node.name}`);
            }
            return snap.slice().buffer;
          },
          async text(): Promise<string> {
            if (node.pipeReadOnly) {
              throw createSafDomError('NotReadableError', `Pipe content:// text blocked: ${node.name}`);
            }
            return new TextDecoder('utf-8').decode(snap);
          },
        };
        return file;
      },
      async createWritable(options): Promise<SafWritableFileStreamLike> {
        const attempt: SafWriteModeAttempt =
          options === undefined ? 'default' : options.mode === 'siloed' ? 'siloed' : 'keepExisting_false';
        node.writeAttempts.push(attempt);

        if (node.transientLockFailuresLeft > 0) {
          node.transientLockFailuresLeft -= 1;
          throw createSafDomError('InvalidStateError', `File locked temporarily: ${node.name}`);
        }
        if (node.writeBlocked) {
          throw createSafWriteBlockedError(`Entry "${node.name}" lacks FLAG_SUPPORTS_WRITE.`);
        }
        if (attempt === 'keepExisting_false' && node.writableRejectStep >= 1) {
          throw createSafDomError('TypeError', 'keepExistingData rejected');
        }
        if (attempt === 'siloed' && node.writableRejectStep >= 2) {
          throw createSafDomError('NotSupportedError', 'siloed mode unsupported');
        }
        if (attempt === 'default' && node.writableRejectStep >= 3) {
          throw createSafWriteBlockedError(`All createWritable modes failed for "${node.name}".`);
        }

        const chunks: Uint8Array[] = [];
        let aborted = false;
        return {
          async write(data) {
            chunks.push(toBytes(data));
          },
          async abort() {
            aborted = true;
            chunks.length = 0;
          },
          async close() {
            if (aborted) return;
            const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
            const merged = new Uint8Array(total);
            let offset = 0;
            for (const c of chunks) {
              merged.set(c, offset);
              offset += c.byteLength;
            }
            node.bytes = merged;
            node.lastModified = nextTs();
          },
        };
      },
    };
  }

  private wrapDir(dirNode: MockDirNode, relPrefix: string): SafDirectoryHandleLike {
    const fs = this;
    const handle: SafDirectoryHandleLike = {
      kind: 'directory',
      name: dirNode.name,
      async getFileHandle(name, options): Promise<SafFileHandleLike> {
        const existing = dirNode.children.get(name);
        if (existing) {
          if (existing.kind !== 'file') throw createSafDomError('TypeMismatchError', `Expected file: ${name}`);
          return fs.wrapFile(existing);
        }
        if (!options?.create) throw createSafDomError('NotFoundError', `Not found: ${name}`, 'NOT_FOUND');
        if (dirNode.blockCreateFile || (relPrefix && fs.blockedSubdirs.has(relPrefix))) {
          throw createSafWriteBlockedError(`Directory "${dirNode.name}" blocks create: true for "${name}".`);
        }
        const created = fs.makeFile(name, new Uint8Array(0));
        dirNode.children.set(name, created);
        return fs.wrapFile(created);
      },
      async getDirectoryHandle(name, options): Promise<SafDirectoryHandleLike> {
        const childRel = relPrefix ? `${relPrefix}/${name}` : name;
        if (options?.create && fs.blockedSubdirs.has(childRel)) {
          throw createSafWriteBlockedError(`Subdirectory "${childRel}" blocked by Android SAF.`);
        }
        const existing = dirNode.children.get(name);
        if (existing) {
          if (existing.kind !== 'directory') throw createSafDomError('TypeMismatchError', `Expected dir: ${name}`);
          return fs.wrapDir(existing, childRel);
        }
        if (!options?.create) throw createSafDomError('NotFoundError', `Not found: ${childRel}`, 'NOT_FOUND');
        const created: MockDirNode = {
          kind: 'directory',
          name,
          children: new Map(),
          blockCreateFile: false,
          omitRemoveEntry: false,
        };
        dirNode.children.set(name, created);
        return fs.wrapDir(created, childRel);
      },
      entries(): AsyncIterable<[string, SafDirectoryEntryLike]> {
        return {
          async *[Symbol.asyncIterator]() {
            for (const [name, child] of Array.from(dirNode.children.entries())) {
              if (child.kind === 'file') yield [name, fs.wrapFile(child)];
              else yield [name, fs.wrapDir(child, relPrefix ? `${relPrefix}/${name}` : name)];
            }
          },
        };
      },
      async queryPermission(): Promise<SafPermissionState> {
        return fs.permissionState;
      },
      async requestPermission(opts): Promise<SafPermissionState> {
        fs.permissionRequests.push(opts?.mode ?? 'readwrite');
        if (fs.permissionState === 'prompt' && fs.grantPermissionOnRequest) fs.permissionState = 'granted';
        return fs.permissionState;
      },
    };
    if (!dirNode.omitRemoveEntry) {
      handle.removeEntry = async (name: string): Promise<void> => {
        if (!dirNode.children.has(name)) throw createSafDomError('NotFoundError', `Not found: ${name}`, 'NOT_FOUND');
        dirNode.children.delete(name);
      };
    }
    return handle;
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `MockSafFs(root=${this.rootNode.name}, perm=${this.permissionState}, files=${this.listAllPaths().length})`;
  }
}
