import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addBonusOccurrence,
  addCategory,
  addHabit,
  deleteHabit,
  endHabit,
  moveOccurrence,
  pauseHabit,
  removeAddedOccurrence,
  reorderHabit,
  restartHabit,
  toggleHabitSlot,
  updateHabit,
  type DateKey,
  type HabitInput,
  type TrackerState,
} from '../domain/habits';
import { loadTrackerState, saveTrackerState } from '../storage/localStorage';

export interface HabitTrackerActions {
  addHabit: (input: HabitInput, createdAt?: DateKey) => void;
  updateHabit: (habitId: string, input: HabitInput) => void;
  deleteHabit: (habitId: string) => void;
  reorderHabit: (sourceHabitId: string, targetHabitId: string) => void;
  /** Returns an error message, or null on success. */
  pauseHabit: (habitId: string, startDate: DateKey, resumeOn?: DateKey) => string | null;
  endHabit: (habitId: string, startDate: DateKey) => void;
  restartHabit: (habitId: string, restartDate: DateKey) => void;
  /** Returns `{ category }` on success or `{ error }` on invalid input. */
  addCategory: (name: string) => { category?: string; error?: string };
  toggleSlot: (habitId: string, date: DateKey, slotIndex: number) => void;
  /** Returns an error message, or null on success. */
  moveOccurrence: (habitId: string, sourceDate: DateKey, targetDate: DateKey) => string | null;
  /** Returns an error message, or null on success. */
  addBonus: (habitId: string, date: DateKey) => string | null;
  removeAdded: (habitId: string, date: DateKey) => void;
}

export function useHabitTracker(
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
): { state: TrackerState } & HabitTrackerActions {
  const [state, setState] = useState<TrackerState>(() =>
    storage === undefined ? loadTrackerState() : loadTrackerState(storage)
  );

  useEffect(() => {
    if (storage === undefined) {
      saveTrackerState(state);
    } else {
      saveTrackerState(state, storage);
    }
  }, [state, storage]);

  // Results-returning actions compute against the latest committed state so the
  // caller gets a synchronous error result.
  const runWithResult = useCallback(
    (fn: (s: TrackerState) => { state: TrackerState; error?: string }): string | null => {
      const result = fn(state);
      if (result.error) return result.error;
      setState(result.state);
      return null;
    },
    [state]
  );

  const actions = useMemo<HabitTrackerActions>(
    () => ({
      addHabit: (input, createdAt) =>
        setState((s) => addHabit(s, createdAt ? { ...input, createdAt } : input)),
      updateHabit: (habitId, input) => setState((s) => updateHabit(s, habitId, input)),
      deleteHabit: (habitId) => setState((s) => deleteHabit(s, habitId)),
      reorderHabit: (sourceHabitId, targetHabitId) =>
        setState((s) => reorderHabit(s, sourceHabitId, targetHabitId)),
      pauseHabit: (habitId, startDate, resumeOn) =>
        runWithResult((s) => pauseHabit(s, habitId, startDate, resumeOn)),
      endHabit: (habitId, startDate) => setState((s) => endHabit(s, habitId, startDate)),
      restartHabit: (habitId, restartDate) => setState((s) => restartHabit(s, habitId, restartDate)),
      addCategory: (name) => {
        const result = addCategory(state, name);
        if (!result.error && result.state !== state) {
          setState(result.state);
        }
        return { category: result.category, error: result.error };
      },
      toggleSlot: (habitId, date, slotIndex) =>
        setState((s) => toggleHabitSlot(s, habitId, date, slotIndex)),
      moveOccurrence: (habitId, sourceDate, targetDate) =>
        runWithResult((s) => moveOccurrence(s, habitId, sourceDate, targetDate)),
      addBonus: (habitId, date) => runWithResult((s) => addBonusOccurrence(s, habitId, date)),
      removeAdded: (habitId, date) => setState((s) => removeAddedOccurrence(s, habitId, date)),
    }),
    [runWithResult, state]
  );

  return { state, ...actions };
}
