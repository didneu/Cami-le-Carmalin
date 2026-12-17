/**
 * @file src/__tests__/identityAndOrdering.test.ts
 * @description Tests unitaires déterministes des 3 micro-utilitaires purs sans DOM
 *   du Lot 3.1.4 (src/compute/{uuidv7,hlc,rankKey}.ts) :
 *   - UUIDv7 RFC 9562 monotone en rafale intra-milliseconde et débordement > 4096 ;
 *   - HLC anti-dérive MAX_DRIFT_MS = 300 000 ms (5 min), recul d'horloge et fusion ;
 *   - rank_key base-62 ASCII (insertions tête/queue/milieu, 100 insertions répétées,
 *     seuil > 64 caractères et rééquilibrage local <= 4 caractères).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateUuidV7,
  isValidUuidV7,
  extractUuidV7TimestampMs,
  resetUuidV7StateForTest,
} from '../compute/uuidv7.ts';
import {
  MAX_DRIFT_MS,
  parseHlc,
  formatHlc,
  compareHlc,
  createHlcClock,
} from '../compute/hlc.ts';
import {
  RANK_KEY_ALPHABET,
  RANK_KEY_REBALANCE_THRESHOLD,
  generateRankKeyBetween,
  needsRankRebalance,
  rebalanceSiblingRankKeys,
} from '../compute/rankKey.ts';

// ---------------------------------------------------------------------------
// 1. UUIDv7 RFC 9562 MONOTONE
// ---------------------------------------------------------------------------

test('UUIDv7 — format exact RFC 9562 (version 7, variant 8/9/a/b) et extraction fidèle du timestamp', () => {
  resetUuidV7StateForTest();
  const sampleMs = 1_734_432_000_123;
  const id = generateUuidV7(sampleMs);

  assert.equal(id.length, 36);
  assert.equal(isValidUuidV7(id), true);
  assert.equal(id[14], '7', 'Le quartet version (position 14) doit valoir 7');
  assert.ok(
    ['8', '9', 'a', 'b'].includes(id[19]),
    `Le quartet variant (position 19) doit être dans [8,9,a,b], trouvé : ${id[19]}`
  );
  assert.equal(extractUuidV7TimestampMs(id), sampleMs);

  // Validation négative
  assert.equal(isValidUuidV7('0193d4a0-0000-4000-8000-000000000000'), false, 'UUIDv4 doit être rejeté');
  assert.equal(isValidUuidV7('0193d4a0-0000-7000-c000-000000000000'), false, 'Variant invalide doit être rejeté');
  assert.equal(isValidUuidV7('not-a-uuid'), false);
  assert.throws(() => extractUuidV7TimestampMs('invalid-uuid'), /invalide/i);
});

test('UUIDv7 — unicité et tri lexicographique strict sur 2 000 générations rafale dans la même ms', () => {
  resetUuidV7StateForTest();
  const fixedMs = 1_760_000_000_000;
  const count = 2_000;
  const ids: string[] = [];

  for (let i = 0; i < count; i++) {
    ids.push(generateUuidV7(fixedMs));
  }

  assert.equal(new Set(ids).size, count, 'Les 2 000 UUIDv7 générés dans la même ms doivent être uniques');

  for (let i = 0; i < count; i++) {
    assert.equal(isValidUuidV7(ids[i]), true);
    assert.equal(extractUuidV7TimestampMs(ids[i]), fixedMs);
    if (i > 0) {
      assert.equal(
        ids[i - 1] < ids[i],
        true,
        `Ordre lexicographique strict rompu entre #${i - 1} (${ids[i - 1]}) et #${i} (${ids[i]})`
      );
    }
  }
});

test('UUIDv7 — débordement propre du compteur 12 bits (> 4 096/ms) sur nowMs + 1 et résilience au recul horloge', () => {
  resetUuidV7StateForTest();
  const baseMs = 1_760_000_000_500;
  let prev = generateUuidV7(baseMs);
  assert.equal(extractUuidV7TimestampMs(prev), baseMs);

  // 4 095 générations supplémentaires épuisent exactement 0x000..0xfff dans baseMs
  for (let i = 1; i < 4096; i++) {
    const cur = generateUuidV7(baseMs);
    assert.equal(prev < cur, true);
    assert.equal(extractUuidV7TimestampMs(cur), baseMs);
    prev = cur;
  }

  // La 4 097e génération dans la même ms doit déborder proprement sur baseMs + 1
  const overflowId = generateUuidV7(baseMs);
  assert.equal(prev < overflowId, true);
  assert.equal(extractUuidV7TimestampMs(overflowId), baseMs + 1);

  // Un recul de l'horloge système (-10 s) doit conserver une monotonicité stricte
  const rollbackId = generateUuidV7(baseMs - 10_000);
  assert.equal(overflowId < rollbackId, true);
  assert.equal(extractUuidV7TimestampMs(rollbackId), baseMs + 1);
});

// ---------------------------------------------------------------------------
// 2. HLC ANTI-DÉRIVE (MAX_DRIFT_MS = 300 000 ms)
// ---------------------------------------------------------------------------

test('HLC — format exact, aller-retour parseHlc/formatHlc et comparaison lexicographique', () => {
  assert.equal(MAX_DRIFT_MS, 300_000);

  const sample = formatHlc({ physicalMs: 1_734_432_000, counter: 0, deviceId: 'a1b2c3d4' });
  assert.equal(sample, '0001734432000-0000-a1b2c3d4');

  const parsed = parseHlc(sample);
  assert.deepEqual(parsed, { physicalMs: 1_734_432_000, counter: 0, deviceId: 'a1b2c3d4' });
  assert.equal(parseHlc('invalid'), null);
  assert.equal(parseHlc('123-0000-dev1'), null, 'Epoch doit comporter exactement 13 chiffres');
  assert.equal(parseHlc('0001734432000-000A-dev1'), null, 'Compteur hex doit être en minuscules');

  const a = formatHlc({ physicalMs: 1_734_432_000_000, counter: 9, deviceId: 'devB' });
  const b = formatHlc({ physicalMs: 1_734_432_000_000, counter: 10, deviceId: 'devA' });
  const c = formatHlc({ physicalMs: 1_734_432_000_001, counter: 0, deviceId: 'devA' });
  assert.equal(compareHlc(a, a), 0);
  assert.equal(compareHlc(a, b), -1);
  assert.equal(compareHlc(b, a), 1);
  assert.equal(compareHlc(b, c), -1);
});

test('HLC — monotonicité stricte lorsque l horloge système recule (now - 10 000 ms)', () => {
  let now = 1_760_000_100_000;
  const clock = createHlcClock('dev_local', () => now);

  const t1 = clock.tick();
  const t2 = clock.tick();
  assert.equal(compareHlc(t1, t2), -1);
  assert.equal(parseHlc(t1)?.counter, 0);
  assert.equal(parseHlc(t2)?.counter, 1);

  // Recul brutal de l'horloge système de 10 secondes
  now -= 10_000;
  const t3 = clock.tick();
  const t4 = clock.tick();
  assert.equal(compareHlc(t2, t3), -1);
  assert.equal(compareHlc(t3, t4), -1);

  const p3 = parseHlc(t3);
  const p4 = parseHlc(t4);
  assert.equal(p3?.physicalMs, 1_760_000_100_000);
  assert.equal(p3?.counter, 2);
  assert.equal(p4?.physicalMs, 1_760_000_100_000);
  assert.equal(p4?.counter, 3);
});

test('HLC — fusion normale avec delta distant dans la fenêtre < 5 min', () => {
  const localNow = 1_760_000_200_000;
  const clock = createHlcClock('dev_pc', () => localNow);
  const initial = clock.tick();

  // Delta distant de +2 minutes (< MAX_DRIFT_MS = 5 min)
  const deltaMs = 120_000;
  const remoteHlc = formatHlc({
    physicalMs: localNow + deltaMs,
    counter: 7,
    deviceId: 'dev_mobile',
  });

  const merged = clock.receive(remoteHlc);
  assert.equal(merged.driftDetected, false);
  assert.equal(merged.driftMs, deltaMs);
  assert.equal(merged.errorCode, undefined);
  assert.equal(compareHlc(initial, merged.nextHlc), -1);
  assert.equal(compareHlc(remoteHlc, merged.nextHlc), -1);

  const parsedMerged = parseHlc(merged.nextHlc);
  assert.deepEqual(parsedMerged, {
    physicalMs: localNow + deltaMs,
    counter: 8,
    deviceId: 'dev_pc',
  });
});

test('HLC — garde-fou anti-dérive sur delta distant à +1 an (plafonnement strict à now + MAX_DRIFT_MS)', () => {
  const localNow = 1_760_000_300_000;
  const oneYearMs = 365 * 24 * 60 * 60 * 1_000;
  const clock = createHlcClock('dev_local', () => localNow);
  const before = clock.tick();

  const poisonedRemote = formatHlc({
    physicalMs: localNow + oneYearMs,
    counter: 42,
    deviceId: 'dev_rogue',
  });

  const result = clock.receive(poisonedRemote);
  assert.equal(result.driftDetected, true);
  assert.equal(result.driftMs, oneYearMs);
  assert.equal(result.errorCode, 'HLC_DRIFT_DETECTED');
  assert.equal(compareHlc(before, result.nextHlc), -1);

  const parsed = parseHlc(result.nextHlc);
  assert.ok(parsed !== null);
  assert.equal(
    parsed.physicalMs,
    localNow + MAX_DRIFT_MS,
    'L horloge locale doit être plafonnée à now + MAX_DRIFT_MS sans empoisonnement futur'
  );
  assert.equal(parsed.counter, 1, 'Le compteur logique doit être incrémenté lors du plafonnement');

  // Un second tick local ou une seconde réception dérivée reste strictement monotone et plafonné
  const afterDrift = clock.receive(poisonedRemote);
  assert.equal(afterDrift.driftDetected, true);
  assert.equal(afterDrift.errorCode, 'HLC_DRIFT_DETECTED');
  assert.equal(compareHlc(result.nextHlc, afterDrift.nextHlc), -1);
  assert.equal(parseHlc(afterDrift.nextHlc)?.physicalMs, localNow + MAX_DRIFT_MS);
  assert.equal(parseHlc(afterDrift.nextHlc)?.counter, 2);
});

// ---------------------------------------------------------------------------
// 3. RANK_KEY BASE-62 ASCII & RÉÉQUILIBRAGE LOCAL
// ---------------------------------------------------------------------------

test('rank_key — alphabet ASCII binaire, création initiale, insertions tête/queue/milieu', () => {
  assert.equal(RANK_KEY_ALPHABET.length, 62);
  assert.equal(RANK_KEY_REBALANCE_THRESHOLD, 64);

  // Vérification de l'ordre binaire ASCII strict de l'alphabet
  for (let i = 1; i < RANK_KEY_ALPHABET.length; i++) {
    assert.equal(
      RANK_KEY_ALPHABET.charCodeAt(i - 1) < RANK_KEY_ALPHABET.charCodeAt(i),
      true,
      'L alphabet base-62 doit être strictement croissant en ASCII'
    );
  }

  const first = generateRankKeyBetween(null, null);
  assert.equal(first, 'a0');

  const beforeFirst = generateRankKeyBetween(null, first);
  const afterFirst = generateRankKeyBetween(first, null);
  assert.equal(beforeFirst < first, true);
  assert.equal(first < afterFirst, true);

  const mid = generateRankKeyBetween(first, afterFirst);
  assert.equal(first < mid && mid < afterFirst, true);

  // Insertions multiples en tête puis en queue
  let head = beforeFirst;
  for (let i = 0; i < 80; i++) {
    const nextHead = generateRankKeyBetween(null, head);
    assert.equal(nextHead < head, true);
    head = nextHead;
  }

  let tail = afterFirst;
  for (let i = 0; i < 80; i++) {
    const nextTail = generateRankKeyBetween(tail, null);
    assert.equal(tail < nextTail, true);
    tail = nextTail;
  }

  // Bornes invalides rejetées explicitement
  assert.throws(() => generateRankKeyBetween('a1', 'a0'), /Ordre invalide/);
  assert.throws(() => generateRankKeyBetween('a0', 'a0'), /Ordre invalide/);
  assert.throws(() => generateRankKeyBetween('a0!', null), /hors alphabet/);
});

test('rank_key — 100 insertions répétées entre deux mêmes voisins, détection > 64 car. et rééquilibrage local <= 4 car.', () => {
  resetUuidV7StateForTest();

  // 100 insertions répétées entre la borne gauche fixe et le nouvel élément inséré
  const leftAnchor = generateRankKeyBetween(null, null); // 'a0'
  let rightBound = generateRankKeyBetween(leftAnchor, null); // 'a1'
  const insertedKeys: string[] = [leftAnchor, rightBound];

  for (let i = 0; i < 100; i++) {
    const mid = generateRankKeyBetween(leftAnchor, rightBound);
    assert.equal(
      leftAnchor < mid && mid < rightBound,
      true,
      `Insertion #${i + 1} invalide : "${leftAnchor}" < "${mid}" < "${rightBound}"`
    );
    insertedKeys.push(mid);
    rightBound = mid;
  }

  // Vérification de la détection needsRankRebalance exactement au-delà de 64 caractères
  assert.equal(needsRankRebalance('a'.repeat(64)), false);
  assert.equal(needsRankRebalance('a'.repeat(65)), true);

  // Poursuite d'insertions pathologiques jusqu'à déclencher organiquement > 64 caractères
  let deepRight = rightBound;
  let steps = 0;
  while (!needsRankRebalance(deepRight) && steps < 600) {
    const nextMid = generateRankKeyBetween(leftAnchor, deepRight);
    assert.equal(leftAnchor < nextMid && nextMid < deepRight, true);
    deepRight = nextMid;
    steps++;
  }
  assert.equal(
    needsRankRebalance(deepRight),
    true,
    `Des insertions répétées doivent déclencher needsRankRebalance (> 64 car., obtenu ${deepRight.length})`
  );

  // Construction d'une liste triée de frères (incluant la clé profonde > 64 car.)
  const sortedBefore = [...insertedKeys, deepRight].sort();
  const siblingIds = sortedBefore.map((_, idx) => generateUuidV7(1_760_000_500_000 + idx));

  // Rééquilibrage local sur les seuls frères fournis
  const rebalanced = rebalanceSiblingRankKeys(siblingIds);
  assert.equal(rebalanced.length, siblingIds.length);

  for (let i = 0; i < rebalanced.length; i++) {
    assert.equal(rebalanced[i].id, siblingIds[i], 'L ordre exact des frères doit être préservé');
    assert.equal(
      rebalanced[i].rankKey.length <= 4,
      true,
      `Clé rééquilibrée trop longue (${rebalanced[i].rankKey.length} car.) : "${rebalanced[i].rankKey}"`
    );
    assert.equal(needsRankRebalance(rebalanced[i].rankKey), false);
    if (i > 0) {
      assert.equal(
        rebalanced[i - 1].rankKey < rebalanced[i].rankKey,
        true,
        `Ordre strict rompu après rééquilibrage entre #${i - 1} et #${i}`
      );
    }
  }

  // Vérification qu'on peut réinsérer proprement entre deux clés rééquilibrées
  const midAfterRebalance = generateRankKeyBetween(
    rebalanced[0].rankKey,
    rebalanced[1].rankKey
  );
  assert.equal(
    rebalanced[0].rankKey < midAfterRebalance && midAfterRebalance < rebalanced[1].rankKey,
    true
  );

  // Vérification également sur 3 000 frères (tranche 4 caractères 'c000'..'czzz')
  const largeIds = Array.from({ length: 3_000 }, (_, idx) =>
    generateUuidV7(1_760_000_600_000 + idx)
  );
  const largeRebalanced = rebalanceSiblingRankKeys(largeIds);
  assert.equal(largeRebalanced.length, 3_000);
  for (let i = 0; i < largeRebalanced.length; i++) {
    assert.equal(largeRebalanced[i].rankKey.length <= 4, true);
    if (i > 0) {
      assert.equal(largeRebalanced[i - 1].rankKey < largeRebalanced[i].rankKey, true);
    }
  }
});
