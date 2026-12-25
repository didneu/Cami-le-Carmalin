/**
 * @file src/i18n/i18n.ts
 * @description Service d'internationalisation paresseux (`6` langues cibles : `fr, en, nl, de, es, it`)
 *   implémentant `I18nContract` (`src/contracts/workers.ts`, ARCHITECTURE_TECHNIQUE §12.7).
 *   - Filet de repli hors-ligne garanti sur `fr.json`
 *   - Pluriels `_zero` / `_one` / `_other`, interpolation `{{param}}` sans `undefined`
 *   - Formatage natif `Intl` (dates, nombres, montants en centimes `INTEGER`).
 */

import type { SupportedLocale } from '../contracts/core.ts';
import type { I18nContract } from '../contracts/workers.ts';
import frCatalog from './fr.json' with { type: 'json' };

/** Les 6 langues cibles officielles de Cami le Carmalin (`ARCHITECTURE_TECHNIQUE §12.7`). */
export const SUPPORTED_LOCALES: readonly SupportedLocale[] = ['fr', 'en', 'nl', 'de', 'es', 'it'];

/** Langues effectivement livrées dans le build courant (seul `fr` en Étape 3). */
export const AVAILABLE_LOCALES: readonly SupportedLocale[] = ['fr'];

/** Correspondance vers les balises BCP 47 utilisées par l'API standard `Intl`. */
const INTL_LOCALE_TAGS: Readonly<Record<SupportedLocale, string>> = {
  fr: 'fr-FR',
  en: 'en-US',
  nl: 'nl-NL',
  de: 'de-DE',
  es: 'es-ES',
  it: 'it-IT',
};

/** Catalogue brut (plat ou hiérarchique) d'une langue. */
export type LocaleCatalog = Readonly<Record<string, unknown>>;

/** Chargeur paresseux injectable de catalogue i18n (pour tests ou chargement dynamique). */
export type LocaleLoader = (locale: SupportedLocale) => Promise<LocaleCatalog | null>;

/** Options d'initialisation du service i18n. */
export interface I18nServiceOptions {
  readonly initialLocale?: SupportedLocale;
  readonly loader?: LocaleLoader;
}

function flattenCatalog(source: LocaleCatalog, prefix = '', target: Record<string, string> = {}): Record<string, string> {
  for (const [key, value] of Object.entries(source)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      target[fullKey] = value;
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      flattenCatalog(value as LocaleCatalog, fullKey, target);
    }
  }
  return target;
}

const FR_MESSAGES: Readonly<Record<string, string>> = flattenCatalog(frCatalog as LocaleCatalog);

function isSupportedLocale(value: unknown): value is SupportedLocale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/**
 * Règle `REGLES_UI_UX.md §1.1 & §1.3` : le sélecteur de langue reste strictement absent
 * du DOM tant que plus d'une langue n'est livrée dans `AVAILABLE_LOCALES`.
 */
export function isLanguageSelectorVisible(): boolean {
  return AVAILABLE_LOCALES.length > 1;
}

async function defaultLocaleLoader(locale: SupportedLocale): Promise<LocaleCatalog | null> {
  if (locale === 'fr') {
    return FR_MESSAGES;
  }
  if (!AVAILABLE_LOCALES.includes(locale)) {
    return null;
  }
  try {
    const modulePath = `./${locale}.json`;
    const loaded = (await import(/* @vite-ignore */ modulePath, { with: { type: 'json' } })) as {
      default?: LocaleCatalog;
    };
    return loaded?.default ?? (loaded as unknown as LocaleCatalog) ?? null;
  } catch {
    return null;
  }
}

function interpolateParams(template: string, params?: Record<string, string | number>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, rawName: string) => {
    if (!params || !Object.prototype.hasOwnProperty.call(params, rawName)) {
      return '';
    }
    const rawVal = params[rawName];
    if (rawVal === undefined || rawVal === null) {
      return '';
    }
    return String(rawVal);
  });
}

function lookupTemplate(
  key: string,
  params: Record<string, string | number> | undefined,
  activeMessages: Readonly<Record<string, string>>
): string | null {
  const candidates: string[] = [];
  if (params && typeof params.count === 'number' && Number.isFinite(params.count)) {
    const pluralSuffix = params.count === 0 ? '_zero' : params.count === 1 ? '_one' : '_other';
    candidates.push(`${key}${pluralSuffix}`);
  }
  candidates.push(key);

  for (const candidate of candidates) {
    const activeHit = activeMessages[candidate];
    if (typeof activeHit === 'string') {
      return activeHit;
    }
  }
  for (const candidate of candidates) {
    const fallbackHit = FR_MESSAGES[candidate];
    if (typeof fallbackHit === 'string') {
      return fallbackHit;
    }
  }
  return null;
}

function toValidDate(input: Date | number | string): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed.length === 0) return null;
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Construit une instance autonome du service `i18n` respectant `I18nContract`.
 */
export function createI18nService(options: I18nServiceOptions = {}): I18nContract {
  const loader = options.loader ?? defaultLocaleLoader;
  const catalogCache = new Map<SupportedLocale, Readonly<Record<string, string>>>([['fr', FR_MESSAGES]]);
  let currentLocale: SupportedLocale = 'fr';
  let activeMessages: Readonly<Record<string, string>> = FR_MESSAGES;
  let loadSeq = 0;

  async function setLocale(locale: SupportedLocale): Promise<void> {
    const seq = ++loadSeq;
    const requested: SupportedLocale = isSupportedLocale(locale) ? locale : 'fr';

    if (requested === 'fr') {
      currentLocale = 'fr';
      activeMessages = FR_MESSAGES;
      return;
    }

    const cached = catalogCache.get(requested);
    if (cached) {
      if (seq === loadSeq) {
        currentLocale = requested;
        activeMessages = cached;
      }
      return;
    }

    let rawCatalog: LocaleCatalog | null = null;
    try {
      rawCatalog = await loader(requested);
    } catch {
      rawCatalog = null;
    }

    if (seq !== loadSeq) return;

    if (!rawCatalog) {
      currentLocale = 'fr';
      activeMessages = FR_MESSAGES;
      return;
    }

    const flattened = flattenCatalog(rawCatalog);
    if (Object.keys(flattened).length === 0) {
      currentLocale = 'fr';
      activeMessages = FR_MESSAGES;
      return;
    }

    catalogCache.set(requested, flattened);
    currentLocale = requested;
    activeMessages = flattened;
  }

  if (options.initialLocale && options.initialLocale !== 'fr') {
    void setLocale(options.initialLocale);
  }

  return {
    getLocale(): SupportedLocale {
      return currentLocale;
    },

    setLocale,

    t(key: string, params?: Record<string, string | number>): string {
      if (typeof key !== 'string' || key.length === 0) return '';
      const template = lookupTemplate(key, params, activeMessages);
      if (template === null) {
        return key;
      }
      return interpolateParams(template, params);
    },

    formatDate(date: Date | number | string, fmtOptions?: Intl.DateTimeFormatOptions): string {
      const parsed = toValidDate(date);
      if (!parsed) return '';
      try {
        return new Intl.DateTimeFormat(INTL_LOCALE_TAGS[currentLocale], fmtOptions).format(parsed);
      } catch {
        return '';
      }
    },

    formatNumber(value: number, fmtOptions?: Intl.NumberFormatOptions): string {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '';
      try {
        return new Intl.NumberFormat(INTL_LOCALE_TAGS[currentLocale], fmtOptions).format(value);
      } catch {
        return '';
      }
    },

    formatCurrencyCents(cents: number, currency = 'EUR'): string {
      if (typeof cents !== 'number' || !Number.isFinite(cents)) return '';
      const integerCents = Math.round(cents);
      const amount = integerCents === 0 ? 0 : Number((integerCents / 100).toFixed(2));
      const safeCurrency = typeof currency === 'string' && currency.trim().length > 0 ? currency.trim().toUpperCase() : 'EUR';
      const intlTag = INTL_LOCALE_TAGS[currentLocale];
      try {
        return new Intl.NumberFormat(intlTag, {
          style: 'currency',
          currency: safeCurrency,
        }).format(amount);
      } catch {
        try {
          return new Intl.NumberFormat(intlTag, {
            style: 'currency',
            currency: 'EUR',
          }).format(amount);
        } catch {
          return '';
        }
      }
    },
  };
}

/** Singleton i18n prêt à l'emploi pour le thread principal. */
export const i18n: I18nContract = createI18nService();
