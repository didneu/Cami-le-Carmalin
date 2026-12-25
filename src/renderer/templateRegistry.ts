/**
 * @file src/renderer/templateRegistry.ts
 * @description Registre déclaratif et constructeur de Carnets à partir de manifestes d'archétypes
 *   conforme F.1–F.4, Option M1 et ARCHITECTURE_TECHNIQUE §12.2.
 *   Découplé de tout import statique vers src/templates/ pour respecter le graphe DAG v2.
 */

import type {
  CarnetToneId, JsonObject, JsonValue, TimeMode, UUIDv7,
} from '../contracts/core.ts';
import type { CarnetAccessRule, FieldDefinition } from '../contracts/extensibility.ts';
import type { CarnetBlueprint } from '../contracts/plugins.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import { isMultiInstanceBrique, buildBriqueInstanceKey } from '../compute/moduleKeyUtils.ts';
import { i18n } from '../i18n/i18n.ts';
import { createModal, type ModalController } from '../ui-kit/modal.ts';
import { resolveDoc } from '../ui-kit/domUtils.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';

export type TemplateBlueprintLoader = () => Promise<CarnetBlueprint>;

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
  readonly onDismissTemplateNotice?: (templateId: string) => void | Promise<void>;
  readonly currentTheme?: string;
  readonly doc?: Document;
  readonly stack?: NavigationOverlayStack;
}

const templateLoaders = new Map<string, TemplateBlueprintLoader>();
const cachedBlueprints = new Map<string, CarnetBlueprint>();

const NOTICE_HTML_ID_REGEX = /^[a-z0-9-]+$/;
const ALLOWED_THEMES: ReadonlySet<string> = new Set(['dark', 'forest', 'light', 'leger']);

/**
 * Enregistre un chargeur paresseux pour un manifeste de template donné.
 */
export function registerTemplateLoader(
  templateId: string,
  loader: TemplateBlueprintLoader
): void {
  templateLoaders.set(templateId, loader);
}

/**
 * Enregistre directement un blueprint en mémoire (synchrone / préchargé).
 */
export function registerTemplateBlueprint(blueprint: CarnetBlueprint): void {
  cachedBlueprints.set(blueprint.templateId, blueprint);
}

/**
 * Charge un blueprint par son identifiant (cache mémoire ou chargeur paresseux).
 */
export async function loadTemplateBlueprint(
  templateId: string
): Promise<CarnetBlueprint | null> {
  const cached = cachedBlueprints.get(templateId);
  if (cached) {
    return cached;
  }
  const loader = templateLoaders.get(templateId);
  if (!loader) {
    return null;
  }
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

/**
 * Liste l'ensemble des identifiants de modèles enregistrés (statiques et paresseux).
 */
export function listRegisteredTemplateIds(): string[] {
  const allIds = new Set<string>([
    ...cachedBlueprints.keys(),
    ...templateLoaders.keys(),
  ]);
  return Array.from(allIds).sort();
}

/**
 * Réinitialise le registre des templates (utile pour l'isolation des tests unitaires).
 */
export function clearTemplateRegistry(): void {
  templateLoaders.clear();
  cachedBlueprints.clear();
}

/**
 * Fonction pure instanciant un Carnet prêt pour `spaces` à partir d'un blueprint.
 * Convertit automatiquement toute brique multi-instance en clé Option M1 (`<id>:<uuid>`).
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
      const instanceKey = buildBriqueInstanceKey(moduleKey, uuidGen());
      instanceKeys.push(instanceKey);
    } else {
      instanceKeys.push(moduleKey);
    }
  }

  const customFields = opts.customFields ?? blueprint.defaultFields ?? [];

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
    defaultPriority: blueprint.defaultPriority ?? 'normale',
    hideCompletedByDefault: blueprint.hideCompletedByDefault ?? true,
    hideArchivableByDefault: blueprint.hideArchivableByDefault ?? true,
    hideRecurrencesByDefault: blueprint.hideRecurrencesByDefault ?? false,
    noticeHtmlId: blueprint.noticeHtmlId,
    schemaVersion: blueprint.schemaVersion ?? 1,
    access: (opts.access ?? 'local_private') as unknown as JsonValue,
    customFields: customFields as unknown as JsonValue[],
    tables: blueprint.tables ? Array.from(blueprint.tables) as unknown as JsonValue[] : [],
    savedViews: [],
    trashPolicy: { retentionDays: 30, autoPurge: true },
    archivePolicy: { autoArchiveAfterDays: 90, includeInGlobalSearch: true },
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
 * Modale DOM pur de 1re ouverture affichant la notice du modèle si non masquée.
 */
export function openTemplateFirstOpenNoticeModal(
  opts: OpenTemplateNoticeModalOptions
): ModalController | null {
  const { blueprint, userProfile } = opts;

  if (userProfile?.dismissedTemplateNotices?.includes(blueprint.templateId)) {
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

  const tplPrefix = `template.${blueprint.templateId.slice(0, 2)}`;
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

  const confirmBtn = activeDoc.createElement('button');
  confirmBtn.type = 'button';
  confirmBtn.className = 'cami-btn cami-btn--primary';
  confirmBtn.textContent = i18n.t('action.close');
  footer.appendChild(confirmBtn);

  const titleKey = `${tplPrefix}.notice_title`;
  const translatedTitle = i18n.t(titleKey);
  const title = translatedTitle !== titleKey ? translatedTitle : i18n.t(blueprint.titleKey);

  const modal = createModal({
    title,
    content: container,
    footer,
    doc: activeDoc,
    stack: opts.stack,
    toneId: blueprint.defaultToneId,
    onClose: () => {
      if (checkbox.checked) {
        void opts.onDismissTemplateNotice?.(blueprint.templateId);
      }
    },
  });

  confirmBtn.addEventListener('click', () => {
    void modal.close('programmatic');
  });

  modal.open();
  return modal;
}
