import { addDays, formatDisplayDate, getDateRange, isDateKey } from './dates';
import { isRecord, isValidIsoTimestamp } from './guards';
import { err, ok, type DateKey, type Result } from './types';

export type MedicationClass =
  'analgesic' | 'nsaid' | 'triptan' | 'opioid_analgesic_combo' | 'nsaid_opioid_combo' | 'other';

export const MEDICATION_CLASSES: readonly {
  readonly value: MedicationClass;
  readonly label: string;
}[] = [
  { value: 'analgesic', label: 'Analgesic' },
  { value: 'nsaid', label: 'NSAID' },
  { value: 'triptan', label: 'Triptan' },
  { value: 'opioid_analgesic_combo', label: 'Opioid / analgesic combo' },
  { value: 'nsaid_opioid_combo', label: 'NSAID / opioid combo' },
  { value: 'other', label: 'Other' },
] as const;

export const COMMON_INGREDIENT_TAGS: readonly string[] = [
  'paracetamol',
  'codeine',
  'ibuprofen',
  'sumatriptan',
  'aspirin',
  'caffeine',
] as const;

export const SEEDED_TIMESTAMP = '2026-01-01T00:00:00.000Z';
export const SEEDED_SUMATRIPTAN_ID = 'med-sumatriptan';

export const REBOUND_WINDOW_DAYS = 30;
export const REBOUND_DAY_FLAG_THRESHOLD = 10;
export const SUMATRIPTAN_CONSECUTIVE_DAY_THRESHOLD = 2;
export const SUMATRIPTAN_TABLET_WARNING_THRESHOLD = 7;
export const SUMATRIPTAN_DAILY_MAX_MG = 200;
export const CODEINE_CONSECUTIVE_DAY_THRESHOLD = 3;
export const MAX_TABLETS_PER_INTAKE = 50;
export const MAX_MEDICATION_NAME_LENGTH = 120;
export const MAX_STRENGTH_LABEL_LENGTH = 80;
export const MAX_FREQUENCY_LENGTH = 200;
export const MAX_INTAKE_NOTE_LENGTH = 1000;
export const MAX_CODEINE_PLAN_NOTE_LENGTH = 300;
export const TIME_KEY_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const COMBINATION_ANALGESIC_GUIDANCE =
  'Combination analgesics (especially codeine-containing products) carry an elevated risk of rebound headaches. Aim for fewer than 10 total pain-medication days per rolling 30 days (ideally no more than 2 days per week).';

export interface ActiveIngredient {
  /** Canonical lowercase tag, e.g. 'paracetamol', 'codeine', 'ibuprofen', 'sumatriptan'. */
  tag: string;
  /** Display name, e.g. 'Paracetamol'. */
  name: string;
  /** Optional strength per tablet in mg (for display/context). */
  amountMg?: number;
}

export interface PainMedication {
  id: string;
  name: string;
  medicationClass: MedicationClass;
  /** Human-readable strength per tablet, e.g. '500mg', '30mg/500mg', '50mg / 100mg'. */
  strengthLabel: string;
  /** Optional quick-select dose presets in mg (used by Sumatriptan: [50, 100]). */
  dosePresetsMg?: number[];
  activeIngredients: ActiveIngredient[];
  /** Optional frequency guidance, e.g. 'As needed, max 2 days/week'. */
  defaultFrequency?: string;
  isSeeded?: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PainMedicationInput {
  name: string;
  medicationClass: MedicationClass;
  strengthLabel: string;
  dosePresetsMg?: number[];
  activeIngredients: ActiveIngredient[];
  defaultFrequency?: string;
}

export interface MedicationIntake {
  readonly id: string;
  readonly medicationId: string;
  /** Immutable snapshot of medication name at log time. */
  readonly medicationName: string;
  /** Immutable snapshot of medication class at log time. */
  readonly medicationClass: MedicationClass;
  /** Display strength snapshot (separate from numeric tabletsTaken), e.g. '500mg' or '30mg/500mg'. */
  strengthLabel: string;
  /** Optional per-tablet mg dose (populated for Sumatriptan 50/100 or single-ingredient mg doses). */
  doseMg?: number;
  /** Numeric tablet count taken (integer >= 1, default 1). */
  tabletsTaken: number;
  /** Snapshot of canonical lowercase active-ingredient tags at log time. */
  readonly ingredientTags: readonly string[];
  /** Local YYYY-MM-DD date. */
  readonly date: DateKey;
  /** Local HH:MM time. */
  time: string;
  note?: string;
  readonly createdAt: string;
  updatedAt: string;
}

export interface MedicationIntakeInput {
  medicationId: string;
  date: DateKey;
  time: string;
  strengthLabel?: string;
  doseMg?: number | null;
  tabletsTaken?: number;
  note?: string;
}

export interface MedicationIntakeUpdateInput {
  strengthLabel?: string;
  doseMg?: number | null;
  tabletsTaken: number;
  time: string;
  note?: string;
}

export interface CodeineAlertSettings {
  /** Optional local YYYY-MM-DD date until which the codeine streak warning is snoozed (inclusive). */
  snoozedUntil?: DateKey;
  /** Optional prescriber-directed plan note (trimmed, max 300 chars). */
  prescriberPlanNote?: string;
}

/** Legacy v1 Sumatriptan record shape kept for deterministic v1 -> v2 migration. */
export interface LegacySumatriptanEntry {
  id: string;
  date: DateKey;
  time: string;
  doseMg: 50 | 100;
  createdAt: string;
  updatedAt: string;
}

export interface IngredientOverlapWarning {
  tag: string;
  medicationNames: string[];
}

export interface PainMedicationSafetySummary {
  today: DateKey;
  windowStart: DateKey;
  windowEnd: DateKey;
  distinctMedicationDays30d: number;
  reboundTenDayFlag: boolean;
  sumatriptanConsecutiveDays: number;
  sumatriptanConsecutiveFlag: boolean;
  sumatriptanTablets30d: number;
  sumatriptanSevenTabletWarning: boolean;
  codeineConsecutiveDays: number;
  codeineConsecutiveWarning: boolean;
  isCodeineWarningSnoozed: boolean;
  codeineSnoozedUntil?: DateKey;
  prescriberPlanNote?: string;
  sameDayOverlaps: IngredientOverlapWarning[];
  combinationGuidance: string;
}

export type MedicationTrendLevel = 'none' | 'normal' | 'over-limit';

export interface DailyMedicationSummary {
  date: DateKey;
  intakeCount: number;
  totalTablets: number;
  medicationNames: string[];
  sumatriptanMg: number;
  hasCodeine: boolean;
  hasOverlap: boolean;
  /** Backwards-compatible alias equal to sumatriptanMg. */
  totalMg: number;
  /** Backwards-compatible alias equal to intakeCount. */
  doseCount: number;
  level: MedicationTrendLevel;
}

export const SEEDED_PAIN_MEDICATIONS: readonly PainMedication[] = [
  {
    id: 'med-paracetamol-500',
    name: 'Paracetamol 500mg',
    medicationClass: 'analgesic',
    strengthLabel: '500mg',
    activeIngredients: [{ tag: 'paracetamol', name: 'Paracetamol', amountMg: 500 }],
    defaultFrequency: 'As needed; count toward 10-day/30d limit',
    isSeeded: true,
    createdAt: SEEDED_TIMESTAMP,
    updatedAt: SEEDED_TIMESTAMP,
  },
  {
    id: 'med-cocodamol-30-500',
    name: 'Co-codamol 30mg/500mg',
    medicationClass: 'opioid_analgesic_combo',
    strengthLabel: '30mg/500mg',
    activeIngredients: [
      { tag: 'codeine', name: 'Codeine', amountMg: 30 },
      { tag: 'paracetamol', name: 'Paracetamol', amountMg: 500 },
    ],
    defaultFrequency: 'As needed; elevated rebound risk (contains codeine)',
    isSeeded: true,
    createdAt: SEEDED_TIMESTAMP,
    updatedAt: SEEDED_TIMESTAMP,
  },
  {
    id: 'med-ibuprofen-200',
    name: 'Ibuprofen 200mg',
    medicationClass: 'nsaid',
    strengthLabel: '200mg',
    activeIngredients: [{ tag: 'ibuprofen', name: 'Ibuprofen', amountMg: 200 }],
    defaultFrequency: 'As needed; count toward 10-day/30d limit',
    isSeeded: true,
    createdAt: SEEDED_TIMESTAMP,
    updatedAt: SEEDED_TIMESTAMP,
  },
  {
    id: 'med-ibuprofen-codeine-200-12-8',
    name: 'Ibuprofen 200mg & Codeine 12.8mg',
    medicationClass: 'nsaid_opioid_combo',
    strengthLabel: '200mg / 12.8mg',
    activeIngredients: [
      { tag: 'ibuprofen', name: 'Ibuprofen', amountMg: 200 },
      { tag: 'codeine', name: 'Codeine', amountMg: 12.8 },
    ],
    defaultFrequency: 'As needed; elevated rebound risk (contains codeine)',
    isSeeded: true,
    createdAt: SEEDED_TIMESTAMP,
    updatedAt: SEEDED_TIMESTAMP,
  },
  {
    id: SEEDED_SUMATRIPTAN_ID,
    name: 'Sumatriptan',
    medicationClass: 'triptan',
    strengthLabel: '50mg / 100mg',
    dosePresetsMg: [50, 100],
    activeIngredients: [{ tag: 'sumatriptan', name: 'Sumatriptan' }],
    defaultFrequency: 'Max 200mg/day; avoid consecutive days',
    isSeeded: true,
    createdAt: SEEDED_TIMESTAMP,
    updatedAt: SEEDED_TIMESTAMP,
  },
] as const;

export function clonePainMedication(med: PainMedication): PainMedication {
  return {
    ...med,
    ...(med.dosePresetsMg ? { dosePresetsMg: [...med.dosePresetsMg] } : {}),
    activeIngredients: med.activeIngredients.map((ing) => ({ ...ing })),
  };
}

export function createDefaultPainMedicationCatalog(): PainMedication[] {
  return SEEDED_PAIN_MEDICATIONS.map(clonePainMedication);
}

export function isMedicationClass(value: unknown): value is MedicationClass {
  return (
    value === 'analgesic' ||
    value === 'nsaid' ||
    value === 'triptan' ||
    value === 'opioid_analgesic_combo' ||
    value === 'nsaid_opioid_combo' ||
    value === 'other'
  );
}

export function getMedicationClassLabel(medicationClass: MedicationClass): string {
  return MEDICATION_CLASSES.find((c) => c.value === medicationClass)?.label ?? 'Other';
}

export function isTimeKey(value: unknown): value is string {
  return typeof value === 'string' && TIME_KEY_RE.test(value);
}

export function isValidTabletCount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_TABLETS_PER_INTAKE
  );
}

export function normalizeIngredientTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');
}

export function normalizeActiveIngredients(
  ingredients: readonly ActiveIngredient[]
): Result<ActiveIngredient[]> {
  if (!Array.isArray(ingredients) || ingredients.length === 0) {
    return err('Add at least one active ingredient.');
  }
  const seen = new Set<string>();
  const normalized: ActiveIngredient[] = [];
  for (const item of ingredients) {
    if (!isRecord(item)) {
      return err('Each active ingredient must be valid.');
    }
    const tag = normalizeIngredientTag(typeof item.tag === 'string' ? item.tag : '');
    if (!tag) {
      return err('Each active ingredient requires a non-empty tag.');
    }
    if (seen.has(tag)) continue;
    seen.add(tag);
    const displayName =
      typeof item.name === 'string' && item.name.trim()
        ? item.name.trim()
        : tag.charAt(0).toUpperCase() + tag.slice(1);
    const entry: ActiveIngredient = { tag, name: displayName };
    if (typeof item.amountMg === 'number' && Number.isFinite(item.amountMg) && item.amountMg > 0) {
      entry.amountMg = item.amountMg;
    }
    normalized.push(entry);
  }
  if (normalized.length === 0) {
    return err('Add at least one active ingredient.');
  }
  return ok(normalized);
}

export function normalizeIngredientTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    if (typeof raw !== 'string') continue;
    const tag = normalizeIngredientTag(raw);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
  }
  return out;
}

function createRecordId(prefix: string, now: Date): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `${prefix}-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function validatePainMedicationInput(
  input: PainMedicationInput
): Result<Omit<PainMedication, 'id' | 'isSeeded' | 'archivedAt' | 'createdAt' | 'updatedAt'>> {
  const name = input.name?.trim() ?? '';
  if (!name) {
    return err('Enter a medication name.');
  }
  if (name.length > MAX_MEDICATION_NAME_LENGTH) {
    return err(`Medication name must be ${MAX_MEDICATION_NAME_LENGTH} characters or fewer.`);
  }
  if (!isMedicationClass(input.medicationClass)) {
    return err('Select a valid medication type.');
  }
  const strengthLabel = input.strengthLabel?.trim() ?? '';
  if (!strengthLabel) {
    return err('Enter a strength label (for example, 500mg or 30mg/500mg).');
  }
  if (strengthLabel.length > MAX_STRENGTH_LABEL_LENGTH) {
    return err(`Strength label must be ${MAX_STRENGTH_LABEL_LENGTH} characters or fewer.`);
  }
  const ingredientsRes = normalizeActiveIngredients(input.activeIngredients);
  if (!ingredientsRes.ok) {
    return ingredientsRes;
  }
  const frequency = input.defaultFrequency?.trim() ?? '';
  if (frequency.length > MAX_FREQUENCY_LENGTH) {
    return err(`Frequency guidance must be ${MAX_FREQUENCY_LENGTH} characters or fewer.`);
  }
  const dosePresetsMg = Array.isArray(input.dosePresetsMg)
    ? Array.from(
        new Set(
          input.dosePresetsMg.filter(
            (dose): dose is number => typeof dose === 'number' && Number.isFinite(dose) && dose > 0
          )
        )
      ).sort((a, b) => a - b)
    : undefined;

  return ok({
    name,
    medicationClass: input.medicationClass,
    strengthLabel,
    ...(dosePresetsMg && dosePresetsMg.length > 0 ? { dosePresetsMg } : {}),
    activeIngredients: ingredientsRes.value,
    ...(frequency ? { defaultFrequency: frequency } : {}),
  });
}

export function sanitizePainMedication(value: unknown): PainMedication | null {
  if (!isRecord(value)) return null;
  const {
    id,
    name,
    medicationClass,
    strengthLabel,
    dosePresetsMg,
    activeIngredients,
    defaultFrequency,
    isSeeded,
    archivedAt,
    createdAt,
    updatedAt,
  } = value;

  if (typeof id !== 'string' || !id.trim()) return null;
  if (typeof name !== 'string' || !name.trim() || name.trim().length > MAX_MEDICATION_NAME_LENGTH) {
    return null;
  }
  if (!isMedicationClass(medicationClass)) return null;
  if (
    typeof strengthLabel !== 'string' ||
    !strengthLabel.trim() ||
    strengthLabel.trim().length > MAX_STRENGTH_LABEL_LENGTH
  ) {
    return null;
  }
  if (!Array.isArray(activeIngredients)) return null;
  const ingredientsRes = normalizeActiveIngredients(activeIngredients as ActiveIngredient[]);
  if (!ingredientsRes.ok) return null;

  const resolvedCreatedAt = isValidIsoTimestamp(createdAt) ? createdAt : SEEDED_TIMESTAMP;
  const resolvedUpdatedAt = isValidIsoTimestamp(updatedAt) ? updatedAt : resolvedCreatedAt;
  const resolvedPresets = Array.isArray(dosePresetsMg)
    ? dosePresetsMg.filter((d): d is number => typeof d === 'number' && Number.isFinite(d) && d > 0)
    : undefined;
  const trimmedFrequency =
    typeof defaultFrequency === 'string' && defaultFrequency.trim()
      ? defaultFrequency.trim().slice(0, MAX_FREQUENCY_LENGTH)
      : undefined;

  return {
    id: id.trim(),
    name: name.trim(),
    medicationClass,
    strengthLabel: strengthLabel.trim(),
    ...(resolvedPresets && resolvedPresets.length > 0 ? { dosePresetsMg: resolvedPresets } : {}),
    activeIngredients: ingredientsRes.value,
    ...(trimmedFrequency ? { defaultFrequency: trimmedFrequency } : {}),
    ...(isSeeded === true ? { isSeeded: true } : {}),
    ...(isValidIsoTimestamp(archivedAt) ? { archivedAt } : {}),
    createdAt: resolvedCreatedAt,
    updatedAt: resolvedUpdatedAt,
  };
}

export function sanitizeMedicationIntake(value: unknown): MedicationIntake | null {
  if (!isRecord(value)) return null;
  const {
    id,
    medicationId,
    medicationName,
    medicationClass,
    strengthLabel,
    doseMg,
    tabletsTaken,
    ingredientTags,
    date,
    time,
    note,
    createdAt,
    updatedAt,
  } = value;

  if (typeof id !== 'string' || !id.trim()) return null;
  if (typeof medicationId !== 'string' || !medicationId.trim()) return null;
  if (typeof medicationName !== 'string' || !medicationName.trim()) return null;
  if (!isMedicationClass(medicationClass)) return null;
  if (typeof strengthLabel !== 'string' || !strengthLabel.trim()) return null;
  if (!isDateKey(date)) return null;
  if (!isTimeKey(time)) return null;
  if (!isValidIsoTimestamp(createdAt)) return null;
  const resolvedUpdatedAt = isValidIsoTimestamp(updatedAt) ? updatedAt : createdAt;

  const resolvedTablets =
    tabletsTaken === undefined ? 1 : isValidTabletCount(tabletsTaken) ? tabletsTaken : null;
  if (resolvedTablets === null) return null;

  const resolvedTags = Array.isArray(ingredientTags)
    ? normalizeIngredientTags(ingredientTags as string[])
    : [];
  const trimmedNote = typeof note === 'string' ? note.trim() : '';
  const validDoseMg =
    typeof doseMg === 'number' && Number.isFinite(doseMg) && doseMg > 0 ? doseMg : undefined;

  return {
    id: id.trim(),
    medicationId: medicationId.trim(),
    medicationName: medicationName.trim(),
    medicationClass,
    strengthLabel: strengthLabel.trim(),
    ...(validDoseMg !== undefined ? { doseMg: validDoseMg } : {}),
    tabletsTaken: resolvedTablets,
    ingredientTags: resolvedTags,
    date,
    time,
    ...(trimmedNote ? { note: trimmedNote.slice(0, MAX_INTAKE_NOTE_LENGTH) } : {}),
    createdAt,
    updatedAt: resolvedUpdatedAt,
  };
}

export function sanitizeCodeineAlertSettings(value: unknown): CodeineAlertSettings {
  if (!isRecord(value)) return {};
  const snoozedUntil = isDateKey(value.snoozedUntil) ? value.snoozedUntil : undefined;
  const prescriberPlanNote =
    typeof value.prescriberPlanNote === 'string' && value.prescriberPlanNote.trim()
      ? value.prescriberPlanNote.trim().slice(0, MAX_CODEINE_PLAN_NOTE_LENGTH)
      : undefined;
  return {
    ...(snoozedUntil ? { snoozedUntil } : {}),
    ...(prescriberPlanNote ? { prescriberPlanNote } : {}),
  };
}

export function migrateLegacySumatriptanToIntake(legacy: LegacySumatriptanEntry): MedicationIntake {
  return {
    id: legacy.id,
    medicationId: SEEDED_SUMATRIPTAN_ID,
    medicationName: 'Sumatriptan',
    medicationClass: 'triptan',
    strengthLabel: `${legacy.doseMg}mg`,
    doseMg: legacy.doseMg,
    tabletsTaken: 1,
    ingredientTags: ['sumatriptan'],
    date: legacy.date,
    time: legacy.time,
    createdAt: legacy.createdAt,
    updatedAt: legacy.updatedAt,
  };
}

export function addPainMedicationToCatalog(
  catalog: readonly PainMedication[],
  input: PainMedicationInput,
  now: Date = new Date(),
  id?: string
): { catalog: PainMedication[]; result: Result<PainMedication> } {
  if (Number.isNaN(now.getTime())) {
    return { catalog: [...catalog], result: err('Invalid timestamp.') };
  }
  const validated = validatePainMedicationInput(input);
  if (!validated.ok) {
    return { catalog: [...catalog], result: validated };
  }
  const timestamp = now.toISOString();
  const medication: PainMedication = {
    id: id?.trim() || createRecordId('med', now),
    ...validated.value,
    isSeeded: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  return {
    catalog: [...catalog, medication],
    result: ok(medication),
  };
}

export function updatePainMedicationInCatalog(
  catalog: readonly PainMedication[],
  medicationId: string,
  input: PainMedicationInput,
  now: Date = new Date()
): { catalog: PainMedication[]; result: Result<PainMedication> } {
  if (Number.isNaN(now.getTime())) {
    return { catalog: [...catalog], result: err('Invalid timestamp.') };
  }
  const existing = catalog.find((item) => item.id === medicationId);
  if (!existing) {
    return { catalog: [...catalog], result: err('Medication not found.') };
  }
  const validated = validatePainMedicationInput(input);
  if (!validated.ok) {
    return { catalog: [...catalog], result: validated };
  }
  const updated: PainMedication = {
    id: existing.id,
    ...validated.value,
    ...(existing.isSeeded ? { isSeeded: true } : {}),
    ...(existing.archivedAt ? { archivedAt: existing.archivedAt } : {}),
    createdAt: existing.createdAt,
    updatedAt: now.toISOString(),
  };
  return {
    catalog: catalog.map((item) => (item.id === medicationId ? updated : item)),
    result: ok(updated),
  };
}

export function archivePainMedicationInCatalog(
  catalog: readonly PainMedication[],
  medicationId: string,
  now: Date = new Date()
): PainMedication[] {
  const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
  const timestamp = safeNow.toISOString();
  let changed = false;
  const next = catalog.map((item) => {
    if (item.id !== medicationId || item.archivedAt) return item;
    changed = true;
    return { ...item, archivedAt: timestamp, updatedAt: timestamp };
  });
  return changed ? next : [...catalog];
}

export function restorePainMedicationInCatalog(
  catalog: readonly PainMedication[],
  medicationId: string,
  now: Date = new Date()
): PainMedication[] {
  const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
  const timestamp = safeNow.toISOString();
  let changed = false;
  const next = catalog.map((item) => {
    if (item.id !== medicationId || !item.archivedAt) return item;
    changed = true;
    const restored: PainMedication = { ...item, updatedAt: timestamp };
    delete restored.archivedAt;
    return restored;
  });
  return changed ? next : [...catalog];
}

export function deletePainMedicationFromCatalog(
  catalog: readonly PainMedication[],
  medicationId: string
): PainMedication[] {
  const next = catalog.filter((item) => item.id !== medicationId);
  return next.length === catalog.length ? [...catalog] : next;
}

export function createMedicationIntakeRecord(
  catalog: readonly PainMedication[],
  input: MedicationIntakeInput,
  today: DateKey,
  now: Date = new Date(),
  id?: string
): Result<MedicationIntake> {
  if (Number.isNaN(now.getTime())) {
    return err('Invalid medication timestamp.');
  }
  if (!isDateKey(today) || !isDateKey(input.date)) {
    return err('Choose a valid medication date.');
  }
  if (input.date > today) {
    return err('Pain medication intakes cannot be logged for future dates.');
  }
  const medication = catalog.find((item) => item.id === input.medicationId);
  if (!medication) {
    return err('Select a medication from the catalog.');
  }
  if (medication.archivedAt) {
    return err('Archived medications cannot be logged. Restore the medication first.');
  }
  const trimmedTime = input.time?.trim() ?? '';
  if (!isTimeKey(trimmedTime)) {
    return err('Enter a valid time (HH:MM) when medication was taken.');
  }
  const tabletsTaken = input.tabletsTaken === undefined ? 1 : input.tabletsTaken;
  if (!isValidTabletCount(tabletsTaken)) {
    return err(`Tablets taken must be a whole number between 1 and ${MAX_TABLETS_PER_INTAKE}.`);
  }

  let doseMg: number | undefined;
  let strengthLabel = input.strengthLabel?.trim() || medication.strengthLabel;
  if (medication.dosePresetsMg && medication.dosePresetsMg.length > 0) {
    if (typeof input.doseMg === 'number' && Number.isFinite(input.doseMg) && input.doseMg > 0) {
      doseMg = input.doseMg;
      strengthLabel = `${doseMg}mg`;
    } else if (!input.strengthLabel?.trim()) {
      return err(`Select a ${medication.name} dose before logging.`);
    }
  } else if (
    typeof input.doseMg === 'number' &&
    Number.isFinite(input.doseMg) &&
    input.doseMg > 0
  ) {
    doseMg = input.doseMg;
  }

  const trimmedNote = input.note?.trim() ?? '';
  if (trimmedNote.length > MAX_INTAKE_NOTE_LENGTH) {
    return err(`Note must be ${MAX_INTAKE_NOTE_LENGTH} characters or fewer.`);
  }

  const timestamp = now.toISOString();
  return ok({
    id: id?.trim() || createRecordId('intake', now),
    medicationId: medication.id,
    medicationName: medication.name,
    medicationClass: medication.medicationClass,
    strengthLabel,
    ...(doseMg !== undefined ? { doseMg } : {}),
    tabletsTaken,
    ingredientTags: normalizeIngredientTags(medication.activeIngredients.map((i) => i.tag)),
    date: input.date,
    time: trimmedTime,
    ...(trimmedNote ? { note: trimmedNote } : {}),
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

export function updateMedicationIntakeRecord(
  intakes: readonly MedicationIntake[],
  intakeId: string,
  input: MedicationIntakeUpdateInput,
  now: Date = new Date()
): { intakes: MedicationIntake[]; result: Result<MedicationIntake> } {
  if (Number.isNaN(now.getTime())) {
    return { intakes: [...intakes], result: err('Invalid update timestamp.') };
  }
  const existing = intakes.find((item) => item.id === intakeId);
  if (!existing) {
    return { intakes: [...intakes], result: err('Medication intake not found.') };
  }
  const trimmedTime = input.time?.trim() ?? '';
  if (!isTimeKey(trimmedTime)) {
    return { intakes: [...intakes], result: err('Enter a valid time (HH:MM).') };
  }
  if (!isValidTabletCount(input.tabletsTaken)) {
    return {
      intakes: [...intakes],
      result: err(`Tablets taken must be a whole number between 1 and ${MAX_TABLETS_PER_INTAKE}.`),
    };
  }
  const trimmedNote = input.note !== undefined ? input.note.trim() : (existing.note?.trim() ?? '');
  if (trimmedNote.length > MAX_INTAKE_NOTE_LENGTH) {
    return {
      intakes: [...intakes],
      result: err(`Note must be ${MAX_INTAKE_NOTE_LENGTH} characters or fewer.`),
    };
  }

  const nextDoseMg =
    input.doseMg === null
      ? undefined
      : input.doseMg !== undefined && Number.isFinite(input.doseMg) && input.doseMg > 0
        ? input.doseMg
        : existing.doseMg;
  const nextStrengthLabel = input.strengthLabel?.trim()
    ? input.strengthLabel.trim()
    : nextDoseMg !== undefined && isSumatriptanIntake(existing)
      ? `${nextDoseMg}mg`
      : existing.strengthLabel;

  const updated: MedicationIntake = {
    ...existing,
    strengthLabel: nextStrengthLabel,
    tabletsTaken: input.tabletsTaken,
    time: trimmedTime,
    updatedAt: now.toISOString(),
  };
  if (nextDoseMg !== undefined) {
    updated.doseMg = nextDoseMg;
  } else {
    delete updated.doseMg;
  }
  if (trimmedNote) {
    updated.note = trimmedNote;
  } else {
    delete updated.note;
  }

  return {
    intakes: intakes.map((item) => (item.id === intakeId ? updated : item)),
    result: ok(updated),
  };
}

export function isSumatriptanIntake(
  intake: Pick<MedicationIntake, 'medicationName' | 'ingredientTags'>
): boolean {
  return (
    intake.medicationName.trim().toLowerCase() === 'sumatriptan' ||
    intake.ingredientTags.includes('sumatriptan')
  );
}

export function isCodeineIntake(intake: Pick<MedicationIntake, 'ingredientTags'>): boolean {
  return intake.ingredientTags.includes('codeine');
}

export function computeActiveConsecutiveDays(dates: ReadonlySet<DateKey>, today: DateKey): number {
  let anchor: DateKey | null = null;
  if (dates.has(today)) {
    anchor = today;
  } else {
    const yesterday = addDays(today, -1);
    if (dates.has(yesterday)) {
      anchor = yesterday;
    }
  }
  if (!anchor) return 0;

  let streak = 0;
  let cursor = anchor;
  while (dates.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function detectSameDayIngredientOverlaps(
  intakes: readonly MedicationIntake[],
  targetDate: DateKey
): IngredientOverlapWarning[] {
  const tagToMeds = new Map<string, Map<string, string>>();
  for (const intake of intakes) {
    if (intake.date !== targetDate) continue;
    for (const rawTag of intake.ingredientTags) {
      const tag = normalizeIngredientTag(rawTag);
      if (!tag) continue;
      let meds = tagToMeds.get(tag);
      if (!meds) {
        meds = new Map<string, string>();
        tagToMeds.set(tag, meds);
      }
      if (!meds.has(intake.medicationId)) {
        meds.set(intake.medicationId, intake.medicationName);
      }
    }
  }

  const overlaps: IngredientOverlapWarning[] = [];
  for (const [tag, meds] of tagToMeds.entries()) {
    if (meds.size >= 2) {
      overlaps.push({
        tag,
        medicationNames: Array.from(meds.values()).sort((a, b) => a.localeCompare(b)),
      });
    }
  }
  return overlaps.sort((a, b) => a.tag.localeCompare(b.tag));
}

export function evaluatePainMedicationSafety(
  intakes: readonly MedicationIntake[],
  today: DateKey,
  targetDate: DateKey = today,
  codeineAlert: CodeineAlertSettings = {}
): PainMedicationSafetySummary {
  const windowDates = getDateRange(today, REBOUND_WINDOW_DAYS);
  const windowStart = windowDates[0] ?? today;
  const windowEnd = today;

  const distinctDays = new Set<DateKey>();
  const sumatriptanDays = new Set<DateKey>();
  const codeineDays = new Set<DateKey>();
  let sumatriptanTablets30d = 0;

  for (const intake of intakes) {
    const isInWindow = intake.date >= windowStart && intake.date <= windowEnd;
    if (isInWindow) {
      distinctDays.add(intake.date);
    }
    if (isSumatriptanIntake(intake)) {
      if (intake.date <= today) {
        sumatriptanDays.add(intake.date);
      }
      if (isInWindow) {
        sumatriptanTablets30d += intake.tabletsTaken;
      }
    }
    if (isCodeineIntake(intake) && intake.date <= today) {
      codeineDays.add(intake.date);
    }
  }

  const distinctMedicationDays30d = distinctDays.size;
  const sumatriptanConsecutiveDays = computeActiveConsecutiveDays(sumatriptanDays, today);
  const codeineConsecutiveDays = computeActiveConsecutiveDays(codeineDays, today);
  const isCodeineWarningSnoozed = Boolean(
    codeineAlert.snoozedUntil && today <= codeineAlert.snoozedUntil
  );

  return {
    today,
    windowStart,
    windowEnd,
    distinctMedicationDays30d,
    reboundTenDayFlag: distinctMedicationDays30d >= REBOUND_DAY_FLAG_THRESHOLD,
    sumatriptanConsecutiveDays,
    sumatriptanConsecutiveFlag: sumatriptanConsecutiveDays >= SUMATRIPTAN_CONSECUTIVE_DAY_THRESHOLD,
    sumatriptanTablets30d,
    sumatriptanSevenTabletWarning: sumatriptanTablets30d >= SUMATRIPTAN_TABLET_WARNING_THRESHOLD,
    codeineConsecutiveDays,
    codeineConsecutiveWarning: codeineConsecutiveDays >= CODEINE_CONSECUTIVE_DAY_THRESHOLD,
    isCodeineWarningSnoozed,
    ...(codeineAlert.snoozedUntil ? { codeineSnoozedUntil: codeineAlert.snoozedUntil } : {}),
    ...(codeineAlert.prescriberPlanNote
      ? { prescriberPlanNote: codeineAlert.prescriberPlanNote }
      : {}),
    sameDayOverlaps: detectSameDayIngredientOverlaps(intakes, targetDate),
    combinationGuidance: COMBINATION_ANALGESIC_GUIDANCE,
  };
}

export function getMedicationIntakesForDate(
  intakes: readonly MedicationIntake[],
  date: DateKey
): MedicationIntake[] {
  return intakes
    .filter((entry) => entry.date === date)
    .sort((a, b) => {
      const timeCmp = a.time.localeCompare(b.time);
      return timeCmp !== 0 ? timeCmp : a.createdAt.localeCompare(b.createdAt);
    });
}

export function getSumatriptanMgForDate(
  intakes: readonly MedicationIntake[],
  date: DateKey
): number {
  let total = 0;
  for (const intake of intakes) {
    if (intake.date !== date || !isSumatriptanIntake(intake)) continue;
    total += (intake.doseMg ?? 0) * intake.tabletsTaken;
  }
  return total;
}

export function summarizeMedicationDay(
  intakes: readonly MedicationIntake[],
  date: DateKey
): DailyMedicationSummary {
  let intakeCount = 0;
  let totalTablets = 0;
  let sumatriptanMg = 0;
  let hasCodeine = false;
  const names = new Set<string>();

  for (const intake of intakes) {
    if (intake.date !== date) continue;
    intakeCount += 1;
    totalTablets += intake.tabletsTaken;
    names.add(intake.medicationName);
    if (isSumatriptanIntake(intake)) {
      sumatriptanMg += (intake.doseMg ?? 0) * intake.tabletsTaken;
    }
    if (isCodeineIntake(intake)) {
      hasCodeine = true;
    }
  }

  const hasOverlap = intakeCount >= 2 && detectSameDayIngredientOverlaps(intakes, date).length > 0;
  const level: MedicationTrendLevel =
    intakeCount === 0 ? 'none' : sumatriptanMg > SUMATRIPTAN_DAILY_MAX_MG ? 'over-limit' : 'normal';

  return {
    date,
    intakeCount,
    totalTablets,
    medicationNames: Array.from(names).sort((a, b) => a.localeCompare(b)),
    sumatriptanMg,
    hasCodeine,
    hasOverlap,
    totalMg: sumatriptanMg,
    doseCount: intakeCount,
    level,
  };
}

export function describeMedicationDay(summary: DailyMedicationSummary): string {
  const label = formatDisplayDate(summary.date);
  if (summary.intakeCount === 0) {
    return `${label}: No pain medications logged`;
  }
  const tabletUnit = summary.totalTablets === 1 ? 'tablet' : 'tablets';
  const medList = summary.medicationNames.join(', ');
  const parts = [`${summary.totalTablets} ${tabletUnit} (${medList})`];
  if (summary.sumatriptanMg > 0) {
    parts.push(`${summary.sumatriptanMg}mg Sumatriptan`);
  }
  if (summary.sumatriptanMg > SUMATRIPTAN_DAILY_MAX_MG) {
    parts.push('above 200mg daily max');
  }
  if (summary.hasOverlap) {
    parts.push('ingredient overlap');
  }
  return `${label}: ${parts.join(' — ')}`;
}
