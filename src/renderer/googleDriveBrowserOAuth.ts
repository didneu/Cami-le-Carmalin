/**
 * @file src/renderer/googleDriveBrowserOAuth.ts
 * @description Connecteur OAuth2 Google Drive navigateur 100 % autonome (zéro Firebase,
 *   zéro secret client, zéro champ technique UI) :
 *   - Lecture silencieuse optionnelle de `./cami-config.json` (auto-hébergement URL privée)
 *     prioritaire sur `VITE_GOOGLE_DRIVE_CLIENT_ID` (build officiel Phase 7) ;
 *   - Ouverture en popup navigateur (`window.open`, compatible iframe AI Studio) avec
 *     vérification stricte origine + source + `state` anti-CSRF (`response_type=token`)
 *     et repli redirection mobile hors iframe ;
 *   - Renouvellement silencieux par iframe éphémère (`prompt=none`, timeout borné) ;
 *   - Relais immédiat du retour OAuth (`postMessage` même origine) + nettoyage barre d'adresse.
 */

import {
  assertSafeOAuthUrl,
  buildGoogleDriveAuthUrl,
  DEFAULT_GDRIVE_TOKEN_LIFETIME_SEC,
  GOOGLE_DRIVE_OAUTH_SCOPE,
  parseOAuthCallbackParams,
  trimStr,
  type OAuthTokenGrantResult,
} from '../data-engine/googleDriveOAuthHelpers.ts';

export const CAMI_RUNTIME_CONFIG_PATH = './cami-config.json';
export const GDRIVE_POPUP_WINDOW_NAME = 'CamiGoogleDriveOAuth';

const RUNTIME_CONFIG_TIMEOUT_MS = 2_500;
const POPUP_AUTH_TIMEOUT_MS = 180_000;
const POPUP_POLL_INTERVAL_MS = 300;
const SILENT_IFRAME_TIMEOUT_MS = 4_500;
const SILENT_POLL_INTERVAL_MS = 150;
const CLIENT_ID_RE = /^[a-zA-Z0-9._-]{8,256}$/;

export interface CamiRuntimeConfig {
  readonly googleDriveClientId?: string;
}

export interface LoadRuntimeClientIdParams {
  readonly override?: string;
  readonly envClientId?: string;
  readonly baseUrl?: string;
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
}

export interface BrowserPopupOAuthParams {
  readonly win: Window;
  readonly authUrl: string;
  readonly expectedState: string;
  readonly fallbackRedirectOnMobile?: boolean;
  readonly timeoutMs?: number;
  readonly pollIntervalMs?: number;
}

export interface BrowserSilentTokenParams {
  readonly win: Window;
  readonly doc: Document;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly scope?: string;
  readonly loginHint?: string;
  readonly timeoutMs?: number;
  readonly pollIntervalMs?: number;
  readonly signal?: AbortSignal;
}

/** Valide strictement le contenu JSON de `./cami-config.json` (identifiants publics uniquement). */
export function parseRuntimeGoogleDriveConfig(raw: unknown): CamiRuntimeConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const record = raw as Record<string, unknown>;
  const rawId = trimStr(record.googleDriveClientId);
  if (!rawId || !CLIENT_ID_RE.test(rawId)) return {};
  return { googleDriveClientId: rawId };
}

function readBuildEnvGoogleDriveClientId(): string {
  try {
    const env = (import.meta as { env?: Record<string, string | undefined> }).env;
    const raw = trimStr(env?.VITE_GOOGLE_DRIVE_CLIENT_ID);
    return raw && CLIENT_ID_RE.test(raw) ? raw : '';
  } catch {
    return '';
  }
}

function resolveRuntimeConfigUrl(baseUrl?: string): string | null {
  try {
    const rawBase =
      trimStr(baseUrl) ||
      (typeof window !== 'undefined' && window.location?.href ? window.location.href : '');
    if (!rawBase) return null;
    const parsedBase = new URL(rawBase);
    if (parsedBase.protocol !== 'http:' && parsedBase.protocol !== 'https:') return null;
    return new URL(CAMI_RUNTIME_CONFIG_PATH, parsedBase).toString();
  } catch {
    return null;
  }
}

/**
 * Résout l'identifiant public Google Drive selon la priorité canonique :
 * 1) `override` explicite (tests / injection) ;
 * 2) `./cami-config.json` à côté de `index.html` (auto-hébergement URL personnelle) ;
 * 3) `VITE_GOOGLE_DRIVE_CLIENT_ID` intégré au build officiel (`Phase 7`).
 */
export async function loadRuntimeGoogleDriveClientId(
  params?: LoadRuntimeClientIdParams
): Promise<string> {
  const override = trimStr(params?.override);
  if (override && CLIENT_ID_RE.test(override)) return override;

  const configUrl = resolveRuntimeConfigUrl(params?.baseUrl);
  const fetchFn = params?.fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
  const isOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;

  if (configUrl && fetchFn && !isOffline) {
    const ctrl = new AbortController();
    const timer = setTimeout(
      () => ctrl.abort(),
      Math.max(250, Math.trunc(params?.timeoutMs ?? RUNTIME_CONFIG_TIMEOUT_MS))
    );
    (timer as unknown as { unref?: () => void })?.unref?.();
    try {
      const resp = await fetchFn(configUrl, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: ctrl.signal,
      });
      if (resp && resp.ok) {
        const ct = (resp.headers?.get('content-type') ?? '').toLowerCase();
        if (!ct || ct.includes('json') || ct.includes('text/plain')) {
          const parsed = parseRuntimeGoogleDriveConfig(await resp.json());
          if (parsed.googleDriveClientId) return parsed.googleDriveClientId;
        }
      }
    } catch {
      // Absence de cami-config.json, 404, hors-ligne ou JSON invalide : repli silencieux
    } finally {
      clearTimeout(timer);
    }
  }

  const fromEnv = trimStr(params?.envClientId) || readBuildEnvGoogleDriveClientId();
  return fromEnv && CLIENT_ID_RE.test(fromEnv) ? fromEnv : '';
}

function isLikelyMobileUa(win: Window): boolean {
  try {
    const ua = String(win.navigator?.userAgent ?? '');
    return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  } catch {
    return false;
  }
}

function isInsideIframe(win: Window): boolean {
  try {
    return win.self !== win.top;
  } catch {
    return true;
  }
}

function toTokenGrantFromParams(params: Record<string, string>): OAuthTokenGrantResult | null {
  const accessToken = trimStr(params.access_token);
  if (!accessToken) return null;
  const rawExp = Number(params.expires_in ?? DEFAULT_GDRIVE_TOKEN_LIFETIME_SEC);
  const expiresInSec =
    Number.isFinite(rawExp) && rawExp >= 60 ? Math.trunc(rawExp) : DEFAULT_GDRIVE_TOKEN_LIFETIME_SEC;
  return {
    accessToken,
    expiresInSec,
    scope: trimStr(params.scope) || GOOGLE_DRIVE_OAUTH_SCOPE,
    tokenType: trimStr(params.token_type) || 'Bearer',
  };
}

function extractStringRecord(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

/** Nettoie les paramètres sensibles OAuth (`#access_token=...`, `?code=...`) de la barre d'adresse. */
export function stripOAuthParamsFromLocation(win?: Window): void {
  const target = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!target?.location || !target.history?.replaceState) return;
  try {
    const cleanPath = target.location.pathname || '/';
    target.history.replaceState(null, target.document?.title ?? '', cleanPath);
  } catch {
    // Ignorer si l'historique est restreint
  }
}

/**
 * Si la fenêtre courante est la popup OAuth ou l'iframe silencieuse de retour sur la même origine,
 * relaie immédiatement la réponse (`access_token` / `code` / `error`) à la fenêtre mère via
 * `postMessage` strictement borné à `window.location.origin` (jamais `'*'`).
 */
export function relayBrowserGoogleDriveOAuthCallbackIfPresent(win?: Window): boolean {
  const target = win ?? (typeof window !== 'undefined' ? window : undefined);
  if (!target?.location) return false;
  const params = parseOAuthCallbackParams({
    search: target.location.search ?? '',
    hash: target.location.hash ?? '',
  });
  const state = trimStr(params.state);
  if (!state || (!params.access_token && !params.code && !params.error)) return false;

  const origin = target.location.origin;
  if (!origin || origin === 'null') return false;

  try {
    if (target.opener && target.opener !== target) {
      target.opener.postMessage(params, origin);
      stripOAuthParamsFromLocation(target);
      try {
        target.close();
      } catch {
        // Ignorer
      }
      return true;
    }
  } catch {
    // Poursuivre vers contrôle iframe parent
  }

  try {
    if (target.parent && target.parent !== target) {
      target.parent.postMessage(params, origin);
      stripOAuthParamsFromLocation(target);
      return true;
    }
  } catch {
    // Ignorer
  }
  return false;
}

/**
 * Ouvre la popup OAuth2 Google Drive navigateur (`window.open`, compatible iframe AI Studio)
 * avec vérification stricte `origin` + `source` + `state` et repli redirection sur mobile hors iframe.
 */
export async function openGoogleDriveBrowserPopup(
  params: BrowserPopupOAuthParams
): Promise<OAuthTokenGrantResult> {
  const { win, expectedState } = params;
  if (win.navigator?.onLine === false) {
    throw new Error("Connexion Internet indisponible : impossible d'ouvrir la connexion Google hors ligne.");
  }
  const safeAuthUrl = assertSafeOAuthUrl(params.authUrl, false, 'authUrl').toString();
  const origin = win.location?.origin ?? '';
  if (!origin || origin === 'null') {
    throw new Error('Origine navigateur invalide pour la connexion Google Drive.');
  }

  const popupFeatures =
    'width=540,height=680,menubar=no,toolbar=no,status=no,resizable=yes,scrollbars=yes';
  const popup = typeof win.open === 'function' ? win.open(safeAuthUrl, GDRIVE_POPUP_WINDOW_NAME, popupFeatures) : null;

  if (!popup) {
    if (
      params.fallbackRedirectOnMobile !== false &&
      isLikelyMobileUa(win) &&
      !isInsideIframe(win)
    ) {
      win.location?.assign?.(safeAuthUrl);
      throw new Error('Redirection vers la page de connexion Google Drive en cours…');
    }
    throw new Error(
      'La fenêtre de connexion Google a été bloquée par le navigateur. Autorisez les fenêtres surgissantes pour ce site puis réessayez.'
    );
  }

  const timeoutMs = Math.max(500, Math.trunc(params.timeoutMs ?? POPUP_AUTH_TIMEOUT_MS));
  const pollMs = Math.max(50, Math.trunc(params.pollIntervalMs ?? POPUP_POLL_INTERVAL_MS));

  return new Promise<OAuthTokenGrantResult>((resolve, reject) => {
    let settled = false;
    const cleanup = (): void => {
      win.removeEventListener('message', onMessage);
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
    };
    const safeClosePopup = (): void => {
      try {
        popup.close();
      } catch {
        // Ignorer
      }
    };
    const evaluateParams = (oauthParams: Record<string, string>): boolean => {
      if (trimStr(oauthParams.state) !== expectedState) return false;
      if (oauthParams.error) {
        settled = true;
        cleanup();
        safeClosePopup();
        reject(new Error(`Connexion Google Drive annulée ou refusée (${oauthParams.error}).`));
        return true;
      }
      const grant = toTokenGrantFromParams(oauthParams);
      if (grant) {
        settled = true;
        cleanup();
        safeClosePopup();
        resolve(grant);
        return true;
      }
      return false;
    };

    const onMessage = (ev: MessageEvent): void => {
      if (settled || ev.origin !== origin) return;
      if (ev.source && ev.source !== popup) return;
      const candidate = extractStringRecord(ev.data);
      if (candidate) evaluateParams(candidate);
    };
    win.addEventListener('message', onMessage);

    const pollTimer = setInterval(() => {
      if (settled) return;
      try {
        if (popup.closed) {
          settled = true;
          cleanup();
          reject(new Error('Fenêtre de connexion Google refermée avant la validation.'));
          return;
        }
        if (popup.location && popup.location.origin === origin) {
          const candidate = parseOAuthCallbackParams({
            search: popup.location.search ?? '',
            hash: popup.location.hash ?? '',
          });
          evaluateParams(candidate);
        }
      } catch {
        // Cross-origin tant que l'utilisateur est sur accounts.google.com : attendu
      }
    }, pollMs);
    (pollTimer as unknown as { unref?: () => void })?.unref?.();

    const timeoutTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      safeClosePopup();
      reject(new Error('Délai de connexion Google Drive dépassé (3 minutes).'));
    }, timeoutMs);
    (timeoutTimer as unknown as { unref?: () => void })?.unref?.();
  });
}

function createSilentStateToken(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(18));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]!);
  return `cami_silent_${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')}`;
}

/**
 * Renouvellement silencieux navigateur (`prompt=none` + `login_hint`) via iframe cachée éphémère.
 * Retourne `null` proprement si hors-ligne, timeout ou cookies tiers bloqués.
 */
export async function requestGoogleDriveSilentTokenInBrowser(
  params: BrowserSilentTokenParams
): Promise<OAuthTokenGrantResult | null> {
  const { win, doc } = params;
  if (params.signal?.aborted || win.navigator?.onLine === false || !doc.body) return null;
  const origin = win.location?.origin ?? '';
  if (!origin || origin === 'null') return null;

  const expectedState = createSilentStateToken();
  let authUrl: string;
  try {
    authUrl = buildGoogleDriveAuthUrl({
      clientId: params.clientId,
      redirectUri: params.redirectUri,
      codeChallenge: 'silent',
      state: expectedState,
      scope: params.scope ?? GOOGLE_DRIVE_OAUTH_SCOPE,
      mode: 'silent',
      responseType: 'token',
      loginHint: params.loginHint,
    });
  } catch {
    return null;
  }

  const iframe = doc.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.tabIndex = -1;
  iframe.setAttribute('style', 'display:none;width:0;height:0;border:0;');

  const timeoutMs = Math.max(300, Math.trunc(params.timeoutMs ?? SILENT_IFRAME_TIMEOUT_MS));
  const pollMs = Math.max(50, Math.trunc(params.pollIntervalMs ?? SILENT_POLL_INTERVAL_MS));

  return new Promise<OAuthTokenGrantResult | null>((resolve) => {
    let settled = false;
    const finish = (grant: OAuthTokenGrantResult | null): void => {
      if (settled) return;
      settled = true;
      win.removeEventListener('message', onMessage);
      params.signal?.removeEventListener('abort', onAbort);
      clearInterval(pollTimer);
      clearTimeout(timeoutTimer);
      try {
        iframe.src = 'about:blank';
        iframe.remove();
      } catch {
        // Ignorer
      }
      resolve(grant);
    };
    const onAbort = (): void => finish(null);
    params.signal?.addEventListener('abort', onAbort, { once: true });

    const evaluate = (oauthParams: Record<string, string>): boolean => {
      if (trimStr(oauthParams.state) !== expectedState) return false;
      if (oauthParams.error) {
        finish(null);
        return true;
      }
      const grant = toTokenGrantFromParams(oauthParams);
      if (grant) {
        finish(grant);
        return true;
      }
      return false;
    };

    const onMessage = (ev: MessageEvent): void => {
      if (settled || ev.origin !== origin) return;
      if (ev.source && iframe.contentWindow && ev.source !== iframe.contentWindow) return;
      const candidate = extractStringRecord(ev.data);
      if (candidate) evaluate(candidate);
    };
    win.addEventListener('message', onMessage);

    const pollTimer = setInterval(() => {
      if (settled) return;
      try {
        const cw = iframe.contentWindow;
        if (cw && cw.location && cw.location.origin === origin) {
          const candidate = parseOAuthCallbackParams({
            search: cw.location.search ?? '',
            hash: cw.location.hash ?? '',
          });
          evaluate(candidate);
        }
      } catch {
        // Cross-origin tant que Google répond : attendu
      }
    }, pollMs);
    (pollTimer as unknown as { unref?: () => void })?.unref?.();

    const timeoutTimer = setTimeout(() => finish(null), timeoutMs);
    (timeoutTimer as unknown as { unref?: () => void })?.unref?.();

    try {
      iframe.src = authUrl;
      doc.body.appendChild(iframe);
    } catch {
      finish(null);
    }
  });
}
