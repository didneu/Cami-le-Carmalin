/**
 * @file src/__tests__/fieldAndActionBar.test.ts
 * @description Tests unitaires de la Tranche 3.2 (Lot 3.2.6) :
 *   Primitives UI Field, FieldRegistry (15 FieldType) & ActionBar (toolbar + barre fixe unique).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { installDomHarness, MockEvent } from './helpers/domTestHarness.ts';
import { createField, type FieldControlKind } from '../ui-kit/field.ts';
import { ALL_FIELD_TYPES, createDefaultFieldRegistry, renderRead, renderEdit } from '../ui-kit/fieldRegistry.ts';
import { createFixedContextActionBar, createToolbarActionBar } from '../ui-kit/actionBar.ts';
import { createI18nService } from '../i18n/i18n.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { I18nContract } from '../contracts/workers.ts';

const TRASH_EMOJI = '\u{1F5D1}';

test('Field — Association label[for]/id, requis, 8 contrôles natifs, switch et select', () => {
  const harness = installDomHarness();
  try {
    const kinds: FieldControlKind[] = [
      'text',
      'textarea',
      'number',
      'date',
      'time',
      'select',
      'checkbox',
      'switch',
    ];
    for (const kind of kinds) {
      const f = createField({
        label: `Champ ${kind}`,
        control: kind,
        required: true,
        options: kind === 'select' ? [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }] : undefined,
      });
      const label = f.element.querySelector('label');
      assert.ok(label, `Label manquant pour ${kind}`);
      assert.equal(label.getAttribute('for'), f.control.id);
      assert.ok(f.control.id.length > 0);
      assert.equal(f.control.hasAttribute('required'), true);
      const reqMark = label.querySelector('.cami-field-required');
      assert.ok(reqMark);
      assert.equal(reqMark.getAttribute('aria-hidden'), 'true');
    }

    // Switch accessible role="switch" et aria-checked
    let switchEvents = 0;
    const sw = createField({
      label: 'Activer rappel',
      control: 'switch',
      value: false,
      onChange: () => {
        switchEvents += 1;
      },
    });
    assert.equal(sw.control.getAttribute('type'), 'checkbox');
    assert.equal(sw.control.getAttribute('role'), 'switch');
    assert.equal(sw.control.getAttribute('aria-checked'), 'false');
    sw.setValue(true);
    assert.equal(sw.getValue(), true);
    assert.equal(sw.control.getAttribute('aria-checked'), 'true');
    (sw.control as unknown as HTMLInputElement).checked = false;
    sw.control.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(sw.control.getAttribute('aria-checked'), 'false');
    assert.equal(switchEvents, 1);

    // Select valeur initiale et modification
    const sel = createField({
      label: 'Catégorie',
      control: 'select',
      value: 'b',
      options: [
        { value: 'a', label: 'Option A' },
        { value: 'b', label: 'Option B' },
      ],
    });
    assert.equal(sel.getValue(), 'b');
    sel.setValue('a');
    assert.equal(sel.getValue(), 'a');
  } finally {
    harness.cleanup();
  }
});

test('Field — setError() pose aria-invalid="true" et aria-describedby, puis nettoyage et unmount()', () => {
  const harness = installDomHarness();
  try {
    let changeCount = 0;
    const field = createField({
      id: 'titre-fiche',
      label: 'Titre',
      helpText: 'Saisissez un intitulé clair.',
      onChange: () => {
        changeCount += 1;
      },
    });
    const host = harness.document.createElement('div');
    field.mount(host as unknown as HTMLElement);

    assert.equal(field.control.getAttribute('aria-describedby'), 'titre-fiche-help');
    assert.equal(field.control.hasAttribute('aria-invalid'), false);

    field.setError('Ce champ est obligatoire.');
    assert.equal(field.control.getAttribute('aria-invalid'), 'true');
    assert.equal(field.control.getAttribute('aria-describedby'), 'titre-fiche-help titre-fiche-error');
    const errEl = field.element.querySelector('#titre-fiche-error');
    assert.ok(errEl);
    assert.equal(errEl.textContent, 'Ce champ est obligatoire.');

    field.setError(null);
    assert.equal(field.control.hasAttribute('aria-invalid'), false);
    assert.equal(field.control.getAttribute('aria-describedby'), 'titre-fiche-help');
    assert.equal(field.element.querySelector('#titre-fiche-error'), null);

    field.setDisabled(true);
    assert.equal(field.control.disabled, true);
    field.setDisabled(false);
    assert.equal(field.control.disabled, false);

    field.unmount();
    assert.ok(field.element.parentNode === null, 'Champ démonté du DOM');
    field.control.dispatchEvent(new MockEvent('change', { bubbles: true }) as unknown as Event);
    assert.equal(changeCount, 0, 'Les écouteurs doivent être détachés après unmount()');

    assert.doesNotThrow(() => {
      field.unmount();
    });
  } finally {
    harness.cleanup();
  }
});

test('FieldRegistry — 19 FieldType enregistrés, remplacement sans doublon, formatage et lecture seule', () => {
  const harness = installDomHarness();
  try {
    const i18nSvc = createI18nService();
    const registry = createDefaultFieldRegistry(i18nSvc);

    assert.equal(ALL_FIELD_TYPES.length, 19);
    assert.equal(registry.listAll().length, 19);
    for (const ft of ALL_FIELD_TYPES) {
      assert.equal(registry.has(ft), true, `Type manquant : ${ft}`);
      assert.ok(registry.get(ft), `Descripteur manquant : ${ft}`);
    }

    // Ré-enregistrement sans doublon dans listAll()
    const origText = registry.get('text')!;
    registry.register({
      ...origText,
      formatDisplayValue: (v) => `CUSTOM:${String(v ?? '')}`,
    });
    assert.equal(registry.listAll().length, 19);
    assert.equal(
      registry.get('text')!.formatDisplayValue('abc', { fieldId: 'f1', type: 'text', order: 1 }),
      'CUSTOM:abc'
    );

    // Formatage money_cents exact (centimes entiers)
    const moneyField: FieldDefinition = { fieldId: 'prix', type: 'money_cents', order: 1 };
    const formattedCents = registry.get('money_cents')!.formatDisplayValue(12550, moneyField);
    assert.equal(formattedCents, i18nSvc.formatCurrencyCents(12550));
    assert.ok(formattedCents.includes('125'));

    // Formatage date
    const dateField: FieldDefinition = { fieldId: 'd1', type: 'date', order: 2 };
    const formattedDate = registry.get('date')!.formatDisplayValue('2026-05-14', dateField);
    assert.equal(formattedDate, i18nSvc.formatDate('2026-05-14'));

    // Formatage select : customLabel jamais traduit vs labelKey traduit
    const spyI18n: I18nContract = {
      ...i18nSvc,
      t: (key: string) => {
        if (key === 'user.custom.should_not_translate') {
          throw new Error('customLabel ne doit jamais passer par t()');
        }
        return key === 'opt.urgent' ? 'Urgent traduit' : i18nSvc.t(key);
      },
    };
    const registryWithSpy = createDefaultFieldRegistry(spyI18n);
    const selectField: FieldDefinition = {
      fieldId: 'sel',
      type: 'select',
      order: 3,
      options: [
        { id: 'c1', customLabel: 'Mon Libellé Libre' },
        { id: 'k1', labelKey: 'opt.urgent' },
      ],
    };
    assert.equal(registryWithSpy.get('select')!.formatDisplayValue('c1', selectField), 'Mon Libellé Libre');
    assert.equal(registryWithSpy.get('select')!.formatDisplayValue('k1', selectField), 'Urgent traduit');

    // lookup, rollup, formula en mode form => lecture seule propre, aucun champ éditable trompeur
    const container = harness.document.createElement('div') as unknown as HTMLElement;
    for (const computedType of ['lookup', 'rollup', 'formula'] as const) {
      const f: FieldDefinition = { fieldId: `f_${computedType}`, type: computedType, customLabel: computedType, order: 4 };
      registry.get(computedType)!.render!(container, f, 42, 'form');
      assert.equal(container.querySelector('input'), null, `${computedType} ne doit pas rendre un <input> en form`);
      assert.equal(container.querySelector('select'), null);
      assert.equal(container.querySelector('textarea'), null);
      const ro = container.querySelector('[data-readonly="true"]');
      assert.ok(ro, `${computedType} doit exposer un bloc lecture seule`);
      assert.equal(ro.textContent, '42');
    }

    // Valeurs nulles / undefined / '' -> '—' en 'cell', '' en 'form'
    const textField: FieldDefinition = { fieldId: 't1', type: 'text', order: 5 };
    for (const emptyVal of [null, undefined, ''] as const) {
      registry.get('text')!.render!(container, textField, emptyVal, 'cell');
      assert.equal(container.textContent, '—');

      registry.get('text')!.render!(container, textField, emptyVal, 'form');
      const inputEl = container.querySelector('input') as HTMLInputElement | null;
      assert.ok(inputEl);
      assert.equal(inputEl.value, '');
    }
  } finally {
    harness.cleanup();
  }
});

test('FieldRegistry — 4 nouveaux types (url, email, phone, address), renderRead sécurisé et renderEdit en DOM pur', () => {
  const harness = installDomHarness();
  try {
    const i18nSvc = createI18nService();
    const doc = harness.document;
    const container = doc.createElement('div') as unknown as HTMLElement;

    const urlField: FieldDefinition = { fieldId: 'url1', type: 'url', order: 1 };
    const emailField: FieldDefinition = { fieldId: 'email1', type: 'email', order: 2 };
    const phoneField: FieldDefinition = { fieldId: 'phone1', type: 'phone', order: 3 };
    const addressField: FieldDefinition = { fieldId: 'addr1', type: 'address', order: 4 };

    // 1. renderRead sur URL valide https:// -> génère <a> sécurisé
    renderRead(container, urlField, 'https://example.org/path?q=1', i18nSvc);
    const linkEl = container.querySelector('a');
    assert.ok(linkEl, 'Un lien <a> doit être généré pour https://');
    assert.equal(linkEl.getAttribute('href'), 'https://example.org/path?q=1');
    assert.equal(linkEl.getAttribute('rel'), 'noopener noreferrer');
    assert.equal(linkEl.getAttribute('target'), '_blank');
    assert.equal(linkEl.textContent, 'https://example.org/path?q=1');

    // renderRead sur URL valide http://
    renderRead(container, urlField, 'http://example.org', i18nSvc);
    const httpLink = container.querySelector('a');
    assert.ok(httpLink, 'Un lien <a> doit être généré pour http://');
    assert.equal(httpLink.getAttribute('href'), 'http://example.org');

    // 2. renderRead sur valeur vide -> '—'
    renderRead(container, urlField, null, i18nSvc);
    assert.equal(container.textContent, '—');
    assert.equal(container.querySelector('a'), null);

    renderRead(container, urlField, '', i18nSvc);
    assert.equal(container.textContent, '—');

    // 3. Tests NÉGATIFS renderRead : protocoles malveillants -> 0 lien <a> cliquable
    const dangerousUrls = [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'vbscript:msgbox',
      'ftp://ftp.example.org',
    ];
    for (const badUrl of dangerousUrls) {
      renderRead(container, urlField, badUrl, i18nSvc);
      assert.equal(container.querySelector('a'), null, `Aucun <a> ne doit être généré pour ${badUrl}`);
      assert.equal(container.querySelector('script'), null);
      assert.equal(container.textContent, badUrl, 'Le contenu doit être injecté comme simple texte');
    }

    // 4. renderEdit sur 'url' : <input type="url" inputmode="url"> et validation douce
    const urlCtrl = renderEdit(container, urlField, 'https://valid.org', i18nSvc);
    assert.equal(urlCtrl.control.getAttribute('type'), 'url');
    assert.equal(urlCtrl.control.getAttribute('inputmode'), 'url');
    assert.equal(urlCtrl.element.querySelector('.cami-field-error'), null);

    // Test négatif renderEdit url : saisie javascript: rejetée
    urlCtrl.setValue('javascript:alert(1)');
    urlCtrl.control.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    assert.equal(urlCtrl.control.getAttribute('aria-invalid'), 'true');
    assert.ok(urlCtrl.element.querySelector('.cami-field-error'));

    // Saisie safe rétablit l'état valide
    urlCtrl.setValue('https://re-safe.org');
    urlCtrl.control.dispatchEvent(new MockEvent('input', { bubbles: true }) as unknown as Event);
    assert.equal(urlCtrl.control.hasAttribute('aria-invalid'), false);

    // 5. renderEdit sur 'email' : <input type="email" inputmode="email">
    const emailCtrl = renderEdit(container, emailField, 'user@test.org', i18nSvc);
    assert.equal(emailCtrl.control.getAttribute('type'), 'email');
    assert.equal(emailCtrl.control.getAttribute('inputmode'), 'email');
    assert.equal(emailCtrl.getValue(), 'user@test.org');

    // 6. renderEdit sur 'phone' : <input type="tel" inputmode="tel">
    const phoneCtrl = renderEdit(container, phoneField, '+33 6 12 34 56 78', i18nSvc);
    assert.equal(phoneCtrl.control.getAttribute('type'), 'tel');
    assert.equal(phoneCtrl.control.getAttribute('inputmode'), 'tel');
    assert.equal(phoneCtrl.getValue(), '+33 6 12 34 56 78');

    // 7. renderEdit sur 'address' : <textarea rows="2">
    const addrCtrl = renderEdit(container, addressField, '12 rue de la Paix\n75002 Paris', i18nSvc);
    assert.equal(addrCtrl.control.tagName.toUpperCase(), 'TEXTAREA');
    assert.equal(addrCtrl.control.getAttribute('rows'), '2');
    assert.equal(addrCtrl.getValue(), '12 rue de la Paix\n75002 Paris');
  } finally {
    harness.cleanup();
  }
});

test('ActionBar — Toolbar souple, ButtonLabelMode, readOnly strict et zéro emoji corbeille', () => {
  const harness = installDomHarness();
  try {
    const toolbar = createToolbarActionBar({
      labelMode: 'icon_text',
      readOnly: false,
      items: [
        { id: 'filter', label: 'Affichage & Filtres', iconId: '1B', requiresWrite: false },
        { id: 'new', label: 'Nouvel élément', iconId: '2B', requiresWrite: true },
        { id: 'trash', label: 'Corbeille', trashIcon: true, requiresWrite: true },
      ],
    });
    const host = harness.document.createElement('div');
    toolbar.mount(host as unknown as HTMLElement);

    assert.ok(toolbar.element.classList.contains('cami-action-bar--toolbar'));
    assert.equal(toolbar.element.querySelectorAll('button').length, 3);
    assert.equal(toolbar.element.textContent?.includes(TRASH_EMOJI), false);
    assert.ok(toolbar.element.querySelector('.trash-icon-svg'));

    toolbar.setLabelMode('icon_only');
    assert.equal(toolbar.element.querySelector('.cami-btn-label'), null);

    toolbar.setReadOnly(true);
    const buttons = toolbar.element.querySelectorAll('button');
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].getAttribute('data-action-id'), 'filter');
    assert.equal(toolbar.element.querySelector('[data-action-id="new"]'), null);
    assert.equal(toolbar.element.querySelector('[data-action-id="trash"]'), null);
  } finally {
    harness.cleanup();
  }
});

test('ActionBar fixe — Préservation totale de selectedIds, [ ← Sélection (N) ], expandedIds et --cami-active-bar-height', () => {
  const harness = installDomHarness();
  try {
    const host = harness.document.createElement('div');
    harness.document.body.appendChild(host);

    let clearedCount = 0;
    const bar = createFixedContextActionBar({
      state: {
        activeRecordId: null,
        expandedIds: new Set(),
        selectedIds: new Set(['r1', 'r2', 'r3']),
      },
      onClearSelection: () => {
        clearedCount += 1;
      },
    });
    bar.mount(host as unknown as HTMLElement);

    // Barre multi-sélection visible avec 3 éléments et --cami-active-bar-height = 52px
    assert.equal(bar.element.getAttribute('data-bar-mode'), 'selection');
    assert.equal(
      harness.document.documentElement.style.getPropertyValue('--cami-active-bar-height'),
      '52px'
    );
    assert.ok(bar.element.textContent?.includes('3 éléments sélectionnés'));
    assert.ok(bar.element.querySelector('[data-action-id="export"] [data-clay-icon="49B"]'));
    assert.ok(bar.element.querySelector('[data-action-id="move"] [data-clay-icon="38B"]'));

    // Déplier un élément r2 (présent dans la sélection de 3) pendant la sélection en cours
    bar.expandRecord('r2', 'Dossier Fiscal');
    assert.equal(bar.element.getAttribute('data-bar-mode'), 'active');
    assert.equal(bar.getState().selectedIds.size, 3, 'selectedIds ne doit jamais être vidé');
    assert.equal(bar.getState().expandedIds.has('r2'), true);
    assert.ok(bar.element.querySelector('[data-action-id="edit"] [data-clay-icon="5B"]'));
    assert.ok(bar.element.querySelector('[data-action-id="sub_element"] [data-clay-icon="37B"]'));
    assert.ok(bar.element.querySelector('[data-action-id="move_up"] [data-clay-icon="35B"]'));
    assert.ok(bar.element.querySelector('[data-action-id="move_down"] [data-clay-icon="36B"]'));

    // Bouton [ ← Sélection (3) ] affiché à gauche avec compteur exact 3
    const backBtn = bar.element.querySelector('[data-action-id="back-to-selection"]') as HTMLButtonElement | null;
    assert.ok(backBtn, 'Bouton [ ← Sélection (3) ] obligatoire');
    assert.equal(backBtn.textContent, '← Sélection (3)');

    // Zéro emoji corbeille dans la barre active
    assert.equal(bar.element.textContent?.includes(TRASH_EMOJI), false);
    assert.ok(bar.element.querySelector('.trash-icon-svg'));

    // Cliquer sur [ ← Sélection (3) ] -> revient à la barre multi-sélection sans replier expandedIds
    backBtn.click();
    assert.equal(bar.element.getAttribute('data-bar-mode'), 'selection');
    assert.equal(bar.getState().activeRecordId, null);
    assert.equal(bar.getState().selectedIds.size, 3);
    assert.equal(bar.getState().expandedIds.has('r2'), true, 'expandedIds doit rester déplié');

    // Ré-activer r4 puis cliquer × -> revient à sélection (3) sans replier r2 ni vider selectedIds
    bar.activateRecord('r4', 'Note Réunion');
    assert.equal(bar.element.getAttribute('data-bar-mode'), 'active');
    const closeBtn = bar.element.querySelector('[data-action-id="close-active"]') as HTMLButtonElement | null;
    assert.ok(closeBtn);
    closeBtn.click();
    assert.equal(bar.element.getAttribute('data-bar-mode'), 'selection');
    assert.equal(bar.getState().selectedIds.size, 3);
    assert.equal(bar.getState().expandedIds.has('r2'), true);

    // Touche Échap (hors modale) libère d'abord activeRecordId, puis vide selectedIds (C2-9)
    bar.activateRecord('r4', 'Note Réunion');
    const modal = harness.document.createElement('div');
    modal.className = 'cami-modal';
    harness.document.body.appendChild(modal);
    harness.document.dispatchEvent(new MockEvent('keydown', { key: 'Escape' }));
    assert.equal(bar.getState().activeRecordId, 'r4', 'Échap ignoré si une modale est ouverte');
    modal.remove();

    harness.document.dispatchEvent(new MockEvent('keydown', { key: 'Escape' }));
    assert.equal(bar.getState().activeRecordId, null, '1er Échap libère uniquement activeRecordId');
    assert.equal(bar.getState().selectedIds.size, 3);

    // 2e Échap sans activeRecordId vide selectedIds (C2-9)
    harness.document.dispatchEvent(new MockEvent('keydown', { key: 'Escape' }));
    assert.equal(bar.getState().selectedIds.size, 0, '2e Échap vide selectedIds');
    assert.equal(clearedCount, 1);
    assert.equal(bar.element.getAttribute('data-bar-mode'), 'hidden');
    assert.equal(host.querySelector('.cami-action-bar--fixed'), null, 'Aucun nœud encombrant quand masquée');
    assert.equal(
      harness.document.documentElement.style.getPropertyValue('--cami-active-bar-height'),
      '0px'
    );
  } finally {
    harness.cleanup();
  }
});

test('ActionBar fixe — Mode readOnly: true retire du DOM tous les contrôles d écriture', () => {
  const harness = installDomHarness();
  try {
    const host = harness.document.createElement('div');
    const bar = createFixedContextActionBar({
      readOnly: true,
      state: {
        activeRecordId: 'r1',
        activeRecordTitle: 'Lecture seule',
        expandedIds: new Set(['r1']),
        selectedIds: new Set(['r1', 'r2']),
      },
    });
    bar.mount(host as unknown as HTMLElement);

    const text = bar.element.textContent ?? '';
    for (const forbidden of ['Modifier', '+ Sous-élément', 'Monter', 'Descendre', 'Dupliquer', 'Supprimer']) {
      assert.equal(text.includes(forbidden), false, `Action d écriture interdite trouvée : ${forbidden}`);
    }
    assert.equal(bar.element.querySelector('[data-action-id="edit"]'), null);
    assert.equal(bar.element.querySelector('[data-action-id="sub_element"]'), null);
    assert.equal(bar.element.querySelector('[data-action-id="move_up"]'), null);
    assert.equal(bar.element.querySelector('[data-action-id="move_down"]'), null);
    assert.equal(bar.element.querySelector('[data-action-id="duplicate"]'), null);
    assert.equal(bar.element.querySelector('[data-action-id="delete"]'), null);

    // L'action de consultation/export reste présente
    assert.ok(bar.element.querySelector('[data-action-id="transfer_ics"]'));
    // [ ← Sélection (2) ] reste également actif pour la consultation
    assert.ok(bar.element.querySelector('[data-action-id="back-to-selection"]'));

    bar.unmount();
  } finally {
    harness.cleanup();
  }
});

test('ActionBar fixe — P1.3 : titre effacé si omis, Échap ignoré si tiroir/popover ouvert, zéro fuite avant mount()', () => {
  const harness = installDomHarness();
  try {
    const bar = createFixedContextActionBar({
      state: { activeRecordId: 'r1', activeRecordTitle: 'Ancien titre', expandedIds: new Set(['r1']), selectedIds: new Set() },
    });
    // Avant mount(), Échap ne doit PAS réagir (écouteur posé uniquement dans mount())
    harness.document.dispatchEvent(new MockEvent('keydown', { key: 'Escape' }));
    assert.equal(bar.getState().activeRecordId, 'r1', 'Aucun écouteur keydown actif avant mount()');

    const host = harness.document.createElement('div');
    harness.document.body.appendChild(host);
    bar.mount(host as unknown as HTMLElement);

    // expandRecord sans titre ne doit pas fuiter l ancien titre
    bar.expandRecord('r2');
    assert.equal(bar.getState().activeRecordTitle, undefined);
    assert.equal(bar.element.querySelector('.cami-action-bar-target')?.textContent, 'r2');

    // Échap ignoré si un tiroir ou popover est ouvert
    const drawerBackdrop = harness.document.createElement('div');
    drawerBackdrop.className = 'cami-drawer-backdrop';
    harness.document.body.appendChild(drawerBackdrop);
    harness.document.dispatchEvent(new MockEvent('keydown', { key: 'Escape' }));
    assert.equal(bar.getState().activeRecordId, 'r2', 'Échap ignoré si un tiroir est ouvert');
    drawerBackdrop.remove();

    harness.document.dispatchEvent(new MockEvent('keydown', { key: 'Escape' }));
    assert.equal(bar.getState().activeRecordId, null);
    bar.unmount();
  } finally {
    harness.cleanup();
  }
});

test('FieldRegistry — P1.6 : allowlist stricte http/https sur url, formatage lecture & contrôles natifs', () => {
  const harness = installDomHarness();
  try {
    const i18nSvc: I18nContract = createI18nService();
    const box = harness.document.createElement('div') as unknown as HTMLElement;

    // 1. url : mailto: rejeté (aucun <a>), https: autorisé
    const urlDef: FieldDefinition = { fieldId: 'u', type: 'url', customLabel: 'Site', order: 1 };
    renderRead(box, urlDef, 'mailto:test@example.com', i18nSvc);
    assert.equal(box.querySelector('a'), null, 'mailto: ne doit pas être rendu en lien sur un champ url');
    renderRead(box, urlDef, 'https://cami.example.org/doc', i18nSvc);
    assert.equal(box.querySelector('a')?.getAttribute('href'), 'https://cami.example.org/doc');

    // 2. renderRead formaté pour boolean et money_cents
    const boolDef: FieldDefinition = { fieldId: 'b', type: 'boolean', customLabel: 'Actif', order: 2 };
    renderRead(box, boolDef, true, i18nSvc);
    assert.equal(box.textContent, 'Oui');

    const moneyDef: FieldDefinition = { fieldId: 'm', type: 'money_cents', customLabel: 'Prix', unit: 'EUR', order: 3 };
    renderRead(box, moneyDef, 1250, i18nSvc);
    assert.ok((box.textContent ?? '').includes('12,50'));

    // 3. renderEdit contrôles natifs : number, date, datetime, multi_select
    const numCtrl = renderEdit(box, { fieldId: 'n', type: 'number', customLabel: 'Qté', order: 4 }, 42, i18nSvc);
    assert.equal(numCtrl.control.getAttribute('type'), 'number');

    const dateCtrl = renderEdit(box, { fieldId: 'd', type: 'date', customLabel: 'Date', order: 5 }, '2026-12-25', i18nSvc);
    assert.equal(dateCtrl.control.getAttribute('type'), 'date');

    const dtCtrl = renderEdit(box, { fieldId: 'dt', type: 'datetime', customLabel: 'Horodatage', order: 6 }, '2026-12-25T10:30', i18nSvc);
    assert.equal(dtCtrl.control.getAttribute('type'), 'datetime-local');

    const msDef: FieldDefinition = {
      fieldId: 'ms',
      type: 'multi_select',
      customLabel: 'Tags',
      order: 7,
      options: [{ id: 'a', customLabel: 'A' }, { id: 'b', customLabel: 'B' }],
    };
    const msCtrl = renderEdit(box, msDef, ['a'], i18nSvc);
    assert.equal(msCtrl.control.tagName.toUpperCase(), 'SELECT');
    assert.equal(msCtrl.control.hasAttribute('multiple'), true);
  } finally {
    harness.cleanup();
  }
});
