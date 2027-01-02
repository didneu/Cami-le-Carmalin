/**
 * @file src/renderer/workspaceEntryScreens.ts
 * @description Helpers de montage paresseux des écrans d'entrée (`First-Run` et hub multi-Carnets)
 *   extraits de `rendererWorkspaceCycle.ts` pour garder chaque module aéré (`<= 24 Ko`).
 *   Charge `firstRunScreen.ts` et `carnetsHubScreen.ts` via `import()` uniquement à l'affichage.
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { EntitlementGate } from '../kernel/entitlementGate.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import type { CarnetsHubScreenController } from '../ui-kit/carnetsHubScreen.ts';
import type {
  BeforeInstallPromptLike,
  FirstRunProfileDraft,
  FirstRunScreenController,
} from '../ui-kit/firstRunScreen.ts';
import type { HeaderOptionM1Controller } from '../ui-kit/headerOptionM1.ts';
import { toHeaderSummary, type PwaInstallBridge } from './rendererPreferences.ts';

export type { PwaInstallBridge };

export interface MountFirstRunParams {
  readonly appVersion: string;
  readonly doc: Document;
  readonly win?: Window;
  readonly mainViewportEl: HTMLElement;
  readonly i18nSvc: I18nContract;
  readonly userContext: UserContext;
  readonly header: HeaderOptionM1Controller | null;
  readonly actionBar: FixedContextActionBarController | null;
  readonly pwaInstall?: PwaInstallBridge;
  readonly onFirstRunCreate: (draft?: FirstRunProfileDraft) => Promise<void>;
  readonly onRestoreOrSync: () => void;
  readonly onOpenBackupModal: () => void;
  readonly isStale?: () => boolean;
}

function buildInstallPrompt(pwaInstall?: PwaInstallBridge): BeforeInstallPromptLike | null {
  if (!pwaInstall || !pwaInstall.canPromptInstall()) return null;
  return {
    prompt: () => pwaInstall.promptInstall(),
  };
}

export async function mountFirstRunEntry(
  params: MountFirstRunParams
): Promise<FirstRunScreenController | null> {
  params.header?.update({
    activeCarnet: null,
    showToolbar: false,
    securityState: 'unsecured',
    trashCount: 0,
    totalElementsCount: undefined,
  });
  params.actionBar?.deactivateRecord();
  params.actionBar?.clearSelection();
  const { createFirstRunScreen } = await import('../ui-kit/firstRunScreen.ts');
  if (params.isStale?.()) return null;
  const activeUser = params.userContext.getActiveUser();
  const initialPrompt = buildInstallPrompt(params.pwaInstall);
  const controller = createFirstRunScreen({
    appVersion: params.appVersion,
    doc: params.doc,
    win: params.win,
    i18n: params.i18nSvc,
    canPromptInstall: Boolean(initialPrompt),
    installPromptEvent: initialPrompt,
    initialProfile: activeUser
      ? { displayName: activeUser.displayName, email: activeUser.email ?? '' }
      : undefined,
    onCreateFirstCarnet: (draft) => {
      void params.onFirstRunCreate(draft);
    },
    onRestoreOrSync: params.onRestoreOrSync,
    onImportBackup: params.onOpenBackupModal,
  });
  const unsubInstall = params.pwaInstall?.subscribe(() => {
    controller.setInstallPrompt(buildInstallPrompt(params.pwaInstall));
  });
  controller.mount(params.mainViewportEl);
  if (!unsubInstall) return controller;
  const baseUnmount = controller.unmount.bind(controller);
  return {
    get element(): HTMLElement { return controller.element; },
    mount(container): void { controller.mount(container); },
    unmount(): void {
      unsubInstall();
      baseUnmount();
    },
    setInstallPrompt(promptEvent): void { controller.setInstallPrompt(promptEvent); },
    getProfileDraft(): FirstRunProfileDraft { return controller.getProfileDraft(); },
  };
}

export interface MountCarnetsHubParams {
  readonly carnets: readonly CanonicalSpace[];
  readonly activeCarnetId: UUIDv7 | null;
  readonly doc: Document;
  readonly mainViewportEl: HTMLElement;
  readonly i18nSvc: I18nContract;
  readonly userContext: UserContext;
  readonly entitlementGate: EntitlementGate;
  readonly uiActionBus: UiActionBus;
  readonly queryBus?: QueryBus;
  readonly header: HeaderOptionM1Controller | null;
  readonly actionBar: FixedContextActionBarController | null;
  readonly onCreateCarnet?: () => void;
  readonly onFirstRunCreate: () => Promise<void>;
  readonly onOpenCarnetSettings?: (carnetId: UUIDv7) => void;
  readonly onOpenBackupModal: () => void;
  readonly isStale?: () => boolean;
}

export async function mountCarnetsHubEntry(
  params: MountCarnetsHubParams
): Promise<CarnetsHubScreenController | null> {
  const summaries = params.carnets.map((c) =>
    toHeaderSummary(c, params.userContext, params.entitlementGate)
  );
  const canCreate = params.entitlementGate.getSnapshot().mode !== 'downgraded_readonly';
  params.header?.update({
    activeCarnet: null,
    carnets: summaries,
    showToolbar: false,
    canCreateCarnet: canCreate,
    securityState: 'unsecured',
    trashCount: 0,
    totalElementsCount: undefined,
  });
  params.actionBar?.deactivateRecord();
  params.actionBar?.clearSelection();
  const [hubMod, sharedLists] = await Promise.all([
    import('../ui-kit/carnetsHubScreen.ts'),
    params.queryBus
      ? params.queryBus.getSpace('shared_catalog_lists').catch(() => null)
      : Promise.resolve(null),
  ]);
  if (params.isStale?.()) return null;
  const categoryLabels: Record<string, string> = {};
  const rawCats = sharedLists?.payload?.carnetCategories;
  if (Array.isArray(rawCats)) {
    for (const item of rawCats) {
      if (typeof item === 'string' && item.trim().length > 0) {
        const clean = item.trim();
        categoryLabels[clean] = clean;
      }
    }
  }
  const controller = hubMod.createCarnetsHubScreen({
    carnets: summaries,
    activeCarnetId: params.activeCarnetId,
    canCreateCarnet: canCreate,
    userProfile: params.userContext.getActiveUser(),
    categoryLabels,
    doc: params.doc,
    i18n: params.i18nSvc,
    onOpenCarnet: (carnetId) => {
      void params.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId });
    },
    onCreateCarnet: () => {
      if (params.onCreateCarnet) params.onCreateCarnet();
      else void params.onFirstRunCreate();
    },
    onOpenCarnetSettings: params.onOpenCarnetSettings,
    onOpenBackupModal: params.onOpenBackupModal,
  });
  controller.mount(params.mainViewportEl);
  return controller;
}
