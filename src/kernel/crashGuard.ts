/**
 * @file src/kernel/crashGuard.ts
 * @description Filet anti-crash global du Micro-Noyau (`src/kernel/`, `ARCHITECTURE_TECHNIQUE §12.7–§12.8`) :
 *   - Interception globale `window.error` & `unhandledrejection`
 *   - Ring buffer FIFO borné à 20 entrées `AnonymizedErrorLogEntry` strictement sanitisées
 *   - 1 seul redémarrage automatique max par Worker (`data_worker` / `compute_worker`)
 *   - Écran de secours minimal DOM pur (`role="alertdialog"`, zéro `innerHTML`)
 *     avec révocation systématique `URL.revokeObjectURL`.
 */
import type { AnonymizedErrorLogEntry, AnonymizedErrorSource, I18nContract } from '../contracts/workers.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';

export const MAX_ANONYMIZED_ERROR_LOG = 20;
export const MAX_AUTO_RESTARTS_PER_WORKER = 1;
export const MAX_ERROR_CODE_LENGTH = 48;
export const BLOB_URL_REVOKE_DELAY_MS = 1_000;

export type CrashGuardWorkerKind = Extract<AnonymizedErrorSource, 'data_worker' | 'compute_worker'>;
export interface CrashGuardUrlApi {
  createObjectURL(obj: Blob): string;
  revokeObjectURL(url: string): void;
}
export interface CrashGuardWindowLike {
  readonly document?: Document;
  readonly location?: { reload?: () => void };
  readonly navigator?: { readonly clipboard?: { writeText?: (text: string) => Promise<void> } };
  readonly URL?: Partial<CrashGuardUrlApi>;
  readonly Blob?: typeof Blob;
  addEventListener(type: string, listener: (event: unknown) => void): void;
  removeEventListener(type: string, listener: (event: unknown) => void): void;
}
export interface CrashGuardDiagnosticSnapshot {
  readonly reasonCode: string;
  readonly recentErrors: readonly AnonymizedErrorLogEntry[];
}
export type WorkerFailureOutcome =
  | { readonly restarted: true; readonly rescueShown?: false }
  | { readonly restarted: false; readonly rescueShown: true };

export interface CrashGuardOptions {
  readonly doc?: Document;
  readonly win?: CrashGuardWindowLike;
  readonly i18n?: Pick<I18nContract, 't'>;
  readonly now?: () => number;
  readonly onRestartDataWorker?: () => void | Promise<void>;
  readonly onRestartComputeWorker?: () => void | Promise<void>;
  readonly onExportEmergencyZip?: () => Promise<Uint8Array | ArrayBuffer | Blob> | Uint8Array | ArrayBuffer | Blob;
  readonly onCopyDiagnostic?: (diagnostic: CrashGuardDiagnosticSnapshot) => void | Promise<void>;
  readonly onReload?: () => void;
}
export interface CrashGuardController {
  recordError(source: AnonymizedErrorSource, rawCode: unknown): AnonymizedErrorLogEntry;
  getRecentErrors(): readonly AnonymizedErrorLogEntry[];
  installGlobalHandlers(): void;
  handleWorkerFailure(workerKind: CrashGuardWorkerKind, code: string): Promise<WorkerFailureOutcome>;
  showRescueScreen(reasonCode: string): void;
  isRescueScreenVisible(): boolean;
  getRescueElement(): HTMLElement | null;
  getRestartCount(workerKind: CrashGuardWorkerKind): number;
  dispose(): void;
}

const PURE_TECHNICAL_CODE_RE = /^[A-Za-z0-9_-]+$/;
const SAFE_ERROR_NAME_CODES: Readonly<Record<string, string>> = {
  Error: 'RUNTIME_ERROR', TypeError: 'TYPE_ERROR', RangeError: 'RANGE_ERROR',
  ReferenceError: 'REFERENCE_ERROR', SyntaxError: 'SYNTAX_ERROR', URIError: 'URI_ERROR', DOMException: 'DOM_EXCEPTION',
};

/** Normalise tout code d'incident en `[A-Z0-9_]` (`<= 48` car.) avec rédaction stricte anti-PII. */
export function sanitizeErrorCode(rawCode: unknown): string {
  if (typeof rawCode !== 'string') return 'UNKNOWN_ERROR';
  const trimmed = rawCode.trim();
  if (trimmed.length === 0) return 'UNKNOWN_ERROR';
  if (!PURE_TECHNICAL_CODE_RE.test(trimmed)) return 'REDACTED_RAW_ERROR';
  const normalized = trimmed.replace(/-/g, '_').toUpperCase().replace(/_+/g, '_').replace(/^_+|_+$/g, '').slice(0, MAX_ERROR_CODE_LENGTH);
  return normalized.length > 0 ? normalized : 'UNKNOWN_ERROR';
}

function extractSafeCodeFromUnknownError(candidate: unknown, fallbackCode: string): string {
  if (candidate && typeof candidate === 'object') {
    const rec = candidate as { readonly code?: unknown; readonly name?: unknown };
    if (typeof rec.code === 'string' && PURE_TECHNICAL_CODE_RE.test(rec.code.trim())) return sanitizeErrorCode(rec.code);
    if (typeof rec.name === 'string' && rec.name in SAFE_ERROR_NAME_CODES) return SAFE_ERROR_NAME_CODES[rec.name];
  }
  return fallbackCode;
}

function isBlobLike(value: unknown, blobCtor?: typeof Blob): value is Blob {
  if ((typeof blobCtor === 'function' && value instanceof blobCtor) || (typeof Blob === 'function' && value instanceof Blob)) {
    return true;
  }
  return Boolean(
    value && typeof value === 'object' &&
      typeof (value as { size?: unknown }).size === 'number' &&
      typeof (value as { type?: unknown }).type === 'string'
  );
}

function createZipBlob(payload: Uint8Array | ArrayBuffer | Blob, blobCtor?: typeof Blob): Blob {
  if (isBlobLike(payload, blobCtor)) return payload;
  const Ctor = typeof blobCtor === 'function' ? blobCtor : typeof Blob === 'function' ? Blob : null;
  const bytes = payload instanceof ArrayBuffer ? new Uint8Array(payload) : payload;
  if (Ctor) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return new Ctor([copy.buffer], { type: 'application/zip' });
  }
  return { size: bytes.byteLength, type: 'application/zip' } as unknown as Blob;
}

/** Instancie le filet anti-crash global (`crashGuard.ts`) du Micro-Noyau. */
export function createCrashGuard(options: CrashGuardOptions = {}): CrashGuardController {
  const translator = options.i18n ?? defaultI18n;
  const nowFn = options.now ?? (() => Date.now());
  const win = options.win ?? (typeof window !== 'undefined' ? (window as unknown as CrashGuardWindowLike) : undefined);
  const doc = options.doc ?? win?.document ?? (typeof document !== 'undefined' ? document : undefined);

  const errorLog: AnonymizedErrorLogEntry[] = [];
  const restartCounts: Record<CrashGuardWorkerKind, number> = { data_worker: 0, compute_worker: 0 };
  const pendingBlobUrls = new Set<string>();
  const pendingRevokeTimers = new Set<ReturnType<typeof setTimeout>>();
  let handlersInstalled = false;
  let disposed = false;
  let activeReasonCode = 'UNKNOWN_ERROR';
  let rescueRoot: HTMLElement | null = null;
  let codeEl: HTMLElement | null = null;
  let feedbackEl: HTMLElement | null = null;
  let exportInFlight = false;
  let detachUiListeners: Array<() => void> = [];

  const resolveUrlApi = (): CrashGuardUrlApi | null => {
    const c = win?.URL ?? (typeof globalThis.URL !== 'undefined' ? globalThis.URL : undefined);
    return c && typeof c.createObjectURL === 'function' && typeof c.revokeObjectURL === 'function' ? (c as CrashGuardUrlApi) : null;
  };
  const revokeManagedUrl = (url: string): void => {
    pendingBlobUrls.delete(url);
    try { resolveUrlApi()?.revokeObjectURL(url); } catch { /* best-effort */ }
  };
  const scheduleRevokeManagedUrl = (url: string): void => {
    if (disposed) {
      revokeManagedUrl(url);
      return;
    }
    const timer = setTimeout(() => {
      pendingRevokeTimers.delete(timer);
      revokeManagedUrl(url);
    }, BLOB_URL_REVOKE_DELAY_MS);
    (timer as { unref?: () => void }).unref?.();
    pendingRevokeTimers.add(timer);
  };

  function recordError(source: AnonymizedErrorSource, rawCode: unknown): AnonymizedErrorLogEntry {
    const entry: AnonymizedErrorLogEntry = { atMs: Math.trunc(nowFn()), code: sanitizeErrorCode(rawCode), source };
    errorLog.push(entry);
    while (errorLog.length > MAX_ANONYMIZED_ERROR_LOG) errorLog.shift();
    return { ...entry };
  }
  const getRecentErrors = (): readonly AnonymizedErrorLogEntry[] => errorLog.map((e) => ({ ...e }));

  const onWindowError = (event: unknown): void => {
    const err = event && typeof event === 'object' ? (event as { readonly error?: unknown }).error : undefined;
    recordError('window', extractSafeCodeFromUnknownError(err, 'WINDOW_RUNTIME_ERROR'));
  };
  const onUnhandledRejection = (event: unknown): void => {
    const reason = event && typeof event === 'object' ? (event as { readonly reason?: unknown }).reason : undefined;
    recordError('promise', extractSafeCodeFromUnknownError(reason, 'UNHANDLED_REJECTION'));
  };

  function installGlobalHandlers(): void {
    if (disposed || handlersInstalled || !win) return;
    win.addEventListener('error', onWindowError);
    win.addEventListener('unhandledrejection', onUnhandledRejection);
    handlersInstalled = true;
  }

  const setFeedback = (msg: string): void => { if (feedbackEl) feedbackEl.textContent = msg; };

  async function handleExportEmergencyZip(): Promise<void> {
    if (disposed || exportInFlight) return;
    if (!options.onExportEmergencyZip) { setFeedback(translator.t('rescue.export_unavailable')); return; }
    const urlApi = resolveUrlApi();
    if (!urlApi || !doc?.body) {
      recordError('window', 'RESCUE_EXPORT_ENV_UNAVAILABLE');
      setFeedback(translator.t('rescue.export_error'));
      return;
    }

    exportInFlight = true;
    let objectUrl: string | null = null;
    try {
      const payload = await options.onExportEmergencyZip();
      objectUrl = urlApi.createObjectURL(createZipBlob(payload, win?.Blob));
      pendingBlobUrls.add(objectUrl);

      const anchor = doc.createElement('a') as HTMLAnchorElement;
      anchor.href = objectUrl;
      anchor.download = translator.t('rescue.download_filename');
      doc.body.appendChild(anchor);
      try {
        if (typeof anchor.click === 'function') anchor.click();
      } finally {
        anchor.remove();
      }
      setFeedback(translator.t('rescue.export_success'));
    } catch {
      recordError('window', 'RESCUE_EXPORT_FAILED');
      setFeedback(translator.t('rescue.export_error'));
    } finally {
      exportInFlight = false;
      if (objectUrl !== null) scheduleRevokeManagedUrl(objectUrl);
    }
  }

  async function handleCopyDiagnostic(): Promise<void> {
    if (disposed) return;
    const snap: CrashGuardDiagnosticSnapshot = { reasonCode: activeReasonCode, recentErrors: getRecentErrors() };
    try {
      if (options.onCopyDiagnostic) await options.onCopyDiagnostic(snap);
      else if (win?.navigator?.clipboard?.writeText) await win.navigator.clipboard.writeText(JSON.stringify(snap));
      else throw new Error('CLIPBOARD_UNAVAILABLE');
      setFeedback(translator.t('rescue.copy_success'));
    } catch {
      setFeedback(translator.t('rescue.copy_error'));
    }
  }

  function unmountRescueScreen(): void {
    for (const detach of detachUiListeners) detach();
    detachUiListeners = [];
    rescueRoot?.remove();
    rescueRoot = null;
    codeEl = null;
    feedbackEl = null;
  }

  function showRescueScreen(reasonCode: string): void {
    if (disposed) return;
    activeReasonCode = sanitizeErrorCode(reasonCode);
    if (rescueRoot && codeEl) {
      codeEl.textContent = translator.t('rescue.reason_code', { code: activeReasonCode });
      return;
    }
    if (!doc?.body) return;

    const root = doc.createElement('div');
    root.className = 'cami-rescue-screen';
    root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'cami-rescue-title');
    root.setAttribute('aria-describedby', 'cami-rescue-desc');

    const card = doc.createElement('div');
    card.className = 'cami-rescue-card';
    const title = doc.createElement('h1');
    title.id = 'cami-rescue-title';
    title.className = 'cami-rescue-title';
    title.textContent = translator.t('rescue.title');

    const desc = doc.createElement('p');
    desc.id = 'cami-rescue-desc';
    desc.className = 'cami-rescue-desc';
    desc.textContent = translator.t('rescue.description');

    const code = doc.createElement('p');
    code.className = 'cami-rescue-code';
    code.textContent = translator.t('rescue.reason_code', { code: activeReasonCode });

    const actions = doc.createElement('div');
    actions.className = 'cami-rescue-actions';
    const bindBtn = (labelKey: string, extra: string | null, actionAttr: string, onClick: () => void): void => {
      const btn = doc.createElement('button') as HTMLButtonElement;
      btn.type = 'button';
      btn.className = extra ? `cami-rescue-btn ${extra}` : 'cami-rescue-btn';
      btn.setAttribute('data-rescue-action', actionAttr);
      btn.textContent = translator.t(labelKey);
      btn.addEventListener('click', onClick);
      detachUiListeners.push(() => btn.removeEventListener('click', onClick));
      actions.appendChild(btn);
    };

    bindBtn('rescue.action_export_zip', 'cami-rescue-btn--primary', 'export-zip', () => { void handleExportEmergencyZip(); });
    bindBtn('rescue.action_copy_diagnostic', null, 'copy-diagnostic', () => { void handleCopyDiagnostic(); });
    bindBtn('rescue.action_reload', null, 'reload', () => {
      if (!disposed) (options.onReload ?? (() => win?.location?.reload?.()))();
    });

    const feedback = doc.createElement('p');
    feedback.className = 'cami-rescue-feedback';
    feedback.setAttribute('role', 'status');
    feedback.setAttribute('aria-live', 'polite');

    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(code);
    card.appendChild(actions);
    card.appendChild(feedback);
    root.appendChild(card);
    doc.body.appendChild(root);

    rescueRoot = root;
    codeEl = code;
    feedbackEl = feedback;
  }

  async function handleWorkerFailure(workerKind: CrashGuardWorkerKind, code: string): Promise<WorkerFailureOutcome> {
    recordError(workerKind, code);
    const restartCb = workerKind === 'data_worker' ? options.onRestartDataWorker : options.onRestartComputeWorker;
    if (restartCounts[workerKind] < MAX_AUTO_RESTARTS_PER_WORKER && typeof restartCb === 'function') {
      restartCounts[workerKind] += 1;
      try {
        await restartCb();
        return { restarted: true };
      } catch {
        recordError(workerKind, workerKind === 'data_worker' ? 'DATA_WORKER_RESTART_FAILED' : 'COMPUTE_WORKER_RESTART_FAILED');
      }
    }
    showRescueScreen(code);
    return { restarted: false, rescueShown: true };
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    if (handlersInstalled && win) {
      win.removeEventListener('error', onWindowError);
      win.removeEventListener('unhandledrejection', onUnhandledRejection);
      handlersInstalled = false;
    }
    unmountRescueScreen();
    for (const timer of pendingRevokeTimers) clearTimeout(timer);
    pendingRevokeTimers.clear();
    for (const url of [...pendingBlobUrls]) revokeManagedUrl(url);
  }

  return {
    recordError, getRecentErrors, installGlobalHandlers, handleWorkerFailure, showRescueScreen,
    isRescueScreenVisible: () => rescueRoot !== null && rescueRoot.isConnected,
    getRescueElement: () => rescueRoot,
    getRestartCount: (k) => restartCounts[k],
    dispose,
  };
}
