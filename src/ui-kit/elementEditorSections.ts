/**
 * @file src/ui-kit/elementEditorSections.ts
 * @description Sections repliables accessibles (boutons aria-expanded + hidden)
 *   de la modale d'édition d'élément : multi-instances `categories:<uuidv7>` (`C3-14`),
 *   `0` import statique `recurrenceSummary*.ts` (`C1-17`), strict DAG `ui-kit`.
 */

import { i18n } from '../i18n/i18n.ts';
import { mkEl } from './domUtils.ts';
import { buildRemindersSection, createAccordion } from './elementEditorReminders.ts';
import {
  createReadOnlyRow,
  hasDraftActiveRecurrence,
  hasEditorModule,
  listEditorModuleInstances,
  mountBoundField,
  readCoreFacetString,
  readDraftCategoryIdsForKey,
  writeCoreFacetString,
  type EditorSectionsContext,
} from './elementEditorTypes.ts';
import { createDefaultFieldRegistry } from './fieldRegistry.ts';

export type {
  EditorSectionsContext,
  ElementCategoryOption,
  ElementEditorBriqueMounter,
  ElementEditorDraft,
  ElementEditorPriorityOption,
  ElementEditorStatusOption,
  ElementLinkState,
  ElementLinkSummary,
  ElementParentCandidate,
} from './elementEditorTypes.ts';

export {
  cloneEditorDraft,
  createReadOnlyRow,
  hasEditorModule,
  readCoreFacetString,
  writeCoreFacetString,
} from './elementEditorTypes.ts';

export interface EditorSectionsHandle {
  readonly element: HTMLDivElement;
  setReminderError(message: string | null): void;
  syncRecurrenceSummary(): void;
  dispose(): void;
}

function buildCategoriesInstanceSection(
  ctx: EditorSectionsContext,
  facetKey: string,
  allowLegacyFallback: boolean,
  cleanups: Array<() => void>
): HTMLElement {
  const selectedIds = readDraftCategoryIdsForKey(ctx.draft, facetKey, allowLegacyFallback);
  const label = ctx.categoryInstanceLabels?.[facetKey]?.trim() || i18n.t('editor.section_categories');
  const acc = createAccordion(
    ctx,
    facetKey,
    label,
    selectedIds.length > 0,
    selectedIds.length,
    cleanups
  );
  acc.element.setAttribute('data-editor-category-instance', facetKey);
  if (ctx.onMountBriqueSection) {
    const host = mkEl(ctx.doc, 'div', 'cami-editor-brique-host');
    acc.panel.appendChild(host);
    const patchedOnPatch = (patch: Partial<typeof ctx.draft>): void => {
      ctx.onPatch(patch);
      const nextCount = readDraftCategoryIdsForKey(ctx.draft, facetKey, false).length;
      acc.setCount(nextCount);
    };
    const unmount = ctx.onMountBriqueSection(facetKey, host, ctx.draft, patchedOnPatch);
    if (typeof unmount === 'function') cleanups.push(unmount);
    return acc.element;
  }
  if (ctx.categoryOptions.length === 0) {
    acc.panel.appendChild(
      mkEl(ctx.doc, 'p', 'cami-editor-empty-hint', i18n.t('editor.categories_empty'))
    );
    return acc.element;
  }
  const pills = mkEl(ctx.doc, 'div', 'cami-editor-category-pills');
  const set = new Set<string>(selectedIds);
  for (const opt of ctx.categoryOptions) {
    if (ctx.readOnly) {
      if (!set.has(opt.id)) continue;
      const chip = mkEl(ctx.doc, 'span', 'cami-editor-category-pill', opt.label);
      chip.setAttribute('data-carnet-tone', opt.toneId);
      chip.setAttribute('data-selected', 'true');
      pills.appendChild(chip);
      continue;
    }
    const pill = mkEl(ctx.doc, 'button', 'cami-editor-category-pill', opt.label) as HTMLButtonElement;
    pill.type = 'button';
    pill.setAttribute('data-carnet-tone', opt.toneId);
    pill.setAttribute('aria-pressed', set.has(opt.id) ? 'true' : 'false');
    const onClick = (): void => {
      if (set.has(opt.id)) set.delete(opt.id);
      else set.add(opt.id);
      const nextIds = Array.from(set);
      const prevSlot = ctx.draft.facets[facetKey];
      const baseSlot = prevSlot && typeof prevSlot === 'object' && !Array.isArray(prevSlot)
        ? { ...prevSlot }
        : {};
      ctx.draft.facets = {
        ...ctx.draft.facets,
        [facetKey]: { ...baseSlot, categoryIds: nextIds },
      };
      if (allowLegacyFallback) {
        ctx.draft.categoryIds = nextIds;
      }
      pill.setAttribute('aria-pressed', set.has(opt.id) ? 'true' : 'false');
      acc.setCount(set.size);
      ctx.onMutate();
    };
    pill.addEventListener('click', onClick);
    cleanups.push(() => pill.removeEventListener('click', onClick));
    pills.appendChild(pill);
  }
  acc.panel.appendChild(pills);
  return acc.element;
}

function buildLinksSection(ctx: EditorSectionsContext, cleanups: Array<() => void>): HTMLElement {
  const acc = createAccordion(
    ctx,
    'links',
    i18n.t('editor.section_links'),
    ctx.links.length > 0,
    ctx.links.length,
    cleanups
  );
  if (ctx.links.length === 0) {
    acc.panel.appendChild(mkEl(ctx.doc, 'p', 'cami-editor-empty-hint', i18n.t('editor.links_empty')));
    return acc.element;
  }
  const listEl = mkEl(ctx.doc, 'div', 'cami-editor-link-list');
  for (const link of ctx.links) {
    const row = mkEl(ctx.doc, 'div', 'cami-editor-link-row');
    row.setAttribute('data-link-state', link.state);
    if (link.state === 'active') {
      const openBtn = mkEl(ctx.doc, 'button', 'cami-editor-link-open', link.label) as HTMLButtonElement;
      openBtn.type = 'button';
      openBtn.setAttribute('aria-label', i18n.t('editor.link_open_aria', { label: link.label }));
      const onOpen = (): void => ctx.onOpenLinkedRecord?.(link.targetId);
      openBtn.addEventListener('click', onOpen);
      cleanups.push(() => openBtn.removeEventListener('click', onOpen));
      row.appendChild(openBtn);
    } else {
      row.appendChild(mkEl(ctx.doc, 'span', 'cami-editor-link-label', link.label));
      const badgeKey = link.state === 'trashed' ? 'editor.link_state_trashed' : 'editor.link_state_deleted';
      row.appendChild(mkEl(ctx.doc, 'span', 'cami-badge cami-editor-link-badge', i18n.t(badgeKey)));
    }
    listEl.appendChild(row);
  }
  acc.panel.appendChild(listEl);
  return acc.element;
}

function buildCustomFieldsSection(ctx: EditorSectionsContext, cleanups: Array<() => void>): HTMLElement {
  const acc = createAccordion(
    ctx,
    'custom-fields',
    i18n.t('editor.section_custom_fields'),
    true,
    ctx.customFields.length,
    cleanups
  );
  const registry = ctx.fieldRegistry ?? createDefaultFieldRegistry(i18n);
  const values = ctx.draft.customFieldValues ?? {};
  ctx.draft.customFieldValues = values;
  const cfWrap = mkEl(ctx.doc, 'div', 'cami-editor-custom-fields');
  for (const field of ctx.customFields) {
    const slot = mkEl(ctx.doc, 'div', 'cami-editor-custom-field-slot');
    slot.setAttribute('data-custom-field-id', field.fieldId);
    slot.setAttribute('data-custom-field-type', field.type);
    const desc = registry.get(field.type);
    if (desc?.render) desc.render(slot, field, values[field.fieldId], ctx.readOnly ? 'cell' : 'form');
    if (!ctx.readOnly) {
      const ctrl = slot.querySelector('input, textarea, select') as HTMLInputElement | null;
      if (ctrl) {
        const syncVal = (): void => {
          if (field.type === 'boolean') {
            values[field.fieldId] = Boolean(ctrl.checked);
          } else if (field.type === 'multi_select') {
            const picked: string[] = [];
            for (const child of Array.from(ctrl.childNodes)) {
              if (child.nodeType === 1) {
                const opt = child as HTMLOptionElement;
                if (opt.selected) picked.push(opt.getAttribute('value') ?? opt.value);
              }
            }
            values[field.fieldId] = picked;
          } else {
            values[field.fieldId] = String(ctrl.value ?? '');
          }
          if (field.type === 'date' || field.type === 'datetime') {
            ctx.onDatesChange?.();
          }
          ctx.onMutate();
        };
        ctrl.addEventListener('input', syncVal);
        ctrl.addEventListener('change', syncVal);
        cleanups.push(() => {
          ctrl.removeEventListener('input', syncVal);
          ctrl.removeEventListener('change', syncVal);
        });
      }
    }
    cfWrap.appendChild(slot);
  }
  acc.panel.appendChild(cfWrap);
  return acc.element;
}

export function buildEditorSections(ctx: EditorSectionsContext): EditorSectionsHandle {
  const root = mkEl(ctx.doc, 'div', 'cami-editor-side') as HTMLDivElement;
  const cleanups: Array<() => void> = [];

  const reminders = buildRemindersSection(ctx, cleanups);
  root.appendChild(reminders.acc.element);

  const wbsAcc = createAccordion(
    ctx,
    'wbs',
    i18n.t('editor.section_wbs'),
    Boolean(ctx.draft.parentId),
    null,
    cleanups
  );
  wbsAcc.panel.appendChild(
    mkEl(
      ctx.doc,
      'p',
      'cami-callout-explain cami-editor-wbs-callout cami-editor-callout-info',
      i18n.t('editor.wbs_propagation_callout')
    )
  );
  const parents = ctx.parentCandidates.filter(
    (c) => c.id !== ctx.draft.id && !c.isDescendant && !ctx.descendantIds.has(c.id)
  );
  if (ctx.readOnly) {
    const match = parents.find((c) => c.id === ctx.draft.parentId);
    wbsAcc.panel.appendChild(
      createReadOnlyRow(
        ctx.doc,
        i18n.t('editor.wbs_parent_label'),
        match?.title ?? i18n.t('editor.wbs_parent_none')
      )
    );
  } else {
    mountBoundField(ctx.doc, wbsAcc.panel, cleanups, {
      label: i18n.t('editor.wbs_parent_label'),
      control: 'select',
      value: ctx.draft.parentId ?? '',
      testField: 'parentId',
      className: 'cami-editor-field-compact',
      options: [
        { value: '', label: i18n.t('editor.wbs_parent_none') },
        ...parents.map((c) => ({ value: c.id, label: c.title })),
      ],
      onValue: (val) => {
        ctx.draft.parentId = val || null;
        ctx.onMutate();
      },
    });
  }
  root.appendChild(wbsAcc.element);

  const categoryKeys = listEditorModuleInstances(ctx.enabledModules, 'categories');
  const allowLegacyCatFallback = categoryKeys.length === 1;
  for (const catKey of categoryKeys) {
    root.appendChild(buildCategoriesInstanceSection(ctx, catKey, allowLegacyCatFallback, cleanups));
  }

  let syncRecurrenceSummary = (): void => {
    /* noop if recurrences disabled */
  };
  if (hasEditorModule(ctx.enabledModules, 'recurrences')) {
    const hasRecurrenceRule = hasDraftActiveRecurrence(ctx.draft);
    const recAcc = createAccordion(
      ctx,
      'recurrences',
      i18n.t('editor.section_recurrences'),
      hasRecurrenceRule,
      null,
      cleanups
    );
    syncRecurrenceSummary = (): void => {
      const label = ctx.onFormatRecurrenceSummary?.(ctx.draft) ?? null;
      recAcc.setSummary(label);
    };
    syncRecurrenceSummary();
    if (ctx.onMountBriqueSection) {
      const host = mkEl(ctx.doc, 'div', 'cami-editor-brique-host');
      recAcc.panel.appendChild(host);
      const patchedOnPatch = (patch: Partial<typeof ctx.draft>): void => {
        ctx.onPatch(patch);
        syncRecurrenceSummary();
      };
      const unmount = ctx.onMountBriqueSection(
        'recurrences',
        host,
        ctx.draft,
        patchedOnPatch,
        ctx.subscribeDatesChange
      );
      if (typeof unmount === 'function') cleanups.push(unmount);
    } else {
      recAcc.panel.appendChild(
        mkEl(ctx.doc, 'p', 'cami-editor-empty-hint', i18n.t('editor.recurrences_empty'))
      );
    }
    root.appendChild(recAcc.element);
  }

  root.appendChild(buildLinksSection(ctx, cleanups));
  if (ctx.customFields.length > 0) {
    root.appendChild(buildCustomFieldsSection(ctx, cleanups));
  }

  const notesVal = readCoreFacetString(ctx.draft, 'notes');
  const notesAcc = createAccordion(
    ctx,
    'notes',
    i18n.t('editor.section_notes'),
    notesVal.trim().length > 0,
    null,
    cleanups
  );
  if (ctx.readOnly) {
    notesAcc.panel.appendChild(
      createReadOnlyRow(ctx.doc, i18n.t('editor.field_notes'), notesVal || i18n.t('editor.notes_empty'))
    );
  } else {
    mountBoundField(ctx.doc, notesAcc.panel, cleanups, {
      label: i18n.t('editor.field_notes'),
      control: 'textarea',
      rows: 3,
      value: notesVal,
      testField: 'notes',
      placeholder: i18n.t('editor.field_notes_placeholder'),
      className: 'cami-editor-notes-field',
      onValue: (val) => {
        writeCoreFacetString(ctx.draft, 'notes', val);
        ctx.onMutate();
      },
    });
  }
  root.appendChild(notesAcc.element);

  return {
    element: root,
    setReminderError(message: string | null): void {
      if (message) {
        reminders.errorEl.textContent = message;
        reminders.errorEl.removeAttribute('hidden');
        reminders.acc.setExpanded(true);
      } else {
        reminders.errorEl.textContent = '';
        reminders.errorEl.setAttribute('hidden', '');
      }
    },
    syncRecurrenceSummary,
    dispose(): void {
      while (cleanups.length > 0) cleanups.pop()?.();
    },
  };
}
