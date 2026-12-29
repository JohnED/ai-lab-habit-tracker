import {
  ALL_WEEKDAYS,
  MOOD_HABIT_DEFAULT_CATEGORY,
  MOOD_HABIT_ID,
  MOOD_HABIT_NAME,
  addBonusOccurrence,
  addHabit,
  createEmptyMoodState,
  createEmptyTrackerState,
  deleteHabit,
  deleteMoodEntry,
  endHabit,
  ensureMoodHabit,
  evaluateStreaksAndShields,
  getDaySummary,
  getHabitTargetOnDate,
  isMoodHabit,
  logMoodEntry,
  pauseHabit,
  rescheduleOccurrence,
  skipOccurrence,
  syncMoodHabitCompletions,
  toggleHabitSlot,
  updateHabit,
} from './habits';

describe('moodHabit domain', () => {
  it('auto-seeds Log Mood once with default target 1, everyday schedule, and Mental Well-being', () => {
    const empty = createEmptyTrackerState();
    const seeded = ensureMoodHabit(empty, '2026-12-09');
    expect(seeded.habits).toHaveLength(1);
    const moodHabit = seeded.habits[0];
    expect(isMoodHabit(moodHabit)).toBe(true);
    expect(moodHabit).toMatchObject({
      id: MOOD_HABIT_ID,
      name: MOOD_HABIT_NAME,
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-09',
      category: MOOD_HABIT_DEFAULT_CATEGORY,
      systemKind: 'mood',
    });

    // Idempotent when already present and valid
    expect(ensureMoodHabit(seeded, '2026-12-09')).toBe(seeded);
  });

  it('syncs completions strictly per local date, caps surplus moods, prevents carry-over, and removes deleted moods', () => {
    let tracker = ensureMoodHabit(createEmptyTrackerState(), '2026-12-08');
    let moods = createEmptyMoodState();

    // Dec 8: log 2 moods against default target 1 -> capped at 1 / 1, Dec 9 remains 0 / 1 (no carry-over)
    moods = logMoodEntry(moods, 7, undefined, new Date(2026, 11, 8, 9, 0, 0), 'm8-1').state;
    moods = logMoodEntry(moods, 9, undefined, new Date(2026, 11, 8, 18, 0, 0), 'm8-2').state;
    tracker = syncMoodHabitCompletions(tracker, moods);

    expect(tracker.completions[`${MOOD_HABIT_ID}:2026-12-08`]).toEqual([true]);
    expect(tracker.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toBeUndefined();
    expect(getDaySummary(tracker, '2026-12-08')).toMatchObject({ completed: 1, target: 1 });
    expect(getDaySummary(tracker, '2026-12-09')).toMatchObject({ completed: 0, target: 1 });

    // Edit minimum moods per day on Dec 9 from 1 -> 2 (Dec 8 history preserved at target 1)
    tracker = updateHabit(
      tracker,
      MOOD_HABIT_ID,
      { name: 'Custom Name Ignored', targetPerDay: 2, weekdays: [1], category: 'Health' },
      '2026-12-09'
    );
    const updated = tracker.habits.find(isMoodHabit)!;
    expect(updated.name).toBe(MOOD_HABIT_NAME);
    expect(updated.weekdays).toEqual([...ALL_WEEKDAYS]);
    expect(getHabitTargetOnDate(updated, '2026-12-08')).toBe(1);
    expect(getHabitTargetOnDate(updated, '2026-12-09')).toBe(2);

    // Dec 9: log 3 moods -> capped at 2 / 2
    moods = logMoodEntry(moods, 5, undefined, new Date(2026, 11, 9, 9, 0, 0), 'm9-1').state;
    moods = logMoodEntry(moods, 6, undefined, new Date(2026, 11, 9, 13, 0, 0), 'm9-2').state;
    moods = logMoodEntry(moods, 8, undefined, new Date(2026, 11, 9, 20, 0, 0), 'm9-3').state;
    tracker = syncMoodHabitCompletions(tracker, moods);

    expect(tracker.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toEqual([true, true]);
    expect(getDaySummary(tracker, '2026-12-09')).toMatchObject({ completed: 2, target: 2 });
    expect(getDaySummary(tracker, '2026-12-08')).toMatchObject({ completed: 1, target: 1 });

    // Delete 1 surplus mood (2 remain) -> stays 2 / 2
    moods = deleteMoodEntry(moods, 'm9-3');
    tracker = syncMoodHabitCompletions(tracker, moods);
    expect(tracker.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toEqual([true, true]);

    // Delete another mood (1 remains) -> drops to 1 / 2
    moods = deleteMoodEntry(moods, 'm9-2');
    tracker = syncMoodHabitCompletions(tracker, moods);
    expect(tracker.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toEqual([true, false]);

    // Delete last mood -> clears completion
    moods = deleteMoodEntry(moods, 'm9-1');
    tracker = syncMoodHabitCompletions(tracker, moods);
    expect(tracker.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toBeUndefined();
  });

  it('blocks manual slot toggling, deletion, pause, end, skip, move, and bonus overrides on the Mood Habit', () => {
    const tracker = ensureMoodHabit(createEmptyTrackerState(), '2026-12-09');

    expect(toggleHabitSlot(tracker, MOOD_HABIT_ID, '2026-12-09', 0)).toBe(tracker);
    expect(deleteHabit(tracker, MOOD_HABIT_ID)).toBe(tracker);
    expect(endHabit(tracker, MOOD_HABIT_ID, '2026-12-09')).toBe(tracker);

    expect(pauseHabit(tracker, MOOD_HABIT_ID, '2026-12-09').result.ok).toBe(false);
    expect(skipOccurrence(tracker, MOOD_HABIT_ID, '2026-12-09', false).result.ok).toBe(false);
    expect(rescheduleOccurrence(tracker, MOOD_HABIT_ID, '2026-12-09', '2026-12-10').result.ok).toBe(
      false
    );
    expect(addBonusOccurrence(tracker, MOOD_HABIT_ID, '2026-12-10').result.ok).toBe(false);
  });

  it('earns central Shield milestones when full daily minimum is met, but resets streak without consuming Shields on missed past days', () => {
    // 4 consecutive days (Dec 5..8) at minimum 1/day -> 4d streak, 2 milestones -> 1 central Shield earned
    let tracker = ensureMoodHabit(createEmptyTrackerState(), '2026-12-05');
    tracker = addHabit(tracker, {
      id: 'water',
      name: 'Water',
      targetPerDay: 1,
      weekdays: ALL_WEEKDAYS.slice(),
      createdAt: '2026-12-05',
    });

    let moods = createEmptyMoodState();
    for (const day of [5, 6, 7, 8]) {
      moods = logMoodEntry(
        moods,
        7,
        undefined,
        new Date(2026, 11, day, 10, 0, 0),
        `m-${day}`
      ).state;
    }
    tracker = syncMoodHabitCompletions(tracker, moods);

    const onDec8 = evaluateStreaksAndShields(tracker, '2026-12-08');
    expect(onDec8.streaks[MOOD_HABIT_ID]).toBe(4);
    expect(onDec8.shields.count).toBe(1);

    // Advance to Dec 10 (Dec 9 was missed for Log Mood; Water was skipped on Dec 9 so wait - Water also missed Dec 9 if active)
    // Make Water created on Dec 10 so only Log Mood misses Dec 9 while 1 Shield is in pool
    tracker = {
      ...tracker,
      habits: tracker.habits.map((h) => (h.id === 'water' ? { ...h, createdAt: '2026-12-10' } : h)),
    };
    const onDec10 = evaluateStreaksAndShields(tracker, '2026-12-10');
    expect(onDec10.streaks[MOOD_HABIT_ID]).toBe(0);
    expect(onDec10.shields.count).toBe(1);
    expect(onDec10.shields.protectedDays[`${MOOD_HABIT_ID}:2026-12-09`]).toBeUndefined();
  });

  it('seeds createdAt from the earliest mood entry and avoids duplicating Mental Well-being category', () => {
    let moods = createEmptyMoodState();
    moods = logMoodEntry(moods, 6, undefined, new Date(2026, 11, 8, 9, 0, 0), 'm-later').state;
    moods = logMoodEntry(moods, 8, undefined, new Date(2026, 11, 3, 9, 0, 0), 'm-earliest').state;
    moods = logMoodEntry(moods, 7, undefined, new Date(2026, 11, 5, 9, 0, 0), 'm-mid').state;

    const base = {
      ...createEmptyTrackerState(),
      categories: ['Health', MOOD_HABIT_DEFAULT_CATEGORY.toLowerCase()],
    };
    const seeded = ensureMoodHabit(base, '2026-12-09', moods);
    const moodHabit = seeded.habits.find(isMoodHabit)!;
    expect(moodHabit.createdAt).toBe('2026-12-03');
    expect(seeded.categories).toEqual(['Health', MOOD_HABIT_DEFAULT_CATEGORY.toLowerCase()]);
  });

  it('repairs corrupted mood habit metadata, backfills targetHistory, and strips forbidden overrides, shields, and extraTargets', () => {
    let moods = createEmptyMoodState();
    moods = logMoodEntry(moods, 7, undefined, new Date(2026, 11, 1, 8, 0, 0), 'm-old').state;

    let state = addHabit(createEmptyTrackerState(), {
      id: 'water',
      name: 'Water',
      targetPerDay: 2,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-01',
    });
    state = {
      ...state,
      habits: [
        ...state.habits,
        {
          id: MOOD_HABIT_ID,
          name: 'Tampered Name',
          targetPerDay: 2,
          weekdays: [1, 3, 5],
          createdAt: '2026-12-05',
          inactivePeriods: [{ kind: 'paused', startDate: '2026-12-06' }],
          targetHistory: [
            { effectiveFrom: '2026-12-05', targetPerDay: 1 },
            { effectiveFrom: '2026-12-08', targetPerDay: 2 },
          ],
        },
      ],
      overrides: {
        [`${MOOD_HABIT_ID}:2026-12-06`]: { kind: 'user-skip' },
        [`${MOOD_HABIT_ID}:2026-12-07`]: { kind: 'bonus' },
        'water:2026-12-06': { kind: 'bonus' },
      },
      shields: {
        count: 2,
        protectedDays: {
          [`${MOOD_HABIT_ID}:2026-12-06`]: true,
          'water:2026-12-05': true,
        },
      },
      extraTargets: {
        [`${MOOD_HABIT_ID}:2026-12-06`]: 1,
        'water:2026-12-06': 2,
      },
    };

    const repaired = ensureMoodHabit(state, '2026-12-09', moods);
    const moodHabit = repaired.habits.find(isMoodHabit)!;
    expect(moodHabit.name).toBe(MOOD_HABIT_NAME);
    expect(moodHabit.systemKind).toBe('mood');
    expect(moodHabit.weekdays).toEqual([...ALL_WEEKDAYS]);
    expect(moodHabit.createdAt).toBe('2026-12-01');
    expect(moodHabit.inactivePeriods).toBeUndefined();
    expect(moodHabit.targetHistory).toEqual([
      { effectiveFrom: '2026-12-01', targetPerDay: 1 },
      { effectiveFrom: '2026-12-08', targetPerDay: 2 },
    ]);
    expect(repaired.overrides).toEqual({ 'water:2026-12-06': { kind: 'bonus' } });
    expect(repaired.shields?.protectedDays).toEqual({ 'water:2026-12-05': true });
    expect(repaired.extraTargets).toEqual({ 'water:2026-12-06': 2 });

    // When the only extraTarget belongs to mood habit, extraTargets is omitted after cleanup
    const onlyMoodExtra = {
      ...repaired,
      extraTargets: { [`${MOOD_HABIT_ID}:2026-12-08`]: 1 },
    };
    const cleaned = ensureMoodHabit(onlyMoodExtra, '2026-12-09', moods);
    expect(cleaned.extraTargets).toBeUndefined();
  });

  it('returns state by reference when mood habit is missing or completions already match, and ignores non-mood completion keys', () => {
    const empty = createEmptyTrackerState();
    const moods = logMoodEntry(
      createEmptyMoodState(),
      7,
      undefined,
      new Date(2026, 11, 9, 9, 0, 0),
      'm1'
    ).state;
    expect(syncMoodHabitCompletions(empty, moods)).toBe(empty);

    let tracker = ensureMoodHabit(createEmptyTrackerState(), '2026-12-09');
    tracker = addHabit(tracker, {
      id: 'water',
      name: 'Water',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-09',
    });
    tracker = toggleHabitSlot(tracker, 'water', '2026-12-09', 0);

    const synced = syncMoodHabitCompletions(tracker, moods);
    expect(synced.completions['water:2026-12-09']).toEqual([true]);
    expect(synced.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toEqual([true]);
    // Second sync with identical state returns exact same reference
    expect(syncMoodHabitCompletions(synced, moods)).toBe(synced);
  });
});
