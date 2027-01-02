/**
 * @file src/ui-kit/actionBar.ts
 * @description Primitive ActionBar DOM pur TypeScript (<= 340 lignes)
 *   du socle UI-Kit de « Cami le Carmalin » (REGLES_UI_UX.md §1.3, §1.4, §2.6, §5.1).
 */

import type { ButtonLabelMode } from '../contracts/core.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n } from '../i18n/i18n.ts';
import { createButton, type ButtonController, type ButtonVariant } from './button.ts';
import { resolveDoc } from './domUtils.ts';
import { navigationOverlayStack } from './modalStack.ts';

export interface ActionBarItem {
  readonly id: string;
  readonly label: string;
  readonly iconId?: string;
  readonly trashIcon?: boolean;
  readonly variant?: ButtonVariant;
  readonly requiresWrite?: boolean;
  readonly title?: string;
  readonly ariaLabel?: string;
  readonly disabled?: boolean;
  readonly onClick?: (event: Event) => void;
}

export interface ToolbarActionBarProps {
  readonly items: readonly ActionBarItem[];
  readonly readOnly?: boolean;
  readonly labelMode?: ButtonLabelMode;
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly doc?: Document;
}

export interface ToolbarActionBarController {
  readonly element: HTMLDivElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  update(nextProps: Partial<ToolbarActionBarProps>): void;
  setReadOnly(readOnly: boolean): void;
  setLabelMode(mode: ButtonLabelMode): void;
}

function mountActionButtons(
  items: readonly ActionBarItem[],
  container: HTMLElement,
  isReadOnly: boolean,
  labelMode: ButtonLabelMode,
  bucket: ButtonController[],
  activeDoc: Document,
  onAfterClick?: (id: string) => void
): void {
  for (const item of items) {
    if (isReadOnly && item.requiresWrite === true) continue;
    const btn = createButton({
      label: item.label, iconId: item.iconId, trashIcon: item.trashIcon,
      variant: item.variant ?? 'neutral', labelMode,
      title: item.title ?? item.label, ariaLabel: item.ariaLabel, disabled: item.disabled,
      doc: activeDoc,
      onClick: (ev) => { item.onClick?.(ev); onAfterClick?.(item.id); },
    });
    btn.element.setAttribute('data-action-id', item.id);
    btn.mount(container);
    bucket.push(btn);
  }
}

function clearButtonList(bucket: ButtonController[], host: HTMLElement): ButtonController[] {
  for (const btn of bucket) btn.unmount();
  host.replaceChildren();
  return [];
}

export function createToolbarActionBar(props: ToolbarActionBarProps): ToolbarActionBarController {
  const activeDoc = resolveDoc(props.doc, 'createToolbarActionBar');
  let currentProps: ToolbarActionBarProps = { ...props };
  let mountedButtons: ButtonController[] = [];
  const element = activeDoc.createElement('div') as HTMLDivElement;
  element.setAttribute('role', 'toolbar');

  function render(): void {
    mountedButtons = clearButtonList(mountedButtons, element);
    element.className = 'cami-action-bar cami-action-bar--toolbar';
    if (currentProps.className) {
      for (const t of currentProps.className.trim().split(/\s+/).filter(Boolean)) element.classList.add(t);
    }
    if (currentProps.ariaLabel) element.setAttribute('aria-label', currentProps.ariaLabel);
    mountActionButtons(currentProps.items, element, Boolean(currentProps.readOnly), currentProps.labelMode ?? 'icon_text', mountedButtons, activeDoc);
  }

  render();
  return {
    get element(): HTMLDivElement { return element; },
    mount(container: HTMLElement | DocumentFragment): void { container.appendChild(element); },
    unmount(): void { mountedButtons = clearButtonList(mountedButtons, element); if (element.parentNode) element.parentNode.removeChild(element); },
    update(nextProps: Partial<ToolbarActionBarProps>): void { currentProps = { ...currentProps, ...nextProps }; render(); },
    setReadOnly(readOnly: boolean): void { currentProps = { ...currentProps, readOnly }; render(); },
    setLabelMode(mode: ButtonLabelMode): void { currentProps = { ...currentProps, labelMode: mode }; render(); },
  };
}

export interface FixedBarState {
  readonly activeRecordId: string | null;
  readonly activeRecordTitle?: string;
  readonly expandedIds: ReadonlySet<string>;
  readonly selectedIds: ReadonlySet<string>;
}

export interface FixedContextActionBarProps {
  readonly state: FixedBarState;
  readonly readOnly?: boolean;
  readonly labelMode?: ButtonLabelMode;
  readonly individualActions?: readonly ActionBarItem[];
  readonly batchActions?: readonly ActionBarItem[];
  readonly i18nService?: I18nContract;
  readonly doc?: Document;
  readonly isModalOpen?: () => boolean;
  readonly onAction?: (actionId: string, state: FixedBarState) => void;
  readonly onStateChange?: (nextState: FixedBarState) => void;
  readonly onBackToSelection?: (state: FixedBarState) => void;
  readonly onDeactivate?: (state: FixedBarState) => void;
  readonly onClearSelection?: (state: FixedBarState) => void;
}

export interface FixedContextActionBarController {
  readonly element: HTMLDivElement;
  getState(): FixedBarState;
  setState(nextState: FixedBarState): void;
  expandRecord(recordId: string, title?: string): FixedBarState;
  collapseRecord(recordId: string): FixedBarState;
  activateRecord(recordId: string, title?: string): FixedBarState;
  deactivateRecord(): FixedBarState;
  setSelectedIds(selectedIds: ReadonlySet<string>): FixedBarState;
  clearSelection(): FixedBarState;
  setReadOnly(readOnly: boolean): void;
  setLabelMode(mode: ButtonLabelMode): void;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
}

function defaultIndividualActions(i18nSvc: I18nContract): readonly ActionBarItem[] {
  return [
    { id: 'edit', label: i18nSvc.t('action.edit'), iconId: '5B', variant: 'primary', requiresWrite: true },
    { id: 'sub_element', label: i18nSvc.t('action.add_sub_item'), iconId: '37B', variant: 'neutral', requiresWrite: true },
    { id: 'move_up', label: i18nSvc.t('action.move_up'), iconId: '35B', variant: 'ghost', requiresWrite: true },
    { id: 'move_down', label: i18nSvc.t('action.move_down'), iconId: '36B', variant: 'ghost', requiresWrite: true },
    { id: 'duplicate', label: i18nSvc.t('action.duplicate'), iconId: '72B', variant: 'neutral', requiresWrite: true },
    { id: 'transfer_ics', label: i18nSvc.t('action.transfer_ics'), iconId: '73B', variant: 'ghost', requiresWrite: false },
    { id: 'move', label: i18nSvc.t('action.move'), iconId: '38B', variant: 'ghost', requiresWrite: true },
    { id: 'archive', label: i18nSvc.t('action.archive'), iconId: '53B', variant: 'ghost', requiresWrite: true },
    { id: 'delete', label: i18nSvc.t('action.remove'), trashIcon: true, variant: 'danger', requiresWrite: true },
  ];
}

function defaultBatchActions(i18nSvc: I18nContract): readonly ActionBarItem[] {
  return [
    { id: 'export', label: i18nSvc.t('action.export'), iconId: '49B', variant: 'neutral', requiresWrite: false },
    { id: 'print', label: i18nSvc.t('action.print'), iconId: '29B', variant: 'ghost', requiresWrite: false },
    { id: 'move', label: i18nSvc.t('action.move'), iconId: '38B', variant: 'neutral', requiresWrite: true },
    { id: 'archive', label: i18nSvc.t('action.archive'), iconId: '53B', variant: 'ghost', requiresWrite: true },
    { id: 'delete', label: i18nSvc.t('action.delete'), trashIcon: true, variant: 'danger', requiresWrite: true },
  ];
}

function cloneState(s: FixedBarState): FixedBarState {
  return {
    activeRecordId: s.activeRecordId, activeRecordTitle: s.activeRecordTitle,
    expandedIds: new Set(s.expandedIds), selectedIds: new Set(s.selectedIds),
  };
}

export function createFixedContextActionBar(props: FixedContextActionBarProps): FixedContextActionBarController {
  const activeDoc = resolveDoc(props.doc, 'createFixedContextActionBar');

  const i18nSvc = props.i18nService ?? i18n;
  let currentState = cloneState(props.state);
  let currentReadOnly = Boolean(props.readOnly);
  let currentLabelMode: ButtonLabelMode = props.labelMode ?? 'icon_text';
  let mountContainer: HTMLElement | DocumentFragment | null = null;
  let mountedButtons: ButtonController[] = [];
  let keydownAttached = false;

  const element = activeDoc.createElement('div') as HTMLDivElement;
  element.setAttribute('role', 'toolbar');

  function updateCssHeight(visible: boolean): void {
    const rootStyle = activeDoc.documentElement?.style;
    if (!rootStyle) return;
    if (!visible) { rootStyle.setProperty('--cami-active-bar-height', '0px'); return; }
    const rectFn = (element as unknown as { getBoundingClientRect?: () => { height: number } }).getBoundingClientRect;
    const measured = typeof rectFn === 'function' ? Math.round(rectFn.call(element).height) : 0;
    rootStyle.setProperty('--cami-active-bar-height', measured > 0 ? `${measured}px` : '52px');
  }

  function applyState(next: FixedBarState): FixedBarState {
    currentState = cloneState(next);
    render();
    props.onStateChange?.(cloneState(currentState));
    return cloneState(currentState);
  }

  function deactivateRecord(): FixedBarState {
    if (currentState.activeRecordId === null) return cloneState(currentState);
    const next = applyState({ activeRecordId: null, activeRecordTitle: undefined, expandedIds: currentState.expandedIds, selectedIds: currentState.selectedIds });
    props.onDeactivate?.(next);
    return next;
  }

  function clearSelection(): FixedBarState {
    const next = applyState({ activeRecordId: currentState.activeRecordId, activeRecordTitle: currentState.activeRecordTitle, expandedIds: currentState.expandedIds, selectedIds: new Set() });
    props.onClearSelection?.(next);
    return next;
  }

  function makeSingleBtn(label: string, actionId: string, onClick: () => void, title?: string): ButtonController {
    const btn = createButton({ label, variant: title ? 'ghost' : 'neutral', labelMode: 'text_only', title, ariaLabel: title, doc: activeDoc, onClick });
    btn.element.setAttribute('data-action-id', actionId);
    mountedButtons.push(btn);
    return btn;
  }

  function render(): void {
    mountedButtons = clearButtonList(mountedButtons, element);
    element.className = 'cami-action-bar cami-action-bar--fixed';
    const hasActive = currentState.activeRecordId !== null;
    const selCount = currentState.selectedIds.size;

    if (!hasActive && selCount === 0) {
      element.setAttribute('hidden', '');
      element.setAttribute('data-bar-mode', 'hidden');
      element.style.display = 'none';
      if (element.parentNode) element.parentNode.removeChild(element);
      updateCssHeight(false);
      return;
    }

    element.removeAttribute('hidden');
    element.style.display = '';
    if (mountContainer && element.parentNode !== mountContainer) mountContainer.appendChild(element);

    const leftZone = activeDoc.createElement('div');
    leftZone.className = 'cami-action-bar-left';
    const actionsZone = activeDoc.createElement('div');
    actionsZone.className = 'cami-action-bar-actions';
    const rightZone = activeDoc.createElement('div');
    rightZone.className = 'cami-action-bar-right';

    if (hasActive) {
      element.setAttribute('data-bar-mode', 'active');
      if (selCount > 0) {
        makeSingleBtn(i18nSvc.t('nav.back_to_selection', { count: selCount }), 'back-to-selection', () => {
          const next = deactivateRecord();
          props.onBackToSelection?.(next);
        }).mount(leftZone);
      }
      const targetLabel = activeDoc.createElement('span');
      targetLabel.className = 'cami-action-bar-target';
      targetLabel.textContent = currentState.activeRecordTitle ?? currentState.activeRecordId ?? '';
      leftZone.appendChild(targetLabel);
      mountActionButtons(
        props.individualActions ?? defaultIndividualActions(i18nSvc), actionsZone,
        currentReadOnly, currentLabelMode, mountedButtons, activeDoc, (id) => props.onAction?.(id, cloneState(currentState))
      );
      makeSingleBtn('×', 'close-active', () => { deactivateRecord(); }, i18nSvc.t('action.close')).mount(rightZone);
    } else {
      element.setAttribute('data-bar-mode', 'selection');
      const countLabel = activeDoc.createElement('span');
      countLabel.className = 'cami-action-bar-selection-count';
      countLabel.textContent = i18nSvc.t('action.selected_count', { count: selCount });
      leftZone.appendChild(countLabel);
      mountActionButtons(
        props.batchActions ?? defaultBatchActions(i18nSvc), actionsZone,
        currentReadOnly, currentLabelMode, mountedButtons, activeDoc, (id) => props.onAction?.(id, cloneState(currentState))
      );
      makeSingleBtn('×', 'clear-selection', () => { clearSelection(); }, i18nSvc.t('action.cancel')).mount(rightZone);
    }

    element.appendChild(leftZone);
    element.appendChild(actionsZone);
    element.appendChild(rightZone);
    updateCssHeight(true);
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    if (currentState.activeRecordId === null && currentState.selectedIds.size === 0) return;
    if (
      navigationOverlayStack.getDepth() > 0 ||
      activeDoc.querySelector('.cami-modal-backdrop, .cami-modal, .cami-drawer-backdrop, .cami-popover-backdrop') ||
      props.isModalOpen?.()
    ) {
      return;
    }
    if (currentState.activeRecordId !== null) deactivateRecord();
    else clearSelection();
  };

  function toggleKeydown(attach: boolean): void {
    if (attach === keydownAttached) return;
    if (attach) activeDoc.addEventListener('keydown', onKeyDown as EventListener);
    else activeDoc.removeEventListener('keydown', onKeyDown as EventListener);
    keydownAttached = attach;
  }

  render();

  return {
    get element(): HTMLDivElement { return element; },
    getState(): FixedBarState { return cloneState(currentState); },
    setState(nextState: FixedBarState): void { currentState = cloneState(nextState); render(); },
    expandRecord(recordId: string, title?: string): FixedBarState {
      const nextExp = new Set(currentState.expandedIds);
      nextExp.add(recordId);
      return applyState({ activeRecordId: recordId, activeRecordTitle: title, expandedIds: nextExp, selectedIds: currentState.selectedIds });
    },
    collapseRecord(recordId: string): FixedBarState {
      const nextExp = new Set(currentState.expandedIds);
      nextExp.delete(recordId);
      const keepActive = currentState.activeRecordId === recordId ? null : currentState.activeRecordId;
      return applyState({ activeRecordId: keepActive, activeRecordTitle: keepActive ? currentState.activeRecordTitle : undefined, expandedIds: nextExp, selectedIds: currentState.selectedIds });
    },
    activateRecord(recordId: string, title?: string): FixedBarState {
      return applyState({ activeRecordId: recordId, activeRecordTitle: title, expandedIds: currentState.expandedIds, selectedIds: currentState.selectedIds });
    },
    deactivateRecord,
    setSelectedIds(selectedIds: ReadonlySet<string>): FixedBarState {
      return applyState({ activeRecordId: currentState.activeRecordId, activeRecordTitle: currentState.activeRecordTitle, expandedIds: currentState.expandedIds, selectedIds });
    },
    clearSelection,
    setReadOnly(readOnly: boolean): void { currentReadOnly = Boolean(readOnly); render(); },
    setLabelMode(mode: ButtonLabelMode): void { currentLabelMode = mode; render(); },
    mount(container: HTMLElement | DocumentFragment): void { mountContainer = container; toggleKeydown(true); render(); },
    unmount(): void {
      toggleKeydown(false); mountedButtons = clearButtonList(mountedButtons, element); mountContainer = null;
      if (element.parentNode) element.parentNode.removeChild(element);
      updateCssHeight(false);
    },
  };
}
