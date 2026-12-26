/**
 * @file src/compute/deduplicationEngine.ts
 * @description Moteur pur `O(N)` de dédoublonnage à 3 catégories (`exact`, `valid_distinct`, `suspect`) :
 *   - blocage linéaire `O(N)` par clés normalisées (titre, dates, `facets.core.v1SourceId`, `icsUid`),
 *     buckets exacts prioritaires + buckets flous bornés (`B1`) sans `O(N²)` ;
 *   - filtre `deletedAt !== null`, exclusion `dismissedPairs` (`includeDismissed: true` -> `dismissed: true`),
 *     isolement Fail-Closed `vaultScope`, `onProgress` et `AbortSignal` (0 DOM).
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { CanonicalRecord, DismissedDuplicatePair, DuplicateClassification } from '../contracts/store.ts';
import type { DuplicateAnalysisResult } from '../contracts/computeWorkers.ts';

export const DEDUPLICATION_ABORTED_CODE = 'DEDUPLICATION_ABORTED';
export const MAX_DEDUP_BUCKET_SIZE = 32;
export const MAX_DEDUP_RESULTS = 2_000;

const NEARBY_DATE_MAX_DAYS = 6;
const SAME_DATE_TITLE_THRESHOLD = 0.55;
const NO_DATE_TITLE_THRESHOLD = 0.82;
const CATEGORY_RANK: Record<DuplicateClassification, number> = { exact: 0, suspect: 1, valid_distinct: 2 };

export interface DeduplicationProgress {
  readonly processed: number;
  readonly total: number;
  readonly percent: number;
}

export interface DeduplicationAnalyzeInput {
  readonly records: readonly CanonicalRecord[];
  readonly carnetId?: UUIDv7 | null;
  readonly dismissedPairs?: readonly DismissedDuplicatePair[];
  readonly includeDismissed?: boolean;
  readonly lockedVaultScopes?: readonly string[];
  readonly onProgress?: (progress: DeduplicationProgress) => void;
  readonly signal?: AbortSignal;
}

export class DeduplicationAbortedError extends Error {
  readonly code = DEDUPLICATION_ABORTED_CODE;

  constructor(message = 'Analyse de dédoublonnage annulée par AbortSignal.') {
    super(message);
    this.name = 'DeduplicationAbortedError';
  }
}

interface Candidate {
  readonly record: CanonicalRecord;
  readonly normTitle: string;
  readonly tokens: readonly string[];
  readonly primaryDate: string;
  readonly primaryDayNum: number | null;
  readonly startDt: string;
  readonly endDt: string;
  readonly dueDt: string;
  readonly detailNorm: string;
  readonly v1SourceId: string;
  readonly icsUid: string;
  readonly hasRecurrence: boolean;
}

function checkAbort(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new DeduplicationAbortedError();
}

function normalizeText(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function extractIsoDateTime(value: string | null | undefined): string {
  if (typeof value !== 'string' || value.length < 10) return '';
  const datePart = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return '';
  if (value.length >= 16 && (value[10] === 'T' || value[10] === ' ')) {
    const timePart = value.slice(11, 16);
    if (/^\d{2}:\d{2}$/.test(timePart)) return `${datePart}T${timePart}`;
  }
  return datePart;
}

function readCoreString(record: CanonicalRecord, key: string): string {
  const core = record.facets?.core;
  const raw = core && typeof core === 'object' ? core[key] : undefined;
  return typeof raw === 'string' ? raw.trim() : '';
}

function pairKeyOf(idA: UUIDv7, idB: UUIDv7): string {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

function computeTextSimilarity(a: Candidate, b: Candidate): number {
  if (!a.normTitle || !b.normTitle) return 0;
  if (a.normTitle === b.normTitle) return 1;
  let tokenScore = 0;
  if (a.tokens.length > 0 && b.tokens.length > 0) {
    const setB = new Set(b.tokens);
    let common = 0;
    for (const token of a.tokens) if (setB.has(token)) common += 1;
    const jaccard = common / (a.tokens.length + b.tokens.length - common);
    const overlap = common >= 2 ? common / Math.min(a.tokens.length, b.tokens.length) : jaccard;
    tokenScore = Math.max(jaccard, overlap * 0.9);
  }
  let dice = 0;
  const aLen = Math.min(a.normTitle.length, 160);
  const bLen = Math.min(b.normTitle.length, 160);
  if (aLen >= 2 && bLen >= 2) {
    const counts = new Map<string, number>();
    for (let i = 0; i < aLen - 1; i += 1) {
      const bg = a.normTitle.slice(i, i + 2);
      counts.set(bg, (counts.get(bg) ?? 0) + 1);
    }
    let overlap = 0;
    for (let i = 0; i < bLen - 1; i += 1) {
      const bg = b.normTitle.slice(i, i + 2);
      const cur = counts.get(bg) ?? 0;
      if (cur > 0) {
        counts.set(bg, cur - 1);
        overlap += 1;
      }
    }
    dice = (2 * overlap) / (aLen + bLen - 2);
  }
  return Math.max(tokenScore, dice * 0.95);
}

function buildCandidate(record: CanonicalRecord): Candidate {
  const normTitle = normalizeText(record.title);
  const tokens = Array.from(new Set(normTitle ? normTitle.split(' ').filter((p) => p.length >= 2) : []));
  const startDt = extractIsoDateTime(record.startLocal);
  const endDt = extractIsoDateTime(record.endLocal);
  const dueDt = extractIsoDateTime(record.dueLocal);
  const primaryDate = (startDt || dueDt || endDt).slice(0, 10);
  const y = Number(primaryDate.slice(0, 4));
  const m = Number(primaryDate.slice(5, 7));
  const d = Number(primaryDate.slice(8, 10));
  const primaryDayNum = primaryDate.length === 10 ? Math.floor(Date.UTC(y, m - 1, d) / 86_400_000) : null;
  const recFacet = record.facets?.recurrences;
  const desc = readCoreString(record, 'description');
  const notes = readCoreString(record, 'notes');
  return {
    record,
    normTitle,
    tokens,
    primaryDate,
    primaryDayNum,
    startDt,
    endDt,
    dueDt,
    detailNorm: normalizeText(notes ? `${desc} ${notes}` : desc),
    v1SourceId: readCoreString(record, 'v1SourceId'),
    icsUid: readCoreString(record, 'icsUid'),
    hasRecurrence: Boolean(
      record.recurrenceOriginKey || (recFacet && typeof recFacet === 'object' && recFacet.rule != null)
    ),
  };
}

function addCandidateToBuckets(
  c: Candidate,
  exactBuckets: Map<string, Candidate[]>,
  fuzzyBuckets: Map<string, Candidate[]>
): void {
  const prefix = `${c.record.vaultScope === null ? 'clear' : `vault:${c.record.vaultScope}`}|${c.record.kind}|`;
  const push = (map: Map<string, Candidate[]>, key: string): void => {
    const list = map.get(key);
    if (list) list.push(c);
    else map.set(key, [c]);
  };
  if (c.v1SourceId) push(exactBuckets, `${prefix}V1:${c.v1SourceId}`);
  if (c.icsUid) push(exactBuckets, `${prefix}ICS:${c.icsUid}`);
  if (c.normTitle) push(exactBuckets, `${prefix}T:${c.normTitle}`);
  if (c.primaryDate && c.normTitle.length >= 3) {
    push(fuzzyBuckets, `${prefix}DP:${c.primaryDate}|${c.normTitle.slice(0, 5)}`);
  }
  const longTokens = c.tokens.filter((t) => t.length >= 3).sort((x, y) => y.length - x.length || x.localeCompare(y));
  if (c.primaryDate) {
    for (let i = 0; i < Math.min(2, longTokens.length); i += 1) {
      push(fuzzyBuckets, `${prefix}DT:${c.primaryDate}|${longTokens[i].slice(0, 5)}`);
    }
  }
  const strongTokens = longTokens.filter((t) => t.length >= 4);
  if (strongTokens.length >= 2) {
    const pair = [strongTokens[0].slice(0, 5), strongTokens[1].slice(0, 5)].sort();
    push(fuzzyBuckets, `${prefix}SK:${pair[0]}_${pair[1]}`);
  }
}

function isDistinctRecurrence(a: Candidate, b: Candidate): boolean {
  const keyA = a.record.recurrenceOriginKey;
  const keyB = b.record.recurrenceOriginKey;
  if (keyA && keyB && keyA !== keyB) return true;
  if (keyA?.startsWith(`${b.record.id}:`) || keyB?.startsWith(`${a.record.id}:`)) return true;
  return Boolean((a.hasRecurrence || b.hasRecurrence) && a.primaryDate && b.primaryDate && a.primaryDate !== b.primaryDate);
}

function classifyPair(a: Candidate, b: Candidate, dismissed: boolean): DuplicateAnalysisResult | null {
  if (a.record.id === b.record.id || a.record.vaultScope !== b.record.vaultScope || a.record.kind !== b.record.kind) {
    return null;
  }
  const [first, second] = a.record.id < b.record.id ? [a, b] : [b, a];
  const sameV1 = Boolean(first.v1SourceId && first.v1SourceId === second.v1SourceId);
  const sameIcs = Boolean(first.icsUid && first.icsUid === second.icsUid);
  const sameTitle = Boolean(first.normTitle && first.normTitle === second.normTitle);
  const titleSim = sameTitle ? 1 : computeTextSimilarity(first, second);
  const sameTemporal = first.startDt === second.startDt && first.endDt === second.endDt && first.dueDt === second.dueDt;
  const hasAnyDate = Boolean(first.primaryDate || second.primaryDate);
  const samePrimaryDate = Boolean(first.primaryDate && first.primaryDate === second.primaryDate);
  const dayGap =
    first.primaryDayNum !== null && second.primaryDayNum !== null ? Math.abs(first.primaryDayNum - second.primaryDayNum) : null;
  const detailsConflict = Boolean(first.detailNorm && second.detailNorm && first.detailNorm !== second.detailNorm);

  const matchedFields: string[] = [];
  if (sameV1) matchedFields.push('v1SourceId');
  if (sameIcs) matchedFields.push('icsUid');
  if (sameTitle || titleSim >= SAME_DATE_TITLE_THRESHOLD) matchedFields.push('title');
  if (first.startDt && first.startDt === second.startDt) matchedFields.push('startLocal');
  if (first.endDt && first.endDt === second.endDt) matchedFields.push('endLocal');
  if (first.dueDt && first.dueDt === second.dueDt) matchedFields.push('dueLocal');
  if (first.detailNorm && first.detailNorm === second.detailNorm) matchedFields.push('description');

  const build = (
    classification: DuplicateClassification,
    score: number,
    reason: string,
    clonedV1Uid = false
  ): DuplicateAnalysisResult => ({
    recordIdA: first.record.id,
    recordIdB: second.record.id,
    classification,
    similarityScore: Math.round(Math.max(0, Math.min(1, score)) * 100) / 100,
    reason,
    matchedFields,
    ...(clonedV1Uid ? { clonedV1Uid: true } : {}),
    ...(dismissed ? { dismissed: true } : {}),
  });

  if (sameV1) {
    return (sameTitle || titleSim >= 0.85) && sameTemporal && !detailsConflict
      ? build('exact', 1, 'same_v1_source_and_content')
      : build('valid_distinct', Math.max(0.5, titleSim), 'cloned_v1_uid', true);
  }
  if (sameIcs) {
    return (sameTitle || titleSim >= 0.85) && sameTemporal && !detailsConflict
      ? build('exact', 1, 'same_ics_uid')
      : build('suspect', Math.max(0.75, titleSim), 'same_ics_uid_modified');
  }
  if (isDistinctRecurrence(first, second) && (sameTitle || titleSim >= 0.85)) {
    return build('valid_distinct', titleSim, 'distinct_recurrence_occurrences');
  }
  if (sameTitle) {
    if (sameTemporal) {
      return detailsConflict
        ? build('suspect', 0.85, 'same_title_different_details')
        : build('exact', hasAnyDate ? 1 : 0.96, 'identical_title_and_dates');
    }
    if (samePrimaryDate) return build('suspect', 0.86, 'same_title_different_time');
    if (dayGap !== null && dayGap > 0) {
      return dayGap > NEARBY_DATE_MAX_DAYS
        ? build('valid_distinct', 0.72, 'distinct_occurrence_dates')
        : build('suspect', 0.8, 'same_title_nearby_dates');
    }
    return build('suspect', 0.82, 'same_title_partial_dates');
  }
  if (samePrimaryDate && titleSim >= SAME_DATE_TITLE_THRESHOLD) {
    return build('suspect', 0.2 + titleSim * 0.75, 'similar_title_same_date');
  }
  return !hasAnyDate && titleSim >= NO_DATE_TITLE_THRESHOLD
    ? build('suspect', titleSim * 0.95, 'similar_title')
    : null;
}

/**
 * Analyse un lot de fiches en complexité linéaire `O(N)` via blocage par clés normalisées
 * et classe les paires détectées dans les 3 catégories canoniques.
 */
export function analyzeDuplicates(input: DeduplicationAnalyzeInput): DuplicateAnalysisResult[] {
  checkAbort(input.signal);
  const rawRecords = Array.isArray(input.records) ? input.records : [];
  const lockedScopes = new Set(input.lockedVaultScopes ?? []);
  const targetCarnetId = input.carnetId ?? null;
  const includeDismissed = input.includeDismissed === true;
  const dismissedSet = new Set<string>();
  for (const pair of input.dismissedPairs ?? []) {
    if (pair.recordIdA && pair.recordIdB) dismissedSet.add(pairKeyOf(pair.recordIdA, pair.recordIdB));
  }

  const candidates: Candidate[] = [];
  for (let i = 0; i < rawRecords.length; i += 1) {
    if ((i & 63) === 0) checkAbort(input.signal);
    const rec = rawRecords[i];
    if (!rec || rec.deletedAt !== null || rec.encryptedPayload !== null) continue;
    if (rec.vaultScope !== null && lockedScopes.has(rec.vaultScope)) continue;
    if (targetCarnetId !== null && rec.ownerCarnetId !== targetCarnetId) continue;
    candidates.push(buildCandidate(rec));
  }
  if (candidates.length < 2) {
    input.onProgress?.({ processed: candidates.length, total: candidates.length, percent: 100 });
    return [];
  }
  input.onProgress?.({ processed: 0, total: candidates.length, percent: 0 });

  const exactBuckets = new Map<string, Candidate[]>();
  const fuzzyBuckets = new Map<string, Candidate[]>();
  for (let i = 0; i < candidates.length; i += 1) {
    if ((i & 63) === 0) checkAbort(input.signal);
    addCandidateToBuckets(candidates[i], exactBuckets, fuzzyBuckets);
  }

  const bucketList = [...exactBuckets.values(), ...fuzzyBuckets.values()];
  const results: DuplicateAnalysisResult[] = [];
  const seenPairs = new Set<string>();
  const progressStep = Math.max(1, Math.floor(bucketList.length / 10));
  const inspectPair = (a: Candidate, b: Candidate): void => {
    if (results.length >= MAX_DEDUP_RESULTS) return;
    const key = pairKeyOf(a.record.id, b.record.id);
    if (seenPairs.has(key)) return;
    seenPairs.add(key);
    const isDismissed = dismissedSet.has(key);
    if (isDismissed && !includeDismissed) return;
    const match = classifyPair(a, b, isDismissed);
    if (match) results.push(match);
  };

  for (let bIdx = 0; bIdx < bucketList.length; bIdx += 1) {
    if ((bIdx & 31) === 0) checkAbort(input.signal);
    const bucket = bucketList[bIdx];
    if (bucket.length >= 2) {
      const limit = Math.min(bucket.length, MAX_DEDUP_BUCKET_SIZE);
      for (let i = 0; i < limit; i += 1) {
        for (let j = i + 1; j < limit; j += 1) inspectPair(bucket[i], bucket[j]);
      }
      for (let k = limit; k < bucket.length; k += 1) {
        if ((k & 63) === 0) checkAbort(input.signal);
        inspectPair(bucket[0], bucket[k]);
      }
    }
    if ((bIdx + 1) % progressStep === 0 || bIdx + 1 === bucketList.length) {
      const ratio = (bIdx + 1) / bucketList.length;
      const processed = Math.min(candidates.length, Math.round(ratio * candidates.length));
      input.onProgress?.({ processed, total: candidates.length, percent: Math.min(99, Math.round(ratio * 100)) });
    }
    if (results.length >= MAX_DEDUP_RESULTS) break;
  }

  results.sort((a, b) => {
    const rankDiff = CATEGORY_RANK[a.classification] - CATEGORY_RANK[b.classification];
    if (rankDiff !== 0) return rankDiff;
    if (b.similarityScore !== a.similarityScore) return b.similarityScore - a.similarityScore;
    return a.recordIdA !== b.recordIdA ? a.recordIdA.localeCompare(b.recordIdA) : a.recordIdB.localeCompare(b.recordIdB);
  });
  input.onProgress?.({ processed: candidates.length, total: candidates.length, percent: 100 });
  return results;
}
