import { formatDisplayDate, isDateKey } from './dates';
import {
  err,
  isSystemHabit,
  ok,
  type DateKey,
  type Habit,
  type HabitStatus,
  type InactivePeriod,
  type StateResult,
  type TrackerState,
} from './types';

export function validateResumeDate(startDate: DateKey, resumeOn?: DateKey): string | null {
  const trimmed = resumeOn?.trim();
  if (trimmed) {
    if (!isDateKey(trimmed)) {
      return 'Resume date must be a valid YYYY-MM-DD date.';
    }
    if (trimmed <= startDate) {
      return 'Resume date must be in the future.';
    }
  }
  return null;
}

export function getInactivePeriodOnDate(habit: Habit, date: DateKey): InactivePeriod | undefined {
  return habit.inactivePeriods?.find(
    (period) => date >= period.startDate && (!period.endDate || date < period.endDate)
  );
}

export function getHabitStatusOnDate(habit: Habit, date: DateKey): HabitStatus {
  return getInactivePeriodOnDate(habit, date)?.kind ?? 'active';
}

export function describeHabitStatus(
  habit: Habit,
  date: DateKey
): { status: HabitStatus; label: string; suffix: string } {
  const period = getInactivePeriodOnDate(habit, date);
  if (!period) {
    return { status: 'active', label: 'Active', suffix: '' };
  }
  if (period.kind === 'paused') {
    const label = period.endDate ? `Paused until ${formatDisplayDate(period.endDate)}` : 'Paused';
    return { status: 'paused', label, suffix: ' (Paused)' };
  }
  return { status: 'ended', label: 'Ended', suffix: ' (Ended)' };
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
): StateResult {
  const habit = state.habits.find((h) => h.id === habitId);
  if (!habit) {
    return { state, result: err('Habit not found.') };
  }
  if (isSystemHabit(habit)) {
    return { state, result: err(`${habit.name} cannot be paused.`) };
  }
  const validationError = validateResumeDate(startDate, resumeOn);
  if (validationError) {
    return { state, result: err(validationError) };
  }

  const trimmedResume = resumeOn?.trim() || undefined;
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

  return { state: { ...state, habits: nextHabits }, result: ok() };
}

export function endHabit(state: TrackerState, habitId: string, startDate: DateKey): TrackerState {
  if (state.habits.some((h) => h.id === habitId && isSystemHabit(h))) {
    return state;
  }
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
