export const STORAGE_KEY = 'habit-tracker:v1';
export const MOOD_STORAGE_KEY = 'habit-tracker:mood:v1';
export const MIGRAINE_STORAGE_KEY = 'habit-tracker:migraine:v1';
export const STRESS_STORAGE_KEY = 'habit-tracker:stress:v1';
export const JOURNAL_STORAGE_KEY = 'habit-tracker:journal:v1';
export const JOURNAL_DRAFT_STORAGE_KEY = 'habit-tracker:journal-draft:v1';
export const THEME_STORAGE_KEY = 'habit-tracker:theme';
export const GROUP_BY_CATEGORY_KEY = 'habit-tracker:group-by-category';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'> & {
  removeItem?: (key: string) => void;
};

export function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readPreference(
  key: string,
  storage: StorageLike | null = getDefaultStorage()
): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(
  key: string,
  value: string,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removePreference(
  key: string,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage || typeof storage.removeItem !== 'function') return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
