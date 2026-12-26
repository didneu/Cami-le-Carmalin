/**
 * @file src/__tests__/deduplicationEngine.test.ts
 * @description Tests unitaires et de charge du moteur pur `O(N)` `deduplicationEngine.ts` (Lot 4.1c.1) :
 *   - 3 catégories canoniques (`exact`, `valid_distinct`, `suspect`) + `clonedV1Uid` + `matchedFields` ;
 *   - filtrage `deletedAt !== null`, portée `carnetId`, `dismissedPairs` / `includeDismissed` ;
 *   - isolement cryptographique Fail-Closed des `vaultScope` verrouillés, chiffrés ou croisés ;
 *   - performance linéaire `O(N)` sur `3 000` fiches + saturation de bucket borné `B1` ;
 *   - tests négatifs : `AbortSignal` (pré-annulé et en cours) et entrées vides.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord, DismissedDuplicatePair } from '../contracts/store.ts';
import {
  DEDUPLICATION_ABORTED_CODE,
  DeduplicationAbortedError,
  MAX_DEDUP_BUCKET_SIZE,
  analyzeDuplicates,
  type DeduplicationProgress,
} from '../compute/deduplicationEngine.ts';

function makeUuid(seq: number): UUIDv7 {
  const hex = seq.toString(16).padStart(12, '0');
  return `01950000-0000-7000-8000-${hex}` as UUIDv7;
}

const CARNET_A = makeUuid(0xaa01);
const CARNET_B = makeUuid(0xbb02);

function makeRecord(seq: number, overrides: Partial<CanonicalRecord> = {}): CanonicalRecord {
  return {
    id: makeUuid(seq),
    ownerCarnetId: CARNET_A,
    parentId: null,
    kind: 'element',
    rankKey: `a${seq}`,
    title: `Élément ${seq}`,
    timeMode: 'floating',
    startLocal: null,
    endLocal: null,
    startTz: 'Europe/Paris',
    endTz: 'Europe/Paris',
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'active',
    priorityCode: 'normale',
    facets: {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 2,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_780_000_000_000 + seq,
    updatedAtMs: 1_780_000_000_000 + seq,
    hlcUpdated: `1780000000000-${String(seq).padStart(4, '0')}-dev1`,
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...overrides,
  };
}

test('deduplicationEngine — 3 catégories (exact, valid_distinct + clonedV1Uid, suspect) et matchedFields', () => {
  // 1. Vrai doublon (`exact`) : titre normalisé (casse/accents) + même date
  const exactA = makeRecord(1, {
    title: 'Facture Électricité',
    dueLocal: '2026-06-15',
    facets: { core: { description: 'Contrat principal' } },
  });
  const exactB = makeRecord(2, {
    title: '  facture electricite ! ',
    dueLocal: '2026-06-15',
    facets: { core: { description: 'Contrat principal' } },
  });

  // 2. Faux doublon valide (`valid_distinct`) : occurrences récurrentes distinctes
  const recA = makeRecord(3, {
    title: 'Réunion équipe',
    startLocal: '2026-06-01T09:00',
    recurrenceOriginKey: `${makeUuid(999)}:2026-06-01`,
  });
  const recB = makeRecord(4, {
    title: 'Réunion équipe',
    startLocal: '2026-06-08T09:00',
    recurrenceOriginKey: `${makeUuid(999)}:2026-06-08`,
  });

  // 3. Faux doublon valide avec `v1SourceId` cloné (`clonedV1Uid: true`)
  const clonedA = makeRecord(5, {
    title: 'Assurance habitation',
    dueLocal: '2026-07-01',
    facets: { core: { v1SourceId: 'v1-legacy-uid-42' } },
  });
  const clonedB = makeRecord(6, {
    title: 'Assurance auto renouvellement',
    dueLocal: '2026-09-12',
    facets: { core: { v1SourceId: 'v1-legacy-uid-42' } },
  });

  // 4. Suspect (`suspect`) : titres proches à la même date
  const suspectA = makeRecord(7, {
    title: 'Dentiste Docteur Martin',
    startLocal: '2026-06-20T14:00',
  });
  const suspectB = makeRecord(8, {
    title: 'Dentiste Dr Martin controle',
    startLocal: '2026-06-20T14:00',
  });

  // 5. Vrai doublon `v1SourceId` identique + contenu identique (re-import idempotent)
  const v1ExactA = makeRecord(9, {
    title: 'Déclaration impôts',
    dueLocal: '2026-05-25',
    facets: { core: { v1SourceId: 'v1-same-99' } },
  });
  const v1ExactB = makeRecord(10, {
    title: 'Declaration impots',
    dueLocal: '2026-05-25',
    facets: { core: { v1SourceId: 'v1-same-99' } },
  });

  // 6. Enregistrement supprimé logiquement (`deletedAt !== null`) : doit être exclu
  const deletedDup = makeRecord(11, {
    title: 'Facture Électricité',
    dueLocal: '2026-06-15',
    deletedAt: '1780000001000-0001-dev1',
  });

  const results = analyzeDuplicates({
    records: [
      exactB,
      exactA,
      recA,
      recB,
      clonedA,
      clonedB,
      suspectA,
      suspectB,
      v1ExactA,
      v1ExactB,
      deletedDup,
    ],
  });

  assert.equal(results.length, 5);
  assert.equal(
    results.some((r) => r.recordIdA === deletedDup.id || r.recordIdB === deletedDup.id),
    false,
    'Un élément supprimé (deletedAt !== null) ne doit jamais être analysé'
  );

  const exactMatch = results.find((r) => r.recordIdA === exactA.id && r.recordIdB === exactB.id);
  assert.ok(exactMatch);
  assert.equal(exactMatch.classification, 'exact');
  assert.equal(exactMatch.similarityScore, 1);
  assert.ok(exactMatch.matchedFields?.includes('title'));
  assert.ok(exactMatch.matchedFields?.includes('dueLocal'));

  const v1ExactMatch = results.find((r) => r.recordIdA === v1ExactA.id && r.recordIdB === v1ExactB.id);
  assert.ok(v1ExactMatch);
  assert.equal(v1ExactMatch.classification, 'exact');
  assert.equal(v1ExactMatch.clonedV1Uid, undefined);
  assert.ok(v1ExactMatch.matchedFields?.includes('v1SourceId'));

  const recMatch = results.find((r) => r.recordIdA === recA.id && r.recordIdB === recB.id);
  assert.ok(recMatch);
  assert.equal(recMatch.classification, 'valid_distinct');
  assert.equal(recMatch.clonedV1Uid, undefined);

  const clonedMatch = results.find((r) => r.recordIdA === clonedA.id && r.recordIdB === clonedB.id);
  assert.ok(clonedMatch);
  assert.equal(clonedMatch.classification, 'valid_distinct');
  assert.equal(clonedMatch.clonedV1Uid, true);
  assert.ok(clonedMatch.matchedFields?.includes('v1SourceId'));

  const suspectMatch = results.find((r) => r.recordIdA === suspectA.id && r.recordIdB === suspectB.id);
  assert.ok(suspectMatch);
  assert.equal(suspectMatch.classification, 'suspect');
  assert.ok(suspectMatch.similarityScore >= 0.65 && suspectMatch.similarityScore < 1);
});

test('deduplicationEngine — dismissedPairs (exclusion par défaut & ré-inclusion dismissed: true) + filtre carnetId', () => {
  const a1 = makeRecord(101, { ownerCarnetId: CARNET_A, title: 'Contrôle technique', dueLocal: '2026-08-10' });
  const a2 = makeRecord(102, { ownerCarnetId: CARNET_A, title: 'Contrôle technique', dueLocal: '2026-08-10' });
  const b1 = makeRecord(103, { ownerCarnetId: CARNET_B, title: 'Contrôle technique', dueLocal: '2026-08-10' });

  // Ordre inversé volontaire (a2, a1) pour vérifier la symétrie de clé de paire
  const dismissedPairs: DismissedDuplicatePair[] = [
    { recordIdA: a2.id, recordIdB: a1.id, dismissedAtMs: 1_780_000_050_000 },
  ];

  // Sans includeDismissed, sur CARNET_A uniquement -> la paire ignorée est masquée
  const scopedExcluded = analyzeDuplicates({
    records: [a1, a2, b1],
    carnetId: CARNET_A,
    dismissedPairs,
  });
  assert.equal(scopedExcluded.length, 0);

  // Avec includeDismissed: true, sur CARNET_A -> la paire revient marquée dismissed: true
  const scopedIncluded = analyzeDuplicates({
    records: [a1, a2, b1],
    carnetId: CARNET_A,
    dismissedPairs,
    includeDismissed: true,
  });
  assert.equal(scopedIncluded.length, 1);
  assert.equal(scopedIncluded[0].recordIdA, a1.id);
  assert.equal(scopedIncluded[0].recordIdB, a2.id);
  assert.equal(scopedIncluded[0].dismissed, true);

  // En mode inter-Carnets (carnetId: null) sans includeDismissed -> paires avec b1 détectées, (a1, a2) exclue
  const crossCarnet = analyzeDuplicates({
    records: [a1, a2, b1],
    carnetId: null,
    dismissedPairs,
  });
  assert.equal(crossCarnet.length, 2);
  assert.equal(
    crossCarnet.some((r) => r.recordIdA === a1.id && r.recordIdB === a2.id),
    false
  );
  assert.equal(
    crossCarnet.every((r) => r.dismissed !== true),
    true
  );
});

test('deduplicationEngine — isolement Fail-Closed des vaultScope (verrouillés, chiffrés et croisés)', () => {
  const clearA = makeRecord(201, {
    title: 'Code alarme maison',
    dueLocal: '2026-10-01',
    vaultScope: null,
    facets: { core: { v1SourceId: 'shared-v1-id' } },
  });
  const vault1A = makeRecord(202, {
    title: 'Code alarme maison',
    dueLocal: '2026-10-01',
    vaultScope: 'vault-alpha',
    facets: { core: { v1SourceId: 'shared-v1-id' } },
  });
  const vault1B = makeRecord(203, {
    title: 'Code alarme maison',
    dueLocal: '2026-10-01',
    vaultScope: 'vault-alpha',
    facets: { core: { v1SourceId: 'shared-v1-id' } },
  });
  const vault2A = makeRecord(204, {
    title: 'Code alarme maison',
    dueLocal: '2026-10-01',
    vaultScope: 'vault-beta',
    facets: { core: { v1SourceId: 'shared-v1-id' } },
  });
  const encryptedVault1 = makeRecord(205, {
    title: 'Code alarme maison',
    dueLocal: '2026-10-01',
    vaultScope: 'vault-alpha',
    encryptedPayload: { alg: 'AES-GCM-256', iv: 'abc', ct: 'xyz', keyId: 'k1' },
  });

  // 1. vault-alpha déverrouillé : seule la paire (vault1A, vault1B) est comparée — ZERO croisement clair/alpha/beta, ZERO fiche chiffrée
  const unlockedResults = analyzeDuplicates({
    records: [clearA, vault1A, vault1B, vault2A, encryptedVault1],
    lockedVaultScopes: ['vault-beta'],
  });
  assert.equal(unlockedResults.length, 1);
  assert.equal(unlockedResults[0].recordIdA, vault1A.id);
  assert.equal(unlockedResults[0].recordIdB, vault1B.id);
  assert.equal(unlockedResults[0].classification, 'exact');

  // 2. vault-alpha verrouillé -> Fail-Closed absolu : 0 résultat
  const lockedResults = analyzeDuplicates({
    records: [clearA, vault1A, vault1B, vault2A, encryptedVault1],
    lockedVaultScopes: ['vault-alpha', 'vault-beta'],
  });
  assert.equal(lockedResults.length, 0);
});

test('deduplicationEngine — charge O(N) sur 3 000 fiches + saturation de bucket borné B1', () => {
  const verbs = [
    'Verifier', 'Preparer', 'Envoyer', 'Archiver', 'Planifier',
    'Nettoyer', 'Commander', 'Renouveler', 'Controler', 'Finaliser',
    'Valider', 'Installer', 'Corriger', 'Expedier', 'Recenser',
  ];
  const nouns = [
    'chaudiere', 'toiture', 'jardin', 'comptabilite', 'voiture',
    'bibliotheque', 'electricite', 'plomberie', 'assurance', 'passeport',
    'mutuelle', 'ordonnance', 'scolarite', 'vacances', 'inventaire',
    'bricolage', 'garage', 'grenier', 'cuisine', 'terrasse',
  ];
  const records: CanonicalRecord[] = [];
  for (let i = 1; i <= 2_994; i += 1) {
    const year = 2020 + (i % 10);
    const month = String((Math.floor(i / 10) % 12) + 1).padStart(2, '0');
    const day = String((Math.floor(i / 120) % 28) + 1).padStart(2, '0');
    const verb = verbs[i % verbs.length];
    const noun = nouns[Math.floor(i / verbs.length) % nouns.length];
    const token = `x${i.toString(36)}z${((i * 2654435761) >>> 0).toString(36).slice(0, 5)}`;
    records.push(
      makeRecord(1_000 + i, {
        title: `${verb} ${noun} ${token}`,
        dueLocal: `${year}-${month}-${day}`,
      })
    );
  }
  // 3 paires plantées (1 exact, 1 valid_distinct clonedV1Uid, 1 suspect)
  const pExactA = makeRecord(5_001, { title: 'Renouvellement passeport famille', dueLocal: '2026-11-12' });
  const pExactB = makeRecord(5_002, { title: 'Renouvellement passeport famille', dueLocal: '2026-11-12' });
  const pClonedA = makeRecord(5_003, {
    title: 'Contrat fibre optique',
    dueLocal: '2026-04-01',
    facets: { core: { v1SourceId: 'legacy-clone-3000' } },
  });
  const pClonedB = makeRecord(5_004, {
    title: 'Forfait mobile pro',
    dueLocal: '2026-08-19',
    facets: { core: { v1SourceId: 'legacy-clone-3000' } },
  });
  const pSuspectA = makeRecord(5_005, { title: 'Révision chaudière annuelle', dueLocal: '2026-10-05' });
  const pSuspectB = makeRecord(5_006, { title: 'Révision chaudière annuelle 2026', dueLocal: '2026-10-05' });

  records.push(pExactA, pExactB, pClonedA, pClonedB, pSuspectA, pSuspectB);
  assert.equal(records.length, 3_000);

  const progressTicks: DeduplicationProgress[] = [];
  const startedAt = performance.now();
  const results = analyzeDuplicates({
    records,
    onProgress: (p) => progressTicks.push(p),
  });
  const elapsedMs = performance.now() - startedAt;

  assert.ok(elapsedMs < 1_500, `L'analyse O(N) sur 3 000 fiches doit rester rapide (${Math.round(elapsedMs)} ms)`);
  assert.ok(progressTicks.length >= 2);
  assert.equal(progressTicks[0].percent, 0);
  assert.equal(progressTicks[progressTicks.length - 1].percent, 100);
  assert.equal(progressTicks[progressTicks.length - 1].processed, 3_000);

  assert.ok(
    results.some((r) => r.recordIdA === pExactA.id && r.recordIdB === pExactB.id && r.classification === 'exact')
  );
  assert.ok(
    results.some(
      (r) =>
        r.recordIdA === pClonedA.id &&
        r.recordIdB === pClonedB.id &&
        r.classification === 'valid_distinct' &&
        r.clonedV1Uid === true
    )
  );
  assert.ok(
    results.some((r) => r.recordIdA === pSuspectA.id && r.recordIdB === pSuspectB.id && r.classification === 'suspect')
  );

  // Test borne B1 : 120 fiches identiques dans le même bucket ne doivent jamais exploser en O(N²)
  const saturatedRecords: CanonicalRecord[] = [];
  for (let i = 1; i <= MAX_DEDUP_BUCKET_SIZE * 4; i += 1) {
    saturatedRecords.push(makeRecord(9_000 + i, { title: 'Tâche identique saturée', dueLocal: '2026-12-01' }));
  }
  const satStart = performance.now();
  const satResults = analyzeDuplicates({ records: saturatedRecords });
  const satElapsed = performance.now() - satStart;
  const maxLinearPairs =
    (MAX_DEDUP_BUCKET_SIZE * (MAX_DEDUP_BUCKET_SIZE - 1)) / 2 +
    (saturatedRecords.length - MAX_DEDUP_BUCKET_SIZE);
  assert.equal(satResults.length, maxLinearPairs);
  assert.ok(satElapsed < 500, `Le bucket borné B1 doit rester linéaire (${Math.round(satElapsed)} ms)`);
});

test('deduplicationEngine — tests négatifs : AbortSignal (pré-annulé & en cours) et entrées vides', () => {
  // 1. Entrées vides, 1 seule fiche, titres vides ou toutes supprimées
  const emptyProgress: DeduplicationProgress[] = [];
  assert.deepEqual(
    analyzeDuplicates({ records: [], onProgress: (p) => emptyProgress.push(p) }),
    []
  );
  assert.equal(emptyProgress.length, 1);
  assert.equal(emptyProgress[0].percent, 100);

  assert.deepEqual(analyzeDuplicates({ records: [makeRecord(1)] }), []);
  assert.deepEqual(
    analyzeDuplicates({
      records: [
        makeRecord(1, { title: '   ' }),
        makeRecord(2, { title: '   ' }),
      ],
    }),
    []
  );
  assert.deepEqual(
    analyzeDuplicates({
      records: [
        makeRecord(1, { title: 'Doublon', deletedAt: '1780000000001-0001-dev1' }),
        makeRecord(2, { title: 'Doublon', deletedAt: '1780000000002-0001-dev1' }),
      ],
    }),
    []
  );

  // 2. AbortSignal pré-annulé
  const preAborted = new AbortController();
  preAborted.abort();
  assert.throws(
    () =>
      analyzeDuplicates({
        records: [makeRecord(1, { title: 'A' }), makeRecord(2, { title: 'A' })],
        signal: preAborted.signal,
      }),
    (err: unknown) => err instanceof DeduplicationAbortedError && err.code === DEDUPLICATION_ABORTED_CODE
  );

  // 3. AbortSignal déclenché en cours d'analyse via onProgress
  const midAbort = new AbortController();
  const many: CanonicalRecord[] = [];
  for (let i = 1; i <= 250; i += 1) {
    many.push(makeRecord(20_000 + i, { title: `Fiche test annulation ${i}` }));
  }
  assert.throws(
    () =>
      analyzeDuplicates({
        records: many,
        signal: midAbort.signal,
        onProgress: (p) => {
          if (p.percent === 0) midAbort.abort();
        },
      }),
    (err: unknown) => err instanceof DeduplicationAbortedError && err.code === DEDUPLICATION_ABORTED_CODE
  );
});
