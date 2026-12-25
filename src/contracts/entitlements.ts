/**
 * @file src/contracts/entitlements.ts
 * @description Contrats purs (0 octet runtime) de la 7e Prise Jour 1 :
 *   Distribution par Étages, capacités déclaratives, quotas et licences hors-ligne
 *   signées Ed25519 (`ARCHITECTURE_TECHNIQUE §10, §11 & §12.2`, `REGLES_CONCEPTION_DEV.md §5.2`).
 *   Le code métier teste uniquement des `CapabilityId`, jamais un nom commercial d'étage.
 */

// ---------------------------------------------------------------------------
// 1. ÉTAGES, CAPACITÉS DÉCLARATIVES & QUOTAS
// ---------------------------------------------------------------------------

/** 4 étages fonctionnels de licence (usage déclaratif / catalogue uniquement). */
export type LicenseTier = 'gratuit' | 'plus' | 'complet' | 'expert';

/**
 * Identifiant déclaratif de capacité testé par `EntitlementGate.can(...)`.
 * Garantit le découplage total entre règles métier et étages commerciaux.
 */
export type CapabilityId =
  | 'template:*'
  | `template:${string}`
  | 'brique:*'
  | `brique:${string}`
  | 'view:*'
  | `view:${string}`
  | 'feature:mode_expert'
  | 'feature:multitable_studio'
  | 'feature:vault_global'
  | 'feature:multi_user'
  | 'feature:ai_assistant'
  | 'feature:no_ads'
  | 'feature:custom_formulas'
  | `feature:${string}`
  | 'service:managed_sync'
  | 'service:ai_assistant'
  | `service:${string}`;

/**
 * Union littérale pure des 12 briques socles obligatoires (`alwaysActive: true`).
 * La constante runtime gelée `ALWAYS_ACTIVE_BRIQUE_IDS` réside hors de `src/contracts/`.
 */
export type AlwaysActiveBriqueId =
  | 'wbs'
  | 'statuts'
  | 'filtres'
  | 'medias'
  | 'corbeille'
  | 'archivage'
  | 'annuaires'
  | 'ics'
  | 'deduplication'
  | 'progress-feedback'
  | 'tableur-impression-html'
  | 'interactive-entities';

/** Quotas quantitatifs déclaratifs associés à une licence (`null` = illimité). */
export type QuotaId = 'max_carnets' | 'max_media_mb' | 'max_custom_fields';

// ---------------------------------------------------------------------------
// 2. JETON SIGNÉ ED25519 & INSTANTANÉ DE DROITS
// ---------------------------------------------------------------------------

/**
 * Charge utile d'un jeton de licence vérifiable 100 % hors-ligne (`Ed25519`),
 * persisté dans `spaces (kind = 'app_global_preferences')`, jamais dans `localStorage`.
 */
export interface LicensePayload {
  readonly licenseId: string;
  readonly tier: LicenseTier;
  readonly capabilities: CapabilityId[];
  readonly quotas: Partial<Record<QuotaId, number>>;
  readonly issuedAtMs: number;
  readonly expiresAtMs: number | null;
  readonly graceUntilMs: number | null;
  readonly signatureB64: string;
  readonly keyVersion: number;
}

/** Mode opérationnel courant du moteur de droits (`dev_unrestricted` tant que E.8 n'est pas actif). */
export type EntitlementMode =
  | 'dev_unrestricted'
  | 'trial'
  | 'licensed'
  | 'downgraded_readonly';

/** Instantané immuable des droits effectifs résolus sur l'appareil courant. */
export interface EntitlementSnapshot {
  readonly mode: EntitlementMode;
  readonly activeTier: LicenseTier;
  readonly trialExpiresAtMs: number | null;
  readonly inGracePeriod: boolean;
  readonly capabilities: readonly CapabilityId[];
  readonly quotas: Partial<Record<QuotaId, number>>;
}

// ---------------------------------------------------------------------------
// 3. CONTRAT DU CONTRÔLEUR DE CAPACITÉS (`src/kernel/entitlementGate.ts`)
// ---------------------------------------------------------------------------

/**
 * Contrat pur d'interrogation des droits dans `CommandBus` et `UniversalRenderer`.
 * Invariant « Zéro prise d'otage » : lecture, recherche, impression A4 et exports ouverts
 * restent autorisés en permanence même en `downgraded_readonly`.
 */
export interface EntitlementGateContract {
  can(capability: CapabilityId): boolean;
  quota(id: QuotaId): number | null;
  getSnapshot(): EntitlementSnapshot;
  isCarnetReadOnlyByEntitlement(carnetTemplateId: string): boolean;
}
