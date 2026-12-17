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
import type { SpaceKind } from '../contracts/store.ts';
import type { SqlStorageDriver } from '../data-engine/sqlDriver.ts';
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
    priorityCode?: string;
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
      overrides.priorityCode ?? 'normale',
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

test('DDL canonique — crée strictement les 5 structures + local_device_kv, tous les 20 index et pose user_version = 1', () => {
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
    assert.equal(driver.getUserVersion(), 1);
    assert.equal(driver.quickCheck(), 'ok');

    // PRAGMA foreign_keys = OFF exigé par ANNEXE_2 §12.1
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

    // Vérification exhaustive des 20 index explicites de ANNEXE_2 §12.1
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

    for (const prio of ['normale', 'important', 'urgent', 'critique', 'super']) {
      insertMinimalRecord(driver, { id: `rec-pr-${prio}`, priorityCode: prio });
    }
    assert.throws(
      () => insertMinimalRecord(driver, { id: 'rec-pr-bad', priorityCode: 'basse' }),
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
      previousVersion: 1,
      currentVersion: 1,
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

  // 5b. Base simulée à user_version = 0 avec table existante -> appelle onBeforeMigration(0, 1)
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
    assert.equal(res.currentVersion, 1);
    assert.equal(res.migrated, true);
    assert.equal(driverLegacy.getUserVersion(), 1);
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
