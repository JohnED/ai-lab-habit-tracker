import { describe, expect, it } from 'vitest';
import {
  SEEDED_SUMATRIPTAN_ID,
  createEmptyTrackerState,
  logMedicationIntake,
  logMigraineEntry,
} from '../domain/habits';
import { createEmptyCloudDataset } from '../test/helpers';
import { hasLocalDataset } from './legacyImport';

describe('legacyImport hasLocalDataset', () => {
  it('ignores empty defaults and blank auto-seeded system habits', () => {
    const empty = createEmptyCloudDataset();
    expect(hasLocalDataset(empty)).toBe(false);

    empty.tracker = {
      ...createEmptyTrackerState(),
      habits: [
        {
          id: '__mood_habit__',
          name: 'Log Mood',
          targetPerDay: 1,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: '2026-12-01',
          systemKind: 'mood',
        },
      ],
    };
    expect(hasLocalDataset(empty)).toBe(false);
  });

  it('detects overrides, shields, completions, migraine entries, and medications', () => {
    const withOverride = createEmptyCloudDataset();
    withOverride.tracker.overrides = { 'water:2026-12-09': { kind: 'add', isBonus: true } };
    expect(hasLocalDataset(withOverride)).toBe(true);

    const withShield = createEmptyCloudDataset();
    withShield.tracker.shields = { count: 1, protectedDays: {} };
    expect(hasLocalDataset(withShield)).toBe(true);

    const withCompletion = createEmptyCloudDataset();
    withCompletion.tracker.completions = { 'water:2026-12-09': [true] };
    expect(hasLocalDataset(withCompletion)).toBe(true);

    const withMigraine = createEmptyCloudDataset();
    withMigraine.migraine = logMigraineEntry(
      withMigraine.migraine,
      { date: '2026-12-09', status: 'no' },
      '2026-12-09'
    ).state;
    expect(hasLocalDataset(withMigraine)).toBe(true);

    const withMed = createEmptyCloudDataset();
    withMed.migraine = logMedicationIntake(
      withMed.migraine,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: '2026-12-09',
        time: '10:00',
        doseMg: 50,
      },
      '2026-12-09'
    ).state;
    expect(hasLocalDataset(withMed)).toBe(true);
  });
});
