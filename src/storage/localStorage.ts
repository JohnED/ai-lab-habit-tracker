import {
  DEFAULT_CATEGORIES,
  MAX_CATEGORY_NAME_LENGTH,
  MAX_HABIT_NAME_LENGTH,
  MAX_HABIT_NOTE_LENGTH,
  MAX_SHIELDS,
  MIGRAINE_HABIT_ID,
  MOOD_HABIT_ID,
  canonicalizeCategories,
  createEmptyTrackerState,
  extractDateFromKey,
  extractHabitIdFromKey,
  isDateKey,
  isRecord,
  isSystemHabit,
  parseDateOverride,
  serializeOverrides,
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
  if (typeof id !== 'string' || !id.trim()) return null;
  const trimmedId = id.trim();
  if (typeof name !== 'string' || !name.trim()) return null;
  const trimmedName = name.trim().slice(0, MAX_HABIT_NAME_LENGTH);
  if (typeof targetPerDay !== 'number' || !Number.isInteger(targetPerDay) || targetPerDay < 1) {
    return null;
  }
  if (!Array.isArray(weekdays)) return null;
  const days = Array.from(
    new Set(weekdays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))
  ).sort((a, b) => a - b);
  if (days.length === 0) return null;
  if (!isDateKey(createdAt)) return null;
  const trimmedCategory =
    typeof category === 'string' ? category.trim().slice(0, MAX_CATEGORY_NAME_LENGTH) : '';
  const trimmedNote = typeof note === 'string' ? note.trim().slice(0, MAX_HABIT_NOTE_LENGTH) : '';
  const sanitizedPeriods = sanitizeInactivePeriods(inactivePeriods);
  const sanitizedTargetHistory = sanitizeTargetHistory(targetHistory);
  const resolvedSystemKind: SystemHabitKind | undefined =
    systemKind === 'mood' || trimmedId === MOOD_HABIT_ID
      ? 'mood'
      : systemKind === 'migraine' || trimmedId === MIGRAINE_HABIT_ID
        ? 'migraine'
        : undefined;
  return {
    id: trimmedId,
    name: trimmedName,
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

function sanitizeCategories(
  rawCategories: unknown,
  habits: Habit[]
): { categories: string[]; habits: Habit[] } {
  const rawList: string[] = [];
  if (Array.isArray(rawCategories)) {
    for (const item of rawCategories) {
      if (typeof item === 'string') {
        const trimmed = item.trim().slice(0, MAX_CATEGORY_NAME_LENGTH);
        if (trimmed) rawList.push(trimmed);
      }
    }
  }
  const base = rawList.length > 0 ? rawList : [...DEFAULT_CATEGORIES];
  return canonicalizeCategories(base, habits);
}

function sanitizeShields(
  rawShields: unknown,
  belongs: (key: string) => boolean,
  systemHabitIds: Set<string>
): ShieldLedger {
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
      const habitId = extractHabitIdFromKey(key);
      if (
        value === true &&
        belongs(key) &&
        !systemHabitIds.has(habitId) &&
        isDateKey(extractDateFromKey(key))
      ) {
        protectedDays[key] = true;
      }
    }
  }
  return { count, protectedDays };
}

function sanitizeExtraTargets(
  rawExtraTargets: unknown,
  belongs: (key: string) => boolean,
  systemHabitIds: Set<string>
): Record<string, number> | undefined {
  if (!isRecord(rawExtraTargets)) return undefined;
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(rawExtraTargets)) {
    const habitId = extractHabitIdFromKey(key);
    const datePart = extractDateFromKey(key);
    if (!belongs(key) || systemHabitIds.has(habitId) || !isDateKey(datePart)) {
      continue;
    }
    if (typeof value === 'number' && Number.isInteger(value) && value >= 1) {
      result[key] = value;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** Validates an unknown parsed payload, returning null if it is not a usable v1 state. */
export function parseTrackerState(raw: unknown): TrackerState | null {
  if (!isRecord(raw) || raw.version !== 1) return null;
  if (!Array.isArray(raw.habits) || !isRecord(raw.overrides) || !isRecord(raw.completions)) {
    return null;
  }

  const seenIds = new Set<string>();
  const habits: Habit[] = [];
  for (const item of raw.habits) {
    const habit = sanitizeHabit(item);
    if (habit && !seenIds.has(habit.id)) {
      seenIds.add(habit.id);
      habits.push(habit);
    }
  }
  const { categories, habits: canonicalHabits } = sanitizeCategories(raw.categories, habits);
  const habitIds = seenIds;
  const systemHabitIds = new Set(canonicalHabits.filter((h) => isSystemHabit(h)).map((h) => h.id));
  const belongs = (key: string) => habitIds.has(extractHabitIdFromKey(key));

  const overrides: Record<string, DateOverride> = {};
  for (const [key, value] of Object.entries(raw.overrides)) {
    if (!belongs(key) || !isDateKey(extractDateFromKey(key))) continue;
    const parsed = parseDateOverride(value, key);
    if (parsed.ok) overrides[key] = parsed.value;
  }

  const completions: Record<string, boolean[]> = {};
  for (const [key, value] of Object.entries(raw.completions)) {
    if (Array.isArray(value) && belongs(key) && isDateKey(extractDateFromKey(key))) {
      completions[key] = value.map(Boolean);
    }
  }

  const shields = sanitizeShields(raw.shields, belongs, systemHabitIds);
  const extraTargets = sanitizeExtraTargets(raw.extraTargets, belongs, systemHabitIds);

  return {
    version: 1,
    habits: canonicalHabits,
    categories,
    overrides,
    completions,
    shields,
    ...(extraTargets ? { extraTargets } : {}),
  };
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
    const serialized = {
      ...state,
      overrides: serializeOverrides(state.overrides),
    };
    return writePreference(STORAGE_KEY, JSON.stringify(serialized), storage);
  } catch {
    return false;
  }
}
