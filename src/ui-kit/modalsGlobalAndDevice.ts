/** @file src/ui-kit/modalsGlobalAndDevice.ts — Modale 1 (`global`) et ré-export Modale 2 (`modalDeviceSettings.ts`). */

import type { ThemeId } from '../contracts/core.ts';
import type { UserMenuPreferences, UserMenuPreset, UserProfile } from '../contracts/extensibility.ts';
import type { DeltaSyncTransportKind, I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n, isLanguageSelectorVisible } from '../i18n/i18n.ts';
import { createIconSvg, createTrashIconSvg } from '../theme/icons.ts';
import { applyTheme } from '../theme/themeController.ts';
import { createButton, type ButtonController } from './button.ts';
import { clampInt, mkEl, resolveDoc } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';
import { bindLazyMenuDrag } from './headerOptionM1Helpers.ts';
import { createModal, type ModalController } from './modal.ts';
import {
  createGlobalSyncPanel,
  isHiddenLegacyTransport,
  SYNC_TRANSPORTS_VISIBLE,
  type GlobalSyncConnectionOptions,
  type GlobalSyncConnectionState,
} from './modalGlobalSyncSection.ts';
import {
  navigationOverlayStack,
  type NavigationOverlayStack,
  type OverlayCloseReason,
} from './modalStack.ts';

export {
  openDeviceSettingsModal,
  type DeviceProfilesModalOptions,
  type DeviceSettingsModalOptions,
} from './modalDeviceSettings.ts';
export type { GlobalSyncConnectionOptions, GlobalSyncConnectionState };

type FieldOpts = Parameters<typeof createField>[0];
type ButtonOpts = Parameters<typeof createButton>[0];

export interface GlobalAppPreferences {
  readonly theme: ThemeId;
  readonly rootFolderName: string;
  readonly syncTransport: DeltaSyncTransportKind;
  readonly syncHeartbeatSeconds: number;
  readonly maxLocalBackups: number;
  readonly vaultAutoLockMinutes: number;
}

export interface MenuActionDescriptor {
  readonly id: string;
  readonly label: string;
  readonly iconId?: string;
  readonly trashIcon?: boolean;
  readonly locked?: boolean;
}

export interface GlobalSettingsModalOptions {
  readonly profile: UserProfile;
  readonly globalPrefs: GlobalAppPreferences;
  readonly availableMenuActions?: readonly MenuActionDescriptor[];
  readonly syncConnection?: GlobalSyncConnectionOptions;
  readonly getSyncConnection?: () => GlobalSyncConnectionOptions;
  readonly onSave: (next: {
    profile: UserProfile;
    globalPrefs: GlobalAppPreferences;
  }) => void | Promise<void>;
  readonly onThemePreview?: (theme: ThemeId) => void;
  readonly onOpenDeviceLabelsSettings?: () => void;
  readonly onOpenBackupZip?: () => void;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

const DEFAULT_MENU_DEFS: ReadonlyArray<{
  readonly id: string;
  readonly key: string;
  readonly iconId?: string;
  readonly trashIcon?: boolean;
}> = [
  { id: 'new_element', key: 'action.new_element', iconId: '25B' },
  { id: 'quick_voice', key: 'nav.quick_voice', iconId: '26B' },
  { id: 'display_filters', key: 'nav.display_filters', iconId: '17B' },
  { id: 'tools', key: 'nav.tools', iconId: '57B' },
  { id: 'rename_carnet', key: 'nav.rename_carnet', iconId: '5B' },
  { id: 'save_now', key: 'nav.save_now', iconId: '6B' },
  { id: 'show_completed', key: 'nav.show_completed', iconId: '8B' },
  { id: 'show_recurrences', key: 'nav.show_recurrences', iconId: '9B' },
  { id: 'select_all', key: 'nav.select_all', iconId: '10B' },
  { id: 'dnd_nesting', key: 'nav.dnd_nesting', iconId: '11B' },
  { id: 'toggle_expand_all', key: 'nav.expand_all', iconId: '13B' },
  { id: 'sort_order', key: 'nav.sort_order', iconId: '18B' },
  { id: 'quick_zoom', key: 'nav.quick_zoom', iconId: '33B' },
  { id: 'print', key: 'nav.print', iconId: '29B' },
  { id: 'vault_lock', key: 'nav.vault_lock', iconId: '3B' },
  { id: 'trash', key: 'nav.trash', trashIcon: true },
];

const THEME_DEFS: ReadonlyArray<readonly [ThemeId, string]> = [
  ['dark', 'modal1.theme_dark'],
  ['light', 'modal1.theme_light'],
  ['forest', 'modal1.theme_forest'],
  ['leger', 'modal1.theme_leger'],
];

function mkSection(doc: Document, title: string): HTMLElement {
  const sec = mkEl(doc, 'section', 'cami-settings-section');
  sec.appendChild(mkEl(doc, 'h3', 'cami-settings-section-title', title));
  return sec;
}

/** Modale 1 — Préférences générales & Synchronisation (portée globale). */
export function openGlobalSettingsModal(options: GlobalSettingsModalOptions): ModalController {
  const doc = resolveDoc(options.doc, 'openGlobalSettingsModal');
  const t = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const initialTheme = options.globalPrefs.theme;
  const catalog: readonly MenuActionDescriptor[] =
    options.availableMenuActions ??
    DEFAULT_MENU_DEFS.map((d) => ({
      id: d.id,
      label: t.t(d.key),
      iconId: d.iconId,
      trashIcon: d.trashIcon,
      locked: false,
    }));

  let draftProfile: UserProfile = {
    ...options.profile,
    icsOwnCalendarTarget: options.profile.icsOwnCalendarTarget ?? options.profile.email ?? '',
    icsPreferLocalOpen: options.profile.icsPreferLocalOpen ?? true,
    menuPrefs: {
      preset: options.profile.menuPrefs.preset,
      pinnedActionIds: [...options.profile.menuPrefs.pinnedActionIds],
      actionOrder: [...options.profile.menuPrefs.actionOrder],
    },
  };
  let draftPrefs: GlobalAppPreferences = {
    ...options.globalPrefs,
    rootFolderName: options.globalPrefs.rootFolderName || 'Cami-le-Carmalin',
  };
  let icsTouched = Boolean(
    options.profile.icsOwnCalendarTarget &&
      options.profile.icsOwnCalendarTarget !== options.profile.email
  );
  let dirty = false;
  let saved = false;
  let inFlight = false;

  const content = mkEl(doc, 'div', 'cami-modal-form') as HTMLDivElement;
  const footer = mkEl(doc, 'div', 'cami-modal-actions') as HTMLDivElement;
  const fields: FieldController[] = [];
  const btns: ButtonController[] = [];

  const saveErrorEl = mkEl(doc, 'p', 'cami-callout-explain') as HTMLParagraphElement;
  saveErrorEl.setAttribute('role', 'alert');
  saveErrorEl.setAttribute('data-save-error', 'true');
  saveErrorEl.setAttribute('hidden', '');

  const pushField = (host: HTMLElement, opts: Omit<FieldOpts, 'doc'>): FieldController => {
    const f = createField({ doc, ...opts });
    fields.push(f);
    f.mount(host);
    return f;
  };
  const pushBtn = (host: HTMLElement, opts: ButtonOpts, attr?: [string, string], list = btns): ButtonController => {
    const b = createButton({ doc, ...opts });
    if (attr) b.element.setAttribute(attr[0], attr[1]);
    b.mount(host);
    list.push(b);
    return b;
  };

  // 1. Profil utilisateur
  const profileSec = mkSection(doc, t.t('modal1.profile_section'));
  pushField(profileSec, {
    name: 'display_name',
    label: t.t('modal1.display_name'),
    value: draftProfile.displayName,
    onChange: (v) => {
      draftProfile = { ...draftProfile, displayName: String(v) };
      dirty = true;
    },
  });
  let icsField!: FieldController;
  pushField(profileSec, {
    name: 'email',
    label: t.t('modal1.email'),
    value: draftProfile.email ?? '',
    onChange: (v) => {
      const emailVal = String(v);
      draftProfile = { ...draftProfile, email: emailVal };
      if (!icsTouched) {
        icsField.setValue(emailVal);
        draftProfile = { ...draftProfile, icsOwnCalendarTarget: emailVal };
      }
      dirty = true;
    },
  });
  const privacyNotice = mkEl(doc, 'p', 'cami-profile-privacy-notice', t.t('profile.local_privacy_notice'));
  privacyNotice.setAttribute('data-privacy-notice', 'profile-local');
  profileSec.appendChild(privacyNotice);
  icsField = pushField(profileSec, {
    name: 'ics_target',
    label: t.t('modal1.ics_target'),
    placeholder: t.t('modal1.ics_target_placeholder'),
    helpText: t.t('modal1.ics_target_help'),
    value: draftProfile.icsOwnCalendarTarget ?? '',
    onChange: (v) => {
      icsTouched = true;
      draftProfile = { ...draftProfile, icsOwnCalendarTarget: String(v) };
      dirty = true;
    },
  });
  pushField(profileSec, {
    name: 'ics_prefer_local',
    label: t.t('modal1.ics_prefer_local'),
    control: 'switch',
    value: Boolean(draftProfile.icsPreferLocalOpen),
    onChange: (v) => {
      draftProfile = { ...draftProfile, icsPreferLocalOpen: Boolean(v) };
      dirty = true;
    },
  });
  if (isLanguageSelectorVisible()) {
    pushField(profileSec, {
      name: 'locale',
      label: t.t('modal1.language_label'),
      control: 'select',
      value: draftProfile.locale,
      options: [{ value: 'fr', label: 'Français' }],
    });
  }
  content.appendChild(profileSec);

  // 2. Apparence : 4 thèmes officiels
  const themeSec = mkSection(doc, t.t('modal1.theme_section'));
  const themeGroup = mkEl(doc, 'div', 'cami-theme-selector');
  themeGroup.setAttribute('role', 'radiogroup');
  const themeButtons = new Map<ThemeId, ButtonController>();
  const syncThemeBtns = (): void => {
    for (const [id, ctrl] of themeButtons.entries()) {
      const active = id === draftPrefs.theme;
      ctrl.element.setAttribute('aria-checked', active ? 'true' : 'false');
      ctrl.element.classList.toggle('cami-btn--primary', active);
    }
  };
  for (const [id, key] of THEME_DEFS) {
    const b = pushBtn(themeGroup, {
      label: t.t(key),
      variant: id === draftPrefs.theme ? 'primary' : 'neutral',
      onClick: () => {
        draftPrefs = { ...draftPrefs, theme: id };
        dirty = true;
        applyTheme(id, doc, false);
        options.onThemePreview?.(id);
        syncThemeBtns();
      },
    }, ['data-theme-choice', id]);
    b.element.setAttribute('role', 'radio');
    themeButtons.set(id, b);
  }
  syncThemeBtns();
  themeSec.appendChild(themeGroup);
  content.appendChild(themeSec);

  // 3. Personnalisation des menus (Ligne 2 uniquement — Ligne 1 figée)
  const menuSec = mkSection(doc, t.t('modal1.menu_custom_section'));
  const orderListHost = mkEl(doc, 'div', 'cami-menu-order-list');
  let rowButtons: ButtonController[] = [];
  const getOrderedIds = (): string[] => {
    const known = catalog.map((a) => a.id);
    const merged = draftProfile.menuPrefs.actionOrder.filter((id) => known.includes(id));
    for (const id of known) {
      if (!merged.includes(id)) merged.push(id);
    }
    return merged;
  };
  const updateMenuPrefs = (patch: Partial<UserMenuPreferences>): void => {
    draftProfile = { ...draftProfile, menuPrefs: { ...draftProfile.menuPrefs, ...patch } };
    dirty = true;
  };
  const presetField = pushField(menuSec, {
    name: 'menu_preset',
    label: t.t('modal1.menu_preset_label'),
    control: 'select',
    value: draftProfile.menuPrefs.preset,
    options: [
      { value: 'epure', label: t.t('modal1.menu_preset_epure') },
      { value: 'complet', label: t.t('modal1.menu_preset_complet') },
      { value: 'personnalise', label: t.t('modal1.menu_preset_custom') },
    ],
    onChange: (v) => {
      const preset = String(v) as UserMenuPreset;
      const pinned =
        preset === 'complet'
          ? catalog.map((a) => a.id)
          : preset === 'epure'
            ? catalog.filter((a) => a.locked).map((a) => a.id)
            : draftProfile.menuPrefs.pinnedActionIds;
      updateMenuPrefs({ preset, pinnedActionIds: pinned });
      renderMenuOrderList();
    },
  });
  menuSec.appendChild(mkEl(doc, 'p', 'cami-menu-order-hint', t.t('modal1.menu_drag_hint')));

  const unbindModalDnd = bindLazyMenuDrag({
    doc,
    host: orderListHost,
    mode: 'vertical',
    targetAttr: 'data-menu-order-id',
    getFullOrder: () => getOrderedIds(),
    onReorder: (nextOrder) => {
      presetField.setValue('personnalise');
      updateMenuPrefs({ preset: 'personnalise', actionOrder: [...nextOrder] });
      renderMenuOrderList();
    },
  });

  function renderMenuOrderList(): void {
    for (const rb of rowButtons) rb.unmount();
    rowButtons = [];
    orderListHost.replaceChildren();
    const orderedIds = getOrderedIds();
    orderedIds.forEach((id, idx) => {
      const desc = catalog.find((a) => a.id === id) ?? { id, label: id };
      const row = mkEl(doc, 'div', 'cami-menu-order-row');
      row.setAttribute('data-menu-order-id', id);
      if (desc.locked) row.setAttribute('data-locked-action', 'true');
      const iconWrap = mkEl(doc, 'span', 'cami-menu-order-icon');
      iconWrap.setAttribute('aria-hidden', 'true');
      if (desc.trashIcon) {
        iconWrap.appendChild(createTrashIconSvg({ sizePx: 18, doc }));
      } else if (desc.iconId) {
        iconWrap.appendChild(createIconSvg(desc.iconId, { sizePx: 18, doc }));
      }
      row.appendChild(iconWrap);
      row.appendChild(mkEl(doc, 'span', 'cami-menu-order-label', desc.label));
      if (desc.locked) {
        row.appendChild(mkEl(doc, 'span', 'cami-badge', t.t('modal1.menu_locked_tag')));
      } else {
        const chk = doc.createElement('input') as HTMLInputElement;
        chk.type = 'checkbox';
        chk.setAttribute('type', 'checkbox');
        chk.checked = draftProfile.menuPrefs.pinnedActionIds.includes(id);
        chk.setAttribute('data-menu-pin', id);
        chk.setAttribute('aria-label', t.t('modal1.menu_pin_aria', { label: desc.label }));
        chk.addEventListener('change', () => {
          const next = new Set(draftProfile.menuPrefs.pinnedActionIds);
          if (chk.checked) next.add(id);
          else next.delete(id);
          presetField.setValue('personnalise');
          updateMenuPrefs({ preset: 'personnalise', pinnedActionIds: Array.from(next) });
        });
        row.appendChild(chk);
      }
      const swap = (targetIdx: number): void => {
        const next = [...orderedIds];
        [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
        presetField.setValue('personnalise');
        updateMenuPrefs({ preset: 'personnalise', actionOrder: next });
        renderMenuOrderList();
      };
      const moves: ReadonlyArray<[string, string, string, boolean, number]> = [
        ['up', '↑', t.t('modal1.menu_move_up_aria', { label: desc.label }), idx === 0, idx - 1],
        ['down', '↓', t.t('modal1.menu_move_down_aria', { label: desc.label }), idx === orderedIds.length - 1, idx + 1],
      ];
      for (const [dir, lbl, aria, disabled, tgt] of moves) {
        pushBtn(row, { label: lbl, variant: 'ghost', ariaLabel: aria, disabled, onClick: () => swap(tgt) }, ['data-menu-move', dir], rowButtons);
      }
      orderListHost.appendChild(row);
    });
  }
  renderMenuOrderList();
  menuSec.appendChild(orderListHost);
  const menuActionsRow = mkEl(doc, 'div', 'cami-menu-order-actions');
  pushBtn(menuActionsRow, {
    label: t.t('modal1.menu_reset_order'),
    variant: 'neutral',
    onClick: () => {
      updateMenuPrefs({ actionOrder: [] });
      renderMenuOrderList();
    },
  }, ['data-action', 'reset-menu-order']);
  pushBtn(menuActionsRow, {
    label: t.t('modal1.menu_device_labels_link'),
    variant: 'ghost',
    onClick: () => options.onOpenDeviceLabelsSettings?.(),
  }, ['data-action', 'open-device-labels']);
  menuSec.appendChild(menuActionsRow);
  content.appendChild(menuSec);

  // 4. Dossier externe, Synchronisation & Sécurité
  const syncSec = mkSection(doc, t.t('modal1.sync_section'));
  let transportField: FieldController | null = null;
  const syncPanel = createGlobalSyncPanel({
    doc,
    t,
    syncConnection: options.syncConnection,
    getSyncConnection: options.getSyncConnection,
    onConnectionRefreshed: (fresh) => {
      if (fresh.syncTransport && fresh.syncTransport !== draftPrefs.syncTransport) {
        draftPrefs = { ...draftPrefs, syncTransport: fresh.syncTransport };
        if (!isHiddenLegacyTransport(fresh.syncTransport)) {
          transportField?.setValue(fresh.syncTransport);
        }
      }
    },
    onActionError: () => {
      saveErrorEl.setAttribute('hidden', '');
      saveErrorEl.textContent = '';
    },
  });

  pushField(syncSec, {
    name: 'root_folder_name',
    label: t.t('modal1.root_folder_name'),
    value: draftPrefs.rootFolderName,
    onChange: (v) => {
      draftPrefs = { ...draftPrefs, rootFolderName: String(v).trim() || 'Cami-le-Carmalin' };
      dirty = true;
      syncPanel.render(draftPrefs.syncTransport, draftPrefs.rootFolderName);
    },
  });
  const initialLegacy = isHiddenLegacyTransport(draftPrefs.syncTransport);
  transportField = pushField(syncSec, {
    name: 'sync_transport',
    label: t.t('modal1.sync_transport_label'),
    control: 'select',
    value: initialLegacy ? '' : draftPrefs.syncTransport,
    options: SYNC_TRANSPORTS_VISIBLE.map(([value, key]) => ({ value, label: t.t(key) })),
    onChange: (v) => {
      draftPrefs = { ...draftPrefs, syncTransport: String(v) as DeltaSyncTransportKind };
      dirty = true;
      syncPanel.render(draftPrefs.syncTransport, draftPrefs.rootFolderName);
    },
  });
  if (initialLegacy && 'selectedIndex' in transportField.control) {
    (transportField.control as HTMLSelectElement).selectedIndex = -1;
  }
  syncPanel.render(draftPrefs.syncTransport, draftPrefs.rootFolderName);
  syncSec.appendChild(syncPanel.element);

  const numSyncFields = [
    ['sync_heartbeat', 'modal1.sync_heartbeat_label', 'syncHeartbeatSeconds', 5, 3600, 30],
    ['max_local_backups', 'modal1.max_backups', 'maxLocalBackups', 1, 50, 10],
    ['vault_autolock', 'modal1.vault_autolock_label', 'vaultAutoLockMinutes', 1, 240, 15],
  ] as const;
  for (const [name, key, prop, min, max, fallback] of numSyncFields) {
    pushField(syncSec, {
      name,
      label: t.t(key),
      control: 'number',
      value: draftPrefs[prop],
      min,
      max,
      onChange: (v) => {
        draftPrefs = { ...draftPrefs, [prop]: clampInt(String(v), min, max, fallback) };
        dirty = true;
      },
    });
  }
  pushBtn(syncSec, {
    label: t.t('menu.backup_restore'),
    variant: 'neutral',
    onClick: () => options.onOpenBackupZip?.(),
  }, ['data-action', 'open-backup-zip']);
  content.appendChild(syncSec);
  content.appendChild(saveErrorEl);

  let saveBtn!: ButtonController;
  const submitSave = async (): Promise<void> => {
    if (inFlight) return;
    inFlight = true;
    saveBtn.setLoading(true);
    saveErrorEl.setAttribute('hidden', '');
    saveErrorEl.textContent = '';
    try {
      await options.onSave({ profile: draftProfile, globalPrefs: draftPrefs });
      saved = true;
      dirty = false;
      await modal.close('programmatic');
    } catch (err) {
      const msg = err instanceof Error && err.message.trim() ? err.message.trim() : t.t('app.unknown_error');
      saveErrorEl.textContent = msg;
      saveErrorEl.removeAttribute('hidden');
    } finally {
      inFlight = false;
      saveBtn.setLoading(false);
    }
  };

  pushBtn(footer, { label: t.t('action.cancel'), variant: 'neutral', onClick: () => void modal.close('close_button') });
  saveBtn = pushBtn(footer, {
    label: t.t('action.save'),
    variant: 'primary',
    onClick: () => void submitSave(),
  }, ['data-action', 'save-global-settings']);

  const modal = createModal({
    id: 'cami-modal-global-settings',
    title: t.t('modal1.title'),
    scopeBadge: { scope: 'global' },
    content,
    footer,
    isFormModal: true,
    isDirty: () => dirty,
    onSaveShortcut: () => void submitSave(),
    onClose: (reason) => {
      unbindModalDnd();
      syncPanel.dispose();
      if (!saved) applyTheme(initialTheme, doc, false);
      for (const f of fields) f.unmount();
      for (const b of [...btns, ...rowButtons]) b.unmount();
      options.onClose?.(reason);
    },
    doc,
    stack,
  });
  modal.open();
  return modal;
}
