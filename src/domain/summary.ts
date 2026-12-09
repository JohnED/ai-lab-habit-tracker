import { entryKey, formatDisplayDate, getDateRange } from './dates';
import { isHabitScheduledOnDate } from './schedule';
import {
  ALL_FILTER,
  CATEGORY_FILTER_PREFIX,
  DEFAULT_HEATMAP_DAYS,
  UNCATEGORIZED_FILTER_VALUE,
  type DateKey,
  type DaySummary,
  type Habit,
  type HeatmapLevel,
  type TrackerState,
} from './types';

export function countCompletedSlots(slots: boolean[] | undefined, targetPerDay: number): number {
  if (!slots || slots.length === 0) {
    return 0;
  }
  let count = 0;
  for (let i = 0; i < slots.length; i += 1) {
    if (slots[i]) {
      count += 1;
      if (count >= targetPerDay) {
        return targetPerDay;
      }
    }
  }
  return count;
}

export function resolveFilteredHabits(habits: Habit[], filter: string): Habit[] {
  if (filter === ALL_FILTER) {
    return habits;
  }
  if (filter === UNCATEGORIZED_FILTER_VALUE) {
    return habits.filter((h) => !h.category);
  }
  if (filter.startsWith(CATEGORY_FILTER_PREFIX)) {
    const categoryName = filter.slice(CATEGORY_FILTER_PREFIX.length);
    return habits.filter((h) => h.category === categoryName);
  }
  return habits.filter((h) => h.id === filter);
}

function summarizeHabitsOnDate(state: TrackerState, habits: Habit[], date: DateKey): DaySummary {
  let completed = 0;
  let target = 0;

  for (const habit of habits) {
    if (!isHabitScheduledOnDate(habit, date, state.overrides)) {
      continue;
    }
    target += habit.targetPerDay;
    completed += countCompletedSlots(
      state.completions[entryKey(habit.id, date)],
      habit.targetPerDay
    );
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

export function getDaySummary(
  state: TrackerState,
  date: DateKey,
  filter: string = ALL_FILTER
): DaySummary {
  return summarizeHabitsOnDate(state, resolveFilteredHabits(state.habits, filter), date);
}

export function getHeatmapDays(
  state: TrackerState,
  endDate: DateKey,
  totalDays: number = DEFAULT_HEATMAP_DAYS,
  filter: string = ALL_FILTER
): DaySummary[] {
  const relevantHabits = resolveFilteredHabits(state.habits, filter);
  return getDateRange(endDate, totalDays).map((date) =>
    summarizeHabitsOnDate(state, relevantHabits, date)
  );
}

export function describeSummary(day: DaySummary): string {
  const label = formatDisplayDate(day.date);
  if (day.level === 'unscheduled') return `${label}: nothing scheduled`;
  return `${label}: ${day.completed} / ${day.target} completed`;
}
