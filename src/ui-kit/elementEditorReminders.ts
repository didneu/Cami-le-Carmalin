/**
 * @file src/ui-kit/elementEditorReminders.ts
 * @description Accordéon accessible et section multi-rappels de la modale
 *   d'édition d'élément (strict DAG `ui-kit`, 0 multi-instructions).
 */

import type { ReminderAnchor, ReminderRelativeUnit } from '../contracts/core.ts';
import { i18n } from '../i18n/i18n.ts';
import { createButton } from './button.ts';
import { mkEl } from './domUtils.ts';
import { mountBoundField, type EditorSectionsContext } from './elementEditorTypes.ts';

const REMINDER_UNITS: readonly ReminderRelativeUnit[] = ['minute', 'hour', 'day', 'week', 'month'];
const REMINDER_ANCHORS: readonly ReminderAnchor[] = ['due', 'start'];
let reminderSeq = 0;

export interface AccordionHandle {
  readonly element: HTMLElement;
  readonly panel: HTMLDivElement;
  setExpanded(open: boolean): void;
  setCount(count: number | null): void;
  setSummary(text: string | null): void;
}

export function createAccordion(
  ctx: EditorSectionsContext,
  key: string,
  title: string,
  initialExpanded: boolean,
  count: number | null,
  cleanups: Array<() => void>
): AccordionHandle {
  const section = ctx.doc.createElement('section');
  section.className = 'cami-editor-accordion';
  section.setAttribute('data-editor-section', key);
  const panelId = `${ctx.idPrefix}-panel-${key}`;
  const btn = mkEl(ctx.doc, 'button', 'cami-editor-accordion-btn') as HTMLButtonElement;
  btn.type = 'button';
  btn.setAttribute('aria-controls', panelId);
  const titleWrap = mkEl(ctx.doc, 'span', 'cami-editor-accordion-title-wrap');
  titleWrap.appendChild(mkEl(ctx.doc, 'span', 'cami-editor-accordion-label', title));
  const summarySpan = mkEl(ctx.doc, 'span', 'cami-editor-accordion-summary');
  summarySpan.setAttribute('hidden', '');
  titleWrap.appendChild(summarySpan);
  btn.appendChild(titleWrap);

  const meta = mkEl(ctx.doc, 'span', 'cami-editor-accordion-meta');
  const badge = mkEl(ctx.doc, 'span', 'cami-badge cami-badge--counter');
  const chevron = mkEl(ctx.doc, 'span', 'cami-editor-accordion-chevron');
  chevron.setAttribute('aria-hidden', 'true');
  meta.appendChild(badge);
  meta.appendChild(chevron);
  btn.appendChild(meta);

  const panel = mkEl(ctx.doc, 'div', 'cami-editor-accordion-panel') as HTMLDivElement;
  panel.id = panelId;
  let expanded = initialExpanded;

  const sync = (): void => {
    btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    chevron.textContent = expanded ? '▾' : '▸';
    if (expanded) panel.removeAttribute('hidden');
    else panel.setAttribute('hidden', '');
  };
  const setCount = (next: number | null): void => {
    if (next === null || next <= 0) {
      badge.setAttribute('hidden', '');
      badge.textContent = '';
    } else {
      badge.removeAttribute('hidden');
      badge.textContent = i18n.t('editor.section_count', { count: next });
    }
  };
  const setSummary = (text: string | null): void => {
    const clean = typeof text === 'string' ? text.trim() : '';
    if (clean.length === 0) {
      summarySpan.setAttribute('hidden', '');
      summarySpan.textContent = '';
    } else {
      summarySpan.removeAttribute('hidden');
      summarySpan.textContent = clean;
    }
  };
  const onToggle = (): void => {
    expanded = !expanded;
    sync();
  };
  btn.addEventListener('click', onToggle);
  cleanups.push(() => btn.removeEventListener('click', onToggle));
  setCount(count);
  sync();
  section.appendChild(btn);
  section.appendChild(panel);
  return {
    element: section,
    panel,
    setExpanded: (open) => {
      expanded = open;
      sync();
    },
    setCount,
    setSummary,
  };
}

export function buildRemindersSection(
  ctx: EditorSectionsContext,
  cleanups: Array<() => void>
): { readonly acc: AccordionHandle; readonly errorEl: HTMLParagraphElement } {
  const acc = createAccordion(
    ctx,
    'reminders',
    i18n.t('editor.section_reminders'),
    ctx.draft.reminders.length > 0,
    ctx.draft.reminders.length,
    cleanups
  );
  const callout = mkEl(
    ctx.doc,
    'p',
    'cami-callout-explain cami-editor-callout-info',
    i18n.t('editor.reminders_ics_callout')
  );
  callout.setAttribute('data-editor-callout', 'ics-valarm');
  acc.panel.appendChild(callout);

  const listHost = mkEl(ctx.doc, 'div', 'cami-editor-reminder-list');
  const errorEl = mkEl(
    ctx.doc,
    'p',
    'cami-field-error cami-editor-reminder-error'
  ) as HTMLParagraphElement;
  errorEl.setAttribute('role', 'alert');
  errorEl.setAttribute('hidden', '');
  const rowCleanups: Array<() => void> = [];

  const clearRows = (): void => {
    while (rowCleanups.length > 0) rowCleanups.pop()?.();
    listHost.replaceChildren();
  };

  const renderRows = (): void => {
    clearRows();
    const list = ctx.draft.reminders;
    acc.setCount(list.length);
    if (list.length === 0) {
      listHost.appendChild(
        mkEl(ctx.doc, 'p', 'cami-editor-empty-hint', i18n.t('editor.reminders_empty'))
      );
      return;
    }
    list.forEach((rule, idx) => {
      if (ctx.readOnly) {
        const unitLabel = i18n.t(`editor.reminder_unit_${rule.unit ?? 'minute'}`);
        const anchorLabel = i18n.t(`editor.reminder_anchor_${rule.anchor ?? 'due'}`);
        const base = rule.kind === 'fixed'
          ? i18n.t('editor.reminder_summary_fixed', { date: rule.fixedAtLocal ?? '—' })
          : i18n.t('editor.reminder_summary_relative', {
            value: rule.value ?? 0,
            unit: unitLabel,
            anchor: anchorLabel,
          });
        const line = rule.label ? `${base} · ${rule.label}` : base;
        listHost.appendChild(mkEl(ctx.doc, 'p', 'cami-editor-reminder-summary', line));
        return;
      }
      const row = mkEl(ctx.doc, 'div', 'cami-editor-reminder-row');
      row.setAttribute('data-reminder-index', String(idx));
      mountBoundField(ctx.doc, row, rowCleanups, {
        label: i18n.t('editor.reminder_kind'),
        control: 'select',
        value: rule.kind,
        className: 'cami-editor-field-compact',
        options: [
          { value: 'relative', label: i18n.t('editor.reminder_kind_relative') },
          { value: 'fixed', label: i18n.t('editor.reminder_kind_fixed') },
        ],
        onValue: (val) => {
          list[idx] = val === 'fixed'
            ? { id: rule.id, kind: 'fixed', fixedAtLocal: rule.fixedAtLocal ?? '', label: rule.label }
            : {
              id: rule.id,
              kind: 'relative',
              value: rule.value ?? 15,
              unit: rule.unit ?? 'minute',
              anchor: rule.anchor ?? 'due',
              label: rule.label,
            };
          ctx.onMutate();
          renderRows();
        },
      });
      if (rule.kind === 'fixed') {
        mountBoundField(ctx.doc, row, rowCleanups, {
          label: i18n.t('editor.reminder_fixed_at'),
          control: 'text',
          inputType: 'datetime-local',
          value: rule.fixedAtLocal ?? '',
          className: 'cami-editor-field-compact',
          onValue: (val) => {
            list[idx] = { ...list[idx], fixedAtLocal: val };
            ctx.onMutate();
          },
        });
      } else {
        const valCtrl = mountBoundField(ctx.doc, row, rowCleanups, {
          label: i18n.t('editor.reminder_value'),
          control: 'number',
          value: rule.value ?? 15,
          className: 'cami-editor-field-compact',
          onValue: (val) => {
            list[idx] = { ...list[idx], value: val.trim() === '' ? NaN : Number(val) };
            errorEl.setAttribute('hidden', '');
            ctx.onMutate();
          },
        });
        valCtrl.control.setAttribute('data-reminder-value', String(idx));
        mountBoundField(ctx.doc, row, rowCleanups, {
          label: i18n.t('editor.reminder_unit'),
          control: 'select',
          value: rule.unit ?? 'minute',
          className: 'cami-editor-field-compact',
          options: REMINDER_UNITS.map((u) => ({
            value: u,
            label: i18n.t(`editor.reminder_unit_${u}`),
          })),
          onValue: (val) => {
            list[idx] = { ...list[idx], unit: val as ReminderRelativeUnit };
            ctx.onMutate();
          },
        });
        mountBoundField(ctx.doc, row, rowCleanups, {
          label: i18n.t('editor.reminder_anchor'),
          control: 'select',
          value: rule.anchor ?? 'due',
          className: 'cami-editor-field-compact',
          options: REMINDER_ANCHORS.map((a) => ({
            value: a,
            label: i18n.t(`editor.reminder_anchor_${a}`),
          })),
          onValue: (val) => {
            list[idx] = { ...list[idx], anchor: val as ReminderAnchor };
            ctx.onMutate();
          },
        });
      }
      mountBoundField(ctx.doc, row, rowCleanups, {
        label: i18n.t('editor.reminder_label'),
        control: 'text',
        value: rule.label ?? '',
        placeholder: i18n.t('editor.reminder_label_placeholder'),
        className: 'cami-editor-field-compact',
        onValue: (val) => {
          list[idx] = { ...list[idx], label: val };
          ctx.onMutate();
        },
      });
      const actions = mkEl(ctx.doc, 'div', 'cami-editor-reminder-actions');
      const removeBtn = createButton({
        label: i18n.t('editor.reminder_remove'),
        variant: 'ghost',
        trashIcon: true,
        doc: ctx.doc,
        onClick: () => {
          list.splice(idx, 1);
          ctx.onMutate();
          renderRows();
        },
      });
      removeBtn.mount(actions);
      rowCleanups.push(() => removeBtn.unmount());
      row.appendChild(actions);
      listHost.appendChild(row);
    });
  };

  acc.panel.appendChild(listHost);
  acc.panel.appendChild(errorEl);
  if (!ctx.readOnly) {
    const addBtn = createButton({
      label: i18n.t('editor.reminder_add'),
      variant: 'neutral',
      doc: ctx.doc,
      onClick: () => {
        reminderSeq += 1;
        ctx.draft.reminders.push({
          id: `rem-${Date.now()}-${reminderSeq}`,
          kind: 'relative',
          value: 15,
          unit: 'minute',
          anchor: 'due',
        });
        acc.setExpanded(true);
        ctx.onMutate();
        renderRows();
      },
    });
    addBtn.element.setAttribute('data-editor-action', 'add-reminder');
    addBtn.mount(acc.panel);
    cleanups.push(() => addBtn.unmount());
  }
  renderRows();
  cleanups.push(clearRows);
  return { acc, errorEl };
}
