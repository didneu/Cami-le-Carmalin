/**
 * @file src/data-engine/dataWorkerExtendedHandlers.ts
 * @description Gestionnaires RPC étendus de `DataWorker` (`C3-1`, `C3-16`, `C5-3`) :
 *   - `query_space_status_counts` & `list_space_wbs_index` (agrégats SQL & index WBS sans plafond 80) ;
 *   - `form_draft_save` / `form_draft_load` / `form_draft_clear` / `form_draft_purge_vault`
 *     (source unique `formDraftsStore.ts`, isolation RAM stricte pour `isVaultScoped === true`) ;
 *   - `inspect_backup_zip` (aperçu sécurisé sans mutation SQLite).
 *   Compatible `tsconfig.worker.json` (zéro DOM).
 */

import type { ZipCodecContract } from '../contracts/store.ts';
import type {
  DataWorkerFormDraftClearRequest,
  DataWorkerFormDraftClearResponse,
  DataWorkerFormDraftLoadRequest,
  DataWorkerFormDraftLoadResponse,
  DataWorkerFormDraftPurgeVaultRequest,
  DataWorkerFormDraftPurgeVaultResponse,
  DataWorkerFormDraftSaveRequest,
  DataWorkerFormDraftSaveResponse,
  DataWorkerInspectBackupZipRequest,
  DataWorkerInspectBackupZipResponse,
  DataWorkerListSpaceWbsIndexRequest,
  DataWorkerListSpaceWbsIndexResponse,
  DataWorkerQuerySpaceStatusCountsRequest,
  DataWorkerQuerySpaceStatusCountsResponse,
} from '../contracts/workers.ts';
import { inspectBackupZip } from './backupZipImporter.ts';
import {
  clearFormDraft,
  loadFormDraft,
  purgeVaultDrafts,
  saveFormDraft,
} from './formDraftsStore.ts';
import {
  listSpaceWbsIndex,
  querySpaceStatusCounts,
} from './recordsRepositoryPurgeHelpers.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';

export type ExtendedDataWorkerRpcRequest =
  | DataWorkerInspectBackupZipRequest
  | DataWorkerQuerySpaceStatusCountsRequest
  | DataWorkerListSpaceWbsIndexRequest
  | DataWorkerFormDraftSaveRequest
  | DataWorkerFormDraftLoadRequest
  | DataWorkerFormDraftClearRequest
  | DataWorkerFormDraftPurgeVaultRequest;

export type ExtendedDataWorkerRpcSuccessResponse =
  | DataWorkerInspectBackupZipResponse
  | DataWorkerQuerySpaceStatusCountsResponse
  | DataWorkerListSpaceWbsIndexResponse
  | DataWorkerFormDraftSaveResponse
  | DataWorkerFormDraftLoadResponse
  | DataWorkerFormDraftClearResponse
  | DataWorkerFormDraftPurgeVaultResponse;

export interface ExtendedDataWorkerRpcDeps {
  requireDriver(): SqlStorageDriver;
  requireZipCodec(): ZipCodecContract;
  now(): number;
}

/** Route les 7 commandes RPC étendues (`C3-1`, `C3-16`, `C5-3`) depuis `dataWorkerHandlers.ts`. */
export async function dispatchExtendedDataWorkerRequest(
  request: ExtendedDataWorkerRpcRequest,
  deps: ExtendedDataWorkerRpcDeps
): Promise<ExtendedDataWorkerRpcSuccessResponse> {
  switch (request.kind) {
    case 'inspect_backup_zip': {
      const inspected = await inspectBackupZip(request.zipBytes, deps.requireZipCodec());
      return {
        requestId: request.requestId,
        kind: 'inspect_backup_zip',
        ok: true,
        report: {
          valid: true,
          formatVersion: inspected.manifest.format_version,
          appVersion: inspected.manifest.app_version,
          dbSchemaVersion: inspected.manifest.db_schema_version,
          createdAtIso: inspected.manifest.created_at_iso,
          sha256Data: inspected.manifest.sha256_data,
          counts: inspected.counts,
          hasHumanCsv: inspected.hasHumanCsv,
          hasDictionaryCsv: inspected.hasDictionaryCsv,
          hasDevicePreferences: inspected.hasDevicePreferences,
          mediaBinariesCount: inspected.mediaBinariesCount,
        },
      };
    }
    case 'query_space_status_counts': {
      const counts = querySpaceStatusCounts(deps.requireDriver(), {
        ownerCarnetId: request.ownerCarnetId,
        carnetIds: request.carnetIds,
        tableId: request.tableId,
      });
      return {
        requestId: request.requestId,
        kind: 'query_space_status_counts',
        ok: true,
        counts,
      };
    }
    case 'list_space_wbs_index': {
      const items = listSpaceWbsIndex(deps.requireDriver(), {
        ownerCarnetId: request.ownerCarnetId,
        carnetIds: request.carnetIds,
        tableId: request.tableId,
        includeTrashed: request.includeTrashed,
        includeArchived: request.includeArchived,
      });
      return {
        requestId: request.requestId,
        kind: 'list_space_wbs_index',
        ok: true,
        items,
      };
    }
    case 'form_draft_save': {
      const driver = request.isVaultScoped ? null : deps.requireDriver();
      const draft = saveFormDraft(
        driver,
        {
          formType: request.formType,
          carnetId: request.carnetId,
          recordId: request.recordId,
          isVaultScoped: request.isVaultScoped,
          payload: request.payload,
        },
        deps.now()
      );
      return {
        requestId: request.requestId,
        kind: 'form_draft_save',
        ok: true,
        draft,
      };
    }
    case 'form_draft_load': {
      const driver = request.isVaultScoped === true ? null : deps.requireDriver();
      const draft = loadFormDraft(
        driver,
        {
          formType: request.formType,
          carnetId: request.carnetId,
          recordId: request.recordId,
          isVaultScoped: request.isVaultScoped,
        },
        deps.now()
      );
      return {
        requestId: request.requestId,
        kind: 'form_draft_load',
        ok: true,
        draft,
      };
    }
    case 'form_draft_clear': {
      const driver = request.isVaultScoped === true ? null : deps.requireDriver();
      const cleared = clearFormDraft(driver, {
        formType: request.formType,
        carnetId: request.carnetId,
        recordId: request.recordId,
        isVaultScoped: request.isVaultScoped,
      });
      return {
        requestId: request.requestId,
        kind: 'form_draft_clear',
        ok: true,
        cleared,
      };
    }
    case 'form_draft_purge_vault': {
      const purgedCount = purgeVaultDrafts(request.carnetId);
      return {
        requestId: request.requestId,
        kind: 'form_draft_purge_vault',
        ok: true,
        purgedCount,
      };
    }
  }
}
