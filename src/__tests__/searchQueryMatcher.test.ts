/**
 * @file src/__tests__/searchQueryMatcher.test.ts
 * @description Tests unitaires exhaustifs du moteur pur `searchQueryMatcher.ts` :
 *   1. Cas nominaux (mots simples, accents NFD, phrases exactes, `AND`/`ET`, `OR`/`OU`,
 *      `NOT`/`NON`/`-`, parenthèses, priorité `NOT > AND > OR`, `extractFts5SafeTerms`).
 *   2. 3 catégories de tests négatifs obligatoires :
 *      - Saisies invalides / malformées / caractères spéciaux SQL & regex ;
 *      - Anti-ReDoS & bornage `B1` (`10 000` car. + `500` parenthèses imbriquées en `< 20 ms`) ;
 *      - Étanchéité (tableaux `null`/`undefined`/vides, immutabilité & réutilisation).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SEARCH_AST_DEPTH,
  MAX_SEARCH_QUERY_LENGTH,
  MAX_SEARCH_TOKENS,
  compileSearchQuery,
  extractFts5SafeTerms,
  matchesCompiledSearch,
  normalizeSearchText,
  type SearchAstNode,
} from '../compute/searchQueryMatcher.ts';
import {
  compileSafeRegexQuery,
  matchesSafeRegexQuery,
  validateSafeRegexPattern,
} from '../compute/searchRegexMatcher.ts';

function computeAstDepth(node: SearchAstNode | null): number {
  if (node === null) return 0;
  if (node.kind === 'term' || node.kind === 'phrase') return 1;
  if (node.kind === 'not') return 1 + computeAstDepth(node.operand);
  return 1 + Math.max(computeAstDepth(node.left), computeAstDepth(node.right));
}

// ---------------------------------------------------------------------------
// 1. CAS NOMINAUX
// ---------------------------------------------------------------------------

test('searchQueryMatcher — normalisation Unicode NFD, mot simple et sensibilité aux accents', () => {
  assert.equal(normalizeSearchText('  Échéance IMPÔT — Août  '), 'echeance impot — aout');

  const compiled = compileSearchQuery('échéance');
  assert.equal(compiled.isEmpty, false);
  assert.equal(compiled.truncated, false);
  assert.equal(compiled.isSimpleFtsCompatible, true);
  assert.deepEqual(compiled.positiveTerms, ['echeance']);

  assert.equal(matchesCompiledSearch(compiled, 'Echeance trimestrielle'), true);
  assert.equal(matchesCompiledSearch(compiled, 'ÉCHÉANCE DU LOYER'), true);
  assert.equal(matchesCompiledSearch(compiled, 'Facture réglée'), false);
});

test('searchQueryMatcher — phrases exactes entre guillemets et guillemet non fermé', () => {
  const closed = compileSearchQuery('"phrase exacte"');
  assert.equal(closed.isEmpty, false);
  assert.equal(closed.isSimpleFtsCompatible, false);
  assert.equal(closed.hasSyntaxAnomaly, false);
  assert.equal(closed.syntaxWarning, '');
  assert.equal(closed.ast?.kind, 'phrase');
  assert.deepEqual(closed.positiveTerms, ['phrase exacte']);
  assert.equal(matchesCompiledSearch(closed, 'Ceci est une PHRASE EXACTE validée'), true);
  assert.equal(matchesCompiledSearch(closed, 'exacte phrase inversée'), false);
  assert.equal(matchesCompiledSearch(closed, ['phrase', 'exacte']), false);

  const escaped = compileSearchQuery('"note \\"urgente\\" \\\\ test"');
  assert.equal(escaped.isEmpty, false);
  assert.equal(escaped.hasSyntaxAnomaly, false);
  assert.equal(escaped.syntaxWarning, '');
  assert.deepEqual(escaped.positiveTerms, ['note "urgente" \\ test']);
  assert.equal(matchesCompiledSearch(escaped, 'Voir la note "urgente" \\ test ici'), true);
  assert.equal(matchesCompiledSearch(escaped, 'Voir la note urgente ici'), false);

  const unclosed = compileSearchQuery('"échéance urgente');
  assert.equal(unclosed.isEmpty, false);
  assert.equal(unclosed.hasSyntaxAnomaly, true);
  assert.ok(unclosed.syntaxWarning.length > 0);
  assert.ok(unclosed.syntaxAnomalies.includes('UNCLOSED_QUOTE'));
  assert.equal(unclosed.ast?.kind, 'phrase');
  assert.equal(matchesCompiledSearch(unclosed, 'Rappel echeance urgente lundi'), true);
  assert.equal(matchesCompiledSearch(unclosed, 'Rappel urgente echeance'), false);
});

test('searchQueryMatcher — AND implicite/explicite (ET), OR (OU), NOT (NON / -) et mots minuscules', () => {
  const implicitAnd = compileSearchQuery('facture edf');
  assert.equal(implicitAnd.isSimpleFtsCompatible, true);
  assert.equal(implicitAnd.ast?.kind, 'and');
  assert.equal(matchesCompiledSearch(implicitAnd, 'Facture électricité EDF'), true);
  assert.equal(matchesCompiledSearch(implicitAnd, 'Facture eau'), false);

  const explicitAnd = compileSearchQuery('facture ET urssaf');
  assert.equal(explicitAnd.isSimpleFtsCompatible, false);
  assert.equal(explicitAnd.ast?.kind, 'and');
  assert.equal(matchesCompiledSearch(explicitAnd, 'URSSAF facture mensuelle'), true);
  assert.equal(matchesCompiledSearch(explicitAnd, 'Facture simple'), false);

  const explicitOr = compileSearchQuery('impot OU urssaf');
  assert.equal(explicitOr.isSimpleFtsCompatible, false);
  assert.equal(explicitOr.ast?.kind, 'or');
  assert.equal(matchesCompiledSearch(explicitOr, 'Déclaration impôt'), true);
  assert.equal(matchesCompiledSearch(explicitOr, 'Cotisation URSSAF'), true);
  assert.equal(matchesCompiledSearch(explicitOr, 'Loyer bureau'), false);

  const negatedWord = compileSearchQuery('facture NON paye');
  assert.equal(negatedWord.isSimpleFtsCompatible, false);
  assert.equal(matchesCompiledSearch(negatedWord, 'Facture en attente'), true);
  assert.equal(matchesCompiledSearch(negatedWord, 'Facture payé hier'), false);

  const negatedPrefix = compileSearchQuery('devis -"en attente"');
  assert.equal(negatedPrefix.isSimpleFtsCompatible, false);
  assert.equal(matchesCompiledSearch(negatedPrefix, 'Devis accepté'), true);
  assert.equal(matchesCompiledSearch(negatedPrefix, 'Devis en attente client'), false);

  // Les mots-clés en minuscules restent des termes ordinaires
  const lowercaseWords = compileSearchQuery('pain et beurre');
  assert.equal(lowercaseWords.isSimpleFtsCompatible, true);
  assert.equal(matchesCompiledSearch(lowercaseWords, 'Liste: pain et beurre'), true);
  assert.equal(matchesCompiledSearch(lowercaseWords, 'Liste: pain beurre'), false);
});

test('searchQueryMatcher — parenthèses, priorité NOT > AND > OR et mots composés avec tiret', () => {
  const grouped = compileSearchQuery('(impot OR urssaf) -paye');
  assert.equal(grouped.isSimpleFtsCompatible, false);
  assert.equal(matchesCompiledSearch(grouped, 'Impôt annuel à régler'), true);
  assert.equal(matchesCompiledSearch(grouped, 'URSSAF trimestre 2'), true);
  assert.equal(matchesCompiledSearch(grouped, 'Impôt payé'), false);
  assert.equal(matchesCompiledSearch(grouped, 'Assurance auto'), false);

  // Priorité AND > OR : a OR (b AND c)
  const precedenceOrAnd = compileSearchQuery('loyer OR facture edf');
  assert.equal(matchesCompiledSearch(precedenceOrAnd, 'Quittance loyer'), true);
  assert.equal(matchesCompiledSearch(precedenceOrAnd, 'Facture EDF mai'), true);
  assert.equal(matchesCompiledSearch(precedenceOrAnd, 'Facture eau'), false);

  // Priorité NOT > AND : (NOT a) AND b
  const precedenceNotAnd = compileSearchQuery('NOT archive AND contrat');
  assert.equal(matchesCompiledSearch(precedenceNotAnd, 'Contrat actif'), true);
  assert.equal(matchesCompiledSearch(precedenceNotAnd, 'Contrat archivé'), false);
  assert.equal(matchesCompiledSearch(precedenceNotAnd, 'Note libre'), false);

  // Double négation simplifiée proprement
  const doubleNeg = compileSearchQuery('NOT NOT facture');
  assert.equal(doubleNeg.ast?.kind, 'term');
  assert.equal(matchesCompiledSearch(doubleNeg, 'Facture EDF'), true);
  assert.equal(matchesCompiledSearch(doubleNeg, 'Devis'), false);

  // Tiret interne préservé comme terme composé
  const hyphenated = compileSearchQuery('jean-luc');
  assert.equal(hyphenated.ast?.kind, 'term');
  assert.equal(matchesCompiledSearch(hyphenated, 'Rendez-vous Jean-Luc'), true);
});

test('searchQueryMatcher — extractFts5SafeTerms filtre opérateurs, négations et branches OR (P1.7)', () => {
  assert.deepEqual(
    extractFts5SafeTerms(compileSearchQuery('(impot OR urssaf) -paye')),
    []
  );
  assert.deepEqual(
    extractFts5SafeTerms(compileSearchQuery('facture (impot OR urssaf) -paye')),
    ['facture']
  );
  assert.deepEqual(
    extractFts5SafeTerms(compileSearchQuery('échéance "devis client" -annulé')),
    ['echeance', 'devis', 'client']
  );
  assert.deepEqual(
    extractFts5SafeTerms(compileSearchQuery('facture* col:val ^debut fin;drop "a+b"')),
    []
  );
  assert.deepEqual(
    extractFts5SafeTerms(compileSearchQuery('impot OR -paye')),
    []
  );
  assert.deepEqual(
    extractFts5SafeTerms(compileSearchQuery('-paye')),
    []
  );
  assert.deepEqual(
    extractFts5SafeTerms(compileSearchQuery('facture sql;drop')),
    ['facture']
  );
  assert.deepEqual(
    extractFts5SafeTerms(compileSearchQuery('')),
    []
  );
});

// ---------------------------------------------------------------------------
// 2. TESTS NÉGATIFS — CATÉGORIE 1 : SAISIES INVALIDES / MALFORMÉES / INJECTIONS
// ---------------------------------------------------------------------------

test('searchQueryMatcher (négatif 1) — saisies vides, déséquilibrées, orphelines et motifs SQL/regex', () => {
  const emptyInputs = ['', '   ', '""', '(((((', '))))', 'AND OR NOT', '-', '---', '()'];
  for (const raw of emptyInputs) {
    const compiled = compileSearchQuery(raw);
    assert.equal(compiled.isEmpty, true, `attendu vide pour "${raw}"`);
    assert.equal(compiled.ast, null, `ast null attendu pour "${raw}"`);
    assert.equal(compiled.isSimpleFtsCompatible, false);
    assert.deepEqual(compiled.positiveTerms, []);
    assert.deepEqual(extractFts5SafeTerms(compiled), []);
    assert.equal(matchesCompiledSearch(compiled, 'Contenu quelconque'), true);
  }

  // Parenthèses déséquilibrées mais contenant des termes valides -> avertissement non bloquant
  const unbalancedOpen = compileSearchQuery('((impot');
  assert.equal(unbalancedOpen.isEmpty, false);
  assert.equal(unbalancedOpen.hasSyntaxAnomaly, true);
  assert.ok(unbalancedOpen.syntaxWarning.length > 0);
  assert.ok(unbalancedOpen.syntaxAnomalies.includes('UNCLOSED_PAREN'));
  assert.equal(matchesCompiledSearch(unbalancedOpen, 'Impôt foncier'), true);
  assert.equal(matchesCompiledSearch(unbalancedOpen, 'Loyer'), false);

  const unbalancedClose = compileSearchQuery('facture)) devis');
  assert.equal(unbalancedClose.isEmpty, false);
  assert.equal(unbalancedClose.hasSyntaxAnomaly, true);
  assert.ok(unbalancedClose.syntaxAnomalies.includes('EXTRA_CLOSE_PAREN'));
  assert.equal(matchesCompiledSearch(unbalancedClose, 'Facture et devis'), true);
  assert.equal(matchesCompiledSearch(unbalancedClose, 'Facture seule'), false);

  const mixedOrphans = compileSearchQuery('impot AND OR urssaf OR');
  assert.equal(mixedOrphans.isEmpty, false);
  assert.equal(mixedOrphans.hasSyntaxAnomaly, true);
  assert.ok(mixedOrphans.syntaxAnomalies.includes('ORPHAN_OPERATOR'));
  assert.equal(matchesCompiledSearch(mixedOrphans, 'Impôt URSSAF'), true);
  assert.equal(matchesCompiledSearch(mixedOrphans, 'Impôt seul'), false);

  // Q12 : 'ou' / 'non' minuscules sont des mots littéraux, jamais des opérateurs
  const literalLowerOr = compileSearchQuery('sac ou valise');
  assert.equal(literalLowerOr.isSimpleFtsCompatible, true);
  assert.equal(literalLowerOr.hasSyntaxAnomaly, false);
  assert.equal(matchesCompiledSearch(literalLowerOr, 'Sac ou valise prête'), true);
  assert.equal(matchesCompiledSearch(literalLowerOr, 'Valise seule'), false);

  // Motifs regex catastrophiques et injection SQL traités littéralement (zéro RegExp / eval)
  const evilRegex = compileSearchQuery('(a+)+$');
  assert.equal(evilRegex.isSimpleFtsCompatible, false);
  assert.equal(matchesCompiledSearch(evilRegex, 'aaaaaaaaaaaaaaaaaaaa!'), false);
  assert.equal(matchesCompiledSearch(evilRegex, 'chaine (a+)+$ litterale'), true);

  const dotStar = compileSearchQuery('.*');
  assert.equal(dotStar.isSimpleFtsCompatible, false);
  assert.equal(matchesCompiledSearch(dotStar, 'texte ordinaire'), false);
  assert.equal(matchesCompiledSearch(dotStar, 'motif .* present'), true);

  const sqlInjection = compileSearchQuery("' OR 1=1 --");
  assert.equal(sqlInjection.isSimpleFtsCompatible, false);
  assert.deepEqual(extractFts5SafeTerms(sqlInjection), []);
  assert.equal(matchesCompiledSearch(sqlInjection, 'Donnée normale'), false);
  assert.equal(matchesCompiledSearch(sqlInjection, "Test ' secret"), true);
});

// ---------------------------------------------------------------------------
// 3. TESTS NÉGATIFS — CATÉGORIE 2 : ANTI-ReDoS & BORNAGE B1
// ---------------------------------------------------------------------------

test('searchQueryMatcher (négatif 2) — requête 10 000 car. et 500 parenthèses imbriquées (< 20 ms)', () => {
  const deepInput = `${'('.repeat(500)}impot${')'.repeat(500)}${' '.repeat(9000)}fin`;
  assert.equal(deepInput.length > 10_000, true);

  const startMs = performance.now();
  const compiled = compileSearchQuery(deepInput);
  const matched = matchesCompiledSearch(compiled, 'impot annuel 2026');
  const elapsedMs = performance.now() - startMs;

  assert.equal(compiled.truncated, true);
  assert.equal(compiled.normalized.length <= MAX_SEARCH_QUERY_LENGTH, true);
  assert.equal(computeAstDepth(compiled.ast) <= MAX_SEARCH_AST_DEPTH, true);
  assert.equal(elapsedMs < 20, true, `temps trop élevé : ${elapsedMs.toFixed(2)} ms`);
  assert.equal(typeof matched, 'boolean');

  // Plafond MAX_SEARCH_TOKENS atteint sur une chaîne <= 200 caractères (ex: "a a a ...")
  const manyShortTokens = Array.from({ length: 80 }, () => 'a').join(' ');
  assert.equal(manyShortTokens.length <= MAX_SEARCH_QUERY_LENGTH, true);
  const tokenCapped = compileSearchQuery(manyShortTokens);
  assert.equal(tokenCapped.truncated, true);
  assert.equal(computeAstDepth(tokenCapped.ast) <= MAX_SEARCH_TOKENS, true);

  // Chaîne d'alternances/répétitions de longueur 10 000 sans crash ni lenteur
  const adversarial = `${'(a+)+'.repeat(2000)}b`;
  const advStart = performance.now();
  const advCompiled = compileSearchQuery(adversarial);
  const advMatch = matchesCompiledSearch(advCompiled, 'a'.repeat(5000));
  const advElapsed = performance.now() - advStart;
  assert.equal(advCompiled.truncated, true);
  assert.equal(advMatch, false);
  assert.equal(advElapsed < 20, true, `temps adversarial trop élevé : ${advElapsed.toFixed(2)} ms`);
});

// ---------------------------------------------------------------------------
// 4. TESTS NÉGATIFS — CATÉGORIE 3 : ÉTANCHÉITÉ & IMMUTABILITÉ
// ---------------------------------------------------------------------------

test('searchQueryMatcher (négatif 3) — tableaux null/undefined/vides et immutabilité entre appels', () => {
  const compiled = compileSearchQuery('(impot OR urssaf) "declaration 2026" -paye');
  const snapshotBefore = JSON.stringify(compiled);

  assert.equal(Object.isFrozen(compiled), true);
  assert.equal(Object.isFrozen(compiled.positiveTerms), true);
  assert.equal(compiled.ast !== null && Object.isFrozen(compiled.ast), true);

  const safeTerms = extractFts5SafeTerms(compiled);
  assert.equal(Object.isFrozen(safeTerms), true);

  assert.equal(
    matchesCompiledSearch(compiled, [null, undefined, '', '   ', 'Impôt', 'Déclaration 2026']),
    true
  );
  assert.equal(
    matchesCompiledSearch(compiled, [null, 'URSSAF', 'Déclaration 2026', 'Déjà payé']),
    false
  );
  assert.equal(
    matchesCompiledSearch(compiled, [null, undefined, '']),
    false
  );
  assert.equal(
    matchesCompiledSearch(compiled, []),
    false
  );

  // Réutilisation répétée : aucun effet de bord ni mutation de l'objet compilé
  assert.equal(JSON.stringify(compiled), snapshotBefore);
});

test('searchQueryMatcher & searchRegexMatcher (P1.2 / 1A) — caseSensitive et regex bornée anti-ReDoS', () => {
  const cs = compileSearchQuery('EDF', { caseSensitive: true });
  assert.equal(cs.caseSensitive, true);
  assert.equal(cs.isSimpleFtsCompatible, false);
  assert.equal(matchesCompiledSearch(cs, 'Facture EDF mai'), true);
  assert.equal(matchesCompiledSearch(cs, 'Facture edf mai'), false);

  const okRegex = compileSafeRegexQuery('^FAC-2026-[0-9]{3}$', { caseSensitive: true });
  assert.equal(okRegex.ok, true);
  assert.equal(matchesSafeRegexQuery(okRegex, 'FAC-2026-042'), true);
  assert.equal(matchesSafeRegexQuery(okRegex, 'fac-2026-042'), false);

  const ciRegex = compileSafeRegexQuery('^fac-2026-[0-9]{3}$', { caseSensitive: false });
  assert.equal(ciRegex.ok, true);
  assert.equal(matchesSafeRegexQuery(ciRegex, 'FAC-2026-042'), true);

  // Rejets Fail-Closed anti-ReDoS : quantificateurs imbriqués, alternance répétée, backreferences, lookarounds, longueur
  assert.equal(validateSafeRegexPattern('(a+)+$').errorCode, 'REGEX_UNSAFE_NESTED_QUANTIFIER');
  assert.equal(validateSafeRegexPattern('(a|aa)+').errorCode, 'REGEX_UNSAFE_NESTED_QUANTIFIER');
  assert.equal(validateSafeRegexPattern('a{1,200}').errorCode, 'REGEX_UNSAFE_REPEAT_BOUND');
  assert.equal(validateSafeRegexPattern('(foo)\\1').errorCode, 'REGEX_UNSAFE_BACKREFERENCE');
  assert.equal(validateSafeRegexPattern('(?=abc)def').errorCode, 'REGEX_UNSAFE_LOOKAROUND');
  assert.equal(validateSafeRegexPattern('a'.repeat(201)).errorCode, 'REGEX_TOO_LONG');

  const rejected = compileSafeRegexQuery('(a+)+$');
  assert.equal(rejected.ok, false);
  assert.equal(matchesSafeRegexQuery(rejected, 'aaaaaaaaaaaaaaaaaaaa!'), false);
});
