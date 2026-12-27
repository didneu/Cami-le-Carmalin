/**
 * @file src/__tests__/architectureCanonicalGuard.ts
 * @description Garde-fou mécanique compagnon de `architectureGuard.test.ts` (G1, G5, G9) :
 *   1. Cohérence croisée des identifiants canoniques `briqueId` (`entitlementGate.ts` ⇄
 *      `moduleKeyUtils.ts` ⇄ `src/templates/*.json`) — interdit toute dérive FR/EN (`'tags'` vs `'etiquettes'`).
 *   2. Intégrité des contrats RPC Worker (`workers.ts`, `computeWorkers.ts`, `workerQueries.ts`) :
 *      unicité des `kind`, parité Requête ⇄ Réponse de succès et zéro redéfinition inline divergente
 *      d'une interface déjà exportée dans `workerQueries.ts`.
 *   3. Rapport préventif non-bloquant de volumétrie (`> 22 Ko`) avant saturation du plafond dur `26 Ko`.
 */

import assert from 'node:assert/strict';
import {
  ALWAYS_ACTIVE_BRIQUE_IDS,
  MULTI_INSTANCE_BRIQUE_IDS,
  RESERVED_NATIVE_FACET_KEYS,
  parseBriqueModuleKey,
} from '../compute/moduleKeyUtils.ts';

/** Seuil préventif d'octets (~85 % du plafond dur 26 Ko) avant scission obligatoire (`REGLES_CONCEPTION_DEV.md §2`). */
export const PREVENTIVE_MODULE_MAX_BYTES = 22 * 1024;

const OPTIONAL_OFFICIAL_BRIQUE_IDS: readonly string[] = [
  'rappels',
  'ressources',
  'computed-fields',
  'ai-pilot',
];

const FORBIDDEN_BRIQUE_ALIASES: Readonly<Record<string, string>> = {
  tags: 'etiquettes',
  priorities: 'priorites',
  statuses: 'statuts',
  reminders: 'rappels',
  durations: 'durees',
  actors: 'acteurs',
  resources: 'ressources',
};

const STATIC_DATA_EXEMPT_FILES: ReadonlySet<string> = new Set([
  'src/theme/icons.ts',
  'src/theme/clay3dSymbols.ts',
]);

/** Ensemble canonique des `briqueId` reconnus par le socle v2. */
export const CANONICAL_KNOWN_BRIQUE_IDS: ReadonlySet<string> = new Set([
  ...ALWAYS_ACTIVE_BRIQUE_IDS,
  ...Array.from(RESERVED_NATIVE_FACET_KEYS).filter((k) => k !== 'core'),
  ...MULTI_INSTANCE_BRIQUE_IDS,
  ...OPTIONAL_OFFICIAL_BRIQUE_IDS,
]);

/** Résultat structuré d'alerte préventive de volumétrie. */
export interface PreventiveSizeWarning {
  readonly relPath: string;
  readonly lines: number;
  readonly bytes: number;
}

/** Entrée de module runtime à évaluer contre les seuils préventifs. */
export interface RuntimeModuleSizeEntry {
  readonly relPath: string;
  readonly content: string;
}

/** Entrée minimale de manifeste template pour le contrôle des identifiants `briqueId`. */
export interface TemplateModuleEntry {
  readonly relPath: string;
  readonly defaultEnabledModules: readonly string[];
}

function stripTsComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function checkSingleBriqueId(sourceLabel: string, rawKey: string, violations: string[]): void {
  if (rawKey === '*') return;
  const parsed = parseBriqueModuleKey(rawKey);
  if (!parsed.isValid) {
    violations.push(`${sourceLabel} : clé de brique invalide "${rawKey}"`);
    return;
  }
  const canonicalAlias = FORBIDDEN_BRIQUE_ALIASES[parsed.briqueId];
  if (canonicalAlias) {
    violations.push(
      `${sourceLabel} : alias interdit "${parsed.briqueId}" (utiliser l'identifiant canonique "${canonicalAlias}")`
    );
    return;
  }
  if (!CANONICAL_KNOWN_BRIQUE_IDS.has(parsed.briqueId)) {
    violations.push(
      `${sourceLabel} : identifiant de brique non référencé dans le socle canonique "${parsed.briqueId}"`
    );
  }
}

/**
 * Vérifie que toutes les capacités `'brique:<id>'` de `entitlementGate.ts` et tous les modules
 * déclarés dans `src/templates/*.json` utilisent exclusivement des `briqueId` canoniques connus.
 */
export function validateCanonicalBriqueIds(
  entitlementGateSource: string,
  templates: readonly TemplateModuleEntry[] = []
): string[] {
  const violations: string[] = [];
  const cleaned = stripTsComments(entitlementGateSource);
  const capRegex = /['"]brique:([^'"]+)['"]/g;

  for (const match of cleaned.matchAll(capRegex)) {
    const rawKey = match[1] ?? '';
    if (rawKey.includes('${')) continue;
    checkSingleBriqueId('src/kernel/entitlementGate.ts', rawKey, violations);
  }

  for (const tpl of templates) {
    for (const moduleKey of tpl.defaultEnabledModules) {
      checkSingleBriqueId(tpl.relPath, moduleKey, violations);
    }
  }

  return violations;
}

function extractExportedInterfaceKinds(source: string): Map<string, string> {
  const result = new Map<string, string>();
  const cleaned = stripTsComments(source);
  const ifaceRegex = /export\s+interface\s+([A-Za-z0-9_]+)\s*\{([^}]*)\}/g;
  for (const match of cleaned.matchAll(ifaceRegex)) {
    const name = match[1] ?? '';
    const body = match[2] ?? '';
    const kindMatch = /\bkind\s*:\s*['"]([a-z0-9_]+)['"]/.exec(body);
    if (kindMatch && kindMatch[1]) {
      result.set(name, kindMatch[1]);
    }
  }
  return result;
}

function extractExportedUnionBody(source: string, typeName: string): string | null {
  const cleaned = stripTsComments(source);
  const startRegex = new RegExp(`\\bexport\\s+type\\s+${typeName}\\s*=`);
  const match = startRegex.exec(cleaned);
  if (!match) return null;
  const startIdx = match.index + match[0].length;
  let braceDepth = 0;
  for (let i = startIdx; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch === '{') {
      braceDepth += 1;
    } else if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
    } else if (ch === ';' && braceDepth === 0) {
      return cleaned.slice(startIdx, i);
    }
  }
  return null;
}

function collectUnionKinds(
  unionBody: string,
  knownInterfaceKinds: ReadonlyMap<string, string>,
  extendedUnions: ReadonlyMap<string, readonly string[]>
): { readonly allKinds: string[]; readonly inlineKinds: string[] } {
  const allKinds: string[] = [];
  const inlineKinds: string[] = [];

  for (const match of unionBody.matchAll(/\bkind\s*:\s*['"]([a-z0-9_]+)['"]/g)) {
    const kind = match[1];
    if (kind) {
      allKinds.push(kind);
      inlineKinds.push(kind);
    }
  }

  const refRegex = /\|\s*([A-Z][A-Za-z0-9_]+)\b/g;
  for (const match of unionBody.matchAll(refRegex)) {
    const refName = match[1] ?? '';
    const directKind = knownInterfaceKinds.get(refName);
    if (directKind) {
      allKinds.push(directKind);
      continue;
    }
    const nestedKinds = extendedUnions.get(refName);
    if (nestedKinds) {
      allKinds.push(...nestedKinds);
    }
  }

  return { allKinds, inlineKinds };
}

function collectDuplicates(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const item of items) {
    if (seen.has(item)) dups.add(item);
    seen.add(item);
  }
  return Array.from(dups).sort();
}

function resolveExtendedUnionKinds(
  workerQueriesSource: string,
  unionName: string,
  ifaceKinds: ReadonlyMap<string, string>
): string[] {
  const body = extractExportedUnionBody(workerQueriesSource, unionName);
  if (!body) return [];
  const kinds: string[] = [];
  for (const match of body.matchAll(/\b([A-Z][A-Za-z0-9_]+)\b/g)) {
    const refName = match[1] ?? '';
    const k = ifaceKinds.get(refName);
    if (k) kinds.push(k);
  }
  return kinds;
}

/**
 * Vérifie l'intégrité des contrats RPC `DataWorker` et `ComputeWorker` :
 * - aucun `kind` dupliqué dans les unions Request / SuccessResponse ;
 * - parité stricte entre les `kind` de requête et de réponse de succès ;
 * - aucune redéfinition inline dans `workers.ts` / `computeWorkers.ts` d'un `kind`
 *   déjà exporté par une interface nommée dans `workerQueries.ts`.
 */
export function validateWorkerRpcContracts(
  workersSource: string,
  computeWorkersSource: string,
  workerQueriesSource: string
): string[] {
  const violations: string[] = [];
  const queryInterfaces = extractExportedInterfaceKinds(workerQueriesSource);
  const queryRequestKinds = new Set<string>();
  const queryResponseKinds = new Set<string>();

  for (const [name, kind] of queryInterfaces.entries()) {
    if (name.endsWith('Request')) queryRequestKinds.add(kind);
    if (name.endsWith('Response')) queryResponseKinds.add(kind);
  }

  const extendedUnions = new Map<string, readonly string[]>([
    [
      'DataWorkerExtendedRequest',
      resolveExtendedUnionKinds(workerQueriesSource, 'DataWorkerExtendedRequest', queryInterfaces),
    ],
    [
      'DataWorkerExtendedSuccessResponse',
      resolveExtendedUnionKinds(
        workerQueriesSource,
        'DataWorkerExtendedSuccessResponse',
        queryInterfaces
      ),
    ],
  ]);

  const pairs: readonly {
    readonly fileLabel: string;
    readonly source: string;
    readonly reqType: string;
    readonly resType: string;
  }[] = [
    {
      fileLabel: 'src/contracts/workers.ts',
      source: workersSource,
      reqType: 'DataWorkerRequest',
      resType: 'DataWorkerSuccessResponse',
    },
    {
      fileLabel: 'src/contracts/computeWorkers.ts',
      source: computeWorkersSource,
      reqType: 'ComputeWorkerRequest',
      resType: 'ComputeWorkerSuccessResponse',
    },
  ];

  for (const pair of pairs) {
    const reqBody = extractExportedUnionBody(pair.source, pair.reqType);
    const resBody = extractExportedUnionBody(pair.source, pair.resType);
    if (!reqBody) {
      violations.push(`${pair.fileLabel} : union "${pair.reqType}" introuvable`);
      continue;
    }
    if (!resBody) {
      violations.push(`${pair.fileLabel} : union "${pair.resType}" introuvable`);
      continue;
    }

    const reqInfo = collectUnionKinds(reqBody, queryInterfaces, extendedUnions);
    const resInfo = collectUnionKinds(resBody, queryInterfaces, extendedUnions);

    for (const dup of collectDuplicates(reqInfo.allKinds)) {
      violations.push(`${pair.fileLabel} (${pair.reqType}) : kind RPC dupliqué "${dup}"`);
    }
    for (const dup of collectDuplicates(resInfo.allKinds)) {
      violations.push(`${pair.fileLabel} (${pair.resType}) : kind RPC dupliqué "${dup}"`);
    }

    for (const inlineKind of reqInfo.inlineKinds) {
      if (queryRequestKinds.has(inlineKind)) {
        violations.push(
          `${pair.fileLabel} (${pair.reqType}) : kind "${inlineKind}" redéfini inline alors qu'une interface est déjà exportée dans workerQueries.ts`
        );
      }
    }
    for (const inlineKind of resInfo.inlineKinds) {
      if (queryResponseKinds.has(inlineKind)) {
        violations.push(
          `${pair.fileLabel} (${pair.resType}) : kind "${inlineKind}" redéfini inline alors qu'une interface est déjà exportée dans workerQueries.ts`
        );
      }
    }

    const reqSet = new Set(reqInfo.allKinds);
    const resSet = new Set(resInfo.allKinds);
    for (const k of reqSet) {
      if (!resSet.has(k)) {
        violations.push(
          `${pair.fileLabel} : requête RPC "${k}" présente dans ${pair.reqType} sans réponse dans ${pair.resType}`
        );
      }
    }
    for (const k of resSet) {
      if (!reqSet.has(k)) {
        violations.push(
          `${pair.fileLabel} : réponse RPC "${k}" présente dans ${pair.resType} sans requête dans ${pair.reqType}`
        );
      }
    }
  }

  return violations;
}

/**
 * Recense les modules runtime TypeScript de `src/` dépassant le seuil préventif en Ko
 * (`> 22 Ko`) afin de déclencher une scission avant saturation du plafond dur `26 Ko`.
 */
export function collectPreventiveSizeWarnings(
  modules: readonly RuntimeModuleSizeEntry[]
): PreventiveSizeWarning[] {
  const warnings: PreventiveSizeWarning[] = [];
  for (const mod of modules) {
    if (STATIC_DATA_EXEMPT_FILES.has(mod.relPath)) continue;
    const lines = mod.content.split(/\r?\n/).length;
    const bytes = Buffer.byteLength(mod.content, 'utf8');
    if (bytes > PREVENTIVE_MODULE_MAX_BYTES) {
      warnings.push({ relPath: mod.relPath, lines, bytes });
    }
  }
  return warnings.sort((a, b) => b.bytes - a.bytes || b.lines - a.lines);
}

/**
 * Strippe les commentaires JS/TS tout en conservant le nombre de lignes pour des diagnostics précis.
 */
function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');
}

/**
 * Détecte tout `confirmedDoubleCheck: true` codé en dur sans confirmation `ConfirmDialog({ doubleConfirm: true })`
 * avérée dans le même bloc (ou callback validé de modale `onDeleteCarnet` / `onConfirm*` dans `src/renderer/`).
 */
export function detectUnsafeConfirmedDoubleCheck(relPath: string, content: string): string[] {
  const violations: string[] = [];
  const cleaned = stripCommentsPreserveLines(content);
  const lines = cleaned.split(/\r?\n/);
  const isRendererBridge = relPath.startsWith('src/renderer/');

  for (let i = 0; i < lines.length; i += 1) {
    if (!/\bconfirmedDoubleCheck\s*:\s*true\b/.test(lines[i])) continue;
    const windowStart = Math.max(0, i - 35);
    const prevBlock = lines.slice(windowStart, i + 1).join('\n');
    const hasInlineDoubleConfirm =
      /\bopenConfirmDialog\s*\(/.test(prevBlock) && /\bdoubleConfirm\s*:\s*true\b/.test(prevBlock);
    const hasValidatedRendererCallback =
      isRendererBridge &&
      /\b(?:onDeleteCarnet|onConfirm[A-Z]\w*)\s*:\s*(?:async\s*)?\(/.test(
        lines.slice(Math.max(0, i - 10), i + 1).join('\n')
      );

    if (!hasInlineDoubleConfirm && !hasValidatedRendererCallback) {
      violations.push(
        `${relPath}:${i + 1} : confirmedDoubleCheck: true interdit sans openConfirmDialog({ doubleConfirm: true }) avéré (A3)`
      );
    }
  }
  return violations;
}

/**
 * Détecte les classes CSS héritées v1 mortes (`btn-action`, `btn-action-primary`, etc.) dans `src/`.
 */
export function detectLegacyDeadButtonClasses(relPath: string, content: string): string[] {
  const violations: string[] = [];
  const cleaned = stripCommentsPreserveLines(content);
  const lines = cleaned.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(/['"`][^'"`]*\b(btn-action(?:-[a-z0-9-]+)?)\b[^'"`]*['"`]/i);
    if (m) {
      violations.push(
        `${relPath}:${i + 1} : classe héritée v1 morte "${m[1]}" interdite (utiliser src/ui-kit/button.ts et .cami-btn*)`
      );
    }
  }
  return violations;
}

/**
 * Détecte toute troncature UTC `toISOString().slice(0, 10)` (ou `substring`/`split('T')[0]`)
 * dans `src/briques/` ou `src/views/` (la date civile locale YYYY-MM-DD est obligatoire).
 */
export function detectUtcDateSliceInUiOrBriques(relPath: string, content: string): string[] {
  if (!relPath.startsWith('src/briques/') && !relPath.startsWith('src/views/')) return [];
  const violations: string[] = [];
  const cleaned = stripCommentsPreserveLines(content);
  const lines = cleaned.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    if (
      /\.toISOString\s*\(\s*\)\s*\.\s*(?:slice|substring)\s*\(\s*0\s*,\s*10\s*\)/.test(lines[i]) ||
      /\.toISOString\s*\(\s*\)\s*\.\s*split\s*\(\s*['"`]T['"`]\s*\)\s*\[\s*0\s*\]/.test(lines[i])
    ) {
      violations.push(
        `${relPath}:${i + 1} : troncature UTC toISOString() interdite dans briques/vues (utiliser une date civile locale YYYY-MM-DD)`
      );
    }
  }
  return violations;
}

/**
 * Détecte toute interpolation dynamique de nom de table SQL (`FROM ${...}`, `UPDATE ${...}`,
 * `DELETE FROM ${...}`, `INSERT ... INTO ${...}`, `REPLACE INTO ${...}`) dans `src/data-engine/`
 * afin d'imposer des requêtes statiques sélectionnées par liste blanche stricte (`P0.1`).
 */
export function detectSqlTableInterpolationInDataEngine(relPath: string, content: string): string[] {
  if (!relPath.startsWith('src/data-engine/')) return [];
  const violations: string[] = [];
  const cleaned = stripCommentsPreserveLines(content);
  const lines = cleaned.split(/\r?\n/);
  const sqlTableInterpRe =
    /\b(?:FROM|UPDATE|DELETE\s+FROM|INSERT\s+(?:OR\s+\w+\s+)?INTO|REPLACE\s+INTO)\s+\$\{[^}]+\}/i;

  for (let i = 0; i < lines.length; i += 1) {
    if (sqlTableInterpRe.test(lines[i])) {
      violations.push(
        `${relPath}:${i + 1} : interpolation SQL de nom de table interdite dans src/data-engine/ (utiliser une table de requêtes statiques par liste blanche)`
      );
    }
  }
  return violations;
}

/** Auto-tests synthétiques prouvant le déclenchement effectif des détecteurs canoniques. */
export function runCanonicalGuardSelfTests(): void {
  // 1. Détection alias interdit & brique inconnue (G5)
  const badCaps = validateCanonicalBriqueIds(
    "const CAPS = ['brique:priorites', 'brique:tags', 'brique:inconnue_xyz', 'brique:*'];",
    [{ relPath: 'src/templates/fake.json', defaultEnabledModules: ['categories', 'reminders'] }]
  );
  assert.equal(badCaps.length, 3, 'Doit bloquer tags, inconnue_xyz et reminders');
  assert.deepEqual(
    validateCanonicalBriqueIds("const CAPS = ['brique:etiquettes', 'brique:priorites', 'brique:*'];", [
      { relPath: 'src/templates/ok.json', defaultEnabledModules: ['priorites', 'etats_personnalises:01950000'] },
    ]),
    []
  );

  // 2. Détection dérive / doublon / orphelin RPC (G1)
  const sampleQueries = [
    'export interface SampleLookupRequest { readonly requestId: string; readonly kind: \'lookup_item\'; }',
    'export interface SampleLookupResponse { readonly requestId: string; readonly kind: \'lookup_item\'; readonly ok: true; }',
    'export type DataWorkerExtendedRequest = SampleLookupRequest;',
    'export type DataWorkerExtendedSuccessResponse = SampleLookupResponse;',
  ].join('\n');
  const badWorkers = [
    "export type DataWorkerRequest = | { readonly kind: 'init'; } | { readonly kind: 'lookup_item'; } | { readonly kind: 'orphan_cmd'; } | DataWorkerExtendedRequest;",
    "export type DataWorkerSuccessResponse = | { readonly kind: 'init'; readonly ok: true; } | DataWorkerExtendedSuccessResponse;",
  ].join('\n');
  const cleanCompute = [
    "export type ComputeWorkerRequest = | { readonly kind: 'zip_create'; };",
    "export type ComputeWorkerSuccessResponse = | { readonly kind: 'zip_create'; readonly ok: true; };",
  ].join('\n');
  const rpcIssues = validateWorkerRpcContracts(badWorkers, cleanCompute, sampleQueries);
  assert.ok(rpcIssues.some((m) => m.includes('dupliqué "lookup_item"')), 'Doit bloquer kind dupliqué');
  assert.ok(rpcIssues.some((m) => m.includes('redéfini inline')), 'Doit bloquer redéfinition inline');
  assert.ok(rpcIssues.some((m) => m.includes('orphan_cmd')), 'Doit bloquer commande RPC orpheline');

  // 3. Alerte préventive > 22 Ko (G9 — Ko prioritaire, zéro faux positif sur fichier aéré léger)
  const warnings = collectPreventiveSizeWarnings([
    { relPath: 'src/compute/small.ts', content: 'export const x = 1;\n'.repeat(100) },
    { relPath: 'src/compute/airyLight.ts', content: 'export const x = 1;\n'.repeat(460) },
    { relPath: 'src/data-engine/heavy.ts', content: `${'a'.repeat(120)}\n`.repeat(200) },
    { relPath: 'src/theme/icons.ts', content: `${'a'.repeat(120)}\n`.repeat(300) },
  ]);
  assert.equal(warnings.length, 1, 'Doit signaler uniquement les modules > 22 Ko hors SVG');
  assert.equal(warnings[0]?.relPath, 'src/data-engine/heavy.ts');

  // 4. Détection contournement confirmedDoubleCheck: true sans ConfirmDialog doubleConfirm (A3)
  assert.equal(
    detectUnsafeConfirmedDoubleCheck(
      'src/views/list/index.ts',
      "await bus.dispatch({ kind: 'record.purge', confirmedDoubleCheck: true });"
    ).length,
    1,
    'Doit bloquer confirmedDoubleCheck: true nu'
  );
  assert.equal(
    detectUnsafeConfirmedDoubleCheck(
      'src/renderer/x.ts',
      "const ok = await openConfirmDialog({ title: 'X', message: 'Y' });\nif (ok) bus.dispatch({ kind: 'record.purge', confirmedDoubleCheck: true });"
    ).length,
    1,
    'Doit bloquer openConfirmDialog sans doubleConfirm: true'
  );
  assert.equal(
    detectUnsafeConfirmedDoubleCheck(
      'src/renderer/x.ts',
      "const ok = await openConfirmDialog({ title: 'X', doubleConfirm: true });\nif (ok) bus.dispatch({ kind: 'record.purge', confirmedDoubleCheck: true });"
    ).length,
    0,
    'Doit autoriser confirmedDoubleCheck: true après openConfirmDialog({ doubleConfirm: true })'
  );

  // 5. Détection classes mortes héritées v1 btn-action*
  assert.equal(
    detectLegacyDeadButtonClasses('src/ui-kit/demo.ts', "btn.className = 'btn-action btn-action-primary';").length,
    1,
    'Doit bloquer btn-action / btn-action-primary'
  );
  assert.equal(
    detectLegacyDeadButtonClasses('src/ui-kit/demo.ts', "btn.className = 'cami-btn cami-btn-primary';").length,
    0,
    'Doit autoriser .cami-btn*'
  );

  // 6. Détection troncature UTC toISOString().slice(0, 10) dans briques et vues
  assert.equal(
    detectUtcDateSliceInUiOrBriques('src/briques/planification-capacite/index.ts', 'const d = new Date().toISOString().slice(0, 10);').length,
    1,
    'Doit bloquer toISOString().slice(0, 10) dans src/briques/'
  );
  assert.equal(
    detectUtcDateSliceInUiOrBriques('src/views/list/index.ts', "const d = now.toISOString().split('T')[0];").length,
    1,
    'Doit bloquer toISOString().split("T")[0] dans src/views/'
  );
  assert.equal(
    detectUtcDateSliceInUiOrBriques('src/compute/hlc.ts', 'const d = new Date().toISOString().slice(0, 10);').length,
    0,
    'Ne doit cibler que src/briques/ et src/views/'
  );

  // 7. Détection interpolation SQL de nom de table dans src/data-engine/ (P0.1)
  assert.equal(
    detectSqlTableInterpolationInDataEngine(
      'src/data-engine/deltaSyncApplyHelpers.ts',
      'driver.exec(`UPDATE ${op.entityTable} SET deleted_at = ? WHERE id = ?;`, [now, id]);'
    ).length,
    1,
    'Doit bloquer UPDATE ${table} dans src/data-engine/'
  );
  assert.equal(
    detectSqlTableInterpolationInDataEngine(
      'src/data-engine/deltaSyncApplyHelpers.ts',
      'driver.queryOne(`SELECT hlc_updated FROM ${table} WHERE id = ?;`, [id]);'
    ).length,
    1,
    'Doit bloquer SELECT ... FROM ${table} dans src/data-engine/'
  );
  assert.equal(
    detectSqlTableInterpolationInDataEngine(
      'src/data-engine/recordsRepository.ts',
      'driver.query(`SELECT id FROM records WHERE id IN (${placeholders});`, ids);'
    ).length,
    0,
    'Doit autoriser les placeholders paramétrés IN (${placeholders}) sur table statique'
  );
  assert.equal(
    detectSqlTableInterpolationInDataEngine(
      'src/renderer/demo.ts',
      'const s = `UPDATE ${tbl} SET x = 1`;'
    ).length,
    0,
    'Ne doit cibler que src/data-engine/'
  );
}

