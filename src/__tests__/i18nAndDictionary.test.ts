/**
 * @file src/__tests__/i18nAndDictionary.test.ts
 * @description Tests unitaires de la Tranche 3.2 (Lot 3.2.4 — `src/i18n/`) :
 *   - Catalogue socle `fr.json` : vocabulaire strict (« élément / sous-élément », « Carnet »,
 *     « Calendriers », zéro « tâche / sous-tâche », zéro « Santé », zéro emoji `🗑️`) et plafonds
 *   - Service `i18n` : interpolation `{{param}}`, pluriels `_zero`/`_one`/`_other`, replis,
 *     chargement paresseux 6 langues, `isLanguageSelectorVisible() === false`, formatage `Intl`
 *   - `DataDictionary` : scoping `(carnetId, tableId?, fieldId)`, non-traduction des libellés
 *     libres utilisateur (`customLabel`), parité « Zéro Trace », `purgeBriqueEntries` et légende.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import {
  AVAILABLE_LOCALES,
  SUPPORTED_LOCALES,
  createI18nService,
  i18n,
  isLanguageSelectorVisible,
} from '../i18n/i18n.ts';
import {
  CORE_DICTIONARY_ENTRIES,
  createDataDictionary,
} from '../i18n/dataDictionary.ts';

function normalizeSpaces(text: string): string {
  return text.replace(/[\u00a0\u202f]/g, ' ');
}

test('i18n fr.json — Vocabulaire métier strict, libellés verrouillés et plafonds modulaires', () => {
  const rootDir = process.cwd();
  const frPath = path.join(rootDir, 'src/i18n/fr.json');
  const i18nPath = path.join(rootDir, 'src/i18n/i18n.ts');
  const dictPath = path.join(rootDir, 'src/i18n/dataDictionary.ts');

  const frRaw = fs.readFileSync(frPath, 'utf8');
  assert.equal(frRaw.split('\n').length <= 1500, true, 'fr.json doit rester <= 1500 lignes');
  assert.equal(
    fs.readFileSync(i18nPath, 'utf8').split('\n').length <= 280,
    true,
    'i18n.ts doit rester <= 280 lignes'
  );
  assert.equal(
    fs.readFileSync(dictPath, 'utf8').split('\n').length <= 310,
    true,
    'dataDictionary.ts doit rester <= 310 lignes'
  );

  const frJson = JSON.parse(frRaw) as Record<string, string>;
  for (const [key, value] of Object.entries(frJson)) {
    assert.equal(typeof value, 'string', `La valeur de ${key} doit être une chaîne`);
    assert.equal(/(?:^|[^\p{L}])(?:sous-)?t[aâ]ches?(?:$|[^\p{L}])/iu.test(value), false, `Mot interdit "tâche" détecté dans ${key} : ${value}`);
    assert.equal(/sant[eé]/i.test(value), false, `Mot interdit "Santé" détecté dans ${key} : ${value}`);
    assert.equal(value.includes('🗑️'), false, `Emoji interdit 🗑️ détecté dans ${key}`);
  }

  // 8 Statuts verrouillés
  assert.equal(i18n.t('status.active'), 'Activé');
  assert.equal(i18n.t('status.nouveau'), 'Nouveau');
  assert.equal(i18n.t('status.en_attente'), 'En attente');
  assert.equal(i18n.t('status.bloque'), 'Bloqué');
  assert.equal(i18n.t('status.reporte'), 'Reporté');
  assert.equal(i18n.t('status.termine'), 'Terminé');
  assert.equal(i18n.t('status.archivable'), 'Archivable');
  assert.equal(i18n.t('status.supprime'), 'Supprimé');

  // Priorités (dont Faible et Non prioritaire)
  assert.equal(i18n.t('priority.none'), 'Non prioritaire');
  assert.equal(i18n.t('priority.faible'), 'Faible');
  assert.equal(i18n.t('priority.normale'), 'Normale');
  assert.equal(i18n.t('priority.important'), 'Important');
  assert.equal(i18n.t('priority.urgent'), 'Urgent');
  assert.equal(i18n.t('priority.critique'), 'Critique');
  assert.equal(i18n.t('priority.super'), 'Super Critique');

  // Textes verbatim E.2 (alignés REGLES_UI_UX.md §5.3 — arbitrage 3A)
  assert.equal(
    i18n.t('firstRun.welcome_subtitle'),
    'Organisez tous vos Carnets personnels et professionnels : gratuit à vie sur la base essentielle (sans compte imposé), utilisable hors ligne ou synchronisé, et évolutif selon vos besoins.'
  );
  assert.equal(
    i18n.t('firstRun.free_promise'),
    'Autonome même sans Internet : vos données restent sous votre contrôle, sur cet appareil et sur vos supports de synchronisation.'
  );

  // Template #1 (F.3)
  assert.equal(i18n.t('template.01.title'), "Carnet d'échéances");
  assert.equal(
    i18n.t('template.01.description'),
    'Suivez vos échéances, sous-éléments, priorités, récurrences et votre capacité journalière, 100 % hors-ligne.'
  );
  assert.equal(i18n.t('template.01.notice_title'), "Découvrir le Carnet d'échéances");
  assert.equal(i18n.t('template.01.notice_open_full'), 'Ouvrir la notice complète');
  assert.equal(i18n.t('template.01.notice_dont_show_again'), "Ne plus afficher à l'ouverture de ce modèle");

  // 5 états vides distincts (G.3)
  assert.equal(i18n.t('empty.trash_elements'), 'La corbeille est vide');
  assert.equal(
    i18n.t('empty.trash_hint'),
    'Les éléments supprimés restent récupérables ici avant purge définitive.'
  );
  assert.equal(i18n.t('empty.hidden_by_defaults'), 'Tous les éléments actifs sont terminés ou archivés');
  assert.equal(i18n.t('empty.show_hidden_defaults'), 'Afficher les éléments terminés / archivables');
  assert.equal(i18n.t('empty.readonly_empty'), 'Aucun élément à consulter dans ce Carnet en lecture seule');

  // Briques canoniques et inspecteur 12 briques socles
  assert.equal(i18n.t('brique.priorites.label'), 'Priorités');
  assert.equal(i18n.t('brique.durees.label'), 'Durées');
  assert.equal(i18n.t('brique.categories.label'), 'Catégories');
  assert.equal(i18n.t('brique.recurrences.label'), 'Récurrences');
  assert.equal(i18n.t('brique.planification_capacite.label'), 'Planification & Capacité');
  assert.equal(i18n.t('brique.etats_personnalises.label'), 'États personnalisés');
  assert.equal(i18n.t('brique.tableur_impression_html.label'), 'Tableur, Impression & Export HTML');
  assert.equal(i18n.t('brique.interactive_entities.label'), 'Entités interactives');
  assert.equal(
    i18n.t('modal3.dev_mandatory_heading'),
    'Inspecteur Mode Développeur — 12 briques socles obligatoires (lecture seule)'
  );

  // 4 portées
  assert.equal(i18n.t('scope.global'), 'Synchronisé sur tous vos appareils');
  assert.equal(i18n.t('scope.device'), 'Propre à cet appareil uniquement');
  assert.equal(i18n.t('scope.carnet', { name: 'Maison' }), 'Propre au Carnet : Maison');
  assert.equal(i18n.t('scope.shared'), 'Partagé entre tous vos Carnets');

  // 4 états Option H1
  assert.equal(i18n.t('security.unsecured'), 'Non sécurisé');
  assert.equal(i18n.t('security.locked_unencrypted'), 'Verrouillé · Non chiffré');
  assert.equal(i18n.t('security.carnet_encrypted'), 'Carnet chiffré');
  assert.equal(i18n.t('security.all_encrypted'), 'Tous chiffrés');

  // Menu ☰ sans mot « Santé », OPFS Bloc A/B, 3 bandeaux, First-Run
  assert.equal(i18n.t('menu.device_diagnostic'), 'Réglages de cet appareil & Diagnostic');
  assert.equal(i18n.t('modal2.diagnostic_title'), 'État technique & Diagnostic local');
  assert.equal(i18n.t('opfs.storage_refused.block_a_title').includes('Bloc A'), true);
  assert.equal(i18n.t('opfs.storage_refused.block_b_title').includes('Bloc B'), true);
  assert.equal(i18n.t('banner.sw_update.message'), 'Nouvelle version prête');
  assert.equal(i18n.t('firstRun.install_advice').includes('écran d\'accueil'), true);
});

test('i18n Service — Interpolation, pluriels, replis et chargement paresseux', async () => {
  assert.deepEqual(SUPPORTED_LOCALES, ['fr', 'en', 'nl', 'de', 'es', 'it']);
  assert.deepEqual(AVAILABLE_LOCALES, ['fr']);
  assert.equal(isLanguageSelectorVisible(), false);

  const service = createI18nService();
  assert.equal(service.getLocale(), 'fr');

  // Interpolation {{param}} et absence de 'undefined' si paramètre absent
  assert.equal(service.t('scope.carnet', { name: 'Projets' }), 'Propre au Carnet : Projets');
  const missingParamText = service.t('scope.carnet');
  assert.equal(missingParamText.includes('undefined'), false);
  assert.equal(missingParamText.includes('{{'), false);
  assert.equal(missingParamText, 'Propre au Carnet : ');

  // Pluriels _zero / _one / _other
  assert.equal(service.t('action.elements_count', { count: 0 }), 'Aucun élément');
  assert.equal(service.t('action.elements_count', { count: 1 }), '1 élément');
  assert.equal(service.t('action.elements_count', { count: 12 }), '12 éléments');

  // Clé introuvable -> retourne la clé brute
  assert.equal(service.t('cle.inexistante.test'), 'cle.inexistante.test');

  // Repli sans exception si catalogue 'en' non livré
  await service.setLocale('en');
  assert.equal(service.getLocale(), 'fr');
  assert.equal(service.t('status.termine'), 'Terminé');

  // Chargement paresseux injectable pour langue cible + repli partiel vers fr
  const customService = createI18nService({
    loader: async (locale) => {
      if (locale === 'en') {
        return {
          status: { active: 'Active', termine: 'Done' },
          scope: { carnet: 'Scoped to Notebook: {{name}}' },
        };
      }
      return null;
    },
  });
  await customService.setLocale('en');
  assert.equal(customService.getLocale(), 'en');
  assert.equal(customService.t('status.termine'), 'Done');
  assert.equal(customService.t('scope.carnet', { name: 'Budget' }), 'Scoped to Notebook: Budget');
  // Clé absente dans 'en' -> repli sur 'fr'
  assert.equal(customService.t('status.archivable'), 'Archivable');

  // Bascule vers une autre langue absente -> repli propre sur 'fr'
  await customService.setLocale('it');
  assert.equal(customService.getLocale(), 'fr');
  assert.equal(customService.t('status.termine'), 'Terminé');
});

test('i18n Formatage Intl — Dates, nombres et montants en centimes INTEGER', () => {
  const service = createI18nService();

  const euroPos = normalizeSpaces(service.formatCurrencyCents(12345, 'EUR'));
  assert.equal(euroPos, '123,45 €');

  const euroNeg = normalizeSpaces(service.formatCurrencyCents(-50, 'EUR'));
  assert.equal(euroNeg, '-0,50 €');

  const euroZero = normalizeSpaces(service.formatCurrencyCents(0, 'EUR'));
  assert.equal(euroZero, '0,00 €');

  const euroNegZero = normalizeSpaces(service.formatCurrencyCents(-0, 'EUR'));
  assert.equal(euroNegZero, '0,00 €');

  assert.equal(service.formatCurrencyCents(Number.NaN, 'EUR'), '');

  const numFormatted = normalizeSpaces(service.formatNumber(1234.5, { minimumFractionDigits: 2 }));
  assert.equal(numFormatted, '1 234,50');
  assert.equal(service.formatNumber(Number.POSITIVE_INFINITY), '');

  const dateFormatted = service.formatDate(new Date('2026-12-17T10:30:00Z'), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'UTC',
  });
  assert.equal(dateFormatted, '17/12/2026');
  assert.equal(service.formatDate('date-invalide'), '');
  assert.equal(service.formatDate(''), '');
  assert.equal(service.formatDate(Number.NaN), '');
});

test('DataDictionary — Champs système core, scoping (carnetId, tableId?, fieldId) et customLabel intact', async () => {
  const service = createI18nService({
    loader: async (locale) =>
      locale === 'en'
        ? {
            dictionary: {
              core: {
                title: { label: 'Title', description: 'Main item title.' },
              },
              brique: {
                finances_amount: { label: 'Amount', description: 'Amount in cents.' },
              },
            },
          }
        : null,
  });

  const dict = createDataDictionary(service);

  const coreIds = CORE_DICTIONARY_ENTRIES.map((e) => e.fieldId);
  for (const expectedId of [
    'id',
    'title',
    'description',
    'status',
    'priority',
    'start_local',
    'end_local',
    'due_local',
    'reminders',
    'parent_id',
    'created_at_ms',
    'updated_at_ms',
    'notes',
  ]) {
    assert.equal(coreIds.includes(expectedId), true, `Champ système manquant : ${expectedId}`);
  }

  assert.equal(CORE_DICTIONARY_ENTRIES.find((e) => e.fieldId === 'description')?.valueType, 'long_text');
  assert.equal(CORE_DICTIONARY_ENTRIES.find((e) => e.fieldId === 'end_local')?.valueType, 'datetime');
  assert.equal(CORE_DICTIONARY_ENTRIES.find((e) => e.fieldId === 'reminders')?.valueType, 'text');
  assert.equal(CORE_DICTIONARY_ENTRIES.find((e) => e.fieldId === 'parent_id')?.valueType, 'text');
  assert.ok(
    CORE_DICTIONARY_ENTRIES.find((e) => e.fieldId === 'priority')?.descriptionFallback?.includes(
      'non prioritaire ou de Faible à Super'
    )
  );

  const carnetA = '01950000-0000-7000-8000-000000000001';
  const carnetB = '01950000-0000-7000-8000-000000000002';
  const tableA = '01950000-0000-7000-8000-0000000000a1';
  const tableB = '01950000-0000-7000-8000-0000000000b2';

  const fieldsTableA: FieldDefinition[] = [
    {
      fieldId: 'code',
      type: 'text',
      customLabel: 'Référence catalogue',
      customDescription: 'Code interne du produit.',
      order: 1,
    },
    {
      fieldId: 'prix_ttc',
      type: 'money_cents',
      customLabel: 'Prix TTC',
      unit: 'EUR',
      order: 2,
    },
  ];
  const fieldsTableB: FieldDefinition[] = [
    {
      fieldId: 'code',
      type: 'text',
      customLabel: 'Code variante',
      customDescription: 'Identifiant de déclinaison.',
      order: 1,
    },
  ];
  const fieldsCarnetB: FieldDefinition[] = [
    {
      fieldId: 'kilometrage',
      type: 'number',
      customLabel: 'Kilométrage relevé',
      unit: 'km',
      order: 1,
    },
  ];

  dict.registerFieldsFromDefinitions(carnetA, fieldsTableA, tableA);
  dict.registerFieldsFromDefinitions(carnetA, fieldsTableB, tableB);
  dict.registerFieldsFromDefinitions(carnetB, fieldsCarnetB);

  // Bascule en anglais : les champs système traduisibles changent, customLabel reste strictement intact
  await service.setLocale('en');

  const mapTableA = dict.resolveLabelMap({ carnetId: carnetA, tableId: tableA });
  const mapTableB = dict.resolveLabelMap({ carnetId: carnetA, tableId: tableB });
  const mapCarnetB = dict.resolveLabelMap({ carnetId: carnetB });

  assert.equal(mapTableA.title.shortLabel, 'Title');
  assert.equal(mapTableA.code.shortLabel, 'Référence catalogue');
  assert.equal(mapTableA.prix_ttc.shortLabel, 'Prix TTC');
  assert.equal(mapTableA.kilometrage, undefined);

  // Isolation des deux tables homonymes ('code') du même Carnet
  assert.equal(mapTableB.code.shortLabel, 'Code variante');
  assert.equal(mapTableB.prix_ttc, undefined);

  assert.equal(mapCarnetB.kilometrage.shortLabel, 'Kilométrage relevé');
  assert.equal(mapCarnetB.code, undefined);

  // Sérialisation RPC pure garantie
  assert.deepEqual(JSON.parse(JSON.stringify(mapTableA)), mapTableA);

  // Export légende triée [code, libellé court, description, type, unité]
  const legendA = dict.exportLegendRows({ carnetId: carnetA, tableId: tableA });
  const prixRow = legendA.find((row) => row[0] === 'prix_ttc');
  assert.deepEqual(prixRow, ['prix_ttc', 'Prix TTC', '', 'money_cents', 'EUR']);
  const sortedCodes = legendA.map((r) => r[0]);
  const expectedSorted = [...sortedCodes].sort((a, b) => a.localeCompare(b, 'fr'));
  assert.deepEqual(sortedCodes, expectedSorted);
});

test('DataDictionary — Parité Zéro Trace stricte et purgeBriqueEntries', () => {
  const service = createI18nService();
  const dict = createDataDictionary(service);

  const carnetA = '01950000-0000-7000-8000-000000000011';
  const carnetB = '01950000-0000-7000-8000-000000000022';

  dict.registerEntries([
    {
      carnetId: carnetA,
      tableId: null,
      fieldId: 'facets.finances.montant_cents',
      sourceKind: 'brique',
      briqueId: 'finances',
      shortLabelKey: 'brique.finances.label',
      descriptionKey: 'brique.finances.label',
      valueType: 'money_cents',
      unit: 'EUR',
    },
    {
      carnetId: carnetA,
      tableId: null,
      fieldId: 'facets.etats.custom_state',
      sourceKind: 'brique',
      briqueId: 'etats',
      shortLabelKey: 'brique.etats.label',
      descriptionKey: 'brique.etats.label',
      valueType: 'select',
    },
    {
      carnetId: carnetB,
      tableId: null,
      fieldId: 'facets.finances.montant_cents',
      sourceKind: 'brique',
      briqueId: 'finances',
      shortLabelKey: 'brique.finances.label',
      descriptionKey: 'brique.finances.label',
      valueType: 'money_cents',
      unit: 'EUR',
    },
  ]);

  // Brique inactive (enabledBriqueIds vide ou omet 'finances') -> Zéro Trace
  const entriesNone = dict.listEntries({ carnetId: carnetA, enabledBriqueIds: [] });
  assert.equal(
    entriesNone.some((e) => e.briqueId === 'finances' || e.briqueId === 'etats'),
    false,
    'Aucune entrée de brique inactive ne doit être exposée'
  );
  const mapNone = dict.resolveLabelMap({ carnetId: carnetA });
  assert.equal(mapNone['facets.finances.montant_cents'], undefined);
  assert.equal(mapNone['facets.etats.custom_state'], undefined);

  // Brique 'finances' active uniquement -> 'finances' visible, 'etats' invisible
  const mapFinancesOnly = dict.resolveLabelMap({
    carnetId: carnetA,
    enabledBriqueIds: ['finances'],
  });
  assert.equal(mapFinancesOnly['facets.finances.montant_cents'].shortLabel, 'Finances & budgets');
  assert.equal(mapFinancesOnly['facets.etats.custom_state'], undefined);

  // Purge ciblée de 'finances' sur carnetA : ne touche ni 'etats' sur carnetA ni 'finances' sur carnetB
  const purgedCount = dict.purgeBriqueEntries(carnetA, 'finances');
  assert.equal(purgedCount, 1);

  const afterPurgeA = dict.resolveLabelMap({
    carnetId: carnetA,
    enabledBriqueIds: ['finances', 'etats'],
  });
  assert.equal(afterPurgeA['facets.finances.montant_cents'], undefined);
  assert.equal(afterPurgeA['facets.etats.custom_state'].shortLabel, 'États personnalisés');

  const afterPurgeB = dict.resolveLabelMap({
    carnetId: carnetB,
    enabledBriqueIds: ['finances'],
  });
  assert.equal(afterPurgeB['facets.finances.montant_cents'].shortLabel, 'Finances & budgets');
});

test('P1.4 & P1.6 — Clés tier.*/fieldType.* dans fr.json (19 types), légende multi-table qualifiée, removeEntry et purgeCarnetEntries', () => {
  const service = createI18nService();
  // P1.4 : 4 tiers et 19 fieldType présents (D.4)
  for (const tier of ['gratuit', 'plus', 'complet', 'expert']) {
    assert.notEqual(service.t(`tier.${tier}`), `tier.${tier}`);
  }
  for (const ft of [
    'text', 'long_text', 'number', 'money_cents', 'date', 'datetime', 'boolean',
    'select', 'multi_select', 'media', 'sensor_measure', 'relation', 'lookup', 'rollup', 'formula',
    'url', 'email', 'phone', 'address',
  ]) {
    assert.notEqual(service.t(`fieldType.${ft}`), `fieldType.${ft}`, `Clé manquante fieldType.${ft}`);
  }

  // P1.6 : exportLegendRows sans tableId qualifie les champs de table en tableId.fieldId
  const dict = createDataDictionary(service);
  const c1 = '01950000-0000-7000-8000-0000000000aa';
  const c2 = '01950000-0000-7000-8000-0000000000bb';
  dict.registerFieldsFromDefinitions(c1, [{ fieldId: 'code', type: 'text', customLabel: 'Code A', order: 1 }], 'tbl_a');
  dict.registerFieldsFromDefinitions(c1, [{ fieldId: 'code', type: 'text', customLabel: 'Code B', order: 1 }], 'tbl_b');
  dict.registerFieldsFromDefinitions(c2, [{ fieldId: 'note', type: 'text', customLabel: 'Note C2', order: 1 }]);

  const legendMulti = dict.exportLegendRows({ carnetId: c1 });
  assert.ok(legendMulti.some((r) => r[0] === 'tbl_a.code' && r[1] === 'Code A'));
  assert.ok(legendMulti.some((r) => r[0] === 'tbl_b.code' && r[1] === 'Code B'));

  // removeEntry ciblé
  assert.equal(dict.removeEntry(c1, 'code', 'tbl_a'), true);
  assert.equal(dict.removeEntry(c1, 'code', 'tbl_a'), false);
  assert.equal(dict.exportLegendRows({ carnetId: c1 }).some((r) => r[0] === 'tbl_a.code'), false);

  // purgeCarnetEntries supprime uniquement le Carnet c1
  assert.equal(dict.purgeCarnetEntries(c1), 1);
  assert.equal(dict.exportLegendRows({ carnetId: c1 }).some((r) => r[0] === 'tbl_b.code'), false);
  assert.equal(dict.resolveLabelMap({ carnetId: c2 }).note.shortLabel, 'Note C2');
});

test('Tests négatifs i18n & DataDictionary — Zéro Trace briques inactives et clés inconnues', () => {
  const service = createI18nService();
  const dict = createDataDictionary(service);

  // Clé inexistante : renvoie la clé brute sans exception
  const unknownKey = 'inexistante.cle.test.xyz';
  assert.equal(service.t(unknownKey), unknownKey);
  assert.equal(service.t('unknown.deep.key', { val: 42 }), 'unknown.deep.key');

  // Enregistrement d'une entrée rattachée à une brique inexistante / inactive
  const carnetTest = '01950000-0000-7000-8000-000000000099';
  dict.registerEntry({
    carnetId: carnetTest,
    tableId: null,
    fieldId: 'facets.fantome.champ',
    sourceKind: 'brique',
    briqueId: 'brique_inactive',
    shortLabelKey: 'brique.fantome.label',
    descriptionKey: 'brique.fantome.desc',
    valueType: 'text',
  });

  // Zéro Trace : resolveLabelMap n'expose jamais de champ pour une brique non activée
  const labelMapEmpty = dict.resolveLabelMap({ carnetId: carnetTest, enabledBriqueIds: [] });
  assert.equal(labelMapEmpty['facets.fantome.champ'], undefined);

  const labelMapOther = dict.resolveLabelMap({ carnetId: carnetTest, enabledBriqueIds: ['autre_brique'] });
  assert.equal(labelMapOther['facets.fantome.champ'], undefined);

  const entries = dict.listEntries({ carnetId: carnetTest, enabledBriqueIds: [] });
  assert.equal(entries.some((e) => e.fieldId === 'facets.fantome.champ'), false);

  // P0.5 : Option M1 (`categories:<uuidv7>`) active bien l'entrée générique `briqueId: 'categories'` et l'entrée d'instance
  const catInstId = 'categories:01950000-0000-7000-8000-000000000001';
  dict.registerEntry({
    carnetId: carnetTest,
    tableId: null,
    fieldId: 'facets.categories.categoryIds',
    sourceKind: 'brique',
    briqueId: 'categories',
    shortLabelKey: 'brique.categories.label',
    descriptionKey: 'brique.categories.label',
    valueType: 'multi_select',
  });
  dict.registerEntry({
    carnetId: carnetTest,
    tableId: null,
    fieldId: `facets.${catInstId}.categoryIds`,
    sourceKind: 'brique',
    briqueId: catInstId,
    shortLabelKey: 'brique.categories.label',
    descriptionKey: 'brique.categories.label',
    valueType: 'multi_select',
  });
  const mapM1 = dict.resolveLabelMap({ carnetId: carnetTest, enabledBriqueIds: [catInstId] });
  assert.equal(mapM1['facets.categories.categoryIds']?.shortLabel, 'Catégories');
  assert.equal(mapM1[`facets.${catInstId}.categoryIds`]?.shortLabel, 'Catégories');
  assert.equal(dict.purgeBriqueEntries(carnetTest, catInstId), 1);
  const mapAfterInstPurge = dict.resolveLabelMap({ carnetId: carnetTest, enabledBriqueIds: [catInstId] });
  assert.equal(mapAfterInstPurge[`facets.${catInstId}.categoryIds`], undefined);
  assert.equal(dict.purgeBriqueEntries(carnetTest, 'categories'), 1);
});

test('Tokens CSS — Priorité Faible définie sur les 4 thèmes avec WCAG AA et zéro couleur en dur', () => {
  const rootDir = process.cwd();
  const tokensPath = path.join(rootDir, 'src/theme/tokens.css');
  const tokensCss = fs.readFileSync(tokensPath, 'utf8');

  // Les jetons --cami-prio-faible-* doivent apparaître au moins 4 fois (un par thème)
  const bgMatches = tokensCss.match(/--cami-prio-faible-bg:\s*#[0-9a-fA-F]{6};/g) ?? [];
  const fgMatches = tokensCss.match(/--cami-prio-faible-fg:\s*#[0-9a-fA-F]{6};/g) ?? [];
  const borderMatches = tokensCss.match(/--cami-prio-faible-border:\s*#[0-9a-fA-F]{6};/g) ?? [];

  assert.equal(bgMatches.length, 4, 'Doit définir --cami-prio-faible-bg sur les 4 thèmes');
  assert.equal(fgMatches.length, 4, 'Doit définir --cami-prio-faible-fg sur les 4 thèmes');
  assert.equal(borderMatches.length, 4, 'Doit définir --cami-prio-faible-border sur les 4 thèmes');

  // Sélecteur [data-priority="faible"] dans base.css
  const basePath = path.join(rootDir, 'src/theme/base.css');
  const baseCss = fs.readFileSync(basePath, 'utf8');
  assert.ok(baseCss.includes('[data-priority="faible"]'), 'base.css doit contenir le sélecteur [data-priority="faible"]');
});

test('i18n & Tokens — Date principale et tokens framboise --cami-overdue-*', () => {
  // Clés i18n Date principale
  assert.equal(
    i18n.t('modal3.primary_date_field'),
    'Date principale du Carnet (affichage, tri & récurrences)'
  );
  assert.equal(i18n.t('modal3.primary_date_option_start'), 'Date de début');
  assert.equal(i18n.t('modal3.primary_date_option_due'), 'Échéance');
  assert.equal(i18n.t('modal3.primary_date_option_end'), 'Date de fin');
  assert.equal(i18n.t('filters.sort_primary_date'), 'Date principale');
  assert.match(
    i18n.t('brique.recurrences.anchor_readonly_carnet', { field: 'Date de début' }),
    /Ancrée sur la date principale du Carnet : Date de début/
  );
  assert.match(
    i18n.t('brique.recurrences.anchor_empty_warning', { field: 'Date de début' }),
    /Renseignez la date principale du Carnet \(Date de début\)/
  );
  assert.equal(
    i18n.t('listView.primary_date_aria', { date: '15/05/2026' }),
    'Date principale : 15/05/2026'
  );
  assert.equal(i18n.t('listView.overdue_aria'), 'En retard');

  // Jetons --cami-overdue-*
  const rootDir = process.cwd();
  const tokensPath = path.join(rootDir, 'src/theme/tokens.css');
  const tokensCss = fs.readFileSync(tokensPath, 'utf8');

  const overdueFg = tokensCss.match(/--cami-overdue-fg:\s*#[0-9a-fA-F]{6};/g) ?? [];
  const overdueBorder = tokensCss.match(/--cami-overdue-border:\s*#[0-9a-fA-F]{6};/g) ?? [];
  const overdueBg = tokensCss.match(/--cami-overdue-bg:\s*rgba\([^)]+\);/g) ?? [];

  assert.equal(overdueFg.length, 4, 'Doit définir --cami-overdue-fg sur les 4 thèmes');
  assert.equal(overdueBorder.length, 4, 'Doit définir --cami-overdue-border sur les 4 thèmes');
  assert.equal(overdueBg.length, 4, 'Doit définir --cami-overdue-bg sur les 4 thèmes');
});

test('i18n Socle Prompt 2 — Clés date.wd_short_1..7, common, SAF, congés/fériés, capacité, filtres/multi-tri, MAJ/cache & CSV', () => {
  const requiredSocleKeys = [
    // C1-18 : 7 clés Socle jours courts (hors brique.recurrences.*)
    'date.wd_short_1',
    'date.wd_short_2',
    'date.wd_short_3',
    'date.wd_short_4',
    'date.wd_short_5',
    'date.wd_short_6',
    'date.wd_short_7',
    // C2-11 : booléens Socle
    'common.yes',
    'common.no',
    // C5-6 : ré-autorisation SAF
    'sync.auth_local_reauth_required',
    'sync.state_saf_reauth_required',
    'sync.action_reauthorize_local_folder',
    'sync.saf_reauth_success',
    'sync.saf_fallback_required',
    // Q16 : jours de congé & préréglages fériés
    'modal3.business_days_preset_label',
    'modal3.business_days_preset_none',
    'modal3.business_days_preset_fr',
    'modal3.business_days_preset_be',
    'modal3.business_days_preset_ch',
    'modal3.business_days_preset_lu',
    'modal3.business_days_preset_ca_qc',
    'modal3.business_days_preset_import_btn',
    'modal3.business_days_leaves_label',
    'modal3.business_days_leaves_empty',
    'modal3.business_days_leave_add_label',
    'modal3.business_days_leave_error_invalid',
    'modal3.business_days_leave_error_duplicate',
    // Q15 : modes de report capacité
    'capacity.report_mode_label',
    'capacity.report_mode_smooth',
    'capacity.report_mode_all_today',
    'capacity.manual_only_hint',
    'capacity.report_overdue_empty',
    // Q13 : filtres rapides & multi-tri
    'filters.section_quick',
    'filters.quick_all',
    'filters.quick_overdue',
    'filters.quick_today',
    'filters.quick_this_week',
    'filters.quick_this_month',
    'filters.quick_duplicates',
    'filters.quick_has_media',
    'filters.quick_recurrence_units',
    'filters.category_none',
    'filters.date_field_label',
    'filters.sort_add_criterion',
    'filters.sort_remove_criterion',
    'filters.sort_level_aria',
    'filters.sort_status',
    'filters.sort_created',
    // Q22 : diagnostic MAJ/cache & infobulle emplacement
    'modal2.diagnostic_check_updates',
    'modal2.diagnostic_updates_checking',
    'modal2.diagnostic_updates_up_to_date',
    'modal2.diagnostic_updates_available',
    'modal2.diagnostic_updates_offline',
    'modal2.diagnostic_clear_cache',
    'modal2.diagnostic_clear_cache_done',
    'modal2.diagnostic_clear_cache_hint',
    'nav.header_location_tooltip',
    // C5-12 : libellés CSV externalisés
    'export.csv.include_notes',
    'export.csv.transversal',
    'export.csv.space_kind_carnet',
    'export.csv.space_kind_meta_carnet',
    'export.csv.space_kind_user_profile',
    'export.csv.space_kind_user_blueprint',
    'export.csv.space_kind_user_module',
    'export.csv.space_kind_shared_catalog',
    'export.csv.space_kind_app_global_preferences',
    'export.csv.record_kind_element',
    'export.csv.record_kind_person_physical',
    'export.csv.record_kind_person_legal',
    'export.csv.record_kind_shared_resource',
    'export.csv.readme_title',
  ] as const;

  for (const key of requiredSocleKeys) {
    assert.equal(key.startsWith('brique.recurrences.'), false, `Clé Socle couplée à brique.recurrences.* : ${key}`);
    const translated = i18n.t(key, { name: 'Dossier', year: 2027, index: 1, storage: 'OPFS', version: '2.0.0.0' });
    assert.notEqual(translated, key, `Clé Socle absente dans fr.json : ${key}`);
    assert.ok(translated.trim().length > 0, `Clé Socle vide dans fr.json : ${key}`);
  }

  assert.equal(i18n.t('date.wd_short_1'), 'Lun');
  assert.equal(i18n.t('date.wd_short_7'), 'Dim');
  assert.equal(i18n.t('common.yes'), 'Oui');
  assert.equal(i18n.t('common.no'), 'Non');
});


