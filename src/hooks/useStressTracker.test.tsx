import { act, renderHook } from '@testing-library/react';
import {
  STRESS_EDIT_WINDOW_MS,
  createEmptyStressState,
  isStressScoreEditable,
  logStressEntry,
} from '../domain/habits';
import { memoryStorage } from '../test/helpers';
import { useStressTracker } from './useStressTracker';

describe('useStressTracker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 9, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('persists independent Work and Home check-ins and notes across hook remounts', () => {
    const storage = memoryStorage();
    const first = renderHook(() => useStressTracker(storage));
    const initialLogStress = first.result.current.logStress;
    const initialSaveNote = first.result.current.saveStressNote;

    let workId = '';
    let homeId = '';
    act(() => {
      const workRes = first.result.current.logStress('work', 7, 'Release crunch');
      expect(workRes.ok).toBe(true);
      if (workRes.ok) workId = workRes.value.id;

      const homeRes = first.result.current.logStress('home', 3, 'Relaxed lunch');
      expect(homeRes.ok).toBe(true);
      if (homeRes.ok) homeId = homeRes.value.id;
    });

    // Actions stay referentially stable across renders.
    expect(first.result.current.logStress).toBe(initialLogStress);
    expect(first.result.current.saveStressNote).toBe(initialSaveNote);

    first.unmount();

    const second = renderHook(() => useStressTracker(storage));
    expect(second.result.current.state.entries).toHaveLength(2);
    expect(second.result.current.state.entries[0]).toMatchObject({
      id: workId,
      domain: 'work',
      score: 7,
      date: '2026-12-09',
      note: { text: 'Release crunch' },
    });
    expect(second.result.current.state.entries[1]).toMatchObject({
      id: homeId,
      domain: 'home',
      score: 3,
      date: '2026-12-09',
      note: { text: 'Relaxed lunch' },
    });
  });

  it('transitions score edit lock after 15 minutes while keeping notes and delete unrestricted', () => {
    const storage = memoryStorage();
    const { result } = renderHook(() => useStressTracker(storage));

    let entryId = '';
    act(() => {
      const res = result.current.logStress('work', 5);
      expect(res.ok).toBe(true);
      if (res.ok) entryId = res.value.id;
    });

    expect(isStressScoreEditable(result.current.state.entries[0], result.current.nowMs)).toBe(true);

    act(() => {
      const res = result.current.updateStressScore(entryId, 8);
      expect(res.ok).toBe(true);
    });
    expect(result.current.state.entries[0].score).toBe(8);

    // Advance past the 15-minute score edit lock.
    act(() => {
      vi.advanceTimersByTime(STRESS_EDIT_WINDOW_MS);
    });

    expect(isStressScoreEditable(result.current.state.entries[0], result.current.nowMs)).toBe(
      false
    );

    act(() => {
      const lockedRes = result.current.updateStressScore(entryId, 2);
      expect(lockedRes.ok).toBe(false);
    });
    expect(result.current.state.entries[0].score).toBe(8);

    // Notes can still be added, edited, and deleted after the score locks.
    act(() => {
      const noteRes = result.current.saveStressNote(entryId, 'Added after lock');
      expect(noteRes.ok).toBe(true);
    });
    expect(result.current.state.entries[0].note?.text).toBe('Added after lock');

    act(() => {
      result.current.deleteStressNote(entryId);
    });
    expect(result.current.state.entries[0].note).toBeUndefined();

    // Entry deletion also remains unrestricted after the score locks.
    act(() => {
      result.current.deleteStressEntry(entryId);
    });
    expect(result.current.state.entries).toHaveLength(0);
  });

  it('replaces and persists state cleanly via replaceStressState', () => {
    const storage = memoryStorage();
    const { result, unmount } = renderHook(() => useStressTracker(storage));

    const restored = logStressEntry(
      createEmptyStressState(),
      'home',
      4,
      'Restored from backup',
      new Date(2026, 11, 8, 20, 0, 0),
      'restored-home-1'
    ).state;

    act(() => {
      result.current.replaceStressState(restored);
    });
    expect(result.current.state).toEqual(restored);

    unmount();

    const reloaded = renderHook(() => useStressTracker(storage));
    expect(reloaded.result.current.state).toEqual(restored);
  });
});
