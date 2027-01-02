/**
 * @file src/briques/interactive-entities/entityDirectoryHelpers.ts
 * @description Sous-module frère cohérent de `interactive-entities` :
 *   - Contact Picker Android conditionnel (`'contacts' in navigator`) ;
 *   - anti-doublon Annuaire partagé (`ownerCarnetId: null`) via `QueryBus`
 *     (`0` import croisé vers `deduplication`) ;
 *   - création de fiche Annuaire via `CommandBus` (`!readOnly`, `!isVaultScoped`).
 */

import type { QueryBusContract } from '../../contracts/aiPilot.ts';
import type { CommandBusContract, CommandExecutionResult } from '../../contracts/commands.ts';
import type { CanonicalRecord } from '../../contracts/store.ts';
import { generateRankKeyBetween } from '../../compute/rankKey.ts';
import { generateUuidV7 } from '../../compute/uuidv7.ts';
import type { ClipboardApiLike } from './entityActionChips.ts';

export interface ContactPickerNavigatorLike {
  readonly contacts?: {
    select?: (
      properties: readonly string[],
      options?: { readonly multiple?: boolean }
    ) => Promise<ReadonlyArray<Record<string, unknown>>>;
  };
  readonly clipboard?: ClipboardApiLike;
}

export interface PickedContact {
  readonly fullName: string;
  readonly emails: readonly string[];
  readonly phones: readonly string[];
  readonly addresses: readonly string[];
}

export interface DirectoryContactCandidate {
  readonly kind?: 'person_physical' | 'person_legal';
  readonly fullName: string;
  readonly email?: string;
  readonly phone?: string;
  readonly website?: string;
  readonly address?: string;
}

export type AddToDirectoryResult =
  | {
      readonly ok: true;
      readonly duplicate: false;
      readonly record: CanonicalRecord;
      readonly commandResult: CommandExecutionResult;
    }
  | {
      readonly ok: false;
      readonly duplicate: true;
      readonly existingRecords: readonly CanonicalRecord[];
      readonly whyKey: string;
      readonly howToUnblockKey: string;
    }
  | {
      readonly ok: false;
      readonly duplicate: false;
      readonly reason:
        | 'read_only'
        | 'vault_blocked'
        | 'missing_bus'
        | 'invalid_contact'
        | 'command_rejected';
      readonly whyKey?: string;
      readonly howToUnblockKey?: string;
      readonly commandResult?: CommandExecutionResult;
    };

const MAX_DIR_PAGES = 10;

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function extractDigits(raw: string | undefined): string {
  if (!raw) return '';
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] >= '0' && raw[i] <= '9') out += raw[i];
  }
  return out;
}

function normalizeLabel(raw: string | undefined): string {
  return (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function toStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
}

function getNavigatorRef(nav?: ContactPickerNavigatorLike | null): ContactPickerNavigatorLike | null {
  if (nav !== undefined) return nav;
  if (typeof navigator === 'undefined') return null;
  return navigator as unknown as ContactPickerNavigatorLike;
}

/** Vrai si l'API Contact Picker Android est disponible sur ce navigateur. */
export function isContactPickerSupported(nav?: ContactPickerNavigatorLike | null): boolean {
  const target = getNavigatorRef(nav);
  return Boolean(target && 'contacts' in target && typeof target.contacts?.select === 'function');
}

/** Ouvre le Contact Picker Android et normalise le premier contact sélectionné. */
export async function pickContactFromDevice(
  nav?: ContactPickerNavigatorLike | null
): Promise<PickedContact | null> {
  const target = getNavigatorRef(nav);
  if (!isContactPickerSupported(target) || !target?.contacts?.select) return null;

  try {
    const selected = await target.contacts.select(['name', 'email', 'tel', 'address'], {
      multiple: false,
    });
    if (!Array.isArray(selected) || selected.length === 0) return null;

    const raw = selected[0];
    const names = toStringArray(raw.name);
    const emails = toStringArray(raw.email);
    const phones = toStringArray(raw.tel);
    const rawAddrs: unknown[] = Array.isArray(raw.address) ? raw.address : [];
    const addresses = rawAddrs
      .map((entry: unknown) => {
        if (typeof entry === 'string') return entry.trim();
        if (!isPlainObject(entry)) return '';
        const lines = toStringArray(entry.addressLine);
        const city = typeof entry.city === 'string' ? entry.city.trim() : '';
        const postal = typeof entry.postalCode === 'string' ? entry.postalCode.trim() : '';
        return [...lines, [postal, city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
      })
      .filter((addr: string) => addr.length > 0);

    const fullName = names[0] ?? emails[0] ?? phones[0] ?? '';
    if (!fullName && emails.length === 0 && phones.length === 0 && addresses.length === 0) {
      return null;
    }
    return { fullName, emails, phones, addresses };
  } catch {
    return null;
  }
}

function readFacetText(rec: CanonicalRecord, keys: readonly string[]): string {
  const candidates = [rec.facets.annuaire, rec.facets[rec.kind]];
  for (const facet of candidates) {
    if (!isPlainObject(facet)) continue;
    for (const key of keys) {
      const val = facet[key];
      if (typeof val === 'string' && val.trim().length > 0) return val.trim();
    }
  }
  return '';
}

function splitPersonName(fullName: string): { firstName?: string; lastName?: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return {};
  if (parts.length === 1) return { firstName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

/** Anti-doublon Annuaire (`ownerCarnetId: null`) via `QueryBus` sans import croisé. */
export async function findDirectoryDuplicates(
  queryBus: QueryBusContract,
  candidate: DirectoryContactCandidate
): Promise<readonly CanonicalRecord[]> {
  const kind = candidate.kind ?? 'person_physical';
  const email = candidate.email?.trim().toLowerCase() ?? '';
  const phone = extractDigits(candidate.phone);
  const name = normalizeLabel(candidate.fullName);
  if (!email && !phone && !name) return [];

  const matches: CanonicalRecord[] = [];
  let offset = 0;

  for (let p = 0; p < MAX_DIR_PAGES; p += 1) {
    const res = await queryBus.queryRecords({
      ownerCarnetId: null,
      kind,
      includeArchived: false,
      includeTrashed: false,
      limit: 50,
      offset,
    });
    for (const rec of res.page.items) {
      if (rec.ownerCarnetId !== null || rec.deletedAt !== null) continue;
      const rEmail = readFacetText(rec, ['email', 'primaryEmail', 'genericEmail']).toLowerCase();
      const rPhone = extractDigits(
        readFacetText(rec, ['phone', 'mobile', 'primaryMobile', 'switchboardPhone'])
      );
      const rName = normalizeLabel(rec.title);
      if (
        (email && email === rEmail) ||
        (phone && phone === rPhone) ||
        (name && name === rName)
      ) {
        matches.push(rec);
      }
    }
    if (!res.page.hasMore || res.page.nextOffset === null || res.page.nextOffset <= offset) {
      break;
    }
    offset = res.page.nextOffset;
  }

  return matches;
}

/** Crée une fiche Annuaire via `CommandBus` (`!readOnly`, `!isVaultScoped`, anti-doublon). */
export async function addContactToDirectory(params: {
  readonly queryBus?: QueryBusContract;
  readonly commandBus?: CommandBusContract;
  readonly readOnly: boolean;
  readonly isVaultScoped: boolean;
  readonly candidate: DirectoryContactCandidate;
  readonly nowMs?: number;
}): Promise<AddToDirectoryResult> {
  if (params.isVaultScoped) {
    return {
      ok: false,
      duplicate: false,
      reason: 'vault_blocked',
      whyKey: 'entities.vault_blocked',
    };
  }
  if (params.readOnly) {
    return { ok: false, duplicate: false, reason: 'read_only' };
  }
  if (!params.queryBus || !params.commandBus) {
    return { ok: false, duplicate: false, reason: 'missing_bus' };
  }

  const c = params.candidate;
  const fullName = c.fullName.trim();
  if (!fullName && !c.email?.trim() && !c.phone?.trim()) {
    return { ok: false, duplicate: false, reason: 'invalid_contact' };
  }

  const existing = await findDirectoryDuplicates(params.queryBus, c);
  if (existing.length > 0) {
    return {
      ok: false,
      duplicate: true,
      existingRecords: existing,
      whyKey: 'entities.directory_duplicate_why',
      howToUnblockKey: 'entities.directory_duplicate_how',
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const kind = c.kind ?? 'person_physical';
  const nameParts = kind === 'person_physical' ? splitPersonName(fullName) : {};
  const emailVal = c.email?.trim();
  const phoneVal = c.phone?.trim();
  const facetData =
    kind === 'person_legal'
      ? {
          legalName: fullName,
          ...(emailVal ? { genericEmail: emailVal } : {}),
          ...(phoneVal ? { switchboardPhone: phoneVal } : {}),
          ...(c.website ? { website: c.website.trim() } : {}),
          ...(c.address ? { address: c.address.trim() } : {}),
        }
      : {
          ...nameParts,
          ...(emailVal ? { primaryEmail: emailVal } : {}),
          ...(phoneVal ? { primaryMobile: phoneVal } : {}),
          ...(c.address ? { address: c.address.trim() } : {}),
        };

  const record: CanonicalRecord = {
    id: generateUuidV7(nowMs),
    ownerCarnetId: null,
    parentId: null,
    kind,
    rankKey: generateRankKeyBetween(null, null),
    title: fullName || c.email?.trim() || c.phone?.trim() || 'Contact',
    timeMode: 'none',
    startLocal: null,
    endLocal: null,
    startTz: null,
    endTz: null,
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'nouveau',
    priorityCode: null,
    facets: { annuaire: facetData },
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
  };

  const commandResult = await params.commandBus.dispatch({ kind: 'record.create', record });
  if (!commandResult.ok) {
    return {
      ok: false,
      duplicate: false,
      reason: 'command_rejected',
      whyKey: commandResult.whyKey,
      howToUnblockKey: commandResult.howToUnblockKey,
      commandResult,
    };
  }
  return { ok: true, duplicate: false, record, commandResult };
}
