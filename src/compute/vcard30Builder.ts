/**
 * @file src/compute/vcard30Builder.ts
 * @description Générateur pur `vCard 3.0` (RFC 2426, <= 10 Ko, 0 DOM) :
 *   - échappement strict `\\`, `\;`, `\,`, `\n` ;
 *   - fins de ligne CRLF (`\r\n`) ;
 *   - pliage à <= 75 octets UTF-8 (`TextEncoder`) sans jamais couper un caractère multi-octets.
 */

import type { VCardContactInput } from '../contracts/shareAndEntities.ts';
import { validateSafeActionUri } from './interactiveEntitiesDetector.ts';

export const VCARD_MAX_LINE_OCTETS = 75;
export const VCARD_CRLF = '\r\n';

const UTF8_ENCODER = new TextEncoder();

/** Échappe une valeur texte vCard 3.0 (RFC 2426 §2.4.2). */
export function escapeVCardValue(value: string): string {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

/**
 * Plie une ligne vCard à `<= maxOctets` octets UTF-8 sans jamais couper
 * un point de code Unicode ni une paire de substitution UTF-16.
 */
export function foldVCardLine(
  line: string,
  maxOctets: number = VCARD_MAX_LINE_OCTETS,
): string {
  const limit = Math.max(2, Math.floor(maxOctets));
  if (UTF8_ENCODER.encode(line).byteLength <= limit) {
    return line;
  }

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = UTF8_ENCODER.encode(ch).byteLength;
    const isContinuation = chunks.length > 0;
    const effectiveLimit = isContinuation ? limit - 1 : limit;

    if (currentBytes > 0 && currentBytes + chBytes > effectiveLimit) {
      chunks.push(isContinuation ? ` ${current}` : current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }

  if (current.length > 0) {
    chunks.push(chunks.length > 0 ? ` ${current}` : current);
  }

  return chunks.join(VCARD_CRLF);
}

function splitFullNameFallback(fullName: string): { family: string; given: string } {
  const trimmed = fullName.trim().replace(/\s+/g, ' ');
  if (!trimmed) return { family: '', given: '' };
  const lastSpace = trimmed.lastIndexOf(' ');
  if (lastSpace === -1) return { family: trimmed, given: '' };
  return {
    given: trimmed.slice(0, lastSpace),
    family: trimmed.slice(lastSpace + 1),
  };
}

function pushNonEmpty(lines: string[], prefix: string, value: string | undefined): void {
  if (typeof value !== 'string') return;
  const trimmed = value.trim();
  if (!trimmed) return;
  lines.push(`${prefix}:${escapeVCardValue(trimmed)}`);
}

/** Génère une fiche contact conforme RFC 2426 (`VERSION:3.0`, fins `\r\n`, pliage `<= 75` o). */
export function buildVCard30(contact: VCardContactInput): string {
  const fullName = typeof contact.fullName === 'string' ? contact.fullName.trim() : '';
  const hasExplicitName =
    contact.familyName !== undefined || contact.givenName !== undefined;
  const fallback = hasExplicitName
    ? { family: contact.familyName?.trim() ?? '', given: contact.givenName?.trim() ?? '' }
    : splitFullNameFallback(fullName);

  const rawLines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCardValue(fullName)}`,
    `N:${escapeVCardValue(fallback.family)};${escapeVCardValue(fallback.given)};;;`,
  ];

  pushNonEmpty(rawLines, 'ORG', contact.organization);
  pushNonEmpty(rawLines, 'TITLE', contact.title);

  if (Array.isArray(contact.phones)) {
    for (const phone of contact.phones) {
      pushNonEmpty(rawLines, 'TEL;TYPE=VOICE', phone);
    }
  }

  if (Array.isArray(contact.emails)) {
    for (const email of contact.emails) {
      pushNonEmpty(rawLines, 'EMAIL;TYPE=INTERNET', email);
    }
  }

  if (Array.isArray(contact.urls)) {
    for (const url of contact.urls) {
      if (typeof url !== 'string') continue;
      const safeUrl = validateSafeActionUri(url);
      if (safeUrl && (safeUrl.startsWith('http://') || safeUrl.startsWith('https://'))) {
        rawLines.push(`URL:${escapeVCardValue(safeUrl)}`);
      }
    }
  }

  if (Array.isArray(contact.addresses)) {
    for (const addr of contact.addresses) {
      if (typeof addr !== 'string') continue;
      const trimmed = addr.trim();
      if (trimmed) {
        rawLines.push(`ADR:;;${escapeVCardValue(trimmed)};;;;`);
      }
    }
  }

  pushNonEmpty(rawLines, 'NOTE', contact.note);
  pushNonEmpty(rawLines, 'UID', contact.uid);
  rawLines.push('END:VCARD');

  return `${rawLines.map((line) => foldVCardLine(line, VCARD_MAX_LINE_OCTETS)).join(VCARD_CRLF)}${VCARD_CRLF}`;
}
