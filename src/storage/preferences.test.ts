import { describe, expect, it, vi } from 'vitest';
import {
  GROUP_BY_CATEGORY_KEY,
  THEME_STORAGE_KEY,
  getDefaultStorage,
  readPreference,
  removePreference,
  writePreference,
  type StorageLike,
} from './preferences';

describe('preferences storage adapter', () => {
  it('returns null from getDefaultStorage when window.localStorage getter throws SecurityError', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    try {
      expect(getDefaultStorage()).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it('degrades safely on null storage, throwing storage, or missing removeItem', () => {
    expect(readPreference(THEME_STORAGE_KEY, null)).toBeNull();
    expect(writePreference(THEME_STORAGE_KEY, 'dark', null)).toBe(false);
    expect(removePreference(THEME_STORAGE_KEY, null)).toBe(false);

    const noRemove: StorageLike = {
      getItem: () => 'true',
      setItem: () => {},
    };
    expect(readPreference(GROUP_BY_CATEGORY_KEY, noRemove)).toBe('true');
    expect(writePreference(GROUP_BY_CATEGORY_KEY, 'false', noRemove)).toBe(true);
    expect(removePreference(GROUP_BY_CATEGORY_KEY, noRemove)).toBe(false);

    const throwing: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(readPreference(THEME_STORAGE_KEY, throwing)).toBeNull();
    expect(writePreference(THEME_STORAGE_KEY, 'dark', throwing)).toBe(false);
    expect(removePreference(THEME_STORAGE_KEY, throwing)).toBe(false);
  });
});
