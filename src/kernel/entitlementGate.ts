/**
 * @file src/kernel/entitlementGate.ts
 * @description Contrôleur centralisé de capacités atomiques du Micro-Noyau (`src/kernel/`)
 *   conforme `ANNEXE_2 §11` et `REGLES_CONCEPTION_DEV.md §5.2` :
 *   - mode neutre `dev_unrestricted` par défaut tant que `Jalon E.8` n'est pas activé ;
 *   - simulateur d'étages Dev Mode (`gratuit`, `plus`, `complet`, `expert`) ;
 *   - résolution des jetons `LicensePayload` (essai, grâce, expiration) ;
 *   - garantie « Zéro prise d'otage » (`isCarnetReadOnlyByEntitlement`).
 */

import type {
  CapabilityId,
  EntitlementGateContract,
  EntitlementMode,
  EntitlementSnapshot,
  LicensePayload,
  LicenseTier,
  QuotaId,
} from '../contracts/entitlements.ts';

interface TierProfileSpec {
  readonly capabilities: readonly CapabilityId[];
  readonly quotas: Partial<Record<QuotaId, number>>;
}

const CORE_FREE_CAPABILITIES: readonly CapabilityId[] = [
  'template:1', 'template:2', 'template:3', 'template:13', 'template:14',
  'brique:wbs', 'brique:statuts', 'brique:filtres', 'brique:medias',
  'brique:corbeille', 'brique:archivage', 'brique:annuaires', 'brique:ics',
  'brique:deduplication', 'brique:progress-feedback', 'brique:priorites', 'brique:categories',
  'view:liste', 'view:journee', 'view:semaine', 'view:mois',
];

const PERSONAL_TEMPLATE_CAPABILITIES: readonly CapabilityId[] = Array.from(
  { length: 29 },
  (_, index) => `template:${index + 1}` as CapabilityId
);

const TIER_SPEC_MAP: Readonly<Record<LicenseTier, TierProfileSpec>> = {
  gratuit: {
    capabilities: CORE_FREE_CAPABILITIES,
    quotas: { max_carnets: 3, max_media_mb: 100, max_custom_fields: 3 },
  },
  plus: {
    capabilities: [
      ...PERSONAL_TEMPLATE_CAPABILITIES,
      'brique:wbs', 'brique:statuts', 'brique:filtres', 'brique:medias',
      'brique:corbeille', 'brique:archivage', 'brique:annuaires', 'brique:ics',
      'brique:deduplication', 'brique:progress-feedback', 'brique:priorites',
      'brique:categories', 'brique:recurrences', 'brique:durees', 'brique:etats',
      'view:*', 'feature:vault_global',
    ],
    quotas: { max_carnets: 15, max_media_mb: 1024, max_custom_fields: 15 },
  },
  complet: {
    capabilities: ['template:*', 'brique:*', 'view:*', 'feature:vault_global', 'feature:multi_user'],
    quotas: { max_carnets: 50, max_media_mb: 5120, max_custom_fields: 30 },
  },
  expert: {
    capabilities: [
      'template:*', 'brique:*', 'view:*',
      'feature:mode_expert', 'feature:multitable_studio', 'feature:vault_global',
      'feature:multi_user', 'feature:ai_assistant',
      'service:managed_sync', 'service:ai_assistant',
    ],
    quotas: {},
  },
};

function matchesCapability(granted: readonly CapabilityId[], requested: CapabilityId): boolean {
  if (typeof requested !== 'string' || requested.length === 0) return false;
  if (granted.includes(requested)) return true;
  const sepIdx = requested.indexOf(':');
  if (sepIdx <= 0) return false;
  return granted.includes(`${requested.slice(0, sepIdx)}:*` as CapabilityId);
}

function normalizeTemplateCapability(carnetTemplateId: string): CapabilityId {
  const trimmed = typeof carnetTemplateId === 'string' ? carnetTemplateId.trim() : '';
  return (trimmed.startsWith('template:') ? trimmed : `template:${trimmed}`) as CapabilityId;
}

export type EntitlementListener = (snapshot: EntitlementSnapshot) => void;

/**
 * Contrôleur de capacités atomiques du Micro-Noyau (`EntitlementGateContract`).
 * Garantit qu'aucun nom d'étage commercial n'est testé dans le code métier.
 */
export class EntitlementGate implements EntitlementGateContract {
  private mode: EntitlementMode = 'dev_unrestricted';
  private simulatedTier: LicenseTier | null = null;
  private licensePayload: LicensePayload | null = null;
  private trialExpiresAtMs: number | null = null;
  private inGracePeriod = false;
  private readonly listeners = new Set<EntitlementListener>();

  can(capability: CapabilityId): boolean {
    if (this.mode === 'dev_unrestricted' && this.simulatedTier === null) return true;
    return matchesCapability(this.getSnapshot().capabilities, capability);
  }

  quota(id: QuotaId): number | null {
    if (this.mode === 'dev_unrestricted' && this.simulatedTier === null) return null;
    const raw = this.getSnapshot().quotas[id];
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  }

  isCarnetReadOnlyByEntitlement(carnetTemplateId: string): boolean {
    if (this.mode === 'dev_unrestricted' && this.simulatedTier === null) return false;
    const cap = normalizeTemplateCapability(carnetTemplateId);
    if (this.mode === 'downgraded_readonly') {
      return !matchesCapability(TIER_SPEC_MAP.gratuit.capabilities, cap);
    }
    return !this.can(cap);
  }

  getSnapshot(): EntitlementSnapshot {
    if (this.simulatedTier !== null) {
      const spec = TIER_SPEC_MAP[this.simulatedTier];
      return {
        mode: this.mode === 'downgraded_readonly' ? 'downgraded_readonly' : 'licensed',
        activeTier: this.simulatedTier,
        trialExpiresAtMs: this.trialExpiresAtMs,
        inGracePeriod: false,
        capabilities: [...spec.capabilities],
        quotas: { ...spec.quotas },
      };
    }

    if (this.mode === 'dev_unrestricted') {
      return {
        mode: 'dev_unrestricted',
        activeTier: 'expert',
        trialExpiresAtMs: null,
        inGracePeriod: false,
        capabilities: [...TIER_SPEC_MAP.expert.capabilities],
        quotas: {},
      };
    }

    if (this.mode === 'downgraded_readonly') {
      return {
        mode: 'downgraded_readonly',
        activeTier: 'gratuit',
        trialExpiresAtMs: this.trialExpiresAtMs,
        inGracePeriod: false,
        capabilities: [...TIER_SPEC_MAP.gratuit.capabilities],
        quotas: { ...TIER_SPEC_MAP.gratuit.quotas },
      };
    }

    if (this.licensePayload) {
      return {
        mode: this.mode,
        activeTier: this.licensePayload.tier,
        trialExpiresAtMs: this.trialExpiresAtMs,
        inGracePeriod: this.inGracePeriod,
        capabilities: [...this.licensePayload.capabilities],
        quotas: { ...this.licensePayload.quotas },
      };
    }

    const fallbackTier: LicenseTier = this.mode === 'trial' ? 'complet' : 'gratuit';
    const fallbackSpec = TIER_SPEC_MAP[fallbackTier];
    return {
      mode: this.mode,
      activeTier: fallbackTier,
      trialExpiresAtMs: this.trialExpiresAtMs,
      inGracePeriod: false,
      capabilities: [...fallbackSpec.capabilities],
      quotas: { ...fallbackSpec.quotas },
    };
  }

  setDevSimulatedTier(tier: LicenseTier | null): void {
    this.simulatedTier = tier;
    if (tier === null && this.licensePayload === null) {
      this.mode = 'dev_unrestricted';
      this.inGracePeriod = false;
    }
    this.notify();
  }

  applyLicensePayload(payload: LicensePayload | null, nowMs: number = Date.now()): void {
    this.licensePayload = payload;
    this.inGracePeriod = false;

    if (!payload) {
      this.trialExpiresAtMs = null;
      if (this.simulatedTier === null) this.mode = 'dev_unrestricted';
      this.notify();
      return;
    }
    if (payload.expiresAtMs === null) {
      this.mode = 'licensed';
      this.trialExpiresAtMs = null;
      this.notify();
      return;
    }
    this.trialExpiresAtMs = payload.expiresAtMs;
    if (nowMs <= payload.expiresAtMs) {
      this.mode = 'licensed';
    } else if (payload.graceUntilMs !== null && nowMs <= payload.graceUntilMs) {
      this.mode = 'licensed';
      this.inGracePeriod = true;
    } else {
      this.mode = 'downgraded_readonly';
    }
    this.notify();
  }

  setMode(mode: EntitlementMode): void {
    this.mode = mode;
    if (mode === 'dev_unrestricted') {
      this.simulatedTier = null;
      this.inGracePeriod = false;
    }
    this.notify();
  }

  subscribe(listener: EntitlementListener): () => void {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private notify(): void {
    if (this.listeners.size === 0) return;
    const snap = this.getSnapshot();
    for (const listener of Array.from(this.listeners)) {
      try { listener(snap); } catch { /* Isole les erreurs d'abonnés */ }
    }
  }
}

export function createEntitlementGate(): EntitlementGate {
  return new EntitlementGate();
}

export function getTierCapabilityPreset(tier: LicenseTier): TierProfileSpec {
  const spec = TIER_SPEC_MAP[tier];
  return { capabilities: [...spec.capabilities], quotas: { ...spec.quotas } };
}
