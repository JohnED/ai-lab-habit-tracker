import { useCallback, useEffect, useRef, useState } from 'react';
import {
  THEME_STORAGE_KEY,
  readPreference,
  writePreference,
  type StorageLike,
} from '../storage/preferences';

export type Theme = 'light' | 'dark';

export { THEME_STORAGE_KEY };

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

export function resolveInitialTheme(storage?: StorageLike | null): Theme {
  const saved = readPreference(THEME_STORAGE_KEY, storage);
  if (saved === 'light' || saved === 'dark') return saved;
  return prefersDarkMode() ? 'dark' : 'light';
}

export function useTheme(storage?: StorageLike | null): {
  theme: Theme;
  toggleTheme: () => void;
} {
  const [theme, setTheme] = useState<Theme>(() => resolveInitialTheme(storage));
  const userToggledRef = useRef(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (userToggledRef.current) {
      writePreference(THEME_STORAGE_KEY, theme, storage);
    }
  }, [theme, storage]);

  const toggleTheme = useCallback(() => {
    userToggledRef.current = true;
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return { theme, toggleTheme };
}
