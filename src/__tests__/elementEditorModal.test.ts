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
import type { CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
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
  openCarnetEditorModal,
  saveCarnetEditorDraft,
  type EditorAndNoticeDeps,
} from '../renderer/carnetEditorAndNotice.ts';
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

test('ElementEditorModal — Création : focus initial, bloc essentiel, fuseaux IANA (zoned), capacité et Ctrl+S', async () => {
  const { harness, stack, doc } = createHarnessStack();
  try {
    let saved: ElementEditorDraft | null = null;
    const capacityCalls: Array<string | null> = [];
    const editor = createElementEditorModal({
      mode: 'create',
      record: baseDraft({ id: undefined, title: '', timeMode: 'date_only' }),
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
      onSave: (draft) => {
        saved = draft;
      },
      doc,
      stack,
    });

    editor.open();
    const titleEl = editor.modal.element.querySelector('[data-editor-field="title"]');
    assert.ok(harness.document.activeElement === titleEl, 'Le champ Titre doit recevoir le focus initial');
    assert.equal(editor.modal.element.querySelector('[data-editor-field="startTz"]'), null);
    assert.equal(editor.modal.element.querySelector('[data-editor-field="endTz"]'), null);

    // Bascule en mode 'zoned' -> affiche startTz et endTz
    setControlValue(editor.modal.element.querySelector('[data-editor-field="timeMode"]'), 'zoned', 'change');
    const startTzEl = editor.modal.element.querySelector('[data-editor-field="startTz"]');
    const endTzEl = editor.modal.element.querySelector('[data-editor-field="endTz"]');
    assert.ok(startTzEl);
    assert.ok(endTzEl);

    setControlValue(titleEl, '  Rendez-vous client  ');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="description"]'), 'Ordre du jour');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="statusCode"]'), 'active::st-rev', 'change');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="priorityCode"]'), 'important::pr-client', 'change');
    setControlValue(startTzEl, 'Europe/Paris');
    setControlValue(endTzEl, 'America/New_York');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="startLocal"]'), '2026-12-28');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="endLocal"]'), '2026-12-28');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="plannedMinutes"]'), '90');
    setControlValue(editor.modal.element.querySelector('[data-editor-field="actualMinutes"]'), '45');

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
      record: baseDraft(),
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
    setControlValue(root.querySelector('[data-editor-field="plannedMinutes"]'), '-15');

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
    assert.equal(root.querySelector('[data-editor-field="plannedMinutes"]')?.getAttribute('aria-invalid'), 'true');
    const remErr = root.querySelector('.cami-editor-reminder-error');
    assert.ok(remErr && !remErr.hasAttribute('hidden'));

    // Vérifier qu'une erreur serveur dans onSave garde la modale ouverte
    setControlValue(root.querySelector('[data-editor-field="title"]'), 'Titre corrigé');
    setControlValue(root.querySelector('[data-editor-field="endLocal"]'), '2026-12-30');
    setControlValue(root.querySelector('[data-editor-field="plannedMinutes"]'), '30');
    setControlValue(root.querySelector('[data-reminder-value="0"]'), '10');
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
    assert.deepEqual(mountedKeys, ['categories', 'recurrences']);
    assert.equal(doc.querySelectorAll('.cami-editor-modal').length, 1);

    await first.close('programmatic');
    assert.equal(doc.querySelectorAll('.cami-editor-modal').length, 0);
    assert.deepEqual(unmountedKeys, ['recurrences', 'categories']);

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
    assert.equal(unmountedKeys.length, 4);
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
    const editor = createElementEditorModal({
      mode: 'edit',
      record: baseDraft({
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
    editor.open();
    const root = editor.modal.element;

    // Accordéon récurrence auto-ouvert quand facets.recurrences est déjà présent
    const recBtn = root.querySelector('[data-editor-section="recurrences"] .cami-editor-accordion-btn');
    assert.equal(recBtn?.getAttribute('aria-expanded'), 'true');

    // Rejet d'une durée > MAX_DURATION_MINUTES (525600)
    setControlValue(root.querySelector('[data-editor-field="plannedMinutes"]'), '999999');
    (root.querySelector('[data-editor-action="save"]') as HTMLButtonElement).click();
    await flushMicrotasks();
    assert.equal(savedDraft, null);
    assert.equal(root.querySelector('[data-editor-field="plannedMinutes"]')?.getAttribute('aria-invalid'), 'true');

    // Correction -> sauvegarde réussie et dates tronquées à YYYY-MM-DD en mode date_only
    setControlValue(root.querySelector('[data-editor-field="plannedMinutes"]'), '60');
    (root.querySelector('[data-editor-action="save"]') as HTMLButtonElement).click();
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
