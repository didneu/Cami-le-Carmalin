/**
 * @file src/briques/planification-capacite/index.ts
 * @description Brique optionnelle A « Planification & Capacité » (`planification-capacite`, `Q15`, `Q16`, `C3-10`, `C4-13`) :
 *   - Source unique : `space.payload.briqueConfigs['planification-capacite']` + `space.payload.businessDaysConfig` + `space.payload.primaryDateField`.
 *   - Report strictement manuel (zéro mutation au montage) avec sélecteur 2 modes (`spread_business_days` | `all_today`).
 *   - Transaction atomique `CommandBatch` (`1` `Undo`), indicateur calme `.cami-callout-explain`, cycle `mount`/`unmount` `0 ms`.
 */

import type { BusinessDaysConfig, RecurrenceAnchorKey, UUIDv7 } from '../../contracts/core.ts';
import type {
  AiActorKind,
  AppCommand,
  CommandBatch,
  CommandBusContract,
  CommandExecutionResult,
} from '../../contracts/commands.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type {
  BriqueMountContext,
  BriquePlugin,
  BriqueTransferPreparationResult,
  BriqueUsageReport,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { resolveLocalTodayIso } from '../../compute/primaryDateMath.ts';
import { generateUuidV7 } from '../../compute/uuidv7.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';
import {
  computeDayCapacityLoad,
  normalizeBusinessDaysConfig,
  normalizeCapacityPlannerConfig,
  normalizeReportMode,
  planAutoReportOverdueRecords,
  readBusinessDaysConfig,
  readCapacityPlannerConfig,
  readPrimaryDateField,
  type AutoReportPlan,
  type CapacityPlannerConfig,
  type CapacityReportMode,
  type DayCapacityStatus,
} from './capacityPlannerMath.ts';

export {
  DEFAULT_MAX_ITEMS_PER_DAY,
  DEFAULT_REPORT_MODE,
  MAX_CAPACITY_SEARCH_DAYS,
  MIN_MAX_MINUTES_PER_DAY,
  computeDayCapacityLoad,
  createDefaultBusinessDaysConfig,
  createDefaultCapacityPlannerConfig,
  findNextWorkingDayIso,
  isWorkingDayIso,
  normalizeBusinessDaysConfig,
  normalizeCapacityPlannerConfig,
  normalizeReportMode,
  planAutoReportOverdueRecords,
  readBusinessDaysConfig,
  readCapacityPlannerConfig,
  readPrimaryDateField,
} from './capacityPlannerMath.ts';
export type {
  AutoReportPlan,
  AutoReportWarningCode,
  CapacityPlannerConfig,
  CapacityReportMode,
  DayCapacityStatus,
  PlannedRecordMove,
} from './capacityPlannerMath.ts';

export interface ExecuteAutoReportOptions {
  readonly batchId?: UUIDv7;
  readonly labelKey?: string;
  readonly actorKind?: AiActorKind;
  readonly actorUserId?: UUIDv7 | null;
  readonly idempotencyToken?: string;
}

export interface PlanificationCapaciteMountContext extends BriqueMountContext<HTMLElement> {
  readonly todayIso?: string;
  readonly nowMs?: number;
  readonly records?: readonly CanonicalRecord[];
  readonly config?: CapacityPlannerConfig;
  readonly businessDaysConfig?: BusinessDaysConfig;
  readonly primaryDateField?: RecurrenceAnchorKey | string;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
  readonly onAutoReportApplied?: (result: CommandExecutionResult, plan: AutoReportPlan) => void;
}

export interface PlanificationCapaciteBriquePlugin extends BriquePlugin<HTMLElement> {
  readonly briqueId: 'planification-capacite';
  mount(ctx: PlanificationCapaciteMountContext): void;
  unmount(container?: HTMLElement): void;
  getDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[];
}

interface MountedCapacitySession {
  readonly container: HTMLElement;
  readonly abortController: AbortController;
  readonly cleanupExternalSignal: () => void;
}

const activeSessions = new Map<HTMLElement, MountedCapacitySession>();

/** Formate un instant en date locale `YYYY-MM-DD` (sans dérive UTC entre 00:00 et 01:59 Europe/Paris). */
export function formatLocalDateIso(nowMs?: number): string {
  return resolveLocalTodayIso(typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now());
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function getCapacityDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[] {
  return [
    {
      carnetId,
      tableId: null,
      fieldId: 'planification-capacite.config',
      sourceKind: 'brique',
      briqueId: 'planification-capacite',
      shortLabelKey: 'dictionary.brique.planification_capacite.config.label',
      descriptionKey: 'dictionary.brique.planification_capacite.config.description',
      valueType: 'text',
    },
  ];
}

/** Exécute un plan de report en un unique `CommandBatch` atomique (no-op si `plan.moves` vide). */
export async function executeAutoReportOverdueBatch(
  commandBus: CommandBusContract,
  carnetId: UUIDv7,
  plan: AutoReportPlan,
  opts: ExecuteAutoReportOptions = {}
): Promise<CommandExecutionResult> {
  if (plan.moves.length === 0) return { ok: true, affectedIds: [] };

  const commands: AppCommand[] = plan.moves.map((move) => ({
    kind: 'record.update',
    recordId: move.recordId,
    targetCarnetId: carnetId,
    patch: move.patch,
  }));
  const batch: CommandBatch = {
    batchId: opts.batchId ?? generateUuidV7(),
    carnetId,
    labelKey: opts.labelKey ?? 'capacity.auto_report_batch_label',
    actorKind: opts.actorKind,
    actorUserId: opts.actorUserId,
    idempotencyToken: opts.idempotencyToken,
    commands,
  };
  return commandBus.dispatchBatch(batch);
}

/** Affiche l'indicateur calme `.cami-callout-explain` (non bloquant, zéro alerte modale). */
export function renderCapacityCallout(
  container: HTMLElement,
  dayStatus: DayCapacityStatus,
  i18nSvc: I18nContract = defaultI18n,
  docOverride?: Document
): HTMLElement {
  const doc = resolveDoc(docOverride ?? container.ownerDocument ?? undefined, 'renderCapacityCallout');
  container.replaceChildren();

  const callout = mkEl(doc, 'div', 'cami-callout-explain cami-capacity-callout');
  callout.setAttribute('role', 'status');
  callout.setAttribute('aria-live', 'polite');

  const unlimitedLabel = i18nSvc.t('capacity.summary_unlimited');
  const maxLabel = dayStatus.maxItemsPerDay !== null ? String(dayStatus.maxItemsPerDay) : unlimitedLabel;
  let state = 'normal';
  let titleText = '';
  let detailText = '';

  if (dayStatus.isNonWorkingDay) {
    state = 'non_working';
    titleText = i18nSvc.t('capacity.callout_non_working_title', { date: dayStatus.dateIso });
    detailText = i18nSvc.t('capacity.callout_non_working_detail', { count: dayStatus.itemCount });
  } else if (dayStatus.isOverCapacity) {
    state = 'over_capacity';
    titleText = i18nSvc.t('capacity.callout_over_title', {
      date: dayStatus.dateIso,
      count: dayStatus.itemCount,
      max: maxLabel,
    });
    detailText = i18nSvc.t('capacity.callout_over_detail', {
      count: dayStatus.itemCount,
      minutes: dayStatus.totalMinutes,
    });
  } else {
    titleText = i18nSvc.t('capacity.callout_load_title', {
      date: dayStatus.dateIso,
      count: dayStatus.itemCount,
      max: maxLabel,
    });
    detailText =
      dayStatus.maxMinutesPerDay !== null
        ? i18nSvc.t('capacity.callout_load_minutes_detail', {
            minutes: dayStatus.totalMinutes,
            maxMinutes: dayStatus.maxMinutesPerDay,
          })
        : i18nSvc.t('capacity.callout_load_detail', {
            remaining: dayStatus.remainingItems !== null ? String(dayStatus.remainingItems) : unlimitedLabel,
          });
  }

  callout.setAttribute('data-capacity-state', state);
  callout.appendChild(mkEl(doc, 'strong', 'cami-capacity-callout-title', titleText));
  callout.appendChild(mkEl(doc, 'p', 'cami-capacity-callout-detail', detailText));
  container.appendChild(callout);
  return callout;
}

function destroySession(session: MountedCapacitySession): void {
  activeSessions.delete(session.container);
  session.cleanupExternalSignal();
  session.abortController.abort();
  session.container.replaceChildren();
}

function unmountCapacity(container?: HTMLElement): void {
  if (container) {
    const target = activeSessions.get(container);
    if (target) destroySession(target);
    return;
  }
  for (const session of Array.from(activeSessions.values())) {
    destroySession(session);
  }
}

function formatSummaryText(
  i18nSvc: I18nContract,
  config: CapacityPlannerConfig,
  plan: AutoReportPlan
): string {
  const unlimitedLabel = i18nSvc.t('capacity.summary_unlimited');
  if (plan.warningCode === 'NO_WORKING_DAYS') {
    return i18nSvc.t('capacity.warning_no_working_days');
  }
  return i18nSvc.t('capacity.summary_limits', {
    maxItems: config.maxItemsPerDay !== null ? String(config.maxItemsPerDay) : unlimitedLabel,
    maxMinutes: config.maxMinutesPerDay !== null ? `${config.maxMinutesPerDay} min` : unlimitedLabel,
  });
}

function mountCapacity(ctx: PlanificationCapaciteMountContext): void {
  const container = ctx.container;
  unmountCapacity(container);
  const doc = resolveDoc(
    ctx.doc ?? container.ownerDocument ?? undefined,
    'planificationCapaciteBriquePlugin'
  );
  const i18nSvc = ctx.i18n ?? defaultI18n;
  const abortController = new AbortController();

  const onExternalAbort = (): void => {
    destroySession(session);
  };
  if (ctx.signal) {
    if (ctx.signal.aborted) return;
    ctx.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const session: MountedCapacitySession = {
    container,
    abortController,
    cleanupExternalSignal: () => {
      ctx.signal?.removeEventListener('abort', onExternalAbort);
    },
  };
  activeSessions.set(container, session);

  const baseConfig = ctx.config
    ? normalizeCapacityPlannerConfig(ctx.config)
    : readCapacityPlannerConfig(ctx.space);
  const businessDays = ctx.businessDaysConfig
    ? normalizeBusinessDaysConfig(ctx.businessDaysConfig)
    : readBusinessDaysConfig(ctx.space);
  const primaryDateField = ctx.primaryDateField ?? readPrimaryDateField(ctx.space);
  const todayIso = ctx.todayIso ?? formatLocalDateIso(ctx.nowMs);
  const records = ctx.records ?? [];

  let selectedMode: CapacityReportMode = baseConfig.reportMode;
  const buildPlan = (): AutoReportPlan =>
    planAutoReportOverdueRecords(
      records,
      todayIso,
      { ...baseConfig, reportMode: selectedMode },
      businessDays,
      primaryDateField
    );

  const dayStatus = computeDayCapacityLoad(
    todayIso,
    records,
    baseConfig,
    undefined,
    businessDays,
    primaryDateField
  );
  let overduePlan = buildPlan();
  const hasOverdue = overduePlan.moves.length > 0 || overduePlan.unplacedIds.length > 0;

  const rootEl = mkEl(doc, 'div', 'cami-capacity-root');
  rootEl.setAttribute('data-brique-id', 'planification-capacite');

  const calloutSlot = mkEl(doc, 'div');
  renderCapacityCallout(calloutSlot, dayStatus, i18nSvc, doc);
  rootEl.appendChild(calloutSlot);

  const summaryEl = mkEl(doc, 'div', 'cami-capacity-summary', formatSummaryText(i18nSvc, baseConfig, overduePlan));
  rootEl.appendChild(summaryEl);

  if (!ctx.readOnly && ctx.commandBus && hasOverdue) {
    const actionsEl = mkEl(doc, 'div', 'cami-capacity-actions');

    const modeSelect = mkEl(doc, 'select', 'cami-field-input') as HTMLSelectElement;
    modeSelect.setAttribute('aria-label', i18nSvc.t('capacity.report_mode_label'));
    modeSelect.setAttribute('data-capacity-report-mode', 'true');
    const optSmooth = mkEl(doc, 'option', undefined, i18nSvc.t('capacity.report_mode_smooth')) as HTMLOptionElement;
    optSmooth.setAttribute('value', 'spread_business_days');
    const optAllToday = mkEl(doc, 'option', undefined, i18nSvc.t('capacity.report_mode_all_today')) as HTMLOptionElement;
    optAllToday.setAttribute('value', 'all_today');
    modeSelect.appendChild(optSmooth);
    modeSelect.appendChild(optAllToday);
    modeSelect.value = selectedMode;

    const reportBtn = mkEl(
      doc,
      'button',
      'cami-btn cami-capacity-report-btn',
      i18nSvc.t('capacity.report_overdue_btn', { count: overduePlan.moves.length })
    ) as HTMLButtonElement;
    reportBtn.setAttribute('type', 'button');

    const syncActionsUi = (): void => {
      overduePlan = buildPlan();
      summaryEl.textContent = formatSummaryText(i18nSvc, baseConfig, overduePlan);
      reportBtn.textContent = i18nSvc.t('capacity.report_overdue_btn', { count: overduePlan.moves.length });
      if (overduePlan.moves.length === 0) {
        reportBtn.setAttribute('disabled', '');
      } else {
        reportBtn.removeAttribute('disabled');
      }
    };

    const onModeChange = (): void => {
      if (abortController.signal.aborted) return;
      selectedMode = normalizeReportMode(modeSelect.value);
      syncActionsUi();
    };
    modeSelect.addEventListener('change', onModeChange, { signal: abortController.signal });

    let inFlight = false;
    const onReportClick = (): void => {
      if (inFlight || abortController.signal.aborted || !ctx.commandBus) return;
      const planToApply = buildPlan();
      if (planToApply.moves.length === 0) return;
      inFlight = true;
      void (async () => {
        try {
          const result = await executeAutoReportOverdueBatch(ctx.commandBus!, ctx.carnetId, planToApply);
          if (abortController.signal.aborted) return;
          if (result.ok) {
            summaryEl.textContent =
              planToApply.unplacedIds.length > 0
                ? i18nSvc.t('capacity.report_overdue_partial', {
                    moved: planToApply.moves.length,
                    unplaced: planToApply.unplacedIds.length,
                  })
                : i18nSvc.t('capacity.report_overdue_done', { count: planToApply.moves.length });
            reportBtn.setAttribute('disabled', '');
          }
          ctx.onAutoReportApplied?.(result, planToApply);
        } finally {
          inFlight = false;
        }
      })();
    };

    reportBtn.addEventListener('click', onReportClick, { signal: abortController.signal });
    abortController.signal.addEventListener(
      'abort',
      () => {
        modeSelect.removeEventListener('change', onModeChange);
        reportBtn.removeEventListener('click', onReportClick);
      },
      { once: true }
    );

    const hintEl = mkEl(doc, 'p', 'cami-capacity-summary', i18nSvc.t('capacity.manual_only_hint'));
    hintEl.setAttribute('data-capacity-manual-hint', 'true');

    actionsEl.appendChild(modeSelect);
    actionsEl.appendChild(reportBtn);
    actionsEl.appendChild(hintEl);
    rootEl.appendChild(actionsEl);
    syncActionsUi();
  }

  container.appendChild(rootEl);
}

/** Définition canonique du plugin de brique A `planification-capacite`. */
export const planificationCapaciteBriquePlugin: PlanificationCapaciteBriquePlugin = {
  id: 'planification-capacite',
  briqueId: 'planification-capacite',
  labelKey: 'brique.planification_capacite.label',
  descriptionKey: 'brique.planification_capacite.description',
  iconId: '16B',
  alwaysActive: false,
  allowMultipleInstances: false,
  requiredCapability: 'brique:planification-capacite',
  mount: mountCapacity,
  unmount: unmountCapacity,
  detecterUsageDansDonnees(
    records: readonly CanonicalRecord[],
    space: CanonicalSpace
  ): BriqueUsageReport | null {
    let affectedRecordsCount = 0;
    for (const rec of records) {
      if (rec.deletedAt !== null) continue;
      const facet = rec.facets?.['planification-capacite'];
      if (isPlainObject(facet) && Object.keys(facet).length > 0) affectedRecordsCount += 1;
    }
    const briqueConfigs = space.payload?.briqueConfigs;
    const hasConfig =
      isPlainObject(briqueConfigs) && isPlainObject(briqueConfigs['planification-capacite']);
    if (affectedRecordsCount === 0 && !hasConfig) return null;
    return {
      briqueId: 'planification-capacite',
      affectedRecordsCount,
      labelsCount: 1,
      summaryKey: 'brique.planification_capacite.usage_summary',
    };
  },
  preparerDestinationAvantTransfert(
    _records: readonly CanonicalRecord[],
    targetSpace: CanonicalSpace
  ): BriqueTransferPreparationResult {
    const curEnabled = Array.isArray(targetSpace.payload?.enabledModules)
      ? (targetSpace.payload.enabledModules as string[])
      : [];
    const nextEnabled = curEnabled.includes('planification-capacite')
      ? curEnabled
      : [...curEnabled, 'planification-capacite'];
    return { nextSpacePatch: { enabledModules: nextEnabled }, addedReferenceCount: 0 };
  },
  async purgeZeroTrace(_carnetId: UUIDv7): Promise<void> {
    unmountCapacity();
  },
  getDataDictionaryEntries: getCapacityDictionaryEntries,
  getDictionaryEntries: getCapacityDictionaryEntries,
};

export default planificationCapaciteBriquePlugin;
