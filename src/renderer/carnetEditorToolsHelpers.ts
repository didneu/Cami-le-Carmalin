/**
 * @file src/renderer/carnetEditorToolsHelpers.ts
 * @description Helpers d'intégration `4.1c` de la modale d'édition (`src/renderer/`) :
 *   prévisualisation du brouillon, pré-alerte doublon paresseuse (`analyzeDuplicates` +
 *   `.cami-callout-explain` Fail-Closed), et montage paresseux `interactive-entities`
 *   avec `mapProvider`/`interactiveEntitiesHeuristicEnabled` et `unmount(container)`.
 *   Zéro import statique `src/briques/`.
 */

import type { JsonObject } from '../contracts/core.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { BriquePlugin } from '../contracts/plugins.ts';
import type { InteractiveEntityKind, MapProviderId } from '../contracts/shareAndEntities.ts';
import type { CanonicalRecord, CanonicalSpace, DismissedDuplicatePair } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { ProgressBus } from '../kernel/progressBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import { mkEl } from '../ui-kit/domUtils.ts';
import type { ElementEditorDraft } from '../ui-kit/elementEditorModal.ts';
import { createBlankCanonicalRecord, draftToFacets } from './rendererHelpers.ts';

export type EditorBriqueLoaderFn = () => Promise<BriquePlugin<HTMLElement>>;

export interface EditorEntityPrefs {
  readonly mapProvider: MapProviderId;
  readonly interactiveEntitiesHeuristicEnabled: boolean;
}

export interface EditorPreviewContext {
  readonly space: CanonicalSpace;
  readonly activeTableId: string | null;
  readonly record?: CanonicalRecord;
  readonly enabledModules: readonly string[];
  readonly userContext: UserContext;
  readonly nowFn: () => number;
}

export interface EditorNearDupContext {
  readonly doc: Document;
  readonly space: CanonicalSpace;
  readonly queryBus: QueryBus;
  readonly i18nSvc: I18nContract;
  readonly isDisposed: () => boolean;
  readonly getBriqueLoader: (briqueId: string) => EditorBriqueLoaderFn | undefined;
  readonly buildPreviewRecord: (draft: ElementEditorDraft) => CanonicalRecord;
}

export interface EditorEntitiesMountContext {
  readonly doc: Document;
  readonly mode: 'create' | 'edit';
  readonly space: CanonicalSpace;
  readonly record?: CanonicalRecord;
  readonly enabledModules: readonly string[];
  readonly customFieldDefs: readonly FieldDefinition[];
  readonly commandBus: CommandBus;
  readonly queryBus: QueryBus;
  readonly progressBus: ProgressBus;
  readonly uiActionBus: UiActionBus;
  readonly i18nSvc: I18nContract;
  readonly isDisposed: () => boolean;
  readonly getBriqueLoader: (briqueId: string) => EditorBriqueLoaderFn | undefined;
  readonly readEntityPreferences?: () => Promise<EditorEntityPrefs>;
  readonly buildPreviewRecord: (draft: ElementEditorDraft) => CanonicalRecord;
}

function isPlainObj(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSpaceVaultEncrypted(space: CanonicalSpace): boolean {
  if (typeof space.payload?.vaultScope === 'string' && space.payload.vaultScope.trim().length > 0) {
    return true;
  }
  return isPlainObj(space.payload?.vault_keys) || isPlainObj(space.payload?.vaultKeys);
}

export function buildDraftPreviewRecord(
  ctx: EditorPreviewContext,
  draft: ElementEditorDraft
): CanonicalRecord {
  const facets = draftToFacets(draft, ctx.enabledModules);
  if (ctx.record) {
    return {
      ...ctx.record,
      title: draft.title,
      statusCode: draft.statusCode,
      priorityCode: draft.priorityCode,
      timeMode: draft.timeMode,
      dueLocal: draft.dueLocal,
      startLocal: draft.startLocal,
      endLocal: draft.endLocal,
      facets,
    };
  }
  const vaultScope =
    typeof ctx.space.payload?.vaultScope === 'string' && ctx.space.payload.vaultScope.trim()
      ? ctx.space.payload.vaultScope.trim()
      : null;
  return {
    ...createBlankCanonicalRecord({
      ownerCarnetId: ctx.space.id,
      tableId: ctx.activeTableId,
      title: draft.title,
      statusCode: draft.statusCode,
      priorityCode: draft.priorityCode,
      actorId: ctx.userContext.getActiveUser()?.userId ?? null,
      timestampMs: ctx.nowFn(),
      timeMode: draft.timeMode,
      parentId: draft.parentId,
      facets,
    }),
    vaultScope,
    dueLocal: draft.dueLocal,
    startLocal: draft.startLocal,
    endLocal: draft.endLocal,
  };
}

export function extractEntitySourceText(draft: ElementEditorDraft): string {
  const core = draft.facets.core;
  const coreObj = core && typeof core === 'object' && !Array.isArray(core) ? (core as JsonObject) : null;
  const parts: string[] = [draft.title];
  if (typeof coreObj?.description === 'string') parts.push(coreObj.description);
  if (typeof coreObj?.notes === 'string') parts.push(coreObj.notes);
  return parts.filter((s) => s.trim().length > 0).join('\n');
}

export function extractTypedEntities(
  draft: ElementEditorDraft,
  customFieldDefs: readonly FieldDefinition[]
): Array<{ readonly kind: InteractiveEntityKind; readonly value: string; readonly label?: string }> {
  const cf = draft.facets.customFields;
  const cfObj = cf && typeof cf === 'object' && !Array.isArray(cf) ? (cf as JsonObject) : null;
  if (!cfObj) return [];
  const allowed = new Set<InteractiveEntityKind>(['url', 'email', 'phone', 'address']);
  const out: Array<{ readonly kind: InteractiveEntityKind; readonly value: string; readonly label?: string }> = [];
  for (const def of customFieldDefs) {
    if (!allowed.has(def.type as InteractiveEntityKind)) continue;
    const val = cfObj[def.fieldId];
    if (typeof val === 'string' && val.trim().length > 0) {
      out.push({ kind: def.type as InteractiveEntityKind, value: val.trim(), label: def.labelKey ?? def.customLabel });
    }
  }
  return out;
}

function readDismissedPairs(space: CanonicalSpace): DismissedDuplicatePair[] {
  const raw = space.payload?.dismissedDuplicatePairs;
  const out: DismissedDuplicatePair[] = [];
  const pushItem = (item: unknown): void => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const rec = item as Record<string, unknown>;
    if (typeof rec.recordIdA === 'string' && typeof rec.recordIdB === 'string') {
      out.push({
        recordIdA: rec.recordIdA,
        recordIdB: rec.recordIdB,
        dismissedAtMs: typeof rec.dismissedAtMs === 'number' ? rec.dismissedAtMs : 0,
      });
    }
  };
  if (Array.isArray(raw)) raw.forEach(pushItem);
  else if (raw && typeof raw === 'object') Object.values(raw).forEach(pushItem);
  return out;
}

function safeUnmountWithContainer(plugin: BriquePlugin<HTMLElement>, container: HTMLElement): void {
  try {
    void (plugin.unmount as (target?: HTMLElement) => void | Promise<void>)(container);
  } catch {
    /* ignore plugin teardown error */
  }
}

export function checkEditorNearDuplicates(
  ctx: EditorNearDupContext,
  draft: ElementEditorDraft,
  slot: HTMLElement
): (() => void) | undefined {
  slot.replaceChildren();
  if (draft.title.trim().length < 2) return undefined;
  if (isSpaceVaultEncrypted(ctx.space)) return undefined;
  const loader = ctx.getBriqueLoader('deduplication');
  if (!loader) return undefined;
  const abort = new AbortController();
  void (async () => {
    const [, engine] = await Promise.all([loader(), import('../compute/deduplicationEngine.ts')]);
    if (abort.signal.aborted || ctx.isDisposed()) return;
    const draftId = '__draft_near_dup__';
    const preview = ctx.buildPreviewRecord(draft);
    if (preview.vaultScope !== null || preview.encryptedPayload !== null) return;
    const res = await ctx.queryBus.queryRecords({
      ownerCarnetId: ctx.space.id,
      includeArchived: false,
      includeTrashed: false,
      limit: 80,
      offset: 0,
    });
    if (abort.signal.aborted || ctx.isDisposed()) return;
    const draftRec: CanonicalRecord = {
      ...preview,
      id: draftId,
      deletedAt: null,
      encryptedPayload: null,
    };
    const scoped = [
      draftRec,
      ...res.page.items.filter(
        (r) => r.deletedAt === null && r.encryptedPayload === null && r.vaultScope === null
      ),
    ];
    if (scoped.length < 2) return;
    const matches = engine.analyzeDuplicates({
      records: scoped,
      carnetId: ctx.space.id,
      dismissedPairs: readDismissedPairs(ctx.space),
      includeDismissed: false,
      signal: abort.signal,
    });
    const hit = matches.find(
      (m) =>
        m.classification !== 'valid_distinct' &&
        (m.recordIdA === draftId || m.recordIdB === draftId)
    );
    if (!hit || abort.signal.aborted || ctx.isDisposed()) return;
    const otherId = hit.recordIdA === draftId ? hit.recordIdB : hit.recordIdA;
    const other = res.page.items.find((r) => r.id === otherId);
    if (!other) return;
    slot.replaceChildren();
    const box = mkEl(ctx.doc, 'div', 'cami-callout-explain');
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    box.setAttribute('data-dedup-near-callout', 'true');
    box.appendChild(
      mkEl(ctx.doc, 'strong', undefined, ctx.i18nSvc.t('dedup.near_duplicate_why', { title: other.title }))
    );
    box.appendChild(mkEl(ctx.doc, 'p', undefined, ctx.i18nSvc.t('dedup.near_duplicate_how')));
    slot.appendChild(box);
  })().catch(() => {
    /* ignore near-duplicate lookup error */
  });
  return () => {
    abort.abort();
    slot.replaceChildren();
  };
}

export function mountEditorInteractiveEntities(
  ctx: EditorEntitiesMountContext,
  slot: HTMLElement,
  draft: ElementEditorDraft,
  readOnly: boolean
): (() => void) | undefined {
  const loader = ctx.getBriqueLoader('interactive-entities');
  if (!loader) return undefined;
  const abort = new AbortController();
  let mountedPlugin: BriquePlugin<HTMLElement> | null = null;
  let cleaned = false;
  void (async () => {
    const [plugin, prefs] = await Promise.all([
      loader(),
      ctx.readEntityPreferences
        ? ctx.readEntityPreferences()
        : Promise.resolve<EditorEntityPrefs>({
          mapProvider: 'openstreetmap',
          interactiveEntitiesHeuristicEnabled: true,
        }),
    ]);
    if (cleaned || abort.signal.aborted || ctx.isDisposed()) {
      safeUnmountWithContainer(plugin, slot);
      return;
    }
    mountedPlugin = plugin;
    const previewRec = ctx.buildPreviewRecord(draft);
    const enableReadHeuristic = ctx.mode === 'edit' && Boolean(ctx.record);
    await plugin.mount({
      carnetId: ctx.space.id,
      space: ctx.space,
      container: slot,
      readOnly,
      enabledModules: ctx.enabledModules,
      commandBus: ctx.commandBus,
      progressBus: ctx.progressBus,
      queryBus: ctx.queryBus,
      uiActionBus: ctx.uiActionBus,
      signal: abort.signal,
      mode: enableReadHeuristic ? 'read' : 'edit',
      sourceText: enableReadHeuristic ? extractEntitySourceText(draft) : undefined,
      typedFields: extractTypedEntities(draft, ctx.customFieldDefs),
      record: previewRec,
      mapProvider: prefs.mapProvider,
      heuristicEnabled: prefs.interactiveEntitiesHeuristicEnabled,
      doc: ctx.doc,
      i18n: ctx.i18nSvc,
    } as unknown as Parameters<BriquePlugin<HTMLElement>['mount']>[0]);
  })().catch(() => {
    /* ignore lazy entities mount error */
  });
  return () => {
    cleaned = true;
    abort.abort();
    if (mountedPlugin) {
      const p = mountedPlugin;
      mountedPlugin = null;
      safeUnmountWithContainer(p, slot);
    }
    slot.replaceChildren();
  };
}
