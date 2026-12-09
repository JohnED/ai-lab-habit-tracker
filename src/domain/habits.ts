export type DateKey = string;

export type HabitStatus = 'active' | 'paused' | 'ended';

export interface InactivePeriod {
  kind: 'paused' | 'ended';
  /** Inclusive local start date (YYYY-MM-DD). */
  startDate: DateKey;
  /** Exclusive local end/resume date (YYYY-MM-DD); omitted when open-ended. */
  endDate?: DateKey;
}

export interface Habit {
  id: string;
  name: string;
  targetPerDay: number;
  /** Local weekdays 0 (Sunday) through 6 (Saturday). */
  weekdays: number[];
  createdAt: DateKey;
  category?: string;
  inactivePeriods?: InactivePeriod[];
}

export interface HabitInput {
  name: string;
  targetPerDay: number;
  weekdays: number[];
  category?: string;
}

export type OverrideKind = 'skip' | 'add';

export interface DateOverride {
  kind: OverrideKind;
  sourceDate?: DateKey;
  targetDate?: DateKey;
  isBonus?: boolean;
}

export interface TrackerState {
  version: 1;
  habits: Habit[];
  categories: string[];
  overrides: Record<string, DateOverride>;
  completions: Record<string, boolean[]>;
}

export type ScheduleReason = 'regular' | 'moved-in' | 'bonus' | 'skipped' | 'off-schedule';

export type HeatmapLevel = 'unscheduled' | 'zero' | 'low' | 'mid' | 'full';

export interface DaySummary {
  date: DateKey;
  completed: number;
  target: number;
  ratio: number;
  level: HeatmapLevel;
}

export const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export const DEFAULT_CATEGORIES = [
  'Fitness',
  'Mental Well-being',
  'Health',
  'Productivity',
] as const;

export const CATEGORY_FILTER_PREFIX = 'category:';
export const UNCATEGORIZED_FILTER_VALUE = `${CATEGORY_FILTER_PREFIX}__uncategorized__`;

export function categoryFilterValue(category: string): string {
  return `${CATEGORY_FILTER_PREFIX}${category}`;
}

export function entryKey(habitId: string, date: DateKey): string {
  return `${habitId}:${date}`;
}

export function formatLocalDate(date: Date): DateKey {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDate(dateKey: DateKey): Date {
  const [yearStr, monthStr, dayStr] = dateKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  // Noon local avoids DST midnight boundary jumps when adding/subtracting days.
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function getTodayKey(now: Date = new Date()): DateKey {
  return formatLocalDate(now);
}

export function getWeekday(dateKey: DateKey): number {
  return parseLocalDate(dateKey).getDay();
}

export function addDays(dateKey: DateKey, delta: number): DateKey {
  const date = parseLocalDate(dateKey);
  date.setDate(date.getDate() + delta);
  return formatLocalDate(date);
}

export function getDateRange(endDate: DateKey, totalDays: number): DateKey[] {
  if (totalDays <= 0) {
    return [];
  }
  const result: DateKey[] = [];
  for (let offset = totalDays - 1; offset >= 0; offset -= 1) {
    result.push(addDays(endDate, -offset));
  }
  return result;
}

export function formatDisplayDate(dateKey: DateKey): string {
  return parseLocalDate(dateKey).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function createEmptyTrackerState(): TrackerState {
  return {
    version: 1,
    habits: [],
    categories: [...DEFAULT_CATEGORIES],
    overrides: {},
    completions: {},
  };
}

export function addCategory(
  state: TrackerState,
  rawName: string
): { state: TrackerState; category?: string; error?: string } {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { state, error: 'Category name is required.' };
  }
  const existing = state.categories.find((c) => c.toLowerCase() === trimmed.toLowerCase());
  if (existing) {
    return { state, category: existing };
  }
  return {
    state: {
      ...state,
      categories: [...state.categories, trimmed],
    },
    category: trimmed,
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
  let nextState = state;
  let resolvedCategory: string | undefined;
  const trimmedCategory = input.category?.trim();
  if (trimmedCategory) {
    const added = addCategory(nextState, trimmedCategory);
    nextState = added.state;
    resolvedCategory = added.category;
  }

  const habit: Habit = {
    id: input.id ?? generateId(),
    name: input.name.trim(),
    targetPerDay: Math.floor(input.targetPerDay),
    weekdays: normalizeWeekdays(input.weekdays),
    createdAt: input.createdAt ?? getTodayKey(),
    ...(resolvedCategory ? { category: resolvedCategory } : {}),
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
  let nextState = state;
  let resolvedCategory: string | undefined;
  const trimmedCategory = input.category?.trim();
  if (trimmedCategory) {
    const added = addCategory(nextState, trimmedCategory);
    nextState = added.state;
    resolvedCategory = added.category;
  }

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
      ...(resolvedCategory ? { category: resolvedCategory } : {}),
    };
  });

  const prefix = `${habitId}:`;
  const nextCompletions: Record<string, boolean[]> = {};
  for (const [key, slots] of Object.entries(nextState.completions)) {
    nextCompletions[key] = key.startsWith(prefix) ? clampSlots(slots, nextTarget) : slots;
  }

  return {
    ...nextState,
    habits: nextHabits,
    completions: nextCompletions,
  };
}

export function deleteHabit(state: TrackerState, habitId: string): TrackerState {
  const prefix = `${habitId}:`;
  const nextOverrides: Record<string, DateOverride> = {};
  for (const [key, override] of Object.entries(state.overrides)) {
    if (!key.startsWith(prefix)) {
      nextOverrides[key] = override;
    }
  }

  const nextCompletions: Record<string, boolean[]> = {};
  for (const [key, slots] of Object.entries(state.completions)) {
    if (!key.startsWith(prefix)) {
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

export function getInactivePeriodOnDate(habit: Habit, date: DateKey): InactivePeriod | undefined {
  return habit.inactivePeriods?.find(
    (period) => date >= period.startDate && (!period.endDate || date < period.endDate)
  );
}

export function getHabitStatusOnDate(habit: Habit, date: DateKey): HabitStatus {
  return getInactivePeriodOnDate(habit, date)?.kind ?? 'active';
}

function truncatePeriodsAt(
  periods: InactivePeriod[] | undefined,
  cutDate: DateKey,
  dropFuture: boolean
): InactivePeriod[] {
  const result: InactivePeriod[] = [];
  for (const period of periods ?? []) {
    if (period.startDate >= cutDate) {
      if (!dropFuture && period.startDate > cutDate) {
        result.push(period);
      }
      continue;
    }
    if (!period.endDate || period.endDate > cutDate) {
      result.push({ ...period, endDate: cutDate });
    } else {
      result.push(period);
    }
  }
  return result;
}

export function pauseHabit(
  state: TrackerState,
  habitId: string,
  startDate: DateKey,
  resumeOn?: DateKey
): { state: TrackerState; error?: string } {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) {
    return { state, error: 'Habit not found.' };
  }
  const trimmedResume = resumeOn?.trim() || undefined;
  if (trimmedResume && trimmedResume <= startDate) {
    return { state, error: 'Resume date must be in the future.' };
  }

  const nextPeriod: InactivePeriod = {
    kind: 'paused',
    startDate,
    ...(trimmedResume ? { endDate: trimmedResume } : {}),
  };

  const nextHabits = state.habits.map((h) => {
    if (h.id !== habitId) return h;
    const base = truncatePeriodsAt(h.inactivePeriods, startDate, true);
    return { ...h, inactivePeriods: [...base, nextPeriod] };
  });

  return { state: { ...state, habits: nextHabits } };
}

export function endHabit(
  state: TrackerState,
  habitId: string,
  startDate: DateKey
): TrackerState {
  const nextHabits = state.habits.map((h) => {
    if (h.id !== habitId) return h;
    const base = truncatePeriodsAt(h.inactivePeriods, startDate, true);
    return { ...h, inactivePeriods: [...base, { kind: 'ended' as const, startDate }] };
  });
  return { ...state, habits: nextHabits };
}

export function restartHabit(
  state: TrackerState,
  habitId: string,
  restartDate: DateKey
): TrackerState {
  const nextHabits = state.habits.map((h) => {
    if (h.id !== habitId) return h;
    const nextPeriods = truncatePeriodsAt(h.inactivePeriods, restartDate, false);
    if (nextPeriods.length === 0) {
      const { inactivePeriods: _removed, ...rest } = h;
      return rest;
    }
    return { ...h, inactivePeriods: nextPeriods };
  });
  return { ...state, habits: nextHabits };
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

export function moveOccurrence(
  state: TrackerState,
  habitId: string,
  sourceDate: DateKey,
  targetDate: DateKey
): { state: TrackerState; error?: string } {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) {
    return { state, error: 'Habit not found.' };
  }
  if (!targetDate) {
    return { state, error: 'Choose a target date.' };
  }
  if (targetDate === sourceDate) {
    return { state, error: 'Target date must differ from the current date.' };
  }
  if (!isHabitScheduledOnDate(habit, sourceDate, state.overrides)) {
    return { state, error: 'Source date is not currently scheduled.' };
  }
  if (isHabitScheduledOnDate(habit, targetDate, state.overrides)) {
    return { state, error: 'This habit is already scheduled on that date.' };
  }

  const sourceKey = entryKey(habitId, sourceDate);
  const targetKey = entryKey(habitId, targetDate);
  const nextOverrides = { ...state.overrides };
  const nextCompletions = { ...state.completions };

  // Clear or skip source date depending on whether it was naturally scheduled.
  if (isNaturallyScheduled(habit, sourceDate)) {
    nextOverrides[sourceKey] = { kind: 'skip', targetDate };
  } else {
    delete nextOverrides[sourceKey];
  }

  // Restore natural schedule if target was skipped, otherwise mark moved-in.
  if (isNaturallyScheduled(habit, targetDate) && nextOverrides[targetKey]?.kind === 'skip') {
    delete nextOverrides[targetKey];
  } else {
    nextOverrides[targetKey] = { kind: 'add', sourceDate, isBonus: false };
  }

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
  };
}

export function addBonusOccurrence(
  state: TrackerState,
  habitId: string,
  date: DateKey
): { state: TrackerState; error?: string } {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) {
    return { state, error: 'Habit not found.' };
  }
  if (isHabitScheduledOnDate(habit, date, state.overrides)) {
    return { state, error: 'This habit is already scheduled on that date.' };
  }

  const key = entryKey(habitId, date);
  const nextOverrides = { ...state.overrides };

  if (isNaturallyScheduled(habit, date) && nextOverrides[key]?.kind === 'skip') {
    delete nextOverrides[key];
  } else {
    nextOverrides[key] = { kind: 'add', isBonus: true };
  }

  return {
    state: {
      ...state,
      overrides: nextOverrides,
    },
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

export function getDaySummary(
  state: TrackerState,
  date: DateKey,
  filterHabitId: string = 'all'
): DaySummary {
  let relevantHabits: Habit[];
  if (filterHabitId === 'all') {
    relevantHabits = state.habits;
  } else if (filterHabitId === UNCATEGORIZED_FILTER_VALUE) {
    relevantHabits = state.habits.filter((h) => !h.category);
  } else if (filterHabitId.startsWith(CATEGORY_FILTER_PREFIX)) {
    const categoryName = filterHabitId.slice(CATEGORY_FILTER_PREFIX.length);
    relevantHabits = state.habits.filter((h) => h.category === categoryName);
  } else {
    relevantHabits = state.habits.filter((h) => h.id === filterHabitId);
  }

  let completed = 0;
  let target = 0;

  for (const habit of relevantHabits) {
    if (!isHabitScheduledOnDate(habit, date, state.overrides)) {
      continue;
    }
    target += habit.targetPerDay;
    const slots = getHabitSlots(state, habit, date);
    completed += slots.filter(Boolean).length;
  }

  if (target === 0) {
    return { date, completed: 0, target: 0, ratio: 0, level: 'unscheduled' };
  }

  const ratio = completed / target;
  let level: HeatmapLevel;
  if (completed === 0) {
    level = 'zero';
  } else if (completed >= target) {
    level = 'full';
  } else if (ratio < 0.5) {
    level = 'low';
  } else {
    level = 'mid';
  }

  return { date, completed, target, ratio, level };
}

export function getHeatmapDays(
  state: TrackerState,
  endDate: DateKey,
  totalDays: number = 84,
  filterHabitId: string = 'all'
): DaySummary[] {
  return getDateRange(endDate, totalDays).map((date) =>
    getDaySummary(state, date, filterHabitId)
  );
}
