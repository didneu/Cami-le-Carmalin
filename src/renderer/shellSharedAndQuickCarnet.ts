/**
 * @file src/renderer/shellSharedAndQuickCarnet.ts
 * @description Flux de Modale 4 (listes et annuaires partagés) et dialogue de création
 *   rapide de Carnet `#1` extrait de `shellModalsBridge.ts` (0 multi-instructions).
 */

import type { JsonObject, UUIDv7 } from '../contracts/core.ts';
import type { CommandExecutionResult } from '../contracts/commands.ts';
import type { CarnetAccessRule } from '../contracts/extensibility.ts';
import type { CanonicalLink, CanonicalRecord, CanonicalSpace } from '../contracts/store.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { generateUuidV7 } from '../compute/uuidv7.ts';
import type { CommandBus } from '../kernel/commandBus.ts';
import type { QueryBus, UiActionBus } from '../kernel/queryAndUiBus.ts';
import type { UserContext } from '../kernel/userContext.ts';
import { createButton, type ButtonController } from '../ui-kit/button.ts';
import { createField } from '../ui-kit/field.ts';
import { createModal, type ModalController } from '../ui-kit/modal.ts';
import type { NavigationOverlayStack } from '../ui-kit/modalStack.ts';
import {
  openSharedCatalogsModal,
  type LegalEntityRecord,
  type PhysicalPersonRecord,
} from '../ui-kit/modalsCarnetAndShared.ts';
import { buildFallbackCarnetSpace } from './shellCarnetSettingsMapper.ts';
import { isPlainObject, SHARED_CATALOG_LISTS_ID } from './shellDevicePrefsMapper.ts';
import { createCarnetFromBlueprint, loadTemplateBlueprint } from './templateRegistry.ts';

export const DEFAULT_CARNET_TEMPLATE_ID = '01-carnet-echeances';

function makeSharedRecord(
  kind: 'person_physical' | 'person_legal',
  title: string,
  facet: JsonObject,
  actorId: UUIDv7 | null,
  ts: number
): CanonicalRecord {
  return {
    id: generateUuidV7(ts),
    ownerCarnetId: null,
    parentId: null,
    kind,
    rankKey: 'n',
    title,
    timeMode: 'none',
    startLocal: null,
    endLocal: null,
    startTz: null,
    endTz: null,
    startUtcMs: null,
    endUtcMs: null,
    dueLocal: null,
    dueUtcMs: null,
    reminders: [],
    statusCode: 'active',
    priorityCode: 'normale',
    facets: { annuaire: facet },
    fieldHlc: {},
    vaultScope: null,
    encryptedPayload: null,
    schemaVersion: 1,
    createdBy: actorId,
    updatedBy: actorId,
    createdAtMs: ts,
    updatedAtMs: ts,
    hlcUpdated: '',
    archivedAtMs: null,
    archivePackId: null,
    sealedHash: null,
    recurrenceOriginKey: null,
    trashedAtMs: null,
    deletedAt: null,
  };
}

export interface OpenSharedCatalogsBridgeParams {
  readonly queryBus: QueryBus;
  readonly commandBus: CommandBus;
  readonly userContext: UserContext;
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly pushBlockedIfFailed: (res: CommandExecutionResult) => boolean;
  readonly track: (m: ModalController) => ModalController;
  readonly untrack: (m: ModalController | null) => void;
}

export async function openSharedCatalogsBridgeModal(
  params: OpenSharedCatalogsBridgeParams
): Promise<ModalController> {
  const { queryBus, commandBus, userContext, doc, stack, i18nSvc, nowFn } = params;
  const [ppPage, plPage, listsSpace] = await Promise.all([
    queryBus.queryRecords({ ownerCarnetId: null, kind: 'person_physical', limit: 80, offset: 0 }),
    queryBus.queryRecords({ ownerCarnetId: null, kind: 'person_legal', limit: 80, offset: 0 }),
    queryBus.getSpace(SHARED_CATALOG_LISTS_ID),
  ]);
  const physicalPersons: PhysicalPersonRecord[] = await Promise.all(
    ppPage.page.items.map(async (r) => {
      const links = await queryBus.queryLinks({
        recordId: r.id,
        direction: 'outgoing',
        relationType: 'affiliation',
        scopeCarnetId: null,
      });
      const facet = isPlainObject(r.facets?.annuaire)
        ? (r.facets.annuaire as PhysicalPersonRecord['facet'])
        : { firstName: r.title };
      return { id: r.id, facet, affiliatedEntityIds: links.map((l) => l.targetId) };
    })
  );
  const legalEntities: LegalEntityRecord[] = plPage.page.items.map((r) => ({
    id: r.id,
    facet: isPlainObject(r.facets?.annuaire)
      ? (r.facets.annuaire as LegalEntityRecord['facet'])
      : { legalName: r.title },
  }));
  const rawCats = Array.isArray(listsSpace?.payload?.carnetCategories)
    ? listsSpace.payload.carnetCategories
    : [];
  const rawIcs = Array.isArray(listsSpace?.payload?.icsRecipients)
    ? listsSpace.payload.icsRecipients
    : [];
  const actorId = userContext.getActiveUser()?.userId ?? null;
  let modalRef: ModalController | null = null;
  modalRef = params.track(
    openSharedCatalogsModal({
      catalogs: {
        physicalPersons,
        legalEntities,
        carnetCategories: rawCats.filter((v): v is string => typeof v === 'string'),
        icsRecipients: rawIcs.filter((v): v is string => typeof v === 'string'),
      },
      doc,
      stack,
      i18n: i18nSvc,
      onClose: () => {
        params.untrack(modalRef);
      },
      onAddPhysicalPerson: async (facet, affiliatedIds) => {
        const title =
          `${facet.firstName ?? ''} ${facet.lastName ?? ''}`.trim() || i18nSvc.t('modal4.unnamed');
        const rec = makeSharedRecord(
          'person_physical',
          title,
          { ...facet } as unknown as JsonObject,
          actorId,
          nowFn()
        );
        const res = await commandBus.dispatch({
          kind: 'record.create',
          targetCarnetId: null,
          record: rec,
        });
        if (params.pushBlockedIfFailed(res) || !res.ok || res.affectedIds.length === 0) return;
        const persistedId = res.affectedIds[0] || rec.id;
        for (const targetId of affiliatedIds) {
          const link: CanonicalLink = {
            id: generateUuidV7(nowFn()),
            scopeCarnetId: null,
            sourceId: persistedId,
            targetId,
            relationType: 'affiliation',
            meta: { roles: [] },
            schemaVersion: 1,
            hlcUpdated: '',
            deletedAt: null,
          };
          await commandBus.dispatch({ kind: 'link.upsert', targetCarnetId: null, link });
        }
        return persistedId;
      },
      onAddLegalEntity: async (facet) => {
        const title = facet.legalName?.trim() || i18nSvc.t('modal4.default_entity');
        const rec = makeSharedRecord(
          'person_legal',
          title,
          { ...facet } as unknown as JsonObject,
          actorId,
          nowFn()
        );
        const res = await commandBus.dispatch({
          kind: 'record.create',
          targetCarnetId: null,
          record: rec,
        });
        if (params.pushBlockedIfFailed(res) || !res.ok || res.affectedIds.length === 0) return;
        return res.affectedIds[0] || rec.id;
      },
      onUpdateSharedLists: async (next) => {
        const mergedLists: JsonObject = {
          ...(isPlainObject(listsSpace?.payload) ? listsSpace.payload : {}),
          carnetCategories: next.carnetCategories,
          icsRecipients: next.icsRecipients,
        };
        params.pushBlockedIfFailed(
          await commandBus.dispatch({
            kind: 'space.upsert',
            space: {
              id: SHARED_CATALOG_LISTS_ID,
              kind: 'shared_catalog',
              name: 'Shared Catalog Lists',
              templateId: null,
              payload: mergedLists,
              fieldHlc: {},
              schemaVersion: 1,
              hlcUpdated: '',
              deletedAt: null,
            },
          })
        );
      },
    })
  );
  return modalRef;
}

export interface QuickCarnetPromptParams {
  readonly doc: Document;
  readonly stack: NavigationOverlayStack;
  readonly i18nSvc: I18nContract;
  readonly onCreateDirect: (name: string) => Promise<CanonicalSpace | null>;
  readonly track: (m: ModalController) => ModalController;
  readonly untrack: (m: ModalController | null) => void;
}

export function openQuickCarnetDialog(
  params: QuickCarnetPromptParams
): Promise<CanonicalSpace | null> {
  const { doc, stack, i18nSvc } = params;
  return new Promise<CanonicalSpace | null>((resolve) => {
    let resolved = false;
    const done = (sp: CanonicalSpace | null): void => {
      if (!resolved) {
        resolved = true;
        resolve(sp);
      }
    };
    const content = doc.createElement('div') as HTMLDivElement;
    content.className = 'cami-modal-form';
    const footer = doc.createElement('div') as HTMLDivElement;
    footer.className = 'cami-modal-actions';
    const nameField = createField({
      name: 'quick_carnet_name',
      label: i18nSvc.t('modal3.carnet_name'),
      value: i18nSvc.t('workspace.default_carnet_name'),
      required: true,
      doc,
      onChange: () => nameField.setError(null),
    });
    nameField.mount(content);
    const btns: ButtonController[] = [];
    const submit = async (): Promise<void> => {
      const val = String(nameField.getValue()).trim();
      if (!val) {
        nameField.setError(i18nSvc.t('field.required_error'));
        return;
      }
      const created = await params.onCreateDirect(val);
      await modal.close('programmatic');
      done(created);
    };
    const cancelB = createButton({
      label: i18nSvc.t('action.cancel'),
      variant: 'neutral',
      doc,
      onClick: () => void modal.close('close_button'),
    });
    const saveB = createButton({
      label: i18nSvc.t('action.save'),
      variant: 'primary',
      doc,
      onClick: () => void submit(),
    });
    saveB.element.setAttribute('data-action', 'create-quick-carnet-save');
    cancelB.mount(footer);
    saveB.mount(footer);
    btns.push(cancelB, saveB);
    const modal = createModal({
      id: 'cami-modal-quick-carnet',
      title: i18nSvc.t('workspace.quick_carnet_title'),
      content,
      footer,
      isFormModal: true,
      isDirty: () => false,
      onSaveShortcut: () => void submit(),
      doc,
      stack,
      onClose: () => {
        params.untrack(modal);
        nameField.unmount();
        for (const b of btns) b.unmount();
        done(null);
      },
    });
    modal.open();
    params.track(modal);
  });
}

export interface CreateQuickCarnetParams {
  readonly rawName?: string;
  readonly isDisposed: () => boolean;
  readonly userContext: UserContext;
  readonly commandBus: CommandBus;
  readonly uiActionBus: UiActionBus;
  readonly i18nSvc: I18nContract;
  readonly nowFn: () => number;
  readonly pushBlockedIfFailed: (res: CommandExecutionResult) => boolean;
}

export async function createQuickCarnetWithBlueprint(
  params: CreateQuickCarnetParams
): Promise<CanonicalSpace | null> {
  if (params.isDisposed()) return null;
  if (params.rawName !== undefined && params.rawName.trim().length === 0) return null;
  const ownerUserId = params.userContext.getActiveUser()?.userId ?? null;
  const name = params.rawName?.trim() || params.i18nSvc.t('workspace.default_carnet_name');
  const access: CarnetAccessRule = { visibility: 'private', ownerUserId, acl: {} };
  const blueprint = await loadTemplateBlueprint(DEFAULT_CARNET_TEMPLATE_ID);
  if (params.isDisposed()) return null;
  let space: CanonicalSpace;
  if (blueprint) {
    const created = createCarnetFromBlueprint(blueprint, {
      name,
      generateUuid: () => generateUuidV7(params.nowFn()),
      access,
    });
    space = {
      id: created.spaceId,
      kind: 'carnet',
      name: created.name,
      templateId: created.templateId,
      payload: created.payload,
      fieldHlc: {},
      schemaVersion: 1,
      hlcUpdated: '',
      deletedAt: null,
    };
  } else {
    space = buildFallbackCarnetSpace(name, access, params.nowFn());
  }
  const res = await params.commandBus.dispatch({
    kind: 'space.upsert',
    targetCarnetId: space.id,
    space,
  });
  if (params.pushBlockedIfFailed(res)) return null;
  await params.uiActionBus.dispatchUiAction({ kind: 'open_carnet', carnetId: space.id });
  return space;
}
