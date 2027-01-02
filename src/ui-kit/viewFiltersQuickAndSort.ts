/**
 * @file src/ui-kit/viewFiltersQuickAndSort.ts
 * @description Sections DOM modulaires du panneau « Affichage & Filtres » (`Q13` / `C3-15`) :
 *   filtres rapides V1 (*En retard*, *Aujourd'hui*, *Cette semaine*, *Ce mois*, *Doublons*,
 *   *Avec médias*, *Unités de périodicité*), section *Durées*, et éditeur de tri multi-critères empilé.
 */

import type { CarnetToneId, RecurrenceFrequency } from '../contracts/core.ts';
import type { BriqueFilterDescriptor, BriqueSortDescriptor } from '../contracts/plugins.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { mkEl } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';
import {
  normalizeSortCriteriaList,
  type SearchQueryValidationResult,
  type ViewFiltersCategoryGroup,
  type ViewFiltersCategoryOption,
  type ViewFiltersCustomOption,
  type ViewFiltersDateFieldOption,
  type ViewFiltersState,
  type ViewQuickDateFilter,
  type ViewSearchMode,
  type ViewSortBy,
  type ViewSortCriterion,
  type ViewSortDir,
} from './viewFiltersTypes.ts';

export interface FiltersSectionBuildCtx {
  readonly doc: Document;
  readonly t: I18nContract;
  readonly enabledModules: readonly string[];
  readonly categoryGroups?: readonly ViewFiltersCategoryGroup[];
  readonly customStatuses?: readonly ViewFiltersCustomOption[];
  readonly customPriorities?: readonly ViewFiltersCustomOption[];
  readonly dateFieldOptions?: readonly ViewFiltersDateFieldOption[];
  readonly briqueFilterDescriptors?: readonly BriqueFilterDescriptor[];
  readonly briqueSortDescriptors?: readonly BriqueSortDescriptor[];
  readonly getState: () => ViewFiltersState;
  readonly emitFilters: (next: ViewFiltersState) => void;
  readonly panelFields: FieldController[];
  readonly panelCleanups: Array<() => void>;
  readonly validateSearchQuery?: (
    query: string,
    mode: ViewSearchMode
  ) => SearchQueryValidationResult;
}

export interface SortFieldOptionItem {
  readonly value: ViewSortBy;
  readonly label: string;
  readonly defaultDir?: ViewSortDir;
  readonly facetKey?: string;
}

export function createFiltersSection(
  doc: Document,
  parent: HTMLElement,
  key: string,
  title: string
): HTMLElement {
  const sec = mkEl(doc, 'section', 'cami-filters-section');
  sec.setAttribute('data-filters-section', key);
  sec.appendChild(mkEl(doc, 'h3', 'cami-filters-section-title', title));
  parent.appendChild(sec);
  return sec;
}

export function buildToggleChipGroup<T extends string>(
  ctx: FiltersSectionBuildCtx,
  sec: HTMLElement,
  items: readonly { id: T; label: string; toneId?: CarnetToneId }[],
  selected: readonly T[],
  attrName: string,
  onToggle: (nextSelected: T[]) => void
): void {
  const pills = mkEl(ctx.doc, 'div', 'cami-filters-pills');
  const selectedSet = new Set<T>(selected);
  for (const item of items) {
    const chip = mkEl(ctx.doc, 'button', 'cami-filters-pill', item.label) as HTMLButtonElement;
    chip.type = 'button';
    chip.setAttribute(attrName, item.id);
    if (item.toneId) chip.setAttribute('data-carnet-tone', item.toneId);
    chip.setAttribute('aria-pressed', selectedSet.has(item.id) ? 'true' : 'false');
    const onClick = (): void => {
      if (selectedSet.has(item.id)) selectedSet.delete(item.id);
      else selectedSet.add(item.id);
      chip.setAttribute('aria-pressed', selectedSet.has(item.id) ? 'true' : 'false');
      onToggle(Array.from(selectedSet));
    };
    chip.addEventListener('click', onClick);
    ctx.panelCleanups.push(() => chip.removeEventListener('click', onClick));
    pills.appendChild(chip);
  }
  sec.appendChild(pills);
}

const QUICK_DATE_CHOICES: ReadonlyArray<{
  readonly id: 'all' | ViewQuickDateFilter;
  readonly labelKey: string;
}> = [
  { id: 'all', labelKey: 'filters.quick_all' },
  { id: 'overdue', labelKey: 'filters.quick_overdue' },
  { id: 'today', labelKey: 'filters.quick_today' },
  { id: 'this_week', labelKey: 'filters.quick_this_week' },
  { id: 'this_month', labelKey: 'filters.quick_this_month' },
];

const DEFAULT_RECURRENCE_UNITS: readonly RecurrenceFrequency[] = [
  'daily',
  'weekly',
  'monthly',
  'yearly',
];

/** Section « Filtres rapides » V1 (`overdue`, `today`, `this_week`, `this_month`, doublons, médias, périodicité). */
export function buildQuickFiltersSection(
  ctx: FiltersSectionBuildCtx,
  body: HTMLElement,
  hasRecurrences: boolean,
  recurrenceUnitsDesc?: BriqueFilterDescriptor
): void {
  const sec = createFiltersSection(ctx.doc, body, 'quick', ctx.t.t('filters.section_quick'));
  const datePills = mkEl(ctx.doc, 'div', 'cami-filters-pills');
  const quickDateBtns: Array<{ readonly id: 'all' | ViewQuickDateFilter; readonly el: HTMLButtonElement }> = [];

  const syncQuickDatePressed = (active: ViewQuickDateFilter | null | undefined): void => {
    for (const item of quickDateBtns) {
      const pressed = item.id === 'all' ? !active : active === item.id;
      item.el.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    }
  };

  for (const choice of QUICK_DATE_CHOICES) {
    const btn = mkEl(ctx.doc, 'button', 'cami-filters-pill', ctx.t.t(choice.labelKey)) as HTMLButtonElement;
    btn.type = 'button';
    btn.setAttribute('data-filter-quick-date', choice.id);
    quickDateBtns.push({ id: choice.id, el: btn });
    const onClick = (): void => {
      const cur = ctx.getState();
      const next: ViewQuickDateFilter | null =
        choice.id === 'all' ? null : (cur.quickDateFilter === choice.id ? null : choice.id);
      syncQuickDatePressed(next);
      ctx.emitFilters({ ...cur, quickDateFilter: next });
    };
    btn.addEventListener('click', onClick);
    ctx.panelCleanups.push(() => btn.removeEventListener('click', onClick));
    datePills.appendChild(btn);
  }
  syncQuickDatePressed(ctx.getState().quickDateFilter);
  sec.appendChild(datePills);

  const extraPills = mkEl(ctx.doc, 'div', 'cami-filters-pills');
  const addBoolQuickChip = (
    key: 'onlyDuplicates' | 'hasMedia',
    labelKey: string
  ): void => {
    const btn = mkEl(ctx.doc, 'button', 'cami-filters-pill', ctx.t.t(labelKey)) as HTMLButtonElement;
    btn.type = 'button';
    btn.setAttribute('data-filter-quick-toggle', key);
    btn.setAttribute('aria-pressed', ctx.getState()[key] ? 'true' : 'false');
    const onClick = (): void => {
      const cur = ctx.getState();
      const nextVal = !Boolean(cur[key]);
      btn.setAttribute('aria-pressed', nextVal ? 'true' : 'false');
      ctx.emitFilters({ ...cur, [key]: nextVal });
    };
    btn.addEventListener('click', onClick);
    ctx.panelCleanups.push(() => btn.removeEventListener('click', onClick));
    extraPills.appendChild(btn);
  };
  addBoolQuickChip('onlyDuplicates', 'filters.quick_duplicates');
  addBoolQuickChip('hasMedia', 'filters.quick_has_media');
  sec.appendChild(extraPills);

  if (hasRecurrences) {
    const subLabel = mkEl(
      ctx.doc,
      'p',
      'cami-filters-sublabel',
      ctx.t.t(recurrenceUnitsDesc?.labelKey ?? 'filters.quick_recurrence_units')
    );
    sec.appendChild(subLabel);
    const unitItems = (recurrenceUnitsDesc?.options && recurrenceUnitsDesc.options.length > 0)
      ? recurrenceUnitsDesc.options.map((opt) => ({
          id: opt.value as RecurrenceFrequency,
          label: opt.label ?? (opt.labelKey ? ctx.t.t(opt.labelKey) : opt.value),
        }))
      : DEFAULT_RECURRENCE_UNITS.map((unit) => ({
          id: unit,
          label: ctx.t.t(`brique.recurrences.freq_${unit}`),
        }));
    buildToggleChipGroup(
      ctx,
      sec,
      unitItems,
      ctx.getState().recurrenceUnits ?? [],
      'data-filter-recurrence-unit',
      (nextUnits) => ctx.emitFilters({ ...ctx.getState(), recurrenceUnits: nextUnits })
    );
  }
}

/** Section informative déclarée par la brique `durees` (`C3-15`). */
export function buildDureesFilterSection(
  ctx: FiltersSectionBuildCtx,
  body: HTMLElement,
  desc?: BriqueFilterDescriptor
): void {
  const sec = createFiltersSection(
    ctx.doc,
    body,
    'durees',
    ctx.t.t(desc?.labelKey ?? 'filters.section_durees')
  );
  sec.appendChild(mkEl(ctx.doc, 'p', 'cami-editor-empty-hint', ctx.t.t('filters.durees_hint')));
}

function formatCriterionOptionValue(field: ViewSortBy, facetKey?: string): string {
  return facetKey ? `${field}::${facetKey}` : field;
}

function parseCriterionOptionValue(
  raw: string,
  options: readonly SortFieldOptionItem[]
): { readonly field: ViewSortBy; readonly facetKey?: string } {
  const sep = raw.indexOf('::');
  if (sep > 0) {
    return { field: raw.slice(0, sep) as ViewSortBy, facetKey: raw.slice(sep + 2) };
  }
  const match = options.find((o) => formatCriterionOptionValue(o.value, o.facetKey) === raw);
  return { field: (match?.value ?? raw) as ViewSortBy, facetKey: match?.facetKey };
}

/** Éditeur de tri multi-critères empilé synchronisé avec `sortBy`/`sortDir`. */
export function buildStackedSortSection(
  ctx: FiltersSectionBuildCtx,
  body: HTMLElement,
  sortOptions: readonly SortFieldOptionItem[]
): void {
  const initial = ctx.getState();
  const sortSec = createFiltersSection(ctx.doc, body, 'sort', ctx.t.t('filters.section_sort'));
  const sortGrid = mkEl(ctx.doc, 'div', 'cami-filters-grid');
  const selectOptions = sortOptions.map((o) => ({
    value: formatCriterionOptionValue(o.value, o.facetKey),
    label: o.label,
  }));

  let rowCleanups: Array<() => void> = [];
  ctx.panelCleanups.push(() => {
    for (const fn of rowCleanups) fn();
    rowCleanups = [];
  });

  const getCurrentCriteria = (): ViewSortCriterion[] => {
    const st = ctx.getState();
    return normalizeSortCriteriaList(st.sortCriteria, st.sortBy, st.sortDir);
  };

  const applyCriteria = (nextRaw: readonly ViewSortCriterion[], rebuildRows = true): void => {
    const st = ctx.getState();
    const normalized = normalizeSortCriteriaList(nextRaw, st.sortBy, st.sortDir);
    const primary = normalized[0];
    sortByField.control.value = formatCriterionOptionValue(primary.field, primary.facetKey);
    sortDirField.control.value = primary.dir;
    ctx.emitFilters({
      ...st,
      sortBy: primary.field,
      sortDir: primary.dir,
      sortCriteria: normalized,
    });
    if (rebuildRows) renderStackedRows();
  };

  const initCriteria = getCurrentCriteria();
  const sortByField = createField({
    name: 'filters_sort_by',
    label: ctx.t.t('filters.sort_by_label'),
    control: 'select',
    value: formatCriterionOptionValue(initCriteria[0].field, initCriteria[0].facetKey),
    options: selectOptions,
    doc: ctx.doc,
    onChange: (val) => {
      const parsed = parseCriterionOptionValue(String(val), sortOptions);
      const cur = getCurrentCriteria();
      cur[0] = {
        field: parsed.field,
        dir: cur[0].dir,
        ...(parsed.facetKey ? { facetKey: parsed.facetKey } : {}),
      };
      applyCriteria(cur, true);
    },
  });
  sortByField.control.setAttribute('data-filters-sort-by', 'true');
  sortByField.mount(sortGrid);

  const sortDirField = createField({
    name: 'filters_sort_dir',
    label: ctx.t.t('filters.sort_dir_label'),
    control: 'select',
    value: initCriteria[0].dir,
    options: [
      { value: 'asc', label: ctx.t.t('filters.sort_asc') },
      { value: 'desc', label: ctx.t.t('filters.sort_desc') },
    ],
    doc: ctx.doc,
    onChange: (val) => {
      const cur = getCurrentCriteria();
      cur[0] = { ...cur[0], dir: val === 'desc' ? 'desc' : 'asc' };
      applyCriteria(cur, true);
    },
  });
  sortDirField.control.setAttribute('data-filters-sort-dir', 'true');
  sortDirField.mount(sortGrid);
  ctx.panelFields.push(sortByField, sortDirField);
  sortSec.appendChild(sortGrid);

  const stackListEl = mkEl(ctx.doc, 'div', 'cami-filters-sort-list');
  stackListEl.setAttribute('data-filters-sort-list', 'true');
  sortSec.appendChild(stackListEl);

  const renderStackedRows = (): void => {
    for (const fn of rowCleanups) fn();
    rowCleanups = [];
    stackListEl.replaceChildren();
    const criteria = getCurrentCriteria();

    criteria.forEach((crit, idx) => {
      const row = mkEl(ctx.doc, 'div', 'cami-filters-sort-row');
      row.setAttribute('data-sort-criterion-index', String(idx));

      const levelLbl = mkEl(
        ctx.doc,
        'span',
        'cami-filters-sort-level',
        ctx.t.t('filters.sort_level_aria', { index: idx + 1 })
      );
      row.appendChild(levelLbl);

      const fieldSel = ctx.doc.createElement('select') as HTMLSelectElement;
      fieldSel.className = 'cami-field-control cami-filters-sort-field-select';
      fieldSel.setAttribute('data-sort-criterion-field', String(idx));
      fieldSel.setAttribute('aria-label', ctx.t.t('filters.sort_level_aria', { index: idx + 1 }));
      for (const optDef of sortOptions) {
        const opt = ctx.doc.createElement('option') as HTMLOptionElement;
        opt.value = formatCriterionOptionValue(optDef.value, optDef.facetKey);
        opt.textContent = optDef.label;
        fieldSel.appendChild(opt);
      }
      fieldSel.value = formatCriterionOptionValue(crit.field, crit.facetKey);
      const onFieldChange = (): void => {
        const parsed = parseCriterionOptionValue(fieldSel.value, sortOptions);
        const cur = getCurrentCriteria();
        cur[idx] = {
          field: parsed.field,
          dir: cur[idx].dir,
          ...(parsed.facetKey ? { facetKey: parsed.facetKey } : {}),
        };
        applyCriteria(cur, true);
      };
      fieldSel.addEventListener('change', onFieldChange);
      rowCleanups.push(() => fieldSel.removeEventListener('change', onFieldChange));
      row.appendChild(fieldSel);

      const dirSel = ctx.doc.createElement('select') as HTMLSelectElement;
      dirSel.className = 'cami-field-control cami-filters-sort-dir-select';
      dirSel.setAttribute('data-sort-criterion-dir', String(idx));
      dirSel.setAttribute('aria-label', ctx.t.t('filters.sort_dir_label'));
      for (const dirItem of [
        { v: 'asc', l: ctx.t.t('filters.sort_asc') },
        { v: 'desc', l: ctx.t.t('filters.sort_desc') },
      ]) {
        const opt = ctx.doc.createElement('option') as HTMLOptionElement;
        opt.value = dirItem.v;
        opt.textContent = dirItem.l;
        dirSel.appendChild(opt);
      }
      dirSel.value = crit.dir;
      const onDirChange = (): void => {
        const cur = getCurrentCriteria();
        cur[idx] = { ...cur[idx], dir: dirSel.value === 'desc' ? 'desc' : 'asc' };
        applyCriteria(cur, true);
      };
      dirSel.addEventListener('change', onDirChange);
      rowCleanups.push(() => dirSel.removeEventListener('change', onDirChange));
      row.appendChild(dirSel);

      const addRowBtn = (
        action: 'up' | 'down' | 'remove',
        symbol: string,
        ariaKey: string,
        disabled: boolean,
        onAction: () => void
      ): void => {
        const btn = mkEl(ctx.doc, 'button', 'cami-btn cami-btn--ghost cami-filters-sort-btn', symbol) as HTMLButtonElement;
        btn.type = 'button';
        btn.disabled = disabled;
        btn.setAttribute('data-sort-criterion-action', action);
        btn.setAttribute('data-sort-criterion-target', String(idx));
        btn.setAttribute('aria-label', ctx.t.t(ariaKey));
        btn.addEventListener('click', onAction);
        rowCleanups.push(() => btn.removeEventListener('click', onAction));
        row.appendChild(btn);
      };

      addRowBtn('up', '↑', 'filters.sort_move_up', idx === 0, () => {
        const cur = getCurrentCriteria();
        if (idx <= 0) return;
        const tmp = cur[idx - 1];
        cur[idx - 1] = cur[idx];
        cur[idx] = tmp;
        applyCriteria(cur, true);
      });
      addRowBtn('down', '↓', 'filters.sort_move_down', idx >= criteria.length - 1, () => {
        const cur = getCurrentCriteria();
        if (idx >= cur.length - 1) return;
        const tmp = cur[idx + 1];
        cur[idx + 1] = cur[idx];
        cur[idx] = tmp;
        applyCriteria(cur, true);
      });
      addRowBtn('remove', '×', 'filters.sort_remove_criterion', criteria.length <= 1, () => {
        const cur = getCurrentCriteria();
        if (cur.length <= 1) return;
        cur.splice(idx, 1);
        applyCriteria(cur, true);
      });

      stackListEl.appendChild(row);
    });
  };
  renderStackedRows();

  const addBtn = mkEl(
    ctx.doc,
    'button',
    'cami-btn cami-btn--neutral cami-filters-sort-add',
    `+ ${ctx.t.t('filters.sort_add_criterion')}`
  ) as HTMLButtonElement;
  addBtn.type = 'button';
  addBtn.setAttribute('data-action', 'add-sort-criterion');
  const onAddClick = (): void => {
    const cur = getCurrentCriteria();
    const used = new Set(cur.map((c) => formatCriterionOptionValue(c.field, c.facetKey)));
    const candidate =
      sortOptions.find((o) => !used.has(formatCriterionOptionValue(o.value, o.facetKey))) ??
      sortOptions[0];
    if (!candidate) return;
    cur.push({
      field: candidate.value,
      dir: candidate.defaultDir ?? 'asc',
      ...(candidate.facetKey ? { facetKey: candidate.facetKey } : {}),
    });
    applyCriteria(cur, true);
  };
  addBtn.addEventListener('click', onAddClick);
  ctx.panelCleanups.push(() => addBtn.removeEventListener('click', onAddClick));
  sortSec.appendChild(addBtn);
}

export function buildCategoryOptionsFromDescriptor(
  desc: BriqueFilterDescriptor,
  t: I18nContract
): ViewFiltersCategoryOption[] {
  return (desc.options ?? []).map((opt) => ({
    id: opt.value,
    label: opt.label ?? (opt.labelKey ? t.t(opt.labelKey) : opt.value),
    toneId: opt.toneId,
  }));
}
