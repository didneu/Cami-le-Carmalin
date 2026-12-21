/**
 * @file src/ui-kit/carnetCategoriesManager.ts
 * @description Helpers purs de gestion et reclassement personnel des Catégories de Carnets
 *   (`A1`/`B1`, `user_profile.categoryOverrides` sans mutation du `space` partagé).
 *   Strict DAG `ui-kit`, zéro mutation des entrées, `<= 120` lignes.
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { UserProfile } from '../contracts/extensibility.ts';

/** Longueur maximale autorisée pour un nom de catégorie de Carnet. */
export const MAX_CARNET_CATEGORY_NAME_LENGTH = 60;

/**
 * Résout la catégorie effective d'un Carnet pour l'utilisateur courant :
 * priorité à `userProfile.categoryOverrides[carnetId]`, sinon `defaultCategoryId`, sinon `null`.
 */
export function resolveCarnetCategoryForUser(
  carnetId: UUIDv7,
  defaultCategoryId: string | null | undefined,
  userProfile?: Pick<UserProfile, 'categoryOverrides'> | null
): string | null {
  const override = userProfile?.categoryOverrides?.[carnetId];
  if (typeof override === 'string' && override.trim().length > 0) {
    return override.trim();
  }
  if (typeof defaultCategoryId === 'string' && defaultCategoryId.trim().length > 0) {
    return defaultCategoryId.trim();
  }
  return null;
}

/**
 * Construit un nouveau dictionnaire immuable `categoryOverrides` pour l'utilisateur courant
 * sans jamais muter ni `currentOverrides` ni le `space` partagé du Carnet.
 * Si `nextCategoryId` est vide ou `null`, supprime la surcharge personnelle de ce Carnet.
 */
export function buildUserCategoryOverridePatch(
  currentOverrides: Readonly<Record<UUIDv7, string>> | null | undefined,
  carnetId: UUIDv7,
  nextCategoryId: string | null | undefined
): Record<UUIDv7, string> {
  const next: Record<UUIDv7, string> = {};
  if (currentOverrides) {
    for (const [key, val] of Object.entries(currentOverrides)) {
      if (typeof val === 'string' && val.trim().length > 0) {
        next[key] = val.trim();
      }
    }
  }
  const normalized = typeof nextCategoryId === 'string' ? nextCategoryId.trim() : '';
  if (normalized.length > 0) {
    next[carnetId] = normalized;
  } else {
    delete next[carnetId];
  }
  return next;
}

/**
 * Normalise un nom de catégorie de Carnet :
 * - trim des espaces en extrémité ;
 * - limite à `60` caractères ;
 * - refus (`null`) si chaîne vide ou doublon insensible à la casse dans `existingNames`.
 */
export function normalizeCategoryName(
  raw: string,
  existingNames: readonly string[] = []
): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const bounded = trimmed.slice(0, MAX_CARNET_CATEGORY_NAME_LENGTH).trim();
  if (bounded.length === 0) {
    return null;
  }
  const needle = bounded.toLocaleLowerCase('fr');
  const isDuplicate = existingNames.some(
    (name) => typeof name === 'string' && name.trim().toLocaleLowerCase('fr') === needle
  );
  if (isDuplicate) {
    return null;
  }
  return bounded;
}
