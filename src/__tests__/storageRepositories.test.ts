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

