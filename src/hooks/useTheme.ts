import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'habit-tracker:theme';

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function prefersDarkMode(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    );
  } catch {
    return false;
  }
}

export function resolveInitialTheme(storage: StorageLike | null = getDefaultStorage()): Theme {
  try {
    const saved = storage?.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Fall through to OS preference.
  }
  return prefersDarkMode() ? 'dark' : 'light';
}

export function useTheme(storage?: StorageLike | null): {
  theme: Theme;
  toggleTheme: () => void;
} {
  const [theme, setTheme] = useState<Theme>(() =>
    storage === undefined ? resolveInitialTheme() : resolveInitialTheme(storage)
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      const target = storage === undefined ? getDefaultStorage() : storage;
      try {
        target?.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Keep in-memory theme working even if storage is blocked.
      }
      return next;
    });
  }, [storage]);

  return { theme, toggleTheme };
}
