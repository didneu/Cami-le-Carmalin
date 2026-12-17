/**
 * @file src/ui-kit/button.ts
 * @description Primitive Button DOM pur TypeScript (<= 220 lignes)
 *   du socle UI-Kit de « Cami le Carmalin » (REGLES_UI.md §2.4, §2.6).
 *   - Style 3D biseauté WCAG AA (zéro couleur en dur, zéro scale(), zéro innerHTML non échappé)
 *   - Variantes : neutral, primary, success, danger, ghost, icon-only
 *   - Contrôle d'affichage ButtonLabelMode (icon_text, icon_only, text_only)
 *   - Cycle de vie mount() / unmount() strict avec nettoyage des écouteurs.
 */

import type { ButtonLabelMode } from '../contracts/core.ts';
import { createIconSvg, createTrashIconSvg } from '../theme/icons.ts';

export type ButtonVariant = 'neutral' | 'primary' | 'success' | 'danger' | 'ghost' | 'icon-only';

export interface ButtonProps {
  label: string;
  variant?: ButtonVariant;
  iconId?: string;
  trashIcon?: boolean;
  labelMode?: ButtonLabelMode;
  type?: 'button' | 'submit' | 'reset';
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  id?: string;
  onClick?: (event: Event) => void;
}

export interface ButtonController {
  readonly element: HTMLButtonElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  setLoading(loading: boolean): void;
  setDisabled(disabled: boolean): void;
  setLabel(text: string): void;
  setLabelMode(mode: ButtonLabelMode): void;
}

export function createButton(props: ButtonProps): ButtonController {
  const doc = typeof document !== 'undefined' ? document : null;
  if (!doc) {
    throw new Error('createButton requiert un Document actif.');
  }
  const activeDoc: Document = doc;

  const element = activeDoc.createElement('button') as HTMLButtonElement;
  element.type = props.type ?? 'button';

  if (props.id) {
    element.id = props.id;
  }

  let currentLabel = props.label;
  let currentLabelMode: ButtonLabelMode = props.labelMode ?? 'icon_text';
  let currentDisabled = Boolean(props.disabled);
  let currentLoading = Boolean(props.loading);
  let isListenerAttached = false;

  const clickHandler = props.onClick
    ? (event: Event) => {
        if (!currentDisabled && !currentLoading && props.onClick) {
          props.onClick(event);
        }
      }
    : null;

  function attachListener(): void {
    if (clickHandler && !isListenerAttached) {
      element.addEventListener('click', clickHandler);
      isListenerAttached = true;
    }
  }

  function detachListener(): void {
    if (clickHandler && isListenerAttached) {
      element.removeEventListener('click', clickHandler);
      isListenerAttached = false;
    }
  }

  function updateClasses(): void {
    element.className = 'cami-btn';
    const variant = props.variant ?? 'neutral';

    if (variant === 'icon-only' || currentLabelMode === 'icon_only') {
      element.classList.add('cami-btn--icon-only');
    }
    if (variant === 'primary') {
      element.classList.add('cami-btn--primary');
    } else if (variant === 'success') {
      element.classList.add('cami-btn--success');
    } else if (variant === 'danger') {
      element.classList.add('cami-btn--danger');
    } else if (variant === 'ghost') {
      element.classList.add('cami-btn--ghost');
    }

    if (props.className) {
      const tokens = props.className.trim().split(/\s+/).filter(Boolean);
      for (const token of tokens) {
        element.classList.add(token);
      }
    }
  }

  function syncState(): void {
    if (currentLoading) {
      element.setAttribute('aria-busy', 'true');
      element.disabled = true;
    } else {
      element.removeAttribute('aria-busy');
      element.disabled = currentDisabled;
    }
  }

  function renderContent(): void {
    updateClasses();

    const isIconOnly = props.variant === 'icon-only' || currentLabelMode === 'icon_only';
    const isTextOnly = currentLabelMode === 'text_only';
    const hasIcon = Boolean(props.trashIcon || props.iconId);

    const accessibleText = props.ariaLabel ?? props.title ?? currentLabel;

    if (isIconOnly) {
      element.setAttribute('title', accessibleText);
      element.setAttribute('aria-label', accessibleText);
    } else {
      if (props.ariaLabel) {
        element.setAttribute('aria-label', props.ariaLabel);
      } else {
        element.removeAttribute('aria-label');
      }
      if (props.title) {
        element.setAttribute('title', props.title);
      } else {
        element.removeAttribute('title');
      }
    }

    element.replaceChildren();

    const shouldShowIcon = !isTextOnly && hasIcon;
    const shouldShowText = isTextOnly || !isIconOnly || !hasIcon;

    if (shouldShowIcon) {
      if (props.trashIcon) {
        element.appendChild(createTrashIconSvg({ doc: activeDoc }));
      } else if (props.iconId) {
        element.appendChild(createIconSvg(props.iconId, { doc: activeDoc }));
      }
    }

    if (shouldShowText) {
      const labelSpan = activeDoc.createElement('span');
      labelSpan.className = 'cami-btn-label';
      labelSpan.textContent = currentLabel;
      element.appendChild(labelSpan);
    }

    syncState();
  }

  renderContent();
  attachListener();

  return {
    get element(): HTMLButtonElement {
      return element;
    },
    mount(container: HTMLElement | DocumentFragment): void {
      attachListener();
      container.appendChild(element);
    },
    unmount(): void {
      detachListener();
      if (element.parentNode) {
        element.parentNode.removeChild(element);
      }
    },
    setLoading(loading: boolean): void {
      currentLoading = Boolean(loading);
      syncState();
    },
    setDisabled(disabled: boolean): void {
      currentDisabled = Boolean(disabled);
      syncState();
    },
    setLabel(text: string): void {
      currentLabel = text;
      renderContent();
    },
    setLabelMode(mode: ButtonLabelMode): void {
      currentLabelMode = mode;
      renderContent();
    },
  };
}
