/**
 * @file src/ui-kit/badge.ts
 * @description Primitive Badge DOM pur TypeScript (<= 220 lignes)
 *   du socle UI-Kit de « Cami le Carmalin » (REGLES_UI.md §2.4, §2.6).
 *   - Déclinaisons : status (8 statuts), priority (5 niveaux), state (États personnalisés),
 *     recurrence (icône SVG standard/exception), counter, scope (4 portées) et tier (4 étages).
 *   - Cycle mount() / unmount() strict et idempotent, zéro couleur codée en dur.
 */

import type {
  CarnetToneId,
  PriorityCode,
  SettingsScopeId,
  SystemStatusCode,
} from '../contracts/core.ts';
import type { LicenseTier } from '../contracts/entitlements.ts';
import { createRecurrenceIconSvg } from '../theme/icons.ts';
import { i18n } from '../i18n/i18n.ts';

export type BadgeKind =
  | 'status'
  | 'priority'
  | 'state'
  | 'recurrence'
  | 'counter'
  | 'scope'
  | 'tier';

export interface StatusBadgeProps {
  readonly kind: 'status';
  readonly status: SystemStatusCode;
  readonly className?: string;
}

export interface PriorityBadgeProps {
  readonly kind: 'priority';
  readonly priority: PriorityCode;
  readonly className?: string;
}

export interface StateBadgeProps {
  readonly kind: 'state';
  readonly label: string;
  readonly toneId?: CarnetToneId;
  readonly className?: string;
}

export interface RecurrenceBadgeProps {
  readonly kind: 'recurrence';
  readonly isException?: boolean;
  readonly label?: string;
  readonly className?: string;
}

export interface CounterBadgeProps {
  readonly kind: 'counter';
  readonly count: number;
  readonly hideWhenZero?: boolean;
  readonly label?: string;
  readonly className?: string;
}

export interface ScopeBadgeProps {
  readonly kind: 'scope';
  readonly scope: SettingsScopeId;
  readonly carnetName?: string;
  readonly className?: string;
}

export interface TierBadgeProps {
  readonly kind: 'tier';
  readonly tier: LicenseTier;
  readonly className?: string;
}

export type BadgeProps =
  | StatusBadgeProps
  | PriorityBadgeProps
  | StateBadgeProps
  | RecurrenceBadgeProps
  | CounterBadgeProps
  | ScopeBadgeProps
  | TierBadgeProps;

export interface BadgeController {
  readonly element: HTMLSpanElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  update(nextProps: BadgeProps): void;
}

export function createBadge(props: BadgeProps): BadgeController {
  const doc = typeof document !== 'undefined' ? document : null;
  if (!doc) {
    throw new Error('createBadge requiert un Document actif.');
  }
  const activeDoc: Document = doc;

  const element = activeDoc.createElement('span') as HTMLSpanElement;

  function render(p: BadgeProps): void {
    element.className = 'cami-badge';
    element.classList.add(`cami-badge--${p.kind}`);

    if (p.className) {
      const tokens = p.className.trim().split(/\s+/).filter(Boolean);
      for (const token of tokens) {
        element.classList.add(token);
      }
    }

    element.removeAttribute('data-status');
    element.removeAttribute('data-priority');
    element.removeAttribute('data-carnet-tone');
    element.removeAttribute('data-scope');
    element.removeAttribute('data-tier');
    element.removeAttribute('title');
    element.removeAttribute('aria-label');
    element.style.display = '';
    element.replaceChildren();

    switch (p.kind) {
      case 'status': {
        element.setAttribute('data-status', p.status);
        element.textContent = i18n.t(`status.${p.status}`);
        break;
      }

      case 'priority': {
        element.setAttribute('data-priority', p.priority);
        element.textContent = i18n.t(`priority.${p.priority}`);
        break;
      }

      case 'state': {
        if (p.toneId) {
          element.setAttribute('data-carnet-tone', p.toneId);
        }
        element.textContent = p.label;
        break;
      }

      case 'recurrence': {
        const isEx = Boolean(p.isException);
        const tooltip = isEx ? 'occurrence modifiée' : 'élément récurrent';
        element.setAttribute('title', tooltip);
        element.setAttribute('aria-label', tooltip);
        element.appendChild(
          createRecurrenceIconSvg(isEx, {
            title: tooltip,
            ariaLabel: tooltip,
            doc: activeDoc,
          })
        );
        if (p.label) {
          const textSpan = activeDoc.createElement('span');
          textSpan.textContent = p.label;
          element.appendChild(textSpan);
        }
        break;
      }

      case 'counter': {
        if (p.hideWhenZero && p.count === 0) {
          element.style.display = 'none';
        }
        const text = p.label ? `${p.count} ${p.label}` : String(p.count);
        element.textContent = text;
        break;
      }

      case 'scope': {
        element.setAttribute('data-scope', p.scope);
        if (p.scope === 'carnet') {
          element.textContent = i18n.t('scope.carnet', { name: p.carnetName ?? '' });
        } else {
          element.textContent = i18n.t(`scope.${p.scope}`);
        }
        break;
      }

      case 'tier': {
        element.setAttribute('data-tier', p.tier);
        const translated = i18n.t(`tier.${p.tier}`);
        const fallback = p.tier.charAt(0).toUpperCase() + p.tier.slice(1);
        element.textContent = translated && translated !== `tier.${p.tier}` ? translated : fallback;
        break;
      }
    }
  }

  render(props);

  return {
    get element(): HTMLSpanElement {
      return element;
    },
    mount(container: HTMLElement | DocumentFragment): void {
      container.appendChild(element);
    },
    unmount(): void {
      if (element.parentNode) {
        element.parentNode.removeChild(element);
      }
    },
    update(nextProps: BadgeProps): void {
      render(nextProps);
    },
  };
}
