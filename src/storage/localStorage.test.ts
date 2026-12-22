import { act, renderHook } from '@testing-library/react';
import {
  DEFAULT_CATEGORIES,
  MOOD_HABIT_ID,
  addHabit,
  createEmptyMoodState,
  createEmptyTrackerState,
  ensureMigraineHabit,
  ensureMoodHabit,
  logMoodEntry,
  toggleHabitSlot,
} from '../domain/habits';
import { useHabitTracker } from '../hooks/useHabitTracker';
import { memoryStorage, seedWaterAndRun } from '../test/helpers';
import { STORAGE_KEY, loadTrackerState, parseTrackerState, saveTrackerState } from './localStorage';

describe('localStorage helpers', () => {
  it('round-trips tracker state under a versioned key', () => {
    const storage = memoryStorage();
    let state = addHabit(createEmptyTrackerState(), {
      id: 'water',
      name: 'Water',
      targetPerDay: 4,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      createdAt: '2026-12-09',
    });
    state = toggleHabitSlot(state, 'water', '2026-12-09', 1);

    expect(saveTrackerState(state, storage)).toBe(true);
    expect(storage.data.has(STORAGE_KEY)).toBe(true);
    expect(loadTrackerState(storage)).toEqual(state);
  });

  it('falls back to empty state on missing, malformed, or wrong-version data', () => {
    expect(loadTrackerState(memoryStorage())).toEqual(createEmptyTrackerState());
    expect(loadTrackerState(memoryStorage({ [STORAGE_KEY]: '{not json' }))).toEqual(
      createEmptyTrackerState()
    );
    expect(
      loadTrackerState(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 2, habits: [] }) }))
    ).toEqual(createEmptyTrackerState());
    expect(loadTrackerState(null)).toEqual(createEmptyTrackerState());
  });

  it('degrades safely when storage throws', () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(loadTrackerState(throwing)).toEqual(createEmptyTrackerState());
    expect(saveTrackerState(createEmptyTrackerState(), throwing)).toBe(false);
  });

  it('drops invalid habits and orphaned entries', () => {
    const parsed = parseTrackerState({
      version: 1,
      habits: [
        { id: 'ok', name: 'Read', targetPerDay: 2, weekdays: [1, 1, 9], createdAt: '2026-12-01' },
        { id: 'bad', name: '', targetPerDay: 0, weekdays: [], createdAt: 'x' },
      ],
      overrides: {
        'ok:2026-12-02': { kind: 'add', isBonus: true },
        'bad:2026-12-02': { kind: 'skip' },
      },
      completions: { 'ok:2026-12-01': [true, 0], 'ghost:2026-12-01': [true] },
    });
    expect(parsed?.habits.map((h) => h.id)).toEqual(['ok']);
    expect(parsed?.habits[0].weekdays).toEqual([1]);
    expect(Object.keys(parsed!.overrides)).toEqual(['ok:2026-12-02']);
    expect(parsed?.completions).toEqual({ 'ok:2026-12-01': [true, false] });
  });

  it('hydrates legacy v1 payloads without categories cleanly', () => {
    const legacy = {
      version: 1,
      habits: [
        {
          id: 'water',
          name: 'Water',
          targetPerDay: 4,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: '2026-12-01',
        },
      ],
      overrides: {},
      completions: { 'water:2026-12-09': [true, false, false, false] },
    };
    const loaded = loadTrackerState(memoryStorage({ [STORAGE_KEY]: JSON.stringify(legacy) }));
    expect(loaded.categories).toEqual([...DEFAULT_CATEGORIES]);
    expect(loaded.habits).toHaveLength(1);
    expect(loaded.habits[0].category).toBeUndefined();
    expect(loaded.completions['water:2026-12-09']).toEqual([true, false, false, false]);
  });

  it('persists custom categories and habit category assignments across reload', () => {
    const storage = memoryStorage();
    const first = renderHook(() => useHabitTracker(storage));
    act(() => {
      first.result.current.addCategory('Creative');
      first.result.current.addHabit(
        { name: 'Sketch', targetPerDay: 1, weekdays: [1, 3, 5], category: 'Creative' },
        '2026-12-09'
      );
    });
    first.unmount();

    const second = renderHook(() => useHabitTracker(storage));
    expect(second.result.current.state.categories).toContain('Creative');
    expect(second.result.current.state.habits[0].category).toBe('Creative');
  });

  it('persists reordered habit positions across reload', () => {
    const storage = memoryStorage();
    const first = renderHook(() => useHabitTracker(storage));
    act(() => {
      first.result.current.addHabit(
        { name: 'First', targetPerDay: 1, weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2026-12-09'
      );
      first.result.current.addHabit(
        { name: 'Second', targetPerDay: 1, weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2026-12-09'
      );
      first.result.current.addHabit(
        { name: 'Third', targetPerDay: 1, weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2026-12-09'
      );
    });
    const [h1, , h3] = first.result.current.state.habits;
    act(() => first.result.current.reorderHabit(h3.id, h1.id));
    first.unmount();

    const second = renderHook(() => useHabitTracker(storage));
    expect(second.result.current.state.habits.map((h) => h.name)).toEqual([
      'Third',
      'First',
      'Second',
    ]);
  });

  it('persists paused and ended inactive periods across reload', () => {
    const storage = memoryStorage();
    const first = renderHook(() => useHabitTracker(storage));
    act(() => {
      first.result.current.addHabit(
        { name: 'Run', targetPerDay: 1, weekdays: [1, 3, 5] },
        '2026-12-01'
      );
      first.result.current.addHabit(
        { name: 'Read', targetPerDay: 1, weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2026-12-01'
      );
    });
    const [run, read] = first.result.current.state.habits;
    act(() => {
      first.result.current.pauseHabit(run.id, '2026-12-09', '2026-12-20');
      first.result.current.endHabit(read.id, '2026-12-09');
    });
    first.unmount();

    const second = renderHook(() => useHabitTracker(storage));
    expect(second.result.current.state.habits[0].inactivePeriods).toEqual([
      { kind: 'paused', startDate: '2026-12-09', endDate: '2026-12-20' },
    ]);
    expect(second.result.current.state.habits[1].inactivePeriods).toEqual([
      { kind: 'ended', startDate: '2026-12-09' },
    ]);
  });

  it('persists, updates, and clears habit notes across reload and ignores blank notes', () => {
    const storage = memoryStorage();
    const first = renderHook(() => useHabitTracker(storage));
    act(() => {
      first.result.current.addHabit(
        {
          name: 'Vitamins',
          targetPerDay: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          note: 'Take after breakfast',
        },
        '2026-12-09'
      );
    });
    const id = first.result.current.state.habits[0].id;
    first.unmount();

    const second = renderHook(() => useHabitTracker(storage));
    expect(second.result.current.state.habits[0].note).toBe('Take after breakfast');
    act(() => {
      second.result.current.updateHabit(id, {
        name: 'Vitamins',
        targetPerDay: 1,
        weekdays: [0, 1, 2, 3, 4, 5, 6],
        note: '',
      });
    });
    second.unmount();

    const third = renderHook(() => useHabitTracker(storage));
    expect(third.result.current.state.habits[0].note).toBeUndefined();
  });

  it('persists targetHistory and historic completions across reload', () => {
    const storage = memoryStorage();
    const first = renderHook(() => useHabitTracker(storage));
    act(() => {
      first.result.current.addHabit(
        { name: 'Water', targetPerDay: 3, weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2026-12-05'
      );
    });
    const id = first.result.current.state.habits[0].id;
    act(() => {
      first.result.current.toggleHabitSlot(id, '2026-12-06', 0);
      first.result.current.toggleHabitSlot(id, '2026-12-06', 1);
      first.result.current.toggleHabitSlot(id, '2026-12-06', 2);
      first.result.current.updateHabit(
        id,
        { name: 'Water', targetPerDay: 1, weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2026-12-09'
      );
    });
    first.unmount();

    const second = renderHook(() => useHabitTracker(storage));
    expect(second.result.current.state.habits[0].targetPerDay).toBe(1);
    expect(second.result.current.state.habits[0].targetHistory).toEqual([
      { effectiveFrom: '2026-12-05', targetPerDay: 3 },
      { effectiveFrom: '2026-12-09', targetPerDay: 1 },
    ]);
    expect(second.result.current.state.completions[`${id}:2026-12-06`]).toEqual([true, true, true]);
  });

  it('sanitizes persisted shields (clamps count, drops orphaned protected days) and reconciles on reload', () => {
    const parsed = parseTrackerState({
      version: 1,
      habits: [
        {
          id: 'w',
          name: 'Water',
          targetPerDay: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: '2026-12-01',
        },
      ],
      overrides: {},
      completions: {},
      shields: {
        count: 99,
        protectedDays: {
          'w:2026-12-03': true,
          'ghost:2026-12-03': true,
          'w:bad-date': true,
          'w:2026-12-04': false,
        },
      },
    });
    expect(parsed?.shields).toEqual({
      count: 8,
      protectedDays: { 'w:2026-12-03': true },
    });

    // Hook earns a shield after 2 qualifying milestones (4 consecutive full days on 1 habit) and persists it
    const storage = memoryStorage();
    const first = renderHook(() => useHabitTracker(storage, '2026-12-09'));
    act(() => {
      first.result.current.addHabit(
        { name: 'Water', targetPerDay: 1, weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2026-12-06'
      );
    });
    const id = first.result.current.state.habits[0].id;
    act(() => {
      first.result.current.toggleHabitSlot(id, '2026-12-06', 0);
      first.result.current.toggleHabitSlot(id, '2026-12-07', 0);
      first.result.current.toggleHabitSlot(id, '2026-12-08', 0);
      first.result.current.toggleHabitSlot(id, '2026-12-09', 0);
    });
    expect(first.result.current.state.shields?.count).toBe(1);
    first.unmount();

    // Reloading on Dec 11 (after missing Dec 10) auto-deducts 1 Shield and persists protected day
    const second = renderHook(() => useHabitTracker(storage, '2026-12-11'));
    expect(second.result.current.state.shields).toEqual({
      count: 0,
      protectedDays: { [`${id}:2026-12-10`]: true },
    });
    expect(loadTrackerState(storage).shields).toEqual({
      count: 0,
      protectedDays: { [`${id}:2026-12-10`]: true },
    });
  });

  it('persists and sanitizes user skip overrides (with and without Shield) across reload', () => {
    const parsed = parseTrackerState({
      version: 1,
      habits: [
        {
          id: 'w',
          name: 'Water',
          targetPerDay: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: '2026-12-01',
        },
      ],
      overrides: {
        'w:2026-12-09': { kind: 'skip', isUserSkip: true, useShield: true },
        'w:2026-12-10': { kind: 'skip', isUserSkip: true },
      },
      completions: {},
    });
    expect(parsed?.overrides['w:2026-12-09']).toEqual({
      kind: 'skip',
      isUserSkip: true,
      useShield: true,
    });
    expect(parsed?.overrides['w:2026-12-10']).toEqual({
      kind: 'skip',
      isUserSkip: true,
    });
  });

  it('preserves valid systemKind mood and migraine on round-trip and strips unknown systemKind values', () => {
    const storage = memoryStorage();
    const seeded = ensureMigraineHabit(
      ensureMoodHabit(createEmptyTrackerState(), '2026-12-09'),
      '2026-12-09'
    );
    expect(saveTrackerState(seeded, storage)).toBe(true);
    const loaded = loadTrackerState(storage);
    expect(loaded.habits.map((h) => h.systemKind)).toEqual(['mood', 'migraine']);

    const parsed = parseTrackerState({
      version: 1,
      habits: [
        {
          id: 'custom',
          name: 'Custom',
          targetPerDay: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: '2026-12-09',
          systemKind: 'unknown-kind',
        },
      ],
      overrides: {},
      completions: {},
    });
    expect(parsed?.habits[0].systemKind).toBeUndefined();
  });
});

describe('useHabitTracker', () => {
  it('persists changes and restores them on a fresh mount (reload)', () => {
    const storage = memoryStorage();
    const first = renderHook(() => useHabitTracker(storage));

    act(() => {
      first.result.current.addHabit(
        { name: 'Water', targetPerDay: 4, weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2026-12-09'
      );
    });
    const id = first.result.current.state.habits[0].id;
    act(() => first.result.current.toggleHabitSlot(id, '2026-12-09', 0));
    act(() => first.result.current.toggleHabitSlot(id, '2026-12-09', 1));
    first.unmount();

    const second = renderHook(() => useHabitTracker(storage));
    expect(second.result.current.state.habits).toHaveLength(1);
    expect(second.result.current.state.completions[`${id}:2026-12-09`]).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });

  it('returns Result errors from reschedule/bonus actions without changing state', () => {
    const storage = memoryStorage();
    const { result } = renderHook(() => useHabitTracker(storage));
    act(() => {
      result.current.addHabit({ name: 'Run', targetPerDay: 1, weekdays: [1, 3, 5] }, '2026-12-01');
    });
    const id = result.current.state.habits[0].id;
    act(() => {
      const bonus = result.current.addBonusOccurrence(id, '2026-12-09'); // Wed, already scheduled
      expect(bonus.ok).toBe(false);
      if (!bonus.ok) expect(bonus.error).toMatch(/already scheduled/i);
    });
    act(() => {
      const moved = result.current.rescheduleOccurrence(id, '2026-12-09', '2026-12-10');
      expect(moved.ok).toBe(true);
    });
    expect(result.current.state.overrides[`${id}:2026-12-10`]?.kind).toBe('add');
  });

  it('keeps action identities stable and applies sequential same-tick updates without stale overwrites', () => {
    const storage = memoryStorage();
    const { result } = renderHook(() => useHabitTracker(storage));
    const initialAddHabit = result.current.addHabit;
    const initialAddCategory = result.current.addCategory;

    act(() => {
      result.current.addHabit(
        { name: 'Water', targetPerDay: 2, weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2026-12-09'
      );
      const cat = result.current.addCategory('Creative');
      expect(cat).toEqual({ ok: true, value: 'Creative' });
    });

    expect(result.current.state.habits).toHaveLength(1);
    expect(result.current.state.categories).toContain('Creative');
    expect(result.current.addHabit).toBe(initialAddHabit);
    expect(result.current.addCategory).toBe(initialAddCategory);
  });

  it('auto-seeds Log Mood, syncs completions reactively with moodState, and persists across reload', () => {
    const storage = memoryStorage();
    const initialMoods = createEmptyMoodState();
    const { result, rerender, unmount } = renderHook(
      ({ moods }) => useHabitTracker(storage, '2026-12-09', moods),
      { initialProps: { moods: initialMoods } }
    );

    expect(result.current.state.habits.map((h) => h.id)).toEqual([MOOD_HABIT_ID]);
    expect(result.current.state.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toBeUndefined();

    const oneMood = logMoodEntry(
      initialMoods,
      7,
      undefined,
      new Date(2026, 11, 9, 10, 0, 0),
      'm1'
    ).state;
    rerender({ moods: oneMood });
    expect(result.current.state.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toEqual([true]);

    act(() => {
      result.current.updateHabit(
        MOOD_HABIT_ID,
        { name: 'Log Mood', targetPerDay: 2, weekdays: [0, 1, 2, 3, 4, 5, 6] },
        '2026-12-09'
      );
    });
    expect(result.current.state.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toEqual([true, false]);

    rerender({ moods: initialMoods });
    expect(result.current.state.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toBeUndefined();
    unmount();

    const reloaded = renderHook(() => useHabitTracker(storage, '2026-12-09', oneMood));
    expect(reloaded.result.current.state.habits[0].targetPerDay).toBe(2);
    expect(reloaded.result.current.state.completions[`${MOOD_HABIT_ID}:2026-12-09`]).toEqual([
      true,
      false,
    ]);
  });

  it('sanitizes extraTargets and defaults missing extraTargets on legacy v1 payloads', () => {
    const legacy = seedWaterAndRun();
    const parsedLegacy = parseTrackerState(legacy);
    expect(parsedLegacy?.extraTargets).toBeUndefined();

    const parsedDirty = parseTrackerState({
      ...legacy,
      habits: [
        ...legacy.habits,
        {
          id: MOOD_HABIT_ID,
          name: 'Log Mood',
          targetPerDay: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: '2026-12-01',
          systemKind: 'mood',
        },
      ],
      extraTargets: {
        'water:2026-12-09': 2,
        'water:2026-12-08': 0,
        'water:2026-12-07': -3,
        'water:2026-12-06': 1.5,
        'water:bad-date': 2,
        'unknown:2026-12-09': 2,
        [`${MOOD_HABIT_ID}:2026-12-09`]: 1,
      },
    });
    expect(parsedDirty?.extraTargets).toEqual({ 'water:2026-12-09': 2 });
  });
});
