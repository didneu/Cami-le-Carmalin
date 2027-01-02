/**
 * @file src/briques/recurrences/recurrenceActions.ts
 * @description Ponts transactionnels `CommandBus`, persistance de facette et entrées
 *   du dictionnaire de données pour la brique `recurrences` (extraits de `recurrenceHelpers.ts`).
 */

import type { JsonObject, RecurrenceIdempotencyKey, SystemStatusCode, UUIDv7 } from '../../contracts/core.ts';
import type { CommandBusContract, CommandExecutionResult } from '../../contracts/commands.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type {
  BriqueFilterDescriptor,
  BriqueHeaderMenuActionDescriptor,
  BriqueRecordSummaryBadge,
  BriqueRecordSummaryContext,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import { normalizePrimaryDateField } from '../../compute/primaryDateMath.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import {
  formatRecurrenceHumanSummary,
  formatRecurrenceShortLabel,
  readRecurrenceSummaryInput,
} from '../../i18n/recurrenceSummary.ts';
import { isPlainObj, type RecurrenceEditorRule, type RecurrenceFacetChange } from './recurrenceHelpers.ts';

export interface CompleteRecurrenceParams {
  readonly seriesRecordId: UUIDv7;
  readonly idempotencyKey: RecurrenceIdempotencyKey;
  readonly completedAtMs: number;
  readonly targetCarnetId?: UUIDv7 | null;
  readonly nextStatusCode?: SystemStatusCode;
  readonly cloneSubtree?: boolean;
}

export interface DetachRecurrenceParams {
  readonly seriesRecordId: UUIDv7;
  readonly idempotencyKey: RecurrenceIdempotencyKey;
  readonly overridePatch: Partial<CanonicalRecord>;
  readonly targetCarnetId?: UUIDv7 | null;
}

/** Déclenche `record.complete_recurrence` via le vrai `CommandBus`. */
export function triggerCompleteRecurrence(
  commandBus: CommandBusContract,
  params: CompleteRecurrenceParams
): Promise<CommandExecutionResult> {
  return commandBus.dispatch({
    kind: 'record.complete_recurrence',
    seriesRecordId: params.seriesRecordId,
    idempotencyKey: params.idempotencyKey,
    completedAtMs: params.completedAtMs,
    targetCarnetId: params.targetCarnetId,
    nextStatusCode: params.nextStatusCode,
    cloneSubtree: params.cloneSubtree,
  });
}

/** Déclenche `record.detach_recurrence` via le vrai `CommandBus`. */
export function triggerDetachRecurrence(
  commandBus: CommandBusContract,
  params: DetachRecurrenceParams
): Promise<CommandExecutionResult> {
  return commandBus.dispatch({
    kind: 'record.detach_recurrence',
    seriesRecordId: params.seriesRecordId,
    idempotencyKey: params.idempotencyKey,
    overridePatch: params.overridePatch,
    targetCarnetId: params.targetCarnetId,
  });
}

/** Persiste une facette de récurrence via callback `onFacetChange` ou `CommandBus`. */
export async function persistRecurrenceFacet(params: {
  readonly onFacetChange?: (change: RecurrenceFacetChange) => boolean | void | Promise<boolean | void>;
  readonly commandBus?: CommandBusContract;
  readonly recordId?: UUIDv7;
  readonly carnetId: UUIDv7;
  readonly draftRule: RecurrenceEditorRule;
  readonly nextFacet: JsonObject;
  readonly nextFacets: Record<string, JsonObject>;
}): Promise<boolean> {
  try {
    if (params.onFacetChange) {
      const res = await params.onFacetChange({
        briqueId: 'recurrences',
        facetKey: 'recurrences',
        value: params.nextFacet,
        rule: params.draftRule,
        facet: params.nextFacet,
      });
      return res !== false;
    }
    if (params.commandBus && params.recordId) {
      const out = await params.commandBus.dispatch({
        kind: 'record.update',
        recordId: params.recordId,
        targetCarnetId: params.carnetId,
        patch: { facets: params.nextFacets },
      });
      return out.ok;
    }
    return true;
  } catch {
    return false;
  }
}

export function getRecurrencesDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[] {
  return [
    {
      carnetId,
      tableId: null,
      fieldId: 'recurrences.rule',
      sourceKind: 'brique',
      briqueId: 'recurrences',
      shortLabelKey: 'dictionary.brique.recurrences.rule.label',
      descriptionKey: 'dictionary.brique.recurrences.rule.description',
      valueType: 'text',
    },
  ];
}

/** Formate le résumé liste/badge d'un élément récurrent depuis la brique uniquement (`Q17` / `C1-17`). */
export function formatRecurrenceRecordSummary(
  ctx: BriqueRecordSummaryContext
): readonly BriqueRecordSummaryBadge[] | null {
  if (!ctx.enabledModules.includes('recurrences')) return null;
  const primaryAnchor = normalizePrimaryDateField(
    ctx.carnetPrimaryDateField ?? ctx.space.payload?.primaryDateField
  );
  const recFacet = ctx.record.facets?.recurrences;
  const isException = isPlainObj(recFacet) && recFacet.isException === true;
  const { input, anchorDateIso } = readRecurrenceSummaryInput(ctx.record, undefined, primaryAnchor);
  if (!input && !isException) return null;
  const shortLabel = input
    ? formatRecurrenceShortLabel(input, defaultI18n, anchorDateIso)
    : defaultI18n.t('badge.recurrence_exception');
  const humanLabel = input
    ? formatRecurrenceHumanSummary(input, defaultI18n, anchorDateIso)
    : shortLabel;
  return [
    {
      key: 'recurrence_summary',
      label: shortLabel,
      ariaLabel: humanLabel,
      iconId: isException ? 'cami-ico-recurrence-exception' : 'cami-ico-recurrence',
      kind: isException ? 'alert' : 'meta',
    },
  ];
}

/** Déclare l'action d'en-tête `show_recurrences` (`9B`) depuis la brique (`Q17` / `C1-17`). */
export function getRecurrenceHeaderMenuActions(): readonly BriqueHeaderMenuActionDescriptor[] {
  return [
    {
      id: 'show_recurrences',
      labelKey: 'nav.show_recurrences',
      iconId: '9B',
      placement: 'toolbar',
      requiresWriteAccess: false,
      order: 40,
    },
  ];
}

/** Déclare les filtres propres à la brique `recurrences` (`Q17` / `C1-17`). */
export function getRecurrenceFilterDescriptors(): readonly BriqueFilterDescriptor[] {
  return [
    {
      id: 'show_recurrences',
      facetKey: 'recurrences',
      labelKey: 'filters.show_recurrences',
      kind: 'toggle',
      order: 20,
    },
    {
      id: 'recurrence_units',
      facetKey: 'recurrences',
      labelKey: 'filters.quick_recurrence_units',
      kind: 'multi_select',
      options: [
        { value: 'daily', labelKey: 'brique.recurrences.freq_daily' },
        { value: 'weekly', labelKey: 'brique.recurrences.freq_weekly' },
        { value: 'monthly', labelKey: 'brique.recurrences.freq_monthly' },
        { value: 'yearly', labelKey: 'brique.recurrences.freq_yearly' },
      ],
      order: 25,
    },
  ];
}
