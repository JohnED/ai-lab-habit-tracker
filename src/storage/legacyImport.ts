import { isSystemHabit } from '../domain/habits';
import { readSavedGroupByCategoryPreference, readSavedThemePreference } from './backupStorage';
import type { CloudDataset } from './cloudRepository';
import { loadJournalState } from './journalStorage';
import { loadTrackerState } from './localStorage';
import { loadMigraineState } from './migraineStorage';
import { loadMoodState } from './moodStorage';
import { getDefaultStorage, type StorageLike } from './preferences';
import { loadStressState } from './stressStorage';

export function readLocalDataset(storage: StorageLike | null = getDefaultStorage()): CloudDataset {
  return {
    tracker: loadTrackerState(storage),
    mood: loadMoodState(storage),
    migraine: loadMigraineState(storage),
    stress: loadStressState(storage),
    journal: loadJournalState(storage),
    preferences: {
      theme: readSavedThemePreference(storage),
      groupByCategory: readSavedGroupByCategoryPreference(storage),
    },
  };
}

/**
 * Returns true when local browser storage contains meaningful user-entered history worth
 * offering for one-click cloud import (ignores empty defaults or blank auto-seeded system habits).
 */
export function hasLocalDataset(dataset: CloudDataset): boolean {
  const hasCustomHabit = dataset.tracker.habits.some((h) => !isSystemHabit(h));
  const hasCompletions = Object.values(dataset.tracker.completions).some((slots) =>
    slots.some(Boolean)
  );
  const hasOverrides = Object.keys(dataset.tracker.overrides).length > 0;
  const hasShields =
    (dataset.tracker.shields?.count ?? 0) > 0 ||
    Object.keys(dataset.tracker.shields?.protectedDays ?? {}).length > 0;

  return (
    hasCustomHabit ||
    hasCompletions ||
    hasOverrides ||
    hasShields ||
    dataset.mood.entries.length > 0 ||
    dataset.stress.entries.length > 0 ||
    dataset.migraine.entries.length > 0 ||
    dataset.migraine.medications.length > 0 ||
    dataset.journal.entries.length > 0
  );
}
