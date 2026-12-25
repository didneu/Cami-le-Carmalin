/**
 * @file src/__tests__/storageSchema.test.ts
 * @description Suite de tests réels `node:sqlite` du Magasin Canonique (Lot 3.1.5) :
 *   - 5 structures canoniques + `local_device_kv` + `derived_fts` + `derived_field_values` + 20 index ;
 *   - contraintes `CHECK` (`records`, `spaces`, `sync_journal`, `media_blobs`) ;
 *   - index unique partiel `idx_records_recurrence_origin` ;
 *   - recherche plein texte `FTS5` insensible aux accents (`remove_diacritics 2`) + `kind UNINDEXED` ;
 *   - idempotence d'`initializeCanonicalDatabase`, hook `onBeforeMigration`, garde-fou `quickCheck()` ;
 *   - rollback garanti en transaction (dont `QuotaExceededError` et `SAVEPOINT` imbriqué).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { SystemStatusCode } from '../contracts/core.ts';
import type { CanonicalRecord, SpaceKind } from '../contracts/store.ts';
import type { SqlRow, SqlStorageDriver } from '../data-engine/sqlDriver.ts';
import {
  RECORD_COLS,
  UPSERT_RECORD_SQL,
  VALID_PRIORITY_CODES,
  mergeCoreRecordFacet,
  normalizePriorityCode,
  readCoreRecordFacet,
  recordToUpsertParams,
  rowToCanonicalRecord,
} from '../data-engine/recordMappers.ts';
import {
  CURRENT_DB_SCHEMA_VERSION,
  LAST_MIGRATION_KV_KEY,
  initializeCanonicalDatabase,
} from '../data-engine/schemaDdl.ts';
import { createNodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function insertMinimalRecord(
  driver: SqlStorageDriver,
  overrides: {
    id: string;
    ownerCarnetId?: string | null;
    kind?: string;
    title?: string;
    timeMode?: string;
    statusCode?: string;
    priorityCode?: string | null;
    recurrenceOriginKey?: string | null;
    deletedAt?: string | null;
  }
): void {
  const now = 1_765_000_000_000;
  driver.exec(
    `INSERT INTO records (
       id, owner_carnet_id, kind, title, time_mode, status_code, priority_code,
       created_at_ms, updated_at_ms, hlc_updated, recurrence_origin_key, deleted_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      overrides.id,
      overrides.ownerCarnetId === undefined ? 'carnet-1' : overrides.ownerCarnetId,
      overrides.kind ?? 'element',
      overrides.title ?? 'Élément test',
      overrides.timeMode ?? 'none',
      overrides.statusCode ?? 'active',
      overrides.priorityCode === undefined ? null : overrides.priorityCode,
      now,
      now,
      '1765000000000-0000-dev1',
      overrides.recurrenceOriginKey ?? null,
      overrides.deletedAt ?? null,
    ]
  );
}

// ---------------------------------------------------------------------------
// 1. STRUCTURES CANONIQUES, COLONNES, INDEX ET PRAGMAS
// ---------------------------------------------------------------------------

test('DDL canonique — crée strictement les 5 structures + local_device_kv, tous les 20 index et pose user_version = 2', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    const fixedNow = 1_765_900_000_123;
    const init = initializeCanonicalDatabase(driver, { now: () => fixedNow });

    assert.deepEqual(init, {
      quickCheckStatus: 'ok',
      previousVersion: 0,
      currentVersion: CURRENT_DB_SCHEMA_VERSION,
      migrated: true,
    });
    assert.equal(CURRENT_DB_SCHEMA_VERSION, 2);
    assert.equal(driver.getUserVersion(), 2);
    assert.equal(driver.quickCheck(), 'ok');

    // PRAGMA foreign_keys = OFF exigé par ARCHITECTURE_TECHNIQUE §12.1
    const fkRow = driver.queryOne<{ foreign_keys: number }>('PRAGMA foreign_keys;');
    assert.equal(fkRow?.foreign_keys, 0);

    // Horodatage de migration enregistré dans local_device_kv
    const migrationRow = driver.queryOne<{ value_json: string; updated_at_ms: number }>(
      'SELECT value_json, updated_at_ms FROM local_device_kv WHERE key = ?;',
      [LAST_MIGRATION_KV_KEY]
    );
    assert.ok(migrationRow);
    assert.equal(JSON.parse(migrationRow.value_json), fixedNow);
    assert.equal(migrationRow.updated_at_ms, fixedNow);

    // Tables principales (hors tables d'ombre internes FTS5 `derived_fts_*` et `sqlite_*`)
    const tableRows = driver.query<{ name: string }>(
      `SELECT name FROM sqlite_master
       WHERE type = 'table'
         AND name NOT LIKE 'sqlite_%'
         AND name NOT LIKE 'derived_fts_%'
       ORDER BY name ASC;`
    );
    const expectedTables = [
      'derived_field_values',
      'derived_fts',
      'links',
      'local_device_kv',
      'media_blobs',
      'records',
      'spaces',
      'sync_journal',
    ];
    assert.deepEqual(
      tableRows.map((r) => r.name),
      expectedTables,
      'Zéro table par Carnet ou par Brique : strictement les 5 structures + local_device_kv'
    );

    // Vérification exhaustive des 20 index explicites de ARCHITECTURE_TECHNIQUE §12.1
    const indexRows = driver.query<{ name: string }>(
      `SELECT name FROM sqlite_master
       WHERE type = 'index' AND name NOT LIKE 'sqlite_%'
       ORDER BY name ASC;`
    );
    const expectedIndexes = [
      'idx_dfv_date',
      'idx_dfv_int',
      'idx_dfv_num',
      'idx_links_scope_carnet',
      'idx_links_source',
      'idx_links_target',
      'idx_media_sha',
      'idx_media_state',
      'idx_records_carnet_archive',
      'idx_records_carnet_due',
      'idx_records_carnet_kind',
      'idx_records_carnet_parent',
      'idx_records_carnet_start',
      'idx_records_carnet_status',
      'idx_records_global_start',
      'idx_records_hlc',
      'idx_records_recurrence_origin',
      'idx_spaces_kind',
      'idx_sync_journal_hlc',
      'idx_sync_journal_pushed',
    ];
    assert.deepEqual(
      indexRows.map((r) => r.name),
      expectedIndexes
    );

    // Vérification des colonnes clés de `records` (34 colonnes)
    const recordCols = driver
      .query<{ name: string }>('PRAGMA table_info(records);')
      .map((c) => c.name);
    for (const requiredCol of [
      'id',
      'owner_carnet_id',
      'parent_id',
      'kind',
      'rank_key',
      'title',
      'time_mode',
      'due_local',
      'due_utc_ms',
      'reminders_json',
      'status_code',
      'priority_code',
      'created_by',
      'updated_by',
      'created_at_ms',
      'updated_at_ms',
      'archived_at_ms',
      'archive_pack_id',
      'sealed_hash',
      'recurrence_origin_key',
      'trashed_at_ms',
      'deleted_at',
    ]) {
      assert.equal(recordCols.includes(requiredCol), true, `Colonne manquante dans records : ${requiredCol}`);
    }
    assert.equal(recordCols.length, 34);
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 2. CONTRAINTES CHECK SQLITE
// ---------------------------------------------------------------------------

test('CHECK SQLite — accepte les 8 status_code (dont archivable), les 7 spaces.kind (dont meta_carnet/user_profile) et rejette les valeurs invalides', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);

    const validStatuses: readonly SystemStatusCode[] = [
      'active',
      'nouveau',
      'en_attente',
      'bloque',
      'reporte',
      'termine',
      'archivable',
      'supprime',
    ];
    for (const [idx, status] of validStatuses.entries()) {
      insertMinimalRecord(driver, { id: `rec-status-${idx}`, statusCode: status });
    }
    assert.throws(
      () => insertMinimalRecord(driver, { id: 'rec-status-bad', statusCode: 'archive' }),
      /CHECK constraint failed/i
    );

    // time_mode & priority_code
    for (const mode of ['none', 'date_only', 'floating', 'zoned']) {
      insertMinimalRecord(driver, { id: `rec-tm-${mode}`, timeMode: mode });
    }
    assert.throws(
      () => insertMinimalRecord(driver, { id: 'rec-tm-bad', timeMode: 'utc_only' }),
      /CHECK constraint failed/i
    );

    for (const prio of [null, 'faible', 'normale', 'important', 'urgent', 'critique', 'super']) {
      insertMinimalRecord(driver, { id: `rec-pr-${String(prio)}`, priorityCode: prio });
    }
    // Vérifie la valeur par défaut NULL lorsque priority_code est omis à l'INSERT
    driver.exec(
      `INSERT INTO records (id, owner_carnet_id, title, created_at_ms, updated_at_ms, hlc_updated)
       VALUES (?, ?, ?, ?, ?, ?);`,
      ['rec-pr-default', 'carnet-1', 'Sans priorité explicite', 1_765_000_000_000, 1_765_000_000_000, '1765000000000-0000-dev1']
    );
    const defaultRow = driver.queryOne<{ priority_code: string | null }>(
      'SELECT priority_code FROM records WHERE id = ?;',
      ['rec-pr-default']
    );
    assert.equal(defaultRow?.priority_code, null);

    assert.throws(
      () => insertMinimalRecord(driver, { id: 'rec-pr-bad', priorityCode: 'invalide' }),
      /CHECK constraint failed/i
    );
    assert.throws(
      () => insertMinimalRecord(driver, { id: 'rec-pr-bad-2', priorityCode: 'critique_invalide' }),
      /CHECK constraint failed/i
    );

    // 7 spaces.kind dont meta_carnet et user_profile
    const validSpaceKinds: readonly SpaceKind[] = [
      'carnet',
      'meta_carnet',
      'user_profile',
      'user_blueprint',
      'user_module',
      'shared_catalog',
      'app_global_preferences',
    ];
    for (const [idx, kind] of validSpaceKinds.entries()) {
      driver.exec(
        `INSERT INTO spaces (id, kind, name, hlc_updated) VALUES (?, ?, ?, ?);`,
        [`space-${idx}`, kind, `Espace ${kind}`, '1765000000000-0000-dev1']
      );
    }
    assert.throws(
      () =>
        driver.exec(
          `INSERT INTO spaces (id, kind, name, hlc_updated) VALUES (?, ?, ?, ?);`,
          ['space-bad', 'unknown_kind', 'Invalide', '1765000000000-0000-dev1']
        ),
      /CHECK constraint failed/i
    );

    // sync_journal CHECK (entity_table & op_kind)
    driver.exec(
      `INSERT INTO sync_journal (op_id, hlc, device_id, actor_user_id, entity_table, entity_id, op_kind, patch_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      ['op-1', '1765000000000-0001-dev1', 'dev1', 'user-1', 'records', 'rec-status-0', 'upsert_fields', '{}']
    );
    assert.throws(
      () =>
        driver.exec(
          `INSERT INTO sync_journal (op_id, hlc, device_id, entity_table, entity_id, op_kind, patch_json)
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          ['op-bad-table', '1765000000000-0002-dev1', 'dev1', 'local_device_kv', 'k1', 'upsert_fields', '{}']
        ),
      /CHECK constraint failed/i
    );
    assert.throws(
      () =>
        driver.exec(
          `INSERT INTO sync_journal (op_id, hlc, device_id, entity_table, entity_id, op_kind, patch_json)
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          ['op-bad-kind', '1765000000000-0003-dev1', 'dev1', 'records', 'rec-status-0', 'drop_all', '{}']
        ),
      /CHECK constraint failed/i
    );

    // media_blobs CHECK (media_kind & storage_state dont archived_cold)
    driver.exec(
      `INSERT INTO media_blobs (id, sha256, media_kind, mime_type, byte_size, storage_state, archive_ref, hlc_updated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      ['m-1', 'abc123', 'document', 'application/pdf', 4096, 'archived_cold', 'archive_2026.cami-archive.zip', '1765000000000-0004-dev1']
    );
    assert.throws(
      () =>
        driver.exec(
          `INSERT INTO media_blobs (id, sha256, media_kind, mime_type, byte_size, storage_state, hlc_updated)
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          ['m-bad-state', 'def456', 'image', 'image/png', 1024, 'deleted_forever', '1765000000000-0005-dev1']
        ),
      /CHECK constraint failed/i
    );
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 3. INDEX UNIQUE PARTIEL idx_records_recurrence_origin
// ---------------------------------------------------------------------------

test('idx_records_recurrence_origin — bloque les doublons actifs, tolère la réinsertion post-tombstone et les clés NULL multiples', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);

    const originKey = 'series-abc|2026-05-01|3';

    // 1re occurrence active acceptée
    insertMinimalRecord(driver, {
      id: 'occ-1',
      ownerCarnetId: 'carnet-A',
      recurrenceOriginKey: originKey,
      deletedAt: null,
    });

    // Doublon actif dans le même Carnet -> rejeté
    assert.throws(
      () =>
        insertMinimalRecord(driver, {
          id: 'occ-1-dup',
          ownerCarnetId: 'carnet-A',
          recurrenceOriginKey: originKey,
          deletedAt: null,
        }),
      /UNIQUE constraint failed/i
    );

    // Même clé dans un autre Carnet -> autorisé
    insertMinimalRecord(driver, {
      id: 'occ-other-carnet',
      ownerCarnetId: 'carnet-B',
      recurrenceOriginKey: originKey,
      deletedAt: null,
    });

    // Après tombstone (deleted_at IS NOT NULL) sur occ-1, réinsertion autorisée
    driver.exec(
      `UPDATE records SET deleted_at = ? WHERE id = ?;`,
      ['1765000000999-0000-dev1', 'occ-1']
    );
    insertMinimalRecord(driver, {
      id: 'occ-1-reborn',
      ownerCarnetId: 'carnet-A',
      recurrenceOriginKey: originKey,
      deletedAt: null,
    });

    // Plusieurs lignes actives avec recurrence_origin_key IS NULL dans le même Carnet -> autorisé
    insertMinimalRecord(driver, { id: 'plain-1', ownerCarnetId: 'carnet-A', recurrenceOriginKey: null });
    insertMinimalRecord(driver, { id: 'plain-2', ownerCarnetId: 'carnet-A', recurrenceOriginKey: null });

    const activeCount = driver.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM records WHERE owner_carnet_id = ? AND deleted_at IS NULL;`,
      ['carnet-A']
    );
    assert.equal(activeCount?.cnt, 3);
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 4. FTS5 derived_fts (remove_diacritics 2 & kind UNINDEXED)
// ---------------------------------------------------------------------------

test('FTS5 derived_fts — recherche insensible aux accents (remove_diacritics 2) et filtrage par kind UNINDEXED', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);

    driver.exec(
      `INSERT INTO derived_fts (record_id, owner_carnet_id, kind, title, body_text)
       VALUES (?, ?, ?, ?, ?);`,
      ['rec-1', 'carnet-1', 'element', 'Échéance trimestrielle', 'Préparer la déclaration fiscale et vérifications']
    );
    driver.exec(
      `INSERT INTO derived_fts (record_id, owner_carnet_id, kind, title, body_text)
       VALUES (?, ?, ?, ?, ?);`,
      ['rec-2', 'carnet-1', 'tbl_factures', 'Échéance fournisseur', 'Règlement facture électricité']
    );

    // Sans accent (`echeance`), doit retrouver les deux lignes contenant `Échéance`
    const allMatches = driver.query<{ record_id: string; kind: string }>(
      `SELECT record_id, kind FROM derived_fts WHERE derived_fts MATCH ? ORDER BY record_id ASC;`,
      ['echeance']
    );
    assert.deepEqual(allMatches, [
      { record_id: 'rec-1', kind: 'element' },
      { record_id: 'rec-2', kind: 'tbl_factures' },
    ]);

    // Filtrage combiné par `kind` (colonne UNINDEXED utilisable en WHERE)
    const filteredByKind = driver.query<{ record_id: string }>(
      `SELECT record_id FROM derived_fts WHERE derived_fts MATCH ? AND kind = ?;`,
      ['echeance', 'tbl_factures']
    );
    assert.deepEqual(filteredByKind, [{ record_id: 'rec-2' }]);

    // Vérifie que `kind` est bien UNINDEXED (ne matche pas le terme `tbl_factures` en plein texte)
    const unindexedKindSearch = driver.query<{ record_id: string }>(
      `SELECT record_id FROM derived_fts WHERE derived_fts MATCH ?;`,
      ['tbl_factures']
    );
    assert.deepEqual(unindexedKindSearch, []);
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 5. IDEMPOTENCE, HOOK onBeforeMigration & BLOCAGE quickCheck()
// ---------------------------------------------------------------------------

test('initializeCanonicalDatabase — idempotence au 2e appel, onBeforeMigration sur base existante v0 et blocage sur quickCheck() en erreur', () => {
  // 5a. Idempotence d'un 2e appel
  const driverIdempotent = createNodeSqliteTestDriver();
  try {
    const first = initializeCanonicalDatabase(driverIdempotent, { now: () => 1_765_000_000_000 });
    assert.equal(first.migrated, true);

    let beforeMigrationCalled = false;
    const second = initializeCanonicalDatabase(driverIdempotent, {
      onBeforeMigration: () => {
        beforeMigrationCalled = true;
      },
      now: () => 1_765_999_999_999,
    });
    assert.deepEqual(second, {
      quickCheckStatus: 'ok',
      previousVersion: 2,
      currentVersion: 2,
      migrated: false,
    });
    assert.equal(beforeMigrationCalled, false);

    // L'horodatage initial de migration n'a pas été écrasé
    const kv = driverIdempotent.queryOne<{ updated_at_ms: number }>(
      'SELECT updated_at_ms FROM local_device_kv WHERE key = ?;',
      [LAST_MIGRATION_KV_KEY]
    );
    assert.equal(kv?.updated_at_ms, 1_765_000_000_000);
  } finally {
    driverIdempotent.close();
  }

  // 5b. Base simulée à user_version = 0 avec table existante -> appelle onBeforeMigration(0, 2)
  const driverLegacy = createNodeSqliteTestDriver();
  try {
    driverLegacy.exec('CREATE TABLE legacy_preexisting (id TEXT PRIMARY KEY);');
    assert.equal(driverLegacy.getUserVersion(), 0);

    const hookCalls: Array<{ from: number; to: number }> = [];
    const res = initializeCanonicalDatabase(driverLegacy, {
      onBeforeMigration: (from, to) => {
        hookCalls.push({ from, to });
      },
    });
    assert.deepEqual(hookCalls, [{ from: 0, to: CURRENT_DB_SCHEMA_VERSION }]);
    assert.equal(res.quickCheckStatus, 'ok');
    assert.equal(res.previousVersion, 0);
    assert.equal(res.currentVersion, 2);
    assert.equal(res.migrated, true);
    assert.equal(driverLegacy.getUserVersion(), 2);
  } finally {
    driverLegacy.close();
  }

  // 5c. Blocage immédiat sans écriture si quickCheck() renvoie une erreur simulée
  const baseDriver = createNodeSqliteTestDriver();
  try {
    baseDriver.exec('CREATE TABLE preexisting_data (id TEXT PRIMARY KEY);');

    let writeExecCount = 0;
    let transactionCount = 0;
    let setVersionCount = 0;
    let beforeMigrationCalled = false;

    const corruptedDriver: SqlStorageDriver = {
      exec(sql, params) {
        if (!/^PRAGMA\s+foreign_keys\s*=\s*OFF\s*;?$/i.test(sql.trim())) {
          writeExecCount += 1;
        }
        baseDriver.exec(sql, params);
      },
      query(sql, params) {
        return baseDriver.query(sql, params);
      },
      queryOne(sql, params) {
        return baseDriver.queryOne(sql, params);
      },
      transaction(fn) {
        transactionCount += 1;
        return baseDriver.transaction(fn);
      },
      getUserVersion() {
        return baseDriver.getUserVersion();
      },
      setUserVersion(version) {
        setVersionCount += 1;
        baseDriver.setUserVersion(version);
      },
      quickCheck() {
        return '*** in database main *** Page 2: btreeInitPage() returns error code 11';
      },
      close() {
        baseDriver.close();
      },
    };

    const blocked = initializeCanonicalDatabase(corruptedDriver, {
      onBeforeMigration: () => {
        beforeMigrationCalled = true;
      },
    });

    assert.equal(blocked.quickCheckStatus, '*** in database main *** Page 2: btreeInitPage() returns error code 11');
    assert.equal(blocked.previousVersion, 0);
    assert.equal(blocked.currentVersion, 0);
    assert.equal(blocked.migrated, false);
    assert.equal(beforeMigrationCalled, false);
    assert.equal(writeExecCount, 0, 'Aucune écriture SQL ne doit être tentée quand quickCheck échoue');
    assert.equal(transactionCount, 0, 'Aucune transaction ne doit démarrer quand quickCheck échoue');
    assert.equal(setVersionCount, 0, 'PRAGMA user_version ne doit pas être modifié quand quickCheck échoue');

    // Aucune table canonique ne doit avoir été créée
    const recordsExists = baseDriver.queryOne<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'records';"
    );
    assert.equal(recordsExists, null);
  } finally {
    baseDriver.close();
  }
});

// ---------------------------------------------------------------------------
// 6. TRANSACTIONS ATOMIQUES, QUOTA EXCEEDED & SAVEPOINT IMBRIQUÉ
// ---------------------------------------------------------------------------

test('NodeSqliteTestDriver.transaction — rollback garanti sur QuotaExceededError et gestion propre des SAVEPOINT imbriqués', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);

    // Rollback complet sur QuotaExceededError simulée
    assert.throws(
      () => {
        driver.transaction(() => {
          insertMinimalRecord(driver, { id: 'tx-rollback-1', title: 'Doit être annulé' });
          throw new DOMException('Quota OPFS dépassé', 'QuotaExceededError');
        });
      },
      (err: unknown) => err instanceof DOMException && err.name === 'QuotaExceededError'
    );

    const afterRollback = driver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM records;');
    assert.equal(afterRollback?.cnt, 0);

    // Transaction imbriquée : échec interne annulé sans invalider la transaction externe
    driver.transaction(() => {
      insertMinimalRecord(driver, { id: 'tx-outer-ok', title: 'Conservé' });
      assert.throws(() => {
        driver.transaction(() => {
          insertMinimalRecord(driver, { id: 'tx-inner-abort', title: 'Annulé par savepoint' });
          throw new Error('Échec interne maîtrisé');
        });
      }, /Échec interne maîtrisé/);
    });

    const rows = driver.query<{ id: string }>('SELECT id FROM records ORDER BY id ASC;');
    assert.deepEqual(rows, [{ id: 'tx-outer-ok' }]);
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 7. MIGRATION RÉELLE user_version 1 -> 2 SUR BASE V1 PEUPLÉE & MAPPERS
// ---------------------------------------------------------------------------

/** Crée manuellement une base SQLite exactement au schéma historique v1 (NOT NULL sans 'faible'). */
function createPopulatedV1Database(driver: SqlStorageDriver): void {
  driver.exec('PRAGMA foreign_keys = OFF;');
  driver.exec(`CREATE TABLE records (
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
  );`);
  driver.exec(`CREATE INDEX idx_records_carnet_kind ON records(owner_carnet_id, kind, deleted_at);`);
  driver.exec(`CREATE TABLE spaces (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('carnet','meta_carnet','user_profile','user_blueprint','user_module','shared_catalog','app_global_preferences')),
    name TEXT NOT NULL,
    template_id TEXT,
    payload_json TEXT NOT NULL DEFAULT '{}',
    field_hlc_json TEXT NOT NULL DEFAULT '{}',
    schema_version INTEGER NOT NULL DEFAULT 1,
    hlc_updated TEXT NOT NULL,
    deleted_at TEXT
  );`);
  driver.exec(`CREATE TABLE links (
    id TEXT PRIMARY KEY,
    scope_carnet_id TEXT,
    source_id TEXT NOT NULL,
    target_id TEXT NOT NULL,
    relation_type TEXT NOT NULL,
    meta_json TEXT NOT NULL DEFAULT '{}',
    schema_version INTEGER NOT NULL DEFAULT 1,
    hlc_updated TEXT NOT NULL,
    deleted_at TEXT
  );`);
  driver.exec(`CREATE TABLE local_device_kv (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at_ms INTEGER NOT NULL
  );`);
  driver.exec(`CREATE VIRTUAL TABLE derived_fts USING fts5(
    record_id UNINDEXED,
    owner_carnet_id UNINDEXED,
    kind UNINDEXED,
    title,
    body_text,
    tokenize = 'unicode61 remove_diacritics 2'
  );`);
  driver.exec(`CREATE TABLE sync_journal (
    op_id TEXT PRIMARY KEY,
    hlc TEXT NOT NULL,
    device_id TEXT NOT NULL,
    actor_user_id TEXT,
    entity_table TEXT NOT NULL CHECK (entity_table IN ('records','links','spaces','media_blobs')),
    entity_id TEXT NOT NULL,
    op_kind TEXT NOT NULL CHECK (op_kind IN ('upsert_fields','delete_tombstone','purge_brique_facet')),
    patch_json TEXT NOT NULL,
    schema_version INTEGER NOT NULL DEFAULT 1,
    pushed_mask INTEGER NOT NULL DEFAULT 0
  );`);

  driver.exec(
    `INSERT INTO spaces (id, kind, name, template_id, payload_json, field_hlc_json, schema_version, hlc_updated, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    [
      'carnet-v1',
      'carnet',
      'Carnet V1',
      '01-carnet-echeances',
      JSON.stringify({ enabledModules: ['priorites'] }),
      '{}',
      1,
      '1765000000000-0001-dev1',
      null,
    ]
  );

  const fullFacets = {
    core: {
      description: 'Description détaillée v1',
      notes: 'Note privée conservée intacte',
      preTrashStatus: 'en_attente',
    },
    custom: { reference: 'REF-42' },
    __unknown_fields__: { futureFlag: true },
  };
  const fullReminders = [{ id: 'rem-1', kind: 'relative', unit: 'day', value: 1, anchor: 'due' }];
  const fullFieldHlc = { title: '1765000000000-0002-dev1', priorityCode: '1765000000000-0002-dev1' };

  driver.exec(
    `INSERT INTO records (${RECORD_COLS.join(', ')})
     VALUES (${RECORD_COLS.map(() => '?').join(', ')});`,
    [
      'rec-v1-full',
      'carnet-v1',
      'rec-v1-parent',
      'element',
      'a1',
      'Échéance fiscale migrée',
      'zoned',
      '2026-06-01T09:00:00',
      '2026-06-01T10:30:00',
      'Europe/Paris',
      'Europe/Paris',
      1_780_297_200_000,
      1_780_302_600_000,
      '2026-06-05T18:00:00',
      1_780_675_200_000,
      JSON.stringify(fullReminders),
      'en_attente',
      'important',
      JSON.stringify(fullFacets),
      JSON.stringify(fullFieldHlc),
      null,
      null,
      1,
      'user-alpha',
      'user-beta',
      1_765_000_000_001,
      1_765_000_000_555,
      '1765000000555-0001-dev1',
      1_765_100_000_000,
      'pack-2026',
      'sha256-seal-demo',
      'series-1|2026-06-01|0',
      1_765_200_000_000,
      null,
    ]
  );

  for (const [idx, prio] of (['normale', 'urgent', 'critique', 'super'] as const).entries()) {
    driver.exec(
      `INSERT INTO records (id, owner_carnet_id, title, status_code, priority_code, created_at_ms, updated_at_ms, hlc_updated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        `rec-v1-prio-${idx}`,
        'carnet-v1',
        `Élément ${prio}`,
        'active',
        prio,
        1_765_000_000_010 + idx,
        1_765_000_000_010 + idx,
        `176500000001${idx}-0000-dev1`,
      ]
    );
  }

  driver.exec(
    `INSERT INTO links (id, scope_carnet_id, source_id, target_id, relation_type, meta_json, schema_version, hlc_updated, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    ['link-v1', 'carnet-v1', 'rec-v1-full', 'rec-v1-prio-0', 'depends_on', '{}', 1, '1765000000100-0000-dev1', null]
  );
  driver.exec(
    `INSERT INTO sync_journal (op_id, hlc, device_id, actor_user_id, entity_table, entity_id, op_kind, patch_json, schema_version, pushed_mask)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
    ['op-v1', '1765000000555-0001-dev1', 'dev1', 'user-alpha', 'records', 'rec-v1-full', 'upsert_fields', '{"title":"Échéance fiscale migrée"}', 1, 0]
  );
  driver.exec(
    `INSERT INTO derived_fts (record_id, owner_carnet_id, kind, title, body_text)
     VALUES (?, ?, ?, ?, ?);`,
    ['rec-v1-full', 'carnet-v1', 'element', 'Échéance fiscale migrée', 'Description détaillée v1 Note privée conservée intacte']
  );

  driver.setUserVersion(1);
}

test('Migration réelle user_version 1 -> 2 — 0 perte sur les 34 colonnes, 9 index recréés, derived_fts opérationnel, NULL & faible', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    createPopulatedV1Database(driver);

    // Preuve que la base v1 refuse bien NULL et 'faible' avant migration
    assert.throws(
      () => insertMinimalRecord(driver, { id: 'v1-reject-null', priorityCode: null }),
      /NOT NULL constraint failed/i
    );
    assert.throws(
      () => insertMinimalRecord(driver, { id: 'v1-reject-faible', priorityCode: 'faible' }),
      /CHECK constraint failed/i
    );

    const hookCalls: Array<{ from: number; to: number; versionAtCall: number }> = [];
    const fixedNow = 1_766_000_000_000;
    const result = initializeCanonicalDatabase(driver, {
      onBeforeMigration: (from, to) => {
        hookCalls.push({ from, to, versionAtCall: driver.getUserVersion() });
      },
      now: () => fixedNow,
    });

    assert.deepEqual(hookCalls, [{ from: 1, to: 2, versionAtCall: 1 }]);
    assert.deepEqual(result, {
      quickCheckStatus: 'ok',
      previousVersion: 1,
      currentVersion: 2,
      migrated: true,
    });
    assert.equal(driver.getUserVersion(), 2);

    // Vérifier 0 perte de données sur l'ensemble des 34 colonnes
    const migratedRow = driver.queryOne<SqlRow>('SELECT * FROM records WHERE id = ?;', ['rec-v1-full']);
    assert.ok(migratedRow);
    const rec = rowToCanonicalRecord(migratedRow);
    assert.equal(rec.id, 'rec-v1-full');
    assert.equal(rec.ownerCarnetId, 'carnet-v1');
    assert.equal(rec.parentId, 'rec-v1-parent');
    assert.equal(rec.kind, 'element');
    assert.equal(rec.rankKey, 'a1');
    assert.equal(rec.title, 'Échéance fiscale migrée');
    assert.equal(rec.timeMode, 'zoned');
    assert.equal(rec.startLocal, '2026-06-01T09:00:00');
    assert.equal(rec.endLocal, '2026-06-01T10:30:00');
    assert.equal(rec.startTz, 'Europe/Paris');
    assert.equal(rec.endTz, 'Europe/Paris');
    assert.equal(rec.startUtcMs, 1_780_297_200_000);
    assert.equal(rec.endUtcMs, 1_780_302_600_000);
    assert.equal(rec.dueLocal, '2026-06-05T18:00:00');
    assert.equal(rec.dueUtcMs, 1_780_675_200_000);
    assert.equal(rec.reminders.length, 1);
    assert.equal(rec.statusCode, 'en_attente');
    assert.equal(rec.priorityCode, 'important');
    assert.deepEqual(readCoreRecordFacet(rec.facets), {
      description: 'Description détaillée v1',
      notes: 'Note privée conservée intacte',
    });
    assert.equal(rec.facets.core?.preTrashStatus, 'en_attente');
    assert.deepEqual(rec.facets.custom, { reference: 'REF-42' });
    assert.deepEqual(rec.unknownFields, { futureFlag: true });
    assert.equal(rec.createdBy, 'user-alpha');
    assert.equal(rec.updatedBy, 'user-beta');
    assert.equal(rec.createdAtMs, 1_765_000_000_001);
    assert.equal(rec.updatedAtMs, 1_765_000_000_555);
    assert.equal(rec.archivedAtMs, 1_765_100_000_000);
    assert.equal(rec.archivePackId, 'pack-2026');
    assert.equal(rec.sealedHash, 'sha256-seal-demo');
    assert.equal(rec.recurrenceOriginKey, 'series-1|2026-06-01|0');
    assert.equal(rec.trashedAtMs, 1_765_200_000_000);
    assert.equal(rec.deletedAt, null);

    // Conservation intacte des priorités v1 + tables connexes intactes
    const prioRows = driver.query<{ id: string; priority_code: string | null }>(
      `SELECT id, priority_code FROM records WHERE id LIKE 'rec-v1-prio-%' ORDER BY id ASC;`
    );
    assert.deepEqual(
      prioRows.map((r) => r.priority_code),
      ['normale', 'urgent', 'critique', 'super']
    );
    assert.equal(driver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM spaces;')?.cnt, 1);
    assert.equal(driver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM links;')?.cnt, 1);
    assert.equal(driver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM sync_journal;')?.cnt, 1);

    // Présence des 9 index exacts sur records et absence de table records_v2 orpheline
    const recordIndexes = driver
      .query<{ name: string }>(
        `SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'records' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC;`
      )
      .map((r) => r.name);
    assert.equal(recordIndexes.length, 9);
    assert.equal(
      driver.queryOne("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'records_v2';"),
      null
    );

    // Recherche FTS5 derived_fts opérationnelle après migration (insensible aux accents)
    const ftsMatches = driver.query<{ record_id: string }>(
      `SELECT record_id FROM derived_fts WHERE derived_fts MATCH ?;`,
      ['echeance']
    );
    assert.deepEqual(ftsMatches, [{ record_id: 'rec-v1-full' }]);

    // Insertion post-migration de priority_code = NULL et 'faible' via UPSERT_RECORD_SQL + recordToUpsertParams
    const mergedFacets = mergeCoreRecordFacet(rec.facets, { description: 'Description MAJ' });
    assert.equal(mergedFacets.core?.notes, 'Note privée conservée intacte');
    assert.equal(mergedFacets.core?.preTrashStatus, 'en_attente');
    assert.deepEqual(mergedFacets.custom, { reference: 'REF-42' });

    const nullPrioRecord: CanonicalRecord = {
      ...rec,
      id: 'rec-v2-null-prio',
      priorityCode: null,
      recurrenceOriginKey: null,
      facets: mergedFacets,
    };
    const faiblePrioRecord: CanonicalRecord = {
      ...rec,
      id: 'rec-v2-faible-prio',
      priorityCode: 'faible',
      recurrenceOriginKey: null,
    };
    driver.exec(UPSERT_RECORD_SQL, recordToUpsertParams(nullPrioRecord));
    driver.exec(UPSERT_RECORD_SQL, recordToUpsertParams(faiblePrioRecord));

    const nullRow = driver.queryOne<SqlRow>('SELECT * FROM records WHERE id = ?;', ['rec-v2-null-prio']);
    const faibleRow = driver.queryOne<SqlRow>('SELECT * FROM records WHERE id = ?;', ['rec-v2-faible-prio']);
    assert.ok(nullRow && faibleRow);

    const mappedNull = rowToCanonicalRecord(nullRow);
    const mappedFaible = rowToCanonicalRecord(faibleRow);
    assert.equal(mappedNull.priorityCode, null);
    assert.notEqual(mappedNull.priorityCode, 'null');
    assert.equal(mappedFaible.priorityCode, 'faible');
    assert.deepEqual(readCoreRecordFacet(mappedNull.facets), {
      description: 'Description MAJ',
      notes: 'Note privée conservée intacte',
    });
    assert.deepEqual(mappedNull.unknownFields, { futureFlag: true });

    // Vérification unitaire de VALID_PRIORITY_CODES et normalizePriorityCode
    assert.equal(VALID_PRIORITY_CODES.size, 6);
    assert.equal(normalizePriorityCode(null), null);
    assert.equal(normalizePriorityCode(undefined), null);
    assert.equal(normalizePriorityCode(''), null);
    assert.equal(normalizePriorityCode('null'), null);
    assert.equal(normalizePriorityCode('NULL'), null);
    assert.equal(normalizePriorityCode('invalide'), null);
    assert.equal(normalizePriorityCode(42), null);
    assert.equal(normalizePriorityCode('FAIBLE'), 'faible');
    assert.equal(normalizePriorityCode('  super  '), 'super');
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 8. TESTS NÉGATIFS MIGRATION 1 -> 2 (CHECK, ROLLBACK TRANSACTIONNEL, CORRUPTION & IDEMPOTENCE)
// ---------------------------------------------------------------------------

test('Tests négatifs migration 1 -> 2 — rejet CHECK, rollback atomique sur erreur, idempotence v2 et blocage base v1 corrompue', () => {
  // 8a. Rollback transactionnel si une erreur survient en cours de migration 1 -> 2
  const baseRollback = createNodeSqliteTestDriver();
  try {
    createPopulatedV1Database(baseRollback);

    const failingMigrationDriver: SqlStorageDriver = {
      exec(sql, params) {
        if (/CREATE INDEX IF NOT EXISTS idx_records_hlc/i.test(sql)) {
          throw new Error('Erreur disque simulée pendant la migration 1 -> 2');
        }
        baseRollback.exec(sql, params);
      },
      query: (sql, params) => baseRollback.query(sql, params),
      queryOne: (sql, params) => baseRollback.queryOne(sql, params),
      transaction: (fn) => baseRollback.transaction(fn),
      getUserVersion: () => baseRollback.getUserVersion(),
      setUserVersion: (v) => baseRollback.setUserVersion(v),
      quickCheck: () => baseRollback.quickCheck(),
      close: () => baseRollback.close(),
    };

    assert.throws(
      () => initializeCanonicalDatabase(failingMigrationDriver),
      /Erreur disque simulée pendant la migration 1 -> 2/
    );

    // La base reste intacte en user_version = 1 sans table records_v2 orpheline
    assert.equal(baseRollback.getUserVersion(), 1);
    assert.equal(
      baseRollback.queryOne("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'records_v2';"),
      null
    );
    assert.equal(baseRollback.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM records;')?.cnt, 5);
    assert.equal(baseRollback.quickCheck(), 'ok');

    // Une 2e tentative saine après l'échec réussit intégralement
    const recovered = initializeCanonicalDatabase(baseRollback);
    assert.equal(recovered.migrated, true);
    assert.equal(recovered.currentVersion, 2);
    assert.equal(baseRollback.getUserVersion(), 2);

    // Rejet CHECK après migration sur 'critique_invalide'
    assert.throws(
      () => insertMinimalRecord(baseRollback, { id: 'rec-post-mig-bad', priorityCode: 'critique_invalide' }),
      /CHECK constraint failed/i
    );

    // 8b. Idempotence stricte : double appel sur base déjà en v2 (0 écriture DDL destructive)
    let ddlWritesOnSecondCall = 0;
    let secondBeforeHook = false;
    const spyV2Driver: SqlStorageDriver = {
      exec(sql, params) {
        if (!/^PRAGMA\s+foreign_keys\s*=\s*OFF\s*;?$/i.test(sql.trim())) {
          ddlWritesOnSecondCall += 1;
        }
        baseRollback.exec(sql, params);
      },
      query: (sql, params) => baseRollback.query(sql, params),
      queryOne: (sql, params) => baseRollback.queryOne(sql, params),
      transaction: (fn) => baseRollback.transaction(fn),
      getUserVersion: () => baseRollback.getUserVersion(),
      setUserVersion: (v) => baseRollback.setUserVersion(v),
      quickCheck: () => baseRollback.quickCheck(),
      close: () => baseRollback.close(),
    };
    const noopResult = initializeCanonicalDatabase(spyV2Driver, {
      onBeforeMigration: () => {
        secondBeforeHook = true;
      },
    });
    assert.deepEqual(noopResult, {
      quickCheckStatus: 'ok',
      previousVersion: 2,
      currentVersion: 2,
      migrated: false,
    });
    assert.equal(secondBeforeHook, false);
    assert.equal(ddlWritesOnSecondCall, 0);
  } finally {
    baseRollback.close();
  }

  // 8c. Base v1 corrompue détectée par PRAGMA quick_check avant migration
  const corruptedV1Base = createNodeSqliteTestDriver();
  try {
    createPopulatedV1Database(corruptedV1Base);
    let beforeHookCalled = false;
    let txCount = 0;
    const corruptedV1Driver: SqlStorageDriver = {
      exec: (sql, params) => corruptedV1Base.exec(sql, params),
      query: (sql, params) => corruptedV1Base.query(sql, params),
      queryOne: (sql, params) => corruptedV1Base.queryOne(sql, params),
      transaction(fn) {
        txCount += 1;
        return corruptedV1Base.transaction(fn);
      },
      getUserVersion: () => corruptedV1Base.getUserVersion(),
      setUserVersion: (v) => corruptedV1Base.setUserVersion(v),
      quickCheck: () => 'database disk image is malformed',
      close: () => corruptedV1Base.close(),
    };

    const blocked = initializeCanonicalDatabase(corruptedV1Driver, {
      onBeforeMigration: () => {
        beforeHookCalled = true;
      },
    });
    assert.deepEqual(blocked, {
      quickCheckStatus: 'database disk image is malformed',
      previousVersion: 1,
      currentVersion: 1,
      migrated: false,
    });
    assert.equal(beforeHookCalled, false);
    assert.equal(txCount, 0);
    assert.equal(corruptedV1Base.getUserVersion(), 1);
  } finally {
    corruptedV1Base.close();
  }
});
