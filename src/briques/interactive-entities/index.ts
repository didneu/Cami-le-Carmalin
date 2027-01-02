/**
 * @file src/briques/interactive-entities/index.ts
 * @description 12ᵉ Brique transverse `alwaysActive` (`interactive-entities`) :
 *   heuristique 6 langues lecture seule uniquement, actions typées en édition, `vCard 3.0`,
 *   garde `vault_scope` Fail-Closed + nettoyage presse-papiers, Contact Picker Android
 *   et anti-doublon Annuaire via `QueryBus`/`CommandBus` (`0` import croisé).
 */

import type { SupportedLocale, UUIDv7 } from '../../contracts/core.ts';
import type {
  BriqueMountContext,
  BriquePlugin,
  BriqueTransferPreparationResult,
  BriqueUsageReport,
} from '../../contracts/plugins.ts';
import type {
  DetectedInteractiveEntity,
  InteractiveEntityKind,
  MapProviderId,
  SharePlatform,
  VCardContactInput,
} from '../../contracts/shareAndEntities.ts';
import type { CanonicalRecord, CanonicalSpace } from '../../contracts/store.ts';
import type { I18nContract } from '../../contracts/workers.ts';
import {
  buildMapUri,
  detectInteractiveEntities,
  validateSafeActionUri,
} from '../../compute/interactiveEntitiesDetector.ts';
import { i18n as defaultI18n } from '../../i18n/i18n.ts';
import { resolveDoc } from '../../ui-kit/domUtils.ts';
import {
  renderEntityActionChips,
  type BlobUrlApiLike,
  type ClipboardApiLike,
  type EntityActionChipsHandle,
} from './entityActionChips.ts';
import {
  addContactToDirectory,
  extractDigits,
  isContactPickerSupported,
  isPlainObject,
  pickContactFromDevice,
  type AddToDirectoryResult,
  type ContactPickerNavigatorLike,
  type PickedContact,
} from './entityDirectoryHelpers.ts';

export {
  buildEntityActionLinks,
  createVCardExportController,
  renderEntityActionChips,
  sanitizeVCardFilename,
} from './entityActionChips.ts';
export type {
  BlobUrlApiLike,
  ClipboardApiLike,
  EntityActionChipsHandle,
  EntityActionChipsOptions,
  EntityActionLinkDescriptor,
  VCardExportController,
} from './entityActionChips.ts';
export {
  addContactToDirectory,
  findDirectoryDuplicates,
  isContactPickerSupported,
  pickContactFromDevice,
} from './entityDirectoryHelpers.ts';
export type {
  AddToDirectoryResult,
  ContactPickerNavigatorLike,
  DirectoryContactCandidate,
  PickedContact,
} from './entityDirectoryHelpers.ts';

export interface TypedEntityFieldInput {
  readonly kind: InteractiveEntityKind;
  readonly value: string;
  readonly label?: string;
}

export interface InteractiveEntitiesMountContext extends BriqueMountContext<HTMLElement> {
  readonly mode?: 'read' | 'edit';
  readonly sourceText?: string;
  readonly sourceElement?: HTMLElement | null;
  readonly typedFields?: readonly TypedEntityFieldInput[];
  readonly record?: CanonicalRecord | null;
  readonly isVaultScoped?: boolean;
  readonly lockedVaultScopes?: readonly string[];
  readonly heuristicEnabled?: boolean;
  readonly mapProvider?: MapProviderId;
  readonly locale?: SupportedLocale;
  readonly platform?: SharePlatform;
  readonly smsBody?: string;
  readonly contactName?: string;
  readonly vcardContact?: VCardContactInput;
  readonly showContactPicker?: boolean;
  readonly triggerElement?: HTMLElement | null;
  readonly doc?: Document;
  readonly i18n?: I18nContract;
  readonly navigatorRef?: ContactPickerNavigatorLike | null;
  readonly urlApi?: BlobUrlApiLike;
  readonly clipboard?: ClipboardApiLike | null;
  readonly onCopy?: (value: string, ok: boolean) => void;
  readonly onVCardExport?: (blobUrl: string, filename: string) => void;
  readonly onAddToDirectory?: (result: AddToDirectoryResult) => void;
  readonly onPickContact?: (contact: PickedContact) => void;
  readonly onDismiss?: () => void;
}

export interface InteractiveEntitiesBriquePlugin extends BriquePlugin<HTMLElement> {
  readonly briqueId: 'interactive-entities';
  mount(ctx: InteractiveEntitiesMountContext): void;
  unmount(container?: HTMLElement): void;
  /** Point d'entrée préparé pour le futur hook de verrouillage coffre (`E.6`). */
  clearClipboardOnVaultLock: typeof clearClipboardOnVaultLock;
}

interface MountedSession {
  readonly container: HTMLElement;
  readonly handle: EntityActionChipsHandle;
  readonly cleanupSignal: () => void;
}

const activeSessions = new Map<HTMLElement, MountedSession>();
const SKIP_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'SCRIPT', 'STYLE']);

/** Garde unique Fail-Closed pour toute portée coffre-fort (`vault_scope`). */
export function isInteractiveEntitiesVaultScoped(input: {
  readonly explicitVaultScoped?: boolean;
  readonly space?: CanonicalSpace | null;
  readonly record?: CanonicalRecord | null;
}): boolean {
  if (input.explicitVaultScoped === true) return true;
  const recScope = input.record?.vaultScope;
  if (typeof recScope === 'string' && recScope.trim().length > 0) return true;
  const payload = input.space?.payload;
  if (payload) {
    if (typeof payload.vaultScope === 'string' && payload.vaultScope.trim().length > 0) {
      return true;
    }
    if (isPlainObject(payload.vault_keys) || isPlainObject(payload.vaultKeys)) return true;
  }
  return false;
}

/** Nettoyage best-effort presse-papiers au verrouillage du coffre si `doc.hasFocus()`. */
export async function clearClipboardOnVaultLock(options?: {
  readonly doc?: Document | null;
  readonly clipboard?: ClipboardApiLike | null;
  readonly onCleared?: () => void;
}): Promise<boolean> {
  const doc = options?.doc ?? (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.hasFocus !== 'function' || !doc.hasFocus()) return false;

  const clip =
    options?.clipboard !== undefined
      ? options.clipboard
      : typeof navigator !== 'undefined'
        ? (navigator as Navigator & { clipboard?: ClipboardApiLike }).clipboard ?? null
        : null;
  if (!clip || typeof clip.writeText !== 'function') return false;

  try {
    await clip.writeText('');
    options?.onCleared?.();
    return true;
  } catch {
    return false;
  }
}

/** Extrait le texte lisible d'un nœud DOM en ignorant `<input>`, `<textarea>`, `contenteditable`. */
export function extractReadableTextWithoutFormControls(root: HTMLElement | null | undefined): string {
  if (!root) return '';
  const parts: string[] = [];
  const stack: Node[] = [root];
  let visited = 0;

  while (stack.length > 0 && visited < 2_000) {
    const node = stack.pop();
    if (!node) continue;
    visited += 1;
    if (node.nodeType === 3) {
      const text = node.textContent ?? '';
      if (text.trim().length > 0) parts.push(text);
      continue;
    }
    if (node.nodeType === 1) {
      const el = node as HTMLElement;
      const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
      if (SKIP_TAGS.has(tag)) continue;
      const ce = typeof el.getAttribute === 'function' ? el.getAttribute('contenteditable') : null;
      if (ce === '' || ce === 'true' || ce === 'plaintext-only') continue;
    }
    for (let i = node.childNodes.length - 1; i >= 0; i -= 1) {
      stack.push(node.childNodes[i]);
    }
  }
  return parts.join(' ');
}

/** Construit les entités à partir des seuls champs typés explicites (`source: 'typed_field'`). */
export function buildEntitiesFromTypedFields(
  fields: readonly TypedEntityFieldInput[] | undefined,
  options: { readonly isVaultScoped: boolean; readonly mapProvider?: MapProviderId }
): DetectedInteractiveEntity[] {
  if (!fields || fields.length === 0 || options.isVaultScoped) return [];
  const out: DetectedInteractiveEntity[] = [];
  const safe = { isVaultScoped: false };

  for (let i = 0; i < fields.length; i += 1) {
    const f = fields[i];
    const raw = typeof f.value === 'string' ? f.value.trim() : '';
    if (!raw) continue;

    let normalized = raw;
    let actionUri: string | null = null;
    if (f.kind === 'url') {
      normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      actionUri = validateSafeActionUri(normalized, safe);
    } else if (f.kind === 'email') {
      normalized = raw.toLowerCase();
      actionUri = validateSafeActionUri(`mailto:${normalized}`, safe);
    } else if (f.kind === 'phone') {
      const d = extractDigits(raw);
      normalized = raw.startsWith('+') ? `+${d}` : d;
      actionUri = d.length > 0 ? validateSafeActionUri(`tel:${normalized}`, safe) : null;
    } else if (f.kind === 'address') {
      actionUri = buildMapUri(raw, options.mapProvider ?? 'openstreetmap', safe);
    }

    if (!actionUri) continue;
    out.push({
      id: `typed:${f.kind}:${i}`,
      kind: f.kind,
      raw,
      normalized,
      actionUri,
      startIndex: 0,
      endIndex: raw.length,
      source: 'typed_field',
    });
  }
  return out;
}

function destroySession(s: MountedSession): void {
  activeSessions.delete(s.container);
  s.cleanupSignal();
  s.handle.dispose();
}

function unmountEntities(container?: HTMLElement): void {
  if (container) {
    const existing = activeSessions.get(container);
    if (existing) destroySession(existing);
    return;
  }
  for (const s of Array.from(activeSessions.values())) destroySession(s);
}

function mountEntities(ctx: InteractiveEntitiesMountContext): void {
  unmountEntities(ctx.container);
  if (ctx.signal?.aborted) return;

  const doc = resolveDoc(ctx.doc ?? ctx.container.ownerDocument ?? undefined, 'interactiveEntities');
  const isVaultScoped = isInteractiveEntitiesVaultScoped({
    explicitVaultScoped: ctx.isVaultScoped,
    space: ctx.space,
    record: ctx.record,
  });
  const mode = ctx.mode ?? 'read';
  const mapProvider = ctx.mapProvider ?? 'openstreetmap';
  const typed = buildEntitiesFromTypedFields(ctx.typedFields, { isVaultScoped, mapProvider });
  let heuristic: DetectedInteractiveEntity[] = [];

  if (!isVaultScoped && mode === 'read' && ctx.heuristicEnabled !== false) {
    const text =
      typeof ctx.sourceText === 'string'
        ? ctx.sourceText
        : extractReadableTextWithoutFormControls(ctx.sourceElement);
    if (text.trim().length > 0) {
      heuristic = detectInteractiveEntities(text, {
        isVaultScoped: false,
        enabled: true,
        mapProvider,
        locale: ctx.locale,
      });
    }
  }

  const pickerOk = isContactPickerSupported(ctx.navigatorRef);
  const wantPicker = ctx.showContactPicker === true;
  const handle = renderEntityActionChips(
    ctx.container,
    mode === 'edit' ? typed : [...typed, ...heuristic],
    {
      isVaultScoped,
      readOnly: ctx.readOnly,
      mapProvider,
      platform: ctx.platform,
      smsBody: ctx.smsBody,
      contactName: ctx.contactName ?? ctx.record?.title,
      vcardContact: ctx.vcardContact,
      showContactPicker: wantPicker && pickerOk,
      showContactPickerUnavailableNote: wantPicker && !pickerOk,
      triggerElement: ctx.triggerElement,
      doc,
      i18n: ctx.i18n ?? defaultI18n,
      urlApi: ctx.urlApi,
      clipboard: ctx.clipboard ?? ctx.navigatorRef?.clipboard,
      signal: ctx.signal,
      onCopy: ctx.onCopy,
      onVCardExport: ctx.onVCardExport,
      onDismiss: ctx.onDismiss,
      onAddToDirectory:
        !ctx.readOnly && !isVaultScoped && ctx.queryBus && ctx.commandBus
          ? async (contact) => {
              const res = await addContactToDirectory({
                queryBus: ctx.queryBus,
                commandBus: ctx.commandBus,
                readOnly: ctx.readOnly,
                isVaultScoped,
                candidate: {
                  fullName: contact.fullName,
                  email: contact.emails?.[0],
                  phone: contact.phones?.[0],
                  website: contact.urls?.[0],
                  address: contact.addresses?.[0],
                },
              });
              ctx.onAddToDirectory?.(res);
            }
          : undefined,
      onPickContact:
        !ctx.readOnly && !isVaultScoped && pickerOk
          ? async () => {
              const picked = await pickContactFromDevice(ctx.navigatorRef);
              if (picked) ctx.onPickContact?.(picked);
            }
          : undefined,
    }
  );

  const onAbort = (): void => destroySession(session);
  ctx.signal?.addEventListener('abort', onAbort, { once: true });
  const session: MountedSession = {
    container: ctx.container,
    handle,
    cleanupSignal: () => ctx.signal?.removeEventListener('abort', onAbort),
  };
  activeSessions.set(ctx.container, session);
}

/** 12ᵉ brique transverse `alwaysActive` (`interactive-entities`). */
export const interactiveEntitiesBriquePlugin: InteractiveEntitiesBriquePlugin = {
  id: 'interactive-entities',
  briqueId: 'interactive-entities',
  labelKey: 'brique.interactive_entities.label',
  descriptionKey: 'entities.chips_label',
  iconId: '13B',
  alwaysActive: true,
  allowMultipleInstances: false,
  mount: mountEntities,
  unmount: unmountEntities,
  clearClipboardOnVaultLock,
  detecterUsageDansDonnees(): BriqueUsageReport | null {
    return null;
  },
  preparerDestinationAvantTransfert(): BriqueTransferPreparationResult {
    return { nextSpacePatch: {}, addedReferenceCount: 0 };
  },
  async purgeZeroTrace(_carnetId: UUIDv7): Promise<void> {
    // Brique `alwaysActive` : no-op strict Fail-Closed.
  },
};

export default interactiveEntitiesBriquePlugin;
