import { canonicalizeCategories, MAX_CATEGORY_NAME_LENGTH } from './categories';
import { isDateKey } from './dates';
import { isRecord, isValidIsoTimestamp } from './guards';
import { parseDateOverride, serializeOverrides, type RawDateOverride } from './overrides';
import {
  MAX_JOURNAL_HTML_LENGTH,
  MAX_JOURNAL_PLAIN_TEXT_LENGTH,
  MAX_JOURNAL_TEMPLATE_ID_LENGTH,
  createEmptyJournalState,
  extractPlainText,
  normalizeTemplateId,
  sanitizeJournalHtml,
  type JournalEntry,
  type JournalState,
} from './journal';
import {
  MAX_MIGRAINE_NOTE_LENGTH,
  createEmptyMigraineState,
  isMigraineStatus,
  isPainScore,
  isSumatriptanDoseMg,
  migrateMigraineStateToV2,
  type MigraineEntry,
  type MigraineState,
  type SumatriptanEntry,
} from './migraine';
import {
  createDefaultPainMedicationCatalog,
  isMedicationClass,
  isTimeKey,
  isValidTabletCount,
  MAX_CODEINE_PLAN_NOTE_LENGTH,
  MAX_FREQUENCY_LENGTH,
  MAX_INTAKE_NOTE_LENGTH,
  MAX_MEDICATION_NAME_LENGTH,
  MAX_STRENGTH_LABEL_LENGTH,
  normalizeActiveIngredients,
  normalizeIngredientTags,
  type ActiveIngredient,
  type CodeineAlertSettings,
  type MedicationIntake,
  type PainMedication,
} from './painMedications';
import {
  MAX_MOOD_NOTE_LENGTH,
  createEmptyMoodState,
  isMoodScore,
  type MoodEntry,
  type MoodNote,
  type MoodState,
} from './mood';
import { MAX_HABIT_NAME_LENGTH, MAX_HABIT_NOTE_LENGTH } from './schedule';
import {
  MAX_STRESS_NOTE_LENGTH,
  createEmptyStressState,
  isStressDomain,
  isStressScore,
  type StressEntry,
  type StressNote,
  type StressState,
} from './stress';
import {
  DEFAULT_CATEGORIES,
  MAX_SHIELDS,
  MIGRAINE_HABIT_ID,
  MOOD_HABIT_ID,
  err,
  isSystemHabit,
  ok,
  type DateOverride,
  type Habit,
  type InactivePeriod,
  type Result,
  type ShieldLedger,
  type SystemHabitKind,
  type TargetChange,
  type TrackerState,
} from './types';

export const BACKUP_FORMAT = 'habit-tracker-backup' as const;
export const BACKUP_SCHEMA_VERSION = 2 as const;

export type ThemePreference = 'light' | 'dark';
export type BackupSourceFormat = 'backup-v2' | 'backup-v1' | 'legacy-tracker-v1';

export interface BackupPreferencesSnapshot {
  theme: ThemePreference | null;
  groupByCategory: boolean;
}

export interface SerializedTrackerState extends Omit<TrackerState, 'overrides'> {
  overrides: Record<string, RawDateOverride>;
}

export interface HabitTrackerBackupV2 {
  format: typeof BACKUP_FORMAT;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: string;
  data: {
    tracker: SerializedTrackerState;
    mood: MoodState;
    migraine: MigraineState;
    stress: StressState;
    journal: JournalState;
    preferences: BackupPreferencesSnapshot;
  };
}

/** Backwards-compatible alias. */
export type HabitTrackerBackupV1 = HabitTrackerBackupV2;

export interface NormalizedBackupData {
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  sourceFormat: BackupSourceFormat;
  exportedAt: string | null;
  tracker: TrackerState;
  mood: MoodState;
  migraine: MigraineState;
  stress: StressState;
  journal: JournalState;
  preferences: BackupPreferencesSnapshot;
}

export interface BackupSummary {
  sourceFormat: BackupSourceFormat;
  exportedAt: string | null;
  habitCount: number;
  customHabitCount: number;
  completionDayCount: number;
  moodEntryCount: number;
  migraineEntryCount: number;
  medicationCatalogCount: number;
  medicationEntryCount: number;
  stressEntryCount: number;
  journalEntryCount: number;
}

export interface CreateBackupPayloadInput {
  tracker: TrackerState;
  mood?: MoodState;
  migraine?: MigraineState;
  stress?: StressState;
  journal?: JournalState;
  preferences?: Partial<BackupPreferencesSnapshot>;
  exportedAt?: string | Date;
}

function parseHabitDateKey(
  key: string,
  habitIds: Set<string>,
  sectionLabel: string
): Result<{ habitId: string; date: string }> {
  const sep = key.lastIndexOf(':');
  if (sep <= 0) {
    return err(`Invalid ${sectionLabel} key "${key}": expected "<habitId>:YYYY-MM-DD".`);
  }
  const habitId = key.slice(0, sep);
  const datePart = key.slice(sep + 1);
  if (!isDateKey(datePart)) {
    return err(`Invalid ${sectionLabel} key "${key}": date must use YYYY-MM-DD format.`);
  }
  if (!habitIds.has(habitId)) {
    return err(`Invalid ${sectionLabel} key "${key}": references unknown habit "${habitId}".`);
  }
  return ok({ habitId, date: datePart });
}

function validateInactivePeriods(
  value: unknown,
  habitId: string
): Result<InactivePeriod[] | undefined> {
  if (value === undefined) {
    return ok(undefined);
  }
  if (!Array.isArray(value)) {
    return err(`Habit "${habitId}" has an invalid inactivePeriods list.`);
  }
  const periods: InactivePeriod[] = [];
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    if (!isRecord(item)) {
      return err(`Habit "${habitId}" has a malformed inactive period at index ${i}.`);
    }
    if (item.kind !== 'paused' && item.kind !== 'ended') {
      return err(`Habit "${habitId}" has an invalid inactive period kind at index ${i}.`);
    }
    if (!isDateKey(item.startDate)) {
      return err(`Habit "${habitId}" has an invalid inactive period startDate at index ${i}.`);
    }
    if (item.endDate !== undefined) {
      if (!isDateKey(item.endDate) || item.endDate <= item.startDate) {
        return err(`Habit "${habitId}" has an invalid inactive period endDate at index ${i}.`);
      }
      periods.push({ kind: item.kind, startDate: item.startDate, endDate: item.endDate });
    } else {
      periods.push({ kind: item.kind, startDate: item.startDate });
    }
  }
  return ok(periods.length > 0 ? periods : undefined);
}

function validateTargetHistory(
  value: unknown,
  habitId: string
): Result<TargetChange[] | undefined> {
  if (value === undefined) {
    return ok(undefined);
  }
  if (!Array.isArray(value)) {
    return err(`Habit "${habitId}" has an invalid targetHistory list.`);
  }
  const byDate = new Map<string, number>();
  for (let i = 0; i < value.length; i += 1) {
    const item = value[i];
    if (!isRecord(item)) {
      return err(`Habit "${habitId}" has a malformed targetHistory entry at index ${i}.`);
    }
    if (!isDateKey(item.effectiveFrom)) {
      return err(`Habit "${habitId}" has an invalid targetHistory date at index ${i}.`);
    }
    if (
      typeof item.targetPerDay !== 'number' ||
      !Number.isInteger(item.targetPerDay) ||
      item.targetPerDay < 1
    ) {
      return err(`Habit "${habitId}" has an invalid targetHistory targetPerDay at index ${i}.`);
    }
    byDate.set(item.effectiveFrom, item.targetPerDay);
  }
  if (byDate.size === 0) {
    return ok(undefined);
  }
  const sorted = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([effectiveFrom, targetPerDay]) => ({ effectiveFrom, targetPerDay }));
  return ok(sorted);
}

function validateHabit(value: unknown, index: number, seenIds: Set<string>): Result<Habit> {
  if (!isRecord(value)) {
    return err(`Habit at index ${index} must be an object.`);
  }
  const {
    id,
    name,
    targetPerDay,
    weekdays,
    createdAt,
    category,
    note,
    inactivePeriods,
    targetHistory,
    systemKind,
  } = value;

  if (typeof id !== 'string' || !id.trim()) {
    return err(`Habit at index ${index} is missing a valid id.`);
  }
  const trimmedId = id.trim();
  if (trimmedId.length > 128) {
    return err(`Habit id "${trimmedId}" exceeds 128 characters.`);
  }
  if (seenIds.has(trimmedId)) {
    return err(`Duplicate habit id "${trimmedId}" found in backup.`);
  }
  seenIds.add(trimmedId);

  if (typeof name !== 'string' || !name.trim()) {
    return err(`Habit "${trimmedId}" is missing a non-empty name.`);
  }
  const trimmedName = name.trim();
  if (trimmedName.length > MAX_HABIT_NAME_LENGTH) {
    return err(`Habit "${trimmedId}" name exceeds ${MAX_HABIT_NAME_LENGTH} characters.`);
  }
  if (typeof targetPerDay !== 'number' || !Number.isInteger(targetPerDay) || targetPerDay < 1) {
    return err(`Habit "${id}" must have an integer targetPerDay of at least 1.`);
  }
  if (!Array.isArray(weekdays) || weekdays.length === 0) {
    return err(`Habit "${id}" must have at least one weekday.`);
  }
  const validDays = new Set<number>();
  for (const day of weekdays) {
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 0 || day > 6) {
      return err(`Habit "${id}" contains an invalid weekday value.`);
    }
    validDays.add(day);
  }
  const sortedDays = Array.from(validDays).sort((a, b) => a - b);

  if (!isDateKey(createdAt)) {
    return err(`Habit "${id}" has an invalid createdAt date.`);
  }

  if (category !== undefined && typeof category !== 'string') {
    return err(`Habit "${id}" has a non-string category.`);
  }
  if (note !== undefined && typeof note !== 'string') {
    return err(`Habit "${id}" has a non-string note.`);
  }

  const periodsRes = validateInactivePeriods(inactivePeriods, id);
  if (!periodsRes.ok) return periodsRes;

  const targetHistoryRes = validateTargetHistory(targetHistory, id);
  if (!targetHistoryRes.ok) return targetHistoryRes;

  let resolvedSystemKind: SystemHabitKind | undefined;
  if (systemKind !== undefined) {
    if (systemKind !== 'mood' && systemKind !== 'migraine') {
      return err(`Habit "${id}" has an unsupported systemKind "${String(systemKind)}".`);
    }
    resolvedSystemKind = systemKind;
  } else if (id === MOOD_HABIT_ID) {
    resolvedSystemKind = 'mood';
  } else if (id === MIGRAINE_HABIT_ID) {
    resolvedSystemKind = 'migraine';
  }

  const trimmedCategory = typeof category === 'string' ? category.trim() : '';
  if (trimmedCategory.length > MAX_CATEGORY_NAME_LENGTH) {
    return err(`Habit "${trimmedId}" category exceeds ${MAX_CATEGORY_NAME_LENGTH} characters.`);
  }
  const trimmedNote = typeof note === 'string' ? note.trim() : '';
  if (trimmedNote.length > MAX_HABIT_NOTE_LENGTH) {
    return err(`Habit "${trimmedId}" note exceeds ${MAX_HABIT_NOTE_LENGTH} characters.`);
  }

  return ok({
    id: trimmedId,
    name: trimmedName,
    targetPerDay,
    weekdays: sortedDays,
    createdAt,
    ...(trimmedCategory ? { category: trimmedCategory } : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
    ...(periodsRes.value ? { inactivePeriods: periodsRes.value } : {}),
    ...(targetHistoryRes.value ? { targetHistory: targetHistoryRes.value } : {}),
    ...(resolvedSystemKind ? { systemKind: resolvedSystemKind } : {}),
  });
}

function validateCategories(
  rawCategories: unknown,
  habits: Habit[]
): Result<{ categories: string[]; habits: Habit[] }> {
  const rawList: string[] = [];

  if (rawCategories !== undefined) {
    if (!Array.isArray(rawCategories)) {
      return err('Tracker categories must be an array of strings.');
    }
    for (let i = 0; i < rawCategories.length; i += 1) {
      const item = rawCategories[i];
      if (typeof item !== 'string') {
        return err(`Tracker category at index ${i} must be a string.`);
      }
      const trimmed = item.trim();
      if (trimmed.length > MAX_CATEGORY_NAME_LENGTH) {
        return err(
          `Tracker category at index ${i} exceeds ${MAX_CATEGORY_NAME_LENGTH} characters.`
        );
      }
      if (trimmed) rawList.push(trimmed);
    }
  }

  const baseCategories = rawList.length > 0 ? rawList : [...DEFAULT_CATEGORIES];
  return ok(canonicalizeCategories(baseCategories, habits));
}

function validateShields(
  rawShields: unknown,
  habitIds: Set<string>,
  systemHabitIds: Set<string>
): Result<ShieldLedger> {
  if (rawShields === undefined) {
    return ok({ count: 0, protectedDays: {} });
  }
  if (!isRecord(rawShields)) {
    return err('Tracker shields field must be an object.');
  }
  const { count, protectedDays } = rawShields;
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > MAX_SHIELDS) {
    return err(`Tracker shields.count must be an integer between 0 and ${MAX_SHIELDS}.`);
  }
  const normalizedProtectedDays: Record<string, true> = {};
  if (protectedDays !== undefined) {
    if (!isRecord(protectedDays)) {
      return err('Tracker shields.protectedDays must be an object.');
    }
    for (const [key, val] of Object.entries(protectedDays)) {
      if (val !== true) {
        return err(`Invalid shields.protectedDays value for "${key}": expected true.`);
      }
      const parsedKey = parseHabitDateKey(key, habitIds, 'shields.protectedDays');
      if (!parsedKey.ok) return parsedKey;
      if (systemHabitIds.has(parsedKey.value.habitId)) {
        return err(
          `Invalid shields.protectedDays key "${key}": built-in habits cannot use Shields.`
        );
      }
      normalizedProtectedDays[key] = true;
    }
  }
  return ok({
    count,
    protectedDays: normalizedProtectedDays,
  });
}

function validateTrackerSection(raw: unknown): Result<TrackerState> {
  if (!isRecord(raw)) {
    return err('Backup tracker section must be an object.');
  }
  if (raw.version !== 1) {
    return err(`Unsupported tracker data version: ${String(raw.version)}.`);
  }
  if (!Array.isArray(raw.habits)) {
    return err('Backup tracker section is missing a valid habits array.');
  }
  if (!isRecord(raw.overrides)) {
    return err('Backup tracker section is missing a valid overrides object.');
  }
  if (!isRecord(raw.completions)) {
    return err('Backup tracker section is missing a valid completions object.');
  }

  const seenIds = new Set<string>();
  const habits: Habit[] = [];
  for (let i = 0; i < raw.habits.length; i += 1) {
    const habitRes = validateHabit(raw.habits[i], i, seenIds);
    if (!habitRes.ok) return habitRes;
    habits.push(habitRes.value);
  }

  const categoriesRes = validateCategories(raw.categories, habits);
  if (!categoriesRes.ok) return categoriesRes;

  const overrides: Record<string, DateOverride> = {};
  for (const [key, value] of Object.entries(raw.overrides)) {
    const keyRes = parseHabitDateKey(key, seenIds, 'override');
    if (!keyRes.ok) return keyRes;
    const overrideRes = parseDateOverride(value, key);
    if (!overrideRes.ok) return overrideRes;
    overrides[key] = overrideRes.value;
  }

  const completions: Record<string, boolean[]> = {};
  for (const [key, value] of Object.entries(raw.completions)) {
    const keyRes = parseHabitDateKey(key, seenIds, 'completion');
    if (!keyRes.ok) return keyRes;
    if (!Array.isArray(value) || !value.every((slot) => typeof slot === 'boolean')) {
      return err(`Completion slots for "${key}" must be an array of booleans.`);
    }
    completions[key] = [...value];
  }

  const systemHabitIds = new Set(habits.filter((h) => isSystemHabit(h)).map((h) => h.id));
  const shieldsRes = validateShields(raw.shields, seenIds, systemHabitIds);
  if (!shieldsRes.ok) return shieldsRes;

  const extraTargets: Record<string, number> = {};
  if (raw.extraTargets !== undefined) {
    if (!isRecord(raw.extraTargets)) {
      return err('Tracker extraTargets field must be an object.');
    }
    for (const [key, value] of Object.entries(raw.extraTargets)) {
      const keyRes = parseHabitDateKey(key, seenIds, 'extraTargets');
      if (!keyRes.ok) return keyRes;
      if (systemHabitIds.has(keyRes.value.habitId)) {
        return err(`Invalid extraTargets key "${key}": built-in habits cannot have extra slots.`);
      }
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
        return err(`Extra target for "${key}" must be a non-negative integer.`);
      }
      if (value > 0) {
        extraTargets[key] = value;
      }
    }
  }

  return ok({
    version: 1,
    habits: categoriesRes.value.habits,
    categories: categoriesRes.value.categories,
    overrides,
    completions,
    shields: shieldsRes.value,
    ...(Object.keys(extraTargets).length > 0 ? { extraTargets } : {}),
  });
}

function validateMoodNote(
  rawNote: unknown,
  entryId: string,
  fallbackTimestamp: string
): Result<MoodNote | undefined> {
  if (rawNote === undefined) {
    return ok(undefined);
  }
  if (!isRecord(rawNote)) {
    return err(`Mood entry "${entryId}" has a malformed note object.`);
  }
  if (typeof rawNote.text !== 'string' || !rawNote.text.trim()) {
    return err(`Mood entry "${entryId}" note text must be a non-empty string.`);
  }
  const trimmedText = rawNote.text.trim();
  if (trimmedText.length > MAX_MOOD_NOTE_LENGTH) {
    return err(`Mood entry "${entryId}" note exceeds ${MAX_MOOD_NOTE_LENGTH} characters.`);
  }
  if (rawNote.createdAt !== undefined && !isValidIsoTimestamp(rawNote.createdAt)) {
    return err(`Mood entry "${entryId}" note has an invalid createdAt timestamp.`);
  }
  if (rawNote.updatedAt !== undefined && !isValidIsoTimestamp(rawNote.updatedAt)) {
    return err(`Mood entry "${entryId}" note has an invalid updatedAt timestamp.`);
  }
  const createdAt = rawNote.createdAt ?? fallbackTimestamp;
  const updatedAt = rawNote.updatedAt ?? createdAt;
  return ok({
    text: rawNote.text.trim(),
    createdAt,
    updatedAt,
  });
}

function validateMoodSection(raw: unknown): Result<MoodState> {
  if (raw === undefined) {
    return ok(createEmptyMoodState());
  }
  if (!isRecord(raw)) {
    return err('Backup mood section must be an object.');
  }
  if (raw.version !== 1) {
    return err(`Unsupported mood data version: ${String(raw.version)}.`);
  }
  if (!Array.isArray(raw.entries)) {
    return err('Backup mood section is missing a valid entries array.');
  }

  const seenIds = new Set<string>();
  const entries: MoodEntry[] = [];
  for (let i = 0; i < raw.entries.length; i += 1) {
    const item = raw.entries[i];
    if (!isRecord(item)) {
      return err(`Mood entry at index ${i} must be an object.`);
    }
    const { id, score, createdAt, date, dayOfWeek, hourOfDay, note } = item;
    if (typeof id !== 'string' || !id.trim()) {
      return err(`Mood entry at index ${i} is missing a valid id.`);
    }
    const trimmedId = id.trim();
    if (seenIds.has(trimmedId)) {
      return err(`Duplicate mood entry id "${trimmedId}" found in backup.`);
    }
    seenIds.add(trimmedId);

    if (!isMoodScore(score)) {
      return err(`Mood entry "${trimmedId}" has an invalid score (must be 1 to 10).`);
    }
    if (!isValidIsoTimestamp(createdAt)) {
      return err(`Mood entry "${trimmedId}" has an invalid createdAt timestamp.`);
    }
    if (!isDateKey(date)) {
      return err(`Mood entry "${trimmedId}" has an invalid date.`);
    }
    if (
      typeof dayOfWeek !== 'number' ||
      !Number.isInteger(dayOfWeek) ||
      dayOfWeek < 0 ||
      dayOfWeek > 6
    ) {
      return err(`Mood entry "${trimmedId}" has an invalid dayOfWeek.`);
    }
    if (
      typeof hourOfDay !== 'number' ||
      !Number.isInteger(hourOfDay) ||
      hourOfDay < 0 ||
      hourOfDay > 23
    ) {
      return err(`Mood entry "${trimmedId}" has an invalid hourOfDay.`);
    }

    const noteRes = validateMoodNote(note, trimmedId, createdAt);
    if (!noteRes.ok) return noteRes;

    entries.push({
      id: trimmedId,
      score,
      createdAt,
      date,
      dayOfWeek,
      hourOfDay,
      ...(noteRes.value ? { note: noteRes.value } : {}),
    });
  }

  return ok({ version: 1, entries });
}

function validateMigraineEntry(
  item: unknown,
  index: number,
  seenIds: Set<string>
): Result<MigraineEntry> {
  if (!isRecord(item)) {
    return err(`Migraine entry at index ${index} must be an object.`);
  }
  const {
    id,
    date,
    createdAt,
    updatedAt,
    status,
    painScore,
    startTime,
    endDate,
    endTime,
    note,
    endNote,
  } = item;

  if (typeof id !== 'string' || !id.trim()) {
    return err(`Migraine entry at index ${index} is missing a valid id.`);
  }
  const trimmedId = id.trim();
  if (seenIds.has(trimmedId)) {
    return err(`Duplicate migraine entry id "${trimmedId}" found in backup.`);
  }
  seenIds.add(trimmedId);

  if (!isDateKey(date)) {
    return err(`Migraine entry "${trimmedId}" has an invalid date.`);
  }
  if (!isValidIsoTimestamp(createdAt)) {
    return err(`Migraine entry "${trimmedId}" has an invalid createdAt timestamp.`);
  }
  if (updatedAt !== undefined && !isValidIsoTimestamp(updatedAt)) {
    return err(`Migraine entry "${trimmedId}" has an invalid updatedAt timestamp.`);
  }
  const resolvedUpdatedAt = updatedAt ?? createdAt;

  if (!isMigraineStatus(status)) {
    return err(`Migraine entry "${trimmedId}" has an invalid status.`);
  }
  if (note !== undefined && typeof note !== 'string') {
    return err(`Migraine entry "${trimmedId}" has a non-string note.`);
  }
  if (endNote !== undefined && typeof endNote !== 'string') {
    return err(`Migraine entry "${trimmedId}" has a non-string endNote.`);
  }
  const trimmedNote = typeof note === 'string' ? note.trim() : '';
  if (trimmedNote.length > MAX_MIGRAINE_NOTE_LENGTH) {
    return err(
      `Migraine entry "${trimmedId}" note exceeds ${MAX_MIGRAINE_NOTE_LENGTH} characters.`
    );
  }
  const trimmedEndNote = typeof endNote === 'string' ? endNote.trim() : '';
  if (trimmedEndNote.length > MAX_MIGRAINE_NOTE_LENGTH) {
    return err(
      `Migraine entry "${trimmedId}" endNote exceeds ${MAX_MIGRAINE_NOTE_LENGTH} characters.`
    );
  }

  if (status === 'no') {
    if (
      painScore !== undefined ||
      startTime !== undefined ||
      endDate !== undefined ||
      endTime !== undefined ||
      trimmedEndNote
    ) {
      return err(
        `Migraine entry "${trimmedId}" with status "no" cannot include painScore or timeframe fields.`
      );
    }
    return ok({
      id: trimmedId,
      date,
      createdAt,
      updatedAt: resolvedUpdatedAt,
      status: 'no',
      ...(trimmedNote ? { note: trimmedNote } : {}),
    });
  }

  if (status === 'cusp') {
    if (!trimmedNote) {
      return err(`Migraine entry "${trimmedId}" with status "cusp" requires a non-empty note.`);
    }
    if (painScore !== undefined) {
      return err(`Migraine entry "${trimmedId}" with status "cusp" cannot include painScore.`);
    }
  } else if (!isPainScore(painScore)) {
    return err(
      `Migraine entry "${trimmedId}" with status "yes" requires a painScore from 1 to 10.`
    );
  }

  if (!isTimeKey(startTime)) {
    return err(`Migraine entry "${trimmedId}" requires a valid HH:MM startTime.`);
  }

  let resolvedEndDate: string | undefined;
  let resolvedEndTime: string | undefined;
  if (endTime !== undefined) {
    if (!isTimeKey(endTime)) {
      return err(`Migraine entry "${trimmedId}" has an invalid endTime.`);
    }
    const candidateEndDate = endDate ?? date;
    if (!isDateKey(candidateEndDate)) {
      return err(`Migraine entry "${trimmedId}" has an invalid endDate.`);
    }
    if (candidateEndDate < date || (candidateEndDate === date && endTime < startTime)) {
      return err(`Migraine entry "${trimmedId}" end timestamp cannot be earlier than start.`);
    }
    resolvedEndDate = candidateEndDate;
    resolvedEndTime = endTime;
  } else if (endDate !== undefined || trimmedEndNote) {
    return err(`Migraine entry "${trimmedId}" cannot specify endDate or endNote without endTime.`);
  }

  return ok({
    id: trimmedId,
    date,
    createdAt,
    updatedAt: resolvedUpdatedAt,
    status,
    ...(status === 'yes' && isPainScore(painScore) ? { painScore } : {}),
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

function validateMedicationEntry(
  item: unknown,
  index: number,
  seenIds: Set<string>
): Result<SumatriptanEntry> {
  if (!isRecord(item)) {
    return err(`Sumatriptan entry at index ${index} must be an object.`);
  }
  const { id, date, time, doseMg, createdAt, updatedAt } = item;
  if (typeof id !== 'string' || !id.trim()) {
    return err(`Sumatriptan entry at index ${index} is missing a valid id.`);
  }
  const trimmedId = id.trim();
  if (seenIds.has(trimmedId)) {
    return err(`Duplicate Sumatriptan entry id "${trimmedId}" found in backup.`);
  }
  seenIds.add(trimmedId);

  if (!isDateKey(date)) {
    return err(`Sumatriptan entry "${trimmedId}" has an invalid date.`);
  }
  if (!isTimeKey(time)) {
    return err(`Sumatriptan entry "${trimmedId}" has an invalid HH:MM time.`);
  }
  if (!isSumatriptanDoseMg(doseMg)) {
    return err(`Sumatriptan entry "${trimmedId}" has an invalid dose (expected 50 or 100 mg).`);
  }
  if (!isValidIsoTimestamp(createdAt)) {
    return err(`Sumatriptan entry "${trimmedId}" has an invalid createdAt timestamp.`);
  }
  if (updatedAt !== undefined && !isValidIsoTimestamp(updatedAt)) {
    return err(`Sumatriptan entry "${trimmedId}" has an invalid updatedAt timestamp.`);
  }
  return ok({
    id: trimmedId,
    date,
    time,
    doseMg,
    createdAt,
    updatedAt: updatedAt ?? createdAt,
  });
}

function validatePainMedicationCatalogItem(
  raw: unknown,
  index: number,
  seenIds: Set<string>
): Result<PainMedication> {
  if (!isRecord(raw)) {
    return err(`Pain medication at index ${index} must be an object.`);
  }
  if (typeof raw.id !== 'string' || !raw.id.trim()) {
    return err(`Pain medication at index ${index} is missing a valid id.`);
  }
  const id = raw.id.trim();
  if (id.length > 100) {
    return err(`Pain medication id "${id}" exceeds 100 characters.`);
  }
  if (seenIds.has(id)) {
    return err(`Duplicate pain medication id "${id}" found in backup.`);
  }
  seenIds.add(id);

  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    return err(`Pain medication "${id}" is missing a valid name.`);
  }
  const name = raw.name.trim();
  if (name.length > MAX_MEDICATION_NAME_LENGTH) {
    return err(`Pain medication "${id}" name exceeds ${MAX_MEDICATION_NAME_LENGTH} characters.`);
  }
  if (!isMedicationClass(raw.medicationClass)) {
    return err(`Pain medication "${id}" has an invalid medicationClass.`);
  }
  if (typeof raw.strengthLabel !== 'string' || !raw.strengthLabel.trim()) {
    return err(`Pain medication "${id}" is missing a valid strengthLabel.`);
  }
  const strengthLabel = raw.strengthLabel.trim();
  if (strengthLabel.length > MAX_STRENGTH_LABEL_LENGTH) {
    return err(
      `Pain medication "${id}" strengthLabel exceeds ${MAX_STRENGTH_LABEL_LENGTH} characters.`
    );
  }
  if (!Array.isArray(raw.activeIngredients)) {
    return err(`Pain medication "${id}" is missing an activeIngredients array.`);
  }
  const ingredientsRes = normalizeActiveIngredients(raw.activeIngredients as ActiveIngredient[]);
  if (!ingredientsRes.ok) {
    return err(`Pain medication "${id}": ${ingredientsRes.error}`);
  }
  if (raw.defaultFrequency !== undefined && typeof raw.defaultFrequency !== 'string') {
    return err(`Pain medication "${id}" has an invalid defaultFrequency.`);
  }
  const trimmedFrequency =
    typeof raw.defaultFrequency === 'string' ? raw.defaultFrequency.trim() : '';
  if (trimmedFrequency.length > MAX_FREQUENCY_LENGTH) {
    return err(
      `Pain medication "${id}" defaultFrequency exceeds ${MAX_FREQUENCY_LENGTH} characters.`
    );
  }
  const defaultFrequency = trimmedFrequency || undefined;
  if (raw.archivedAt !== undefined && !isValidIsoTimestamp(raw.archivedAt)) {
    return err(`Pain medication "${id}" has an invalid archivedAt timestamp.`);
  }
  if (!isValidIsoTimestamp(raw.createdAt)) {
    return err(`Pain medication "${id}" has an invalid createdAt timestamp.`);
  }
  if (raw.updatedAt !== undefined && !isValidIsoTimestamp(raw.updatedAt)) {
    return err(`Pain medication "${id}" has an invalid updatedAt timestamp.`);
  }
  const dosePresetsMg = Array.isArray(raw.dosePresetsMg)
    ? raw.dosePresetsMg.filter(
        (d): d is number => typeof d === 'number' && Number.isFinite(d) && d > 0
      )
    : undefined;

  return ok({
    id,
    name,
    medicationClass: raw.medicationClass,
    strengthLabel,
    ...(dosePresetsMg && dosePresetsMg.length > 0 ? { dosePresetsMg } : {}),
    activeIngredients: ingredientsRes.value,
    ...(defaultFrequency ? { defaultFrequency } : {}),
    ...(raw.isSeeded === true ? { isSeeded: true } : {}),
    ...(typeof raw.archivedAt === 'string' ? { archivedAt: raw.archivedAt } : {}),
    createdAt: raw.createdAt,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : raw.createdAt,
  });
}

function validateMedicationIntakeItem(
  raw: unknown,
  index: number,
  seenIds: Set<string>
): Result<MedicationIntake> {
  if (!isRecord(raw)) {
    return err(`Medication intake at index ${index} must be an object.`);
  }
  if (typeof raw.id !== 'string' || !raw.id.trim()) {
    return err(`Medication intake at index ${index} is missing a valid id.`);
  }
  const id = raw.id.trim();
  if (id.length > 100) {
    return err(`Medication intake id "${id}" exceeds 100 characters.`);
  }
  if (seenIds.has(id)) {
    return err(`Duplicate medication intake id "${id}" found in backup.`);
  }
  seenIds.add(id);

  if (typeof raw.medicationId !== 'string' || !raw.medicationId.trim()) {
    return err(`Medication intake "${id}" is missing a valid medicationId.`);
  }
  const medicationId = raw.medicationId.trim();
  if (medicationId.length > 100) {
    return err(`Medication intake "${id}" medicationId exceeds 100 characters.`);
  }
  if (typeof raw.medicationName !== 'string' || !raw.medicationName.trim()) {
    return err(`Medication intake "${id}" is missing a valid medicationName.`);
  }
  const medicationName = raw.medicationName.trim();
  if (medicationName.length > MAX_MEDICATION_NAME_LENGTH) {
    return err(
      `Medication intake "${id}" medicationName exceeds ${MAX_MEDICATION_NAME_LENGTH} characters.`
    );
  }
  if (!isMedicationClass(raw.medicationClass)) {
    return err(`Medication intake "${id}" has an invalid medicationClass.`);
  }
  if (typeof raw.strengthLabel !== 'string' || !raw.strengthLabel.trim()) {
    return err(`Medication intake "${id}" is missing a valid strengthLabel.`);
  }
  const strengthLabel = raw.strengthLabel.trim();
  if (strengthLabel.length > MAX_STRENGTH_LABEL_LENGTH) {
    return err(
      `Medication intake "${id}" strengthLabel exceeds ${MAX_STRENGTH_LABEL_LENGTH} characters.`
    );
  }
  if (!isValidTabletCount(raw.tabletsTaken)) {
    return err(`Medication intake "${id}" must have tabletsTaken as an integer >= 1.`);
  }
  if (
    raw.doseMg !== undefined &&
    (typeof raw.doseMg !== 'number' || !Number.isFinite(raw.doseMg) || raw.doseMg <= 0)
  ) {
    return err(`Medication intake "${id}" has an invalid doseMg.`);
  }
  if (!Array.isArray(raw.ingredientTags)) {
    return err(`Medication intake "${id}" must include an ingredientTags array.`);
  }
  if (!isDateKey(raw.date)) {
    return err(`Medication intake "${id}" has an invalid date "${String(raw.date)}".`);
  }
  if (!isTimeKey(raw.time)) {
    return err(`Medication intake "${id}" has an invalid time "${String(raw.time)}".`);
  }
  if (raw.note !== undefined && typeof raw.note !== 'string') {
    return err(`Medication intake "${id}" has an invalid note.`);
  }
  if (!isValidIsoTimestamp(raw.createdAt)) {
    return err(`Medication intake "${id}" has an invalid createdAt timestamp.`);
  }
  if (raw.updatedAt !== undefined && !isValidIsoTimestamp(raw.updatedAt)) {
    return err(`Medication intake "${id}" has an invalid updatedAt timestamp.`);
  }

  const trimmedNote = typeof raw.note === 'string' ? raw.note.trim() : '';
  if (trimmedNote.length > MAX_INTAKE_NOTE_LENGTH) {
    return err(`Medication intake "${id}" note exceeds ${MAX_INTAKE_NOTE_LENGTH} characters.`);
  }

  return ok({
    id,
    medicationId,
    medicationName,
    medicationClass: raw.medicationClass,
    strengthLabel,
    ...(typeof raw.doseMg === 'number' ? { doseMg: raw.doseMg } : {}),
    tabletsTaken: raw.tabletsTaken,
    ingredientTags: normalizeIngredientTags(raw.ingredientTags as string[]),
    date: raw.date,
    time: raw.time,
    ...(trimmedNote ? { note: trimmedNote } : {}),
    createdAt: raw.createdAt,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : raw.createdAt,
  });
}

function validateCodeineAlertSection(raw: unknown): Result<CodeineAlertSettings> {
  if (raw === undefined) {
    return ok({});
  }
  if (!isRecord(raw)) {
    return err('Backup codeineAlert section must be an object.');
  }
  if (raw.snoozedUntil !== undefined && !isDateKey(raw.snoozedUntil)) {
    return err(
      `Backup codeineAlert.snoozedUntil has an invalid date "${String(raw.snoozedUntil)}".`
    );
  }
  if (raw.prescriberPlanNote !== undefined && typeof raw.prescriberPlanNote !== 'string') {
    return err('Backup codeineAlert.prescriberPlanNote must be a string.');
  }
  const trimmedNote =
    typeof raw.prescriberPlanNote === 'string' ? raw.prescriberPlanNote.trim() : '';
  if (trimmedNote.length > MAX_CODEINE_PLAN_NOTE_LENGTH) {
    return err(
      `Backup codeineAlert.prescriberPlanNote exceeds ${MAX_CODEINE_PLAN_NOTE_LENGTH} characters.`
    );
  }
  const note = trimmedNote || undefined;
  return ok({
    ...(isDateKey(raw.snoozedUntil) ? { snoozedUntil: raw.snoozedUntil } : {}),
    ...(note ? { prescriberPlanNote: note } : {}),
  });
}

function validateMigraineSection(raw: unknown): Result<MigraineState> {
  if (raw === undefined) {
    return ok(createEmptyMigraineState());
  }
  if (!isRecord(raw)) {
    return err('Backup migraine section must be an object.');
  }
  if (raw.version !== 1 && raw.version !== 2) {
    return err(`Unsupported migraine data version: ${String(raw.version)}.`);
  }
  if (!Array.isArray(raw.entries)) {
    return err('Backup migraine section is missing a valid entries array.');
  }

  const seenEntryIds = new Set<string>();
  const entries: MigraineEntry[] = [];
  for (let i = 0; i < raw.entries.length; i += 1) {
    const entryRes = validateMigraineEntry(raw.entries[i], i, seenEntryIds);
    if (!entryRes.ok) return entryRes;
    entries.push(entryRes.value);
  }

  if (raw.version === 1) {
    const medications: SumatriptanEntry[] = [];
    if (raw.medications !== undefined) {
      if (!Array.isArray(raw.medications)) {
        return err('Backup migraine medications field must be an array.');
      }
      const seenMedIds = new Set<string>();
      for (let i = 0; i < raw.medications.length; i += 1) {
        const medRes = validateMedicationEntry(raw.medications[i], i, seenMedIds);
        if (!medRes.ok) return medRes;
        medications.push(medRes.value);
      }
    }
    return ok(migrateMigraineStateToV2({ version: 1, entries, medications }, entries));
  }

  let catalog: PainMedication[];
  if (raw.catalog === undefined) {
    catalog = createDefaultPainMedicationCatalog();
  } else {
    if (!Array.isArray(raw.catalog)) {
      return err('Backup migraine catalog field must be an array.');
    }
    const seenCatalogIds = new Set<string>();
    catalog = [];
    for (let i = 0; i < raw.catalog.length; i += 1) {
      const itemRes = validatePainMedicationCatalogItem(raw.catalog[i], i, seenCatalogIds);
      if (!itemRes.ok) return itemRes;
      catalog.push(itemRes.value);
    }
    if (catalog.length === 0) {
      catalog = createDefaultPainMedicationCatalog();
    }
  }

  const intakes: MedicationIntake[] = [];
  if (raw.intakes !== undefined) {
    if (!Array.isArray(raw.intakes)) {
      return err('Backup migraine intakes field must be an array.');
    }
    const seenIntakeIds = new Set<string>();
    for (let i = 0; i < raw.intakes.length; i += 1) {
      const intakeRes = validateMedicationIntakeItem(raw.intakes[i], i, seenIntakeIds);
      if (!intakeRes.ok) return intakeRes;
      intakes.push(intakeRes.value);
    }
  }

  const codeineAlertRes = validateCodeineAlertSection(raw.codeineAlert);
  if (!codeineAlertRes.ok) return codeineAlertRes;

  return ok({
    version: 2,
    entries,
    catalog,
    intakes,
    codeineAlert: codeineAlertRes.value,
  });
}

function validateStressNote(
  rawNote: unknown,
  entryId: string,
  fallbackTimestamp: string
): Result<StressNote | undefined> {
  if (rawNote === undefined) {
    return ok(undefined);
  }
  if (!isRecord(rawNote)) {
    return err(`Stress entry "${entryId}" has a malformed note object.`);
  }
  if (typeof rawNote.text !== 'string' || !rawNote.text.trim()) {
    return err(`Stress entry "${entryId}" note text must be a non-empty string.`);
  }
  const trimmedText = rawNote.text.trim();
  if (trimmedText.length > MAX_STRESS_NOTE_LENGTH) {
    return err(`Stress entry "${entryId}" note exceeds ${MAX_STRESS_NOTE_LENGTH} characters.`);
  }
  if (rawNote.createdAt !== undefined && !isValidIsoTimestamp(rawNote.createdAt)) {
    return err(`Stress entry "${entryId}" note has an invalid createdAt timestamp.`);
  }
  if (rawNote.updatedAt !== undefined && !isValidIsoTimestamp(rawNote.updatedAt)) {
    return err(`Stress entry "${entryId}" note has an invalid updatedAt timestamp.`);
  }
  const createdAt = rawNote.createdAt ?? fallbackTimestamp;
  const updatedAt = rawNote.updatedAt ?? createdAt;
  return ok({
    text: rawNote.text.trim(),
    createdAt,
    updatedAt,
  });
}

function validateStressSection(raw: unknown): Result<StressState> {
  if (raw === undefined) {
    return ok(createEmptyStressState());
  }
  if (!isRecord(raw)) {
    return err('Backup stress section must be an object.');
  }
  if (raw.version !== 1) {
    return err(`Unsupported stress data version: ${String(raw.version)}.`);
  }
  if (!Array.isArray(raw.entries)) {
    return err('Backup stress section is missing a valid entries array.');
  }

  const seenIds = new Set<string>();
  const entries: StressEntry[] = [];
  for (let i = 0; i < raw.entries.length; i += 1) {
    const item = raw.entries[i];
    if (!isRecord(item)) {
      return err(`Stress entry at index ${i} must be an object.`);
    }
    const { id, domain, score, createdAt, date, dayOfWeek, hourOfDay, note } = item;
    if (typeof id !== 'string' || !id.trim()) {
      return err(`Stress entry at index ${i} is missing a valid id.`);
    }
    const trimmedId = id.trim();
    if (seenIds.has(trimmedId)) {
      return err(`Duplicate stress entry id "${trimmedId}" found in backup.`);
    }
    seenIds.add(trimmedId);

    if (!isStressDomain(domain)) {
      return err(`Stress entry "${trimmedId}" has an invalid domain (expected "work" or "home").`);
    }
    if (!isStressScore(score)) {
      return err(`Stress entry "${trimmedId}" has an invalid score (must be 1 to 10).`);
    }
    if (!isValidIsoTimestamp(createdAt)) {
      return err(`Stress entry "${trimmedId}" has an invalid createdAt timestamp.`);
    }
    if (!isDateKey(date)) {
      return err(`Stress entry "${trimmedId}" has an invalid date.`);
    }
    if (
      typeof dayOfWeek !== 'number' ||
      !Number.isInteger(dayOfWeek) ||
      dayOfWeek < 0 ||
      dayOfWeek > 6
    ) {
      return err(`Stress entry "${trimmedId}" has an invalid dayOfWeek.`);
    }
    if (
      typeof hourOfDay !== 'number' ||
      !Number.isInteger(hourOfDay) ||
      hourOfDay < 0 ||
      hourOfDay > 23
    ) {
      return err(`Stress entry "${trimmedId}" has an invalid hourOfDay.`);
    }

    const noteRes = validateStressNote(note, trimmedId, createdAt);
    if (!noteRes.ok) return noteRes;

    entries.push({
      id: trimmedId,
      domain,
      score,
      createdAt,
      date,
      dayOfWeek,
      hourOfDay,
      ...(noteRes.value ? { note: noteRes.value } : {}),
    });
  }

  return ok({ version: 1, entries });
}

function validatePreferencesSection(raw: unknown): Result<BackupPreferencesSnapshot> {
  if (raw === undefined) {
    return ok({ theme: null, groupByCategory: false });
  }
  if (!isRecord(raw)) {
    return err('Backup preferences section must be an object.');
  }
  const { theme, groupByCategory } = raw;
  if (theme !== undefined && theme !== null && theme !== 'light' && theme !== 'dark') {
    return err(`Invalid theme preference "${String(theme)}". Expected "light", "dark", or null.`);
  }
  if (groupByCategory !== undefined && typeof groupByCategory !== 'boolean') {
    return err('Invalid groupByCategory preference: expected a boolean.');
  }
  return ok({
    theme: theme ?? null,
    groupByCategory: groupByCategory ?? false,
  });
}

function validateJournalSection(raw: unknown): Result<JournalState> {
  if (raw === undefined) {
    return ok(createEmptyJournalState());
  }
  if (!isRecord(raw)) {
    return err('Backup journal section must be an object.');
  }
  if (raw.version !== 1) {
    return err(`Unsupported journal data version: ${String(raw.version)}.`);
  }
  if (!Array.isArray(raw.entries)) {
    return err('Backup journal section is missing a valid entries array.');
  }

  const seenIds = new Set<string>();
  const entries: JournalEntry[] = [];
  for (let i = 0; i < raw.entries.length; i++) {
    const item = raw.entries[i];
    if (!isRecord(item)) {
      return err(`Journal entry at index ${i} must be an object.`);
    }
    const { id, contentHtml, createdAt, updatedAt, date, templateId } = item;
    if (typeof id !== 'string' || !id.trim()) {
      return err(`Journal entry at index ${i} is missing a valid id.`);
    }
    const trimmedId = id.trim();
    if (seenIds.has(trimmedId)) {
      return err(`Duplicate journal entry id "${trimmedId}" found in backup.`);
    }
    seenIds.add(trimmedId);

    if (typeof contentHtml !== 'string') {
      return err(`Journal entry "${trimmedId}" is missing valid contentHtml.`);
    }
    const sanitizedHtml = sanitizeJournalHtml(contentHtml);
    const plainText = extractPlainText(sanitizedHtml);
    if (!plainText) {
      return err(`Journal entry "${trimmedId}" has empty content.`);
    }
    if (
      sanitizedHtml.length > MAX_JOURNAL_HTML_LENGTH ||
      plainText.length > MAX_JOURNAL_PLAIN_TEXT_LENGTH
    ) {
      return err(`Journal entry "${trimmedId}" exceeds maximum allowed length.`);
    }
    if (!isValidIsoTimestamp(createdAt)) {
      return err(`Journal entry "${trimmedId}" has an invalid createdAt timestamp.`);
    }
    if (!isValidIsoTimestamp(updatedAt)) {
      return err(`Journal entry "${trimmedId}" has an invalid updatedAt timestamp.`);
    }
    if (!isDateKey(date)) {
      return err(`Journal entry "${trimmedId}" has an invalid date.`);
    }
    if (templateId !== null && templateId !== undefined && typeof templateId !== 'string') {
      return err(`Journal entry "${trimmedId}" has an invalid templateId.`);
    }
    if (
      typeof templateId === 'string' &&
      templateId.trim().length > MAX_JOURNAL_TEMPLATE_ID_LENGTH
    ) {
      return err(
        `Journal entry "${trimmedId}" templateId exceeds ${MAX_JOURNAL_TEMPLATE_ID_LENGTH} characters.`
      );
    }

    entries.push({
      id: trimmedId,
      contentHtml: sanitizedHtml,
      plainText,
      createdAt,
      updatedAt,
      date,
      templateId: normalizeTemplateId(templateId),
    });
  }

  return ok({ version: 1, entries });
}

export function createBackupPayload(input: CreateBackupPayloadInput): HabitTrackerBackupV1 {
  const exportedAt =
    input.exportedAt instanceof Date && !Number.isNaN(input.exportedAt.getTime())
      ? input.exportedAt.toISOString()
      : typeof input.exportedAt === 'string' && isValidIsoTimestamp(input.exportedAt)
        ? input.exportedAt
        : new Date().toISOString();

  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    data: {
      tracker: {
        ...input.tracker,
        overrides: serializeOverrides(input.tracker.overrides),
      },
      mood: input.mood ?? createEmptyMoodState(),
      migraine: input.migraine ?? createEmptyMigraineState(),
      stress: input.stress ?? createEmptyStressState(),
      journal: input.journal ?? createEmptyJournalState(),
      preferences: {
        theme: input.preferences?.theme ?? null,
        groupByCategory: input.preferences?.groupByCategory ?? false,
      },
    },
  };
}

export function summarizeBackup(data: NormalizedBackupData): BackupSummary {
  const completionDays = new Set<string>();
  for (const [key, slots] of Object.entries(data.tracker.completions)) {
    if (!slots.some(Boolean)) continue;
    const sep = key.lastIndexOf(':');
    if (sep !== -1) {
      const datePart = key.slice(sep + 1);
      if (isDateKey(datePart)) {
        completionDays.add(datePart);
      }
    }
  }

  const customHabitCount = data.tracker.habits.filter((h) => !isSystemHabit(h)).length;

  return {
    sourceFormat: data.sourceFormat,
    exportedAt: data.exportedAt,
    habitCount: data.tracker.habits.length,
    customHabitCount,
    completionDayCount: completionDays.size,
    moodEntryCount: data.mood.entries.length,
    migraineEntryCount: data.migraine.entries.length,
    medicationCatalogCount: data.migraine.catalog.length,
    medicationEntryCount: data.migraine.intakes.length,
    stressEntryCount: data.stress.entries.length,
    journalEntryCount: data.journal.entries.length,
  };
}

export function validateAndNormalizeBackup(raw: unknown): Result<NormalizedBackupData> {
  if (!isRecord(raw)) {
    return err('Invalid backup: root JSON value must be an object.');
  }

  const looksLikeEnvelope = 'format' in raw || 'schemaVersion' in raw || 'data' in raw;
  if (looksLikeEnvelope) {
    if (raw.format !== BACKUP_FORMAT) {
      return err(`Unsupported backup format "${String(raw.format)}". Expected "${BACKUP_FORMAT}".`);
    }
    if (typeof raw.schemaVersion !== 'number' || !Number.isInteger(raw.schemaVersion)) {
      return err('Backup is missing a valid integer schemaVersion.');
    }
    if (raw.schemaVersion !== 1 && raw.schemaVersion !== BACKUP_SCHEMA_VERSION) {
      return err(
        `Unsupported backup schema version ${raw.schemaVersion}. This app supports versions 1 and ${BACKUP_SCHEMA_VERSION}.`
      );
    }
    if (!isValidIsoTimestamp(raw.exportedAt)) {
      return err('Backup is missing a valid ISO-8601 exportedAt timestamp.');
    }
    if (!isRecord(raw.data)) {
      return err('Backup is missing its data payload.');
    }

    const trackerRes = validateTrackerSection(raw.data.tracker);
    if (!trackerRes.ok) return trackerRes;

    const moodRes = validateMoodSection(raw.data.mood);
    if (!moodRes.ok) return moodRes;

    const migraineRes = validateMigraineSection(raw.data.migraine);
    if (!migraineRes.ok) return migraineRes;

    const stressRes = validateStressSection(raw.data.stress);
    if (!stressRes.ok) return stressRes;

    const journalRes = validateJournalSection(raw.data.journal);
    if (!journalRes.ok) return journalRes;

    const preferencesRes = validatePreferencesSection(raw.data.preferences);
    if (!preferencesRes.ok) return preferencesRes;

    return ok({
      schemaVersion: BACKUP_SCHEMA_VERSION,
      sourceFormat: raw.schemaVersion === 1 ? 'backup-v1' : 'backup-v2',
      exportedAt: raw.exportedAt,
      tracker: trackerRes.value,
      mood: moodRes.value,
      migraine: migraineRes.value,
      stress: stressRes.value,
      journal: journalRes.value,
      preferences: preferencesRes.value,
    });
  }

  const looksLikeLegacyTracker =
    'version' in raw && ('habits' in raw || 'overrides' in raw || 'completions' in raw);
  if (looksLikeLegacyTracker) {
    const trackerRes = validateTrackerSection(raw);
    if (!trackerRes.ok) return trackerRes;
    return ok({
      schemaVersion: BACKUP_SCHEMA_VERSION,
      sourceFormat: 'legacy-tracker-v1',
      exportedAt: null,
      tracker: trackerRes.value,
      mood: createEmptyMoodState(),
      migraine: createEmptyMigraineState(),
      stress: createEmptyStressState(),
      journal: createEmptyJournalState(),
      preferences: { theme: null, groupByCategory: false },
    });
  }

  return err('Unrecognized backup file structure. Please select a Habit Tracker JSON backup.');
}

export function parseBackupJson(jsonText: string): Result<NormalizedBackupData> {
  if (!jsonText.trim()) {
    return err('Backup file is empty.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return err('Invalid backup file: content is not valid JSON.');
  }
  return validateAndNormalizeBackup(parsed);
}
