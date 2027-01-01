/**
 * @file src/theme/themeController.ts
 * @description Contrôleur runtime des thèmes, de la densité et de l'agrandissement dissocié
 *   (REGLES_PROJET.md §3.2, REGLES_UI_UX.md §1 & §2).
 *   Plafond modulaire strict <= 280 lignes.
 */

import type { DensityId, ThemeId } from '../contracts/core.ts';
import type { DeviceZoomPrefs } from '../contracts/store.ts';
import {
  normalizeDensityId,
  normalizeThemeId,
  readVisualBootCache,
  writeVisualBootCache,
} from './visualBootCache.ts';

/**
 * Couleurs hexadécimales standard des 4 thèmes pour la balise <meta name="theme-color">.
 * Autorisé dans src/theme/ (architectureGuard.test.ts ligne 221).
 */
export const THEME_COLOR_META_MAP: Record<ThemeId, string> = {
  dark: '#0b1120',
  light: '#f8fafc',
  forest: '#0d1a16',
  leger: '#dfe5ee',
};

export const DATA_SCALE_MIN_PCT = 50;
export const DATA_SCALE_MAX_PCT = 200;
export const UI_SCALE_MIN_PCT = 75;
export const UI_SCALE_MAX_PCT = 150;
export const ZOOM_STEP_PCT = 5;

export const DEFAULT_ZOOM_PREFS: DeviceZoomPrefs = {
  dataScalePct: 100,
  uiScalePct: 100,
  pinchEnabled: true,
};

/** Représentation allégée du document hôte pour compatibilité Node et navigateurs. */
export interface DocumentLike {
  documentElement?: {
    setAttribute(name: string, value: string): void;
    getAttribute(name: string): string | null;
    style?: {
      setProperty(name: string, value: string): void;
      getPropertyValue(name: string): string;
      removeProperty(name: string): string;
      transform?: string;
    };
  } | null;
  head?: {
    appendChild(node: any): any;
  } | null;
  querySelector?(selector: string): any;
  createElement?(tagName: string): any;
}

let activeZoomPrefs: DeviceZoomPrefs = { ...DEFAULT_ZOOM_PREFS };
let activeTheme: ThemeId = 'dark';

/**
 * Borne et arrondit strictement le pourcentage de zoom des données [50..200] % (sécurisé contre NaN/Infinity).
 */
export function clampDataScalePct(pct: number): number {
  if (!Number.isFinite(pct) || Number.isNaN(pct)) {
    return 100;
  }
  const rounded = Math.round(pct);
  return Math.min(DATA_SCALE_MAX_PCT, Math.max(DATA_SCALE_MIN_PCT, rounded));
}

/**
 * Borne et arrondit strictement le pourcentage de zoom de l'UI [75..150] % (sécurisé contre NaN/Infinity).
 */
export function clampUiScalePct(pct: number): number {
  if (!Number.isFinite(pct) || Number.isNaN(pct)) {
    return 100;
  }
  const rounded = Math.round(pct);
  return Math.min(UI_SCALE_MAX_PCT, Math.max(UI_SCALE_MIN_PCT, rounded));
}

/**
 * Calcule le nouveau zoom par pas fixe de 5 % selon la cible ('data' ou 'ui').
 */
export function stepZoomPct(current: number, deltaSteps: number, kind: 'data' | 'ui'): number {
  const safeCurrent = Number.isFinite(current) ? current : 100;
  const safeDelta = Number.isFinite(deltaSteps) ? deltaSteps : 0;
  const target = safeCurrent + safeDelta * ZOOM_STEP_PCT;
  return kind === 'data' ? clampDataScalePct(target) : clampUiScalePct(target);
}

/**
 * Récupère les préférences de zoom actives en mémoire.
 */
export function getActiveZoomPrefs(): DeviceZoomPrefs {
  return { ...activeZoomPrefs };
}

/**
 * Récupère le thème actif courant (en priorité depuis `data-theme` du DOM, sinon repli mémoire).
 */
export function getActiveTheme(doc?: DocumentLike): ThemeId {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? (document as unknown as DocumentLike) : undefined);
  const attr = targetDoc?.documentElement?.getAttribute?.('data-theme');
  if (attr && attr.trim().length > 0) {
    return normalizeThemeId(attr);
  }
  return activeTheme;
}

/**
 * Applique le thème visuel sur le DOM (data-theme et meta theme-color) et le persiste dans le micro-cache.
 */
export function applyTheme(theme: ThemeId, doc?: DocumentLike, persist = true): ThemeId {
  const safeTheme = normalizeThemeId(theme);
  activeTheme = safeTheme;
  const targetDoc = doc ?? (typeof document !== 'undefined' ? (document as unknown as DocumentLike) : undefined);

  if (targetDoc?.documentElement) {
    targetDoc.documentElement.setAttribute('data-theme', safeTheme);
  }

  if (targetDoc) {
    const metaColor = THEME_COLOR_META_MAP[safeTheme];
    let metaEl = targetDoc.querySelector ? targetDoc.querySelector('meta[name="theme-color"]') : null;
    if (!metaEl && targetDoc.createElement && targetDoc.head) {
      metaEl = targetDoc.createElement('meta');
      metaEl.setAttribute('name', 'theme-color');
      targetDoc.head.appendChild(metaEl);
    }
    if (metaEl && typeof metaEl.setAttribute === 'function') {
      metaEl.setAttribute('content', metaColor);
    }
  }

  if (persist) writeVisualBootCache({ theme: safeTheme });
  return safeTheme;
}

/**
 * Applique la densité d'affichage sur le DOM (data-density) et la persiste dans le micro-cache.
 */
export function applyDensity(density: DensityId, doc?: DocumentLike, persist = true): DensityId {
  const safeDensity = normalizeDensityId(density);
  const targetDoc = doc ?? (typeof document !== 'undefined' ? (document as unknown as DocumentLike) : undefined);

  if (targetDoc?.documentElement) {
    targetDoc.documentElement.setAttribute('data-density', safeDensity);
  }

  if (persist) writeVisualBootCache({ density: safeDensity });
  return safeDensity;
}

/**
 * Applique les préférences de zoom dissociées sur documentElement.style via --cami-scale-data et --cami-scale-ui.
 * Invariant mécanique : interdiction absolue de toucher à transform (REGLES_UI_UX.md §2).
 */
export function applyZoomPrefs(
  prefs: Partial<DeviceZoomPrefs>,
  doc?: DocumentLike
): DeviceZoomPrefs {
  const dataScalePct = clampDataScalePct(prefs.dataScalePct ?? activeZoomPrefs.dataScalePct);
  const uiScalePct = clampUiScalePct(prefs.uiScalePct ?? activeZoomPrefs.uiScalePct);
  const pinchEnabled = prefs.pinchEnabled ?? activeZoomPrefs.pinchEnabled;

  const targetDoc = doc ?? (typeof document !== 'undefined' ? (document as unknown as DocumentLike) : undefined);

  if (targetDoc?.documentElement?.style) {
    const dataRatio = (dataScalePct / 100).toString();
    const uiRatio = (uiScalePct / 100).toString();
    targetDoc.documentElement.style.setProperty('--cami-scale-data', dataRatio);
    targetDoc.documentElement.style.setProperty('--cami-scale-ui', uiRatio);
  }

  activeZoomPrefs = { dataScalePct, uiScalePct, pinchEnabled };
  return { ...activeZoomPrefs };
}

/**
 * Réinitialise le zoom à 100 % pour les données et l'UI tout en conservant l'état pinchEnabled.
 */
export function resetZoomPrefs(doc?: DocumentLike): DeviceZoomPrefs {
  return applyZoomPrefs(
    {
      dataScalePct: 100,
      uiScalePct: 100,
      pinchEnabled: activeZoomPrefs.pinchEnabled,
    },
    doc
  );
}

/**
 * Lit le micro-cache anti-flash au démarrage et applique thème et densité immédiatement.
 */
export function applyBootVisualCache(doc?: DocumentLike): {
  theme: ThemeId;
  density: DensityId;
  accent: string | null;
} {
  const cache = readVisualBootCache();
  applyTheme(cache.theme, doc, false);
  applyDensity(cache.density, doc, false);
  return {
    theme: cache.theme,
    density: cache.density,
    accent: cache.accent.length > 0 ? cache.accent : null,
  };
}

/**
 * Resynchronise thème, densité et zoom depuis les magasins canoniques (spaces + local_device_kv)
 * dès que le DataWorker est opérationnel.
 */
export function syncThemeFromCanonicalStores(
  globalTheme: unknown,
  deviceDensity: unknown,
  deviceZoom?: Partial<DeviceZoomPrefs>,
  doc?: DocumentLike
): {
  theme: ThemeId;
  density: DensityId;
  zoomPrefs: DeviceZoomPrefs;
} {
  const theme = applyTheme(normalizeThemeId(globalTheme), doc);
  const density = applyDensity(normalizeDensityId(deviceDensity), doc);
  const zoomPrefs = applyZoomPrefs(deviceZoom ?? DEFAULT_ZOOM_PREFS, doc);
  return { theme, density, zoomPrefs };
}
