/**
 * @file src/ui-kit/modalCarnetConfigTabs.ts
 * @description Onglet 4 de la Modale 3 : statuts personnalisés, priorités personnalisées
 *   (conditionnelles sur `'priorites'`) et Brique A Planification & Capacité
 *   (`<= 360` l., `< 20 Ko`, 0 multi-instructions).
 */

import type { CarnetToneId, PriorityCode } from '../contracts/core.ts';
import type { BriqueConfigTabDescriptor, BriqueMountContext } from '../contracts/plugins.ts';
import { createBadge, type BadgeController } from './badge.ts';
import type { ButtonController } from './button.ts';
import { clampInt, mkEl } from './domUtils.ts';
import type { FieldController } from './field.ts';
import {
  addKitButton,
  LOCKED_PRIORITIES,
  mountKitField,
  nextConfigId,
  SYSTEM_STATUSES,
  TONE_IDS,
  type CarnetCapacityConfig,
  type CarnetDraftAccess,
} from './modalCarnetTypes.ts';

export interface StatusAndCapacityHandle {
  mountTab4(panel: HTMLElement, moduleSection: HTMLElement): void;
  refreshConditionalSections(): void;
  dispose(): void;
}

export interface StatusAndCapacityParams extends CarnetDraftAccess {
  readonly briqueConfigDescriptors?: readonly BriqueConfigTabDescriptor<HTMLElement>[];
  readonly createMountContext?: (container: HTMLElement) => BriqueMountContext<HTMLElement>;
}

const ALL_PRIORITY_CODES: readonly PriorityCode[] = [...LOCKED_PRIORITIES, 'critique'];

function defaultCapacity(raw?: CarnetCapacityConfig): CarnetCapacityConfig {
  return {
    workingDays: raw?.workingDays ? [...raw.workingDays] : [1, 2, 3, 4, 5],
    nonWorkingDates: raw?.nonWorkingDates ? [...raw.nonWorkingDates] : [],
    maxItemsPerDay: raw?.maxItemsPerDay ?? 5,
    maxMinutesPerDay: raw?.maxMinutesPerDay ?? null,
    autoReportOverdueToToday: raw?.autoReportOverdueToToday ?? false,
    auto_report_respecter_capacite_jour: raw?.auto_report_respecter_capacite_jour ?? true,
  };
}

function unmountGroup(fs: FieldController[], bs: ButtonController[], bgs: BadgeController[]): void {
  for (const f of fs.splice(0)) f.unmount();
  for (const b of bs.splice(0)) b.unmount();
  for (const bg of bgs.splice(0)) bg.unmount();
}

export function createStatusAndCapacityController(params: StatusAndCapacityParams): StatusAndCapacityHandle {
  const { doc, t, getDraft, updateDraft } = params;
  const cleanups: Array<() => void> = [];
  let p4Host: HTMLElement | null = null;
  let prioState: { el: HTMLElement; dispose: () => void } | null = null;
  let capState: { el: HTMLElement; dispose: () => void } | null = null;
  const dynamicSections = new Map<string, HTMLElement>();

  const buildBadgeCatalogSection = (spec: {
    readonly attr: string;
    readonly title: string;
    readonly hint: string;
    readonly lockedAttr: string;
    readonly listAttr: string;
    readonly empty: string;
    readonly rowAttr: string;
    readonly rmAction: string;
    readonly rmAttr: string;
    readonly addAction: string;
    readonly lblName: string;
    readonly lblKey: string;
    readonly phKey: string;
    readonly toneName: string;
    readonly toneKey: string;
    readonly addKey: string;
    readonly errEmpty: string;
    readonly errDup: string;
    readonly withBase: boolean;
    readonly getItems: () => readonly {
      readonly id: string;
      readonly label: string;
      readonly display: string;
      readonly toneId: CarnetToneId;
    }[];
    readonly mountLocked: (host: HTMLElement, badges: BadgeController[]) => void;
    readonly reserved: () => Set<string>;
    readonly onAdd: (label: string, toneId: CarnetToneId, baseCode: PriorityCode) => void;
    readonly onRemove: (id: string) => void;
  }): { el: HTMLElement; dispose: () => void } => {
    const sec = mkEl(doc, 'section', 'cami-config-block');
    sec.setAttribute(spec.attr, 'true');
    sec.appendChild(mkEl(doc, 'h4', 'cami-config-block-title', t.t(spec.title)));
    sec.appendChild(mkEl(doc, 'p', 'cami-config-hint', t.t(spec.hint)));
    const lockedBgs: BadgeController[] = [];
    const listBgs: BadgeController[] = [];
    const listBtns: ButtonController[] = [];
    const formFlds: FieldController[] = [];
    const formBtns: ButtonController[] = [];
    const lockedHost = mkEl(doc, 'div', spec.withBase ? 'cami-config-badge-row' : 'cami-status-locked-list');
    lockedHost.setAttribute(spec.lockedAttr, 'true');
    spec.mountLocked(lockedHost, lockedBgs);
    sec.appendChild(lockedHost);

    const listEl = mkEl(doc, 'ul', 'cami-config-items-list');
    listEl.setAttribute(spec.listAttr, 'true');
    const renderItems = (): void => {
      unmountGroup([], listBtns, listBgs);
      listEl.replaceChildren();
      const items = spec.getItems();
      if (items.length === 0) {
        listEl.appendChild(mkEl(doc, 'li', 'cami-config-hint', t.t(spec.empty)));
        return;
      }
      for (const item of items) {
        const li = mkEl(doc, 'li', 'cami-config-item-row');
        li.setAttribute(spec.rowAttr, item.id);
        const bg = createBadge({ kind: 'state', label: item.display, toneId: item.toneId, doc });
        bg.mount(li);
        listBgs.push(bg);
        addKitButton(doc, li, listBtns, {
          label: t.t('action.remove'),
          variant: 'neutral',
          ariaLabel: t.t('modal3.remove_item_aria', { label: item.label }),
          onClick: () => {
            spec.onRemove(item.id);
            renderItems();
          },
        }, [['data-action', spec.rmAction], [spec.rmAttr, item.id]]);
        listEl.appendChild(li);
      }
    };
    renderItems();
    sec.appendChild(listEl);

    const form = mkEl(doc, 'div', 'cami-config-inline-form');
    const lblFld = mountKitField(form, formFlds, {
      name: spec.lblName,
      label: t.t(spec.lblKey),
      placeholder: t.t(spec.phKey),
      doc,
      onChange: () => lblFld.setError(null),
      onInput: () => lblFld.setError(null),
    });
    const baseFld = spec.withBase
      ? mountKitField(form, formFlds, {
        name: 'new_custom_priority_base',
        label: t.t('modal3.custom_priority_base'),
        control: 'select',
        value: 'normale',
        doc,
        options: LOCKED_PRIORITIES.map((p) => ({ value: p, label: t.t(`priority.${p}`) })),
      })
      : null;
    const toneFld = mountKitField(form, formFlds, {
      name: spec.toneName,
      label: t.t(spec.toneKey),
      control: 'select',
      value: getDraft().toneId,
      doc,
      options: TONE_IDS.map((id) => ({ value: id, label: t.t('modal3.tone_option', { id }) })),
    });
    addKitButton(doc, form, formBtns, {
      label: t.t(spec.addKey),
      variant: 'neutral',
      onClick: () => {
        const raw = String(lblFld.getValue()).trim();
        if (!raw) {
          lblFld.setError(t.t(spec.errEmpty));
          return;
        }
        if (spec.reserved().has(raw.toLowerCase())) {
          lblFld.setError(t.t(spec.errDup));
          return;
        }
        const baseCode = (baseFld ? String(baseFld.getValue()) : 'normale') as PriorityCode;
        spec.onAdd(raw, String(toneFld.getValue()) as CarnetToneId, baseCode);
        lblFld.setValue('');
        lblFld.setError(null);
        renderItems();
      },
    }, [['data-action', spec.addAction]]);
    sec.appendChild(form);
    return {
      el: sec,
      dispose: () => unmountGroup(formFlds, [...listBtns, ...formBtns], [...lockedBgs, ...listBgs]),
    };
  };

  const buildCapacitySection = (): { el: HTMLElement; dispose: () => void } => {
    const cap = defaultCapacity(getDraft().capacityConfig);
    const sec = mkEl(doc, 'section', 'cami-config-block');
    sec.setAttribute('data-brique-config', 'planification-capacite');
    sec.appendChild(mkEl(doc, 'h4', 'cami-config-block-title', t.t('modal3.capacity_title')));
    const patchCap = (next: Partial<CarnetCapacityConfig>): void => {
      updateDraft({ capacityConfig: { ...defaultCapacity(getDraft().capacityConfig), ...next } });
    };
    // Q16 / C4-13 : les jours chômés, fériés et congés résident exclusivement en Onglet 2 (businessDaysConfig).
    // workingDays / nonWorkingDates existants restent préservés en Pass-Through via defaultCapacity().
    const capFields: FieldController[] = [];
    const row = mkEl(doc, 'div', 'cami-config-inline-form');
    mountKitField(row, capFields, {
      name: 'capacity_max_items', label: t.t('modal3.capacity_max_items'), control: 'number',
      value: cap.maxItemsPerDay !== null ? String(cap.maxItemsPerDay) : '', min: 1, max: 500,
      placeholder: t.t('modal3.capacity_unlimited_placeholder'), doc,
      onChange: (v) => {
        const r = String(v).trim();
        patchCap({ maxItemsPerDay: r ? clampInt(r, 1, 500, 5) : null });
      },
    });
    mountKitField(row, capFields, {
      name: 'capacity_max_minutes', label: t.t('modal3.capacity_max_minutes'), control: 'number',
      value: cap.maxMinutesPerDay !== null ? String(cap.maxMinutesPerDay) : '', min: 15, max: 1440,
      placeholder: t.t('modal3.capacity_unlimited_placeholder'), doc,
      onChange: (v) => {
        const r = String(v).trim();
        patchCap({ maxMinutesPerDay: r ? clampInt(r, 15, 1440, 120) : null });
      },
    });
    sec.appendChild(row);
    const autoRep = mountKitField(sec, capFields, {
      name: 'capacity_auto_report', label: t.t('modal3.capacity_auto_report'), control: 'switch',
      value: cap.autoReportOverdueToToday, doc, onChange: (v) => patchCap({ autoReportOverdueToToday: Boolean(v) }),
    });
    autoRep.control.setAttribute('data-capacity-auto-report', 'true');
    mountKitField(sec, capFields, {
      name: 'capacity_respect_daily_limit', label: t.t('modal3.capacity_respect_limit'), control: 'select',
      value: cap.auto_report_respecter_capacite_jour ? 'true' : 'false', doc,
      options: [
        { value: 'true', label: t.t('modal3.capacity_respect_true') },
        { value: 'false', label: t.t('modal3.capacity_respect_false') },
      ],
      onChange: (v) => patchCap({ auto_report_respecter_capacite_jour: String(v) === 'true' }),
    });
    return {
      el: sec,
      dispose: () => {
        unmountGroup(capFields, [], []);
      },
    };
  };

  const refreshConditionalSections = (): void => {
    if (!p4Host) return;
    const enabled = new Set(getDraft().enabledModuleIds);
    if (enabled.has('priorites') && !prioState) {
      prioState = buildBadgeCatalogSection({
        attr: 'data-custom-priorities-section', title: 'modal3.custom_priorities_title',
        hint: 'modal3.custom_priorities_hint', lockedAttr: 'data-locked-priorities',
        listAttr: 'data-custom-priorities-list', empty: 'modal3.custom_priority_empty',
        rowAttr: 'data-custom-priority-id', rmAction: 'remove-custom-priority',
        rmAttr: 'data-remove-custom-priority', addAction: 'add-custom-priority',
        lblName: 'new_custom_priority_label', lblKey: 'modal3.custom_priority_label',
        phKey: 'modal3.custom_priority_placeholder', toneName: 'new_custom_priority_tone',
        toneKey: 'modal3.custom_priority_tone', addKey: 'modal3.custom_priority_add',
        errEmpty: 'modal3.custom_priority_error_empty', errDup: 'modal3.custom_priority_error_duplicate', withBase: true,
        getItems: () => (getDraft().customPriorities ?? []).map((p) => ({
          id: p.id, label: p.label, toneId: p.toneId,
          display: t.t('modal3.custom_priority_item', { label: p.label, base: t.t(`priority.${p.baseCode}`) }),
        })),
        mountLocked: (host, bgs) => {
          for (const pCode of LOCKED_PRIORITIES) {
            const bg = createBadge({ kind: 'priority', priority: pCode, doc });
            bg.mount(host);
            bgs.push(bg);
          }
        },
        reserved: () => new Set<string>([
          t.t('priority.none').trim().toLowerCase(),
          ...ALL_PRIORITY_CODES.flatMap((c) => [c.toLowerCase(), t.t(`priority.${c}`).trim().toLowerCase()]),
          ...(getDraft().customPriorities ?? []).map((x) => x.label.trim().toLowerCase()),
        ]),
        onAdd: (label, toneId, baseCode) => updateDraft({
          customPriorities: [...(getDraft().customPriorities ?? []), { id: nextConfigId('cp', params.generateId), label, baseCode, toneId }],
        }),
        onRemove: (id) => updateDraft({ customPriorities: (getDraft().customPriorities ?? []).filter((x) => x.id !== id) }),
      });
      p4Host.appendChild(prioState.el);
    } else if (!enabled.has('priorites') && prioState) {
      prioState.el.remove();
      prioState.dispose();
      prioState = null;
    }
    if (enabled.has('planification-capacite') && !capState) {
      capState = buildCapacitySection();
      p4Host.appendChild(capState.el);
    } else if (!enabled.has('planification-capacite') && capState) {
      capState.el.remove();
      capState.dispose();
      capState = null;
    }
    // Sections dynamiques déclarées par BriquePlugin.getConfigTabDescriptor() (C4-18 / C3-15)
    const activeTab4Descriptors = (params.briqueConfigDescriptors ?? [])
      .filter((d) => d.targetTabId === 'statuses_modules')
      .sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
    const wantedIds = new Set(activeTab4Descriptors.map((d) => d.id));
    for (const [id, el] of dynamicSections.entries()) {
      if (!wantedIds.has(id)) {
        el.remove();
        dynamicSections.delete(id);
      }
    }
    for (const desc of activeTab4Descriptors) {
      if (dynamicSections.has(desc.id)) continue;
      const sec = mkEl(doc, 'section', 'cami-config-block');
      sec.setAttribute('data-brique-config-descriptor', desc.id);
      sec.appendChild(mkEl(doc, 'h4', 'cami-config-block-title', t.t(desc.labelKey)));
      if (desc.mountSection && params.createMountContext) {
        const body = mkEl(doc, 'div', 'cami-config-descriptor-body');
        sec.appendChild(body);
        void Promise.resolve(desc.mountSection(params.createMountContext(body))).catch(() => undefined);
      }
      p4Host.appendChild(sec);
      dynamicSections.set(desc.id, sec);
    }
  };

  const mountTab4 = (panel: HTMLElement, moduleSection: HTMLElement): void => {
    p4Host = panel;
    const statusSec = buildBadgeCatalogSection({
      attr: 'data-custom-statuses-section', title: 'modal3.custom_statuses_title',
      hint: 'modal3.custom_statuses_hint', lockedAttr: 'data-system-statuses',
      listAttr: 'data-custom-statuses-list', empty: 'modal3.custom_status_empty',
      rowAttr: 'data-custom-status-id', rmAction: 'remove-custom-status',
      rmAttr: 'data-remove-custom-status', addAction: 'add-custom-status',
      lblName: 'new_custom_status_label', lblKey: 'modal3.custom_status_label',
      phKey: 'modal3.custom_status_placeholder', toneName: 'new_custom_status_tone',
      toneKey: 'modal3.custom_status_tone', addKey: 'modal3.custom_status_add',
      errEmpty: 'modal3.custom_status_error_empty', errDup: 'modal3.custom_status_error_duplicate', withBase: false,
      getItems: () => (getDraft().customStatuses ?? []).map((s) => ({ id: s.id, label: s.label, display: s.label, toneId: s.toneId })),
      mountLocked: (host, bgs) => {
        for (const st of SYSTEM_STATUSES) {
          const bg = createBadge({ kind: 'status', status: st, doc });
          bg.mount(host);
          bgs.push(bg);
        }
      },
      reserved: () => new Set<string>([
        ...SYSTEM_STATUSES.flatMap((c) => [c.toLowerCase(), t.t(`status.${c}`).trim().toLowerCase()]),
        ...(getDraft().customStatuses ?? []).map((x) => x.label.trim().toLowerCase()),
      ]),
      onAdd: (label, toneId) => updateDraft({
        customStatuses: [...(getDraft().customStatuses ?? []), { id: nextConfigId('cs', params.generateId), label, toneId, statusCode: 'active' }],
      }),
      onRemove: (id) => updateDraft({ customStatuses: (getDraft().customStatuses ?? []).filter((x) => x.id !== id) }),
    });
    cleanups.push(statusSec.dispose);
    panel.appendChild(statusSec.el);
    panel.appendChild(moduleSection);
    refreshConditionalSections();
  };

  const dispose = (): void => {
    prioState?.dispose();
    capState?.dispose();
    prioState = null;
    capState = null;
    for (const el of dynamicSections.values()) el.remove();
    dynamicSections.clear();
    p4Host = null;
    for (const fn of cleanups.splice(0)) fn();
  };

  return { mountTab4, refreshConditionalSections, dispose };
}
