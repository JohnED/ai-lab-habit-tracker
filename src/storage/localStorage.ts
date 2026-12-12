import {
  DEFAULT_CATEGORIES,
  MAX_SHIELDS,
  MIGRAINE_HABIT_ID,
  MOOD_HABIT_ID,
  createEmptyTrackerState,
  extractHabitIdFromKey,
  isDateKey,
  type DateOverride,
  type Habit,
  type InactivePeriod,
  type ShieldLedger,
  type SystemHabitKind,
  type TargetChange,
  type TrackerState,
} from '../domain/habits';
import {
  STORAGE_KEY,
  getDefaultStorage,
  readPreference,
  writePreference,
  type StorageLike,
} from './preferences';

export { STORAGE_KEY };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeInactivePeriods(value: unknown): InactivePeriod[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const periods: InactivePeriod[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (item.kind !== 'paused' && item.kind !== 'ended') continue;
    if (!isDateKey(item.startDate)) continue;
    const endDate =
      isDateKey(item.endDate) && item.endDate > item.startDate ? item.endDate : undefined;
    periods.push({ kind: item.kind, startDate: item.startDate, ...(endDate ? { endDate } : {}) });
  }
  return periods.length > 0 ? periods : undefined;
}

function sanitizeTargetHistory(value: unknown): TargetChange[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const byDate = new Map<string, number>();
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (!isDateKey(item.effectiveFrom)) continue;
    if (
      typeof item.targetPerDay !== 'number' ||
      !Number.isInteger(item.targetPerDay) ||
      item.targetPerDay < 1
    ) {
      continue;
    }
    byDate.set(item.effectiveFrom, item.targetPerDay);
  }
  if (byDate.size === 0) return undefined;
  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([effectiveFrom, targetPerDay]) => ({ effectiveFrom, targetPerDay }));
}

function sanitizeHabit(value: unknown): Habit | null {
  if (!isRecord(value)) return null;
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
  if (typeof id !== 'string' || !id) return null;
  if (typeof name !== 'string' || !name.trim()) return null;
  if (typeof targetPerDay !== 'number' || !Number.isInteger(targetPerDay) || targetPerDay < 1) {
    return null;
  }
  if (!Array.isArray(weekdays)) return null;
  const days = Array.from(
    new Set(weekdays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))
  ).sort((a, b) => a - b);
  if (days.length === 0) return null;
  if (!isDateKey(createdAt)) return null;
  const trimmedCategory = typeof category === 'string' ? category.trim() : '';
  const trimmedNote = typeof note === 'string' ? note.trim() : '';
  const sanitizedPeriods = sanitizeInactivePeriods(inactivePeriods);
  const sanitizedTargetHistory = sanitizeTargetHistory(targetHistory);
  const resolvedSystemKind: SystemHabitKind | undefined =
    systemKind === 'mood' || id === MOOD_HABIT_ID
      ? 'mood'
      : systemKind === 'migraine' || id === MIGRAINE_HABIT_ID
        ? 'migraine'
        : undefined;
  return {
    id,
    name,
    targetPerDay,
    weekdays: days,
    createdAt,
    ...(trimmedCategory ? { category: trimmedCategory } : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
    ...(sanitizedPeriods ? { inactivePeriods: sanitizedPeriods } : {}),
    ...(sanitizedTargetHistory ? { targetHistory: sanitizedTargetHistory } : {}),
    ...(resolvedSystemKind ? { systemKind: resolvedSystemKind } : {}),
  };
}

function sanitizeOverride(value: unknown): DateOverride | null {
  if (!isRecord(value)) return null;
  if (value.kind !== 'skip' && value.kind !== 'add') return null;
  const override: DateOverride = { kind: value.kind };
  if (isDateKey(value.sourceDate)) override.sourceDate = value.sourceDate;
  if (isDateKey(value.targetDate)) override.targetDate = value.targetDate;
  if (typeof value.isBonus === 'boolean') override.isBonus = value.isBonus;
  if (value.kind === 'skip' && value.isUserSkip === true) {
    override.isUserSkip = true;
    if (value.useShield === true) override.useShield = true;
  }
  return override;
}

function sanitizeCategories(rawCategories: unknown, habits: Habit[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  const pushUnique = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(trimmed);
  };

  if (Array.isArray(rawCategories)) {
    for (const item of rawCategories) {
      if (typeof item === 'string') pushUnique(item);
    }
  }
  if (result.length === 0) {
    for (const cat of DEFAULT_CATEGORIES) pushUnique(cat);
  }
  for (const habit of habits) {
    if (habit.category) pushUnique(habit.category);
  }
  return result;
}

function sanitizeShields(rawShields: unknown, belongs: (key: string) => boolean): ShieldLedger {
  const protectedDays: Record<string, true> = {};
  if (!isRecord(rawShields)) {
    return { count: 0, protectedDays };
  }
  const rawCount = rawShields.count;
  const count =
    typeof rawCount === 'number' && Number.isFinite(rawCount)
      ? Math.max(0, Math.min(MAX_SHIELDS, Math.floor(rawCount)))
      : 0;
  if (isRecord(rawShields.protectedDays)) {
    for (const [key, value] of Object.entries(rawShields.protectedDays)) {
      const sep = key.lastIndexOf(':');
      const datePart = sep === -1 ? '' : key.slice(sep + 1);
      if (value === true && belongs(key) && isDateKey(datePart)) {
        protectedDays[key] = true;
      }
    }
  }
  return { count, protectedDays };
}

/** Validates an unknown parsed payload, returning null if it is not a usable v1 state. */
export function parseTrackerState(raw: unknown): TrackerState | null {
  if (!isRecord(raw) || raw.version !== 1) return null;
  if (!Array.isArray(raw.habits) || !isRecord(raw.overrides) || !isRecord(raw.completions)) {
    return null;
  }

  const habits = raw.habits.map(sanitizeHabit).filter((h): h is Habit => h !== null);
  const categories = sanitizeCategories(raw.categories, habits);
  const habitIds = new Set(habits.map((h) => h.id));
  const belongs = (key: string) => habitIds.has(extractHabitIdFromKey(key));

  const overrides: Record<string, DateOverride> = {};
  for (const [key, value] of Object.entries(raw.overrides)) {
    const override = sanitizeOverride(value);
    if (override && belongs(key)) overrides[key] = override;
  }

  const completions: Record<string, boolean[]> = {};
  for (const [key, value] of Object.entries(raw.completions)) {
    if (Array.isArray(value) && belongs(key)) {
      completions[key] = value.map(Boolean);
    }
  }

  const shields = sanitizeShields(raw.shields, belongs);

  return { version: 1, habits, categories, overrides, completions, shields };
}

export function loadTrackerState(storage: StorageLike | null = getDefaultStorage()): TrackerState {
  const text = readPreference(STORAGE_KEY, storage);
  if (!text) return createEmptyTrackerState();
  try {
    return parseTrackerState(JSON.parse(text)) ?? createEmptyTrackerState();
  } catch {
    return createEmptyTrackerState();
  }
}

export function saveTrackerState(
  state: TrackerState,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  try {
    return writePreference(STORAGE_KEY, JSON.stringify(state), storage);
  } catch {
    return false;
  }
}
