/**
 * @file src/renderer/rendererPreferences.ts
 * @description Hydratation des préférences globales/appareil, résumé d'en-tête Carnet
 *   et enregistrement du profil optionnel de premier lancement (`UniversalRenderer`).
 *   Zéro import de `views`, `briques`, `templates`.
 */

import type { CarnetToneId, JsonObject, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { AiPilotContract } from '../contracts/aiPilot.ts';
import type { UserProfile } from '../contracts/extensibility.ts';
import type { FieldRegistryContract } from '../contracts/plugins.ts';
import type { CanonicalSpace, DeviceZoomPrefs } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { ComputeWorkerClient } from '../compute/computeWorkerClient.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { CrashGuardController } from '../kernel/crashGuard.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import { normalizeUserProfile, type UserContext } from '../kernel/userContext.ts';
import { applyDensity, applyTheme, applyZoomPrefs } from '../theme/themeController.ts';
import { writeVisualBootCache } from '../theme/visualBootCache.ts';
import type { PermanentBannerStackController } from '../ui-kit/bannersAndOpfsScreens.ts';
import type { FirstRunProfileDraft } from '../ui-kit/firstRunScreen.ts';
import type { HeaderCarnetSummary } from '../ui-kit/headerOptionM1.ts';
import type { MainMenuDrawerController } from '../ui-kit/mainMenuDrawer.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import type { ViewPluginLoader } from './carnetViewHost.ts';
import { isPlainRecord, readNonEmptyStr } from './rendererHelpers.ts';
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
  readonly isDisposed: () => boolean;
}): Promise<{
  readonly theme: string | null;
  readonly zoomPrefs: DeviceZoomPrefs;
  readonly devMode: boolean;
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
  }

  for (const ps of profiles) {
    params.userContext.upsertUser(normalizeUserProfile({ ...ps.payload, userId: ps.id }));
  }
  const hasSavedActive = (
    devSettings.activeUserId &&
    profiles.some((ps) => ps.id === devSettings.activeUserId)
  );
  const uid = hasSavedActive ? devSettings.activeUserId : (profiles[0]?.id ?? null);
  if (uid) params.userContext.setActiveUser(uid);
  await params.dataPort.setDeviceKv('active_user_id', uid ?? null);

  const zoomPrefs: DeviceZoomPrefs = { ...devSettings.zoomPrefs };
  applyDensity(devSettings.density, params.doc);
  applyZoomPrefs(zoomPrefs, params.doc);
  writeVisualBootCache({ density: devSettings.density });

  params.menuDrawer?.setDevMode(devSettings.devMode);
  if (devSettings.devTierSim !== null) {
    params.entitlementGate.setDevSimulatedTier(devSettings.devTierSim);
  }
  return { theme, zoomPrefs, devMode: devSettings.devMode };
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
