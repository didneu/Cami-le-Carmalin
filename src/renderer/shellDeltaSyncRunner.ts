/**
 * @file src/renderer/shellDeltaSyncRunner.ts
 * @description Adaptateur RPC mince `DeltaSync` côté `renderer` déléguant directement au moteur
 *   canonique `runDeltaSyncCycleWithStore` (`src/data-engine/deltaSyncEngine.ts`) chargé
 *   paresseusement via `import()` (`P0.3`, `P1.1`).
 */

import type { ProgressEvent } from '../contracts/commands.ts';
import type { HlcTimestamp, JsonObject, JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { SyncJournalEntry } from '../contracts/store.ts';
import type {
  DataWorkerSyncApplyRemoteOpsResponse,
  DataWorkerSyncCompactJournalResponse,
  DataWorkerSyncExportPackResponse,
  DataWorkerSyncGetStateResponse,
  DataWorkerSyncImportPackResponse,
  DataWorkerSyncMarkOpsPushedResponse,
  DataWorkerSyncPullPendingOpsResponse,
  DeltaSyncState,
  DeltaSyncStatus,
  DeltaSyncTransportKind,
  I18nContract,
} from '../contracts/workers.ts';
import {
  SYNC_CURSORS_KV_KEY,
  type DeltaSyncEngineStore,
  type DeltaSyncTransportCursor,
  type SyncTransportAdapter,
} from '../data-engine/deltaSyncTypes.ts';
import type { GoogleDriveSyncTransport } from '../data-engine/googleDriveTransport.ts';
import type { GoogleDriveAuthSessionLike } from '../data-engine/googleDriveTransportHelpers.ts';
import type { PowerAndSyncGovernor } from '../data-engine/powerGovernor.ts';
import type { SafDirectoryHandleLike } from '../data-engine/safLocalHelpers.ts';
import type { SafLocalSyncTransport } from '../data-engine/safLocalTransport.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { ComfortDevicePrefs, DeviceProfileManager } from '../kernel/deviceProfileManager.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus } from '../kernel/queryAndUiBus.ts';
import type { HeaderAuthState } from '../ui-kit/headerOptionM1.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import type { DeviceProfilesModalOptions } from '../ui-kit/modalDeviceSettings.ts';
import type { GlobalSyncConnectionOptions } from '../ui-kit/modalGlobalSyncSection.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';

/** Contrat aligné nativement sur `GoogleDriveAuthSession` (`P0.2`). */
export interface SyncGoogleDriveAuthAdapter extends GoogleDriveAuthSessionLike {
  getSnapshot(): {
    readonly connected: boolean;
    readonly state: DeltaSyncState;
    readonly accountEmail?: string | null;
    readonly accountDisplayName?: string | null;
    readonly needsReconnectDrive: boolean;
    readonly lastSuccessAtMs: number | null;
    readonly lastErrorCode?: string;
  };
  subscribe(listener: () => void): () => void;
  restoreSession?(): Promise<unknown>;
  startInteractiveAuth?(options?: {
    readonly mode?: 'interactive' | 'reconnect';
    readonly loginHint?: string;
    readonly responseType?: 'code' | 'token';
  }): Promise<unknown>;
  refreshSilently?(options?: {
    readonly reason?: 'proactive_timer' | 'wake_up' | 'on_demand';
    readonly force?: boolean;
    readonly signal?: AbortSignal;
  }): Promise<boolean>;
  signOutAndRevokeBestEffort?(signal?: AbortSignal): Promise<unknown>;
  dispose?(): void;
}

export interface LazyShellSyncProviders {
  readonly pickLocalDirectoryNow?: () => Promise<SafDirectoryHandleLike>;
  readonly loadSafTransport?: () => Promise<SafLocalSyncTransport | null>;
  readonly loadGoogleDrive?: () => Promise<{
    readonly authSession: SyncGoogleDriveAuthAdapter;
    readonly transport: SyncTransportAdapter;
  } | null>;
  readonly loadPowerGovernor?: () => Promise<PowerAndSyncGovernor | null>;
}

export interface HeaderAuthAndSyncSnapshot {
  readonly authState: HeaderAuthState;
  readonly needsReconnectDrive: boolean;
  readonly needsReauthSaf: boolean;
  readonly syncState: DeltaSyncState;
  readonly syncTransport: DeltaSyncTransportKind;
  readonly lastSuccessAtMs: number | null;
  readonly pendingOpsCount: number;
  readonly lastErrorCode?: string;
  readonly accountLabel?: string | null;
  readonly accountDisplayName?: string | null;
  readonly localFolderName?: string | null;
  readonly hasLocalFolderHandle?: boolean;
}

export interface ShellSyncAndProfileBridgeOptions {
  readonly dataPort: SyncKvDataPort;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly progressBus: ProgressBus;
  readonly notificationStack?: NotificationStackController;
  readonly safTransport?: SafLocalSyncTransport;
  readonly gdriveAuthSession?: SyncGoogleDriveAuthAdapter;
  readonly gdriveTransport?: GoogleDriveSyncTransport | SyncTransportAdapter;
  readonly powerGovernor?: PowerAndSyncGovernor;
  readonly lazyProviders?: LazyShellSyncProviders;
  readonly deviceProfileManager?: DeviceProfileManager;
  readonly initialTransport?: DeltaSyncTransportKind;
  readonly isVaultLocked?: () => boolean;
  readonly onApplyComfortPrefs?: (prefs: ComfortDevicePrefs) => void | Promise<void>;
  readonly onReloadView?: () => void | Promise<void>;
  readonly onOpenGlobalModal?: () => void | Promise<void>;
  readonly onOpenBackupModal?: () => void;
  readonly appVersion?: string;
  readonly doc?: Document;
  readonly win?: Window;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
  readonly now?: () => number;
}

export interface ShellSyncAndProfileBridgeController {
  hydrate(): Promise<void>;
  getHeaderSnapshot(): HeaderAuthAndSyncSnapshot;
  toHeaderProps(): { readonly authState: HeaderAuthState; readonly syncStatus: DeltaSyncStatus };
  subscribe(listener: (snap: HeaderAuthAndSyncSnapshot) => void): () => void;
  handleHeaderAuthClick(): void;
  handleHeaderReconnectDrive(): Promise<void>;
  handleHeaderReauthorizeSaf?(): Promise<void>;
  handleHeaderSyncBadgeClick(): Promise<void>;
  runSyncNow(opts?: { readonly manual?: boolean }): Promise<boolean>;
  chooseLocalFolder(
    preferredKind?: 'local_folder' | 'android_saf',
    options?: { readonly suppressToast?: boolean }
  ): Promise<void>;
  connectGoogleDrive(): Promise<void>;
  disconnectSync(): Promise<void>;
  getGlobalSyncConnectionOptions(): GlobalSyncConnectionOptions;
  loadDeviceProfilesModalOptions(): Promise<DeviceProfilesModalOptions>;
  saveActiveDeviceComfortPrefs(prefs: Partial<ComfortDevicePrefs>): Promise<void>;
  maybeOpenProfileRecoveryModal(): Promise<ModalController | null>;
  openFirstRunRestoreOrSyncModal(): Promise<ModalController | null>;
  dispose(): void;
}

export interface DeltaSyncRpcDataPort {
  pullPendingSyncOps(params?: {
    readonly sinceHlc?: HlcTimestamp | null;
    readonly limit?: number;
  }): Promise<Omit<DataWorkerSyncPullPendingOpsResponse, 'requestId' | 'kind' | 'ok'>>;
  markSyncOpsPushed(
    opIds: readonly UUIDv7[],
    pushedMaskBit?: number
  ): Promise<Omit<DataWorkerSyncMarkOpsPushedResponse, 'requestId' | 'kind' | 'ok'>>;
  applyRemoteSyncOps(params: {
    readonly ops: readonly SyncJournalEntry[];
    readonly vaultLocked?: boolean;
    readonly conflictSeparator?: string;
    readonly longTextMinLength?: number;
  }): Promise<Omit<DataWorkerSyncApplyRemoteOpsResponse, 'requestId' | 'kind' | 'ok'>>;
  exportDeltaPack(params?: {
    readonly appVersion?: string;
    readonly nowMs?: number;
    readonly tombstoneRetentionDays?: number;
  }): Promise<Omit<DataWorkerSyncExportPackResponse, 'requestId' | 'kind' | 'ok'>>;
  importDeltaPack(params: {
    readonly packBytes: Uint8Array;
    readonly expectedSha256?: string;
    readonly replayUnpushedLocalOps?: boolean;
    readonly vaultLocked?: boolean;
  }): Promise<Omit<DataWorkerSyncImportPackResponse, 'requestId' | 'kind' | 'ok'>>;
  getSyncState(
    transportId?: string
  ): Promise<Omit<DataWorkerSyncGetStateResponse, 'requestId' | 'kind' | 'ok'>>;
  compactSyncJournal?(
    beforeHlc: HlcTimestamp
  ): Promise<Omit<DataWorkerSyncCompactJournalResponse, 'requestId' | 'kind' | 'ok'>>;
}

export interface SyncKvDataPort extends Partial<DeltaSyncRpcDataPort> {
  getDeviceKv<T extends JsonValue = JsonValue>(key: string): Promise<T | undefined>;
  setDeviceKv(key: string, value: JsonValue): Promise<void>;
}

export function hasDeltaSyncRpcs(
  port: SyncKvDataPort
): port is SyncKvDataPort & DeltaSyncRpcDataPort {
  return (
    typeof port.pullPendingSyncOps === 'function' &&
    typeof port.markSyncOpsPushed === 'function' &&
    typeof port.applyRemoteSyncOps === 'function' &&
    typeof port.exportDeltaPack === 'function' &&
    typeof port.importDeltaPack === 'function' &&
    typeof port.getSyncState === 'function'
  );
}

function isPlainObj(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function emptyCursor(): DeltaSyncTransportCursor {
  return {
    lastSyncHlc: null,
    perDeviceHlc: {},
    lastSnapshotHlc: null,
    lastSyncedAtMs: null,
    lastCompactedAtMs: null,
  };
}

export async function readSyncCursor(
  dataPort: SyncKvDataPort,
  transportId: string
): Promise<DeltaSyncTransportCursor> {
  const raw = await dataPort.getDeviceKv<JsonObject>(SYNC_CURSORS_KV_KEY);
  const entry = isPlainObj(raw) ? raw[transportId] : undefined;
  if (!isPlainObj(entry)) return emptyCursor();
  const perDeviceHlc: Record<string, HlcTimestamp> = {};
  if (isPlainObj(entry.perDeviceHlc)) {
    for (const [k, v] of Object.entries(entry.perDeviceHlc)) {
      if (typeof v === 'string' && v.length > 0) perDeviceHlc[k] = v;
    }
  }
  return {
    lastSyncHlc: typeof entry.lastSyncHlc === 'string' ? entry.lastSyncHlc : null,
    perDeviceHlc,
    lastSnapshotHlc: typeof entry.lastSnapshotHlc === 'string' ? entry.lastSnapshotHlc : null,
    lastSyncedAtMs: typeof entry.lastSyncedAtMs === 'number' ? entry.lastSyncedAtMs : null,
    lastCompactedAtMs: typeof entry.lastCompactedAtMs === 'number' ? entry.lastCompactedAtMs : null,
  };
}

export async function writeSyncCursor(
  dataPort: SyncKvDataPort,
  transportId: string,
  cursor: DeltaSyncTransportCursor
): Promise<void> {
  const raw = await dataPort.getDeviceKv<JsonObject>(SYNC_CURSORS_KV_KEY);
  const next: JsonObject = isPlainObj(raw) ? { ...raw } : {};
  next[transportId] = cursor as unknown as JsonObject;
  await dataPort.setDeviceKv(SYNC_CURSORS_KV_KEY, next);
}

export interface RpcSyncCycleResult {
  readonly appliedCount: number;
  readonly pendingOpsCount: number;
  readonly lastSuccessAtMs: number;
  readonly fullReconciledFromPack: boolean;
  readonly compacted: boolean;
  readonly touchedEntityIds: readonly UUIDv7[];
  readonly longTextConflictRecordIds: readonly UUIDv7[];
}

/** Exécute un cycle complet `DeltaSync` en déléguant paresseusement à `deltaSyncEngine.ts`. */
export async function executeRpcSyncCycle(params: {
  readonly dataPort: SyncKvDataPort & DeltaSyncRpcDataPort;
  readonly adapter: SyncTransportAdapter;
  readonly signal: AbortSignal;
  readonly vaultLocked: boolean;
  readonly nowMs: number;
  readonly appVersion?: string;
  readonly compactionMinOps?: number;
  readonly compactionMinBytes?: number;
  readonly allowCompaction?: boolean;
  readonly onProgress?: (event: ProgressEvent) => void;
}): Promise<RpcSyncCycleResult> {
  const {
    dataPort,
    adapter,
    signal,
    vaultLocked,
    nowMs,
    appVersion,
    compactionMinOps,
    compactionMinBytes,
    allowCompaction,
    onProgress,
  } = params;
  const { runDeltaSyncCycleWithStore } = await import('../data-engine/deltaSyncEngine.ts');

  const rpcStore: DeltaSyncEngineStore = {
    resolveDeviceId: async (preferred) => {
      if (preferred && preferred.trim().length > 0) return preferred.trim();
      const st = await dataPort.getSyncState(adapter.transportId);
      return st.deviceId;
    },
    readCursor: (tid) => readSyncCursor(dataPort, tid),
    writeCursor: (tid, cursor) => writeSyncCursor(dataPort, tid, cursor),
    importSnapshotPack: async (p) => {
      const imp = await dataPort.importDeltaPack({
        packBytes: p.packBytes,
        expectedSha256: p.expectedSha256,
        replayUnpushedLocalOps: p.replayUnpushedLocalOps,
        vaultLocked: p.vaultLocked,
      });
      return {
        snapshotHlc: imp.snapshotHlc,
        replayedLocalOpsCount: imp.replayedLocalOpsCount,
      };
    },
    applyRemoteOps: async (ops, applyOpts) => {
      if (ops.length === 0) {
        return {
          appliedCount: 0,
          longTextConflictRecordIds: [],
          deferredVaultCount: 0,
          latestHlc: null,
        };
      }
      const res = await dataPort.applyRemoteSyncOps({
        ops,
        vaultLocked: applyOpts.vaultLocked,
        conflictSeparator: applyOpts.conflictSeparator,
        longTextMinLength: applyOpts.longTextMinLength,
      });
      return res.result;
    },
    pullPendingOps: async (limit) => {
      const pulled = await dataPort.pullPendingSyncOps({ limit });
      return pulled.ops;
    },
    markOpsPushed: async (opIds, maskBit) => {
      await dataPort.markSyncOpsPushed(opIds, maskBit);
    },
    exportSnapshotPack: async (p) => {
      const exp = await dataPort.exportDeltaPack({
        appVersion: p.appVersion,
        nowMs: p.nowMs,
        tombstoneRetentionDays: p.tombstoneRetentionDays,
      });
      return {
        packBytes: exp.packBytes,
        sha256: exp.sha256,
        snapshotHlc: exp.snapshotHlc,
        tombstoneHorizonHlc: exp.tombstoneHorizonHlc,
      };
    },
    compactJournal: async (beforeHlc) => {
      if (typeof dataPort.compactSyncJournal === 'function') {
        await dataPort.compactSyncJournal(beforeHlc);
      }
    },
  };

  const cycleRes = await runDeltaSyncCycleWithStore(rpcStore, adapter, {
    appVersion,
    vaultLocked,
    compactionMinOps,
    compactionMinBytes,
    allowCompaction,
    now: () => nowMs,
    onProgress,
    signal,
  });
  const afterState = await dataPort.getSyncState(adapter.transportId);

  return {
    appliedCount: cycleRes.appliedOpsCount,
    pendingOpsCount: afterState.pendingOpsCount,
    lastSuccessAtMs: nowMs,
    fullReconciledFromPack: cycleRes.fullReconciledFromPack,
    compacted: cycleRes.compacted,
    touchedEntityIds: cycleRes.touchedEntityIds,
    longTextConflictRecordIds: cycleRes.longTextConflictRecordIds,
  };
}

/** Indique si une erreur provient d'une annulation utilisateur (`AbortSignal` / `ABORTED`). */
export function isSyncAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (err instanceof Error && err.name === 'AbortError') return true;
  return Boolean(
    err &&
    typeof err === 'object' &&
    'code' in err &&
    (err as { code?: unknown }).code === 'ABORTED'
  );
}

/** Persiste `syncTransport` dans l'espace global `app_global_preferences` (Portée 1). */
export async function persistSyncTransportPreference(
  queryBus: { getSpace(id: string): Promise<import('../contracts/store.ts').CanonicalSpace | null> },
  commandBus: { dispatch(cmd: import('../contracts/commands.ts').AppCommand): Promise<unknown> },
  nextTransport: import('../contracts/workers.ts').DeltaSyncTransportKind
): Promise<void> {
  try {
    const existing = await queryBus.getSpace('app_global_preferences');
    const prevPayload = existing?.payload && isPlainObj(existing.payload) ? existing.payload : {};
    if (prevPayload.syncTransport === nextTransport) return;
    await commandBus.dispatch({
      kind: 'space.upsert',
      space: {
        id: 'app_global_preferences',
        kind: 'app_global_preferences',
        name: existing?.name ?? 'App Global Preferences',
        templateId: null,
        payload: { ...prevPayload, syncTransport: nextTransport },
        fieldHlc: existing?.fieldHlc ?? {},
        schemaVersion: existing?.schemaVersion ?? 1,
        hlcUpdated: existing?.hlcUpdated ?? '',
        deletedAt: null,
      },
    });
  } catch {
    // Conserver le transport actif en mémoire même si l'espace global est indisponible
  }
}

export interface LocalFolderErrorDiagnosis {
  readonly kind: 'aborted' | 'iframe_blocked' | 'unsupported' | 'permission_denied' | 'generic';
  readonly titleKey: string;
  readonly whyKey: string;
  readonly howToUnblockKey: string;
  readonly dedupeKey: string;
}

export function isWindowInIframe(win?: Window): boolean {
  const target = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!target) return false;
  try {
    return target.self !== target.top;
  } catch {
    return true;
  }
}

export function classifyLocalFolderError(
  err: unknown,
  preferredKind: 'local_folder' | 'android_saf',
  inIframe: boolean
): LocalFolderErrorDiagnosis {
  if (isSyncAbortError(err)) {
    return {
      kind: 'aborted',
      titleKey: '',
      whyKey: '',
      howToUnblockKey: '',
      dedupeKey: 'sync-saf-aborted',
    };
  }
  const name = err && typeof err === 'object' ? String((err as { name?: unknown }).name ?? '') : '';
  const code = err && typeof err === 'object' ? String((err as { code?: unknown }).code ?? '') : '';
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();

  if (code === 'SAF_UNSUPPORTED_BROWSER' || msg.includes('not supported by host')) {
    return {
      kind: 'unsupported',
      titleKey:
        preferredKind === 'android_saf'
          ? 'sync.saf_android_unsupported_title'
          : 'sync.saf_unsupported_title',
      whyKey: 'sync.saf_unsupported_why',
      howToUnblockKey: 'sync.saf_unsupported_how',
      dedupeKey: 'sync-saf-picker-error',
    };
  }

  if (
    name === 'SecurityError' &&
    (inIframe || msg.includes('sub frame') || msg.includes('iframe') || msg.includes('cross origin'))
  ) {
    return {
      kind: 'iframe_blocked',
      titleKey: 'sync.saf_iframe_blocked_title',
      whyKey: 'sync.saf_iframe_blocked_why',
      howToUnblockKey: 'sync.saf_iframe_blocked_how',
      dedupeKey: 'sync-saf-picker-error',
    };
  }

  if (name === 'NotAllowedError' || name === 'SecurityError' || code === 'AUTH_EXPIRED') {
    return {
      kind: 'permission_denied',
      titleKey: 'sync.saf_permission_denied_title',
      whyKey: 'sync.saf_permission_denied_why',
      howToUnblockKey: 'sync.saf_permission_denied_how',
      dedupeKey: 'sync-saf-picker-error',
    };
  }

  return {
    kind: 'generic',
    titleKey: 'sync.state_error',
    whyKey: 'sync.manual_error_why',
    howToUnblockKey: 'sync.manual_error_how',
    dedupeKey: 'sync-saf-picker-error',
  };
}
