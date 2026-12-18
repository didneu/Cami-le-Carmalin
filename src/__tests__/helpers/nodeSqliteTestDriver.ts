/**
 * @file src/__tests__/helpers/nodeSqliteTestDriver.ts
 * @description Pilote de test `SqlStorageDriver` adossé au module natif `node:sqlite`
 *   (`DatabaseSync`, Node.js 22+, zéro dépendance externe) pour tester réellement
 *   le DDL canonique, les contraintes `CHECK`, les index partiels, `FTS5`,
 *   les transactions / `SAVEPOINT` et `PRAGMA quick_check`.
 */

import { DatabaseSync, type SQLInputValue, type SQLOutputValue } from 'node:sqlite';
import type { SqlBindValue, SqlRow, SqlStorageDriver } from '../../data-engine/sqlDriver.ts';

function toNodeParams(params?: readonly SqlBindValue[]): SQLInputValue[] {
  if (!params || params.length === 0) {
    return [];
  }
  return params.map((value): SQLInputValue => value);
}

function normalizeSqlOutputValue(value: SQLOutputValue): SqlBindValue {
  if (value === null || typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  return value;
}

function normalizeRow<T extends SqlRow>(raw: Record<string, SQLOutputValue>): T {
  const row: SqlRow = {};
  for (const [key, value] of Object.entries(raw)) {
    row[key] = normalizeSqlOutputValue(value);
  }
  return row as T;
}

/** Implémentation synchrone de `SqlStorageDriver` basée sur `node:sqlite` (`:memory:` par défaut). */
export class NodeSqliteTestDriver implements SqlStorageDriver {
  private readonly db: DatabaseSync;
  private transactionDepth = 0;

  constructor(filename: string = ':memory:') {
    this.db = new DatabaseSync(filename);
  }

  exec(sql: string, params?: readonly SqlBindValue[]): void {
    const bound = toNodeParams(params);
    if (bound.length === 0) {
      this.db.exec(sql);
      return;
    }
    this.db.prepare(sql).run(...bound);
  }

  query<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlBindValue[]): T[] {
    const stmt = this.db.prepare(sql);
    const bound = toNodeParams(params);
    const rawRows = bound.length === 0 ? stmt.all() : stmt.all(...bound);
    return rawRows.map((row) => normalizeRow<T>(row));
  }

  queryOne<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlBindValue[]): T | null {
    const stmt = this.db.prepare(sql);
    const bound = toNodeParams(params);
    const rawRow = bound.length === 0 ? stmt.get() : stmt.get(...bound);
    if (rawRow === undefined) {
      return null;
    }
    return normalizeRow<T>(rawRow);
  }

  transaction<T>(fn: () => T): T {
    if (this.transactionDepth === 0) {
      this.db.exec('BEGIN IMMEDIATE;');
      this.transactionDepth = 1;
      try {
        const result = fn();
        this.db.exec('COMMIT;');
        return result;
      } catch (error) {
        if (this.db.isOpen && this.db.isTransaction) {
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

    const savepointName = `cami_sp_${this.transactionDepth}`;
    this.db.exec(`SAVEPOINT ${savepointName};`);
    this.transactionDepth += 1;
    try {
      const result = fn();
      this.db.exec(`RELEASE SAVEPOINT ${savepointName};`);
      return result;
    } catch (error) {
      if (this.db.isOpen && this.db.isTransaction) {
        try {
          this.db.exec(`ROLLBACK TO SAVEPOINT ${savepointName};`);
          this.db.exec(`RELEASE SAVEPOINT ${savepointName};`);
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
    this.db.exec(`PRAGMA user_version = ${version};`);
  }

  quickCheck(): 'ok' | string {
    const rows = this.query<{ quick_check: string }>('PRAGMA quick_check;');
    if (rows.length === 0) {
      return 'empty_quick_check_result';
    }
    if (rows.length === 1 && rows[0].quick_check === 'ok') {
      return 'ok';
    }
    return rows.map((row) => String(row.quick_check)).join('\n');
  }

  close(): void {
    if (this.db.isOpen) {
      this.db.close();
    }
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `NodeSqliteTestDriver(open=${this.db.isOpen}, txDepth=${this.transactionDepth})`;
  }
}

/** Crée une instance isolée de `NodeSqliteTestDriver` (`:memory:` par défaut). */
export function createNodeSqliteTestDriver(filename: string = ':memory:'): NodeSqliteTestDriver {
  return new NodeSqliteTestDriver(filename);
}
