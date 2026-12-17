/**
 * @file src/theme/visualBootCache.ts
 * @description Micro-cache visuel jetable strictement borné aux 3 clés autorisées
 *   dans localStorage pour éviter tout flash blanc au démarrage (REGLES_PROJET.md §3.5).
 *   Plafond modulaire strict <= 200 lignes.
 */

import type { DensityId, ThemeId } from '../contracts/core.ts';

export interface VisualBootCacheData {
  readonly theme: ThemeId;
  readonly density: DensityId;
  readonly accent: string;
}

/**
 * Normalise un identifiant de thème avec migration transparente depuis la v1
 * ('sombre' -> 'dark', 'clair' -> 'light', 'leger' -> 'leger', 'forest' -> 'forest', repli 'dark').
 */
export function normalizeThemeId(raw: unknown): ThemeId {
  if (typeof raw !== 'string') {
    return 'dark';
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'sombre' || normalized === 'dark') {
    return 'dark';
  }
  if (normalized === 'clair' || normalized === 'light') {
    return 'light';
  }
  if (normalized === 'forest') {
    return 'forest';
  }
  if (normalized === 'leger') {
    return 'leger';
  }
  return 'dark';
}

/**
 * Normalise la densité d'affichage ('compact', 'normal', 'comfort', repli 'normal').
 */
export function normalizeDensityId(raw: unknown): DensityId {
  if (typeof raw !== 'string') {
    return 'normal';
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'compact' || normalized === 'comfort' || normalized === 'normal') {
    return normalized;
  }
  return 'normal';
}

const VALID_ACCENT_TONES = new Set(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);

/**
 * Normalise la teinte d'accentuation symbolique (CarnetToneId '1'..'12' ou chaîne vide '').
 */
export function normalizeAccent(raw: unknown): string {
  if (typeof raw !== 'string') {
    return '';
  }
  const trimmed = raw.trim();
  return VALID_ACCENT_TONES.has(trimmed) ? trimmed : '';
}

/**
 * Lit le micro-cache visuel au boot de manière sécurisée (try/catch défensif).
 * Seules 3 clés littérales sont interrogées.
 */
export function readVisualBootCache(): VisualBootCacheData {
  try {
    if (typeof localStorage === 'undefined') {
      return { theme: 'dark', density: 'normal', accent: '' };
    }
    const rawTheme = localStorage.getItem('cami_v2_theme');
    const rawAccent = localStorage.getItem('cami_v2_accent');
    const rawDensity = localStorage.getItem('cami_v2_density');
    return {
      theme: normalizeThemeId(rawTheme),
      density: normalizeDensityId(rawDensity),
      accent: normalizeAccent(rawAccent),
    };
  } catch {
    return { theme: 'dark', density: 'normal', accent: '' };
  }
}

/**
 * Écrit dans le micro-cache visuel au fil des modifications de thèmes/densité.
 * Contrainte architectureGuard : seules les 3 clés littérales autorisées sont modifiées.
 */
export function writeVisualBootCache(patch: {
  theme?: ThemeId;
  density?: DensityId;
  accent?: string;
}): void {
  try {
    if (typeof localStorage === 'undefined') {
      return;
    }
    if (patch.theme !== undefined) {
      localStorage.setItem('cami_v2_theme', patch.theme);
    }
    if (patch.accent !== undefined) {
      localStorage.setItem('cami_v2_accent', patch.accent);
    }
    if (patch.density !== undefined) {
      localStorage.setItem('cami_v2_density', patch.density);
    }
  } catch {
    // Mode défensif : ignorer silencieusement si navigation privée ou quota dépassé
  }
}

/**
 * Réinitialise le micro-cache visuel via 3 removeItem explicites.
 * Interdiction absolue d'appeler localStorage.clear() (architectureGuard.test.ts).
 */
export function clearVisualBootCache(): void {
  try {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.removeItem('cami_v2_theme');
    localStorage.removeItem('cami_v2_accent');
    localStorage.removeItem('cami_v2_density');
  } catch {
    // Mode défensif
  }
}
