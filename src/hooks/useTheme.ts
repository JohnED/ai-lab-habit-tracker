import { useCallback, useEffect, useState } from 'react';
import type { ThemePreference } from '../domain/habits';
import {
  THEME_STORAGE_KEY,
  readPreference,
  removePreference,
  writePreference,
  type StorageLike,
} from '../storage/preferences';

export type Theme = ThemePreference;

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

interface ThemeState {
  theme: Theme;
  mode: 'init' | 'explicit' | 'system';
}

export function useTheme(storage?: StorageLike | null): {
  theme: Theme;
  toggleTheme: () => void;
  setThemePreference: (preference: Theme | null) => void;
} {
  const [state, setState] = useState<ThemeState>(() => ({
    theme: resolveInitialTheme(storage),
    mode: 'init',
  }));

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    if (state.mode === 'explicit') {
      writePreference(THEME_STORAGE_KEY, state.theme, storage);
    } else if (state.mode === 'system') {
      removePreference(THEME_STORAGE_KEY, storage);
    }
  }, [state, storage]);

  const toggleTheme = useCallback(() => {
    setState((prev) => ({
      theme: prev.theme === 'dark' ? 'light' : 'dark',
      mode: 'explicit',
    }));
  }, []);

  const setThemePreference = useCallback((preference: Theme | null) => {
    setState({
      theme: preference ?? (prefersDarkMode() ? 'dark' : 'light'),
      mode: preference === null ? 'system' : 'explicit',
    });
  }, []);

  return { theme: state.theme, toggleTheme, setThemePreference };
}
