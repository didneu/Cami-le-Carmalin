/**
 * @file src/ui-kit/carnetsHubScreen.ts
 * @description Vue « Mes Carnets » affichée dès qu'au moins 1 Carnet existe et que
 *   l'utilisateur ouvre `☰ → Mes Carnets` : liste cliquable de tous les Carnets
 *   (ouverture directe, réglages du Carnet, création guidée `+ Nouveau Carnet` et
 *   accès rapide Sauvegarde / Restauration `.zip`).
 */

import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createIconSvg } from '../theme/icons.ts';
import { createButton, type ButtonController } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import type { HeaderCarnetSummary } from './headerOptionM1.ts';

export interface CarnetsHubScreenProps {
  readonly carnets: readonly HeaderCarnetSummary[];
  readonly activeCarnetId: string | null;
  readonly canCreateCarnet?: boolean;
  readonly i18n?: I18nContract;
  readonly doc?: Document;
  readonly onOpenCarnet: (carnetId: string) => void;
  readonly onCreateCarnet: () => void;
  readonly onOpenCarnetSettings?: (carnetId: string) => void;
  readonly onOpenBackupModal?: () => void;
}

export interface CarnetsHubScreenController {
  readonly element: HTMLElement;
  mount(container: HTMLElement | DocumentFragment): void;
  unmount(): void;
}

export function createCarnetsHubScreen(props: CarnetsHubScreenProps): CarnetsHubScreenController {
  const doc = resolveDoc(props.doc, 'createCarnetsHubScreen');
  const t = props.i18n ?? defaultI18n;
  const mountedButtons: ButtonController[] = [];
  const listenerCleanups: Array<() => void> = [];

  const section = mkEl(doc, 'section', 'cami-carnets-hub') as HTMLElement;
  section.setAttribute('data-carnets-hub', 'true');
  section.setAttribute('aria-label', t.t('menu.my_carnets'));

  const headerRow = mkEl(doc, 'header', 'cami-carnets-hub-header');
  const titleGroup = mkEl(doc, 'div', 'cami-carnets-hub-title-group');
  const titleEl = mkEl(doc, 'h1', 'cami-carnets-hub-title', t.t('menu.my_carnets'));
  const countBadge = mkEl(
    doc,
    'span',
    'cami-badge cami-carnets-hub-count',
    t.t('hub.carnets_count', { count: props.carnets.length })
  );
  titleGroup.appendChild(titleEl);
  titleGroup.appendChild(countBadge);
  headerRow.appendChild(titleGroup);

  const actionsWrap = mkEl(doc, 'div', 'cami-carnets-hub-actions');
  if (props.canCreateCarnet !== false) {
    const createBtn = createButton({
      label: `+ ${t.t('action.new_carnet')}`,
      variant: 'primary',
      className: 'cami-carnets-hub-create-btn',
      doc,
      onClick: () => props.onCreateCarnet(),
    });
    createBtn.element.setAttribute('data-hub-action', 'create-carnet');
    createBtn.mount(actionsWrap);
    mountedButtons.push(createBtn);
  }
  if (props.onOpenBackupModal) {
    const backupBtn = createButton({
      label: t.t('menu.backup_restore'),
      variant: 'neutral',
      className: 'cami-carnets-hub-backup-btn',
      doc,
      onClick: () => props.onOpenBackupModal?.(),
    });
    backupBtn.element.setAttribute('data-hub-action', 'open-backup');
    backupBtn.mount(actionsWrap);
    mountedButtons.push(backupBtn);
  }
  headerRow.appendChild(actionsWrap);
  section.appendChild(headerRow);

  const hintEl = mkEl(doc, 'p', 'cami-carnets-hub-hint', t.t('hub.select_carnet_hint'));
  section.appendChild(hintEl);

  const grid = mkEl(doc, 'div', 'cami-carnets-hub-grid');
  grid.setAttribute('role', 'list');

  for (const carnet of props.carnets) {
    const isActive = props.activeCarnetId === carnet.id;
    const card = mkEl(
      doc,
      'article',
      isActive ? 'cami-carnet-hub-card cami-carnet-hub-card--active' : 'cami-carnet-hub-card'
    );
    card.setAttribute('role', 'listitem');
    card.setAttribute('data-hub-carnet-id', carnet.id);
    card.setAttribute('data-carnet-tone', carnet.toneId);

    const openBtn = mkEl(doc, 'button', 'cami-carnet-hub-open') as HTMLButtonElement;
    openBtn.type = 'button';
    openBtn.setAttribute('data-hub-open-carnet', carnet.id);
    if (isActive) openBtn.setAttribute('aria-current', 'true');
    openBtn.appendChild(createIconSvg(carnet.iconId, { sizePx: 28, doc }));

    const textCol = mkEl(doc, 'span', 'cami-carnet-hub-text');
    textCol.appendChild(mkEl(doc, 'span', 'cami-carnet-hub-name', carnet.name));
    const metaRow = mkEl(doc, 'span', 'cami-carnet-hub-meta');
    if (isActive) {
      metaRow.appendChild(mkEl(doc, 'span', 'cami-badge cami-carnet-hub-active-tag', t.t('hub.active_carnet_badge')));
    }
    if (carnet.categoryLabel && carnet.categoryLabel.trim().length > 0) {
      metaRow.appendChild(mkEl(doc, 'span', 'cami-carnet-hub-category', carnet.categoryLabel.trim()));
    }
    if (carnet.readOnly) {
      metaRow.appendChild(mkEl(doc, 'span', 'cami-header-readonly', t.t('security.readonly_badge')));
    }
    if (metaRow.childNodes.length > 0) textCol.appendChild(metaRow);
    openBtn.appendChild(textCol);

    const onOpenClick = (): void => props.onOpenCarnet(carnet.id);
    openBtn.addEventListener('click', onOpenClick);
    listenerCleanups.push(() => openBtn.removeEventListener('click', onOpenClick));
    card.appendChild(openBtn);

    if (!carnet.readOnly && props.onOpenCarnetSettings) {
      const settingsLabel = t.t('hub.open_carnet_settings_aria', { name: carnet.name });
      const gearBtn = createButton({
        label: '⚙',
        variant: 'ghost',
        labelMode: 'text_only',
        ariaLabel: settingsLabel,
        title: settingsLabel,
        className: 'cami-carnet-hub-settings',
        doc,
        onClick: () => props.onOpenCarnetSettings?.(carnet.id),
      });
      gearBtn.element.setAttribute('data-hub-settings-carnet', carnet.id);
      gearBtn.mount(card);
      mountedButtons.push(gearBtn);
    }

    grid.appendChild(card);
  }

  section.appendChild(grid);

  return {
    get element(): HTMLElement {
      return section;
    },
    mount(container): void {
      container.appendChild(section);
    },
    unmount(): void {
      for (const fn of listenerCleanups.splice(0)) fn();
      for (const btn of mountedButtons.splice(0)) btn.unmount();
      section.replaceChildren();
      if (section.parentNode) section.parentNode.removeChild(section);
    },
  };
}
