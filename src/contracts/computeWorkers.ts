/**
 * @file src/contracts/computeWorkers.ts
 * @description Contrats purs (0 octet runtime) du protocole RPC `ComputeWorker`
 *   (calculs lourds, crypto, ZIP, licences, récurrences, formules). Extrait de
 *   `src/contracts/workers.ts` pour respecter le seuil préventif `<= 450` l. (`4A`).
 */

import type { JsonObject, JsonValue, UUIDv7 } from './core.ts';
import type {
  CanonicalRecord,
  DismissedDuplicatePair,
  DuplicateClassification,
  VaultEnvelope,
  ZipExtractedEntry,
  ZipInputEntry,
} from './store.ts';
import type { ProgressEvent } from './commands.ts';
import type { LicensePayload } from './entitlements.ts';
import type { FormulaAstNode, RollupAggregation } from './extensibility.ts';
import type {
  ExpandRecurrencesComputeRequest,
  ExpandRecurrencesComputeResponse,
} from './workerQueries.ts';

/** Résultat unitaire d'analyse de doublons pour une paire de fiches. */
export interface DuplicateAnalysisResult {
  readonly recordIdA: UUIDv7;
  readonly recordIdB: UUIDv7;
  readonly classification: DuplicateClassification;
  readonly similarityScore: number;
  readonly reason: string;
  readonly matchedFields?: readonly string[];
  readonly clonedV1Uid?: boolean;
  readonly dismissed?: boolean;
}

/** Requête RPC émise par le thread principal vers `ComputeWorker`. */
export type ComputeWorkerRequest =
  | {
      readonly requestId: string;
      readonly kind: 'deduplicate_analyze';
      readonly records: readonly CanonicalRecord[];
      readonly carnetId?: UUIDv7 | null;
      readonly dismissedPairs?: readonly DismissedDuplicatePair[];
      readonly includeDismissed?: boolean;
      readonly lockedVaultScopes?: readonly string[];
    }
  | {
      readonly requestId: string;
      readonly kind: 'zip_create';
      readonly entries: readonly ZipInputEntry[];
    }
  | {
      readonly requestId: string;
      readonly kind: 'zip_extract';
      readonly zipBytes: Uint8Array;
    }
  | {
      readonly requestId: string;
      readonly kind: 'vault_encrypt';
      readonly plaintext: string;
      readonly keyId: string;
      readonly rawKey: Uint8Array;
    }
  | {
      readonly requestId: string;
      readonly kind: 'vault_decrypt';
      readonly envelope: VaultEnvelope;
      readonly rawKey: Uint8Array;
    }
  | {
      readonly requestId: string;
      readonly kind: 'license_verify_ed25519';
      readonly rawPayload: string;
      readonly signatureB64: string;
      readonly publicKeyB64: string;
    }
  | {
      readonly requestId: string;
      readonly kind: 'rollup_evaluate';
      readonly targetFieldId: string;
      readonly aggregation: RollupAggregation;
      readonly values: readonly (number | string | null)[];
    }
  | {
      readonly requestId: string;
      readonly kind: 'formula_evaluate';
      readonly ast: FormulaAstNode;
      readonly context: JsonObject;
    }
  | ExpandRecurrencesComputeRequest;

/** Réponse de succès retournée par `ComputeWorker` au thread principal. */
export type ComputeWorkerSuccessResponse =
  | {
      readonly requestId: string;
      readonly kind: 'deduplicate_analyze';
      readonly ok: true;
      readonly duplicates: readonly DuplicateAnalysisResult[];
    }
  | {
      readonly requestId: string;
      readonly kind: 'zip_create';
      readonly ok: true;
      readonly zipBytes: Uint8Array;
    }
  | {
      readonly requestId: string;
      readonly kind: 'zip_extract';
      readonly ok: true;
      readonly entries: readonly ZipExtractedEntry[];
    }
  | {
      readonly requestId: string;
      readonly kind: 'vault_encrypt';
      readonly ok: true;
      readonly envelope: VaultEnvelope;
    }
  | {
      readonly requestId: string;
      readonly kind: 'vault_decrypt';
      readonly ok: true;
      readonly plaintext: string;
    }
  | {
      readonly requestId: string;
      readonly kind: 'license_verify_ed25519';
      readonly ok: true;
      readonly valid: boolean;
      readonly payload?: LicensePayload;
      readonly errorCode?: string;
    }
  | {
      readonly requestId: string;
      readonly kind: 'rollup_evaluate';
      readonly ok: true;
      readonly result: number | string | null;
    }
  | {
      readonly requestId: string;
      readonly kind: 'formula_evaluate';
      readonly ok: true;
      readonly result: JsonValue;
    }
  | ExpandRecurrencesComputeResponse;

/** Réponse d'erreur retournée par `ComputeWorker` au thread principal. */
export interface ComputeWorkerErrorResponse {
  readonly requestId: string;
  readonly ok: false;
  readonly error: string;
  readonly code?: string;
}

/** Réponse RPC corrélée complète émise par `ComputeWorker`. */
export type ComputeWorkerResponse = ComputeWorkerSuccessResponse | ComputeWorkerErrorResponse;

/** Notification asynchrone unidirectionnelle émise par `ComputeWorker` vers `ProgressBus`. */
export interface ComputeWorkerProgressNotification {
  readonly kind: 'progress_event';
  readonly event: ProgressEvent;
}

/** Enveloppe de message descendant reçu depuis `ComputeWorker`. */
export type ComputeWorkerMessage = ComputeWorkerResponse | ComputeWorkerProgressNotification;
