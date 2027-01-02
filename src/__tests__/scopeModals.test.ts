/**
 * @file src/__tests__/scopeModals.test.ts
 * @description Tests unitaires de la Tranche 3.2 (Lot 3.2.9b) :
 *   - `zoomPanelAndPinch` : pas `5 %`, saisie directe clampée (`50–200 %` / `75–150 %`),
 *     `[ Réinitialiser 100 % ]`, `Ctrl+0`/`Cmd+0`, pincement tactile 2 doigts (`dataScalePct` uniquement).
 *   - Modale 1 (`openGlobalSettingsModal`) : portée globale, pré-remplissage `.ics`, aperçu immédiat 4 thèmes,
 *     réordonnancement `↑`/`↓` des menus, garde-fou `dirty` + `Ctrl+S`, zéro contrôle factice.
 *   - Modale 2 (`openDeviceSettingsModal`) : portée appareil, densité immédiate, libellés boutons,
 *     `showUnsecuredBadge`, Mode Développeur révélant simulateur d'étages uniquement si actif,
 *     diagnostic anonymisé sans jamais le mot « Santé ».
 *   - Modale 3 (`openCarnetSettingsModal`) : 5 onglets, indépendance `hideCompletedByDefault` /
 *     `hideArchivableByDefault`, 8 Statuts, 10 briques `alwaysActive` masquées hors Mode Dev /
 *     visibles lecture seule en Mode Dev, suppression Carnet double confirmation, blocage `readOnly`.
 *   - Modale 4 (`openSharedCatalogsModal`) : portée partagée, 2 Annuaires + listes partagées,
 *     absence stricte de *Ressources partagées* dans le DOM.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { UserProfile } from '../contracts/extensibility.ts';
import type { DeviceProfileEntry, DeviceZoomPrefs, LocalDeviceSettings } from '../contracts/store.ts';
import type { AnonymizedDiagnosticReport } from '../contracts/workers.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  attachDataPinchZoom,
  attachZoomKeyboardShortcut,
  createZoomControlPanel,
} from '../ui-kit/zoomPanelAndPinch.ts';
import {
  createDeviceProfilesSection,
  DEVICE_PROFILE_NAME_MAX_LEN,
  openDeviceProfileRecoveryModal,
} from '../ui-kit/modalDeviceProfilesSection.ts';
import {
  openDeviceSettingsModal,
  openGlobalSettingsModal,
  type GlobalAppPreferences,
} from '../ui-kit/modalsGlobalAndDevice.ts';
import { ALL_FIELD_TYPES } from '../ui-kit/fieldRegistry.ts';
import {
  MANDATORY_CORE_BRIQUES,
  openCarnetSettingsModal,
  openSharedCatalogsModal,
  type CarnetSettingsData,
} from '../ui-kit/modalsCarnetAndShared.ts';

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function dispatchKey(doc: { dispatchEvent(ev: MockEvent): boolean }, key: string, mods: Record<string, boolean> = {}): MockEvent {
  const ev = new MockEvent('keydown', { key, bubbles: true, cancelable: true, ...mods });
  doc.dispatchEvent(ev);
  return ev;
}

function sampleProfile(): UserProfile {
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
      preset: 'epure',
      pinnedActionIds: ['menu_main', 'carnet_selector', 'new_element', 'display_filters', 'tools'],
      actionOrder: ['menu_main', 'carnet_selector', 'new_element', 'display_filters', 'tools', 'quick_zoom', 'print', 'trash'],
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

function sampleDeviceSettings(devMode = false): LocalDeviceSettings {
  return {
    deviceId: '01950000-0000-7000-8000-000000000099',
    activeUserId: null,
    density: 'normal',
    zoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true },
    buttonLabelMode: 'icon_text',
    showUnsecuredBadge: true,
    calendarMonthPrefs: { heightMode: 'adaptive_week', maxItemsPerCell: 4 },
    devMode,
    devTierSim: null,
    trashSnoozeUntilMs: null,
    sensorConsents: {},
  };
}

function sampleDiagReport(): AnonymizedDiagnosticReport {
  return {
    appVersion: '2.0.0.0',
    dbSchemaVersion: 2,
    platformOs: 'Linux',
    browserEngine: 'Chromium',
    storageMode: 'opfs-sahpool',
    storagePersisted: true,
    quotaUsageBytes: { sqliteBytes: 262144, mediaBytes: 1048576, trashAndOrphanBytes: 0, browserQuotaBytes: 100000000 },
    quickCheckStatus: 'ok',
    swState: 'active',
    syncTransportType: 'none',
    counts: { carnets: 2, records: 14, links: 3, mediaBlobs: 1 },
    recentErrors: [{ atMs: 1700000000000, code: 'SYNC_OFFLINE', source: 'data_worker' }],
  };
}

function sampleCarnet(readOnly = false): CarnetSettingsData {
  return {
    id: '01950000-0000-7000-8000-000000000010', name: 'Maison & Travaux', categoryId: 'perso',
    iconId: '1B', toneId: '3', defaultViewId: 'liste', primaryDateField: 'start',
    hideCompletedByDefault: false, hideArchivableByDefault: true, hideRecurrencesByDefault: false,
    defaultPriority: 'normale', defaultStatus: 'active', defaultDurationMinutes: 30,
    maxMediaPerElement: 10, maxMediaFileSizeMb: 10,
    dayStartHour: '08:00', dayEndHour: '20:00', slotStepMinutes: 30,
    printPaperFormat: 'A4', printOrientation: 'portrait', printMarginsMm: 12,
    defaultSpreadsheetFormat: 'xlsx', currencySymbol: '€', currencyPosition: 'after',
    enabledModuleIds: ['etats'], readOnly,
  };
}

test('zoomPanelAndPinch — Pas 5 %, saisie clampée, Réinitialiser 100 %, Ctrl+0 et pincement 2 doigts P1', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    let latest: DeviceZoomPrefs = { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true };
    const panel = createZoomControlPanel({
      initialPrefs: latest,
      doc,
      onChange: (next) => { latest = next; },
    });
    panel.mount(harness.document.body as unknown as HTMLElement);

    // Pas de 5 % sur données et interface
    (panel.element.querySelector('[data-zoom-step="data-plus"]') as HTMLElement).click();
    assert.equal(latest.dataScalePct, 105);
    assert.equal(latest.uiScalePct, 100);
    (panel.element.querySelector('[data-zoom-step="ui-minus"]') as HTMLElement).click();
    assert.equal(latest.uiScalePct, 95);

    // Saisie directe clampée (50–200 % / 75–150 %)
    const dataInput = panel.element.querySelector('[data-zoom-input="data"]') as HTMLInputElement;
    dataInput.value = '999';
    dataInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(latest.dataScalePct, 200);
    dataInput.value = '12';
    dataInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(latest.dataScalePct, 50);

    const uiInput = panel.element.querySelector('[data-zoom-input="ui"]') as HTMLInputElement;
    uiInput.value = '30';
    uiInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(latest.uiScalePct, 75);
    uiInput.value = '300';
    uiInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(latest.uiScalePct, 150);

    // Bouton Réinitialiser 100 %
    (panel.element.querySelector('[data-zoom-reset="true"]') as HTMLElement).click();
    assert.deepEqual(latest, { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true });

    // Raccourci Ctrl+0 & cleanup()
    let shortcutResets = 0;
    const cleanupShortcut = attachZoomKeyboardShortcut(doc, () => { shortcutResets += 1; });
    const ev0 = dispatchKey(harness.document, '0', { ctrlKey: true });
    assert.equal(ev0.defaultPrevented, true);
    assert.equal(shortcutResets, 1);
    cleanupShortcut();
    dispatchKey(harness.document, '0', { metaKey: true });
    assert.equal(shortcutResets, 1, 'cleanup() doit détacher Ctrl+0/Cmd+0');

    // Pincement à 2 doigts : modifie uniquement dataScalePct et affiche .cami-zoom-pinch-pill
    const target = harness.document.createElement('div') as unknown as HTMLElement;
    harness.document.body.appendChild(target as unknown as any);
    const pinchHandle = attachDataPinchZoom({
      target,
      getPrefs: () => latest,
      onChange: (next) => { latest = next; panel.setPrefs(next); },
      doc,
    });
    const touchMoveOpts = (target as unknown as { getEventListenerOptions(t: string): unknown[] }).getEventListenerOptions('touchmove');
    assert.deepEqual(touchMoveOpts[0], { passive: false }, 'P0.4 : touchmove doit être enregistré avec { passive: false }');

    // 1 doigt -> laissé intact (scroll normal)
    const oneFinger = new MockEvent('touchmove', { cancelable: true, touches: [{ clientX: 10, clientY: 10 }] });
    target.dispatchEvent(oneFinger as unknown as Event);
    assert.equal(oneFinger.defaultPrevented, false);
    assert.equal(harness.document.querySelector('.cami-zoom-pinch-pill'), null);

    // 2 doigts -> double la distance (100 % -> 200 % clampé) sans toucher uiScalePct
    latest = { dataScalePct: 100, uiScalePct: 90, pinchEnabled: true };
    target.dispatchEvent(new MockEvent('touchstart', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 100, clientY: 0 }],
    }) as unknown as Event);
    assert.ok(harness.document.querySelector('.cami-zoom-pinch-pill'));

    const twoFingerMove = new MockEvent('touchmove', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 150, clientY: 0 }],
    });
    target.dispatchEvent(twoFingerMove as unknown as Event);
    assert.equal(twoFingerMove.defaultPrevented, true);
    assert.equal(latest.dataScalePct, 150);
    assert.equal(latest.uiScalePct, 90, 'uiScalePct ne doit jamais être modifié par le pincement');
    assert.equal(harness.document.querySelector('.cami-zoom-pinch-pill')?.textContent, '150 %');

    target.dispatchEvent(new MockEvent('touchend', { touches: [] }) as unknown as Event);
    assert.equal(harness.document.querySelector('.cami-zoom-pinch-pill'), null);

    // Si pinchEnabled === false -> geste à 2 doigts ignoré
    latest = { dataScalePct: 120, uiScalePct: 90, pinchEnabled: false };
    target.dispatchEvent(new MockEvent('touchstart', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 100, clientY: 0 }],
    }) as unknown as Event);
    target.dispatchEvent(new MockEvent('touchmove', {
      cancelable: true,
      touches: [{ clientX: 0, clientY: 0 }, { clientX: 150, clientY: 0 }],
    }) as unknown as Event);
    assert.equal(latest.dataScalePct, 120);

    pinchHandle.detach();
    panel.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Modale 1 (Global) — Portée globale, 4 thèmes immédiats, menus ↑/↓, dirty/Ctrl+S et zéro contrôle factice', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc: harness.document as unknown as Document });
    let savedResult: { profile: UserProfile; globalPrefs: GlobalAppPreferences } | null = null;
    let labelsClicks = 0;
    let backupClicks = 0;

    const modal = openGlobalSettingsModal({
      profile: sampleProfile(),
      globalPrefs: sampleGlobalPrefs(),
      doc: harness.document as unknown as Document,
      stack,
      onOpenDeviceLabelsSettings: () => { labelsClicks += 1; },
      onOpenBackupZip: () => { backupClicks += 1; },
      onSave: (res) => { savedResult = res; },
    });

    // Badge portée global + champ .ics masqué en Pass-Through (Q19)
    assert.equal(modal.element.querySelector('.cami-badge--scope')?.textContent, 'Synchronisé sur tous vos appareils');
    assert.equal(modal.element.querySelector('input[name="ics_target"]'), null);

    // Absence stricte de sélecteur de langue, Mode Expert, Offre/Licence & thème (déplacé Modale 2 Q20)
    const fullText = modal.element.textContent ?? '';
    assert.equal(/mode expert/i.test(fullText), false);
    assert.equal(/mon offre|licence/i.test(fullText), false);
    assert.equal(modal.element.querySelector('select[name="locale"]'), null);
    assert.equal(modal.element.querySelectorAll('[data-theme-choice]').length, 0);

    // Bascule pastille sécurité non chiffré (Q20 : Global Modale 1)
    const h1Toggle = modal.element.querySelector('input[name="show_unsecured_badge"]') as HTMLInputElement;
    assert.ok(h1Toggle);
    h1Toggle.checked = false;
    h1Toggle.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    // Réordonnancement ↑ / ↓ des menus (quick_zoom passe au-dessus de tools, zéro bouton Ligne 1 figé)
    const quickZoomRow = modal.element.querySelector('[data-menu-order-id="quick_zoom"]')!;
    (quickZoomRow.querySelector('[data-menu-move="up"]') as HTMLElement).click();
    const orderAfter = Array.from(modal.element.querySelectorAll('[data-menu-order-id]')).map((el) =>
      el.getAttribute('data-menu-order-id')
    );
    assert.ok(orderAfter.indexOf('quick_zoom') < orderAfter.indexOf('tools'));
    assert.equal(orderAfter.length, 14);
    assert.equal(modal.element.querySelector('[data-menu-order-id="menu_main"]'), null);
    assert.equal(modal.element.querySelector('[data-action="reset-menu-order"]') !== null, true);

    // Liens raccourcis libellés appareil et sauvegarde .zip
    (modal.element.querySelector('[data-action="open-device-labels"]') as HTMLElement).click();
    (modal.element.querySelector('[data-action="open-backup-zip"]') as HTMLElement).click();
    assert.equal(labelsClicks, 1);
    assert.equal(backupClicks, 1);

    // Garde-fou dirty sur fermeture × -> Annuler garde ouverte
    const closePromise = modal.close('close_button');
    const confirmDlg = harness.document.querySelector('[data-confirm-dialog="true"]');
    assert.ok(confirmDlg, 'Fermeture dirty doit ouvrir ConfirmDialog');
    (confirmDlg.querySelector('[data-confirm-action="cancel"]') as unknown as HTMLElement).click();
    assert.equal(await closePromise, false);
    assert.equal(modal.isOpen(), true);

    // Ctrl+S enregistre et ferme proprement
    dispatchKey(harness.document, 's', { ctrlKey: true });
    await flushMicrotasks();
    assert.equal(modal.isOpen(), false);
    const saved = savedResult as { profile: UserProfile; globalPrefs: GlobalAppPreferences } | null;
    assert.equal(saved?.globalPrefs.showUnsecuredBadge, false);
    assert.equal(saved?.globalPrefs.theme, 'dark');
    assert.equal(saved?.profile.icsOwnCalendarTarget, undefined);
    assert.equal(saved?.profile.menuPrefs.preset, 'personnalise');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Lot 3.3.8 — Modale 1 : Masquage .ics non livré (Q19), mention de confidentialité et 3 catégories négatives', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });

    // 1. Champs .ics non livrés masqués (Pass-Through Q19) + mention de confidentialité conservée après email
    let savedResult: { profile: UserProfile; globalPrefs: GlobalAppPreferences } | null = null;
    const modal = openGlobalSettingsModal({
      profile: sampleProfile(),
      globalPrefs: sampleGlobalPrefs(),
      doc,
      stack,
      onSave: (res) => { savedResult = res; },
    });

    assert.equal(modal.element.querySelector('input[name="ics_target"]'), null, 'Champ ics_target masqué (Q19)');
    assert.equal(modal.element.querySelector('input[name="ics_prefer_local"]'), null, 'Case ics_prefer_local masquée (Q19)');

    const emailInput = modal.element.querySelector('input[name="email"]') as HTMLInputElement;
    assert.ok(emailInput, 'Champ email présent');
    const emailFieldContainer = emailInput.closest('.cami-field') as HTMLElement;
    const privacyNotice = modal.element.querySelector('[data-privacy-notice="profile-local"]') as HTMLElement;
    assert.ok(privacyNotice, 'Mention de confidentialité présente');
    assert.ok(privacyNotice.classList.contains('cami-profile-privacy-notice'));
    assert.ok(privacyNotice.textContent?.includes('restent strictement dans votre application'));
    assert.ok(emailFieldContainer.nextElementSibling === privacyNotice, 'Mention placée immédiatement après le champ email');

    // Négatif 1 : Modification d'email puis clic sur Annuler -> rollback sans appel onSave
    emailInput.value = 'modifie@example.org';
    emailInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    const cancelBtn = Array.from(modal.element.querySelectorAll('.cami-modal-actions button')).find(
      (b) => b.textContent?.trim() === 'Annuler'
    ) as unknown as HTMLElement;
    assert.ok(cancelBtn, 'Bouton Annuler présent');
    cancelBtn.click();

    const dirtyDlg = harness.document.querySelector('[data-confirm-dialog="true"]') as unknown as HTMLElement;
    assert.ok(dirtyDlg, 'Dialogue confirmation dirty affiché');
    (dirtyDlg.querySelector('[data-confirm-action="confirm"]') as unknown as HTMLElement).click();
    await flushMicrotasks();

    assert.equal(savedResult, null, 'Rollback sans appel onSave');
    assert.equal(modal.isOpen(), false, 'Modale fermée après confirmation abandon');

    // Négatif 2 : Pass-Through préserve icsOwnCalendarTarget quand email change sans clobber
    let ptSaved: { profile: UserProfile; globalPrefs: GlobalAppPreferences } | null = null;
    const ptModal = openGlobalSettingsModal({
      profile: { ...sampleProfile(), email: 'a@ex.org', icsOwnCalendarTarget: 'cal@ex.org' },
      globalPrefs: sampleGlobalPrefs(),
      doc,
      stack,
      onSave: (res) => { ptSaved = res; },
    });
    const ptEmail = ptModal.element.querySelector('input[name="email"]') as HTMLInputElement;
    ptEmail.value = 'nouveau@ex.org';
    ptEmail.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (ptModal.element.querySelector('[data-action="save-global-settings"]') as unknown as HTMLElement).click();
    await flushMicrotasks();
    const result = ptSaved as { profile: UserProfile; globalPrefs: GlobalAppPreferences } | null;
    assert.equal(result?.profile.email, 'nouveau@ex.org');
    assert.equal(result?.profile.icsOwnCalendarTarget, 'cal@ex.org');
    assert.equal(ptModal.isOpen(), false);

    // Négatif 3 : Cycle complet ouvrir Modale 1 -> fermer -> rouvrir -> présence unique de la mention (zéro doublon DOM)
    assert.equal(harness.document.querySelectorAll('[data-privacy-notice="profile-local"]').length, 0);
    const cycle1 = openGlobalSettingsModal({ profile: sampleProfile(), globalPrefs: sampleGlobalPrefs(), doc, stack, onSave: () => {} });
    assert.equal(harness.document.querySelectorAll('[data-privacy-notice="profile-local"]').length, 1);
    await cycle1.close('programmatic');
    assert.equal(harness.document.querySelectorAll('[data-privacy-notice="profile-local"]').length, 0);
    const cycle2 = openGlobalSettingsModal({ profile: sampleProfile(), globalPrefs: sampleGlobalPrefs(), doc, stack, onSave: () => {} });
    assert.equal(harness.document.querySelectorAll('[data-privacy-notice="profile-local"]').length, 1, 'Zéro doublon DOM sur réouverture');
    await cycle2.close('programmatic');
    assert.equal(harness.document.querySelectorAll('[data-privacy-notice="profile-local"]').length, 0);

    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Modale 2 (Appareil) — Densité, libellés, pastille H1, Mode Dev conditionnel et diagnostic sans « Santé »', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc: harness.document as unknown as Document });
    let copiedReport: AnonymizedDiagnosticReport | null = null;
    let savedDevice: LocalDeviceSettings | null = null;

    const modal = openDeviceSettingsModal({
      settings: sampleDeviceSettings(false),
      diagnosticReport: sampleDiagReport(),
      schemaVersion: 2,
      doc: harness.document as unknown as Document,
      stack,
      onCopyDiagnosticReport: (rep) => { copiedReport = rep; },
      onSave: (next) => { savedDevice = next; },
    });

    assert.equal(modal.element.querySelector('.cami-badge--scope')?.textContent, 'Propre à cet appareil uniquement');
    assert.equal(/sant[ée]/i.test(modal.element.textContent ?? ''), false, 'Zéro mot Santé dans la Modale 2');

    // Simulateur d'étages STRICTEMENT absent tant que devMode === false
    assert.equal(modal.element.querySelector('[data-dev-inspector="true"]'), null);

    // Activation Mode Développeur -> révèle simulateur d'étages
    const devToggle = modal.element.querySelector('[data-dev-mode-toggle="true"]') as HTMLInputElement;
    devToggle.checked = true;
    devToggle.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.ok(modal.element.querySelector('[data-dev-inspector="true"]'));

    const tierSel = modal.element.querySelector('select[name="dev_tier_sim"]') as HTMLSelectElement;
    tierSel.value = 'complet';
    tierSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    // Densité immédiate + libellés + H1
    const densSel = modal.element.querySelector('select[name="density"]') as HTMLSelectElement;
    densSel.value = 'compact';
    densSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(harness.document.documentElement.getAttribute('data-density'), 'compact');

    const lblSel = modal.element.querySelector('select[name="button_label_mode"]') as HTMLSelectElement;
    lblSel.value = 'icon_only';
    lblSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    // Thème par appareil (Q20) & absence stricte de show_unsecured_badge (déplacé Modale 1)
    assert.equal(modal.element.querySelector('input[name="show_unsecured_badge"]'), null);
    const forestBtn = modal.element.querySelector('[data-theme-choice="forest"]') as HTMLElement;
    assert.ok(forestBtn);
    forestBtn.click();
    assert.equal(harness.document.documentElement.getAttribute('data-theme'), 'forest');

    // Copier rapport anonymisé
    (modal.element.querySelector('[data-action="copy-diagnostic"]') as HTMLElement).click();
    const copied = copiedReport as AnonymizedDiagnosticReport | null;
    assert.equal(copied?.appVersion, '2.0.0.0');

    (modal.element.querySelector('[data-action="save-device-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    const devSaved = savedDevice as LocalDeviceSettings | null;
    assert.equal(devSaved?.density, 'compact');
    assert.equal(devSaved?.buttonLabelMode, 'icon_only');
    assert.equal(devSaved?.theme, 'forest');
    assert.equal(devSaved?.devMode, true);
    assert.equal(devSaved?.devTierSim, 'complet');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Modale 3 (Carnet) — 5 onglets, cases indépendantes, 8 Statuts, 12 briques devMode, double confirm & readOnly', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc: harness.document as unknown as Document });

    // 1. Cas limite readOnly : ne doit jamais s'ouvrir ni muter
    const roModal = openCarnetSettingsModal({
      carnet: sampleCarnet(true),
      readOnly: true,
      doc: harness.document as unknown as Document,
      stack,
      onSave: () => { throw new Error('Mutation interdite en readOnly'); },
    });
    assert.equal(roModal.isOpen(), false);
    assert.equal(harness.document.querySelector('.cami-modal'), null);

    // 2. Mode normal (devMode: false) -> 12 briques socles strictement masquées du DOM
    let deletedId: string | null = null;
    const modal = openCarnetSettingsModal({
      carnet: sampleCarnet(false),
      devMode: false,
      doc: harness.document as unknown as Document,
      stack,
      onSave: () => {},
      onDeleteCarnet: (id) => { deletedId = id; },
    });

    assert.equal(modal.element.querySelector('.cami-badge--scope')?.textContent, 'Propre au Carnet : Maison & Travaux');
    assert.equal(modal.element.querySelectorAll('[role="tab"]').length, 5);
    assert.equal(modal.element.querySelectorAll('.cami-badge--status').length, 8);
    assert.equal(modal.element.querySelector('[data-dev-mandatory-briques="true"]'), null);
    assert.equal(modal.element.querySelectorAll('[data-mandatory-brique]').length, 0);
    assert.equal(/archives/i.test(modal.element.textContent ?? ''), false, 'Zéro bouton Archives avant Étape 5');
    assert.ok(modal.element.querySelector('.trash-icon-svg'));
    assert.equal((modal.element.innerHTML ?? '').includes('🗑️'), false);

    // Indépendance stricte de hideCompletedByDefault et hideArchivableByDefault
    const hideComp = modal.element.querySelector('[data-toggle-hide-completed="true"]') as HTMLInputElement;
    const hideArch = modal.element.querySelector('[data-toggle-hide-archivable="true"]') as HTMLInputElement;
    assert.equal(hideComp.checked, false);
    assert.equal(hideArch.checked, true);
    hideComp.checked = true;
    hideComp.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(hideArch.checked, true, 'Basculer Terminé ne doit pas modifier Archivable');
    hideArch.checked = false;
    hideArch.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(hideComp.checked, true, 'Basculer Archivable ne doit pas modifier Terminé');

    // Suppression protégée par double confirmation obligatoire
    (modal.element.querySelector('[data-action="delete-carnet"]') as HTMLElement).click();
    assert.equal(deletedId, null);
    const continueBtn = harness.document.querySelector('[data-confirm-action="continue"]') as unknown as HTMLElement;
    assert.ok(continueBtn);
    continueBtn.click();
    assert.equal(deletedId, null, 'Impossible de supprimer en 1 seul clic');
    const finalBtn = harness.document.querySelector('[data-confirm-action="confirm-final"]') as unknown as HTMLElement;
    assert.ok(finalBtn);
    finalBtn.click();
    await flushMicrotasks();
    assert.equal(deletedId, '01950000-0000-7000-8000-000000000010');

    // 3. Mode Développeur actif -> 12 briques socles visibles en lecture seule
    const devModal = openCarnetSettingsModal({
      carnet: sampleCarnet(false),
      devMode: true,
      doc: harness.document as unknown as Document,
      stack,
      onSave: () => {},
    });
    const mandatoryIds = Array.from(devModal.element.querySelectorAll('[data-mandatory-brique]'))
      .map((el) => el.getAttribute('data-mandatory-brique'));
    assert.equal(MANDATORY_CORE_BRIQUES.length, 12);
    assert.deepEqual(mandatoryIds, [
      'wbs', 'statuts', 'filtres', 'medias', 'corbeille', 'archivage',
      'annuaires', 'ics', 'deduplication', 'progress-feedback',
      'tableur-impression-html', 'interactive-entities',
    ]);
    await devModal.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Modale 4 (Référentiels partagés) — Portée partagée, 2 Annuaires + Listes, zéro Ressources partagées', async () => {
  const harness = installDomHarness();
  try {
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc: harness.document as unknown as Document });
    let addedPersonName = '';
    let addedLegalName = '';

    const modal = openSharedCatalogsModal({
      catalogs: {
        physicalPersons: [{ id: 'pp-1', facet: { firstName: 'Jean', lastName: 'Dupont', email: 'jean@ex.fr' }, affiliatedEntityIds: ['pl-1'] }],
        legalEntities: [{ id: 'pl-1', facet: { legalName: 'Atelier Nord', email: 'contact@atelier.fr' } }],
        carnetCategories: ['Personnel', 'Professionnel'],
        icsRecipients: ['equipe@atelier.fr'],
      },
      doc: harness.document as unknown as Document,
      stack,
      onAddPhysicalPerson: (facet) => {
        addedPersonName = `${facet.firstName} ${facet.lastName}`;
        return '01950000-0000-7000-8000-00000000aa01';
      },
      onAddLegalEntity: (facet) => {
        addedLegalName = facet.legalName ?? '';
        return '01950000-0000-7000-8000-00000000aa02';
      },
    });

    assert.equal(modal.element.querySelector('.cami-badge--scope')?.textContent, 'Partagé entre tous vos Carnets');
    const tabs = Array.from(modal.element.querySelectorAll('[role="tab"]')).map((el) => el.getAttribute('data-tab-id'));
    assert.deepEqual(tabs, ['person_physical', 'person_legal', 'carnet_categories', 'ics_recipients']);
    assert.equal(/ressources partag[ée]es/i.test(modal.element.textContent ?? ''), false, '3e onglet Ressources partagées interdit avant Étape 5');

    // Vue miroir des affiliés sur Personne morale
    const legalListText = modal.element.querySelector('[data-catalog-list="person_legal"]')?.textContent ?? '';
    assert.equal(legalListText.includes('1 affilié(s)'), true);

    // Ajout Personne physique + Personne morale
    const firstInput = modal.element.querySelector('input[name="phys_first"]') as HTMLInputElement;
    const lastInput = modal.element.querySelector('input[name="phys_last"]') as HTMLInputElement;
    firstInput.value = 'Claire';
    lastInput.value = 'Martin';
    (modal.element.querySelector('[data-action="add-physical-person"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(addedPersonName, 'Claire Martin');

    const legalInput = modal.element.querySelector('input[name="legal_name"]') as HTMLInputElement;
    legalInput.value = 'Studio Sud';
    (modal.element.querySelector('[data-action="add-legal-entity"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(addedLegalName, 'Studio Sud');

    await modal.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('P0.5 & P1.5 — Rollback Modale 2 à l annulation, validation Modale 3 & Modale 4 (affiliation, déduplication)', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });

    // 1. P0.5 : Modale 2 modifie zoom + densité + devMode puis annule -> tout est restauré
    const devEvents: boolean[] = [];
    const m2 = openDeviceSettingsModal({
      settings: sampleDeviceSettings(false),
      diagnosticReport: sampleDiagReport(),
      doc,
      stack,
      onToggleDevMode: (on) => devEvents.push(on),
      onSave: () => {},
    });
    (m2.element.querySelector('[data-zoom-step="data-plus"]') as HTMLElement).click();
    assert.equal(harness.document.documentElement.style.getPropertyValue('--cami-scale-data'), '1.05');
    const dens = m2.element.querySelector('select[name="density"]') as HTMLSelectElement;
    dens.value = 'comfort';
    dens.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const devCb = m2.element.querySelector('[data-dev-mode-toggle="true"]') as HTMLInputElement;
    devCb.checked = true;
    devCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.deepEqual(devEvents, [true]);

    const closeP = m2.close('close_button');
    (harness.document.querySelector('[data-confirm-action="confirm"]') as unknown as HTMLElement).click();
    assert.equal(await closeP, true);
    assert.equal(harness.document.documentElement.style.getPropertyValue('--cami-scale-data'), '1', 'Zoom restauré');
    assert.equal(harness.document.documentElement.getAttribute('data-density'), 'normal', 'Densité restaurée');
    assert.deepEqual(devEvents, [true, false], 'devMode restauré à l annulation');

    // 2. P1.5 : Modale 3 refuse un nom vide (aria-invalid), synchronise optMod.enabled & teinte live
    let savedCarnet: CarnetSettingsData | null = null;
    const m3 = openCarnetSettingsModal({
      carnet: { ...sampleCarnet(false), enabledModuleIds: [] },
      optionalModules: [{ id: 'finances', label: 'Finances', enabled: true }],
      doc,
      stack,
      onSave: (next) => { savedCarnet = next; },
    });
    const nameInput = m3.element.querySelector('input[name="carnet_name"]') as HTMLInputElement;
    nameInput.value = '   ';
    nameInput.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    (m3.element.querySelector('[data-action="save-carnet-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(savedCarnet, null, 'Nom vide doit bloquer l enregistrement');
    assert.equal(nameInput.getAttribute('aria-invalid'), 'true');

    nameInput.value = 'Carnet Valide';
    nameInput.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    (m3.element.querySelector('.cami-tone-swatch[data-carnet-tone="7"]') as HTMLElement).click();
    assert.equal(m3.element.querySelector('.cami-modal')?.getAttribute('data-carnet-tone'), '7', 'Teinte live sur la modale');
    (m3.element.querySelector('[data-action="save-carnet-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal((savedCarnet as CarnetSettingsData | null)?.name, 'Carnet Valide');
    assert.deepEqual((savedCarnet as CarnetSettingsData | null)?.enabledModuleIds, ['finances']);

    // 3. P1.5 : Modale 4 validation champs requis, reset, affiliation, pas de "· " vide & déduplication
    let lastLists: { carnetCategories: string[]; icsRecipients: string[] } | null = null;
    const m4 = openSharedCatalogsModal({
      catalogs: {
        physicalPersons: [],
        legalEntities: [{ id: 'pl-1', facet: { legalName: 'Atelier Nord' } }],
        carnetCategories: ['Personnel'],
        icsRecipients: ['team@ex.fr'],
      },
      doc,
      stack,
      onAddPhysicalPerson: () => '01950000-0000-7000-8000-00000000cafe',
      onUpdateSharedLists: (next) => { lastLists = next; },
    });
    // Pas de séparateur "· " si email vide
    const legalRowText = m4.element.querySelector('[data-catalog-list="person_legal"]')?.textContent ?? '';
    assert.equal(legalRowText.includes('·  ·'), false);

    // Ajout personne vide -> erreur, aucun ajout
    (m4.element.querySelector('[data-action="add-physical-person"]') as HTMLElement).click();
    assert.equal(m4.element.querySelector('input[name="phys_first"]')?.getAttribute('aria-invalid'), 'true');

    // Ajout personne avec affiliation (multi-affiliations N-à-N) + vérification reset des champs & compteur miroir
    const pf = m4.element.querySelector('input[name="phys_first"]') as HTMLInputElement;
    const pl = m4.element.querySelector('input[name="phys_last"]') as HTMLInputElement;
    const affCb = m4.element.querySelector('input[data-affiliation-checkbox="pl-1"]') as HTMLInputElement;
    assert.ok(affCb);
    pf.value = 'Lina';
    pl.value = 'Moreau';
    affCb.checked = true;
    affCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (m4.element.querySelector('[data-action="add-physical-person"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(pf.value, '', 'Champ prénom réinitialisé');
    assert.equal(pl.value, '', 'Champ nom réinitialisé');
    assert.ok((m4.element.querySelector('[data-catalog-list="person_legal"]')?.textContent ?? '').includes('1 affilié(s)'));

    // Déduplication insensible à la casse catégories & ICS
    const catIn = m4.element.querySelector('input[name="new_carnet_cat"]') as HTMLInputElement;
    catIn.value = 'personnel';
    (m4.element.querySelector('[data-action="add-category"]') as HTMLElement).click();
    assert.equal(lastLists, null, 'Doublon catégorie ignoré');
    const icsIn = m4.element.querySelector('input[name="new_ics_recipient"]') as HTMLInputElement;
    icsIn.value = 'TEAM@EX.FR';
    (m4.element.querySelector('[data-action="add-ics-recipient"]') as HTMLElement).click();
    assert.equal(lastLists, null, 'Doublon ICS ignoré');

    await m4.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('P0.2 — Modale 4 : UUIDv7 réel propagé aux affiliations enchaînées et anti-double-clic', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    const realEntityId = '01950000-0000-7000-8000-00000000abcd';
    const realPersonId = '01950000-0000-7000-8000-00000000ef01';
    let entityCalls = 0;
    let capturedAffiliations: string[] | null = null;
    let resolveEntity!: (id: string) => void;

    const modal = openSharedCatalogsModal({
      catalogs: { physicalPersons: [], legalEntities: [], carnetCategories: [], icsRecipients: [] },
      doc,
      stack,
      onAddLegalEntity: () => {
        entityCalls += 1;
        return new Promise<string>((res) => { resolveEntity = res; });
      },
      onAddPhysicalPerson: async (_facet, affiliatedIds) => {
        capturedAffiliations = [...affiliatedIds];
        return realPersonId;
      },
    });

    const legalInput = modal.element.querySelector('input[name="legal_name"]') as HTMLInputElement;
    const addLegalBtn = modal.element.querySelector('[data-action="add-legal-entity"]') as HTMLButtonElement;
    legalInput.value = 'Cabinet Delta';
    addLegalBtn.click();
    addLegalBtn.click();
    assert.equal(entityCalls, 1, 'Double-clic ignoré pendant la promesse en vol');
    assert.equal(addLegalBtn.disabled, true, 'Bouton désactivé pendant l await');

    resolveEntity(realEntityId);
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(addLegalBtn.disabled, false, 'Bouton réactivé après résolution');

    const affCheckboxes = Array.from(modal.element.querySelectorAll('input[data-affiliation-checkbox]')) as HTMLInputElement[];
    assert.ok(
      affCheckboxes.some((c) => c.getAttribute('data-affiliation-checkbox') === realEntityId),
      `Les affiliations doivent contenir le vrai UUIDv7 ${realEntityId}`
    );
    assert.equal(
      affCheckboxes.some((c) => c.getAttribute('data-affiliation-checkbox') === 'pl-1'),
      false,
      'Aucun faux ID pl-1 ne doit être exposé'
    );

    const pf = modal.element.querySelector('input[name="phys_first"]') as HTMLInputElement;
    pf.value = 'Marc';
    const targetAffCb = modal.element.querySelector(`input[data-affiliation-checkbox="${realEntityId}"]`) as HTMLInputElement;
    targetAffCb.checked = true;
    targetAffCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (modal.element.querySelector('[data-action="add-physical-person"]') as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();

    assert.deepEqual(capturedAffiliations, [realEntityId], 'affiliatedEntityIds doit contenir le vrai UUIDv7');
    assert.ok((modal.element.querySelector('[data-catalog-list="person_legal"]')?.textContent ?? '').includes('1 affilié(s)'));

    await modal.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('4.1b.9 — Modale 3 : statuts/priorités personnalisés, Brique A, rappels, 19 champs libres & normalisation', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    let saved: CarnetSettingsData | null = null;

    const modal = openCarnetSettingsModal({
      carnet: {
        ...sampleCarnet(false),
        defaultViewId: 'liste',
        defaultPriority: null,
        enabledModuleIds: ['etats', 'finances'],
      },
      devMode: false,
      doc,
      stack,
      onSave: (next) => { saved = next; },
    });

    // Normalisation vue 'liste' -> 'list' et Zéro Trace tant que priorites/durees/recurrences sont inactifs (P1.1)
    const viewSel = modal.element.querySelector('select[name="default_view"]') as HTMLSelectElement;
    assert.equal(viewSel.value, 'list');
    assert.equal(modal.element.querySelector('select[name="default_priority"]'), null);
    assert.equal(modal.element.querySelector('input[name="default_duration"]'), null);
    assert.equal(modal.element.querySelector('input[name="hide_recurrences"]'), null);

    // Modules optionnels canoniques ('etats_personnalises' & 'finance', jamais 'etats'/'finances')
    assert.equal(modal.element.querySelector('[data-optional-module="etats"]'), null);
    assert.equal(modal.element.querySelector('[data-optional-module="finances"]'), null);
    const modEtats = modal.element.querySelector('[data-optional-module="etats_personnalises"]') as HTMLInputElement;
    const modFinance = modal.element.querySelector('[data-optional-module="finance"]') as HTMLInputElement;
    assert.equal(modEtats.checked, true);
    assert.equal(modFinance.checked, true);

    // Zéro section priorités / capacité tant que ces briques sont inactives
    assert.equal(modal.element.querySelector('[data-custom-priorities-section="true"]'), null);
    assert.equal(modal.element.querySelector('[data-brique-config="planification-capacite"]'), null);

    // Ajout & suppression de statut personnalisé (statusCode = 'active')
    const csInput = modal.element.querySelector('input[name="new_custom_status_label"]') as HTMLInputElement;
    csInput.value = 'À valider';
    (modal.element.querySelector('[data-action="add-custom-status"]') as HTMLElement).click();
    csInput.value = 'Temporaire';
    (modal.element.querySelector('[data-action="add-custom-status"]') as HTMLElement).click();
    const csRows = modal.element.querySelectorAll('[data-custom-status-id]');
    assert.equal(csRows.length, 2);
    const tempRm = csRows[1].querySelector('[data-action="remove-custom-status"]') as HTMLElement;
    tempRm.click();
    assert.equal(modal.element.querySelectorAll('[data-custom-status-id]').length, 1);
    assert.equal(modal.element.querySelectorAll('.cami-badge--status').length, 8);

    // Activation Priorités -> 5 niveaux verrouillés + sélecteur priorité par défaut (sans 'critique') + ajout priorité personnalisée
    const modPrio = modal.element.querySelector('[data-optional-module="priorites"]') as HTMLInputElement;
    modPrio.checked = true;
    modPrio.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.ok(modal.element.querySelector('[data-custom-priorities-section="true"]'));
    assert.equal(modal.element.querySelectorAll('[data-locked-priorities="true"] .cami-badge--priority').length, 5);
    const prioSel = modal.element.querySelector('select[name="default_priority"]') as HTMLSelectElement;
    assert.ok(prioSel !== null);
    assert.equal(prioSel.value, 'none');
    const prioOptValues = Array.from(prioSel.querySelectorAll('option')).map((o) => (o as HTMLOptionElement).value);
    assert.ok(prioOptValues.includes('none'));
    assert.ok(prioOptValues.includes('faible'));
    assert.equal(prioOptValues.includes('critique'), false, "'critique' est dynamique et jamais sélectionnable en défaut");
    prioSel.value = 'faible';
    prioSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const cpInput = modal.element.querySelector('input[name="new_custom_priority_label"]') as HTMLInputElement;
    const cpBase = modal.element.querySelector('select[name="new_custom_priority_base"]') as HTMLSelectElement;
    cpInput.value = 'Client VIP';
    cpBase.value = 'urgent';
    cpBase.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (modal.element.querySelector('[data-action="add-custom-priority"]') as HTMLElement).click();
    assert.equal(modal.element.querySelectorAll('[data-custom-priority-id]').length, 1);

    // Activation Brique A -> jours ouvrés, plafonds, report auto & respect capacité
    const modCap = modal.element.querySelector('[data-optional-module="planification-capacite"]') as HTMLInputElement;
    modCap.checked = true;
    modCap.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.ok(modal.element.querySelector('[data-brique-config="planification-capacite"]'));
    const satCb = modal.element.querySelector('[data-working-day="6"]') as HTMLInputElement;
    satCb.checked = true;
    satCb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const capItems = modal.element.querySelector('input[name="capacity_max_items"]') as HTMLInputElement;
    capItems.value = '9';
    capItems.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const autoRep = modal.element.querySelector('[data-capacity-auto-report="true"]') as HTMLInputElement;
    autoRep.checked = true;
    autoRep.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const respectSel = modal.element.querySelector('select[name="capacity_respect_daily_limit"]') as HTMLSelectElement;
    respectSel.value = 'false';
    respectSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    // Rappel par défaut & champs libres (19 types FieldType)
    const remSw = modal.element.querySelector('input[name="default_reminder_enabled"]') as HTMLInputElement;
    remSw.checked = true;
    remSw.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const cfTypeSel = modal.element.querySelector('select[name="new_custom_field_type"]') as HTMLSelectElement;
    assert.equal(cfTypeSel.querySelectorAll('option').length, ALL_FIELD_TYPES.length);
    assert.equal(ALL_FIELD_TYPES.length, 19);
    const pdfSel = modal.element.querySelector('select[name="primary_date_field"]') as HTMLSelectElement;
    assert.equal(pdfSel.value, 'start');
    const cfInput = modal.element.querySelector('input[name="new_custom_field_label"]') as HTMLInputElement;
    const addCfBtn = modal.element.querySelector('[data-action="add-custom-field"]') as HTMLElement;
    const addCf = (lbl: string, type: string): void => {
      cfInput.value = lbl; cfTypeSel.value = type;
      cfTypeSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
      addCfBtn.click();
    };
    addCf('Numéro dossier', 'formula'); addCf('Note', 'text'); addCf('Score', 'number'); addCf('Date cible', 'date'); addCf('Rendez-vous', 'datetime');
    assert.deepEqual(Array.from(pdfSel.querySelectorAll('option')).map((o) => o.textContent), ['Date de début', 'Échéance', 'Date de fin', 'Date cible', 'Rendez-vous']);
    const dateCfOpt = Array.from(pdfSel.querySelectorAll('option')).find((o) => o.textContent === 'Date cible') as HTMLOptionElement;
    pdfSel.value = dateCfOpt.value; pdfSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (modal.element.querySelector(`[data-remove-custom-field="${dateCfOpt.value.slice(7)}"]`) as HTMLElement).click();
    assert.equal(pdfSel.value, 'start');
    const dtCfOpt = Array.from(pdfSel.querySelectorAll('option')).find((o) => o.textContent === 'Rendez-vous') as HTMLOptionElement;
    pdfSel.value = dtCfOpt.value; pdfSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(modal.element.querySelectorAll('[data-custom-field-id]').length, 4);

    // Enregistrement & vérification complète du payload sauvegardé
    (modal.element.querySelector('[data-action="save-carnet-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    const out = saved as CarnetSettingsData | null;
    assert.ok(out);
    assert.equal(out.defaultViewId, 'list');
    assert.equal(out.defaultPriority, 'faible');
    assert.equal(out.customStatuses?.length, 1);
    assert.equal(out.customStatuses?.[0].label, 'À valider');
    assert.equal(out.customStatuses?.[0].statusCode, 'active');
    assert.equal(out.customPriorities?.length, 1);
    assert.equal(out.customPriorities?.[0].baseCode, 'urgent');
    assert.deepEqual(out.capacityConfig?.workingDays, [1, 2, 3, 4, 5, 6]);
    assert.equal(out.capacityConfig?.maxItemsPerDay, 9);
    assert.equal(out.capacityConfig?.autoReportOverdueToToday, true);
    assert.equal(out.capacityConfig?.auto_report_respecter_capacite_jour, false);
    assert.equal(out.defaultReminder?.enabled, true);
    assert.equal(out.customFields?.length, 4);
    assert.equal(out.customFields?.[0].type, 'formula');
    assert.equal(out.primaryDateField, dtCfOpt.value);
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('4.1b.9 — Modale 3 : 3 catégories de tests négatifs (Rollback, Saisies invalides, Cycle/readOnly)', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });

    // Catégorie 1 : Annulation / Rollback
    const original = sampleCarnet(false);
    let saveCalls = 0;
    const mRollback = openCarnetSettingsModal({
      carnet: original,
      doc,
      stack,
      onSave: () => { saveCalls += 1; },
    });
    const nameInput = mRollback.element.querySelector('input[name="carnet_name"]') as HTMLInputElement;
    nameInput.value = 'Nom non sauvegardé';
    nameInput.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    const hideArch = mRollback.element.querySelector('[data-toggle-hide-archivable="true"]') as HTMLInputElement;
    hideArch.checked = false;
    hideArch.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const csInput = mRollback.element.querySelector('input[name="new_custom_status_label"]') as HTMLInputElement;
    csInput.value = 'Brouillon annulé';
    (mRollback.element.querySelector('[data-action="add-custom-status"]') as HTMLElement).click();
    const pdfRb = mRollback.element.querySelector('select[name="primary_date_field"]') as HTMLSelectElement;
    pdfRb.value = 'due'; pdfRb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const cancelBtn = Array.from(mRollback.element.querySelectorAll('footer button, .cami-modal-actions button'))
      .find((b) => b.textContent === 'Annuler') as HTMLElement;
    cancelBtn.click();
    (doc.querySelector('[data-confirm-action="confirm"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(saveCalls, 0);
    assert.equal(original.name, 'Maison & Travaux');
    assert.equal(original.primaryDateField, 'start');
    assert.equal(original.hideArchivableByDefault, true);
    assert.equal(original.customStatuses, undefined);

    // Catégorie 2 : Saisies invalides / doublons
    const mInvalid = openCarnetSettingsModal({
      carnet: { ...sampleCarnet(false), enabledModuleIds: ['priorites'] },
      doc,
      stack,
      onSave: () => { saveCalls += 1; },
    });
    const csIn2 = mInvalid.element.querySelector('input[name="new_custom_status_label"]') as HTMLInputElement;
    (mInvalid.element.querySelector('[data-action="add-custom-status"]') as HTMLElement).click();
    assert.equal(csIn2.getAttribute('aria-invalid'), 'true');
    csIn2.value = 'Terminé';
    (mInvalid.element.querySelector('[data-action="add-custom-status"]') as HTMLElement).click();
    assert.equal(csIn2.getAttribute('aria-invalid'), 'true');
    assert.equal(mInvalid.element.querySelectorAll('[data-custom-status-id]').length, 0);

    const cpIn2 = mInvalid.element.querySelector('input[name="new_custom_priority_label"]') as HTMLInputElement;
    cpIn2.value = 'Urgent';
    (mInvalid.element.querySelector('[data-action="add-custom-priority"]') as HTMLElement).click();
    assert.equal(cpIn2.getAttribute('aria-invalid'), 'true');
    assert.equal(mInvalid.element.querySelectorAll('[data-custom-priority-id]').length, 0);

    const nameIn2 = mInvalid.element.querySelector('input[name="carnet_name"]') as HTMLInputElement;
    nameIn2.value = '   ';
    nameIn2.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    (mInvalid.element.querySelector('[data-action="save-carnet-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(nameIn2.getAttribute('aria-invalid'), 'true');
    assert.equal(saveCalls, 0);
    await mInvalid.close('programmatic');
    if (doc.querySelector('[data-confirm-action="confirm"]')) {
      (doc.querySelector('[data-confirm-action="confirm"]') as HTMLElement).click();
      await flushMicrotasks();
    }

    // Catégorie 3 : Cycle ouvrir -> fermer -> rouvrir + readOnly: true
    const roBlocked = openCarnetSettingsModal({
      carnet: sampleCarnet(false),
      readOnly: true,
      doc,
      stack,
      onSave: () => { saveCalls += 1; },
    });
    assert.equal(roBlocked.isOpen(), false);
    assert.equal(doc.querySelectorAll('.cami-modal').length, 0);

    const mCycle1 = openCarnetSettingsModal({ carnet: sampleCarnet(false), doc, stack, onSave: () => {} });
    assert.equal(mCycle1.isOpen(), true);
    assert.equal(await mCycle1.close('programmatic'), true);
    assert.equal(doc.querySelectorAll('.cami-modal').length, 0);

    const mCycle2 = openCarnetSettingsModal({ carnet: sampleCarnet(false), doc, stack, onSave: () => {} });
    assert.equal(mCycle2.isOpen(), true);
    assert.equal(await mCycle2.close('programmatic'), true);
    assert.equal(doc.querySelectorAll('.cami-modal').length, 0);
    assert.equal(doc.querySelectorAll('[data-custom-statuses-section="true"]').length, 0);
    assert.equal(saveCalls, 0);
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('4.1c.4 — Modale 2 : Entités & Cartes (mapProvider, heuristique), Annuler & erreur onSave() A4', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });

    // 1. Nouveaux champs : valeurs par défaut (openstreetmap + true) et sauvegarde modifiée (google + false)
    let savedSettings: LocalDeviceSettings | null = null;
    const mEdit = openDeviceSettingsModal({
      settings: sampleDeviceSettings(false),
      diagnosticReport: sampleDiagReport(),
      doc,
      stack,
      onSave: (next) => {
        savedSettings = next;
      },
    });
    assert.ok(mEdit.element.querySelector('[data-entities-section="true"]'));
    const mapSel = mEdit.element.querySelector('select[name="map_provider"]') as HTMLSelectElement;
    const heurSwitch = mEdit.element.querySelector('input[name="interactive_entities_heuristic"]') as HTMLInputElement;
    assert.equal(mapSel.value, 'openstreetmap');
    assert.equal(heurSwitch.checked, true);

    mapSel.value = 'google';
    mapSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    heurSwitch.checked = false;
    heurSwitch.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (mEdit.element.querySelector('[data-action="save-device-settings"]') as HTMLElement).click();
    await flushMicrotasks();

    assert.equal((savedSettings as LocalDeviceSettings | null)?.mapProvider, 'google');
    assert.equal((savedSettings as LocalDeviceSettings | null)?.interactiveEntitiesHeuristicEnabled, false);

    // 2. Annuler après modification de mapProvider & heuristique -> zéro onSave et données initiales intactes
    const original = sampleDeviceSettings(false);
    let cancelSaveCalls = 0;
    const mCancel = openDeviceSettingsModal({
      settings: original,
      diagnosticReport: sampleDiagReport(),
      doc,
      stack,
      onSave: () => {
        cancelSaveCalls += 1;
      },
    });
    const mapCancel = mCancel.element.querySelector('select[name="map_provider"]') as HTMLSelectElement;
    mapCancel.value = 'apple';
    mapCancel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const heurCancel = mCancel.element.querySelector('input[name="interactive_entities_heuristic"]') as HTMLInputElement;
    heurCancel.checked = false;
    heurCancel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    const cancelBtn = Array.from(mCancel.element.querySelectorAll('.cami-modal-actions button')).find(
      (b) => b.textContent?.trim() === 'Annuler'
    ) as unknown as HTMLElement;
    cancelBtn.click();
    (doc.querySelector('[data-confirm-action="confirm"]') as unknown as HTMLElement).click();
    await flushMicrotasks();

    assert.equal(mCancel.isOpen(), false);
    assert.equal(cancelSaveCalls, 0);
    assert.equal(original.mapProvider, undefined);
    assert.equal(original.interactiveEntitiesHeuristicEnabled, undefined);

    // 3. Transaction A4 : rejet onSave() garde la modale ouverte, affiche erreur, puis déverrouille
    let saveAttempts = 0;
    let shouldFail = true;
    let rejectTrigger!: () => void;
    const mErr = openDeviceSettingsModal({
      settings: sampleDeviceSettings(false),
      diagnosticReport: sampleDiagReport(),
      doc,
      stack,
      onSave: () => {
        saveAttempts += 1;
        if (shouldFail) {
          return new Promise<void>((_res, rej) => {
            rejectTrigger = () => rej(new Error('Échec écriture locale'));
          });
        }
      },
    });
    const saveBtn = mErr.element.querySelector('[data-action="save-device-settings"]') as HTMLButtonElement;
    saveBtn.click();
    saveBtn.click();
    assert.equal(saveAttempts, 1, 'Verrou inFlight doit bloquer le double-clic');
    assert.equal(saveBtn.disabled, true);

    rejectTrigger();
    await flushMicrotasks();
    await flushMicrotasks();

    assert.equal(mErr.isOpen(), true, 'Erreur onSave() ne doit pas fermer la modale');
    assert.equal(saveBtn.disabled, false, 'Bouton Enregistrer réactivé après erreur');
    const errEl = mErr.element.querySelector('[data-save-error="true"]') as HTMLElement;
    assert.equal(errEl.hasAttribute('hidden'), false);
    assert.equal(errEl.textContent, 'Échec écriture locale');

    // Nouvelle tentative réussie après erreur
    shouldFail = false;
    saveBtn.click();
    await flushMicrotasks();
    assert.equal(saveAttempts, 2);
    assert.equal(mErr.isOpen(), false);
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

function sampleDeviceProfiles(): DeviceProfileEntry[] {
  return [
    {
      deviceProfileId: '01950000-0000-7000-8000-000000000101',
      shortCode: 'A4K9',
      deviceName: 'Téléphone salon',
      updatedAtMs: 1700000000000,
      prefs: {},
    },
    {
      deviceProfileId: '01950000-0000-7000-8000-000000000102',
      shortCode: 'B7M2',
      deviceName: 'PC bureau',
      updatedAtMs: 1700000100000,
      prefs: {},
    },
    {
      deviceProfileId: '01950000-0000-7000-8000-000000000103',
      shortCode: 'C9P1',
      deviceName: 'Tablette atelier',
      updatedAtMs: 1700000200000,
      prefs: {},
    },
  ];
}

test('Lot 4.1d.7 — Modale 2 Solution 2 : A4 Annuler, ConfirmDialog suppression, unmount & catégories négatives', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    const profiles = sampleDeviceProfiles();
    const resumed: string[] = [];
    const copied: string[] = [];
    const deleted: string[] = [];
    const renamed: string[] = [];
    let savedCalls = 0;

    // 1. Annulation A4 après renommage -> aucune persistance
    const mCancel = openDeviceSettingsModal({
      settings: sampleDeviceSettings(false),
      diagnosticReport: sampleDiagReport(),
      deviceProfiles: {
        activeProfile: profiles[0],
        availableProfiles: profiles,
        onRenameProfile: (name) => { renamed.push(name); },
        onResumeProfile: (id) => { resumed.push(id); },
        onCopyProfile: (id) => { copied.push(id); },
        onDeleteProfile: (id) => { deleted.push(id); },
      },
      doc,
      stack,
      onSave: () => { savedCalls += 1; },
    });

    assert.ok(mCancel.element.querySelector('[data-device-profiles-section="true"]'));
    assert.equal(mCancel.element.querySelector('[data-profile-code="A4K9"]')?.textContent, 'A4K9');
    assert.equal((mCancel.element.textContent ?? '').includes('01950000-0000-7000-8000-000000000101'), false);

    // Suppression protégée par ConfirmDialog obligatoire
    const rowPc = mCancel.element.querySelector(`[data-device-profile-id="${profiles[1].deviceProfileId}"]`) as HTMLElement;
    (rowPc.querySelector('[data-profile-action="delete"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(deleted.length, 0);
    (doc.querySelector('[data-confirm-action="cancel"]') as unknown as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(deleted.length, 0);
    assert.ok(mCancel.element.querySelector(`[data-device-profile-id="${profiles[1].deviceProfileId}"]`));

    (rowPc.querySelector('[data-profile-action="delete"]') as HTMLElement).click();
    await flushMicrotasks();
    (doc.querySelector('[data-confirm-action="confirm"]') as unknown as HTMLElement).click();
    await flushMicrotasks();
    assert.deepEqual(deleted, [profiles[1].deviceProfileId]);
    assert.equal(mCancel.element.querySelector(`[data-device-profile-id="${profiles[1].deviceProfileId}"]`), null);

    const rowTab = mCancel.element.querySelector(`[data-device-profile-id="${profiles[2].deviceProfileId}"]`) as HTMLElement;
    (rowTab.querySelector('[data-profile-action="resume"]') as HTMLElement).click();
    await flushMicrotasks();
    // C4-7 : profiles[2] devient actif ; profiles[0] passe dans la liste des autres profils
    const rowPrev = mCancel.element.querySelector(`[data-device-profile-id="${profiles[0].deviceProfileId}"]`) as HTMLElement;
    assert.ok(rowPrev, 'Ancien profil actif déplacé dans Autres profils après Reprendre');
    (rowPrev.querySelector('[data-profile-action="copy"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.deepEqual(resumed, [profiles[2].deviceProfileId]);
    assert.deepEqual(copied, [profiles[0].deviceProfileId]);

    // Modification nom puis Annuler -> rollback A4
    const nameInput = mCancel.element.querySelector('input[name="device_profile_name"]') as HTMLInputElement;
    nameInput.value = 'Nom temporaire annulé';
    nameInput.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    const cancelBtn = Array.from(mCancel.element.querySelectorAll('.cami-modal-actions button')).find(
      (b) => b.textContent?.trim() === 'Annuler'
    ) as unknown as HTMLElement;
    cancelBtn.click();
    (doc.querySelector('[data-confirm-action="confirm"]') as unknown as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(mCancel.isOpen(), false);
    assert.equal(savedCalls, 0);
    assert.equal(renamed.length, 0);

    // 2. Négatif : nom vide / trop long bloque la sauvegarde + validation validée ensuite
    const mVal = openDeviceSettingsModal({
      settings: sampleDeviceSettings(false),
      diagnosticReport: sampleDiagReport(),
      deviceProfiles: {
        activeProfile: profiles[0],
        availableProfiles: [profiles[0]],
        onRenameProfile: (name) => { renamed.push(name); },
      },
      doc,
      stack,
      onSave: () => { savedCalls += 1; },
    });
    assert.ok(mVal.element.querySelector('[data-profile-list-empty="true"]'), 'Liste vide doit afficher état vide');

    const valInput = mVal.element.querySelector('input[name="device_profile_name"]') as HTMLInputElement;
    const saveBtn = mVal.element.querySelector('[data-action="save-device-settings"]') as HTMLElement;
    valInput.value = '   ';
    valInput.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    saveBtn.click();
    await flushMicrotasks();
    assert.equal(mVal.isOpen(), true);
    assert.equal(valInput.getAttribute('aria-invalid'), 'true');
    assert.equal(savedCalls, 0);

    valInput.value = 'X'.repeat(DEVICE_PROFILE_NAME_MAX_LEN + 1);
    valInput.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    saveBtn.click();
    await flushMicrotasks();
    assert.equal(mVal.isOpen(), true);
    assert.equal(savedCalls, 0);

    valInput.value = 'Salon principal';
    valInput.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    saveBtn.click();
    await flushMicrotasks();
    assert.equal(mVal.isOpen(), false);
    assert.equal(savedCalls, 1);
    assert.deepEqual(renamed, ['Salon principal']);

    // 3. unmount() sans fuite DOM ni mutation tardive
    const host = doc.createElement('div');
    const sec = createDeviceProfilesSection({ activeProfile: profiles[0], availableProfiles: profiles, doc, stack });
    sec.mount(host);
    assert.equal(host.children.length, 1);
    sec.unmount();
    assert.equal(host.children.length, 0);
    sec.updateProfiles(profiles[1], profiles);
    assert.equal(host.children.length, 0);

    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Lot 4.1d.7 — openDeviceProfileRecoveryModal : 3 choix, Escape, FocusTrap et rejet async', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    const profiles = sampleDeviceProfiles().slice(0, 2);
    const reasons: string[] = [];

    // 1. Escape ferme sans appeler de choix + FocusTrap actif
    const mEsc = openDeviceProfileRecoveryModal({
      profiles,
      doc,
      stack,
      onResumeProfile: () => { throw new Error('Inattendu'); },
      onCopyProfile: () => { throw new Error('Inattendu'); },
      onStartFreshProfile: () => { throw new Error('Inattendu'); },
      onClose: (r) => { reasons.push(r); },
    });
    assert.ok(mEsc.element.querySelector('.cami-device-profile-recovery-list'));
    assert.equal(mEsc.element.querySelectorAll('[data-recovery-profile-id]').length, 2);
    dispatchKey(harness.document, 'Tab');
    dispatchKey(harness.document, 'Escape');
    await flushMicrotasks();
    assert.equal(mEsc.isOpen(), false);
    assert.deepEqual(reasons, ['escape']);

    // 2. Rejet async garde ouverte et affiche erreur, puis Copie réussit et ferme
    let failResume = true;
    const copiedIds: string[] = [];
    const mAct = openDeviceProfileRecoveryModal({
      profiles,
      doc,
      stack,
      onResumeProfile: async () => {
        if (failResume) throw new Error('Stockage indisponible');
      },
      onCopyProfile: (id) => { copiedIds.push(id); },
      onStartFreshProfile: () => {},
    });
    const firstRow = mAct.element.querySelector(`[data-recovery-profile-id="${profiles[0].deviceProfileId}"]`) as HTMLElement;
    (firstRow.querySelector('[data-recovery-action="resume"]') as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(mAct.isOpen(), true);
    assert.equal(mAct.element.querySelector('[data-recovery-error="true"]')?.textContent, 'Stockage indisponible');

    failResume = false;
    (firstRow.querySelector('[data-recovery-action="copy"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.deepEqual(copiedIds, [profiles[0].deviceProfileId]);
    assert.equal(mAct.isOpen(), false);

    // 3. Liste vide -> message vide + Partir d un profil neuf
    let freshCount = 0;
    const mEmpty = openDeviceProfileRecoveryModal({
      profiles: [],
      doc,
      stack,
      onResumeProfile: () => {},
      onCopyProfile: () => {},
      onStartFreshProfile: () => { freshCount += 1; },
    });
    assert.ok(mEmpty.element.querySelector('[data-recovery-empty="true"]'));
    (mEmpty.element.querySelector('[data-recovery-action="fresh"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(freshCount, 1);
    assert.equal(mEmpty.isOpen(), false);
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Lot 4.1d.7 — Modale 1 Synchro : masquage onedrive/php_server Pass-Through, Auth vs Synchro & needsReconnectDrive', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });

    // 1. Transport hérité onedrive masqué du <select> mais préservé en Pass-Through
    let savedLegacy: GlobalAppPreferences | null = null;
    const mLegacy = openGlobalSettingsModal({
      profile: sampleProfile(),
      globalPrefs: { ...sampleGlobalPrefs(), syncTransport: 'onedrive' },
      doc,
      stack,
      onSave: (res) => { savedLegacy = res.globalPrefs; },
    });
    const sel = mLegacy.element.querySelector('select[name="sync_transport"]') as HTMLSelectElement;
    const optValues = Array.from(sel.querySelectorAll('option')).map((o) => o.getAttribute('value'));
    assert.deepEqual(optValues, ['none', 'local_folder', 'google_drive', 'android_saf']);
    assert.ok(mLegacy.element.querySelector('[data-sync-legacy-passthrough="onedrive"]'));
    (mLegacy.element.querySelector('[data-action="save-global-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal((savedLegacy as GlobalAppPreferences | null)?.syncTransport, 'onedrive');

    // 2. Négatif : needsReconnectDrive actif -> alerte Reconnecter Drive distincte Auth vs Synchro
    let reconnectCalls = 0;
    let disconnectCalls = 0;
    const mWarn = openGlobalSettingsModal({
      profile: sampleProfile(),
      globalPrefs: { ...sampleGlobalPrefs(), syncTransport: 'google_drive' },
      syncConnection: {
        authenticated: false,
        syncState: 'auth_expired',
        needsReconnectDrive: true,
        onReconnectGoogleDrive: () => { reconnectCalls += 1; },
        onDisconnectSync: () => { disconnectCalls += 1; },
      },
      doc,
      stack,
      onSave: () => {},
    });
    assert.ok(mWarn.element.querySelector('[data-sync-auth-status="disconnected"].cami-sync-status-card--warn'));
    assert.ok(mWarn.element.querySelector('[data-sync-state-status="auth_expired"].cami-sync-status-card--warn'));
    assert.equal(mWarn.element.querySelector('[data-sync-action="connect-drive"]'), null);
    assert.equal(mWarn.element.querySelector('[data-sync-action="sync-now"]'), null);
    (mWarn.element.querySelector('[data-sync-action="reconnect-drive"]') as HTMLElement).click();
    await flushMicrotasks();
    (mWarn.element.querySelector('[data-sync-action="disconnect"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(reconnectCalls, 1);
    assert.equal(disconnectCalls, 1);
    await mWarn.close('programmatic');

    // 3. Dossier local / SAF & Google Drive connecté -> boutons explicites
    let folderCalls = 0;
    let driveConnectCalls = 0;
    let syncNowCalls = 0;
    const mActions = openGlobalSettingsModal({
      profile: sampleProfile(),
      globalPrefs: { ...sampleGlobalPrefs(), syncTransport: 'local_folder' },
      syncConnection: {
        authenticated: false,
        syncState: 'idle',
        hasLocalFolderHandle: false,
        onChooseLocalFolder: () => { folderCalls += 1; },
        onConnectGoogleDrive: () => { driveConnectCalls += 1; },
        onSyncNow: () => { syncNowCalls += 1; },
      },
      doc,
      stack,
      onSave: () => {},
    });
    (mActions.element.querySelector('[data-sync-action="choose-local-folder"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(folderCalls, 1);
    const selAct = mActions.element.querySelector('select[name="sync_transport"]') as HTMLSelectElement;
    selAct.value = 'google_drive';
    selAct.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (mActions.element.querySelector('[data-sync-action="connect-drive"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(driveConnectCalls, 1);
    await mActions.close('programmatic');

    const mReady = openGlobalSettingsModal({
      profile: sampleProfile(),
      globalPrefs: { ...sampleGlobalPrefs(), syncTransport: 'google_drive' },
      syncConnection: {
        authenticated: true,
        accountLabel: 'alice@example.org',
        syncState: 'idle',
        lastSuccessAtMs: 1700000000000,
        onSyncNow: () => { syncNowCalls += 1; },
      },
      doc,
      stack,
      onSave: () => {},
    });
    assert.ok(mReady.element.querySelector('[data-sync-auth-status="authenticated"]')?.textContent?.includes('alice@example.org'));
    (mReady.element.querySelector('[data-sync-action="sync-now"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(syncNowCalls, 1);
    await mReady.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});
