/**
 * @file src/views/list/listViewRowDetails.ts
 * @description Panneau de dépliage complet en lecture directe sous le titre d'un élément
 *   (`REGLES_UI_UX.md §5.1`, `Arbitrage n°25`) : affiche toutes les informations renseignées
 *   de l'élément (description/notes, statut, priorité, dates/fuseaux, rappels, durées,
 *   catégories, récurrence/occurrence + actions rapides, parent/sous-éléments WBS, champs
 *   personnalisés et horodatages automatiques).
 */

import type {
  PriorityCode,
  RecurrenceIdempotencyKey,
  SystemStatusCode,
  UUIDv7,
} from '../../contracts/core.ts';
import type { FieldDefinition } from '../../contracts/extensibility.ts';
import type { ProjectedListOccurrenceMeta } from '../../contracts/plugins.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { createButton, type ButtonController } from '../../ui-kit/button.ts';
import { mkEl } from '../../ui-kit/domUtils.ts';
import {
  hasEnabledModulePrefix,
  readRecordCategoryIds,
  readRecordCustomPriorityId,
  resolveEffectiveListPriority,
  resolveRecordRecurrenceState,
} from './listViewWbsHelpers.ts';

export interface RenderRowDetailsParams {
  readonly doc: Document;
  readonly i18nSvc: I18nContract;
  readonly record: CanonicalRecord;
  readonly recordsById: ReadonlyMap<string, CanonicalRecord>;
  readonly childCount: number;
  readonly enabledModules: readonly string[];
  readonly customFields: readonly FieldDefinition[];
  readonly categoryLabels?: Readonly<Record<string, string>>;
  readonly statusLabels?: Readonly<Record<string, string>>;
  readonly priorityLabels?: Readonly<Record<string, string>>;
  readonly occurrenceMeta?: ProjectedListOccurrenceMeta | null;
  readonly readOnly: boolean;
  readonly includeTrashed: boolean;
  readonly nowMs: number;
  readonly signal: AbortSignal;
  readonly trackButton: (ctrl: ButtonController, parent: HTMLElement) => void;
  readonly onCompleteOccurrence?: (seriesRecordId: UUIDv7, occKey: RecurrenceIdempotencyKey) => void;
  readonly onDetachOccurrence?: (seriesRecordId: UUIDv7, occKey: RecurrenceIdempotencyKey) => void;
}

function isPlainObj(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function resolveStatusLabel(
  statusCode: SystemStatusCode,
  statusLabels: Readonly<Record<string, string>> | undefined,
  i18nSvc: I18nContract
): string {
  const custom = statusLabels?.[statusCode];
  if (typeof custom === 'string' && custom.trim().length > 0) return custom;
  switch (statusCode) {
    case 'active':
      return i18nSvc.t('status.active');
    case 'nouveau':
      return i18nSvc.t('status.nouveau');
    case 'en_attente':
      return i18nSvc.t('status.en_attente');
    case 'bloque':
      return i18nSvc.t('status.bloque');
    case 'reporte':
      return i18nSvc.t('status.reporte');
    case 'termine':
      return i18nSvc.t('status.termine');
    case 'archivable':
      return i18nSvc.t('status.archivable');
    case 'supprime':
      return i18nSvc.t('status.supprime');
  }
}

function resolvePriorityLabel(
  prio: PriorityCode,
  customPrioId: string | null,
  priorityLabels: Readonly<Record<string, string>> | undefined,
  i18nSvc: I18nContract
): string {
  if (customPrioId && prio !== 'critique' && priorityLabels?.[customPrioId]) {
    return priorityLabels[customPrioId];
  }
  if (priorityLabels?.[prio]) return priorityLabels[prio];
  switch (prio) {
    case 'faible':
      return i18nSvc.t('priority.faible');
    case 'normale':
      return i18nSvc.t('priority.normale');
    case 'important':
      return i18nSvc.t('priority.important');
    case 'urgent':
      return i18nSvc.t('priority.urgent');
    case 'critique':
      return i18nSvc.t('priority.critique');
    case 'super':
      return i18nSvc.t('priority.super');
  }
}

function resolveTimeModeLabel(timeMode: string, i18nSvc: I18nContract): string {
  switch (timeMode) {
    case 'date_only':
      return i18nSvc.t('editor.time_mode_date_only');
    case 'floating':
      return i18nSvc.t('editor.time_mode_floating');
    case 'zoned':
      return i18nSvc.t('editor.time_mode_zoned');
    default:
      return i18nSvc.t('editor.time_mode_none');
  }
}

function formatDateTime(ms: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(ms));
  } catch {
    return String(ms);
  }
}

function readDescriptionText(record: CanonicalRecord): string {
  const facets = isPlainObj(record.facets) ? record.facets : {};
  const core = isPlainObj(facets.core) ? facets.core : null;
  const parts: string[] = [];
  for (const raw of [core?.description, core?.notes, facets.notes]) {
    if (typeof raw === 'string' && raw.trim().length > 0 && !parts.includes(raw.trim())) {
      parts.push(raw.trim());
    }
  }
  return parts.join('\n\n');
}

function formatRecurrenceSummary(record: CanonicalRecord, i18nSvc: I18nContract): string {
  const facets = isPlainObj(record.facets) ? record.facets : null;
  const recFacet = facets && isPlainObj(facets.recurrences) ? facets.recurrences : null;
  const rule = recFacet && isPlainObj(recFacet.rule) ? recFacet.rule : recFacet;
  const frequency = typeof rule?.frequency === 'string' ? rule.frequency : '';
  if (!frequency || !['daily', 'weekly', 'monthly', 'yearly'].includes(frequency)) return '';

  const interval = typeof rule?.interval === 'number' && rule.interval >= 1 ? Math.floor(rule.interval) : 1;
  let freqLabel = i18nSvc.t('brique.recurrences.freq_daily');
  if (frequency === 'weekly') freqLabel = i18nSvc.t('brique.recurrences.freq_weekly');
  else if (frequency === 'monthly') freqLabel = i18nSvc.t('brique.recurrences.freq_monthly');
  else if (frequency === 'yearly') freqLabel = i18nSvc.t('brique.recurrences.freq_yearly');

  const endRule = isPlainObj(rule?.endRule) ? rule.endRule : null;
  let endLabel = i18nSvc.t('brique.recurrences.end_never');
  if (endRule?.kind === 'date' && typeof endRule.untilLocal === 'string') {
    endLabel = i18nSvc.t('brique.recurrences.summary_until', { date: endRule.untilLocal });
  } else if (endRule?.kind === 'count' && typeof endRule.maxOccurrences === 'number') {
    endLabel = i18nSvc.t('brique.recurrences.summary_count', { count: endRule.maxOccurrences });
  } else if (endRule?.kind === 'duration' && typeof endRule.amount === 'number' && typeof endRule.unit === 'string') {
    endLabel = `${endRule.amount} ${endRule.unit}`;
  }
  return i18nSvc.t('brique.recurrences.summary_line', {
    freq: freqLabel,
    interval,
    end: endLabel,
  });
}

function formatCustomValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    return value.map((v) => String(v ?? '').trim()).filter(Boolean).join(', ');
  }
  return '';
}

function appendDetailItem(
  doc: Document,
  grid: HTMLElement,
  fieldKey: string,
  label: string,
  value: string
): void {
  const item = mkEl(doc, 'div', 'cami-list-row-details-item');
  item.setAttribute('data-detail-field', fieldKey);
  item.appendChild(mkEl(doc, 'span', 'cami-list-row-details-label', label));
  item.appendChild(mkEl(doc, 'span', 'cami-list-row-details-value', value));
  grid.appendChild(item);
}

/** Construit le panneau complet `.cami-list-row-details` d'un élément déplié en lecture directe. */
export function buildListRowDetailsElement(params: RenderRowDetailsParams): HTMLElement {
  const { doc, i18nSvc, record, signal } = params;
  const panel = mkEl(doc, 'div', 'cami-list-row-details');
  panel.setAttribute('data-list-row-details', 'true');
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', record.title);
  panel.addEventListener('click', (ev: Event) => ev.stopPropagation(), { signal });

  const desc = readDescriptionText(record);
  if (desc.length > 0) {
    const descBox = mkEl(doc, 'div', 'cami-list-row-details-item cami-list-row-details-desc');
    descBox.setAttribute('data-detail-field', 'description');
    descBox.appendChild(
      mkEl(doc, 'span', 'cami-list-row-details-label', i18nSvc.t('list.details_description'))
    );
    descBox.appendChild(mkEl(doc, 'p', 'cami-list-row-details-value', desc));
    panel.appendChild(descBox);
  }

  const grid = mkEl(doc, 'div', 'cami-list-row-details-grid');

  appendDetailItem(
    doc,
    grid,
    'status',
    i18nSvc.t('list.details_status'),
    resolveStatusLabel(record.statusCode, params.statusLabels, i18nSvc)
  );

  if (hasEnabledModulePrefix(params.enabledModules, 'priorites')) {
    const effPrio = resolveEffectiveListPriority(record, params.nowMs);
    if (effPrio !== null) {
      const customPrioId = readRecordCustomPriorityId(record);
      appendDetailItem(
        doc,
        grid,
        'priority',
        i18nSvc.t('list.details_priority'),
        resolvePriorityLabel(effPrio, customPrioId, params.priorityLabels, i18nSvc)
      );
    }
  }

  if (typeof record.startLocal === 'string' && record.startLocal.trim().length > 0) {
    const tz = record.startTz ? ` (${record.startTz})` : '';
    appendDetailItem(doc, grid, 'start', i18nSvc.t('list.details_start'), `${record.startLocal}${tz}`);
  }
  if (typeof record.endLocal === 'string' && record.endLocal.trim().length > 0) {
    const tz = record.endTz ? ` (${record.endTz})` : '';
    appendDetailItem(doc, grid, 'end', i18nSvc.t('list.details_end'), `${record.endLocal}${tz}`);
  }
  if (typeof record.dueLocal === 'string' && record.dueLocal.trim().length > 0) {
    appendDetailItem(doc, grid, 'due', i18nSvc.t('list.details_due'), record.dueLocal);
  }
  if (record.timeMode && record.timeMode !== 'none') {
    appendDetailItem(
      doc,
      grid,
      'timeMode',
      i18nSvc.t('list.details_time_mode'),
      resolveTimeModeLabel(record.timeMode, i18nSvc)
    );
  }

  if (Array.isArray(record.reminders) && record.reminders.length > 0) {
    const remText = record.reminders
      .map((rem) => {
        if (rem.label && rem.label.trim().length > 0) return rem.label.trim();
        if (rem.kind === 'fixed' && rem.fixedAtLocal) return rem.fixedAtLocal;
        if (typeof rem.value === 'number' && rem.unit) return `-${rem.value} ${rem.unit}`;
        return rem.kind;
      })
      .join(' · ');
    appendDetailItem(doc, grid, 'reminders', i18nSvc.t('list.details_reminders'), remText);
  }

  const facets = isPlainObj(record.facets) ? record.facets : {};
  if (hasEnabledModulePrefix(params.enabledModules, 'durees') && isPlainObj(facets.durees)) {
    const planned = facets.durees.plannedMinutes;
    const actual = facets.durees.actualMinutes;
    const durParts: string[] = [];
    if (typeof planned === 'number' && Number.isFinite(planned)) {
      durParts.push(i18nSvc.t('list.details_duration_planned', { minutes: planned }));
    }
    if (typeof actual === 'number' && Number.isFinite(actual)) {
      durParts.push(i18nSvc.t('list.details_duration_actual', { minutes: actual }));
    }
    if (durParts.length > 0) {
      appendDetailItem(doc, grid, 'durations', i18nSvc.t('list.details_durations'), durParts.join(' · '));
    }
  }

  if (hasEnabledModulePrefix(params.enabledModules, 'categories')) {
    const catIds = readRecordCategoryIds(record);
    if (catIds.length > 0) {
      const catNames = catIds.map((id) => params.categoryLabels?.[id] ?? id).join(', ');
      appendDetailItem(doc, grid, 'categories', i18nSvc.t('list.details_categories'), catNames);
    }
  }

  const occMeta = params.occurrenceMeta ?? null;
  if (hasEnabledModulePrefix(params.enabledModules, 'recurrences')) {
    const recState = resolveRecordRecurrenceState(record);
    const ruleSummary = formatRecurrenceSummary(record, i18nSvc);
    const recParts: string[] = [];
    if (ruleSummary.length > 0) recParts.push(ruleSummary);
    if (occMeta) {
      const originDate = occMeta.occurrenceKey.originDate;
      recParts.push(
        occMeta.isDetachedOccurrence
          ? i18nSvc.t('list.details_occurrence_detached', { date: originDate })
          : i18nSvc.t('list.details_occurrence_date', { date: originDate })
      );
    } else if (recState.isRecurring && recParts.length === 0) {
      recParts.push(
        i18nSvc.t(
          recState.isException ? 'badge.recurrence_exception' : 'badge.recurrence_standard'
        )
      );
    }
    if (recParts.length > 0) {
      appendDetailItem(doc, grid, 'recurrence', i18nSvc.t('list.details_recurrence'), recParts.join(' · '));
    }
  }

  if (record.parentId) {
    const parentRec = params.recordsById.get(record.parentId);
    if (parentRec) {
      appendDetailItem(doc, grid, 'parent', i18nSvc.t('list.details_parent'), parentRec.title);
    }
  }
  if (params.childCount > 0) {
    appendDetailItem(
      doc,
      grid,
      'children',
      i18nSvc.t('brique.wbs.label'),
      i18nSvc.t('list.details_children_count', { count: params.childCount })
    );
  }

  const customFacet = isPlainObj(facets.custom) ? facets.custom : null;
  if (customFacet) {
    const renderedCustomKeys = new Set<string>();
    for (const field of params.customFields) {
      const formatted = formatCustomValue(customFacet[field.fieldId]);
      if (formatted.length === 0) continue;
      renderedCustomKeys.add(field.fieldId);
      const fieldLabel =
        (typeof field.customLabel === 'string' && field.customLabel.trim().length > 0
          ? field.customLabel.trim()
          : field.labelKey
            ? i18nSvc.t(field.labelKey)
            : field.fieldId);
      appendDetailItem(doc, grid, `custom:${field.fieldId}`, fieldLabel, formatted);
    }
    for (const [key, rawVal] of Object.entries(customFacet)) {
      if (renderedCustomKeys.has(key)) continue;
      const formatted = formatCustomValue(rawVal);
      if (formatted.length === 0) continue;
      appendDetailItem(doc, grid, `custom:${key}`, key, formatted);
    }
  }

  const locale = i18nSvc.getLocale();
  const tsParts: string[] = [];
  if (typeof record.createdAtMs === 'number' && Number.isFinite(record.createdAtMs)) {
    tsParts.push(i18nSvc.t('list.details_created_at', { date: formatDateTime(record.createdAtMs, locale) }));
  }
  if (typeof record.updatedAtMs === 'number' && Number.isFinite(record.updatedAtMs)) {
    tsParts.push(i18nSvc.t('list.details_updated_at', { date: formatDateTime(record.updatedAtMs, locale) }));
  }
  if (tsParts.length > 0) {
    appendDetailItem(doc, grid, 'timestamps', i18nSvc.t('list.details_timestamps'), tsParts.join(' · '));
  }

  panel.appendChild(grid);

  if (
    !params.readOnly &&
    !params.includeTrashed &&
    occMeta &&
    !occMeta.isDetachedOccurrence &&
    (params.onCompleteOccurrence || params.onDetachOccurrence)
  ) {
    const actionsBar = mkEl(doc, 'div', 'cami-list-row-details-actions cami-no-print');
    if (params.onCompleteOccurrence) {
      const completeBtn = createButton({
        label: i18nSvc.t('brique.recurrences.complete_occ_btn'),
        variant: 'primary',
        labelMode: 'text_only',
        doc,
        onClick: () => {
          params.onCompleteOccurrence?.(occMeta.seriesRecordId, occMeta.occurrenceKey);
        },
      });
      completeBtn.element.setAttribute('data-action', 'complete-occurrence');
      completeBtn.element.addEventListener('click', (ev: Event) => ev.stopPropagation(), { signal });
      params.trackButton(completeBtn, actionsBar);
    }
    if (params.onDetachOccurrence) {
      const detachBtn = createButton({
        label: i18nSvc.t('brique.recurrences.detach_occ_btn'),
        variant: 'neutral',
        labelMode: 'text_only',
        doc,
        onClick: () => {
          params.onDetachOccurrence?.(occMeta.seriesRecordId, occMeta.occurrenceKey);
        },
      });
      detachBtn.element.setAttribute('data-action', 'detach-occurrence');
      detachBtn.element.addEventListener('click', (ev: Event) => ev.stopPropagation(), { signal });
      params.trackButton(detachBtn, actionsBar);
    }
    panel.appendChild(actionsBar);
  }

  const rawDescForEntities = isPlainObj(facets.core) && typeof facets.core.description === 'string'
    ? facets.core.description
    : '';
  const rawNotesForEntities = isPlainObj(facets.core) && typeof facets.core.notes === 'string'
    ? facets.core.notes
    : '';
  const scanSource = `${record.title}\n${rawDescForEntities}\n${rawNotesForEntities}`.trim();
  const isVaultScoped = typeof record.vaultScope === 'string' && record.vaultScope.trim().length > 0;
  if (!isVaultScoped && scanSource.length > 0) {
    const entitiesHost = mkEl(doc, 'div', 'cami-list-row-details-entities cami-no-print');
    entitiesHost.setAttribute('data-list-row-entities', 'true');
    entitiesHost.hidden = true;
    panel.appendChild(entitiesHost);
    void import('../../compute/interactiveEntitiesDetector.ts')
      .then(({ detectInteractiveEntities, validateSafeActionUri }) => {
        if (signal.aborted) return;
        const safeEntities = detectInteractiveEntities(scanSource, {
          isVaultScoped: false,
          enabled: true,
          locale: i18nSvc.getLocale(),
        })
          .map((e) => ({
            entity: e,
            safeHref: validateSafeActionUri(e.actionUri, { isVaultScoped: false }),
          }))
          .filter((item): item is { entity: typeof item.entity; safeHref: string } => item.safeHref !== null);
        if (safeEntities.length === 0) return;
        entitiesHost.replaceChildren();
        entitiesHost.appendChild(
          mkEl(doc, 'span', 'cami-list-row-details-label', i18nSvc.t('list.details_entities'))
        );
        const chipList = mkEl(doc, 'div', 'cami-list-row-details-entity-chips');
        const seenHref = new Set<string>();
        for (const { entity: ent, safeHref } of safeEntities) {
          if (seenHref.has(safeHref)) continue;
          seenHref.add(safeHref);
          const link = mkEl(doc, 'a', 'cami-entity-chip cami-list-entity-link', ent.raw) as HTMLAnchorElement;
          link.href = safeHref;
          link.setAttribute('href', safeHref);
          link.setAttribute('data-entity-kind', ent.kind);
          if (safeHref.startsWith('http://') || safeHref.startsWith('https://')) {
            link.target = '_blank';
            link.setAttribute('target', '_blank');
            link.rel = 'noopener noreferrer';
            link.setAttribute('rel', 'noopener noreferrer');
          }
          link.addEventListener('click', (ev: Event) => ev.stopPropagation(), { signal });
          chipList.appendChild(link);
        }
        entitiesHost.appendChild(chipList);
        entitiesHost.hidden = false;
      })
      .catch(() => {
        /* ignore lazy entity detector abort */
      });
  }

  if (!params.readOnly && !params.includeTrashed) {
    panel.appendChild(
      mkEl(doc, 'p', 'cami-list-row-details-hint cami-no-print', i18nSvc.t('list.details_edit_hint'))
    );
  }

  return panel;
}
