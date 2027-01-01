/**
 * @file src/data-engine/recordsRepositoryPurgeHelpers.ts
 * @description Helpers de purge chirurgicale `Option B` (`C3-12`) et d'agrégats SQL
 *   sans plafond `80` (`C3-1`, `Q5`) extraits de `recordsRepository.ts` (`C6-3`) :
 *   - `purgeBriqueFacetZeroTrace` (suppression `records.facets`, `priority_code`,
 *     `derived_field_values`, `links`, `spaces.payload[facetKey]`, `briqueConfigs[facetKey]`,
 *     `customPriorities`/`defaultPriority`, `defaultDurationMinutes` et leurs `field_hlc`) ;
 *   - `querySpaceStatusCounts` (agrégats SQL `GROUP BY status_code` + feuilles actives WBS) ;
 *   - `listSpaceWbsIndex` (index hiérarchique léger complet sans `MAX_PAGE_LIMIT = 80`).
 */

import type { HlcTimestamp, JsonObject, SystemStatusCode, UUIDv7 } from '../contracts/core.ts';
import type {
  CanonicalRecord,
  SpaceStatusCountsSummary,
  SpaceWbsIndexItem,
} from '../contracts/store.ts';
import { assertPurgeableBriqueTarget } from '../compute/moduleKeyUtils.ts';
import { isPlainJsonObject } from './hlcFieldMerger.ts';
import {
  asNumOrNull,
  asStrOrNull,
  extractFtsBodyText,
  rowToCanonicalRecord,
} from './recordMappers.ts';
import type { SqlBindValue, SqlRow, SqlStorageDriver } from './sqlDriver.ts';
import {
  appendSyncOp,
  packBagWithUnknown,
  safeParseJson,
  unpackBagWithUnknown,
  type SyncWriteContext,
} from './syncJournalWriter.ts';

const TRANSVERSAL_ACTOR_KINDS: readonly string[] = ['person_physical', 'person_legal'];
const TRANSVERSAL_RESOURCE_KINDS: readonly string[] = ['shared_resource'];

export interface PurgeBriqueFacetResult {
  readonly carnetId: UUIDv7;
  readonly briqueId: string;
  readonly purgedRecordsCount: number;
  readonly purgedLinksCount: number;
  readonly purgedDerivedCount: number;
}

export interface SpaceScopeQueryParams {
  readonly ownerCarnetId: UUIDv7 | null;
  readonly carnetIds?: readonly UUIDv7[];
  readonly tableId?: UUIDv7 | null;
}

export interface ListSpaceWbsIndexParams extends SpaceScopeQueryParams {
  readonly includeTrashed?: boolean;
  readonly includeArchived?: boolean;
}

function escapeLikePrefix(prefix: string): string {
  return prefix.replace(/[\\%_]/g, '\\$&');
}

function syncRecordFtsLocal(driver: SqlStorageDriver, record: CanonicalRecord): void {
  driver.exec('DELETE FROM derived_fts WHERE record_id = ?;', [record.id]);
  if (record.vaultScope !== null || record.deletedAt !== null) return;
  driver.exec(
    'INSERT INTO derived_fts (record_id, owner_carnet_id, kind, title, body_text) VALUES (?, ?, ?, ?, ?);',
    [record.id, record.ownerCarnetId ?? '', record.kind, record.title, extractFtsBodyText(record.facets)]
  );
}

function logPurgeSyncOp(
  driver: SqlStorageDriver,
  ctx: SyncWriteContext,
  entityTable: 'records' | 'spaces',
  entityId: UUIDv7,
  opKind: 'upsert_fields' | 'purge_brique_facet',
  patch: JsonObject,
  schemaVersion?: number
): void {
  if (ctx.skipSyncJournal) return;
  appendSyncOp(driver, {
    hlc: ctx.hlc,
    deviceId: ctx.deviceId,
    actorUserId: ctx.actorUserId ?? null,
    entityTable,
    entityId,
    opKind,
    patch,
    schemaVersion,
    nowMs: ctx.nowMs,
  });
}

function stripFieldHlcByPrefix(
  fieldHlc: Record<string, HlcTimestamp>,
  exactKey: string
): boolean {
  let removed = false;
  const prefix = `${exactKey}.`;
  for (const key of Object.keys(fieldHlc)) {
    if (key === exactKey || key.startsWith(prefix)) {
      delete fieldHlc[key];
      removed = true;
    }
  }
  return removed;
}

function purgeSpacePayloadResiduals(
  driver: SqlStorageDriver,
  safeCarnetId: UUIDv7,
  briqueId: string,
  facetKey: string,
  ctx: SyncWriteContext
): void {
  const spaceRow = driver.queryOne<SqlRow>(
    "SELECT * FROM spaces WHERE id = ? AND kind = 'carnet' AND deleted_at IS NULL;",
    [safeCarnetId]
  );
  if (!spaceRow) return;

  const { bag: spaceBag, unknownFields: spaceUnknown } = unpackBagWithUnknown(spaceRow.payload_json, false);
  const spaceFieldHlc = safeParseJson<Record<string, HlcTimestamp>>(spaceRow.field_hlc_json, {});
  let spaceChanged = false;

  const removeTopKey = (key: string): void => {
    if (key in spaceBag) {
      delete spaceBag[key];
      spaceChanged = true;
    }
    if (stripFieldHlcByPrefix(spaceFieldHlc, `payload.${key}`)) {
      spaceChanged = true;
    }
  };

  removeTopKey(facetKey);

  if (isPlainJsonObject(spaceBag.briqueConfigs)) {
    const configs = { ...spaceBag.briqueConfigs };
    let configsChanged = false;
    if (facetKey in configs) {
      delete configs[facetKey];
      configsChanged = true;
    }
    if (stripFieldHlcByPrefix(spaceFieldHlc, `payload.briqueConfigs.${facetKey}`)) {
      spaceChanged = true;
    }
    if (configsChanged) {
      if (Object.keys(configs).length === 0) {
        delete spaceBag.briqueConfigs;
        stripFieldHlcByPrefix(spaceFieldHlc, 'payload.briqueConfigs');
      } else {
        spaceBag.briqueConfigs = configs;
      }
      spaceChanged = true;
    }
  } else if (stripFieldHlcByPrefix(spaceFieldHlc, `payload.briqueConfigs.${facetKey}`)) {
    spaceChanged = true;
  }

  if (briqueId === 'priorites') {
    removeTopKey('customPriorities');
    removeTopKey('defaultPriority');
  }
  if (briqueId === 'durees') {
    removeTopKey('defaultDurationMinutes');
  }

  if (spaceChanged) {
    driver.exec(
      'UPDATE spaces SET payload_json = ?, field_hlc_json = ?, hlc_updated = ? WHERE id = ?;',
      [packBagWithUnknown(spaceBag, spaceUnknown), JSON.stringify(spaceFieldHlc), ctx.hlc, safeCarnetId]
    );
  }
}

/** Purge chirurgicale Fail-Closed `Option B` (« Zéro Trace ») d'une brique ou instance (`I.4`, `C3-12`). */
export function purgeBriqueFacetZeroTrace(
  driver: SqlStorageDriver,
  carnetId: UUIDv7,
  briqueIdOrInstanceId: string,
  ctx: SyncWriteContext
): PurgeBriqueFacetResult {
  const safeCarnetId = typeof carnetId === 'string' ? carnetId.trim() : '';
  if (!safeCarnetId) throw new Error('VALIDATION_ERROR: purgeBriqueFacetZeroTrace requiert un carnetId non vide.');
  const check = assertPurgeableBriqueTarget(
    typeof briqueIdOrInstanceId === 'string' ? briqueIdOrInstanceId.trim() : ''
  );
  if (!check.ok) throw new Error(check.reason);

  const { briqueId, instanceId, facetKey } = check;
  const isPrioritesPurge = briqueId === 'priorites';

  return driver.transaction(() => {
    const rows = driver.query<SqlRow>('SELECT * FROM records WHERE owner_carnet_id = ?;', [safeCarnetId]);
    let purgedRecordsCount = 0;

    for (const row of rows) {
      const { bag, unknownFields } = unpackBagWithUnknown(row.facets_json, true);
      const hasFacet = facetKey in bag;
      const hasPriorityCol = isPrioritesPurge && row.priority_code !== null;
      if (!hasFacet && !hasPriorityCol) continue;

      const fieldHlc = safeParseJson<Record<string, HlcTimestamp>>(row.field_hlc_json, {});
      if (hasFacet) {
        delete bag[facetKey];
        stripFieldHlcByPrefix(fieldHlc, `facets.${facetKey}`);
      }
      const nextPriorityCode = hasPriorityCol ? null : row.priority_code;
      if (hasPriorityCol) fieldHlc.priorityCode = ctx.hlc;
      const nextFacetsJson = packBagWithUnknown(bag, unknownFields);
      const nextFieldHlcJson = JSON.stringify(fieldHlc);

      driver.exec(
        'UPDATE records SET facets_json = ?, field_hlc_json = ?, priority_code = ?, hlc_updated = ? WHERE id = ?;',
        [nextFacetsJson, nextFieldHlcJson, nextPriorityCode, ctx.hlc, row.id]
      );
      syncRecordFtsLocal(
        driver,
        rowToCanonicalRecord({
          ...row,
          facets_json: nextFacetsJson,
          field_hlc_json: nextFieldHlcJson,
          priority_code: nextPriorityCode,
          hlc_updated: ctx.hlc,
        })
      );
      if (hasPriorityCol) {
        logPurgeSyncOp(
          driver,
          ctx,
          'records',
          String(row.id),
          'upsert_fields',
          { priorityCode: null },
          Number(row.schema_version ?? 1)
        );
      }
      purgedRecordsCount += 1;
    }

    const escapedTarget = escapeLikePrefix(facetKey);
    const dfvWhere =
      "owner_carnet_id = ? AND (field_key = ? OR field_key LIKE ? ESCAPE '\\' OR field_key LIKE ? ESCAPE '\\' OR field_key LIKE ? ESCAPE '\\')";
    const dfvParams: SqlBindValue[] = [
      safeCarnetId,
      facetKey,
      `${escapedTarget}:%`,
      `${escapedTarget}.%`,
      `facets.${escapedTarget}.%`,
    ];
    const purgedDerivedCount = Number(
      driver.queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM derived_field_values WHERE ${dfvWhere};`,
        dfvParams
      )?.cnt ?? 0
    );
    if (purgedDerivedCount > 0) driver.exec(`DELETE FROM derived_field_values WHERE ${dfvWhere};`, dfvParams);

    let purgedLinksCount = 0;
    if (briqueId === 'acteurs' || briqueId === 'ressources') {
      const targetKinds = briqueId === 'acteurs' ? TRANSVERSAL_ACTOR_KINDS : TRANSVERSAL_RESOURCE_KINDS;
      const scopedLinks = driver.query<{ id: string }>(
        `SELECT l.id FROM links l LEFT JOIN records t ON t.id = l.target_id
         WHERE l.scope_carnet_id = ? AND l.deleted_at IS NULL
           AND (t.kind IN (${targetKinds.map(() => '?').join(', ')}) OR l.relation_type LIKE ? OR l.relation_type = ?);`,
        [
          safeCarnetId,
          ...targetKinds,
          briqueId === 'acteurs' ? 'acteur%' : 'ressource%',
          briqueId === 'acteurs' ? 'actor' : 'resource',
        ]
      );
      for (const link of scopedLinks) {
        driver.exec('UPDATE links SET deleted_at = ?, hlc_updated = ? WHERE id = ?;', [ctx.hlc, ctx.hlc, link.id]);
        purgedLinksCount += 1;
      }
    }

    purgeSpacePayloadResiduals(driver, safeCarnetId, briqueId, facetKey, ctx);

    logPurgeSyncOp(driver, ctx, 'spaces', safeCarnetId, 'purge_brique_facet', {
      carnetId: safeCarnetId,
      briqueId: facetKey,
      ...(instanceId ? { instanceId } : {}),
    });
    return { carnetId: safeCarnetId, briqueId: facetKey, purgedRecordsCount, purgedLinksCount, purgedDerivedCount };
  });
}

function buildSpaceScopeWhere(
  params: SpaceScopeQueryParams,
  tableAlias: string
): { readonly where: string[]; readonly bind: SqlBindValue[] } | null {
  if (params.carnetIds !== undefined && params.carnetIds.length === 0) {
    return null;
  }
  const p = tableAlias ? `${tableAlias}.` : '';
  const where: string[] = [`${p}deleted_at IS NULL`];
  const bind: SqlBindValue[] = [];

  if (params.carnetIds !== undefined) {
    where.push(`${p}owner_carnet_id IN (${params.carnetIds.map(() => '?').join(', ')})`);
    bind.push(...params.carnetIds);
  } else if (params.ownerCarnetId === null) {
    where.push(`${p}owner_carnet_id IS NULL`);
  } else {
    where.push(`${p}owner_carnet_id = ?`);
    bind.push(params.ownerCarnetId);
  }

  if (typeof params.tableId === 'string' && params.tableId.trim().length > 0) {
    const trimmed = params.tableId.trim();
    where.push(`${p}kind = ?`);
    bind.push(trimmed.startsWith('tbl_') ? trimmed : `tbl_${trimmed}`);
  }
  return { where, bind };
}

/**
 * Agrégats SQL exacts par statut d'un espace sans troncature `MAX_PAGE_LIMIT = 80` (`C3-1`, `Q5`) :
 * - `byStatus` : comptage `GROUP BY status_code` des fiches hors corbeille et hors archives ;
 * - `totalActive` : total des fiches hors corbeille et hors archives ;
 * - `activeLeafCount` : feuilles actives globales hors parents WBS, hors terminées/archivables (`Q5`) ;
 * - `trashedCount` & `archivedCount` : comptages dédiés.
 */
export function querySpaceStatusCounts(
  driver: SqlStorageDriver,
  params: SpaceScopeQueryParams
): SpaceStatusCountsSummary {
  const scope = buildSpaceScopeWhere(params, 'r');
  if (!scope) {
    return {
      ownerCarnetId: params.ownerCarnetId,
      totalActive: 0,
      activeLeafCount: 0,
      trashedCount: 0,
      archivedCount: 0,
      byStatus: {},
    };
  }
  const scopeSql = scope.where.join(' AND ');

  const statusRows = driver.query<{ status_code: string; cnt: number }>(
    `SELECT r.status_code, COUNT(*) AS cnt
     FROM records r
     WHERE ${scopeSql} AND r.archived_at_ms IS NULL AND r.trashed_at_ms IS NULL AND r.status_code != 'supprime'
     GROUP BY r.status_code;`,
    scope.bind
  );
  const byStatus: Partial<Record<SystemStatusCode, number>> = {};
  let totalActive = 0;
  for (const row of statusRows) {
    const cnt = Number(row.cnt ?? 0);
    byStatus[row.status_code as SystemStatusCode] = cnt;
    totalActive += cnt;
  }

  const trashedCount = Number(
    driver.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt
       FROM records r
       WHERE ${scopeSql} AND (r.trashed_at_ms IS NOT NULL OR r.status_code = 'supprime');`,
      scope.bind
    )?.cnt ?? 0
  );

  const archivedCount = Number(
    driver.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt
       FROM records r
       WHERE ${scopeSql} AND r.archived_at_ms IS NOT NULL AND r.trashed_at_ms IS NULL AND r.status_code != 'supprime';`,
      scope.bind
    )?.cnt ?? 0
  );

  const childScope = buildSpaceScopeWhere(params, 'c')!;
  const activeLeafCount = Number(
    driver.queryOne<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt
       FROM records r
       WHERE ${scopeSql}
         AND r.archived_at_ms IS NULL
         AND r.trashed_at_ms IS NULL
         AND r.status_code NOT IN ('termine', 'archivable', 'supprime')
         AND NOT EXISTS (
           SELECT 1 FROM records c
           WHERE ${childScope.where.join(' AND ')}
             AND c.parent_id = r.id
             AND c.archived_at_ms IS NULL
             AND c.trashed_at_ms IS NULL
             AND c.status_code != 'supprime'
         );`,
      [...scope.bind, ...childScope.bind]
    )?.cnt ?? 0
  );

  return {
    ownerCarnetId: params.ownerCarnetId,
    totalActive,
    activeLeafCount,
    trashedCount,
    archivedCount,
    byStatus,
  };
}

/**
 * Lecture légère complète de l'index hiérarchique WBS d'un espace sans plafond `80` (`C3-1`).
 * Retourne uniquement les colonnes structurelles nécessaires aux ancêtres WBS, parents candidats
 * et clés de récurrence matérialisées.
 */
export function listSpaceWbsIndex(
  driver: SqlStorageDriver,
  params: ListSpaceWbsIndexParams
): SpaceWbsIndexItem[] {
  const scope = buildSpaceScopeWhere(params, 'r');
  if (!scope) return [];

  const where = [...scope.where];
  if (!params.includeArchived) where.push('r.archived_at_ms IS NULL');
  if (!params.includeTrashed) where.push("(r.trashed_at_ms IS NULL AND r.status_code != 'supprime')");

  const rows = driver.query<SqlRow>(
    `SELECT r.id, r.parent_id, r.title, r.status_code, r.rank_key,
            r.recurrence_origin_key, r.trashed_at_ms, r.archived_at_ms
     FROM records r
     WHERE ${where.join(' AND ')}
     ORDER BY r.rank_key ASC, r.id ASC;`,
    scope.bind
  );

  return rows.map((row) => ({
    id: String(row.id),
    parentId: asStrOrNull(row.parent_id),
    title: String(row.title ?? ''),
    statusCode: String(row.status_code ?? 'active') as SystemStatusCode,
    rankKey: String(row.rank_key ?? 'a0'),
    recurrenceOriginKey: asStrOrNull(row.recurrence_origin_key),
    trashedAtMs: asNumOrNull(row.trashed_at_ms),
    archivedAtMs: asNumOrNull(row.archived_at_ms),
  }));
}
