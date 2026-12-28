/**
 * @file src/theme/icons.ts
 * @description Montage idempotent du sprite SVG unique (#cami-svg-sprite) et
 *   fabriques DOM pur pour icônes Clay 3D (1B–73B), .trash-icon-svg,
 *   récurrence / exception et logo officiel #brand-logo.
 */

import {
  CLAY3D_ICON_IDS,
  CLAY3D_SHARED_DEFS_MARKUP,
  CLAY3D_SYMBOL_MARKUP,
  SYSTEM_SYMBOL_MARKUP,
  type Clay3dIconId,
  type SystemSymbolId,
} from './clay3dSymbols.ts';

export const SVG_NS = 'http://www.w3.org/2000/svg';
export const SPRITE_ELEMENT_ID = 'cami-svg-sprite';
export const FALLBACK_ICON_SYMBOL_ID = 'cami-ico-1B';

const CLAY3D_ICON_ID_SET: ReadonlySet<string> = new Set<string>(CLAY3D_ICON_IDS);

const SYSTEM_VIEWBOX_BY_ID: Record<SystemSymbolId, string> = {
  'cami-ico-trash': '0 0 24 24',
  'cami-ico-recurrence': '0 0 24 24',
  'cami-ico-recurrence-exception': '0 0 24 24',
  'cami-ico-brand-logo': '0 0 64 64',
};

export interface IconSvgOptions {
  sizePx?: number;
  className?: string;
  ariaLabel?: string;
  title?: string;
  doc?: Document;
}

export interface TrashIconSvgOptions {
  sizePx?: number;
  ariaLabel?: string;
  title?: string;
  className?: string;
  doc?: Document;
}

export interface RecurrenceIconSvgOptions {
  sizePx?: number;
  title?: string;
  ariaLabel?: string;
  className?: string;
  doc?: Document;
}

export interface BrandLogoSvgOptions {
  sizePx?: number;
  title?: string;
  ariaLabel?: string;
  className?: string;
  id?: string;
  doc?: Document;
}

function resolveDocument(doc?: Document): Document | null {
  if (doc) return doc;
  if (typeof document !== 'undefined') return document;
  return null;
}

function normalizeClassTokens(raw?: string): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0 && /^[A-Za-z0-9_-]+$/.test(token));
}

function mergeClassNames(requiredClass: string, extraClass?: string): string {
  const merged = new Set<string>([
    ...normalizeClassTokens(requiredClass),
    ...normalizeClassTokens(extraClass),
  ]);
  return Array.from(merged).join(' ');
}

function normalizeSizePx(sizePx: number | undefined, fallbackPx: number): number {
  if (typeof sizePx !== 'number' || !Number.isFinite(sizePx) || sizePx <= 0) {
    return fallbackPx;
  }
  return Math.max(8, Math.round(sizePx));
}

function isSystemSymbolId(id: string): id is SystemSymbolId {
  return Object.prototype.hasOwnProperty.call(SYSTEM_SYMBOL_MARKUP, id);
}

export function isKnownClay3dIconId(id: string): id is Clay3dIconId {
  return typeof id === 'string' && CLAY3D_ICON_ID_SET.has(id);
}

export function resolveIconSymbolId(iconId: string): string {
  if (typeof iconId !== 'string') return FALLBACK_ICON_SYMBOL_ID;
  const trimmed = iconId.trim();
  if (isKnownClay3dIconId(trimmed)) {
    return `cami-ico-${trimmed}`;
  }
  if (isSystemSymbolId(trimmed)) {
    return trimmed;
  }
  const prefixed = `cami-ico-${trimmed}`;
  if (isSystemSymbolId(prefixed)) {
    return prefixed;
  }
  return FALLBACK_ICON_SYMBOL_ID;
}

function resolveSymbolViewBox(symbolId: string): string {
  if (isSystemSymbolId(symbolId)) {
    return SYSTEM_VIEWBOX_BY_ID[symbolId];
  }
  return '4.5 4.5 55.5 55.5';
}

export function ensureIconSpriteMounted(doc?: Document): SVGSVGElement | null {
  const targetDoc = resolveDocument(doc);
  if (!targetDoc) return null;

  const existing = targetDoc.getElementById(SPRITE_ELEMENT_ID);
  if (existing) {
    return existing as unknown as SVGSVGElement;
  }

  const container = targetDoc.body ?? targetDoc.documentElement;
  if (!container) return null;

  const sprite = targetDoc.createElementNS(SVG_NS, 'svg') as unknown as SVGSVGElement;
  sprite.setAttribute('id', SPRITE_ELEMENT_ID);
  sprite.setAttribute('aria-hidden', 'true');
  sprite.setAttribute('focusable', 'false');
  sprite.setAttribute('width', '0');
  sprite.setAttribute('height', '0');
  sprite.setAttribute('class', 'cami-sr-sprite');
  if (sprite.style) {
    sprite.style.position = 'absolute';
    sprite.style.left = '-9999px';
    sprite.style.top = '-9999px';
    sprite.style.width = '0';
    sprite.style.height = '0';
    sprite.style.visibility = 'hidden';
    sprite.style.overflow = 'hidden';
    sprite.style.pointerEvents = 'none';
  }

  const allSymbols =
    CLAY3D_SHARED_DEFS_MARKUP +
    Object.values(CLAY3D_SYMBOL_MARKUP).join('') +
    Object.values(SYSTEM_SYMBOL_MARKUP).join('');

  sprite.innerHTML = allSymbols;

  const firstChild = container.childNodes?.[0] ?? null;
  if (firstChild) {
    container.insertBefore(sprite, firstChild);
  } else {
    container.appendChild(sprite);
  }

  return sprite;
}

export function createIconSvg(iconId: string, options: IconSvgOptions = {}): SVGSVGElement {
  const targetDoc = resolveDocument(options.doc);
  if (!targetDoc) {
    throw new Error('createIconSvg requiert un Document actif (navigateur ou domTestHarness).');
  }

  const symbolId = resolveIconSymbolId(iconId);
  const sizePx = normalizeSizePx(options.sizePx, 24);
  const svg = targetDoc.createElementNS(SVG_NS, 'svg') as unknown as SVGSVGElement;

  svg.setAttribute('viewBox', resolveSymbolViewBox(symbolId));
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('focusable', 'false');

  if (isKnownClay3dIconId(iconId)) {
    svg.setAttribute('data-clay-icon', iconId);
  }

  const cleanClass = normalizeClassTokens(options.className).join(' ');
  if (cleanClass.length > 0) {
    svg.setAttribute('class', cleanClass);
  }

  const cleanLabel = typeof options.ariaLabel === 'string' ? options.ariaLabel.trim() : '';
  const cleanTitle = typeof options.title === 'string' ? options.title.trim() : '';

  if (cleanLabel.length > 0 || cleanTitle.length > 0) {
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', cleanLabel || cleanTitle);
    if (cleanTitle.length > 0) {
      const titleEl = targetDoc.createElementNS(SVG_NS, 'title');
      titleEl.textContent = cleanTitle;
      svg.appendChild(titleEl);
    }
  } else {
    svg.setAttribute('aria-hidden', 'true');
  }

  const useEl = targetDoc.createElementNS(SVG_NS, 'use');
  useEl.setAttribute('href', `#${symbolId}`);
  svg.appendChild(useEl);

  return svg;
}

export function createTrashIconSvg(options: TrashIconSvgOptions = {}): SVGSVGElement {
  return createIconSvg('cami-ico-trash', {
    sizePx: options.sizePx ?? 18,
    className: mergeClassNames('trash-icon-svg', options.className),
    ariaLabel: options.ariaLabel,
    title: options.title,
    doc: options.doc,
  });
}

export function createRecurrenceIconSvg(
  isException: boolean,
  options: RecurrenceIconSvgOptions = {}
): SVGSVGElement {
  const symbolId: SystemSymbolId = isException
    ? 'cami-ico-recurrence-exception'
    : 'cami-ico-recurrence';
  const baseClass = isException ? 'cami-ico-recurrence-exception' : 'cami-ico-recurrence';

  return createIconSvg(symbolId, {
    sizePx: options.sizePx ?? 18,
    className: mergeClassNames(baseClass, options.className),
    ariaLabel: options.ariaLabel,
    title: options.title,
    doc: options.doc,
  });
}

export function createBrandLogoSvg(options: BrandLogoSvgOptions = {}): SVGSVGElement {
  const svg = createIconSvg('cami-ico-brand-logo', {
    sizePx: options.sizePx ?? 36,
    className: options.className,
    ariaLabel: options.ariaLabel,
    title: options.title,
    doc: options.doc,
  });
  const logoId =
    typeof options.id === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(options.id.trim())
      ? options.id.trim()
      : 'brand-logo';
  svg.setAttribute('id', logoId);
  return svg;
}
