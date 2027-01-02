/**
 * @file src/__tests__/recurrenceV2SummariesAndAnchor.test.ts
 * @description Tests unitaires ciblés des comportements V1+V2 ajoutés pour les récurrences :
 *   - ancre `due` vs `start` et jours ouvrés (`businessDaysOnly`) dans `recurrenceEngine.ts` ;
 *   - mode de fin `duration` (validation, sérialisation, round-trip) dans `recurrenceHelpers.ts` ;
 *   - résumés en français naturel (longs et courts) dans `src/i18n/recurrenceSummary.ts` ;
 *   - projection 12 mois glissants, filtrage `Du`/`Au` post-projection et masquage par défaut
 *     des seules occurrences virtuelles dans `listRecurrenceProjection.ts`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import { expandRecurrenceWindow } from '../compute/recurrenceEngine.ts';
import { resolveRecurrenceAnchorIso } from '../compute/recurrenceMath.ts';
import { recurrencesBriquePlugin } from '../briques/recurrences/index.ts';
import {
  buildDisabledRecurrenceFacet,
  readRecurrenceEditorRule,
  summarizeRecurrenceRule,
  toCanonicalRecurrenceFacet,
  validateRecurrenceRuleDraft,
  type RecurrenceEditorRule,
} from '../briques/recurrences/recurrenceHelpers.ts';
import { i18n } from '../i18n/i18n.ts';
import {
  formatRecurrenceHumanSummary,
  formatRecurrenceShortLabel,
  formatRecordRecurrenceHumanSummary,
  formatRecordRecurrenceShortLabel,
  resolveSummaryAnchorDateIso,
} from '../i18n/recurrenceSummary.ts';
import {
  projectListRecordsWithRecurrences,
  resolveRecurrenceWindowBounds,
} from '../renderer/listRecurrenceProjection.ts';
import {
  buildUpdatedCarnetPayload,
  createSpaceShell,
  spaceToCarnetSettings,
} from '../renderer/shellCarnetSettingsMapper.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { openCarnetSettingsModal, type CarnetSettingsData } from '../ui-kit/modalsCarnetAndShared.ts';
import { createDefaultViewFiltersState } from '../ui-kit/viewFiltersAndZoomPanel.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';

function makeRecord(overrides: Partial<CanonicalRecord> & { id: string }): CanonicalRecord {
  return {
    ownerCarnetId: 'carnet-1',
    parentId: null,
    kind: 'element',
    rankKey: 'a0',
    title: 'Élément test',
    timeMode: 'date_only',
    startLocal: null,
    endLocal: null,
    startTz: null,
    endTz: null,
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
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_700_000_000_000,
    updatedAtMs: 1_700_000_000_000,
    hlcUpdated: '0000000000000-0000-dev',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...overrides,
  };
}

function makeDraftRule(overrides: Partial<RecurrenceEditorRule> = {}): RecurrenceEditorRule {
  return {
    frequency: 'monthly',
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
    maxCount: 5,
    durationAmount: 3,
    durationUnit: 'month',
    ...overrides,
  };
}

test('recurrenceEngine : ancre due vs start quand les deux dates sont renseignées', () => {
  const byDue = makeRecord({
    id: 'ser-due',
    startLocal: '2026-06-01',
    dueLocal: '2026-06-05',
    facets: {
      recurrences: {
        enabled: true,
        rule: { frequency: 'weekly', interval: 1, anchor: 'due' },
      },
    },
  });
  const byStart = makeRecord({
    id: 'ser-start',
    startLocal: '2026-06-01',
    dueLocal: '2026-06-05',
    facets: {
      recurrences: {
        enabled: true,
        rule: { frequency: 'weekly', interval: 1, anchor: 'start' },
      },
    },
  });

  const dueOut = expandRecurrenceWindow({
    seriesRecords: [byDue],
    windowStartIso: '2026-06-01',
    windowEndIso: '2026-06-20',
  });
  assert.deepEqual(
    dueOut.occurrences.map((o) => o.originDate),
    ['2026-06-05', '2026-06-12', '2026-06-19']
  );

  const startOut = expandRecurrenceWindow({
    seriesRecords: [byStart],
    windowStartIso: '2026-06-01',
    windowEndIso: '2026-06-20',
  });
  assert.deepEqual(
    startOut.occurrences.map((o) => o.originDate),
    ['2026-06-01', '2026-06-08', '2026-06-15']
  );
});

test('recurrenceEngine : businessDaysOnly saute les week-ends (daily 1) et décale au lundi (monthly)', () => {
  // 2026-06-05 = vendredi, 06 = samedi, 07 = dimanche, 08 = lundi
  const dailyBiz = makeRecord({
    id: 'ser-daily-biz',
    startLocal: '2026-06-05',
    facets: {
      recurrences: {
        enabled: true,
        rule: { frequency: 'daily', interval: 1, businessDaysOnly: true },
      },
    },
  });
  const dailyOut = expandRecurrenceWindow({
    seriesRecords: [dailyBiz],
    windowStartIso: '2026-06-05',
    windowEndIso: '2026-06-10',
  });
  assert.deepEqual(
    dailyOut.occurrences.map((o) => o.originDate),
    ['2026-06-05', '2026-06-08', '2026-06-09', '2026-06-10']
  );

  // 2026-08-01 = samedi -> décalé au lundi 2026-08-03
  const monthlyBiz = makeRecord({
    id: 'ser-monthly-biz',
    startLocal: '2026-07-01',
    facets: {
      recurrences: {
        enabled: true,
        rule: { frequency: 'monthly', interval: 1, byMonthDay: 1, businessDaysOnly: true },
      },
    },
  });
  const monthlyOut = expandRecurrenceWindow({
    seriesRecords: [monthlyBiz],
    windowStartIso: '2026-07-01',
    windowEndIso: '2026-08-10',
  });
  assert.deepEqual(
    monthlyOut.occurrences.map((o) => o.originDate),
    ['2026-07-01', '2026-08-03']
  );
});

test('recurrenceHelpers : validation, sérialisation et round-trip du mode de fin duration', () => {
  const invalidZero = makeDraftRule({ endMode: 'duration', durationAmount: 0, durationUnit: 'month' });
  assert.equal(validateRecurrenceRuleDraft(invalidZero, '2026-05-01', i18n).ok, false);

  const invalidNeg = makeDraftRule({ endMode: 'duration', durationAmount: -2, durationUnit: 'week' });
  assert.equal(validateRecurrenceRuleDraft(invalidNeg, '2026-05-01', i18n).ok, false);

  const valid = makeDraftRule({
    frequency: 'monthly',
    interval: 1,
    byMonthDay: 1,
    anchor: 'due',
    businessDaysOnly: true,
    endMode: 'duration',
    durationAmount: 3,
    durationUnit: 'month',
  });
  const check = validateRecurrenceRuleDraft(valid, '2026-05-01', i18n);
  assert.equal(check.ok, true);
  assert.deepEqual(check.endRule, { kind: 'duration', amount: 3, unit: 'month' });

  const facet = toCanonicalRecurrenceFacet(valid);
  const roundTrip = readRecurrenceEditorRule({
    facets: { recurrences: facet },
    startLocal: null,
    dueLocal: '2026-05-01',
  });
  assert.equal(roundTrip.endMode, 'duration');
  assert.equal(roundTrip.durationAmount, 3);
  assert.equal(roundTrip.durationUnit, 'month');
  assert.equal(roundTrip.anchor, 'due');
  assert.equal(roundTrip.businessDaysOnly, true);

  const disabled = buildDisabledRecurrenceFacet({ ...facet, customMeta: 'keep-me' });
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.customMeta, 'keep-me');
  assert.ok(disabled.rule !== undefined);
  assert.equal(
    summarizeRecurrenceRule(valid, i18n, '2026-05-01', false),
    i18n.t('brique.recurrences.summary_none')
  );
});

test('recurrenceSummary : résumés en français naturel (longs, courts et sans règle)', () => {
  assert.equal(
    formatRecurrenceHumanSummary(null, i18n),
    i18n.t('brique.recurrences.summary_none')
  );
  assert.equal(
    formatRecurrenceShortLabel(null, i18n),
    i18n.t('brique.recurrences.short_none')
  );

  const weekly = formatRecurrenceHumanSummary(
    {
      frequency: 'weekly',
      interval: 1,
      byWeekdays: [1, 3],
      endRule: { kind: 'duration', amount: 3, unit: 'month' },
    },
    i18n,
    '2026-05-04'
  );
  assert.match(weekly, /lundi et mercredi/i);
  assert.match(weekly, /pendant 3 mois/i);
  assert.doesNotMatch(weekly, /\bmonth\b/i);

  const yearly = formatRecurrenceHumanSummary(
    { frequency: 'yearly', interval: 1 },
    i18n,
    '2026-07-14'
  );
  assert.match(yearly, /14 juillet/i);

  const monthlyFirst = formatRecurrenceHumanSummary(
    { frequency: 'monthly', interval: 1, byMonthDay: 1, businessDaysOnly: true },
    i18n,
    '2026-05-01'
  );
  assert.match(monthlyFirst, /1er/);
  assert.match(monthlyFirst, /jours ouvrés/i);

  const shortWeekly = formatRecordRecurrenceShortLabel(
    {
      dueLocal: '2026-05-04',
      facets: { recurrences: { enabled: true, rule: { frequency: 'weekly', interval: 1 } } },
    },
    i18n
  );
  assert.equal(shortWeekly, i18n.t('brique.recurrences.short_weekly'));

  const shortWithCount = formatRecordRecurrenceShortLabel(
    {
      dueLocal: '2026-05-04',
      facets: {
        recurrences: {
          enabled: true,
          rule: { frequency: 'daily', interval: 1, endRule: { kind: 'count', maxOccurrences: 5 } },
        },
      },
    },
    i18n
  );
  assert.match(shortWithCount, /5 occurrences/i);
});

test('listRecurrenceProjection : horizon 12 mois, showRecurrences=false par défaut et Du/Au post-projection', async () => {
  const nowMs = new Date(2026, 4, 15, 10, 0, 0).getTime(); // 15 mai 2026 local
  const defaultFilters = createDefaultViewFiltersState();
  assert.equal(defaultFilters.showRecurrences, false);

  const bounds = resolveRecurrenceWindowBounds(defaultFilters, nowMs);
  assert.equal(bounds.windowStartIso, '2026-05-01');
  assert.equal(bounds.windowEndIso, '2027-05-15');
  assert.equal(bounds.hasExplicitDateRange, false);

  const series = makeRecord({
    id: 'ser-proj-1',
    title: 'Loyer mensuel',
    dueLocal: '2026-03-05',
    facets: {
      recurrences: {
        enabled: true,
        rule: {
          frequency: 'monthly',
          interval: 1,
          byMonthDay: 5,
          anchor: 'due',
          endRule: { kind: 'duration', amount: 12, unit: 'month' },
        },
      },
    },
  });

  // 1. Par défaut (showRecurrences: false) : la fiche maître reste visible, 0 occurrence virtuelle
  const hiddenRes = await projectListRecordsWithRecurrences({
    items: [series],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: defaultFilters,
    nowMs,
  });
  assert.equal(hiddenRes.records.length, 1);
  assert.equal(hiddenRes.records[0].id, 'ser-proj-1');
  assert.ok(hiddenRes.hiddenRecurrencesCount >= 1);

  // 2. Activé (showRecurrences: true) : occurrences virtuelles projetées sur l'horizon 12 mois
  const shownFilters = createDefaultViewFiltersState({ showRecurrences: true });
  const shownRes = await projectListRecordsWithRecurrences({
    items: [series],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: shownFilters,
    nowMs,
  });
  const virtuals = shownRes.records.filter((r) => shownRes.projectedOccurrences[r.id]?.isVirtualOccurrence);
  assert.ok(virtuals.length >= 9);
  assert.equal(shownRes.hiddenRecurrencesCount, 0);
  // La date du maître (2026-03-05) n'est pas dupliquée en virtuel
  assert.equal(virtuals.some((r) => r.dueLocal === '2026-03-05'), false);

  // 3. Filtre Du/Au explicite (Option 1B) : même si le maître (2026-03-05) est antérieur à fromIso, les virtuelles dans la plage sont projetées
  const rangedFilters = createDefaultViewFiltersState({
    showRecurrences: true,
    dateRange: { fromIso: '2026-06-01', toIso: '2026-08-31' },
  });
  const rangedRes = await projectListRecordsWithRecurrences({
    items: [series],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: rangedFilters,
    nowMs,
  });
  assert.deepEqual(
    rangedRes.records.map((r) => r.dueLocal),
    ['2026-06-05', '2026-07-05', '2026-08-05']
  );
});

test('recurrenceSummary : parité stricte avec resolveRecurrenceAnchorIso (due, start, end, custom:<key>) et erreur date requise', () => {
  const rec = makeRecord({
    id: 'ser-parity',
    dueLocal: '2026-03-15',
    startLocal: '2026-03-10',
    endLocal: '2026-03-20',
    facets: {
      custom: { cf_target: '2026-04-08T09:00' },
      recurrences: {
        enabled: true,
        rule: { frequency: 'yearly', interval: 1, anchor: 'custom:cf_target' },
      },
    },
  });

  for (const anchor of ['due', 'start', 'end', 'custom:cf_target', 'custom:missing'] as const) {
    assert.equal(
      resolveSummaryAnchorDateIso(rec, anchor),
      resolveRecurrenceAnchorIso(rec, anchor) ?? '',
      `Divergence d'ancre pour ${anchor}`
    );
  }

  const endOnly = makeRecord({
    id: 'ser-end-only',
    dueLocal: null,
    startLocal: null,
    endLocal: '2026-09-25',
  });
  assert.equal(resolveSummaryAnchorDateIso(endOnly, 'end'), '2026-09-25');
  assert.equal(resolveRecurrenceAnchorIso(endOnly, 'end'), '2026-09-25');
  // Zéro repli silencieux : si due/start sont vides, les deux résolveurs retournent vide/null
  assert.equal(resolveSummaryAnchorDateIso(endOnly, 'due'), '');
  assert.equal(resolveRecurrenceAnchorIso(endOnly, 'due'), null);
  assert.equal(resolveSummaryAnchorDateIso(endOnly, 'start'), '');
  assert.equal(resolveRecurrenceAnchorIso(endOnly, 'start'), null);
  assert.equal(resolveSummaryAnchorDateIso(endOnly), '');
  assert.equal(resolveRecurrenceAnchorIso(endOnly), null);

  // Résumé avec ancre custom résolue via le moteur
  const resolved = resolveRecurrenceAnchorIso(rec, 'custom:cf_target');
  const summary = formatRecordRecurrenceHumanSummary(rec, i18n, resolved);
  assert.match(summary, /8 avril/i);

  // Validation pure : date de base vide rejetée avec erreur explicite
  const noAnchorCheck = validateRecurrenceRuleDraft(makeDraftRule({ anchor: 'end' }), '', i18n);
  assert.equal(noAnchorCheck.ok, false);
  assert.ok(noAnchorCheck.errors.includes(i18n.t('brique.recurrences.error_anchor_required')));
});

test('recurrenceSummary : ancre par défaut start et pilotage par carnetPrimaryDateField', () => {
  const recDual = makeRecord({
    id: 'ser-dual-dates',
    startLocal: '2026-05-01',
    dueLocal: '2026-05-15',
    endLocal: '2026-05-30',
    facets: {
      custom: { target_date: '2026-06-10' },
      recurrences: {
        enabled: true,
        rule: { frequency: 'yearly', interval: 1 },
      },
    },
  });

  // 1. Par défaut (sans ancre ni carnetPrimaryDateField) : repli sur 'start'
  assert.equal(resolveSummaryAnchorDateIso(recDual), '2026-05-01');
  const defaultSummary = formatRecordRecurrenceHumanSummary(recDual, i18n);
  assert.match(defaultSummary, /1er mai/i);

  // 2. carnetPrimaryDateField transmis : prévaut et sélectionne le champ correspondant
  assert.equal(resolveSummaryAnchorDateIso(recDual, undefined, 'due'), '2026-05-15');
  const dueSummary = formatRecordRecurrenceHumanSummary(recDual, i18n, undefined, 'due');
  assert.match(dueSummary, /15 mai/i);

  assert.equal(resolveSummaryAnchorDateIso(recDual, undefined, 'end'), '2026-05-30');
  const endSummary = formatRecordRecurrenceHumanSummary(recDual, i18n, undefined, 'end');
  assert.match(endSummary, /30 mai/i);

  assert.equal(resolveSummaryAnchorDateIso(recDual, undefined, 'custom:target_date'), '2026-06-10');
  const customSummary = formatRecordRecurrenceHumanSummary(recDual, i18n, undefined, 'custom:target_date');
  assert.match(customSummary, /10 juin/i);

  // 3. Priorité de carnetPrimaryDateField sur rule.anchor existant
  const recWithDueRule = makeRecord({
    id: 'ser-rule-due',
    startLocal: '2026-05-01',
    dueLocal: '2026-05-15',
    facets: {
      recurrences: {
        enabled: true,
        rule: { frequency: 'yearly', interval: 1, anchor: 'due' },
      },
    },
  });
  // Sans carnetPrimaryDateField : lit rule.anchor ('due')
  assert.equal(resolveSummaryAnchorDateIso(recWithDueRule, 'due'), '2026-05-15');
  // Avec carnetPrimaryDateField: 'start' : carnetPrimaryDateField l'emporte
  assert.equal(resolveSummaryAnchorDateIso(recWithDueRule, 'due', 'start'), '2026-05-01');
  const forcedStartSummary = formatRecordRecurrenceHumanSummary(recWithDueRule, i18n, undefined, 'start');
  assert.match(forcedStartSummary, /1er mai/i);
});

test('listRecurrenceProjection : pilotage strict par space.payload.primaryDateField prioritaire sur rule.anchor', async () => {
  const nowMs = new Date(2026, 4, 15, 10, 0, 0).getTime();
  const shown = createDefaultViewFiltersState({ showRecurrences: true });
  const series = makeRecord({
    id: 'ser-space-primary',
    title: 'Contrat multi-dates',
    startLocal: '2026-05-01',
    dueLocal: '2026-05-05',
    endLocal: '2026-05-10',
    facets: {
      custom: { date_visite: '2026-05-20' },
      recurrences: {
        enabled: true,
        rule: {
          frequency: 'monthly',
          interval: 1,
          anchor: 'due',
          endRule: { kind: 'count', maxOccurrences: 3 },
        },
      },
    },
  });

  // 1. Space sans primaryDateField -> défaut 'start' (01/06, 01/07), écrase rule.anchor='due'
  const defaultOut = await projectListRecordsWithRecurrences({
    items: [series],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: shown,
    nowMs,
    space: { payload: {} },
  });
  const defaultKeys = Object.keys(defaultOut.projectedOccurrences);
  assert.deepEqual(defaultKeys, [
    'ser-space-primary|2026-06-01|1',
    'ser-space-primary|2026-07-01|2',
  ]);

  // 2. Space avec primaryDateField='end' -> 10/06, 10/07
  const endOut = await projectListRecordsWithRecurrences({
    items: [series],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: shown,
    nowMs,
    space: { payload: { primaryDateField: 'end' } },
  });
  assert.deepEqual(Object.keys(endOut.projectedOccurrences), [
    'ser-space-primary|2026-06-10|1',
    'ser-space-primary|2026-07-10|2',
  ]);

  // 3. Space avec primaryDateField='custom:date_visite' -> 20/06, 20/07
  const customOut = await projectListRecordsWithRecurrences({
    items: [series],
    materializedOriginKeys: new Set(),
    enabledModules: ['recurrences'],
    includeTrashed: false,
    filters: shown,
    nowMs,
    space: { payload: { primaryDateField: 'custom:date_visite' } },
  });
  assert.deepEqual(Object.keys(customOut.projectedOccurrences), [
    'ser-space-primary|2026-06-20|1',
    'ser-space-primary|2026-07-20|2',
  ]);
});

test('recurrenceSummary : résumés français des règles avancées v1 (multi-occ/jour, multi-semaines, multi-mois, hors fériés)', () => {
  const multiPerDay = formatRecurrenceHumanSummary(
    { frequency: 'daily', interval: 1, occurrencesPerDay: 3 },
    i18n,
    '2026-05-01'
  );
  assert.match(multiPerDay, /3 fois par jour/i);

  const multiWeeks = formatRecurrenceHumanSummary(
    {
      frequency: 'monthly',
      interval: 1,
      byWeeksOfMonth: [1, 3],
      byWeekDaysMap: { '1': [1], '3': [5] },
    },
    i18n,
    '2026-01-01'
  );
  assert.match(multiWeeks, /1er lundi et le 3e vendredi/i);

  const multiMonths = formatRecurrenceHumanSummary(
    {
      frequency: 'yearly',
      interval: 1,
      byMonths: [1, 6],
    },
    i18n,
    '2026-01-15'
  );
  assert.match(multiMonths, /en janv\., juin/i);

  const bizHolidays = formatRecurrenceHumanSummary(
    {
      frequency: 'monthly',
      interval: 1,
      byMonthDay: 1,
      businessDaysOnly: true,
      businessDaysConfig: { enabled: true, holidays: ['2026-05-01'] },
    },
    i18n,
    '2026-05-01'
  );
  assert.match(bizHolidays, /jours ouvrés hors fériés/i);

  const shortFromRecord = formatRecordRecurrenceShortLabel(
    {
      startLocal: '2026-05-01',
      facets: {
        recurrences: {
          enabled: true,
          rule: { frequency: 'daily', interval: 1, occurrencesPerDay: 3 },
        },
      },
    },
    i18n
  );
  assert.match(shortFromRecord, /3 fois par jour/i);

  const fullFromRecord = formatRecordRecurrenceHumanSummary(
    {
      startLocal: '2026-01-31',
      facets: {
        recurrences: {
          enabled: true,
          rule: {
            frequency: 'yearly',
            interval: 1,
            byMonths: [1, 6],
            byMonthDay: 31,
            businessDaysOnly: true,
            businessDaysConfig: { holidays: ['2026-01-01'] },
          },
        },
      },
    },
    i18n
  );
  assert.match(fullFromRecord, /en janv\., juin/i);
  assert.match(fullFromRecord, /jours ouvrés hors fériés/i);
});

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

test('couture éditeur brique recurrences -> facets.recurrences.rule -> réouverture -> expandRecurrenceWindow + cas négatifs & unmount', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const container = harness.document.createElement('div') as unknown as HTMLElement;
    harness.document.body.appendChild(container as unknown as any);
    const space: CanonicalSpace = createSpaceShell('carnet-adv-1', 'carnet', 'Carnet Avancé', {
      primaryDateField: 'start',
      enabledModules: ['recurrences'],
      businessDaysConfig: { nonWorkingDays: [6, 7], holidays: ['2026-05-01'] },
    });
    const baseRec = makeRecord({ id: 'ser-adv-ui', startLocal: '2026-01-05' });

    let savedFacet: Record<string, unknown> | null = null;
    recurrencesBriquePlugin.mount({
      container,
      doc,
      i18n,
      carnetId: space.id,
      space,
      enabledModules: ['recurrences'],
      record: baseRec,
      occurrenceKey: { seriesId: baseRec.id, originDate: '2026-01-05', occIdx: 1, serialized: 'ser-adv-ui|2026-01-05|1' },
      readOnly: false,
      onFacetChange: (chg) => { savedFacet = chg.facet as Record<string, unknown> | null; },
    });

    // Modèle v1 : aucun bouton obsolète d'occurrence virtuelle
    assert.equal(container.querySelector('[data-action="complete-occurrence"]'), null);
    assert.equal(container.querySelector('[data-action="detach-occurrence"]'), null);

    // 1. Multi-occurrences/jour = 3 + fréquence quotidienne + test négatif hors bornes (13)
    const freqSel = container.querySelector('select[name="frequency"]') as HTMLSelectElement;
    freqSel.value = 'daily';
    freqSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const perDayInput = container.querySelector('input[name="occurrencesPerDay"]') as HTMLInputElement;
    perDayInput.value = '13';
    perDayInput.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    (container.querySelector('.cami-brique-recurrence-actions .cami-btn--primary') as HTMLElement).click();
    await flushMicrotasks();
    const errEl = container.querySelector('.cami-brique-recurrence-error') as HTMLElement;
    assert.equal(errEl.hasAttribute('hidden'), false);
    assert.equal(savedFacet, null, 'occurrencesPerDay=13 doit bloquer la sauvegarde');

    perDayInput.value = '3';
    perDayInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.match(container.querySelector('.cami-brique-recurrence-summary')?.textContent ?? '', /3 fois par jour/i);
    (container.querySelector('.cami-brique-recurrence-actions .cami-btn--primary') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal((savedFacet as { rule?: { occurrencesPerDay?: number } } | null)?.rule?.occurrencesPerDay, 3);
    const dailyRec = makeRecord({ id: 'ser-adv-daily', startLocal: '2026-01-05', facets: { recurrences: savedFacet as any } });
    assert.equal(readRecurrenceEditorRule(dailyRec).occurrencesPerDay, 3);
    const dailyExpanded = expandRecurrenceWindow({
      seriesRecords: [dailyRec], windowStartIso: '2026-01-05', windowEndIso: '2026-01-06',
    });
    // D0 émet sub 1..2 (2 créneaux) + J+1 émet sub 0..2 (3 créneaux) = 5 créneaux virtuels
    assert.equal(dailyExpanded.occurrences.length, 5);

    // 2. Mensuelle multi-semaines : 1re lundi + 3e vendredi (reset occurrencesPerDay à 1) -> round-trip + moteur
    perDayInput.value = '1';
    perDayInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    freqSel.value = 'monthly';
    freqSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const monthlyModeSel = container.querySelector('select[name="monthlyMode"]') as HTMLSelectElement;
    monthlyModeSel.value = 'multi_weeks';
    monthlyModeSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (container.querySelector('[data-week-of-month="1"]') as HTMLElement).click();
    (container.querySelector('[data-week-of-month="3"]') as HTMLElement).click();
    (container.querySelector('[data-week-day="3:1"]') as HTMLElement).click(); // retire lundi en S3
    (container.querySelector('[data-week-day="3:5"]') as HTMLElement).click(); // ajoute vendredi en S3
    assert.match(container.querySelector('.cami-brique-recurrence-summary')?.textContent ?? '', /1er lundi et le 3e vendredi/i);
    (container.querySelector('.cami-brique-recurrence-actions .cami-btn--primary') as HTMLElement).click();
    await flushMicrotasks();
    const mwRec = makeRecord({ id: 'ser-adv-mw', startLocal: '2026-01-01', facets: { recurrences: savedFacet as any } });
    assert.deepEqual(readRecurrenceEditorRule(mwRec).byWeeksOfMonth, [1, 3]);
    assert.deepEqual(readRecurrenceEditorRule(mwRec).byWeekDaysMap, { '1': [1], '3': [5] });
    const mwExpanded = expandRecurrenceWindow({
      seriesRecords: [mwRec], windowStartIso: '2026-01-01', windowEndIso: '2026-01-31',
    });
    assert.deepEqual(mwExpanded.occurrences.map((o) => o.originDate), ['2026-01-05', '2026-01-16']);

    // 3. Annuelle multi-mois (janv. + juin, jour 15) + jours ouvrés hors fériés (aperçu live)
    freqSel.value = 'yearly';
    freqSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (container.querySelector('[data-month="1"]') as HTMLElement).click();
    (container.querySelector('[data-month="6"]') as HTMLElement).click();
    const yearlyDayInput = container.querySelector('input[name="yearlyMonthDay"]') as HTMLInputElement;
    yearlyDayInput.value = '15';
    yearlyDayInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const bizCheck = container.querySelector('input[name="businessDaysOnly"]') as HTMLInputElement;
    bizCheck.checked = true;
    bizCheck.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const ySummary = container.querySelector('.cami-brique-recurrence-summary')?.textContent ?? '';
    assert.match(ySummary, /en janv\., juin/i);
    assert.match(ySummary, /jours ouvrés hors fériés/i);
    (container.querySelector('.cami-brique-recurrence-actions .cami-btn--primary') as HTMLElement).click();
    await flushMicrotasks();
    const yrRec = makeRecord({ id: 'ser-adv-yr', startLocal: '2026-01-15', facets: { recurrences: savedFacet as any } });
    assert.deepEqual(readRecurrenceEditorRule(yrRec).byMonths, [1, 6]);
    const yrExpanded = expandRecurrenceWindow({
      seriesRecords: [yrRec], windowStartIso: '2026-01-01', windowEndIso: '2026-12-31',
      businessDaysConfig: { nonWorkingDays: [6, 7], holidays: ['2026-06-15'] },
    });
    assert.deepEqual(yrExpanded.occurrences.map((o) => o.originDate), ['2026-01-15', '2026-06-16']);

    // 4. Test négatif validation directe + unmount() sans fuite
    assert.equal(validateRecurrenceRuleDraft(makeDraftRule({ occurrencesPerDay: 0 }), '2026-01-05', i18n).ok, false);
    assert.equal(validateRecurrenceRuleDraft(makeDraftRule({ occurrencesPerDay: 13 }), '2026-01-05', i18n).ok, false);
    recurrencesBriquePlugin.unmount(container);
    assert.equal(container.childNodes.length, 0);
  } finally {
    harness.cleanup();
  }
});

test('couture Modale 3 Réglages du Carnet -> jours chômés & férié personnalisé -> sauvegarde -> report dans listRecurrenceProjection', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    const initialSpace = createSpaceShell('carnet-hol-1', 'carnet', 'Carnet Fériés', {
      primaryDateField: 'start',
      enabledModules: ['recurrences'],
    });
    let savedSettings: CarnetSettingsData | null = null;
    const modal = openCarnetSettingsModal({
      carnet: spaceToCarnetSettings(initialSpace, false),
      doc,
      stack,
      i18n,
      onSave: (next) => { savedSettings = next; },
    });

    const bizSec = modal.element.querySelector('[data-carnet-business-days="true"]') as HTMLElement;
    assert.ok(bizSec, 'La section Jours ouvrés & fériés doit être présente dans Modale 3');

    // Rejet date invalide + doublon
    const dateInput = bizSec.querySelector('input[name="new_holiday_date"]') as HTMLInputElement;
    const addBtn = bizSec.querySelector('[data-action="add-holiday"]') as HTMLElement;
    dateInput.value = '2026-02-30';
    addBtn.click();
    assert.equal(bizSec.querySelectorAll('[data-holiday-date]').length, 0);
    assert.ok(bizSec.querySelector('.cami-field-error')?.textContent?.length);

    dateInput.value = '2026-05-01';
    addBtn.click();
    dateInput.value = '2026-05-01';
    addBtn.click();
    assert.equal(bizSec.querySelectorAll('[data-holiday-date]').length, 1);

    // Ajout puis suppression d'un autre férié + ajout du vendredi (5) comme jour chômé temporaire
    dateInput.value = '2026-05-08';
    addBtn.click();
    assert.equal(bizSec.querySelectorAll('[data-holiday-date]').length, 2);
    (bizSec.querySelector('[data-remove-holiday="2026-05-08"]') as HTMLElement).click();
    assert.equal(bizSec.querySelectorAll('[data-holiday-date]').length, 1);

    // Sauvegarde & persistance dans space.payload.businessDaysConfig
    (modal.element.querySelector('[data-action="save-carnet-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.ok(savedSettings);
    const updatedPayload = buildUpdatedCarnetPayload(initialSpace, savedSettings!);
    const updatedSpace = createSpaceShell(initialSpace.id, 'carnet', initialSpace.name, updatedPayload);
    assert.deepEqual(
      (updatedSpace.payload.businessDaysConfig as { holidays: string[]; nonWorkingDays: number[] }),
      { nonWorkingDays: [6, 7], holidays: ['2026-05-01'] }
    );
    assert.deepEqual(spaceToCarnetSettings(updatedSpace, false).businessDaysConfig?.holidays, ['2026-05-01']);

    // Couture projection : 2026-05-01 (vendredi férié) + week-end 2-3 mai -> report au lundi 2026-05-04
    const series = makeRecord({
      id: 'ser-holiday-proj',
      startLocal: '2026-04-01',
      facets: {
        recurrences: {
          enabled: true,
          rule: { frequency: 'monthly', interval: 1, byMonthDay: 1, businessDaysOnly: true },
        },
      },
    });
    const projected = await projectListRecordsWithRecurrences({
      items: [series],
      materializedOriginKeys: new Set(),
      enabledModules: ['recurrences'],
      includeTrashed: false,
      filters: {
        ...createDefaultViewFiltersState({ showRecurrences: true }),
        dateRange: { fromIso: '2026-04-01', toIso: '2026-05-31' },
      },
      nowMs: new Date(2026, 3, 1, 9, 0, 0).getTime(),
      space: updatedSpace,
    });
    assert.deepEqual(Object.keys(projected.projectedOccurrences), ['ser-holiday-proj|2026-05-04|1']);

    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('C1-11 : pré-sélection auto modifiable (3 fois/semaine), protection retouche manuelle et clés M:W byWeekDaysMap', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const container = harness.document.createElement('div') as unknown as HTMLElement;
    const space: CanonicalSpace = createSpaceShell('carnet-c111', 'carnet', 'Carnet C1-11', {
      primaryDateField: 'start',
      enabledModules: ['recurrences'],
    });
    const baseRec = makeRecord({
      id: 'ser-c111',
      startLocal: '2026-06-01', // lundi
      facets: {
        recurrences: {
          enabled: true,
          rule: { frequency: 'weekly', interval: 1, byWeekdays: [1], anchor: 'start' },
        },
      },
    });
    let savedFacet: Record<string, unknown> | null = null;
    recurrencesBriquePlugin.mount({
      container,
      doc,
      i18n,
      carnetId: space.id,
      space,
      enabledModules: ['recurrences'],
      record: baseRec,
      readOnly: false,
      onFacetChange: (chg) => { savedFacet = chg.facet as Record<string, unknown> | null; },
    });

    // 1. Pré-sélection auto : 3 fois par semaine (séparée de occurrencesPerDay)
    const autoPanel = container.querySelector('[data-auto-preselect-panel]') as HTMLElement;
    assert.ok(autoPanel && !autoPanel.hasAttribute('hidden'));
    const autoInput = container.querySelector('input[name="autoPreselectCount"]') as HTMLInputElement;
    const applyBtn = container.querySelector('[data-action="apply-auto-preselect"]') as HTMLElement;
    const perDayInput = container.querySelector('input[name="occurrencesPerDay"]') as HTMLInputElement;
    autoInput.value = '3';
    autoInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(perDayInput.value, '1', 'occurrencesPerDay ne doit pas être modifié par la pré-sélection');

    const pressedAfterAuto = Array.from(
      container.querySelectorAll('.cami-brique-recurrence-weekdays button[aria-pressed="true"]')
    ).length;
    assert.equal(pressedAfterAuto, 3, '3 fois par semaine doit pré-cocher 3 jours espacés');
    const previewEl = container.querySelector('[data-auto-preselect-preview]') as HTMLElement;
    assert.equal(previewEl.hasAttribute('hidden'), false);

    // 2. Retouche manuelle : ne doit plus être écrasée automatiquement par une simple saisie
    const wd2Btn = container.querySelector('.cami-brique-recurrence-weekdays button[data-weekday="2"]') as HTMLElement;
    const wasWd2Pressed = wd2Btn.getAttribute('aria-pressed');
    wd2Btn.click();
    assert.notEqual(wd2Btn.getAttribute('aria-pressed'), wasWd2Pressed);

    autoInput.value = '5';
    autoInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const pressedAfterManualGuard = Array.from(
      container.querySelectorAll('.cami-brique-recurrence-weekdays button[aria-pressed="true"]')
    ).length;
    assert.notEqual(pressedAfterManualGuard, 5, 'La retouche manuelle ne doit pas être écrasée silencieusement');

    // Clic explicite sur Réappliquer -> recalcule
    applyBtn.click();
    assert.equal(
      Array.from(container.querySelectorAll('.cami-brique-recurrence-weekdays button[aria-pressed="true"]')).length,
      5
    );
    recurrencesBriquePlugin.unmount(container);

    // 3. Clés "M:W" dans byWeekDaysMap : édition, persistance, round-trip et résumé fidèle
    const mwRecord = makeRecord({
      id: 'ser-c111-mw',
      startLocal: '2026-01-05',
      facets: {
        recurrences: {
          enabled: true,
          rule: {
            frequency: 'yearly',
            interval: 1,
            anchor: 'start',
            byMonths: [1, 6],
            byWeeksOfMonth: [1],
            byWeekDaysMap: { '1:1': [1], '6:1': [5] },
          },
        },
      },
    });
    const mwSummary = formatRecordRecurrenceHumanSummary(mwRecord, i18n);
    assert.match(mwSummary, /en janv\./i);
    assert.match(mwSummary, /1er lundi/i);
    assert.match(mwSummary, /en juin/i);
    assert.match(mwSummary, /1er vendredi/i);

    savedFacet = null;
    recurrencesBriquePlugin.mount({
      container,
      doc,
      i18n,
      carnetId: space.id,
      space,
      enabledModules: ['recurrences'],
      record: mwRecord,
      readOnly: false,
      onFacetChange: (chg) => { savedFacet = chg.facet as Record<string, unknown> | null; },
    });
    const mwPanel = container.querySelector('[data-month-week-overrides="true"]') as HTMLElement;
    assert.equal(mwPanel.hasAttribute('hidden'), false);
    const mwBtn = container.querySelector('[data-month-week-day="1:1:3"]') as HTMLElement;
    assert.ok(mwBtn, 'Bouton d’édition fine 1:1:3 présent');
    mwBtn.click(); // ajoute mercredi à janv. S1
    (container.querySelector('.cami-brique-recurrence-actions .cami-btn--primary') as HTMLElement).click();
    await flushMicrotasks();

    const savedMap = (savedFacet as { rule?: { byWeekDaysMap?: Record<string, number[]> } } | null)?.rule?.byWeekDaysMap;
    assert.deepEqual(savedMap?.['1:1'], [1, 3]);
    assert.deepEqual(savedMap?.['6:1'], [5]);

    const reloaded = makeRecord({ id: 'ser-c111-mw-reload', startLocal: '2026-01-05', facets: { recurrences: savedFacet as any } });
    assert.deepEqual(readRecurrenceEditorRule(reloaded).byWeekDaysMap, { '1:1': [1, 3], '6:1': [5] });

    // unmount nettoie les écouteurs dynamiques M:W via AbortSignal
    recurrencesBriquePlugin.unmount(container);
    assert.equal(container.childNodes.length, 0);
  } finally {
    recurrencesBriquePlugin.unmount();
    harness.cleanup();
  }
});



