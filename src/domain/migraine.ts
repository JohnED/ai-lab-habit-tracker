import { addDays, formatDisplayDate, getDateRange, isDateKey, parseLocalDate } from './dates';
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
export const SUMATRIPTAN_DAILY_MAX_MG = 200;
export const MIGRAINE_TREND_DAYS = 30;
export const TIME_KEY_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface MigraineEntry {
  id: string;
  /** Local YYYY-MM-DD date of the check-in (or episode start date for Cusp/Yes). */
  date: DateKey;
  /** ISO-8601 audit timestamp captured at creation. */
  createdAt: string;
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

export interface SumatriptanEntry {
  id: string;
  /** Resolved local YYYY-MM-DD date (today or yesterday when logged). */
  date: DateKey;
  /** Local HH:MM time when Sumatriptan was taken. */
  time: string;
  doseMg: SumatriptanDoseMg;
  createdAt: string;
  updatedAt: string;
}

export interface SumatriptanDoseInput {
  dayChoice: SumatriptanDayChoice;
  time: string;
  doseMg?: SumatriptanDoseMg | null;
}

export interface SumatriptanDoseUpdateInput {
  time: string;
  doseMg?: SumatriptanDoseMg | null;
}

export interface MigraineState {
  version: 1;
  entries: MigraineEntry[];
  medications: SumatriptanEntry[];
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

export type MedicationTrendLevel = 'none' | 'normal' | 'over-limit';

export interface DailyMedicationSummary {
  date: DateKey;
  totalMg: number;
  doseCount: number;
  level: MedicationTrendLevel;
}

export function isTimeKey(value: unknown): value is string {
  return typeof value === 'string' && TIME_KEY_RE.test(value);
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
  return { version: 1, entries: [], medications: [] };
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

export function logSumatriptanDose(
  state: MigraineState,
  input: SumatriptanDoseInput,
  today: DateKey,
  now: Date = new Date(),
  id?: string
): MigraineStateResult<SumatriptanEntry> {
  if (Number.isNaN(now.getTime())) {
    return { state, result: err('Invalid Sumatriptan timestamp.') };
  }
  if (!isDateKey(today)) {
    return { state, result: err('Invalid reference date.') };
  }
  if (!isSumatriptanDayChoice(input.dayChoice)) {
    return { state, result: err('Choose Today or Yesterday for Sumatriptan.') };
  }
  if (!isSumatriptanDoseMg(input.doseMg)) {
    return { state, result: err('Select 50mg or 100mg Sumatriptan before logging.') };
  }
  const trimmedTime = input.time?.trim() ?? '';
  if (!isTimeKey(trimmedTime)) {
    return { state, result: err('Enter a valid time (HH:MM) when Sumatriptan was taken.') };
  }

  const timestamp = now.toISOString();
  const entry: SumatriptanEntry = {
    id: id?.trim() || createRecordId('sumatriptan', now),
    date: resolveSumatriptanDate(input.dayChoice, today),
    time: trimmedTime,
    doseMg: input.doseMg,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  return {
    state: { ...state, medications: [...state.medications, entry] },
    result: ok(entry),
  };
}

export function updateSumatriptanDose(
  state: MigraineState,
  doseId: string,
  input: SumatriptanDoseUpdateInput,
  now: Date = new Date()
): MigraineStateResult<SumatriptanEntry> {
  if (Number.isNaN(now.getTime())) {
    return { state, result: err('Invalid update timestamp.') };
  }
  const existing = state.medications.find((m) => m.id === doseId);
  if (!existing) {
    return { state, result: err('Sumatriptan record not found.') };
  }
  if (!isSumatriptanDoseMg(input.doseMg)) {
    return { state, result: err('Select 50mg or 100mg Sumatriptan.') };
  }
  const trimmedTime = input.time?.trim() ?? '';
  if (!isTimeKey(trimmedTime)) {
    return { state, result: err('Enter a valid time (HH:MM) when Sumatriptan was taken.') };
  }

  const updated: SumatriptanEntry = {
    ...existing,
    doseMg: input.doseMg,
    time: trimmedTime,
    updatedAt: now.toISOString(),
  };

  return {
    state: {
      ...state,
      medications: state.medications.map((m) => (m.id === doseId ? updated : m)),
    },
    result: ok(updated),
  };
}

export function deleteSumatriptanDose(state: MigraineState, doseId: string): MigraineState {
  const nextMedications = state.medications.filter((m) => m.id !== doseId);
  return nextMedications.length === state.medications.length
    ? state
    : { ...state, medications: nextMedications };
}

export function getMigraineEntriesForDate(state: MigraineState, date: DateKey): MigraineEntry[] {
  return state.entries
    .filter((entry) => entry.date === date)
    .sort((a, b) => {
      const timeCmp = (a.startTime ?? '').localeCompare(b.startTime ?? '');
      return timeCmp !== 0 ? timeCmp : a.createdAt.localeCompare(b.createdAt);
    });
}

export function getSumatriptanEntriesForDate(
  state: MigraineState,
  date: DateKey
): SumatriptanEntry[] {
  return state.medications
    .filter((entry) => entry.date === date)
    .sort((a, b) => {
      const timeCmp = a.time.localeCompare(b.time);
      return timeCmp !== 0 ? timeCmp : a.createdAt.localeCompare(b.createdAt);
    });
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
  let totalMg = 0;
  let doseCount = 0;

  for (const med of state.medications) {
    if (med.date !== date) continue;
    totalMg += med.doseMg;
    doseCount += 1;
  }

  const level: MedicationTrendLevel =
    totalMg === 0 ? 'none' : totalMg <= SUMATRIPTAN_DAILY_MAX_MG ? 'normal' : 'over-limit';

  return { date, totalMg, doseCount, level };
}

export function getMedicationTrendDays(
  state: MigraineState,
  today: DateKey,
  totalDays: number = MIGRAINE_TREND_DAYS
): DailyMedicationSummary[] {
  return getDateRange(today, totalDays).map((date) => getDailyMedicationSummary(state, date));
}

export function describeMedicationDay(summary: DailyMedicationSummary): string {
  const label = formatDisplayDate(summary.date);
  if (summary.totalMg === 0) {
    return `${label}: 0mg Sumatriptan`;
  }
  const unit = summary.doseCount === 1 ? 'dose' : 'doses';
  const suffix = summary.totalMg > SUMATRIPTAN_DAILY_MAX_MG ? ' — above 200mg daily max' : '';
  return `${label}: ${summary.totalMg}mg Sumatriptan (${summary.doseCount} ${unit}${suffix})`;
}
