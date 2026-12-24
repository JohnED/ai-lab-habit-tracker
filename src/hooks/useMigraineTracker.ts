import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addPainMedication,
  archivePainMedication,
  deleteMedicationIntake,
  deleteMigraineEntry,
  deletePainMedication,
  getTodayKey,
  logMedicationIntake,
  logMigraineEntry,
  resolveOngoingMigraine,
  restorePainMedication,
  updateCodeineAlertSettings,
  updateMedicationIntake,
  updateMigraineEntry,
  updatePainMedication,
  type CodeineAlertSettings,
  type DateKey,
  type MedicationIntake,
  type MedicationIntakeInput,
  type MedicationIntakeUpdateInput,
  type MigraineEntry,
  type MigraineEntryInput,
  type MigraineState,
  type MigraineStateResult,
  type PainMedication,
  type PainMedicationInput,
  type Result,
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
  addPainMedication: (input: PainMedicationInput) => Result<PainMedication>;
  updatePainMedication: (
    medicationId: string,
    input: PainMedicationInput
  ) => Result<PainMedication>;
  archivePainMedication: (medicationId: string) => void;
  restorePainMedication: (medicationId: string) => void;
  deletePainMedication: (medicationId: string) => void;
  logMedicationIntake: (input: MedicationIntakeInput) => Result<MedicationIntake>;
  updateMedicationIntake: (
    intakeId: string,
    input: MedicationIntakeUpdateInput
  ) => Result<MedicationIntake>;
  deleteMedicationIntake: (intakeId: string) => void;
  updateCodeineAlertSettings: (
    patch: Partial<CodeineAlertSettings>
  ) => Result<CodeineAlertSettings>;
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
      addPainMedication: (input) => runResult((s) => addPainMedication(s, input, new Date())),
      updatePainMedication: (medicationId, input) =>
        runResult((s) => updatePainMedication(s, medicationId, input, new Date())),
      archivePainMedication: (medicationId) =>
        commit(archivePainMedication(stateRef.current, medicationId, new Date())),
      restorePainMedication: (medicationId) =>
        commit(restorePainMedication(stateRef.current, medicationId, new Date())),
      deletePainMedication: (medicationId) =>
        commit(deletePainMedication(stateRef.current, medicationId)),
      logMedicationIntake: (input) =>
        runResult((s) => logMedicationIntake(s, input, todayRef.current, new Date())),
      updateMedicationIntake: (intakeId, input) =>
        runResult((s) => updateMedicationIntake(s, intakeId, input, new Date())),
      deleteMedicationIntake: (intakeId) =>
        commit(deleteMedicationIntake(stateRef.current, intakeId)),
      updateCodeineAlertSettings: (patch) => runResult((s) => updateCodeineAlertSettings(s, patch)),
      replaceMigraineState: (next) => commit(next),
    };
  }, []);

  return { state, ...actions };
}
