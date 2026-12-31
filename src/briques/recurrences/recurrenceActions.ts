/**
 * @file src/briques/recurrences/recurrenceActions.ts
 * @description Ponts transactionnels `CommandBus`, persistance de facette et entrées
 *   du dictionnaire de données pour la brique `recurrences` (extraits de `recurrenceHelpers.ts`).
 */

import type { JsonObject, RecurrenceIdempotencyKey, SystemStatusCode, UUIDv7 } from '../../contracts/core.ts';
import type { CommandBusContract, CommandExecutionResult } from '../../contracts/commands.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import type { RecurrenceEditorRule, RecurrenceFacetChange } from './recurrenceHelpers.ts';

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
