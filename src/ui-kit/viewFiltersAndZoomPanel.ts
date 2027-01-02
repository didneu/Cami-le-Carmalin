/**
 * @file src/ui-kit/viewFiltersAndZoomPanel.ts
 * @description Panneau unifié « Affichage & Filtres » (`G.4` + `I.13` + `Q12`/`Q13`/`C3-14`/`C3-15`) :
 *   popover desktop / bottom-sheet mobile (`<= 640 px`), bloc `createZoomControlPanel`
 *   immédiatement visible dès l'ouverture, recherche 3 voies, filtres rapides V1, tris empilés et `ModalStack`.
 */

import type { DeviceZoomPrefs } from '../contracts/store.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createButton, type ButtonController } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import type { FieldController } from './field.ts';
import {
  navigationOverlayStack,
  type OverlayCloseReason,
} from './modalStack.ts';
import {
  buildAllFilterAndSortSections,
  createFiltersSection,
  type FiltersSectionBuildCtx,
} from './viewFiltersSections.ts';
import {
  cloneFiltersState,
  countActiveViewFilters,
  createDefaultViewFiltersState,
  detectSmallScreen,
  type ViewFiltersAndZoomPanelController,
  type ViewFiltersAndZoomPanelOptions,
  type ViewFiltersCategoryOption,
  type ViewFiltersDynamicMetadata,
  type ViewFiltersState,
} from './viewFiltersTypes.ts';
import {
  createZoomControlPanel,
  type ZoomControlPanelController,
} from './zoomPanelAndPinch.ts';

export {
  DEFAULT_VIEW_FILTERS,
  countActiveViewFilters,
  createDefaultViewFiltersState,
  type SearchQueryValidationResult,
  type ViewDateFilterField,
  type ViewFiltersAndZoomPanelController,
  type ViewFiltersAndZoomPanelOptions,
  type ViewFiltersCategoryGroup,
  type ViewFiltersCategoryOption,
  type ViewFiltersCustomOption,
  type ViewFiltersDateFieldOption,
  type ViewFiltersDateRange,
  type ViewFiltersDynamicMetadata,
  type ViewFiltersState,
  type ViewQuickDateFilter,
  type ViewSearchMode,
  type ViewSortBy,
  type ViewSortCriterion,
  type ViewSortDir,
} from './viewFiltersTypes.ts';

let filtersPanelSeq = 0;

/** Contrôleur accessible « Affichage & Filtres » (`G.4` + `I.13`). */
export function createViewFiltersAndZoomPanel(
  options: ViewFiltersAndZoomPanelOptions
): ViewFiltersAndZoomPanelController {
  const doc = resolveDoc(options.doc, 'createViewFiltersAndZoomPanel');
  const win = options.win ?? (typeof window !== 'undefined' ? window : null);
  const t = options.i18n ?? defaultI18n;
  const overlayStack = options.stack ?? navigationOverlayStack;
  const panelId = `cami-filters-panel-${++filtersPanelSeq}`;
  const defaultState = cloneFiltersState(
    options.defaultFilters ?? createDefaultViewFiltersState()
  );

  let state = cloneFiltersState(options.initialFilters);
  let zoomPrefs: DeviceZoomPrefs = { ...options.initialZoomPrefs };
  let enabledModules = [...options.enabledModules];
  let categories = [...(options.categoryOptions ?? [])];
  let dynamicMeta: ViewFiltersDynamicMetadata = {
    categoryGroups: options.categoryGroups,
    customStatuses: options.customStatuses,
    customPriorities: options.customPriorities,
    dateFieldOptions: options.dateFieldOptions,
    briqueFilterDescriptors: options.briqueFilterDescriptors,
    briqueSortDescriptors: options.briqueSortDescriptors,
  };
  let pinnedShortcut = Boolean(options.isZoomShortcutPinned);
  let disposed = false;

  let backdropEl: HTMLDivElement | null = null;
  let panelEl: HTMLDivElement | null = null;
  let zoomCtrl: ZoomControlPanelController | null = null;
  let panelBtns: ButtonController[] = [];
  let panelFields: FieldController[] = [];
  let panelCleanups: Array<() => void> = [];
  let pinBtnCtrl: ButtonController | null = null;

  const wrapEl = mkEl(doc, 'div', 'cami-filters-trigger-wrap') as HTMLDivElement;
  const triggerCtrl = createButton({
    label: t.t('nav.display_filters'),
    iconId: '2B',
    variant: 'neutral',
    labelMode: options.triggerLabelMode ?? 'icon_text',
    className: 'cami-filters-trigger',
    doc,
    onClick: () => {
      if (backdropEl) {
        closeInternal('close_button', true);
      } else {
        open();
      }
    },
  });
  const badgeEl = mkEl(doc, 'span', 'cami-badge cami-badge--counter cami-filters-badge');
  badgeEl.setAttribute('data-filters-badge', 'true');
  badgeEl.setAttribute('aria-hidden', 'true');
  triggerCtrl.element.setAttribute('aria-haspopup', 'dialog');
  triggerCtrl.element.setAttribute('aria-expanded', 'false');
  triggerCtrl.element.setAttribute('aria-controls', panelId);
  triggerCtrl.element.appendChild(badgeEl);
  triggerCtrl.mount(wrapEl);
  if (options.hideTrigger) {
    wrapEl.hidden = true;
  }

  function syncTriggerBadge(): void {
    const count = countActiveViewFilters(state);
    badgeEl.setAttribute('data-count', String(count));
    if (count > 0) {
      badgeEl.textContent = String(count);
      badgeEl.removeAttribute('hidden');
      triggerCtrl.element.setAttribute(
        'aria-label',
        t.t('filters.trigger_active_aria', { count })
      );
    } else {
      badgeEl.textContent = '';
      badgeEl.setAttribute('hidden', '');
      triggerCtrl.element.removeAttribute('aria-label');
    }
  }
  syncTriggerBadge();

  function emitFilters(next: ViewFiltersState): void {
    state = cloneFiltersState(next);
    syncTriggerBadge();
    options.onChange(cloneFiltersState(state));
  }

  function disposePanelChildren(): void {
    for (const fn of panelCleanups) fn();
    panelCleanups = [];
    for (const btn of panelBtns) btn.unmount();
    panelBtns = [];
    for (const fld of panelFields) fld.unmount();
    panelFields = [];
    if (zoomCtrl) {
      zoomCtrl.dispose();
      zoomCtrl = null;
    }
    pinBtnCtrl = null;
  }

  function closeInternal(reason: OverlayCloseReason, restoreFocus: boolean): void {
    if (!backdropEl) return;
    disposePanelChildren();
    if (backdropEl.parentNode) {
      backdropEl.parentNode.removeChild(backdropEl);
    }
    backdropEl = null;
    panelEl = null;
    triggerCtrl.element.setAttribute('aria-expanded', 'false');
    overlayStack.pop(panelId, reason);
    if (
      restoreFocus &&
      typeof triggerCtrl.element.focus === 'function' &&
      triggerCtrl.element.isConnected !== false
    ) {
      triggerCtrl.element.focus();
    }
    options.onClose?.(reason);
  }

  function syncPinnedShortcutUi(): void {
    if (!pinBtnCtrl) return;
    const key = pinnedShortcut ? 'filters.unpin_zoom_shortcut' : 'filters.pin_zoom_shortcut';
    pinBtnCtrl.setLabel(t.t(key));
    pinBtnCtrl.element.setAttribute('aria-pressed', pinnedShortcut ? 'true' : 'false');
    pinBtnCtrl.element.classList.toggle('cami-btn--primary', pinnedShortcut);
  }

  function renderPanelContents(panel: HTMLElement): void {
    const header = mkEl(doc, 'div', 'cami-filters-header');
    header.appendChild(mkEl(doc, 'h2', 'cami-filters-title', t.t('filters.panel_title')));
    const closeBtn = mkEl(doc, 'button', 'btn-modal-close', '×') as HTMLButtonElement;
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', t.t('modal.close_label'));
    const onCloseBtn = (): void => closeInternal('close_button', true);
    closeBtn.addEventListener('click', onCloseBtn);
    panelCleanups.push(() => closeBtn.removeEventListener('click', onCloseBtn));
    header.appendChild(closeBtn);
    panel.appendChild(header);

    const body = mkEl(doc, 'div', 'cami-filters-body');

    const zoomSec = createFiltersSection(doc, body, 'zoom', t.t('zoom.title'));
    zoomCtrl = createZoomControlPanel({
      initialPrefs: zoomPrefs,
      doc,
      i18n: t,
      onChange: (nextPrefs) => {
        zoomPrefs = { ...nextPrefs };
        options.onZoomChange({ ...zoomPrefs });
      },
    });
    zoomCtrl.mount(zoomSec);

    if (options.onTogglePinnedShortcut) {
      const pinRow = mkEl(doc, 'div', 'cami-filters-row');
      const initKey = pinnedShortcut ? 'filters.unpin_zoom_shortcut' : 'filters.pin_zoom_shortcut';
      pinBtnCtrl = createButton({
        label: t.t(initKey),
        variant: pinnedShortcut ? 'primary' : 'neutral',
        doc,
        onClick: () => {
          pinnedShortcut = !pinnedShortcut;
          syncPinnedShortcutUi();
          options.onTogglePinnedShortcut?.(pinnedShortcut);
        },
      });
      pinBtnCtrl.element.setAttribute('data-action', 'pin-zoom-shortcut');
      pinBtnCtrl.element.setAttribute('aria-pressed', pinnedShortcut ? 'true' : 'false');
      pinBtnCtrl.mount(pinRow);
      panelBtns.push(pinBtnCtrl);
      zoomSec.appendChild(pinRow);
    }

    const secCtx: FiltersSectionBuildCtx = {
      doc,
      t,
      enabledModules,
      categoryGroups: dynamicMeta.categoryGroups,
      customStatuses: dynamicMeta.customStatuses,
      customPriorities: dynamicMeta.customPriorities,
      dateFieldOptions: dynamicMeta.dateFieldOptions,
      briqueFilterDescriptors: dynamicMeta.briqueFilterDescriptors,
      briqueSortDescriptors: dynamicMeta.briqueSortDescriptors,
      getState: () => state,
      emitFilters,
      panelFields,
      panelCleanups,
      validateSearchQuery: options.validateSearchQuery,
    };

    buildAllFilterAndSortSections(secCtx, body, categories);
    panel.appendChild(body);

    const footer = mkEl(doc, 'div', 'cami-filters-footer');
    const resetBtn = createButton({
      label: t.t('filters.reset'),
      variant: 'neutral',
      doc,
      onClick: () => {
        emitFilters(defaultState);
        rebuildOpenPanel();
      },
    });
    resetBtn.element.setAttribute('data-action', 'reset-filters');
    resetBtn.mount(footer);
    panelBtns.push(resetBtn);
    panel.appendChild(footer);
  }

  function rebuildOpenPanel(): void {
    if (!panelEl) return;
    disposePanelChildren();
    panelEl.replaceChildren();
    renderPanelContents(panelEl);
  }

  function open(): void {
    if (disposed || backdropEl) return;
    const isSmall = detectSmallScreen(options.isSmallScreen, win);
    const backdropCls = isSmall
      ? 'cami-filters-backdrop cami-filters-backdrop--sheet'
      : 'cami-filters-backdrop';
    const backdrop = mkEl(doc, 'div', backdropCls) as HTMLDivElement;
    backdrop.setAttribute('data-filters-backdrop', 'true');
    backdrop.setAttribute('data-layout', isSmall ? 'bottom-sheet' : 'popover');

    const panelCls = isSmall ? 'cami-filters-panel cami-filters-sheet' : 'cami-filters-panel';
    const panel = mkEl(doc, 'div', panelCls) as HTMLDivElement;
    panel.id = panelId;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', t.t('filters.panel_title'));
    panel.setAttribute('data-layout', isSmall ? 'bottom-sheet' : 'popover');

    backdropEl = backdrop;
    panelEl = panel;
    renderPanelContents(panel);

    let pointerDownSeen = false;
    let pointerDownOnBackdrop = false;
    const onBackdropPointerDown = (ev: Event): void => {
      pointerDownSeen = true;
      pointerDownOnBackdrop = ev.target === backdrop;
    };
    const onBackdropClick = (ev: Event): void => {
      const startedInside = pointerDownSeen && !pointerDownOnBackdrop;
      pointerDownSeen = false;
      pointerDownOnBackdrop = false;
      if (ev.target === backdrop && !startedInside) {
        closeInternal('backdrop', true);
      }
    };
    backdrop.addEventListener('pointerdown', onBackdropPointerDown);
    backdrop.addEventListener('mousedown', onBackdropPointerDown);
    backdrop.addEventListener('click', onBackdropClick);
    panelCleanups.push(() => {
      backdrop.removeEventListener('pointerdown', onBackdropPointerDown);
      backdrop.removeEventListener('mousedown', onBackdropPointerDown);
      backdrop.removeEventListener('click', onBackdropClick);
    });

    backdrop.appendChild(panel);
    doc.body.appendChild(backdrop);
    triggerCtrl.element.setAttribute('aria-expanded', 'true');

    overlayStack.push({
      id: panelId,
      kind: isSmall ? 'drawer' : 'popover',
      container: backdrop,
      restoreFocusTo: triggerCtrl.element,
      onRequestClose: (reason) => closeInternal(reason, true),
    });
    const firstFocusable = panel.querySelector(
      'button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
    ) as HTMLElement | null;
    if (firstFocusable && typeof firstFocusable.focus === 'function') {
      try {
        firstFocusable.focus();
      } catch {
        /* ignore focus error */
      }
    }
    options.onOpen?.();
  }

  return {
    get triggerButton(): HTMLButtonElement {
      return triggerCtrl.element;
    },
    get element(): HTMLDivElement {
      return wrapEl;
    },
    mount(container): void {
      if (disposed) return;
      container.appendChild(wrapEl);
    },
    unmount(): void {
      disposed = true;
      closeInternal('programmatic', false);
      triggerCtrl.unmount();
      if (wrapEl.parentNode) {
        wrapEl.parentNode.removeChild(wrapEl);
      }
    },
    open,
    close(reason: OverlayCloseReason = 'programmatic'): void {
      closeInternal(reason, true);
    },
    isOpen: (): boolean => backdropEl !== null,
    getFilters: (): ViewFiltersState => cloneFiltersState(state),
    setFilters(next: ViewFiltersState): void {
      state = cloneFiltersState(next);
      syncTriggerBadge();
      rebuildOpenPanel();
    },
    getZoomPrefs: (): DeviceZoomPrefs => ({ ...zoomPrefs }),
    setZoomPrefs(next: DeviceZoomPrefs): void {
      zoomPrefs = { ...next };
      zoomCtrl?.setPrefs(zoomPrefs);
    },
    setEnabledModules(
      modules: readonly string[],
      nextCategories?: readonly ViewFiltersCategoryOption[],
      metadata?: ViewFiltersDynamicMetadata
    ): void {
      enabledModules = [...modules];
      if (nextCategories !== undefined) categories = [...nextCategories];
      if (metadata) {
        dynamicMeta = {
          categoryGroups: metadata.categoryGroups ?? dynamicMeta.categoryGroups,
          customStatuses: metadata.customStatuses ?? dynamicMeta.customStatuses,
          customPriorities: metadata.customPriorities ?? dynamicMeta.customPriorities,
          dateFieldOptions: metadata.dateFieldOptions ?? dynamicMeta.dateFieldOptions,
          briqueFilterDescriptors: metadata.briqueFilterDescriptors ?? dynamicMeta.briqueFilterDescriptors,
          briqueSortDescriptors: metadata.briqueSortDescriptors ?? dynamicMeta.briqueSortDescriptors,
        };
      }
      rebuildOpenPanel();
    },
    setPinnedShortcut(pinned: boolean): void {
      pinnedShortcut = Boolean(pinned);
      syncPinnedShortcutUi();
    },
  };
}
