/**
 * @file src/data-engine/opfsSahpoolDriver.ts
 * @description Pilote SQLite-Wasm navigateur (`DataWorker`) implémentant `SqlStorageDriver`
 *   exclusivement sur le VFS `opfs-sahpool` (`@sqlite.org/sqlite-wasm`, zéro `SharedArrayBuffer`,
 *   zéro `COOP/COEP`), avec snapshots OPFS pré-migration et détection `QuotaExceededError`.
 */

import sqlite3InitModule, {
  type BindableValue,
  type OpfsSAHPoolDatabase,
  type SAHPoolUtil,
  type Sqlite3Static,
  type SqlValue,
} from '@sqlite.org/sqlite-wasm';
import { formatPreMigrationSnapshotName } from './recordMappers.ts';
import type { SqlBindValue, SqlRow, SqlStorageDriver } from './sqlDriver.ts';

export const OPFS_SAHPOOL_DIRECTORY = '/cami-le-carmalin-v2';
export const OPFS_SAHPOOL_INITIAL_CAPACITY = 6;
export const DEFAULT_OPFS_DB_FILENAME = '/cami_v2.sqlite';
export const OPFS_PRE_MIGRATION_BACKUP_DIR = 'cami-le-carmalin-v2-backups';

const SNAPSHOT_FILE_PATTERN = /^cami_pre_migration_v(\d+)\.sqlite$/;
const QUOTA_MSG_RE = /quotaexceedederror|sqlite_full|database or disk is full|quota exceeded/i;
const SQLITE_FULL_CODE = 13;

interface SyncAccessHandleLike {
  truncate(newSize: number): void;
  write(buffer: ArrayBufferView, options?: { at?: number }): number;
  flush(): void;
  close(): void;
}
interface WritableFileStreamLike {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort?(reason?: unknown): Promise<void>;
}
interface OpfsFileHandleLike {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<File>;
  createSyncAccessHandle?: () => Promise<SyncAccessHandleLike>;
  createWritable?: () => Promise<WritableFileStreamLike>;
}
interface OpfsDirectoryHandleLike {
  readonly kind: 'directory';
  readonly name: string;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<OpfsDirectoryHandleLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<OpfsFileHandleLike>;
  values?: () => AsyncIterable<OpfsFileHandleLike | OpfsDirectoryHandleLike>;
  entries?: () => AsyncIterable<[string, OpfsFileHandleLike | OpfsDirectoryHandleLike]>;
}
interface StorageManagerWithDirectory {
  getDirectory?: () => Promise<OpfsDirectoryHandleLike>;
}

let cachedSqlite3Promise: Promise<Sqlite3Static> | null = null;
let cachedPoolUtilPromise: Promise<SAHPoolUtil> | null = null;

function normalizeDbFilename(dbFilename: string): string {
  const trimmed = dbFilename.trim();
  if (!trimmed) return DEFAULT_OPFS_DB_FILENAME;
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function parseSnapshotVersion(fileName: string): number | null {
  const match = SNAPSHOT_FILE_PATTERN.exec(fileName);
  return match ? Number.parseInt(match[1], 10) : null;
}

function toBindArray(params?: readonly SqlBindValue[]): readonly BindableValue[] | undefined {
  return params && params.length > 0 ? params : undefined;
}

function normalizeSqlValue(value: SqlValue): SqlBindValue {
  if (value === null || typeof value === 'string' || typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  if (value instanceof Uint8Array) return value;
  if (value instanceof Int8Array) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  return new Uint8Array(value);
}

function normalizeRow<T extends SqlRow>(raw: Record<string, SqlValue>): T {
  const row: SqlRow = {};
  for (const [key, value] of Object.entries(raw)) {
    row[key] = normalizeSqlValue(value);
  }
  return row as T;
}

function isNotFoundError(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { name?: unknown }).name === 'NotFoundError');
}

async function getOpfsRootDirectory(): Promise<OpfsDirectoryHandleLike> {
  const storage = (globalThis as { navigator?: { storage?: StorageManagerWithDirectory } }).navigator?.storage;
  if (!storage || typeof storage.getDirectory !== 'function') {
    throw new Error('OPFS indisponible : navigator.storage.getDirectory absent dans ce contexte.');
  }
  return storage.getDirectory();
}

async function getBackupDirectory(create: boolean): Promise<OpfsDirectoryHandleLike | null> {
  const root = await getOpfsRootDirectory();
  try {
    return await root.getDirectoryHandle(OPFS_PRE_MIGRATION_BACKUP_DIR, { create });
  } catch (err) {
    if (!create && isNotFoundError(err)) return null;
    throw err;
  }
}

async function writeBytesToOpfsFile(handle: OpfsFileHandleLike, bytes: Uint8Array): Promise<void> {
  if (typeof handle.createSyncAccessHandle === 'function') {
    const access = await handle.createSyncAccessHandle();
    try {
      access.truncate(0);
      if (bytes.byteLength > 0) access.write(bytes, { at: 0 });
      access.flush();
    } finally {
      access.close();
    }
    return;
  }
  if (typeof handle.createWritable === 'function') {
    const writable = await handle.createWritable();
    try {
      await writable.write(bytes);
      await writable.close();
    } catch (err) {
      if (typeof writable.abort === 'function') {
        try {
          await writable.abort(err);
        } catch {
          // Préserve l'exception initiale.
        }
      }
      throw err;
    }
    return;
  }
  throw new Error('Écriture OPFS non prise en charge dans ce contexte.');
}

/**
 * Détecte de manière fiable `QuotaExceededError`, code DOM `22`/`1014` ou `SQLITE_FULL` (`13`).
 */
export function isQuotaExceededError(err: unknown, depth: number = 0): boolean {
  if (err === null || err === undefined || depth > 3) return false;
  if (typeof err === 'string') return QUOTA_MSG_RE.test(err);
  if (typeof err !== 'object') return false;

  const e = err as { name?: unknown; code?: unknown; resultCode?: unknown; message?: unknown; cause?: unknown };
  if (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED') return true;
  if (e.code === 22 || e.code === 1014) return true;
  if (typeof e.resultCode === 'number' && (e.resultCode === SQLITE_FULL_CODE || (e.resultCode & 0xff) === SQLITE_FULL_CODE)) {
    return true;
  }
  if (typeof e.message === 'string' && QUOTA_MSG_RE.test(e.message)) return true;
  if (e.cause !== undefined && e.cause !== err) return isQuotaExceededError(e.cause, depth + 1);
  return false;
}

/** Liste les copies pré-migration OPFS triées de la version la plus récente à la plus ancienne. */
export async function listPreMigrationSnapshots(): Promise<string[]> {
  const backupDir = await getBackupDirectory(false);
  if (!backupDir) return [];

  const names: string[] = [];
  if (typeof backupDir.values === 'function') {
    for await (const handle of backupDir.values()) {
      if (handle.kind === 'file' && SNAPSHOT_FILE_PATTERN.test(handle.name)) names.push(handle.name);
    }
  } else if (typeof backupDir.entries === 'function') {
    for await (const [name, handle] of backupDir.entries()) {
      if (handle.kind === 'file' && SNAPSHOT_FILE_PATTERN.test(name)) names.push(name);
    }
  }

  return names.sort((a, b) => {
    const vA = parseSnapshotVersion(a) ?? -1;
    const vB = parseSnapshotVersion(b) ?? -1;
    return vA !== vB ? vB - vA : a.localeCompare(b);
  });
}

/** Pilote SQLite-Wasm navigateur reposant exclusivement sur le VFS `opfs-sahpool`. */
export class OpfsSahpoolDriver implements SqlStorageDriver {
  private readonly sqlite3: Sqlite3Static;
  private readonly poolUtil: SAHPoolUtil;
  private readonly dbFilename: string;
  private db: OpfsSAHPoolDatabase;
  private transactionDepth = 0;

  constructor(sqlite3: Sqlite3Static, poolUtil: SAHPoolUtil, db: OpfsSAHPoolDatabase, dbFilename: string) {
    this.sqlite3 = sqlite3;
    this.poolUtil = poolUtil;
    this.db = db;
    this.dbFilename = dbFilename;
  }

  exec(sql: string, params?: readonly SqlBindValue[]): void {
    this.db.affirmOpen();
    const bind = toBindArray(params);
    if (bind) {
      this.db.exec(sql, { bind });
      return;
    }
    this.db.exec(sql);
  }

  query<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlBindValue[]): T[] {
    this.db.affirmOpen();
    return this.db.selectObjects(sql, toBindArray(params)).map((row) => normalizeRow<T>(row));
  }

  queryOne<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlBindValue[]): T | null {
    this.db.affirmOpen();
    const rawRow = this.db.selectObject(sql, toBindArray(params));
    return rawRow === undefined ? null : normalizeRow<T>(rawRow);
  }

  transaction<T>(fn: () => T): T {
    this.db.affirmOpen();
    if (this.transactionDepth === 0) {
      this.db.exec('BEGIN IMMEDIATE;');
      this.transactionDepth = 1;
      try {
        const result = fn();
        this.db.exec('COMMIT;');
        return result;
      } catch (error) {
        if (this.db.isOpen() && this.sqlite3.capi.sqlite3_get_autocommit(this.db) === 0) {
          try {
            this.db.exec('ROLLBACK;');
          } catch {
            // Préserve l'exception initiale (ex. QuotaExceededError).
          }
        }
        throw error;
      } finally {
        this.transactionDepth = 0;
      }
    }

    const sp = `cami_sp_${this.transactionDepth}`;
    this.db.exec(`SAVEPOINT ${sp};`);
    this.transactionDepth += 1;
    try {
      const result = fn();
      this.db.exec(`RELEASE SAVEPOINT ${sp};`);
      return result;
    } catch (error) {
      if (this.db.isOpen() && this.sqlite3.capi.sqlite3_get_autocommit(this.db) === 0) {
        try {
          this.db.exec(`ROLLBACK TO SAVEPOINT ${sp};`);
          this.db.exec(`RELEASE SAVEPOINT ${sp};`);
        } catch {
          // Préserve l'exception initiale.
        }
      }
      throw error;
    } finally {
      this.transactionDepth -= 1;
    }
  }

  getUserVersion(): number {
    const row = this.queryOne<{ user_version: number }>('PRAGMA user_version;');
    return row ? Number(row.user_version) : 0;
  }

  setUserVersion(version: number): void {
    if (!Number.isInteger(version) || version < 0) {
      throw new RangeError(`PRAGMA user_version invalide : entier >= 0 attendu (reçu : ${String(version)})`);
    }
    this.exec(`PRAGMA user_version = ${version};`);
  }

  quickCheck(): 'ok' | string {
    const rows = this.query<{ quick_check: string }>('PRAGMA quick_check;');
    if (rows.length === 0) return 'empty_quick_check_result';
    if (rows.length === 1 && rows[0].quick_check === 'ok') return 'ok';
    return rows.map((row) => String(row.quick_check)).join('\n');
  }

  /** Sérialise la base SQLite active en tableau d'octets brut. */
  exportDatabaseBytes(): Uint8Array {
    this.db.affirmOpen();
    return this.sqlite3.capi.sqlite3_js_db_export(this.db);
  }

  /** Écrit une copie de sécurité binaire OPFS `cami_pre_migration_v<N>.sqlite`. */
  async writePreMigrationSnapshot(fromVersion: number): Promise<string> {
    const snapshotName = formatPreMigrationSnapshotName(fromVersion);
    const bytes = this.exportDatabaseBytes();
    const backupDir = await getBackupDirectory(true);
    if (!backupDir) {
      throw new Error('Impossible de créer le répertoire OPFS de copies pré-migration.');
    }
    const fileHandle = await backupDir.getFileHandle(snapshotName, { create: true });
    await writeBytesToOpfsFile(fileHandle, bytes);
    return snapshotName;
  }

  /** Liste les copies pré-migration disponibles (version la plus récente en tête). */
  async listPreMigrationSnapshots(): Promise<string[]> {
    return listPreMigrationSnapshots();
  }

  /** Restaure une copie pré-migration dans `opfs-sahpool` et rouvre la connexion SQLite. */
  async restorePreMigrationSnapshot(snapshotName?: string): Promise<boolean> {
    const targetName = snapshotName ?? (await listPreMigrationSnapshots())[0];
    if (!targetName || !SNAPSHOT_FILE_PATTERN.test(targetName)) return false;

    const backupDir = await getBackupDirectory(false);
    if (!backupDir) return false;

    let bytes: Uint8Array;
    try {
      const fileHandle = await backupDir.getFileHandle(targetName, { create: false });
      bytes = new Uint8Array(await (await fileHandle.getFile()).arrayBuffer());
    } catch (err) {
      if (isNotFoundError(err)) return false;
      throw err;
    }
    if (bytes.byteLength < 16) return false;

    if (this.db.isOpen()) this.db.close();
    if (this.poolUtil.isPaused()) await this.poolUtil.unpauseVfs();
    try {
      await this.poolUtil.importDb(this.dbFilename, bytes);
      this.db = new this.poolUtil.OpfsSAHPoolDb(this.dbFilename);
      this.transactionDepth = 0;
      return true;
    } catch (err) {
      try {
        this.db = new this.poolUtil.OpfsSAHPoolDb(this.dbFilename);
        this.transactionDepth = 0;
      } catch {
        // Conserve l'erreur de restauration initiale si la réouverture de repli échoue aussi.
      }
      throw err;
    }
  }

  /** Ferme SQLite et met le VFS `opfs-sahpool` en pause pour libérer les verrous OPFS. */
  close(): void {
    if (this.db.isOpen()) this.db.close();
    if (!this.poolUtil.isPaused()) this.poolUtil.pauseVfs();
    this.transactionDepth = 0;
  }
}

async function getSqlite3Instance(): Promise<Sqlite3Static> {
  if (!cachedSqlite3Promise) {
    cachedSqlite3Promise = sqlite3InitModule().catch((err) => {
      cachedSqlite3Promise = null;
      throw err;
    });
  }
  return cachedSqlite3Promise;
}

async function getSahPoolUtil(sqlite3: Sqlite3Static): Promise<SAHPoolUtil> {
  if (!cachedPoolUtilPromise) {
    cachedPoolUtilPromise = sqlite3
      .installOpfsSAHPoolVfs({
        directory: OPFS_SAHPOOL_DIRECTORY,
        initialCapacity: OPFS_SAHPOOL_INITIAL_CAPACITY,
        preserveOnInitFailure: true,
      })
      .catch((err) => {
        cachedPoolUtilPromise = null;
        throw err;
      });
  }
  const poolUtil = await cachedPoolUtilPromise;
  if (poolUtil.isPaused()) await poolUtil.unpauseVfs();
  return poolUtil;
}

/** Ouvre la base locale persistante via `@sqlite.org/sqlite-wasm` et `opfs-sahpool`. */
export async function openOpfsSahpoolDriver(
  dbFilename: string = DEFAULT_OPFS_DB_FILENAME
): Promise<OpfsSahpoolDriver> {
  const normalizedFilename = normalizeDbFilename(dbFilename);
  const sqlite3 = await getSqlite3Instance();
  const poolUtil = await getSahPoolUtil(sqlite3);
  const db = new poolUtil.OpfsSAHPoolDb(normalizedFilename);
  return new OpfsSahpoolDriver(sqlite3, poolUtil, db, normalizedFilename);
}
