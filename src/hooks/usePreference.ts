import { useCallback, useEffect, useRef, useState } from 'react';
import { readPreference, writePreference, type StorageLike } from '../storage/preferences';

export function useBooleanPreference(
  key: string,
  defaultValue: boolean,
  storage?: StorageLike | null
): [boolean, () => void, (next: boolean) => void] {
  const [value, setValue] = useState<boolean>(() => {
    const saved = readPreference(key, storage);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
    return defaultValue;
  });

  const hasMounted = useRef(false);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return;
    }
    writePreference(key, String(value), storage);
  }, [key, value, storage]);

  const toggle = useCallback(() => {
    setValue((prev) => !prev);
  }, []);

  const setPreference = useCallback((next: boolean) => {
    setValue(next);
  }, []);

  return [value, toggle, setPreference];
}
