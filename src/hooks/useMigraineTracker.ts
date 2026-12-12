import { useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteMigraineEntry,
  deleteSumatriptanDose,
  getTodayKey,
  logMigraineEntry,
  logSumatriptanDose,
  resolveOngoingMigraine,
  updateMigraineEntry,
  updateSumatriptanDose,
  type DateKey,
  type MigraineEntry,
  type MigraineEntryInput,
  type MigraineState,
  type MigraineStateResult,
  type Result,
  type SumatriptanDoseInput,
  type SumatriptanDoseUpdateInput,
  type SumatriptanEntry,
} from '../domain/habits';
import { loadMigraineState, saveMigraineState } from '../storage/migraineStorage';
import type { StorageLike } from '../storage/preferences';

export interface MigraineTrackerActions {
  logMigraine: (input: MigraineEntryInput) => Result<MigraineEntry>;
  updateMigraine: (entryId: string, input: MigraineEntryInput) => Result<MigraineEntry>;
  resolveOngoingMigraine: (
    entryId: string,
    endDate: DateKey,
    endTime: string,
    endNote?: string
  ) => Result<MigraineEntry>;
  deleteMigraineEntry: (entryId: string) => void;
  logSumatriptan: (input: SumatriptanDoseInput) => Result<SumatriptanEntry>;
  updateSumatriptan: (
    doseId: string,
    input: SumatriptanDoseUpdateInput
  ) => Result<SumatriptanEntry>;
  deleteSumatriptanEntry: (doseId: string) => void;
  replaceMigraineState: (next: MigraineState) => void;
}

export function useMigraineTracker(
  storage?: StorageLike | null,
  today: DateKey = getTodayKey()
): { state: MigraineState } & MigraineTrackerActions {
  const [state, setState] = useState<MigraineState>(() => loadMigraineState(storage));
  const stateRef = useRef<MigraineState>(state);
  const todayRef = useRef<DateKey>(today);
  const hasMounted = useRef(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    todayRef.current = today;
  }, [today]);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    saveMigraineState(state, storage);
  }, [state, storage]);

  const actions = useMemo<MigraineTrackerActions>(() => {
    const commit = (next: MigraineState) => {
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
    };

    const runResult = <T>(fn: (current: MigraineState) => MigraineStateResult<T>): Result<T> => {
      const { state: next, result } = fn(stateRef.current);
      if (result.ok) {
        commit(next);
      }
      return result;
    };

    return {
      logMigraine: (input) =>
        runResult((s) => logMigraineEntry(s, input, todayRef.current, new Date())),
      updateMigraine: (entryId, input) =>
        runResult((s) => updateMigraineEntry(s, entryId, input, todayRef.current, new Date())),
      resolveOngoingMigraine: (entryId, endDate, endTime, endNote) =>
        runResult((s) =>
          resolveOngoingMigraine(
            s,
            entryId,
            endDate,
            endTime,
            todayRef.current,
            endNote,
            new Date()
          )
        ),
      deleteMigraineEntry: (entryId) => commit(deleteMigraineEntry(stateRef.current, entryId)),
      logSumatriptan: (input) =>
        runResult((s) => logSumatriptanDose(s, input, todayRef.current, new Date())),
      updateSumatriptan: (doseId, input) =>
        runResult((s) => updateSumatriptanDose(s, doseId, input, new Date())),
      deleteSumatriptanEntry: (doseId) => commit(deleteSumatriptanDose(stateRef.current, doseId)),
      replaceMigraineState: (next) => commit(next),
    };
  }, []);

  return { state, ...actions };
}
