/**
 * @file src/__tests__/briquesCategoriesRecurrences.test.ts
 * @description Tests unitaires, de couture réelle SQLite/CommandBus/recurrenceEngine
 *   et les 3 catégories de tests négatifs obligatoires pour :
 *   - `src/briques/categories/index.ts` (`Option M1`, multi-instances)
 *   - `src/briques/recurrences/index.ts` (`3` limites `RecurrenceEndRule` & pont `CommandBus`)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { JsonObject, RecurrenceIdempotencyKey, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { DataWorkerRequest } from '../contracts/workers.ts';
import { computeNextOccurrenceAfter, expandRecurrenceWindow } from '../compute/recurrenceEngine.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { createDataWorkerController, type DataWorkerDriverLike } from '../data-engine/data.worker.ts';
import { createDataWorkerClient, type WorkerPortLike } from '../data-engine/dataWorkerClient.ts';
import { createDataDictionary } from '../i18n/dataDictionary.ts';
import { i18n } from '../i18n/i18n.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createUndoStack } from '../kernel/undoStack.ts';
import { createUserContext } from '../kernel/userContext.ts';
import categoriesDefault, {
  buildPassThroughCategoryFacetUpdate,
  categoriesBriquePlugin,
  getCategoriesDictionaryEntries,
  readCategoriesCatalogFromSpace,
  readSelectedCategoryIds,
  resolveCategoriesFacetKey,
  validateNewCategoryLabel,
  type CategoriesCatalogChange,
  type CategoriesFacetChange,
  type CategoryItemDef,
} from '../briques/categories/index.ts';
import recurrencesDefault, {
  buildDisabledRecurrenceFacet,
  createRecurrenceBadgeElement,
  getRecurrencesDictionaryEntries,
  readRecurrenceEditorRule,
  recurrencesBriquePlugin,
  toCanonicalRecurrenceFacet,
  triggerCompleteRecurrence,
  triggerDetachRecurrence,
  validateRecurrenceRuleDraft,
  type RecurrenceEditorRule,
  type RecurrenceFacetChange,
} from '../briques/recurrences/index.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import { createNodeSqliteTestDriver, type NodeSqliteTestDriver } from './helpers/nodeSqliteTestDriver.ts';

function toWorkerDriver(baseDriver: NodeSqliteTestDriver): DataWorkerDriverLike {
  return {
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
}

async function createRealIntegrationEnv() {
  const baseDriver = createNodeSqliteTestDriver();
  let clock = 1_766_100_000_000;
  const nextNow = (): number => {
    clock += 10;
    return clock;
  };
  let portRef: WorkerPortLike | null = null;
  let terminated = false;

  const controller = createDataWorkerController({
    openDriver: async () => toWorkerDriver(baseDriver),
    postMessage: (msg) => {
      if (terminated) return;
      const cloned = structuredClone(msg);
      queueMicrotask(() => {
        if (!terminated) portRef?.onmessage?.({ data: cloned });
      });
    },
    now: nextNow,
  });

  const client = createDataWorkerClient({
    timeoutMs: 5_000,
    workerFactory: () => {
      portRef = {
        onmessage: null,
        onerror: null,
        onmessageerror: null,
        postMessage(rawReq) {
          if (terminated) return;
          const clonedReq = structuredClone(rawReq) as DataWorkerRequest;
          queueMicrotask(() => {
            void (async () => {
              if (terminated) return;
              const rawResp = await controller.handleRequest(clonedReq);
              if (terminated) return;
              portRef?.onmessage?.({ data: structuredClone(rawResp) });
            })();
          });
        },
        terminate() {
          terminated = true;
        },
      };
      return portRef;
    },
  });

  await client.init();
  const userContext = createUserContext();
  const entitlementGate = createEntitlementGate();
  const undoStack = createUndoStack();
  const bus = createCommandBus({
    dataPort: client,
    userContext,
    entitlementGate,
    undoStack,
    now: nextNow,
  });

  const cleanup = (): void => {
    client.terminate();
    baseDriver.close();
  };

  return { client, bus, baseDriver, cleanup, nextNow };
}

function toCatalogSlot(items: readonly CategoryItemDef[]): JsonObject {
  return {
    items: items.map((item) => ({ id: item.id, label: item.label, toneId: item.toneId })),
  };
}

function makeSpace(
  overrides: Partial<CanonicalSpace> & Pick<CanonicalSpace, 'id' | 'kind' | 'name'>
): CanonicalSpace {
  return {
    templateId: '1',
    payload: {},
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
    ...overrides,
  };
}

function makeRecord(
  overrides: Partial<CanonicalRecord> & Pick<CanonicalRecord, 'id' | 'title'>
): CanonicalRecord {
  return {
    ownerCarnetId: 'carnet-default',
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    timeMode: 'none',
    startLocal: null,
    endLocal: null,
    startTz: null,
    endTz: null,
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'active' as SystemStatusCode,
    priorityCode: 'normale',
    facets: {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_766_100_000_000,
    updatedAtMs: 1_766_100_000_000,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...overrides,
  };
}

function makeRule(overrides: Partial<RecurrenceEditorRule> = {}): RecurrenceEditorRule {
  return {
    frequency: 'weekly',
    interval: 1,
    occurrencesPerDay: 1,
    byWeekdays: [1],
    monthlyMode: 'month_day',
    byMonthDay: 15,
    nthOrdinal: 1,
    nthWeekday: 1,
    byWeeksOfMonth: [],
    byWeekDaysMap: {},
    byMonths: [],
    yearlyMode: 'month_day',
    anchor: 'due',
    businessDaysOnly: false,
    endMode: 'never',
    untilDate: '',
    maxCount: 10,
    durationAmount: 3,
    durationUnit: 'month',
    ...overrides,
  };
}

function makeOccKey(seriesId: UUIDv7, originDate: string, occIdx: number): RecurrenceIdempotencyKey {
  return {
    seriesId,
    originDate,
    occIdx,
    serialized: `${seriesId}|${originDate}|${occIdx}`,
  };
}

function countOf(items: ArrayLike<unknown>): number {
  return items.length;
}

test('Contrats BriquePlugin, Option M1 et DataDictionary pour categories et recurrences', () => {
  assert.equal(categoriesDefault, categoriesBriquePlugin);
  assert.equal(recurrencesDefault, recurrencesBriquePlugin);

  assert.equal(categoriesBriquePlugin.briqueId, 'categories');
  assert.equal(categoriesBriquePlugin.labelKey, 'brique.categories.label');
  assert.equal(categoriesBriquePlugin.alwaysActive, false);
  assert.equal(categoriesBriquePlugin.allowMultipleInstances, true);
  assert.equal(categoriesBriquePlugin.requiredCapability, 'brique:categories');

  assert.equal(recurrencesBriquePlugin.briqueId, 'recurrences');
  assert.equal(recurrencesBriquePlugin.labelKey, 'brique.recurrences.label');
  assert.equal(recurrencesBriquePlugin.alwaysActive, false);
  assert.equal(recurrencesBriquePlugin.allowMultipleInstances, false);
  assert.equal(recurrencesBriquePlugin.requiredCapability, 'brique:recurrences');

  const instUuid = generateUuidV7();
  const instKey = `categories:${instUuid}`;
  assert.equal(resolveCategoriesFacetKey(), 'categories');
  assert.equal(resolveCategoriesFacetKey(instKey), instKey);
  assert.throws(() => resolveCategoriesFacetKey(`priorites:${instUuid}`), /invalide/i);
  assert.throws(() => resolveCategoriesFacetKey('categories:../bad'), /invalide/i);
  assert.throws(() => resolveCategoriesFacetKey('categories:'), /invalide/i);

  const dict = createDataDictionary(i18n);
  dict.registerEntries(getCategoriesDictionaryEntries('c-1', instKey));
  dict.registerEntries(getRecurrencesDictionaryEntries('c-1'));
  const entries = dict.listEntries({ carnetId: 'c-1', enabledBriqueIds: ['categories', 'recurrences'] });
  assert.ok(entries.some((e) => e.fieldId === `${instKey}.category_ids`));
  assert.ok(entries.some((e) => e.fieldId === 'recurrences.rule'));
});

test('Couture réelle sans mock : categories Option M1, recurrences max_count:2, CommandBus et purge_zero_trace', async () => {
  const harness = installDomHarness();
  const env = await createRealIntegrationEnv();
  try {
    const carnetId = generateUuidV7();
    const catInstanceId = `categories:${generateUuidV7()}`;
    const catA: CategoryItemDef = { id: generateUuidV7(), label: 'Travail', toneId: '2' };
    const catB: CategoryItemDef = { id: generateUuidV7(), label: 'Prioritaire', toneId: '5' };

    const carnetSpace = makeSpace({
      id: carnetId,
      kind: 'carnet',
      name: 'Carnet Couture',
      payload: {
        enabledModules: [catInstanceId, 'recurrences'],
        [catInstanceId]: toCatalogSlot([catA, catB]),
      },
    });
    const spRes = await env.bus.dispatch({ kind: 'space.upsert', space: carnetSpace });
    assert.equal(spRes.ok, true);

    const readCatalog = readCategoriesCatalogFromSpace(carnetSpace, catInstanceId);
    assert.equal(readCatalog.length, 2);

    const seriesId = generateUuidV7();
    const recRule = makeRule({
      frequency: 'daily',
      interval: 1,
      endMode: 'max_count',
      maxCount: 2,
    });
    const recFacet = toCanonicalRecurrenceFacet(recRule);
    const seriesRecord = makeRecord({
      id: seriesId,
      ownerCarnetId: carnetId,
      title: 'Point quotidien',
      statusCode: 'en_attente',
      startLocal: '2026-06-01',
      dueLocal: '2026-06-01',
      facets: {
        [catInstanceId]: { categoryIds: [catA.id, catB.id] },
        recurrences: recFacet,
      },
    });
    const createRes = await env.bus.dispatch({
      kind: 'record.create',
      record: seriesRecord,
      targetCarnetId: carnetId,
    });
    assert.equal(createRes.ok, true);

    // Vérification du moteur recurrenceEngine : exactement 2 occurrences autorisées
    const expanded = expandRecurrenceWindow({
      seriesRecords: [seriesRecord],
      windowStartIso: '2026-06-01',
      windowEndIso: '2026-06-10',
    });
    assert.equal(expanded.occurrences.length, 2);
    assert.equal(expanded.occurrences[0].startLocal, '2026-06-01');
    assert.equal(expanded.occurrences[1].startLocal, '2026-06-02');
    assert.equal(computeNextOccurrenceAfter(seriesRecord, '2026-06-01', 0)?.startLocal, '2026-06-02');
    assert.equal(computeNextOccurrenceAfter(seriesRecord, '2026-06-02', 1), null);

    // Déclenchement réel record.complete_recurrence via le pont de la brique
    const occ1Key = makeOccKey(seriesId, '2026-06-01', 0);
    const completeRes = await triggerCompleteRecurrence(env.bus, {
      seriesRecordId: seriesId,
      idempotencyKey: occ1Key,
      completedAtMs: env.nextNow(),
      targetCarnetId: carnetId,
    });
    assert.equal(completeRes.ok, true);

    const occ2Key = makeOccKey(seriesId, '2026-06-02', 1);
    const afterComplete = await env.client.getRecord(seriesId);
    assert.ok(afterComplete.record !== null);
    assert.equal(readSelectedCategoryIds(afterComplete.record!, catInstanceId).length, 2);

    const occRows = await env.client.queryRecords({
      ownerCarnetId: carnetId,
      includeArchived: true,
      includeTrashed: false,
      limit: 50,
      offset: 0,
    });
    const materializedOcc = occRows.page.items.find(
      (r) => r.id !== seriesId && r.statusCode === 'termine' && r.recurrenceOriginKey === null
    );
    assert.ok(materializedOcc !== undefined, 'Clone historique Q9 Option 2 présent dans SQLite');
    assert.equal(materializedOcc!.statusCode, 'termine');
    assert.equal(materializedOcc!.facets.recurrences, undefined);
    assert.equal(
      (materializedOcc!.facets.core as Record<string, unknown> | undefined)?.statusBeforeComplete,
      'en_attente'
    );

    // Badge vectoriel série active : #cami-ico-recurrence
    const seriesBadge = createRecurrenceBadgeElement(afterComplete.record!, {
      doc: harness.document as unknown as Document,
    });
    assert.ok(seriesBadge !== null);
    assert.equal(seriesBadge!.getAttribute('data-recurrence-state'), 'series');
    const seriesUse = seriesBadge!.querySelector('use');
    assert.ok(seriesUse !== null);
    assert.equal(seriesUse!.getAttribute('href'), '#cami-ico-recurrence');

    // Déclenchement réel record.detach_recurrence -> #cami-ico-recurrence-exception
    const detachRes = await triggerDetachRecurrence(env.bus, {
      seriesRecordId: seriesId,
      idempotencyKey: occ2Key,
      targetCarnetId: carnetId,
      overridePatch: { title: 'Point exceptionnel' },
    });
    assert.equal(detachRes.ok, true);

    const afterDetachRows = await env.client.queryRecords({
      ownerCarnetId: carnetId,
      includeArchived: true,
      includeTrashed: false,
      limit: 50,
      offset: 0,
    });
    const detachedOcc = afterDetachRows.page.items.find((r) => r.recurrenceOriginKey === occ2Key.serialized);
    assert.ok(detachedOcc !== undefined, 'Occurrence détachée matérialisée dans SQLite');
    assert.equal(detachedOcc!.title, 'Point exceptionnel');
    assert.equal((detachedOcc!.facets.recurrences as Record<string, unknown>).isException, true);

    const excBadge = createRecurrenceBadgeElement(detachedOcc!, {
      doc: harness.document as unknown as Document,
    });
    assert.ok(excBadge !== null);
    assert.equal(excBadge!.getAttribute('data-recurrence-state'), 'exception');
    const excUse = excBadge!.querySelector('use');
    assert.ok(excUse !== null);
    assert.equal(excUse!.getAttribute('href'), '#cami-ico-recurrence-exception');

    // Purge Zéro Trace ciblée sur categories:<uuidv7> sans toucher recurrences
    const purgeRes = await env.bus.dispatch({
      kind: 'brique.purge_zero_trace',
      carnetId,
      briqueId: 'categories',
      instanceId: catInstanceId,
      confirmedDoubleCheck: true,
    });
    assert.equal(purgeRes.ok, true);

    const postPurgeRecord = await env.client.getRecord(seriesId);
    assert.ok(postPurgeRecord.record !== null);
    assert.equal(postPurgeRecord.record!.facets[catInstanceId], undefined);
    assert.ok(postPurgeRecord.record!.facets.recurrences !== undefined);

    const postPurgeSpace = await env.client.getSpace(carnetId);
    const enabledAfter = (postPurgeSpace.space?.payload?.enabledModules ?? []) as string[];
    assert.equal(enabledAfter.includes(catInstanceId), false);
    assert.equal(enabledAfter.includes('recurrences'), true);
    assert.equal(postPurgeSpace.space?.payload?.[catInstanceId], undefined);
  } finally {
    recurrencesBriquePlugin.unmount();
    categoriesBriquePlugin.unmount();
    env.cleanup();
    harness.cleanup();
  }
});

test('Test négatif (1) : annulation / réinitialisation d une édition de récurrence conserve la règle persistée', async () => {
  const harness = installDomHarness();
  try {
    const container = harness.document.createElement('div');
    const initialRule = makeRule({ frequency: 'weekly', interval: 2, byWeekdays: [1, 3], endMode: 'max_count', maxCount: 5 });
    const record = makeRecord({
      id: generateUuidV7(),
      title: 'Réunion',
      startLocal: '2026-07-01',
      facets: { recurrences: toCanonicalRecurrenceFacet(initialRule) },
    });
    const space = makeSpace({ id: 'c-cancel', kind: 'carnet', name: 'Cancel Test' });
    const saves: RecurrenceFacetChange[] = [];

    recurrencesBriquePlugin.mount({
      container: container as unknown as HTMLElement,
      carnetId: 'c-cancel',
      space,
      enabledModules: ['recurrences'],
      readOnly: false,
      doc: harness.document as unknown as Document,
      record,
      onFacetChange: (change) => {
        saves.push(change);
      },
    });

    const summaryEl = container.querySelector('.cami-brique-recurrence-summary');
    const initialSummary = summaryEl?.textContent ?? '';
    const intInput = container.querySelector('input[name="interval"]');
    const cancelBtn = container.querySelector('.cami-brique-recurrence-actions button.cami-btn--ghost');
    const saveBtn = container.querySelector('.cami-brique-recurrence-actions button.cami-btn--primary');
    assert.ok(intInput && cancelBtn && saveBtn);

    // Saisit une valeur invalide puis clique Enregistrer -> erreur affichée
    intInput!.value = '0';
    intInput!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    saveBtn!.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(saves.length, 0);

    const errEl = container.querySelector('.cami-brique-recurrence-error');
    assert.ok(errEl && errEl.getAttribute('hidden') === null);

    // Annule -> restaure interval=2, efface l'erreur et préserve la règle persistée
    cancelBtn!.dispatchEvent(new MockEvent('click', { bubbles: true }));
    assert.equal(intInput!.value, '2');
    assert.equal(summaryEl?.textContent, initialSummary);
    assert.ok(errEl!.getAttribute('hidden') !== null);
    assert.deepEqual(readRecurrenceEditorRule(record).interval, 2);
  } finally {
    recurrencesBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('Test négatif (2) : entrées invalides et doublons rejetés sur categories et recurrences', async () => {
  const harness = installDomHarness();
  try {
    const existing: CategoryItemDef[] = [{ id: 'cat-1', label: 'Travail', toneId: '1' }];
    assert.equal(validateNewCategoryLabel('', existing, i18n).ok, false);
    assert.equal(validateNewCategoryLabel('   ', existing, i18n).ok, false);
    const dupCheck = validateNewCategoryLabel(' travail ', existing, i18n);
    assert.equal(dupCheck.ok, false);
    if (!dupCheck.ok) assert.ok(dupCheck.errorMessage.length > 0);
    assert.equal(validateNewCategoryLabel('Maison', existing, i18n).ok, true);

    // Validation pure sur recurrences
    assert.equal(validateRecurrenceRuleDraft(makeRule({ interval: 0 }), '2026-07-10', i18n).ok, false);
    assert.equal(validateRecurrenceRuleDraft(makeRule({ interval: -2 }), '2026-07-10', i18n).ok, false);
    assert.equal(validateRecurrenceRuleDraft(makeRule({ endMode: 'max_count', maxCount: 0 }), '2026-07-10', i18n).ok, false);
    assert.equal(
      validateRecurrenceRuleDraft(makeRule({ endMode: 'until_date', untilDate: '2026-07-01' }), '2026-07-10', i18n).ok,
      false
    );
    assert.equal(
      validateRecurrenceRuleDraft(makeRule({ endMode: 'until_date', untilDate: '2026-07-20' }), '2026-07-10', i18n).ok,
      true
    );

    // Vérification DOM réelle du rejet de doublon sur categories
    const catContainer = harness.document.createElement('div');
    const catalogChanges: CategoriesCatalogChange[] = [];
    categoriesBriquePlugin.mount({
      container: catContainer as unknown as HTMLElement,
      carnetId: 'c-neg',
      space: makeSpace({
        id: 'c-neg',
        kind: 'carnet',
        name: 'Neg',
        payload: { categories: toCatalogSlot(existing) },
      }),
      enabledModules: ['categories'],
      readOnly: false,
      doc: harness.document as unknown as Document,
      record: makeRecord({ id: 'r-neg', title: 'R' }),
      onCatalogChange: (ch) => {
        catalogChanges.push(ch);
      },
    });
    const input = catContainer.querySelector('input.cami-brique-category-input');
    const addBtn = catContainer.querySelector('button.cami-brique-category-add-btn');
    const errEl = catContainer.querySelector('.cami-brique-category-error');
    assert.ok(input && addBtn && errEl);

    input!.value = ' travail ';
    addBtn!.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(catalogChanges.length, 0);
    assert.equal(errEl!.getAttribute('hidden'), null);
    assert.ok((errEl!.textContent ?? '').length > 0);
  } finally {
    categoriesBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('Test négatif (3) : cycle mount -> interaction -> unmount -> remount -> unmount et readOnly sans écriture', async () => {
  const harness = installDomHarness();
  try {
    const instKey = `categories:${generateUuidV7()}`;
    const catA: CategoryItemDef = { id: 'c-a', label: 'Perso', toneId: '3' };
    const catB: CategoryItemDef = { id: 'c-b', label: 'Admin', toneId: '8' };
    const space = makeSpace({
      id: 'c-life',
      kind: 'carnet',
      name: 'Life',
      payload: {
        enabledModules: [instKey, 'recurrences'],
        [instKey]: toCatalogSlot([catA, catB]),
      },
    });
    const catCalls: CategoriesFacetChange[] = [];
    const catContainer = harness.document.createElement('div');
    const mountCats = (readOnly: boolean) => {
      categoriesBriquePlugin.mount({
        container: catContainer as unknown as HTMLElement,
        carnetId: 'c-life',
        instanceId: instKey,
        space,
        enabledModules: [instKey],
        readOnly,
        doc: harness.document as unknown as Document,
        record: makeRecord({ id: 'r-life', title: 'R', facets: { [instKey]: { categoryIds: ['c-a'] } } }),
        onFacetChange: (ch) => {
          catCalls.push(ch);
        },
      });
    };

    mountCats(false);
    const pills = catContainer.querySelectorAll('button.cami-brique-category-toggle');
    assert.equal(countOf(pills), 2);
    assert.equal(pills[0].getAttribute('data-carnet-tone'), '3');
    assert.equal(pills[0].getAttribute('aria-pressed'), 'true');
    assert.equal(pills[1].getAttribute('aria-pressed'), 'false');

    const secondPill = pills[1];
    secondPill.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(catCalls.length, 1);
    assert.deepEqual(catCalls[0].categoryIds, ['c-a', 'c-b']);

    categoriesBriquePlugin.unmount(instKey);
    assert.equal(countOf(catContainer.children), 0);
    secondPill.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(catCalls.length, 1, 'Aucun écouteur actif après unmount categories');

    // Re-mount puis readOnly -> zéro contrôle d'écriture
    mountCats(true);
    assert.equal(countOf(catContainer.querySelectorAll('button')), 0);
    assert.equal(countOf(catContainer.querySelectorAll('input')), 0);
    assert.equal(countOf(catContainer.querySelectorAll('select')), 0);
    const roPills = catContainer.querySelectorAll('.cami-brique-category-pill');
    assert.equal(countOf(roPills), 1);
    assert.equal(roPills[0].getAttribute('data-carnet-tone'), '3');
    categoriesBriquePlugin.unmount(instKey);
    assert.equal(countOf(catContainer.children), 0);

    // Cycle complet sur recurrences
    const recCalls: RecurrenceFacetChange[] = [];
    const recContainer = harness.document.createElement('div');
    const mountRec = (readOnly: boolean) => {
      recurrencesBriquePlugin.mount({
        container: recContainer as unknown as HTMLElement,
        carnetId: 'c-life',
        space,
        enabledModules: ['recurrences'],
        readOnly,
        doc: harness.document as unknown as Document,
        record: makeRecord({
          id: 'r-rec-life',
          title: 'R',
          startLocal: '2026-08-01',
          facets: { recurrences: toCanonicalRecurrenceFacet(makeRule({ frequency: 'daily', interval: 1 })) },
        }),
        onFacetChange: (ch) => {
          recCalls.push(ch);
        },
      });
    };

    mountRec(false);
    const saveBtn = recContainer.querySelector('button.cami-btn--primary');
    assert.ok(saveBtn !== null);
    saveBtn!.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(recCalls.length, 1);

    recurrencesBriquePlugin.unmount();
    assert.equal(countOf(recContainer.children), 0);
    saveBtn!.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(recCalls.length, 1, 'Aucun écouteur actif après unmount recurrences');

    mountRec(true);
    assert.equal(countOf(recContainer.querySelectorAll('button')), 0);
    assert.equal(countOf(recContainer.querySelectorAll('input')), 0);
    assert.equal(countOf(recContainer.querySelectorAll('select')), 0);
    recurrencesBriquePlugin.unmount();
    assert.equal(countOf(recContainer.children), 0);
  } finally {
    categoriesBriquePlugin.unmount();
    recurrencesBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('P0.1, P1.2 & P2.3 — Contrat facetKey/value recurrences, multi-conteneurs & preparerDestinationAvantTransfert categories', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const space = makeSpace({ id: 'c-rec-m', kind: 'carnet', name: 'RecM' });

    // 2 montages simultanés recurrences + contrôle P0.1 (facetKey & value exposés)
    const boxA = harness.document.createElement('div');
    const boxB = harness.document.createElement('div');
    const changesB: RecurrenceFacetChange[] = [];
    recurrencesBriquePlugin.mount({
      container: boxA as unknown as HTMLElement,
      carnetId: 'c-rec-m',
      space,
      enabledModules: ['recurrences'],
      readOnly: false,
      doc,
      record: makeRecord({ id: 'r-a', title: 'A', startLocal: '2026-08-01' }),
    });
    recurrencesBriquePlugin.mount({
      container: boxB as unknown as HTMLElement,
      carnetId: 'c-rec-m',
      space,
      enabledModules: ['recurrences'],
      readOnly: false,
      doc,
      syncDraftOnInput: true,
      record: makeRecord({ id: 'r-b', title: 'B', startLocal: '2026-08-01' }),
      onFacetChange: (ch) => { changesB.push(ch); },
    });

    recurrencesBriquePlugin.unmount(boxA as unknown as HTMLElement);
    assert.equal(boxA.children.length, 0);

    const freqSel = boxB.querySelector('select[name="frequency"]');
    assert.ok(freqSel !== null);
    freqSel!.value = 'weekly';
    freqSel!.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.ok(changesB.length >= 1, 'syncDraftOnInput doit synchroniser le brouillon dès le changement');
    assert.equal(changesB[changesB.length - 1].facetKey, 'recurrences');
    assert.ok(changesB[changesB.length - 1].value !== undefined);
    recurrencesBriquePlugin.unmount(boxB as unknown as HTMLElement);
    assert.equal(boxB.children.length, 0);

    // P2.3 : preparerDestinationAvantTransfert categories copie idempotente des catégories référencées
    const instKey = `categories:${generateUuidV7()}`;
    const srcSpace = makeSpace({
      id: 'c-src',
      kind: 'carnet',
      name: 'Src',
      payload: {
        enabledModules: [instKey],
        [instKey]: toCatalogSlot([
          { id: 'cat-1', label: 'Urgence', toneId: '1' },
          { id: 'cat-2', label: 'Facturation', toneId: '4' },
        ]),
      },
    });
    const destSpace = makeSpace({
      id: 'c-dst',
      kind: 'carnet',
      name: 'Dst',
      payload: {
        enabledModules: [instKey],
        [instKey]: toCatalogSlot([{ id: 'cat-1', label: 'Urgence', toneId: '1' }]),
      },
    });
    const prep = categoriesBriquePlugin.preparerDestinationAvantTransfert(
      [makeRecord({ id: 'r1', title: 'R1', facets: { [instKey]: { categoryIds: ['cat-1', 'cat-2'] } } })],
      destSpace,
      srcSpace
    );
    assert.equal(prep.addedReferenceCount, 1);
    assert.ok(prep.nextSpacePatch[instKey] !== undefined);
  } finally {
    categoriesBriquePlugin.unmount();
    recurrencesBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('Ancrage piloté par carnetPrimaryDateField : zéro select, mention lecture seule, alerte 4B et alignement règle', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const customFields = [
      { fieldId: 'cf_event', customLabel: 'Date événement', type: 'date', order: 0 },
      { fieldId: 'cf_ts', customLabel: 'Rendez-vous précis', type: 'datetime', order: 1 },
      { fieldId: 'cf_note', customLabel: 'Libellé texte', type: 'text', order: 2 },
    ];

    // 1. carnetPrimaryDateField = 'start' (défaut) : zéro <select name="anchor">, mention lecture seule, synchro live
    const startSpace = makeSpace({
      id: 'c-anchor-start',
      kind: 'carnet',
      name: 'Carnet Début',
      payload: { enabledModules: ['recurrences'], customFields },
    });
    const startBox = harness.document.createElement('div');
    const draftState = {
      dueLocal: '2026-03-22' as string | null,
      startLocal: '2026-03-18' as string | null, // mercredi (3), jour 18
      endLocal: null as string | null,
      cfEvent: '' as string,
      cfTs: '' as string,
    };
    const listeners = new Set<() => void>();
    const emitDates = () => { for (const fn of listeners) fn(); };
    const savedChanges: RecurrenceFacetChange[] = [];
    const abortCtrl = new AbortController();

    recurrencesBriquePlugin.mount({
      container: startBox as unknown as HTMLElement,
      carnetId: 'c-anchor-start',
      space: startSpace,
      enabledModules: ['recurrences'],
      carnetPrimaryDateField: 'start',
      readOnly: false,
      doc,
      signal: abortCtrl.signal,
      record: makeRecord({
        id: 'r-legacy-due',
        title: 'Ancienne règle',
        startLocal: draftState.startLocal,
        dueLocal: draftState.dueLocal,
        facets: {
          recurrences: {
            enabled: true,
            rule: { frequency: 'monthly', interval: 1, anchor: 'due' },
          },
        },
      }),
      getExactAnchorDateIso: () => draftState.startLocal ?? '',
      subscribeDatesChange: (fn) => {
        listeners.add(fn);
        return () => { listeners.delete(fn); };
      },
      onFacetChange: (ch) => { savedChanges.push(ch); },
    });

    assert.equal(startBox.querySelector('select[name="anchor"]'), null, 'Le select d’ancrage par élément doit être retiré');
    const anchorInfo = startBox.querySelector('[data-recurrence-anchor-info="true"]');
    assert.ok(anchorInfo);
    assert.equal(anchorInfo!.getAttribute('data-recurrence-anchor'), 'start');
    assert.equal(
      anchorInfo!.textContent,
      i18n.t('brique.recurrences.anchor_readonly_carnet', { field: 'Date de début (18/03/2026)' })
    );
    const noAnchorWarn = startBox.querySelector('[data-recurrence-warning="no-anchor"]');
    assert.ok(noAnchorWarn && noAnchorWarn.getAttribute('hidden') !== null);

    // Changement live de la date principale -> recale le libellé lecture seule, byMonthDay et byWeekdays
    draftState.startLocal = '2026-03-20'; // vendredi (5), jour 20
    emitDates();
    assert.equal(
      anchorInfo!.textContent,
      i18n.t('brique.recurrences.anchor_readonly_carnet', { field: 'Date de début (20/03/2026)' })
    );
    assert.equal(
      (startBox.querySelector('input[name="byMonthDay"]') as unknown as HTMLInputElement).value,
      '20'
    );

    // Enregistrement -> aligne rule.anchor sur carnetPrimaryDateField ('start') même sur une règle héritée ('due')
    const saveBtn = startBox.querySelector('button.cami-btn--primary')!;
    saveBtn.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(savedChanges.length, 1);
    assert.equal(savedChanges[0].rule.anchor, 'start');
    assert.equal((savedChanges[0].value?.rule as Record<string, unknown>).anchor, 'start');

    // Date principale vidée (même si dueLocal est rempli) -> alerte pédagogique 4B + blocage sauvegarde
    draftState.startLocal = null;
    emitDates();
    assert.ok(noAnchorWarn!.getAttribute('hidden') === null);
    assert.equal(
      noAnchorWarn!.textContent,
      i18n.t('brique.recurrences.anchor_empty_warning', { field: 'Date de début' })
    );
    const errEl = startBox.querySelector('.cami-brique-recurrence-error');
    assert.ok(errEl && errEl.getAttribute('hidden') === null);
    saveBtn.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(savedChanges.length, 1, 'Aucune sauvegarde tant que la date principale du Carnet est vide');

    // AbortSignal démonte proprement DOM + écouteurs
    abortCtrl.abort();
    assert.equal(startBox.children.length, 0);
    assert.equal(listeners.size, 0);

    // 2. carnetPrimaryDateField = 'due' -> mode 'none' par défaut, libellé 'Échéance', alerte 4B visible dès activation
    const dueBox = harness.document.createElement('div');
    recurrencesBriquePlugin.mount({
      container: dueBox as unknown as HTMLElement,
      carnetId: 'c-anchor-due',
      space: makeSpace({ id: 'c-anchor-due', kind: 'carnet', name: 'Carnet Échéance', payload: { primaryDateField: 'due' } }),
      enabledModules: ['recurrences'],
      readOnly: false,
      doc,
      record: makeRecord({ id: 'r-due-empty', title: 'Sans échéance', startLocal: '2026-03-18', dueLocal: null }),
    });
    assert.equal(dueBox.querySelector('select[name="anchor"]'), null);
    assert.equal(
      dueBox.querySelector('[data-recurrence-anchor-info="true"]')?.textContent,
      i18n.t('brique.recurrences.anchor_readonly_carnet', { field: 'Échéance' })
    );
    const dueFreqSel = dueBox.querySelector('select[name="frequency"]')!;
    assert.equal(dueFreqSel.value, 'none');
    const dueWarn = dueBox.querySelector('[data-recurrence-warning="no-anchor"]');
    assert.ok(dueWarn && dueWarn.getAttribute('hidden') !== null);
    dueFreqSel.value = 'weekly';
    dueFreqSel.dispatchEvent(new MockEvent('change', { bubbles: true }));
    assert.ok(dueWarn && dueWarn.getAttribute('hidden') === null);
    assert.equal(
      dueWarn!.textContent,
      i18n.t('brique.recurrences.anchor_empty_warning', { field: 'Échéance' })
    );
    recurrencesBriquePlugin.unmount(dueBox as unknown as HTMLElement);
    assert.equal(dueBox.children.length, 0);

    // 3. carnetPrimaryDateField = 'custom:cf_event' -> libellé personnalisé résolu depuis customDateFields (y compris readOnly)
    const customBox = harness.document.createElement('div');
    recurrencesBriquePlugin.mount({
      container: customBox as unknown as HTMLElement,
      carnetId: 'c-anchor-custom',
      space: makeSpace({
        id: 'c-anchor-custom',
        kind: 'carnet',
        name: 'Carnet Custom',
        payload: { enabledModules: ['recurrences'], primaryDateField: 'custom:cf_event', customFields },
      }),
      enabledModules: ['recurrences'],
      customDateFields: [{ fieldId: 'cf_event', label: 'Date événement' }],
      readOnly: true,
      doc,
      record: makeRecord({
        id: 'r-custom-ok',
        title: 'Avec custom date',
        facets: { custom: { cf_event: '2026-04-09' } },
      }),
    });
    assert.equal(customBox.querySelector('select'), null);
    assert.equal(
      customBox.querySelector('[data-recurrence-anchor-info="true"]')?.textContent,
      i18n.t('brique.recurrences.anchor_readonly_carnet', { field: 'Date événement (09/04/2026)' })
    );
    recurrencesBriquePlugin.unmount(customBox as unknown as HTMLElement);
    assert.equal(customBox.children.length, 0);
  } finally {
    recurrencesBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('Mode sans récurrence par défaut : ponctuel sur saisie de date, retour none avant sauvegarde et désactivation persistante', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const space = makeSpace({ id: 'c-none-mode', kind: 'carnet', name: 'Ponctuel' });

    // 1. Nouvel élément + saisie de date -> reste 'none', zéro facette récurrente émise
    const newBox = harness.document.createElement('div');
    const newChanges: RecurrenceFacetChange[] = [];
    const dateListeners = new Set<() => void>();
    const newDraft = { startLocal: '' };
    recurrencesBriquePlugin.mount({
      container: newBox as unknown as HTMLElement,
      carnetId: 'c-none-mode',
      space,
      enabledModules: ['recurrences'],
      readOnly: false,
      doc,
      syncDraftOnInput: true,
      record: makeRecord({ id: 'r-new-ponctuel', title: 'Nouveau' }),
      getExactAnchorDateIso: () => newDraft.startLocal,
      subscribeDatesChange: (fn) => {
        dateListeners.add(fn);
        return () => { dateListeners.delete(fn); };
      },
      onFacetChange: (ch) => { newChanges.push(ch); },
    });

    const freqSel = newBox.querySelector('select[name="frequency"]')!;
    const firstOpt = freqSel.querySelector('option');
    assert.equal(firstOpt?.getAttribute('value'), 'none');
    assert.equal(freqSel.value, 'none');
    assert.ok(newBox.querySelector('.cami-brique-recurrence-weekdays')?.getAttribute('hidden') !== null);
    assert.ok(newBox.querySelector('.cami-brique-recurrence-monthly')?.getAttribute('hidden') !== null);
    assert.ok(newBox.querySelector('.cami-field-check-row')?.getAttribute('hidden') !== null);
    assert.ok(newBox.querySelector('.cami-brique-recurrence-end-row')?.getAttribute('hidden') !== null);
    assert.ok(newBox.querySelector('[data-recurrence-warning="no-anchor"]')?.getAttribute('hidden') !== null);
    assert.equal(
      newBox.querySelector('.cami-brique-recurrence-summary')?.textContent,
      i18n.t('brique.recurrences.summary_none')
    );

    newDraft.startLocal = '2026-09-10';
    for (const fn of dateListeners) fn();
    await Promise.resolve();
    assert.equal(freqSel.value, 'none');
    assert.equal(newChanges.length, 0, 'Aucune récurrence hebdomadaire silencieuse lors de la saisie de date');

    // 2. Passage à 'weekly' -> sous-champs visibles + facette active ; retour à 'none' -> value: null
    freqSel.value = 'weekly';
    freqSel.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.equal(newChanges.length, 1);
    assert.equal(newChanges[0].value?.enabled, true);
    assert.ok(newBox.querySelector('.cami-brique-recurrence-weekdays')?.getAttribute('hidden') === null);
    assert.ok(newBox.querySelector('.cami-brique-recurrence-end-row')?.getAttribute('hidden') === null);

    freqSel.value = 'none';
    freqSel.dispatchEvent(new MockEvent('change', { bubbles: true }));
    await Promise.resolve();
    assert.equal(newChanges.length, 2);
    assert.equal(newChanges[1].value, null);
    assert.ok(newBox.querySelector('.cami-brique-recurrence-weekdays')?.getAttribute('hidden') !== null);
    recurrencesBriquePlugin.unmount(newBox as unknown as HTMLElement);

    // 3. Élément déjà récurrent -> passage à 'none' + sauvegarde -> persiste { enabled: false } et usage exclu
    const recBox = harness.document.createElement('div');
    const savedChanges: RecurrenceFacetChange[] = [];
    const existingFacet = toCanonicalRecurrenceFacet(makeRule({ frequency: 'weekly', interval: 1, anchor: 'start' }));
    const existingRecord = makeRecord({
      id: 'r-existing-rec',
      title: 'Déjà récurrent',
      startLocal: '2026-09-10',
      facets: { recurrences: { ...existingFacet, note: 'persist' } },
    });
    assert.equal(recurrencesBriquePlugin.detecterUsageDansDonnees([existingRecord], space)?.affectedRecordsCount, 1);

    recurrencesBriquePlugin.mount({
      container: recBox as unknown as HTMLElement,
      carnetId: 'c-none-mode',
      space,
      enabledModules: ['recurrences'],
      readOnly: false,
      doc,
      record: existingRecord,
      onFacetChange: (ch) => { savedChanges.push(ch); },
    });

    const recFreqSel = recBox.querySelector('select[name="frequency"]')!;
    assert.equal(recFreqSel.value, 'weekly');
    recFreqSel.value = 'none';
    recFreqSel.dispatchEvent(new MockEvent('change', { bubbles: true }));
    recBox.querySelector('button.cami-btn--primary')!.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();

    assert.equal(savedChanges.length, 1);
    assert.deepEqual(savedChanges[0].value, buildDisabledRecurrenceFacet(existingRecord.facets.recurrences));
    assert.equal(savedChanges[0].value?.enabled, false);
    assert.equal(savedChanges[0].value?.note, 'persist');

    const disabledRecord = makeRecord({
      ...existingRecord,
      facets: { recurrences: savedChanges[0].value! },
    });
    const isRecurringFalseRecord = makeRecord({
      id: 'r-isrec-false',
      title: 'Flag false',
      facets: { recurrences: { isRecurring: false, rule: { frequency: 'daily', interval: 1 } } },
    });
    assert.equal(recurrencesBriquePlugin.detecterUsageDansDonnees([disabledRecord, isRecurringFalseRecord], space), null);
  } finally {
    recurrencesBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('C3-14 : Option M1 2 instances sœurs categories Pass-Through sans delete nextFacets et C1-17/C1-18 hooks recurrences', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const inst1 = `categories:${generateUuidV7()}`;
    const inst2 = `categories:${generateUuidV7()}`;
    const space = makeSpace({
      id: 'c-m1-siblings',
      kind: 'carnet',
      name: 'Sœurs M1',
      payload: {
        enabledModules: [inst1, inst2, 'recurrences'],
        [inst1]: toCatalogSlot([{ id: 'a1', label: 'Alpha', toneId: '1' }]),
        [inst2]: toCatalogSlot([{ id: 'b1', label: 'Beta', toneId: '2' }]),
      },
    });

    // Helper pur : préserve clé inconnue et instance sœur
    const passOut = buildPassThroughCategoryFacetUpdate(
      {
        [inst1]: { categoryIds: ['a1'], futureMeta: 'keep-me' },
        [inst2]: { categoryIds: ['b1'] },
      },
      inst1,
      []
    );
    assert.ok(Object.prototype.hasOwnProperty.call(passOut.nextFacets, inst1));
    assert.deepEqual(passOut.nextFacets[inst1], { categoryIds: [], futureMeta: 'keep-me' });
    assert.deepEqual(passOut.nextFacets[inst2], { categoryIds: ['b1'] });

    // 2 montages DOM simultanés : décocher la dernière catégorie de inst1 ne supprime ni la clé ni inst2
    const box1 = harness.document.createElement('div');
    const box2 = harness.document.createElement('div');
    const abort1 = new AbortController();
    const changes1: CategoriesFacetChange[] = [];
    const changes2: CategoriesFacetChange[] = [];
    const rec = makeRecord({
      id: 'r-siblings',
      title: 'Partagé',
      facets: {
        [inst1]: { categoryIds: ['a1'], customMeta: 'ok' },
        [inst2]: { categoryIds: ['b1'] },
      },
    });

    categoriesBriquePlugin.mount({
      container: box1 as unknown as HTMLElement,
      carnetId: space.id,
      instanceId: inst1,
      space,
      enabledModules: [inst1, inst2],
      readOnly: false,
      doc,
      signal: abort1.signal,
      record: rec,
      onFacetChange: (ch) => { changes1.push(ch); },
    });
    categoriesBriquePlugin.mount({
      container: box2 as unknown as HTMLElement,
      carnetId: space.id,
      instanceId: inst2,
      space,
      enabledModules: [inst1, inst2],
      readOnly: false,
      doc,
      record: rec,
      onFacetChange: (ch) => { changes2.push(ch); },
    });

    const pill1 = box1.querySelector('button.cami-brique-category-toggle')!;
    pill1.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(changes1.length, 1);
    assert.deepEqual(changes1[0].categoryIds, []);
    assert.deepEqual(changes1[0].facet, { categoryIds: [], customMeta: 'ok' });

    // AbortSignal sur inst1 démonte inst1 sans affecter inst2
    abort1.abort();
    assert.equal(box1.children.length, 0);
    const pill2 = box2.querySelector('button.cami-brique-category-toggle')!;
    pill2.dispatchEvent(new MockEvent('click', { bubbles: true }));
    await Promise.resolve();
    assert.equal(changes2.length, 1);
    assert.deepEqual(changes2[0].categoryIds, []);
    categoriesBriquePlugin.unmount(inst2);

    // Usage ignore { categoryIds: [] }
    const emptyCatSpace = makeSpace({ id: 'c-cat-empty', kind: 'carnet', name: 'Vide' });
    const emptyCatRec = makeRecord({ id: 'r-cat-empty', title: 'R', facets: { [inst1]: { categoryIds: [] } } });
    assert.equal(categoriesBriquePlugin.detecterUsageDansDonnees([emptyCatRec], emptyCatSpace), null);

    // C1-17 : hooks Q17 sur recurrencesBriquePlugin
    const seriesRec = makeRecord({
      id: 'r-sum-series',
      title: 'Série',
      startLocal: '2026-06-01',
      facets: { recurrences: toCanonicalRecurrenceFacet(makeRule({ frequency: 'weekly', interval: 1 })) },
    });
    const excRec = makeRecord({
      id: 'r-sum-exc',
      title: 'Exception',
      facets: { recurrences: { isException: true } },
    });
    const activeSum = recurrencesBriquePlugin.formatRecordSummary?.({
      space, record: seriesRec, enabledModules: ['recurrences'],
    });
    const firstActive = activeSum?.[0];
    assert.ok(firstActive && typeof firstActive !== 'string');
    assert.equal(firstActive.iconId, 'cami-ico-recurrence');
    const excSum = recurrencesBriquePlugin.formatRecordSummary?.({
      space, record: excRec, enabledModules: ['recurrences'],
    });
    const firstExc = excSum?.[0];
    assert.ok(firstExc && typeof firstExc !== 'string');
    assert.equal(firstExc.iconId, 'cami-ico-recurrence-exception');
    assert.equal(
      recurrencesBriquePlugin.formatRecordSummary?.({
        space, record: seriesRec, enabledModules: [],
      }),
      null
    );
    const headerActs = recurrencesBriquePlugin.getHeaderMenuActions?.(space) ?? [];
    assert.ok(headerActs.some((a) => a.id === 'show_recurrences'));
    const recFilters = recurrencesBriquePlugin.getFilterDescriptors?.(space) ?? [];
    assert.ok(recFilters.some((f) => f.id === 'show_recurrences'));
    assert.ok(recFilters.some((f) => f.id === 'recurrence_units'));

    // C1-18 : clés Socle date.wd_short_1..7 dans les boutons de jours
    const recBox = harness.document.createElement('div');
    recurrencesBriquePlugin.mount({
      container: recBox as unknown as HTMLElement,
      carnetId: space.id,
      space,
      enabledModules: ['recurrences'],
      readOnly: false,
      doc,
      record: seriesRec,
    });
    const wd1Btn = recBox.querySelector('[data-week-day="1:1"]');
    const wd7Btn = recBox.querySelector('[data-week-day="1:7"]');
    assert.equal(wd1Btn?.textContent, i18n.t('date.wd_short_1'));
    assert.equal(wd7Btn?.textContent, i18n.t('date.wd_short_7'));
    recurrencesBriquePlugin.unmount(recBox as unknown as HTMLElement);
  } finally {
    categoriesBriquePlugin.unmount();
    recurrencesBriquePlugin.unmount();
    harness.cleanup();
  }
});

