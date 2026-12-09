import {
  DEFAULT_CATEGORIES,
  createEmptyTrackerState,
  type DateOverride,
  type Habit,
  type InactivePeriod,
  type TrackerState,
} from '../domain/habits';

export const STORAGE_KEY = 'habit-tracker:v1';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeInactivePeriods(value: unknown): InactivePeriod[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const periods: InactivePeriod[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (item.kind !== 'paused' && item.kind !== 'ended') continue;
    if (typeof item.startDate !== 'string' || !DATE_RE.test(item.startDate)) continue;
    const endDate =
      typeof item.endDate === 'string' && DATE_RE.test(item.endDate) && item.endDate > item.startDate
        ? item.endDate
        : undefined;
    periods.push({ kind: item.kind, startDate: item.startDate, ...(endDate ? { endDate } : {}) });
  }
  return periods.length > 0 ? periods : undefined;
}

function sanitizeHabit(value: unknown): Habit | null {
  if (!isRecord(value)) return null;
  const { id, name, targetPerDay, weekdays, createdAt, category, inactivePeriods } = value;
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
  if (typeof createdAt !== 'string' || !DATE_RE.test(createdAt)) return null;
  const trimmedCategory = typeof category === 'string' ? category.trim() : '';
  const sanitizedPeriods = sanitizeInactivePeriods(inactivePeriods);
  return {
    id,
    name,
    targetPerDay,
    weekdays: days,
    createdAt,
    ...(trimmedCategory ? { category: trimmedCategory } : {}),
    ...(sanitizedPeriods ? { inactivePeriods: sanitizedPeriods } : {}),
  };
}

function sanitizeOverride(value: unknown): DateOverride | null {
  if (!isRecord(value)) return null;
  if (value.kind !== 'skip' && value.kind !== 'add') return null;
  const override: DateOverride = { kind: value.kind };
  if (typeof value.sourceDate === 'string') override.sourceDate = value.sourceDate;
  if (typeof value.targetDate === 'string') override.targetDate = value.targetDate;
  if (typeof value.isBonus === 'boolean') override.isBonus = value.isBonus;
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

/** Validates an unknown parsed payload, returning null if it is not a usable v1 state. */
export function parseTrackerState(raw: unknown): TrackerState | null {
  if (!isRecord(raw) || raw.version !== 1) return null;
  if (!Array.isArray(raw.habits) || !isRecord(raw.overrides) || !isRecord(raw.completions)) {
    return null;
  }

  const habits = raw.habits.map(sanitizeHabit).filter((h): h is Habit => h !== null);
  const categories = sanitizeCategories(raw.categories, habits);
  const habitIds = new Set(habits.map((h) => h.id));
  const belongs = (key: string) => habitIds.has(key.slice(0, key.lastIndexOf(':')));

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

  return { version: 1, habits, categories, overrides, completions };
}

export function loadTrackerState(storage: StorageLike | null = getDefaultStorage()): TrackerState {
  if (!storage) return createEmptyTrackerState();
  try {
    const text = storage.getItem(STORAGE_KEY);
    if (!text) return createEmptyTrackerState();
    return parseTrackerState(JSON.parse(text)) ?? createEmptyTrackerState();
  } catch {
    return createEmptyTrackerState();
  }
}

export function saveTrackerState(
  state: TrackerState,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
