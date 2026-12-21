/**
 * @file src/renderer/shellModalsBackupOps.ts
 * @description Opérations d'export/import `.zip` sous `ProgressBus` et notifications
 *   partagées du pont des 4 Modales (`shellModalsBridge.ts`).
 */

import type { JsonObject, JsonValue } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { UserProfile } from '../contracts/extensibility.ts';
import type {
  AnonymizedDiagnosticReport,
  AnonymizedErrorLogEntry,
  I18nContract,
} from '../contracts/workers.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import type { GlobalAppPreferences } from '../ui-kit/modalsGlobalAndDevice.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import {
  openBackupZipModal,
  triggerDeferredBlobDownload,
  type BackupUrlApiLike,
  type PendingBlobCleanupRegistry,
} from './shellBackupHelpers.ts';
import type { ShellModalsDataPort, UrlObjectApiLike } from './shellModalsTypes.ts';

export interface ShellNotifier {
  pushBlockedIfFailed(res: CommandExecutionResult): boolean;
  pushInfo(titleKey: string, params?: Record<string, string | number>): void;
  pushCriticalError(titleKey: string, dedupeKey: string): void;
}

export function createShellNotifier(
  notificationStack: NotificationStackController | undefined,
  nowFn: () => number
): ShellNotifier {
  const pushBlockedIfFailed = (res: CommandExecutionResult): boolean => {
    if (res.ok) return false;
    notificationStack?.push({
      id: `blocked-${res.code}-${nowFn()}`,
      level: 'blocked',
      titleKey: 'workspace.action_blocked',
      whyKey: res.whyKey,
      howToUnblockKey: res.howToUnblockKey,
      persistent: true,
      dedupeKey: res.code,
    });
    return true;
  };

  const pushInfo = (titleKey: string, params?: Record<string, string | number>): void => {
    notificationStack?.push({
      id: `info-${nowFn()}`,
      level: 'info',
      titleKey,
      params,
      persistent: false,
    });
  };

  const pushCriticalError = (titleKey: string, dedupeKey: string): void => {
    notificationStack?.push({
      id: `err-${dedupeKey}-${nowFn()}`,
      level: 'critical',
      titleKey,
      persistent: true,
      dedupeKey,
    });
  };

  return { pushBlockedIfFailed, pushInfo, pushCriticalError };
}

export interface BackupBridgeDeps {
  readonly dataPort: ShellModalsDataPort;
  readonly progressBus: ProgressBus;
  readonly notifier: ShellNotifier;
  readonly appVersion: string;
  readonly getDoc: () => Document;
  readonly win?: Window;
  readonly urlApi?: UrlObjectApiLike;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly pendingBlobCleanups: PendingBlobCleanupRegistry;
  readonly runAfterRestore: () => Promise<void>;
  readonly track: (m: ModalController) => ModalController;
  readonly untrack: (m: ModalController | null) => void;
}

export function createBackupBridgeOps(deps: BackupBridgeDeps) {
  const exportBackupZip = async (): Promise<{
    readonly fileName: string;
    readonly byteLength: number;
  }> => {
    const winUrl = (
      deps.win as unknown as { readonly URL?: Partial<BackupUrlApiLike> } | undefined
    )?.URL;
    const rawUrl =
      deps.urlApi ??
      winUrl ??
      (typeof globalThis.URL !== 'undefined' ? globalThis.URL : undefined);
    const urlApi =
      rawUrl &&
      typeof rawUrl.createObjectURL === 'function' &&
      typeof rawUrl.revokeObjectURL === 'function'
        ? (rawUrl as BackupUrlApiLike)
        : undefined;
    const handle = deps.progressBus.start({
      source: 'data_worker',
      presentation: 'panel',
      phaseMode: 'indeterminate',
      labelKey: 'progress.backup_export_start',
      cancellable: false,
    });
    try {
      const { zipBytes, fileName } = await deps.dataPort.exportBackupZip({
        includeHumanCsv: true,
        includeDictionaryCsv: true,
        appVersion: deps.appVersion,
      });
      if (urlApi) {
        const copy = new Uint8Array(zipBytes.byteLength);
        copy.set(zipBytes);
        const blob =
          typeof Blob === 'function'
            ? new Blob([copy.buffer], { type: 'application/zip' })
            : ({ size: zipBytes.byteLength, type: 'application/zip' } as unknown as Blob);
        triggerDeferredBlobDownload(
          deps.getDoc(),
          urlApi,
          blob,
          fileName,
          deps.pendingBlobCleanups
        );
      }
      deps.notifier.pushInfo('workspace.backup_exported_count', { fileName });
      return { fileName, byteLength: zipBytes.byteLength };
    } finally {
      deps.progressBus.complete(handle.operationId);
    }
  };

  const importBackupZip = async (
    zipBytes: Uint8Array,
    mode: 'smart_merge' | 'full_replace' = 'smart_merge',
    restoreDeletedItems = false
  ) => {
    const handle = deps.progressBus.start({
      source: 'data_worker',
      presentation: 'panel',
      phaseMode: 'indeterminate',
      labelKey: 'progress.backup_import_start',
      cancellable: false,
    });
    try {
      const { restoredCounts } = await deps.dataPort.importBackupZip({
        zipBytes,
        mode,
        restoreDeletedItems,
      });
      deps.notifier.pushInfo('progress.backup_import_done');
      await deps.runAfterRestore();
      return restoredCounts;
    } catch (err) {
      deps.notifier.pushCriticalError('workspace.backup_import_error', 'backup-import');
      throw err;
    } finally {
      deps.progressBus.complete(handle.operationId);
    }
  };

  const openBackupModal = (): ModalController =>
    deps.track(
      openBackupZipModal({
        doc: deps.getDoc(),
        stack: deps.stack,
        i18n: deps.i18nSvc,
        onExportZip: exportBackupZip,
        onImportZip: importBackupZip,
        pushInfo: deps.notifier.pushInfo,
        pushCriticalError: deps.notifier.pushCriticalError,
        onModalClosed: (m) => deps.untrack(m),
      })
    );

  return { exportBackupZip, importBackupZip, openBackupModal };
}

export function mergeDiagnosticReportErrors(
  baseReport: AnonymizedDiagnosticReport,
  recentCrashErrors: readonly AnonymizedErrorLogEntry[]
): AnonymizedDiagnosticReport {
  const merged = new Map<string, AnonymizedErrorLogEntry>();
  for (const err of [...baseReport.recentErrors, ...recentCrashErrors]) {
    merged.set(`${err.atMs}|${err.source}|${err.code}`, err);
  }
  return {
    ...baseReport,
    recentErrors: Array.from(merged.values()).slice(-20),
  };
}

export async function persistGlobalPrefsAndProfile(params: {
  readonly commandBus: CommandBus;
  readonly notifier: ShellNotifier;
  readonly existingPrefsPayload: JsonValue | undefined;
  readonly existingProfilePayload: JsonValue | undefined;
  readonly nextGlobalPrefs: GlobalAppPreferences;
  readonly nextProfile: UserProfile;
}): Promise<boolean> {
  const pBase =
    params.existingPrefsPayload &&
    typeof params.existingPrefsPayload === 'object' &&
    !Array.isArray(params.existingPrefsPayload)
      ? params.existingPrefsPayload
      : {};
  const mergedPrefs: JsonObject = {
    ...(pBase as JsonObject),
    ...(params.nextGlobalPrefs as unknown as JsonObject),
  };
  const r1 = await params.commandBus.dispatch({
    kind: 'space.upsert',
    space: {
      id: 'app_global_preferences',
      kind: 'app_global_preferences',
      name: 'App Global Preferences',
      templateId: null,
      payload: mergedPrefs,
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    },
  });
  if (params.notifier.pushBlockedIfFailed(r1)) return false;
  const uBase =
    params.existingProfilePayload &&
    typeof params.existingProfilePayload === 'object' &&
    !Array.isArray(params.existingProfilePayload)
      ? params.existingProfilePayload
      : {};
  const mergedProfile: JsonObject = {
    ...(uBase as JsonObject),
    ...(params.nextProfile as unknown as JsonObject),
  };
  const r2 = await params.commandBus.dispatch({
    kind: 'space.upsert',
    space: {
      id: params.nextProfile.userId,
      kind: 'user_profile',
      name: params.nextProfile.displayName,
      templateId: null,
      payload: mergedProfile,
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    },
  });
  return !params.notifier.pushBlockedIfFailed(r2);
}
