import { act, renderHook } from '@testing-library/react';
import { memoryStorage } from '../test/helpers';
import { THEME_STORAGE_KEY, useTheme } from './useTheme';

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

afterEach(() => {
  delete document.documentElement.dataset.theme;
  mockMatchMedia(false);
});

describe('useTheme', () => {
  it('defaults to dark when OS prefers dark and no preference is saved', () => {
    mockMatchMedia(true);
    const storage = memoryStorage();
    const { result } = renderHook(() => useTheme(storage));
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('defaults to light when OS does not prefer dark', () => {
    mockMatchMedia(false);
    const storage = memoryStorage();
    const { result } = renderHook(() => useTheme(storage));
    expect(result.current.theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('persists manual toggle and lets saved preference override OS preference', () => {
    mockMatchMedia(true);
    const storage = memoryStorage();
    const first = renderHook(() => useTheme(storage));
    expect(first.result.current.theme).toBe('dark');

    act(() => first.result.current.toggleTheme());
    expect(first.result.current.theme).toBe('light');
    expect(storage.data.get(THEME_STORAGE_KEY)).toBe('light');
    first.unmount();

    const second = renderHook(() => useTheme(storage));
    expect(second.result.current.theme).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('still toggles in memory when storage throws', () => {
    mockMatchMedia(false);
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    const { result } = renderHook(() => useTheme(broken));
    expect(result.current.theme).toBe('light');
    act(() => result.current.toggleTheme());
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
  });
});
