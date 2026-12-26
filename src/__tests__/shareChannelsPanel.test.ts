/**
 * @file src/__tests__/shareChannelsPanel.test.ts
 * @description Tests unitaires de `ShareChannelsPanel` (`src/ui-kit/shareChannelsPanel.ts`) :
 *   - zéro import `src/compute/` (adaptateur injecté) ;
 *   - `Titres + Dates` cochés par défaut et aperçu dynamique ;
 *   - blocage `isVaultScoped` avant canal externe + déblocage explicite ;
 *   - blocage pédagogique `4B` (`.cami-callout-explain`) si `> 1 500` car. ;
 *   - liens `<a target="_blank" rel="noopener noreferrer">` (zéro `window.open`), `[ Copier ]`, `navigator.share` ;
 *   - `ModalStack` + cycle focus clavier + cycle ouvrir / fermer / rouvrir.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  createShareChannelAdapter,
  type ShareNavigatorLike,
} from '../compute/shareChannels.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  createShareChannelsPanel,
  type SharePreviewItem,
} from '../ui-kit/shareChannelsPanel.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function dispatchKey(
  doc: { dispatchEvent(ev: MockEvent): boolean },
  key: string,
  mods: Record<string, boolean> = {}
): MockEvent {
  const ev = new MockEvent('keydown', { key, bubbles: true, cancelable: true, ...mods });
  doc.dispatchEvent(ev);
  return ev;
}

function isDescendant(root: unknown, node: unknown): boolean {
  let cur = node as { parentElement?: unknown } | null;
  while (cur) {
    if (cur === root) return true;
    cur = (cur.parentElement as { parentElement?: unknown } | null) ?? null;
  }
  return false;
}

const SAMPLE_ITEMS: readonly SharePreviewItem[] = [
  {
    title: 'Rendez-vous architecte',
    startLocal: '2026-05-12T14:30',
    description: 'Plans façade sud',
    notes: 'Code portail 4820',
  },
];

test('ShareChannelsPanel — zéro import compute, Titres+Dates défaut, liens safe, Copy & Web Share', async () => {
  const srcPath = path.join(process.cwd(), 'src/ui-kit/shareChannelsPanel.ts');
  const rawSrc = fs.readFileSync(srcPath, 'utf8');
  assert.equal(/\bcompute\b/.test(rawSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), false);
  assert.equal(/\bwindow\s*\.\s*open\b/.test(rawSrc), false);

  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const win = harness.window as unknown as Window;
    const stack = createNavigationOverlayStack({ win, doc });

    const navWithShare: ShareNavigatorLike = {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)',
      share: async () => undefined,
      canShare: () => true,
    };
    const adapter = createShareChannelAdapter(navWithShare);

    let copiedText = '';
    let nativeText = '';
    let windowOpenCalled = false;
    (harness.window as unknown as { open?: () => void }).open = () => {
      windowOpenCalled = true;
    };

    const panel = createShareChannelsPanel({
      adapter,
      isVaultScoped: false,
      title: 'Partager Carnet',
      items: SAMPLE_ITEMS,
      onCopy: (txt) => {
        copiedText = txt;
      },
      onNativeShare: (payload) => {
        nativeText = payload.text;
      },
      doc,
      stack,
    });

    panel.open();
    assert.equal(panel.isOpen(), true);

    // Options par défaut : Titres + Dates cochés, Descriptions + Notes décochés
    const chkTitles = panel.element.querySelector('[data-share-option="titles"]') as HTMLInputElement;
    const chkDates = panel.element.querySelector('[data-share-option="dates"]') as HTMLInputElement;
    const chkDesc = panel.element.querySelector('[data-share-option="descriptions"]') as HTMLInputElement;
    const chkNotes = panel.element.querySelector('[data-share-option="notes"]') as HTMLInputElement;
    assert.equal(chkTitles.checked, true);
    assert.equal(chkDates.checked, true);
    assert.equal(chkDesc.checked, false);
    assert.equal(chkNotes.checked, false);

    const preview = panel.element.querySelector('[data-share-preview="true"]') as HTMLElement;
    assert.equal(preview.textContent?.includes('Rendez-vous architecte'), true);
    assert.equal(preview.textContent?.includes('12/05/2026 14:30'), true);
    assert.equal(preview.textContent?.includes('Plans façade sud'), false);
    assert.equal(preview.textContent?.includes('Code portail 4820'), false);

    // Cocher Descriptions met à jour l'aperçu et les liens URI
    chkDesc.checked = true;
    chkDesc.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(preview.textContent?.includes('Plans façade sud'), true);

    // Liens externes sécurisés <a target="_blank" rel="noopener noreferrer"> sans window.open
    const waLink = panel.element.querySelector('a[data-share-channel="whatsapp"]') as HTMLAnchorElement;
    assert.ok(waLink);
    assert.equal(waLink.getAttribute('target'), '_blank');
    assert.equal(waLink.getAttribute('rel'), 'noopener noreferrer');
    assert.equal(waLink.getAttribute('href')?.startsWith('https://wa.me/?text='), true);
    waLink.click();
    assert.equal(windowOpenCalled, false);

    const smsLink = panel.element.querySelector('a[data-share-channel="sms"]') as HTMLAnchorElement;
    assert.ok(smsLink.getAttribute('href')?.startsWith('sms:&body='), 'Adapté iOS (&body=)');

    // [ Copier ] & navigator.share disponible
    (panel.element.querySelector('button[data-share-channel="copy"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(copiedText.includes('Plans façade sud'), true);
    const feedback = panel.element.querySelector('[data-share-feedback="true"]') as HTMLElement;
    assert.equal(feedback.hasAttribute('hidden'), false);

    const nativeBtn = panel.element.querySelector('button[data-share-channel="native"]') as HTMLElement;
    assert.ok(nativeBtn, 'Bouton partage système visible quand navigator.share est disponible');
    nativeBtn.click();
    await flushMicrotasks();
    assert.equal(nativeText.includes('Plans façade sud'), true);

    // Cycle sans navigator.share -> bouton native absent
    await panel.close('programmatic');
    const noNativeAdapter = createShareChannelAdapter({ userAgent: 'Desktop' });
    const panelDesktop = createShareChannelsPanel({
      adapter: noNativeAdapter,
      isVaultScoped: false,
      text: 'Note simple',
      doc,
      stack,
    });
    panelDesktop.open();
    assert.equal(panelDesktop.element.querySelector('[data-share-channel="native"]'), null);
    await panelDesktop.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('ShareChannelsPanel — garde Fail-Closed isVaultScoped et déblocage explicite', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    const adapter = createShareChannelAdapter({
      userAgent: 'Mozilla/5.0 (Linux; Android 14)',
      share: async () => undefined,
    });

    let copiedCount = 0;
    const panel = createShareChannelsPanel({
      adapter,
      isVaultScoped: true,
      text: 'Donnée secrète du coffre-fort',
      onCopy: () => {
        copiedCount += 1;
      },
      doc,
      stack,
    });

    panel.open();

    // Avertissement coffre-fort affiché et aucun lien <a href> actif
    const vaultWarning = panel.element.querySelector('[data-share-vault-warning="true"]');
    assert.ok(vaultWarning);
    assert.equal(panel.element.querySelectorAll('a[data-share-channel]').length, 0);

    const copyBtnBlocked = panel.element.querySelector('button[data-share-channel="copy"]') as HTMLButtonElement;
    assert.equal(copyBtnBlocked.disabled, true);
    copyBtnBlocked.click();
    await flushMicrotasks();
    assert.equal(copiedCount, 0);

    // Confirmation explicite -> débloque Copier et canaux externes
    const confirmBox = panel.element.querySelector('[data-share-vault-confirm="true"]') as HTMLInputElement;
    confirmBox.checked = true;
    confirmBox.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    const copyBtnOpen = panel.element.querySelector('button[data-share-channel="copy"]') as HTMLButtonElement;
    assert.equal(copyBtnOpen.disabled, false);
    assert.ok(panel.element.querySelector('a[data-share-channel="email"]'));
    copyBtnOpen.click();
    await flushMicrotasks();
    assert.equal(copiedCount, 1);

    await panel.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('ShareChannelsPanel — blocage pédagogique 4B > 1 500 car., ModalStack, cycle focus et ouvrir/fermer/rouvrir', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    const adapter = createShareChannelAdapter({ userAgent: 'Desktop' });

    const triggerBtn = doc.createElement('button') as HTMLButtonElement;
    triggerBtn.textContent = 'Partager';
    doc.body.appendChild(triggerBtn);
    triggerBtn.focus();
    assert.ok(doc.activeElement === triggerBtn);

    const longText = 'A'.repeat(1_520);
    let copiedText = '';
    const panel = createShareChannelsPanel({
      adapter,
      isVaultScoped: false,
      text: longText,
      onCopy: (txt) => {
        copiedText = txt;
      },
      doc,
      stack,
    });

    // 1. Ouverture + 4B callout + liens externes bloqués mais Copier actif sans troncature
    panel.open();
    const limitCallout = panel.element.querySelector('[data-share-limit-callout="true"]') as HTMLElement;
    assert.ok(limitCallout);
    assert.equal(limitCallout.classList.contains('cami-callout-explain'), true);
    assert.equal(limitCallout.hasAttribute('hidden'), false);
    assert.equal(limitCallout.textContent?.includes('1500'), true);
    assert.equal(panel.element.querySelectorAll('a[data-share-channel]').length, 0);

    const copyBtn = panel.element.querySelector('button[data-share-channel="copy"]') as HTMLButtonElement;
    assert.equal(copyBtn.disabled, false);
    copyBtn.click();
    await flushMicrotasks();
    assert.equal(copiedText.length, 1_520, 'Copier conserve les 1 520 caractères sans troncature');

    // 2. Cycle focus Tab / Shift+Tab et fermeture Escape -> retour focus au déclencheur
    const firstFocus = doc.activeElement as HTMLElement;
    assert.ok(firstFocus);
    assert.equal(isDescendant(panel.element, firstFocus), true);
    dispatchKey(harness.document, 'Tab');
    assert.ok(doc.activeElement !== firstFocus);
    dispatchKey(harness.document, 'Tab', { shiftKey: true });
    assert.ok(doc.activeElement === firstFocus);

    dispatchKey(harness.document, 'Escape');
    await flushMicrotasks();
    assert.equal(panel.isOpen(), false);
    assert.ok(doc.activeElement === triggerBtn, 'Escape doit restaurer le focus sur le déclencheur');
    assert.equal(doc.querySelectorAll('.cami-share-panel').length, 0);

    // 3. Réouverture propre (zéro doublon DOM, listeners fonctionnels)
    panel.open();
    assert.equal(panel.isOpen(), true);
    assert.equal(doc.querySelectorAll('.cami-share-panel').length, 1);
    assert.equal(doc.querySelectorAll('[data-share-limit-callout="true"]').length, 1);
    copiedText = '';
    (panel.element.querySelector('button[data-share-channel="copy"]') as HTMLButtonElement).click();
    await flushMicrotasks();
    assert.equal(copiedText.length, 1_520);

    await panel.close('programmatic');
    assert.equal(doc.querySelectorAll('.cami-share-panel').length, 0);
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});
