/**
 * @file src/__tests__/uiPrimitivesBase.test.ts
 * @description Tests unitaires de la Tranche 3.2 (Lot 3.2.5) :
 *   Primitives UI partagées DOM pur : Button, Badge & Card.
 *   - Button : variantes 3D, icon-only, trashIcon (.trash-icon-svg, 0 emoji),
 *     loading aria-busy, ButtonLabelMode, détachement d'écouteur et idempotence unmount().
 *   - Badge : 8 statuts dont archivable, 5 priorités, récurrence standard/exception,
 *     scope des 4 portées, counter masqué à zéro, tier et mise à jour dynamique update().
 *   - Card : liseré data-carnet-tone, vignette loading="lazy" & decoding="async",
 *     absence de <img> si vide, états active/selected et cycle mount/unmount.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { installDomHarness } from './helpers/domTestHarness.ts';
import { createButton, type ButtonVariant } from '../ui-kit/button.ts';
import { createBadge, createStatusBadge, createPriorityBadge } from '../ui-kit/badge.ts';
import { createCard } from '../ui-kit/card.ts';
import type { PriorityCode, SystemStatusCode } from '../contracts/core.ts';

test('UI Primitives — Button : Variantes 3D et classes CSS associées', () => {
  const harness = installDomHarness();
  try {
    const variants: ButtonVariant[] = ['neutral', 'primary', 'success', 'danger', 'ghost', 'icon-only'];

    for (const v of variants) {
      const btn = createButton({ label: `Bouton ${v}`, variant: v });
      assert.ok(btn.element.classList.contains('cami-btn'), `Bouton ${v} doit contenir .cami-btn`);

      if (v === 'neutral') {
        assert.equal(btn.element.classList.contains('cami-btn--primary'), false);
      } else {
        assert.ok(
          btn.element.classList.contains(`cami-btn--${v}`),
          `Bouton ${v} doit contenir .cami-btn--${v}`
        );
      }
    }
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Button : Variantes icon-only et labelMode icon_only avec title + aria-label obligatoires', () => {
  const harness = installDomHarness();
  try {
    // 1. variant = 'icon-only' avec iconId
    const b1 = createButton({
      label: 'Ajouter',
      variant: 'icon-only',
      iconId: '1B',
      title: 'Infobulle explicite',
    });
    assert.ok(b1.element.classList.contains('cami-btn--icon-only'));
    assert.equal(b1.element.getAttribute('title'), 'Infobulle explicite');
    assert.equal(b1.element.getAttribute('aria-label'), 'Infobulle explicite');
    // Vérification présence icône SVG
    const svg1 = b1.element.querySelector('svg');
    assert.ok(svg1, 'Un SVG icône doit être présent');

    // 2. labelMode = 'icon_only' avec repli ariaLabel ?? title ?? label
    const b2 = createButton({
      label: 'Supprimer',
      trashIcon: true,
      labelMode: 'icon_only',
    });
    assert.ok(b2.element.classList.contains('cami-btn--icon-only'));
    assert.equal(b2.element.getAttribute('title'), 'Supprimer');
    assert.equal(b2.element.getAttribute('aria-label'), 'Supprimer');

    // 3. Cas limite : labelMode = 'icon_only' sans iconId ni trashIcon -> conserve le texte en repli
    const b3 = createButton({
      label: 'Texte Repli',
      labelMode: 'icon_only',
    });
    assert.equal(b3.element.getAttribute('aria-label'), 'Texte Repli');
    assert.equal(b3.element.getAttribute('title'), 'Texte Repli');
    const labelSpan = b3.element.querySelector('.cami-btn-label');
    assert.ok(labelSpan, 'Le libellé texte doit être conservé en repli pour ne pas avoir un bouton vide');
    assert.equal(labelSpan.textContent, 'Texte Repli');
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Button : trashIcon utilise exclusivement .trash-icon-svg et 0 emoji', () => {
  const harness = installDomHarness();
  try {
    const btn = createButton({
      label: 'Mettre à la corbeille',
      trashIcon: true,
    });
    const svg = btn.element.querySelector('svg');
    assert.ok(svg, 'Une icône SVG doit être présente');
    assert.ok(svg.classList.contains('trash-icon-svg'), 'L icône doit porter .trash-icon-svg');

    // Zéro emoji corbeille 🗑️ dans tout le bouton
    assert.equal(btn.element.textContent?.includes('🗑'), false);
    assert.equal(btn.element.innerHTML.includes('🗑'), false);
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Button : État loading avec aria-busy="true" et disabled = true', () => {
  const harness = installDomHarness();
  try {
    const btn = createButton({
      label: 'Sauvegarder',
      loading: true,
    });
    assert.equal(btn.element.getAttribute('aria-busy'), 'true');
    assert.equal(btn.element.disabled, true);

    // Bascule dynamique
    btn.setLoading(false);
    assert.equal(btn.element.hasAttribute('aria-busy'), false);
    assert.equal(btn.element.disabled, false);

    // Si préalablement disabled, la fin de loading conserve disabled
    btn.setDisabled(true);
    btn.setLoading(true);
    assert.equal(btn.element.getAttribute('aria-busy'), 'true');
    assert.equal(btn.element.disabled, true);

    btn.setLoading(false);
    assert.equal(btn.element.disabled, true);
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Button : Bascule ButtonLabelMode (icon_text, icon_only, text_only)', () => {
  const harness = installDomHarness();
  try {
    const btn = createButton({
      label: 'Filtrer',
      iconId: '1B',
      labelMode: 'icon_text',
    });

    // 1. icon_text -> icône + texte
    assert.ok(btn.element.querySelector('svg'), 'Icône présente en icon_text');
    assert.ok(btn.element.querySelector('.cami-btn-label'), 'Texte présent en icon_text');

    // 2. icon_only -> icône seule (pas de label textuel visible)
    btn.setLabelMode('icon_only');
    assert.ok(btn.element.querySelector('svg'), 'Icône présente en icon_only');
    assert.equal(btn.element.querySelector('.cami-btn-label'), null, 'Texte absent en icon_only');
    assert.equal(btn.element.getAttribute('aria-label'), 'Filtrer');

    // 3. text_only -> texte seul (pas d icône)
    btn.setLabelMode('text_only');
    assert.equal(btn.element.querySelector('svg'), null, 'Icône absente en text_only');
    assert.ok(btn.element.querySelector('.cami-btn-label'), 'Texte présent en text_only');

    // Mise à jour libellé
    btn.setLabel('Nouveau Filtre');
    assert.equal(btn.element.querySelector('.cami-btn-label')?.textContent, 'Nouveau Filtre');
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Button : Cycle mount() / unmount(), détachement écouteur et idempotence', () => {
  const harness = installDomHarness();
  try {
    let clickCount = 0;
    const btn = createButton({
      label: 'Cliquer',
      onClick: () => {
        clickCount++;
      },
    });

    const container = harness.document.createElement('div');
    harness.document.body.appendChild(container);

    btn.mount(container as unknown as HTMLElement);
    assert.ok(btn.element.parentNode === (container as unknown as ParentNode), 'Bouton monté dans container');

    // Clic monté
    btn.element.click();
    assert.equal(clickCount, 1);

    // Démontage
    btn.unmount();
    assert.ok(btn.element.parentNode === null, 'Bouton démonté du DOM');

    // Clic après unmount -> aucun incrément
    btn.element.click();
    assert.equal(clickCount, 1);

    // Idempotence : unmount appelé 2 fois consécutives sans erreur
    assert.doesNotThrow(() => {
      btn.unmount();
      btn.unmount();
    });
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Badge : Les 8 statuts système permanents dont archivable', () => {
  const harness = installDomHarness();
  try {
    const statuses: SystemStatusCode[] = [
      'active',
      'nouveau',
      'en_attente',
      'bloque',
      'reporte',
      'termine',
      'archivable',
      'supprime',
    ];

    const expectedLabels: Record<SystemStatusCode, string> = {
      active: 'Activé',
      nouveau: 'Nouveau',
      en_attente: 'En attente',
      bloque: 'Bloqué',
      reporte: 'Reporté',
      termine: 'Terminé',
      archivable: 'Archivable',
      supprime: 'Supprimé',
    };

    for (const st of statuses) {
      const badge = createBadge({ kind: 'status', status: st });
      assert.ok(badge.element.classList.contains('cami-badge'));
      assert.ok(badge.element.classList.contains('cami-badge--status'));
      assert.equal(badge.element.getAttribute('data-status'), st);
      assert.equal(badge.element.textContent, expectedLabels[st]);
    }
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Badge : 6 niveaux canoniques de priorité dont faible (Record<PriorityCode, string> strict)', () => {
  const harness = installDomHarness();
  try {
    const priorities: PriorityCode[] = ['faible', 'normale', 'important', 'urgent', 'critique', 'super'];
    const expectedLabels: Record<PriorityCode, string> = {
      faible: 'Faible',
      normale: 'Normale',
      important: 'Important',
      urgent: 'Urgent',
      critique: 'Critique',
      super: 'Super Critique',
    };

    for (const pr of priorities) {
      const badge = createBadge({ kind: 'priority', priority: pr });
      assert.ok(badge.element.classList.contains('cami-badge--priority'));
      assert.equal(badge.element.getAttribute('data-priority'), pr);
      assert.equal(badge.element.textContent, expectedLabels[pr]);
    }
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Badge : createStatusBadge et createPriorityBadge avec customLabel et repli i18n défensif', () => {
  const harness = installDomHarness();
  try {
    // 1. createStatusBadge avec customLabel non vide
    const st1 = createStatusBadge('active', { customLabel: 'En cours de validation' });
    assert.equal(st1.element.getAttribute('data-status'), 'active');
    assert.equal(st1.element.textContent, 'En cours de validation');

    // 2. createPriorityBadge avec customLabel non vide
    const pr1 = createPriorityBadge('urgent', { customLabel: 'P0 - Bloquant' });
    assert.equal(pr1.element.getAttribute('data-priority'), 'urgent');
    assert.equal(pr1.element.textContent, 'P0 - Bloquant');

    // 3. createPriorityBadge sur 'faible' sans customLabel
    const prFaible = createPriorityBadge('faible');
    assert.equal(prFaible.element.getAttribute('data-priority'), 'faible');
    assert.equal(prFaible.element.textContent, 'Faible');

    // 4. Tests NÉGATIFS : customLabel vide, avec espaces uniquement, ou null/undefined retombe sur i18n
    const emptyStatus = createStatusBadge('termine', { customLabel: '' });
    assert.equal(emptyStatus.element.getAttribute('data-status'), 'termine');
    assert.equal(emptyStatus.element.textContent, 'Terminé');

    const whitespaceStatus = createStatusBadge('bloque', { customLabel: '   \t  ' });
    assert.equal(whitespaceStatus.element.getAttribute('data-status'), 'bloque');
    assert.equal(whitespaceStatus.element.textContent, 'Bloqué');

    const nullStatus = createStatusBadge('nouveau', { customLabel: null });
    assert.equal(nullStatus.element.getAttribute('data-status'), 'nouveau');
    assert.equal(nullStatus.element.textContent, 'Nouveau');

    const emptyPrio = createPriorityBadge('important', { customLabel: '' });
    assert.equal(emptyPrio.element.getAttribute('data-priority'), 'important');
    assert.equal(emptyPrio.element.textContent, 'Important');

    const whitespacePrio = createPriorityBadge('super', { customLabel: '   ' });
    assert.equal(whitespacePrio.element.getAttribute('data-priority'), 'super');
    assert.equal(whitespacePrio.element.textContent, 'Super Critique');

    // 5. Test update() dynamique préservant data-status/data-priority
    st1.update({ kind: 'status', status: 'termine', customLabel: 'Livré en prod' });
    assert.equal(st1.element.getAttribute('data-status'), 'termine');
    assert.equal(st1.element.textContent, 'Livré en prod');

    st1.update({ kind: 'status', status: 'termine', customLabel: '   ' });
    assert.equal(st1.element.getAttribute('data-status'), 'termine');
    assert.equal(st1.element.textContent, 'Terminé');
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Badge : Recurrence standard vs exception et infobulles normées', () => {
  const harness = installDomHarness();
  try {
    // 1. Récurrence normale
    const b1 = createBadge({ kind: 'recurrence', isException: false });
    assert.ok(b1.element.classList.contains('cami-badge--recurrence'));
    assert.equal(b1.element.getAttribute('title'), 'élément récurrent');
    assert.equal(b1.element.getAttribute('aria-label'), 'élément récurrent');
    const svg1 = b1.element.querySelector('svg');
    assert.ok(svg1);
    assert.ok(svg1.classList.contains('cami-ico-recurrence'));

    // 2. Exception
    const b2 = createBadge({ kind: 'recurrence', isException: true });
    assert.equal(b2.element.getAttribute('title'), 'occurrence modifiée');
    assert.equal(b2.element.getAttribute('aria-label'), 'occurrence modifiée');
    const svg2 = b2.element.querySelector('svg');
    assert.ok(svg2);
    assert.ok(svg2.classList.contains('cami-ico-recurrence-exception'));
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Badge : Portée (scope) des 4 modales de paramètres', () => {
  const harness = installDomHarness();
  try {
    const bGlobal = createBadge({ kind: 'scope', scope: 'global' });
    assert.equal(bGlobal.element.getAttribute('data-scope'), 'global');
    assert.equal(bGlobal.element.textContent, 'Synchronisé sur tous vos appareils');

    const bDevice = createBadge({ kind: 'scope', scope: 'device' });
    assert.equal(bDevice.element.getAttribute('data-scope'), 'device');
    assert.equal(bDevice.element.textContent, 'Propre à cet appareil uniquement');

    const bCarnet = createBadge({ kind: 'scope', scope: 'carnet', carnetName: 'Budget 2026' });
    assert.equal(bCarnet.element.getAttribute('data-scope'), 'carnet');
    assert.equal(bCarnet.element.textContent, 'Propre au Carnet : Budget 2026');

    const bShared = createBadge({ kind: 'scope', scope: 'shared' });
    assert.equal(bShared.element.getAttribute('data-scope'), 'shared');
    assert.equal(bShared.element.textContent, 'Partagé entre tous vos Carnets');
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Badge : Counter masqué à zéro si hideWhenZero', () => {
  const harness = installDomHarness();
  try {
    const b1 = createBadge({ kind: 'counter', count: 0, hideWhenZero: true });
    assert.equal(b1.element.style.display, 'none');

    // Mise à jour dynamique vers count > 0
    b1.update({ kind: 'counter', count: 5, hideWhenZero: true });
    assert.equal(b1.element.style.display, '');
    assert.equal(b1.element.textContent, '5');

    // Sans hideWhenZero : affiché à 0
    const b2 = createBadge({ kind: 'counter', count: 0, hideWhenZero: false, label: 'en attente' });
    assert.equal(b2.element.style.display, '');
    assert.equal(b2.element.textContent, '0 en attente');
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Badge : State (libellé utilisateur libre) et Tier de licence', () => {
  const harness = installDomHarness();
  try {
    const bState = createBadge({ kind: 'state', label: 'En révision client', toneId: '3' });
    assert.ok(bState.element.classList.contains('cami-badge--state'));
    assert.equal(bState.element.getAttribute('data-carnet-tone'), '3');
    assert.equal(bState.element.textContent, 'En révision client');

    const bTier = createBadge({ kind: 'tier', tier: 'expert' });
    assert.ok(bTier.element.classList.contains('cami-badge--tier'));
    assert.equal(bTier.element.getAttribute('data-tier'), 'expert');
    assert.equal(bTier.element.textContent, 'Expert');
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Card : data-carnet-tone, active, selected et vignette lazy', () => {
  const harness = installDomHarness();
  try {
    // 1. Carte avec vignette
    const card = createCard({
      title: 'Fiche Principale',
      subtitle: 'Détail 2026',
      toneId: '5',
      thumbnailSrc: 'https://example.com/thumb.webp',
      thumbnailAlt: 'Aperçu du carnet',
      selected: true,
      active: true,
      interactive: true,
    });

    assert.ok(card.element.classList.contains('cami-card'));
    assert.ok(card.element.classList.contains('cami-card--selected'));
    assert.ok(card.element.classList.contains('cami-card--interactive'));
    assert.equal(card.element.getAttribute('data-carnet-tone'), '5');
    assert.equal(card.element.getAttribute('data-selected'), 'true');
    assert.equal(card.element.getAttribute('aria-selected'), 'true');
    assert.equal(card.element.getAttribute('data-active-element'), 'true');
    assert.equal(card.element.getAttribute('aria-current'), 'true');

    // Vignette img avec loading="lazy" et decoding="async"
    const img = card.element.querySelector('img');
    assert.ok(img, 'L élément <img> doit être présent');
    assert.equal(img.getAttribute('loading'), 'lazy');
    assert.equal(img.getAttribute('decoding'), 'async');
    assert.equal(img.getAttribute('alt'), 'Aperçu du carnet');

    // En-tête titre / sous-titre
    assert.equal(card.element.querySelector('.cami-card-title')?.textContent, 'Fiche Principale');
    assert.equal(card.element.querySelector('.cami-card-subtitle')?.textContent, 'Détail 2026');

    // Corps body ouvert
    assert.ok(card.body.classList.contains('cami-card-body'));
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Card : Cas limite thumbnailSrc vide ou absent -> aucun <img> monté', () => {
  const harness = installDomHarness();
  try {
    const card1 = createCard({ title: 'Sans image' });
    assert.equal(card1.element.querySelector('img'), null);

    const card2 = createCard({ title: 'Image vide', thumbnailSrc: '   ' });
    assert.equal(card2.element.querySelector('img'), null);
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — Card : Écouteur de sélection, détachement après unmount et idempotence', () => {
  const harness = installDomHarness();
  try {
    let selectCount = 0;
    const card = createCard({
      title: 'Carte cliquable',
      interactive: true,
      onSelect: () => {
        selectCount++;
      },
    });

    const container = harness.document.createElement('div');
    card.mount(container as unknown as HTMLElement);
    assert.ok(card.element.parentNode === (container as unknown as ParentNode), 'Carte montée dans container');

    // Clic monté
    card.element.click();
    assert.equal(selectCount, 1);

    // Démontage
    card.unmount();
    assert.ok(card.element.parentNode === null, 'Carte démontée du DOM');

    // Clic après unmount -> écouteur détaché
    card.element.click();
    assert.equal(selectCount, 1);

    // Mise à jour de sélection après unmount sans erreur
    card.setSelected(true);
    assert.equal(card.element.getAttribute('data-selected'), 'true');

    // Idempotence du unmount()
    assert.doesNotThrow(() => {
      card.unmount();
      card.unmount();
    });
  } finally {
    harness.cleanup();
  }
});

test('UI Primitives — P1.2 (doc explicite sans global) & P1.7a (filtrage URL image sécurisée sur Card)', () => {
  const harness = installDomHarness();
  const doc = harness.document as unknown as Document;
  harness.cleanup(); // Supprime globalThis.document pour vérifier le passage explicite de doc

  const btn = createButton({ label: 'Valider', variant: 'primary', doc });
  assert.equal(btn.element.tagName, 'BUTTON');
  const badge = createBadge({ kind: 'tier', tier: 'complet', doc });
  assert.equal(badge.element.textContent, 'Complet');

  // P1.7a : bloque javascript: et data:text/html, autorise https:, blob:, data:image/* et ./
  for (const unsafe of ['javascript:alert(1)', 'data:text/html,<svg/onload=1>', 'vbscript:msgbox(1)']) {
    const unsafeCard = createCard({ title: 'Unsafe', thumbnailSrc: unsafe, doc });
    assert.equal(unsafeCard.element.querySelector('img'), null, `URL dangereuse bloquée : ${unsafe}`);
  }
  for (const safe of ['https://ex.org/a.webp', 'blob:https://ex.org/123', 'data:image/png;base64,AA==', './thumb.png']) {
    const safeCard = createCard({ title: 'Safe', thumbnailSrc: safe, doc });
    assert.ok(safeCard.element.querySelector('img'), `URL sûre autorisée : ${safe}`);
  }
});
