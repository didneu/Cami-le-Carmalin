/**
 * @file src/briques/deduplication/dedupComparePanel.ts
 * @description Panneau comparatif `G.2` (`deduplication`) :
 *   `2` cols `>= 768 px` / différences + accordéon identiques `< 768 px`, *Vrais* pré-cochés,
 *   *Faux valides* ignorés, *Suspects* jamais pré-cochés, switch ré-inclusion, `readOnly` strict.
 */

import type { UUIDv7 } from '../../contracts/core.ts';
import type { DuplicateAnalysisResult } from '../../contracts/computeWorkers.ts';
import type { CanonicalRecord, DuplicateClassification } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { mkEl, resolveDoc } from '../../ui-kit/domUtils.ts';
import { buildPairKey } from './dedupMergeHelpers.ts';

export type DedupPairAction = 'keep_both' | 'keep_a' | 'keep_b' | 'merge_a' | 'link';

export interface DedupCompareFieldRow {
  readonly key: string;
  readonly labelKey: string;
  readonly label?: string;
  readonly valueA: string;
  readonly valueB: string;
  readonly isDifferent: boolean;
}

export interface ComputeRecordComparisonRowsOptions {
  readonly prioritiesEnabled?: boolean;
  readonly fieldLabels?: Readonly<Record<string, string>>;
}

export interface DedupPairActionOutcome {
  readonly ok: boolean;
  readonly statusKey?: string;
}

export interface DedupComparePanelCallbacks {
  readonly onPairAction: (
    pair: DuplicateAnalysisResult,
    action: DedupPairAction
  ) => Promise<boolean | DedupPairActionOutcome>;
  readonly onBatchMerge: (pairs: readonly DuplicateAnalysisResult[]) => Promise<boolean>;
  readonly onToggleIncludeDismissed?: (includeDismissed: boolean) => void;
}

export interface DedupComparePanelOptions {
  readonly duplicates: readonly DuplicateAnalysisResult[];
  readonly recordsById: ReadonlyMap<UUIDv7, CanonicalRecord>;
  readonly readOnly: boolean;
  readonly isVaultScoped: boolean;
  readonly includeDismissed: boolean;
  readonly dismissedCount: number;
  readonly prioritiesEnabled?: boolean;
  readonly fieldLabels?: Readonly<Record<string, string>>;
  readonly analyzing?: boolean;
  readonly callbacks: DedupComparePanelCallbacks;
  readonly signal?: AbortSignal;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
}

const GROUPS: readonly { readonly id: DuplicateClassification; readonly titleKey: string }[] = [
  { id: 'exact', titleKey: 'dedup.category_true' },
  { id: 'suspect', titleKey: 'dedup.category_suspect' },
  { id: 'valid_distinct', titleKey: 'dedup.category_false_valid' },
];

const REASON_KEYS: Readonly<Record<string, string>> = {
  same_v1_source_and_content: 'dedup.reason_v1_source',
  cloned_v1_uid: 'dedup.reason_v1_source',
  same_ics_uid: 'dedup.reason_ics_uid',
  same_ics_uid_modified: 'dedup.reason_ics_uid',
};

const ACTION_DEFS: readonly {
  readonly action: DedupPairAction;
  readonly labelKey: string;
  readonly doneKey: string;
  readonly variant: string;
}[] = [
  { action: 'keep_both', labelKey: 'dedup.action_keep_both', doneKey: 'dedup.dismiss_done', variant: 'cami-btn--ghost' },
  { action: 'keep_a', labelKey: 'dedup.action_keep_a', doneKey: 'dedup.keep_done', variant: 'cami-btn--ghost' },
  { action: 'keep_b', labelKey: 'dedup.action_keep_b', doneKey: 'dedup.keep_done', variant: 'cami-btn--ghost' },
  { action: 'merge_a', labelKey: 'dedup.action_merge', doneKey: 'dedup.merge_done', variant: 'cami-btn--primary' },
  { action: 'link', labelKey: 'dedup.action_link', doneKey: 'dedup.link_done', variant: 'cami-btn--ghost' },
];

function isObj(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function coreText(rec: CanonicalRecord, key: 'description' | 'notes'): string {
  const core = rec.facets?.core;
  const raw = core && typeof core === 'object' ? core[key] : undefined;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : '—';
}

function formatCustomValue(raw: unknown): string {
  if (raw === null || raw === undefined) return '—';
  if (typeof raw === 'string') return raw.trim() || '—';
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  if (Array.isArray(raw)) {
    const joined = raw.map((item) => formatCustomValue(item)).filter((s) => s !== '—').join(', ');
    return joined || '—';
  }
  if (isObj(raw)) {
    const scalar = raw.value ?? raw.date ?? raw.local ?? raw.label;
    if (scalar !== undefined) return formatCustomValue(scalar);
    try {
      return JSON.stringify(raw);
    } catch {
      return '—';
    }
  }
  return '—';
}

function fmtLookup(prefix: string, code: string | null, i18nSvc: I18nContract): string {
  if (!code) return '—';
  const key = `${prefix}.${code}`;
  const label = i18nSvc.t(key);
  return label === key ? code : label;
}

function resolveRowLabel(row: DedupCompareFieldRow, i18nSvc: I18nContract): string {
  return row.label ?? i18nSvc.t(row.labelKey);
}

const dash = (v: string | null | undefined): string => (typeof v === 'string' && v.trim() ? v.trim() : '—');

export function buildDuplicatePairKey(recordIdA: UUIDv7, recordIdB: UUIDv7): string {
  return buildPairKey(recordIdA, recordIdB);
}

/** Retourne les champs comparés entre `A` et `B` (générique 58 Templates : `facets.custom` + `priorityCode` conditionnel). */
export function computeRecordComparisonRows(
  a: CanonicalRecord,
  b: CanonicalRecord,
  i18nSvc: I18nContract = defaultI18n,
  options?: ComputeRecordComparisonRowsOptions
): readonly DedupCompareFieldRow[] {
  const showPriority = options?.prioritiesEnabled !== false;
  const rows: DedupCompareFieldRow[] = [
    { key: 'title', labelKey: 'editor.field_title', valueA: dash(a.title), valueB: dash(b.title), isDifferent: dash(a.title) !== dash(b.title) },
    { key: 'startLocal', labelKey: 'editor.field_start_local', valueA: dash(a.startLocal), valueB: dash(b.startLocal), isDifferent: dash(a.startLocal) !== dash(b.startLocal) },
    { key: 'endLocal', labelKey: 'editor.field_end_local', valueA: dash(a.endLocal), valueB: dash(b.endLocal), isDifferent: dash(a.endLocal) !== dash(b.endLocal) },
    { key: 'dueLocal', labelKey: 'editor.field_due_local', valueA: dash(a.dueLocal), valueB: dash(b.dueLocal), isDifferent: dash(a.dueLocal) !== dash(b.dueLocal) },
  ];
  const stA = fmtLookup('status', a.statusCode, i18nSvc);
  const stB = fmtLookup('status', b.statusCode, i18nSvc);
  rows.push({ key: 'statusCode', labelKey: 'editor.field_status', valueA: stA, valueB: stB, isDifferent: stA !== stB });

  if (showPriority) {
    const prA = fmtLookup('priority', a.priorityCode, i18nSvc);
    const prB = fmtLookup('priority', b.priorityCode, i18nSvc);
    rows.push({ key: 'priorityCode', labelKey: 'editor.field_priority', valueA: prA, valueB: prB, isDifferent: prA !== prB });
  }

  const descA = coreText(a, 'description');
  const descB = coreText(b, 'description');
  const notesA = coreText(a, 'notes');
  const notesB = coreText(b, 'notes');
  rows.push({ key: 'description', labelKey: 'editor.field_description', valueA: descA, valueB: descB, isDifferent: descA !== descB });
  rows.push({ key: 'notes', labelKey: 'editor.field_notes', valueA: notesA, valueB: notesB, isDifferent: notesA !== notesB });

  const customA = isObj(a.facets?.custom) ? a.facets.custom : null;
  const customB = isObj(b.facets?.custom) ? b.facets.custom : null;
  const customKeys = Array.from(
    new Set([...(customA ? Object.keys(customA) : []), ...(customB ? Object.keys(customB) : [])])
  ).sort();
  for (const customKey of customKeys) {
    const valA = formatCustomValue(customA?.[customKey]);
    const valB = formatCustomValue(customB?.[customKey]);
    rows.push({
      key: `custom:${customKey}`,
      labelKey: 'dedup.custom_field_label',
      label: options?.fieldLabels?.[customKey] ?? customKey,
      valueA: valA,
      valueB: valB,
      isDifferent: valA !== valB,
    });
  }

  return rows;
}

/** *Vrais* non ignorés pré-cochés ; *Suspects* et *Faux valides* jamais pré-cochés. */
export function isPairDefaultSelected(pair: DuplicateAnalysisResult): boolean {
  return pair.classification === 'exact' && pair.dismissed !== true;
}

function renderColumn(
  doc: Document,
  side: 'A' | 'B',
  title: string,
  rec: CanonicalRecord,
  rows: readonly DedupCompareFieldRow[],
  i18nSvc: I18nContract
): HTMLElement {
  const col = mkEl(doc, 'div', 'cami-dedup-col');
  col.setAttribute('data-dedup-col', side);
  col.appendChild(mkEl(doc, 'h4', 'cami-dedup-col-title', title));
  col.appendChild(mkEl(doc, 'strong', undefined, dash(rec.title)));
  for (const row of rows) {
    if (!row.isDifferent || row.key === 'title') continue;
    const val = side === 'A' ? row.valueA : row.valueB;
    const line = mkEl(doc, 'div', 'cami-dedup-diff-row', `${resolveRowLabel(row, i18nSvc)} : ${val}`);
    line.setAttribute('data-field-key', row.key);
    col.appendChild(line);
  }
  return col;
}

function buildPairCard(
  doc: Document,
  pair: DuplicateAnalysisResult,
  recA: CanonicalRecord,
  recB: CanonicalRecord,
  opts: DedupComparePanelOptions,
  i18nSvc: I18nContract,
  signal: AbortSignal,
  selectedPairs: Map<string, DuplicateAnalysisResult>,
  onSelectionChange: () => void,
  runGuarded: (fn: () => Promise<boolean | DedupPairActionOutcome>, doneKey: string) => void
): HTMLElement {
  const pairKey = buildPairKey(pair.recordIdA, pair.recordIdB);
  const rows = computeRecordComparisonRows(recA, recB, i18nSvc, {
    prioritiesEnabled: opts.prioritiesEnabled,
    fieldLabels: opts.fieldLabels,
  });
  const diffRows = rows.filter((r) => r.isDifferent);
  const identicalRows = rows.filter((r) => !r.isDifferent);

  const card = mkEl(doc, 'article', 'cami-dedup-pair');
  card.setAttribute('data-dedup-pair-key', pairKey);
  card.setAttribute('data-dedup-classification', pair.classification);
  if (pair.dismissed === true) card.setAttribute('data-dedup-dismissed', 'true');

  const header = mkEl(doc, 'div', 'cami-dedup-pair-header');
  if (!opts.readOnly) {
    const label = mkEl(doc, 'label');
    const cb = mkEl(doc, 'input') as HTMLInputElement;
    cb.setAttribute('type', 'checkbox');
    cb.setAttribute('data-dedup-select-pair', pairKey);
    cb.setAttribute('aria-label', i18nSvc.t('dedup.batch_select_pair'));
    cb.checked = isPairDefaultSelected(pair);
    if (cb.checked) selectedPairs.set(pairKey, pair);
    cb.addEventListener('change', () => {
      if (cb.checked) selectedPairs.set(pairKey, pair);
      else selectedPairs.delete(pairKey);
      onSelectionChange();
    }, { signal });
    label.appendChild(cb);
    label.appendChild(doc.createTextNode(` ${i18nSvc.t('dedup.batch_select_pair')}`));
    header.appendChild(label);
  }
  const reason = i18nSvc.t(REASON_KEYS[pair.reason] ?? 'dedup.reason_title_date');
  const meta = mkEl(doc, 'div', 'cami-dedup-pair-meta');
  meta.appendChild(mkEl(doc, 'span', undefined, `${reason} · ${Math.round(pair.similarityScore * 100)} %`));
  header.appendChild(meta);
  card.appendChild(header);

  const grid = mkEl(doc, 'div', 'cami-dedup-grid');
  grid.appendChild(renderColumn(doc, 'A', i18nSvc.t('dedup.col_record_a'), recA, rows, i18nSvc));
  grid.appendChild(renderColumn(doc, 'B', i18nSvc.t('dedup.col_record_b'), recB, rows, i18nSvc));
  card.appendChild(grid);

  if (diffRows.length > 0) {
    const diffBox = mkEl(doc, 'div', 'cami-dedup-diff');
    diffBox.setAttribute('data-dedup-diff-section', 'true');
    diffBox.appendChild(mkEl(doc, 'strong', undefined, i18nSvc.t('dedup.diff_section')));
    for (const row of diffRows) {
      diffBox.appendChild(
        mkEl(doc, 'div', 'cami-dedup-diff-row', `${resolveRowLabel(row, i18nSvc)} : ${row.valueA} ↔ ${row.valueB}`)
      );
    }
    card.appendChild(diffBox);
  }

  if (identicalRows.length > 0) {
    const details = mkEl(doc, 'details', 'cami-dedup-identical');
    details.setAttribute('data-dedup-identical-accordion', 'true');
    details.appendChild(
      mkEl(doc, 'summary', undefined, i18nSvc.t('dedup.identical_section', { count: identicalRows.length }))
    );
    const list = mkEl(doc, 'ul', 'cami-dedup-identical-list');
    for (const row of identicalRows) {
      list.appendChild(mkEl(doc, 'li', undefined, `${resolveRowLabel(row, i18nSvc)} : ${row.valueA}`));
    }
    details.appendChild(list);
    card.appendChild(details);
  }

  if (!opts.readOnly) {
    const actions = mkEl(doc, 'div', 'cami-dedup-actions');
    for (const def of ACTION_DEFS) {
      const btn = mkEl(doc, 'button', `cami-btn ${def.variant}`, i18nSvc.t(def.labelKey)) as HTMLButtonElement;
      btn.setAttribute('type', 'button');
      btn.setAttribute('data-dedup-action', def.action);
      btn.addEventListener('click', () => runGuarded(() => opts.callbacks.onPairAction(pair, def.action), def.doneKey), { signal });
      actions.appendChild(btn);
    }
    card.appendChild(actions);
  }
  return card;
}

/** Monte le panneau comparatif `G.2` et retourne son démontage `0 ms`. */
export function renderDedupComparePanel(
  container: HTMLElement,
  opts: DedupComparePanelOptions
): () => void {
  const doc = resolveDoc(opts.doc ?? container.ownerDocument ?? undefined, 'renderDedupComparePanel');
  const i18nSvc = opts.i18n ?? defaultI18n;
  const localAbort = new AbortController();
  const signal = localAbort.signal;
  const onExternalAbort = (): void => localAbort.abort();

  if (opts.signal) {
    if (opts.signal.aborted) {
      container.replaceChildren();
      return () => {};
    }
    opts.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  container.replaceChildren();
  const root = mkEl(doc, 'section', 'cami-dedup-panel');
  root.setAttribute('data-dedup-panel', 'true');
  root.setAttribute('aria-label', i18nSvc.t('dedup.panel_title'));

  const toolbar = mkEl(doc, 'div', 'cami-dedup-toolbar');

  const toggleLabel = mkEl(doc, 'label');
  const toggleInput = mkEl(doc, 'input') as HTMLInputElement;
  toggleInput.setAttribute('type', 'checkbox');
  toggleInput.setAttribute('role', 'switch');
  toggleInput.setAttribute('data-dedup-include-dismissed', 'true');
  toggleInput.checked = opts.includeDismissed;
  toggleInput.addEventListener('change', () => opts.callbacks.onToggleIncludeDismissed?.(toggleInput.checked), { signal });
  toggleLabel.appendChild(toggleInput);
  toggleLabel.appendChild(doc.createTextNode(` ${i18nSvc.t('dedup.include_dismissed', { count: opts.dismissedCount })}`));
  toolbar.appendChild(toggleLabel);

  const selectedPairs = new Map<string, DuplicateAnalysisResult>();
  let batchBtn: HTMLButtonElement | null = null;
  let inFlight = false;

  const statusLine = mkEl(doc, 'div', 'cami-dedup-notice');
  statusLine.setAttribute('role', 'status');
  statusLine.setAttribute('aria-live', 'polite');
  statusLine.setAttribute('data-dedup-status', 'true');
  statusLine.hidden = true;

  const showStatus = (key: string, state: 'ok' | 'error'): void => {
    statusLine.textContent = i18nSvc.t(key);
    statusLine.setAttribute('data-dedup-status-state', state);
    statusLine.hidden = false;
  };

  const syncBatch = (): void => {
    if (!batchBtn) return;
    batchBtn.textContent = i18nSvc.t('dedup.batch_apply', { count: selectedPairs.size });
    batchBtn.disabled = selectedPairs.size === 0 || inFlight;
    batchBtn.hidden = selectedPairs.size === 0;
  };

  const runGuarded = (fn: () => Promise<boolean | DedupPairActionOutcome>, doneKey: string): void => {
    if (inFlight || signal.aborted) return;
    inFlight = true;
    syncBatch();
    void (async () => {
      try {
        const outcome = await fn();
        const ok = typeof outcome === 'boolean' ? outcome : outcome.ok;
        const msgKey =
          typeof outcome === 'object' && outcome.statusKey
            ? outcome.statusKey
            : ok
              ? doneKey
              : 'dedup.error_action';
        if (!signal.aborted) showStatus(msgKey, ok ? 'ok' : 'error');
      } catch {
        if (!signal.aborted) showStatus('dedup.error_action', 'error');
      } finally {
        inFlight = false;
        if (!signal.aborted) syncBatch();
      }
    })();
  };

  if (!opts.readOnly) {
    batchBtn = mkEl(doc, 'button', 'cami-btn cami-btn--primary', i18nSvc.t('dedup.batch_apply', { count: 0 })) as HTMLButtonElement;
    batchBtn.setAttribute('type', 'button');
    batchBtn.setAttribute('data-dedup-batch-apply', 'true');
    batchBtn.addEventListener('click', () => {
      if (selectedPairs.size === 0) return;
      runGuarded(() => opts.callbacks.onBatchMerge(Array.from(selectedPairs.values())), 'dedup.merge_done');
    }, { signal });
    toolbar.appendChild(batchBtn);
  }
  root.appendChild(toolbar);

  if (opts.isVaultScoped) {
    const notice = mkEl(doc, 'p', 'cami-dedup-notice', i18nSvc.t('dedup.vault_notice'));
    notice.setAttribute('data-dedup-vault-notice', 'true');
    root.appendChild(notice);
  }
  if (opts.readOnly) {
    const notice = mkEl(doc, 'p', 'cami-dedup-notice', i18nSvc.t('dedup.readonly_notice'));
    notice.setAttribute('data-dedup-readonly-notice', 'true');
    root.appendChild(notice);
  }
  root.appendChild(statusLine);

  if (opts.analyzing) {
    const loadingEl = mkEl(doc, 'p', 'cami-dedup-empty', i18nSvc.t('dedup.analyzing'));
    loadingEl.setAttribute('data-dedup-analyzing', 'true');
    root.appendChild(loadingEl);
  } else {
    const visible = opts.duplicates.filter(
      (p) => (p.dismissed !== true || opts.includeDismissed) && opts.recordsById.has(p.recordIdA) && opts.recordsById.has(p.recordIdB)
    );
    if (visible.length === 0) {
      const emptyEl = mkEl(doc, 'p', 'cami-dedup-empty', i18nSvc.t('dedup.empty'));
      emptyEl.setAttribute('data-dedup-empty', 'true');
      root.appendChild(emptyEl);
    } else {
      for (const grp of GROUPS) {
        const groupPairs = visible.filter((p) => p.classification === grp.id);
        if (groupPairs.length === 0) continue;
        const groupEl = mkEl(doc, 'div', 'cami-dedup-group');
        groupEl.setAttribute('data-dedup-group', grp.id);
        groupEl.appendChild(mkEl(doc, 'h4', 'cami-dedup-group-title', i18nSvc.t(grp.titleKey, { count: groupPairs.length })));
        for (const pair of groupPairs) {
          groupEl.appendChild(
            buildPairCard(
              doc,
              pair,
              opts.recordsById.get(pair.recordIdA)!,
              opts.recordsById.get(pair.recordIdB)!,
              opts,
              i18nSvc,
              signal,
              selectedPairs,
              syncBatch,
              runGuarded
            )
          );
        }
        root.appendChild(groupEl);
      }
    }
  }

  syncBatch();
  container.appendChild(root);
  return () => {
    opts.signal?.removeEventListener('abort', onExternalAbort);
    localAbort.abort();
    container.replaceChildren();
  };
}
