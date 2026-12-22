import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addJournalEntry,
  deleteJournalEntry,
  updateJournalEntry,
  type JournalEntry,
  type JournalEntryInput,
  type JournalState,
  type JournalStateResult,
  type Result,
} from '../domain/habits';
import { loadJournalState, saveJournalState } from '../storage/journalStorage';
import type { StorageLike } from '../storage/preferences';

export interface JournalTrackerActions {
  addJournalEntry: (input: JournalEntryInput) => Result<JournalEntry>;
  updateJournalEntry: (
    entryId: string,
    input: { contentHtml: string; templateId?: string | null }
  ) => Result<JournalEntry>;
  deleteJournalEntry: (entryId: string) => Result<void>;
  replaceJournalState: (next: JournalState) => void;
}

export function useJournalTracker(
  storage?: StorageLike | null
): { state: JournalState } & JournalTrackerActions {
  const [state, setState] = useState<JournalState>(() => loadJournalState(storage));
  const stateRef = useRef<JournalState>(state);
  const hasMounted = useRef(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    saveJournalState(state, storage);
  }, [state, storage]);

  const actions = useMemo<JournalTrackerActions>(() => {
    const commit = (next: JournalState) => {
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
    };

    const runResult = <T>(fn: (current: JournalState) => JournalStateResult<T>): Result<T> => {
      const { state: next, result } = fn(stateRef.current);
      if (result.ok) {
        commit(next);
      }
      return result;
    };

    return {
      addJournalEntry: (input) => runResult((s) => addJournalEntry(s, input, new Date())),
      updateJournalEntry: (entryId, input) =>
        runResult((s) => updateJournalEntry(s, entryId, input, new Date())),
      deleteJournalEntry: (entryId) => runResult((s) => deleteJournalEntry(s, entryId)),
      replaceJournalState: (next) => commit(next),
    };
  }, []);

  return { state, ...actions };
}
