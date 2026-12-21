/**
 * @file src/__tests__/crdtFieldMerger.test.ts
 * @description Tests unitaires et d'intégration SQLite du moteur CRDT HLC (`hlcFieldMerger.ts`),
 *   des ré-exports & opérations `syncJournalWriter.ts` et du patch strictement différentiel
 *   Niveau 2 de `spacesRepository.ts` (Sous-tranche `4.1a.5`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { JsonObject, JsonValue } from '../contracts/core.ts';
import { compareHlc, createHlcClock } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import {
  KNOWN_NULLABLE_SCHEMA_KEYS,
  LEVEL2_MERGEABLE_SPACE_MAPS,
  computeDifferentialPatch,
  deepJsonEqual,
  flattenSpacePayloadForHlc,
  mergeFieldMapsWithHlc,
  mergeSpacePayloadWithHlc,
  unflattenSpacePayloadFromHlc,
} from '../data-engine/hlcFieldMerger.ts';
import {
  KNOWN_NULLABLE_SCHEMA_KEYS as REEXPORTED_NULLABLE_KEYS,
  LEVEL2_MERGEABLE_SPACE_MAPS as REEXPORTED_LEVEL2_MAPS,
  compactSyncJournal,
  computeDifferentialPatch as reexportedDiffPatch,
  mergeFieldMapsWithHlc as reexportedMergeFields,
  mergeSpacePayloadWithHlc as reexportedMergePayload,
  readSyncOpsSince,
  type SyncWriteContext,
} from '../data-engine/syncJournalWriter.ts';
import { getSpaceById, upsertSpace } from '../data-engine/spacesRepository.ts';
import { createNodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function createCtxFactory(deviceId: string = 'devA', startMs: number = 1_766_000_000_000) {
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
// 1. RÉ-EXPORTS RÉTROCOMPATIBLES & FUSION CONCURRENTE NIVEAU 2 (4 MAPS)
// ---------------------------------------------------------------------------

test('syncJournalWriter ré-exporte les symboles publics de hlcFieldMerger sans rupture', () => {
  assert.equal(REEXPORTED_NULLABLE_KEYS, KNOWN_NULLABLE_SCHEMA_KEYS);
  assert.equal(REEXPORTED_LEVEL2_MAPS, LEVEL2_MERGEABLE_SPACE_MAPS);
  assert.equal(reexportedMergeFields, mergeFieldMapsWithHlc);
  assert.equal(reexportedMergePayload, mergeSpacePayloadWithHlc);
  assert.equal(reexportedDiffPatch, computeDifferentialPatch);
  assert.deepEqual(
    [...LEVEL2_MERGEABLE_SPACE_MAPS].sort(),
    ['acl', 'categoryOverrides', 'device_profiles', 'dismissedDuplicatePairs']
  );
});

test('mergeSpacePayloadWithHlc — fusion concurrente 2 appareils sur les 4 maps Niveau 2 + arbitrage LWW & tombstone', () => {
  const hlc1 = '1766000010000-0001-devA';
  const hlc2 = '1766000020000-0001-devB';
  const hlc3 = '1766000030000-0001-devA';
  const hlcTieLow = '1766000040000-0001-devA';
  const hlcTieHigh = '1766000040000-0001-devZ';
  const hlcDelete = '1766000050000-0001-devB';

  const localPayload: JsonObject = {
    theme: 'dark',
    device_profiles: {
      profA: { label: 'PC Bureau', density: 'compact' },
    },
    acl: {
      'user-a': { role: 'editor' },
    },
    categoryOverrides: {
      'carnet-1': 'Perso',
    },
    dismissedDuplicatePairs: {
      'rec1::rec2': { dismissedAtMs: 1_766_000_010_000 },
    },
  };
  const localHlc = {
    'payload.theme': hlc1,
    'payload.device_profiles.profA': hlc1,
    'payload.acl.user-a': hlc1,
    'payload.categoryOverrides.carnet-1': hlc1,
    'payload.dismissedDuplicatePairs.rec1::rec2': hlc1,
  };

  // Appareil B modifie ses propres entrées sur les 4 maps sans connaître celles d'A
  const remotePayload: JsonObject = {
    device_profiles: {
      profB: { label: 'Mobile', density: 'comfortable' },
    },
    acl: {
      'user-b': { role: 'viewer' },
    },
    categoryOverrides: {
      'carnet-2': 'Pro',
    },
    dismissedDuplicatePairs: {
      'rec3::rec4': { dismissedAtMs: 1_766_000_020_000 },
    },
  };

  const merged = mergeSpacePayloadWithHlc(localPayload, localHlc, remotePayload, hlc2);
  assert.deepEqual(merged.payload.device_profiles, {
    profA: { label: 'PC Bureau', density: 'compact' },
    profB: { label: 'Mobile', density: 'comfortable' },
  });
  assert.deepEqual(merged.payload.acl, {
    'user-a': { role: 'editor' },
    'user-b': { role: 'viewer' },
  });
  assert.deepEqual(merged.payload.categoryOverrides, {
    'carnet-1': 'Perso',
    'carnet-2': 'Pro',
  });
  assert.deepEqual(merged.payload.dismissedDuplicatePairs, {
    'rec1::rec2': { dismissedAtMs: 1_766_000_010_000 },
    'rec3::rec4': { dismissedAtMs: 1_766_000_020_000 },
  });
  assert.equal(merged.fieldHlc['payload.device_profiles.profA'], hlc1);
  assert.equal(merged.fieldHlc['payload.device_profiles.profB'], hlc2);

  // Arbitrage LWW sur une même sous-clé : HLC ancien ignoré, HLC plus récent puis tie-breaker deviceId gagnent
  const staleUpdate = mergeSpacePayloadWithHlc(
    merged.payload,
    merged.fieldHlc,
    { device_profiles: { profB: { label: 'Obsolète' } } },
    hlc1
  );
  assert.deepEqual(
    (staleUpdate.payload.device_profiles as JsonObject).profB,
    { label: 'Mobile', density: 'comfortable' }
  );

  const newerUpdate = mergeSpacePayloadWithHlc(
    merged.payload,
    merged.fieldHlc,
    { device_profiles: { profA: { label: 'PC Bureau v2', density: 'normal' } } },
    hlc3
  );
  assert.deepEqual(
    (newerUpdate.payload.device_profiles as JsonObject).profA,
    { label: 'PC Bureau v2', density: 'normal' }
  );

  // Tie-breaker déterministe par deviceId à instant physique + compteur égaux
  const tieA = mergeSpacePayloadWithHlc(
    newerUpdate.payload,
    newerUpdate.fieldHlc,
    { acl: { 'user-a': { role: 'viewer' } } },
    hlcTieLow
  );
  const tieB = mergeSpacePayloadWithHlc(
    tieA.payload,
    tieA.fieldHlc,
    { acl: { 'user-a': { role: 'admin' } } },
    hlcTieHigh
  );
  assert.deepEqual((tieB.payload.acl as JsonObject)['user-a'], { role: 'admin' });

  // Suppression volontaire d'une entrée par tombstone `null` + rejet de résurrection obsolète
  const deleted = mergeSpacePayloadWithHlc(
    tieB.payload,
    tieB.fieldHlc,
    { device_profiles: { profA: null } },
    hlcDelete
  );
  assert.equal('profA' in (deleted.payload.device_profiles as JsonObject), false);
  assert.equal('profB' in (deleted.payload.device_profiles as JsonObject), true);
  assert.equal(deleted.fieldHlc['payload.device_profiles.profA'], hlcDelete);

  const staleResurrect = mergeSpacePayloadWithHlc(
    deleted.payload,
    deleted.fieldHlc,
    { device_profiles: { profA: { label: 'Résurrection interdite' } } },
    hlc3
  );
  assert.equal('profA' in (staleResurrect.payload.device_profiles as JsonObject), false);
});

// ---------------------------------------------------------------------------
// 2. NULLABILITÉ LÉGITIME & OPTION B TEXTES LONGS (facets.core.description / notes)
// ---------------------------------------------------------------------------

test('mergeFieldMapsWithHlc — nullabilité légitime (priorityCode, customStatusId, customPriorityId) & Option B textes longs', () => {
  const hlc1 = '1766000100000-0001-devA';
  const hlc2 = '1766000200000-0001-devB';
  const hlcTieA = '1766000300000-0001-devA';
  const hlcTieZ = '1766000300000-0001-devZ';

  assert.equal(KNOWN_NULLABLE_SCHEMA_KEYS.has('priorityCode'), true);
  assert.equal(KNOWN_NULLABLE_SCHEMA_KEYS.has('priority_code'), true);
  assert.equal(KNOWN_NULLABLE_SCHEMA_KEYS.has('facets.statuts.customStatusId'), true);
  assert.equal(KNOWN_NULLABLE_SCHEMA_KEYS.has('facets.priorites.customPriorityId'), true);

  const localObj: JsonObject = {
    priorityCode: 'urgent',
    facets: {
      statuts: { customStatusId: 'st-custom-1' },
      priorites: { customPriorityId: 'pr-custom-1' },
      core: {
        description: 'Description initiale suffisamment détaillée pour vérifier la règle Option B.',
        notes: 'Notes privées locales à préserver.',
      },
    },
  };
  const localHlc = {
    priorityCode: hlc1,
    'facets.statuts.customStatusId': hlc1,
    'facets.priorites.customPriorityId': hlc1,
    'facets.core.description': hlcTieA,
    'facets.core.notes': hlc2,
  };

  // `undefined` (ancienne version) ne doit JAMAIS effacer la valeur locale
  const passThroughUndefined = mergeFieldMapsWithHlc(
    localObj,
    localHlc,
    {
      priorityCode: undefined,
      'facets.statuts.customStatusId': undefined,
      'facets.priorites.customPriorityId': undefined,
      'facets.core.description': undefined,
      'facets.core.notes': undefined,
    },
    hlc2
  );
  assert.equal(passThroughUndefined.merged.priorityCode, 'urgent');
  assert.equal(
    ((passThroughUndefined.merged.facets as JsonObject).statuts as JsonObject).customStatusId,
    'st-custom-1'
  );
  assert.equal(
    ((passThroughUndefined.merged.facets as JsonObject).priorites as JsonObject).customPriorityId,
    'pr-custom-1'
  );
  assert.equal(
    ((passThroughUndefined.merged.facets as JsonObject).core as JsonObject).description,
    'Description initiale suffisamment détaillée pour vérifier la règle Option B.'
  );

  // `null` explicite avec HLC supérieur gagne sur les clés nullables légitimes
  const cleared = mergeFieldMapsWithHlc(
    localObj,
    localHlc,
    {
      priorityCode: null,
      'facets.statuts.customStatusId': null,
      'facets.priorites.customPriorityId': null,
    },
    hlc2
  );
  assert.equal(cleared.merged.priorityCode, null);
  assert.equal(((cleared.merged.facets as JsonObject).statuts as JsonObject).customStatusId, null);
  assert.equal(((cleared.merged.facets as JsonObject).priorites as JsonObject).customPriorityId, null);

  // Option B textes longs : HLC plus ancien n'écrase jamais ; tie-breaker deviceId supérieur ou null explicite gagne
  const staleText = mergeFieldMapsWithHlc(
    localObj,
    localHlc,
    { 'facets.core.notes': 'Ancienne version obsolète' },
    hlc1
  );
  assert.equal(
    ((staleText.merged.facets as JsonObject).core as JsonObject).notes,
    'Notes privées locales à préserver.'
  );

  const tieWinner = mergeFieldMapsWithHlc(
    localObj,
    localHlc,
    { 'facets.core.description': 'Version gagnante tie-breaker deviceZ' },
    hlcTieZ
  );
  assert.equal(
    ((tieWinner.merged.facets as JsonObject).core as JsonObject).description,
    'Version gagnante tie-breaker deviceZ'
  );

  const explicitNullDesc = mergeFieldMapsWithHlc(
    tieWinner.merged,
    tieWinner.fieldHlc,
    { 'facets.core.description': null },
    '1766000400000-0001-devB'
  );
  assert.equal(((explicitNullDesc.merged.facets as JsonObject).core as JsonObject).description, null);

  // Conflit concurrent hors-ligne sur texte long `facets.core.description` (>= 120 car.) -> concaténation idempotente
  const longLocal =
    'Version locale complète de la description du chantier incluant les cotes précises, les références matériaux et les disponibilités artisan validées hors-ligne.';
  const longRemote =
    'Version distante concurrente rédigée sur PC bureau avec le récapitulatif des devis fournisseurs, le planning de livraison et les remarques de réception finale.';
  const conflict1 = mergeFieldMapsWithHlc(
    { facets: { core: { description: longLocal } } },
    { 'facets.core.description': hlc1 },
    { 'facets.core.description': longRemote },
    hlc2,
    { localUnsyncedFields: ['facets.core.description'], remoteOpId: 'op-long-1' }
  );
  assert.equal(conflict1.longTextConflictMerged, true);
  assert.deepEqual(conflict1.longTextConflictFields, ['facets.core.description']);
  const mergedDesc = ((conflict1.merged.facets as JsonObject).core as JsonObject).description as string;
  assert.equal(mergedDesc.includes(longRemote) && mergedDesc.includes(longLocal), true);
  assert.equal(mergedDesc.indexOf(longRemote) < mergedDesc.indexOf(longLocal), true);

  const conflictReplay = mergeFieldMapsWithHlc(
    conflict1.merged,
    conflict1.fieldHlc,
    { 'facets.core.description': longRemote },
    hlc2,
    { localUnsyncedFields: ['facets.core.description'], remoteOpId: 'op-long-1' }
  );
  assert.equal(conflictReplay.longTextConflictMerged, false);
  assert.equal(((conflictReplay.merged.facets as JsonObject).core as JsonObject).description, mergedDesc);
});

// ---------------------------------------------------------------------------
// 3. spacesRepository.upsertSpace STRICTEMENT DIFFÉRENTIEL & SYNC JOURNAL
// ---------------------------------------------------------------------------

test('spacesRepository.upsertSpace — 0 op sync_journal si inchangé (ordre clés différent) et delta strict Niveau 2', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const ctxGen = createCtxFactory('dev-sp-diff');
    const spaceId = generateUuidV7();

    const created = upsertSpace(
      driver,
      {
        id: spaceId,
        kind: 'app_global_preferences',
        name: 'Préférences globales',
        payload: {
          theme: 'dark',
          nestedConfig: { alpha: 1, beta: 2 },
          device_profiles: {
            profA: { label: 'PC', density: 'compact', zoom: 100 },
            profB: { label: 'Mobile', density: 'comfortable', zoom: 110 },
          },
          acl: {
            'u-admin': { role: 'admin' },
          },
        },
      },
      ctxGen.next()
    );

    const opsAfterCreate = readSyncOpsSince(driver, null, { entityTable: 'spaces' });
    assert.equal(opsAfterCreate.length, 1);
    const initialNameHlc = created.fieldHlc.name;
    const initialProfAHlc = created.fieldHlc['payload.device_profiles.profA'];
    const initialProfBHlc = created.fieldHlc['payload.device_profiles.profB'];
    const initialAclHlc = created.fieldHlc['payload.acl.u-admin'];
    assert.ok(initialProfAHlc);
    assert.ok(initialProfBHlc);
    assert.ok(initialAclHlc);

    // Ré-enregistrer exactement le même espace avec clés d'objet dans un ordre différent -> 0 nouvelle ligne sync_journal
    ctxGen.advance(5_000);
    const noop = upsertSpace(
      driver,
      {
        id: spaceId,
        kind: 'app_global_preferences',
        name: 'Préférences globales',
        payload: {
          nestedConfig: { beta: 2, alpha: 1 },
          theme: 'dark',
          device_profiles: {
            profB: { zoom: 110, density: 'comfortable', label: 'Mobile' },
            profA: { zoom: 100, label: 'PC', density: 'compact' },
          },
          acl: {
            'u-admin': { role: 'admin' },
          },
        },
      },
      ctxGen.next()
    );
    assert.equal(noop.hlcUpdated, created.hlcUpdated, 'hlcUpdated ne doit pas gonfler si rien ne change');
    assert.equal(readSyncOpsSince(driver, null, { entityTable: 'spaces' }).length, 1);

    // Modifier 1 seule entrée de `device_profiles` -> journalise UNIQUEMENT `payload.device_profiles.profA`
    ctxGen.advance(5_000);
    const updated = upsertSpace(
      driver,
      {
        id: spaceId,
        kind: 'app_global_preferences',
        name: 'Préférences globales',
        payload: {
          device_profiles: {
            profA: { label: 'PC Bureau', density: 'normal', zoom: 105 },
          },
        },
      },
      ctxGen.next()
    );
    const opsAfterEdit = readSyncOpsSince(driver, null, { entityTable: 'spaces' });
    assert.equal(opsAfterEdit.length, 2);
    assert.deepEqual(opsAfterEdit[1].patch, {
      'payload.device_profiles.profA': { label: 'PC Bureau', density: 'normal', zoom: 105 },
    });
    assert.equal(compareHlc(updated.fieldHlc['payload.device_profiles.profA'], initialProfAHlc) > 0, true);
    assert.equal(updated.fieldHlc['payload.device_profiles.profB'], initialProfBHlc);
    assert.equal(updated.fieldHlc['payload.acl.u-admin'], initialAclHlc);
    assert.equal(updated.fieldHlc.name, initialNameHlc);

    // Suppression d'1 entrée de `device_profiles` via `null` -> patch différentiel `null` + profA intact
    ctxGen.advance(5_000);
    const afterRemoveProfB = upsertSpace(
      driver,
      {
        id: spaceId,
        kind: 'app_global_preferences',
        name: 'Préférences globales',
        payload: {
          device_profiles: {
            profB: null,
          },
        },
      },
      ctxGen.next()
    );
    const opsAfterDel = readSyncOpsSince(driver, null, { entityTable: 'spaces' });
    assert.equal(opsAfterDel.length, 3);
    assert.deepEqual(opsAfterDel[2].patch, { 'payload.device_profiles.profB': null });
    assert.equal('profB' in (afterRemoveProfB.payload.device_profiles as JsonObject), false);
    assert.equal('profA' in (afterRemoveProfB.payload.device_profiles as JsonObject), true);

    // Vérification readSyncOpsSince(sinceHlc) & compactSyncJournal (protège pushed_mask = 0 par défaut)
    const sinceFirst = readSyncOpsSince(driver, opsAfterDel[0].hlc, { entityTable: 'spaces' });
    assert.equal(sinceFirst.length, 2);
    const skippedUnpushed = compactSyncJournal(driver, { beforeHlc: opsAfterDel[1].hlc });
    assert.equal(skippedUnpushed.deletedCount, 0);
    driver.exec('UPDATE sync_journal SET pushed_mask = 1 WHERE op_id = ?;', [opsAfterDel[0].opId]);
    const compacted = compactSyncJournal(driver, { beforeHlc: opsAfterDel[1].hlc });
    assert.equal(compacted.deletedCount, 1);
    assert.equal(readSyncOpsSince(driver, null, { entityTable: 'spaces' }).length, 2);
  } finally {
    driver.close();
  }
});

test('computeDifferentialPatch & deepJsonEqual — égalité canonique insensible à l ordre des clés', () => {
  assert.equal(deepJsonEqual({ a: 1, b: { y: 2, x: [1, 2] } }, { b: { x: [1, 2], y: 2 }, a: 1 }), true);
  assert.equal(deepJsonEqual({ a: 1, b: [1, 2] }, { a: 1, b: [2, 1] }), false);

  const unchanged = computeDifferentialPatch(
    { name: 'X', 'payload.cfg': { z: 9, a: 1 } },
    { name: 'X', 'payload.cfg': { a: 1, z: 9 } }
  );
  assert.equal(unchanged.changed, false);
  assert.deepEqual(unchanged.changedKeys, []);
  assert.deepEqual(unchanged.patch, {});

  const diff = computeDifferentialPatch(
    { name: 'X', 'payload.device_profiles.p1': { d: 1 }, 'payload.device_profiles.p2': { d: 2 } },
    { name: 'X', 'payload.device_profiles.p1': { d: 1 } }
  );
  assert.equal(diff.changed, true);
  assert.deepEqual(diff.changedKeys, ['payload.device_profiles.p2']);
  assert.deepEqual(diff.patch, { 'payload.device_profiles.p2': null });
});

// ---------------------------------------------------------------------------
// 4. 3 CATÉGORIES DE TESTS NÉGATIFS OBLIGATOIRES
// ---------------------------------------------------------------------------

test('Test négatif #1 — clé inconnue mise à null ou undefined ne doit jamais effacer la valeur locale (Pass-Through)', () => {
  const hlc1 = '1766000500000-0001-devA';
  const hlc2 = '1766000600000-0001-devB';

  const res = mergeFieldMapsWithHlc(
    {
      title: 'Local',
      futureV4Scalar: 'conserver-moi',
      futureV4Obj: { version: 4, ok: true },
      facets: { future_brique: { flag: 'keep' } },
    },
    { title: hlc1, futureV4Scalar: hlc1, futureV4Obj: hlc1, 'facets.future_brique.flag': hlc1 },
    {
      title: 'Distant',
      futureV4Scalar: null,
      futureV4Obj: null,
      unknownNewNull: null,
      'facets.future_brique.flag': null,
      futureUndefined: undefined,
    },
    hlc2
  );

  assert.equal(res.merged.title, 'Distant');
  assert.equal(res.merged.futureV4Scalar, 'conserver-moi');
  assert.deepEqual(res.merged.futureV4Obj, { version: 4, ok: true });
  assert.equal('unknownNewNull' in res.merged, false);
  assert.equal(((res.merged.facets as JsonObject).future_brique as JsonObject).flag, 'keep');
});

test('Test négatif #2 — objet vaultLocked: true refuse de fusionner en clair et préserve l enveloppe chiffrée', () => {
  const hlc1 = '1766000700000-0001-devA';
  const hlc2 = '1766000800000-0001-devB';
  const localEnvelope: JsonObject = { alg: 'AES-GCM-256', iv: 'iv-local', ct: 'ct-local', keyId: 'k1' };
  const remoteEnvelope: JsonObject = { alg: 'AES-GCM-256', iv: 'iv-remote', ct: 'ct-remote', keyId: 'k1' };

  // Cas A : drapeau `vaultLocked: true` porté directement par l'objet local
  const resFromObj = mergeFieldMapsWithHlc(
    {
      vaultLocked: true,
      title: '',
      encryptedPayload: localEnvelope,
      facets: { core: { notes: 'SECRET_CIPHERTEXT' } },
    },
    { title: hlc1, encryptedPayload: hlc1, 'facets.core.notes': hlc1 },
    {
      title: 'FUITE EN CLAIR INTERDITE',
      encryptedPayload: remoteEnvelope,
      'facets.core.notes': 'NOTE EN CLAIR INTERDITE',
      'facets.core.description': 'DESCRIPTION EN CLAIR INTERDITE',
    },
    hlc2
  );
  assert.equal(resFromObj.deferredEncryptedConflict, true);
  assert.equal(resFromObj.longTextConflictMerged, false);
  assert.equal(resFromObj.merged.title, '');
  assert.deepEqual(resFromObj.merged.encryptedPayload, localEnvelope);
  assert.equal(((resFromObj.merged.facets as JsonObject).core as JsonObject).notes, 'SECRET_CIPHERTEXT');
  assert.equal('description' in ((resFromObj.merged.facets as JsonObject).core as JsonObject), false);

  // Cas B : drapeau `vaultLocked: true` passé en option explicite
  const resFromOpt = mergeFieldMapsWithHlc(
    { encryptedPayload: localEnvelope, startLocal: '2026-12-20T09:00:00' },
    { encryptedPayload: hlc1, startLocal: hlc1 },
    { encryptedPayload: remoteEnvelope, startLocal: '2026-12-25T10:00:00' },
    hlc2,
    { vaultLocked: true }
  );
  assert.equal(resFromOpt.deferredEncryptedConflict, true);
  assert.deepEqual(resFromOpt.merged.encryptedPayload, localEnvelope);
  assert.equal(resFromOpt.merged.startLocal, '2026-12-20T09:00:00');
});

test('Test négatif #3 — map Niveau 2 malformée (chaîne, tableau, nombre) -> repli défensif sûr sans crash ni perte', () => {
  const hlc1 = '1766000900000-0001-devA';
  const hlc2 = '1766001000000-0001-devB';

  const malformedPayload = {
    theme: 'light',
    acl: 'corrompu',
    device_profiles: [1, 2],
    categoryOverrides: 42,
    dismissedDuplicatePairs: true,
  } as unknown as JsonObject;

  // 1. Aplatissement & reconstruction défensifs
  const flattened = flattenSpacePayloadForHlc(malformedPayload);
  assert.deepEqual(flattened, { 'payload.theme': 'light' });
  const unflattened = unflattenSpacePayloadFromHlc({
    'payload.theme': 'light',
    'payload.acl': 'corrompu' as JsonValue,
    'payload.device_profiles': [1, 2] as JsonValue,
  });
  assert.deepEqual(unflattened, { theme: 'light' });

  // 2. Fusion Niveau 2 : préserve les maps valides locales et applique les autres champs sains
  const localValid: JsonObject = {
    theme: 'dark',
    acl: { 'u-1': { role: 'admin' } },
    device_profiles: { profA: { label: 'PC' } },
  };
  const merged = mergeSpacePayloadWithHlc(
    localValid,
    {
      'payload.theme': hlc1,
      'payload.acl.u-1': hlc1,
      'payload.device_profiles.profA': hlc1,
    },
    malformedPayload,
    hlc2
  );
  assert.equal(merged.payload.theme, 'light');
  assert.deepEqual(merged.payload.acl, { 'u-1': { role: 'admin' } });
  assert.deepEqual(merged.payload.device_profiles, { profA: { label: 'PC' } });

  // 3. Patch direct malformé via mergeFieldMapsWithHlc ignoré sans crash
  const directRes = mergeFieldMapsWithHlc(
    { 'payload.acl': { 'u-1': { role: 'admin' } }, 'payload.theme': 'dark' },
    { 'payload.acl.u-1': hlc1, 'payload.theme': hlc1 },
    { 'payload.acl': 'corrompu', 'payload.device_profiles': [1, 2], 'payload.theme': 'light' },
    hlc2
  );
  assert.equal(directRes.merged['payload.theme'], 'light');
  assert.deepEqual(directRes.merged['payload.acl'], { 'u-1': { role: 'admin' } });

  // 4. Persistance `spacesRepository.upsertSpace` face à un payload malformé : zéro crash, existant intact
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const ctxGen = createCtxFactory('dev-malformed');
    const id = generateUuidV7();
    upsertSpace(
      driver,
      {
        id,
        kind: 'carnet',
        name: 'Carnet Résilient',
        payload: {
          theme: 'dark',
          acl: { 'u-1': { role: 'admin' } },
          device_profiles: { profA: { label: 'PC' } },
        },
      },
      ctxGen.next()
    );
    upsertSpace(
      driver,
      {
        id,
        kind: 'carnet',
        name: 'Carnet Résilient',
        payload: malformedPayload,
      },
      ctxGen.next()
    );
    const reloaded = getSpaceById(driver, id);
    assert.ok(reloaded);
    assert.equal(reloaded.payload.theme, 'light');
    assert.deepEqual(reloaded.payload.acl, { 'u-1': { role: 'admin' } });
    assert.deepEqual(reloaded.payload.device_profiles, { profA: { label: 'PC' } });
  } finally {
    driver.close();
  }
});

test('Audit 4.1a — P0.3 effacements null sur facettes connues (core + briques) acceptés en CRDT sans casser Pass-Through', () => {
  const hlc1 = '1766001100000-0001-devA';
  const hlc2 = '1766001200000-0001-devB';
  const instCat = 'categories:01950000-0000-7000-8000-000000000044';

  const res = mergeFieldMapsWithHlc(
    {
      facets: {
        core: {
          preTrashStatus: 'active',
          previousParentId: '01950000-0000-7000-8000-000000000001',
          statusBeforeComplete: 'en_attente',
        },
        finance: { budget: 15000, nestedObj: { a: 1 } },
        [instCat]: { categoryId: 'cat-1' },
        future_v5_brique: { keepMe: 'yes' },
      },
    },
    {
      'facets.core.preTrashStatus': hlc1,
      'facets.core.previousParentId': hlc1,
      'facets.core.statusBeforeComplete': hlc1,
      'facets.finance.budget': hlc1,
      'facets.finance.nestedObj': hlc1,
      [`facets.${instCat}.categoryId`]: hlc1,
      'facets.future_v5_brique.keepMe': hlc1,
    },
    {
      'facets.core.preTrashStatus': null,
      'facets.core.previousParentId': null,
      'facets.core.statusBeforeComplete': null,
      'facets.finance.budget': null,
      'facets.finance.nestedObj': null,
      [`facets.${instCat}.categoryId`]: null,
      'facets.future_v5_brique.keepMe': null,
    },
    hlc2
  );

  const facets = res.merged.facets as Record<string, JsonObject>;
  assert.equal(facets.core.preTrashStatus, null);
  assert.equal(facets.core.previousParentId, null);
  assert.equal(facets.core.statusBeforeComplete, null);
  assert.equal(facets.finance.budget, null);
  assert.deepEqual(facets.finance.nestedObj, { a: 1 }, 'Un objet imbriqué ne doit pas être écrasé par null');
  assert.equal(facets[instCat].categoryId, null);
  assert.equal(facets.future_v5_brique.keepMe, 'yes', 'Une brique future inconnue reste protégée Pass-Through');
});
