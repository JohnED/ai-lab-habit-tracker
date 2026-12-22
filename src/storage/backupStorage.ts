import {
  createBackupPayload,
  err,
  getTodayKey,
  ok,
  type DateKey,
  type HabitTrackerBackupV1,
  type NormalizedBackupData,
  type Result,
  type ThemePreference,
} from '../domain/habits';
import { loadJournalState, saveJournalState } from './journalStorage';
import { loadTrackerState, saveTrackerState } from './localStorage';
import { loadMigraineState, saveMigraineState } from './migraineStorage';
import { loadMoodState, saveMoodState } from './moodStorage';
import {
  GROUP_BY_CATEGORY_KEY,
  JOURNAL_DRAFT_STORAGE_KEY,
  JOURNAL_STORAGE_KEY,
  MIGRAINE_STORAGE_KEY,
  MOOD_STORAGE_KEY,
  STORAGE_KEY,
  STRESS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  getDefaultStorage,
  readPreference,
  removePreference,
  writePreference,
  type StorageLike,
} from './preferences';
import { loadStressState, saveStressState } from './stressStorage';

const MANAGED_BACKUP_KEYS = [
  STORAGE_KEY,
  MOOD_STORAGE_KEY,
  MIGRAINE_STORAGE_KEY,
  STRESS_STORAGE_KEY,
  JOURNAL_STORAGE_KEY,
  THEME_STORAGE_KEY,
  GROUP_BY_CATEGORY_KEY,
] as const;

const LOCAL_ONLY_CACHE_KEYS = [JOURNAL_DRAFT_STORAGE_KEY] as const;

export function readSavedThemePreference(
  storage: StorageLike | null = getDefaultStorage()
): ThemePreference | null {
  const saved = readPreference(THEME_STORAGE_KEY, storage);
  return saved === 'light' || saved === 'dark' ? saved : null;
}

export function readSavedGroupByCategoryPreference(
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  return readPreference(GROUP_BY_CATEGORY_KEY, storage) === 'true';
}

export function buildBackupPayload(
  storage: StorageLike | null = getDefaultStorage(),
  now: Date = new Date()
): HabitTrackerBackupV1 {
  return createBackupPayload({
    tracker: loadTrackerState(storage),
    mood: loadMoodState(storage),
    migraine: loadMigraineState(storage),
    stress: loadStressState(storage),
    journal: loadJournalState(storage),
    preferences: {
      theme: readSavedThemePreference(storage),
      groupByCategory: readSavedGroupByCategoryPreference(storage),
    },
    exportedAt: now.toISOString(),
  });
}

export function serializeBackup(payload: HabitTrackerBackupV1): string {
  return JSON.stringify(payload, null, 2);
}

export function formatBackupFilename(dateKey: DateKey = getTodayKey()): string {
  return `habit-tracker-backup-${dateKey}.json`;
}

function rollbackSnapshot(
  snapshot: ReadonlyMap<string, string | null>,
  storage: StorageLike
): void {
  for (const [key, priorValue] of snapshot.entries()) {
    try {
      if (priorValue === null) {
        storage.removeItem?.(key);
      } else {
        storage.setItem(key, priorValue);
      }
    } catch {
      // Best-effort rollback if storage itself continues throwing.
    }
  }
}

export function applyBackupToStorage(
  data: NormalizedBackupData,
  storage: StorageLike | null = getDefaultStorage()
): Result<NormalizedBackupData> {
  if (!storage) {
    return err('Browser localStorage is unavailable.');
  }

  const snapshot = new Map<string, string | null>();
  try {
    for (const key of MANAGED_BACKUP_KEYS) {
      snapshot.set(key, storage.getItem(key));
    }
  } catch {
    return err('Browser localStorage is unavailable.');
  }

  const writeTheme = (): boolean => {
    if (data.preferences.theme !== null) {
      return writePreference(THEME_STORAGE_KEY, data.preferences.theme, storage);
    }
    if (typeof storage.removeItem === 'function') {
      return removePreference(THEME_STORAGE_KEY, storage);
    }
    return snapshot.get(THEME_STORAGE_KEY) === null;
  };

  const succeeded =
    saveTrackerState(data.tracker, storage) &&
    saveMoodState(data.mood, storage) &&
    saveMigraineState(data.migraine, storage) &&
    saveStressState(data.stress, storage) &&
    saveJournalState(data.journal, storage) &&
    writePreference(GROUP_BY_CATEGORY_KEY, String(data.preferences.groupByCategory), storage) &&
    writeTheme();

  if (!succeeded) {
    rollbackSnapshot(snapshot, storage);
    return err('Unable to save restored backup to browser storage.');
  }

  return ok(data);
}

export function triggerBackupDownload(filename: string, json: string): Result {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return err('Unable to download backup file in this browser.');
  }

  let objectUrl: string | null = null;
  let anchor: HTMLAnchorElement | null = null;
  try {
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    objectUrl = URL.createObjectURL(blob);
    anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    return ok();
  } catch {
    return err('Unable to download backup file in this browser.');
  } finally {
    if (anchor?.parentNode) {
      anchor.parentNode.removeChild(anchor);
    }
    if (objectUrl && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export const MAX_BACKUP_FILE_BYTES = 10 * 1024 * 1024;

export function clearAllLocalData(storage: StorageLike | null = getDefaultStorage()): boolean {
  if (!storage) return false;
  let allOk = true;
  for (const key of [...MANAGED_BACKUP_KEYS, ...LOCAL_ONLY_CACHE_KEYS]) {
    if (typeof storage.removeItem === 'function') {
      if (!removePreference(key, storage)) {
        allOk = false;
      }
    } else {
      allOk = false;
    }
  }
  return allOk;
}

export async function readBackupFileText(file: File): Promise<Result<string>> {
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    return err('Backup file exceeds the 10 MB safety limit.');
  }
  try {
    if (typeof file.text === 'function') {
      const text = await file.text();
      return ok(text);
    }
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error ?? new Error('File read error'));
      reader.readAsText(file);
    });
    return ok(text);
  } catch {
    return err('Unable to read the selected backup file.');
  }
}
