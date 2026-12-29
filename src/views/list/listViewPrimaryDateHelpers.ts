/**
 * @file src/views/list/listViewPrimaryDateHelpers.ts
 * @description Sous-module frère dédié à la Date principale en Vue Liste (`2.B1`, `1.A`, `3.C1`) :
 *   résolution du champ date principal du Carnet, formatage d'affichage (`JJ/MM/AAAA` / `—`),
 *   calcul du ton sémantique (`data-row-tone`), priorité effective et déduplication des dates
 *   secondaires. Scission préventive de `listViewRowRenderer.ts` (`<= 22 Ko`).
 */

import type { IsoDateOnly, PriorityCode } from '../../contracts/core.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../../contracts/workerQueries.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import {
  formatPrimaryDateDisplay,
  normalizePrimaryDateField,
  parseCustomAnchorFieldKey,
  readRecordPrimaryDateIso,
  resolveEffectivePriorityForCarnet,
  resolvePrimaryDateTone,
  type PrimaryDateTone,
} from '../../compute/primaryDateMath.ts';
import { mkEl } from '../../ui-kit/domUtils.ts';

/** Marqueur discret aligné affiché lorsque la date principale est absente. */
export const EMPTY_PRIMARY_DATE_MARKER = '—';

/** Informations résolues pour le rendu d'une ligne Vue Liste (`2.B1` + `1.A` + `3.C1`). */
export interface ListRowPrimaryDateInfo {
  readonly field: RecurrenceAnchorKey;
  readonly rawIso: string | null;
  readonly displayText: string;
  readonly isEmpty: boolean;
  readonly tone: PrimaryDateTone;
  readonly effectivePriority: PriorityCode | null;
  readonly ariaLabel: string;
}

/** Formate un timestamp en date civile locale `YYYY-MM-DD` (sans décalage UTC). */
export function formatLocalTodayIso(nowMs: number): IsoDateOnly {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const d = new Date(safeMs);
  const yyyy = String(d.getFullYear()).padStart(4, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Résout le champ date principal actif de la Vue Liste (défaut `'start'`). */
export function resolveListPrimaryDateField(
  carnetPrimaryDateField?: RecurrenceAnchorKey | string | null,
  space?: Pick<CanonicalSpace, 'payload'> | null
): RecurrenceAnchorKey {
  return normalizePrimaryDateField(carnetPrimaryDateField ?? space?.payload?.primaryDateField);
}

/** Résout date affichée, ton sémantique `1.A`, libellé ARIA et priorité effective `3.C1`. */
export function resolveListRowPrimaryDateInfo(params: {
  readonly record: CanonicalRecord;
  readonly primaryDateField: RecurrenceAnchorKey;
  readonly nowMs: number;
  readonly isVirtual: boolean;
  readonly i18nSvc: I18nContract;
}): ListRowPrimaryDateInfo {
  const { record, primaryDateField, nowMs, isVirtual, i18nSvc } = params;
  const todayIso = formatLocalTodayIso(nowMs);
  const rawIso = readRecordPrimaryDateIso(record, primaryDateField);
  const formatted = formatPrimaryDateDisplay(rawIso);
  const isEmpty = formatted.length === 0;
  const displayText = isEmpty ? EMPTY_PRIMARY_DATE_MARKER : formatted;
  const tone = resolvePrimaryDateTone(record, primaryDateField, {
    nowMs,
    todayIso,
    isVirtual,
  });
  const effectivePriority = resolveEffectivePriorityForCarnet(
    record,
    primaryDateField,
    nowMs,
    todayIso
  );
  const ariaLabel = isEmpty
    ? i18nSvc.t('listView.primary_date_empty_aria')
    : tone === 'overdue'
      ? i18nSvc.t('listView.primary_date_overdue_aria', { date: formatted })
      : i18nSvc.t('listView.primary_date_aria', { date: formatted });

  return {
    field: primaryDateField,
    rawIso,
    displayText,
    isEmpty,
    tone,
    effectivePriority,
    ariaLabel,
  };
}

/** Construit la cellule `.cami-list-primary-date` placée en 1ʳᵉ position (`2.B1`). */
export function createPrimaryDateCellElement(
  doc: Document,
  info: ListRowPrimaryDateInfo
): HTMLElement {
  const el = mkEl(doc, 'span', 'cami-list-primary-date', info.displayText);
  el.setAttribute('data-list-primary-date', 'true');
  el.setAttribute('aria-label', info.ariaLabel);
  el.setAttribute('title', info.ariaLabel);
  if (info.isEmpty) {
    el.setAttribute('data-primary-date-empty', 'true');
  }
  return el;
}

/**
 * Retourne la date standard secondaire éventuelle à afficher dans `.cami-list-row-meta`,
 * sans jamais dupliquer la date déjà affichée dans `.cami-list-primary-date`.
 */
export function resolveSecondaryStandardDate(
  record: CanonicalRecord,
  primaryDateField: RecurrenceAnchorKey
): string {
  const due = typeof record.dueLocal === 'string' ? record.dueLocal.trim() : '';
  const start = typeof record.startLocal === 'string' ? record.startLocal.trim() : '';
  let raw = '';
  if (primaryDateField === 'due') {
    raw = '';
  } else if (primaryDateField === 'start') {
    raw = due;
  } else {
    raw = due.length > 0 ? due : start;
  }
  if (raw.length === 0) return '';
  return formatPrimaryDateDisplay(raw) || raw;
}

/** Indique si un champ date personnalisé est déjà affiché comme Date principale du Carnet. */
export function isCustomDateFieldPrimary(
  fieldId: string,
  primaryDateField: RecurrenceAnchorKey
): boolean {
  const customKey = parseCustomAnchorFieldKey(primaryDateField);
  return customKey !== null && customKey === fieldId;
}
