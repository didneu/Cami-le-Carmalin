/**
 * @file src/__tests__/storageRepositories.test.ts
 * @description Tests réels `node:sqlite` des dépôts canoniques (Lot 3.1.7) :
 *   - Pagination stricte `30–80` l. (`120` éléments par tranches de `50` + plafond `80`) ;
 *   - `FTS5` `derived_fts` sur fiche claire (`kind = 'tbl_planetes'`) et exclusion totale `vault_scope` ;
 *   - `Unknown-Field Pass-Through` (`futureV3Flag: { ok: true }`) sur `records`, `spaces` et fusion HLC ;
 *   - `purgeBriqueFacetZeroTrace` (`Option B`) et `deleteCarnetZeroTrace` préservant `owner_carnet_id IS NULL` ;
 *   - `links` orientés, `target_label_snapshot` (présent en clair / omis sur `vault_scope`) et `countIncomingLinks` ;
 *   - Fusion HLC + concaténation visible déterministe & idempotente sur conflit texte long `Option B` + verrou `vault_scope` ;
 *   - Isolation stricte Portée 2 `local_device_kv` (zéro écriture `sync_journal`) et handlers RPC `DataWorker`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { compareHlc, createHlcClock } from '../compute/hlc.ts';
import { generateRankKeyBetween } from '../compute/rankKey.ts';
import { generateUuidV7, isValidUuidV7 } from '../compute/uuidv7.ts';
import { nativeZipCodec } from '../compute/zipEngine.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import {
  DEFAULT_PAGE_LIMIT,
  MAX_PAGE_LIMIT,
  MIN_PAGE_LIMIT,
  buildSafeFts5MatchQuery,
  countIncomingLinks,
  deleteLinkTombstone,
  getLinksForRecord,
  getRecordById,
  getRecordByRecurrenceOriginKey,
  purgeBriqueFacetZeroTrace,
  queryRecordsPage,
  upsertLink,
  upsertRecord,
} from '../data-engine/recordsRepository.ts';
import {
  deleteCarnetZeroTrace,
  deleteDeviceKv,
  deleteSpaceTombstone,
  getDeviceKv,
  getSpaceById,
  listSpacesByKind,
  setDeviceKv,
  upsertSpace,
} from '../data-engine/spacesRepository.ts';
import {
  appendSyncOp,
  mergeFieldMapsWithHlc,
  type SyncWriteContext,
} from '../data-engine/syncJournalWriter.ts';
import {
  createDataWorkerController,
  type DataWorkerDriverLike,
} from '../data-engine/data.worker.ts';
import { createNodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function createTestContextFactory(deviceId: string = 'dev-a1', startMs: number = 1_765_000_000_000) {
  let currentMs = startMs;
  const clock = createHlcClock(deviceId, () => currentMs);
  return {
    advance(ms: number): number {
      currentMs += ms;
      return currentMs;
    },
    next(overrides: Partial<SyncWriteContext> = {}): SyncWriteContext {
      return {
        deviceId,
        hlc: clock.tick(),
        actorUserId: 'user-owner-1',
        nowMs: currentMs,
        ...overrides,
      };
    },
  };
}

// ---------------------------------------------------------------------------
// 1. PAGINATION STRICTE 30–80 LIGNES (120 ÉLÉMENTS PAR TRANCHES DE 50)
// ---------------------------------------------------------------------------

test('recordsRepository — pagination 120 éléments par tranches de 50, ordre rank_key et plafond <= 80', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    assert.equal(MIN_PAGE_LIMIT, 30);
    assert.equal(DEFAULT_PAGE_LIMIT, 50);
    assert.equal(MAX_PAGE_LIMIT, 80);

    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-pag');

    let prevRank: string | null = null;
    for (let i = 1; i <= 120; i++) {
      prevRank = generateRankKeyBetween(prevRank, null);
      upsertRecord(
        driver,
        {
          ownerCarnetId: carnetId,
          rankKey: prevRank,
          title: `Élément ${String(i).padStart(3, '0')}`,
        },
        ctxGen.next()
      );
    }

    const page1 = queryRecordsPage(driver, { ownerCarnetId: carnetId, limit: 50, offset: 0 });
    assert.equal(page1.totalCount, 120);
    assert.equal(page1.items.length, 50);
    assert.equal(page1.hasMore, true);
    assert.equal(page1.nextOffset, 50);
    assert.equal(page1.items[0].title, 'Élément 001');
    assert.equal(page1.items[49].title, 'Élément 050');

    const page2 = queryRecordsPage(driver, { ownerCarnetId: carnetId, limit: 50, offset: 50 });
    assert.equal(page2.totalCount, 120);
    assert.equal(page2.items.length, 50);
    assert.equal(page2.hasMore, true);
    assert.equal(page2.nextOffset, 100);
    assert.equal(page2.items[0].title, 'Élément 051');

    const page3 = queryRecordsPage(driver, { ownerCarnetId: carnetId, limit: 50, offset: 100 });
    assert.equal(page3.totalCount, 120);
    assert.equal(page3.items.length, 20);
    assert.equal(page3.hasMore, false);
    assert.equal(page3.nextOffset, null);

    // Tout limit > 80 demandé est strictement borné à MAX_PAGE_LIMIT (80)
    const oversized = queryRecordsPage(driver, { ownerCarnetId: carnetId, limit: 500, offset: 0 });
    assert.equal(oversized.totalCount, 120);
    assert.equal(oversized.items.length, 80);
    assert.equal(oversized.hasMore, true);
    assert.equal(oversized.nextOffset, 80);
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 2. FTS5 derived_fts HORS vault_scope, kind = 'tbl_planetes' & HORODATAGES
// ---------------------------------------------------------------------------

test('recordsRepository — FTS5 indexe une fiche claire (kind = tbl_planetes), exclut totalement vault_scope et préserve created_at_ms / updated_at_ms', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-fts', 1_765_100_000_000);

    const clearPlanet = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        kind: 'tbl_planetes',
        title: 'Étoile Polaire & Jupiter',
        facets: { notes: { text: 'Observation télescopique de la nébuleuse boréale' } },
      },
      ctxGen.next()
    );
    assert.equal(isValidUuidV7(clearPlanet.id), true);

    const otherTable = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        kind: 'tbl_oculaires',
        title: 'Oculaire Jupiter 10mm',
      },
      ctxGen.next()
    );

    const vaultSecret = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        kind: 'tbl_planetes',
        title: 'Jupiter secret chiffré',
        vaultScope: 'vault-perso',
        facets: { notes: { text: 'Code secret Jupiter nébuleuse' } },
        encryptedPayload: { alg: 'AES-GCM-256', iv: 'abc', ct: 'xyz', keyId: 'k1' },
      },
      ctxGen.next()
    );

    // Recherche FTS5 insensible aux accents + filtrage par kind = 'tbl_planetes'
    const ftsPlanetes = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      kind: 'tbl_planetes',
      searchQuery: 'etoile nebuleuse',
      limit: 30,
      offset: 0,
    });
    assert.equal(ftsPlanetes.totalCount, 1);
    assert.equal(ftsPlanetes.items[0].id, clearPlanet.id);

    // Recherche FTS5 sur 'jupiter' filtrée sur tbl_planetes ne renvoie JAMAIS la fiche vault_scope ni tbl_oculaires
    const ftsJupiter = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      kind: 'tbl_planetes',
      searchQuery: 'jupiter',
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(
      ftsJupiter.items.map((r) => r.id),
      [clearPlanet.id]
    );
    assert.notEqual(ftsJupiter.items[0].id, otherTable.id);

    // Vérification directe SQLite : ZERO entrée dans derived_fts pour la fiche vault_scope
    const vaultFtsRow = driver.queryOne<{ record_id: string }>(
      'SELECT record_id FROM derived_fts WHERE record_id = ?;',
      [vaultSecret.id]
    );
    assert.equal(vaultFtsRow, null);

    // Échappement sûr FTS5 face aux opérateurs réservés / guillemets / ponctuation
    assert.equal(buildSafeFts5MatchQuery('  "OR" NOT (etoile) -test '), '"OR"* AND "NOT"* AND "(etoile)"* AND "-test"*');
    const safeQueryRes = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      searchQuery: 'OR NOT "jupiter"',
      limit: 30,
      offset: 0,
    });
    assert.equal(Array.isArray(safeQueryRes.items), true);

    // Horodatages : created_at_ms immuable, updated_at_ms inchangé sur réindexation/synchro, mis à jour sur édition métier
    ctxGen.advance(5_000);
    const syncedNoBump = upsertRecord(
      driver,
      { id: clearPlanet.id, title: clearPlanet.title },
      ctxGen.next({ isSyncOrReindex: true })
    );
    assert.equal(syncedNoBump.createdAtMs, clearPlanet.createdAtMs);
    assert.equal(syncedNoBump.updatedAtMs, clearPlanet.updatedAtMs);

    ctxGen.advance(5_000);
    const edited = upsertRecord(
      driver,
      { id: clearPlanet.id, title: 'Étoile Polaire (mise à jour)' },
      ctxGen.next()
    );
    assert.equal(edited.createdAtMs, clearPlanet.createdAtMs);
    assert.equal(edited.updatedAtMs > clearPlanet.updatedAtMs, true);

    // Passage d'une fiche claire vers vault_scope purge immédiatement son ancienne entrée derived_fts
    const movedToVault = upsertRecord(
      driver,
      { id: clearPlanet.id, vaultScope: 'vault-perso' },
      ctxGen.next()
    );
    assert.equal(movedToVault.vaultScope, 'vault-perso');
    assert.equal(
      driver.queryOne('SELECT record_id FROM derived_fts WHERE record_id = ?;', [clearPlanet.id]),
      null
    );
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 3. UNKNOWN-FIELD PASS-THROUGH (RECORDS, SPACES & FUSION HLC)
// ---------------------------------------------------------------------------

test('Unknown-Field Pass-Through — futureV3Flag: { ok: true } survit intact aux mises à jour records, spaces et mergeFieldMapsWithHlc', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-uf');

    const createdRec = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        title: 'Fiche v3 future',
        facets: {
          etats: { stateId: 'en_cours' },
          future_brique_v3: { futureV3Flag: { ok: true } },
        },
        unknownFields: { futureV3Flag: { ok: true } },
      },
      ctxGen.next()
    );

    // Mise à jour ultérieure ne connaissant pas `futureV3Flag` ni `future_brique_v3`
    const updatedRec = upsertRecord(
      driver,
      {
        id: createdRec.id,
        title: 'Fiche v3 renommée',
        facets: { etats: { stateId: 'valide' } },
      },
      ctxGen.next()
    );
    assert.equal(updatedRec.title, 'Fiche v3 renommée');
    assert.deepEqual(updatedRec.unknownFields, { futureV3Flag: { ok: true } });
    assert.deepEqual(updatedRec.facets.future_brique_v3, { futureV3Flag: { ok: true } });
    assert.deepEqual(updatedRec.facets.etats, { stateId: 'valide' });

    const reloadedRec = getRecordById(driver, createdRec.id);
    assert.deepEqual(reloadedRec?.unknownFields, { futureV3Flag: { ok: true } });
    assert.deepEqual(reloadedRec?.facets.future_brique_v3, { futureV3Flag: { ok: true } });

    // Idem sur `spaces`
    const space = upsertSpace(
      driver,
      {
        id: carnetId,
        kind: 'carnet',
        name: 'Mon Carnet',
        payload: { enabledModules: ['etats'], futureV3Flag: { ok: true } },
        unknownFields: { futureTopFlag: { ok: true } },
      },
      ctxGen.next()
    );
    const updatedSpace = upsertSpace(
      driver,
      { id: space.id, kind: 'carnet', name: 'Mon Carnet v2', payload: { colorTone: '3' } },
      ctxGen.next()
    );
    assert.deepEqual(updatedSpace.payload.futureV3Flag, { ok: true });
    assert.deepEqual(updatedSpace.unknownFields, { futureTopFlag: { ok: true } });
    assert.equal(getSpaceById(driver, space.id)?.name, 'Mon Carnet v2');

    // Fusion HLC : un patch contenant `undefined` ou `null` sur une clé inconnue ne l'écrase JAMAIS
    const mergeRes = mergeFieldMapsWithHlc(
      { title: 'Local', futureV3Flag: { ok: true }, facets: { future_brique: { keep: 1 } } },
      { title: '1765000000000-0000-devA' },
      { title: 'Distant', futureV3Flag: null, unknownExtra: undefined },
      '1765000005000-0000-devB'
    );
    assert.equal(mergeRes.merged.title, 'Distant');
    assert.deepEqual(mergeRes.merged.futureV3Flag, { ok: true });
    assert.deepEqual((mergeRes.merged.facets as Record<string, unknown>).future_brique, { keep: 1 });
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 4. PURGE CHIRURGICALE OPTION B & PRÉSERVATION DES RÉFÉRENTIELS TRANSVERSAUX
// ---------------------------------------------------------------------------

test('purgeBriqueFacetZeroTrace (Option B) & deleteCarnetZeroTrace — retire facets.etats sans altérer facets.priorites ni owner_carnet_id IS NULL', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const otherCarnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-purge');

    upsertSpace(driver, { id: carnetId, kind: 'carnet', name: 'Carnet Principal' }, ctxGen.next());
    upsertSpace(driver, { id: otherCarnetId, kind: 'carnet', name: 'Autre Carnet' }, ctxGen.next());

    // Entité transversale (owner_carnet_id IS NULL) sanctuarisée
    const person = upsertRecord(
      driver,
      { ownerCarnetId: null, kind: 'person_physical', title: 'Camille Dupont' },
      ctxGen.next()
    );
    const otherPerson = upsertRecord(
      driver,
      { ownerCarnetId: null, kind: 'person_legal', title: 'Atelier Nord' },
      ctxGen.next()
    );
    // Lien purement transversal (scope_carnet_id IS NULL)
    const transversalLink = upsertLink(
      driver,
      { scopeCarnetId: null, sourceId: person.id, targetId: otherPerson.id, relationType: 'affiliation' },
      ctxGen.next()
    );

    // 3 fiches dans carnetId (active, archivée, Corbeille) ayant facets.etats ET facets.priorites
    const rActive = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        title: 'Élément actif',
        facets: { etats: { stateId: 'en_cours' }, priorites: { level: 'urgent' } },
      },
      ctxGen.next()
    );
    const rArchived = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        title: 'Élément archivé',
        archivedAtMs: 1_765_000_000_000,
        facets: { etats: { stateId: 'clos' }, priorites: { level: 'normale' } },
      },
      ctxGen.next()
    );
    const rTrashed = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        title: 'Élément en corbeille',
        statusCode: 'supprime',
        trashedAtMs: 1_765_000_000_000,
        facets: { etats: { stateId: 'brouillon' }, priorites: { level: 'important' } },
      },
      ctxGen.next()
    );
    // Fiche d'un autre Carnet (ne doit pas être touchée)
    const rOther = upsertRecord(
      driver,
      { ownerCarnetId: otherCarnetId, title: 'Hors périmètre', facets: { etats: { stateId: 'ok' } } },
      ctxGen.next()
    );

    // Index dérivés pour etats et priorites
    driver.exec(
      'INSERT INTO derived_field_values (owner_carnet_id, field_key, record_id, val_text) VALUES (?, ?, ?, ?);',
      [carnetId, 'etats.stateId', rActive.id, 'en_cours']
    );
    driver.exec(
      'INSERT INTO derived_field_values (owner_carnet_id, field_key, record_id, val_text) VALUES (?, ?, ?, ?);',
      [carnetId, 'priorites.level', rActive.id, 'urgent']
    );

    // Lien scopé carnetId vers l'entité transversale
    upsertLink(
      driver,
      { scopeCarnetId: carnetId, sourceId: rActive.id, targetId: person.id, relationType: 'actor' },
      ctxGen.next()
    );

    // Purge Option B de `etats`
    const purgeEtats = purgeBriqueFacetZeroTrace(driver, carnetId, 'etats', ctxGen.next());
    assert.equal(purgeEtats.purgedRecordsCount, 3);
    assert.equal(purgeEtats.purgedDerivedCount, 1);
    assert.equal(purgeEtats.purgedLinksCount, 0);

    for (const id of [rActive.id, rArchived.id, rTrashed.id]) {
      const rec = getRecordById(driver, id);
      assert.ok(rec);
      assert.equal('etats' in rec.facets, false, `facets.etats doit être physiquement supprimée sur ${id}`);
      assert.equal('priorites' in rec.facets, true, `facets.priorites doit être préservée sur ${id}`);
    }
    assert.deepEqual(getRecordById(driver, rOther.id)?.facets.etats, { stateId: 'ok' });

    // `derived_field_values` : etats purgé, priorites intact
    const remainingDfv = driver.query<{ field_key: string }>(
      'SELECT field_key FROM derived_field_values WHERE owner_carnet_id = ?;',
      [carnetId]
    );
    assert.deepEqual(remainingDfv, [{ field_key: 'priorites.level' }]);

    // Journal sync_journal contient `purge_brique_facet`
    const purgeOp = driver.queryOne<{ op_kind: string; patch_json: string }>(
      "SELECT op_kind, patch_json FROM sync_journal WHERE op_kind = 'purge_brique_facet' AND entity_id = ?;",
      [carnetId]
    );
    assert.ok(purgeOp);
    assert.deepEqual(JSON.parse(purgeOp.patch_json), { carnetId, briqueId: 'etats' });

    // Purge Option B de la brique transversale `acteurs` : purge le lien scopé, préserve person & transversalLink
    const purgeActeurs = purgeBriqueFacetZeroTrace(driver, carnetId, 'acteurs', ctxGen.next());
    assert.equal(purgeActeurs.purgedLinksCount, 1);
    assert.equal(getLinksForRecord(driver, rActive.id, { scopeCarnetId: carnetId }).length, 0);
    assert.ok(getRecordById(driver, person.id), 'La fiche transversale owner_carnet_id IS NULL doit rester intacte');
    assert.equal(
      getLinksForRecord(driver, person.id, { scopeCarnetId: null }).map((l) => l.id).includes(transversalLink.id),
      true
    );

    // Suppression Zéro Trace du Carnet : préserve person, otherPerson, transversalLink et otherCarnetId
    const delCarnet = deleteCarnetZeroTrace(driver, carnetId, ctxGen.next());
    assert.equal(delCarnet.deletedRecordsCount, 3);
    assert.equal(delCarnet.deletedSpace, true);
    assert.equal(getSpaceById(driver, carnetId), null);
    assert.ok(getSpaceById(driver, otherCarnetId));
    assert.ok(getRecordById(driver, person.id));
    assert.ok(getRecordById(driver, otherPerson.id));
    assert.ok(getRecordById(driver, rOther.id));
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 5. LINKS : target_label_snapshot (CLAIR vs vault_scope) & countIncomingLinks
// ---------------------------------------------------------------------------

test('recordsRepository links — target_label_snapshot présent pour cible claire, strictement omis sur vault_scope, et countIncomingLinks exact', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-links');

    const srcA = upsertRecord(driver, { ownerCarnetId: carnetId, title: 'Source A' }, ctxGen.next());
    const srcB = upsertRecord(driver, { ownerCarnetId: carnetId, title: 'Source B' }, ctxGen.next());
    const clearTarget = upsertRecord(driver, { ownerCarnetId: carnetId, title: 'Cible Claire Visible' }, ctxGen.next());
    const vaultTarget = upsertRecord(
      driver,
      { ownerCarnetId: carnetId, title: 'Titre Confidentiel Coffre', vaultScope: 'vault-secret' },
      ctxGen.next()
    );

    const linkClear1 = upsertLink(
      driver,
      { scopeCarnetId: carnetId, sourceId: srcA.id, targetId: clearTarget.id, relationType: 'rel_ref' },
      ctxGen.next()
    );
    const linkClear2 = upsertLink(
      driver,
      { scopeCarnetId: carnetId, sourceId: srcB.id, targetId: clearTarget.id, relationType: 'rel_ref' },
      ctxGen.next()
    );
    assert.equal(linkClear1.meta.targetLabelSnapshot, 'Cible Claire Visible');
    assert.equal(countIncomingLinks(driver, clearTarget.id), 2);

    // Même si un appelant tente d'injecter targetLabelSnapshot vers une cible vault_scope, il est strictement omis
    const linkVault = upsertLink(
      driver,
      {
        scopeCarnetId: carnetId,
        sourceId: srcA.id,
        targetId: vaultTarget.id,
        relationType: 'rel_secret',
        meta: { targetLabelSnapshot: 'FUITE INTERDITE', roles: ['viewer'] },
      },
      ctxGen.next()
    );
    assert.equal(linkVault.meta.targetLabelSnapshot, undefined);
    assert.equal('targetLabelSnapshot' in linkVault.meta, false);
    assert.deepEqual(linkVault.meta.roles, ['viewer']);
    assert.equal(countIncomingLinks(driver, vaultTarget.id), 1);

    // Suppression par tombstone d'un lien entrant décrémente countIncomingLinks
    assert.equal(deleteLinkTombstone(driver, linkClear2.id, ctxGen.next()), true);
    assert.equal(countIncomingLinks(driver, clearTarget.id), 1);
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 6. CONFLIT TEXTE LONG OPTION B (DÉTERMINISTE, IDEMPOTENT) & VAULT VERROUILLÉ
// ---------------------------------------------------------------------------

test('mergeFieldMapsWithHlc — conflit texte long >= 120 car. concaténé par HLC décroissant, 100 % idempotent au rejeu et différé si vault_scope verrouillé', () => {
  const localNotes =
    'Version locale rédigée hors-ligne dans le train avec tous les détails opérationnels de la réunion de cadrage trimestrielle et la liste complète des actions à vérifier demain matin.';
  const remoteNotes =
    'Version distante modifiée sur ordinateur fixe contenant le compte-rendu budgétaire consolidé, les nouvelles dates de livraison fournisseur ainsi que les arbitrages validés par la direction.';
  assert.equal(localNotes.length >= 120, true);
  assert.equal(remoteNotes.length >= 120, true);

  const separator = '--- Conflit de synchronisation : version [PC Bureau / 17-12-2026] ---';
  const localHlc = '1765000010000-0001-devMobile';
  const remoteHlc = '1765000020000-0002-devDesktop';

  // Cas 1 : remoteHlc > localHlc => version distante en haut, locale dessous
  const pass1 = mergeFieldMapsWithHlc(
    { notes: localNotes, facets: { etats: { stateId: 'local_old' } } },
    { notes: localHlc, 'facets.etats.stateId': localHlc },
    { notes: remoteNotes, facets: { etats: { stateId: 'remote_new' } } },
    remoteHlc,
    { localUnsyncedFields: ['notes'], conflictSeparator: separator, remoteOpId: 'op-remote-1' }
  );

  assert.equal(pass1.longTextConflictMerged, true);
  assert.deepEqual(pass1.longTextConflictFields, ['notes']);
  assert.equal(pass1.deferredEncryptedConflict, false);
  assert.equal((pass1.merged.facets as { etats: { stateId: string } }).etats.stateId, 'remote_new');

  const mergedText = pass1.merged.notes as string;
  const idxRemote = mergedText.indexOf(remoteNotes);
  const idxSep = mergedText.indexOf(separator);
  const idxLocal = mergedText.indexOf(localNotes);
  assert.equal(idxRemote >= 0 && idxSep > idxRemote && idxLocal > idxSep, true, 'HLC le plus récent doit être en haut');
  assert.equal(mergedText.includes('[ref:'), false, 'Aucun jeton technique [ref:...] ne doit polluer le texte visible (Arbitrage 3.2)');
  assert.equal(compareHlc(pass1.fieldHlc.notes, remoteHlc) > 0, true, 'Le HLC fusionné doit avancer strictement au-dessus de max(local, remote) (P1.4)');

  // Rejeu du même delta : 100 % idempotent (zéro double concaténation)
  const replay = mergeFieldMapsWithHlc(
    pass1.merged,
    pass1.fieldHlc,
    { notes: remoteNotes },
    remoteHlc,
    { localUnsyncedFields: ['notes'], conflictSeparator: separator, remoteOpId: 'op-remote-1' }
  );
  assert.equal(replay.longTextConflictMerged, false);
  assert.equal(replay.merged.notes, mergedText);

  // Cas 2 : localHlc > remoteHlc => version locale en haut, distante dessous (convergence symétrique)
  const symmetric = mergeFieldMapsWithHlc(
    { notes: remoteNotes },
    { notes: remoteHlc },
    { notes: localNotes },
    localHlc,
    { localUnsyncedFields: ['notes'], conflictSeparator: separator }
  );
  assert.equal(symmetric.longTextConflictMerged, true);
  assert.equal(symmetric.merged.notes, mergedText, 'Les deux appareils doivent converger vers la même chaîne exacte');
  assert.equal(symmetric.fieldHlc.notes, pass1.fieldHlc.notes, 'Les deux appareils doivent produire le même HLC fusionné (P1.4)');

  // Cas 3 : Carnet `vault_scope` verrouillé -> ne concatène jamais ni texte ni champs temporels sensibles
  const lockedRes = mergeFieldMapsWithHlc(
    {
      notes: 'CIPHERTEXT_LOCAL_BASE64',
      startLocal: '2026-12-20T09:00:00',
      encryptedPayload: { alg: 'AES-GCM-256', iv: '1', ct: 'aaa', keyId: 'k1' },
    },
    { notes: localHlc, startLocal: localHlc },
    {
      notes: 'CIPHERTEXT_REMOTE_BASE64',
      startLocal: '2026-12-25T14:00:00',
      encryptedPayload: { alg: 'AES-GCM-256', iv: '2', ct: 'bbb', keyId: 'k1' },
    },
    remoteHlc,
    { localUnsyncedFields: ['notes'], conflictSeparator: separator, isVaultLocked: true }
  );
  assert.equal(lockedRes.deferredEncryptedConflict, true);
  assert.equal(lockedRes.longTextConflictMerged, false);
  assert.equal(lockedRes.merged.notes, 'CIPHERTEXT_LOCAL_BASE64');
  assert.equal(lockedRes.merged.startLocal, '2026-12-20T09:00:00');
});

// ---------------------------------------------------------------------------
// 7. LOCAL_DEVICE_KV (ZÉRO SYNC_JOURNAL) & HANDLERS RPC DATA.WORKER
// ---------------------------------------------------------------------------

test('spacesRepository local_device_kv & DataWorker handlers — zéro entrée sync_journal pour Portée 2 et RPC fonctionnels', async () => {
  const baseDriver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(baseDriver);

    // Portée 2 : local_device_kv ne doit JAMAIS écrire dans sync_journal
    setDeviceKv(baseDriver, 'zoom_prefs', { dataScalePct: 120, uiScalePct: 100, pinchEnabled: true }, 1_765_000_000_000);
    assert.deepEqual(getDeviceKv(baseDriver, 'zoom_prefs'), { dataScalePct: 120, uiScalePct: 100, pinchEnabled: true });
    assert.equal(deleteDeviceKv(baseDriver, 'zoom_prefs'), true);
    assert.equal(getDeviceKv(baseDriver, 'zoom_prefs'), undefined);

    const syncCountAfterKv = baseDriver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM sync_journal;');
    assert.equal(syncCountAfterKv?.cnt, 0);

    // appendSyncOp rejette explicitement une table interdite
    assert.throws(
      () =>
        appendSyncOp(baseDriver, {
          hlc: '1765000000000-0000-dev1',
          deviceId: 'dev1',
          entityTable: 'local_device_kv' as unknown as 'records',
          entityId: 'k1',
          opKind: 'upsert_fields',
          patch: {},
        }),
      /Table interdite/i
    );

    // CRUD listSpacesByKind + deleteSpaceTombstone
    const ctxGen = createTestContextFactory('dev-sp');
    const s1 = upsertSpace(baseDriver, { kind: 'meta_carnet', name: 'Combiné Famille' }, ctxGen.next());
    assert.equal(listSpacesByKind(baseDriver, 'meta_carnet').length, 1);
    assert.equal(deleteSpaceTombstone(baseDriver, s1.id, ctxGen.next()), true);
    assert.equal(listSpacesByKind(baseDriver, 'meta_carnet').length, 0);

    // Intégration des handlers RPC dans createDataWorkerController
    const workerDriver: DataWorkerDriverLike = {
      exec: (sql, params) => baseDriver.exec(sql, params),
      query: (sql, params) => baseDriver.query(sql, params),
      queryOne: (sql, params) => baseDriver.queryOne(sql, params),
      transaction: (fn) => baseDriver.transaction(fn),
      getUserVersion: () => baseDriver.getUserVersion(),
      setUserVersion: (v) => baseDriver.setUserVersion(v),
      quickCheck: () => baseDriver.quickCheck(),
      close: () => {},
      writePreMigrationSnapshot: async () => 'cami_pre_migration_v0.sqlite',
      restorePreMigrationSnapshot: async () => true,
    };

    const controller = createDataWorkerController({
      openDriver: async () => workerDriver,
      postMessage: () => {},
      now: () => 1_765_200_000_000,
    });

    const initRes = await controller.handleRequest({ requestId: 'req-1', kind: 'init' });
    assert.equal(initRes.ok, true);

    const carnetId = generateUuidV7();
    const spRes = await controller.handleRequest({
      requestId: 'req-2',
      kind: 'upsert_space',
      space: {
        id: carnetId, kind: 'carnet', name: 'Carnet Worker', templateId: null,
        payload: {}, fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
      },
    });
    assert.equal(spRes.ok, true);

    const recId = generateUuidV7();
    const recRes = await controller.handleRequest({
      requestId: 'req-3',
      kind: 'upsert_record',
      record: {
        id: recId, ownerCarnetId: carnetId, parentId: null, kind: 'element', rankKey: 'a0',
        title: 'Fiche via DataWorker', timeMode: 'none', startLocal: null, endLocal: null,
        startTz: null, endTz: null, startUtcMs: null, endUtcMs: null, dueLocal: null, dueUtcMs: null,
        reminders: [], statusCode: 'active', priorityCode: 'normale',
        facets: { etats: { stateId: 'todo' }, priorites: { level: 'urgent' } },
        fieldHlc: {}, vaultScope: null, encryptedPayload: null, schemaVersion: 1,
        createdBy: null, updatedBy: null, createdAtMs: 1_765_200_000_000, updatedAtMs: 1_765_200_000_000,
        hlcUpdated: '', archivedAtMs: null, archivePackId: null, sealedHash: null,
        recurrenceOriginKey: null, trashedAtMs: null, deletedAt: null,
      },
    });
    assert.equal(recRes.ok, true);

    const queryRes = await controller.handleRequest({
      requestId: 'req-4',
      kind: 'query_records',
      query: { ownerCarnetId: carnetId, limit: 50, offset: 0 },
    });
    assert.equal(queryRes.ok && queryRes.kind === 'query_records' ? queryRes.page.totalCount : -1, 1);

    const linkRes = await controller.handleRequest({
      requestId: 'req-5',
      kind: 'upsert_link',
      link: {
        id: generateUuidV7(), scopeCarnetId: carnetId, sourceId: recId, targetId: recId,
        relationType: 'self_ref', meta: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
      },
    });
    assert.equal(linkRes.ok, true);

    const purgeRes = await controller.handleRequest({
      requestId: 'req-6',
      kind: 'purge_brique_facet',
      carnetId,
      briqueId: 'etats',
    });
    assert.equal(purgeRes.ok && purgeRes.kind === 'purge_brique_facet' ? purgeRes.purgedCount : -1, 1);

    // P1.1 : delete_tombstone + Option Z1 (nativeZipCodec par défaut, null explicite -> ZIP_CODEC_NOT_CONFIGURED)
    const delRecRes = await controller.handleRequest({
      requestId: 'req-7',
      kind: 'delete_tombstone',
      entityTable: 'records',
      entityId: recId,
    });
    assert.equal(delRecRes.ok && delRecRes.kind === 'delete_tombstone' ? delRecRes.entityId : '', recId);

    const controllerNoZip = createDataWorkerController({
      openDriver: async () => workerDriver,
      postMessage: () => {},
      zipCodec: null,
      now: () => 1_765_200_050_000,
    });
    await controllerNoZip.handleRequest({ requestId: 'req-nz1', kind: 'init' });
    const noCodecZip = await controllerNoZip.handleRequest({ requestId: 'req-8', kind: 'export_backup_zip' });
    assert.equal(noCodecZip.ok, false);
    assert.equal(!noCodecZip.ok ? noCodecZip.code : '', 'ZIP_CODEC_NOT_CONFIGURED');

    // Option Z1 : export/import ZIP fonctionnels sans injecter options.zipCodec + quickCheckStatus sur init
    const controllerWithZip = createDataWorkerController({
      openDriver: async () => workerDriver,
      postMessage: () => {},
      now: () => 1_765_200_100_000,
    });
    const initZipRes = await controllerWithZip.handleRequest({ requestId: 'req-z1', kind: 'init' });
    assert.equal(initZipRes.ok && initZipRes.kind === 'init' ? initZipRes.quickCheckStatus : '', 'ok');

    const expRes = await controllerWithZip.handleRequest({ requestId: 'req-z2', kind: 'export_backup_zip' });
    assert.equal(expRes.ok, true);
    if (expRes.ok && expRes.kind === 'export_backup_zip') {
      assert.ok(expRes.zipBytes.byteLength > 50);
      const impRes = await controllerWithZip.handleRequest({
        requestId: 'req-z3',
        kind: 'import_backup_zip',
        zipBytes: expRes.zipBytes,
        mode: 'smart_merge',
      });
      assert.equal(impRes.ok, true);
    }
  } finally {
    baseDriver.close();
  }
});

// ---------------------------------------------------------------------------
// 8. RÉGRESSIONS MICRO-LOT 3.1.9 (P0.1, P0.2, P0.3)
// ---------------------------------------------------------------------------

test('Micro-lot 3.1.9 — sync_journal complet & zéro fuite vault (P0.1), field_hlc sélectif (P0.2) et purge derived_field_values deux-points (P0.3)', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const ctxGen = createTestContextFactory('dev-319');
    const carnet = upsertSpace(driver, { kind: 'carnet', name: 'Carnet 3.1.9' }, ctxGen.next());

    // P0.1 + P0.2 : création fiche claire avec champs temporels et rappels
    const created = upsertRecord(
      driver,
      {
        ownerCarnetId: carnet.id,
        title: 'Rendez-vous dentiste',
        timeMode: 'zoned',
        startLocal: '2026-12-22T10:30:00',
        startTz: 'Europe/Paris',
        startUtcMs: 1_797_931_800_000,
        dueLocal: '2026-12-22T11:30:00',
        dueUtcMs: 1_797_935_400_000,
        reminders: [{ id: 'rem-1', kind: 'relative', value: 2, unit: 'month', label: '2 mois avant' }],
        facets: { etats: { stateId: 'planifie' }, priorites: { level: 'haute' } },
      },
      ctxGen.next()
    );
    const initialTitleHlc = created.fieldHlc.title;
    const initialStartHlc = created.fieldHlc.startLocal;
    assert.ok(initialTitleHlc, 'fieldHlc.title doit être estampillé à la création');
    assert.ok(initialStartHlc, 'fieldHlc.startLocal doit être estampillé à la création');

    const firstSync = driver.queryOne<{ patch_json: string }>(
      'SELECT patch_json FROM sync_journal WHERE entity_id = ? ORDER BY hlc DESC LIMIT 1;',
      [created.id]
    );
    const firstPatch = JSON.parse(firstSync!.patch_json) as Record<string, unknown>;
    assert.equal(firstPatch.timeMode, 'zoned');
    assert.equal(firstPatch.startLocal, '2026-12-22T10:30:00');
    assert.equal(firstPatch.dueLocal, '2026-12-22T11:30:00');
    assert.equal(Array.isArray(firstPatch.reminders) && firstPatch.reminders.length === 1, true);

    // P0.2 : mise à jour du seul statusCode -> fieldHlc.title et fieldHlc.startLocal restent intacts !
    const updated = upsertRecord(
      driver,
      {
        id: created.id,
        ownerCarnetId: carnet.id,
        title: created.title,
        timeMode: created.timeMode,
        startLocal: created.startLocal,
        startTz: created.startTz,
        startUtcMs: created.startUtcMs,
        dueLocal: created.dueLocal,
        dueUtcMs: created.dueUtcMs,
        reminders: created.reminders,
        statusCode: 'termine',
        facets: created.facets,
      },
      ctxGen.next()
    );
    assert.equal(updated.fieldHlc.title, initialTitleHlc, 'fieldHlc.title ne doit pas être écrasé si title est inchangé');
    assert.equal(updated.fieldHlc.startLocal, initialStartHlc, 'fieldHlc.startLocal ne doit pas être écrasé si startLocal est inchangé');
    assert.equal(compareHlc(updated.fieldHlc.statusCode, initialTitleHlc) > 0, true, 'fieldHlc.statusCode doit avancer');

    // P0.1 : fiche vault_scope -> sync_journal contient encryptedPayload et zéro fuite en clair
    const secretRec = upsertRecord(
      driver,
      {
        ownerCarnetId: carnet.id,
        title: 'TITRE_SECRET_INTERDIT',
        startLocal: '2026-12-31T23:59:00',
        vaultScope: carnet.id,
        encryptedPayload: { alg: 'AES-GCM-256', iv: 'iv-1', ct: 'ct-secret', keyId: 'k-vault' },
        facets: { etats: { stateId: 'secret' } },
      },
      ctxGen.next()
    );
    const vaultSync = driver.queryOne<{ patch_json: string }>(
      'SELECT patch_json FROM sync_journal WHERE entity_id = ? ORDER BY hlc DESC LIMIT 1;',
      [secretRec.id]
    );
    assert.equal(vaultSync!.patch_json.includes('TITRE_SECRET_INTERDIT'), false);
    assert.equal(vaultSync!.patch_json.includes('2026-12-31'), false);
    const vaultPatch = JSON.parse(vaultSync!.patch_json) as Record<string, unknown>;
    assert.deepEqual(vaultPatch.encryptedPayload, { alg: 'AES-GCM-256', iv: 'iv-1', ct: 'ct-secret', keyId: 'k-vault' });

    // P0.3 : purgeBriqueFacetZeroTrace purge aussi la syntaxe `briqueId:fieldId` dans derived_field_values
    driver.exec(
      `INSERT INTO derived_field_values (owner_carnet_id, field_key, record_id, val_text)
       VALUES (?, 'etats:stateId', ?, 'planifie'),
              (?, 'priorites:level', ?, 'haute');`,
      [carnet.id, created.id, carnet.id, created.id]
    );
    purgeBriqueFacetZeroTrace(driver, carnet.id, 'etats', ctxGen.next());
    const remainingDfv = driver.query<{ field_key: string }>(
      'SELECT field_key FROM derived_field_values WHERE record_id = ?;',
      [created.id]
    );
    assert.deepEqual(remainingDfv.map((r) => r.field_key), ['priorites:level']);
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 9. MOTEUR 3 VOIES queryRecordsPage (I.3) & TRI PRIORITÉ MÉTIER
// ---------------------------------------------------------------------------

test('queryRecordsPage (4.1a.6a I.3) — 3 voies (FTS5, booléen RAM, vault déverrouillé), filtres riches, tri priorité & pagination', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetA = generateUuidV7();
    const carnetB = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-q3');

    const rImpot = upsertRecord(driver, {
      ownerCarnetId: carnetA, title: 'Déclaration impôt revenus', statusCode: 'active', priorityCode: 'urgent',
      dueLocal: '2026-05-15', dueUtcMs: Date.parse('2026-05-15T12:00:00Z'),
      reminders: [{ id: 'rem-imp', kind: 'relative', value: 2, unit: 'day', label: '2j' }],
      facets: {
        core: { description: 'Dossier fiscal annuel', notes: 'Préparer justificatifs' },
        categories: { categoryId: 'cat-fiscal' },
        recurrences: { rule: { frequency: 'yearly', interval: 1 } },
      },
    }, ctxGen.next());
    const rUrssaf = upsertRecord(driver, {
      ownerCarnetId: carnetA, title: 'Cotisation URSSAF trimestre', statusCode: 'en_attente', priorityCode: 'faible',
      dueLocal: '2026-05-20', dueUtcMs: Date.parse('2026-05-20T12:00:00Z'),
      facets: {
        core: { description: 'À régler avant échéance', notes: 'Compte pro' },
        categories: { categoryIds: ['cat-fiscal', 'cat-pro'] },
      },
    }, ctxGen.next());
    const rImpotPaye = upsertRecord(driver, {
      ownerCarnetId: carnetA, title: 'Impôt foncier déjà payé', statusCode: 'termine', priorityCode: 'normale',
      dueLocal: '2026-05-10', facets: { core: { description: 'Quittance archivée' } },
    }, ctxGen.next());
    const rArchivable = upsertRecord(driver, {
      ownerCarnetId: carnetA, title: 'Dossier clos archivable', statusCode: 'archivable', priorityCode: null, dueLocal: '2026-06-01',
    }, ctxGen.next());
    const rSuper = upsertRecord(driver, {
      ownerCarnetId: carnetA, title: 'Audit critique urgentissime', statusCode: 'active', priorityCode: 'super', dueLocal: '2026-05-05',
    }, ctxGen.next());
    const rCritique = upsertRecord(driver, { ownerCarnetId: carnetA, title: 'Relance critique', statusCode: 'active', priorityCode: 'critique' }, ctxGen.next());
    const rImportant = upsertRecord(driver, { ownerCarnetId: carnetA, title: 'Suivi important', statusCode: 'active', priorityCode: 'important' }, ctxGen.next());
    const rNoPrio = upsertRecord(driver, { ownerCarnetId: carnetA, title: 'Note libre sans priorité', statusCode: 'nouveau' }, ctxGen.next());
    assert.equal(rNoPrio.priorityCode, null, 'priorityCode par défaut doit être null (I.1)');

    const rVault = upsertRecord(driver, {
      ownerCarnetId: carnetA, title: 'Impôt coffre secret', vaultScope: 'vault-main', priorityCode: null,
      facets: { core: { notes: 'Secret bancaire coffré' } },
    }, ctxGen.next());
    const rCarnetB = upsertRecord(driver, {
      ownerCarnetId: carnetB, kind: 'tbl_factures', title: 'Facture Carnet B', priorityCode: 'faible',
    }, ctxGen.next());

    // Voie 1 : recherche simple FTS5 (insensible aux accents, exclut coffre par défaut)
    const simpleFts = queryRecordsPage(driver, { ownerCarnetId: carnetA, searchQuery: 'declaration justificatifs', limit: 30, offset: 0 });
    assert.deepEqual(simpleFts.items.map((r) => r.id), [rImpot.id]);

    // Voie 2 : requête booléenne `(impot OR urssaf) -paye`
    const boolPage = queryRecordsPage(driver, {
      ownerCarnetId: carnetA, searchQuery: '(impot OR urssaf) -paye', sortBy: 'due_local', sortDirection: 'asc', limit: 30, offset: 0,
    });
    assert.equal(boolPage.totalCount, 2);
    assert.deepEqual(boolPage.items.map((r) => r.id), [rImpot.id, rUrssaf.id]);

    // Filtre excludeStatuses : masque termine et archivable
    const activeOnly = queryRecordsPage(driver, { ownerCarnetId: carnetA, excludeStatuses: ['termine', 'archivable'], limit: 30, offset: 0 });
    assert.equal(activeOnly.items.some((r) => r.id === rImpotPaye.id || r.id === rArchivable.id), false);

    // Filtre priorityFilter: ['none', 'faible']
    const prioFiltered = queryRecordsPage(driver, {
      ownerCarnetId: carnetA, priorityFilter: ['none', 'faible'], excludeStatuses: ['archivable'], limit: 30, offset: 0,
    });
    const prioIds = new Set(prioFiltered.items.map((r) => r.id));
    assert.equal(prioIds.has(rUrssaf.id) && prioIds.has(rNoPrio.id) && prioIds.has(rVault.id), true);
    assert.equal(prioIds.has(rImpot.id), false);

    // Filtre dateRange (due 2026-05-12 .. 2026-05-25)
    const datedPage = queryRecordsPage(driver, {
      ownerCarnetId: carnetA, dateRange: { field: 'due', fromIso: '2026-05-12', toIso: '2026-05-25' },
      sortBy: 'due_local', sortDirection: 'asc', limit: 30, offset: 0,
    });
    assert.deepEqual(datedPage.items.map((r) => r.id), [rImpot.id, rUrssaf.id]);

    // Tri métier priority : super > critique > urgent > important > normale > faible > NULL + pagination
    const prioPage1 = queryRecordsPage(driver, { ownerCarnetId: carnetA, excludeStatuses: ['archivable'], sortBy: 'priority', limit: 4, offset: 0 });
    assert.equal(prioPage1.totalCount, 8);
    assert.equal(prioPage1.hasMore, true);
    assert.equal(prioPage1.nextOffset, 4);
    assert.deepEqual(prioPage1.items.map((r) => r.priorityCode), ['super', 'critique', 'urgent', 'important']);
    assert.deepEqual(prioPage1.items.map((r) => r.id), [rSuper.id, rCritique.id, rImpot.id, rImportant.id]);

    const prioPage2 = queryRecordsPage(driver, { ownerCarnetId: carnetA, excludeStatuses: ['archivable'], sortBy: 'priority', limit: 4, offset: 4 });
    assert.equal(prioPage2.hasMore, false);
    assert.equal(prioPage2.nextOffset, null);
    assert.deepEqual(prioPage2.items.map((r) => r.priorityCode), ['normale', 'faible', null, null]);

    // Filtres annexes : hasReminders, onlyRecurring, categoryIds, carnetIds ([] et multi), tableId
    assert.deepEqual(queryRecordsPage(driver, { ownerCarnetId: carnetA, hasReminders: true, limit: 30, offset: 0 }).items.map((r) => r.id), [rImpot.id]);
    assert.deepEqual(queryRecordsPage(driver, { ownerCarnetId: carnetA, onlyRecurring: true, limit: 30, offset: 0 }).items.map((r) => r.id), [rImpot.id]);
    assert.equal(queryRecordsPage(driver, { ownerCarnetId: carnetA, categoryIds: ['cat-fiscal'], limit: 30, offset: 0 }).totalCount, 2);
    assert.equal(queryRecordsPage(driver, { ownerCarnetId: null, carnetIds: [], limit: 30, offset: 0 }).totalCount, 0);
    assert.deepEqual(
      queryRecordsPage(driver, { ownerCarnetId: null, carnetIds: [carnetA, carnetB], tableId: 'factures', limit: 30, offset: 0 }).items.map((r) => r.id),
      [rCarnetB.id]
    );

    // Voie 3 : coffre déverrouillé (`vaultLocked: false`) recherche en RAM sans écrire dans derived_fts
    const unlockedVaultSearch = queryRecordsPage(driver, {
      ownerCarnetId: carnetA, searchQuery: 'secret bancaire', vaultLocked: false, limit: 30, offset: 0,
    });
    assert.deepEqual(unlockedVaultSearch.items.map((r) => r.id), [rVault.id]);
    assert.equal(driver.queryOne('SELECT record_id FROM derived_fts WHERE record_id = ?;', [rVault.id]), null);
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 10. LOOKUP O(1) getRecordByRecurrenceOriginKey (I.7)
// ---------------------------------------------------------------------------

test('getRecordByRecurrenceOriginKey (I.7) — lookup indexé O(1) et retour null hors correspondance', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const otherCarnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-rec');
    const originKey = '01950000-0000-7000-8000-000000000010::2026-06-01';

    const occ = upsertRecord(driver, { ownerCarnetId: carnetId, title: 'Loyer juin 2026', recurrenceOriginKey: originKey }, ctxGen.next());
    const found = getRecordByRecurrenceOriginKey(driver, carnetId, originKey);
    assert.ok(found);
    assert.equal(found.id, occ.id);
    assert.equal(found.recurrenceOriginKey, originKey);

    const plan = driver.query<{ detail: string }>(
      'EXPLAIN QUERY PLAN SELECT * FROM records WHERE owner_carnet_id = ? AND recurrence_origin_key = ? AND deleted_at IS NULL LIMIT 1;',
      [carnetId, originKey]
    );
    assert.equal(plan.some((p) => String(p.detail).includes('idx_records_recurrence_origin')), true);

    assert.equal(getRecordByRecurrenceOriginKey(driver, otherCarnetId, originKey), null);
    assert.equal(getRecordByRecurrenceOriginKey(driver, carnetId, 'inexistante::2099-01-01'), null);
    assert.equal(getRecordByRecurrenceOriginKey(driver, carnetId, '   '), null);
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 11. upsertRecord DIFFÉRENTIEL & preserveUpdatedAtMs (I.1, I.8, I.9)
// ---------------------------------------------------------------------------

test('upsertRecord différentiel — no-op 0 ligne sync_journal, patch strict et preserveUpdatedAtMs: true', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-diff', 1_766_000_000_000);

    const created = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Vérifier chaudière',
      reminders: [{ id: 'r1', kind: 'relative', value: 15, unit: 'minute', label: '15 min' }],
      facets: { core: { description: 'Entretien annuel' } },
    }, ctxGen.next());
    assert.equal(created.priorityCode, null);

    const countSync = (): number =>
      Number(driver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM sync_journal WHERE entity_id = ?;', [created.id])?.cnt ?? 0);
    assert.equal(countSync(), 1);

    ctxGen.advance(3_000);
    const noOp = upsertRecord(driver, {
      id: created.id, title: 'Vérifier chaudière',
      reminders: [{ id: 'r1', kind: 'relative', value: 15, unit: 'minute', label: '15 min' }],
      facets: { core: { description: 'Entretien annuel' } },
    }, ctxGen.next());
    assert.equal(countSync(), 1, 'Un upsert no-op ne doit ajouter aucune ligne dans sync_journal');
    assert.equal(noOp.hlcUpdated, created.hlcUpdated);
    assert.equal(noOp.updatedAtMs, created.updatedAtMs);

    ctxGen.advance(10_000);
    const acked = upsertRecord(driver, {
      id: created.id,
      reminders: [{ id: 'r1', kind: 'relative', value: 15, unit: 'minute', label: '15 min', dismissedAtMs: 1_766_000_013_000 }],
    }, ctxGen.next(), { preserveUpdatedAtMs: true });
    assert.equal(acked.updatedAtMs, created.updatedAtMs, 'preserveUpdatedAtMs doit préserver updatedAtMs intact');
    assert.equal(countSync(), 2);

    const latestOp = driver.queryOne<{ patch_json: string }>(
      'SELECT patch_json FROM sync_journal WHERE entity_id = ? ORDER BY hlc DESC LIMIT 1;',
      [created.id]
    );
    const diffPatch = JSON.parse(latestOp!.patch_json) as Record<string, unknown>;
    assert.deepEqual(Object.keys(diffPatch), ['reminders'], 'Le patch différentiel ne doit contenir que reminders');
    assert.equal('title' in diffPatch, false);
    assert.equal('updatedAtMs' in diffPatch, false);
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 12. purgeBriqueFacetZeroTrace : priorites & ISOLATION MULTI-INSTANCES (I.4)
// ---------------------------------------------------------------------------

test('purgeBriqueFacetZeroTrace (I.4) — purge priorites (priority_code=NULL + fieldHlc) et isolation stricte multi-instances', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-i4');
    const inst1 = 'etats_personnalises:01950000-0000-7000-8000-000000000001';
    const inst2 = 'etats_personnalises:01950000-0000-7000-8000-000000000002';

    const rec = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Élément multi-briques', priorityCode: 'urgent',
      facets: { priorites: { customPriorityId: 'p-custom-1' }, [inst1]: { stateId: 'st-a' }, [inst2]: { stateId: 'st-b' } },
    }, ctxGen.next());
    driver.exec(
      `INSERT INTO derived_field_values (owner_carnet_id, field_key, record_id, val_text)
       VALUES (?, ?, ?, 'st-a'), (?, ?, ?, 'st-b');`,
      [carnetId, `${inst1}.stateId`, rec.id, carnetId, `${inst2}.stateId`, rec.id]
    );

    const purgeInst1 = purgeBriqueFacetZeroTrace(driver, carnetId, inst1, ctxGen.next());
    assert.equal(purgeInst1.purgedRecordsCount, 1);
    assert.equal(purgeInst1.purgedDerivedCount, 1);

    const afterInst1 = getRecordById(driver, rec.id)!;
    assert.equal(inst1 in afterInst1.facets, false);
    assert.deepEqual(afterInst1.facets[inst2], { stateId: 'st-b' });
    assert.equal(`facets.${inst1}.stateId` in afterInst1.fieldHlc, false);
    assert.ok(afterInst1.fieldHlc[`facets.${inst2}.stateId`]);

    const dfvAfterInst1 = driver.query<{ field_key: string }>('SELECT field_key FROM derived_field_values WHERE record_id = ?;', [rec.id]);
    assert.deepEqual(dfvAfterInst1.map((r) => r.field_key), [`${inst2}.stateId`]);

    const prioCtx = ctxGen.next();
    const purgePrio = purgeBriqueFacetZeroTrace(driver, carnetId, 'priorites', prioCtx);
    assert.equal(purgePrio.purgedRecordsCount, 1);

    const afterPrio = getRecordById(driver, rec.id)!;
    assert.equal(afterPrio.priorityCode, null);
    assert.equal('priorites' in afterPrio.facets, false);
    assert.equal(afterPrio.fieldHlc.priorityCode, prioCtx.hlc);

    const prioSync = driver.queryOne<{ patch_json: string }>(
      "SELECT patch_json FROM sync_journal WHERE entity_table = 'records' AND entity_id = ? AND hlc = ?;",
      [rec.id, prioCtx.hlc]
    );
    assert.deepEqual(JSON.parse(prioSync!.patch_json), { priorityCode: null });
  } finally {
    driver.close();
  }
});

// ---------------------------------------------------------------------------
// 13. 3 CATÉGORIES DE TESTS NÉGATIFS OBLIGATOIRES (I.3 & I.4)
// ---------------------------------------------------------------------------

test('Tests négatifs (4.1a.6a) — rejets Fail-Closed, étanchéité vault_scope verrouillé et saisies searchQuery hostiles', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-neg');
    const instKey = 'etats_personnalises:01950000-0000-7000-8000-000000000099';

    const clearRec = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Élément public standard',
      facets: { core: { description: 'Texte protégé' }, [instKey]: { stateId: 'actif' } },
    }, ctxGen.next());
    upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Dossier secret confidentiel', vaultScope: 'vault-locked-1',
      facets: { core: { notes: 'Mot de passe secret' } },
    }, ctxGen.next());

    const syncCountBefore = Number(driver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM sync_journal;')?.cnt ?? 0);

    // Catégorie 1 : Rejets Fail-Closed sans aucune altération SQLite ni sync_journal
    const forbiddenTargets = [
      'wbs', 'statuts', 'core', 'archivage',
      'tableur-impression-html', 'interactive-entities', 'etats_personnalises',
    ];
    for (const target of forbiddenTargets) {
      assert.throws(
        () => purgeBriqueFacetZeroTrace(driver, carnetId, target, ctxGen.next()),
        /VALIDATION_ERROR/,
        `La purge de "${target}" doit être rejetée Fail-Closed`
      );
    }
    const syncCountAfter = Number(driver.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM sync_journal;')?.cnt ?? 0);
    assert.equal(syncCountAfter, syncCountBefore, 'Aucune ligne sync_journal ne doit être ajoutée sur rejet Fail-Closed');
    const intactRec = getRecordById(driver, clearRec.id)!;
    assert.deepEqual(intactRec.facets.core, { description: 'Texte protégé' });
    assert.deepEqual(intactRec.facets[instKey], { stateId: 'actif' });

    // Catégorie 2 : Étanchéité vault_scope verrouillé (zéro fuite sur titre ou notes)
    const lockedRes = queryRecordsPage(driver, {
      ownerCarnetId: carnetId, searchQuery: 'secret', vaultLocked: true, limit: 30, offset: 0,
    });
    assert.equal(lockedRes.totalCount, 0);
    assert.deepEqual(lockedRes.items, []);
    assert.equal(lockedRes.vaultLocked, true);

    // Catégorie 3 : Saisies invalides / injections SQL & FTS5 sur searchQuery -> 0 erreur SQLite
    for (const badQuery of ['(((" OR AND * ^', 'test" OR 1=1 --', '((( OR AND )))', "'; DROP TABLE records; --"]) {
      const res = queryRecordsPage(driver, { ownerCarnetId: carnetId, searchQuery: badQuery, limit: 30, offset: 0 });
      assert.equal(Array.isArray(res.items), true);
      assert.equal(res.totalCount >= 0, true);
    }
    assert.ok(getRecordById(driver, clearRec.id), 'La table records doit rester 100 % intacte après saisies hostiles');
  } finally {
    driver.close();
  }
});

test('Audit 4.1a — P0.2 purgeBriqueFacetZeroTrace & removePayloadKeys nettoient spaces.payload sans briser Pass-Through', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-p02');
    const inst1 = 'etats_personnalises:01950000-0000-7000-8000-000000000011';
    const inst2 = 'etats_personnalises:01950000-0000-7000-8000-000000000022';

    upsertSpace(driver, {
      id: carnetId,
      kind: 'carnet',
      name: 'Carnet Zéro Trace',
      payload: {
        enabledModules: [inst1, inst2],
        [inst1]: { instanceLabel: 'Pipeline 1', states: ['A'] },
        [inst2]: { instanceLabel: 'Pipeline 2', states: ['B'] },
        futureV3Flag: 'conserver-intact',
      },
      unknownFields: { futureRootProp: 42 },
    }, ctxGen.next());

    upsertRecord(driver, {
      ownerCarnetId: carnetId,
      title: 'Fiche test',
      facets: { [inst1]: { stateId: 'A' }, [inst2]: { stateId: 'B' } },
    }, ctxGen.next());

    purgeBriqueFacetZeroTrace(driver, carnetId, inst1, ctxGen.next());

    const afterPurge = getSpaceById(driver, carnetId)!;
    assert.equal(inst1 in afterPurge.payload, false, 'spaces.payload[inst1] doit être supprimé Zéro Trace');
    assert.equal(`payload.${inst1}` in afterPurge.fieldHlc, false, 'fieldHlc[payload.inst1] doit être supprimé');
    assert.deepEqual(afterPurge.payload[inst2], { instanceLabel: 'Pipeline 2', states: ['B'] });
    assert.equal(afterPurge.payload.futureV3Flag, 'conserver-intact');
    assert.deepEqual(afterPurge.unknownFields, { futureRootProp: 42 });

    upsertSpace(
      driver,
      { id: carnetId, kind: 'carnet', name: 'Carnet Zéro Trace', payload: { enabledModules: [] } },
      ctxGen.next(),
      { removePayloadKeys: [inst2, '__unknown_fields__'] }
    );
    const afterRemove = getSpaceById(driver, carnetId)!;
    assert.equal(inst2 in afterRemove.payload, false);
    assert.equal(afterRemove.payload.futureV3Flag, 'conserver-intact');
    assert.deepEqual(afterRemove.unknownFields, { futureRootProp: 42 });
  } finally {
    driver.close();
  }
});

test('Audit 4.1a — P1.2/1A (searchMode regex, searchCaseSensitive, sortBy facet) et P2.2 (upsertLink différentiel)', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-p12');

    const r1 = upsertRecord(driver, {
      ownerCarnetId: carnetId,
      title: 'FAC-2026-001 Facture EDF',
      facets: { finance: { amountCents: 3000 } },
    }, ctxGen.next());
    const r2 = upsertRecord(driver, {
      ownerCarnetId: carnetId,
      title: 'fac-2026-002 facture edf',
      facets: { finance: { amountCents: 1000 } },
    }, ctxGen.next());
    const r3 = upsertRecord(driver, {
      ownerCarnetId: carnetId,
      title: 'Note sans montant',
      facets: {},
    }, ctxGen.next());

    const csPage = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      searchQuery: 'EDF',
      searchCaseSensitive: true,
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(csPage.items.map((r) => r.id), [r1.id]);

    const rxCs = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      searchQuery: '^FAC-2026-[0-9]{3}',
      searchMode: 'regex',
      searchCaseSensitive: true,
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(rxCs.items.map((r) => r.id), [r1.id]);

    const rxCi = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      searchQuery: '^FAC-2026-[0-9]{3}',
      searchMode: 'regex',
      searchCaseSensitive: false,
      limit: 30,
      offset: 0,
    });
    assert.equal(rxCi.totalCount, 2);

    const rxEvil = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      searchQuery: '(a+)+$',
      searchMode: 'regex',
      limit: 30,
      offset: 0,
    });
    assert.equal(rxEvil.totalCount, 0);

    const sortedAsc = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      sortBy: 'facet',
      sortFacetKey: 'finance.amountCents',
      sortDirection: 'asc',
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(sortedAsc.items.map((r) => r.id), [r2.id, r1.id, r3.id]);

    const sortedDesc = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      sortBy: 'facet',
      sortFacetKey: 'finance.amountCents',
      sortDirection: 'desc',
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(sortedDesc.items.map((r) => r.id), [r1.id, r2.id, r3.id]);

    const link = upsertLink(driver, {
      scopeCarnetId: carnetId,
      sourceId: r1.id,
      targetId: r2.id,
      relationType: 'depends_on',
    }, ctxGen.next());
    const countBefore = Number(
      driver.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM sync_journal WHERE entity_table = 'links';")?.cnt ?? 0
    );
    upsertLink(driver, {
      id: link.id,
      scopeCarnetId: carnetId,
      sourceId: r1.id,
      targetId: r2.id,
      relationType: 'depends_on',
    }, ctxGen.next());
    const countAfter = Number(
      driver.queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM sync_journal WHERE entity_table = 'links';")?.cnt ?? 0
    );
    assert.equal(countAfter, countBefore, 'upsertLink no-op ne doit pas dupliquer sync_journal');
  } finally {
    driver.close();
  }
});

test('Prompt 2 — tri end_local ASC/DESC (nulls en fin) & filtre critique_dynamic sur start, end et custom:date_controle', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-p2', 1_778_000_000_000);
    const nowMs = new Date(2026, 4, 15, 12, 0, 0).getTime();

    const eEarly = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Fin tôt', statusCode: 'active', priorityCode: 'urgent',
      startLocal: '2026-05-10', startUtcMs: new Date(2026, 4, 10, 9, 0, 0).getTime(),
      endLocal: '2026-05-12', endUtcMs: new Date(2026, 4, 12, 18, 0, 0).getTime(),
      facets: { custom: { date_controle: '2026-05-20' } },
    }, ctxGen.next());
    ctxGen.advance(2_000);
    const eTieOld = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Fin égale ancien', statusCode: 'active', priorityCode: 'urgent',
      startLocal: '2026-05-15',
      endLocal: '2026-05-18',
      facets: { custom: { date_controle: '2026-05-22' } },
    }, ctxGen.next());
    ctxGen.advance(2_000);
    const eTieNew = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Fin égale récent', statusCode: 'active', priorityCode: 'urgent',
      startLocal: '2026-05-20',
      endLocal: '2026-05-18',
      facets: { custom: { date_controle: '2026-05-11' } },
    }, ctxGen.next());
    ctxGen.advance(2_000);
    const eNullEnd = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Sans fin mais contrôle échu horodaté', statusCode: 'active', priorityCode: 'urgent',
      startLocal: '2026-05-12',
      endLocal: null,
      facets: { custom: { date_controle: '2026-05-15T09:00:00' } },
    }, ctxGen.next());
    const eDonePast = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Terminé en retard', statusCode: 'termine', priorityCode: 'urgent',
      startLocal: '2026-05-01', startUtcMs: new Date(2026, 4, 1, 9, 0, 0).getTime(),
      endLocal: '2026-05-02', endUtcMs: new Date(2026, 4, 2, 18, 0, 0).getTime(),
      facets: { custom: { date_controle: '2026-05-01' } },
    }, ctxGen.next());
    const eSuperPast = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Super en retard', statusCode: 'active', priorityCode: 'super',
      startLocal: '2026-05-01',
      endLocal: '2026-05-03',
      facets: { custom: { date_controle: '2026-05-01' } },
    }, ctxGen.next());
    const eExplicitCrit = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Critique explicite futur', statusCode: 'active', priorityCode: 'critique',
      startLocal: '2026-05-30',
      endLocal: '2026-05-30',
      facets: { custom: { date_controle: '2026-05-30' } },
    }, ctxGen.next());

    const endAsc = queryRecordsPage(driver, {
      ownerCarnetId: carnetId, excludeStatuses: ['termine'], sortBy: 'end_local', sortDirection: 'asc', limit: 30, offset: 0,
    });
    assert.deepEqual(endAsc.items.map((r) => r.id), [eSuperPast.id, eEarly.id, eTieNew.id, eTieOld.id, eExplicitCrit.id, eNullEnd.id]);

    const endDesc = queryRecordsPage(driver, {
      ownerCarnetId: carnetId, excludeStatuses: ['termine'], sortBy: 'end_local', sortDirection: 'desc', limit: 30, offset: 0,
    });
    assert.deepEqual(endDesc.items.map((r) => r.id), [eExplicitCrit.id, eTieNew.id, eTieOld.id, eEarly.id, eSuperPast.id, eNullEnd.id]);

    const critStart = queryRecordsPage(driver, {
      ownerCarnetId: carnetId, priorityFilter: ['critique_dynamic'], primaryDateField: 'start', nowUtcMs: nowMs, limit: 30, offset: 0,
    });
    assert.deepEqual(new Set(critStart.items.map((r) => r.id)), new Set([eEarly.id, eNullEnd.id, eExplicitCrit.id]));
    assert.equal(critStart.items.some((r) => r.id === eDonePast.id || r.id === eSuperPast.id), false);

    const critEnd = queryRecordsPage(driver, {
      ownerCarnetId: carnetId, priorityFilter: ['critique_dynamic'], primaryDateField: 'end', nowUtcMs: nowMs, limit: 30, offset: 0,
    });
    assert.deepEqual(new Set(critEnd.items.map((r) => r.id)), new Set([eEarly.id, eExplicitCrit.id]));

    const critCustom = queryRecordsPage(driver, {
      ownerCarnetId: carnetId, priorityFilter: ['critique_dynamic'], primaryDateField: 'custom:date_controle', nowUtcMs: nowMs, limit: 30, offset: 0,
    });
    assert.deepEqual(new Set(critCustom.items.map((r) => r.id)), new Set([eTieNew.id, eNullEnd.id, eExplicitCrit.id]));
    assert.equal(critCustom.totalCount, 3);
    assert.equal(critCustom.items.some((r) => r.id === eDonePast.id || r.id === eEarly.id), false);

    const critCustomPlusUrgent = queryRecordsPage(driver, {
      ownerCarnetId: carnetId, priorityFilter: ['critique_dynamic', 'urgent'], primaryDateField: 'custom:date_controle', nowUtcMs: nowMs, limit: 30, offset: 0,
    });
    assert.deepEqual(new Set(critCustomPlusUrgent.items.map((r) => r.id)), new Set([eEarly.id, eTieNew.id, eNullEnd.id, eDonePast.id, eExplicitCrit.id, eTieOld.id]));
  } finally {
    driver.close();
  }
});

test('recordsRepository — tie-breaker rank_key ASC identique en SQLite et en RAM pour même start_local', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const carnetId = generateUuidV7();
    const ctxGen = createTestContextFactory('dev-rank-tie');

    // ID créé en premier avec rankKey plus grand ('b0'), ID créé en second avec rankKey plus petit ('a0')
    const recRankB = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Même date rang b0', rankKey: 'b0',
      startLocal: '2026-07-10', facets: { custom: { groupe: 'G1' } },
    }, ctxGen.next());
    const recRankA = upsertRecord(driver, {
      ownerCarnetId: carnetId, title: 'Même date rang a0', rankKey: 'a0',
      startLocal: '2026-07-10', facets: { custom: { groupe: 'G1' } },
    }, ctxGen.next());

    const sqlOrder = queryRecordsPage(driver, {
      ownerCarnetId: carnetId, sortBy: 'start_local', sortDirection: 'asc', limit: 30, offset: 0,
    }).items.map((r) => r.id);
    const ramFacetOrder = queryRecordsPage(driver, {
      ownerCarnetId: carnetId, sortBy: 'facet', sortFacetKey: 'custom:groupe', sortDirection: 'asc', limit: 30, offset: 0,
    }).items.map((r) => r.id);

    assert.deepEqual(sqlOrder, [recRankA.id, recRankB.id]);
    assert.deepEqual(ramFacetOrder, [recRankA.id, recRankB.id]);
  } finally {
    driver.close();
  }
});
