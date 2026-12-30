/**
 * @file src/views/list/listViewEmptyState.ts
 * @description Rendu DOM des 5 états vides strictement distincts `G.3` de la Vue Liste.
 */

import type { I18nContract } from '../../contracts/workers.ts';
import { createTrashIconSvg } from '../../theme/icons.ts';
import { createButton, type ButtonController } from '../../ui-kit/button.ts';
import { mkEl } from '../../ui-kit/domUtils.ts';
import type { ListEmptyStateKind } from './listViewWbsHelpers.ts';

/** Dépendances injectées par `createListViewController` pour rendre l'état vide `G.3`. */
export interface RenderEmptyStateParams {
  readonly doc: Document;
  readonly i18nSvc: I18nContract;
  readonly host: HTMLElement;
  readonly kind: ListEmptyStateKind;
  readonly readOnly: boolean;
  readonly hasActiveFilters: boolean;
  readonly hiddenByDefaultsCount: number;
  readonly trackButton: (ctrl: ButtonController, parent: HTMLElement) => void;
  readonly onBackToCarnet?: () => void;
  readonly onResetFilters?: () => void;
  readonly onShowHiddenDefaults?: () => void;
  readonly onFocusQuickCreate: () => void;
}

function makeActionButton(
  doc: Document,
  label: string,
  actionId: string,
  variant: 'primary' | 'neutral' | 'ghost',
  onClick: () => void
): ButtonController {
  const btn = createButton({
    label,
    variant,
    labelMode: 'text_only',
    doc,
    onClick,
  });
  btn.element.setAttribute('data-empty-action', actionId);
  return btn;
}

/** Rend l'un des 5 états vides strictement distincts `G.3`. */
export function renderListEmptyState(params: RenderEmptyStateParams): void {
  const { doc, i18nSvc, host, kind, trackButton } = params;
  const box = mkEl(doc, 'div', 'cami-empty-state cami-list-empty');
  box.setAttribute('data-empty-state', kind);
  box.setAttribute('role', 'status');

  const titleEl = mkEl(doc, 'h2', 'cami-empty-state-title');
  const descEl = mkEl(doc, 'p', 'cami-empty-state-desc');
  const actionsEl = mkEl(doc, 'div', 'cami-list-empty-actions');

  if (kind === 'trash_empty') {
    box.appendChild(createTrashIconSvg({ sizePx: 28, doc }));
    titleEl.textContent = i18nSvc.t('empty.trash_elements');
    descEl.textContent = i18nSvc.t('empty.trash_hint');
    trackButton(
      makeActionButton(
        doc,
        i18nSvc.t('listView.back_to_carnet'),
        'back_to_carnet',
        'primary',
        () => params.onBackToCarnet?.()
      ),
      actionsEl
    );
    if (params.hasActiveFilters) {
      trackButton(
        makeActionButton(
          doc,
          i18nSvc.t('empty.reset_filters'),
          'reset_filters',
          'ghost',
          () => params.onResetFilters?.()
        ),
        actionsEl
      );
    }
  } else if (kind === 'filtered_empty') {
    titleEl.textContent = i18nSvc.t('empty.filtered_elements');
    trackButton(
      makeActionButton(
        doc,
        i18nSvc.t('empty.reset_filters'),
        'reset_filters',
        'primary',
        () => params.onResetFilters?.()
      ),
      actionsEl
    );
  } else if (kind === 'hidden_by_defaults') {
    titleEl.textContent = i18nSvc.t('empty.hidden_by_defaults');
    descEl.textContent = i18nSvc.t('listView.hidden_count', {
      count: params.hiddenByDefaultsCount,
    });
    trackButton(
      makeActionButton(
        doc,
        i18nSvc.t('empty.show_hidden_defaults'),
        'show_hidden_defaults',
        'primary',
        () => params.onShowHiddenDefaults?.()
      ),
      actionsEl
    );
    if (!params.readOnly) {
      trackButton(
        makeActionButton(
          doc,
          i18nSvc.t('empty.create_element'),
          'create_element',
          'neutral',
          params.onFocusQuickCreate
        ),
        actionsEl
      );
    }
  } else if (kind === 'readonly_empty') {
    titleEl.textContent = i18nSvc.t('empty.readonly_empty');
  } else {
    titleEl.textContent = i18nSvc.t('empty.carnet_elements');
    if (!params.readOnly) {
      trackButton(
        makeActionButton(
          doc,
          i18nSvc.t('empty.create_element'),
          'create_element',
          'primary',
          params.onFocusQuickCreate
        ),
        actionsEl
      );
    }
  }

  box.appendChild(titleEl);
  if (descEl.textContent.length > 0) box.appendChild(descEl);
  if (actionsEl.childNodes.length > 0) box.appendChild(actionsEl);
  host.appendChild(box);
}
