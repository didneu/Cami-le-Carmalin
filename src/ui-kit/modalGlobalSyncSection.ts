/**
 * @file src/ui-kit/modalGlobalSyncSection.ts
 * @description Panneau connexion/synchro de la Modale 1 (`modalsGlobalAndDevice.ts <= 21 Ko`) :
 *   état Authentification vs Synchronisation, masquage Pass-Through `onedrive`/`php_server`, actions Drive/SAF.
 */

import type { DeltaSyncState, DeltaSyncTransportKind, I18nContract } from '../contracts/workers.ts';
import { createButton, type ButtonController, type ButtonVariant } from './button.ts';
import { mkEl } from './domUtils.ts';

export interface GlobalSyncConnectionState {
  readonly authenticated: boolean;
  readonly accountLabel?: string | null;
  readonly localFolderName?: string | null;
  readonly hasLocalFolderHandle?: boolean;
  readonly syncState: DeltaSyncState;
  readonly syncTransport?: DeltaSyncTransportKind;
  readonly pendingOpsCount?: number;
  readonly lastSuccessAtMs?: number | null;
  readonly needsReconnectDrive?: boolean;
  readonly needsReauthSaf?: boolean;
  readonly lastErrorMessage?: string | null;
}

export interface GlobalSyncConnectionOptions extends GlobalSyncConnectionState {
  readonly onChooseLocalFolder?: (
    preferredTransport?: 'local_folder' | 'android_saf'
  ) => void | Promise<void>;
  readonly onReauthorizeLocalFolder?: () => void | Promise<void>;
  readonly onConnectGoogleDrive?: () => void | Promise<void>;
  readonly onReconnectGoogleDrive?: () => void | Promise<void>;
  readonly onSyncNow?: () => void | Promise<void>;
  readonly onDisconnectSync?: () => void | Promise<void>;
}

export const SYNC_TRANSPORTS_VISIBLE: ReadonlyArray<readonly [DeltaSyncTransportKind, string]> = [
  ['none', 'modal1.sync_transport_none'],
  ['local_folder', 'modal1.sync_transport_local_folder'],
  ['google_drive', 'modal1.sync_transport_google_drive'],
  ['android_saf', 'modal1.sync_transport_android_saf'],
];

export const isHiddenLegacyTransport = (kind: DeltaSyncTransportKind): boolean =>
  kind === 'onedrive' || kind === 'php_server';

function resolveAuthText(
  transport: DeltaSyncTransportKind,
  conn: GlobalSyncConnectionState,
  rootFolderName: string,
  t: I18nContract
): { text: string; warn: boolean } {
  const isSaf = transport === 'local_folder' || transport === 'android_saf';
  if (isSaf) {
    const folder = conn.localFolderName || rootFolderName;
    if (conn.needsReauthSaf || conn.syncState === 'auth_expired') {
      return { text: t.t('sync.auth_local_reauth_required', { name: folder }), warn: true };
    }
    if (conn.hasLocalFolderHandle || conn.localFolderName) {
      return { text: t.t('sync.auth_local_ready', { name: folder }), warn: false };
    }
    return { text: t.t('sync.auth_local_none'), warn: false };
  }
  if (conn.needsReconnectDrive || conn.syncState === 'auth_expired') {
    return { text: t.t('sync.auth_expired'), warn: true };
  }
  if (conn.authenticated) {
    return {
      text: conn.accountLabel
        ? t.t('sync.auth_connected_as', { account: conn.accountLabel })
        : t.t('sync.auth_connected'),
      warn: false,
    };
  }
  return { text: t.t('sync.auth_disconnected'), warn: false };
}

function resolveSyncStateText(
  transport: DeltaSyncTransportKind,
  conn: GlobalSyncConnectionState,
  t: I18nContract
): { text: string; warn: boolean } {
  const isSaf = transport === 'local_folder' || transport === 'android_saf';
  if (isSaf && (conn.needsReauthSaf || conn.syncState === 'auth_expired')) {
    return { text: t.t('sync.state_saf_reauth_required'), warn: true };
  }
  if (conn.needsReconnectDrive || conn.syncState === 'auth_expired') {
    return { text: t.t('sync.state_auth_expired'), warn: true };
  }
  switch (conn.syncState) {
    case 'syncing':
      return { text: t.t('sync.state_syncing'), warn: false };
    case 'offline_queued':
      return { text: t.t('sync.state_offline_queued', { count: conn.pendingOpsCount ?? 0 }), warn: false };
    case 'error':
      return { text: conn.lastErrorMessage?.trim() || t.t('sync.state_error'), warn: true };
    default:
      return {
        text: transport === 'none' ? t.t('sync.state_local_only') : t.t('sync.state_idle'),
        warn: false,
      };
  }
}

export interface GlobalSyncPanelController {
  readonly element: HTMLElement;
  render(transport: DeltaSyncTransportKind, rootFolderName: string): void;
  dispose(): void;
}

export function createGlobalSyncPanel(params: {
  readonly doc: Document;
  readonly t: I18nContract;
  readonly syncConnection?: GlobalSyncConnectionOptions;
  readonly getSyncConnection?: () => GlobalSyncConnectionOptions;
  readonly onConnectionRefreshed?: (nextConn: GlobalSyncConnectionOptions) => void;
  readonly onActionError: (message: string) => void;
}): GlobalSyncPanelController {
  const { doc, t } = params;
  const host = doc.createElement('div');
  const readConn = (): GlobalSyncConnectionOptions =>
    params.getSyncConnection?.() ?? params.syncConnection ?? {
      authenticated: false,
      syncState: 'idle',
    };
  let buttons: ButtonController[] = [];
  let inFlight = false;
  let disposed = false;
  let curTransport: DeltaSyncTransportKind = 'none';
  let curFolder = 'Cami-le-Carmalin';
  let actionFeedback: string | null = null;

  const runAction = (actionId: string, handler?: () => void | Promise<void>): void => {
    if (!handler || inFlight || disposed) return;
    inFlight = true;
    actionFeedback = null;
    for (const b of buttons) b.setDisabled(true);
    let pending: void | Promise<void>;
    try {
      pending = handler();
    } catch (syncErr) {
      pending = Promise.reject(syncErr);
    }
    void Promise.resolve(pending)
      .catch((err) => {
        if (disposed) return;
        const msg = err instanceof Error && err.message.trim() ? err.message.trim() : t.t('app.unknown_error');
        actionFeedback = msg;
        params.onActionError(msg);
      })
      .finally(() => {
        inFlight = false;
        if (disposed) return;
        const fresh = readConn();
        const shouldAdoptTransport =
          actionId === 'disconnect' ||
          Boolean(
            fresh.syncTransport &&
              fresh.syncTransport !== 'none' &&
              (fresh.authenticated || fresh.hasLocalFolderHandle)
          );
        if (shouldAdoptTransport && fresh.syncTransport) {
          curTransport = fresh.syncTransport;
          params.onConnectionRefreshed?.(fresh);
        } else {
          params.onConnectionRefreshed?.({ ...fresh, syncTransport: curTransport });
        }
        render(curTransport, curFolder);
      });
  };

  function render(transport: DeltaSyncTransportKind, rootFolderName: string): void {
    if (disposed) return;
    if (transport !== curTransport) actionFeedback = null;
    curTransport = transport;
    curFolder = rootFolderName;
    const conn = readConn();
    for (const b of buttons) b.unmount();
    buttons = [];
    host.replaceChildren();

    const panel = mkEl(doc, 'div', 'cami-sync-panel');
    panel.setAttribute('data-sync-connection-panel', 'true');

    if (isHiddenLegacyTransport(transport)) {
      const legacyEl = mkEl(doc, 'p', 'cami-sync-legacy-note', t.t('sync.legacy_transport_notice'));
      legacyEl.setAttribute('data-sync-legacy-passthrough', transport);
      panel.appendChild(legacyEl);
    }

    const grid = mkEl(doc, 'div', 'cami-sync-status-grid');
    const auth = resolveAuthText(transport, conn, rootFolderName, t);
    const authCard = mkEl(
      doc,
      'div',
      auth.warn ? 'cami-sync-status-card cami-sync-status-card--warn' : 'cami-sync-status-card'
    );
    authCard.setAttribute('data-sync-auth-status', conn.authenticated ? 'authenticated' : 'disconnected');
    authCard.appendChild(mkEl(doc, 'span', 'cami-sync-status-label', t.t('modal1.sync_auth_label')));
    authCard.appendChild(mkEl(doc, 'p', 'cami-sync-status-value', auth.text));
    grid.appendChild(authCard);

    const syncInfo = resolveSyncStateText(transport, conn, t);
    const syncCard = mkEl(
      doc,
      'div',
      syncInfo.warn ? 'cami-sync-status-card cami-sync-status-card--warn' : 'cami-sync-status-card'
    );
    syncCard.setAttribute('data-sync-state-status', conn.syncState);
    syncCard.appendChild(mkEl(doc, 'span', 'cami-sync-status-label', t.t('modal1.sync_state_label')));
    syncCard.appendChild(mkEl(doc, 'p', 'cami-sync-status-value', syncInfo.text));
    const lastDate = conn.lastSuccessAtMs
      ? t.formatDate(conn.lastSuccessAtMs, {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';
    const lastText = lastDate ? t.t('sync.last_sync_at', { date: lastDate }) : t.t('sync.last_sync_never');
    const metaEl = mkEl(doc, 'p', 'cami-sync-status-meta', lastText);
    metaEl.setAttribute('data-sync-last-success', 'true');
    syncCard.appendChild(metaEl);
    grid.appendChild(syncCard);
    panel.appendChild(grid);

    const actionsEl = mkEl(doc, 'div', 'cami-sync-actions');
    actionsEl.setAttribute('role', 'group');
    actionsEl.setAttribute('aria-label', t.t('modal1.sync_actions_label'));
    const addBtn = (
      id: string,
      key: string,
      variant: ButtonVariant,
      handler?: () => void | Promise<void>
    ): void => {
      const btn = createButton({ label: t.t(key), variant, doc, onClick: () => runAction(id, handler) });
      btn.element.setAttribute('data-sync-action', id);
      btn.mount(actionsEl);
      buttons.push(btn);
    };

    const isSafTransport = transport === 'local_folder' || transport === 'android_saf';
    if (isSafTransport) {
      if (conn.needsReauthSaf && conn.onReauthorizeLocalFolder) {
        addBtn(
          'reauthorize-local-folder',
          'sync.action_reauthorize_local_folder',
          'primary',
          conn.onReauthorizeLocalFolder
        );
      }
      const preferredKind: 'local_folder' | 'android_saf' =
        transport === 'android_saf' ? 'android_saf' : 'local_folder';
      addBtn(
        'choose-local-folder',
        'sync.action_choose_local_folder',
        conn.hasLocalFolderHandle ? 'neutral' : 'primary',
        conn.onChooseLocalFolder ? () => conn.onChooseLocalFolder!(preferredKind) : undefined
      );
    }
    if (conn.needsReconnectDrive) {
      addBtn(
        'reconnect-drive',
        'sync.action_reconnect_drive',
        'primary',
        conn.onReconnectGoogleDrive
      );
    } else if (transport === 'google_drive' && !conn.authenticated) {
      addBtn(
        'connect-drive',
        'sync.action_connect_drive',
        'primary',
        conn.onConnectGoogleDrive
      );
    }
    if (
      (transport === 'google_drive' && conn.authenticated && !conn.needsReconnectDrive) ||
      (isSafTransport && !conn.needsReauthSaf && (conn.hasLocalFolderHandle || conn.authenticated))
    ) {
      addBtn('sync-now', 'sync.action_sync_now', 'neutral', conn.onSyncNow);
    }
    if (conn.authenticated || conn.hasLocalFolderHandle || conn.needsReconnectDrive || conn.needsReauthSaf) {
      addBtn('disconnect', 'sync.action_disconnect', 'danger', conn.onDisconnectSync);
    }
    if (actionsEl.childNodes.length > 0) panel.appendChild(actionsEl);
    if (actionFeedback) {
      const fbEl = mkEl(doc, 'p', 'cami-sync-feedback', actionFeedback);
      fbEl.setAttribute('role', 'alert');
      fbEl.setAttribute('data-sync-action-feedback', 'true');
      panel.appendChild(fbEl);
    }
    host.appendChild(panel);
  }

  return {
    get element(): HTMLElement {
      return host;
    },
    render,
    dispose(): void {
      disposed = true;
      for (const b of buttons) b.unmount();
      buttons = [];
      host.replaceChildren();
    },
  };
}
