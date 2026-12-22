import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addBonusOccurrence,
  addCategory,
  addExtraSlot,
  addHabit,
  deleteHabit,
  endHabit,
  ensureMigraineHabit,
  ensureMoodHabit,
  getTodayKey,
  pauseHabit,
  reconcileShields,
  removeAddedOccurrence,
  removeExtraSlot,
  reorderHabit,
  rescheduleOccurrence,
  restartHabit,
  skipOccurrence,
  syncMigraineHabitCompletions,
  syncMoodHabitCompletions,
  toggleHabitSlot,
  unskipOccurrence,
  updateHabit,
  type DateKey,
  type HabitInput,
  type MigraineState,
  type MoodState,
  type Result,
  type StateResult,
  type TrackerState,
} from '../domain/habits';
import { loadTrackerState, saveTrackerState } from '../storage/localStorage';
import type { StorageLike } from '../storage/preferences';

export interface HabitTrackerActions {
  addHabit: (input: HabitInput, createdAt?: DateKey) => void;
  updateHabit: (habitId: string, input: HabitInput, effectiveDate?: DateKey) => void;
  deleteHabit: (habitId: string) => void;
  reorderHabit: (sourceHabitId: string, targetHabitId: string) => void;
  pauseHabit: (habitId: string, startDate: DateKey, resumeOn?: DateKey) => Result;
  endHabit: (habitId: string, startDate: DateKey) => void;
  restartHabit: (habitId: string, restartDate: DateKey) => void;
  addCategory: (name: string) => Result<string>;
  toggleHabitSlot: (habitId: string, date: DateKey, slotIndex: number) => void;
  rescheduleOccurrence: (habitId: string, sourceDate: DateKey, targetDate: DateKey) => Result;
  skipOccurrence: (habitId: string, date: DateKey, useShield: boolean) => Result;
  unskipOccurrence: (habitId: string, date: DateKey) => void;
  addBonusOccurrence: (habitId: string, date: DateKey) => Result;
  removeAddedOccurrence: (habitId: string, date: DateKey) => void;
  addExtraSlot: (habitId: string, date: DateKey) => Result;
  removeExtraSlot: (habitId: string, date: DateKey, count?: number) => Result;
  replaceTrackerState: (
    next: TrackerState,
    nextMoodState?: MoodState,
    nextMigraineState?: MigraineState
  ) => TrackerState;
}

function prepareTrackerState(
  raw: TrackerState,
  today: DateKey,
  moodState: MoodState | undefined,
  migraineState: MigraineState | undefined,
  reconcileWhenNoExternal: boolean
): TrackerState {
  let next = raw;
  if (moodState) {
    next = syncMoodHabitCompletions(ensureMoodHabit(next, today, moodState), moodState);
  }
  if (migraineState) {
    next = syncMigraineHabitCompletions(
      ensureMigraineHabit(next, today, migraineState),
      migraineState
    );
  }
  if (!moodState && !migraineState) {
    return reconcileWhenNoExternal ? reconcileShields(next, today) : next;
  }
  return reconcileShields(next, today);
}

export function useHabitTracker(
  storage?: StorageLike | null,
  today: DateKey = getTodayKey(),
  moodState?: MoodState,
  migraineState?: MigraineState
): { state: TrackerState } & HabitTrackerActions {
  const [state, setState] = useState<TrackerState>(() =>
    prepareTrackerState(loadTrackerState(storage), today, moodState, migraineState, false)
  );
  const stateRef = useRef<TrackerState>(state);
  const todayRef = useRef<DateKey>(today);
  const moodStateRef = useRef<MoodState | undefined>(moodState);
  const migraineStateRef = useRef<MigraineState | undefined>(migraineState);
  const hasMounted = useRef(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    todayRef.current = today;
    moodStateRef.current = moodState;
    migraineStateRef.current = migraineState;
    const prepared = prepareTrackerState(stateRef.current, today, moodState, migraineState, true);
    if (prepared !== stateRef.current) {
      stateRef.current = prepared;
      setState(prepared);
    }
  }, [today, moodState, migraineState]);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    saveTrackerState(state, storage);
  }, [state, storage]);

  const actions = useMemo<HabitTrackerActions>(() => {
    const commit = (next: TrackerState) => {
      const prepared = prepareTrackerState(
        next,
        todayRef.current,
        moodStateRef.current,
        migraineStateRef.current,
        true
      );
      if (prepared !== stateRef.current) {
        stateRef.current = prepared;
        setState(prepared);
      }
    };

    const runResult = <T>(fn: (current: TrackerState) => StateResult<T>): Result<T> => {
      const { state: next, result } = fn(stateRef.current);
      if (result.ok) {
        commit(next);
      }
      return result;
    };

    return {
      addHabit: (input, createdAt) =>
        commit(addHabit(stateRef.current, createdAt ? { ...input, createdAt } : input)),
      updateHabit: (habitId, input, effectiveDate) =>
        commit(updateHabit(stateRef.current, habitId, input, effectiveDate)),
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
      skipOccurrence: (habitId, date, useShield) =>
        runResult((s) => skipOccurrence(s, habitId, date, useShield)),
      unskipOccurrence: (habitId, date) =>
        commit(unskipOccurrence(stateRef.current, habitId, date)),
      addBonusOccurrence: (habitId, date) => runResult((s) => addBonusOccurrence(s, habitId, date)),
      removeAddedOccurrence: (habitId, date) =>
        commit(removeAddedOccurrence(stateRef.current, habitId, date)),
      addExtraSlot: (habitId, date) => runResult((s) => addExtraSlot(s, habitId, date)),
      removeExtraSlot: (habitId, date, count = 1) =>
        runResult((s) => removeExtraSlot(s, habitId, date, count)),
      replaceTrackerState: (next, nextMoodState, nextMigraineState) => {
        if (nextMoodState !== undefined) {
          moodStateRef.current = nextMoodState;
        }
        if (nextMigraineState !== undefined) {
          migraineStateRef.current = nextMigraineState;
        }
        const prepared = prepareTrackerState(
          next,
          todayRef.current,
          moodStateRef.current,
          migraineStateRef.current,
          true
        );
        stateRef.current = prepared;
        setState(prepared);
        return prepared;
      },
    };
  }, []);

  return { state, ...actions };
}
