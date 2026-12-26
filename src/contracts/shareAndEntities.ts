/**
 * @file src/contracts/shareAndEntities.ts
 * @description Contrats purs (0 octet runtime) des entités interactives détectées,
 *   de la génération vCard 3.0 et du partage multi-canaux unifié (`4.1c.2`–`4.1c.5`).
 *   Contient exclusivement des déclarations `export type` et `export interface`.
 */

import type { SupportedLocale } from './core.ts';

// ---------------------------------------------------------------------------
// 1. ENTITÉS INTERACTIVES & FOURNISSEURS DE CARTES (`I.11`)
// ---------------------------------------------------------------------------

/** Fournisseur de cartographie PC sélectionné par appareil (`local_device_kv`). */
export type MapProviderId = 'openstreetmap' | 'google' | 'apple';

/** 4 catégories canoniques d'entités interactives cliquables. */
export type InteractiveEntityKind = 'url' | 'email' | 'phone' | 'address';

/** Origine d'une entité : champ structuré explicite ou heuristique lecture seule. */
export type InteractiveEntitySource = 'typed_field' | 'heuristic';

/** Entité interactive détectée avec URI déjà validée par l'allowlist stricte. */
export interface DetectedInteractiveEntity {
  readonly id: string;
  readonly kind: InteractiveEntityKind;
  readonly raw: string;
  readonly normalized: string;
  readonly actionUri: string;
  readonly startIndex: number;
  readonly endIndex: number;
  readonly locale?: SupportedLocale;
  readonly source: InteractiveEntitySource;
}

// ---------------------------------------------------------------------------
// 2. EXPORT CONTACT VCARD 3.0 (RFC 2426)
// ---------------------------------------------------------------------------

/** Entrée structurée pour le générateur pur `vCard 3.0`. */
export interface VCardContactInput {
  readonly fullName: string;
  readonly familyName?: string;
  readonly givenName?: string;
  readonly organization?: string;
  readonly title?: string;
  readonly phones?: readonly string[];
  readonly emails?: readonly string[];
  readonly urls?: readonly string[];
  readonly addresses?: readonly string[];
  readonly note?: string;
  readonly uid?: string;
}

// ---------------------------------------------------------------------------
// 3. PARTAGE MULTI-CANAUX UNIFIÉ (`D.2` + `I.11`)
// ---------------------------------------------------------------------------

/** Plateforme cible pour adapter les séparateurs URI (`&body=` iOS vs `?body=`). */
export type SharePlatform = 'ios' | 'android' | 'desktop';

/** Identifiants canoniques des canaux de partage privés/directs (hors réseaux publics). */
export type ShareChannelId =
  | 'native'
  | 'copy'
  | 'email'
  | 'sms'
  | 'whatsapp'
  | 'telegram'
  | 'signal'
  | 'messenger';

/** Options de composition du texte partagé (Titres + Dates cochées par défaut). */
export interface SharePayloadOptions {
  readonly includeTitles: boolean;
  readonly includeDates: boolean;
  readonly includeDescriptions?: boolean;
  readonly includeNotes?: boolean;
}

/** Plan calculé pour un canal de partage donné, sans exécuter d'ouverture système. */
export interface ShareChannelPlan {
  readonly channel: ShareChannelId;
  readonly available: boolean;
  readonly uri: string | null;
  readonly text: string;
  readonly encodedUriLength: number;
  readonly exceedsUriLimit: boolean;
  readonly maxUriLength: number;
  readonly requiresCopyFallback: boolean;
  readonly isVaultScoped: boolean;
}

/** Paramètres d'entrée de construction d'un plan de canal de partage. */
export interface ShareChannelBuildParams {
  readonly channel: ShareChannelId;
  readonly text: string;
  readonly title?: string;
  readonly subject?: string;
  readonly recipient?: string;
  readonly isVaultScoped: boolean;
  readonly platform?: SharePlatform;
}

/** Contrat d'adaptateur injecté dans `ShareChannelsPanel` (DAG `ui-kit` sans import `compute`). */
export interface ShareChannelAdapter {
  readonly detectPlatform: () => SharePlatform;
  readonly canUseNativeShare: () => boolean;
  readonly canShareFiles: (files: readonly File[]) => boolean;
  readonly buildChannelUri: (params: ShareChannelBuildParams) => ShareChannelPlan;
  readonly buildPlans: (params: Omit<ShareChannelBuildParams, 'channel'>) => readonly ShareChannelPlan[];
}
