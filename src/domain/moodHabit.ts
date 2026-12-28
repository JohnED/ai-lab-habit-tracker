import { belongsToHabit, entryKey, extractDateFromKey } from './dates';
import type { MoodState } from './mood';
import { isAddOverride, isSkipOverride } from './overrides';
import { getHabitTargetOnDate } from './schedule';
import {
  ALL_WEEKDAYS,
  MOOD_HABIT_DEFAULT_CATEGORY,
  MOOD_HABIT_DEFAULT_TARGET,
  MOOD_HABIT_ID,
  MOOD_HABIT_NAME,
  isMoodHabit,
  type DateKey,
  type DateOverride,
  type Habit,
  type TrackerState,
} from './types';

export {
  MOOD_HABIT_DEFAULT_CATEGORY,
  MOOD_HABIT_DEFAULT_TARGET,
  MOOD_HABIT_ID,
  MOOD_HABIT_NAME,
  isMoodHabit,
};

export function createDefaultMoodHabit(createdAt: DateKey): Habit {
  return {
    id: MOOD_HABIT_ID,
    name: MOOD_HABIT_NAME,
    targetPerDay: MOOD_HABIT_DEFAULT_TARGET,
    weekdays: [...ALL_WEEKDAYS],
    createdAt,
    category: MOOD_HABIT_DEFAULT_CATEGORY,
    systemKind: 'mood',
  };
}

function getEarliestMoodDate(moodState: MoodState | undefined): DateKey | undefined {
  if (!moodState || moodState.entries.length === 0) return undefined;
  let earliest = moodState.entries[0].date;
  for (let i = 1; i < moodState.entries.length; i += 1) {
    if (moodState.entries[i].date < earliest) {
      earliest = moodState.entries[i].date;
    }
  }
  return earliest;
}

function weekdaysMatchAll(weekdays: number[]): boolean {
  return (
    weekdays.length === ALL_WEEKDAYS.length && ALL_WEEKDAYS.every((d, idx) => weekdays[idx] === d)
  );
}

/**
 * Ensures the built-in always-active everyday Mood Habit exists in `state.habits`
 * and has no inactive periods or skip overrides. Returns `state` by reference if unchanged.
 */
export function ensureMoodHabit(
  state: TrackerState,
  today: DateKey,
  moodState?: MoodState
): TrackerState {
  const earliestMoodDate = getEarliestMoodDate(moodState);
  const defaultCreatedAt = earliestMoodDate && earliestMoodDate < today ? earliestMoodDate : today;

  const existing = state.habits.find(isMoodHabit);
  if (!existing) {
    const moodHabit = createDefaultMoodHabit(defaultCreatedAt);
    const hasCategory = state.categories.some(
      (c) => c.toLowerCase() === MOOD_HABIT_DEFAULT_CATEGORY.toLowerCase()
    );
    return {
      ...state,
      habits: [...state.habits, moodHabit],
      categories: hasCategory
        ? state.categories
        : [...state.categories, MOOD_HABIT_DEFAULT_CATEGORY],
    };
  }

  const targetCreatedAt =
    earliestMoodDate && earliestMoodDate < existing.createdAt
      ? earliestMoodDate
      : existing.createdAt;
  const needsHabitFix =
    existing.systemKind !== 'mood' ||
    existing.name !== MOOD_HABIT_NAME ||
    !weekdaysMatchAll(existing.weekdays) ||
    Boolean(existing.inactivePeriods && existing.inactivePeriods.length > 0) ||
    targetCreatedAt !== existing.createdAt;

  let nextOverrides = state.overrides;
  let overridesChanged = false;
  for (const [key, override] of Object.entries(state.overrides)) {
    if (belongsToHabit(key, existing.id) && (isSkipOverride(override) || isAddOverride(override))) {
      if (!overridesChanged) {
        nextOverrides = { ...state.overrides };
        overridesChanged = true;
      }
      delete nextOverrides[key];
    }
  }

  let nextProtectedDays = state.shields?.protectedDays;
  let protectedDaysChanged = false;
  if (state.shields?.protectedDays) {
    for (const key of Object.keys(state.shields.protectedDays)) {
      if (belongsToHabit(key, existing.id)) {
        if (!protectedDaysChanged) {
          nextProtectedDays = { ...state.shields.protectedDays };
          protectedDaysChanged = true;
        }
        delete nextProtectedDays![key];
      }
    }
  }

  let nextExtraTargets: Record<string, number> | undefined = state.extraTargets;
  let extraTargetsChanged = false;
  if (state.extraTargets) {
    for (const key of Object.keys(state.extraTargets)) {
      if (belongsToHabit(key, existing.id)) {
        if (!extraTargetsChanged) {
          nextExtraTargets = { ...state.extraTargets };
          extraTargetsChanged = true;
        }
        delete nextExtraTargets![key];
      }
    }
  }

  if (!needsHabitFix && !overridesChanged && !extraTargetsChanged && !protectedDaysChanged) {
    return state;
  }

  const nextHabits = needsHabitFix
    ? state.habits.map((h) => {
        if (!isMoodHabit(h)) return h;
        const { inactivePeriods: _removed, ...rest } = h;
        const nextHistory =
          h.targetHistory && h.targetHistory.length > 0 && targetCreatedAt !== h.createdAt
            ? h.targetHistory.map((item, idx) =>
                idx === 0 ? { ...item, effectiveFrom: targetCreatedAt } : item
              )
            : h.targetHistory;
        return {
          ...rest,
          name: MOOD_HABIT_NAME,
          weekdays: [...ALL_WEEKDAYS],
          createdAt: targetCreatedAt,
          systemKind: 'mood' as const,
          ...(nextHistory ? { targetHistory: nextHistory } : {}),
        };
      })
    : state.habits;

  const { extraTargets: _prevExtra, ...restState } = state;
  const cleanedExtra =
    nextExtraTargets && Object.keys(nextExtraTargets).length > 0 ? nextExtraTargets : undefined;
  return {
    ...restState,
    habits: nextHabits,
    ...(overridesChanged ? { overrides: nextOverrides as Record<string, DateOverride> } : {}),
    ...(protectedDaysChanged && state.shields
      ? { shields: { ...state.shields, protectedDays: nextProtectedDays ?? {} } }
      : {}),
    ...(cleanedExtra ? { extraTargets: cleanedExtra } : {}),
  };
}

function slotsEqual(a: boolean[] | undefined, b: boolean[] | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function extractDateFromCompletionKey(key: string): DateKey | null {
  const date = extractDateFromKey(key);
  return date || null;
}

/**
 * Synchronizes Mood Habit completion slots strictly from `moodState` per local date,
 * capping recognized moods at each day's target without cross-day carry-over.
 * Returns `state` by reference if completions already match.
 */
export function syncMoodHabitCompletions(state: TrackerState, moodState: MoodState): TrackerState {
  const moodHabit = state.habits.find(isMoodHabit);
  if (!moodHabit) {
    return state;
  }

  const countsByDate = new Map<DateKey, number>();
  for (const entry of moodState.entries) {
    countsByDate.set(entry.date, (countsByDate.get(entry.date) ?? 0) + 1);
  }

  const datesToCheck = new Set<DateKey>(countsByDate.keys());
  for (const key of Object.keys(state.completions)) {
    if (!belongsToHabit(key, moodHabit.id)) continue;
    const date = extractDateFromCompletionKey(key);
    if (date) datesToCheck.add(date);
  }

  let nextCompletions = state.completions;
  let changed = false;

  for (const date of datesToCheck) {
    const key = entryKey(moodHabit.id, date);
    const target = getHabitTargetOnDate(moodHabit, date);
    const moodCount = countsByDate.get(date) ?? 0;
    const capped = Math.min(moodCount, target);
    const desired =
      capped === 0 ? undefined : Array.from({ length: target }, (_, idx) => idx < capped);

    if (!slotsEqual(state.completions[key], desired)) {
      if (!changed) {
        nextCompletions = { ...state.completions };
        changed = true;
      }
      if (desired === undefined) {
        delete nextCompletions[key];
      } else {
        nextCompletions[key] = desired;
      }
    }
  }

  return changed ? { ...state, completions: nextCompletions } : state;
}
