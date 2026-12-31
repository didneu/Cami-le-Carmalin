/**
 * @file src/views/list/listViewRowRenderer.ts
 * @description Sous-module frère de rendu DOM de la Vue Liste autonome (`src/views/list/`) :
 *   rendu des 5 états vides `G.3`, lignes WBS avec indentation, case « Terminé » dédiée isolée,
 *   marquage actif fiable (`Arbitrage n°25`), dépliage complet inline sous le titre, double-clic
 *   édition PC, drag-and-drop sans poignée visible, clavier `Alt+ArrowUp`/`Alt+ArrowDown`,
 *   badges Zéro Trace, champs dates libres et actions Corbeille.
 */

import type { PriorityCode, RecurrenceIdempotencyKey, UUIDv7 } from '../../contracts/core.ts';
import type { FieldDefinition } from '../../contracts/extensibility.ts';
import type { ProjectedListOccurrenceMeta } from '../../contracts/plugins.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import type { RecurrenceAnchorKey } from '../../contracts/workerQueries.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { formatRecordRecurrenceHumanSummary } from '../../i18n/recurrenceSummary.ts';
import { createRecurrenceIconSvg } from '../../theme/icons.ts';
import {
  createBadge,
  createPriorityBadge,
  createStatusBadge,
  type BadgeController,
} from '../../ui-kit/badge.ts';
import { createButton, type ButtonController } from '../../ui-kit/button.ts';
import { mkEl } from '../../ui-kit/domUtils.ts';
import {
  createPrimaryDateCellElement,
  isCustomDateFieldPrimary,
  resolveListPrimaryDateField,
  resolveListRowPrimaryDateInfo,
  resolveSecondaryStandardDate,
} from './listViewPrimaryDateHelpers.ts';
import { buildListRowDetailsElement } from './listViewRowDetails.ts';
import {
  buildVisibleWbsRows,
  getDirectSiblings,
  hasEnabledModulePrefix,
  readRecordCategoryIds,
  readRecordCustomPriorityId,
  resolveRecordRecurrenceState,
} from './listViewWbsHelpers.ts';

/** Dépendances injectées par `createListViewController` pour rendre les lignes WBS. */
export interface RenderRowsParams {
  readonly doc: Document;
  readonly i18nSvc: I18nContract;
  readonly host: HTMLElement;
  readonly records: readonly CanonicalRecord[];
  readonly expandedIds: ReadonlySet<string>;
  readonly expandedDetailIds: ReadonlySet<string>;
  readonly selectedIds: ReadonlySet<string>;
  readonly activeRecordId: string | null;
  readonly readOnly: boolean;
  readonly includeTrashed: boolean;
  readonly dndNestingEnabled?: boolean;
  readonly enabledModules: readonly string[];
  readonly visibleFieldIds: readonly string[];
  readonly customFields: readonly FieldDefinition[];
  readonly categoryLabels?: Readonly<Record<string, string>>;
  readonly statusLabels?: Readonly<Record<string, string>>;
  readonly priorityLabels?: Readonly<Record<string, string>>;
  readonly projectedOccurrences?: Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  readonly searchDirectMatchIds?: ReadonlySet<string>;
  readonly searchAncestorIds?: ReadonlySet<string>;
  readonly carnetPrimaryDateField?: RecurrenceAnchorKey;
  readonly nowMs?: number;
  readonly signal: AbortSignal;
  readonly trackBadge: (ctrl: BadgeController, parent: HTMLElement) => void;
  readonly trackButton: (ctrl: ButtonController, parent: HTMLElement) => void;
  readonly onReorder: (movingId: string, targetIndex: number) => void;
  readonly onToggleSelect: (recordId: UUIDv7, checked: boolean) => void;
  readonly onToggleExpand: (recordId: UUIDv7) => void;
  readonly onToggleRowActivation: (recordId: UUIDv7) => void;
  readonly onToggleDone?: (recordId: UUIDv7, done: boolean) => void;
  readonly onCompleteOccurrence?: (seriesRecordId: UUIDv7, occKey: RecurrenceIdempotencyKey) => void;
  readonly onDetachOccurrence?: (seriesRecordId: UUIDv7, occKey: RecurrenceIdempotencyKey) => void;
  readonly onOpenRecord?: (recordId: UUIDv7, occurrenceKey?: RecurrenceIdempotencyKey | null) => void;
  readonly onRestoreRecord?: (recordId: UUIDv7) => void;
  readonly onPurgeRecord?: (recordId: UUIDv7) => void;
}

function readCustomDateValue(record: CanonicalRecord, field: FieldDefinition): string {
  const facets = record.facets && typeof record.facets === 'object' ? record.facets : {};
  const custom =
    facets.custom && typeof facets.custom === 'object' && !Array.isArray(facets.custom)
      ? (facets.custom as Record<string, unknown>)
      : {};
  const raw = custom[field.fieldId];
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : '';
}

function isFreeDateField(field: FieldDefinition, visibleFieldIds: readonly string[]): boolean {
  if (field.type !== 'date' && field.type !== 'datetime') return false;
  if (visibleFieldIds.length === 0) return Boolean(field.showInList);
  return visibleFieldIds.includes(field.fieldId);
}

function attachKeyboardReorderAndDraggable(
  li: HTMLElement,
  rec: CanonicalRecord,
  params: RenderRowsParams
): void {
  const { records, signal, onReorder } = params;
  li.setAttribute('draggable', 'true');

  li.addEventListener(
    'keydown',
    (ev: Event) => {
      const keyEv = ev as KeyboardEvent;
      if (!keyEv.altKey) return;
      if (keyEv.key !== 'ArrowUp' && keyEv.key !== 'ArrowDown') return;
      keyEv.preventDefault();
      const siblings = getDirectSiblings(records, rec.id);
      const currentIdx = siblings.findIndex((s) => s.id === rec.id);
      const targetIdx = keyEv.key === 'ArrowUp' ? currentIdx - 1 : currentIdx + 1;
      onReorder(rec.id, targetIdx);
    },
    { signal }
  );
}

function hasSelectedTextInElement(doc: Document, container: HTMLElement): boolean {
  try {
    const sel = doc.defaultView?.getSelection?.();
    if (!sel || sel.isCollapsed) return false;
    if (sel.toString().trim().length === 0) return false;
    const anchor = sel.anchorNode;
    const focus = sel.focusNode;
    if (!anchor && !focus) return false;
    return Boolean(
      (anchor && container.contains(anchor)) ||
      (focus && container.contains(focus))
    );
  } catch {
    return false;
  }
}

/** Rend la liste arborescente WBS dans `params.host`. */
export function renderListRows(params: RenderRowsParams): void {
  const { doc, i18nSvc, host, records, expandedIds, expandedDetailIds, selectedIds, signal } = params;
  const showPriority = hasEnabledModulePrefix(params.enabledModules, 'priorites');
  const showCategories = hasEnabledModulePrefix(params.enabledModules, 'categories');
  const showRecurrences = hasEnabledModulePrefix(params.enabledModules, 'recurrences');
  const nowMs = params.nowMs ?? Date.now();
  const primaryDateField = resolveListPrimaryDateField(params.carnetPrimaryDateField);
  const customDateFields = params.customFields.filter(
    (f) => isFreeDateField(f, params.visibleFieldIds) && !isCustomDateFieldPrimary(f.fieldId, primaryDateField)
  );
  const visibleRows = buildVisibleWbsRows(records, expandedIds, params.projectedOccurrences);
  const recordsById = new Map<string, CanonicalRecord>();
  for (const r of records) recordsById.set(r.id, r);

  const listEl = mkEl(doc, 'ul', 'cami-list-rows');
  listEl.setAttribute('role', 'list');
  if (params.dndNestingEnabled) listEl.setAttribute('data-dnd-nesting', 'true');

  for (const row of visibleRows) {
    const rec = row.record;
    const occMeta = params.projectedOccurrences?.[rec.id] ?? null;
    const isVirtual = Boolean(occMeta?.isVirtualOccurrence);
    const isCompleted = rec.statusCode === 'termine';
    const isActive = params.activeRecordId === rec.id;
    const isDetailsExpanded = expandedDetailIds.has(rec.id);

    const primaryInfo = resolveListRowPrimaryDateInfo({
      record: rec,
      primaryDateField,
      nowMs,
      isVirtual,
      i18nSvc,
    });

    const li = mkEl(doc, 'li', 'cami-list-row');
    li.setAttribute('data-record-id', rec.id);
    li.setAttribute('data-list-record-id', rec.id);
    li.setAttribute('data-parent-id', rec.parentId ?? '');
    li.setAttribute('data-primary-date', primaryInfo.rawIso ?? '');
    li.setAttribute('data-depth', String(row.depth));
    li.setAttribute('data-status-code', rec.statusCode);
    li.setAttribute('data-row-tone', primaryInfo.tone);
    li.setAttribute('tabindex', '0');
    li.style?.setProperty('--cami-list-depth', String(row.depth));
    if (selectedIds.has(rec.id)) li.classList.add('cami-list-row--selected');
    if (isCompleted) li.classList.add('cami-list-row--completed');
    if (isActive) {
      li.setAttribute('data-active-element', 'true');
      li.setAttribute('aria-current', 'true');
    }
    if (row.isOrphanParent) li.setAttribute('data-orphan-parent', 'true');
    if (params.searchDirectMatchIds?.has(rec.id)) {
      li.setAttribute('data-search-match', 'direct');
    } else if (params.searchAncestorIds?.has(rec.id)) {
      li.setAttribute('data-search-match', 'ancestor');
    }
    if (occMeta) {
      const ser =
        occMeta.occurrenceKey.serialized ??
        `${occMeta.occurrenceKey.seriesId}|${occMeta.occurrenceKey.originDate}|${occMeta.occurrenceKey.occIdx}`;
      li.setAttribute('data-occurrence-key', ser);
      li.setAttribute('data-series-record-id', occMeta.seriesRecordId);
      if (occMeta.isVirtualOccurrence) {
        li.classList.add('cami-list-row--virtual-occurrence');
        li.setAttribute('data-virtual-occurrence', 'true');
      }
    }

    li.addEventListener(
      'click',
      () => {
        if (hasSelectedTextInElement(doc, li)) return;
        params.onToggleRowActivation(rec.id);
      },
      { signal }
    );

    if (!params.readOnly && !params.includeTrashed) {
      attachKeyboardReorderAndDraggable(li, rec, params);
    }

    const mainCell = mkEl(doc, 'div', 'cami-list-row-main');
    mainCell.appendChild(createPrimaryDateCellElement(doc, primaryInfo));

    if (row.hasChildren) {
      const chevron = mkEl(doc, 'button', 'cami-list-expand cami-no-print') as HTMLButtonElement;
      chevron.type = 'button';
      chevron.setAttribute('type', 'button');
      chevron.setAttribute('data-list-expand', 'true');
      chevron.setAttribute('aria-expanded', row.isExpanded ? 'true' : 'false');
      chevron.setAttribute(
        'aria-label',
        i18nSvc.t(row.isExpanded ? 'action.collapse' : 'action.expand')
      );
      chevron.textContent = row.isExpanded ? '▾' : '▸';
      chevron.addEventListener(
        'click',
        (ev: Event) => {
          ev.stopPropagation();
          params.onToggleExpand(rec.id);
        },
        { signal }
      );
      mainCell.appendChild(chevron);
    }

    if (!params.readOnly && !params.includeTrashed && !isVirtual) {
      const doneSlot = mkEl(doc, 'span', 'cami-list-done-slot cami-no-print');
      doneSlot.addEventListener('click', (ev: Event) => ev.stopPropagation(), { signal });
      doneSlot.addEventListener(
        'dragstart',
        (ev: Event) => {
          ev.preventDefault();
          ev.stopPropagation();
        },
        { signal }
      );
      const doneCheckbox = mkEl(
        doc,
        'input',
        'cami-list-done-checkbox cami-no-print'
      ) as HTMLInputElement;
      doneCheckbox.type = 'checkbox';
      doneCheckbox.draggable = false;
      doneCheckbox.setAttribute('type', 'checkbox');
      doneCheckbox.setAttribute('draggable', 'false');
      doneCheckbox.checked = isCompleted;
      doneCheckbox.setAttribute('data-list-toggle-done', 'true');
      const doneAria = i18nSvc.t(
        isCompleted ? 'list.reopen_checkbox_aria' : 'list.done_checkbox_aria',
        { title: rec.title }
      );
      doneCheckbox.setAttribute('aria-label', doneAria);
      doneCheckbox.setAttribute('title', doneAria);
      doneCheckbox.addEventListener('click', (ev: Event) => ev.stopPropagation(), { signal });
      doneCheckbox.addEventListener(
        'change',
        (ev: Event) => {
          ev.stopPropagation();
          params.onToggleDone?.(rec.id, doneCheckbox.checked);
        },
        { signal }
      );
      doneSlot.appendChild(doneCheckbox);
      mainCell.appendChild(doneSlot);
    }

    const titleBtn = mkEl(
      doc,
      'span',
      'cami-list-title-btn cami-card-trigger',
      rec.title
    ) as HTMLElement;
    titleBtn.setAttribute('role', 'button');
    titleBtn.setAttribute('tabindex', '0');
    titleBtn.setAttribute('data-list-title', 'true');
    titleBtn.setAttribute('aria-expanded', isDetailsExpanded ? 'true' : 'false');
    titleBtn.addEventListener(
      'click',
      (ev: Event) => {
        ev.stopPropagation();
        if (hasSelectedTextInElement(doc, titleBtn)) return;
        params.onToggleRowActivation(rec.id);
      },
      { signal }
    );
    titleBtn.addEventListener(
      'dblclick',
      (ev: Event) => {
        ev.stopPropagation();
        if (isVirtual && occMeta) {
          params.onOpenRecord?.(occMeta.seriesRecordId, null);
        } else {
          params.onOpenRecord?.(rec.id, occMeta?.occurrenceKey ?? null);
        }
      },
      { signal }
    );
    titleBtn.addEventListener(
      'keydown',
      (ev: Event) => {
        const ke = ev as KeyboardEvent;
        if (ke.key === 'Enter' || ke.key === ' ' || ke.key === 'Spacebar') {
          ke.preventDefault();
          ev.stopPropagation();
          params.onToggleRowActivation(rec.id);
        }
      },
      { signal }
    );
    mainCell.appendChild(titleBtn);

    if (showRecurrences) {
      const recState = resolveRecordRecurrenceState(rec);
      if (recState.isRecurring || recState.isException || occMeta) {
        const isException = recState.isException || Boolean(occMeta?.isDetachedOccurrence);
        const stateLabel = i18nSvc.t(
          isException ? 'badge.recurrence_exception' : 'badge.recurrence_standard'
        );
        const humanSummary = formatRecordRecurrenceHumanSummary(
          rec,
          i18nSvc,
          undefined,
          primaryDateField
        );
        const tip = recState.isRecurring && humanSummary.length > 0
          ? `${stateLabel} — ${humanSummary}`
          : stateLabel;
        mainCell.appendChild(
          createRecurrenceIconSvg(isException, { title: tip, ariaLabel: tip, doc })
        );
      }
    }
    li.appendChild(mainCell);

    const metaCell = mkEl(doc, 'div', 'cami-list-row-meta');
    params.trackBadge(
      createStatusBadge(rec.statusCode, {
        customLabel: params.statusLabels?.[rec.statusCode] ?? null,
        doc,
      }),
      metaCell
    );

    if (showPriority) {
      const effectivePrio: PriorityCode | null = primaryInfo.effectivePriority;
      if (effectivePrio !== null) {
        const customPrioId = readRecordCustomPriorityId(rec);
        const customLabel =
          (customPrioId && effectivePrio !== 'critique' ? params.priorityLabels?.[customPrioId] : null) ??
          params.priorityLabels?.[effectivePrio] ??
          null;
        params.trackBadge(
          createPriorityBadge(effectivePrio, {
            customLabel,
            doc,
          }),
          metaCell
        );
      }
    }

    const secondaryDate = resolveSecondaryStandardDate(rec, primaryDateField);
    if (secondaryDate.length > 0) {
      const dueEl = mkEl(doc, 'span', 'cami-list-due', secondaryDate);
      dueEl.setAttribute('data-list-due', 'true');
      metaCell.appendChild(dueEl);
    }

    if (showCategories) {
      for (const catId of readRecordCategoryIds(rec)) {
        const label = params.categoryLabels?.[catId] ?? catId;
        const catBadge = createBadge({
          kind: 'state',
          label,
          className: 'cami-list-cat-pill',
          doc,
        });
        catBadge.element.setAttribute('data-list-category', catId);
        params.trackBadge(catBadge, metaCell);
      }
    }

    for (const dateField of customDateFields) {
      const val = readCustomDateValue(rec, dateField);
      if (val.length === 0) continue;
      const fieldEl = mkEl(doc, 'span', 'cami-list-custom-date', val);
      fieldEl.setAttribute('data-list-custom-date', dateField.fieldId);
      metaCell.appendChild(fieldEl);
    }

    if (params.includeTrashed && !params.readOnly) {
      const trashActions = mkEl(doc, 'div', 'cami-list-trash-actions cami-no-print');
      trashActions.addEventListener('click', (ev: Event) => ev.stopPropagation(), { signal });

      const restoreBtn = createButton({
        label: i18nSvc.t('action.restore'),
        variant: 'neutral',
        labelMode: 'text_only',
        doc,
        onClick: () => params.onRestoreRecord?.(rec.id),
      });
      restoreBtn.element.setAttribute('data-list-restore', rec.id);
      params.trackButton(restoreBtn, trashActions);

      const purgeBtn = createButton({
        label: i18nSvc.t('action.delete_permanently'),
        trashIcon: true,
        variant: 'danger',
        labelMode: 'icon_text',
        doc,
        onClick: () => params.onPurgeRecord?.(rec.id),
      });
      purgeBtn.element.setAttribute('data-list-purge', rec.id);
      params.trackButton(purgeBtn, trashActions);
      metaCell.appendChild(trashActions);
    }

    if (!params.readOnly && !isVirtual) {
      const isSelected = selectedIds.has(rec.id);
      const getSelectAria = (checked: boolean): string =>
        i18nSvc.t(checked ? 'listView.deselect_row_aria' : 'listView.select_row_aria', {
          title: rec.title,
        });
      const checkbox = mkEl(doc, 'input', 'cami-list-select cami-no-print') as HTMLInputElement;
      checkbox.type = 'checkbox';
      checkbox.draggable = false;
      checkbox.setAttribute('type', 'checkbox');
      checkbox.setAttribute('draggable', 'false');
      checkbox.checked = isSelected;
      checkbox.setAttribute('data-list-select', 'true');
      const selectAria = getSelectAria(isSelected);
      checkbox.setAttribute('aria-label', selectAria);
      checkbox.setAttribute('title', selectAria);
      checkbox.addEventListener('click', (ev: Event) => ev.stopPropagation(), { signal });
      checkbox.addEventListener(
        'dragstart',
        (ev: Event) => {
          ev.preventDefault();
          ev.stopPropagation();
        },
        { signal }
      );
      checkbox.addEventListener(
        'change',
        (ev: Event) => {
          ev.stopPropagation();
          const nextAria = getSelectAria(checkbox.checked);
          checkbox.setAttribute('aria-label', nextAria);
          checkbox.setAttribute('title', nextAria);
          params.onToggleSelect(rec.id, checkbox.checked);
        },
        { signal }
      );
      metaCell.appendChild(checkbox);
    }

    li.appendChild(metaCell);

    if (isDetailsExpanded) {
      li.appendChild(
        buildListRowDetailsElement({
          doc,
          i18nSvc,
          record: rec,
          recordsById,
          childCount: row.childCount,
          enabledModules: params.enabledModules,
          customFields: params.customFields,
          categoryLabels: params.categoryLabels,
          statusLabels: params.statusLabels,
          priorityLabels: params.priorityLabels,
          occurrenceMeta: occMeta,
          primaryDateField,
          readOnly: params.readOnly,
          includeTrashed: params.includeTrashed,
          nowMs,
          signal,
          trackButton: params.trackButton,
          onOpenRecord: params.onOpenRecord,
        })
      );
    }

    listEl.appendChild(li);
  }

  host.appendChild(listEl);
}
