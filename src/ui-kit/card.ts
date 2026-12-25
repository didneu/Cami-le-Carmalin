/**
 * @file src/ui-kit/card.ts
 * @description Primitive Card DOM pur TypeScript (<= 200 lignes)
 *   du socle UI-Kit de « Cami le Carmalin » (REGLES_UI_UX.md §1.2, §1.5, §2.6).
 *   - Surface card, liseré supérieur data-carnet-tone, états interactif, sélectionné et actif.
 *   - Vignette média lazy loading (loading="lazy", decoding="async").
 *   - Cycle mount() / unmount() strict et idempotent, détachement des écouteurs.
 */

import type { CarnetToneId } from '../contracts/core.ts';
import { isSafeImageUrl, resolveDoc } from './domUtils.ts';

export interface CardProps {
  title?: string;
  subtitle?: string;
  toneId?: CarnetToneId;
  interactive?: boolean;
  hasChildActions?: boolean;
  selected?: boolean;
  active?: boolean;
  thumbnailSrc?: string;
  thumbnailAlt?: string;
  className?: string;
  doc?: Document;
  onSelect?: (event: Event) => void;
}

export interface CardController {
  readonly element: HTMLElement;
  readonly body: HTMLElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  setSelected(selected: boolean): void;
  setActive(active: boolean): void;
}

function isNestedInteractiveTarget(target: EventTarget | null, root: HTMLElement): boolean {
  let node = target as HTMLElement | null;
  while (node && node !== root) {
    const tag = typeof node.tagName === 'string' ? node.tagName.toUpperCase() : '';
    if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
      return !node.classList?.contains('cami-card-trigger');
    }
    node = node.parentNode as HTMLElement | null;
  }
  return false;
}

export function createCard(props: CardProps = {}): CardController {
  const doc = resolveDoc(props.doc, 'createCard');

  const element = doc.createElement('article') as HTMLElement;
  element.className = 'cami-card';

  if (props.className) {
    const tokens = props.className.trim().split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      element.classList.add(token);
    }
  }

  if (props.toneId) {
    element.setAttribute('data-carnet-tone', props.toneId);
  }

  let isSelected = Boolean(props.selected);
  let isActive = Boolean(props.active);

  function syncState(): void {
    if (isSelected) {
      element.setAttribute('data-selected', 'true');
      element.setAttribute('aria-selected', 'true');
      element.classList.add('cami-card--selected');
    } else {
      element.removeAttribute('data-selected');
      element.removeAttribute('aria-selected');
      element.classList.remove('cami-card--selected');
    }

    if (isActive) {
      element.setAttribute('data-active-element', 'true');
      element.setAttribute('aria-current', 'true');
    } else {
      element.removeAttribute('data-active-element');
      element.removeAttribute('aria-current');
    }
  }

  // Vignette média loading="lazy" et decoding="async" (zéro balise si vide, absente ou URL non sûre)
  if (isSafeImageUrl(props.thumbnailSrc)) {
    const img = doc.createElement('img') as HTMLImageElement;
    const cleanSrc = props.thumbnailSrc!.trim();
    const cleanAlt = props.thumbnailAlt ?? '';
    img.src = cleanSrc;
    img.alt = cleanAlt;
    img.setAttribute('src', cleanSrc);
    img.setAttribute('alt', cleanAlt);
    img.setAttribute('loading', 'lazy');
    img.setAttribute('decoding', 'async');
    img.className = 'cami-card-thumbnail';
    element.appendChild(img);
  }

  const useButtonTrigger = Boolean(props.interactive && props.hasChildActions);
  let triggerBtn: HTMLButtonElement | null = null;

  // En-tête titre / sous-titre
  if (props.title || props.subtitle) {
    const header = doc.createElement('header') as HTMLElement;
    header.className = 'cami-card-header';
    if (props.title) {
      const titleEl = doc.createElement('h3');
      titleEl.className = 'cami-card-title';
      if (useButtonTrigger) {
        triggerBtn = doc.createElement('button') as HTMLButtonElement;
        triggerBtn.type = 'button';
        triggerBtn.className = 'cami-card-trigger';
        triggerBtn.textContent = props.title;
        titleEl.appendChild(triggerBtn);
      } else {
        titleEl.textContent = props.title;
      }
      header.appendChild(titleEl);
    }
    if (props.subtitle) {
      const subtitleEl = doc.createElement('p');
      subtitleEl.className = 'cami-card-subtitle';
      subtitleEl.textContent = props.subtitle;
      header.appendChild(subtitleEl);
    }
    element.appendChild(header);
  }

  // Corps ouvert de la carte
  const body = doc.createElement('div') as HTMLElement;
  body.className = 'cami-card-body';
  element.appendChild(body);

  // Gestion de l'interactivité
  let clickHandler: ((event: Event) => void) | null = null;
  let keyHandler: ((event: KeyboardEvent) => void) | null = null;
  let triggerClickHandler: ((event: Event) => void) | null = null;
  let isListenerAttached = false;

  if (props.interactive) {
    element.classList.add('cami-card--interactive');
    if (!useButtonTrigger) {
      element.tabIndex = 0;
      element.setAttribute('role', 'button');
    }

    if (props.onSelect) {
      const onSelect = props.onSelect;
      clickHandler = (event: Event) => {
        if (useButtonTrigger && isNestedInteractiveTarget(event.target, element)) return;
        onSelect(event);
      };
      if (useButtonTrigger && triggerBtn) {
        triggerClickHandler = (event: Event) => {
          event.stopPropagation();
          onSelect(event);
        };
      } else {
        keyHandler = (event: KeyboardEvent) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onSelect(event);
          }
        };
      }
    }
  }

  function attachListeners(): void {
    if (clickHandler && !isListenerAttached) {
      element.addEventListener('click', clickHandler);
      if (keyHandler) {
        element.addEventListener('keydown', keyHandler as EventListener);
      }
      if (triggerBtn && triggerClickHandler) {
        triggerBtn.addEventListener('click', triggerClickHandler);
      }
      isListenerAttached = true;
    }
  }

  function detachListeners(): void {
    if (clickHandler && isListenerAttached) {
      element.removeEventListener('click', clickHandler);
      if (keyHandler) {
        element.removeEventListener('keydown', keyHandler as EventListener);
      }
      if (triggerBtn && triggerClickHandler) {
        triggerBtn.removeEventListener('click', triggerClickHandler);
      }
      isListenerAttached = false;
    }
  }

  syncState();
  attachListeners();

  return {
    get element(): HTMLElement {
      return element;
    },
    get body(): HTMLElement {
      return body;
    },
    mount(container: HTMLElement | DocumentFragment): void {
      attachListeners();
      container.appendChild(element);
    },
    unmount(): void {
      detachListeners();
      if (element.parentNode) {
        element.parentNode.removeChild(element);
      }
    },
    setSelected(selected: boolean): void {
      isSelected = Boolean(selected);
      syncState();
    },
    setActive(active: boolean): void {
      isActive = Boolean(active);
      syncState();
    },
  };
}
