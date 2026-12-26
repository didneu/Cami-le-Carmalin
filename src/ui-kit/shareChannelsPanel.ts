/** @file src/ui-kit/shareChannelsPanel.ts — Panneau de partage multi-canaux (`ui-kit`, zéro `compute`). */

import type {
  ShareChannelAdapter,
  ShareChannelId,
  ShareChannelPlan,
  SharePayloadOptions,
} from '../contracts/shareAndEntities.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import { createButton, type ButtonController } from './button.ts';
import { mkEl, resolveDoc } from './domUtils.ts';
import { createModal, type ModalController } from './modal.ts';
import {
  navigationOverlayStack,
  type NavigationOverlayStack,
  type OverlayCloseReason,
} from './modalStack.ts';

export interface SharePreviewItem {
  readonly title: string;
  readonly startLocal?: string | null;
  readonly endLocal?: string | null;
  readonly dueLocal?: string | null;
  readonly description?: string | null;
  readonly notes?: string | null;
}

export interface ShareNativePayload {
  readonly title?: string;
  readonly text: string;
  readonly files?: File[];
}

export interface ShareChannelsPanelOptions {
  readonly adapter: ShareChannelAdapter;
  readonly isVaultScoped: boolean;
  readonly title?: string;
  readonly subject?: string;
  readonly recipient?: string;
  readonly items?: readonly SharePreviewItem[];
  readonly text?: string;
  readonly formatText?: (options: SharePayloadOptions) => string;
  readonly initialOptions?: Partial<SharePayloadOptions>;
  readonly files?: readonly File[];
  readonly onCopy?: (text: string) => void | Promise<void>;
  readonly onNativeShare?: (payload: ShareNativePayload) => void | Promise<void>;
  readonly onChannelSelect?: (channel: ShareChannelId, plan: ShareChannelPlan) => void;
  readonly onClose?: (reason: OverlayCloseReason) => void;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
}

export interface ShareChannelsPanelController {
  open(): void;
  close(reason?: OverlayCloseReason): Promise<boolean>;
  isOpen(): boolean;
  getOptions(): SharePayloadOptions;
  getPreviewText(): string;
  getPlans(): readonly ShareChannelPlan[];
  readonly modal: ModalController;
  readonly element: HTMLDivElement;
}

const CHANNEL_KEYS: Readonly<Record<ShareChannelId, string>> = {
  native: 'share.channel_native',
  copy: 'share.channel_copy',
  email: 'share.channel_email',
  sms: 'share.channel_sms',
  whatsapp: 'share.channel_whatsapp',
  telegram: 'share.channel_telegram',
  signal: 'share.channel_signal',
  messenger: 'share.channel_messenger',
};

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/;
let seq = 0;

function fmtIso(iso: string | null | undefined): string {
  if (typeof iso !== 'string') return '';
  const m = ISO_RE.exec(iso.trim());
  if (!m) return '';
  const d = `${m[3]}/${m[2]}/${m[1]}`;
  return m[4] && m[5] ? `${d} ${m[4]}:${m[5]}` : d;
}

function fmtItems(items: readonly SharePreviewItem[], opts: SharePayloadOptions): string {
  const blocks: string[] = [];
  for (const it of items) {
    const lines: string[] = [];
    const head: string[] = [];
    if (opts.includeTitles && it.title.trim()) head.push(it.title.trim());
    if (opts.includeDates) {
      const s = fmtIso(it.startLocal);
      const e = fmtIso(it.endLocal);
      const due = fmtIso(it.dueLocal);
      const span = s && e ? `${s} -> ${e}` : s || e;
      const dates = [span, due && due !== span ? due : ''].filter(Boolean);
      if (dates.length > 0) head.push(`(${dates.join(' · ')})`);
    }
    if (head.length > 0) lines.push(head.join(' '));
    if (opts.includeDescriptions && it.description?.trim()) lines.push(it.description.trim());
    if (opts.includeNotes && it.notes?.trim()) lines.push(it.notes.trim());
    if (lines.length > 0) blocks.push(lines.join('\n'));
  }
  return blocks.join('\n\n');
}

function mkLiveEl<K extends 'div' | 'p'>(doc: Document, tag: K, cls: string, attr: string): HTMLElementTagNameMap[K] {
  const el = mkEl(doc, tag, cls) as HTMLElementTagNameMap[K];
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.setAttribute(attr, 'true');
  el.setAttribute('hidden', '');
  return el;
}

function makeChkRow(
  doc: Document,
  label: string,
  checked: boolean,
  attr: [string, string],
  onChange: (val: boolean) => void,
  cleanups: Array<() => void>
): HTMLLabelElement {
  const row = mkEl(doc, 'label', 'cami-share-option') as HTMLLabelElement;
  const inp = doc.createElement('input') as HTMLInputElement;
  inp.type = 'checkbox';
  inp.setAttribute('type', 'checkbox');
  inp.className = 'cami-field-checkbox';
  inp.checked = checked;
  if (checked) inp.setAttribute('checked', '');
  inp.setAttribute(attr[0], attr[1]);
  const fn = (): void => onChange(Boolean(inp.checked));
  inp.addEventListener('change', fn);
  cleanups.push(() => inp.removeEventListener('change', fn));
  row.appendChild(inp);
  row.appendChild(mkEl(doc, 'span', 'cami-field-label', label));
  return row;
}

export function createShareChannelsPanel(options: ShareChannelsPanelOptions): ShareChannelsPanelController {
  const doc = resolveDoc(options.doc, 'createShareChannelsPanel');
  const t = options.i18n ?? defaultI18n;
  const stack = options.stack ?? navigationOverlayStack;
  const panelId = `cami-share-panel-${++seq}`;

  let payloadOpts: SharePayloadOptions = {
    includeTitles: options.initialOptions?.includeTitles ?? true,
    includeDates: options.initialOptions?.includeDates ?? true,
    includeDescriptions: options.initialOptions?.includeDescriptions ?? false,
    includeNotes: options.initialOptions?.includeNotes ?? false,
  };
  let vaultConfirmed = false;
  let inFlight = false;
  let currentText = '';
  let currentPlans: readonly ShareChannelPlan[] = [];

  const content = mkEl(doc, 'div', 'cami-share-panel') as HTMLDivElement;
  const footer = mkEl(doc, 'div', 'cami-share-footer') as HTMLDivElement;
  const cleanups: Array<() => void> = [];
  const channelCleanups: Array<() => void> = [];
  const btns: ButtonController[] = [];

  let previewEl: HTMLPreElement | null = null;
  let metaEl: HTMLParagraphElement | null = null;
  let limitEl: HTMLDivElement | null = null;
  let channelsEl: HTMLDivElement | null = null;
  let feedbackEl: HTMLParagraphElement | null = null;

  const computeText = (): string => {
    if (options.formatText) return options.formatText(payloadOpts);
    if (options.items) return fmtItems(options.items, payloadOpts);
    return typeof options.text === 'string' ? options.text : '';
  };

  const setFeedback = (msg: string | null): void => {
    if (!feedbackEl) return;
    feedbackEl.textContent = msg ?? '';
    if (msg) feedbackEl.removeAttribute('hidden');
    else feedbackEl.setAttribute('hidden', '');
  };

  const clearButtons = (): void => {
    while (btns.length > 0) btns.pop()?.unmount();
    while (channelCleanups.length > 0) channelCleanups.pop()?.();
  };

  const disposeTree = (): void => {
    clearButtons();
    while (cleanups.length > 0) cleanups.pop()?.();
    content.replaceChildren();
    footer.replaceChildren();
    previewEl = null;
    metaEl = null;
    limitEl = null;
    channelsEl = null;
    feedbackEl = null;
  };

  const refreshPlans = (): void => {
    currentText = computeText();
    currentPlans = options.adapter.buildPlans({
      text: currentText,
      title: options.title,
      subject: options.subject ?? options.title,
      recipient: options.recipient,
      isVaultScoped: options.isVaultScoped && !vaultConfirmed,
    });
  };

  const runAction = async (fn: () => Promise<void>, errKey: string): Promise<void> => {
    if (inFlight) return;
    inFlight = true;
    try {
      await fn();
    } catch {
      setFeedback(t.t(errKey));
    } finally {
      inFlight = false;
    }
  };

  const onCopyClick = (plan: ShareChannelPlan): void => {
    if (!plan.available) return;
    void runAction(async () => {
      if (options.onCopy) {
        await options.onCopy(currentText);
      } else {
        const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
        if (!clip || typeof clip.writeText !== 'function') throw new Error('Clipboard');
        await clip.writeText(currentText);
      }
      options.onChannelSelect?.('copy', plan);
      setFeedback(t.t('share.copied_success'));
    }, 'share.copied_error');
  };

  const onNativeClick = (plan: ShareChannelPlan): void => {
    if (!plan.available) return;
    void runAction(async () => {
      const files = options.files?.length ? [...options.files] : undefined;
      const payload: ShareNativePayload = {
        title: options.title ?? t.t('share.panel_title'),
        text: currentText,
        ...(files ? { files } : {}),
      };
      if (options.onNativeShare) {
        await options.onNativeShare(payload);
      } else {
        const nav = typeof navigator !== 'undefined' ? navigator : undefined;
        if (!nav || typeof nav.share !== 'function') throw new Error('WebShare');
        await nav.share(payload);
      }
      options.onChannelSelect?.('native', plan);
    }, 'share.native_error');
  };

  const mountChBtn = (
    host: HTMLElement,
    ch: ShareChannelId,
    label: string,
    disabled: boolean,
    variant: 'primary' | 'neutral',
    onClick?: () => void
  ): void => {
    const b = createButton({ label, variant, className: 'cami-share-channel-btn', disabled, doc, onClick });
    b.element.setAttribute('data-share-channel', ch);
    if (disabled) b.element.setAttribute('aria-disabled', 'true');
    b.mount(host);
    btns.push(b);
  };

  const addChannelNode = (plan: ShareChannelPlan, host: HTMLElement): void => {
    const label = t.t(CHANNEL_KEYS[plan.channel]);
    if (plan.channel === 'native') {
      if (!options.adapter.canUseNativeShare()) return;
      mountChBtn(host, 'native', label, !plan.available, 'primary', () => onNativeClick(plan));
      return;
    }
    if (plan.channel === 'copy') {
      mountChBtn(host, 'copy', label, !plan.available, 'neutral', () => onCopyClick(plan));
      return;
    }
    if (plan.available && plan.uri) {
      const a = doc.createElement('a') as HTMLAnchorElement;
      a.className = 'cami-share-channel-link';
      a.setAttribute('href', plan.uri);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      a.setAttribute('data-share-channel', plan.channel);
      a.textContent = label;
      const fn = (): void => options.onChannelSelect?.(plan.channel, plan);
      a.addEventListener('click', fn);
      channelCleanups.push(() => a.removeEventListener('click', fn));
      host.appendChild(a);
      return;
    }
    mountChBtn(host, plan.channel, label, true, 'neutral');
  };

  const renderState = (): void => {
    refreshPlans();
    if (previewEl) {
      previewEl.textContent = currentText.trim() ? currentText : t.t('share.preview_empty');
    }
    const ext = currentPlans.filter((p) => p.channel !== 'native' && p.channel !== 'copy');
    const maxLen = ext[0]?.maxUriLength ?? 1_500;
    const maxEnc = ext.reduce((m, p) => Math.max(m, p.encodedUriLength), 0);
    const count = maxEnc > 0 ? maxEnc : encodeURIComponent(currentText).length;
    if (metaEl) metaEl.textContent = t.t('share.char_count', { count, max: maxLen });
    if (limitEl) {
      limitEl.replaceChildren();
      const showLimit = ext.some((p) => p.exceedsUriLimit) && !(options.isVaultScoped && !vaultConfirmed);
      if (showLimit) {
        limitEl.appendChild(mkEl(doc, 'strong', undefined, t.t('share.uri_limit_title')));
        limitEl.appendChild(
          mkEl(doc, 'p', 'cami-callout-explain-why', t.t('share.uri_limit_why', { max: maxLen, count }))
        );
        limitEl.appendChild(mkEl(doc, 'p', 'cami-callout-explain-how', t.t('share.uri_limit_how')));
        limitEl.removeAttribute('hidden');
      } else {
        limitEl.setAttribute('hidden', '');
      }
    }
    if (channelsEl) {
      clearButtons();
      channelsEl.replaceChildren();
      for (const plan of currentPlans) addChannelNode(plan, channelsEl);
    }
  };

  const buildTree = (): void => {
    disposeTree();
    vaultConfirmed = false;
    content.appendChild(mkEl(doc, 'p', 'cami-share-subtitle', t.t('share.panel_subtitle')));

    const optSec = mkEl(doc, 'section', 'cami-settings-section');
    optSec.appendChild(mkEl(doc, 'h3', 'cami-settings-section-title', t.t('share.options_title')));
    const optsBox = mkEl(doc, 'div', 'cami-share-options');
    const defs: ReadonlyArray<[keyof SharePayloadOptions, string, string]> = [
      ['includeTitles', 'titles', 'share.option_titles'],
      ['includeDates', 'dates', 'share.option_dates'],
      ['includeDescriptions', 'descriptions', 'share.option_descriptions'],
      ['includeNotes', 'notes', 'share.option_notes'],
    ];
    for (const [key, attr, i18nKey] of defs) {
      optsBox.appendChild(
        makeChkRow(doc, t.t(i18nKey), Boolean(payloadOpts[key]), ['data-share-option', attr], (v) => {
          payloadOpts = { ...payloadOpts, [key]: v };
          setFeedback(null);
          renderState();
        }, cleanups)
      );
    }
    optSec.appendChild(optsBox);
    content.appendChild(optSec);

    const prevSec = mkEl(doc, 'div', 'cami-share-preview');
    prevSec.appendChild(mkEl(doc, 'span', 'cami-field-label', t.t('share.preview_label')));
    previewEl = mkEl(doc, 'pre', 'cami-share-preview-box') as HTMLPreElement;
    previewEl.setAttribute('data-share-preview', 'true');
    prevSec.appendChild(previewEl);
    metaEl = mkEl(doc, 'p', 'cami-share-meta') as HTMLParagraphElement;
    prevSec.appendChild(metaEl);
    if (options.files?.length) {
      const fk = options.adapter.canShareFiles(options.files)
        ? 'share.files_supported'
        : 'share.files_unsupported';
      prevSec.appendChild(mkEl(doc, 'p', 'cami-share-files-hint', t.t(fk)));
    }
    content.appendChild(prevSec);

    if (options.isVaultScoped) {
      const vBox = mkEl(doc, 'div', 'cami-share-vault-box');
      vBox.setAttribute('role', 'alert');
      vBox.setAttribute('data-share-vault-warning', 'true');
      vBox.appendChild(mkEl(doc, 'strong', undefined, t.t('share.vault_warning_title')));
      vBox.appendChild(mkEl(doc, 'p', 'cami-callout-explain-why', t.t('share.vault_warning_why')));
      vBox.appendChild(mkEl(doc, 'p', 'cami-callout-explain-how', t.t('share.vault_warning_how')));
      vBox.appendChild(
        makeChkRow(doc, t.t('share.vault_confirm_checkbox'), false, ['data-share-vault-confirm', 'true'], (v) => {
          vaultConfirmed = v;
          setFeedback(null);
          renderState();
        }, cleanups)
      );
      content.appendChild(vBox);
    }

    limitEl = mkLiveEl(doc, 'div', 'cami-callout-explain cami-share-limit-callout', 'data-share-limit-callout') as HTMLDivElement;
    content.appendChild(limitEl);

    const chSec = mkEl(doc, 'section', 'cami-settings-section');
    chSec.appendChild(mkEl(doc, 'h3', 'cami-settings-section-title', t.t('share.channels_title')));
    channelsEl = mkEl(doc, 'div', 'cami-share-channels') as HTMLDivElement;
    chSec.appendChild(channelsEl);
    feedbackEl = mkLiveEl(doc, 'p', 'cami-share-meta', 'data-share-feedback') as HTMLParagraphElement;
    chSec.appendChild(feedbackEl);
    content.appendChild(chSec);

    const closeBtn = createButton({
      label: t.t('action.close'),
      variant: 'neutral',
      doc,
      onClick: () => void modal.close('close_button'),
    });
    closeBtn.element.setAttribute('data-action', 'close-share-panel');
    closeBtn.mount(footer);
    cleanups.push(() => closeBtn.unmount());
    renderState();
  };

  const modal = createModal({
    id: panelId,
    title: options.title ?? t.t('share.panel_title'),
    content,
    footer,
    isFormModal: false,
    onClose: (reason) => {
      disposeTree();
      options.onClose?.(reason);
    },
    doc,
    stack,
  });

  refreshPlans();

  return {
    open(): void {
      if (modal.isOpen()) return;
      buildTree();
      modal.open();
    },
    close: (reason = 'programmatic') => modal.close(reason),
    isOpen: () => modal.isOpen(),
    getOptions: () => ({ ...payloadOpts }),
    getPreviewText: () => currentText,
    getPlans: () => [...currentPlans],
    get modal(): ModalController {
      return modal;
    },
    get element(): HTMLDivElement {
      return modal.element;
    },
  };
}
