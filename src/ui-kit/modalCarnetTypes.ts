/**
 * @file src/ui-kit/modalCarnetTypes.ts
 * @description Contrats UI, constantes système et helpers de montage partagés entre
 *   les sous-modules de la Modale 3 et la Modale 4 (`<= 220` l., 0 multi-instructions).
 */

import type {
  CarnetToneId,
  HolidayPresetCountryCode,
  PriorityCode,
  ReminderAnchor,
  ReminderRelativeUnit,
  SystemStatusCode,
  UUIDv7,
} from '../contracts/core.ts';
import type { FieldDefinition } from '../contracts/extensibility.ts';
import type { RecurrenceAnchorKey } from '../contracts/workerQueries.ts';
import type { I18nContract } from '../contracts/workers.ts';
import { createButton, type ButtonController } from './button.ts';
import { mkEl } from './domUtils.ts';
import { createField, type FieldController } from './field.ts';

type FieldOpts = Parameters<typeof createField>[0];
type ButtonOpts = Parameters<typeof createButton>[0];

export interface CoreBriqueDescriptor {
  readonly id: string;
  readonly labelKey: string;
  readonly alwaysActive: true;
}

export interface OptionalModuleOption {
  readonly id: string;
  readonly label: string;
  readonly enabled: boolean;
  readonly allowMultipleInstances?: boolean;
}

export interface ViewOptionDescriptor {
  readonly id: string;
  readonly label: string;
}

export interface CustomStatusOption {
  readonly id: string;
  readonly label: string;
  readonly toneId: CarnetToneId;
  readonly statusCode?: 'active';
}

export interface CustomPriorityOption {
  readonly id: string;
  readonly label: string;
  readonly baseCode: PriorityCode;
  readonly toneId: CarnetToneId;
}

export interface CarnetBusinessDaysConfig {
  readonly enabled?: boolean;
  readonly nonWorkingDays: readonly number[];
  readonly holidays: readonly string[];
  readonly leaveDates?: readonly string[];
  readonly holidayPresetCountry?: HolidayPresetCountryCode | null;
}

export interface CarnetCapacityConfig {
  readonly workingDays: readonly number[];
  readonly nonWorkingDates?: readonly string[];
  readonly maxItemsPerDay: number | null;
  readonly maxMinutesPerDay: number | null;
  readonly autoReportOverdueToToday: boolean;
  readonly auto_report_respecter_capacite_jour: boolean;
}

export interface CarnetDefaultReminderConfig {
  readonly enabled: boolean;
  readonly value: number;
  readonly unit: ReminderRelativeUnit;
  readonly anchor: ReminderAnchor;
}

export interface CarnetSettingsData {
  readonly id: string;
  readonly name: string;
  readonly categoryId: string | null;
  readonly iconId: string;
  readonly toneId: CarnetToneId;
  readonly defaultViewId: string;
  readonly primaryDateField: RecurrenceAnchorKey;
  readonly hideCompletedByDefault: boolean;
  readonly hideArchivableByDefault: boolean;
  readonly hideRecurrencesByDefault: boolean;
  readonly defaultPriority: PriorityCode | null;
  readonly defaultStatus: SystemStatusCode;
  readonly defaultDurationMinutes: number;
  readonly maxMediaPerElement: number;
  readonly maxMediaFileSizeMb: number;
  readonly dayStartHour: string;
  readonly dayEndHour: string;
  readonly slotStepMinutes: number;
  readonly printPaperFormat: 'A4' | 'Letter';
  readonly printOrientation: 'portrait' | 'landscape';
  readonly printMarginsMm: number;
  readonly defaultSpreadsheetFormat: 'xlsx' | 'csv';
  readonly currencySymbol: string;
  readonly currencyPosition: 'after' | 'before';
  readonly enabledModuleIds: readonly string[];
  readonly customStatuses?: readonly CustomStatusOption[];
  readonly customPriorities?: readonly CustomPriorityOption[];
  readonly capacityConfig?: CarnetCapacityConfig;
  readonly businessDaysConfig?: CarnetBusinessDaysConfig;
  readonly defaultReminder?: CarnetDefaultReminderConfig;
  readonly customFields?: readonly FieldDefinition[];
  readonly readOnly?: boolean;
}

export function normalizePrimaryDateKey(raw: unknown): RecurrenceAnchorKey {
  if (typeof raw !== 'string') {
    return 'start';
  }
  const trimmed = raw.trim();
  if (trimmed === 'start' || trimmed === 'due' || trimmed === 'end') {
    return trimmed;
  }
  if (trimmed.startsWith('custom:')) {
    const fieldId = trimmed.slice(7).trim();
    if (fieldId.length > 0) {
      return `custom:${fieldId}`;
    }
  }
  return 'start';
}

export function resolveAvailablePrimaryDateField(
  raw: unknown,
  customFields?: readonly FieldDefinition[]
): RecurrenceAnchorKey {
  const normalized = normalizePrimaryDateKey(raw);
  if (!normalized.startsWith('custom:')) {
    return normalized;
  }
  const targetId = normalized.slice(7);
  const exists = (customFields ?? []).some(
    (fd) => fd.fieldId === targetId && (fd.type === 'date' || fd.type === 'datetime')
  );
  return exists ? normalized : 'start';
}

export type ComputeNationalHolidaysFn = (country: HolidayPresetCountryCode, year: number) => readonly string[];

export interface CarnetDraftAccess {
  readonly doc: Document;
  readonly t: I18nContract;
  readonly getDraft: () => CarnetSettingsData;
  readonly updateDraft: (patch: Partial<CarnetSettingsData>) => void;
  readonly generateId?: () => UUIDv7;
  readonly computeNationalHolidays?: ComputeNationalHolidaysFn;
}

export const SYSTEM_STATUSES: readonly SystemStatusCode[] = [
  'active', 'nouveau', 'en_attente', 'bloque', 'reporte', 'termine', 'archivable', 'supprime',
];
export const LOCKED_PRIORITIES: readonly PriorityCode[] = [
  'faible', 'normale', 'important', 'urgent', 'super',
];
export const TONE_IDS: readonly CarnetToneId[] = [
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12',
];

let fallbackConfigIdSeq = 0;

export function nextConfigId(prefix = 'id', customGen?: () => UUIDv7): UUIDv7 {
  if (customGen) return customGen();
  const rnd = globalThis.crypto?.randomUUID?.();
  if (typeof rnd === 'string' && rnd.length > 0) return rnd;
  fallbackConfigIdSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${fallbackConfigIdSeq}`;
}

export function mountKitField(host: HTMLElement, list: FieldController[], opts: FieldOpts): FieldController {
  const field = createField(opts);
  list.push(field);
  field.mount(host);
  return field;
}

export function addKitButton(
  doc: Document,
  host: HTMLElement,
  list: ButtonController[],
  opts: ButtonOpts,
  attrs?: readonly (readonly [string, string])[]
): ButtonController {
  const btn = createButton({ doc, ...opts });
  if (attrs) {
    for (const [k, v] of attrs) {
      btn.element.setAttribute(k, v);
    }
  }
  btn.mount(host);
  list.push(btn);
  return btn;
}

export function buildTabInterface(
  doc: Document,
  tabs: readonly { readonly id: string; readonly label: string; readonly panel: HTMLElement }[],
  host: HTMLElement
): void {
  const tabList = mkEl(doc, 'div', 'cami-tabs');
  tabList.setAttribute('role', 'tablist');
  const tabBtns: HTMLButtonElement[] = [];
  const activate = (index: number): void => {
    tabs.forEach((tDef, i) => {
      const selected = i === index;
      tabBtns[i].setAttribute('aria-selected', selected ? 'true' : 'false');
      tabBtns[i].tabIndex = selected ? 0 : -1;
      if (selected) tDef.panel.removeAttribute('hidden');
      else tDef.panel.setAttribute('hidden', '');
    });
  };
  tabs.forEach((tDef, idx) => {
    const btn = mkEl(doc, 'button', 'cami-tab-btn', tDef.label) as HTMLButtonElement;
    btn.type = 'button';
    btn.id = `cami-tab-${tDef.id}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('data-tab-id', tDef.id);
    btn.setAttribute('aria-controls', `cami-tabpanel-${tDef.id}`);
    tDef.panel.id = `cami-tabpanel-${tDef.id}`;
    tDef.panel.setAttribute('role', 'tabpanel');
    tDef.panel.setAttribute('aria-labelledby', btn.id);
    tDef.panel.setAttribute('data-tabpanel-id', tDef.id);
    btn.addEventListener('click', () => activate(idx));
    btn.addEventListener('keydown', (ev: Event) => {
      const key = (ev as KeyboardEvent).key;
      if (key === 'ArrowRight' || key === 'ArrowLeft') {
        const nextIdx = (idx + (key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        activate(nextIdx);
        tabBtns[nextIdx].focus();
      }
    });
    tabList.appendChild(btn);
    tabBtns.push(btn);
  });
  host.appendChild(tabList);
  for (const tDef of tabs) host.appendChild(tDef.panel);
  activate(0);
}
