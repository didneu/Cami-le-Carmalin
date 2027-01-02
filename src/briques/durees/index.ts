/**
 * @file src/briques/durees/index.ts
 * @description Brique modulaire optionnelle « Durées » (`durees`, Carnet #1) :
 *   - saisie/lecture défensive `Durée prévue` (`plannedMinutes`) et `Durée réelle` (`actualMinutes`) ;
 *   - formatage humain (`0 min`, `45 min`, `1 h 30`, `2 h`) et parsing borné (`<= 525 600` min) ;
 *   - calcul calme de l'écart lorsque les deux durées sont renseignées + préservation Unknown-Field Pass-Through ;
 *   - cycle DOM pur `mount()` / `unmount()` à `0 ms` strictement Zéro Trace via `AbortController`.
 */

import type { JsonObject, JsonValue, UUIDv7 } from '../../contracts/core.ts';
import type { DataDictionaryEntry } from '../../contracts/extensibility.ts';
import type {
  BriqueFilterDescriptor,
  BriqueMountContext,
  BriquePlugin,
  BriqueSortDescriptor,
  BriqueTransferPreparationResult,
  BriqueUsageReport,
} from '../../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';

/** Plafond maximal accepté par durée unitaire (`1` an = `525 600` minutes). */
export const MAX_DURATION_MINUTES = 525_600;

export interface DurationFacetValue {
  readonly plannedMinutes: number | null;
  readonly actualMinutes: number | null;
}

export interface DurationFacetChange extends DurationFacetValue {
  readonly briqueId: 'durees';
  readonly facet: JsonObject | null;
}

export interface DureesMountContext extends BriqueMountContext<HTMLElement> {
  readonly record?: Pick<CanonicalRecord, 'id' | 'facets' | 'hlcUpdated'> | null;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
  readonly onFacetChange?: (change: DurationFacetChange) => boolean | void | Promise<boolean | void>;
}

export interface DureesBriquePlugin extends BriquePlugin<HTMLElement> {
  readonly briqueId: 'durees';
  mount(ctx: DureesMountContext): void;
  unmount(container?: HTMLElement): void;
  getDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[];
}

function isPlainObj(value: unknown): value is Record<string, JsonValue> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Formate un nombre de minutes en durée humaine lisible (`0 min`, `45 min`, `1 h 30`, `2 h`). */
export function formatDurationHuman(minutes: number | null | undefined): string {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) {
    return '';
  }
  const rounded = Math.round(minutes);
  if (rounded > MAX_DURATION_MINUTES) {
    return '';
  }
  if (rounded < 60) {
    return `${rounded} min`;
  }
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;
  return mins === 0 ? `${hours} h` : `${hours} h ${mins}`;
}

/** Parse une saisie utilisateur (`'90'`, `'1h30'`, `'1 h 30'`, `'2h'`, `'45 min'`) en minutes bornées. */
export function parseDurationMinutes(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || raw > MAX_DURATION_MINUTES) return null;
    return Math.round(raw);
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length === 0 || trimmed.startsWith('-')) return null;

  if (/^\d+$/.test(trimmed)) {
    const val = Number(trimmed);
    return Number.isSafeInteger(val) && val >= 0 && val <= MAX_DURATION_MINUTES ? val : null;
  }

  const minOnly = /^(\d+)\s*(?:m|min|mins|mn|minutes?)$/.exec(trimmed);
  if (minOnly) {
    const val = Number(minOnly[1]);
    return Number.isSafeInteger(val) && val >= 0 && val <= MAX_DURATION_MINUTES ? val : null;
  }

  const hoursAndMins = /^(\d+)\s*(?:h|heures?)\s*(?:(\d{1,2})\s*(?:m|min|mins|mn|minutes?)?)?$/.exec(trimmed);
  if (hoursAndMins) {
    const hours = Number(hoursAndMins[1]);
    const mins = hoursAndMins[2] !== undefined ? Number(hoursAndMins[2]) : 0;
    if (!Number.isSafeInteger(hours) || !Number.isSafeInteger(mins) || mins < 0 || mins >= 60) {
      return null;
    }
    const total = hours * 60 + mins;
    return Number.isSafeInteger(total) && total <= MAX_DURATION_MINUTES ? total : null;
  }

  return null;
}

function readSafeMinutesField(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  return parseDurationMinutes(value);
}

/** Lecture défensive de `record.facets.durees` sans crash sur facette corrompue. */
export function readDurationFacet(record: Pick<CanonicalRecord, 'facets'>): DurationFacetValue {
  const raw = record.facets?.durees;
  if (!isPlainObj(raw)) {
    return { plannedMinutes: null, actualMinutes: null };
  }
  return {
    plannedMinutes: readSafeMinutesField(raw.plannedMinutes),
    actualMinutes: readSafeMinutesField(raw.actualMinutes),
  };
}

function buildUpdatedDurationFacet(
  existingFacet: JsonValue | undefined,
  next: DurationFacetValue
): JsonObject | null {
  const base: JsonObject = isPlainObj(existingFacet) ? { ...existingFacet } : {};
  if (next.plannedMinutes !== null) {
    base.plannedMinutes = next.plannedMinutes;
  } else {
    delete base.plannedMinutes;
  }
  if (next.actualMinutes !== null) {
    base.actualMinutes = next.actualMinutes;
  } else {
    delete base.actualMinutes;
  }
  return Object.keys(base).length > 0 ? base : null;
}

/** Formate l'écart entre durée réelle et durée prévue lorsque les deux valeurs existent. */
export function formatDurationDelta(
  plannedMinutes: number | null,
  actualMinutes: number | null,
  i18nSvc: I18nContract = defaultI18n
): string {
  if (plannedMinutes === null || actualMinutes === null) return '';
  const diff = actualMinutes - plannedMinutes;
  if (diff === 0) {
    return i18nSvc.t('brique.durees.delta_on_time');
  }
  const absHuman = formatDurationHuman(Math.abs(diff));
  if (diff > 0) {
    return i18nSvc.t('brique.durees.delta_over', { delta: absHuman });
  }
  return i18nSvc.t('brique.durees.delta_under', { delta: absHuman });
}

function getDictionaryEntries(carnetId: UUIDv7): readonly DataDictionaryEntry[] {
  return [
    {
      carnetId,
      tableId: null,
      fieldId: 'durees.planned_minutes',
      sourceKind: 'brique',
      briqueId: 'durees',
      shortLabelKey: 'dictionary.brique.durees.planned_minutes.label',
      descriptionKey: 'dictionary.brique.durees.planned_minutes.description',
      valueType: 'number',
      unit: 'min',
    },
    {
      carnetId,
      tableId: null,
      fieldId: 'durees.actual_minutes',
      sourceKind: 'brique',
      briqueId: 'durees',
      shortLabelKey: 'dictionary.brique.durees.actual_minutes.label',
      descriptionKey: 'dictionary.brique.durees.actual_minutes.description',
      valueType: 'number',
      unit: 'min',
    },
  ];
}

interface MountedDureesSession {
  readonly container: HTMLElement;
  readonly abortController: AbortController;
  readonly cleanupExternalSignal: () => void;
}

const activeSessions = new Map<HTMLElement, MountedDureesSession>();
let inputSeq = 0;

function destroySession(session: MountedDureesSession): void {
  activeSessions.delete(session.container);
  session.cleanupExternalSignal();
  session.abortController.abort();
  session.container.replaceChildren();
}

function unmountDurees(container?: HTMLElement): void {
  if (container) {
    const target = activeSessions.get(container);
    if (target) destroySession(target);
    return;
  }
  for (const session of Array.from(activeSessions.values())) {
    destroySession(session);
  }
}

function mountDurees(ctx: DureesMountContext): void {
  const container = ctx.container;
  unmountDurees(container);
  const doc = resolveDoc(ctx.doc ?? container.ownerDocument ?? undefined, 'dureesBriquePlugin');
  const i18nSvc = ctx.i18n ?? defaultI18n;
  const abortController = new AbortController();

  const onExternalAbort = (): void => {
    destroySession(session);
  };
  if (ctx.signal) {
    if (ctx.signal.aborted) return;
    ctx.signal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const session: MountedDureesSession = {
    container,
    abortController,
    cleanupExternalSignal: () => {
      ctx.signal?.removeEventListener('abort', onExternalAbort);
    },
  };
  activeSessions.set(container, session);

  let stateRecord: Pick<CanonicalRecord, 'id' | 'facets' | 'hlcUpdated'> = ctx.record
    ? { ...ctx.record, facets: { ...(ctx.record.facets ?? {}) } }
    : { id: ctx.carnetId, facets: {}, hlcUpdated: '' };
  let committed = readDurationFacet(stateRecord);

  const rootEl = mkEl(doc, 'div', 'cami-brique-duration-root');
  rootEl.setAttribute('data-brique-id', 'durees');
  const deltaEl = mkEl(doc, 'div', 'cami-brique-duration-delta');
  deltaEl.setAttribute('aria-live', 'polite');

  const syncDeltaDisplay = (vals: DurationFacetValue): void => {
    const text = formatDurationDelta(vals.plannedMinutes, vals.actualMinutes, i18nSvc);
    if (text.length > 0) {
      deltaEl.textContent = text;
      deltaEl.removeAttribute('hidden');
    } else {
      deltaEl.textContent = '';
      deltaEl.setAttribute('hidden', '');
    }
  };

  if (ctx.readOnly) {
    rootEl.classList.add('cami-brique-duration-readonly');
    const buildReadonlyRow = (labelText: string, minutes: number | null): HTMLElement => {
      const row = mkEl(doc, 'div', 'cami-brique-duration-readonly-row');
      row.appendChild(mkEl(doc, 'span', 'cami-brique-duration-readonly-label', labelText));
      const formatted = formatDurationHuman(minutes);
      row.appendChild(
        mkEl(
          doc,
          'span',
          'cami-brique-duration-readonly-value',
          formatted.length > 0 ? formatted : i18nSvc.t('brique.durees.empty_value')
        )
      );
      return row;
    };
    const grid = mkEl(doc, 'div', 'cami-brique-duration-grid');
    grid.appendChild(buildReadonlyRow(i18nSvc.t('brique.durees.planned_label'), committed.plannedMinutes));
    grid.appendChild(buildReadonlyRow(i18nSvc.t('brique.durees.actual_label'), committed.actualMinutes));
    rootEl.appendChild(grid);
    syncDeltaDisplay(committed);
    rootEl.appendChild(deltaEl);
    container.appendChild(rootEl);
    return;
  }

  const gridEl = mkEl(doc, 'div', 'cami-brique-duration-grid');

  const buildDurationField = (
    name: 'plannedMinutes' | 'actualMinutes',
    labelText: string,
    initialMinutes: number | null
  ): { readonly input: HTMLInputElement; readonly setError: (msg: string | null) => void } => {
    inputSeq += 1;
    const inputId = `cami-brique-duration-${name}-${inputSeq}`;
    const errId = `${inputId}-err`;
    const wrap = mkEl(doc, 'div', 'cami-field cami-brique-duration-field');
    const labelEl = mkEl(doc, 'label', 'cami-field-label', labelText);
    labelEl.setAttribute('for', inputId);

    const inputEl = doc.createElement('input') as HTMLInputElement;
    inputEl.id = inputId;
    inputEl.type = 'text';
    inputEl.className = 'cami-field-control';
    inputEl.setAttribute('name', name);
    inputEl.setAttribute('placeholder', i18nSvc.t('brique.durees.placeholder'));
    inputEl.value = formatDurationHuman(initialMinutes);

    const errEl = mkEl(doc, 'span', 'cami-field-error');
    errEl.id = errId;
    errEl.setAttribute('role', 'alert');
    errEl.setAttribute('hidden', '');

    wrap.appendChild(labelEl);
    wrap.appendChild(inputEl);
    wrap.appendChild(errEl);
    gridEl.appendChild(wrap);

    const setError = (msg: string | null): void => {
      if (msg) {
        errEl.textContent = msg;
        errEl.removeAttribute('hidden');
        inputEl.setAttribute('aria-invalid', 'true');
        inputEl.setAttribute('aria-describedby', errId);
      } else {
        errEl.textContent = '';
        errEl.setAttribute('hidden', '');
        inputEl.removeAttribute('aria-invalid');
        inputEl.removeAttribute('aria-describedby');
      }
    };

    return { input: inputEl, setError };
  };

  const plannedCtrl = buildDurationField('plannedMinutes', i18nSvc.t('brique.durees.planned_label'), committed.plannedMinutes);
  const actualCtrl = buildDurationField('actualMinutes', i18nSvc.t('brique.durees.actual_label'), committed.actualMinutes);

  const commitChange = async (field: 'plannedMinutes' | 'actualMinutes'): Promise<void> => {
    const ctrl = field === 'plannedMinutes' ? plannedCtrl : actualCtrl;
    const raw = ctrl.input.value.trim();
    const parsed = raw.length === 0 ? null : parseDurationMinutes(raw);

    if (raw.length > 0 && parsed === null) {
      ctrl.setError(i18nSvc.t('brique.durees.invalid_format'));
      syncDeltaDisplay(committed);
      return;
    }

    const nextValues: DurationFacetValue =
      field === 'plannedMinutes'
        ? { plannedMinutes: parsed, actualMinutes: committed.actualMinutes }
        : { plannedMinutes: committed.plannedMinutes, actualMinutes: parsed };

    const prevFacetSnapshot = { ...(stateRecord.facets ?? {}) };
    const nextFacet = buildUpdatedDurationFacet(stateRecord.facets?.durees, nextValues);
    const prevDurSlot = isPlainObj(stateRecord.facets?.durees) ? { ...stateRecord.facets.durees } : {};
    const nextFacets: Record<string, JsonObject> = {
      ...(stateRecord.facets ?? {}),
      durees: nextFacet ?? { ...prevDurSlot, plannedMinutes: null, actualMinutes: null },
    };

    let accepted = true;
    try {
      if (ctx.onFacetChange) {
        const res = await ctx.onFacetChange({
          briqueId: 'durees',
          plannedMinutes: nextValues.plannedMinutes,
          actualMinutes: nextValues.actualMinutes,
          facet: nextFacet,
        });
        if (res === false) accepted = false;
      } else if (ctx.commandBus && ctx.record) {
        const out = await ctx.commandBus.dispatch({
          kind: 'record.update',
          recordId: ctx.record.id,
          targetCarnetId: ctx.carnetId,
          patch: { facets: nextFacets },
        });
        if (!out.ok) accepted = false;
      }
    } catch {
      accepted = false;
    }

    if (!accepted) {
      stateRecord = { ...stateRecord, facets: prevFacetSnapshot };
      ctrl.input.value = formatDurationHuman(committed[field]);
      ctrl.setError(i18nSvc.t('brique.durees.invalid_format'));
      syncDeltaDisplay(committed);
      return;
    }

    stateRecord = { ...stateRecord, facets: nextFacets };
    committed = nextValues;
    ctrl.setError(null);
    ctrl.input.value = formatDurationHuman(parsed);
    syncDeltaDisplay(committed);
  };

  const onPlannedChange = (): void => {
    void commitChange('plannedMinutes');
  };
  const onActualChange = (): void => {
    void commitChange('actualMinutes');
  };
  plannedCtrl.input.addEventListener('change', onPlannedChange, { signal: abortController.signal });
  actualCtrl.input.addEventListener('change', onActualChange, { signal: abortController.signal });
  abortController.signal.addEventListener(
    'abort',
    () => {
      plannedCtrl.input.removeEventListener('change', onPlannedChange);
      actualCtrl.input.removeEventListener('change', onActualChange);
    },
    { once: true }
  );

  rootEl.appendChild(gridEl);
  syncDeltaDisplay(committed);
  rootEl.appendChild(deltaEl);
  container.appendChild(rootEl);
}

/** Définition canonique du plugin de brique `durees`. */
export const dureesBriquePlugin: DureesBriquePlugin = {
  id: 'durees',
  briqueId: 'durees',
  labelKey: 'brique.durees.label',
  descriptionKey: 'brique.durees.description',
  iconId: '16B',
  alwaysActive: false,
  allowMultipleInstances: false,
  requiredCapability: 'brique:durees',
  editorSlot: 'primary',
  mount: mountDurees,
  unmount: unmountDurees,
  detecterUsageDansDonnees(records: readonly CanonicalRecord[]): BriqueUsageReport | null {
    let affectedRecordsCount = 0;
    for (const rec of records) {
      if (rec.deletedAt !== null) continue;
      const parsed = readDurationFacet(rec);
      const facetObj = rec.facets?.durees;
      const hasAny = parsed.plannedMinutes !== null || parsed.actualMinutes !== null;
      const hasExtraData = isPlainObj(facetObj) && Object.entries(facetObj).some(
        ([k, v]) => k !== 'plannedMinutes' && k !== 'actualMinutes' && v !== null && v !== undefined
      );
      if (hasAny || hasExtraData) {
        affectedRecordsCount += 1;
      }
    }
    if (affectedRecordsCount === 0) return null;
    return {
      briqueId: 'durees',
      affectedRecordsCount,
      labelsCount: 2,
      summaryKey: 'brique.durees.usage_summary',
    };
  },
  preparerDestinationAvantTransfert(
    _records: readonly CanonicalRecord[],
    targetSpace: CanonicalSpace
  ): BriqueTransferPreparationResult {
    const curEnabled = Array.isArray(targetSpace.payload?.enabledModules)
      ? (targetSpace.payload.enabledModules as string[])
      : [];
    const nextEnabled = curEnabled.includes('durees') ? curEnabled : [...curEnabled, 'durees'];
    return {
      nextSpacePatch: { enabledModules: nextEnabled },
      addedReferenceCount: 0,
    };
  },
  async purgeZeroTrace(_carnetId: UUIDv7): Promise<void> {
    unmountDurees();
  },
  getFilterDescriptors(): readonly BriqueFilterDescriptor[] {
    return [
      {
        id: 'durees',
        facetKey: 'durees',
        labelKey: 'filters.section_durees',
        kind: 'chips',
        order: 45,
      },
    ];
  },
  getSortDescriptors(): readonly BriqueSortDescriptor[] {
    return [
      {
        id: 'duree',
        sortField: 'duree',
        labelKey: 'filters.sort_duree',
        defaultDirection: 'asc',
        order: 60,
      },
    ];
  },
  getDataDictionaryEntries: getDictionaryEntries,
  getDictionaryEntries,
};

export default dureesBriquePlugin;
