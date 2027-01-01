/**
 * @file src/compute/searchQueryMatcher.ts
 * @description Moteur pur de parsing et d'évaluation de recherche textuelle booléenne
 *   en temps strictement linéaire (`AND`/`ET`, `OR`/`OU`, `NOT`/`NON`/`-`, guillemets
 *   `"phrase exacte"`, parenthèses bornées, désaccentuation Unicode `NFD` insensible
 *   à la casse). Zéro `eval()`, zéro `new Function()`, zéro `new RegExp(userInput)`,
 *   anti-ReDoS et bornage `B1` (`<= 200` car., `<= 64` tokens, profondeur `<= 10`).
 */

/** Longueur maximale autorisée pour une requête de recherche brute (`B1`). */
export const MAX_SEARCH_QUERY_LENGTH = 200;

/** Nombre maximal de tokens lexicaux extraits d'une requête (`B1`). */
export const MAX_SEARCH_TOKENS = 64;

/** Profondeur maximale d'imbrication de l'AST / des parenthèses (`B1`). */
export const MAX_SEARCH_AST_DEPTH = 10;

/** Nœud de l'arbre syntaxique abstrait (AST) booléen immuable. */
export type SearchAstNode =
  | {
      readonly kind: 'term';
      readonly value: string;
    }
  | {
      readonly kind: 'phrase';
      readonly value: string;
    }
  | {
      readonly kind: 'not';
      readonly operand: SearchAstNode;
    }
  | {
      readonly kind: 'and';
      readonly left: SearchAstNode;
      readonly right: SearchAstNode;
    }
  | {
      readonly kind: 'or';
      readonly left: SearchAstNode;
      readonly right: SearchAstNode;
    };

/** Options de compilation d'une requête booléenne. */
export interface CompileSearchQueryOptions {
  readonly caseSensitive?: boolean;
}

/** Code d'anomalie syntaxique non bloquante détectée lors de l'analyse (`Q12`). */
export type SearchSyntaxAnomalyCode =
  | 'UNCLOSED_QUOTE'
  | 'EMPTY_QUOTED_PHRASE'
  | 'UNCLOSED_PAREN'
  | 'EXTRA_CLOSE_PAREN'
  | 'EMPTY_PAREN_GROUP'
  | 'ORPHAN_OPERATOR'
  | 'MAX_DEPTH_EXCEEDED';

/** Résultat compilé et figé d'une requête booléenne prête à être évaluée. */
export interface CompiledSearchQuery {
  readonly raw: string;
  readonly normalized: string;
  readonly ast: SearchAstNode | null;
  readonly isEmpty: boolean;
  readonly isSimpleFtsCompatible: boolean;
  readonly positiveTerms: readonly string[];
  readonly truncated: boolean;
  readonly caseSensitive: boolean;
  readonly hasSyntaxAnomaly: boolean;
  readonly syntaxAnomalies: readonly SearchSyntaxAnomalyCode[];
  readonly syntaxWarning: string;
}

type SearchTokenKind = 'LPAREN' | 'RPAREN' | 'AND' | 'OR' | 'NOT' | 'PHRASE' | 'TERM';

interface SearchToken {
  readonly kind: SearchTokenKind;
  readonly value: string;
}

interface AnomalyCollector {
  readonly codes: SearchSyntaxAnomalyCode[];
  readonly messages: string[];
  add: (code: SearchSyntaxAnomalyCode, message: string) => void;
}

interface TokenizeResult {
  readonly tokens: readonly SearchToken[];
  readonly truncated: boolean;
}

interface ParserState {
  readonly tokens: readonly SearchToken[];
  readonly anomalies: AnomalyCollector;
  pos: number;
}

const COMBINING_MARKS_REGEX = /[\u0300-\u036f]/g;
const WHITESPACE_CHAR_REGEX = /\s/;
const WHITESPACE_SPLIT_REGEX = /\s+/;
const FTS5_SAFE_WORD_REGEX = /^[a-z0-9]+$/;

/**
 * Normalise un texte pour la recherche : décomposition Unicode `NFD`,
 * suppression des diacritiques, passage en minuscules (sauf si `preserveCase === true`)
 * et élagage des espaces.
 */
export function normalizeSearchText(raw: string, preserveCase = false): string {
  if (typeof raw !== 'string') return '';
  const stripped = raw.normalize('NFD').replace(COMBINING_MARKS_REGEX, '').trim();
  return preserveCase ? stripped : stripped.toLowerCase();
}

function isFts5SafeWord(value: string): boolean {
  return value.length > 0 && FTS5_SAFE_WORD_REGEX.test(value);
}

function isBoundaryChar(ch: string): boolean {
  return ch === '(' || ch === ')' || ch === '"' || WHITESPACE_CHAR_REGEX.test(ch);
}

function createAnomalyCollector(): AnomalyCollector {
  const codes: SearchSyntaxAnomalyCode[] = [];
  const messages: string[] = [];
  return {
    codes,
    messages,
    add(code, message) {
      if (!codes.includes(code)) {
        codes.push(code);
      }
      if (!messages.includes(message)) {
        messages.push(message);
      }
    },
  };
}

function tokenizeSearchQuery(
  boundedRaw: string,
  initialTruncated: boolean,
  caseSensitive: boolean,
  anomalies: AnomalyCollector
): TokenizeResult {
  const tokens: SearchToken[] = [];
  const len = boundedRaw.length;
  let i = 0;
  let truncated = initialTruncated;

  while (i < len) {
    if (tokens.length >= MAX_SEARCH_TOKENS) {
      truncated = true;
      break;
    }

    const ch = boundedRaw[i];
    if (WHITESPACE_CHAR_REGEX.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ kind: 'LPAREN', value: '(' });
      i += 1;
      continue;
    }

    if (ch === ')') {
      tokens.push({ kind: 'RPAREN', value: ')' });
      i += 1;
      continue;
    }

    if (ch === '"') {
      i += 1;
      let buf = '';
      let closed = false;
      while (i < len) {
        if (
          boundedRaw[i] === '\\' &&
          i + 1 < len &&
          (boundedRaw[i + 1] === '"' || boundedRaw[i + 1] === '\\')
        ) {
          buf += boundedRaw[i + 1];
          i += 2;
          continue;
        }
        if (boundedRaw[i] === '"') {
          closed = true;
          i += 1;
          break;
        }
        buf += boundedRaw[i];
        i += 1;
      }
      if (!closed) {
        anomalies.add('UNCLOSED_QUOTE', 'Guillemet fermant manquant.');
      }
      const normalizedPhrase = normalizeSearchText(buf, caseSensitive);
      if (normalizedPhrase.length > 0) {
        tokens.push({ kind: 'PHRASE', value: normalizedPhrase });
      } else {
        anomalies.add('EMPTY_QUOTED_PHRASE', 'Expression entre guillemets vide ignorée.');
      }
      continue;
    }

    if (ch === '-') {
      const nextCh = boundedRaw[i + 1];
      if (nextCh === undefined || WHITESPACE_CHAR_REGEX.test(nextCh) || nextCh === ')' || nextCh === '-') {
        i += 1;
        continue;
      }
      tokens.push({ kind: 'NOT', value: '-' });
      i += 1;
      continue;
    }

    const start = i;
    while (i < len && !isBoundaryChar(boundedRaw[i])) {
      i += 1;
    }
    const rawWord = boundedRaw.slice(start, i);

    if (rawWord === 'AND' || rawWord === 'ET') {
      tokens.push({ kind: 'AND', value: rawWord });
    } else if (rawWord === 'OR' || rawWord === 'OU') {
      tokens.push({ kind: 'OR', value: rawWord });
    } else if (rawWord === 'NOT' || rawWord === 'NON') {
      tokens.push({ kind: 'NOT', value: rawWord });
    } else {
      const normalizedTerm = normalizeSearchText(rawWord, caseSensitive);
      if (normalizedTerm.length > 0) {
        tokens.push({ kind: 'TERM', value: normalizedTerm });
      }
    }
  }

  return { tokens, truncated };
}

function freezeAstNode(node: SearchAstNode): SearchAstNode {
  return Object.freeze(node);
}

function canStartUnary(token: SearchToken | undefined): boolean {
  if (!token) return false;
  return (
    token.kind === 'TERM' ||
    token.kind === 'PHRASE' ||
    token.kind === 'NOT' ||
    token.kind === 'LPAREN'
  );
}

function parsePrimary(state: ParserState, depth: number): SearchAstNode | null {
  while (state.pos < state.tokens.length) {
    const token = state.tokens[state.pos];
    if (token.kind === 'TERM') {
      state.pos += 1;
      return freezeAstNode({ kind: 'term', value: token.value });
    }
    if (token.kind === 'PHRASE') {
      state.pos += 1;
      return freezeAstNode({ kind: 'phrase', value: token.value });
    }
    if (token.kind === 'LPAREN') {
      state.pos += 1;
      if (depth >= MAX_SEARCH_AST_DEPTH) {
        state.anomalies.add('MAX_DEPTH_EXCEEDED', 'Imbrication de parenthèses trop profonde.');
        continue;
      }
      const inner = parseOr(state, depth + 1);
      if (state.tokens[state.pos]?.kind === 'RPAREN') {
        state.pos += 1;
      } else {
        state.anomalies.add('UNCLOSED_PAREN', 'Parenthèse ouvrante non fermée.');
      }
      if (inner !== null) {
        return inner;
      }
      state.anomalies.add('EMPTY_PAREN_GROUP', 'Groupe de parenthèses vide ignoré.');
      continue;
    }
    return null;
  }
  return null;
}

function parseUnary(state: ParserState, depth: number): SearchAstNode | null {
  let negationCount = 0;
  let steps = 0;
  while (state.pos < state.tokens.length && state.tokens[state.pos].kind === 'NOT' && steps < MAX_SEARCH_TOKENS) {
    state.pos += 1;
    negationCount += 1;
    steps += 1;
  }

  const operand = parsePrimary(state, depth);
  if (operand === null) {
    if (negationCount > 0) {
      state.anomalies.add('ORPHAN_OPERATOR', 'Opérateur logique orphelin ignoré.');
    }
    return null;
  }

  if (negationCount % 2 === 1) {
    return freezeAstNode({ kind: 'not', operand });
  }
  return operand;
}

function skipOrphanBinaryOps(state: ParserState): void {
  let steps = 0;
  while (state.pos < state.tokens.length && steps < MAX_SEARCH_TOKENS) {
    const kind = state.tokens[state.pos].kind;
    if (kind !== 'AND' && kind !== 'OR') {
      break;
    }
    state.anomalies.add('ORPHAN_OPERATOR', 'Opérateur logique orphelin ignoré.');
    state.pos += 1;
    steps += 1;
  }
}

function parseAnd(state: ParserState, depth: number): SearchAstNode | null {
  let left = parseUnary(state, depth);
  let steps = 0;

  while (state.pos < state.tokens.length && steps < MAX_SEARCH_TOKENS) {
    steps += 1;
    const token = state.tokens[state.pos];
    if (token.kind === 'AND') {
      if (left === null) {
        state.anomalies.add('ORPHAN_OPERATOR', 'Opérateur logique orphelin ignoré.');
      }
      state.pos += 1;
      skipOrphanBinaryOps(state);
      const right = parseUnary(state, depth);
      if (right !== null) {
        left = left === null ? right : freezeAstNode({ kind: 'and', left, right });
      } else {
        state.anomalies.add('ORPHAN_OPERATOR', 'Opérateur logique orphelin ignoré.');
      }
      continue;
    }
    if (canStartUnary(token)) {
      const right = parseUnary(state, depth);
      if (right !== null) {
        left = left === null ? right : freezeAstNode({ kind: 'and', left, right });
      }
      continue;
    }
    break;
  }

  return left;
}

function parseOr(state: ParserState, depth: number): SearchAstNode | null {
  let left = parseAnd(state, depth);
  let steps = 0;

  while (state.pos < state.tokens.length && steps < MAX_SEARCH_TOKENS) {
    steps += 1;
    const token = state.tokens[state.pos];
    if (token.kind !== 'OR') {
      break;
    }
    if (left === null) {
      state.anomalies.add('ORPHAN_OPERATOR', 'Opérateur logique orphelin ignoré.');
    }
    state.pos += 1;
    skipOrphanBinaryOps(state);
    const right = parseAnd(state, depth);
    if (right !== null) {
      left = left === null ? right : freezeAstNode({ kind: 'or', left, right });
    } else {
      state.anomalies.add('ORPHAN_OPERATOR', 'Opérateur logique orphelin ignoré.');
    }
  }

  return left;
}

function parseTokenStream(
  tokens: readonly SearchToken[],
  anomalies: AnomalyCollector
): SearchAstNode | null {
  const state: ParserState = { tokens, anomalies, pos: 0 };
  let root: SearchAstNode | null = null;
  let steps = 0;

  while (state.pos < state.tokens.length && steps < MAX_SEARCH_TOKENS) {
    steps += 1;
    if (state.tokens[state.pos]?.kind === 'RPAREN') {
      state.anomalies.add('EXTRA_CLOSE_PAREN', 'Parenthèse fermante surnuméraire ignorée.');
      state.pos += 1;
      continue;
    }
    const prevPos = state.pos;
    const nextNode = parseOr(state, 0);
    if (nextNode !== null) {
      root = root === null ? nextNode : freezeAstNode({ kind: 'and', left: root, right: nextNode });
    }
    if (state.pos === prevPos) {
      state.pos += 1;
    }
  }

  return root;
}

function collectPositiveTerms(node: SearchAstNode | null, negated: boolean, out: Set<string>): void {
  if (node === null) return;
  if (node.kind === 'term' || node.kind === 'phrase') {
    if (!negated) {
      out.add(node.value);
    }
    return;
  }
  if (node.kind === 'not') {
    collectPositiveTerms(node.operand, !negated, out);
    return;
  }
  collectPositiveTerms(node.left, negated, out);
  collectPositiveTerms(node.right, negated, out);
}

function collectRequiredFts5SafeTerms(node: SearchAstNode | null): string[] {
  if (node === null) return [];
  if (node.kind === 'term') {
    const lower = node.value.toLowerCase();
    return isFts5SafeWord(lower) ? [lower] : [];
  }
  if (node.kind === 'phrase') {
    return node.value.toLowerCase().split(WHITESPACE_SPLIT_REGEX).filter(isFts5SafeWord);
  }
  if (node.kind === 'not' || node.kind === 'or') {
    return [];
  }
  return [
    ...collectRequiredFts5SafeTerms(node.left),
    ...collectRequiredFts5SafeTerms(node.right),
  ];
}

function evaluateAstNode(node: SearchAstNode, normalizedHaystack: string): boolean {
  if (node.kind === 'term' || node.kind === 'phrase') {
    return normalizedHaystack.includes(node.value);
  }
  if (node.kind === 'not') {
    return !evaluateAstNode(node.operand, normalizedHaystack);
  }
  if (node.kind === 'and') {
    return evaluateAstNode(node.left, normalizedHaystack) && evaluateAstNode(node.right, normalizedHaystack);
  }
  return evaluateAstNode(node.left, normalizedHaystack) || evaluateAstNode(node.right, normalizedHaystack);
}

/**
 * Compile une requête brute en AST booléen immuable borné (`B1`).
 * Ne lève jamais d'exception : toute parenthèse déséquilibrée ou opérateur orphelin
 * est replié de manière déterministe et sûre.
 */
export function compileSearchQuery(
  rawQuery: string,
  options: CompileSearchQueryOptions = {}
): CompiledSearchQuery {
  const caseSensitive = options.caseSensitive === true;
  const safeRaw = typeof rawQuery === 'string' ? rawQuery : '';
  const rawTruncated = safeRaw.length > MAX_SEARCH_QUERY_LENGTH;
  const boundedRaw = rawTruncated ? safeRaw.slice(0, MAX_SEARCH_QUERY_LENGTH) : safeRaw;
  const normalized = normalizeSearchText(boundedRaw, caseSensitive);
  const anomalies = createAnomalyCollector();
  const { tokens, truncated } = tokenizeSearchQuery(boundedRaw, rawTruncated, caseSensitive, anomalies);
  const ast = parseTokenStream(tokens, anomalies);
  const isEmpty = ast === null;
  const positiveSet = new Set<string>();
  collectPositiveTerms(ast, false, positiveSet);

  const isSimpleFtsCompatible =
    !caseSensitive &&
    !isEmpty &&
    tokens.length > 0 &&
    tokens.every((token) => token.kind === 'TERM' && isFts5SafeWord(token.value));

  return Object.freeze({
    raw: safeRaw,
    normalized,
    ast,
    isEmpty,
    isSimpleFtsCompatible,
    positiveTerms: Object.freeze(Array.from(positiveSet)),
    truncated,
    caseSensitive,
    hasSyntaxAnomaly: anomalies.codes.length > 0,
    syntaxAnomalies: Object.freeze(anomalies.codes.slice()),
    syntaxWarning: anomalies.messages.join(' '),
  });
}

/**
 * Évalue une requête compilée contre une chaîne ou un tableau de champs textuels.
 * Utilise exclusivement `String.prototype.includes()` sur texte normalisé `NFD`
 * (zéro `new RegExp()`, complexité strictement linéaire).
 */
export function matchesCompiledSearch(
  compiled: CompiledSearchQuery,
  haystack: string | readonly (string | null | undefined)[]
): boolean {
  if (!compiled || compiled.isEmpty || compiled.ast === null) {
    return true;
  }

  const preserveCase = compiled.caseSensitive === true;
  let normalizedHaystack = '';
  if (typeof haystack === 'string') {
    normalizedHaystack = normalizeSearchText(haystack, preserveCase);
  } else if (Array.isArray(haystack)) {
    const parts: string[] = [];
    for (let i = 0; i < haystack.length; i += 1) {
      const item = haystack[i];
      if (typeof item === 'string' && item.length > 0) {
        const norm = normalizeSearchText(item, preserveCase);
        if (norm.length > 0) {
          parts.push(norm);
        }
      }
    }
    normalizedHaystack = parts.join('\n');
  }

  return evaluateAstNode(compiled.ast, normalizedHaystack);
}

/**
 * Extrait les termes positifs alphanumériques sûrs (sans opérateurs SQL/FTS5 spéciaux)
 * utilisables en pré-filtre SQLite `FTS5` sans faux négatif avant raffinage AST.
 */
export function extractFts5SafeTerms(compiled: CompiledSearchQuery): readonly string[] {
  if (!compiled || compiled.isEmpty || compiled.ast === null) {
    return Object.freeze([]);
  }
  const unique = new Set<string>();
  const terms = collectRequiredFts5SafeTerms(compiled.ast);
  for (let i = 0; i < terms.length; i += 1) {
    unique.add(terms[i]);
  }
  return Object.freeze(Array.from(unique));
}

export {
  compileSafeRegexQuery,
  matchesSafeRegexQuery,
  validateSafeRegexPattern,
  type CompiledSafeRegexQuery,
  type SafeRegexValidationResult,
} from './searchRegexMatcher.ts';

