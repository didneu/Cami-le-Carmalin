/**
 * @file src/data-engine/googleDriveAuthSession.ts
 * @description Session Google Drive OAuth2 PKCE (`S256`, sans secret client) résiliente
 *   (`ARCHITECTURE_TECHNIQUE §12.3`, lot `4.1d.4`) :
 *   1. Persistance chiffrée `AES-GCM-256` (`gdrive_session_enc`) dans `local_device_kv` ;
 *   2. Renouvellement silencieux proactif (`~50ᵉ min` ou `< 5 min`) avec verrou `inFlight` (`B1`) ;
 *   3. Contrôle au réveil (`visibilitychange` / `focus` / `online`) via hôte injectable ;
 *   4. Interception douce `401`/`403` -> `'auth_expired'` (`needsReconnectDrive: true`) & révocation.
 *   Compatible `tsconfig.worker.json` (zéro DOM, zéro `localStorage`, zéro popup bloquante).
 */

import type { DeltaSyncState, DeltaSyncStatus } from '../contracts/workers.ts';
import { deleteDeviceKv, getDeviceKv, setDeviceKv } from './spacesRepository.ts';
import {
  clearEncryptedGdriveSessionKv,
  loadEncryptedGdriveSessionKv,
  saveEncryptedGdriveSessionKv,
  type GdriveSessionTokenPayload,
} from './googleDriveKeyStore.ts';
import * as oauth from './googleDriveOAuthHelpers.ts';

export * from './googleDriveOAuthHelpers.ts';

const MAX_SAFE_TIMER_MS = 24 * 60 * 60 * 1000;

/** Gestionnaire résilient de session Google Drive OAuth2 PKCE (`4` mécanismes v2). */
export class GoogleDriveAuthSession {
  private readonly cfg: oauth.ResolvedGdriveSessionConfig;
  private session: GdriveSessionTokenPayload | null = null;
  private pendingPkce: oauth.PendingPkceRecord | null = null;
  private syncState: DeltaSyncState = 'idle';
  private needsReconnectDrive = false;
  private lastSuccessAtMs: number | null = null;
  private lastErrorCode: string | undefined = undefined;
  private lastSilentFailureAtMs = 0;

  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlightRefresh: Promise<boolean> | null = null;
  private inFlightWake: Promise<oauth.WakeUpCheckResult> | null = null;
  private disposed = false;

  private readonly hostCleanups: Array<() => void> = [];
  private readonly listeners = new Set<oauth.GoogleDriveAuthListener>();

  constructor(options: oauth.GoogleDriveAuthSessionOptions) {
    this.cfg = oauth.resolveGdriveSessionConfig(options);
    this.bindHostEvents();
  }

  private async flushDriverWrites(): Promise<void> {
    const flushable = this.cfg.driver as { flushPendingWrites?: () => Promise<void> };
    if (typeof flushable.flushPendingWrites === 'function') {
      await flushable.flushPendingWrites();
    }
  }

  private bindHostEvents(): void {
    const h = this.cfg.host;
    if (!h) return;
    if (h.subscribeVisibility) {
      this.hostCleanups.push(
        h.subscribeVisibility((hidden) => {
          if (this.disposed) return;
          if (hidden) this.clearRefreshTimer();
          else void this.handleWakeUpCheck('visibility');
        })
      );
    }
    if (h.subscribeFocus) {
      this.hostCleanups.push(
        h.subscribeFocus(() => {
          if (!this.disposed) void this.handleWakeUpCheck('focus');
        })
      );
    }
    if (h.subscribeNetwork) {
      this.hostCleanups.push(
        h.subscribeNetwork((online) => {
          if (this.disposed) return;
          if (!online) {
            this.markOfflineQueued();
            return;
          }
          void this.handleWakeUpCheck('online');
        })
      );
    }
  }

  private isOnline(): boolean {
    try {
      return this.cfg.host?.isOnline ? this.cfg.host.isOnline() : true;
    } catch {
      return true;
    }
  }

  private isHidden(): boolean {
    try {
      return this.cfg.host?.isHidden ? this.cfg.host.isHidden() : false;
    } catch {
      return false;
    }
  }

  private clearRefreshTimer(): void {
    if (this.refreshTimer === null) return;
    clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
  }

  private markOfflineQueued(): void {
    this.clearRefreshTimer();
    if (this.session && !this.needsReconnectDrive) {
      this.syncState = 'offline_queued';
      this.emitChange();
    }
  }

  private emitChange(): void {
    const snap = this.getSnapshot();
    const status = this.getDeltaSyncStatus();
    for (const fn of this.listeners) {
      try {
        fn(snap, status);
      } catch {
        // Isoler les observateurs
      }
    }
  }

  subscribe(listener: oauth.GoogleDriveAuthListener): () => void {
    if (this.disposed) return () => {};
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getDeltaSyncStatus(pendingOpsCount = 0): DeltaSyncStatus {
    return {
      transport: 'google_drive',
      state: this.syncState,
      lastSuccessAtMs: this.lastSuccessAtMs,
      pendingOpsCount: Math.max(0, Math.trunc(pendingOpsCount)),
      ...(this.needsReconnectDrive ? { needsReconnectDrive: true } : {}),
      ...(this.lastErrorCode ? { lastErrorCode: this.lastErrorCode } : {}),
    };
  }

  getSnapshot(): oauth.GoogleDriveAuthSnapshot {
    return {
      connected: Boolean(this.session?.accessToken) && !this.needsReconnectDrive,
      state: this.syncState,
      needsReconnectDrive: this.needsReconnectDrive,
      expiresAtMs: this.session ? this.session.expiresAtMs : null,
      issuedAtMs: this.session ? this.session.issuedAtMs : null,
      accountEmail: this.session?.accountEmail ?? null,
      accountDisplayName: this.session?.accountDisplayName ?? null,
      accountUserId: this.session?.accountUserId ?? null,
      hasRefreshTimer: this.refreshTimer !== null,
      inFlightRefresh: this.inFlightRefresh !== null,
      lastSuccessAtMs: this.lastSuccessAtMs,
      ...(this.lastErrorCode ? { lastErrorCode: this.lastErrorCode } : {}),
    };
  }

  /** Indique si le jeton courant entre dans la fenêtre de renouvellement (`~50ᵉ min` ou `< 5 min`). */
  isTokenRefreshDue(nowMs: number = this.cfg.nowFn()): boolean {
    if (!this.session?.accessToken) return false;
    return nowMs >= this.computeRefreshDueAtMs(this.session);
  }

  private computeRefreshDueAtMs(payload: GdriveSessionTokenPayload): number {
    const beforeExpiry = payload.expiresAtMs - this.cfg.refreshBeforeExpiryMs;
    const afterIssue = payload.issuedAtMs + this.cfg.refreshAfterIssueMs;
    return payload.expiresAtMs - payload.issuedAtMs > this.cfg.refreshBeforeExpiryMs * 2
      ? Math.min(beforeExpiry, afterIssue)
      : beforeExpiry;
  }

  private scheduleProactiveRefresh(): void {
    this.clearRefreshTimer();
    if (this.disposed || !this.session?.accessToken) return;
    if (this.needsReconnectDrive || !this.isOnline() || this.isHidden()) return;
    const delayMs = Math.max(
      0,
      Math.min(this.computeRefreshDueAtMs(this.session) - this.cfg.nowFn(), MAX_SAFE_TIMER_MS)
    );
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      if (!this.disposed) void this.refreshSilently({ reason: 'proactive_timer' });
    }, delayMs);
    oauth.unrefSessionTimer(this.refreshTimer);
  }

  /** Mécanisme 1 : restaure `gdrive_session_enc` depuis `local_device_kv` (corruption gérée). */
  async restoreSession(): Promise<oauth.GoogleDriveAuthSnapshot> {
    if (this.disposed) return this.getSnapshot();
    const loaded = await loadEncryptedGdriveSessionKv(this.cfg.driver, {
      backend: this.cfg.keyBackend,
      keyId: this.cfg.keyId,
      purgeCorrupted: true,
    });
    if (loaded.corrupted) {
      await this.flushDriverWrites();
      this.session = null;
      this.clearRefreshTimer();
      this.syncState = 'auth_expired';
      this.needsReconnectDrive = true;
      this.lastErrorCode = 'GDRIVE_SESSION_CORRUPTED';
      this.emitChange();
      return this.getSnapshot();
    }
    this.session = loaded.payload;
    if (!loaded.payload) {
      this.clearRefreshTimer();
      this.syncState = 'idle';
      this.needsReconnectDrive = false;
      this.lastErrorCode = undefined;
      this.emitChange();
      return this.getSnapshot();
    }
    if (loaded.payload.authExpired || !loaded.payload.accessToken) {
      this.clearRefreshTimer();
      this.syncState = 'auth_expired';
      this.needsReconnectDrive = true;
      this.lastErrorCode = loaded.payload.lastErrorCode ?? 'AUTH_EXPIRED';
      this.emitChange();
      return this.getSnapshot();
    }
    this.needsReconnectDrive = false;
    this.lastErrorCode = undefined;
    this.syncState = this.isOnline() ? 'idle' : 'offline_queued';
    this.scheduleProactiveRefresh();
    this.emitChange();
    return this.getSnapshot();
  }

  /** Démarre le flux OAuth2 (popup navigateur `token` si `openInteractivePopup` est fourni, sinon PKCE `code` natif). */
  async startInteractiveAuth(options?: {
    readonly mode?: 'interactive' | 'reconnect';
    readonly loginHint?: string;
    readonly responseType?: 'code' | 'token';
  }): Promise<{ readonly authUrl: string; readonly state: string; readonly codeChallenge: string }> {
    if (this.disposed) throw new Error('Session Google Drive fermée (disposed).');
    const pkce = await oauth.createOAuthPkcePair();
    const usePopup = typeof this.cfg.host?.openInteractivePopup === 'function';
    const responseType = options?.responseType ?? (usePopup ? 'token' : 'code');
    const pending: oauth.PendingPkceRecord = {
      state: pkce.state,
      codeVerifier: pkce.codeVerifier,
      redirectUri: this.cfg.redirectUri,
      createdAtMs: Math.trunc(this.cfg.nowFn()),
    };
    this.pendingPkce = pending;
    setDeviceKv(this.cfg.driver, oauth.GDRIVE_PENDING_PKCE_KV_KEY, pending, pending.createdAtMs);
    await this.flushDriverWrites();
    const authUrl = oauth.buildGoogleDriveAuthUrl({
      clientId: this.cfg.clientId,
      redirectUri: this.cfg.redirectUri,
      codeChallenge: pkce.codeChallenge,
      state: pkce.state,
      scope: this.cfg.scope,
      mode: options?.mode ?? (this.needsReconnectDrive ? 'reconnect' : 'interactive'),
      responseType,
      loginHint: options?.loginHint ?? this.session?.accountEmail,
    });
    if (usePopup) {
      const grant = await this.cfg.host!.openInteractivePopup!({
        authUrl,
        state: pkce.state,
        responseType,
      });
      if (grant && oauth.trimStr(grant.accessToken)) {
        this.pendingPkce = null;
        deleteDeviceKv(this.cfg.driver, oauth.GDRIVE_PENDING_PKCE_KV_KEY);
        await this.flushDriverWrites();
        await this.applyNewTokenGrant(grant);
      }
    } else if (this.cfg.host?.navigateToAuthUrl) {
      await this.cfg.host.navigateToAuthUrl(authUrl);
    }
    return { authUrl, state: pkce.state, codeChallenge: pkce.codeChallenge };
  }

  /** Consomme le retour OAuth2 PKCE (`code` sans secret client ou jeton GIS). */
  async consumeOAuthCallback(
    input: oauth.OAuthCallbackInput,
    signal?: AbortSignal
  ): Promise<oauth.GoogleDriveAuthSnapshot> {
    if (this.disposed) throw new Error('Session Google Drive fermée (disposed).');
    const params = oauth.parseOAuthCallbackParams(input);
    if (params.error) {
      this.pendingPkce = null;
      deleteDeviceKv(this.cfg.driver, oauth.GDRIVE_PENDING_PKCE_KV_KEY);
      await this.flushDriverWrites();
      this.lastErrorCode = `OAUTH_${params.error.toUpperCase()}`;
      this.syncState = 'error';
      this.emitChange();
      throw new Error(`Autorisation Google Drive refusée : ${params.error}.`);
    }
    const state = oauth.trimStr(params.state);
    const stored =
      this.pendingPkce ??
      getDeviceKv<oauth.PendingPkceRecord>(this.cfg.driver, oauth.GDRIVE_PENDING_PKCE_KV_KEY) ??
      null;
    this.pendingPkce = null;
    deleteDeviceKv(this.cfg.driver, oauth.GDRIVE_PENDING_PKCE_KV_KEY);
    await this.flushDriverWrites();
    if (!state || !stored || stored.state !== state) {
      throw new Error('Paramètre OAuth2 state invalide ou absent.');
    }
    if (this.cfg.nowFn() - stored.createdAtMs > oauth.GDRIVE_PENDING_STATE_MAX_AGE_MS) {
      throw new Error('Délai du flux OAuth2 PKCE dépassé.');
    }
    const outcome = await oauth.resolveOAuthCallbackGrant(this.cfg, params, stored, signal);
    if (outcome.authFailureStatus) {
      await this.notifyHttpAuthFailure(outcome.authFailureStatus, 'PKCE_EXCHANGE_REJECTED');
      throw new Error(`Échange PKCE refusé (HTTP ${outcome.httpStatus}).`);
    }
    if (!outcome.grant) {
      throw new Error(`Échec échange PKCE (HTTP ${outcome.httpStatus}).`);
    }
    return this.applyNewTokenGrant(outcome.grant, signal);
  }

  /** Applique un jeton obtenu directement via GIS token client (sans redirection). */
  async applyDirectTokenGrant(
    grant: oauth.OAuthTokenGrantResult,
    signal?: AbortSignal
  ): Promise<oauth.GoogleDriveAuthSnapshot> {
    if (this.disposed) throw new Error('Session Google Drive fermée (disposed).');
    return this.applyNewTokenGrant(grant, signal);
  }

  private async applyNewTokenGrant(
    grant: oauth.OAuthTokenGrantResult,
    signal?: AbortSignal
  ): Promise<oauth.GoogleDriveAuthSnapshot> {
    const nowMs = Math.trunc(this.cfg.nowFn());
    const nextPayload = await oauth.buildNextSessionPayload(this.cfg, grant, this.session, nowMs, signal);
    await saveEncryptedGdriveSessionKv(this.cfg.driver, nextPayload, {
      backend: this.cfg.keyBackend,
      keyId: this.cfg.keyId,
      nowMs,
    });
    await this.flushDriverWrites();
    this.session = nextPayload;
    this.needsReconnectDrive = false;
    this.lastErrorCode = undefined;
    this.lastSuccessAtMs = nowMs;
    this.lastSilentFailureAtMs = 0;
    this.syncState = this.isOnline() ? 'idle' : 'offline_queued';
    this.scheduleProactiveRefresh();
    this.emitChange();
    return this.getSnapshot();
  }

  /** Mécanisme 2 : renouvellement silencieux proactif avec anti-réentrance `inFlight` (`B1`). */
  async refreshSilently(options?: {
    readonly reason?: 'proactive_timer' | 'wake_up' | 'on_demand';
    readonly force?: boolean;
    readonly signal?: AbortSignal;
  }): Promise<boolean> {
    if (this.disposed) return false;
    if (this.inFlightRefresh) return this.inFlightRefresh;
    const task = this.executeSilentRefresh(options);
    this.inFlightRefresh = task;
    try {
      return await task;
    } finally {
      if (this.inFlightRefresh === task) this.inFlightRefresh = null;
    }
  }

  private async executeSilentRefresh(options?: {
    readonly reason?: 'proactive_timer' | 'wake_up' | 'on_demand';
    readonly force?: boolean;
    readonly signal?: AbortSignal;
  }): Promise<boolean> {
    if (this.disposed || !this.session) return false;
    if (!this.isOnline()) {
      this.markOfflineQueued();
      return false;
    }
    if (
      !options?.force &&
      this.lastSilentFailureAtMs > 0 &&
      this.cfg.nowFn() - this.lastSilentFailureAtMs < this.cfg.silentCooldownMs
    ) {
      return false;
    }
    try {
      let grant: oauth.OAuthTokenGrantResult | null = null;
      if (this.session.refreshToken) {
        const outcome = await oauth.postOAuthTokenGrant({
          fetchImpl: this.cfg.host?.fetchImpl,
          tokenEndpoint: this.cfg.tokenEndpoint,
          fields: {
            grant_type: 'refresh_token',
            client_id: this.cfg.clientId,
            refresh_token: this.session.refreshToken,
          },
          fallbackScope: this.cfg.scope,
          timeoutMs: this.cfg.networkTimeoutMs,
          treat400AsAuthFailure: true,
          signal: options?.signal,
        });
        if (outcome.authFailureStatus) {
          await this.notifyHttpAuthFailure(outcome.authFailureStatus, 'SILENT_REFRESH_REJECTED');
          return false;
        }
        grant = outcome.grant;
      } else if (this.cfg.host?.requestSilentToken) {
        grant = await this.cfg.host.requestSilentToken({
          clientId: this.cfg.clientId,
          scope: this.cfg.scope,
          loginHint: this.session.accountEmail,
          signal: options?.signal,
        });
      }
      if (this.disposed) return false;
      if (!grant || !oauth.trimStr(grant.accessToken)) {
        this.lastSilentFailureAtMs = this.cfg.nowFn();
        if (this.cfg.nowFn() >= this.session.expiresAtMs) {
          await this.notifyHttpAuthFailure(401, 'SILENT_REFRESH_UNAVAILABLE');
        }
        return false;
      }
      await this.applyNewTokenGrant(grant, options?.signal);
      return true;
    } catch {
      this.lastSilentFailureAtMs = this.cfg.nowFn();
      return false;
    }
  }

  /** Retourne un jeton d'accès valide en renouvelant proactivement si `< 5 min` / `~50ᵉ min`. */
  async getValidAccessToken(signal?: AbortSignal): Promise<string | null> {
    if (this.disposed || this.needsReconnectDrive) return null;
    if (!this.session) await this.restoreSession();
    if (!this.session || this.needsReconnectDrive) return null;
    if (this.isTokenRefreshDue()) await this.refreshSilently({ reason: 'on_demand', signal });
    if (!this.session || this.needsReconnectDrive || !this.session.accessToken) return null;
    if (this.cfg.nowFn() >= this.session.expiresAtMs) {
      await this.notifyHttpAuthFailure(401, 'TOKEN_EXPIRED');
      return null;
    }
    return this.session.accessToken;
  }

  /** Mécanisme 3 : contrôle au réveil (`visibilitychange`, `focus`, `online`) anti-réentrant. */
  async handleWakeUpCheck(
    trigger: oauth.WakeUpCheckTrigger = 'manual',
    signal?: AbortSignal
  ): Promise<oauth.WakeUpCheckResult> {
    if (this.disposed) {
      return { trigger, action: 'ignored_disposed', needsReconnectDrive: this.needsReconnectDrive };
    }
    if (this.inFlightWake) return this.inFlightWake;
    const task = this.executeWakeUpCheck(trigger, signal);
    this.inFlightWake = task;
    try {
      return await task;
    } finally {
      if (this.inFlightWake === task) this.inFlightWake = null;
    }
  }

  private async executeWakeUpCheck(
    trigger: oauth.WakeUpCheckTrigger,
    signal?: AbortSignal
  ): Promise<oauth.WakeUpCheckResult> {
    if (!this.isOnline()) {
      this.markOfflineQueued();
      return { trigger, action: 'offline', needsReconnectDrive: this.needsReconnectDrive };
    }
    if (!this.session) await this.restoreSession();
    if (!this.session) {
      return { trigger, action: 'no_session', needsReconnectDrive: this.needsReconnectDrive };
    }
    if (this.needsReconnectDrive || this.session.authExpired) {
      return { trigger, action: 'auth_required', needsReconnectDrive: true };
    }
    if (this.cfg.nowFn() >= this.session.expiresAtMs || this.isTokenRefreshDue()) {
      const ok = await this.refreshSilently({ reason: 'wake_up', signal });
      return {
        trigger,
        action: ok ? 'refreshed' : 'refresh_failed',
        needsReconnectDrive: this.needsReconnectDrive,
      };
    }
    if (this.syncState === 'offline_queued') {
      this.syncState = 'idle';
      this.emitChange();
    }
    this.scheduleProactiveRefresh();
    return { trigger, action: 'valid', needsReconnectDrive: false };
  }

  /** Mécanisme 4 : interception douce `401`/`403` -> `'auth_expired'` (`needsReconnectDrive: true`). */
  async notifyHttpAuthFailure(statusCode: 401 | 403, errorCode?: string): Promise<DeltaSyncStatus> {
    if (statusCode !== 401 && statusCode !== 403) return this.getDeltaSyncStatus();
    this.clearRefreshTimer();
    const resolvedError = oauth.trimStr(errorCode) || `GDRIVE_HTTP_${statusCode}`;
    const nowMs = Math.trunc(this.cfg.nowFn());
    this.syncState = 'auth_expired';
    this.needsReconnectDrive = true;
    this.lastErrorCode = resolvedError;

    if (this.session) {
      const expired = oauth.buildExpiredGdrivePayload(this.session, nowMs, resolvedError);
      this.session = expired;
      try {
        await saveEncryptedGdriveSessionKv(this.cfg.driver, expired, {
          backend: this.cfg.keyBackend,
          keyId: this.cfg.keyId,
          nowMs,
        });
        await this.flushDriverWrites();
      } catch {
        // Préserver la bascule douce
      }
    }
    this.emitChange();
    return this.getDeltaSyncStatus();
  }

  /** Déconnecte proprement, purge clé/session locales et révoque le jeton en best-effort. */
  async signOutAndRevokeBestEffort(signal?: AbortSignal): Promise<{ readonly revokedRemotely: boolean }> {
    const tokenToRevoke = this.session?.refreshToken || this.session?.accessToken || '';
    this.clearRefreshTimer();
    this.session = null;
    this.pendingPkce = null;
    this.syncState = 'idle';
    this.needsReconnectDrive = false;
    this.lastErrorCode = undefined;
    this.lastSilentFailureAtMs = 0;

    deleteDeviceKv(this.cfg.driver, oauth.GDRIVE_PENDING_PKCE_KV_KEY);
    await clearEncryptedGdriveSessionKv(this.cfg.driver, {
      backend: this.cfg.keyBackend,
      keyId: this.cfg.keyId,
      deleteKey: true,
    });
    await this.flushDriverWrites();
    this.emitChange();

    if (!tokenToRevoke || !this.isOnline()) return { revokedRemotely: false };
    const revokedRemotely = await oauth.revokeGoogleDriveTokenHttp({
      fetchImpl: this.cfg.host?.fetchImpl,
      revokeEndpoint: this.cfg.revokeEndpoint,
      token: tokenToRevoke,
      timeoutMs: this.cfg.networkTimeoutMs,
      signal,
    });
    return { revokedRemotely };
  }

  /** Nettoie timers, abonnements hôtes et jetons RAM sans effacer la session persistée. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearRefreshTimer();
    while (this.hostCleanups.length > 0) {
      try {
        this.hostCleanups.pop()?.();
      } catch {
        // ignore
      }
    }
    this.session = null;
    this.pendingPkce = null;
    this.listeners.clear();
  }
}
