import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MIGRAINE_HABIT_ID, createEmptyMoodState } from '../domain/habits';
import { memoryStorage } from '../test/helpers';
import { useHabitTracker } from './useHabitTracker';
import { useMigraineTracker } from './useMigraineTracker';

const TODAY = '2026-12-11';

describe('useMigraineTracker', () => {
  it('exposes referentially stable migraine and Sumatriptan actions, persists both collections, and resolves ongoing episodes with endNote', () => {
    const storage = memoryStorage();
    const first = renderHook(() => useMigraineTracker(storage, TODAY));
    const initialActions = {
      logMigraine: first.result.current.logMigraine,
      updateMigraine: first.result.current.updateMigraine,
      resolveOngoingMigraine: first.result.current.resolveOngoingMigraine,
      deleteMigraineEntry: first.result.current.deleteMigraineEntry,
      logSumatriptan: first.result.current.logSumatriptan,
      updateSumatriptan: first.result.current.updateSumatriptan,
      deleteSumatriptanEntry: first.result.current.deleteSumatriptanEntry,
    };

    let entryId = '';
    act(() => {
      const res = first.result.current.logMigraine({
        date: '2026-12-10',
        status: 'yes',
        painScore: 8,
        startTime: '19:00',
        note: 'Started after work',
      });
      expect(res.ok).toBe(true);
      if (res.ok) entryId = res.value.id;
    });

    let doseId = '';
    act(() => {
      const res = first.result.current.logSumatriptan({
        dayChoice: 'yesterday',
        time: '19:30',
        doseMg: 100,
      });
      expect(res.ok).toBe(true);
      if (res.ok) doseId = res.value.id;
    });

    expect(first.result.current.logMigraine).toBe(initialActions.logMigraine);
    expect(first.result.current.updateMigraine).toBe(initialActions.updateMigraine);
    expect(first.result.current.resolveOngoingMigraine).toBe(initialActions.resolveOngoingMigraine);
    expect(first.result.current.deleteMigraineEntry).toBe(initialActions.deleteMigraineEntry);
    expect(first.result.current.logSumatriptan).toBe(initialActions.logSumatriptan);
    expect(first.result.current.updateSumatriptan).toBe(initialActions.updateSumatriptan);
    expect(first.result.current.deleteSumatriptanEntry).toBe(initialActions.deleteSumatriptanEntry);

    act(() => {
      const res = first.result.current.resolveOngoingMigraine(
        entryId,
        TODAY,
        '09:30',
        'Cleared in the morning'
      );
      expect(res.ok).toBe(true);
    });

    act(() => {
      const res = first.result.current.updateSumatriptan(doseId, { time: '19:45', doseMg: 50 });
      expect(res.ok).toBe(true);
    });

    first.unmount();

    const reloaded = renderHook(() => useMigraineTracker(storage, TODAY));
    expect(reloaded.result.current.state.entries).toHaveLength(1);
    expect(reloaded.result.current.state.entries[0]).toMatchObject({
      id: entryId,
      endDate: TODAY,
      endTime: '09:30',
      note: 'Started after work',
      endNote: 'Cleared in the morning',
    });
    expect(reloaded.result.current.state.medications).toHaveLength(1);
    expect(reloaded.result.current.state.medications[0]).toMatchObject({
      id: doseId,
      date: '2026-12-10',
      time: '19:45',
      doseMg: 50,
    });
  });

  it('synchronizes Log Migraine habit slots strictly from migraine entries (not Sumatriptan logs)', () => {
    const storage = memoryStorage();
    const moodState = createEmptyMoodState();

    const { result } = renderHook(() => {
      const migraine = useMigraineTracker(storage, TODAY);
      const tracker = useHabitTracker(storage, TODAY, moodState, migraine.state);
      return { migraine, tracker };
    });

    expect(result.current.tracker.state.habits.some((h) => h.id === MIGRAINE_HABIT_ID)).toBe(true);
    expect(
      result.current.tracker.state.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]
    ).toBeUndefined();

    // Logging Sumatriptan alone does not auto-complete Log Migraine
    act(() => {
      result.current.migraine.logSumatriptan({ dayChoice: 'today', time: '12:00', doseMg: 50 });
    });
    expect(
      result.current.tracker.state.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]
    ).toBeUndefined();

    let loggedId = '';
    act(() => {
      const res = result.current.migraine.logMigraine({ date: TODAY, status: 'no' });
      if (res.ok) loggedId = res.value.id;
    });

    expect(result.current.tracker.state.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]).toEqual([
      true,
    ]);

    act(() => {
      result.current.migraine.deleteMigraineEntry(loggedId);
    });

    expect(
      result.current.tracker.state.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]
    ).toBeUndefined();
  });
});
