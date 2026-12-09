import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addBonusOccurrence,
  addCategory,
  addHabit,
  deleteHabit,
  endHabit,
  pauseHabit,
  removeAddedOccurrence,
  reorderHabit,
  rescheduleOccurrence,
  restartHabit,
  toggleHabitSlot,
  updateHabit,
  type DateKey,
  type HabitInput,
  type Result,
  type StateResult,
  type TrackerState,
} from '../domain/habits';
import { loadTrackerState, saveTrackerState } from '../storage/localStorage';
import type { StorageLike } from '../storage/preferences';

export interface HabitTrackerActions {
  addHabit: (input: HabitInput, createdAt?: DateKey) => void;
  updateHabit: (habitId: string, input: HabitInput) => void;
  deleteHabit: (habitId: string) => void;
  reorderHabit: (sourceHabitId: string, targetHabitId: string) => void;
  pauseHabit: (habitId: string, startDate: DateKey, resumeOn?: DateKey) => Result;
  endHabit: (habitId: string, startDate: DateKey) => void;
  restartHabit: (habitId: string, restartDate: DateKey) => void;
  addCategory: (name: string) => Result<string>;
  toggleHabitSlot: (habitId: string, date: DateKey, slotIndex: number) => void;
  rescheduleOccurrence: (habitId: string, sourceDate: DateKey, targetDate: DateKey) => Result;
  addBonusOccurrence: (habitId: string, date: DateKey) => Result;
  removeAddedOccurrence: (habitId: string, date: DateKey) => void;
}

export function useHabitTracker(
  storage?: StorageLike | null
): { state: TrackerState } & HabitTrackerActions {
  const [state, setState] = useState<TrackerState>(() => loadTrackerState(storage));
  const stateRef = useRef<TrackerState>(state);
  const hasMounted = useRef(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    saveTrackerState(state, storage);
  }, [state, storage]);

  const actions = useMemo<HabitTrackerActions>(() => {
    const commit = (next: TrackerState) => {
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
    };

    const runResult = <T,>(fn: (current: TrackerState) => StateResult<T>): Result<T> => {
      const { state: next, result } = fn(stateRef.current);
      if (result.ok) {
        commit(next);
      }
      return result;
    };

    return {
      addHabit: (input, createdAt) =>
        commit(addHabit(stateRef.current, createdAt ? { ...input, createdAt } : input)),
      updateHabit: (habitId, input) => commit(updateHabit(stateRef.current, habitId, input)),
      deleteHabit: (habitId) => commit(deleteHabit(stateRef.current, habitId)),
      reorderHabit: (sourceHabitId, targetHabitId) =>
        commit(reorderHabit(stateRef.current, sourceHabitId, targetHabitId)),
      pauseHabit: (habitId, startDate, resumeOn) =>
        runResult((s) => pauseHabit(s, habitId, startDate, resumeOn)),
      endHabit: (habitId, startDate) => commit(endHabit(stateRef.current, habitId, startDate)),
      restartHabit: (habitId, restartDate) =>
        commit(restartHabit(stateRef.current, habitId, restartDate)),
      addCategory: (name) => runResult((s) => addCategory(s, name)),
      toggleHabitSlot: (habitId, date, slotIndex) =>
        commit(toggleHabitSlot(stateRef.current, habitId, date, slotIndex)),
      rescheduleOccurrence: (habitId, sourceDate, targetDate) =>
        runResult((s) => rescheduleOccurrence(s, habitId, sourceDate, targetDate)),
      addBonusOccurrence: (habitId, date) =>
        runResult((s) => addBonusOccurrence(s, habitId, date)),
      removeAddedOccurrence: (habitId, date) =>
        commit(removeAddedOccurrence(stateRef.current, habitId, date)),
    };
  }, []);

  return { state, ...actions };
}
