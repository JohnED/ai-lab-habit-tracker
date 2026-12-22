import {
  ALL_WEEKDAYS,
  DEFAULT_CATEGORIES,
  MAX_SHIELDS,
  SHIELD_EARN_STREAK_DAYS,
  SHIELD_MILESTONES_PER_SHIELD,
  UNCATEGORIZED_FILTER_VALUE,
  addBonusOccurrence,
  addCategory,
  addDays,
  addExtraSlot,
  addHabit,
  belongsToHabit,
  categoryFilterValue,
  countCompletedSlots,
  createEmptyTrackerState,
  deleteHabit,
  describeHabitStatus,
  endHabit,
  evaluateStreaksAndShields,
  formatLocalDate,
  getDateRange,
  getDaySummary,
  getHabitBaseTargetOnDate,
  getHabitExtraTargetOnDate,
  getHabitSlots,
  getHabitStatusOnDate,
  getHabitTargetOnDate,
  getHeatmapDays,
  getInactivePeriodOnDate,
  getScheduleReason,
  getWeekday,
  groupByCategory,
  isDateKey,
  isEverydayHabit,
  isHabitScheduledOnDate,
  parseLocalDate,
  pauseHabit,
  removeExtraSlot,
  reconcileShields,
  removeAddedOccurrence,
  reorderHabit,
  rescheduleOccurrence,
  restartHabit,
  skipOccurrence,
  toggleHabitSlot,
  unskipOccurrence,
  updateHabit,
  validateHabitInput,
} from './habits';

describe('local date helpers', () => {
  it('formats local year-month-day without UTC shifting', () => {
    const lateNight = new Date(2026, 11, 9, 23, 55, 0);
    expect(formatLocalDate(lateNight)).toBe('2026-12-09');

    const earlyMorning = new Date(2026, 0, 5, 0, 5, 0);
    expect(formatLocalDate(earlyMorning)).toBe('2026-01-05');
  });

  it('adds and subtracts days across month, year, and DST boundaries', () => {
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDays('2026-03-09', -1)).toBe('2026-03-08');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('extracts local weekday accurately', () => {
    // 2026-12-09 is Wednesday (3)
    expect(getWeekday('2026-12-09')).toBe(3);
    expect(parseLocalDate('2026-12-09').getDate()).toBe(9);
  });

  it('generates an inclusive ascending range ending at endDate', () => {
    expect(getDateRange('2026-12-09', 4)).toEqual([
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ]);
    expect(getDateRange('2026-12-09', 84)).toHaveLength(84);
    expect(getDateRange('2026-12-09', 0)).toEqual([]);
  });
});

describe('habit domain logic', () => {
  it('validates habit input boundaries', () => {
    expect(validateHabitInput({ name: '  ', targetPerDay: 1, weekdays: [1] })).toBeTruthy();
    expect(validateHabitInput({ name: 'Read', targetPerDay: 0, weekdays: [1] })).toBeTruthy();
    expect(validateHabitInput({ name: 'Read', targetPerDay: 1, weekdays: [] })).toBeTruthy();
    expect(
      validateHabitInput({ name: 'Read', targetPerDay: 4, weekdays: [...ALL_WEEKDAYS] })
    ).toBeNull();
  });

  it('supports multi-instance (4x/day) slot toggling and preserves historic completion records when target changes', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'water',
      name: 'Drink Water',
      targetPerDay: 3,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-05',
    });

    // Complete 3 of 3 on past date Dec 6
    state = toggleHabitSlot(state, 'water', '2026-12-06', 0);
    state = toggleHabitSlot(state, 'water', '2026-12-06', 1);
    state = toggleHabitSlot(state, 'water', '2026-12-06', 2);
    expect(getDaySummary(state, '2026-12-06')).toMatchObject({
      completed: 3,
      target: 3,
      level: 'full',
    });

    // Decrease target to 2 effective Dec 9 -> past Dec 6 record of 3 completions stays untouched
    const completionsBefore = state.completions;
    state = updateHabit(
      state,
      'water',
      { name: 'Drink Water', targetPerDay: 2, weekdays: [...ALL_WEEKDAYS] },
      '2026-12-09'
    );
    expect(state.completions).toBe(completionsBefore);
    expect(state.completions['water:2026-12-06']).toEqual([true, true, true]);
    expect(getHabitTargetOnDate(state.habits[0], '2026-12-06')).toBe(3);
    expect(getHabitTargetOnDate(state.habits[0], '2026-12-09')).toBe(2);
    expect(getDaySummary(state, '2026-12-06')).toMatchObject({
      completed: 3,
      target: 3,
      level: 'full',
    });
    expect(getHabitSlots(state, state.habits[0], '2026-12-09')).toEqual([false, false]);

    // Increase target to 4 effective Dec 10 -> Dec 6 (3/3) and Dec 9 (target 2) remain unchanged
    state = toggleHabitSlot(state, 'water', '2026-12-09', 0);
    state = toggleHabitSlot(state, 'water', '2026-12-09', 1);
    state = updateHabit(
      state,
      'water',
      { name: 'Drink Water', targetPerDay: 4, weekdays: [...ALL_WEEKDAYS] },
      '2026-12-10'
    );
    expect(getDaySummary(state, '2026-12-06')).toMatchObject({
      completed: 3,
      target: 3,
      level: 'full',
    });
    expect(getDaySummary(state, '2026-12-09')).toMatchObject({
      completed: 2,
      target: 2,
      level: 'full',
    });
    expect(getHabitTargetOnDate(state.habits[0], '2026-12-10')).toBe(4);
    expect(getHabitSlots(state, state.habits[0], '2026-12-10')).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it('filters by weekday schedule and treats days before createdAt as unscheduled', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [1, 3, 5], // Mon, Wed, Fri
      createdAt: '2026-12-07', // Monday
    });

    const habit = state.habits[0];
    // Before createdAt (Fri 2026-12-04) -> unscheduled
    expect(isHabitScheduledOnDate(habit, '2026-12-04', state.overrides)).toBe(false);
    expect(getDaySummary(state, '2026-12-04').level).toBe('unscheduled');

    // Mon 2026-12-07 -> scheduled, Tue 2026-12-08 -> off-schedule, Wed 2026-12-09 -> scheduled
    expect(isHabitScheduledOnDate(habit, '2026-12-07', state.overrides)).toBe(true);
    expect(isHabitScheduledOnDate(habit, '2026-12-08', state.overrides)).toBe(false);
    expect(isHabitScheduledOnDate(habit, '2026-12-09', state.overrides)).toBe(true);
  });

  it('moves occurrences forward/backward and rejects already-scheduled target dates', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-01',
    });

    // Move Wed 2026-12-09 forward to Thu 2026-12-10
    const movedForward = rescheduleOccurrence(state, 'run', '2026-12-09', '2026-12-10');
    expect(movedForward.result.ok).toBe(true);
    state = movedForward.state;

    expect(isHabitScheduledOnDate(state.habits[0], '2026-12-09', state.overrides)).toBe(false);
    expect(getScheduleReason(state.habits[0], '2026-12-09', state.overrides)).toBe('skipped');
    expect(isHabitScheduledOnDate(state.habits[0], '2026-12-10', state.overrides)).toBe(true);
    expect(getScheduleReason(state.habits[0], '2026-12-10', state.overrides)).toBe('moved-in');

    // Cannot move Mon 2026-12-07 onto Fri 2026-12-11 (already scheduled)
    const conflict = rescheduleOccurrence(state, 'run', '2026-12-07', '2026-12-11');
    expect(conflict.result.ok).toBe(false);
    if (!conflict.result.ok) {
      expect(conflict.result.error).toMatch(/already scheduled/i);
    }

    // Move Fri 2026-12-04 backward to Tue 2026-12-01
    const movedBack = rescheduleOccurrence(state, 'run', '2026-12-04', '2026-12-01');
    expect(movedBack.result.ok).toBe(true);
    expect(
      isHabitScheduledOnDate(movedBack.state.habits[0], '2026-12-04', movedBack.state.overrides)
    ).toBe(false);
    expect(
      isHabitScheduledOnDate(movedBack.state.habits[0], '2026-12-01', movedBack.state.overrides)
    ).toBe(true);
  });

  it('adds and removes bonus occurrences without changing recurring weekdays', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-01',
    });

    // Sat 2026-12-12 is off-schedule -> add bonus day
    const added = addBonusOccurrence(state, 'run', '2026-12-12');
    expect(added.result.ok).toBe(true);
    state = added.state;
    expect(isHabitScheduledOnDate(state.habits[0], '2026-12-12', state.overrides)).toBe(true);
    expect(getScheduleReason(state.habits[0], '2026-12-12', state.overrides)).toBe('bonus');
    expect(state.habits[0].weekdays).toEqual([1, 3, 5]);

    // Remove bonus occurrence
    state = removeAddedOccurrence(state, 'run', '2026-12-12');
    expect(isHabitScheduledOnDate(state.habits[0], '2026-12-12', state.overrides)).toBe(false);
  });

  it('deletes habit along with its overrides and completions, and computes filtered heatmap', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'water',
      name: 'Water',
      targetPerDay: 2,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-08',
    });
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [3], // Wed
      createdAt: '2026-12-08',
    });

    state = toggleHabitSlot(state, 'water', '2026-12-09', 0);
    state = toggleHabitSlot(state, 'water', '2026-12-09', 1);

    // All habits on Wed 2026-12-09: water (2/2) + run (0/1) => 2/3 (mid)
    expect(getDaySummary(state, '2026-12-09', 'all')).toMatchObject({
      completed: 2,
      target: 3,
      level: 'mid',
    });
    // Filtered to water => 2/2 (full)
    expect(getDaySummary(state, '2026-12-09', 'water')).toMatchObject({
      completed: 2,
      target: 2,
      level: 'full',
    });
    // Heatmap 3 days ending 2026-12-09 for 'run' => Dec 7 unscheduled, Dec 8 unscheduled, Dec 9 zero
    expect(getHeatmapDays(state, '2026-12-09', 3, 'run').map((d) => d.level)).toEqual([
      'unscheduled',
      'unscheduled',
      'zero',
    ]);

    state = deleteHabit(state, 'water');
    expect(state.habits).toHaveLength(1);
    expect(Object.keys(state.completions)).toEqual([]);
  });

  it('seeds default categories, deduplicates custom categories, and filters summaries by category', () => {
    let state = createEmptyTrackerState();
    expect(state.categories).toEqual([...DEFAULT_CATEGORIES]);

    // Blank category rejected
    const blank = addCategory(state, '   ');
    expect(blank.result.ok).toBe(false);
    if (!blank.result.ok) expect(blank.result.error).toMatch(/required/i);

    // Case-insensitive duplicate reuses canonical name without adding duplicate
    const dup = addCategory(state, '  fitness ');
    expect(dup.result).toEqual({ ok: true, value: 'Fitness' });
    expect(dup.state.categories).toEqual([...DEFAULT_CATEGORIES]);

    // Custom category added
    const custom = addCategory(state, ' Creative ');
    expect(custom.result).toEqual({ ok: true, value: 'Creative' });
    state = custom.state;
    expect(state.categories).toContain('Creative');

    // Assign categories and clear one via updateHabit
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-08',
      category: 'Fitness',
    });
    state = addHabit(state, {
      id: 'stretch',
      name: 'Stretch',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-08',
      category: 'Fitness',
    });
    state = addHabit(state, {
      id: 'water',
      name: 'Water',
      targetPerDay: 2,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-08',
    });

    state = toggleHabitSlot(state, 'run', '2026-12-09', 0);
    state = toggleHabitSlot(state, 'water', '2026-12-09', 0);
    state = toggleHabitSlot(state, 'water', '2026-12-09', 1);

    // Fitness: run (1/1) + stretch (0/1) => 1/2 (mid)
    expect(getDaySummary(state, '2026-12-09', categoryFilterValue('Fitness'))).toMatchObject({
      completed: 1,
      target: 2,
      level: 'mid',
    });
    // Creative: no habits => unscheduled
    expect(getDaySummary(state, '2026-12-09', categoryFilterValue('Creative'))).toMatchObject({
      completed: 0,
      target: 0,
      level: 'unscheduled',
    });
    // Uncategorized: water (2/2) => full
    expect(getDaySummary(state, '2026-12-09', UNCATEGORIZED_FILTER_VALUE)).toMatchObject({
      completed: 2,
      target: 2,
      level: 'full',
    });

    // Clearing category moves habit to Uncategorized without losing completions
    state = updateHabit(state, 'run', {
      name: 'Run',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      category: '',
    });
    expect(state.habits.find((h) => h.id === 'run')?.category).toBeUndefined();
    expect(getDaySummary(state, '2026-12-09', UNCATEGORIZED_FILTER_VALUE)).toMatchObject({
      completed: 3,
      target: 3,
      level: 'full',
    });
  });

  it('reorders habits forward and backward while preserving completions and ignoring invalid IDs', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'a',
      name: 'A',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-09',
    });
    state = addHabit(state, {
      id: 'b',
      name: 'B',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-09',
    });
    state = addHabit(state, {
      id: 'c',
      name: 'C',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-09',
    });
    state = toggleHabitSlot(state, 'c', '2026-12-09', 0);

    // Move C to A's slot -> [C, A, B]
    state = reorderHabit(state, 'c', 'a');
    expect(state.habits.map((h) => h.id)).toEqual(['c', 'a', 'b']);
    expect(state.completions['c:2026-12-09']).toEqual([true]);

    // Move C forward to B's slot -> [A, B, C]
    state = reorderHabit(state, 'c', 'b');
    expect(state.habits.map((h) => h.id)).toEqual(['a', 'b', 'c']);

    // No-op on same or unknown IDs
    expect(reorderHabit(state, 'a', 'a')).toBe(state);
    expect(reorderHabit(state, 'missing', 'a')).toBe(state);
    expect(reorderHabit(state, 'a', 'missing')).toBe(state);
  });

  it('supports pause (open-ended and auto-resume), end, restart, and neutral heatmap days', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-01',
    });
    state = toggleHabitSlot(state, 'run', '2026-12-03', 0);

    // Reject non-future resume date
    const sameDay = pauseHabit(state, 'run', '2026-12-05', '2026-12-05');
    expect(sameDay.result.ok).toBe(false);
    if (!sameDay.result.ok) expect(sameDay.result.error).toMatch(/future/i);
    const pastDay = pauseHabit(state, 'run', '2026-12-05', '2026-12-04');
    expect(pastDay.result.ok).toBe(false);
    if (!pastDay.result.ok) expect(pastDay.result.error).toMatch(/future/i);

    // Pause Dec 5 with auto-resume on Dec 8
    const paused = pauseHabit(state, 'run', '2026-12-05', '2026-12-08');
    expect(paused.result.ok).toBe(true);
    state = paused.state;

    const habit = () => state.habits[0];
    expect(describeHabitStatus(habit(), '2026-12-05')).toMatchObject({
      status: 'paused',
      suffix: ' (Paused)',
    });
    expect(getHabitStatusOnDate(habit(), '2026-12-04')).toBe('active');
    expect(getHabitStatusOnDate(habit(), '2026-12-05')).toBe('paused');
    expect(getInactivePeriodOnDate(habit(), '2026-12-05')?.endDate).toBe('2026-12-08');
    expect(getHabitStatusOnDate(habit(), '2026-12-07')).toBe('paused');
    expect(getHabitStatusOnDate(habit(), '2026-12-08')).toBe('active');

    // Heatmap: Dec 3 full, Dec 4 zero, Dec 5-7 neutral (unscheduled), Dec 8 zero
    expect(getDaySummary(state, '2026-12-03', 'run').level).toBe('full');
    expect(getDaySummary(state, '2026-12-04', 'run').level).toBe('zero');
    expect(getDaySummary(state, '2026-12-05', 'run').level).toBe('unscheduled');
    expect(getDaySummary(state, '2026-12-07', 'run').level).toBe('unscheduled');
    expect(getDaySummary(state, '2026-12-08', 'run').level).toBe('zero');

    // Early resume on Dec 7 makes Dec 7 active while Dec 5-6 remain neutral
    state = restartHabit(state, 'run', '2026-12-07');
    expect(getHabitStatusOnDate(habit(), '2026-12-06')).toBe('paused');
    expect(getHabitStatusOnDate(habit(), '2026-12-07')).toBe('active');

    // End on Dec 8, then restart on Dec 10 -> Dec 8-9 neutral, Dec 10 active, Dec 3 completion intact
    state = endHabit(state, 'run', '2026-12-08');
    expect(getHabitStatusOnDate(habit(), '2026-12-09')).toBe('ended');
    expect(getDaySummary(state, '2026-12-09', 'run').level).toBe('unscheduled');

    state = restartHabit(state, 'run', '2026-12-10');
    expect(getHabitStatusOnDate(habit(), '2026-12-09')).toBe('ended');
    expect(getHabitStatusOnDate(habit(), '2026-12-10')).toBe('active');
    expect(getDaySummary(state, '2026-12-03', 'run').level).toBe('full');

    // Same-day pause + resume removes the zero-length period cleanly
    state = pauseHabit(state, 'run', '2026-12-10').state;
    expect(getHabitStatusOnDate(habit(), '2026-12-10')).toBe('paused');
    state = restartHabit(state, 'run', '2026-12-10');
    expect(getHabitStatusOnDate(habit(), '2026-12-10')).toBe('active');
  });

  it('provides shared helpers for date keys, grouping, slot counting, and skips clamping when target is unchanged', () => {
    expect(isDateKey('2026-12-09')).toBe(true);
    expect(isDateKey('bad')).toBe(false);
    expect(belongsToHabit('h1:2026-12-09', 'h1')).toBe(true);
    expect(belongsToHabit('h1:sub:2026-12-09', 'h1')).toBe(false);
    expect(countCompletedSlots(undefined)).toBe(0);
    expect(countCompletedSlots([true, true, true])).toBe(3);

    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'w',
      name: 'Water',
      targetPerDay: 2,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-09',
    });
    state = addHabit(state, {
      id: 'r',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-09',
      category: 'Fitness',
    });
    state = toggleHabitSlot(state, 'w', '2026-12-09', 0);

    const prevCompletions = state.completions;
    const renamed = updateHabit(state, 'w', {
      name: 'Drink Water',
      targetPerDay: 2,
      weekdays: [...ALL_WEEKDAYS],
    });
    expect(renamed.completions).toBe(prevCompletions);

    const groups = groupByCategory(renamed.habits, renamed.categories);
    expect(groups.map((g) => g.label)).toEqual(['Fitness', 'Uncategorized']);
  });

  it('creates, updates, and clears a single optional note on a habit', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'meds',
      name: 'Vitamins',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-09',
      note: '  Take after breakfast  ',
    });
    expect(state.habits[0].note).toBe('Take after breakfast');

    // Edit note
    state = updateHabit(state, 'meds', {
      name: 'Vitamins',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      note: 'Take with lunch',
    });
    expect(state.habits[0].note).toBe('Take with lunch');

    // Clear note with whitespace
    state = updateHabit(state, 'meds', {
      name: 'Vitamins',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      note: '   ',
    });
    expect(state.habits[0].note).toBeUndefined();
    expect('note' in state.habits[0]).toBe(false);
  });

  it('tracks streaks across off-schedule and paused days, earns 1 Shield per 2 qualifying habit milestones, and caps at MAX_SHIELDS', () => {
    expect(SHIELD_EARN_STREAK_DAYS).toBe(2);
    expect(SHIELD_MILESTONES_PER_SHIELD).toBe(2);
    expect(MAX_SHIELDS).toBe(8);

    // Verify 1, 2, 3, 4, and 9 qualifying habit milestones -> 0, 1, 1, 2, 4 Shields
    const shieldsForQualifyingHabits = (habitCount: number) => {
      let s = createEmptyTrackerState();
      for (let i = 0; i < habitCount; i += 1) {
        const id = `h${i}`;
        s = addHabit(s, {
          id,
          name: `Habit ${i}`,
          targetPerDay: 1,
          weekdays: [...ALL_WEEKDAYS],
          createdAt: '2026-12-08',
        });
        s = toggleHabitSlot(s, id, '2026-12-08', 0);
        s = toggleHabitSlot(s, id, '2026-12-09', 0);
      }
      return evaluateStreaksAndShields(s, '2026-12-09').shields.count;
    };

    expect(shieldsForQualifyingHabits(1)).toBe(0);
    expect(shieldsForQualifyingHabits(2)).toBe(1);
    expect(shieldsForQualifyingHabits(3)).toBe(1);
    expect(shieldsForQualifyingHabits(4)).toBe(2);
    expect(shieldsForQualifyingHabits(9)).toBe(4);

    // Off-schedule & paused days do not break streaks or consume Shields
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-07',
    });
    state = toggleHabitSlot(state, 'run', '2026-12-07', 0);
    state = toggleHabitSlot(state, 'run', '2026-12-09', 0);

    let snap = evaluateStreaksAndShields(state, '2026-12-09');
    expect(snap.streaks.run).toBe(2);

    state = pauseHabit(state, 'run', '2026-12-11', '2026-12-14').state;
    snap = evaluateStreaksAndShields(state, '2026-12-13');
    expect(snap.streaks.run).toBe(2);

    // Respect MAX_SHIELDS = 8 cap: 40 consecutive days = 20 milestones -> 10 potential shields, capped at 8
    let capped = createEmptyTrackerState();
    capped = addHabit(capped, {
      id: 'water',
      name: 'Water',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-10-20',
    });
    for (let i = 0; i < 40; i += 1) {
      capped = toggleHabitSlot(capped, 'water', addDays('2026-10-20', i), 0);
    }
    const cappedSnap = evaluateStreaksAndShields(capped, addDays('2026-10-20', 39));
    expect(cappedSnap.streaks.water).toBe(40);
    expect(cappedSnap.shields.count).toBe(MAX_SHIELDS);
  });

  it('auto-deducts Shields on missed past days for active streaks only, preserves completions, prioritizes longest streak first, and resets streak when 0 Shields remain', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'a',
      name: 'Habit A',
      targetPerDay: 2,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-01',
    });
    state = addHabit(state, {
      id: 'b',
      name: 'Habit B',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-01',
    });
    state = addHabit(state, {
      id: 'c',
      name: 'Habit C',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-01',
    });

    // Habit B completes Dec 1..4 (2 milestones -> earns 1 Shield, streak 4)
    state = toggleHabitSlot(state, 'b', '2026-12-01', 0);
    state = toggleHabitSlot(state, 'b', '2026-12-02', 0);
    state = toggleHabitSlot(state, 'b', '2026-12-03', 0);
    state = toggleHabitSlot(state, 'b', '2026-12-04', 0);

    // Habit A completes Dec 4 only (streak 1; misses Dec 1..3 at 0-day streak -> does NOT consume Shield)
    state = toggleHabitSlot(state, 'a', '2026-12-04', 0);
    state = toggleHabitSlot(state, 'a', '2026-12-04', 1);

    // Habit C never completes (streak 0)
    // On Dec 5 (partial on A: 1/2, missed on B & C), today is Dec 6 so Dec 5 has ended:
    state = toggleHabitSlot(state, 'a', '2026-12-05', 0);
    const completionsBefore = { ...state.completions };

    const reconciled = reconcileShields(state, '2026-12-06');
    // Only 1 Shield was available; B (streak 4) beats A (streak 1) despite A being earlier in card order
    expect(reconciled.shields?.count).toBe(0);
    expect(reconciled.shields?.protectedDays['b:2026-12-05']).toBe(true);
    expect(reconciled.shields?.protectedDays['a:2026-12-05']).toBeUndefined();
    expect(reconciled.shields?.protectedDays['c:2026-12-05']).toBeUndefined();
    // Completions are untouched
    expect(reconciled.completions).toEqual(completionsBefore);

    const snap = evaluateStreaksAndShields(reconciled, '2026-12-06');
    expect(snap.streaks.b).toBe(4); // frozen & retained
    expect(snap.streaks.a).toBe(0); // unprotected -> lost badge
    expect(snap.streaks.c).toBe(0);

    // Reconciling again with no changes preserves reference equality
    expect(reconcileShields(reconciled, '2026-12-06')).toBe(reconciled);
  });

  it('skips and restores everyday habits with optional Shield protection while rejecting set-day habits', () => {
    let state = createEmptyTrackerState();
    state = addHabit(state, {
      id: 'water',
      name: 'Water',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-05',
    });
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-05',
    });
    expect(isEverydayHabit(state.habits[0])).toBe(true);
    expect(isEverydayHabit(state.habits[1])).toBe(false);

    // Reject skipping a set-day habit
    const badSkip = skipOccurrence(state, 'run', '2026-12-09', false);
    expect(badSkip.result.ok).toBe(false);

    // Earn 1 Shield via 4 consecutive days on Water (Dec 5..8 -> 2 milestones = 1 Shield, streak 4)
    for (const d of ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']) {
      state = toggleHabitSlot(state, 'water', d, 0);
    }
    expect(evaluateStreaksAndShields(state, '2026-12-09')).toMatchObject({
      shields: { count: 1 },
      streaks: { water: 4 },
    });

    // Skip Dec 9 WITH Shield -> 0 Shields left, streak preserved at 4, Dec 9 protected & unscheduled
    const skippedWithShield = skipOccurrence(state, 'water', '2026-12-09', true);
    expect(skippedWithShield.result.ok).toBe(true);
    expect(
      isHabitScheduledOnDate(state.habits[0], '2026-12-09', skippedWithShield.state.overrides)
    ).toBe(false);
    expect(evaluateStreaksAndShields(skippedWithShield.state, '2026-12-09')).toEqual({
      shields: { count: 0, protectedDays: { 'water:2026-12-09': true } },
      streaks: { water: 4, run: 0 },
    });

    // Restore Dec 9 -> Shield refunded (1), streak still 4, scheduled again
    const restored = unskipOccurrence(skippedWithShield.state, 'water', '2026-12-09');
    expect(isHabitScheduledOnDate(restored.habits[0], '2026-12-09', restored.overrides)).toBe(true);
    expect(evaluateStreaksAndShields(restored, '2026-12-09')).toEqual({
      shields: { count: 1, protectedDays: {} },
      streaks: { water: 4, run: 0 },
    });

    // Skip Dec 9 WITHOUT Shield -> Shield untouched (1), streak resets to 0
    const skippedNoShield = skipOccurrence(restored, 'water', '2026-12-09', false);
    expect(skippedNoShield.result.ok).toBe(true);
    expect(evaluateStreaksAndShields(skippedNoShield.state, '2026-12-09')).toEqual({
      shields: { count: 1, protectedDays: {} },
      streaks: { water: 0, run: 0 },
    });
  });

  it('supports ad hoc single-day extra slots, trims on removal, preserves historic surplus, and syncs move/bonus/delete/streaks', () => {
    let state = addHabit(createEmptyTrackerState(), {
      id: 'drink',
      name: 'Drink Water',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-01',
    });
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-01',
    });

    // Rejects system habits and unscheduled dates
    const withMood = addHabit(state, {
      id: '__mood_habit__',
      name: 'Log Mood',
      targetPerDay: 1,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-01',
    });
    expect(addExtraSlot(withMood, '__mood_habit__', '2026-12-09').result.ok).toBe(false);
    expect(addExtraSlot(state, 'run', '2026-12-08').result.ok).toBe(false);

    // Add 2 extra slots on Dec 9 only (base 1 -> effective 3)
    state = addExtraSlot(state, 'drink', '2026-12-09').state;
    state = addExtraSlot(state, 'drink', '2026-12-09').state;
    expect(getHabitBaseTargetOnDate(state.habits[0], '2026-12-09')).toBe(1);
    expect(getHabitExtraTargetOnDate(state.habits[0], '2026-12-09', state.extraTargets)).toBe(2);
    expect(getHabitTargetOnDate(state.habits[0], '2026-12-09', state.extraTargets)).toBe(3);
    expect(getHabitTargetOnDate(state.habits[0], '2026-12-08', state.extraTargets)).toBe(1);
    expect(getHabitSlots(state, state.habits[0], '2026-12-09')).toEqual([false, false, false]);

    // Check 1 slot -> 1/3 partial in summary/heatmap and breaks streak on past day when 0 shields
    state = {
      ...state,
      completions: { 'drink:2026-12-09': [true, false, false] },
    };
    expect(getDaySummary(state, '2026-12-09', 'drink')).toMatchObject({
      completed: 1,
      target: 3,
      level: 'low',
    });
    expect(evaluateStreaksAndShields(state, '2026-12-10').streaks.drink).toBe(0);

    // Check all 3 -> full completion
    state = { ...state, completions: { 'drink:2026-12-09': [true, true, true] } };
    expect(getDaySummary(state, '2026-12-09', 'drink')).toMatchObject({
      completed: 3,
      target: 3,
      level: 'full',
    });

    // Remove 1 extra slot -> trims completion array from 3 to 2
    state = removeExtraSlot(state, 'drink', '2026-12-09', 1).state;
    expect(getHabitExtraTargetOnDate(state.habits[0], '2026-12-09', state.extraTargets)).toBe(1);
    expect(state.completions['drink:2026-12-09']).toEqual([true, true]);

    // Preserve historic surplus above prevEffectiveTarget (4 completions > target 2)
    state = { ...state, completions: { 'drink:2026-12-09': [true, true, true, true] } };
    state = removeExtraSlot(state, 'drink', '2026-12-09', 1).state;
    expect(state.extraTargets).toBeUndefined();
    expect(state.completions['drink:2026-12-09']).toEqual([true, true, true, true]);

    // Move occurrence carries extraTargets in lockstep
    state = addExtraSlot(state, 'run', '2026-12-09').state;
    const moved = rescheduleOccurrence(state, 'run', '2026-12-09', '2026-12-10');
    expect(moved.result.ok).toBe(true);
    expect(moved.state.extraTargets?.['run:2026-12-09']).toBeUndefined();
    expect(moved.state.extraTargets?.['run:2026-12-10']).toBe(1);

    // Delete habit cleans up its extraTargets
    const deleted = deleteHabit(moved.state, 'run');
    expect(deleted.extraTargets).toBeUndefined();
  });

  it('rejects Log Migraine and invalid removal counts, preserves extras on skip, and cleans up on bonus removal', () => {
    let state = addHabit(createEmptyTrackerState(), {
      id: 'drink',
      name: 'Drink Water',
      targetPerDay: 1,
      weekdays: [...ALL_WEEKDAYS],
      createdAt: '2026-12-01',
    });
    state = addHabit(state, {
      id: 'run',
      name: 'Run',
      targetPerDay: 1,
      weekdays: [1, 3, 5],
      createdAt: '2026-12-01',
    });
    state = {
      ...state,
      habits: [
        ...state.habits,
        {
          id: '__migraine_habit__',
          name: 'Log Migraine',
          targetPerDay: 1,
          weekdays: [...ALL_WEEKDAYS],
          createdAt: '2026-12-01',
          systemKind: 'migraine',
        },
      ],
    };

    expect(addExtraSlot(state, '__migraine_habit__', '2026-12-09').result.ok).toBe(false);
    expect(removeExtraSlot(state, '__migraine_habit__', '2026-12-09', 1).result.ok).toBe(false);

    // Invalid removal counts are rejected
    state = addExtraSlot(state, 'drink', '2026-12-09').state;
    state = addExtraSlot(state, 'drink', '2026-12-09').state;
    expect(removeExtraSlot(state, 'drink', '2026-12-09', 0).result.ok).toBe(false);
    expect(removeExtraSlot(state, 'drink', '2026-12-09', -1).result.ok).toBe(false);
    expect(removeExtraSlot(state, 'drink', '2026-12-09', 1.5).result.ok).toBe(false);

    // Skip/unskip everyday habit preserves extraTargets
    const skipped = skipOccurrence(state, 'drink', '2026-12-09', false);
    expect(skipped.result.ok).toBe(true);
    expect(skipped.state.extraTargets?.['drink:2026-12-09']).toBe(2);
    const unskipped = unskipOccurrence(skipped.state, 'drink', '2026-12-09');
    expect(unskipped.extraTargets?.['drink:2026-12-09']).toBe(2);

    // Removing all extra slots at once clears the key and omits extraTargets
    const cleared = removeExtraSlot(unskipped, 'drink', '2026-12-09', 2);
    expect(cleared.result.ok).toBe(true);
    expect(cleared.state.extraTargets).toBeUndefined();
    expect('extraTargets' in cleared.state).toBe(false);

    // Removing a bonus occurrence deletes its extraTargets
    const bonused = addBonusOccurrence(cleared.state, 'run', '2026-12-08');
    expect(bonused.result.ok).toBe(true);
    const bonusWithExtra = addExtraSlot(bonused.state, 'run', '2026-12-08');
    expect(bonusWithExtra.result.ok).toBe(true);
    expect(bonusWithExtra.state.extraTargets?.['run:2026-12-08']).toBe(1);
    const removedBonus = removeAddedOccurrence(bonusWithExtra.state, 'run', '2026-12-08');
    expect(removedBonus.extraTargets).toBeUndefined();
    expect('extraTargets' in removedBonus).toBe(false);
  });
});
