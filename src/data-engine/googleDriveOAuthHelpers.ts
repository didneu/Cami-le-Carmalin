/**
 * @file src/data-engine/googleDriveOAuthHelpers.ts
 * @description Contrats, constantes, primitives PKCE `S256` et échanges HTTP bornés (`B1`)
 *   de la session Google Drive OAuth2 sans secret client (`lot 4.1d.4`, frère sans cycle de
 *   `googleDriveAuthSession.ts`, compatible `tsconfig.worker.json`, zéro `localStorage`).
 */

import type { JsonObject } from '../contracts/core.ts';
import type { DeltaSyncState, DeltaSyncStatus } from '../contracts/workers.ts';
import type { SqlStorageDriver } from './sqlDriver.ts';
import {
  bytesToBase64,
  createIndexedDbGdriveKeyBackend,
  GDRIVE_DEFAULT_AES_KEY_ID,
  toExactArrayBuffer,
  type GdriveCryptoKeyBackend,
  type GdriveSessionTokenPayload,
} from './googleDriveKeyStore.ts';

export const GOOGLE_DRIVE_OAUTH_SCOPE = 'https://www.googleapis.com/auth/drive';
export const GOOGLE_OAUTH_AUTHORIZE_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_OAUTH_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
export const GOOGLE_OAUTH_REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
export const GOOGLE_DRIVE_ABOUT_ENDPOINT =
  'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,permissionId)';

export const GDRIVE_PENDING_PKCE_KV_KEY = 'gdrive_oauth_pkce_pending';
export const GDRIVE_PROACTIVE_REFRESH_BEFORE_EXPIRY_MS = 5 * 60 * 1000;
export const GDRIVE_PROACTIVE_REFRESH_AFTER_ISSUE_MS = 50 * 60 * 1000;
export const GDRIVE_PENDING_STATE_MAX_AGE_MS = 10 * 60 * 1000;
export const DEFAULT_GDRIVE_TOKEN_LIFETIME_SEC = 3600;

const DEFAULT_NETWORK_TIMEOUT_MS = 10_000;
const DEFAULT_SILENT_COOLDOWN_MS = 30_000;
const encoder = new TextEncoder();

export interface OAuthPkcePair {
  readonly codeVerifier: string;
  readonly codeChallenge: string;
  readonly codeChallengeMethod: 'S256';
  readonly state: string;
}

export interface BuildGoogleDriveAuthUrlParams {
  readonly clientId: string;
  readonly redirectUri: string;
  readonly codeChallenge: string;
  readonly state: string;
  readonly scope?: string;
  readonly mode?: 'interactive' | 'reconnect' | 'silent';
  readonly responseType?: 'code' | 'token';
  readonly loginHint?: string;
  readonly authorizeEndpoint?: string;
}

export interface OAuthCallbackInput {
  readonly url?: string;
  readonly search?: string;
  readonly hash?: string;
}

export interface OAuthTokenGrantResult {
  readonly accessToken: string;
  readonly refreshToken?: string;
  readonly expiresInSec?: number;
  readonly expiresAtMs?: number;
  readonly scope?: string;
  readonly tokenType?: string;
  readonly accountEmail?: string;
  readonly accountDisplayName?: string;
  readonly accountUserId?: string;
}

export interface OAuthHostAdapter {
  navigateToAuthUrl?(authUrl: string): Promise<void> | void;
  openInteractivePopup?(params: {
    readonly authUrl: string;
    readonly state: string;
    readonly responseType: 'code' | 'token';
  }): Promise<OAuthTokenGrantResult | null>;
  requestSilentToken?(params: {
    readonly clientId: string;
    readonly scope: string;
    readonly loginHint?: string;
    readonly signal?: AbortSignal;
  }): Promise<OAuthTokenGrantResult | null>;
  isOnline?(): boolean;
  isHidden?(): boolean;
  subscribeVisibility?(listener: (hidden: boolean) => void): () => void;
  subscribeFocus?(listener: () => void): () => void;
  subscribeNetwork?(listener: (online: boolean) => void): () => void;
  fetchImpl?: typeof fetch;
}

export interface GoogleDriveAuthSnapshot {
  readonly connected: boolean;
  readonly state: DeltaSyncState;
  readonly needsReconnectDrive: boolean;
  readonly expiresAtMs: number | null;
  readonly issuedAtMs: number | null;
  readonly accountEmail: string | null;
  readonly accountDisplayName: string | null;
  readonly accountUserId: string | null;
  readonly hasRefreshTimer: boolean;
  readonly inFlightRefresh: boolean;
  readonly lastSuccessAtMs: number | null;
  readonly lastErrorCode?: string;
}

export type GoogleDriveAuthListener = (
  snapshot: GoogleDriveAuthSnapshot,
  status: DeltaSyncStatus
) => void;

export type WakeUpCheckTrigger = 'visibility' | 'focus' | 'online' | 'manual';

export interface WakeUpCheckResult {
  readonly trigger: WakeUpCheckTrigger;
  readonly action:
    | 'ignored_disposed'
    | 'offline'
    | 'no_session'
    | 'auth_required'
    | 'valid'
    | 'refreshed'
    | 'refresh_failed';
  readonly needsReconnectDrive: boolean;
}

export interface GoogleDriveAuthSessionOptions {
  readonly driver: SqlStorageDriver;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly keyBackend?: GdriveCryptoKeyBackend;
  readonly keyId?: string;
  readonly scope?: string;
  readonly host?: OAuthHostAdapter;
  readonly now?: () => number;
  readonly proactiveRefreshBeforeExpiryMs?: number;
  readonly proactiveRefreshAfterIssueMs?: number;
  readonly networkTimeoutMs?: number;
  readonly silentRefreshCooldownMs?: number;
  readonly tokenEndpoint?: string;
  readonly revokeEndpoint?: string;
  readonly aboutEndpoint?: string;
  readonly fetchAccountIdentityOnSignIn?: boolean;
}

export interface ResolvedGdriveSessionConfig {
  readonly driver: SqlStorageDriver;
  readonly keyBackend: GdriveCryptoKeyBackend;
  readonly keyId: string;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly scope: string;
  readonly host?: OAuthHostAdapter;
  readonly nowFn: () => number;
  readonly refreshBeforeExpiryMs: number;
  readonly refreshAfterIssueMs: number;
  readonly networkTimeoutMs: number;
  readonly silentCooldownMs: number;
  readonly tokenEndpoint: string;
  readonly revokeEndpoint: string;
  readonly aboutEndpoint: string;
  readonly fetchIdentity: boolean;
}

export interface PendingPkceRecord extends JsonObject {
  readonly state: string;
  readonly codeVerifier: string;
  readonly redirectUri: string;
  readonly createdAtMs: number;
}

export interface TokenExchangeOutcome {
  readonly grant: OAuthTokenGrantResult | null;
  readonly authFailureStatus?: 401 | 403;
  readonly httpStatus: number;
}

export function trimStr(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function unrefSessionTimer(timer: ReturnType<typeof setTimeout>): void {
  (timer as unknown as { unref?: () => void })?.unref?.();
}

export function assertSafeOAuthUrl(rawUrl: string, allowLocalHttp: boolean, label: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`URL ${label} invalide.`);
  }
  const okHttps = parsed.protocol === 'https:';
  const okLocal =
    allowLocalHttp &&
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (!okHttps && !okLocal) {
    throw new Error(`Protocole interdit pour ${label} : "${parsed.protocol}".`);
  }
  return parsed;
}

export function resolveGdriveSessionConfig(
  options: GoogleDriveAuthSessionOptions
): ResolvedGdriveSessionConfig {
  return {
    driver: options.driver,
    keyBackend: options.keyBackend ?? createIndexedDbGdriveKeyBackend(),
    keyId: trimStr(options.keyId) || GDRIVE_DEFAULT_AES_KEY_ID,
    clientId: trimStr(options.clientId),
    redirectUri: assertSafeOAuthUrl(options.redirectUri, true, 'redirectUri').toString(),
    scope: trimStr(options.scope) || GOOGLE_DRIVE_OAUTH_SCOPE,
    host: options.host,
    nowFn: options.now ?? (() => Date.now()),
    refreshBeforeExpiryMs: Math.max(
      1_000,
      Math.trunc(options.proactiveRefreshBeforeExpiryMs ?? GDRIVE_PROACTIVE_REFRESH_BEFORE_EXPIRY_MS)
    ),
    refreshAfterIssueMs: Math.max(
      5_000,
      Math.trunc(options.proactiveRefreshAfterIssueMs ?? GDRIVE_PROACTIVE_REFRESH_AFTER_ISSUE_MS)
    ),
    networkTimeoutMs: Math.max(500, Math.trunc(options.networkTimeoutMs ?? DEFAULT_NETWORK_TIMEOUT_MS)),
    silentCooldownMs: Math.max(0, Math.trunc(options.silentRefreshCooldownMs ?? DEFAULT_SILENT_COOLDOWN_MS)),
    tokenEndpoint: assertSafeOAuthUrl(
      options.tokenEndpoint ?? GOOGLE_OAUTH_TOKEN_ENDPOINT,
      false,
      'tokenEndpoint'
    ).toString(),
    revokeEndpoint: assertSafeOAuthUrl(
      options.revokeEndpoint ?? GOOGLE_OAUTH_REVOKE_ENDPOINT,
      false,
      'revokeEndpoint'
    ).toString(),
    aboutEndpoint: assertSafeOAuthUrl(
      options.aboutEndpoint ?? GOOGLE_DRIVE_ABOUT_ENDPOINT,
      false,
      'aboutEndpoint'
    ).toString(),
    fetchIdentity: options.fetchAccountIdentityOnSignIn === true,
  };
}

function sanitizeLoginHint(raw?: string): string {
  const clean = trimStr(raw);
  return clean.includes('@') && !/\s/.test(clean) ? clean : '';
}

export function parseOAuthCallbackParams(input: OAuthCallbackInput): Record<string, string> {
  const out: Record<string, string> = {};
  const sources: string[] = [];
  if (input.url) {
    try {
      const parsed = new URL(input.url);
      if (parsed.search) sources.push(parsed.search);
      if (parsed.hash) sources.push(parsed.hash);
    } catch {
      // ignore invalid URL fallback
    }
  }
  if (input.search) sources.push(input.search);
  if (input.hash) sources.push(input.hash);

  for (const src of sources) {
    const cleaned = src.replace(/^[?#]+/, '');
    if (!cleaned) continue;
    new URLSearchParams(cleaned).forEach((value, key) => {
      if (!(key in out)) out[key] = value;
    });
  }
  return out;
}

function parseTokenJson(data: Record<string, unknown>, fallbackScope: string): OAuthTokenGrantResult | null {
  const accessToken = trimStr(data.access_token);
  if (!accessToken) return null;
  const refreshToken = trimStr(data.refresh_token);
  const rawExp = data.expires_in;
  const expiresInSec =
    typeof rawExp === 'number' && Number.isFinite(rawExp) && rawExp > 0
      ? rawExp
      : DEFAULT_GDRIVE_TOKEN_LIFETIME_SEC;
  return {
    accessToken,
    ...(refreshToken ? { refreshToken } : {}),
    expiresInSec,
    scope: trimStr(data.scope) || fallbackScope,
    tokenType: trimStr(data.token_type) || 'Bearer',
  };
}

/** Génère une paire PKCE `S256` (RFC 7636) et un `state` anti-CSRF 100 % locaux. */
export async function createOAuthPkcePair(): Promise<OAuthPkcePair> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto API (crypto.subtle) indisponible pour PKCE S256.');
  const codeVerifier = bytesToBase64Url(globalThis.crypto.getRandomValues(new Uint8Array(32)));
  const state = bytesToBase64Url(globalThis.crypto.getRandomValues(new Uint8Array(24)));
  const digest = await subtle.digest('SHA-256', toExactArrayBuffer(encoder.encode(codeVerifier)));
  return {
    codeVerifier,
    codeChallenge: bytesToBase64Url(new Uint8Array(digest)),
    codeChallengeMethod: 'S256',
    state,
  };
}

/** Construit l'URL d'autorisation Google Drive OAuth2 PKCE `S256` (zéro secret client). */
export function buildGoogleDriveAuthUrl(params: BuildGoogleDriveAuthUrlParams): string {
  const clientId = trimStr(params.clientId);
  if (!clientId) throw new Error('clientId Google OAuth2 requis.');
  const redirectUrl = assertSafeOAuthUrl(params.redirectUri, true, 'redirectUri');
  const authUrl = assertSafeOAuthUrl(
    params.authorizeEndpoint ?? GOOGLE_OAUTH_AUTHORIZE_ENDPOINT,
    false,
    'authorizeEndpoint'
  );
  const codeChallenge = trimStr(params.codeChallenge);
  const state = trimStr(params.state);
  if (!codeChallenge || !state) throw new Error('codeChallenge et state PKCE requis.');

  const mode = params.mode ?? 'interactive';
  const responseType = params.responseType ?? 'code';
  const loginHint = sanitizeLoginHint(params.loginHint);

  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUrl.toString());
  authUrl.searchParams.set('response_type', responseType);
  authUrl.searchParams.set('scope', trimStr(params.scope) || GOOGLE_DRIVE_OAUTH_SCOPE);
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('include_granted_scopes', 'true');
  if (responseType === 'code') {
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('access_type', 'offline');
  }
  if (mode === 'silent') authUrl.searchParams.set('prompt', 'none');
  else if (mode === 'interactive' || !loginHint) authUrl.searchParams.set('prompt', 'select_account');
  if (loginHint) authUrl.searchParams.set('login_hint', loginHint);
  return authUrl.toString();
}

export function buildExpiredGdrivePayload(
  prev: GdriveSessionTokenPayload,
  nowMs: number,
  errorCode: string
): GdriveSessionTokenPayload {
  return {
    accessToken: '',
    tokenType: prev.tokenType,
    scope: prev.scope,
    expiresAtMs: nowMs,
    issuedAtMs: prev.issuedAtMs,
    ...(prev.accountEmail ? { accountEmail: prev.accountEmail } : {}),
    ...(prev.accountDisplayName ? { accountDisplayName: prev.accountDisplayName } : {}),
    ...(prev.accountUserId ? { accountUserId: prev.accountUserId } : {}),
    authExpired: true,
    lastErrorCode: errorCode,
  };
}

export async function buildNextSessionPayload(
  cfg: ResolvedGdriveSessionConfig,
  grant: OAuthTokenGrantResult,
  prev: GdriveSessionTokenPayload | null,
  nowMs: number,
  signal?: AbortSignal
): Promise<GdriveSessionTokenPayload> {
  const accessToken = trimStr(grant.accessToken);
  if (!accessToken) throw new Error('Jeton d accès Google Drive vide.');
  const expiresAtMs =
    typeof grant.expiresAtMs === 'number' && Number.isFinite(grant.expiresAtMs)
      ? Math.trunc(grant.expiresAtMs)
      : nowMs + Math.max(30, Math.trunc(grant.expiresInSec ?? DEFAULT_GDRIVE_TOKEN_LIFETIME_SEC)) * 1000;

  let email = grant.accountEmail ?? prev?.accountEmail;
  let displayName = grant.accountDisplayName ?? prev?.accountDisplayName;
  let userId = grant.accountUserId ?? prev?.accountUserId;
  if (cfg.fetchIdentity && !email) {
    const id = await fetchDriveAccountIdentityBestEffort({
      fetchImpl: cfg.host?.fetchImpl,
      aboutEndpoint: cfg.aboutEndpoint,
      accessToken,
      timeoutMs: cfg.networkTimeoutMs,
      signal,
    });
    email = id.email ?? email;
    displayName = id.displayName ?? displayName;
    userId = id.userId ?? userId;
  }

  const refreshToken = trimStr(grant.refreshToken) || prev?.refreshToken;
  return {
    accessToken,
    ...(refreshToken ? { refreshToken } : {}),
    tokenType: trimStr(grant.tokenType) || 'Bearer',
    scope: trimStr(grant.scope) || cfg.scope,
    expiresAtMs,
    issuedAtMs: nowMs,
    ...(email ? { accountEmail: email } : {}),
    ...(displayName ? { accountDisplayName: displayName } : {}),
    ...(userId ? { accountUserId: userId } : {}),
  };
}

async function fetchBounded(
  fetchImpl: typeof fetch | undefined,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<Response> {
  const fetchFn = fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') throw new Error('API fetch indisponible.');
  const ctrl = new AbortController();
  const onAbort = (): void => ctrl.abort();
  if (externalSignal?.aborted) ctrl.abort();
  else externalSignal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  unrefSessionTimer(timer);
  try {
    return await fetchFn(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onAbort);
  }
}

export async function postOAuthTokenGrant(params: {
  readonly fetchImpl?: typeof fetch;
  readonly tokenEndpoint: string;
  readonly fields: Record<string, string>;
  readonly fallbackScope: string;
  readonly timeoutMs: number;
  readonly treat400AsAuthFailure: boolean;
  readonly signal?: AbortSignal;
}): Promise<TokenExchangeOutcome> {
  const resp = await fetchBounded(
    params.fetchImpl,
    params.tokenEndpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params.fields).toString(),
    },
    params.timeoutMs,
    params.signal
  );
  if (resp.status === 401 || resp.status === 403 || (params.treat400AsAuthFailure && resp.status === 400)) {
    return { grant: null, authFailureStatus: resp.status === 403 ? 403 : 401, httpStatus: resp.status };
  }
  if (!resp.ok) return { grant: null, httpStatus: resp.status };
  return {
    grant: parseTokenJson((await resp.json()) as Record<string, unknown>, params.fallbackScope),
    httpStatus: resp.status,
  };
}

export async function fetchDriveAccountIdentityBestEffort(params: {
  readonly fetchImpl?: typeof fetch;
  readonly aboutEndpoint: string;
  readonly accessToken: string;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal;
}): Promise<{ email?: string; displayName?: string; userId?: string }> {
  try {
    const resp = await fetchBounded(
      params.fetchImpl,
      params.aboutEndpoint,
      { method: 'GET', headers: { Authorization: `Bearer ${params.accessToken}` } },
      params.timeoutMs,
      params.signal
    );
    if (!resp.ok) return {};
    const parsed = (await resp.json()) as {
      user?: { emailAddress?: string; displayName?: string; permissionId?: string };
    };
    return {
      email: trimStr(parsed.user?.emailAddress) || undefined,
      displayName: trimStr(parsed.user?.displayName) || undefined,
      userId: trimStr(parsed.user?.permissionId) || undefined,
    };
  } catch {
    return {};
  }
}

export async function revokeGoogleDriveTokenHttp(params: {
  readonly fetchImpl?: typeof fetch;
  readonly revokeEndpoint: string;
  readonly token: string;
  readonly timeoutMs: number;
  readonly signal?: AbortSignal;
}): Promise<boolean> {
  try {
    const resp = await fetchBounded(
      params.fetchImpl,
      params.revokeEndpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: params.token }).toString(),
      },
      params.timeoutMs,
      params.signal
    );
    return resp.ok;
  } catch {
    return false;
  }
}

export async function resolveOAuthCallbackGrant(
  cfg: ResolvedGdriveSessionConfig,
  params: Record<string, string>,
  stored: PendingPkceRecord,
  signal?: AbortSignal
): Promise<TokenExchangeOutcome> {
  if (params.code) {
    return postOAuthTokenGrant({
      fetchImpl: cfg.host?.fetchImpl,
      tokenEndpoint: cfg.tokenEndpoint,
      fields: {
        grant_type: 'authorization_code',
        client_id: cfg.clientId,
        code: trimStr(params.code),
        code_verifier: stored.codeVerifier,
        redirect_uri: stored.redirectUri,
      },
      fallbackScope: cfg.scope,
      timeoutMs: cfg.networkTimeoutMs,
      treat400AsAuthFailure: false,
      signal,
    });
  }
  if (params.access_token) {
    const rawExp = Number(params.expires_in ?? DEFAULT_GDRIVE_TOKEN_LIFETIME_SEC);
    return {
      httpStatus: 200,
      grant: {
        accessToken: trimStr(params.access_token),
        expiresInSec: Number.isFinite(rawExp) && rawExp > 0 ? rawExp : DEFAULT_GDRIVE_TOKEN_LIFETIME_SEC,
        scope: trimStr(params.scope) || cfg.scope,
        tokenType: trimStr(params.token_type) || 'Bearer',
      },
    };
  }
  throw new Error('Réponse OAuth2 incomplète : ni code ni access_token.');
}
