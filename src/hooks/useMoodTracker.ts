import { useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteMoodEntry,
  deleteMoodNote,
  isMoodScoreEditable,
  logMoodEntry,
  saveMoodNote,
  updateMoodScore,
  type MoodEntry,
  type MoodScore,
  type MoodState,
  type MoodStateResult,
  type Result,
} from '../domain/habits';
import { loadMoodState, saveMoodState } from '../storage/moodStorage';
import type { StorageLike } from '../storage/preferences';

const LOCK_CHECK_INTERVAL_MS = 15_000;

export interface MoodTrackerActions {
  logMood: (score: MoodScore, noteText?: string) => Result<MoodEntry>;
  updateMoodScore: (entryId: string, score: MoodScore) => Result<MoodEntry>;
  deleteMoodEntry: (entryId: string) => void;
  saveMoodNote: (entryId: string, noteText: string) => Result<MoodEntry>;
  deleteMoodNote: (entryId: string) => void;
  replaceMoodState: (next: MoodState) => void;
}

export function useMoodTracker(
  storage?: StorageLike | null
): { state: MoodState; nowMs: number } & MoodTrackerActions {
  const [state, setState] = useState<MoodState>(() => loadMoodState(storage));
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const stateRef = useRef<MoodState>(state);
  const hasMounted = useRef(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    saveMoodState(state, storage);
  }, [state, storage]);

  const hasEditableEntry = useMemo(
    () => state.entries.some((entry) => isMoodScoreEditable(entry, nowMs)),
    [state.entries, nowMs]
  );

  useEffect(() => {
    if (!hasEditableEntry) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, LOCK_CHECK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [hasEditableEntry]);

  const actions = useMemo<MoodTrackerActions>(() => {
    const commit = (next: MoodState) => {
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
    };

    const runResult = <T>(fn: (current: MoodState) => MoodStateResult<T>): Result<T> => {
      const { state: next, result } = fn(stateRef.current);
      if (result.ok) {
        commit(next);
      }
      return result;
    };

    return {
      logMood: (score, noteText) => {
        const now = new Date();
        setNowMs(now.getTime());
        return runResult((s) => logMoodEntry(s, score, noteText, now));
      },
      updateMoodScore: (entryId, score) => {
        const now = new Date();
        setNowMs(now.getTime());
        return runResult((s) => updateMoodScore(s, entryId, score, now));
      },
      deleteMoodEntry: (entryId) => commit(deleteMoodEntry(stateRef.current, entryId)),
      saveMoodNote: (entryId, noteText) =>
        runResult((s) => saveMoodNote(s, entryId, noteText, new Date())),
      deleteMoodNote: (entryId) => commit(deleteMoodNote(stateRef.current, entryId)),
      replaceMoodState: (next) => {
        setNowMs(Date.now());
        commit(next);
      },
    };
  }, []);

  return { state, nowMs, ...actions };
}
