/**
 * @file src/renderer/shellBackupHelpers.ts
 * @description Sauvegarde/restauration `.zip` (P0.3), confirmation pré-migration OPFS (P1.5)
 *   et téléchargement Blob URL différé (P2.4) (<= 220 l.).
 */

import type { I18nContract } from '../contracts/workers.ts';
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
    add: (cleanup) => { cleanups.add(cleanup); return () => { cleanups.delete(cleanup); }; },
    dispose(): void { for (const fn of Array.from(cleanups)) fn(); cleanups.clear(); },
  };
}

/** Télécharge un `Blob` via `<a>` et diffère `URL.revokeObjectURL` de `1 000 ms` (P2.4). */
export function triggerDeferredBlobDownload(
  doc: Document, urlApi: BackupUrlApiLike, blob: Blob, filename: string,
  pendingCleanups: PendingBlobCleanupRegistry, delayMs = BACKUP_BLOB_REVOKE_DELAY_MS
): string {
  const url = urlApi.createObjectURL(blob);
  if (doc.body) {
    const anchor = doc.createElement('a') as HTMLAnchorElement;
    anchor.href = url; anchor.download = filename;
    anchor.setAttribute('href', url); anchor.setAttribute('download', filename);
    doc.body.appendChild(anchor);
    try { if (typeof anchor.click === 'function') anchor.click(); } finally { anchor.remove(); }
  }
  let revoked = false, timer: ReturnType<typeof setTimeout> | null = null;
  let unregister: () => void = () => {};
  const revokeNow = (): void => {
    if (revoked) return;
    revoked = true;
    if (timer !== null) { clearTimeout(timer); timer = null; }
    unregister();
    try { urlApi.revokeObjectURL(url); } catch { /* best-effort */ }
  };
  unregister = pendingCleanups.add(revokeNow);
  timer = setTimeout(revokeNow, delayMs);
  (timer as { unref?: () => void }).unref?.();
  return url;
}

export interface ConfirmRestoreOpfsOptions {
  readonly doc: Document; readonly stack: NavigationOverlayStack; readonly i18n: I18nContract;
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
    destructive: true, doubleConfirm: true,
    step2Message: i18nSvc.t('workspace.opfs_restore_confirm_step2'),
    doc, stack,
  });
  if (!confirmed) return false;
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

export interface OpenBackupZipModalOptions {
  readonly doc: Document; readonly stack: NavigationOverlayStack; readonly i18n: I18nContract;
  readonly onExportZip: () => Promise<unknown>;
  readonly onImportZip: (zipBytes: Uint8Array, mode: 'smart_merge' | 'full_replace', restoreDeletedItems: boolean) => Promise<unknown>;
  readonly pushInfo: (titleKey: string) => void;
  readonly pushCriticalError: (titleKey: string, dedupeKey: string) => void;
  readonly onModalClosed?: (modal: ModalController) => void;
}

/** Modale Sauvegarde/Restauration `.zip` avec `restoreDeletedItems` et double confirmation `full_replace` (P0.3). */
export function openBackupZipModal(options: OpenBackupZipModalOptions): ModalController {
  const { doc, stack, i18n: i18nSvc } = options;
  const content = doc.createElement('div') as HTMLDivElement;
  content.className = 'cami-modal-form cami-workspace-backup-modal';
  const desc = doc.createElement('p');
  desc.textContent = i18nSvc.t('workspace.backup_export_desc');
  content.appendChild(desc);

  const btns: ButtonController[] = [], fields: FieldController[] = [];
  const expBtn = createButton({
    label: i18nSvc.t('modal2.diagnostic_export_zip'), variant: 'primary', doc,
    onClick: () => { void options.onExportZip().catch(() => { options.pushCriticalError('rescue.export_error', 'backup-export'); }); },
  });
  expBtn.element.setAttribute('data-action', 'backup-export-zip');
  expBtn.mount(content); btns.push(expBtn);

  const restoreDeletedField = createField({
    name: 'backup_restore_deleted', label: i18nSvc.t('workspace.backup_restore_deleted'),
    control: 'checkbox', value: false, doc,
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
    if (isMerge) restoreDeletedField.element.removeAttribute('hidden');
    else { restoreDeletedField.setValue(false); restoreDeletedField.element.setAttribute('hidden', ''); }
  };

  const modeField = createField({
    name: 'backup_import_mode', label: i18nSvc.t('workspace.backup_import_label'),
    control: 'select', value: 'smart_merge', doc,
    options: [
      { value: 'smart_merge', label: i18nSvc.t('workspace.backup_import_mode_merge') },
      { value: 'full_replace', label: i18nSvc.t('workspace.backup_import_mode_replace') },
    ],
    onChange: (val) => { syncRestoreDeleted(val === 'full_replace' ? 'full_replace' : 'smart_merge'); },
  });
  modeField.mount(content); fields.push(modeField);
  content.appendChild(modeHelpEl);
  restoreDeletedField.mount(content); fields.push(restoreDeletedField);
  syncRestoreDeleted('smart_merge');

  const fileInput = doc.createElement('input') as HTMLInputElement;
  fileInput.type = 'file'; fileInput.setAttribute('type', 'file');
  fileInput.setAttribute('accept', '.zip,application/zip');
  fileInput.setAttribute('data-backup-file-input', 'true');
  content.appendChild(fileInput);

  const footer = doc.createElement('div') as HTMLDivElement;
  footer.className = 'cami-modal-actions';
  const closeBtn = createButton({ label: i18nSvc.t('action.close'), variant: 'neutral', doc, onClick: () => void modal.close('close_button') });
  closeBtn.mount(footer); btns.push(closeBtn);

  const impBtn = createButton({
    label: i18nSvc.t('workspace.backup_import_action'), variant: 'primary', doc,
    onClick: () => {
      void (async () => {
        const file = fileInput.files?.[0];
        if (!file || typeof file.arrayBuffer !== 'function') { options.pushInfo('workspace.backup_import_empty'); return; }
        const mode: 'smart_merge' | 'full_replace' = modeField.getValue() === 'full_replace' ? 'full_replace' : 'smart_merge';
        if (mode === 'full_replace') {
          const confirmed = await openConfirmDialog({
            title: i18nSvc.t('workspace.backup_replace_confirm_title'),
            message: i18nSvc.t('workspace.backup_replace_confirm_msg'),
            destructive: true, doubleConfirm: true,
            step2Message: i18nSvc.t('workspace.backup_replace_confirm_step2'),
            doc, stack,
          });
          if (!confirmed) return;
        }
        const restoreDeleted = mode === 'smart_merge' ? Boolean(restoreDeletedField.getValue()) : false;
        try {
          await options.onImportZip(new Uint8Array(await file.arrayBuffer()), mode, restoreDeleted);
          await modal.close('programmatic');
        } catch { /* Notification critique persistante déjà émise par importBackupZip */ }
      })();
    },
  });
  impBtn.element.setAttribute('data-action', 'backup-import-zip');
  impBtn.mount(footer); btns.push(impBtn);

  const modal = createModal({
    id: 'cami-modal-backup-zip', title: i18nSvc.t('workspace.backup_modal_title'), content, footer, doc, stack,
    onClose: () => { options.onModalClosed?.(modal); for (const f of fields) f.unmount(); for (const b of btns) b.unmount(); },
  });
  modal.open();
  return modal;
}

export interface OpenQuickCarnetPromptOptions<T> {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18n: I18nContract;
  readonly onSubmit: (name: string) => Promise<T | null>;
  readonly onTrack: (modal: ModalController) => void;
  readonly onUntrack: (modal: ModalController) => void;
}

/** Ouvre la modale rapide de nomination d'un nouveau Carnet `#1`. */
export function openQuickCarnetPrompt<T>(opts: OpenQuickCarnetPromptOptions<T>): Promise<T | null> {
  const { doc, stack, i18n: i18nSvc } = opts;
  return new Promise<T | null>((resolve) => {
    let resolved = false;
    const done = (val: T | null): void => {
      if (resolved) return;
      resolved = true;
      resolve(val);
    };
    const content = doc.createElement('div') as HTMLDivElement;
    content.className = 'cami-modal-form';
    const footer = doc.createElement('div') as HTMLDivElement;
    footer.className = 'cami-modal-actions';
    const nameField = createField({
      name: 'quick_carnet_name',
      label: i18nSvc.t('modal3.carnet_name'),
      value: i18nSvc.t('workspace.default_carnet_name'),
      required: true,
      doc,
      onChange: () => nameField.setError(null),
    });
    nameField.mount(content);
    const submit = async (): Promise<void> => {
      const val = String(nameField.getValue()).trim();
      if (!val) {
        nameField.setError(i18nSvc.t('field.required_error'));
        return;
      }
      const created = await opts.onSubmit(val);
      await modal.close('programmatic');
      done(created);
    };
    const cancelBtn = createButton({
      label: i18nSvc.t('action.cancel'),
      variant: 'neutral',
      doc,
      onClick: () => void modal.close('close_button'),
    });
    const saveBtn = createButton({
      label: i18nSvc.t('action.save'),
      variant: 'primary',
      doc,
      onClick: () => void submit(),
    });
    saveBtn.element.setAttribute('data-action', 'create-quick-carnet-save');
    cancelBtn.mount(footer);
    saveBtn.mount(footer);
    const modal = createModal({
      id: 'cami-modal-quick-carnet',
      title: i18nSvc.t('workspace.quick_carnet_title'),
      content,
      footer,
      isFormModal: true,
      isDirty: () => false,
      onSaveShortcut: () => void submit(),
      doc,
      stack,
      onClose: () => {
        opts.onUntrack(modal);
        nameField.unmount();
        cancelBtn.unmount();
        saveBtn.unmount();
        done(null);
      },
    });
    modal.open();
    opts.onTrack(modal);
  });
}

export interface OpenFirstRunChoiceModalOptions {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18n: I18nContract;
  readonly onChooseZip: () => void | Promise<void>;
  readonly onChooseLocalSync: () => void | Promise<void>;
  readonly onChooseDriveSync: () => void | Promise<void>;
  readonly onTrack: (modal: ModalController) => void;
  readonly onUntrack: (modal: ModalController) => void;
}

/** Modale de choix First-Run : archive `.zip` ou synchronisation (`Dossier local / SAF` / `Google Drive`). */
export function openFirstRunChoiceModal(opts: OpenFirstRunChoiceModalOptions): ModalController {
  const { doc, stack, i18n: i18nSvc } = opts;
  const content = doc.createElement('div') as HTMLDivElement;
  content.className = 'cami-modal-form';
  const desc = doc.createElement('p');
  desc.textContent = i18nSvc.t('sync.first_run_choice_desc');
  content.appendChild(desc);
  const footer = doc.createElement('div') as HTMLDivElement;
  footer.className = 'cami-modal-actions';
  const btns: ButtonController[] = [];
  let modal!: ModalController;
  const addChoice = (
    id: string,
    key: string,
    variant: 'primary' | 'neutral',
    fn: () => void | Promise<void>
  ): void => {
    const btn = createButton({
      label: i18nSvc.t(key),
      variant,
      doc,
      onClick: () => {
        let pending: void | Promise<void>;
        try {
          pending = fn();
        } catch {
          pending = undefined;
        }
        void modal.close('programmatic');
        void Promise.resolve(pending).catch(() => undefined);
      },
    });
    btn.element.setAttribute('data-first-run-choice', id);
    btn.mount(content);
    btns.push(btn);
  };
  addChoice('zip', 'sync.first_run_choice_zip', 'primary', opts.onChooseZip);
  addChoice('local-sync', 'sync.first_run_choice_local', 'neutral', opts.onChooseLocalSync);
  addChoice('drive-sync', 'sync.first_run_choice_drive', 'neutral', opts.onChooseDriveSync);
  const cancelBtn = createButton({
    label: i18nSvc.t('action.cancel'),
    variant: 'neutral',
    doc,
    onClick: () => void modal.close('close_button'),
  });
  cancelBtn.mount(footer);
  btns.push(cancelBtn);
  modal = createModal({
    id: 'cami-modal-first-run-restore-sync',
    title: i18nSvc.t('sync.first_run_choice_title'),
    content,
    footer,
    isFormModal: false,
    doc,
    stack,
    onClose: () => {
      opts.onUntrack(modal);
      for (const b of btns) b.unmount();
    },
  });
  modal.open();
  opts.onTrack(modal);
  return modal;
}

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
    const blob = typeof Blob === 'function'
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

export interface SharedCatalogLinkLike {
  readonly targetId: string;
}

export interface SharedCatalogRecordLike {
  readonly id: string;
  readonly title: string;
  readonly facets?: Record<string, unknown>;
}

export function extractNonEmptyStrList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && s.length > 0) : [];
}

export async function loadSharedCatalogsSnapshot(params: {
  readonly listRecords: (kind: 'person_physical' | 'person_legal') => Promise<readonly SharedCatalogRecordLike[]>;
  readonly queryAffiliations: (recordId: string) => Promise<readonly SharedCatalogLinkLike[]>;
  readonly getListsPayload: () => Promise<Record<string, unknown> | undefined>;
}) {
  const [ppItems, plItems, listsPayload] = await Promise.all([
    params.listRecords('person_physical'),
    params.listRecords('person_legal'),
    params.getListsPayload(),
  ]);
  const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object' && !Array.isArray(x);
  const physicalPersons = await Promise.all(ppItems.map(async (r) => ({
    id: r.id,
    facet: isObj(r.facets?.annuaire) ? r.facets.annuaire : { firstName: r.title },
    affiliatedEntityIds: (await params.queryAffiliations(r.id)).map((l) => l.targetId),
  })));
  const legalEntities = plItems.map((r) => ({
    id: r.id,
    facet: isObj(r.facets?.annuaire) ? r.facets.annuaire : { legalName: r.title },
  }));
  return {
    physicalPersons,
    legalEntities,
    carnetCategories: extractNonEmptyStrList(listsPayload?.carnetCategories),
    icsRecipients: extractNonEmptyStrList(listsPayload?.icsRecipients),
  };
}



