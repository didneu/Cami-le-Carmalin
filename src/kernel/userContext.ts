/**
 * @file src/kernel/userContext.ts
 * @description Contexte utilisateur & contrôle d'accès du Micro-Noyau (`src/kernel/`)
 *   pour la 8e Prise Jour 1 (`UserContextContract`, `REGLES_CONCEPTION_DEV.md §4.1`) :
 *   - création silencieuse d'un profil solo `admin` par défaut (zéro login imposé) ;
 *   - parseur défensif `normalizeUserProfile` (Unknown-Field Pass-Through) ;
 *   - matrice d'accès stricte `private` (isolé même vs autres `admin`), `shared`, `public` ;
 *   - invariant anti-verrouillage `isLastActiveAdmin`.
 */

import type {
  AppMode, CarnetAccessLevel, JsonObject, JsonValue,
  SupportedLocale, UUIDv7, UnknownFieldsBag, UserRole,
} from '../contracts/core.ts';
import type {
  CarnetAccessRule, UserContextContract, UserMenuPreferences,
  UserMenuPreset, UserProfile,
} from '../contracts/extensibility.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';

const VALID_LOCALES = new Set<SupportedLocale>(['fr', 'en', 'nl', 'de', 'es', 'it']);
const VALID_ROLES = new Set<UserRole>(['admin', 'standard']);
const VALID_APP_MODES = new Set<AppMode>(['simple', 'expert']);
const VALID_ACCESS_LEVELS = new Set<CarnetAccessLevel>(['none', 'read', 'write']);
const VALID_MENU_PRESETS = new Set<UserMenuPreset>(['epure', 'complet', 'personnalise']);
const DEFAULT_PINNED_ACTIONS = ['menu_main', 'carnet_selector', 'new_element', 'display_filters', 'tools'] as const;
const DEFAULT_ACTION_ORDER = ['menu_main', 'carnet_selector', 'new_element', 'display_filters', 'tools', 'quick_zoom', 'print', 'trash'] as const;
const KNOWN_KEYS = new Set<string>([
  'userId', 'displayName', 'email', 'personRecordId', 'icsOwnCalendarTarget', 'icsPreferLocalOpen',
  'role', 'locale', 'allowedAppMode', 'defaultPublicCarnetAccess', 'canCreatePrivateCarnet',
  'canShareOwnCarnet', 'canCreatePublicCarnet', 'categoryOverrides', 'menuPrefs',
  'appLockConfig', 'pendingResetEnvelope', 'dismissedDuplicatePairs', 'dismissedTemplateNotices', 'unknownFields',
]);

const isPlainRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const pickFromSet = <T extends string>(v: unknown, set: Set<T>, fb: T): T => (typeof v === 'string' && set.has(v as T) ? (v as T) : fb);
const normalizeIdentityEmail = (email?: string | null): string =>
  typeof email === 'string' ? email.trim().toLowerCase() : '';
const ACL_LEVEL_RANK: Readonly<Record<CarnetAccessLevel, number>> = { none: 0, read: 1, write: 2 };

function cloneJsonValue(value: JsonValue): JsonValue {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => cloneJsonValue(item));
  const copy: JsonObject = {};
  for (const [k, v] of Object.entries(value)) if (v !== undefined) copy[k] = cloneJsonValue(v);
  return copy;
}

const createDefaultMenuPrefs = (): UserMenuPreferences => ({
  preset: 'epure', pinnedActionIds: [...DEFAULT_PINNED_ACTIONS], actionOrder: [...DEFAULT_ACTION_ORDER],
});

function normalizeMenuPrefs(raw: unknown, existing?: UserMenuPreferences): UserMenuPreferences {
  const base = existing ?? createDefaultMenuPrefs();
  if (!isPlainRecord(raw)) {
    return { preset: base.preset, pinnedActionIds: [...base.pinnedActionIds], actionOrder: [...base.actionOrder] };
  }
  const preset = pickFromSet(raw.preset, VALID_MENU_PRESETS, base.preset);
  const pinnedActionIds = Array.isArray(raw.pinnedActionIds)
    ? raw.pinnedActionIds.filter((x): x is string => typeof x === 'string' && x.length > 0) : [...base.pinnedActionIds];
  const actionOrder = Array.isArray(raw.actionOrder)
    ? raw.actionOrder.filter((x): x is string => typeof x === 'string' && x.length > 0) : [...base.actionOrder];
  return { preset, pinnedActionIds, actionOrder };
}

function mergeUnknownFields(rawObj: Record<string, unknown>, existing?: UnknownFieldsBag): UnknownFieldsBag | undefined {
  const bag: UnknownFieldsBag = {};
  if (existing) for (const [k, v] of Object.entries(existing)) if (v !== undefined) bag[k] = cloneJsonValue(v);
  if (isPlainRecord(rawObj.unknownFields)) {
    for (const [k, v] of Object.entries(rawObj.unknownFields)) if (v !== undefined) bag[k] = cloneJsonValue(v as JsonValue);
  }
  for (const [k, v] of Object.entries(rawObj)) {
    if (!KNOWN_KEYS.has(k) && v !== undefined) bag[k] = cloneJsonValue(v as JsonValue);
  }
  return Object.keys(bag).length > 0 ? bag : undefined;
}

/** Parseur défensif préservant `unknownFields` sans écraser de champ existant par `undefined`/`null`. */
export function normalizeUserProfile(raw: unknown, existing?: UserProfile | null): UserProfile {
  const base = existing ?? null;
  if (!isPlainRecord(raw)) {
    if (base) {
      return {
        ...base, menuPrefs: normalizeMenuPrefs(base.menuPrefs),
        ...(base.unknownFields ? { unknownFields: mergeUnknownFields({}, base.unknownFields) } : {}),
      };
    }
    return {
      userId: generateUuidV7(), displayName: 'Utilisateur', role: 'standard', locale: 'fr',
      allowedAppMode: 'simple', defaultPublicCarnetAccess: 'read',
      canCreatePrivateCarnet: true, canShareOwnCarnet: true, canCreatePublicCarnet: true,
      menuPrefs: createDefaultMenuPrefs(),
    };
  }

  const pickNonEmpty = (v: unknown, fb: string): string => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : fb);
  const pickStr = (v: unknown, fb?: string): string | undefined => (typeof v === 'string' ? v : fb);
  const pickBool = (v: unknown, fb: boolean): boolean => (typeof v === 'boolean' ? v : fb);
  const email = pickStr(raw.email, base?.email);
  const personRecordId = pickStr(raw.personRecordId, base?.personRecordId ?? undefined);
  const icsOwnCalendarTarget = pickStr(raw.icsOwnCalendarTarget, base?.icsOwnCalendarTarget);
  const icsPreferLocalOpen = typeof raw.icsPreferLocalOpen === 'boolean' ? raw.icsPreferLocalOpen : base?.icsPreferLocalOpen;
  const categoryOverrides = isPlainRecord(raw.categoryOverrides)
    ? (Object.fromEntries(Object.entries(raw.categoryOverrides).filter((e): e is [string, string] => typeof e[1] === 'string')) as Record<UUIDv7, string>)
    : base?.categoryOverrides;
  const appLockConfig = isPlainRecord(raw.appLockConfig) ? (raw.appLockConfig as unknown as UserProfile['appLockConfig']) : base?.appLockConfig;
  const pendingResetEnvelope = isPlainRecord(raw.pendingResetEnvelope) ? (raw.pendingResetEnvelope as unknown as UserProfile['pendingResetEnvelope']) : base?.pendingResetEnvelope;
  const dismissedDuplicatePairs = Array.isArray(raw.dismissedDuplicatePairs) ? (raw.dismissedDuplicatePairs as UserProfile['dismissedDuplicatePairs']) : base?.dismissedDuplicatePairs;
  const dismissedTemplateNotices = Array.isArray(raw.dismissedTemplateNotices)
    ? Array.from(new Set(raw.dismissedTemplateNotices.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)))
    : base?.dismissedTemplateNotices;
  const unknownFields = mergeUnknownFields(raw, base?.unknownFields);

  return {
    userId: pickNonEmpty(raw.userId, base?.userId ?? generateUuidV7()),
    displayName: pickNonEmpty(raw.displayName, base?.displayName ?? 'Utilisateur'),
    role: pickFromSet(raw.role, VALID_ROLES, base?.role ?? 'standard'),
    locale: pickFromSet(raw.locale, VALID_LOCALES, base?.locale ?? 'fr'),
    allowedAppMode: pickFromSet(raw.allowedAppMode, VALID_APP_MODES, base?.allowedAppMode ?? 'simple'),
    defaultPublicCarnetAccess: pickFromSet(raw.defaultPublicCarnetAccess, VALID_ACCESS_LEVELS, base?.defaultPublicCarnetAccess ?? 'read'),
    canCreatePrivateCarnet: pickBool(raw.canCreatePrivateCarnet, base?.canCreatePrivateCarnet ?? true),
    canShareOwnCarnet: pickBool(raw.canShareOwnCarnet, base?.canShareOwnCarnet ?? true),
    canCreatePublicCarnet: pickBool(raw.canCreatePublicCarnet, base?.canCreatePublicCarnet ?? true),
    menuPrefs: normalizeMenuPrefs(raw.menuPrefs, base?.menuPrefs),
    ...(email !== undefined ? { email } : {}),
    ...(personRecordId !== undefined ? { personRecordId } : {}),
    ...(icsOwnCalendarTarget !== undefined ? { icsOwnCalendarTarget } : {}),
    ...(icsPreferLocalOpen !== undefined ? { icsPreferLocalOpen } : {}),
    ...(categoryOverrides !== undefined ? { categoryOverrides } : {}),
    ...(appLockConfig !== undefined ? { appLockConfig } : {}),
    ...(pendingResetEnvelope !== undefined ? { pendingResetEnvelope } : {}),
    ...(dismissedDuplicatePairs !== undefined ? { dismissedDuplicatePairs } : {}),
    ...(dismissedTemplateNotices !== undefined ? { dismissedTemplateNotices } : {}),
    ...(unknownFields !== undefined ? { unknownFields } : {}),
  };
}

/** Crée silencieusement le profil solo admin initial (zéro écran de connexion en solo). */
export function createDefaultSoloAdminProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return normalizeUserProfile({
    userId: overrides.userId ?? generateUuidV7(), displayName: overrides.displayName ?? 'Utilisateur',
    email: overrides.email ?? '', role: overrides.role ?? 'admin', locale: overrides.locale ?? 'fr',
    allowedAppMode: overrides.allowedAppMode ?? 'simple', defaultPublicCarnetAccess: overrides.defaultPublicCarnetAccess ?? 'read',
    canCreatePrivateCarnet: overrides.canCreatePrivateCarnet ?? true,
    canShareOwnCarnet: overrides.canShareOwnCarnet ?? true, canCreatePublicCarnet: overrides.canCreatePublicCarnet ?? true,
    menuPrefs: overrides.menuPrefs ?? createDefaultMenuPrefs(), ...overrides,
  });
}

export type UserContextListener = (activeUser: UserProfile | null, users: readonly UserProfile[]) => void;

export interface UserContextOptions {
  readonly initialUsers?: readonly UserProfile[];
  readonly activeUserId?: UUIDv7 | null;
  readonly autoCreateSoloAdmin?: boolean;
}

/** Gestionnaire du contexte utilisateur et du contrôle d'accès (`UserContextContract`). */
export class UserContext implements UserContextContract {
  private readonly users = new Map<UUIDv7, UserProfile>();
  private activeUserId: UUIDv7 | null = null;
  private readonly listeners = new Set<UserContextListener>();

  constructor(options: UserContextOptions = {}) {
    if (options.initialUsers) {
      this.setUsers(options.initialUsers, options.activeUserId);
    } else if (options.autoCreateSoloAdmin !== false) {
      const soloAdmin = createDefaultSoloAdminProfile();
      this.users.set(soloAdmin.userId, soloAdmin);
      this.activeUserId = soloAdmin.userId;
    }
  }

  getActiveUser(): UserProfile | null { return this.activeUserId ? this.users.get(this.activeUserId) ?? null : null; }
  listUsers(): readonly UserProfile[] { return Array.from(this.users.values()); }

  private isSingleIdentityWorkspace(): boolean {
    if (this.users.size <= 1) return true;
    const identityKeys = new Set<string>();
    for (const profile of this.users.values()) {
      const email = normalizeIdentityEmail(profile.email);
      identityKeys.add(email.length > 0 ? `email:${email}` : `id:${profile.userId}`);
      if (identityKeys.size > 1) return false;
    }
    return true;
  }

  private isEquivalentOwner(rule: CarnetAccessRule, targetUser: UserProfile): boolean {
    const ownerUserId = rule.ownerUserId;
    if (ownerUserId === targetUser.userId) return true;
    if (ownerUserId === null) return this.isSingleIdentityWorkspace() || targetUser.role === 'admin';
    const ownerProfile = this.users.get(ownerUserId);
    if (!ownerProfile) {
      const hasExplicitAcl = Boolean(rule.acl && Object.keys(rule.acl).length > 0);
      return (
        rule.visibility === 'private' &&
        !hasExplicitAcl &&
        this.isSingleIdentityWorkspace() &&
        targetUser.role === 'admin'
      );
    }
    const targetEmail = normalizeIdentityEmail(targetUser.email);
    const ownerEmail = normalizeIdentityEmail(ownerProfile.email);
    return targetEmail.length > 0 && targetEmail === ownerEmail;
  }

  private resolveAclAccess(acl: CarnetAccessRule['acl'], targetUser: UserProfile): CarnetAccessLevel | null {
    if (!acl) return null;
    const direct = acl[targetUser.userId];
    if (direct && VALID_ACCESS_LEVELS.has(direct)) return direct;
    const targetEmail = normalizeIdentityEmail(targetUser.email);
    if (targetEmail.length === 0) return null;
    let best: CarnetAccessLevel | null = null;
    for (const [uid, level] of Object.entries(acl)) {
      if (!VALID_ACCESS_LEVELS.has(level)) continue;
      if (normalizeIdentityEmail(this.users.get(uid)?.email) !== targetEmail) continue;
      if (!best || ACL_LEVEL_RANK[level] > ACL_LEVEL_RANK[best]) best = level;
    }
    return best;
  }

  getEffectiveAccess(rule: CarnetAccessRule, user?: UserProfile | null): CarnetAccessLevel {
    const targetUser = user === undefined ? this.getActiveUser() : user;
    if (!targetUser || !rule) return 'none';
    const isOwner = this.isEquivalentOwner(rule, targetUser);
    if (rule.visibility === 'private') return isOwner ? 'write' : 'none';
    if (rule.visibility === 'shared') {
      if (isOwner) return 'write';
      return this.resolveAclAccess(rule.acl, targetUser) ?? 'none';
    }
    if (rule.visibility === 'public') {
      if (targetUser.role === 'admin' || isOwner) return 'write';
      return this.resolveAclAccess(rule.acl, targetUser) ?? (targetUser.defaultPublicCarnetAccess ?? 'read');
    }
    return 'none';
  }

  canWriteCarnet(rule: CarnetAccessRule, user?: UserProfile | null): boolean {
    return this.getEffectiveAccess(rule, user) === 'write';
  }

  isLastActiveAdmin(userId: UUIDv7): boolean {
    const target = this.users.get(userId);
    if (!target || target.role !== 'admin') return false;
    let adminCount = 0;
    for (const profile of this.users.values()) {
      if (profile.role === 'admin' && ++adminCount > 1) return false;
    }
    return adminCount === 1;
  }

  canUseExpertMode(user?: UserProfile | null): boolean {
    const targetUser = user === undefined ? this.getActiveUser() : user;
    return targetUser ? targetUser.allowedAppMode === 'expert' : false;
  }

  setUsers(profiles: readonly UserProfile[], activeUserId?: UUIDv7 | null): void {
    this.users.clear();
    for (const rawProfile of profiles) {
      const normalized = normalizeUserProfile(rawProfile);
      this.users.set(normalized.userId, normalized);
    }
    if (activeUserId === null) this.activeUserId = null;
    else if (typeof activeUserId === 'string' && this.users.has(activeUserId)) this.activeUserId = activeUserId;
    else if (!this.activeUserId || !this.users.has(this.activeUserId)) {
      const first = this.users.keys().next();
      this.activeUserId = first.done ? null : first.value;
    }
    this.notify();
  }

  setActiveUser(userId: UUIDv7 | null): boolean {
    if (userId === null) { this.activeUserId = null; this.notify(); return true; }
    if (!this.users.has(userId)) return false;
    this.activeUserId = userId;
    this.notify();
    return true;
  }

  upsertUser(profile: UserProfile): boolean {
    const existing = this.users.get(profile.userId);
    const normalized = normalizeUserProfile(profile, existing);
    if (existing && this.isLastActiveAdmin(existing.userId) && normalized.role !== 'admin') return false;
    this.users.set(normalized.userId, normalized);
    if (this.activeUserId === null) this.activeUserId = normalized.userId;
    this.notify();
    return true;
  }

  removeUser(userId: UUIDv7): boolean {
    if (!this.users.has(userId) || this.isLastActiveAdmin(userId)) return false;
    this.users.delete(userId);
    if (this.activeUserId === userId) {
      const next = this.users.keys().next();
      this.activeUserId = next.done ? null : next.value;
    }
    this.notify();
    return true;
  }

  subscribe(listener: UserContextListener): () => void {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private notify(): void {
    if (this.listeners.size === 0) return;
    const active = this.getActiveUser();
    const list = this.listUsers();
    for (const listener of Array.from(this.listeners)) {
      try { listener(active, list); } catch { /* Isole les erreurs d'abonnés */ }
    }
  }
}

export function createUserContext(options?: UserContextOptions): UserContext { return new UserContext(options); }
