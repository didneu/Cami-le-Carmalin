/**
 * @file src/data-engine/sqlDriver.ts
 * @description Interface interne testable `SqlStorageDriver` du Magasin Canonique
 *   (`ARCHITECTURE_TECHNIQUE §12.8`). Implémentée par `OpfsSahpoolDriver` côté navigateur (`DataWorker`)
 *   et par `NodeSqliteTestDriver` (`node:sqlite`) pour les tests déterministes sous Node.
 */

/** Valeur scalaire ou binaire liables dans une requête SQL paramétrée. */
export type SqlBindValue = string | number | null | Uint8Array;

/** Ligne générique retournée par une requête SQL. */
export type SqlRow = Record<string, SqlBindValue>;

/**
 * Pilote SQL synchrone abstrait sur lequel reposent le DDL canonique,
 * les migrations `PRAGMA user_version`, les dépôts et les tests `node:sqlite`.
 */
export interface SqlStorageDriver {
  /** Exécute une ou plusieurs instructions SQL sans retourner de lignes. */
  exec(sql: string, params?: readonly SqlBindValue[]): void;

  /** Exécute une requête SQL et retourne toutes les lignes correspondantes. */
  query<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlBindValue[]): T[];

  /** Exécute une requête SQL et retourne la première ligne ou `null`. */
  queryOne<T extends SqlRow = SqlRow>(sql: string, params?: readonly SqlBindValue[]): T | null;

  /**
   * Exécute `fn` dans une transaction atomique (ou un `SAVEPOINT` si imbriquée).
   * Garantit un `ROLLBACK` intégral en cas d'exception, y compris `QuotaExceededError`.
   */
  transaction<T>(fn: () => T): T;

  /** Lit `PRAGMA user_version` (entier `>= 0`). */
  getUserVersion(): number;

  /** Écrit `PRAGMA user_version` (entier `>= 0`). */
  setUserVersion(version: number): void;

  /**
   * Exécute `PRAGMA quick_check`.
   * Retourne `'ok'` si la base est intègre, sinon le diagnostic brut SQLite.
   */
  quickCheck(): 'ok' | string;

  /** Ferme proprement la connexion sous-jacente (idempotent). */
  close(): void;
}
