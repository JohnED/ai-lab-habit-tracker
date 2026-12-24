import { act, renderHook } from '@testing-library/react';
import {
  createEmptyMigraineState,
  createEmptyMoodState,
  logMoodEntry,
  ok,
  toggleHabitSlot,
  type NormalizedBackupData,
} from '../domain/habits';
import { buildBackupPayload, serializeBackup } from '../storage/backupStorage';
import { loadTrackerState, saveTrackerState } from '../storage/localStorage';
import { loadMoodState, saveMoodState } from '../storage/moodStorage';
import {
  GROUP_BY_CATEGORY_KEY,
  THEME_STORAGE_KEY,
  writePreference,
  type StorageLike,
} from '../storage/preferences';
import { memoryStorage, seedWaterAndRun } from '../test/helpers';
import { useBackupRestore } from './useBackupRestore';

describe('useBackupRestore', () => {
  it('exports a versioned JSON backup and reports status feedback', () => {
    const storage = memoryStorage();
    saveTrackerState(seedWaterAndRun('2026-12-01'), storage);
    writePreference(THEME_STORAGE_KEY, 'dark', storage);
    const downloads: Array<{ filename: string; json: string }> = [];

    const { result } = renderHook(() =>
      useBackupRestore({
        storage,
        today: '2026-12-12',
        onRestore: vi.fn(),
        downloadBackup: (filename, json) => {
          downloads.push({ filename, json });
          return ok();
        },
      })
    );

    act(() => {
      const exported = result.current.exportBackup();
      expect(exported.ok).toBe(true);
    });

    expect(downloads).toHaveLength(1);
    expect(downloads[0].filename).toBe('habit-tracker-backup-2026-12-12.json');
    expect(JSON.parse(downloads[0].json).schemaVersion).toBe(2);
    expect(result.current.statusMessage).toMatch(/habit-tracker-backup-2026-12-12\.json/);
    expect(result.current.errorMessage).toBeNull();
  });

  it('stages a valid backup, cancels without modifying storage, and restores on confirm', () => {
    const sourceStorage = memoryStorage();
    let tracker = seedWaterAndRun('2026-12-01');
    tracker = toggleHabitSlot(tracker, 'water', '2026-12-09', 0);
    saveTrackerState(tracker, sourceStorage);
    const mood = logMoodEntry(
      createEmptyMoodState(),
      7,
      'Steady',
      new Date(2026, 11, 9, 10, 0, 0),
      'm-1'
    ).state;
    saveMoodState(mood, sourceStorage);
    writePreference(THEME_STORAGE_KEY, 'dark', sourceStorage);
    writePreference(GROUP_BY_CATEGORY_KEY, 'true', sourceStorage);
    const backupJson = serializeBackup(
      buildBackupPayload(sourceStorage, new Date('2026-12-12T07:45:00.000Z'))
    );

    const targetStorage = memoryStorage();
    const restoredSnapshots: NormalizedBackupData[] = [];
    const { result } = renderHook(() =>
      useBackupRestore({
        storage: targetStorage,
        today: '2026-12-12',
        onRestore: (data) => restoredSnapshots.push(data),
      })
    );

    // Stage and cancel -> targetStorage stays empty
    act(() => {
      const staged = result.current.stageImportText(backupJson, 'my-backup.json');
      expect(staged.ok).toBe(true);
    });
    expect(result.current.pendingImport?.fileName).toBe('my-backup.json');
    expect(result.current.pendingImport?.summary.customHabitCount).toBe(2);

    act(() => {
      result.current.cancelImport();
    });
    expect(result.current.pendingImport).toBeNull();
    expect(targetStorage.data.size).toBe(0);
    expect(restoredSnapshots).toHaveLength(0);

    // Stage and confirm -> storage and callback receive normalized backup
    act(() => {
      result.current.stageImportText(backupJson, 'my-backup.json');
    });
    act(() => {
      const confirmed = result.current.confirmImport();
      expect(confirmed.ok).toBe(true);
    });

    expect(result.current.pendingImport).toBeNull();
    expect(result.current.statusMessage).toMatch(/restored/i);
    expect(restoredSnapshots).toHaveLength(1);
    expect(loadTrackerState(targetStorage)).toEqual(tracker);
    expect(loadMoodState(targetStorage)).toEqual(mood);
    expect(targetStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(targetStorage.getItem(GROUP_BY_CATEGORY_KEY)).toBe('true');
  });

  it('rejects malformed JSON and storage write failures without invoking onRestore', async () => {
    const backing = memoryStorage();
    const initialTracker = seedWaterAndRun('2026-12-01');
    saveTrackerState(initialTracker, backing);
    const onRestore = vi.fn();

    const failingStorage: StorageLike = {
      getItem: (k) => backing.getItem(k),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: (k) => backing.removeItem(k),
    };

    const { result } = renderHook(() =>
      useBackupRestore({
        storage: failingStorage,
        today: '2026-12-12',
        onRestore,
      })
    );

    const badFile = new File(['{not valid json'], 'bad.json', { type: 'application/json' });
    await act(async () => {
      const staged = await result.current.stageImportFile(badFile);
      expect(staged.ok).toBe(false);
    });
    expect(result.current.pendingImport).toBeNull();
    expect(result.current.errorMessage).toMatch(/valid JSON/i);

    const validJson = serializeBackup(
      buildBackupPayload(
        memoryStorage({
          [THEME_STORAGE_KEY]: 'light',
        }),
        new Date('2026-12-12T07:50:00.000Z')
      )
    );
    act(() => {
      expect(result.current.stageImportText(validJson).ok).toBe(true);
    });
    act(() => {
      const confirmed = result.current.confirmImport();
      expect(confirmed.ok).toBe(false);
    });

    expect(onRestore).not.toHaveBeenCalled();
    expect(result.current.errorMessage).toMatch(/unable to save restored backup/i);
    expect(loadTrackerState(backing)).toEqual(initialTracker);
    expect(createEmptyMigraineState().entries).toEqual([]);
  });
});
