/**
 * @file src/renderer/shellModalsTypes.ts
 * @description Contrats TypeScript du pont des 4 Modales (`global`, `device`, `carnet`, `shared`),
 *   export/import `.zip` et création rapide de Carnet.
 */

import type { JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { ProgressEvent } from '../contracts/commands.ts';
import type { CanonicalSpace, LocalDeviceSettings } from '../contracts/store.ts';
import type {
  AnonymizedDiagnosticReport,
  DiagnosticRuntimeInfo,
  I18nContract,
} from '../contracts/workers.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { CrashGuardController } from '../kernel/crashGuard.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import type { MainMenuDrawerController } from '../ui-kit/mainMenuDrawer.ts';
import type { ModalController } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import type { BackupUrlApiLike } from './shellBackupHelpers.ts';

export interface ShellModalsDataPort {
  getDeviceKv<T extends JsonValue = JsonValue>(key: string): Promise<T | undefined>;
  setDeviceKv(key: string, value: JsonValue): Promise<void>;
  getDiagnosticReport(
    runtimeInfo?: DiagnosticRuntimeInfo
  ): Promise<{ readonly report: AnonymizedDiagnosticReport }>;
  exportBackupZip(params?: {
    readonly carnetIds?: readonly UUIDv7[];
    readonly includeHumanCsv?: boolean;
    readonly includeDictionaryCsv?: boolean;
    readonly appVersion?: string;
  }): Promise<{ readonly zipBytes: Uint8Array; readonly fileName: string }>;
  importBackupZip(params: {
    readonly zipBytes: Uint8Array;
    readonly mode?: 'smart_merge' | 'full_replace';
    readonly restoreDeletedItems?: boolean;
  }): Promise<{
    readonly restoredCounts: {
      readonly carnets: number;
      readonly records: number;
      readonly links: number;
      readonly mediaBlobs: number;
    };
  }>;
  restorePreMigrationBackup(fromVersion?: number): Promise<unknown>;
  onProgress?(listener: (event: ProgressEvent) => void): () => void;
}

export type UrlObjectApiLike = BackupUrlApiLike;

export interface ShellModalsBridgeOptions {
  readonly dataPort: ShellModalsDataPort;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly uiActionBus: UiActionBus;
  readonly progressBus: ProgressBus;
  readonly userContext: UserContext;
  readonly entitlementGate: EntitlementGate;
  readonly crashGuard: Pick<CrashGuardController, 'getRecentErrors'>;
  readonly notificationStack?: NotificationStackController;
  readonly getMenuDrawer?: () => MainMenuDrawerController | null;
  readonly onSettingsApplied?: (settings: LocalDeviceSettings) => void | Promise<void>;
  readonly onAfterRestore?: () => void | Promise<void>;
  readonly onReloadView?: () => void | Promise<void>;
  readonly onCarnetDeleted?: (deletedCarnetId: UUIDv7) => void | Promise<void>;
  readonly appVersion?: string;
  readonly schemaVersion?: number;
  readonly doc?: Document;
  readonly win?: Window;
  readonly urlApi?: UrlObjectApiLike;
  readonly stack?: NavigationOverlayStack;
  readonly i18n?: I18nContract;
  readonly now?: () => number;
}

export interface QuickCarnetOptions {
  readonly direct?: boolean;
  readonly name?: string;
}

export interface ShellModalsBridgeController {
  openGlobalModal(): Promise<ModalController>;
  openDeviceModal(): Promise<ModalController>;
  openCarnetModal(carnetId: UUIDv7): Promise<ModalController | null>;
  openSharedModal(): Promise<ModalController>;
  openBackupModal(): ModalController;
  exportBackupZip(): Promise<{ readonly fileName: string; readonly byteLength: number }>;
  importBackupZip(
    zipBytes: Uint8Array,
    mode?: 'smart_merge' | 'full_replace',
    restoreDeletedItems?: boolean
  ): Promise<{
    readonly carnets: number;
    readonly records: number;
    readonly links: number;
    readonly mediaBlobs: number;
  }>;
  createQuickCarnet(opts?: QuickCarnetOptions): Promise<CanonicalSpace | null>;
  readDeviceSettings(): Promise<LocalDeviceSettings>;
  dispose(): void;
}
