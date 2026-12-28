import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_CATEGORIES,
  MAX_SHIELDS,
  canonicalizeCategories,
  createDefaultPainMedicationCatalog,
  createEmptyJournalState,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  createEmptyTrackerState,
  err,
  extractDateFromKey,
  extractHabitIdFromKey,
  extractPlainText,
  isDateKey,
  isMigraineStatus,
  isMoodScore,
  isPainScore,
  isStressDomain,
  isStressScore,
  isSystemHabit,
  normalizeIngredientTags,
  normalizeTemplateId,
  ok,
  parseDateOverride,
  sanitizeJournalHtml,
  serializeDateOverride,
  type ActiveIngredient,
  type BackupPreferencesSnapshot,
  type DateOverride,
  type Habit,
  type InactivePeriod,
  type JournalEntry,
  type JournalState,
  type MedicationClass,
  type MedicationIntake,
  type MigraineEntry,
  type MigraineState,
  type MoodEntry,
  type MoodState,
  type PainMedication,
  type Result,
  type ShieldLedger,
  type StressEntry,
  type StressState,
  type TargetChange,
  type TrackerState,
} from '../domain/habits';

export const REALTIME_TABLES = [
  'habit_categories',
  'habits',
  'habit_overrides',
  'habit_completions',
  'habit_extra_targets',
  'habit_shields',
  'mood_entries',
  'stress_entries',
  'migraine_entries',
  'pain_medications',
  'medication_intakes',
  'journal_entries',
  'user_preferences',
] as const;

export interface CloudDataset {
  tracker: TrackerState;
  mood: MoodState;
  migraine: MigraineState;
  stress: StressState;
  journal: JournalState;
  preferences: BackupPreferencesSnapshot;
}

export interface CloudFetchResult {
  dataset: CloudDataset;
  isEmpty: boolean;
}

export interface CloudRepository {
  fetchAll: () => Promise<Result<CloudFetchResult>>;
  upsertAll: (dataset: CloudDataset) => Promise<Result<void>>;
  replaceAll: (dataset: CloudDataset) => Promise<Result<void>>;
  syncTracker: (next: TrackerState, prev: TrackerState) => Promise<Result<void>>;
  syncMood: (next: MoodState, prev: MoodState) => Promise<Result<void>>;
  syncStress: (next: StressState, prev: StressState) => Promise<Result<void>>;
  syncMigraine: (next: MigraineState, prev: MigraineState) => Promise<Result<void>>;
  syncJournal: (next: JournalState, prev: JournalState) => Promise<Result<void>>;
  syncPreferences: (next: BackupPreferencesSnapshot) => Promise<Result<void>>;
  subscribe: (onRemoteChange: (table: string) => void) => () => void;
}

interface HabitCategoryRow {
  user_id: string;
  name: string;
  sort_order: number;
}

interface HabitRow {
  user_id: string;
  id: string;
  name: string;
  target_per_day: number;
  weekdays: number[];
  created_at: string;
  category: string | null;
  note: string | null;
  inactive_periods: InactivePeriod[] | null;
  target_history: TargetChange[] | null;
  system_kind: 'mood' | 'migraine' | null;
  sort_order: number;
}

interface HabitOverrideRow {
  user_id: string;
  habit_id: string;
  date: string;
  kind: 'skip' | 'add';
  source_date: string | null;
  target_date: string | null;
  is_bonus: boolean | null;
  is_user_skip: boolean | null;
  use_shield: boolean | null;
}

interface HabitCompletionRow {
  user_id: string;
  habit_id: string;
  date: string;
  slots: boolean[];
}

interface HabitExtraTargetRow {
  user_id: string;
  habit_id: string;
  date: string;
  extra_count: number;
}

interface HabitShieldRow {
  user_id: string;
  count: number;
  protected_days: Record<string, true>;
}

interface MoodEntryRow {
  user_id: string;
  id: string;
  score: number;
  created_at: string;
  date: string;
  day_of_week: number;
  hour_of_day: number;
  note_text: string | null;
  note_created_at: string | null;
  note_updated_at: string | null;
}

interface StressEntryRow {
  user_id: string;
  id: string;
  domain: 'work' | 'home';
  score: number;
  created_at: string;
  date: string;
  day_of_week: number;
  hour_of_day: number;
  note_text: string | null;
  note_created_at: string | null;
  note_updated_at: string | null;
}

interface MigraineEntryRow {
  user_id: string;
  id: string;
  date: string;
  created_at: string;
  updated_at: string;
  status: 'no' | 'cusp' | 'yes';
  pain_score: number | null;
  start_time: string | null;
  end_date: string | null;
  end_time: string | null;
  note: string | null;
  end_note: string | null;
}

interface PainMedicationRow {
  user_id: string;
  id: string;
  name: string;
  medication_class: MedicationClass;
  strength_label: string;
  dose_presets_mg: number[] | null;
  active_ingredients: ActiveIngredient[];
  default_frequency: string | null;
  is_seeded: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

interface MedicationIntakeRow {
  user_id: string;
  id: string;
  medication_id: string;
  medication_name: string;
  medication_class: MedicationClass;
  strength_label: string;
  dose_mg: number | null;
  tablets_taken: number;
  ingredient_tags: readonly string[];
  date: string;
  time: string;
  note: string | null;
  created_at: string;
  updated_at: string;
}

interface JournalEntryRow {
  user_id: string;
  id: string;
  content_html: string;
  plain_text: string;
  created_at: string;
  updated_at: string;
  date: string;
  template_id: string | null;
}

interface UserPreferenceRow {
  user_id: string;
  theme: 'light' | 'dark' | null;
  group_by_category: boolean;
  codeine_alert_snoozed_until?: string | null;
  codeine_prescriber_plan_note?: string | null;
}

function formatError(prefix: string, error: { message?: string } | unknown): string {
  const detail =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : 'Unexpected cloud sync error.';
  return `${prefix}: ${detail}`;
}

export function mapRowsToCloudDataset(rows: {
  categories: HabitCategoryRow[];
  habits: HabitRow[];
  overrides: HabitOverrideRow[];
  completions: HabitCompletionRow[];
  extraTargets?: HabitExtraTargetRow[];
  shields: HabitShieldRow[];
  mood: MoodEntryRow[];
  stress: StressEntryRow[];
  migraine: MigraineEntryRow[];
  painMedications?: PainMedicationRow[];
  medicationIntakes?: MedicationIntakeRow[];
  journal: JournalEntryRow[];
  preferences: UserPreferenceRow[];
}): CloudFetchResult {
  const painMedRows = rows.painMedications ?? [];
  const intakeRows = rows.medicationIntakes ?? [];
  const isEmpty =
    rows.habits.length === 0 &&
    rows.mood.length === 0 &&
    rows.stress.length === 0 &&
    rows.migraine.length === 0 &&
    painMedRows.length === 0 &&
    intakeRows.length === 0 &&
    rows.journal.length === 0;

  const sortedCategories = [...rows.categories]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => c.name);
  const baseCategories = sortedCategories.length > 0 ? sortedCategories : [...DEFAULT_CATEGORIES];

  const rawHabits: Habit[] = [...rows.habits]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((h) => ({
      id: h.id,
      name: h.name,
      targetPerDay: h.target_per_day,
      weekdays: h.weekdays,
      createdAt: h.created_at,
      ...(h.category ? { category: h.category } : {}),
      ...(h.note ? { note: h.note } : {}),
      ...(h.inactive_periods ? { inactivePeriods: h.inactive_periods } : {}),
      ...(h.target_history ? { targetHistory: h.target_history } : {}),
      ...(h.system_kind ? { systemKind: h.system_kind } : {}),
    }));

  const { categories, habits } = canonicalizeCategories(baseCategories, rawHabits);
  const habitIds = new Set(habits.map((h) => h.id));
  const systemHabitIds = new Set(habits.filter((h) => isSystemHabit(h)).map((h) => h.id));

  const overrides: Record<string, DateOverride> = {};
  for (const o of rows.overrides) {
    const key = `${o.habit_id}:${o.date}`;
    const parsed = parseDateOverride(
      {
        kind: o.kind,
        ...(o.source_date ? { sourceDate: o.source_date } : {}),
        ...(o.target_date ? { targetDate: o.target_date } : {}),
        ...(typeof o.is_bonus === 'boolean' ? { isBonus: o.is_bonus } : {}),
        ...(typeof o.is_user_skip === 'boolean' ? { isUserSkip: o.is_user_skip } : {}),
        ...(typeof o.use_shield === 'boolean' ? { useShield: o.use_shield } : {}),
      },
      key
    );
    if (parsed.ok) {
      overrides[key] = parsed.value;
    }
  }

  const completions: Record<string, boolean[]> = {};
  for (const c of rows.completions) {
    completions[`${c.habit_id}:${c.date}`] = Array.isArray(c.slots) ? c.slots.map(Boolean) : [];
  }

  const extraTargets: Record<string, number> = {};
  for (const e of rows.extraTargets ?? []) {
    if (Number.isInteger(e.extra_count) && e.extra_count > 0 && isDateKey(e.date)) {
      extraTargets[`${e.habit_id}:${e.date}`] = e.extra_count;
    }
  }

  const shieldRow = rows.shields[0];
  const protectedDays: Record<string, true> = {};
  if (shieldRow?.protected_days) {
    for (const [key, val] of Object.entries(shieldRow.protected_days)) {
      const habitId = extractHabitIdFromKey(key);
      const datePart = extractDateFromKey(key);
      if (
        val === true &&
        habitIds.has(habitId) &&
        !systemHabitIds.has(habitId) &&
        isDateKey(datePart)
      ) {
        protectedDays[key] = true;
      }
    }
  }
  const shields: ShieldLedger = shieldRow
    ? {
        count: Math.max(0, Math.min(MAX_SHIELDS, Math.floor(shieldRow.count))),
        protectedDays,
      }
    : { count: 0, protectedDays: {} };

  const tracker: TrackerState =
    rows.habits.length === 0 && rows.categories.length === 0 && !shieldRow
      ? createEmptyTrackerState()
      : {
          version: 1,
          habits,
          categories,
          overrides,
          completions,
          shields,
          ...(Object.keys(extraTargets).length > 0 ? { extraTargets } : {}),
        };

  const moodEntries: MoodEntry[] = rows.mood
    .filter((m) => isMoodScore(m.score) && isDateKey(m.date))
    .map((m) => ({
      id: m.id,
      score: m.score as MoodEntry['score'],
      createdAt: m.created_at,
      date: m.date,
      dayOfWeek: m.day_of_week,
      hourOfDay: m.hour_of_day,
      ...(m.note_text
        ? {
            note: {
              text: m.note_text,
              createdAt: m.note_created_at ?? m.created_at,
              updatedAt: m.note_updated_at ?? m.note_created_at ?? m.created_at,
            },
          }
        : {}),
    }));

  const stressEntries: StressEntry[] = rows.stress
    .filter((s) => isStressDomain(s.domain) && isStressScore(s.score) && isDateKey(s.date))
    .map((s) => ({
      id: s.id,
      domain: s.domain,
      score: s.score as StressEntry['score'],
      createdAt: s.created_at,
      date: s.date,
      dayOfWeek: s.day_of_week,
      hourOfDay: s.hour_of_day,
      ...(s.note_text
        ? {
            note: {
              text: s.note_text,
              createdAt: s.note_created_at ?? s.created_at,
              updatedAt: s.note_updated_at ?? s.note_created_at ?? s.created_at,
            },
          }
        : {}),
    }));

  const migraineEntries: MigraineEntry[] = rows.migraine
    .filter((e) => isMigraineStatus(e.status) && isDateKey(e.date))
    .map((e) => ({
      id: e.id,
      date: e.date,
      createdAt: e.created_at,
      updatedAt: e.updated_at,
      status: e.status,
      ...(e.pain_score !== null && isPainScore(e.pain_score) ? { painScore: e.pain_score } : {}),
      ...(e.start_time ? { startTime: e.start_time } : {}),
      ...(e.end_date && isDateKey(e.end_date) ? { endDate: e.end_date } : {}),
      ...(e.end_time ? { endTime: e.end_time } : {}),
      ...(e.note ? { note: e.note } : {}),
      ...(e.end_note ? { endNote: e.end_note } : {}),
    }));

  const catalog: PainMedication[] = painMedRows.map((m) => ({
    id: m.id,
    name: m.name,
    medicationClass: m.medication_class,
    strengthLabel: m.strength_label,
    ...(Array.isArray(m.dose_presets_mg) && m.dose_presets_mg.length > 0
      ? { dosePresetsMg: m.dose_presets_mg }
      : {}),
    activeIngredients: Array.isArray(m.active_ingredients) ? m.active_ingredients : [],
    ...(m.default_frequency ? { defaultFrequency: m.default_frequency } : {}),
    ...(m.is_seeded ? { isSeeded: true } : {}),
    ...(m.archived_at ? { archivedAt: m.archived_at } : {}),
    createdAt: m.created_at,
    updatedAt: m.updated_at,
  }));

  const intakes: MedicationIntake[] = intakeRows.map((i) => ({
    id: i.id,
    medicationId: i.medication_id,
    medicationName: i.medication_name,
    medicationClass: i.medication_class,
    strengthLabel: i.strength_label,
    ...(i.dose_mg !== null ? { doseMg: i.dose_mg } : {}),
    tabletsTaken: i.tablets_taken ?? 1,
    ingredientTags: Array.isArray(i.ingredient_tags)
      ? normalizeIngredientTags(i.ingredient_tags)
      : [],
    date: i.date,
    time: i.time,
    ...(i.note ? { note: i.note } : {}),
    createdAt: i.created_at,
    updatedAt: i.updated_at,
  }));

  const journalEntries: JournalEntry[] = rows.journal.map((j) => {
    const contentHtml = sanitizeJournalHtml(j.content_html);
    return {
      id: j.id,
      contentHtml,
      plainText: j.plain_text || extractPlainText(contentHtml),
      createdAt: j.created_at,
      updatedAt: j.updated_at,
      date: j.date,
      templateId: normalizeTemplateId(j.template_id),
    };
  });

  const prefRow = rows.preferences[0];
  const preferences: BackupPreferencesSnapshot = {
    theme: prefRow?.theme ?? null,
    groupByCategory: prefRow?.group_by_category ?? false,
  };
  const codeineAlert = {
    ...(prefRow?.codeine_alert_snoozed_until && isDateKey(prefRow.codeine_alert_snoozed_until)
      ? { snoozedUntil: prefRow.codeine_alert_snoozed_until }
      : {}),
    ...(prefRow?.codeine_prescriber_plan_note
      ? { prescriberPlanNote: prefRow.codeine_prescriber_plan_note }
      : {}),
  };

  return {
    isEmpty,
    dataset: {
      tracker,
      mood: rows.mood.length > 0 ? { version: 1, entries: moodEntries } : createEmptyMoodState(),
      stress:
        rows.stress.length > 0 ? { version: 1, entries: stressEntries } : createEmptyStressState(),
      migraine:
        rows.migraine.length > 0 ||
        catalog.length > 0 ||
        intakes.length > 0 ||
        Boolean(codeineAlert.snoozedUntil || codeineAlert.prescriberPlanNote)
          ? {
              version: 2,
              entries: migraineEntries,
              catalog: catalog.length > 0 ? catalog : createDefaultPainMedicationCatalog(),
              intakes,
              codeineAlert,
            }
          : createEmptyMigraineState(),
      journal:
        rows.journal.length > 0
          ? { version: 1, entries: journalEntries }
          : createEmptyJournalState(),
      preferences,
    },
  };
}

function toCategoryRows(categories: string[], userId: string): HabitCategoryRow[] {
  return categories.map((name, idx) => ({ user_id: userId, name, sort_order: idx }));
}

function toHabitRows(habits: Habit[], userId: string): HabitRow[] {
  return habits.map((h, idx) => ({
    user_id: userId,
    id: h.id,
    name: h.name,
    target_per_day: h.targetPerDay,
    weekdays: h.weekdays,
    created_at: h.createdAt,
    category: h.category ?? null,
    note: h.note ?? null,
    inactive_periods: h.inactivePeriods ?? null,
    target_history: h.targetHistory ?? null,
    system_kind: h.systemKind ?? null,
    sort_order: idx,
  }));
}

function toOverrideRows(
  overrides: Record<string, DateOverride>,
  userId: string
): HabitOverrideRow[] {
  const rows: HabitOverrideRow[] = [];
  for (const [key, value] of Object.entries(overrides)) {
    const habitId = extractHabitIdFromKey(key);
    const date = extractDateFromKey(key);
    if (!habitId || !date || !isDateKey(date)) continue;
    const raw = serializeDateOverride(value);
    rows.push({
      user_id: userId,
      habit_id: habitId,
      date,
      kind: raw.kind,
      source_date: raw.sourceDate ?? null,
      target_date: raw.targetDate ?? null,
      is_bonus: raw.isBonus ?? null,
      is_user_skip: raw.isUserSkip ?? null,
      use_shield: raw.useShield ?? null,
    });
  }
  return rows;
}

function toCompletionRows(
  completions: Record<string, boolean[]>,
  userId: string
): HabitCompletionRow[] {
  const rows: HabitCompletionRow[] = [];
  for (const [key, slots] of Object.entries(completions)) {
    const habitId = extractHabitIdFromKey(key);
    const date = extractDateFromKey(key);
    if (!habitId || !date || !isDateKey(date)) continue;
    rows.push({
      user_id: userId,
      habit_id: habitId,
      date,
      slots: slots.map(Boolean),
    });
  }
  return rows;
}

function toMoodRow(entry: MoodEntry, userId: string): MoodEntryRow {
  return {
    user_id: userId,
    id: entry.id,
    score: entry.score,
    created_at: entry.createdAt,
    date: entry.date,
    day_of_week: entry.dayOfWeek,
    hour_of_day: entry.hourOfDay,
    note_text: entry.note?.text ?? null,
    note_created_at: entry.note?.createdAt ?? null,
    note_updated_at: entry.note?.updatedAt ?? null,
  };
}

function toStressRow(entry: StressEntry, userId: string): StressEntryRow {
  return {
    user_id: userId,
    id: entry.id,
    domain: entry.domain,
    score: entry.score,
    created_at: entry.createdAt,
    date: entry.date,
    day_of_week: entry.dayOfWeek,
    hour_of_day: entry.hourOfDay,
    note_text: entry.note?.text ?? null,
    note_created_at: entry.note?.createdAt ?? null,
    note_updated_at: entry.note?.updatedAt ?? null,
  };
}

function toMigraineRow(entry: MigraineEntry, userId: string): MigraineEntryRow {
  return {
    user_id: userId,
    id: entry.id,
    date: entry.date,
    created_at: entry.createdAt,
    updated_at: entry.updatedAt,
    status: entry.status,
    pain_score: entry.painScore ?? null,
    start_time: entry.startTime ?? null,
    end_date: entry.endDate ?? null,
    end_time: entry.endTime ?? null,
    note: entry.note ?? null,
    end_note: entry.endNote ?? null,
  };
}

function toPainMedicationRow(med: PainMedication, userId: string): PainMedicationRow {
  return {
    user_id: userId,
    id: med.id,
    name: med.name,
    medication_class: med.medicationClass,
    strength_label: med.strengthLabel,
    dose_presets_mg: med.dosePresetsMg ?? null,
    active_ingredients: med.activeIngredients,
    default_frequency: med.defaultFrequency ?? null,
    is_seeded: med.isSeeded ?? false,
    archived_at: med.archivedAt ?? null,
    created_at: med.createdAt,
    updated_at: med.updatedAt,
  };
}

function toMedicationIntakeRow(entry: MedicationIntake, userId: string): MedicationIntakeRow {
  return {
    user_id: userId,
    id: entry.id,
    medication_id: entry.medicationId,
    medication_name: entry.medicationName,
    medication_class: entry.medicationClass,
    strength_label: entry.strengthLabel,
    dose_mg: entry.doseMg ?? null,
    tablets_taken: entry.tabletsTaken,
    ingredient_tags: entry.ingredientTags,
    date: entry.date,
    time: entry.time,
    note: entry.note ?? null,
    created_at: entry.createdAt,
    updated_at: entry.updatedAt,
  };
}

function toJournalRow(entry: JournalEntry, userId: string): JournalEntryRow {
  const sanitized = sanitizeJournalHtml(entry.contentHtml);
  return {
    user_id: userId,
    id: entry.id,
    content_html: sanitized,
    plain_text: entry.plainText || extractPlainText(sanitized),
    created_at: entry.createdAt,
    updated_at: entry.updatedAt,
    date: entry.date,
    template_id: normalizeTemplateId(entry.templateId),
  };
}

function toExtraTargetRows(
  extraTargets: Record<string, number> | undefined,
  userId: string
): HabitExtraTargetRow[] {
  if (!extraTargets) return [];
  const rows: HabitExtraTargetRow[] = [];
  for (const [key, count] of Object.entries(extraTargets)) {
    const habitId = extractHabitIdFromKey(key);
    const date = extractDateFromKey(key);
    if (!habitId || !date || !isDateKey(date) || !Number.isInteger(count) || count < 1) continue;
    rows.push({
      user_id: userId,
      habit_id: habitId,
      date,
      extra_count: count,
    });
  }
  return rows;
}

function stringArraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function booleanArraysEqual(a: readonly boolean[] | undefined, b: readonly boolean[]): boolean {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function overridesEqual(a: DateOverride | undefined, b: DateOverride): boolean {
  if (!a || a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'moved-out':
      return b.kind === 'moved-out' && a.targetDate === b.targetDate;
    case 'user-skip':
      return b.kind === 'user-skip' && a.useShield === b.useShield;
    case 'moved-in':
      return b.kind === 'moved-in' && a.sourceDate === b.sourceDate;
    case 'bonus':
      return b.kind === 'bonus';
    default: {
      const _exhaustive: never = a;
      return _exhaustive;
    }
  }
}

function shieldsEqual(a: ShieldLedger | undefined, b: ShieldLedger | undefined): boolean {
  if (a === b) return true;
  const ac = a?.count ?? 0;
  const bc = b?.count ?? 0;
  if (ac !== bc) return false;
  const ap = a?.protectedDays ?? {};
  const bp = b?.protectedDays ?? {};
  const aKeys = Object.keys(ap);
  const bKeys = Object.keys(bp);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (ap[key] !== bp[key]) return false;
  }
  return true;
}

export const CLOUD_FETCH_PAGE_SIZE = 500;

export interface SupabaseRepositoryOptions {
  /** Page size used when paginating table reads (defaults to CLOUD_FETCH_PAGE_SIZE). */
  pageSize?: number;
}

const TABLE_ORDER_COLUMNS: Record<(typeof REALTIME_TABLES)[number], readonly string[]> = {
  habit_categories: ['name'],
  habits: ['id'],
  habit_overrides: ['habit_id', 'date'],
  habit_completions: ['habit_id', 'date'],
  habit_extra_targets: ['habit_id', 'date'],
  habit_shields: ['user_id'],
  mood_entries: ['id'],
  stress_entries: ['id'],
  migraine_entries: ['id'],
  pain_medications: ['id'],
  medication_intakes: ['id'],
  journal_entries: ['id'],
  user_preferences: ['user_id'],
};

export function createSupabaseRepository(
  client: SupabaseClient,
  userId: string,
  options?: SupabaseRepositoryOptions
): CloudRepository {
  const pageSize = Math.max(1, options?.pageSize ?? CLOUD_FETCH_PAGE_SIZE);

  const fetchAllRows = async <TRow>(
    table: (typeof REALTIME_TABLES)[number]
  ): Promise<Result<TRow[]>> => {
    const orderColumns = TABLE_ORDER_COLUMNS[table];
    const rows: TRow[] = [];
    let from = 0;

    while (true) {
      let query = client.from(table).select('*').eq('user_id', userId);
      for (const column of orderColumns) {
        query = query.order(column, { ascending: true });
      }
      const res = await query.range(from, from + pageSize - 1);
      if (res.error) {
        return err(formatError('Failed to fetch cloud data', res.error));
      }
      const batch = (res.data ?? []) as TRow[];
      rows.push(...batch);
      if (batch.length < pageSize) {
        break;
      }
      from += batch.length;
    }

    return ok(rows);
  };

  const fetchAll = async (): Promise<Result<CloudFetchResult>> => {
    try {
      const [
        categories,
        habits,
        overrides,
        completions,
        extraTargets,
        shields,
        mood,
        stress,
        migraine,
        painMedications,
        medicationIntakes,
        journal,
        preferences,
      ] = await Promise.all([
        fetchAllRows<HabitCategoryRow>('habit_categories'),
        fetchAllRows<HabitRow>('habits'),
        fetchAllRows<HabitOverrideRow>('habit_overrides'),
        fetchAllRows<HabitCompletionRow>('habit_completions'),
        fetchAllRows<HabitExtraTargetRow>('habit_extra_targets'),
        fetchAllRows<HabitShieldRow>('habit_shields'),
        fetchAllRows<MoodEntryRow>('mood_entries'),
        fetchAllRows<StressEntryRow>('stress_entries'),
        fetchAllRows<MigraineEntryRow>('migraine_entries'),
        fetchAllRows<PainMedicationRow>('pain_medications'),
        fetchAllRows<MedicationIntakeRow>('medication_intakes'),
        fetchAllRows<JournalEntryRow>('journal_entries'),
        fetchAllRows<UserPreferenceRow>('user_preferences'),
      ]);

      if (!categories.ok) return categories;
      if (!habits.ok) return habits;
      if (!overrides.ok) return overrides;
      if (!completions.ok) return completions;
      if (!extraTargets.ok) return extraTargets;
      if (!shields.ok) return shields;
      if (!mood.ok) return mood;
      if (!stress.ok) return stress;
      if (!migraine.ok) return migraine;
      if (!painMedications.ok) return painMedications;
      if (!medicationIntakes.ok) return medicationIntakes;
      if (!journal.ok) return journal;
      if (!preferences.ok) return preferences;

      return ok(
        mapRowsToCloudDataset({
          categories: categories.value,
          habits: habits.value,
          overrides: overrides.value,
          completions: completions.value,
          extraTargets: extraTargets.value,
          shields: shields.value,
          mood: mood.value,
          stress: stress.value,
          migraine: migraine.value,
          painMedications: painMedications.value,
          medicationIntakes: medicationIntakes.value,
          journal: journal.value,
          preferences: preferences.value,
        })
      );
    } catch (e) {
      return err(formatError('Failed to fetch cloud data', e));
    }
  };

  const upsertAll = async (dataset: CloudDataset): Promise<Result<void>> => {
    try {
      const catRows = toCategoryRows(dataset.tracker.categories, userId);
      if (catRows.length > 0) {
        const res = await client
          .from('habit_categories')
          .upsert(catRows, { onConflict: 'user_id,name' });
        if (res.error) return err(formatError('Failed to upload categories', res.error));
      }

      const habitRows = toHabitRows(dataset.tracker.habits, userId);
      if (habitRows.length > 0) {
        const res = await client.from('habits').upsert(habitRows, { onConflict: 'user_id,id' });
        if (res.error) return err(formatError('Failed to upload habits', res.error));
      }

      const overrideRows = toOverrideRows(dataset.tracker.overrides, userId);
      if (overrideRows.length > 0) {
        const res = await client
          .from('habit_overrides')
          .upsert(overrideRows, { onConflict: 'user_id,habit_id,date' });
        if (res.error) return err(formatError('Failed to upload overrides', res.error));
      }

      const completionRows = toCompletionRows(dataset.tracker.completions, userId);
      if (completionRows.length > 0) {
        const res = await client
          .from('habit_completions')
          .upsert(completionRows, { onConflict: 'user_id,habit_id,date' });
        if (res.error) return err(formatError('Failed to upload completions', res.error));
      }

      const extraTargetRows = toExtraTargetRows(dataset.tracker.extraTargets, userId);
      if (extraTargetRows.length > 0) {
        const res = await client
          .from('habit_extra_targets')
          .upsert(extraTargetRows, { onConflict: 'user_id,habit_id,date' });
        if (res.error) return err(formatError('Failed to upload extra targets', res.error));
      }

      const shieldRes = await client.from('habit_shields').upsert(
        {
          user_id: userId,
          count: dataset.tracker.shields?.count ?? 0,
          protected_days: dataset.tracker.shields?.protectedDays ?? {},
        },
        { onConflict: 'user_id' }
      );
      if (shieldRes.error) return err(formatError('Failed to upload shields', shieldRes.error));

      if (dataset.mood.entries.length > 0) {
        const res = await client.from('mood_entries').upsert(
          dataset.mood.entries.map((e) => toMoodRow(e, userId)),
          { onConflict: 'user_id,id' }
        );
        if (res.error) return err(formatError('Failed to upload mood entries', res.error));
      }

      if (dataset.stress.entries.length > 0) {
        const res = await client.from('stress_entries').upsert(
          dataset.stress.entries.map((e) => toStressRow(e, userId)),
          { onConflict: 'user_id,id' }
        );
        if (res.error) return err(formatError('Failed to upload stress entries', res.error));
      }

      if (dataset.migraine.entries.length > 0) {
        const res = await client.from('migraine_entries').upsert(
          dataset.migraine.entries.map((e) => toMigraineRow(e, userId)),
          { onConflict: 'user_id,id' }
        );
        if (res.error) return err(formatError('Failed to upload migraine entries', res.error));
      }

      if (dataset.migraine.catalog.length > 0) {
        const res = await client.from('pain_medications').upsert(
          dataset.migraine.catalog.map((m) => toPainMedicationRow(m, userId)),
          { onConflict: 'user_id,id' }
        );
        if (res.error) return err(formatError('Failed to upload pain medications', res.error));
      }

      if (dataset.migraine.intakes.length > 0) {
        const res = await client.from('medication_intakes').upsert(
          dataset.migraine.intakes.map((e) => toMedicationIntakeRow(e, userId)),
          { onConflict: 'user_id,id' }
        );
        if (res.error) return err(formatError('Failed to upload medication intakes', res.error));
      }

      if (dataset.journal.entries.length > 0) {
        const res = await client.from('journal_entries').upsert(
          dataset.journal.entries.map((e) => toJournalRow(e, userId)),
          { onConflict: 'user_id,id' }
        );
        if (res.error) return err(formatError('Failed to upload journal entries', res.error));
      }

      const prefRes = await client.from('user_preferences').upsert(
        {
          user_id: userId,
          theme: dataset.preferences.theme,
          group_by_category: dataset.preferences.groupByCategory,
          codeine_alert_snoozed_until: dataset.migraine.codeineAlert.snoozedUntil ?? null,
          codeine_prescriber_plan_note: dataset.migraine.codeineAlert.prescriberPlanNote ?? null,
        },
        { onConflict: 'user_id' }
      );
      if (prefRes.error) return err(formatError('Failed to upload preferences', prefRes.error));

      return ok(undefined);
    } catch (e) {
      return err(formatError('Failed to upload cloud data', e));
    }
  };

  const deleteCompositeKeysBatched = async (
    table: 'habit_overrides' | 'habit_completions' | 'habit_extra_targets',
    keys: string[]
  ): Promise<Result<void>> => {
    const byDate = new Map<string, string[]>();
    for (const key of keys) {
      const habitId = extractHabitIdFromKey(key);
      const date = extractDateFromKey(key);
      if (!habitId || !date || !isDateKey(date)) continue;
      const list = byDate.get(date) ?? [];
      list.push(habitId);
      byDate.set(date, list);
    }
    for (const [date, habitIds] of byDate.entries()) {
      const res = await client
        .from(table)
        .delete()
        .eq('user_id', userId)
        .eq('date', date)
        .in('habit_id', habitIds);
      if (res.error) {
        return err(formatError(`Failed to delete from ${table}`, res.error));
      }
    }
    return ok(undefined);
  };

  const replaceAll = async (dataset: CloudDataset): Promise<Result<void>> => {
    try {
      const payload = {
        categories: toCategoryRows(dataset.tracker.categories, userId),
        habits: toHabitRows(dataset.tracker.habits, userId),
        overrides: toOverrideRows(dataset.tracker.overrides, userId),
        completions: toCompletionRows(dataset.tracker.completions, userId),
        extra_targets: toExtraTargetRows(dataset.tracker.extraTargets, userId),
        shields: {
          count: dataset.tracker.shields?.count ?? 0,
          protected_days: dataset.tracker.shields?.protectedDays ?? {},
        },
        mood: dataset.mood.entries.map((e) => toMoodRow(e, userId)),
        stress: dataset.stress.entries.map((e) => toStressRow(e, userId)),
        migraine: dataset.migraine.entries.map((e) => toMigraineRow(e, userId)),
        pain_medications: dataset.migraine.catalog.map((m) => toPainMedicationRow(m, userId)),
        medication_intakes: dataset.migraine.intakes.map((e) => toMedicationIntakeRow(e, userId)),
        journal: dataset.journal.entries.map((e) => toJournalRow(e, userId)),
        preferences: {
          theme: dataset.preferences.theme,
          group_by_category: dataset.preferences.groupByCategory,
          codeine_alert_snoozed_until: dataset.migraine.codeineAlert.snoozedUntil ?? null,
          codeine_prescriber_plan_note: dataset.migraine.codeineAlert.prescriberPlanNote ?? null,
        },
      };
      const res = await client.rpc('replace_user_data', { payload });
      if (res.error) {
        return err(formatError('Failed to atomically restore cloud backup', res.error));
      }
      return ok(undefined);
    } catch (e) {
      return err(formatError('Failed to atomically restore cloud backup', e));
    }
  };

  const syncTracker = async (next: TrackerState, prev: TrackerState): Promise<Result<void>> => {
    try {
      const nextCatSet = new Set(next.categories);
      const removedCats = prev.categories.filter((c) => !nextCatSet.has(c));
      if (removedCats.length > 0) {
        const res = await client
          .from('habit_categories')
          .delete()
          .eq('user_id', userId)
          .in('name', removedCats);
        if (res.error) return err(formatError('Failed to delete categories', res.error));
      }
      if (!stringArraysEqual(next.categories, prev.categories)) {
        const catRows = toCategoryRows(next.categories, userId);
        if (catRows.length > 0) {
          const res = await client
            .from('habit_categories')
            .upsert(catRows, { onConflict: 'user_id,name' });
          if (res.error) return err(formatError('Failed to sync categories', res.error));
        }
      }

      const prevHabitMap = new Map(prev.habits.map((h, i) => [h.id, { h, i }]));
      const nextHabitIds = new Set(next.habits.map((h) => h.id));
      const changedHabits = next.habits
        .map((h, i) => ({ h, i }))
        .filter(({ h, i }) => {
          const old = prevHabitMap.get(h.id);
          return !old || old.i !== i || JSON.stringify(old.h) !== JSON.stringify(h);
        });
      if (changedHabits.length > 0) {
        const changedIds = new Set(changedHabits.map((c) => c.h.id));
        const res = await client.from('habits').upsert(
          toHabitRows(next.habits, userId).filter((r) => changedIds.has(r.id)),
          { onConflict: 'user_id,id' }
        );
        if (res.error) return err(formatError('Failed to sync habits', res.error));
      }
      const removedHabitIds = prev.habits.filter((h) => !nextHabitIds.has(h.id)).map((h) => h.id);
      if (removedHabitIds.length > 0) {
        const res = await client
          .from('habits')
          .delete()
          .eq('user_id', userId)
          .in('id', removedHabitIds);
        if (res.error) return err(formatError('Failed to delete habits', res.error));
      }

      const changedOverrides: Record<string, DateOverride> = {};
      for (const [key, val] of Object.entries(next.overrides)) {
        if (!overridesEqual(prev.overrides[key], val)) {
          changedOverrides[key] = val;
        }
      }
      const overrideRows = toOverrideRows(changedOverrides, userId);
      if (overrideRows.length > 0) {
        const res = await client
          .from('habit_overrides')
          .upsert(overrideRows, { onConflict: 'user_id,habit_id,date' });
        if (res.error) return err(formatError('Failed to sync overrides', res.error));
      }
      const removedOverrideKeys = Object.keys(prev.overrides).filter(
        (key) => !(key in next.overrides)
      );
      if (removedOverrideKeys.length > 0) {
        const delRes = await deleteCompositeKeysBatched('habit_overrides', removedOverrideKeys);
        if (!delRes.ok) return delRes;
      }

      const changedCompletions: Record<string, boolean[]> = {};
      for (const [key, val] of Object.entries(next.completions)) {
        if (!booleanArraysEqual(prev.completions[key], val)) {
          changedCompletions[key] = val;
        }
      }
      const completionRows = toCompletionRows(changedCompletions, userId);
      if (completionRows.length > 0) {
        const res = await client
          .from('habit_completions')
          .upsert(completionRows, { onConflict: 'user_id,habit_id,date' });
        if (res.error) return err(formatError('Failed to sync completions', res.error));
      }
      const removedCompletionKeys = Object.keys(prev.completions).filter(
        (key) => !(key in next.completions)
      );
      if (removedCompletionKeys.length > 0) {
        const delRes = await deleteCompositeKeysBatched('habit_completions', removedCompletionKeys);
        if (!delRes.ok) return delRes;
      }

      const nextExtra = next.extraTargets ?? {};
      const prevExtra = prev.extraTargets ?? {};
      const changedExtra: Record<string, number> = {};
      for (const [key, val] of Object.entries(nextExtra)) {
        if (prevExtra[key] !== val) {
          changedExtra[key] = val;
        }
      }
      const extraRows = toExtraTargetRows(changedExtra, userId);
      if (extraRows.length > 0) {
        const res = await client
          .from('habit_extra_targets')
          .upsert(extraRows, { onConflict: 'user_id,habit_id,date' });
        if (res.error) return err(formatError('Failed to sync extra targets', res.error));
      }
      const removedExtraKeys = Object.keys(prevExtra).filter((key) => !(key in nextExtra));
      if (removedExtraKeys.length > 0) {
        const delRes = await deleteCompositeKeysBatched('habit_extra_targets', removedExtraKeys);
        if (!delRes.ok) return delRes;
      }

      if (!shieldsEqual(next.shields, prev.shields)) {
        const res = await client.from('habit_shields').upsert(
          {
            user_id: userId,
            count: next.shields?.count ?? 0,
            protected_days: next.shields?.protectedDays ?? {},
          },
          { onConflict: 'user_id' }
        );
        if (res.error) return err(formatError('Failed to sync shields', res.error));
      }

      return ok(undefined);
    } catch (e) {
      return err(formatError('Failed to sync tracker', e));
    }
  };

  const syncById = async <T extends { id: string }>(
    table: string,
    nextEntries: T[],
    prevEntries: T[],
    toRow: (entry: T) => Record<string, unknown>
  ): Promise<Result<void>> => {
    try {
      const prevMap = new Map(prevEntries.map((e) => [e.id, e]));
      const nextIds = new Set(nextEntries.map((e) => e.id));
      const changed = nextEntries.filter((e) => {
        const old = prevMap.get(e.id);
        return !old || JSON.stringify(old) !== JSON.stringify(e);
      });
      if (changed.length > 0) {
        const res = await client.from(table).upsert(changed.map(toRow), {
          onConflict: 'user_id,id',
        });
        if (res.error) return err(formatError(`Failed to sync ${table}`, res.error));
      }
      const removed = prevEntries.filter((e) => !nextIds.has(e.id)).map((e) => e.id);
      if (removed.length > 0) {
        const res = await client.from(table).delete().eq('user_id', userId).in('id', removed);
        if (res.error) return err(formatError(`Failed to delete from ${table}`, res.error));
      }
      return ok(undefined);
    } catch (e) {
      return err(formatError(`Failed to sync ${table}`, e));
    }
  };

  const syncMood = (next: MoodState, prev: MoodState) =>
    syncById(
      'mood_entries',
      next.entries,
      prev.entries,
      (e) => toMoodRow(e, userId) as unknown as Record<string, unknown>
    );

  const syncStress = (next: StressState, prev: StressState) =>
    syncById(
      'stress_entries',
      next.entries,
      prev.entries,
      (e) => toStressRow(e, userId) as unknown as Record<string, unknown>
    );

  const syncMigraine = async (next: MigraineState, prev: MigraineState): Promise<Result<void>> => {
    const entriesRes = await syncById(
      'migraine_entries',
      next.entries,
      prev.entries,
      (e) => toMigraineRow(e, userId) as unknown as Record<string, unknown>
    );
    if (!entriesRes.ok) return entriesRes;

    const catalogRes = await syncById(
      'pain_medications',
      next.catalog,
      prev.catalog,
      (m) => toPainMedicationRow(m, userId) as unknown as Record<string, unknown>
    );
    if (!catalogRes.ok) return catalogRes;

    const intakesRes = await syncById(
      'medication_intakes',
      next.intakes,
      prev.intakes,
      (e) => toMedicationIntakeRow(e, userId) as unknown as Record<string, unknown>
    );
    if (!intakesRes.ok) return intakesRes;

    if (
      next.codeineAlert.snoozedUntil !== prev.codeineAlert.snoozedUntil ||
      next.codeineAlert.prescriberPlanNote !== prev.codeineAlert.prescriberPlanNote
    ) {
      try {
        const res = await client.from('user_preferences').upsert(
          {
            user_id: userId,
            codeine_alert_snoozed_until: next.codeineAlert.snoozedUntil ?? null,
            codeine_prescriber_plan_note: next.codeineAlert.prescriberPlanNote ?? null,
          },
          { onConflict: 'user_id' }
        );
        if (res.error) return err(formatError('Failed to sync codeine alert settings', res.error));
      } catch (e) {
        return err(formatError('Failed to sync codeine alert settings', e));
      }
    }

    return ok(undefined);
  };

  const syncJournal = (next: JournalState, prev: JournalState) =>
    syncById(
      'journal_entries',
      next.entries,
      prev.entries,
      (e) => toJournalRow(e, userId) as unknown as Record<string, unknown>
    );

  const syncPreferences = async (next: BackupPreferencesSnapshot): Promise<Result<void>> => {
    try {
      const res = await client.from('user_preferences').upsert(
        {
          user_id: userId,
          theme: next.theme,
          group_by_category: next.groupByCategory,
        },
        { onConflict: 'user_id' }
      );
      if (res.error) return err(formatError('Failed to sync preferences', res.error));
      return ok(undefined);
    } catch (e) {
      return err(formatError('Failed to sync preferences', e));
    }
  };

  const subscribe = (onRemoteChange: (table: string) => void): (() => void) => {
    const channel = client.channel(`habit-tracker-sync-${userId}`);
    for (const table of REALTIME_TABLES) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` },
        () => onRemoteChange(table)
      );
    }
    channel.subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  };

  return {
    fetchAll,
    upsertAll,
    replaceAll,
    syncTracker,
    syncMood,
    syncStress,
    syncMigraine,
    syncJournal,
    syncPreferences,
    subscribe,
  };
}
