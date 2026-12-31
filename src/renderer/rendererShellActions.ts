/**
 * @file src/renderer/rendererShellActions.ts
 * @description Câblage des actions barre contextuelle (`FixedContextActionBar`),
 *   routage `UiActionBus` et montage de la coquille applicative délégué par `universalRenderer.ts`.
 */

import type { JsonObject, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { ProjectedListOccurrenceMeta } from '../contracts/plugins.ts';
import type { CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import { createDefaultSoloAdminProfile, normalizeUserProfile } from '../kernel/userContext.ts';
import type { FixedContextActionBarController } from '../ui-kit/actionBar.ts';
import type { HeaderOptionM1Controller } from '../ui-kit/headerOptionM1.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import type { ViewFiltersState } from '../ui-kit/viewFiltersStateHelpers.ts';
import type { CarnetViewHostController } from './carnetViewHost.ts';
import { handleActionBarToggleDone } from './listCompletionHelpers.ts';
import { buildDuplicateRecord, normalizeViewId } from './rendererHelpers.ts';
import { createSpaceShell, isPlainObj } from './shellCarnetSettingsMapper.ts';
import type { ShellModalsBridgeController } from './shellModalsBridge.ts';

export interface ActionBarDispatchDeps {
  readonly doc: Document;
  readonly activeCarnetId: UUIDv7;
  readonly activeTableId: UUIDv7 | null;
  readonly space: CanonicalSpace;
  readonly readOnly: boolean;
  readonly actionId: string;
  readonly barState: ReturnType<FixedContextActionBarController['getState']>;
  readonly actionBar: FixedContextActionBarController | null;
  readonly viewHost: CarnetViewHostController;
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly userContext: UserContext;
  readonly stack: NavigationOverlayStack;
  readonly filters: ViewFiltersState;
  readonly projectedOccurrences?: Readonly<Record<string, ProjectedListOccurrenceMeta>>;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly isDisposed: () => boolean;
  readonly runInternalDispatch: <T>(fn: () => Promise<T>) => Promise<T>;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
  readonly pushUndoToast: (titleKey: string) => void;
  readonly requestRefresh: () => Promise<void>;
}

function resolveRealRecordIds(
  targetIds: readonly string[],
  projectedOccurrences?: Readonly<Record<string, ProjectedListOccurrenceMeta>>
): UUIDv7[] {
  const seen = new Set<string>();
  const resolved: UUIDv7[] = [];
  for (const id of targetIds) {
    const meta = projectedOccurrences?.[id];
    const realId = meta?.isVirtualOccurrence ? meta.seriesRecordId : id;
    if (!seen.has(realId)) {
      seen.add(realId);
      resolved.push(realId);
    }
  }
  return resolved;
}

export function executeActionBarCommand(deps: ActionBarDispatchDeps): void {
  const targetIds = deps.barState.activeRecordId
    ? [deps.barState.activeRecordId]
    : Array.from(deps.barState.selectedIds);
  if (targetIds.length === 0) return;

  if (deps.actionId === 'toggle_done') {
    void handleActionBarToggleDone(
      {
        doc: deps.doc,
        stack: deps.stack,
        i18nSvc: deps.i18nSvc,
        nowFn: deps.nowFn,
        activeSpace: deps.space,
        activeTableId: deps.activeTableId,
        items: [],
        projectedOccurrences: deps.projectedOccurrences ?? {},
        filters: deps.filters,
        commandBus: deps.commandBus,
        queryBus: deps.queryBus,
        isDisposed: deps.isDisposed,
        runInternalDispatch: deps.runInternalDispatch,
        pushBlockedResult: deps.pushBlockedResult,
        pushUndoToast: deps.pushUndoToast,
        onRequestRefresh: deps.requestRefresh,
      },
      targetIds
    );
    return;
  }

  if (deps.actionId === 'edit' && targetIds.length === 1) {
    const rawId = targetIds[0];
    const occMeta = deps.projectedOccurrences?.[rawId];
    const recId = occMeta?.isVirtualOccurrence ? occMeta.seriesRecordId : rawId;
    const occurrenceKey = occMeta?.isVirtualOccurrence ? null : (occMeta?.occurrenceKey ?? null);
    void Promise.all([
      deps.queryBus.getRecord(recId),
      deps.queryBus.queryRecords({
        ownerCarnetId: deps.activeCarnetId,
        kind: deps.activeTableId ? `tbl_${deps.activeTableId}` : undefined,
        includeArchived: false,
        includeTrashed: false,
        limit: 200,
        offset: 0,
      }),
    ]).then(([rec, pageRes]) => {
      if (!rec || deps.isDisposed()) return;
      const items = pageRes.page.items;
      const descendantIds: string[] = [];
      const queue = [rec.id];
      const visited = new Set<string>(queue);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const candidate of items) {
          if (candidate.parentId === cur && !visited.has(candidate.id)) {
            visited.add(candidate.id);
            descendantIds.push(candidate.id);
            queue.push(candidate.id);
          }
        }
      }
      deps.viewHost.openEditorModal({
        doc: deps.doc,
        mode: 'edit',
        space: deps.space,
        activeTableId: deps.activeTableId,
        record: rec,
        occurrenceKey,
        readOnly: deps.readOnly,
        parentCandidates: items.map((r) => ({ id: r.id, title: r.title })),
        descendantIds,
        onSaved: (nextTitle) => {
          deps.actionBar?.activateRecord(recId, nextTitle);
        },
        onDelete: deps.readOnly
          ? undefined
          : async () => {
            const res = await deps.runInternalDispatch(() => deps.commandBus.dispatch({
              kind: 'record.trash',
              targetCarnetId: deps.activeCarnetId,
              recordIds: [rec.id],
            }));
            if (!res.ok) {
              deps.pushBlockedResult(res);
              throw new Error(res.code);
            }
            deps.actionBar?.deactivateRecord();
            deps.actionBar?.clearSelection();
            deps.pushUndoToast('workspace.element_trashed');
            await deps.requestRefresh();
          },
      });
    });
    return;
  }

  const realTargetIds = resolveRealRecordIds(targetIds, deps.projectedOccurrences);
  if (realTargetIds.length === 0) return;

  if (deps.actionId === 'duplicate' && realTargetIds.length === 1) {
    void (async () => {
      const src = await deps.queryBus.getRecord(realTargetIds[0]);
      if (!src || deps.isDisposed()) return;
      const ts = deps.nowFn();
      const actorId = deps.userContext.getActiveUser()?.userId ?? src.createdBy;
      const copyRec = buildDuplicateRecord(src, actorId, ts, deps.i18nSvc.t('workspace.copy_suffix'));
      const res = await deps.runInternalDispatch(() => deps.commandBus.dispatch({
        kind: 'record.create',
        targetCarnetId: deps.activeCarnetId,
        record: copyRec,
      }));
      if (!res.ok) {
        deps.pushBlockedResult(res);
        return;
      }
      deps.pushUndoToast('workspace.element_duplicated');
      await deps.requestRefresh();
    })();
    return;
  }

  if (deps.actionId === 'delete' || deps.actionId === 'archive') {
    void (async () => {
      const ts = deps.nowFn();
      const res = await deps.runInternalDispatch(() => {
        if (deps.actionId === 'delete') {
          return deps.commandBus.dispatch({
            kind: 'record.trash',
            targetCarnetId: deps.activeCarnetId,
            recordIds: realTargetIds,
          });
        }
        if (realTargetIds.length === 1) {
          return deps.commandBus.dispatch({
            kind: 'record.update',
            targetCarnetId: deps.activeCarnetId,
            recordId: realTargetIds[0],
            patch: { statusCode: 'archivable', archivedAtMs: ts, updatedAtMs: ts },
          });
        }
        return deps.commandBus.dispatchBatch({
          batchId: generateUuidV7(ts),
          carnetId: deps.activeCarnetId,
          labelKey: 'action.archive',
          commands: realTargetIds.map((rid) => ({
            kind: 'record.update' as const,
            targetCarnetId: deps.activeCarnetId,
            recordId: rid,
            patch: { statusCode: 'archivable' as const, archivedAtMs: ts, updatedAtMs: ts },
          })),
        });
      });
      if (!res.ok) {
        deps.pushBlockedResult(res);
        return;
      }
      deps.actionBar?.deactivateRecord();
      deps.actionBar?.clearSelection();
      deps.pushUndoToast(deps.actionId === 'delete' ? 'workspace.element_trashed' : 'workspace.element_archived');
      await deps.requestRefresh();
    })();
  }
}

export interface UiHandlersContext {
  readonly uiActionBus: UiActionBus;
  readonly queryBus: QueryBus;
  readonly stack: NavigationOverlayStack;
  readonly getBridge: () => ShellModalsBridgeController | null;
  readonly getNotifications: () => NotificationStackController | null;
  readonly getActionBar: () => FixedContextActionBarController | null;
  readonly getActiveCarnetId: () => UUIDv7 | null;
  readonly setHomeMode: (v: boolean) => void;
  readonly setActiveCarnet: (carnetId: UUIDv7, tableId: UUIDv7 | null) => void;
  readonly setActiveViewId: (viewId: string) => void;
  readonly setOffset: (v: number) => void;
  readonly applyFilterPatch: (patch: {
    readonly searchQuery?: string;
    readonly statusFilter?: readonly SystemStatusCode[];
    readonly includeArchived?: boolean;
    readonly includeTrashed?: boolean;
  }) => void;
  readonly resetAllFilters: () => void;
  readonly requestRefresh: () => Promise<void>;
}

export function registerRendererUiHandlers(ctx: UiHandlersContext): Array<() => void> {
  const cleanups: Array<() => void> = [];
  cleanups.push(ctx.uiActionBus.registerHandler('open_carnet', async (a) => {
    ctx.setHomeMode(false);
    const changed = ctx.getActiveCarnetId() !== a.carnetId;
    ctx.setActiveCarnet(a.carnetId, a.tableId ?? null);
    if (changed) {
      const sp = await ctx.queryBus.getSpace(a.carnetId);
      ctx.setActiveViewId(sp ? normalizeViewId(sp.payload?.defaultViewId) : 'list');
      ctx.setOffset(0);
      ctx.getActionBar()?.deactivateRecord();
      ctx.getActionBar()?.clearSelection();
    }
    await ctx.requestRefresh();
    return true;
  }));
  cleanups.push(ctx.uiActionBus.registerHandler('open_home', async () => {
    ctx.setHomeMode(true);
    await ctx.requestRefresh();
    return true;
  }));
  cleanups.push(ctx.uiActionBus.registerHandler('switch_view', async (a) => {
    ctx.setActiveViewId(normalizeViewId(a.viewId));
    ctx.setHomeMode(false);
    ctx.setOffset(0);
    await ctx.requestRefresh();
    return true;
  }));
  cleanups.push(ctx.uiActionBus.registerHandler('apply_filters', async (a) => {
    ctx.applyFilterPatch(a);
    ctx.setOffset(0);
    await ctx.requestRefresh();
    return true;
  }));
  cleanups.push(ctx.uiActionBus.registerHandler('reset_filters', async () => {
    ctx.resetAllFilters();
    ctx.setOffset(0);
    await ctx.requestRefresh();
    return true;
  }));
  cleanups.push(ctx.uiActionBus.registerHandler('open_modal', async (a) => {
    const br = ctx.getBridge();
    if (!br) return false;
    const cid = ctx.getActiveCarnetId();
    if (a.modalId === 'global') await br.openGlobalModal();
    else if (a.modalId === 'device') await br.openDeviceModal();
    else if (a.modalId === 'shared') await br.openSharedModal();
    else if (a.modalId === 'backup_zip') br.openBackupModal();
    else if (a.modalId === 'carnet' && cid) await br.openCarnetModal(cid);
    return true;
  }));
  cleanups.push(ctx.uiActionBus.registerHandler('notify', (a) => {
    ctx.getNotifications()?.push(a.notification);
    return true;
  }));
  cleanups.push(ctx.uiActionBus.registerHandler('open_record', async (a) => {
    if (a.carnetId && a.carnetId !== ctx.getActiveCarnetId()) {
      ctx.setHomeMode(false);
      ctx.setActiveCarnet(a.carnetId, null);
      await ctx.requestRefresh();
    }
    const rec = await ctx.queryBus.getRecord(a.recordId);
    ctx.getActionBar()?.activateRecord(a.recordId, rec?.title);
    return true;
  }));
  cleanups.push(ctx.uiActionBus.registerHandler('close_top_overlay', () => {
    const top = ctx.stack.getTop();
    return top ? ctx.stack.pop(top.id, 'programmatic') : false;
  }));
  return cleanups;
}

export function persistDevModeFlag(params: {
  readonly enabled: boolean;
  readonly bridge: ShellModalsBridgeController | null;
  readonly isDisposed: () => boolean;
  readonly kvKey: string;
  readonly setDeviceKv: (key: string, value: JsonObject) => Promise<void>;
  readonly notify: (titleKey: string) => void;
}): void {
  if (!params.bridge || params.isDisposed()) return;
  void (async () => {
    try {
      const cur = await params.bridge!.readDeviceSettings();
      if (params.isDisposed()) return;
      const nextPayload = {
        ...cur,
        devMode: params.enabled,
        devTierSim: params.enabled ? cur.devTierSim : null,
      } as unknown as JsonObject;
      await params.setDeviceKv(params.kvKey, nextPayload);
      if (!params.isDisposed()) {
        params.notify(params.enabled ? 'menu.dev_mode_enabled' : 'menu.dev_mode_disabled');
      }
    } catch {
      /* ignore unmount race */
    }
  })();
}

export interface ShellKeyboardCleanupDeps {
  readonly doc: Document;
  readonly win?: Window;
  readonly isSmallScreenOverride?: boolean;
  readonly stack: NavigationOverlayStack;
  readonly isDisposed: () => boolean;
  readonly isMounted: () => boolean;
  readonly hasUserToggledToolbar: () => boolean;
  readonly setToolbarCollapsed: (collapsed: boolean) => void;
  readonly isTypingTarget: (target: EventTarget | null) => boolean;
  readonly onUndoRedo: (dir: 'undo' | 'redo') => Promise<void>;
}

export function attachShellGlobalListeners(deps: ShellKeyboardCleanupDeps): Array<() => void> {
  const cleanups: Array<() => void> = [];
  const winRef = deps.win ?? (typeof window !== 'undefined' ? window : undefined);
  if (deps.isSmallScreenOverride === undefined && winRef && typeof winRef.matchMedia === 'function') {
    try {
      const mq = winRef.matchMedia('(max-width: 640px)');
      const onMq = (ev: MediaQueryListEvent): void => {
        if (!deps.hasUserToggledToolbar()) deps.setToolbarCollapsed(ev.matches);
      };
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMq);
        cleanups.push(() => mq.removeEventListener('change', onMq));
      }
    } catch {
      /* ignore matchMedia error */
    }
  }
  const onKeyDown = (ev: KeyboardEvent): void => {
    if (
      deps.isDisposed() ||
      !deps.isMounted() ||
      !(ev.ctrlKey || ev.metaKey) ||
      ev.altKey ||
      deps.stack.getDepth() > 0 ||
      deps.isTypingTarget(deps.doc.activeElement ?? ev.target)
    ) {
      return;
    }
    const k = typeof ev.key === 'string' ? ev.key.toLowerCase() : '';
    if (k === 'z' && !ev.shiftKey) {
      ev.preventDefault();
      void deps.onUndoRedo('undo');
    } else if (k === 'y' || (k === 'z' && ev.shiftKey)) {
      ev.preventDefault();
      void deps.onUndoRedo('redo');
    }
  };
  deps.doc.addEventListener('keydown', onKeyDown as EventListener);
  cleanups.push(() => deps.doc.removeEventListener('keydown', onKeyDown as EventListener));
  return cleanups;
}

export function persistToolbarActionOrder(params: {
  readonly nextOrder: readonly string[];
  readonly userContext: UserContext;
  readonly queryBus: QueryBus;
  readonly commandBus: CommandBus;
  readonly getHeader: () => HeaderOptionM1Controller | null;
  readonly isDisposed: () => boolean;
  readonly pushBlockedResult: (res: CommandExecutionResult) => void;
}): void {
  if (params.isDisposed()) return;
  const active = params.userContext.getActiveUser() ?? createDefaultSoloAdminProfile();
  const prevPrefs = active.menuPrefs;
  const nextPrefs = {
    ...prevPrefs,
    preset: 'personnalise' as const,
    actionOrder: [...params.nextOrder],
  };
  const nextProfile = { ...active, menuPrefs: nextPrefs };
  params.userContext.upsertUser(nextProfile);
  params.getHeader()?.update({ menuPrefs: nextPrefs });
  void (async () => {
    try {
      const profileSpaces = await params.queryBus.listSpaces('user_profile');
      if (params.isDisposed()) return;
      const matched =
        profileSpaces.find((s) => s.id === active.userId || s.payload?.userId === active.userId) ??
        profileSpaces[0];
      const base = matched ? normalizeUserProfile(matched.payload, active) : active;
      const mergedProfile: JsonObject = {
        ...(isPlainObj(matched?.payload) ? matched.payload : {}),
        ...(base as unknown as JsonObject),
        menuPrefs: nextPrefs as unknown as JsonObject,
      };
      const res = await params.commandBus.dispatch({
        kind: 'space.upsert',
        space: createSpaceShell(nextProfile.userId, 'user_profile', nextProfile.displayName, mergedProfile),
      });
      if (!res.ok && !params.isDisposed()) {
        params.userContext.upsertUser({ ...active, menuPrefs: prevPrefs });
        params.getHeader()?.update({ menuPrefs: prevPrefs });
        params.pushBlockedResult(res);
      }
    } catch {
      /* ignore unmount race */
    }
  })();
}

