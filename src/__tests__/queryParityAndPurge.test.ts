/**
 * @file src/__tests__/queryParityAndPurge.test.ts
 * @description Tests Prompt 4 (`src/data-engine/`) — fichier frère de `storageRepositories.test.ts` :
 *   - Agrégats SQL `querySpaceStatusCounts` (`Q5` feuilles actives) & `listSpaceWbsIndex` sur > 100 fiches (`0` troncature à 80) ;
 *   - Parité déterministe Voie 1 vs Voie 2 (`Q12` `includes()` + libellés résolus, `C1-12` `onlyRecurring`,
 *     `Q13` `dateRange` sur `custom:*`, multi-tri empilé `sortCriteria[]`, filtres rapides V1, `__none__`, `Option M1` par `facetKey`) ;
 *   - Tests négatifs : purge `Option B` `C3-12` (`priorites`/`planification-capacite`/`durees`, `0` résidu `spaces.payload`
 *     & `detecterUsageDansDonnees === null`) et `priority` dynamique inopérant si `priorites` désactivée (`C3-15`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHlcClock } from '../compute/hlc.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import prioritesPlugin from '../briques/priorites/index.ts';
import dureesPlugin from '../briques/durees/index.ts';
import { planificationCapaciteBriquePlugin } from '../briques/planification-capacite/index.ts';
import { initializeCanonicalDatabase } from '../data-engine/schemaDdl.ts';
import { getSpaceById, upsertSpace } from '../data-engine/spacesRepository.ts';
import {
  listSpaceWbsIndex,
  purgeBriqueFacetZeroTrace,
  queryRecordsPage,
  querySpaceStatusCounts,
  upsertLink,
  upsertRecord,
} from '../data-engine/recordsRepository.ts';
import type { SyncWriteContext } from '../data-engine/syncJournalWriter.ts';
import { createNodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function createCtxFactory(deviceId: string, baseMs = 1_778_000_000_000) {
  let now = baseMs;
  const clock = createHlcClock(deviceId, () => now);
  return {
    next(): SyncWriteContext {
      now += 10;
      return { hlc: clock.tick(), deviceId, nowMs: now };
    },
    advance(ms: number): void {
      now += ms;
    },
  };
}

test('Prompt 4 (C3-1 / Q5) — Agrégats SQL et index WBS sans plafond 80 sur > 100 fiches', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const ctx = createCtxFactory('dev-c3-1');
    const carnetId = generateUuidV7();
    upsertSpace(
      driver,
      { id: carnetId, kind: 'carnet', name: 'Grand Carnet 115', payload: { enabledModules: ['priorites'] } },
      ctx.next()
    );

    const parentIds: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      const parent = upsertRecord(
        driver,
        {
          ownerCarnetId: carnetId,
          title: `Parent WBS ${i}`,
          rankKey: `p${String(i).padStart(2, '0')}`,
          statusCode: 'active',
        },
        ctx.next()
      );
      parentIds.push(parent.id);
    }

    // 85 feuilles actives réparties sous les 10 parents (prouve > 80 sans troncature)
    for (let i = 0; i < 85; i += 1) {
      upsertRecord(
        driver,
        {
          ownerCarnetId: carnetId,
          parentId: parentIds[i % parentIds.length],
          title: `Feuille active ${i}`,
          rankKey: `f${String(i).padStart(3, '0')}`,
          statusCode: i % 3 === 0 ? 'nouveau' : 'active',
          recurrenceOriginKey: i === 0 ? 'rec-orig-001' : null,
        },
        ctx.next()
      );
    }

    // 10 feuilles terminées + 5 archivables + 3 corbeille + 2 archivées
    for (let i = 0; i < 10; i += 1) {
      upsertRecord(
        driver,
        { ownerCarnetId: carnetId, title: `Terminé ${i}`, rankKey: `t${i}`, statusCode: 'termine' },
        ctx.next()
      );
    }
    for (let i = 0; i < 5; i += 1) {
      upsertRecord(
        driver,
        { ownerCarnetId: carnetId, title: `Archivable ${i}`, rankKey: `v${i}`, statusCode: 'archivable' },
        ctx.next()
      );
    }
    for (let i = 0; i < 3; i += 1) {
      upsertRecord(
        driver,
        {
          ownerCarnetId: carnetId,
          title: `Corbeille ${i}`,
          rankKey: `x${i}`,
          statusCode: 'supprime',
          trashedAtMs: 1_778_000_100_000 + i,
        },
        ctx.next()
      );
    }
    for (let i = 0; i < 2; i += 1) {
      upsertRecord(
        driver,
        {
          ownerCarnetId: carnetId,
          title: `Archivé ${i}`,
          rankKey: `z${i}`,
          statusCode: 'active',
          archivedAtMs: 1_778_000_200_000 + i,
        },
        ctx.next()
      );
    }

    // Preuve que queryRecordsPage reste bien plafonnée à 80
    const paged = queryRecordsPage(driver, { ownerCarnetId: carnetId, limit: 500, offset: 0 });
    assert.equal(paged.items.length, 80);
    assert.equal(paged.totalCount, 110);

    // querySpaceStatusCounts : comptage exact SQL + feuilles actives Q5 (85 hors 10 parents WBS)
    const counts = querySpaceStatusCounts(driver, { ownerCarnetId: carnetId });
    assert.equal(counts.totalActive, 110);
    assert.equal(counts.activeLeafCount, 85);
    assert.equal(counts.trashedCount, 3);
    assert.equal(counts.archivedCount, 2);
    assert.equal(counts.byStatus.termine, 10);
    assert.equal(counts.byStatus.archivable, 5);
    assert.equal((counts.byStatus.active ?? 0) + (counts.byStatus.nouveau ?? 0), 95);

    // listSpaceWbsIndex : lecture légère complète sans troncature à 80
    const wbsActive = listSpaceWbsIndex(driver, { ownerCarnetId: carnetId });
    assert.equal(wbsActive.length, 110);
    assert.equal(wbsActive.some((item) => item.recurrenceOriginKey === 'rec-orig-001'), true);
    assert.equal(wbsActive.filter((item) => item.parentId !== null).length, 85);

    const wbsAll = listSpaceWbsIndex(driver, {
      ownerCarnetId: carnetId,
      includeTrashed: true,
      includeArchived: true,
    });
    assert.equal(wbsAll.length, 115);
  } finally {
    driver.close();
  }
});

test('Prompt 4 (Q12 / Q13 / C1-12 / C3-14) — Parité déterministe SQL vs RAM sur > 100 fiches, multi-tri et filtres rapides V1', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const ctx = createCtxFactory('dev-parity');
    const carnetId = generateUuidV7();
    const catFacetA = 'categories:01950000-0000-7000-8000-0000000000a1';
    const catFacetB = 'categories:01950000-0000-7000-8000-0000000000b2';
    // Vendredi 15 mai 2026 à 12:00 heure locale (semaine lun 11/05 -> dim 17/05, mois 2026-05)
    const nowMs = new Date(2026, 4, 15, 12, 0, 0).getTime();

    upsertSpace(
      driver,
      {
        id: carnetId,
        kind: 'carnet',
        name: 'Carnet Parité',
        payload: {
          enabledModules: ['priorites', 'durees', 'recurrences', catFacetA, catFacetB],
          customPriorities: [{ id: 'prio_strat', label: 'Stratégique' }],
          customStatuses: [{ id: 'stat_val', label: 'Validation' }],
          [catFacetA]: {
            items: [
              { id: 'cat_jur', label: 'Juridique' },
              { id: 'cat_fin', label: 'Finances' },
            ],
          },
          [catFacetB]: {
            items: [
              { id: 'cat_jur', label: 'Zone Nord' },
              { id: 'cat_sud', label: 'Zone Sud' },
            ],
          },
        },
      },
      ctx.next()
    );

    // 102 fiches de bruit hors critères pour prouver > 100 fiches sans plafond 80
    for (let i = 0; i < 102; i += 1) {
      upsertRecord(
        driver,
        {
          ownerCarnetId: carnetId,
          title: `Archive dossier ${String(i).padStart(3, '0')}`,
          rankKey: `n${String(i).padStart(3, '0')}`,
          statusCode: 'active',
          priorityCode: 'faible',
          startLocal: '2026-09-10',
          dueLocal: '2026-09-20',
          facets: {
            [catFacetA]: { categoryId: 'cat_fin' },
            durees: { plannedMinutes: 120 + i },
          },
        },
        ctx.next()
      );
    }

    const rPresentation = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        title: 'Présentation contrat bail',
        rankKey: 'a1',
        statusCode: 'nouveau',
        priorityCode: 'urgent',
        startLocal: '2026-05-10', // en retard (< 2026-05-15) -> Critique dynamique
        dueLocal: '2026-05-15',
        facets: {
          [catFacetA]: { categoryId: 'cat_jur' },
          [catFacetB]: { categoryId: 'cat_sud' },
          priorites: { customPriorityId: 'prio_strat' },
          statuts: { customStatusId: 'stat_val' },
          custom: { date_controle: '2026-05-12' },
          durees: { plannedMinutes: 30 },
          recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1 } },
        },
      },
      ctx.next()
    );

    const rRecDisabled = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        title: 'Série désactivée Pass-Through',
        rankKey: 'a2',
        statusCode: 'active',
        priorityCode: 'normale',
        startLocal: '2026-05-15', // aujourd'hui
        dueLocal: '2026-05-16',
        facets: {
          [catFacetB]: { categoryId: 'cat_jur' }, // même ID cat_jur mais sur instance B (Option M1)
          custom: { date_controle: '2026-05-16' },
          durees: { plannedMinutes: 45 },
          recurrences: { enabled: false, rule: { frequency: 'weekly', interval: 1 } },
        },
      },
      ctx.next()
    );

    const rRecException = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        title: 'Occurrence exceptionnelle',
        rankKey: 'a3',
        statusCode: 'active',
        priorityCode: 'important',
        startLocal: '2026-05-17', // dimanche cette semaine
        dueLocal: '2026-05-17',
        facets: {
          custom: { date_controle: '2026-05-17' },
          durees: { plannedMinutes: 15 },
          recurrences: { enabled: true, isException: true, rule: { frequency: 'weekly', interval: 1 } },
        },
      },
      ctx.next()
    );

    const rRecMonthly = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        title: 'Révision chaudière',
        rankKey: 'a4',
        statusCode: 'active',
        priorityCode: 'normale',
        startLocal: '2026-05-25', // ce mois (hors cette semaine)
        dueLocal: '2026-05-26',
        facets: {
          custom: { date_controle: '2026-05-28' },
          durees: { plannedMinutes: 60 },
          recurrences: { enabled: true, rule: { frequency: 'monthly', interval: 1 } },
        },
      },
      ctx.next()
    );

    const rDuplicateAndMedia = upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        title: 'revision   Chaudiere',
        rankKey: 'a5',
        statusCode: 'nouveau',
        priorityCode: 'important',
        startLocal: '2026-05-15',
        dueLocal: '2026-05-20',
        facets: {
          durees: { plannedMinutes: 20 },
          media: { items: ['photo_1.jpg'] },
        },
      },
      ctx.next()
    );

    // Ajoute aussi un média via media_blobs + links sur rPresentation
    const mediaBlobId = generateUuidV7();
    driver.exec(
      `INSERT INTO media_blobs (id, sha256, media_kind, mime_type, byte_size, storage_state, hlc_updated)
       VALUES (?, ?, 'image', 'image/jpeg', 1200, 'local_only', ?);`,
      [mediaBlobId, 'a'.repeat(64), ctx.next().hlc]
    );
    upsertLink(
      driver,
      { scopeCarnetId: carnetId, sourceId: rPresentation.id, targetId: mediaBlobId, relationType: 'media_attachment' },
      ctx.next()
    );

    // 1. Parité stricte Voie 1 (simple) vs Voie 2 (boolean) sur recherche milieu de mot (`includes()`)
    const simpleMid = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      searchQuery: 'tation',
      searchMode: 'simple',
      limit: 30,
      offset: 0,
    });
    const boolMid = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      searchQuery: 'tation ET bail',
      searchMode: 'boolean',
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(simpleMid.items.map((r) => r.id), [rPresentation.id]);
    assert.deepEqual(boolMid.items.map((r) => r.id), simpleMid.items.map((r) => r.id));

    // 2. Libellés résolus du Carnet (catégorie, priorité custom, statut custom) en simple vs boolean
    for (const term of ['Juridique', 'Stratégique', 'Validation']) {
      const sRes = queryRecordsPage(driver, {
        ownerCarnetId: carnetId,
        searchQuery: term,
        searchMode: 'simple',
        limit: 30,
        offset: 0,
      });
      const bRes = queryRecordsPage(driver, {
        ownerCarnetId: carnetId,
        searchQuery: `${term} ET bail`,
        searchMode: 'boolean',
        limit: 30,
        offset: 0,
      });
      assert.deepEqual(sRes.items.map((r) => r.id), [rPresentation.id], `Libellé résolu "${term}" doit matcher`);
      assert.deepEqual(bRes.items.map((r) => r.id), sRes.items.map((r) => r.id));
    }

    // 3. C1-12 : onlyRecurring exclut enabled:false ET isException:true
    const recOnly = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      onlyRecurring: true,
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(
      new Set(recOnly.items.map((r) => r.id)),
      new Set([rPresentation.id, rRecMonthly.id])
    );

    // 4. recurrenceUnits
    const weeklyOnly = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      recurrenceUnits: ['weekly'],
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(weeklyOnly.items.map((r) => r.id), [rPresentation.id]);

    // 5. dateRange sur custom:* et primaryDateField: 'custom:*'
    const customRange = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      primaryDateField: 'custom:date_controle',
      dateRange: { field: 'primary', fromIso: '2026-05-11', toIso: '2026-05-16' },
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(
      new Set(customRange.items.map((r) => r.id)),
      new Set([rPresentation.id, rRecDisabled.id])
    );

    // 6. Filtres rapides V1 (overdue, today, this_week, this_month, onlyDuplicates, hasMedia)
    const qOverdue = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      primaryDateField: 'start',
      quickDateFilter: 'overdue',
      nowUtcMs: nowMs,
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(qOverdue.items.map((r) => r.id), [rPresentation.id]);

    const qToday = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      primaryDateField: 'start',
      quickDateFilter: 'today',
      nowUtcMs: nowMs,
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(new Set(qToday.items.map((r) => r.id)), new Set([rRecDisabled.id, rDuplicateAndMedia.id]));

    const qWeek = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      primaryDateField: 'start',
      quickDateFilter: 'this_week',
      nowUtcMs: nowMs,
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(
      new Set(qWeek.items.map((r) => r.id)),
      new Set([rRecDisabled.id, rRecException.id, rDuplicateAndMedia.id])
    );

    const qMonth = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      primaryDateField: 'start',
      quickDateFilter: 'this_month',
      nowUtcMs: nowMs,
      limit: 30,
      offset: 0,
    });
    assert.equal(qMonth.totalCount, 5);

    const qDups = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      onlyDuplicates: true,
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(new Set(qDups.items.map((r) => r.id)), new Set([rRecMonthly.id, rDuplicateAndMedia.id]));

    const qMedia = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      hasMedia: true,
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(new Set(qMedia.items.map((r) => r.id)), new Set([rPresentation.id, rDuplicateAndMedia.id]));

    // 7. Option M1 (C3-14) : isolation stricte par facetKey + « Sans catégorie » (__none__)
    const onlyCatA = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      categoryFilterByFacet: { [catFacetA]: ['cat_jur'] },
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(onlyCatA.items.map((r) => r.id), [rPresentation.id]);

    const onlyCatB = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      categoryFilterByFacet: { [catFacetB]: ['cat_jur'] },
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(onlyCatB.items.map((r) => r.id), [rRecDisabled.id]);

    const uncategorizedGlobal = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      categoryIds: ['__none__'],
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(
      new Set(uncategorizedGlobal.items.map((r) => r.id)),
      new Set([rRecException.id, rRecMonthly.id, rDuplicateAndMedia.id])
    );

    // 8. Multi-tri empilé (status ASC -> priority DESC dynamique -> duree ASC)
    const multiSorted = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      primaryDateField: 'start',
      quickDateFilter: 'this_month',
      nowUtcMs: nowMs,
      sortCriteria: [
        { field: 'status', direction: 'asc' },
        { field: 'priority', direction: 'desc' },
        { field: 'duree', direction: 'asc' },
      ],
      limit: 30,
      offset: 0,
    });
    // status 'nouveau': rPresentation (critique dyn) avant rDuplicateAndMedia (important)
    // status 'active': rRecException (important) avant rRecDisabled (normale, 45m) avant rRecMonthly (normale, 60m)
    assert.deepEqual(
      multiSorted.items.map((r) => r.id),
      [rPresentation.id, rDuplicateAndMedia.id, rRecException.id, rRecDisabled.id, rRecMonthly.id]
    );

    // 9. Parité SQL Voie 1 vs RAM Voie 2 sur tri simple (start_local ASC)
    const sqlStartAsc = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      sortBy: 'start_local',
      sortDirection: 'asc',
      limit: 10,
      offset: 0,
    });
    const ramStartAsc = queryRecordsPage(driver, {
      ownerCarnetId: carnetId,
      sortCriteria: [
        { field: 'start', direction: 'asc' },
        { field: 'rank', direction: 'asc' },
      ],
      limit: 10,
      offset: 0,
    });
    assert.deepEqual(sqlStartAsc.items.map((r) => r.id), ramStartAsc.items.map((r) => r.id));
  } finally {
    driver.close();
  }
});

test('Prompt 4 (C3-12 & C3-15 négatifs) — Purge Option B sans résidu spaces.payload & priority dynamique inopérant si priorites désactivée', () => {
  const driver = createNodeSqliteTestDriver();
  try {
    initializeCanonicalDatabase(driver);
    const ctx = createCtxFactory('dev-neg');
    const carnetId = generateUuidV7();

    upsertSpace(
      driver,
      {
        id: carnetId,
        kind: 'carnet',
        name: 'Carnet Purge Complète',
        payload: {
          enabledModules: ['statuts', 'priorites', 'durees', 'planification-capacite'],
          priorites: { customPriorities: [{ id: 'p_x', label: 'Express' }] },
          customPriorities: [{ id: 'p_x', label: 'Express' }],
          defaultPriority: 'normale',
          defaultDurationMinutes: 45,
          briqueConfigs: {
            'planification-capacite': { maxPerDay: 5, autoReportOverdueToToday: false },
          },
        },
      },
      ctx.next()
    );

    upsertRecord(
      driver,
      {
        ownerCarnetId: carnetId,
        title: 'Fiche riche',
        priorityCode: 'urgent',
        startLocal: '2026-05-01',
        facets: {
          priorites: { customPriorityId: 'p_x' },
          durees: { plannedMinutes: 45 },
          'planification-capacite': { lockedDay: '2026-05-01' },
        },
      },
      ctx.next()
    );

    const beforeSpace = getSpaceById(driver, carnetId)!;
    const beforeRecs = queryRecordsPage(driver, { ownerCarnetId: carnetId, limit: 30, offset: 0 }).items;
    assert.ok(prioritesPlugin.detecterUsageDansDonnees?.(beforeRecs, beforeSpace) !== null);
    assert.ok(dureesPlugin.detecterUsageDansDonnees?.(beforeRecs, beforeSpace) !== null);
    assert.ok(planificationCapaciteBriquePlugin.detecterUsageDansDonnees?.(beforeRecs, beforeSpace) !== null);

    // Purge Option B des 3 briques
    purgeBriqueFacetZeroTrace(driver, carnetId, 'priorites', ctx.next());
    purgeBriqueFacetZeroTrace(driver, carnetId, 'planification-capacite', ctx.next());
    purgeBriqueFacetZeroTrace(driver, carnetId, 'durees', ctx.next());

    const afterSpace = getSpaceById(driver, carnetId)!;
    const afterRecs = queryRecordsPage(driver, { ownerCarnetId: carnetId, limit: 30, offset: 0 }).items;

    // 0 résidu dans spaces.payload & fieldHlc
    for (const key of ['priorites', 'customPriorities', 'defaultPriority', 'defaultDurationMinutes', 'briqueConfigs', 'durees']) {
      assert.equal(key in afterSpace.payload, false, `Résidu interdit "${key}" encore présent dans spaces.payload`);
    }
    for (const hlcKey of Object.keys(afterSpace.fieldHlc)) {
      assert.equal(
        hlcKey.startsWith('payload.priorites') ||
          hlcKey.startsWith('payload.customPriorities') ||
          hlcKey.startsWith('payload.defaultPriority') ||
          hlcKey.startsWith('payload.defaultDurationMinutes') ||
          hlcKey.startsWith('payload.briqueConfigs'),
        false,
        `Résidu fieldHlc interdit "${hlcKey}"`
      );
    }
    assert.equal(prioritesPlugin.detecterUsageDansDonnees?.(afterRecs, afterSpace), null);
    assert.equal(dureesPlugin.detecterUsageDansDonnees?.(afterRecs, afterSpace), null);
    assert.equal(planificationCapaciteBriquePlugin.detecterUsageDansDonnees?.(afterRecs, afterSpace), null);

    // C3-15 négatif : brique priorites désactivée => critique_dynamic & tri priority dynamique inopérants
    const disabledCarnetId = generateUuidV7();
    const enabledCarnetId = generateUuidV7();
    const nowMs = new Date(2026, 4, 15, 12, 0, 0).getTime();

    upsertSpace(
      driver,
      { id: disabledCarnetId, kind: 'carnet', name: 'Sans Priorités', payload: { enabledModules: ['statuts'] } },
      ctx.next()
    );
    upsertSpace(
      driver,
      { id: enabledCarnetId, kind: 'carnet', name: 'Avec Priorités', payload: { enabledModules: ['statuts', 'priorites'] } },
      ctx.next()
    );

    const dFuture = upsertRecord(
      driver,
      { ownerCarnetId: disabledCarnetId, title: 'Futur A', rankKey: 'a0', priorityCode: 'urgent', startLocal: '2026-05-20' },
      ctx.next()
    );
    const dOverdue = upsertRecord(
      driver,
      { ownerCarnetId: disabledCarnetId, title: 'Retard B', rankKey: 'b0', priorityCode: 'urgent', startLocal: '2026-05-01' },
      ctx.next()
    );
    const eFuture = upsertRecord(
      driver,
      { ownerCarnetId: enabledCarnetId, title: 'Futur A', rankKey: 'a0', priorityCode: 'urgent', startLocal: '2026-05-20' },
      ctx.next()
    );
    const eOverdue = upsertRecord(
      driver,
      { ownerCarnetId: enabledCarnetId, title: 'Retard B', rankKey: 'b0', priorityCode: 'urgent', startLocal: '2026-05-01' },
      ctx.next()
    );

    // Sans brique priorites : 0 critique_dynamic et aucune promotion devant rankKey 'a0'
    const disabledCrit = queryRecordsPage(driver, {
      ownerCarnetId: disabledCarnetId,
      priorityFilter: ['critique_dynamic'],
      primaryDateField: 'start',
      nowUtcMs: nowMs,
      limit: 30,
      offset: 0,
    });
    assert.equal(disabledCrit.totalCount, 0);

    const disabledSort = queryRecordsPage(driver, {
      ownerCarnetId: disabledCarnetId,
      primaryDateField: 'start',
      nowUtcMs: nowMs,
      sortCriteria: [{ field: 'priority', direction: 'desc' }],
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(disabledSort.items.map((r) => r.id), [dFuture.id, dOverdue.id]);

    // Avec brique priorites active : urgent en retard promu Critique et classé en tête
    const enabledCrit = queryRecordsPage(driver, {
      ownerCarnetId: enabledCarnetId,
      priorityFilter: ['critique_dynamic'],
      primaryDateField: 'start',
      nowUtcMs: nowMs,
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(enabledCrit.items.map((r) => r.id), [eOverdue.id]);

    const enabledSort = queryRecordsPage(driver, {
      ownerCarnetId: enabledCarnetId,
      primaryDateField: 'start',
      nowUtcMs: nowMs,
      sortCriteria: [{ field: 'priority', direction: 'desc' }],
      limit: 30,
      offset: 0,
    });
    assert.deepEqual(enabledSort.items.map((r) => r.id), [eOverdue.id, eFuture.id]);
  } finally {
    driver.close();
  }
});
