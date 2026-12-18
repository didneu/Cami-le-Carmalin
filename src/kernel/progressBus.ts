/**
 * @file src/kernel/progressBus.ts
 * @description Bus unique de progression fluide du Micro-Noyau (`src/kernel/`)
 *   reliant `DataWorker`, `ComputeWorker` et le noyau vers l'UI (`progressFeedback.ts`).
 *   Bornage [0, 100] en mode `determinate`, zéro faux `%` en `indeterminate`,
 *   annulation `AbortController`, pont Worker sans fuite et maintien terminal.
 */

import type {
  ProgressBusContract, ProgressBusListener, ProgressEvent,
  ProgressOperationHandle, ProgressStartOptions,
} from '../contracts/commands.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';

interface InternalOperationEntry {
  event: ProgressEvent;
  readonly controller: AbortController;
  readonly onCancel?: () => void;
  cancelling: boolean;
}

const clampPercent = (value: number | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;

function cloneProgressEvent(event: ProgressEvent): ProgressEvent {
  return {
    operationId: event.operationId, source: event.source, presentation: event.presentation,
    phaseMode: event.phaseMode, labelKey: event.labelKey,
    ...(event.labelParams !== undefined ? { labelParams: { ...event.labelParams } } : {}),
    ...(event.phaseMode === 'determinate' && event.percent !== undefined ? { percent: event.percent } : {}),
    cancellable: Boolean(event.cancellable),
    ...(event.done !== undefined ? { done: event.done } : {}),
    ...(event.cancelled !== undefined ? { cancelled: event.cancelled } : {}),
    ...(event.errorCode !== undefined ? { errorCode: event.errorCode } : {}),
  };
}

function normalizeEvent(incoming: ProgressEvent, previous: ProgressEvent | undefined): ProgressEvent {
  const isTerminal = Boolean(incoming.done || incoming.cancelled);
  let normalizedPercent: number | undefined;
  if (incoming.phaseMode === 'determinate') {
    const rawPercent = incoming.percent !== undefined
      ? clampPercent(incoming.percent)
      : incoming.done && !incoming.errorCode ? 100
        : previous?.phaseMode === 'determinate' && previous.percent !== undefined ? previous.percent : 0;
    normalizedPercent = !isTerminal && previous?.phaseMode === 'determinate' && typeof previous.percent === 'number'
      ? Math.max(previous.percent, rawPercent) : rawPercent;
  }
  return {
    operationId: incoming.operationId.trim(), source: incoming.source, presentation: incoming.presentation,
    phaseMode: incoming.phaseMode, labelKey: incoming.labelKey,
    ...(incoming.labelParams !== undefined ? { labelParams: { ...incoming.labelParams } } : {}),
    ...(normalizedPercent !== undefined ? { percent: normalizedPercent } : {}),
    cancellable: Boolean(incoming.cancellable),
    ...(incoming.done !== undefined ? { done: incoming.done } : {}),
    ...(incoming.cancelled !== undefined ? { cancelled: incoming.cancelled } : {}),
    ...(incoming.errorCode !== undefined ? { errorCode: incoming.errorCode } : {}),
  };
}

/** Bus central unidirectionnel de progression fluide compatible `ProgressFeedbackController.attachBus`. */
export class ProgressBus implements ProgressBusContract {
  private readonly operations = new Map<string, InternalOperationEntry>();
  private readonly listeners = new Set<ProgressBusListener>();
  private disposed = false;

  start(options: ProgressStartOptions): ProgressOperationHandle {
    const operationId = typeof options.operationId === 'string' && options.operationId.trim().length > 0
      ? options.operationId.trim() : generateUuidV7();
    if (this.disposed) {
      const aborted = new AbortController();
      aborted.abort();
      return { operationId, signal: aborted.signal };
    }
    const existing = this.operations.get(operationId);
    if (existing) {
      if (!existing.controller.signal.aborted) existing.controller.abort();
      this.operations.delete(operationId);
    }
    const controller = new AbortController();
    const initialEvent: ProgressEvent = {
      operationId, source: options.source, presentation: options.presentation,
      phaseMode: options.phaseMode, labelKey: options.labelKey,
      ...(options.labelParams !== undefined ? { labelParams: { ...options.labelParams } } : {}),
      ...(options.phaseMode === 'determinate' ? { percent: 0 } : {}),
      cancellable: Boolean(options.cancellable),
    };
    this.operations.set(operationId, { event: initialEvent, controller, onCancel: options.onCancel, cancelling: false });
    this.notify();
    return { operationId, signal: controller.signal };
  }

  emit(event: ProgressEvent): void {
    if (this.disposed || !event || typeof event.operationId !== 'string' || event.operationId.trim().length === 0) return;
    const opId = event.operationId.trim();
    const existing = this.operations.get(opId);
    const normalized = normalizeEvent(event, existing?.event);
    const isTerminal = Boolean(normalized.done || normalized.cancelled);

    if (existing) {
      existing.event = normalized;
      if (normalized.cancelled && !existing.controller.signal.aborted) {
        try { existing.controller.abort(); } catch { /* Isole les erreurs AbortSignal */ }
      }
    } else if (!isTerminal) {
      this.operations.set(opId, { event: normalized, controller: new AbortController(), cancelling: false });
    }

    if (isTerminal) {
      const snapshot = this.buildSnapshot(existing ? undefined : normalized);
      this.notifyWithSnapshot(snapshot);
      this.operations.delete(opId);
      return;
    }
    this.notify();
  }

  complete(operationId: string, errorCode?: string): void {
    if (this.disposed || typeof operationId !== 'string' || operationId.trim().length === 0) return;
    const existing = this.operations.get(operationId.trim());
    if (!existing) return;
    const current = existing.event;
    const terminalPercent = current.phaseMode === 'determinate' ? (errorCode !== undefined ? current.percent ?? 0 : 100) : undefined;
    this.emit({
      ...current,
      ...(terminalPercent !== undefined ? { percent: terminalPercent } : {}),
      done: true, cancelled: false,
      ...(errorCode !== undefined ? { errorCode } : {}),
    });
  }

  cancel(operationId: string): boolean {
    if (this.disposed || typeof operationId !== 'string' || operationId.trim().length === 0) return false;
    const existing = this.operations.get(operationId.trim());
    if (!existing || !existing.event.cancellable || existing.cancelling) return false;
    existing.cancelling = true;
    try { if (!existing.controller.signal.aborted) existing.controller.abort(); } catch { /* Ignore */ }
    try { existing.onCancel?.(); } catch { /* Ignore */ }
    this.emit({ ...existing.event, done: false, cancelled: true });
    return true;
  }

  subscribe(listener: ProgressBusListener): () => void {
    if (this.disposed || typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  getActiveOperations(): readonly ProgressEvent[] { return this.buildSnapshot(); }
  isDisposed(): boolean { return this.disposed; }

  /** Annule proprement les opérations actives et vide tous les écouteurs. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const entry of this.operations.values()) {
      if (!entry.controller.signal.aborted) {
        try { entry.controller.abort(); } catch { /* Ignore */ }
      }
    }
    this.operations.clear();
    this.listeners.clear();
  }

  private buildSnapshot(extraTerminalEvent?: ProgressEvent): readonly ProgressEvent[] {
    const list: ProgressEvent[] = [];
    for (const entry of this.operations.values()) list.push(cloneProgressEvent(entry.event));
    if (extraTerminalEvent) list.push(cloneProgressEvent(extraTerminalEvent));
    return list;
  }

  private notify(): void { this.notifyWithSnapshot(this.buildSnapshot()); }

  private notifyWithSnapshot(snapshot: readonly ProgressEvent[]): void {
    if (this.disposed || this.listeners.size === 0) return;
    for (const listener of Array.from(this.listeners)) {
      try { listener(snapshot); } catch { /* Isole les erreurs d'abonnés */ }
    }
  }
}

export function createProgressBus(): ProgressBus { return new ProgressBus(); }

/** Raccorde `DataWorkerClient.onProgress` ou `ComputeWorkerClient.onProgress` sans fuite d'écouteur. */
export function bridgeWorkerProgress(
  bus: ProgressBusContract,
  onProgress: (fn: (event: ProgressEvent) => void) => () => void
): () => void {
  let active = true;
  const unsubscribe = onProgress((event: ProgressEvent) => {
    if (!active) return;
    bus.emit(event);
  });
  return () => {
    if (!active) return;
    active = false;
    unsubscribe();
  };
}
