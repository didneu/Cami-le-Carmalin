/**
 * @file src/renderer/headerToolbarBuilder.ts
 * @description Constructeur de la barre d'outils complète V1, du sélecteur de vue compact
 *   et des utilitaires WBS associés (`src/renderer/`). Garde `rendererWorkspaceCycle.ts`
 *   et `rendererChromeMount.ts` légers (`<= 26 Ko`). Zéro import de `views`, `briques`, `templates`.
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type {
  HeaderToolbarAction,
  HeaderViewSelector,
} from '../ui-kit/headerOptionM1Helpers.ts';

export interface V1HeaderToolbarContext {
  readonly i18nSvc: I18nContract;
  readonly trashCount: number;
  readonly includeTrashed: boolean;
  readonly readOnly: boolean;
  readonly showCompleted: boolean;
  readonly showRecurrences: boolean;
  readonly allSelected: boolean;
  readonly dndNestingEnabled: boolean;
  readonly allExpanded: boolean;
  readonly hasExpandableParents: boolean;
  readonly canLockNow: boolean;
  readonly onOpenTrash: () => void;
}

/** Retourne les IDs des éléments parents référencés par au moins un enfant. */
export function collectWbsParentIds(records: readonly CanonicalRecord[]): UUIDv7[] {
  const existing = new Set<string>();
  for (const r of records) existing.add(r.id);
  const parents = new Set<UUIDv7>();
  for (const r of records) {
    if (r.parentId && existing.has(r.parentId)) parents.add(r.parentId);
  }
  return Array.from(parents);
}

/** Construit la liste complète des boutons V1 de la barre d'outils d'en-tête (`Option M1`). */
export function buildV1HeaderToolbarActions(ctx: V1HeaderToolbarContext): HeaderToolbarAction[] {
  const t = ctx.i18nSvc;
  const actions: HeaderToolbarAction[] = [
    {
      id: 'new_element',
      label: t.t('action.new_element'),
      iconId: '25B',
      variant: 'primary',
      requiresWrite: true,
      essential: true,
    },
    {
      id: 'quick_voice',
      label: t.t('nav.quick_voice'),
      title: t.t('nav.quick_voice_title'),
      iconId: '26B',
      variant: 'icon-only',
      className: 'cami-voice-btn',
      requiresWrite: true,
      essential: true,
      disabled: ctx.includeTrashed,
    },
    {
      id: 'display_filters',
      label: t.t('nav.display_filters'),
      iconId: '17B',
      variant: 'neutral',
      requiresWrite: false,
      essential: true,
    },
    {
      id: 'tools',
      label: t.t('nav.tools'),
      iconId: '57B',
      variant: 'neutral',
      requiresWrite: false,
      essential: true,
    },
    {
      id: 'rename_carnet',
      label: t.t('nav.rename_carnet'),
      iconId: '5B',
      variant: 'ghost',
      requiresWrite: true,
    },
    {
      id: 'save_now',
      label: t.t('nav.save_now'),
      iconId: '6B',
      variant: 'ghost',
      requiresWrite: false,
    },
    {
      id: 'show_completed',
      label: t.t('nav.show_completed'),
      iconId: '8B',
      variant: 'ghost',
      pressed: ctx.showCompleted,
      requiresWrite: false,
    },
    {
      id: 'show_recurrences',
      label: t.t('nav.show_recurrences'),
      iconId: '9B',
      variant: 'ghost',
      pressed: ctx.showRecurrences,
      requiresWrite: false,
    },
    {
      id: 'select_all',
      label: t.t('nav.select_all'),
      iconId: '10B',
      variant: 'ghost',
      pressed: ctx.allSelected,
      requiresWrite: true,
    },
    {
      id: 'dnd_nesting',
      label: t.t('nav.dnd_nesting'),
      title: ctx.dndNestingEnabled ? t.t('nav.dnd_nesting_on') : t.t('nav.dnd_nesting_off'),
      iconId: '11B',
      variant: 'ghost',
      className: ctx.dndNestingEnabled ? undefined : 'is-nesting-locked',
      pressed: ctx.dndNestingEnabled,
      requiresWrite: true,
    },
    {
      id: 'toggle_expand_all',
      label: ctx.allExpanded ? t.t('nav.collapse_all') : t.t('nav.expand_all'),
      iconId: '13B',
      variant: 'ghost',
      pressed: ctx.allExpanded,
      disabled: !ctx.hasExpandableParents,
      requiresWrite: false,
    },
    {
      id: 'sort_order',
      label: t.t('nav.sort_order'),
      iconId: '18B',
      variant: 'ghost',
      requiresWrite: false,
    },
    {
      id: 'quick_zoom',
      label: t.t('nav.quick_zoom'),
      iconId: '33B',
      variant: 'ghost',
      requiresWrite: false,
    },
    {
      id: 'print',
      label: t.t('nav.print'),
      iconId: '29B',
      variant: 'ghost',
      requiresWrite: false,
    },
    {
      id: 'vault_lock',
      label: t.t('nav.vault_lock'),
      iconId: '3B',
      variant: 'ghost',
      requiresWrite: false,
    },
    {
      id: 'trash',
      label: t.t('nav.trash'),
      trashIcon: true,
      variant: 'ghost',
      requiresWrite: true,
      essential: true,
      counter: ctx.trashCount,
      pressed: ctx.includeTrashed,
      onClick: ctx.onOpenTrash,
    },
  ];
  return ctx.readOnly ? actions.filter((a) => !a.requiresWrite) : actions;
}

/** Construit le sélecteur de vue compact de l'en-tête (`Liste` active, vues futures annotées). */
export function buildHeaderViewSelector(
  i18nSvc: I18nContract,
  activeViewId: string,
  onChange: (viewId: string) => void
): HeaderViewSelector {
  const futureTag = i18nSvc.t('nav.view_selector_future');
  return {
    activeViewId,
    ariaLabel: i18nSvc.t('view.list'),
    options: [
      { id: 'list', label: i18nSvc.t('view.list') },
      { id: 'calendars', label: `${i18nSvc.t('nav.calendars')} (${futureTag})`, disabled: true, title: futureTag },
      { id: 'table', label: `${i18nSvc.t('nav.table')} (${futureTag})`, disabled: true, title: futureTag },
      { id: 'tree', label: `${i18nSvc.t('nav.tree')} (${futureTag})`, disabled: true, title: futureTag },
      { id: 'combined', label: `${i18nSvc.t('nav.combined_carnet')} (${futureTag})`, disabled: true, title: futureTag },
    ],
    onChange,
  };
}

export interface WorkspaceHeaderUpdateParams {
  readonly i18nSvc: I18nContract;
  readonly activeSummary: import('../ui-kit/headerOptionM1Helpers.ts').HeaderCarnetSummary | null;
  readonly summaries: readonly import('../ui-kit/headerOptionM1Helpers.ts').HeaderCarnetSummary[];
  readonly canCreateCarnet: boolean;
  readonly menuPrefs?: import('../contracts/extensibility.ts').UserMenuPreferences;
  readonly multiUserEnabled: boolean;
  readonly trashCount: number;
  readonly totalElementsCount?: number;
  readonly includeTrashed: boolean;
  readonly readOnly: boolean;
  readonly items: readonly CanonicalRecord[];
  readonly selectedCount: number;
  readonly showCompleted: boolean;
  readonly showRecurrences: boolean;
  readonly dndNestingEnabled: boolean;
  readonly expandedWbsIds: ReadonlySet<string>;
  readonly activeViewId: string;
  readonly onOpenTrash: () => void;
  readonly onSelectView: (viewId: string) => void;
}

export function buildWorkspaceHeaderUpdate(
  p: WorkspaceHeaderUpdateParams
): Partial<import('../ui-kit/headerOptionM1Helpers.ts').HeaderOptionM1Props> {
  const parents = collectWbsParentIds(p.items);
  return {
    activeCarnet: p.activeSummary,
    carnets: p.summaries,
    showToolbar: true,
    canCreateCarnet: p.canCreateCarnet,
    menuPrefs: p.menuPrefs,
    multiUserEnabled: p.multiUserEnabled,
    trashCount: p.trashCount,
    ...(p.totalElementsCount !== undefined
      ? {
          totalElementsCount: p.totalElementsCount,
          totalElementsTitle: p.i18nSvc.t('nav.header_total_elements_title', {
            count: p.totalElementsCount,
          }),
        }
      : {}),
    toolbarActions: buildV1HeaderToolbarActions({
      i18nSvc: p.i18nSvc,
      trashCount: p.trashCount,
      includeTrashed: p.includeTrashed,
      readOnly: p.readOnly,
      showCompleted: p.showCompleted,
      showRecurrences: p.showRecurrences,
      allSelected: p.items.length > 0 && p.selectedCount >= p.items.length,
      dndNestingEnabled: p.dndNestingEnabled,
      allExpanded: parents.length > 0 && parents.every((id) => p.expandedWbsIds.has(id)),
      hasExpandableParents: parents.length > 0,
      canLockNow: false,
      onOpenTrash: p.onOpenTrash,
    }),
    viewSelector: buildHeaderViewSelector(p.i18nSvc, p.activeViewId, p.onSelectView),
  };
}
