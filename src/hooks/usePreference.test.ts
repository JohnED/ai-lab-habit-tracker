import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useBooleanPreference } from './usePreference';
import { memoryStorage } from '../test/helpers';
import type { StorageLike } from '../storage/preferences';

describe('useBooleanPreference', () => {
  it('reads defaults, persists toggles, and ignores invalid values', () => {
    const storage = memoryStorage();
    const { result } = renderHook(() => useBooleanPreference('pref:test', false, storage));
    expect(result.current[0]).toBe(false);

    act(() => result.current[1]());
    expect(result.current[0]).toBe(true);
    expect(storage.getItem('pref:test')).toBe('true');

    act(() => result.current[2](false));
    expect(result.current[0]).toBe(false);
    expect(storage.getItem('pref:test')).toBe('false');

    const badStorage = memoryStorage({ 'pref:test': 'maybe' });
    const bad = renderHook(() => useBooleanPreference('pref:test', true, badStorage));
    expect(bad.result.current[0]).toBe(true);
  });

  it('degrades safely when storage throws', () => {
    const throwing: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    const { result } = renderHook(() => useBooleanPreference('pref:throw', false, throwing));
    expect(result.current[0]).toBe(false);
    act(() => result.current[1]());
    expect(result.current[0]).toBe(true);
  });
});
