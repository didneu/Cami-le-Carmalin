/**
 * @file src/__tests__/kernelFoundation.test.ts
 * @description Tests unitaires du socle Micro-Noyau (Lot 3.3.5) :
 *   `ProgressBus`, `EntitlementGate` et `UserContext` (incluant compatibilité
 *   `ProgressFeedbackController.attachBus` et les 3 catégories de tests négatifs).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { ProgressEvent } from '../contracts/commands.ts';
import type { LicensePayload } from '../contracts/entitlements.ts';
import type { CarnetAccessRule, UserProfile } from '../contracts/extensibility.ts';
import { ALWAYS_ACTIVE_BRIQUE_IDS } from '../compute/moduleKeyUtils.ts';
import { isValidUuidV7 } from '../compute/uuidv7.ts';
import { bridgeWorkerProgress, createProgressBus } from '../kernel/progressBus.ts';
import { createEntitlementGate, normalizeTemplateCapability } from '../kernel/entitlementGate.ts';
import {
  createDefaultSoloAdminProfile,
  createUserContext,
  normalizeUserProfile,
} from '../kernel/userContext.ts';
import { createProgressFeedback } from '../ui-kit/progressFeedback.ts';
import { installDomHarness } from './helpers/domTestHarness.ts';

test('ProgressBus — cycle start -> emit -> complete, bornage [0, 100], monotonie et mode indeterminate', () => {
  const bus = createProgressBus();
  const snapshots: Array<readonly ProgressEvent[]> = [];
  const unsub = bus.subscribe((events) => snapshots.push(events));

  const handle = bus.start({
    source: 'data_worker',
    presentation: 'panel',
    phaseMode: 'determinate',
    labelKey: 'progress.sync_running',
    cancellable: true,
  });
  assert.equal(isValidUuidV7(handle.operationId), true);
  assert.equal(handle.signal.aborted, false);
  assert.equal(bus.getActiveOperations().length, 1);
  assert.equal(bus.getActiveOperations()[0].percent, 0);

  bus.emit({
    operationId: handle.operationId, source: 'data_worker', presentation: 'panel',
    phaseMode: 'determinate', labelKey: 'progress.sync_running', percent: 145, cancellable: true,
  });
  assert.equal(bus.getActiveOperations()[0].percent, 100);

  bus.emit({
    operationId: handle.operationId, source: 'data_worker', presentation: 'panel',
    phaseMode: 'determinate', labelKey: 'progress.sync_running', percent: 42, cancellable: true,
  });
  assert.equal(bus.getActiveOperations()[0].percent, 100);

  bus.complete(handle.operationId);
  assert.equal(bus.getActiveOperations().length, 0);
  const terminalSnap = snapshots[snapshots.length - 1];
  assert.equal(terminalSnap.length, 1);
  assert.equal(terminalSnap[0].done, true);
  assert.equal(terminalSnap[0].percent, 100);

  const indet = bus.start({
    operationId: 'op-indet-1', source: 'compute_worker', presentation: 'thin_bar',
    phaseMode: 'indeterminate', labelKey: 'progress.connecting', cancellable: false,
  });
  assert.equal(bus.getActiveOperations()[0].percent, undefined);
  bus.emit({
    operationId: indet.operationId, source: 'compute_worker', presentation: 'thin_bar',
    phaseMode: 'indeterminate', labelKey: 'progress.connecting', percent: 55, cancellable: false,
  });
  assert.equal(bus.getActiveOperations()[0].percent, undefined);

  bus.complete(indet.operationId);
  unsub();
  bus.dispose();
});

test('ProgressBus — cancel(), AbortSignal, onCancel, opérations non annulables et tests négatifs', () => {
  const bus = createProgressBus();
  let onCancelCalls = 0;
  let abortedObserved = false;

  const cancellable = bus.start({
    operationId: 'op-cancel-ok', source: 'kernel', presentation: 'panel',
    phaseMode: 'determinate', labelKey: 'progress.export_zip', cancellable: true,
    onCancel: () => { onCancelCalls += 1; },
  });
  cancellable.signal.addEventListener('abort', () => { abortedObserved = true; });

  const nonCancellable = bus.start({
    operationId: 'op-cancel-no', source: 'data_worker', presentation: 'thin_bar',
    phaseMode: 'indeterminate', labelKey: 'progress.migration', cancellable: false,
  });

  assert.equal(bus.cancel('op-inexistante'), false);
  assert.equal(bus.cancel(nonCancellable.operationId), false);
  assert.equal(nonCancellable.signal.aborted, false);
  assert.equal(bus.getActiveOperations().length, 2);

  assert.equal(bus.cancel(cancellable.operationId), true);
  assert.equal(abortedObserved, true);
  assert.equal(cancellable.signal.aborted, true);
  assert.equal(onCancelCalls, 1);
  assert.equal(bus.cancel(cancellable.operationId), false);
  assert.equal(bus.getActiveOperations().length, 1);

  bus.complete('op-inconnue');
  bus.emit({
    operationId: '   ', source: 'kernel', presentation: 'thin_bar',
    phaseMode: 'indeterminate', labelKey: 'progress.noop', cancellable: false,
  });
  assert.equal(bus.getActiveOperations().length, 1);

  bus.dispose();
  assert.equal(bus.isDisposed(), true);
  assert.equal(nonCancellable.signal.aborted, true);
  assert.equal(bus.getActiveOperations().length, 0);
  assert.equal(bus.cancel('op-cancel-no'), false);

  const afterDispose = bus.start({
    source: 'kernel', presentation: 'thin_bar', phaseMode: 'determinate',
    labelKey: 'progress.after_dispose', cancellable: true,
  });
  assert.equal(afterDispose.signal.aborted, true);
  assert.equal(bus.getActiveOperations().length, 0);
});

test('ProgressBus — bridgeWorkerProgress sans fuite et compatibilité ProgressFeedbackController.attachBus', () => {
  const bus = createProgressBus();
  const workerListeners = new Set<(ev: ProgressEvent) => void>();
  const mockOnProgress = (fn: (ev: ProgressEvent) => void): (() => void) => {
    workerListeners.add(fn);
    return () => workerListeners.delete(fn);
  };

  const unbridge = bridgeWorkerProgress(bus, mockOnProgress);
  assert.equal(workerListeners.size, 1);

  for (const fn of workerListeners) {
    fn({
      operationId: 'worker-op-1', source: 'compute_worker', presentation: 'panel',
      phaseMode: 'determinate', labelKey: 'progress.dedup', percent: 65, cancellable: false,
    });
  }
  assert.equal(bus.getActiveOperations().length, 1);
  assert.equal(bus.getActiveOperations()[0].percent, 65);

  unbridge();
  unbridge();
  assert.equal(workerListeners.size, 0);

  const harness = installDomHarness();
  try {
    let clock = 1000;
    const ctrl = createProgressFeedback({ doc: harness.document as unknown as Document, now: () => clock });
    ctrl.mount(harness.document.body as unknown as HTMLElement);
    const detach = ctrl.attachBus(bus);

    const h = bus.start({
      operationId: 'ui-op-1', source: 'data_worker', presentation: 'panel',
      phaseMode: 'determinate', labelKey: 'action.save', cancellable: true,
    });
    clock += 300;
    bus.emit({
      operationId: h.operationId, source: 'data_worker', presentation: 'panel',
      phaseMode: 'determinate', labelKey: 'action.save', percent: 80, cancellable: true,
    });
    assert.ok(ctrl.element.querySelector('[data-operation-id="ui-op-1"]'));

    bus.complete(h.operationId);
    detach();
    ctrl.unmount();
  } finally {
    bus.dispose();
    harness.cleanup();
  }
});

test('EntitlementGate — mode dev_unrestricted et simulateur 4 étages + wildcards', () => {
  const gate = createEntitlementGate();
  assert.equal(gate.getSnapshot().mode, 'dev_unrestricted');
  assert.equal(gate.can('feature:mode_expert'), true);
  assert.equal(gate.can('template:31'), true);
  assert.equal(gate.can('service:ai_assistant'), true);
  assert.equal(gate.quota('max_carnets'), null);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('31'), false);

  gate.setDevSimulatedTier('gratuit');
  assert.equal(gate.getSnapshot().activeTier, 'gratuit');
  assert.equal(gate.can('template:1'), true);
  assert.equal(gate.can('template:31'), false);
  assert.equal(gate.can('feature:mode_expert'), false);
  assert.equal(gate.can('feature:ai_assistant'), false);
  assert.equal(gate.quota('max_carnets'), 3);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('1'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('31'), true);

  gate.setDevSimulatedTier('plus');
  assert.equal(gate.can('template:29'), true);
  assert.equal(gate.can('template:31'), false);
  assert.equal(gate.can('view:kanban'), true);
  assert.equal(gate.can('feature:vault_global'), true);
  assert.equal(gate.quota('max_carnets'), 15);

  gate.setDevSimulatedTier('complet');
  assert.equal(gate.can('template:58'), true);
  assert.equal(gate.can('brique:finance'), true);
  assert.equal(gate.can('feature:multi_user'), true);
  assert.equal(gate.can('feature:mode_expert'), false);
  assert.equal(gate.can('feature:multitable_studio'), false);
  assert.equal(gate.quota('max_carnets'), 50);

  gate.setDevSimulatedTier('expert');
  assert.equal(gate.can('feature:mode_expert'), true);
  assert.equal(gate.can('feature:multitable_studio'), true);
  assert.equal(gate.can('feature:ai_assistant'), true);
  assert.equal(gate.can('service:managed_sync'), true);
  assert.equal(gate.can('service:ai_assistant'), true);
  assert.equal(gate.quota('max_carnets'), null);

  gate.setDevSimulatedTier(null);
  assert.equal(gate.getSnapshot().mode, 'dev_unrestricted');
  assert.equal(gate.isCarnetReadOnlyByEntitlement('31'), false);
});

test('EntitlementGate — applyLicensePayload (actif, grâce, expiré) et downgraded_readonly', () => {
  const gate = createEntitlementGate();
  const events: string[] = [];
  const unsub = gate.subscribe((snap) => events.push(snap.mode));

  const payload: LicensePayload = {
    licenseId: 'lic-001', tier: 'complet',
    capabilities: ['template:*', 'brique:*', 'view:*', 'feature:ai_assistant'],
    quotas: { max_carnets: 40 },
    issuedAtMs: 1_000, expiresAtMs: 10_000, graceUntilMs: 15_000,
    signatureB64: 'sig-placeholder', keyVersion: 1,
  };

  gate.applyLicensePayload(payload, 5_000);
  assert.equal(gate.getSnapshot().mode, 'licensed');
  assert.equal(gate.getSnapshot().inGracePeriod, false);
  assert.equal(gate.can('feature:ai_assistant'), true);
  assert.equal(gate.quota('max_carnets'), 40);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('31'), false);

  gate.applyLicensePayload(payload, 12_000);
  assert.equal(gate.getSnapshot().mode, 'licensed');
  assert.equal(gate.getSnapshot().inGracePeriod, true);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('31'), false);

  gate.applyLicensePayload(payload, 20_000);
  assert.equal(gate.getSnapshot().mode, 'downgraded_readonly');
  assert.equal(gate.isCarnetReadOnlyByEntitlement('1'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('template:1'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('14'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('31'), true);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('template:31'), true);
  assert.equal(gate.can('feature:ai_assistant'), false);

  gate.setMode('trial');
  assert.equal(gate.getSnapshot().mode, 'trial');
  gate.setMode('downgraded_readonly');
  assert.equal(gate.isCarnetReadOnlyByEntitlement('1'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('31'), true);

  gate.applyLicensePayload(null);
  assert.equal(gate.getSnapshot().mode, 'dev_unrestricted');
  unsub();
  assert.equal(events.length >= 6, true);
});

test('EntitlementGate (I.5 & E.2) — résolution tolérante templates, parité #1, Option M1 et règle feature:no_ads', () => {
  const gate = createEntitlementGate();
  assert.equal(normalizeTemplateCapability('01-carnet-echeances'), 'template:01-carnet-echeances');
  assert.equal(normalizeTemplateCapability('template:1'), 'template:1');
  assert.equal(gate.can('feature:no_ads'), true);

  // Étage Gratuit : Carnet #1 jamais verrouillé quel que soit le format d'ID
  gate.setDevSimulatedTier('gratuit');
  assert.equal(gate.isCarnetReadOnlyByEntitlement('01-carnet-echeances'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('template:01-carnet-echeances'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('1'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('template:1'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('02-courses'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('14-notes'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('31-facturation'), true);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('template:31-facturation'), true);
  assert.equal(gate.can('template:01-carnet-echeances'), true);

  // Parité #1 : 12 alwaysActive + 6 pré-cochées + etats_personnalises + 8 vues anglaises canoniques
  assert.equal(ALWAYS_ACTIVE_BRIQUE_IDS.length, 12);
  for (const id of ALWAYS_ACTIVE_BRIQUE_IDS) {
    assert.equal(gate.can(`brique:${id}`), true, `alwaysActive manquant en gratuit : ${id}`);
  }
  for (const id of ['priorites', 'categories', 'recurrences', 'durees', 'rappels', 'etiquettes', 'etats_personnalises']) {
    assert.equal(gate.can(`brique:${id}`), true, `brique #1 manquante en gratuit : ${id}`);
  }
  for (const viewId of [
    'view:list', 'view:calendar-day', 'view:calendar-week', 'view:calendar-month',
    'view:calendar-year', 'view:kanban', 'view:gallery', 'view:table',
  ] as const) {
    assert.equal(gate.can(viewId), true, `vue gratuite manquante : ${viewId}`);
  }

  // Option M1 : résolution parseBriqueModuleKey() sur instance multi-instance
  const instanceUuid = '01950000-0000-7000-8000-000000000099';
  assert.equal(gate.can(`brique:etats_personnalises:${instanceUuid}`), true);
  assert.equal(gate.can(`brique:etiquettes:${instanceUuid}`), true);
  assert.equal(gate.can(`brique:finance:${instanceUuid}`), false);

  // E.2 : feature:no_ads strictement retirée en gratuit, trial et downgraded_readonly
  assert.equal(gate.can('feature:no_ads'), false);
  assert.equal(gate.getSnapshot().capabilities.includes('feature:no_ads'), false);

  for (const paidTier of ['plus', 'complet', 'expert'] as const) {
    gate.setDevSimulatedTier(paidTier);
    assert.equal(gate.can('feature:no_ads'), true, `feature:no_ads attendue sur ${paidTier}`);
    assert.equal(gate.getSnapshot().capabilities.includes('feature:no_ads'), true);
  }
  assert.equal(gate.can(`brique:finance:${instanceUuid}`), true);

  // Mode trial : même sur un profil complet/licence avec feature:no_ads ou feature:*, feature:no_ads est retirée
  gate.setDevSimulatedTier(null);
  gate.setMode('trial');
  assert.equal(gate.can('feature:no_ads'), false);
  assert.equal(gate.getSnapshot().capabilities.includes('feature:no_ads'), false);

  const paidWithNoAds: LicensePayload = {
    licenseId: 'lic-e2', tier: 'complet',
    capabilities: ['template:*', 'brique:*', 'view:*', 'feature:no_ads'],
    quotas: { max_carnets: 50 },
    issuedAtMs: 1_000, expiresAtMs: null, graceUntilMs: null,
    signatureB64: 'sig', keyVersion: 1,
  };
  gate.applyLicensePayload(paidWithNoAds, 2_000);
  assert.equal(gate.can('feature:no_ads'), true);
  gate.setMode('trial');
  assert.equal(gate.can('feature:no_ads'), false);
  assert.equal(gate.getSnapshot().capabilities.includes('feature:no_ads'), false);

  gate.setMode('downgraded_readonly');
  assert.equal(gate.can('feature:no_ads'), false);
  assert.equal(gate.getSnapshot().capabilities.includes('feature:no_ads'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('01-carnet-echeances'), false);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('31-facturation'), true);

  // Licence explicite « Sans publicité » sur gratuit (mode licensed) -> autorisée
  const freePlusNoAds: LicensePayload = {
    licenseId: 'lic-noads-opt', tier: 'gratuit',
    capabilities: ['template:1', 'feature:no_ads'],
    quotas: { max_carnets: 3 },
    issuedAtMs: 1_000, expiresAtMs: null, graceUntilMs: null,
    signatureB64: 'sig', keyVersion: 1,
  };
  gate.applyLicensePayload(freePlusNoAds, 2_000);
  assert.equal(gate.getSnapshot().mode, 'licensed');
  assert.equal(gate.can('feature:no_ads'), true);
  assert.equal(gate.isCarnetReadOnlyByEntitlement('01-carnet-echeances'), false);
});

test('UserContext — solo admin silencieux, isolation stricte private (même vs 2e admin) et matrice ACL', () => {
  const ctx = createUserContext();
  const solo = ctx.getActiveUser();
  assert.ok(solo);
  assert.equal(solo.role, 'admin');
  assert.equal(solo.locale, 'fr');
  assert.equal(solo.allowedAppMode, 'simple');
  assert.equal(solo.defaultPublicCarnetAccess, 'read');
  assert.equal(solo.canCreatePrivateCarnet, true);
  assert.equal(solo.canShareOwnCarnet, true);
  assert.equal(solo.canCreatePublicCarnet, true);
  assert.equal(solo.menuPrefs.preset, 'epure');
  assert.equal(ctx.isLastActiveAdmin(solo.userId), true);
  assert.equal(ctx.canUseExpertMode(), false);

  const soloPrivateRule: CarnetAccessRule = { visibility: 'private', ownerUserId: null, acl: {} };
  assert.equal(ctx.getEffectiveAccess(soloPrivateRule), 'write');
  assert.equal(ctx.canWriteCarnet(soloPrivateRule), true);

  const admin2: UserProfile = createDefaultSoloAdminProfile({
    userId: '01950000-0000-7000-8000-000000000002', displayName: 'Admin 2', allowedAppMode: 'expert',
  });
  const standardUser = normalizeUserProfile({
    userId: '01950000-0000-7000-8000-000000000003', displayName: 'Standard', role: 'standard',
  });

  ctx.setUsers([solo, admin2, standardUser], solo.userId);
  assert.equal(ctx.listUsers().length, 3);
  assert.equal(ctx.canUseExpertMode(admin2), true);
  assert.equal(ctx.canUseExpertMode(standardUser), false);

  const privateCarnet: CarnetAccessRule = {
    visibility: 'private', ownerUserId: solo.userId,
    acl: { [admin2.userId]: 'write', [standardUser.userId]: 'read' },
  };
  assert.equal(ctx.getEffectiveAccess(privateCarnet, solo), 'write');
  assert.equal(ctx.getEffectiveAccess(privateCarnet, admin2), 'none');
  assert.equal(ctx.getEffectiveAccess(privateCarnet, standardUser), 'none');
  assert.equal(ctx.canWriteCarnet(privateCarnet, admin2), false);

  // P1.8 : en mode multi-utilisateurs, un Carnet historique ownerUserId: null reste accessible aux admins (jamais au standard)
  assert.equal(ctx.getEffectiveAccess(soloPrivateRule, solo), 'write');
  assert.equal(ctx.getEffectiveAccess(soloPrivateRule, admin2), 'write');
  assert.equal(ctx.getEffectiveAccess(soloPrivateRule, standardUser), 'none');

  const sharedCarnet: CarnetAccessRule = {
    visibility: 'shared', ownerUserId: solo.userId, acl: { [standardUser.userId]: 'read' },
  };
  assert.equal(ctx.getEffectiveAccess(sharedCarnet, solo), 'write');
  assert.equal(ctx.getEffectiveAccess(sharedCarnet, admin2), 'none');
  assert.equal(ctx.getEffectiveAccess(sharedCarnet, standardUser), 'read');
  assert.equal(ctx.canWriteCarnet(sharedCarnet, standardUser), false);

  const publicCarnet: CarnetAccessRule = { visibility: 'public', ownerUserId: solo.userId, acl: {} };
  assert.equal(ctx.getEffectiveAccess(publicCarnet, admin2), 'write');
  assert.equal(ctx.getEffectiveAccess(publicCarnet, standardUser), 'read');
  assert.equal(ctx.canWriteCarnet(publicCarnet, standardUser), false);

  assert.equal(ctx.getEffectiveAccess(publicCarnet, null), 'none');
  assert.equal(ctx.canWriteCarnet(publicCarnet, null), false);
  assert.equal(ctx.setActiveUser(null), true);
  assert.equal(ctx.getEffectiveAccess(publicCarnet), 'none');
});

test('UserContext — invariant isLastActiveAdmin, normalizeUserProfile Pass-Through et cycles subscribe/unsubscribe', () => {
  const ctx = createUserContext();
  const notifications: number[] = [];
  const unsub = ctx.subscribe((_, users) => notifications.push(users.length));

  const admin1 = ctx.getActiveUser()!;
  assert.equal(ctx.isLastActiveAdmin(admin1.userId), true);
  assert.equal(ctx.isLastActiveAdmin('id-inconnu'), false);
  assert.equal(ctx.setActiveUser('id-inconnu'), false);

  assert.equal(ctx.upsertUser({ ...admin1, role: 'standard' }), false);
  assert.equal(ctx.removeUser(admin1.userId), false);
  assert.equal(ctx.getActiveUser()?.role, 'admin');

  const admin2 = createDefaultSoloAdminProfile({
    userId: '01950000-0000-7000-8000-000000000022', displayName: 'Co-Admin',
  });
  assert.equal(ctx.upsertUser(admin2), true);
  assert.equal(ctx.isLastActiveAdmin(admin1.userId), false);
  assert.equal(ctx.isLastActiveAdmin(admin2.userId), false);

  assert.equal(ctx.upsertUser({ ...admin2, role: 'standard' }), true);
  assert.equal(ctx.isLastActiveAdmin(admin1.userId), true);
  assert.equal(ctx.removeUser(admin2.userId), true);

  const parsed = normalizeUserProfile({
    userId: 'u-pass-1', displayName: 'Camille', email: 'camille@exemple.fr', role: 'admin',
    futureFeatureFlag: true, futureMetadata: { version: 3, tags: ['pro'] },
    unknownFields: { preservedKey: 42 },
  });
  assert.deepEqual(parsed.unknownFields, {
    preservedKey: 42, futureFeatureFlag: true, futureMetadata: { version: 3, tags: ['pro'] },
  });

  const patched = normalizeUserProfile(
    { userId: 'u-pass-1', displayName: null, email: undefined, role: 'invalid_role', extraV3: 'ok' },
    parsed
  );
  assert.equal(patched.displayName, 'Camille');
  assert.equal(patched.email, 'camille@exemple.fr');
  assert.equal(patched.role, 'admin');
  assert.deepEqual(patched.unknownFields, {
    preservedKey: 42, futureFeatureFlag: true, futureMetadata: { version: 3, tags: ['pro'] }, extraV3: 'ok',
  });

  unsub();
  unsub();
  const countBefore = notifications.length;
  ctx.setUsers([]);
  assert.equal(notifications.length, countBefore);
  assert.equal(ctx.getActiveUser(), null);
});
