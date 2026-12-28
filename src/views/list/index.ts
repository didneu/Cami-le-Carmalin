/**
 * @file src/views/list/index.ts
 * @description Vue Liste autonome `ViewPlugin` du Carnet `#1` (sous-tranche 4.1b.8) :
 *   orchestration du cycle de vie (`mount`/`update`/`unmount` à `0 ms`), création rapide
 *   clavier/micro (`'active'` vs `'nouveau'`), `ActionBar`, en-tête Corbeille
 *   `.trash-icon-svg`, cadrage `Option 8A` + `touch-action: pan-y`.
 */

import type { SystemStatusCode, UUIDv7 } from '../../contracts/core.ts';
import type { FieldDefinition } from '../../contracts/extensibility.ts';
import type { ViewMountContext, ViewPlugin } from '../../contracts/plugins.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { i18n } from '../../i18n/i18n.ts';
import { createTrashIconSvg } from '../../theme/icons.ts';
import {
  createFixedContextActionBar,
  type FixedBarState,
  type FixedContextActionBarController,
} from '../../ui-kit/actionBar.ts';
import type { BadgeController } from '../../ui-kit/badge.ts';
import { createButton, type ButtonController } from '../../ui-kit/button.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';
import {
  computeReorderRankKey,
  getDirectSiblings,
  resolveListEmptyStateKind,
  type ListEmptyStateKind,
} from './listViewWbsHelpers.ts';
import { renderListEmptyState, renderListRows } from './listViewRowRenderer.ts';

/** Entrée enrichie acceptée par `createListViewController` et `listViewPlugin.mount`. */
export interface ListViewMountContext extends ViewMountContext<HTMLElement> {
  readonly records?: readonly CanonicalRecord[];
  readonly totalInCarnet?: number;
  readonly expandedIds?: ReadonlySet<string>;
  readonly selectedIds?: ReadonlySet<string>;
  readonly activeRecordId?: string | null;
  readonly includeTrashed?: boolean;
  readonly hasActiveFilters?: boolean;
  readonly hiddenByDefaultsCount?: number;
  readonly supportsVoiceInput?: boolean;
  readonly visibleFieldIds?: readonly string[];
  readonly customFields?: readonly FieldDefinition[];
  readonly categoryLabels?: Readonly<Record<string, string>>;
  readonly statusLabels?: Readonly<Record<string, string>>;
  readonly priorityLabels?: Readonly<Record<string, string>>;
  readonly nowMs?: number;
  readonly doc?: Document;
  readonly i18nService?: I18nContract;
  readonly onReorderRecord?: (recordId: UUIDv7, nextRankKey: string) => void;
  readonly onQuickCreate?: (title: string, statusCode: SystemStatusCode) => void;
  readonly onToggleExpand?: (recordId: UUIDv7, expandedIds: ReadonlySet<string>) => void;
  readonly onSelectionChange?: (selectedIds: ReadonlySet<string>) => void;
  readonly onOpenRecord?: (recordId: UUIDv7) => void;
  readonly onRestoreRecord?: (recordId: UUIDv7) => void;
  readonly onPurgeRecord?: (recordId: UUIDv7) => void;
  readonly onAction?: (actionId: string, state: FixedBarState) => void;
  readonly onResetFilters?: () => void;
  readonly onShowHiddenDefaults?: () => void;
  readonly onBackToCarnet?: () => void;
  readonly onVoiceInputRequest?: (signal?: AbortSignal) => void;
}

/** Contrôleur retourné par `createListViewController`. */
export interface ListViewController {
  readonly element: HTMLElement;
  update(patch: Partial<ListViewMountContext>): void;
  getExpandedIds(): Set<string>;
  getSelectedIds(): Set<string>;
  getEmptyStateKind(): ListEmptyStateKind | null;
  unmount(): void;
}

/**
 * Construit et monte la Vue Liste WBS autonome dans `initialCtx.container`.
 */
export function createListViewController(initialCtx: ListViewMountContext): ListViewController {
  const doc = resolveDoc(initialCtx.doc, 'createListViewController');
  const i18nSvc = initialCtx.i18nService ?? i18n;

  let ctx: ListViewMountContext = { ...initialCtx };
  let records: readonly CanonicalRecord[] = initialCtx.records ?? [];
  let expandedIds = new Set<string>(initialCtx.expandedIds ?? []);
  let selectedIds = new Set<string>(initialCtx.selectedIds ?? []);
  let activeRecordId: string | null = initialCtx.activeRecordId ?? null;
  let draggingId: string | null = null;
  let unmounted = false;

  let renderAbort: AbortController | null = null;
  let rowBadges: BadgeController[] = [];
  let rowButtons: ButtonController[] = [];
  let actionBarCtrl: FixedContextActionBarController | null = null;

  const root = mkEl(doc, 'section', 'cami-list-view cami-data-zone cami-data-viewport');
  root.setAttribute('data-view-id', 'list');
  root.setAttribute('aria-label', i18nSvc.t('view.list'));

  const actionBarHost = mkEl(doc, 'div', 'cami-list-action-bar-host');
  const bodyHost = mkEl(doc, 'div', 'cami-list-body');
  root.appendChild(actionBarHost);
  root.appendChild(bodyHost);

  const cleanupControls = (): void => {
    for (const badge of rowBadges) badge.unmount();
    rowBadges = [];
    for (const btn of rowButtons) btn.unmount();
    rowButtons = [];
  };

  const trackBadge = (ctrl: BadgeController, parent: HTMLElement): void => {
    ctrl.mount(parent);
    rowBadges.push(ctrl);
  };

  const trackButton = (ctrl: ButtonController, parent: HTMLElement): void => {
    ctrl.mount(parent);
    rowButtons.push(ctrl);
  };

  const emitReorder = (movingId: string, targetIndex: number): void => {
    if (ctx.readOnly || ctx.includeTrashed) return;
    const siblings = getDirectSiblings(records, movingId);
    const nextRankKey = computeReorderRankKey(siblings, movingId, targetIndex);
    if (!nextRankKey) return;
    ctx.onReorderRecord?.(movingId, nextRankKey);
  };

  const handleQuickCreate = (rawTitle: string, statusCode: SystemStatusCode): boolean => {
    if (ctx.readOnly || ctx.includeTrashed) return false;
    const title = rawTitle.trim();
    if (title.length === 0) return false;
    ctx.onQuickCreate?.(title, statusCode);
    return true;
  };

  const focusQuickCreate = (): void => {
    const inp = bodyHost.querySelector('[data-list-quick-create-input="true"]') as HTMLElement | null;
    inp?.focus?.();
  };

  const renderQuickCreate = (signal: AbortSignal): void => {
    if (ctx.readOnly || ctx.includeTrashed) return;
    const bar = mkEl(doc, 'div', 'cami-list-quick-create cami-no-print');
    bar.setAttribute('data-list-quick-create', 'true');

    const input = mkEl(doc, 'input', 'cami-field-control cami-list-quick-input') as HTMLInputElement;
    input.type = 'text';
    input.setAttribute('type', 'text');
    input.setAttribute('data-list-quick-create-input', 'true');
    input.setAttribute('placeholder', i18nSvc.t('listView.quick_create_placeholder'));
    input.setAttribute('aria-label', i18nSvc.t('listView.quick_create_placeholder'));

    const submit = (): void => {
      if (handleQuickCreate(input.value, 'active')) {
        input.value = '';
      }
    };

    input.addEventListener(
      'keydown',
      (ev: Event) => {
        const keyEv = ev as KeyboardEvent;
        if (keyEv.key === 'Enter') {
          keyEv.preventDefault();
          submit();
        }
      },
      { signal }
    );
    bar.appendChild(input);

    const addBtn = createButton({
      label: i18nSvc.t('listView.quick_create_add'),
      variant: 'primary',
      labelMode: 'text_only',
      doc,
      onClick: submit,
    });
    addBtn.element.setAttribute('data-list-quick-create-add', 'true');
    trackButton(addBtn, bar);

    if (ctx.supportsVoiceInput === true && !ctx.readOnly && !ctx.includeTrashed) {
      const voiceBtn = createButton({
        label: i18nSvc.t('listView.voice_create_label'),
        variant: 'icon-only',
        iconId: '26B',
        labelMode: 'icon_only',
        className: 'cami-voice-btn',
        title: i18nSvc.t('listView.voice_create_label'),
        ariaLabel: i18nSvc.t('listView.voice_create_label'),
        doc,
        onClick: () => {
          if (ctx.onVoiceInputRequest) {
            ctx.onVoiceInputRequest(ctx.signal);
            return;
          }
          if (handleQuickCreate(input.value, 'nouveau')) {
            input.value = '';
          }
        },
      });
      voiceBtn.element.setAttribute('data-list-voice-create', 'true');
      trackButton(voiceBtn, bar);
    }

    bodyHost.appendChild(bar);
  };

  const renderTrashHeader = (): void => {
    if (!ctx.includeTrashed) return;
    const header = mkEl(doc, 'div', 'cami-list-trash-header');
    header.setAttribute('data-list-trash-header', 'true');
    header.appendChild(createTrashIconSvg({ sizePx: 20, doc }));
    header.appendChild(mkEl(doc, 'span', 'cami-list-trash-title', i18nSvc.t('listView.trash_title')));
    bodyHost.appendChild(header);
  };

  const syncActionBar = (): void => {
    const activeTitle = activeRecordId
      ? records.find((r) => r.id === activeRecordId)?.title
      : undefined;
    const state: FixedBarState = {
      activeRecordId,
      activeRecordTitle: activeTitle,
      expandedIds: new Set(expandedIds),
      selectedIds: new Set(selectedIds),
    };
    if (!actionBarCtrl) {
      actionBarCtrl = createFixedContextActionBar({
        state,
        readOnly: ctx.readOnly,
        i18nService: i18nSvc,
        doc,
        onAction: (actionId, barState) => ctx.onAction?.(actionId, barState),
        onDeactivate: () => {
          activeRecordId = null;
        },
        onClearSelection: () => {
          selectedIds = new Set();
          ctx.onSelectionChange?.(new Set());
          render();
        },
      });
      actionBarCtrl.mount(actionBarHost);
    } else {
      actionBarCtrl.setReadOnly(ctx.readOnly);
      actionBarCtrl.setState(state);
    }
  };

  const resolveCurrentEmpty = (): ListEmptyStateKind | null =>
    resolveListEmptyStateKind({
      totalInCarnet: ctx.totalInCarnet ?? records.length,
      visibleCount: records.length,
      includeTrashed: Boolean(ctx.includeTrashed),
      hasActiveFilters: Boolean(ctx.hasActiveFilters),
      hiddenByDefaultsCount: ctx.hiddenByDefaultsCount ?? 0,
      readOnly: ctx.readOnly,
    });

  const render = (): void => {
    if (unmounted) return;
    renderAbort?.abort();
    renderAbort = new AbortController();
    const signal = renderAbort.signal;
    cleanupControls();
    bodyHost.replaceChildren();
    renderTrashHeader();
    renderQuickCreate(signal);

    const emptyKind = resolveCurrentEmpty();
    if (emptyKind) {
      renderListEmptyState({
        doc,
        i18nSvc,
        host: bodyHost,
        kind: emptyKind,
        readOnly: ctx.readOnly,
        hasActiveFilters: Boolean(ctx.hasActiveFilters),
        hiddenByDefaultsCount: ctx.hiddenByDefaultsCount ?? 0,
        trackButton,
        onBackToCarnet: ctx.onBackToCarnet,
        onResetFilters: ctx.onResetFilters,
        onShowHiddenDefaults: ctx.onShowHiddenDefaults,
        onFocusQuickCreate: focusQuickCreate,
      });
      return;
    }

    renderListRows({
      doc,
      i18nSvc,
      host: bodyHost,
      records,
      expandedIds,
      selectedIds,
      activeRecordId,
      readOnly: ctx.readOnly,
      includeTrashed: Boolean(ctx.includeTrashed),
      enabledModules: ctx.enabledModules,
      visibleFieldIds: ctx.visibleFieldIds ?? ctx.savedView?.visibleFieldIds ?? [],
      customFields: ctx.customFields ?? [],
      categoryLabels: ctx.categoryLabels,
      statusLabels: ctx.statusLabels,
      priorityLabels: ctx.priorityLabels,
      nowMs: ctx.nowMs,
      signal,
      getDraggingId: () => draggingId,
      setDraggingId: (id) => {
        draggingId = id;
      },
      trackBadge,
      trackButton,
      onReorder: emitReorder,
      onToggleSelect: (recordId, checked) => {
        const next = new Set(selectedIds);
        if (checked) next.add(recordId);
        else next.delete(recordId);
        selectedIds = next;
        syncActionBar();
        ctx.onSelectionChange?.(new Set(selectedIds));
        render();
      },
      onToggleExpand: (recordId) => {
        const next = new Set(expandedIds);
        if (next.has(recordId)) next.delete(recordId);
        else next.add(recordId);
        expandedIds = next;
        activeRecordId = next.has(recordId)
          ? recordId
          : activeRecordId === recordId
            ? null
            : activeRecordId;
        ctx.onToggleExpand?.(recordId, new Set(expandedIds));
        syncActionBar();
        render();
      },
      onOpenRecord: ctx.onOpenRecord,
      onRestoreRecord: ctx.onRestoreRecord,
      onPurgeRecord: ctx.onPurgeRecord,
    });
  };

  ctx.container.appendChild(root);
  syncActionBar();
  render();

  return {
    get element(): HTMLElement {
      return root;
    },
    update(patch: Partial<ListViewMountContext>): void {
      if (unmounted) return;
      ctx = { ...ctx, ...patch };
      if (patch.records) records = patch.records;
      if (patch.expandedIds) expandedIds = new Set(patch.expandedIds);
      if (patch.selectedIds) selectedIds = new Set(patch.selectedIds);
      if (patch.activeRecordId !== undefined) activeRecordId = patch.activeRecordId;
      syncActionBar();
      render();
    },
    getExpandedIds(): Set<string> {
      return new Set(expandedIds);
    },
    getSelectedIds(): Set<string> {
      return new Set(selectedIds);
    },
    getEmptyStateKind(): ListEmptyStateKind | null {
      return resolveCurrentEmpty();
    },
    unmount(): void {
      if (unmounted) return;
      unmounted = true;
      renderAbort?.abort();
      renderAbort = null;
      cleanupControls();
      actionBarCtrl?.unmount();
      actionBarCtrl = null;
      records = [];
      expandedIds.clear();
      selectedIds.clear();
      ctx.container.replaceChildren();
    },
  };
}

let activePluginController: ListViewController | null = null;

/** Plugin autonome de la Vue Liste WBS conforme à `ViewPlugin<HTMLElement>`. */
export const listViewPlugin: ViewPlugin<HTMLElement> = {
  id: 'list',
  labelKey: 'view.list',
  iconId: '1B',
  supportsMultitable: true,
  requiredCapability: 'view:list',

  mount(ctx: ViewMountContext<HTMLElement>): void {
    activePluginController?.unmount();
    activePluginController = createListViewController(ctx as ListViewMountContext);
  },

  update(ctx: ViewMountContext<HTMLElement>): void {
    activePluginController?.update(ctx as ListViewMountContext);
  },

  unmount(): void {
    activePluginController?.unmount();
    activePluginController = null;
  },
};

export default listViewPlugin;
