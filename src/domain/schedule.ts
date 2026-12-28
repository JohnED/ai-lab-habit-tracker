import { resolveOptionalCategory } from './categories';
import { belongsToHabit, entryKey, getTodayKey, getWeekday, isDateKey } from './dates';
import { getInactivePeriodOnDate } from './lifecycle';
import { isSkipOverride } from './overrides';
import { evaluateStreaksAndShields } from './streaks';
import {
  ALL_WEEKDAYS,
  DEFAULT_CATEGORIES,
  MIGRAINE_HABIT_NAME,
  MOOD_HABIT_NAME,
  err,
  isMigraineHabit,
  isMoodHabit,
  isSystemHabit,
  ok,
  type DateKey,
  type DateOverride,
  type Habit,
  type HabitInput,
  type ScheduleReason,
  type StateResult,
  type TargetChange,
  type TrackerState,
} from './types';

export function createEmptyTrackerState(): TrackerState {
  return {
    version: 1,
    habits: [],
    categories: [...DEFAULT_CATEGORIES],
    overrides: {},
    completions: {},
    shields: { count: 0, protectedDays: {} },
  };
}

export const MAX_HABIT_NAME_LENGTH = 200;
export const MAX_HABIT_NOTE_LENGTH = 4000;

export function validateHabitInput(input: HabitInput): string | null {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return 'Habit name is required.';
  }
  if (trimmedName.length > MAX_HABIT_NAME_LENGTH) {
    return `Habit name must be ${MAX_HABIT_NAME_LENGTH} characters or fewer.`;
  }
  if ((input.note?.trim().length ?? 0) > MAX_HABIT_NOTE_LENGTH) {
    return `Habit note must be ${MAX_HABIT_NOTE_LENGTH} characters or fewer.`;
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

function normalizeOptionalNote(note: string | undefined): string | undefined {
  const trimmed = note?.trim();
  return trimmed ? trimmed : undefined;
}

export function addHabit(
  state: TrackerState,
  input: HabitInput & { id?: string; createdAt?: DateKey }
): TrackerState {
  if (validateHabitInput(input)) {
    return state;
  }
  const { state: nextState, category } = resolveOptionalCategory(state, input.category);
  const note = normalizeOptionalNote(input.note);

  const habit: Habit = {
    id: input.id ?? generateId(),
    name: input.name.trim(),
    targetPerDay: Math.floor(input.targetPerDay),
    weekdays: normalizeWeekdays(input.weekdays),
    createdAt: input.createdAt ?? getTodayKey(),
    ...(category ? { category } : {}),
    ...(note ? { note } : {}),
  };

  return {
    ...nextState,
    habits: [...nextState.habits, habit],
  };
}

export function getHabitBaseTargetOnDate(habit: Habit, date: DateKey): number {
  const history = habit.targetHistory;
  if (!history || history.length === 0) {
    return habit.targetPerDay;
  }
  let resolved = history[0].targetPerDay;
  for (const entry of history) {
    if (entry.effectiveFrom <= date) {
      resolved = entry.targetPerDay;
    } else {
      break;
    }
  }
  return resolved;
}

export function getHabitExtraTargetOnDate(
  habit: Pick<Habit, 'id' | 'systemKind'>,
  date: DateKey,
  extraTargets?: Record<string, number>
): number {
  if (isSystemHabit(habit) || !extraTargets) {
    return 0;
  }
  const value = extraTargets[entryKey(habit.id, date)];
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

export function getHabitTargetOnDate(
  habit: Habit,
  date: DateKey,
  extraTargets?: Record<string, number>
): number {
  return (
    getHabitBaseTargetOnDate(habit, date) + getHabitExtraTargetOnDate(habit, date, extraTargets)
  );
}

function upsertTargetHistory(
  habit: Habit,
  nextTarget: number,
  effectiveDate: DateKey
): TargetChange[] {
  const base: TargetChange[] =
    habit.targetHistory && habit.targetHistory.length > 0
      ? [...habit.targetHistory]
      : [{ effectiveFrom: habit.createdAt, targetPerDay: habit.targetPerDay }];

  const filtered = base.filter((entry) => entry.effectiveFrom !== effectiveDate);
  filtered.push({ effectiveFrom: effectiveDate, targetPerDay: nextTarget });
  filtered.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  return filtered;
}

export function updateHabit(
  state: TrackerState,
  habitId: string,
  input: HabitInput,
  effectiveDate: DateKey = getTodayKey()
): TrackerState {
  const prevHabit = state.habits.find((h) => h.id === habitId);
  if (!prevHabit) {
    return state;
  }
  const validationInput: HabitInput = isSystemHabit(prevHabit)
    ? { ...input, name: prevHabit.name, weekdays: [...ALL_WEEKDAYS] }
    : input;
  if (validateHabitInput(validationInput)) {
    return state;
  }

  const { state: nextState, category } = resolveOptionalCategory(state, input.category);
  const note = normalizeOptionalNote(input.note);
  const nextTarget = Math.floor(input.targetPerDay);
  const nextWeekdays = normalizeWeekdays(input.weekdays);
  const targetChanged = nextTarget !== prevHabit.targetPerDay;
  const nextTargetHistory = targetChanged
    ? upsertTargetHistory(prevHabit, nextTarget, effectiveDate)
    : prevHabit.targetHistory;

  const nextHabits = nextState.habits.map((habit) => {
    if (habit.id !== habitId) return habit;
    const { category: _prevCategory, note: _prevNote, ...rest } = habit;
    const fixedName = isMoodHabit(habit)
      ? MOOD_HABIT_NAME
      : isMigraineHabit(habit)
        ? MIGRAINE_HABIT_NAME
        : input.name.trim();
    const fixedWeekdays = isSystemHabit(habit) ? [...ALL_WEEKDAYS] : nextWeekdays;
    const fixedSystemKind = isMoodHabit(habit)
      ? ('mood' as const)
      : isMigraineHabit(habit)
        ? ('migraine' as const)
        : undefined;
    return {
      ...rest,
      name: fixedName,
      targetPerDay: nextTarget,
      weekdays: fixedWeekdays,
      ...(fixedSystemKind ? { systemKind: fixedSystemKind } : {}),
      ...(category ? { category } : {}),
      ...(note ? { note } : {}),
      ...(nextTargetHistory ? { targetHistory: nextTargetHistory } : {}),
    };
  });

  return {
    ...nextState,
    habits: nextHabits,
  };
}

export function deleteHabit(state: TrackerState, habitId: string): TrackerState {
  if (state.habits.some((h) => h.id === habitId && isSystemHabit(h))) {
    return state;
  }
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

  const nextProtectedDays: Record<string, true> = {};
  if (state.shields) {
    for (const key of Object.keys(state.shields.protectedDays)) {
      if (!belongsToHabit(key, habitId)) {
        nextProtectedDays[key] = true;
      }
    }
  }

  let nextExtraTargets: Record<string, number> | undefined;
  if (state.extraTargets) {
    const filtered: Record<string, number> = {};
    for (const [key, count] of Object.entries(state.extraTargets)) {
      if (!belongsToHabit(key, habitId) && count > 0) {
        filtered[key] = count;
      }
    }
    nextExtraTargets = Object.keys(filtered).length > 0 ? filtered : undefined;
  }

  return {
    ...state,
    habits: state.habits.filter((h) => h.id !== habitId),
    overrides: nextOverrides,
    completions: nextCompletions,
    ...(state.shields ? { shields: { ...state.shields, protectedDays: nextProtectedDays } } : {}),
    ...(nextExtraTargets ? { extraTargets: nextExtraTargets } : { extraTargets: undefined }),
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

export function isEverydayHabit(habit: Pick<Habit, 'weekdays'>): boolean {
  return habit.weekdays.length === ALL_WEEKDAYS.length;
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
  if (override) {
    switch (override.kind) {
      case 'moved-in':
        return 'moved-in';
      case 'bonus':
        return 'bonus';
      case 'moved-out':
      case 'user-skip':
        return 'skipped';
      default: {
        const _exhaustive: never = override;
        return _exhaustive;
      }
    }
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

export function getHabitSlots(state: TrackerState, habit: Habit, date: DateKey): boolean[] {
  const target = getHabitTargetOnDate(habit, date, state.extraTargets);
  const existing = state.completions[entryKey(habit.id, date)];
  if (!existing) {
    return Array.from({ length: target }, () => false);
  }
  if (existing.length >= target) {
    return [...existing];
  }
  return [...existing, ...Array.from({ length: target - existing.length }, () => false)];
}

export function addExtraSlot(state: TrackerState, habitId: string, date: DateKey): StateResult {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) {
    return { state, result: err('Habit not found.') };
  }
  if (isSystemHabit(habit)) {
    return { state, result: err(`${habit.name} cannot have ad hoc extra slots.`) };
  }
  if (!isDateKey(date)) {
    return { state, result: err('Choose a valid date.') };
  }
  if (!isHabitScheduledOnDate(habit, date, state.overrides)) {
    return { state, result: err('This habit is not scheduled on that date.') };
  }

  const key = entryKey(habitId, date);
  const current = getHabitExtraTargetOnDate(habit, date, state.extraTargets);
  const nextExtraTargets: Record<string, number> = {
    ...(state.extraTargets ?? {}),
    [key]: current + 1,
  };

  return {
    state: {
      ...state,
      extraTargets: nextExtraTargets,
    },
    result: ok(),
  };
}

export function removeExtraSlot(
  state: TrackerState,
  habitId: string,
  date: DateKey,
  count: number = 1
): StateResult {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) {
    return { state, result: err('Habit not found.') };
  }
  if (isSystemHabit(habit)) {
    return { state, result: err(`${habit.name} cannot have ad hoc extra slots.`) };
  }
  if (!isDateKey(date)) {
    return { state, result: err('Choose a valid date.') };
  }
  if (!Number.isInteger(count) || count < 1) {
    return { state, result: err('Extra slot removal count must be a whole number of at least 1.') };
  }

  const currentExtra = getHabitExtraTargetOnDate(habit, date, state.extraTargets);
  if (currentExtra <= 0) {
    return { state, result: err('No ad hoc extra times to remove for this date.') };
  }

  const key = entryKey(habitId, date);
  const baseTarget = getHabitBaseTargetOnDate(habit, date);
  const prevEffectiveTarget = baseTarget + currentExtra;
  const nextExtra = Math.max(0, currentExtra - count);
  const nextEffectiveTarget = baseTarget + nextExtra;

  const nextExtraTargets: Record<string, number> = { ...(state.extraTargets ?? {}) };
  if (nextExtra === 0) {
    delete nextExtraTargets[key];
  } else {
    nextExtraTargets[key] = nextExtra;
  }

  let nextCompletions = state.completions;
  const existing = state.completions[key];
  // Trim removed ad hoc slots unless existing completions hold a historic surplus above prevEffectiveTarget.
  if (existing && existing.length <= prevEffectiveTarget && existing.length > nextEffectiveTarget) {
    nextCompletions = {
      ...state.completions,
      [key]: existing.slice(0, nextEffectiveTarget),
    };
  }

  const { extraTargets: _prevExtra, ...restState } = state;
  return {
    state: {
      ...restState,
      completions: nextCompletions,
      ...(Object.keys(nextExtraTargets).length > 0 ? { extraTargets: nextExtraTargets } : {}),
    },
    result: ok(),
  };
}

export function toggleHabitSlot(
  state: TrackerState,
  habitId: string,
  date: DateKey,
  slotIndex: number,
  today?: DateKey
): TrackerState {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit || isSystemHabit(habit)) {
    return state;
  }
  if (!isDateKey(date) || (today && date > today)) {
    return state;
  }
  if (!isHabitScheduledOnDate(habit, date, state.overrides)) {
    return state;
  }

  const key = entryKey(habitId, date);
  const slots = getHabitSlots(state, habit, date);
  if (slotIndex < 0 || slotIndex >= slots.length) {
    return state;
  }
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
  if (isNaturallyScheduled(habit, date) && isSkipOverride(nextOverrides[key])) {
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
  if (isSystemHabit(habit)) {
    return { state, result: err(`${habit.name} is scheduled every day and cannot be moved.`) };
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
    nextOverrides[sourceKey] = { kind: 'moved-out', targetDate };
  } else {
    delete nextOverrides[sourceKey];
  }

  applyAddOverride(nextOverrides, habit, targetDate, {
    kind: 'moved-in',
    sourceDate,
  });

  if (nextCompletions[sourceKey]) {
    nextCompletions[targetKey] = nextCompletions[sourceKey];
    delete nextCompletions[sourceKey];
  }

  let nextExtraTargets = state.extraTargets;
  if (state.extraTargets && state.extraTargets[sourceKey] !== undefined) {
    nextExtraTargets = { ...state.extraTargets };
    nextExtraTargets[targetKey] = nextExtraTargets[sourceKey];
    delete nextExtraTargets[sourceKey];
  }

  return {
    state: {
      ...state,
      overrides: nextOverrides,
      completions: nextCompletions,
      ...(nextExtraTargets ? { extraTargets: nextExtraTargets } : {}),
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
  if (isSystemHabit(habit)) {
    return { state, result: err(`${habit.name} cannot be added as a bonus occurrence.`) };
  }
  if (isHabitScheduledOnDate(habit, date, state.overrides)) {
    return { state, result: err('This habit is already scheduled on that date.') };
  }

  const nextOverrides = { ...state.overrides };
  applyAddOverride(nextOverrides, habit, date, { kind: 'bonus' });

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
  if (state.overrides[key]?.kind !== 'bonus') {
    return state;
  }

  const nextOverrides = { ...state.overrides };
  delete nextOverrides[key];

  const nextCompletions = { ...state.completions };
  delete nextCompletions[key];

  let nextExtraTargets = state.extraTargets;
  if (state.extraTargets && key in state.extraTargets) {
    const copy = { ...state.extraTargets };
    delete copy[key];
    nextExtraTargets = Object.keys(copy).length > 0 ? copy : undefined;
  }

  const { extraTargets: _prevExtra, ...restState } = state;
  return {
    ...restState,
    overrides: nextOverrides,
    completions: nextCompletions,
    ...(nextExtraTargets ? { extraTargets: nextExtraTargets } : {}),
  };
}

export function skipOccurrence(
  state: TrackerState,
  habitId: string,
  date: DateKey,
  useShield: boolean,
  today?: DateKey
): StateResult {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) {
    return { state, result: err('Habit not found.') };
  }
  if (isSystemHabit(habit)) {
    return { state, result: err(`${habit.name} cannot be skipped.`) };
  }
  if (!isEverydayHabit(habit)) {
    return { state, result: err('Only everyday habits can be skipped.') };
  }
  if (!isHabitScheduledOnDate(habit, date, state.overrides)) {
    return { state, result: err('This habit is not scheduled on that date.') };
  }
  if (useShield) {
    if (today && date > today) {
      return { state, result: err('Shields cannot be used on future dates.') };
    }
    const evalState = evaluateStreaksAndShields(state, today ?? date);
    if (evalState.shields.count < 1) {
      return { state, result: err('No Shields available.') };
    }
    if ((evalState.streaks[habitId] ?? 0) < 1) {
      return { state, result: err('Shields can only protect an active streak.') };
    }
  }

  const key = entryKey(habitId, date);
  return {
    state: {
      ...state,
      overrides: {
        ...state.overrides,
        [key]: {
          kind: 'user-skip',
          ...(useShield ? { useShield: true } : {}),
        },
      },
    },
    result: ok(),
  };
}

export function unskipOccurrence(
  state: TrackerState,
  habitId: string,
  date: DateKey
): TrackerState {
  const key = entryKey(habitId, date);
  const override = state.overrides[key];
  if (override?.kind !== 'user-skip') {
    return state;
  }

  const nextOverrides = { ...state.overrides };
  delete nextOverrides[key];

  return {
    ...state,
    overrides: nextOverrides,
  };
}
