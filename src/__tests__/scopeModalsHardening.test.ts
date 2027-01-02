/**
 * @file src/__tests__/scopeModalsHardening.test.ts
 * @description Suite sœur de `scopeModals.test.ts` (Prompt 11 — `Q2`, `Q19`, `Q20`, `Q22`,
 *   `C2-1`, `C4-3`, `C4-4`, `C4-5`, `C4-7`, `C4-17`, `C4-18`, `C5-10`) :
 *   - Modale 1 : frontière Global (`showUnsecuredBadge`), masquage Pass-Through (`Q19`), preset *Épuré*,
 *     catalogue dynamique (`C4-18`), rejet/`false` `onSave` (`C4-3`).
 *   - Modale 2 : thème indépendant par appareil (`Q20`), aperçu `density`/`theme` sans `localStorage` (`C4-7`),
 *     aide `Q2` Ligne 2, masquage Calendrier Mensuel (`Q19`), resync profil repris/copié (`C4-7`),
 *     boutons Diagnostic MAJ/Cache (`Q22` / `C5-10`).
 *   - Modale 4 : CRUD complet 4 onglets, multi-affiliations N-à-N, `user_relations[]`, listes partagées,
 *     garde `isDirty` (`C4-4`) et zéro fallback d'ID factice `pp-*`/`pl-*` (`C4-3`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { UserProfile } from '../contracts/extensibility.ts';
import type { DeviceProfileEntry, LocalDeviceSettings } from '../contracts/store.ts';
import type { AnonymizedDiagnosticReport } from '../contracts/workers.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  computeEpurePinnedActionIds,
  openDeviceSettingsModal,
  openGlobalSettingsModal,
  type GlobalAppPreferences,
  type MenuActionDescriptor,
} from '../ui-kit/modalsGlobalAndDevice.ts';
import {
  openSharedCatalogsModal,
  type SharedCatalogListsPayload,
} from '../ui-kit/modalsCarnetAndShared.ts';

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function sampleProfile(): UserProfile {
  return {
    userId: '01950000-0000-7000-8000-000000000001',
    displayName: 'Alice',
    email: 'alice@example.org',
    icsOwnCalendarTarget: 'agenda@example.org',
    icsPreferLocalOpen: false,
    role: 'admin',
    locale: 'fr',
    allowedAppMode: 'simple',
    defaultPublicCarnetAccess: 'read',
    canCreatePrivateCarnet: true,
    canShareOwnCarnet: true,
    canCreatePublicCarnet: true,
    menuPrefs: {
      preset: 'complet',
      pinnedActionIds: ['new_element', 'display_filters', 'tools', 'trash', 'print'],
      actionOrder: [],
    },
  };
}

function sampleGlobalPrefs(): GlobalAppPreferences {
  return {
    showUnsecuredBadge: true,
    theme: 'dark',
    rootFolderName: 'Cami-le-Carmalin',
    syncTransport: 'none',
    syncHeartbeatSeconds: 45,
    maxLocalBackups: 7,
    vaultAutoLockMinutes: 20,
  };
}

function sampleDeviceSettings(): LocalDeviceSettings {
  return {
    deviceId: '01950000-0000-7000-8000-000000000099',
    activeUserId: null,
    theme: 'dark',
    density: 'normal',
    zoomPrefs: { dataScalePct: 100, uiScalePct: 100, pinchEnabled: true },
    buttonLabelMode: 'icon_text',
    showUnsecuredBadge: true,
    calendarMonthPrefs: { heightMode: 'weighted_month', maxItemsPerCell: 6 },
    devMode: false,
    devTierSim: null,
    trashSnoozeUntilMs: null,
    sensorConsents: {},
    mapProvider: 'openstreetmap',
    interactiveEntitiesHeuristicEnabled: true,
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
    counts: { carnets: 1, records: 5, links: 1, mediaBlobs: 0 },
    recentErrors: [],
  };
}

function installLocalStorageSpy(): {
  writes: Array<[string, string]>;
  restore(): void;
} {
  const writes: Array<[string, string]> = [];
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        writes.push([k, v]);
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    },
  });
  return {
    writes,
    restore() {
      if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    },
  };
}

test('Prompt 11 Modale 1 — Q19 Pass-Through, Q20 showUnsecuredBadge, preset Épuré, catalogue dynamique & C4-3 onSave', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });

    // 1. Masquage strict Q19 + absence thème Q20 + zéro brique optionnelle codée en dur C4-18
    let saved: { profile: UserProfile; globalPrefs: GlobalAppPreferences } | null = null;
    const m1 = openGlobalSettingsModal({
      profile: sampleProfile(),
      globalPrefs: sampleGlobalPrefs(),
      doc,
      stack,
      onSave: (res) => { saved = res; },
    });
    assert.equal(m1.element.querySelectorAll('[data-theme-choice]').length, 0, 'Thème retiré de Modale 1 (Q20)');
    for (const hiddenName of ['ics_target', 'ics_prefer_local', 'sync_heartbeat', 'max_local_backups', 'vault_autolock']) {
      assert.equal(m1.element.querySelector(`[name="${hiddenName}"]`), null, `${hiddenName} masqué (Q19)`);
    }
    assert.equal(m1.element.querySelector('[data-menu-order-id="show_recurrences"]'), null, 'Zéro show_recurrences codé en dur');
    assert.equal(m1.element.querySelector('[data-menu-order-id="vault_lock"]'), null, 'Zéro vault_lock codé en dur');

    // Preset Épuré -> pinnedActionIds non vide et uniquement actions socles verrouillées
    const presetSel = m1.element.querySelector('select[name="menu_preset"]') as HTMLSelectElement;
    presetSel.value = 'epure';
    presetSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    // Bascule showUnsecuredBadge (Global Q20) + modification email sans écraser icsOwnCalendarTarget
    const badgeToggle = m1.element.querySelector('input[name="show_unsecured_badge"]') as HTMLInputElement;
    assert.ok(badgeToggle, 'showUnsecuredBadge déplacé en Modale 1 (Q20)');
    badgeToggle.checked = false;
    badgeToggle.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    const emailInput = m1.element.querySelector('input[name="email"]') as HTMLInputElement;
    emailInput.value = 'nouvel@example.org';
    emailInput.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);

    (m1.element.querySelector('[data-action="save-global-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    assert.equal(m1.isOpen(), false);
    const out = saved as { profile: UserProfile; globalPrefs: GlobalAppPreferences } | null;
    assert.ok(out);
    assert.equal(out.globalPrefs.showUnsecuredBadge, false);
    assert.equal(out.globalPrefs.theme, 'dark', 'theme Pass-Through préservé');
    assert.equal(out.globalPrefs.syncHeartbeatSeconds, 45, 'syncHeartbeatSeconds Pass-Through');
    assert.equal(out.globalPrefs.maxLocalBackups, 7, 'maxLocalBackups Pass-Through');
    assert.equal(out.globalPrefs.vaultAutoLockMinutes, 20, 'vaultAutoLockMinutes Pass-Through');
    assert.equal(out.profile.icsOwnCalendarTarget, 'agenda@example.org', 'icsOwnCalendarTarget Pass-Through');
    assert.equal(out.profile.icsPreferLocalOpen, false, 'icsPreferLocalOpen Pass-Through');
    assert.deepEqual(out.profile.menuPrefs.pinnedActionIds, ['new_element', 'display_filters', 'tools', 'trash']);

    // 2. Catalogue dynamique availableMenuActions (C4-18) + computeEpurePinnedActionIds
    const customCatalog: MenuActionDescriptor[] = [
      { id: 'act_alpha', label: 'Alpha', locked: true },
      { id: 'act_beta', label: 'Beta', locked: false },
    ];
    assert.deepEqual(computeEpurePinnedActionIds(customCatalog), ['act_alpha']);
    const mDyn = openGlobalSettingsModal({
      profile: sampleProfile(),
      globalPrefs: sampleGlobalPrefs(),
      availableMenuActions: customCatalog,
      doc,
      stack,
      onSave: () => {},
    });
    const dynIds = Array.from(mDyn.element.querySelectorAll('[data-menu-order-id]')).map((el) => el.getAttribute('data-menu-order-id'));
    assert.deepEqual(dynIds, ['act_alpha', 'act_beta']);
    await mDyn.close('programmatic');

    // 3. Négatifs C4-3 : onSave retournant false ET onSave rejeté gardent la modale ouverte + erreur inline
    for (const mode of ['false', 'reject'] as const) {
      const mErr = openGlobalSettingsModal({
        profile: sampleProfile(),
        globalPrefs: sampleGlobalPrefs(),
        doc,
        stack,
        onSave: async () => {
          if (mode === 'false') return false;
          throw new Error('Écriture refusée');
        },
      });
      (mErr.element.querySelector('[data-action="save-global-settings"]') as HTMLElement).click();
      await flushMicrotasks();
      await flushMicrotasks();
      assert.equal(mErr.isOpen(), true, `Modale 1 reste ouverte sur ${mode}`);
      const errEl = mErr.element.querySelector('[data-save-error="true"]') as HTMLElement;
      assert.equal(errEl.hasAttribute('hidden'), false, `Erreur inline visible sur ${mode}`);
      if (mode === 'reject') assert.equal(errEl.textContent, 'Écriture refusée');
      await mErr.close('programmatic');
    }

    stack.dispose();
  } finally {
    harness.cleanup();
  }
});

test('Prompt 11 Modale 2 — Thème appareil sans localStorage (Q20/C4-7), aide Q2, masquage Q19, profil repris & Diagnostic Q22', async () => {
  const harness = installDomHarness();
  const lsSpy = installLocalStorageSpy();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });

    // 1. Annuler après aperçu density & theme : ZERO écriture localStorage + DOM restauré
    doc.documentElement.setAttribute('data-theme', 'dark');
    doc.documentElement.setAttribute('data-density', 'normal');
    const mPreview = openDeviceSettingsModal({
      settings: sampleDeviceSettings(),
      diagnosticReport: sampleDiagReport(),
      doc,
      stack,
      onSave: () => {},
    });
    assert.equal(mPreview.element.querySelector('input[name="show_unsecured_badge"]'), null, 'showUnsecuredBadge retiré Modale 2 (Q20)');
    assert.equal(mPreview.element.querySelector('select[name="calendar_height_mode"]'), null, 'Calendrier mensuel masqué (Q19)');
    assert.equal(mPreview.element.querySelector('input[name="calendar_max_items"]'), null, 'Plafond calendrier masqué (Q19)');
    const labelHelp = mPreview.element.querySelector('select[name="button_label_mode"]')?.closest('.cami-field')?.querySelector('.cami-field-help')?.textContent ?? '';
    assert.ok(labelHelp.includes('Ligne 2') && labelHelp.includes('infobulle'), 'Aide Q2 présente sur button_label_mode');

    (mPreview.element.querySelector('[data-theme-choice="forest"]') as HTMLElement).click();
    const densSel = mPreview.element.querySelector('select[name="density"]') as HTMLSelectElement;
    densSel.value = 'compact';
    densSel.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(doc.documentElement.getAttribute('data-theme'), 'forest');
    assert.equal(doc.documentElement.getAttribute('data-density'), 'compact');
    assert.equal(lsSpy.writes.length, 0, 'Aperçu theme/density ne doit pas écrire dans localStorage');

    const closeP = mPreview.close('close_button');
    (harness.document.querySelector('[data-confirm-action="confirm"]') as unknown as HTMLElement).click();
    assert.equal(await closeP, true);
    assert.equal(doc.documentElement.getAttribute('data-theme'), 'dark', 'Thème restauré à l annulation');
    assert.equal(doc.documentElement.getAttribute('data-density'), 'normal', 'Densité restaurée à l annulation');
    assert.equal(lsSpy.writes.length, 0, 'Annulation ne doit rien persister en localStorage');

    // 2. Resync draft & contrôles après Reprendre un profil appareil (C4-7)
    const pActive: DeviceProfileEntry = {
      deviceProfileId: '01950000-0000-7000-8000-000000000101',
      shortCode: 'AB12',
      deviceName: 'PC Bureau',
      updatedAtMs: 1700000000000,
      prefs: { theme: 'dark', density: 'normal', buttonLabelMode: 'icon_text' },
    };
    const pOther: DeviceProfileEntry = {
      deviceProfileId: '01950000-0000-7000-8000-000000000102',
      shortCode: 'CD34',
      deviceName: 'Tablette Salon',
      updatedAtMs: 1700000001000,
      prefs: {
        theme: 'leger',
        density: 'comfort',
        buttonLabelMode: 'icon_only',
        zoomPrefs: { dataScalePct: 120, uiScalePct: 110, pinchEnabled: false },
      },
    };
    let savedAfterResume: LocalDeviceSettings | null = null;
    const mProf = openDeviceSettingsModal({
      settings: sampleDeviceSettings(),
      diagnosticReport: sampleDiagReport(),
      doc,
      stack,
      deviceProfiles: {
        activeProfile: pActive,
        availableProfiles: [pActive, pOther],
        onResumeProfile: async () => pOther,
        onReloadProfiles: async () => ({ activeProfile: pOther, availableProfiles: [pActive, pOther] }),
      },
      onSave: (next) => { savedAfterResume = next; },
    });
    const resumeBtn = mProf.element.querySelector(`[data-device-profile-id="${pOther.deviceProfileId}"] [data-profile-action="resume"]`) as HTMLElement;
    resumeBtn.click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal((mProf.element.querySelector('select[name="density"]') as HTMLSelectElement).value, 'comfort');
    assert.equal((mProf.element.querySelector('select[name="button_label_mode"]') as HTMLSelectElement).value, 'icon_only');
    assert.equal(doc.documentElement.getAttribute('data-theme'), 'leger');

    (mProf.element.querySelector('[data-action="save-device-settings"]') as HTMLElement).click();
    await flushMicrotasks();
    const afterRes = savedAfterResume as LocalDeviceSettings | null;
    assert.equal(afterRes?.theme, 'leger');
    assert.equal(afterRes?.density, 'comfort');
    assert.equal(afterRes?.buttonLabelMode, 'icon_only');
    assert.deepEqual(afterRes?.zoomPrefs, { dataScalePct: 120, uiScalePct: 110, pinchEnabled: false });

    // 3. Diagnostic Q22 / C5-10 : Vérifier MAJ & Vider cache applicatif
    let checkCalls = 0;
    let clearCalls = 0;
    const mDiag = openDeviceSettingsModal({
      settings: sampleDeviceSettings(),
      diagnosticReport: sampleDiagReport(),
      doc,
      stack,
      onCheckPwaUpdate: async () => {
        checkCalls += 1;
        return 'update_available' as const;
      },
      onClearAppCache: async () => {
        clearCalls += 1;
        return true;
      },
      onSave: () => {},
    });
    (mDiag.element.querySelector('[data-action="check-pwa-updates"]') as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(checkCalls, 1);
    const statusEl = mDiag.element.querySelector('[data-diagnostic-status="true"]') as HTMLElement;
    assert.equal(statusEl.hasAttribute('hidden'), false);
    assert.ok((statusEl.textContent ?? '').includes('nouvelle version'));

    (mDiag.element.querySelector('[data-action="clear-app-cache"]') as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(clearCalls, 1);
    assert.ok((statusEl.textContent ?? '').includes('OPFS'));

    await mDiag.close('programmatic');
    stack.dispose();
  } finally {
    lsSpy.restore();
    harness.cleanup();
  }
});

test('Prompt 11 Modale 4 — CRUD 4 onglets, multi-affiliations N-à-N, user_relations[], listes, isDirty & zéro ID factice', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ win: harness.window as unknown as Window, doc });
    const entA = '01950000-0000-7000-8000-000000000201';
    const entB = '01950000-0000-7000-8000-000000000202';
    const pers1 = '01950000-0000-7000-8000-000000000301';

    let rejectNext = false;
    let lastUpdatedPerson: { id: string; affIds: string[]; relCount: number } | null = null;
    let deletedPersonId: string | null = null;
    let lastLists: SharedCatalogListsPayload | null = null;
    let failLists = false;

    const modal = openSharedCatalogsModal({
      catalogs: {
        physicalPersons: [],
        legalEntities: [
          { id: entA, facet: { legalName: 'Atelier Alpha' } },
          { id: entB, facet: { legalName: 'Studio Beta' } },
        ],
        carnetCategories: ['Perso'],
        icsRecipients: ['equipe@ex.fr'],
        actorRoleTypes: ['Client'],
        userRoles: ['Membre'],
        places: ['Paris'],
      },
      doc,
      stack,
      onAddPhysicalPerson: async () => {
        if (rejectNext) throw new Error('Stockage verrouillé');
        return pers1;
      },
      onUpdatePhysicalPerson: async (id, facet, affIds) => {
        lastUpdatedPerson = { id, affIds, relCount: facet.userRelations?.length ?? 0 };
        return true;
      },
      onDeletePhysicalPerson: async (id) => {
        deletedPersonId = id;
        return true;
      },
      onUpdateSharedLists: async (next) => {
        if (failLists) return false;
        lastLists = next;
        return true;
      },
    });

    // 1. 4 onglets exacts
    const tabs = Array.from(modal.element.querySelectorAll('[role="tab"]')).map((el) => el.getAttribute('data-tab-id'));
    assert.deepEqual(tabs, ['person_physical', 'person_legal', 'carnet_categories', 'ics_recipients']);

    // 2. Négatif C4-3 : rejet onAddPhysicalPerson -> zéro ligne fantôme pp-*, erreur visible, modale ouverte
    rejectNext = true;
    const pf = modal.element.querySelector('input[name="phys_first"]') as HTMLInputElement;
    pf.value = 'Fantome';
    (modal.element.querySelector('[data-action="add-physical-person"]') as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(modal.isOpen(), true);
    assert.equal(modal.element.querySelector('[data-catalog-list="person_physical"] [data-catalog-item-id]'), null, 'Zéro ligne fantôme');
    const errEl = modal.element.querySelector('[data-catalog-error="true"]') as HTMLElement;
    assert.equal(errEl.hasAttribute('hidden'), false);
    assert.ok((errEl.textContent ?? '').includes('verrouillé'));

    // 3. Garde isDirty actif car champ saisi non enregistré
    const dirtyClose = modal.close('close_button');
    const dirtyDlg = harness.document.querySelector('[data-confirm-dialog="true"]') as unknown as HTMLElement;
    assert.ok(dirtyDlg, 'Garde isDirty doit déclencher ConfirmDialog');
    (dirtyDlg.querySelector('[data-confirm-action="cancel"]') as unknown as HTMLElement).click();
    assert.equal(await dirtyClose, false);

    // 4. Ajout réussi avec multi-affiliations N-à-N (entA + entB) + user_relations[]
    rejectNext = false;
    pf.value = 'Nadia';
    for (const eid of [entA, entB]) {
      const cb = modal.element.querySelector(`input[data-affiliation-checkbox="${eid}"]`) as HTMLInputElement;
      cb.checked = true;
      cb.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    }
    const relInput = modal.element.querySelector('input[name="phys_rel_label"]') as HTMLInputElement;
    relInput.value = 'Conseillère';
    (modal.element.querySelector('[data-user-relations-editor="phys"] [data-action="add-user-relation"]') as HTMLElement).click();
    (modal.element.querySelector('[data-action="add-physical-person"]') as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.ok(modal.element.querySelector(`[data-catalog-item-id="${pers1}"]`));
    const legalText = modal.element.querySelector('[data-catalog-list="person_legal"]')?.textContent ?? '';
    assert.ok(legalText.includes('1 affilié(s)'), 'Affiliation miroir sur les 2 entités');

    // 5. Modifier & Supprimer Personne physique (ConfirmDialog)
    (modal.element.querySelector(`[data-catalog-item-id="${pers1}"] [data-action="edit-physical-person"]`) as HTMLElement).click();
    const cbB = modal.element.querySelector(`input[data-affiliation-checkbox="${entB}"]`) as HTMLInputElement;
    cbB.checked = false;
    cbB.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    (modal.element.querySelector('[data-action="add-physical-person"]') as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.deepEqual(lastUpdatedPerson, { id: pers1, affIds: [entA], relCount: 1 });

    (modal.element.querySelector(`[data-catalog-item-id="${pers1}"] [data-action="delete-physical-person"]`) as HTMLElement).click();
    (harness.document.querySelector('[data-confirm-action="confirm"]') as unknown as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(deletedPersonId, pers1);
    assert.equal(modal.element.querySelector(`[data-catalog-item-id="${pers1}"]`), null);

    // 6. Listes partagées CRUD + rollback si retour false
    const placeInput = modal.element.querySelector('input[name="new_place"]') as HTMLInputElement;
    placeInput.value = 'Lyon';
    failLists = true;
    (modal.element.querySelector('[data-action="add-place"]') as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal((modal.element.querySelector('[data-shared-list="places"]')?.textContent ?? '').includes('Lyon'), false, 'Rollback sur échec');

    failLists = false;
    (modal.element.querySelector('[data-action="add-place"]') as HTMLElement).click();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.ok((modal.element.querySelector('[data-shared-list="places"]')?.textContent ?? '').includes('Lyon'));
    assert.deepEqual((lastLists as SharedCatalogListsPayload | null)?.places, ['Paris', 'Lyon']);

    await modal.close('programmatic');
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});
