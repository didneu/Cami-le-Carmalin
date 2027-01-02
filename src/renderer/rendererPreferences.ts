/**
 * @file src/renderer/rendererPreferences.ts
 * @description Hydratation des préférences globales/appareil, résumé d'en-tête Carnet
 *   et enregistrement du profil optionnel de premier lancement (`UniversalRenderer`).
 *   Zéro import de `views`, `briques`, `templates`.
 */

import type { CarnetToneId, JsonObject, SystemStatusCode, ThemeId, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { AiPilotContract } from '../contracts/aiPilot.ts';
import type { UserProfile } from '../contracts/extensibility.ts';
import type { FieldRegistryContract } from '../contracts/plugins.ts';
import type { CanonicalSpace, DeviceZoomPrefs, LocalDeviceSettings } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { ComputeWorkerClient } from '../compute/computeWorkerClient.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { CrashGuardController } from '../kernel/crashGuard.ts';
import type { ComfortDevicePrefs } from '../kernel/deviceProfileManager.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import { normalizeUserProfile, type UserContext } from '../kernel/userContext.ts';
import { applyDensity, applyTheme, applyZoomPrefs, getActiveTheme } from '../theme/themeController.ts';
import { writeVisualBootCache } from '../theme/visualBootCache.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import type { PermanentBannerStackController } from '../ui-kit/bannersAndOpfsScreens.ts';
import type { FirstRunProfileDraft } from '../ui-kit/firstRunScreen.ts';
import type { HeaderCarnetSummary, HeaderOptionM1Controller } from '../ui-kit/headerOptionM1.ts';
import type { MainMenuDrawerController } from '../ui-kit/mainMenuDrawer.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import type { ViewPluginLoader } from './carnetViewHost.ts';
import { isPlainRecord, readNonEmptyStr } from './rendererHelpers.ts';
import { DEVICE_SETTINGS_KV_KEY, normalizeDeviceSettings } from './shellCarnetSettingsMapper.ts';
import {
  isCarnetSpaceReadOnly,
  type ShellModalsBridgeController,
  type ShellModalsDataPort,
  type UrlObjectApiLike,
} from './shellModalsBridge.ts';
import type {
  ShellSyncAndProfileBridgeController,
  ShellSyncAndProfileBridgeOptions,
} from './shellSyncAndProfileBridge.ts';

export interface PwaInstallBridge {
  readonly canPromptInstall: () => boolean;
  readonly promptInstall: () => Promise<unknown>;
  readonly subscribe: (listener: () => void) => () => void;
}

export type AiPilotLoader = () => Promise<AiPilotContract<HTMLElement>>;

export interface UniversalRendererOptions {
  readonly dataPort: ShellModalsDataPort;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly uiActionBus: UiActionBus;
  readonly progressBus: ProgressBus;
  readonly userContext: UserContext;
  readonly entitlementGate: EntitlementGate;
  readonly crashGuard: Pick<CrashGuardController, 'getRecentErrors'>;
  readonly fieldRegistry?: FieldRegistryContract<HTMLElement>;
  readonly computeWorkerClient?: Pick<ComputeWorkerClient, 'analyzeDeduplication'>;
  readonly syncOptions?: Partial<ShellSyncAndProfileBridgeOptions>;
  readonly aiPilotLoader?: AiPilotLoader;
  readonly appVersion?: string;
  readonly schemaVersion?: number;
  readonly isSmallScreen?: boolean;
  readonly doc?: Document;
  readonly win?: Window;
  readonly stack?: NavigationOverlayStack;
  readonly banners?: PermanentBannerStackController;
  readonly urlApi?: UrlObjectApiLike;
  readonly i18n?: I18nContract;
  readonly now?: () => number;
  readonly pwaInstall?: PwaInstallBridge;
  readonly onBeforeExportBackup?: () => Promise<void>;
}

export interface UniversalRendererState {
  readonly mounted: boolean;
  readonly homeMode: boolean;
  readonly activeCarnetId: UUIDv7 | null;
  readonly activeTableId: UUIDv7 | null;
  readonly activeViewId: string;
  readonly readOnly: boolean;
  readonly searchQuery: string;
  readonly statusFilter: readonly SystemStatusCode[];
  readonly includeTrashed: boolean;
  readonly offset: number;
  readonly totalCount: number;
  readonly activePluginId: string | null;
}

export interface UniversalRendererController {
  mount(container: HTMLElement): Promise<void>;
  unmount(): void;
  refresh(): Promise<void>;
  registerViewPlugin(viewId: string, loader: ViewPluginLoader): void;
  getState(): UniversalRendererState;
  getBridge(): ShellModalsBridgeController | null;
  getSyncBridge(): ShellSyncAndProfileBridgeController | null;
  getNotifications(): NotificationStackController | null;
}

export function notifyBlockedResult(
  notifications: NotificationStackController | null,
  res: CommandExecutionResult,
  nowFn: () => number
): void {
  if (res.ok) return;
  notifications?.push({
    id: `blocked-${res.code}-${nowFn()}`,
    level: 'blocked',
    titleKey: 'workspace.action_blocked',
    whyKey: res.whyKey,
    howToUnblockKey: res.howToUnblockKey,
    persistent: true,
    dedupeKey: res.code,
  });
}

export function notifyUndoToast(
  notifications: NotificationStackController | null,
  titleKey: string,
  nowFn: () => number
): void {
  notifications?.push({
    id: `undo-${nowFn()}`,
    level: 'undo',
    titleKey,
    actionLabelKey: 'notify.undo_action',
    onActionId: 'undo',
    persistent: false,
  });
}

export async function performUndoRedo(params: {
  readonly dir: 'undo' | 'redo';
  readonly activeCarnetId: UUIDv7 | null;
  readonly homeMode: boolean;
  readonly commandBus: CommandBus;
  readonly notifications: NotificationStackController | null;
  readonly nowFn: () => number;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly requestRefresh: () => Promise<void>;
}): Promise<void> {
  if (!params.activeCarnetId || params.homeMode) return;
  const carnetId = params.activeCarnetId;
  const snap = params.commandBus.getUndoSnapshot(carnetId);
  if (params.dir === 'undo' ? !snap.canUndo : !snap.canRedo) return;
  const res = await params.runInternalDispatch(() => (
    params.dir === 'undo' ? params.commandBus.undo(carnetId) : params.commandBus.redo(carnetId)
  ));
  if (!res.ok) {
    params.pushBlockedResult(res);
    return;
  }
  params.notifications?.push({
    id: `${params.dir}-${params.nowFn()}`,
    level: 'info',
    titleKey: params.dir === 'undo' ? 'notify.undone' : 'notify.redone',
    persistent: false,
  });
  await params.requestRefresh();
}

export function toHeaderSummary(
  space: CanonicalSpace,
  userCtx: UserContext,
  gate: EntitlementGate
): HeaderCarnetSummary {
  const payload = isPlainRecord(space.payload) ? space.payload : {};
  const rawVis = isPlainRecord(payload.access) ? payload.access.visibility : 'private';
  const visibility = (
    rawVis === 'private' || rawVis === 'shared' || rawVis === 'public'
  ) ? rawVis : 'private';
  return {
    id: space.id,
    name: space.name,
    iconId: readNonEmptyStr(payload.iconId, '1B'),
    toneId: readNonEmptyStr(payload.toneId, '1') as CarnetToneId,
    categoryId: typeof payload.categoryId === 'string' ? payload.categoryId : null,
    readOnly: isCarnetSpaceReadOnly(space, userCtx, gate),
    visibility,
  };
}

export async function hydrateShellPreferences(params: {
  readonly doc: Document;
  readonly bridge: ShellModalsBridgeController;
  readonly dataPort: ShellModalsDataPort;
  readonly queryBus: QueryBus;
  readonly userContext: UserContext;
  readonly entitlementGate: EntitlementGate;
  readonly menuDrawer: MainMenuDrawerController | null;
  readonly googleAccountEmail?: string | null;
  readonly googleAccountDisplayName?: string | null;
  readonly isDisposed: () => boolean;
}): Promise<{
  readonly theme: string | null;
  readonly zoomPrefs: DeviceZoomPrefs;
  readonly devMode: boolean;
  readonly reconciled: boolean;
} | null> {
  const [prefsSpace, profiles, devSettings] = await Promise.all([
    params.queryBus.getSpace('app_global_preferences'),
    params.queryBus.listSpaces('user_profile'),
    params.bridge.readDeviceSettings(),
  ]);
  if (params.isDisposed()) return null;

  let theme: string | null = null;
  const th = prefsSpace?.payload?.theme;
  if (th === 'dark' || th === 'light' || th === 'forest' || th === 'leger') {
    theme = th;
    applyTheme(th, params.doc);
    writeVisualBootCache({ theme: th });
    params.menuDrawer?.setTheme(th);
  }

  const normEmail = (raw: unknown): string =>
    typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const normName = (raw: unknown): string =>
    typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const isCustomName = (n: string): boolean => n.length > 0 && n !== 'utilisateur' && n !== 'cami';
  const googleEmail = normEmail(params.googleAccountEmail);
  const googleDisplayName =
    typeof params.googleAccountDisplayName === 'string' ? params.googleAccountDisplayName.trim() : '';

  const normalizedProfiles = profiles.map((ps) =>
    normalizeUserProfile({ ...ps.payload, userId: ps.id })
  );
  const hasSavedActive = (
    devSettings.activeUserId &&
    normalizedProfiles.some((p) => p.userId === devSettings.activeUserId)
  );
  let uid = hasSavedActive ? devSettings.activeUserId : (normalizedProfiles[0]?.userId ?? null);
  let reconciled = false;

  if (normalizedProfiles.length > 0) {
    const activeProfile = uid ? normalizedProfiles.find((p) => p.userId === uid) : undefined;
    const activeEmail = normEmail(activeProfile?.email);
    const matchEmail = activeEmail || googleEmail;
    let matching = matchEmail.length > 0
      ? normalizedProfiles.filter((p) => normEmail(p.email) === matchEmail)
      : [];
    if (matching.length === 0 && activeProfile) {
      const activeNormName = normName(activeProfile.displayName);
      if (isCustomName(activeNormName)) {
        matching = normalizedProfiles.filter((p) => {
          if (normName(p.displayName) !== activeNormName) return false;
          const pe = normEmail(p.email);
          return pe.length === 0 || (matchEmail.length > 0 && pe === matchEmail);
        });
      }
    }
    const needsPick =
      matching.length > 1 ||
      (matching.length === 1 && matching[0]!.userId !== uid);
    if (needsPick) {
      const carnets = await params.queryBus.listSpaces('carnet');
      if (params.isDisposed()) return null;
      const ownedCount = new Map<string, number>();
      for (const c of carnets) {
        const access = isPlainRecord(c.payload?.access) ? c.payload.access : c.payload;
        const ownerId = isPlainRecord(access) && typeof access.ownerUserId === 'string'
          ? access.ownerUserId
          : null;
        if (ownerId) ownedCount.set(ownerId, (ownedCount.get(ownerId) ?? 0) + 1);
      }
      const best = [...matching].sort((a, b) => {
        const ca = ownedCount.get(a.userId) ?? 0;
        const cb = ownedCount.get(b.userId) ?? 0;
        if (ca !== cb) return cb - ca;
        const ea = normEmail(a.email) === matchEmail && matchEmail.length > 0 ? 1 : 0;
        const eb = normEmail(b.email) === matchEmail && matchEmail.length > 0 ? 1 : 0;
        if (ea !== eb) return eb - ea;
        if (a.userId === uid) return -1;
        if (b.userId === uid) return 1;
        return a.userId.localeCompare(b.userId);
      })[0];
      if (best && best.userId !== uid) {
        uid = best.userId;
        reconciled = true;
      }
    }

    const hydratedProfiles = normalizedProfiles.map((p) => {
      if (p.userId !== uid || googleEmail.length === 0) return p;
      if (normEmail(p.email).length > 0) return p;
      return {
        ...p,
        email: googleEmail,
        ...(p.displayName === 'Utilisateur' && googleDisplayName ? { displayName: googleDisplayName } : {}),
      };
    });
    params.userContext.setUsers(hydratedProfiles, uid);
  } else if (googleEmail.length > 0) {
    const cur = params.userContext.getActiveUser();
    if (cur && normEmail(cur.email).length === 0) {
      params.userContext.upsertUser({
        ...cur,
        email: googleEmail,
        ...(cur.displayName === 'Utilisateur' && googleDisplayName ? { displayName: googleDisplayName } : {}),
      });
    }
  }

  await params.dataPort.setDeviceKv('active_user_id', uid ?? null);
  if (reconciled && uid) {
    await params.dataPort.setDeviceKv('device_settings', {
      ...devSettings,
      activeUserId: uid,
    } as unknown as JsonObject);
  }

  const zoomPrefs: DeviceZoomPrefs = { ...devSettings.zoomPrefs };
  applyDensity(devSettings.density, params.doc);
  applyZoomPrefs(zoomPrefs, params.doc);
  writeVisualBootCache({ density: devSettings.density });

  params.menuDrawer?.setDevMode(devSettings.devMode);
  if (devSettings.devTierSim !== null) {
    params.entitlementGate.setDevSimulatedTier(devSettings.devTierSim);
  }
  return { theme, zoomPrefs, devMode: devSettings.devMode, reconciled };
}

function parseOptionalThemeId(raw: unknown): ThemeId | null {
  return raw === 'dark' || raw === 'light' || raw === 'forest' || raw === 'leger' ? raw : null;
}

/**
 * Applique et persiste durablement tous les champs `ComfortDevicePrefs` (reprise/copie d'un
 * profil appareil) dans `local_device_kv.device_settings` ET `visualBootCache` avant tout
 * rechargement de vue (`C5-7`).
 */
export async function applyAndPersistComfortDevicePrefs(params: {
  readonly prefs: ComfortDevicePrefs & { readonly theme?: ThemeId };
  readonly doc: Document;
  readonly dataPort: ShellModalsDataPort;
  readonly userContext: UserContext;
  readonly bridge: ShellModalsBridgeController | null;
  readonly header: HeaderOptionM1Controller | null;
  readonly actionBar: FixedContextActionBarController | null;
  readonly setZoomPrefs: (prefs: DeviceZoomPrefs) => void;
  readonly setCurrentTheme?: (theme: string) => void;
}): Promise<LocalDeviceSettings> {
  const { prefs, doc, dataPort, userContext, bridge, header, actionBar } = params;
  const activeUid = userContext.getActiveUser()?.userId ?? null;
  const current = bridge
    ? await bridge.readDeviceSettings()
    : normalizeDeviceSettings(await dataPort.getDeviceKv(DEVICE_SETTINGS_KV_KEY), activeUid);

  const merged: LocalDeviceSettings = {
    ...current,
    density: prefs.density ?? current.density,
    zoomPrefs: prefs.zoomPrefs ? { ...current.zoomPrefs, ...prefs.zoomPrefs } : { ...current.zoomPrefs },
    buttonLabelMode: prefs.buttonLabelMode ?? current.buttonLabelMode,
    showUnsecuredBadge:
      prefs.showUnsecuredBadge !== undefined ? prefs.showUnsecuredBadge : current.showUnsecuredBadge,
    calendarMonthPrefs: prefs.calendarMonthPrefs
      ? { ...current.calendarMonthPrefs, ...prefs.calendarMonthPrefs }
      : { ...current.calendarMonthPrefs },
    mapProvider: prefs.mapProvider ?? current.mapProvider,
    interactiveEntitiesHeuristicEnabled:
      prefs.interactiveEntitiesHeuristicEnabled !== undefined
        ? prefs.interactiveEntitiesHeuristicEnabled
        : current.interactiveEntitiesHeuristicEnabled,
  };

  await dataPort.setDeviceKv(DEVICE_SETTINGS_KV_KEY, merged as unknown as JsonObject);

  const requestedTheme = parseOptionalThemeId((prefs as { theme?: unknown }).theme);
  if (requestedTheme) {
    applyTheme(requestedTheme, doc);
    params.setCurrentTheme?.(requestedTheme);
  }
  const activeTheme = requestedTheme ?? parseOptionalThemeId(getActiveTheme(doc));
  writeVisualBootCache({
    ...(activeTheme ? { theme: activeTheme } : {}),
    density: merged.density,
  });

  applyDensity(merged.density, doc);
  params.setZoomPrefs({ ...merged.zoomPrefs });
  applyZoomPrefs(merged.zoomPrefs, doc);
  header?.update({
    buttonLabelMode: merged.buttonLabelMode,
    showUnsecuredBadge: merged.showUnsecuredBadge,
  });
  actionBar?.setLabelMode(merged.buttonLabelMode);
  return merged;
}

export async function saveFirstRunProfile(params: {
  readonly draft?: FirstRunProfileDraft;
  readonly userContext: UserContext;
  readonly commandBus: CommandBus;
  readonly nowFn: () => number;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
}): Promise<boolean> {
  const name = params.draft?.displayName?.trim() ?? '';
  const email = params.draft?.email?.trim() ?? '';
  if (name.length === 0 && email.length === 0) return true;
  const cur = params.userContext.getActiveUser();
  const nextProfile: UserProfile = normalizeUserProfile({
    ...(cur ?? {}),
    userId: cur?.userId ?? generateUuidV7(params.nowFn()),
    displayName: name || (cur?.displayName ?? 'Cami'),
    email: email || (cur?.email ?? ''),
    icsOwnCalendarTarget: cur?.icsOwnCalendarTarget ?? '',
    role: 'admin',
  });
  const spaceRec = {
    id: nextProfile.userId,
    kind: 'user_profile' as const,
    name: nextProfile.displayName,
    templateId: null,
    payload: nextProfile as unknown as JsonObject,
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '',
    deletedAt: null,
  };
  const res = await params.commandBus.dispatch({ kind: 'space.upsert', space: spaceRec });
  if (!res.ok) {
    params.pushBlockedResult(res);
    return false;
  }
  params.userContext.upsertUser(nextProfile);
  return true;
}
