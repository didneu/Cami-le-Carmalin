/**
 * @file src/ui-kit/field.ts
 * @description Primitive Field DOM pur TypeScript (<= 280 lignes)
 *   du socle UI-Kit de « Cami le Carmalin » (REGLES_UI_UX.md §2.6, §3.3, §4.2).
 */

export type FieldControlKind =
  | 'text' | 'textarea' | 'number' | 'date' | 'time' | 'select' | 'checkbox' | 'switch';

export type FieldValue = string | boolean;

export interface FieldSelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface FieldProps {
  readonly id?: string;
  readonly name?: string;
  readonly label: string;
  readonly control?: FieldControlKind;
  readonly value?: string | number | boolean | null;
  readonly placeholder?: string;
  readonly helpText?: string;
  readonly error?: string | null;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly readOnly?: boolean;
  readonly rows?: number;
  readonly min?: number | string;
  readonly max?: number | string;
  readonly step?: number | string;
  readonly options?: readonly FieldSelectOption[];
  readonly className?: string;
  readonly doc?: Document;
  readonly onChange?: (value: FieldValue, event: Event) => void;
  readonly onInput?: (value: FieldValue, event: Event) => void;
}

export type FieldControlElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export interface FieldController {
  readonly element: HTMLDivElement;
  readonly control: FieldControlElement;
  getValue(): FieldValue;
  setValue(value: string | number | boolean | null | undefined): void;
  setError(message: string | null): void;
  setDisabled(disabled: boolean): void;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
}

let fieldIdSequence = 0;

function resolveFieldId(props: FieldProps): string {
  if (typeof props.id === 'string' && props.id.trim().length > 0) return props.id.trim();
  fieldIdSequence += 1;
  const base = typeof props.name === 'string' && props.name.trim().length > 0
    ? props.name.trim().replace(/[^A-Za-z0-9_-]+/g, '-') : 'input';
  return `cami-field-${base}-${fieldIdSequence}`;
}

export function createField(props: FieldProps): FieldController {
  const maybeDoc = props.doc ?? (typeof document !== 'undefined' ? document : null);
  if (!maybeDoc) throw new Error('createField requiert un Document actif.');
  const activeDoc: Document = maybeDoc;

  const kind: FieldControlKind = props.control ?? 'text';
  const fieldId = resolveFieldId(props);
  const helpId = props.helpText && props.helpText.trim().length > 0 ? `${fieldId}-help` : null;
  const errorId = `${fieldId}-error`;

  const element = activeDoc.createElement('div') as HTMLDivElement;
  element.className = 'cami-field';
  element.setAttribute('data-field-control', kind);
  if (props.className) {
    for (const t of props.className.trim().split(/\s+/).filter(Boolean)) element.classList.add(t);
  }

  const labelEl = activeDoc.createElement('label') as HTMLLabelElement;
  labelEl.className = 'cami-field-label';
  labelEl.setAttribute('for', fieldId);
  const labelText = activeDoc.createElement('span');
  labelText.textContent = props.label;
  labelEl.appendChild(labelText);
  if (props.required) {
    const reqMark = activeDoc.createElement('span');
    reqMark.className = 'cami-field-required';
    reqMark.setAttribute('aria-hidden', 'true');
    reqMark.textContent = '*';
    labelEl.appendChild(reqMark);
  }

  let controlEl: FieldControlElement;
  if (kind === 'textarea') {
    const ta = activeDoc.createElement('textarea') as HTMLTextAreaElement;
    ta.className = 'cami-field-control';
    if (typeof props.rows === 'number' && props.rows > 0) ta.setAttribute('rows', String(Math.round(props.rows)));
    if (props.placeholder) ta.setAttribute('placeholder', props.placeholder);
    controlEl = ta;
  } else if (kind === 'select') {
    const sel = activeDoc.createElement('select') as HTMLSelectElement;
    sel.className = 'cami-field-control';
    for (const opt of props.options ?? []) {
      const optEl = activeDoc.createElement('option') as HTMLOptionElement;
      optEl.value = opt.value;
      optEl.setAttribute('value', opt.value);
      optEl.textContent = opt.label;
      if (opt.disabled) { optEl.disabled = true; optEl.setAttribute('disabled', ''); }
      sel.appendChild(optEl);
    }
    controlEl = sel;
  } else {
    const inp = activeDoc.createElement('input') as HTMLInputElement;
    if (kind === 'switch') {
      inp.type = 'checkbox'; inp.setAttribute('type', 'checkbox');
      inp.setAttribute('role', 'switch'); inp.className = 'cami-field-switch';
    } else if (kind === 'checkbox') {
      inp.type = 'checkbox'; inp.setAttribute('type', 'checkbox');
      inp.className = 'cami-field-checkbox';
    } else {
      inp.type = kind; inp.setAttribute('type', kind);
      inp.className = 'cami-field-control';
    }
    if (props.placeholder && kind !== 'checkbox' && kind !== 'switch') inp.setAttribute('placeholder', props.placeholder);
    if (props.min !== undefined) inp.setAttribute('min', String(props.min));
    if (props.max !== undefined) inp.setAttribute('max', String(props.max));
    if (props.step !== undefined) inp.setAttribute('step', String(props.step));
    controlEl = inp;
  }

  controlEl.id = fieldId;
  controlEl.setAttribute('id', fieldId);
  if (props.name) { controlEl.name = props.name; controlEl.setAttribute('name', props.name); }
  if (props.required) { controlEl.setAttribute('required', ''); controlEl.setAttribute('aria-required', 'true'); }
  if (props.readOnly) { controlEl.setAttribute('readonly', ''); controlEl.setAttribute('aria-readonly', 'true'); }

  if (kind === 'checkbox' || kind === 'switch') {
    const row = activeDoc.createElement('div');
    row.className = 'cami-field-check-row';
    row.appendChild(controlEl);
    row.appendChild(labelEl);
    element.appendChild(row);
  } else {
    element.appendChild(labelEl);
    element.appendChild(controlEl);
  }

  if (helpId && props.helpText) {
    const helpEl = activeDoc.createElement('span') as HTMLSpanElement;
    helpEl.className = 'cami-field-help';
    helpEl.id = helpId;
    helpEl.setAttribute('id', helpId);
    helpEl.textContent = props.helpText;
    element.appendChild(helpEl);
  }

  let errorEl: HTMLSpanElement | null = null;
  let currentError: string | null = null;

  function syncDescribedBy(): void {
    const ids: string[] = [];
    if (helpId) ids.push(helpId);
    if (currentError) ids.push(errorId);
    if (ids.length > 0) controlEl.setAttribute('aria-describedby', ids.join(' '));
    else controlEl.removeAttribute('aria-describedby');
  }

  function syncSwitchAria(): void {
    if (kind === 'switch') {
      controlEl.setAttribute('aria-checked', (controlEl as HTMLInputElement).checked ? 'true' : 'false');
    }
  }

  function getValue(): FieldValue {
    if (kind === 'checkbox' || kind === 'switch') return Boolean((controlEl as HTMLInputElement).checked);
    return String(controlEl.value ?? '');
  }

  function setValue(value: string | number | boolean | null | undefined): void {
    if (kind === 'checkbox' || kind === 'switch') {
      const checked = Boolean(value);
      (controlEl as HTMLInputElement).checked = checked;
      if (checked) controlEl.setAttribute('checked', ''); else controlEl.removeAttribute('checked');
      syncSwitchAria();
      return;
    }
    const strVal = value === null || value === undefined ? '' : String(value);
    controlEl.value = strVal;
    if (kind === 'select') {
      for (const child of Array.from(controlEl.childNodes)) {
        if (child.nodeType === 1) {
          const opt = child as HTMLOptionElement;
          const isMatch = (opt.getAttribute('value') ?? opt.value) === strVal;
          opt.selected = isMatch;
          if (isMatch) opt.setAttribute('selected', ''); else opt.removeAttribute('selected');
        }
      }
    }
  }

  function setError(message: string | null): void {
    const normalized = typeof message === 'string' && message.trim().length > 0 ? message.trim() : null;
    currentError = normalized;
    if (normalized) {
      controlEl.setAttribute('aria-invalid', 'true');
      if (!errorEl) {
        errorEl = activeDoc.createElement('span') as HTMLSpanElement;
        errorEl.className = 'cami-field-error';
        errorEl.id = errorId;
        errorEl.setAttribute('id', errorId);
        errorEl.setAttribute('role', 'alert');
        element.appendChild(errorEl);
      }
      errorEl.textContent = normalized;
    } else {
      controlEl.removeAttribute('aria-invalid');
      if (errorEl) {
        if (errorEl.parentNode) errorEl.parentNode.removeChild(errorEl);
        errorEl = null;
      }
    }
    syncDescribedBy();
  }

  function setDisabled(disabled: boolean): void {
    const isDis = Boolean(disabled);
    controlEl.disabled = isDis;
    if (isDis) controlEl.setAttribute('disabled', ''); else controlEl.removeAttribute('disabled');
  }

  let listenersAttached = false;
  const onChangeHandler = (ev: Event): void => { syncSwitchAria(); props.onChange?.(getValue(), ev); };
  const onInputHandler = (ev: Event): void => { syncSwitchAria(); props.onInput?.(getValue(), ev); };

  function attachListeners(): void {
    if (listenersAttached) return;
    controlEl.addEventListener('change', onChangeHandler);
    if (props.onInput) controlEl.addEventListener('input', onInputHandler);
    listenersAttached = true;
  }

  function detachListeners(): void {
    if (!listenersAttached) return;
    controlEl.removeEventListener('change', onChangeHandler);
    if (props.onInput) controlEl.removeEventListener('input', onInputHandler);
    listenersAttached = false;
  }

  setValue(props.value ?? (kind === 'checkbox' || kind === 'switch' ? false : ''));
  setDisabled(Boolean(props.disabled));
  setError(props.error ?? null);
  attachListeners();

  return {
    get element(): HTMLDivElement { return element; },
    get control(): FieldControlElement { return controlEl; },
    getValue, setValue, setError, setDisabled,
    mount(container: HTMLElement | DocumentFragment): void { attachListeners(); container.appendChild(element); },
    unmount(): void { detachListeners(); if (element.parentNode) element.parentNode.removeChild(element); },
  };
}
