import { act, renderHook } from '@testing-library/react';
import { MOOD_EDIT_WINDOW_MS, isMoodScoreEditable } from '../domain/habits';
import { memoryStorage } from '../test/helpers';
import { useMoodTracker } from './useMoodTracker';

describe('useMoodTracker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 9, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('persists logged moods and notes across hook remounts', () => {
    const storage = memoryStorage();
    const first = renderHook(() => useMoodTracker(storage));

    let entryId = '';
    act(() => {
      const res = first.result.current.logMood(7, 'Calm lunch');
      expect(res.ok).toBe(true);
      if (res.ok) entryId = res.value.id;
    });

    first.unmount();

    const second = renderHook(() => useMoodTracker(storage));
    expect(second.result.current.state.entries).toHaveLength(1);
    expect(second.result.current.state.entries[0]).toMatchObject({
      id: entryId,
      score: 7,
      date: '2026-12-09',
      note: { text: 'Calm lunch' },
    });
  });

  it('automatically transitions edit lock after 15 minutes while keeping notes and delete working', () => {
    const storage = memoryStorage();
    const { result } = renderHook(() => useMoodTracker(storage));

    let entryId = '';
    act(() => {
      const res = result.current.logMood(5);
      expect(res.ok).toBe(true);
      if (res.ok) entryId = res.value.id;
    });

    expect(isMoodScoreEditable(result.current.state.entries[0], result.current.nowMs)).toBe(true);

    act(() => {
      const res = result.current.updateMoodScore(entryId, 8);
      expect(res.ok).toBe(true);
    });
    expect(result.current.state.entries[0].score).toBe(8);

    // Advance past the 15-minute lock window
    act(() => {
      vi.advanceTimersByTime(MOOD_EDIT_WINDOW_MS);
    });

    expect(isMoodScoreEditable(result.current.state.entries[0], result.current.nowMs)).toBe(false);

    act(() => {
      const lockedRes = result.current.updateMoodScore(entryId, 3);
      expect(lockedRes.ok).toBe(false);
    });
    expect(result.current.state.entries[0].score).toBe(8);

    // Note edit and entry delete remain unrestricted after lock
    act(() => {
      const noteRes = result.current.saveMoodNote(entryId, 'Added later');
      expect(noteRes.ok).toBe(true);
    });
    expect(result.current.state.entries[0].note?.text).toBe('Added later');

    act(() => {
      result.current.deleteMoodEntry(entryId);
    });
    expect(result.current.state.entries).toHaveLength(0);
  });
});
