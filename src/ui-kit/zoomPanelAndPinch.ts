/**
 * @file src/ui-kit/zoomPanelAndPinch.ts
 * @description Panneau unifié d'agrandissement dissocié & pincement tactile P1 (`<= 280` lignes).
 */

import type { DeviceZoomPrefs } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import {
  DATA_SCALE_MAX_PCT, DATA_SCALE_MIN_PCT, UI_SCALE_MAX_PCT, UI_SCALE_MIN_PCT,
  applyZoomPrefs, clampDataScalePct, clampUiScalePct, stepZoomPct,
} from '../theme/themeController.ts';
import { createButton, type ButtonController } from './button.ts';
import { createField } from './field.ts';

export interface ZoomControlPanelOptions {
  readonly initialPrefs: DeviceZoomPrefs;
  readonly onChange: (prefs: DeviceZoomPrefs) => void;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
}

export interface ZoomControlPanelController {
  readonly element: HTMLDivElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  getPrefs(): DeviceZoomPrefs;
  setPrefs(next: DeviceZoomPrefs): void;
  dispose(): void;
}

export interface DataPinchZoomOptions {
  readonly target: HTMLElement;
  readonly getPrefs: () => DeviceZoomPrefs;
  readonly onChange: (next: DeviceZoomPrefs) => void;
  readonly doc?: Document;
}

export interface DataPinchZoomHandle { detach(): void; }
interface TouchPointLike { readonly clientX?: number; readonly clientY?: number; }
interface TouchEventLike extends Event { readonly touches?: ArrayLike<TouchPointLike>; readonly cancelable: boolean; }

function resolveDoc(doc?: Document): Document {
  const active = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!active) throw new Error('zoomPanelAndPinch requiert un Document actif.');
  return active;
}

function normalizePrefs(prefs: Partial<DeviceZoomPrefs>): DeviceZoomPrefs {
  return {
    dataScalePct: clampDataScalePct(prefs.dataScalePct ?? 100),
    uiScalePct: clampUiScalePct(prefs.uiScalePct ?? 100),
    pinchEnabled: prefs.pinchEnabled ?? true,
  };
}

function touchDistance(t0: TouchPointLike, t1: TouchPointLike): number {
  return Math.hypot(Number(t1.clientX ?? 0) - Number(t0.clientX ?? 0), Number(t1.clientY ?? 0) - Number(t0.clientY ?? 0));
}

/** Attache le raccourci clavier `Ctrl+0` / `Cmd+0` pour réinitialiser le zoom à 100 %. */
export function attachZoomKeyboardShortcut(doc: Document, onReset: () => void): () => void {
  const handler = (ev: Event): void => {
    const keyEv = ev as KeyboardEvent;
    if (!(keyEv.ctrlKey || keyEv.metaKey) || keyEv.altKey) return;
    if (keyEv.key !== '0' && keyEv.code !== 'Digit0' && keyEv.code !== 'Numpad0') return;
    if (typeof keyEv.preventDefault === 'function') keyEv.preventDefault();
    onReset();
  };
  doc.addEventListener('keydown', handler);
  return () => doc.removeEventListener('keydown', handler);
}

/** Panneau unique réutilisable d'agrandissement dissocié (Modale 2 + tiroir Affichage & Filtres). */
export function createZoomControlPanel(options: ZoomControlPanelOptions): ZoomControlPanelController {
  const doc = resolveDoc(options.doc);
  const t = options.i18n ?? defaultI18n;
  let current = normalizePrefs(options.initialPrefs);
  const root = doc.createElement('div') as HTMLDivElement;
  root.className = 'cami-zoom-panel';
  root.setAttribute('data-zoom-panel', 'true');
  const titleEl = doc.createElement('h3');
  titleEl.className = 'cami-zoom-panel-title';
  titleEl.textContent = t.t('zoom.title');
  root.appendChild(titleEl);

  const mountedBtns: ButtonController[] = [];
  const cleanups: Array<() => void> = [];

  function buildRow(kind: 'data' | 'ui') {
    const isData = kind === 'data';
    const row = doc.createElement('div');
    row.className = 'cami-zoom-row';
    row.setAttribute('data-zoom-row', kind);
    const labelEl = doc.createElement('span') as HTMLSpanElement;
    labelEl.className = 'cami-zoom-row-label';
    row.appendChild(labelEl);
    const controls = doc.createElement('div');
    controls.className = 'cami-zoom-row-controls';
    const step = (delta: -1 | 1): void => {
      const nextVal = stepZoomPct(isData ? current.dataScalePct : current.uiScalePct, delta, kind);
      commit(isData ? { dataScalePct: nextVal } : { uiScalePct: nextVal }, true);
    };
    const minusBtn = createButton({
      label: '-', variant: 'neutral', ariaLabel: isData ? 'Réduire données (-5 %)' : 'Réduire interface (-5 %)', onClick: () => step(-1),
    });
    minusBtn.element.setAttribute('data-zoom-step', `${kind}-minus`);
    minusBtn.mount(controls);

    const inputEl = doc.createElement('input') as HTMLInputElement;
    inputEl.type = 'number';
    inputEl.setAttribute('type', 'number');
    inputEl.className = 'cami-field-control cami-zoom-input';
    inputEl.setAttribute('min', String(isData ? DATA_SCALE_MIN_PCT : UI_SCALE_MIN_PCT));
    inputEl.setAttribute('max', String(isData ? DATA_SCALE_MAX_PCT : UI_SCALE_MAX_PCT));
    inputEl.setAttribute('step', '1');
    inputEl.setAttribute('data-zoom-input', kind);
    inputEl.setAttribute('aria-label', isData ? 'Pourcentage données' : 'Pourcentage interface');
    const validateInput = (): void => {
      const parsed = Number.parseFloat(String(inputEl.value).trim());
      if (!Number.isFinite(parsed)) { syncUi(); return; }
      const clamped = isData ? clampDataScalePct(parsed) : clampUiScalePct(parsed);
      commit(isData ? { dataScalePct: clamped } : { uiScalePct: clamped }, true);
    };
    const onInputKey = (ev: Event): void => {
      if ((ev as KeyboardEvent).key !== 'Enter') return;
      if (typeof (ev as KeyboardEvent).preventDefault === 'function') (ev as KeyboardEvent).preventDefault();
      validateInput();
    };
    inputEl.addEventListener('change', validateInput);
    inputEl.addEventListener('blur', validateInput);
    inputEl.addEventListener('keydown', onInputKey);
    cleanups.push(() => {
      inputEl.removeEventListener('change', validateInput);
      inputEl.removeEventListener('blur', validateInput);
      inputEl.removeEventListener('keydown', onInputKey);
    });
    controls.appendChild(inputEl);
    const pctSuffix = doc.createElement('span');
    pctSuffix.className = 'cami-zoom-unit';
    pctSuffix.textContent = '%';
    controls.appendChild(pctSuffix);

    const plusBtn = createButton({
      label: '+', variant: 'neutral', ariaLabel: isData ? 'Agrandir données (+5 %)' : 'Agrandir interface (+5 %)', onClick: () => step(1),
    });
    plusBtn.element.setAttribute('data-zoom-step', `${kind}-plus`);
    plusBtn.mount(controls);
    mountedBtns.push(minusBtn, plusBtn);
    row.appendChild(controls);
    root.appendChild(row);
    return { labelEl, inputEl, minusBtn, plusBtn };
  }

  const dataRow = buildRow('data');
  const uiRow = buildRow('ui');
  const pinchField = createField({
    name: 'pinch_zoom_enabled', label: t.t('zoom.pinch_toggle'), control: 'switch',
    value: current.pinchEnabled, doc, onChange: (val) => commit({ pinchEnabled: Boolean(val) }, true),
  });
  pinchField.control.setAttribute('data-zoom-pinch-toggle', 'true');
  pinchField.mount(root);
  const resetBtn = createButton({
    label: t.t('zoom.reset'), variant: 'neutral', onClick: () => commit({ dataScalePct: 100, uiScalePct: 100 }, true),
  });
  resetBtn.element.setAttribute('data-zoom-reset', 'true');
  resetBtn.mount(root);
  mountedBtns.push(resetBtn);

  function syncUi(): void {
    dataRow.labelEl.textContent = t.t('zoom.data_label', { pct: current.dataScalePct });
    dataRow.inputEl.value = String(current.dataScalePct);
    dataRow.minusBtn.setDisabled(current.dataScalePct <= DATA_SCALE_MIN_PCT);
    dataRow.plusBtn.setDisabled(current.dataScalePct >= DATA_SCALE_MAX_PCT);
    uiRow.labelEl.textContent = t.t('zoom.ui_label', { pct: current.uiScalePct });
    uiRow.inputEl.value = String(current.uiScalePct);
    uiRow.minusBtn.setDisabled(current.uiScalePct <= UI_SCALE_MIN_PCT);
    uiRow.plusBtn.setDisabled(current.uiScalePct >= UI_SCALE_MAX_PCT);
    pinchField.setValue(current.pinchEnabled);
  }

  function commit(patch: Partial<DeviceZoomPrefs>, emit: boolean): void {
    current = normalizePrefs({ ...current, ...patch });
    applyZoomPrefs(current, doc);
    syncUi();
    if (emit) options.onChange({ ...current });
  }
  syncUi();

  return {
    get element(): HTMLDivElement { return root; },
    mount(container): void { container.appendChild(root); },
    unmount(): void { if (root.parentNode) root.parentNode.removeChild(root); },
    getPrefs: (): DeviceZoomPrefs => ({ ...current }),
    setPrefs(next: DeviceZoomPrefs): void { commit(next, false); },
    dispose(): void {
      for (const fn of cleanups) fn();
      for (const btn of mountedBtns) btn.unmount();
      pinchField.unmount();
      if (root.parentNode) root.parentNode.removeChild(root);
    },
  };
}

/** Geste tactile 2 doigts (`touches.length === 2`, si `pinchEnabled`) sur `dataScalePct` uniquement. */
export function attachDataPinchZoom(options: DataPinchZoomOptions): DataPinchZoomHandle {
  const doc = resolveDoc(options.doc);
  let active = false;
  let startDistance = 0;
  let startScalePct = 100;
  let pillEl: HTMLDivElement | null = null;

  function showPill(pct: number): void {
    if (!pillEl) {
      pillEl = doc.createElement('div') as HTMLDivElement;
      pillEl.className = 'cami-zoom-pinch-pill';
      pillEl.setAttribute('role', 'status');
      pillEl.setAttribute('aria-live', 'polite');
      doc.body.appendChild(pillEl);
    }
    pillEl.textContent = `${pct} %`;
  }
  function hidePill(): void {
    if (pillEl?.parentNode) pillEl.parentNode.removeChild(pillEl);
    pillEl = null;
  }

  const onTouchStart = (ev: Event): void => {
    const te = ev as TouchEventLike;
    const prefs = options.getPrefs();
    if (!prefs.pinchEnabled || !te.touches || te.touches.length !== 2) return;
    const dist = touchDistance(te.touches[0], te.touches[1]);
    if (dist <= 0) return;
    active = true;
    startDistance = dist;
    startScalePct = clampDataScalePct(prefs.dataScalePct);
    showPill(startScalePct);
  };
  const onTouchMove = (ev: Event): void => {
    const te = ev as TouchEventLike;
    if (!active) return;
    const prefs = options.getPrefs();
    if (!prefs.pinchEnabled || !te.touches || te.touches.length !== 2) { active = false; hidePill(); return; }
    if (te.cancelable && typeof te.preventDefault === 'function') te.preventDefault();
    const dist = touchDistance(te.touches[0], te.touches[1]);
    if (dist <= 0 || startDistance <= 0) return;
    const nextDataPct = clampDataScalePct(startScalePct * (dist / startDistance));
    showPill(nextDataPct);
    const nextPrefs: DeviceZoomPrefs = { dataScalePct: nextDataPct, uiScalePct: prefs.uiScalePct, pinchEnabled: prefs.pinchEnabled };
    applyZoomPrefs(nextPrefs, doc);
    options.onChange(nextPrefs);
  };
  const onTouchEnd = (ev: Event): void => {
    const te = ev as TouchEventLike;
    if (active && (!te.touches || te.touches.length < 2)) { active = false; hidePill(); }
  };

  options.target.addEventListener('touchstart', onTouchStart);
  options.target.addEventListener('touchmove', onTouchMove);
  options.target.addEventListener('touchend', onTouchEnd);
  options.target.addEventListener('touchcancel', onTouchEnd);
  return {
    detach(): void {
      active = false;
      hidePill();
      options.target.removeEventListener('touchstart', onTouchStart);
      options.target.removeEventListener('touchmove', onTouchMove);
      options.target.removeEventListener('touchend', onTouchEnd);
      options.target.removeEventListener('touchcancel', onTouchEnd);
    },
  };
}
