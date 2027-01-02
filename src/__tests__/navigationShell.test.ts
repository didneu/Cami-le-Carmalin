/**
 * @file src/__tests__/navigationShell.test.ts
 * @description Tests unitaires de la Tranche 3.2 (Lot 3.2.9a) :
 *   - `headerOptionM1` : découplage `#btn-header-auth` / `#header-sync-badge` + `Reconnecter Drive`,
 *     badge partage absent en solo / présent en multi-utilisateurs, pastille `Option H1` 4 états
 *     et masquage `unsecured`, sélecteur `5A` liste plate (<= 3) vs catégories pliables `A1`/`B1` (> 3),
 *     retrait écriture en `readOnly`, débordement `…` sans muter `menuPrefs`, `.trash-icon-svg` sans `🗑️`,
 *     cas limite aucun Carnet actif.
 *   - `mainMenuDrawer` : 6 entrées exactes, absence stricte du mot « Santé », lien `<a target="_blank" rel="noopener noreferrer">`,
 *     fermeture Retour Android (`popstate`), bascule Mode Développeur au 5e clic rapide (<= 2 500 ms).
 *   - `firstRunScreen` : conseil installation hors `standalone`, masquage strict en `standalone`,
 *     bouton `[ Installer ]`, iOS hint, lien Guide et absence de double `#brand-logo`.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { HeaderSecurityState } from '../contracts/core.ts';
import type { UserMenuPreferences } from '../contracts/extensibility.ts';
import { MockEvent, installDomHarness } from './helpers/domTestHarness.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import { createHeaderOptionM1, type HeaderCarnetSummary } from '../ui-kit/headerOptionM1.ts';
import {
  formatHeaderLocationTooltip,
  orderToolbarActions,
} from '../ui-kit/headerOptionM1Helpers.ts';
import { createMainMenuDrawer } from '../ui-kit/mainMenuDrawer.ts';
import { createFirstRunScreen, type FirstRunProfileDraft } from '../ui-kit/firstRunScreen.ts';
import type { BriquePlugin } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import { i18n as defaultI18n } from '../i18n/i18n.ts';
import {
  buildHeaderViewSelector,
  buildV1HeaderToolbarActions,
  buildWorkspaceHeaderUpdate,
} from '../renderer/headerToolbarBuilder.ts';
import { createCarnetToolsAndShareBridge } from '../renderer/carnetToolsAndShareBridge.ts';
import type { ShellModalsBridgeController } from '../renderer/shellModalsBridge.ts';
import { createShellSyncAndProfileBridge } from '../renderer/shellSyncAndProfileBridge.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createProgressBus } from '../kernel/progressBus.ts';
import { createQueryBus } from '../kernel/queryAndUiBus.ts';
import { createUserContext } from '../kernel/userContext.ts';

const SAMPLE_CARNETS: HeaderCarnetSummary[] = [
  { id: 'c1', name: 'Maison', iconId: '1B', toneId: '1', categoryId: 'perso', categoryLabel: 'Personnel', visibility: 'private' },
  { id: 'c2', name: 'Courses', iconId: '2B', toneId: '2', categoryId: 'perso', categoryLabel: 'Personnel', visibility: 'shared' },
  { id: 'c3', name: 'Clients', iconId: '3B', toneId: '3', categoryId: 'pro', categoryLabel: 'Professionnel', visibility: 'public' },
  { id: 'c4', name: 'Vrac', iconId: '4B', toneId: '4', categoryId: null, categoryLabel: null, visibility: 'private' },
];

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

test('headerOptionM1 — Découplage auth/sync, Reconnecter Drive, badge partage solo/multi, et pastille H1 4 états', () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    let authClicks = 0;
    let reconnectClicks = 0;
    let syncClicks = 0;
    let lockNowClicks = 0;
    let configSecClicks = 0;

    const header = createHeaderOptionM1({
      activeCarnet: SAMPLE_CARNETS[1],
      carnets: SAMPLE_CARNETS.slice(0, 3),
      multiUserEnabled: false,
      securityState: 'unsecured',
      showUnsecuredBadge: true,
      canLockNow: true,
      authState: { isAuthenticated: true, label: 'Alice' },
      syncStatus: {
        transport: 'google_drive',
        state: 'auth_expired',
        lastSuccessAtMs: null,
        pendingOpsCount: 2,
        needsReconnectDrive: true,
      },
      stack,
      doc: harness.document as unknown as Document,
      onAuthClick: () => { authClicks += 1; },
      onReconnectDrive: () => { reconnectClicks += 1; },
      onSyncBadgeClick: () => { syncClicks += 1; },
      onLockNow: () => { lockNowClicks += 1; },
      onConfigureSecurity: () => { configSecClicks += 1; },
    });
    header.mount(harness.document.body as unknown as HTMLElement);

    // Découplage strict #btn-header-auth / #header-sync-badge + Reconnecter Drive
    const authBtn = harness.document.getElementById('btn-header-auth');
    const syncBadge = harness.document.getElementById('header-sync-badge');
    const reconnectBtn = harness.document.querySelector('[data-action="reconnect-drive"]');
    assert.ok(authBtn);
    assert.ok(syncBadge);
    assert.notEqual(authBtn, syncBadge);
    assert.ok(reconnectBtn, 'Reconnecter Drive doit apparaître quand needsReconnectDrive: true');
    assert.equal(reconnectBtn.textContent?.includes('Reconnecter Drive'), true);
    assert.equal(authBtn.getAttribute('title')?.includes('Google Drive (Alice)'), true);
    assert.equal(syncBadge.getAttribute('title')?.includes('Google Drive (Alice)'), true);
    assert.equal(
      formatHeaderLocationTooltip({ syncStatus: { transport: 'none', state: 'idle', lastSuccessAtMs: null, pendingOpsCount: 0, needsReconnectDrive: false } }, defaultI18n).includes('OPFS'),
      true
    );
    assert.equal(
      formatHeaderLocationTooltip({ syncStatus: { transport: 'local_folder', state: 'idle', lastSuccessAtMs: null, pendingOpsCount: 0, needsReconnectDrive: false } }, defaultI18n).includes('Dossier local'),
      true
    );
    authBtn.click();
    reconnectBtn.click();
    syncBadge.click();
    assert.equal(authClicks, 1);
    assert.equal(reconnectClicks, 1);
    assert.equal(syncClicks, 1);

    // Badge de partage strictement absent en solo
    assert.equal(harness.document.querySelector('.cami-header-visibility-badge'), null);

    // Activation multi-utilisateurs -> badge de partage affiché
    header.update({
      multiUserEnabled: true,
      syncStatus: { transport: 'google_drive', state: 'idle', lastSuccessAtMs: Date.now(), pendingOpsCount: 0, needsReconnectDrive: false },
    });
    assert.equal(harness.document.querySelector('[data-action="reconnect-drive"]'), null);
    const visBadge = harness.document.querySelector('.cami-header-visibility-badge');
    assert.ok(visBadge);
    assert.equal(visBadge.textContent, 'Partagé');

    // Pastille H1 : 4 états + clic mini-panneau + masquage unsecured
    const states: HeaderSecurityState[] = ['unsecured', 'locked_unencrypted', 'carnet_encrypted', 'all_encrypted'];
    for (const st of states) {
      header.update({ securityState: st, showUnsecuredBadge: true });
      const pill = harness.document.querySelector('.cami-security-pill');
      assert.ok(pill, `Pastille H1 attendue pour ${st}`);
      assert.equal(pill.getAttribute('data-security-state'), st);
    }

    // Clic sur pastille -> ouvre mini-panneau H1 avec Verrouiller maintenant & Configurer la sécurité…
    const pillBtn = harness.document.querySelector('.cami-security-pill');
    assert.ok(pillBtn);
    pillBtn.click();
    const secPanel = harness.document.querySelector('[data-security-panel="true"]');
    assert.ok(secPanel);
    const lockBtn = secPanel.querySelector('[data-action="lock-now"]');
    assert.ok(lockBtn);
    lockBtn.click();
    assert.equal(lockNowClicks, 1);

    const pillBtnAgain = harness.document.querySelector('.cami-security-pill');
    assert.ok(pillBtnAgain);
    pillBtnAgain.click();
    const cfgBtn = harness.document.querySelector('[data-action="configure-security"]');
    assert.ok(cfgBtn);
    cfgBtn.click();
    assert.equal(configSecClicks, 1);

    // Masquage propre de unsecured si showUnsecuredBadge: false
    header.update({ securityState: 'unsecured', showUnsecuredBadge: false });
    assert.equal(harness.document.querySelector('.cami-security-pill'), null);

    header.unmount();
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('headerOptionM1 — Sélecteur 5A liste plate (<= 3) vs sections pliables A1/B1 (> 3), readOnly, débordement … et aucun Carnet', () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    const menuPrefs: UserMenuPreferences = {
      preset: 'personnalise',
      pinnedActionIds: ['new_element', 'display_filters'],
      actionOrder: ['new_element', 'display_filters', 'tools', 'toggle_expand_all', 'print', 'trash', 'quick_voice'],
    };
    const prefsSnapshot = JSON.stringify(menuPrefs);

    const header = createHeaderOptionM1({
      activeCarnet: SAMPLE_CARNETS[0],
      carnets: SAMPLE_CARNETS.slice(0, 3),
      securityState: 'carnet_encrypted',
      trashCount: 3,
      menuPrefs,
      buttonLabelMode: 'icon_text',
      maxVisibleToolbarActions: 5,
      isSmallScreen: true,
      toolbarActions: [
        { id: 'new_element', label: 'Nouvel élément', iconId: '1B', requiresWrite: true, essential: true },
        { id: 'display_filters', label: 'Affichage & Filtres', iconId: '2B', essential: true },
        { id: 'tools', label: 'Outils', iconId: '3B', essential: true },
        { id: 'toggle_expand_all', label: 'Tout déplier', iconId: '13B', disabled: true, requiresWrite: false },
        { id: 'print', label: 'Imprimer', iconId: '5B', requiresWrite: false },
        { id: 'trash', label: 'Corbeille', trashIcon: true, requiresWrite: true, essential: true, counter: 3 },
        { id: 'quick_voice', label: 'Dicter', title: 'Saisie vocale rapide', iconId: '26B', className: 'cami-voice-btn', requiresWrite: true, essential: true },
      ],
      stack,
      doc: harness.document as unknown as Document,
    });
    header.mount(harness.document.body as unknown as HTMLElement);

    // 1. Hauteur header CSS exposée + empreinte data-carnet-tone
    assert.ok(harness.document.documentElement.style.getPropertyValue('--cami-header-total-height'));
    const cartouche = harness.document.querySelector('.cami-header-cartouche');
    assert.ok(cartouche);
    assert.equal(cartouche.getAttribute('data-carnet-tone'), '1');

    // 2. Sélecteur 5A <= 3 Carnets -> liste plate
    cartouche.click();
    const flatList = harness.document.querySelector('[data-carnet-list-mode="flat"]');
    assert.ok(flatList, '<= 3 Carnets doit afficher une liste plate');
    assert.equal(harness.document.querySelector('[data-action="open-carnet-settings"]') !== null, true);

    // 3. > 3 Carnets avec catégories -> sections pliables/dépliables + Sans catégorie
    header.update({ carnets: SAMPLE_CARNETS });
    const cartouche2 = harness.document.querySelector('.cami-header-cartouche');
    assert.ok(cartouche2);
    cartouche2.click();
    const catList = harness.document.querySelector('[data-carnet-list-mode="categorized"]');
    assert.ok(catList, '> 3 Carnets avec catégories doit afficher des sections pliables');
    const groups = catList.querySelectorAll('.cami-carnet-category-group');
    assert.equal(groups.length, 3);
    assert.equal(groups[2].getAttribute('data-category-key'), '__uncategorized__');
    const toggleBtn = groups[0].querySelector('.cami-carnet-category-toggle');
    const itemsDiv = groups[0].querySelector('.cami-carnet-category-items');
    assert.ok(toggleBtn);
    assert.ok(itemsDiv);
    assert.equal(toggleBtn.getAttribute('aria-expanded'), 'true');
    toggleBtn.click();
    assert.equal(toggleBtn.getAttribute('aria-expanded'), 'false');
    assert.equal(itemsDiv.hasAttribute('hidden'), true);
    header.closePopovers();

    // 4. Q2/C2-1/Q6 : Ligne 2 strictement icon_only + pinnedActionIds réduit Ligne 2 + quick_voice en extrême droite
    const itemsHost = harness.document.querySelector('.cami-header-toolbar-items')!;
    const directBtns = Array.from(itemsHost.querySelectorAll('button[data-action-id]'));
    assert.deepEqual(
      directBtns.map((b) => b.getAttribute('data-action-id')),
      ['new_element', 'display_filters', 'quick_voice'],
      'pinnedActionIds (2) + micro quick_voice en extrême droite'
    );
    assert.ok(itemsHost.lastElementChild === directBtns[directBtns.length - 1], 'quick_voice doit être à l’extrême droite');
    for (const btn of directBtns) {
      assert.equal(btn.querySelector('.cami-btn-label'), null, 'Ligne 2 strictement icon_only (Q2)');
      assert.ok(btn.getAttribute('title'), 'Chaque bouton Ligne 2 doit porter une infobulle title');
      assert.ok(btn.getAttribute('aria-label'), 'Chaque bouton Ligne 2 doit porter un aria-label');
    }

    // Popover … conserve disabled et compteur (3) sur Corbeille (C2-8) sans jamais muter menuPrefs
    const overflowBtn = harness.document.querySelector('[data-action="toolbar-overflow"]');
    assert.ok(overflowBtn, 'Le bouton … de débordement doit être affiché');
    overflowBtn.click();
    const overflowMenu = harness.document.querySelector('[data-toolbar-overflow-menu="true"]');
    assert.ok(overflowMenu);
    const trashOv = overflowMenu.querySelector('[data-action-id="trash"]');
    assert.ok(trashOv);
    assert.equal(trashOv.getAttribute('data-action-counter'), '3');
    assert.equal(trashOv.textContent?.includes('(3)'), true);
    const expandOv = overflowMenu.querySelector('[data-action-id="toggle_expand_all"]') as HTMLButtonElement | null;
    assert.ok(expandOv);
    assert.equal(expandOv.disabled, true, 'Le popover … doit conserver disabled');
    assert.ok(overflowMenu.querySelector('.trash-icon-svg'), 'La Corbeille doit utiliser .trash-icon-svg');
    assert.equal(harness.document.body.innerHTML.includes('🗑️'), false, 'Zéro emoji corbeille dans le DOM');
    assert.equal(JSON.stringify(menuPrefs), prefsSnapshot, 'menuPrefs ne doit jamais être muté');
    header.closePopovers();

    // 5. Mode Lecture seule -> retrait complet des contrôles d'écriture + quick_voice absent + mention Lecture seule
    //    Arbitrage 1A : + Nouveau Carnet reste piloté uniquement par canCreateCarnet (découplé de activeCarnet.readOnly)
    header.update({
      activeCarnet: { ...SAMPLE_CARNETS[0], readOnly: true },
      canCreateCarnet: true,
      maxVisibleToolbarActions: 10,
    });
    assert.equal(harness.document.querySelector('[data-readonly-badge="true"]')?.textContent, 'Lecture seule');
    assert.equal(harness.document.querySelector('[data-action="carnet-settings"]'), null);
    assert.equal(harness.document.querySelector('[data-action-id="new_element"]'), null);
    assert.equal(harness.document.querySelector('[data-action-id="trash"]'), null);
    assert.equal(harness.document.querySelector('[data-action-id="quick_voice"]'), null, 'Micro 26B absent en Lecture seule');
    harness.document.querySelector('.cami-header-cartouche')?.click();
    assert.ok(
      harness.document.querySelector('[data-action="new-carnet"]'),
      'Arbitrage 1A : + Nouveau Carnet doit rester disponible même si le Carnet actif est en lecture seule'
    );
    header.closePopovers();

    header.update({ activeCarnet: SAMPLE_CARNETS[0], canCreateCarnet: false });
    harness.document.querySelector('.cami-header-cartouche')?.click();
    assert.equal(
      harness.document.querySelector('[data-action="new-carnet"]'),
      null,
      'Arbitrage 1A : canCreateCarnet: false masque + Nouveau Carnet'
    );
    header.closePopovers();

    // 5b. Compteur global d'éléments #header-total-elements (distinct du compteur Carnets du cartouche)
    header.update({
      activeCarnet: SAMPLE_CARNETS[0],
      carnets: SAMPLE_CARNETS,
      totalElementsCount: 14,
      totalElementsTitle: '14 éléments affichés dans ce Carnet',
    });
    const totalBadge = harness.document.querySelector('#header-total-elements');
    assert.ok(totalBadge, '#header-total-elements doit être rendu quand un Carnet est ouvert');
    assert.equal(totalBadge.getAttribute('data-total-elements-count'), '14');
    assert.equal(totalBadge.textContent?.trim(), '14');
    assert.equal(
      harness.document.querySelector('.cami-header-cartouche-count')?.textContent?.trim(),
      `(${SAMPLE_CARNETS.length})`,
      'Le compteur Carnets du cartouche reste distinct du compteur global éléments'
    );

    // 6. Cas limite : aucun Carnet actif -> pas de crash, pas d'engrenage, pas de barre d'outils factice, pas de #header-total-elements
    header.update({ activeCarnet: null, carnets: [], showToolbar: undefined, totalElementsCount: undefined });
    assert.equal(harness.document.querySelector('[data-action="carnet-settings"]'), null);
    assert.equal(harness.document.querySelector('.cami-header-toolbar'), null);
    assert.equal(harness.document.querySelector('#header-total-elements'), null);

    header.unmount();
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('mainMenuDrawer — 6 entrées exactes, zéro Santé, lien Guide sécurisé, Retour 5C et 5 clics rapides Mode Dev', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({
      win: harness.window as unknown as Window,
      doc: harness.document as unknown as Document,
    });

    let nowMs = 1000;
    const devToggles: boolean[] = [];
    const drawer = createMainMenuDrawer({
      appVersion: '2.0.0.0',
      currentDevMode: false,
      stack,
      doc: harness.document as unknown as Document,
      now: () => nowMs,
      onToggleDevMode: (enabled) => devToggles.push(enabled),
    });

    drawer.open();
    assert.equal(drawer.isOpen(), true);
    assert.equal(drawer.element.querySelector('nav[role="navigation"]')?.getAttribute('aria-label'), 'Menu principal');

    // 6 entrées exactes (5 boutons + 1 lien Guide)
    const entries = drawer.element.querySelectorAll('[data-menu-entry]');
    assert.equal(entries.length, 6);
    assert.equal(/sant[ée]/i.test(drawer.element.textContent), false, 'Zéro mot Santé dans le menu');

    // Lien Guide sécurisé sans window.open + support ?theme=
    const guideLink = drawer.element.querySelector('[data-menu-entry="guide-link"]');
    assert.ok(guideLink);
    assert.equal(guideLink.tagName, 'A');
    assert.equal(guideLink.getAttribute('href'), './docs/mode-d-emploi.html');
    assert.equal(guideLink.getAttribute('target'), '_blank');
    assert.equal(guideLink.getAttribute('rel'), 'noopener noreferrer');

    drawer.setTheme('forest');
    assert.equal(guideLink.getAttribute('href'), './docs/mode-d-emploi.html?theme=forest');
    const themedDrawer = createMainMenuDrawer({
      appVersion: '2.0.0.0',
      activeTheme: 'forest',
      stack,
      doc: harness.document as unknown as Document,
    });
    assert.equal(
      themedDrawer.element.querySelector('[data-menu-entry="guide-link"]')?.getAttribute('href'),
      './docs/mode-d-emploi.html?theme=forest'
    );
    themedDrawer.dispose();

    // 4 clics rapides -> rien ; 5e clic rapide (<= 2 500 ms) -> active Mode Dev
    const versionTrigger = drawer.element.querySelector('[data-dev-mode-trigger="true"]') as HTMLElement | null;
    assert.ok(versionTrigger);
    for (let i = 0; i < 4; i += 1) {
      nowMs += 200;
      versionTrigger.click();
    }
    assert.deepEqual(devToggles, [], '4 clics ne doivent pas déclencher Mode Développeur');
    nowMs += 200;
    versionTrigger.click();
    assert.deepEqual(devToggles, [true], 'Le 5e clic rapide doit activer Mode Développeur');
    assert.equal(drawer.getDevMode(), true);

    // 5 clics espacés de > 2 500 ms -> ne déclenchent rien
    nowMs += 5000;
    for (let i = 0; i < 5; i += 1) {
      nowMs += 3000;
      versionTrigger.click();
    }
    assert.deepEqual(devToggles, [true], '5 clics trop espacés ne doivent rien déclencher');

    // Fermeture par Retour Android (popstate)
    harness.window.history.back();
    await flushMicrotasks();
    assert.equal(drawer.isOpen(), false);
    assert.equal(stack.getDepth(), 0);

    drawer.dispose();
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('firstRunScreen — Standalone vs navigateur, Installer, iOS hint, lien Guide et unicité #brand-logo', () => {
  const harness = installDomHarness();
  try {
    let created = 0;
    let imported = 0;
    let promptCalls = 0;

    // 1. Hors standalone, avec prompt d'installation et iOS Safari
    const screen = createFirstRunScreen({
      appVersion: '2.0.0.0',
      isStandalone: false,
      canPromptInstall: true,
      installPromptEvent: { prompt: () => { promptCalls += 1; } },
      isIosSafari: true,
      doc: harness.document as unknown as Document,
      win: harness.window as unknown as Window,
      onCreateFirstCarnet: () => { created += 1; },
      onImportBackup: () => { imported += 1; },
    });
    screen.mount(harness.document.body as unknown as HTMLElement);

    assert.ok(screen.element.querySelector('[data-install-advice="true"]'));
    const installBtn = screen.element.querySelector('[data-first-run-action="install-app"]') as HTMLElement | null;
    assert.ok(installBtn);
    installBtn.click();
    assert.equal(promptCalls, 1);
    assert.ok(screen.element.querySelector('[data-ios-install-hint="true"]'));

    const guide = screen.element.querySelector('[data-first-run-guide="true"]');
    assert.ok(guide);
    assert.equal(guide.getAttribute('href'), './docs/mode-d-emploi.html');
    assert.equal(guide.getAttribute('target'), '_blank');
    assert.equal(guide.getAttribute('rel'), 'noopener noreferrer');

    (screen.element.querySelector('[data-first-run-action="create-carnet"]') as HTMLElement | null)?.click();
    (screen.element.querySelector('[data-first-run-action="restore-sync"]') as HTMLElement | null)?.click();
    assert.equal(created, 1);
    assert.equal(imported, 1);

    // Cohabitation avec headerOptionM1 : exactement 1 seul #brand-logo dans le document
    const header = createHeaderOptionM1({
      activeCarnet: null,
      carnets: [],
      securityState: 'unsecured',
      doc: harness.document as unknown as Document,
    });
    header.mount(harness.document.body as unknown as HTMLElement);
    assert.equal(harness.document.querySelectorAll('#brand-logo').length, 1);
    assert.equal(harness.document.querySelectorAll('.cami-first-run-logo').length, 1);
    header.unmount();
    screen.unmount();

    // 2. Mode standalone -> conseil d'installation strictement absent du DOM
    const standaloneScreen = createFirstRunScreen({
      appVersion: '2.0.0.0',
      isStandalone: true,
      canPromptInstall: true,
      isIosSafari: true,
      doc: harness.document as unknown as Document,
      onCreateFirstCarnet: () => {},
      onImportBackup: () => {},
    });
    standaloneScreen.mount(harness.document.body as unknown as HTMLElement);
    assert.equal(standaloneScreen.element.querySelector('[data-install-advice="true"]'), null);
    assert.equal(standaloneScreen.element.querySelector('[data-first-run-action="install-app"]'), null);
    standaloneScreen.unmount();

    // 3. Garde statique : zéro window.open() dans les 3 nouveaux modules
    const rootDir = process.cwd();
    for (const rel of ['src/ui-kit/headerOptionM1.ts', 'src/ui-kit/mainMenuDrawer.ts', 'src/ui-kit/firstRunScreen.ts']) {
      const code = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      assert.equal(/\bwindow\s*\.\s*open\b/.test(code), false, `${rel} interdit window.open()`);
    }
  } finally {
    harness.cleanup();
  }
});

test('firstRunScreen Option 1 — Profil local rapide facultatif, confidentialité, zéro mot de passe, préservation setInstallPrompt et cycle mount/unmount', () => {
  const harness = installDomHarness();
  try {
    const createdDrafts: Array<FirstRunProfileDraft | undefined> = [];
    const profileChanges: FirstRunProfileDraft[] = [];
    let restoreSyncCalls = 0;
    let importBackupCalls = 0;

    const screen = createFirstRunScreen({
      appVersion: '2.0.0.0',
      isStandalone: false,
      doc: harness.document as unknown as Document,
      win: harness.window as unknown as Window,
      onProfileChange: (d) => profileChanges.push(d),
      onCreateFirstCarnet: (d) => createdDrafts.push(d),
      onRestoreOrSync: () => { restoreSyncCalls += 1; },
      onImportBackup: () => { importBackupCalls += 1; },
    });
    screen.mount(harness.document.body as unknown as HTMLElement);

    // 1. Présence des 2 champs facultatifs, mention confidentialité sous les champs et zéro type="password"
    const profileSection = screen.element.querySelector('section.cami-first-run-profile[data-first-run-profile="true"]');
    assert.ok(profileSection, 'Encart profil local Option 1 attendu');
    const nameInput = profileSection.querySelector('input[name="first_run_display_name"]') as HTMLInputElement | null;
    const emailInput = profileSection.querySelector('input[name="first_run_email"]') as HTMLInputElement | null;
    assert.ok(nameInput, 'Champ Nom affiché attendu');
    assert.ok(emailInput, 'Champ Adresse e-mail attendu');
    assert.equal(nameInput.getAttribute('type'), 'text');
    assert.equal(emailInput.getAttribute('type'), 'email');
    assert.equal(screen.element.querySelectorAll('input[type="password"]').length, 0, 'Zéro champ mot de passe/PIN au 1er lancement');

    const privacyNotice = profileSection.querySelector('p.cami-profile-privacy-notice[data-privacy-notice="profile-local"]');
    assert.ok(privacyNotice, 'Mention discrète de confidentialité attendue');
    const gridEl = profileSection.querySelector('.cami-first-run-profile-grid');
    assert.ok(gridEl);
    assert.ok(gridEl.nextElementSibling === privacyNotice, 'La mention de confidentialité doit suivre directement les deux champs');

    // 2. Clic créer avec champs vides -> accepté sans erreur, passe { displayName: '', email: '' }
    const createBtn = screen.element.querySelector('[data-first-run-action="create-carnet"]') as HTMLElement | null;
    assert.ok(createBtn);
    createBtn.click();
    assert.deepEqual(createdDrafts, [{ displayName: '', email: '' }]);

    // 3. Saisie Marie + marie@exemple.fr, puis setInstallPrompt() -> saisie préservée et transmise
    nameInput.value = 'Marie';
    nameInput.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    emailInput.value = 'marie@exemple.fr';
    emailInput.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    assert.deepEqual(screen.getProfileDraft(), { displayName: 'Marie', email: 'marie@exemple.fr' });
    assert.equal(profileChanges.length >= 2, true);

    screen.setInstallPrompt({ prompt: () => {} });
    assert.ok(screen.element.querySelector('[data-first-run-action="install-app"]'), 'Le bouton Installer doit apparaître');
    assert.deepEqual(screen.getProfileDraft(), { displayName: 'Marie', email: 'marie@exemple.fr' });
    const nameAfterPrompt = screen.element.querySelector('input[name="first_run_display_name"]') as HTMLInputElement | null;
    const emailAfterPrompt = screen.element.querySelector('input[name="first_run_email"]') as HTMLInputElement | null;
    assert.equal(nameAfterPrompt?.value, 'Marie');
    assert.equal(emailAfterPrompt?.value, 'marie@exemple.fr');

    (screen.element.querySelector('[data-first-run-action="create-carnet"]') as HTMLElement | null)?.click();
    assert.deepEqual(createdDrafts[1], { displayName: 'Marie', email: 'marie@exemple.fr' });

    // 4. 3 CTA distincts : import-backup appelle onImportBackup et restore-sync appelle onRestoreOrSync
    const importBtn = screen.element.querySelector('[data-first-run-action="import-backup"]') as HTMLElement | null;
    assert.ok(importBtn, 'Le CTA Importer une sauvegarde (.zip) doit être présent');
    importBtn.click();
    assert.equal(importBackupCalls, 1);
    assert.equal(restoreSyncCalls, 0);

    const restoreBtn = screen.element.querySelector('[data-first-run-action="restore-sync"]') as HTMLElement | null;
    assert.ok(restoreBtn);
    assert.equal(restoreBtn.textContent, "J'ai déjà mes données (Restaurer / Synchroniser)");
    restoreBtn.click();
    assert.equal(restoreSyncCalls, 1);
    assert.equal(importBackupCalls, 1);

    // 5. Cycle complet mount -> saisie -> unmount -> mount propre sans fuite DOM
    screen.unmount();
    assert.equal(harness.document.body.querySelector('.cami-first-run'), null);
    assert.equal(screen.element.childNodes.length, 0);

    screen.mount(harness.document.body as unknown as HTMLElement);
    assert.ok(harness.document.body.querySelector('.cami-first-run'));
    assert.deepEqual(screen.getProfileDraft(), { displayName: 'Marie', email: 'marie@exemple.fr' });
    (screen.element.querySelector('[data-first-run-action="create-carnet"]') as HTMLElement | null)?.click();
    assert.deepEqual(createdDrafts[2], { displayName: 'Marie', email: 'marie@exemple.fr' });

    screen.unmount();
    assert.equal(harness.document.body.childNodes.length, 0);
  } finally {
    harness.cleanup();
  }
});

test('carnetToolsAndShareBridge (4.1c.7) — Popover Outils clavier Échap + retour focus, dedup paresseux + unmount, Partage coffre-fort et préférences Modale 2', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const win = harness.window as unknown as Window;
    const stack = createNavigationOverlayStack({ win, doc });
    const i18nSvc = defaultI18n;

    const anchor = doc.createElement('button');
    anchor.setAttribute('data-action-id', 'tools');
    doc.body.appendChild(anchor);
    let anchorFocusCount = 0;
    const origFocus = anchor.focus.bind(anchor);
    anchor.focus = () => {
      anchorFocusCount += 1;
      origFocus();
    };

    const carnetSpace: CanonicalSpace = {
      id: '01900000-0000-7000-8000-000000000101',
      kind: 'carnet',
      name: 'Carnet Outils',
      templateId: null,
      payload: {
        categoryId: null, iconId: '1B', toneId: '2', timeMode: 'none', defaultViewId: 'liste',
        enabledModules: [], hideCompletedByDefault: false, hideArchivableByDefault: false,
        hideRecurrencesByDefault: false, customFields: [], savedViews: [],
        access: { visibility: 'private', ownerUserId: 'u1', acl: {} },
        trashPolicy: { autoPurgeDays: null, warnMediaThresholdMb: 50, warnItemsThreshold: 200 },
        archivePolicy: { includeArchivesInSearchByDefault: false, autoSuggestAfterDays: null, coldMediaOffloadEnabled: false, requireSealForProbativeRecords: false },
        settings: {},
      },
      fieldHlc: {}, schemaVersion: 1, hlcUpdated: '', deletedAt: null,
    };
    const vaultSpace: CanonicalSpace = {
      ...carnetSpace,
      id: '01900000-0000-7000-8000-000000000102',
      name: 'Coffre Perso',
      payload: { ...carnetSpace.payload, encrypted: true },
    };
    const sampleRec: CanonicalRecord = {
      id: '01900000-0000-7000-8000-000000000201',
      ownerCarnetId: carnetSpace.id,
      parentId: null,
      kind: 'element',
      rankKey: 'n',
      title: 'Facture EDF',
      timeMode: 'none',
      startLocal: null, endLocal: null, startTz: null, endTz: null,
      startUtcMs: null, endUtcMs: null, dueLocal: null, dueUtcMs: null,
      reminders: [],
      statusCode: 'active',
      priorityCode: 'normale',
      facets: { notes: { text: 'À régler avant vendredi' } },
      fieldHlc: {},
      vaultScope: null, encryptedPayload: null,
      schemaVersion: 1, createdBy: 'u1', updatedBy: 'u1',
      createdAtMs: 1000, updatedAtMs: 1000, hlcUpdated: '',
      archivedAtMs: null, archivePackId: null, sealedHash: null,
      recurrenceOriginKey: null, trashedAtMs: null, deletedAt: null,
    };

    let openDeviceModalCalls = 0;
    let dedupLoaderCalls = 0;
    let dedupMountCalls = 0;
    let dedupUnmountCalls = 0;
    let customMapProvider: 'openstreetmap' | 'google' | 'apple' = 'openstreetmap';
    let customHeuristic = true;

    const fakeBridge = {
      openDeviceModal: async () => {
        openDeviceModalCalls += 1;
        return {} as never;
      },
      readDeviceSettings: async () => ({
        density: 'normal',
        buttonLabelMode: 'icon_text',
        showUnsecuredBadge: true,
        zoomPrefs: { globalScale: 1, perView: {} },
        calendarMonthPrefs: { heightMode: 'adaptive_week', maxItemsPerCell: 4 },
        devMode: false,
        mapProvider: customMapProvider,
        interactiveEntitiesHeuristicEnabled: customHeuristic,
      }),
    } as unknown as ShellModalsBridgeController;

    const fakeQueryBus = {
      getSpace: async (id: string) => (id === carnetSpace.id ? carnetSpace : null),
      queryRecords: async () => ({
        page: { items: [sampleRec], totalCount: 1, limit: 80, offset: 0, hasMore: false },
      }),
      queryLinks: async () => [],
    } as never;

    let lastDedupContainer: HTMLElement | null = null;
    const toolsBridge = createCarnetToolsAndShareBridge({
      doc,
      win,
      commandBus: {} as never,
      queryBus: fakeQueryBus,
      uiActionBus: {} as never,
      progressBus: {} as never,
      userContext: { canWriteCarnet: () => true } as never,
      entitlementGate: { isCarnetReadOnlyByEntitlement: () => false } as never,
      stack,
      i18nSvc,
      getBridge: () => fakeBridge,
      getBriqueLoader: (briqueId) => {
        if (briqueId !== 'deduplication') return undefined;
        return async () => {
          dedupLoaderCalls += 1;
          const plugin: BriquePlugin<HTMLElement> = {
            id: 'deduplication',
            labelKey: 'dedup.panel_title',
            descriptionKey: 'dedup.panel_subtitle',
            iconId: '1B',
            mount(ctx) {
              dedupMountCalls += 1;
              lastDedupContainer = ctx.container;
              const marker = doc.createElement('div');
              marker.setAttribute('data-fake-dedup-mounted', 'true');
              ctx.container.appendChild(marker);
            },
            unmount() {
              dedupUnmountCalls += 1;
              lastDedupContainer?.replaceChildren();
            },
            detecterUsageDansDonnees: () => null,
            preparerDestinationAvantTransfert: () => ({ nextSpacePatch: {}, addedReferenceCount: 0 }),
            purgeZeroTrace: async () => {},
          };
          return plugin;
        };
      },
      shareNavigator: null,
    });

    // 1. Ouverture popover Outils -> fermeture clavier Échap -> retour focus sur le déclencheur
    toolsBridge.openToolsMenu(anchor, { carnetId: carnetSpace.id });
    assert.ok(doc.querySelector('[data-tools-popover="true"]'));
    assert.ok(doc.querySelector('[data-tools-action="check-duplicates"]'));
    assert.ok(doc.querySelector('[data-tools-action="device-settings"]'));
    doc.dispatchEvent(new MockEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }) as unknown as Event);
    assert.equal(doc.querySelector('[data-tools-popover="true"]'), null, 'Échap doit fermer le popover Outils');
    assert.ok(anchorFocusCount >= 1, 'Le focus doit revenir sur le déclencheur Outils');

    // 2. Clic "Réglages de cet appareil" ferme le popover et ouvre Modale 2
    toolsBridge.openToolsMenu(anchor, { carnetId: carnetSpace.id });
    (doc.querySelector('[data-tools-action="device-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(doc.querySelector('[data-tools-popover="true"]'), null);
    assert.equal(openDeviceModalCalls, 1);

    // 3. Clic "Vérifier les doublons" charge paresseusement 'deduplication', monte la modale et appelle unmount() à la fermeture
    toolsBridge.openToolsMenu(anchor, { carnetId: carnetSpace.id });
    (doc.querySelector('[data-tools-action="check-duplicates"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(dedupLoaderCalls, 1);
    assert.equal(dedupMountCalls, 1);
    assert.ok(doc.querySelector('[data-fake-dedup-mounted="true"]'));
    (doc.querySelector('[data-action="close-dedup-modal"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(dedupUnmountCalls, 1, 'unmount() doit être appelé exactement 1 fois à la fermeture');
    assert.equal(doc.querySelector('[data-dedup-modal-host="true"]'), null);

    // 4. Partage standard vs espace coffre-fort (avertissement bloquant tant que non confirmé)
    const sharePanel = await toolsBridge.openShareForRecords([sampleRec], carnetSpace);
    assert.ok(sharePanel);
    assert.ok((doc.querySelector('[data-share-preview="true"]')?.textContent ?? '').includes('Facture EDF'));
    assert.equal(doc.querySelector('[data-share-vault-warning="true"]'), null);
    await sharePanel.close('programmatic');

    const vaultPanel = await toolsBridge.openShareForRecords([sampleRec], vaultSpace);
    assert.ok(vaultPanel);
    assert.ok(doc.querySelector('[data-share-vault-warning="true"]'), 'Un Carnet coffre-fort doit afficher l avertissement bloquant');
    await vaultPanel.close('programmatic');

    // 5. Lecture des préférences entités/cartes Modale 2
    assert.deepEqual(await toolsBridge.readEntityDevicePreferences(), {
      mapProvider: 'openstreetmap',
      interactiveEntitiesHeuristicEnabled: true,
    });
    customMapProvider = 'apple';
    customHeuristic = false;
    assert.deepEqual(await toolsBridge.readEntityDevicePreferences(), {
      mapProvider: 'apple',
      interactiveEntitiesHeuristicEnabled: false,
    });

    // 6. Nettoyage dispose() sans fuite DOM
    toolsBridge.openToolsMenu(anchor, { carnetId: carnetSpace.id });
    toolsBridge.dispose();
    assert.equal(doc.querySelector('[data-tools-popover="true"]'), null);
    assert.equal(stack.getTop(), null);
  } finally {
    harness.cleanup();
  }
});

test('Lot 4.1d.8 — shellSyncAndProfileBridge : état découplé Auth vs Synchro, choix First-Run et dispose()', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document;
    const stack = createNavigationOverlayStack();
    const kv = new Map<string, unknown>();
    const progressBus = createProgressBus();
    const userContext = createUserContext();
    const entitlementGate = createEntitlementGate();
    const noopPort = {
      getRecord: async () => ({ record: null }),
      getSpace: async () => ({ space: null }),
      listSpaces: async () => ({ spaces: [] }),
      upsertSpace: async (s: CanonicalSpace) => ({ spaceId: s.id, hlc: '1' }),
      upsertRecord: async (r: CanonicalRecord) => ({ recordId: r.id, hlc: '1' }),
      queryRecords: async () => ({ page: { items: [], totalCount: 0, hasMore: false, nextOffset: null } }),
      queryLinks: async () => ({ links: [], incomingCount: 0 }),
      upsertLink: async () => ({ linkId: 'l1', hlc: '1' }),
      deleteTombstone: async () => ({ entityId: 'e1' }),
      deleteCarnetZeroTrace: async () => ({ carnetId: 'c1', deletedRecordsCount: 0, deletedLinksCount: 0 }),
    };
    const commandBus = createCommandBus({ dataPort: noopPort as never, userContext, entitlementGate });
    const queryBus = createQueryBus({ dataPort: noopPort as never });
    let openGlobalCalls = 0;
    let openBackupCalls = 0;
    let authDisposeCalls = 0;
    let state = {
      connected: false,
      accountEmail: null as string | null,
      needsReconnectDrive: false,
      state: 'idle' as const,
      lastSuccessAtMs: null as number | null,
    };
    const subs = new Set<() => void>();
    const syncBridge = createShellSyncAndProfileBridge({
      dataPort: {
        getDeviceKv: async (k) => kv.get(k) as never,
        setDeviceKv: async (k, v) => { kv.set(k, v); },
      },
      commandBus,
      queryBus,
      progressBus,
      gdriveAuthSession: {
        getSnapshot: () => ({ ...state }),
        subscribe: (fn) => {
          subs.add(fn);
          return () => { subs.delete(fn); };
        },
        getValidAccessToken: async () => null,
        notifyHttpAuthFailure: async () => ({
          transport: 'google_drive',
          state: 'auth_expired',
          lastSuccessAtMs: null,
          pendingOpsCount: 0,
          needsReconnectDrive: true,
        }),
        dispose: () => { authDisposeCalls += 1; },
      },
      initialTransport: 'none',
      onOpenGlobalModal: () => { openGlobalCalls += 1; },
      onOpenBackupModal: () => { openBackupCalls += 1; },
      doc: doc as unknown as Document,
      stack,
      i18n: defaultI18n,
    });
    await syncBridge.hydrate();
    assert.equal(syncBridge.toHeaderProps().authState.isAuthenticated, false);
    assert.equal(syncBridge.toHeaderProps().syncStatus.transport, 'none');

    // Clic Auth ouvre Modale 1 sans lancer de synchro
    syncBridge.handleHeaderAuthClick();
    await flushMicrotasks();
    assert.equal(openGlobalCalls, 1);

    // Changement d'état Auth découplé vers needsReconnectDrive
    state = { ...state, needsReconnectDrive: true };
    for (const fn of subs) fn();
    assert.equal(syncBridge.toHeaderProps().syncStatus.needsReconnectDrive, true);

    // Modale First-Run expose .zip, Dossier local / SAF et Google Drive
    const modal = await syncBridge.openFirstRunRestoreOrSyncModal();
    assert.ok(modal);
    assert.ok(doc.querySelector('[data-first-run-choice="zip"]'));
    assert.ok(doc.querySelector('[data-first-run-choice="local-sync"]'));
    assert.ok(doc.querySelector('[data-first-run-choice="drive-sync"]'));
    (doc.querySelector('[data-first-run-choice="zip"]') as unknown as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(openBackupCalls, 1);
    assert.equal(modal.isOpen(), false);

    // dispose() propre
    syncBridge.dispose();
    assert.equal(authDisposeCalls, 1);
    assert.equal(subs.size, 0);
    progressBus.dispose();
  } finally {
    harness.cleanup();
  }
});

test('headerOptionM1 (Prompt 4 & Prompt 10) — zéro chevron, clic #brand-logo, variantes 11B/13B, preset epure, zéro (Bientôt)/vault_lock/9B hors brique', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    const builtLocked = buildV1HeaderToolbarActions({
      i18nSvc: defaultI18n,
      trashCount: 0,
      includeTrashed: false,
      readOnly: false,
      showCompleted: false,
      showRecurrences: false,
      recurrencesEnabled: true,
      allSelected: false,
      dndNestingEnabled: false,
      allExpanded: false,
      hasExpandableParents: false,
      canLockNow: false,
      vaultActive: false,
      onOpenTrash: () => {},
    });
    const iconById = new Map(builtLocked.map((a) => [a.id, a.iconId]));
    assert.equal(iconById.get('new_element'), '25B');
    assert.equal(iconById.get('display_filters'), '17B');
    assert.equal(iconById.get('tools'), '57B');
    assert.equal(iconById.get('show_completed'), '8B');
    assert.equal(iconById.get('show_recurrences'), '9B');
    assert.equal(iconById.get('select_all'), '10B');
    assert.equal(iconById.get('dnd_nesting'), '11B');
    assert.equal(iconById.get('toggle_expand_all'), '13B');
    assert.equal(iconById.get('print'), '29B');
    assert.equal(iconById.get('quick_voice'), '26B');
    assert.equal(iconById.has('vault_lock'), false, 'vault_lock absent tant que le coffre est inactif');
    const nestingLocked = builtLocked.find((a) => a.id === 'dnd_nesting');
    assert.equal(nestingLocked?.className, 'is-nesting-locked');
    assert.equal(nestingLocked?.title, defaultI18n.t('nav.dnd_nesting_off'));

    // Sans brique récurrences ni coffre actif, + mode Corbeille (micro absent) + variantes débloquées/repli
    const builtNoRec = buildV1HeaderToolbarActions({
      i18nSvc: defaultI18n,
      trashCount: 2,
      includeTrashed: true,
      readOnly: false,
      showCompleted: true,
      showRecurrences: false,
      recurrencesEnabled: false,
      allSelected: false,
      dndNestingEnabled: true,
      allExpanded: true,
      hasExpandableParents: true,
      canLockNow: false,
      vaultActive: false,
      onOpenTrash: () => {},
    });
    const noRecMap = new Map(builtNoRec.map((a) => [a.id, a]));
    assert.equal(noRecMap.has('show_recurrences'), false, 'show_recurrences absent si recurrencesEnabled: false (C1-15)');
    assert.equal(noRecMap.has('quick_voice'), false, 'quick_voice absent en mode Corbeille (Q6)');
    assert.equal(noRecMap.get('dnd_nesting')?.iconId, '11B_unlocked');
    assert.equal(noRecMap.get('toggle_expand_all')?.iconId, '13B_collapse');

    // Mode Lecture seule : select_all conservé (C2-7) et allSelected ignore occurrences virtuelles
    const wsReadOnly = buildWorkspaceHeaderUpdate({
      i18nSvc: defaultI18n,
      activeSummary: SAMPLE_CARNETS[0],
      summaries: SAMPLE_CARNETS.slice(0, 2),
      canCreateCarnet: false,
      multiUserEnabled: false,
      trashCount: 0,
      includeTrashed: false,
      readOnly: true,
      items: [
        { id: 'rec-real', title: 'Réel' } as CanonicalRecord,
        { id: 'rec-virt', title: 'Virtuel' } as CanonicalRecord,
      ],
      projectedOccurrences: {
        'rec-virt': {
          displayId: 'rec-virt',
          seriesRecordId: 'rec-real',
          occurrenceKey: '2026-06-01#0' as never,
          isVirtualOccurrence: true,
        },
      },
      selectedCount: 1,
      showCompleted: false,
      showRecurrences: false,
      recurrencesEnabled: false,
      dndNestingEnabled: false,
      expandedWbsIds: new Set(),
      activeViewId: 'list',
      onOpenTrash: () => {},
      onSelectView: () => {},
    });
    const roSelectAll = wsReadOnly.toolbarActions?.find((a) => a.id === 'select_all');
    assert.ok(roSelectAll, 'select_all autorisé en Lecture seule (C2-7)');
    assert.equal(roSelectAll.pressed, true, 'allSelected ignore les occurrences virtuelles (C2-7)');
    assert.equal(wsReadOnly.toolbarActions?.some((a) => a.id === 'quick_voice'), false);

    // Sélecteur de vues : zéro option (Bientôt) / disabled (C2-3)
    const viewSel = buildHeaderViewSelector(defaultI18n, 'list', () => {});
    assert.equal(viewSel.options.some((o) => o.disabled || o.label.includes('Bientôt')), false);

    // orderToolbarActions : preset epure réduit aux essentiels + quick_voice toujours à la fin (C2-1, Q6)
    const orderedEpure = orderToolbarActions(builtLocked, {
      preset: 'epure',
      pinnedActionIds: [],
      actionOrder: [],
    });
    assert.equal(orderedEpure.visible.length < builtLocked.length, true, 'preset: epure réduit les boutons visibles');
    assert.ok(orderedEpure.overflow.length > 0);
    assert.equal(orderedEpure.visible[orderedEpure.visible.length - 1].id, 'quick_voice');

    const customOrder = ['trash', 'dnd_nesting', 'print', 'new_element'];
    const orderedCustom = orderToolbarActions(builtLocked, {
      preset: 'personnalise',
      pinnedActionIds: customOrder,
      actionOrder: customOrder,
    });
    assert.deepEqual(
      orderedCustom.visible.map((a) => a.id),
      [...customOrder, 'quick_voice']
    );

    const toggled: boolean[] = [];
    const header = createHeaderOptionM1({
      activeCarnet: SAMPLE_CARNETS[0],
      carnets: SAMPLE_CARNETS.slice(0, 2),
      securityState: 'unsecured',
      toolbarActions: builtLocked,
      viewSelector: viewSel,
      stack,
      doc,
      onToggleToolbar: (c) => toggled.push(c),
    });
    header.mount(doc.body);

    assert.equal(doc.querySelector('.cami-toolbar-toggle'), null, 'Zéro chevron ▴/▾ dans le DOM');
    assert.notEqual(doc.querySelector('.cami-header-toolbar'), null);
    assert.equal(header.element.getAttribute('data-toolbar-collapsed'), 'false');
    assert.equal(doc.querySelectorAll('.cami-header-view-select option[disabled]').length, 0);

    const brandBtn = doc.querySelector('.cami-header-brand-btn[data-action="toggle-toolbar"]') as HTMLElement;
    assert.ok(brandBtn);
    assert.ok(brandBtn.querySelector('#brand-logo'), '#brand-logo reste à l’intérieur du bouton');
    assert.equal(brandBtn.getAttribute('aria-expanded'), 'true');

    brandBtn.click();
    assert.deepEqual(toggled, [true]);
    assert.equal(doc.querySelector('.cami-header-toolbar'), null, 'Ligne 2 démontée totalement du DOM');
    assert.equal(header.element.getAttribute('data-toolbar-collapsed'), 'true');
    assert.equal(doc.documentElement.style.getPropertyValue('--cami-header-total-height'), '56px');

    const brandBtn2 = doc.querySelector('.cami-header-brand-btn[data-action="toggle-toolbar"]') as HTMLElement;
    assert.equal(brandBtn2.getAttribute('aria-expanded'), 'false');
    brandBtn2.click();
    assert.deepEqual(toggled, [true, false]);
    assert.notEqual(doc.querySelector('.cami-header-toolbar'), null, 'Ligne 2 réapparaît au second clic');
    assert.equal(header.element.getAttribute('data-toolbar-collapsed'), 'false');

    header.unmount();
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});



