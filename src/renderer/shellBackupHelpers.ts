/**
 * @file src/renderer/shellBackupHelpers.ts
 * @description Sauvegarde/restauration `.zip` (SAF `readSafCompatibleBytes`, aperçu
 *   `inspect_backup_zip`, périmètre mono-Carnet, `includeNotes`, garde `A4` `C5-3`),
 *   confirmation pré-migration OPFS et téléchargement Blob URL différé.
 */

import type { UUIDv7 } from '../contracts/core.ts';
import type { BackupZipInspectionSummary } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { readSafCompatibleBytes } from '../data-engine/safLocalHelpers.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { openConfirmDialog } from '../ui-kit/confirmDialog.ts';
import { createField, type FieldController } from '../ui-kit/field.ts';
import { createModal, type ModalController } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';

export const BACKUP_BLOB_REVOKE_DELAY_MS = 1_000;

export interface BackupUrlApiLike {
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
}

export interface PendingBlobCleanupRegistry {
  add(cleanup: () => void): () => void;
  dispose(): void;
}

/** Registre de révocation différée `Blob URL`, purgé proprement dans `dispose()`. */
export function createPendingBlobCleanups(): PendingBlobCleanupRegistry {
  const cleanups = new Set<() => void>();
  return {
    add: (cleanup) => {
      cleanups.add(cleanup);
      return () => {
        cleanups.delete(cleanup);
      };
    },
    dispose(): void {
      for (const fn of Array.from(cleanups)) {
        fn();
      }
      cleanups.clear();
    },
  };
}

/** Télécharge un `Blob` via `<a>` et diffère `URL.revokeObjectURL` de `1 000 ms` (P2.4). */
export function triggerDeferredBlobDownload(
  doc: Document,
  urlApi: BackupUrlApiLike,
  blob: Blob,
  filename: string,
  pendingCleanups: PendingBlobCleanupRegistry,
  delayMs = BACKUP_BLOB_REVOKE_DELAY_MS
): string {
  const url = urlApi.createObjectURL(blob);
  if (doc.body) {
    const anchor = doc.createElement('a') as HTMLAnchorElement;
    anchor.href = url;
    anchor.download = filename;
    anchor.setAttribute('href', url);
    anchor.setAttribute('download', filename);
    doc.body.appendChild(anchor);
    try {
      if (typeof anchor.click === 'function') {
        anchor.click();
      }
    } finally {
      anchor.remove();
    }
  }
  let revoked = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let unregister: () => void = () => {};
  const revokeNow = (): void => {
    if (revoked) {
      return;
    }
    revoked = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    unregister();
    try {
      urlApi.revokeObjectURL(url);
    } catch {
      /* best-effort */
    }
  };
  unregister = pendingCleanups.add(revokeNow);
  timer = setTimeout(revokeNow, delayMs);
  (timer as { unref?: () => void }).unref?.();
  return url;
}

export interface ConfirmRestoreOpfsOptions {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18n: I18nContract;
  readonly restorePreMigrationBackup: () => Promise<unknown>;
  readonly onAfterRestore: () => void | Promise<void>;
  readonly pushInfo: (titleKey: string) => void;
  readonly pushCriticalError: (titleKey: string, dedupeKey: string) => void;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

/** Double confirmation destructrice avant restauration de la copie OPFS pré-migration (P1.5). */
export async function confirmAndRestoreOpfsBackup(options: ConfirmRestoreOpfsOptions): Promise<boolean> {
  const { doc, stack, i18n: i18nSvc } = options;
  const confirmed = await openConfirmDialog({
    title: i18nSvc.t('workspace.opfs_restore_confirm_title'),
    message: i18nSvc.t('workspace.opfs_restore_confirm_msg'),
    destructive: true,
    doubleConfirm: true,
    step2Message: i18nSvc.t('workspace.opfs_restore_confirm_step2'),
    doc,
    stack,
  });
  if (!confirmed) {
    return false;
  }
  try {
    const restored = await options.restorePreMigrationBackup();
    if (restored === false || (isRecord(restored) && restored.restored === false)) {
      options.pushCriticalError('notify.validation_error_why', 'opfs-restore');
      return false;
    }
    options.pushInfo('progress.backup_import_done');
    await options.onAfterRestore();
    return true;
  } catch {
    options.pushCriticalError('notify.validation_error_why', 'opfs-restore');
    return false;
  }
}

export interface BackupExportRequestParams {
  readonly carnetIds?: readonly UUIDv7[];
  readonly includeNotes?: boolean;
}

export interface OpenBackupZipModalOptions {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18n: I18nContract;
  readonly activeCarnetId?: UUIDv7 | null;
  readonly onExportZip: (params?: BackupExportRequestParams) => Promise<unknown>;
  readonly onInspectZip?: (zipBytes: Uint8Array) => Promise<BackupZipInspectionSummary>;
  readonly onImportZip: (
    zipBytes: Uint8Array,
    mode: 'smart_merge' | 'full_replace',
    restoreDeletedItems: boolean
  ) => Promise<unknown>;
  readonly pushInfo: (titleKey: string) => void;
  readonly pushCriticalError: (titleKey: string, dedupeKey: string) => void;
  readonly onModalClosed?: (modal: ModalController) => void;
}

function renderBackupPreviewPanel(
  previewEl: HTMLElement,
  report: BackupZipInspectionSummary,
  doc: Document,
  i18nSvc: I18nContract
): void {
  previewEl.replaceChildren();
  const titleEl = doc.createElement('p');
  titleEl.className = 'cami-backup-preview-title';
  titleEl.textContent = i18nSvc.t('workspace.backup_preview_title');
  previewEl.appendChild(titleEl);

  const summaryEl = doc.createElement('p');
  summaryEl.className = 'cami-backup-preview-meta';
  summaryEl.textContent = i18nSvc.t('workspace.backup_preview_summary', {
    carnets: report.counts.carnets,
    activeRecords: report.counts.activeRecords,
    trashedRecords: report.counts.trashedRecords,
    deletedRecords: report.counts.deletedRecords,
    mediaBlobs: report.counts.mediaBlobs,
  });
  previewEl.appendChild(summaryEl);

  const metaEl = doc.createElement('p');
  metaEl.className = 'cami-backup-preview-meta';
  metaEl.textContent = i18nSvc.t('workspace.backup_preview_meta', {
    formatVersion: report.formatVersion,
    appVersion: report.appVersion,
    createdAt: report.createdAtIso.slice(0, 16).replace('T', ' '),
  });
  previewEl.appendChild(metaEl);

  if (report.counts.vaultCarnets > 0 || report.counts.vaultRecords > 0) {
    const vaultEl = doc.createElement('p');
    vaultEl.className = 'cami-backup-preview-vault';
    vaultEl.textContent = i18nSvc.t('workspace.backup_preview_vault_note', {
      vaultCarnets: report.counts.vaultCarnets,
      vaultRecords: report.counts.vaultRecords,
    });
    previewEl.appendChild(vaultEl);
  }
  previewEl.removeAttribute('hidden');
}

/** Modale Sauvegarde/Restauration `.zip` SAF-compatible avec aperçu pré-restauration et gardes `A4` (`C5-3`). */
export function openBackupZipModal(options: OpenBackupZipModalOptions): ModalController {
  const { doc, stack, i18n: i18nSvc } = options;
  const content = doc.createElement('div') as HTMLDivElement;
  content.className = 'cami-modal-form cami-workspace-backup-modal';

  const desc = doc.createElement('p');
  desc.textContent = i18nSvc.t('workspace.backup_export_desc');
  content.appendChild(desc);

  const btns: ButtonController[] = [];
  const fields: FieldController[] = [];
  let inFlight = false;
  let inspectSeq = 0;
  let inspectedFile: File | null = null;
  let inspectedBytes: Uint8Array | null = null;

  const errorBanner = doc.createElement('p');
  errorBanner.className = 'cami-backup-error';
  errorBanner.setAttribute('role', 'alert');
  errorBanner.setAttribute('data-backup-error', 'true');
  errorBanner.setAttribute('hidden', '');

  const setInlineError = (message: string | null): void => {
    if (!message) {
      errorBanner.textContent = '';
      errorBanner.setAttribute('hidden', '');
      return;
    }
    errorBanner.textContent = message;
    errorBanner.removeAttribute('hidden');
  };

  const scopeOptions = [
    { value: 'all', label: i18nSvc.t('workspace.backup_export_scope_all') },
    ...(options.activeCarnetId
      ? [{ value: 'active', label: i18nSvc.t('workspace.backup_export_scope_active') }]
      : []),
  ];
  const scopeField = createField({
    name: 'backup_export_scope',
    label: i18nSvc.t('workspace.backup_export_scope_label'),
    control: 'select',
    value: 'all',
    options: scopeOptions,
    doc,
  });
  scopeField.control.setAttribute('data-backup-export-scope', 'true');
  scopeField.mount(content);
  fields.push(scopeField);

  const includeNotesField = createField({
    name: 'backup_export_include_notes',
    label: i18nSvc.t('workspace.backup_export_include_notes'),
    control: 'checkbox',
    value: false,
    doc,
  });
  includeNotesField.control.setAttribute('data-backup-include-notes', 'true');
  includeNotesField.mount(content);
  fields.push(includeNotesField);

  const expBtn = createButton({
    label: i18nSvc.t('modal2.diagnostic_export_zip'),
    variant: 'primary',
    doc,
    onClick: () => {
      if (inFlight) {
        return;
      }
      void (async () => {
        inFlight = true;
        setInlineError(null);
        expBtn.setLoading(true);
        try {
          const exportParams: BackupExportRequestParams = {
            ...(scopeField.getValue() === 'active' && options.activeCarnetId
              ? { carnetIds: [options.activeCarnetId] }
              : {}),
            includeNotes: Boolean(includeNotesField.getValue()),
          };
          await options.onExportZip(exportParams);
        } catch {
          setInlineError(i18nSvc.t('workspace.backup_export_error_inline'));
          options.pushCriticalError('rescue.export_error', 'backup-export');
        } finally {
          inFlight = false;
          expBtn.setLoading(false);
        }
      })();
    },
  });
  expBtn.element.setAttribute('data-action', 'backup-export-zip');
  expBtn.mount(content);
  btns.push(expBtn);

  const restoreDeletedField = createField({
    name: 'backup_restore_deleted',
    label: i18nSvc.t('workspace.backup_restore_deleted'),
    control: 'checkbox',
    value: false,
    doc,
  });
  restoreDeletedField.control.setAttribute('data-backup-restore-deleted', 'true');

  const modeHelpEl = doc.createElement('p');
  modeHelpEl.className = 'cami-backup-mode-help';
  modeHelpEl.setAttribute('data-backup-mode-help', 'true');

  const syncRestoreDeleted = (mode: 'smart_merge' | 'full_replace'): void => {
    const isMerge = mode === 'smart_merge';
    restoreDeletedField.setDisabled(!isMerge);
    modeHelpEl.textContent = i18nSvc.t(
      isMerge ? 'workspace.backup_mode_merge_help' : 'workspace.backup_mode_replace_help'
    );
    if (isMerge) {
      restoreDeletedField.element.removeAttribute('hidden');
    } else {
      restoreDeletedField.setValue(false);
      restoreDeletedField.element.setAttribute('hidden', '');
    }
  };

  const modeField = createField({
    name: 'backup_import_mode',
    label: i18nSvc.t('workspace.backup_import_label'),
    control: 'select',
    value: 'smart_merge',
    doc,
    options: [
      { value: 'smart_merge', label: i18nSvc.t('workspace.backup_import_mode_merge') },
      { value: 'full_replace', label: i18nSvc.t('workspace.backup_import_mode_replace') },
    ],
    onChange: (val) => {
      syncRestoreDeleted(val === 'full_replace' ? 'full_replace' : 'smart_merge');
    },
  });
  modeField.mount(content);
  fields.push(modeField);
  content.appendChild(modeHelpEl);
  restoreDeletedField.mount(content);
  fields.push(restoreDeletedField);
  syncRestoreDeleted('smart_merge');

  const fileInput = doc.createElement('input') as HTMLInputElement;
  fileInput.type = 'file';
  fileInput.setAttribute('type', 'file');
  fileInput.setAttribute('accept', '.zip,application/zip');
  fileInput.setAttribute('data-backup-file-input', 'true');
  content.appendChild(fileInput);

  const previewEl = doc.createElement('div');
  previewEl.className = 'cami-backup-preview';
  previewEl.setAttribute('data-backup-preview', 'true');
  previewEl.setAttribute('hidden', '');
  content.appendChild(previewEl);
  content.appendChild(errorBanner);

  const footer = doc.createElement('div') as HTMLDivElement;
  footer.className = 'cami-modal-actions';
  const closeBtn = createButton({
    label: i18nSvc.t('action.close'),
    variant: 'neutral',
    doc,
    onClick: () => void modal.close('close_button'),
  });
  closeBtn.mount(footer);
  btns.push(closeBtn);

  const impBtn = createButton({
    label: i18nSvc.t('workspace.backup_import_action'),
    variant: 'primary',
    doc,
    onClick: () => {
      if (inFlight) {
        return;
      }
      void (async () => {
        const file = fileInput.files?.[0];
        if (!file) {
          setInlineError(i18nSvc.t('workspace.backup_import_empty'));
          options.pushInfo('workspace.backup_import_empty');
          return;
        }
        inFlight = true;
        setInlineError(null);
        impBtn.setLoading(true);
        try {
          const bytes =
            inspectedFile === file && inspectedBytes
              ? inspectedBytes
              : await readSafCompatibleBytes(file);
          if (options.onInspectZip && inspectedFile !== file) {
            const report = await options.onInspectZip(bytes);
            inspectedFile = file;
            inspectedBytes = bytes;
            renderBackupPreviewPanel(previewEl, report, doc, i18nSvc);
          }
          const mode: 'smart_merge' | 'full_replace' =
            modeField.getValue() === 'full_replace' ? 'full_replace' : 'smart_merge';
          if (mode === 'full_replace') {
            const confirmed = await openConfirmDialog({
              title: i18nSvc.t('workspace.backup_replace_confirm_title'),
              message: i18nSvc.t('workspace.backup_replace_confirm_msg'),
              destructive: true,
              doubleConfirm: true,
              step2Message: i18nSvc.t('workspace.backup_replace_confirm_step2'),
              doc,
              stack,
            });
            if (!confirmed) {
              return;
            }
          }
          const restoreDeleted = mode === 'smart_merge' ? Boolean(restoreDeletedField.getValue()) : false;
          await options.onImportZip(bytes, mode, restoreDeleted);
          await modal.close('programmatic');
        } catch {
          setInlineError(i18nSvc.t('workspace.backup_import_error'));
        } finally {
          inFlight = false;
          impBtn.setLoading(false);
        }
      })();
    },
  });
  impBtn.element.setAttribute('data-action', 'backup-import-zip');
  impBtn.mount(footer);
  btns.push(impBtn);

  const onFileChange = (): void => {
    const seq = ++inspectSeq;
    inspectedFile = null;
    inspectedBytes = null;
    setInlineError(null);
    const file = fileInput.files?.[0];
    if (!file) {
      previewEl.replaceChildren();
      previewEl.setAttribute('hidden', '');
      return;
    }
    void (async () => {
      if (options.onInspectZip) {
        previewEl.textContent = i18nSvc.t('workspace.backup_preview_inspecting');
        previewEl.removeAttribute('hidden');
        impBtn.setDisabled(true);
      }
      try {
        const bytes = await readSafCompatibleBytes(file);
        if (seq !== inspectSeq) {
          return;
        }
        if (options.onInspectZip) {
          const report = await options.onInspectZip(bytes);
          if (seq !== inspectSeq) {
            return;
          }
          inspectedFile = file;
          inspectedBytes = bytes;
          renderBackupPreviewPanel(previewEl, report, doc, i18nSvc);
          impBtn.setDisabled(false);
        } else {
          inspectedFile = file;
          inspectedBytes = bytes;
        }
      } catch {
        if (seq !== inspectSeq) {
          return;
        }
        previewEl.replaceChildren();
        previewEl.setAttribute('hidden', '');
        setInlineError(i18nSvc.t('workspace.backup_preview_invalid'));
        if (options.onInspectZip) {
          impBtn.setDisabled(true);
        }
      }
    })();
  };
  fileInput.addEventListener('change', onFileChange);

  const modal = createModal({
    id: 'cami-modal-backup-zip',
    title: i18nSvc.t('workspace.backup_modal_title'),
    content,
    footer,
    doc,
    stack,
    onClose: () => {
      fileInput.removeEventListener('change', onFileChange);
      options.onModalClosed?.(modal);
      for (const f of fields) {
        f.unmount();
      }
      for (const b of btns) {
        b.unmount();
      }
    },
  });
  modal.open();
  return modal;
}

export {
  extractNonEmptyStrList,
  loadSharedCatalogsSnapshot,
  openFirstRunChoiceModal,
  openQuickCarnetPrompt,
  type OpenFirstRunChoiceModalOptions,
  type OpenQuickCarnetPromptOptions,
  type SharedCatalogLinkLike,
  type SharedCatalogRecordLike,
} from './shellQuickModalHelpers.ts';

export async function runExportBackupZipHelper(params: {
  readonly doc: Document;
  readonly rawUrl?: Partial<BackupUrlApiLike>;
  readonly appVersion: string;
  readonly pendingBlobCleanups: PendingBlobCleanupRegistry;
  readonly exportZip: () => Promise<{ readonly zipBytes: Uint8Array; readonly fileName: string }>;
  readonly pushInfo: (titleKey: string, p?: Record<string, string | number>) => void;
}): Promise<{ readonly fileName: string; readonly byteLength: number }> {
  const { zipBytes, fileName } = await params.exportZip();
  const r = params.rawUrl;
  if (typeof r?.createObjectURL === 'function' && typeof r?.revokeObjectURL === 'function') {
    const blob =
      typeof Blob === 'function'
        ? new Blob([new Uint8Array(zipBytes).buffer], { type: 'application/zip' })
        : ({ size: zipBytes.byteLength, type: 'application/zip' } as unknown as Blob);
    triggerDeferredBlobDownload(params.doc, r as BackupUrlApiLike, blob, fileName, params.pendingBlobCleanups);
  }
  params.pushInfo('workspace.backup_exported_count', { fileName });
  return { fileName, byteLength: zipBytes.byteLength };
}

export interface RestoredBackupCounts {
  readonly carnets: number;
  readonly records: number;
  readonly links: number;
  readonly mediaBlobs: number;
  readonly resurrectedCarnets?: number;
  readonly resurrectedRecords?: number;
  readonly skippedDeletedCarnets?: number;
  readonly skippedDeletedRecords?: number;
  readonly unchangedCarnets?: number;
  readonly unchangedRecords?: number;
}

export interface BackupRestoreToastDescriptor {
  readonly titleKey: string;
  readonly whyKey?: string;
  readonly howToUnblockKey?: string;
  readonly params: Record<string, string | number>;
  readonly autoDismissMs: number;
}

/** Construit un bilan utilisateur explicite après une restauration `.zip` (fusion ou remplacement). */
export function buildBackupRestoreToast(
  mode: 'smart_merge' | 'full_replace',
  counts: RestoredBackupCounts
): BackupRestoreToastDescriptor {
  const skippedDeleted = (counts.skippedDeletedCarnets ?? 0) + (counts.skippedDeletedRecords ?? 0);
  const unchangedCarnets = counts.unchangedCarnets ?? 0;
  const unchangedRecords = counts.unchangedRecords ?? 0;
  const unchangedTotal = unchangedCarnets + unchangedRecords;
  const appliedCarnets = mode === 'smart_merge' ? Math.max(0, counts.carnets - unchangedCarnets) : counts.carnets;
  const appliedRecords = mode === 'smart_merge' ? Math.max(0, counts.records - unchangedRecords) : counts.records;
  const appliedTotal = appliedCarnets + appliedRecords + counts.links + counts.mediaBlobs;
  const params: Record<string, string | number> = {
    carnets: appliedCarnets,
    records: appliedRecords,
    skipped: skippedDeleted,
  };
  if (mode === 'smart_merge' && skippedDeleted > 0) {
    return {
      titleKey: 'workspace.backup_merge_done_counts',
      whyKey: 'workspace.backup_merge_skipped_deleted_why',
      howToUnblockKey: 'workspace.backup_merge_skipped_deleted_how',
      params,
      autoDismissMs: 9_000,
    };
  }
  if (mode === 'smart_merge' && appliedTotal === 0 && unchangedTotal > 0) {
    return {
      titleKey: 'workspace.backup_merge_noop_title',
      whyKey: 'workspace.backup_merge_noop_why',
      howToUnblockKey: 'workspace.backup_merge_noop_how',
      params,
      autoDismissMs: 9_000,
    };
  }
  return {
    titleKey: 'workspace.backup_restore_done_counts',
    params,
    autoDismissMs: 6_000,
  };
}
