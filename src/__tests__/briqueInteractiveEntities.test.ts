/**
 * @file src/__tests__/briqueInteractiveEntities.test.ts
 * @description Tests unitaires, de couture `QueryBus`/`CommandBus` et négatifs pour la
 *   12ᵉ brique `alwaysActive` `interactive-entities` (`D.1` + `I.11`).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { QueryBusContract, QueryRecordsRequest, QueryRecordsResponse } from '../contracts/aiPilot.ts';
import type { CommandBusContract, CommandExecutionResult } from '../contracts/commands.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import interactiveDefault, {
  addContactToDirectory,
  buildEntitiesFromTypedFields,
  buildEntityActionLinks,
  clearClipboardOnVaultLock,
  createVCardExportController,
  extractReadableTextWithoutFormControls,
  findDirectoryDuplicates,
  interactiveEntitiesBriquePlugin,
  isContactPickerSupported,
  isInteractiveEntitiesVaultScoped,
  pickContactFromDevice,
  sanitizeVCardFilename,
  type BlobUrlApiLike,
} from '../briques/interactive-entities/index.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';

function makeSpace(overrides?: Partial<CanonicalSpace>): CanonicalSpace {
  return {
    id: '01950000-0000-7000-8000-000000000001',
    kind: 'carnet',
    name: 'Carnet Contacts',
    templateId: null,
    payload: { enabledModules: [] },
    fieldHlc: {},
    schemaVersion: 2,
    hlcUpdated: '0000000000001:0000:node1',
    deletedAt: null,
    ...overrides,
  };
}

function makeRecord(overrides?: Partial<CanonicalRecord>): CanonicalRecord {
  return {
    id: '01950000-0000-7000-8000-000000000010',
    ownerCarnetId: null,
    parentId: null,
    kind: 'person_physical',
    rankKey: 'a0',
    title: 'Camille Dupont',
    timeMode: 'none',
    startLocal: null,
    endLocal: null,
    startTz: null,
    endTz: null,
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'nouveau',
    priorityCode: null,
    facets: {
      person_physical: {
        email: 'camille@example.com',
        phone: '+33612345678',
      },
    },
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 2,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1_766_200_000_000,
    updatedAtMs: 1_766_200_000_000,
    hlcUpdated: '0000000000001:0000:node1',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...overrides,
  };
}

function makeFakeUrlApi() {
  let seq = 0;
  const created: string[] = [];
  const revoked: string[] = [];
  const blobs: Blob[] = [];
  const api: BlobUrlApiLike = {
    createObjectURL(blob: Blob): string {
      seq += 1;
      const url = `blob:cami-test/${seq}`;
      created.push(url);
      blobs.push(blob);
      return url;
    },
    revokeObjectURL(url: string): void {
      revoked.push(url);
    },
  };
  return { api, created, revoked, blobs };
}

function makeMockQueryBus(records: readonly CanonicalRecord[]): {
  bus: QueryBusContract;
  requests: QueryRecordsRequest[];
} {
  const requests: QueryRecordsRequest[] = [];
  const bus: QueryBusContract = {
    async queryRecords(req: QueryRecordsRequest): Promise<QueryRecordsResponse> {
      requests.push(req);
      const filtered = records.filter(
        (r) => r.ownerCarnetId === req.ownerCarnetId && (!req.kind || r.kind === req.kind)
      );
      const slice = filtered.slice(req.offset, req.offset + req.limit);
      const nextOffset = req.offset + slice.length < filtered.length ? req.offset + slice.length : null;
      return {
        page: {
          items: slice,
          totalCount: filtered.length,
          hasMore: nextOffset !== null,
          nextOffset,
        },
        requestSeq: requests.length,
        excludedVaultCount: 0,
      };
    },
    async getRecord() {
      return null;
    },
    async getSpace() {
      return null;
    },
    async listSpaces() {
      return [];
    },
    async queryLinks() {
      return [];
    },
    async getSchemaSummary() {
      return { carnetId: null, fields: [], dictionary: [] };
    },
  };
  return { bus, requests };
}

function makeMockCommandBus(): {
  bus: CommandBusContract;
  dispatched: Array<Record<string, unknown>>;
} {
  const dispatched: Array<Record<string, unknown>> = [];
  const bus: CommandBusContract = {
    async dispatch(command): Promise<CommandExecutionResult> {
      dispatched.push(command as unknown as Record<string, unknown>);
      return { ok: true, affectedIds: ['01950000-0000-7000-8000-000000000099'] };
    },
    async dispatchBatch() {
      return { ok: true, affectedIds: [] };
    },
    async undo() {
      return { ok: true, affectedIds: [] };
    },
    async redo() {
      return { ok: true, affectedIds: [] };
    },
    getUndoSnapshot(carnetId) {
      return {
        carnetId,
        canUndo: false,
        canRedo: false,
        undoCount: 0,
        redoCount: 0,
        lastLabelKey: null,
      };
    },
    invalidateForRemoteEntities() {
      return 0;
    },
    purgeForVaultScope() {},
  };
  return { bus, dispatched };
}

test('interactive-entities : métadonnées alwaysActive et purgeZeroTrace no-op Fail-Closed', async () => {
  assert.equal(interactiveDefault, interactiveEntitiesBriquePlugin);
  assert.equal(interactiveEntitiesBriquePlugin.id, 'interactive-entities');
  assert.equal(interactiveEntitiesBriquePlugin.briqueId, 'interactive-entities');
  assert.equal(interactiveEntitiesBriquePlugin.alwaysActive, true);
  assert.equal(interactiveEntitiesBriquePlugin.allowMultipleInstances, false);
  assert.equal(interactiveEntitiesBriquePlugin.detecterUsageDansDonnees([], makeSpace()), null);
  assert.deepEqual(interactiveEntitiesBriquePlugin.preparerDestinationAvantTransfert([], makeSpace()), {
    nextSpacePatch: {},
    addedReferenceCount: 0,
  });
  await assert.doesNotReject(() =>
    interactiveEntitiesBriquePlugin.purgeZeroTrace('01950000-0000-7000-8000-000000000001')
  );
});

test('interactive-entities : heuristique lecture seule vs <input>/<textarea> et mode édition typé', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const sourceEl = doc.createElement('div');
    const safeP = doc.createElement('p');
    safeP.textContent = 'Voir https://exemple.fr ou test@exemple.fr ou 06 12 34 56 78';
    const input = doc.createElement('input');
    input.textContent = 'input@secret.test';
    input.setAttribute('value', 'input@secret.test');
    const textarea = doc.createElement('textarea');
    textarea.textContent = 'https://textarea.example';
    const editable = doc.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    editable.textContent = 'editable@example.test';
    sourceEl.appendChild(safeP);
    sourceEl.appendChild(input);
    sourceEl.appendChild(textarea);
    sourceEl.appendChild(editable);

    const extracted = extractReadableTextWithoutFormControls(sourceEl);
    assert.ok(extracted.includes('https://exemple.fr'));
    assert.ok(!extracted.includes('input@secret.test'));
    assert.ok(!extracted.includes('textarea.example'));
    assert.ok(!extracted.includes('editable@example.test'));

    // Montage en lecture : détecte depuis le texte hors contrôles éditables
    const readContainer = doc.createElement('div');
    interactiveEntitiesBriquePlugin.mount({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: readContainer,
      readOnly: true,
      enabledModules: [],
      mode: 'read',
      sourceElement: sourceEl,
      mapProvider: 'google',
      platform: 'ios',
      smsBody: 'Bonjour',
      doc,
    });
    const readLinks = Array.from(readContainer.querySelectorAll('a')) as HTMLAnchorElement[];
    assert.ok(readLinks.some((a) => a.getAttribute('href') === 'https://exemple.fr/'));
    assert.ok(readLinks.some((a) => a.getAttribute('target') === '_blank' && a.getAttribute('rel') === 'noopener noreferrer'));
    assert.ok(readLinks.some((a) => a.getAttribute('href') === 'mailto:test@exemple.fr'));
    assert.ok(readLinks.some((a) => a.getAttribute('href') === 'tel:0612345678'));
    assert.ok(readLinks.some((a) => a.getAttribute('href') === 'sms:0612345678&body=Bonjour'));
    assert.ok(!readLinks.some((a) => (a.getAttribute('href') ?? '').includes('secret.test')));
    interactiveEntitiesBriquePlugin.unmount(readContainer);

    // Montage en édition : zéro heuristique sur sourceText, champs typés uniquement
    const editContainer = doc.createElement('div');
    interactiveEntitiesBriquePlugin.mount({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: editContainer,
      readOnly: false,
      enabledModules: [],
      mode: 'edit',
      sourceText: 'Ignore moi https://heuristique.example et ignore@example.com',
      typedFields: [
        { kind: 'address', value: '10 rue de la Paix, 75002 Paris' },
        { kind: 'url', value: 'javascript:alert(1)' },
      ],
      mapProvider: 'apple',
      doc,
    });
    const editGroups = Array.from(editContainer.querySelectorAll('[data-entity-kind]'));
    assert.equal(editGroups.length, 1);
    assert.equal(editGroups[0].getAttribute('data-entity-source'), 'typed_field');
    const mapAnchor = editContainer.querySelector('a[data-entity-action="open_map"]');
    assert.ok(mapAnchor?.getAttribute('href')?.startsWith('https://maps.apple.com/?q='));
    assert.equal(mapAnchor?.getAttribute('target'), '_blank');
    assert.equal(mapAnchor?.getAttribute('rel'), 'noopener noreferrer');
    interactiveEntitiesBriquePlugin.unmount(editContainer);
  } finally {
    harness.cleanup();
  }
});

test('interactive-entities : heuristicEnabled false + liens sms Android/PC et OpenStreetMap', () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const container = doc.createElement('div');
    interactiveEntitiesBriquePlugin.mount({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container,
      readOnly: false,
      enabledModules: [],
      mode: 'read',
      heuristicEnabled: false,
      sourceText: 'Contactez https://exemple.fr ou test@exemple.fr ou 06 12 34 56 78',
      doc,
    });
    assert.equal(container.querySelectorAll('[data-entity-kind]').length, 0);
    interactiveEntitiesBriquePlugin.unmount(container);

    const typed = buildEntitiesFromTypedFields(
      [
        { kind: 'phone', value: '+33 6 12 34 56 78' },
        { kind: 'address', value: '12 rue Victor Hugo, 69002 Lyon' },
      ],
      { isVaultScoped: false, mapProvider: 'openstreetmap' }
    );
    const phoneLinks = buildEntityActionLinks(typed[0], {
      isVaultScoped: false,
      platform: 'android',
      smsBody: 'Salut',
    });
    assert.equal(phoneLinks.find((l) => l.kind === 'sms')?.href, 'sms:+33612345678?body=Salut');

    const mapLinks = buildEntityActionLinks(typed[1], {
      isVaultScoped: false,
      mapProvider: 'openstreetmap',
    });
    assert.ok(mapLinks[0]?.href.startsWith('https://www.openstreetmap.org/search?query='));
  } finally {
    harness.cleanup();
  }
});

test('interactive-entities : garde vault_scope Fail-Closed et nettoyage presse-papiers si focus', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const vaultSpace = makeSpace({ payload: { vaultScope: 'vault:abc', enabledModules: [] } });
    assert.equal(isInteractiveEntitiesVaultScoped({ space: vaultSpace }), true);
    assert.equal(isInteractiveEntitiesVaultScoped({ record: makeRecord({ vaultScope: 'vault:rec' }) }), true);
    assert.equal(isInteractiveEntitiesVaultScoped({ space: makeSpace() }), false);

    const container = doc.createElement('div');
    interactiveEntitiesBriquePlugin.mount({
      carnetId: vaultSpace.id,
      space: vaultSpace,
      container,
      readOnly: false,
      enabledModules: [],
      sourceText: 'https://secret.example secret@example.com 06 12 34 56 78',
      typedFields: [{ kind: 'email', value: 'typed@secret.example' }],
      showContactPicker: true,
      doc,
    });
    assert.ok(container.querySelector('[data-entity-vault-blocked="true"]'));
    assert.equal(container.querySelectorAll('a').length, 0);
    assert.equal(container.querySelectorAll('[data-entity-action="vcard"]').length, 0);
    assert.equal(container.querySelectorAll('[data-entity-action="pick_contact"]').length, 0);
    interactiveEntitiesBriquePlugin.unmount(container);

    // Presse-papiers : pas de nettoyage sans focus
    const writes: string[] = [];
    const clip = {
      async writeText(text: string): Promise<void> {
        writes.push(text);
      },
    };
    const origHasFocus = (doc as { hasFocus?: () => boolean }).hasFocus;
    (doc as { hasFocus: () => boolean }).hasFocus = () => false;
    assert.equal(await clearClipboardOnVaultLock({ doc, clipboard: clip }), false);
    assert.equal(writes.length, 0);

    // Avec focus : nettoyage best-effort ''
    let notified = false;
    (doc as { hasFocus: () => boolean }).hasFocus = () => true;
    assert.equal(
      await clearClipboardOnVaultLock({ doc, clipboard: clip, onCleared: () => { notified = true; } }),
      true
    );
    assert.deepEqual(writes, ['']);
    assert.equal(notified, true);

    // Si writeText rejette : zéro exception propagée
    const failingClip = {
      async writeText(): Promise<void> {
        throw new Error('Clipboard denied');
      },
    };
    assert.equal(await clearClipboardOnVaultLock({ doc, clipboard: failingClip }), false);
    if (origHasFocus) (doc as { hasFocus: () => boolean }).hasFocus = origHasFocus;
  } finally {
    harness.cleanup();
  }
});

test('interactive-entities : vCard 3.0, révocation Blob URL au unmount() 0 ms et touche Échap', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;
    const { api, created, revoked, blobs } = makeFakeUrlApi();
    assert.equal(sanitizeVCardFilename('Jean / Dupont:Test'), 'Jean-Dupont-Test.vcf');

    // Test direct du contrôleur vCard
    const ctrl = createVCardExportController({ doc, isVaultScoped: false, urlApi: api });
    const exportedUrl = ctrl.exportContact({
      fullName: 'Alice Martin',
      emails: ['alice@example.com'],
      phones: ['+33612345678'],
    });
    assert.ok(exportedUrl?.startsWith('blob:cami-test/'));
    assert.equal(ctrl.getTrackedCount(), 1);
    const vcardText = await blobs[0].text();
    assert.ok(vcardText.includes('BEGIN:VCARD\r\n'));
    assert.ok(vcardText.includes('VERSION:3.0\r\n'));
    assert.ok(vcardText.includes('FN:Alice Martin\r\n'));
    ctrl.dispose();
    assert.equal(ctrl.getTrackedCount(), 0);
    assert.deepEqual(revoked, created);

    // Test via mount/unmount sur 2 conteneurs + focus Échap + Copier
    const c1 = doc.createElement('div');
    const c2 = doc.createElement('div');
    const trigger = doc.createElement('button');
    let triggerFocused = false;
    (trigger as { focus: () => void }).focus = () => { triggerFocused = true; };
    let dismissed = false;
    let copiedValue = '';

    interactiveEntitiesBriquePlugin.mount({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: c1,
      readOnly: false,
      enabledModules: [],
      mode: 'edit',
      typedFields: [{ kind: 'email', value: 'alice@example.com' }],
      contactName: 'Alice Martin',
      triggerElement: trigger,
      urlApi: api,
      clipboard: { async writeText(v) { copiedValue = v; } },
      onDismiss: () => { dismissed = true; },
      doc,
    });
    interactiveEntitiesBriquePlugin.mount({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: c2,
      readOnly: true,
      enabledModules: [],
      mode: 'edit',
      typedFields: [{ kind: 'url', value: 'https://exemple.fr' }],
      urlApi: api,
      doc,
    });

    const vcardBtn = c1.querySelector('[data-entity-action="vcard"]') as HTMLButtonElement;
    vcardBtn.dispatchEvent(new MockEvent('click', { bubbles: true }) as unknown as Event);
    const copyBtn = c1.querySelector('[data-entity-action="copy"]') as HTMLButtonElement;
    copyBtn.dispatchEvent(new MockEvent('click', { bubbles: true }) as unknown as Event);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(copiedValue, 'alice@example.com');

    const bar = c1.querySelector('[data-interactive-entities-bar="true"]') as HTMLElement;
    bar.dispatchEvent(new MockEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }) as unknown as Event);
    assert.equal(dismissed, true);
    assert.equal(triggerFocused, true);

    const createdBeforeUnmount = created.length;
    assert.ok(createdBeforeUnmount >= 2);
    interactiveEntitiesBriquePlugin.unmount(c1);
    assert.equal(c1.childNodes.length, 0);
    assert.equal(revoked.length, createdBeforeUnmount);
    // c2 doit encore être monté indépendamment (Map par conteneur)
    assert.ok(c2.querySelector('[data-interactive-entities-bar="true"]'));
    interactiveEntitiesBriquePlugin.unmount(c2);
    assert.equal(c2.childNodes.length, 0);
  } finally {
    interactiveEntitiesBriquePlugin.unmount();
    harness.cleanup();
  }
});

test('interactive-entities : Contact Picker Android présent vs note transparente iOS/PC', async () => {
  const harness = installDomHarness();
  try {
    const doc = harness.document as unknown as Document;

    // Absent : note transparente, zéro bouton grisé
    assert.equal(isContactPickerSupported({}), false);
    const noteContainer = doc.createElement('div');
    interactiveEntitiesBriquePlugin.mount({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: noteContainer,
      readOnly: false,
      enabledModules: [],
      showContactPicker: true,
      navigatorRef: {},
      doc,
    });
    assert.ok(noteContainer.querySelector('[data-contact-picker-note="unavailable"]'));
    assert.equal(noteContainer.querySelectorAll('button[disabled]').length, 0);
    assert.equal(noteContainer.querySelectorAll('[data-entity-action="pick_contact"]').length, 0);
    interactiveEntitiesBriquePlugin.unmount(noteContainer);

    // Présent : bouton actif + normalisation
    const androidNav = {
      contacts: {
        async select() {
          return [
            {
              name: ['Lucie Bernard'],
              email: ['lucie@example.com'],
              tel: ['+33601020304'],
              address: [{ addressLine: ['5 avenue Foch'], postalCode: '75016', city: 'Paris' }],
            },
          ];
        },
      },
    };
    assert.equal(isContactPickerSupported(androidNav), true);
    const picked = await pickContactFromDevice(androidNav);
    assert.deepEqual(picked, {
      fullName: 'Lucie Bernard',
      emails: ['lucie@example.com'],
      phones: ['+33601020304'],
      addresses: ['5 avenue Foch, 75016 Paris'],
    });

    const pickerContainer = doc.createElement('div');
    let pickedFromUi = '';
    interactiveEntitiesBriquePlugin.mount({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: pickerContainer,
      readOnly: false,
      enabledModules: [],
      showContactPicker: true,
      navigatorRef: androidNav,
      onPickContact: (c) => { pickedFromUi = c.fullName; },
      doc,
    });
    const pickBtn = pickerContainer.querySelector('[data-entity-action="pick_contact"]') as HTMLButtonElement;
    assert.ok(pickBtn);
    pickBtn.dispatchEvent(new MockEvent('click', { bubbles: true }) as unknown as Event);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(pickedFromUi, 'Lucie Bernard');
    interactiveEntitiesBriquePlugin.unmount(pickerContainer);
  } finally {
    harness.cleanup();
  }
});

test('interactive-entities : anti-doublon Annuaire via QueryBus et création CommandBus (!readOnly)', async () => {
  const existing = makeRecord();
  const { bus: queryBus, requests } = makeMockQueryBus([existing]);
  const { bus: commandBus, dispatched } = makeMockCommandBus();

  // Doublon détecté sur email -> zéro écriture
  const dupes = await findDirectoryDuplicates(queryBus, {
    fullName: 'Autre Nom',
    email: 'CAMILLE@EXAMPLE.COM',
  });
  assert.equal(dupes.length, 1);
  assert.equal(requests[0].ownerCarnetId, null);

  const dupRes = await addContactToDirectory({
    queryBus,
    commandBus,
    readOnly: false,
    isVaultScoped: false,
    candidate: { fullName: 'Autre Nom', email: 'camille@example.com' },
  });
  assert.equal(dupRes.ok, false);
  assert.equal(dupRes.duplicate, true);
  assert.equal(dispatched.length, 0);

  // Lecture seule -> bloqué
  const roRes = await addContactToDirectory({
    queryBus,
    commandBus,
    readOnly: true,
    isVaultScoped: false,
    candidate: { fullName: 'Nouveau Contact', email: 'new@example.com' },
  });
  assert.equal(roRes.ok, false);
  if (!roRes.ok && !roRes.duplicate) assert.equal(roRes.reason, 'read_only');

  // Vault -> bloqué Fail-Closed
  const vaultRes = await addContactToDirectory({
    queryBus,
    commandBus,
    readOnly: false,
    isVaultScoped: true,
    candidate: { fullName: 'Nouveau Contact', email: 'new@example.com' },
  });
  assert.equal(vaultRes.ok, false);
  if (!vaultRes.ok && !vaultRes.duplicate) assert.equal(vaultRes.reason, 'vault_blocked');

  // Contact unique -> création via commandBus
  const okRes = await addContactToDirectory({
    queryBus,
    commandBus,
    readOnly: false,
    isVaultScoped: false,
    candidate: {
      fullName: 'Marc Leroy',
      email: 'marc@example.com',
      phone: '+33699887766',
    },
  });
  assert.equal(okRes.ok, true);
  assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0].kind, 'record.create');
  const createdRec = dispatched[0].record as CanonicalRecord;
  assert.equal(createdRec.ownerCarnetId, null);
  assert.equal(createdRec.kind, 'person_physical');
  assert.equal(createdRec.title, 'Marc Leroy');
  const annuaireFacet = createdRec.facets.annuaire as Record<string, unknown> | undefined;
  assert.ok(annuaireFacet, 'La fiche créée doit écrire dans la facette canonique facets.annuaire');
  assert.equal(annuaireFacet.firstName, 'Marc');
  assert.equal(annuaireFacet.lastName, 'Leroy');
  assert.equal(annuaireFacet.primaryEmail, 'marc@example.com');
  assert.equal(annuaireFacet.primaryMobile, '+33699887766');
  assert.equal(createdRec.hlcUpdated, '');
  assert.deepEqual(createdRec.fieldHlc, {});
  assert.equal(createdRec.schemaVersion, 1);
  assert.equal(interactiveEntitiesBriquePlugin.clearClipboardOnVaultLock, clearClipboardOnVaultLock);

  // Personne morale -> genericEmail / switchboardPhone + hlcUpdated vide + schemaVersion 1
  const legalRes = await addContactToDirectory({
    queryBus,
    commandBus,
    readOnly: false,
    isVaultScoped: false,
    candidate: {
      kind: 'person_legal',
      fullName: 'Atelier Lumière',
      email: 'contact@atelier-lumiere.fr',
      phone: '+33140506070',
      website: 'https://atelier-lumiere.fr',
    },
  });
  assert.equal(legalRes.ok, true);
  const legalRec = dispatched[1].record as CanonicalRecord;
  const legalFacet = legalRec.facets.annuaire as Record<string, unknown>;
  assert.equal(legalFacet.legalName, 'Atelier Lumière');
  assert.equal(legalFacet.genericEmail, 'contact@atelier-lumiere.fr');
  assert.equal(legalFacet.switchboardPhone, '+33140506070');
  assert.equal(legalFacet.website, 'https://atelier-lumiere.fr');
  assert.equal(legalRec.hlcUpdated, '');
  assert.deepEqual(legalRec.fieldHlc, {});
  assert.equal(legalRec.schemaVersion, 1);

  // Couture Modale 4 (facets.annuaire) -> anti-doublon par e-mail et téléphone
  const modale4Contact: CanonicalRecord = {
    ...createdRec,
    id: 'dir-modale4-1',
    title: 'Claire Martin',
    facets: {
      annuaire: {
        firstName: 'Claire',
        lastName: 'Martin',
        primaryEmail: 'claire.modale4@example.fr',
        primaryMobile: '+33 6 55 44 33 22',
      },
    },
  };
  const modale4QueryBus = {
    queryRecords: async () => ({
      page: { items: [modale4Contact], hasMore: false, nextOffset: null },
      dictionary: {},
    }),
  } as unknown as QueryBusContract;
  const dupByModale4Email = await findDirectoryDuplicates(modale4QueryBus, {
    fullName: 'Autre Nom',
    email: 'CLAIRE.MODALE4@example.fr',
  });
  assert.equal(dupByModale4Email.length, 1);
  assert.equal(dupByModale4Email[0].id, 'dir-modale4-1');
  const dupByModale4Phone = await findDirectoryDuplicates(modale4QueryBus, {
    fullName: 'Autre Nom',
    phone: '+33655443322',
  });
  assert.equal(dupByModale4Phone.length, 1);
});
