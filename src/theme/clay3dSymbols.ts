/**
 * @file src/theme/clay3dSymbols.ts
 * @description Agrégateur historique complet du catalogue vectoriel Clay 3D Satiné
 *   (1B–72B + 73B Passerelle .ics) et 4 symboles système permanents.
 */

import {
  CLAY3D_CORE_SYMBOL_MARKUP,
  CLAY3D_SHARED_DEFS_MARKUP,
  SYSTEM_SYMBOL_MARKUP,
  type SystemSymbolId,
} from './clay3dCoreSymbols.ts';
import { CLAY3D_EXTENDED_SYMBOL_MARKUP } from './clay3dExtendedSymbols.ts';

export const CLAY3D_ICON_IDS = [
  '1B', '2B', '3B', '4B', '5B', '6B', '7B', '8B', '9B', '10B', '11B', '12B',
  '13B', '14B', '15B', '16B', '17B', '18B', '19B', '20B', '21B', '22B', '23B', '24B',
  '25B', '26B', '27B', '28B', '29B', '30B', '31B', '32B', '33B', '34B', '35B', '36B',
  '37B', '38B', '39B', '40B', '41B', '42B', '43B', '44B', '45B', '46B', '47B', '48B',
  '49B', '50B', '51B', '52B', '53B', '54B', '55B', '56B', '57B', '58B', '59B', '60B',
  '61B', '62B', '63B', '64B', '65B', '66B', '67B', '68B', '69B', '70B', '71B', '72B',
  '73B',
] as const;

export type Clay3dIconId = (typeof CLAY3D_ICON_IDS)[number];

export const CLAY3D_VARIANT_ICON_IDS = ['11B_unlocked', '13B_collapse', '39B_collapse'] as const;

export const ALL_CLAY3D_ICON_IDS = [
  ...CLAY3D_ICON_IDS,
  ...CLAY3D_VARIANT_ICON_IDS,
] as const;

export type AllClay3dIconId = (typeof ALL_CLAY3D_ICON_IDS)[number];

export {
  CLAY3D_SHARED_DEFS_MARKUP,
  SYSTEM_SYMBOL_MARKUP,
  type SystemSymbolId,
};

export const CLAY3D_SYMBOL_MARKUP: Readonly<Record<AllClay3dIconId, string>> = Object.freeze({
  ...CLAY3D_CORE_SYMBOL_MARKUP,
  ...CLAY3D_EXTENDED_SYMBOL_MARKUP,
} as Record<AllClay3dIconId, string>);
