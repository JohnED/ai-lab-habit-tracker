import { addDays, entryKey, extractDateFromKey, extractHabitIdFromKey, isDateKey } from './dates';
import { getHabitTargetOnDate, isHabitScheduledOnDate } from './schedule';
import { countCompletedSlots } from './summary';
import {
  MAX_SHIELDS,
  SHIELD_EARN_STREAK_DAYS,
  SHIELD_MILESTONES_PER_SHIELD,
  isSystemHabit,
  type DateKey,
  type ShieldLedger,
  type StreakSnapshot,
  type TrackerState,
} from './types';

function extractValidDateFromKey(key: string): DateKey | null {
  const candidate = extractDateFromKey(key);
  return isDateKey(candidate) ? candidate : null;
}

function findEarliestRelevantDate(state: TrackerState): DateKey | null {
  if (state.habits.length === 0) return null;
  const habitIds = new Set(state.habits.map((h) => h.id));
  let earliest = state.habits[0].createdAt;

  for (const habit of state.habits) {
    if (habit.createdAt < earliest) earliest = habit.createdAt;
  }
  for (const key of Object.keys(state.overrides)) {
    if (!habitIds.has(extractHabitIdFromKey(key))) continue;
    const date = extractValidDateFromKey(key);
    if (date && date < earliest) earliest = date;
  }
  for (const key of Object.keys(state.completions)) {
    if (!habitIds.has(extractHabitIdFromKey(key))) continue;
    const date = extractValidDateFromKey(key);
    if (date && date < earliest) earliest = date;
  }

  return earliest;
}

function ledgersEqual(a: ShieldLedger | undefined, b: ShieldLedger): boolean {
  if (!a || a.count !== b.count) return false;
  const aKeys = Object.keys(a.protectedDays);
  const bKeys = Object.keys(b.protectedDays);
  if (aKeys.length !== bKeys.length) return false;
  for (const key of aKeys) {
    if (!b.protectedDays[key]) return false;
  }
  return true;
}

/**
 * Deterministically evaluates per-habit active streaks and the central Shield pool
 * chronologically through `today`.
 *
 * - Every `SHIELD_EARN_STREAK_DAYS` consecutive scheduled full-target days on a habit
 *   earns 1 qualifying milestone; every `SHIELD_MILESTONES_PER_SHIELD` milestones awards
 *   +1 central Shield (capped at `MAX_SHIELDS`).
 * - When a past scheduled day (`date < today`) ends incomplete for a habit with an active
 *   streak (>= 1), 1 Shield is automatically deducted (prioritizing longest active streak
 *   first, breaking ties by card order) to freeze the streak without altering completions.
 * - On `today`, incomplete habits are still in progress and neither lose their streak nor
 *   consume a Shield yet.
 */
export function evaluateStreaksAndShields(state: TrackerState, today: DateKey): StreakSnapshot {
  const streaks: Record<string, number> = {};
  for (const habit of state.habits) {
    streaks[habit.id] = 0;
  }

  const earliest = findEarliestRelevantDate(state);
  if (!earliest || earliest > today) {
    return {
      shields: { count: 0, protectedDays: {} },
      streaks,
    };
  }

  let shieldCount = 0;
  let pendingMilestones = 0;
  const protectedDays: Record<string, true> = {};

  for (let date = earliest; date <= today; date = addDays(date, 1)) {
    const missed: Array<{ habitId: string; streak: number; index: number }> = [];
    const userSkippedWithShield: string[] = [];
    const userSkippedWithoutShield: string[] = [];

    for (let index = 0; index < state.habits.length; index += 1) {
      const habit = state.habits[index];
      const override = state.overrides[entryKey(habit.id, date)];
      if (override) {
        switch (override.kind) {
          case 'user-skip':
            if (override.useShield) {
              userSkippedWithShield.push(habit.id);
            } else {
              userSkippedWithoutShield.push(habit.id);
            }
            continue;
          case 'moved-out':
          case 'moved-in':
          case 'bonus':
            break;
          default: {
            const _exhaustive: never = override;
            void _exhaustive;
          }
        }
      }

      if (!isHabitScheduledOnDate(habit, date, state.overrides)) {
        continue;
      }
      const target = getHabitTargetOnDate(habit, date, state.extraTargets);
      const completed = countCompletedSlots(state.completions[entryKey(habit.id, date)]);

      if (completed >= target) {
        const nextStreak = streaks[habit.id] + 1;
        streaks[habit.id] = nextStreak;
        if (nextStreak % SHIELD_EARN_STREAK_DAYS === 0) {
          pendingMilestones += 1;
          if (pendingMilestones >= SHIELD_MILESTONES_PER_SHIELD) {
            pendingMilestones -= SHIELD_MILESTONES_PER_SHIELD;
            shieldCount = Math.min(MAX_SHIELDS, shieldCount + 1);
          }
        }
      } else if (date < today && streaks[habit.id] >= 1) {
        if (isSystemHabit(habit)) {
          streaks[habit.id] = 0;
        } else {
          missed.push({ habitId: habit.id, streak: streaks[habit.id], index });
        }
      }
    }

    for (const habitId of userSkippedWithoutShield) {
      streaks[habitId] = 0;
    }

    for (const habitId of userSkippedWithShield) {
      if (streaks[habitId] >= 1 && shieldCount > 0) {
        shieldCount -= 1;
        protectedDays[entryKey(habitId, date)] = true;
      } else {
        streaks[habitId] = 0;
      }
    }

    if (missed.length > 0) {
      missed.sort((a, b) => b.streak - a.streak || a.index - b.index);
      for (const item of missed) {
        if (shieldCount > 0) {
          shieldCount -= 1;
          protectedDays[entryKey(item.habitId, date)] = true;
        } else {
          streaks[item.habitId] = 0;
        }
      }
    }
  }

  return {
    shields: { count: shieldCount, protectedDays },
    streaks,
  };
}

export function reconcileShields(state: TrackerState, today: DateKey): TrackerState {
  const { shields } = evaluateStreaksAndShields(state, today);
  if (ledgersEqual(state.shields, shields)) {
    return state;
  }
  return {
    ...state,
    shields,
  };
}
