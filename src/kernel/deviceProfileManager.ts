/** @file src/kernel/deviceProfileManager.ts — Profils `Solution 2` (`4.1d.6`, HLC N2). */
import type {
  ButtonLabelMode, CalendarHeightMode, DensityId, JsonObject, JsonValue, UUIDv7,
} from '../contracts/core.ts';
import type { CommandBusContract } from '../contracts/commands.ts';
import type { MapProviderId } from '../contracts/shareAndEntities.ts';
import type {
  CalendarMonthDevicePrefs, CanonicalSpace, DeviceProfileEntry, DeviceZoomPrefs,
} from '../contracts/store.ts';
import { generateUuidV7, isValidUuidV7 } from '../compute/uuidv7.ts';
import type { QueryBus } from './queryAndUiBus.ts';

export const SYNC_DEVICE_ID_KV_KEY = 'device_id';
export const ACTIVE_DEVICE_PROFILE_KV_KEY = 'active_device_profile_id';
export const APP_GLOBAL_PREFERENCES_ID = 'app_global_preferences';
export const DEVICE_PROFILES_MAP_KEY = 'device_profiles';
export const SHORT_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const SHORT_CODE_RE = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;
const MAX_CODE_TRIES = 128;
const MAX_NAME_LEN = 64;
const DEFAULT_NAME = 'Appareil';

export const ALLOWED_COMFORT_PREF_KEYS: ReadonlySet<string> = new Set([
  'density', 'zoomPrefs', 'buttonLabelMode', 'showUnsecuredBadge',
  'calendarMonthPrefs', 'mapProvider', 'interactiveEntitiesHeuristicEnabled',
]);

const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  'deviceid', 'syncdeviceid', 'activeuserid', 'oauth', 'oauthtoken', 'accesstoken',
  'refreshtoken', 'idtoken', 'token', 'tokens', 'authorization', 'bearer', 'pkce',
  'codeverifier', 'clientsecret', 'secret', 'password', 'pin', 'gdrivesessionenc',
  'sessionenc', 'session', 'apikey', 'privatekey', 'synccursors', 'devmode',
  'syncdeferredvaultops', 'devtiersim', 'sensorconsents', 'ospermissions',
  'permissions', 'notificationpermission', 'camerapermission',
  'microphonepermission', 'geolocationpermission', 'trashsnoozeuntilms',
]);

const ENUM_SETS: Record<string, ReadonlySet<string>> = {
  density: new Set<DensityId>(['compact', 'normal', 'comfort']),
  buttonLabelMode: new Set<ButtonLabelMode>(['icon_text', 'icon_only', 'text_only']),
  mapProvider: new Set<MapProviderId>(['openstreetmap', 'google', 'apple']),
};
const CAL_MODES = new Set<CalendarHeightMode>(['adaptive_week', 'weighted_month', 'fixed']);

export interface ComfortDevicePrefs {
  readonly density?: DensityId;
  readonly zoomPrefs?: DeviceZoomPrefs;
  readonly buttonLabelMode?: ButtonLabelMode;
  readonly showUnsecuredBadge?: boolean;
  readonly calendarMonthPrefs?: CalendarMonthDevicePrefs;
  readonly mapProvider?: MapProviderId;
  readonly interactiveEntitiesHeuristicEnabled?: boolean;
}

export interface DeviceProfileManagerOptions {
  readonly commandBus: Pick<CommandBusContract, 'dispatch'>;
  readonly queryBus: Pick<QueryBus, 'getSpace'>;
  readonly getDeviceKv: (key: string) => Promise<JsonValue | undefined> | JsonValue | undefined;
  readonly setDeviceKv: (key: string, value: JsonValue) => Promise<void> | void;
  readonly now?: () => number;
  readonly randomBytes?: (length: number) => Uint8Array;
  readonly onApplyComfortPrefs?: (prefs: ComfortDevicePrefs, p: DeviceProfileEntry) => Promise<void> | void;
}

const isObj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const trimStr = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const clamp = (v: unknown, lo: number, hi: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : undefined;
export const isForbiddenProfileKey = (k: string) => FORBIDDEN_KEYS.has(k.toLowerCase().replace(/[_-]/g, ''));
export const isValidShortCode = (c: string) => typeof c === 'string' && SHORT_CODE_RE.test(c);

export function generateShortCode(existing: ReadonlySet<string> = new Set(), rnd?: (n: number) => Uint8Array) {
  const taken = new Set(Array.from(existing, (c) => c.toUpperCase()));
  for (let i = 0; i < MAX_CODE_TRIES; i += 1) {
    const b = rnd ? rnd(4) : globalThis.crypto.getRandomValues(new Uint8Array(4));
    let code = '';
    for (let j = 0; j < 4; j += 1) code += SHORT_CODE_ALPHABET[b[j] & 31];
    if (!taken.has(code)) return code;
  }
  throw new Error('Impossible de générer un code court unique.');
}

export const sanitizeDeviceName = (raw: string | undefined, fb = DEFAULT_NAME) =>
  trimStr(raw).slice(0, MAX_NAME_LEN).trim() || fb;

export function sanitizeComfortPrefs(raw: unknown): ComfortDevicePrefs {
  if (!isObj(raw)) return {};
  const out: Record<string, JsonValue> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!ALLOWED_COMFORT_PREF_KEYS.has(k) || isForbiddenProfileKey(k)) continue;
    if (k in ENUM_SETS && typeof v === 'string' && ENUM_SETS[k].has(v)) out[k] = v;
    else if ((k === 'showUnsecuredBadge' || k === 'interactiveEntitiesHeuristicEnabled') && typeof v === 'boolean') {
      out[k] = v;
    } else if (k === 'zoomPrefs' && isObj(v)) {
      const dataScalePct = clamp(v.dataScalePct, 50, 200);
      const uiScalePct = clamp(v.uiScalePct, 75, 150);
      if (dataScalePct !== undefined && uiScalePct !== undefined && typeof v.pinchEnabled === 'boolean') {
        out[k] = { dataScalePct, uiScalePct, pinchEnabled: v.pinchEnabled };
      }
    } else if (k === 'calendarMonthPrefs' && isObj(v)) {
      if (typeof v.heightMode !== 'string' || !CAL_MODES.has(v.heightMode as CalendarHeightMode)) continue;
      const maxItemsPerCell = clamp(v.maxItemsPerCell, 1, 50);
      const zoomPct = clamp(v.zoomPct, 50, 200);
      out[k] = {
        heightMode: v.heightMode,
        ...(maxItemsPerCell !== undefined ? { maxItemsPerCell } : {}),
        ...(zoomPct !== undefined ? { zoomPct } : {}),
      };
    }
  }
  return out as ComfortDevicePrefs;
}

export function mergeComfortPrefs(baseRaw: unknown, patchRaw: unknown): ComfortDevicePrefs {
  const b = sanitizeComfortPrefs(baseRaw);
  const p = sanitizeComfortPrefs(patchRaw);
  const z = b.zoomPrefs && isObj(patchRaw) && isObj(patchRaw.zoomPrefs)
    ? sanitizeComfortPrefs({ zoomPrefs: { ...b.zoomPrefs, ...patchRaw.zoomPrefs } }).zoomPrefs
    : (p.zoomPrefs ?? b.zoomPrefs);
  const c = b.calendarMonthPrefs && isObj(patchRaw) && isObj(patchRaw.calendarMonthPrefs)
    ? sanitizeComfortPrefs({ calendarMonthPrefs: { ...b.calendarMonthPrefs, ...patchRaw.calendarMonthPrefs } })
      .calendarMonthPrefs
    : (p.calendarMonthPrefs ?? b.calendarMonthPrefs);
  return { ...b, ...p, ...(z ? { zoomPrefs: z } : {}), ...(c ? { calendarMonthPrefs: c } : {}) };
}

function readMap(sp: CanonicalSpace | null): Map<UUIDv7, DeviceProfileEntry> {
  const map = new Map<UUIDv7, DeviceProfileEntry>();
  const raw = sp?.payload?.[DEVICE_PROFILES_MAP_KEY];
  if (!isObj(raw)) return map;
  for (const [k, r] of Object.entries(raw)) {
    if (!isObj(r)) continue;
    const id = trimStr(r.deviceProfileId) || k;
    const code = trimStr(r.shortCode).toUpperCase();
    if (!isValidUuidV7(id) || !isValidShortCode(code)) continue;
    const ts = typeof r.updatedAtMs === 'number' && Number.isFinite(r.updatedAtMs) ? Math.trunc(r.updatedAtMs) : 0;
    map.set(id, {
      deviceProfileId: id, shortCode: code,
      deviceName: sanitizeDeviceName(typeof r.deviceName === 'string' ? r.deviceName : undefined),
      updatedAtMs: ts, prefs: sanitizeComfortPrefs(r.prefs) as Record<string, JsonValue>,
    });
  }
  return map;
}

export function createDeviceProfileManager(opts: DeviceProfileManagerOptions) {
  const now = opts.now ?? Date.now;
  const readSpace = () => opts.queryBus.getSpace(APP_GLOBAL_PREFERENCES_ID);
  const readActiveId = async (): Promise<UUIDv7 | null> => {
    const id = trimStr(await opts.getDeviceKv(ACTIVE_DEVICE_PROFILE_KV_KEY));
    return isValidUuidV7(id) ? id : null;
  };

  async function writePatch(ex: CanonicalSpace | null, patch: Record<string, JsonValue>) {
    const space: CanonicalSpace = {
      id: APP_GLOBAL_PREFERENCES_ID, kind: 'app_global_preferences',
      name: ex?.name || APP_GLOBAL_PREFERENCES_ID, templateId: ex?.templateId ?? null,
      payload: { [DEVICE_PROFILES_MAP_KEY]: patch as JsonObject },
      fieldHlc: ex ? { ...ex.fieldHlc } : {}, schemaVersion: ex?.schemaVersion ?? 1, hlcUpdated: '', deletedAt: null,
    };
    const res = await opts.commandBus.dispatch({ kind: 'space.upsert', space });
    if (!res.ok) throw new Error(`Échec profils (${res.code}).`);
  }

  async function ensureSyncDeviceId(): Promise<UUIDv7> {
    const cur = trimStr(await opts.getDeviceKv(SYNC_DEVICE_ID_KV_KEY));
    if (isValidUuidV7(cur)) return cur;
    const fresh = generateUuidV7(Math.trunc(now()));
    await opts.setDeviceKv(SYNC_DEVICE_ID_KV_KEY, fresh);
    return fresh;
  }

  let pendingPreview: DeviceProfileEntry | null = null;

  async function saveNew(
    sp: CanonicalSpace | null, map: Map<UUIDv7, DeviceProfileEntry>,
    deviceName: string, prefs: ComfortDevicePrefs, avoid: readonly UUIDv7[]
  ) {
    const ts = Math.trunc(now());
    const used = new Set(Array.from(map.values(), (p) => p.shortCode));
    const reuse = pendingPreview && !avoid.includes(pendingPreview.deviceProfileId) && !used.has(pendingPreview.shortCode)
      ? pendingPreview : null;
    let id = reuse ? reuse.deviceProfileId : generateUuidV7(ts);
    if (avoid.includes(id)) id = generateUuidV7(ts + 1);
    const entry: DeviceProfileEntry = {
      deviceProfileId: id,
      shortCode: reuse ? reuse.shortCode : generateShortCode(used, opts.randomBytes),
      deviceName, updatedAtMs: ts, prefs: prefs as Record<string, JsonValue>,
    };
    pendingPreview = null;
    await writePatch(sp, { [id]: entry as unknown as JsonObject });
    await opts.setDeviceKv(ACTIVE_DEVICE_PROFILE_KV_KEY, id);
    return entry;
  }

  async function getActiveOrPreviewDeviceProfile(defaultName?: string) {
    const sp = await readSpace();
    const map = readMap(sp);
    const activeId = await readActiveId();
    const ex = activeId ? map.get(activeId) : undefined;
    if (ex) {
      pendingPreview = null;
      return { profile: ex, isPreview: false };
    }
    const used = new Set(Array.from(map.values(), (p) => p.shortCode));
    if (!pendingPreview || used.has(pendingPreview.shortCode) || map.has(pendingPreview.deviceProfileId)) {
      const ts = Math.trunc(now());
      pendingPreview = {
        deviceProfileId: generateUuidV7(ts),
        shortCode: generateShortCode(used, opts.randomBytes),
        deviceName: sanitizeDeviceName(defaultName),
        updatedAtMs: ts,
        prefs: {},
      };
    }
    return { profile: pendingPreview, isPreview: true };
  }

  async function updateActive(fn: (cur: DeviceProfileEntry) => DeviceProfileEntry) {
    const { profile } = await ensureActiveDeviceProfile();
    const sp = await readSpace();
    const next = fn(readMap(sp).get(profile.deviceProfileId) ?? profile);
    await writePatch(sp, { [next.deviceProfileId]: next as unknown as JsonObject });
    return next;
  }

  async function ensureActiveDeviceProfile(defaultName?: string, initialPrefs?: ComfortDevicePrefs) {
    const syncDeviceId = await ensureSyncDeviceId();
    const sp = await readSpace();
    const map = readMap(sp);
    const activeId = await readActiveId();
    const ex = activeId ? map.get(activeId) : undefined;
    if (ex) {
      pendingPreview = null;
      return { syncDeviceId, profile: ex, created: false };
    }
    const name = sanitizeDeviceName(defaultName);
    const profile = await saveNew(sp, map, name, sanitizeComfortPrefs(initialPrefs), [syncDeviceId]);
    return { syncDeviceId, profile, created: true };
  }

  async function saveActiveProfilePrefs(prefs: ComfortDevicePrefs | Readonly<Record<string, unknown>>) {
    let applied: ComfortDevicePrefs = {};
    const next = await updateActive((cur) => {
      applied = mergeComfortPrefs(cur.prefs, prefs);
      return { ...cur, updatedAtMs: Math.trunc(now()), prefs: applied as Record<string, JsonValue> };
    });
    await opts.onApplyComfortPrefs?.(applied, next);
    return next;
  }

  async function renameActiveDeviceProfile(name: string) {
    const clean = trimStr(name);
    if (!clean) throw new Error('Nom de profil vide.');
    return updateActive((cur) => ({ ...cur, deviceName: sanitizeDeviceName(clean), updatedAtMs: Math.trunc(now()) }));
  }

  const listRemoteDeviceProfiles = async () =>
    Array.from(readMap(await readSpace()).values()).sort((a, b) =>
      b.updatedAtMs !== a.updatedAtMs
        ? b.updatedAtMs - a.updatedAtMs
        : a.deviceProfileId.localeCompare(b.deviceProfileId)
    );

  async function detectAvailableProfilesForRecovery() {
    const syncDeviceId = await ensureSyncDeviceId();
    const activeProfileId = await readActiveId();
    const availableProfiles = await listRemoteDeviceProfiles();
    const isFreshOpfs = activeProfileId === null && availableProfiles.length > 0;
    return { isFreshOpfs, syncDeviceId, activeProfileId, availableProfiles };
  }

  async function resumeDeviceProfile(profileId: UUIDv7) {
    const syncDeviceId = await ensureSyncDeviceId();
    const target = readMap(await readSpace()).get(profileId);
    if (!target) throw new Error(`Profil introuvable : "${String(profileId)}".`);
    const clean = sanitizeComfortPrefs(target.prefs);
    const profile: DeviceProfileEntry = { ...target, prefs: clean as Record<string, JsonValue> };
    pendingPreview = null;
    await opts.setDeviceKv(ACTIVE_DEVICE_PROFILE_KV_KEY, profile.deviceProfileId);
    await opts.onApplyComfortPrefs?.(clean, profile);
    return { syncDeviceId, profile, created: false };
  }

  async function copyDeviceProfileForNewDevice(sourceProfileId: UUIDv7, newName?: string) {
    const syncDeviceId = await ensureSyncDeviceId();
    const sp = await readSpace();
    const map = readMap(sp);
    const src = map.get(sourceProfileId);
    if (!src) throw new Error(`Profil source introuvable : "${String(sourceProfileId)}".`);
    const sfx = ' (copie)';
    const name = trimStr(newName)
      ? sanitizeDeviceName(newName)
      : `${sanitizeDeviceName(src.deviceName).slice(0, MAX_NAME_LEN - sfx.length).trim()}${sfx}`;
    const clean = sanitizeComfortPrefs(src.prefs);
    const profile = await saveNew(sp, map, name, clean, [src.deviceProfileId, syncDeviceId]);
    await opts.onApplyComfortPrefs?.(clean, profile);
    return { syncDeviceId, profile, created: true };
  }

  async function deleteDeviceProfile(profileId: UUIDv7): Promise<boolean> {
    const sp = await readSpace();
    const raw = sp?.payload?.[DEVICE_PROFILES_MAP_KEY];
    if (!isObj(raw) || !(profileId in raw) || raw[profileId] === null) return false;
    await writePatch(sp, { [profileId]: null });
    if ((await readActiveId()) === profileId) await opts.setDeviceKv(ACTIVE_DEVICE_PROFILE_KV_KEY, null);
    return true;
  }

  return {
    ensureSyncDeviceId, getActiveOrPreviewDeviceProfile, ensureActiveDeviceProfile, saveActiveProfilePrefs,
    renameActiveDeviceProfile, listRemoteDeviceProfiles, detectAvailableProfilesForRecovery,
    resumeDeviceProfile, copyDeviceProfileForNewDevice, deleteDeviceProfile,
  };
}

export type DeviceProfileManager = ReturnType<typeof createDeviceProfileManager>;
