import { addDays, formatDisplayDate, getDateRange, isDateKey, parseLocalDate } from './dates';
import { isRecord } from './guards';
import {
  addPainMedicationToCatalog,
  archivePainMedicationInCatalog,
  createDefaultPainMedicationCatalog,
  createMedicationIntakeRecord,
  deletePainMedicationFromCatalog,
  evaluatePainMedicationSafety,
  getMedicationIntakesForDate,
  isTimeKey,
  MAX_CODEINE_PLAN_NOTE_LENGTH,
  migrateLegacySumatriptanToIntake,
  restorePainMedicationInCatalog,
  sanitizeCodeineAlertSettings,
  sanitizeMedicationIntake,
  sanitizePainMedication,
  summarizeMedicationDay,
  updateMedicationIntakeRecord,
  updatePainMedicationInCatalog,
  type CodeineAlertSettings,
  type DailyMedicationSummary,
  type LegacySumatriptanEntry,
  type MedicationIntake,
  type MedicationIntakeInput,
  type MedicationIntakeUpdateInput,
  type PainMedication,
  type PainMedicationInput,
  type PainMedicationSafetySummary,
} from './painMedications';
import { err, ok, type DateKey, type Result } from './types';

export type MigraineStatus = 'no' | 'cusp' | 'yes';
export type PainScore = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type SumatriptanDoseMg = 50 | 100;
export type SumatriptanDayChoice = 'today' | 'yesterday';

export interface PainScaleDefinition {
  readonly score: PainScore;
  readonly label: string;
}

export const PAIN_SCALE: readonly PainScaleDefinition[] = [
  { score: 1, label: 'Mild' },
  { score: 2, label: 'Light' },
  { score: 3, label: 'Noticeable' },
  { score: 4, label: 'Uncomfortable' },
  { score: 5, label: 'Moderate' },
  { score: 6, label: 'Distressing' },
  { score: 7, label: 'Strong' },
  { score: 8, label: 'Severe' },
  { score: 9, label: 'Intense' },
  { score: 10, label: 'Incapacitating' },
] as const;

export const SUMATRIPTAN_DOSES: readonly SumatriptanDoseMg[] = [50, 100] as const;
export const SUMATRIPTAN_DAY_CHOICES: readonly SumatriptanDayChoice[] = [
  'today',
  'yesterday',
] as const;
export const MIGRAINE_TREND_DAYS = 30;
export const MIGRAINE_STATE_VERSION = 2 as const;
export const MAX_MIGRAINE_NOTE_LENGTH = 4000;

export interface MigraineEntry {
  readonly id: string;
  /** Local YYYY-MM-DD date of the check-in (or episode start date for Cusp/Yes). */
  date: DateKey;
  /** ISO-8601 audit timestamp captured at creation. */
  readonly createdAt: string;
  /** ISO-8601 audit timestamp updated on edits. */
  updatedAt: string;
  status: MigraineStatus;
  /** Present iff status === 'yes'. */
  painScore?: PainScore;
  /** Local HH:MM start time (present iff status === 'cusp' | 'yes'). */
  startTime?: string;
  /** Local YYYY-MM-DD end date (present iff resolved on 'cusp' | 'yes'). */
  endDate?: DateKey;
  /** Local HH:MM end time (present iff resolved on 'cusp' | 'yes'). */
  endTime?: string;
  /** Onset note: required non-empty on 'cusp'; optional on 'no' and 'yes'. */
  note?: string;
  /** Additional optional note recorded when a 'cusp' or 'yes' episode is ended. */
  endNote?: string;
}

export interface MigraineEntryInput {
  date: DateKey;
  status: MigraineStatus;
  painScore?: PainScore | null;
  startTime?: string;
  endDate?: DateKey;
  endTime?: string;
  note?: string;
  endNote?: string;
}

export type NormalizedMigraineFields = Omit<MigraineEntry, 'id' | 'createdAt' | 'updatedAt'>;

/** Kept as an alias for legacy v1 backup/storage migration consumers. */
export type SumatriptanEntry = LegacySumatriptanEntry;

export interface MigraineStateV1 {
  version: 1;
  entries: MigraineEntry[];
  medications: LegacySumatriptanEntry[];
}

export interface MigraineState {
  version: 2;
  entries: MigraineEntry[];
  catalog: PainMedication[];
  intakes: MedicationIntake[];
  codeineAlert: CodeineAlertSettings;
}

export interface MigraineStateResult<T = void> {
  state: MigraineState;
  result: Result<T>;
}

export type MigraineTrendLevel = 'empty' | 'clear' | 'cusp' | 'mild' | 'moderate' | 'severe';

export interface DailyMigraineSummary {
  date: DateKey;
  entryCount: number;
  peakStatus: MigraineStatus | null;
  peakPain: PainScore | null;
  hasOngoing: boolean;
  level: MigraineTrendLevel;
}

export function isMigraineStatus(value: unknown): value is MigraineStatus {
  return value === 'no' || value === 'cusp' || value === 'yes';
}

export function isPainScore(value: unknown): value is PainScore {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10;
}

export function isSumatriptanDoseMg(value: unknown): value is SumatriptanDoseMg {
  return value === 50 || value === 100;
}

export function isSumatriptanDayChoice(value: unknown): value is SumatriptanDayChoice {
  return value === 'today' || value === 'yesterday';
}

export function resolveSumatriptanDate(dayChoice: SumatriptanDayChoice, today: DateKey): DateKey {
  return dayChoice === 'today' ? today : addDays(today, -1);
}

export function formatLocalTime(now: Date = new Date()): string {
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function getPainDefinition(score: PainScore): PainScaleDefinition {
  return PAIN_SCALE[score - 1];
}

export function createEmptyMigraineState(): MigraineState {
  return {
    version: 2,
    entries: [],
    catalog: createDefaultPainMedicationCatalog(),
    intakes: [],
    codeineAlert: {},
  };
}

function dedupeById<T extends { id: string }>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function sanitizeLegacySumatriptan(value: unknown): LegacySumatriptanEntry | null {
  if (!isRecord(value)) return null;
  const { id, date, time, doseMg, createdAt, updatedAt } = value;
  if (typeof id !== 'string' || !id.trim()) return null;
  if (!isDateKey(date)) return null;
  if (!isTimeKey(time)) return null;
  if (!isSumatriptanDoseMg(doseMg)) return null;
  if (typeof createdAt !== 'string' || Number.isNaN(Date.parse(createdAt))) return null;
  const resolvedUpdatedAt =
    typeof updatedAt === 'string' && !Number.isNaN(Date.parse(updatedAt)) ? updatedAt : createdAt;
  return {
    id: id.trim(),
    date,
    time,
    doseMg,
    createdAt,
    updatedAt: resolvedUpdatedAt,
  };
}

/**
 * Deterministic, idempotent migration from legacy v1 (Sumatriptan-only) or partial v2
 * migraine state into canonical v2 `MigraineState` with seeded default pain medications.
 */
export function migrateMigraineStateToV2(
  raw: MigraineStateV1 | MigraineState | unknown,
  sanitizedEntries?: MigraineEntry[]
): MigraineState {
  if (!isRecord(raw)) {
    return {
      version: 2,
      entries: sanitizedEntries ? dedupeById(sanitizedEntries) : [],
      catalog: createDefaultPainMedicationCatalog(),
      intakes: [],
      codeineAlert: {},
    };
  }

  const entries = sanitizedEntries
    ? dedupeById(sanitizedEntries)
    : Array.isArray(raw.entries)
      ? dedupeById(raw.entries as MigraineEntry[])
      : [];

  if (raw.version === 1) {
    const legacyMeds = Array.isArray(raw.medications)
      ? raw.medications
          .map(sanitizeLegacySumatriptan)
          .filter((m): m is LegacySumatriptanEntry => m !== null)
      : [];
    const intakes = dedupeById(legacyMeds.map(migrateLegacySumatriptanToIntake));
    return {
      version: 2,
      entries,
      catalog: createDefaultPainMedicationCatalog(),
      intakes,
      codeineAlert: sanitizeCodeineAlertSettings(raw.codeineAlert),
    };
  }

  const parsedCatalog = Array.isArray(raw.catalog)
    ? dedupeById(
        raw.catalog.map(sanitizePainMedication).filter((m): m is PainMedication => m !== null)
      )
    : [];
  const catalog = parsedCatalog.length > 0 ? parsedCatalog : createDefaultPainMedicationCatalog();

  const parsedIntakes = Array.isArray(raw.intakes)
    ? dedupeById(
        raw.intakes.map(sanitizeMedicationIntake).filter((i): i is MedicationIntake => i !== null)
      )
    : [];

  const legacyMeds = Array.isArray(raw.medications)
    ? raw.medications
        .map(sanitizeLegacySumatriptan)
        .filter((m): m is LegacySumatriptanEntry => m !== null)
    : [];
  const intakes =
    legacyMeds.length > 0
      ? dedupeById([...parsedIntakes, ...legacyMeds.map(migrateLegacySumatriptanToIntake)])
      : parsedIntakes;

  return {
    version: 2,
    entries,
    catalog,
    intakes,
    codeineAlert: sanitizeCodeineAlertSettings(raw.codeineAlert),
  };
}

export function isMigraineEntryOngoing(entry: Pick<MigraineEntry, 'status' | 'endTime'>): boolean {
  return (entry.status === 'cusp' || entry.status === 'yes') && !entry.endTime;
}

function parseTimeMinutes(time: string): number {
  const [hStr, mStr] = time.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function formatEpisodeDuration(
  entry: Pick<MigraineEntry, 'date' | 'startTime' | 'endDate' | 'endTime'>
): string | null {
  if (!entry.startTime || !entry.endDate || !entry.endTime) {
    return null;
  }
  if (!isTimeKey(entry.startTime) || !isTimeKey(entry.endTime)) {
    return null;
  }
  const startDayMs = parseLocalDate(entry.date).getTime();
  const endDayMs = parseLocalDate(entry.endDate).getTime();
  const dayDiff = Math.round((endDayMs - startDayMs) / (24 * 60 * 60 * 1000));
  const totalMinutes =
    dayDiff * 24 * 60 + (parseTimeMinutes(entry.endTime) - parseTimeMinutes(entry.startTime));
  if (totalMinutes < 0) return null;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function validateMigraineEntryInput(
  input: MigraineEntryInput,
  today: DateKey
): Result<NormalizedMigraineFields> {
  if (!isDateKey(input.date)) {
    return err('Choose a valid check-in date.');
  }
  if (input.date > today) {
    return err('Migraine check-ins cannot be logged for future dates.');
  }
  if (!isMigraineStatus(input.status)) {
    return err('Select No, Cusp, or Yes for head/eyestrain status.');
  }

  const trimmedNote = input.note?.trim() ?? '';
  if (trimmedNote.length > MAX_MIGRAINE_NOTE_LENGTH) {
    return err(`Migraine note must be ${MAX_MIGRAINE_NOTE_LENGTH} characters or fewer.`);
  }

  if (input.status === 'no') {
    return ok({
      date: input.date,
      status: 'no',
      ...(trimmedNote ? { note: trimmedNote } : {}),
    });
  }

  if (input.status === 'cusp' && !trimmedNote) {
    return err('A note is required when logging Cusp.');
  }

  if (input.status === 'yes' && !isPainScore(input.painScore)) {
    return err('Select a pain score from 1 to 10 when logging Yes.');
  }

  const startTime = input.startTime?.trim() ?? '';
  if (!isTimeKey(startTime)) {
    return err('Enter a valid start time (HH:MM).');
  }

  const endTime = input.endTime?.trim() ?? '';
  let resolvedEndDate: DateKey | undefined;
  let resolvedEndTime: string | undefined;

  if (endTime !== '') {
    if (!isTimeKey(endTime)) {
      return err('Enter a valid end time (HH:MM).');
    }
    const candidateEndDate = input.endDate?.trim() ? input.endDate.trim() : input.date;
    if (!isDateKey(candidateEndDate)) {
      return err('Enter a valid end date.');
    }
    if (candidateEndDate > today) {
      return err('End date cannot be in the future.');
    }
    if (candidateEndDate < input.date || (candidateEndDate === input.date && endTime < startTime)) {
      return err('End time cannot be earlier than start time.');
    }
    resolvedEndDate = candidateEndDate;
    resolvedEndTime = endTime;
  }

  const trimmedEndNote = input.endNote?.trim() ?? '';
  if (trimmedEndNote.length > MAX_MIGRAINE_NOTE_LENGTH) {
    return err(`Migraine note must be ${MAX_MIGRAINE_NOTE_LENGTH} characters or fewer.`);
  }

  return ok({
    date: input.date,
    status: input.status,
    ...(input.status === 'yes' ? { painScore: input.painScore as PainScore } : {}),
    startTime,
    ...(resolvedEndDate && resolvedEndTime
      ? {
          endDate: resolvedEndDate,
          endTime: resolvedEndTime,
          ...(trimmedEndNote ? { endNote: trimmedEndNote } : {}),
        }
      : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
  });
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

export function logMigraineEntry(
  state: MigraineState,
  input: MigraineEntryInput,
  today: DateKey,
  now: Date = new Date(),
  id?: string
): MigraineStateResult<MigraineEntry> {
  if (Number.isNaN(now.getTime())) {
    return { state, result: err('Invalid check-in timestamp.') };
  }
  const validated = validateMigraineEntryInput(input, today);
  if (!validated.ok) {
    return { state, result: validated };
  }

  const timestamp = now.toISOString();
  const entry: MigraineEntry = {
    id: id?.trim() || createRecordId('migraine', now),
    ...validated.value,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  return {
    state: { ...state, entries: [...state.entries, entry] },
    result: ok(entry),
  };
}

export function updateMigraineEntry(
  state: MigraineState,
  entryId: string,
  input: MigraineEntryInput,
  today: DateKey,
  now: Date = new Date()
): MigraineStateResult<MigraineEntry> {
  if (Number.isNaN(now.getTime())) {
    return { state, result: err('Invalid update timestamp.') };
  }
  const existing = state.entries.find((e) => e.id === entryId);
  if (!existing) {
    return { state, result: err('Migraine entry not found.') };
  }

  const validated = validateMigraineEntryInput(input, today);
  if (!validated.ok) {
    return { state, result: validated };
  }

  const updated: MigraineEntry = {
    id: existing.id,
    ...validated.value,
    createdAt: existing.createdAt,
    updatedAt: now.toISOString(),
  };

  return {
    state: {
      ...state,
      entries: state.entries.map((e) => (e.id === entryId ? updated : e)),
    },
    result: ok(updated),
  };
}

export function resolveOngoingMigraine(
  state: MigraineState,
  entryId: string,
  endDate: DateKey,
  endTime: string,
  today: DateKey,
  endNote?: string,
  now: Date = new Date()
): MigraineStateResult<MigraineEntry> {
  const existing = state.entries.find((e) => e.id === entryId);
  if (!existing) {
    return { state, result: err('Migraine entry not found.') };
  }
  if (existing.status === 'no') {
    return { state, result: err('Clear check-ins do not have an ongoing episode to resolve.') };
  }
  const trimmedEndTime = endTime.trim();
  if (!trimmedEndTime) {
    return { state, result: err('Enter an end time to resolve this ongoing episode.') };
  }

  return updateMigraineEntry(
    state,
    entryId,
    {
      date: existing.date,
      status: existing.status,
      painScore: existing.painScore,
      startTime: existing.startTime,
      endDate,
      endTime: trimmedEndTime,
      note: existing.note,
      endNote: endNote !== undefined ? endNote : existing.endNote,
    },
    today,
    now
  );
}

export function deleteMigraineEntry(state: MigraineState, entryId: string): MigraineState {
  const nextEntries = state.entries.filter((e) => e.id !== entryId);
  return nextEntries.length === state.entries.length ? state : { ...state, entries: nextEntries };
}

export function addPainMedication(
  state: MigraineState,
  input: PainMedicationInput,
  now: Date = new Date(),
  id?: string
): MigraineStateResult<PainMedication> {
  const { catalog, result } = addPainMedicationToCatalog(state.catalog, input, now, id);
  return result.ok ? { state: { ...state, catalog }, result } : { state, result };
}

export function updatePainMedication(
  state: MigraineState,
  medicationId: string,
  input: PainMedicationInput,
  now: Date = new Date()
): MigraineStateResult<PainMedication> {
  const { catalog, result } = updatePainMedicationInCatalog(
    state.catalog,
    medicationId,
    input,
    now
  );
  return result.ok ? { state: { ...state, catalog }, result } : { state, result };
}

export function archivePainMedication(
  state: MigraineState,
  medicationId: string,
  now: Date = new Date()
): MigraineState {
  const catalog = archivePainMedicationInCatalog(state.catalog, medicationId, now);
  return { ...state, catalog };
}

export function restorePainMedication(
  state: MigraineState,
  medicationId: string,
  now: Date = new Date()
): MigraineState {
  const catalog = restorePainMedicationInCatalog(state.catalog, medicationId, now);
  return { ...state, catalog };
}

export function deletePainMedication(state: MigraineState, medicationId: string): MigraineState {
  const catalog = deletePainMedicationFromCatalog(state.catalog, medicationId);
  return catalog.length === state.catalog.length ? state : { ...state, catalog };
}

export function logMedicationIntake(
  state: MigraineState,
  input: MedicationIntakeInput,
  today: DateKey,
  now: Date = new Date(),
  id?: string
): MigraineStateResult<MedicationIntake> {
  const result = createMedicationIntakeRecord(state.catalog, input, today, now, id);
  if (!result.ok) {
    return { state, result };
  }
  return {
    state: { ...state, intakes: [...state.intakes, result.value] },
    result,
  };
}

export function updateMedicationIntake(
  state: MigraineState,
  intakeId: string,
  input: MedicationIntakeUpdateInput,
  now: Date = new Date()
): MigraineStateResult<MedicationIntake> {
  const { intakes, result } = updateMedicationIntakeRecord(state.intakes, intakeId, input, now);
  return result.ok ? { state: { ...state, intakes }, result } : { state, result };
}

export function deleteMedicationIntake(state: MigraineState, intakeId: string): MigraineState {
  const nextIntakes = state.intakes.filter((item) => item.id !== intakeId);
  return nextIntakes.length === state.intakes.length ? state : { ...state, intakes: nextIntakes };
}

export function updateCodeineAlertSettings(
  state: MigraineState,
  patch: Partial<CodeineAlertSettings>
): MigraineStateResult<CodeineAlertSettings> {
  const mergedSnooze =
    'snoozedUntil' in patch ? patch.snoozedUntil : state.codeineAlert.snoozedUntil;
  if (mergedSnooze !== undefined && mergedSnooze !== '' && !isDateKey(mergedSnooze)) {
    return { state, result: err('Choose a valid snooze date.') };
  }
  const mergedNote =
    'prescriberPlanNote' in patch
      ? (patch.prescriberPlanNote?.trim() ?? '')
      : (state.codeineAlert.prescriberPlanNote ?? '');
  if (mergedNote.length > MAX_CODEINE_PLAN_NOTE_LENGTH) {
    return {
      state,
      result: err(
        `Prescriber plan note must be ${MAX_CODEINE_PLAN_NOTE_LENGTH} characters or fewer.`
      ),
    };
  }
  const codeineAlert: CodeineAlertSettings = {
    ...(mergedSnooze ? { snoozedUntil: mergedSnooze } : {}),
    ...(mergedNote ? { prescriberPlanNote: mergedNote } : {}),
  };
  return {
    state: { ...state, codeineAlert },
    result: ok(codeineAlert),
  };
}

export function getMigraineEntriesForDate(state: MigraineState, date: DateKey): MigraineEntry[] {
  return state.entries
    .filter((entry) => entry.date === date)
    .sort((a, b) => {
      const timeCmp = (a.startTime ?? '').localeCompare(b.startTime ?? '');
      return timeCmp !== 0 ? timeCmp : a.createdAt.localeCompare(b.createdAt);
    });
}

export function getIntakesForDate(state: MigraineState, date: DateKey): MedicationIntake[] {
  return getMedicationIntakesForDate(state.intakes, date);
}

export function getPainMedicationSafetySummary(
  state: MigraineState,
  today: DateKey,
  targetDate: DateKey = today
): PainMedicationSafetySummary {
  return evaluatePainMedicationSafety(state.intakes, today, targetDate, state.codeineAlert);
}

export function getOpenOngoingMigrainesBeforeDate(
  state: MigraineState,
  today: DateKey
): MigraineEntry[] {
  return state.entries
    .filter((entry) => isMigraineEntryOngoing(entry) && entry.date < today)
    .sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = (a.startTime ?? '').localeCompare(b.startTime ?? '');
      return timeCmp !== 0 ? timeCmp : a.createdAt.localeCompare(b.createdAt);
    });
}

function episodeOverlapsDate(entry: MigraineEntry, date: DateKey, today: DateKey): boolean {
  if (entry.status === 'no') {
    return entry.date === date;
  }
  const effectiveEnd = entry.endDate ?? today;
  return entry.date <= date && effectiveEnd >= date;
}

export function getDailyMigraineSummary(
  state: MigraineState,
  date: DateKey,
  today: DateKey
): DailyMigraineSummary {
  let entryCount = 0;
  let hasNo = false;
  let hasCusp = false;
  let peakPain: PainScore | null = null;
  let hasOngoing = false;

  for (const entry of state.entries) {
    if (entry.date === date) {
      entryCount += 1;
    }
    if (!episodeOverlapsDate(entry, date, today)) {
      continue;
    }
    if (entry.status === 'no') {
      hasNo = true;
    } else if (entry.status === 'cusp') {
      hasCusp = true;
      if (isMigraineEntryOngoing(entry)) hasOngoing = true;
    } else if (entry.status === 'yes') {
      if (entry.painScore !== undefined && (peakPain === null || entry.painScore > peakPain)) {
        peakPain = entry.painScore;
      }
      if (isMigraineEntryOngoing(entry)) hasOngoing = true;
    }
  }

  if (peakPain !== null) {
    const level: MigraineTrendLevel =
      peakPain <= 3 ? 'mild' : peakPain <= 7 ? 'moderate' : 'severe';
    return { date, entryCount, peakStatus: 'yes', peakPain, hasOngoing, level };
  }
  if (hasCusp) {
    return { date, entryCount, peakStatus: 'cusp', peakPain: null, hasOngoing, level: 'cusp' };
  }
  if (hasNo) {
    return {
      date,
      entryCount,
      peakStatus: 'no',
      peakPain: null,
      hasOngoing: false,
      level: 'clear',
    };
  }
  return { date, entryCount, peakStatus: null, peakPain: null, hasOngoing: false, level: 'empty' };
}

export function getMigraineTrendDays(
  state: MigraineState,
  today: DateKey,
  totalDays: number = MIGRAINE_TREND_DAYS
): DailyMigraineSummary[] {
  return getDateRange(today, totalDays).map((date) => getDailyMigraineSummary(state, date, today));
}

export function describeMigraineDay(summary: DailyMigraineSummary): string {
  const label = formatDisplayDate(summary.date);
  if (summary.peakStatus === null) {
    return `${label}: No migraine check-ins`;
  }
  if (summary.peakStatus === 'no') {
    return `${label}: Clear (No migraine / eyestrain)`;
  }
  if (summary.peakStatus === 'cusp') {
    return `${label}: Cusp (head/eyestrain warning${summary.hasOngoing ? ', ongoing' : ''})`;
  }
  return `${label}: Migraine — peak pain ${summary.peakPain} / 10${summary.hasOngoing ? ' (ongoing)' : ''}`;
}

export function getDailyMedicationSummary(
  state: MigraineState,
  date: DateKey
): DailyMedicationSummary {
  return summarizeMedicationDay(state.intakes, date);
}

export function getMedicationTrendDays(
  state: MigraineState,
  today: DateKey,
  totalDays: number = MIGRAINE_TREND_DAYS
): DailyMedicationSummary[] {
  return getDateRange(today, totalDays).map((date) => getDailyMedicationSummary(state, date));
}
