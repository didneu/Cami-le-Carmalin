/** @file src/ui-kit/modalDeviceProfilesSection.ts — Section profils `Solution 2` (Modale 2) & reprise 1 clic. */

import type { UUIDv7 } from '../contracts/core.ts';
import type { DeviceProfileEntry } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createButton, type ButtonController, type ButtonVariant } from './button.ts';
import { openConfirmDialog } from './confirmDialog.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';
import { createModal, type ModalController } from './modal.ts';
import { navigationOverlayStack, type NavigationOverlayStack, type OverlayCloseReason } from './modalStack.ts';

export const DEVICE_PROFILE_NAME_MAX_LEN = 64;

export interface DeviceProfileNameValidation {
  readonly valid: boolean;
  readonly cleaned: string;
  readonly error: string | null;
}

export interface DeviceProfilesSectionOptions {
  readonly activeProfile: DeviceProfileEntry | null;
  readonly availableProfiles: readonly DeviceProfileEntry[];
  readonly onRenameDraftChange?: (nextName: string, valid: boolean) => void;
  readonly onResumeProfile?: (profileId: UUIDv7) => void | DeviceProfileEntry | Promise<void | DeviceProfileEntry>;
  readonly onCopyProfile?: (profileId: UUIDv7) => void | DeviceProfileEntry | Promise<void | DeviceProfileEntry>;
  readonly onDeleteProfile?: (profileId: UUIDv7) => void | Promise<void>;
  readonly onProfileApplied?: (profile: DeviceProfileEntry, action: 'resume' | 'copy') => void;
  readonly onReloadProfiles?: () => Promise<{
    readonly activeProfile: DeviceProfileEntry | null;
    readonly availableProfiles: readonly DeviceProfileEntry[];
  }>;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

export interface DeviceProfilesSectionController {
  readonly element: HTMLElement;
  mount(container: HTMLElement): void;
  unmount(): void;
  dispose(): void;
  validate(): DeviceProfileNameValidation;
  getDraftName(): string;
  isDirty(): boolean;
  updateProfiles(
    activeProfile: DeviceProfileEntry | null,
    availableProfiles: readonly DeviceProfileEntry[]
  ): void;
}

export interface DeviceProfileRecoveryModalOptions {
  readonly profiles: readonly DeviceProfileEntry[];
  readonly onResumeProfile: (profileId: UUIDv7) => void | Promise<void>;
  readonly onCopyProfile: (profileId: UUIDv7) => void | Promise<void>;
  readonly onStartFreshProfile: () => void | Promise<void>;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

/** Valide un nom de profil d'appareil saisi par l'utilisateur (`1..64` caractères). */
export function validateDeviceProfileName(
  raw: string,
  t: I18nContract = defaultI18n
): DeviceProfileNameValidation {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0) {
    return { valid: false, cleaned: '', error: t.t('profileDevice.error_name_empty') };
  }
  if (cleaned.length > DEVICE_PROFILE_NAME_MAX_LEN) {
    return {
      valid: false,
      cleaned,
      error: t.t('profileDevice.error_name_too_long', { max: DEVICE_PROFILE_NAME_MAX_LEN }),
    };
  }
  return { valid: true, cleaned, error: null };
}

function setErrEl(el: HTMLElement, msg: string | null): void {
  el.textContent = msg ?? '';
  if (msg) el.removeAttribute('hidden');
  else el.setAttribute('hidden', '');
}

function makeCodeBadge(doc: Document, code: string, t: I18nContract): HTMLSpanElement {
  const badge = mkEl(doc, 'span', 'cami-device-profile-code', code) as HTMLSpanElement;
  badge.setAttribute('data-profile-code', code);
  badge.setAttribute('aria-label', t.t('profileDevice.code_aria', { code }));
  badge.setAttribute('title', t.t('profileDevice.code_label'));
  return badge;
}

function makeInfoEl(doc: Document, entry: DeviceProfileEntry, t: I18nContract): HTMLElement {
  const info = mkEl(doc, 'div', 'cami-device-profile-row-info');
  info.appendChild(mkEl(doc, 'span', 'cami-device-profile-row-title', entry.deviceName));
  info.appendChild(makeCodeBadge(doc, entry.shortCode, t));
  if (Number.isFinite(entry.updatedAtMs) && entry.updatedAtMs > 0) {
    const date = t.formatDate(entry.updatedAtMs, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    if (date) info.appendChild(mkEl(doc, 'span', 'cami-device-profile-row-meta', t.t('profileDevice.updated_at', { date })));
  }
  return info;
}

function addBtn(
  doc: Document,
  host: HTMLElement,
  pool: ButtonController[],
  attr: [string, string],
  label: string,
  variant: ButtonVariant,
  onClick: () => void
): void {
  const btn = createButton({ label, variant, doc, onClick });
  btn.element.setAttribute(attr[0], attr[1]);
  btn.mount(host);
  pool.push(btn);
}

function makeErrEl(doc: Document, attr: string): HTMLParagraphElement {
  const el = mkEl(doc, 'p', 'cami-device-profile-error') as HTMLParagraphElement;
  el.setAttribute('role', 'alert');
  el.setAttribute(attr, 'true');
  el.setAttribute('hidden', '');
  return el;
}

function createLockRunner(
  pool: ButtonController[],
  errEl: HTMLElement,
  t: I18nContract,
  isDead: () => boolean
): (task: () => Promise<void>) => Promise<void> {
  let busy = false;
  return async (task) => {
    if (busy || isDead()) return;
    busy = true;
    setErrEl(errEl, null);
    for (const b of pool) b.setDisabled(true);
    try {
      await task();
    } catch (err) {
      if (!isDead()) setErrEl(errEl, err instanceof Error && err.message.trim() ? err.message.trim() : t.t('app.unknown_error'));
    } finally {
      busy = false;
      if (!isDead()) for (const b of pool) b.setDisabled(false);
    }
  };
}

function renderProfileListEl(
  doc: Document,
  cls: string,
  attr: string,
  entries: readonly DeviceProfileEntry[],
  t: I18nContract,
  fill: (acts: HTMLElement, entry: DeviceProfileEntry, id: UUIDv7) => void
): HTMLElement {
  const ul = mkEl(doc, 'ul', cls);
  for (const entry of entries) {
    const row = mkEl(doc, 'li', 'cami-device-profile-row');
    row.setAttribute(attr, entry.deviceProfileId);
    row.appendChild(makeInfoEl(doc, entry, t));
    const acts = mkEl(doc, 'div', 'cami-device-profile-row-actions');
    fill(acts, entry, entry.deviceProfileId);
    row.appendChild(acts);
    ul.appendChild(row);
  }
  return ul;
}

/** Section intégrable Modale 2 : profil actif éditable (`A4`) + liste des autres profils. */
export function createDeviceProfilesSection(opts: DeviceProfilesSectionOptions): DeviceProfilesSectionController {
  const doc = resolveDoc(opts.doc, 'createDeviceProfilesSection');
  const t = opts.i18n ?? defaultI18n;
  const stack = opts.stack ?? navigationOverlayStack;

  let active = opts.activeProfile;
  let avail = [...opts.availableProfiles];
  let initName = active?.deviceName ?? '';
  let draftName = initName;
  let disposed = false;

  const root = mkEl(doc, 'section', 'cami-settings-section cami-device-profile-section');
  root.setAttribute('data-device-profiles-section', 'true');
  root.appendChild(mkEl(doc, 'h3', 'cami-settings-section-title', t.t('modal2.profile_section_title')));
  root.appendChild(mkEl(doc, 'p', 'cami-device-profile-hint', t.t('modal2.profile_hint')));

  const actHost = doc.createElement('div');
  const lstHost = doc.createElement('div');
  const errEl = makeErrEl(doc, 'data-profile-error');
  root.appendChild(actHost);
  root.appendChild(lstHost);
  root.appendChild(errEl);

  let field: FieldController | null = null;
  const btns: ButtonController[] = [];
  const runAsync = createLockRunner(btns, errEl, t, () => disposed);
  const clearBtns = (): void => {
    for (const b of btns) b.unmount();
    btns.length = 0;
  };
  const putBtn = (acts: HTMLElement, val: string, key: string, v: ButtonVariant, fn: () => void) =>
    addBtn(doc, acts, btns, ['data-profile-action', val], t.t(`profileDevice.${key}`), v, fn);
  const trimmed = (): string => draftName.replace(/\s+/g, ' ').trim();

  const onNameInput = (raw: string): void => {
    draftName = raw;
    const res = validateDeviceProfileName(raw, t);
    field?.setError(res.error);
    opts.onRenameDraftChange?.(res.cleaned, res.valid);
  };

  const renderActive = (): void => {
    field?.unmount();
    field = null;
    actHost.replaceChildren();
    if (!active) return;
    const card = mkEl(doc, 'div', 'cami-device-profile-active-card');
    card.setAttribute('data-active-device-profile', active.deviceProfileId);
    const head = mkEl(doc, 'div', 'cami-device-profile-active-head');
    head.appendChild(mkEl(doc, 'p', 'cami-device-profile-active-title', t.t('profileDevice.active_heading')));
    head.appendChild(makeCodeBadge(doc, active.shortCode, t));
    card.appendChild(head);
    field = createField({
      name: 'device_profile_name',
      label: t.t('profileDevice.name_label'),
      placeholder: t.t('profileDevice.name_placeholder'),
      value: draftName,
      required: true,
      doc,
      onInput: (v) => onNameInput(String(v)),
      onChange: (v) => onNameInput(String(v)),
    });
    field.mount(card);
    actHost.appendChild(card);
  };

  const refreshFromHost = async (): Promise<void> => {
    if (!opts.onReloadProfiles || disposed) return;
    const fresh = await opts.onReloadProfiles();
    if (disposed) return;
    active = fresh.activeProfile;
    avail = [...fresh.availableProfiles];
    initName = fresh.activeProfile?.deviceName ?? '';
    draftName = initName;
    setErrEl(errEl, null);
    renderActive();
    renderList();
  };

  const renderList = (): void => {
    clearBtns();
    lstHost.replaceChildren();
    const others = avail.filter((p) => p.deviceProfileId !== active?.deviceProfileId);
    lstHost.appendChild(mkEl(doc, 'p', 'cami-device-profile-list-title', t.t('profileDevice.other_heading', { count: others.length })));
    if (others.length === 0) {
      const empty = mkEl(doc, 'p', 'cami-device-profile-empty', t.t('profileDevice.empty_others'));
      empty.setAttribute('data-profile-list-empty', 'true');
      lstHost.appendChild(empty);
      return;
    }
    const isProfileEntry = (v: unknown): v is DeviceProfileEntry =>
      v !== null && typeof v === 'object' && typeof (v as DeviceProfileEntry).deviceProfileId === 'string';
    const resolveApplied = (
      ret: void | DeviceProfileEntry,
      targetId: UUIDv7,
      action: 'resume' | 'copy'
    ): DeviceProfileEntry | null => {
      if (isProfileEntry(ret)) return ret;
      if (opts.onReloadProfiles && active) return active;
      return action === 'resume' ? (avail.find((p) => p.deviceProfileId === targetId) ?? null) : active;
    };
    const handleApply = async (id: UUIDv7, action: 'resume' | 'copy'): Promise<void> => {
      const fn = action === 'resume' ? opts.onResumeProfile : opts.onCopyProfile;
      const ret = await fn?.(id);
      await refreshFromHost();
      const applied = resolveApplied(ret, id, action);
      if (applied && !disposed) {
        if (!opts.onReloadProfiles && (action === 'resume' || isProfileEntry(ret))) {
          active = applied;
          if (!avail.some((p) => p.deviceProfileId === applied.deviceProfileId)) {
            avail = [applied, ...avail];
          }
          initName = applied.deviceName;
          draftName = initName;
          renderActive();
          renderList();
        }
        opts.onProfileApplied?.(applied, action);
      }
    };
    lstHost.appendChild(
      renderProfileListEl(doc, 'cami-device-profile-list', 'data-device-profile-id', others, t, (acts, entry, id) => {
        putBtn(acts, 'resume', 'action_resume', 'neutral', () => {
          void runAsync(() => handleApply(id, 'resume'));
        });
        putBtn(acts, 'copy', 'action_copy', 'neutral', () => {
          void runAsync(() => handleApply(id, 'copy'));
        });
        putBtn(acts, 'delete', 'action_delete', 'danger', () => {
          void runAsync(async () => {
            const ok = await openConfirmDialog({
              title: t.t('profileDevice.delete_confirm_title'),
              message: t.t('profileDevice.delete_confirm_message', { name: entry.deviceName, code: entry.shortCode }),
              confirmLabel: t.t('profileDevice.action_delete'),
              destructive: true,
              doc,
              stack,
            });
            if (!ok || disposed) return;
            await opts.onDeleteProfile?.(id);
            if (opts.onReloadProfiles) {
              await refreshFromHost();
            } else if (!disposed) {
              avail = avail.filter((p) => p.deviceProfileId !== id);
              renderList();
            }
          });
        });
      })
    );
  };

  renderActive();
  renderList();

  const cleanup = (): void => {
    disposed = true;
    field?.unmount();
    field = null;
    clearBtns();
    actHost.replaceChildren();
    lstHost.replaceChildren();
    if (root.parentNode) root.parentNode.removeChild(root);
  };

  return {
    get element(): HTMLElement {
      return root;
    },
    mount(container: HTMLElement): void {
      disposed = false;
      container.appendChild(root);
    },
    unmount: cleanup,
    dispose: cleanup,
    validate(): DeviceProfileNameValidation {
      if (!active) return { valid: true, cleaned: '', error: null };
      const res = validateDeviceProfileName(draftName, t);
      field?.setError(res.error);
      return res;
    },
    getDraftName: trimmed,
    isDirty(): boolean {
      return active ? trimmed() !== initName : false;
    },
    updateProfiles(nextActive: DeviceProfileEntry | null, nextAvail: readonly DeviceProfileEntry[]): void {
      if (disposed) return;
      active = nextActive;
      avail = [...nextAvail];
      initName = nextActive?.deviceName ?? '';
      draftName = initName;
      setErrEl(errEl, null);
      renderActive();
      renderList();
    },
  };
}

/** Modale 1 clic après 1re synchro sur stockage vierge : Reprendre vs Copier vs Profil neuf. */
export function openDeviceProfileRecoveryModal(opts: DeviceProfileRecoveryModalOptions): ModalController {
  const doc = resolveDoc(opts.doc, 'openDeviceProfileRecoveryModal');
  const t = opts.i18n ?? defaultI18n;
  const stack = opts.stack ?? navigationOverlayStack;

  const body = mkEl(doc, 'div', 'cami-device-profile-recovery') as HTMLDivElement;
  const footer = mkEl(doc, 'div', 'cami-device-profile-recovery-footer') as HTMLDivElement;
  const btns: ButtonController[] = [];
  let closed = false;
  let modal!: ModalController;

  body.appendChild(mkEl(doc, 'p', 'cami-device-profile-recovery-intro', t.t('profileDevice.recovery_intro')));
  const errEl = makeErrEl(doc, 'data-recovery-error');
  const runLock = createLockRunner(btns, errEl, t, () => closed);
  const runChoice = (fn: () => void | Promise<void>): void => {
    void runLock(async () => {
      await fn();
      if (!closed) await modal.close('programmatic');
    });
  };
  const putBtn = (acts: HTMLElement, val: string, key: string, v: ButtonVariant, fn: () => void) =>
    addBtn(doc, acts, btns, ['data-recovery-action', val], t.t(`profileDevice.recovery_action_${key}`), v, fn);

  if (opts.profiles.length === 0) {
    const empty = mkEl(doc, 'p', 'cami-device-profile-empty', t.t('profileDevice.recovery_empty'));
    empty.setAttribute('data-recovery-empty', 'true');
    body.appendChild(empty);
  } else {
    body.appendChild(
      renderProfileListEl(doc, 'cami-device-profile-recovery-list', 'data-recovery-profile-id', opts.profiles, t, (acts, _e, id) => {
        putBtn(acts, 'resume', 'resume', 'primary', () => runChoice(() => opts.onResumeProfile(id)));
        putBtn(acts, 'copy', 'copy', 'neutral', () => runChoice(() => opts.onCopyProfile(id)));
      })
    );
  }
  body.appendChild(errEl);
  putBtn(footer, 'fresh', 'fresh', 'neutral', () => runChoice(() => opts.onStartFreshProfile()));

  modal = createModal({
    id: 'cami-modal-device-profile-recovery',
    title: t.t('profileDevice.recovery_title'),
    scopeBadge: { scope: 'device' },
    content: body,
    footer,
    isFormModal: false,
    onClose: (reason) => {
      closed = true;
      for (const b of btns) b.unmount();
      btns.length = 0;
      opts.onClose?.(reason);
    },
    doc,
    stack,
  });
  modal.open();
  return modal;
}
