/**
 * @file src/__tests__/listView.test.ts
 * @description Tests unitaires de la sous-tranche 4.1b.8 : Vue Liste autonome `ViewPlugin`
 *   (`src/views/list/`), arborescence WBS pliable/dépliable préservant `expandedIds` et
 *   `selectedIds`, réordonnancement clavier/drag (`rank_key`), création rapide clavier/micro,
 *   5 états vides `G.3`, vue Corbeille `.trash-icon-svg`, Zéro Trace, et 3 catégories de
 *   tests négatifs obligatoires (annulation, données corrompues/cycle WBS, cycle de vie & readOnly).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import { MockEvent, installDomHarness } from './helpers/domTestHarness.ts';
import {
  buildVisibleWbsRows,
  computeReorderRankKey,
  resolveListEmptyStateKind,
} from '../views/list/listViewWbsHelpers.ts';
import listViewPlugin, {
  createListViewController,
  type ListViewMountContext,
} from '../views/list/index.ts';

function makeSpace(): CanonicalSpace {
  return {
    id: '01950000-0000-7000-8000-000000000001',
    kind: 'carnet',
    name: 'Carnet Échéances',
    templateId: '01-carnet-echeances',
    payload: { toneId: '1' },
    fieldHlc: {},
    schemaVersion: 1,
    hlcUpdated: '0000000000001-0001-dev1',
    deletedAt: null,
  };
}

function makeRecord(overrides: Partial<CanonicalRecord> & { id: string; title: string; rankKey: string }): CanonicalRecord {
  return {
    ownerCarnetId: '01950000-0000-7000-8000-000000000001',
    parentId: null,
    kind: 'element',
    timeMode: 'date_only',
    startLocal: null,
    endLocal: null,
    startTz: null,
    endTz: null,
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'active',
    priorityCode: null,
    facets: {},
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: null,
    updatedBy: null,
    createdAtMs: 1000,
    updatedAtMs: 1000,
    hlcUpdated: '0000000000001-0001-dev1',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
    ...overrides,
  };
}

test('listView — WBS multi-niveaux préserve expandedIds et selectedIds', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

  try {
    const parent = makeRecord({ id: 'rec-p', title: 'Parent', rankKey: 'a0', dueLocal: '2026-12-30' });
    const child = makeRecord({
      id: 'rec-c',
      title: 'Enfant',
      rankKey: 'a0',
      parentId: 'rec-p',
      priorityCode: 'urgent',
      facets: { categories: { categoryIds: ['cat-1'] } },
    });
    const sibling = makeRecord({ id: 'rec-s', title: 'Frère', rankKey: 'a2' });
    const freeDateField: FieldDefinition = {
      fieldId: 'custom_review_date',
      type: 'date',
      customLabel: 'Revue',
      showInList: true,
      order: 1,
    };
    const withCustomDate = makeRecord({
      id: 'rec-d',
      title: 'Avec date libre',
      rankKey: 'a4',
      facets: { custom: { custom_review_date: '2027-01-15' } },
    });

    const host = doc.createElement('div');
    doc.body.appendChild(host);

    const ctrl = createListViewController({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: host,
      readOnly: false,
      enabledModules: ['wbs', 'statuts', 'filtres', 'priorites', 'categories:default'],
      records: [parent, child, sibling, withCustomDate],
      expandedIds: new Set(['rec-p']),
      selectedIds: new Set(['rec-c']),
      customFields: [freeDateField],
      visibleFieldIds: ['title', 'status', 'priority', 'due_local', 'categories', 'custom_review_date'],
      categoryLabels: { 'cat-1': 'Admin' },
      doc,
    });

    const initialRows = host.querySelectorAll('.cami-list-row');
    assert.equal(initialRows.length, 4);
    assert.equal(host.querySelector('[data-record-id="rec-c"]')?.getAttribute('data-depth'), '1');
    assert.ok(host.querySelector('[data-list-due="true"]')?.textContent?.includes('2026-12-30'));
    assert.ok(host.querySelector('[data-list-custom-date="custom_review_date"]')?.textContent?.includes('2027-01-15'));
    assert.ok(host.querySelector('[data-list-category="cat-1"]')?.textContent?.includes('Admin'));

    // Replier le parent masque l'enfant mais ne perd pas selectedIds
    const expandBtn = host.querySelector('[data-record-id="rec-p"] [data-list-expand="true"]') as HTMLElement;
    assert.ok(expandBtn);
    assert.equal(expandBtn.getAttribute('aria-expanded'), 'true');
    expandBtn.click();

    assert.equal(host.querySelectorAll('.cami-list-row').length, 3);
    assert.equal(ctrl.getExpandedIds().has('rec-p'), false);
    assert.equal(ctrl.getSelectedIds().has('rec-c'), true, 'selectedIds doit survivre au repli WBS');

    // Déplier à nouveau restaure l'enfant
    const reopenBtn = host.querySelector('[data-record-id="rec-p"] [data-list-expand="true"]') as HTMLElement;
    reopenBtn.click();
    assert.equal(host.querySelectorAll('.cami-list-row').length, 4);
    assert.equal(ctrl.getExpandedIds().has('rec-p'), true);
    assert.equal(ctrl.getSelectedIds().has('rec-c'), true);

    ctrl.unmount();
  } finally {
    harness.cleanup();
  }
});

test('listView — Réordonnancement clavier Alt+ArrowDown, drag-and-drop & création rapide clavier/micro', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

  try {
    const r1 = makeRecord({ id: 'r1', title: 'Premier', rankKey: 'a0' });
    const r2 = makeRecord({ id: 'r2', title: 'Deuxième', rankKey: 'a2' });
    const r3 = makeRecord({ id: 'r3', title: 'Troisième', rankKey: 'a4' });
    const reordered: Array<{ id: string; nextRankKey: string }> = [];
    const created: Array<{ title: string; status: string }> = [];

    const host = doc.createElement('div');
    doc.body.appendChild(host);

    const ctrl = createListViewController({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: host,
      readOnly: false,
      enabledModules: ['wbs', 'statuts'],
      records: [r1, r2, r3],
      supportsVoiceInput: true,
      doc,
      onReorderRecord: (id, nextRankKey) => reordered.push({ id, nextRankKey }),
      onQuickCreate: (title, statusCode) => created.push({ title, status: statusCode }),
    });

    // Clavier Alt+ArrowDown sur r1 -> clé entre r2 ('a2') et r3 ('a4')
    const row1 = host.querySelector('[data-record-id="r1"]') as HTMLElement;
    row1.dispatchEvent(new MockEvent('keydown', { key: 'ArrowDown', altKey: true, cancelable: true }) as unknown as Event);
    assert.equal(reordered.length, 1);
    assert.equal(reordered[0]?.id, 'r1');
    assert.ok(
      reordered[0]!.nextRankKey > 'a2' && reordered[0]!.nextRankKey < 'a4',
      `rankKey attendu entre a2 et a4, reçu : ${reordered[0]?.nextRankKey}`
    );

    // Drag-and-drop de r1 sur r3 -> clé > 'a4'
    const row3 = host.querySelector('[data-record-id="r3"]') as HTMLElement;
    row1.dispatchEvent(new MockEvent('dragstart') as unknown as Event);
    row3.dispatchEvent(new MockEvent('drop', { cancelable: true }) as unknown as Event);
    assert.equal(reordered.length, 2);
    assert.equal(reordered[1]?.id, 'r1');
    assert.ok(reordered[1]!.nextRankKey > 'a4');

    // Création rapide clavier -> statusCode: 'active'
    const input = host.querySelector('[data-list-quick-create-input="true"]') as HTMLInputElement;
    input.value = 'Nouvel élément clavier';
    input.dispatchEvent(new MockEvent('keydown', { key: 'Enter', cancelable: true }) as unknown as Event);
    assert.deepEqual(created[0], { title: 'Nouvel élément clavier', status: 'active' });

    // Création rapide micro -> statusCode: 'nouveau'
    input.value = 'Nouvel élément dicté';
    const voiceBtn = host.querySelector('[data-list-voice-create="true"]') as HTMLElement;
    assert.ok(voiceBtn, 'Le bouton micro doit être affiché si supportsVoiceInput === true');
    voiceBtn.click();
    assert.deepEqual(created[1], { title: 'Nouvel élément dicté', status: 'nouveau' });

    // Sans micro disponible, aucun bouton micro factice
    ctrl.update({ supportsVoiceInput: false });
    assert.equal(host.querySelector('[data-list-voice-create="true"]'), null);

    ctrl.unmount();
  } finally {
    harness.cleanup();
  }
});

test('listView — Vérification stricte des 5 états vides G.3', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

  try {
    assert.equal(
      resolveListEmptyStateKind({
        totalInCarnet: 5,
        visibleCount: 0,
        includeTrashed: true,
        hasActiveFilters: true,
        hiddenByDefaultsCount: 2,
        readOnly: false,
      }),
      'trash_empty',
      'trash_empty ne doit jamais être confondu avec filtered_empty'
    );

    const scenarios: Array<{
      patch: Partial<ListViewMountContext>;
      expectedKind: string;
      expectedAction: string | null;
      forbidCreate: boolean;
    }> = [
      {
        patch: { includeTrashed: true, hasActiveFilters: true, totalInCarnet: 4 },
        expectedKind: 'trash_empty',
        expectedAction: 'back_to_carnet',
        forbidCreate: true,
      },
      {
        patch: { includeTrashed: false, hasActiveFilters: true, totalInCarnet: 4 },
        expectedKind: 'filtered_empty',
        expectedAction: 'reset_filters',
        forbidCreate: true,
      },
      {
        patch: { includeTrashed: false, hasActiveFilters: false, totalInCarnet: 4, hiddenByDefaultsCount: 4, readOnly: false },
        expectedKind: 'hidden_by_defaults',
        expectedAction: 'show_hidden_defaults',
        forbidCreate: false,
      },
      {
        patch: { includeTrashed: false, hasActiveFilters: false, totalInCarnet: 0, hiddenByDefaultsCount: 0, readOnly: true },
        expectedKind: 'readonly_empty',
        expectedAction: null,
        forbidCreate: true,
      },
      {
        patch: { includeTrashed: false, hasActiveFilters: false, totalInCarnet: 0, hiddenByDefaultsCount: 0, readOnly: false },
        expectedKind: 'carnet_empty',
        expectedAction: 'create_element',
        forbidCreate: false,
      },
    ];

    for (const sc of scenarios) {
      const host = doc.createElement('div');
      doc.body.appendChild(host);
      const ctrl = createListViewController({
        carnetId: '01950000-0000-7000-8000-000000000001',
        space: makeSpace(),
        container: host,
        readOnly: false,
        enabledModules: ['wbs', 'statuts'],
        records: [],
        doc,
        ...sc.patch,
      });

      assert.equal(ctrl.getEmptyStateKind(), sc.expectedKind);
      assert.equal(host.querySelector('[data-empty-state]')?.getAttribute('data-empty-state'), sc.expectedKind);
      if (sc.expectedAction) {
        assert.ok(host.querySelector(`[data-empty-action="${sc.expectedAction}"]`));
      }
      if (sc.forbidCreate) {
        assert.equal(host.querySelector('[data-empty-action="create_element"]'), null);
      }
      if (sc.expectedKind === 'trash_empty') {
        assert.ok(host.querySelector('.trash-icon-svg'));
        assert.equal(host.textContent.includes('\u{1F5D1}'), false);
      }
      ctrl.unmount();
      host.remove();
    }
  } finally {
    harness.cleanup();
  }
});

test('listView — Mode Corbeille (.trash-icon-svg, 0 emoji) & Zéro Trace briques inactives', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

  try {
    const rec = makeRecord({
      id: 'trash-1',
      title: 'Ancien élément',
      rankKey: 'a0',
      priorityCode: 'critique',
      trashedAtMs: 5000,
      recurrenceOriginKey: 'ser-1|2026-12-01|0',
      facets: {
        categories: { categoryIds: ['cat-x'] },
        recurrences: { isException: true },
      },
    });
    const restored: string[] = [];
    const purged: string[] = [];
    const host = doc.createElement('div');
    doc.body.appendChild(host);

    const ctrl = createListViewController({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: host,
      readOnly: false,
      includeTrashed: true,
      enabledModules: ['wbs', 'statuts'],
      records: [rec],
      doc,
      onRestoreRecord: (id) => restored.push(id),
      onPurgeRecord: (id) => purged.push(id),
    });

    assert.ok(host.querySelector('.trash-icon-svg'), 'Icône vectorielle .trash-icon-svg requise');
    assert.equal(host.textContent.includes('\u{1F5D1}'), false, 'Zéro emoji corbeille autorisé');
    assert.equal(host.querySelector('[data-list-quick-create="true"]'), null, 'Création rapide masquée en Corbeille');
    assert.equal(host.querySelector('[draggable="true"]'), null, 'Drag désactivé en Corbeille');

    // Zéro Trace : priorites, categories et recurrences désactivées
    assert.equal(host.querySelector('.cami-ico-recurrence-exception'), null, 'Zéro Trace récurrence tant que module inactif');
    assert.equal(host.querySelector('.cami-badge--priority'), null);
    assert.equal(host.querySelector('[data-list-category]'), null);

    // Activation de recurrences -> variante icône exception visible
    ctrl.update({ enabledModules: ['wbs', 'statuts', 'recurrences'] });
    assert.ok(host.querySelector('.cami-ico-recurrence-exception'), 'Variante icône exception attendue si recurrences actif');

    (host.querySelector('[data-list-restore="trash-1"]') as HTMLElement).click();
    (host.querySelector('[data-list-purge="trash-1"]') as HTMLElement).click();
    assert.deepEqual(restored, ['trash-1']);
    assert.deepEqual(purged, ['trash-1']);

    ctrl.unmount();
  } finally {
    harness.cleanup();
  }
});

test('listView — Négatif (1) Annulation : Alt+ArrowUp sur le 1er & drag sur soi-même ignorés', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

  try {
    const r1 = makeRecord({ id: 'r1', title: 'Premier', rankKey: 'a0' });
    const r2 = makeRecord({ id: 'r2', title: 'Second', rankKey: 'a2' });
    const reordered: string[] = [];
    const host = doc.createElement('div');
    doc.body.appendChild(host);

    const ctrl = createListViewController({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: host,
      readOnly: false,
      enabledModules: ['wbs', 'statuts'],
      records: [r1, r2],
      doc,
      onReorderRecord: (id) => reordered.push(id),
    });

    const row1 = host.querySelector('[data-record-id="r1"]') as HTMLElement;
    row1.dispatchEvent(new MockEvent('keydown', { key: 'ArrowUp', altKey: true, cancelable: true }) as unknown as Event);
    row1.dispatchEvent(new MockEvent('dragstart') as unknown as Event);
    row1.dispatchEvent(new MockEvent('drop', { cancelable: true }) as unknown as Event);

    assert.deepEqual(reordered, [], 'Aucune commande onReorderRecord ne doit être émise');
    assert.equal(computeReorderRankKey([r1, r2], 'r1', 0), null);
    assert.equal(computeReorderRankKey([r1, r2], 'inconnu', 1), null);
    ctrl.unmount();
  } finally {
    harness.cleanup();
  }
});

test('listView — Négatif (2) Données corrompues : cycle WBS A<->B & création rapide vide ignorée', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

  try {
    const recA = makeRecord({ id: 'cyc-a', title: 'A', rankKey: 'a0', parentId: 'cyc-b' });
    const recB = makeRecord({ id: 'cyc-b', title: 'B', rankKey: 'a2', parentId: 'cyc-a' });
    const created: string[] = [];

    const rows = buildVisibleWbsRows([recA, recB], new Set(['cyc-a', 'cyc-b']));
    assert.equal(rows.length, 2, 'Le cycle WBS ne doit ni boucler ni perdre de lignes');
    const rowIds = rows.map((r) => r.record.id).sort();
    assert.deepEqual(rowIds, ['cyc-a', 'cyc-b']);

    const host = doc.createElement('div');
    doc.body.appendChild(host);
    const ctrl = createListViewController({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: host,
      readOnly: false,
      enabledModules: ['wbs', 'statuts'],
      records: [recA, recB],
      doc,
      onQuickCreate: (title) => created.push(title),
    });

    const input = host.querySelector('[data-list-quick-create-input="true"]') as HTMLInputElement;
    input.value = '   ';
    input.dispatchEvent(new MockEvent('keydown', { key: 'Enter', cancelable: true }) as unknown as Event);
    (host.querySelector('[data-list-quick-create-add="true"]') as HTMLElement).click();
    assert.deepEqual(created, [], 'Un titre vide ou espaces uniquement doit être ignoré');

    ctrl.unmount();
  } finally {
    harness.cleanup();
  }
});

test('listView — Négatif (3) Cycle mount -> unmount -> re-mount -> unmount & readOnly strict', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

  try {
    const rec = makeRecord({ id: 'ro-1', title: 'Lecture seule', rankKey: 'a0' });
    const reordered: string[] = [];
    const host = doc.createElement('div');
    doc.body.appendChild(host);

    const ctx: ListViewMountContext = {
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: host,
      readOnly: true,
      enabledModules: ['wbs', 'statuts'],
      records: [rec],
      supportsVoiceInput: true,
      doc,
      onReorderRecord: (id) => reordered.push(id),
    };

    assert.equal(listViewPlugin.id, 'list');
    assert.equal(listViewPlugin.labelKey, 'view.list');
    assert.equal(listViewPlugin.requiredCapability, 'view:list');

    listViewPlugin.mount(ctx);
    assert.equal(host.querySelectorAll('input').length, 0, 'Aucun <input> en readOnly');
    assert.equal(host.querySelectorAll('[draggable="true"]').length, 0, 'Aucun draggable en readOnly');
    assert.equal(host.querySelector('[data-list-quick-create="true"]'), null);
    assert.equal(host.querySelector('[data-list-voice-create="true"]'), null);

    const rowBeforeUnmount = host.querySelector('[data-record-id="ro-1"]') as HTMLElement;
    listViewPlugin.unmount();
    assert.equal(host.children.length, 0, 'container.children.length === 0 après unmount');

    // Re-mount puis unmount + contrôle écouteur neutralisé
    listViewPlugin.mount({ ...ctx, readOnly: false });
    assert.equal(host.querySelectorAll('input').length, 2);
    const activeRow = host.querySelector('[data-record-id="ro-1"]') as HTMLElement;
    listViewPlugin.unmount();
    assert.equal(host.children.length, 0);

    rowBeforeUnmount.dispatchEvent(new MockEvent('keydown', { key: 'ArrowDown', altKey: true }) as unknown as Event);
    activeRow.dispatchEvent(new MockEvent('keydown', { key: 'ArrowDown', altKey: true }) as unknown as Event);
    assert.deepEqual(reordered, [], 'Zéro écouteur résiduel après unmount()');
  } finally {
    harness.cleanup();
  }
});

test('listView — P0.3 ordre QueryBus préservé (Z->A) & P1.3 priorité dynamique critique + libellé personnalisé', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;

  try {
    // P0.3 : buildVisibleWbsRows préserve l'ordre entrant (ex. tri Z -> A fourni par QueryBus)
    const zParent = makeRecord({ id: 'z', title: 'Zèbre', rankKey: 'a0' });
    const aParent = makeRecord({ id: 'a', title: 'Abeille', rankKey: 'a9' });
    const c2 = makeRecord({ id: 'c2', title: 'Sous Z', rankKey: 'a0', parentId: 'z' });
    const c1 = makeRecord({ id: 'c1', title: 'Sous A', rankKey: 'a9', parentId: 'z' });
    const rows = buildVisibleWbsRows([zParent, aParent, c2, c1], new Set(['z']));
    assert.deepEqual(rows.map((r) => r.record.id), ['z', 'c2', 'c1', 'a']);

    // P1.3 : priorité dynamique 'critique' sur actif échu, conservation 'super', et libellé personnalisé
    const nowMs = Date.UTC(2026, 11, 25, 12, 0, 0);
    const overdueNormal = makeRecord({
      id: 'ov-1',
      title: 'Échu normal',
      rankKey: 'a0',
      priorityCode: 'normale',
      dueUtcMs: nowMs - 60_000,
    });
    const overdueSuper = makeRecord({
      id: 'ov-super',
      title: 'Échu super',
      rankKey: 'a1',
      priorityCode: 'super',
      dueUtcMs: nowMs - 60_000,
    });
    const customPrioRec = makeRecord({
      id: 'cp-1',
      title: 'Client VIP',
      rankKey: 'a2',
      priorityCode: 'urgent',
      dueUtcMs: nowMs + 86_400_000,
      facets: { priorites: { customPriorityId: 'cp-vip' } },
    });

    const host = doc.createElement('div');
    doc.body.appendChild(host);
    const ctrl = createListViewController({
      carnetId: '01950000-0000-7000-8000-000000000001',
      space: makeSpace(),
      container: host,
      readOnly: false,
      enabledModules: ['wbs', 'statuts', 'priorites'],
      records: [overdueNormal, overdueSuper, customPrioRec],
      priorityLabels: { 'cp-vip': 'VIP Or' },
      nowMs,
      doc,
    });

    const ovBadge = host.querySelector('[data-record-id="ov-1"] .cami-badge--priority');
    assert.equal(ovBadge?.getAttribute('data-priority'), 'critique');
    const superBadge = host.querySelector('[data-record-id="ov-super"] .cami-badge--priority');
    assert.equal(superBadge?.getAttribute('data-priority'), 'super');
    const vipBadge = host.querySelector('[data-record-id="cp-1"] .cami-badge--priority');
    assert.equal(vipBadge?.textContent, 'VIP Or');

    ctrl.unmount();
  } finally {
    harness.cleanup();
  }
});
