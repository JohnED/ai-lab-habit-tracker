import { act, renderHook } from '@testing-library/react';
import { MOOD_HABIT_ID, createEmptyMoodState, logMoodEntry } from '../domain/habits';
import { memoryStorage } from '../test/helpers';
import { useHabitTracker } from './useHabitTracker';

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

  it('returns Result errors from reschedule/bonus/extra-slot actions without changing state', () => {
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
    expect(result.current.state.overrides[`${id}:2026-12-10`]?.kind).toBe('moved-in');

    act(() => {
      expect(result.current.addExtraSlot(id, '2026-12-10').ok).toBe(true);
    });
    expect(result.current.state.extraTargets?.[`${id}:2026-12-10`]).toBe(1);
    act(() => {
      expect(result.current.removeExtraSlot(id, '2026-12-10', 1).ok).toBe(true);
    });
    expect(result.current.state.extraTargets).toBeUndefined();
  });

  it('keeps action identities stable and applies sequential same-tick updates without stale overwrites', () => {
    const storage = memoryStorage();
    const { result } = renderHook(() => useHabitTracker(storage));
    const initialAddHabit = result.current.addHabit;
    const initialAddCategory = result.current.addCategory;
    const initialAddExtraSlot = result.current.addExtraSlot;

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
    expect(result.current.addExtraSlot).toBe(initialAddExtraSlot);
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
});
