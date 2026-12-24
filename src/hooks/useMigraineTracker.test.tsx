import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MIGRAINE_HABIT_ID, SEEDED_SUMATRIPTAN_ID, createEmptyMoodState } from '../domain/habits';
import { memoryStorage } from '../test/helpers';
import { useHabitTracker } from './useHabitTracker';
import { useMigraineTracker } from './useMigraineTracker';

const TODAY = '2026-12-11';

describe('useMigraineTracker', () => {
  it('exposes referentially stable migraine and pain medication actions, persists all slices, and resolves ongoing episodes with endNote', () => {
    const storage = memoryStorage();
    const first = renderHook(() => useMigraineTracker(storage, TODAY));
    const initialActions = {
      logMigraine: first.result.current.logMigraine,
      updateMigraine: first.result.current.updateMigraine,
      resolveOngoingMigraine: first.result.current.resolveOngoingMigraine,
      deleteMigraineEntry: first.result.current.deleteMigraineEntry,
      addPainMedication: first.result.current.addPainMedication,
      logMedicationIntake: first.result.current.logMedicationIntake,
      updateMedicationIntake: first.result.current.updateMedicationIntake,
      deleteMedicationIntake: first.result.current.deleteMedicationIntake,
      updateCodeineAlertSettings: first.result.current.updateCodeineAlertSettings,
    };

    let entryId = '';
    act(() => {
      const res = first.result.current.logMigraine({
        date: '2026-12-10',
        status: 'yes',
        painScore: 8,
        startTime: '19:00',
        note: 'Started after work',
      });
      expect(res.ok).toBe(true);
      if (res.ok) entryId = res.value.id;
    });

    let doseId = '';
    act(() => {
      const res = first.result.current.logMedicationIntake({
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: '2026-12-10',
        time: '19:30',
        doseMg: 100,
      });
      expect(res.ok).toBe(true);
      if (res.ok) doseId = res.value.id;
    });

    expect(first.result.current.logMigraine).toBe(initialActions.logMigraine);
    expect(first.result.current.updateMigraine).toBe(initialActions.updateMigraine);
    expect(first.result.current.resolveOngoingMigraine).toBe(initialActions.resolveOngoingMigraine);
    expect(first.result.current.deleteMigraineEntry).toBe(initialActions.deleteMigraineEntry);
    expect(first.result.current.addPainMedication).toBe(initialActions.addPainMedication);
    expect(first.result.current.logMedicationIntake).toBe(initialActions.logMedicationIntake);
    expect(first.result.current.updateMedicationIntake).toBe(initialActions.updateMedicationIntake);
    expect(first.result.current.deleteMedicationIntake).toBe(initialActions.deleteMedicationIntake);
    expect(first.result.current.updateCodeineAlertSettings).toBe(
      initialActions.updateCodeineAlertSettings
    );

    act(() => {
      const res = first.result.current.resolveOngoingMigraine(
        entryId,
        TODAY,
        '09:30',
        'Cleared in the morning'
      );
      expect(res.ok).toBe(true);
    });

    act(() => {
      const res = first.result.current.updateMedicationIntake(doseId, {
        time: '19:45',
        doseMg: 50,
        tabletsTaken: 1,
      });
      expect(res.ok).toBe(true);
    });

    first.unmount();

    const reloaded = renderHook(() => useMigraineTracker(storage, TODAY));
    expect(reloaded.result.current.state.entries).toHaveLength(1);
    expect(reloaded.result.current.state.entries[0]).toMatchObject({
      id: entryId,
      endDate: TODAY,
      endTime: '09:30',
      note: 'Started after work',
      endNote: 'Cleared in the morning',
    });
    expect(reloaded.result.current.state.intakes).toHaveLength(1);
    expect(reloaded.result.current.state.intakes[0]).toMatchObject({
      id: doseId,
      date: '2026-12-10',
      time: '19:45',
      doseMg: 50,
    });
  });

  it('synchronizes Log Migraine habit slots strictly from migraine entries (not medication intakes)', () => {
    const storage = memoryStorage();
    const moodState = createEmptyMoodState();

    const { result } = renderHook(() => {
      const migraine = useMigraineTracker(storage, TODAY);
      const tracker = useHabitTracker(storage, TODAY, moodState, migraine.state);
      return { migraine, tracker };
    });

    expect(result.current.tracker.state.habits.some((h) => h.id === MIGRAINE_HABIT_ID)).toBe(true);
    expect(
      result.current.tracker.state.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]
    ).toBeUndefined();

    // Logging medication alone does not auto-complete Log Migraine
    act(() => {
      result.current.migraine.logMedicationIntake({
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: TODAY,
        time: '12:00',
        doseMg: 50,
      });
    });
    expect(
      result.current.tracker.state.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]
    ).toBeUndefined();

    let loggedId = '';
    act(() => {
      const res = result.current.migraine.logMigraine({ date: TODAY, status: 'no' });
      if (res.ok) loggedId = res.value.id;
    });

    expect(result.current.tracker.state.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]).toEqual([
      true,
    ]);

    act(() => {
      result.current.migraine.deleteMigraineEntry(loggedId);
    });

    expect(
      result.current.tracker.state.completions[`${MIGRAINE_HABIT_ID}:${TODAY}`]
    ).toBeUndefined();
  });
});
