/**
 * @file src/compute/shareChannels.ts
 * @description Moteur pur sans DOM (<= 14 Ko) de partage multi-canaux unifié (`D.2` + `I.11`) :
 *   - détection des capacités Web Share API (`navigator.share`, `canShare({ files })`) et OS ;
 *   - formatage texte des éléments (`TextExportConfig`, défaut Titres + Dates, dates locales sans dérive UTC) ;
 *   - `buildSmsUri` multi-OS (`&body=` iOS vs `?body=` Android/Desktop) ;
 *   - canaux privés/directs uniquement (zéro réseau public) ;
 *   - garde-fou strict <= 1 500 caractères encodés sans troncature silencieuse + Fail-Closed `isVaultScoped`.
 */

import type { JsonObject } from '../contracts/core.ts';
import type { TextExportConfig } from '../contracts/store.ts';
import type {
  ShareChannelAdapter,
  ShareChannelBuildParams,
  ShareChannelId,
  ShareChannelPlan,
  SharePayloadOptions,
  SharePlatform,
} from '../contracts/shareAndEntities.ts';
import { parseIsoDateParts } from './dateTimeMath.ts';

export const MAX_SHARE_URI_ENCODED_CHARS = 1_500;

/** Liste canonique des canaux directs privés (exclusion stricte de tout réseau social public). */
export const DIRECT_SHARE_CHANNEL_IDS: readonly ShareChannelId[] = [
  'native',
  'copy',
  'email',
  'sms',
  'whatsapp',
  'telegram',
  'signal',
  'messenger',
];

/** Sous-ensemble minimal compatible `CanonicalRecord` pour le formatage de partage. */
export interface ShareFormattableRecord {
  readonly id?: string;
  readonly title: string;
  readonly startLocal?: string | null;
  readonly endLocal?: string | null;
  readonly dueLocal?: string | null;
  readonly statusCode?: string | null;
  readonly priorityCode?: string | null;
  readonly facets?: Record<string, JsonObject>;
}

export type ShareFormatConfig = Partial<TextExportConfig> & Partial<SharePayloadOptions>;

export interface SharePayloadData {
  readonly title?: string;
  readonly text?: string;
  readonly url?: string;
  readonly files?: File[];
}

export interface ShareNavigatorLike {
  readonly userAgent?: string;
  readonly share?: (data: SharePayloadData) => Promise<void>;
  readonly canShare?: (data?: SharePayloadData) => boolean;
}

export interface ShareCapabilities {
  readonly platform: SharePlatform;
  readonly canUseNativeShare: boolean;
  readonly canShareFiles: boolean;
}

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function pad4(value: number): string {
  return String(value).padStart(4, '0');
}

/** Formate une date/heure locale ISO sans jamais passer par `Date.toISOString()` ni dérive UTC. */
export function formatLocalIsoDateForShare(iso: string | null | undefined): string {
  if (typeof iso !== 'string' || !iso.trim()) return '';
  const parts = parseIsoDateParts(iso.trim());
  if (!parts) return '';
  const datePart = `${pad2(parts.day)}/${pad2(parts.month)}/${pad4(parts.year)}`;
  if (parts.isDateOnly) {
    return datePart;
  }
  return `${datePart} ${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

function readCoreFacetText(record: ShareFormattableRecord, key: 'description' | 'notes'): string {
  const core = record.facets?.core;
  if (!core || typeof core !== 'object' || Array.isArray(core)) return '';
  const raw = core[key];
  return typeof raw === 'string' ? raw.trim() : '';
}

function formatSingleRecord(record: ShareFormattableRecord, cfg: ShareFormatConfig): string {
  const includeTitles = cfg.includeTitles ?? true;
  const includeDates = cfg.includeDates ?? true;
  const includeDueDates = cfg.includeDueDates ?? includeDates;
  const includeStatuses = cfg.includeStatuses ?? false;
  const includePriorities = cfg.includePriorities ?? false;
  const includeDescriptions = cfg.includeDescriptions ?? false;
  const includeNotes = cfg.includeNotes ?? false;

  const lines: string[] = [];
  const headerParts: string[] = [];

  if (includeTitles) {
    const title = typeof record.title === 'string' ? record.title.trim() : '';
    if (title) headerParts.push(title);
  }

  const dateParts: string[] = [];
  if (includeDates) {
    const startFmt = formatLocalIsoDateForShare(record.startLocal);
    const endFmt = formatLocalIsoDateForShare(record.endLocal);
    if (startFmt && endFmt) {
      dateParts.push(`${startFmt} -> ${endFmt}`);
    } else if (startFmt) {
      dateParts.push(startFmt);
    } else if (endFmt) {
      dateParts.push(endFmt);
    }
  }
  if (includeDueDates) {
    const dueFmt = formatLocalIsoDateForShare(record.dueLocal);
    if (dueFmt && !dateParts.includes(dueFmt)) {
      dateParts.push(dueFmt);
    }
  }

  if (dateParts.length > 0) {
    headerParts.push(`(${dateParts.join(' · ')})`);
  }

  if (includeStatuses && typeof record.statusCode === 'string' && record.statusCode.trim()) {
    headerParts.push(`[${record.statusCode.trim()}]`);
  }
  if (includePriorities && typeof record.priorityCode === 'string' && record.priorityCode.trim()) {
    headerParts.push(`[${record.priorityCode.trim()}]`);
  }

  if (headerParts.length > 0) {
    lines.push(headerParts.join(' '));
  }

  if (includeDescriptions) {
    const desc = readCoreFacetText(record, 'description');
    if (desc) lines.push(desc);
  }

  if (includeNotes) {
    const notes = readCoreFacetText(record, 'notes');
    if (notes) lines.push(notes);
  }

  return lines.join('\n');
}

/**
 * Formate une liste d'éléments pour le partage (défaut : `Titres + Dates`, dates locales sans dérive UTC).
 * Retourne `''` si `records` est vide ou si toutes les options produisent un contenu vide.
 */
export function formatRecordsForShare(
  records: readonly ShareFormattableRecord[],
  config?: ShareFormatConfig,
): string {
  if (!Array.isArray(records) || records.length === 0) return '';
  const cfg: ShareFormatConfig = config ?? { includeTitles: true, includeDates: true };
  const separator = typeof cfg.separator === 'string' ? cfg.separator : '\n\n';
  const blocks: string[] = [];

  for (const record of records) {
    const formatted = formatSingleRecord(record, cfg);
    if (formatted) blocks.push(formatted);
  }

  return blocks.join(separator);
}

/** Détecte la plateforme cible (`'ios'`, `'android'`, `'desktop'`) depuis un User-Agent. */
export function detectSharePlatform(ua?: string | null): SharePlatform {
  const source =
    typeof ua === 'string'
      ? ua
      : typeof navigator !== 'undefined' && typeof navigator.userAgent === 'string'
        ? navigator.userAgent
        : '';
  if (!source) return 'desktop';
  if (/\b(?:iphone|ipad|ipod|ios)\b/i.test(source)) return 'ios';
  if (/android/i.test(source)) return 'android';
  return 'desktop';
}

function resolveNavigator(nav?: ShareNavigatorLike | null): ShareNavigatorLike | null {
  if (nav !== undefined) return nav;
  if (typeof navigator === 'undefined') return null;
  return navigator as unknown as ShareNavigatorLike;
}

/** Vérifie sans lever d'exception si `navigator.canShare({ files })` est pris en charge. */
export function canShareFilesWithNavigator(
  files: readonly File[],
  nav?: ShareNavigatorLike | null,
): boolean {
  const resolvedNav = resolveNavigator(nav);
  if (!resolvedNav || typeof resolvedNav.share !== 'function' || typeof resolvedNav.canShare !== 'function') {
    return false;
  }
  if (!Array.isArray(files) || files.length === 0) return false;
  try {
    return Boolean(resolvedNav.canShare({ files: [...files] }));
  } catch {
    return false;
  }
}

/** Détecte la plateforme et les capacités Web Share (`share`, `canShare({ files })`). */
export function detectShareCapabilities(
  nav?: ShareNavigatorLike | null,
  probeFiles?: readonly File[],
): ShareCapabilities {
  const resolvedNav = resolveNavigator(nav);
  const platform = detectSharePlatform(resolvedNav?.userAgent ?? null);
  const canUseNativeShare = Boolean(resolvedNav && typeof resolvedNav.share === 'function');

  let canShareFiles = false;
  if (canUseNativeShare && resolvedNav && typeof resolvedNav.canShare === 'function') {
    const filesToProbe =
      probeFiles && probeFiles.length > 0
        ? probeFiles
        : typeof File !== 'undefined'
          ? [new File(['x'], 'probe.txt', { type: 'text/plain' })]
          : [];
    if (filesToProbe.length > 0) {
      canShareFiles = canShareFilesWithNavigator(filesToProbe, resolvedNav);
    }
  }

  return {
    platform,
    canUseNativeShare,
    canShareFiles,
  };
}

function sanitizeSmsPhone(phone: string | null | undefined): string {
  if (typeof phone !== 'string') return '';
  const trimmed = phone.trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  let digits = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch >= '0' && ch <= '9') digits += ch;
  }
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

/**
 * Construit une URI `sms:` conforme à l'OS cible :
 * - `'ios'` : séparateur `&body=`
 * - `'android'` / `'desktop'` : séparateur `?body=`
 */
export function buildSmsUri(
  phone: string | null | undefined,
  body: string,
  platform: SharePlatform = 'desktop',
): string {
  const cleanPhone = sanitizeSmsPhone(phone);
  const base = `sms:${cleanPhone}`;
  if (typeof body !== 'string' || !body) {
    return base;
  }
  const sep = platform === 'ios' ? '&' : '?';
  return `${base}${sep}body=${encodeURIComponent(body)}`;
}

function sanitizeMailRecipient(recipient: string | undefined): string {
  if (typeof recipient !== 'string') return '';
  return recipient.replace(CONTROL_CHARS_RE, '').replace(/[?&]/g, '').trim();
}

function sanitizeSingleLineText(value: string | undefined): string {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS_RE, ' ').trim();
}

function buildEmailUri(params: ShareChannelBuildParams): string {
  const to = sanitizeMailRecipient(params.recipient);
  const subject = sanitizeSingleLineText(params.subject ?? params.title);
  const queryParts: string[] = [];
  if (subject) {
    queryParts.push(`subject=${encodeURIComponent(subject)}`);
  }
  queryParts.push(`body=${encodeURIComponent(params.text)}`);
  return `mailto:${to}?${queryParts.join('&')}`;
}

function buildDirectCandidateUri(params: ShareChannelBuildParams, platform: SharePlatform): string | null {
  switch (params.channel) {
    case 'native':
    case 'copy':
      return null;
    case 'email':
      return buildEmailUri(params);
    case 'sms':
      return buildSmsUri(params.recipient, params.text, platform);
    case 'whatsapp': {
      const phone = sanitizeSmsPhone(params.recipient).replace(/^\+/, '');
      const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
      return `${base}?text=${encodeURIComponent(params.text)}`;
    }
    case 'telegram':
      return `https://t.me/share/url?text=${encodeURIComponent(params.text)}`;
    case 'signal':
      return `https://signal.me/?text=${encodeURIComponent(params.text)}`;
    case 'messenger':
      return `https://m.me/?text=${encodeURIComponent(params.text)}`;
    default:
      return null;
  }
}

function makePlan(
  channel: ShareChannelId,
  text: string,
  overrides: Partial<ShareChannelPlan>,
): ShareChannelPlan {
  return {
    channel,
    available: false,
    uri: null,
    text,
    encodedUriLength: 0,
    exceedsUriLimit: false,
    maxUriLength: MAX_SHARE_URI_ENCODED_CHARS,
    requiresCopyFallback: false,
    isVaultScoped: false,
    ...overrides,
  };
}

/**
 * Calcule le plan d'un canal de partage direct :
 * - Fail-Closed si `isVaultScoped === true` (aucune URI externe générée) ;
 * - si le texte est vide : canal indisponible ;
 * - si l'URI encodée dépasse `MAX_SHARE_URI_ENCODED_CHARS` (1 500) :
 *   **zéro troncature silencieuse** (`exceedsUriLimit: true`, `uri: null`, `requiresCopyFallback: true`).
 */
export function buildShareChannelPlan(
  params: ShareChannelBuildParams,
  nav?: ShareNavigatorLike | null,
): ShareChannelPlan {
  const text = typeof params.text === 'string' ? params.text : '';
  const hasContent = text.trim().length > 0;
  const capabilities = detectShareCapabilities(nav);
  const platform = params.platform ?? capabilities.platform;

  if (params.isVaultScoped) {
    return makePlan(params.channel, text, { isVaultScoped: true });
  }
  if (!hasContent) {
    return makePlan(params.channel, text, {});
  }
  if (params.channel === 'native') {
    return makePlan('native', text, { available: capabilities.canUseNativeShare });
  }
  if (params.channel === 'copy') {
    return makePlan('copy', text, { available: true });
  }

  const candidateUri = buildDirectCandidateUri(params, platform);
  if (!candidateUri) {
    return makePlan(params.channel, text, {});
  }

  const encodedUriLength = candidateUri.length;
  const exceedsUriLimit = encodedUriLength > MAX_SHARE_URI_ENCODED_CHARS;

  return makePlan(params.channel, text, {
    available: !exceedsUriLimit,
    uri: exceedsUriLimit ? null : candidateUri,
    encodedUriLength,
    exceedsUriLimit,
    requiresCopyFallback: exceedsUriLimit,
  });
}

/** Construit les plans ordonnés pour les 8 canaux privés/directs (0 réseau public). */
export function buildAllShareChannelPlans(
  params: Omit<ShareChannelBuildParams, 'channel'>,
  nav?: ShareNavigatorLike | null,
): readonly ShareChannelPlan[] {
  return DIRECT_SHARE_CHANNEL_IDS.map((channel) =>
    buildShareChannelPlan({ ...params, channel }, nav),
  );
}

/** Fabrique l'adaptateur `ShareChannelAdapter` injecté dans `ShareChannelsPanel` (`src/ui-kit/`). */
export function createShareChannelAdapter(nav?: ShareNavigatorLike | null): ShareChannelAdapter {
  return {
    detectPlatform: () => detectSharePlatform(nav?.userAgent ?? null),
    canUseNativeShare: () => detectShareCapabilities(nav).canUseNativeShare,
    canShareFiles: (files) => canShareFilesWithNavigator(files, nav),
    buildChannelUri: (params) => buildShareChannelPlan(params, nav),
    buildPlans: (params) => buildAllShareChannelPlans(params, nav),
  };
}
