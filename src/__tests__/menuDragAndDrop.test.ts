/**
 * @file src/__tests__/menuDragAndDrop.test.ts
 * @description Tests unitaires et d'intégration DOM pour le Drag & Drop paresseux (`Option 5A`)
 *   des boutons de la Ligne 2 (horizontal) et des lignes de Modale 1 (vertical + Réinitialiser).
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { UserProfile } from '../contracts/extensibility.ts';
import { createHeaderOptionM1 } from '../ui-kit/headerOptionM1.ts';
import {
  attachModalVerticalDrag,
  attachToolbarHorizontalDrag,
  computeReorderedMenuIds,
} from '../ui-kit/menuDragAndDrop.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { openGlobalSettingsModal, type GlobalAppPreferences } from '../ui-kit/modalsGlobalAndDevice.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function mockRect(el: unknown, rect: { left: number; top: number; width: number; height: number }): void {
  (el as { getBoundingClientRect: () => unknown }).getBoundingClientRect = () => ({
    ...rect,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
  });
}

function dispatchFake(
  target: EventTarget,
  type: string,
  extra: Record<string, unknown> = {}
): { prevented: boolean } {
  const ev = new MockEvent(type, { bubbles: true, cancelable: true, ...extra });
  let stopped = false;
  ev.stopPropagation = () => { stopped = true; };
  ev.target = target as unknown as typeof ev.target;
  const chain: Array<{
    _listeners?: Map<string, Set<(e: unknown) => void>>;
    _listenerOptions?: Map<string, Map<(e: unknown) => void, unknown>>;
    parentNode?: unknown;
  }> = [];
  let cur: typeof chain[number] | null = target as unknown as typeof chain[number];
  while (cur) {
    chain.push(cur);
    cur = (cur.parentNode as typeof chain[number] | null) ?? null;
  }
  const fire = (node: typeof chain[number], capturePhase: boolean): void => {
    const set = node._listeners?.get(type);
    const opts = node._listenerOptions?.get(type);
    if (!set) return;
    for (const cb of [...set]) {
      const o = opts?.get(cb);
      const isCap = o === true || (typeof o === 'object' && o !== null && (o as { capture?: boolean }).capture === true);
      if (isCap === capturePhase && !stopped) {
        ev.currentTarget = node as unknown as typeof ev.currentTarget;
        cb(ev);
      }
    }
  };
  for (let i = chain.length - 1; i >= 0 && !stopped; i -= 1) fire(chain[i], true);
  for (let i = 0; i < chain.length && !stopped; i += 1) fire(chain[i], false);
  return { prevented: ev.defaultPrevented };
}

function sampleProfile(actionOrder: readonly string[] = []): UserProfile {
  return {
    userId: '01950000-0000-7000-8000-000000000001',
    displayName: 'Alice',
    email: 'alice@example.org',
    role: 'admin',
    locale: 'fr',
    allowedAppMode: 'simple',
    defaultPublicCarnetAccess: 'read',
    canCreatePrivateCarnet: true,
    canShareOwnCarnet: true,
    canCreatePublicCarnet: true,
    menuPrefs: {
      preset: 'personnalise',
      pinnedActionIds: ['new_element', 'display_filters'],
      actionOrder: [...actionOrder],
    },
  };
}

function sampleGlobalPrefs(): GlobalAppPreferences {
  return {
    theme: 'dark',
    rootFolderName: 'Cami-le-Carmalin',
    syncTransport: 'none',
    syncHeartbeatSeconds: 30,
    maxLocalBackups: 10,
    vaultAutoLockMinutes: 15,
  };
}

test('computeReorderedMenuIds — placement avant/après et cas limites', () => {
  const base = ['a', 'b', 'c', 'd'];
  assert.deepEqual(computeReorderedMenuIds(base, 'a', 'c', 'after'), ['b', 'c', 'a', 'd']);
  assert.deepEqual(computeReorderedMenuIds(base, 'd', 'b', 'before'), ['a', 'd', 'b', 'c']);
  assert.deepEqual(computeReorderedMenuIds(base, 'b', 'b', 'before'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(computeReorderedMenuIds(base, 'missing', 'b', 'after'), ['a', 'b', 'c', 'd']);
});

test('DnD horizontal Ligne 2 — réordonnancement souris, clic fantôme supprimé et préservation de …/select', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const host = doc.createElement('div');
    host.className = 'cami-header-toolbar-items';
    const b1 = doc.createElement('button');
    b1.setAttribute('data-action-id', 'new_element');
    const b2 = doc.createElement('button');
    b2.setAttribute('data-action-id', 'display_filters');
    const b3 = doc.createElement('button');
    b3.setAttribute('data-action-id', 'trash');
    const sel = doc.createElement('select');
    sel.setAttribute('data-header-view-selector', 'true');
    const more = doc.createElement('button');
    more.setAttribute('data-action', 'toolbar-overflow');
    host.appendChild(b1);
    host.appendChild(b2);
    host.appendChild(b3);
    host.appendChild(more);
    host.appendChild(sel);
    doc.body.appendChild(host);

    mockRect(b1, { left: 0, top: 0, width: 40, height: 36 });
    mockRect(b2, { left: 48, top: 0, width: 40, height: 36 });
    mockRect(b3, { left: 96, top: 0, width: 40, height: 36 });

    let order = ['new_element', 'display_filters', 'trash', 'print'];
    const calls: string[][] = [];
    let actionClicks = 0;
    b3.addEventListener('click', () => { actionClicks += 1; });

    const dnd = attachToolbarHorizontalDrag({
      doc,
      host,
      getFullOrder: () => order,
      onReorder: (next) => {
        order = [...next];
        calls.push([...next]);
      },
    });
    const onPd = (ev: Event): void => dnd.handlePointerDown(ev as PointerEvent);
    host.addEventListener('pointerdown', onPd);

    // Glisser `trash` tout à gauche avant `new_element` (conserve `print` en débordement)
    dispatchFake(b3, 'pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 110, clientY: 16 });
    dispatchFake(doc, 'pointermove', { pointerId: 1, clientX: 10, clientY: 16 });
    assert.equal(b3.classList.contains('is-menu-dragging'), true);
    assert.equal(b1.classList.contains('is-menu-drop-before'), true);
    dispatchFake(doc, 'pointerup', { pointerId: 1, clientX: 10, clientY: 16 });

    assert.deepEqual(calls, [['trash', 'new_element', 'display_filters', 'print']]);
    assert.equal(b3.classList.contains('is-menu-dragging'), false);
    assert.equal(b1.classList.contains('is-menu-drop-before'), false);

    // Clic fantôme juste après drop doit être supprimé
    dispatchFake(b3, 'click');
    assert.equal(actionClicks, 0, 'Le clic fantôme post-drag doit être ignoré');

    // Sélecteur de vue et bouton … ne doivent jamais déclencher de réordonnancement
    dispatchFake(sel, 'pointerdown', { pointerId: 2, pointerType: 'mouse', button: 0, clientX: 160, clientY: 16 });
    dispatchFake(doc, 'pointermove', { pointerId: 2, clientX: 10, clientY: 16 });
    dispatchFake(doc, 'pointerup', { pointerId: 2, clientX: 10, clientY: 16 });
    dispatchFake(more, 'pointerdown', { pointerId: 3, pointerType: 'mouse', button: 0, clientX: 145, clientY: 16 });
    dispatchFake(doc, 'pointermove', { pointerId: 3, clientX: 10, clientY: 16 });
    dispatchFake(doc, 'pointerup', { pointerId: 3, clientX: 10, clientY: 16 });
    assert.equal(calls.length, 1);

    host.removeEventListener('pointerdown', onPd);
    dnd.dispose();
  } finally {
    harness.cleanup();
  }
});

test('DnD paresseux Ligne 2 via HeaderOptionM1 — HTML5 dragstart/drop appelle onReorderToolbarActions', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    const reorders: string[][] = [];
    const header = createHeaderOptionM1({
      activeCarnet: { id: 'c1', name: 'Test', iconId: '1B', toneId: '1' },
      carnets: [{ id: 'c1', name: 'Test', iconId: '1B', toneId: '1' }],
      securityState: 'unsecured',
      toolbarActions: [
        { id: 'new_element', label: 'Nouveau', iconId: '25B', essential: true },
        { id: 'display_filters', label: 'Filtres', iconId: '17B', essential: true },
        { id: 'print', label: 'Imprimer', iconId: '29B' },
      ],
      stack,
      doc,
      onReorderToolbarActions: (next) => reorders.push([...next]),
    });
    header.mount(doc.body);

    const bPrint = doc.querySelector('[data-action-id="print"]') as HTMLElement;
    const bNew = doc.querySelector('[data-action-id="new_element"]') as HTMLElement;
    mockRect(bNew, { left: 0, top: 0, width: 40, height: 36 });
    mockRect(bPrint, { left: 90, top: 0, width: 40, height: 36 });

    dispatchFake(bPrint, 'dragstart', { clientX: 100, clientY: 10 });
    await flushMicrotasks();
    dispatchFake(bNew, 'dragover', { clientX: 5, clientY: 10 });
    dispatchFake(bNew, 'drop', { clientX: 5, clientY: 10 });

    assert.deepEqual(reorders, [['print', 'new_element', 'display_filters']]);
    header.unmount();
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('DnD vertical Modale 1 — 16 boutons Ligne 2, glisser-déposer + Réinitialiser l’ordre par défaut', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    let savedOrder: string[] | null = null;

    const modal = openGlobalSettingsModal({
      profile: sampleProfile(['print', 'trash', 'new_element']),
      globalPrefs: sampleGlobalPrefs(),
      doc,
      stack,
      onSave: (res) => {
        savedOrder = [...res.profile.menuPrefs.actionOrder];
      },
    });

    const rows = Array.from(modal.element.querySelectorAll('[data-menu-order-id]'));
    assert.equal(rows.length, 16, 'Modale 1 expose les 16 boutons de la Ligne 2');
    assert.equal(modal.element.querySelector('[data-menu-order-id="menu_main"]'), null);
    assert.equal(modal.element.querySelector('[data-menu-order-id="carnet_selector"]'), null);
    assert.equal(rows[0].getAttribute('data-menu-order-id'), 'print');
    assert.equal(rows[1].getAttribute('data-menu-order-id'), 'trash');
    assert.ok(modal.element.querySelector('.cami-menu-order-icon .trash-icon-svg'), 'Corbeille SVG en Modale 1');

    // Tester le DnD vertical (direct attach + lazy pointerdown)
    const host = modal.element.querySelector('.cami-menu-order-list') as HTMLElement;
    rows.forEach((r, i) => mockRect(r, { left: 0, top: i * 40, width: 320, height: 36 }));
    let localOrder = rows.map((r) => r.getAttribute('data-menu-order-id')!);
    const directCtrl = attachModalVerticalDrag({
      doc,
      host,
      getFullOrder: () => localOrder,
      onReorder: (next) => { localOrder = [...next]; },
    });
    const labelOfRow = (id: string): HTMLElement =>
      modal.element.querySelector(`[data-menu-order-id="${id}"] .cami-menu-order-label`) as HTMLElement;
    const onPd = (ev: Event): void => directCtrl.handlePointerDown(ev as PointerEvent);
    host.addEventListener('pointerdown', onPd);
    dispatchFake(labelOfRow('new_element'), 'pointerdown', { pointerId: 7, pointerType: 'mouse', button: 0, clientX: 60, clientY: 96 });
    dispatchFake(doc, 'pointermove', { pointerId: 7, clientX: 60, clientY: 4 });
    dispatchFake(doc, 'pointerup', { pointerId: 7, clientX: 60, clientY: 4 });
    host.removeEventListener('pointerdown', onPd);
    directCtrl.dispose();
    assert.equal(localOrder[0], 'new_element');
    assert.equal(localOrder[1], 'print');

    // Bouton « Réinitialiser l'ordre par défaut » -> remet l'ordre canonique
    (modal.element.querySelector('[data-action="reset-menu-order"]') as HTMLElement).click();
    const afterReset = Array.from(modal.element.querySelectorAll('[data-menu-order-id]')).map((el) =>
      el.getAttribute('data-menu-order-id')
    );
    assert.equal(afterReset[0], 'new_element');
    assert.equal(afterReset[1], 'quick_voice');
    assert.equal(afterReset[2], 'display_filters');
    assert.equal(afterReset[15], 'trash');

    (modal.element.querySelector('[data-action="save-global-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.deepEqual(savedOrder, []);
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});
