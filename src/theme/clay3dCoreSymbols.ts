/**
 * @file src/theme/clay3dCoreSymbols.ts
 * @description Noyau vectoriel Clay 3D monté immédiatement au démarrage :
 *   dégradés partagés, 4 symboles système permanents et 21 icônes du premier écran.
 */

export const CLAY3D_CORE_ICON_IDS = [
  '1B', '2B', '3B', '4B', '5B', '6B', '8B', '9B', '10B', '11B', '11B_unlocked',
  '13B', '13B_collapse', '17B', '18B', '25B', '26B', '29B', '33B', '57B', '73B',
] as const;

export type CoreClay3dIconId = (typeof CLAY3D_CORE_ICON_IDS)[number];

export type SystemSymbolId =
  | 'cami-ico-trash'
  | 'cami-ico-recurrence'
  | 'cami-ico-recurrence-exception'
  | 'cami-ico-brand-logo';

export type ClayPaletteKey =
  | 'blue' | 'cyan' | 'emerald' | 'amber' | 'rose'
  | 'violet' | 'slate' | 'indigo' | 'orange' | 'teal';

interface ClayPaletteColors {
  light: string;
  mid: string;
  dark: string;
}

const CLAY_PALETTES: Record<ClayPaletteKey, ClayPaletteColors> = {
  blue: { light: '#93c5fd', mid: '#2563eb', dark: '#1e3a8a' },
  cyan: { light: '#a5f3fc', mid: '#0891b2', dark: '#155e75' },
  emerald: { light: '#6ee7b7', mid: '#059669', dark: '#065f46' },
  amber: { light: '#fde68a', mid: '#d97706', dark: '#92400e' },
  rose: { light: '#fda4af', mid: '#e11d48', dark: '#9f1239' },
  violet: { light: '#ddd6fe', mid: '#7c3aed', dark: '#4c1d95' },
  slate: { light: '#cbd5e1', mid: '#475569', dark: '#1e293b' },
  indigo: { light: '#c7d2fe', mid: '#4f46e5', dark: '#312e81' },
  orange: { light: '#fed7aa', mid: '#ea580c', dark: '#9a3412' },
  teal: { light: '#99f6e4', mid: '#0d9488', dark: '#115e59' },
};

export const CLAY3D_SHARED_DEFS_MARKUP: string = (() => {
  const whiteGrad =
    '<radialGradient id="clayWhite" cx="32%" cy="25%" r="76%"><stop offset="0%" stop-color="#ffffff"/><stop offset="62%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#94a3b8"/></radialGradient>';
  const palGrads = (Object.keys(CLAY_PALETTES) as ClayPaletteKey[])
    .map((key) => {
      const p = CLAY_PALETTES[key];
      return (
        `<radialGradient id="clayBg_${key}" cx="30%" cy="24%" r="78%"><stop offset="0%" stop-color="${p.light}"/><stop offset="48%" stop-color="${p.mid}"/><stop offset="100%" stop-color="${p.dark}"/></radialGradient>` +
        `<radialGradient id="clayAcc_${key}" cx="30%" cy="24%" r="76%"><stop offset="0%" stop-color="${p.light}"/><stop offset="52%" stop-color="${p.mid}"/><stop offset="100%" stop-color="${p.dark}"/></radialGradient>`
      );
    })
    .join('');
  return `<defs>${whiteGrad}${palGrads}</defs>`;
})();

export const CLAY3D_MOTIFS = {
  checkBadge: (acc: ClayPaletteKey, x = 44, y = 44, r = 10): string =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#clayAcc_${acc})" stroke="#fff" stroke-width="1.6"/><path d="M${x - r * 0.42} ${y} L${x - r * 0.1} ${y + r * 0.34} L${x + r * 0.46} ${y - r * 0.34}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  plusBadge: (acc: ClayPaletteKey, x = 45, y = 44, r = 10): string =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#clayAcc_${acc})" stroke="#fff" stroke-width="1.6"/><path d="M${x} ${y - r * 0.48} V${y + r * 0.48} M${x - r * 0.48} ${y} H${x + r * 0.48}" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`,
  minusBadge: (acc: ClayPaletteKey, x = 45, y = 44, r = 10): string =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#clayAcc_${acc})" stroke="#fff" stroke-width="1.6"/><path d="M${x - r * 0.48} ${y} H${x + r * 0.48}" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>`,
  docSheet: (x = 16, y = 12, w = 30, h = 38): string =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="url(#clayWhite)"/><path d="M${x + w - 9} ${y} L${x + w} ${y + 9} H${x + w - 7} A2 2 0 0 1 ${x + w - 9} ${y + 7} Z" fill="#cbd5e1"/>`,
  calBase: (headerFill = '#ef4444'): string =>
    `<rect x="13" y="15" width="38" height="35" rx="7" fill="url(#clayWhite)"/><path d="M13 22 A7 7 0 0 1 20 15 H44 A7 7 0 0 1 51 22 V25 H13 Z" fill="${headerFill}"/><rect x="21" y="11" width="4.5" height="9" rx="2.2" fill="#e2e8f0" stroke="#64748b" stroke-width="1"/><rect x="38.5" y="11" width="4.5" height="9" rx="2.2" fill="#e2e8f0" stroke="#64748b" stroke-width="1"/>`,
  folderBody: (acc: ClayPaletteKey): string =>
    `<path d="M12 20 A4 4 0 0 1 16 16 H26 L30 20 H48 A4 4 0 0 1 52 24 V45 A5 5 0 0 1 47 50 H17 A5 5 0 0 1 12 45 Z" fill="url(#clayAcc_${acc})"/><rect x="16" y="22" width="32" height="14" rx="3" fill="url(#clayWhite)"/><path d="M11 28 H53 L50 46 A4 4 0 0 1 46 50 H18 A4 4 0 0 1 14 46 Z" fill="url(#clayAcc_${acc})" stroke="#fff" stroke-opacity="0.4" stroke-width="1.2"/>`,
  gearBody: (fillRef: string): string =>
    `${Array.from({ length: 8 }, (_, i) => `<rect x="28.5" y="11" width="7" height="9" rx="2.5" transform="rotate(${i * 45} 32 32)" fill="${fillRef}"/>`).join('')}<circle cx="32" cy="32" r="15" fill="${fillRef}"/><circle cx="32" cy="32" r="6.8" fill="#0f172a" stroke="#fff" stroke-width="2"/>`,
};

export interface ClayIconDef {
  bg: ClayPaletteKey;
  motif: string;
}

export function buildClaySymbol(id: string, spec: ClayIconDef): string {
  const tile =
    `<rect x="5" y="6.5" width="54" height="53.2" rx="18" fill="#020617" fill-opacity="0.38"/>` +
    `<rect x="5" y="5" width="54" height="53.5" rx="18" fill="url(#clayBg_${spec.bg})"/>` +
    `<path d="M16 9.5 C26 6.8, 40 7.2, 48 11.5" fill="none" stroke="#ffffff" stroke-opacity="0.48" stroke-width="2.6" stroke-linecap="round"/>` +
    `<rect x="6" y="6" width="52" height="51.5" rx="17" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.4"/>` +
    spec.motif;
  return `<symbol id="cami-ico-${id}" viewBox="4.5 4.5 55.5 55.5">${tile}</symbol>`;
}

const M = CLAY3D_MOTIFS;

const CORE_SPECS: Record<CoreClay3dIconId, ClayIconDef> = {
  '1B': { bg: 'blue', motif: `${M.calBase('#1d4ed8')}<path d="M23 36 L29.5 42.5 L42 29.5" fill="none" stroke="#059669" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>${M.checkBadge('emerald', 46, 45, 8.5)}` },
  '2B': { bg: 'blue', motif: `<path d="M18 39 H45 A8 8 0 0 0 45 23 A11 11 0 0 0 24 21 A8.5 8.5 0 0 0 18 39 Z" fill="url(#clayWhite)"/><rect x="22" y="34" width="18" height="13" rx="3.5" fill="url(#clayAcc_amber)"/>${M.checkBadge('amber', 46, 44, 8)}` },
  '3B': { bg: 'slate', motif: `<path d="M23 28 V21 A9 9 0 0 1 41 21 V28" fill="none" stroke="#e2e8f0" stroke-width="5.5" stroke-linecap="round"/><rect x="17" y="27" width="30" height="23" rx="6.5" fill="url(#clayAcc_amber)"/><circle cx="32" cy="37" r="3.4" fill="#451a03"/><rect x="30.4" y="38" width="3.2" height="6" rx="1.5" fill="#451a03"/>` },
  '4B': { bg: 'emerald', motif: `<path d="M46 28 A15 15 0 0 0 20 20" fill="none" stroke="url(#clayWhite)" stroke-width="6" stroke-linecap="round"/><polygon points="15,25 19,14 27,23" fill="url(#clayWhite)"/><path d="M18 36 A15 15 0 0 0 44 44" fill="none" stroke="url(#clayAcc_cyan)" stroke-width="6" stroke-linecap="round"/><polygon points="49,39 45,50 37,41" fill="url(#clayAcc_cyan)"/>` },
  '5B': { bg: 'indigo', motif: `<g transform="rotate(-42 32 32)"><rect x="26" y="14" width="12" height="28" rx="2.5" fill="url(#clayAcc_amber)"/><rect x="26" y="9" width="12" height="7" rx="3" fill="#fb7185"/><rect x="26" y="15" width="12" height="3" fill="#e2e8f0"/><polygon points="26,42 38,42 32,53" fill="#fde68a"/><polygon points="29.5,48.5 34.5,48.5 32,53" fill="#1e293b"/></g>` },
  '6B': { bg: 'blue', motif: `<path d="M15 13 H42 L49 20 V47 A4 4 0 0 1 45 51 H19 A4 4 0 0 1 15 47 Z" fill="url(#clayWhite)"/><rect x="21" y="13" width="17" height="11" rx="2" fill="#64748b"/><rect x="20" y="32" width="24" height="16" rx="3" fill="#3b82f6"/>${M.checkBadge('emerald', 46, 45, 8)}` },
  '8B': { bg: 'blue', motif: `<path d="M11 32 C17 20, 47 20, 53 32 C47 44, 17 44, 11 32 Z" fill="url(#clayWhite)"/><circle cx="32" cy="32" r="8.5" fill="#2563eb"/><circle cx="32" cy="32" r="4" fill="#0f172a"/><circle cx="29.5" cy="29.5" r="2.2" fill="#fff"/>${M.checkBadge('emerald', 46, 44, 8)}` },
  '9B': { bg: 'violet', motif: `<path d="M18 27 V24 A6 6 0 0 1 24 18 H42" fill="none" stroke="url(#clayWhite)" stroke-width="5.5" stroke-linecap="round"/><polygon points="40,12 49,18 40,24" fill="url(#clayWhite)"/><path d="M46 37 V40 A6 6 0 0 1 40 46 H22" fill="none" stroke="url(#clayAcc_amber)" stroke-width="5.5" stroke-linecap="round"/><polygon points="24,40 15,46 24,52" fill="url(#clayAcc_amber)"/>` },
  '10B': { bg: 'blue', motif: `<rect x="20" y="13" width="30" height="30" rx="8" fill="#93c5fd" opacity="0.75"/><rect x="14" y="20" width="30" height="30" rx="8" fill="url(#clayAcc_emerald)"/><path d="M21 35 L27.5 41.5 L38 29" fill="none" stroke="#fff" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>` },
  '11B': { bg: 'slate', motif: `<rect x="13" y="14" width="20" height="11" rx="4" fill="url(#clayWhite)"/><path d="M21 25 V39 H30" fill="none" stroke="#93c5fd" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="28" y="33" width="22" height="12" rx="4" fill="#60a5fa"/><rect x="39" y="15" width="12" height="10" rx="3" fill="url(#clayAcc_amber)"/><path d="M42 15 V12.5 A3 3 0 0 1 48 12.5 V15" fill="none" stroke="#fde68a" stroke-width="2.4"/>` },
  '11B_unlocked': { bg: 'emerald', motif: `<rect x="13" y="14" width="20" height="11" rx="4" fill="url(#clayWhite)"/><path d="M21 25 V39 H30" fill="none" stroke="#a7f3d0" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="28" y="33" width="22" height="12" rx="4" fill="#6ee7b7"/>${M.checkBadge('amber', 45, 20, 7.5)}` },
  '13B': { bg: 'blue', motif: `<path d="M24 24 L14 14 M13 22 V13 H22" fill="none" stroke="url(#clayWhite)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M40 24 L50 14 M42 13 H51 V22" fill="none" stroke="url(#clayAcc_amber)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 40 L14 50 M13 42 V51 H22" fill="none" stroke="url(#clayAcc_amber)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M40 40 L50 50 M42 51 H51 V42" fill="none" stroke="url(#clayWhite)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><rect x="27" y="27" width="10" height="10" rx="3" fill="url(#clayWhite)"/>` },
  '13B_collapse': { bg: 'indigo', motif: `<path d="M13 13 L23 23 M15 24 H24 V15" fill="none" stroke="url(#clayWhite)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M51 13 L41 23 M49 24 H40 V15" fill="none" stroke="url(#clayAcc_amber)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 51 L23 41 M15 40 H24 V49" fill="none" stroke="url(#clayAcc_amber)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M51 51 L41 41 M49 40 H40 V49" fill="none" stroke="url(#clayWhite)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><rect x="27.5" y="27.5" width="9" height="9" rx="2.8" fill="url(#clayWhite)"/>` },
  '17B': { bg: 'blue', motif: `<path d="M13 16 H51 L36 33 V47 L28 43 V33 Z" fill="url(#clayWhite)" stroke="#bfdbfe" stroke-width="1"/><ellipse cx="32" cy="16" rx="19" ry="4" fill="#93c5fd"/><circle cx="45" cy="43" r="8" fill="url(#clayAcc_amber)" stroke="#fff" stroke-width="1.6"/>` },
  '18B': { bg: 'indigo', motif: `<rect x="13" y="16" width="22" height="6.5" rx="3.2" fill="url(#clayWhite)"/><rect x="13" y="28.5" width="16" height="6.5" rx="3.2" fill="#c7d2fe"/><rect x="13" y="41" width="10" height="6.5" rx="3.2" fill="#93c5fd"/><line x1="43" y1="15" x2="43" y2="43" stroke="url(#clayAcc_amber)" stroke-width="5" stroke-linecap="round"/><polygon points="35.5,39 43,50 50.5,39" fill="url(#clayAcc_amber)"/>` },
  '25B': { bg: 'emerald', motif: `<circle cx="32" cy="32" r="18" fill="url(#clayWhite)"/><path d="M32 21 V43 M21 32 H43" stroke="#059669" stroke-width="6" stroke-linecap="round"/>` },
  '26B': { bg: 'rose', motif: `<rect x="25" y="13" width="14" height="22" rx="7" fill="url(#clayWhite)"/><path d="M19 28 A13 13 0 0 0 45 28" fill="none" stroke="url(#clayAcc_amber)" stroke-width="4" stroke-linecap="round"/><line x1="32" y1="41" x2="32" y2="49" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/><line x1="24" y1="49" x2="40" y2="49" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>` },
  '29B': { bg: 'slate', motif: `<rect x="20" y="12" width="24" height="12" rx="2.5" fill="#e2e8f0"/><rect x="13" y="22" width="38" height="18" rx="6" fill="url(#clayWhite)"/><rect x="20" y="34" width="24" height="16" rx="2.5" fill="#ffffff" stroke="#94a3b8" stroke-width="1.2"/><circle cx="43" cy="28" r="2.6" fill="#06b6d4"/>` },
  '33B': { bg: 'indigo', motif: `<line x1="39" y1="39" x2="50" y2="50" stroke="#fde68a" stroke-width="6.5" stroke-linecap="round"/><circle cx="28" cy="28" r="14" fill="url(#clayWhite)"/><path d="M28 22 V34 M22 28 H34" stroke="#059669" stroke-width="4.5" stroke-linecap="round"/>` },
  '57B': { bg: 'slate', motif: M.gearBody('url(#clayWhite)') },
  '73B': { bg: 'teal', motif: `<rect x="12" y="14" width="30" height="27" rx="5.5" fill="url(#clayWhite)"/><path d="M12 19.5 A5.5 5.5 0 0 1 17.5 14 H36.5 A5.5 5.5 0 0 1 42 19.5 V22 H12 Z" fill="#0f766e"/><rect x="18" y="10.5" width="3.8" height="7" rx="1.9" fill="#e2e8f0" stroke="#475569" stroke-width="0.9"/><rect x="32.2" y="10.5" width="3.8" height="7" rx="1.9" fill="#e2e8f0" stroke="#475569" stroke-width="0.9"/><rect x="24" y="29" width="28" height="20" rx="4.5" fill="url(#clayAcc_amber)" stroke="#ffffff" stroke-width="1.6"/><path d="M25.5 31 L38 40.5 L50.5 31" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` },
};

export const CLAY3D_CORE_SYMBOL_MARKUP: Readonly<Record<CoreClay3dIconId, string>> = Object.freeze(
  CLAY3D_CORE_ICON_IDS.reduce((acc, id) => {
    acc[id] = buildClaySymbol(id, CORE_SPECS[id]);
    return acc;
  }, {} as Record<CoreClay3dIconId, string>)
);

export const SYSTEM_SYMBOL_MARKUP: Readonly<Record<SystemSymbolId, string>> = Object.freeze({
  'cami-ico-trash':
    '<symbol id="cami-ico-trash" viewBox="0 0 24 24">' +
    '<path d="M3 6h18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<line x1="10" y1="11" x2="10" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
    '<line x1="14" y1="11" x2="14" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
    '</symbol>',
  'cami-ico-recurrence':
    '<symbol id="cami-ico-recurrence" viewBox="0 0 24 24">' +
    '<path d="M20 11a8 8 0 0 0-13.66-5.66L4 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M4 3v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M4 13a8 8 0 0 0 13.66 5.66L20 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M20 21v-5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</symbol>',
  'cami-ico-recurrence-exception':
    '<symbol id="cami-ico-recurrence-exception" viewBox="0 0 24 24">' +
    '<path d="M20 11a8 8 0 0 0-13.66-5.66L4 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M4 3v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M4 13a8 8 0 0 0 8 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M10 14l4.5-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M18 13v4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
    '<circle cx="18" cy="20.2" r="1.2" fill="currentColor"/>' +
    '</symbol>',
  'cami-ico-brand-logo':
    '<symbol id="cami-ico-brand-logo" viewBox="0 0 64 64">' +
    '<rect x="5" y="6.5" width="54" height="53.2" rx="18" fill="#020617" fill-opacity="0.38"/>' +
    '<rect x="5" y="5" width="54" height="53.5" rx="18" fill="url(#clayBg_indigo)"/>' +
    '<path d="M16 9.5 C26 6.8, 40 7.2, 48 11.5" fill="none" stroke="#ffffff" stroke-opacity="0.48" stroke-width="2.6" stroke-linecap="round"/>' +
    '<rect x="6" y="6" width="52" height="51.5" rx="17" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.4"/>' +
    '<path d="M18 25 L23 14 L30 22 H34 L41 14 L46 25 V39 A14 14 0 0 1 18 39 Z" fill="url(#clayAcc_amber)" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<path d="M23 33 C23 27 41 27 41 33 V40 A9 9 0 0 1 23 40 Z" fill="url(#clayWhite)"/>' +
    '<circle cx="28" cy="34" r="2.1" fill="#1e293b"/>' +
    '<circle cx="36" cy="34" r="2.1" fill="#1e293b"/>' +
    '<path d="M29.5 39.5 Q32 42 34.5 39.5" fill="none" stroke="#e11d48" stroke-width="2" stroke-linecap="round"/>' +
    '</symbol>',
});
