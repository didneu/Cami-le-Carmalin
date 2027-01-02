/**
 * @file src/theme/printSettingsStyle.ts
 * @description Injection dynamique des réglages d'impression propres au Carnet actif
 *   (`printPaperFormat`, `printOrientation`, `printMarginsMm`) via `@media print { @page { ... } }`.
 */

import type { CanonicalSpace } from '../contracts/store.ts';

export const PRINT_PAGE_STYLE_ELEMENT_ID = 'cami-carnet-print-page-style';

function clampPrintMarginsMm(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 12;
  return Math.min(40, Math.max(0, Math.round(raw)));
}

export function buildCarnetPrintPageCss(space: CanonicalSpace | null | undefined): string {
  const payload = space?.payload;
  const paper = payload?.printPaperFormat === 'Letter' ? 'letter' : 'A4';
  const orientation = payload?.printOrientation === 'landscape' ? 'landscape' : 'portrait';
  const marginsMm = clampPrintMarginsMm(payload?.printMarginsMm);
  return `@media print { @page { size: ${paper} ${orientation}; margin: ${marginsMm}mm; } }`;
}

export function syncCarnetPrintPageStyle(
  doc: Document,
  space: CanonicalSpace | null | undefined
): void {
  const css = buildCarnetPrintPageCss(space);
  const existing = doc.getElementById(PRINT_PAGE_STYLE_ELEMENT_ID);
  if (existing) {
    if (existing.textContent !== css) existing.textContent = css;
    return;
  }
  const styleEl = doc.createElement('style');
  styleEl.id = PRINT_PAGE_STYLE_ELEMENT_ID;
  styleEl.textContent = css;
  const host = doc.head ?? doc.documentElement;
  host?.appendChild(styleEl);
}

export function clearCarnetPrintPageStyle(doc: Document): void {
  const existing = doc.getElementById(PRINT_PAGE_STYLE_ELEMENT_ID);
  if (existing?.parentNode) existing.parentNode.removeChild(existing);
}
