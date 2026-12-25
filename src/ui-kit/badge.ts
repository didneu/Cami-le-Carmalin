/**
 * @file src/ui-kit/badge.ts
 * @description Primitive Badge DOM pur TypeScript (<= 180 lignes, 0 multi-instructions)
 *   du socle UI-Kit de « Cami le Carmalin » (REGLES_UI_UX.md §2.4, §2.6).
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
import { resolveDoc } from './domUtils.ts';

export type BadgeKind =
  | 'status' | 'priority' | 'state' | 'recurrence' | 'counter' | 'scope' | 'tier';

interface BadgeCommonProps {
  readonly className?: string;
  readonly doc?: Document;
}

export interface StatusBadgeProps extends BadgeCommonProps {
  readonly kind: 'status';
  readonly status: SystemStatusCode;
  readonly customLabel?: string | null;
}

export interface PriorityBadgeProps extends BadgeCommonProps {
  readonly kind: 'priority';
  readonly priority: PriorityCode;
  readonly customLabel?: string | null;
}

export interface StateBadgeProps extends BadgeCommonProps {
  readonly kind: 'state';
  readonly label: string;
  readonly toneId?: CarnetToneId;
}

export interface RecurrenceBadgeProps extends BadgeCommonProps {
  readonly kind: 'recurrence';
  readonly isException?: boolean;
  readonly label?: string;
}

export interface CounterBadgeProps extends BadgeCommonProps {
  readonly kind: 'counter';
  readonly count: number;
  readonly hideWhenZero?: boolean;
  readonly label?: string;
}

export interface ScopeBadgeProps extends BadgeCommonProps {
  readonly kind: 'scope';
  readonly scope: SettingsScopeId;
  readonly carnetName?: string;
}

export interface TierBadgeProps extends BadgeCommonProps {
  readonly kind: 'tier';
  readonly tier: LicenseTier;
}

export type BadgeProps =
  | StatusBadgeProps | PriorityBadgeProps | StateBadgeProps
  | RecurrenceBadgeProps | CounterBadgeProps | ScopeBadgeProps | TierBadgeProps;

export interface BadgeController {
  readonly element: HTMLSpanElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
  update(nextProps: BadgeProps): void;
}

export function createBadge(props: BadgeProps): BadgeController {
  const activeDoc = resolveDoc(props.doc, 'createBadge');
  const element = activeDoc.createElement('span') as HTMLSpanElement;

  function render(p: BadgeProps): void {
    element.className = 'cami-badge';
    element.classList.add(`cami-badge--${p.kind}`);
    if (p.className) {
      for (const token of p.className.trim().split(/\s+/).filter(Boolean)) element.classList.add(token);
    }

    for (const attr of ['data-status', 'data-priority', 'data-carnet-tone', 'data-scope', 'data-tier', 'title', 'aria-label']) {
      element.removeAttribute(attr);
    }
    element.style.display = '';
    element.replaceChildren();

    switch (p.kind) {
      case 'status': {
        element.setAttribute('data-status', p.status);
        const custom = typeof p.customLabel === 'string' ? p.customLabel.trim() : '';
        element.textContent = custom.length > 0 ? custom : i18n.t(`status.${p.status}`);
        break;
      }
      case 'priority': {
        element.setAttribute('data-priority', p.priority);
        const custom = typeof p.customLabel === 'string' ? p.customLabel.trim() : '';
        element.textContent = custom.length > 0 ? custom : i18n.t(`priority.${p.priority}`);
        break;
      }
      case 'state': {
        if (p.toneId) element.setAttribute('data-carnet-tone', p.toneId);
        element.textContent = p.label;
        break;
      }
      case 'recurrence': {
        const isEx = Boolean(p.isException);
        const tooltip = i18n.t(isEx ? 'badge.recurrence_exception' : 'badge.recurrence_standard');
        element.setAttribute('title', tooltip);
        element.setAttribute('aria-label', tooltip);
        element.appendChild(createRecurrenceIconSvg(isEx, { title: tooltip, ariaLabel: tooltip, doc: activeDoc }));
        if (p.label) {
          const textSpan = activeDoc.createElement('span');
          textSpan.textContent = p.label;
          element.appendChild(textSpan);
        }
        break;
      }
      case 'counter': {
        if (p.hideWhenZero && p.count === 0) element.style.display = 'none';
        element.textContent = p.label ? `${p.count} ${p.label}` : String(p.count);
        break;
      }
      case 'scope': {
        element.setAttribute('data-scope', p.scope);
        element.textContent = p.scope === 'carnet'
          ? i18n.t('scope.carnet', { name: p.carnetName ?? '' })
          : i18n.t(`scope.${p.scope}`);
        break;
      }
      case 'tier': {
        element.setAttribute('data-tier', p.tier);
        const tr = i18n.t(`tier.${p.tier}`);
        element.textContent = tr && tr !== `tier.${p.tier}` ? tr : p.tier.charAt(0).toUpperCase() + p.tier.slice(1);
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
      if (element.parentNode) element.parentNode.removeChild(element);
    },
    update(nextProps: BadgeProps): void {
      render(nextProps);
    },
  };
}

export function createStatusBadge(
  status: SystemStatusCode,
  options?: { readonly customLabel?: string | null; readonly className?: string; readonly doc?: Document }
): BadgeController {
  return createBadge({ kind: 'status', status, customLabel: options?.customLabel, className: options?.className, doc: options?.doc });
}

export function createPriorityBadge(
  priority: PriorityCode,
  options?: { readonly customLabel?: string | null; readonly className?: string; readonly doc?: Document }
): BadgeController {
  return createBadge({ kind: 'priority', priority, customLabel: options?.customLabel, className: options?.className, doc: options?.doc });
}
