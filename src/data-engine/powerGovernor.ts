/**
 * @file src/data-engine/powerGovernor.ts
 * @description Gouverneur d'énergie et de veille adaptative (`PowerAndSyncGovernor`, lot `4.1d.2`) :
 *   recul progressif `15s -> 30s -> 60s -> 120s -> 300s -> pause`, seuil batterie `< 20 %` (`×3`),
 *   pause visibilité masquée / hors-ligne, reprise immédiate sur réveil, hôte injectable sans
 *   `window`/`document` (`tsconfig.worker.json`) et `dispose()` sans fuite d'écouteurs.
 */

import type { DeltaSyncTransportKind } from '../contracts/workers.ts';

export const ADAPTIVE_SYNC_BACKOFF_STEPS_MS = [15_000, 30_000, 60_000, 120_000, 300_000] as const;
export const ADAPTIVE_SYNC_MAX_IDLE_MS = 300_000;
export const LOW_BATTERY_LEVEL_THRESHOLD = 0.20;
export const LOW_POWER_INTERVAL_MULTIPLIER = 3;

const USER_ACTIVITY_THROTTLE_MS = 2_500;
const EXTERNAL_EVENT_DEBOUNCE_MS = 220;
const MIN_AUTOSAVE_MS = 15_000;

export interface PowerBatteryManagerLike {
  readonly charging: boolean;
  readonly level: number;
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
}

export interface PowerGovernorHostAdapter {
  isHidden?(): boolean;
  isOnline?(): boolean;
  getBattery?(): Promise<PowerBatteryManagerLike | null>;
  setLowPowerAttribute?(active: boolean): void;
  onIdleSleep?(): void;
  subscribeVisibility?(listener: (hidden: boolean) => void): () => void;
  subscribeNetwork?(listener: (online: boolean) => void): () => void;
  subscribeLifecycle?(listener: (event: 'sleep' | 'wake') => void): () => void;
}

export interface BatteryStateSnapshot {
  readonly supported: boolean;
  readonly charging: boolean;
  readonly level: number;
  readonly lowPowerActive: boolean;
}

export interface PowerGovernorSnapshot {
  readonly sleeping: boolean;
  readonly offlinePaused: boolean;
  readonly lowPowerMode: boolean;
  readonly batteryCharging: boolean;
  readonly batteryLevel: number;
  readonly transportKind: DeltaSyncTransportKind;
  readonly nativeObserverActive: boolean;
  readonly backoffStepIndex: number;
  readonly nextSyncDelayMs: number | null;
  readonly pausedForInactivity: boolean;
  readonly hasActiveSyncTimer: boolean;
  readonly hasActiveSecondaryAutosaveTimer: boolean;
  readonly activeTimerCount: number;
}

export type PowerGovernorListener = (snapshot: PowerGovernorSnapshot) => void;

export interface PowerGovernorOptions {
  readonly now?: () => number;
  readonly host?: PowerGovernorHostAdapter;
}

export interface ConfigurePowerTimersParams {
  readonly baseAutosaveDelayMs: number;
  readonly transportKind?: DeltaSyncTransportKind;
  readonly onAdaptiveSyncCheck: () => Promise<boolean | void>;
  readonly onSecondaryAutosaveTick: () => void;
  readonly onWakeCheck?: () => void;
}

function unrefTimer(timer: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>): void {
  (timer as unknown as { unref?: () => void })?.unref?.();
}

export class PowerAndSyncGovernor {
  private sleeping = false;
  private offlinePaused = false;
  private disposed = false;
  private batterySupported = false;
  private batteryCharging = true;
  private batteryLevel = 1;
  private manualBattery: { charging: boolean; level: number } | null = null;
  private batteryBound = false;
  private batteryCleanup: (() => void) | null = null;
  private readonly hostCleanups: Array<() => void> = [];

  private transportKind: DeltaSyncTransportKind = 'local_folder';
  private nativeObserverActive = false;
  private backoffStepIndex = 0;
  private pausedForInactivity = false;
  private nextSyncDelayMs: number | null = null;
  private lastUserActivityAtMs: number;
  private lastActivityHandledAtMs = 0;

  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private autosaveTimer: ReturnType<typeof setInterval> | null = null;
  private baseAutosaveMs = 300_000;

  private onSyncCheck: (() => Promise<boolean | void>) | null = null;
  private onAutosave: (() => void) | null = null;
  private onWake: (() => void) | null = null;
  private readonly listeners = new Set<PowerGovernorListener>();
  private readonly nowFn: () => number;
  private readonly host?: PowerGovernorHostAdapter;

  constructor(options?: PowerGovernorOptions) {
    this.nowFn = options?.now ?? (() => Date.now());
    this.host = options?.host;
    this.lastUserActivityAtMs = this.nowFn();
    this.offlinePaused = this.host?.isOnline?.() === false;
    this.sleeping = this.host?.isHidden?.() === true;
    this.bindHostEvents();
  }

  private bindHostEvents(): void {
    const h = this.host;
    if (!h) return;
    if (h.subscribeVisibility) {
      this.hostCleanups.push(
        h.subscribeVisibility((hidden) => {
          if (this.disposed) return;
          if (hidden) this.enterSleep();
          else this.wakeUp({ triggerImmediateCheck: true });
        })
      );
    }
    if (h.subscribeNetwork) {
      this.hostCleanups.push(
        h.subscribeNetwork((online) => {
          if (!this.disposed) this.setOnlineState(online);
        })
      );
    }
    if (h.subscribeLifecycle) {
      this.hostCleanups.push(
        h.subscribeLifecycle((ev) => {
          if (this.disposed) return;
          if (ev === 'sleep') this.enterSleep();
          else this.wakeUp({ triggerImmediateCheck: true });
        })
      );
    }
  }

  private batteryState(): { charging: boolean; level: number } {
    return this.manualBattery ?? { charging: this.batteryCharging, level: this.batteryLevel };
  }

  isSleeping(): boolean {
    return this.sleeping;
  }

  isOfflinePaused(): boolean {
    return this.offlinePaused;
  }

  isLowPowerMode(): boolean {
    const { charging, level } = this.batteryState();
    return !charging && Number.isFinite(level) && level >= 0 && level < LOW_BATTERY_LEVEL_THRESHOLD;
  }

  getSecondaryIntervalMultiplier(): number {
    return this.isLowPowerMode() ? LOW_POWER_INTERVAL_MULTIPLIER : 1;
  }

  getBatterySnapshot(): BatteryStateSnapshot {
    const { charging, level } = this.batteryState();
    return {
      supported: this.batterySupported || this.manualBattery !== null,
      charging,
      level,
      lowPowerActive: this.isLowPowerMode(),
    };
  }

  getSnapshot(): PowerGovernorSnapshot {
    const hasSync = this.syncTimer !== null;
    const hasSec = this.autosaveTimer !== null;
    const bat = this.getBatterySnapshot();
    return {
      sleeping: this.sleeping,
      offlinePaused: this.offlinePaused,
      lowPowerMode: bat.lowPowerActive,
      batteryCharging: bat.charging,
      batteryLevel: bat.level,
      transportKind: this.transportKind,
      nativeObserverActive: this.nativeObserverActive,
      backoffStepIndex: this.backoffStepIndex,
      nextSyncDelayMs: this.nextSyncDelayMs,
      pausedForInactivity: this.pausedForInactivity,
      hasActiveSyncTimer: hasSync,
      hasActiveSecondaryAutosaveTimer: hasSec,
      activeTimerCount: (hasSync ? 1 : 0) + (this.debounceTimer ? 1 : 0) + (hasSec ? 1 : 0),
    };
  }

  subscribe(listener: PowerGovernorListener): () => void {
    if (this.disposed) return () => {};
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange(): void {
    try {
      this.host?.setLowPowerAttribute?.(this.isLowPowerMode());
    } catch {
      // ignore
    }
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // ignore
      }
    }
  }

  private isSyncPaused(): boolean {
    return this.disposed || this.sleeping || this.offlinePaused;
  }

  async initBatteryMonitor(): Promise<void> {
    if (this.disposed || this.batteryBound || typeof this.host?.getBattery !== 'function') return;
    this.batteryBound = true;
    try {
      const battery = await this.host.getBattery();
      if (this.disposed || !battery || typeof battery !== 'object') return;
      this.batterySupported = true;
      const refresh = (): void => {
        if (this.disposed) return;
        const prevLow = this.isLowPowerMode();
        this.batteryCharging = Boolean(battery.charging);
        this.batteryLevel = Number.isFinite(battery.level) ? Math.max(0, Math.min(1, battery.level)) : 1;
        if (prevLow !== this.isLowPowerMode()) {
          this.rearmAutosave();
          this.scheduleNextTick();
          this.emitChange();
        }
      };
      refresh();
      battery.addEventListener?.('chargingchange', refresh);
      battery.addEventListener?.('levelchange', refresh);
      this.batteryCleanup = () => {
        battery.removeEventListener?.('chargingchange', refresh);
        battery.removeEventListener?.('levelchange', refresh);
      };
    } catch {
      // ignore
    }
  }

  setManualBatteryStateForTest(state: { charging: boolean; level: number } | null): void {
    if (this.disposed) return;
    const prevLow = this.isLowPowerMode();
    this.manualBattery = state
      ? { charging: Boolean(state.charging), level: Math.max(0, Math.min(1, Number(state.level))) }
      : null;
    if (prevLow !== this.isLowPowerMode()) {
      this.rearmAutosave();
      this.scheduleNextTick();
    }
    this.emitChange();
  }

  setOnlineState(online: boolean): void {
    if (this.disposed || this.offlinePaused === !online) return;
    this.offlinePaused = !online;
    if (this.offlinePaused) {
      this.clearSyncTimers();
      this.emitChange();
      return;
    }
    this.lastUserActivityAtMs = this.nowFn();
    this.backoffStepIndex = 0;
    this.pausedForInactivity = false;
    if (!this.sleeping) {
      this.scheduleNextTick();
      this.emitChange();
      this.onWake?.();
    } else {
      this.emitChange();
    }
  }

  private clearSyncTimers(): void {
    if (this.syncTimer !== null) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.nextSyncDelayMs = null;
  }

  private clearAllTimers(): void {
    this.clearSyncTimers();
    if (this.autosaveTimer !== null) {
      clearInterval(this.autosaveTimer);
      this.autosaveTimer = null;
    }
  }

  private rearmAutosave(): void {
    if (this.autosaveTimer !== null) {
      clearInterval(this.autosaveTimer);
      this.autosaveTimer = null;
    }
    if (this.disposed || this.sleeping || !this.onAutosave) return;
    const delay = Math.max(MIN_AUTOSAVE_MS, Math.round(this.baseAutosaveMs * this.getSecondaryIntervalMultiplier()));
    this.autosaveTimer = setInterval(() => {
      if (!this.disposed && !this.sleeping && !this.host?.isHidden?.()) this.onAutosave?.();
    }, delay);
    unrefTimer(this.autosaveTimer);
  }

  configureTimers(params: ConfigurePowerTimersParams): void {
    if (this.disposed) return;
    this.baseAutosaveMs = Math.max(MIN_AUTOSAVE_MS, Math.trunc(params.baseAutosaveDelayMs));
    if (params.transportKind) this.transportKind = params.transportKind;
    this.onSyncCheck = params.onAdaptiveSyncCheck;
    this.onAutosave = params.onSecondaryAutosaveTick;
    if (params.onWakeCheck) this.onWake = params.onWakeCheck;
    this.backoffStepIndex = 0;
    this.pausedForInactivity = false;
    this.offlinePaused = this.host?.isOnline?.() === false;
    if (this.host?.isHidden?.()) {
      this.enterSleep();
      return;
    }
    this.sleeping = false;
    this.rearmAutosave();
    this.scheduleNextTick();
    this.emitChange();
  }

  setActiveTransportKind(kind: DeltaSyncTransportKind): void {
    if (this.disposed || this.transportKind === kind) return;
    this.transportKind = kind;
    this.backoffStepIndex = 0;
    this.pausedForInactivity = false;
    this.scheduleNextTick();
    this.emitChange();
  }

  setNativeObserverActive(active: boolean): void {
    if (this.disposed || this.nativeObserverActive === Boolean(active)) return;
    this.nativeObserverActive = Boolean(active);
    this.backoffStepIndex = 0;
    this.pausedForInactivity = false;
    this.scheduleNextTick();
    this.emitChange();
  }

  private scheduleNextTick(): void {
    if (this.syncTimer !== null) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    this.nextSyncDelayMs = null;
    if (this.isSyncPaused() || !this.onSyncCheck) return;
    if (this.transportKind === 'none' || this.nativeObserverActive) {
      this.pausedForInactivity = false;
      return;
    }
    const maxIdx = ADAPTIVE_SYNC_BACKOFF_STEPS_MS.length - 1;
    if (this.backoffStepIndex >= maxIdx && this.nowFn() - this.lastUserActivityAtMs >= ADAPTIVE_SYNC_MAX_IDLE_MS) {
      this.pausedForInactivity = true;
      return;
    }
    this.pausedForInactivity = false;
    const idx = Math.max(0, Math.min(maxIdx, this.backoffStepIndex));
    const delay = Math.round(ADAPTIVE_SYNC_BACKOFF_STEPS_MS[idx] * this.getSecondaryIntervalMultiplier());
    this.nextSyncDelayMs = delay;
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      this.nextSyncDelayMs = null;
      void this.executeTick();
    }, delay);
    unrefTimer(this.syncTimer);
  }

  private async executeTick(): Promise<void> {
    if (this.isSyncPaused() || !this.onSyncCheck) return;
    if (this.host?.isHidden?.()) {
      this.enterSleep();
      return;
    }
    let found = false;
    try {
      found = Boolean(await this.onSyncCheck());
    } catch {
      // ignore
    }
    if (this.isSyncPaused()) return;
    if (found) this.backoffStepIndex = 0;
    else if (this.backoffStepIndex < ADAPTIVE_SYNC_BACKOFF_STEPS_MS.length - 1) this.backoffStepIndex += 1;
    this.scheduleNextTick();
    this.emitChange();
  }

  notifyUserActivity(force = false): void {
    if (this.disposed) return;
    const now = this.nowFn();
    if (!force && now - this.lastActivityHandledAtMs < USER_ACTIVITY_THROTTLE_MS) return;
    this.lastActivityHandledAtMs = now;
    this.lastUserActivityAtMs = now;
    if (this.isSyncPaused()) return;
    const shouldRearm = this.backoffStepIndex > 0 || this.pausedForInactivity;
    this.backoffStepIndex = 0;
    if (shouldRearm) {
      this.pausedForInactivity = false;
      this.scheduleNextTick();
      this.emitChange();
    }
  }

  notifyExternalChangeDetected(): void {
    if (this.disposed) return;
    this.lastUserActivityAtMs = this.nowFn();
    this.backoffStepIndex = 0;
    this.pausedForInactivity = false;
    if (this.isSyncPaused()) return;
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      if (this.isSyncPaused()) return;
      if (this.onWake) this.onWake();
      else if (this.onSyncCheck) void this.onSyncCheck();
      this.scheduleNextTick();
      this.emitChange();
    }, EXTERNAL_EVENT_DEBOUNCE_MS);
    unrefTimer(this.debounceTimer);
  }

  enterSleep(): void {
    this.clearAllTimers();
    try {
      this.host?.onIdleSleep?.();
    } catch {
      // ignore
    }
    if (!this.sleeping) {
      this.sleeping = true;
      this.emitChange();
    }
  }

  wakeUp(options?: { readonly triggerImmediateCheck?: boolean }): void {
    if (this.disposed) return;
    const wasSleeping = this.sleeping;
    this.sleeping = false;
    this.lastUserActivityAtMs = this.nowFn();
    this.backoffStepIndex = 0;
    this.pausedForInactivity = false;
    this.rearmAutosave();
    this.scheduleNextTick();
    if (wasSleeping) this.emitChange();
    if (!this.offlinePaused && options?.triggerImmediateCheck !== false && this.onWake) {
      this.onWake();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearAllTimers();
    try {
      this.batteryCleanup?.();
    } catch {
      // ignore
    }
    this.batteryCleanup = null;
    while (this.hostCleanups.length > 0) {
      try {
        this.hostCleanups.pop()?.();
      } catch {
        // ignore
      }
    }
    this.onSyncCheck = null;
    this.onAutosave = null;
    this.onWake = null;
    this.listeners.clear();
  }
}
