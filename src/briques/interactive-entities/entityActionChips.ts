/**
 * @file src/briques/interactive-entities/entityActionChips.ts
 * @description Puces DOM d'actions pour entités interactives (`url`/`email`/`phone`/`address`) :
 *   zéro `window.open`, cibles >= 44x44 px, `vCard 3.0` + révocation `Blob URL`, `Échap`.
 */

import type {
  DetectedInteractiveEntity,
  MapProviderId,
  SharePlatform,
  VCardContactInput,
} from '../../contracts/shareAndEntities.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { buildMapUri, validateSafeActionUri } from '../../compute/interactiveEntitiesDetector.ts';
import { buildSmsUri, detectSharePlatform } from '../../compute/shareChannels.ts';
import { buildVCard30 } from '../../compute/vcard30Builder.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';

export interface BlobUrlApiLike {
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
}

export interface ClipboardApiLike {
  writeText?(text: string): Promise<void>;
}

export interface EntityActionLinkDescriptor {
  readonly kind: 'open_url' | 'send_email' | 'call' | 'sms' | 'open_map';
  readonly labelKey: string;
  readonly href: string;
  readonly openInNewTab: boolean;
}

export interface VCardExportController {
  exportContact(contact: VCardContactInput): string | null;
  revokeAll(): number;
  getTrackedCount(): number;
  dispose(): void;
}

export interface EntityActionChipsOptions {
  readonly isVaultScoped: boolean;
  readonly readOnly: boolean;
  readonly mapProvider?: MapProviderId;
  readonly platform?: SharePlatform;
  readonly smsBody?: string;
  readonly contactName?: string;
  readonly vcardContact?: VCardContactInput;
  readonly showContactPicker?: boolean;
  readonly showContactPickerUnavailableNote?: boolean;
  readonly triggerElement?: HTMLElement | null;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
  readonly urlApi?: BlobUrlApiLike;
  readonly clipboard?: ClipboardApiLike | null;
  readonly signal?: AbortSignal;
  readonly onCopy?: (value: string, ok: boolean) => void;
  readonly onVCardExport?: (blobUrl: string, filename: string) => void;
  readonly onAddToDirectory?: (contact: VCardContactInput) => void | Promise<void>;
  readonly onPickContact?: () => void | Promise<void>;
  readonly onDismiss?: () => void;
}

export interface EntityActionChipsHandle {
  readonly element: HTMLElement | null;
  focusFirst(): boolean;
  revokeAllBlobUrls(): number;
  getTrackedBlobUrlCount(): number;
  dispose(): void;
}

function getUrlApi(custom?: BlobUrlApiLike): BlobUrlApiLike | null {
  if (custom) return custom;
  if (typeof URL === 'undefined' || !URL.createObjectURL || !URL.revokeObjectURL) return null;
  return URL;
}

function getClipboard(custom?: ClipboardApiLike | null): ClipboardApiLike | null {
  if (custom !== undefined) return custom;
  if (typeof navigator === 'undefined') return null;
  return (navigator as Navigator & { clipboard?: ClipboardApiLike }).clipboard ?? null;
}

export function sanitizeVCardFilename(fullName: string): string {
  const base = fullName
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return `${base || 'contact'}.vcf`;
}

/** Contrôleur `vCard 3.0` (zéro `window.open`) révoquant toutes ses `Blob URL` au `dispose()`. */
export function createVCardExportController(options: {
  readonly doc: Document;
  readonly isVaultScoped: boolean;
  readonly urlApi?: BlobUrlApiLike;
  readonly onExport?: (blobUrl: string, filename: string) => void;
}): VCardExportController {
  const urls = new Set<string>();
  let disposed = false;

  const revokeAll = (): number => {
    const api = getUrlApi(options.urlApi);
    let count = 0;
    for (const url of Array.from(urls)) {
      urls.delete(url);
      try {
        api?.revokeObjectURL(url);
      } catch {
        // Best-effort.
      }
      count += 1;
    }
    return count;
  };

  return {
    exportContact(contact) {
      if (disposed || options.isVaultScoped) return null;
      const api = getUrlApi(options.urlApi);
      if (!api) return null;
      const blob = new Blob([buildVCard30(contact)], { type: 'text/vcard;charset=utf-8' });
      const blobUrl = api.createObjectURL(blob);
      urls.add(blobUrl);

      const filename = sanitizeVCardFilename(contact.fullName);
      const a = options.doc.createElement('a') as HTMLAnchorElement;
      a.setAttribute('href', blobUrl);
      a.setAttribute('download', filename);
      a.setAttribute('rel', 'noopener noreferrer');
      a.style.display = 'none';
      if (options.doc.body) {
        options.doc.body.appendChild(a);
        try {
          a.click?.();
        } finally {
          a.parentNode?.removeChild(a);
        }
      } else {
        a.click?.();
      }
      options.onExport?.(blobUrl, filename);
      return blobUrl;
    },
    revokeAll,
    getTrackedCount: () => urls.size,
    dispose() {
      disposed = true;
      revokeAll();
    },
  };
}

/** Construit les liens sécurisés validés par allowlist (Fail-Closed si `isVaultScoped`). */
export function buildEntityActionLinks(
  entity: DetectedInteractiveEntity,
  options: {
    readonly isVaultScoped: boolean;
    readonly mapProvider?: MapProviderId;
    readonly platform?: SharePlatform;
    readonly smsBody?: string;
  }
): EntityActionLinkDescriptor[] {
  if (options.isVaultScoped) return [];
  const out: EntityActionLinkDescriptor[] = [];
  const safe = { isVaultScoped: false };
  const push = (
    kind: EntityActionLinkDescriptor['kind'],
    labelKey: string,
    href: string | null,
    openInNewTab = false
  ): void => {
    if (href) out.push({ kind, labelKey, href, openInNewTab });
  };

  if (entity.kind === 'url') {
    const href = validateSafeActionUri(entity.actionUri || entity.normalized, safe);
    if (href && /^https?:\/\//.test(href)) push('open_url', 'entities.action_open_url', href, true);
  } else if (entity.kind === 'email') {
    const raw = entity.actionUri.startsWith('mailto:') ? entity.actionUri : `mailto:${entity.normalized}`;
    const href = validateSafeActionUri(raw, safe);
    if (href?.startsWith('mailto:')) push('send_email', 'entities.action_send_email', href);
  } else if (entity.kind === 'phone') {
    const telRaw = entity.actionUri.startsWith('tel:') ? entity.actionUri : `tel:${entity.normalized}`;
    const tel = validateSafeActionUri(telRaw, safe);
    if (tel?.startsWith('tel:')) push('call', 'entities.action_call', tel);
    const plat = options.platform ?? detectSharePlatform();
    const sms = validateSafeActionUri(buildSmsUri(entity.normalized, options.smsBody ?? '', plat), safe);
    if (sms?.startsWith('sms:')) push('sms', 'entities.action_sms', sms);
  } else if (entity.kind === 'address') {
    push('open_map', 'entities.action_open_map', buildMapUri(entity.normalized, options.mapProvider ?? 'openstreetmap', safe), true);
  }
  return out;
}

function toVCard(entities: readonly DetectedInteractiveEntity[], fallbackName?: string): VCardContactInput {
  const pick = (k: DetectedInteractiveEntity['kind']): string[] | undefined => {
    const list = Array.from(new Set(entities.filter((e) => e.kind === k).map((e) => e.normalized)));
    return list.length > 0 ? list : undefined;
  };
  const emails = pick('email');
  const phones = pick('phone');
  return {
    fullName: fallbackName?.trim() || emails?.[0] || phones?.[0] || 'Contact',
    phones,
    emails,
    urls: pick('url'),
    addresses: pick('address'),
  };
}

function makeBtn(
  doc: Document,
  label: string,
  action: string,
  onClick: () => void | Promise<void>,
  cleanups: Array<() => void>
): HTMLElement {
  const btn = mkEl(doc, 'button', 'cami-entity-action-btn', label);
  btn.setAttribute('type', 'button');
  btn.setAttribute('data-entity-action', action);
  const onBtnClick = (): void => {
    void onClick();
  };
  btn.addEventListener('click', onBtnClick);
  cleanups.push(() => btn.removeEventListener('click', onBtnClick));
  return btn;
}

/** Rend les puces d'actions sécurisées et retourne une poignée `dispose()` (`0 ms`). */
export function renderEntityActionChips(
  container: HTMLElement,
  entities: readonly DetectedInteractiveEntity[],
  options: EntityActionChipsOptions
): EntityActionChipsHandle {
  const doc = resolveDoc(options.doc ?? container.ownerDocument ?? undefined, 'renderEntityActionChips');
  const i18nSvc = options.i18n ?? defaultI18n;
  const clip = getClipboard(options.clipboard);
  const vcard = createVCardExportController({
    doc,
    isVaultScoped: options.isVaultScoped,
    urlApi: options.urlApi,
    onExport: options.onVCardExport,
  });

  const cleanups: Array<() => void> = [];
  let rootEl: HTMLElement | null = null;
  let firstFocus: HTMLElement | null = null;
  const track = (el: HTMLElement): HTMLElement => (firstFocus ??= el, el);

  const onKeyDown = (ev: Event): void => {
    if ((ev as KeyboardEvent).key !== 'Escape') return;
    ev.preventDefault();
    ev.stopPropagation();
    options.onDismiss?.();
    options.triggerElement?.focus?.();
  };

  if (
    options.isVaultScoped ||
    entities.length > 0 ||
    options.showContactPicker ||
    options.showContactPickerUnavailableNote
  ) {
    rootEl = mkEl(doc, 'div', 'cami-entity-actions');
    rootEl.setAttribute('role', 'group');
    rootEl.setAttribute('aria-label', i18nSvc.t('entities.chips_label'));
    rootEl.setAttribute('data-interactive-entities-bar', 'true');
    rootEl.addEventListener('keydown', onKeyDown);
    cleanups.push(() => rootEl?.removeEventListener('keydown', onKeyDown));

    if (options.isVaultScoped) {
      const box = mkEl(doc, 'p', 'cami-entity-vault-callout', i18nSvc.t('entities.vault_blocked'));
      box.setAttribute('role', 'status');
      box.setAttribute('data-entity-vault-blocked', 'true');
      rootEl.appendChild(box);
    } else {
      for (const e of entities) {
        const group = mkEl(doc, 'div', 'cami-entity-group');
        group.setAttribute('data-entity-kind', e.kind);
        group.setAttribute('data-entity-source', e.source);
        group.appendChild(mkEl(doc, 'span', 'cami-entity-label', e.raw));
        const list = mkEl(doc, 'div', 'cami-entity-list');
        for (const d of buildEntityActionLinks(e, options)) {
          const a = mkEl(doc, 'a', 'cami-entity-link', i18nSvc.t(d.labelKey));
          a.setAttribute('href', d.href);
          a.setAttribute('data-entity-action', d.kind);
          if (d.openInNewTab) {
            a.setAttribute('target', '_blank');
            a.setAttribute('rel', 'noopener noreferrer');
          }
          list.appendChild(track(a));
        }
        list.appendChild(
          track(
            makeBtn(
              doc,
              i18nSvc.t('entities.action_copy'),
              'copy',
              async () => {
                let ok = false;
                if (clip?.writeText) {
                  try {
                    await clip.writeText(e.normalized);
                    ok = true;
                  } catch {
                    ok = false;
                  }
                }
                options.onCopy?.(e.normalized, ok);
              },
              cleanups
            )
          )
        );
        group.appendChild(list);
        rootEl.appendChild(group);
      }

      const contact = options.vcardContact ?? toVCard(entities, options.contactName);
      if (entities.length > 0 || options.vcardContact) {
        const util = mkEl(doc, 'div', 'cami-entity-list');
        util.appendChild(
          track(
            makeBtn(
              doc,
              i18nSvc.t('entities.action_vcard'),
              'vcard',
              () => {
                vcard.exportContact(contact);
              },
              cleanups
            )
          )
        );
        if (!options.readOnly && options.onAddToDirectory) {
          util.appendChild(
            track(
              makeBtn(
                doc,
                i18nSvc.t('entities.action_add_directory'),
                'add_directory',
                () => {
                  return options.onAddToDirectory?.(contact);
                },
                cleanups
              )
            )
          );
        }
        rootEl.appendChild(util);
      }

      if (!options.readOnly && options.showContactPicker && options.onPickContact) {
        const row = mkEl(doc, 'div', 'cami-entity-list');
        row.appendChild(
          track(
            makeBtn(
              doc,
              i18nSvc.t('entities.action_pick_contact'),
              'pick_contact',
              () => {
                return options.onPickContact?.();
              },
              cleanups
            )
          )
        );
        rootEl.appendChild(row);
      } else if (!options.readOnly && options.showContactPickerUnavailableNote) {
        const note = mkEl(doc, 'p', 'cami-entity-picker-note', i18nSvc.t('entities.contact_picker_unavailable'));
        note.setAttribute('data-contact-picker-note', 'unavailable');
        rootEl.appendChild(note);
      }
    }
    container.appendChild(rootEl);
  }

  let disposed = false;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const fn of cleanups) fn();
    cleanups.length = 0;
    vcard.dispose();
    rootEl?.parentNode?.removeChild(rootEl);
    rootEl = null;
    firstFocus = null;
  };

  if (options.signal) {
    if (options.signal.aborted) {
      dispose();
    } else {
      const onAbort = (): void => dispose();
      options.signal.addEventListener('abort', onAbort, { once: true });
      cleanups.push(() => options.signal?.removeEventListener('abort', onAbort));
    }
  }

  return {
    get element() {
      return rootEl;
    },
    focusFirst() {
      if (!firstFocus?.focus) return false;
      firstFocus.focus();
      return true;
    },
    revokeAllBlobUrls: () => vcard.revokeAll(),
    getTrackedBlobUrlCount: () => vcard.getTrackedCount(),
    dispose,
  };
}
