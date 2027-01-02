/**
 * @file src/__tests__/feedbackAndBanners.test.ts
 * @description Tests unitaires de la Tranche 3.2 (Lot 3.2.8) :
 *   - `NotificationStack` (4 niveaux : info 4s, undo 6s + pause survol/focus,
 *     blocked 4B persistant + dédupliqué, critical persistant couche critical-alert)
 *     et encart `.cami-callout-explain`.
 *   - `ProgressFeedback` (10e brique `progress-feedback` : seuil anti-clignotement 250 ms,
 *     lisseur monotone rAF 60 fps GPU-only `--cami-progress-ratio`, maintien ~250 ms à 100 %,
 *     transition indeterminate -> determinate, 2 présentations simultanées, WCAG, reduced-motion).
 *   - `PermanentBannerStack` (ordre 1 > 2 > 3, report MAJ PWA si modale formulaire ouverte,
 *     zéro DOM pour entitlement_readonly invisible, `--cami-banner-height`).
 *   - `detectBrowserFamily`, 3 écrans OPFS (`insecure_context`, `unsupported_browser`,
 *     `storage_refused` Bloc A + Bloc B par navigateur + réessai) et `EmptyState` (`readOnly`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import type { ProgressBusContract, ProgressBusListener, ProgressEvent, ProgressOperationHandle, ProgressStartOptions } from '../contracts/commands.ts';
import {
  createExplainCallout,
  createNotificationStack,
  INFO_AUTO_DISMISS_MS,
  UNDO_AUTO_DISMISS_MS,
} from '../ui-kit/notifications.ts';
import {
  createProgressFeedback,
  PROGRESS_ANTI_FLICKER_MS,
  PROGRESS_DONE_HOLD_MS,
} from '../ui-kit/progressFeedback.ts';
import {
  createEmptyState,
  createOpfsBlockedScreen,
  createPermanentBannerStack,
  detectBrowserFamily,
} from '../ui-kit/bannersAndOpfsScreens.ts';

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function asHtml(el: Element | null): HTMLElement {
  assert.ok(el, 'Élément DOM attendu introuvable');
  return el as HTMLElement;
}

function fireMockEvent(el: Element, type: string): void {
  el.dispatchEvent(new MockEvent(type) as unknown as Event);
}

function createFakeProgressBus(): ProgressBusContract & {
  cancelledIds: string[];
  emitEvents(events: readonly ProgressEvent[]): void;
} {
  let current: ProgressEvent[] = [];
  const listeners = new Set<ProgressBusListener>();
  const cancelledIds: string[] = [];

  const notify = () => {
    const snap = [...current];
    for (const fn of listeners) fn(snap);
  };

  return {
    cancelledIds,
    start(opts: ProgressStartOptions): ProgressOperationHandle {
      const id = opts.operationId ?? 'op-auto';
      const controller = new AbortController();
      return { operationId: id, signal: controller.signal };
    },
    emit(event: ProgressEvent): void {
      const idx = current.findIndex((e) => e.operationId === event.operationId);
      if (idx >= 0) current[idx] = event;
      else current.push(event);
      notify();
    },
    complete(operationId: string): void {
      current = current.map((e) => (e.operationId === operationId ? { ...e, done: true, percent: 100 } : e));
      notify();
    },
    cancel(operationId: string): boolean {
      cancelledIds.push(operationId);
      return true;
    },
    subscribe(listener: ProgressBusListener): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getActiveOperations(): readonly ProgressEvent[] {
      return [...current];
    },
    emitEvents(events: readonly ProgressEvent[]): void {
      current = [...events];
      notify();
    },
  };
}

// ---------------------------------------------------------------------------
// 1. NOTIFICATION STACK (4 NIVEAUX) & EXPLAIN CALLOUT
// ---------------------------------------------------------------------------

test('NotificationStack — info (4s défaut + auto-dismiss) et undo (6s défaut + pause/reprise survol et focus)', async () => {
  const harness = installDomHarness();
  try {
    let clock = 1000;
    const actions: Array<{ actionId: string; notifId: string }> = [];
    const stack = createNotificationStack({
      doc: harness.document as unknown as Document,
      now: () => clock,
      onAction: (actionId, notif) => actions.push({ actionId, notifId: notif.id }),
    });
    stack.mount(harness.document.body as unknown as HTMLElement);

    // Vérification durée par défaut 4 000 ms pour info
    stack.push({
      id: 'info-default',
      level: 'info',
      titleKey: 'notify.saved',
      persistent: false,
    });
    assert.equal(stack.getActive()[0].autoDismissMs, INFO_AUTO_DISMISS_MS);
    const infoEl = stack.element.querySelector('[data-notification-id="info-default"]')!;
    assert.equal(infoEl.getAttribute('role'), 'status');
    assert.equal(infoEl.getAttribute('aria-live'), 'polite');
    stack.dismiss('info-default');

    // Auto-fermeture info courte
    stack.push({
      id: 'info-short',
      level: 'info',
      titleKey: 'notify.copied',
      persistent: false,
      autoDismissMs: 25,
    });
    assert.equal(stack.getActive().length, 1);
    await waitMs(45);
    assert.equal(stack.getActive().length, 0);

    // Vérification durée par défaut 6 000 ms pour undo
    stack.push({
      id: 'undo-default',
      level: 'undo',
      titleKey: 'notify.undone',
      persistent: false,
    });
    assert.equal(stack.getActive()[0].autoDismissMs, UNDO_AUTO_DISMISS_MS);
    stack.dismiss('undo-default');

    // Pause sur mouseenter puis reprise sur mouseleave, et pause sur focusin/focusout
    stack.push({
      id: 'undo-pause',
      level: 'undo',
      titleKey: 'notify.saved',
      persistent: false,
      autoDismissMs: 50,
      onActionId: 'undo_delete',
    });
    const undoEl = stack.element.querySelector('[data-notification-id="undo-pause"]')!;
    assert.equal(undoEl.getAttribute('role'), 'status');
    assert.equal(undoEl.getAttribute('aria-live'), 'polite');

    clock += 10;
    fireMockEvent(undoEl, 'mouseenter');
    await waitMs(75);
    assert.equal(stack.getActive().length, 1, 'La minuterie undo doit être en pause au survol');

    // Ajout focusin pendant le survol : quitter le survol ne doit pas reprendre tant que le focus est dedans
    fireMockEvent(undoEl, 'focusin');
    fireMockEvent(undoEl, 'mouseleave');
    await waitMs(75);
    assert.equal(stack.getActive().length, 1, 'La minuterie undo doit rester en pause au focus clavier');

    // Reprise après focusout -> auto-fermeture dans ~40 ms restants
    fireMockEvent(undoEl, 'focusout');
    await waitMs(75);
    assert.equal(stack.getActive().length, 0, 'La minuterie undo doit reprendre et fermer après focusout');

    // Clic sur le bouton [ Annuler ]
    stack.push({
      id: 'undo-click',
      level: 'undo',
      titleKey: 'notify.saved',
      persistent: false,
      autoDismissMs: 5000,
      onActionId: 'undo_tx_42',
    });
    const undoActionBtn = asHtml(stack.element.querySelector('.cami-toast-action-btn'));
    assert.equal(undoActionBtn.textContent, 'Annuler');
    undoActionBtn.click();
    assert.deepEqual(actions, [{ actionId: 'undo_tx_42', notifId: 'undo-click' }]);
    assert.equal(stack.getActive().length, 0);

    stack.unmount();
  } finally {
    harness.cleanup();
  }
});

test('NotificationStack — blocked (4B persistant + dédupliqué + raccourci), critical (persistant ×) et ExplainCallout', async () => {
  const harness = installDomHarness();
  try {
    const actions: string[] = [];
    const stack = createNotificationStack({
      doc: harness.document as unknown as Document,
      onAction: (actionId) => actions.push(actionId),
    });
    stack.mount(harness.document.body as unknown as HTMLElement);

    // Niveau blocked (4B) : persistance forcée même si persistent:false & autoDismissMs:15
    stack.push({
      id: 'blk-1',
      level: 'blocked',
      titleKey: 'security.readonly_badge',
      whyKey: 'notify.blocked_readonly_why',
      howToUnblockKey: 'notify.blocked_readonly_how',
      actionLabelKey: 'action.export',
      onActionId: 'export_copy',
      dedupeKey: 'readonly_guard',
      persistent: false,
      autoDismissMs: 15,
    });
    await waitMs(40);
    assert.equal(stack.getActive().length, 1, 'blocked (4B) ne doit jamais se fermer automatiquement');
    assert.equal(stack.getActive()[0].persistent, true);

    const blockedEl = stack.element.querySelector('.cami-toast--blocked')!;
    assert.equal(blockedEl.getAttribute('role'), 'status');
    assert.equal(blockedEl.getAttribute('aria-live'), 'polite');
    assert.ok(blockedEl.querySelector('.cami-toast-why')?.textContent.includes('Lecture seule'));
    assert.ok(blockedEl.querySelector('.cami-toast-how')?.textContent.includes('exportez'));

    // Déduplication par dedupeKey : reclic met à jour & focus au lieu d'empiler
    stack.push({
      id: 'blk-2',
      level: 'blocked',
      titleKey: 'security.readonly_badge',
      whyKey: 'notify.blocked_default_why',
      howToUnblockKey: 'notify.blocked_default_how',
      actionLabelKey: 'action.export',
      onActionId: 'export_copy',
      dedupeKey: 'readonly_guard',
      persistent: true,
    });
    assert.equal(stack.getActive().length, 1);
    assert.equal(stack.element.querySelectorAll('.cami-toast--blocked').length, 1);
    assert.ok(harness.document.activeElement === (blockedEl as unknown as any), 'Focus déplacé sur l’alerte bloquante');
    assert.ok(blockedEl.querySelector('.cami-toast-why')?.textContent.includes('règles du Carnet'));

    // Clic sur bouton raccourci -> callback + fermeture
    asHtml(blockedEl.querySelector('.cami-toast-action-btn')).click();
    assert.deepEqual(actions, ['export_copy']);
    assert.equal(stack.getActive().length, 0);

    // Niveau critical : role="alert", aria-live="assertive", couche --cami-z-critical-alert, persistant jusqu'à ×
    stack.push({
      id: 'crit-1',
      level: 'critical',
      titleKey: 'notify.quota_exceeded_title',
      whyKey: 'notify.quota_exceeded_why',
      howToUnblockKey: 'notify.quota_exceeded_how',
      actionLabelKey: 'modal2.diagnostic_clean_media',
      onActionId: 'open_disk_gauge',
      persistent: false,
      autoDismissMs: 10,
    });
    await waitMs(35);
    assert.equal(stack.getActive().length, 1);
    const critEl = stack.element.querySelector('.cami-toast--critical')!;
    assert.equal(critEl.getAttribute('role'), 'alert');
    assert.equal(critEl.getAttribute('aria-live'), 'assertive');
    assert.equal(stack.element.style.getPropertyValue('z-index'), 'var(--cami-z-critical-alert)');

    // L'action raccourci sur critical laisse l'alerte ouverte jusqu'à fermeture manuelle ×
    asHtml(critEl.querySelector('.cami-toast-action-btn')).click();
    assert.deepEqual(actions, ['export_copy', 'open_disk_gauge']);
    assert.equal(stack.getActive().length, 1);

    // Fermeture manuelle ×
    asHtml(critEl.querySelector('.cami-toast-close')).click();
    assert.equal(stack.getActive().length, 0);
    assert.equal(stack.element.style.getPropertyValue('z-index'), '');

    // Encart formulaire calme .cami-callout-explain
    let calloutClicked = 0;
    const callout = createExplainCallout({
      whyText: 'Sous-éléments encore actifs.',
      howToUnblockText: 'Terminez les sous-éléments avant de clôturer.',
      actionLabel: 'Voir les sous-éléments',
      onAction: () => {
        calloutClicked += 1;
      },
      doc: harness.document as unknown as Document,
    });
    callout.mount(harness.document.body as unknown as HTMLElement);
    assert.equal(callout.element.classList.contains('cami-callout-explain'), true);
    assert.ok(callout.element.textContent.includes('Sous-éléments encore actifs.'));
    assert.ok(callout.element.textContent.includes('Terminez les sous-éléments'));
    asHtml(callout.element.querySelector('.cami-callout-explain-action')).click();
    assert.equal(calloutClicked, 1);
    callout.unmount();
    assert.ok(callout.element.parentNode === null, 'Encart démonté du DOM');

    // unmount() annule les timers en attente sans fuite Node
    stack.push({ id: 'pending-timer', level: 'info', titleKey: 'notify.saved', persistent: false, autoDismissMs: 60000 });
    stack.unmount();
    assert.equal(stack.getActive().length, 0);
  } finally {
    harness.cleanup();
  }
});

// ---------------------------------------------------------------------------
// 2. PROGRESS FEEDBACK (10e BRIQUE SOCLE 60 FPS)
// ---------------------------------------------------------------------------

test('ProgressFeedback — opération < 250 ms invisible (0 flash), >= 250 ms visible, lisseur monotone rAF & GPU-only', async () => {
  const harness = installDomHarness();
  try {
    assert.equal(PROGRESS_ANTI_FLICKER_MS, 250);
    assert.equal(PROGRESS_DONE_HOLD_MS, 250);

    let clock = 1000;
    const pf = createProgressFeedback({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
      now: () => clock,
    });
    pf.mount(harness.document.body as unknown as HTMLElement);

    // Opération rapide (< 250 ms) : jamais injectée dans le DOM
    const fastOp: ProgressEvent = {
      operationId: 'op-fast',
      source: 'data_worker',
      presentation: 'thin_bar',
      phaseMode: 'determinate',
      labelKey: 'progress.quick_check',
      percent: 40,
      cancellable: false,
    };
    pf.updateOperations([fastOp]);
    assert.equal(pf.element.querySelectorAll('[role="progressbar"]').length, 0);

    clock += 120;
    pf.updateOperations([{ ...fastOp, percent: 100, done: true }]);
    assert.equal(pf.element.querySelectorAll('[role="progressbar"]').length, 0, 'Opération < 250 ms ne doit jamais flasher');

    // Opération longue (>= 250 ms) : lisseur monotone ne régressant jamais (60 % -> 45 % reste >= 60 %)
    const slowOp: ProgressEvent = {
      operationId: 'op-slow',
      source: 'compute_worker',
      presentation: 'panel',
      phaseMode: 'determinate',
      labelKey: 'progress.backup_export_package_zip',
      percent: 60,
      cancellable: false,
    };
    pf.updateOperations([slowOp]);
    assert.equal(pf.element.querySelectorAll('[role="progressbar"]').length, 0);

    clock += 260;
    pf.updateOperations([slowOp]);
    const bar = pf.element.querySelector('[role="progressbar"]')!;
    assert.ok(bar, 'Opération >= 250 ms doit être visible');
    assert.equal(bar.getAttribute('aria-valuemin'), '0');
    assert.equal(bar.getAttribute('aria-valuemax'), '100');

    // Convergence rAF vers 60 %
    for (let i = 0; i < 20; i++) {
      harness.flushRaf(16);
    }
    const valAt60 = Number(bar.getAttribute('aria-valuenow'));
    assert.equal(valAt60, 60);

    const fill = asHtml(pf.element.querySelector('.cami-progress-thin-fill'));
    assert.equal(fill.style.getPropertyValue('--cami-progress-ratio'), '0.6');
    assert.equal(fill.style.getPropertyValue('width'), '', 'Aucun style width inline : GPU-only via --cami-progress-ratio');

    const percentEl = pf.element.querySelector('.cami-progress-percent');
    assert.equal(percentEl?.textContent, '60 %');

    // Régression amont à 45 % : doit rester strictement >= 60 %
    pf.updateOperations([{ ...slowOp, percent: 45 }]);
    harness.flushRaf(16);
    assert.ok(Number(bar.getAttribute('aria-valuenow')) >= 60, 'Le lisseur monotone ne doit jamais régresser');
    assert.ok(Number(fill.style.getPropertyValue('--cami-progress-ratio')) >= 0.6);

    // Fin de l'opération -> maintien ~250 ms à 100 % avant disparition propre
    pf.updateOperations([{ ...slowOp, percent: 100, done: true }]);
    for (let i = 0; i < 15; i++) {
      harness.flushRaf(16);
    }
    assert.equal(bar.getAttribute('aria-valuenow'), '100');
    assert.equal(fill.style.getPropertyValue('--cami-progress-ratio'), '1');
    assert.equal(percentEl?.textContent, '100 %');
    assert.equal(pf.element.querySelectorAll('[role="progressbar"]').length, 1, 'Doit être maintenu brièvement à 100 %');

    clock += 260;
    pf.updateOperations([]);
    assert.equal(pf.element.querySelectorAll('[role="progressbar"]').length, 0, 'Doit disparaître après 250 ms à 100 %');

    pf.unmount();
  } finally {
    harness.cleanup();
  }
});

test('ProgressFeedback — rendu minimaliste Q7, zéro code mort panel, bouton [ Annuler ] si cancellable: true et reduced-motion', () => {
  const harness = installDomHarness({
    mediaMatches: { '(prefers-reduced-motion: reduce)': true },
  });
  try {
    let clock = 5000;
    const cancelledFromCallback: string[] = [];
    const requestedCancels: string[] = [];
    const bus = createFakeProgressBus() as ReturnType<typeof createFakeProgressBus> & {
      requestCancel?: (operationId: string) => boolean;
    };
    bus.requestCancel = (operationId: string) => {
      requestedCancels.push(operationId);
      return bus.cancel(operationId);
    };

    const pf = createProgressFeedback({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
      now: () => clock,
      onCancel: (id) => cancelledFromCallback.push(id),
    });
    pf.mount(harness.document.body as unknown as HTMLElement);
    const detach = pf.attachBus(bus);
    assert.equal(pf.element.getAttribute('data-reduced-motion'), 'true');

    // Deux opérations simultanées : cancellable: false vs cancellable: true
    const syncOp: ProgressEvent = {
      operationId: 'op-sync',
      source: 'data_worker',
      presentation: 'thin_bar',
      phaseMode: 'indeterminate',
      labelKey: 'progress.indeterminate',
      cancellable: false,
    };
    const importOp: ProgressEvent = {
      operationId: 'op-import',
      source: 'data_worker',
      presentation: 'panel',
      phaseMode: 'indeterminate',
      labelKey: 'progress.backup_import_start',
      cancellable: true,
    };

    bus.emitEvents([syncOp, importOp]);
    clock += 300;
    bus.emitEvents([syncOp, importOp]);

    const opSyncRow = pf.element.querySelector('[data-operation-id="op-sync"]')!;
    const opImportRow = pf.element.querySelector('[data-operation-id="op-import"]')!;
    assert.ok(opSyncRow && opImportRow, 'Les opérations simultanées doivent coexister sans se masquer');
    assert.equal(opSyncRow.getAttribute('data-presentation'), null, 'Code mort panel purgé');
    assert.equal(opImportRow.getAttribute('data-presentation'), null, 'Code mort panel purgé');

    // Bouton [ Annuler ] uniquement sur la ligne cancellable: true (à droite sur la même ligne)
    assert.equal(opSyncRow.querySelector('.cami-progress-cancel-btn'), null, 'Aucun bouton si cancellable: false');
    const cancelBtn = opImportRow.querySelector('.cami-progress-cancel-btn') as HTMLButtonElement | null;
    assert.ok(cancelBtn, 'Un bouton [ Annuler ] doit être affiché si cancellable: true');
    assert.equal(cancelBtn.textContent, 'Annuler');
    assert.ok(opImportRow.lastElementChild === cancelBtn, 'Le bouton [ Annuler ] doit être à droite sur la même ligne');

    // Phase indeterminate : aucun aria-valuenow ni faux pourcentage, .cami-progress-percent vide
    const opSyncTrack = opSyncRow.querySelector('[role="progressbar"]')!;
    const opImportTrack = opImportRow.querySelector('[role="progressbar"]')!;
    assert.equal(opSyncRow.getAttribute('data-indeterminate'), 'true');
    assert.equal(opSyncTrack.hasAttribute('aria-valuenow'), false);
    assert.equal(opSyncRow.querySelector('.cami-progress-percent')?.textContent, '');

    assert.equal(opImportRow.getAttribute('data-indeterminate'), 'true');
    assert.equal(opImportTrack.hasAttribute('aria-valuenow'), false);
    assert.equal(opImportRow.querySelector('.cami-progress-percent')?.textContent, '');

    // Transition indeterminate -> determinate (en reduced-motion, mise à jour directe sans saccade rAF)
    bus.emitEvents([
      { ...syncOp, phaseMode: 'determinate', percent: 50 },
      { ...importOp, phaseMode: 'determinate', labelKey: 'progress.backup_import_apply', percent: 72 },
    ]);
    assert.equal(opSyncRow.hasAttribute('data-indeterminate'), false);
    assert.equal(opSyncTrack.getAttribute('aria-valuenow'), '50');
    assert.equal(opSyncRow.querySelector('.cami-progress-percent')?.textContent, '50 %');

    assert.equal(opImportRow.hasAttribute('data-indeterminate'), false);
    assert.equal(opImportTrack.getAttribute('aria-valuenow'), '72');
    assert.equal(opImportRow.querySelector('.cami-progress-percent')?.textContent, '72 %');

    // Clic sur [ Annuler ] -> déclenche requestCancel/cancel sur le bus + callback onCancel
    const cancelBtnDet = opImportRow.querySelector('.cami-progress-cancel-btn') as HTMLButtonElement | null;
    assert.ok(cancelBtnDet);
    cancelBtnDet.click();
    assert.deepEqual(requestedCancels, ['op-import']);
    assert.deepEqual(bus.cancelledIds, ['op-import']);
    assert.deepEqual(cancelledFromCallback, ['op-import']);

    detach();
    pf.unmount();
    assert.equal(pf.element.querySelectorAll('[role="progressbar"]').length, 0, 'unmount() doit purger les barres');
  } finally {
    harness.cleanup();
  }
});

// ---------------------------------------------------------------------------
// 3. BANDEAUX PERMANENTS (1 > 2 > 3), 3 ÉCRANS OPFS & EMPTY STATE
// ---------------------------------------------------------------------------

test('PermanentBannerStack — ordre 1 > 2 > 3, report MAJ PWA si modale formulaire ouverte et zéro DOM entitlement invisible', () => {
  const harness = installDomHarness();
  try {
    let modalOpen = true;
    const clicks: string[] = [];

    const stack = createPermanentBannerStack({
      doc: harness.document as unknown as Document,
      isFormModalOpen: () => modalOpen,
      onTakeoverTab: () => clicks.push('takeover'),
      onReloadPwa: () => clicks.push('reload'),
      onViewOffer: () => clicks.push('offer'),
    });
    stack.mount(harness.document.body as unknown as HTMLElement);
    assert.equal(harness.document.documentElement.style.getPropertyValue('--cami-banner-height'), '0px');

    // Fournis dans le désordre + entitlement_readonly invisible + modale formulaire ouverte
    stack.setBanners([
      { kind: 'entitlement_readonly', priority: 3, visible: false },
      { kind: 'pwa_update_ready', priority: 2, visible: true },
      { kind: 'multi_tab_standby', priority: 1, visible: true },
    ]);

    assert.deepEqual(stack.getVisibleKinds(), ['multi_tab_standby']);
    assert.equal(stack.element.querySelector('[data-banner-kind="entitlement_readonly"]'), null);
    assert.equal(stack.element.querySelector('[data-banner-kind="pwa_update_ready"]'), null);
    assert.notEqual(harness.document.documentElement.style.getPropertyValue('--cami-banner-height'), '0px');

    // Fermeture modale formulaire -> refresh() affiche immédiatement pwa_update_ready en 2e position
    modalOpen = false;
    stack.refresh();
    assert.deepEqual(stack.getVisibleKinds(), ['multi_tab_standby', 'pwa_update_ready']);

    // Activation entitlement_readonly -> ordre strict 1 > 2 > 3
    stack.setBanners([
      { kind: 'entitlement_readonly', priority: 3, visible: true },
      { kind: 'pwa_update_ready', priority: 2, visible: true },
      { kind: 'multi_tab_standby', priority: 1, visible: true },
    ]);
    assert.deepEqual(stack.getVisibleKinds(), ['multi_tab_standby', 'pwa_update_ready', 'entitlement_readonly']);
    const renderedKinds = Array.from(stack.element.querySelectorAll('.cami-banner')).map((el) =>
      el.getAttribute('data-banner-kind')
    );
    assert.deepEqual(renderedKinds, ['multi_tab_standby', 'pwa_update_ready', 'entitlement_readonly']);

    // Actions des 3 bandeaux
    asHtml(stack.element.querySelector('[data-banner-kind="multi_tab_standby"] button')).click();
    asHtml(stack.element.querySelector('[data-banner-kind="pwa_update_ready"] .cami-btn')).click();
    asHtml(stack.element.querySelector('[data-banner-kind="entitlement_readonly"] button')).click();
    assert.deepEqual(clicks, ['takeover', 'reload', 'offer']);

    // Fermeture manuelle × sur pwa_update_ready
    asHtml(stack.element.querySelector('.cami-banner-close')).click();
    assert.deepEqual(stack.getVisibleKinds(), ['multi_tab_standby', 'entitlement_readonly']);

    stack.unmount();
    assert.equal(harness.document.documentElement.style.getPropertyValue('--cami-banner-height'), '0px');

    // P1.8a : deferredWhileModalOpen: true reporte tant que la modale est ouverte puis réapparaît dès fermeture
    modalOpen = true;
    const stackDeferred = createPermanentBannerStack({
      doc: harness.document as unknown as Document,
      isFormModalOpen: () => modalOpen,
    });
    stackDeferred.mount(harness.document.body as unknown as HTMLElement);
    stackDeferred.setBanners([{ kind: 'pwa_update_ready', priority: 2, visible: true, deferredWhileModalOpen: true }]);
    assert.deepEqual(stackDeferred.getVisibleKinds(), []);
    assert.equal(harness.document.documentElement.style.getPropertyValue('--cami-banner-height'), '0px');
    modalOpen = false;
    stackDeferred.refresh();
    assert.deepEqual(stackDeferred.getVisibleKinds(), ['pwa_update_ready']);
    stackDeferred.unmount();
    assert.equal(harness.document.documentElement.style.getPropertyValue('--cami-banner-height'), '0px');
  } finally {
    harness.cleanup();
  }
});

test('OPFS Blocked Screens (3 causes + Bloc A/B Firefox/Chromium/Safari + réessai) et EmptyState (readOnly)', () => {
  const harness = installDomHarness();
  try {
    // Détection pure du navigateur
    assert.equal(detectBrowserFamily('Mozilla/5.0 (Windows NT 10.0; rv:128.0) Gecko/20100101 Firefox/128.0'), 'firefox');
    assert.equal(detectBrowserFamily('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36'), 'chromium');
    assert.equal(detectBrowserFamily('Mozilla/5.0 (Windows NT 10.0) Chrome/128.0.0.0 Safari/537.36 Edg/128.0.0.0'), 'chromium');
    assert.equal(detectBrowserFamily('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15'), 'safari');
    assert.equal(detectBrowserFamily('CustomAgent/1.0'), 'other');

    // Écran 1 : insecure_context
    let retries = 0;
    const screen1 = createOpfsBlockedScreen({
      cause: 'insecure_context',
      onRetry: () => { retries += 1; },
      doc: harness.document as unknown as Document,
    });
    screen1.mount(harness.document.body as unknown as HTMLElement);
    assert.equal(screen1.element.getAttribute('data-opfs-cause'), 'insecure_context');
    assert.ok(screen1.element.textContent.includes('https://'));
    asHtml(screen1.element.querySelector('.cami-opfs-retry-btn')).click();
    assert.equal(retries, 1);
    screen1.unmount();

    // Écran 2 : unsupported_browser
    const screen2 = createOpfsBlockedScreen({
      cause: 'unsupported_browser',
      onRetry: () => { retries += 1; },
      doc: harness.document as unknown as Document,
    });
    screen2.mount(harness.document.body as unknown as HTMLElement);
    assert.equal(screen2.element.getAttribute('data-opfs-cause'), 'unsupported_browser');
    assert.ok(screen2.element.textContent.includes('OPFS'));
    screen2.unmount();

    // Écran 3 : storage_refused (Bloc A + Bloc B + instructions Firefox / Chromium / Safari)
    const browserCases: Array<{ ua: string; expected: 'firefox' | 'chromium' | 'safari'; keyword: string }> = [
      { ua: 'Mozilla/5.0 Gecko/20100101 Firefox/128.0', expected: 'firefox', keyword: 'Firefox' },
      { ua: 'Mozilla/5.0 AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36', expected: 'chromium', keyword: 'Chrome / Edge / Brave' },
      { ua: 'Mozilla/5.0 Version/17.5 Safari/605.1.15', expected: 'safari', keyword: 'Safari' },
    ];
    for (const c of browserCases) {
      const scr = createOpfsBlockedScreen({
        cause: 'storage_refused',
        userAgent: c.ua,
        onRetry: () => { retries += 1; },
        doc: harness.document as unknown as Document,
      });
      scr.mount(harness.document.body as unknown as HTMLElement);
      const blockA = scr.element.querySelector('[data-opfs-block="a"]');
      const blockB = scr.element.querySelector('[data-opfs-block="b"]');
      assert.ok(blockA && blockA.textContent.includes('navigation privée'));
      assert.ok(blockB && blockB.textContent.includes('Historique'));
      const primaryHint = blockB!.querySelector('.cami-opfs-browser-hint');
      assert.equal(primaryHint?.getAttribute('data-browser-hint'), c.expected);
      assert.ok(primaryHint?.textContent.includes(c.keyword));
      const retryBtn = asHtml(scr.element.querySelector('.cami-opfs-retry-btn'));
      assert.equal(retryBtn.textContent, 'Réessayer après réglage');
      retryBtn.click();
      scr.unmount();
    }
    assert.equal(retries, 4);

    // EmptyState en mode écriture vs Lecture seule strict (REGLES_UI_UX.md §1.3 & §5.4)
    let createdCount = 0;
    const emptyEditable = createEmptyState({
      title: 'Aucun élément dans ce Carnet pour l\'instant',
      description: 'Ajoutez votre premier élément pour démarrer.',
      iconId: '1B',
      actionLabel: 'Créer un élément',
      readOnly: false,
      onAction: () => { createdCount += 1; },
      doc: harness.document as unknown as Document,
    });
    emptyEditable.mount(harness.document.body as unknown as HTMLElement);
    const createBtn = asHtml(emptyEditable.element.querySelector('.cami-empty-state-action'));
    assert.ok(createBtn, 'Le bouton principal doit être présent hors Lecture seule');
    createBtn.click();
    assert.equal(createdCount, 1);
    emptyEditable.unmount();

    const emptyReadOnly = createEmptyState({
      title: 'Aucun élément dans ce Carnet pour l\'instant',
      actionLabel: 'Créer un élément',
      readOnly: true,
      onAction: () => { createdCount += 1; },
      doc: harness.document as unknown as Document,
    });
    emptyReadOnly.mount(harness.document.body as unknown as HTMLElement);
    assert.equal(
      emptyReadOnly.element.querySelector('button'),
      null,
      'Aucun bouton d\'écriture ne doit exister dans le DOM en mode Lecture seule'
    );
    emptyReadOnly.unmount();
  } finally {
    harness.cleanup();
  }
});
