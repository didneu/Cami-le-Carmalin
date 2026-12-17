/**
 * @file src/data-engine/schemaDdl.ts
 * @description DDL SQLite canonique exact des 5 structures fixes + `local_device_kv`
 *   du Magasin Canonique (`ANNEXE_2 §12.1`) et initialisation sécurisée avec
 *   `PRAGMA foreign_keys = OFF`, `PRAGMA quick_check` (`ANNEXE_2 §12.4`) et
 *   politique de migrations `PRAGMA user_version`.
 */

import type { SqlStorageDriver } from './sqlDriver.ts';

/** Numéro courant du schéma SQLite canonique (`PRAGMA user_version`). */
export const CURRENT_DB_SCHEMA_VERSION = 1;

/** Clé `local_device_kv` journalisant l'horodatage de la dernière migration. */
export const LAST_MIGRATION_KV_KEY = 'last_migration_at_ms';

/**
 * Liste ordonnée et exhaustive des instructions DDL canoniques (`ANNEXE_2 §12.1`).
 * Zéro table par Carnet ni par Brique : strictement les 5 structures + `local_device_kv`.
 */
export const CANONICAL_DDL_STATEMENTS: readonly string[] = [
  // Structure 1 : Entités métier, arborescence WBS et entités transversales (owner_carnet_id IS NULL)
  `CREATE TABLE IF NOT EXISTS records (
  id                    TEXT PRIMARY KEY,
  owner_carnet_id       TEXT,
  parent_id             TEXT,
  kind                  TEXT NOT NULL DEFAULT 'element',
  rank_key              TEXT NOT NULL DEFAULT 'a0',
  title                 TEXT NOT NULL DEFAULT '',
  time_mode             TEXT NOT NULL DEFAULT 'none'
                        CHECK (time_mode IN ('none','date_only','floating','zoned')),
  start_local           TEXT,
  end_local             TEXT,
  start_tz              TEXT,
  end_tz                TEXT,
  start_utc_ms          INTEGER,
  end_utc_ms            INTEGER,
  due_local             TEXT,
  due_utc_ms            INTEGER,
  reminders_json        TEXT NOT NULL DEFAULT '[]',
  status_code           TEXT NOT NULL DEFAULT 'active'
                        CHECK (status_code IN ('active','nouveau','en_attente','bloque','reporte','termine','archivable','supprime')),
  priority_code         TEXT NOT NULL DEFAULT 'normale'
                        CHECK (priority_code IN ('normale','important','urgent','critique','super')),
  facets_json           TEXT NOT NULL DEFAULT '{}',
  field_hlc_json        TEXT NOT NULL DEFAULT '{}',
  vault_scope           TEXT,
  encrypted_payload     TEXT,
  schema_version        INTEGER NOT NULL DEFAULT 1,
  created_by            TEXT,
  updated_by            TEXT,
  created_at_ms         INTEGER NOT NULL,
  updated_at_ms         INTEGER NOT NULL,
  hlc_updated           TEXT NOT NULL,
  archived_at_ms        INTEGER,
  archive_pack_id       TEXT,
  sealed_hash           TEXT,
  recurrence_origin_key TEXT,
  trashed_at_ms         INTEGER,
  deleted_at            TEXT
);`,
  `CREATE INDEX IF NOT EXISTS idx_records_carnet_kind    ON records(owner_carnet_id, kind, deleted_at);`,
  `CREATE INDEX IF NOT EXISTS idx_records_carnet_start   ON records(owner_carnet_id, deleted_at, start_utc_ms);`,
  `CREATE INDEX IF NOT EXISTS idx_records_carnet_due     ON records(owner_carnet_id, deleted_at, due_utc_ms);`,
  `CREATE INDEX IF NOT EXISTS idx_records_carnet_parent  ON records(owner_carnet_id, parent_id, rank_key);`,
  `CREATE INDEX IF NOT EXISTS idx_records_carnet_status  ON records(owner_carnet_id, status_code, trashed_at_ms);`,
  `CREATE INDEX IF NOT EXISTS idx_records_carnet_archive ON records(owner_carnet_id, archived_at_ms) WHERE deleted_at IS NULL;`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_records_recurrence_origin ON records(owner_carnet_id, recurrence_origin_key) WHERE recurrence_origin_key IS NOT NULL AND deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_records_global_start   ON records(start_utc_ms) WHERE deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_records_hlc            ON records(hlc_updated);`,

  // Structure 2 : Graphe relationnel orienté (source_id -> target_id) + scope_carnet_id nullable
  `CREATE TABLE IF NOT EXISTS links (
  id              TEXT PRIMARY KEY,
  scope_carnet_id TEXT,
  source_id       TEXT NOT NULL,
  target_id       TEXT NOT NULL,
  relation_type   TEXT NOT NULL,
  meta_json       TEXT NOT NULL DEFAULT '{}',
  schema_version  INTEGER NOT NULL DEFAULT 1,
  hlc_updated     TEXT NOT NULL,
  deleted_at      TEXT
);`,
  `CREATE INDEX IF NOT EXISTS idx_links_source       ON links(source_id, relation_type) WHERE deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_links_target       ON links(target_id, relation_type) WHERE deleted_at IS NULL;`,
  `CREATE INDEX IF NOT EXISTS idx_links_scope_carnet ON links(scope_carnet_id, relation_type) WHERE deleted_at IS NULL;`,

  // Structure 3 : Registre déclaratif 100 % synchronisable (Portées 1, 3, 4 + Profils + Carnets combinés)
  `CREATE TABLE IF NOT EXISTS spaces (
  id              TEXT PRIMARY KEY,
  kind            TEXT NOT NULL
                  CHECK (kind IN ('carnet','meta_carnet','user_profile','user_blueprint','user_module','shared_catalog','app_global_preferences')),
  name            TEXT NOT NULL,
  template_id     TEXT,
  payload_json    TEXT NOT NULL DEFAULT '{}',
  field_hlc_json  TEXT NOT NULL DEFAULT '{}',
  schema_version  INTEGER NOT NULL DEFAULT 1,
  hlc_updated     TEXT NOT NULL,
  deleted_at      TEXT
);`,
  `CREATE INDEX IF NOT EXISTS idx_spaces_kind ON spaces(kind) WHERE deleted_at IS NULL;`,

  // Structure 4 : État local Portée 2 & index dérivés reconstructibles (jamais dans sync_journal)
  `CREATE TABLE IF NOT EXISTS local_device_kv (
  key            TEXT PRIMARY KEY,
  value_json     TEXT NOT NULL,
  updated_at_ms  INTEGER NOT NULL
);`,
  `CREATE VIRTUAL TABLE IF NOT EXISTS derived_fts USING fts5(
  record_id UNINDEXED,
  owner_carnet_id UNINDEXED,
  kind UNINDEXED,
  title,
  body_text,
  tokenize = 'unicode61 remove_diacritics 2'
);`,
  `CREATE TABLE IF NOT EXISTS derived_field_values (
  owner_carnet_id  TEXT NOT NULL,
  field_key        TEXT NOT NULL,
  record_id        TEXT NOT NULL,
  val_num          REAL,
  val_int          INTEGER,
  val_text         TEXT,
  val_date         TEXT,
  PRIMARY KEY (owner_carnet_id, field_key, record_id)
);`,
  `CREATE INDEX IF NOT EXISTS idx_dfv_num  ON derived_field_values(owner_carnet_id, field_key, val_num);`,
  `CREATE INDEX IF NOT EXISTS idx_dfv_int  ON derived_field_values(owner_carnet_id, field_key, val_int);`,
  `CREATE INDEX IF NOT EXISTS idx_dfv_date ON derived_field_values(owner_carnet_id, field_key, val_date);`,

  // Structure 5 : Journal canonique DeltaSync & métadonnées multi-médias hors SQLite
  `CREATE TABLE IF NOT EXISTS sync_journal (
  op_id           TEXT PRIMARY KEY,
  hlc             TEXT NOT NULL,
  device_id       TEXT NOT NULL,
  actor_user_id   TEXT,
  entity_table    TEXT NOT NULL CHECK (entity_table IN ('records','links','spaces','media_blobs')),
  entity_id       TEXT NOT NULL,
  op_kind         TEXT NOT NULL CHECK (op_kind IN ('upsert_fields','delete_tombstone','purge_brique_facet')),
  patch_json      TEXT NOT NULL,
  schema_version  INTEGER NOT NULL DEFAULT 1,
  pushed_mask     INTEGER NOT NULL DEFAULT 0
);`,
  `CREATE INDEX IF NOT EXISTS idx_sync_journal_hlc    ON sync_journal(hlc);`,
  `CREATE INDEX IF NOT EXISTS idx_sync_journal_pushed ON sync_journal(pushed_mask, hlc);`,
  `CREATE TABLE IF NOT EXISTS media_blobs (
  id                 TEXT PRIMARY KEY,
  sha256             TEXT NOT NULL,
  media_kind         TEXT NOT NULL CHECK (media_kind IN ('image','audio','video','document')),
  mime_type          TEXT NOT NULL,
  byte_size          INTEGER NOT NULL,
  duration_ms        INTEGER,
  width              INTEGER,
  height             INTEGER,
  thumbnail_blob_id  TEXT,
  vault_scope        TEXT,
  iv_b64             TEXT,
  storage_state      TEXT NOT NULL DEFAULT 'local_only'
                     CHECK (storage_state IN ('local_only','synced','remote_stub','archived_cold','orphan_pending_gc')),
  archive_ref        TEXT,
  schema_version     INTEGER NOT NULL DEFAULT 1,
  hlc_updated        TEXT NOT NULL,
  deleted_at         TEXT
);`,
  `CREATE INDEX IF NOT EXISTS idx_media_sha   ON media_blobs(sha256);`,
  `CREATE INDEX IF NOT EXISTS idx_media_state ON media_blobs(storage_state, deleted_at);`,
];

/** Script SQL complet consolidé du Magasin Canonique. */
export const CANONICAL_SCHEMA_SQL: string = CANONICAL_DDL_STATEMENTS.join('\n\n');

/** Crochets optionnels lors de l'initialisation / migration de la base. */
export interface InitializeCanonicalDatabaseHooks {
  /**
   * Appelé avant toute migration effective d'une base existante (`fromVersion < toVersion`),
   * par exemple pour produire la copie de sécurité OPFS `cami_pre_migration_v<N>.sqlite`.
   */
  readonly onBeforeMigration?: (fromVersion: number, toVersion: number) => void;
  /** Horloge injectable (par défaut `Date.now`) pour des tests déterministes. */
  readonly now?: () => number;
}

/** Compte-rendu structuré retourné par `initializeCanonicalDatabase`. */
export interface InitializeCanonicalDatabaseResult {
  readonly quickCheckStatus: 'ok' | string;
  readonly previousVersion: number;
  readonly currentVersion: number;
  readonly migrated: boolean;
}

function hasExistingSchemaObjects(driver: SqlStorageDriver): boolean {
  const row = driver.queryOne<{ cnt: number }>(
    "SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'"
  );
  return (row?.cnt ?? 0) > 0;
}

/**
 * Initialise ou migre de façon idempotente et sécurisée la base SQLite canonique :
 * 1. Désactive les clés étrangères (`PRAGMA foreign_keys = OFF`) pour tolérer
 *    l'arrivée hors ordre des deltas multi-appareils (`ANNEXE_2 §12.1`).
 * 2. Si la base n'est pas vierge, exécute `driver.quickCheck()` en priorité absolue ;
 *    en cas d'échec (`!== 'ok'`), bloque immédiatement toute écriture/migration (`ANNEXE_2 §12.4`).
 * 3. Si une migration est requise sur une base existante, invoque `hooks?.onBeforeMigration`.
 * 4. Applique le DDL canonique dans une transaction unique, fixe `user_version = 1`
 *    et journalise `last_migration_at_ms` dans `local_device_kv`.
 */
export function initializeCanonicalDatabase(
  driver: SqlStorageDriver,
  hooks?: InitializeCanonicalDatabaseHooks
): InitializeCanonicalDatabaseResult {
  driver.exec('PRAGMA foreign_keys = OFF;');

  const previousVersion = driver.getUserVersion();
  const hasExistingObjects = hasExistingSchemaObjects(driver);
  const isNonVirgin = previousVersion > 0 || hasExistingObjects;

  let quickCheckStatus: 'ok' | string = 'ok';
  if (isNonVirgin) {
    quickCheckStatus = driver.quickCheck();
    if (quickCheckStatus !== 'ok') {
      return {
        quickCheckStatus,
        previousVersion,
        currentVersion: previousVersion,
        migrated: false,
      };
    }
  }

  if (previousVersion >= CURRENT_DB_SCHEMA_VERSION) {
    return {
      quickCheckStatus,
      previousVersion,
      currentVersion: previousVersion,
      migrated: false,
    };
  }

  if (isNonVirgin && previousVersion < CURRENT_DB_SCHEMA_VERSION) {
    hooks?.onBeforeMigration?.(previousVersion, CURRENT_DB_SCHEMA_VERSION);
  }

  const migratedAtMs = (hooks?.now ?? Date.now)();

  driver.transaction(() => {
    for (const statement of CANONICAL_DDL_STATEMENTS) {
      driver.exec(statement);
    }
    driver.setUserVersion(CURRENT_DB_SCHEMA_VERSION);
    driver.exec(
      `INSERT INTO local_device_kv (key, value_json, updated_at_ms)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_at_ms = excluded.updated_at_ms;`,
      [LAST_MIGRATION_KV_KEY, JSON.stringify(migratedAtMs), migratedAtMs]
    );
  });

  return {
    quickCheckStatus,
    previousVersion,
    currentVersion: CURRENT_DB_SCHEMA_VERSION,
    migrated: true,
  };
}
