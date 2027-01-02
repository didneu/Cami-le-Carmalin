/**
 * @file src/renderer/templateRegistry.ts
 * @description Registre déclaratif et fabrique générique de Carnets à partir de blueprints JSON :
 *   - `listRegisteredTemplates()` (`C4-14`, zéro référence `#1` en dur) ;
 *   - isolation Zéro Trace `defaultPriority` (`C4-15`), `access` objet `CarnetAccessRule` valide,
 *     `trashPolicy`/`archivePolicy` alignés (`C4-2`/`C4-15`), `DEFAULT_HIDE_RECURRENCES_BY_DEFAULT` (`C6-3`) ;
 *   - modale de notice utilisant `blueprint.i18nPrefix` (`C4-14`) et `createButton()` avec démontage (`C4-12`).
 */

import type {
  CarnetToneId, JsonObject, JsonValue, TimeMode, UUIDv7,
} from '../contracts/core.ts';
import type { CarnetBlueprint } from '../contracts/plugins.ts';
import type { CarnetAccessRule, FieldDefinition } from '../contracts/extensibility.ts';
import {
  buildBriqueInstanceKey,
  DEFAULT_HIDE_RECURRENCES_BY_DEFAULT,
  hasEnabledModulePrefix,
  isMultiInstanceBrique,
} from '../compute/moduleKeyUtils.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { i18n } from '../i18n/i18n.ts';
import { createButton } from '../ui-kit/button.ts';
import { resolveDoc } from '../ui-kit/domUtils.ts';
import { createModal, type ModalController } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';

export type TemplateBlueprintLoader = () => Promise<CarnetBlueprint>;

export interface RegisteredTemplateDescriptor {
  readonly templateId: string;
  readonly titleKey?: string;
  readonly descriptionKey?: string;
  readonly iconId?: string;
  readonly defaultToneId?: CarnetToneId;
  readonly i18nPrefix?: string;
  readonly loaded: boolean;
}

export interface CreateCarnetFromBlueprintOptions {
  readonly name?: string;
  readonly generateUuid?: () => UUIDv7;
  readonly customFields?: readonly FieldDefinition[];
  readonly categoryId?: string | null;
  readonly iconId?: string;
  readonly toneId?: CarnetToneId;
  readonly timeMode?: TimeMode;
  readonly defaultViewId?: string;
  readonly access?: CarnetAccessRule;
}

export interface CreatedCarnetFromBlueprint {
  readonly spaceId: UUIDv7;
  readonly payload: JsonObject;
  readonly name: string;
  readonly templateId: string;
  readonly instanceKeys: readonly string[];
}

export interface OpenTemplateNoticeModalOptions {
  readonly blueprint: CarnetBlueprint;
  readonly userProfile?: {
    readonly dismissedTemplateNotices?: readonly string[];
  } | null;
  readonly ignoreDismissed?: boolean;
  readonly onDismissTemplateNotice?: (templateId: string) => void | Promise<void>;
  readonly currentTheme?: string;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
}

const templateLoaders = new Map<string, TemplateBlueprintLoader>();
const cachedBlueprints = new Map<string, CarnetBlueprint>();

const NOTICE_HTML_ID_REGEX = /^[a-z0-9-]+$/;
const ALLOWED_THEMES: ReadonlySet<string> = new Set(['dark', 'forest', 'light', 'leger']);

/** Enregistre un chargeur paresseux pour un manifeste de template donné. */
export function registerTemplateLoader(
  templateId: string,
  loader: TemplateBlueprintLoader
): void {
  templateLoaders.set(templateId, loader);
}

/** Enregistre directement un blueprint en mémoire (synchrone / préchargé). */
export function registerTemplateBlueprint(blueprint: CarnetBlueprint): void {
  cachedBlueprints.set(blueprint.templateId, blueprint);
}

/** Charge un blueprint par son identifiant (cache mémoire ou chargeur paresseux). */
export async function loadTemplateBlueprint(
  templateId: string
): Promise<CarnetBlueprint | null> {
  const cached = cachedBlueprints.get(templateId);
  if (cached) return cached;
  const loader = templateLoaders.get(templateId);
  if (!loader) return null;
  try {
    const raw = await loader();
    const hasDefault = raw && typeof raw === 'object' && 'default' in raw;
    const resolved = (hasDefault ? (raw as { default: CarnetBlueprint }).default : raw) as CarnetBlueprint;
    cachedBlueprints.set(templateId, resolved);
    return resolved;
  } catch {
    return null;
  }
}

/** Liste l'ensemble des identifiants de modèles enregistrés (statiques et paresseux). */
export function listRegisteredTemplateIds(): string[] {
  const allIds = new Set<string>([
    ...cachedBlueprints.keys(),
    ...templateLoaders.keys(),
  ]);
  return Array.from(allIds).sort();
}

/** Liste les descripteurs de tous les modèles enregistrés sans précharger leurs JSON (`C4-14`). */
export function listRegisteredTemplates(): RegisteredTemplateDescriptor[] {
  return listRegisteredTemplateIds().map((templateId) => {
    const bp = cachedBlueprints.get(templateId);
    if (!bp) {
      return { templateId, loaded: false };
    }
    return {
      templateId,
      titleKey: bp.titleKey,
      descriptionKey: bp.descriptionKey,
      iconId: bp.iconId,
      defaultToneId: bp.defaultToneId,
      ...(bp.i18nPrefix ? { i18nPrefix: bp.i18nPrefix } : {}),
      loaded: true,
    };
  });
}

/** Réinitialise le registre des templates (utile pour l'isolation des tests unitaires). */
export function clearTemplateRegistry(): void {
  templateLoaders.clear();
  cachedBlueprints.clear();
}

/**
 * Instancie un Carnet prêt pour `spaces` à partir d'un blueprint (`Option M1`, `C4-2`, `C4-15`).
 * - N'écrit `defaultPriority` que si `'priorites'` est actif (Zéro Trace `C4-15`).
 * - Initialise `access` en objet `CarnetAccessRule` valide (`visibility: 'private'`).
 * - Aligne `trashPolicy` et `archivePolicy` sur les contrats canoniques (`C4-2`, `C4-15`).
 */
export function createCarnetFromBlueprint(
  blueprint: CarnetBlueprint,
  opts: CreateCarnetFromBlueprintOptions = {}
): CreatedCarnetFromBlueprint {
  const uuidGen = opts.generateUuid ?? generateUuidV7;
  const spaceId = uuidGen();

  const rawName = opts.name?.trim();
  const fallbackName = i18n.t(blueprint.titleKey);
  const name = rawName && rawName.length > 0 ? rawName : fallbackName;

  const instanceKeys: string[] = [];
  for (const moduleKey of blueprint.defaultEnabledModules) {
    if (isMultiInstanceBrique(moduleKey) && !moduleKey.includes(':')) {
      instanceKeys.push(buildBriqueInstanceKey(moduleKey, uuidGen()));
    } else {
      instanceKeys.push(moduleKey);
    }
  }

  const customFields = opts.customFields ?? blueprint.defaultFields ?? [];
  const hasPriorites = hasEnabledModulePrefix(instanceKeys, 'priorites');
  const accessRule: CarnetAccessRule = opts.access ?? {
    visibility: 'private',
    ownerUserId: null,
    acl: {},
  };

  const payload: JsonObject = {
    templateId: blueprint.templateId,
    iconId: opts.iconId ?? blueprint.iconId,
    toneId: opts.toneId ?? blueprint.defaultToneId,
    categoryId: opts.categoryId !== undefined ? opts.categoryId : (blueprint.defaultCategoryId ?? null),
    defaultViewId: opts.defaultViewId ?? blueprint.defaultViewId,
    allowedViewIds: Array.from(blueprint.allowedViewIds),
    defaultTimeMode: opts.timeMode ?? blueprint.defaultTimeMode,
    defaultVisibleFieldIds: blueprint.defaultVisibleFieldIds ? Array.from(blueprint.defaultVisibleFieldIds) : [],
    enabledModules: Array.from(instanceKeys),
    defaultStatus: blueprint.defaultStatus ?? 'active',
    ...(hasPriorites ? { defaultPriority: blueprint.defaultPriority ?? 'normale' } : {}),
    hideCompletedByDefault: blueprint.hideCompletedByDefault ?? true,
    hideArchivableByDefault: blueprint.hideArchivableByDefault ?? true,
    hideRecurrencesByDefault: blueprint.hideRecurrencesByDefault ?? DEFAULT_HIDE_RECURRENCES_BY_DEFAULT,
    noticeHtmlId: blueprint.noticeHtmlId,
    schemaVersion: blueprint.schemaVersion ?? 1,
    access: accessRule as unknown as JsonObject,
    customFields: customFields as unknown as JsonValue[],
    tables: blueprint.tables ? Array.from(blueprint.tables) as unknown as JsonValue[] : [],
    savedViews: [],
    trashPolicy: {
      autoPurgeDays: null,
      warnMediaThresholdMb: 50,
      warnItemsThreshold: 200,
    },
    archivePolicy: {
      includeArchivesInSearchByDefault: false,
      autoSuggestAfterDays: null,
      coldMediaOffloadEnabled: false,
      requireSealForProbativeRecords: false,
    },
    settings: {},
  };

  return {
    spaceId,
    payload,
    name,
    templateId: blueprint.templateId,
    instanceKeys,
  };
}

/**
 * Alias explicite aligné sur la terminologie d'audit (`C4-15`).
 */
export const instantiateSpaceFromBlueprint = createCarnetFromBlueprint;

/**
 * Modale DOM pur de notice particulière du modèle (`C4-12` / `C4-14`).
 */
export function openTemplateFirstOpenNoticeModal(
  opts: OpenTemplateNoticeModalOptions
): ModalController | null {
  const { blueprint, userProfile } = opts;
  if (opts.ignoreDismissed !== true && userProfile?.dismissedTemplateNotices?.includes(blueprint.templateId)) {
    return null;
  }
  if (!NOTICE_HTML_ID_REGEX.test(blueprint.noticeHtmlId)) {
    return null;
  }

  const activeDoc = resolveDoc(opts.doc, 'openTemplateFirstOpenNoticeModal');
  const safeTheme = opts.currentTheme && ALLOWED_THEMES.has(opts.currentTheme) ? opts.currentTheme : 'light';

  const container = activeDoc.createElement('div');
  container.className = 'cami-template-notice-container';

  const descEl = activeDoc.createElement('p');
  descEl.className = 'cami-template-notice-desc';
  descEl.textContent = i18n.t(blueprint.descriptionKey);
  container.appendChild(descEl);

  const linkWrap = activeDoc.createElement('div');
  linkWrap.className = 'cami-template-notice-link-wrap';

  const tplPrefix = blueprint.i18nPrefix?.trim() || `template.${blueprint.templateId}`;
  const openFullKey = `${tplPrefix}.notice_open_full`;
  const openFullTxt = i18n.t(openFullKey);
  const noticeLink = activeDoc.createElement('a');
  noticeLink.href = `./docs/notices/${blueprint.noticeHtmlId}.html?theme=${safeTheme}`;
  noticeLink.target = '_blank';
  noticeLink.rel = 'noopener noreferrer';
  noticeLink.className = 'cami-template-notice-link';
  noticeLink.textContent = openFullTxt !== openFullKey
    ? openFullTxt
    : i18n.t('template.notice_default_open_full');
  linkWrap.appendChild(noticeLink);
  container.appendChild(linkWrap);

  const dismissWrap = activeDoc.createElement('label');
  dismissWrap.className = 'cami-template-notice-dismiss';

  const checkbox = activeDoc.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.setAttribute('type', 'checkbox');
  checkbox.className = 'cami-template-notice-checkbox';
  dismissWrap.appendChild(checkbox);

  const dismissKey = `${tplPrefix}.notice_dont_show_again`;
  const dismissTxt = i18n.t(dismissKey);
  const dismissText = activeDoc.createElement('span');
  dismissText.className = 'cami-template-notice-dismiss-text';
  dismissText.textContent = dismissTxt !== dismissKey
    ? dismissTxt
    : i18n.t('template.notice_default_dont_show_again');
  dismissWrap.appendChild(dismissText);
  container.appendChild(dismissWrap);

  const footer = activeDoc.createElement('div');
  footer.className = 'cami-template-notice-footer';

  const titleKey = `${tplPrefix}.notice_title`;
  const translatedTitle = i18n.t(titleKey);
  const title = translatedTitle !== titleKey ? translatedTitle : i18n.t(blueprint.titleKey);

  let modal!: ModalController;
  const confirmBtn = createButton({
    doc: activeDoc,
    label: i18n.t('action.close'),
    variant: 'primary',
    onClick: () => void modal.close('programmatic'),
  });
  confirmBtn.mount(footer);

  modal = createModal({
    title,
    content: container,
    footer,
    doc: activeDoc,
    stack: opts.stack,
    toneId: blueprint.defaultToneId,
    onClose: () => {
      confirmBtn.unmount();
      if (checkbox.checked) {
        void opts.onDismissTemplateNotice?.(blueprint.templateId);
      }
    },
  });

  modal.open();
  return modal;
}
