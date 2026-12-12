import { describe, expect, it } from 'vitest';
import {
  ALL_WEEKDAYS,
  MIGRAINE_HABIT_DEFAULT_CATEGORY,
  MIGRAINE_HABIT_DEFAULT_TARGET,
  MIGRAINE_HABIT_ID,
  MIGRAINE_HABIT_NAME,
  addBonusOccurrence,
  createEmptyMigraineState,
  createEmptyTrackerState,
  deleteHabit,
  deleteMigraineEntry,
  endHabit,
  ensureMigraineHabit,
  evaluateStreaksAndShields,
  getHabitTargetOnDate,
  isMigraineHabit,
  isSystemHabit,
  logMigraineEntry,
  pauseHabit,
  rescheduleOccurrence,
  skipOccurrence,
  syncMigraineHabitCompletions,
  toggleHabitSlot,
  updateHabit,
} from './habits';

const TODAY = '2026-12-11';
const NOW = new Date(2026, 11, 11, 12, 0, 0);

describe('built-in Migraine Habit', () => {
  it('auto-seeds Log Migraine with target 1 under Health and everyday schedule', () => {
    const seeded = ensureMigraineHabit(createEmptyTrackerState(), TODAY);
    expect(seeded.habits).toHaveLength(1);
    const habit = seeded.habits[0];
    expect(isMigraineHabit(habit)).toBe(true);
    expect(isSystemHabit(habit)).toBe(true);
    expect(habit).toMatchObject({
      id: MIGRAINE_HABIT_ID,
      name: MIGRAINE_HABIT_NAME,
      targetPerDay: MIGRAINE_HABIT_DEFAULT_TARGET,
      weekdays: [...ALL_WEEKDAYS],
      category: MIGRAINE_HABIT_DEFAULT_CATEGORY,
      createdAt: TODAY,
      systemKind: 'migraine',
    });
    expect(ensureMigraineHabit(seeded, TODAY)).toBe(seeded);
  });

  it('syncs completions per local date, caps at target, avoids carry-over, and updates on deletion', () => {
    let migraines = createEmptyMigraineState();
    migraines = logMigraineEntry(
      migraines,
      { date: '2026-12-10', status: 'no' },
      TODAY,
      NOW,
      'a'
    ).state;
    migraines = logMigraineEntry(
      migraines,
      { date: '2026-12-10', status: 'cusp', startTime: '14:00', note: 'Eyestrain' },
      TODAY,
      NOW,
      'b'
    ).state;

    let tracker = ensureMigraineHabit(createEmptyTrackerState(), TODAY, migraines);
    tracker = syncMigraineHabitCompletions(tracker, migraines);

    // Target 1 on Dec 10 caps at 1/1, zero carry-over to Dec 11
    expect(tracker.completions[`${MIGRAINE_HABIT_ID}:2026-12-10`]).toEqual([true]);
    expect(tracker.completions[`${MIGRAINE_HABIT_ID}:2026-12-11`]).toBeUndefined();

    // Increase target to 2 effective TODAY while preserving Dec 10's prior target of 1
    tracker = updateHabit(
      tracker,
      MIGRAINE_HABIT_ID,
      {
        name: 'Attempt Rename',
        targetPerDay: 2,
        weekdays: [1],
        category: 'Fitness',
        note: 'Track daily',
      },
      TODAY
    );
    const updated = tracker.habits.find(isMigraineHabit)!;
    expect(updated.name).toBe(MIGRAINE_HABIT_NAME);
    expect(updated.weekdays).toEqual([...ALL_WEEKDAYS]);
    expect(updated.category).toBe('Fitness');
    expect(updated.note).toBe('Track daily');
    expect(getHabitTargetOnDate(updated, '2026-12-10')).toBe(1);
    expect(getHabitTargetOnDate(updated, TODAY)).toBe(2);

    // Log 3 check-ins on TODAY -> capped at 2 / 2
    migraines = logMigraineEntry(migraines, { date: TODAY, status: 'no' }, TODAY, NOW, 'c').state;
    migraines = logMigraineEntry(
      migraines,
      { date: TODAY, status: 'yes', painScore: 5, startTime: '11:00' },
      TODAY,
      NOW,
      'd'
    ).state;
    migraines = logMigraineEntry(
      migraines,
      { date: TODAY, status: 'cusp', startTime: '16:00', note: 'Screen glare' },
      TODAY,
      NOW,
      'e'
    ).state;

    tracker = syncMigraineHabitCompletions(tracker, migraines);
    expect(tracker.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]).toEqual([true, true]);

    // Delete 1 surplus entry -> stays 2/2; delete another -> drops to 1/2; Dec 10 untouched
    migraines = deleteMigraineEntry(migraines, 'e');
    tracker = syncMigraineHabitCompletions(tracker, migraines);
    expect(tracker.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]).toEqual([true, true]);

    migraines = deleteMigraineEntry(migraines, 'd');
    tracker = syncMigraineHabitCompletions(tracker, migraines);
    expect(tracker.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]).toEqual([true, false]);
    expect(tracker.completions[`${MIGRAINE_HABIT_ID}:2026-12-10`]).toEqual([true]);
  });

  it('rejects manual toggle, delete, pause, end, skip, move, and bonus actions', () => {
    const tracker = ensureMigraineHabit(createEmptyTrackerState(), TODAY);
    expect(toggleHabitSlot(tracker, MIGRAINE_HABIT_ID, TODAY, 0)).toBe(tracker);
    expect(deleteHabit(tracker, MIGRAINE_HABIT_ID)).toBe(tracker);
    expect(endHabit(tracker, MIGRAINE_HABIT_ID, TODAY)).toBe(tracker);
    expect(pauseHabit(tracker, MIGRAINE_HABIT_ID, TODAY).result.ok).toBe(false);
    expect(skipOccurrence(tracker, MIGRAINE_HABIT_ID, TODAY, false).result.ok).toBe(false);
    expect(rescheduleOccurrence(tracker, MIGRAINE_HABIT_ID, TODAY, '2026-12-12').result.ok).toBe(
      false
    );
    expect(addBonusOccurrence(tracker, MIGRAINE_HABIT_ID, '2026-12-12').result.ok).toBe(false);
  });

  it('earns Shield milestones on streaks and resets without consuming central Shields on missed past days', () => {
    let migraines = createEmptyMigraineState();
    for (const date of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10']) {
      migraines = logMigraineEntry(
        migraines,
        { date, status: 'no' },
        '2026-12-12',
        NOW,
        `m-${date}`
      ).state;
    }

    let tracker = ensureMigraineHabit(createEmptyTrackerState(), '2026-12-10', migraines);
    tracker = syncMigraineHabitCompletions(tracker, migraines);

    // 4 consecutive days (Dec 7..10) = 2 milestones -> earns 1 Shield
    const onDec10 = evaluateStreaksAndShields(tracker, '2026-12-10');
    expect(onDec10.streaks[MIGRAINE_HABIT_ID]).toBe(4);
    expect(onDec10.shields.count).toBe(1);

    // Missed Dec 11 evaluated on Dec 12 -> streak resets to 0, Shield stays 1 (not consumed)
    const onDec12 = evaluateStreaksAndShields(tracker, '2026-12-12');
    expect(onDec12.streaks[MIGRAINE_HABIT_ID]).toBe(0);
    expect(onDec12.shields.count).toBe(1);
    expect(onDec12.shields.protectedDays[`${MIGRAINE_HABIT_ID}:2026-12-11`]).toBeUndefined();
  });
});
