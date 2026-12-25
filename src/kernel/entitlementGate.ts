/**
 * @file src/kernel/entitlementGate.ts
 * @description Contrôleur centralisé de capacités atomiques du Micro-Noyau (`src/kernel/`)
 *   conforme `ARCHITECTURE_TECHNIQUE §11`, `REGLES_CONCEPTION_DEV.md §5.2` et arbitrages `I.5`/`E.2` :
 *   mode neutre `dev_unrestricted`, résolution tolérante des templates (`'01-carnet-echeances'` <-> `'template:1'`),
 *   support `Option M1` (`parseBriqueModuleKey`), règle publicitaire `E.2` (`'feature:no_ads'`)
 *   et garantie « Zéro prise d'otage » (`isCarnetReadOnlyByEntitlement`).
 */

import type {
  CapabilityId, EntitlementGateContract, EntitlementMode,
  EntitlementSnapshot, LicensePayload, LicenseTier, QuotaId,
} from '../contracts/entitlements.ts';
import { ALWAYS_ACTIVE_BRIQUE_IDS, parseBriqueModuleKey } from '../compute/moduleKeyUtils.ts';

interface TierProfileSpec {
  readonly capabilities: readonly CapabilityId[];
  readonly quotas: Partial<Record<QuotaId, number>>;
}

const ALWAYS_ACTIVE_CAPABILITIES: readonly CapabilityId[] = ALWAYS_ACTIVE_BRIQUE_IDS.map(
  (id) => `brique:${id}` as CapabilityId
);

const CARNET1_FREE_BRIQUE_CAPABILITIES: readonly CapabilityId[] = [
  'brique:priorites',
  'brique:categories',
  'brique:recurrences',
  'brique:durees',
  'brique:rappels',
  'brique:etiquettes',
  'brique:etats_personnalises',
  'brique:planification-capacite',
  'brique:acteurs',
];

const FREE_VIEW_CAPABILITIES: readonly CapabilityId[] = [
  'view:list', 'view:calendar-day', 'view:calendar-week', 'view:calendar-month',
  'view:calendar-year', 'view:kanban', 'view:gallery', 'view:table',
];

const CORE_FREE_CAPABILITIES: readonly CapabilityId[] = [
  'template:1', 'template:2', 'template:3', 'template:13', 'template:14',
  ...ALWAYS_ACTIVE_CAPABILITIES,
  ...CARNET1_FREE_BRIQUE_CAPABILITIES,
  ...FREE_VIEW_CAPABILITIES,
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
      ...ALWAYS_ACTIVE_CAPABILITIES,
      ...CARNET1_FREE_BRIQUE_CAPABILITIES,
      'view:*', 'feature:vault_global', 'feature:no_ads',
    ],
    quotas: { max_carnets: 15, max_media_mb: 1024, max_custom_fields: 15 },
  },
  complet: {
    capabilities: [
      'template:*', 'brique:*', 'view:*',
      'feature:vault_global', 'feature:multi_user', 'feature:no_ads', 'feature:custom_formulas',
    ],
    quotas: { max_carnets: 50, max_media_mb: 5120, max_custom_fields: 30 },
  },
  expert: {
    capabilities: [
      'template:*', 'brique:*', 'view:*',
      'feature:mode_expert', 'feature:multitable_studio', 'feature:vault_global',
      'feature:multi_user', 'feature:ai_assistant', 'feature:no_ads',
      'feature:custom_formulas', 'service:managed_sync', 'service:ai_assistant',
    ],
    quotas: {},
  },
};

const TEMPLATE_NUMERIC_PREFIX_REGEX = /^template:0*(\d+)(?:-|$)/;

function extractCanonicalTemplateNumericCap(capability: string): CapabilityId | null {
  const match = TEMPLATE_NUMERIC_PREFIX_REGEX.exec(capability);
  return match ? (`template:${Number(match[1])}` as CapabilityId) : null;
}

function stripNoAdsCapability(capabilities: readonly CapabilityId[]): CapabilityId[] {
  return capabilities.filter((cap) => cap !== 'feature:no_ads');
}

function matchesCapability(granted: readonly CapabilityId[], requested: CapabilityId): boolean {
  if (typeof requested !== 'string' || requested.length === 0) return false;
  if (granted.includes(requested)) return true;

  const sepIdx = requested.indexOf(':');
  if (sepIdx <= 0) return false;
  const prefix = requested.slice(0, sepIdx);
  if (granted.includes(`${prefix}:*` as CapabilityId)) return true;

  if (prefix === 'template') {
    const canonicalNumeric = extractCanonicalTemplateNumericCap(requested);
    if (canonicalNumeric === null) return false;
    if (granted.includes(canonicalNumeric)) return true;
    return granted.some(
      (candidate) =>
        typeof candidate === 'string' &&
        candidate.startsWith('template:') &&
        extractCanonicalTemplateNumericCap(candidate) === canonicalNumeric
    );
  }

  if (prefix === 'brique') {
    const parsed = parseBriqueModuleKey(requested.slice(sepIdx + 1));
    if (parsed.isValid && parsed.instanceId !== null) {
      return granted.includes(`brique:${parsed.briqueId}` as CapabilityId);
    }
  }
  return false;
}

export function normalizeTemplateCapability(raw: string): CapabilityId {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  return (trimmed.startsWith('template:') ? trimmed : `template:${trimmed}`) as CapabilityId;
}

function buildTierSnapshot(
  mode: EntitlementMode,
  tier: LicenseTier,
  trialExpiresAtMs: number | null,
  inGracePeriod: boolean
): EntitlementSnapshot {
  const spec = TIER_SPEC_MAP[tier];
  const mustStripNoAds = mode === 'trial' || mode === 'downgraded_readonly' || tier === 'gratuit';
  return {
    mode,
    activeTier: tier,
    trialExpiresAtMs,
    inGracePeriod,
    capabilities: mustStripNoAds ? stripNoAdsCapability(spec.capabilities) : [...spec.capabilities],
    quotas: { ...spec.quotas },
  };
}

export type EntitlementListener = (snapshot: EntitlementSnapshot) => void;

/** Contrôleur de capacités atomiques du Micro-Noyau (`EntitlementGateContract`). */
export class EntitlementGate implements EntitlementGateContract {
  private mode: EntitlementMode = 'dev_unrestricted';
  private simulatedTier: LicenseTier | null = null;
  private licensePayload: LicensePayload | null = null;
  private trialExpiresAtMs: number | null = null;
  private inGracePeriod = false;
  private readonly listeners = new Set<EntitlementListener>();

  can(capability: CapabilityId): boolean {
    if (this.mode === 'dev_unrestricted' && this.simulatedTier === null) return true;
    const snap = this.getSnapshot();
    if (capability === 'feature:no_ads' && (snap.mode === 'trial' || snap.mode === 'downgraded_readonly')) {
      return false;
    }
    return matchesCapability(snap.capabilities, capability);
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
      const effectiveMode: EntitlementMode =
        this.mode === 'downgraded_readonly' ? 'downgraded_readonly' : this.mode === 'trial' ? 'trial' : 'licensed';
      return buildTierSnapshot(effectiveMode, this.simulatedTier, this.trialExpiresAtMs, false);
    }
    if (this.mode === 'dev_unrestricted') {
      return buildTierSnapshot('dev_unrestricted', 'expert', null, false);
    }
    if (this.mode === 'downgraded_readonly') {
      return buildTierSnapshot('downgraded_readonly', 'gratuit', this.trialExpiresAtMs, false);
    }
    if (this.licensePayload) {
      const capabilities =
        this.mode === 'trial'
          ? stripNoAdsCapability(this.licensePayload.capabilities)
          : [...this.licensePayload.capabilities];
      return {
        mode: this.mode,
        activeTier: this.licensePayload.tier,
        trialExpiresAtMs: this.trialExpiresAtMs,
        inGracePeriod: this.inGracePeriod,
        capabilities,
        quotas: { ...this.licensePayload.quotas },
      };
    }
    const fallbackTier: LicenseTier = this.mode === 'trial' ? 'complet' : 'gratuit';
    return buildTierSnapshot(this.mode, fallbackTier, this.trialExpiresAtMs, false);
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
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    if (this.listeners.size === 0) return;
    const snap = this.getSnapshot();
    for (const listener of Array.from(this.listeners)) {
      try {
        listener(snap);
      } catch {
        // Isole les erreurs d'abonnés.
      }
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
