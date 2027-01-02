/**
 * @file src/__tests__/templateCarnet1.test.ts
 * @description Tests unitaires et d'intégration du modèle #1 Carnet d'échéances :
 *   - Validation structurelle du manifeste JSON (F.1) et de la notice HTML autonome (F.4) ;
 *   - Instanciation via createCarnetFromBlueprint() et parité EntitlementGate gratuit ;
 *   - Registre de chargeurs paresseux et modale DOM pur de 1re ouverture ;
 *   - 3 catégories de tests négatifs (rejet saisie suspecte, non-masquage si non coché, cycle ouvrir/fermer/rouvrir sans résidu).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { validateTemplateManifestJson } from './architectureTemplateGuard.ts';
import { validateCanonicalBriqueIds } from './architectureCanonicalGuard.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import type { CarnetBlueprint } from '../contracts/plugins.ts';
import { resolvePrefillPrimaryDateOnCreate } from '../compute/moduleKeyUtils.ts';
import { installDomHarness } from './helpers/domTestHarness.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  registerTemplateLoader,
  registerTemplateBlueprint,
  loadTemplateBlueprint,
  listRegisteredTemplateIds,
  listRegisteredTemplates,
  clearTemplateRegistry,
  createCarnetFromBlueprint,
  instantiateSpaceFromBlueprint,
} from '../renderer/templateRegistry.ts';
import { openTemplateFirstOpenNoticeModal } from '../renderer/templateNoticeModal.ts';

const rootDir = process.cwd();
const templateJsonPath = path.join(rootDir, 'src', 'templates', '01-carnet-echeances.json');
const noticeHtmlPath = path.join(rootDir, 'public', 'docs', 'notices', '01-carnet-echeances.html');

test('Carnet #1 — Manifeste JSON pur & Notice HTML autonome conformes aux règles F.1 et F.4', () => {
  assert.equal(fs.existsSync(templateJsonPath), true, 'Le manifeste 01-carnet-echeances.json doit exister');
  const rawJson = JSON.parse(fs.readFileSync(templateJsonPath, 'utf8')) as unknown;
  const manifestIssues = validateTemplateManifestJson('src/templates/01-carnet-echeances.json', rawJson);
  assert.deepEqual(manifestIssues, [], `Violations du manifeste template #1 :\n${manifestIssues.join('\n')}`);

  const blueprint = rawJson as CarnetBlueprint;
  assert.equal(blueprint.templateId, '01-carnet-echeances');
  assert.equal(blueprint.i18nPrefix, 'template.01');
  assert.equal(blueprint.prefillPrimaryDateOnCreate, true);
  assert.equal(resolvePrefillPrimaryDateOnCreate(blueprint), true);
  assert.equal('primaryDateField' in blueprint, false, 'primaryDateField reste par défaut "start" (Q18)');
  assert.equal(blueprint.schemaVersion, 1);
  assert.equal(blueprint.publicGroup, 'particuliers');
  assert.equal(blueprint.iconId, '1B');
  assert.equal(blueprint.defaultToneId, '1');
  assert.equal(blueprint.defaultTimeMode, 'floating');
  assert.equal(blueprint.defaultViewId, 'list');
  assert.deepEqual(blueprint.allowedViewIds, [
    'list',
    'calendar-day',
    'calendar-week',
    'calendar-month',
    'calendar-year',
  ]);
  assert.deepEqual(blueprint.defaultEnabledModules, [
    'priorites',
    'categories',
    'recurrences',
    'durees',
    'planification-capacite',
  ]);

  const briqueIssues = validateCanonicalBriqueIds(
    "const CAPS = ['brique:priorites', 'brique:categories', 'brique:recurrences', 'brique:durees', 'brique:planification-capacite'];",
    [{ relPath: 'src/templates/01-carnet-echeances.json', defaultEnabledModules: blueprint.defaultEnabledModules }]
  );
  assert.deepEqual(briqueIssues, [], `Dérive d'identifiants brique dans le manifeste #1 :\n${briqueIssues.join('\n')}`);

  assert.equal(fs.existsSync(noticeHtmlPath), true, 'La notice 01-carnet-echeances.html doit exister');
  const noticeContent = fs.readFileSync(noticeHtmlPath, 'utf8');
  const noticeBytes = Buffer.byteLength(noticeContent, 'utf8');

  assert.ok(
    noticeBytes < 10240,
    `La notice HTML autonome doit peser strictement < 10 Ko (actuel : ${noticeBytes} octets)`
  );
  assert.ok(noticeContent.includes('<!DOCTYPE html>'), 'La notice doit être un document HTML5');
  assert.ok(noticeContent.includes('data-doc-theme'), 'La notice doit gérer data-doc-theme');
  assert.ok(noticeContent.includes('@media print'), 'La notice doit comporter @media print pour A4');

  const externalCdnPattern = /<(?:script|link)[^>]*(?:href|src)=["']https?:\/\//i;
  assert.equal(
    externalCdnPattern.test(noticeContent),
    false,
    'La notice HTML autonome ne doit contenir aucun script ou lien externe CDN'
  );

  assert.equal(
    /tâche/i.test(noticeContent),
    false,
    'La notice doit respecter le vocabulaire exclusif Carnet / élément et proscrire "tâche"'
  );
  assert.equal(
    noticeContent.includes('🗑️'),
    false,
    'La notice doit proscrire l’emoji corbeille'
  );
});

test('Carnet #1 — createCarnetFromBlueprint(), conversion Option M1 & Parité EntitlementGate gratuit', () => {
  const rawJson = JSON.parse(fs.readFileSync(templateJsonPath, 'utf8')) as CarnetBlueprint;

  let uuidCounter = 0;
  const mockUuidGenerator = () => `01950000-0000-7000-8000-${String(++uuidCounter).padStart(12, '0')}`;

  const created = createCarnetFromBlueprint(rawJson, {
    name: "Mon Carnet d'échéances 2026",
    generateUuid: mockUuidGenerator,
  });

  assert.equal(created.name, "Mon Carnet d'échéances 2026");
  assert.equal(created.templateId, '01-carnet-echeances');
  assert.equal(created.spaceId, '01950000-0000-7000-8000-000000000001');

  assert.equal(created.instanceKeys.length, 5);
  assert.equal(created.instanceKeys.includes('priorites'), true);
  assert.equal(created.instanceKeys.includes('recurrences'), true);
  assert.equal(created.instanceKeys.includes('durees'), true);
  assert.equal(created.instanceKeys.includes('planification-capacite'), true);

  const categoryKey = created.instanceKeys.find((k) => k.startsWith('categories:'));
  assert.ok(
    categoryKey,
    'La brique multi-instance "categories" doit être convertie au format Option M1 "categories:<uuid>"'
  );
  assert.equal(categoryKey, 'categories:01950000-0000-7000-8000-000000000002');

  const payload = created.payload;
  assert.equal(payload.templateId, '01-carnet-echeances');
  assert.equal(payload.iconId, '1B');
  assert.equal(payload.toneId, '1');
  assert.equal(payload.defaultTimeMode, 'floating');
  assert.equal(payload.defaultViewId, 'list');
  assert.equal(payload.defaultStatus, 'active');
  assert.equal(payload.defaultPriority, 'normale');
  assert.equal(payload.hideCompletedByDefault, true);
  assert.equal(payload.hideArchivableByDefault, true);
  assert.equal(payload.hideRecurrencesByDefault, true);
  assert.equal(payload.noticeHtmlId, '01-carnet-echeances');
  assert.deepEqual(payload.access, { visibility: 'private', ownerUserId: null, acl: {} });
  assert.deepEqual(payload.trashPolicy, {
    autoPurgeDays: null,
    warnMediaThresholdMb: 50,
    warnItemsThreshold: 200,
  });
  assert.deepEqual(payload.archivePolicy, {
    includeArchivesInSearchByDefault: false,
    autoSuggestAfterDays: null,
    coldMediaOffloadEnabled: false,
    requireSealForProbativeRecords: false,
  });
  assert.deepEqual(payload.enabledModules, created.instanceKeys);

  const gate = createEntitlementGate();
  gate.setDevSimulatedTier('gratuit');

  assert.equal(
    gate.can('template:01-carnet-echeances'),
    true,
    'Le template #1 doit être autorisé en étage gratuit'
  );
  assert.equal(
    gate.can('brique:priorites'),
    true,
    'La brique priorites doit être autorisée en étage gratuit pour le Carnet 1'
  );
  assert.equal(
    gate.can('brique:categories'),
    true,
    'La brique categories doit être autorisée en étage gratuit pour le Carnet 1'
  );
  assert.equal(
    gate.can(`brique:${categoryKey}`),
    true,
    'L\'instance categories:<uuid> doit être autorisée en étage gratuit pour le Carnet 1'
  );
  assert.equal(
    gate.can('brique:recurrences'),
    true,
    'La brique recurrences doit être autorisée en étage gratuit pour le Carnet 1'
  );
  assert.equal(
    gate.can('brique:durees'),
    true,
    'La brique durees doit être autorisée en étage gratuit pour le Carnet 1'
  );
  assert.equal(
    gate.can('brique:planification-capacite'),
    true,
    'La brique planification-capacite doit être autorisée en étage gratuit pour le Carnet 1'
  );
});

test('Carnet #1 — Registre des blueprints et cycle de chargement paresseux', async () => {
  clearTemplateRegistry();
  assert.deepEqual(listRegisteredTemplateIds(), []);

  const rawJson = JSON.parse(fs.readFileSync(templateJsonPath, 'utf8')) as CarnetBlueprint;
  registerTemplateLoader('01-carnet-echeances', async () => rawJson);

  assert.deepEqual(listRegisteredTemplateIds(), ['01-carnet-echeances']);

  const loaded = await loadTemplateBlueprint('01-carnet-echeances');
  assert.ok(loaded);
  assert.equal(loaded.templateId, '01-carnet-echeances');

  const loadedAgain = await loadTemplateBlueprint('01-carnet-echeances');
  assert.equal(loadedAgain, loaded);

  clearTemplateRegistry();
  assert.deepEqual(listRegisteredTemplateIds(), []);
});

test('Carnet #1 — Tests négatifs : annulation notice, entrées invalides & cycle sans résidu DOM', async () => {
  const harness = installDomHarness();
  try {
    const rawJson = JSON.parse(fs.readFileSync(templateJsonPath, 'utf8')) as CarnetBlueprint;
    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ doc });

    // 1. Entrées invalides
    clearTemplateRegistry();
    const inexistant = await loadTemplateBlueprint('inexistant-xyz');
    assert.equal(inexistant, null, 'loadTemplateBlueprint(inexistant) doit renvoyer null');

    const suspiciousBlueprint: CarnetBlueprint = {
      ...rawJson,
      noticeHtmlId: '../evil/payload',
    };
    const rejectedModal = openTemplateFirstOpenNoticeModal({
      blueprint: suspiciousBlueprint,
      doc,
      stack,
    });
    assert.equal(rejectedModal, null, 'Un noticeHtmlId suspect doit être rejeté');

    // 2. Annulation / fermeture de la modale sans cocher la case
    let dismissedCalls: string[] = [];
    const onDismiss = (id: string) => {
      dismissedCalls.push(id);
    };

    const modal1 = openTemplateFirstOpenNoticeModal({
      blueprint: rawJson,
      doc,
      stack,
      onDismissTemplateNotice: onDismiss,
    });
    assert.ok(modal1, 'La modale doit s\'ouvrir lors de la 1re ouverture');
    assert.equal(modal1.isOpen(), true);

    const checkbox1 = modal1.bodyElement.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
    assert.ok(checkbox1);
    assert.equal(checkbox1.checked, false);

    await modal1.close('close_button');
    assert.equal(modal1.isOpen(), false);
    assert.deepEqual(dismissedCalls, [], 'onDismissTemplateNotice ne doit PAS être appelé si case non cochée');
    assert.equal(harness.document.body.childNodes.length, 0, 'Zéro nœud DOM résiduel après fermeture');

    // 3. Cycle complet : rouvrir ➔ cocher ➔ fermer ➔ ne se réouvre plus
    const modal2 = openTemplateFirstOpenNoticeModal({
      blueprint: rawJson,
      doc,
      stack,
      onDismissTemplateNotice: onDismiss,
    });
    assert.ok(modal2, 'La modale doit se réouvrir si elle n\'a pas été dismissed');
    assert.equal(modal2.isOpen(), true);

    const checkbox2 = modal2.bodyElement.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
    assert.ok(checkbox2);
    checkbox2.checked = true;

    await modal2.close('close_button');
    assert.equal(modal2.isOpen(), false);
    assert.deepEqual(dismissedCalls, ['01-carnet-echeances'], 'onDismissTemplateNotice doit être appelé');
    assert.equal(harness.document.body.childNodes.length, 0, 'Zéro nœud DOM résiduel après fermeture');

    const modal3 = openTemplateFirstOpenNoticeModal({
      blueprint: rawJson,
      userProfile: { dismissedTemplateNotices: ['01-carnet-echeances'] },
      doc,
      stack,
      onDismissTemplateNotice: onDismiss,
    });
    assert.equal(modal3, null, 'Ne doit plus s\'ouvrir si présent dans dismissedTemplateNotices');
    assert.equal(harness.document.body.childNodes.length, 0, 'Aucun nœud résiduel');

    // 4. Test négatif Q10 : un CarnetBlueprint sans prefillPrimaryDateOnCreate vaut false par défaut
    const { prefillPrimaryDateOnCreate: originalPrefill, ...blueprintWithoutPrefill } = rawJson;
    assert.equal(originalPrefill, true, 'Le template #1 doit conserver prefillPrimaryDateOnCreate à true');
    assert.equal(
      resolvePrefillPrimaryDateOnCreate(blueprintWithoutPrefill),
      false,
      'Un CarnetBlueprint sans prefillPrimaryDateOnCreate doit valoir false par défaut (non-fuite hors Carnet #1)'
    );
    assert.deepEqual(
      validateTemplateManifestJson('src/templates/99-sans-date.json', blueprintWithoutPrefill),
      [],
      'Un manifeste sans prefillPrimaryDateOnCreate doit rester valide'
    );
    const badPrefillIssues = validateTemplateManifestJson('src/templates/99-invalide.json', {
      ...blueprintWithoutPrefill,
      prefillPrimaryDateOnCreate: 'yes',
      i18nPrefix: '',
    });
    assert.equal(badPrefillIssues.length, 2, 'Doit rejeter prefillPrimaryDateOnCreate non booléen et i18nPrefix vide');
  } finally {
    harness.cleanup();
  }
});

test('Prompt 12 templateRegistry — Zéro fuite priorites (C4-15), listRegisteredTemplates & i18nPrefix (C4-14/C4-12)', async () => {
  const harness = installDomHarness();
  try {
    const rawJson = JSON.parse(fs.readFileSync(templateJsonPath, 'utf8')) as CarnetBlueprint;
    const minimalBlueprint: CarnetBlueprint = {
      ...rawJson,
      templateId: '99-carnet-minimal',
      i18nPrefix: 'template.99',
      defaultEnabledModules: ['durees'],
      defaultPriority: 'urgent',
    };
    clearTemplateRegistry();
    registerTemplateBlueprint(minimalBlueprint);
    registerTemplateLoader('98-paresseux', async () => minimalBlueprint);

    const descriptors = listRegisteredTemplates();
    assert.deepEqual(descriptors.map((d) => d.templateId), ['98-paresseux', '99-carnet-minimal']);
    assert.equal(descriptors[0]?.loaded, false);
    assert.equal(descriptors[1]?.loaded, true);
    assert.equal(descriptors[1]?.i18nPrefix, 'template.99');

    const created = instantiateSpaceFromBlueprint(minimalBlueprint, {
      name: 'Minimal',
      generateUuid: () => '01950000-0000-7000-8000-0000000000aa',
    });
    assert.equal('defaultPriority' in created.payload, false, 'defaultPriority absent si priorites inactif (C4-15)');
    assert.deepEqual(created.payload.access, { visibility: 'private', ownerUserId: null, acl: {} });
    assert.equal(created.payload.hideRecurrencesByDefault, true);

    const doc = harness.document as unknown as Document;
    const stack = createNavigationOverlayStack({ doc });
    const modal = openTemplateFirstOpenNoticeModal({
      blueprint: minimalBlueprint,
      userProfile: { dismissedTemplateNotices: ['99-carnet-minimal'] },
      ignoreDismissed: true,
      doc,
      stack,
    });
    assert.ok(modal, 'ignoreDismissed: true permet de rouvrir la notice particulière');
    const closeBtn = modal.element.querySelector('.cami-template-notice-footer button.cami-btn') as HTMLElement | null;
    assert.ok(closeBtn, 'Bouton de fermeture instancié via createButton()');
    closeBtn.click();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(modal.isOpen(), false);
    assert.equal(harness.document.body.childNodes.length, 0, 'Zéro nœud résiduel après démontage');

    clearTemplateRegistry();
    stack.dispose();
  } finally {
    harness.cleanup();
  }
});
