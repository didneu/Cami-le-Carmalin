/**
 * @file src/__tests__/elementEditorModal.test.ts
 * @description Tests unitaires de la modale d'édition d'élément responsive 6 gabarits
 *   (Sous-tranche 4.1b.6) : bloc essentiel, sections repliables accessibles,
 *   Zéro Trace, Ctrl+S/Cmd+S, customFields, liens 3 états, Lecture seule
 *   et 3 catégories de tests négatifs obligatoires.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { BriquePlugin } from '../contracts/plugins.ts';
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import { categoriesBriquePlugin } from '../briques/categories/index.ts';
import { dureesBriquePlugin } from '../briques/durees/index.ts';
import { prioritesBriquePlugin } from '../briques/priorites/index.ts';
import { recurrencesBriquePlugin } from '../briques/recurrences/index.ts';
import { i18n } from '../i18n/i18n.ts';
import { createCommandBus } from '../kernel/commandBus.ts';
import { createEntitlementGate } from '../kernel/entitlementGate.ts';
import { createProgressBus } from '../kernel/progressBus.ts';
import { createQueryBus, createUiActionBus } from '../kernel/queryAndUiBus.ts';
import { createUndoStack } from '../kernel/undoStack.ts';
import { createUserContext } from '../kernel/userContext.ts';
import {
  createEmptyEditorDraft,
  deleteCarnetEditorRecord,
  openCarnetEditorModal,
  saveCarnetEditorDraft,
  type EditorAndNoticeDeps,
} from '../renderer/carnetEditorAndNotice.ts';
import {
  buildElementEditorDraftKey,
  createElementEditorDraftSaver,
  loadElementEditorDraft,
  purgeVaultEditorDrafts,
} from '../renderer/carnetEditorDraftHelpers.ts';
import { createBlankCanonicalRecord } from '../renderer/rendererHelpers.ts';
import { createDefaultFieldRegistry } from '../ui-kit/fieldRegistry.ts';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import {
  createElementEditorModal,
  type ElementEditorDraft,
  type ElementEditorPriorityOption,
  type ElementEditorStatusOption,
} from '../ui-kit/elementEditorModal.ts';
import { createNavigationOverlayStack } from '../ui-kit/modalStack.ts';

const STATUS_OPTIONS: readonly ElementEditorStatusOption[] = [
  { code: 'active', label: 'Activé' },
  { code: 'nouveau', label: 'Nouveau' },
  { code: 'en_attente', label: 'En attente' },
  { code: 'bloque', label: 'Bloqué' },
  { code: 'reporte', label: 'Reporté' },
  { code: 'termine', label: 'Terminé' },
  { code: 'archivable', label: 'Archivable' },
  { code: 'supprime', label: 'Supprimé' },
  { code: 'active', label: 'En révision', customId: 'st-rev' },
];

const PRIORITY_OPTIONS: readonly ElementEditorPriorityOption[] = [
  { code: null, label: 'Non prioritaire' },
  { code: 'faible', label: 'Faible' },
  { code: 'normale', label: 'Normale' },
  { code: 'important', label: 'Importante' },
  { code: 'urgent', label: 'Urgente' },
  { code: 'critique', label: 'Critique' },
  { code: 'super', label: 'Super' },
  { code: 'important', label: 'Critique client', customId: 'pr-client' },
];

function baseDraft(overrides: Partial<ElementEditorDraft> = {}): ElementEditorDraft {
  return {
    id: 'rec-1',
    title: 'Préparer le dossier',
    statusCode: 'active',
    priorityCode: 'normale',
    timeMode: 'date_only',
    startLocal: '2026-12-22',
    endLocal: '2026-12-23',
    startTz: null,
    endTz: null,
    dueLocal: '2026-12-24',
    reminders: [],
    parentId: null,
    plannedMinutes: 60,
    actualMinutes: 30,
    categoryIds: [],
    customFieldValues: {},
    facets: {
      core: {
        description: 'Description initiale',
        notes: '',
      },
    },
    createdAtMs: Date.UTC(2026, 11, 20, 9, 0, 0),
    updatedAtMs: Date.UTC(2026, 11, 21, 10, 0, 0),
    ...overrides,
  };
}

function setControlValue(el: Element | null, value: string, eventType = 'input'): void {
  assert.ok(el, 'Champ attendu introuvable');
  const ctrl = el as unknown as HTMLInputElement;
  ctrl.value = value;
  ctrl.dispatchEvent(new MockEvent(eventType, { bubbles: true }) as unknown as Event);
}

function dispatchCtrlS(doc: Document): MockEvent {
  const ev = new MockEvent('keydown', {
    key: 's',
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  doc.dispatchEvent(ev as unknown as Event);
  return ev;
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function createHarnessStack() {
  const harness = installDomHarness();
  const stack = createNavigationOverlayStack({
    win: harness.window as unknown as Window,
    doc: harness.document as unknown as Document,
  });
  const doc = harness.document as unknown as Document;
  return { harness, stack, doc };
}

test('ElementEditorModal — Création : focus initial, montage réel priorites/durees, fuseaux IANA (zoned), capacité et Ctrl+S', async () => {
  const { harness, stack, doc } = createHarnessStack();
  try {
    let saved: ElementEditorDraft | null = null;
    const capacityCalls: Array<string | null> = [];
    const spaceStub: CanonicalSpace = {
      id: 'carnet-p13-1',
      kind: 'carnet',
      name: 'Projets 2026',
      templateId: '01-carnet-echeances',
      payload: {
        enabledModules: ['priorites', 'durees'],
        customPriorities: [{ id: 'pr-client', label: 'Critique client', baseCode: 'important' }],
      },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    };
    const editor = createElementEditorModal({
      mode: 'create',
      record: baseDraft({
        id: undefined,
        title: '',
        timeMode: 'date_only',
        facets: {
          core: { description: 'Description initiale', notes: '' },
          durees: { plannedMinutes: 60, actualMinutes: 30 },
        },
      }),
      carnetToneId: '1',
      carnetName: 'Projets 2026',
      enabledModules: ['priorites', 'durees'],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onEvaluateCapacity: (dateLocal) => {
        capacityCalls.push(dateLocal);
        if (dateLocal === '2026-12-28') {
          return { message: 'Journée déjà chargée (6h)', level: 'warn' };
        }
        return { message: 'Capacité confortable', level: 'info' };
      },
      onMountBriqueSection: (key, host, curDraft, onPatch) => {
        const abort = new AbortController();
        const plugin: BriquePlugin<HTMLElement> | null =
          key === 'priorites'
            ? prioritesBriquePlugin
            : key === 'durees'
              ? dureesBriquePlugin
              : null;
        if (!plugin) return undefined;
        void plugin.mount({
          carnetId: spaceStub.id,
          space: spaceStub,
          container: host,
          readOnly: false,
          enabledModules: ['priorites', 'durees'],
          signal: abort.signal,
          doc,
          i18n,
          record: { ...curDraft, id: 'tmp-draft', hlcUpdated: '' },
          onFacetChange: (change: Record<string, unknown>) => {
            const nextFacets = { ...curDraft.facets };
            if (change.facet && typeof change.facet === 'object') {
              nextFacets[key] = change.facet as Record<string, never>;
            }
            const patch: Partial<ElementEditorDraft> = { facets: nextFacets };
            if (key === 'priorites') {
              if ('priorityCode' in change) patch.priorityCode = change.priorityCode as ElementEditorDraft['priorityCode'];
              if ('customPriorityId' in change) patch.customPriorityId = change.customPriorityId as string | null;
            }
            if (key === 'durees') {
              if ('plannedMinutes' in change) patch.plannedMinutes = change.plannedMinutes as number | null;
              if ('actualMinutes' in change) patch.actualMinutes = change.actualMinutes as number | null;
            }
            onPatch(patch);
            return true;
          },
        } as never);
        return () => abort.abort();
      },
      onSave: (draft) => {
        saved = draft;
      },
      doc,
      stack,
    });

    editor.open();
    await flushMicrotasks();
    const titleEl = editor.modal.element.querySelector('[data-editor-field="title"]');
    assert.ok(harness.document.activeElement === titleEl, 'Le champ Titre doit recevoir le focus initial');
    assert.equal(editor.modal.element.querySelector('[data-editor-field="startTz"]'), null);
    assert.equal(editor.modal.element.querySelector('[data-editor-field="endTz"]'), null);
    assert.ok(editor.modal.element.querySelector('[data-editor-brique-slot="priorites"] .cami-brique-priority-select'));
    assert.ok(editor.modal.element.querySelector('[data-editor-brique-slot="durees"] input[name="plannedMinutes"]'));

    // Bascule en mode 'zoned' -> affiche startTz et endTz
    setControlValue(editor.modal.element.querySelector('[data-editor-field="timeMode"]'), 'zoned', 'change');
    const startTzEl = editor.modal.element.querySelector('[data-editor-field="startTz"]');
    const endTzEl = editor.modal.element.querySelector('[data-editor-field="endTz"]');
    assert.ok(startTzEl);
    assert.ok(endTzEl);

    setControlValue(titleEl, '  Rendez-vous client  ');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="description"]'), 'Ordre du jour');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="statusCode"]'), 'active::st-rev', 'change');
    setControlValue(editor.modal.element.querySelector('.cami-brique-priority-select'), 'custom:pr-client', 'change');
    setControlValue(startTzEl, 'Europe/Paris');
    setControlValue(endTzEl, 'America/New_York');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="startLocal"]'), '2026-12-28');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="endLocal"]'), '2026-12-28');
    setControlValue(editor.modal.element.querySelector('input[name="plannedMinutes"]'), '90', 'change');
    await flushMicrotasks();
    setControlValue(editor.modal.element.querySelector('input[name="actualMinutes"]'), '45', 'change');
    await flushMicrotasks();

    const capEl = editor.modal.element.querySelector('[data-editor-callout="capacity"]');
    assert.ok(capEl);
    assert.equal(capEl.textContent, 'Journée déjà chargée (6h)');
    assert.equal(capEl.getAttribute('data-capacity-level'), 'warn');
    assert.ok(capacityCalls.includes('2026-12-28'));

    // Retour en 'floating' -> masque les fuseaux IANA
    setControlValue(editor.modal.element.querySelector('[data-editor-field="timeMode"]'), 'floating', 'change');
    assert.equal(editor.modal.element.querySelector('[data-editor-field="startTz"]'), null);
    assert.equal(editor.modal.element.querySelector('[data-editor-field="endTz"]'), null);

    // Sauvegarde par raccourci Ctrl+S
    const ev = dispatchCtrlS(doc);
    assert.equal(ev.defaultPrevented, true);
    await flushMicrotasks();

    assert.ok(saved);
    const out = saved as ElementEditorDraft;
    assert.equal(out.title, 'Rendez-vous client');
    assert.equal(out.statusCode, 'active');
    assert.equal(out.customStatusId, 'st-rev');
    assert.equal(out.priorityCode, 'important');
    assert.equal(out.customPriorityId, 'pr-client');
    assert.equal(out.facets.core.description, 'Ordre du jour');
    assert.equal(out.plannedMinutes, 90);
    assert.equal(out.actualMinutes, 45);
    assert.equal(out.startTz, 'Europe/Paris');
    assert.equal(out.endTz, 'America/New_York');
    assert.equal(editor.isOpen(), false);
  } finally {
    prioritesBriquePlugin.unmount();
    dureesBriquePlugin.unmount();
    stack.dispose();
    harness.cleanup();
  }
});

test('ElementEditorModal — Édition : sections repliables, rappels, WBS, liens 3 états, champs libres et notes', async () => {
  const { harness, stack, doc } = createHarnessStack();
  try {
    let openedLinkId: string | null = null;
    let saved: ElementEditorDraft | null = null;
    const customFields: readonly FieldDefinition[] = [
      { fieldId: 'cf_url', customLabel: 'Site web', type: 'url', order: 0 },
      { fieldId: 'cf_email', customLabel: 'Courriel', type: 'email', order: 1 },
      { fieldId: 'cf_phone', customLabel: 'Téléphone', type: 'phone', order: 2 },
      { fieldId: 'cf_address', customLabel: 'Adresse', type: 'address', order: 3 },
      { fieldId: 'cf_date', customLabel: 'Date cible', type: 'date', order: 4 },
      { fieldId: 'cf_dt', customLabel: 'Horodatage', type: 'datetime', order: 5 },
    ];
    const editor = createElementEditorModal({
      mode: 'edit',
      record: baseDraft({
        id: 'rec-parent',
        reminders: [{ id: 'r-1', kind: 'relative', value: 1, unit: 'month', anchor: 'due', label: 'Alerte' }],
      }),
      carnetToneId: '4',
      enabledModules: ['priorites', 'categories:cat-1', 'recurrences'],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      parentCandidates: [
        { id: 'rec-parent', title: 'Moi-même' },
        { id: 'rec-child', title: 'Sous-élément', isDescendant: true },
        { id: 'rec-desc-2', title: 'Petit-enfant' },
        { id: 'rec-root', title: 'Racine valide' },
      ],
      descendantIds: ['rec-desc-2'],
      categoryOptions: [
        { id: 'c1', label: 'Finance', toneId: '5' },
        { id: 'c2', label: 'Urgent', toneId: '8' },
      ],
      customFields,
      links: [
        { linkId: 'l1', targetId: 't-active', label: 'Contrat actif', state: 'active' },
        { linkId: 'l2', targetId: 't-trash', label: 'Devis brouillon', state: 'trashed' },
        { linkId: 'l3', targetId: 't-gone', label: 'Ancien mémo', state: 'deleted' },
      ],
      onOpenLinkedRecord: (id) => {
        openedLinkId = id;
      },
      onSave: (draft) => {
        saved = draft;
      },
      doc,
      stack,
    });

    editor.open();
    const root = editor.modal.element;

    // Pied lecture seule permanent en édition
    const stamps = root.querySelector('.cami-editor-timestamps');
    assert.ok(stamps?.textContent?.includes('Créé le'));
    assert.ok(stamps?.textContent?.includes('Modifié le'));

    // Accordéon accessible : WBS fermé -> clic -> ouvert
    const wbsBtn = root.querySelector('[data-editor-section="wbs"] .cami-editor-accordion-btn') as HTMLButtonElement;
    const wbsPanelId = wbsBtn.getAttribute('aria-controls');
    assert.ok(wbsPanelId);
    assert.equal(wbsBtn.getAttribute('aria-expanded'), 'false');
    wbsBtn.click();
    assert.equal(wbsBtn.getAttribute('aria-expanded'), 'true');
    const wbsPanel = root.querySelector(`#${wbsPanelId}`);
    assert.equal(wbsPanel?.hasAttribute('hidden'), false);

    // WBS exclut soi-même et descendants
    const parentSel = root.querySelector('[data-editor-field="parentId"]') as unknown as HTMLSelectElement;
    const optionValues = Array.from(parentSel.querySelectorAll('option')).map((o) => o.getAttribute('value'));
    assert.deepEqual(optionValues, ['', 'rec-root']);
    setControlValue(parentSel, 'rec-root', 'change');

    // Rappels : callout .ics VALARM présent et section ouverte car 1 rappel
    assert.ok(root.querySelector('[data-editor-callout="ics-valarm"]')?.textContent?.includes('VALARM'));
    const remRow = root.querySelector('[data-reminder-index="0"]');
    assert.ok(remRow);

    // Catégories natives (sans onMountBriqueSection)
    const catPill = root.querySelector('.cami-editor-category-pill') as HTMLButtonElement;
    assert.equal(catPill.getAttribute('aria-pressed'), 'false');
    catPill.click();
    assert.equal(catPill.getAttribute('aria-pressed'), 'true');

    // Liens 3 états
    const activeBtn = root.querySelector('[data-link-state="active"] .cami-editor-link-open') as HTMLButtonElement;
    activeBtn.click();
    assert.equal(openedLinkId, 't-active');
    assert.equal(
      root.querySelector('[data-link-state="trashed"] .cami-editor-link-badge')?.textContent,
      'Dans la corbeille'
    );
    assert.equal(
      root.querySelector('[data-link-state="deleted"] .cami-editor-link-badge')?.textContent,
      'Élément supprimé'
    );

    // Champs libres (6 types inclus)
    for (const f of customFields) {
      assert.ok(root.querySelector(`[data-custom-field-id="${f.fieldId}"]`));
    }
    setControlValue(root.querySelector('[data-custom-field-id="cf_url"] input'), 'https://example.test');
    setControlValue(root.querySelector('[data-custom-field-id="cf_email"] input'), 'a@example.test');
    setControlValue(root.querySelector('[data-custom-field-id="cf_phone"] input'), '+33123456789');
    setControlValue(root.querySelector('[data-custom-field-id="cf_address"] textarea'), '10 rue de la Paix');

    // Notes privées
    setControlValue(root.querySelector('[data-editor-field="notes"]'), 'Note confidentielle');

    const saveBtn = root.querySelector('[data-editor-action="save"]') as HTMLButtonElement;
    saveBtn.click();
    await flushMicrotasks();

    assert.ok(saved);
    const out = saved as ElementEditorDraft;
    assert.equal(out.parentId, 'rec-root');
    assert.deepEqual(out.categoryIds, ['c1']);
    assert.equal(out.customFieldValues?.cf_url, 'https://example.test');
    assert.equal(out.customFieldValues?.cf_email, 'a@example.test');
    assert.equal(out.customFieldValues?.cf_phone, '+33123456789');
    assert.equal(out.customFieldValues?.cf_address, '10 rue de la Paix');
    assert.equal(out.facets.core.notes, 'Note confidentielle');
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('ElementEditorModal — Zéro Trace : aucune trace de priorites, durees, categories ni recurrences si désactivés', async () => {
  const { harness, stack, doc } = createHarnessStack();
  try {
    const editor = createElementEditorModal({
      mode: 'edit',
      record: baseDraft(),
      carnetToneId: '6',
      enabledModules: [],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onSave: () => undefined,
      doc,
      stack,
    });
    editor.open();
    const root = editor.modal.element;
    assert.equal(root.querySelector('[data-editor-field="priorityCode"]'), null);
    assert.equal(root.querySelector('[data-editor-field="plannedMinutes"]'), null);
    assert.equal(root.querySelector('[data-editor-field="actualMinutes"]'), null);
    assert.equal(root.querySelector('[data-editor-section="categories"]'), null);
    assert.equal(root.querySelector('[data-editor-section="recurrences"]'), null);
    await editor.close('programmatic');
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('ElementEditorModal — Négatif (1) Annulation / Rollback : garde dirty et brouillon original intact', async () => {
  const { harness, stack, doc } = createHarnessStack();
  try {
    const original = baseDraft();
    const snapshot = JSON.stringify(original);
    let saveCalls = 0;

    const editor = createElementEditorModal({
      mode: 'edit',
      record: original,
      carnetToneId: '2',
      enabledModules: ['priorites'],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onSave: () => {
        saveCalls += 1;
      },
      doc,
      stack,
    });
    editor.open();

    setControlValue(editor.modal.element.querySelector('[data-editor-field="title"]'), 'Titre temporaire');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="description"]'), 'Modifiée');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="statusCode"]'), 'reporte', 'change');

    // Tentative de fermeture -> dialogue dirty ouvert ; annuler le dialogue garde la modale ouverte
    const closeAttempt1 = editor.close('close_button');
    await flushMicrotasks();
    const confirmCancel = doc.querySelector('[data-confirm-action="cancel"]') as HTMLButtonElement | null;
    assert.ok(confirmCancel);
    confirmCancel.click();
    assert.equal(await closeAttempt1, false);
    assert.equal(editor.isOpen(), true);

    // Seconde tentative -> confirmer l'abandon
    const closeAttempt2 = editor.close('close_button');
    await flushMicrotasks();
    const confirmDiscard = doc.querySelector('[data-confirm-action="confirm"]') as HTMLButtonElement | null;
    assert.ok(confirmDiscard);
    confirmDiscard.click();
    assert.equal(await closeAttempt2, true);

    assert.equal(saveCalls, 0);
    assert.equal(JSON.stringify(original), snapshot);
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('ElementEditorModal — Négatif (2) Saisies invalides : titre vide, endLocal < startLocal, rappel négatif et durée négative', async () => {
  const { harness, stack, doc } = createHarnessStack();
  try {
    let saveCalls = 0;
    const editor = createElementEditorModal({
      mode: 'edit',
      record: baseDraft({ plannedMinutes: -15 }),
      carnetToneId: '8',
      enabledModules: ['durees'],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onSave: () => {
        saveCalls += 1;
      },
      doc,
      stack,
    });
    editor.open();
    const root = editor.modal.element;

    setControlValue(root.querySelector('[data-editor-field="title"]'), '   ');
    setControlValue(root.querySelector('[data-editor-field="startLocal"]'), '2026-12-28');
    setControlValue(root.querySelector('[data-editor-field="endLocal"]'), '2026-12-20');

    const addRemBtn = root.querySelector('[data-editor-action="add-reminder"]') as HTMLButtonElement;
    addRemBtn.click();
    setControlValue(root.querySelector('[data-reminder-value="0"]'), '-5');

    const saveBtn = root.querySelector('[data-editor-action="save"]') as HTMLButtonElement;
    saveBtn.click();
    await flushMicrotasks();

    assert.equal(saveCalls, 0);
    assert.equal(editor.isOpen(), true);
    assert.equal(root.querySelector('[data-editor-field="title"]')?.getAttribute('aria-invalid'), 'true');
    assert.equal(root.querySelector('[data-editor-field="endLocal"]')?.getAttribute('aria-invalid'), 'true');
    const saveErr = root.querySelector('.cami-editor-save-error');
    assert.ok(saveErr && !saveErr.hasAttribute('hidden'));
    const remErr = root.querySelector('.cami-editor-reminder-error');
    assert.ok(remErr && !remErr.hasAttribute('hidden'));

    // Vérifier endLocal < startLocal toléré lorsque timeMode === 'none' (C3-3)
    setControlValue(root.querySelector('[data-editor-field="timeMode"]'), 'none', 'change');
    assert.equal(root.querySelector('[data-editor-field="endLocal"]')?.getAttribute('aria-invalid'), null);
    await editor.close('programmatic');
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('ElementEditorModal — Négatif (2b) Erreur asynchrone onSave affiche une alerte et bloque la fermeture', async () => {
  const { harness, stack, doc } = createHarnessStack();
  try {
    const editor = createElementEditorModal({
      mode: 'create',
      record: baseDraft({ id: undefined, title: 'Test erreur' }),
      carnetToneId: '9',
      enabledModules: [],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onSave: async () => {
        throw new Error('Echec disque simulé');
      },
      doc,
      stack,
    });
    editor.open();
    (editor.modal.element.querySelector('[data-editor-action="save"]') as HTMLButtonElement).click();
    await flushMicrotasks();

    assert.equal(editor.isOpen(), true);
    const errEl = editor.modal.element.querySelector('.cami-editor-save-error');
    assert.ok(errEl && !errEl.hasAttribute('hidden'));
    assert.ok(errEl.textContent && errEl.textContent.length > 0);
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('ElementEditorModal — Négatif (3) Cycle ouvrir → fermer → rouvrir, démontage briques, zéro Ctrl+S résiduel et mode Lecture seule', async () => {
  const { harness, stack, doc } = createHarnessStack();
  try {
    const mountedKeys: string[] = [];
    const unmountedKeys: string[] = [];
    let saveCalls = 0;

    const makeEditor = (readOnly = false) => createElementEditorModal({
      mode: 'edit',
      record: baseDraft({
        timeMode: 'zoned',
        startTz: 'Europe/Paris',
        endTz: 'UTC',
      }),
      carnetToneId: '5',
      enabledModules: ['priorites', 'durees', 'categories', 'recurrences'],
      readOnly,
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onSave: () => {
        saveCalls += 1;
      },
      onDelete: () => undefined,
      onMountBriqueSection: (key, host) => {
        mountedKeys.push(key);
        const marker = doc.createElement('span');
        marker.textContent = `module:${key}`;
        host.appendChild(marker);
        return () => {
          unmountedKeys.push(key);
        };
      },
      doc,
      stack,
    });

    const first = makeEditor(false);
    first.open();
    assert.deepEqual(mountedKeys, ['priorites', 'durees', 'categories', 'recurrences']);
    assert.equal(doc.querySelectorAll('.cami-editor-modal').length, 1);

    await first.close('programmatic');
    assert.equal(doc.querySelectorAll('.cami-editor-modal').length, 0);
    assert.equal(unmountedKeys.length, 4);

    // Ctrl+S après fermeture ne déclenche plus onSave
    dispatchCtrlS(doc);
    await flushMicrotasks();
    assert.equal(saveCalls, 0);

    // Réouverture en mode Lecture seule strict
    const ro = makeEditor(true);
    ro.open();
    assert.equal(doc.querySelectorAll('.cami-editor-modal').length, 1);
    assert.equal(ro.modal.element.querySelectorAll('input').length, 0);
    assert.equal(ro.modal.element.querySelectorAll('textarea').length, 0);
    assert.equal(ro.modal.element.querySelectorAll('select').length, 0);
    assert.equal(ro.modal.element.querySelector('[data-editor-action="save"]'), null);
    assert.equal(ro.modal.element.querySelector('[data-editor-action="delete"]'), null);

    dispatchCtrlS(doc);
    await flushMicrotasks();
    assert.equal(saveCalls, 0);

    await ro.close('programmatic');
    assert.equal(doc.querySelectorAll('.cami-editor-modal').length, 0);
    assert.equal(unmountedKeys.length, 8);
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('ElementEditorModal — CSS 6 gabarits responsive et règles @media print', () => {
  const baseCss = fs.readFileSync(path.resolve('src/theme/base.css'), 'utf8');
  const printCss = fs.readFileSync(path.resolve('src/theme/print.css'), 'utf8');

  assert.match(baseCss, /\.cami-editor-modal\b/);
  assert.match(baseCss, /\.cami-editor-grid\b/);
  assert.match(baseCss, /max-width:\s*480px/);
  assert.match(baseCss, /min-width:\s*481px.*max-width:\s*640px/);
  assert.match(baseCss, /min-width:\s*641px.*max-width:\s*900px/);
  assert.match(baseCss, /min-width:\s*901px.*max-width:\s*1199px/);
  assert.match(baseCss, /min-width:\s*1200px.*max-width:\s*1599px/);
  assert.match(baseCss, /min-width:\s*1600px/);

  assert.match(printCss, /\.cami-editor-accordion-btn/);
  assert.match(printCss, /\.cami-editor-footer-row/);
});

test('ElementEditorModal — P1.7 : plafond MAX_DURATION_MINUTES, troncature date_only & accordéon récurrence auto-ouvert', async () => {
  const { harness, stack, doc } = createHarnessStack();
  try {
    let savedDraft: Record<string, unknown> | null = null;
    const editorBlocked = createElementEditorModal({
      mode: 'edit',
      record: baseDraft({
        plannedMinutes: 999999,
        timeMode: 'date_only',
        startLocal: '2026-12-25T09:30',
        endLocal: '2026-12-26T18:00',
        facets: { recurrences: { rule: { frequency: 'weekly', interval: 1 } } },
      }),
      carnetToneId: '3',
      enabledModules: ['durees', 'recurrences'],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onSave: (draft) => {
        savedDraft = draft as unknown as Record<string, unknown>;
      },
      doc,
      stack,
    });
    editorBlocked.open();
    const root = editorBlocked.modal.element;

    // Accordéon récurrence auto-ouvert quand facets.recurrences est déjà présent
    const recBtn = root.querySelector('[data-editor-section="recurrences"] .cami-editor-accordion-btn');
    assert.equal(recBtn?.getAttribute('aria-expanded'), 'true');

    // Rejet d'une durée > MAX_DURATION_MINUTES (525600)
    (root.querySelector('[data-editor-action="save"]') as HTMLButtonElement).click();
    await flushMicrotasks();
    assert.equal(savedDraft, null);
    assert.equal(root.querySelector('.cami-editor-save-error')?.hasAttribute('hidden'), false);
    await editorBlocked.close('programmatic');

    // Valeur valide -> sauvegarde réussie et dates tronquées à YYYY-MM-DD en mode date_only
    const editorOk = createElementEditorModal({
      mode: 'edit',
      record: baseDraft({
        plannedMinutes: 60,
        timeMode: 'date_only',
        startLocal: '2026-12-25T09:30',
        endLocal: '2026-12-26T18:00',
        facets: { recurrences: { rule: { frequency: 'weekly', interval: 1 } } },
      }),
      carnetToneId: '3',
      enabledModules: ['durees', 'recurrences'],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onSave: (draft) => {
        savedDraft = draft as unknown as Record<string, unknown>;
      },
      doc,
      stack,
    });
    editorOk.open();
    (editorOk.modal.element.querySelector('[data-editor-action="save"]') as HTMLButtonElement).click();
    await flushMicrotasks();
    assert.ok(savedDraft !== null);
    assert.equal((savedDraft as { startLocal?: string }).startLocal, '2026-12-25');
    assert.equal((savedDraft as { endLocal?: string }).endLocal, '2026-12-26');
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('Couture réelle modale éditeur → brique Récurrences sans mock : ancrage dynamique, synchro live, blocage sans date et cycle unmount', async () => {
  const { harness, stack, doc } = createHarnessStack();
  const createdRecords: CanonicalRecord[] = [];
  const dataPortMock = {
    init: async () => ({ ok: true as const, schemaVersion: 1, integrityOk: true, migratedFrom: 0, recoveredFromBackup: false }),
    close: async () => {},
    getRecord: async () => ({ record: null }),
    queryRecords: async () => ({ page: { items: [], totalCount: 0, hasMore: false } }),
    getSpace: async () => ({ space: null }),
    listSpaces: async () => ({ spaces: [] }),
    listLinks: async () => ({ links: [] }),
    upsertRecord: async (rec: CanonicalRecord) => {
      createdRecords.push(rec);
      return { recordId: rec.id, hlc: '0000000000001-0000-dev' };
    },
    upsertSpace: async (sp: CanonicalSpace) => ({ spaceId: sp.id, hlc: '0000000000001-0000-dev' }),
  };
  const userContext = createUserContext();
  const commandBus = createCommandBus({
    dataPort: dataPortMock as never,
    userContext,
    entitlementGate: createEntitlementGate(),
    undoStack: createUndoStack(),
    now: () => 1_766_200_000_000,
  });
  const deps: EditorAndNoticeDeps = {
    commandBus,
    queryBus: createQueryBus({ dataPort: dataPortMock as never }),
    uiActionBus: createUiActionBus(),
    progressBus: createProgressBus(),
    userContext,
    fieldRegistry: createDefaultFieldRegistry(i18n),
    stack,
    i18nSvc: i18n,
    nowFn: () => 1_766_200_000_000,
    isDisposed: () => false,
    getBriqueLoader: (id) => (id === 'recurrences' ? async () => recurrencesBriquePlugin : undefined),
    mountSingleBrique: async (loader, space, slot, instanceId, readOnly, enabledModules, signal, _isAborted, onMounted, extraCtx) => {
      const plugin = await loader();
      plugin.mount({
        container: slot,
        carnetId: space.id,
        space,
        instanceId,
        readOnly,
        enabledModules,
        signal,
        ...(extraCtx ?? {}),
      } as never);
      onMounted(plugin);
      return true;
    },
    safeUnmount: (p) => { void p.unmount(); },
    onBlockedResult: () => {},
    onSavedToast: () => {},
    onRequestRefresh: async () => {},
    runInternalDispatch: (fn) => fn(),
  };

  try {
    const customFields: readonly FieldDefinition[] = [
      { fieldId: 'cf_echeance_ext', customLabel: 'Échéance externe', type: 'date', order: 0 },
    ];
    const space: CanonicalSpace = {
      id: 'carnet-couture-rec',
      kind: 'carnet',
      name: 'Carnet Couture',
      templateId: '1',
      payload: {
        enabledModules: ['recurrences'],
        defaultTimeMode: 'floating',
        customFields: customFields as never,
      },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    };

    const ctrl = openCarnetEditorModal(deps, {
      doc,
      mode: 'create',
      space,
      activeTableId: null,
      readOnly: false,
      customFields,
    }, () => {});
    await flushMicrotasks();
    await flushMicrotasks();

    const root = ctrl.modal.element;
    assert.equal(ctrl.getDraft().timeMode, 'floating', 'defaultTimeMode du Carnet doit être repris');

    assert.equal(root.querySelector('select[name="anchor"]'), null, 'Aucun sélecteur d’ancrage par élément ne doit être monté');
    const anchorInfo = root.querySelector('[data-recurrence-anchor-info="true"]');
    assert.ok(anchorInfo, 'La mention lecture seule de la date principale du Carnet doit être montée');
    assert.equal(anchorInfo.getAttribute('data-recurrence-anchor'), 'start');
    assert.equal(
      anchorInfo.textContent,
      i18n.t('brique.recurrences.anchor_readonly_carnet', { field: 'Date de début' })
    );
    const noAnchorWarn = root.querySelector('[data-recurrence-warning="no-anchor"]');
    assert.ok(noAnchorWarn && noAnchorWarn.hasAttribute('hidden'));

    // Activation récurrence sans date -> avertissement 4B + erreur explicite + blocage sauvegarde
    setControlValue(root.querySelector('[data-editor-field="title"]'), 'Récurrence sans date');
    setControlValue(root.querySelector('select[name="frequency"]'), 'weekly', 'change');
    assert.equal(noAnchorWarn.hasAttribute('hidden'), false);
    assert.equal(
      noAnchorWarn.textContent,
      i18n.t('brique.recurrences.anchor_empty_warning', { field: 'Date de début' })
    );
    const recErr = root.querySelector('.cami-brique-recurrence-error');
    assert.ok(recErr && !recErr.hasAttribute('hidden'));
    assert.equal(recErr.textContent, i18n.t('brique.recurrences.error_anchor_required'));
    (root.querySelector('.cami-brique-recurrence-actions button.cami-btn--primary') as HTMLButtonElement).click();
    await flushMicrotasks();
    assert.equal(createdRecords.length, 0);

    // Saisie de startLocal seul après ouverture -> repère DD/MM/YYYY, synchro byMonthDay / byWeekdays et masquage alerte 4B
    setControlValue(root.querySelector('[data-editor-field="startLocal"]'), '2026-06-11T14:00'); // jeudi (4), jour 11
    assert.equal(
      anchorInfo.textContent,
      i18n.t('brique.recurrences.anchor_readonly_carnet', { field: 'Date de début (11/06/2026)' })
    );
    assert.equal((root.querySelector('input[name="byMonthDay"]') as unknown as HTMLInputElement).value, '11');
    assert.equal(root.querySelector('button[data-weekday="4"]')?.getAttribute('aria-pressed'), 'true');
    assert.ok(recErr.hasAttribute('hidden'), 'L’erreur d’ancre vide doit disparaître dès qu’une date est saisie');
    assert.ok(noAnchorWarn.hasAttribute('hidden'), 'L’alerte 4B doit disparaître dès que la date principale est renseignée');

    // Fermeture propre -> démonte la brique et vide le DOM modal
    await ctrl.close('programmatic');
    assert.equal(doc.querySelectorAll('.cami-editor-modal').length, 0);

    // Sans defaultTimeMode et sans récurrence : startLocal saisi n'est JAMAIS effacé silencieusement
    const plainSpace: CanonicalSpace = {
      ...space,
      id: 'carnet-plain',
      payload: { enabledModules: [] },
    };
    const emptyDraft = createEmptyEditorDraft(plainSpace);
    assert.equal(emptyDraft.timeMode, 'none');

    await saveCarnetEditorDraft(deps, {
      doc,
      mode: 'create',
      space: plainSpace,
      activeTableId: null,
      readOnly: false,
    }, {
      ...emptyDraft,
      title: 'Rendez-vous ponctuel',
      startLocal: '2026-07-04',
    });
    assert.equal(createdRecords.length, 1);
    assert.equal(createdRecords[0].timeMode, 'date_only');
    assert.equal(createdRecords[0].startLocal, '2026-07-04');

    await saveCarnetEditorDraft(deps, {
      doc,
      mode: 'create',
      space: plainSpace,
      activeTableId: null,
      readOnly: false,
    }, {
      ...emptyDraft,
      title: 'Réunion avec heure',
      startLocal: '2026-07-04T09:30',
    });
    assert.equal(createdRecords.length, 2);
    assert.equal(createdRecords[1].timeMode, 'floating');
    assert.equal(createdRecords[1].startLocal, '2026-07-04T09:30');
  } finally {
    recurrencesBriquePlugin.unmount();
    stack.dispose();
    harness.cleanup();
  }
});

test('ElementEditorModal — P1.2 : sauvegarde récurrence sur ancre custom seule et blocage 4B sur ancre due vide', async () => {
  const { harness, stack, doc } = createHarnessStack();
  try {
    // Cas 1 : Carnet ancré sur custom:cf_audit avec SEULEMENT la date custom renseignée -> sauvegarde autorisée
    let savedCustom: unknown = null;
    const editorCustom = createElementEditorModal({
      mode: 'edit',
      carnetPrimaryDateField: 'custom:cf_audit',
      record: baseDraft({
        title: 'Audit annuel',
        startLocal: '',
        dueLocal: '',
        endLocal: '',
        customFieldValues: { cf_audit: '2026-10-18' },
        facets: { recurrences: { enabled: true, rule: { frequency: 'yearly', interval: 1 } } },
      }),
      carnetToneId: '1',
      enabledModules: ['recurrences'],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      customFields: [{ fieldId: 'cf_audit', customLabel: 'Date audit', type: 'date', order: 0 }],
      onFormatRecurrenceSummary: (d) => {
        const res = recurrencesBriquePlugin.formatRecordSummary?.({
          record: { ...d, id: d.id ?? 'rec-custom', ownerCarnetId: 'c1', kind: 'element' } as never,
          space: { id: 'c1', payload: { primaryDateField: 'custom:cf_audit' } } as never,
          enabledModules: ['recurrences'],
          carnetPrimaryDateField: 'custom:cf_audit',
          nowMs: Date.UTC(2026, 9, 18),
        });
        if (typeof res === 'string' && res.trim().length > 0) return res;
        if (Array.isArray(res) && res.length > 0 && typeof res[0]?.label === 'string') return res[0].label;
        return 'Chaque année';
      },
      onSave: (draft) => {
        savedCustom = draft;
      },
      doc,
      stack,
    });
    editorCustom.open();
    const customRoot = editorCustom.modal.element;
    const recSummaryEl = customRoot.querySelector('[data-editor-section="recurrences"] .cami-editor-accordion-summary');
    assert.ok(recSummaryEl && (recSummaryEl.textContent ?? '').length > 0, 'Résumé court récurrence attendu');

    (customRoot.querySelector('[data-editor-action="save"]') as HTMLButtonElement).click();
    await flushMicrotasks();
    assert.ok(savedCustom !== null, 'La sauvegarde doit réussir quand seule la date principale custom est remplie');

    // Cas 2 : Carnet ancré sur 'due', startLocal rempli mais dueLocal vide -> blocage 4B
    let savedDue: unknown = null;
    const editorDue = createElementEditorModal({
      mode: 'edit',
      carnetPrimaryDateField: 'due',
      record: baseDraft({
        title: 'Échéance récurrente sans dueLocal',
        startLocal: '2026-06-01',
        dueLocal: '',
        facets: { recurrences: { enabled: true, rule: { frequency: 'monthly', interval: 1 } } },
      }),
      carnetToneId: '1',
      enabledModules: ['recurrences'],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onSave: (draft) => {
        savedDue = draft;
      },
      doc,
      stack,
    });
    editorDue.open();
    const dueRoot = editorDue.modal.element;
    (dueRoot.querySelector('[data-editor-action="save"]') as HTMLButtonElement).click();
    await flushMicrotasks();
    assert.equal(savedDue, null, 'La sauvegarde doit être bloquée tant que la date principale due est vide');
    const dueBanner = dueRoot.querySelector('.cami-editor-save-error');
    assert.ok(dueBanner && !dueBanner.hasAttribute('hidden'), 'Bannière erreur ancre requise attendue');

    await editorDue.close('programmatic');
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('Brouillon automatique — bandeau restaurer/ignorer, onDraftChange et silence en lecture seule', async () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;
  const stack = createNavigationOverlayStack({ doc });
  try {
    const changes: string[] = [];
    let discardedCount = 0;
    const editor = createElementEditorModal({
      mode: 'edit',
      record: baseDraft({ title: 'Titre initial', facets: { core: { description: 'Desc orig' } } }),
      restorableDraft: baseDraft({
        title: 'Titre brouillon',
        facets: { core: { description: 'Desc brouillon' } },
      }),
      carnetToneId: '1',
      enabledModules: [],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onDraftChange: (d) => changes.push(d.title),
      onDiscardDraft: () => {
        discardedCount += 1;
      },
      onSave: () => undefined,
      doc,
      stack,
    });
    editor.open();
    const root = editor.modal.element;
    const banner = root.querySelector('[data-editor-draft-banner="true"]');
    assert.ok(banner, 'Le bandeau brouillon doit être affiché');

    // Restauration
    (root.querySelector('[data-editor-draft-action="restore"]') as HTMLButtonElement).click();
    assert.equal(root.querySelector('[data-editor-draft-banner="true"]'), null);
    const titleInput = root.querySelector('[data-editor-field="title"]') as HTMLInputElement;
    assert.equal(titleInput.value, 'Titre brouillon');
    assert.equal(editor.getDraft().facets.core && (editor.getDraft().facets.core as Record<string, unknown>).description, 'Desc brouillon');
    assert.ok(changes.includes('Titre brouillon'), 'onDraftChange doit notifier après restauration');

    // Saisie utilisateur
    titleInput.value = 'Titre brouillon 2';
    titleInput.dispatchEvent(new MockEvent('input') as unknown as Event);
    assert.ok(changes.includes('Titre brouillon 2'), 'onDraftChange doit notifier à la saisie');
    await editor.close('programmatic');

    // Ignorer le brouillon
    const editorDiscard = createElementEditorModal({
      mode: 'edit',
      record: baseDraft({ title: 'Orig' }),
      restorableDraft: baseDraft({ title: 'Brouillon à ignorer' }),
      carnetToneId: '1',
      enabledModules: [],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onDiscardDraft: () => {
        discardedCount += 1;
      },
      onSave: () => undefined,
      doc,
      stack,
    });
    editorDiscard.open();
    (editorDiscard.modal.element.querySelector('[data-editor-draft-action="discard"]') as HTMLButtonElement).click();
    await flushMicrotasks();
    assert.equal(discardedCount, 1);
    assert.equal(editorDiscard.modal.element.querySelector('[data-editor-draft-banner="true"]'), null);
    assert.equal(
      (editorDiscard.modal.element.querySelector('[data-editor-field="title"]') as HTMLInputElement).value,
      'Orig'
    );
    await editorDiscard.close('programmatic');

    // Lecture seule : ni bandeau ni callback onDraftChange
    let roChanged = false;
    const editorRo = createElementEditorModal({
      mode: 'edit',
      readOnly: true,
      record: baseDraft({ title: 'RO' }),
      restorableDraft: baseDraft({ title: 'Brouillon ignoré en RO' }),
      carnetToneId: '1',
      enabledModules: [],
      statusOptions: STATUS_OPTIONS,
      priorityOptions: PRIORITY_OPTIONS,
      onDraftChange: () => {
        roChanged = true;
      },
      onSave: () => undefined,
      doc,
      stack,
    });
    editorRo.open();
    assert.equal(editorRo.modal.element.querySelector('[data-editor-draft-banner="true"]'), null);
    assert.equal(roChanged, false);
    await editorRo.close('programmatic');
  } finally {
    stack.dispose();
    harness.cleanup();
  }
});

test('Prompt 13 — Coutures réelles : Zéro Trace C3-11, multi-instances categories:* C3-14, Taratata Q9, Enter/Q10/C3-3, WBS C1-6/C1-7 & Brouillons Q11/C3-16', async () => {
  const { harness, stack, doc } = createHarnessStack();
  const recordsStore = new Map<string, CanonicalRecord>();
  const dispatchedKinds: string[] = [];
  const draftRam = new Map<string, Record<string, unknown>>();
  const draftKv = new Map<string, Record<string, unknown>>();
  let clearCalls = 0;

  const dataPortMock = {
    init: async () => ({ ok: true as const, schemaVersion: 1, integrityOk: true, migratedFrom: 0, recoveredFromBackup: false }),
    close: async () => {},
    getRecord: async (id: string) => ({ record: recordsStore.get(id) ?? null }),
    queryRecords: async () => ({ page: { items: Array.from(recordsStore.values()), totalCount: recordsStore.size, hasMore: false } }),
    getSpace: async () => ({ space: null }),
    listSpaces: async () => ({ spaces: [] }),
    listLinks: async () => ({ links: [] }),
    upsertRecord: async (rec: CanonicalRecord) => {
      recordsStore.set(rec.id, structuredClone(rec));
      return { recordId: rec.id, hlc: '0000000000001-0000-dev' };
    },
    upsertSpace: async (sp: CanonicalSpace) => ({ spaceId: sp.id, hlc: '0000000000001-0000-dev' }),
    getDeviceKv: async () => null,
    setDeviceKv: async () => {},
    saveFormDraft: async (entry: { formType: string; carnetId?: string | null; recordId?: string | null; isVaultScoped: boolean; payload: unknown }) => {
      const k = buildElementEditorDraftKey(entry.carnetId ?? 'global', entry.recordId ?? null);
      const box = { key: k, savedAtMs: 1, expiresAtMs: 9e15, ...entry };
      if (entry.isVaultScoped) draftRam.set(k, box);
      else draftKv.set(k, box);
      return { draft: box };
    },
    loadFormDraft: async (lookup: { carnetId?: string | null; recordId?: string | null; isVaultScoped?: boolean }) => {
      const k = buildElementEditorDraftKey(lookup.carnetId ?? 'global', lookup.recordId ?? null);
      return { draft: (lookup.isVaultScoped ? draftRam.get(k) : draftKv.get(k)) ?? null };
    },
    clearFormDraft: async (lookup: { carnetId?: string | null; recordId?: string | null; isVaultScoped?: boolean }) => {
      clearCalls += 1;
      const k = buildElementEditorDraftKey(lookup.carnetId ?? 'global', lookup.recordId ?? null);
      const existed = draftRam.delete(k) || draftKv.delete(k);
      return { cleared: existed };
    },
    purgeVaultDrafts: async (carnetId?: string) => {
      let purgedCount = 0;
      for (const [k, v] of Array.from(draftRam.entries())) {
        if (!carnetId || v.carnetId === carnetId) {
          draftRam.delete(k);
          purgedCount += 1;
        }
      }
      return { purgedCount };
    },
  };

  const userContext = createUserContext();
  const baseCommandBus = createCommandBus({
    dataPort: dataPortMock as never,
    userContext,
    entitlementGate: createEntitlementGate(),
    undoStack: createUndoStack(),
    now: () => 1_766_200_000_000,
  });
  const commandBus = {
    ...baseCommandBus,
    dispatch: (cmd: Parameters<typeof baseCommandBus.dispatch>[0]) => {
      dispatchedKinds.push(cmd.kind);
      return baseCommandBus.dispatch(cmd);
    },
    dispatchBatch: (batch: Parameters<typeof baseCommandBus.dispatchBatch>[0]) => {
      dispatchedKinds.push(`batch:${batch.commands.map((c) => c.kind).join('+')}`);
      return baseCommandBus.dispatchBatch(batch);
    },
  };
  const briqueMap: Record<string, BriquePlugin<HTMLElement>> = {
    priorites: prioritesBriquePlugin,
    durees: dureesBriquePlugin,
    categories: categoriesBriquePlugin,
    recurrences: recurrencesBriquePlugin,
  };
  const deps: EditorAndNoticeDeps = {
    commandBus: commandBus as never,
    queryBus: createQueryBus({ dataPort: dataPortMock as never }),
    uiActionBus: createUiActionBus(),
    progressBus: createProgressBus(),
    userContext,
    fieldRegistry: createDefaultFieldRegistry(i18n),
    stack,
    i18nSvc: i18n,
    nowFn: () => Date.UTC(2026, 6, 15, 10, 0, 0),
    isDisposed: () => false,
    getBriqueLoader: (id) => (briqueMap[id] ? async () => briqueMap[id] : undefined),
    mountSingleBrique: async (loader, space, slot, instanceId, readOnly, enabledModules, signal, _isAborted, onMounted, extraCtx) => {
      const plugin = await loader();
      await plugin.mount({
        container: slot,
        carnetId: space.id,
        space,
        instanceId,
        readOnly,
        enabledModules,
        signal,
        ...(extraCtx ?? {}),
      } as never);
      onMounted(plugin);
      return true;
    },
    safeUnmount: (p) => { void p.unmount(); },
    onBlockedResult: () => {},
    onSavedToast: () => {},
    onRequestRefresh: async () => {},
    runInternalDispatch: (fn) => fn(),
    dataPort: dataPortMock as never,
  };

  try {
    // 1. Zéro Trace (C3-11) : Carnet sans durees ni priorites -> 0 clé facets.durees et priorityCode === null
    const minSpace: CanonicalSpace = {
      id: 'carnet-min-p13',
      kind: 'carnet',
      name: 'Carnet Minimal',
      templateId: null,
      payload: { enabledModules: [], prefillPrimaryDateOnCreate: false },
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    };
    const minDraft = createEmptyEditorDraft(minSpace, { nowMs: deps.nowFn() });
    assert.equal(minDraft.priorityCode, null);
    assert.equal(minDraft.startLocal, null);
    await saveCarnetEditorDraft(deps, { doc, mode: 'create', space: minSpace, activeTableId: null, readOnly: false }, {
      ...minDraft,
      title: 'Sans briques',
      priorityCode: 'urgent',
      plannedMinutes: 45,
    });
    const savedMin = Array.from(recordsStore.values()).find((r) => r.title === 'Sans briques');
    assert.ok(savedMin);
    assert.equal(savedMin.priorityCode, null);
    assert.equal('durees' in savedMin.facets, false);

    // 2. Q10 pré-remplissage date principale uniquement si prefillPrimaryDateOnCreate === true
    const prefillSpace: CanonicalSpace = {
      ...minSpace,
      id: 'carnet-prefill-p13',
      payload: { enabledModules: [], prefillPrimaryDateOnCreate: true, primaryDateField: 'due' },
    };
    const preDraft = createEmptyEditorDraft(prefillSpace, { nowMs: deps.nowFn() });
    assert.equal(preDraft.dueLocal, '2026-07-15');

    // 3. Multi-instances categories:* (C3-14) montées dans 2 accordéons distincts et persistées indépendamment
    const catInst1 = 'categories:01950000-0000-7000-8000-000000000001';
    const catInst2 = 'categories:01950000-0000-7000-8000-000000000002';
    const multiCatSpace: CanonicalSpace = {
      ...minSpace,
      id: 'carnet-multicat-p13',
      payload: {
        enabledModules: [catInst1, catInst2],
        [catInst1]: { label: 'Thèmes', items: [{ id: 't1', label: 'Maison', toneId: '2' }] },
        [catInst2]: { label: 'Lieux', items: [{ id: 'l1', label: 'Bureau', toneId: '5' }] },
      },
    };
    const catCtrl = openCarnetEditorModal(deps, {
      doc,
      mode: 'create',
      space: multiCatSpace,
      activeTableId: null,
      readOnly: false,
    }, () => {});
    await flushMicrotasks();
    await flushMicrotasks();
    const catRoot = catCtrl.modal.element;
    const acc1 = catRoot.querySelector(`[data-editor-category-instance="${catInst1}"]`);
    const acc2 = catRoot.querySelector(`[data-editor-category-instance="${catInst2}"]`);
    assert.ok(acc1 && acc2, 'Deux accordéons indépendants doivent être montés');
    (acc1.querySelector('button[data-category-id="t1"]') as HTMLButtonElement).click();
    (acc2.querySelector('button[data-category-id="l1"]') as HTMLButtonElement).click();
    await flushMicrotasks();

    // Soumission Enter sur le champ titre (Q10 / C3-3)
    const titleInp = catRoot.querySelector('[data-editor-field="title"]') as HTMLInputElement;
    setControlValue(titleInp, 'Fiche Multi-Cat');
    titleInp.dispatchEvent(new MockEvent('keydown', { key: 'Enter', cancelable: true }) as unknown as Event);
    await flushMicrotasks();
    await flushMicrotasks();
    const savedCat = Array.from(recordsStore.values()).find((r) => r.title === 'Fiche Multi-Cat');
    assert.ok(savedCat, 'Enter sur titre doit soumettre');
    assert.deepEqual((savedCat.facets[catInst1] as { categoryIds?: string[] })?.categoryIds, ['t1']);
    assert.deepEqual((savedCat.facets[catInst2] as { categoryIds?: string[] })?.categoryIds, ['l1']);

    // 4. Taratata (Q9 / C6-1) : sauvegarder une règle active remet recurrenceOriginKey à null
    const recSpace: CanonicalSpace = {
      ...minSpace,
      id: 'carnet-rec-p13',
      payload: { enabledModules: ['recurrences'], primaryDateField: 'start' },
    };
    const taratataRec: CanonicalRecord = {
      ...createBlankCanonicalRecord({
        ownerCarnetId: recSpace.id,
        tableId: null,
        title: 'Taratata',
        statusCode: 'active',
        priorityCode: null,
        actorId: null,
        timestampMs: 1,
        timeMode: 'date_only',
      }),
      id: 'rec-taratata',
      startLocal: '2026-07-15',
      startUtcMs: Date.UTC(2026, 6, 15),
      recurrenceOriginKey: 'master-old#2026-07-15' as CanonicalRecord['recurrenceOriginKey'],
    };
    recordsStore.set(taratataRec.id, taratataRec);
    await saveCarnetEditorDraft(deps, {
      doc,
      mode: 'edit',
      space: recSpace,
      activeTableId: null,
      record: taratataRec,
      readOnly: false,
    }, {
      ...baseDraft({ id: taratataRec.id, title: 'Taratata', startLocal: '2026-07-15', endLocal: null, priorityCode: null }),
      facets: { recurrences: { enabled: true, unit: 'weekly', interval: 1 } },
    });
    assert.equal(recordsStore.get(taratataRec.id)?.recurrenceOriginKey, null, 'Q9 Taratata : recurrenceOriginKey doit être remis à null');

    // 5. Verrou hiérarchique (#element-form-hierarchy-lock-hint, statuts terminaux verrouillés) + C1-6/C1-7
    const parentRec: CanonicalRecord = {
      ...taratataRec,
      id: 'rec-parent-wbs',
      title: 'Parent WBS',
      recurrenceOriginKey: null,
      startLocal: '2026-07-10',
      facets: {},
    };
    const childRec: CanonicalRecord = {
      ...parentRec,
      id: 'rec-child-wbs',
      title: 'Enfant WBS',
      parentId: parentRec.id,
      startLocal: '2026-07-12',
    };
    recordsStore.set(parentRec.id, parentRec);
    recordsStore.set(childRec.id, childRec);
    const wbsCtrl = openCarnetEditorModal(deps, {
      doc,
      mode: 'edit',
      space: minSpace,
      activeTableId: null,
      record: parentRec,
      descendantIds: [childRec.id],
      readOnly: false,
    }, () => {});
    const wbsRoot = wbsCtrl.modal.element;
    assert.ok(wbsRoot.querySelector('#element-form-hierarchy-lock-hint'), 'C3-3 hint hiérarchique requis');
    const termineOpt = wbsRoot.querySelector('[data-editor-field="statusCode"] option[value="termine"]');
    assert.equal(termineOpt?.hasAttribute('disabled'), true, 'Statut terminal verrouillé si descendants actifs');
    // Annuler purge le brouillon même sans saisie dirty (Q11)
    const clearsBeforeCancel = clearCalls;
    (wbsRoot.querySelector('[data-editor-action="cancel"]') as HTMLButtonElement).click();
    await flushMicrotasks();
    assert.ok(clearCalls > clearsBeforeCancel, 'Annuler doit purger le brouillon même si draftDirtySeen === false');

    // C1-6 Décalage proportionnel des dates descendants en 1 Undo
    const shiftPromise = saveCarnetEditorDraft(deps, {
      doc,
      mode: 'edit',
      space: minSpace,
      activeTableId: null,
      record: parentRec,
      descendantIds: [childRec.id],
      readOnly: false,
    }, baseDraft({ id: parentRec.id, title: 'Parent WBS', startLocal: '2026-07-15', endLocal: null, priorityCode: null }));
    await flushMicrotasks();
    (doc.querySelector('[data-wbs-shift-choice="branch"]') as HTMLButtonElement).click();
    await shiftPromise;
    assert.ok(dispatchedKinds.includes('batch:record.update+record.propagate_wbs'), 'C1-6 batch 1 Undo requis');

    // C1-7 Modale cascade WBS sur suppression parent actif
    const delPromise = deleteCarnetEditorRecord(deps, {
      doc,
      mode: 'edit',
      space: minSpace,
      activeTableId: null,
      record: parentRec,
      descendantIds: [childRec.id],
      readOnly: false,
    });
    await flushMicrotasks();
    (doc.querySelector('[data-wbs-trash-choice="branch"]') as HTMLButtonElement).click();
    assert.equal(await delPromise, true);
    assert.ok(dispatchedKinds.includes('record.trash'));

    // 6. Q11 / C3-16 : visibilityState === 'hidden' déclenche flush, 'visible' ignoré, coffre purgé
    const saver = createElementEditorDraftSaver({
      dataPort: dataPortMock as never,
      scope: { carnetId: minSpace.id, recordId: 'r-vis', isVaultScoped: true },
      debounceMs: 5000,
    });
    saver.schedule(baseDraft({ title: 'Coffre Brouillon' }));
    assert.equal(await loadElementEditorDraft(dataPortMock as never, { carnetId: minSpace.id, recordId: 'r-vis', isVaultScoped: true }), null);
    await saver.flush();
    assert.equal((await loadElementEditorDraft(dataPortMock as never, { carnetId: minSpace.id, recordId: 'r-vis', isVaultScoped: true }))?.title, 'Coffre Brouillon');
    assert.equal(await purgeVaultEditorDrafts(dataPortMock as never, minSpace.id), 1);
    assert.equal(await loadElementEditorDraft(dataPortMock as never, { carnetId: minSpace.id, recordId: 'r-vis', isVaultScoped: true }), null);
    saver.dispose();
  } finally {
    categoriesBriquePlugin.unmount();
    prioritesBriquePlugin.unmount();
    dureesBriquePlugin.unmount();
    recurrencesBriquePlugin.unmount();
    stack.dispose();
    harness.cleanup();
  }
});
