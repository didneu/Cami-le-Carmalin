/**
 * @file src/__tests__/modalAndConfirm.test.ts
 * @description Tests unitaires de la Tranche 3.2 (Lot 3.2.7) :
 *   - `NavigationOverlayStack` : empilement `z-index = 400 + index * 10` (+ tiroir `200`),
 *     Retour Android `5C` (`pushState`/`popstate` anti-boucle sans modifier l'URL),
 *     `Échap` sur sommet uniquement, `FocusTrap` (`Tab`/`Shift+Tab`), restauration du focus,
 *     `Ctrl+S`/`Cmd+S` sur modale formulaire active, `hasOpenFormModal()`, `subscribe()`, `dispose()`.
 *   - `Modal` : badge de portée, tampon Carnet, croix `.btn-modal-close`, fermeture backdrop,
 *     garde-fou `dirty` via `ConfirmDialog` et garde anti-réentrance sur `close()`.
 *   - `ConfirmDialog` : mode simple et mode double confirmation obligatoire (2 clics),
 *     proscription absolue de `window.alert`/`window.confirm`/`window.open`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { createModal } from '../ui-kit/modal.ts';
import { openConfirmDialog } from '../ui-kit/confirmDialog.ts';

function dispatchKey(
  doc: { dispatchEvent(ev: MockEvent): boolean },
  key: string,
  mods: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}
): MockEvent {
  const ev = new MockEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    shiftKey: Boolean(mods.shiftKey),
    ctrlKey: Boolean(mods.ctrlKey),
    metaKey: Boolean(mods.metaKey),
    altKey: Boolean(mods.altKey),
  });
  doc.dispatchEvent(ev);
  return ev;
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

test('ModalStack & Modal — Empilement z-index (tiroir 200, modale 400, sous-modale 410) et Échap sommet uniquement', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    const drawerEl = harness.document.createElement('div') as unknown as HTMLElement;
    let drawerCloseCalls = 0;
    stack.push({
      id: 'drawer-menu',
      kind: 'drawer',
      container: drawerEl,
      onRequestClose: () => {
        drawerCloseCalls += 1;
      },
    });
    assert.equal(stack.getZIndex('drawer-menu'), 200);
    assert.equal(drawerEl.style.zIndex, '200');
    assert.equal(harness.document.body.getAttribute('data-overlay-open'), 'true');

    const content1 = harness.document.createElement('div') as unknown as HTMLElement;
    content1.textContent = 'Contenu modale 1';
    const modal1 = createModal({
      id: 'modal-1',
      title: 'Réglages du Carnet actif',
      scopeBadge: { scope: 'carnet', carnetName: 'Budget 2026' },
      contextStamp: 'Nouvel élément ▸ Budget 2026',
      content: content1,
      stack,
      doc: harness.document as unknown as Document,
    });
    modal1.open();
    assert.equal(stack.getZIndex('modal-1'), 400);
    assert.equal(modal1.element.style.zIndex, '400');

    // Vérification badge portée, tampon Carnet, croix .btn-modal-close et setTitle
    const scopeBadge = modal1.element.querySelector('.cami-badge--scope');
    assert.ok(scopeBadge, 'Le badge de portée doit être affiché');
    assert.equal(scopeBadge.textContent, 'Propre au Carnet : Budget 2026');
    const stamp = modal1.element.querySelector('.cami-modal-context-stamp');
    assert.equal(stamp?.textContent, 'Nouvel élément ▸ Budget 2026');
    const closeBtn = modal1.element.querySelector('.btn-modal-close');
    assert.ok(closeBtn, 'La croix .btn-modal-close doit être présente');
    assert.equal(closeBtn.getAttribute('aria-label'), 'Fermer');
    modal1.setTitle('Titre mis à jour');
    assert.equal(modal1.element.querySelector('.cami-modal-title')?.textContent, 'Titre mis à jour');

    const content2 = harness.document.createElement('div') as unknown as HTMLElement;
    const modal2 = createModal({
      id: 'modal-2',
      title: 'Sous-modale',
      content: content2,
      stack,
      doc: harness.document as unknown as Document,
    });
    modal2.open();
    assert.equal(stack.getZIndex('modal-2'), 410);
    assert.equal(modal2.element.style.zIndex, '410');
    assert.equal(stack.getDepth(), 3);

    // Échap ne dépile QUE le sommet (410) et laisse la modale 400 intacte
    const escEv = dispatchKey(harness.document, 'Escape');
    await flushMicrotasks();
    assert.equal(escEv.defaultPrevented, true);
    assert.equal(modal2.isOpen(), false);
    assert.equal(modal1.isOpen(), true);
    assert.equal(stack.getDepth(), 2);
    assert.equal(stack.getTop()?.id, 'modal-1');
    assert.equal(drawerCloseCalls, 0);

    // Fermeture par clic backdrop sur modal1
    modal1.element.click();
    await flushMicrotasks();
    assert.equal(modal1.isOpen(), false);

    // Vérification closeOnBackdrop: false
    const modalLocked = createModal({
      id: 'modal-locked-backdrop',
      title: 'Modale verrouillée',
      content: harness.document.createElement('div') as unknown as HTMLElement,
      closeOnBackdrop: false,
      stack,
      doc: harness.document as unknown as Document,
    });
    modalLocked.open();
    modalLocked.element.click();
    await flushMicrotasks();
    assert.equal(modalLocked.isOpen(), true, 'closeOnBackdrop: false empêche la fermeture au clic backdrop');
    await modalLocked.close('close_button');

    stack.pop('drawer-menu', 'programmatic');
    assert.equal(stack.getDepth(), 0);
    assert.equal(harness.document.body.hasAttribute('data-overlay-open'), false);
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('ModalStack — Retour Android 5C (pushState / popstate) sans modifier URL ni boucle infinie', async () => {
  const harness = installDomHarness();
  try {
    const pushUrls: Array<string | undefined> = [];
    const replaceUrls: Array<string | undefined> = [];
    const origPushState = harness.window.history.pushState.bind(harness.window.history);
    const origReplaceState = harness.window.history.replaceState.bind(harness.window.history);
    harness.window.history.pushState = (state: unknown, title: string, url?: string) => {
      pushUrls.push(url);
      origPushState(state, title, url);
    };
    harness.window.history.replaceState = (state: unknown, title: string, url?: string) => {
      replaceUrls.push(url);
      origReplaceState(state, title, url);
    };

    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    const closeReasons: string[] = [];
    const modal1 = createModal({
      id: 'm5c-1',
      title: 'Modale 1',
      content: harness.document.createElement('div') as unknown as HTMLElement,
      onClose: (r) => closeReasons.push(`m1:${r}`),
      stack,
      doc: harness.document as unknown as Document,
    });
    const modal2 = createModal({
      id: 'm5c-2',
      title: 'Modale 2',
      content: harness.document.createElement('div') as unknown as HTMLElement,
      onClose: (r) => closeReasons.push(`m2:${r}`),
      stack,
      doc: harness.document as unknown as Document,
    });

    modal1.open();
    modal2.open();
    assert.deepEqual(pushUrls, [undefined], 'Sentinelle unique : 1 seul pushState sans altérer l URL');
    assert.deepEqual(replaceUrls, [undefined], 'La 2e superposition remplace la sentinelle sans altérer l URL');
    assert.deepEqual(harness.window.history.state, { camiOverlayId: 'm5c-2' });

    // Retour Android simulé (popstate via history.back()) -> ferme uniquement m5c-2 sans boucle
    harness.window.history.back();
    await flushMicrotasks();
    assert.equal(modal2.isOpen(), false);
    assert.equal(modal1.isOpen(), true);
    assert.equal(stack.getDepth(), 1);
    assert.deepEqual(closeReasons, ['m2:history_back']);

    // Fermeture via bouton × appelle history.back() protégé (ne doit pas fermer autre chose ni boucler)
    const closeBtn = modal1.element.querySelector('.btn-modal-close') as HTMLButtonElement;
    closeBtn.click();
    await flushMicrotasks();
    assert.equal(modal1.isOpen(), false);
    assert.equal(stack.getDepth(), 0);
    assert.deepEqual(closeReasons, ['m2:history_back', 'm1:close_button']);

    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Modal — Garde-fou dirty (×, Échap, backdrop, popstate) + ré-empilement historique + anti-réentrance', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    const pushCalls: unknown[] = [];
    const origPush = harness.window.history.pushState.bind(harness.window.history);
    harness.window.history.pushState = (state: unknown, title: string, url?: string) => {
      pushCalls.push(state);
      origPush(state, title, url);
    };

    const modal = createModal({
      id: 'dirty-form',
      title: 'Éditer élément',
      isFormModal: true,
      content: harness.document.createElement('div') as unknown as HTMLElement,
      stack,
      doc: harness.document as unknown as Document,
    });
    modal.open();
    modal.setDirty(true);

    // 1. Fermeture × + appel concurrent close('escape') -> UN SEUL ConfirmDialog à z-index 410
    const p1 = modal.close('close_button');
    const p2 = modal.close('escape');
    assert.equal(p1, p2, 'Garde anti-réentrance : doit retourner la même promesse');
    const confirmDialogs = harness.document.querySelectorAll('[data-confirm-dialog="true"]');
    assert.equal(confirmDialogs.length, 1, 'Ne doit pas empiler 2 ConfirmDialog identiques');
    assert.equal(confirmDialogs[0].style.zIndex, '410');
    assert.equal(
      confirmDialogs[0].querySelector('.cami-confirm-message')?.textContent,
      'Des modifications ne sont pas enregistrées. Quitter quand même ?'
    );

    // Annuler -> la modale formulaire reste ouverte intacte
    const cancelBtn = confirmDialogs[0].querySelector('[data-confirm-action="cancel"]');
    assert.ok(cancelBtn);
    cancelBtn.click();
    assert.equal(await p1, false);
    assert.equal(modal.isOpen(), true);
    assert.equal(stack.getDepth(), 1);

    // 2. Tentative par Retour Android (popstate) -> annuler ré-empile history.pushState
    const pushCountBeforePop = pushCalls.length;
    harness.window.history.back();
    await flushMicrotasks();
    const confirmOnPop = harness.document.querySelector('[data-confirm-dialog="true"]');
    assert.ok(confirmOnPop, 'popstate sur modale dirty doit ouvrir ConfirmDialog');
    confirmOnPop.querySelector('[data-confirm-action="cancel"]')?.click();
    await flushMicrotasks();
    await flushMicrotasks();

    assert.equal(modal.isOpen(), true, 'La modale dirty reste ouverte après annulation sur popstate');
    assert.ok(
      pushCalls.length >= pushCountBeforePop + 1,
      'Doit préserver la pile historique sans fermer la modale dirty'
    );
    assert.deepEqual(harness.window.history.state, { camiOverlayId: 'dirty-form' });

    // 3. Tentative par Échap puis confirmation -> ferme proprement
    dispatchKey(harness.document, 'Escape');
    const confirmOnEsc = harness.document.querySelector('[data-confirm-dialog="true"]');
    assert.ok(confirmOnEsc, 'Échap sur modale dirty doit ouvrir ConfirmDialog');
    confirmOnEsc.querySelector('[data-confirm-action="confirm"]')?.click();
    await flushMicrotasks();
    await flushMicrotasks();

    assert.equal(modal.isOpen(), false);
    assert.equal(stack.getDepth(), 0);
    assert.equal(stack.hasOpenFormModal(), false);

    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('ModalStack — Ctrl+S / Cmd+S uniquement sur modale formulaire active & hasOpenFormModal()', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    const observedFormStates: boolean[] = [];
    const unsubscribe = stack.subscribe((snap) => observedFormStates.push(snap.hasOpenFormModal));

    let saveCount = 0;
    const formModal = createModal({
      id: 'form-1',
      title: 'Nouvel élément',
      isFormModal: true,
      onSaveShortcut: () => {
        saveCount += 1;
      },
      content: harness.document.createElement('div') as unknown as HTMLElement,
      stack,
      doc: harness.document as unknown as Document,
    });
    formModal.open();
    assert.equal(stack.hasOpenFormModal(), true);

    // Ctrl+S déclenche onSaveShortcut avec preventDefault()
    const ctrlS = dispatchKey(harness.document, 's', { ctrlKey: true });
    assert.equal(ctrlS.defaultPrevented, true);
    assert.equal(saveCount, 1);

    // Cmd+S (macOS, majuscule S) déclenche également onSaveShortcut
    const cmdS = dispatchKey(harness.document, 'S', { metaKey: true });
    assert.equal(cmdS.defaultPrevented, true);
    assert.equal(saveCount, 2);

    // Modale non-formulaire empilée par-dessus -> Ctrl+S ne doit PAS déclencher form-1
    const infoModal = createModal({
      id: 'info-top',
      title: 'Aide',
      isFormModal: false,
      content: harness.document.createElement('div') as unknown as HTMLElement,
      stack,
      doc: harness.document as unknown as Document,
    });
    infoModal.open();
    const blockedCtrlS = dispatchKey(harness.document, 's', { ctrlKey: true });
    assert.equal(blockedCtrlS.defaultPrevented, false);
    assert.equal(saveCount, 2);

    await infoModal.close('programmatic');
    await formModal.close('programmatic');
    assert.equal(stack.hasOpenFormModal(), false);
    assert.equal(observedFormStates[0], true);
    assert.equal(observedFormStates[observedFormStates.length - 1], false);

    unsubscribe();
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('ModalStack — FocusTrap cyclique (Tab / Shift+Tab) et restauration du focus au déclencheur', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    const triggerBtn = harness.document.createElement('button') as unknown as HTMLButtonElement;
    triggerBtn.textContent = 'Ouvrir';
    harness.document.body.appendChild(triggerBtn as unknown as any);
    triggerBtn.focus();
    assert.ok(harness.document.activeElement === (triggerBtn as unknown as any));

    const content = harness.document.createElement('div') as unknown as HTMLElement;
    const inputEl = harness.document.createElement('input') as unknown as HTMLInputElement;
    const disabledBtn = harness.document.createElement('button') as unknown as HTMLButtonElement;
    disabledBtn.disabled = true;
    const saveBtn = harness.document.createElement('button') as unknown as HTMLButtonElement;
    saveBtn.textContent = 'Enregistrer';
    content.appendChild(inputEl);
    content.appendChild(disabledBtn);
    content.appendChild(saveBtn);

    const modal = createModal({
      id: 'focus-modal',
      title: 'Piège de focus',
      content,
      stack,
      doc: harness.document as unknown as Document,
    });
    modal.open();

    const closeBtn = modal.element.querySelector('.btn-modal-close') as HTMLButtonElement;
    // Focus initial : premier élément focalisable dans la modale (.btn-modal-close)
    assert.ok(harness.document.activeElement === (closeBtn as unknown as any));

    // Tab : closeBtn -> inputEl -> saveBtn (saute disabledBtn) -> closeBtn (boucle)
    const tab1 = dispatchKey(harness.document, 'Tab');
    assert.equal(tab1.defaultPrevented, true);
    assert.ok(harness.document.activeElement === (inputEl as unknown as any));

    dispatchKey(harness.document, 'Tab');
    assert.ok(harness.document.activeElement === (saveBtn as unknown as any));

    dispatchKey(harness.document, 'Tab');
    assert.ok(harness.document.activeElement === (closeBtn as unknown as any));

    // Shift+Tab : closeBtn -> saveBtn (boucle inverse) -> inputEl
    const shiftTab1 = dispatchKey(harness.document, 'Tab', { shiftKey: true });
    assert.equal(shiftTab1.defaultPrevented, true);
    assert.ok(harness.document.activeElement === (saveBtn as unknown as any));

    dispatchKey(harness.document, 'Tab', { shiftKey: true });
    assert.ok(harness.document.activeElement === (inputEl as unknown as any));

    // Fermeture -> restauration du focus au bouton déclencheur
    await modal.close('close_button');
    assert.ok(harness.document.activeElement === (triggerBtn as unknown as any));

    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('ConfirmDialog — Mode simple, mode double confirmation obligatoire (2 clics) et 0 boîtes natives', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    // 1. Mode simple : Confirmer -> true
    const pConfirm = openConfirmDialog({
      title: 'Archiver élément',
      message: 'Voulez-vous archiver cet élément ?',
      confirmLabel: 'Archiver',
      doc: harness.document as unknown as Document,
      stack,
    });
    const confirmBtn = harness.document.querySelector('[data-confirm-action="confirm"]');
    assert.ok(confirmBtn);
    assert.ok(confirmBtn.classList.contains('cami-btn--primary'));
    confirmBtn.click();
    assert.equal(await pConfirm, true);

    // 2. Mode simple : Croix × -> false ; Échap -> false
    const pCross = openConfirmDialog({
      title: 'Supprimer',
      message: 'Supprimer ?',
      destructive: true,
      doc: harness.document as unknown as Document,
      stack,
    });
    const dangerBtn = harness.document.querySelector('[data-confirm-action="confirm"]');
    assert.ok(dangerBtn);
    assert.ok(dangerBtn.classList.contains('cami-btn--danger'));
    harness.document.querySelector('.btn-modal-close')?.click();
    assert.equal(await pCross, false);

    const pEsc = openConfirmDialog({
      title: 'Échap test',
      message: 'Fermer par Échap ?',
      doc: harness.document as unknown as Document,
      stack,
    });
    dispatchKey(harness.document, 'Escape');
    assert.equal(await pEsc, false);

    // 3. Mode DOUBLE CONFIRMATION obligatoire : impossible de valider en 1 clic
    let resolvedDouble: boolean | null = null;
    const pDouble = openConfirmDialog({
      title: 'Supprimer définitivement le Carnet',
      message: 'Tous les éléments de ce Carnet seront supprimés définitivement.',
      destructive: true,
      doubleConfirm: true,
      doc: harness.document as unknown as Document,
      stack,
    }).then((val) => {
      resolvedDouble = val;
      return val;
    });

    // Étape 1 : bouton final absent, aucun bouton désactivé factice, bouton [ Continuer… ] présent
    assert.equal(harness.document.querySelector('[data-confirm-action="confirm-final"]'), null);
    const continueBtn = harness.document.querySelector('[data-confirm-action="continue"]');
    assert.ok(continueBtn, 'L étape 1 doit afficher [ Continuer… ]');
    assert.equal(continueBtn.disabled, false, 'Aucun faux bouton grisé permanent');

    // Clic étape 1 -> NE résout PAS la promesse, révèle l étape 2
    continueBtn.click();
    await flushMicrotasks();
    assert.equal(resolvedDouble, null, 'Impossible de valider une double confirmation en 1 seul clic');
    assert.ok(harness.document.querySelector('[data-confirm-step-panel="2"]'));

    const finalBtn = harness.document.querySelector('[data-confirm-action="confirm-final"]');
    assert.ok(finalBtn, 'L étape 2 doit révéler [ Confirmer définitivement ]');
    assert.ok(finalBtn.classList.contains('cami-btn--danger'));
    finalBtn.click();
    assert.equal(await pDouble, true);
    assert.equal(resolvedDouble, true);

    // 4. Contrôle statique : proscription absolue de window.alert / window.confirm / window.open
    const rootDir = process.cwd();
    for (const rel of ['src/ui-kit/modalStack.ts', 'src/ui-kit/modal.ts', 'src/ui-kit/confirmDialog.ts']) {
      const code = fs.readFileSync(path.join(rootDir, rel), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
      assert.equal(/\bwindow\s*\.\s*(?:alert|confirm|open)\b/.test(code), false, `${rel} interdit window.alert/confirm/open`);
    }

    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('ModalStack — dispose() nettoie tous les écouteurs keydown/popstate (zéro fuite mémoire)', () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    let closeCalls = 0;
    let saveCalls = 0;
    const container = harness.document.createElement('div') as unknown as HTMLElement;
    stack.push({
      id: 'leak-check',
      kind: 'modal',
      container,
      isFormModal: true,
      onSaveShortcut: () => {
        saveCalls += 1;
      },
      onRequestClose: () => {
        closeCalls += 1;
      },
    });

    stack.dispose();
    assert.equal(stack.getDepth(), 0);
    assert.equal(stack.hasOpenFormModal(), false);
    assert.equal(harness.document.body.hasAttribute('data-overlay-open'), false);

    // Aucun événement ne doit plus réveiller la pile après dispose()
    dispatchKey(harness.document, 'Escape');
    dispatchKey(harness.document, 's', { ctrlKey: true });
    harness.window.dispatchEvent(new MockEvent('popstate'));
    assert.equal(closeCalls, 0);
    assert.equal(saveCalls, 0);
  } finally {
    harness.cleanup();
  }
});

test('ModalStack — P0.2 (asyncHistory) : transition tiroir -> modale et annulation dirty popstate sans course', async () => {
  const harness = installDomHarness({ asyncHistory: true });
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    // 1. Transition tiroir -> modale : pop(drawer) suivi immédiatement de modal.open()
    const drawerEl = harness.document.createElement('div') as unknown as HTMLElement;
    stack.push({
      id: 'drawer-async',
      kind: 'drawer',
      container: drawerEl,
      onRequestClose: () => { stack.pop('drawer-async', 'programmatic'); },
    });
    const modal = createModal({
      id: 'modal-after-drawer',
      title: 'Modale après tiroir',
      isFormModal: true,
      scopeBadge: { scope: 'global' },
      content: harness.document.createElement('div') as unknown as HTMLElement,
      stack,
      doc: harness.document as unknown as Document,
    });

    stack.pop('drawer-async', 'programmatic');
    modal.open();
    await flushMicrotasks();
    await flushMicrotasks();

    assert.equal(modal.isOpen(), true, 'La modale ouverte juste après fermeture du tiroir ne doit PAS être refermée');
    assert.equal(stack.getDepth(), 1);
    assert.deepEqual(harness.window.history.state, { camiOverlayId: 'modal-after-drawer' });

    // 2. Retour Android asynchrone sur modale dirty + Annuler ConfirmDialog -> reste ouverte & historique cohérent
    modal.setDirty(true);
    harness.window.history.back();
    await flushMicrotasks();
    const confirmDlg = harness.document.querySelector('[data-confirm-dialog="true"]');
    assert.ok(confirmDlg, 'popstate async sur modale dirty doit ouvrir ConfirmDialog');
    (confirmDlg.querySelector('[data-confirm-action="cancel"]') as unknown as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();

    assert.equal(modal.isOpen(), true, 'La modale dirty reste ouverte après annulation');
    assert.equal(stack.getDepth(), 1);
    assert.deepEqual(harness.window.history.state, { camiOverlayId: 'modal-after-drawer' });

    // 3. P2.3d : fermeture propre démonte scopeBadgeCtrl, réouverture le remonte proprement
    modal.setDirty(false);
    await modal.close('close_button');
    await flushMicrotasks();
    assert.equal(modal.isOpen(), false);
    assert.equal(modal.element.querySelector('.cami-badge--scope'), null);

    modal.open();
    await flushMicrotasks();
    assert.ok(modal.element.querySelector('.cami-badge--scope'), 'scopeBadge doit être remonté à la réouverture');

    await modal.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Modal & ConfirmDialog — #6 drag-select débordant sur backdrop et Escape IME/defaultPrevented ignorés', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    const content = harness.document.createElement('div') as unknown as HTMLElement;
    const input = harness.document.createElement('input') as unknown as HTMLInputElement;
    content.appendChild(input);

    const modal = createModal({
      id: 'drag-guard-modal',
      title: 'Modale dirty',
      isFormModal: true,
      content,
      stack,
      doc: harness.document as unknown as Document,
    });

    // Capture les écouteurs réels mousedown/pointerdown enregistrés sur backdrop (MockNode ne propage pas bubbles)
    const backdropEl = modal.element as unknown as {
      _listeners: Map<string, Set<(ev: MockEvent) => void>>;
      click(): void;
    };
    const emitOnBackdrop = (type: string, target: unknown): void => {
      const ev = new MockEvent(type, { bubbles: true, cancelable: true });
      ev.target = target;
      ev.currentTarget = backdropEl;
      for (const cb of [...(backdropEl._listeners.get(type) ?? [])]) cb(ev);
    };

    modal.open();
    modal.setDirty(true);

    // 1. mousedown démarré dans <input> puis click relâché sur backdrop -> reste ouverte, 0 ConfirmDialog
    emitOnBackdrop('mousedown', input);
    modal.element.click();
    await flushMicrotasks();
    assert.equal(modal.isOpen(), true);
    assert.equal(harness.document.querySelectorAll('[data-confirm-dialog="true"]').length, 0);

    // 2. Escape avec isComposing: true ou defaultPrevented: true -> ignoré
    const imeEv = new MockEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true });
    harness.document.dispatchEvent(imeEv);
    await flushMicrotasks();
    assert.equal(imeEv.defaultPrevented, false);
    assert.equal(harness.document.querySelectorAll('[data-confirm-dialog="true"]').length, 0);

    const preventedEv = new MockEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    preventedEv.preventDefault();
    harness.document.dispatchEvent(preventedEv);
    await flushMicrotasks();
    assert.equal(harness.document.querySelectorAll('[data-confirm-dialog="true"]').length, 0);

    // 3. Vrai mousedown + click directement sur backdrop -> ouvre ConfirmDialog
    emitOnBackdrop('mousedown', backdropEl);
    modal.element.click();
    await flushMicrotasks();
    const confirmDlg = harness.document.querySelector('[data-confirm-dialog="true"]') as HTMLElement | null;
    assert.ok(confirmDlg, 'Un vrai clic backdrop doit ouvrir ConfirmDialog');

    // Drag-select interne sur ConfirmDialog ne le ferme pas non plus
    const confirmInternal = confirmDlg as unknown as { _listeners: Map<string, Set<(ev: MockEvent) => void>> };
    const confirmMsg = confirmDlg.querySelector('.cami-confirm-message');
    const evConfirmDown = new MockEvent('mousedown', { bubbles: true, cancelable: true });
    evConfirmDown.target = confirmMsg;
    evConfirmDown.currentTarget = confirmDlg;
    for (const cb of [...(confirmInternal._listeners.get('mousedown') ?? [])]) cb(evConfirmDown);
    confirmDlg.click();
    await flushMicrotasks();
    assert.ok(harness.document.querySelector('[data-confirm-dialog="true"]'));

    // Annuler ConfirmDialog puis fermer proprement
    (confirmDlg.querySelector('[data-confirm-action="cancel"]') as unknown as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(modal.isOpen(), true);
    await modal.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('ModalStack — #7 verrou anti-retour vers PREV_URL (replaceState externe, pop->push asynchrone, annulation puis Enregistrer)', async () => {
  const PREV_URL = 'https://example.org/prev';
  const APP_URL = 'https://example.org/app';
  const harness = installDomHarness({ url: PREV_URL, asyncHistory: true });
  try {
    const visitedUrls: string[] = [];
    const origBack = harness.window.history.back.bind(harness.window.history);
    const backStackState = () => (harness.window.history as unknown as { _stack: Array<{ url: string }>; _idx: number });
    const currentUrl = (): string => {
      const h = backStackState();
      return h._stack[h._idx]?.url ?? '';
    };
    harness.window.history.pushState(null, '', APP_URL);
    harness.window.addEventListener('popstate', () => { visitedUrls.push(currentUrl()); });
    harness.window.history.back = () => origBack();

    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    // (a) Ouverture éditeur -> replaceState(null, '') externe -> close('programmatic') : JAMAIS de retour vers PREV_URL
    const editorA = createModal({
      id: 'editor-a',
      title: 'Éditeur A',
      isFormModal: true,
      content: harness.document.createElement('div') as unknown as HTMLElement,
      stack,
      doc: harness.document as unknown as Document,
    });
    editorA.open();
    harness.window.history.replaceState(null, '', APP_URL);
    await editorA.close('programmatic');
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(currentUrl(), APP_URL, '(a) Ne doit jamais reculer vers PREV_URL après replaceState(null)');
    assert.equal(visitedUrls.includes(PREV_URL), false);

    // (b) pop(A) suivi d'un push(B) asynchrone pendant history.back() en vol puis close('programmatic') de B
    const modalA = createModal({
      id: 'race-a',
      title: 'Modale A',
      content: harness.document.createElement('div') as unknown as HTMLElement,
      stack,
      doc: harness.document as unknown as Document,
    });
    const modalB = createModal({
      id: 'race-b',
      title: 'Modale B',
      isFormModal: true,
      content: harness.document.createElement('div') as unknown as HTMLElement,
      stack,
      doc: harness.document as unknown as Document,
    });
    modalA.open();
    await modalA.close('programmatic');
    // Force la vidange de deferredSentinelBack (lance history.back() asynchrone) puis ouvre B avant l'arrivée du popstate
    await Promise.resolve();
    modalB.open();
    modalB.setDirty(true);
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(modalB.isOpen(), true);
    assert.equal(harness.document.querySelectorAll('[data-confirm-dialog="true"]').length, 0, 'Zéro popstate parasite');
    assert.deepEqual(harness.window.history.state, { camiOverlayId: 'race-b' });

    await modalB.close('programmatic');
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(currentUrl(), APP_URL, '(b) Retour final exactement sur APP_URL');
    assert.equal(visitedUrls.includes(PREV_URL), false);

    // (c) ConfirmDialog annulé puis Enregistrer (close('programmatic')) sur modale éditée -> reste sur APP_URL
    const editorC = createModal({
      id: 'editor-c',
      title: 'Éditeur C',
      isFormModal: true,
      content: harness.document.createElement('div') as unknown as HTMLElement,
      stack,
      doc: harness.document as unknown as Document,
    });
    editorC.open();
    editorC.setDirty(true);
    const pAttempt = editorC.close('close_button');
    await flushMicrotasks();
    (harness.document.querySelector('[data-confirm-action="cancel"]') as unknown as HTMLElement).click();
    assert.equal(await pAttempt, false);
    assert.equal(editorC.isOpen(), true);
    await editorC.close('programmatic');
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(currentUrl(), APP_URL, '(c) Doit rester exactement sur APP_URL');
    assert.equal(visitedUrls.includes(PREV_URL), false);

    stack.dispose();
  } finally {
    harness.cleanup();
  }
});
