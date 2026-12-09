import { resolveOptionalCategory } from './categories';
import { belongsToHabit, entryKey, getTodayKey, getWeekday } from './dates';
import { getInactivePeriodOnDate } from './lifecycle';
import {
  DEFAULT_CATEGORIES,
  err,
  ok,
  type DateKey,
  type DateOverride,
  type Habit,
  type HabitInput,
  type ScheduleReason,
  type StateResult,
  type TrackerState,
} from './types';

export function createEmptyTrackerState(): TrackerState {
  return {
    version: 1,
    habits: [],
    categories: [...DEFAULT_CATEGORIES],
    overrides: {},
    completions: {},
  };
}

export function validateHabitInput(input: HabitInput): string | null {
  if (!input.name.trim()) {
    return 'Habit name is required.';
  }
  if (!Number.isInteger(input.targetPerDay) || input.targetPerDay < 1) {
    return 'Daily frequency must be a whole number of at least 1.';
  }
  if (input.weekdays.length === 0) {
    return 'Select at least one day of the week.';
  }
  return null;
}

function normalizeWeekdays(weekdays: number[]): number[] {
  return Array.from(new Set(weekdays))
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    .sort((a, b) => a - b);
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `habit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function addHabit(
  state: TrackerState,
  input: HabitInput & { id?: string; createdAt?: DateKey }
): TrackerState {
  const { state: nextState, category } = resolveOptionalCategory(state, input.category);

  const habit: Habit = {
    id: input.id ?? generateId(),
    name: input.name.trim(),
    targetPerDay: Math.floor(input.targetPerDay),
    weekdays: normalizeWeekdays(input.weekdays),
    createdAt: input.createdAt ?? getTodayKey(),
    ...(category ? { category } : {}),
  };

  return {
    ...nextState,
    habits: [...nextState.habits, habit],
  };
}

function clampSlots(slots: boolean[] | undefined, targetPerDay: number): boolean[] {
  const existing = slots ?? [];
  const next = Array.from({ length: targetPerDay }, (_, idx) => Boolean(existing[idx]));
  const totalDone = existing.filter(Boolean).length;
  const preservedTarget = Math.min(totalDone, targetPerDay);

  let currentDone = next.filter(Boolean).length;
  for (let i = 0; i < next.length && currentDone < preservedTarget; i += 1) {
    if (!next[i]) {
      next[i] = true;
      currentDone += 1;
    }
  }
  return next;
}

export function updateHabit(
  state: TrackerState,
  habitId: string,
  input: HabitInput
): TrackerState {
  const prevHabit = state.habits.find((h) => h.id === habitId);
  if (!prevHabit) {
    return state;
  }

  const { state: nextState, category } = resolveOptionalCategory(state, input.category);
  const nextTarget = Math.floor(input.targetPerDay);
  const nextWeekdays = normalizeWeekdays(input.weekdays);

  const nextHabits = nextState.habits.map((habit) => {
    if (habit.id !== habitId) return habit;
    const { category: _prev, ...rest } = habit;
    return {
      ...rest,
      name: input.name.trim(),
      targetPerDay: nextTarget,
      weekdays: nextWeekdays,
      ...(category ? { category } : {}),
    };
  });

  let nextCompletions = nextState.completions;
  if (nextTarget !== prevHabit.targetPerDay) {
    nextCompletions = {};
    for (const [key, slots] of Object.entries(nextState.completions)) {
      nextCompletions[key] = belongsToHabit(key, habitId) ? clampSlots(slots, nextTarget) : slots;
    }
  }

  return {
    ...nextState,
    habits: nextHabits,
    completions: nextCompletions,
  };
}

export function deleteHabit(state: TrackerState, habitId: string): TrackerState {
  const nextOverrides: Record<string, DateOverride> = {};
  for (const [key, override] of Object.entries(state.overrides)) {
    if (!belongsToHabit(key, habitId)) {
      nextOverrides[key] = override;
    }
  }

  const nextCompletions: Record<string, boolean[]> = {};
  for (const [key, slots] of Object.entries(state.completions)) {
    if (!belongsToHabit(key, habitId)) {
      nextCompletions[key] = slots;
    }
  }

  return {
    ...state,
    habits: state.habits.filter((h) => h.id !== habitId),
    overrides: nextOverrides,
    completions: nextCompletions,
  };
}

export function reorderHabit(
  state: TrackerState,
  sourceHabitId: string,
  targetHabitId: string
): TrackerState {
  if (sourceHabitId === targetHabitId) {
    return state;
  }
  const fromIndex = state.habits.findIndex((h) => h.id === sourceHabitId);
  const toIndex = state.habits.findIndex((h) => h.id === targetHabitId);
  if (fromIndex === -1 || toIndex === -1) {
    return state;
  }
  const nextHabits = [...state.habits];
  const [moved] = nextHabits.splice(fromIndex, 1);
  nextHabits.splice(toIndex, 0, moved);
  return {
    ...state,
    habits: nextHabits,
  };
}

function isNaturallyScheduled(habit: Habit, date: DateKey): boolean {
  return (
    date >= habit.createdAt &&
    !getInactivePeriodOnDate(habit, date) &&
    habit.weekdays.includes(getWeekday(date))
  );
}

export function getScheduleReason(
  habit: Habit,
  date: DateKey,
  overrides: Record<string, DateOverride>
): ScheduleReason {
  const override = overrides[entryKey(habit.id, date)];
  if (override?.kind === 'add') {
    return override.isBonus ? 'bonus' : 'moved-in';
  }
  if (override?.kind === 'skip') {
    return 'skipped';
  }
  return isNaturallyScheduled(habit, date) ? 'regular' : 'off-schedule';
}

export function isHabitScheduledOnDate(
  habit: Habit,
  date: DateKey,
  overrides: Record<string, DateOverride>
): boolean {
  const reason = getScheduleReason(habit, date, overrides);
  return reason === 'regular' || reason === 'moved-in' || reason === 'bonus';
}

export function getHabitSlots(
  state: TrackerState,
  habit: Habit,
  date: DateKey
): boolean[] {
  const existing = state.completions[entryKey(habit.id, date)];
  return clampSlots(existing, habit.targetPerDay);
}

export function toggleHabitSlot(
  state: TrackerState,
  habitId: string,
  date: DateKey,
  slotIndex: number
): TrackerState {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit || slotIndex < 0 || slotIndex >= habit.targetPerDay) {
    return state;
  }

  const key = entryKey(habitId, date);
  const slots = getHabitSlots(state, habit, date);
  slots[slotIndex] = !slots[slotIndex];

  return {
    ...state,
    completions: {
      ...state.completions,
      [key]: slots,
    },
  };
}

function applyAddOverride(
  nextOverrides: Record<string, DateOverride>,
  habit: Habit,
  date: DateKey,
  override: DateOverride
): void {
  const key = entryKey(habit.id, date);
  if (isNaturallyScheduled(habit, date) && nextOverrides[key]?.kind === 'skip') {
    delete nextOverrides[key];
  } else {
    nextOverrides[key] = override;
  }
}

export function rescheduleOccurrence(
  state: TrackerState,
  habitId: string,
  sourceDate: DateKey,
  targetDate: DateKey
): StateResult {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) {
    return { state, result: err('Habit not found.') };
  }
  if (!targetDate) {
    return { state, result: err('Choose a target date.') };
  }
  if (targetDate === sourceDate) {
    return { state, result: err('Target date must differ from the current date.') };
  }
  if (!isHabitScheduledOnDate(habit, sourceDate, state.overrides)) {
    return { state, result: err('Source date is not currently scheduled.') };
  }
  if (isHabitScheduledOnDate(habit, targetDate, state.overrides)) {
    return { state, result: err('This habit is already scheduled on that date.') };
  }

  const sourceKey = entryKey(habitId, sourceDate);
  const targetKey = entryKey(habitId, targetDate);
  const nextOverrides = { ...state.overrides };
  const nextCompletions = { ...state.completions };

  if (isNaturallyScheduled(habit, sourceDate)) {
    nextOverrides[sourceKey] = { kind: 'skip', targetDate };
  } else {
    delete nextOverrides[sourceKey];
  }

  applyAddOverride(nextOverrides, habit, targetDate, {
    kind: 'add',
    sourceDate,
    isBonus: false,
  });

  if (nextCompletions[sourceKey]) {
    nextCompletions[targetKey] = nextCompletions[sourceKey];
    delete nextCompletions[sourceKey];
  }

  return {
    state: {
      ...state,
      overrides: nextOverrides,
      completions: nextCompletions,
    },
    result: ok(),
  };
}

export function addBonusOccurrence(
  state: TrackerState,
  habitId: string,
  date: DateKey
): StateResult {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) {
    return { state, result: err('Habit not found.') };
  }
  if (isHabitScheduledOnDate(habit, date, state.overrides)) {
    return { state, result: err('This habit is already scheduled on that date.') };
  }

  const nextOverrides = { ...state.overrides };
  applyAddOverride(nextOverrides, habit, date, { kind: 'add', isBonus: true });

  return {
    state: {
      ...state,
      overrides: nextOverrides,
    },
    result: ok(),
  };
}

export function removeAddedOccurrence(
  state: TrackerState,
  habitId: string,
  date: DateKey
): TrackerState {
  const key = entryKey(habitId, date);
  if (state.overrides[key]?.kind !== 'add') {
    return state;
  }

  const nextOverrides = { ...state.overrides };
  delete nextOverrides[key];

  const nextCompletions = { ...state.completions };
  delete nextCompletions[key];

  return {
    ...state,
    overrides: nextOverrides,
    completions: nextCompletions,
  };
}
