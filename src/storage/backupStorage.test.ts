import {
  DEFAULT_CATEGORIES,
  addExtraSlot,
  createEmptyMigraineState,
  createEmptyMoodState,
  createEmptyStressState,
  SEEDED_SUMATRIPTAN_ID,
  logMedicationIntake,
  logMigraineEntry,
  logMoodEntry,
  logStressEntry,
  parseBackupJson,
  toggleHabitSlot,
} from '../domain/habits';
import { memoryStorage, seedWaterAndRun } from '../test/helpers';
import {
  applyBackupToStorage,
  buildBackupPayload,
  clearAllLocalData,
  formatBackupFilename,
  readBackupFileText,
  serializeBackup,
  triggerBackupDownload,
} from './backupStorage';
import { loadTrackerState, saveTrackerState } from './localStorage';
import { loadMigraineState, saveMigraineState } from './migraineStorage';
import { loadMoodState, saveMoodState } from './moodStorage';
import {
  GROUP_BY_CATEGORY_KEY,
  JOURNAL_DRAFT_STORAGE_KEY,
  MIGRAINE_STORAGE_KEY,
  MOOD_STORAGE_KEY,
  STORAGE_KEY,
  STRESS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  writePreference,
  type StorageLike,
} from './preferences';
import { loadStressState, saveStressState } from './stressStorage';

describe('backupStorage', () => {
  it('exports and restores a full 6-key backup payload without data loss', () => {
    const source = memoryStorage();
    let tracker = seedWaterAndRun('2026-12-01');
    tracker = toggleHabitSlot(tracker, 'water', '2026-12-08', 0);
    tracker = toggleHabitSlot(tracker, 'water', '2026-12-08', 1);
    tracker = addExtraSlot(tracker, 'water', '2026-12-08').state;
    tracker = { ...tracker, shields: { count: 3, protectedDays: { 'water:2026-12-07': true } } };

    const mood = logMoodEntry(
      createEmptyMoodState(),
      9,
      'Great focus',
      new Date(2026, 11, 8, 10, 0, 0),
      'm-1'
    ).state;
    let migraine = logMigraineEntry(
      createEmptyMigraineState(),
      {
        date: '2026-12-08',
        status: 'yes',
        painScore: 6,
        startTime: '13:00',
        endDate: '2026-12-08',
        endTime: '16:00',
        note: 'Bright lights',
        endNote: 'Cleared after rest',
      },
      '2026-12-09',
      new Date(2026, 11, 8, 13, 0, 0),
      'mig-1'
    ).state;
    migraine = logMedicationIntake(
      migraine,
      {
        medicationId: SEEDED_SUMATRIPTAN_ID,
        date: '2026-12-08',
        time: '13:30',
        doseMg: 100,
      },
      '2026-12-09',
      new Date(2026, 11, 8, 13, 35, 0),
      'med-1'
    ).state;
    let stress = logStressEntry(
      createEmptyStressState(),
      'work',
      7,
      'Sprint handoff',
      new Date(2026, 11, 8, 11, 0, 0),
      'st-work-1'
    ).state;
    stress = logStressEntry(
      stress,
      'home',
      3,
      'Calm evening',
      new Date(2026, 11, 8, 19, 30, 0),
      'st-home-1'
    ).state;

    saveTrackerState(tracker, source);
    saveMoodState(mood, source);
    saveMigraineState(migraine, source);
    saveStressState(stress, source);
    writePreference(THEME_STORAGE_KEY, 'dark', source);
    writePreference(GROUP_BY_CATEGORY_KEY, 'true', source);

    const payload = buildBackupPayload(source, new Date('2026-12-12T07:30:00.000Z'));
    const json = serializeBackup(payload);
    expect(formatBackupFilename('2026-12-12')).toBe('habit-tracker-backup-2026-12-12.json');

    const parsed = parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const target = memoryStorage();
    const applied = applyBackupToStorage(parsed.value, target);
    expect(applied.ok).toBe(true);

    expect(loadTrackerState(target)).toEqual(tracker);
    expect(loadMoodState(target)).toEqual(mood);
    expect(loadMigraineState(target)).toEqual(migraine);
    expect(loadStressState(target)).toEqual(stress);
    expect(target.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(target.getItem(GROUP_BY_CATEGORY_KEY)).toBe('true');
  });

  it('hydrates and migrates legacy v1 payloads cleanly and clears explicit theme when null', () => {
    const storage = memoryStorage({
      [THEME_STORAGE_KEY]: 'dark',
      [GROUP_BY_CATEGORY_KEY]: 'true',
    });

    const legacyJson = JSON.stringify({
      version: 1,
      habits: [
        {
          id: 'water',
          name: 'Drink Water',
          targetPerDay: 4,
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: '2026-11-15',
        },
      ],
      overrides: {},
      completions: { 'water:2026-12-01': [true, true, true, false] },
    });

    const parsed = parseBackupJson(legacyJson);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const applied = applyBackupToStorage(parsed.value, storage);
    expect(applied.ok).toBe(true);

    const restoredTracker = loadTrackerState(storage);
    expect(restoredTracker.categories).toEqual([...DEFAULT_CATEGORIES]);
    expect(restoredTracker.completions['water:2026-12-01']).toEqual([true, true, true, false]);
    expect(loadMoodState(storage)).toEqual(createEmptyMoodState());
    expect(loadMigraineState(storage)).toEqual(createEmptyMigraineState());
    expect(loadStressState(storage)).toEqual(createEmptyStressState());
    expect(storage.getItem(THEME_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(GROUP_BY_CATEGORY_KEY)).toBe('false');
  });

  it('hydrates pre-stress v1 backups cleanly with empty stress state without altering habits', () => {
    const storage = memoryStorage();
    const seededTracker = seedWaterAndRun('2026-12-01');
    const preStressBackup = JSON.stringify({
      format: 'habit-tracker-backup',
      schemaVersion: 1,
      exportedAt: '2026-12-12T07:30:00.000Z',
      data: {
        tracker: seededTracker,
        mood: createEmptyMoodState(),
        migraine: createEmptyMigraineState(),
        preferences: { theme: 'dark', groupByCategory: true },
      },
    });

    const parsed = parseBackupJson(preStressBackup);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const applied = applyBackupToStorage(parsed.value, storage);
    expect(applied.ok).toBe(true);
    expect(loadTrackerState(storage)).toEqual(seededTracker);
    expect(loadStressState(storage)).toEqual(createEmptyStressState());
  });

  it('leaves existing storage untouched when malformed or partial corrupted payloads fail validation', () => {
    const storage = memoryStorage();
    const initial = seedWaterAndRun('2026-12-01');
    saveTrackerState(initial, storage);
    writePreference(THEME_STORAGE_KEY, 'light', storage);
    const beforeSnapshot = new Map(storage.data);

    expect(parseBackupJson('{malformed').ok).toBe(false);
    expect(
      parseBackupJson(
        JSON.stringify({
          format: 'habit-tracker-backup',
          schemaVersion: 1,
          exportedAt: '2026-12-12T07:00:00.000Z',
          data: { tracker: { version: 1, habits: 'not-array', overrides: {}, completions: {} } },
        })
      ).ok
    ).toBe(false);

    expect(storage.data).toEqual(beforeSnapshot);
  });

  it('rolls back all 6 keys atomically when storage throws mid-restore (simulated quota error)', () => {
    const backing = memoryStorage();
    const originalTracker = seedWaterAndRun('2026-12-01');
    const originalStress = logStressEntry(
      createEmptyStressState(),
      'work',
      6,
      'Before restore',
      new Date(2026, 11, 8, 14, 0, 0),
      'st-orig'
    ).state;
    saveTrackerState(originalTracker, backing);
    saveMoodState(createEmptyMoodState(), backing);
    saveMigraineState(createEmptyMigraineState(), backing);
    saveStressState(originalStress, backing);
    writePreference(THEME_STORAGE_KEY, 'light', backing);
    writePreference(GROUP_BY_CATEGORY_KEY, 'false', backing);

    const originalSnapshot = {
      tracker: backing.getItem(STORAGE_KEY),
      mood: backing.getItem(MOOD_STORAGE_KEY),
      migraine: backing.getItem(MIGRAINE_STORAGE_KEY),
      stress: backing.getItem(STRESS_STORAGE_KEY),
      theme: backing.getItem(THEME_STORAGE_KEY),
      grouped: backing.getItem(GROUP_BY_CATEGORY_KEY),
    };

    const parsedNew = parseBackupJson(
      serializeBackup(
        buildBackupPayload(
          memoryStorage({
            [THEME_STORAGE_KEY]: 'dark',
            [GROUP_BY_CATEGORY_KEY]: 'true',
          }),
          new Date('2026-12-12T08:00:00.000Z')
        )
      )
    );
    expect(parsedNew.ok).toBe(true);
    if (!parsedNew.ok) return;

    let setCalls = 0;
    const quotaFailingStorage: StorageLike = {
      getItem: (k) => backing.getItem(k),
      setItem: (k, v) => {
        setCalls += 1;
        if (setCalls === 4) {
          throw new Error('QuotaExceededError');
        }
        backing.setItem(k, v);
      },
      removeItem: (k) => backing.removeItem(k),
    };

    const result = applyBackupToStorage(parsedNew.value, quotaFailingStorage);
    expect(result.ok).toBe(false);

    // Every single key must match the pre-restore snapshot.
    expect(backing.getItem(STORAGE_KEY)).toBe(originalSnapshot.tracker);
    expect(backing.getItem(MOOD_STORAGE_KEY)).toBe(originalSnapshot.mood);
    expect(backing.getItem(MIGRAINE_STORAGE_KEY)).toBe(originalSnapshot.migraine);
    expect(backing.getItem(STRESS_STORAGE_KEY)).toBe(originalSnapshot.stress);
    expect(backing.getItem(THEME_STORAGE_KEY)).toBe(originalSnapshot.theme);
    expect(backing.getItem(GROUP_BY_CATEGORY_KEY)).toBe(originalSnapshot.grouped);
  });

  it('triggers a client-side JSON download and reads backup File text safely', async () => {
    const createObjectURL = vi.fn(() => 'blob:backup-test');
    const revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    try {
      const downloadRes = triggerBackupDownload('habit-tracker-backup-2026-12-12.json', '{}');
      expect(downloadRes.ok).toBe(true);
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:backup-test');
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      clickSpy.mockRestore();
    }

    const file = new File(['{"hello":1}'], 'backup.json', { type: 'application/json' });
    const readRes = await readBackupFileText(file);
    expect(readRes).toEqual({ ok: true, value: '{"hello":1}' });

    const oversized = { size: 11 * 1024 * 1024, text: async () => '' } as unknown as File;
    const oversizedRes = await readBackupFileText(oversized);
    expect(oversizedRes.ok).toBe(false);
    if (!oversizedRes.ok) {
      expect(oversizedRes.error).toContain('10 MB');
    }

    const cache = memoryStorage({
      [STORAGE_KEY]: '{}',
      [MOOD_STORAGE_KEY]: '{}',
      [JOURNAL_DRAFT_STORAGE_KEY]: JSON.stringify({
        version: 1,
        newEntry: {
          contentHtml: '<p>Secret draft</p>',
          templateId: null,
          updatedAt: '2026-12-22T17:00:00.000Z',
        },
      }),
      [THEME_STORAGE_KEY]: 'dark',
    });
    const backupJson = serializeBackup(buildBackupPayload(cache));
    expect(backupJson).not.toContain('Secret draft');
    expect(backupJson).not.toContain(JOURNAL_DRAFT_STORAGE_KEY);
    expect(clearAllLocalData(cache)).toBe(true);
    expect(cache.getItem(STORAGE_KEY)).toBeNull();
    expect(cache.getItem(MOOD_STORAGE_KEY)).toBeNull();
    expect(cache.getItem(JOURNAL_DRAFT_STORAGE_KEY)).toBeNull();
    expect(cache.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('rolls back all 7 managed keys at every write step 1..7 and preserves local-only journal drafts on restore', () => {
    const draftPayload = JSON.stringify({
      version: 1,
      newEntry: {
        contentHtml: '<p>Unsaved new thought</p>',
        templateId: null,
        updatedAt: '2026-12-22T17:00:00.000Z',
      },
      edits: {
        'deleted-entry-1': {
          contentHtml: '<p>Unsaved edit</p>',
          baseUpdatedAt: '2026-12-22T16:00:00.000Z',
          updatedAt: '2026-12-22T17:01:00.000Z',
        },
      },
    });

    const parsedNew = parseBackupJson(
      serializeBackup(
        buildBackupPayload(
          memoryStorage({
            [THEME_STORAGE_KEY]: 'dark',
            [GROUP_BY_CATEGORY_KEY]: 'true',
          }),
          new Date('2026-12-12T08:00:00.000Z')
        )
      )
    );
    expect(parsedNew.ok).toBe(true);
    if (!parsedNew.ok) return;

    // Preserve local-only journal drafts on successful restore
    const restoreTarget = memoryStorage({
      [JOURNAL_DRAFT_STORAGE_KEY]: draftPayload,
    });
    expect(applyBackupToStorage(parsedNew.value, restoreTarget).ok).toBe(true);
    expect(restoreTarget.getItem(JOURNAL_DRAFT_STORAGE_KEY)).toBe(draftPayload);

    // Inject failure at every write step 1..7
    for (let failAt = 1; failAt <= 7; failAt += 1) {
      const backing = memoryStorage({
        [THEME_STORAGE_KEY]: 'light',
        [GROUP_BY_CATEGORY_KEY]: 'false',
        [JOURNAL_DRAFT_STORAGE_KEY]: draftPayload,
      });
      saveTrackerState(seedWaterAndRun('2026-12-01'), backing);
      const before = new Map(backing.data);

      let writes = 0;
      const failing: StorageLike = {
        getItem: (k) => backing.getItem(k),
        setItem: (k, v) => {
          writes += 1;
          if (writes === failAt) throw new Error(`Write fail at step ${failAt}`);
          backing.setItem(k, v);
        },
        removeItem: (k) => backing.removeItem(k),
      };

      const res = applyBackupToStorage(parsedNew.value, failing);
      expect(res.ok).toBe(false);
      expect(backing.data).toEqual(before);
    }

    // Inject removeItem throw on THEME_STORAGE_KEY when restored theme is null
    const nullThemeBackup = parseBackupJson(
      serializeBackup(buildBackupPayload(memoryStorage(), new Date('2026-12-12T08:00:00.000Z')))
    );
    expect(nullThemeBackup.ok).toBe(true);
    if (!nullThemeBackup.ok) return;

    const backingRemove = memoryStorage({ [THEME_STORAGE_KEY]: 'dark' });
    saveTrackerState(seedWaterAndRun('2026-12-01'), backingRemove);
    const beforeRemove = new Map(backingRemove.data);
    const failingRemove: StorageLike = {
      getItem: (k) => backingRemove.getItem(k),
      setItem: (k, v) => backingRemove.setItem(k, v),
      removeItem: (k) => {
        if (k === THEME_STORAGE_KEY) throw new Error('Remove fail');
        backingRemove.removeItem(k);
      },
    };
    expect(applyBackupToStorage(nullThemeBackup.value, failingRemove).ok).toBe(false);
    expect(backingRemove.data).toEqual(beforeRemove);
  });

  it('handles unavailable storage, missing removeItem, download errors, and FileReader fallback paths', async () => {
    const parsed = parseBackupJson(
      serializeBackup(buildBackupPayload(memoryStorage(), new Date('2026-12-12T08:00:00.000Z')))
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // applyBackupToStorage with null storage and throwing getItem
    expect(applyBackupToStorage(parsed.value, null).ok).toBe(false);
    const throwingGetStorage: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {},
    };
    expect(applyBackupToStorage(parsed.value, throwingGetStorage).ok).toBe(false);

    // applyBackupToStorage when storage has no removeItem and theme is null
    const noRemoveBacking = new Map<string, string>();
    const noRemoveStorage: StorageLike = {
      getItem: (k) => noRemoveBacking.get(k) ?? null,
      setItem: (k, v) => {
        noRemoveBacking.set(k, v);
      },
    };
    expect(applyBackupToStorage(parsed.value, noRemoveStorage).ok).toBe(true);
    // When prior theme was 'dark' and removeItem is missing, writeTheme returns false and rolls back
    noRemoveBacking.set(THEME_STORAGE_KEY, 'dark');
    expect(applyBackupToStorage(parsed.value, noRemoveStorage).ok).toBe(false);

    // clearAllLocalData with null storage, missing removeItem, and throwing removeItem
    expect(clearAllLocalData(null)).toBe(false);
    expect(clearAllLocalData(noRemoveStorage)).toBe(false);
    const throwingRemoveStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {
        throw new Error('remove blocked');
      },
    };
    expect(clearAllLocalData(throwingRemoveStorage)).toBe(false);

    // triggerBackupDownload when createObjectURL is unavailable or throws
    const originalCreate = URL.createObjectURL;
    try {
      (URL as unknown as { createObjectURL?: unknown }).createObjectURL = undefined;
      expect(triggerBackupDownload('test.json', '{}').ok).toBe(false);

      URL.createObjectURL = () => {
        throw new Error('blob fail');
      };
      expect(triggerBackupDownload('test.json', '{}').ok).toBe(false);
    } finally {
      URL.createObjectURL = originalCreate;
    }

    // readBackupFileText when file.text rejects
    const failingTextFile = {
      size: 10,
      text: async () => {
        throw new Error('read failed');
      },
    } as unknown as File;
    expect((await readBackupFileText(failingTextFile)).ok).toBe(false);

    // readBackupFileText FileReader fallback (when file.text is undefined)
    const fallbackFile = new Blob(['{"fallback":true}'], { type: 'application/json' });
    Object.defineProperty(fallbackFile, 'text', { value: undefined });
    const fallbackRes = await readBackupFileText(fallbackFile as unknown as File);
    expect(fallbackRes).toEqual({ ok: true, value: '{"fallback":true}' });
  });
});
