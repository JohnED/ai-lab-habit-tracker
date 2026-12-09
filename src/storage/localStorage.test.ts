import { act, renderHook } from '@testing-library/react';
import {
  DEFAULT_CATEGORIES,
  addHabit,
  createEmptyTrackerState,
  toggleHabitSlot,
} from '../domain/habits';
import { useHabitTracker } from '../hooks/useHabitTracker';
import { memoryStorage } from '../test/helpers';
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
});
