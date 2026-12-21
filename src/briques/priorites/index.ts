/**
 * @file src/briques/priorites/index.ts
 * @description Brique modulaire optionnelle « Priorités » (`priorites`, Carnet #1) :
 *   - 5 niveaux système verrouillés (`faible`, `normale` défaut, `important`, `urgent`, `super`) ;
 *   - niveau `'critique'` calculé dynamiquement sur élément actif échu (sauf `'super'`) ;
 *   - champ `NULL` (« Non prioritaire ») et priorités personnalisées scopées par Carnet ;
 *   - cycle DOM pur `mount()` / `unmount()` à `0 ms` strictement Zéro Trace via `AbortController`.
 */

import type {
  JsonObject,
  JsonValue,
  PriorityCode,
  SystemStatusCode,
  UUIDv7,
} from '../../contracts/core.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type {
  BriqueMountContext,
  BriquePlugin,
  BriqueTransferPreparationResult,
  BriqueUsageReport,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { createPriorityBadge, type BadgeController } from '../../ui-kit/badge.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';

/** 5 niveaux de priorité verrouillés sélectionnables manuellement (`'critique'` est dynamique). */
export const LOCKED_PRIORITY_CODES: readonly PriorityCode[] = Object.freeze([
  'faible',
  'normale',
  'important',
  'urgent',
  'super',
]);

const LOCKED_PRIORITY_SET: ReadonlySet<PriorityCode> = new Set(LOCKED_PRIORITY_CODES);

const ACTIVE_STATUS_CODES: ReadonlySet<SystemStatusCode> = new Set([
  'active',
  'nouveau',
  'en_attente',
  'bloque',
  'reporte',
]);

const CUSTOM_PRIORITY_LIST_KEYS = ['customPriorities', 'items', 'list', 'definitions'] as const;

export interface CustomPriorityDef {
  readonly id: string;
  readonly label: string;
  readonly basePriorityCode?: PriorityCode;
  readonly priorityCode?: PriorityCode;
  readonly order?: number;
}

export interface EffectivePriorityResult {
  readonly code: PriorityCode | null;
  readonly isDynamicOverdue: boolean;
  readonly customLabel: string | null;
}

export interface PriorityFacetChange {
  readonly briqueId: 'priorites';
  readonly priorityCode: PriorityCode | null;
  readonly customPriorityId: string | null;
  readonly facet: JsonObject | null;
}

export interface PrioritesMountContext extends BriqueMountContext<HTMLElement> {
  readonly record?: Pick<
    CanonicalRecord,
    'id' | 'statusCode' | 'priorityCode' | 'dueUtcMs' | 'facets' | 'hlcUpdated'
  > | null;
  readonly customPriorities?: readonly CustomPriorityDef[];
  readonly nowMs?: number;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
  readonly onFacetChange?: (change: PriorityFacetChange) => boolean | void | Promise<boolean | void>;
}

export interface PrioritesBriquePlugin extends BriquePlugin<HTMLElement> {
  readonly briqueId: 'priorites';
  mount(ctx: PrioritesMountContext): void;
  getDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[];
}

function isPlainObj(value: unknown): value is Record<string, JsonValue> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isLockedPriority(code: unknown): code is PriorityCode {
  return typeof code === 'string' && LOCKED_PRIORITY_SET.has(code as PriorityCode);
}

function extractCustomPriorityId(record: Pick<CanonicalRecord, 'facets'>): string | null {
  const facet = record.facets?.priorites;
  if (!isPlainObj(facet)) return null;
  const raw = facet.customPriorityId;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolveDefBaseCode(def: CustomPriorityDef, fallback: PriorityCode): PriorityCode {
  if (isLockedPriority(def.basePriorityCode)) return def.basePriorityCode;
  if (isLockedPriority(def.priorityCode)) return def.priorityCode;
  return fallback;
}

/** Extrait les priorités personnalisées définies dans `space.payload.priorites`. */
export function readCustomPrioritiesFromSpace(
  space: Pick<CanonicalSpace, 'payload'> | null | undefined
): CustomPriorityDef[] {
  const out: CustomPriorityDef[] = [];
  const seen = new Set<string>();
  const raw = space?.payload?.priorites;

  const pushCandidate = (id: string, item: Record<string, JsonValue>): void => {
    const trimmedId = id.trim();
    if (!trimmedId || seen.has(trimmedId)) return;
    const rawLabel = item.label ?? item.name ?? item.shortLabel;
    if (typeof rawLabel !== 'string' || rawLabel.trim().length === 0) return;
    const baseRaw = item.basePriorityCode ?? item.priorityCode;
    const baseCode: PriorityCode = isLockedPriority(baseRaw) ? baseRaw : 'normale';
    const order = typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : out.length;
    seen.add(trimmedId);
    out.push({ id: trimmedId, label: rawLabel.trim(), basePriorityCode: baseCode, order });
  };

  const scanValue = (val: unknown): void => {
    if (Array.isArray(val)) {
      for (const entry of val) {
        if (isPlainObj(entry) && typeof entry.id === 'string') {
          pushCandidate(entry.id, entry);
        }
      }
      return;
    }
    if (!isPlainObj(val)) return;
    for (const [key, child] of Object.entries(val)) {
      if ((CUSTOM_PRIORITY_LIST_KEYS as readonly string[]).includes(key)) {
        scanValue(child);
      } else if (typeof child === 'string' && child.trim().length > 0) {
        pushCandidate(key, { label: child.trim() });
      } else if (isPlainObj(child)) {
        const entryId = typeof child.id === 'string' && child.id.trim().length > 0 ? child.id : key;
        pushCandidate(entryId, child);
      }
    }
  };

  scanValue(raw);
  out.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return out;
}

/**
 * Calcule la priorité effective d'un élément :
 * - `'critique'` dynamique si statut actif + échéance dépassée + priorité !== `'super'` ;
 * - `null` si non prioritaire hors retard actif ;
 * - résolution d'une éventuelle priorité personnalisée sinon.
 */
export function resolveEffectivePriority(
  record: Pick<CanonicalRecord, 'statusCode' | 'priorityCode' | 'dueUtcMs' | 'facets'>,
  nowMs: number,
  customPriorities?: readonly CustomPriorityDef[]
): EffectivePriorityResult {
  const isActive = ACTIVE_STATUS_CODES.has(record.statusCode);
  const hasDue = typeof record.dueUtcMs === 'number' && Number.isFinite(record.dueUtcMs);
  const isOverdue = isActive && hasDue && Number.isFinite(nowMs) && (record.dueUtcMs as number) < nowMs;
  if (isOverdue && record.priorityCode !== 'super') {
    return { code: 'critique', isDynamicOverdue: true, customLabel: null };
  }
  if (record.priorityCode === null) {
    return { code: null, isDynamicOverdue: false, customLabel: null };
  }
  const customId = extractCustomPriorityId(record);
  if (customId && Array.isArray(customPriorities)) {
    const match = customPriorities.find((def) => def.id === customId);
    if (match && typeof match.label === 'string' && match.label.trim().length > 0) {
      return {
        code: resolveDefBaseCode(match, record.priorityCode),
        isDynamicOverdue: false,
        customLabel: match.label.trim(),
      };
    }
  }
  return { code: record.priorityCode, isDynamicOverdue: false, customLabel: null };
}

function buildUpdatedPriorityFacet(
  existingFacet: JsonValue | undefined,
  customPriorityId: string | null
): JsonObject | null {
  const base: JsonObject = isPlainObj(existingFacet) ? { ...existingFacet } : {};
  if (customPriorityId !== null) {
    base.customPriorityId = customPriorityId;
    return base;
  }
  delete base.customPriorityId;
  return Object.keys(base).length > 0 ? base : null;
}

function encodeSelectionValue(
  priorityCode: PriorityCode | null,
  customPriorityId: string | null,
  customPriorities: readonly CustomPriorityDef[]
): string {
  if (customPriorityId && customPriorities.some((def) => def.id === customPriorityId)) {
    return `custom:${customPriorityId}`;
  }
  if (priorityCode === null) return '';
  return isLockedPriority(priorityCode) ? priorityCode : 'normale';
}

function getDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[] {
  return [
    {
      carnetId,
      tableId: null,
      fieldId: 'priorites.priority_level',
      sourceKind: 'brique',
      briqueId: 'priorites',
      shortLabelKey: 'dictionary.brique.priorites.priority_level.label',
      shortLabelFallback: 'Niveau de priorité',
      descriptionKey: 'dictionary.brique.priorites.priority_level.description',
      descriptionFallback: 'Niveau de priorité verrouillé (Faible à Super) ou non prioritaire.',
      valueType: 'priority',
    },
    {
      carnetId,
      tableId: null,
      fieldId: 'priorites.custom_priority_id',
      sourceKind: 'brique',
      briqueId: 'priorites',
      shortLabelKey: 'dictionary.brique.priorites.custom_priority_id.label',
      shortLabelFallback: 'Priorité personnalisée',
      descriptionKey: 'dictionary.brique.priorites.custom_priority_id.description',
      descriptionFallback: 'Identifiant de priorité personnalisée rattachée à son niveau canonique.',
      valueType: 'text',
    },
  ];
}

interface MountedPrioritesSession {
  readonly container: HTMLElement;
  readonly abortController: AbortController;
  readonly cleanupExternalSignal: () => void;
  badgeCtrl: BadgeController | null;
}

let activeSession: MountedPrioritesSession | null = null;
let selectSeq = 0;

function unmountPriorites(): void {
  if (!activeSession) return;
  const session = activeSession;
  activeSession = null;
  session.cleanupExternalSignal();
  session.abortController.abort();
  if (session.badgeCtrl) {
    session.badgeCtrl.unmount();
    session.badgeCtrl = null;
  }
  session.container.replaceChildren();
}

function mountPriorites(ctx: PrioritesMountContext): void {
  unmountPriorites();
  const container = ctx.container;
  const doc = resolveDoc(ctx.doc ?? container.ownerDocument ?? undefined, 'prioritesBriquePlugin');
  const i18nSvc = ctx.i18n ?? defaultI18n;
  const abortController = new AbortController();
  const customList = ctx.customPriorities ?? readCustomPrioritiesFromSpace(ctx.space);
  const nowMs = typeof ctx.nowMs === 'number' && Number.isFinite(ctx.nowMs) ? ctx.nowMs : Date.now();
  const defaultPrio = isLockedPriority(ctx.space.payload?.defaultPriority) ? ctx.space.payload.defaultPriority : 'normale';

  const currentRecord: Pick<CanonicalRecord, 'id' | 'statusCode' | 'priorityCode' | 'dueUtcMs' | 'facets' | 'hlcUpdated'> =
    ctx.record ?? {
      id: ctx.carnetId,
      statusCode: 'active',
      priorityCode: defaultPrio,
      dueUtcMs: null,
      facets: {},
      hlcUpdated: '',
    };

  let stateRecord = { ...currentRecord, facets: { ...(currentRecord.facets ?? {}) } };
  let committedValue = encodeSelectionValue(
    stateRecord.priorityCode,
    extractCustomPriorityId(stateRecord),
    customList
  );

  const onExternalAbort = (): void => {
    unmountPriorites();
  };
  if (ctx.signal) {
    if (ctx.signal.aborted) return;
    ctx.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const session: MountedPrioritesSession = {
    container,
    abortController,
    cleanupExternalSignal: () => {
      ctx.signal?.removeEventListener('abort', onExternalAbort);
    },
    badgeCtrl: null,
  };
  activeSession = session;

  const rootEl = mkEl(doc, 'div', 'cami-brique-priority-root');
  rootEl.setAttribute('data-brique-id', 'priorites');
  const previewSlot = mkEl(doc, 'div', 'cami-brique-priority-preview');

  const renderPreview = (): void => {
    if (session.badgeCtrl) {
      session.badgeCtrl.unmount();
      session.badgeCtrl = null;
    }
    previewSlot.replaceChildren();
    const effective = resolveEffectivePriority(stateRecord, nowMs, customList);
    if (effective.code !== null) {
      const badge = createPriorityBadge(effective.code, {
        customLabel: effective.customLabel,
        className: 'cami-brique-priority-badge',
        doc,
      });
      badge.mount(previewSlot);
      session.badgeCtrl = badge;
    } else {
      const noneBadge = mkEl(
        doc,
        'span',
        'cami-badge cami-brique-priority-badge cami-brique-priority-none',
        i18nSvc.t('priority.none')
      );
      noneBadge.setAttribute('data-priority', 'none');
      previewSlot.appendChild(noneBadge);
    }
    if (effective.isDynamicOverdue) {
      const hintEl = mkEl(
        doc,
        'span',
        'cami-brique-priority-overdue-hint',
        i18nSvc.t('brique.priorites.dynamic_overdue_hint')
      );
      previewSlot.appendChild(hintEl);
    }
  };

  if (ctx.readOnly) {
    rootEl.classList.add('cami-brique-priority-readonly');
    const lbl = mkEl(doc, 'span', 'cami-brique-priority-label', i18nSvc.t('dictionary.core.priority.label'));
    const row = mkEl(doc, 'div', 'cami-brique-priority-row');
    row.appendChild(lbl);
    row.appendChild(previewSlot);
    rootEl.appendChild(row);
    renderPreview();
    container.appendChild(rootEl);
    return;
  }

  selectSeq += 1;
  const selectId = `cami-brique-priority-select-${selectSeq}`;
  const errorEl = mkEl(doc, 'span', 'cami-field-error cami-brique-priority-error');
  errorEl.setAttribute('role', 'alert');
  errorEl.setAttribute('hidden', '');

  const labelEl = mkEl(doc, 'label', 'cami-field-label cami-brique-priority-label', i18nSvc.t('dictionary.core.priority.label'));
  labelEl.setAttribute('for', selectId);

  const selectEl = doc.createElement('select') as HTMLSelectElement;
  selectEl.id = selectId;
  selectEl.className = 'cami-field-control cami-brique-priority-select';
  selectEl.setAttribute('aria-label', i18nSvc.t('dictionary.core.priority.label'));

  const addOption = (value: string, label: string): void => {
    const opt = doc.createElement('option') as HTMLOptionElement;
    opt.value = value;
    opt.setAttribute('value', value);
    opt.textContent = label;
    selectEl.appendChild(opt);
  };

  addOption('', i18nSvc.t('priority.none'));
  for (const code of LOCKED_PRIORITY_CODES) {
    addOption(code, i18nSvc.t(`priority.${code}`));
  }
  for (const def of customList) {
    const baseCode = resolveDefBaseCode(def, 'normale');
    addOption(
      `custom:${def.id}`,
      i18nSvc.t('brique.priorites.custom_group_option', { label: def.label, base: i18nSvc.t(`priority.${baseCode}`) })
    );
  }
  selectEl.value = committedValue;

  const showError = (msg: string | null): void => {
    if (msg) {
      errorEl.textContent = msg;
      errorEl.removeAttribute('hidden');
      selectEl.setAttribute('aria-invalid', 'true');
    } else {
      errorEl.textContent = '';
      errorEl.setAttribute('hidden', '');
      selectEl.removeAttribute('aria-invalid');
    }
  };

  const onSelectChange = (): void => {
    void (async () => {
      const rawVal = selectEl.value;
      let nextCode: PriorityCode | null = null;
      let nextCustomId: string | null = null;
      let isValid = false;

      if (rawVal === '') {
        nextCode = null;
        isValid = true;
      } else if (isLockedPriority(rawVal)) {
        nextCode = rawVal;
        isValid = true;
      } else if (rawVal.startsWith('custom:')) {
        const cid = rawVal.slice('custom:'.length);
        const def = customList.find((item) => item.id === cid);
        if (def) {
          nextCode = resolveDefBaseCode(def, 'normale');
          nextCustomId = def.id;
          isValid = true;
        }
      }

      if (!isValid) {
        selectEl.value = committedValue;
        showError(i18nSvc.t('brique.priorites.invalid_selection'));
        return;
      }

      const prevSnapshot = { ...stateRecord, facets: { ...stateRecord.facets } };
      const nextFacet = buildUpdatedPriorityFacet(stateRecord.facets?.priorites, nextCustomId);
      const nextFacets: Record<string, JsonObject> = { ...(stateRecord.facets ?? {}) };
      if (nextFacet) {
        nextFacets.priorites = nextFacet;
      } else {
        delete nextFacets.priorites;
      }

      let accepted = true;
      try {
        if (ctx.onFacetChange) {
          const res = await ctx.onFacetChange({
            briqueId: 'priorites',
            priorityCode: nextCode,
            customPriorityId: nextCustomId,
            facet: nextFacet,
          });
          if (res === false) accepted = false;
        } else if (ctx.commandBus && ctx.record) {
          const out = await ctx.commandBus.dispatch({
            kind: 'record.update',
            recordId: ctx.record.id,
            targetCarnetId: ctx.carnetId,
            patch: { priorityCode: nextCode, facets: nextFacets },
          });
          if (!out.ok) accepted = false;
        }
      } catch {
        accepted = false;
      }

      if (!accepted) {
        stateRecord = prevSnapshot;
        selectEl.value = committedValue;
        showError(i18nSvc.t('brique.priorites.invalid_selection'));
        renderPreview();
        return;
      }

      stateRecord = { ...stateRecord, priorityCode: nextCode, facets: nextFacets };
      committedValue = rawVal;
      showError(null);
      renderPreview();
    })();
  };
  selectEl.addEventListener('change', onSelectChange, { signal: abortController.signal });
  abortController.signal.addEventListener(
    'abort',
    () => {
      selectEl.removeEventListener('change', onSelectChange);
    },
    { once: true }
  );

  const row = mkEl(doc, 'div', 'cami-brique-priority-row');
  row.appendChild(selectEl);
  row.appendChild(previewSlot);
  rootEl.appendChild(labelEl);
  rootEl.appendChild(row);
  rootEl.appendChild(errorEl);
  renderPreview();
  container.appendChild(rootEl);
}

/** Définition canonique du plugin de brique `priorites`. */
export const prioritesBriquePlugin: PrioritesBriquePlugin = {
  id: 'priorites',
  briqueId: 'priorites',
  labelKey: 'brique.priorites.label',
  descriptionKey: 'brique.priorites.description',
  iconId: '15B',
  alwaysActive: false,
  allowMultipleInstances: false,
  requiredCapability: 'brique:priorites',
  mount: mountPriorites,
  unmount: unmountPriorites,
  detecterUsageDansDonnees(records: readonly CanonicalRecord[], space: CanonicalSpace): BriqueUsageReport | null {
    let affectedRecordsCount = 0;
    for (const rec of records) {
      if (rec.deletedAt !== null) continue;
      const facet = rec.facets?.priorites;
      const hasFacet = isPlainObj(facet) && Object.keys(facet).length > 0;
      if (rec.priorityCode !== null || hasFacet) {
        affectedRecordsCount += 1;
      }
    }
    const labelsCount = readCustomPrioritiesFromSpace(space).length;
    if (affectedRecordsCount === 0 && labelsCount === 0) return null;
    return {
      briqueId: 'priorites',
      affectedRecordsCount,
      labelsCount,
      summaryKey: 'brique.priorites.usage_summary',
    };
  },
  preparerDestinationAvantTransfert(
    records: readonly CanonicalRecord[],
    targetSpace: CanonicalSpace
  ): BriqueTransferPreparationResult {
    const existing = readCustomPrioritiesFromSpace(targetSpace);
    const existingIds = new Set(existing.map((item) => item.id));
    let addedReferenceCount = 0;
    for (const rec of records) {
      const cid = extractCustomPriorityId(rec);
      if (cid && !existingIds.has(cid)) {
        existingIds.add(cid);
        addedReferenceCount += 1;
      }
    }
    const curEnabled = Array.isArray(targetSpace.payload?.enabledModules)
      ? (targetSpace.payload.enabledModules as string[])
      : [];
    const nextEnabled = curEnabled.includes('priorites') ? curEnabled : [...curEnabled, 'priorites'];
    return {
      nextSpacePatch: { enabledModules: nextEnabled },
      addedReferenceCount,
    };
  },
  async purgeZeroTrace(_carnetId: UUIDv7): Promise<void> {
    unmountPriorites();
  },
  getDataDictionaryEntries: getDictionaryEntries,
  getDictionaryEntries,
};

export default prioritesBriquePlugin;
