/**
 * @file src/__tests__/queryUiBusAndCrashGuard.test.ts
 * @description Tests unitaires du Lot 3.3.7 : `QueryBus`, `UiActionBus` et `crashGuard.ts`
 *   (incluant les 3 catégories négatives : absence de handler, échec export de secours, cycle dispose()).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import type { JsonObject } from '../contracts/core.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { PaginatedRecordsPage, PaginatedRecordsQuery } from '../contracts/workers.ts';
import { createDataDictionary } from '../i18n/dataDictionary.ts';
import { i18n } from '../i18n/i18n.ts';
import { MAX_ANONYMIZED_ERROR_LOG, createCrashGuard, type CrashGuardWindowLike } from '../kernel/crashGuard.ts';
import {
  MAX_QUERY_PAGE_LIMIT, MIN_QUERY_PAGE_LIMIT, createQueryBus, createUiActionBus, type QueryBusDataPort,
} from '../kernel/queryAndUiBus.ts';
import { MockEvent, installDomHarness } from './helpers/domTestHarness.ts';

function makeSpace(id: string, name: string, payload: JsonObject = {}): CanonicalSpace {
  return {
    id, kind: 'carnet', name, templateId: 'tpl-custom', payload, fieldHlc: {},
    schemaVersion: 1, hlcUpdated: '1700000000000-0000-node1', deletedAt: null,
  };
}

function makeRecord(id: string, ownerCarnetId: string | null, title: string, vaultScope: string | null = null): CanonicalRecord {
  return {
    id, ownerCarnetId, parentId: null, kind: 'element', rankKey: 'a0', title, timeMode: 'none',
    startLocal: null, endLocal: null, startTz: null, endTz: null, startUtcMs: null, endUtcMs: null,
    dueLocal: null, dueUtcMs: null, reminders: [], statusCode: 'active', priorityCode: 'normale',
    facets: {}, fieldHlc: {}, vaultScope, encryptedPayload: null, schemaVersion: 1,
    createdBy: null, updatedBy: null, createdAtMs: 1700000000000, updatedAtMs: 1700000000000,
    hlcUpdated: '1700000000000-0000-node1', archivedAtMs: null, archivePackId: null,
    sealedHash: null, recurrenceOriginKey: null, trashedAtMs: null, deletedAt: null,
  };
}

function createFakeDataPort(seed: {
  readonly spaces: readonly CanonicalSpace[];
  readonly records: readonly CanonicalRecord[];
  readonly links?: readonly CanonicalLink[];
  readonly onQueryRecords?: (q: PaginatedRecordsQuery) => Promise<PaginatedRecordsPage>;
}): { readonly port: QueryBusDataPort; readonly capturedQueries: PaginatedRecordsQuery[] } {
  const capturedQueries: PaginatedRecordsQuery[] = [];
  const port: QueryBusDataPort = {
    async queryRecords(query) {
      capturedQueries.push(query);
      if (seed.onQueryRecords) return { page: await seed.onQueryRecords(query) };
      const matched = seed.records.filter((r) => (query.ownerCarnetId === null ? true : r.ownerCarnetId === query.ownerCarnetId));
      const sliced = matched.slice(query.offset, query.offset + query.limit);
      const hasMore = query.offset + sliced.length < matched.length;
      return { page: { items: sliced, totalCount: matched.length, hasMore, nextOffset: hasMore ? query.offset + sliced.length : null } };
    },
    async getRecord(recordId) { return { record: seed.records.find((r) => r.id === recordId) ?? null }; },
    async getSpace(spaceId) { return { space: seed.spaces.find((s) => s.id === spaceId) ?? null }; },
    async listSpaces(kind) { return { spaces: kind ? seed.spaces.filter((s) => s.kind === kind) : [...seed.spaces] }; },
    async queryLinks(params) {
      const links = (seed.links ?? []).filter((l) => l.sourceId === params.recordId || l.targetId === params.recordId);
      return { links, incomingCount: links.filter((l) => l.targetId === params.recordId).length };
    },
  };
  return { port, capturedQueries };
}

test('QueryBus — compteur monotone requestSeq, détection de réponse périmée et plafond 30..80', async () => {
  const carnetA = '01950000-0000-7000-8000-000000000001';
  let releaseFirst!: () => void;
  const firstBarrier = new Promise<void>((resolve) => { releaseFirst = resolve; });
  const rec1 = makeRecord('01950000-0000-7000-8000-000000000011', carnetA, 'Premier');
  const rec2 = makeRecord('01950000-0000-7000-8000-000000000012', carnetA, 'Second');
  let callIndex = 0;

  const { port, capturedQueries } = createFakeDataPort({
    spaces: [makeSpace(carnetA, 'Carnet A')],
    records: [rec1, rec2],
    onQueryRecords: async () => {
      callIndex += 1;
      if (callIndex === 1) {
        await firstBarrier;
        return { items: [rec1], totalCount: 1, hasMore: false, nextOffset: null };
      }
      return { items: [rec2], totalCount: 1, hasMore: false, nextOffset: null };
    },
  });

  const queryBus = createQueryBus({ dataPort: port });
  assert.equal(queryBus.nextRequestSeq(), 1);
  assert.equal(queryBus.nextRequestSeq(), 2);

  const pSlow = queryBus.queryRecords({ ownerCarnetId: carnetA, limit: 5, offset: 0 });
  const pFast = queryBus.queryRecords({ ownerCarnetId: carnetA, limit: 999, offset: 0 });
  const latestSeq = queryBus.getLatestRequestSeq();
  assert.equal(latestSeq, 4);

  const fastRes = await pFast;
  assert.equal(fastRes.requestSeq, 4);
  assert.equal(fastRes.requestSeq < latestSeq, false);

  releaseFirst();
  const slowRes = await pSlow;
  assert.equal(slowRes.requestSeq, 3);
  assert.equal(slowRes.requestSeq < latestSeq, true, 'La vue détecte que la réponse #3 est obsolète');
  assert.equal(capturedQueries[0].limit, MIN_QUERY_PAGE_LIMIT);
  assert.equal(capturedQueries[1].limit, MAX_QUERY_PAGE_LIMIT);
});

test('QueryBus — étanchéité stricte vault_scope Cloud IA (Arbitrage n°29), opt-in explicite et getSchemaSummary', async () => {
  const carnetClear = '01950000-0000-7000-8000-000000000101';
  const carnetVault = '01950000-0000-7000-8000-000000000102';
  const tableMain = '01950000-0000-7000-8000-000000000109';

  const clearSpace = makeSpace(carnetClear, 'Carnet Public', {
    enabledModules: ['budget'],
    customFields: [{ fieldId: 'montant', type: 'money_cents', customLabel: 'Montant TTC', unit: 'EUR', order: 1 }],
    tables: [{ id: tableMain, label: 'Dépenses', fields: [{ fieldId: 'fournisseur', type: 'text', customLabel: 'Fournisseur', order: 2 }] }],
  });
  const vaultSpace = makeSpace(carnetVault, 'Carnet Coffre', { vaultKeyRing: { keyId: 'vk-1', wrappedKeys: {} } });
  const recClear = makeRecord('01950000-0000-7000-8000-000000000201', carnetClear, 'Facture claire');
  const recClear2 = makeRecord('01950000-0000-7000-8000-000000000203', carnetClear, 'Note claire');
  const recVault = makeRecord('01950000-0000-7000-8000-000000000202', carnetVault, 'Secret bancaire', carnetVault);
  const linkClearOnly: CanonicalLink = {
    id: '01950000-0000-7000-8000-000000000301', scopeCarnetId: carnetClear,
    sourceId: recClear.id, targetId: recClear2.id, relationType: 'related', meta: {},
    schemaVersion: 1, hlcUpdated: '1700000000000-0000-node1', deletedAt: null,
  };
  const linkVaultScoped: CanonicalLink = {
    id: '01950000-0000-7000-8000-000000000302', scopeCarnetId: carnetVault,
    sourceId: recClear.id, targetId: recVault.id, relationType: 'references', meta: {},
    schemaVersion: 1, hlcUpdated: '1700000000000-0000-node1', deletedAt: null,
  };
  const linkCrossToVault: CanonicalLink = {
    id: '01950000-0000-7000-8000-000000000303', scopeCarnetId: carnetClear,
    sourceId: recClear.id, targetId: recVault.id, relationType: 'mentions', meta: {},
    schemaVersion: 1, hlcUpdated: '1700000000000-0000-node1', deletedAt: null,
  };

  const { port } = createFakeDataPort({
    spaces: [clearSpace, vaultSpace],
    records: [recClear, recClear2, recVault],
    links: [linkClearOnly, linkVaultScoped, linkCrossToVault],
  });
  const dict = createDataDictionary(i18n);
  dict.registerEntry({
    carnetId: carnetClear, tableId: tableMain, fieldId: 'budget_plafond',
    sourceKind: 'brique', briqueId: 'budget', shortLabelFallback: 'Plafond', valueType: 'money_cents',
  });

  const queryBus = createQueryBus({ dataPort: port, dataDictionary: dict });

  const aiSpaces = await queryBus.listSpaces('carnet', { actorKind: 'ai', cloudContext: true });
  assert.deepEqual(aiSpaces.map((s) => s.id), [carnetClear]);
  assert.equal(await queryBus.getRecord(recVault.id, { actorKind: 'ai', cloudContext: true }), null);

  // P0.4 : getSpace et queryLinks excluent vault_scope en Cloud IA sauf opt-in explicite
  assert.equal(await queryBus.getSpace(carnetVault, { actorKind: 'ai', cloudContext: true }), null);
  assert.equal(
    (await queryBus.getSpace(carnetVault, { actorKind: 'ai', cloudContext: true, allowVaultOptInCarnetIds: [carnetVault] }))?.id,
    carnetVault
  );
  const aiLinksBlocked = await queryBus.queryLinks({ recordId: recClear.id, actorKind: 'ai', cloudContext: true });
  assert.deepEqual(aiLinksBlocked.map((l) => l.id), [linkClearOnly.id]);
  const aiLinksOptIn = await queryBus.queryLinks({
    recordId: recClear.id, actorKind: 'ai', cloudContext: true, allowVaultOptInCarnetIds: [carnetVault],
  });
  assert.equal(aiLinksOptIn.length, 3);

  const blockedQuery = await queryBus.queryRecords({ ownerCarnetId: carnetVault, limit: 50, offset: 0, actorKind: 'ai', cloudContext: true });
  assert.deepEqual(blockedQuery.page, { items: [], totalCount: 0, hasMore: false, nextOffset: null });
  assert.equal(blockedQuery.excludedVaultCount >= 1, true);

  const globalQuery = await queryBus.queryRecords({ ownerCarnetId: null, limit: 50, offset: 0, actorKind: 'ai', cloudContext: true });
  assert.deepEqual(globalQuery.page.items.map((r) => r.id), [recClear.id, recClear2.id]);
  assert.equal(globalQuery.excludedVaultCount, 1);

  const optInQuery = await queryBus.queryRecords({
    ownerCarnetId: carnetVault, limit: 50, offset: 0, actorKind: 'ai', cloudContext: true, allowVaultOptInCarnetIds: [carnetVault],
  });
  assert.deepEqual(optInQuery.page.items.map((r) => r.id), [recVault.id]);
  assert.equal(optInQuery.excludedVaultCount, 0);

  const summary = await queryBus.getSchemaSummary(carnetClear, tableMain);
  assert.deepEqual(summary.fields.map((f) => f.fieldId).sort(), ['fournisseur', 'montant']);
  assert.equal(summary.dictionary.some((d) => d.fieldId === 'budget_plafond'), true);
});

test('QueryBus — relais PaginatedRecordsQuery I.3 sans mutation et 4 nouveaux FieldType (url, email, phone, address)', async () => {
  const carnetA = '01950000-0000-7000-8000-000000000501';
  const carnetB = '01950000-0000-7000-8000-000000000502';
  const tableId = '01950000-0000-7000-8000-000000000509';
  const spaceWithNewTypes = makeSpace(carnetA, 'Contacts', {
    customFields: [
      { fieldId: 'site', type: 'url', order: 1 },
      { fieldId: 'courriel', type: 'email', order: 2 },
      { fieldId: 'tel', type: 'phone', order: 3 },
      { fieldId: 'adr', type: 'address', order: 4 },
    ],
  });

  const { port, capturedQueries } = createFakeDataPort({ spaces: [spaceWithNewTypes], records: [] });
  const queryBus = createQueryBus({ dataPort: port });

  const carnetIds = [carnetA, carnetB];
  const mutableExclude: Array<'termine' | 'archivable' | 'supprime'> = ['termine', 'archivable'];
  const mutablePriority: Array<'urgent' | 'none' | 'faible'> = ['urgent', 'none'];
  const categoryIds = ['cat-1'];
  const dateRange = { field: 'due' as const, fromIso: '2026-01-01', toIso: '2026-12-31' };

  await queryBus.queryRecords({
    ownerCarnetId: null,
    carnetIds,
    tableId,
    excludeStatuses: mutableExclude,
    priorityFilter: mutablePriority,
    categoryIds,
    dateRange,
    hasReminders: true,
    onlyRecurring: false,
    onlyVaultScope: false,
    vaultLocked: true,
    sortBy: 'due_local',
    sortDirection: 'desc',
    limit: 50,
    offset: 0,
  });

  carnetIds.push('mutated');
  mutableExclude.push('supprime');
  mutablePriority.push('faible');
  categoryIds.push('cat-mutated');

  const relayed = capturedQueries[0];
  assert.deepEqual(relayed.carnetIds, [carnetA, carnetB]);
  assert.equal(relayed.tableId, tableId);
  assert.deepEqual(relayed.excludeStatuses, ['termine', 'archivable']);
  assert.deepEqual(relayed.priorityFilter, ['urgent', 'none']);
  assert.deepEqual(relayed.categoryIds, ['cat-1']);
  assert.deepEqual(relayed.dateRange, dateRange);
  assert.equal(relayed.hasReminders, true);
  assert.equal(relayed.onlyRecurring, false);
  assert.equal(relayed.onlyVaultScope, false);
  assert.equal(relayed.vaultLocked, true);
  assert.equal(relayed.sortBy, 'due_local');
  assert.equal(relayed.sortDirection, 'desc');

  const summary = await queryBus.getSchemaSummary(carnetA);
  assert.deepEqual(summary.fields.map((f) => f.type), ['url', 'email', 'phone', 'address']);
});

test('Audit 4.1a (P0.1) — QueryBus relaie les 6 filtres I.3 et verrouille carnetIds contre vault_scope Cloud IA', async () => {
  const carnetPublic = '01950000-0000-7000-8000-000000000501';
  const carnetVault = '01950000-0000-7000-8000-000000000502';
  const carnetOptIn = '01950000-0000-7000-8000-000000000503';

  const spaces = [
    makeSpace(carnetPublic, 'Public'),
    makeSpace(carnetVault, 'Coffre', { vault_keys: { k: 1 } }),
    makeSpace(carnetOptIn, 'Coffre Opt-In', { vault_keys: { k: 2 } }),
  ];
  const records = [
    makeRecord('01950000-0000-7000-8000-000000000601', carnetPublic, 'Note publique'),
    makeRecord('01950000-0000-7000-8000-000000000602', carnetPublic, 'Note coffrée', 'v1'),
    makeRecord('01950000-0000-7000-8000-000000000603', carnetVault, 'Secret bloqué', 'v2'),
    makeRecord('01950000-0000-7000-8000-000000000604', carnetOptIn, 'Secret autorisé', 'v3'),
  ];

  const { port, capturedQueries } = createFakeDataPort({
    spaces,
    records,
    onQueryRecords: async (q) => {
      const matched = records.filter((r) => {
        if (q.carnetIds && q.carnetIds.length > 0) {
          return r.ownerCarnetId !== null && q.carnetIds.includes(r.ownerCarnetId);
        }
        return q.ownerCarnetId === null ? true : r.ownerCarnetId === q.ownerCarnetId;
      });
      return { items: matched, totalCount: matched.length, hasMore: false, nextOffset: null };
    },
  });
  const queryBus = createQueryBus({ dataPort: port });

  // 1. Relais fidèle des 6 filtres I.3 avec clonage défensif de facetFilters
  const mutableFacetFilters: Record<string, string | number | boolean> = { 'finance.amount': 100 };
  await queryBus.queryRecords({
    ownerCarnetId: carnetPublic,
    onlyTrashed: true,
    searchMode: 'regex',
    searchCaseSensitive: true,
    nowUtcMs: 1_766_000_000_000,
    facetFilters: mutableFacetFilters,
    sortBy: 'facet',
    sortFacetKey: 'finance.amount',
    limit: 30,
    offset: 0,
  });
  mutableFacetFilters['other.x'] = 1;
  const relayed = capturedQueries[0];
  assert.equal(relayed.onlyTrashed, true);
  assert.equal(relayed.searchMode, 'regex');
  assert.equal(relayed.searchCaseSensitive, true);
  assert.equal(relayed.nowUtcMs, 1_766_000_000_000);
  assert.deepEqual(relayed.facetFilters, { 'finance.amount': 100 });
  assert.equal(relayed.sortBy, 'facet');
  assert.equal(relayed.sortFacetKey, 'finance.amount');

  // 2. Cloud IA avec ownerCarnetId opt-in mais carnetIds mixant opt-in + public + coffre non opt-in
  const countBeforeMixed = capturedQueries.length;
  const mixedRes = await queryBus.queryRecords({
    ownerCarnetId: carnetOptIn,
    carnetIds: [carnetOptIn, carnetPublic, carnetVault],
    actorKind: 'ai',
    cloudContext: true,
    allowVaultOptInCarnetIds: [carnetOptIn],
    limit: 50,
    offset: 0,
  });
  assert.equal(capturedQueries.length, countBeforeMixed + 1);
  assert.deepEqual(capturedQueries.at(-1)?.carnetIds, [carnetOptIn, carnetPublic]);
  assert.deepEqual(
    mixedRes.page.items.map((r) => r.id).sort(),
    ['01950000-0000-7000-8000-000000000601', '01950000-0000-7000-8000-000000000604']
  );
  assert.ok(mixedRes.excludedVaultCount >= 2);

  // 3. Cloud IA avec tous les carnetIds coffrés sans opt-in -> 0 appel dataPort.queryRecords
  const countBeforeBlocked = capturedQueries.length;
  const allBlocked = await queryBus.queryRecords({
    ownerCarnetId: carnetPublic,
    carnetIds: [carnetVault],
    actorKind: 'ai',
    cloudContext: true,
    limit: 50,
    offset: 0,
  });
  assert.equal(capturedQueries.length, countBeforeBlocked);
  assert.deepEqual(allBlocked.page.items, []);
  assert.equal(allBlocked.excludedVaultCount, 1);
});

test('UiActionBus — registerHandler, dispatchUiAction, désabonnement et AppContextSnapshot réactif', async () => {
  const uiBus = createUiActionBus({ locale: 'fr', activeViewId: 'kanban' });
  const receivedSnapshots: Array<string | null> = [];
  const unsubContext = uiBus.subscribeContext((snap) => { receivedSnapshots.push(snap.activeViewId); });

  // Négatif 1 : absence de gestionnaire enregistré -> retourne false
  assert.equal(await uiBus.dispatchUiAction({ kind: 'open_home' }), false);

  const openedCarnets: string[] = [];
  const unsubHandler = uiBus.registerHandler('open_carnet', (action) => { openedCarnets.push(action.carnetId); });
  assert.equal(await uiBus.dispatchUiAction({ kind: 'open_carnet', carnetId: '01950000-0000-7000-8000-000000000301' }), true);
  assert.deepEqual(openedCarnets, ['01950000-0000-7000-8000-000000000301']);

  unsubHandler();
  assert.equal(await uiBus.dispatchUiAction({ kind: 'open_carnet', carnetId: '01950000-0000-7000-8000-000000000302' }), false);

  uiBus.registerHandler('reset_filters', () => false);
  assert.equal(await uiBus.dispatchUiAction({ kind: 'reset_filters' }), false);

  uiBus.updateContextSnapshot({ activeViewId: 'table', selectedRecordIds: ['rec-1'] });
  const snapCopy = uiBus.getContextSnapshot();
  (snapCopy.selectedRecordIds as string[]).push('mutated-external');
  assert.deepEqual(uiBus.getContextSnapshot().selectedRecordIds, ['rec-1']);
  assert.deepEqual(receivedSnapshots, ['table']);

  // P2.3 : un abonné qui lève une exception ne bloque pas les suivants
  const throwingUnsub = uiBus.subscribeContext(() => { throw new Error('LISTENER_BOOM'); });
  const resilientSnapshots: Array<string | null> = [];
  const resilientUnsub = uiBus.subscribeContext((snap) => { resilientSnapshots.push(snap.activeViewId); });
  uiBus.updateContextSnapshot({ activeViewId: 'liste' });
  assert.deepEqual(resilientSnapshots, ['liste']);
  throwingUnsub();
  resilientUnsub();

  unsubContext();
  uiBus.updateContextSnapshot({ activeViewId: 'calendar' });
  assert.deepEqual(receivedSnapshots, ['table', 'liste']);
});

test('crashGuard — ring buffer 20 entrées anonymisées, 1 redémarrage max/Worker et révocation Blob URL', async () => {
  const harness = installDomHarness();
  try {
    const createdUrls: string[] = [];
    const revokedUrls: string[] = [];
    const winWithSpy = Object.assign(harness.window, {
      URL: {
        createObjectURL: () => { const u = `blob:cami-rescue-${createdUrls.length + 1}`; createdUrls.push(u); return u; },
        revokeObjectURL: (u: string) => { revokedUrls.push(u); },
      },
    }) as unknown as CrashGuardWindowLike;

    let dataRestarts = 0;
    let exportCalls = 0;
    const guard = createCrashGuard({
      doc: harness.document as unknown as Document,
      win: winWithSpy,
      now: () => 1700000000000,
      onRestartDataWorker: async () => { dataRestarts += 1; },
      onExportEmergencyZip: async () => { exportCalls += 1; return new Uint8Array([0x50, 0x4b, 0x03, 0x04]); },
    });

    for (let i = 1; i <= 23; i += 1) guard.recordError('window', `err_code_${i}`);
    guard.recordError('window', 'secret@mail.com');
    guard.recordError('promise', 'C:\\Users\\Alice\\Mon Carnet Secret.cami');

    const recent = guard.getRecentErrors();
    assert.equal(recent.length, MAX_ANONYMIZED_ERROR_LOG);
    const serialized = JSON.stringify(recent);
    assert.equal(serialized.includes('secret@mail.com'), false);
    assert.equal(serialized.includes('Alice'), false);
    assert.equal(serialized.includes('ERR_CODE_5'), false);
    assert.equal(recent.every((e) => /^[A-Z0-9_]{1,48}$/.test(e.code)), true);

    assert.deepEqual(await guard.handleWorkerFailure('data_worker', 'DATA_WORKER_CRASH'), { restarted: true });
    assert.equal(dataRestarts, 1);
    assert.equal(guard.isRescueScreenVisible(), false);

    assert.deepEqual(await guard.handleWorkerFailure('data_worker', 'DATA_WORKER_CRASH'), { restarted: false, rescueShown: true });
    assert.equal(dataRestarts, 1);
    assert.equal(guard.isRescueScreenVisible(), true);
    assert.equal(guard.getRescueElement()?.getAttribute('role'), 'alertdialog');
    assert.equal(guard.getRescueElement()?.getAttribute('aria-modal'), 'true');

    const exportBtn = harness.document.body.querySelector('[data-rescue-action="export-zip"]');
    assert.ok(exportBtn);
    exportBtn.click();
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(exportCalls, 1);
    assert.equal(createdUrls.length, 1);
    assert.equal(revokedUrls.length, 0, 'La révocation Blob URL doit être différée après anchor.click()');
    guard.dispose();
    assert.deepEqual(revokedUrls, createdUrls, 'dispose() doit révoquer immédiatement les Blob URL pendants');
  } finally {
    harness.cleanup();
  }
});

test('crashGuard (négatifs) — échec onExportEmergencyZip isolé & cycle installGlobalHandlers -> showRescueScreen -> dispose()', async () => {
  const harness = installDomHarness();
  try {
    let addedCount = 0;
    let removedCount = 0;
    const origAdd = harness.window.addEventListener.bind(harness.window);
    const origRemove = harness.window.removeEventListener.bind(harness.window);

    const spyWin: CrashGuardWindowLike = {
      document: harness.document as unknown as Document,
      URL: { createObjectURL: () => 'blob:unused', revokeObjectURL: () => {} },
      addEventListener(type, listener) { addedCount += 1; origAdd(type, listener); },
      removeEventListener(type, listener) { removedCount += 1; origRemove(type, listener); },
    };

    const guard = createCrashGuard({
      doc: harness.document as unknown as Document,
      win: spyWin,
      onExportEmergencyZip: async () => { throw new Error('OPFS_READ_FAILED'); },
    });

    guard.installGlobalHandlers();
    assert.equal(addedCount, 2);

    harness.window.dispatchEvent(new MockEvent('error', { error: new TypeError('secret@mail.com exploded') }));
    assert.equal(guard.getRecentErrors().at(-1)?.code, 'TYPE_ERROR');

    guard.showRescueScreen('FATAL_BOOT');
    assert.equal(guard.isRescueScreenVisible(), true);

    // Négatif 2 : échec de onExportEmergencyZip géré sans planter l'écran de secours
    harness.document.body.querySelector('[data-rescue-action="export-zip"]')!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(guard.isRescueScreenVisible(), true);
    assert.equal(guard.getRecentErrors().at(-1)?.code, 'RESCUE_EXPORT_FAILED');
    assert.equal(harness.document.body.querySelector('.cami-rescue-feedback')?.textContent, i18n.t('rescue.export_error'));

    // Négatif 3 : cycle complet -> dispose() nettoie écouteurs & DOM
    guard.dispose();
    assert.equal(removedCount, addedCount);
    assert.equal(guard.isRescueScreenVisible(), false);
    assert.equal(harness.document.body.querySelector('.cami-rescue-screen'), null);

    const countBefore = guard.getRecentErrors().length;
    harness.window.dispatchEvent(new MockEvent('unhandledrejection', { reason: new Error('after dispose') }));
    assert.equal(guard.getRecentErrors().length, countBefore);
  } finally {
    harness.cleanup();
  }
});
