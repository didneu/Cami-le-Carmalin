/**
 * @file src/renderer/shellModalsBridgeHelpers.ts
 * @description Helpers extraits de `shellModalsBridge.ts` pour rester sous `22 Ko` :
 *   - pagination bornée sans plafond `80` (`C4-4` / `C3-1`, `B1`) ;
 *   - découverte dynamique des vues, modules optionnels, descripteurs `BriquePlugin` et actions menu (`C4-18`, `Q19`) ;
 *   - inspection d'usage `Option B` (`detecterUsageDansDonnees`, `C4-1`) et diagnostic PWA (`Q22`).
 */

import type { JsonObject, JsonValue, UUIDv7 } from '../contracts/core.ts';
import type { AppCommand, CommandExecutionResult, ProgressEvent } from '../contracts/commands.ts';
import type {
  BriqueConfigTabDescriptor,
  BriquePlugin,
  BriqueUsageReport,
} from '../contracts/plugins.ts';
import type {
  BackupZipInspectionSummary,
  CanonicalRecord,
  CanonicalSpace,
  LegalEntityFacet,
  PhysicalPersonFacet,
  RecordKind,
  SpaceKind,
  StoredFormDraftSnapshot,
} from '../contracts/store.ts';
import type {
  AnonymizedDiagnosticReport,
  DataWorkerRequest,
  DiagnosticRuntimeInfo,
  I18nContract,
} from '../contracts/workers.ts';
import {
  isAlwaysActiveBrique,
  isMultiInstanceBrique,
  parseBriqueModuleKey,
} from '../compute/moduleKeyUtils.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus } from '../kernel/queryAndUiBus.ts';
import type { NotificationStackController } from '../ui-kit/notifications.ts';
import type {
  OptionalModuleOption,
  SharedCatalogListsPayload,
  ViewOptionDescriptor,
} from '../ui-kit/modalsCarnetAndShared.ts';
import type { MenuActionDescriptor } from '../ui-kit/modalsGlobalAndDevice.ts';
import type { PwaUpdateCheckResult } from '../ui-kit/modalDeviceSettings.ts';
import type {
  BackupExportRequestParams,
  BackupUrlApiLike,
  PendingBlobCleanupRegistry,
  RestoredBackupCounts,
} from './shellBackupHelpers.ts';
import {
  getRegisteredBriquePluginLoader,
  listRegisteredBriqueIds,
  listRegisteredViewIds,
} from './rendererPluginRegistry.ts';
import type { DeltaSyncRpcDataPort } from './shellSyncAndProfileBridge.ts';

export interface ShellModalsDataPort extends Partial<DeltaSyncRpcDataPort> {
  getDeviceKv<T extends JsonValue = JsonValue>(key: string): Promise<T | undefined>;
  setDeviceKv(key: string, value: JsonValue): Promise<void>;
  saveFormDraft?(params: {
    readonly formType: string;
    readonly carnetId?: UUIDv7 | null;
    readonly recordId?: UUIDv7 | null;
    readonly isVaultScoped: boolean;
    readonly payload: JsonValue;
  }): Promise<{ readonly draft: StoredFormDraftSnapshot }>;
  loadFormDraft?(params: {
    readonly formType: string;
    readonly carnetId?: UUIDv7 | null;
    readonly recordId?: UUIDv7 | null;
    readonly isVaultScoped?: boolean;
  }): Promise<{ readonly draft: StoredFormDraftSnapshot | null }>;
  clearFormDraft?(params: {
    readonly formType: string;
    readonly carnetId?: UUIDv7 | null;
    readonly recordId?: UUIDv7 | null;
    readonly isVaultScoped?: boolean;
  }): Promise<{ readonly cleared: boolean }>;
  purgeVaultDrafts?(carnetId?: UUIDv7): Promise<{ readonly purgedCount: number }>;
  getDiagnosticReport(runtimeInfo?: DiagnosticRuntimeInfo): Promise<{ readonly report: AnonymizedDiagnosticReport }>;
  exportBackupZip(
    params?: Omit<Extract<DataWorkerRequest, { kind: 'export_backup_zip' }>, 'requestId' | 'kind'>
  ): Promise<{ readonly zipBytes: Uint8Array; readonly fileName: string }>;
  inspectBackupZip?(zipBytes: Uint8Array): Promise<{ readonly report: BackupZipInspectionSummary }>;
  importBackupZip(
    params: Omit<Extract<DataWorkerRequest, { kind: 'import_backup_zip' }>, 'requestId' | 'kind'>
  ): Promise<{ readonly restoredCounts: RestoredBackupCounts }>;
  restorePreMigrationBackup(fromVersion?: number): Promise<unknown>;
  onProgress?(listener: (event: ProgressEvent) => void): () => void;
}

const CATALOG_PAGE_SIZE = 200;
const MAX_CATALOG_PAGES = 50;
const APP_CACHE_PREFIX = 'cami-le-carmalin-';

const VIEW_LABEL_KEYS: Readonly<Record<string, string>> = {
  list: 'nav.list',
  calendrier: 'nav.calendars',
  tableau: 'nav.table',
  kanban: 'modal3.view_kanban',
};

/** Pagination bornée sans plafond `80` (`C4-4` / `C3-1`, invariant `B1`). */
export async function queryAllRecordsUnbounded(
  queryBus: QueryBus,
  filter: {
    readonly ownerCarnetId: UUIDv7 | null;
    readonly kind?: RecordKind;
    readonly includeArchived?: boolean;
    readonly includeTrashed?: boolean;
  }
): Promise<CanonicalRecord[]> {
  const out: CanonicalRecord[] = [];
  const seen = new Set<string>();
  let offset = 0;
  for (let pageIdx = 0; pageIdx < MAX_CATALOG_PAGES; pageIdx += 1) {
    const res = await queryBus.queryRecords({
      ownerCarnetId: filter.ownerCarnetId,
      ...(filter.kind ? { kind: filter.kind } : {}),
      includeArchived: filter.includeArchived ?? false,
      includeTrashed: filter.includeTrashed ?? false,
      limit: CATALOG_PAGE_SIZE,
      offset,
    });
    const batch = res.page.items;
    if (batch.length === 0) break;
    let added = 0;
    for (const item of batch) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        out.push(item);
        added += 1;
      }
    }
    offset += batch.length;
    if (batch.length < CATALOG_PAGE_SIZE || added === 0) break;
  }
  return out;
}

/** Charge paresseusement un plugin brique enregistré (sans erreur fatale). */
async function loadPluginSafe(briqueId: string): Promise<BriquePlugin<HTMLElement> | null> {
  const loader = getRegisteredBriquePluginLoader(briqueId);
  if (!loader) return null;
  try {
    return await loader();
  } catch {
    return null;
  }
}

/** Liste les vues effectivement enregistrées et livrées (`Q19` / `C4-5`). */
export async function buildAvailableViewsForCarnet(t: I18nContract): Promise<ViewOptionDescriptor[]> {
  const ids = listRegisteredViewIds();
  const visibleIds = ids.length > 0 ? ids : ['list'];
  return visibleIds.map((id) => ({
    id,
    label: t.t(VIEW_LABEL_KEYS[id] ?? `nav.${id}`),
  }));
}

/** Construit les options de modules optionnels + descripteurs Modale 3 depuis `BriquePlugin` (`C4-18`). */
export async function buildCarnetModulesAndDescriptors(
  space: CanonicalSpace,
  t: I18nContract
): Promise<{
  readonly optionalModules: OptionalModuleOption[];
  readonly configDescriptors: BriqueConfigTabDescriptor<HTMLElement>[];
}> {
  const rawMods = Array.isArray(space.payload?.enabledModules)
    ? space.payload.enabledModules.filter((m): m is string => typeof m === 'string')
    : [];
  const enabledBaseIds = new Set(rawMods.map((k) => parseBriqueModuleKey(k).briqueId || k));
  const registeredIds = listRegisteredBriqueIds().filter((id) => !isAlwaysActiveBrique(id));
  const allCandidateIds = Array.from(new Set([...registeredIds, ...Array.from(enabledBaseIds)]))
    .filter((id) => !isAlwaysActiveBrique(id))
    .sort();

  const optionalModules: OptionalModuleOption[] = [];
  const configDescriptors: BriqueConfigTabDescriptor<HTMLElement>[] = [];

  for (const id of allCandidateIds) {
    const plugin = await loadPluginSafe(id);
    if (plugin?.alwaysActive === true) continue;
    optionalModules.push({
      id,
      label: plugin ? t.t(plugin.labelKey) : t.t(`brique.${id.replace(/-/g, '_')}.label`),
      enabled: enabledBaseIds.has(id),
      allowMultipleInstances: plugin?.allowMultipleInstances === true || isMultiInstanceBrique(id),
    });
    if (plugin && enabledBaseIds.has(id) && typeof plugin.getConfigTabDescriptor === 'function') {
      const desc = plugin.getConfigTabDescriptor(space);
      if (desc) configDescriptors.push(desc);
    }
  }
  return { optionalModules, configDescriptors };
}

/** Construit le catalogue dynamique d'actions menu pour la Modale 1 (`C4-18`, `Q19`). */
export async function buildDynamicMenuActions(
  queryBus: QueryBus,
  activeCarnetId: UUIDv7 | null,
  t: I18nContract
): Promise<MenuActionDescriptor[]> {
  const actions: MenuActionDescriptor[] = [
    { id: 'new_element', label: t.t('action.new_element'), iconId: '25B', locked: true },
    { id: 'quick_voice', label: t.t('nav.quick_voice'), iconId: '26B' },
    { id: 'display_filters', label: t.t('nav.display_filters'), iconId: '17B', locked: true },
    { id: 'tools', label: t.t('nav.tools'), iconId: '57B', locked: true },
    { id: 'rename_carnet', label: t.t('nav.rename_carnet'), iconId: '5B' },
    { id: 'save_now', label: t.t('nav.save_now'), iconId: '6B' },
    { id: 'show_completed', label: t.t('nav.show_completed'), iconId: '8B' },
    { id: 'select_all', label: t.t('nav.select_all'), iconId: '10B' },
    { id: 'dnd_nesting', label: t.t('nav.dnd_nesting'), iconId: '11B' },
    { id: 'toggle_expand_all', label: t.t('nav.expand_all'), iconId: '13B' },
    { id: 'sort_order', label: t.t('nav.sort_order'), iconId: '18B' },
    { id: 'quick_zoom', label: t.t('nav.quick_zoom'), iconId: '33B' },
    { id: 'print', label: t.t('nav.print'), iconId: '29B' },
    { id: 'trash', label: t.t('nav.trash'), trashIcon: true, locked: true },
  ];
  const activeSpace = activeCarnetId ? await queryBus.getSpace(activeCarnetId) : null;
  if (!activeSpace) return actions;
  const seen = new Set(actions.map((a) => a.id));
  const rawMods = Array.isArray(activeSpace.payload?.enabledModules)
    ? activeSpace.payload.enabledModules.filter((m): m is string => typeof m === 'string')
    : [];
  for (const modKey of rawMods) {
    const parsed = parseBriqueModuleKey(modKey);
    const plugin = await loadPluginSafe(parsed.briqueId || modKey);
    if (!plugin || typeof plugin.getHeaderMenuActions !== 'function') continue;
    for (const act of plugin.getHeaderMenuActions(activeSpace, parsed.instanceId ?? undefined)) {
      if (seen.has(act.id)) continue;
      seen.add(act.id);
      actions.push({
        id: act.id,
        label: t.t(act.labelKey),
        iconId: act.iconId,
      });
    }
  }
  return actions;
}

/** Exécute `detecterUsageDansDonnees` d'une brique sur tous les éléments d'un Carnet (`Option B`, `C4-1`). */
export async function detectBriqueUsageForCarnet(
  queryBus: QueryBus,
  space: CanonicalSpace,
  moduleKey: string
): Promise<BriqueUsageReport | null> {
  const parsed = parseBriqueModuleKey(moduleKey);
  const plugin = await loadPluginSafe(parsed.briqueId || moduleKey);
  if (!plugin) return null;
  const records = await queryAllRecordsUnbounded(queryBus, {
    ownerCarnetId: space.id,
    includeArchived: true,
    includeTrashed: true,
  });
  return plugin.detecterUsageDansDonnees(records, space);
}

/** Vérification par défaut des mises à jour SW hors-OPFS (`Q22` / `C5-10`). */
export async function defaultCheckPwaUpdate(): Promise<PwaUpdateCheckResult> {
  const nav = (globalThis as { navigator?: { serviceWorker?: { getRegistration?: () => Promise<{ waiting?: unknown; update?: () => Promise<void> } | undefined> } } }).navigator;
  if (!nav?.serviceWorker?.getRegistration) return 'up_to_date';
  try {
    const reg = await nav.serviceWorker.getRegistration();
    if (!reg) return 'up_to_date';
    await reg.update?.();
    return reg.waiting ? 'update_available' : 'up_to_date';
  } catch {
    return 'offline';
  }
}

/** Purge par défaut du cache applicatif `caches` sans jamais toucher OPFS (`Q22` / `C5-10`). */
export async function defaultClearAppCache(): Promise<boolean> {
  const cacheStorage = (
    globalThis as {
      caches?: {
        keys(): Promise<string[]>;
        delete(k: string): Promise<boolean>;
      };
    }
  ).caches;
  if (!cacheStorage) return true;
  try {
    const keys = await cacheStorage.keys();
    for (const key of keys) {
      if (key.startsWith(APP_CACHE_PREFIX)) await cacheStorage.delete(key);
    }
    return true;
  } catch {
    return false;
  }
}

/** Construit les callbacks CRUD complets de la Modale 4 (`C4-3`, `C4-4`). */
export function buildSharedModalHandlers(deps: {
  readonly commandBus: { dispatch(cmd: AppCommand): Promise<CommandExecutionResult> };
  readonly queryBus: QueryBus;
  readonly pushBlocked: (res: CommandExecutionResult) => boolean;
  readonly i18nSvc: I18nContract;
  readonly actorId: UUIDv7 | null;
  readonly nowFn: () => number;
  readonly listsSpace: CanonicalSpace | null | undefined;
  readonly sharedCatalogListsId: string;
  readonly createSharedPersonRecord: (
    kind: 'person_physical' | 'person_legal',
    title: string,
    facet: JsonObject,
    actorId: UUIDv7 | null,
    ts: number
  ) => CanonicalRecord;
  readonly createSpaceShell: (
    id: UUIDv7,
    kind: SpaceKind,
    name: string,
    payload: JsonObject
  ) => CanonicalSpace;
  readonly isPlainObj: (v: unknown) => v is Record<string, unknown>;
  readonly generateUuidV7: (ts?: number) => UUIDv7;
}) {
  const replaceAffiliations = async (sourceId: UUIDv7, targetIds: readonly string[]): Promise<void> => {
    const existing = await deps.queryBus.queryLinks({
      recordId: sourceId, direction: 'outgoing', relationType: 'affiliation', scopeCarnetId: null,
    });
    const want = new Set(targetIds);
    for (const l of existing) {
      if (!want.has(l.targetId)) {
        await deps.commandBus.dispatch({ kind: 'link.delete', targetCarnetId: null, linkId: l.id });
      }
    }
    const have = new Set(existing.map((l) => l.targetId));
    for (const targetId of want) {
      if (have.has(targetId)) continue;
      await deps.commandBus.dispatch({
        kind: 'link.upsert',
        targetCarnetId: null,
        link: {
          id: deps.generateUuidV7(deps.nowFn()), scopeCarnetId: null, sourceId, targetId,
          relationType: 'affiliation', meta: { roles: [] }, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
        },
      });
    }
  };
  const personTitle = (facet: { firstName?: string; lastName?: string }): string =>
    `${facet.firstName ?? ''} ${facet.lastName ?? ''}`.trim() || deps.i18nSvc.t('modal4.unnamed');
  return {
    onAddPhysicalPerson: async (facet: PhysicalPersonFacet, affiliatedIds: string[]) => {
      const rec = deps.createSharedPersonRecord('person_physical', personTitle(facet), { ...facet } as unknown as JsonObject, deps.actorId, deps.nowFn());
      const res = await deps.commandBus.dispatch({ kind: 'record.create', targetCarnetId: null, record: rec });
      if (deps.pushBlocked(res) || !res.ok || res.affectedIds.length === 0) return false as const;
      const persistedId = res.affectedIds[0] || rec.id;
      await replaceAffiliations(persistedId, affiliatedIds);
      return persistedId;
    },
    onUpdatePhysicalPerson: async (id: string, facet: PhysicalPersonFacet, affiliatedIds: string[]) => {
      const existing = await deps.queryBus.getRecord(id);
      if (!existing) return false;
      const res = await deps.commandBus.dispatch({
        kind: 'record.update', targetCarnetId: null, recordId: id,
        patch: { title: personTitle(facet), facets: { ...existing.facets, annuaire: { ...facet } as unknown as JsonObject } },
      });
      if (deps.pushBlocked(res) || !res.ok) return false;
      await replaceAffiliations(id, affiliatedIds);
      return true;
    },
    onDeletePhysicalPerson: async (id: string) => {
      const res = await deps.commandBus.dispatch({ kind: 'record.trash', targetCarnetId: null, recordIds: [id] });
      return !deps.pushBlocked(res) && res.ok;
    },
    onAddLegalEntity: async (facet: LegalEntityFacet) => {
      const title = facet.legalName?.trim() || deps.i18nSvc.t('modal4.default_entity');
      const rec = deps.createSharedPersonRecord('person_legal', title, { ...facet } as unknown as JsonObject, deps.actorId, deps.nowFn());
      const res = await deps.commandBus.dispatch({ kind: 'record.create', targetCarnetId: null, record: rec });
      return !deps.pushBlocked(res) && res.ok && res.affectedIds.length > 0 ? (res.affectedIds[0] || rec.id) : (false as const);
    },
    onUpdateLegalEntity: async (id: string, facet: LegalEntityFacet) => {
      const existing = await deps.queryBus.getRecord(id);
      if (!existing) return false;
      const title = facet.legalName?.trim() || deps.i18nSvc.t('modal4.default_entity');
      const res = await deps.commandBus.dispatch({
        kind: 'record.update', targetCarnetId: null, recordId: id,
        patch: { title, facets: { ...existing.facets, annuaire: { ...facet } as unknown as JsonObject } },
      });
      return !deps.pushBlocked(res) && res.ok;
    },
    onDeleteLegalEntity: async (id: string) => {
      const res = await deps.commandBus.dispatch({ kind: 'record.trash', targetCarnetId: null, recordIds: [id] });
      return !deps.pushBlocked(res) && res.ok;
    },
    onUpdateSharedLists: async (next: SharedCatalogListsPayload) => {
      const prev = deps.isPlainObj(deps.listsSpace?.payload) ? deps.listsSpace.payload : {};
      const payload = {
        ...prev, carnetCategories: next.carnetCategories, icsRecipients: next.icsRecipients,
        actorRoleTypes: next.actorRoleTypes, userRoles: next.userRoles, places: next.places,
      } as JsonObject;
      const res = await deps.commandBus.dispatch({
        kind: 'space.upsert',
        space: deps.createSpaceShell(deps.sharedCatalogListsId, 'shared_catalog', 'Shared Catalog Lists', payload),
      });
      return !deps.pushBlocked(res) && res.ok;
    },
  };
}

/** Exporte une sauvegarde `.zip` via `shellBackupHelpers` en gérant `progressBus`. */
export async function runExportBackupZipBridge(deps: {
  readonly dataPort: ShellModalsDataPort;
  readonly progressBus: ProgressBus;
  readonly doc: Document;
  readonly rawUrl: Partial<BackupUrlApiLike>;
  readonly appVersion: string;
  readonly onBeforeExportBackup?: () => Promise<void>;
  readonly getRegistry: () => PendingBlobCleanupRegistry | null;
  readonly setRegistry: (reg: PendingBlobCleanupRegistry) => void;
  readonly pushInfo: (titleKey: string, params?: Record<string, string | number>) => void;
  readonly params?: BackupExportRequestParams;
}): Promise<{ readonly fileName: string; readonly byteLength: number }> {
  const handle = deps.progressBus.start({
    source: 'data_worker', presentation: 'panel', phaseMode: 'indeterminate',
    labelKey: 'progress.backup_export_start', cancellable: false,
  });
  try {
    await deps.onBeforeExportBackup?.();
    const { createPendingBlobCleanups, runExportBackupZipHelper } = await import('./shellBackupHelpers.ts');
    let reg = deps.getRegistry();
    if (!reg) {
      reg = createPendingBlobCleanups();
      deps.setRegistry(reg);
    }
    return await runExportBackupZipHelper({
      doc: deps.doc, rawUrl: deps.rawUrl, appVersion: deps.appVersion, pendingBlobCleanups: reg,
      exportZip: () => deps.dataPort.exportBackupZip({
        includeHumanCsv: true, includeDictionaryCsv: true, appVersion: deps.appVersion,
        ...(deps.params?.carnetIds && deps.params.carnetIds.length > 0 ? { carnetIds: deps.params.carnetIds } : {}),
        includeNotes: deps.params?.includeNotes === true,
      }),
      pushInfo: deps.pushInfo,
    });
  } finally {
    deps.progressBus.complete(handle.operationId);
  }
}

/** Importe une sauvegarde `.zip` et notifie le résultat via `NotificationStack`. */
export async function runImportBackupZipBridge(deps: {
  readonly dataPort: ShellModalsDataPort;
  readonly progressBus: ProgressBus;
  readonly invalidateAllUndo: () => void;
  readonly notificationStack?: NotificationStackController;
  readonly nowFn: () => number;
  readonly onAfterRestore?: () => void | Promise<void>;
  readonly onReloadView?: () => void | Promise<void>;
  readonly pushCrit: (titleKey: string, dedupeKey: string) => void;
  readonly zipBytes: Uint8Array;
  readonly mode: 'smart_merge' | 'full_replace';
  readonly restoreDeletedItems: boolean;
}): Promise<RestoredBackupCounts> {
  const handle = deps.progressBus.start({
    source: 'data_worker', presentation: 'panel', phaseMode: 'indeterminate',
    labelKey: 'progress.backup_import_start', cancellable: false,
  });
  try {
    const [{ buildBackupRestoreToast }, { restoredCounts }] = await Promise.all([
      import('./shellBackupHelpers.ts'),
      deps.dataPort.importBackupZip({ zipBytes: deps.zipBytes, mode: deps.mode, restoreDeletedItems: deps.restoreDeletedItems }),
    ]);
    deps.invalidateAllUndo();
    const summary = buildBackupRestoreToast(deps.mode, restoredCounts);
    deps.notificationStack?.push({
      id: `backup-restore-${deps.nowFn()}`, level: 'info', titleKey: summary.titleKey,
      whyKey: summary.whyKey, howToUnblockKey: summary.howToUnblockKey,
      params: summary.params, persistent: false, autoDismissMs: summary.autoDismissMs,
    });
    await (deps.onAfterRestore ? deps.onAfterRestore() : deps.onReloadView?.());
    return restoredCounts;
  } catch (err) {
    deps.pushCrit('workspace.backup_import_error', 'backup-import');
    throw err;
  } finally {
    deps.progressBus.complete(handle.operationId);
  }
}
