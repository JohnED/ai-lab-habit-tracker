import { useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteStressEntry,
  deleteStressNote,
  isStressScoreEditable,
  logStressEntry,
  saveStressNote,
  updateStressScore,
  type Result,
  type StressDomain,
  type StressEntry,
  type StressScore,
  type StressState,
  type StressStateResult,
} from '../domain/habits';
import type { StorageLike } from '../storage/preferences';
import { loadStressState, saveStressState } from '../storage/stressStorage';

const LOCK_CHECK_INTERVAL_MS = 15_000;

export interface StressTrackerActions {
  logStress: (domain: StressDomain, score: StressScore, noteText?: string) => Result<StressEntry>;
  updateStressScore: (entryId: string, score: StressScore) => Result<StressEntry>;
  deleteStressEntry: (entryId: string) => void;
  saveStressNote: (entryId: string, noteText: string) => Result<StressEntry>;
  deleteStressNote: (entryId: string) => void;
  replaceStressState: (next: StressState) => void;
}

export function useStressTracker(
  storage?: StorageLike | null
): { state: StressState; nowMs: number } & StressTrackerActions {
  const [state, setState] = useState<StressState>(() => loadStressState(storage));
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const stateRef = useRef<StressState>(state);
  const hasMounted = useRef(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    saveStressState(state, storage);
  }, [state, storage]);

  const hasEditableEntry = useMemo(
    () => state.entries.some((entry) => isStressScoreEditable(entry, nowMs)),
    [state.entries, nowMs]
  );

  useEffect(() => {
    if (!hasEditableEntry) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, LOCK_CHECK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [hasEditableEntry]);

  const actions = useMemo<StressTrackerActions>(() => {
    const commit = (next: StressState) => {
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
    };

    const runResult = <T>(fn: (current: StressState) => StressStateResult<T>): Result<T> => {
      const { state: next, result } = fn(stateRef.current);
      if (result.ok) {
        commit(next);
      }
      return result;
    };

    return {
      logStress: (domain, score, noteText) => {
        const now = new Date();
        setNowMs(now.getTime());
        return runResult((s) => logStressEntry(s, domain, score, noteText, now));
      },
      updateStressScore: (entryId, score) => {
        const now = new Date();
        setNowMs(now.getTime());
        return runResult((s) => updateStressScore(s, entryId, score, now));
      },
      deleteStressEntry: (entryId) => commit(deleteStressEntry(stateRef.current, entryId)),
      saveStressNote: (entryId, noteText) =>
        runResult((s) => saveStressNote(s, entryId, noteText, new Date())),
      deleteStressNote: (entryId) => commit(deleteStressNote(stateRef.current, entryId)),
      replaceStressState: (next) => {
        setNowMs(Date.now());
        commit(next);
      },
    };
  }, []);

  return { state, nowMs, ...actions };
}
